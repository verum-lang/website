---
sidebar_position: 10
title: "バックプレッシャーと負荷制限"
description: "ConcurrencyLimitLayer、RateLimitLayer、LoadShedLayer、AdaptiveConcurrencyLayer (Vegas)、CoDelLayer（滞在時間アドミッション）、およびテナント公平 WfqLayer。"
status: partial
status_detail: "core-tests/net/weft/backpressure はインタプリタ下で通過し、RateLimitLayer のバースト枯渇、LoadShedLayer、CoDelLayer、ConcurrencyLimitLayer、および WfqLayer をカバーしています。AdaptiveConcurrencyLayer およびネイティブ AOT パリティには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/ja/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft は 3 つの軸にわたって明示的で型付きのバックプレッシャーを強制します。

| 軸 | レイヤー | メカニズム |
| --- | --- | --- |
| 1. アドミッションミドルウェア | `core.net.weft.{backpressure, adaptive}` | セマフォ、CAS トークンバケット、Vegas リミット、CoDel 滞在時間ゲート、またはテナント WFQ によるフェイルファスト `WeftError.Overloaded`（HTTP 503） |
| 2. サービス準備状態と有界キュー | `core.net.weft.service`, `core.async` | `Service.poll_ready` / アフィン `Permit` および有界チャネル |
| 3. トランスポートフロー制御 | `core.net.{tcp, http2, quic}` | TCP 受信ウィンドウ、HTTP/2 `WINDOW_UPDATE`、QUIC ストリーム/コネクションクレジット |

`ConcurrencyLimitLayer`、`RateLimitLayer`、`CoDelLayer`、`WfqLayer`、および `AdaptiveConcurrencyLayer` は `H.Error: From<WeftError>` を満たす `H: Handler` に対して `Layer<H>` を実装し、過剰なトラフィックを `WeftError.Overloaded`（`WeftErrorCategory.ErrTransient`、HTTP `503 Service Unavailable`）で拒否します。`LoadShedLayer` は（`From<WeftError>` 境界なしで）任意の `H: Handler` に対して `Layer<H>` を実装し、自身では `WeftError.Overloaded` を送出せずに `Result.Ok` の `503` レスポンスへ `retry-after` ヘッダを付与します。各レイヤーは `H` を対応する公開ハンドラ型（`ConcurrencyLimitHandler<H>`、`RateLimitHandler<H>`、`LoadShedHandler<H>`、`AdaptiveConcurrencyHandler<H>`、`CoDelHandler<H>`、`WfqHandler<H>`）でラップします。

## クイックスタート {#quick-start}

`RateLimitLayer`、`LoadShedLayer`、および Vegas `AdaptiveConcurrencyLayer` のアドミッション制御をメモリ上で直接実行します：

```verum
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};

fn main() {
    let limiter = RateLimitLayer.new(100, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    assert_eq(vegas.current_inflight(), 0);
    print(f"weft backpressure ok: limit={vegas.current_limit()}, inflight={vegas.current_inflight()}\n");
}
```

## `ConcurrencyLimitLayer` {#concurrencylimitlayer}

`core.sync.Semaphore` を使用して、同時に実行中の `handle` 呼び出し数に厳格な上限を強制します。

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // 非公開フィールド

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` はノンブロッキングな `permits.try_acquire_guard()` を呼び出します。パーミットが枯渇している場合、無期限にキューイングするのではなく `WeftError.Overloaded` でフェイルファストします。内部ハンドラが完了するとセマフォガードは自動的に解放されます。

## `RateLimitLayer` {#ratelimitlayer}

並行リクエスト間で共有されるロックフリーのアトミック・トークンバケット・レートリミッタです。

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // 非公開フィールド（`TokenBucket` は内部型）

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- サブトークン予備（`tokens * 1000`）を格納し、`MemoryOrdering.AcqRel` / `Acquire` を用いた CAS ループで補充するため、補充中に並行消費が失われることはありません。
- `try_consume()` が `false` を返すと、`RateLimitHandler` は `WeftError.Overloaded` でフェイルファストします。
- ハンドラタスク間でリミッタを共有する場合は常に、（単一所有者 `&mut self` である）`core.net.proxy.rate_limit.TokenBucket` よりも `RateLimitLayer` を優先してください。

## `LoadShedLayer` {#loadshedlayer}

下流ハンドラが出力した `Result.Ok` の HTTP `503` レスポンスに `retry-after` レスポンスヘッダ（秒単位）を付与します（`Result.Err` 値は変更されずにそのまま通過します）：

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 固有コンストラクタ（1 秒）
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer`（Vegas） {#adaptiveconcurrencylayer-vegas}

TCP Vegas 輻輳アルゴリズムに基づく `core.net.weft.adaptive` 内の自己調整型並行性リミットです。

```verum
public type AdaptiveConcurrencyLayer is { /* 不透明 */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

観測された最小 RTT と現在の RTT を追跡します。レイテンシが上昇した（下流のキューイングを示す）場合は並行性リミットを `min_limit` に向けて狭め、レイテンシが最小値付近にとどまる場合は `max_limit` に向けて広げます。

## `CoDelLayer` — 滞在時間アドミッション（RFC 8289） {#codellayer-sojourn-time-admission-rfc-8289}

アプリケーション層の Controlled Delay アドミッション制御です。

```verum
// すべてのフィールドは非公開です（`CoDelState` は内部型）。
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // 目標 5 ms、区間 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` は（`core.net.weft.connection.serve_http1` および `core.net.weft.http3` によって付与される）`x-weft-submitted-at` を読み取り、ミリ秒単位で滞在時間（sojourn time）を計算します。
- 各スライディング `interval_ms` ウィンドウで観測された最小滞在時間を追跡します。ウィンドウ最小値が `target_ms` を超えると、CoDel はドロップモードに入り、ウィンドウ最小値が `target_ms` 以下に戻るまで劣線形制御間隔 `interval_ms / sqrt(drop_count)` でリクエストを `WeftError.Overloaded` により拒否します。

## `WfqLayer` — テナント公平 Deficit Round-Robin {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` はテナント間で O(1) の Deficit Round-Robin アドミッションを提供します。

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // デフォルトクォンタム 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` は所有権付きの `Text` を受け取り、累積デフィシット残高を保ったままテナントの正の重みを追加または更新します。
- `admit(&tenant, cost_us)` は `&Text` を借用し、`quantum_us * weight` をクレジット加算して残高が正の `cost_us` を賄える場合にリクエストを受理し、単一のアトミック CAS 更新で `cost_us` を差し引きます。非正のコストは拒否されます。
- `WfqHandler` は `x-weft-tenant`（デフォルトは `_default`。`_default` スロットが未登録の場合、正のコストを持つ未登録テナントは通過します）と `x-weft-cost-us`（デフォルトは `quantum_us`）を読み取り、拒否時に `WeftError.Overloaded` を返します。

## 合成例 {#composition-example}

各レイヤーを**参照**（`&layer`）で `ServiceBuilder.layer` に渡します。なお、`LoadShedLayer` は `Result.Ok` の `503` レスポンスにのみ `retry-after` を付与するため、`WfqLayer`、`CoDelLayer`、または `AdaptiveConcurrencyLayer` が返した `Result.Err(WeftError.Overloaded)` は、先に `Response` へレンダリングされない限り `LoadShedHandler` を変更されずに通過します：

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.backpressure.{WfqLayer, CoDelLayer, LoadShedLayer};
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.handler.{Handler};
mount core.net.weft.error.{WeftError};

fn wrap_edge<H: Handler<Error = WeftError>>(handler: H) {
    let wfq = WfqLayer.new();
    wfq.register_tenant("gold", 4);
    wfq.register_tenant("_default", 1);

    let codel = CoDelLayer.new();
    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 256);
    let shed = LoadShedLayer.with_retry_after(2);

    // インバウンド実行順：shed -> vegas -> codel -> wfq -> handler。
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## カスタムハンドラループにおける `select biased` {#select-biased-in-custom-handler-loops}

優先度付きイベントループを独自に記述する場合、`select biased` は宣言順にアームをポーリングします（通常の `select` は公平性のためにレディ状態のアームをランダム化します）。

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## 既知の制限事項 {#known-limitations}

- リクエストヘッダを用いた優先度認識負荷制限（priority-aware load shedding）は `LoadShedLayer` にまだ実装されていません（すべてのリクエストが一律に扱われます）。
- テナント間の SLA プリエンプションは `WfqLayer` に実装されていません。

## 関連項目 {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — HTTP/1.1 パイプライン](./connection)
- [エラーモデル](./error)
- [`core.net.proxy`](/ja/docs/stdlib/proxy) — スタンドアロンのレートリミッタ、サーキットブレーカ、リトライバジェット。
