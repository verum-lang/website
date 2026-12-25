---
sidebar_position: 5
title: Đẩy dữ liệu từ máy chủ HTTP/3 (RFC 9114 §4.6 + §7.2.5)
description: Phát khung PUSH_PROMISE, vòng đời push_id, hạn mức MAX_PUSH_ID và CANCEL_PUSH.
locale: "vi"
canonicalId: "stdlib/net/http3/server-push"
canonicalSha256: "c1b695626a431e12"
slug: "/vi/docs/stdlib/net/http3/server-push"
---

# Đẩy dữ liệu từ máy chủ HTTP/3 — RFC 9114 §4.6 + §7.2.5 {#http-3-server-push-rfc-9114-4-6-7-2-5}

Tính năng đẩy dữ liệu từ máy chủ (server push) cho phép máy chủ gốc chủ động gửi trước
các phản hồi mà máy khách sẽ cần trước khi máy khách gửi yêu cầu. HTTP/3 giới hạn phạm vi
server push một cách tường minh: máy khách tham gia bằng cách quảng bá ngưỡng trần `MAX_PUSH_ID`,
máy chủ thông báo một lần đẩy bằng `PUSH_PROMISE` trên một luồng yêu cầu hiện có, và máy chủ
phân phối phản hồi được đẩy trên một luồng đẩy đơn hướng riêng biệt.

## Vòng đời {#lifecycle}

```
Client                    Server
──────                    ──────
MAX_PUSH_ID(n) ────────►                          ← nâng hạn mức
                        ◄──── PUSH_PROMISE(id,H)   ← thông báo trên luồng yêu cầu
                        ◄──── push stream (id)   ← mở luồng đơn hướng (loại 0x01)
                              [push_id][HEADERS][DATA...]
[tùy chọn]
CANCEL_PUSH(id) ───────►                          ← từ chối lượt đẩy đang chờ
                        ◄──── CANCEL_PUSH(id)    ← máy chủ từ chối
```

## PushEmitter (RFC 9114 §4.6) {#pushemitter-rfc-9114-4-6}

`core.net.h3.push` (được xuất lại bởi `core.net.h3.*`) cung cấp `PushEmitter`,
`PushReservation`, `PushError` và `PUSH_STREAM_TYPE`.

`PushEmitter.new()` khởi tạo mà chưa có cấp phép từ máy khách. Gọi `reserve(headers)`
trước khi có bất kỳ cấp phép nào sẽ trả về `PushError.BudgetExhausted { requested, limit }`.
`grant(0)` cho phép một lần đặt trước cho push ID `0`; các giới hạn cao hơn bao gồm cả
ID được quảng bá. Việc lặp lại một lần cấp phép hoặc truyền giá trị nhỏ hơn sẽ giữ nguyên
giới hạn cao nhất đã nhận trước đó.

Một lần gọi `reserve(encoded_headers)` thành công sẽ trả về `PushReservation`:

- `id(&self) -> UInt64` trả về push ID đã được cấp phát.
- `into_frame(self) -> H3Frame` trả về một `H3Frame.PushPromiseFrame` chứa
  push ID và các tiêu đề yêu cầu đã mã hóa QPACK được truyền cho `reserve`.

Truyền khung kết quả vào `core.net.h3.frame.encode_frame(&frame, &mut out)`
để tuần tự hóa `PUSH_PROMISE` trên luồng yêu cầu gốc:

```verum
mount core.collections.List;
mount core.net.h3.frame.{encode_frame};
mount core.net.h3.push.{PushEmitter, PushError};

let mut emitter = PushEmitter.new();
emitter.grant(3_u64);

let headers: List<Byte> = [0xD1_u8]; // QPACK indexed :method GET
let reservation = emitter.reserve(headers)?;
let push_id = reservation.id();

let promise = reservation.into_frame();
let mut wire: List<Byte> = List.new();
encode_frame(&promise, &mut wire);
```

Khi máy khách hủy một push ID, hãy ghi nhận bằng `mark_cancelled(push_id)` và
kiểm tra `is_cancelled(push_id)` trước khi mở hoặc ghi vào luồng đẩy.
`mark_client_goneaway(max_push_id)` ghi nhận ngưỡng `GOAWAY` của máy khách để
các lần đặt trước tiếp theo tại hoặc cao hơn `max_push_id` thất bại với
`PushError.ClientGoneAway`. `PushError` cũng định nghĩa `AlreadyCancelled(UInt64)`
cho các hàm gọi thực thi kiểm tra hủy ở tầng tích hợp.

`PushEmitter` quản lý cục bộ hạn mức push-ID phía máy chủ, tập hợp hủy và
ngưỡng trần `GOAWAY`; `H3Connection` tiếp nhận các khung `CANCEL_PUSH` và
`MAX_PUSH_ID` trên luồng điều khiển, trong khi việc mở và ghi các luồng đẩy
đơn hướng đầu-cuối do hàm gọi hoặc tầng tích hợp máy chủ điều phối.

## Khung PUSH_PROMISE (§7.2.5) {#pushpromise-frame-7-2-5}

```
PUSH_PROMISE Frame {
    Type (i) = 0x05,
    Length (i),
    Push ID (i),
    Encoded Field Section (..)   ← phần trường QPACK
}
```

Được phát trên *luồng yêu cầu* (không phải luồng đẩy). `Push ID`
xác định luồng đẩy đơn hướng nào mang phản hồi.
`Encoded Field Section` là phần trường QPACK cho các tiêu đề *yêu cầu*
mà máy chủ đang mô phỏng.

## Thân luồng đơn hướng đẩy (§4.6) {#push-uni-stream-body-4-6}

```
[varint 0x01]                   ← loại luồng = Push Stream
[varint push_id]                ← khớp với PUSH_PROMISE
[HEADERS frame]                 ← trạng thái phản hồi + tiêu đề phản hồi
[DATA frame × N]                ← thân phản hồi
[tùy chọn TRAILERS]
```

`core.net.h3.push.PUSH_STREAM_TYPE` định nghĩa byte loại luồng `0x01_u8`.
`core.net.h3.frame` cũng cung cấp `STREAM_TYPE_PUSH`,
`UniStreamType.PushStream(UInt64)`, `encode_stream_type` và
`decode_stream_type` để đóng khung và phân tích tiền tố luồng đơn hướng.

## Khung MAX_PUSH_ID (§7.2.7) {#maxpushid-frame-7-2-7}

```
MAX_PUSH_ID Frame {
    Type (i) = 0x0D,
    Length (i),
    Max Push ID (i),
}
```

Máy khách nâng ngưỡng trần bằng cách gửi `H3Frame.MaxPushIdFrame(id)` trên luồng
điều khiển của mình. Máy chủ có thể dùng các push ID tối đa bằng và bao gồm cả
giá trị tối đa đã được quảng bá.

## Khung CANCEL_PUSH (§7.2.3) {#cancelpush-frame-7-2-3}

```
CANCEL_PUSH Frame {
    Type (i) = 0x03,
    Length (i),
    Push ID (i),
}
```

Một trong hai phía có thể gửi `H3Frame.CancelPushFrame(push_id)`: máy khách để từ chối
một lời hứa đang chờ, hoặc máy chủ để thu hồi trước khi mở luồng đẩy. Nếu máy chủ đã
mở luồng rồi, nó đặt lại luồng với mã `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Cấu hình {#configuration}

Máy khách tắt tính năng đẩy dữ liệu từ máy chủ bằng cách bỏ qua `MAX_PUSH_ID`. Máy chủ có thể
bỏ qua lỗi đặt trước `PushError.BudgetExhausted` hoặc `PushError.ClientGoneAway`
và tiếp tục phục vụ yêu cầu ban đầu mà không thực hiện đẩy.

## Tài liệu tham chiếu {#references}

- `core/net/h3/push.vr`
- `vcs/specs/L2-standard/net/h3/push_emitter_typecheck.vr`
- `core/net/h3/frame.vr` — bộ mã hóa `PUSH_PROMISE` / `CANCEL_PUSH` / `MAX_PUSH_ID`
  và `UniStreamType`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr` — KAT chính xác từng byte cho
  `PUSH_PROMISE` + `CANCEL_PUSH` + `MAX_PUSH_ID`
