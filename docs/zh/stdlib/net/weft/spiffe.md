---
sidebar_position: 11
title: SPIFFE 工作负载身份
description: 配置 Weft 的共享信任包来源，并解释 HTTP 凭据拒绝响应。
locale: "zh"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/zh/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` 和 `SpiffeAuthLayer.mtls(provider)` 用于包装 Weft 处理器。两个构造函数都会在 `Shared<P>` 内获取单个 `TrustBundleProvider` 的所有权。通过 `Layer.wrap` 从同一层构建的处理器会共享该提供者，因此可以就地刷新其信任包缓存。提供者必须实现 `TrustBundleProvider + Send + Sync + 'static`。

`core.net.weft.spiffe` 中的所有公开项也都会从伞形模块 `core.net.weft` 重新导出。

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## 请求处理 {#request-handling}

JWT 层读取 `authorization` 请求头并要求带有 `Bearer ` 前缀。mTLS 层读取在 `x-weft-client-cert` 中提供的证书文本；请将该文本视为未经验证的输入。

在两种模式下，当前的 Weft 验证函数（位于 `core/net/weft/spiffe.vr` 中的 `runtime_validate_jwt_svid` 和 `runtime_validate_x509_svid`）均采用失败关闭策略，只要存在信任包就会返回 `AuthRejection.InvalidCredential`。因此每个请求都会收到拒绝响应，而内部应用不会收到任何已认证的主体。当验证成功时，`SpiffeAuthHandler` 会在调用内部处理器之前，使用 `principal.spiffe_id().to_uri()` 写入 `x-weft-spiffe-id` 请求头。

| 输入 | 拒绝变体 | HTTP 状态码 | 响应体 |
|---|---|---|---|
| 缺少所需凭据 | `MissingCredential` | 401 | `missing credential` |
| JWT 请求头缺少 `Bearer ` 前缀 | `InvalidCredential` | 401 | `invalid credential` |
| 存在凭据，但缺少对应的信任包 | `UntrustedSource` | 403 | `untrusted issuer` |
| 存在凭据及匹配类型的信任包 | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` 映射为 HTTP 状态码 401 及响应体 `credential expired`。`AuthRejection` 公开了 `http_status(&self) -> Int` 与 `public_message(&self) -> Text`，并实现了 `IntoResponse`。

拒绝响应是一个完整的 HTTP 响应。`SpiffeAuthHandler<P, H>` 实现了 `Handler`，其关联错误类型 `Error` 仍保持为内部处理器的 `H.Error`。

## 信任包 {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

对于提供了预期格式凭据的每个请求，该层都会向提供者请求相应的信任包。提供者拥有其缓存、刷新策略以及任何后台刷新工作。`JwtBundle` 和 `X509Bundle` 声明在 `core.security.spiffe.svid` 中。

## 主体数据 {#principal-data}

`Principal` 是表示已验证 SPIFFE 身份的记录类型，提供以下访问器：

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` 按 `/` 分隔的片段逐段比较 `spiffe_id.to_uri()` 的 URI。`*` 匹配一个完整片段，且不跨越 `/`。在凭据验证成功之前，请求门控无法生成 `Principal`。

请参阅 [Weft 处理器契约](./handler) 和 [层组合](./service)。
