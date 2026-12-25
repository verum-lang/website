---
sidebar_position: 5
title: QUIC 傳輸參數 (RFC 9000 §18)
description: 線路佈局、完整參數目錄、V9 邊界定理，以及編碼/解碼規範。
locale: "zh-tw"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "811f0058c02de8df"
slug: "/zh-tw/docs/stdlib/net/quic/transport-params"
---

# QUIC 傳輸參數 — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

傳輸參數是在 TLS 1.3 `quic_transport_parameters` 擴充功能（ID 57）內部進行交換。每個參數的格式如下：

```
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     ← 值的位元組長度
    Parameter Value (..),
}
```

純量參數會將其值以 QUIC 變長整數 (varint) 編碼於值區域內；旗標參數具有零長度的值；複合參數（preferred_address）則攜帶子結構。

新連線會立即強制執行其本機接收限制。遠端傳送額度起始為零。在驗證對等端的傳輸參數後，請於 `QuicConnectionSm<Handshaking>` 上呼叫 `install_peer_parameters(params)` 以安裝對等端的初始位元組與串流限制。它會回傳 `Result<(), QuicError>`，並拒絕重複呼叫或未通過邊界檢查的參數集。

## 參數目錄 {#parameter-catalogue}

| ID | 名稱 | 型別 | 預設值 | 承載方 |
|----:|------|------|---------|---------|
| 0x00 | `original_destination_connection_id` | CID (≤ 20 位元組) | 缺席 | 僅伺服器端 |
| 0x01 | `max_idle_timeout` | varint ms | 0（停用） | 雙方 |
| 0x02 | `stateless_reset_token` | 16 位元組 | 缺席 | 僅伺服器端 |
| 0x03 | `max_udp_payload_size` | varint | 65527 | 雙方 (≥ 1200) |
| 0x04 | `initial_max_data` | varint | 0 | 雙方 |
| 0x05 | `initial_max_stream_data_bidi_local` | varint | 0 | 雙方 |
| 0x06 | `initial_max_stream_data_bidi_remote` | varint | 0 | 雙方 |
| 0x07 | `initial_max_stream_data_uni` | varint | 0 | 雙方 |
| 0x08 | `initial_max_streams_bidi` | varint | 0 | 雙方 (≤ 2⁶⁰) |
| 0x09 | `initial_max_streams_uni` | varint | 0 | 雙方 (≤ 2⁶⁰) |
| 0x0A | `ack_delay_exponent` | varint u8 | 3 | 雙方 (≤ 20) |
| 0x0B | `max_ack_delay` | varint ms | 25 | 雙方 (< 16384) |
| 0x0C | `disable_active_migration` | flag | 缺席 | 雙方 |
| 0x0D | `preferred_address` | struct | 缺席 | 僅伺服器端 |
| 0x0E | `active_connection_id_limit` | varint | 2 | 雙方 (≥ 2) |
| 0x0F | `initial_source_connection_id` | CID | 必要 | 雙方 |
| 0x10 | `retry_source_connection_id` | CID | 缺席 | 僅伺服器端（Retry 之後） |
| 0x20 | `max_datagram_frame_size` | varint | 缺席 | 雙方 (RFC 9221) |
| 0x2AB2 | `grease_quic_bit` | flag | 缺席 | 雙方 (RFC 9287) |

該型別為 `core.net.quic.transport_params.TransportParams`：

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

`TransportParams.defaults()` 會回傳 RFC 9000 §18.2 的預設值。該記錄型別的欄位作用域限定於 `core.net.quic`；外部呼叫端應透過 `defaults()`、`client_defaults()`、`server_defaults()` 或 `decode(...)` 來建構值。

## 邊界定理 (V9) {#bounds-theorem-v9}

`core.net.quic.transport_params.TransportParams.bounds_ok()` 會強制執行每個有效參數集都必須成立的 §18.2 約束條件：

```
initial_max_streams_bidi     ≤ 2^60    (MAX_STREAMS_LIMIT)
initial_max_streams_uni      ≤ 2^60
ack_delay_exponent           ≤ 20      (MAX_ACK_DELAY_EXPONENT)
max_ack_delay                < 16384 ms
active_connection_id_limit   ≥ 2       (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size         ≥ 1200    (MIN_MAX_UDP_PAYLOAD_SIZE)
```

公開解碼器在回傳 `TransportParams` 前會先檢查這些邊界。可接受的最大確認延遲為 16383 毫秒。

解碼操作會拒絕重複的參數 ID，包含未知 ID 在內。單一未知參數會被略過。若宣告的長度超過可用位元組數，解碼會回傳 `TpError.Truncated`。格式錯誤的變長整數會回傳 `TpError.VarintFailure`；錯誤的固定長度或旗標長度（或變長整數值內的尾隨位元組）會回傳 `TpError.InvalidLength`；無效的數值或重複的 ID 則會回傳 `TpError.InvalidValue`。

## 線路編碼 {#wire-encoding}

每個純量參數皆為三個巢狀變長整數：ID、長度與值。以下為一個包含 `max_idle_timeout=0 ms`、`max_udp_payload_size=1200 B` 與 `initial_max_data=5` 之最小伺服器端參數區塊的位元組精確範例：

```
0x01 0x01 0x00                ← max_idle_timeout = 0
0x03 0x02 0x44 0xB0           ← max_udp_payload_size = 1200
0x04 0x01 0x05                ← initial_max_data = 5
```

1200 位元組的 `max_udp_payload_size` 會溢位至 2 位元組變長整數：前 2 個位元為 `01`（14 位元前綴）加上 14 位元值 0x4B0 → 線路位元組為 `0x44 0xB0`（0x4000 | 0x04B0）。

空主體參數（`disable_active_migration`、`grease_quic_bit`）會輸出 `[id_varint, 0x00]`：

```
0x0C 0x00                     ← disable_active_migration 存在
0x6A 0xB2 0x00                ← grease_quic_bit (id 0x2AB2 → 2 位元組變長整數)
```

經 GREASE 化的 `grease_quic_bit` ID（0x2AB2）會編碼為 2 位元組的 QUIC 變長整數：前 2 個位元 `01`（14 位元前綴）加上值 0x2AB2 → 線路位元組為 `0x6A 0xB2`。請參閱 [`transport_params_encode_kat`](#references) 與 [`rfc9000_transport_params_roundtrip`](#references)。

## 偏好位址 {#preferred-address}

僅供伺服器端使用的參數 0x0D，攜帶遷移提示資訊：

```
PreferredAddress {
    ipv4_addr: [Byte; 4],
    ipv4_port: UInt16,
    ipv6_addr: [Byte; 16],
    ipv6_port: UInt16,
    connection_id: ConnectionId,            ← 長度位元組 + CID 位元組
    stateless_reset_token: [Byte; 16],
}
```

IPv4 或 IPv6 皆可為全零，代表「未提供」。CID 長度為單一位元組，後方接著 CID 位元組。請參閱 [`preferred_address_roundtrip`](#references)。

## API {#api}

`TransportParams.defaults()` 會針對缺席的參數建構 RFC 預設值。`TransportParams.client_defaults()` 與 `TransportParams.server_defaults()` 會建構端點建構器所使用的本機通告值，包含其連線與每串流視窗。`encode(params: &TransportParams, out: &mut List<Byte>)` 可接受任一組設定檔，或選項之 `transport_params()` 方法回傳的借用參考。`decode(buf: &[Byte])` 會回傳 `Result<TransportParams, TpError>`。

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

## 參考資料 {#references}

- `vcs/specs/L2-standard/net/quic/transport_params_defaults.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_bounds.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/transport_params_optionals_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/rfc9000_transport_params_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/preferred_address_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr`
