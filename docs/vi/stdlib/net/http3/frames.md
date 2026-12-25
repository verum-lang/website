---
sidebar_position: 2
title: "Khung HTTP/3 (RFC 9114 §7)"
description: "Bố cục đường truyền chính xác từng byte của mọi loại khung HTTP/3 trên các luồng yêu cầu, phản hồi và điều khiển."
locale: "vi"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/vi/docs/stdlib/net/http3/frames"
---

# Khung HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Mọi khung HTTP/3 đều có dạng chung:

```
HTTP/3 Frame Format {
    Type (i),              ← varint của QUIC
    Length (i),            ← varint của QUIC: số byte của tải trọng
    Frame Payload (..),
}
```

Các khung được truyền tải trên:

- **Luồng điều khiển (Control stream)** — luồng một chiều với tiền tố kiểu luồng `0x00`
  được mở một lần bởi mỗi bên; mang các khung `SETTINGS`, `CANCEL_PUSH`, `GOAWAY`, và
  `MAX_PUSH_ID`.
- **Luồng yêu cầu / phản hồi (Request / response streams)** — các luồng QUIC hai chiều do client khởi tạo
  (mã luồng `4 × N`, lên tới `2⁶² − 4`); mang `DATA`, `HEADERS`, và
  (server → client) `PUSH_PROMISE`.
- **Luồng đẩy (Push stream)** — luồng một chiều do server khởi tạo với tiền tố kiểu luồng
  `0x01` theo sau bởi varint `push_id`; mang `HEADERS` và `DATA`.

Cả Type và Length đều là số nguyên độ dài biến đổi QUIC (RFC 9000 §16). Các loại khung
không xác định trên luồng yêu cầu hoặc luồng điều khiển BẮT BUỘC phải được bỏ qua (RFC 9114 §7.2.8).
Các loại khung GREASE `0x1F × N + 0x21` từ RFC 8701 dùng để kiểm chứng nguyên tắc này.

## Danh mục khung {#frame-catalogue}

| Type | Tên | Điều khiển | Yêu cầu | Ngữ nghĩa |
|-----:|-----|:----------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Luồng byte phần thân |
| 0x01 | `HEADERS` | — | ✓ | Phần trường (field section) đã mã hóa QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Từ chối một lần đẩy từ server (varint `push_id`) |
| 0x04 | `SETTINGS` | ✓ | — | Danh sách tham số gồm các cặp varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Thông báo đẩy từ server (`push_id` + headers) |
| 0x07 | `GOAWAY` | ✓ | — | Tắt kết nối êm đẹp (`stream_id` hoặc `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Nâng hạn mức đẩy (`max_push_id`) |
| bất kỳ | `ReservedFrame` | cả hai | cả hai | Truyền thẳng qua; bỏ qua theo RFC 9114 §7.2.8 |

Trong `core.net.h3.frame`, `encode_frame(&H3Frame, &mut List<Byte>)` và
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` tuần tự hóa
và phân tích kiểu tổng `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Lỗi giải mã được trả về dưới dạng `H3FrameError`
(`Truncated`, `VarintFailure`, hoặc `InvalidValue(Text)`).

## Thân khung SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Các định danh đã đăng ký (`core.net.h3.frame` và `core.net.h3.settings`):

| ID | Tên | Mặc định | RFC |
|---:|-----|---------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Không chỉ định | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (tắt) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (tắt) | RFC 9297 |

`H3Settings.defaults()` lược bỏ định danh `0x06`. Để công bố một kích thước
phần trường chưa nén tối đa hữu hạn, hãy gọi `with_field_section_limit(n)`.
Giá trị 0 được mã hóa tường minh. Các giá trị lớn hơn `2⁶² − 1` (`QUIC_VARINT_MAX`) trả về
`H3Error.SettingOutOfRange` vì chúng không thể nằm gọn trong một số nguyên độ dài biến đổi QUIC.
`field_section_limit()` trả về `Maybe.None` khi đối tác bỏ qua
thiết lập này và `Maybe.Some(n)` khi đối tác cung cấp một giá trị. Các định danh chưa biết
được bảo toàn trong `H3Settings.extras`.
Xem [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

Khung `SETTINGS` chính xác từng byte với `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← kiểu SETTINGS
[0x04]        ← độ dài = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Xem [`frame_encode_kat`](#references) và
[`settings_codepoints`](#references).

## Tính hợp lệ của khung (§7.2) {#frame-legality-7-2}

| Khung | Trên luồng điều khiển | Trên luồng yêu cầu | Trên luồng đẩy |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | chỉ khung đầu tiên | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (server → client) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Kiểu `H3Frame` cung cấp hai phương thức vị từ:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Một khung bất hợp lệ trên sai loại luồng sẽ sinh ra
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (và một khung `SETTINGS`
trùng lặp sinh ra `H3Error.SettingsRepeat`); cả hai đều ánh xạ tới mã ứng dụng trên đường truyền
`H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Thiết lập kết nối {#connection-establishment}

Mỗi bên mở luồng điều khiển của mình bằng cách ghi tiền tố kiểu luồng (varint
`0x00` cho luồng điều khiển), theo ngay sau đó là một khung `SETTINGS`:

```
[0x00]                                ← kiểu luồng điều khiển (varint)
[0x04] [len] [settings entries...]    ← khung SETTINGS
[các khung điều khiển tiếp theo...]
```

Các loại luồng một chiều khác (`UniStreamType`, được mã hóa/giải mã bởi
`encode_stream_type` và `decode_stream_type`):

- **Luồng đẩy (Push stream)** — kiểu `0x01` (theo sau bởi varint `push_id`, do server khởi tạo)
- **Luồng bộ mã hóa QPACK** — kiểu `0x02`
- **Luồng bộ giải mã QPACK** — kiểu `0x03`

Mỗi điểm cuối tự phát ra các luồng một chiều riêng cho điều khiển, bộ mã hóa và bộ giải mã.
Xem [QPACK](./qpack).

## Luồng đẩy từ server (Server push) {#server-push-flow}

Client cho phép đẩy bằng cách công bố `MAX_PUSH_ID`; server gửi một
`PUSH_PROMISE` trên luồng yêu cầu tham chiếu tới một `push_id` tài nguyên được đẩy,
sau đó mở một luồng đẩy một chiều mang các header và phần thân phản hồi.

Bố cục đường truyền của `PUSH_PROMISE`:

```
[0x05]                          ← kiểu
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← phần trường QPACK
```

Điều khiển luồng:

- `CANCEL_PUSH(push_id)` — một trong hai bên từ chối một lần đẩy đang chờ xử lý.
- `MAX_PUSH_ID(id)` — client nâng hạn mức đẩy cho phép đối với server.

Xem [server push](./server-push).

## GOAWAY {#goaway}

Tín hiệu tắt kết nối êm đẹp trên luồng điều khiển. Tải trọng là một
varint duy nhất:

- **Từ server:** `stream_id` yêu cầu do client khởi tạo cuối cùng mà server
  sẽ xử lý.
- **Từ client:** `push_id` cuối cùng mà client sẽ chấp nhận.

Các luồng tiếp theo vượt quá định danh đó bị từ chối với mã
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Tài liệu tham khảo {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
