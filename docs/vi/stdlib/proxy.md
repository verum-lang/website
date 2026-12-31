---
sidebar_position: 39
title: "core.net.proxy — Bộ công cụ reverse-proxy L7"
description: "Nhóm kết nối thượng nguồn, kiểm tra sức khỏe chủ động, bộ cân bằng tải (round-robin, ngẫu nhiên, ít kết nối có trọng số), bộ ngắt mạch kiểu Hystrix, lớp thử lại có ngân sách và bộ giới hạn tốc độ token/leaky/sliding-window."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua trên 6 trong số 7 bộ kiểm thử trong core-tests/net/proxy (bao ngoài, upstream_pool, loadbalancer, circuit_breaker, health_check và retry); rate_limit vượt qua bộ kiểm thử hồi quy trong khi bộ kiểm thử đơn vị vẫn bị chặn bởi ràng buộc tổng quát Hash trong KeyedRateLimiter.from_fn. Hạ tầng đồng hồ trực tiếp và vận chuyển thượng nguồn cùng tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/proxy"
canonicalSha256: "7b4bde549aa0d262"
slug: "/vi/docs/stdlib/proxy"
---

# `core.net.proxy` — Bộ công cụ reverse-proxy L7 {#core-net-proxy-l7-reverse-proxy-toolkit}

`core.net.proxy` là nửa phục hồi khả năng kết hợp trong ngăn xếp reverse-proxy của Verum (**Vành 5 — domain** trong `core/rings.toml`). Trong khi [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) cung cấp khung máy chủ HTTP (định tuyến, đường ống middleware, các kiểu yêu cầu/phản hồi, quản lý kết nối), `core.net.proxy` cung cấp các khối xây dựng khả năng phục hồi mà cổng API và mặt phẳng dữ liệu lưới dịch vụ cần: nhóm kết nối thượng nguồn, kiểm tra sức khỏe chủ động, bộ cân bằng tải, bộ ngắt mạch, lớp thử lại có ngân sách và các bộ giới hạn tốc độ độc lập.

Mỗi nguyên thủy có thể được dùng riêng lẻ — ví dụ bọc một máy khách backend bằng `CircuitBreakerLayer` hoặc áp hạn mức theo bên gọi bằng `TokenBucket` — và các kiểu lớp (layer) kết hợp trực tiếp bên trong ngăn xếp middleware Weft qua `core.net.weft.service.{Layer, ServiceBuilder}`.

## Chọn nguyên thủy proxy {#choosing-a-proxy-primitive}

| Nhu cầu | Sử dụng | Mô-đun |
| --- | --- | --- |
| Tái sử dụng luồng TCP rảnh theo từng gốc với quyền thuê có giới hạn và loại bỏ theo TTL | `Upstream`, `UpstreamPool`, `ConnectionLease` | `core.net.proxy.upstream_pool` |
| Thăm dò nền định kỳ và trạng thái sức khỏe nguyên tử dùng chung | `ActiveHealthChecker`, `HealthCheck`, `HealthProbe`, `ProxyHealthStatus` | `core.net.proxy.health_check` |
| Phân phối yêu cầu qua các thượng nguồn khỏe mạnh (round-robin, ngẫu nhiên, ít kết nối có trọng số) | `LoadBalancer`, `LbPool`, `UpstreamEntry` | `core.net.proxy.loadbalancer` |
| Cô lập các backend bị lỗi bằng bộ ngắt mạch ba trạng thái mở/nửa-mở/đóng | `CircuitBreakerLayer`, `CircuitBreakerHandler` | `core.net.proxy.circuit_breaker` |
| Thử lại các lỗi nhất thời dưới ngân sách dùng chung và chính sách lũy đẳng (idempotency) | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` | `core.net.proxy.retry` |
| Thực thi hạn mức tiếp nhận theo yêu cầu hoặc theo khóa (token, leaky, sliding window) | `RateLimiter`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter` | `core.net.proxy.rate_limit` |
| Định tuyến máy chủ HTTP đầy đủ, bộ trích xuất (extractor) và đường ống middleware | [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) (`Layer`, `ServiceBuilder`) | `core.net.weft` |

## Bắt đầu nhanh {#quick-start}

Định nghĩa một backend thượng nguồn và cho phép một yêu cầu đi qua bộ giới hạn tốc độ token-bucket:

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

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Đường dẫn mount | Kiểu chính & vai trò |
| --- | --- | --- |
| Nhóm thượng nguồn | `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — tái sử dụng TCP rảnh theo từng gốc |
| Kiểm tra sức khỏe | `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthCheck`, `HealthProbe`, `ActiveHealthChecker`, `HealthCheckError` |
| Cân bằng tải | `core.net.proxy.loadbalancer` | `LoadBalancer` (`RoundRobin`, `Random`, `WeightedLeastConn`), `UpstreamEntry`, `LbPool` |
| Ngắt mạch | `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer`, `CircuitBreakerHandler` — bộ ngắt mạch ba trạng thái |
| Thử lại | `core.net.proxy.retry` | `RetryLayer`, `RetryHandler`, `RetryBudget`, `NonIdempotentPolicy` |
| Giới hạn tốc độ | `core.net.proxy.rate_limit` | `RateLimiter`, `RateDecision`, `TokenBucket`, `LeakyBucket`, `SlidingWindow`, `KeyedRateLimiter`, `LimiterFactory`, `DEFAULT_MAX_KEYS` |

## Nhóm kết nối thượng nguồn (`upstream_pool`) {#upstream-connection-pool-upstreampool}

`Upstream` định danh một gốc theo `(scheme, host, port)` cùng với `name` dễ đọc và `weight` lập lịch tùy chọn (mặc định `1`). `PartialEq` so sánh `(scheme, host, port)` nên việc thay đổi `name` hay `weight` không làm đổi khóa của pool.

`UpstreamPool.acquire(&upstream)` lấy ra một luồng TCP rảnh còn mới cho gốc đó hoặc quay số mở một `TcpStream` mới bất đồng bộ khi đã nhả mutex của pool. `ConnectionLease` affine trả về sở hữu độc quyền luồng đó cho tới khi bị hủy (drop) hoặc đóng tường minh.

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

    // Hủy `lease` sẽ trả luồng về pool.
    // Sau một lỗi giao thức, loại bỏ thay vì trả lại:
    lease.close();
    Result.Ok(())
}
```

### Ngữ nghĩa giữ lại trong pool {#pool-retention-semantics}

- `UpstreamPool.default()` giữ tối đa 100 luồng rảnh tổng cộng, 10 luồng mỗi gốc, và hết hạn các luồng rảnh sau 90 giây (tuổi đời tối đa không giới hạn khi `max_lifetime_ms <= 0`).
- Dung lượng bằng không (`max_idle <= 0`, `max_per_host <= 0`, hoặc `idle_timeout_ms <= 0`) tắt tính năng giữ lại.
- Khi một gốc đạt trần theo máy chủ, việc trả lại một kết nối sẽ đẩy luồng rảnh cũ nhất của gốc đó ra. Khi trần toàn cục đã đầy đối với một gốc còn dưới trần theo máy chủ, luồng đi vào sẽ bị đóng khi hủy.
- `acquire` loại bỏ các mục có tuổi rảnh đạt `idle_timeout_ms` hoặc tuổi từ khi mở đạt `max_lifetime_ms` (cả hai đo trên `Instant` đơn điệu).
- `idle_count(&origin)` báo cáo số luồng rảnh hiện đang lưu cho gốc đó. Áp dụng TLS riêng khi một gốc yêu cầu truyền tải mã hóa.

## Kiểm tra sức khỏe (`health_check`) {#health-checks-healthcheck}

`ActiveHealthChecker` ghép cặp một `Upstream` và một `ProxyHealthStatus` dùng chung (được nhân bản qua `status.clone_handle()` để các bộ cân bằng tải quan sát cùng các biến nguyên tử) với một chính sách `HealthCheck` (`Disabled`, `Active { ... }`, hoặc `Passive { ... }`).

Bên gọi cung cấp một lớp truyền tải triển khai `HealthProbe`:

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

- Trả về `Result.Ok(true)` cho phản hồi 2xx khỏe mạnh, `Result.Ok(false)` cho mã trạng thái HTTP không khỏe mạnh, và `Result.Err(HealthCheckError)` (`Connect(Text)`, `Timeout`, `InvalidResponse`) cho lỗi ở tầng truyền tải.
- `ActiveHealthChecker.tick(&probe)` tăng `probes_attempted()`, chạy một lần thăm dò, ghi nhận kết quả qua `record_outcome`, và trả lỗi truyền tải về cho bên gọi.
- `ActiveHealthChecker.run(&probe)` lặp theo chu kỳ `period_ms`, coi lỗi truyền tải là thăm dò thất bại để lỗi mạng nhất thời không làm dừng vòng lặp. `stop()` yêu cầu tắt êm dịu. Các chính sách `Disabled` và `Passive` trả về ngay lập tức từ `run`.
- `HealthCheck.active(period_ms, path)` dùng thời gian chờ `1000` ms, đánh dấu thượng nguồn không khỏe mạnh sau `3` lần thất bại liên tiếp và khôi phục sau `2` lần thành công liên tiếp.

## Cân bằng tải (`loadbalancer`) {#load-balancing-loadbalancer}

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

| Chính sách | Quy tắc lựa chọn | Khi nào nên dùng |
| --- | --- | --- |
| `RoundRobin` | Con trỏ nguyên tử modulo kích thước pool, quét tìm mục khỏe mạnh đầu tiên | Tải đồng đều trên các thượng nguồn đồng nhất |
| `Random` | Độ lệch tất định từ `req_salt` do bên gọi cung cấp, quét tìm mục khỏe mạnh | Tải lệch mà không tranh chấp con trỏ dùng chung |
| `WeightedLeastConn` | Tối thiểu hóa `(in_flight * 1000) / max(weight, 1)` trên các mục khỏe mạnh | Đội tàu năng lực hỗn hợp hoặc độ trễ yêu cầu biến thiên |

`LbPool.pick(req_salt)` trả về `Maybe<Int>` chỉ mục vào `entries`, hoặc `Maybe.None` khi pool rỗng hoặc không có mục khỏe mạnh. `LbPool.entry(index)` mượn `&UpstreamEntry` (trả về `Maybe.None` cho chỉ số vượt biên). Gọi `entry.mark_acquire()` khi điều phối một yêu cầu và `entry.mark_release()` khi hoàn tất.

:::note{title="Lưu ý chuyên biệt hóa mã gốc"}
Dưới trình thông dịch, việc đánh dấu các mục cập nhật các lựa chọn có trọng số tiếp theo như kỳ vọng. Chuyên biệt hóa AOT gốc trên macOS đối với các bộ đếm nguyên tử dùng chung bên trong `LbPool.new` hiện gặp một giới hạn sinh mã.
:::

## Bộ ngắt mạch (`circuit_breaker`) {#circuit-breaker-circuitbreaker}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures >= failure_threshold
    Open --> HalfOpen: now - opened_at >= reset_timeout_ms
    HalfOpen --> Closed: probe succeeds
    HalfOpen --> Open: failure count reaches threshold
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    5,       // failure_threshold
    10_000,  // reset_timeout_ms
    3,       // success_threshold (đã lưu; HalfOpen hiện đóng sau 1 lượt thăm dò thành công)
);
```

### Phân loại thất bại {#failure-classification}

`CircuitBreakerHandler` coi một lần gọi là thất bại khi và chỉ khi:

- Trình xử lý bên trong trả về `Result.Err(e)` với `e.category().is_retryable()` là `true` (`Transient` hoặc `Upstream`), hoặc
- Trạng thái phản hồi là `502`, `503` hoặc `504`.

Các phản hồi phía máy khách `4xx` **không** được tính là lỗi bộ ngắt mạch, ngăn các yêu cầu sai định dạng từ một máy khách làm nhảy bộ ngắt mạch cho các bên gọi khác. Khi đang mở, yêu cầu thất bại nhanh với `WeftError.Overloaded` mà không chạm vào trình xử lý bên trong.

## Lớp thử lại có ngân sách (`retry`) {#retry-layer-with-budgets-retry}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};

let budget = RetryBudget.new(100);  // trần số lần thử lại mỗi cửa sổ nạp lại
// RetryLayer.new chỉ nhận max_attempts; backoff và budget là các bước builder.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1_000)
    .with_budget(budget);
```

- **Lùi theo hàm mũ**: lần thử *i* (bắt đầu từ `1` cho lần thử lại đầu tiên) chờ `2^i * backoff_base_ms`, chặn trần tại `backoff_max_ms` (mặc định: cơ sở `50` ms, tối đa `5_000` ms).
- **Ngân sách thử lại**: `RetryBudget` dùng một bộ đếm nguyên tử dùng chung (`try_consume` / `refill`) để sự cố diện rộng không thể kích hoạt bão thử lại. Lập lịch một tác vụ định thời định kỳ để gọi `budget.refill()`. Nếu ngân sách cạn trước khi ngủ chờ thử lại, lớp trả về ngay lỗi thượng nguồn gần nhất (`WeftError.UpstreamIo("upstream 503")` cho HTTP 503, hoặc `WeftError.Overloaded` nếu chưa ghi nhận lỗi nào).
- **Tính lũy đẳng**: mặc định (`NonIdempotentPolicy.Disabled`), chỉ các phương thức HTTP lũy đẳng (`Method.is_idempotent()`) được thử lại; các phương thức không lũy đẳng như `POST` chỉ chuyển tiếp một lần. Bật thử lại theo khóa lũy đẳng bằng `.with_idempotency_key_retry()` (kiểm tra `idempotency-key`) hoặc `.with_idempotency_header(name)`.

## Giới hạn tốc độ (`rate_limit`) {#rate-limiting-ratelimit}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

`core.net.proxy.rate_limit` cung cấp ba thuật toán giới hạn tốc độ đơn chủ sở hữu (`&mut self`) sử dụng số học nguyên micro-giây:

| Bộ giới hạn | Hàm tạo | Ngữ nghĩa | Trường hợp sử dụng |
| --- | --- | --- | --- |
| `TokenBucket` | `TokenBucket.new(capacity, rate_per_s)` | Nạp lại ở tốc độ `rate_per_s` tới tối đa `capacity`; bùng nổ tới `capacity` | Giới hạn công bằng với bùng nổ có chặn (khóa API) |
| `LeakyBucket` | `LeakyBucket.new(capacity, rate_per_s)` | Xả khối lượng đang chờ ở tốc độ cố định `rate_per_s` | Định hình lưu lượng ra và làm mượt đầu ra |
| `SlidingWindow` | `SlidingWindow.new(limit, window_ms)` | Ước lượng cuộn có trọng số hai thùng trong không gian và thời gian O(1) | Hạn mức nghiêm ngặt theo từng cửa sổ không có đỉnh bùng nổ |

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

:::note{title="Quyền sở hữu và đồng thời"}
`TokenBucket`, `LeakyBucket` và `SlidingWindow` là các kiểu đơn chủ sở hữu `&mut self` không có biến nguyên tử hay khóa nội bộ. Khi chia sẻ một bộ giới hạn qua nhiều tác vụ đồng thời, hãy bọc nó trong `Shared<Mutex<TokenBucket>>`, hoặc dùng `core.net.weft.backpressure.RateLimitLayer` cho một lớp middleware thùng token nguyên tử không khóa.
:::

### Bộ giới hạn theo khóa (`KeyedRateLimiter`) {#keyed-limiters-keyedratelimiter}

`KeyedRateLimiter<K: Hash + Eq, L>` tạo lười một bộ giới hạn độc lập cho mỗi khóa (chẳng hạn IP máy khách, tenant hoặc token API) ở lần tiếp nhận đầu tiên và giới hạn số lượng khóa theo thời gian O(1) thông qua [`core.collections.lru.LruCache<K, L>`](/vi/docs/stdlib/collections#caches):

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

| Phương thức | Chữ ký | Hành vi |
| --- | --- | --- |
| `new` | `fn(factory: Heap<dyn LimiterFactory<L>>) -> KeyedRateLimiter<K, L>` | Khởi tạo bộ giới hạn theo khóa với sức chứa `DEFAULT_MAX_KEYS` (`65_536`) |
| `with_max_keys` | `fn(factory: Heap<dyn LimiterFactory<L>>, max_keys: Int) -> KeyedRateLimiter<K, L>` | Khởi tạo bộ giới hạn theo khóa với giới hạn LRU tường minh (`max_keys < 1` kẹp về `1`) |
| `from_fn` | `fn(builder: fn() -> L, max_keys: Int) -> KeyedRateLimiter<K, L>` | Khởi tạo bộ giới hạn theo khóa từ một hàm dựng thông thường mà không cần bọc `dyn LimiterFactory<L>` |
| `try_admit` | `fn(&mut self, key: K, cost: UInt64, now: Instant) -> RateDecision` *(yêu cầu `K: Hash + Eq + Clone`, `L: RateLimiter`)* | Cập nhật độ mới gần đây và ủy quyền cho bộ giới hạn hiện có qua `LruCache.get_mut`; tạo lười một bộ giới hạn mới cho các khóa chưa thấy, đẩy khóa ít được dùng nhất gần đây ra khi đạt `max_keys` |
| `len` / `keys` | `fn(&self) -> Int` | Trả về số lượng khóa đang hoạt động hiện được giữ lại |
| `max_keys` | `fn(&self) -> Int` | Trả về dung lượng khóa LRU đã cấu hình |
| `evictions` | `fn(&self) -> UInt64` | Trả về tổng số lượng khóa tích lũy đã bị đẩy ra do áp lực dung lượng LRU |
| `contains_key` | `fn(&self, key: &K) -> Bool` | Kiểm tra sự tồn tại mà không làm thay đổi độ mới gần đây |
| `remove` | `fn(&mut self, key: &K) -> Bool` | Xóa `key` ngay lập tức; trả về `true` nếu khóa có tồn tại |
| `clear` | `fn(&mut self)` | Xóa mọi khóa đang theo dõi và đặt lại thứ tự LRU trong khi vẫn giữ nguyên `evictions()` |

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

Giống như các bộ giới hạn độc lập, `KeyedRateLimiter` là kiểu đơn chủ sở hữu `&mut self`; hãy bọc nó trong `Shared<Mutex<KeyedRateLimiter<K, L>>>` khi chia sẻ qua các tác vụ đồng thời.

## Kết hợp trong đường ống Weft {#composition-in-a-weft-pipeline}

`ServiceBuilder.layer` nhận từng lớp **theo tham chiếu** (`&L`) và bọc các trình xử lý từ trong ra ngoài:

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

Các ranh giới kiến trúc chính khi kết hợp lớp:

- **Lớp giới hạn tốc độ so với giao thức**: `core.net.weft.backpressure.RateLimitLayer` (`RateLimitLayer.new(rate_per_sec, burst)`) là Weft `Layer` nguyên tử. `core.net.proxy.rate_limit.RateLimiter` là giao thức `&mut self` độc lập do `TokenBucket`, `LeakyBucket` và `SlidingWindow` triển khai.
- **`ServiceBuilder.layer` mượn `&L`**: gắn biến cho từng lớp trước khi truyền `&layer` vào `.layer(&layer)`.
- **`UpstreamPool` không phải là một lớp**: giữ `UpstreamPool` bên trong bản triển khai `Handler` trong cùng của bạn; các lớp middleware bọc lấy trình xử lý chứ không bọc pool.

## Hồ sơ đồng thời & chi phí {#concurrency-cost-profile}

| Thành phần | Mô hình đồng bộ hóa | Chi phí trên đường dẫn nóng |
| --- | --- | --- |
| `TokenBucket` / `LeakyBucket` / `SlidingWindow` | Đơn chủ sở hữu `&mut self` (không dùng atomic) | Số học nguyên + `Instant` do bên gọi cung cấp |
| `KeyedRateLimiter.try_admit` | Đơn chủ sở hữu `&mut self` (bọc trong `Shared<Mutex<...>>` để chia sẻ) | Truy cập `LruCache.get_mut` trung bình O(1) + đẩy ra theo LRU O(1) khi tràn dung lượng |
| `RateLimitLayer` (`weft.backpressure`) | Vòng lặp CAS nguyên tử không khóa (`AcqRel` / `Acquire`) | Nạp lại nguyên tử sub-token + rút bằng CAS |
| `CircuitBreakerLayer` | Biến nguyên tử dùng chung (`Acquire` / `Release` / `AcqRel`) | Đọc `SystemTime.now()` + nạp trạng thái nguyên tử khi `Closed` |
| `RetryBudget.try_consume` | `AtomicInt` dùng chung (`AcqRel` fetch-sub, khôi phục khi tràn dưới) | Một phép RMW nguyên tử cho mỗi lần thử lại |
| `UpstreamPool.acquire` (trúng) | `Mutex<IdlePool>` + pop ngăn xếp | Chiếm/nhả khóa + kiểm tra tuổi đơn điệu |
| `UpstreamPool.acquire` (trượt) | Quay số chạy bên ngoài mutex | Giới hạn bởi kết nối TCP của HĐH |
| `LbPool.pick` (`WeightedLeastConn`) | `AtomicInt` theo từng mục (`Acquire`) | Quét tuyến tính O(upstreams) |

## Các giới hạn đã biết {#deferred}

| Tính năng | Trạng thái hiện tại |
| --- | --- |
| Băm nhất quán / Maglev & lựa chọn lũy thừa hai | Chưa triển khai |
| Ghép kênh HTTP/2 trên mỗi kết nối thượng nguồn | Chưa triển khai — `UpstreamPool` cho thuê mỗi lần một luồng TCP |
| Nâng cấp TLS bên trong `UpstreamPool` | Chỉ hỗ trợ TCP thuần; tự bọc các luồng đã thuê bằng `core.net.tls.TlsStream` |
| Chuyển giao splice zero-copy KTLS / `io_uring` | Chưa triển khai |
| Kiểm tra sức khỏe thụ động dựa trên trình quan sát | Đã có cấu hình dữ liệu (`HealthCheck.Passive`); việc nối trình quan sát lưu lượng trực tiếp chưa hoàn thiện |

## Trạng thái {#status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ |
| --- | --- | --- |
| `core.net.proxy` (bao ngoài) | **partial** | [core-tests/net/proxy](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy) |
| `core.net.proxy.upstream_pool` | **partial** | [core-tests/net/proxy/upstream_pool](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/upstream_pool) |
| `core.net.proxy.loadbalancer` | **partial** | [core-tests/net/proxy/loadbalancer](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/loadbalancer) |
| `core.net.proxy.rate_limit` | **partial** | [core-tests/net/proxy/rate_limit](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/rate_limit) (bộ kiểm thử hồi quy vượt qua; các kiểm thử đơn vị `KeyedRateLimiter.from_fn` vẫn bị chặn do suy luận `Hash` tổng quát) |
| `core.net.proxy.circuit_breaker` | **partial** | [core-tests/net/proxy/circuit_breaker](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/circuit_breaker) |
| `core.net.proxy.health_check` | **partial** | [core-tests/net/proxy/health_check](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/health_check) |
| `core.net.proxy.retry` | **partial** | [core-tests/net/proxy/retry](https://github.com/verum-lang/verum/tree/main/core-tests/net/proxy/retry) |

## Xem thêm {#see-also}

- [`core.net.weft`](/vi/docs/stdlib/net/weft/overview) — khung máy chủ HTTP có định kiểu và middleware.
- [`core.net.weft.backpressure`](/vi/docs/stdlib/net/weft/backpressure) — `ConcurrencyLimitLayer`, `RateLimitLayer` nguyên tử, `LoadShedLayer`, `CoDelLayer` và `WfqLayer`.
- [`core.net`](/vi/docs/stdlib/net) — các tầng nền tảng TCP, UDP, DNS, TLS 1.3 và HTTP.
- [`core.metrics`](/vi/docs/stdlib/metrics) — bộ đếm, đồng hồ đo và biểu đồ tần suất phục vụ đo lường proxy.
