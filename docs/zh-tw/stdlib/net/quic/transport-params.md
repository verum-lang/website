---
sidebar_position: 5
title: "QUIC 傳輸參數 (RFC 9000 §18)"
description: "傳輸格式佈局、完整 RFC 9000 傳輸參數目錄、邊界驗證以及編碼／解碼 API。"
status: unverified
status_detail: "傳輸參數編碼、解碼與 RFC 9000 §18.2 邊界檢查皆已實作於 core.net.quic.transport_params；core-tests/net/quic/transport_params 在 INVENTORY.md 中目前為 unverified。"
locale: "zh-tw"
canonicalId: "stdlib/net/quic/transport-params"
canonicalSha256: "c95546fdbee2fb3a"
slug: "/zh-tw/docs/stdlib/net/quic/transport-params"
---

# QUIC 傳輸參數 — RFC 9000 §18 {#quic-transport-parameters-rfc-9000-18}

傳輸參數是在 TLS 1.3 `quic_transport_parameters` 擴充功能（ID `57`）內部進行交換。每個參數皆編碼為 `(id, length, value)` 三元組：

```text
Transport Parameter {
    Parameter ID (i),
    Parameter Length (i),     // value 的位元組長度
    Parameter Value (..),
}
```

純量參數在值區域內攜帶 QUIC varint；旗標參數攜帶零長度值；`preferred_address` 則攜帶複合二進位記錄。

連線會立即強制執行其本機接收限制，而遠端傳送額度則從零開始。驗證對等端的傳輸參數後，請在 `QuicConnectionSm<Handshake>` 上呼叫 `install_peer_parameters(params)` 以安裝初始位元組與串流限制；重複呼叫或無效邊界會回傳 `Result.Err(QuicError)`。

## 快速入門 {#quick-start}

驗證 RFC 9000 用戶端預設傳輸參數，並透過線路編碼與解碼進行往返測試：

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

## 參數目錄 {#parameter-catalogue}

| ID | 名稱 | 傳輸型別 | 預設值 | 承載方 |
| ---: | --- | --- | --- | --- |
| `0x00` | `original_destination_connection_id` | CID（≤ 20 B） | 缺席 | 僅伺服器端 |
| `0x01` | `max_idle_timeout` | varint ms | `0`（停用） | 雙方 |
| `0x02` | `stateless_reset_token` | 16 位元組 | 缺席 | 僅伺服器端 |
| `0x03` | `max_udp_payload_size` | varint | `65527` | 雙方（≥ `1200`） |
| `0x04` | `initial_max_data` | varint | `0` | 雙方 |
| `0x05` | `initial_max_stream_data_bidi_local` | varint | `0` | 雙方 |
| `0x06` | `initial_max_stream_data_bidi_remote` | varint | `0` | 雙方 |
| `0x07` | `initial_max_stream_data_uni` | varint | `0` | 雙方 |
| `0x08` | `initial_max_streams_bidi` | varint | `0` | 雙方（≤ `2⁶⁰`） |
| `0x09` | `initial_max_streams_uni` | varint | `0` | 雙方（≤ `2⁶⁰`） |
| `0x0A` | `ack_delay_exponent` | varint `UInt8` | `3` | 雙方（≤ `20`） |
| `0x0B` | `max_ack_delay` | varint ms | `25` | 雙方（`< 16384`） |
| `0x0C` | `disable_active_migration` | 旗標 | 缺席 | 雙方 |
| `0x0D` | `preferred_address` | 複合記錄 | 缺席 | 僅伺服器端 |
| `0x0E` | `active_connection_id_limit` | varint | `2` | 雙方（≥ `2`） |
| `0x0F` | `initial_source_connection_id` | CID | 必要 | 雙方 |
| `0x10` | `retry_source_connection_id` | CID | 缺席 | Retry 後僅伺服器端 |
| `0x20` | `max_datagram_frame_size` | varint | 缺席 | 雙方（RFC 9221） |
| `0x2AB2` | `grease_quic_bit` | 旗標 | 缺席 | 雙方（RFC 9287） |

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

欄位的作用域限定於 `core.net.quic`；外部呼叫端應透過 `defaults()`、`client_defaults()`、`server_defaults()` 或 `decode(...)` 建構執行個體。

## RFC 9000 §18.2 邊界驗證 {#rfc-9000-18-2-bounds-validation}

`TransportParams.bounds_ok(&self) -> Bool` 驗證所有規範性限制：

```text
initial_max_streams_bidi   <= 2^60   (MAX_STREAMS_LIMIT)
initial_max_streams_uni    <= 2^60
ack_delay_exponent         <= 20     (MAX_ACK_DELAY_EXPONENT)
max_ack_delay_ms           <  16384  (最大接受值：16383 ms)
active_connection_id_limit >= 2      (MIN_ACTIVE_CID_LIMIT)
max_udp_payload_size       >= 1200   (MIN_MAX_UDP_PAYLOAD_SIZE)
```

`decode` 會在回傳 `Result.Ok(params)` 之前檢查 `bounds_ok()`，並強制執行嚴格的傳輸格式清潔規範：

- 重複的參數 ID（包含未知 ID）會以 `TpError.InvalidValue` 拒絕；單次出現的未知 ID 則依據 RFC 9000 §18.1 予以忽略。
- 宣告長度超出緩衝區尾端會回傳 `TpError.Truncated`。
- 格式錯誤的 varint 會回傳 `TpError.VarintFailure`；無效的固定／旗標長度或 varint 值內部的尾隨位元組則回傳 `TpError.InvalidLength`。

## 傳輸編碼範例 {#wire-encoding-examples}

純量參數編碼為三個 varint（`id`、`length`、`value`）：

```text
0x01 0x01 0x00           // max_idle_timeout = 0
0x03 0x02 0x44 0xB0      // max_udp_payload_size = 1200 (0x4000 | 0x04B0)
0x04 0x01 0x05           // initial_max_data = 5
```

旗標參數以零長度位元組編碼：

```text
0x0C 0x00                // disable_active_migration
0x6A 0xB2 0x00           // grease_quic_bit（ID 0x2AB2 編碼為 2 位元組 varint）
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

全零的 IPv4 或 IPv6 位址表示不提供該位址家族。

## 編碼／解碼範例 {#encode-decode-example}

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

## 另請參閱 {#see-also}

- [`core.net.quic` 概覽](/zh-tw/docs/stdlib/net/quic/) — 模組對照表與狀態。
- [TLS 1.3 擴充功能](/zh-tw/docs/stdlib/net/tls/extensions) — 承載編碼後傳輸參數的擴充功能 ID `57`。
