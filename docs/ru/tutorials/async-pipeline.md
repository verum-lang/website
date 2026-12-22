---
sidebar_position: 6
title: Асинхронный конвейер с обратным давлением
description: Fan-out, fan-in, ограниченные каналы, повторные попытки и корректное завершение работы.
locale: "ru"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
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

Каждая стадия — это отдельная задача. Стадии соединены каналами. Скорость потребителя ограничивает производителя; сбои запускают повторные попытки с экспоненциальной задержкой; `Ctrl+C` корректно опустошает конвейер перед остановкой.

## 1. Предметная область {#1-the-domain}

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

Уточнение в `ValidRecord` делает контракт валидатора конструктивно значимым — на стадию записи `ValidRecord` гарантированно поступает с непустым сообщением.

## 2. Стадия 1: Читатель {#2-stage-1-reader}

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
        // `BufReader.next_line_async` возвращает `IoResult<Maybe<Text>>`;
        // конец файла (EOF) — это `Maybe.None`. Метода `read_line_async` нет,
        // как и подразумевавшейся им проверки EOF по 0 прочитанных байтов.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Если очередь заполнена, задача приостанавливается — производитель ждёт потребителя.
                if tx.send(rec).await.is_err() { break; } // конвейер закрыт
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` приостанавливает задачу, когда канал полон — это и есть обратное давление.

## 3. Стадия 2: Парсер (N воркеров) {#3-stage-2-parser-n-workers}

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
    // Заглушка — реальный парсер разбирал бы ISO 8601 и т. п.
    Result.Ok(Instant.now())
}
```

## 4. Стадия 3: Валидатор {#4-stage-3-validator}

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
        // Повышение ParsedRecord -> ValidRecord (проверяется тип-уточнение).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Стадия 4: Запись с повторными попытками {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // Метода `open_async` не существует; асинхронная точка входа —
    // `AsyncFile.open_with_options`. Кроме того, методы настройки OpenOptions принимают
    // `&mut self`, поэтому их вызывают на СВЯЗАННОЙ переменной — цепочка вызовов
    // сразу после `new()` приведёт к разыменованию null.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Повторная попытка с экспоненциальной задержкой при временных ошибках записи.
        let result = execute_with_retry_config(
            // `write_all` приходит из протокола `Write` и является
            // СИНХРОННЫМ — у `BufWriter` нет асинхронного метода записи.
            || writer.write_all(line.as_bytes()),
            // У `RetryConfig` ровно четыре поля, причём
            // `backoff_factor` — это целочисленный множитель Int, а не Float.
            // Поля `jitter` не существует.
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
                break;          // передать сбой в nursery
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

## 6. Оркестрация — `nursery` {#6-orchestration-the-nursery}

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
    // Соединяем стадии каналами.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Стадия 1: читатель (один)
        spawn read_from_stdin(raw_tx);

        // Стадия 2: воркеры парсера (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // последний клон освобождён; EOF пробрасывается дальше

        // Стадия 3: валидатор (один)
        spawn validate_loop(parsed_rx, valid_tx);

        // Стадия 4: запись (один)
        spawn write_loop(valid_rx, output_path);

        // Обработчик сигналов: Ctrl+C запускает корректное дренирование.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Освобождение всех отправителей запускает корректный EOF через каждую стадию.
            drop(raw_tx);
        };

        // Nursery дожидается завершения всех дочерних задач.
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

## 7. Что происходит в ключевые моменты {#7-what-happens-at-each-interesting-moment}

### Производитель быстрее потребителя {#producer-faster-than-consumer}

Читатель отправляет со скоростью 10 тыс./с; парсер справляется с 4 тыс./с; писатель — с 2 тыс./с.

- Канал писателя (ёмкостью 1024) заполняется.
- Валидатор приостанавливается на `tx.send` — срабатывает обратное давление.
- Выходной канал парсера заполняется.
- Парсеры приостанавливаются на своём `tx.send`.
- Канал сырых записей заполняется.
- Читатель приостанавливается на `tx.send`.
- Скорость чтения автоматически выравнивается по скорости записи.

Память не раздувается; ни одно сообщение не теряется.

### Паника в воркере парсера {#a-parser-worker-panics}

- Фьючерс упавшей задачи возвращает `Err(JoinError.Panicked)`.
- Политика `on_error: cancel_all` в `nursery` отменяет все соседние задачи.
- Каждая стадия видит закрытый канал и чисто завершает работу.
- Выполняется блок `recover` в `nursery`; функция `run_pipeline` возвращает ошибку.

### Сигнал Ctrl+C {#ctrl-c}

- Задача `wait_for_signal(Signal.Interrupt)` просыпается.
- Обработчик сигнала освобождает `raw_tx`. Поскольку читатель удерживает второй клон отправителя, фактически нужно освободить оба: наш локальный `raw_tx` и, после того как задача сигнала отпустит свой клон, собственный отправитель читателя всё ещё активен — поэтому читателя уведомляют через отдельный механизм отмены...

Скорректируем схему остановки:

:::caution{title="Покрытие отмены и очистки ресурсов"}

Чтение примитивных общих атомиков сохраняет записанное значение в обоих бэкендах. Полноценное завершение работы всё ещё зависит от распространения отмены и очистки ресурсов; время жизни нативных защитников (guard) остаётся неполным. Проверяйте весь поток целиком на выбранном бэкенде. См. [Общее состояние между задачами](/ru/docs/cookbook/shared-state).
:::

```verum
// Остановка через общий флаг
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// В читателе:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // чтение следующей строки
}
```

Или ещё проще: используйте широковещательный канал для уведомлений об остановке и `select!` на каждой стадии.

## 8. Тесты {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Подаём тестовые входные данные через Reader в памяти.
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
        // Медленный потребитель: пауза после каждого recv.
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

## Что вы узнали {#what-you-learned}

- **Каналы как связующее звено конвейера.** Каждая стадия — отдельная задача; ограниченные каналы автоматически обеспечивают обратное давление.
- **`nursery` для управления временем жизни.** Каждая порождённая задача завершается или отменяется вместе с конвейером.
- **Повторные попытки и автоматический выключатель** естественно оборачивают стадии, работающие с вводом-выводом.
- **Корректное завершение** через флаг и задачу обработки сигнала — без потери данных при `Ctrl+C`.
- **Типы-уточнения на границах стадий.** Тип `ValidRecord` фиксирует факт «валидатор выполнил свою работу» прямо на уровне типов.

## Что дальше {#next}

- **Распределённый конвейер**: замените каналы на сетевые протоколы (`net.tcp`) и сериализацию через `@derive(Serialize)`.
- **Обработка ровно один раз**: добавьте дисковый журнал и идемпотентные обработчики записи.
- **Метрики**: добавьте контекст `Metrics`; каждая стадия сможет фиксировать пропускную способность, отставание и число ошибок.

## См. также {#see-also}

- **[async → каналы](/ru/docs/stdlib/async#channels)**
- **[Рецепты каналов](/ru/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Рецепты отказоустойчивости](/ru/docs/cookbook/resilience)** — повторные попытки, автоматические выключатели.
- **[runtime → супервизия](/ru/docs/stdlib/runtime#supervision-runtime-supervisor)** — для долгоживущих конвейеров.
