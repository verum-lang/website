---
sidebar_position: 3
title: Gói tin QUIC (RFC 9000 §17)
description: Bố cục gói tin tiêu đề dài và tiêu đề ngắn, Đàm phán Phiên bản, Retry và quy trình phân tích/xây dựng gói tin.
locale: "vi"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/vi/docs/stdlib/net/quic/packets"
---

# Gói tin QUIC — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Tầng gói tin bản rõ là `core.net.quic.packet`. Nó cung cấp một kiểu tổng
`Packet` với ba biến thể — `Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }` — cùng các bộ mã hóa/giải mã tiêu
đề bản rõ và số hiệu gói tin (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`). Các quy trình xây dựng,
tiếp nhận, gộp gói và Retry được bảo vệ kết hợp giữa niêm phong AEAD và bảo vệ
tiêu đề nằm trong `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`.

## Gói tin tiêu đề dài (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← byte đầu: long(1) | cố định(1) | loại(2) | dự trữ(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Chỉ Initial]      |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← bao phủ các byte PN + payload + thẻ AEAD 16 byte
| Packet Number (1..4) |
| Payload (..)       |
+-------------------+
```

Các bit loại dài `TT` chọn loại con (`LongPacketType`):

| Bit loại | Loại con | Byte đầu tiên (sau HP) |
|:--------:|----------|------------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (không có PN) |

Các bit dự trữ `RR` PHẢI bằng 0 sau khi gỡ bỏ bảo vệ tiêu đề; nếu được bật, bên
nhận PHẢI đóng kết nối với `TransportErrorCode.PROTOCOL_VIOLATION`.

### Gói tin Initial (§17.2.2) {#initial-packet-17-2-2}

Gói tin Initial mang khung `CRYPTO` đầu tiên của quá trình bắt tay
(`ClientHello` / `ServerHello`) cùng các khung ACK. Trường Token lặp lại một
token Retry của máy chủ (sau Retry) hoặc một token `NEW_TOKEN` (trên các kết nối
tiếp tục lại); nếu không thì để trống.

Bố cục truyền tin cho một gói Initial có token rỗng và DCID tối thiểu:

```
0xC0                                       ← byte đầu tiên, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← DCID 4 byte
0x00                                       ← SCID rỗng
0x00                                       ← độ dài token rỗng
0x04                                       ← Length = 4 (1 pn + 3 payload)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← payload
```

[`initial_handshake_parse_kat`](#references) kiểm thử chính xác bố cục này
cùng với biến thể token 4 byte (`"tokn"`) và việc từ chối token bị cắt cụt.

### Gói tin Handshake và 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Giống hệt Initial nhưng bỏ qua các trường Token; chỉ các bit loại thay đổi.
Gói tin Handshake được mã hóa bằng các khóa AEAD giai đoạn bắt tay dẫn xuất từ
`handshake_secret`; 0-RTT sử dụng các khóa dữ liệu sớm được dẫn xuất trong quá
trình tiếp tục phiên (resumption).

### Gói tin Retry (§17.2.5) {#retry-17-2-5}

Một gói tin Retry QUIC v1 mang ID kết nối nguồn được máy chủ lựa chọn, một
token và một thẻ toàn vẹn 16 byte. ID đích lặp lại ID nguồn của máy khách từ
gói Initial của nó.

```
0xF0–0xFF                                  ← byte đầu tiên, loại=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[độ dài DCID + DCID]
[độ dài SCID + SCID]
[Retry Token (độ dài thay đổi)]
[Thẻ toàn vẹn (cố định 16 byte)]
```

Thẻ là `AEAD_AES_128_GCM` với khóa và nonce cố định theo RFC 9001 §5.8
(`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD là ID đích ban đầu có tiền tố độ dài theo sau bởi mọi byte đã nhận của gói
Retry đứng trước thẻ. Để tạo một gói Retry phía máy chủ, hãy truyền phiên bản,
ID đích ban đầu, ID nguồn máy khách, ID nguồn Retry của máy chủ và token vào
`build_server_retry` trong `core.net.quic.connection_sm.retry`. Ở phía máy khách,
`accept_retry` xác minh thẻ toàn vẹn và dẫn xuất các khóa bảo vệ gói Initial
tiếp theo bằng cách dùng ID nguồn Retry của máy chủ làm vật liệu khóa đầu vào HKDF.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Đàm phán Phiên bản (§17.2.1) {#version-negotiation-17-2-1}

Dạng byte đầu tiên đặc biệt — trường Version = `0x00000000` (`VERSION_NEGOTIATION`)
chọn nhánh VN bất kể các bit loại. Phần thân là danh sách các phiên bản được
hỗ trợ dài 4 byte:

```
[byte đầu tiên: bất kỳ]
0x00 0x00 0x00 0x00                        ← version = 0 → dấu hiệu VN
[độ dài DCID + DCID]
[độ dài SCID + SCID]
[Các phiên bản được hỗ trợ: 4 byte mỗi phiên bản, N ≥ 1]
```

`parse_long` điều phối sang phân tích VN khi thấy `version == 0`.
`core.net.quic.version` định nghĩa `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) và `VERSION_NEGOTIATION` (`0x00000000`).
`is_supported(v)` hiện chấp nhận `VERSION_1`; `VERSION_2` được định nghĩa cho
việc phân tích Đàm phán Phiên bản. `is_greased(v)` nhận diện các phiên bản GREASE
theo RFC 8701 khớp mẫu `0x?A?A?A?A` (mỗi byte có nibble thấp là `0xA` — ví dụ
`0xAABAAAAA`). Xem [`version_greased_predicate`](#references) và
[`retry_vn_parse_kat`](#references).

## Gói tin tiêu đề ngắn (§17.3) {#short-header-packets-17-3}

Các gói tin 1-RTT dùng một tiêu đề gọn nhẹ trong đó độ dài DCID *không nằm trên
đường truyền* — bên nhận biết được độ dài này từ ngữ cảnh cấp phát CID.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len byte)       |
| Packet Number (1..4 byte)             |
| Payload (..)                           |
```

Ngữ nghĩa các bit:

- **Bit 7 (form)** = 0 đối với tiêu đề ngắn.
- **Bit 6 (fixed)** = 1; nếu nhận được giá trị 0 mà không có đàm phán GREASE,
  bên nhận PHẢI đóng với `TransportErrorCode.PROTOCOL_VIOLATION`.
- **Bit 5 (spin)** — bit latency-spin theo RFC 9000 §17.4; tín hiệu đo RTT thụ
  động tùy chọn.
- **Các bit 4-3 (reserved)** — PHẢI bằng 0 sau khi gỡ HP.
- **Bit 2 (key phase)** — tín hiệu cập nhật khóa theo RFC 9001 §6 (đảo trạng
  thái sau mỗi lần xoay vòng).
- **Các bit 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

Bảo vệ tiêu đề che các bit 0–4 (5 bit thấp) và các byte PN; các bit 5–7
(spin / fixed / form) vẫn quan sát được. Xem [`short_header_fields`](#references)
và [`short_header_parse_roundtrip`](#references).

## Mã hóa số hiệu gói tin (§17.1) {#packet-number-encoding-17-1}

Số hiệu gói tin là các giá trị 62-bit đầy đủ, nhưng dạng truyền tin được cắt
gọn xuống 1–4 byte theo các bit cờ.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
chọn độ rộng tối thiểu giữ cho dạng cắt gọn không bị nhập nhằng:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Bộ giải mã thực hiện ngược lại thông qua `decode_packet_number(largest_pn,
truncated_pn, pn_nbits)` bằng thuật toán khôi phục cửa sổ tiêu chuẩn
(RFC 9000 §A.3). Xem [`pn_encoding_kat`](#references).

## Quy trình xây dựng gói tin {#build-pipeline}

```
frames: List<QuicFrame>
  → encode_frame cho từng khung (→ các byte payload)
  → xây dựng tiêu đề (byte đầu | version | các CID | [token] | length | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = tiêu đề, payload)
  → áp dụng mặt nạ HP từ sample = wire[pn_offset+4..pn_offset+20]
  → datagram truyền tin
```

Các hàm dựng gói tin trong `core.net.quic.connection_sm.tx` nhận các đầu vào
dạng mượn. `LongPacketInput.new` nhận loại gói tin dài, phiên bản, ID kết nối
đích và nguồn, token, số hiệu gói tin, số hiệu lớn nhất đã được ACK, danh sách
khung và các khóa theo chiều (`QuicSpaceKeys`). `ShortPacketInput.new` nhận ID
đích, bit spin, key phase, số hiệu gói tin, số hiệu lớn nhất đã được ACK, danh
sách khung và các khóa theo chiều. Truyền đầu vào vào `build_long_packet` hoặc
`build_short_packet`. Ví dụ, một số hiệu gói tin 1 byte và một khung `PING`
1 byte đòi hỏi hai byte `PADDING` để mẫu bảo vệ tiêu đề 16 byte bắt đầu sau
độ lệch trường PN 4 byte được khả dụng. Số hiệu gói tin phải nhỏ hơn 2⁶²
(`TxError.InvalidPacketNumber`), và `LongPacketType.Retry` bị từ chối với
`TxError.InvalidLongPacketType` vì các gói Retry sử dụng định dạng thẻ toàn
vẹn riêng.

[`build_long_packet_integration_kat`](#references) chạy toàn bộ quy trình với
các khóa Initial của RFC 9001 §A.1 và khẳng định các bất biến cấu trúc sau HP
(các bit form/fixed, version big-endian, DCID được bảo toàn, độ mở rộng AEAD
có cận). [`build_short_packet_integration_kat`](#references) là bài kiểm thử
tương ứng cho 1-RTT.

Để gộp các gói tin, dùng `core.net.quic.connection_sm.coalesce`: truyền một danh
sách các giá trị `CoalescedPacket.initial`, `.zero_rtt`, `.handshake` hoặc
`.one_rtt` vào `CoalescePlan.new(version, dcid, scid, packets, pad_to)` và gọi
`assemble(&plan)`. Cung cấp số hiệu gói tin, số hiệu lớn nhất đã được ACK và
các khóa theo chiều cho không gian số hiệu của từng gói tin. Một gói tin tiêu
đề ngắn chỉ có thể xuất hiện tối đa một lần, và chỉ ở cuối datagram
(`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`).

`pad_to` đặt kích thước datagram tối thiểu theo byte (bị giới hạn bởi
`MAX_PLPMTU`). Gói tin cuối cùng mang mọi khung `PADDING` bổ sung bên trong
phần tải đã xác thực của nó. Trường Length của một gói tin dài bao gồm cả phần
đệm đó, và việc vượt qua một ranh giới mã hóa Length có thể làm cho datagram lớn
hơn một chút so với mức tối thiểu được yêu cầu. Một kế hoạch rỗng tạo ra một
datagram rỗng khi `pad_to` bằng không và trả về `CoalesceError.InvalidDatagramSize`
khi `pad_to` khác không.

Trong `core.net.quic.connection_sm.rx`, `parse_long_packet` và
`parse_short_packet` trả về `Result<InboundPacket, RxError>`.
`InboundPacket.consumed()` trả về số byte truyền tin trong gói tin trên mọi
biến thể (bao gồm cả `VersionNegotiation`). Khớp mẫu `InboundPacket.Long(packet)`
hoặc `InboundPacket.Short(packet)` cho ra `InboundLongPacket` hoặc
`InboundShortPacket`, trong đó `packet_number()` trả về số hiệu đã khôi phục
và `payload()` mượn các byte khung đã xác thực. Lỗi thẻ AEAD trả về
`RxError.AeadFailure`.

## Tài liệu tham chiếu {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
