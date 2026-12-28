---
sidebar_position: 6
title: "Асинхронний конвеєр зі зворотним тиском"
description: "Розгалуження, зведення, обмежені канали, повторні спроби, коректне завершення."
locale: "uk"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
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

Кожен етап є задачею. Їх з'єднують обмежені канали. Швидкість споживача
стримує виробника; тимчасові збої запису запускають повторні спроби з
експоненційною затримкою; `Ctrl+C` коректно спустошує конвеєр.

## 1. Предметна область {#1-the-domain}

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

Уточнення на `ValidRecord` робить контракт валідатора опорним елементом
архітектури — `ValidRecord` на вході записувача гарантовано непорожній.

## 2. Етап 1: Читач {#2-stage-1-reader}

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
        // `BufReader.next_line_async` повертає `IoResult<Maybe<Text>>`
        // (`Maybe.None` наприкінці файлу, EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` призупиняється, коли канал заповнений — зворотний тиск.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // конвеєр закрито
                }
            }
        }
    }
    // Знищення `worker_txs` закриває кожен канал воркера й поширює EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` призупиняється, коли обмежений канал заповнений — це і є
зворотний тиск. Розгалуження за циклом (round-robin) по одному каналу на
кожного воркера парсера зберігає односпоживацьке володіння кожним
`Receiver<RawRecord>`.

## 3. Етап 2: Парсер (N воркерів) {#3-stage-2-parser-n-workers}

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
    // Формат: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` безпосередньо повертає `List<Text>`.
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
    // Заглушка — реальний парсер декодував би мітки часу ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Етап 3: Валідатор {#4-stage-3-validator}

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
        // Підвищення ParsedRecord -> ValidRecord (уточнення перевірено).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Етап 4: Записувач із повторними спробами {#5-stage-4-writer-with-retry}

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
    // Будівельники `OpenOptions` приймають `&mut self`, тому викликайте їх на зв'язаній змінній.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Повторна спроба з експоненційною затримкою при тимчасових збоях запису.
        // `execute_with_retry_config` є синхронною та приймає
        // `fn() -> Result<T, Text>` і `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // передати збій у nursery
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

Під час запису безпосередньо в `AsyncFile` (без `BufWriter`) відкрийте його
через `AsyncFile.open_with_options(path.as_str(), &opts).await?` та викличте
`file.write_all(...).await?` і `file.flush().await?` (або вільну функцію
`core.async.io_protocols.flush_async` для узагальнених типів `AsyncWrite`).

## 6. Оркестрація — nursery {#6-orchestration-the-nursery}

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
    // З'єднуємо етапи.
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
        // Етап 1: читач (один)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Етап 2: воркери парсера (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // залишилися лише клони воркерів; EOF поширюється

        // Етап 3: валідатор (один)
        spawn validate_loop(parsed_rx, valid_tx);

        // Етап 4: записувач (один)
        spawn write_loop(valid_rx, output_path);

        // Обробник сигналів: Ctrl+C встановлює прапорець завершення для чистого спустошення читача.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery чекає на кожну дочірню задачу.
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

## 7. Що відбувається у кожен важливий момент {#7-what-happens-at-each-interesting-moment}

### Виробник швидший за споживача {#producer-faster-than-consumer}

Читач надсилає 10 тис./с; парсер може обробити 4 тис./с; записувач — 2 тис./с.

- Канал записувача (місткістю 1024) заповнюється.
- Валідатор призупиняється на `tx.send_async` — зворотний тиск.
- Вихідний канал парсера заповнюється.
- Парсери призупиняються на своїх `tx.send_async`.
- Канали сирих записів для воркерів заповнюються.
- Читач призупиняється на `worker_txs[target].send_async`.
- Швидкість вхідного потоку автоматично обмежується до швидкості записувача.

Пам'ять не розростається; жодне повідомлення не губиться.

### Паніка воркера парсера {#a-parser-worker-panics}

- Future задачі, що впала в паніку, повертає `Result.Err(JoinError.Panicked)`.
- Політика `on_error: cancel_all` у `nursery` скасовує всі сусідні задачі.
- Кожен етап бачить закритий канал і коректно завершується.
- Виконується блок `recover` у `nursery`; ми повертаємо помилку з `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Покриття скасування та очищення ресурсів"}

Примітивні читання спільних атомарних змінних зберігають записане значення в обох бекендах.
Повне завершення роботи все одно залежить від поширення скасування та очищення ресурсів;
час життя нативних сторожових об'єктів (guards) залишається неповним. Перевірте весь потік
на обраному бекенді. Дивіться
[Спільний стан між задачами](/uk/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` завершується при `Signal.Int` (для власних
  наборів сигналів, як-от `SIGINT` і `SIGTERM`, викликайте
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- Задача обробки сигналу перемикає `stopping.store(true, MemoryOrdering.Release)`.
- Читач бачить `stopping.load(MemoryOrdering.Acquire)`, виходить зі свого
  циклу читання та знищує `worker_txs`.
- Знищення відправників послідовно поширює EOF крізь парсери, валідатор
  і записувач, тож кожен буферизований запис скидається на диск перед
  поверненням із `run_pipeline`.

Для негайного багатоетапного скасування без очікування поточного читання
поєднуйте `CancellationToken` або широкомовний канал із `select { ... }` на
кожному етапі.

## 8. Тести {#8-tests}

`verum test` знаходить функції верхнього рівня `@test` і `@property` у
файлах у каталозі `tests/`. Помістіть тести конвеєра до `tests/pipeline_test.vr`:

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
        // Повільний споживач: пауза після кожного отримання.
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
        assert(elapsed.as_millis() >= 450);      // 9 пауз × 50 мс
    }
}
```

## 9. Запуск {#9-run}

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

## Чого ви навчилися {#what-you-learned}

- **Канали як клей для конвеєра.** Кожен етап є задачею; обмежені
  канали автоматично забезпечують зворотний тиск через `send_async` і `recv_fut`.
- **Nursery для керування часом життя.** Кожна породжена задача завершується
  або скасовується разом із конвеєром.
- **Повторні спроби з експоненційною затримкою** через `execute_with_retry_config`
  і `RetryConfig` навколо етапів, що працюють з I/O.
- **Коректне завершення** через `core.signal.ctrl_c` і прапорець зупинки
  `AtomicBool` — зі спустошенням буферизованих елементів перед виходом.
- **Типи-уточнення на межах етапів.** `ValidRecord` фіксує в типі те,
  що «валідатор виконав свою роботу».

## Далі {#next}

- **Розподілений конвеєр**: замініть канали на мережеві протоколи
  (`core.net.tcp`) і чисто серіалізуйте записи.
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
