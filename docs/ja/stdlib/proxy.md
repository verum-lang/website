---
sidebar_position: 39
title: core.net.proxy — L7 リバースプロキシツールキット
description: 上流コネクションプール、アクティブヘルスチェック、ロードバランサ（ラウンドロビン、ランダム、重み付き最小接続）、Hystrix スタイルのサーキットブレーカ、バジェット付きリトライ層、およびトークンバケット／リーキーバケット／スライディングウィンドウ方式のレートリミッタ。
status: partial
status_detail: "core-tests/net/proxy の 7 スイートのうち 6 スイート（アンブレラ、upstream_pool、loadbalancer、circuit_breaker、health_check、および retry）でインタプリタ適合性テストが通過しています。rate_limit はリグレッションスイートを通過している一方、ユニットスイートは KeyedRateLimiter.from_fn のジェネリック Hash 境界により引き続きブロックされています。ライブクロックおよび上流トランスポートのフィクスチャとネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/ja/docs/stdlib/proxy"
---

# `core.net.proxy` — L7 リバースプロキシツールキット {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` は、Verum のリバースプロキシスタックにおける合成可能なレジリエンス側の半分を担います（`core/rings.toml` の **Ring 5 — domain**）。[`core.net.weft`](/ja/docs/stdlib/net/weft/overview) が HTTP サーバーフレームワーク（ルーティング、ミドルウェアパイプライン、リクエスト／レスポンス型、コネクション管理）を提供するのに対し、`core.net.proxy` は API ゲートウェイやサービスメッシュデータプレーンで必要となるレジリエンス構成要素（上流プール、アクティブヘルスチェック、ロードバランサ、サーキットブレーカ、バジェット付きリトライ層、およびスタンドアロンレートリミッタ）を提供します。

各プリミティブは単体でも利用でき（たとえば `CircuitBreakerLayer` でバックエンドクライアントをラップしたり、`TokenBucket` で呼び出し元ごとのクォータを強制したりできます）、さらにレイヤー型は `core.net.weft.service.{Layer, ServiceBuilder}` を介して Weft ミドルウェアスタック内部で直接合成できます。

## プロキシプリミティブの選択 {#choosing-a-proxy-primitive}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| 上限付きリースと TTL 退避を伴うオリジン単位のアイドル TCP ストリーム再利用 | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| 定期的なバックグラウンドプローブと共有アトミックヘルス状態 | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| 健全な上流へのリクエスト分散（ラウンドロビン、ランダム、重み付き最小接続） | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Open／Half-Open／Closed の 3 状態ブレーカによる障害バックエンドの隔離 | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| 共有バジェットおよびべき等性ポリシーに基づく一時障害のリトライ | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| リクエスト単位またはキー単位の受入クォータ強制（トークンバケット、リーキーバケット、スライディングウィンドウ） | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| 完全な HTTP サーバールーティング、エクストラクタ、およびミドルウェアパイプライン | [`core.net.weft`](/ja/docs/stdlib/net/weft/overview)（`Layer`, `ServiceBuilder`） | `core.net.weft` |

## クイックスタート {#quick-start}

上流バックエンドを定義し、トークンバケット方式のレートリミッタを通してリクエストを許可します。

```verum
mount core.net.proxy.upstream_pool.Upstream;
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket, CHEAP_COST};
mount core.time.instant.Instant;

fn main() {
    let backend = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("api-primary")
        .with_weight(2);
    let _ = backend;

    let mut bucket = TokenBucket.new(10_u64, 5_u64);
    assert(bucket.try_admit(CHEAP_COST, Instant.now()) is RateDecision.Admit);
}
```

## モジュール構成 {#module-layout}

| サブモジュール | マウントパス | 主要な型と役割 |
| --- | --- | --- |
| 上流プール | `core.net.proxy.upstream_pool` | `Upstream`、`UpstreamPool`、`ConnectionLease` — オリジン単位のアイドル TCP 再利用 |
| ヘルスチェック | `core.net.proxy.health_check` | `ProxyHealthStatus`、`HealthCheck`、`HealthProbe`、`ActiveHealthChecker`、`HealthCheckError` |
| ロードバランサ | `core.net.proxy.loadbalancer` | `LoadBalancer`（`RoundRobin`、`Random`、`WeightedLeastConn`）、`UpstreamEntry`、`LbPool` |
| サーキットブレーカ | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`、`CircuitBreakerHandler` — 3 状態の障害ブレーカ |
| リトライ | `core.net.proxy.retry` | `RetryLayer`、`RetryHandler`、`RetryBudget`、`NonIdempotentPolicy` |
| レート制限 | `core.net.proxy.rate_limit` | `RateLimiter`、`RateDecision`、`TokenBucket`、`LeakyBucket`、`SlidingWindow`、`KeyedRateLimiter`、`LimiterFactory`、`DEFAULT_MAX_KEYS` |

## 上流コネクションプール（`upstream_pool`） {#upstream-connection-pool-upstreampool}

`Upstream` は `(scheme, host, port)` と任意の人間可読な `name` およびスケジューリング `weight`（既定値 `1`）によってオリジンを識別します。`PartialEq` は `(scheme, host, port)` を比較するため、`name` や `weight` を変更してもプールキーは変わりません。

`UpstreamPool.acquire(&upstream)` はそのオリジン向けの新しいアイドル TCP ストリームをチェックアウトするか、プールミューテックスを解放した状態で非同期に新しい `TcpStream` へダイヤルします。返されるアフィンな `ConnectionLease` は、ドロップまたは明示的にクローズされるまでそのストリームを排他所有します。

```verum
mount core.net.http.{HttpPoolConfig};
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

async fn checkout_upstream() -> Result<(), Text> {
    let origin = Upstream.new("http", "127.0.0.1", 8080)
        .with_name("backend-a")
        .with_weight(2);

    let cfg = HttpPoolConfig.new()
        .with_max_idle(20)
        .with_max_per_host(4);
    let pool = UpstreamPool.new(cfg);

    let mut lease = pool.acquire(&origin).await?;
    let _stream = lease.stream_mut();

    // `lease` をドロップするとストリームがプールに返却されます。
    // プロトコルエラー後は返却せずに破棄します:
    lease.close();
    Result.Ok(())
}
```

### プールの保持セマンティクス {#pool-retention-semantics}

- `UpstreamPool.default()` は合計最大 100 本、オリジンあたり最大 10 本のアイドルストリームを保持し、90 秒後にアイドルストリームを期限切れにします（`max_lifetime_ms <= 0` の場合、最大生存時間は無制限）。
- 容量 0（`max_idle <= 0`、`max_per_host <= 0`、または `idle_timeout_ms <= 0`）を指定すると保持が無効になります。
- あるオリジンがホスト単位の上限に達した状態で接続を返却すると、そのオリジンの最も古いアイドルストリームが追い出されます。ホスト単位の上限未満のオリジンに対してグローバル上限が満杯の場合、返却されたストリームはドロップ時にクローズされます。
- `acquire` は、アイドル経過時間が `idle_timeout_ms` に達したエントリ、またはオープンからの経過時間が `max_lifetime_ms` に達したエントリ（いずれも単調増加 `Instant` で計測）を破棄します。
- `idle_count(&origin)` はそのオリジンに対して現在格納されているアイドルストリーム数を報告します。オリジンが暗号化トランスポートを必要とする場合は、TLS を別途適用してください。

## ヘルスチェック（`health_check`） {#health-checks-healthcheck}

`ActiveHealthChecker` は、`Upstream` および共有の `ProxyHealthStatus`（ロードバランサが同じアトミック変数を観測できるよう `status.clone_handle()` でクローン）を、`HealthCheck` ポリシー（`Disabled`、`Active { ... }`、または `Passive { ... }`）と組み合わせます。

呼び出し側は `HealthProbe` を実装するトランスポートを提供します。

```verum
public type HealthProbe is protocol {
    async fn probe(
        &self,
        upstream: &Upstream,
        path: &Text,
        timeout_ms: Int,
    ) -> Result<Bool, HealthCheckError>;
};
```

- 健全な 2xx レスポンスには `Result.Ok(true)` を、不健全な HTTP ステータスには `Result.Ok(false)` を、トランスポートレベルの障害には `Result.Err(HealthCheckError)`（`Connect(Text)`、`Timeout`、`InvalidResponse`）を返してください。
- `ActiveHealthChecker.tick(&probe)` は `probes_attempted()` をインクリメントし、1 回プローブを実行し、`record_outcome` で結果を記録して、トランスポートエラーを呼び出し側へ返します。
- `ActiveHealthChecker.run(&probe)` は `period_ms` ごとにループし、一時的なネットワーク障害でループが止まらないようトランスポートエラーをプローブ失敗として扱います。`stop()` はグレースフルシャットダウンを要求します。`Disabled` および `Passive` ポリシーでは `run` から直ちに返ります。
- `HealthCheck.active(period_ms, path)` は `1000` ms のタイムアウトを使用し、`3` 回連続で失敗すると上流を不健全としてマークし、`2` 回連続で成功すると回復させます。

## ロードバランシング（`loadbalancer`） {#load-balancing-loadbalancer}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    public upstream: Upstream,
    public health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| ポリシー | 選択ルール | 用途 |
| --- | --- | --- |
| `RoundRobin` | プールサイズを法とするアトミックカーソルで最初の健全なエントリを走査 | 均質な上流群にわたる均等な負荷分散 |
| `Random` | 呼び出し側が渡す `req_salt` からの決定論的オフセットで健全なものを走査 | 共有カーソルの競合を伴わない分散 |
| `WeightedLeastConn` | 健全なエントリ全体で `(in_flight * 1000) / max(weight, 1)` を最小化 | 混合容量のフリートや可変リクエストレイテンシ |

`LbPool.pick(req_salt)` は `entries` を指す `Maybe<Int>` を返すか、プールが空または健全なエントリがない場合は `Maybe.None` を返します。`LbPool.entry(index)` は `&UpstreamEntry` を借用します（範囲外インデックスには `Maybe.None` を返します）。リクエストをディスパッチする際に `entry.mark_acquire()` を呼び出し、完了時に `entry.mark_release()` を呼び出してください。

:::note{title="ネイティブ特殊化に関する注意"}
インタプリタ下では、エントリをマークすることで後続の重み付き選択が期待どおりに更新されます。現在、`LbPool.new` 内部の共有アトミックカウンタのネイティブ macOS AOT 特殊化にはコード生成上の制限が存在します。
:::

## サーキットブレーカ（`circuit_breaker`） {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: プローブ成功
    HalfOpen --> Open: 失敗回数がしきい値に到達
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold（格納されるが、HalfOpen は現在 1 回のプローブ成功後にクローズする）
);
```

### 失敗の分類 {#failure-classification}

`CircuitBreakerHandler` は、次の場合かつその場合に限り、呼び出しを失敗として扱います。

- 内側のハンドラが `Result.Err(e)` を返し、その `e.category().is_retryable()` が `true`（`Transient` または `Upstream`）である、または
- レスポンスステータスが `502`、`503`、または `504` である。

クライアントの `4xx` レスポンスはサーキットブレーカの失敗としてカウント**されない**ため、不正なクライアントリクエストによって他の呼び出し元のためにブレーカがトリップするのを防ぎます。Open 状態のとき、リクエストは内側のハンドラに触れることなく `WeftError.Overloaded` で即座に失敗します。

## バジェット付きリトライ層（`retry`） {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // リフィルウィンドウあたりのリトライ上限
// RetryLayer.new は max_attempts のみを受け取り、バックオフとバジェットはビルダー手順で設定します。
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **指数バックオフ**: 試行 *i*（最初のリトライは `1` から開始）は `2^i * backoff_base_ms` 待機し、`backoff_max_ms` で上限が抑えられます（既定値: ベース `50` ms、最大 `5_000` ms）。
- **リトライバジェット**: `RetryBudget` は共有アトミックカウンタ（`try_consume` / `refill`）を使用し、フリート全体の障害がリトライストームを引き起こすのを防ぎます。定期タイマータスクをスケジュールして `budget.refill()` を呼び出してください。リトライのスリープ前にバジェットが空の場合、層は直近の上流エラーを即座に返します（HTTP 503 の場合は `WeftError.UpstreamIo("upstream 503")`、記録がない場合は `WeftError.Overloaded`）。
- **べき等性**: 既定（`NonIdempotentPolicy.Disabled`）では、べき等な HTTP メソッド（`Method.is_idempotent()`）のみがリトライされ、`POST` などの非べき等メソッドは 1 回だけ転送されます。べき等性キーによるリトライを有効にするには `.with_idempotency_key_retry()`（`idempotency-key` を確認）または `.with_idempotency_header(name)` を使用してください。

## レート制限（`rate_limit`） {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` は、整数マイクロ秒算術を用いる 3 つの単一所有者（`&mut self`）レート制限アルゴリズムを提供します。

| リミッタ | コンストラクタ | セマンティクス | ユースケース |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | `capacity` まで `rate_per_s` で補充。`capacity` までのバーストを許容 | 有界バーストを伴う公平な制限（API キー） |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | キューに積まれた量を固定の `rate_per_s` で排出 | イグレスシェーピングと送信平滑化 |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | O(1) の空間および時間計算量での 2 バケット重み付きロールオーバー推定 | バーストスパイクのない厳格なウィンドウ単位クォータ |

```verum
mount core.net.proxy.rate_limit.{
    RateLimiter, RateDecision, TokenBucket, CHEAP_COST, HEAVY_COST,
};
mount core.time.instant.{Instant};

fn check_quota(bucket: &mut TokenBucket) -> Bool {
    let now = Instant.now();
    match bucket.try_admit(HEAVY_COST, now) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_retry_after) => false,
    }
}
```

:::note{title="所有権と並行性"}
`TokenBucket`、`LeakyBucket`、および `SlidingWindow` は内部にアトミック変数やロックを持たない単一所有者 `&mut self` 型です。1 つのリミッタを並行タスク間で共有する場合は `Shared<Mutex<TokenBucket>>` でラップするか、ロックフリーなアトミックトークンバケットミドルウェア層である `core.net.weft.backpressure.RateLimitLayer` を使用してください。
:::

### キー付きリミッタ（`KeyedRateLimiter`） {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` は、初回アドミッション時にキー（クライアント IP、テナント、API トークンなど）ごとに独立したリミッタを遅延生成し、[`core.collections.lru.LruCache<K, L>`](/ja/docs/stdlib/collections#caches) を介して O(1) 時間でキー数の上限を管理します。

```verum
public const DEFAULT_MAX_KEYS: Int = 65_536;

public type LimiterFactory<L> is protocol {
    fn build(&self) -> L;
};

public type KeyedRateLimiter<K: Hash + Eq, L> is {
    limiters: LruCache<K, L>,
    factory:  KeyedFactory<L>,
};
```

| メソッド | シグネチャ | 振る舞い |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | 容量 `DEFAULT_MAX_KEYS`（`65_536`）でキー付きリミッタを構築 |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | 明示的な LRU 上限でキー付きリミッタを構築（`max_keys < 1` は `1` にクランプ） |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | `dyn LimiterFactory<L>` をボックス化せずに通常のビルダー関数からキー付きリミッタを構築 |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(要 `K: Hash + Eq + Clone`、`L: RateLimiter`)* | 最近使用順を更新し、`LruCache.get_mut` 経由で既存リミッタに委譲。未見のキーには新しいリミッタを遅延生成し、`max_keys` 到達時は最も長く使われていないキーを追い出す |
| `len` / `keys` | `fn(&self) -> Int` | 現在保持されているアクティブなキー数を返す |
| `max_keys` | `fn(&self) -> Int` | 設定された LRU キー容量を返す |
| `evictions` | `fn(&self) -> UInt64` | LRU 容量超過によって追い出されたキーの累計数を返す |
| `contains_key` | `fn(&self, key: &K) -> Bool` | 最近使用順を変更せずにキーの有無を確認 |
| `remove` | `fn(&mut self, key: &K) -> Bool` | `key` を即座に削除し、存在していた場合は `true` を返す |
| `clear` | `fn(&mut self)` | `evictions()` を保持したまま、追跡中のすべてのキーを削除して LRU 順序をリセット |

```verum
mount core.net.proxy.rate_limit.{
    KeyedRateLimiter, TokenBucket, RateDecision, CHEAP_COST,
};
mount core.time.instant.{Instant};

fn make_bucket() -> TokenBucket {
    TokenBucket.new(10_u64, 5_u64)
}

fn admit_client(client_ip: Text) -> Bool {
    let mut limiter: KeyedRateLimiter<Text, TokenBucket> =
        KeyedRateLimiter.from_fn(make_bucket, 4_096);
    match limiter.try_admit(client_ip, CHEAP_COST, Instant.now()) {
        RateDecision.Admit => true,
        RateDecision.NotNow(_) => false,
    }
}
```

スタンドアロンリミッタと同様に、`KeyedRateLimiter` は単一所有者の `&mut self` 型です。並行タスク間で共有する場合は `Shared<Mutex<KeyedRateLimiter<K, L>>>` でラップしてください。

## Weft パイプラインでの合成 {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` は各レイヤーを**参照で**（`&L`）受け取り、内側から外側へハンドラをラップします。

```verum
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.handler.{Handler};
mount core.net.weft.backpressure.{RateLimitLayer, RateLimitHandler};
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer, CircuitBreakerHandler};
mount core.net.proxy.retry.{RetryLayer, RetryHandler, RetryBudget};

fn build_proxy<H: Handler<Error = core.net.weft.error.WeftError>>(
    inner: H,
) -> RetryHandler<CircuitBreakerHandler<RateLimitHandler<H>>> {
    let rate_limit = RateLimitLayer.new(1_000, 1_000);
    let breaker = CircuitBreakerLayer.new(5, 10_000, 3);
    let retry = RetryLayer.new(3)
        .with_backoff(25, 1_000)
        .with_budget(RetryBudget.new(100));

    ServiceBuilder.new(inner)
        .layer(&rate_limit)
        .layer(&breaker)
        .layer(&retry)
        .build()
}
```

レイヤーを合成する際の主なアーキテクチャ境界:

- **レート制限レイヤー vs プロトコル**: `core.net.weft.backpressure.RateLimitLayer`（`RateLimitLayer.new(rate_per_sec, burst)`）がアトミックな Weft `Layer` です。`core.net.proxy.rate_limit.RateLimiter` は `TokenBucket`、`LeakyBucket`、および `SlidingWindow` が実装するスタンドアロンの `&mut self` プロトコルです。
- **`ServiceBuilder.layer` は `&L` を借用する**: `.layer(&layer)` に渡す前に各レイヤーを変数へ束縛してください。
- **`UpstreamPool` はレイヤーではない**: `UpstreamPool` は最も内側の `Handler` 実装の内部に保持してください。ミドルウェアレイヤーはプールではなくハンドラをラップします。

## 並行性とコスト特性 {#concurrency-cost-profile}

| コンポーネント | 同期モデル | ホットパスコスト |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | 単一所有者 `&mut self`（アトミックなし） | 整数演算 + 呼び出し側供給の `Instant` |
| `KeyedRateLimiter.try_admit` | 単一所有者 `&mut self`（共有する場合は `Shared<Mutex<...>>` でラップ） | 平均 O(1) の `LruCache.get_mut` 更新 + 容量超過時の O(1) LRU エビクション |
| `RateLimitLayer` (`weft.backpressure`) | ロックフリーなアトミック CAS ループ（`AcqRel` / `Acquire`） | サブトークン単位のアトミック補充 + CAS 引き落とし |
| `CircuitBreakerLayer` | 共有アトミック（`Acquire` / `Release` / `AcqRel`） | `Closed` 時の `SystemTime.now()` 読み取り + ステートのアトミックロード |
| `RetryBudget.try_consume` | 共有 `AtomicInt`（`AcqRel` fetch-sub、アンダーフロー時復元） | リトライ試行あたり 1 回の RMW アトミック操作 |
| `UpstreamPool.acquire`（ヒット時） | `Mutex<IdlePool>` + スタックポップ | ロック取得／解放 + 単調経過時間チェック |
| `UpstreamPool.acquire`（ミス時） | ミューテックスの外側でダイヤルを実行 | OS の TCP 接続時間に依存 |
| `LbPool.pick` (`WeightedLeastConn`) | エントリごとの `AtomicInt`（`Acquire`） | O(upstreams) の線形走査 |

## 既知の制限事項 {#deferred}

| 機能 | 現在の状態 |
| --- | --- |
| Maglev / コンシステントハッシングおよび Power-of-Two-Choices | 未実装 |
| 上流接続あたりの HTTP/2 多重化 | 未実装 — `UpstreamPool` は一度に 1 本の TCP ストリームをリース |
| `UpstreamPool` 内での TLS アップグレード | 平文 TCP のみ。リースされたストリームを `core.net.tls.TlsStream` でラップすること |
| KTLS / `io_uring` ゼロコピー splice ハンドオフ | 未実装 |
| オブザーバベースのパッシブヘルスチェック | データ設定（`HealthCheck.Passive`）は存在するが、ライブトラフィックオブザーバの配線は未完了 |

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.net.proxy`（アンブレラ） | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit)（リグレッションスイートは通過；`KeyedRateLimiter.from_fn` ユニットテストはジェネリック `Hash` 推論で引き続きブロック中） |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## 関連項目 {#see-also}

- [`core.net.weft`](/ja/docs/stdlib/net/weft/overview) — 型付き HTTP サーバーおよびミドルウェアフレームワーク。
- [`core.net.weft.backpressure`](/ja/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`、アトミック `RateLimitLayer`、`LoadShedLayer`、`CoDelLayer`、および `WfqLayer`。
- [`core.net`](/ja/docs/stdlib/net) — TCP、UDP、DNS、TLS 1.3、および HTTP ベースレイヤー。
- [`core.metrics`](/ja/docs/stdlib/metrics) — プロキシテレメトリ向けのカウンタ、ゲージ、およびヒストグラム。
