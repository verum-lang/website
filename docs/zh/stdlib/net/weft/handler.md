---
sidebar_position: 3
title: Handler 与 FromRequest 提取器
description: 通过类型化提取器将 Verum 异步函数转换为 Service。PathParam<T>、QueryParam<T>、Json<T>、BodyText、BodyBytes — 处理器签名中的精化类型化解析。
locale: "zh"
canonicalId: "stdlib/net/weft/handler"
canonicalSha256: "fe1f7a90440b6d27"
slug: "/zh/docs/stdlib/net/weft/handler"
---

# `core.net.weft.handler` + `core.net.weft.json_extractor` {#core-net-weft-handler-core-net-weft-jsonextractor}

处理器层通过类型化提取器将异步函数适配为请求处理逻辑。

源码：`core/net/weft/handler.vr`、`core/net/weft/json_extractor.vr`。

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
    public fn path_param(&self, name: &Text) -> Maybe<&Text>
    public fn path_param_int(&self, name: &Text) -> Maybe<Int>
    public fn query_param(&self, name: &Text) -> Maybe<Text>     // 百分号解码
    public fn header(&self, name: &Text) -> Maybe<&Text>
    public fn body_text(&self) -> Text                            // UTF-8 有损解码
    public fn body_bytes(&self) -> &[Byte]
    public fn content_type(&self) -> Maybe<&Text>
    public fn to_http_request(&self, url: Text) -> HttpRequest    // 用于代理转发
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

从 `core.net.weft.handler` 中挂载 `Next`、`Middleware` 与 `catch_panic`。中间件可以立即返回响应，也可以将请求传递给 `next.call(req).await`。后者会消耗该延续（continuation）。对同一个值进行第二次调用属于类型错误。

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

每个提取器类型都实现 `FromRequest`。该协议是异步的——读取请求体的提取器可以 `await` 请求体缓冲区填满，而从服务中拉取数据的上下文提取器也可以发起 I/O 调用。

关联类型 `Rejection` 必须实现 `IntoResponse`。这样无需处理器作者编写样板代码即可将格式错误的请求转换为 HTTP 响应——框架会在遇到 `Err(rejection)` 时自动短路返回。

## 内置提取器 {#built-in-extractors}

### `PathParam<T>` {#pathparam}

```verum
public type PathParam<T> is { value: T };

implement<T> PathParam<T> {
    public fn into_inner(self) -> T { self.value }
}
```

用作处理器参数类型。目前按 `T` 单态化（`path_text` / `path_int`）是规范形式；调用点处的显式类型实参（`PathParam.parse<T>(...)`）尚待编译器增强。

```verum
public fn path_text(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Text>, ExtractRejection>;

public fn path_int(req: &mut WeftRequest, name: &Text)
    -> Result<PathParam<Int>, ExtractRejection>;
```

### `QueryParam<T>` {#queryparam}

相同形态，适用于查询字符串：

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

implement FromRequest for BodyBytes {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyBytes, ExtractRejection> {
        Ok(BodyBytes { inner: req.body.clone() })
    }
}
```

从历史上的较短名称重命名而来，以避免与 `List<Byte>` 的标准库别名发生冲突。代码生成变体表以简单类型名称为键，因此两个同名标准库类型会相互遮蔽。

### `BodyText` — UTF-8 请求体 {#bodytext-utf-8-body}

```verum
public type BodyText is { inner: Text };

implement FromRequest for BodyText {
    type Rejection = ExtractRejection;
    async fn from_request(req: &mut WeftRequest) -> Result<BodyText, ExtractRejection> {
        match Text.from_utf8(&req.body) {
            Ok(t)  => Ok(BodyText { inner: t }),
            Err(_) => Err(ExtractRejection.InvalidBody("non-UTF8 body")),
        }
    }
}
```

在框架边界处验证 UTF-8。处理器收到的是已确保解码完成的 `Text`。

### `Json<T>` — 类型化 JSON 请求体 {#json-typed-json-body}

Weft 按以下顺序检查每个请求：

1. **Content-Type 检查** — 默认接受 `application/json` 和 `application/*+json`，包括带有 `charset` 参数的媒体类型。缺少请求头会返回 `MissingContentType`。其他媒体类型会返回 `WrongContentType`。
2. **请求体大小上限** — 由调用方配置（默认 1 MiB）。超出上限返回 `Err(PayloadTooLarge { len, cap })`。
3. **UTF-8 验证** — 无效字节序列返回 `Err(InvalidUtf8 { offset })`。
4. **语法解析** — `core.encoding.json.parse`。错误返回 `Err(ParseError { json_err })`。
5. **类型导向物化** — 通过 `JsonDeserialize<T>` 协议调用 `T.from_json(value, path)`。精化类型违规会作为 `Err(RefinementViolation { reason, path })` 冒泡。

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
        Ok(Json { inner: value })
    }
}
```

#### `JsonExtractorConfig` {#jsonextractorconfig}

默认配置接受 `application/json` 与 `application/*+json`，要求存在 Content-Type 请求头，并将请求体大小限制为 1 MiB。使用 `with_max_body_bytes` 设置不同的上限。当应当允许缺少该请求头时，使用 `relaxed_content_type()`。通过按值传递将配置传给 `extract_json`。它的三项设置可在多次请求之间复制并复用。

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

```verum
public type JsonExtractError is
    | MissingContentType
    | WrongContentType { actual: Text }
    | PayloadTooLarge { len: Int, cap: Int }
    | InvalidUtf8 { offset: Int }
    | ParseError { json_err: JsonError }
    | ShapeMismatch { reason: Text, path: Text }
    | RefinementViolation { reason: Text, path: Text };
```

每个变体都有一个默认 HTTP 状态码：

- `MissingContentType / WrongContentType` -> 415 Unsupported Media Type
- `PayloadTooLarge` -> 413 Payload Too Large
- `InvalidUtf8 / ParseError / ShapeMismatch` -> 400 Bad Request
- `RefinementViolation` -> **422 Unprocessable Entity**（请求在结构上已解析成功，但未满足精化谓词）

400 与 422 的区别十分重要：客户端应在修正结构后重试 400，但**不应**用相同数据重试 422。

## 处理器编写 — 典型形态 {#handler-authoring-typical-shape}

```verum
async fn create_user(
    Json(input): Json<CreateUserInput>,    // 请求体提取器
    Ctx(db): Ctx<Database>,                // 依赖注入提取器（接入后）
) -> Result<Json<User>, ApiError>
    using [Database]                       // 上下文需求
{
    input.validate().map_err(ApiError.Validation)?;
    let id = db.save(input.into_user()).await
        .map_err(|e| ApiError.Internal(f"{e}"))?;
    Ok(Json { inner: User { id, ..input.into_user() } })
}
```

编译器承担了繁重的工作：

- `Json<CreateUserInput>` — `from_request` 执行五道检查门控。
- `Ctx<Database>` — 针对当前活跃的 `provide` 链执行上下文查找。
- `using [Database]` — `Database` 能力贯穿整个调用。
- `Result<Json<User>, ApiError>` — 成功结果序列化为 JSON，错误通过 `IntoResponse for ApiError` 处理。

如果你忘记声明 `using [Database]` 却尝试调用 `db.save(...)`，编译器会拒绝该代码。如果 `ApiError` 未实现 `IntoResponse`，框架就无法构造响应——同样会产生编译错误。

## `ClosureHandler<F>` — 作为处理器的临时闭包 {#closurehandler-ad-hoc-closures-as-handlers}

```verum
public type ClosureHandler<F> is { f: F };

implement<F> Handler for ClosureHandler<F>
    where F: fn(WeftRequest) -> Result<Response, WeftError>
{
    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        (self.f)(req)
    }
}
```

适用于测试与快速原型开发。生产环境处理器应当是具名函数，以便于追踪。

## 与主流框架的对比 {#comparison-with-mainstream-frameworks}

| 维度 | 主流 axum 风格 | Weft |
|---|---|---|
| 提取器机制 | 借助宏魔法的 `FromRequest` trait | `FromRequest` 协议加 `meta fn` |
| 精化类型化参数 | 运行时新类型（newtype） | 经 SMT 验证的 `where` 子句 |
| `Json<T>` 类型化错误 | 单一变体 `JsonRejection` | 七个变体，分别对应 400 / 413 / 415 / 422 |
| 精化违规返回 422 | 手动处理 | 自动处理 |
| 处理器签名派生 Service | 过程宏 | `meta fn Weft.handler(...)` |
| 计算属性类型化处理器 | 无 | `using [Database]` 与计算属性 |

## 相关文档 {#related-documentation}

- [Service / Layer / ServiceBuilder](./service)
- [路由器](./router)
- [精化类型化路由](./refined_routes)
- [错误模型](./error)
