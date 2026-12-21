---
sidebar_position: 5
title: QUIC 传输参数 (RFC 9000 §18)
description: 线格式布局、完整参数目录、V9 界限定理以及编解码规程。
locale: "zh"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/zh/docs/stdlib/net/quic/transport-params"
---

# QUIC 传输参数 — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

传输参数在 TLS 1.3 `quic_transport_parameters` 扩展（ID 57）内部交换。每个参数的格式为：

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← 值的字节长度
    Parameter Value (..),
}
```

标量参数在值区域内将其值编码为一个 QUIC 变长整数；标志参数的值长度为零；复杂参数（preferred_address）携带一个子结构。

新连接会立即强制执行其本地接收限制。远端发送额度初始为零。在认证了对端的传输参数后，在 `QuicConnectionSm<Handshaking>` 上调用 `install_peer_parameters(params)`，以安装对端的初始字节与流限制。该方法返回 `Result<(), QuicError>`，会拒绝重复调用或未通过界限检查的参数集。

## 参数目录 {#parameter-catalogue}

| ID | 名称 | 类型 | 默认值 | 承载方 |
|----:|------|------|---------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 字节) | 缺省 | 仅服务器 |
| 0x01 | `max_idle_timeout` | 变长整数 ms | 0（禁用） | 双方 |
| 0x02 | `stateless_reset_token` | 16 字节 | 缺省 | 仅服务器 |
| 0x03 | `max_udp_payload_size` | 变长整数 | 65527 | 双方 (≥ 1200) |
| 0x04 | `initial_max_data` | 变长整数 | 0 | 双方 |
| 0x05 | `initial_max_stream_data_bidi_local` | 变长整数 | 0 | 双方 |
| 0x06 | `initial_max_stream_data_bidi_remote` | 变长整数 | 0 | 双方 |
| 0x07 | `initial_max_stream_data_uni` | 变长整数 | 0 | 双方 |
| 0x08 | `initial_max_streams_bidi` | 变长整数 | 0 | 双方 (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | 变长整数 | 0 | 双方 (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | 变长整数 u8 | 3 | 双方 (≤ 20) |
| 0x0B | `max_ack_delay` | 变长整数 ms | 25 | 双方 (< 16384) |
| 0x0C | `disable_active_migration` | 标志 | 缺省 | 双方 |
| 0x0D | `preferred_address` | 结构体 | 缺省 | 仅服务器 |
| 0x0E | `active_connection_id_limit` | 变长整数 | 2 | 双方 (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | 必需 | 双方 |
| 0x10 | `retry_source_connection_id` | CID | 缺省 | 仅 Retry 后的服务器 |
| 0x20 | `max_datagram_frame_size` | 变长整数 | 缺省 | 双方 (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | 标志 | 缺省 | 双方 (RFC 9287) |

类型为 `core.net.quic.transport_params.TransportParams`：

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

`TransportParams.defaults()` 返回 RFC 9000 §18.2 默认值。记录字段的作用域限于 `core.net.quic`；外部调用方通过 `defaults()`、`client_defaults()`、`server_defaults()` 或 `decode(...)` 构造值。

## 界限定理 (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` 强制执行每一个合法参数集必须（MUST）满足的 §18.2 约束：

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

公共解码器会在返回 `TransportParams` 之前检查这些界限。可接受的最大确认延迟为 16383 毫秒。

解码会拒绝重复的参数 ID（包括未知 ID）。单个未知参数会被跳过。若声明的长度超出可用字节数，解码会返回 `TpError.Truncated`。格式错误的变长整数会返回 `TpError.VarintFailure`；错误的固定长度或标志长度（以及变长整数值内部多余的尾部字节）会返回 `TpError.InvalidLength`；非法的数值或重复 ID 会返回 `TpError.InvalidValue`。

## 线格式编码 {#wire-encoding}

每个标量参数均为三个嵌套变长整数：id、length、value。包含 `max_idle_timeout=0 ms`、`max_udp_payload_size=1200 B` 以及 `initial_max_data=5` 的最小服务器参数块的逐字节精确示例如下：

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

1200 字节的 `max_udp_payload_size` 溢出为 2 字节变长整数：高 2 位 `01`（14 位前缀）+ 14 位值 0x4B0 → 线格式字节 `0x44 0xB0` (0x4000 | 0x04B0)。

空主体参数（`disable_active_migration`、`grease_quic_bit`）发出 `[id_varint, 0x00]`：

```
0x0C 0x00                     ← 存在 disable_active_migration
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → 2 字节变长整数)
```

greased 化的 `grease_quic_bit` ID (0x2AB2) 编码为 2 字节 QUIC 变长整数：高 2 位 `01`（14 位前缀）加上值 0x2AB2 → 线格式字节 `0x6A 0xB2`。参见 [`transport_params_encode_kat`](#references) 与 [`rfc9000_transport_params_roundtrip`](#references)。

## 首选地址 {#preferred-address}

仅限服务器的参数 0x0D，携带迁移提示：

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← 长度字节 + CID 字节
    stateless_reset_token: [Byte; 16],
}
```

IPv4 或 IPv6 均可为全零，表示“未提供”。CID 长度为单字节，后接 CID 字节。参见 [`preferred_address_roundtrip`](#references)。

## API {#api}

`TransportParams.defaults()` 为缺省参数构造 RFC 默认值。`TransportParams.client_defaults()` 和 `TransportParams.server_defaults()` 构造由端点构建器使用的本地通告，包括其连接窗口和每流窗口。`encode(params: &TransportParams, out: &mut List<Byte>)` 同时接受任一配置档案，或由选项的 `transport_params()` 方法返回的借用。`decode(buf: &[Byte])` 返回 `Result<TransportParams, TpError>`。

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

## 参考资料 {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
