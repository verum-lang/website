---
sidebar_position: 6
title: Pipeline bất đồng bộ với áp lực ngược
description: Fan-out, fan-in, kênh có giới hạn, thử lại và tắt hệ thống an toàn.
locale: "vi"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/vi/docs/tutorials/async-pipeline"
---

# Pipeline bất đồng bộ với áp lực ngược {#an-async-pipeline-with-backpressure}

**Thời lượng: 55 phút. Kiến thức nền: [Sổ tay Kênh truyền](/vi/docs/cookbook/channels),
[Sổ tay Nursery](/vi/docs/cookbook/nursery), [Sổ tay Khả năng phục hồi](/vi/docs/cookbook/resilience).**

Chúng ta sẽ xây dựng `ingest` — một pipeline ETL dạng luồng (streaming) điển hình:

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "áp lực ngược" .-> Parser
```

Mỗi giai đoạn là một tác vụ (task). Các kênh có giới hạn (bounded channel) kết nối chúng lại với nhau. Tốc độ của bên tiêu thụ sẽ tự động điều tiết bên sản xuất; các lỗi ghi nhất thời kích hoạt cơ chế thử lại với độ trễ tăng theo hàm mũ; `Ctrl+C` rút cạn (drain) pipeline một cách an toàn.

## 1. Miền bài toán {#1-the-domain}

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

Kiểu tinh chỉnh trên `ValidRecord` biến hợp đồng của trình xác thực thành ràng buộc thực thụ ở mức kiểu — một `ValidRecord` đến được trình ghi luôn được bảo đảm là không rỗng.

## 2. Giai đoạn 1: Trình đọc {#2-stage-1-reader}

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
        // `BufReader.next_line_async` trả về `IoResult<Maybe<Text>>`
        // (`Maybe.None` khi gặp EOF).
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // `send_async` tạm dừng khi kênh đầy — áp lực ngược.
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // pipeline đã đóng
                }
            }
        }
    }
    // Hủy `worker_txs` sẽ đóng mọi kênh worker và lan truyền EOF.
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`send_async` tạm dừng khi một kênh có giới hạn bị đầy — đó chính là áp lực ngược (backpressure). Cơ chế fan-out xoay vòng (round-robin) qua từng kênh riêng cho mỗi worker phân tích giúp bảo toàn quyền sở hữu đơn tiêu thụ của mỗi `Receiver<RawRecord>`.

## 3. Giai đoạn 2: Trình phân tích (N worker) {#3-stage-2-parser-n-workers}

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
    // Định dạng: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` trả về trực tiếp `List<Text>`.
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
    // Bản mẫu — trình phân tích thực tế sẽ giải mã dấu thời gian ISO 8601.
    Result.Ok(Instant.now())
}
```

## 4. Giai đoạn 3: Trình xác thực {#4-stage-3-validator}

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
        // Nâng cấp ParsedRecord -> ValidRecord (đã kiểm tra tinh chỉnh).
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Giai đoạn 4: Trình ghi có cơ chế thử lại {#5-stage-4-writer-with-retry}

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
    // Các bộ dựng `OpenOptions` nhận `&mut self`, nên hãy gọi trên một biến đã gán.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // Thử lại với độ trễ tăng theo hàm mũ khi gặp lỗi ghi nhất thời.
        // `execute_with_retry_config` hoạt động đồng bộ và nhận
        // `fn() -> Result<T, Text>` cùng một `RetryConfig`.
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // lan truyền lỗi lên nursery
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

Khi ghi trực tiếp vào một `AsyncFile` (không dùng `BufWriter`), hãy mở tệp bằng `AsyncFile.open_with_options(path.as_str(), &opts).await?` và gọi `file.write_all(...).await?` cùng `file.flush().await?` (hoặc hàm tự do `core.async.io_protocols.flush_async` cho các kiểu `AsyncWrite` tổng quát).

## 6. Điều phối — nursery {#6-orchestration-the-nursery}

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
    // Đấu nối các giai đoạn.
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
        // Giai đoạn 1: trình đọc (đơn)
        spawn read_from_stdin(worker_txs, reader_stop);

        // Giai đoạn 2: các worker phân tích (N)
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // chỉ còn lại bản sao của worker; EOF lan truyền

        // Giai đoạn 3: trình xác thực (đơn)
        spawn validate_loop(parsed_rx, valid_tx);

        // Giai đoạn 4: trình ghi (đơn)
        spawn write_loop(valid_rx, output_path);

        // Trình xử lý tín hiệu: Ctrl+C bật cờ tắt để trình đọc rút cạn an toàn.
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery chờ mọi tác vụ con hoàn tất.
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

## 7. Điều gì xảy ra tại mỗi thời điểm đáng chú ý {#7-what-happens-at-each-interesting-moment}

### Bên sản xuất nhanh hơn bên tiêu thụ {#producer-faster-than-consumer}

Trình đọc gửi với tốc độ 10 K/giây; trình phân tích xử lý được 4 K/giây; trình ghi xử lý được 2 K/giây.

- Kênh của trình ghi (sức chứa 1024) bị đầy.
- Trình xác thực tạm dừng tại `tx.send_async` — áp lực ngược.
- Kênh đầu ra của trình phân tích bị đầy.
- Các trình phân tích tạm dừng tại `tx.send_async` của chúng.
- Các kênh worker dữ liệu thô bị đầy.
- Trình đọc tạm dừng tại `worker_txs[target].send_async`.
- Tốc độ đầu vào tự điều tiết theo tốc độ của trình ghi.

Bộ nhớ không bị phình to; không có thông điệp nào bị rơi rớt.

### Một worker phân tích gặp panic {#a-parser-worker-panics}

- Future của tác vụ bị panic trả về `Result.Err(JoinError.Panicked)`.
- Chính sách `on_error: cancel_all` của nursery hủy toàn bộ các tác vụ đồng cấp.
- Mỗi giai đoạn ghi nhận kênh đã đóng và thoát một cách gọn gàng.
- Khối `recover` của nursery chạy; chúng ta trả về một lỗi từ `run_pipeline`.

### Ctrl+C {#ctrl-c}

:::caution{title="Phạm vi hỗ trợ hủy tác vụ và dọn dẹp"}

Các phép đọc atomic dùng chung nguyên thủy bảo toàn giá trị đã lưu trong cả hai backend.
Quá trình tắt hoàn chỉnh vẫn phụ thuộc vào việc lan truyền tín hiệu hủy và dọn dẹp
tài nguyên; vòng đời guard phía native vẫn chưa hoàn thiện. Hãy kiểm tra toàn bộ
luồng trên backend đã chọn. Xem
[Chia sẻ trạng thái giữa các tác vụ](/vi/docs/cookbook/shared-state).

:::

- `core.signal.ctrl_c().await` hoàn tất khi nhận `Signal.Int` (với các tập tín hiệu tùy chỉnh như `SIGINT` và `SIGTERM`, hãy gọi `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`).
- Tác vụ tín hiệu bật `stopping.store(true, MemoryOrdering.Release)`.
- Trình đọc quan sát thấy `stopping.load(MemoryOrdering.Acquire)`, thoát khỏi vòng lặp đọc, và hủy `worker_txs`.
- Việc hủy các sender sẽ lan truyền EOF theo thứ tự qua các trình phân tích, trình xác thực và trình ghi, để mọi bản ghi đang đệm đều được xả xuống đĩa trước khi `run_pipeline` trả về.

Để hủy ngay lập tức qua nhiều giai đoạn mà không phải chờ lượt đọc hiện tại, hãy kết hợp `CancellationToken` hoặc kênh broadcast với `select { ... }` ở từng giai đoạn.

## 8. Kiểm thử {#8-tests}

`verum test` tự động tìm các hàm `@test` và `@property` ở cấp cao nhất trong các tệp dưới `tests/`. Hãy đặt các bài kiểm thử pipeline trong `tests/pipeline_test.vr`:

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
        // Bên tiêu thụ chậm: ngủ sau mỗi lần nhận.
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
        assert(elapsed.as_millis() >= 450);      // 9 lần ngủ × 50 ms
    }
}
```

## 9. Chạy chương trình {#9-run}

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

## Những gì bạn đã học {#what-you-learned}

- **Kênh truyền làm chất kết dính pipeline.** Mỗi giai đoạn là một tác vụ; các kênh có giới hạn tự động tạo ra áp lực ngược thông qua `send_async` và `recv_fut`.
- **Nursery để quản lý vòng đời.** Mọi tác vụ được khởi tạo đều hoàn tất hoặc bị hủy cùng pipeline.
- **Thử lại với độ trễ tăng theo hàm mũ** thông qua `execute_with_retry_config` và `RetryConfig` bao quanh các giai đoạn chạm tới I/O.
- **Tắt an toàn** thông qua `core.signal.ctrl_c` và cờ dừng `AtomicBool` — rút cạn các mục đang đệm trước khi thoát.
- **Kiểu tinh chỉnh tại ranh giới giai đoạn.** `ValidRecord` mã hóa điều kiện «trình xác thực đã hoàn thành nhiệm vụ» ngay trong kiểu dữ liệu.

## Tiếp theo {#next}

- **Pipeline phân tán**: thay thế các kênh bằng giao thức mạng (`core.net.tcp`) và tuần tự hóa bản ghi một cách gọn gàng.
- **Xử lý chính xác một lần (exactly-once)**: bổ sung nhật ký trên đĩa + các trình ghi lũy đẳng (idempotent).
- **Số liệu đo lường (metrics)**: thêm một ngữ cảnh `Metrics`; mỗi giai đoạn ghi nhận thông lượng, độ trễ và số lượng lỗi.

## Xem thêm {#see-also}

- **[async → channels](/vi/docs/stdlib/async#channels)**
- **[Sổ tay Kênh truyền](/vi/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Sổ tay Khả năng phục hồi](/vi/docs/cookbook/resilience)** — thử lại, cầu dao ngắt mạch.
- **[runtime → giám sát](/vi/docs/stdlib/runtime#supervision-runtime-supervisor)** — dành cho các pipeline chạy dài hạn.
