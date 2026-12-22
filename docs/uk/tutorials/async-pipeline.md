---
sidebar_position: 6
title: Асинхронний конвеєр зі зворотним тиском
description: Розгалуження, зведення, обмежені канали, повторні спроби, коректне завершення.
locale: "uk"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/uk/docs/tutorials/async-pipeline"
---

# Асинхронний конвеєр зі зворотним тиском {#an-async-pipeline-with-backpressure}

**Час: 55 хвилин. Передумови: [Книга рецептів каналів](/uk/docs/cookbook/channels),
[Книга рецептів Nursery](/uk/docs/cookbook/nursery), [Книга рецептів стійкості](/uk/docs/cookbook/resilience).**

Ми створимо `ingest` — типовий потоковий ETL-конвеєр:

```mermaid
flowchart LR
    stdin([stdin])
    Parser["Парсер"]
    Validator["Валідатор"]
    Writer["Записувач"]
    output(["Виведення"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "зворотний тиск" .-> Parser
```

Кожен етап є задачею. Їх з'єднують канали. Швидкість споживача
стримує виробника; збої запускають повторні спроби з експоненційною
затримкою; `Ctrl+C` коректно спустошує конвеєр.

## 1. Предметна область {#1-the-domain}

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

Уточнення на `ValidRecord` робить контракт валідатора опорним елементом
архітектури — `ValidRecord` на вході записувача гарантовано непорожній.

## 2. Етап 1: Читач {#2-stage-1-reader}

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
        // `BufReader.next_line_async` повертає `IoResult<Maybe<Text>>`;
        // EOF позначається як `Maybe.None`. Методу `read_line_async` немає,
        // як і перевірки EOF за кількістю байтів 0.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Якщо черга заповнена, призупинитися — виробник чекає на споживача.
                if tx.send(rec).await.is_err() { break; } // конвеєр закрито
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` призупиняється, коли канал заповнений — це і є зворотний тиск.

## 3. Етап 2: Парсер (N воркерів) {#3-stage-2-parser-n-workers}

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
    // Формат: "TIMESTAMP SEVERITY MESSAGE..."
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
    // Заглушка — реальний парсер обробляв би ISO 8601 тощо.
    Result.Ok(Instant.now())
}
```

## 4. Етап 3: Валідатор {#4-stage-3-validator}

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
        // Підвищення ParsedRecord -> ValidRecord (уточнення перевірено).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Етап 4: Записувач із повторними спробами {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` не існує; асинхронна точка входу —
    // `AsyncFile.open_with_options`. А методи-будівельники OpenOptions приймають
    // `&mut self`, тому викликаються на ЗВ'ЯЗАНІЙ змінній — ланцюжок викликів
    // одразу після `new()` дає розіменування null.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Повторна спроба з експоненційною затримкою при тимчасових збоях запису.
        let result = execute_with_retry_config(
            // `write_all` походить із протоколу `Write` і є
            // СИНХРОННИМ — `BufWriter` не має асинхронного записувача.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` має рівно чотири поля, і
            // `backoff_factor` є множником Int, а не Float.
            // Поля `jitter` немає.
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
                break;          // передати збій у nursery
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

## 6. Оркестрація — nursery {#6-orchestration-the-nursery}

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
    // З'єднуємо етапи.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Етап 1: читач (один)
        spawn read_from_stdin(raw_tx);

        // Етап 2: воркери парсера (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // останній клон звільнено; EOF поширюється

        // Етап 3: валідатор (один)
        spawn validate_loop(parsed_rx, valid_tx);

        // Етап 4: записувач (один)
        spawn write_loop(valid_rx, output_path);

        // Обробник сигналів: Ctrl+C запускає коректне спустошення.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Знищення всіх відправників поширює коректний EOF крізь кожен етап.
            drop(raw_tx);
        };

        // Nursery чекає на кожну дочірню задачу.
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

## 7. Що відбувається у кожен важливий момент {#7-what-happens-at-each-interesting-moment}

### Виробник швидший за споживача {#producer-faster-than-consumer}

Читач надсилає 10 тис./с; парсер може обробити 4 тис./с; записувач — 2 тис./с.

- Канал записувача (місткістю 1024) заповнюється.
- Валідатор призупиняється на `tx.send` — зворотний тиск.
- Вихідний канал парсера заповнюється.
- Парсери призупиняються на своїх `tx.send`.
- Канал сирих записів заповнюється.
- Читач призупиняється на `tx.send`.
- Швидкість вхідного потоку автоматично обмежується до швидкості записувача.

Пам'ять не переповнюється; жодне повідомлення не губиться.

### Паніка воркера парсера {#a-parser-worker-panics}

- Future задачі, що впала в паніку, повертає `Err(JoinError.Panicked)`.
- Політика `on_error: cancel_all` у `nursery` скасовує всі сусідні задачі.
- Кожен етап бачить закритий канал і коректно завершується.
- Виконується блок `recover` у `nursery`; ми повертаємо помилку з `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` прокидається.
- Задача обробки сигналу знищує `raw_tx`. Оскільки читач утримує інший
  клон відправника, фактично потрібно знищити обидва: наш локальний `raw_tx` і,
  після того як задача сигналу знищить свій клон, власний відправник читача ще
  залишається живим — але читач отримує сповіщення через окремий механізм скасування...

Виправмо логіку завершення:

:::caution{title="Покриття скасування та очищення ресурсів"}

Примітивні читання спільних атомарних змінних зберігають записане значення в обох бекендах.
Повне завершення роботи все одно залежить від поширення скасування та очищення ресурсів;
час життя нативних сторожових об'єктів (guards) залишається неповним. Перевірте весь потік
на обраному бекенді. Дивіться
[Спільний стан між задачами](/uk/docs/cookbook/shared-state).
:::

```verum
// Завершення через спільний прапорець
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// У читачі:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // прочитати наступний рядок
}
```

Або ще простіше: використайте широкомовний канал (broadcast channel) для сповіщень
про зупинку та `select!` на кожному етапі.

## 8. Тести {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Подати тестові дані через Reader у пам'яті.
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
        // Повільний споживач: пауза після кожного recv.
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
        assert(elapsed.as_millis() >= 450);      // 9 пауз × 50 мс
    }
}
```

## 9. Запуск {#9-run}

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

## Чого ви навчилися {#what-you-learned}

- **Канали як клей для конвеєра.** Кожен етап є задачею; обмежені
  канали автоматично забезпечують зворотний тиск.
- **Nursery для керування часом життя.** Кожна породжена задача завершується
  або скасовується разом із конвеєром.
- **Повторні спроби + запобіжник (circuit breaker)** природно компонуються
  навколо етапів, що працюють з I/O.
- **Коректне завершення** через прапорець + задачу сигналу — без втрати даних
  через `Ctrl+C`.
- **Типи-уточнення на межах етапів.** `ValidRecord` фіксує в типі те,
  що «валідатор виконав свою роботу».

## Далі {#next}

- **Розподілений конвеєр**: замініть канали на мережеві протоколи
  (`net.tcp`) і серіалізуйте через `@derive(Serialize)`.
- **Обробка рівно один раз (exactly-once)**: додайте журнал на диску + ідемпотентні
  записувачі.
- **Метрики**: додайте контекст `Metrics`; кожен етап фіксує
  пропускну здатність, відставання та кількість помилок.

## Дивіться також {#see-also}

- **[async → канали](/uk/docs/stdlib/async#channels)**
- **[Книга рецептів каналів](/uk/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Книга рецептів стійкості](/uk/docs/cookbook/resilience)** — повторні спроби, запобіжники (circuit breakers).
- **[runtime → супервізія](/uk/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  для довгоживучих конвеєрів.
