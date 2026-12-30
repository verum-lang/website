---
sidebar_position: 6
title: "錯誤模型 — IntoResponse、WeftError、ExtractRejection"
description: "必定能透過 IntoResponse 轉譯為回應的具型別錯誤，並以五軸 WeftErrorCategory 分類驅動重試、斷路器與負載卸載中介軟體。"
status: partial
status_detail: "core-tests/net/weft/error 與總覽套件 core-tests/net/weft 已於直譯器下通過，涵蓋 WeftError、WeftErrorCategory、ExtractRejection 與 IntoResponse；原生 AOT 一致性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/zh-tw/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Weft 的錯誤模型透過 `IntoResponse` 將「每個錯誤都會轉譯為 HTTP 回應」確立為編譯時期強制執行的具型別合約，並搭配 `WeftErrorCategory`，使韌性層能以一致的方式分類失敗。

## 快速開始 {#quick-start}

依據策略分類、HTTP 狀態碼、可重試性與經遮罩處理的公開訊息來分類 `WeftError` 變體：

```verum
mount core.net.weft.error.{WeftError, WeftErrorCategory};

fn main() {
    let timeout = WeftError.Timeout;
    assert_eq(timeout.category(), WeftErrorCategory.ErrTransient);
    assert(timeout.category().is_retryable());
    assert_eq(timeout.status().code(), 504);

    let internal = WeftError.Internal("db password leak");
    assert_eq(internal.category(), WeftErrorCategory.ErrPermanent);
    assert(!internal.category().is_retryable());
    assert(!internal.public_message().contains("password"));
    print(f"weft error ok: timeout={timeout.status().code()}, internal={internal.status().code()}\n");
}
```

## `IntoResponse` — 所有錯誤皆可轉譯為回應 {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

每個 `Handler.Error` 關聯型別都必須實作 `IntoResponse`。在路由邊界上，預設的 `into_route_result` 會將應用程式錯誤轉換為 `Result.Ok(response)`。`WeftError` 則覆寫了 `into_route_result` 以將自身保留為 `Result.Err(self)`，使外層中介軟體（例如 `TimeoutLayer`、`RetryLayer` 或 `CircuitBreakerLayer`）能夠區分框架層級的逾時／過載與應用程式層級的 `409` 或 `422` 回應。

內建的 `IntoResponse` 實作涵蓋常見的回傳型別：

| 型別 | 轉譯後的回應 |
| --- | --- |
| `Response` | 原樣通過 |
| `StatusCode` | 帶有該狀態碼的空回應（`resp_status(code)`） |
| `Text` | `200 OK` UTF-8 純文字回應（`resp_text(text)`） |
| `()` | `200 OK` 空回應（`resp_ok()`） |
| `WeftError` | `self.status()` + `self.public_message()`（跨越路由邊界時保留為 `Result.Err`） |
| `ExtractRejection` | `PayloadTooLarge` 為 `413`，其餘變體為 `400` + `self.public_message()` |

## `WeftErrorCategory` — 五軸策略分類法 {#wefterrorcategory-five-axis-policy-taxonomy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;

implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode;
    public fn is_retryable(&self) -> Bool;
}
```

| 變體 | `Display` | `Debug` | 預設狀態碼 | 可重試 | 適用情境 |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | 是 | 容量耗盡、逾時、暫時性網路閃斷 |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | 否 | 內部不變量違反、未處理的狀態 |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | 否 | 驗證或授權失敗——絕不回顯內部細節 |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | 否 | 畸形的用戶端輸入或驗證失敗 |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | 是 | 下游服務錯誤或上游傳輸失敗 |

`WeftErrorCategory` 實作 `Display`、`Debug`、`PartialEq`、`Eq`、`Copy` 與 `Clone`，因此各分類可直接格式化於日誌／指標中，並以 `==` / `!=` 進行比較。

位於 `core.net.proxy.{retry, circuit_breaker}` 的中介軟體層會直接檢視 `category()`：

- `RetryLayer`（`core.net.proxy.retry`）僅對具備冪等性或帶有冪等鍵的請求，重試 `category().is_retryable()` 為 `true` 的錯誤（`ErrTransient`、`ErrUpstream`）以及 HTTP `502`/`503`/`504` 回應，避免對 `400` 用戶端錯誤進行徒勞的重試。
- `CircuitBreakerLayer`（`core.net.proxy.circuit_breaker`）僅將可重試的錯誤（`ErrTransient`、`ErrUpstream`）與 HTTP `502`/`503`/`504` 回應計入觸發斷路器的門檻。

## `WeftError` — 框架錯誤 {#wefterror-framework-errors}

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

implement WeftError {
    public fn category(&self) -> WeftErrorCategory;
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

- `Timeout` 對應至 `ErrTransient` / HTTP `504`。
- `Overloaded` 對應至 `ErrTransient` / HTTP `503`。
- `Internal(detail)` 對應至 `ErrPermanent` / HTTP `500`，並刻意在 `public_message()` 中省略 `detail`，使內部診斷資訊不會洩漏給用戶端。
- `WeftError` 實作 `Display`、`Debug`、`PartialEq`、`Eq` 與 `IntoResponse`。

## `ExtractRejection` — 具型別提取器失敗 {#extractrejection-typed-extractor-failures}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);

implement ExtractRejection {
    public fn status(&self) -> StatusCode;
    public fn public_message(&self) -> Text;
}
```

`ExtractRejection` 實作 `IntoResponse` 與 `Debug`。`status()` 將 `PayloadTooLarge` 對應至 HTTP `413`，其餘變體皆對應至 HTTP `400`，並透過 `public_message()` 格式化結構化細節。請注意，`InvalidParam` 的具名欄位（`name`、`value`、`expected`）在 `core.net.weft` 之外為私有；外部呼叫端應以 `InvalidParam { .. }` 進行比對，並透過 `public_message()` 檢視診斷資訊。

## 應用程式錯誤模式 {#application-error-pattern}

使用 `core.net.weft.response_ext` 建構器（`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_status`、`resp_with_body_text`）定義實作 `IntoResponse` 的領域錯誤：

```verum
mount core.net.http.{Response, StatusCode};
mount core.net.weft.error.{IntoResponse};
mount core.net.weft.response_ext.{
    resp_not_found, resp_bad_request, resp_internal_error,
    resp_status, resp_with_body_text,
};

type ApiError is
    | NotFound(Text)
    | ValidationError(Text)
    | InternalError(Text)
    | Unauthorized;

implement IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError.NotFound(what) =>
                resp_with_body_text(resp_not_found(), f"{what} not found"),
            ApiError.ValidationError(reason) =>
                resp_with_body_text(resp_bad_request(), reason),
            ApiError.InternalError(_detail) =>
                // 在內部記錄 `_detail`；對用戶端回傳通用主體。
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

關於 `TimeoutLayer` 如何在保留 `WeftError` 變體的同時轉譯自訂 `IntoResponse` 錯誤，請參閱[設定請求期限](./service#set-a-request-deadline)。

## 使用 `errdefer` 進行錯誤路徑清理 {#errdefer-for-error-path-cleanup}

使用 Verum 的 `errdefer`，可確保僅當函式以 `Result.Err(...)` 離開時才執行資源清理：

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## 另請參閱 {#see-also}

- [Service / Layer / ServiceBuilder](./service) — 跨層級的錯誤傳播與 `TimeoutLayer`。
- [Handler 與 FromRequest 提取器](./handler) — `ExtractRejection` 與 `JsonExtractError`。
- [背壓與負載卸載](./backpressure) — `WeftError.Overloaded` 與 `category().is_retryable()`。
