---
sidebar_position: 2
title: "Khung QUIC (RFC 9000 §19)"
description: "Bố cục dây truyền chính xác từng byte và phân loại mọi loại khung QUIC trong core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges và core.net.quic.connection_sm.stream_assembler có độ bao phủ tuân thủ một phần trên trình thông dịch cùng với bộ kiểm thử tổng thể core-tests/net/quic; toàn bộ bộ mã hóa/giải mã tải trọng và tính tương đương AOT gốc vẫn được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/vi/docs/stdlib/net/quic/frames"
---

# Khung QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Mỗi gói tin QUIC mang theo một chuỗi các khung (frame). Bộ mã hóa/giải mã khung nằm trong `core.net.quic.frame` và phơi bày một kiểu tổng `QuicFrame` duy nhất với 24 biến thể. Số lượng biến thể khác với số lượng mã loại RFC vì một số mã truyền dùng chung một biến thể (`AckFrame` bao phủ `0x02`/`0x03`, `StreamFrame` bao phủ `0x08`–`0x0F`, `Datagram` bao phủ `0x30`/`0x31`) trong khi các khái niệm có hướng tách thành các biến thể riêng biệt (`MaxStreamsBidi`/`MaxStreamsUni`, `StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Mỗi khung được tuần tự hóa dưới dạng:

```text
Type (QUIC varint) || [các trường đặc thù của khung]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>`, và `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` xử lý việc tuần tự hóa và phân tích cú pháp. Lỗi giải mã trả về `FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)`, hoặc `VarintFailure`).

## Bắt đầu nhanh {#quick-start}

Mã hóa và giải mã khứ hồi khung `MAX_DATA` theo RFC 9000 bằng Verum thuần túy:

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Danh mục khung {#frame-catalogue}

| Loại | Tên | Kích phát ACK | Thăm dò | Đặc tả |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Có | RFC 9000 §19.1 |
| `0x01` | `PING` | Có | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Có | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Có | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Có | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Có | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 tổ hợp cờ) | Có | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Có | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Có | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Có | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Có | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Có | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Có | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Có | Có | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Có | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Có | Có | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Có | Có | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (transport) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (application) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Có | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (không độ dài / có độ dài) | Có | — | RFC 9221 |

`QuicFrame` phơi bày ba vị từ: `is_ack_eliciting()` (thúc đẩy nghĩa vụ ACK của bên ngang hàng trong khoảng `max_ack_delay`), `is_probing()` (cho phép truyền trên các đường dẫn chưa được xác thực theo RFC 9000 §9.1), và `is_flow_controlled()` (`true` chỉ đối với `StreamFrame`).

## Mã hóa số nguyên độ dài thay đổi {#variable-length-integer-encoding}

Mọi trường khung được đánh dấu `(i)` trong RFC 9000 là một số nguyên độ dài thay đổi của QUIC (§16). Hai bit cao nhất của byte đầu tiên chọn độ rộng byte được mã hóa:

| Tiền tố | Độ dài | Khoảng giá trị |
| :---: | :---: | --- |
| `00` | 1 byte | `0 ..= 63` |
| `01` | 2 byte | `0 ..= 16,383` |
| `10` | 4 byte | `0 ..= 2³⁰ − 1` |
| `11` | 8 byte | `0 ..= 2⁶² − 1` |

Bộ mã hóa/giải mã nằm trong `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Byte loại khung `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) đóng gói ba bit cờ vào các bit thấp của byte loại:

```text
Type = 0b00001OLF trong đó
  O = bit OFF (có mặt trường offset)
  L = bit LEN (có mặt trường length)
  F = bit FIN (khung cuối cùng trên luồng này)
```

`encode_frame` luôn đặt bit `L` (để các khung có thể ghép nối an toàn trong cùng một gói tin), đặt `O` khi và chỉ khi `offset > 0`, và đặt `F` theo `fin`:

| Loại | Điều kiện |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Các dạng trên dây `0x08`, `0x09`, `0x0C`, và `0x0D` (`LEN` bằng 0 — khung kéo dài tới hết gói tin) đều được `decode_frame` chấp nhận.

Trong `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames` (ghép cặp với `AssemblyBudget.from_caps`) trừ toàn bộ kích thước khung đã mã hóa vào dung lượng gói tin và cửa sổ tắc nghẽn trong khi chỉ trừ các byte ứng dụng mới phát ra vào tín dụng điều khiển luồng kết nối. Một luồng đã đóng có thể phát ra một khung `FIN` rỗng khi tiêu đề của nó vừa chỗ, ngay cả khi tín dụng dữ liệu bằng không.

## Bố cục khung `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // độ dài khoảng đầu tiên
    ACK Range (..) ... ,       // các cặp (gap, range_length)
    [ECN Counts (..)],         // ba varint khi Type == 0x03
}
```

Các khoảng được sắp xếp theo thứ tự số gói tin giảm dần với `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`) duy trì các đoạn không chồng lấn, giảm ngặt với khoảng cách gap ≥ 2 qua mọi lời gọi `insert_pn` (được kiểm tra qua `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Hai byte loại riêng biệt phân biệt việc đóng kết nối ở cấp truyền tải và cấp ứng dụng (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Không biến thể nào kích phát ACK (§13.2.1). `core.net.quic.error.TransportErrorCode` định nghĩa 17 mã lỗi truyền tải đã đăng ký (`0x00` đến `0x10`) cộng thêm `CRYPTO_ERROR_BASE = 0x0100` để chuyển tiếp các cảnh báo TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (tiêu thụ phần còn lại của gói tin)
0x31: type || length(i) || data    (độ dài tường minh, an toàn để ghép nối)
```

Hỗ trợ của bên ngang hàng được quảng bá thông qua tham số truyền tải `max_datagram_frame_size` (`0x20`).

## Xem thêm {#see-also}

- [Tổng quan `core.net.quic`](/vi/docs/stdlib/net/quic/) — bản đồ mô-đun và trạng thái tuân thủ.
- [Gói tin QUIC](/vi/docs/stdlib/net/quic/packets) — cách các khung đã mã hóa được bọc và bảo vệ.
- [Phục hồi QUIC](/vi/docs/stdlib/net/quic/recovery) — `AckRanges` và xử lý phát hiện mất gói đối với các khung kích phát ACK.
