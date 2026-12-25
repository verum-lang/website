---
sidebar_position: 6
title: Asynchroniczny potok z ciśnieniem zwrotnym
description: Rozgałęzianie (fan-out), scalanie (fan-in), ograniczone kanały, ponawianie prób, kontrolowane zamykanie.
locale: "pl"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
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

Każdy etap jest osobnym zadaniem (taskiem). Łączą je kanały. Tempo
konsumenta dławi producenta; błędy wyzwalają ponawianie prób z wykładniczym
opóźnieniem (exponential backoff); `Ctrl+C` pozwala na kontrolowane
opróżnienie potoku.

## 1. Dziedzina {#1-the-domain}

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

Typ uściślający na `ValidRecord` sprawia, że kontrakt walidatora ma
realną moc weryfikacyjną — rekord `ValidRecord` docierający do zapisującego
ma zagwarantowaną niepustą wiadomość.

## 2. Etap 1: Czytnik (Reader) {#2-stage-1-reader}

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
        // `BufReader.next_line_async` zwraca `IoResult<Maybe<Text>>`;
        // EOF to `Maybe.None`. Nie ma metody `read_line_async`, a test
        // końca pliku oparty na zerowej liczbie bajtów też nie istnieje.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Jeśli kolejka jest pełna, wstrzymaj — producent czeka na konsumenta.
                if tx.send(rec).await.is_err() { break; } // potok zamknięty
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` wstrzymuje wykonanie, gdy kanał jest pełny — na tym właśnie polega
ciśnienie zwrotne (backpressure).

## 3. Etap 2: Parser (N workerów) {#3-stage-2-parser-n-workers}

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
    // Zaślepka — prawdziwy parser obsługiwałby np. format ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Etap 3: Walidator (Validator) {#4-stage-3-validator}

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
        // Promocja ParsedRecord -> ValidRecord (sprawdzenie typu uściślającego).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Etap 4: Zapisujący (Writer) z ponawianiem prób {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` nie istnieje; asynchronicznym punktem wejścia jest
    // `AsyncFile.open_with_options`. Metody budujące `OpenOptions` przyjmują
    // `&mut self`, więc wywołuje się je na ZWIĄZANEJ zmiennej — łańcuchowe
    // wywołanie bezpośrednio na `new()` powoduje dereferencję nulla.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Ponów z wykładniczym opóźnieniem przy przejściowych błędach zapisu.
        let result = execute_with_retry_config(
            // `write_all` pochodzi z protokołu `Write` i jest
            // SYNCHRONICZNE — `BufWriter` nie ma asynchronicznego writera.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` ma dokładnie cztery pola, a `backoff_factor`
            // jest mnożnikiem typu Int, a nie Float.
            // Pole `jitter` nie istnieje.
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
                break;          // przekaż błąd do nursery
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

## 6. Orkiestracja — `nursery` {#6-orchestration-the-nursery}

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
    // Połącz etapy kanałami.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Etap 1: czytnik (pojedynczy)
        spawn read_from_stdin(raw_tx);

        // Etap 2: workery parsera (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // ostatnia kopia zwolniona; EOF przechodzi dalej

        // Etap 3: walidator (pojedynczy)
        spawn validate_loop(parsed_rx, valid_tx);

        // Etap 4: zapisujący (pojedynczy)
        spawn write_loop(valid_rx, output_path);

        // Obsługa sygnałów: Ctrl+C uruchamia kontrolowane opróżnianie potoku.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Zniszczenie wszystkich nadawców wyzwala łagodny EOF przez kolejne etapy.
            drop(raw_tx);
        };

        // Nursery czeka na wszystkie zadania potomne.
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

## 7. Co dzieje się w każdym istotnym momencie {#7-what-happens-at-each-interesting-moment}

### Producent szybszy niż konsument {#producer-faster-than-consumer}

Czytnik wysyła 10 tys./s; parser przetwarza 4 tys./s; zapisujący 2 tys./s.

- Kanał zapisującego (pojemność 1024) zapełnia się.
- Walidator wstrzymuje się na `tx.send` — ciśnienie zwrotne.
- Kanał wyjściowy parsera zapełnia się.
- Parsery wstrzymują się na swoich wywołaniach `tx.send`.
- Kanał surowych rekordów zapełnia się.
- Czytnik wstrzymuje się na `tx.send`.
- Tempo wejścia samoczynnie dostosowuje się do tempa zapisującego.

Pamięć nie puchnie bez końca i żaden komunikat nie jest tracony.

### Jeden z workerów parsera wpada w panikę {#a-parser-worker-panics}

- Future zadania, które wpadło w panikę, zwraca `Err(JoinError.Panicked)`.
- Polityka `on_error: cancel_all` w `nursery` anuluje wszystkie sąsiednie zadania.
- Każdy etap widzi zamknięty kanał i kończy działanie w czysty sposób.
- Uruchamia się blok `recover` w `nursery`; zwracamy błąd z `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` wybudza się.
- Zadanie obsługi sygnału zwalnia `raw_tx`. Ponieważ czytnik trzyma
  drugą kopię nadawcy, w praktyce zwalniamy oba: nasz lokalny `raw_tx`,
  a po zwolnieniu kopii przez zadanie sygnału własny nadawca czytnika wciąż
  żyje — ale czytnik jest powiadamiany osobnym mechanizmem anulowania...

Poprawmy ten mechanizm zamykania:

:::caution{title="Pokrycie anulowania i czyszczenia zasobów"}

Prymitywne odczyty współdzielonych zmiennych atomowych zachowują zapisaną wartość w obu backendach.
Pełne zamykanie wciąż zależy od propagacji anulowania i zwalniania
zasobów; czas życia strażników (guards) w kodzie natywnym pozostaje niekompletny. Sprawdź cały przepływ
w wybranym backendzie. Zobacz
[Współdzielenie stanu między zadaniami](/pl/docs/cookbook/shared-state).
:::

```verum
// Zamykanie przez współdzieloną flagę
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// W czytniku:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // odczytaj kolejną linię
}
```

Albo jeszcze prościej: użyj kanału rozgłoszeniowego (broadcast channel) do powiadomień
o zamykaniu oraz `select!` w każdym etapie.

## 8. Testy {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Wstrzyknij testowe dane wejściowe przez obiekt Reader w pamięci.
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
        // Wolny konsument: uśpij po każdym recv.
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
        assert(elapsed.as_millis() >= 450);      // 9 uśpień × 50 ms
    }
}
```

## 9. Uruchomienie {#9-run}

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

## Czego się nauczyłeś {#what-you-learned}

- **Kanały jako spoiwo potoku.** Każdy etap jest zadaniem; ograniczone
  kanały zapewniają automatyczne ciśnienie zwrotne.
- **Nursery do zarządzania czasem życia.** Każde uruchomione zadanie żyje tak długo,
  jak potok, albo jest razem z nim anulowane.
- **Ponawianie prób + wyłącznik obwodu (circuit breaker)** komponują się naturalnie
  wokół etapów wykonujących operacje I/O.
- **Kontrolowane zamykanie** za pomocą flagi i zadania obsługującego sygnał — bez utraty danych
  spowodowanej `Ctrl+C`.
- **Typy uściślające na granicach etapów.** `ValidRecord` koduje w systemie typów fakt,
  że „walidator wykonał swoje zadanie”.

## Następne kroki {#next}

- **Potok rozproszony**: zastąp kanały protokołami sieciowymi
  (`net.tcp`) i serializuj za pomocą `@derive(Serialize)`.
- **Przetwarzanie dokładnie raz (exactly-once)**: dodaj dziennik na dysku oraz idempotentne
  mechanizmy zapisu.
- **Metryki**: dodaj kontekst `Metrics`; każdy etap rejestruje
  przepustowość, opóźnienie i liczbę błędów.

## Zobacz też {#see-also}

- **[async → kanały](/pl/docs/stdlib/async#channels)**
- **[Kanały — receptury](/pl/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Odporność na awarie — receptury](/pl/docs/cookbook/resilience)** — ponawianie prób, wyłączniki obwodu.
- **[runtime → nadzór](/pl/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  dla długo działających potoków.
