---
title: HTTP/3 伺服器
description: 繫結 UDP 端點並透過回呼或非同步 HTTP/3 處理常式提供請求服務。
locale: "zh-tw"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/zh-tw/docs/cookbook/h3-server"
---

# HTTP/3 伺服器 {#http-3-server}

## 繫結 UDP 端點 {#bind-a-udp-endpoint}

請將憑證鏈與擁有所有權的簽章器（signer）提供給 `ServerOptions.from_cert`。繫結操作會開啟 Socket。下列函式會向作業系統請求一個可用的本機連接埠，並在返回前將其釋放。

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 提供請求服務 {#serve-a-request}

將回呼函式傳入 `run` 以處理完整請求。每個回應都會透過其對應的請求串流傳回。此回呼函式會將請求主體直接轉移為狀態碼 `200` 的回應。

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

完成繫結後，請在可變的伺服器實例上呼叫 `server.run(echo).await`。兩個分別包含 `left` 與 `right` 的並行 POST 請求，將會在各自的串流上收到相同的位元組內容。

若需執行非同步作業，請實作 `H3Handler.serve(&self, request: H3Request)`，並將擁有所有權的 `Heap<dyn H3Handler>` 傳入 `run_with`。伺服器會在各個請求任務之間共用該處理常式。每個任務皆擁有各自的請求，而 nursery 會在將回應排入傳輸佇列之前等待所有任務完成（join）。

## 路由器模式 {#router-pattern}

對於較複雜的路由需求，可建構於 `core.net.weft.router` 之上：

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="沒有中介軟體層，也沒有 CORS 或速率限制模組"}

`Router` 本身真實存在且功能豐富——提供 `new` / `get` / `post` / `put` / `patch` / `delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request` / `handle`。但它目前並不具備 `middleware`，且 `core/net/weft` 中也沒有 `weft.cors` 或 `weft.rate_limit` 模組可供使用。`permissive()` 與 `token_bucket(...)` 在任何地方皆不存在。

`router.handler()` 亦不存在——`dispatch` 即為進入點，而目前是透過 `nest` 搭配 `fallback` 來表達組合結構。請在您自己的處理常式或巢狀的（`nest`）子路由器中包裝跨切面關注點（cross-cutting concerns）。

`H3Response` 僅提供 `ok` / `status` / `with_header` / `to_field_list`；目前沒有 `.text(...)` 主體建置器，因此處理常式需自行組裝回應主體。

:::

## 串流回應 {#streaming-responses}

:::warning{title="以下每個建置器皆屬於四個不存在的方法之一"}

經再次檢查，結論與上方「最小可行伺服器」警告相同：
`H3Response` 僅具備 `ok(body)`、`status(code)`、`with_header(name, value)` 與 `to_field_list()`。從此處到頁面結尾的範例所鏈式呼叫的 `.streaming(…)`、`.html(…)`、`.bytes(…)`、`.text(…)` 與 `.header(…)`——皆未宣告於 `H3Response` 上。

`.header` 是其中最容易混淆的例子：它確實真實存在，但只存在於 `core/net/http.vr` 的 `Request` 與 `Response` 上，並不存在於此型別。某個名稱在別處存在不代表在此處也存在，因此我們在頁面下方重複此警告，而非假設上方說明已涵蓋到此處。

以下各節所描述的介面尚未實作於程式庫中；請將其視為設計意圖，而非可直接執行的操作指令。

:::

針對分塊主體（chunked bodies）——例如伺服器推播事件（server-sent events）或大型檔案下載——請使用非同步寫入器形式：

```verum
// 設計意圖，並非可執行指令——`.header` 與 `.streaming` 並未宣告於
// `H3Response` 上；請參閱上方警告。目前可編譯的寫法僅為
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`。
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // 尚未隨附。`H3Response` 僅有四個方法——`ok`、`status`、
        // `with_header`、`to_field_list`——並沒有 `.streaming(…)`。
        // 回應主體是在一開始就傳給 `ok` 的 `List<Byte>`，因此並沒有可交給
        // 閉包的寫入器。以下區塊僅展示串流介面「未來會呈現的」形狀，無法編譯。
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## 伺服器推送（RFC 9114 §4.6） {#server-push-rfc-9114-4-6}

`push_emitter` 會管理用戶端的 `MAX_PUSH_ID` 預算並追蹤尚未完成的承諾（promises）：

```verum
// 設計意圖，並非可執行指令——下方的 `req.try_push` / `req.emit_pushed`
// 配對並不存在，`H3Response` 上也沒有 `.header` / `.text` /
// `.html` / `.bytes`。真實的推送介面名稱寫在下方註解中。
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // 承諾一項用戶端接下來很可能會擷取的相關資源。
        // `req.try_push` / `req.emit_pushed` 並不存在。伺服器推送是透過
        // `core.net.h3.push.PushEmitter` 運作——包含 `reserve`、
        // `grant`、`is_cancelled`、`mark_cancelled`、
        // `mark_client_goneaway`——且 `reserve(encoded_headers)`
        // 會傳回 `Result<PushReservation, PushError>`。標頭必須以「已編碼」形式傳入，
        // 因此您必須先建構欄位列表。
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // 直接提供服務。
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

若用戶端傳送了 `MAX_PUSH_ID = 0`（停用推送），`try_push` 會傳回 `None`，伺服器便會直接繼續處理而不進行推送。

## 停止接聽器 {#stop-the-listener}

可由一個任務擁有伺服器並等待 `run` 或 `run_with`。取消外層的 nursery 將會丟棄該任務及其接聽器，進而釋放 UDP 連接埠以供下次繫結。處於閒置且擁有所有權的伺服器，可透過 `server.close().await` 明確關閉。

## 可觀測性 {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

完整的 Prometheus 匯出可透過 `core.net.h3.stats_prometheus.expose` 取得——它彙總了 QUIC 傳輸統計、H3 請求計數器與 QPACK 表格命中率／未命中率。

## 延伸閱讀 {#see-also}

- [HTTP/3 訊框](/zh-tw/docs/stdlib/net/http3/frames) — 伺服器所發出的訊框內容。
- [伺服器推送](/zh-tw/docs/stdlib/net/http3/server-push) — `push_id` 的生命週期。
- [QUIC 伺服器](/zh-tw/docs/cookbook/quic-server) — 底層的傳輸層。
- [`core.net.weft`](/zh-tw/docs/stdlib/net/weft/overview) — 中介軟體堆疊。
