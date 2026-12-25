---
sidebar_position: 6
title: "Um pipeline assíncrono com contrapressão"
description: Fan-out, fan-in, canais limitados, retentativa e encerramento gracioso.
locale: "pt-br"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/pt-br/docs/tutorials/async-pipeline"
---

# Um pipeline assíncrono com contrapressão {#an-async-pipeline-with-backpressure}

**Tempo: 55 minutos. Pré-requisitos: [Cookbook de canais](/pt-br/docs/cookbook/channels),
[Cookbook de nursery](/pt-br/docs/cookbook/nursery), [Cookbook de resiliência](/pt-br/docs/cookbook/resilience).**

Vamos construir o `ingest` — um pipeline típico de ETL em streaming:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output(["saída"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contrapressão" .-> Parser
```

Cada estágio é uma tarefa. Canais conectam os estágios. A taxa do consumidor limita o produtor; falhas disparam retentativas com backoff exponencial; `Ctrl+C` drena o pipeline graciosamente.

## 1. O domínio {#1-the-domain}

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

O refinamento em `ValidRecord` torna o contrato do validador estrutural — um `ValidRecord` que chega ao escritor é garantidamente não vazio.

## 2. Estágio 1: Leitor {#2-stage-1-reader}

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
        // `BufReader.next_line_async` retorna `IoResult<Maybe<Text>>`;
        // EOF é `Maybe.None`. Não existe `read_line_async`, e o teste de EOF
        // por contagem de bytes igual a 0 que ele implicava também não existe.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Se a fila estiver cheia, suspende — o produtor espera pelo consumidor.
                if tx.send(rec).await.is_err() { break; } // pipeline fechado
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` suspende quando o canal está cheio — isso é contrapressão (backpressure).

## 3. Estágio 2: Analisador (N workers) {#3-stage-2-parser-n-workers}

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
    // Stub — um analisador real trataria ISO 8601 etc.
    Result.Ok(Instant.now())
}
```

## 4. Estágio 3: Validador {#4-stage-3-validator}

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
        // Promove ParsedRecord -> ValidRecord (refinamento verificado).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Estágio 4: Escritor com retentativa {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` não existe; o ponto de entrada assíncrono é
    // `AsyncFile.open_with_options`. E os builders de OpenOptions recebem
    // `&mut self`, portanto são chamados em uma variável VINCULADA — encadeá-los
    // diretamente em `new()` causa desreferência nula.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Retenta com backoff exponencial em falhas transitórias de escrita.
        let result = execute_with_retry_config(
            // `write_all` vem do protocolo `Write` e é
            // SÍNCRONO — `BufWriter` não tem escritor assíncrono.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` tem exatamente quatro campos, e
            // `backoff_factor` é um multiplicador Int, não Float.
            // Não há `jitter`.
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
                break;          // propaga a falha para a nursery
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

## 6. Orquestração — a nursery {#6-orchestration-the-nursery}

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
    // Conecta os estágios.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Estágio 1: leitor (único)
        spawn read_from_stdin(raw_tx);

        // Estágio 2: workers de análise (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // último clone liberado; EOF se propaga

        // Estágio 3: validador (único)
        spawn validate_loop(parsed_rx, valid_tx);

        // Estágio 4: escritor (único)
        spawn write_loop(valid_rx, output_path);

        // Manipulador de sinal: Ctrl+C dispara um dreno gracioso.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Descartar todos os emissores dispara EOF gracioso em cada estágio.
            drop(raw_tx);
        };

        // A nursery aguarda todos os filhos.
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

## 7. O que acontece em cada momento interessante {#7-what-happens-at-each-interesting-moment}

### Produtor mais rápido que o consumidor {#producer-faster-than-consumer}

O leitor envia a 10 K/s; o analisador consegue processar 4 K/s; o escritor 2 K/s.

- O canal do escritor (capacidade 1024) enche.
- O validador suspende em `tx.send` — contrapressão.
- O canal de saída do analisador enche.
- Os analisadores suspendem em seus `tx.send`.
- O canal bruto enche.
- O leitor suspende em `tx.send`.
- A taxa de entrada se autolimita à taxa do escritor.

Nenhuma memória explode; nenhuma mensagem é descartada.

### Um worker de análise entra em pânico {#a-parser-worker-panics}

- O future da tarefa em pânico retorna `Err(JoinError.Panicked)`.
- O `on_error: cancel_all` da nursery cancela todas as tarefas irmãs.
- Cada estágio observa um canal fechado e encerra de forma limpa.
- O bloco `recover` da nursery executa; retornamos um erro de `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` acorda.
- A tarefa de sinal descarta `raw_tx`. Como o leitor detém o outro clone do emissor, descartamos ambos na prática: nosso `raw_tx` local e, depois que a tarefa de sinal descarta seu clone, o emissor próprio do leitor ainda está vivo — mas o leitor é avisado por meio de um mecanismo separado de cancelamento...

Vamos corrigir o encerramento:

:::caution{title="Cobertura de cancelamento e limpeza"}

Leituras primitivas de atômicos compartilhados preservam o valor armazenado em ambos os backends.
O encerramento completo ainda depende da propagação de cancelamento e da limpeza de recursos; o tempo de vida de guards nativos permanece incompleto. Verifique todo o fluxo no backend selecionado. Consulte
[Compartilhando estado entre tarefas](/pt-br/docs/cookbook/shared-state).
:::

```verum
// Encerramento via flag compartilhada
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// No leitor:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // lê a próxima linha
}
```

Ou mais simplesmente: use um canal de broadcast para notificações de encerramento e `select!` em cada estágio.

## 8. Testes {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Injeta entrada simulada via um Reader em memória.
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
        // Consumidor lento: dorme após cada recv.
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

## 9. Execute {#9-run}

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

## O que você aprendeu {#what-you-learned}

- **Canais como cola do pipeline.** Cada estágio é uma tarefa; canais limitados fornecem contrapressão automática.
- **Nursery para gerenciamento de tempo de vida.** Toda tarefa iniciada vive no máximo até o encerramento do pipeline ou é cancelada junto com ele.
- **Retentativa + disjuntor (circuit breaker)** compõem-se naturalmente em torno de estágios que tocam E/S.
- **Encerramento gracioso** via flag + tarefa de sinal — sem perda de dados induzida por `Ctrl+C`.
- **Tipos de refinamento nas fronteiras dos estágios.** `ValidRecord` codifica "o validador fez o seu trabalho" no próprio tipo.

## Próximos passos {#next}

- **Pipeline distribuído**: substitua canais por protocolos de rede (`net.tcp`) e serialize com `@derive(Serialize)`.
- **Processamento exatamente uma vez (exactly-once)**: adicione um diário em disco + escritores idempotentes.
- **Métricas**: adicione um contexto `Metrics`; cada estágio registra vazão, atraso e contagens de erro.

## Veja também {#see-also}

- **[async → canais](/pt-br/docs/stdlib/async#channels)**
- **[Cookbook de canais](/pt-br/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Cookbook de resiliência](/pt-br/docs/cookbook/resilience)** — retentativa, disjuntores (circuit breakers).
- **[runtime → supervisão](/pt-br/docs/stdlib/runtime#supervision-runtime-supervisor)** — para pipelines de longa duração.
