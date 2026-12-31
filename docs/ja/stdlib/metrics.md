---
sidebar_position: 45
title: "core.metrics — Prometheus / OTel 互換インストルメンテーション"
description: "ロックフリーな Counter、UpDownCounter、Gauge、Histogram プリミティブ、カーディナリティ制限付き Registry スナップショット、AtomicF64、Prometheus テキスト形式（0.0.4）エンコーディング、差し替え可能な MetricsExporter プロトコル、および Dropwizard 形式の EWMA レートメーター。"
status: partial
status_detail: "インタープリタ適合性テストは全 8 サブモジュールでパスしています。core.metrics.ewma は stable であり、instrument、prometheus、histogram、value、label、registry、および exporter は部分的なカバレッジを持ちます。ネイティブ AOT との同等性には個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/metrics"
canonicalSha256: "763897461b2be2c8"
slug: "/ja/docs/stdlib/metrics"
---

# `core.metrics` — メトリクスレジストリ {#core-metrics-metrics-registry}

**レイヤー:** Ring 3 (`runtime`) · **マウント:** `mount core.metrics.*;`（特化プリミティブには `mount core.metrics.ewma.*;` / `mount core.metrics.value.AtomicF64;`）

`core.metrics` は、ロックフリーかつ OpenTelemetry 互換・Prometheus ネイティブな集約インストルメンテーションを提供します。`Registry` はスカラーインストルメント（`Counter`、`UpDownCounter`、`Gauge`）および累積 `Histogram` 分布を順序付き `LabelSet` タプルをキーとする名前付きファミリーにグループ化し、ファミリーごとのカーディナリティ上限（`MAX_LABEL_CARDINALITY_PER_FAMILY`）を強制し、Prometheus 0.0.4 テキストエンコーダまたはカスタム `MetricsExporter` 実装を通じてスナップショットを出力します。

集約カウンタ、ゲージ、レイテンシヒストグラム、および指数加重移動平均には `core.metrics` を選択してください。リクエスト単位の分散スパンおよび W3C Trace Context 伝播には [`core.tracing`](./tracing.md) を選択してください。

## クイックスタート {#quick-start}

```verum
mount core.metrics.{Registry, CounterConfig, encode};

fn scrape() -> Text {
    let registry = Registry.new();
    let requests = registry.counter(CounterConfig {
        name: "http_requests_total",
        help: "Completed requests",
        labels: ["method"],
    });
    let method: Text = "GET";
    let counter = requests.with(&[&method]);
    counter.get().inc();
    counter.get().add(2.0);
    encode(&registry)
}

fn main() {
    let body = scrape();
    assert(body.contains(&"# TYPE http_requests_total counter"));
    assert(body.contains(&"http_requests_total{method=\"GET\"} 3"));
}
```

エンコードされた出力：

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

## メトリクスインストルメントの選択 {#choosing-a-metric-instrument}

| 用途 | プリミティブ | セマンティクス |
| --- | --- | --- |
| 単調増加する累計値（処理リクエスト数、送信バイト数、エラー数） | `Counter` | 非減少の `AtomicF64`（`inc`、`add`）。負の増分でパニック |
| 相対的な増減で調整される値（処理中リクエスト数、アクティブ接続数） | `UpDownCounter` | 双方向の `AtomicF64`（`inc`、`dec`、`add`、`sub`）。Prometheus では `gauge` としてエクスポート |
| 特定時点の瞬間的な計測値（キュー長、メモリ使用バイト数、温度） | `Gauge` | 任意の `set` に加え相対的な増減調整（`inc`、`dec`、`add`、`sub`） |
| レイテンシ、ペイロードサイズ、および分位点分布 | `Histogram` | ロックフリーな累積 `HistogramBuckets`（`DEFAULT_BUCKETS`）、総カウント、および合計 |
| 指数加重移動平均およびスループットレート | `Ewma` / `TimeDecayingEwma` / `RateMeter`（`core.metrics.ewma`） | Dropwizard 形式の 1/5/15 分負荷および到着レート推定器 |
| リクエスト単位の分散スパンおよび W3C Trace Context 伝播 | [`core.tracing`](./tracing.md) | 因果スパンツリーおよび `traceparent` ヘッダの注入／抽出 |

## モジュール構成 {#module-layout}

`mount core.metrics.*;` は `LabelSet`、`LabelValue`、`Counter`、`UpDownCounter`、`Gauge`、`Histogram`、`HistogramBuckets`、`DEFAULT_BUCKETS`、`Registry`、`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig`、`HistogramConfig`、`MetricFamily`、`MetricEntry`、`MetricSample`、`MetricKind`、`MetricsExporter`、`ExportResult`、`encode`、および `encode_into` を再エクスポートします。

| サブモジュール | 公開サーフェス |
| --- | --- |
| `core.metrics.label` | `LabelSet`、`LabelValue`（`Text`）— 時系列ごとの挿入順ラベル値 |
| `core.metrics.value` | `AtomicF64` — `AtomicU64` ビットパターン上のロックフリー IEEE-754 倍精度浮動小数点数 |
| `core.metrics.instrument` | `Counter`、`UpDownCounter`、`Gauge` |
| `core.metrics.histogram` | `Histogram`、`HistogramBuckets`、`HistogramSnapshot`、`DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`、`MetricFamily`、`MetricKind`、`MetricSample`、`MetricEntry`、`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig`、`HistogramConfig`、`CounterHandle`、`UpDownCounterHandle`、`GaugeHandle`、`HistogramHandle`、`MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` プロトコル、`ExportResult` |
| `core.metrics.prometheus` | Prometheus テキストエクスポジション形式 0.0.4（`encode`、`encode_into`） |
| `core.metrics.ewma` | `Ewma`、`TimeDecayingEwma`、`RateMeter`、`LOAD_AVG_1`、`LOAD_AVG_5`、`LOAD_AVG_15` |

## インストルメント分類 {#instrument-taxonomy}

| インストルメント | メソッド | セマンティクス | Prometheus `# TYPE` | OTel インストルメント |
| --- | --- | --- | --- | --- |
| `Counter` | `new()`、`inc()`、`add(v: Float)`、`value() -> Float` | 単調増加。`v < 0.0` でパニック。`NaN` および無限大入力を黙示的に破棄 | `counter` | `Counter` |
| `UpDownCounter` | `new()`、`inc()`、`dec()`、`add(v: Float)`、`sub(v: Float)`、`value() -> Float` | 双方向。`NaN` および無限大入力を黙示的に破棄 | `gauge` | `UpDownCounter` |
| `Gauge` | `new()`、`set(v: Float)`、`inc()`、`dec()`、`add(v: Float)`、`sub(v: Float)`、`value() -> Float` | 任意の値。`NaN` および無限大入力を黙示的に破棄 | `gauge` | `ObservableGauge` |
| `Histogram` | `new(buckets)`、`observe(value: Float)`、`snapshot() -> HistogramSnapshot` | バケットごとの累積 `AtomicU64` カウント、`AtomicU64` 総カウント、`AtomicF64` 合計 | `histogram` | `Histogram` |

すべてのスカラーインストルメント（`Counter`、`UpDownCounter`、`Gauge`）、`AtomicF64`、`Histogram`、`MetricFamily`、`Registry`、および 4 つの登録ハンドルすべてが `Send` と `Sync` を実装しています（さらにスカラーインストルメントは `Default` と `Debug`、`Registry` は `Default`、`AtomicF64` と `Histogram` は `Debug` を実装しています）。すべてのスカラーインストルメントは `MemoryOrdering.Relaxed` を用いて `AtomicF64` に値を格納します。ヒストグラムのバケット更新も同様に観測をロックフリーに保つため `MemoryOrdering.Relaxed` を使用します。並行するスクレイプではバケット、カウント、および合計の間でわずかな読み取りスキューが観測される場合があります。スカラーインストルメントとは異なり、`Histogram.observe` は `NaN` や無限大入力をフィルタリングしません。

### `Gauge` と `UpDownCounter` の例 {#gauge-and-updowncounter-example}

```verum
mount core.metrics.{Registry, GaugeConfig, UpDownCounterConfig};

fn track_pool_state(registry: &Registry) {
    let active_conns = registry.up_down_counter(UpDownCounterConfig {
        name: "db_connections_active",
        help: "Active pooled database connections",
        labels: ["pool"],
    });
    let queue_depth = registry.gauge(GaugeConfig {
        name: "worker_queue_depth",
        help: "Current queued jobs",
        labels: [],
    });

    let primary: Text = "primary";
    let conn_metric = active_conns.with(&[&primary]);
    conn_metric.get().inc();
    conn_metric.get().add(3.0);
    conn_metric.get().dec();
    assert_eq(conn_metric.get().value(), 3.0);

    let depth = queue_depth.unlabeled();
    depth.get().set(42.0);
    depth.get().sub(2.0);
    assert_eq(depth.get().value(), 40.0);
}
```

### `Histogram`、`HistogramBuckets`、および `HistogramSnapshot` {#histogram-histogrambuckets-and-histogramsnapshot}

| 型 | API | 備考 |
| --- | --- | --- |
| `HistogramBuckets` | `defaults()`、`custom(bounds: &[Float])`、`linear(start: Float, width: Float, count: Int)`、`exponential(start: Float, factor: Float, count: Int)`、`bounds(&self) -> &List<Float>`、`len(&self) -> Int`、`clone(&self)` | `custom` は昇順ソートと重複除去を行います。`DEFAULT_BUCKETS` は 11 個の境界（`0.005` から `10.0`）を持ちます |
| `Histogram` | `new(buckets: HistogramBuckets)`、`observe(&self, value: Float)`、`snapshot(&self) -> HistogramSnapshot` | `value <= bound` を満たすすべてのバケット、および `count` と `sum` をインクリメントします |
| `HistogramSnapshot` | `bounds(&self) -> &List<Float>`、`counts(&self) -> &List<UInt64>`、`count(&self) -> UInt64`、`sum(&self) -> Float` | 読み取り専用の所有権付きスナップショット（`core.metrics.histogram.HistogramSnapshot`） |

| バケット生成手法 | 適した用途 |
| --- | --- |
| `HistogramBuckets.defaults()` | ミリ秒から秒にわたる HTTP/RPC レイテンシ |
| `HistogramBuckets.exponential(start, factor, count)` | ペイロードサイズやキュー深度などの広いダイナミックレンジ |
| `HistogramBuckets.linear(start, width, count)` | パーセンテージ比率などの一様な範囲 |
| `HistogramBuckets.custom(&bounds)` | P95/P99 アラート用の明示的な SLO しきい値 |

```verum
mount core.metrics.{Registry, HistogramConfig, HistogramBuckets};
mount core.metrics.histogram.HistogramSnapshot;

fn record_latency(registry: &Registry) -> HistogramSnapshot {
    let latency = registry.histogram(HistogramConfig {
        name: "http_request_duration_seconds",
        help: "Request duration in seconds",
        labels: ["route"],
        buckets: HistogramBuckets.custom(&[0.01, 0.05, 0.25, 1.0]),
    });

    let route: Text = "/orders";
    let hist = latency.with(&[&route]);
    hist.get().observe(0.032);
    hist.get().observe(0.180);

    let snap: HistogramSnapshot = hist.get().snapshot();
    assert_eq(snap.count(), 2_u64);
    assert(snap.sum() > 0.21);
    snap
}
```

## 登録、`LabelSet`、およびスナップショット（`core.metrics.registry`、`core.metrics.label`） {#registration-labelset-and-snapshots-core-metrics-registry-core-metrics-label}

### 登録とハンドル {#registration-and-handles}

ファミリーは `registry.counter(CounterConfig)`、`registry.up_down_counter(UpDownCounterConfig)`、`registry.gauge(GaugeConfig)`、および `registry.histogram(HistogramConfig)` で登録します。既存のメトリクス名を再登録すると、`MetricKind`、順序付き `label_names`、および（ヒストグラムの場合）`HistogramBuckets` の境界がすべて一致するときに既存のファミリーが返されます。種別、ラベルスキーマ、またはバケット境界のいずれかが不一致の場合はパニックします。

各登録は `.with(&[&Text]) -> Shared<Instrument>` および `.unlabeled() -> Shared<Instrument>` を持つハンドル（`CounterHandle`、`UpDownCounterHandle`、`GaugeHandle`、`HistogramHandle`）を返します。どちらも、系列を格納または解決する前に、渡されたラベル値の数がファミリーで宣言された `label_names.len()` と一致することを検証します（値の不足または過剰時はパニックします）。同じラベル値を解決すると同じ共有インストルメントが返されます。ホットパスでは、ミューテックス保護下の線形走査を繰り返さないよう `Shared<Instrument>` ハンドルをキャッシュしてください。

### `LabelSet` API（`core.metrics.label`） {#labelset-api-core-metrics-label}

`LabelSet` は（ファミリーの `label_names` 順と一致する）順序付き `List<LabelValue>` 値を格納し、`PartialEq`、`Eq`、`Clone`、`Default`、および `Debug` を実装します：`LabelSet.new()`、`LabelSet.from_slice(values: &[&Text])`、`LabelSet.from_list(values: List<LabelValue>)`、`push(&mut self, value: LabelValue)`、`values(&self) -> &List<LabelValue>`、`len(&self) -> Int`、`is_empty(&self) -> Bool`、`equals(&self, other: &LabelSet) -> Bool`（順序に敏感）、および `clone(&self) -> LabelSet`。

`MetricKind` は `PartialEq`、`Eq`、`Clone`、`Copy`、`Display`、および `Debug` を実装します。`HistogramBuckets` は `PartialEq`、`Eq`、`Clone`、`Default`、および `Debug` を実装し、`HistogramSnapshot` は `PartialEq`、`Eq`、`Clone`、および `Debug` を実装します。

### `Registry.snapshot()` と `MetricFamily` {#registry-snapshot-and-metricfamily}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;
public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`MetricFamily` は `name(&self) -> &Text`、`help(&self) -> &Text`、`kind(&self) -> MetricKind`、`label_names(&self) -> &List<Text>`、`buckets(&self) -> &HistogramBuckets`、および `snapshot_entries(&self) -> List<MetricEntry>` を公開します。

```verum
mount core.metrics.{Registry, MetricEntry, MetricSample};

fn inspect_registry(registry: &Registry) {
    for family_ref in registry.snapshot() {
        let family = family_ref.get();
        let entries: List<MetricEntry> = family.snapshot_entries();
        for entry in entries {
            match entry.sample {
                MetricSample.Scalar(v) => print(f"{family.name()} = {v}\n"),
                MetricSample.Distribution(h) => print(f"{family.name()} count={h.count()} sum={h.sum()}\n"),
            }
        }
    }
}
```

## Prometheus テキスト形式と `MetricsExporter` {#prometheus-text-format-and-metricsexporter}

### Prometheus エクスポジション（`core.metrics.prometheus`） {#prometheus-exposition-core-metrics-prometheus}

`encode(registry: &Registry) -> Text` はバッファを確保して登録済みのすべてのファミリーをエンコードします。`encode_into(registry: &Registry, out: &mut Text)` は呼び出し元が提供したバッファへ直接追記します。ラベル値の数は暗黙に切り捨てられるのではなく、ファミリーの `label_names` に対して検証されます（不一致時はパニックします）。ヘルプ文字列は `\` と `\n` をエスケープし、ラベル値は `\`、`\n`、および `"` をエスケープします。UTF-8 文字はそのまま出力されます。ヒストグラムは累積 `<name>_bucket{...,le="..."}` 行、`+Inf` バケット、`<name>_sum`、および `<name>_count` を出力します。

### カスタムエクスポータ（`core.metrics.exporter`） {#custom-exporters-core-metrics-exporter}

```verum
mount core.metrics.{Registry, MetricsExporter, ExportResult, encode};
mount core.time.duration.Duration;

type StdoutPrometheusExporter is {};

implement MetricsExporter for StdoutPrometheusExporter {
    fn export(&self, registry: &Registry) -> ExportResult {
        let payload = encode(registry);
        print(payload);
        ExportResult.Success
    }

    fn shutdown(&self, _timeout: Duration) -> ExportResult {
        ExportResult.Success
    }
}
```

`ExportResult` には 2 つのバリアント — `Success` と `Failure(Text)` — があり、`PartialEq`、`Eq`、`Clone`、`Display`、および `Debug` を実装します。

## ロックフリー `AtomicF64`（`core.metrics.value`） {#lock-free-atomicf64-core-metrics-value}

`AtomicF64` は IEEE-754 `Float` を `UInt64` ビットパターンとして `AtomicU64` 内に格納し、すべてのターゲットにわたってロックフリーなアトミック浮動小数点演算を提供します。

| メソッド | シグネチャ | 振る舞い |
| --- | --- | --- |
| `new` | `fn(v: Float) -> AtomicF64` | 初期浮動小数点ビットパターンをエンコードします |
| `load` | `fn(&self, ord: MemoryOrdering) -> Float` | `Float` へデコードするアトミックビットロード |
| `store` | `fn(&self, v: Float, ord: MemoryOrdering)` | ウェイトフリーなアトミックビットストア |
| `fetch_add` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | CAS リトライループ。変更前の `Float` を返します |
| `fetch_sub` | `fn(&self, v: Float, ord: MemoryOrdering) -> Float` | `fetch_add(-v, ord)` と等価 |

```verum
mount core.metrics.value.AtomicF64;
mount core.sync.atomic.MemoryOrdering;

let total = AtomicF64.new(10.0);
let prev = total.fetch_add(2.5, MemoryOrdering.Relaxed);
assert_eq(prev, 10.0);
assert_eq(total.load(MemoryOrdering.Relaxed), 12.5);
```

## 平滑化レート推定器（`core.metrics.ewma`） {#smoothed-rate-estimators-core-metrics-ewma}

直近重み付き平均およびイベントレートのための 3 つの定数メモリ推定器です。

| エクスポート | API | セマンティクス |
| --- | --- | --- |
| `LOAD_AVG_1` / `LOAD_AVG_5` / `LOAD_AVG_15` | `0.9200`、`0.9835`、`0.9945` | 5 秒のサンプリング周期に対する Unix 1 分、5 分、および 15 分減衰定数 |
| `Ewma` | `new(alpha: Float)`、`one_minute()`、`five_minute()`、`fifteen_minute()`、`update(&mut self, x: Float)`、`value(&self) -> Float`、`is_seeded(&self) -> Bool`、`reset(&mut self)` | 固定 $\alpha$ 平滑化：$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$。$\alpha \le 0$ を `0.001` に、$\alpha > 1$ を `1.0` にクランプします。最初の `update` は混合せず直接シードを設定します。 |
| `TimeDecayingEwma` | `new(tau: Duration)`、`one_minute()`、`update(&mut self, x: Float, now: Instant)`、`value(&self) -> Float`、`is_seeded(&self) -> Bool`、`reset(&mut self)` | 実時間減衰：$\text{decay} = e^{-\Delta t / \tau}$、$S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$。範囲縮小および 5 次テイラー多項式（$[0, 20]$ 上で ~1e-6 精度）を用いて内部で $e^{-x}$ を計算します。 |
| `RateMeter` | `new()`、`mark(&mut self, n: UInt64)`、`one_minute_rate(&self) -> Float`、`five_minute_rate(&self) -> Float`、`fifteen_minute_rate(&self) -> Float`、`count(&self) -> UInt64` | 5 秒ティック周期で 1 分、5 分、および 15 分ウィンドウにわたる Dropwizard 形式のイベント数/秒。`count()` は即座に更新され、レートアクセサは最初の 5 秒ティックが経過するまで `0.0` を返します。 |

```verum
mount core.metrics.ewma.{Ewma, TimeDecayingEwma, RateMeter};
mount core.time.duration.Duration;
mount core.time.instant.Instant;

fn sample_estimators(rtt_ms: Float) {
    let mut srtt = Ewma.new(0.125);  // RFC 6298 TCP SRTT
    srtt.update(rtt_ms);
    let _smoothed: Float = srtt.value();

    let mut latency_ema = TimeDecayingEwma.new(Duration.from_secs(30));
    latency_ema.update(rtt_ms, Instant.now());

    let mut meter = RateMeter.new();
    meter.mark(1_u64);
    let _total: UInt64 = meter.count();
    let _rate_1m: Float = meter.one_minute_rate();
}
```

## パフォーマンスとラベルカーディナリティ制御 {#performance-and-label-cardinality-control}

| 操作 | コスト特性 | 並行性の振る舞い |
| --- | --- | --- |
| `Counter.inc()` / `add(v)` | 単一の `AtomicF64` CAS ループ（`MemoryOrdering.Relaxed`） | ロックフリー。競合書き込み時にのみリトライ |
| `Gauge.set(v)` | 単一の `AtomicU64` ストア（`MemoryOrdering.Relaxed`） | ウェイトフリー |
| `Histogram.observe(v)` | バケット境界の線形走査 + バケットごとの `AtomicU64` + カウント／合計アトミック | ロックフリー。観測時にミューテックス不要 |
| `family.with(&labels)` | 系列に対する `O(entries)` 線形走査 | ファミリーの `Mutex` を取得 |
| `encode(&registry)` | ファミリー全体の総系列数に比例 | フォーマット前にファミリーリストおよび系列をスナップショット |

各 `MetricFamily` は格納される系列数の上限を `MAX_LABEL_CARDINALITY_PER_FAMILY`（`4096` 個の一意なラベルセット）に制限しています。上限に達すると既存の系列は引き続き有効なまま維持され、新しいラベルセットの解決ではそのハンドルにローカルなインクリメントを保持しスナップショットおよびエクスポートから除外される未連結の `Shared<Instrument>` が返されます。これにより、リクエストパス上でパニックを起こすことなく、ピア制御下のラベルによる無制限のメモリ増加を防ぎます。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.metrics.ewma` | **stable** | [core-tests/metrics/ewma](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/ewma) |
| `core.metrics.instrument` | **partial** | [core-tests/metrics/instrument](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/instrument) |
| `core.metrics.prometheus` | **partial** | [core-tests/metrics/prometheus](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/prometheus) |
| `core.metrics.histogram` | **partial** | [core-tests/metrics/histogram](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/histogram) |
| `core.metrics.value` | **partial** | [core-tests/metrics/value](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/value) |
| `core.metrics.label` | **partial** | [core-tests/metrics/label](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/label) |
| `core.metrics.exporter` | **partial** | [core-tests/metrics/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/exporter) |
| `core.metrics.registry` | **partial** | [core-tests/metrics/registry](https://github.com/verum-lang/verum/tree/main/core-tests/metrics/registry) |

## 関連項目 {#see-also}

- [`core.tracing`](./tracing.md) — 分散トレーススパン。集約メトリクスと相補的です。
- [`core.sync`](./sync.md) — アトミック高速パスを支える `AtomicU64`、`Mutex`、および `MemoryOrdering`。
- [`core.time`](./time.md) — エクスポータの `shutdown(timeout)` および `core.metrics.ewma` が使用する `Duration` および `Instant`。
