---
sidebar_position: 6
title: 错误模型 — IntoResponse、WeftError、ExtractRejection
description: 始终可渲染的类型化错误。五轴分类（Transient / Permanent / Security / Client / Upstream）自动驱动重试、熔断器与负载削减策略。
locale: "zh"
canonicalId: "stdlib/net/weft/error"
canonicalSha256: "c4fa57b2eb21f0b6"
slug: "/zh/docs/stdlib/net/weft/error"
---

# `core.net.weft.error` {#core-net-weft-error}

Verum 的错误模型将“每个错误都必须能渲染为响应”确立为一项类型化契约，而非运行时的侥幸期盼。

源码：`core/net/weft/error.vr`。

## `IntoResponse` — 每个错误都会渲染 {#intoresponse-every-error-renders}

```verum
public type IntoResponse is protocol {
    fn into_response(self) -> Response;
    fn into_route_result(self) -> Result<Response, WeftError> {
        Result.Ok(self.into_response())
    }
};
```

每个处理器的关联错误都实现 `IntoResponse`。在路由边界处，默认的 `into_route_result` 会返回其渲染后的响应。`WeftError` 重写了该方法以返回原始的已分类错误。因此，调用方可以区分处理器超时与状态码为 409 或 422 的应用响应。

内置实现涵盖了常见场景：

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

因此，从处理器返回 `Ok("hello")` 就足够了——`Text` 实现了 `IntoResponse`。返回 `Ok(())` 会返回带空响应体的 200。返回 `Err(StatusCode.new(404))` 会返回带空响应体的 404。

## `WeftErrorCategory` — 驱动策略的分类体系 {#wefterrorcategory-taxonomy-that-drives-policy}

```verum
public type WeftErrorCategory is
    | ErrTransient
    | ErrPermanent
    | ErrSecurity
    | ErrClient
    | ErrUpstream;
```

五个维度，每个维度都有一个默认 HTTP 状态码和一个可重试标志位：

| 变体 | 默认状态码 | 可重试 | 适用场景 |
|---|---|---|---|
| `ErrTransient` | 503 Service Unavailable | 是 | 容量耗尽、速率整形、瞬时网络抖动。 |
| `ErrPermanent` | 500 Internal Server Error | 否 | 内部不变量违规、未处理状态。 |
| `ErrSecurity` | 403 Forbidden | 否 | 认证失败、能力不匹配——绝不回显给客户端。 |
| `ErrClient` | 400 Bad Request | 否 | 输入格式错误、校验失败。 |
| `ErrUpstream` | 502 Bad Gateway | 是 | 下游服务错误、上游超时。 |

访问器：

```verum
implement WeftErrorCategory {
    public fn default_status(&self) -> StatusCode
    public fn is_retryable(&self) -> Bool
}
```

该分类体系直接驱动中间件行为：

- `RetryLayer` 读取内部服务错误的 `category()`。仅重试 `Transient` 与 `Upstream`——重试 `Client` 错误（400）是对容量的无意义浪费。
- `CircuitBreakerLayer` 仅将 `Transient` 与 `Upstream` 计入熔断器的失败率。连续产生 1000 次 `Client` 错误的处理器不会触发熔断器跳闸。
- `TracingLayer` 与 `MetricsLayer` 可以降低 `Client` 错误的日志详细程度（预期内的错误），并放大 `Permanent` 错误的可见性（始终值得关注）。

## `WeftError` — 框架内部故障的基础错误 {#wefterror-base-error-for-framework-internal-failures}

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

每个变体都具有：

- 一个 `category()`，映射到五个 `WeftErrorCategory` 值之一（例如 `Timeout` 为 `ErrTransient`，`Internal` 为 `ErrPermanent`）。
- 一个 `status()`，返回特定的 `StatusCode`（例如 `Timeout` 为 504，`Overloaded` 为 503）。
- 一个 `public_message()`——可安全回显到响应体中的消息。内部错误特意**不会**在公共消息中包含开发者侧的原因。
- 一个 `IntoResponse` 实现，将 `status()` 与 `public_message()` 一并发送给客户端。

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

## `ExtractRejection` — 类型化提取器错误 {#extractrejection-typed-extractor-errors}

```verum
public type ExtractRejection is
    | MissingParam(Text)
    | InvalidParam { name: Text, value: Text, expected: Text }
    | MissingHeader(Text)
    | InvalidBody(Text)
    | PayloadTooLarge(Int)
    | MissingContext(Text);
```

每个提取器的 `Rejection` 要么直接是 `ExtractRejection`，要么是另一个实现了 `IntoResponse` 的类型。默认映射如下：

- `PayloadTooLarge` -> 413
- 其他所有情况 -> 400

`public_message()` 会将结构化详情格式化为人类可读的消息：`parameter \`id\` = \`abc\` is not a valid integer`。

## 应用错误模式 {#application-error-pattern}

典型应用会在框架错误之上定义自己的分类体系：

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
                // 写入日志：完整详情。
                Logger.error(f"internal: {msg}");
                // 返回给客户端：最小化信息。
                Response.internal_server_error("internal error")
            },
            Unauthorized =>
                Response.unauthorized(),
        }
    }
}
```

处理器返回 `Result<T, ApiError>`。编译器会检查每条路径返回的要么是 `Ok(T)`（通过 `T` 实现 `IntoResponse`），要么是 `Err(ApiError)`（通过上述实现来满足 `IntoResponse`）。不存在无法渲染的路径。

## 错误链与错误源 {#error-chains-and-source}

未来的增强功能会将 `Error` 作为一等协议引入：

```verum
public type Error is protocol {
    fn message(&self) -> Text;
    fn source(&self) -> Maybe<&dyn Error>;
    fn backtrace(&self) -> Maybe<Backtrace>;
    fn category(&self) -> ErrorCategory;
};
```

`source()` 提供错误链——`HandlerError -> RepositoryError -> DbError -> IoError`。日志中间件会将整条错误链展开为结构化 JSON 记录；客户端仅看到顶层的 `public_message()`。

请求截止时间层会保留处理器的 `WeftError` 变体及其负载。对于自定义错误，它会调用 `IntoResponse.into_route_result`。默认实现返回由 `into_response` 生成的响应，包括其 HTTP 状态码。超时过期的请求会生成 `WeftError.Timeout`。[请求截止时间](./service#set-a-request-deadline)

## `errdefer` — 错误路径清理 {#errdefer-error-path-cleanup}

Verum 的 `errdefer` 注册了一个仅在函数返回 `Err` 时执行的代码块：

```verum
async fn acquire_and_process(pool: &Pool) -> Result<Data, E> {
    let conn = pool.acquire().await?;
    errdefer { pool.release(conn); }     // 仅在出错时清理
    let data = conn.query().await?;
    pool.release(conn);                   // 正常路径
    Ok(data)
}
```

Weft 在热路径上使用此机制（获取缓冲区 -> errdefer 释放 -> 使用 -> 成功时释放）。无需 `try-finally` 样板代码。

## 状态 {#status}

- **实现**：已完成。
- **一致性**：`error_shape` 测试已通过。
- **阶段**：第 1 阶段已结束；带有 `source()` / `backtrace()` 的一等 `Error` 协议属于第 6 阶段后续工作。

## 相关文档 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service) — 错误通过层组合进行传递。
- [处理器与提取器](./handler) — `ExtractRejection` 是类型化的提取器错误。
- [背压](./backpressure) — 使用 `category().is_retryable()`。
