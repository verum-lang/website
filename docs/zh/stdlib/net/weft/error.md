---
sidebar_position: 6
title: "错误模型 — IntoResponse、WeftError、ExtractRejection"
description: "始终通过 IntoResponse 渲染的类型化错误，结合五轴 WeftErrorCategory 分类驱动重试、熔断器与负载削减中间件。"
status: partial
status_detail: "core-tests/net/weft/error 与伞状套件 core-tests/net/weft 已在解释器下通过，涵盖 WeftError、WeftErrorCategory、ExtractRejection 与 IntoResponse；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c1ab3baec1838ade"
slug: "/zh/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Weft 的错误模型通过 `IntoResponse` 将“每个错误都渲染为 HTTP 响应”确立为一项编译期强制执行的类型化契约，并与 `WeftErrorCategory` 配对，使弹性中间件层能够一致地对故障进行分类。

## 快速开始 {#quick-start}

按策略分类、HTTP 状态码、可重试性以及脱敏后的公开消息对 `WeftError` 变体进行分类：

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

## `IntoResponse` — 每个错误都会渲染 {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

每个 `Handler.Error` 关联类型都必须实现 `IntoResponse`。在路由器边界处，默认的 `into_route_result` 会将应用错误转换为 `Result.Ok(response)`。`WeftError` 重写了 `into_route_result`，将自身保留为 `Result.Err(self)`，从而使外层中间件（例如 `TimeoutLayer`、`RetryLayer` 或 `CircuitBreakerLayer`）能够区分框架超时或过载与应用级的 `409` 或 `422` 响应。

内置 `IntoResponse` 实现涵盖了常见返回类型：

| 类型 | 渲染后的响应 |
| --- | --- |
| `Response` | 原样透传 |
| `StatusCode` | 带有该状态码的空响应（`resp_status(code)`） |
| `Text` | `200 OK` UTF-8 文本响应（`resp_text(text)`） |
| `()` | `200 OK` 空响应（`resp_ok()`） |
| `WeftError` | `self.status()` + `self.public_message()`（跨越路由边界保持为 `Result.Err`） |
| `ExtractRejection` | `PayloadTooLarge` 为 `413`，其余变体为 `400` + `self.public_message()` |

## `WeftErrorCategory` — 五轴策略分类 {#wefterrorcategory-five-axis-policy-taxonomy}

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

| 变体 | `Display` | `Debug` | 默认状态码 | 可重试 | 适用场景 |
| --- | --- | --- | --- | :---: | --- |
| `ErrTransient` | `"transient"` | `"ErrTransient"` | `503 Service Unavailable` | 是 | 容量耗尽、超时、瞬时网络抖动 |
| `ErrPermanent` | `"permanent"` | `"ErrPermanent"` | `500 Internal Server Error` | 否 | 内部不变式违例、未处理状态 |
| `ErrSecurity` | `"security"` | `"ErrSecurity"` | `403 Forbidden` | 否 | 认证或授权失败 — 绝不回显内部细节 |
| `ErrClient` | `"client"` | `"ErrClient"` | `400 Bad Request` | 否 | 客户端输入畸形或校验失败 |
| `ErrUpstream` | `"upstream"` | `"ErrUpstream"` | `502 Bad Gateway` | 是 | 下游服务错误或上游传输失败 |

`WeftErrorCategory` 实现了 `Display`、`Debug`、`PartialEq`、`Eq`、`Copy` 与 `Clone`，因此错误类别可以直接在日志/指标中格式化并使用 `==` / `!=` 进行比较。

`core.net.proxy.{retry, circuit_breaker}` 中的中间件层直接检查 `category()`：

- `RetryLayer`（`core.net.proxy.retry`）仅重试 `category().is_retryable()` 为 `true` 的错误（`ErrTransient`、`ErrUpstream`），以及幂等请求或携带幂等键的请求上的 HTTP `502`/`503`/`504` 响应，避免对 `400` 客户端错误进行无意义的重试。
- `CircuitBreakerLayer`（`core.net.proxy.circuit_breaker`）仅将可重试错误（`ErrTransient`、`ErrUpstream`）以及 HTTP `502`/`503`/`504` 响应计入熔断触发阈值。

## `WeftError` — 框架错误 {#wefterror-framework-errors}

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

- `Timeout` 映射至 `ErrTransient` / HTTP `504`。
- `Overloaded` 映射至 `ErrTransient` / HTTP `503`。
- `Internal(detail)` 映射至 `ErrPermanent` / HTTP `500`，并刻意在 `public_message()` 中省略 `detail`，以防内部诊断信息泄露给客户端。
- `WeftError` 实现了 `Display`、`Debug`、`PartialEq`、`Eq` 与 `IntoResponse`。

## `ExtractRejection` — 类型化提取器失败 {#extractrejection-typed-extractor-failures}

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

`ExtractRejection` 实现了 `IntoResponse` 与 `Debug`。`status()` 将 `PayloadTooLarge` 映射为 HTTP `413`，将所有其他变体映射为 HTTP `400`，并通过 `public_message()` 格式化结构化详情。请注意，`InvalidParam` 的具名字段（`name`、`value`、`expected`）在 `core.net.weft` 之外为私有；外部调用方请使用 `InvalidParam { .. }` 进行模式匹配，并通过 `public_message()` 查看诊断信息。

## 应用错误模式 {#application-error-pattern}

使用 `core.net.weft.response_ext` 构造器（`resp_not_found`、`resp_bad_request`、`resp_internal_error`、`resp_status`、`resp_with_body_text`）定义实现 `IntoResponse` 的领域错误：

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
                // 在内部记录 `_detail`；向客户端返回通用响应体。
                resp_with_body_text(resp_internal_error(), "internal error"),
            ApiError.Unauthorized =>
                resp_status(StatusCode.unauthorized()),
        }
    }
}
```

有关 `TimeoutLayer` 如何在保留 `WeftError` 变体的同时渲染自定义 `IntoResponse` 错误，请参阅[请求截止时间](/zh/docs/stdlib/net/weft/service#set-a-request-deadline)。

## 使用 `errdefer` 进行错误路径清理 {#errdefer-for-error-path-cleanup}

使用 Verum 的 `errdefer`，仅在函数以 `Result.Err(...)` 退出时执行资源清理：

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, PoolError> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }
    let data = conn.query().await?;
    pool.release(conn);
    Result.Ok(data)
}
```

## 另请参阅 {#see-also}

- [Service / Layer / ServiceBuilder](/zh/docs/stdlib/net/weft/service) — 跨层错误传播与 `TimeoutLayer`。
- [Handler 与 FromRequest 提取器](/zh/docs/stdlib/net/weft/handler) — `ExtractRejection` 与 `JsonExtractError`。
- [背压与负载削减](/zh/docs/stdlib/net/weft/backpressure) — `WeftError.Overloaded` 与 `category().is_retryable()`。
