---
sidebar_position: 2
title: Khung QUIC (RFC 9000 §19)
description: Bố cục truyền tin chính xác từng byte và phân loại mọi loại khung QUIC trong core.net.quic.frame.
locale: "vi"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/vi/docs/stdlib/net/quic/frames"
---

# Khung QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Mỗi gói tin QUIC mang theo một chuỗi các khung (frame). Tầng khung nằm trong
`core.net.quic.frame` (`core/net/quic/frame.vr`) và cung cấp một kiểu tổng
`QuicFrame` duy nhất với 24 biến thể. Số lượng biến thể khác với số lượng
mã loại RFC vì một số mã truyền dùng chung một biến thể (`AckFrame` bao phủ
`0x02`/`0x03`, `StreamFrame` bao phủ `0x08`–`0x0F`, `Datagram` bao phủ
`0x30`/`0x31`) trong khi một số khái niệm lại tách ra thành nhiều biến thể
(`MaxStreamsBidi` / `MaxStreamsUni`, `StreamsBlockedBidi` /
`StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). Biến thể cuối cùng là `Datagram`, từ RFC 9221.
Mỗi khung được tuần tự hóa theo dạng:

```
Type (QUIC varint) || [các trường đặc thù của khung]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`, và
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` xử lý việc
tuần tự hóa và phân tích cú pháp trên đường truyền; lỗi giải mã báo về
`FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)`, hoặc
`VarintFailure`).

## Danh mục khung {#frame-catalogue}

| Loại | Tên | Gợi ACK | Thăm dò | Mô-đun | KAT |
|-----:|-----|:-------:|:-------:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 tổ hợp cờ) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (transport) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (app) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (không độ dài / có độ dài) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Cột "Gợi ACK" quyết định liệu đối tác có PHẢI gửi một ACK trong khoảng
`max_ack_delay` hay không. Cột "Thăm dò" đánh dấu các khung CÓ THỂ di chuyển
trên một đường dẫn chưa được xác thực (RFC 9000 §9.1). `QuicFrame` cung cấp
ba vị từ công khai trong `core/net/quic/frame.vr`: `is_ack_eliciting()`,
`is_probing()`, và `is_flow_controlled()` (chỉ trả về `true` cho `StreamFrame`).

## Mã hóa số nguyên độ dài thay đổi {#variable-length-integer-encoding}

Mọi trường khung được gắn nhãn `(i)` trong RFC 9000 đều là một QUIC varint (§16).
2 bit cao nhất của byte đầu tiên mã hóa tổng độ dài:

| Tiền tố | Độ dài | Khoảng giá trị |
|:-------:|:------:|----------------|
| `00` | 1 byte | 0 ..= 63 |
| `01` | 2 byte | 0 ..= 16,383 |
| `10` | 4 byte | 0 ..= 2³⁰ − 1 |
| `11` | 8 byte | 0 ..= 2⁶² − 1 |

Hàm gốc nằm trong `core.encoding.varint` với các tên `quic_encode`,
`quic_encode_into` và `quic_decode`. Mọi ví dụ minh họa của RFC 9000 §A.1 đều
được bao phủ trong [`varint_examples_errors_kat`](#references):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## Byte loại khung STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) mã hóa ba bit cờ ngay trong chính byte loại:

```
Type = 0b00001OLF   trong đó
  O = bit OFF (có trường offset)
  L = bit LEN (có trường length)
  F = bit FIN (khung cuối cùng trên luồng này)
```

`core.net.quic.frame.encode_frame` luôn bật `L`, bật `O` nếu và chỉ nếu
`offset > 0`, và đặt `F` theo trường `fin` của khung. Các giá trị byte loại
thu được là:

| Loại | Điều kiện |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Các giá trị `0x08`, `0x09`, `0x0C` và `0x0D` hợp lệ trên đường truyền (bit `LEN`
bằng 0 — độ dài suy ra từ gói tin bao quanh) và được `decode_frame` chấp nhận.
`encode_frame` chỉ phát ra các dạng có bật `L` để nhiều khung có thể được gộp
chung bên trong một gói tin.

Trong `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(đi kèm với `AssemblyBudget.from_caps`) tính toán toàn bộ khung đã mã hóa đối
chiếu với không gian gói tin và cửa sổ tắc nghẽn. Chỉ các byte ứng dụng mới
được phát đi mới tiêu tốn hạn mức điều khiển luồng kết nối. Một luồng đã đóng
có thể phát ra một `FIN` rỗng khi phần tiêu đề của nó vừa đủ chỗ, ngay cả khi
hạn mức dữ liệu bằng không. Các khung mới bắt đầu tại độ lệch chưa gửi tiếp
theo, và con trỏ trả về sẽ chọn luồng ngay sau luồng vừa phát khung cuối cùng.

## Bố cục khung ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← độ dài dải đầu tiên
    ACK Range (..) ... ,       ← các cặp (gap, range_length)
    [ECN Counts (..)],         ← ba varint khi type = 0x03
}
```

Các dải được lưu theo thứ tự PN giảm dần. Khoảng cách giữa dải `i` và dải
`i + 1` thỏa mãn `prev.smallest = curr.largest + gap + 2` (§19.3.1). Phần đuôi
`ECN Counts` xuất hiện nếu và chỉ nếu Type = `0x03` và mang ba varint cho các
bộ đếm ECT(0), ECT(1) và CE.

`AckRanges` (`core.net.quic.ack_ranges`) bao bọc `List<AckRange>` sao cho mỗi
lần gọi `insert_pn` đều bảo toàn các khoảng không giao nhau, giảm dần nghiêm
ngặt với gap ≥ 2 (được kiểm tra lúc chạy qua `is_valid()`, với các bước sắp
xếp theo cặp, phần tử đơn và gộp liền kề được kiểm chứng hình thức bởi
`verum verify` trong `v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Hai byte loại riêng biệt mã hóa lỗi mức giao vận so với lỗi mức ứng dụng
(§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Trường `frame_type` trên biến thể giao vận xác định khung nguồn đã gây ra lỗi
(`0` = chung). Cả hai biến thể đều không gợi ACK (§13.2.1) — đối tác KHÔNG ĐƯỢC
gửi ACK cho một `CONNECTION_CLOSE`. `core.net.quic.error.TransportErrorCode`
liệt kê 17 lỗi giao vận đã đăng ký (`0x00` đến `0x10`) cộng với
`CRYPTO_ERROR_BASE = 0x0100` dùng để chuyển tiếp cảnh báo TLS (TLS Alert).

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Hai byte loại phân biệt datagram không có độ dài so với có tiền tố độ dài:

```
0x30: type | data (tiêu thụ phần còn lại của gói tin)
0x31: type | length(i) | data
```

Dùng dạng có độ dài (`with_length: true`) khi datagram không phải là khung cuối
cùng trong gói tin; dạng không độ dài nhẹ hơn nhưng bắt buộc phải nằm ở cuối.
`max_datagram_frame_size` (tham số giao vận `0x20`) quảng bá sự hỗ trợ của phía
đối tác.

## Tài liệu tham chiếu {#references}

Các tệp KAT và đặc tả tham chiếu:

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
