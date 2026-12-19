---
title: "core.metrics — Prometheus / OTel 互換インストルメンテーション"
description: "ロックフリーの Counter / UpDownCounter / Gauge / Histogram プリミティブ、カーディナリティ上限制限付きレジストリ、Prometheus テキスト形式（0.0.4）エンコーダ、プラガブルなエクスポータプロトコル、および Dropwizard スタイルの EWMA メーターです。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/metrics"
canonicalSha256: "cda8a971219cc5e4"
slug: "/ja/docs/stdlib/metrics"
---

# `core.metrics` — メトリクスレジストリ {#core-metrics-metrics-registry}

レジストリはメトリクス名とラベル値ごとにカウンター、ゲージ、ヒストグラムをグループ化します。Prometheus エンコーダはそれらの観測値をテキストバッファへ書き出します。スカラーインストルメントはアトミック操作を使用します。ヒストグラムの観測は、該当する各バケット、合計値（sum）、および総観測回数（count）を更新します。

## モジュール構成 {#module-layout}

| サブモジュール | 目的 |
|----------------|------|
| `core.metrics` (mod) | 公開 API のフラットな再エクスポート |
| `core.metrics.label` | `LabelSet`、`LabelValue` — ファミリーのラベルをキーとする順序付きリスト |
| `core.metrics.value` | `AtomicF64` — `AtomicU64` のビットパターンを介した IEEE-754 倍精度浮動小数点数 |
| `core.metrics.instrument` | `Counter`、`UpDownCounter`、`Gauge` |
| `core.metrics.histogram` | `HistogramBuckets`、`Histogram`、`DEFAULT_BUCKETS` |
| `core.metrics.registry` | `Registry`、`MetricFamily`、`MetricKind`、`*Config` 型群 |
| `core.metrics.exporter` | `MetricsExporter` プロトコル、`ExportResult` |
| `core.metrics.prometheus` | テキスト形式 0.0.4 エンコーダ（`encode`、`encode_into`） |
| `core.metrics.ewma` | `Ewma`、`TimeDecayingEwma`、`RateMeter` — 平滑化レート推定器 |

## インストルメント分類 {#instrument-taxonomy}

| インストルメント | セマンティクス | Prometheus `# TYPE` | OTel インストルメント |
|------------------|----------------|---------------------|-----------------------|
| `Counter` | 単調増加、`v < 0` での `add(v)` はパニック | `counter` | `Counter` |
| `UpDownCounter` | 双方向増減、`add(±v)` | `gauge` | `UpDownCounter` |
| `Gauge` | 任意の `set(v)` + `add(v)` | `gauge` | `ObservableGauge` |
| `Histogram` | 固定バケット境界 + 合計 + 回数 | `histogram` | `Histogram` |

すべてのスカラーインストルメントは `AtomicF64`（ビットパターンが IEEE-754 倍精度浮動小数点数を表す `UInt64`）によって裏付けられています。ヒストグラムのバケットカウントにはバケットごとの `AtomicU64` を使用し、合計値は `AtomicF64`、総観測回数は `AtomicU64` です。すべてのアトミック操作は `MemoryOrdering.Relaxed` を使用します — スクレイプのセマンティクス上、わずかな読み取りスキューは許容されます。

## 登録 {#registration}

各メトリクスファミリーを登録するには設定レコードを使用します。`labels` にはラベル名を順番に指定します。同じ順序で値を渡して `with` を呼び出すか、ラベルを持たないファミリーには `unlabeled()` を呼び出します。ハンドルは共有インストルメントへの参照を所有します。値を記録するには `get()` を呼び出します。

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

同じファミリーとラベル値で再度解決すると、同じインストルメントが返されます。解決済みのハンドルを保持しておくことで、観測のたびにファミリー内のエントリを走査するのを避けられます。

## ヒストグラムバケット {#histogram-buckets}

```verum
implement HistogramBuckets {
    public fn defaults() -> HistogramBuckets;                       // 5 ms から 10 s までの 11 個の上限境界
    public fn custom(bounds: &[Float]) -> HistogramBuckets;         // 構築時にソートおよび重複排除
    public fn linear(start: Float, width: Float, count: Int) -> HistogramBuckets;
    public fn exponential(start: Float, factor: Float, count: Int) -> HistogramBuckets;
}
```

デフォルトセット（`DEFAULT_BUCKETS`）は Prometheus `client_golang` のデフォルトと同じ `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0]` です。各有限バケットにはその上限以下のすべての観測値が含まれます。`+Inf` バケットには総観測回数が格納されます。

| バケット生成方法 | 使用場面 |
|------------------|----------|
| `defaults()` | HTTP/RPC レイテンシ、その他「数ミリ秒〜数秒」程度の現象全般 |
| `exponential(start, factor, count)` | 広いダイナミックレンジ（キュー深度、ファイルサイズ） |
| `linear(start, width, count)` | 狭い均一レンジ（エラー率バケット 0〜100%） |
| `custom(&bounds)` | SLO バケットの整合（P95/P99 ダッシュボード用の 0.2 / 0.5 / 1.0 / …） |

## `Registry` と `MetricKind` {#registry-metrickind}

```verum
public type MetricKind is KCounter | KUpDownCounter | KGauge | KHistogram;

public type MetricSample is Scalar(Float) | Distribution(HistogramSnapshot);
public type MetricEntry is { public labels: LabelSet, public sample: MetricSample };
```

`Registry.snapshot()` は `List<Shared<MetricFamily>>` を返します。各ファミリーに対して `family.get().snapshot_entries()` は時系列を読み取り、所有権のある `List<MetricEntry>` を返します。各エントリは順序付きラベル値と、その読み取り時点で取得された観測値を保持します。その後に記録を行っても、そのエントリの値は変化しません。各ヒストグラムカウンターは個別に読み取られるため、並行する観測がスクレイプと重なることがあります。

## Prometheus テキスト形式 {#prometheus-text-format}

```verum
mount core.metrics.{Registry, encode, encode_into};

fn append_scrape(registry: &Registry, body: &mut Text) {
    encode_into(registry, body);
}
```

`encode` は完全なテキストを返します。`encode_into` は指定されたバッファに追記します。エンコーダは登録された各名前をそのまま出力します。ヘルプテキスト内のバックスラッシュと改行、さらにラベル値内の引用符をエスケープします。UTF-8 文字はそのまま保持されます。

ヒストグラムは各上限境界の累積行、`+Inf` バケット、合計値（sum）、および観測回数（count）を出力します。双方向カウンターは Prometheus の `gauge` 型を使用します。

## エクスポータプロトコル {#exporter-protocol}

```verum
public type ExportResult is Success | Failure(Text);

public type MetricsExporter is protocol {
    fn export(&self, registry: &Registry) -> ExportResult;
    fn shutdown(&self, timeout: Duration) -> ExportResult;
};
```

`core.metrics.prometheus` モジュールはテキストエンコーディングを提供します。サーバーアプリケーションはそのテキストを HTTP レスポンスに載せることができます。他のエクスポータは、それぞれのトランスポート向けにこのプロトコルを実装できます。

## `core.metrics.ewma` — 平滑化レート推定器 {#core-metrics-ewma-smoothed-rate-estimators}

完全なヒストグラムではなく定数メモリで「直近重視」の量を扱うための 3 つの階層化プリミティブです。Unix のロードアベレージ、TCP SRTT 推定器（RFC 6298 α = 0.125）、ロードバランサの応答時間追跡、ストレージの書き込み増幅モニタなどで使用されます。

### 固定 α の `Ewma` {#fixed-α-ewma}

$$S_t = \\alpha \\cdot x_t + (1 - \\alpha) \\cdot S_{t-1}$$

```verum
mount core.metrics.ewma.{Ewma};

let mut srtt = Ewma.new(0.125);  // RFC 6298 に準拠した TCP SRTT
srtt.update(rtt_ms);
let smoothed = srtt.value();
```

プリセットは Unix `uptime` のロードアベレージに準拠しています：`Ewma.one_minute()`、`Ewma.five_minute()`、`Ewma.fifteen_minute()`。初回の `update` は混合せずにシード値を設定します。`is_seeded()` と `reset()` によりシード前の状態を確認・初期化できます。

### `TimeDecayingEwma`（Dropwizard スタイル） {#timedecayingewma-dropwizard-style}

不均一な間隔で到着する観測値向けで、減衰係数が実際の経過時間を考慮します。

$$\\text{decay} = e^{-\\Delta t / \\tau}, \\quad S_t = S_{t-1} \\cdot \\text{decay} + x_t \\cdot (1 - \\text{decay})$$

このモジュールは独自の `exp(-x)` 近似（x ∈ [0, 20] において精度 ~1e-6）を内蔵しており、算術組み込み関数への依存がありません。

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

3 つの時間窓における毎秒イベント数 — Prometheus / Grafana / Datadog のあらゆるダッシュボードでそのまま描画できるおなじみの形式です。

## パフォーマンスに関する注意 {#performance-notes}

| 操作 | コスト（無競合時） | 競合時 |
|------|--------------------|--------|
| `Counter.inc()` | ~5 ns（単一のアトミック加算） | ~40 ns |
| `Gauge.set(v)` | ~5 ns | ~40 ns |
| `Histogram.observe(v)` | ~60 ns（デフォルト 11 バケット、線形バケット走査 + アトミック 2 回） | ~150 ns |
| `family.with(&labels)` | O(entries) 線形走査 | 同左 |
| `prometheus.encode(&registry)` | (ファミリー × ラベルセット) ペア総数に比例 | 該当なし（スナップショット済み） |

ラベル検索に意図的に線形走査を採用しているのは、一般的な 50 エントリ以下のファミリーではハッシュ検索より約 3 倍高速であるためです。それを超えるとコストが逆転するため、呼び出し元はラベル設計を見直すべきです。高カーディナリティはほぼ常にレジストリのバグではなく設計上のバグです。

## ラベルカーディナリティ制御 {#label-cardinality-control}

1 つのファミリーは最大 4096 個の異なるラベルセットを保持します。テーブルが満杯になった後も、既存の系列は引き続き利用できます。新しいセットを解決しようとすると、値がハンドルにローカルで保持されエクスポートから除外されるインストルメントが返されます。系列を常に出力対象として維持する必要がある場合は、値域が有界なラベルを選択してください。

## 関連項目 {#see-also}

- [`stdlib/tracing`](/ja/docs/stdlib/tracing) — 分散トレーススパン。メトリクスと相補的です（イベント単位 vs 集計単位）。
- [`stdlib/sync`](/ja/docs/stdlib/sync) — アトミック高速パスで使用される `AtomicU64` / `AtomicF64`。
- [`stdlib/time`](/ja/docs/stdlib/time) — エクスポータの `shutdown(timeout)` や `RateMeter` で使用される `Duration`。
