---
sidebar_position: 6
title: "Um pipeline assíncrono com contrapressão"
description: Fan-out, fan-in, canais limitados, retentativa e encerramento gracioso.
locale: "pt-br"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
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
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contrapressão" .-> Parser
```

Cada estágio é uma tarefa. Canais limitados os conectam. A taxa do consumidor
restringe o produtor; falhas transitórias de escrita disparam retentativa com
backoff exponencial; `Ctrl+C` drena o pipeline graciosamente.

## 1. O domínio {#1-the-domain}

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

O refinamento em `ValidRecord` torna o contrato do validador estrutural —
um `ValidRecord` no escritor é garantidamente não vazio.

## 2. Estágio 1: Leitor {#2-stage-1-reader}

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
        // `BufReader.next_line_async` retorna `IoResult<Maybe<Text>>`
        // (`Maybe.None` no EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` suspende quando o canal está cheio — contrapressão.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // pipeline fechado
                }
            }
        }
    }
    // Descartar `worker_txs` fecha todos os canais de worker e propaga EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` suspende quando um canal limitado está cheio — isso é
contrapressão. O fan-out round-robin entre um canal por worker de análise
preserva a posse de consumidor único de cada `Receiver<RawRecord>`.

## 3. Estágio 2: Analisador (N workers) {#3-stage-2-parser-n-workers}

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
    // `Text.splitn` retorna `List<Text>` diretamente.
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
    // Stub — um analisador de produção decodificaria timestamps ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Estágio 3: Validador {#4-stage-3-validator}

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
        // Promove ParsedRecord -> ValidRecord (refinamento verificado).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Estágio 4: Escritor com retentativa {#5-stage-4-writer-with-retry}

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
    // Construtores de `OpenOptions` recebem `&mut self`, portanto chame-os em uma variável vinculada.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Retenta com backoff exponencial em falhas transitórias de escrita.
        // `execute_with_retry_config` é síncrona e recebe
        // `fn() -> Result<T, Text>` mais um `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // propaga a falha para a nursery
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

Ao escrever diretamente em um `AsyncFile` (sem `BufWriter`), abra-o
com `AsyncFile.open_with_options(path.as_str(), &opts).await?` e chame
`file.write_all(...).await?` e `file.flush().await?` (ou a função livre
`core.async.io_protocols.flush_async` para tipos `AsyncWrite`
genéricos).

## 6. Orquestração — a nursery {#6-orchestration-the-nursery}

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
    // Conecta os estágios.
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
        // Estágio 1: leitor (único)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Estágio 2: workers de análise (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // restam apenas os clones dos workers; EOF se propaga

        // Estágio 3: validador (único)
        spawn validate_loop(parsed_rx, valid_tx);

        // Estágio 4: escritor (único)
        spawn write_loop(valid_rx, output_path);

        // Manipulador de sinal: Ctrl+C define a flag de encerramento para o leitor drenar de forma limpa.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // A nursery aguarda todos os filhos.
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

## 7. O que acontece em cada momento interessante {#7-what-happens-at-each-interesting-moment}

### Produtor mais rápido que o consumidor {#producer-faster-than-consumer}

O leitor envia a 10 K/s; o analisador consegue processar 4 K/s; o escritor 2 K/s.

- O canal do escritor (capacidade 1024) enche.
- O validador suspende em `tx.send_async` — contrapressão.
- O canal de saída do analisador enche.
- Os analisadores suspendem em seus `tx.send_async`.
- Os canais brutos dos workers enchem.
- O leitor suspende em `worker_txs[target].send_async`.
- A taxa de entrada se autolimita à taxa do escritor.

Nenhuma memória explode; nenhuma mensagem é descartada.

### Um worker de análise entra em pânico {#a-parser-worker-panics}

- O future da tarefa em pânico retorna `Result.Err(JoinError.Panicked)`.
- O `on_error: cancel_all` da nursery cancela todas as tarefas irmãs.
- Cada estágio observa um canal fechado e encerra de forma limpa.
- O bloco `recover` da nursery executa; retornamos um erro de `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Cobertura de cancelamento e limpeza"}

Leituras primitivas de atômicos compartilhados preservam o valor armazenado
em ambos os backends. O encerramento completo ainda depende da propagação de
cancelamento e da limpeza de recursos; o tempo de vida de guards nativos
permanece incompleto. Verifique todo o fluxo no backend selecionado. Consulte
[Compartilhando estado entre tarefas](/pt-br/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` resolve em `Signal.Int` (para conjuntos
  personalizados de sinais, como `SIGINT` e `SIGTERM`, chame
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- A tarefa de sinal ativa `stopping.store(true, MemoryOrdering.Release)`.
- O leitor observa `stopping.load(MemoryOrdering.Acquire)`, sai do laço
  de leitura e descarta `worker_txs`.
- Descartar os emissores propaga EOF pelos analisadores, validador e
  escritor em ordem, de modo que cada registro em buffer é descarregado
  antes que `run_pipeline` retorne.

Para cancelamento imediato em múltiplos estágios sem aguardar a leitura
atual, combine um `CancellationToken` ou canal de broadcast com
`select { ... }` em cada estágio.

## 8. Testes {#8-tests}

`verum test` descobre funções `@test` e `@property` de nível superior em
arquivos sob `tests/`. Coloque os testes do pipeline em
`tests/pipeline_test.vr`:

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
        // Consumidor lento: dorme após cada recebimento.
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

## 9. Execute {#9-run}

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

## O que você aprendeu {#what-you-learned}

- **Canais como cola do pipeline.** Cada estágio é uma tarefa; canais
  limitados fornecem contrapressão automática via `send_async` e
  `recv_fut`.
- **Nursery para gerenciamento de tempo de vida.** Toda tarefa iniciada
  termina ou é cancelada junto com o pipeline.
- **Retentativa com backoff exponencial** via `execute_with_retry_config`
  e `RetryConfig` em torno de estágios que tocam E/S.
- **Encerramento gracioso** via `core.signal.ctrl_c` e uma flag de parada
  `AtomicBool` — drenando itens em buffer antes de sair.
- **Tipos de refinamento nas fronteiras dos estágios.** `ValidRecord`
  codifica «o validador fez o seu trabalho» no próprio tipo.

## Próximos passos {#next}

- **Pipeline distribuído**: substitua canais por protocolos de rede
  (`core.net.tcp`) e serialize registros de forma limpa.
- **Processamento exatamente uma vez (exactly-once)**: adicione um diário
  em disco + escritores idempotentes.
- **Métricas**: adicione um contexto `Metrics`; cada estágio registra
  vazão, atraso e contagens de erro.

## Veja também {#see-also}

- **[async → canais](/pt-br/docs/stdlib/async#channels)**
- **[Cookbook de canais](/pt-br/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Cookbook de resiliência](/pt-br/docs/cookbook/resilience)** — retentativa, disjuntores (circuit breakers).
- **[runtime → supervisão](/pt-br/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  para pipelines de longa duração.
