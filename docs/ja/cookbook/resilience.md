---
title: "タイムアウト、リトライ、サーキットブレーカー、バルクヘッド"
description: "不安定なリモートサービスに対して優雅に失敗処理を行うためのパターン。"
locale: "ja"
canonicalId: "cookbook/resilience"
canonicalSha256: "c79903022301d445"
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
async fn call_with_budget(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    match timeout(5.secs(), Http.get(url)).await {
        Result.Ok(resp) => resp.body().await.map_err(Error.from),
        Result.Err(_)   => Result.Err(Error.Timeout),
    }
}
```

`timeout(duration, future)` は、`duration` 以内に完了しなかった場合、内部の future をキャンセルします。このキャンセルは協調的（cooperative）であり、内部の future 自身の `.await` ポイントでキャンセルが発火します。

### デッドラインの伝播 {#deadline-propagation}

**デッドライン（deadline）** とは、呼び出しごとに新規設定されるタイムアウトではなく、処理が完了しなければならない絶対時刻のことです。RPC チェーンで役立ちます。

```verum
async fn handle(req: Request) -> Response
    using [Database, Clock]
{
    let deadline = Clock.now() + Duration.from_header(&req.headers)
        .unwrap_or(3.secs());

    provide Deadline = deadline in {
        let user = lookup_user(req.id).await?;      // デッドラインを参照する
        let orders = fetch_orders(user.id).await?;  // デッドラインを参照する
        compose(user, orders)
    }
}

async fn fetch_orders(uid: UserId) -> List<Order>
    using [Database, Deadline]
{
    let remaining = Deadline.get() - Clock.now();
    if remaining <= Duration.ZERO {
        return Result.Err(Error.Deadline);
    }
    timeout(remaining, query_orders(uid)).await?
}
```

`Deadline` コンテキストは、ネストされた呼び出し全体にわたって単一の時間バジェットを配分します。最も外側の呼び出しがデッドラインを設定し、内部のすべての呼び出しがそれを遵守します。

## 2. 指数バックオフ付きリトライ {#2-retry-with-exponential-backoff}

```verum
async fn robust(url: &Url) -> Result<Bytes, Error>
    using [Http]
{
    execute_with_retry_config(
        || async { Http.get(url).await?.body().await },
        RetryConfig {
            max_attempts: 5,
            initial_backoff_ms: 200,
            max_backoff_ms: 10_000,
            backoff_factor: 2.0,
            jitter: true,
            retry_on: |e| matches_transient_error(e),
        },
    ).await
}
```

### ジッター {#jitter}

`jitter: true` を設定してください。ジッターがないと、同じ瞬間に失敗した *N* 個のクライアントがすべて同じ瞬間にリトライし、サーバーに負荷を集中させてしまいます。ジッターを有効にすると、各クライアントはウィンドウ内のランダムな時刻にリトライします。

### リトライ判定述語 {#retry-predicate}

`retry_on` を使うと、どのエラーをリトライ対象とするかを選択できます。一般的な形は次のとおりです。

```verum
fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Network(NetworkError.TemporaryFailure) => true,
        Error.Http(HttpError.Status(503 | 504 | 429)) => true,
        Error.Http(HttpError.Status(_)) => false,     // 恒久的なエラー
        _ => false,
    }
}
```

4xx（429 を除く）は通常、呼び出し側の恒久的なバグを示しているため、リトライしないでください。

## 3. サーキットブレーカー {#3-circuit-breaker}

```verum
let breaker = Shared.new(CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold: 5,
    reset_timeout_ms: 30_000,
    half_open_max_calls: 1,
}));

async fn call_breaker(b: &CircuitBreaker, url: &Url)
    -> Result<Bytes, Error>
    using [Http]
{
    if !b.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match Http.get(url).await {
        Result.Ok(r)  => {
            match r.body().await {
                Result.Ok(v)  => { b.record_success(); Result.Ok(v) }
                Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
            }
        }
        Result.Err(e) => { b.record_failure(); Result.Err(Error.from(e)) }
    }
}
```

状態機械は次のとおりです。

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N 回の失敗
    Open --> HalfOpen: クールダウン経過
    HalfOpen --> Closed: 成功
    HalfOpen --> Open: 失敗
```

- **Closed**：呼び出しを通過させ、失敗するとカウンターをインクリメントします。
- **Open**：呼び出しを即座に失敗させ（fail fast）、定期的にクールダウン期間を設けます。
- **HalfOpen**：限定的な試行呼び出しを行います。成功すれば Closed に戻り、いずれかが失敗すれば再び Open に戻ります。

しきい値は SLO に合わせて調整してください。`reset_timeout_ms: 30_000` に対して `failure_threshold: 5` を設定すると、「30 秒以内に 5 回失敗するとブレーカーが遮断（trip）する」という意味になります。

## 4. バルクヘッド — 分離 {#4-bulkhead-isolation}

バルクヘッドとは、1 つのサブシステムがすべてのリソースを消費し尽くすのを防ぐ同時実行数の上限です。

```verum
let db_sem = Shared.new(Semaphore.new(20));    // 同時実行中の DB 呼び出しは最大 20 件
let ai_sem = Shared.new(Semaphore.new(2));     // AI 呼び出しは最大 2 件（高コスト）

async fn handle_request(req: Request) -> Response
    using [Database, AiClient]
{
    let db_permit = db_sem.acquire().await;
    let rows = Database.query(&req, List.new()).await?;
    drop(db_permit);

    let ai_permit = ai_sem.acquire().await;
    let summary = AiClient.summarise(&rows).await?;
    drop(ai_permit);

    Response.new(summary)
}
```

`ai_sem` がなければ、AI 呼び出しのバーストによってすべてのタスクスロットが消費され、データベースハンドラが飢餓状態に陥る可能性があります。これを導入することで、AI 呼び出しはキューで待機し、DB 側は応答性を維持できます。

## 5. レートリミッター {#5-rate-limiter}

`RateLimiter` は単一の同期メソッドを持つ **プロトコル** であり、提供されている実装は具象型です。

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` において `capacity` はバースト許容量を表すため、「バースト 10 で 100/秒」は `TokenBucket.new(10, 100)` となります。

```verum
let mut limiter = TokenBucket.new(10, 100);

async fn outbound(req: &Request, limiter: &mut TokenBucket)
    -> Result<Response, Error>
    using [Http]
{
    match limiter.try_admit(1, Instant.now()) {
        RateDecision.Admit       => Http.send(req).await,
        RateDecision.NotNow(wait) => {
            sleep(wait).await;          // 呼び出し側独自のペーシング方針
            Http.send(req).await
        }
    }
}
```

**待機処理は呼び出し側が記述するものであり、この違いを知っておくことは重要です。** `try_admit` は許可・不許可を **判定するだけ** であり、キューイング、ブロック、または await は行いません。次のトークンが利用可能になるまでの時間 `NotNow(Duration)` を返すため、呼び出し側がスリープするか、リクエストを間引くか、即座に失敗させるかを選択します。このページでは以前 `limiter.acquire(1).await` を紹介しており、タスクを自動的に待機させるリミッターがあるかのように記していましたが、そのようなメソッドは存在せず、それに沿って書かれたコードはコンパイルもペーシングも行われません。

同じプロトコルを実装する型として、厳密なペーシング向けの `LeakyBucket.new(capacity, rate_per_s)` や固定ウィンドウ計測向けの `SlidingWindow.new(limit, window_ms)` があり、`KeyedRateLimiter` はこれらのいずれかをキー単位でラップします。

## フルスタック — すべての組み合わせ {#the-full-stack-composing-everything}

```verum
async fn resilient_call(url: &Url, b: &CircuitBreaker, limiter: &RateLimiter)
    -> Result<Bytes, Error>
    using [Http]
{
    limiter.acquire(1).await;                            // レート制限
    timeout(10.secs(),                                // 全体のデッドライン
        execute_with_retry_config(
            || call_breaker(b, url),                    // リトライ + ブレーカー
            RetryConfig.exponential(3, 200.millis())),
    ).await?
}
```

内側から外側への順序は **レート制限 → ブレーカー → リトライ → タイムアウト** です。リトライの嵐が発生した場合でもスロットリングが効くように、レートリミッターを最も外側に配置しています。タイムアウトはリトライスタックの内側に配置されており（各試行が独自の時間バジェットを持ちます）、リトライ全体を横断するグローバルなバジェットにしたい場合は順序を入れ替えてください。

## キャンセルとの協調 {#cancellation-plays-nicely}

これら 5 つのプリミティブはすべて、Verum の構造化キャンセルと協調して動作します。

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// タイムアウト時: 両方の呼び出しがキャンセルされ、ブレーカーとリトライはキャンセルを遵守して即座に返却します。
```

## 可観測性 {#observability}

各プリミティブはメトリクスを公開しています。

```verum
let metrics = breaker.metrics();
print(f"state: {metrics.state}");            // Closed | Open | HalfOpen
print(f"failure count: {metrics.failures}");
print(f"last trip: {metrics.last_trip_at}");

let rl_metrics = limiter.metrics();
print(f"throttled: {rl_metrics.throttled_count}");
```

ダッシュボード用に、これらを `Metrics` コンテキストへルーティングしてください（[`stdlib/sys`](/ja/docs/stdlib/sys) を参照）。

## レジリエンスコードのテスト {#testing-resilience-code}

`FakeClock` と注入可能な `Http` モックを組み合わせて使用します。

```verum
@test
async fn breaker_trips_after_five_failures() {
    let mut mock_http = MockHttp.new()
        .on_get(url, || Result.Err(HttpError.Timeout));
    let breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 5, ..Default.default()
    });

    provide Http = mock_http in {
        for _ in 0..5 {
            let _ = call_breaker(&breaker, &url).await;
        }
        assert(!breaker.is_call_allowed());
    }
}
```

## 関連項目 {#see-also}

- **[`stdlib/async`](/ja/docs/stdlib/async)** — `timeout`、`RateLimiter`、`CircuitBreaker`、`execute_with_retry_config`。
- **[HTTP クライアント](/ja/docs/cookbook/http-client)** — 実際のリクエストでのリトライ。
- **[TCP](/ja/docs/cookbook/tcp)** — より低レベルなソケットのレジリエンス。
- **[スケジューラ](/ja/docs/cookbook/scheduler)** — タスクレベルでのバルクヘッド合成。
- **[パフォーマンス](/ja/docs/guides/performance)** — レジリエンスとテールレイテンシの関係。
