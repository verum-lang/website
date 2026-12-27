---
sidebar_position: 3
title: Handler 与 FromRequest 提取器
description: WeftRequest、Handler、Middleware、Next、catch_panic、FromRequest，以及包括 PathParam<T>、QueryParam<T>、BodyBytes、BodyText 和 Json<T> 在内的内置提取器。
locale: "zh"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "e77f3b36162f003e"
slug: "/zh/docs/stdlib/net/weft/handler"
status: unverified
status_detail: "core.net.weft.{handler, json_extractor} 中已实现 WeftRequest、Handler、Middleware、仿射 Next、catch_panic、FromRequest 和 Json<T> 提取器；INVENTORY.md 中暂无按子模块划分的独立一致性条目。"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

处理器层定义了服务端请求记录、`Handler` 与 `Middleware` 协议以及类型化请求提取器。

源码：`core/net/weft/handler.vr`、`core/net/weft/json_extractor.vr`。

## 快速开始 {#quick-start}

在内存中构造一个 `WeftRequest`，并检查其百分号解码后的查询参数和 UTF-8 请求体辅助方法：

```verum
mount core.net.http.{Headers, Method};
mount core.net.weft.handler.{WeftRequest};

fn main() {
    let headers = Headers.new();
    let body: List<Byte> = b"hello weft".to_list();
    let req = WeftRequest.new(
        Method.Post,
        "/items",
        Maybe.Some("page=2&q=hello+world"),
        headers,
        body,
    );
    assert_eq(req.query_param(&"page"), Maybe.Some("2"));
    assert_eq(req.query_param(&"q"), Maybe.Some("hello world"));
    assert_eq(req.body_text(), "hello weft");
    assert_eq(req.body_bytes().len(), 10);
    print(f"weft handler ok: path={req.path}, body={req.body_text()}\n");
}
```

## `WeftRequest` — 服务端富化请求 {#weftrequest-server-side-enriched-request}

```verum
public type WeftRequest is {
    public method: Method,
    public path: Text,
    public raw_query: Maybe<Text>,
    public headers: Headers,
    public body: List<Byte>,
    public path_params: Map<Text, Text>,    // 匹配时由路由器填充
    public peer_addr: Maybe<SocketAddr>,
};
```

全部七个字段都是供适配器与中间件使用的公开应用数据。调用方可以构造请求并更新其字段。构造请求（包括提供 `peer_addr`）本身不提供任何认证保证。路由器在成功匹配后填充 `path_params`；监听器在调用处理器之前填充 `peer_addr`。

### 便捷访问器 {#convenience-accessors}

```verum
implement WeftRequest {
    public fn new(
        method: Method,
        path: Text,
        raw_query: Maybe<Text>,
        headers: Headers,
        body: List<Byte>,
    ) -> WeftRequest
    public fn with_peer(self, addr: SocketAddr) -> WeftRequest
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // 百分号解码
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 有损解码
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> core.net.http.Request // 用于代理转发
}
```

根据处理器所需的输入选择访问器：

- `header` 返回第一个不区分大小写的匹配项。当验证需要检查请求头的每一次出现时，请使用 `headers.get_all`。
- `query_param` 返回第一个匹配值，并执行百分号解码以及将 `+` 转换为空格。`raw_query` 保留原始编码的查询字符串，并保留“无查询字符串”与“空查询字符串”之间的区别。
- `body_text` 会替换无效的 UTF-8 序列。`body` 字段与 `body_bytes` 则保留原始字节，包括二进制数据。

`to_http_request(url)` 使用提供的目标 URL，并按插入顺序复制请求方法、全部请求头以及任何非空二进制请求体。空的 Weft 请求体会生成不带请求体的 HTTP 请求。

## `Handler` 与中间件 {#handler-and-middleware}

处理器按值接收请求。其关联错误类型必须实现 `IntoResponse`，默认值为 `WeftError`。

```verum
public type Handler is protocol {
    type Error: IntoResponse = WeftError;
    async fn handle(&self, req: WeftRequest) -> Result<Response, Self.Error>;
};

public type Middleware is protocol {
    async fn call(&self, req: WeftRequest, next: Next) -> Response;
};
```

从 `core.net.weft.handler` 中挂载 `Next`、`Middleware` 与 `catch_panic`。`Next` 声明为 `public type affine Next`，因此中间件可以立即返回响应，也可以将请求传递给 `next.call(req).await`。调用 `next.call(req).await` 会消耗该延续（continuation）；对同一个值进行第二次调用属于类型错误。

- `Next.new` 接收一个从 `WeftRequest` 到 `Response` 的异步函数。捕获的值会随延续一同传递。
- `Next.from_handler(handler)` 保留成功响应，并使用 `into_response()` 转换处理器错误。
- `catch_panic` 等待一个返回 `Response` 的零参数异步函数。其结果为 `Result<Response, Text>`。捕获到的 panic 会携带 panic 消息。调用方自行决定 HTTP 状态码与响应体。

## `FromRequest` — 类型化提取器协议 {#fromrequest-typed-extractor-protocol}

```verum
public type FromRequest is protocol {
    type Rejection;
    async fn from_request(req: &mut WeftRequest) -> Result<Self, Self.Rejection>;
};
```

请求体提取器（`BodyBytes`、`BodyText`、`Json<T>`）均实现了 `FromRequest`。该协议是异步的，以便提取器能够等待异步请求体处理或服务查找。

内置拒绝类型可直接渲染为 HTTP 响应：`ExtractRejection` 实现了 `IntoResponse`，而 `JsonExtractError` 提供了 `into_response(self) -> Response`。处理器对请求调用 `from_request`（或具名辅助函数），并通过 `rej.into_response()` 将 `Result.Err(rej)` 转换为响应。

## 内置提取器 {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn new(v: T) -> PathParam<T> { PathParam { value: v } }
    public fn into_inner(self) -> T { self.value }
}
```

使用类型化辅助函数 `path_text` 和 `path_int` 提取具名路径捕获。关于带谓词检查的路径捕获，请参阅[精化类型化路由](./refined_routes)。

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

查询字符串参数使用 `QueryParam<T>`（提供 `new` 和 `into_inner`）以及对应的辅助函数：

```verum
public fn query_text(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Text>, ExtractRejection>;

public fn query_text_optional(req: &mut WeftRequest, name: &Text)
    -> Maybe<QueryParam<Text>>;

public fn query_int(req: &mut WeftRequest, name: &Text)
    -> Result<QueryParam<Int>, ExtractRejection>;
```

### `BodyBytes` — 原始请求体 {#bodybytes-raw-body}

```verum
public type BodyBytes is { inner: List<Byte> };

implement BodyBytes {
    public fn into_inner(self) -> List<Byte> { self.inner }
    public fn as_slice(&self) -> &[Byte] { self.inner.as_slice() }
    public fn len(&self) -> Int { self.inner.len() }
}

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Result.Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

克隆原始请求体字节而不执行 UTF-8 验证。使用 `into_inner`、`as_slice` 或 `len` 检查提取出的字节。

### `BodyText` — UTF-8 请求体 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement BodyText {
    public fn into_inner(self) -> Text { self.inner }
    public fn as_str(&self) -> &Text { &self.inner }
}

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(req.body_bytes()) {
            Result.Ok(t)  => Result.Ok(BodyText { inner: t }),
            Result.Err(_) => Result.Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

在提取边界处验证 UTF-8。处理器收到的是有效的 `Text`，可通过 `into_inner()` 或 `as_str()` 访问。

### `Json<T>` — 类型化 JSON 请求体 {#json-typed-json-body}

Weft 按以下顺序检查每个请求：

1. **Content-Type 检查** — 默认接受 `application/json` 和 `application/*+json`，包括带有 `charset` 参数的媒体类型。缺少请求头会返回 `MissingContentType`。其他媒体类型会返回 `WrongContentType`。
2. **请求体大小上限** — 由调用方配置（默认 1 MiB）。超出上限返回 `Result.Err(PayloadTooLarge { len, cap })`。
3. **UTF-8 验证** — 无效字节序列返回 `Result.Err(InvalidUtf8 { offset })`。
4. **语法解析** — `core.encoding.json.parse`。错误返回 `Result.Err(ParseError { json_err })`。
5. **类型导向物化** — 通过 `JsonDeserialize<T>` 协议调用 `T.from_json(value, path)`。精化类型违规会作为 `Result.Err(RefinementViolation { reason, path })` 冒泡。

对于带有 `application/json` 请求头且请求体为 `73` 的请求，await `Json<Int>.from_request` 会得到一个其 `into_inner()` 返回 `73` 的值。对于带有 `text/plain` 请求头的同一请求体，则会返回 `WrongContentType`。

```verum
public type Json<T> is { inner: T };

implement<T> Json<T> {
    public fn into_inner(self) -> T { self.inner }
    public fn as_ref(&self) -> &T { &self.inner }
}

implement<T> FromRequest for Json<T>
    where T: JsonDeserialize<T>
{
    type Rejection = JsonExtractError;
    async fn from_request(req: &mut WeftRequest) -> Result<Json<T>, JsonExtractError> {
        let value = extract_json<T>(req, JsonExtractorConfig.default())?;
        Result.Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

默认配置接受 `application/json` 与 `application/*+json`，要求存在 Content-Type 请求头，并将请求体大小限制为 1 MiB。使用 `with_max_body_bytes` 设置不同的上限。当应当允许缺少该请求头时，使用 `relaxed_content_type()`。通过按值传递将配置传给 `extract_json<T>(req: &WeftRequest, cfg: JsonExtractorConfig)`。由于 `JsonExtractorConfig` 派生了 `Clone` 与 `Copy`，其设置可在多次请求之间复用。

```verum
mount core.net.weft.json_extractor.JsonExtractorConfig;

fn json_config() -> JsonExtractorConfig {
    JsonExtractorConfig.default().with_max_body_bytes(65536)
}
```

#### 实现 `JsonDeserialize<T>` {#implementing-jsondeserialize}

Weft 为 `Int`、`Float`、`Bool`、`Text`、`List<T>` 和 `Maybe<T>` 提供了实现。为应用类型实现该协议即可描述其 JSON 表示形式。该实现拥有输入树以及用于报告错误的路径的所有权。数组元素会获得诸如 `$[2]` 的路径。

此类型使用内置文本解码器。JSON 字符串将其文本移入标签。不同的 JSON 结构会在调用方提供的路径处返回错误。

```verum
mount core.encoding.json.JsonValue;
mount core.net.weft.json_extractor.{JsonDeserialize, JsonExtractError};

type Label is (Text);

implement JsonDeserialize<Label> for Label {
    fn from_json(value: JsonValue, path: Text) -> Result<Label, JsonExtractError> {
        let text = Text.from_json(value, path)?;
        Result.Ok(Label(text))
    }
}
```

#### `JsonExtractError` — 类型化拒绝 {#jsonextracterror-typed-rejection}

`JsonExtractError` 变体上的所有载荷字段均为 `public`，因此外部调用方可以直接进行模式匹配并检查诊断信息。`JsonExtractError` 实现了 `Display`、`Debug`、`PartialEq` 和 `Eq`：

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { public actual: Text }
    | PayloadTooLarge { public len: Int, public cap: Int }
    | InvalidUtf8 { public offset: Int }
    | ParseError { public json_err: JsonError }
    | ShapeMismatch { public reason: Text, public path: Text }
    | RefinementViolation { public reason: Text, public path: Text };
```

```verum
mount core.net.weft.handler.WeftRequest;
mount core.net.weft.json_extractor.{extract_json, JsonExtractError, JsonExtractorConfig};

fn describe_rejection(req: &WeftRequest) -> Text {
    match extract_json<Int>(req, JsonExtractorConfig.default()) {
        Result.Ok(v) => f"ok:{v}",
        Result.Err(JsonExtractError.WrongContentType { actual }) => f"wrong-type:{actual}",
        Result.Err(JsonExtractError.InvalidUtf8 { offset }) => f"bad-utf8:{offset}",
        Result.Err(JsonExtractError.ParseError { json_err }) => f"json:{json_err.line}:{json_err.column}",
        Result.Err(other) => f"{other}",
    }
}
```

`JsonExtractError.into_response(self) -> Response` 将每个变体渲染为带有默认 HTTP 状态码的 `text/plain; charset=utf-8` 响应：

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity**（请求在结构上已解析成功，但未满足精化谓词）

400 与 422 的区别十分重要：客户端应在修正结构后重试 400，但**不应**用相同数据重试 422。

## 处理器编写 — 典型形态 {#handler-authoring-typical-shape}

在处理器类型上实现 `Handler`，在 `handle` 内部运行提取器，并将所有拒绝结果转换为 HTTP `Response`：

```verum
mount core.net.http.Response;
mount core.net.weft.error.{IntoResponse, WeftError};
mount core.net.weft.handler.{Handler, WeftRequest, path_int};
mount core.net.weft.json_extractor.{JsonExtractorConfig, extract_json};
mount core.net.weft.response_ext.resp_text;

type UpdateScoreHandler is ();

implement Handler for UpdateScoreHandler {
    type Error = WeftError;

    async fn handle(&self, mut req: WeftRequest) -> Result<Response, WeftError> {
        let user_id = match path_int(&mut req, &"id") {
            Result.Ok(p) => p.into_inner(),
            Result.Err(rej) => return Result.Ok(rej.into_response()),
        };
        let score = match extract_json<Int>(&req, JsonExtractorConfig.default()) {
            Result.Ok(v) => v,
            Result.Err(err) => return Result.Ok(err.into_response()),
        };
        Result.Ok(resp_text(f"updated user {user_id} to {score}"))
    }
}
```

由于 `Handler.Error` 具有 `IntoResponse` 约束，处理器既可以使用默认的 `WeftError`，也可以定义实现了 `IntoResponse` 的领域错误类型。路由器与 `Next.from_handler` 会在 HTTP 边界处通过 `into_response()` 转换返回的错误。

## `ClosureHandler<F>` — 作为处理器的临时闭包 {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> ClosureHandler<F> {
    public fn new(f: F) -> ClosureHandler<F> {
        ClosureHandler { f: f }
    }
}

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

适用于处理器实现体为同步逻辑的测试与快速原型开发。生产环境处理器应直接在具名类型上实现 `Handler`，以支持异步实现体、自定义错误类型和可追踪性。

## 与主流框架的对比 {#comparison-with-mainstream-frameworks}

| 维度 | 主流 axum 风格 | Weft |
|---|---|---|
| 提取器机制 | 带元组处理器实现的 `FromRequest` trait | `FromRequest` 协议（`BodyBytes`、`BodyText`、`Json<T>`）加具名辅助函数（`path_text`、`path_int`、`query_*`、`extract_json`） |
| 精化类型化参数 | 自定义新类型（newtype）包装 | `PathRefinement<T>`（`refined_path_int`、`refined_path_text`）与 `JsonExtractError.RefinementViolation` |
| `Json<T>` 类型化错误 | 单一拒绝枚举 | 七个变体，分别映射至 400 / 413 / 415 / 422 状态码 |
| 精化违规返回 422 | 手动状态码映射 | 内置于 `JsonExtractError.into_response()` |
| 中间件延续 | 函数包装器 / `Next` 结构体 | 强制单次消费的仿射 `Next` 类型 |
| 依赖注入 | 提取器包装（`State<T>`、`Extension<T>`） | Verum 函数上的显式 `using [...]` 上下文子句 |

## 相关文档 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [路由器](./router)
- [精化类型化路由](./refined_routes)
- [错误模型](./error)
