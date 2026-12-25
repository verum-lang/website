---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "純 Verum 實作的 HTTP/3（RFC 9114）+ QPACK（RFC 9204）+ 可擴充優先順序（RFC 9218）— 建構於 core.net.quic 傳輸層之上的用戶端與伺服器外觀介面。"
locale: "zh-tw"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/zh-tw/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

HTTP/3、QPACK 標頭壓縮與可擴充優先順序機制的純 Verum 實作：

| 規格 | 標題 | 範圍 |
|------|------|------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | 訊框層、SETTINGS、串流、請求、回應 |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK：HTTP/3 欄位壓縮 | 靜態 + 動態表、編碼器與解碼器狀態 |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | HTTP 可擴充優先順序機制 | `priority` 標頭 / `PRIORITY_UPDATE` 訊框 |
| [RFC 7541 App B](https://datatracker.ietf.org/doc/html/rfc7541) | 霍夫曼表 | 由 QPACK 字串編碼重複使用 |

`core.net.h3` 在 [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) 之上提供 RFC 9114 訊框編解碼器、RFC 9204 QPACK 編解碼器、RFC 9218 優先順序與協定狀態機。同時，`core.net.http3` 直接在 `core.net.quic.{QuicConnection, QuicListener, QuicStream}` 之上匯出即時純 Verum `Http3Client` 與 `Http3Server` 執行時期，並重複使用 `core.net.h3.qpack` 進行標頭壓縮。QUIC 層提供串流；HTTP/3 訊框於其中流動，且 QPACK 依照 RFC 規定在每個方向上使用一對保留的單向串流。

## 模組對照表 {#module-map}

| 職責 | 模組 | 主要型別 |
|------|------|----------|
| 訊框層（DATA / HEADERS / SETTINGS / CANCEL_PUSH / …） | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| 設定 | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| 請求 / 回應 | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| 用戶端外觀 | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| 伺服器外觀 | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| 連線驅動器 | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| 優先順序（RFC 9218） | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| QPACK 編碼器 | `core.net.h3.qpack.encoder` | `encode_field_section` |
| QPACK 解碼器 | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| QPACK 靜態表（99 筆條目） | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| QPACK 動態表 | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, 容量 + 驅逐 |
| 霍夫曼編碼（RFC 7541 App B） | `core.net.h3.qpack.huffman` | `encode`, `decode`, 標準表 |
| 錯誤 | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| 即時 QUIC 執行時期用戶端 | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| 即時 QUIC 執行時期伺服器 | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| 執行時期 HTTP/3 訊框與 QPACK | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## 請求與回應資料 {#request-and-response-data}

`H3Request.get(authority, path)` 與 `H3Request.post(authority, path, body)` 用於建構請求；呼叫 `with_header(name, value)` 可附加欄位。回傳的 `H3Response` 會公開其狀態碼、有序標頭、主體位元組與尾隨標頭（trailers）。每個 `QpackHeaderField` 皆有公開的 `name` 與 `value` 欄位，且重複的名稱會保留其插入順序。

`H3Request.body_bytes()` 借用有效負載。使用 `into_parts()` 消耗請求會依序產生其方法、協定方案、授權部分、請求目標、一般欄位與主體。Weft 會在第一個 `?` 處拆分目標；`/cogs` 與 `/cogs?` 會分別產生缺省查詢與空查詢。HTTP/3 授權部分會提供 `host` 值，其他重複的標頭欄位則保持其順序。擴充方法 `TRACE` 會對應至 `Method.Trace`，而不支援的方法則回傳 `WeftError.MethodNotAllowed`。

若要在回應中提供重複欄位，請將每個值附加至 `Headers` 並將其傳入 `Response.with_headers(headers)`。Weft 轉換會保留狀態碼、有序欄位與主體。在 macOS 上，原生編譯器會拒絕跨越控制流程讀取封裝陣列的轉換；直譯器則可執行相同的轉換。

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)` 會將包含首位 `:status` 的 HEADERS 訊框、非空主體的 DATA 訊框，以及非空尾隨標頭的第二個 HEADERS 訊框排入佇列。排入佇列的寫入操作帶有 FIN 標記。若要擷取已編碼的串流位元組，請呼叫 `drain_outbound()`。

對每個出站 `StreamWrite` 呼叫 `into_parts()` 可取得其串流 ID、位元組與 FIN 旗標。對端可以一次一個位元組地接收訊框。`take_request()` 與 `take_response(stream_id)` 會在收到 FIN 後交付完整訊息一次。資訊性回應（informational responses）會保持串流開啟以等待最終回應。回應的尾隨欄位會與初始標頭分開保存。在初始標頭之前出現 DATA 或在部分訊框內出現 FIN 皆屬於錯誤。這些傳送與接收路徑可在直譯器中執行；在 macOS 上，原生編譯會在霍夫曼解碼器的固定大小工作陣列處停止。

## 連線設定與傳輸 {#connection-settings-and-transport}

`H3Settings.defaults()` 會將欄位區段大小上限留為未指定。請使用 `with_field_section_limit(maximum)` 來宣告有限的上限（包含零）。將產生的設定傳入 `ClientOptions.with_settings` 或 `ServerOptions.with_settings`，連線便會在第一個控制串流訊框中寫入這些設定。請參閱 [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames)。

HTTP/3 連線驅動器接受 QUIC 串流位元組並將出站寫入排入佇列。高階用戶端會解析對端並建構 HTTP/3 狀態。由於其傳輸層讀取回傳空批次且寫入會丟棄批次，透過此外觀進行的請求並不會收到網路回應。`H3Server.bind` 會開啟一個 UDP 端點，並在位址無效或連接埠已被佔用時回傳綁定錯誤。傳入連接埠零可要求系統指派可用連接埠，透過 `local_addr()` 讀取已綁定位址，並以 `close().await` 釋放。每個完成的請求會觸發一次處理常式呼叫。伺服器從已驗證的 QUIC 串流讀取主體，並在同一個串流上傳送回應標頭與主體。當擁有監聽器的工作被取消時，監聽器即會釋放其 Socket。

兩個用戶端建構子皆要求帶有主機的 HTTPS URL。當授權部分省略連接埠時使用連接埠 443，並在 HTTP 授權部分保留明確指定的連接埠。加上方括號的 IPv6 字面值會於本地剖析。使用者資訊與請求路徑會從授權部分排除。恢復連線（resumed）的建構子會在解析對端之前拒絕大於票券（ticket）許可額度的早期資料（early data）。

高階用戶端公開了 `get(path)`、`post(path, content_type, body)` 與 `send(&request)`。伺服器則透過 `run(handler)` 接受閉包，或透過 `run_with(handler)` 接受 `H3Handler.serve(&self, req)` 的實作。

## QPACK {#qpack}

[QPACK](./qpack.md) 使用包含 99 筆條目的靜態表、字面值字串與可選的動態表來編碼 HTTP 標頭欄位。編碼器會在獨立的串流上傳送表格變更，因此某個欄位區段可能會在它所需的條目到達之前先行抵達。

### 單一會話、雙向傳輸 {#one-session-both-directions}

當您同時管理兩個控制串流時，請使用 `core.net.h3.qpack.QpackSession`。`new` 的第一個引數限制編碼器表格大小，第二個引數限制解碼器表格大小。當兩個容量皆設為零時，`encode_field_section` 與 `decode_field_section` 無須任何控制串流通訊即可運作。

若要使用動態參考，請設定編碼器容量並傳入串流 ID 與受阻串流上限呼叫 `encode_stream` 與 `decode_stream`。請依序交換編碼器更新與解碼器回饋。當解碼回傳 `QpackProgress.Blocked` 時，請保留原始區塊並在處理完編碼器更新後重試。重試與取消的排程由呼叫端負責。

### 已知答案測試涵蓋範圍 {#known-answer-test-coverage}

| 測試 | 檔案 |
|------|------|
| 靜態表 — 99 筆條目 + 超出範圍拒絕 | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| 霍夫曼往返測試（RFC 7541 §C.4 + 256 位元組壓力測試） | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| 編碼器/解碼器往返測試（4 種表示變體） | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## 優先順序 {#priorities}

`core.net.h3.priority` 剖析 `priority` 標頭（RFC 9218 §4）與 `PRIORITY_UPDATE` 訊框（§6）。優先順序帶有兩個參數：

- `u` — **急迫度（urgency）**，整數 0–7（0 為最高），預設值為 3。
- `i` — **漸進式（incremental）**，布林值，預設值為 `false`。當為 `true` 時，伺服器可交錯傳送相同急迫度之多個並行請求的 DATA 區塊。

```verum
// 型別為 `H3Priority`，且 `urgency` / `incremental` 為欄位，
// 而非存取方法。並不存在 `Urgency` 型別 — 依 RFC 9218 §4.1，
// urgency 為 0..7 範圍內的 `UInt8`（0 = 最高，預設為 3）。
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` 為獨立函式，且接收原始標頭「值」的位元組切片，
// 而非 Text — 並不存在 `H3Priority.parse`。
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

優先順序僅作為提示（hints）——伺服器端排程器會使用它們來排序出站 DATA 訊框，但依 §5 規定並無強制遵守的義務。

## 精化合約 {#refinement-contracts}

H3 不變量（H3 的大部分工作為位元組層級的搬移，但 QPACK 動態表帶有一項不變量）：

| 不變量 | 模組 |
|--------|------|
| 動態表大小 ≤ 協商容量 | `qpack.dynamic_table` |
| HEADERS 訊框霍夫曼樹結構良構（RFC 7541 附錄 B） | `qpack.huffman` |
| 控制串流 id < 4（保留） | `connection` |

## 深入主題頁面 {#deep-dive-pages}

- [訊框（RFC 9114 §7）](/zh-tw/docs/stdlib/net/http3/frames) — 全部 7 種訊框型別的位元組精確配置、控制與請求串流合法性、SETTINGS 識別碼。
- [QPACK（RFC 9204）](/zh-tw/docs/stdlib/net/http3/qpack) — 靜態 + 動態表、前綴整數編解碼器、霍夫曼、編碼器 / 解碼器串流指令、欄位區段。
- [優先順序（RFC 9218）](/zh-tw/docs/stdlib/net/http3/priority) — H3Priority、PRIORITY_UPDATE 訊框、結構化標頭剖析。
- [伺服器推送（§4.6 + §7.2.5）](/zh-tw/docs/stdlib/net/http3/server-push) — PushEmitter、push_id 生命週期、MAX_PUSH_ID / CANCEL_PUSH。

## 狀態 {#status}

`core.net.h3` 與 `core.net.http3` 提供純 Verum HTTP/3 訊框編解碼器、靜態與動態表 QPACK 原語、RFC 9218 優先順序剖析、伺服器推送發射器，以及用戶端／伺服器外觀介面。`net/h3` 與 `net/http3` 的一致性涵蓋目前屬於部分完成（partial），包含訊框、QPACK、優先順序與推送測試套件的直譯器涵蓋，以及針對性的原生 AOT 檢查（訊框型別、varints、DATA、GOAWAY、SETTINGS 與控制串流前綴）。動態表 QPACK 會話需要呼叫端針對受阻串流進行明確排程，且在 macOS 上的原生編譯會遇到上述提及的封裝陣列與霍夫曼工作陣列降階（lowering）限制。請查閱 `core-tests/INVENTORY.md` 以取得各子模組的一致性列資訊。

## 另請參閱 {#see-also}

- [`core.net.quic`](/zh-tw/docs/stdlib/net/quic/) — HTTP/3 所建構於其上的傳輸層。
- [`core.net.tls13`](/zh-tw/docs/stdlib/net/tls/) — 由 QUIC 取用的 TLS 1.3 交握。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 位於伺服器端 H3 之上層的中介軟體（斷路器、重試、速率限制器）。
