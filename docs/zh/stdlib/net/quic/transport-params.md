---
sidebar_position: 5
title: "QUIC 传输参数（RFC 9000 §18）"
description: "线格式布局、完整 RFC 9000 传输参数目录、界限校验以及编解码 API。"
status: unverified
status_detail: "传输参数编码、解码与 RFC 9000 §18.2 界限检查已在 core.net.quic.transport_params 中实现；core-tests/net/quic/transport_params 在 INVENTORY.md 中当前为 unverified。"
locale: "zh"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "c95546fdbee2fb3a"
slug: "/zh/docs/stdlib/net/quic/transport-params"
---

# QUIC 传输参数 —— RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

传输参数在 TLS 1.3 `quic_transport_parameters` 扩展（ID `57`）内部交换。每个参数编码为 `(id, length, value)` 三元组：

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // 值的字节长度
    Parameter Value (..),
}
```

标量参数在值区域内携带一个 QUIC 变长整数；标志参数携带零长度值；`preferred_address` 携带一个复合二进制记录。

新连接会立即强制执行其本地接收限制，而远端发送额度初始为零。在认证了对端的传输参数后，在 `QuicConnectionSm<Handshake>` 上调用 `install_peer_parameters(params)` 以安装对端的初始字节与流限制；重复调用或无效界限将返回 `Result.Err(QuicError)`。

## 快速开始 {#quick-start}

校验 RFC 9000 客户端默认传输参数并执行线格式编解码往返测试：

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

## 参数目录 {#parameter-catalogue}

| ID | 名称 | 线格式类型 | 默认值 | 承载方 |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID（≤ 20 B） | 缺省 | 仅服务端 |
| `0x01` | `max_idle_timeout` | varint ms | `0`（禁用） | 双方 |
| `0x02` | `stateless_reset_token` | 16 字节 | 缺省 | 仅服务端 |
| `0x03` | `max_udp_payload_size` | varint | `65527` | 双方（≥ `1200`） |
| `0x04` | `initial_max_data` | varint | `0` | 双方 |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | 双方 |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | 双方 |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | 双方 |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | 双方（≤ `2⁶⁰`） |
| `0x09` | `initial_max_streams_uni` | varint | `0` | 双方（≤ `2⁶⁰`） |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | 双方（≤ `20`） |
| `0x0B` | `max_ack_delay` | varint ms | `25` | 双方（`< 16384`） |
| `0x0C` | `disable_active_migration` | 标志 | 缺省 | 双方 |
| `0x0D` | `preferred_address` | 复合记录 | 缺省 | 仅服务端 |
| `0x0E` | `active_connection_id_limit` | varint | `2` | 双方（≥ `2`） |
| `0x0F` | `initial_source_connection_id` | CID | 必需 | 双方 |
| `0x10` | `retry_source_connection_id` | CID | 缺省 | 仅 Retry 后的服务端 |
| `0x20` | `max_datagram_frame_size` | varint | 缺省 | 双方（RFC 9221） |
| `0x2AB2` | `grease_quic_bit` | 标志 | 缺省 | 双方（RFC 9287） |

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

字段作用域限定在 `core.net.quic` 内部；外部调用方通过 `defaults()`、`client_defaults()`、`server_defaults()` 或 `decode(...)` 构造实例。

## RFC 9000 §18.2 界限校验 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` 校验所有规范限制：

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (最大允许值：16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` 会在返回 `Result.Ok(params)` 前检查 `bounds_ok()`，并强制执行严格的线格式规程：

- 重复的参数 ID（包括未知 ID）将以 `TpError.InvalidValue` 拒绝；单次出现的未知 ID 按 RFC 9000 §18.1 予以忽略。
- 声明长度超出缓冲区末尾时返回 `TpError.Truncated`。
- 格式错误的 varint 返回 `TpError.VarintFailure`；无效的定长/标志长度或 varint 值内部存在尾随字节则返回 `TpError.InvalidLength`。

## 线编码示例 {#wire-encoding-examples}

标量参数编码为三个 varint（`id`、`length`、`value`）：

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

标志参数编码时使用零长度字节：

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit（ID 0x2AB2 编码为 2 字节 varint）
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

全零的 IPv4 或 IPv6 地址表示不提供该地址族。

## 编解码示例 {#encode-decode-example}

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

## 另请参阅 {#see-also}

- [`core.net.quic` 概览](/zh/docs/stdlib/net/quic/) — 模块总览与状态。
- [TLS 1.3 扩展](/zh/docs/stdlib/net/tls/extensions) — 承载编码后传输参数的扩展 ID `57`。
