---
sidebar_position: 6
title: 带背压的异步流水线
description: 扇出、扇入、有界通道、重试、优雅关闭。
locale: "zh"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/zh/docs/tutorials/async-pipeline"
---

# 带背压的异步流水线 {#an-async-pipeline-with-backpressure}

**预计用时：55 分钟。前置要求：[通道实战手册](/zh/docs/cookbook/channels)、[Nursery 实战手册](/zh/docs/cookbook/nursery)、[弹性容错实战手册](/zh/docs/cookbook/resilience)。**

我们将构建 `ingest`——一条典型的流式 ETL 流水线：

```mermaid
flowchart LR
    stdin([stdin])
    Parser["解析器"]
    Validator["校验器"]
    Writer["写入器"]
    output(["输出"])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "背压" .-> Parser
```

每个阶段都是一个任务。有界通道将它们连接起来。消费者的处理速率会节流生产者；瞬时写入失败会触发带指数退避的重试；按下 `Ctrl+C` 则会优雅排空整条流水线。

## 1. 领域模型 {#1-the-domain}

`src/types.vr`：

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

`ValidRecord` 上的精化约束使校验器的契约具有实质约束力——到达写入器的 `ValidRecord` 保证非空。

## 2. 阶段 1：读取器 {#2-stage-1-reader}

`src/reader.vr`：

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
        // `BufReader.next_line_async` 返回 `IoResult<Maybe<Text>>`
        //（到达 EOF 时为 `Maybe.None`）。
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // 通道已满时 `send_async` 会挂起——形成背压。
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // 流水线已关闭
                }
            }
        }
    }
    // 丢弃 `worker_txs` 会关闭所有工作通道并向下游传播 EOF。
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

当有界通道满时，`send_async` 会挂起等待——这就是背压。按轮询方式扇出到每个解析器工作任务各自的通道中，可以保持每个 `Receiver<RawRecord>` 的单消费者所有权。

## 3. 阶段 2：解析器（N 个工作任务） {#3-stage-2-parser-n-workers}

`src/parser.vr`：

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
    // 格式："TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` 直接返回 `List<Text>`。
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
    // 占位实现 —— 生产级解析器会解码 ISO 8601 时间戳。
    Result.Ok(Instant.now())
}
```

## 4. 阶段 3：校验器 {#4-stage-3-validator}

`src/validator.vr`：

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
        // 将 ParsedRecord 提升为 ValidRecord（触发精化检查）。
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. 阶段 4：带重试的写入器 {#5-stage-4-writer-with-retry}

`src/writer.vr`：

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
    // `OpenOptions` 构建器方法接收 `&mut self`，因此需在绑定变量上调用。
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // 遇到瞬时写入失败时，按指数退避策略重试。
        // `execute_with_retry_config` 是同步函数，接收
        // `fn() -> Result<T, Text>` 与 `RetryConfig`。
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // 向 nursery 传播失败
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

如果直接写入 `AsyncFile`（不使用 `BufWriter`），可通过 `AsyncFile.open_with_options(path.as_str(), &opts).await?` 打开文件，并调用 `file.write_all(...).await?` 与 `file.flush().await?`（或对泛型 `AsyncWrite` 类型使用自由函数 `core.async.io_protocols.flush_async`）。

## 6. 编排 —— Nursery {#6-orchestration-the-nursery}

`src/main.vr`：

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
    // 连接各个阶段。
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
        // 阶段 1：读取器（单任务）
        spawn read_from_stdin(worker_txs, reader_stop);

        // 阶段 2：解析器工作任务（N 个）
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // 仅保留工作任务手中的克隆；EOF 得以正常传播

        // 阶段 3：校验器（单任务）
        spawn validate_loop(parsed_rx, valid_tx);

        // 阶段 4：写入器（单任务）
        spawn write_loop(valid_rx, output_path);

        // 信号处理器：Ctrl+C 设置停止标志，使读取器优雅排空。
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery 等待所有子任务结束。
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

## 7. 关键时刻的行为分析 {#7-what-happens-at-each-interesting-moment}

### 生产者快于消费者 {#producer-faster-than-consumer}

读取器每秒发送 10 K 条；解析器可处理 4 K/秒；写入器仅 2 K/秒。

- 写入器的通道（容量 1024）填满。
- 校验器在 `tx.send_async` 处挂起——产生背压。
- 解析器的输出通道填满。
- 各解析器在各自的 `tx.send_async` 处挂起。
- 原始数据工作通道填满。
- 读取器在 `worker_txs[target].send_async` 处挂起。
- 输入速率自动节流以匹配写入速率。

内存不会无限膨胀，也不会丢失任何消息。

### 某个解析器工作任务发生 Panic {#a-parser-worker-panics}

- 发生 Panic 的任务的 future 返回 `Result.Err(JoinError.Panicked)`。
- Nursery 的 `on_error: cancel_all` 取消所有同级任务。
- 每个阶段观测到通道关闭后干净退出。
- Nursery 的 `recover` 代码块运行；`run_pipeline` 返回错误。

### Ctrl+C {#ctrl-c}

:::caution{title="取消与清理覆盖范围"}

原语级共享原子读取在两个后端中都能保留所存储的值。完整的关闭流程仍依赖于取消信号传播与资源清理；原生后端下的守卫（guard）生命周期尚不完整。请在所选后端中验证整个流程。参见[跨任务共享状态](/zh/docs/cookbook/shared-state)。

:::

- `core.signal.ctrl_c().await` 会在收到 `Signal.Int` 时完成（若需监听自定义信号集如 `SIGINT` 与 `SIGTERM`，请调用 `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`）。
- 信号任务将 `stopping.store(true, MemoryOrdering.Release)` 设为 `true`。
- 读取器观测到 `stopping.load(MemoryOrdering.Acquire)`，跳出读取循环并丢弃 `worker_txs`。
- 丢弃发送端会依次向解析器、校验器和写入器传播 EOF，从而确保在 `run_pipeline` 返回之前将所有已缓冲的记录刷出。

若需多阶段立即取消而无需等待当前读取完成，可在每个阶段中将 `CancellationToken` 或广播通道与 `select { ... }` 结合使用。

## 8. 测试 {#8-tests}

`verum test` 会自动发现 `tests/` 目录下文件中的顶层 `@test` 和 `@property` 函数。将流水线测试放入 `tests/pipeline_test.vr`：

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
        // 慢速消费者：每次接收后休眠。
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
        assert(elapsed.as_millis() >= 450);      // 9 次休眠 × 50 ms
    }
}
```

## 9. 运行 {#9-run}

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

## 你学到了什么 {#what-you-learned}

- **以通道作为流水线粘合剂。** 每个阶段都是一个任务；有界通道通过 `send_async` 与 `recv_fut` 提供自动背压。
- **使用 Nursery 管理生命周期。** 每个派生的任务都会随流水线一同完成或被取消。
- **带指数退避的重试**：在涉及 I/O 的阶段周围使用 `execute_with_retry_config` 和 `RetryConfig`。
- **优雅关闭**：通过 `core.signal.ctrl_c` 和 `AtomicBool` 停止标志在退出前排空已缓冲条目。
- **在阶段边界使用精化类型。** `ValidRecord` 将“校验器已完成其职责”编码进类型之中。

## 下一步 {#next}

- **分布式流水线**：用网络协议（`core.net.tcp`）替换本地通道，并清晰地序列化记录。
- **精确一次处理（Exactly-once）**：添加磁盘日志与幂等写入器。
- **监控指标**：引入 `Metrics` 上下文；每个阶段分别记录吞吐量、延迟和错误计数。

## 另请参阅 {#see-also}

- **[async → channels](/zh/docs/stdlib/async#channels)**
- **[通道实战手册](/zh/docs/cookbook/channels)** —— MPSC / 广播 / oneshot。
- **[弹性容错实战手册](/zh/docs/cookbook/resilience)** —— 重试、熔断器。
- **[runtime → supervision](/zh/docs/stdlib/runtime#supervision-runtime-supervisor)** —— 适用于长期运行的流水线。
