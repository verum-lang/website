---
sidebar_position: 6
title: Una canalización asíncrona con contrapresión
description: Fan-out, fan-in, canales acotados, reintentos y apagado ordenado.
locale: "es"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/es/docs/tutorials/async-pipeline"
---

# Una canalización asíncrona con contrapresión {#an-async-pipeline-with-backpressure}

**Tiempo: 55 minutos. Requisitos previos: [Recetas de canales](/es/docs/cookbook/channels),
[Recetas de nursery](/es/docs/cookbook/nursery), [Recetas de resiliencia](/es/docs/cookbook/resilience).**

Construiremos `ingest`, una canalización ETL en flujo (*streaming*) típica:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contrapresión" .-> Parser
```

Cada etapa es una tarea. Los canales acotados las conectan. El ritmo del consumidor
regula al productor; los fallos transitorios de escritura activan reintentos con
retroceso exponencial; `Ctrl+C` vacía la canalización de forma ordenada.

## 1. El dominio {#1-the-domain}

`src/types.vr`:

```verum
mount core.time.Instant;

public type RawRecord is {
    public line_no: Int,
    public text: Text,
};

public type ParsedRecord is {
    public line_no: Int,
    public timestamp: Instant,
    public severity: Severity,
    public message: Text,
};

public type Severity is Debug | Info | Warn | Error;

public type ValidRecord is ParsedRecord { self.message.len() > 0 };
```

El refinamiento en `ValidRecord` hace que el contrato del validador sea
estructural: en el escritor, se garantiza que un `ValidRecord` no está vacío.

## 2. Etapa 1: Lector {#2-stage-1-reader}

`src/reader.vr`:

```verum
mount core.async.channel.Sender;
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.io.buffer.BufReader;
mount core.io.stdio.stdin;
mount core.sync.atomic.{AtomicBool, MemoryOrdering};
mount self.types.RawRecord;

public async fn read_from_stdin(
    worker_txs: List<Sender<RawRecord>>,
    stopping: Shared<AtomicBool>,
) -> Result<Int, Error> using [Logger] {
    let input = stdin();
    let mut reader = BufReader.new(input.lock());
    let mut line_no = 0;

    while !stopping.load(MemoryOrdering.Acquire) {
        // `BufReader.next_line_async` devuelve `IoResult<Maybe<Text>>`
        // (`Maybe.None` al llegar a EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` cede el control cuando el canal está lleno — contrapresión.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // canalización cerrada
                }
            }
        }
    }
    // Al descartar `worker_txs` se cierran todos los canales de trabajadores y se propaga EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` se suspende cuando un canal acotado está lleno: en eso consiste la
contrapresión. El *fan-out* por turno rotatorio (*round-robin*) entre un canal por
cada trabajador analizador preserva la propiedad de un único consumidor de cada
`Receiver<RawRecord>`.

## 3. Etapa 2: Analizador (N trabajadores) {#3-stage-2-parser-n-workers}

`src/parser.vr`:

```verum
mount core.async.channel.{Receiver, Sender};
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.text.Text;
mount core.time.Instant;
mount self.types.{ParsedRecord, RawRecord, Severity};

public async fn parse_loop(
    rx: Receiver<RawRecord>,
    tx: Sender<ParsedRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut processed = 0;

    while let Maybe.Some(raw) = rx.recv_fut().await {
        match parse_one(&raw) {
            Result.Ok(parsed) => {
                if tx.send_async(parsed).await.is_err() { break; }
                processed += 1;
            }
            Result.Err(e) => {
                Logger.warn(f"parse error at line {raw.line_no}: {e}");
            }
        }
    }
    Logger.info(f"parser worker finished: {processed}");
    Result.Ok(processed)
}

fn parse_one(raw: &RawRecord) -> Result<ParsedRecord, Error> {
    // Formato: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` devuelve `List<Text>` directamente.
    let parts: List<Text> = raw.text.splitn(3, &" ");
    if parts.len() < 3 {
        return Result.Err(Error.new("not enough fields"));
    }
    let timestamp = parse_timestamp(&parts[0])?;
    let severity = match parts[1].as_str() {
        "DEBUG" => Severity.Debug,
        "INFO"  => Severity.Info,
        "WARN"  => Severity.Warn,
        "ERROR" => Severity.Error,
        s       => return Result.Err(Error.new(f"bad severity: {s}")),
    };
    Result.Ok(ParsedRecord {
        line_no: raw.line_no,
        timestamp,
        severity,
        message: parts[2].clone(),
    })
}

fn parse_timestamp(_s: &Text) -> Result<Instant, Error> {
    // Esbozo — un analizador de producción decodificaría marcas de tiempo ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Etapa 3: Validador {#4-stage-3-validator}

`src/validator.vr`:

```verum
mount core.async.channel.{Receiver, Sender};
mount core.base.result.Error;
mount core.context.standard.Logger;
mount self.types.{ParsedRecord, ValidRecord};

public async fn validate_loop(
    rx: Receiver<ParsedRecord>,
    tx: Sender<ValidRecord>,
) -> Result<Int, Error> using [Logger] {
    let mut valid = 0;
    let mut invalid = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        if rec.message.is_empty() {
            invalid += 1;
            Logger.debug(f"dropping empty message line {rec.line_no}");
            continue;
        }
        // Promocionar ParsedRecord -> ValidRecord (refinamiento comprobado).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Etapa 4: Escritor con reintento {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.channel.Receiver;
mount core.async.spawn_config.RetryConfig;
mount core.async.spawn_with.execute_with_retry_config;
mount core.base.result.Error;
mount core.context.standard.Logger;
mount core.io.buffer.BufWriter;
mount core.io.file.OpenOptions;
mount core.io.path.Path;
mount core.io.protocols.Write;
mount self.types.{Severity, ValidRecord};

public async fn write_loop(
    rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // Los constructores de `OpenOptions` toman `&mut self`, así que invócalos sobre una variable enlazada.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Reintenta con retroceso exponencial ante fallos transitorios de escritura.
        // `execute_with_retry_config` es síncrona y recibe
        // `fn() -> Result<T, Text>` más un `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // propagar el fallo al nursery
            }
        }
    }

    writer.flush().map_err(|e| Error.new(f"{e}"))?;
    Logger.info(f"writer finished: {written} records");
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

Cuando escribas directamente en un `AsyncFile` (sin `BufWriter`), ábrelo
con `AsyncFile.open_with_options(path.as_str(), &opts).await?` y llama a
`file.write_all(...).await?` y `file.flush().await?` (o a la función libre
`core.async.io_protocols.flush_async` para tipos `AsyncWrite` genéricos).

## 6. Orquestación — el nursery {#6-orchestration-the-nursery}

`src/main.vr`:

```verum
mount core.async.channel.{Receiver, Sender, bounded};
mount core.async.executor.RuntimeBuilder;
mount core.base.env;
mount core.base.result.Error;
mount core.context.standard.{ContextLogLevel, ContextLogRecord, Logger};
mount core.io.path.Path;
mount core.signal.ctrl_c;
mount core.sync.atomic.{AtomicBool, MemoryOrdering};
mount self.parser.parse_loop;
mount self.reader.read_from_stdin;
mount self.types.{ParsedRecord, RawRecord, ValidRecord};
mount self.validator.validate_loop;
mount self.writer.write_loop;

const PARSER_WORKERS: Int = 4;
const CHANNEL_CAPACITY: Int = 1024;

public type StdoutLogger is {
    min_level: ContextLogLevel,
};

implement StdoutLogger {
    public fn new(min_level: ContextLogLevel) -> StdoutLogger {
        StdoutLogger { min_level }
    }

    public fn log(&self, level: ContextLogLevel, message: Text) {
        if self.is_enabled(level) {
            print(f"[{level.name()}] {message}");
        }
    }
    public fn log_record(&self, record: ContextLogRecord) { self.log(record.level, record.message); }
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { level.is_enabled(self.min_level) }
    public fn trace(&self, message: Text) { self.log(ContextLogLevel.Trace, message); }
    public fn debug(&self, message: Text) { self.log(ContextLogLevel.Debug, message); }
    public fn info(&self, message: Text)  { self.log(ContextLogLevel.Info, message); }
    public fn warn(&self, message: Text)  { self.log(ContextLogLevel.Warn, message); }
    public fn error(&self, message: Text) { self.log(ContextLogLevel.Error, message); }
    public fn fatal(&self, message: Text) { self.log(ContextLogLevel.Fatal, message); }
}

async fn run_pipeline(output_path: &Path) -> Result<(), Error> using [Logger] {
    // Conecta las etapas.
    let mut worker_txs: List<Sender<RawRecord>> = List.with_capacity(PARSER_WORKERS);
    let mut worker_rxs: List<Receiver<RawRecord>> = List.with_capacity(PARSER_WORKERS);
    for _ in 0..PARSER_WORKERS {
        let (tx, rx) = bounded<RawRecord>(CHANNEL_CAPACITY);
        worker_txs.push(tx);
        worker_rxs.push(rx);
    }
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    let stopping = Shared.new(AtomicBool.new(false));
    let reader_stop = stopping.clone();
    let signal_stop = stopping.clone();

    nursery(on_error: cancel_all) {
        // Etapa 1: lector (único)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Etapa 2: trabajadores analizadores (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // solo quedan los clones de trabajadores; EOF se propaga

        // Etapa 3: validador (único)
        spawn validate_loop(parsed_rx, valid_tx);

        // Etapa 4: escritor (único)
        spawn write_loop(valid_rx, output_path);

        // Manejador de señales: Ctrl+C activa el indicador de apagado para que el lector drene limpiamente.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // El nursery espera a todos los hijos.
    } recover |e| {
        Logger.error(f"pipeline error: {e:?}");
        return Result.Err(Error.new("pipeline failed"));
    }

    Result.Ok(())
}

fn main() {
    let args = env.args();
    let out_path = match args.get(1) {
        Maybe.Some(s) => Path.from_str(&s),
        Maybe.None    => Path.from_str(&"ingest.log"),
    };

    let rt = RuntimeBuilder.new()
        .enable_work_stealing()
        .enable_io()
        .enable_time()
        .build();

    rt.block_on(async {
        provide Logger = StdoutLogger.new(ContextLogLevel.Info) in {
            run_pipeline(&out_path).await.expect("pipeline");
        }
    });
}
```

## 7. Qué ocurre en cada momento interesante {#7-what-happens-at-each-interesting-moment}

### Productor más rápido que el consumidor {#producer-faster-than-consumer}

El lector envía a 10 K/s; el analizador puede procesar 4 K/s; el escritor, 2 K/s.

- El canal del escritor (capacidad 1024) se llena.
- El validador se suspende en `tx.send_async` — contrapresión.
- El canal de salida del analizador se llena.
- Los analizadores se suspenden en su `tx.send_async`.
- Los canales de trabajadores sin procesar se llenan.
- El lector se suspende en `worker_txs[target].send_async`.
- La tasa de entrada se autorregula al ritmo del escritor.

La memoria no se desborda; no se pierde ningún mensaje.

### Un trabajador analizador entra en pánico {#a-parser-worker-panics}

- El futuro de la tarea en pánico devuelve `Result.Err(JoinError.Panicked)`.
- El `on_error: cancel_all` del nursery cancela todas las tareas hermanas.
- Cada etapa observa un canal cerrado y termina limpiamente.
- Se ejecuta el bloque `recover` del nursery; devolvemos un error desde `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Cobertura de cancelación y limpieza"}

Las lecturas atómicas compartidas primitivas preservan el valor almacenado en ambos backends.
El apagado completo sigue dependiendo de la propagación de la cancelación y de la limpieza
de recursos; el tiempo de vida de las guardas nativas sigue siendo incompleto. Comprueba el flujo
completo en el backend seleccionado. Consulta
[Compartir estado entre tareas](/es/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` se resuelve con `Signal.Int` (para conjuntos de señales
  personalizados como `SIGINT` y `SIGTERM`, llama a
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- La tarea de señales cambia `stopping.store(true, MemoryOrdering.Release)`.
- El lector observa `stopping.load(MemoryOrdering.Acquire)`, sale de su
  bucle de lectura y descarta `worker_txs`.
- Descartar los emisores propaga EOF a través de los analizadores, el validador
  y el escritor en orden, de modo que cada registro en búfer se vacía antes de que
  `run_pipeline` retorne.

Para una cancelación inmediata multietapa sin esperar a la lectura actual,
combina un `CancellationToken` o canal de difusión con
`select { ... }` en cada etapa.

## 8. Pruebas {#8-tests}

`verum test` descubre funciones `@test` y `@property` de nivel superior en
archivos bajo `tests/`. Coloca las pruebas de la canalización en `tests/pipeline_test.vr`:

```verum
mount core.async.channel.bounded;
mount core.async.timer.sleep;
mount core.context.standard.{Clock, ContextLogLevel, ContextLogRecord, Logger};
mount core.time.{Duration, Instant, SystemTime, Time};
mount cog.parser.parse_loop;
mount cog.types.{ParsedRecord, RawRecord, ValidRecord};
mount cog.validator.validate_loop;

type SilentLogger is {};

implement SilentLogger {
    public fn log(&self, level: ContextLogLevel, message: Text) {}
    public fn log_record(&self, record: ContextLogRecord) {}
    public fn is_enabled(&self, level: ContextLogLevel) -> Bool { false }
    public fn trace(&self, message: Text) {}
    public fn debug(&self, message: Text) {}
    public fn info(&self, message: Text) {}
    public fn warn(&self, message: Text) {}
    public fn error(&self, message: Text) {}
    public fn fatal(&self, message: Text) {}
}

type TestWallClock is {};

implement TestWallClock {
    public fn now(&self) -> Instant { Instant.now() }
    public fn system_time(&self) -> SystemTime { SystemTime.now() }
    public fn sleep(&self, duration: Duration) { Time.sleep(duration); }
}

@test
async fn pipeline_preserves_count() {
    provide Logger = SilentLogger {} {
        let mut input: List<Text> = List.with_capacity(100);
        for i in 0..100 {
            input.push(f"2026-04-15T00:00:{i:02} INFO Message {i}");
        }

        let (raw_tx, raw_rx) = bounded<RawRecord>(16);
        let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(16);
        let (valid_tx, valid_rx) = bounded<ValidRecord>(16);

        nursery {
            spawn async move {
                for (i, line) in input.iter().enumerate() {
                    raw_tx.send_async(RawRecord { line_no: i + 1, text: line.clone() })
                        .await.unwrap();
                }
            };
            spawn parse_loop(raw_rx, parsed_tx);
            spawn validate_loop(parsed_rx, valid_tx);

            let mut count = 0;
            while let Maybe.Some(_r) = valid_rx.recv_fut().await { count += 1; }
            assert_eq(count, 100);
        }
    }
}

@test
async fn backpressure_throttles_sender() {
    provide Clock = TestWallClock {} {
        // Consumidor lento: duerme tras cada recepción.
        let (tx, rx) = bounded<Int>(4);

        let sender_start = Clock.now();
        spawn async move {
            for i in 0..10 {
                tx.send_async(i).await.unwrap();
            }
        };

        for _ in 0..10 {
            let _ = rx.recv_fut().await.unwrap();
            sleep(Duration.millis(50)).await;
        }

        let elapsed = Clock.now().saturating_duration_since(sender_start);
        assert(elapsed.as_millis() >= 450);      // 9 pausas × 50 ms
    }
}
```

## 9. Ejecución {#9-run}

```bash
$ verum test
   test pipeline_test::pipeline_preserves_count      ... ok
   test pipeline_test::backpressure_throttles_sender ... ok
   all 2 tests passed

$ verum build --release
$ cat logs.txt | ./target/release/ingest output.log
[INFO] parser worker finished: 2500
[INFO] parser worker finished: 2503
[INFO] parser worker finished: 2497
[INFO] parser worker finished: 2500
[INFO] reader finished: 10000 lines
[INFO] validator finished: 9998 valid, 2 dropped
[INFO] writer finished: 9998 records
```

## Lo que has aprendido {#what-you-learned}

- **Los canales como pegamento de canalización.** Cada etapa es una tarea; los canales
  acotados ofrecen contrapresión automática mediante `send_async` y `recv_fut`.
- **Nursery para gestión del tiempo de vida.** Cada tarea lanzada termina
  o se cancela junto con la canalización.
- **Reintento con retroceso exponencial** mediante `execute_with_retry_config`
  y `RetryConfig` alrededor de etapas con E/S.
- **Apagado ordenado** mediante `core.signal.ctrl_c` y un indicador de parada
  `AtomicBool` — vaciando los elementos en búfer antes de salir.
- **Tipos de refinamiento en los límites de etapa.** `ValidRecord` codifica
  en el tipo que «el validador ha hecho su trabajo».

## Siguiente {#next}

- **Canalización distribuida**: reemplaza los canales por protocolos de red
  (`core.net.tcp`) y serializa los registros limpiamente.
- **Procesamiento exactamente una vez**: añade un diario en disco + escritores
  idempotentes.
- **Métricas**: añade un contexto `Metrics`; cada etapa registra el
  rendimiento, el retardo y el conteo de errores.

## Véase también {#see-also}

- **[async → canales](/es/docs/stdlib/async#channels)**
- **[Recetas de canales](/es/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Recetas de resiliencia](/es/docs/cookbook/resilience)** — reintentos, disyuntores.
- **[runtime → supervisión](/es/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  para canalizaciones de larga duración.
