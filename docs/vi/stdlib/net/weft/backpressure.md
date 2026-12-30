---
sidebar_position: 10
title: "Áp lực ngược & xả tải"
description: "ConcurrencyLimitLayer, RateLimitLayer, LoadShedLayer, AdaptiveConcurrencyLayer (Vegas), CoDelLayer (kiểm soát tiếp nhận theo thời gian lưu trú) và WfqLayer công bằng theo tenant."
status: partial
status_detail: "core-tests/net/weft/backpressure vượt qua dưới trình thông dịch, bao phủ cạn kiệt burst của RateLimitLayer, LoadShedLayer, CoDelLayer, ConcurrencyLimitLayer và WfqLayer; AdaptiveConcurrencyLayer và tính tương đương AOT gốc cần xác thực riêng biệt."
locale: "vi"
canonicalId: "stdlib/net/weft/backpressure"
canonicalSha256: "3674ea7b9e025613"
slug: "/vi/docs/stdlib/net/weft/backpressure"
---

# `core.net.weft.backpressure` & `core.net.weft.adaptive` {#core-net-weft-backpressure-core-net-weft-adaptive}

Weft áp đặt áp lực ngược định kiểu, tường minh xuyên suốt ba trục:

| Trục | Tầng | Cơ chế |
| --- | --- | --- |
| 1. Middleware tiếp nhận | `core.net.weft.{backpressure, adaptive}` | Thất bại nhanh `WeftError.Overloaded` (HTTP 503) qua semaphore, thùng token CAS, giới hạn Vegas, cổng lưu trú CoDel, hoặc WFQ theo tenant |
| 2. Độ sẵn sàng dịch vụ & hàng đợi có giới hạn | `core.net.weft.service`, `core.async` | `Service.poll_ready` / `Permit` affine và các kênh có giới hạn |
| 3. Điều khiển luồng tầng vận chuyển | `core.net.{tcp, http2, quic}` | Cửa sổ nhận TCP, `WINDOW_UPDATE` của HTTP/2, tín dụng luồng/kết nối QUIC |

`ConcurrencyLimitLayer`, `RateLimitLayer`, `CoDelLayer`, `WfqLayer` và `AdaptiveConcurrencyLayer` cài đặt `Layer<H>` cho `H: Handler` với `H.Error: From<WeftError>`, từ chối lưu lượng vượt mức bằng `WeftError.Overloaded` (`WeftErrorCategory.ErrTransient`, HTTP `503 Service Unavailable`). `LoadShedLayer` cài đặt `Layer<H>` cho mọi `H: Handler` (không có ràng buộc `From<WeftError>`) và đóng dấu tiêu đề `retry-after` lên các phản hồi `Result.Ok` `503` mà tự nó không phát ra `WeftError.Overloaded`. Mỗi tầng bọc `H` vào kiểu handler công khai tương ứng (`ConcurrencyLimitHandler<H>`, `RateLimitHandler<H>`, `LoadShedHandler<H>`, `AdaptiveConcurrencyHandler<H>`, `CoDelHandler<H>`, `WfqHandler<H>`).

## Bắt đầu nhanh {#quick-start}

Kiểm thử trực tiếp trong bộ nhớ các cơ chế kiểm soát tiếp nhận của `RateLimitLayer`, `LoadShedLayer` và `AdaptiveConcurrencyLayer` (Vegas):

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

Áp đặt giới hạn cứng lên số lời gọi `handle` đang thực thi đồng thời bằng `core.sync.Semaphore`:

```verum
public type ConcurrencyLimitLayer is { permits: Shared<Semaphore> }; // trường riêng tư

implement ConcurrencyLimitLayer {
    public fn new(max_in_flight: Int) -> ConcurrencyLimitLayer;
}
```

`ConcurrencyLimitHandler.handle` gọi `permits.try_acquire_guard()` không chặn. Khi hết giấy phép, nó thất bại nhanh với `WeftError.Overloaded` thay vì xếp hàng vô thời hạn. Bộ bảo vệ semaphore tự động giải phóng khi handler bên trong hoàn tất.

## `RateLimitLayer` {#ratelimitlayer}

Bộ giới hạn tốc độ thùng token nguyên tử không khóa được chia sẻ giữa các yêu cầu đồng thời:

```verum
public type RateLimitLayer is { state: Shared<TokenBucket> }; // trường riêng tư (`TokenBucket` là nội bộ)

implement RateLimitLayer {
    public fn new(rate_per_sec: Int, burst: Int) -> RateLimitLayer;
    public fn try_consume(&self) -> Bool;
}
```

- Lưu trữ dự trữ dưới mức token (`tokens * 1000`) và nạp lại qua vòng lặp CAS sử dụng `MemoryOrdering.AcqRel` / `Acquire` để các lần rút đồng thời không bao giờ bị mất trong lúc nạp lại.
- Khi `try_consume()` trả về `false`, `RateLimitHandler` thất bại nhanh với `WeftError.Overloaded`.
- Hãy ưu tiên `RateLimitLayer` hơn `core.net.proxy.rate_limit.TokenBucket` (vốn là một chủ sở hữu `&mut self`) bất cứ khi nào bộ giới hạn được chia sẻ giữa nhiều tác vụ handler.

## `LoadShedLayer` {#loadshedlayer}

Đóng dấu tiêu đề phản hồi `retry-after` (tính bằng giây) lên các phản hồi `Result.Ok` HTTP `503` do handler hạ lưu phát ra (các giá trị `Result.Err` đi thẳng qua không thay đổi):

```verum
public type LoadShedLayer is {
    public retry_after_seconds: Int,
};

implement LoadShedLayer {
    public fn default() -> LoadShedLayer;                    // hàm tạo gắn liền (1 giây)
    public fn with_retry_after(seconds: Int) -> LoadShedLayer;
}
```

## `AdaptiveConcurrencyLayer` (Vegas) {#adaptiveconcurrencylayer-vegas}

Giới hạn đồng thời tự tinh chỉnh trong `core.net.weft.adaptive` dựa trên thuật toán tắc nghẽn TCP Vegas:

```verum
public type AdaptiveConcurrencyLayer is { /* mờ (opaque) */ };

implement AdaptiveConcurrencyLayer {
    public fn vegas(initial: Int, min_limit: Int, max_limit: Int) -> AdaptiveConcurrencyLayer;
    public fn default() -> AdaptiveConcurrencyLayer;
    public fn current_limit(&self) -> Int;
    public fn current_inflight(&self) -> Int;
}
```

Theo dõi RTT tối thiểu quan sát được so với RTT hiện tại: khi độ trễ tăng (báo hiệu hàng đợi hạ lưu đang dồn), nó thu hẹp giới hạn đồng thời về phía `min_limit`; khi độ trễ giữ gần mức tối thiểu, nó nới rộng về phía `max_limit`.

## `CoDelLayer` — tiếp nhận theo thời gian lưu trú (RFC 8289) {#codellayer-sojourn-time-admission-rfc-8289}

Kiểm soát tiếp nhận Trễ có kiểm soát (Controlled Delay) ở tầng ứng dụng:

```verum
// Tất cả các trường đều riêng tư (`CoDelState` là nội bộ).
public type CoDelLayer is {
    target_ms:   Int,
    interval_ms: Int,
    state:       Shared<CoDelState>,
};

implement CoDelLayer {
    public fn new() -> CoDelLayer;      // mục tiêu 5 ms, khoảng 100 ms
    public fn with_target_interval(target_ms: Int, interval_ms: Int) -> CoDelLayer;
    public fn should_drop(&self, sojourn_ms: Int) -> Bool;
}
```

- `CoDelHandler` đọc `x-weft-submitted-at` (do `core.net.weft.connection.serve_http1` và `core.net.weft.http3` đóng dấu) để tính thời gian lưu trú theo mili giây.
- Theo dõi thời gian lưu trú tối thiểu quan sát được trong mỗi cửa sổ trượt `interval_ms`. Khi giá trị tối thiểu của cửa sổ vượt quá `target_ms`, CoDel chuyển sang chế độ loại bỏ và từ chối yêu cầu với `WeftError.Overloaded` theo khoảng kiểm soát dưới tuyến tính `interval_ms / sqrt(drop_count)` cho đến khi giá trị tối thiểu của cửa sổ quay về nhỏ hơn hoặc bằng `target_ms`.

## `WfqLayer` — xoay vòng thâm hụt công bằng theo tenant {#wfqlayer-tenant-fair-deficit-round-robin}

`WfqLayer` cung cấp cơ chế tiếp nhận xoay vòng thâm hụt O(1) giữa các tenant:

```verum
implement WfqLayer {
    public fn new() -> WfqLayer;                             // lượng tử mặc định 1000 us
    public fn with_quantum_us(quantum: Int) -> WfqLayer;
    public fn register_tenant(&self, name: Text, weight: Int);
    public fn admit(&self, tenant: &Text, cost_us: Int) -> Bool;
}
```

- `register_tenant(name, weight)` nhận `Text` sở hữu, thêm hoặc cập nhật trọng số dương của một tenant trong khi bảo toàn số dư thâm hụt tích lũy của nó.
- `admit(&tenant, cost_us)` mượn `&Text`, cộng `quantum_us * weight` và tiếp nhận yêu cầu nếu số dư đủ bù cho `cost_us` dương, khấu trừ `cost_us` trong một phép cập nhật CAS nguyên tử duy nhất. Các chi phí không dương bị từ chối.
- `WfqHandler` đọc `x-weft-tenant` (mặc định `_default`; các tenant chưa đăng ký có chi phí dương được cho qua khi không có khe `_default` nào được đăng ký) và `x-weft-cost-us` (mặc định `quantum_us`), trả về `WeftError.Overloaded` khi từ chối.

## Ví dụ kết hợp {#composition-example}

Truyền từng tầng **theo tham chiếu** (`&layer`) vào `ServiceBuilder.layer`. Lưu ý rằng `LoadShedLayer` chỉ đóng dấu `retry-after` lên các phản hồi `Result.Ok` `503`; `Result.Err(WeftError.Overloaded)` được trả về bởi `WfqLayer`, `CoDelLayer` hoặc `AdaptiveConcurrencyLayer` đi thẳng qua `LoadShedHandler` không thay đổi trừ khi được kết xuất thành `Response` trước:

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

    // Thứ tự thực thi đầu vào: shed -> vegas -> codel -> wfq -> handler.
    let _svc = ServiceBuilder.new(handler)
        .layer(&wfq)
        .layer(&codel)
        .layer(&vegas)
        .layer(&shed)
        .build();
}
```

## `select biased` trong các vòng lặp handler tùy chỉnh {#select-biased-in-custom-handler-loops}

Khi viết các vòng lặp sự kiện ưu tiên tùy chỉnh, `select biased` thăm dò các nhánh theo đúng thứ tự khai báo (`select` thường ngẫu nhiên hóa các nhánh sẵn sàng để bảo đảm công bằng):

```verum
select biased {
    _ = shutdown_signal.await => return drain_and_stop(),
    req = high_priority_queue.recv().await => handle_critical(req).await,
    req = normal_queue.recv().await => handle(req).await,
    _ = sleep_ms(100).await => continue,
}
```

## Giới hạn đã biết {#known-limitations}

- Xả tải nhận biết độ ưu tiên qua tiêu đề yêu cầu hiện chưa được cài đặt trong `LoadShedLayer` (mọi yêu cầu được đối xử đồng nhất).
- Chiếm quyền SLA xuyên tenant hiện chưa được cài đặt trong `WfqLayer`.

## Xem thêm {#see-also}

- [Service / Layer / ServiceBuilder](./service)
- [Connection — đường ống HTTP/1.1](./connection)
- [Mô hình lỗi](./error)
- [`core.net.proxy`](/vi/docs/stdlib/proxy) — bộ giới hạn tốc độ độc lập, bộ ngắt mạch và ngân sách thử lại.
