---
sidebar_position: 1
title: "core.net.h3 與 core.net.http3 — HTTP/3 + QPACK"
description: "純 Verum 實作的 HTTP/3（RFC 9114）、QPACK（RFC 9204）、可擴充優先順序（RFC 9218）、伺服器推播、串流傳輸以及基於 QUIC 的 WebTransport。"
status: partial
status_detail: "所有 HTTP/3 與 QPACK 測試套件皆已通過直譯器一致性測試：core.net.h3.error 與 core.net.http3.qpack 為穩定狀態，傘狀 net/h3 與 net/http3 測試套件以及 h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} 與 http3/{client, error, frame, server} 具備部分涵蓋；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/zh-tw/docs/stdlib/net/http3"
---

# `core.net.h3` 與 `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Verum 的純 Verum HTTP/3 堆疊（位於 `core/rings.toml` 的 **Ring 5 — domain**）在 [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) 之上實作了 HTTP/3、QPACK 標頭壓縮、可擴充優先順序、伺服器推播、串流回應寫入器與 WebTransport。

## 選擇 HTTP/3 層級 {#choosing-an-http3-layer}

| 需求 | 命名空間 | 主要型別與進入點 |
| --- | --- | --- |
| 透過 QUIC/UDP Socket 的即時 HTTP/3 用戶端或伺服器 | `core.net.http3` | `Http3Client`、`Http3Server`、`Http3Request`、`Http3Response`、`ALPN` |
| Sans-I/O RFC 9114 狀態機、自訂傳輸層或確定性測試 | `core.net.h3` | `H3Connection`、`H3Frame`、`H3Settings`、`H3Request`、`H3Response`、`H3Server` |
| 無狀態或動態 QPACK 標頭壓縮（RFC 9204） | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`、`encode_field_section`、`decode_field_section`、`QpackEncoder`、`QpackDecoder` |
| 可擴充 HTTP 優先順序（RFC 9218）與 Weft 排程 | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`、`PriorityUpdate`、`parse_header`、`PrioritySlot` |
| 伺服器推播、具背壓的串流主體或 WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`、`H3StreamingResponse`、`WtSession`、`WebTransportHandler` |

## 快速入門 {#quick-start}

無需開啟 UDP Socket，即可建構帶有重複標頭、預告標頭與明確 `H3Settings` 欄位區段上限的 `H3Response`：

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## 規格對齊 {#specification-alignment}

| 規格 | 標題 | 範圍 |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | 訊框編解碼器、`SETTINGS`、單向控制／推播串流、請求、回應、伺服器推播 |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK：HTTP/3 的欄位壓縮 | 99 項靜態表、動態表、帶前綴整數、編碼器／解碼器串流、欄位區段 |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | HTTP 可擴充優先順序機制 | `priority` 標頭、`PRIORITY_UPDATE` 訊框、`H3Priority` 排序 |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | 霍夫曼表 | 由 HPACK 與 QPACK 共用的標準霍夫曼編解碼器 |

## `core.net.h3` 與 `core.net.http3` {#core-net-h3-vs-core-net-http3}

HTTP/3 堆疊拆分為兩個共用單一線路常數與錯誤代碼事實來源、協同運作的命名空間：

- **`core.net.h3`** 是 **sans-I/O 協定引擎**：RFC 9114 線路訊框（`H3Frame`）、`H3Settings`、`H3Connection` 狀態機、`H3Request`/`H3Response`、完整 QPACK 編解碼器（`static_table`、`dynamic_table`、`integer`、`huffman`、`instructions`、`encoder`、`decoder`、`session`）、RFC 9218 優先順序（`H3Priority`）、伺服器推播（`PushEmitter`）、具背壓的串流傳輸（`H3DataSink`/`H3StreamingResponse`）、WebTransport 工作階段原語（`WtSession`），以及具型別協定外觀介面（`H3Client`/`H3Server`）。
- **`core.net.http3`** 是直接建構於 `core.net.h3` 與 `core.net.quic.{QuicConnection, QuicListener, QuicStream}` 之上的**即時 QUIC 執行時期層**：其傘狀模組重新匯出 `Http3Client`、`Http3Server`、`ALPN = "h3"`、`Http3Error`、`Http3ErrorCode`、`H3FrameType`、`Http3Frame`，以及接受 HTTP/2 `HeaderField` 值的 `QpackEncoder`/`QpackDecoder` 配接器（而 `Http3Response` 位於 `core.net.http3.client`，`Http3Request`/`Http3RequestHandle` 則位於 `core.net.http3.server`）。其錯誤代碼型別透過 `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` 直接統一，且 `core.net.http3.frame` 直接從 `core.net.h3.frame` 取得 RFC 9114 訊框型別（`FT_*`）與 `SETTINGS`（`SETTING_*`）常數。

當開啟真實的 QUIC 網路連線時，請使用 `core.net.http3.{Http3Client, Http3Server}`。當需要驅動自訂傳輸層、進行確定性測試，或將 HTTP/3 與 QPACK 編解碼器內嵌至代理伺服器與諸如 `core.net.weft.h3`（`WeftH3Config`、`WeftH3Server<H>`、`WeftH3RequestHandler<H>`）及 `core.net.weft.http3`（`WeftQuicConfig`、`Http3WeftServer<H>`）等框架時，請直接使用 `core.net.h3.*`。

## 模組對照表 {#module-map}

| 關注點 | 模組 | 關鍵型別與函式 |
| --- | --- | --- |
| 訊框編解碼器 | `core.net.h3.frame` | `H3Frame`、`H3FrameError`、`UniStreamType`、`encode_frame`、`decode_frame` |
| 設定 | `core.net.h3.settings` | `H3Settings`、`defaults`、`with_field_section_limit`、`from_entries`、`to_entries` |
| 請求 / 回應 | `core.net.h3.request` | `H3Request`、`H3Response`、`H3Method`、`parse_request_from_fields`、`parse_response_from_fields` |
| 連線狀態機 | `core.net.h3.connection` | `H3Connection`、`H3Role`、`H3Phase`、`StreamWrite`、`new_client`、`new_server`、`on_bidi_stream`、`on_uni_stream` |
| 優先順序（RFC 9218） | `core.net.h3.priority` | `H3Priority`、`PriorityUpdate`、`PriorityUpdateTarget`、`PriorityParseError`、`parse_header`、`encode_header` |
| 伺服器推播（RFC 9114 §4.6） | `core.net.h3.push` | `PushEmitter`、`PushReservation`、`PushError`、`PUSH_STREAM_TYPE` |
| 串流主體 | `core.net.h3.streaming` | `H3DataSink`、`H3DataDrain`、`H3StreamWriter`、`H3StreamingResponse`、`BytesWriter`、`CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`、`WtConnectRequest`、`WtSession`、`WtBidirectional`、`WtUnidirectional`、`WebTransportHandler` |
| QPACK 編碼器 / 解碼器 | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`、`decode_field_section`、`QpackHeaderField` |
| QPACK 工作階段 | `core.net.h3.qpack.session` | `QpackSession`、`QpackProgress` |
| QPACK 對照表 | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE`（`99`）、`get`、`find`、`DynamicTable`、`DynEntry` |
| QPACK 線路原語 | `core.net.h3.qpack.{instructions, integer, huffman}` | 編碼器／解碼器串流指令、RFC 9204 §4.1.1 帶前綴整數、RFC 7541 §B 霍夫曼 |
| 協定外觀介面 | `core.net.h3.{client, server}` | `H3Client`、`ClientOptions`、`H3Server`、`ServerOptions`、`H3Handler` |
| 錯誤 | `core.net.h3.error` | `H3Error`、`H3ErrorCode`（`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`、QPACK 代碼 `0x0200`–`0x0202`） |
| 即時 QUIC 執行期用戶端 | `core.net.http3.client` | `Http3Client`、`Http3Response` |
| 即時 QUIC 執行期伺服器 | `core.net.http3.server` | `Http3Server`、`Http3Request`、`Http3RequestHandle` |
| 執行期配接器 | `core.net.http3.{frame, qpack, error}` | `Http3Frame`、`H3FrameType`、`H3_SETTINGS_*`（源自 `core.net.h3.frame`）、`QpackEncoder`、`QpackDecoder`、`Http3Error`、`Http3ErrorCode`（`core.net.h3.error.H3ErrorCode` 的重新匯出） |

## 請求與回應資料 {#request-and-response-data}

`H3Request.get(authority, path)` 與 `H3Request.post(authority, path, body)` 用於建構請求，`.with_header(name, value)` 依插入順序附加欄位。每個 `QpackHeaderField` 皆公開 `name` 與 `value` 欄位。`H3Request.body_bytes()` 借用酬載，而 `into_parts()` 則消耗請求並回傳 `(method, scheme, authority, target, headers, body)`。

`H3Connection.send_response(stream_id, &response)` 會依序將以 `:status` 開頭的 `HEADERS` 訊框、用於非空酬載的 `DATA` 訊框，以及用於非空預告標頭且設定 `FIN` 的尾隨 `HEADERS` 訊框排入佇列。呼叫 `drain_outbound()` 與 `StreamWrite.into_parts()` 可擷取 `(stream_id, bytes, fin)`。對端可能會分批遞送位元組；`take_request()` 與 `take_response(stream_id)` 在收到 `FIN` 後會將已完成的訊息回傳一次。資訊性 `1xx` 回應會維持串流開啟以待最終回應，而在初始 `HEADERS` 之前出現 `DATA` 或在訊框中途遇到 `FIN` 則會回傳協定錯誤。

當橋接至 Weft（`core.net.weft.h3_conversion`）時，目標路徑會在第一個 `?` 處分割（區分無查詢字串 `/cogs` 與空查詢字串 `/cogs?`）、authority 對應至 `host`、重複標頭保留順序、`TRACE` 對應至 `Method.Trace`，而未識別的方法則回傳 `WeftError.MethodNotAllowed`。

:::note{title="macOS 原生編譯器說明"}
HTTP/3 回應轉換與 QPACK 霍夫曼解碼路徑目前於直譯器下運作正常；原生 macOS AOT 編譯目前會拒絕霍夫曼解碼器的固定大小工作陣列，以及在 Weft 轉換中跨越控制流的封裝陣列讀取。
:::

## 統一的錯誤代碼與線路常數 {#unified-error-codes-and-wire-constants}

`core.net.http3` 直接重用 `core.net.h3` 中的協定定義，而非重複維護線路對照表：

- **`core.net.http3.error`**：透過 `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` 統一錯誤代碼，因此 `Http3ErrorCode` 與 `H3ErrorCode` 是完全相同的型別，攜帶所有 RFC 9114 §8.1（`0x0100`–`0x0110`）與 RFC 9204 §6（`0x0200`–`0x0202`）常數，並實作 `Display`、`Debug`、`PartialEq` 與 `Eq`。
- **`core.net.http3.frame`**：從 `core.net.h3.frame` 掛載用於 `H3FrameType.to_u64` 的 RFC 9114 訊框型別常數（`FT_DATA`、`FT_HEADERS`、`FT_CANCEL_PUSH`、`FT_SETTINGS`、`FT_PUSH_PROMISE`、`FT_GOAWAY`、`FT_MAX_PUSH_ID`），並將 `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`、`H3_SETTINGS_MAX_FIELD_SECTION_SIZE` 與 `H3_SETTINGS_QPACK_BLOCKED_STREAMS` 直接別名至 `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}`。

## 連線設定與傳輸外觀介面 {#connection-settings-and-transport-facades}

- `H3Settings.defaults()` 省略 `MAX_FIELD_SECTION_SIZE`（`0x06`）；請呼叫 `with_field_section_limit(max)` 以宣告明確上限（包括 `0`）。將設定傳遞給 `ClientOptions.with_settings` 或 `ServerOptions.with_settings`。
- 在 `core.net.h3` 中，`H3Server.bind` 會開啟真實的 UDP 端點（`port 0` 會指派臨時連接埠，可透過 `local_addr()` 檢視並透過 `close().await` 釋放），並將每個完成的請求派送給閉包（`run`）或 `H3Handler.serve`（`run_with`）。針對 Weft 應用程式，`core.net.weft.h3` 以 `WeftH3Config`（`server`、`with_max_concurrent_requests`、`with_alpn`、`with_idle_timeout`）、`WeftH3Server<H>`（`bind`、`shutdown_token`、`shutdown`、`serve`）與 `WeftH3RequestHandler<H>`（實作 `H3Handler`）包裝 `H3Server`。相較之下，`core.net.h3.client.H3Client` 目前連接的是存根（stub）傳輸讀寫配對——若要進行透過 UDP 的即時 QUIC 用戶端 I/O，請使用 **`core.net.http3.Http3Client`**。
- `H3Client.connect` 與 `H3Client.connect_resumed`（`core.net.h3.client`）皆會驗證包含主機名稱的 HTTPS URL（預設連接埠 `443`、處理方括號 IPv6 字面值，並從 `:authority` 剝除 userinfo 與路徑），且 `connect_resumed` 會在解析對端前拒絕超過工作階段票券額度的重開早期資料（early data）。`Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` 則直接連線至已解析的 `SocketAddr`。

## QPACK（`core.net.h3.qpack` 與 `core.net.http3.qpack`） {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/zh-tw/docs/stdlib/net/http3/qpack) 使用 99 項靜態表、字面值／霍夫曼字串，以及透過專屬單向編碼器與解碼器串流同步的選用動態表來壓縮標頭。

- 若需無狀態的純靜態表分幀，請使用 `encode_field_section` / `decode_field_section`（或 `QpackSession.new(0, 0)`）。
- 若需動態表壓縮，請建構 `QpackSession.new(encoder_cap, decoder_cap)`（或 `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`），並依序交換編碼器更新與解碼器確認。當解碼回傳 `QpackProgress.Blocked` 時，請保留標頭區塊並在套用更多編碼器串流位元組後重試。

## 優先順序（`core.net.h3.priority`） {#priorities-core-net-h3-priority}

`H3Priority` 對 RFC 9218 的急迫度（`0..=7`，`0` 為最高，預設 `3`）與漸進式傳遞（`Bool`，預設 `false`）建立模型。其欄位為私有；請透過 `urgency(&self) -> UInt8`、`is_incremental(&self) -> Bool` 讀取，並使用 `beats(&self, other: &H3Priority) -> Bool` 比較優先順序：

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` 屬於建議性質；排程器與 Weft 的 `core.net.weft.h3_priority.PrioritySlot` 會明確取用它。

## 協定不變量 {#protocol-invariants}

| 不變量 | 模組 |
| --- | --- |
| 動態表位元組佔用量絕不超過協商容量；受參考的項目不會被逐出 | `core.net.h3.qpack.dynamic_table` |
| 標準 RFC 7541 附錄 B 霍夫曼解碼器拒絕 EOS 符號與無效填補 | `core.net.h3.qpack.huffman` |
| 控制、推播與 QPACK 單向串流型別在訊框派送前皆經過驗證 | `core.net.h3.{frame, connection}` |

## 深入解析頁面 {#deep-dive-pages}

- [訊框（RFC 9114 §7）](/zh-tw/docs/stdlib/net/http3/frames) — 所有訊框變體、串流型別前綴、合法性規則、`SETTINGS` ID、`GOAWAY`。
- [QPACK（RFC 9204）](/zh-tw/docs/stdlib/net/http3/qpack) — 帶前綴整數、靜態／動態表、編碼器／解碼器串流指令、霍夫曼編解碼器、工作階段 API。
- [優先順序（RFC 9218）](/zh-tw/docs/stdlib/net/http3/priority) — `H3Priority`、`PriorityUpdate`、結構化標頭剖析與 Weft `PrioritySlot`。
- [伺服器推播（RFC 9114 §4.6）](/zh-tw/docs/stdlib/net/http3/server-push) — `PushEmitter`、`PushReservation`、`MAX_PUSH_ID` 與 `CANCEL_PUSH`。

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.net.h3`（傘狀模組） | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3`（傘狀模組） | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` 與 `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## 另請參閱 {#see-also}

- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — 承載 HTTP/3 串流的 QUIC v1 傳輸層。
- [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) — 協商 ALPN `"h3"` 的 TLS 1.3 交握。
- [`core.net.http2`](/zh-tw/docs/stdlib/http2) — 共用霍夫曼編碼簿的 HTTP/2 + HPACK。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 整合 HTTP/3 處理器與優先順序的 HTTP 伺服器框架。
