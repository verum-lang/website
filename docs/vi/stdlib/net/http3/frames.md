---
sidebar_position: 2
title: "Khung HTTP/3 (RFC 9114 §7)"
description: "Bố cục đường truyền của mọi loại khung HTTP/3, quy tắc hợp lệ trên luồng, các định danh SETTINGS, tiền tố luồng một chiều và ngữ nghĩa GOAWAY."
status: partial
status_detail: "Bộ mã hóa/giải mã khung HTTP/3 và các hàm trợ giúp loại luồng đã được triển khai trong core.net.h3.{frame, settings} và có độ bao phủ tuân thủ một phần trên trình thông dịch trong core-tests/net/h3/frame, core-tests/net/h3/settings và core-tests/net/h3; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/vi/docs/stdlib/net/http3/frames"
---

# Khung HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Mọi khung HTTP/3 đều dùng chung định dạng đường truyền RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // số nguyên độ dài biến đổi QUIC
    Length (i),            // số nguyên độ dài biến đổi QUIC: độ dài byte của phần tải
    Frame Payload (..),
}
```

Các khung di chuyển trên ba loại luồng QUIC:

- **Luồng điều khiển (Control stream)** — luồng một chiều có tiền tố kiểu luồng `0x00`, được mở một lần bởi mỗi bên; mang `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` và `MAX_PUSH_ID`.
- **Luồng yêu cầu / phản hồi (Request / response streams)** — các luồng hai chiều do máy khách khởi tạo (ID `4 * N`); mang `DATA`, `HEADERS` và (từ máy chủ tới máy khách) `PUSH_PROMISE`.
- **Luồng đẩy (Push streams)** — các luồng một chiều do máy chủ khởi tạo có tiền tố kiểu luồng `0x01` theo sau bởi `push_id`; mang `HEADERS` và `DATA`.

Các loại khung chưa biết trên luồng yêu cầu hoặc điều khiển được bảo toàn dưới dạng `H3Frame.ReservedFrame` và bị bỏ qua theo RFC 9114 §7.2.8 (bao gồm các loại GREASE `0x1F * N + 0x21`).

## Bắt đầu nhanh {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Thêm tiền tố 0x00 cho luồng điều khiển, theo sau là một khung SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Giải mã tiền tố luồng một chiều rồi đến khung SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Danh mục khung {#frame-catalogue}

| Loại | Tên | Điều khiển | Yêu cầu | Ngữ nghĩa |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Có | Luồng byte phần thân |
| `0x01` | `HEADERS` | — | Có | Phần trường đã mã hóa QPACK |
| `0x03` | `CANCEL_PUSH` | Có | — | Từ chối một lần đẩy từ máy chủ (varint `push_id`) |
| `0x04` | `SETTINGS` | Có | — | Danh sách tham số gồm các cặp varint `(id, value)` |
| `0x05` | `PUSH_PROMISE` | — | Có | Thông báo đẩy từ máy chủ (`push_id` + headers) |
| `0x07` | `GOAWAY` | Có | — | Tắt kết nối êm dịu (`stream_id` hoặc `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Có | — | Nâng trần ID đẩy của máy chủ |
| khác | `ReservedFrame` | Có | Có | Khung mở rộng hoặc GREASE bị bỏ qua (RFC 9114 §7.2.8) |

`core.net.h3.frame` cung cấp `encode_frame(&H3Frame, &mut List<Byte>)` và `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` trên `H3Frame` (`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Lỗi giải mã báo cáo `H3FrameError` (`Truncated`, `VarintFailure` hoặc `InvalidValue(Text)`).

## Khung `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Các định danh đã đăng ký trong `core.net.h3.frame` (ba mục đầu tiên được tái xuất từ `core.net.h3`):

| ID | Hằng số | Mặc định | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Không chỉ định | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (tắt) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (tắt) | RFC 9297 |

`H3Settings.defaults()` lược bỏ `0x06`. Gọi `with_field_section_limit(n)` để công bố giới hạn kích thước tiêu đề chưa nén hữu hạn (bao gồm `0`); các giá trị vượt quá `2⁶² − 1` trả về `H3Error.SettingOutOfRange`. `field_section_limit()` trả về `Maybe.None` khi bị lược bỏ và `Maybe.Some(n)` khi được cung cấp. Các định danh chưa biết được bảo toàn bên trong `H3Settings` (trường `extras` của nó là riêng tư) và có thể được kiểm tra qua `H3Settings.to_entries(&self)`.

Ví dụ khung `SETTINGS` với `qpack_max_table_capacity = 4` và `max_field_section_size = 8`:

```text
[0x04]        // loại SETTINGS
[0x04]        // độ dài = 4 byte
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Tính hợp lệ trên luồng (§7.2) {#stream-legality-7-2}

| Khung | Luồng điều khiển | Luồng yêu cầu | Luồng đẩy |
| --- | :---: | :---: | :---: |
| `DATA` | Không | Có | Có |
| `HEADERS` | Không | Có | Có |
| `CANCEL_PUSH` | Có | Không | Không |
| `SETTINGS` | Chỉ khung đầu tiên | Không | Không |
| `PUSH_PROMISE` | Không | Có (máy chủ tới máy khách) | Không |
| `GOAWAY` | Có | Không | Không |
| `MAX_PUSH_ID` | Có | Không | Không |
| `ReservedFrame` | Có | Có | Có |

`H3Frame` phơi bày `is_control_stream_legal(&self) -> Bool` và `is_request_stream_legal(&self) -> Bool`. Khung đặt sai vị trí tạo ra `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, và khung `SETTINGS` trùng lặp tạo ra `H3Error.SettingsRepeat`; cả hai đều ánh xạ tới mã đường truyền `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Tiền tố luồng một chiều (§6.2) {#unidirectional-stream-prefixes-6-2}

Mỗi bên mở luồng điều khiển của mình bằng tiền tố varint `0x00` theo ngay sau bởi `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // khung SETTINGS
[các khung điều khiển tiếp theo...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` trong `core.net.h3.frame`) bao phủ:

- `0x00` — Luồng điều khiển (`STREAM_TYPE_CONTROL`)
- `0x01` — Luồng đẩy (`STREAM_TYPE_PUSH`, theo sau bởi varint `push_id`)
- `0x02` — Luồng bộ mã hóa QPACK
- `0x03` — Luồng bộ giải mã QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Tín hiệu tắt kết nối êm dịu trên luồng điều khiển mang theo một varint:

- **Từ máy chủ tới máy khách**: `stream_id` yêu cầu do máy khách khởi tạo cuối cùng mà máy chủ sẽ xử lý.
- **Từ máy khách tới máy chủ**: `push_id` cuối cùng mà máy khách sẽ chấp nhận.

Các luồng vượt quá ngưỡng đó bị từ chối với `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Xem thêm {#see-also}

- [Tổng quan `core.net.h3`](/vi/docs/stdlib/net/http3/) — bản đồ mô-đun và trạng thái tuân thủ.
- [QPACK](/vi/docs/stdlib/net/http3/qpack) — mã hóa phần trường bên trong `HEADERS` và `PUSH_PROMISE`.
- [Đẩy từ máy chủ](/vi/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` và `CANCEL_PUSH`.
