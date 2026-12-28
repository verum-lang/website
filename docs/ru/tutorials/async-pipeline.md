---
sidebar_position: 6
title: Асинхронный конвейер с обратным давлением
description: Fan-out, fan-in, ограниченные каналы, повторные попытки и корректное завершение работы.
locale: "ru"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/ru/docs/tutorials/async-pipeline"
---

# Асинхронный конвейер с обратным давлением {#an-async-pipeline-with-backpressure}

**Время: 55 минут. Предварительные требования: [Рецепты каналов](/ru/docs/cookbook/channels),
[Рецепты nursery](/ru/docs/cookbook/nursery), [Рецепты отказоустойчивости](/ru/docs/cookbook/resilience).**

Мы создадим `ingest` — типичный потоковый ETL-конвейер:

```mermaid
flowchart LR
    stdin([stdin])
    Parser["Парсер"]
    Validator["Валидатор"]
    Writer["Запись"]
    output(["Вывод"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "обратное давление" .-> Parser
```

Каждая стадия — это отдельная задача. Их соединяют ограниченные каналы. Скорость потребителя ограничивает производителя; временные сбои записи запускают повторные попытки с экспоненциальной задержкой; `Ctrl+C` корректно опустошает конвейер перед остановкой.

## 1. Предметная область {#1-the-domain}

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

Уточнение в `ValidRecord` делает контракт валидатора конструктивно значимым — на стадию записи `ValidRecord` гарантированно поступает с непустым сообщением.

## 2. Стадия 1: Читатель {#2-stage-1-reader}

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
        // `BufReader.next_line_async` возвращает `IoResult<Maybe<Text>>`
        // (`Maybe.None` при достижении EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` приостанавливается, когда канал полон — обратное давление.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // конвейер закрыт
                }
            }
        }
    }
    // Уничтожение `worker_txs` закрывает все каналы воркеров и распространяет EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` приостанавливает задачу, когда ограниченный канал полон — это и есть обратное давление. Циклическая рассылка (round-robin fan-out) по одному каналу на каждого воркера парсера сохраняет единоличное владение потребителем для каждого `Receiver<RawRecord>`.

## 3. Стадия 2: Парсер (N воркеров) {#3-stage-2-parser-n-workers}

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
    // `Text.splitn` сразу возвращает `List<Text>`.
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
    // Заглушка — боевой парсер декодировал бы временные метки ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Стадия 3: Валидатор {#4-stage-3-validator}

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
        // Повышение ParsedRecord -> ValidRecord (проверка уточнения).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Стадия 4: Запись с повторными попытками {#5-stage-4-writer-with-retry}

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
    // Построители `OpenOptions` принимают `&mut self`, поэтому вызывайте их на связанной переменной.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Повторная попытка с экспоненциальной задержкой при временных сбоях записи.
        // `execute_with_retry_config` является синхронной и принимает
        // `fn() -> Result<T, Text>` вместе с `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // распространить сбой в nursery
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

При прямой записи в `AsyncFile` (без `BufWriter`) открывайте его через
`AsyncFile.open_with_options(path.as_str(), &opts).await?` и вызывайте
`file.write_all(...).await?` и `file.flush().await?` (либо свободную функцию
`core.async.io_protocols.flush_async` для обобщённых типов `AsyncWrite`).

## 6. Оркестрация — nursery {#6-orchestration-the-nursery}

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
    // Связываем стадии.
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
        // Стадия 1: читатель (один)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Стадия 2: воркеры парсера (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // остаются только клоны воркеров; EOF распространяется

        // Стадия 3: валидатор (один)
        spawn validate_loop(parsed_rx, valid_tx);

        // Стадия 4: запись (одна)
        spawn write_loop(valid_rx, output_path);

        // Обработчик сигналов: Ctrl+C устанавливает флаг остановки для чистого дренирования.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery ожидает завершения каждой дочерней задачи.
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

## 7. Что происходит в каждый ключевой момент {#7-what-happens-at-each-interesting-moment}

### Производитель быстрее потребителя {#producer-faster-than-consumer}

Читатель отправляет со скоростью 10 тыс./с; парсер обрабатывает 4 тыс./с; запись — 2 тыс./с.

- Канал записи (ёмкостью 1024) заполняется.
- Валидатор приостанавливается на `tx.send_async` — срабатывает обратное давление.
- Выходной канал парсера заполняется.
- Парсеры приостанавливаются на своих `tx.send_async`.
- Каналы сырых записей для воркеров заполняются.
- Читатель приостанавливается на `worker_txs[target].send_async`.
- Скорость чтения автоматически выравнивается по скорости записи.

Потребление памяти не растёт бесконтрольно; сообщения не теряются.

### Паника воркера парсера {#a-parser-worker-panics}

- Футура запаниковавшей задачи возвращает `Result.Err(JoinError.Panicked)`.
- Политика `on_error: cancel_all` в `nursery` отменяет все соседние задачи.
- Каждая стадия видит закрытый канал и чисто завершает работу.
- Выполняется блок `recover` у `nursery`; `run_pipeline` возвращает ошибку.

### Ctrl+C {#ctrl-c}

:::caution{title="Покрытие отмены и очистки ресурсов"}

Чтение примитивных разделяемых атомиков сохраняет записанное значение в обоих
бэкендах. Полноценное завершение работы по-прежнему зависит от распространения
отмены и очистки ресурсов; поддержка времени жизни нативных стражей остаётся
неполной. Проверяйте весь поток на выбранном бэкенде. См.
[Разделение состояния между задачами](/ru/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` завершается по сигналу `Signal.Int` (для
  пользовательских наборов сигналов, таких как `SIGINT` и `SIGTERM`, вызывайте
  `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- Задача обработки сигнала устанавливает `stopping.store(true, MemoryOrdering.Release)`.
- Читатель видит `stopping.load(MemoryOrdering.Acquire)`, выходит из цикла чтения и
  освобождает `worker_txs`.
- Уничтожение отправителей последовательно распространяет EOF через парсеры,
  валидатор и стадию записи, поэтому каждая буферизованная запись сбрасывается
  на диск до возврата из `run_pipeline`.

Для немедленной многостадийной отмены без ожидания завершения текущего чтения
комбинируйте `CancellationToken` или широковещательный канал с `select { ... }`
на каждой стадии.

## 8. Тесты {#8-tests}

`verum test` находит функции верхнего уровня с атрибутами `@test` и `@property`
в файлах под `tests/`. Поместите тесты конвейера в `tests/pipeline_test.vr`:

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
        // Медленный потребитель: задержка после каждого чтения.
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

## Чему вы научились {#what-you-learned}

- **Каналы как связующее звено конвейера.** Каждая стадия — это задача;
  ограниченные каналы обеспечивают автоматическое обратное давление через
  `send_async` и `recv_fut`.
- **Nursery для управления временем жизни.** Каждая порождённая задача
  завершается или отменяется вместе с конвейером.
- **Повторные попытки с экспоненциальной задержкой** через
  `execute_with_retry_config` и `RetryConfig` вокруг стадий, выполняющих
  ввод-вывод.
- **Корректное завершение работы** через `core.signal.ctrl_c` и атомарный
  флаг остановки `AtomicBool` — дренирование буферизованных элементов перед
  выходом.
- **Типы-уточнения на границах стадий.** `ValidRecord` выражает в типе гарантию
  «валидатор выполнил свою работу».

## Дальнейшие шаги {#next}

- **Распределённый конвейер**: замените каналы сетевыми протоколами
  (`core.net.tcp`) и аккуратно сериализуйте записи.
- **Обработка ровно один раз (exactly-once)**: добавьте дисковый журнал и
  идемпотентную запись.
- **Метрики**: добавьте контекст `Metrics`, чтобы каждая стадия фиксировала
  пропускную способность, отставание и счётчики ошибок.

## Смотрите также {#see-also}

- **[async → каналы](/ru/docs/stdlib/async#channels)**
- **[Рецепты каналов](/ru/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Рецепты отказоустойчивости](/ru/docs/cookbook/resilience)** — повторные попытки, предохранители.
- **[runtime → супервизия](/ru/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  для долгоживущих конвейеров.
