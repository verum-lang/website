---
sidebar_position: 2
title: "time（時刻）"
description: "Duration、Instant、SystemTime、RFC 3339、cron、時間長パース、およびユリウス日 — 単調増加時刻とウォールクロック時刻。"
status: partial
status_detail: "インタープリタ適合性テストが duration_parse、system_time、rfc3339、interval、および cron（stable）で通過しています。duration、julian、および stopwatch は partial カバレッジを持ち、instant および mod は INVENTORY.md において unverified のままです。"
locale: "ja"
canonicalId: "stdlib/time"
canonicalSha256: "c4d69a8a05d28ac7"
slug: "/ja/docs/stdlib/time"
---

# `core.time` — 時間長、瞬間、暦 {#core-time-durations-instants-calendars}

単調増加時刻（`Instant`）、ウォールクロック時刻（`SystemTime`）、符号付きナノ秒時間長（`Duration`）、RFC 3339 タイムスタンプ、POSIX crontab スケジューリング、人間可読な時間長パース、およびユリウス日変換を提供します。
`core.time` は **Ring 2（`data`）** に位置し、繰り返しタイマー（`Interval` および `AsyncInterval`）は `AsyncInterval` が `Stream` を実装しているため [`core.async.interval`](/ja/docs/stdlib/async#timers)（Ring 3）に配置されています。

| ファイル | 内容 |
|---|---|
| `duration.vr` | `Duration` — 符号付きナノ秒時間幅 + 整数後置コンストラクタ |
| `duration_parse.vr` | 人間が読める時間長文字列パーサー（`"1h30m"`、`"500ms"`、ISO 8601 `"PT…"`） |
| `instant.vr` | `Instant` — 単調増加な時点 |
| `stopwatch.vr` | `Stopwatch` — 一時停止可能な単調増加ストップウォッチ（`start`、`stop`、`lap`、`elapsed`、`restart`） |
| `system_time.vr` | `SystemTime`、`SystemTimeError`、Unix エポックヘルパー（`now_unix_*`、`epoch_seconds`） |
| `rfc3339.vr` | RFC 3339 タイムスタンプのパーサーおよびプリンター |
| `cron.vr` | POSIX 5 フィールド crontab パーサーおよび次回発火スケジューラ |
| `julian.vr` | ユリウス日 ↔ Unix / グレゴリオ暦変換（Richards 1998） |
| `mod.vr` | `Time` 名前空間および再エクスポート |

## クイックスタート {#quick-start}

```verum
mount core.time.{Duration, Instant};
mount core.time.rfc3339.{parse as parse_rfc3339, format_rfc3339};
mount core.time.duration_parse.{parse as parse_duration};

fn main() {
    let budget: Duration = parse_duration(&"250ms").unwrap();
    assert_eq(budget.as_millis(), 250);

    let started = Instant.now();
    let elapsed = started.elapsed();
    assert(elapsed.as_nanos() >= 0);

    let ts = parse_rfc3339(&"2026-06-15T12:30:00Z").unwrap();
    assert_eq(format_rfc3339(&ts), "2026-06-15T12:30:00Z");
}
```

### 時刻型の選択 {#choosing-a-time-type}

| 用途 | 使用する型／モジュール | クロック保証 |
|---|---|---|
| 時間幅、タイムアウト、または算術差分 | `Duration` (`core.time`) | 符号付きナノ秒（`Int`）；人間可読文字列のパースには `core.time.duration_parse.parse` を使用 |
| 経過レイテンシや期限の計測 | `Instant` / `Stopwatch` | 単調増加 — NTP/DST の変更で逆行することはない |
| ログやストレージ用のウォールクロック時刻 | `SystemTime` / `core.time.rfc3339` | 協定世界時（UTC）/ Unix エポック；時刻同期時に調整される場合がある |
| 定期的なカレンダースケジュール（`0 9 * * 1-5`） | `CronExpr` (`core.time.cron`) | 純粋 UTC 5 フィールド POSIX crontab 次回発火計算 |
| 歴史的日付 / SQLite `julianday` | `core.time.julian` | 先発グレゴリオ暦 ↔ ユリウス日 / 修正ユリウス日 |
| 非同期の周期的ティックストリーム | [`core.async.interval`](/ja/docs/stdlib/async#timers) | Ring 3 非同期エグゼキュータ上で `Stream` を実装 |

## モジュールの状態 {#module-status}

各 `core.time.*` モジュールは明示的な適合性ステータスを持ちます — [`core.base`](./base.md#module-status) や
[`core.collections`](./collections.md#module-status) と同じ契約です。ステータス行は、
Tier 0（インタプリタ）および Tier 1（AOT）の両方で `core-tests/time/<module>/` によって
実行されたモジュールの公開 API に対する真理値表です。ティア間の不一致はそれ自体がテスト失敗となります。

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての項目に加え、適合性インベントリが最高評価に設定するカバレッジ基準を満たしています。すなわち、代数的法則がプロパティテストによって固定され、標準ライブラリ横断の統合が検証され、モジュールの監査指摘事項が解決またはルーティング済みです。**stable** なモジュールはこれらが整った段階で **complete** に昇格します — 両者は同義ではありません。 |
| **stable** | すべての公開メソッドがインタプリタ + AOT で適合性テスト済みであり、代数的法則が固定されています。 |
| **partial** | サブセットが安定しており、残りは上流の欠陥によってゲートされています（モジュールごとに記載）。 |
| **regression-only** | テストが言語レベルの欠陥（クロスモジュールヘルパー呼び出し時の関数 ID 再マップ、アーカイブ駆動の `monotonic_nanos` 解決など）でゲートされています。 |
| **undocumented** | ソースからのスナップショットであり、実行時の適合性固定はまだありません。 |
| **unverified** | このモジュールに対して適合性スイートがまだ実行されていないため、行の記載は実測値ではありません。**undocumented** とは異なり、モジュールは `core-tests/` にルーティング済みですが、結果を要求し始めた活性チェック以降、結果が記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `duration.vr` | **partial** | [core-tests/time/duration](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration) — レコードベースのコンストラクタ／アクセサ、符号付き分解、負の値の Debug 出力、および `Int.MIN × -1` 乗算ガードにはリグレッションカバレッジがあります。レコードのソートとテストパイプラインの `d / Int` は既知の制限として固定されたままです。より広範なネイティブ再検証は保留中です。 |
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — インタプリタで通過し、人間可読および ISO 8601 形式の時間長パースと構造化エラーパスをカバーしています。より広範な AOT パリティ検証は引き続き追跡中です。 |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` と `Time.monotonic` は `core.intrinsics.runtime.time.monotonic_nanos` を使用します。符号付き算術とレコードのラウンドトリップには重点的なコントロールがあり、レコードのソートは引き続き固定されています。クロックはプロセス相対であるため、減算コントロールはゼロから離れた値で開始する必要があります。 |
| `stopwatch.vr` | **partial** | [core-tests/time/stopwatch](https://github.com/verum-lang/verum/tree/main/core-tests/time/stopwatch) — `monotonic_nanos` と `Duration` に裏付けられたクロスプラットフォームの `Stopwatch` であり、`new`、`started`、`stopped`、`start`、`stop`、`reset`、`restart`、`elapsed`、`lap`、および `is_running` をカバーしています。 |
| `system_time.vr` | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — `nanos ∈ [0, 1e9)` を維持するキャリー正規化済み符号付き `checked_add`/`checked_sub`、`Maybe.None` が `Int64` オーバーフローを示す一方でエポック前のタイムスタンプも有効とする符号付きタイムライン意味論（`from_timestamp(-100)` と一貫）、および `from_timestamp_millis` での負入力のフロア正規化を備えます。レコードのソートは既知の制限事項のままです。 |
| `rfc3339.vr` | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — インタプリタカバレッジには UTC およびオフセット形式のフォーマット、1970 年以前のユークリッド日分割、およびラウンドトリップパースが含まれます。 |
| `cron.vr` | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — インタプリタカバレッジには `decompose` のフロア意味論とエポック前の瞬間に対する分アライメントが含まれます。 |
| `julian.vr` | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — 純粋な `Int`/`Float` カレンダー変換はインタプリタで通過し、AOT でもほぼすべてのケースをカバーします。 |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — 重点的なインタプリタコントロールが負のスリープ時間長、ライブクロックのコンストラクタ／アクセサのラウンドトリップ、および monotonic/`Instant` のブラケットをカバーしています。 |

インタプリタカバレッジとネイティブカバレッジは別個です。各モジュールの監査には、
バイトスライスやメソッドディスパッチのパスを含む保留中のネイティブチェックが記録されています。
インタプリタでの `stable` 結果は AOT パリティを確立するものではありません。
`complete` への昇格には、[ステータス規約](./status-convention.md)で定義されたカバレッジが必要です。

ステータステーブルはファイルの `lifecycle` アノテーションではなく、実行時の真実を表します。
`@arch_module(...)` の `lifecycle: Lifecycle.Definition` はソースモジュールのライフサイクル宣言であり、
上記のテーブルはランタイムが現在提供している内容を記録しています。
両者が乖離する場合、呼び出し元にとってはテーブルが信頼できる情報源となります。

---

## `Duration` {#duration}

ナノ秒精度の時間幅です。

### 生成 {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| コンストラクタ | 短縮別名 | 意味 |
|---|---|---|
| `Duration.zero()` | — | ゼロ長の時間幅（`0 ns`） |
| `Duration.max_value()` | — | 表現可能な最大の符号付き時間幅（`Int.max_value()` ns） |
| `Duration.from_nanos(n)` | `Duration.nanos(n)` | `n` ナノ秒（符号付き） |
| `Duration.from_micros(n)` | `Duration.micros(n)` | `n` マイクロ秒（符号付き） |
| `Duration.from_millis(n)` | `Duration.millis(n)` | `n` ミリ秒（符号付き） |
| `Duration.from_secs(n)` | `Duration.secs(n)` | `n` 秒（符号付き） |
| `Duration.from_minutes(n)` | `Duration.mins(n)` | `n` 分（符号付き） |
| `Duration.from_hours(n)` | `Duration.hours(n)` | `n` 時間（符号付き） |
| `Duration.from_days(n)` | — | `n` 日（24 時間単位、符号付き） |
| `Duration.from_weeks(n)` | — | `n` 週（7 日単位、符号付き） |
| `Duration.from_secs_f64(f)` | — | 小数秒をゼロ方向へ切り捨ててナノ秒に変換 |

`Duration` は**符号付き**であり、すべてのコンストラクタは符号を保持します。
`Duration.from_nanos(-1).as_nanos()` はゼロではなく `-1` です。減算は
ゼロへのクランプではなく負の結果を保持します — ゼロにクランプしたい場合は
`saturating_sub` を使用してください。これにより
`duration_parse.parse(&Text.from("-15m"))` が「15 分前」を意味できるようになり、
Rust ではなく Go、Java、C++ の設計と一致します。

`Duration.zero()` と `Duration.max_value()` は静的メソッドです（`Duration.ZERO` や `Duration.MAX` といった関連定数はありません）。短縮コンストラクタ（`Duration.nanos`、`.micros`、`.millis`、`.secs`、`.mins`、`.hours`）は、対応する `from_*` と同じ内部表現に直接委譲します。

### リテラル糖衣構文（任意の整数に対して） {#literal-sugar-on-any-integer}

```verum
5.nanos()       5.micros()      5.millis()
5.secs()        5.mins()        5.hours()
// このファミリーは意図的に `hours` で止まっています：`Duration` 自身の
// 短いコンストラクタを同義語なしでそのまま反映しています。より長い期間には
// コンストラクタ名を明示してください — `Duration.from_days(5)`, `Duration.from_weeks(2)`.
```

### 検査 {#inspection}

```verum
d.as_nanos() -> Int        d.as_micros() -> Int
d.as_millis() -> Int       d.as_secs() -> Int
d.as_minutes() -> Int      d.as_hours() -> Int
d.as_days() -> Int         d.as_weeks() -> Int
d.as_secs_f64() -> Float
d.subsec_nanos() -> Int    d.subsec_micros() -> Int    d.subsec_millis() -> Int
d.is_zero() -> Bool
```

### 算術演算 {#arithmetic}

```verum
d + d2        d - d2        d * n         d / n
d.checked_add(d2) / checked_sub / checked_mul / checked_div -> Maybe<Duration>
d.saturating_add(d2) / saturating_sub / saturating_mul
// スケーリングは `Int` によるものです。浮動小数点係数での乗算や
// `saturating_div` はありません：除算が失敗するのは除数がゼロのときだけであり、
// それは `checked_div` がすでに報告するためです。
```

`PartialEq`、`Eq`、`PartialOrd`、`Ord`、`Default`、`Clone`、`Copy`、`Hash`、`Debug`、および `Display` を実装しています（さらに `public nanos: Int` および単位スケール定数 `NANOS_PER_MICRO`、`NANOS_PER_MILLI`、`NANOS_PER_SEC`、`NANOS_PER_MIN`、`NANOS_PER_HOUR`、`MILLIS_PER_SEC`、`MICROS_PER_SEC` を公開しています）。
すべての純粋な `Duration` コンストラクタ、単位アクセサ、`is_zero()`、および `checked_*` / `saturating_*` 算術メソッドは `pure fn` として宣言されているため、`excludes {Async}` 境界エラーを引き起こすことなく、`Maybe.and_then` のような同期コンビネータ内で直接合成できます。

---

## `Instant` — 単調増加時刻 {#instant-monotonic-time}

常に前進します。ウォールクロックの調整（NTP、夏時間、手動時刻変更）の影響を受けません。
経過時間の計測に使用します。

```verum
Instant.now() -> Instant

i.elapsed() -> Duration                 // この瞬間からの経過時間
i.duration_since(earlier) -> Maybe<Duration>   // i < earlier の場合は None
i.saturating_duration_since(earlier) -> Duration  // i < earlier の場合はゼロ

i.checked_add(duration) -> Maybe<Instant>
i.checked_sub(duration) -> Maybe<Instant>
Instant.from_nanos(nanos) -> Instant     i.as_nanos() -> Int
i + duration        i - duration        i - other -> Duration
i < other    i == other                   // 比較
```

`Instant` は `PartialEq`、`Eq`、`PartialOrd`、`Ord`、`Clone`、`Copy`、
`Hash`、`Debug`、および `Display`（加えて `Sub<Instant, Output = Duration>`）を実装しています。

`cmp` で 2 つの瞬間を比較するには `core.base.protocols.Ord` をマウントします。
`early = Instant.from_nanos(17)` と `late = Instant.from_nanos(43)` の場合、
`early.cmp(&late)` は `Ordering.Less` を返します。引数を入れ替えると
`Ordering.Greater` を返します。同じ瞬間同士を比較すると `Ordering.Equal` を返します。

### 典型的な計測 {#typical-measurement}

```verum
let start = Instant.now();
do_work();
let elapsed = start.elapsed();
print(f"took {elapsed.as_millis()} ms");
```

---

## `Stopwatch` — 一時停止可能な単調増加タイミング {#stopwatch}

`Instant` および `Duration` と同じ単一宣言パターンに従うクロスプラットフォームの
単調増加ストップウォッチです。クロックの読み取りは
`core.intrinsics.runtime.time.monotonic_nanos` に委譲され、経過時間幅は
正規の `Duration` 値として返されます。`Clone` と `Copy` を実装しています。

```verum
mount core.time.{Stopwatch, Duration};

Stopwatch.new() -> Stopwatch        // 計測中の状態で作成
Stopwatch.started() -> Stopwatch    // new() の明示的な別名
Stopwatch.stopped() -> Stopwatch    // 0 ns で一時停止状態で作成

sw.start()                          // 再開（すでに計測中なら何もしない）
sw.stop()                           // 累積経過時間を保持して一時停止
sw.reset()                          // 経過時間をクリアして停止
sw.restart()                        // 経過時間をクリアして即座に開始
sw.elapsed() -> Duration            // 累積時間 + 現在の実行区間の合計時間長
sw.lap() -> Duration                // 経過時間を返してカウンタをゼロ化（実行状態は維持）
sw.is_running() -> Bool
```

```verum
mount core.time.{Stopwatch, Duration};

fn measure_phases() -> (Duration, Duration) {
    let mut sw = Stopwatch.started();
    let phase1 = sw.lap();
    sw.stop();
    let paused = sw.elapsed();
    sw.start();
    let phase2 = sw.elapsed();
    assert(paused >= Duration.zero());
    (phase1, phase2)
}
```

---

## `SystemTime` — ウォールクロック時刻 {#systemtime-wall-clock-time}

現実世界の時刻に結びついています。調整（NTP、夏時間、うるう秒）の対象となります。

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH() -> SystemTime    // 1970-01-01T00:00:00Z（静的関数）
SystemTime.from_timestamp(secs: Int) -> SystemTime
SystemTime.from_timestamp_millis(ms: Int) -> SystemTime

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.duration_since_epoch() -> Duration
t.elapsed() -> Result<Duration, SystemTimeError>
t.timestamp() -> Int                     // 整数 Unix 秒
t.timestamp_millis() -> Int              // Unix ミリ秒
t.timestamp_nanos() -> Int               // Unix ナノ秒
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` が `self` より後である
    | Overflow;                    // 時間幅が Int64 ナノ秒に収まらない

err.duration() -> Duration         // 逆行した時間幅；`Overflow` の場合はゼロ
```

`core.time.system_time` は、ウォールクロックの Unix タイムスタンプを取得する自由な利便性関数として `now_unix_ns()`、`now_unix_us()`、`now_unix_ms()`、`now_unix_s()`、および `epoch_seconds()`（`now_unix_s()` の別名）もエクスポートします。

### Unix エポックヘルパー {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH())
    .unwrap_or(Duration.zero())
    .as_millis();
```

### 使い分け {#when-to-use-which}

| 用途 | 使用する型 |
|---|---|
| 経過時間の計測 | `Instant` |
| 一時停止 / 再開 / ラップ計測 | `Stopwatch` |
| 将来の処理のスケジューリング | `Instant.now() + duration` |
| ログ用やユーザー表示用のタイムスタンプ | `SystemTime` |
| ファイルシステムの `mtime` との比較 | `SystemTime` |
| 永続レコードとしての保存 | `SystemTime`（UNIX エポックへ変換） |

---

## スリープ {#sleep}

```verum
Time.sleep(duration)                            // ブロッキング
Time.sleep_ms(ms)                               Time.sleep_secs(secs)

sleep(duration).await                            // 非同期（core.async より）
sleep_until(instant).await
```

---

## 繰り返しインターバル（`core.async.interval`） {#repeating-intervals-core-async-interval}

`Interval`（ブロッキングの `tick() -> Int`）および `AsyncInterval`（`Item = ()` の `Stream`）は、`AsyncInterval` が `core.async.poll` と `core.async.stream` に依存するため、`core.time` ではなく **`core.async.interval`**（Ring 3）に配置されています。

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
```

完全な API リファレンス、および `core.async.interval.Interval`、`core.async.interval.AsyncInterval`、`core.async.timer.TimerInterval`、`core.async.stream.StreamInterval` の比較表については、**[`core.async` → タイマーとインターバル](/ja/docs/stdlib/async#timers)** を参照してください。

---

## `Time` 名前空間 {#time-namespace}

便利な静的メソッド群です。ウォールクロック時刻は意図的にここには含まれていません：
それはケイパビリティであり、誰でも呼べる静的メソッドではなく `Clock` コンテキストを通じて
取得するものです。単調増加な時点を取得するには `Instant.now()` を使用してください。

```verum
Time.now() -> Duration                  // 単調増加、エポックからの経過
Time.monotonic() -> Int                 // 生のナノ秒値
Time.sleep(duration)
Time.sleep_ms(ms)                       Time.sleep_secs(secs)
```

---

## 低レベル組み込み関数 {#low-level-intrinsics}

これらの `@requires_runtime` 組み込み関数は `core.intrinsics.runtime.time` にあり（`core.time` からは再エクスポートされません）、上位レベルの `Instant`、`SystemTime`、`Stopwatch`、および `Time` API の基盤となっています：

```verum
mount core.intrinsics.runtime.time.{
    monotonic_nanos,
    realtime_nanos,
    realtime_secs,
    sleep_ms,
    sleep_ns,
};

// monotonic_nanos() -> UInt64           // CLOCK_MONOTONIC / 相当機能
// realtime_nanos() -> UInt64            // CLOCK_REALTIME / 相当機能
// realtime_secs() -> Int64
// sleep_ms(ms: UInt64) / sleep_ns(ns: UInt64)
```

---

## ログ用タイムスタンプ {#timestamps-for-logs}

絶対時刻と単調増加経過時間の両方を記録する一般的なイディオムです：

```verum
type LogLine is {
    wall_time: SystemTime,
    elapsed_ms: Int,
    message: Text,
};

fn now_line(msg: Text, program_start: Instant) -> LogLine {
    LogLine {
        wall_time: SystemTime.now(),
        elapsed_ms: program_start.elapsed().as_millis(),
        message: msg,
    }
}
```

---

## `rfc3339` — ISO 8601 タイムスタンプ {#rfc3339-iso-8601-timestamps}

```verum
mount core.time.rfc3339.{Rfc3339Time, parse, format_utc, format_with_offset};

// パース
let t = parse(&Text.from("2026-04-22T14:30:00.123Z")).unwrap();
assert_eq(t.unix_seconds, 1_776_868_200);
assert_eq(t.nanos, 123_000_000);
assert_eq(t.offset_minutes, 0);

// フォーマット
let s = format_utc(t.unix_seconds, t.nanos);
let tz = format_with_offset(t.unix_seconds, 0, 180);  // +03:00
```

Howard Hinnant の civil-from-days 日付演算を用いた完全な RFC 3339 文法です
（外部の数学組み込み関数への依存なし）。大文字・小文字を区別しない `T` / `Z` 区切り文字、
`T` の代わりのスペース許容、ナノ秒精度の小数部（9 桁にパディングまたは切り捨て）、
パース時のオフセット保持および真の UTC への `unix_seconds` シフトを行います。
範囲外のフィールドは `Rfc3339Error.OutOfRange` として型付けされます。`core.time.rfc3339` は `format_utc_with_nanos`、`format_iso8601_basic`、`now_utc`、`add_seconds`、および `diff_seconds` もエクスポートします。`Rfc3339Time` は `Eq`、`Clone`、および `Debug` を導出し、`Rfc3339Error`（`Malformed(Text) | InvalidField(Text) | OutOfRange(Text)`）は `Display`、`Debug`、`PartialEq`、および `Eq` を実装します。2012 年以前の
`:60` うるう秒はパース時に受理され、Unix 秒出力では `:59` に丸められます。

## `cron` — crontab 式評価器 {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr, CronError};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

不正なスケジュールは `CronError`（`WrongFieldCount(Int) | InvalidField(Text) | ValueOutOfRange(Text)`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装）を返します。

POSIX 5 フィールドの crontab をパースします：

```
┌─── 分 (0-59)
│ ┌── 時 (0-23)
│ │ ┌─ 日 (1-31)
│ │ │ ┌ 月 (1-12; JAN-DEC)
│ │ │ │ ┌ 曜日 (0-6; SUN-SAT)
│ │ │ │ │
* * * * *
```

すべての構文形式（`*`、リテラル、`a-b`、`a-b/s`、`*/s`、`a,b,c`）、
大文字・小文字を区別しない `JAN..DEC` / `SUN..SAT` エイリアス、および日（DOM）と
曜日（DOW）の両方が明示的に制約されている場合の vixie-cron の OR 意味論
（Paul Vixie による 1987 年の書き換え以降のデフォルトの cron 動作）に対応しています。

`next_after_unix` は、一致箇所から離れている場合に最悪ケースの走査を
分単位から月単位へ削減するため、最も粗いフィールドのスキップスケジューリングを使用します。
発火しない病的な仕様に対するガードとして 8 年間の検索上限があります。

---

## `duration_parse` — 人間が読める時間長文字列 {#durationparse-human-readable-duration-strings}

```verum
mount core.time.duration_parse;

let d: Duration = duration_parse.parse(&Text.from("1h30m"))?;       // 1 時間 + 30 分
let t: Duration = duration_parse.parse(&Text.from("500ms"))?;       // 500 ミリ秒
let f: Duration = duration_parse.parse(&Text.from("1.5s"))?;        // 1.5 秒
let n: Duration = duration_parse.parse(&Text.from("-15m"))?;        // 負の時間幅
let i: Duration = duration_parse.parse(&Text.from("PT1H30M"))?;     // ISO 8601
```

2 つの文法を認識します：

| 形式 | 例 | 備考 |
|------|------|------|
| コンパクトな Go スタイル | `1h30m`、`500ms`、`2h 30m` | 空白を許容；小数も可 |
| ISO 8601 duration | `PT1H30M`、`P1D`、`PT0.5S` | 言語横断の設定ファイル向け |

### サポートされている単位 {#supported-units}

| 単位 | 接尾辞 | 例 |
|------|--------|-----|
| ナノ秒 | `ns` | `100ns` |
| マイクロ秒 | `us` / `µs` | `250us` |
| ミリ秒 | `ms` | `500ms` |
| 秒 | `s` | `30s` |
| 分 | `m` | `5m` |
| 時間 | `h` | `2h` |
| 日 | `d` | `7d` |
| 週 | `w` | `1w` |

設定ファイル（`timeout = "30s"`）、CLI フラグ（`--interval 5m`）、および
スケジューラ API で使用されます。`MAX_DURATION_INPUT_BYTES`（`256`）より長い入力はパース前に拒否されます。`DurationParseError`（`Empty | Malformed(Text) | UnknownUnit(Text) | Overflow | InputTooLong { public limit_bytes: Int }`）は `Display`、`Debug`、`PartialEq`、および `Eq` を実装し、タイプミスは暗黙のデフォルト化ではなく
`DurationParseError.UnknownUnit` として報告されます。

## `julian` — ユリウス日 ↔ Unix / グレゴリオ暦 {#julian-julian-day-unix-gregorian}

```verum
mount core.time.julian;
```

ユリウス日（JD）は、紀元前 4713 年 1 月 1 日正午 UTC（先発ユリウス暦）からの
連続日数カウントです。SQLite の `julianday(...)` / `strftime('%J', ...)` は
この形式でタイムスタンプを格納し、天文学や天体暦の計算でも使用されます。

### エポック定数 {#epoch-constants}

| 定数 | 値 | 基準 |
|------|-----|------|
| `JD_UNIX_EPOCH` | 2440587.5 | 1970-01-01 00:00 UTC |
| `JD_J2000` | 2451545.0 | 2000-01-01 12:00 UTC |
| `JD_MJD_EPOCH` | 2400000.5 | 修正ユリウス日基準（1858-11-17） |
| `SECS_PER_DAY` / `MILLIS_PER_DAY` | `86_400` / `86_400_000` | 整数日スケール（`Float64` 向けには `SECS_PER_DAY_F`、`MILLIS_PER_DAY_F`） |

### 変換 API {#conversion-surface}

```verum
public fn julian_from_unix_ms(ms: Int64) -> Float64;
public fn unix_ms_from_julian(jd: Float64) -> Int64;
public fn julian_from_unix_secs(s: Int64) -> Float64;
public fn unix_secs_from_julian(jd: Float64) -> Int64;

public fn julian_from_ymd(year: Int, month: Int, day: Int) -> Float64;
public fn ymd_from_julian(jd: Float64) -> (Int, Int, Int);

public fn time_fraction_from_hms(hour: Int, min: Int, sec: Int, ms: Int) -> Float64;
public fn hms_from_julian(jd: Float64) -> (Int, Int, Int, Int);  // (h, m, s, ms)

public fn julian_from_gregorian(y: Int, mo: Int, d: Int,
                                h: Int, mi: Int, s: Int, ms: Int) -> Float64;
public fn gregorian_from_julian(jd: Float64)
    -> (Int, Int, Int, Int, Int, Int, Int);  // (y, mo, d, h, mi, s, ms)

public fn mjd_from_julian(jd: Float64) -> Float64;
public fn julian_from_mjd(mjd: Float64) -> Float64;
```

アルゴリズムは Richards（*Mapping Time*, 1998）に基づきます。日数計算パスは
整数演算であり、1 日の小数部分のみ `Float64` を使用します — Float64 の 53 ビット仮数部は、
1970 年前後 ±8000 万年にわたってミリ秒精度を損失なく保持します。

---

## 既知の制限事項 {#open-defects}

`Duration` は符号付きです：`Duration.nanos(-1).as_nanos()` と
`Duration.from_nanos(-1).as_nanos()` はどちらも `-1` を返し、
`duration_parse.parse(&Text.from("-15m"))` は負の時間幅を受理します。
`duration_since` は `Int64` ナノ秒の範囲を超えると結果をラップするのではなく
`Overflow` を報告します。残りの制限事項は以下の通りです。

| モジュール | 現在の制限事項 | 注記 |
|---|---|---|
| `cron.vr` | vixie-cron 拡張（`@hourly`/`W`/`L`/`#n`）のサポートはありません。 | 標準の 5 フィールド POSIX crontab 式のみがパースされます。 |

## 関連項目 {#see-also}

- **[async → タイマー](/ja/docs/stdlib/async#timers)** — `sleep`、`timeout`、`Interval`。
- **[intrinsics](/ja/docs/stdlib/intrinsics)** — `monotonic_nanos`、`rdtsc`、`rdtscp`。
- **[sys](/ja/docs/stdlib/sys)** — プラットフォームの `clock_gettime` / libSystem 相当機能。
- **[`stdlib/database`](/ja/docs/stdlib/database)** — ネイティブ SQLite が `julianday(...)` / `date(...)` タイムスタンプに `julian` を使用します。
