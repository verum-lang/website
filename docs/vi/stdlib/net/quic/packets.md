---
sidebar_position: 3
title: "Gói tin QUIC (RFC 9000 §17)"
description: "Bố cục gói tin tiêu đề dài và tiêu đề ngắn, Đàm phán Phiên bản, Retry, mã hóa số hiệu gói tin và quy trình xây dựng/tiếp nhận gói tin được bảo vệ."
status: partial
status_detail: "Bộ mã hóa/giải mã tiêu đề gói tin, gộp gói và các quy trình TX/RX/Retry có độ bao phủ tuân thủ một phần trên trình thông dịch trên core-tests/net/quic/packet và core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry}; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/vi/docs/stdlib/net/quic/packets"
---

# Gói tin QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Bộ mã hóa/giải mã gói tin bản rõ nằm trong `core.net.quic.packet` và phơi bày
kiểu tổng `Packet` (`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { .. }`) cùng với `parse_long`,
`parse_short`, `encode_packet_number_len` và `decode_packet_number` (mọi trường
trên `LongHeader`, `LongBody`, `LongPacket`, `ShortHeader` và
`Packet.VersionNegotiation` đều riêng tư đối với `core.net.quic.packet`). Các quy trình
TX, RX, gộp gói và Retry được bảo vệ kết hợp giữa niêm phong AEAD và bảo vệ
tiêu đề nằm trong `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Bắt đầu nhanh {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // Kiểm tra hỗ trợ QUIC v1 và khả năng phát hiện phiên bản GREASE theo RFC 8701.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // Cắt gọn số hiệu gói tin 0x0001_0005 với largest_acked = 0x0001_0000.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Giải mã một gói Initial bản rõ (PN 1 byte, DCID 4 byte, SCID/token rỗng).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Gói tin tiêu đề dài (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Chỉ Initial]      |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // các byte PN + payload + thẻ AEAD 16 byte
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Các bit loại dài `TT` chọn `LongPacketType`:

| Bit loại | Loại con | Byte đầu tiên (sau HP) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (không có số hiệu gói tin) |

Theo RFC 9000 §17.2, các bit dự trữ `RR` phải bằng `0` sau khi gỡ bỏ bảo vệ
tiêu đề (`TransportErrorCode.PROTOCOL_VIOLATION` đối với các bit khác không;
việc kiểm tra bit dự trữ và bit cố định sau HP hiện chưa được cưỡng chế tự động
trong `packet.vr` / `rx.vr`).

### Initial, Handshake và 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Các gói tin Initial mang khung `CRYPTO` và `ACK` ban đầu cùng với một token
Retry hoặc `NEW_TOKEN` tùy chọn. Ví dụ bố cục bản rõ cho một gói Initial có
token rỗng với DCID 4 byte:

```text
0xC0                                       // byte đầu tiên, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // DCID 4 byte
0x00                                       // SCID rỗng
0x00                                       // độ dài token rỗng
0x04                                       // Length = 4 (1 PN + 3 payload)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // payload
```

Các gói tin Handshake và 0-RTT dùng cùng bố cục tiêu đề nhưng không có các trường
Token, chỉ khác ở bit loại và khóa mã hóa.

### Retry (§17.2.5) {#retry-17-2-5}

Một gói tin Retry QUIC v1 mang CID nguồn do máy chủ lựa chọn, một token Retry mờ
và thẻ toàn vẹn `AEAD_AES_128_GCM` 16 byte được tính trên khóa và nonce cố định
theo RFC 9001 §5.8 (`core.net.quic.crypto.retry`):

```text
0xF0..0xFF                                 // byte đầu tiên, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[độ dài DCID + DCID]
[độ dài SCID + SCID]
[Retry Token (độ dài thay đổi)]
[Integrity Tag (16 byte)]
```

Dùng `core.net.quic.connection_sm.retry.build_server_retry` trên máy chủ và
`accept_retry` trên máy khách; `accept_retry` xác minh thẻ và dẫn xuất các khóa
Initial mới từ Retry SCID của máy chủ ([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Đàm phán Phiên bản (§17.2.1) {#version-negotiation-17-2-1}

Khi `Version == 0x00000000` (`VERSION_NEGOTIATION`), `parse_long` giải mã một
gói Đàm phán Phiên bản chứa danh sách các phiên bản được hỗ trợ dài 4 byte.
`core.net.quic.version` định nghĩa `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) và `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` chấp nhận `VERSION_1`; `is_greased(v)` khớp các giá trị GREASE
theo RFC 8701 có dạng `0x?A?A?A?A`.

## Gói tin tiêu đề ngắn (§17.3) {#short-header-packets-17-3}

Các gói tin 1-RTT lược bỏ độ dài DCID khỏi đường truyền (được biết từ độ dài CID cục bộ):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len byte)       |
| Packet Number (1..4 byte)             |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (bắt buộc trừ khi bit GREASE được đàm phán).
- Bit 5 (`spin`) = bit spin đo độ trễ theo RFC 9000 §17.4.
- Các bit 4–3 (`reserved`) = phải bằng `0` sau khi gỡ HP.
- Bit 2 (`key_phase`) = đảo trạng thái sau mỗi lần xoay khóa theo RFC 9001 §6.
- Các bit 1–0 (`pn_len - 1`) = 1, 2, 3 hoặc 4 byte PN.

Bảo vệ tiêu đề che 5 bit thấp của byte đầu tiên và các byte PN, giữ nguyên
các bit form, fixed và spin ở trạng thái quan sát được.

## Mã hóa số hiệu gói tin (§17.1) {#packet-number-encoding-17-1}

Số hiệu gói tin là các số nguyên 62-bit được cắt gọn xuống 1–4 byte trên đường truyền.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
chọn mã hóa ngắn nhất không nhập nhằng:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)` khôi phục số hiệu gói tin
đầy đủ theo RFC 9000 §A.3.

## Các quy trình TX, gộp gói và RX được bảo vệ {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame cho từng khung
  -> dựng tiêu đề bản rõ (byte đầu, version, các CID, [token], length, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> áp dụng mặt nạ bảo vệ tiêu đề từ sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> datagram trên đường truyền
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` và `ShortPacketInput.new` mượn các CID, danh sách khung và `QuicSpaceKeys` theo chiều, sau đó truyền vào `build_long_packet` hoặc `build_short_packet`. Các phần tải ngắn (như PN 1 byte kèm một khung `PING` 1 byte) được `encode_frames` tự động đệm lên ít nhất `4 - pn_len` byte để mẫu bảo vệ tiêu đề 16 byte được khả dụng mà không cần thêm `PADDING` thủ công. Số hiệu gói tin `>= 2⁶²` thất bại với `TxError.InvalidPacketNumber`; truyền `LongPacketType.Retry` trả về `TxError.InvalidLongPacketType`.
- **Gộp gói (`core.net.quic.connection_sm.coalesce`)**: truyền các mục `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` vào `CoalescePlan.new(version, dcid, scid, packets, pad_to)` rồi gọi `assemble(&plan)`. Tối đa chỉ một gói tiêu đề ngắn được phép xuất hiện, và chỉ ở vị trí cuối cùng (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to` đặt độ dài datagram tối thiểu lên tới `MAX_PLPMTU` bằng cách nối thêm `PADDING` bên trong phần tải đã xác thực của gói cuối cùng (kế hoạch rỗng với `pad_to` khác không trả về `CoalesceError.InvalidDatagramSize`).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` và `parse_short_packet` trả về `Result<InboundPacket, RxError>`. `InboundPacket.consumed()` báo cáo số byte đường truyền đã tiêu thụ trên mọi biến thể; `InboundLongPacket` và `InboundShortPacket` phơi bày `packet_number()` và `payload()`. Lỗi xác minh thẻ trả về `RxError.AeadFailure`.

## Xem thêm {#see-also}

- [Tổng quan `core.net.quic`](/vi/docs/stdlib/net/quic/) — bản đồ mô-đun và trạng thái tuân thủ.
- [Khung QUIC](/vi/docs/stdlib/net/quic/frames) — mã hóa khung phần tải.
- [Mật mã học QUIC](/vi/docs/stdlib/net/quic/crypto) — khóa AEAD, bảo vệ tiêu đề và thẻ Retry.
