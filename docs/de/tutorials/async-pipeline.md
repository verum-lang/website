---
sidebar_position: 6
title: Eine asynchrone Pipeline mit Backpressure
description: "Fan-out, Fan-in, begrenzte Kanäle, Retry, geordnetes Herunterfahren."
locale: "de"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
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

Jede Stufe ist ein Task. Kanäle verbinden sie. Die Geschwindigkeit des
Verbrauchers drosselt den Erzeuger; Fehler lösen einen Retry mit exponentiellem
Backoff aus; `Ctrl+C` leert die Pipeline geordnet.

## 1. Die Domäne {#1-the-domain}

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

Die Verfeinerung auf `ValidRecord` macht den Vertrag des Validators
tragfähig — ein `ValidRecord` beim Writer ist garantiert nicht-leer.

## 2. Stufe 1: Reader {#2-stage-1-reader}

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
        // `BufReader.next_line_async` liefert `IoResult<Maybe<Text>>`;
        // EOF ist `Maybe.None`. Es gibt kein `read_line_async`, und der
        // damit verbundene Byte-Anzahl-0-EOF-Test existiert ebenfalls nicht.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Ist die Warteschlange voll, pausieren — Erzeuger wartet auf Verbraucher.
                if tx.send(rec).await.is_err() { break; } // Pipeline geschlossen
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` pausiert, wenn der Kanal voll ist — das ist Backpressure.

## 3. Stufe 2: Parser (N Worker) {#3-stage-2-parser-n-workers}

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
    // Format: "TIMESTAMP SEVERITY MESSAGE..."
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
    // Platzhalter — ein echter Parser würde ISO 8601 usw. verarbeiten.
    Result.Ok(Instant.now())
}
```

## 4. Stufe 3: Validator {#4-stage-3-validator}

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
        // ParsedRecord -> ValidRecord hochstufen (Verfeinerung geprüft).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Stufe 4: Writer mit Retry {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` existiert nicht; der asynchrone Einstiegspunkt ist
    // `AsyncFile.open_with_options`. Zudem erwarten die OpenOptions-Builder
    // `&mut self`, werden also auf einer GEBUNDENEN Variable aufgerufen —
    // das Verketten direkt an `new()` führt zu einer Null-Dereferenzierung.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Retry mit exponentiellem Backoff bei vorübergehenden Schreibfehlern.
        let result = execute_with_retry_config(
            // `write_all` stammt aus dem `Write`-Protokoll und ist
            // SYNCHRON — `BufWriter` hat keinen asynchronen Writer.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` hat genau vier Felder, und `backoff_factor`
            // ist ein Int-Multiplikator, kein Float.
            // Es gibt kein `jitter`.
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
                break;          // Fehler an die Nursery weitergeben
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

## 6. Orchestrierung — die `nursery` {#6-orchestration-the-nursery}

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
    // Stufen verdrahten.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Stufe 1: Reader (einzeln)
        spawn read_from_stdin(raw_tx);

        // Stufe 2: Parser-Worker (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // letzter Klon freigegeben; EOF propagiert

        // Stufe 3: Validator (einzeln)
        spawn validate_loop(parsed_rx, valid_tx);

        // Stufe 4: Writer (einzeln)
        spawn write_loop(valid_rx, output_path);

        // Signal-Handler: Ctrl+C löst ein geordnetes Leerlaufen aus.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Das Freigeben aller Sender propagiert geordnetes EOF durch jede Stufe.
            drop(raw_tx);
        };

        // Die Nursery wartet auf alle Kind-Tasks.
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

## 7. Was in den entscheidenden Momenten passiert {#7-what-happens-at-each-interesting-moment}

### Erzeuger schneller als Verbraucher {#producer-faster-than-consumer}

Der Reader sendet mit 10 K/s; der Parser schafft 4 K/s; der Writer 2 K/s.

- Der Kanal des Writers (Kapazität 1024) füllt sich.
- Der Validator pausiert bei `tx.send` — Backpressure.
- Der Ausgabekanal des Parsers füllt sich.
- Die Parser pausieren bei ihrem `tx.send`.
- Der Raw-Kanal füllt sich.
- Der Reader pausiert bei `tx.send`.
- Die Eingaberate drosselt sich selbst auf die Geschwindigkeit des Writers.

Kein Speicher läuft voll; keine Nachrichten gehen verloren.

### Ein Parser-Worker stürzt ab (Panic) {#a-parser-worker-panics}

- Das Future des abgestürzten Tasks liefert `Err(JoinError.Panicked)`.
- `on_error: cancel_all` der Nursery bricht alle Geschwister-Tasks ab.
- Jede Stufe sieht einen geschlossenen Kanal und beendet sich sauber.
- Der `recover`-Block der Nursery läuft; wir geben aus `run_pipeline` einen Fehler zurück.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` wacht auf.
- Der Signal-Task gibt `raw_tx` frei. Da der Reader den anderen
  Sender-Klon hält, müssten eigentlich beide freigegeben werden: unser lokales `raw_tx`,
  und nachdem der Signal-Task seinen Klon freigegeben hat, lebt der eigene Sender
  des Readers noch — doch der Reader wird über einen separaten Abbruchmechanismus benachrichtigt...

Korrigieren wir das Herunterfahren:

:::caution{title="Abdeckung von Abbruch und Bereinigung"}

Primitive Lesezugriffe auf gemeinsame Atomics bewahren den gespeicherten Wert in beiden Backends.
Ein vollständiges Herunterfahren hängt dennoch von der Abbruchweitergabe und der
Ressourcenbereinigung ab; die Lebensdauer nativer Guards ist weiterhin unvollständig.
Prüfen Sie den gesamten Ablauf im gewählten Backend. Siehe
[Zustand zwischen Tasks teilen](/de/docs/cookbook/shared-state).
:::

```verum
// Herunterfahren über gemeinsames Flag
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// Im Reader:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // nächste Zeile lesen
}
```

Oder noch einfacher: Verwenden Sie einen Broadcast-Kanal für Shutdown-Benachrichtigungen
und `select!` in jeder Stufe.

## 8. Tests {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Testeingabe über einen In-Memory-Reader einspeisen.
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
        // Langsamer Verbraucher: nach jedem recv warten.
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
        assert(elapsed.as_millis() >= 450);      // 9 Wartezeiten × 50 ms
    }
}
```

## 9. Ausführen {#9-run}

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

## Was Sie gelernt haben {#what-you-learned}

- **Kanäle als Pipeline-Klebstoff.** Jede Stufe ist ein Task; begrenzte
  Kanäle liefern automatisches Backpressure.
- **Nursery für Lebensdauer-Management.** Jeder gestartete Task überlebt nur
  mit der Pipeline oder wird mit ihr abgebrochen.
- **Retry + Circuit Breaker** fügen sich natürlich um I/O-berührende Stufen.
- **Geordnetes Herunterfahren** über Flag + Signal-Task — kein Datenverlust
  durch `Ctrl+C`.
- **Verfeinerungstypen an Stufengrenzen.** `ValidRecord` kodiert
  „der Validator hat seine Arbeit getan“ direkt im Typ.

## Nächste Schritte {#next}

- **Verteilte Pipeline**: Ersetzen Sie Kanäle durch Netzwerkprotokolle
  (`net.tcp`) und serialisieren Sie mit `@derive(Serialize)`.
- **Exactly-Once-Verarbeitung**: Ergänzen Sie ein On-Disk-Journal und idempotente
  Writer.
- **Metriken**: Fügen Sie einen `Metrics`-Kontext hinzu; jede Stufe erfasst
  Durchsatz, Verzögerung und Fehlerzahlen.

## Siehe auch {#see-also}

- **[async → channels](/de/docs/stdlib/async#channels)**
- **[Kanäle-Cookbook](/de/docs/cookbook/channels)** — MPSC / Broadcast / Oneshot.
- **[Resilienz-Cookbook](/de/docs/cookbook/resilience)** — Retry, Circuit Breaker.
- **[runtime → supervision](/de/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  für langlebige Pipelines.
