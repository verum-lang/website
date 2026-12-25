---
title: HTTP 伺服器
description: 精簡的型別化 HTTP 伺服器——路由、上下文依賴注入、優雅關機、中介軟體與 TLS。
locale: "zh-tw"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/zh-tw/docs/cookbook/http-server"
---

# HTTP 伺服器 {#http-server}

一個精簡但實用的 HTTP 伺服器：型別化路由、透過上下文注入的依賴項、優雅關機、JSON 回應，以及整合中介軟體與 TLS 的掛鉤點。建構於 [`stdlib/net`](/zh-tw/docs/stdlib/net) 之上。

:::caution{title="後端涵蓋範圍"}

共用的原子排空旗標（atomic drain flag）已經過直譯器與原生接收端檢查的測試涵蓋。然而，這並不代表已驗證整個伺服器的生命週期。請求處理、逾時、取消與資源清理仍需透過所選定的後端進行檢查；原生保護機制（native guard）的清理目前仍未完成。請參閱 [Listener](/zh-tw/docs/stdlib/net/weft/listener) 與[非同步後端涵蓋範圍](/zh-tw/docs/stdlib/async)。

:::


## 最小可運作範例 {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // 500 狀態碼建構函式為 `internal_server_error`；主體建置器
    // 為 `.body(..)`，而非 `.with_body(..)`。
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

`nursery` 會包覆 accept 迴圈，確保每個產生的（spawned）處理常式都執行完畢後，`serve` 才會返回。請參閱 [cookbook/nursery](/zh-tw/docs/cookbook/nursery)。

## 路由 {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // 靜態路由。回應建置器是位於 `core/net/weft/response_ext.vr` 中的
        // 獨立函式，而非 `Response` 上的方法。
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // 動態路由
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

若需要處理比基本路由更複雜的情境，請使用支援路徑參數、中介軟體與正規表示式路由的路由程式庫（例如 `http_router` cog）。

## 使用標籤字面值的 JSON 回應 {#json-responses-with-tagged-literals}

`find_user` 是您自行撰寫的輔助函式——`Database` 上下文刻意保持精簡（僅包含 `query`、`execute`、`begin`、`commit`、`rollback`、`is_connected`），領域查詢則建構於其上：

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""` 會透過防注入（injection-safe）的拼接方式插入 `${…}` —— JSON 驗證器能區分何處是值的位置、何處是鍵的位置。請參閱 [language/tagged-literals](/zh-tw/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals)。

## 請求剖析 {#request-parsing}

### 查詢參數 {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### JSON 主體 {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // 伺服器請求將主體存放於「欄位」中；並沒有 `read_body()` 與
    // `read_body_limited(n)` —— 請自行檢查長度。
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` 接受「文字」；位元組進入點為 `json.decode_bytes`。
    // 兩者皆傳回 `JsonValue` —— 此路徑沒有單次呼叫的強型別解碼，
    // 就像回應端沒有單次呼叫的強型別編碼一樣，因此請自行從該值中讀取所需的欄位。
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // 您的輔助函式
    let user = create_user(&payload)?;      // 您的輔助函式，透過 Database.execute 實作
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="本頁中有四個名稱並非真實存在，其中 JSON 相關的差異會影響您的程式碼"}
已逐一核對 `core/` 並修正如下：

* **`Response.json(value)` 並不存在，且沒有任何機制會自動為您序列化記錄型別。** `resp_json(body: Text)` 接受的是已經建構完成的 JSON **文字**——它只會設定內容型別（content type），僅此而已。請先建構 `JsonValue` 再使用 `json.stringify`（`core/encoding/json.vr`）；回應路徑上並沒有 `@derive(Serialize)` 的往返轉換。這是最有可能改變您寫法的一項修正。
* `Response.with_body(..)` 並非方法。建置器皆為獨立函式：`resp_status`、`resp_ok`、`resp_text`、`resp_json`、`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_with_header`、`resp_with_body_text`、`resp_with_body_bytes`。
* `.into_ok()` 在任何地方皆不存在。請改寫為 `Result.Ok(..)`。
* `req.read_body_limited(n)` 並不存在；請直接讀取主體並自行檢查長度。

範例中使用了以下 API 拼寫：

* **`req.uri` 並不存在。** 伺服器處理常式接收的是 `WeftRequest`，其欄位包含 `method`、`path`、`raw_query`、`headers`、`body`、`path_params` 與 `peer_addr`。因此 `req.uri.path()` 應寫作 `req.path`，而 `req.uri.query_param(..)` 應寫作 `req.query_param(&..)`——它是請求物件本身的方法。
* **`req.read_body()` 同樣不存在。** 主體即為一個欄位；請使用 `req.body_bytes()` 與 `req.body_text()` 來讀取。
* **`StatusCode.internal_error()` 實際名稱為 `internal_server_error()`。** 已命名的建構函式包含 `ok`、`created`、`no_content`、`bad_request`、`unauthorized`、`forbidden`、`not_found` 與 `internal_server_error`。
* **`Response` 建置器方法為 `.header(name, value)` 與 `.body(bytes)`** —— `with_` 前綴屬於獨立的 `resp_with_*` 函式，它們會將回應物件作為第一個引數傳入。

`StatusCode.ok()`、`Method.Get`、`json.parse` 與 `@derive(Deserialize)` 皆確實存在且維持不變。
:::

:::danger{title="回應上的第二個標頭無法在 Tier 0 存活"}
經檢查，其邊界情況相當明確——第一個標頭能正常運作：

```verum
Response.new(StatusCode.ok()).header("a", "1")              // 正常
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null pointer dereference: op=opcode 0x63 at Headers.set (pc=24)
```

`Headers.set` 在推入新項目之前會使用 `self.entries.retain(…)` 移除任何既有項目，而對「非空」列表呼叫 `List.retain` 時會在該 opcode 發生當機——即使是一個僅有 12 行、帶有 `List` 欄位的使用者自訂記錄型別（完全不涉及任何標準程式庫型別）也能重現此問題。當列表為空時，迴圈主體不會執行，這正是第一個標頭能夠成功寫入的原因。

這也會連帶影響所有獨立建置器：`resp_with_header`、`resp_with_body_text` 與 `resp_with_body_bytes` 全部都會呼叫 `set`，且設定主體的建置器本身還會寫入 `content-length`，等於自行觸發了第二次寫入。僅執行推入的 `Headers.append` 可正常運作，使用 `headers.get` / `get_all` 讀取亦然。

`Response.header` 本身已經修復：它過去曾呼叫一個不存在的 `Headers.insert` 並伴隨候選 Map 列表而引發 panic。
:::

`name` 上的精化型別會在反序列化階段進行驗證——主體中若包含空名稱或過長名稱，會在抵達處理常式前就被拒絕。

### 標頭讀取 {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## 優雅關機 {#graceful-shutdown}

在 Linux 與 macOS 上，伺服器可以在 accept 迴圈執行的同時等待 SIGINT 或 SIGTERM 訊號。若 SIGHUP 仍應維持「重新載入設定」的語意，請明確僅選取這兩個訊號。

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

將 `server_stop_signal()` 與 accept 迴圈並行執行。當收到 `Ok(signal)` 時，在伺服器的 `GracefulShutdown` 控制器上呼叫 `shutdown.initiate()` 並停止接受新連線。若遇到 `Err(error)`，請將其視為訊號監聽失敗加以處理。請讓每個連線的 `shutdown.track()` 保護器（guard）保持存活直到其處理常式結束，然後在返回前等待 `shutdown.wait_drained(timeout)`。請參閱[訊號訂閱參考](../stdlib/signal.md)。

## 背壓 {#backpressure}

使用 `Semaphore` 限制並行連線數量：

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // 額滿時會阻塞
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

當設定為 1000 個插槽時，第 1001 個請求會在 TCP `SYN` 積壓佇列（backlog）中排隊等待，直到號誌釋放出許可權為止。

## 中介軟體 {#middleware}

一個簡單的中介軟體鏈結模式：

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

透過對中介軟體列表執行 fold，將其包覆在核心處理常式外層即可組合：

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum 使用 `List<T>`（而非 Rust 的 `Vec<T>`），並透過 `List.from([...])` 或 `[a, b, c]` 字面值建構列表——絕不使用 `vec!` 巨集。

## TLS {#tls}

程式庫中並不存在 `TlsListener` 與 `TlsConfig.new()`。伺服器端是使用 `TlsConfig.server()` 建立組態，並以 `TlsAcceptor` 處理 Socket，且身分憑證是以剖析後的物件值傳入，而非檔案路徑：

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` 皆不存在；真實的方法名稱為 `with_identity` 與 `with_alpn`，且組態物件上亦提供 `with_min_version` / `with_max_version` / `with_verify_mode`。

迴圈的其餘部分完全相同——`acceptor.accept(stream)` 會傳回一個實作相同讀寫介面的 `TlsStream`。

## 測試 {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## 正式環境檢查清單 {#production-checklist}

| 項目 | 建議作法 |
|---|---|
| **背壓** | `Semaphore.new(max_connections)`。 |
| **讀取上限** | 在處理常式中檢查 `req.body_bytes().len()`——目前沒有 `read_body_limited`。 |
| **逾時** | 在 I/O 操作外圍包覆 `timeout(30.secs(), req.parse())`。 |
| **優雅關機** | SIGINT → 停止接受新連線 → 排空 nursery。 |
| **TLS** | `TlsAcceptor.from_config(TlsConfig.server()…)`。 |
| **CORS** | 透過中介軟體設定 `Access-Control-*` 標頭。 |
| **指標** | 包裝每個處理常式；發出 `Metrics.observe(...)`。 |
| **日誌** | 結構化記錄——在 `Logger.info(f"...")` 中帶入請求 ID。 |
| **驗證** | 透過中介軟體——在進入路由前完成驗證。 |
| **速率限制** | 參閱 [cookbook/resilience](/zh-tw/docs/cookbook/resilience) 中的 `RateLimiter`。 |

## 延伸閱讀 {#see-also}

- **[`stdlib/net`](/zh-tw/docs/stdlib/net)** — `Request`、`Response`、`TcpStream`、`TlsAcceptor`、`TlsStream`。
- **[Nursery](/zh-tw/docs/cookbook/nursery)** — 結構化關機。
- **[彈性機制](/zh-tw/docs/cookbook/resilience)** — 重試、斷路器、速率限制器。
- **[TCP](/zh-tw/docs/cookbook/tcp)** — 底層 Socket 層。
- **[標籤字面值](/zh-tw/docs/language/tagged-literals)** — `json#`、`url#`、`d#`。
- **[HTTP 用戶端](/zh-tw/docs/cookbook/http-client)** — 對應的用戶端實作。
- **[tutorials/http-service](/zh-tw/docs/tutorials/http-service)** — 一步步建構真實服務的完整教學。
