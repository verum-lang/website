---
sidebar_position: 6
title: 带背压的异步流水线
description: 扇出、扇入、有界通道、重试、优雅关闭。
locale: "zh"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/zh/docs/tutorials/async-pipeline"
---

# 带背压的异步流水线 {#an-async-pipeline-with-backpressure}

**预计用时：55 分钟。前置要求：[通道实战手册](/zh/docs/cookbook/channels)、[Nursery 实战手册](/zh/docs/cookbook/nursery)、[弹性容错实战手册](/zh/docs/cookbook/resilience)。**

我们将构建 `ingest`——一条典型的流式 ETL 流水线：

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "背压" .-> Parser
```

每个阶段都是一个任务。通道将它们连接起来。消费者的处理速率会节流生产者；失败会触发带指数退避的重试；按下 `Ctrl+C` 则会优雅排空整条流水线。

## 1. 领域模型 {#1-the-domain}

`src/types.vr`：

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

`ValidRecord` 上的精化让校验器的契约具有实质约束力——到达写入器的 `ValidRecord` 保证非空。

## 2. 阶段 1：读取器 {#2-stage-1-reader}

`src/reader.vr`：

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
        // `BufReader.next_line_async` 返回 `IoResult<Maybe<Text>>`；
        // EOF 为 `Maybe.None`。并不存在 `read_line_async`，
        // 其隐含的字节数为 0 的 EOF 判断也不存在。
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // 如果队列已满，则挂起——生产者等待消费者。
                if tx.send(rec).await.is_err() { break; } // 流水线已关闭
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

当通道已满时 `tx.send` 会挂起——这就是背压。

## 3. 阶段 2：解析器（N 个工作任务） {#3-stage-2-parser-n-workers}

`src/parser.vr`：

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
    // 格式："TIMESTAMP SEVERITY MESSAGE..."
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
    // 占位实现——真实解析器需要处理 ISO 8601 等格式。
    Result.Ok(Instant.now())
}
```

## 4. 阶段 3：校验器 {#4-stage-3-validator}

`src/validator.vr`：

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
        // 将 ParsedRecord 提升为 ValidRecord（已检查精化约束）。
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. 阶段 4：带重试的写入器 {#5-stage-4-writer-with-retry}

`src/writer.vr`：

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` 并不存在；异步入口点是
    // `AsyncFile.open_with_options`。而且 OpenOptions 构建器接收
    // `&mut self`，因此必须在已绑定的变量上调用——直接在 `new()` 后
    // 链式调用会导致空解引用。
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // 遇到瞬时写入失败时使用指数退避重试。
        let result = execute_with_retry_config(
            // `write_all` 来自 `Write` 协议且是同步的——
            // `BufWriter` 没有异步写入器。
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` 恰好有四个字段，且
            // `backoff_factor` 是 Int 乘数而非 Float。
            // 也不存在 `jitter`。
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
                break;          // 将失败传播给 nursery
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

## 6. 编排——nursery {#6-orchestration-the-nursery}

`src/main.vr`：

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
    // 连接各个阶段。
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // 阶段 1：读取器（单任务）
        spawn read_from_stdin(raw_tx);

        // 阶段 2：解析器工作任务（N 个）
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // 释放最后一个发送端克隆；传播 EOF

        // 阶段 3：校验器（单任务）
        spawn validate_loop(parsed_rx, valid_tx);

        // 阶段 4：写入器（单任务）
        spawn write_loop(valid_rx, output_path);

        // 信号处理器：Ctrl+C 触发优雅排空。
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // 丢弃所有发送端即可通过各阶段触发优雅 EOF。
            drop(raw_tx);
        };

        // Nursery 会等待每一个子任务。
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

## 7. 每个关键时刻会发生什么 {#7-what-happens-at-each-interesting-moment}

### 生产者快于消费者 {#producer-faster-than-consumer}

读取器以 10 K/秒的速率发送；解析器可处理 4 K/秒；写入器为 2 K/秒。

- 写入器的通道（容量 1024）被填满。
- 校验器在 `tx.send` 处挂起——产生背压。
- 解析器的输出通道被填满。
- 解析器在各自的 `tx.send` 处挂起。
- 原始数据通道被填满。
- 读取器在 `tx.send` 处挂起。
- 输入速率自动节流至与写入器一致的速率。

不会发生内存爆炸；也不会丢失任何消息。

### 某个解析器工作任务 panic {#a-parser-worker-panics}

- 发生 panic 的任务的 future 返回 `Err(JoinError.Panicked)`。
- Nursery 的 `on_error: cancel_all` 取消所有兄弟任务。
- 每个阶段观测到通道关闭并干净退出。
- 执行 Nursery 的 `recover` 块；我们从 `run_pipeline` 返回一个错误。

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` 被唤醒。
- 信号任务丢弃 `raw_tx`。由于读取器还持有另一个发送端克隆，我们实际上需要丢弃两者：我们本地的 `raw_tx`，以及在信号任务丢弃其克隆后，读取器自身的发送端仍然存活——但读取器会通过一个独立的取消机制得到通知……

让我们修正关闭逻辑：

:::caution{title="取消与清理覆盖范围"}

原语共享原子读取在两个后端中均能保留所存的值。但完整的关闭流程仍然依赖于取消传播与资源清理；原生守卫的生命周期管理目前仍不完整。请在所选后端中检查整个流程。请参阅
[在任务间共享状态](/zh/docs/cookbook/shared-state)。
:::

```verum
// 通过共享标志实现关闭
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// 在读取器中：
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // 读取下一行
}
```

或者更简单地：使用一个广播通道发送关闭通知，并在每个阶段中使用 `select!`。

## 8. 测试 {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // 通过内存 Reader 注入模拟输入。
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
        // 慢消费者：每次 recv 后休眠。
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
        assert(elapsed.as_millis() >= 450);      // 9 次休眠 × 50 ms
    }
}
```

## 9. 运行 {#9-run}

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

## 你学到了什么 {#what-you-learned}

- **以通道作为流水线粘合剂。** 每个阶段都是一个任务；有界通道自动提供背压。
- **使用 Nursery 管理生命周期。** 每个派生任务的生命周期都受限于流水线，或随流水线一同取消。
- **重试 + 熔断器**能够自然地包裹涉及 I/O 的阶段。
- 通过标志位 + 信号任务实现**优雅关闭**——不会因 `Ctrl+C` 导致数据丢失。
- **阶段边界处的精化类型。** `ValidRecord` 将“校验器已完成其职责”编码到了类型之中。

## 下一步 {#next}

- **分布式流水线**：将通道替换为网络协议（`net.tcp`），并使用 `@derive(Serialize)` 进行序列化。
- **精确一次（Exactly-once）处理**：添加磁盘日志 + 幂等写入器。
- **指标监控**：添加 `Metrics` 上下文；每个阶段记录吞吐量、延迟和错误计数。

## 另请参阅 {#see-also}

- **[async → channels](/zh/docs/stdlib/async#channels)**
- **[通道实战手册](/zh/docs/cookbook/channels)** — MPSC / 广播 / 一次性通道。
- **[弹性容错实战手册](/zh/docs/cookbook/resilience)** — 重试、熔断器。
- **[runtime → supervision](/zh/docs/stdlib/runtime#supervision-runtime-supervisor)** —
  适用于长期运行的流水线。
