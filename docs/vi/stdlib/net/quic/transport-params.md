---
sidebar_position: 5
title: Tham số truyền tải QUIC (RFC 9000 §18)
description: Bố cục trên dây, danh mục tham số đầy đủ, định lý giới hạn V9 và quy tắc mã hóa/giải mã.
locale: "vi"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/vi/docs/stdlib/net/quic/transport-params"
---

# Tham số truyền tải QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Các tham số truyền tải được trao đổi bên trong phần mở rộng TLS 1.3
`quic_transport_parameters` (ID 57). Mỗi tham số có cấu trúc:

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← độ dài theo byte của giá trị
    Parameter Value (..),
}
```

Các tham số vô hướng mã hóa giá trị của chúng dưới dạng QUIC varint bên trong
vùng giá trị; các tham số cờ có giá trị độ dài bằng không; các tham số phức tạp
(`preferred_address`) mang một cấu trúc con.

Một kết nối mới áp đặt ngay các giới hạn nhận cục bộ của chính nó. Hạn mức gửi
từ xa khởi đầu bằng không. Sau khi xác thực các tham số truyền tải của đối tác,
hãy gọi `install_peer_parameters(params)` trên `QuicConnectionSm<Handshaking>` để
cài đặt các giới hạn byte và luồng ban đầu của đối tác. Hàm này trả về
`Result<(), QuicError>`, từ chối lời gọi lặp lại hoặc tập tham số không vượt qua
kiểm tra giới hạn.

## Danh mục tham số {#parameter-catalogue}

| ID | Tên | Kiểu | Mặc định | Vật mang |
|----:|------|------|---------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 byte) | vắng mặt | chỉ máy chủ |
| 0x01 | `max_idle_timeout` | varint ms | 0 (vô hiệu) | cả hai |
| 0x02 | `stateless_reset_token` | 16 byte | vắng mặt | chỉ máy chủ |
| 0x03 | `max_udp_payload_size` | varint | 65527 | cả hai (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | cả hai |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | cả hai |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | cả hai |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | cả hai |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | cả hai (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | cả hai (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | cả hai (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | cả hai (< 16384) |
| 0x0C | `disable_active_migration` | cờ | vắng mặt | cả hai |
| 0x0D | `preferred_address` | bản ghi | vắng mặt | chỉ máy chủ |
| 0x0E | `active_connection_id_limit` | varint | 2 | cả hai (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | bắt buộc | cả hai |
| 0x10 | `retry_source_connection_id` | CID | vắng mặt | chỉ máy chủ sau Retry |
| 0x20 | `max_datagram_frame_size` | varint | vắng mặt | cả hai (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | cờ | vắng mặt | cả hai (RFC 9287) |

Kiểu dữ liệu là `core.net.quic.transport_params.TransportParams`:

```verum
public type TransportParams is {
    original_destination_connection_id: Maybe<ConnectionId>,
    max_idle_timeout_ms:                 UInt64,
    stateless_reset_token:               Maybe<[Byte; 16]>,
    max_udp_payload_size:                UInt64,
    initial_max_data:                    UInt64,
    initial_max_stream_data_bidi_local:  UInt64,
    initial_max_stream_data_bidi_remote: UInt64,
    initial_max_stream_data_uni:         UInt64,
    initial_max_streams_bidi:            UInt64,
    initial_max_streams_uni:             UInt64,
    ack_delay_exponent:                  UInt8,
    max_ack_delay_ms:                    UInt64,
    disable_active_migration:            Bool,
    preferred_address:                   Maybe<PreferredAddress>,
    active_connection_id_limit:          UInt64,
    initial_source_connection_id:        Maybe<ConnectionId>,
    retry_source_connection_id:          Maybe<ConnectionId>,
    max_datagram_frame_size:             Maybe<UInt64>,
    grease_quic_bit:                     Bool,
};
```

`TransportParams.defaults()` trả về các giá trị mặc định theo RFC 9000 §18.2.
Các trường của kiểu bản ghi được giới hạn trong phạm vi `core.net.quic`; phía gọi
bên ngoài khởi tạo giá trị thông qua `defaults()`, `client_defaults()`,
`server_defaults()` hoặc `decode(...)`.

## Định lý giới hạn (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` thực thi các ràng
buộc §18.2 BẮT BUỘC phải thỏa mãn đối với mọi tập tham số hợp lệ:

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

Bộ giải mã công khai kiểm tra các giới hạn này trước khi trả về
`TransportParams`. Độ trễ xác nhận lớn nhất được chấp nhận là 16383 mili giây.

Quá trình giải mã từ chối một ID tham số bị lặp lại, kể cả ID không xác định.
Một tham số không xác định đơn lẻ sẽ bị bỏ qua. Nếu độ dài khai báo vượt quá số
byte hiện có, bộ giải mã trả về `TpError.Truncated`. Varint sai định dạng trả
về `TpError.VarintFailure`; độ dài cố định hoặc độ dài cờ sai (hoặc còn byte
thừa bên trong một giá trị varint) trả về `TpError.InvalidLength`; giá trị số
không hợp lệ hoặc ID trùng lặp trả về `TpError.InvalidValue`.

## Mã hóa trên dây {#wire-encoding}

Mỗi tham số vô hướng gồm ba varint lồng nhau: id, độ dài, giá trị. Ví dụ chính
xác từng byte cho một khối tham số máy chủ tối thiểu với `max_idle_timeout=0 ms`,
`max_udp_payload_size=1200 B` và `initial_max_data=5`:

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

Giá trị `max_udp_payload_size` 1200 byte tràn sang varint 2 byte: 2 bit cao
`01` (tiền tố 14 bit) + giá trị 14 bit `0x4B0` → các byte trên dây `0x44 0xB0`
(`0x4000 | 0x04B0`).

Các tham số thân rỗng (`disable_active_migration`, `grease_quic_bit`) phát ra
`[id_varint, 0x00]`:

```
0x0C 0x00                     ← disable_active_migration hiện diện
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → varint 2 byte)
```

ID `grease_quic_bit` đã được bôi trơn (`0x2AB2`) mã hóa thành QUIC varint 2 byte:
2 bit cao `01` (tiền tố 14 bit) cộng với giá trị `0x2AB2` → các byte trên dây
`0x6A 0xB2`. Xem [`transport_params_encode_kat`](#references) và
[`rfc9000_transport_params_roundtrip`](#references).

## Địa chỉ ưu tiên {#preferred-address}

Tham số chỉ dành cho máy chủ `0x0D` mang gợi ý di chuyển kết nối:

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← byte độ dài + các byte CID
    stateless_reset_token: [Byte; 16],
}
```

IPv4 hoặc IPv6 có thể toàn số không, mang nghĩa "không được cung cấp". Độ dài
CID là một byte đơn theo sau bởi các byte CID. Xem
[`preferred_address_roundtrip`](#references).

## API {#api}

`TransportParams.defaults()` khởi tạo các giá trị mặc định RFC cho các tham số
vắng mặt. `TransportParams.client_defaults()` và `TransportParams.server_defaults()`
khởi tạo các thông báo cục bộ được các trình dựng điểm cuối sử dụng, bao gồm
cửa sổ kết nối và cửa sổ theo từng luồng của chúng.
`encode(params: &TransportParams, out: &mut List<Byte>)` chấp nhận một trong hai
hồ sơ hoặc tham chiếu mượn trả về từ phương thức `transport_params()` của tùy
chọn. `decode(buf: &[Byte])` trả về `Result<TransportParams, TpError>`.

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode};

fn main() {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice()).unwrap();
    assert(parsed.bounds_ok());
}
```

## Tài liệu tham chiếu {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
