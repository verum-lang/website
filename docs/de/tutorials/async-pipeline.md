---
sidebar_position: 6
title: Eine asynchrone Pipeline mit Backpressure
description: "Fan-out, Fan-in, begrenzte Kanäle, Retry, geordnetes Herunterfahren."
locale: "de"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/de/docs/tutorials/async-pipeline"
---

# Eine asynchrone Pipeline mit Backpressure {#an-async-pipeline-with-backpressure}

**Dauer: 55 Minuten. Voraussetzungen: [Kanäle-Cookbook](/de/docs/cookbook/channels),
[Nursery-Cookbook](/de/docs/cookbook/nursery), [Resilienz-Cookbook](/de/docs/cookbook/resilience).**

Wir bauen `ingest` — eine typische Streaming-ETL-Pipeline:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output(["Ausgabe"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "Backpressure" .-> Parser
```

Jede Stufe ist ein Task. Begrenzte Kanäle verbinden sie. Die Geschwindigkeit
des Verbrauchers drosselt den Erzeuger; vorübergehende Schreibfehler lösen
einen Retry mit exponentiellem Backoff aus; `Ctrl+C` leert die Pipeline
geordnet.

## 1. Die Domäne {#1-the-domain}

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

Die Verfeinerung auf `ValidRecord` macht den Vertrag des Validators
tragfähig — ein `ValidRecord` beim Writer ist garantiert nicht-leer.

## 2. Stufe 1: Reader {#2-stage-1-reader}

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
        // `BufReader.next_line_async` liefert `IoResult<Maybe<Text>>`
        // (`Maybe.None` bei EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` pausiert, wenn der Kanal voll ist — Backpressure.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // Pipeline geschlossen
                }
            }
        }
    }
    // Das Verwerfen von `worker_txs` schließt jeden Worker-Kanal und propagiert EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` unterbricht, wenn ein begrenzter Kanal voll ist — das ist
Backpressure. Ein Round-Robin-Fan-out über jeweils einen Kanal pro
Parser-Worker bewahrt die Einzelverbraucher-Eigentümerschaft jedes
`Receiver<RawRecord>`.

## 3. Stufe 2: Parser (N Worker) {#3-stage-2-parser-n-workers}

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
    // Format: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` liefert direkt `List<Text>`.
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
    // Platzhalter — ein produktiver Parser würde ISO-8601-Zeitstempel dekodieren.
    Result.Ok(Instant.now())
}
```

## 4. Stufe 3: Validator {#4-stage-3-validator}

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
        // ParsedRecord -> ValidRecord hochstufen (Verfeinerung geprüft).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Stufe 4: Writer mit Retry {#5-stage-4-writer-with-retry}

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
    // `OpenOptions`-Builder erwarten `&mut self`, also auf einer gebundenen Variable aufrufen.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Retry mit exponentiellem Backoff bei vorübergehenden Schreibfehlern.
        // `execute_with_retry_config` ist synchron und erwartet
        // `fn() -> Result<T, Text>` sowie ein `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // Fehler an die Nursery weitergeben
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

Wenn Sie direkt in eine `AsyncFile` schreiben (ohne `BufWriter`), öffnen Sie
sie mit `AsyncFile.open_with_options(path.as_str(), &opts).await?` und rufen
`file.write_all(...).await?` sowie `file.flush().await?` auf (oder die freie
Funktion `core.async.io_protocols.flush_async` für generische
`AsyncWrite`-Typen).

## 6. Orchestrierung — die Nursery {#6-orchestration-the-nursery}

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
    // Stufen verdrahten.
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
        // Stufe 1: Reader (einzeln)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Stufe 2: Parser-Worker (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // nur Worker-Klone verbleiben; EOF propagiert

        // Stufe 3: Validator (einzeln)
        spawn validate_loop(parsed_rx, valid_tx);

        // Stufe 4: Writer (einzeln)
        spawn write_loop(valid_rx, output_path);

        // Signal-Handler: Ctrl+C setzt das Shutdown-Flag, damit der Reader geordnet leerläuft.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Die Nursery wartet auf jedes Kind.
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

## 7. Was in den entscheidenden Momenten passiert {#7-what-happens-at-each-interesting-moment}

### Erzeuger schneller als Verbraucher {#producer-faster-than-consumer}

Der Reader sendet mit 10 K/s; der Parser schafft 4 K/s; der Writer 2 K/s.

- Der Kanal des Writers (Kapazität 1024) füllt sich.
- Der Validator pausiert bei `tx.send_async` — Backpressure.
- Der Ausgabekanal des Parsers füllt sich.
- Die Parser pausieren bei ihrem `tx.send_async`.
- Die Raw-Worker-Kanäle füllen sich.
- Der Reader pausiert bei `worker_txs[target].send_async`.
- Die Eingaberate drosselt sich selbst auf die Geschwindigkeit des Writers.

Kein Speicher läuft voll; keine Nachrichten gehen verloren.

### Ein Parser-Worker stürzt ab (Panic) {#a-parser-worker-panics}

- Das Future des abgestürzten Tasks liefert `Result.Err(JoinError.Panicked)`.
- `on_error: cancel_all` der Nursery bricht alle Geschwister-Tasks ab.
- Jede Stufe sieht einen geschlossenen Kanal und beendet sich sauber.
- Der `recover`-Block der Nursery läuft; wir geben aus `run_pipeline` einen
  Fehler zurück.

### Ctrl+C {#ctrl-c}

:::caution{title="Abdeckung von Abbruch und Bereinigung"}

Primitive Lesezugriffe auf gemeinsame Atomics bewahren den gespeicherten Wert
in beiden Backends. Ein vollständiges Herunterfahren hängt dennoch von der
Abbruchweitergabe und der Ressourcenbereinigung ab; die Lebensdauer nativer
Guards bleibt weiterhin unvollständig. Prüfen Sie den gesamten Ablauf im
gewählten Backend. Siehe
[Zustand zwischen Tasks teilen](/de/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` löst bei `Signal.Int` aus (für eigene
  Signalmengen wie `SIGINT` und `SIGTERM` rufen Sie
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await` auf).
- Der Signal-Task setzt `stopping.store(true, MemoryOrdering.Release)`.
- Der Reader liest `stopping.load(MemoryOrdering.Acquire)`, verlässt seine
  Leseschleife und verwirft `worker_txs`.
- Das Verwerfen der Sender propagiert EOF der Reihe nach durch Parser,
  Validator und Writer, sodass jeder gepufferte Datensatz geleert wird, bevor
  `run_pipeline` zurückkehrt.

Für einen mehrstufigen sofortigen Abbruch ohne Abwarten des aktuellen
Lesevorgangs kombinieren Sie ein `CancellationToken` oder einen
Broadcast-Kanal mit `select { ... }` in jeder Stufe.

## 8. Tests {#8-tests}

`verum test` findet Top-Level-Funktionen mit `@test` und `@property` in
Dateien unter `tests/`. Legen Sie die Pipeline-Tests in `tests/pipeline_test.vr`
ab:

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
        // Langsamer Verbraucher: nach jedem Empfang warten.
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
        assert(elapsed.as_millis() >= 450);      // 9 Wartezeiten × 50 ms
    }
}
```

## 9. Ausführen {#9-run}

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

## Was Sie gelernt haben {#what-you-learned}

- **Kanäle als Pipeline-Klebstoff.** Jede Stufe ist ein Task; begrenzte
  Kanäle liefern automatisches Backpressure über `send_async` und `recv_fut`.
- **Nursery für Lebensdauer-Management.** Jeder gestartete Task beendet sich
  oder wird mit der Pipeline abgebrochen.
- **Retry mit exponentiellem Backoff** über `execute_with_retry_config` und
  `RetryConfig` rund um I/O-berührende Stufen.
- **Geordnetes Herunterfahren** über `core.signal.ctrl_c` und ein
  `AtomicBool`-Stopp-Flag — gepufferte Elemente werden vor dem Beenden
  geleert.
- **Verfeinerungstypen an Stufengrenzen.** `ValidRecord` kodiert
  „der Validator hat seine Arbeit getan“ direkt im Typ.

## Nächste Schritte {#next}

- **Verteilte Pipeline**: Ersetzen Sie Kanäle durch Netzwerkprotokolle
  (`core.net.tcp`) und serialisieren Sie Datensätze sauber.
- **Exactly-Once-Verarbeitung**: Ergänzen Sie ein On-Disk-Journal und
  idempotente Writer.
- **Metriken**: Fügen Sie einen `Metrics`-Kontext hinzu; jede Stufe erfasst
  Durchsatz, Verzögerung und Fehlerzahlen.

## Siehe auch {#see-also}

- **[async → channels](/de/docs/stdlib/async#channels)**
- **[Kanäle-Cookbook](/de/docs/cookbook/channels)** — MPSC / Broadcast / Oneshot.
- **[Resilienz-Cookbook](/de/docs/cookbook/resilience)** — Retry, Circuit Breaker.
- **[runtime → supervision](/de/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  für langlebige Pipelines.
