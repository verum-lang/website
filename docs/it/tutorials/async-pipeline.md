---
sidebar_position: 6
title: Una pipeline asincrona con contropressione
description: Fan-out, fan-in, canali limitati, retry e arresto controllato.
locale: "it"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/it/docs/tutorials/async-pipeline"
---

# Una pipeline asincrona con contropressione {#an-async-pipeline-with-backpressure}

**Tempo: 55 minuti. Prerequisiti: [Ricettario sui canali](/it/docs/cookbook/channels),
[Ricettario su nursery](/it/docs/cookbook/nursery), [Ricettario sulla resilienza](/it/docs/cookbook/resilience).**

Costruiremo `ingest` — una tipica pipeline ETL in streaming:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "contropressione" .-> Parser
```

Ogni fase è un task. Canali limitati li collegano tra loro. La velocità
del consumatore regola quella del produttore; i fallimenti transitori di
scrittura attivano un retry con backoff esponenziale; `Ctrl+C` svuota
la pipeline in modo controllato.

## 1. Il dominio {#1-the-domain}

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

Il raffinamento su `ValidRecord` rende portante il contratto del
validatore — un `ValidRecord` al writer è garantito non vuoto.

## 2. Fase 1: Reader {#2-stage-1-reader}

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
        // `BufReader.next_line_async` restituisce `IoResult<Maybe<Text>>`
        // (`Maybe.None` a EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` cede il controllo quando il canale è pieno — contropressione.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // pipeline chiusa
                }
            }
        }
    }
    // Il drop di `worker_txs` chiude ogni canale dei worker e propaga EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` si sospende quando un canale limitato è pieno — questa è la
contropressione. Il fan-out round-robin su un canale per ciascun worker
parser preserva la proprietà a singolo consumatore di ogni
`Receiver<RawRecord>`.

## 3. Fase 2: Parser (N worker) {#3-stage-2-parser-n-workers}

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
    // `Text.splitn` restituisce direttamente `List<Text>`.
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
    // Stub — un parser di produzione decodificherebbe timestamp ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Fase 3: Validator {#4-stage-3-validator}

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
        // Promuove ParsedRecord -> ValidRecord (raffinamento verificato).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Fase 4: Writer con retry {#5-stage-4-writer-with-retry}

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
    // I builder di `OpenOptions` prendono `&mut self`, quindi vanno chiamati su una variabile associata.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Riprova con backoff esponenziale su fallimenti transitori di scrittura.
        // `execute_with_retry_config` è sincrono e accetta
        // `fn() -> Result<T, Text>` più una `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // propaga il fallimento alla nursery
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

Quando si scrive direttamente su un `AsyncFile` (senza `BufWriter`),
aprilo con `AsyncFile.open_with_options(path.as_str(), &opts).await?` e
chiama `file.write_all(...).await?` e `file.flush().await?` (oppure la
funzione libera `core.async.io_protocols.flush_async` per tipi
`AsyncWrite` generici).

## 6. Orchestrazione — la nursery {#6-orchestration-the-nursery}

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
    // Collega le fasi.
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
        // Fase 1: reader (singolo)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Fase 2: worker parser (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // restano solo i cloni dei worker; EOF si propaga

        // Fase 3: validator (singolo)
        spawn validate_loop(parsed_rx, valid_tx);

        // Fase 4: writer (singolo)
        spawn write_loop(valid_rx, output_path);

        // Gestore dei segnali: Ctrl+C imposta il flag di arresto così il reader svuota in modo pulito.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // La nursery attende ogni task figlio.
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

## 7. Cosa succede nei momenti chiave {#7-what-happens-at-each-interesting-moment}

### Produttore più veloce del consumatore {#producer-faster-than-consumer}

Il reader invia a 10 K/sec; il parser riesce a gestire 4 K/sec; il writer 2 K/sec.

- Il canale del writer (capacità 1024) si riempie.
- Il validator si sospende su `tx.send_async` — contropressione.
- Il canale di uscita del parser si riempie.
- I parser si sospendono sul proprio `tx.send_async`.
- I canali dei worker raw si riempiono.
- Il reader si sospende su `worker_txs[target].send_async`.
- Il ritmo di ingresso si autoregola su quello del writer.

La memoria non esplode; nessun messaggio viene perso.

### Un worker parser va in panic {#a-parser-worker-panics}

- Il future del task andato in panic restituisce `Result.Err(JoinError.Panicked)`.
- `on_error: cancel_all` della nursery cancella tutti i task fratelli.
- Ogni fase rileva un canale chiuso ed esce in modo pulito.
- Il blocco `recover` della nursery viene eseguito; restituiamo un errore da `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Copertura di cancellazione e pulizia"}

Le letture primitive su atomici condivisi preservano il valore memorizzato in entrambi i backend.
L'arresto completo dipende ancora dalla propagazione della cancellazione e dalla pulizia delle
risorse; la durata nativa delle guardie rimane incompleta. Verifica l'intero flusso
nel backend selezionato. Vedi
[Condivisione dello stato tra task](/it/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` si risolve su `Signal.Int` (per insiemi di
  segnali personalizzati come `SIGINT` e `SIGTERM`, chiama
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- Il task del segnale attiva `stopping.store(true, MemoryOrdering.Release)`.
- Il reader rileva `stopping.load(MemoryOrdering.Acquire)`, esce dal
  ciclo di lettura e rilascia `worker_txs`.
- Il drop dei mittenti propaga EOF attraverso i parser, il validator e
  il writer in ordine, cosicché ogni record nel buffer venga scritto su
  disco prima che `run_pipeline` ritorni.

Per una cancellazione immediata su più fasi senza attendere la lettura
corrente, combina un `CancellationToken` o un canale broadcast con
`select { ... }` in ciascuna fase.

## 8. Test {#8-tests}

`verum test` individua le funzioni di primo livello `@test` e `@property`
nei file sotto `tests/`. Inserisci i test della pipeline in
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
        // Consumatore lento: attesa dopo ogni ricezione.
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
        assert(elapsed.as_millis() >= 450);      // 9 attese × 50 ms
    }
}
```

## 9. Esecuzione {#9-run}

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

## Cosa hai imparato {#what-you-learned}

- **Canali come collante della pipeline.** Ogni fase è un task; i canali
  limitati forniscono automaticamente la contropressione tramite `send_async`
  e `recv_fut`.
- **Nursery per la gestione del ciclo di vita.** Ogni task generato termina
  o viene cancellato insieme alla pipeline.
- **Retry con backoff esponenziale** tramite `execute_with_retry_config`
  e `RetryConfig` attorno alle fasi che effettuano I/O.
- **Arresto controllato** tramite `core.signal.ctrl_c` e un flag di arresto
  `AtomicBool` — svuotando gli elementi bufferizzati prima dell'uscita.
- **Tipi di raffinamento ai confini tra fasi.** `ValidRecord` codifica nel tipo
  la garanzia che il validatore ha svolto il proprio compito.

## Prossimi passi {#next}

- **Pipeline distribuita**: sostituisci i canali con protocolli di rete
  (`core.net.tcp`) e serializza i record in modo pulito.
- **Elaborazione exactly-once**: aggiungi un journal su disco + writer
  idempotenti.
- **Metriche**: aggiungi un contesto `Metrics`; ogni fase registra
  throughput, latenza e conteggio degli errori.

## Vedi anche {#see-also}

- **[async → channels](/it/docs/stdlib/async#channels)**
- **[Ricettario sui canali](/it/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Ricettario sulla resilienza](/it/docs/cookbook/resilience)** — retry, circuit breaker.
- **[runtime → supervision](/it/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  per pipeline a lunga durata.
