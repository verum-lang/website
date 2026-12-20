---
sidebar_position: 6
title: Una canalización asíncrona con contrapresión
description: Fan-out, fan-in, canales acotados, reintentos y apagado ordenado.
locale: "es"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/es/docs/tutorials/async-pipeline"
---

# Una canalización asíncrona con contrapresión {#an-async-pipeline-with-backpressure}

**Tiempo: 55 minutos. Requisitos previos: [Recetas de canales](/es/docs/cookbook/channels),
[Recetas de nursery](/es/docs/cookbook/nursery), [Recetas de resiliencia](/es/docs/cookbook/resilience).**

Construiremos `ingest`, una canalización ETL en flujo (*streaming*) típica:

```mermaid
flowchart LR
    stdin([stdin])
    Parser["Analizador"]
    Validator["Validador"]
    Writer["Escritor"]
    output(["salida"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contrapresión" .-> Parser
```

Cada etapa es una tarea. Los canales las conectan. El ritmo del consumidor
regula al productor; los fallos activan reintentos con retroceso exponencial;
`Ctrl+C` vacía la canalización de forma ordenada.

## 1. El dominio {#1-the-domain}

`src/types.vr`:

```verum
public type RawRecord is {
    line_no: Int,
    text: Text,
};

public type ParsedRecord is {
    line_no: Int,
    timestamp: Instant,
    severity: Severity,
    message: Text,
};

public type Severity is Debug | Info | Warn | Error;

public type ValidRecord is ParsedRecord { self.message.len() > 0 };
```

El refinamiento en `ValidRecord` hace que el contrato del validador sea
estructural: en el escritor, se garantiza que un `ValidRecord` no está vacío.

## 2. Etapa 1: Lector {#2-stage-1-reader}

`src/reader.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.RawRecord;

public async fn read_from_stdin(tx: Sender<RawRecord>)
    using [Logger]
    -> Result<Int, Error>
{
    let stdin = stdin();
    let mut reader = BufReader.new(stdin.lock());
    let mut line_no = 0;

    loop {
        // `BufReader.next_line_async` devuelve `IoResult<Maybe<Text>>`;
        // EOF es `Maybe.None`. No existe `read_line_async`, y la
        // comprobación de EOF por conteo de bytes igual a 0 tampoco existe.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Si la cola está llena, suspende: el productor espera al consumidor.
                if tx.send(rec).await.is_err() { break; } // canalización cerrada
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` se suspende cuando el canal está lleno: en eso consiste la contrapresión.

## 3. Etapa 2: Analizador (N trabajadores) {#3-stage-2-parser-n-workers}

`src/parser.vr`:

```verum
mount core.async.*;
mount core.text.*;
mount .self.types.*;

public async fn parse_loop(
    mut rx: Receiver<RawRecord>,
    tx: Sender<ParsedRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut processed = 0;

    while let Maybe.Some(raw) = rx.recv().await {
        match parse_one(&raw) {
            Result.Ok(parsed) => {
                if tx.send(parsed).await.is_err() { break; }
                processed += 1;
            }
            Result.Err(e) => {
                Logger.warn(&f"parse error at line {raw.line_no}: {e}");
            }
        }
    }
    Logger.info(&f"parser worker finished: {processed}");
    Result.Ok(processed)
}

fn parse_one(raw: &RawRecord) -> Result<ParsedRecord, Error> {
    // Formato: "TIMESTAMP SEVERITY MESSAGE..."
    let parts: List<&Text> = raw.text.splitn(3, &" ").collect();
    if parts.len() < 3 {
        return Result.Err(Error.new(&"not enough fields"));
    }
    let timestamp = parse_timestamp(parts[0])?;
    let severity = match parts[1].as_str() {
        "DEBUG" => Severity.Debug,
        "INFO"  => Severity.Info,
        "WARN"  => Severity.Warn,
        "ERROR" => Severity.Error,
        s       => return Result.Err(Error.new(&f"bad severity: {s}")),
    };
    Result.Ok(ParsedRecord {
        line_no: raw.line_no,
        timestamp,
        severity,
        message: parts[2].to_string(),
    })
}

fn parse_timestamp(s: &Text) -> Result<Instant, Error> {
    // Implementación provisional: un analizador real manejaría ISO 8601, etc.
    Result.Ok(Instant.now())
}
```

## 4. Etapa 3: Validador {#4-stage-3-validator}

`src/validator.vr`:

```verum
mount core.async.*;
mount .self.types.*;

public async fn validate_loop(
    mut rx: Receiver<ParsedRecord>,
    tx: Sender<ValidRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut valid = 0;
    let mut invalid = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        if rec.message.is_empty() {
            invalid += 1;
            Logger.debug(&f"dropping empty message line {rec.line_no}");
            continue;
        }
        // Promueve ParsedRecord -> ValidRecord (refinamiento verificado).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Etapa 4: Escritor con reintentos {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` no existe; el punto de entrada asíncrono es
    // `AsyncFile.open_with_options`. Además, los constructores de OpenOptions toman
    // `&mut self`, por lo que se invocan sobre una variable ENLAZADA — encadenarlos
    // directamente tras `new()` provoca una desreferencia nula.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Reintento con retroceso exponencial ante fallos transitorios de escritura.
        let result = execute_with_retry_config(
            // `write_all` proviene del protocolo `Write` y es
            // SÍNCRONO — `BufWriter` no tiene escritor asíncrono.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` tiene exactamente cuatro campos, y
            // `backoff_factor` es un multiplicador Int, no un Float.
            // No existe `jitter`.
            RetryConfig {
                max_retries: 3,
                initial_delay_ms: 50,
                max_delay_ms: 500,
                backoff_factor: 2,
            }
        ).await;

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(&f"write failed after retries: {e}");
                break;          // propaga el fallo al nursery
            }
        }
    }

    writer.flush_async().await?;
    Logger.info(&f"writer finished: {written} records");
    Result.Ok(written)
}

fn format_record(rec: &ValidRecord) -> Text {
    let sev = match rec.severity {
        Severity.Debug => "DEBUG",
        Severity.Info  => "INFO",
        Severity.Warn  => "WARN",
        Severity.Error => "ERROR",
    };
    f"{rec.line_no:>6} {sev:>5} {rec.message}\n"
}
```

## 6. Orquestación — el `nursery` {#6-orchestration-the-nursery}

`src/main.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount core.base.env;
mount .self.reader.read_from_stdin;
mount .self.parser.parse_loop;
mount .self.validator.validate_loop;
mount .self.writer.write_loop;
mount .self.types.*;

const PARSER_WORKERS: Int = 4;
const CHANNEL_CAPACITY: Int = 1024;

async fn run_pipeline(output_path: &Path) -> Result<(), Error> using [Logger] {
    // Conectar las etapas.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Etapa 1: lector (único)
        spawn read_from_stdin(raw_tx);

        // Etapa 2: trabajadores del analizador (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // último clon liberado; el EOF se propaga

        // Etapa 3: validador (único)
        spawn validate_loop(parsed_rx, valid_tx);

        // Etapa 4: escritor (único)
        spawn write_loop(valid_rx, output_path);

        // Manejador de señales: Ctrl+C desencadena un drenado ordenado.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Liberar todos los emisores propaga un EOF ordenado por cada etapa.
            drop(raw_tx);
        };

        // El nursery espera a cada tarea hija.
    } recover |e| {
        Logger.error(&f"pipeline error: {e:?}");
        return Result.Err(Error.new(&"pipeline failed"));
    }

    Result.Ok(())
}

fn main() {
    let args = env.args();
    let out_path = args.get(1)
        .map(|s| Path.from(s.as_str()))
        .unwrap_or(Path.from(&"ingest.log"));

    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        provide Logger = ConsoleLogger.new(LogLevel.Info) in {
            run_pipeline(&out_path).await.expect("pipeline")
        }
    });
}
```

## 7. Qué ocurre en cada momento interesante {#7-what-happens-at-each-interesting-moment}

### Productor más rápido que el consumidor {#producer-faster-than-consumer}

El lector envía a 10 K/s; el analizador puede procesar 4 K/s; el escritor, 2 K/s.

- El canal del escritor (capacidad 1024) se llena.
- El validador se suspende en `tx.send`: contrapresión.
- El canal de salida del analizador se llena.
- Los analizadores se suspenden en su `tx.send`.
- El canal de registros sin procesar se llena.
- El lector se suspende en `tx.send`.
- La tasa de entrada se autorregula al ritmo del escritor.

La memoria no se desborda; no se descarta ningún mensaje.

### Un trabajador del analizador entra en pánico {#a-parser-worker-panics}

- El futuro de la tarea en pánico devuelve `Err(JoinError.Panicked)`.
- El modo `on_error: cancel_all` del `nursery` cancela todas las tareas hermanas.
- Cada etapa observa un canal cerrado y termina de manera limpia.
- Se ejecuta el bloque `recover` del `nursery`; devolvemos un error desde `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` se despierta.
- La tarea de señales libera `raw_tx`. Como el lector conserva el otro
  clon del emisor, en realidad liberamos ambos: nuestro `raw_tx` local y, después
  de que la tarea de señales libere su clon, el emisor propio del lector sigue
  vivo — pero se le avisa al lector mediante un mecanismo de cancelación separado...

Corrijamos el apagado:

:::caution{title="Cobertura de cancelación y limpieza"}

Las lecturas atómicas compartidas primitivas preservan el valor almacenado en ambos backends.
El apagado completo aún depende de la propagación de la cancelación y de la limpieza de
recursos; el tiempo de vida de los guardas nativos sigue incompleto. Comprueba todo el flujo
en el backend seleccionado. Consulta
[Compartir estado entre tareas](/es/docs/cookbook/shared-state).
:::

```verum
// Apagado mediante bandera compartida
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// En el lector:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // leer la siguiente línea
}
```

O más sencillo: utiliza un canal de difusión (*broadcast*) para notificaciones de apagado
y `select!` en cada etapa.

## 8. Pruebas {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Inyectar entrada simulada mediante un Reader en memoria.
        let input: List<Text> = (0..100).map(|i|
            f"2026-04-15T00:00:{i:02} INFO Message {i}"
        ).collect();

        let (raw_tx, raw_rx) = bounded<RawRecord>(16);
        let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(16);
        let (valid_tx, mut valid_rx) = bounded<ValidRecord>(16);

        nursery {
            spawn async move {
                for (i, line) in input.iter().enumerate() {
                    raw_tx.send(RawRecord { line_no: i + 1, text: line.clone() })
                        .await.unwrap();
                }
            };
            spawn parse_loop(raw_rx, parsed_tx);
            spawn validate_loop(parsed_rx, valid_tx);

            let mut count = 0;
            while let Maybe.Some(_r) = valid_rx.recv().await { count += 1; }
            assert_eq(count, 100);
        }
    }

    @test
    async fn backpressure_throttles_sender() using [Clock] {
        // Consumidor lento: dormir después de cada recv.
        let (tx, mut rx) = bounded<Int>(4);

        let sender_start = Clock.now();
        spawn async move {
            for i in 0..10 {
                tx.send(i).await.unwrap();
            }
        };

        for _ in 0..10 {
            let _ = rx.recv().await.unwrap();
            sleep(50.millis()).await;
        }

        let elapsed = Clock.now() - sender_start;
        assert(elapsed.as_millis() >= 450);      // 9 pausas × 50 ms
    }
}
```

## 9. Ejecución {#9-run}

```bash
$ verum build --release
$ cat logs.txt | ./target/release/ingest output.log
[info] parser worker finished: 2500
[info] parser worker finished: 2503
[info] parser worker finished: 2497
[info] parser worker finished: 2500
[info] reader finished: 10000 lines
[info] validator finished: 9998 valid, 2 dropped
[info] writer finished: 9998 records
```

## Lo que has aprendido {#what-you-learned}

- **Canales como pegamento de la canalización.** Cada etapa es una tarea; los
  canales acotados proporcionan contrapresión automática.
- **`nursery` para gestionar tiempos de vida.** Cada tarea lanzada sobrevive
  o se cancela junto con la canalización.
- **Reintento y disyuntor (*circuit breaker*)** se componen de forma natural
  alrededor de las etapas que realizan E/S.
- **Apagado ordenado** mediante bandera y tarea de señal: sin pérdida de
  datos provocada por `Ctrl+C`.
- **Tipos de refinamiento en las fronteras entre etapas.** `ValidRecord`
  codifica en el tipo que «el validador ha hecho su trabajo».

## Próximos pasos {#next}

- **Canalización distribuida**: sustituye los canales por protocolos de red
  (`net.tcp`) y serializa con `@derive(Serialize)`.
- **Procesamiento exactamente una vez**: añade un diario en disco y
  escritores idempotentes.
- **Métricas**: añade un contexto `Metrics`; cada etapa registra
  rendimiento, retraso y conteos de errores.

## Véase también {#see-also}

- **[async → channels](/es/docs/stdlib/async#channels)**
- **[Recetas de canales](/es/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Recetas de resiliencia](/es/docs/cookbook/resilience)** — reintentos, disyuntores (*circuit breakers*).
- **[runtime → supervision](/es/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  para canalizaciones de larga duración.
