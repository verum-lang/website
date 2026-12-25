---
sidebar_position: 6
title: "錯誤模型 — IntoResponse、WeftError、ExtractRejection"
description: "必定能轉譯為回應的具型別錯誤。五軸分類（Transient／Permanent／Security／Client／Upstream）自動驅動重試、斷路器與負載卸載策略。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "7dc7be8ddb77d1c2"
slug: "/zh-tw/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Verum 的錯誤模型將「每個錯誤都必須轉譯為回應」確立為型別契約，而非執行期的祈禱。

原始碼：`core/net/weft/error.vr`。

## `IntoResponse` — 所有錯誤皆可轉譯為回應 {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

每個處理器的關聯錯誤都實作了 `IntoResponse`。在路由邊界上，預設的 `into_route_result` 會回傳其轉譯後的回應。`WeftError` 覆寫了該方法，以回傳原始的已分類錯誤。因此，呼叫端可以區分處理器逾時與狀態碼為 409 或 422 的應用程式回應。

內建實作涵蓋了常見情況：

```verum
implement IntoResponse for Response {
    fn into_response(self) -> Response { self }
}

implement IntoResponse for StatusCode {
    fn into_response(self) -> Response { resp_status(self) }
}

implement IntoResponse for Text {
    fn into_response(self) -> Response { resp_text(self) }
}

implement IntoResponse for () {
    fn into_response(self) -> Response { resp_ok() }
}
```

因此從處理器回傳 `Ok("hello")` 就已足夠 — `Text` 實作了 `IntoResponse`。回傳 `Ok(())` 會回傳空主體的 200；回傳 `Err(StatusCode.new(404))` 則會回傳空主體的 404。

## `WeftErrorCategory` — 驅動策略的分類體系 {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

五條軸線，各自帶有預設的 HTTP 狀態碼與可重試位元：

| 變體 | 預設狀態碼 | 可重試 | 時機 |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | 是 | 容量耗盡、節流、暫時性網路波動。 |
| `ErrPermanent` | 500 Internal Server Error | 否 | 內部不變量違反、未處理狀態。 |
| `ErrSecurity` | 403 Forbidden | 否 | 驗證失敗、權能不符 — 絕不回顯給用戶端。 |
| `ErrClient` | 400 Bad Request | 否 | 格式錯誤的輸入、驗證失敗。 |
| `ErrUpstream` | 502 Bad Gateway | 是 | 下游服務錯誤、上游逾時。 |

存取器：

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

此分類體系直接驅動中介軟體的行為：

- `RetryLayer` 會讀取內層服務錯誤的 `category()`。只有 `Transient` 與 `Upstream` 會被重試 — 重試 `Client` 錯誤（400）只是無意義地浪費容量。
- `CircuitBreakerLayer` 只將 `Transient` 與 `Upstream` 計入斷路器的失敗率。連續觸發 1000 次 `Client` 錯誤的處理器不會讓斷路器跳脫。
- `TracingLayer` 與 `MetricsLayer` 可調降（預期內的）`Client` 錯誤的記錄詳細程度，並放大（總是值得關注的）`Permanent` 錯誤。

## `WeftError` — 框架內部失敗的基礎錯誤 {#wefterror-base-error-for-framework-internal-failures}

```verum
public type WeftError is
    | BadRequest(Text)
    | RouteNotFound
    | MethodNotAllowed
    | ExtractionRejected(Text)
    | Timeout
    | Overloaded
    | UpstreamIo(Text)
    | Internal(Text);
```

每個變體皆具備：

- 將其對應至五個 `WeftErrorCategory` 值之一的 `category()`（例如 `Timeout` 為 `ErrTransient`，`Internal` 為 `ErrPermanent`）。
- 回傳特定 `StatusCode` 的 `status()`（例如 `Timeout` 為 504，`Overloaded` 為 503）。
- `public_message()` — 可安全回顯於回應主體的訊息。內部錯誤刻意**不會**在公開訊息中包含開發者側的失敗原因。
- `IntoResponse` 實作，將 `status()` 與 `public_message()` 一同送交用戶端。

```verum
implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}

implement IntoResponse for WeftError {
    fn into_response(self) -> Response {
        let status = self.status();
        let msg = self.public_message();
        resp_with_body_text(resp_status(status), msg)
    }
}
```

## `ExtractRejection` — 具型別的提取器錯誤 {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

每個提取器的 `Rejection` 要嘛直接就是 `ExtractRejection`，要嘛是另一個實作了 `IntoResponse` 的型別。預設對應：

- `PayloadTooLarge` -> 413
- 其餘皆為 -> 400

`public_message()` 會將結構化細節格式化為人類可讀的訊息：`` parameter `id` = `abc` is not a valid integer ``。

## 應用程式錯誤模式 {#application-error-pattern}

典型的應用程式會在框架錯誤之上定義自己的分類體系：

```verum
type ApiError is
    | NotFound(Text)
    | ValidationError(List<FieldError>)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            NotFound(what) =>
                Response.not_found(f"{what} not found"),
            ValidationError(errors) =>
                Response.bad_request(Json { inner: errors }),
            InternalError(msg) => {
                // 寫入日誌：完整細節。
                Logger.error(f"internal: {msg}");
                // 傳給用戶端：最少資訊。
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

處理器回傳 `Result<T, ApiError>`。編譯器會檢查每條路徑都必須回傳 `Ok(T)`（透過 `T` 實作 `IntoResponse`）或 `Err(ApiError)`（透過上述實作來滿足）。不存在任何無法轉譯為回應的路徑。

## 錯誤鏈與來源 {#error-chains-and-source}

未來的增強功能將把 `Error` 加入為一等協定（first-class protocol）：

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` 提供錯誤鏈 — `HandlerError -> RepositoryError -> DbError -> IoError`。日誌中介軟體會將整條錯誤鏈展開為結構化的 JSON 記錄；而用戶端只會看到最頂層的 `public_message()`。

請求期限層會保留處理器的 `WeftError` 變體與負載。對於自訂錯誤，它會呼叫 `IntoResponse.into_route_result`。預設實作會回傳 `into_response` 所產生的回應，包含其 HTTP 狀態碼。已逾時的請求則會產生 `WeftError.Timeout`。[請求期限](./service#set-a-request-deadline)

## `errdefer` — 錯誤路徑清理 {#errdefer-error-path-cleanup}

Verum 的 `errdefer` 會註冊一個僅在函式回傳 `Err` 時才執行的區塊：

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // 僅在發生錯誤時清理
    let data = conn.query().await?;
    pool.release(conn);                   // 正常路徑
    Ok(data)
}
```

Weft 在熱路徑上廣泛使用此機制（取得緩衝區 -> errdefer 釋放 -> 使用 -> 成功時釋放）。不需要繁瑣的 `try-finally` 樣板程式碼。

## 狀態 {#status}

- **實作**：`WeftError` 已完整實作；具備 `source()` 與 `backtrace()` 的一等 `Error` 協定尚未實作。
- **一致性**：`error_shape` 測試通過。

## 相關文件 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — 錯誤如何在層的組合中傳遞。
- [Handler 與提取器](./handler) — `ExtractRejection` 是具型別的提取器錯誤。
- [背壓](./backpressure) — 使用 `category().is_retryable()`。
