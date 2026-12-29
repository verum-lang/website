---
sidebar_position: 5
title: "Tham số truyền tải QUIC (RFC 9000 §18)"
description: "Bố cục trên đường truyền, danh mục tham số truyền tải RFC 9000 đầy đủ, xác thực giới hạn và API mã hóa/giải mã."
status: partial
status_detail: "Mã hóa, giải mã tham số truyền tải và kiểm tra giới hạn RFC 9000 §18.2 trong core.net.quic.transport_params có độ bao phủ tuân thủ một phần trên trình thông dịch trong core-tests/net/quic/transport_params; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/vi/docs/stdlib/net/quic/transport-params"
---

# Tham số truyền tải QUIC — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

Các tham số truyền tải được trao đổi bên trong phần mở rộng TLS 1.3 `quic_transport_parameters` (ID `57`). Mỗi tham số được mã hóa thành bộ ba `(id, length, value)`:

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // độ dài theo byte của giá trị
    Parameter Value (..),
}
```

Các tham số vô hướng mang một QUIC varint bên trong vùng giá trị; các tham số cờ mang giá trị có độ dài bằng không; `preferred_address` mang một bản ghi nhị phân phức hợp.

Một kết nối áp đặt ngay các giới hạn nhận cục bộ của chính nó trong khi hạn mức gửi từ xa khởi đầu bằng không. Sau khi xác thực các tham số truyền tải của đối tác, hãy gọi `install_peer_parameters(params)` trên `QuicConnectionSm<Handshake>` để cài đặt các giới hạn byte và luồng ban đầu; các lời gọi lặp lại hoặc giới hạn không hợp lệ trả về `Result.Err(QuicError)`.

## Bắt đầu nhanh {#quick-start}

Kiểm chứng các tham số truyền tải mặc định của client theo RFC 9000 và thực hiện mã hóa cùng giải mã khứ hồi trên đường truyền:

```verum
mount core.net.quic.transport_params.{TransportParams, encode, decode};

fn main() {
    let params = TransportParams.client_defaults();
    assert(params.bounds_ok());
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    let decoded = decode(wire.as_slice()).unwrap();
    assert(decoded.bounds_ok());
    print(f"quic transport_params ok: {wire.len()} bytes\n");
}
```

## Danh mục tham số {#parameter-catalogue}

| ID | Tên | Kiểu trên đường truyền | Mặc định | Vật mang |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID (≤ 20 B) | vắng mặt | Chỉ máy chủ |
| `0x01` | `max_idle_timeout` | varint ms | `0` (vô hiệu) | Cả hai |
| `0x02` | `stateless_reset_token` | 16 byte | vắng mặt | Chỉ máy chủ |
| `0x03` | `max_udp_payload_size` | varint | `65527` | Cả hai (≥ `1200`) |
| `0x04` | `initial_max_data` | varint | `0` | Cả hai |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | Cả hai |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | Cả hai |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | Cả hai |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | Cả hai (≤ `2⁶⁰`) |
| `0x09` | `initial_max_streams_uni` | varint | `0` | Cả hai (≤ `2⁶⁰`) |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | Cả hai (≤ `20`) |
| `0x0B` | `max_ack_delay` | varint ms | `25` | Cả hai (`< 16384`) |
| `0x0C` | `disable_active_migration` | cờ (flag) | vắng mặt | Cả hai |
| `0x0D` | `preferred_address` | bản ghi phức hợp | vắng mặt | Chỉ máy chủ |
| `0x0E` | `active_connection_id_limit` | varint | `2` | Cả hai (≥ `2`) |
| `0x0F` | `initial_source_connection_id` | CID | bắt buộc | Cả hai |
| `0x10` | `retry_source_connection_id` | CID | vắng mặt | Chỉ máy chủ sau Retry |
| `0x20` | `max_datagram_frame_size` | varint | vắng mặt | Cả hai (RFC 9221) |
| `0x2AB2` | `grease_quic_bit` | cờ (flag) | vắng mặt | Cả hai (RFC 9287) |

```verum
public type TransportParams is {
    pub(in core.net.quic) original_destination_connection_id: Maybe<ConnectionId>,
    pub(in core.net.quic) max_idle_timeout_ms:                 UInt64,
    pub(in core.net.quic) stateless_reset_token:               Maybe<[Byte; 16]>,
    pub(in core.net.quic) max_udp_payload_size:                UInt64,
    pub(in core.net.quic) initial_max_data:                    UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_local:  UInt64,
    pub(in core.net.quic) initial_max_stream_data_bidi_remote: UInt64,
    pub(in core.net.quic) initial_max_stream_data_uni:         UInt64,
    pub(in core.net.quic) initial_max_streams_bidi:            UInt64,
    pub(in core.net.quic) initial_max_streams_uni:             UInt64,
    pub(in core.net.quic) ack_delay_exponent:                  UInt8,
    pub(in core.net.quic) max_ack_delay_ms:                    UInt64,
    pub(in core.net.quic) disable_active_migration:            Bool,
    pub(in core.net.quic) preferred_address:                   Maybe<PreferredAddress>,
    pub(in core.net.quic) active_connection_id_limit:          UInt64,
    pub(in core.net.quic) initial_source_connection_id:        Maybe<ConnectionId>,
    pub(in core.net.quic) retry_source_connection_id:          Maybe<ConnectionId>,
    pub(in core.net.quic) max_datagram_frame_size:             Maybe<UInt64>,
    pub(in core.net.quic) grease_quic_bit:                     Bool,
};
```

Các trường có phạm vi trong `core.net.quic`; bên gọi ngoài khởi tạo thực thể qua `defaults()`, `client_defaults()`, `server_defaults()`, hoặc `decode(...)`.

## Xác thực giới hạn theo RFC 9000 §18.2 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` kiểm chứng toàn bộ các giới hạn chuẩn tắc:

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (giá trị chấp nhận tối đa: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` kiểm tra `bounds_ok()` trước khi trả về `Result.Ok(params)` và thực thi vệ sinh khung dây nghiêm ngặt:

- ID tham số trùng lặp (kể cả ID không xác định) bị từ chối với `TpError.InvalidValue`; một lần xuất hiện đơn lẻ của ID không xác định được bỏ qua theo RFC 9000 §18.1.
- Độ dài khai báo vượt quá cuối bộ đệm trả về `TpError.Truncated`.
- Varint sai định dạng trả về `TpError.VarintFailure`; độ dài cố định/cờ không hợp lệ hoặc các byte dư bên trong một giá trị varint trả về `TpError.InvalidLength`.

## Ví dụ mã hóa trên đường truyền {#wire-encoding-examples}

Các tham số vô hướng được mã hóa thành ba varint (`id`, `length`, `value`):

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

Các tham số cờ được mã hóa với một byte độ dài bằng không:

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (ID 0x2AB2 dưới dạng varint 2 byte)
```

### `PreferredAddress` (`0x0D`) {#preferredaddress-0x0d}

```verum
public type PreferredAddress is {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,
    stateless_reset_token: [Byte; 16],
};
```

Một địa chỉ IPv4 hoặc IPv6 toàn số không cho biết họ địa chỉ đó không được cung cấp.

## Ví dụ mã hóa / giải mã {#encode-decode-example}

```verum
mount core.collections.list.{List};
mount core.net.quic.api.{QuicClientOptions};
mount core.net.quic.transport_params.{encode, decode, TpError};

fn roundtrip_params() -> Result<(), TpError> {
    let opts = QuicClientOptions.default();
    let mut wire: List<Byte> = [];
    encode(opts.transport_params(), &mut wire);
    let parsed = decode(wire.as_slice())?;
    assert(parsed.bounds_ok());
    Result.Ok(())
}
```

## Xem thêm {#see-also}

- [Tổng quan `core.net.quic`](/vi/docs/stdlib/net/quic/) — bản đồ mô-đun và trạng thái.
- [Phần mở rộng TLS 1.3](/vi/docs/stdlib/net/tls/extensions) — phần mở rộng ID `57` mang các tham số truyền tải đã mã hóa.
