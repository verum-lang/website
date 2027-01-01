---
sidebar_position: 5
title: "Đẩy dữ liệu từ máy chủ HTTP/3 (RFC 9114 §4.6 + §7.2.5)"
description: "Theo dõi ngân sách PushEmitter, phát khung PUSH_PROMISE, đóng khung luồng đẩy, MAX_PUSH_ID và CANCEL_PUSH."
status: partial
status_detail: "PushEmitter, PushReservation và các bộ mã hóa/giải mã khung đẩy trong core.net.h3.{push, frame} có độ bao phủ tuân thủ một phần trên trình thông dịch trong core-tests/net/h3/push và core-tests/net/h3/frame; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "6dd26eb50482c0cd"
slug: "/vi/docs/stdlib/net/http3/server-push"
---

# Đẩy dữ liệu từ máy chủ HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Tính năng đẩy dữ liệu từ máy chủ (server push) của HTTP/3 hoàn toàn mang tính chọn tham gia (opt-in): máy khách quảng bá một ngân sách đẩy qua `MAX_PUSH_ID`, máy chủ đặt chỗ và thông báo một lượt đẩy qua `PUSH_PROMISE` trên một luồng yêu cầu hiện có, và máy chủ phân phối phản hồi được đẩy trên một luồng đẩy đơn hướng riêng biệt (`0x01`).

## Bắt đầu nhanh {#quick-start}

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

fn main() {
    let mut emitter = PushEmitter.new();
    let headers: List<Byte> = [0xD1_u8]; // :method GET theo chỉ mục QPACK

    // Trước khi có cấp phép MAX_PUSH_ID từ máy khách, các lần đặt chỗ thất bại với BudgetExhausted.
    assert(emitter.reserve(headers.clone()) is Result.Err(PushError.BudgetExhausted { .. }));

    // Cấp phép các ID đẩy bao gồm cả 0..=1, đặt chỗ ID 0 và mã hóa khung PUSH_PROMISE của nó.
    emitter.grant(1_u64);
    let reservation = emitter.reserve(headers.clone()).unwrap();
    assert_eq(reservation.id(), 0_u64);

    let promise = reservation.into_frame();
    let mut wire: List<Byte> = List.new();
    encode_frame(&promise, &mut wire);
    assert(wire.len() > 0);

    // Theo dõi CANCEL_PUSH và ngưỡng trần GOAWAY từ máy khách.
    emitter.mark_cancelled(1_u64);
    assert(emitter.is_cancelled(1_u64));
    emitter.mark_client_goneaway(1_u64);
    assert(emitter.reserve(headers) is Result.Err(PushError.ClientGoneAway));
    print(f"h3 push ok: {wire.len()}B\n");
}
```

## Vòng đời {#lifecycle}

```text
Client                    Server
------                    ------
MAX_PUSH_ID(n) --------->                           // nâng ngân sách bao gồm cả n
                        <----- PUSH_PROMISE(id, H)  // thông báo trên luồng yêu cầu
                        <----- push uni-stream (id) // loại 0x01 + push_id + HEADERS + DATA
[tùy chọn]
CANCEL_PUSH(id) -------->                           // từ chối lượt đẩy đang chờ
                        <----- CANCEL_PUSH(id)      // máy chủ rút lại lượt đẩy
```

## `PushEmitter` (`core.net.h3.push`) {#pushemitter-core-net-h3-push}

`core.net.h3.push` (được tái xuất bởi `core.net.h3`) cung cấp `PushEmitter`, `PushReservation`, `PushError`, và `PUSH_STREAM_TYPE` (`0x01_u8`).

### Tóm tắt API {#api-summary}

| Ký hiệu | Chữ ký / Vai trò | Hành vi |
|---|---|---|
| `PUSH_STREAM_TYPE` | `UInt8 = 0x01_u8` | Byte tiền tố của luồng đẩy đơn hướng (RFC 9114 §6.2.2; `Byte` là bí danh của `UInt8`). |
| `PushEmitter.new()` | `() -> PushEmitter` | Tạo một emitter chưa có ngân sách đẩy cho đến khi gọi `grant(...)`. |
| `emitter.grant(max_id)` | `(&mut self, UInt64)` | Nâng ngưỡng trần `MAX_PUSH_ID` bao gồm cả đầu mút (không bao giờ hạ thấp cấp phép hiện có). |
| `emitter.reserve(headers)` | `(&mut self, List<Byte>) -> Result<PushReservation, PushError>` | Cấp phát ID đẩy tiếp theo trong ngân sách hoặc trả về `BudgetExhausted` / `ClientGoneAway`. |
| `emitter.mark_cancelled(id)` / `is_cancelled(id)` | `(&mut self, UInt64)` / `(&self, UInt64) -> Bool` | Theo dõi các khung `CANCEL_PUSH` trước khi mở luồng đẩy. |
| `emitter.mark_client_goneaway(max_id)` | `(&mut self, UInt64)` | Giới hạn các lần đặt chỗ tương lai ở mức giới hạn push-ID `GOAWAY` của máy khách. |
| `reservation.id()` / `into_frame()` | `(&self) -> UInt64` / `(self) -> H3Frame` | Đọc ID đẩy đã đặt chỗ hoặc chuyển đổi thành `H3Frame.PushPromiseFrame`. |

- `PushEmitter.new()` khởi tạo mà chưa có cấp phép từ máy khách; gọi `reserve(headers)` trước khi có cấp phép trả về `PushError.BudgetExhausted { requested, limit }`.
- `grant(max_id)` đặt ngưỡng trần bao gồm cả đầu mút (`grant(0_u64)` cho phép ID đẩy `0`). Các cấp phép thấp hơn hoặc trùng lặp giữ nguyên giới hạn cao nhất đã nhận.
- `reserve(encoded_headers)` trả về `Result<PushReservation, PushError>`, phơi bày `id(&self) -> UInt64` và `into_frame(self) -> H3Frame` (tạo ra `H3Frame.PushPromiseFrame`; xem [Bắt đầu nhanh](#quick-start)).
- Ghi nhận các hủy bỏ từ máy khách bằng `mark_cancelled(push_id)` và kiểm tra bằng `is_cancelled(push_id)` trước khi mở một luồng đẩy.
- Ghi nhận giới hạn `GOAWAY` của máy khách bằng `mark_client_goneaway(max_push_id)` để các lần đặt chỗ tiếp theo tại hoặc cao hơn `max_push_id` trả về `PushError.ClientGoneAway`. `PushError.AlreadyCancelled(UInt64)` khả dụng để thực thi hủy bỏ ở tầng tích hợp.
- `PushEmitter` theo dõi ngân sách đẩy, các lượt hủy và ngưỡng trần `GOAWAY` tại chỗ; `H3Connection.on_control_frame` hiện chấp nhận `MAX_PUSH_ID` và `CANCEL_PUSH` như các thao tác không làm gì (no-op) mà không cập nhật trạng thái đẩy, vì vậy việc đấu nối `PushEmitter` và mở/ghi các luồng đẩy đơn hướng đầu-cuối được xử lý bởi tầng tích hợp máy chủ.

## Đóng khung trên đường truyền {#wire-framing}

### `PUSH_PROMISE` (`0x05`, §7.2.5) {#pushpromise-0x05-7-2-5}

```text
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..),   // các tiêu đề yêu cầu giả lập được mã hóa QPACK
}
```

### Luồng đẩy đơn hướng (§4.6) {#push-unidirectional-stream-4-6}

```text
[varint 0x01]                     // STREAM_TYPE_PUSH / PUSH_STREAM_TYPE
[varint push_id]                  // khớp với PUSH_PROMISE
[khung HEADERS]                   // trạng thái + tiêu đề của phản hồi được đẩy
[khung DATA * N]                  // thân của phản hồi được đẩy
[khung HEADERS cuối tùy chọn]
```

`core.net.h3.frame` cung cấp `STREAM_TYPE_PUSH`, `UniStreamType.PushStream(UInt64)`, `encode_stream_type`, và `decode_stream_type`.

### `MAX_PUSH_ID` (`0x0D`) và `CANCEL_PUSH` (`0x03`) {#maxpushid-0x0d-and-cancelpush-0x03}

- **`H3Frame.MaxPushIdFrame(id)`**: được máy khách gửi trên luồng điều khiển của nó để cho phép các ID đẩy lên tới và bao gồm `id`. Bỏ qua `MAX_PUSH_ID` sẽ giữ server push ở trạng thái tắt.
- **`H3Frame.CancelPushFrame(push_id)`**: được một trong hai bên gửi để hủy bỏ một lượt đẩy đang chờ. Nếu máy chủ đã mở luồng đẩy, nó sẽ đặt lại luồng đó với mã `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Xem thêm {#see-also}

- [Tổng quan `core.net.h3`](/vi/docs/stdlib/net/http3/) — bản đồ mô-đun và trạng thái tuân thủ.
- [Các khung HTTP/3](/vi/docs/stdlib/net/http3/frames) — các loại luồng điều khiển và luồng đơn hướng.
- [QPACK](/vi/docs/stdlib/net/http3/qpack) — mã hóa các tiêu đề yêu cầu giả lập cho `PUSH_PROMISE`.
