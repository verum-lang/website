---
sidebar_position: 2
title: "time（時刻）"
description: "Duration、Instant、SystemTime、Interval — 単調増加時刻とウォールクロック時刻。"
status: partial
locale: "ja"
canonicalId: "stdlib/time"
canonicalSha256: "68a27c2fe22d9018"
slug: "/ja/docs/stdlib/time"
---

# `core.time` — 時間長、瞬間、タイマー {#core-time-durations-instants-timers}

単調増加時刻（`Instant`）、ウォールクロック時刻（`SystemTime`）、時間長（duration）、
およびインターバルストリームを提供します。

| ファイル | 内容 |
|---|---|
| `duration.vr` | `Duration` — 時間幅 |
| `duration_parse.vr` | 人間が読める時間長文字列パーサー（`"1h30m"`、`"500ms"`、ISO 8601 `"PT…"`） |
| `instant.vr` | `Instant` — 単調増加な時点 |
| `system_time.vr` | `SystemTime`、`SystemTimeError` |
| `interval.vr` | `Interval`、`AsyncInterval` — ティックストリーム |
| `rfc3339.vr` | RFC 3339 タイムスタンプのパーサーおよびプリンター |
| `cron.vr` | POSIX 5 フィールド crontab パーサーおよび次回発火スケジューラ |
| `julian.vr` | ユリウス日 ↔ Unix / グレゴリオ暦変換（Richards 1998） |
| `mod.vr` | `Time` 名前空間および再エクスポート |

## モジュールの状態 {#module-status}

各 `core.time.*` モジュールは明示的な適合性ステータスを持ちます — [`core.base`](./base.md#module-status) や
[`core.collections`](./collections.md#module-status) と同じ契約です。ステータス行は、
Tier 0（インタプリタ）および Tier 2（AOT）の両方で `core-tests/time/<module>/` によって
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
| `duration_parse.vr` | **stable** | [core-tests/time/duration_parse](https://github.com/verum-lang/verum/tree/main/core-tests/time/duration_parse) — インタプリタでグリーン、AOT でもスイートの大半がパスします（わずかな残余があり、ユニットサブスイートの再実行は 34/34 です — 残りの失敗は値の欠陥ではなく layer-4 コンパイルクラッシュのフレイキーな挙動であり、歴史的なエラーパスのペアはテキスト不要の妥当性契約に至る 4 つの積み重ね修正によってクローズ済みです）。 |
| `instant.vr` | **unverified** | [core-tests/time/instant](https://github.com/verum-lang/verum/tree/main/core-tests/time/instant) — `Instant.now` と `Time.monotonic` は `core.intrinsics.runtime.time.monotonic_nanos` を使用します。符号付き算術とレコードのラウンドトリップには重点的なコントロールがあり、レコードのソートは引き続き固定されています。クロックはプロセス相対であるため、減算コントロールはゼロから離れた値で開始する必要があります。 |
| `system_time.vr`    | **stable** | [core-tests/time/system_time](https://github.com/verum-lang/verum/tree/main/core-tests/time/system_time) — インタプリタ 55/56（1 件の失敗はソートピン）。キャリー正規化された符号付き `checked_add`/`checked_sub`（修正前は負の時間長に対して `nanos ∈ [0,1e9)` 不変条件が偶然保たれていただけでした）、**符号付きタイムライン意味論** — `Maybe.None` は Int64 オーバーフローのみを通知し、エポック前の結果も有効です（`from_timestamp(-100)` と一貫）。`from_timestamp_millis` は負の入力をフロア正規化します。`regression_test.vr §B–§D` で固定済み。 |
| `interval.vr` | **stable** | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) — インタプリタカバレッジにはブロッキング `tick()` の統合と負の周期クランプが含まれます。ライブ非同期ポーリングには別途エグゼキュータカバレッジが必要です。 |
| `rfc3339.vr`        | **stable** | [core-tests/time/rfc3339](https://github.com/verum-lang/verum/tree/main/core-tests/time/rfc3339) — インタプリタでグリーン。**1970 年以前のフォーマットを修正済み**（切り捨て→ユークリッド日分割；修正前は `format_utc(-1)` が "1970-01-01T00:00:01Z" を出力していました）およびラウンドトリップを固定済み（`regression_test.vr §E`）。オフセットのユニットテスト自体に欠陥があったため（エポック基準の期待値を持つ 2026 年の日付）、修正済みです。 |
| `cron.vr`           | **stable** | [core-tests/time/cron](https://github.com/verum-lang/verum/tree/main/core-tests/time/cron) — `decompose` のフロア意味論およびエポック前の瞬間に対する分アライメントを含め、全スイートがインタプリタでパスします。 |
| `julian.vr`         | **partial** | [core-tests/time/julian](https://github.com/verum-lang/verum/tree/main/core-tests/time/julian) — インタプリタでグリーン、AOT でも 1 件を除きすべてパスします — バイトスライス走査を含まない純粋な Int/Float 演算であるため、同ファミリー内で最良の状態です。 |
| `mod.vr` | **unverified** | [core-tests/time/mod](https://github.com/verum-lang/verum/tree/main/core-tests/time/mod) — 重点的なインタプリタコントロールが負のスリープ時間長、ライブクロックのコンストラクタ／アクセサのラウンドトリップ、monotonic/Instant のブラケット、および `Interval.tick()` のブロッキング、ミス周期、ゼロ周期の挙動をカバーしています。 |

インタプリタカバレッジとネイティブカバレッジは別個です。各モジュールの監査には、
バイトスライスやメソッドディスパッチのパスを含む保留中のネイティブチェックが記録されています。
インタプリタでの `stable` 結果は AOT パリティを確立するものではありません。
`complete` への昇格には、[ステータス規約](./status-convention.md)で定義されたカバレッジが必要です。

ステータステーブルはファイルの `lifecycle` アノテーションではなく、実行時の真実を表します。
`lifecycle: Lifecycle.Theorem("v0.1")` は*仕様*のライフサイクル（契約が約束するもの）であり、
上記のテーブルは*実装*のライフサイクル（ランタイムが現在提供しているもの）です。
両者が乖離する場合、呼び出し元にとってはテーブルが信頼できる情報源となります。

---

## `Duration` {#duration}

ナノ秒精度の時間幅です。

### 生成 {#construction}

```verum
Duration.new(secs: Int, nanos: Int) -> Duration
```

| | |
|---|---|
| `Duration.from_secs(secs)` |  |
| `Duration.from_millis(ms)` |  |
| `Duration.from_micros(us)` |  |
| `Duration.from_nanos(ns)` |  |
| `Duration.from_secs_f64(f)` |  |
| `Duration.ZERO` |  |
| `Duration.MAX` |  |

`Duration` は**符号付き**であり、すべてのコンストラクタは符号を保持します。
`Duration.from_nanos(-1).as_nanos()` はゼロではなく `-1` です。減算は
ゼロへのクランプではなく負の結果を保持します — ゼロにクランプしたい場合は
`saturating_sub` を使用してください。これにより
`duration_parse.parse(&Text.from("-15m"))` が「15 分前」を意味できるようになり、
Rust ではなく Go、Java、C++ の設計と一致します。

各コンストラクタには `from_` プレフィックスを省いた短い別名 —
`Duration.nanos(n)`、`.micros(n)`、`.millis(n)`、`.secs(n)` — があり、
どちらの綴りも同じ関数です。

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

`Eq`、`Ord`、`Clone`、`Copy`、`Hash`、`Debug`、`Display` を実装しています。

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
i + duration        i - duration
i < other    i == other                   // 比較
```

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

## `SystemTime` — ウォールクロック時刻 {#systemtime-wall-clock-time}

現実世界の時刻に結びついています。調整（NTP、夏時間、うるう秒）の対象となります。

```verum
SystemTime.now() -> SystemTime
SystemTime.UNIX_EPOCH                    // 1970-01-01T00:00:00Z

t.duration_since(&earlier) -> Result<Duration, SystemTimeError>
t.elapsed() -> Result<Duration, SystemTimeError>
t.checked_add(duration) -> Maybe<SystemTime>
t.checked_sub(duration) -> Maybe<SystemTime>
t + duration        t - duration
t < other    t == other

type SystemTimeError is
    | WentBackwards(Duration)      // `earlier` が `self` より後である
    | Overflow;                    // 時間幅が Int64 ナノ秒に収まらない

err.duration() -> Duration         // 逆行した時間幅；`Overflow` の場合はゼロ
```

### Unix エポックヘルパー {#unix-epoch-helper}

```verum
let now = SystemTime.now();
let unix_ms = now.duration_since(&SystemTime.UNIX_EPOCH)
    .unwrap_or(Duration.ZERO)
    .as_millis();
```

### 使い分け {#when-to-use-which}

| 用途 | 使用する型 |
|---|---|
| 経過時間の計測 | `Instant` |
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

## `Interval` — 繰り返しタイマー {#interval-repeating-timer}

2 種類の型があり、間違った方を選ぶのがよくあるミスです：`Interval` は
**呼び出し元スレッドをブロックし**、`AsyncInterval` は `Stream` です。

```verum
Interval.new(period: Duration) -> Interval        // 1 周期後に最初のティック
Interval.immediate(period: Duration) -> Interval  // 最初のティックが即座に発火

iv.tick() -> Int          // 次のティックまでブロック；下記参照
iv.period() -> Duration
iv.reset()                // 次のティックを今から 1 周期後に設定
```

`tick()` は**経過した周期の数**（通常は `1`）を返します。遅れた呼び出し元が
ティックを逃した場合、遅れた分のカウントを受け取り、スケジュールはその分を飛ばして進むため、
インターバルにドリフトが蓄積せず、ミスしたティックの意味を呼び出し側で判断できます：

```verum
let mut iv = Interval.new(1.secs());
loop {
    let missed = iv.tick() - 1;
    if missed > 0 {
        print(f"fell behind by {missed} tick(s)");
    }
    heartbeat();
}
```

`MissedTickBehavior` のような設定項目はありません：戻り値がそのまま報告であり、
キャッチアップが固定のポリシーとなっています。

### `AsyncInterval` — ストリーム形式 {#asyncinterval-the-stream-form}

```verum
interval(period: Duration) -> AsyncInterval
interval_ms(ms: Int) -> AsyncInterval
AsyncInterval.new(period) -> AsyncInterval
aiv.reset()
```

`Item = ()` の `Stream` を実装しているため、手動でティックを進めるのではなく、
ストリームコンビネータと組み合わせて使えます：

```verum
interval(Duration.millis(100))
    .take(5)
    .for_each(|_| { print("tick"); })
    .await;
```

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

```verum
monotonic_nanos() -> UInt64              // CLOCK_MONOTONIC / 相当機能
realtime_nanos() -> UInt64               // CLOCK_REALTIME / 相当機能
realtime_secs() -> Int64
sleep_ms(ms)                             sleep_ns(ns)
```

これらは高レベル API の基盤となる `@requires_runtime` 組み込み関数です。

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
範囲外のフィールドは `Rfc3339Error.OutOfRange` として型付けされます。2012 年以前の
`:60` うるう秒はパース時に受理され、Unix 秒出力では `:59` に丸められます。

## `cron` — crontab 式評価器 {#cron-crontab-expression-evaluator}

```verum
mount core.time.cron.{CronExpr};

let c = CronExpr.parse(&Text.from("*/5 8-18 * * MON-FRI"))?;
let next_unix = c.next_after_unix(now_unix)?;
```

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
スケジューラ API で使用されます。タイプミスは暗黙のデフォルト化ではなく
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

## 未解決の欠陥 {#open-defects}

`Duration` は符号付きです：`Duration.nanos(-1).as_nanos()` と
`Duration.from_nanos(-1).as_nanos()` はどちらも `-1` を返し、
`duration_parse.parse(&Text.from("-15m"))` は負の時間幅を受理します。
`duration_since` は Int64 ナノ秒の範囲を超えると結果をラップするのではなく
`Overflow` を報告します。残りの制限事項は以下の通りです。

| ID | モジュール | 対象範囲 | 解決方針 |
|---|---|---|---|
| `cron §A` | `cron.vr` | vixie-cron 拡張（`@hourly`/`W`/`L`/`#n`）のサポートなし。 | 文書化済みの機能ギャップ。想定される形状は `extensions: bool` コンストラクタフラグです。 |
| `rfc3339 §A/§B/§C` | `rfc3339.vr` | 空の小数部 / 10 桁以上の切り捨て / 範囲外オフセットのピンが欠如。 | これら 3 ケースのピンと境界ガードを追加します。 |
| `interval §A/§B` | `interval.vr` | ブロッキング `Interval.tick()` と `AsyncInterval.poll_next` のライブポールテストが `@slow` マーカーとエグゼキュータハーネスでゲートされています。 | エグゼキュータハーネスが実装され次第 `vcs/specs/L2-standard/async/` にピンを配置します。 |

## 関連項目 {#see-also}

- **[async → タイマー](/ja/docs/stdlib/async#timers)** — `sleep`、`timeout`、`Interval`。
- **[intrinsics](/ja/docs/stdlib/intrinsics)** — `monotonic_nanos`、`rdtsc`、`rdtscp`。
- **[sys](/ja/docs/stdlib/sys)** — プラットフォームの `clock_gettime` / libSystem 相当機能。
- **[`stdlib/database`](/ja/docs/stdlib/database)** — ネイティブ SQLite が `julianday(...)` / `date(...)` タイムスタンプに `julian` を使用します。
