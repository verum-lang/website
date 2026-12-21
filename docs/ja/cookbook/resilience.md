---
title: "タイムアウト、リトライ、サーキットブレーカー、バルクヘッド"
description: "不安定なリモートサービスに対して優雅に失敗処理を行うためのパターン。"
locale: "ja"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/ja/docs/cookbook/resilience"
---

# レジリエンス {#resilience}

堅牢なクライアントは、次の 5 つのプリミティブを組み合わせて構成します。

- **タイムアウト（Timeout）** — 一定時間後に諦めます。
- **リトライ（Retry）** — バックオフ後に再試行します。
- **サーキットブレーカー（Circuit breaker）** — 不健全なサービスへの連続アクセスを遮断します。
- **バルクヘッド（Bulkhead）** — 障害を起こしているサブシステムを健全な部分から分離します。
- **レートリミッター（Rate limiter）** — 送信リクエストの頻度に上限を設けます。

このページでは、それぞれを個別に示したあと、それらを多層に積み重ねる方法を説明します。

## 1. タイムアウト {#1-timeouts}

```verum
mount core.async.{timeout};
mount core.net.http.{HttpError, Response};
mount core.net.url.{Url};

async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(Result.Ok(resp)) => resp.body().await.map_err(Error.from),
        Result.Ok(Result.Err(e))   => Result.Err(Error.from(e)),
        Result.Err(_)              => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` は、`duration` 以内に完了しなかった場合、内部の future をキャンセルして `Result<F.Output, TimeoutError>` を返します。このキャンセルは協調的（cooperative）であり、内部の future 自身の `.await` ポイントでキャンセルが発火します。

### デッドラインの伝播 {#deadline-propagation}

**デッドライン（deadline）** とは、呼び出しごとに新規設定されるタイムアウトではなく、呼び出しチェーン全体が完了しなければならない絶対時刻のことです。RPC チェーンで役立ちます。

```verum
mount core.async.{timeout};
mount core.context.standard.{Clock, Database};
mount core.time.{Duration, Instant};

context Deadline {
    fn get() -> Instant;
}

async fn handle(req: Request) -> Result<Response, Error>
    using [Database, Clock]
{
    let budget = parse_timeout_header(&req.headers).unwrap_or(3.secs());
    let deadline = Clock.now() + budget;

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // デッドラインを参照する
        let orders = fetch_orders(user.id).await?;  // デッドラインを参照する
        Result.Ok(compose(user, orders))
    }
}

async fn fetch_orders(uid: UserId) -> Result<List<Order>, Error>
    using [Database, Clock, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.zero() {
        return Result.Err(Error.Deadline);
    }
    match timeout(remaining, query_orders(uid)).await {
        Result.Ok(res) => res,
        Result.Err(_)  => Result.Err(Error.Deadline),
    }
}
```

`Deadline` コンテキストは、ネストされた呼び出し全体にわたって単一の時間バジェットを配分します。最も外側の呼び出しがデッドラインを設定し、内部のすべての呼び出しがそれを遵守します。

## 2. 指数バックオフ付きリトライ {#2-retry-with-exponential-backoff}

非同期処理には、`core.async.backoff.Backoff` と `core.async.timer.sleep` を組み合わせて使用します：

```verum
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};

async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    let mut backoff = Backoff.exponential_full_jitter(200.millis(), 10.secs())
        .with_max_attempts(5);

    loop {
        match fetch_body(url).await {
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

`Backoff.exponential_full_jitter` または `Backoff.exponential_decorrelated`（同期リトライでは `RetryBackoff.ExponentialJitter`）を優先して使用してください。ジッターがないと、同じ瞬間に失敗した *N* 個のクライアントがすべて同じ瞬間にリトライし、サーバーに負荷を集中させてしまいます。ジッターを使うことで、各クライアントはウィンドウ内にリトライを分散できます。

### リトライ判定述語 {#retry-predicate}

リトライ回数を浪費せず恒久的な失敗を即座に失敗させるため、エラーをフィルタリングします：

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // 恒久的な 4xx / リトライ不可なステータス
        _ => false,
    }
}
```

4xx レスポンス（429 を除く）は通常、呼び出し側の恒久的なバグを示しているため、リトライしないでください。

## 3. サーキットブレーカー {#3-circuit-breaker}

`CircuitBreaker`（`core.async.spawn_with` で定義され `core.async` から再エクスポート）は、`is_call_allowed`、`record_success`、および `record_failure` の呼び出し時に状態機械を更新します（3 つすべてが `&mut self` を受け取ります）。タスク間で共有する場合は `Shared<Mutex<CircuitBreaker>>` でラップし、`.await` の前にロックを解放してください：

```verum
mount core.async.{CircuitBreaker, CircuitBreakerConfig};
mount core.sync.{Mutex};

let breaker = Shared.new(Mutex.new(CircuitBreaker.new(
    CircuitBreakerConfig.new(5, 30_000, 1),
)));

async fn call_breaker(b: &Mutex<CircuitBreaker>, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    let allowed = {
        let mut guard = b.lock().unwrap_or_else(|p| p.into_inner());
        guard.is_call_allowed()
    };
    if !allowed {
        return Result.Err(Error.CircuitOpen);
    }

    match fetch_body(url).await {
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

しきい値は SLO に合わせて調整してください。`CircuitBreakerConfig.new(5, 30_000, 1)` は、5 回失敗すると遮断（trip）し、**HalfOpen** に遷移するまで 30 秒待機し、一度に 1 回の試行呼び出しを許可します。

## 4. バルクヘッド — 分離 {#4-bulkhead-isolation}

バルクヘッドとは、1 つのサブシステムがすべてのリソースを消費し尽くすのを防ぐ同時実行数の上限です。非同期コードでは `core.async.semaphore.AsyncSemaphore` を使用します（スレッドをブロックする同期版は `core.sync.semaphore.Semaphore` です）：

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // 同時実行中の DB 呼び出しは最大 20 件
let ai_sem = AsyncSemaphore.new(2);     // AI 呼び出しは最大 2 件（高コスト）

async fn handle_request(
    sql: Text,
    db_sem: &AsyncSemaphore,
    ai_sem: &AsyncSemaphore,
) -> Result<Response, Error>
    using [Database, Summarizer]
{
    let db_permit = db_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let rows = Database.query(sql, List.new()).map_err(Error.from)?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await.map_err(|_| Error.Overloaded)?;
    let summary = Summarizer.summarise(&rows).await?;
    drop(ai_permit);

    Result.Ok(Response.new(summary))
}
```

`AsyncSemaphore` は共有状態を内部で管理しており、drop 時に許可を返却する RAII の `SemaphorePermit` を払い出します。`ai_sem` がなければ、遅い要約呼び出しのバーストによってデータベースハンドラが飢餓状態に陥る可能性があります。これを導入することで、超過した呼び出しは許可を待機し、データベース側は応答性を維持できます。

## 5. レートリミッター {#5-rate-limiter}

`RateLimiter` は単一の同期メソッドを持つプロトコルであり、標準ライブラリは `core.net.proxy.rate_limit` に具象実装を提供しています：

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` は第 1 引数にバースト許容量、第 2 引数に補充レートを受け取るため、「バースト 10 で 100/秒」は `TokenBucket.new(10_u64, 100_u64)` となります：

```verum
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.time.{Instant};

let mut limiter = TokenBucket.new(10_u64, 100_u64);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1_u64, Instant.now()) {
        RateDecision.Admit        => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // 呼び出し側がペーシング方針を選択
            Http.send(req).await
        }
    }
}
```

`try_admit` は純粋な判定のみを行い、ブロック、キューイング、タスクのパークは一切行いません。バケットが空のときは、次のトークンが利用可能になるまでの時間を示す `RateDecision.NotNow(Duration)` を返すため、スリープするか、負荷を間引くか、HTTP 429 で即座に失敗させるかを呼び出し側で選択できます。非同期タスク間で共有する場合は、`Shared<Mutex<TokenBucket>>` でリミッターを保護し、`sleep(wait).await` の前にロックを解放してください。

同じプロトコルを実装する型として、出力平滑化向けの `LeakyBucket.new(capacity, rate_per_s)` やスライディングウィンドウ計測向けの `SlidingWindow.new(limit, window_ms)` があり、`KeyedRateLimiter` はキーごとにリミッターを振り分けます。

## フルスタック — すべての組み合わせ {#the-full-stack-composing-everything}

```verum
mount core.async.{CircuitBreaker, timeout};
mount core.async.backoff.{Backoff};
mount core.async.timer.{sleep};
mount core.net.proxy.rate_limit.{RateDecision, TokenBucket};
mount core.sync.{Mutex};
mount core.time.{Instant};

async fn resilient_call(
    url: &Url,
    breaker: &Mutex<CircuitBreaker>,
    limiter: &Mutex<TokenBucket>,
) -> Result<Bytes, Error>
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
            Result.Err(_)  => Result.Err(Error.Timeout),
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

内側から外側への順序は **サーキットブレーカー → 試行ごとのタイムアウト → リトライ → レート制限** です。各試行でレートリミッターを確認することで、リトライの嵐が発生しても送信バジェット内に収められます。各試行を `timeout` で包むことで試行ごとに独自の時間バジェットを与えられます。エンドツーエンドで単一のデッドラインが必要な場合は、代わりに `loop` 全体を `timeout` で包んでください。

## キャンセルとの協調 {#cancellation-plays-nicely}

これら 5 つのプリミティブはすべて、Verum の構造化キャンセルと協調して動作します。

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// タイムアウト時: 両方の呼び出しがキャンセルされ、sleep・タイムアウト・リトライは
// 次の .await ポイントでキャンセルを遵守します。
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

`try_admit` が `RateDecision.NotNow(_)` を返したときやリトライが発火したときにカウンタをインクリメントし（`Metrics.increment("upstream.rate_limited")`）、`Metrics` をダッシュボードエクスポータへルーティングしてください（[`stdlib/context`](/ja/docs/stdlib/context) を参照）。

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

エンドツーエンドの非同期テストでは、`provide ... in { ... }` を通じて `Clock` と `Http` のスタブ実装を注入することで、実時間スリープなしでデッドラインや障害モードを再現できます。

## 関連項目 {#see-also}

- **[`stdlib/async`](/ja/docs/stdlib/async)** — `timeout`、`AsyncSemaphore`、`Backoff`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — 実際のリクエストでのリトライ。
- **[TCP](/ja/docs/cookbook/tcp)** — より低レベルなソケットのレジリエンス。
- **[スケジューラ](/ja/docs/cookbook/scheduler)** — タスクレベルでのバルクヘッド合成。
- **[パフォーマンス](/ja/docs/guides/performance)** — レジリエンスとテールレイテンシの関係。
