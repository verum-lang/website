---
sidebar_position: 11
title: "SPIFFE 工作负载身份"
description: "配置 Weft 的 TrustBundleProvider 与 SpiffeAuthLayer，解释 HTTP 凭据拒绝响应，并检查 Principal 匹配语义。"
status: unverified
status_detail: "SpiffeAuthLayer、TrustBundleProvider、Principal 与 AuthRejection 已在 core.net.weft.spiffe 中实现；SVID 密码学验证目前采用失败关闭策略以待验证器集成，且 INVENTORY.md 中尚无专用一致性状态行。"
locale: "zh"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/zh/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` 通过 `SpiffeAuthLayer<P>` 与 `TrustBundleProvider` 将 SPIFFE 工作负载身份集成到 Weft 中间件管线中。所有公开项均从 `core.net.weft` 伞形模块重导出。

:::warning{title="当前失败关闭的 SVID 校验限制"}
两个运行时校验入口（位于 `core/net/weft/spiffe.vr` 中的 `runtime_validate_jwt_svid` 与 `runtime_validate_x509_svid`）目前均**失败关闭**（fail closed）：只要存在匹配的信任包，就会返回 `AuthRejection.InvalidCredential`。因此，在接入密码学 SVID 验证之前，`SpiffeAuthLayer` 当前会以 HTTP 401（或未加载信任包时以 403）拒绝每一个请求，内部处理器不会收到任何已认证的 `Principal`。
:::

## 核心类型 {#core-types}

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

- `SpiffeAuthLayer.jwt(provider)` 与 `SpiffeAuthLayer.mtls(provider)` 在 `Shared<P>` 内获取单个 `TrustBundleProvider` 的所有权。通过 `ServiceBuilder.layer(&auth)` 包装处理器会共享同一提供者句柄，从而可就地刷新信任包。
- `JwtBundle` 与 `X509Bundle` 来自 `core.security.spiffe.svid`。

## 请求处理与 HTTP 拒绝映射 {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**：读取 `authorization` 请求头并要求带有 `Bearer ` 前缀。
- **`AuthMode.Mtls`**：从 `x-weft-client-cert` 读取对端证书文本（除非该请求头完全由受信任的 TLS 终结器剥离并填充，否则应将其视为未经验证的输入）。
- 校验成功时，`SpiffeAuthHandler` 在调用内部处理器之前，会用 `principal.spiffe_id().to_uri()` 标记 `x-weft-spiffe-id`。
- 拒绝时，`SpiffeAuthHandler<P, H>` 返回一个完整的 HTTP `Response`（保留 `Handler.Error = H.Error`）：

| 请求条件 | `AuthRejection` 变体 | HTTP 状态码 | 响应体 |
| --- | --- | :---: | --- |
| 缺少必需请求头 | `MissingCredential` | `401` | `missing credential` |
| JWT 请求头缺少 `Bearer ` 前缀 | `InvalidCredential` | `401` | `invalid credential` |
| 存在凭据，但缺少匹配的信任包 | `UntrustedSource` | `403` | `untrusted issuer` |
| 存在凭据且存在匹配的信任包（当前失败关闭路径） | `InvalidCredential` | `401` | `invalid credential` |
| 已过期的 SVID | `Expired` | `401` | `credential expired` |

`AuthRejection` 暴露了 `http_status(&self) -> Int`、`public_message(&self) -> Text`，并实现了 `IntoResponse`。

## `Principal` 检查 {#principal-inspection}

`Principal` 表示已验证的 SPIFFE 身份，暴露以下方法：

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | 借用已解析的 SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | 返回凭据过期时间戳 |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 借用已验证的 JWT/SVID 声明 |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | 逐段（以 `/` 分隔）比较 `spiffe_id.to_uri()`；`*` 匹配单个完整段，不跨 `/` |

## 完整服务端示例 {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## 另请参阅 {#see-also}

- [Handler 与 FromRequest 提取器](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [错误模型](./error)
