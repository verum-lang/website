---
title: "Thời gian chờ, thử lại, cầu dao ngắt mạch, vách ngăn"
description: "Các mẫu thiết kế xử lý lỗi mượt mà khi làm việc với dịch vụ từ xa không ổn định."
locale: "vi"
canonicalId: "cookbook/resilience"
canonicalSha256: "b90cf00b25183310"
slug: "/vi/docs/cookbook/resilience"
---

# Khả năng phục hồi {#resilience}

Năm thành phần nguyên thủy kết hợp với nhau để tạo nên các client bền bỉ:

- **Timeout (Thời gian chờ)** — bỏ cuộc khi quá lâu.
- **Retry (Thử lại)** — thử lại sau một khoảng chờ giãn dần.
- **Circuit breaker (Cầu dao ngắt mạch)** — ngừng dồn tải vào một dịch vụ đang gặp sự cố.
- **Bulkhead (Vách ngăn)** — cô lập các phân hệ đang lỗi khỏi các phân hệ khỏe mạnh.
- **Rate limiter (Bộ giới hạn tốc độ)** — giới hạn tần suất yêu cầu gửi đi.

Trang này trình bày từng thành phần riêng lẻ và sau đó là cách xếp chồng chúng lại với nhau.

## 1. Thời gian chờ (Timeout) {#1-timeouts}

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

`timeout(duration, future)` hủy future bên trong nếu nó chưa hoàn thành
sau `duration` và trả về `Result<F.Output, TimeoutError>`. Cơ chế hủy mang
tính hợp tác — lệnh hủy được kích hoạt tại chính các điểm `.await` của
future bên trong.

### Lan truyền hạn chót (Deadline) {#deadline-propagation}

**Deadline** (hạn chót) là mốc thời gian tuyệt đối mà toàn bộ chuỗi lời gọi
phải hoàn tất, thay vì cấp lại một khoảng thời gian chờ mới cho từng lời gọi.
Rất hữu ích trong các chuỗi RPC:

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
        let user = lookup_user(req.id).await?;      // nhìn thấy deadline
        let orders = fetch_orders(user.id).await?;  // nhìn thấy deadline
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

Ngữ cảnh `Deadline` phân bổ một ngân sách thời gian duy nhất xuyên suốt các
lời gọi lồng nhau. Lời gọi ngoài cùng thiết lập nó; mọi lời gọi bên trong
đều tuân thủ nó.

## 2. Thử lại với thời gian chờ tăng theo hàm mũ {#2-retry-with-exponential-backoff}

Đối với các thao tác bất đồng bộ, hãy dùng `core.async.backoff.Backoff` cùng
với `core.async.timer.sleep`:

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

Đối với các thao tác đồng bộ, thư viện chuẩn cũng cung cấp:

- `core.base.retry`: `RetryOptions<E>`, `RetryBackoff` (`None`, `Immediate`,
  `Linear`, `Exponential`, `ExponentialJitter`, `Jittered`), và
  `retry_with_strategy(operation, options)` (cùng với `retry`, `retry_jittered`,
  `retry_linear`, và `retry_immediate`).
- `core.async`: `RetryConfig.new(max_attempts, initial_delay_ms, max_delay_ms, backoff_factor)`
  và `execute_with_retry_config(op, config)` cho các closure đồng bộ
  `fn() -> Result<T, Text>`.

### Jitter (độ nhiễu ngẫu nhiên) {#jitter}

Hãy ưu tiên `Backoff.exponential_full_jitter` hoặc
`Backoff.exponential_decorrelated` (hoặc `RetryBackoff.ExponentialJitter`
cho thử lại đồng bộ). Nếu không có jitter, *N* client bị lỗi tại cùng một
thời điểm sẽ đồng loạt thử lại tại cùng một thời điểm, gây quá tải cho máy
chủ. Khi có jitter, mỗi client rải đều lần thử lại của mình trên cả khoảng
thời gian chờ.

### Vị từ quyết định thử lại {#retry-predicate}

Lọc lỗi để các lỗi vĩnh viễn thất bại ngay lập tức thay vì lãng phí số lần
thử lại:

```verum
mount core.net.http.{HttpError};

fn is_transient(e: &Error) -> Bool {
    match e {
        Error.Timeout => true,
        Error.Http(HttpError.Timeout) => true,
        Error.Http(HttpError.ConnectionFailed(_)) => true,
        Error.Http(HttpError.IoFailure(_)) => true,
        Error.Status(429 | 502 | 503 | 504) => true,
        Error.Status(_) => false,     // lỗi 4xx vĩnh viễn / mã trạng thái không thể thử lại
        _ => false,
    }
}
```

Phản hồi 4xx (trừ 429) thường báo hiệu lỗi cố hữu từ phía bên gọi; đừng
thử lại chúng.

## 3. Cầu dao ngắt mạch (Circuit breaker) {#3-circuit-breaker}

`CircuitBreaker` (`core.async.spawn_with`, được tái xuất từ `core.async`)
biến đổi máy trạng thái của nó thông qua `is_call_allowed`, `record_success`,
và `record_failure` (cả ba đều nhận `&mut self`). Hãy bọc nó trong
`Shared<Mutex<CircuitBreaker>>` khi chia sẻ giữa nhiều tác vụ, và giải
phóng khóa trước bất kỳ điểm `.await` nào:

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

Đối với trình xử lý HTTP Weft, `core.net.proxy.circuit_breaker.CircuitBreakerLayer`
cung cấp lớp bọc middleware nguyên tử không khóa (`CircuitBreakerLayer.new(5, 30_000, 2)`
hoặc `CircuitBreakerLayer.default()`).

Máy trạng thái:

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: N lần lỗi
    Open --> HalfOpen: hết thời gian chờ
    HalfOpen --> Closed: thành công
    HalfOpen --> Open: lỗi
```

- **Closed (Đóng)**: các lời gọi đi qua bình thường; khi lỗi sẽ tăng `failure_count`.
- **Open (Mở)**: các lời gọi thất bại tức thì cho đến khi trôi qua hết `reset_timeout_ms`.
- **HalfOpen (Nửa mở)**: tối đa `half_open_max_calls` lời gọi thử nghiệm
  được chấp nhận; thành công sẽ đưa về **Closed**, trong khi bất kỳ lỗi nào
  cũng sẽ ngắt ngược lại **Open**.

Hãy tinh chỉnh các ngưỡng sao cho khớp với SLO của bạn. `CircuitBreakerConfig.new(5, 30_000, 1)`
sẽ ngắt mạch sau năm lần lỗi, chờ 30 giây trước khi chuyển sang **HalfOpen**,
và cho phép mỗi lần một lời gọi thử nghiệm.

## 4. Vách ngăn (Bulkhead) — cô lập lỗi {#4-bulkhead-isolation}

Vách ngăn là giới hạn đồng thời giúp ngăn một phân hệ chiếm dụng toàn bộ
tài nguyên. Hãy dùng `core.async.semaphore.AsyncSemaphore` trong mã bất
đồng bộ (`core.sync.semaphore.Semaphore` là phiên bản chặn luồng tương ứng):

```verum
mount core.async.semaphore.{AsyncSemaphore};
mount core.context.standard.{Database};

context Summarizer {
    async fn summarise(rows: &QueryResult) -> Result<Summary, Error>;
}

let db_sem = AsyncSemaphore.new(20);    // tối đa 20 lời gọi DB đang chạy cùng lúc
let ai_sem = AsyncSemaphore.new(2);     // tối đa 2 lời gọi AI (tốn tài nguyên)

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

`AsyncSemaphore` tự quản lý trạng thái chia sẻ ở bên trong và cấp ra một
`SemaphorePermit` theo cơ chế RAII để hoàn trả giấy phép khi bị hủy (drop).
Nếu không có `ai_sem`, một đợt bùng phát các lời gọi tóm tắt chậm chạp có
thể làm nghẽn toàn bộ trình xử lý cơ sở dữ liệu. Nhờ có nó, các lời gọi
vượt ngưỡng sẽ chờ giấy phép trong khi phía cơ sở dữ liệu vẫn phản hồi nhanh.

## 5. Bộ giới hạn tốc độ (Rate limiter) {#5-rate-limiter}

`RateLimiter` là một giao thức chỉ có một phương thức đồng bộ, và thư viện
chuẩn cung cấp sẵn các cài đặt cụ thể trong `core.net.proxy.rate_limit`:

```verum
mount core.net.proxy.rate_limit.{RateLimiter, RateDecision, TokenBucket};
mount core.time.{Duration, Instant};

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};

public type RateDecision is Admit | NotNow(Duration);
```

`TokenBucket.new(capacity, rate_per_s)` nhận sức chứa bùng phát trước và
tốc độ nạp lại sau, nên "100/giây với mức bùng phát 10" sẽ là
`TokenBucket.new(10_u64, 100_u64)`:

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
            sleep(wait).await;          // bên gọi tự chọn chính sách điều tiết nhịp
            Http.send(req).await
        }
    }
}
```

`try_admit` thuần túy chỉ là một phép quyết định — nó không bao giờ chặn,
xếp hàng hay tạm dừng tác vụ. Khi xô thẻ rỗng, nó trả về `RateDecision.NotNow(Duration)`
cho bạn biết phải chờ bao lâu tới thẻ tiếp theo, để bạn tự chọn ngủ chờ,
xả bớt tải, hay từ chối ngay với mã HTTP 429. Khi chia sẻ giữa nhiều tác vụ
bất đồng bộ, hãy bảo vệ bộ giới hạn bằng `Shared<Mutex<TokenBucket>>` và
giải phóng khóa trước `sleep(wait).await`.

`LeakyBucket.new(capacity, rate_per_s)` và `SlidingWindow.new(limit, window_ms)`
cài đặt cùng một giao thức cho việc làm mượt đầu ra và đếm theo cửa sổ trượt;
`KeyedRateLimiter` phân tách các bộ giới hạn theo từng khóa.

## Ngăn xếp đầy đủ — kết hợp mọi thành phần {#the-full-stack-composing-everything}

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
        // Giới hạn tốc độ cho mỗi lần thử (kể cả các lần thử lại)
        let decision = {
            let mut guard = limiter.lock().unwrap_or_else(|p| p.into_inner());
            guard.try_admit(1_u64, Instant.now())
        };
        if let RateDecision.NotNow(wait) = decision {
            sleep(wait).await;
        }

        // Thời gian chờ cho mỗi lần thử bọc lấy lời gọi được cầu dao bảo vệ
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

Từ trong ra ngoài: **cầu dao ngắt mạch → thời gian chờ mỗi lần thử → thử lại → giới hạn tốc độ**.
Kiểm tra bộ giới hạn tốc độ ở mỗi lần thử đảm bảo cơn bão thử lại vẫn nằm
trong ngân sách gửi đi của bạn. Đặt `timeout` quanh mỗi lần thử cấp cho
từng lần thử một ngân sách riêng; hãy bọc toàn bộ vòng `loop` trong `timeout`
nếu bạn cần một hạn chót tổng từ đầu đến cuối.

## Phối hợp nhịp nhàng với cơ chế hủy bỏ {#cancellation-plays-nicely}

Cả năm thành phần nguyên thủy đều hợp tác tốt với cơ chế hủy bỏ có cấu
trúc của Verum:

```verum
nursery(timeout: 30.secs()) {
    spawn resilient_call(&url_a, &breaker, &limiter);
    spawn resilient_call(&url_b, &breaker, &limiter);
}
// Khi hết thời gian: cả hai lời gọi đều bị hủy; các lệnh sleep, timeout, và thử lại
// đều tuân thủ lệnh hủy tại điểm .await tiếp theo của chúng.
```

## Khả năng quan sát (Observability) {#observability}

Phát thông số đo đạc phục hồi thông qua ngữ cảnh chuẩn `Metrics`
(`core.context.standard.Metrics`):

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

Tăng bộ đếm mỗi khi `try_admit` trả về `RateDecision.NotNow(_)` hoặc khi
một lần thử lại được kích hoạt (`Metrics.increment("upstream.rate_limited")`),
và định tuyến `Metrics` tới trình xuất bảng điều khiển của bạn (xem
[`stdlib/context`](/vi/docs/stdlib/context)).

## Kiểm thử mã phục hồi {#testing-resilience-code}

Kiểm chứng các bước chuyển trạng thái của cầu dao một cách tất định trong
kiểm thử đơn vị mà không cần lưu lượng mạng thật:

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

Đối với các kiểm thử bất đồng bộ đầu-cuối, hãy cung cấp các bản cài đặt giả
lập cho `Clock` và `Http` thông qua `provide ... in { ... }` để các hạn chót
và kịch bản lỗi có thể tái lập được mà không cần chờ theo đồng hồ thực.

## Xem thêm {#see-also}

- **[`stdlib/async`](/vi/docs/stdlib/async)** — `timeout`, `AsyncSemaphore`,
  `Backoff`, `CircuitBreaker`, `execute_with_retry_config`.
- **[HTTP client](/vi/docs/cookbook/http-client)** — thử lại trên các yêu
  cầu thực tế.
- **[TCP](/vi/docs/cookbook/tcp)** — cho khả năng phục hồi ở tầng socket
  thấp hơn.
- **[Bộ lập lịch](/vi/docs/cookbook/scheduler)** — ghép vách ngăn ở cấp
  độ tác vụ.
- **[Hiệu năng](/vi/docs/guides/performance)** — khả năng phục hồi so với
  độ trễ đuôi.
