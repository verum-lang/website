---
sidebar_position: 2
title: "security（安全）"
description: "security 标准库 — 密码学原语、运行时分类标签、工作负载身份、密钥存储与区域隔离。"
status: partial
status_detail: "密码学原语（含 Argon2id 在内的 KDF、对称密码、AEAD、ECC、PQ、Halo2/STARK ZK）、JWT、COSE、OTP、WebAuthn（类型、COSE 密钥、认证器数据、证明、注册与端到端 Ed25519 认证）、安全标签、能力、密钥、区域、SPIFFE、X.509、TUF、Sigstore 以及常量时间/清零工具在 core-tests/security/* 中具有 partial 解释器覆盖；实时外部 KMS/OIDC 端点与原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/zh/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` 涵盖密码学构造、凭据、PKI、供应链验证、工作负载身份、密钥存储、运行时分类标签以及基于区域的隔离：

- **密码学构造** — 密钥派生函数 KDF（`core.security.kdf`：`hkdf` RFC 5869、`pbkdf2` RFC 8018、`argon2` RFC 9106 Argon2id）、对称密码（`cipher`：AES、ChaCha20）、带关联数据的认证加密 AEAD（`aead`：AES-GCM、ChaCha20-Poly1305）、椭圆曲线密码学（`ecc`：Ed25519、X25519、P-256、ECVRF、BLS12-381 配对）、RSA 签名与加密（`sig`、`encrypt`）、后量子密码学（`pq`：ML-KEM、ML-DSA、SPHINCS+）、混合公钥加密 HPKE（`hpke`：RFC 9180）以及零知识证明系统（`zk`：Halo2 + KZG10、STARK + FRI）。
- **高层认证与凭据原语** — JWT（`jwt`，RFC 7519/7515）、COSE（`cose`，RFC 9052）、TOTP/HOTP（`otp`，RFC 4226/6238）、采用 PHC 模块化格式的密码哈希（`password_hash`）、会话/CSRF/OTP 令牌（`token`）、WebAuthn/FIDO2（`webauthn`）、OIDC（`oidc`）以及 AWS 凭据（`aws_credentials`）。
- **完整性、PKI 与溯源** — Merkle 树（`merkle`，RFC 6962）、透明日志（`transparency_log`）、SLSA/DSSE/in-toto 溯源（`provenance`）、TUF（`tuf`）、Sigstore（`sigstore`）以及 X.509（`x509`）+ RFC 6125 服务器身份验证。
- **运行时分类标签**（`labels`）与显式流向比较。
- **工作负载身份**（`spiffe` — SPIFFE / SPIRE）。
- **密钥存储**（`secrets` — HashiCorp Vault、AWS Secrets Manager、GCP Secret Manager）。
- **基于区域的隔离**（`regions`）与运行时能力门控（`permission`）。

## 快速开始 {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## 选择安全子模块 {#choosing-a-security-submodule}

| 目标 | 子模块 | 指南 |
|---|---|---|
| 密钥派生或密码哈希 | `core.security.kdf.{hkdf, pbkdf2, argon2}`、`core.security.password_hash` | [`kdf`](./security/kdf) |
| 认证加密（AEAD） | `core.security.aead`（AES-GCM、ChaCha20-Poly1305）、`core.security.hpke` | [`aead`](./security/aead) |
| 数字签名与密钥交换 | `core.security.ecc`（Ed25519、X25519、P-256、BLS12-381）、`core.security.pq`（ML-KEM、ML-DSA） | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Web / API 令牌与认证 | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| 云密钥与工作负载身份 | `core.security.secrets.{vault, aws, gcp}`、`core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI、Merkle 日志与供应链 | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | 见下文 |
| 运行时标签、区域与权限 | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| 常量时间比较与内存清零 | `core.subtle.{constant_time, zeroize}`（Ring 1.5） | [`subtle`](./subtle) |

:::info{title="哈希、MAC、随机数与常量时间原语位于 Ring 1.5"}
字节级摘要、MAC、熵源以及常量时间/内存清零原语**不**位于 `core.security` 下。它们位于其下方的 Ring 1.5 层，以便更底层（`core.collections`、`core.encoding`、`core.storage`）无需依赖安全栈即可使用：

- [`core.hash`](/zh/docs/stdlib/hash) — 校验和、快速非密码学哈希、SHA-2 / SHA-3 / BLAKE3、传统 SHA-1
- [`core.mac`](/zh/docs/stdlib/mac) — HMAC-SHA-2 与 Poly1305
- [`core.random`](/zh/docs/stdlib/random) — 安全密码学伪随机数生成器 CSPRNG（`core.random.secure`）与确定性 PRNG（`core.random.deterministic`）
- [`core.subtle`](/zh/docs/stdlib/subtle) — 常量时间比较与易失性内存清零

为方便使用，`core.security` 重新导出了部分高频类型（`Sha256`、`Blake3`、`HmacSha256`、`constant_time_eq`），但它们的规范归属是上述 Ring 1.5 模块。
:::

要了解完整版图与架构背景，请先阅读 **[安全总览](/zh/docs/stdlib/security/overview)**。

## 证书身份、路径与吊销 {#certificate-identity-paths-and-revocation}

`parse_certificate` 保留证书字节、已签名的 TBSCertificate 以及签名。克隆 `X509Certificate` 会共享其不可变的解析结果。`verify_server_identity` 将 DNS 名称与 DNS 使用者备用名称（SAN）匹配，并将 IP 字面量与 IP 条目匹配。包含 IP 地址的 DNS 条目无法满足 IP 引用。

`build_paths` 返回以所提供信任库中的锚点结尾的候选证书链。调用方必须自行验证所选证书链。`build_ocsp_request` 对叶证书序列号以及颁发者编码后的主体名称和公钥位串的哈希进行编码。OCSP 与 CRL 响应解析器当前均返回错误，因此严格失败（hard-fail）的吊销检查无法从获取到的响应中确立有效状态。受损的 CRL 缓存锁会返回 `CrlOperationError.CachePoisoned`。

WebAuthn packed 与 FIDO U2F 认证会按格式规定使用凭据或叶认证证书来验证签名。调用方需根据其配置的信任根检查认证证书链。Apple 认证由于不支持其证书随机数（nonce）和凭据密钥绑定，会返回 `WebAuthnError.InvalidAttestation`。

`core.security.x509.SpkiRsaPublicKey` 表示从 SubjectPublicKeyInfo 解码得到的 RSA 分量。签名验证器则接收单独的 `core.security.sig.rsa.RsaPublicKey` 类型。

## X.509 对象标识符 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` 存储一组有序的 `UInt32` 弧（arc）值。`Oid.from` 会复制传入的切片。它实现了 `Clone`、`PartialEq`、`Eq`、`Hash`、`Display` 和 `Debug`；相等性比较完整序列，而 `Hash` 使用规范的 `List` 哈希，包含序列长度和每个弧值。分别分配但具有相同弧值的标识符在比较时相等，并向哈希器传入相同的值。泛型函数可以约束要求这些协议。

## 溯源值相等性 {#provenance-value-equality}

`ResourceDescriptor`、`BuildDefinition`、`Builder`、`RunDetails` 和 `SlsaProvenance` 均实现了 `PartialEq`。它们对注解和构建参数使用 JSON 值相等性进行判断。

## TUF 角色签名 {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` 会根据 `RoleDef` 和受信任密钥映射检查信封中 `signed` 成员的规范字节。每个已授权的密钥标识符在验证成功后仅计入一次。重复签名及角色之外的密钥不会增加计数。对于低于 1 的阈值，`RoleDef.new(keyids, threshold)` 会返回 `Maybe.None`。当某个角色签名数不足时，`InsufficientSignatures` 会报告已验证计数和所需阈值。

Verum TUF 配置文件使用 RFC 8785 JSON 规范化方案（JCS）。`verify_one_signature` 支持四种纯 Verum 签名方案：

- `ed25519` — 32 字节公钥（十六进制或 PEM `PUBLIC KEY` SubjectPublicKeyInfo）与 64 字节十六进制签名，通过 `core.security.ecc.ed25519.Ed25519` 验证。
- `ecdsa-sha2-nistp256` — P-256 公钥（十六进制或 PEM `PUBLIC KEY` SubjectPublicKeyInfo）与十六进制 DER 签名，通过 `core.security.ecc.p256.P256` 验证。
- `rsassa-pkcs1v15-sha256` 与 `rsassa-pss-sha256` — 模数至少为 2048 位的 RSA PEM `PUBLIC KEY`（SubjectPublicKeyInfo）与十六进制签名（PSS 使用 SHA-256 作为 MGF1 哈希函数，盐长度为 32 字节）。

未识别的方案名称返回 `UnsupportedScheme`，密钥类型与方案不匹配的组合返回 `MalformedKey`。

较底层的 `core.security.sig.rsa` 函数支持使用 SHA-256、SHA-384 或 SHA-512 验证 PKCS#1 v1.5 和 PSS。`verify_pkcs1_v15` 和 `verify_pss` 接收消息字节；其对应的 `_prehashed` 函数接收与所选哈希长度完全匹配的摘要。两个 PSS 函数均接收显式的盐长度。详见[角色验证](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)与 [RSA 验证](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr)。

## 本地 TUF 仓库 {#local-tuf-repositories}

`TufKey` 通过 `PartialEq` 比较其密钥类型、方案以及 JSON 密钥材料。

`core.security.tuf.repository.LocalRepository` 通过 `core.io.file.read_async` 读取元数据和目标文件。在任一快照模式下，请求根版本 2 都会读取 `metadata/2.root.json`。时间戳始终使用 `metadata/timestamp.json`。在一致快照（consistent-snapshot）模式下，请求的版本还会作为前缀添加到快照、目标和委托元数据的文件名中。`compose_metadata_url` 对 HTTP 仓库遵循相同的命名规则。两种传输方式都会对所请求的角色或目标应用大小限制。

操作系统的 `NotFound` 错误对于元数据会转换为 `RepoError.NotFound`，对于目标文件则转换为 `RepoError.TargetNotFound`。其他文件错误保持为 `RepoError.IoFailure`；权限错误和路径解析失败不会被报告为内容缺失。这些方法不需要文件系统上下文。

将内容固定（content-pinned）的 `root.json` 信封传给 `parse_root_public`，再将得到的根对象传给 `trusted_state_new`。`rotate_root(&mut state, bytes)` 在使用前一个根的角色和拟议新根的角色验证签名载荷后，仅接受紧邻的下一个根版本。失败时，`state.root_version()` 仍继续返回前一个版本。

`update(&mut state, &repository).await` 会认证时间戳、快照和顶层目标元数据。`download_target(&state, &repository, &path)` 会按需获取匹配的委托元数据。每个父角色为其子角色提供授权密钥、签名阈值及路径限制。路径可以匹配已签名的 glob 模式或其 UTF-8 字节的 SHA-256 前缀。客户端在返回目标字节前会检查已下载目标的长度和声明的哈希值。

对于离线查找，`cache_delegated_targets` 会根据受信任快照及其指定的父角色验证已签名的委托信封。`lookup_target` 使用状态中已有的已验证元数据。仓库实现对于缺失的元数据修订版本可返回 `RepoError.NotFound { role, version }`。

对于一致快照，`LocalRepository.fetch_target` 和 `compose_target_url` 都会将传入的哈希前置到目标文件的基础文件名中。例如，逻辑路径 `bin/café` 会变为 `bin/<hash>.café`。当禁用一致快照或未提供哈希时，路径保持为 `bin/café`。

`repo_cache_insert` 存储字节列表及其插入时间。`repo_cache_lookup` 在条目处于其 TTL 范围内（含过期那一秒）时返回一份独立副本。在过期后读取、在插入时间戳之前读取或从受损锁读取均会产生 `Maybe.None`。第一个从受损缓存中恢复的写入者会用新条目替换其内容。

源码：[`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr)（仓库、URL 组合与 `RepoCache`）以及 [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr)（`parse_root_public`、`trusted_state_new`、`rotate_root`、`update`、`download_target`、`cache_delegated_targets` 与 `lookup_target`；直接从 `core.security.tuf.client` 导入（`mount`）`parse_root_public`、`rotate_root` 与 `cache_delegated_targets`）。

## 凭据、OIDC 与透明日志 {#credentials-oidc-transparency-log}

三个高层安全模块在 `core.storage`、`core.cog` 与 `core.security` 之间共享凭据管理、联邦身份验证与只追加可审计性：

| 模块 | 职责 | 核心公开接口 |
|---|---|---|
| `core.security.aws_credentials` | 由 `core.security.secrets.aws` 与 `core.storage.s3.signing` 共享的 AWS IAM / STS 凭据材料单一权威实现（Ring 5） | `AwsCredentials.new`、`.with_session_token`、`.access_key_id`；`Debug` 始终输出 `AwsCredentials([redacted])` |
| `core.security.oidc` | OpenID Connect 服务发现（`/.well-known/openid-configuration`）、带 TTL 缓存的 JWKS 获取以及 RFC 8725 JWT 验证（Ring 5.5） | `OidcProviderConfig`、`DiscoveryError`、`Jwks`、`decode_jwks`、`jwks_lookup`、`JwksCache`、`jwks_cache_new`、`OidcAudience`、`OidcVerifyOptions`、`verify_options_default`、`OidcVerifier`、`well_known_issuer`、`ISSUER_GITHUB_ACTIONS`、`ISSUER_GITLAB_CI`、`ISSUER_SIGSTORE_PUBLIC`、`ISSUER_GOOGLE`、`ISSUER_BUILDKITE`、`ISSUER_CIRCLECI` |
| `core.security.transparency_log` | 符合 RFC 6962 / RFC 9162 的按分片寻址（tile-addressed）只追加透明日志，支持 Ed25519 `SignedTreeHead` 承诺与一致性证明（Ring 5.5） | `TILE_SIZE`（256）、`LogLeaf`、`SignedTreeHead`、`TileCoord`、`Tile`、`LogError`、`TransparencyLog`、`new`、`append`、`sign_current_tree_head`、`verify_sth`、`inclusion_proof`、`verify_inclusion`、`consistency_proof`、`verify_consistency`、`tiles_for_inclusion`、`tile_at`、`canonical_sth_message` |
| `core.security.sigstore` | 面向 Rekor v2、Fulcio CSR 证书、DSSE 捆绑包与 OIDC 身份绑定的无密钥代码签名及验证 | `SigstoreBundle`、`SigstoreTrustRoot`、`ExpectedIdentity`、`IdentityMatcher`、`RekorClientConfig`、`FulcioClientConfig`、`TrustedCheckpoint`、`verify_bundle`、`submit_entry`、`request_signing_cert`、`verify_inclusion_proof` |
| `core.security.webauthn` | 服务端 WebAuthn Level 3 / FIDO2 CTAP2 依赖方注册与认证流程，支持 COSE_Key（Ed25519、EC2、RSA）与证明（attestation）检查 | `AuthenticatorData`、`AttestationObject`、`CredentialPublicKey`、`RegistrationOptions`、`AuthenticationOptions`、`VerifiedCredential`、`AuthenticationResult`、`WebAuthnError`、`decode_cose_key`、`parse_authenticator_data`、`verify_registration`、`verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // 由 Secrets Manager 与 S3 SigV4 共享的已脱敏 AWS 凭据容器。
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // 用于可信发布的 OIDC 验证器选项（精确匹配颁发者与受众；
    // OidcAudience 提供 Single(Text) 与 OneOf(Set<Text>)）。
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // X.509 OID 值相等性与哈希。
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## 快速链接 {#quick-links}

### 基础原语（Ring 1.5 — 位于 `core.security` 之外） {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/zh/docs/stdlib/hash) — SHA-256/384/512、SHA-3/SHAKE、BLAKE3、CRC-32/32C、FNV、XXH64、MurmurHash3（32 位 + 128 位）、传统 SHA-1
- [`core.mac`](/zh/docs/stdlib/mac) — HMAC-SHA-2 系列 + Poly1305
- [`core.random`](/zh/docs/stdlib/random) — OS CSPRNG（`core.random.secure`）+ 确定性 PRNG（`core.random.deterministic`）
- [`core.subtle`](/zh/docs/stdlib/subtle) — 常量时间比较（`constant_time`）+ 易失性内存清零（`zeroize`）

### `core.security` 中的密码学构造 {#cryptographic-constructions-in-core-security}

- [`kdf`](/zh/docs/stdlib/security/kdf) — `hkdf`（RFC 5869）、`pbkdf2`（RFC 8018 HMAC-SHA256/384/512）与 `argon2`（RFC 9106 Argon2id，附带 OWASP 2024 配置档与 PHC 格式化）
- [`cipher`](/zh/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/zh/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/zh/docs/stdlib/security/ecc) — Ed25519、X25519 ECDH、P-256、ECVRF（RFC 9381）、BLS12-381 配对 + 门限签名
- [`pq`](/zh/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ 后量子密码
- [`zk`](/zh/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381）+ STARK + FRI（抗量子安全）
- `hpke` — RFC 9180 混合公钥加密（Base 模式：DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305）— ECH、MLS、Privacy Pass 背后的原语
- `sig` / `encrypt` — RSA PKCS#1 v1.5 / PSS 签名验证与 RSA-OAEP 加密，用于传统系统互操作

### 令牌 / 凭据原语 {#token-credential-primitives}

- `jwt` — JSON Web Tokens（RFC 7519 + 7515），支持 HS256/384/512 和 EdDSA；拒绝 `alg:none`，通过带类型的 `JwtKey` 阻止算法混淆，采用常量时间签名比较
- `cose` — CBOR 对象签名与加密（RFC 9052）；Sign1（EdDSA）+ Mac0（HS256/384/512）— WebAuthn 通行密钥、CWT、mDoc 背后的格式
- `webauthn` — FIDO2 / WebAuthn Level 2 依赖方验证（`types`、`cose_key`、`authenticator_data`、`attestation`、`register`、`authenticate`），支持 COSE 密钥解码、CBOR 证明解析、`rpIdHash`/UP/UV/signCount 校验以及 Ed25519/ECDSA/RSA 断言验证
- `otp` — HOTP（RFC 4226）+ TOTP（RFC 6238）；拒绝采样均匀分布、±窗口防漂移验证、`otpauth://` 配置 URI
- `password_hash` — 采用 PBKDF2-HMAC-SHA256 后端的 PHC 模块化格式；10 万次迭代下限、常量时间验证
- `token` — 由 CSPRNG 支持的会话/CSRF/OTP 令牌（URL 安全 base64、十六进制、数字），具备 128 位熵下限
- `merkle` — RFC 6962 CT 风格 Merkle 树；支持奇叶提升的包含性证明（防范 CVE-2012-2459）

`password_hash`、`otp` 与 `token` 通过由操作系统 CSPRNG 支撑的 `core.random.secure`（`fill_secure` / `fill_secure_array`）获取新鲜的盐值、密钥与随机字节。

### 身份、密钥与策略 {#identity-secrets-policy}

- [`spiffe`](/zh/docs/stdlib/security/spiffe) — 工作负载身份
- [`secrets`](/zh/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/zh/docs/stdlib/security/labels) — 运行时标签与流向比较
- [`regions`](/zh/docs/stdlib/security/regions) — 基于区域的隔离
- [`capabilities`](/zh/docs/stdlib/security/capabilities) — 能力限制与注解局限

## 从哪里开始 {#where-to-start}

- **刚接触密码学？** 请先阅读[总览](/zh/docs/stdlib/security/overview)以了解架构背景和威胁模型，然后按需参考具体原语的快速上手指南。
- **正在构建 TLS / QUIC？** 你将用到 [`aead`](/zh/docs/stdlib/security/aead)、[`kdf`](/zh/docs/stdlib/security/kdf)、[`ecc`](/zh/docs/stdlib/security/ecc) 和 [`pq`](/zh/docs/stdlib/security/pq)。大多数 TLS 工作都在 [`core.net.tls`](/zh/docs/stdlib/net) 内部完成，它以这些模块作为底层原语。
- **正在处理个人身份信息 (PII) / 受监管数据？** [`labels`](/zh/docs/stdlib/security/labels) 描述了运行时标签及其限制。你的应用程序必须在日志、响应和其他输出边界处自行强制执行策略。
- **正在 Kubernetes 中运行？** [`spiffe`](/zh/docs/stdlib/security/spiffe) 通过 SPIRE 为你提供工作负载身份；[`secrets`](/zh/docs/stdlib/security/secrets) 为你提供 Vault / 云密钥。

## 相关指南 {#related-guides}

- [安全实践者指南](/zh/docs/guides/security) — Verum 通过构造防止的问题，以及需要程序员遵循规范的方面。
