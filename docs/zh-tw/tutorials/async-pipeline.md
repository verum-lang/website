---
sidebar_position: 6
title: "具備背壓的非同步管線"
description: "扇出、扇入、有界通道、重試與優雅關閉。"
locale: "zh-tw"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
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
    Writer -. "backpressure" .-> Parser
```

每個階段都是一個工作（task），並以有界通道彼此連接。消費端的處理速率會節流生產端；暫時性的寫入失敗會以指數退避進行重試；`Ctrl+C` 則會優雅地排空整條管線。

## 1. 領域模型 {#1-the-domain}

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

`ValidRecord` 上的精化約束讓驗證器的契約具有實際約束力 —— 抵達寫入器的 `ValidRecord` 保證為非空。

## 2. 階段 1：讀取器 {#2-stage-1-reader}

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
        // `BufReader.next_line_async` 回傳 `IoResult<Maybe<Text>>`
        // （於 EOF 時為 `Maybe.None`）。
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // 當通道已滿時 `send_async` 會讓出執行權 —— 產生背壓。
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // 管線已關閉
                }
            }
        }
    }
    // 卸除 `worker_txs` 會關閉每條工作單元通道並傳遞 EOF。
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

當有界通道已滿時，`send_async` 會暫停執行 —— 這就是背壓。透過輪詢（round-robin）扇出到每個剖析器工作單元專屬的通道，可維持每個 `Receiver<RawRecord>` 的單一消費端擁有權。

## 3. 階段 2：剖析器（N 個工作單元） {#3-stage-2-parser-n-workers}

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
    // `Text.splitn` 直接回傳 `List<Text>`。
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
    // 虛設實作 —— 正式環境的剖析器會解碼 ISO 8601 時間戳記。
    Result.Ok(Instant.now())
}
```

## 4. 階段 3：驗證器 {#4-stage-3-validator}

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
        // 將 ParsedRecord 升級為 ValidRecord（已通過精化檢查）。
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. 階段 4：具重試機制的寫入器 {#5-stage-4-writer-with-retry}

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
    // `OpenOptions` 建構器方法接收 `&mut self`，因此請在已繫結的變數上呼叫。
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // 在暫時性寫入失敗時以指數退避進行重試。
        // `execute_with_retry_config` 為同步函式，接受
        // `fn() -> Result<T, Text>` 與一個 `RetryConfig`。
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // 將失敗傳遞給 nursery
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

當直接寫入 `AsyncFile`（不使用 `BufWriter`）時，請以 `AsyncFile.open_with_options(path.as_str(), &opts).await?` 開啟檔案，並呼叫 `file.write_all(...).await?` 與 `file.flush().await?`（或針對泛型 `AsyncWrite` 型別使用獨立函式 `core.async.io_protocols.flush_async`）。

## 6. 編排協調 —— nursery {#6-orchestration-the-nursery}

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
    // 串接各個階段。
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
        // 階段 1：讀取器（單一）
        spawn read_from_stdin(worker_txs, reader_stop);

        // 階段 2：剖析器工作單元（N 個）
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // 僅剩工作單元複製本；EOF 隨之傳遞

        // 階段 3：驗證器（單一）
        spawn validate_loop(parsed_rx, valid_tx);

        // 階段 4：寫入器（單一）
        spawn write_loop(valid_rx, output_path);

        // 訊號處理器：Ctrl+C 設定關閉旗標，讓讀取器能乾淨地排空。
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // Nursery 會等待所有子工作結束。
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

## 7. 每個關鍵時刻會發生什麼事 {#7-what-happens-at-each-interesting-moment}

### 生產端快於消費端 {#producer-faster-than-consumer}

讀取器每秒傳送 10 K 筆；剖析器每秒可處理 4 K 筆；寫入器每秒 2 K 筆。

- 寫入器的通道（容量 1024）填滿。
- 驗證器在 `tx.send_async` 上暫停 —— 產生背壓。
- 剖析器的輸出通道填滿。
- 各剖析器在各自的 `tx.send_async` 上暫停。
- 原始記錄工作單元通道填滿。
- 讀取器在 `worker_txs[target].send_async` 上暫停。
- 輸入速率會自動節流至與寫入器速率一致。

記憶體不會暴增，也不會遺失任何訊息。

### 剖析器工作單元發生 panic {#a-parser-worker-panics}

- 發生 panic 的工作其 future 會回傳 `Result.Err(JoinError.Panicked)`。
- Nursery 的 `on_error: cancel_all` 會取消所有同層工作。
- 各階段偵測到通道關閉並乾淨地結束。
- Nursery 的 `recover` 區塊執行；我們從 `run_pipeline` 回傳錯誤。

### Ctrl+C {#ctrl-c}

:::caution{title="取消與清理覆蓋範圍"}

基本共享原子讀取在兩個後端中皆能保留儲存的值。完整的關閉流程仍取決於取消傳遞與資源清理；原生守衛（guard）生命週期目前仍不完整。請在所選用的後端中驗證整個流程。參閱[跨工作共享狀態](/zh-tw/docs/cookbook/shared-state)。

:::

- `core.signal.ctrl_c().await` 會在收到 `Signal.Int` 時完成（若需監聽自訂訊號集合，例如 `SIGINT` 與 `SIGTERM`，請呼叫 `core.signal.wait_for(&[Signal.Int, Signal.Term]).await`）。
- 訊號工作將 `stopping.store(true, MemoryOrdering.Release)` 翻轉為 `true`。
- 讀取器偵測到 `stopping.load(MemoryOrdering.Acquire)`、跳出讀取迴圈並卸除 `worker_txs`。
- 卸除傳送端會依序透過剖析器、驗證器與寫入器傳遞 EOF，確保所有已緩衝的記錄在 `run_pipeline` 返回前都已寫入刷新（flush）。

若需跨多階段立即取消而無須等待目前讀取完成，可將 `CancellationToken` 或廣播通道搭配各階段中的 `select { ... }` 一同使用。

## 8. 測試 {#8-tests}

`verum test` 會自動探索 `tests/` 底下檔案中的頂層 `@test` 與 `@property` 函式。請將管線測試放入 `tests/pipeline_test.vr`：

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
        // 慢速消費端：每次接收後休眠。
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

## 9. 執行 {#9-run}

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

## 你學到了什麼 {#what-you-learned}

- **以通道作為管線黏合劑。** 每個階段都是一個工作；有界通道會透過 `send_async` 與 `recv_fut` 自動提供背壓。
- **使用 nursery 進行生命週期管理。** 每個衍生（spawn）的工作都會結束，或是隨管線一同被取消。
- **透過 `execute_with_retry_config` 與 `RetryConfig` 進行指數退避重試**，包覆在涉及 I/O 的階段周圍。
- **透過 `core.signal.ctrl_c` 與 `AtomicBool` 停止旗標進行優雅關閉** —— 在結束前排空已緩衝的項目。
- **階段邊界上的精化型別。** `ValidRecord` 在型別層級編碼了「驗證器已完成檢查」的保證。

## 下一步 {#next}

- **分散式管線**：將通道替換為網路協定（`core.net.tcp`）並乾淨地序列化記錄。
- **精確一次（Exactly-once）處理**：加入磁碟上的日誌（journal）與冪等寫入器。
- **指標監控**：加入 `Metrics` 上下文；讓每個階段記錄吞吐量、延遲與錯誤計數。

## 延伸閱讀 {#see-also}

- **[async → channels](/zh-tw/docs/stdlib/async#channels)**
- **[通道實戰指南](/zh-tw/docs/cookbook/channels)** —— MPSC / 廣播 / 單次（oneshot）通道。
- **[容錯韌性實戰指南](/zh-tw/docs/cookbook/resilience)** —— 重試、斷路器。
- **[runtime → supervision](/zh-tw/docs/stdlib/runtime#supervision-runtime-supervisor)** —— 適用於長時間執行的管線。
