---
sidebar_position: 37
title: "core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK"
description: "純 Verum 實作的 HTTP/2 線路協定（訊框層、SETTINGS、串流 FSM）與 HPACK 標頭壓縮（靜態／動態表、霍夫曼編碼、字面形式）。為任何 HTTP/2 用戶端、伺服器或代理伺服器的基礎設施。"
status: partial
status_detail: "直譯器一致性測試已於 core-tests/net/http2 中的全部 8 個子模組通過：error、hpack、static_table 與 stream 為 stable，而傘狀模組、frame、settings 與 huffman 測試套件具備 partial 涵蓋範圍；原生 AOT 對等性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/zh-tw/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

純 Verum 實作的 HTTP/2（RFC 7540 / RFC 9113）及其搭配的標頭壓縮格式 HPACK（RFC 7541），在 `core/rings.toml` 中位於 **Ring 5 — domain**。`core.net.http2` 提供線路層級（wire-level）的原語——訊框編碼／解碼、HPACK 編碼器／解碼器、`SETTINGS` 驗證以及逐串流有限狀態機——用以組裝 HTTP/2 用戶端、伺服器或透明代理伺服器。

## 選擇 HTTP/2 元件 {#choosing-an-http2-component}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 剖析或序列化 9 位元組標頭與具型別訊框（`DATA`、`HEADERS`、`SETTINGS`、`PING`、`GOAWAY`、`WINDOW_UPDATE`、`RST_STREAM`、`CONTINUATION`） | `FrameHeader`、`Http2Frame`、`FrameType`、`FrameFlags` | `core.net.http2.frame` |
| 協商連線上限並驗證 RFC §6.5.2 邊界 | `Settings`、`SettingId`、`apply` | `core.net.http2.settings` |
| 使用靜態／動態表壓縮與解壓縮標頭區塊 | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable` | `core.net.http2.hpack` |
| 追蹤 RFC §5.1 串流生命週期轉移並配置串流 ID | `StreamFsm`、`StreamState`、`StreamEvent` | `core.net.http2.stream` |
| 共用霍夫曼編解碼器或 61 項靜態標頭表（亦供 QPACK 重複使用） | `huffman`、`static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| 更高階的網路層、QUIC/HTTP/3 傳輸，或服務網格控制平面 | [`core.net`](./net)、[`core.net.quic` / HTTP/3](./quic-http3) 或 [`core.mesh`](./mesh) | 同層網路／網格模組 |

## 規格對齊 {#spec-alignment}

| 規格 | 標題 | 涵蓋範圍 |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | 訊框層、SETTINGS、串流 FSM、GOAWAY、錯誤碼 |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | 靜態表（§A）、動態表、霍夫曼編碼（§B）、整數編解碼器（§5.1）、字面形式（§6.1–§6.3） |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2（取代 7540） | 延續所有規格釐清；已棄用的串流優先權樹未實作 |

## 模組結構 {#module-layout}

| 子模組 | 用途 |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE`（24 位元組魔術值），以及核心訊框處理、`SETTINGS`、HPACK 編碼器／解碼器、串流 FSM 與錯誤型別的重新匯出（如需 `StreamEvent`、`PriorityData`、設定常數、`Http2DynamicTable`、`huffman` 與 `static_table`，請直接掛載對應子模組） |
| `core.net.http2.error` | `Http2Error` 作用域標籤變體、`ErrorCode`（含 RFC §7 全部 14 個常數）、`connection_error`、`stream_error` |
| `core.net.http2.frame` | `FrameHeader`、`Http2Frame` 具型別 ADT、`FrameType`、`FrameFlags`、`PriorityData`、`encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`、`SettingId`、RFC §6.5.2 預設值、具邊界檢查的 `apply` |
| `core.net.http2.huffman` | 由 HPACK 與 QPACK 共用的 RFC 7541 附錄 B 霍夫曼編碼與有界解碼 |
| `core.net.http2.static_table` | 61 項的 HPACK 靜態表（RFC 7541 §A） |
| `core.net.http2.hpack` | `HpackEncoder`、`HpackDecoder`、`HeaderField`、`Http2DynamicTable`、`HpackError` |
| `core.net.http2.stream` | `StreamFsm`、`StreamState`、`StreamEvent`、`StreamTransitionError`、串流 ID 配置器 |

## 快速入門 {#quick-start}

編碼與解碼 HTTP/2 HPACK 標頭區塊，並將用戶端串流狀態機從 `Idle` 推進至 `Closed`：

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## 連線前言 {#connection-preface}

每個 HTTP/2 連線在經過 ALPN 協商的 TLS（`h2`）完成後，用戶端都必須立即傳送確切這 24 個位元組（RFC 9113 §3.4）：

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// 在 TcpStream 上請使用 write_all_bytes(&PREFACE).await（TlsStream 提供 async write_all）。
// 輔助函式 read_exact_24 會從傳輸層讀取 24 個位元組，並將 I/O 錯誤映射為 Http2Error.IoFailure。
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

在前言之後，通訊雙方各傳送一個 `SETTINGS` 訊框；`SETTINGS` 訊框為強制性，且必須出現在任何其他訊框型別之前。

## 訊框處理管線 {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

一個最小化的訊框迴圈（其中 `read_exact_9`、`read_exact_owned` 與 `send_settings_ack` 是將 I/O 錯誤映射為 `Http2Error.IoFailure` 的傳輸輔助函式）：

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK 解碼 + StreamFsm 步進 + 應用程式分派。
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // 流量控制記帳 + 主體組裝。
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## 訊框型別（`Http2Frame`，RFC 9113 §6） {#frame-types-http2frame-rfc-9113-6}

| `Http2Frame` 變體 | `FrameType` 線路位元組 | 用途 | 有效串流 ID |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | 應用程式有效負載；受流量控制 | stream ≠ 0 |
| `HeadersFrame` | `0x1` | 請求／回應標頭區塊片段 | stream ≠ 0 |
| `PriorityFrame` | `0x2` | 建議性優先權（在 RFC 9113 中已棄用） | stream ≠ 0 |
| `RstStreamFrame` | `0x3` | 終止單一串流 | stream ≠ 0 |
| `SettingsFrame` | `0x4` | 連線參數或 ACK | stream = 0 |
| `PushPromiseFrame` | `0x5` | 伺服器推送保留 | stream ≠ 0 |
| `PingFrame` | `0x6` | 保活／RTT 探測（8 個不透明位元組） | stream = 0 |
| `GoAwayFrame` | `0x7` | 優雅連線關閉 | stream = 0 |
| `WindowUpdateFrame` | `0x8` | 流量控制額度增量 | 0 或串流 ID |
| `ContinuationFrame` | `0x9` | `HEADERS` / `PUSH_PROMISE` 延續片段 | stream ≠ 0 |
| `UnknownFrame` | `> 0x9` | 原封不動保留的未識別擴充訊框 | 任意有效 31 位元 ID |

抵達於錯誤串流 ID 上的訊框會以帶有 `ErrorCode.PROTOCOL_ERROR` 的 `Http2Error.ConnectionError` 呈現——根據 RFC 9113 §5.1，`stream 0` 保留給連線作用域訊框，不能承載請求或回應資料。`Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>` 會在將任何位元組附加至 `out` 之前，先驗證串流 ID、有效負載邊界與優先權相依性。

## `SettingId` 與 `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| 參數 | RFC 預設值 | 由 `Settings.apply` 強制執行的邊界 |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | 無號 32 位元，無硬性上限 |
| `ENABLE_PUSH` | `1`（`true`） | `0` 或 `1` —— 任何其他值皆回傳 `PROTOCOL_ERROR` |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF`（無上限） | `0` 會停用新串流（合法） |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1`（`0x7FFFFFFF`）；溢位回傳 `FLOW_CONTROL_ERROR` |
| `MAX_FRAME_SIZE` | `16384` | `16384`（`2¹⁴`）至 `16777215`（`2²⁴ − 1`）；超出範圍回傳 `PROTOCOL_ERROR` |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF`（無上限） | 建議性質 —— 對端仍可能傳送更大的清單 |

`Settings.apply(id, value)` 會執行這些邊界檢查，並在違規時回傳 `Http2Error.ConnectionError`，使不當行為的對端無法靜默損毀連線狀態。未知的 `SettingId` 值會依據 RFC 9113 §6.5.2 予以忽略。

## HPACK（`core.net.http2.hpack`） {#hpack-core-net-http2-hpack}

HPACK 將一連串標頭欄位編碼為線路表示形式：

| 形式 | 前綴 | RFC 7541 章節 | 用途 |
| --- | --- | --- | --- |
| 索引標頭欄位 | `0b1xxxxxxx` | §6.1 | 參考靜態表或動態表中的項目 |
| 帶增量索引的字面形式 | `0b01xxxxxx` | §6.2.1 | 輸出並插入動態表 |
| 不帶索引的字面形式 | `0b0000xxxx` | §6.2.2 | 僅輸出而不插入 |
| 永不索引的字面形式 | `0b0001xxxx` | §6.2.3 | 輸出；代理伺服器必須保留永不索引編碼（用於機密資料） |
| 動態表大小更新 | `0b001xxxxx` | §6.3 | 縮減或擴充解碼器的動態表 |

### 編碼器／解碼器配對 {#encoder-decoder-pair}

在連線的每個方向上各自保留一個 `HpackEncoder` 與一個 `HpackDecoder`。在下方的範例中，第一個標頭進入動態表，而第二個則使用永不索引表示法：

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

動態表起始大小為 `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096` 位元組。呼叫 `decoder.set_max_table_size(size)` 會更新允許的上限，並在 `size` 小於目前表上限時立即縮減動態表；而擴大作用中的表大小則發生於對端在標頭區塊中發出 §6.3 動態表大小更新指令之時。編碼器則透過 `schedule_resize(new_max)` 排程調整大小，在下一個編碼標頭區塊之前先輸出一個 §6.3 大小更新指令。

每個項目的成本為 `name.len() + value.len() + 32` 位元組。插入大於目前最大大小的項目會清空動態表，同時仍會輸出解碼後的標頭欄位。

### 霍夫曼編解碼器（`core.net.http2.huffman`） {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman` 公開 RFC 7541 §5.2 / 附錄 B 的霍夫曼字串編碼與有界解碼（與 `core.net.h3` QPACK 共用）：

| 函式 / 型別 | 簽章 / 變體 | 語意 |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | 將一個以 EOS 填補的霍夫曼編碼字串附加至 `out` |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | 包含尾端 EOS 前綴填補的精確編碼位元組長度 |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | 最多附加 `max_output` 個已解碼的八位元組並回傳附加位元組數；發生錯誤時保持 `out` 不變 |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | 拒絕非 EOS 或 `> 7` 位元的填補、明確的 EOS 符號，以及超出 `max_output` 的輸出（`Display`、`Debug`、`PartialEq`、`Eq`） |

## 靜態表（`core.net.http2.static_table`） {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` 回傳 `Maybe<HpackStaticEntry>`。索引 `1` 至 `61` 依序選取 RFC 7541 附錄 A 中從 `:authority` 到 `www-authenticate` 的項目；任何其他索引則產生 `Maybe.None`。`name()` 與 `value()` 兩者皆借用靜態文字。在與 `Http2DynamicTable.lookup` 結合的查詢中，索引 `62` 會選取最新的動態項目。

## 串流狀態機（`core.net.http2.stream`） {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // 用戶端串流為奇數
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

無效的轉換會以 `StreamTransitionError.InvalidTransition { state, event }` 呈現；連線驅動程式會依嚴重程度將其轉譯為帶有 `PROTOCOL_ERROR` 的串流層級 `RST_STREAM`，或連線層級的 `GOAWAY`（RFC 9113 §5.4）。

### 串流 ID 配置 {#stream-id-allocation}

| 角色 | 奇偶性 | 輔助函式 |
| --- | --- | --- |
| 用戶端發起 | 奇數 | `next_client_stream_id(current) -> Maybe<UInt32>` |
| 伺服器推送 | 偶數 | `next_server_stream_id(current) -> Maybe<UInt32>` |

一旦 31 位元 ID 空間（`0x7FFFFFFF`）耗盡，兩者皆會回傳 `Maybe.None`——驅動程式此時**必須**傳送 `GOAWAY` 並關閉連線（RFC 9113 §5.1.1）。

## 錯誤模型（`core.net.http2.error`） {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### `ErrorCode` 常數（RFC 9113 §7） {#errorcode-constants-rfc-9113-7}

| 十六進位 | 常數 | 意義 |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | 正常關閉 |
| `0x01` | `PROTOCOL_ERROR` | 一般協定違規 |
| `0x02` | `INTERNAL_ERROR` | 對端內部錯誤 |
| `0x03` | `FLOW_CONTROL_ERROR` | 視窗記帳不一致 |
| `0x04` | `SETTINGS_TIMEOUT` | `SETTINGS` ACK 耗時過久 |
| `0x05` | `STREAM_CLOSED` | 在已關閉的串流上收到訊框 |
| `0x06` | `FRAME_SIZE_ERROR` | 訊框超過 `MAX_FRAME_SIZE` |
| `0x07` | `REFUSED_STREAM` | 伺服器拒絕處理串流——可安全重試 |
| `0x08` | `CANCEL` | 不再需要該請求 |
| `0x09` | `COMPRESSION_ERROR` | HPACK 狀態損毀——對連線為致命錯誤 |
| `0x0A` | `CONNECT_ERROR` | `CONNECT` 通道失敗 |
| `0x0B` | `ENHANCE_YOUR_CALM` | 准入控制——請退避（亦會與 `ExcessiveRstStream` 配對） |
| `0x0C` | `INADEQUATE_SECURITY` | TLS 參數過弱 |
| `0x0D` | `HTTP_1_1_REQUIRED` | 對端無法在此請求上使用 HTTP/2 |

`connection_error(code, reason)` 與 `stream_error(stream_id, code, reason)` 透過將原始 `UInt32` 代碼包裝進 `ErrorCode.new` 並複製 `reason`，建構出 `ConnectionError` 與 `StreamError` 值。

## 流量控制 {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE`（`65535`）限制了通訊雙方在收到 `WINDOW_UPDATE` 之前可傳送多少 `DATA`。每個 `DATA` 訊框都會同時遞減串流層級與連線層級的視窗；負數視窗即為 `FLOW_CONTROL_ERROR`。線路層負責追蹤與驗證訊框原語；基於 BDP 的視窗自動調校與逐串流排程則屬於連線驅動程式層（例如 `core.net.weft.http2`）。

## 已知限制 {#known-limitations}

- RFC 7540 §5.3 的優先權相依樹未實作（在 RFC 9113 中已棄用，改採可擴充優先權）。
- 自動 BDP 視窗調校與完整的連線多工處理位於此線路層模組之上。
- ALPN 協商（`h2`）由 `core.net.tls` 處理後再傳入 HTTP/2 驅動程式。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.net.http2`（傘狀模組） | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## 延伸閱讀 {#see-also}

- [`core.net.http3` / `core.net.h3`](/zh-tw/docs/stdlib/net/http3/) — 共用霍夫曼表與靜態表模型的 HTTP/3 + QPACK。
- [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) — 協商 `h2` ALPN 識別字的 TLS 1.3 交握。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 整合 HTTP/2 連線的 HTTP 伺服器框架。
- [`core.compress`](/zh-tw/docs/stdlib/compress) — 有效負載壓縮位於 HTTP/2 成幀之上，而非 HPACK 內部。
