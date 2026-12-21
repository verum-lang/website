---
sidebar_position: 5
title: "QUIC トランスポートパラメータ (RFC 9000 §18)"
description: "ワイヤレイアウト、全パラメータカタログ、V9 境界定理、およびエンコード／デコード規律。"
locale: "ja"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/ja/docs/stdlib/net/quic/transport-params"
---

# QUIC トランスポートパラメータ — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

トランスポートパラメータは TLS 1.3 の `quic_transport_parameters` 拡張（ID 57）の内部で
交換されます。各パラメータは次の形式をとります。

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← 値のバイト長
    Parameter Value (..),
}
```

スカラーパラメータは値領域内に QUIC varint として値をエンコードし、フラグパラメータは
長さゼロの値を持ち、複合パラメータ（preferred_address）はサブ構造を運びます。

新しい接続は、ローカルの受信制限を直ちに適用します。リモートの送信クレジットはゼロから開始します。
ピアのトランスポートパラメータを認証した後、`QuicConnectionSm<Handshaking>` 上で
`install_peer_parameters(params)` を呼び出し、ピアの初期バイト制限およびストリーム制限を
インストールします。このメソッドは `Result<(), QuicError>` を返し、重複した呼び出しや
境界チェックに失敗するパラメータセットを拒否します。

## パラメータカタログ {#parameter-catalogue}

| ID | 名前 | 型 | デフォルト | 送信主体 |
|---:|------|----|------------|----------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 バイト) | なし | サーバーのみ |
| 0x01 | `max_idle_timeout` | varint ms | 0（無効） | 両方 |
| 0x02 | `stateless_reset_token` | 16 バイト | なし | サーバーのみ |
| 0x03 | `max_udp_payload_size` | varint | 65527 | 両方 (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | 両方 |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | 両方 |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | 両方 |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | 両方 |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | 両方 (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | 両方 (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | 両方 (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | 両方 (< 16384) |
| 0x0C | `disable_active_migration` | フラグ | なし | 両方 |
| 0x0D | `preferred_address` | 構造体 | なし | サーバーのみ |
| 0x0E | `active_connection_id_limit` | varint | 2 | 両方 (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | 必須 | 両方 |
| 0x10 | `retry_source_connection_id` | CID | なし | Retry 後のサーバーのみ |
| 0x20 | `max_datagram_frame_size` | varint | なし | 両方 (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | フラグ | なし | 両方 (RFC 9287) |

型は `core.net.quic.transport_params.TransportParams` です：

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

`TransportParams.defaults()` は RFC 9000 §18.2 のデフォルト値を返します。レコードのフィールドは `core.net.quic` にスコープが限定されているため、外部の呼び出し元は `defaults()`、`client_defaults()`、`server_defaults()`、または `decode(...)` を通じて値を構築します。

## 境界定理 (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` は、すべての有効なパラメータセットで
成立しなければならない（MUST）§18.2 の制約を強制します。

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

公開デコーダは `TransportParams` を返す前にこれらの境界を検査します。受理される最大の確認応答遅延は
16383 ミリ秒です。

デコード処理は、未知の ID を含め重複したパラメータ ID を拒否します。単一の未知のパラメータは
スキップされます。宣言された長さが利用可能なバイト数を超える場合、デコードは `TpError.Truncated` を
返します。不正な varint は `TpError.VarintFailure` を、固定長やフラグ長の誤り（または varint 値内の末尾の余剰バイト）は `TpError.InvalidLength` を、無効な数値や重複 ID は `TpError.InvalidValue` を返します。

## ワイヤエンコーディング {#wire-encoding}

各スカラーパラメータは、id、length、value という 3 つのネストされた varint です。
`max_idle_timeout=0 ms`、`max_udp_payload_size=1200 B`、および `initial_max_data=5` を持つ
最小サーバーパラメータブロックのバイト完全一致例：

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

1200 バイトの `max_udp_payload_size` は 2 バイト varint に収まります。すなわち、
上位 2 ビット `01`（14 ビットプレフィックス）+ 14 ビット値 0x4B0 → ワイヤバイト列
`0x44 0xB0` (0x4000 | 0x04B0) となります。

空ボディのパラメータ（`disable_active_migration`、`grease_quic_bit`）は
`[id_varint, 0x00]` を送出します：

```
0x0C 0x00                     ← disable_active_migration が存在
0x6A 0xB2 0x00                ← grease_quic_bit（id 0x2AB2 → 2 バイト varint）
```

greased な `grease_quic_bit` ID (0x2AB2) は 2 バイト QUIC varint としてエンコードされます。
すなわち、上位 2 ビット `01`（14 ビットプレフィックス）に値 0x2AB2 を加え、ワイヤバイト列
`0x6A 0xB2` となります。[`transport_params_encode_kat`](#references) および
[`rfc9000_transport_params_roundtrip`](#references) を参照してください。

## 優先アドレス {#preferred-address}

マイグレーションヒントを運ぶサーバー専用パラメータ 0x0D：

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← 長さバイト + CID バイト列
    stateless_reset_token: [Byte; 16],
}
```

IPv4 または IPv6 のいずれかは、すべてゼロにすることで「提供なし」を意味できます。CID 長は
単一バイトであり、その後に CID バイト列が続きます。[`preferred_address_roundtrip`](#references) を
参照してください。

## API {#api}

`TransportParams.defaults()` は欠落しているパラメータに対する RFC デフォルト値を構築します。
`TransportParams.client_defaults()` と `TransportParams.server_defaults()` は、接続および
ストリームごとのウィンドウを含め、エンドポイントビルダーが使用するローカル通知を構築します。
`encode(params: &TransportParams, out: &mut List<Byte>)` は、いずれのプロファイルまたはオプションの `transport_params()` メソッドが返す借用のどちらでも受け取ります。`decode(buf: &[Byte])` は `Result<TransportParams, TpError>` を返します。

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

## 参照 {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
