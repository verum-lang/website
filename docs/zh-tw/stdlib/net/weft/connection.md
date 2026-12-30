---
sidebar_position: 8
title: "連線 — HTTP/1.1 管線"
description: "每連線 HTTP/1.1 持續連線迴圈，具備分塊輸入解碼、階段期限、負載大小上限、感知排空的連線關閉協商，以及每次讀取時的取消檢查。"
status: partial
status_detail: "core-tests/net/weft/connection 已於直譯器下通過，涵蓋 ConnectionConfig 預設值／複製與 ConnError 變體；端對端 HTTP/1.1 服務與原生 AOT 一致性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/connection"
canonicalSha256: "c5329aaaa3d7f25d"
slug: "/zh-tw/docs/stdlib/net/weft/connection"
---

# `core.net.weft.connection` {#core-net-weft-connection}

每連線 HTTP/1.1 管線。單一產生的任務會驅動一個 `WeftTransport` 串流（純文字 TCP、TLS 包覆的 TCP 或自訂傳輸層），在請求抵達時持續執行 keep-alive 迴圈，並在用戶端關閉、監聽器排空、期限屆滿或取消權杖觸發時結束。

原始碼：`core/net/weft/connection.vr`。

## 快速入門 {#quick-start}

使用標準限制與階段期限建立每連線的 HTTP/1.1 組態：

```verum
mount core.net.weft.connection.{ConnectionConfig};

fn main() {
    let mut cfg = ConnectionConfig.default();
    assert_eq(cfg.max_request_size, 1_048_576);
    assert_eq(cfg.header_deadline_ms, 5_000);
    cfg.header_deadline_ms = 2_500;
    assert_eq(cfg.header_deadline_ms, 2_500);
    print(f"weft connection config ok: header_deadline_ms={cfg.header_deadline_ms}\n");
}
```

## API 摘要 {#api-summary}

| 符號 | 角色 | 關鍵行為 |
|---|---|---|
| `ConnectionConfig` | 每連線限制與期限 | `default()` 設定 1 MiB 最大請求、16 KiB 讀取緩衝區、啟用 keep-alive、5 秒標頭／30 秒主體／60 秒閒置期限；`with_pool` 與 `with_arena_pool` 可選用池化 slab／arena。 |
| `serve_http1<T, S>(...)` | HTTP/1.1 持續連線管線迴圈 | 每次迭代檢查 `CancellationToken` 與監聽器 `draining` 旗標、強制執行階段期限、標記 `x-weft-submitted-at` 並呼叫 `Handler`。 |
| `ConnError` | 具型別的連線失敗 ADT | 區分 `Cancelled`、`ReadTimeout`（`408`）、`TooLarge`（`413`）、畸形線路語法（`Parse`）與傳輸層 I/O 錯誤；實作 `Display`、`Debug`、`PartialEq`、`Eq`。 |

## `ConnectionConfig` {#connectionconfig}

```verum
public type ConnectionConfig is {
    public max_request_size: Int,           // 預設 1 MiB
    public read_buffer_capacity: Int,       // 預設 16 KiB
    public keep_alive: Bool,                // 預設 true
    public header_deadline_ms: Int,         // 預設 5_000（0 表示停用）
    public body_deadline_ms: Int,           // 預設 30_000（0 表示停用）
    public idle_deadline_ms: Int,           // 預設 60_000（0 表示停用）
    pool: Maybe<Shared<BufferPool>>,        // 私有；預設 Maybe.None
    arena_pool: Maybe<Shared<ArenaPool>>,   // 私有；預設 Maybe.None
};

implement ConnectionConfig {
    public fn default() -> ConnectionConfig {
        ConnectionConfig {
            max_request_size: 1 * 1024 * 1024,
            read_buffer_capacity: 16 * 1024,
            keep_alive: true,
            header_deadline_ms: 5_000,
            body_deadline_ms: 30_000,
            idle_deadline_ms: 60_000,
            pool: Maybe.None,
            arena_pool: Maybe.None,
        }
    }

    public fn with_pool(self, pool: Shared<BufferPool>) -> ConnectionConfig;
    public fn with_arena_pool(self, arena_pool: Shared<ArenaPool>) -> ConnectionConfig;
}
```

`ConnectionConfig` 實作了 `Clone`。應用程式層級的覆寫設定透過 `WeftApp.with_connection_config(cfg)` 傳遞（`ListenerConfig.connection` 為私有，且 `ListenerConfig.with_connection_config` 為 `public(in core.net.weft)`）。選擇啟用 `with_pool` 會為每則訊息租借一個 `BufferHandle` 插槽，並將傳入的讀取資料鏡像寫入該記憶體區塊；選擇啟用 `with_arena_pool` 則會為每個請求租借一個 `ArenaLease`，其 arena 會在卸除（drop）時重設。

## `serve_http1` — 管線進入點 {#servehttp1-the-pipeline-entry-point}

```verum
public async fn serve_http1<T: WeftTransport, S: Handler>(
    mut stream: T,
    peer_addr: SocketAddr,
    app: &S,
    token: CancellationToken,
    draining: Shared<AtomicBool>,
    mut config: ConnectionConfig,
) -> Result<(), ConnError>;
```

執行器在整個連線期間擁有該處理器的所有權。HTTP/1.1 迴圈在處理每個請求時借用該處理器。

行為：

1. **權杖檢查**：於每次迴圈迭代頂端執行。若已取消，回傳 `Result.Err(ConnError.Cancelled)`。
2. **排空檢查** — 若監聽器層級的 `draining` 旗標已設定，則會停用下一則訊息的 keep-alive，使回應標記為 `Connection: close`，並在寫入回應後結束迴圈。
3. **讀取請求** — 搭配作用中的階段期限透過 `read_until` 累積位元組（第一個請求使用 `header_deadline_ms`；後續 keep-alive 請求在收到第一個位元組前使用 `idle_deadline_ms`，收到第一個位元組後切換為 `header_deadline_ms`），並送入 `HttpParser` 以取得 `ParseProgress.Done { consumed, body_len, body_start }` 或 `ParseProgress.Error`（標頭剖析錯誤會直接回傳 `ConnError.Parse(e)` 而不會寫入 `400` 回應）。超過 `max_request_size` 會回傳 `413`（`ConnError.TooLarge`）；期限屆滿則回傳 `408`（`ConnError.ReadTimeout`）。
4. **駐留時間戳記** — 記錄 `x-weft-submitted-at`（ms），以便下游的 CoDel 准入層計算佇列等待時間。用戶端自行提供的任何數值都會保留為 `x-weft-submitted-at-client`，以偵測注入企圖。
5. **讀取主體** — 在 `body_deadline_ms` 限制下讀取 content-length 或分塊（chunked）主體，硬性上限為 `max_request_size`。過大的主體會回傳 `413`（`ConnError.TooLarge`），格式錯誤的分塊會回傳 `400`（`ConnError.Parse`），而主體逾時則會回傳 `408`（`ConnError.ReadTimeout`）。
6. **分派**至位於 `try ... recover` panic 防護欄內的 `app.handle(request)`。處理器錯誤會透過 `IntoResponse` 轉譯；處理器發生 panic 則會產生通用的 `500 Internal Server Error` 與 `Connection: close`，且不會回顯 panic 負載。
7. **標記**回應上的 `Connection: keep-alive` 或 `Connection: close`，依據 HTTP 版本、請求的 `Connection` 標頭、伺服器設定、panic 復原及排空狀態而定。
8. **寫入回應** — 將回應幀序列化為 `List<Byte>`，並透過 `stream.write_frame(out).await` 送出。I/O 錯誤會回傳 `Result.Err(ConnError.IoFailed(e))`。
9. **繼續迴圈或回傳** — 內部的 keep-alive 決策會繼續處理下一個請求，或以 `Result.Ok(())` 乾淨地結束。

## `ConnError` — 具型別的連線迴圈錯誤 {#connerror-typed-connection-loop-errors}

```verum
public type ConnError is
    | ClientClosed
    | Cancelled
    | IoFailed(IoError)                    // 具型別錯誤，而非 Text
    | Parse(core.net.http_parser.HttpParseError)
    | TooLarge
    | UnsupportedTransferEncoding(Text)
    | ReadTimeout                          // Slowloris 防護
    | HandlerError(WeftError);
```

`ConnError` 實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`。這些變體永遠不會以線上位元組形式送達用戶端 — 它們是供記錄與指標使用的內部分類。當錯誤浮現時，線上回應要嘛已經寫入，要嘛無法寫入。

## 駐留時間戳記 {#sojourn-time-stamping}

此時間戳記是在連線開始讀取請求時擷取的毫秒級時間戳。`CoDelLayer`（`core.net.weft.backpressure`）會讀取 `x-weft-submitted-at`，並計算 `now - stamp` 作為請求的駐留時間。當滑動 `interval_ms` 視窗（預設 `100` ms）內觀察到的最小駐留時間超過 `target_ms`（預設 `5` ms）時，CoDel 會進入丟棄模式，並以 `WeftError.Overloaded` 拒絕超額請求。

此時間戳記也可用於追蹤：從接受到啟動處理器之間的時間長度，無需對中間各層進行插樁（instrumentation），即可得出佇列深度。

## 分塊傳輸編碼 {#chunked-transfer-encoding}

輸入的分塊解碼透過 `core.net.http_parser` 的 `ChunkedDecoder` 進行。解碼器會接收累積的緩衝區切片，並發出 `ChunkProgress` 變體：

- `ChunkOutput { consumed, data_start, data_len }` 代表每個分塊的負載（連線會將 `data_len` 個位元組附加到主體輸出緩衝區）；
- `ChunkEnd { consumed }` 出現於零長度分塊與尾部（trailer）終止符之後。該計數包含最後的空白行；
- `ChunkNeedMore` 表示需要更多位元組（連線會從串流讀取更多資料並重新送入）；
- `ChunkErr(error)` 表示違反協定 — 連線會寫入 400 回應並回傳 `ConnError.Parse(error)`。

解碼後主體總大小的硬性上限為 `max_request_size`。惡意或有缺陷的用戶端無法透過無限期串流分塊來耗盡記憶體。

伺服器端回應使用固定 Content-Length 分幀；不提供分塊回應串流。

## 持續連線（Keep-Alive）決策 {#keep-alive-decision}

```verum
fn decide_keep_alive(
    version: &Version,
    headers: &Headers,
    server_allows: Bool,
) -> Bool;
```

規則：

- 若伺服器設定停用 keep-alive 或監聽器正在排空，回傳 `false`。
- 對於 HTTP/1.1：維持 keep-alive，**除非**用戶端送出 `Connection: close`。
- 對於 HTTP/1.0：**僅當**用戶端送出 `Connection: keep-alive` 時才維持 keep-alive。
- 對於其他版本：不使用 keep-alive（HTTP/2 / HTTP/3 使用各自的多工機制；不應進入此路徑）。

比對是在借用值上進行 ASCII 快速 `eq_ignore_case` — 每個請求不會配置新的 `Text`。

## 取消傳播 {#cancellation-propagation}

每次標頭與主體的讀取都使用 `read_until`，並帶有連線的 `CancellationToken` 與作用中的階段期限。流程如下：

1. `accept_loop` 將監聽器層級的權杖複製到產生的任務中。
2. `serve_http1` 在每次迴圈迭代的頂端檢查 `token.is_cancelled()`。
3. 在 `read_until` 內部，每次輪詢都會在呼叫 `poll_transport_read` 之前檢查 `token.throw_if_cancelled()` 與階段期限。
4. 當透過 `provide CancellationToken = ...` 傳播時，處理器的 `await` 點也能觀察到同一個權杖。

當請求關閉時，每個閒置或正在讀取的連線都會在下次輪詢時，或在 `idle_deadline_ms` / `header_deadline_ms` 內觀察到取消訊號；而正在執行的 `write_frame` 除非傳輸失敗或半關閉，否則會完成其回應的傳送。

## 已知限制 {#known-limitations}

- 伺服器端回應使用固定的 `Content-Length` 分幀；`serve_http1` 中未實作分塊回應串流。
- 不支援 HTTP/1.1 請求管線化（同一條 TCP 串流上同時有多個飛行中請求）。
- HTTP 協定升級（例如 WebSocket）由 `WsServer` 另外處理，而非從 `serve_http1` 原地升級。

## 相關文件 {#related-documentation}

- [監聽器](./listener)
- [傳輸層](./transport)
- [TLS](../tls/)
