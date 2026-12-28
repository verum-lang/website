---
title: "Thời gian chờ, thử lại, cầu dao ngắt mạch, vách ngăn"
description: "Các mẫu thiết kế xử lý lỗi mượt mà khi làm việc với dịch vụ từ xa không ổn định — thời gian chờ, chờ giãn dần theo hàm mũ, cầu dao ngắt mạch, vách ngăn và bộ giới hạn tốc độ có giới hạn theo khóa."
locale: "vi"
canonicalId: "cookbook/resilience"
canonicalSha256: "ab736159ac2d06cd"
slug: "/vi/docs/cookbook/resilience"
---

# Khả năng phục hồi {#resilience}

Năm thành phần nguyên thủy kết hợp với nhau để tạo nên các client và dịch vụ bền bỉ:

- **Timeout (Thời gian chờ)** — bỏ cuộc khi quá lâu.
- **Retry (Thử lại)** — thử lại sau một khoảng chờ giãn dần kèm jitter.
- **Circuit breaker (Cầu dao ngắt mạch)** — ngừng dồn tải vào một dịch vụ thượng nguồn đang gặp sự cố.
- **Bulkhead (Vách ngăn)** — cô lập các phân hệ đang lỗi khỏi các phân hệ khỏe mạnh.
- **Rate limiter (Bộ giới hạn tốc độ)** — giới hạn tần suất yêu cầu gửi đi hoặc theo từng client.

Trang này trình bày từng thành phần riêng lẻ và sau đó là cách xếp chồng chúng lại với nhau.

## Bắt đầu nhanh {#quick-start}

Sử dụng trực tiếp các tầng áp lực ngược (backpressure) và đồng thời thích ứng
(adaptive-concurrency) tích hợp sẵn của Verum mà không cần phụ thuộc mạng bên ngoài:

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

## Đường nối HTTP và kiểu lỗi dùng chung {#shared-http-seam-and-error-type}

`core.context.standard` không cung cấp sẵn một ngữ cảnh `Http` toàn cục; các ứng dụng thường khai báo một `context Http` mỏng được hậu thuẫn bởi `core.net.Http1Client` trong môi trường chạy thật và một bản giả lập trong bộ nhớ khi kiểm thử, đi kèm với một kiểu tổng lỗi miền nghiệp vụ:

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

## 1. Thời gian chờ {#1-timeouts}

`core.net.http.Response` đệm toàn bộ phần thân trước khi trả về, nên việc đọc dữ liệu tải (`resp.into_body()` hoặc `resp.body_bytes()`) là đồng bộ. Hãy bọc chính lời gọi HTTP bất đồng bộ trong `core.async.timeout`:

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

`timeout(duration, future)` hủy bỏ future bên trong nếu nó chưa hoàn tất sau khoảng `duration` và trả về `Result<F.Output, TimeoutError>`. Cơ chế hủy mang tính hợp tác — nó kích hoạt tại các điểm `.await` của future bên trong.

### Lan truyền hạn chót {#deadline-propagation}

**Hạn chót (deadline)** là mốc thời gian tuyệt đối mà toàn bộ chuỗi lời gọi phải hoàn tất trước đó, thay vì cấp một khoảng thời gian chờ mới cho từng lời gọi. Hãy khai báo ngữ cảnh `Deadline`, gắn một trình cung cấp cụ thể qua câu lệnh `provide`, và đọc phần ngân sách thời gian còn lại ở các lời gọi phía dưới:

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

    let user = lookup_user(&req).await?;        // quan sát Deadline
    let orders = fetch_orders(user.id).await?;  // quan sát Deadline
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

Ngữ cảnh `Deadline` phân bổ một ngân sách thời gian duy nhất xuyên suốt các lời gọi lồng nhau: bộ xử lý ngoài cùng thiết lập nó bằng `provide`, và mọi hàm được gọi phía dưới đều tuân thủ phần thời gian còn lại.

## 2. Thử lại với thời gian chờ giãn dần theo hàm mũ {#2-retry-with-exponential-backoff}

Đối với các thao tác bất đồng bộ, hãy kết hợp `core.async.backoff.Backoff` với `core.async.timer.sleep`:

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

Đối với các thao tác đồng bộ, thư viện chuẩn còn cung cấp:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`, `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), và `retry_with_strategy(operation, options)` (cùng với `retry`, `retry_jittered`, `retry_linear`, và `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)` và `execute_with_retry_config(op, config)` dành cho các closure đồng bộ `fn() -> Result<T, Text>`.

### Jitter (Nhiễu ngẫu nhiên) {#jitter}

Hãy ưu tiên `Backoff.exponential_full_jitter` hoặc `Backoff.exponential_decorrelated` (hoặc `RetryBackoff.ExponentialJitter` cho thử lại đồng bộ). Nếu không có jitter, *N* client gặp lỗi tại cùng một thời điểm sẽ đồng loạt thử lại theo nhịp, khuếch đại tải lên một dịch vụ thượng nguồn đang hồi phục.

### Vị từ thử lại {#retry-predicate}

Hãy lọc các lỗi để những lỗi vĩnh viễn thất bại ngay lập tức thay vì đốt cháy các lượt thử lại:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &ServiceError) -> Bool {
    match e {
        ServiceError.Timeout => true,
        ServiceError.Http(HttpError.Timeout) => true,
        ServiceError.Http(HttpError.ConnectionFailed(_)) => true,
        ServiceError.Http(HttpError.IoFailure(_)) => true,
        ServiceError.Status(429 | 502 | 503 | 504) => true,
        ServiceError.Status(_) => false,     // lỗi 4xx vĩnh viễn / mã trạng thái không thể thử lại
        _ => false,
    }
}
```

Các phản hồi 4xx (trừ `429`) thường biểu thị lỗi vĩnh viễn từ phía bên gọi; đừng thử lại chúng.

## 3. Cầu dao ngắt mạch {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, được tái xuất từ `core.async`) thay đổi máy trạng thái của nó trên `is_call_allowed`, `record_success`, và `record_failure` (cả ba đều nhận `&mut self`). Hãy bọc nó trong `Shared<Mutex<CircuitBreaker>>` khi chia sẻ giữa nhiều tác vụ, và nhả khóa trước bất kỳ điểm `.await` nào:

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

Đối với các bộ xử lý HTTP của Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer` cung cấp một lớp bọc middleware nguyên tử không khóa (`CircuitBreakerLayer.new(5, 30_000, 2)` hoặc `CircuitBreakerLayer.default()`).

Máy trạng thái:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N lần lỗi
    Open --> HalfOpen: hết thời gian chờ
    HalfOpen --> Closed: thành công
    HalfOpen --> Open: thất bại
```

- **Closed (Đóng)**: các lời gọi đi qua bình thường; lỗi làm tăng `failure_count`.
- **Open (Mở)**: các lời gọi thất bại nhanh cho đến khi hết khoảng thời gian `reset_timeout_ms`.
- **HalfOpen (Nửa mở)**: tối đa `half_open_max_calls` lời gọi thử nghiệm được cho phép đi qua; một lần thành công sẽ đưa về **Closed**, trong khi bất kỳ lỗi nào đều ngắt trở lại **Open**.

Kiểm tra `CircuitState` hiện tại của cầu dao ngắt mạch và bộ đếm lỗi liên tiếp
bất cứ lúc nào thông qua `breaker.state()` và `breaker.failure_count()` (hoặc kiểm tra
các ngưỡng đã cấu hình của nó thông qua `breaker.configuration()`).
`CircuitBreakerConfig.new(5, 30_000, 1)` ngắt mạch sau năm lần lỗi, chờ 30 giây trước khi chuyển sang **HalfOpen**, và cho phép một lời gọi thử nghiệm tại một thời điểm.

## 4. Vách ngăn — cô lập {#4-bulkhead-isolation}

Vách ngăn (bulkhead) là một giới hạn đồng thời giúp ngăn một phân hệ chậm làm cạn kiệt tài nguyên của các phân hệ khỏe mạnh. Hãy dùng `core.async.semaphore.AsyncSemaphore` trong mã bất đồng bộ (`core.sync.semaphore.Semaphore` là đối ứng chặn luồng):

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

`AsyncSemaphore` tự quản lý trạng thái dùng chung bên trong và cấp ra một `SemaphorePermit` theo cơ chế RAII để tự động giải phóng khi bị hủy (`drop`). Việc tách biệt `db_sem` (ví dụ 20 giấy phép) khỏi `ai_sem` (ví dụ 2 giấy phép) bảo đảm một đợt bùng phát các lời gọi tóm tắt chậm không thể làm cạn kiệt mức độ đồng thời của cơ sở dữ liệu.

## 5. Bộ giới hạn tốc độ {#5-rate-limiter}

`RateLimiter` (`core.net.proxy.rate_limit`) là một giao thức gồm một phương thức đồng bộ trả về `RateDecision`:

```verum
mount core.net.proxy.rate_limit.{RateDecision, RateLimiter, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

### Xô token đơn khóa, xô rò rỉ và cửa sổ trượt {#single-key-token-bucket-leaky-bucket-and-sliding-window}

`TokenBucket.new(capacity, rate_per_s)` nhận sức chứa bùng phát trước và tốc độ nạp lại sau, nên "100/giây với mức bùng phát 10" sẽ là `TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // bên gọi tự quyết định chính sách điều tiết nhịp
            Http.send(req).await.map_err(ServiceError.Http)
        }
    }
}
```

`try_admit` không bao giờ chặn hoặc tạm dừng tác vụ. Khi xô rỗng, nó trả về `RateDecision.NotNow(Duration)` để bên gọi tự quyết định nên ngủ chờ, xả tải hay trả về HTTP `429`. Khi dùng chung giữa các tác vụ bất đồng bộ, hãy bảo vệ bộ giới hạn bằng `Shared<Mutex<TokenBucket>>` và nhả khóa trước khi gọi `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` làm mượt đầu ra theo một tốc độ xả ổn định, còn `SlidingWindow.new(limit, window_ms)` cưỡng chế giới hạn cửa sổ trượt hai xô nghiêm ngặt mà không cho phép bùng phát vượt quá `limit`.

### Giới hạn tốc độ có cận theo từng khóa với `KeyedRateLimiter` {#bounded-per-key-rate-limiting-with-keyedratelimiter}

Đối với hạn mức theo từng IP, từng người dùng hoặc từng khóa API, `KeyedRateLimiter<K, L>` (`core.net.proxy.rate_limit`) khởi tạo lười một bộ giới hạn cho mỗi khóa và giới hạn bộ nhớ bằng một bộ đệm LRU `O(1)` (`DEFAULT_MAX_KEYS = 65_536`).

Hãy khởi tạo nó bằng một hàm dựng thông thường qua `KeyedRateLimiter.from_fn(builder, max_keys)` hoặc bằng một `Heap<dyn LimiterFactory<L>>` qua `KeyedRateLimiter.new(factory)` / `KeyedRateLimiter.with_max_keys(factory, max_keys)`:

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

Kiểm tra và quản lý bảng khóa đang hoạt động bằng các phương thức sau:

| Phương thức | Mục đích |
| --- | --- |
| `try_admit(key, cost, now)` | Cho phép hoặc từ chối `key`, khởi tạo lười một bộ giới hạn và loại bỏ khóa ít được dùng gần đây nhất khi đầy. |
| `keys()` / `len()` | Số lượng khóa hiện đang được theo dõi. |
| `max_keys()` | Giới hạn sức chứa LRU đã cấu hình (`DEFAULT_MAX_KEYS` là `65_536`). |
| `evictions()` | Số đếm `UInt64` tích lũy của các khóa bị loại bỏ do áp lực sức chứa LRU. |
| `contains_key(&key)` | Kiểm tra xem `key` hiện có nằm trong bộ đệm hay không. |
| `remove(&key)` / `clear()` | Xóa tường minh một khóa hoặc đặt lại toàn bộ bộ đệm (vẫn giữ nguyên `evictions()`). |

## Toàn bộ ngăn xếp — kết hợp mọi thứ {#the-full-stack-composing-everything}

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
        // Giới hạn tốc độ cho từng lượt thử (bao gồm cả các lượt thử lại)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Thời gian chờ cho mỗi lượt thử bọc lấy lời gọi được bảo vệ bởi cầu dao ngắt mạch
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

Từ trong ra ngoài: **cầu dao ngắt mạch → thời gian chờ mỗi lượt thử → thử lại → giới hạn tốc độ**. Việc kiểm tra bộ giới hạn tốc độ trên mỗi lượt thử giúp các đợt bão thử lại luôn nằm trong ngân sách gửi ra ngoài của bạn. Việc bọc mỗi lượt thử trong `timeout` cấp cho từng lần thử một ngân sách riêng; hãy bọc toàn bộ vòng `loop` trong `timeout` khi bạn cần một hạn chót tổng từ đầu đến cuối duy nhất.

## Cơ chế hủy phối hợp nhịp nhàng {#cancellation-plays-nicely}

Cả năm thành phần nguyên thủy đều phối hợp với cơ chế hủy có cấu trúc:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Khi hết thời gian chờ: cả hai lời gọi đều hủy sạch sẽ tại điểm .await tiếp theo.
```

## Khả năng quan sát {#observability}

Phát ra đo lường từ xa về khả năng phục hồi thông qua ngữ cảnh `Metrics` chuẩn (`core.context.standard.Metrics`):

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

Hãy tăng một bộ đếm bất cứ khi nào `try_admit` trả về `RateDecision.NotNow(_)` hoặc khi một lượt thử lại được kích hoạt (`Metrics.increment("upstream.rate_limited")`), đồng thời theo dõi `limiters.evictions()` trên `KeyedRateLimiter` để phát hiện sớm tình trạng bão hòa số lượng khóa. Xem [`stdlib/context`](/vi/docs/stdlib/context).

## Kiểm thử mã khả năng phục hồi {#testing-resilience-code}

Kiểm chứng các bước chuyển trạng thái của cầu dao ngắt mạch một cách tất định trong các bài kiểm thử đơn vị mà không cần lưu lượng mạng thật:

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

Đối với các bài kiểm thử bất đồng bộ đầu-cuối, hãy cài đặt các triển khai giả lập của `Clock` và `Http` bằng `provide Clock = mock_clock, Http = mock_http { ... }` (dạng khối câu lệnh) để các hạn chót và kịch bản lỗi diễn ra tất định mà không cần ngủ chờ theo đồng hồ thực tế.

## Xem thêm {#see-also}

- **[`stdlib/async`](/vi/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`, `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[Máy khách HTTP](/vi/docs/cookbook/http-client)** — thử lại trên các yêu cầu thực tế.
- **[Máy chủ HTTP](/vi/docs/cookbook/http-server)** — điều tiết ngược phía máy chủ và các tầng middleware.
- **[TCP](/vi/docs/cookbook/tcp)** — khả năng phục hồi ở tầng socket thấp hơn.
- **[Bộ lập lịch](/vi/docs/cookbook/scheduler)** — kết hợp vách ngăn ở cấp độ tác vụ.
- **[Hiệu năng](/vi/docs/guides/performance)** — khả năng phục hồi so với độ trễ đuôi.
