---
title: "タイムアウト、リトライ、サーキットブレーカー、バルクヘッド"
description: "不安定なリモートサービスに対して優雅に失敗処理を行うためのパターン — タイムアウト、指数バックオフ、サーキットブレーカー、バルクヘッド、および有界なキー単位レートリミッター。"
locale: "ja"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/ja/docs/cookbook/resilience"
---

# レジリエンス {#resilience}

堅牢なクライアントとサービスは、次の 5 つのプリミティブを組み合わせて構成します。

- **タイムアウト（Timeout）** — 一定時間後に諦めます。
- **リトライ（Retry）** — ジッター付きバックオフ後に再試行します。
- **サーキットブレーカー（Circuit breaker）** — 不健全なアップストリームへの連続アクセスを遮断します。
- **バルクヘッド（Bulkhead）** — 障害を起こしているサブシステムを健全な部分から分離します。
- **レートリミッター（Rate limiter）** — 送信リクエストやクライアント単位のリクエスト頻度に上限を設けます。

このページでは、各プリミティブを個別に示したあと、それらを多層に積み重ねる方法を説明します。

## クイックスタート {#quick-start}

外部ネットワークへの依存なしで、Verum 組み込みのバックプレッシャーおよび適応的並行性レイヤーを直接試します：

```verum
mount core.net.weft.adaptive.{AdaptiveConcurrencyLayer};
mount core.net.weft.backpressure.{LoadShedLayer, RateLimitLayer};

fn main() {
    let limiter = RateLimitLayer.new(50, 2);
    assert(limiter.try_consume());
    assert(limiter.try_consume());
    assert(!limiter.try_consume());

    let shed = LoadShedLayer.with_retry_after(5);
    assert_eq(shed.retry_after_seconds, 5);

    let vegas = AdaptiveConcurrencyLayer.vegas(16, 4, 64);
    assert_eq(vegas.current_limit(), 16);
    print(f"resilience ok: limit={vegas.current_limit()}, retry_after={shed.retry_after_seconds}");
}
```

## 共有 HTTP シームとエラー型 {#shared-http-seam-and-error-type}

`core.context.standard` にはグローバルな `Http` コンテキストは含まれていません。アプリケーションでは通常、本番環境では `core.net.Http1Client`、テストではインメモリスタブを背後に持つ薄い `context Http` を宣言し、あわせてドメインエラーの直和型を定義します：

```verum
mount core.collections.list.{List};
mount core.net.http.{HttpError, Request, Response};

context Http {
    async fn send(req: Request) -> Result<Response, HttpError>;
}

type ServiceError is
    | Timeout
    | Deadline
    | CircuitOpen
    | Overloaded
    | Http(HttpError)
    | Status(Int)
    | Database(Text);
```

## 1. タイムアウト {#1-timeouts}

`core.net.http.Response` は返却前にボディをバッファリングするため、ペイロードの読み取り（`resp.into_body()` または `resp.body_bytes()`）は同期処理です。非同期 HTTP 呼び出し自体を `core.async.timeout` で包みます：

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.net.http.{Request};

async fn call_with_budget(url: Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    match timeout(5.secs(), Http.send(Request.get(url))).await {
        Result.Ok(Result.Ok(resp)) => {
            if resp.is_success() {
                Result.Ok(resp.into_body())
            } else {
                Result.Err(ServiceError.Status(resp.status_code().code()))
            }
        }
        Result.Ok(Result.Err(e)) => Result.Err(ServiceError.Http(e)),
        Result.Err(_)            => Result.Err(ServiceError.Timeout),
    }
}
```

`timeout(duration, future)` は、`duration` までに内部の future が完了しなかった場合にそれをキャンセルし、`Result<F.Output, TimeoutError>` を返します。キャンセルは協調的（cooperative）であり、内部の future の `.await` ポイントで発火します。

### デッドライン伝播 {#deadline-propagation}

**デッドライン（deadline）**とは、呼び出しごとの新しいタイムアウトではなく、呼び出しチェーン全体が完了しなければならない絶対時刻を指します。`Deadline` コンテキストを宣言し、`provide` 文で具象プロバイダーをバインドし、下流の呼び出しで残り時間バジェットを読み取ります：

```verum
mount core.async.{timeout};
mount core.collections.list.{List};
mount core.context.standard.{Clock, Database};
mount core.net.http.{Response};
mount core.net.weft.handler.{WeftRequest};
mount core.time.{Duration, Instant};

context Deadline {
    fn get(&self) -> Instant;
}

type FixedDeadline is {
    at: Instant,
};

implement Deadline for FixedDeadline {
    fn get(&self) -> Instant { self.at }
}

async fn handle(req: WeftRequest) -> Result<Response, ServiceError>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = FixedDeadline { at: deadline };

    let user = lookup_user(&req).await?;        // Deadline を参照
    let orders = fetch_orders(user.id).await?;  // Deadline を参照
    Result.Ok(compose(user, orders))
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, ServiceError>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(ServiceError.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(ServiceError.Deadline),
    }
}
```

`Deadline` コンテキストは 1 つのバジェットをネストした呼び出し全体に配分します。最上位のハンドラが `provide` でこれを設定し、下流のすべての呼び出し先が残余時間を尊重します。

## 2. 指数バックオフ付きリトライ {#2-retry-with-exponential-backoff}

非同期操作には、`core.async.backoff.Backoff` と `core.async.timer.sleep` を組み合わせます：

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};

async fn robust(url: &Text) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match call_with_budget(url.clone()).await {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

同期処理向けには、標準ライブラリで次も提供されています：

- `core.base.retry`: `RetryOptions<E>`、`RetryBackoff`（`None`、`Immediate`、`Linear`、`Exponential`、`ExponentialJitter`、`Jittered`）、および `retry_with_strategy(operation, options)`（さらに `retry`、`retry_jittered`、`retry_linear`、`retry_immediate`）。
- `core.async`: 同期的な `fn() -> Result<T, Text>` クロージャ向けの `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)` および `execute_with_retry_config(op, config)`。

### ジッター {#jitter}

`Backoff.exponential_full_jitter` または `Backoff.exponential_decorrelated`（同期リトライでは `RetryBackoff.ExponentialJitter`）を優先して使用してください。ジッターがないと、同じ瞬間に失敗した *N* 個のクライアントがすべて足並みを揃えてリトライし、回復中のアップストリームへの負荷を増幅させてしまいます。

### リトライ判定述語 {#retry-predicate}

リトライ回数を浪費せず恒久的な失敗を即座に失敗させるため、エラーをフィルタリングします：

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // 恒久的な 4xx / リトライ不可なステータス
        _ => false,
    }
}
```

4xx レスポンス（`429` を除く）は通常、呼び出し側の恒久的なエラーを示しているため、リトライしないでください。

## 3. サーキットブレーカー {#3-circuit-breaker}

`CircuitBreaker`（`core.async.spawn_with` で定義され `core.async` から再エクスポート）は、`is_call_allowed`、`record_success`、および `record_failure` の呼び出し時に状態機械を更新します（3 つすべてが `&mut self` を受け取ります）。タスク間で共有する場合は `Shared<Mutex<CircuitBreaker>>` でラップし、`.await` の前にロックを解放してください：

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.collections.list.{List};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Text)
    -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(ServiceError.CircuitOpen);
    }

    match call_with_budget(url.clone()).await {
        Result.Ok(v) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_success();
            Result.Ok(v)
        }
        Result.Err(e) => {
            let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
            guard.record_failure();
            Result.Err(e)
        }
    }
}
```

Weft HTTP ハンドラ向けには、`core.net.proxy.circuit_breaker.CircuitBreakerLayer` がロックフリーなアトミック実装のミドルウェアラッパーを提供しています（`CircuitBreakerLayer.new(5, 30_000, 2)` または `CircuitBreakerLayer.default()`）。

状態機械は次のとおりです。

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N 回の失敗
    Open --> HalfOpen: クールダウン経過
    HalfOpen --> Closed: 成功
    HalfOpen --> Open: 失敗
```

- **Closed**：呼び出しを通過させ、失敗すると `failure_count` をインクリメントします。
- **Open**：`reset_timeout_ms` が経過するまで、呼び出しを即座に失敗させます（fail fast）。
- **HalfOpen**：最大 `half_open_max_calls` 回の試行呼び出しを許可します。成功すれば **Closed** に戻り、失敗すれば再び **Open** に戻ります。

ブレーカーの現在の `CircuitState` と連続失敗カウンタは、`breaker.state()` および `breaker.failure_count()` を使っていつでも確認できます（設定されているしきい値を確認するには `breaker.configuration()` を使用します）。
`CircuitBreakerConfig.new(5, 30_000, 1)` は、5 回失敗すると遮断（trip）し、**HalfOpen** に遷移するまで 30 秒待機し、一度に 1 回の試行呼び出しを許可します。

## 4. バルクヘッド — 分離 {#4-bulkhead-isolation}

バルクヘッドとは、1 つの遅いサブシステムが健全なサブシステムを飢餓状態に陥らせるのを防ぐ同時実行数の上限です。非同期コードでは `core.async.semaphore.AsyncSemaphore` を使用します（スレッドをブロックする同期版は `core.sync.semaphore.Semaphore` です）：

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database, QueryResult};
mount core.net.http.{Response};
mount core.net.weft.response_ext.{resp_json};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, ServiceError>;
}

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, ServiceError>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let rows = Database.query(sql, List.new())
        .map_err(|msg| ServiceError.Database(msg))?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| ServiceError.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(resp_json(summary.to_json()))
}
```

`AsyncSemaphore` は共有状態を内部で管理しており、drop 時に許可を返却する RAII の `SemaphorePermit` を払い出します。`db_sem`（たとえば 20 許可）を `ai_sem`（たとえば 2 許可）から分離しておくことで、遅い要約呼び出しのバーストが発生してもデータベースの同時実行性が枯渇するのを防げます。

## 5. レートリミッター {#5-rate-limiter}

`RateLimiter`（`core.net.proxy.rate_limit`）は、`RateDecision` を返す単一の同期メソッドを持つプロトコルです：

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### 単一キートークンバケット、リーキーバケット、スライディングウィンドウ {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` は第 1 引数にバースト許容量、第 2 引数に補充レートを受け取るため、「バースト 10 で 100/秒」は `TokenBucket.new(10_u64, 100_u64)` となります：

```verum
mount core.async.timer.{sleep};
mount core.net.http.{Request, Response};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

async fn outbound(req: Request, limiter: &mut TokenBucket)
    -> Result<Response, ServiceError>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await.map_err(ServiceError.Http),
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // 呼び出し側がペーシング方針を選択
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` はタスクをブロックしたりパークしたりしません。バケットが空のときは `RateDecision.NotNow(Duration)` を返すため、スリープするか、負荷を間引くか、HTTP `429` を返すかを呼び出し側が決定できます。非同期タスク間で共有する場合は、`Shared<Mutex<TokenBucket>>` でリミッターを保護し、`sleep(wait).await` の前にロックを解放してください。

`LeakyBucket.new(capacity, rate_per_s)` は出力を一定の排出レートに平滑化し、`SlidingWindow.new(limit, window_ms)` は `limit` を超えるバーストを許さない厳格な 2 バケット方式のスライディングウィンドウ上限を適用します。

### `KeyedRateLimiter` による有界なキー単位レート制限 {#bounded-per-key-rate-limiting-with-keyedratelimiter}

IP アドレスごと、ユーザーごと、または API キーごとのクォータには、`KeyedRateLimiter<K, L>`（`core.net.proxy.rate_limit`）がキーごとにリミッターを遅延生成し、O(1) の LRU キャッシュ（`DEFAULT_MAX_KEYS = 65_536`）によってメモリ使用量に上限を設けます。

構築には、プレーンなビルダー関数を使う `KeyedRateLimiter.from_fn(builder, max_keys)`、またはボックス化された `Heap<dyn LimiterFactory<L>>` を使う `KeyedRateLimiter.new(factory)` / `KeyedRateLimiter.with_max_keys(factory, max_keys)` のいずれかを使用します：

```verum
mount core.net.proxy.rate_limit.{
    CHEAP_COST, KeyedRateLimiter, RateDecision, TokenBucket,
};
mount core.time.{Instant};

fn build_tenant_limiter() -> KeyedRateLimiter<Text, TokenBucket> {
    KeyedRateLimiter.from_fn(
        || TokenBucket.new(20_u64, 100_u64),
        4_096,
    )
}

fn admit_tenant(
    limiters: &mut KeyedRateLimiter<Text, TokenBucket>,
    tenant_id: Text,
) -> RateDecision {
    limiters.try_admit(tenant_id, CHEAP_COST, Instant.now())
}
```

アクティブなキーテーブルの参照と管理には以下を使用します：

| メソッド | 用途 |
| --- | --- |
| `try_admit(key, cost, now)` | `key` を許可または拒否します。必要に応じてリミッターを遅延構築し、満杯のときは最も最近使われていないキーを退避します。 |
| `keys()` / `len()` | 現在追跡中のキー数。 |
| `max_keys()` | 設定された LRU 容量上限（`DEFAULT_MAX_KEYS` は `65_536`）。 |
| `evictions()` | LRU 容量圧力によって退避されたキーの累計 `UInt64` カウント。 |
| `contains_key(&key)` | `key` が現在キャッシュされているかを確認します。 |
| `remove(&key)` / `clear()` | 単一のキーを明示的に削除するか、キャッシュをリセットします（`evictions()` は保持されます）。 |

## フルスタック — すべての組み合わせ {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.collections.list.{List};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Text,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<List<Byte>, ServiceError>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 5.secs())
        .with_max_attempts(3);

    loop {
        // リトライを含む各試行に対してレート制限を適用
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // サーキットブレーカーで保護された呼び出しを試行ごとのタイムアウトで包む
        let attempt = match timeout(10.secs(), call_breaker(breaker, url)).await {
            Result.Ok(res) => res,
            Result.Err(_)  => Result.Err(ServiceError.Timeout),
        };

        match attempt {
            Result.Ok(bytes) => return Result.Ok(bytes),
            Result.Err(err) if !is_transient(&err) => return Result.Err(err),
            Result.Err(err) => match backoff.next_delay() {
                Maybe.Some(wait) => sleep(wait).await,
                Maybe.None       => return Result.Err(err),
            },
        }
    }
}
```

内側から外側への順序は **サーキットブレーカー → 試行ごとのタイムアウト → リトライ → レート制限** です。各試行でレートリミッターを確認することで、リトライの嵐が発生しても送信バジェット内に収められます。各試行を `timeout` で包むことで試行ごとに独自の時間バジェットを与えられます。エンドツーエンドで単一のデッドラインが必要な場合は、`loop` 全体を `timeout` で包んでください。

## キャンセルとの協調 {#cancellation-plays-nicely}

これら 5 つのプリミティブはすべて、構造化キャンセルと協調して動作します：

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// タイムアウト時: 両方の呼び出しが次の .await ポイントでクリーンにキャンセルされます。
```

## 可観測性 {#observability}

レジリエンスのテレメトリは、標準の `Metrics` コンテキスト（`core.context.standard.Metrics`）を通じて出力します：

```verum
mount core.async.{CircuitBreaker, CircuitState};
mount core.context.standard.{Metrics};

fn report_breaker(breaker: &CircuitBreaker)
    using [Metrics]
{
    let state_code = match breaker.state {
        CircuitState.Closed   => 0.0,
        CircuitState.Open     => 1.0,
        CircuitState.HalfOpen => 2.0,
    };
    Metrics.gauge("upstream.breaker.state", state_code);
    Metrics.gauge("upstream.breaker.failures", breaker.failure_count as Float);
}
```

`try_admit` が `RateDecision.NotNow(_)` を返したときやリトライが発火したときにカウンタをインクリメントし（`Metrics.increment("upstream.rate_limited")`）、`KeyedRateLimiter` の `limiters.evictions()` を監視してカーディナリティ飽和を早期に検知してください。[`stdlib/context`](/ja/docs/stdlib/context) を参照してください。

## レジリエンスコードのテスト {#testing-resilience-code}

実際のネットワーク通信を行わずに、単体テストでブレーカーの状態遷移を決定的に検証できます：

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig, CircuitState};

@test
fn breaker_trips_after_five_failures() {
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(5, 30_000, 1));

    for _ in 0..5 {
        assert(breaker.is_call_allowed());
        breaker.record_failure();
    }

    assert(breaker.state is CircuitState.Open);
    assert(!breaker.is_call_allowed());
}
```

エンドツーエンドの非同期テストでは、`provide Clock = mock_clock, Http = mock_http { ... }`（文ブロック形式）で `Clock` と `Http` のスタブ実装をインストールすることで、実時間スリープなしでデッドラインや障害モードを決定的に再現できます。

## 関連項目 {#see-also}

- **[`stdlib/async`](/ja/docs/stdlib/async)** — `timeout`、`AsyncSemaphore`、`Backoff`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — 実際のリクエストでのリトライ。
- **[HTTP サーバー](/ja/docs/cookbook/http-server)** — サーバー側のバックプレッシャーとミドルウェアレイヤー。
- **[TCP](/ja/docs/cookbook/tcp)** — より低レベルなソケットのレジリエンス。
- **[スケジューラ](/ja/docs/cookbook/scheduler)** — タスクレベルでのバルクヘッド合成。
- **[パフォーマンス](/ja/docs/guides/performance)** — レジリエンスとテールレイテンシの関係。
