---
sidebar_position: 44
title: "core.tracing — 分散トレーシング（OpenTelemetry 互換）"
description: "OpenTelemetry 互換の識別子、スパンコンテキスト、ライブスパン、サンプラー、プロセッサ、エクスポーター（noop、stdout、in-memory、file）、W3C Trace Context 伝播、および TracingTracer コンテキストプロバイダ。"
status: partial
status_detail: "core-tests/tracing の全 12 サブモジュールでインタプリタ適合性スイートがパスしています（id、attribute、context、resource、span、sampler、exporter、processor、および pipeline は stable、propagation、provider、および tracer は partial）。カスタムプロトコルオブジェクトステージ、バッチワーカー実行時パス、および完全なネイティブ AOT パリティは引き続き部分的です。"
locale: "ja"
canonicalId: "stdlib/tracing"
canonicalSha256: "26ed967f85182120"
slug: "/ja/docs/stdlib/tracing"
---

# `core.tracing` — 分散トレーシング {#core-tracing-distributed-tracing}

**レイヤー:** Ring 3 (`runtime`) · **マウント:** `mount core.tracing.*;` またはサブモジュール単位で `mount core.tracing.<submodule>.*;`

`core.tracing` は Verum の OpenTelemetry 互換トレーシング基盤を提供します。128 ビット／64 ビット識別子、W3C Trace Context 伝播、ライブ `Span` ハンドル、ヘッドベースサンプラー、同期／バッチプロセッサ、組み込みエクスポーター（`NoopExporter`、`StdoutExporter`、`InMemoryExporter`、`FileExporter`）、および `core.context.standard.Tracer` 向けの本番プロバイダ `TracingTracer` を含みます。

このモジュールは、**API**（計装コードが触れる型：`Span`、`SpanContext`、`AttributeSet`、`AttributeValue`、`SpanKind`、`SpanStatus`）と **SDK**（`TracerProvider` を通じて構成されるサンプラー → プロセッサ → エクスポーターの構成可能パイプライン）を分離しています。パイプラインの各ステージは閉じたハンドル列挙型（`SamplerHandle`、`ProcessorHandle`、`ExporterHandle`、`IdGeneratorHandle`、および `TracerHandle`）を通じて静的にディスパッチされます。最初の 4 つはユーザーのプロトコル実装向けの `*Custom` エスケープバリアントを備え（[制限事項](#current-limitations)を参照）、`TracerHandle` は `ThSdk(Shared<SdkTracer>)` と `ThNoop(NoopTracer)` の間でディスパッチします。

## トレーシングコンポーネントの選択 {#choosing-a-tracing-component}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| 計装コード内でスパンを作成し、属性／イベント／リンクの付与やステータス記録を行う | `Span`, `SpanContext`, `AttributeSet`, `SpanKind`, `SpanStatus` | `core.tracing.{span, context, attribute, data}` |
| ヘッドベースのサンプリング率や親スパンに基づく継承を制御する | `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `SamplerHandle` | `core.tracing.sampler` |
| 完了したスパンを同期、バッチ、または複数のシンクへ転送する | `SimpleProcessor`, `BatchProcessor`, `CompositeProcessor`, `ProcessorHandle` | `core.tracing.processor` |
| スパンを標準出力、インメモリのテスト用キャプチャ、ファイルへ出力するか破棄する | `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter`, `ExporterHandle` | `core.tracing.exporter` |
| W3C `traceparent`/`tracestate` ヘッダを伝播する、または `core.context.standard.Tracer` と橋渡しする | `W3CTraceContext`, `inject_traceparent`, `extract_traceparent`, `TracingTracer` | `core.tracing.{propagation, provider}` |
| リクエスト単位のトレースではなく、集約されたカウンタ、ゲージ、およびレイテンシヒストグラムを収集する | [`core.metrics`](./metrics) | 兄弟テレメトリモジュール |

## 仕様との整合性 {#spec-alignment}

| 仕様 | スコープ |
| --- | --- |
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API、`SpanKind`、ステータス束、属性、イベント、リンク |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | サンプラー、プロセッサ、エクスポーター、および `TracerProvider` パイプライン |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP ヘッダコーデック |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | プロセス全体の属性（`service.name`、`service.version`、`schema_url`） |

## モジュール構成 {#module-layout}

| サブモジュール | 公開サーフェス |
| --- | --- |
| `core.tracing.id` | `TraceId`, `SpanId`, `generate_trace_id`, `generate_span_id`, `IdGenerator` プロトコル, `DefaultIdGenerator`, `IdGeneratorHandle`, `default_id_generator`, `custom_id_generator` |
| `core.tracing.context` | `SpanContext`, `TraceFlags`, `TraceState`, `TRACESTATE_MAX_MEMBERS`, `TRACESTATE_MAX_KEY_LEN`, `TRACESTATE_MAX_VALUE_LEN` |
| `core.tracing.attribute` | `AttributeValue`, `AttributeKind`, `AttributeSet`, `ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — プロセス全体のテレメトリ属性 |
| `core.tracing.data` | 不変データ層およびコア実装：`SpanKind`, `SpanStatus`, `SpanStatusCode`, `SpanEvent`, `SpanLink`, `SpanData`, `TraceExportResult`, `ExportError`, `ExportErrorKind`, `clone_event_list`, `clone_link_list` |
| `core.tracing.sampler` | `Sampler` プロトコル, `SamplingDecision`, `SamplingResult`, `SamplerHandle`, `AlwaysOn`, `AlwaysOff`, `TraceIdRatio`, `ParentBased`, `always_on`, `always_off`, `trace_id_ratio`, `parent_based`, `custom_sampler` |
| `core.tracing.exporter` | `SpanExporter` プロトコル, `ExporterHandle`, `NoopExporter`, `StdoutExporter`, `InMemoryExporter`, `FileExporter` |
| `core.tracing.processor` | `SpanProcessor` プロトコル, `ProcessorHandle`, `SimpleProcessor`, `BatchProcessor`, `BatchConfig`, `CompositeProcessor` |
| `core.tracing.span` | `Span`（ライブハンドル）, `SpanInner`, `SPAN_EVENT_LIMIT`, `SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` プロトコル, `TracerHandle`, `SdkTracer`, `NoopTracer`, `TracerProvider`, `TracerProviderBuilder`, `get_tracer`, `set_global_tracer_provider`, `global_tracer_provider` |
| `core.tracing.provider` | `TracingTracer` — `core.context.standard.Tracer` をグローバル `TracerProvider` へ接続する本番プロバイダ |
| `core.tracing.propagation` | `TextMapPropagator` プロトコル, `W3CTraceContext`, `inject_traceparent`, `extract_traceparent` |

アンブレラ名前空間 `core.tracing.*` は、`FileExporter` や `TracingTracer` を含むこの主要サーフェスを再エクスポートします。

## クイックスタート {#quick-start}

ローカルの `TracerProvider` を構築し、属性付きのサンプリング済み `Span` を開始して、W3C `traceparent` ヘッダの往復伝播を行い、ステータスを設定したうえでパイプラインをクリーンにシャットダウンします：

```verum
mount core.collections.List;
mount core.time.duration.Duration;
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.SpanContext;
mount core.tracing.data.{SpanKind, SpanLink, SpanStatus};
mount core.tracing.exporter.ExporterHandle;
mount core.tracing.processor.ProcessorHandle;
mount core.tracing.propagation.{extract_traceparent, inject_traceparent};
mount core.tracing.resource.Resource;
mount core.tracing.sampler.always_on;
mount core.tracing.tracer.TracerProvider;

fn main() {
    let provider = TracerProvider.builder()
        .with_resource(Resource.service(&"billing".to_text(), &"1.0".to_text()))
        .with_sampler(always_on())
        .with_processor(ProcessorHandle.simple(ExporterHandle.noop()))
        .build();

    let tracer = provider.tracer(&"billing.api".to_text(), &"1.0".to_text());
    let mut attrs = AttributeSet.new();
    let _ = attrs.set("http.method", AttributeValue.Text("POST"));
    let links: List<SpanLink> = List.new();

    let span = tracer.start_span(
        &"charge_card".to_text(),
        SpanKind.KindServer,
        attrs,
        links,
        &SpanContext.invalid(),
    );
    assert(span.is_recording());

    // W3C traceparent propagation round-trip
    let header = inject_traceparent(&span.context());
    let extracted = extract_traceparent(&header);
    assert(extracted.is_valid());
    assert_eq(extracted.trace_id(), span.context().trace_id());

    span.set_status(SpanStatus.ok());
    span.end();
    assert(!span.is_recording());
    assert(provider.shutdown(Duration.from_secs(1)).is_success());
}
```

## パイプライン {#pipeline}

```mermaid
flowchart LR
    I[計装] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|export batch| E[ExporterHandle]
    E --> Back[(バックエンド)]
```

`TracerProvider` は 1 つのサンプラー、任意のプロセッサ（複数登録時は `CompositeProcessor` 経由でファンアウト）、1 つの ID ジェネレータ、および 1 つの共有 `Resource` を所有します。`Span.end()` でスパンを終了すると `SpanData` に凍結され、接続されたプロセッサへ渡されます。`end()` を呼ばずにスパンをドロップすると、設計上そのスパンは破棄されます。

## セットアップ {#setup}

```verum
mount core.tracing.tracer.{
    TracerProvider, set_global_tracer_provider, global_tracer_provider, get_tracer,
};
mount core.tracing.resource.Resource;
mount core.tracing.sampler.{always_on, parent_based};
mount core.tracing.processor.ProcessorHandle;
mount core.tracing.exporter.ExporterHandle;
mount core.time.duration.Duration;

let service_name = "weft-edge".to_text();
let scope_name = "edge.handler".to_text();
let version = "1.0".to_text();

set_global_tracer_provider(
    TracerProvider.builder()
        .with_resource(Resource.service(&service_name, &version))
        .with_sampler(parent_based(always_on()))
        .with_processor(ProcessorHandle.simple(ExporterHandle.stdout()))
        .build()
);

let tracer = get_tracer(&scope_name, &version);
// ...
let _ = global_tracer_provider().shutdown(Duration.from_secs(5));
```

プロバイダは起動時に一度インストールし、トレーサーはコンポーネントごとに一度解決します：

- 別のプロバイダで置き換えても、以前のプロバイダと既に配布されたトレーサーは引き続き利用可能です。バッファリングされたスパンを保持している場合は、先に以前のプロバイダ上で `shutdown(timeout)` を呼び出してください。

### エクスポータの選び方 {#choosing-an-exporter}

| エクスポータ | ハンドルコンストラクタ | 適した用途 |
|---|---|---|
| `NoopExporter` | `ExporterHandle.noop()` | 最小限のオーバーヘッドが求められる本番ベンチマークやテレメトリ無効化時 |
| `StdoutExporter` | `ExporterHandle.stdout()` | ローカル CLI 開発およびコンテナのログ収集 |
| `InMemoryExporter` | `ExporterHandle.in_memory(exporter)` | エクスポートされた `SpanData` の厳密なアサーションを行う単体・結合テスト |
| `FileExporter` | `ExporterHandle.file(path)` | ローカルの JSONL／ログファイルへのオフラインのトレース記録 |
- プロバイダがインストールされる前は、`global_tracer_provider()` は新しいノーオペレーションプロバイダを返します。プロセッサがゼロ個のプロバイダは、有効な親コンテキストを伝播し続ける `NoopTracer` ハンドルを作成します。
- `ProcessorHandle.batch(...)` および `ProcessorHandle.batch_with(...)` は `spawn_detached` でバックグラウンドワーカーを起動するため、アクティブな非同期ランタイムを必要とします。`ProcessorHandle.simple(...)` は同期的です。

## 識別子 (`core.tracing.id`) {#identifiers-core-tracing-id}

| 型 | バイト数 | 16 進桁数 | 無効センチネル |
| --- | ---: | ---: | --- |
| `TraceId` | 16 | 32 | 全ゼロ |
| `SpanId` | 8 | 16 | 全ゼロ |

どちらの型も固定長バイト配列（`[UInt8; 16]` および `[UInt8; 8]`）をラップし、`from_bytes` または `invalid()` で構築し、`as_bytes()` と `is_invalid()` で検査し、`to_hex()`（小文字）と `from_hex(&[Byte]) -> Maybe<Self>`（大文字・小文字を区別しない 16 進、長さ誤りまたは非 16 進バイトで `Maybe.None`）で変換し、`PartialEq`、`Eq`、`Hash`、`Display`（正規小文字 16 進）、および `Debug` を実装します。

### ID 生成 {#id-generation}

`generate_trace_id()` と `generate_span_id()` はプラットフォーム CSPRNG 組み込み関数（`@intrinsic("random_u64")` — RFC 9562 UUID と同じエントロピー源）から 64 ビットワードを取得し、非ゼロ出力および `TraceIdRatio` で使用される下位 63 ビット全体にわたる一様分布を保証します。ただし、トレース ID やスパン ID をセキュリティトークンとして扱わないでください。

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` は `default_id_generator()`（プラットフォーム CSPRNG `generate_trace_id()` / `generate_span_id()` に委譲する `DefaultIdGenerator`）または `custom_id_generator(Shared<dyn IdGenerator>)`（下記のカスタムステージ制限の対象）のいずれかを選択します。

## `SpanContext`、`TraceFlags`、および `TraceState` (`core.tracing.context`) {#spancontext-traceflags-and-tracestate-core-tracing-context}

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

- `SpanContext.invalid()` は全ゼロの「親なし」センチネルであり、`is_valid()` は `trace_id` と `span_id` の両方が非ゼロのときに限り `true` です。
- アクセサ（`trace_id()`、`span_id()`、`flags()`、`trace_state()`、`is_remote()`、`is_sampled()`）は所有権付きのコピーを返します。
- `TraceFlags` は W3C フラグバイトをラップします（`new`、`default`、`sampled`、`is_sampled`、`with_sampled(Bool)`、`to_byte()`）。
- `TraceState` はイミュータブル風の W3C §3.3 ベンダーリストです（`empty`、`len`、`is_empty`、`get(&key) -> Maybe<Text>`、`with(key, value) -> TraceState`、`entries()`、`clone()`）。`with` は W3C 規則に従って新規／更新キーを先頭に挿入し、空のキーや `TRACESTATE_MAX_KEY_LEN`（256）、`TRACESTATE_MAX_VALUE_LEN`（256）、または `TRACESTATE_MAX_MEMBERS`（32）を超えるエントリを拒否します。

## 属性と `Resource` (`core.tracing.attribute`, `core.tracing.resource`) {#attributes-and-resource-core-tracing-attribute-core-tracing-resource}

`AttributeValue` は OpenTelemetry の 8 つの値バリアント（`Text(Text)`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`TextArray(List<Text>)`、`BoolArray(List<Bool>)`、`IntArray(List<Int>)`、`FloatArray(List<Float>)`）を網羅しており、`.kind() -> AttributeKind`（`KText` .. `KFloatArray`）と値ベースの `Eq` を持ちます。

`AttributeSet`（`new`、`with_capacity`、`len`、`is_empty`、`get(&key) -> Maybe<AttributeValue>`、`set(key, value) -> Bool`、`entries()`、`clone()`）は挿入順を保持し、`PartialEq` および `Eq` を実装します（順序に依存します）。`set` は既存のキーをその場で置換し、`ATTRIBUTE_COUNT_LIMIT`（`128`）エントリに達すると新規挿入を黙ってドロップして `false` を返すため、計装がトレース対象リクエストを失敗させることはありません。

`Resource` はすべてのスパンにプロセス全体の共有属性を付与します：

```verum
mount core.tracing.resource.Resource;
mount core.tracing.attribute.AttributeValue;

let res = Resource.service(&"checkout".to_text(), &"2.3".to_text())
    .with_attribute("deployment.environment", AttributeValue.Text("prod"))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0");
```

コンストラクタとメソッド：`Resource.empty()`、`Resource.service(&name, &version)`、`Resource.from_attributes(set)`、`.with_attribute(key, value)`、`.with_schema_url(url)`、`.merge(&other)`（キー競合および非空の `schema_url` では `other` が優先）、`.attributes()`、`.schema_url()`、`.attributes_count()`、`.clone()`、および `Eq`。

## スパン (`core.tracing.span`, `core.tracing.data`) {#spans-core-tracing-span-core-tracing-data}

### `SpanKind` と `SpanStatus` {#spankind-and-spanstatus}

- `SpanKind`：`KindInternal`、`KindClient`、`KindServer`、`KindProducer`、`KindConsumer`。
- `SpanStatusCode`：`Unset`、`Ok`、`Error`。
- `SpanStatus`：`SpanStatus.unset()`、`SpanStatus.ok()`、`SpanStatus.error(description)`、`.code()`、`.description()`。

`Span.set_status` は OpenTelemetry の状態遷移束を強制します：

| 現在のステータス | `Ok` 要求時 | `Error` 要求時 |
| --- | --- | --- |
| `Unset` | 適用 | 適用 |
| `Ok` | 無視 | 適用 |
| `Error` | 無視 | 無視（終端状態） |

### スパンの開始、変更、および終了 {#starting-mutating-and-ending-a-span}

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.SpanContext;

let parent = SpanContext.invalid();
let mut attrs = AttributeSet.new();
let _ = attrs.set("http.method", AttributeValue.Text("GET"));
let links: List<SpanLink> = List.new();

let span = tracer.start_span(
    &"handle_request".to_text(),
    SpanKind.KindServer,
    attrs,
    links,
    &parent,
);

span.set_attribute("http.status_code", AttributeValue.Int(200));
span.add_event_now("request.validated");
span.add_link(SpanLink.new(parent, AttributeSet.new()));
span.update_name("handle_request GET /orders");
span.record_exception(&"TimeoutError".to_text(), &"upstream timed out".to_text());
span.set_status(SpanStatus.ok());
span.end();
```

主要なライフサイクル保証：

- サンプリング対象外（`SamplingDecision.Drop`）のスパンは、送信 `traceparent` ヘッダがトレースの連続性を保持できるよう、有効な `SpanContext` を持つ非記録の `Span` を返します。
- `Span.clone()` は同じ記録状態および完了状態を共有し、`Span` は `Display` および `Debug` を実装します。`context()` と `is_recording()` はロックフリーです。
- 上限は黙って強制されます：`ATTRIBUTE_COUNT_LIMIT`（128）、`SPAN_EVENT_LIMIT`（128）、`SPAN_LINK_LIMIT`（128）。
- `end()` と `end_at(instant)` は冪等です。最初の呼び出しがロック下でスパンを封印し、ロックを解放してから不変の `SpanData` をプロセッサへ渡します。それ以降の変更および `end()` 呼び出しはノーオペレーションになります。
- `SpanData` は `name()`、`context()`、`parent_span_id()`、`kind()`、`start_time()`、`start_system_time()`、`end_time()`、`duration()`、`end_system_time()`、`attributes()`、`events()`、`links()`、`status()`、`resource()`、`instrumentation_scope()`、および `instrumentation_version()` について所有権付きのアクセサを公開します。

## サンプラー (`core.tracing.sampler`) {#samplers-core-tracing-sampler}

`SamplingDecision` には 3 つのバリアントがあります：`Drop`（記録せず、エクスポートもせず、コンテキストは伝播）、`RecordOnly`（ローカルで記録するがエクスポートしない）、および `RecordAndSample`（記録・エクスポートし、sampled フラグを立てる）。

| ファクトリ (`SamplerHandle`) | 決定規則 |
| --- | --- |
| `always_on()` | 無条件に `RecordAndSample` |
| `always_off()` | 無条件に `Drop` |
| `trace_id_ratio(r: Float)` | `TraceId` の下位 63 ビットに基づく決定的判定：`key < r * 2^63` のときに限りサンプリング（`r >= 1.0` はオーバーフローなしで全件サンプリング） |
| `parent_based(root)` | ルートスパンは `root` を参照し、子スパンは親の sampled フラグに従う（`TracerProvider` のデフォルトサンプラーは `parent_based(always_on())`） |
| `custom_sampler(Shared<dyn Sampler>)` | ユーザーによる `Sampler` 実装（[制限事項](#current-limitations)を参照） |

## プロセッサ (`core.tracing.processor`) {#processors-core-tracing-processor}

| ハンドル (`ProcessorHandle`) | モード | 注記 |
| --- | --- | --- |
| `ProcessorHandle.simple(exporter)` | 同期 (`SimpleProcessor`) | `on_end` で各サンプリング済みスパンを 1 要素バッチとしてエクスポート |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 非同期ワーカー (`BatchProcessor`) | 有界チャネル＋デタッチ済みワーカータスク；キュー満杯時はドロップして `dropped_spans()` をインクリメント |
| `ProcessorHandle.composite(children)` | ファンアウト (`CompositeProcessor`) | 各子へ `SpanData` をクローン（最後は所有権を移動）；`force_flush` / `shutdown` は先着失敗優先（first-failure-wins）で結合 |
| `ProcessorHandle.noop()` | ノーオペレーション | すべてのスパンを破棄 |
| `ProcessorHandle.custom(Shared<dyn SpanProcessor>)` | カスタム | ユーザーによる `SpanProcessor` 実装（[制限事項](#current-limitations)を参照） |

`BatchConfig.default()` は `max_queue_size = 2048`、`scheduled_delay = 5 s`、`max_export_batch_size = 512`、および `export_timeout = 30 s` を設定します（ビルダー：`with_queue_size`、`with_scheduled_delay`、`with_max_export_batch_size`、`with_export_timeout`）。`SimpleProcessor` と `BatchProcessor` はどちらも非サンプリング（`RecordOnly`）スパンをスキップします。`force_flush(timeout)` と `shutdown(timeout)` はエンキューとワーカー応答確認の間で 1 つの共有デッドラインを持つドレインバリアとして動作し、失敗時は `QueueFull`、`Timeout`、または `ShutDown` を返します。

## エクスポーター (`core.tracing.exporter`) {#exporters-core-tracing-exporter}

`SpanExporter` は `Send + Sync` を拡張し、`export(&self, spans: &List<SpanData>) -> TraceExportResult`、`force_flush(&self, timeout: Duration) -> TraceExportResult`、および `shutdown(&self, timeout: Duration) -> TraceExportResult` を持ちます。

| ハンドル (`ExporterHandle`) | 具象型 | 動作 |
| --- | --- | --- |
| `ExporterHandle.noop()` | `NoopExporter` | すべてのスパンを破棄 |
| `ExporterHandle.stdout()` | `StdoutExporter` | ミューテックスでシリアライズし、スパンごとに人間が読める 1 行を標準出力へ出力 |
| `ExporterHandle.in_memory(exp)` | `InMemoryExporter` | テスト用の共有インメモリバッファ（`lines_len()`, `take_text()`, `clone()`） |
| `ExporterHandle.file(path: Text)` | `FileExporter` | 改行区切りのスパン行を `path` へ追記（バッチごとの読み込み・追記・書き込み；開発／テスト量向け；I/O エラー時は `ExportErrorKind.Transport`） |
| `ExporterHandle.custom(Shared<dyn SpanExporter>)` | カスタム | ユーザーによる `SpanExporter` 実装（[制限事項](#current-limitations)を参照） |

`StdoutExporter`、`InMemoryExporter`、および `FileExporter` が出力する行フォーマット：

```text
[<trace_id>:<span_id>] <name> kind=SERVER status=OK sampled=true parent=- events=0 dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

### 構造化されたパイプラインエラー {#structured-pipeline-errors}

`TraceExportResult` は `Success | Failure(ExportError)` であり、`is_success()`、`is_failure()`、`clone()`、および先着失敗の `combine(other)` を持ちます。

`ExportErrorKind` はエクスポート失敗を分類し、`Display`、`Debug`、`PartialEq`、および `Eq` を実装します：

| バリアント | `Display` | `Debug` | デフォルトの `retryable` コンストラクタ |
| --- | --- | --- | :---: |
| `Timeout` | `"timeout"` | `"Timeout"` | `ExportError.timeout(msg)` (`true`) |
| `Transport` | `"transport"` | `"Transport"` | `ExportError.transport(msg)` (`true`) |
| `Serialization` | `"serialization"` | `"Serialization"` | `ExportError.serialization(msg)` (`false`) |
| `QueueFull` | `"queue-full"` | `"QueueFull"` | `ExportError.queue_full()` (`true`) |
| `ShutDown` | `"shut-down"` | `"ShutDown"` | `ExportError.shut_down()` (`false`) |
| `Internal` | `"internal"` | `"Internal"` | `ExportError.internal(msg)` (`false`) |

`ExportError` は `kind: ExportErrorKind`、`message: Text`、および `retryable: Bool` を保持します（`kind()`、`message()`、`is_retryable()`、`clone()`、および `ExportError.new(kind, message, retryable)` でアクセス／構築できます）。`ExportError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しており、`Display` と `Debug` はどちらも `export error [<kind>, <retryable|permanent>]: <message>` としてフォーマットし、等価性比較は `(kind, message, retryable)` を構造的に比較します。

## W3C Trace Context 伝播 (`core.tracing.propagation`) {#w3c-trace-context-propagation-core-tracing-propagation}

`W3CTraceContext.new()` は HTTP ヘッダリスト `List<(Text, Text)>` 上で `TextMapPropagator`（`inject`、`extract`、`fields`）を実装しており、単一ヘッダヘルパー `inject_traceparent(&ctx) -> Text` および `extract_traceparent(&raw) -> SpanContext` で補完されます。

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();
let parent = prop.extract(&request_headers);   // 有効な場合は is_remote == true

let mut outbound: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut outbound);
```

- `traceparent` 形式：`00-<32-hex-trace-id>-<16-hex-span-id>-<2-hex-flags>`（厳密に 55 バイト、バージョン `"00"`、抽出時は大文字・小文字を区別しない 16 進、全ゼロのトレース／スパン ID は拒否）。
- `tracestate` パースは前後の任意空白をトリムし、不正なエントリをスキップし、最大 32 メンバーに制限し、4096 バイトを超えるヘッダを無視します。

## コンテキストシステム連携 (`core.tracing.provider`) {#context-system-integration-core-tracing-provider}

`core.context.standard` は `context Tracer` を宣言しており、`core.tracing.provider.TracingTracer`（`core.tracing.TracingTracer` として再エクスポート）はその DI シームをグローバル `TracerProvider` へ接続する出荷済み本番プロバイダです：

```verum
mount core.tracing.{
    TracerProvider, set_global_tracer_provider, TracingTracer,
    ProcessorHandle, ExporterHandle, Resource,
};
mount core.context.standard.Tracer;

fn process_order(order_id: Text) using [Tracer] {
    let span = Tracer.start_span("process_order");

    Tracer.add_attribute("order.id", order_id);
    Tracer.add_event("order.validated");
    let _tid: Maybe<Text> = Tracer.current_trace_id();
    Tracer.end_span(span.clone());
}

fn main() {
    set_global_tracer_provider(
        TracerProvider.builder()
            .with_resource(Resource.service(&"order-service".to_text(), &"1.0.0".to_text()))
            .with_processor(ProcessorHandle.simple(ExporterHandle.file("/tmp/orders.trace")))
            .build()
    );

    provide Tracer = TracingTracer.new("order-service", "1.0.0") {
        process_order("ord-42");
    }
}
```

### `TracingTracer` API {#tracingtracer-api}

| メソッド | シグネチャ | 動作 |
| --- | --- | --- |
| `new` | `fn(name: Text, version: Text) -> TracingTracer` | 空のオープンスパンスタックを持つ名前付き `TracerHandle` をグローバルプロバイダから解決 |
| `start_span` | `fn(&self, name: Text) -> Span` | 最も内側のオープンスパン（スタックが空の場合は新しいルート）を自動的に親としてスパンを開始し、内部可変（interior-mutable）な LIFO スタックにプッシュ |
| `end_span` | `fn(&self, span: Span)` | `span.end()` を呼び出し、`span.context().span_id()` に一致する最も内側のスタックエントリを削除（順不同の終了では内側のスパンは開いたまま残る） |
| `add_attribute` | `fn(&self, key: Text, value: Text)` | 最も内側のオープンスパンに `Text` 属性を設定 |
| `add_event` | `fn(&self, name: Text)` | 最も内側のオープンスパンにタイムスタンプ付きイベントを追加 |
| `current_trace_id` | `fn(&self) -> Maybe<Text>` | 最も内側のオープンスパンの 32 桁 16 進 W3C トレース ID、または `Maybe.None` を返す |

## 上限とパフォーマンス予算 {#limits-and-performance-budgets}

| 定数 / 上限 | モジュール | 値 |
| --- | --- | --- |
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | `AttributeSet` あたり 128 |
| `SPAN_EVENT_LIMIT` | `span` | `Span` あたり 128 |
| `SPAN_LINK_LIMIT` | `span` | `Span` あたり 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| `BatchConfig.default()` キュー / バッチ / 遅延 / タイムアウト | `processor` | 2048 / 512 / 5 秒 / 30 秒 |

すべての上限適用は、例外を投げたりトレース対象リクエストをブロックしたりすることなく黙ってドロップします。ホットパス上では、非記録または終了済みのスパンは 1 回の `Bool` チェックと 1 回の原子ロードで短絡終了し、記録時の変更はスパンごとのミューテックスを取得して上記上限に制限されたコピーオンライトを行い、ハンドルディスパッチは直接のバリアントマッチへコンパイルされます。

## 制限事項 {#current-limitations}

1. **カスタム (`*Custom`) パイプラインステージはまだ呼び出せません。** プロトコルオブジェクトディスパッチ（`Shared<dyn Sampler>`、`Shared<dyn SpanProcessor>`、`Shared<dyn SpanExporter>`、`Shared<dyn IdGenerator>`）は VBC インタプリタでまだ動作しません。カスタムステージの構築と構成は成功しますが、呼び出すとパニックします。プロトコルオブジェクトディスパッチが実装されるまでは、組み込みの閉世界ハンドルを使用してください。
2. **`SpanProcessor.on_start` はライブの `Span` ではなく `&SpanContext` を受け取ります。** プロセッサはスパンの開始を観測できますが、`on_start` 中にその場でスパン属性を変更することはできません。
3. **組み込みエクスポーターは `noop`、`stdout`、`in_memory`、および `file` のみです。** ワイヤプロトコルエクスポーター（OTLP/gRPC、OTLP/HTTP、Jaeger、Zipkin）はツリー外で `SpanExporter` の背後に配置され、制限 1 を継承します。`FileExporter` はバッチごとに読み込み・追記・書き込みを行うため、高スループットの本番ストリームではなく開発／テスト量を想定しています。
4. **`TracerHandle.start_span` における明示的な親子付け。** 直接 `TracerHandle.start_span` を呼び出すには明示的な `&SpanContext` 親が必要です。タスク内で現在のスパンに対する自動 LIFO 親子付けを行うには、`Tracer` DI コンテキストを通じて `TracingTracer` を使用してください。
5. **部分的なネイティブ AOT パリティおよびバッチワーカーカバレッジ。** 識別子、コンテキスト、スパン、およびサンプラーのスイートは AOT でパスします。完全なネイティブパリティおよび非同期バッチワーカーのカバレッジは引き続き部分的です。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.tracing.id` | **stable** | [core-tests/tracing/id](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/id) |
| `core.tracing.attribute` | **stable** | [core-tests/tracing/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/attribute) |
| `core.tracing.context` | **stable** | [core-tests/tracing/context](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/context) |
| `core.tracing.resource` | **stable** | [core-tests/tracing/resource](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/resource) |
| `core.tracing.span` | **stable** | [core-tests/tracing/span](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/span) |
| `core.tracing.sampler` | **stable** | [core-tests/tracing/sampler](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/sampler) |
| `core.tracing.exporter` | **stable** | [core-tests/tracing/exporter](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/exporter) |
| `core.tracing.processor` | **stable** | [core-tests/tracing/processor](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/processor) |
| エンドツーエンド配信パイプライン | **stable** | [core-tests/tracing/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/pipeline) |
| `core.tracing.propagation` | **partial** | [core-tests/tracing/propagation](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/propagation) |
| `core.tracing.provider` | **partial** | [core-tests/tracing/provider](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/provider) |
| `core.tracing.tracer` | **partial** | [core-tests/tracing/tracer](https://github.com/verum-lang/verum/tree/main/core-tests/tracing/tracer) |

## 関連項目 {#see-also}

- [`core.metrics`](/ja/docs/stdlib/metrics) — イベント単位のトレーシングを補完する集約計装。
- [`core.context`](/ja/docs/stdlib/context) — `Tracer` コンテキストシームをホストする依存性注入システム。
- [`core.net`](/ja/docs/stdlib/net) — サービス間で W3C Trace Context ヘッダを伝播するネットワーキングスタック。
