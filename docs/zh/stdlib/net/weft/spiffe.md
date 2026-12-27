---
sidebar_position: 11
title: "SPIFFE 工作负载身份"
description: "配置 Weft 的 TrustBundleProvider、SpiffeAuthLayer、纯 Verum JWT-SVID 与 X.509-SVID 验证器、HTTP 凭据拒绝响应，并检查 Principal 匹配语义。"
status: unverified
status_detail: "SpiffeAuthLayer、TrustBundleProvider、Principal、AuthRejection 以及纯 Verum JWT-SVID 和 X.509-SVID 密码学验证器（validate_jwt_svid、validate_jwt_svid_at、validate_x509_svid、validate_x509_svid_at）已在 core.net.weft.spiffe 中实现；INVENTORY.md 中尚无专用一致性状态行。"
locale: "zh"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/zh/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` 通过 `SpiffeAuthLayer<P>` 与 `TrustBundleProvider` 将 SPIFFE 工作负载身份集成到 Weft 中间件管线中，底层由面向 JWT-SVID（`validate_jwt_svid` / `validate_jwt_svid_at`）与 X.509-SVID（`validate_x509_svid` / `validate_x509_svid_at`）凭据的 Ring-5 纯 Verum 密码学验证器提供支持。所有公开项均从 `core.net.weft` 伞形模块重导出。

## 快速开始 {#quick-start}

解析一个 SPIFFE 工作负载标识符，并检查 `AuthMode` 与 `AuthRejection` 变体：

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## 核心类型 {#core-types}

```verum
// 实现 `Copy` 与 `Clone`。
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

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` 与 `SpiffeAuthLayer.mtls(provider)` 要求 `P: TrustBundleProvider + Send + Sync + 'static`，在 `Shared<P>` 内获取单个提供者的所有权，并将处理器包装为 `SpiffeAuthHandler<P, H>`。通过 `ServiceBuilder.layer(&auth)` 包装处理器会共享同一提供者句柄，从而可就地刷新信任包。
- `JwtBundle` 与 `X509Bundle` 来自 `core.security.spiffe.svid`。

## 密码学 SVID 验证器 {#cryptographic-svid-validators}

两种中间件模式均委托给纯 Verum Ring-5 验证器，这些验证器也可在应用代码或确定性单元测试中直接调用：

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` 与 `validate_x509_svid` 会对照当前挂钟纪元时间（`core.time.system_time.epoch_seconds()`）评估过期状态。对应的 `*_at` 版本则接受显式的 Unix 时间戳（`now_unix: Int`），以实现不依赖时钟的确定性验证。

### JWT-SVID 验证（`validate_jwt_svid` / `validate_jwt_svid_at`） {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **头部与算法强制检查**：通过 `core.security.jwt.decode_header_only` 解码 JWS 受保护头部，拒绝 `alg=none`（`JwtError.AlgNone`）、对称 HMAC 以及所有非 EdDSA 算法，仅接受 `JwtAlgorithm.EdDSA`。
2. **RFC 7517 Ed25519 JWKS 解析**：使用严格 JSON 解码（`core.encoding.json.decode_bytes_strict`，上限 1 MiB）解析 `bundle.jwks()`，提取 `"kty": "OKP"` / `"crv": "Ed25519"` 公钥（遵循可选的 `"alg": "EdDSA"` 与 `"use": "sig"`，校验规范的 43 字符无填充 base64url 编码 32 字节 `"x"` 公钥材料，并拒绝重复的 `"kid"` 条目或任何包含私钥字段 `"d"` 的 JWK）。密钥选择会匹配头部的 `kid`，或在单密钥信任包中回退到唯一密钥；格式错误的信任包、未知 `kid` 或存在歧义的多密钥查找会返回 `AuthRejection.UntrustedSource`。
3. **EdDSA 签名与时间验证**：通过 `core.security.jwt.verify_compact` 配合 `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)`（对 `exp` 与 `nbf` 允许 60 秒时钟偏差宽限）对紧凑 JWS 进行密码学验证。
4. **强制 SPIFFE 声明与信任域绑定**：要求存在数值型 `exp` 声明（已过期令牌将以 `AuthRejection.Expired` 拒绝）以及可通过 `SpiffeId.parse` 解析的字符串 `sub` 声明。验证 `spiffe_id.is_member_of(bundle.trust_domain())`，若信任域不匹配则返回 `AuthRejection.UntrustedSource`。
5. **Principal 构造**：将字符串、整数和布尔型顶层 JWT 声明复制到 `Principal.claims`（`Map<Text, Text>`，首次出现的键优先），并根据距离 `exp` 的剩余生存期设置 `Principal.expires_at`。

### X.509-SVID 验证（`validate_x509_svid` / `validate_x509_svid_at`） {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **PEM 链与 DER 解码**：通过 `Certificate.from_pem_chain(cert_pem)` 从 PEM 解码叶子证书及可选的中间证书，并使用 `core.security.x509.certificate.parse_certificate` 解析每张证书。
2. **SPIFFE 叶子证书检查**：拒绝任何带有 `BasicConstraints cA=TRUE`（`leaf.is_ca()`）的叶子证书，要求满足 `leaf.allows_client_auth()`（未设置 EKU 或允许 `clientAuth` / `anyExtendedKeyUsage`），并要求 `leaf.uri_sans()` 包含**恰好一个**可解析为属于 `bundle.trust_domain()` 的 `SpiffeId` 的 URI SAN（信任域不匹配时返回 `AuthRejection.UntrustedSource`）。
3. **RFC 5280 §6.1 路径构建与校验**：将 `bundle.cas()` 加载到 `core.security.x509.trust_store.TrustStore`，使用 `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` 构建候选证书链，并运行 `core.security.x509.path_validation.validate_path`（`input_default(chain, now_unix)`）以校验签名、有效期区间、颁发者/主题 DN 链式关系、CA/keyCertSign/pathLen 限制、名称约束及关键扩展。若无候选路径通过校验，任何 `PathError.Expired` 会映射为 `AuthRejection.Expired`，其他校验错误则映射为 `AuthRejection.InvalidCredential`。
4. **Principal 构造**：从 `leaf.validity_unix_bounds()`（`notAfter`）派生 `expires_at`，并使用 `"spiffe.trust_domain"` 与 `"spiffe.path"` 填充 `Principal.claims`。

## 请求处理与 HTTP 拒绝映射 {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**：读取 `authorization` 请求头，要求带有 `Bearer ` 前缀，并对照 `provider.jwt_bundle()` 调用 `validate_jwt_svid`。
- **`AuthMode.Mtls`**：从 `x-weft-client-cert` 读取 PEM 证书链，并对照 `provider.x509_bundle()` 调用 `validate_x509_svid`（除非该请求头完全由受信任的 TLS 终结器剥离并填充，否则应将其视为未经验证的输入）。
- 校验成功时，`SpiffeAuthHandler` 在调用内部处理器之前，会用 `principal.spiffe_id().to_uri()` 标记 `x-weft-spiffe-id`。
- 拒绝时，`SpiffeAuthHandler<P, H>` 返回一个完整的 HTTP `Response`（保留 `Handler.Error = H.Error`）：

| 请求条件 | `AuthRejection` 变体 | HTTP 状态码 | 响应体 |
| --- | --- | :---: | --- |
| 缺少必需请求头 | `MissingCredential` | `401` | `missing credential` |
| JWT 请求头缺少 `Bearer ` 前缀、使用 `alg=none` 或不支持的算法、EdDSA 验证失败，或缺少/畸形 `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| X.509 PEM/DER 畸形、叶子证书包含 `cA=TRUE`、EKU 禁止 `clientAuth`、URI SAN 数量不为 1 或 SPIFFE ID 无效，或 RFC 5280 §6.1 路径校验失败 | `InvalidCredential` | `401` | `invalid credential` |
| 已过期的 JWT-SVID（`exp` 超出 60 秒宽限）或已过期的 X.509-SVID 证书链 | `Expired` | `401` | `credential expired` |
| 信任包缺失/畸形、JWK `kid` 未知/存在歧义、无法连接到信任包 CA 的 X.509 路径，或 SPIFFE ID 不属于 `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` 暴露了 `http_status(&self) -> Int`、`public_message(&self) -> Text`，并实现了 `IntoResponse`。

## `Principal` 检查 {#principal-inspection}

`Principal` 表示已验证的 SPIFFE 身份，暴露以下方法：

| 方法 | 签名 | 语义 |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | 借用已解析的 SPIFFE ID |
| `expires_at` | `expires_at(&self) -> Instant` | 返回凭据过期时间戳 |
| `claims` | `claims(&self) -> &Map<Text, Text>` | 借用已验证的 JWT/SVID 声明 |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | 逐段（以 `/` 分隔）比较 `spiffe_id.to_uri()`；`*` 匹配单个完整段，不跨 `/` |

## 完整中间件示例 {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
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

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## 另请参阅 {#see-also}

- [`core.security.spiffe`](/zh/docs/stdlib/security/spiffe) — `SpiffeId`、`X509Svid`、`JwtSvid`、信任包以及 `X509Certificate.{allows_client_auth, uri_sans}` 辅助函数。
- [Handler 与 FromRequest 提取器](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [错误模型](./error)
