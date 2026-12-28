---
sidebar_position: 6
title: "Asynchroniczny potok z ciśnieniem zwrotnym"
description: "Rozgałęzianie (fan-out), scalanie (fan-in), ograniczone kanały, ponawianie prób, kontrolowane zamykanie."
locale: "pl"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/pl/docs/tutorials/async-pipeline"
---

# Asynchroniczny potok z ciśnieniem zwrotnym {#an-async-pipeline-with-backpressure}

**Czas: 55 minut. Wymagania wstępne: [Kanały — receptury](/pl/docs/cookbook/channels),
[Nursery — receptury](/pl/docs/cookbook/nursery), [Odporność na awarie — receptury](/pl/docs/cookbook/resilience).**

Zbudujemy `ingest` — typowy strumieniowy potok ETL:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "ciśnienie zwrotne" .-> Parser
```

Każdy etap jest osobnym zadaniem (taskiem). Łączą je ograniczone kanały. Tempo
konsumenta dławi producenta; przejściowe błędy zapisu wyzwalają ponowne próby
z wykładniczym wycofywaniem (exponential backoff); `Ctrl+C` opróżnia potok
w sposób kontrolowany.

## 1. Domena {#1-the-domain}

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

Uściślenie na `ValidRecord` czyni kontrakt walidatora konstrukcyjnie nośnym
— obiekt `ValidRecord` trafiający do etapu zapisującego ma gwarancję
niepustego komunikatu.

## 2. Etap 1: Czytnik (Reader) {#2-stage-1-reader}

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
        // `BufReader.next_line_async` zwraca `IoResult<Maybe<Text>>`
        // (`Maybe.None` na EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` zawiesza wykonanie, gdy kanał jest pełny — ciśnienie zwrotne.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // potok zamknięty
                }
            }
        }
    }
    // Porzucenie `worker_txs` zamyka wszystkie kanały robocze i propaguje EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` zawiesza zadanie, gdy ograniczony kanał jest pełny — na tym
polega ciśnienie zwrotne (backpressure). Rozsyłanie karuzelowe (round-robin)
po jednym kanale na każdego pracownika parsera zachowuje własność pojedynczego
konsumenta dla każdego `Receiver<RawRecord>`.

## 3. Etap 2: Parser (N pracowników) {#3-stage-2-parser-n-workers}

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
    // `Text.splitn` zwraca bezpośrednio `List<Text>`.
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
    // Zaślepka — produkcyjny parser dekodowałby znaczniki czasu ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Etap 3: Walidator {#4-stage-3-validator}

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
        // Awans ParsedRecord -> ValidRecord (weryfikacja uściślenia).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Etap 4: Pisarz z ponawianiem prób {#5-stage-4-writer-with-retry}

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
    // Metody konstruktora `OpenOptions` przyjmują `&mut self`, wywołuj je na związanej zmiennej.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Ponawiaj próbę z wykładniczym wycofywaniem przy przejściowych błędach zapisu.
        // `execute_with_retry_config` jest synchroniczne i przyjmuje
        // `fn() -> Result<T, Text>` oraz `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // propaguj błąd do nursery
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

Podczas zapisu bezpośrednio do `AsyncFile` (bez `BufWriter`) otwórz plik
za pomocą `AsyncFile.open_with_options(path.as_str(), &opts).await?` oraz
wywołaj `file.write_all(...).await?` i `file.flush().await?` (lub wolną
funkcję `core.async.io_protocols.flush_async` dla generycznych typów
`AsyncWrite`).

## 6. Orkiestracja — nursery {#6-orchestration-the-nursery}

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
    // Połącz etapy.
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
        // Etap 1: czytnik (pojedynczy)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Etap 2: pracownicy parsera (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // pozostają tylko klony pracowników; EOF się propaguje

        // Etap 3: walidator (pojedynczy)
        spawn validate_loop(parsed_rx, valid_tx);

        // Etap 4: pisarz (pojedynczy)
        spawn write_loop(valid_rx, output_path);

        // Obsługa sygnału: Ctrl+C ustawia flagę zamykania, aby czytnik opróżnił potok czysto.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery czeka na wszystkie zadania potomne.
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

## 7. Co dzieje się w każdym kluczowym momencie {#7-what-happens-at-each-interesting-moment}

### Producent szybszy od konsumenta {#producer-faster-than-consumer}

Czytnik wysyła 10 tys./s; parser obsługuje 4 tys./s; pisarz 2 tys./s.

- Kanał pisarza (pojemność 1024) zapełnia się.
- Walidator zawiesza się na `tx.send_async` — ciśnienie zwrotne.
- Kanał wyjściowy parserów zapełnia się.
- Parsery zawieszają się na swoich `tx.send_async`.
- Kanały surowych rekordów pracowników zapełniają się.
- Czytnik zawiesza się na `worker_txs[target].send_async`.
- Tempo wejścia samoczynnie dławi się do tempa pisarza.

Pamięć nie puchnie; żaden komunikat nie zostaje zgubiony.

### Pracownik parsera wpada w panikę {#a-parser-worker-panics}

- Future spanikowanego zadania zwraca `Result.Err(JoinError.Panicked)`.
- Polityka `on_error: cancel_all` bloku `nursery` anuluje wszystkie zadania bliźniacze.
- Każdy etap obserwuje zamknięty kanał i kończy działanie czysto.
- Wykonuje się blok `recover` w `nursery`; zwracamy błąd z `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Zakres obsługi anulowania i sprzątania"}

Prymitywne odczyty współdzielonych zmiennych atomowych zachowują zapisaną
wartość w obu backendach. Pełne zamknięcie nadal zależy od propagacji
anulowania i zwalniania zasobów; czas życia strażników natywnych pozostaje
niekompletny. Przetestuj cały przepływ na wybranym backendzie. Zobacz
[Współdzielenie stanu między zadaniami](/pl/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` kończy oczekiwanie przy sygnale `Signal.Int`
  (dla niestandardowych zestawów sygnałów, takich jak `SIGINT` i `SIGTERM`,
  wywołaj `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- Zadanie obsługujące sygnał ustawia `stopping.store(true, MemoryOrdering.Release)`.
- Czytnik obserwuje `stopping.load(MemoryOrdering.Acquire)`, przerywa pętlę
  odczytu i porzuca `worker_txs`.
- Porzucenie nadawców propaguje EOF kolejno przez parsery, walidator
  i pisarza, dzięki czemu każdy zbuforowany rekord zostaje opróżniony przed
  powrotem z `run_pipeline`.

Aby uzyskać natychmiastowe anulowanie wieloetapowe bez czekania na bieżący
odczyt, połącz `CancellationToken` lub kanał rozgłoszeniowy (broadcast) z
`select { ... }` w każdym etapie.

## 8. Testy {#8-tests}

`verum test` wykrywa funkcje najwyższego poziomu `@test` i `@property` w
plikach w katalogu `tests/`. Umieść testy potoku w `tests/pipeline_test.vr`:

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
        // Wolny konsument: uśpij po każdym odbiorze.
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
        assert(elapsed.as_millis() >= 450);      // 9 uśpień × 50 ms
    }
}
```

## 9. Uruchomienie {#9-run}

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

## Czego się nauczyłeś {#what-you-learned}

- **Kanały jako spoiwo potoku.** Każdy etap jest zadaniem; ograniczone
  kanały zapewniają automatyczne ciśnienie zwrotne przez `send_async` i `recv_fut`.
- **Blok `nursery` do zarządzania cyklem życia.** Każde uruchomione zadanie
  kończy się lub zostaje anulowane razem z potokiem.
- **Ponawianie z wykładniczym wycofywaniem** przez `execute_with_retry_config`
  i `RetryConfig` wokół etapów wykonujących operacje I/O.
- **Kontrolowane zamykanie** przez `core.signal.ctrl_c` oraz flagę zatrzymania
  `AtomicBool` — opróżnianie zbuforowanych elementów przed zakończeniem.
- **Typy uściślające na granicach etapów.** `ValidRecord` koduje fakt
  „walidator wykonał swoje zadanie” bezpośrednio w typie.

## Następne kroki {#next}

- **Potok rozproszony**: zastąp kanały protokołami sieciowymi
  (`core.net.tcp`) i czystą serializacją rekordów.
- **Przetwarzanie dokładnie raz (exactly-once)**: dodaj dziennik dyskowy
  oraz idempotentne operacje zapisu.
- **Metryki**: dodaj kontekst `Metrics`; każdy etap rejestruje przepustowość,
  opóźnienie oraz liczniki błędów.

## Zobacz także {#see-also}

- **[async → kanały](/pl/docs/stdlib/async#channels)**
- **[Kanały — receptury](/pl/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Odporność na awarie — receptury](/pl/docs/cookbook/resilience)** — ponawianie prób, wyłączniki automatyczne.
- **[runtime → nadzór](/pl/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  dla długo działających potoków.
