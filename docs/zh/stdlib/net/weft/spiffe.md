---
sidebar_position: 11
title: SPIFFE 工作负载身份
description: 配置 Weft 的共享信任包来源，并解释 HTTP 凭据拒绝响应。
locale: "zh"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "78932b14881289a0"
slug: "/zh/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` 和 `SpiffeAuthLayer.mtls(provider)` 用于包装 Weft 处理器。两个构造函数都会获取单个 `TrustBundleProvider` 的所有权。由同一层构建的处理器会共享该提供者，因此可以就地刷新其信任包缓存。提供者必须实现 `Send` 和 `Sync` 并满足 `'static`。

## 请求处理 {#request-handling}

JWT 层读取 `authorization` 请求头。mTLS 层读取在 `x-weft-client-cert` 中提供的证书文本。请将该文本视为未经验证的输入。在两种模式下，只要存在信任包，Weft 验证函数就会返回 `InvalidCredential`。因此每个请求都会收到拒绝响应，而内部应用不会收到任何已认证的主体。这两个验证函数定义在 `core/net/weft/spiffe.vr` 中。

| 输入 | HTTP 状态码 | 响应体 |
|---|---|---|
| 缺少所需凭据 | 401 | `missing credential` |
| JWT 请求头缺少 `Bearer ` 前缀 | 401 | `invalid credential` |
| 存在凭据，但缺少对应的信任包 | 403 | `untrusted issuer` |
| 存在凭据及匹配类型的信任包 | 401 | `invalid credential` |

拒绝响应是一个完整的 HTTP 响应。被包装处理器的 `Error` 类型仍然是内部处理器的关联错误类型。

## 信任包 {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

对于提供了预期格式凭据的每个请求，该层都会向提供者请求相应的信任包。提供者拥有其缓存、刷新策略以及任何后台工作。`JwtBundle` 和 `X509Bundle` 声明在 `core.security.spiffe.svid` 中。

## 主体数据 {#principal-data}

`Principal` 是一个记录类型，带有用于访问 SPIFFE 标识符、过期时刻以及声明映射的访问器。`Principal.matches(pattern)` 按片段逐段比较 URI。`*` 匹配一个完整片段。在凭据验证成功之前，请求门控无法生成此记录。

请参阅 [Weft 处理器契约](./handler) 和 [层组合](./service)。
