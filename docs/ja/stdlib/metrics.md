---
title: "core.metrics — Prometheus / OTel 互換インストルメンテーション"
description: "ロックフリーな Counter / UpDownCounter / Gauge / Histogram プリミティブ、カーディナリティ上限付きレジストリ、Prometheus テキスト形式（0.0.4）エンコーダ、差し替え可能なエクスポータプロトコル、Dropwizard 形式の EWMA メーター。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/metrics"
canonicalSha256: "4e6fbc4e795daab6"
slug: "/ja/docs/stdlib/metrics"
---

# `core.metrics` — メトリクスレジストリ {#core-metrics-metrics-registry}

レジストリはメトリクス名とラベル値ごとにカウンター、ゲージ、ヒストグラムをグループ化します。Prometheus エンコーダはその観測値をテキストバッファへ書き出します。スカラー型インストルメントはアトミック演算を使用します。ヒストグラムの観測では、該当するすべての累積バケット、合計値、および総観測回数が更新されます。

## モジュール構成 {#module-layout}

| サブモジュール | 用途 |
|----------------|------|
| `core.metrics` (mod) | 主要な公開 API のフラットな再エクスポート |
| `core.metrics.label` | `LabelSet`, `LabelValue` — ファミリーのラベル順に対応した順序付きリスト |
| `core.metrics.value` | `AtomicF64` — `AtomicU64` ビット表現による IEEE-754 倍精度浮動小数点数 |
| `core.metrics.instrument` | `Counter`, `UpDownCounter`, `Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`, `Histogram`, `HistogramSnapshot`, `DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`, `MetricFamily`, `MetricKind`, `MetricSample`, `MetricEntry`, `*Config`, `*Handle`, `MAX_LABEL_CARDINALITY_PER_FAMILY` |
| `core.metrics.exporter` | `MetricsExporter` プロトコル、`ExportResult` |
| `core.metrics.prometheus` | テキスト形式 0.0.4 エンコーダ（`encode`, `encode_into`） |
| `core.metrics.ewma` | `Ewma`, `TimeDecayingEwma`, `RateMeter`, `LOAD_AVG_1/5/15` — 平滑化レート推定器 |

## インストルメント分類 {#instrument-taxonomy}

| インストルメント | セマンティクス | Prometheus `# TYPE` | OTel インストルメント |
|------------------|----------------|---------------------|----------------------|
| `Counter` | 単調増加；`inc()`, `add(v)`（`v < 0.0` でパニック、`NaN`/無限大は無視）、`value()` | `counter` | `Counter` |
| `UpDownCounter` | 双方向；`add(v)`, `sub(v)`, `inc()`, `dec()`, `value()`（`NaN`/無限大は無視） | `gauge` | `UpDownCounter` |
| `Gauge` | 任意の `set(v)`, `add(v)`, `sub(v)`, `inc()`, `dec()`, `value()`（`NaN`/無限大は無視） | `gauge` | `ObservableGauge` |
| `Histogram` | 固定累積バケット境界 + 合計 + 回数；`observe(v)`, `snapshot()` | `histogram` | `Histogram` |

すべてのスカラー型インストルメントは `AtomicF64`（IEEE-754 倍精度浮動小数点数のビット列を保持する `AtomicU64` のラッパー）で実装されています。ヒストグラムのバケットカウントにはバケットごとの `AtomicU64` を、合計には `AtomicF64` を、総観測回数には `AtomicU64` を使用します。すべてのアトミック演算は `MemoryOrdering.Relaxed` を用います。スクレイプの性質上、わずかな読み取りずれは許容されます。

## 登録 {#registration}

各メトリクスファミリーの登録には設定レコード（`CounterConfig`、`UpDownCounterConfig`、`GaugeConfig`、`HistogramConfig`）を使用します。`labels` にはラベル名を順序どおり指定します。既存のメトリクス名を同じ `MetricKind` で再登録すると既存ファミリーを返し、異なる種別で再登録するとパニックします。同じ順序でラベル値を渡して `with` を呼び出すか、ラベルを持たないファミリーには `unlabeled()` を呼び出します。返される `Shared<Instrument>` は共有インストルメントへの参照を保持し、`get()` で値を記録します。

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
```

生成されるテキストは次のとおりです。

```text
# HELP http_requests_total Completed requests
# TYPE http_requests_total counter
http_requests_total{method="GET"} 3
```

同じファミリーとラベル値の組を再度解決すると、同じインストルメントが返されます。解決済みハンドルを保持しておくことで、観測ごとのファミリー内スキャンを避けられます。

`LabelSet` は `LabelSet.new()`、`LabelSet.from_slice(&[&Text])`、`LabelSet.from_list(List<LabelValue>)`、`push`、`values`、`len`、`is_empty`、`equals`、`clone` も提供します。

## ヒストグラムバケット {#histogram-buckets}

```text
HistogramBuckets.defaults() -> HistogramBuckets                   // 5 ms から 10 s までの 11 個の上限境界
HistogramBuckets.custom(bounds: &[Float]) -> HistogramBuckets     // 構築時にソート・重複除去
HistogramBuckets.linear(start: Float, width: Float, count: Int) -> HistogramBuckets
HistogramBuckets.exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets
HistogramBuckets.bounds(&self) -> &List<Float>
HistogramBuckets.len(&self) -> Int
HistogramBuckets.clone(&self) -> HistogramBuckets
```

デフォルトセット（`DEFAULT_BUCKETS`）は Prometheus `client_golang` のデフォルトと同一です：`[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]`。各有限バケットにはその上限値以下のすべての観測が含まれます。`+Inf` バケットには総観測回数が格納されます。

| バケットレシピ | 用途 |
|----------------|------|
| `defaults()` | HTTP/RPC レイテンシなど数ミリ秒〜数秒の範囲の現象 |
| `exponential(start, factor, count)` | 広いダイナミックレンジ（キュー長、ファイルサイズ） |
| `linear(start, width, count)` | 狭い均一レンジ（エラー率バケット 0–100%） |
| `custom(&bounds)` | SLO バケット整合（P95/P99 ダッシュボード用の 0.2 / 0.5 / 1.0 / …） |

## `Registry` + `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` は `List<Shared<MetricFamily>>` を返します。各ファミリーについて `family.get().snapshot_entries()` が時系列を読み取り、所有された `List<MetricEntry>` を返します。各エントリは順序付きラベル値とその読み取り時点で取得した観測値を保持するため、以降の記録によって値が変化することはありません。ヒストグラムの各カウンタは個別に読み取られるため、並行する観測とスクレイプが重なる場合があります。

## Prometheus テキスト形式 {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` は完全なテキストを返します。`encode_into` は指定されたバッファに追記します。エンコーダは登録されたメトリクス名をそのまま使用し、ヘルプ文字列中のバックスラッシュと改行、およびラベル値中の引用符をエスケープします。UTF-8 文字はそのまま保持されます。

ヒストグラムでは各上限値の累積 `_bucket` 行、`+Inf` バケット、`_sum`、および `_count` が出力されます。双方向カウンター（`UpDownCounter`）は Prometheus の `gauge` 型として出力されます。

## エクスポータプロトコル {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

`core.metrics.prometheus` モジュールはテキストエンコードを提供します。サーバーアプリケーションはこのテキストを HTTP レスポンスボディに設定できます。他のエクスポータは自身のトランスポート向けにこのプロトコルを実装できます。

## `core.metrics.ewma` — 平滑化レート推定器 {#core-metrics-ewma-smoothed-rate-estimators}

完全なヒストグラムを持たずに定数メモリで「直近重視」の量を推定するための 3 層プリミティブです。Unix のロードアベレージ、TCP SRTT 推定器（RFC 6298 α = 0.125）、ロードバランサの応答時間追跡、ストレージのライトアンプリフィケーション監視などに用いられます。

### 固定 α の `Ewma` {#fixed-α-ewma}

$$S_t = \alpha \cdot x_t + (1 - \alpha) \cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // TCP SRTT per RFC 6298
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

`Ewma.new(alpha)` は `alpha <= 0.0` を `0.001` に、`alpha > 1.0` を `1.0` にクランプします。プリセットは `LOAD_AVG_1`（`0.9200`）、`LOAD_AVG_5`（`0.9835`）、`LOAD_AVG_15`（`0.9945`）を用いた Unix `uptime` のロードアベレージに対応しています：`Ewma.one_minute()`、`Ewma.five_minute()`、`Ewma.fifteen_minute()`。初回の `update` は混合せず初期値として設定され、`is_seeded()` と `reset()` でシード状態の確認とリセットができます。

### `TimeDecayingEwma`（Dropwizard 形式） {#timedecayingewma-dropwizard-style}

不均一な間隔で到着する観測値に対して、`update(x, now)` に渡される `Instant` タイムスタンプ間の実経過時間に基づいて減衰係数を計算します。

$$\text{decay} = e^{-\Delta t / \tau}, \quad S_t = S_{t-1} \cdot \text{decay} + x_t \cdot (1 - \text{decay})$$

`TimeDecayingEwma.new(tau: Duration)` または `TimeDecayingEwma.one_minute()` で構築します。このモジュールは外部の数学インリンシックに依存せず、範囲縮小と 5 次テイラー多項式を用いて `exp(-x)` を内部計算します（$x \in [0, 20]$ で精度 ~1e-6）。

### `RateMeter` — Dropwizard 1/5/15 分レート {#ratemeter-dropwizard-1-5-15-minute-rate}

```verum
mount core.metrics.ewma.{RateMeter};

let mut meter = RateMeter.new();
meter.mark(1_u64);
let one_min: Float = meter.one_minute_rate();
let five_min: Float = meter.five_minute_rate();
let fifteen_min: Float = meter.fifteen_minute_rate();
let total: UInt64 = meter.count();
```

`RateMeter` はデフォルト 5 秒のティック周期で 1 分・5 分・15 分ウィンドウの 1 秒あたりイベント数を追跡します。`mark(n)` は直ちに `count()` を更新し、ティック周期が経過するとウィンドウのティックを実行します。最初のティックが完了するまで、3 つのレートアクセサは `0.0` を返します。

## パフォーマンスに関する注意 {#performance-notes}

| 操作 | コスト特性 | 並行動作 |
|------|------------|----------|
| `Counter.inc()` / `add(v)` | 単一の `AtomicF64` CAS ループ（`MemoryOrdering.Relaxed`） | ロックフリー；競合更新時のみリトライ |
| `Gauge.set(v)` | 単一の `AtomicU64` ストア（`MemoryOrdering.Relaxed`） | ウェイトフリー |
| `Histogram.observe(v)` | バケット境界の線形スキャン + 該当バケットごとの `AtomicU64` 加算 + 回数と合計のアトミック更新 | ロックフリー；観測パスにミューテックスなし |
| `family.with(&labels)` | 系列に対する `O(entries)` 線形スキャン | ファミリーの `Mutex` を取得 |
| `encode(&registry)` | `(family × label-set)` の総エントリ数に比例 | フォーマット前にファミリー一覧と系列エントリをスナップショット |

ラベル検索における意図的な線形スキャンは、一般的な低カーディナリティのメトリクスファミリー（数十組程度のラベルセット）においてハッシュ処理のオーバーヘッドを回避します。ホットパスではイベントごとに `with` を呼ばずに解決済みの `Shared<Instrument>` ハンドルをキャッシュし、ラベルのカーディナリティを上限内に保ってください。

## ラベルカーディナリティ制御 {#label-cardinality-control}

各ファミリーは `MAX_LABEL_CARDINALITY_PER_FAMILY`（4096 組の異なるラベルセット）を上限としています。テーブルが満杯になっても既存の系列は利用可能です。新しいラベルセットを解決するとファミリーに紐づかないインストルメントが返され、その値はハンドル内ローカルに留まりエクスポートには含まれません。系列を確実に可視化する必要がある場合は、値域が有界なラベルを選択してください。

## 関連項目 {#see-also}

- [`stdlib/tracing`](/ja/docs/stdlib/tracing) — 分散トレーススパン。メトリクスと相補的（イベント単位 vs 集約単位）。
- [`stdlib/sync`](/ja/docs/stdlib/sync) — アトミック高速パスで使用される `AtomicU64` と `MemoryOrdering`。
- [`stdlib/time`](/ja/docs/stdlib/time) — エクスポータの `shutdown(timeout)` および `core.metrics.ewma` で使用される `Duration` と `Instant`。
