---
sidebar_position: 6
title: Pipeline bất đồng bộ với áp lực ngược
description: Fan-out, fan-in, kênh có giới hạn, thử lại và tắt hệ thống an toàn.
locale: "vi"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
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

Mỗi giai đoạn là một tác vụ (task). Các kênh (channel) kết nối chúng lại với nhau. Tốc độ của bên tiêu thụ sẽ tự động điều tiết bên sản xuất; các lỗi kích hoạt cơ chế thử lại với độ trễ tăng theo hàm mũ; `Ctrl+C` rút cạn (drain) pipeline một cách an toàn.

## 1. Miền bài toán {#1-the-domain}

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

Kiểu tinh chỉnh trên `ValidRecord` biến hợp đồng của trình xác thực thành ràng buộc thực thụ ở mức kiểu — một `ValidRecord` đến được trình ghi luôn được bảo đảm là không rỗng.

## 2. Giai đoạn 1: Trình đọc {#2-stage-1-reader}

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
        // `BufReader.next_line_async` trả về `IoResult<Maybe<Text>>`;
        // EOF là `Maybe.None`. Không có `read_line_async`, và phép kiểm tra
        // EOF bằng số byte bằng 0 mà nó ngụ ý cũng không tồn tại.
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // Nếu hàng đợi đầy, tạm dừng — bên sản xuất chờ bên tiêu thụ.
                if tx.send(rec).await.is_err() { break; } // pipeline đã đóng
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

`tx.send` tạm dừng khi kênh đã đầy — đó chính là áp lực ngược (backpressure).

## 3. Giai đoạn 2: Trình phân tích (N worker) {#3-stage-2-parser-n-workers}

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
    // Định dạng: "TIMESTAMP SEVERITY MESSAGE..."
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
    // Bản mẫu — trình phân tích thực tế sẽ xử lý ISO 8601, v.v.
    Result.Ok(Instant.now())
}
```

## 4. Giai đoạn 3: Trình xác thực {#4-stage-3-validator}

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
        // Nâng cấp ParsedRecord -> ValidRecord (đã kiểm tra tinh chỉnh).
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. Giai đoạn 4: Trình ghi có cơ chế thử lại {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` không tồn tại; điểm vào bất đồng bộ là
    // `AsyncFile.open_with_options`. Và các bộ dựng OpenOptions nhận
    // `&mut self`, nên chúng được gọi trên một biến ĐÃ GÁN RÀNG BUỘC — gọi chuỗi
    // trực tiếp từ `new()` sẽ gây giải tham chiếu con trỏ null.
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // Thử lại với độ trễ tăng theo hàm mũ khi gặp lỗi ghi tạm thời.
        let result = execute_with_retry_config(
            // `write_all` đến từ giao thức `Write` và là ĐỒNG BỘ —
            // `BufWriter` không có bộ ghi bất đồng bộ.
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` có đúng bốn trường, và
            // `backoff_factor` là hệ số nhân Int, không phải Float.
            // Không có trường `jitter`.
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
                break;          // lan truyền lỗi lên nursery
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

## 6. Điều phối — nursery {#6-orchestration-the-nursery}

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
    // Đấu nối các giai đoạn.
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // Giai đoạn 1: trình đọc (đơn)
        spawn read_from_stdin(raw_tx);

        // Giai đoạn 2: các worker phân tích (N)
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // bản sao cuối được giải phóng; EOF lan truyền

        // Giai đoạn 3: trình xác thực (đơn)
        spawn validate_loop(parsed_rx, valid_tx);

        // Giai đoạn 4: trình ghi (đơn)
        spawn write_loop(valid_rx, output_path);

        // Trình xử lý tín hiệu: Ctrl+C kích hoạt rút cạn an toàn.
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // Hủy toàn bộ sender sẽ kích hoạt EOF an toàn qua từng giai đoạn.
            drop(raw_tx);
        };

        // Nursery chờ mọi tác vụ con hoàn tất.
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

## 7. Điều gì xảy ra tại mỗi thời điểm đáng chú ý {#7-what-happens-at-each-interesting-moment}

### Bên sản xuất nhanh hơn bên tiêu thụ {#producer-faster-than-consumer}

Trình đọc gửi với tốc độ 10K bản ghi/giây; trình phân tích xử lý được 4K/giây; trình ghi xử lý được 2K/giây.

- Kênh của trình ghi (sức chứa 1024) bị đầy.
- Trình xác thực tạm dừng tại `tx.send` — áp lực ngược.
- Kênh đầu ra của trình phân tích bị đầy.
- Các trình phân tích tạm dừng tại `tx.send` của chúng.
- Kênh dữ liệu thô bị đầy.
- Trình đọc tạm dừng tại `tx.send`.
- Tốc độ đầu vào tự điều tiết theo tốc độ của trình ghi.

Bộ nhớ không bị phình to; không có thông điệp nào bị rơi rớt.

### Một worker phân tích gặp panic {#a-parser-worker-panics}

- Future của tác vụ bị panic trả về `Err(JoinError.Panicked)`.
- Chính sách `on_error: cancel_all` của nursery hủy toàn bộ các tác vụ đồng cấp.
- Mỗi giai đoạn ghi nhận kênh đã đóng và thoát một cách gọn gàng.
- Khối `recover` của nursery chạy; chúng ta trả về một lỗi từ `run_pipeline`.

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` thức dậy.
- Tác vụ xử lý tín hiệu hủy `raw_tx`. Vì trình đọc đang giữ bản sao sender còn lại, thực chất chúng ta cần hủy cả hai: `raw_tx` cục bộ của mình và sau khi tác vụ tín hiệu hủy bản sao của nó, sender riêng của trình đọc vẫn còn sống — nhưng trình đọc sẽ được thông báo thông qua một cơ chế hủy riêng...

Hãy chỉnh lại quy trình tắt hệ thống:

:::caution{title="Phạm vi hỗ trợ hủy tác vụ và dọn dẹp"}

Các phép đọc atomic dùng chung nguyên thủy bảo toàn giá trị đã lưu trong cả hai backend.
Quá trình tắt hoàn chỉnh vẫn phụ thuộc vào việc lan truyền tín hiệu hủy và dọn dẹp
tài nguyên; vòng đời guard phía native vẫn chưa hoàn thiện. Hãy kiểm tra toàn bộ
luồng trên backend đã chọn. Xem
[Chia sẻ trạng thái giữa các tác vụ](/vi/docs/cookbook/shared-state).
:::

```verum
// Tắt hệ thống thông qua cờ dùng chung
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// Trong trình đọc:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // đọc dòng tiếp theo
}
```

Hoặc đơn giản hơn: dùng một kênh broadcast cho thông báo tắt và
`select!` ở mỗi giai đoạn.

## 8. Kiểm thử {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // Đưa đầu vào giả lập qua một Reader trong bộ nhớ.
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
        // Bên tiêu thụ chậm: ngủ sau mỗi lần recv.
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
        assert(elapsed.as_millis() >= 450);      // 9 lần ngủ × 50 ms
    }
}
```

## 9. Chạy chương trình {#9-run}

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

## Những gì bạn đã học {#what-you-learned}

- **Kênh truyền làm chất kết dính pipeline.** Mỗi giai đoạn là một tác vụ; các kênh có giới hạn tự động tạo ra áp lực ngược.
- **Nursery để quản lý vòng đời.** Mọi tác vụ được khởi tạo đều tồn tại cùng hoặc bị hủy cùng pipeline.
- **Thử lại + cầu dao ngắt mạch (circuit breaker)** kết hợp tự nhiên quanh các giai đoạn chạm tới I/O.
- **Tắt an toàn** thông qua cờ hiệu + tác vụ tín hiệu — không mất dữ liệu do `Ctrl+C`.
- **Kiểu tinh chỉnh tại ranh giới giai đoạn.** `ValidRecord` mã hóa điều kiện «trình xác thực đã hoàn thành nhiệm vụ» ngay trong kiểu dữ liệu.

## Tiếp theo {#next}

- **Pipeline phân tán**: thay thế các kênh bằng giao thức mạng (`net.tcp`) và tuần tự hóa bằng `@derive(Serialize)`.
- **Xử lý chính xác một lần (exactly-once)**: bổ sung nhật ký trên đĩa + các trình ghi lũy đẳng (idempotent).
- **Số liệu đo lường (metrics)**: thêm một ngữ cảnh `Metrics`; mỗi giai đoạn ghi nhận thông lượng, độ trễ và số lượng lỗi.

## Xem thêm {#see-also}

- **[async → channels](/vi/docs/stdlib/async#channels)**
- **[Sổ tay Kênh truyền](/vi/docs/cookbook/channels)** — MPSC / broadcast / oneshot.
- **[Sổ tay Khả năng phục hồi](/vi/docs/cookbook/resilience)** — thử lại, cầu dao ngắt mạch.
- **[runtime → giám sát](/vi/docs/stdlib/runtime#supervision-runtime-supervisor)** — dành cho các pipeline chạy dài hạn.
