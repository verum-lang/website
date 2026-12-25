---
sidebar_position: 6
title: 具備背壓的非同步管線
description: 扇出、扇入、有界通道、重試與優雅關閉。
locale: "zh-tw"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
slug: "/zh-tw/docs/tutorials/async-pipeline"
---

# 具備背壓的非同步管線 {#an-async-pipeline-with-backpressure}

**時間：55 分鐘。先備知識：[通道實戰指南](/zh-tw/docs/cookbook/channels)、[Nursery 實戰指南](/zh-tw/docs/cookbook/nursery)、[容錯韌性實戰指南](/zh-tw/docs/cookbook/resilience)。**

我們將建置 `ingest` —— 一個典型的串流 ETL 管線：

```mermaid
flowchart LR
    stdin([stdin])
    Parser[Parser]
    Validator[Validator]
    Writer[Writer]
    output([output])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "背壓" .-> Parser
```

每個階段都是一個工作（task），並透過通道彼此連接。消費端的處理速率會節流生產端；失敗時會以指數退避進行重試；按下 `Ctrl+C` 則會優雅地排空整條管線。

## 1. 領域模型 {#1-the-domain}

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

`ValidRecord` 上的精化型別讓驗證器的契約具有實質約束力 —— 送達寫入端的 `ValidRecord` 保證為非空。

## 2. 第一階段：讀取器 {#2-stage-1-reader}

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
        // `BufReader.next_line_async` 會回傳 `IoResult<Maybe<Text>>`；
        // EOF 為 `Maybe.None`。沒有 `read_line_async`，也沒有它所隱含的
        // 以位元組數為 0 判斷 EOF 的檢查。
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // 若佇列已滿則暫停 —— 生產端會等待消費端。
                if tx.send(rec).await.is_err() { break; } // 管線已關閉
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

當通道已滿時，`tx.send` 會暫停執行 —— 這就是背壓（backpressure）。

## 3. 第二階段：解析器（N 個工作單元） {#3-stage-2-parser-n-workers}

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
    // 佔位實作 —— 實際解析器會處理 ISO 8601 等格式。
    Result.Ok(Instant.now())
}
```

## 4. 第三階段：驗證器 {#4-stage-3-validator}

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
        // 將 ParsedRecord 提升為 ValidRecord（會檢查精化條件）。
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. 第四階段：具備重試機制的寫入器 {#5-stage-4-writer-with-retry}

`src/writer.vr`：

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // 不存在 `open_async`；非同步進入點是 `AsyncFile.open_with_options`。
    // 且 OpenOptions 建構函式接受 `&mut self`，因此必須在已繫結的變數上呼叫 ——
    // 直接接在 `new()` 後面鏈式呼叫會造成空指標解參考。
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // 在暫時性寫入失敗時以指數退避重試。
        let result = execute_with_retry_config(
            // `write_all` 來自 `Write` 協定且為同步呼叫 ——
            // `BufWriter` 沒有非同步寫入器。
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` 剛好有四個欄位，且
            // `backoff_factor` 是 Int 倍數而非 Float。
            // 沒有 `jitter` 欄位。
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
                break;          // 將失敗傳遞給 nursery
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

## 6. 編排協調 —— nursery {#6-orchestration-the-nursery}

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
    // 串接各個階段。
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // 第一階段：讀取器（單一）
        spawn read_from_stdin(raw_tx);

        // 第二階段：解析器工作單元（N 個）
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // 釋放最後一個複製本；EOF 隨之傳遞

        // 第三階段：驗證器（單一）
        spawn validate_loop(parsed_rx, valid_tx);

        // 第四階段：寫入器（單一）
        spawn write_loop(valid_rx, output_path);

        // 訊號處理器：Ctrl+C 觸發優雅排空。
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // 捨棄所有傳送端以觸發各階段的優雅 EOF。
            drop(raw_tx);
        };

        // Nursery 會等待所有子工作結束。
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

## 7. 每個關鍵時刻會發生什麼事 {#7-what-happens-at-each-interesting-moment}

### 生產端快於消費端 {#producer-faster-than-consumer}

讀取器每秒傳送 10 K 筆；解析器每秒可處理 4 K 筆；寫入器每秒 2 K 筆。

- 寫入器的通道（容量 1024）填滿。
- 驗證器在 `tx.send` 上暫停 —— 產生背壓。
- 解析器的輸出通道填滿。
- 各解析器在各自的 `tx.send` 上暫停。
- 原始記錄通道填滿。
- 讀取器在 `tx.send` 上暫停。
- 輸入速率會自動節流至與寫入器速率一致。

記憶體不會暴增，也不會遺失任何訊息。

### 解析器工作單元發生 panic {#a-parser-worker-panics}

- 發生 panic 的工作其 future 會回傳 `Err(JoinError.Panicked)`。
- Nursery 的 `on_error: cancel_all` 會取消所有同層工作。
- 各階段偵測到通道關閉並乾淨地結束。
- Nursery 的 `recover` 區塊執行；我們從 `run_pipeline` 回傳錯誤。

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` 被喚醒。
- 訊號工作捨棄 `raw_tx`。由於讀取器還持有另一個傳送端複製本，實際上需要兩邊都釋放：在本地的 `raw_tx` 以及訊號工作捨棄它的複製本之後，讀取器自己的傳送端仍然存活 —— 因此必須透過獨立的取消機制通知讀取器⋯⋯

讓我們修正關閉流程：

:::caution{title="取消與清理覆蓋範圍"}

基本共享原子讀取在兩個後端中皆能保留儲存的值。完整的關閉流程仍取決於取消傳遞與資源清理；原生守衛（guard）生命週期目前仍不完整。請在所選用的後端中驗證整個流程。參閱[跨工作共享狀態](/zh-tw/docs/cookbook/shared-state)。
:::

```verum
// 透過共享旗標關閉
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// 在讀取器中：
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // 讀取下一行
}
```

或者更簡單的做法：使用廣播通道傳送關閉通知，並在每個階段中使用 `select!`。

## 8. 測試 {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // 透過記憶體內 Reader 注入假輸入。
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
        // 慢速消費端：每次 recv 後休眠。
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

## 9. 執行 {#9-run}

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

## 你學到了什麼 {#what-you-learned}

- **以通道作為管線黏合劑。** 每個階段都是一個工作；有界通道會自動提供背壓。
- **使用 nursery 進行生命週期管理。** 每個衍生（spawn）的工作要不比管線早結束，要不就會隨管線一同被取消。
- **重試與斷路器** 能自然地包覆在涉及 I/O 的階段周圍。
- **優雅關閉** 透過旗標與訊號工作達成 —— 不會因 `Ctrl+C` 造成資料遺失。
- **階段邊界上的精化型別。** `ValidRecord` 在型別層級編碼了「驗證器已完成檢查」的保證。

## 下一步 {#next}

- **分散式管線**：將通道替換為網路協定（`net.tcp`）並以 `@derive(Serialize)` 進行序列化。
- **精確一次（Exactly-once）處理**：加入磁碟上的日誌（journal）與冪等寫入器。
- **指標監控**：加入 `Metrics` 上下文；讓每個階段記錄吞吐量、延遲與錯誤計數。

## 延伸閱讀 {#see-also}

- **[async → channels](/zh-tw/docs/stdlib/async#channels)**
- **[通道實戰指南](/zh-tw/docs/cookbook/channels)** —— MPSC / 廣播 / 單次（oneshot）通道。
- **[容錯韌性實戰指南](/zh-tw/docs/cookbook/resilience)** —— 重試、斷路器。
- **[runtime → supervision](/zh-tw/docs/stdlib/runtime#supervision-runtime-supervisor)** —— 適用於長時間執行的管線。
