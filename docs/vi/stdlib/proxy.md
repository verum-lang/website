---
title: "core.net.proxy — Bộ công cụ reverse-proxy L7"
description: "Nhóm kết nối thượng nguồn, kiểm tra sức khỏe chủ động, bộ cân bằng tải (round-robin, ngẫu nhiên, ít kết nối có trọng số), bộ ngắt mạch kiểu Hystrix, lớp thử lại có ngân sách và bộ giới hạn tốc độ token/leaky/sliding-window. Các khối xây dựng cho cổng API và mặt phẳng dữ liệu lưới dịch vụ."
status: partial
locale: "vi"
canonicalId: "stdlib/proxy"
canonicalSha256: "122d11e494cfe518"
slug: "/vi/docs/stdlib/proxy"
---

# `core.net.proxy` — bộ công cụ reverse-proxy {#core-net-proxy-reverse-proxy-toolkit}

`core.net.proxy` là nửa *phần mềm trung gian có thể kết hợp* trong ngăn xếp
reverse-proxy của Verum. Trong khi `core.net.weft` cung cấp khung phía máy chủ
đầy đủ (định tuyến, đường ống phần mềm trung gian, các kiểu yêu cầu/phản hồi,
quản lý arena), `core.net.proxy` cung cấp từng nguyên thủy phục hồi riêng lẻ
vốn xuất hiện trong mọi proxy sản xuất: nhóm kết nối thượng nguồn, kiểm tra
sức khỏe, bộ cân bằng tải, bộ ngắt mạch, lớp thử lại, bộ giới hạn tốc độ.

Mỗi mô-đun đều có thể dùng độc lập — bộ ngắt mạch có thể bọc một trình điều
khiển cơ sở dữ liệu, bộ giới hạn tốc độ có thể phân khóa theo người dùng đã
xác thực — nhưng tất cả chúng đều kết hợp mượt mà bên trong đường ống phần
mềm trung gian Weft thông qua các giao thức dùng chung `Layer` / `Handler`.

## Lý do thiết kế {#design-rationale}

Cách chia thành sáu khối xây dựng (giới hạn tốc độ, thử lại, hết giờ, nhóm
thượng nguồn, kiểm tra sức khỏe, ngắt mạch) là hình dạng hội tụ mà mọi
proxy L7 sản xuất đều hướng tới — Envoy, HAProxy và Pingora đều bộc lộ cùng
một tập hợp dưới các tên gọi khác nhau. Việc dùng chung từ vựng đó (trạng thái,
ngưỡng, ngân sách) khiến các thành phần proxy của Verum có thể thay thế tương
thích ngay ở cấp độ vận hành: người vận hành đọc sổ tay vận hành Envoy có thể
điều khiển ngăn xếp Verum mà không cần học lại các khái niệm.

## Bố cục mô-đun {#module-layout}

| Mô-đun con | Mục đích |
|-----------|---------|
| `core.net.proxy.upstream_pool` | `Upstream`, `UpstreamPool`, `ConnectionLease` — tái sử dụng TCP theo từng gốc |
| `core.net.proxy.health_check` | `ProxyHealthStatus`, `HealthProbe`, `ActiveHealthChecker` — kết quả thăm dò và chuyển đổi trạng thái sức khỏe |
| `core.net.proxy.loadbalancer` | `LoadBalancer` (RoundRobin / Random / WeightedLeastConn), `UpstreamEntry` |
| `core.net.proxy.circuit_breaker` | `CircuitBreakerLayer` — máy trạng thái hữu hạn ba trạng thái kiểu Hystrix |
| `core.net.proxy.retry` | `RetryLayer`, `RetryBudget` — lùi theo hàm mũ với ngân sách toàn cục |
| `core.net.proxy.rate_limit` | Giao thức `RateLimiter` + `TokenBucket` / `LeakyBucket` / `SlidingWindow` |

## `Upstream` + nhóm kết nối {#upstream-pool}

`Upstream` định danh một gốc theo lược đồ, máy chủ và cổng. Nhãn và trọng số
của nó có thể thay đổi mà không làm đổi khóa nhóm kết nối. `UpstreamPool.acquire`
mở một luồng TCP, hoặc rút ra một luồng rảnh còn mới cho gốc đó. `ConnectionLease`
trả về sở hữu độc quyền luồng đó cho tới khi được giải phóng.

```verum
mount core.net.http.HttpPoolConfig;
mount core.net.proxy.upstream_pool.{Upstream, UpstreamPool};

let origin = Upstream.new("http", "127.0.0.1", 8080);
let pool = UpstreamPool.new(HttpPoolConfig.new().with_max_idle(20).with_max_per_host(4));
```

### Giải phóng một luồng {#releasing-a-stream}

Thả hợp đồng thuê (lease) sẽ khiến luồng của nó sẵn sàng để tái sử dụng. Sau
một lỗi ứng dụng hoặc lỗi giao thức, hãy gọi `lease.close()` để loại bỏ luồng.
`lease.stream_mut()` mượn luồng TCP trong khi hợp đồng thuê còn sống. Áp dụng
TLS riêng khi một gốc yêu cầu kết nối được mã hóa.

Nhóm mặc định giữ tối đa 100 luồng rảnh trên tất cả các gốc và 10 luồng mỗi
gốc. Dung lượng bằng 0 sẽ tắt tính năng giữ lại. Khi một gốc đầy, nhóm sẽ
thay thế luồng rảnh cũ nhất của gốc đó. Khi tổng giới hạn đã đầy, việc giải
phóng về một gốc đang dưới mức giới hạn sẽ đóng luồng vừa trả về.
`idle_count(&origin)` báo cáo số mục đang lưu trữ. Khi rút ra, nhóm sẽ loại
bỏ các mục có thời gian rảnh đạt `idle_timeout_ms` hoặc có tuổi từ khi mở đạt
thời gian sống tối đa đã cấu hình. Cả hai tuổi đều sử dụng thời gian đơn điệu.
Thời gian chờ rảnh mặc định là 90 giây và thời gian sống tối đa bằng 0 cho
phép tuổi không giới hạn.

## Kiểm tra sức khỏe {#health-checks}

`ActiveHealthChecker` ghép cặp một `Upstream` và một `ProxyHealthStatus` dùng
chung với chính sách `HealthCheck`. Một lớp truyền tải triển khai phương thức
bất đồng bộ `HealthProbe.probe(&self, upstream, path, timeout_ms)` và trả về
`Result<Bool, HealthCheckError>`. Một lượt thăm dò thành công trả về
`Ok(true)`, phản hồi không thành công trả về `Ok(false)` và lỗi truyền tải
trả về `Err`.

`tick` đếm một lượt thử và ghi nhận phản hồi. Nó trả lỗi truyền tải về cho
người gọi. Vòng lặp định kỳ `run` ghi nhận mỗi lỗi như vậy là một lần thăm
dò thất bại và tiếp tục sau khoảng thời gian đã cấu hình.
`HealthCheck.active(period_ms, path)` sử dụng thời gian chờ 1.000 ms, đánh dấu
thượng nguồn không khỏe mạnh sau ba lần thất bại liên tiếp và khôi phục lại
sau hai lần thành công liên tiếp. `stop()` yêu cầu kết thúc vòng lặp. Các chính
sách bị tắt và thụ động trả về ngay lập tức từ `run`.

## Bộ cân bằng tải {#load-balancers}

```verum
public type LoadBalancer is
    | RoundRobin
    | Random
    | WeightedLeastConn;

public type UpstreamEntry is {
    upstream: Upstream,
    health: ProxyHealthStatus,
    in_flight: Shared<AtomicInt>,
};
```

| Chính sách | Khi nào nên dùng |
|--------|-------------|
| `RoundRobin` | Tải đồng đều, các thượng nguồn đồng nhất — lựa chọn đơn giản nhất |
| `Random` | Tải lệch; tránh chi phí điều phối và hiệu ứng bầy đàn trên bộ đếm "tiếp theo" |
| `WeightedLeastConn` | Năng lực hỗn hợp; chọn `argmin(in_flight / weight)` — mặc định của Envoy / HAProxy |

`LbPool.pick(request_salt)` trả về chỉ số mục được chọn dưới dạng `Maybe<Int>`.
Một nhóm rỗng hoặc không có mục khỏe mạnh nào sẽ trả về `Maybe.None`.
`entry(index)` mượn mục tương ứng và trả về `Maybe.None` đối với chỉ số âm
hoặc vượt quá giới hạn. Gọi `mark_acquire()` khi gán yêu cầu và `mark_release()`
khi hoàn thành. Chế độ ít kết nối có trọng số coi các trọng số nhỏ hơn một
là một. Trong trình thông dịch, việc đánh dấu một mục sẽ cập nhật lựa chọn kế
tiếp. Việc xây dựng nhóm này cho macOS gốc có thể thất bại khi chuyên biệt hóa
các bộ đếm nguyên tử dùng chung trong hàm tạo của nó.

## Bộ ngắt mạch (ba trạng thái theo chuẩn RFC) {#circuit-breaker-rfc-shaped-three-state}

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: consecutive_failures ≥ failure_threshold
    Open --> HalfOpen: now - opened_at ≥ reset_timeout
    HalfOpen --> Closed: consecutive_successes ≥ success_threshold
    HalfOpen --> Open: bất kỳ thất bại nào
```

```verum
mount core.net.proxy.circuit_breaker.{CircuitBreakerLayer};

let breaker = CircuitBreakerLayer.new(
    /* failure_threshold   */ 5,
    /* reset_timeout_ms    */ 10_000,
    /* success_threshold   */ 3,
);
```

### Phân loại thất bại {#failure-classification}

Bộ ngắt mạch tính một lượt gọi là *thất bại* khi và chỉ khi **một trong hai**:

- Trình xử lý bên trong trả về `Err(_)` VÀ `ErrorCategory` của lỗi đó là
  `Transient` hoặc `Upstream` (theo ma trận khả năng thử lại §5.6 của đặc tả khung mạng).
- Trạng thái phản hồi là `502 / 503 / 504`.

Các phản hồi 4xx **không** phải là thất bại — một yêu cầu máy khách sai định
dạng không được phép làm nhảy bộ ngắt mạch cho mọi máy khách khác. Đây là điểm
then chốt của đặc tả giúp tránh lớp lỗi "thử lại mù quáng khi gặp 400 Bad Request".

## Lớp thử lại có ngân sách {#retry-layer-with-budgets}

```verum
mount core.net.proxy.retry.{RetryLayer, RetryBudget};
mount core.time.duration.{Duration};

let budget = RetryBudget.new(/* ceiling retries/sec */ 100);
// `new` CHỈ nhận giới hạn số lần thử; backoff và budget là các bước
// builder, không phải tham số của hàm tạo.
let retry = RetryLayer.new(3)
    .with_backoff(25, 1000)
    .with_budget(budget.clone());
```

Lùi theo hàm mũ: lần thử lại thứ *i* chờ `2^i × backoff_base_ms`,
giới hạn trần tại `backoff_max_ms`. `RetryBudget` tùy chọn là một thùng token
dùng chung giúp ngăn chặn *bão thử lại* — khi mọi thượng nguồn đều suy giảm,
việc thử lại chỉ khuếch đại sự cố. Một cấu hình điển hình là 10% của RPS trực
tiếp làm khoảng dự phòng; ngân sách sẽ `refill` định kỳ qua một tác vụ định thời.

### Khả năng thử lại {#retryability}

Mặc định lớp này chuyển tiếp một yêu cầu không lũy đẳng như POST đúng một lần
và trả về phản hồi thượng nguồn của nó, bao gồm cả trạng thái và phần thân.
Đối với một yêu cầu lũy đẳng như GET, các mã HTTP 502, 503 và 504 cùng các lỗi
thuộc danh mục `Transient` hoặc `Upstream` đủ điều kiện cho một lần thử khác.
Lớp kiểm tra ngân sách dùng chung trước khi chờ lùi thời gian. Nếu ngân sách
cạn, nó trả về lỗi thượng nguồn cuối cùng. Đối với HTTP 503 lỗi đó là
`WeftError.UpstreamIo("upstream 503")`. Một lần thử lại thành công trả về phản
hồi thượng nguồn mới.

## Giới hạn tốc độ {#rate-limiting}

```verum
public type RateDecision is
      Admit
    | NotNow(Duration);  // retry-after cho phản hồi 429

public type RateLimiter is protocol {
    fn try_admit(&mut self, cost: UInt64, now: Instant) -> RateDecision;
};
```

Ba thuật toán kinh điển, tất cả đều triển khai `RateLimiter`:

| Bộ giới hạn | Ngữ nghĩa | Trường hợp sử dụng |
|---------|-----------|----------|
| `TokenBucket` | Dung lượng *C*, tốc độ nạp lại *R* — cho phép bùng nổ tới *C*, tốc độ dài hạn *R* | Giới hạn công bằng có dung sai bùng nổ (khóa API) |
| `LeakyBucket` | Xả ở tốc độ cố định qua hàng đợi dung lượng *C* — làm mượt đầu ra thành đúng *R* req/s | Định hình lưu lượng ra, khớp tốc độ hướng ra |
| `SlidingWindow` | *N* sự kiện trong *W* giây vừa qua với cuộn mượt mà | Hạn mức nghiêm ngặt "*N* mỗi phút", không bùng nổ |

Tham số `cost` cho phép người gọi tính phí các thao tác không đồng nhất: ví dụ
`try_admit(cost = 10)` cho một điểm cuối nặng cho phép một yêu cầu tiêu thụ
mười token từ cùng một thùng.

### Bộ giới hạn theo khóa {#keyed-limiters}

```verum
public type KeyedRateLimiter<K> is { /* Map<K, Heap<RateLimiter>> */ };
```

Phân nhánh một bộ giới hạn cho mỗi khóa — theo IP, theo người dùng đã xác thực,
theo token API. Không gian khóa được giới hạn theo dung lượng trong ánh xạ kết
hợp với chính sách loại bỏ LRU để kẻ gọi độc hại không thể làm cạn kiệt bộ nhớ
bằng các khóa mới.

## Kết hợp trong đường ống Weft {#composition-in-a-weft-pipeline}

```verum
mount core.net.weft.service.{Layer, ServiceBuilder};
mount core.net.weft.backpressure.{RateLimitLayer};
mount core.net.proxy.{circuit_breaker.CircuitBreakerLayer,
                      retry.{RetryLayer, RetryBudget},
                      upstream_pool.UpstreamPool};

fn build_proxy(pool: UpstreamPool) -> Service {
    // `Service` là một GIAO THỨC (`core/net/weft/service.vr`) và không có
    // `builder`; kiểu thực hiện kết hợp các lớp là `ServiceBuilder`, và nó
    // bọc dịch vụ TRONG CÙNG — ở đây là trình xử lý, thứ SỞ HỮU nhóm kết nối —
    // rồi gọi `build()`.
    ServiceBuilder.new(proxy_handler(pool))
        .layer(RateLimitLayer.new(1000, 1000))      // rate_per_sec, burst
        .layer(CircuitBreakerLayer.new(5, 10_000, 3))
        .layer(RetryLayer.new(3)
                   .with_backoff(25, 1000)
                   .with_budget(RetryBudget.new(100)))
        .build()
}
```

Mỗi `Layer` triển khai cùng một giao thức (bọc một `Handler`, tạo ra một
`Handler` mới), do đó thứ tự xếp chồng ở trên đọc từ *trong ra ngoài*:
giới hạn tốc độ trước, sau đó ngắt mạch, rồi thử lại, và cuối cùng là trình
xử lý chạm tới nhóm thượng nguồn.

Các API lớp sử dụng những khai báo sau:

* lớp giới hạn tốc độ là **`RateLimitLayer`**
  (`core/net/weft/backpressure.vr`), được khởi tạo bằng
  `new(rate_per_sec, burst)`. `RateLimiter` là GIAO THỨC mà
  `TokenBucket` và các kiểu tương tự triển khai, và nó không có hàm tạo
  `token_bucket`;
* `RetryLayer.new` nhận **một** tham số, `max_attempts`. Backoff và budget
  là các phương thức builder — `.with_backoff(base_ms, max_ms)` và
  `.with_budget(..)` — không phải tham số theo vị trí, và lớp bọc là
  `Maybe.Some`, không bao giờ là `Some` trần;
* **`UpstreamPool` không phải là một lớp.** Nó không có `as_layer`, và việc
  đặt nó vào ngăn xếp là mô tả sai kiến trúc: nhóm kết nối là một tài nguyên
  mà trình xử lý trong cùng nắm giữ, không phải một lớp bọc quanh trình xử lý.
  Một lớp bọc lấy một `Handler`; nhóm kết nối là nơi trình xử lý được bọc cuối
  cùng gửi các byte đi.

## Lưu ý về hiệu năng {#performance-notes}

| Thao tác | Chi phí |
|-----------|------|
| `TokenBucket.try_admit` | 1 × fetch-sub nguyên tử + đọc đồng hồ — ~15 ns |
| Cho qua tại `CircuitBreaker` (trạng thái Closed) | 1 × nạp nguyên tử — ~5 ns |
| `UpstreamPool.acquire` (trúng) | 1 × Mutex + pop FIFO — ~80 ns |
| `UpstreamPool.acquire` (trượt, mở TCP mới) | giới hạn bởi HĐH — 0,1 ms tới 100 ms |
| `LoadBalancer.WeightedLeastConn.pick` | O(upstreams) — 1 nạp nguyên tử / mục |

Mọi phép toán nguyên tử đều sử dụng `MemoryOrdering.AcqRel` trên đường dẫn tiêu
thụ và `Release` trên đường dẫn nạp lại — đủ để ngăn việc sắp xếp lại thứ tự
mà không làm chậm đường dẫn nóng bằng `SeqCst`.

## Các giới hạn {#deferred}

| Tính năng | Trạng thái |
|---------|--------|
| Băm nhất quán / Maglev | Chưa triển khai |
| Lựa chọn lũy thừa hai (Power-of-two-choices) | Chưa triển khai |
| Ghép kênh HTTP/2 trên mỗi kết nối thượng nguồn | Chưa triển khai — một yêu cầu trên mỗi kết nối TCP |
| Chuyển giao KTLS / `io_uring send-zc` | Chưa triển khai |
| Sức khỏe thụ động dựa trên trình quan sát | Hook nội bộ đã nối; bề mặt công khai chưa ổn định |

## Xem thêm {#see-also}

- [`stdlib/net/weft`](/vi/docs/stdlib/net/weft/overview) — khung reverse-proxy
  rộng hơn mà các nguyên thủy này nằm bên trong.
- [`stdlib/net`](/vi/docs/stdlib/net) — các lớp nền tảng TCP, TLS, HTTP.
- [`stdlib/metrics`](/vi/docs/stdlib/metrics) — mỗi lớp ở đây đều bộc lộ các
  bộ đếm / biểu đồ tần suất theo định dạng Prometheus phục vụ khả năng quan sát.
