---
sidebar_position: 10
title: "Áp lực ngược & xả tải"
description: "Áp lực ngược ba tầng (poll_ready / kênh có giới hạn / điều khiển luồng). ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (kiểm soát tiếp nhận theo thời gian lưu trú), WFQ nhận biết tenant."
locale: "vi"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "ed5dcd6d83f60e56"
slug: "/vi/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` {#core-net-weft-backpressure}

Ba tầng áp lực ngược, không tầng nào có thể bị che giấu, mọi tầng
đều được định kiểu và tường minh.

Mã nguồn:

- `core/net/weft/backpressure.vr` — các tầng giới hạn cố định và
  kiểm soát tiếp nhận theo thời gian lưu trú CoDel.
- `core/net/weft/adaptive.vr` — điều khiển đồng thời thích ứng
  Vegas.

## Mô hình ba trục {#three-axis-model}

| Trục | Vị trí | Cơ chế |
|---|---|---|
| 1. `Service.poll_ready` | Mức giao thức dịch vụ | Trả về `Pending` (đầy dung lượng) hoặc `Err(Overloaded)` (từ chối). |
| 2. Kênh nursery có giới hạn | Giao tiếp liên tác vụ | Bên sản xuất chặn khi hàng đợi hạ lưu đầy. |
| 3. Điều khiển luồng tầng vận chuyển | Mức đường truyền | HTTP/2 `WINDOW_UPDATE`, tín dụng luồng HTTP/3, cửa sổ nhận TCP. |

Các hàng đợi ẩn (`mpsc` không giới hạn, cơ chế sinh tác vụ ngay lập
tức rồi bỏ mặc) **không thể** xuất hiện ngay từ khâu thiết kế — kênh
có giới hạn là mặc định của Verum và biến thể không giới hạn không
tồn tại trong thư viện chuẩn công khai.

## Tầng 1: `ConcurrencyLimitLayer` {#layer-1-concurrencylimitlayer}

Giới hạn số lượng yêu cầu khả dụng ở một số nguyên cố định.

```verum
// Một semaphore đang hoạt động, không phải giới hạn lưu tĩnh: tầng nắm giữ
// các giấy phép (permits), nên số lượng đang xử lý chính là của semaphore,
// không cần đồng bộ thêm trạng thái nào bên cạnh.
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> };

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

Hành vi:

- Theo dõi số lượng khả dụng hiện tại.
- `poll_ready` trả về `Pending` khi chạm ngưỡng giới hạn.
- `call` tăng bộ đếm trước khi điều phối và giảm sau khi hoàn tất.

Trường hợp sử dụng: bảo vệ một dịch vụ hạ lưu có giới hạn đồng thời
đã biết trước (ví dụ: cơ sở dữ liệu với nhóm kết nối nhỏ).

## Tầng 1: `RateLimitLayer` {#layer-1-ratelimitlayer}

Bộ giới hạn tốc độ theo thùng thẻ bài (token-bucket).

```verum
// Không có `RateConfig`. Hai con số là tham số hàm khởi tạo
// và thứ mà tầng lưu giữ chính là thùng thẻ bài đang chạy.
public type RateLimitLayer is { state: Shared<TokenBucket> };

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
}
```

Hành vi:

- Nạp lại thẻ bài với tốc độ `rps` mỗi giây.
- Giới hạn dung lượng thùng ở mức `burst`.
- `poll_ready` trả về `Pending` cho đến khi có sẵn một thẻ bài.
- `call` tiêu thụ một thẻ bài.

Ngữ nghĩa `Pending` có nghĩa là một máy khách nhận biết áp lực ngược
(hoặc tầng thượng lưu) nhìn nhận giới hạn này như một hàng đợi, chứ
không phải sự từ chối. Để từ chối thay thế, hãy bọc phần bên trong
bằng `LoadShedLayer`.

## Tầng 1: `LoadShedLayer` {#layer-1-loadshedlayer}

Chuyển đổi `Pending` từ tầng bên trong thành `Err(Overloaded)` ngay lập tức.

```verum
// Không tổng quát (generic) và không bọc dịch vụ bên trong — đây là một
// giá trị chính sách thuần túy để ngăn xếp tham vấn, mang theo Retry-After
// mà nó sẽ công bố khi xả tải.
public type LoadShedLayer is { retry_after_seconds: Int };

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // 1 second
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

Giá trị `poll_ready == Pending` từ dịch vụ bên trong được chuyển ngay
thành `call(req) -> Err(Overloaded)`. Phản hồi của framework là
503 Service Unavailable, kèm `retry_after_seconds` làm tiêu đề
`Retry-After`.

Trường hợp sử dụng: các máy chủ biên ưu tiên thất bại nhanh (fast-fail)
thay vì xếp hàng vô thời hạn. Máy khách thử lại sau khoảng trễ được gợi
ý, giúp máy chủ giải phóng khỏi việc duy trì độ sâu hàng đợi.

## Tầng 1: `AdaptiveConcurrencyLayer` (Vegas) {#layer-1-adaptiveconcurrencylayer-vegas}

Thuật toán giới hạn đồng thời của Netflix (Vegas), được chuyển thể sang Verum.

```verum
public type AdaptiveConcurrencyLayer is { /* opaque */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas() -> AdaptiveConcurrencyLayer;
}
```

Hành vi:

- Liên tục đo min-RTT (`alpha`) và RTT hiện tại.
- Nếu RTT hiện tại tăng lên tương đối so với alpha — dấu hiệu tích tụ
  hàng đợi ở hạ lưu — thu hẹp giới hạn đồng thời.
- Nếu RTT hiện tại bằng hoặc thấp hơn alpha — dung lượng chưa phải là
  nút thắt cổ chai — mở rộng giới hạn.
- Giới hạn co giãn lên tới trần, xuống tới sàn, theo bước có giảm chấn.

Tự tinh chỉnh: không cần chỉnh tay `max`. Kết hợp với `LoadShedLayer`
cho các tình huống ở biên nơi việc từ chối được ưu tiên hơn xếp hàng
khi quá tải.

## Tầng 1: `CoDelLayer` — tiếp nhận theo thời gian lưu trú {#layer-1-codellayer-sojourn-time-admission}

FQ-CoDel ở tầng ứng dụng.

```verum
// Không có `CoDelConfig` và không có sàn `min_concurrency`. Hai tham số
// tinh chỉnh nằm trực tiếp trên tầng bên cạnh trạng thái đang chạy.
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // target 5 ms, interval 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
}
```

Hành vi:

- Đọc tiêu đề `x-weft-submitted-at` do listener đóng dấu để tính thời
  gian lưu trú (sojourn time) của từng yêu cầu.
- Theo dõi thời gian lưu trú p95.
- Nếu p95 vượt quá `target_ms` trong `interval_ms` giây liên tiếp,
  thu hẹp giới hạn đồng thời bên trong đi 25 %.
- Nếu p95 duy trì dưới ngưỡng trong `interval_ms`, mở rộng thêm 25 %,
  tối đa đến mức trần mà tầng bên trong cho phép.

Trường hợp sử dụng: bảo vệ ứng dụng khỏi hiện tượng phình bộ đệm
(bufferbloat) ở tầng ứng dụng, độc lập với quản lý hàng đợi ở mức nhân.

## Tiếp nhận có trọng số theo tenant {#tenant-weighted-admission}

`WfqLayer.with_quantum_us(quantum)` tạo một bộ điều khiển tiếp nhận.
Lượng tử (quantum) mặc định từ `WfqLayer.new()` là 1.000 micro giây.
Đăng ký một trọng số dương bằng `register_tenant(name, weight)`. Việc cập
nhật trọng số vẫn giữ nguyên tín dụng tích lũy của tenant.

Mỗi lần gọi `admit(tenant, cost_us)` cộng thêm `quantum × weight` vào
tín dụng của tenant đó. Nếu số dư đủ bù đắp chi phí dương, bộ điều khiển
sẽ trừ chi phí và tiếp nhận yêu cầu. Nếu không, nó giữ lại tín dụng cho
lần thử tiếp theo. Chi phí không dương sẽ bị từ chối. Các tenant chưa
đăng ký dùng chung số dư `_default` khi giá trị mặc định đã được đăng ký.
Nếu chưa có giá trị mặc định, các yêu cầu của tenant chưa đăng ký có chi
phí dương sẽ được tiếp nhận.

Handler đọc `x-weft-tenant` và `x-weft-cost-us`. Nếu thiếu tenant, hệ
thống chọn `_default`. Nếu thiếu chi phí hoặc không phân tích được, hệ
thống chọn lượng tử đã cấu hình. Việc từ chối trả về `WeftError.Overloaded`
cho bên gọi.

## `select biased` cho vòng lặp sự kiện của handler {#select-biased-for-handler-event-loop}

Dành cho tác giả handler khi viết vòng lặp sự kiện kết nối:

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    req = low_priority_queue.recv().await => {
        if admission_limit.try_acquire() {
            handle(req).await
        } else {
            respond(503, "Retry-After: 5")
        }
    },
    _ = timeout(100.millis()).await => continue,
}
```

`select biased` kiểm tra các nhánh theo đúng thứ tự khai báo; nếu không
có `biased`, runtime sẽ ngẫu nhiên hóa thứ tự nhánh để tránh đói tài
nguyên (starvation). Dùng `biased` khi cần ưu tiên tường minh, dùng
`select` thông thường khi cần công bằng.

## Thứ tự kết hợp {#composition-order}

Một ngăn xếp áp lực ngược điển hình ở máy chủ biên:

```verum
let svc = ServiceBuilder.new(handler)
    .layer(WfqLayer.new())                       // or .with_quantum_us(n)
    .layer(CoDelLayer.new())                     // 5 ms target, 100 ms interval
    .layer(AdaptiveConcurrencyLayer.vegas(16, 4, 256))   // initial/min/max
    .layer(LoadShedLayer.default())              // converts Pending to Err
    .build();
```

Từ ngoài vào trong:

1. WFQ điều phối giữa các tenant — cổng công bằng.
2. CoDel thu hẹp độ đồng thời bên trong khi phình bộ đệm — cổng sức khỏe.
3. Vegas điều chỉnh thích ứng giới hạn đồng thời — cổng dung lượng.
4. LoadShed chuyển mọi `Pending` còn lại thành 503 — cổng thất bại nhanh.

## Chính sách xả tải {#load-shedding-policy}

Khi `poll_ready() == Err(Overloaded)`, framework phản hồi:

- HTTP/1.1 / HTTP/2 / HTTP/3: `503 Service Unavailable` kèm tiêu đề
  `Retry-After` (tính bằng giây).
- WebSocket: khung `Close` với mã 1013 (Try Again Later).
- Connect / gRPC: trạng thái `RESOURCE_EXHAUSTED` kèm gợi ý thử lại
  tương đương.

Giá trị retry-after được lấy từ gợi ý của tầng bị lỗi, hoặc mặc định
theo một hằng số riêng của từng tầng.

## Trạng thái {#status}

- **Hiện thực**: ConcurrencyLimit, RateLimit, LoadShed, thích ứng Vegas,
  CoDel, WFQ đã được hiện thực; phân mức ưu tiên SLA liên tenant chưa được
  hiện thực.
- **Tuân thủ**: các bài kiểm thử `backpressure_basic`, `adaptive_basic`,
  `codel_wfq_admission`, `slow_loris_pool_exhaustion` đều đạt.

## Tài liệu liên quan {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — đường ống HTTP/1.1](./connection)
- [Mô hình lỗi](./error)
