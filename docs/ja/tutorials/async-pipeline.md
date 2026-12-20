---
sidebar_position: 6
title: バックプレッシャー付き非同期パイプライン
description: ファンアウト、ファンイン、境界付きチャネル、リトライ、グレースフルシャットダウン。
locale: "ja"
canonicalId: "tutorials/async-pipeline"
canonicalSha256: "2e1b0bd095d32163"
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

各ステージが 1 つのタスクであり、チャネルがそれらを接続します。コンシューマの処理速度がプロデューサを調整し、失敗時には指数バックオフ付きでリトライを行い、`Ctrl+C` でパイプラインをグレースフルにドレインします。

## 1. ドメイン定義 {#1-the-domain}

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

`ValidRecord` の篩型により、バリデーターの契約が型レベルで強制されます。ライターに届く `ValidRecord` は非空であることが保証されます。

## 2. ステージ 1: リーダー {#2-stage-1-reader}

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
        // `BufReader.next_line_async` は `IoResult<Maybe<Text>>` を返す;
        // EOF は `Maybe.None` である。`read_line_async` は存在せず、
        // それが前提としていたバイト数 0 による EOF 判定も存在しない。
        match reader.next_line_async().await? {
            Maybe.None => break,                          // EOF
            Maybe.Some(line) => {
                line_no += 1;
                let rec = RawRecord {
                    line_no,
                    text: line.trim_end().to_string(),
                };
                // キューが満杯なら中断 — プロデューサはコンシューマを待つ。
                if tx.send(rec).await.is_err() { break; } // パイプライン終了
            }
        }
    }
    Logger.info(&f"reader finished: {line_no} lines");
    Result.Ok(line_no)
}
```

チャネルが満杯のとき `tx.send` が中断します。これがバックプレッシャーです。

## 3. ステージ 2: パーサー（N ワーカー） {#3-stage-2-parser-n-workers}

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
    // 形式: "TIMESTAMP SEVERITY MESSAGE..."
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
    // スタブ — 実際のパーサーでは ISO 8601 などを処理する。
    Result.Ok(Instant.now())
}
```

## 4. ステージ 3: バリデーター {#4-stage-3-validator}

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
        // ParsedRecord -> ValidRecord へ昇格（篩型チェック済み）。
        let vr: ValidRecord = rec;
        if tx.send(vr).await.is_err() { break; }
        valid += 1;
    }
    Logger.info(&f"validator finished: {valid} valid, {invalid} dropped");
    Result.Ok(valid)
}
```

## 5. ステージ 4: リトライ付きライター {#5-stage-4-writer-with-retry}

`src/writer.vr`:

```verum
mount core.async.*;
mount core.io.*;
mount .self.types.ValidRecord;

public async fn write_loop(
    mut rx: Receiver<ValidRecord>,
    path: &Path,
) -> Result<Int, Error> using [Logger] {
    // `open_async` は存在しない; 非同期エントリポイントは
    // `AsyncFile.open_with_options` である。また OpenOptions ビルダーは
    // `&mut self` を受け取るため、束縛された変数に対して呼び出す —
    // `new()` に直接チェーンすると null 参照になる。
    let mut opts = OpenOptions.new();
    opts.create(true);
    opts.append(true);
    let file = AsyncFile.open_with_options(path, &opts).await?;
    let mut writer = BufWriter.new(file);
    let mut written = 0;

    while let Maybe.Some(rec) = rx.recv().await {
        let line = format_record(&rec);

        // 一時的な書き込み失敗時に指数バックオフでリトライする。
        let result = execute_with_retry_config(
            // `write_all` は `Write` プロトコル由来であり同期処理 —
            // `BufWriter` には非同期ライターがない。
            || writer.write_all(line.as_bytes()),
            // `RetryConfig` は厳密に 4 つのフィールドを持ち、
            // `backoff_factor` は Float ではなく Int 倍率である。
            // `jitter` は存在しない。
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
                break;          // 失敗を nursery へ伝播する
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

## 6. オーケストレーション — nursery {#6-orchestration-the-nursery}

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
    // 各ステージを接続する。
    let (raw_tx,   raw_rx)   = bounded<RawRecord>(CHANNEL_CAPACITY);
    let (parsed_tx, parsed_rx) = bounded<ParsedRecord>(CHANNEL_CAPACITY);
    let (valid_tx, valid_rx) = bounded<ValidRecord>(CHANNEL_CAPACITY);

    nursery(on_error: cancel_all) {
        // ステージ 1: リーダー（単一）
        spawn read_from_stdin(raw_tx);

        // ステージ 2: パーサーワーカー（N 個）
        for worker_id in 0..PARSER_WORKERS {
            let rx = raw_rx.clone();
            let tx = parsed_tx.clone();
            spawn parse_loop(rx, tx);
        }
        drop(parsed_tx);                    // 最後のクローンを解放; EOF が伝播する

        // ステージ 3: バリデーター（単一）
        spawn validate_loop(parsed_rx, valid_tx);

        // ステージ 4: ライター（単一）
        spawn write_loop(valid_rx, output_path);

        // シグナルハンドラ: Ctrl+C でグレースフルドレインを起動する。
        spawn async move {
            wait_for_signal(Signal.Interrupt).await;
            Logger.info(&"Ctrl+C received; draining pipeline…");
            // すべての送信側をドロップすると各ステージへ EOF が伝播する。
            drop(raw_tx);
        };

        // nursery はすべての子タスクの終了を待機する。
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

## 7. 重要な各瞬間で何が起きるか {#7-what-happens-at-each-interesting-moment}

### コンシューマより速いプロデューサ {#producer-faster-than-consumer}

リーダーは毎秒 10 K 件を送信し、パーサーは毎秒 4 K 件、ライターは毎秒 2 K 件を処理できるとします。

- ライターのチャネル（容量 1024）が満杯になります。
- バリデーターが `tx.send` で中断します — バックプレッシャーが働きます。
- パーサーの出力チャネルが満杯になります。
- パーサー群が自身の `tx.send` で中断します。
- raw チャネルが満杯になります。
- リーダーが `tx.send` で中断します。
- 入力レートが自動的にライターの速度に抑えられます。

メモリが爆発することもなく、メッセージが欠落することもありません。

### パーサーワーカーがパニックしたとき {#a-parser-worker-panics}

- パニックしたタスクの future が `Err(JoinError.Panicked)` を返します。
- nursery の `on_error: cancel_all` がすべての兄弟タスクをキャンセルします。
- 各ステージは閉じられたチャネルを観測し、クリーンに終了します。
- nursery の `recover` ブロックが実行され、`run_pipeline` からエラーを返します。

### Ctrl+C {#ctrl-c}

- `wait_for_signal(Signal.Interrupt)` が起床します。
- シグナルタスクが `raw_tx` をドロップします。リーダーがもう一方の送信側クローンを保持しているため、実際には両方をドロップする必要があります。ローカルの `raw_tx` に加え、シグナルタスクがそのクローンをドロップした後でもリーダー自身の送信側はまだ生きているため、リーダーには別のキャンセル機構を通じて通知します……

シャットダウン処理を正しく書き直しましょう。

:::caution{title="キャンセルとクリーンアップのカバレッジ"}

プリミティブな共有アトミック値の読み取りは、両方のバックエンドで格納された値を保持します。ただし、完全なシャットダウンは引き続きキャンセル伝播とリソースクリーンアップに依存しており、ネイティブ側のガードの生存期間はまだ完全ではありません。選択したバックエンドでフロー全体を確認してください。[タスク間での状態共有](/ja/docs/cookbook/shared-state) も参照してください。
:::

```verum
// 共有フラグによるシャットダウン
let stopping = Shared.new(AtomicBool.new(false));
let s_clone = stopping.clone();
spawn async move {
    wait_for_signal(Signal.Interrupt).await;
    s_clone.store(true, MemoryOrdering.Release);
};

// リーダー側:
while !stopping.load(MemoryOrdering.Acquire) && /* ... */ {
    // 次の行を読み込む
}
```

あるいは、さらにシンプルに: シャットダウン通知用のブロードキャストチャネルと各ステージでの `select!` を使います。

## 8. テスト {#8-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

    @test
    async fn pipeline_preserves_count() {
        // インメモリの Reader 経由で疑似入力を注入する。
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
        // 遅いコンシューマ: 各 recv の後にスリープする。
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
        assert(elapsed.as_millis() >= 450);      // 9 回のスリープ × 50 ms
    }
}
```

## 9. 実行する {#9-run}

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

## 学んだこと {#what-you-learned}

- **パイプラインの接着剤としてのチャネル。** 各ステージは 1 つのタスクであり、境界付きチャネルが自動的なバックプレッシャーを提供します。
- **生存期間管理のための Nursery。** spawn されたすべてのタスクはパイプラインの終了まで生存するか、パイプラインとともにキャンセルされます。
- **リトライ + サーキットブレーカー** が I/O を伴うステージの周囲で自然に合成されます。
- **フラグ + シグナルタスクによるグレースフルシャットダウン** — `Ctrl+C` によるデータ損失を防ぎます。
- **ステージ境界における篩型。** `ValidRecord` は「バリデーターが責務を果たした」ことを型の中に符号化します。

## 次のステップ {#next}

- **分散パイプライン**: チャネルをネットワークプロトコル（`net.tcp`）に置き換え、`@derive(Serialize)` でシリアライズします。
- **Exactly-once 処理**: ディスク上のジャーナルと冪等なライターを追加します。
- **メトリクス**: `Metrics` コンテキストを追加し、各ステージでスループット、遅延、エラー件数を記録します。

## 関連項目 {#see-also}

- **[async → チャネル](/ja/docs/stdlib/async#channels)**
- **[チャネルクックブック](/ja/docs/cookbook/channels)** — MPSC / broadcast / oneshot。
- **[レジリエンスクックブック](/ja/docs/cookbook/resilience)** — リトライ、サーキットブレーカー。
- **[runtime → スーパービジョン](/ja/docs/stdlib/runtime#supervision-runtime-supervisor)** — 長時間稼働するパイプライン向け。
