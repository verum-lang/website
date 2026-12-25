---
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "純 Verum 實作的 HTTP/2 線路協定（訊框層、SETTINGS、串流 FSM）與 HPACK 標頭壓縮（靜態／動態表、霍夫曼編碼、字面形式）。為任何 HTTP/2 用戶端、伺服器或代理伺服器的基礎設施。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/zh-tw/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

純 Verum 實作的 HTTP/2（RFC 7540）及其搭配的標頭壓縮格式 HPACK（RFC 7541）。`core.net.http2` 提供線路層級（wire-level）的原語 — 訊框編碼／解碼、HPACK 編碼器／解碼器、串流狀態機 — 用以組裝用戶端、伺服器或透明代理伺服器。

## 規格對齊 {#spec-alignment}

| 規格 | 標題 | 涵蓋範圍 |
|------|-------|----------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | 訊框層、SETTINGS、串流 FSM、GOAWAY、錯誤碼 |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 靜態表（§A）、動態表、霍夫曼編碼（§B）、整數編解碼器（§5.1）、字面形式（§6.1–§6.3） |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2（取代 7540） | 延續所有規格釐清；串流優先權樹已棄用且未實作 |

## 模組結構 {#module-layout}

| 子模組 | 用途 |
|-----------|---------|
| `core.net.http2` (mod) | `PREFACE`（24 位元組魔術值），以及下方公開介面的扁平化重新匯出 |
| `core.net.http2.error` | `Http2Error` 作用域標籤變體、`ErrorCode`（含 RFC §7 全部 14 個常數） |
| `core.net.http2.frame` | `FrameHeader`、`Frame` 具型別 ADT、`FrameType`、`FrameFlags`、編碼／`decode_payload` |
| `core.net.http2.settings` | `Settings`、`SettingId`、RFC §6.5.2 預設值、具邊界檢查的 `apply` |
| `core.net.http2.huffman` | RFC 7541 附錄 B 霍夫曼編碼與有界解碼，使用 HPACK 與 QPACK 共用的編碼表 |
| `core.net.http2.static_table` | 61 個項目的 HPACK 靜態表（RFC 7541 §A） |
| `core.net.http2.hpack` | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable`、`HpackError` |
| `core.net.http2.stream` | `StreamFsm`、`StreamState`、`StreamEvent`、`StreamTransitionError` |

## 連線序言 {#connection-preface}

每個 HTTP/2 連線在完成 ALPN 協商的 TLS 交握後，都由用戶端立即傳送完全相符的這 24 個位元組（RFC 7540 §3.5）作為開場：

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

序言之後，雙方各自傳送一個 `SETTINGS` 訊框；`SETTINGS` 並非選用項目，且必須出現在任何其他訊框型別之前。

## 訊框管線 {#frame-pipeline}

```mermaid
flowchart LR
    R["讀取 9 位元組標頭"] --> D[FrameHeader.decode]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|否| G["GOAWAY + FRAME_SIZE_ERROR"]
    B -->|是| P["讀取酬載"]
    P --> F[Frame.decode_payload]
    F --> M["依變體分派"]
```

一個最簡迴圈範例：

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK 解碼 + 串流 FSM 步進 + 應用程式分派。
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // 流量控制計帳 + 主體組裝。
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING、WINDOW_UPDATE、RST_STREAM 由連線驅動程式處理 */ }
        }
    }
}
```

## 訊框型別（RFC 7540 §6） {#frame-types-rfc-7540-6}

| 型別 | 十六進位 | 用途 | 有效串流 ID |
|------|-----|---------|-----------------|
| `DataFrame` | 0x0 | 應用程式資料；受流量控制 | stream ≠ 0 |
| `HeadersFrame` | 0x1 | 請求／回應標頭區塊 | stream ≠ 0 |
| `PriorityFrame` | 0x2 | 建議性優先權（已在 9113 中棄用） | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | 終止單一串流 | stream ≠ 0 |
| `SettingsFrame` | 0x4 | 連線參數／ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | 伺服器推送保留 | stream ≠ 0 |
| `PingFrame` | 0x6 | 保持連線／RTT 探測 | stream = 0 |
| `GoAwayFrame` | 0x7 | 優雅關閉連線 | stream = 0 |
| `WindowUpdateFrame` | 0x8 | 流量控制額度 | 0 或串流 ID |
| `ContinuationFrame` | 0x9 | HEADERS / PUSH_PROMISE 後續接續部分 | stream ≠ 0 |

出現在錯誤串流 ID 上的訊框會以帶有 `ErrorCode.PROTOCOL_ERROR` 的 `Http2Error.ConnectionError` 回報 — `stream 0` 保留給連線層級訊框使用，不能攜帶請求／回應資料。

## `SettingId` 與 `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### 預設值與邊界 {#default-values-and-bounds}

| 參數 | RFC 預設值 | 邊界 |
|-----------|-------------|--------|
| HEADER_TABLE_SIZE | 4096 | 無號 32 位元整數，無硬性上限 |
| ENABLE_PUSH | 1 (true) | 0 或 1 — 其他任何值皆為 `PROTOCOL_ERROR` |
| MAX_CONCURRENT_STREAMS | 無限制 | 0 表示停用新串流（合法） |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1；溢位為 `FLOW_CONTROL_ERROR` |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1；超出範圍為 `PROTOCOL_ERROR` |
| MAX_HEADER_LIST_SIZE | 無限制 | 建議性質 — 對等端仍可能超過 |

`Settings.apply(id, value)` 會執行這些邊界檢查，並在違規時回傳 `Http2Error.ConnectionError`，使行為不端的對等端無法默默破壞連線狀態。未知的 `SettingId` 會被忽略（§6.5.2，MUST）。

## HPACK {#hpack}

HPACK 將一連串標頭欄位編碼為*表示法（representations）*：

| 形式 | 前綴 | §    | 用途 |
|------|--------|------|-----|
| 索引標頭欄位（Indexed header field） | `0b1xxxxxxx` | 6.1   | 參考靜態／動態表中的項目 |
| 具增量索引的字面形式（Literal w/ incremental indexing） | `0b01xxxxxx` | 6.2.1 | 送出並插入動態表 |
| 不具索引的字面形式（Literal w/o indexing） | `0b0000xxxx` | 6.2.2 | 送出但不插入動態表 |
| 永不索引的字面形式（Literal never-indexed） | `0b0001xxxx` | 6.2.3 | 送出；代理伺服器必須保持永不索引形式轉發 |
| 動態表大小更新（Dynamic table size update） | `0b001xxxxx` | 6.3 | 縮小／擴張解碼器的動態表 |

### 編碼器／解碼器配對 {#encoder-decoder-pair}

請為連線的每個方向各自保留一組編碼器與解碼器。在此範例中，第一個字面欄位會進入動態表，第二個則使用永不索引表示法。

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

解碼器會依線路順序回傳欄位。每個欄位的 `name()` 與 `value()` 皆借用其文字。無效的索引會產生 `HpackError.InvalidIndex`。

### 動態表大小調整 {#dynamic-table-sizing}

動態表起始大小為 `DEFAULT_HEADER_TABLE_SIZE = 4096` 位元組。當對等端的 `SETTINGS` 宣告了不同的 `HEADER_TABLE_SIZE` 時，解碼器會立即調整大小（§6.3）。編碼器可透過 `schedule_resize(new_max)` 排程調整大小 — 下一次呼叫 `encode` 時，會在標頭區塊之前送出 §6.3 的更新表示法。

每個項目的成本為其名稱與值的位元組長度總和再加上 32 位元組。大於上限的插入動作會清空動態表，而該超大欄位仍會出現在解碼後的標頭清單中。

## 靜態表（RFC 7541 §A） {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` 會回傳 `Maybe<HpackStaticEntry>`。索引 1 到 61 選取從 `:authority` 到 `www-authenticate` 的項目；其他任何索引則回傳 `Maybe.None`。`name()` 與 `value()` 皆借用靜態文字。在與 `Http2DynamicTable.lookup` 結合的查詢中，索引 62 會選取最新的動態項目。

## 串流狀態機（RFC 7540 §5.1） {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: 傳送 PUSH_PROMISE
    Idle --> ReservedRemote: 接收 PUSH_PROMISE
    Idle --> Open: 傳送/接收 HEADERS (無 END_STREAM)
    Idle --> HalfClosedLocal: 傳送 HEADERS + END_STREAM
    Idle --> HalfClosedRemote: 接收 HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: 傳送 HEADERS
    ReservedRemote --> HalfClosedLocal: 接收 HEADERS
    Open --> HalfClosedLocal: 傳送 END_STREAM
    Open --> HalfClosedRemote: 接收 END_STREAM
    HalfClosedLocal --> Closed: 接收 END_STREAM 或 RST_STREAM
    HalfClosedRemote --> Closed: 傳送 END_STREAM 或 RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // 用戶端串流為奇數
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

無效的狀態轉換會以 `StreamTransitionError.InvalidTransition { state, event }` 回報；連線驅動程式會依嚴重程度將其轉換為串流層級的 `RST_STREAM`（搭配 `PROTOCOL_ERROR`）或連線層級的 `GOAWAY`（§5.4.1 與 §5.4.2）。

### 串流 ID 配置 {#stream-id-allocation}

| 角色 | 奇偶性 | 輔助函式 |
|------|--------|--------|
| 用戶端發起 | 奇數 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| 伺服器推送 | 偶數 | `next_server_stream_id(current) -> Maybe<UInt32>` |

一旦 31 位元 ID 空間（`0x7FFFFFFF`）耗盡，兩者皆會回傳 `None` — 驅動程式此時必須（MUST）傳送 `GOAWAY` 並關閉連線（RFC 7540 §5.1.1）。

## 錯誤模型 {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### `ErrorCode` 常數（RFC 7540 §7） {#errorcode-constants-rfc-7540-7}

| 十六進位 | 名稱 | 意義 |
|-----|------|---------|
| 0x00 | `NO_ERROR` | 正常關閉 |
| 0x01 | `PROTOCOL_ERROR` | 一般規格違反 |
| 0x02 | `INTERNAL_ERROR` | 對等端內部錯誤 |
| 0x03 | `FLOW_CONTROL_ERROR` | 視窗計帳不一致 |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK 等待逾時 |
| 0x05 | `STREAM_CLOSED` | 在已關閉的串流上收到訊框 |
| 0x06 | `FRAME_SIZE_ERROR` | 訊框超過 MAX_FRAME_SIZE |
| 0x07 | `REFUSED_STREAM` | 伺服器拒絕處理串流 — 可安全重試 |
| 0x08 | `CANCEL` | 不再需要該請求 |
| 0x09 | `COMPRESSION_ERROR` | HPACK 狀態已損毀 — 致命的連線錯誤 |
| 0x0A | `CONNECT_ERROR` | CONNECT 方法通道失敗 |
| 0x0B | `ENHANCE_YOUR_CALM` | 準入控制 — 請退避降低速率 |
| 0x0C | `INADEQUATE_SECURITY` | TLS 參數安全性不足 |
| 0x0D | `HTTP_1_1_REQUIRED` | 對等端無法於此請求使用 HTTP/2 |

`connection_error(code, reason)` 與 `stream_error(stream_id, code, reason)` 為標準建構函式；它們會將原始 u32 錯誤碼包裝於 `ErrorCode.new` 中並複製原因文字。

## 流量控制 {#flow-control}

`INITIAL_WINDOW_SIZE`（預設為 65535）限制每個對等端在收到 `WINDOW_UPDATE` 之前可傳輸的 DATA 量。每個 DATA 訊框都會同時扣減串流層級與連線層級的視窗；若視窗可能變成負值，即構成 `FLOW_CONTROL_ERROR`。訊框層僅追蹤原始額度整數；較高層級的編排（如 BDP 驅動的自適應調整、逐串流優先順序調度）位於此模組之上，通常實作於 weft 中介軟體層。

## 延後項目 {#deferred}

- 完整的 RFC 7540 §5.3 優先權樹（在 RFC 9113 中已棄用，改採 HTTP/3 所使用的可擴充優先權方案）。
- 基於 BDP 的自動視窗調整（位於連線驅動程式，而非線路層）。
- ALPN 協商銜接 — 由 `core.net.tls` 提供所選定的 ALPN。

## 延伸閱讀 {#see-also}

- [`stdlib/net/http3`](/zh-tw/docs/stdlib/net/http3/) — HTTP/3 + QPACK；共用相似的靜態表版面配置設計哲學。
- [`stdlib/net/tls`](/zh-tw/docs/stdlib/net/tls/) — 負責攜帶 `h2` ALPN 識別碼的 TLS 1.3 交握。
- [`stdlib/compress`](/zh-tw/docs/stdlib/compress) — 選用的 `permessage-deflate` 風格主體壓縮位於 HPACK 之上，而非其內部。
