---
title: "core.tracing — 分散トレーシング（OpenTelemetry 互換）"
description: "識別子、スパンコンテキスト、スパン、サンプラー、プロセッサ、エクスポーター、および W3C Trace Context 伝播 — Verum のフレームワークやドライバが計装対象とする基盤。"
status: partial
locale: "ja"
canonicalId: "stdlib/tracing"
canonicalSha256: "61f5cf63ba14e1a5"
slug: "/ja/docs/stdlib/tracing"
---

# `core.tracing` — 分散トレーシング {#core-tracing-distributed-tracing}

OpenTelemetry 互換のトレーシングプリミティブです。`core.tracing` は、
識別子、スパンコンテキスト、スパン、サンプラー、プロセッサ、エクスポーター、
および W3C Trace Context のワイヤフォーマットを提供します。プラットフォーム全体の
単一のトレーシング基盤として設計されており、サーバーミドルウェア（Weft）、
データベースドライバ、および RPC レイヤーはこの API に対して計装を行うことで、
あらゆるレイヤーのスパンを 1 つのトレースへと結合できるようになっています。

このモジュールは、OpenTelemetry における **API**（計装コードが触れる型：
`Span`、`SpanContext`、属性）と **SDK**（構成可能なパイプライン：
サンプラー → プロセッサ → エクスポーター、`TracerProvider` を通じて配線）の分離に従っています。

パイプラインのステージは**ハンドル列挙型**（`SamplerHandle`、`ProcessorHandle`、
`ExporterHandle`、`IdGeneratorHandle`、`TracerHandle`）によって選択されます —
これらはすべてのツリー内実装を網羅する閉じたバリアント型であり、それぞれに対応する
公開プロトコル（`Sampler`、`SpanProcessor`、`SpanExporter`、`IdGenerator`）の
ユーザー実装を保持する `…Custom` バリアントを備えています。ハンドルは静的ディスパッチを行い、
`…Custom` バリアントはプロトコルオブジェクトディスパッチのための将来互換の継ぎ目
（[現在の制限事項](#current-limitations)を参照）となっています。

## 仕様との整合性 {#spec-alignment}

| 仕様 | 対象範囲 |
|------|----------|
| [OTel Trace API](https://opentelemetry.io/docs/specs/otel/trace/api/) | `Span` API、`SpanKind`、ステータス、属性、イベント、リンク |
| [OTel Trace SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) | サンプラー / プロセッサ / エクスポーターパイプライン |
| [W3C Trace Context](https://www.w3.org/TR/trace-context/) | `traceparent` / `tracestate` HTTP ヘッダーエンコーディング |
| [OTel Resource](https://opentelemetry.io/docs/specs/otel/resource/sdk/) | プロセス全体の属性（`service.name`、`service.version`） |

## モジュール構成 {#module-layout}

| サブモジュール | 公開 API |
|----------------|----------|
| `core.tracing.id` | `TraceId`、`SpanId`、`generate_trace_id`、`generate_span_id`、`IdGenerator` プロトコル、`DefaultIdGenerator`、`IdGeneratorHandle`、`default_id_generator`、`custom_id_generator` |
| `core.tracing.context` | `SpanContext`、`TraceFlags`、`TraceState` |
| `core.tracing.attribute` | `AttributeValue`、`AttributeKind`、`AttributeSet`、`ATTRIBUTE_COUNT_LIMIT` |
| `core.tracing.resource` | `Resource` — プロセス全体の属性 |
| `core.tracing.data` | 凍結データ層：`SpanKind`、`SpanStatus`、`SpanStatusCode`、`SpanEvent`、`SpanLink`、`SpanData`、`TraceExportResult`、`ExportError`、`ExportErrorKind` |
| `core.tracing.sampler` | `Sampler` プロトコル、`SamplingDecision`、`SamplingResult`、`SamplerHandle`、`AlwaysOn`、`AlwaysOff`、`TraceIdRatio`、`ParentBased`、ファクトリ関数群 |
| `core.tracing.exporter` | `SpanExporter` プロトコル、`ExporterHandle`、`NoopExporter`、`StdoutExporter`、`InMemoryExporter` |
| `core.tracing.processor` | `SpanProcessor` プロトコル、`ProcessorHandle`、`SimpleProcessor`、`BatchProcessor`、`BatchConfig`、`CompositeProcessor` |
| `core.tracing.span` | `Span`（ライブハンドル）、`SpanInner`、`SPAN_EVENT_LIMIT`、`SPAN_LINK_LIMIT` |
| `core.tracing.tracer` | `Tracer` プロトコル、`TracerHandle`、`SdkTracer`、`NoopTracer`、`TracerProvider`、`TracerProviderBuilder`、`get_tracer`、`set_global_tracer_provider`、`global_tracer_provider` |
| `core.tracing.propagation` | `TextMapPropagator` プロトコル、`W3CTraceContext`、`inject_traceparent`、`extract_traceparent` |

フラットな `core.tracing.*` 名前空間がこのサーフェス全体を再エクスポートします。
上記のサブモジュールパスは、このページで使用する正規形式です。

## パイプライン {#pipeline}

```mermaid
flowchart LR
    I["計装"] -->|start_span| T[TracerHandle]
    T -->|should_sample| S[SamplerHandle]
    S -->|SamplingDecision| T
    T -->|on_start| P[ProcessorHandle]
    Sp[Span.end] -->|on_end SpanData| P
    P -->|バッチエクスポート| E[ExporterHandle]
    E --> Back[("バックエンド")]
```

SDK は*判定*（サンプラー）、*ライフサイクル*（プロセッサ）、および*送出*（エクスポーター）を
分離しており、それぞれを独立して差し替えられます。1 つの `TracerProvider` は
1 つのサンプラー、プロセッサのリスト（複数ある場合はコンポジットを通じてファンアウト）、
1 つの ID 生成器、および 1 つの `Resource` を所有し、そこから取得されるすべてのトレーサーが
これらを共有します。`Span.end()` はスパンを `SpanData` に凍結して接続されたプロセッサに
引き渡します — スパンを終了することがエクスポート可能にするトリガーであり、`end()` を呼ばずに
スパンをドロップすると設計上そのスパンは破棄されます。

## セットアップ {#setup}

```verum
mount core.tracing.tracer.{TracerProvider, set_global_tracer_provider, global_tracer_provider, get_tracer};
mount core.tracing.resource.{Resource};
mount core.tracing.sampler.{always_on, parent_based};
mount core.tracing.processor.{ProcessorHandle};
mount core.tracing.exporter.{ExporterHandle};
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

```

起動時にプロバイダを一度インストールし、各コンポーネント向けにトレーサーを解決します。
正常終了時には、タイムアウト値を指定して `global_tracer_provider().shutdown(timeout)` を
呼び出します。グローバルレジストリはインストールされたプロバイダへの共有ハンドルを保持します。
`global_tracer_provider()` を繰り返し呼び出すと、同じプロバイダへのハンドルが返されます。
`get_tracer(name, version)` を呼び出すたびに、ミューテックス下で選択されたプロバイダを使用して、
そのスコープとバージョンに対応するトレーサーが作成されます。

* 新しいプロバイダで置き換えても、以前のプロバイダとそのトレーサーを保持している呼び出し元からは
  引き続き利用可能です。バッファリングされたスパンをフラッシュするには、以前のプロバイダに対して
  `shutdown` を呼び出してください。
* インストール前には、`global_tracer_provider()` は新しい no-op プロバイダを返します。
  空のプロセッサリストを持つプロバイダは、親コンテキストのみを伝播する no-op トレーサーを作成します。
  プロセッサが設定されている場合は SDK トレーサーが選択されます。
* `ProcessorHandle.batch(...)` は `spawn_detached` でワーカーを起動するため、
  バッチエクスポートには非同期ランタイムが必要です。`ProcessorHandle.simple(...)` は完全に同期的です。

## 識別子 {#identifiers}

| 型 | バイト数 | 16進数桁数 | 無効センチネル値 |
|----|----------|------------|------------------|
| `TraceId` | 16 | 32 | 全ゼロ |
| `SpanId`  |  8 | 16 | 全ゼロ |

どちらの識別子も単純な固定長バイト配列（`bytes: [UInt8; 16]` / `[UInt8; 8]`）であり、
`from_bytes` で構築し、`as_bytes()` で検査し、`is_invalid()` でチェックし、
`Eq` / `Hash` / `Display` プロトコル実装で比較・表示します（`Display` は正規の
小文字 16 進表記を出力します）。

16 進コーデック：

* `to_hex()` は `traceparent` ヘッダーで使用される正規の小文字形式（32 / 16 文字）を返します。
* `from_hex(&[Byte]) -> Maybe<TraceId | SpanId>` は大文字・小文字どちらの 16 進数文字も受理し、
  長さ不正または非 16 進バイトに対しては `Maybe.None` を返します。

生成 — `generate_trace_id()` / `generate_span_id()`：

* 識別子はプラットフォームの CSPRNG 組み込み関数（RFC 9562 UUID が使用するものと同じソース）から
  64 ビットワードを取得します。そのため真にランダムであり、W3C Trace Context Level 2 の
  ランダム性要件を満たし、`TraceIdRatio` が判定キーとする下位ビット全体にわたって一様に分布します。
* それでも、トレース ID やスパン ID をセキュリティトークンとして扱わないでください。
  異なる方式（X-Ray フォーマット、シード付きテストストリームなど）を必要とする環境では、
  カスタム生成器をインストールしてください：

```verum
public type IdGenerator is protocol {
    fn new_trace_id(&self) -> TraceId;
    fn new_span_id(&self) -> SpanId;
    fn description(&self) -> Text;
};
```

`IdGeneratorHandle` はソースを選択します：
`default_id_generator()`（SplitMix64 ストリーム）または
`custom_id_generator(Shared.new(MyGen {}) as Shared<dyn IdGenerator>)`
（[現在の制限事項](#current-limitations)のカスタムステージに関する注記を参照）。

## `SpanContext`、`TraceFlags`、`TraceState` {#spancontext-traceflags-tracestate}

`SpanContext` は伝播可能なスパンの識別情報です：

```verum
public type SpanContext is {
    trace_id: TraceId,
    span_id: SpanId,
    flags: TraceFlags,
    trace_state: TraceState,
    is_remote: Bool,
};
```

* `SpanContext.invalid()` — 「親なし」センチネル値（全ゼロ ID）。
* `is_valid()` — 両方の ID が非ゼロである場合に限り true。
* `is_remote()` — プロセス内で作成されたのではなく、受信ヘッダーから抽出されたコンテキストである場合に true。
* `is_sampled()` — `flags.is_sampled()` の省略形。
* `clone()` は ID とフラグをコピーし、`trace_state` エントリをディープコピーします（通常の空ケースでは低コストです）。

`TraceFlags` は単一の W3C フラグバイトをラップします：ビット 0 が *sampled*、
ビット 1–7 は予約済みです。`with_sampled(Bool)` は更新されたコピーを返し、
`to_byte()` はヘッダーエンコーダに値を渡します。

`TraceState` は W3C §3.3 ベンダーリストであり、変更時に仕様上の制限が強制される
順序付き `key=value` メンバー列です：

| 制限 | 値 |
|------|-----|
| `TRACESTATE_MAX_MEMBERS` | 32 |
| `TRACESTATE_MAX_KEY_LEN` | 256 |
| `TRACESTATE_MAX_VALUE_LEN` | 256 |

`TraceState` はイミュータブルスタイルです：`with(key, value)` は（W3C 仕様に従い最新の変更者が先頭になるよう）
メンバーを**先頭に挿入**し、同じキーを持つ既存のメンバーを置き換えた新しい状態を返します。
サイズ超過のキー／値や満杯のリストの場合は状態を変更せずに返します。`get(&key)` は最初の一致を返します。

## 属性 {#attributes}

`AttributeValue` は OpenTelemetry の値の形状（4 つのスカラーと 4 つの同種配列）を網羅します：

```verum
public type AttributeValue is
    | Text(Text)
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | TextArray(List<Text>)
    | BoolArray(List<Bool>)
    | IntArray(List<Int>)
    | FloatArray(List<Float>);
```

`kind()` は、分配構文（destructuring）を使わずに形状でディスパッチするエクスポーター向けに、
対応する `AttributeKind` タグ（`KText`、`KBool` など）を返します。
`AttributeValue` と `AttributeSet` は `Eq` を実装しています（セットについては順序依存 —
挿入順序が契約の一部です）。

`AttributeSet` は挿入順序を保持するキー／値コレクションです：

* `set(key, value) -> Bool` はキーがすでに存在すればその場で置換し、そうでなければ末尾に追加します。
  `ATTRIBUTE_COUNT_LIMIT`（128）エントリに達すると `false` を返し、挿入を**暗黙的に破棄**します：
  計装が属性セットのサイズを見誤ったためにトレーシングがリクエストを失敗させることは決してありません。
  戻り値はドロップ数を追跡する呼び出し元向けの指標です。
* `get(&key)` は線形な先頭一致スキャンです — 想定規模は汎用マップではなく OTel のスパン単位属性予算です。
* `entries()` はエクスポーター向けに順序付き `(Text, AttributeValue)` ペアを公開します。

## `Resource` {#resource}

`Resource` はテレメトリを生成しているエンティティを識別し、プロバイダのトレーサーが開始する
すべてのスパンに（コピーではなく共有で）付与されます。

```verum
let res = Resource.service(&"checkout".into(), &"2.3".into())
    .with_attribute("deployment.environment".into(), AttributeValue.Text("prod".into()))
    .with_schema_url("https://opentelemetry.io/schemas/1.21.0".into());
```

* `Resource.service(name, version)` — 一般的な `service.name` + `service.version` ペア。
* `Resource.empty()`、`Resource.from_attributes(set)` — 明示的な構築形式。
* `merge(&other)` — キーが競合した際に `other` の属性が優先され、`other` の `schema_url` が存在すれば
  そちらを優先するマージ済みリソースを返します（OTel SDK マージ規則に準拠）。
* `Eq` は属性セットを値によって（キーと値の両方を挿入順序で）および `schema_url` を比較します。

## スパン {#spans}

### `SpanKind` {#spankind}

```verum
public type SpanKind is
    | KindInternal   // デフォルト — 特定のロールなし
    | KindClient     // 送信リクエスト
    | KindServer     // 受信リクエスト
    | KindProducer   // 非同期配信用のメッセージ発行
    | KindConsumer;  // 非同期配信からのメッセージ受信
```

### `SpanStatus` / `SpanStatusCode` {#spanstatus-spanstatuscode}

```verum
public type SpanStatusCode is Unset | Ok | Error;

public type SpanStatus is {
    code: SpanStatusCode,
    description: Maybe<Text>,
};
```

コンストラクタ：`SpanStatus.unset()`、`SpanStatus.ok()`、`SpanStatus.error(description)`。
結果が明確に判明している場合を除き `Unset` のままにしてください — そうでない場合、バックエンドは
プロトコル意味論からステータスを推論します。`set_status` は OTel の遷移束（ラティス）を強制します：

| 現在の状態 | `Ok` 要求時 | `Error` 要求時 |
|------------|-------------|----------------|
| `Unset` | 適用 | 適用 |
| `Ok`    | 無視 | 適用 |
| `Error` | 無視 | 無視（最終状態） |

### スパンの開始 {#starting-a-span}

`start_span` は完全な引数セット — 名前、種別、初期属性、リンク、および明示的な親コンテキスト — を受け取ります。
デフォルトパラメータはありません。空の値は明示的に渡してください：

```verum
mount core.tracing.data.{SpanKind, SpanStatus, SpanLink};
mount core.tracing.attribute.{AttributeSet, AttributeValue};
mount core.tracing.context.{SpanContext};

let parent = SpanContext.invalid();   // または受信ヘッダーから抽出
let mut attrs = AttributeSet.new();
let _ = attrs.set("http.method".into(), AttributeValue.Text("GET".into()));
let links: List<SpanLink> = List.new();

let span = tracer.start_span(
    &"handle_request".into(),
    SpanKind.KindServer,
    attrs,
    links,
    &parent,
);
```

記録用スパンに対して SDK トレーサーは以下を実行します：

1. 親が有効であれば親の `TraceId` を継承し、そうでなければ新しいものを生成する。
2. 新しい `SpanId` を生成する。
3. サンプラーに問い合わせる。
4. 判定が `RecordAndSample` であった場合に限り *sampled* フラグを設定し、サンプラーが返した `TraceState` を採用する。
5. `Drop` の場合は、**有効なコンテキストを保持したままの非記録スパン**を返す — サンプリング対象外のホップでも `traceparent` の連続性が保たれる。
6. 親が有効な場合、`parent_span_id` を記録する。
7. 単調増加の開始瞬間とウォールクロックの開始時刻（エクスポートアンカー）の両方を取得する。
8. 共有 `Resource` とトレーサーの計装スコープ／バージョンをスタンプする。
9. プロバイダのプロセッサに対して `on_start(&context, parent)` を呼び出す。

### ライブスパンの変更 {#mutating-a-live-span}

```verum
span.set_attribute("http.status_code".into(), AttributeValue.Int(200));
span.add_event_now("request.validated".into());
span.add_event("cache.miss".into(), event_attrs);   // 属性付き
span.add_link(SpanLink.new(other_ctx, AttributeSet.new()));
span.update_name("handle_request GET /orders".into());
span.record_exception(&"TimeoutError".into(), &"upstream timed out".into());
span.set_status(SpanStatus.ok());
```

並行性とライフサイクルの意味論：

* `Span.clone()` は同じ記録に対する別のハンドルを返します。各ハンドルは伝播用にイミュータブルな
  コンテキストを保持します。記録中のスパンをフォーマットする際は、現在の名前を読み取るために一時的に状態をロックします。
* すべてのハンドルが名前の変更と完了を観測します。スパンを終了すると、ロック下でデータが封印されます。
  その後に属性、名前、イベントを記録しようとしても何も起きません。
* `is_recording()` はロックフリーです。
* スパン単位の上限：`SPAN_EVENT_LIMIT` = 128 イベント、`SPAN_LINK_LIMIT` = 128 リンク、
  属性上限は `ATTRIBUTE_COUNT_LIMIT`。上限を超える追加は暗黙的に破棄されます。
* `record_exception(type, message)` は `exception.type` 属性と `exception.message` 属性を持つ
  `"exception"` イベントを発行します。
* `span.context()` はロックなしで、スパンのライフサイクルのどの時点でも `SpanContext` のコピーを返します。

### スパンの終了 {#ending-a-span}

```verum
span.end();                    // 現在時刻で凍結し、プロセッサへ引き渡す
span.end_at(explicit_instant); // リプレイ／テスト用
```

`end()` は現在の瞬間を記録します。`end_at(instant)` は指定された瞬間を使用します。
どのハンドルからであっても最初の呼び出しがスパンを封印し、イミュータブルな `SpanData` を
プロセッサに渡す前にロックを解放します。それ以降の呼び出し（クローンを通じた呼び出しを含む）は
即座に戻ります。最終的な名前はフォーマット用に引き続き利用可能です。

`SpanData` はエクスポートされる形式です：名前、コンテキスト、`parent_span_id`、種別、
単調増加の開始／終了瞬間（`duration()` はこれらから導出されます）、ウォールクロックの
`start_system_time()` / `end_system_time()` アンカー、属性、イベント、リンク、最終ステータス、
共有 `Resource`、および計装スコープ／バージョンが含まれます。プロセッサとエクスポーターは
`SpanData` のみを消費します。

## サンプラー {#samplers}

ヘッドベースサンプリングは、`start_span` 時にそのスパンを記録するかどうか、およびエクスポートするかどうかを決定します。

```verum
public type SamplingDecision is
    | Drop             // 記録しない、エクスポートしない（コンテキストは引き続き伝播する）
    | RecordOnly       // ローカル検査用に記録するが、エクスポートはしない
    | RecordAndSample; // 記録し、かつエクスポートする（sampled フラグを設定する）

public type SamplingResult is {
    decision: SamplingDecision,
    trace_state: TraceState,   // 新しいスパンのコンテキストに採用される
};
```

`SamplerHandle` はサンプラーを選択します。ファクトリ関数が標準的なサンプラーを構築します：

```verum
mount core.tracing.sampler.{always_on, always_off, trace_id_ratio, parent_based};

let sampler = parent_based(trace_id_ratio(0.05));
```

| ハンドル | 判定ルール |
|----------|------------|
| `always_on()` | 常に `RecordAndSample` |
| `always_off()` | 常に `Drop` |
| `trace_id_ratio(r)` | トレース ID により決定論的：ID の下位 63 ビットをスケーリングした値が `r · 2^63` 未満であればサンプリング；同一のトレース ID は常に一致し、`r = 1.0` は厳密です（オーバーフローのコーナーケースなし） |
| `parent_based(root)` | ルートスパンは `root` に問い合わせ、子スパンは親の sampled フラグに従う（OTel のデフォルト配線：sampled な親 → オン、unsampled → オフ） |
| `custom_sampler(shared_dyn)` | ユーザー実装の `Sampler` — カスタムステージの注記を参照 |

`with_sampler` を呼ばない場合のビルダーのデフォルトは `parent_based(always_on())` です —
親に従い、ローカルのルートスパンはすべてサンプリングします。

`Sampler` プロトコルの契約は**純粋（pure）**です：`should_sample` はスパンを開始した任意のスレッド上で
インライン実行されるため、副作用があってはなりません。`TraceIdRatio` は OTel の一貫確率ガイダンスに
従い、トレース ID の下位 8 バイト（63 ビットにマスク）をキーとします — これは W3C Trace Context Level 2 が
ランダム領域として指定し、デフォルトの ID 生成器がランダム化するバイトと同じ領域です。

## プロセッサ {#processors}

```verum
public type SpanProcessor is protocol {
    fn on_start(&self, context: &SpanContext, parent: &SpanContext);
    fn on_end(&self, span: SpanData);
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ProcessorHandle` はステージを選択します：

| ハンドル | モード | ユースケース |
|----------|--------|--------------|
| `ProcessorHandle.simple(exporter)` | 同期的 — `on_end` がサンプリングされた各スパンをサイズ 1 のバッチとしてエクスポート | 開発、テスト、低トラフィックツール |
| `ProcessorHandle.batch(exporter)` / `batch_with(exporter, config)` | 有界チャネル + デタッチされたワーカータスク | 本番ワークロード |
| `ProcessorHandle.composite(children)` | ファンアウト；各子プロセッサが独自の `SpanData` コピーを受け取り、結果は first-failure-wins で集約 | 複数の出力先 |
| `ProcessorHandle.noop()` | すべて破棄 | 構造的デフォルト |
| `ProcessorHandle.custom(shared_dyn)` | ユーザー実装の `SpanProcessor` — カスタムステージの注記を参照 | — |

エクスポーターは**サンプリングされた**スパンのみを受け取ります：OTel SDK 契約に従い、
`simple` と `batch` のどちらも `on_end` において未サンプリング（`RecordOnly`）スパンをスキップします。

`BatchProcessor` の設定：

```verum
public type BatchConfig is {
    max_queue_size: Int,           // 有界チャネル容量；デフォルト 2048
    scheduled_delay: Duration,     // フラッシュ間隔；デフォルト 5 秒
    max_export_batch_size: Int,    // エクスポート閾値；デフォルト 512
    export_timeout: Duration,      // エクスポーターのフラッシュ／シャットダウンに渡す期限；デフォルト 30 秒
};

let bp = ProcessorHandle.batch_with(
    ExporterHandle.stdout(),
    BatchConfig.default()
        .with_queue_size(4096)
        .with_max_export_batch_size(256)
        .with_scheduled_delay(Duration.millis(500)),
);
```

`on_end` は呼び出し元をブロックせずにサンプリングされたスパンをキューに投入します。
キューが満杯になると `BatchProcessor.dropped_spans()` がインクリメントされます。バックグラウンドタスクは
`max_export_batch_size` に達したとき、または `scheduled_delay` が経過したときにエクスポートを行います。
プロセッサの存続期間中、単一のレシーバーを保持し続けます。

`force_flush(timeout)` と `shutdown(timeout)` はリクエストをエンキューし、エクスポーターからの確認応答を
待機します。待機中、呼び出し元スレッドはこのプロセッサの処理を進めることができます。どちらの操作も
エンキューと確認応答全体に対して単一のデッドラインを使用します。そのデッドライン時点でキューが満杯の場合は
`QueueFull`、未応答のリクエストは `Timeout`、クローズ済みのプロセッサは `ShutDown` を返します。

## エクスポーター {#exporters}

```verum
public type SpanExporter is protocol extends Send + Sync {
    fn export(&self, spans: &List<SpanData>) -> TraceExportResult;
    fn force_flush(&self, timeout: Duration) -> TraceExportResult;
    fn shutdown(&self, timeout: Duration) -> TraceExportResult;
};
```

`ExporterHandle` は出力先を選択します：

| ハンドル | 動作 |
|----------|------|
| `ExporterHandle.noop()` | すべて破棄 |
| `ExporterHandle.stdout()` | スパンごとに 1 行の人間が読める形式；ミューテックスが並行バッチを直列化 |
| `ExporterHandle.in_memory(exp)` | クローンは出力バッファを共有します。`lines_len()` がエントリ数を数え、`take_text()` がそれらを取り出します。 |
| `ExporterHandle.custom(shared_dyn)` | ユーザー実装の `SpanExporter` — カスタムステージの注記を参照 |

`ExporterHandle.stdout()` の行フォーマット：

```
[<trace_id>:<span_id>] <name> kind=SERVER status=OK dur_ns=1523000 attrs={http.method="GET", http.status_code=200}
```

`shutdown` 後のエクスポートは `ExportErrorKind.ShutDown` で失敗します。
ワイヤプロトコルエクスポーター（OTLP/gRPC、OTLP/HTTP、Jaeger、Zipkin、ベンダー形式）は
設計上ツリー外に配置されます：それらは別個の cog に置かれ、この 3 メソッドのプロトコルを実装します。
現在 `core.tracing` に同梱されているものはありません。

### 構造化されたパイプラインエラー {#structured-pipeline-errors}

すべてのステージは `TraceExportResult` を通じて結果を報告します：

```verum
public type TraceExportResult is Success | Failure(ExportError);

public type ExportErrorKind is
    Timeout | Transport | Serialization | QueueFull | ShutDown | Internal;

public type ExportError is {
    kind: ExportErrorKind,
    message: Text,
    retryable: Bool,
};
```

コンストラクタはリトライ可能性の契約を固定しています（`timeout` / `transport` / `queue_full` は
リトライ可能、`serialization` / `shut_down` / `internal` は永続的エラー）。
`TraceExportResult.combine(other)` は複数ステージの結果を first-failure-wins で集約します —
プロバイダの `force_flush` / `shutdown` とコンポジットプロセッサがこれを使用します。

## W3C Trace Context 伝播 {#w3c-trace-context-propagation}

```verum
public type TextMapPropagator is protocol {
    fn inject(&self, context: &SpanContext, headers: &mut List<(Text, Text)>);
    fn extract(&self, headers: &List<(Text, Text)>) -> SpanContext;
    fn fields(&self) -> List<Text>;
};
```

`W3CTraceContext` は `traceparent` / `tracestate` ヘッダーペア上の正規実装です：

```verum
mount core.tracing.propagation.{W3CTraceContext, TextMapPropagator};

let prop = W3CTraceContext.new();

// サーバー側 — 受信ヘッダー → 親 SpanContext
let parent = prop.extract(&request_headers);   // is_remote == true

// クライアント側 — 送信ヘッダー
let mut headers: List<(Text, Text)> = List.new();
prop.inject(&child_span.context(), &mut headers);
```

ヘッダーフォーマット：

```
traceparent: 00-<trace_id:32hex>-<span_id:16hex>-<flags:2hex>
tracestate:  vendor1=value1,vendor2=value2
```

コーデックの意味論：

* **Inject** は無効なコンテキストに対しては何も書き込みません。`tracestate` は空でない場合にのみ出力されます。
* **Extract** はヘッダー名を ASCII 大文字・小文字を区別せずに照合し、厳密にパースし（厳密に 55 バイト、
  バージョンが文字通り `"00"`、固定オフセットにハイフン、16 進数は大文字・小文字不問）、W3C 要件に従い
  全ゼロのトレース ID またはスパン ID を拒否し、不正な形式に対しては `SpanContext.invalid()` を返します —
  呼び出し元は `is_valid()` での分岐のみを行えば済みます。抽出されたコンテキストには `is_remote = true` が設定されます。
* **`tracestate` パース**は各メンバー前後の任意の空白をトリムし、ヘッダー全体を失敗させる代わりに不正な
  メンバーをスキップし、受理するメンバー数を 32 に厳格に制限し、4096 バイトを超えるヘッダーを丸ごと無視することで、
  悪意ある上流が非有界な状態を密輸するのを防ぎます。

ヘッダーマップ全体を扱わない境界で便利な単一ヘッダー用の簡易関数：

```verum
mount core.tracing.propagation.{inject_traceparent, extract_traceparent};

let value: Text = inject_traceparent(&ctx);   // ctx が無効な場合は ""
let ctx2 = extract_traceparent(&value);       // パース失敗時は無効コンテキスト
```

## コンテキストシステム統合 {#context-system-integration}

`core.context.standard` は `Tracer` **コンテキスト** — 具体的なトレーサー名を記述せずに
トレーシングを行いたいコードのための依存性注入シーム — を宣言しています：

```verum
fn process_order(order: Order) using [Tracer, Database] {
    let span = Tracer.start_span("process_order");
    defer Tracer.end_span(span);

    Tracer.add_attribute("order.id", order.id.to_string());
    // ...
}
```

このコンテキストの `Span` 型は `core.tracing.span.Span` **そのもの**であり、並行する別定義はありません。
テストではモックを提供し、本番環境では `core.tracing.get_tracer(...)` に委譲するプロバイダをインストールします。
このコンテキストをグローバルの `TracerProvider` に橋渡しする既製の本番プロバイダはまだ実装されていないため、
現時点ではアプリケーション側でその委譲を配線します。コンテキストシステム自体については
[`stdlib/context`](/ja/docs/stdlib/context) を参照してください。

## 制限値リファレンス {#limits-reference}

| 定数 | モジュール | 値 |
|------|------------|----|
| `ATTRIBUTE_COUNT_LIMIT` | `attribute` | `AttributeSet` あたり 128 |
| `SPAN_EVENT_LIMIT` | `span` | 128 |
| `SPAN_LINK_LIMIT` | `span` | 128 |
| `TRACESTATE_MAX_MEMBERS` | `context` | 32 |
| `TRACESTATE_MAX_KEY_LEN` / `TRACESTATE_MAX_VALUE_LEN` | `context` | 256 / 256 |
| バッチキュー / バッチサイズ / 遅延 / エクスポートタイムアウト | `processor` | 2048 / 512 / 5 秒 / 30 秒（デフォルト） |

すべての制限適用は*サイレントドロップ*で行われます — 計装が例外を投げたり、ブロックしたり、
トレース対象のリクエストを失敗させたりすることはありません。観測可能な指標は
`AttributeSet.set` の Bool 戻り値と `BatchProcessor.dropped_spans()` のみです。

## パフォーマンスに関する注記 {#performance-notes}

ホットパス向けの設計バジェット：

| 操作 | コストモデル |
|------|--------------|
| `generate_trace_id` / `generate_span_id` | プラットフォーム組み込み関数経由の CSPRNG ワード 2 回 / 1 回取得 |
| 非記録／終了済みスパンへの変更操作 | Bool チェック 1 回 + relaxed アトミックロード 1 回で即座に復帰 — ロックなし |
| 記録中スパンへの変更操作 | ミューテックス取得 + Copy-on-Write 状態更新（スパン単位の上限により有界） |
| `tracer.start_span` | `SpanInner` 1 回 + `Shared<Mutex<…>>` 割り当て 1 回 + インラインサンプラー一致判定 + ウォールクロック読み取り 1 回 |
| バッチ `on_end` | 有界チャネルへの単一の `try_send` |
| ハンドルディスパッチ（サンプラー / プロセッサ / エクスポーター） | バリアントのマッチ 1 回 — 動的ルックアップなし |
| `W3CTraceContext.inject` | 2 つのヘッダー文字列への固定幅 16 進エンコード |
| `SpanContext.clone()` | ID とフラグをコピー；トレース状態エントリをディープコピー（通常はゼロ個） |

## 現在の制限事項 {#current-limitations}

1. **カスタム（`…Custom`）パイプラインステージはまだ呼び出せません。**
   プロトコルオブジェクトディスパッチ（`Shared<dyn Sampler>` など）は
   VBC（Verum バイトコード）インタプリタでまだ動作しません：カスタムステージの構築と設定は
   機能しますが、最初の呼び出し時にパニックします。閉世界ハンドルバリアントはツリー内の
   すべてのステージをカバーしており、言語側のギャップが解消され次第、`…Custom` バリアントも
   API 変更なしで動作するようになります。それまでは、サードパーティのサンプラー／プロセッサ／
   エクスポーターは実行できません。
2. **`SpanProcessor.on_start` はライブな `Span` ではなくスパンのコンテキストを受け取ります** —
   カスタムプロセッサは（ディスパッチ可能になった後も）スパンの開始を観測できますが、
   その場でスパンを拡充することはできません。
3. **ツリー内のエクスポーターは `noop`、`stdout`、`in_memory` です。** OTLP およびベンダー
   エクスポーターは `SpanExporter` プロトコルの背後にある別個の cog であり、当面は制限事項 1 を継承します。
4. **プロセス内の「現在のスパン」伝播はありません。** 親子関係は明示的です — 親の `SpanContext` を
   `start_span` に渡してください。W3C ヘッダーを介したプロセス間伝播は完全にサポートされています。
5. **`Tracer` DI コンテキストには既製の本番プロバイダがありません** — アプリケーション側で
   `get_tracer` へ橋渡しします。
6. **バッチワーカーのランタイム挙動と AOT ティアの一部は適合性固定の進行中です。**
   識別子、コンテキスト、スパン、サンプラーのスイートは AOT でグリーンであり、残りのスイートは
   進行中のコンパイラ作業に追従しています。

## 関連項目 {#see-also}

- [`stdlib/metrics`](/ja/docs/stdlib/metrics) — 集約計装；スパン単位のトレースを補完します。
- [`stdlib/context`](/ja/docs/stdlib/context) — `Tracer` DI シームをホストするコンテキストシステム。
- [`stdlib/net/weft`](/ja/docs/stdlib/net/weft/overview) — このモジュールで計装されるよう設計されたサーバーサイドミドルウェア層。
