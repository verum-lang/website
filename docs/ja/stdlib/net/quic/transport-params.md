---
sidebar_position: 5
title: "QUIC トランスポートパラメータ (RFC 9000 §18)"
description: "ワイヤレイアウト、完全な RFC 9000 トランスポートパラメータカタログ、境界検証、およびエンコード／デコード API。"
status: partial
status_detail: "core.net.quic.transport_params のトランスポートパラメータのエンコード、デコード、および RFC 9000 §18.2 境界チェックは core-tests/net/quic/transport_params で部分的なインタプリタ適合性カバレッジを備えています。ネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "49cce540e516fc05"
slug: "/ja/docs/stdlib/net/quic/transport-params"
---

# QUIC トランスポートパラメータ — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

トランスポートパラメータは TLS 1.3 の `quic_transport_parameters` 拡張（ID `57`）の内部で交換されます。各パラメータは `(id, length, value)` の 3 つ組としてエンコードされます：

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // 値のバイト長
    Parameter Value (..),
}
```

スカラーパラメータは値領域内に QUIC varint を格納し、フラグパラメータは長さゼロの値を持ち、`preferred_address` は複合バイナリレコードを運びます。

接続はローカルの受信制限を直ちに適用し、リモートの送信クレジットはゼロから開始します。ピアのトランスポートパラメータを認証した後、`QuicConnectionSm<Handshake>` 上で `install_peer_parameters(params)` を呼び出して初期バイト制限およびストリーム制限をインストールします。重複した呼び出しや不正な境界は `Result.Err(QuicError)` を返します。

## クイックスタート {#quick-start}

RFC 9000 クライアントのデフォルトトランスポートパラメータを検証し、ワイヤエンコードおよびデコードでラウンドトリップします：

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

## パラメータカタログ {#parameter-catalogue}

| ID | 名前 | ワイヤ型 | デフォルト | 送信者 |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID（≤ 20 B） | なし | サーバーのみ |
| `0x01` | `max_idle_timeout` | varint ms | `0`（無効） | 双方 |
| `0x02` | `stateless_reset_token` | 16 バイト | なし | サーバーのみ |
| `0x03` | `max_udp_payload_size` | varint | `65527` | 双方（≥ `1200`） |
| `0x04` | `initial_max_data` | varint | `0` | 双方 |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | 双方 |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | 双方 |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | 双方 |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | 双方（≤ `2⁶⁰`） |
| `0x09` | `initial_max_streams_uni` | varint | `0` | 双方（≤ `2⁶⁰`） |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | 双方（≤ `20`） |
| `0x0B` | `max_ack_delay` | varint ms | `25` | 双方（`< 16384`） |
| `0x0C` | `disable_active_migration` | フラグ | なし | 双方 |
| `0x0D` | `preferred_address` | 複合レコード | なし | サーバーのみ |
| `0x0E` | `active_connection_id_limit` | varint | `2` | 双方（≥ `2`） |
| `0x0F` | `initial_source_connection_id` | CID | 必須 | 双方 |
| `0x10` | `retry_source_connection_id` | CID | なし | Retry 後のサーバーのみ |
| `0x20` | `max_datagram_frame_size` | varint | なし | 双方（RFC 9221） |
| `0x2AB2` | `grease_quic_bit` | フラグ | なし | 双方（RFC 9287） |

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

フィールドの可視性は `core.net.quic` にスコープされています。外部の呼び出し元は `defaults()`、`client_defaults()`、`server_defaults()`、または `decode(...)` を介してインスタンスを構築します。

## RFC 9000 §18.2 境界検証 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` はすべての規範的制限を検証します：

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (許容される最大値: 16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` は `Result.Ok(params)` を返す前に `bounds_ok()` を検査し、厳格なワイヤ衛生規則を強制します：

- 重複するパラメータ ID（未知の ID を含む）は `TpError.InvalidValue` で拒否されます。未知の ID の単一出現は RFC 9000 §18.1 に従って無視されます。
- バッファ終端を超える宣言長は `TpError.Truncated` を返します。
- 不正な varint は `TpError.VarintFailure` を返し、無効な固定長／フラグ長や varint 値内部の余剰バイトは `TpError.InvalidLength` を返します。

## ワイヤエンコーディング例 {#wire-encoding-examples}

スカラーパラメータは 3 つの varint（`id`、`length`、`value`）としてエンコードされます：

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

フラグパラメータは長さ 0 のバイトでエンコードされます：

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit (2 バイト varint としての ID 0x2AB2)
```

### `PreferredAddress`（`0x0D`） {#preferredaddress-0x0d}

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

すべてゼロの IPv4 または IPv6 アドレスは、そのアドレスファミリが提供されないことを示します。

## エンコード / デコード例 {#encode-decode-example}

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

## 関連項目 {#see-also}

- [`core.net.quic` 概要](/ja/docs/stdlib/net/quic/) — モジュールマップとステータス。
- [TLS 1.3 拡張](/ja/docs/stdlib/net/tls/extensions) — エンコードされたトランスポートパラメータを運ぶ拡張 ID `57`。
