---
sidebar_position: 6
title: バックプレッシャー付き非同期パイプライン
description: ファンアウト、ファンイン、境界付きチャネル、リトライ、グレースフルシャットダウン。
locale: "ja"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "f332711468906ce7"
slug: "/ja/docs/tutorials/async-pipeline"
---

# バックプレッシャー付き非同期パイプライン {#an-async-pipeline-with-backpressure}

**所要時間: 55 分。前提条件: [チャネルクックブック](/ja/docs/cookbook/channels)、
[Nursery クックブック](/ja/docs/cookbook/nursery)、[レジリエンスクックブック](/ja/docs/cookbook/resilience)。**

ここでは典型的なストリーミング ETL パイプラインである `ingest` を構築します。

```mermaid
flowchart LR
    stdin([stdin])
    Parser["パーサー"]
    Validator["バリデーター"]
    Writer["ライター"]
    output([出力])

    stdin --> Parser --> Validator --> Writer --> output
    Writer -. "バックプレッシャー" .-> Parser
```

各ステージは 1 つのタスクであり、境界付きチャネルがそれらを接続します。コンシューマの処理速度がプロデューサを調整し、一時的な書き込み失敗では指数バックオフ付きでリトライを行い、`Ctrl+C` でパイプラインをグレースフルにドレインします。

## 1. ドメイン定義 {#1-the-domain}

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

`ValidRecord` の篩型により、バリデーターの契約が型レベルで強制されます — ライターに届く `ValidRecord` は非空であることが保証されます。

## 2. ステージ 1: リーダー {#2-stage-1-reader}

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
        // `BufReader.next_line_async` は `IoResult<Maybe<Text>>` を返す
        // (`Maybe.None` が EOF)。
        match reader.next_line_async().await.map_err(|e| Error.new(f"{e}"))? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                let target = line_no % worker_txs.len();
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end(),
                };
                // チャネルが満杯のとき `send_async` が中断 — バックプレッシャー。
                if worker_txs[target].send_async(rec).await.is_err() {
                    break;                                // パイプライン終了
                }
            }
        }
    }
    // `worker_txs` をドロップすると各ワーカーチャネルが閉じられ EOF が伝播する。
    Logger.info(f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

境界付きチャネルが満杯のとき `send_async` が中断します — これがバックプレッシャーです。パーサーワーカーごとに 1 本のチャネルを用意してラウンドロビンでファンアウトすることで、各 `Receiver<RawRecord>` の単一コンシューマ所有権を保てます。

## 3. ステージ 2: パーサー（N ワーカー） {#3-stage-2-parser-n-workers}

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
    // 形式: "TIMESTAMP SEVERITY MESSAGE..."
    // `Text.splitn` は `List<Text>` を直接返す。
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
    // スタブ — 本番のパーサーでは ISO 8601 タイムスタンプをデコードする。
    Result.Ok(Instant.now())
}
```

## 4. ステージ 3: バリデーター {#4-stage-3-validator}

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
        // ParsedRecord -> ValidRecord へ昇格（篩型チェック済み）。
        let vr: ValidRecord = rec;
        if tx.send_async(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. ステージ 4: リトライ付きライター {#5-stage-4-writer-with-retry}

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
    // `OpenOptions` ビルダーは `&mut self` を受け取るため、束縛変数に対して呼び出す。
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = opts.open(path.as_str()).map_err(|e| Error.new(f"{e}"))?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv_fut().await {
        let line = format_record(&rec);

        // 一時的な書き込み失敗時に指数バックオフでリトライする。
        // `execute_with_retry_config` は同期的であり、
        // `fn() -> Result<T, Text>` と `RetryConfig` を受け取る。
        let result = execute_with_retry_config(
            || writer.write_all(line.as_bytes()).map_err(|e| f"{e}"),
            RetryConfig.new(3, 50, 500, 2),
        );

        match result {
            Result.Ok(_)  => { written += 1; }
            Result.Err(e) => {
                Logger.error(f"write failed after retries: {e}");
                break;          // 失敗を nursery へ伝播する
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

（`BufWriter` を介さず）`AsyncFile` に直接書き込む場合は、`AsyncFile.open_with_options(path.as_str(), &opts).await?` でファイルを開き、`file.write_all(...).await?` と `file.flush().await?`（または汎用 `AsyncWrite` 型に対する自由関数 `core.async.io_protocols.flush_async`）を呼び出します。

## 6. オーケストレーション — nursery {#6-orchestration-the-nursery}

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
    // 各ステージを接続する。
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
        // ステージ 1: リーダー（単一）
        spawn read_from_stdin(worker_txs, reader_stop);

        // ステージ 2: パーサーワーカー（N 個）
        for rx in worker_rxs {
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // ワーカーのクローンのみ残る; EOF が伝播する

        // ステージ 3: バリデーター（単一）
        spawn validate_loop(parsed_rx, valid_tx);

        // ステージ 4: ライター（単一）
        spawn write_loop(valid_rx, output_path);

        // シグナルハンドラ: Ctrl+C で停止フラグを立て、リーダーをクリーンにドレインさせる。
        spawn async move {
            let _ = ctrl_c().await;
            Logger.info("Ctrl+C received; draining pipeline…");
            signal_stop.store(true, MemoryOrdering.Release);
        };

        // nursery はすべての子タスクの終了を待機する。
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

## 7. 重要な各瞬間で何が起きるか {#7-what-happens-at-each-interesting-moment}

### コンシューマより速いプロデューサ {#producer-faster-than-consumer}

リーダーは毎秒 10 K 件を送信し、パーサーは毎秒 4 K 件、ライターは毎秒 2 K 件を処理できるとします。

- ライターのチャネル（容量 1024）が満杯になります。
- バリデーターが `tx.send_async` で中断します — バックプレッシャーが働きます。
- パーサーの出力チャネルが満杯になります。
- パーサー群が自身の `tx.send_async` で中断します。
- raw ワーカーチャネルが満杯になります。
- リーダーが `worker_txs[target].send_async` で中断します。
- 入力レートが自動的にライターの速度に抑えられます。

メモリが爆発することもなく、メッセージが欠落することもありません。

### パーサーワーカーがパニックしたとき {#a-parser-worker-panics}

- パニックしたタスクの future が `Result.Err(JoinError.Panicked)` を返します。
- nursery の `on_error: cancel_all` がすべての兄弟タスクをキャンセルします。
- 各ステージは閉じられたチャネルを観測し、クリーンに終了します。
- nursery の `recover` ブロックが実行され、`run_pipeline` からエラーを返します。

### Ctrl+C {#ctrl-c}

:::caution{title="キャンセルとクリーンアップのカバレッジ"}

プリミティブな共有アトミック値の読み取りは、両方のバックエンドで格納された値を保持します。ただし、完全なシャットダウンは引き続きキャンセル伝播とリソースクリーンアップに依存しており、ネイティブ側のガードの生存期間はまだ完全ではありません。選択したバックエンドでフロー全体を確認してください。[タスク間での状態共有](/ja/docs/cookbook/shared-state) も参照してください。

:::

- `core.signal.ctrl_c().await` は `Signal.Int` で解決されます（`SIGINT` や `SIGTERM` などカスタムのシグナル集合を待つ場合は `core.signal.wait_for(&[Signal.Int, Signal.Term]).await` を呼び出してください）。
- シグナルタスクが `stopping.store(true, MemoryOrdering.Release)` を設定します。
- リーダーが `stopping.load(MemoryOrdering.Acquire)` を観測して読み取りループを抜け、`worker_txs` をドロップします。
- 送信側をドロップすることでパーサー、バリデーター、ライターへと順に EOF が伝播し、`run_pipeline` が返る前にバッファ内のすべてのレコードがフラッシュされます。

現在の読み取りを待たずに複数ステージを即座にキャンセルするには、各ステージで `CancellationToken` またはブロードキャストチャネルを `select { ... }` と組み合わせてください。

## 8. テスト {#8-tests}

`verum test` は `tests/` 配下のファイルにあるトップレベルの `@test` および `@property` 関数を検出します。パイプラインのテストは `tests/pipeline_test.vr` に配置します。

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
        // 遅いコンシューマ: 各受信後にスリープする。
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
        assert(elapsed.as_millis() >= 450);      // 9 回のスリープ × 50 ms
    }
}
```

## 9. 実行する {#9-run}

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

## 学んだこと {#what-you-learned}

- **パイプラインの接着剤としてのチャネル。** 各ステージは 1 つのタスクであり、境界付きチャネルが `send_async` と `recv_fut` を通じて自動的なバックプレッシャーを提供します。
- **生存期間管理のための Nursery。** spawn されたすべてのタスクはパイプラインとともに終了するかキャンセルされます。
- **指数バックオフによるリトライ** を、I/O を伴うステージの周囲で `execute_with_retry_config` と `RetryConfig` により実現します。
- **グレースフルシャットダウン** を `core.signal.ctrl_c` と `AtomicBool` 停止フラグで実現し、終了前にバッファ内の項目をドレインします。
- **ステージ境界における篩型。** `ValidRecord` は「バリデーターが責務を果たした」ことを型の中に符号化します。

## 次のステップ {#next}

- **分散パイプライン**: チャネルをネットワークプロトコル（`core.net.tcp`）に置き換え、レコードをクリーンにシリアライズします。
- **Exactly-once 処理**: ディスク上のジャーナルと冪等なライターを追加します。
- **メトリクス**: `Metrics` コンテキストを追加し、各ステージでスループット、遅延、エラー件数を記録します。

## 関連項目 {#see-also}

- **[async → チャネル](/ja/docs/stdlib/async#channels)**
- **[チャネルクックブック](/ja/docs/cookbook/channels)** — MPSC / broadcast / oneshot。
- **[レジリエンスクックブック](/ja/docs/cookbook/resilience)** — リトライ、サーキットブレーカー。
- **[runtime → スーパービジョン](/ja/docs/stdlib/runtime#supervision-runtime-supervisor)** — 長時間稼働するパイプライン向け。
