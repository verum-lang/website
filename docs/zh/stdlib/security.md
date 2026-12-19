---
sidebar_position: 2
title: "security（安全）"
description: 安全标准库——密码学原语、运行时分类标签、工作负载身份、密钥管理与区域隔离。
status: regression-only
locale: "zh"
canonicalId: "stdlib/security"
canonicalSha256: "984b720c8316b7be"
slug: "/zh/docs/stdlib/security"
---

# `core.security` {#core-security}

Verum 的安全标准库是一个整合的子树，涵盖以下内容：

- **密码学原语**——哈希算法（SHA-2 系列 + BLAKE3 + 非密码学 CRC-32/32C/XXH64/MurmurHash3）、MAC、KDF（HKDF +
  PBKDF2）、对称密码、AEAD、椭圆曲线密码（Ed25519、X25519、P-256、ECVRF、BLS12-381 配对）、后量子密码（ML-KEM、ML-DSA、SPHINCS+）、HPKE（RFC
  9180）、零知识证明系统（Halo2 + KZG10、STARK + FRI）。
- **高层认证原语**——JWT（RFC 7519/7515）、COSE（RFC 9052）、TOTP/HOTP（RFC 4226/6238）、采用 PHC 模块化格式的密码哈希、基于
  CSPRNG 的会话/CSRF/OTP 令牌。
- **完整性与溯源**——Merkle 树（RFC 6962 CT 风格）、X.509 与 RFC 6125 服务器身份验证器。
- **运行时分类标签**及显式信息流比较。
- **工作负载身份**（SPIFFE / SPIRE）。
- **密钥存储**（HashiCorp Vault、AWS Secrets Manager、GCP Secret Manager）。
- **基于区域的隔离**——零开销 `&'r T` 引用。

有关完整映射与架构背景，请从 **[安全概览](/zh/docs/stdlib/security/overview)** 开始阅读。

## 证书身份、路径与吊销 {#certificate-identity-paths-and-revocation}

`parse_certificate` 保留证书字节、已签名的 TBSCertificate 以及签名。克隆
`X509Certificate` 会共享其不可变的解析结果。`verify_server_identity` 将 DNS
名称与主题备用名称（SAN）中的 DNS 条目匹配，并将 IP 字面量与 IP 条目匹配。包含 IP
地址的 DNS 条目无法满足 IP 引用匹配。

`build_paths` 返回以所提供信任库中某个锚点结尾的候选证书链。调用方必须验证所选证书链。`build_ocsp_request`
编码叶证书序列号以及颁发者编码后的主题名称与公钥位串的哈希值。OCSP 与 CRL
响应解析器目前会返回错误，因此严格失败（hard-fail）的吊销检查尚无法从获取的响应中确立有效状态。已中毒的
CRL 缓存锁会返回 `CrlOperationError.CachePoisoned`。

WebAuthn packed 与 FIDO U2F
证明会根据格式规范使用凭据或叶证明证书验证签名。调用方负责依据其配置的信任根检查证明证书链。Apple
证明会返回 `WebAuthnError.InvalidAttestation`，因为目前不支持其证书 nonce 与凭据密钥绑定。

`core.security.x509.SpkiRsaPublicKey` 表示从 SubjectPublicKeyInfo 解码得到的 RSA
组件。签名验证器则使用独立的 `core.security.sig.rsa.RsaPublicKey` 类型。

## X.509 对象标识符 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` 存储一组有序的 `UInt32` 弧（arc）值。`Oid.from`
会复制传入的切片。其 `PartialEq` 和 `Eq` 实现比较完整序列。其 `Hash` 实现使用规范的
`List` 哈希，包含序列长度与每个弧值。分别分配但具有相同弧序列的标识符相等，并会向哈希器写入相同的值。泛型函数可以要求这些协议。

## 溯源值相等性 {#provenance-value-equality}

`ResourceDescriptor`、`BuildDefinition`、`Builder`、`RunDetails` 和
`SlsaProvenance` 均实现了 `PartialEq`。它们对注解和构建参数使用 JSON 值相等性比较。

## TUF 角色签名 {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` 根据 `RoleDef`
与受信任密钥映射检查信封中 `signed`
成员的规范字节。每个经授权的密钥标识符在验证成功后计为一次有效签名。重复签名与不在角色中的密钥不会增加计数。当阈值低于
1 时，`RoleDef.new(keyids, threshold)` 返回 `Maybe.None`。当角色签名数不足时，`InsufficientSignatures`
会报告已验证计数与所需阈值。

Verum TUF 配置文件采用 RFC 8785 JSON 规范化方案（JCS）。对于 RSA，密钥的 `public`
值包含 PEM 格式的 `PUBLIC KEY`（SubjectPublicKeyInfo），模长至少为 2048
位，且签名为十六进制编码。支持的方案包括 `rsassa-pkcs1v15-sha256` 和 `rsassa-pss-sha256`。PSS
使用 SHA-256 作为 MGF1 哈希，并采用 32 字节盐。对于 Ed25519 和 P-256，`verify_one_signature`
返回 `UnavailableVerifier`。

底层的 `core.security.sig.rsa` 函数支持使用 SHA-256、SHA-384 或 SHA-512 验证 PKCS#1 v1.5
和 PSS 签名。`verify_pkcs1_v15` 和 `verify_pss` 接收消息字节；其 `_prehashed`
对应版本接收与所选哈希长度完全一致的摘要。两个 PSS 函数均接收显式的盐长度参数。参见
[角色验证](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
与 [RSA 验证](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr)。

## 本地 TUF 仓库 {#local-tuf-repositories}

`TufKey` 通过 `PartialEq` 比较其密钥类型、方案及 JSON 密钥材料。

`core.security.tuf.repository.LocalRepository` 通过 `core.io.file.read_async`
读取元数据与目标文件。无论是否处于一致快照（consistent-snapshot）模式，请求版本 2 的根元数据都会读取
`metadata/2.root.json`。Timestamp 始终使用 `metadata/timestamp.json`。在一致快照模式下，所请求的版本号还会作为前缀添加到
snapshot、targets 与委托（delegated）元数据文件名之前。`compose_metadata_url` 对 HTTP
仓库遵循相同的命名规则。两种传输方式都会对所请求的角色或目标应用大小限制。

操作系统的 `NotFound` 错误在元数据场景下转换为 `RepoError.NotFound`，在目标文件场景下转换为
`RepoError.TargetNotFound`。其他文件错误保持为 `RepoError.IoFailure`；权限和路径解析失败不会被报告为内容缺失。这些方法不要求文件系统上下文。

请将内容固定的 `root.json` 信封传入 `parse_root_public`，再将得到的根传入 `trusted_state_new`。`rotate_root(&mut state, bytes)`
在分别使用前任根的角色与拟议根的角色验证已签名载荷后，仅接受紧邻的下一个根版本。失败时，`state.root_version()` 仍返回先前版本。

`update(&mut state, &repository).await` 会认证 timestamp、snapshot 以及顶层 targets
元数据。`download_target(&state, &repository, &path)`
会按需获取匹配的委托元数据。每个父角色为其子角色提供授权密钥、签名阈值与路径限制。路径可以匹配已签名的
glob 模式，或其 UTF-8 字节的 SHA-256 前缀。客户端会在返回目标字节之前校验已下载目标的长度与声明哈希值。

对于离线查找，`cache_delegated_targets` 会依据受信任的 snapshot
及其指定父角色验证已签名的委托信封。`lookup_target`
使用状态中已存在的已验证元数据。对于缺失的元数据修订版本，仓库实现可以返回 `RepoError.NotFound { role, version }`。

对于一致快照，`LocalRepository.fetch_target` 和 `compose_target_url`
都会将提供的哈希值前缀添加到目标文件基本名称（basename）之前。例如，逻辑路径 `bin/café`
会变为 `bin/<hash>.café`。当禁用一致快照或未提供哈希时，路径保持为 `bin/café`。

`repo_cache_insert` 存储字节列表及其插入时间。在条目处于 TTL 期限内（包含过期那一秒）时，`repo_cache_lookup`
返回一份独立副本。若在过期后、早于插入时间戳时读取，或从已中毒的锁读取，则返回
`Maybe.None`。首个从中毒缓存中恢复的写入方会用新条目替换其内容。

源码：[`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr)。

## 快速链接 {#quick-links}

### 密码学原语 {#cryptographic-primitives}

- [`hash`](/zh/docs/stdlib/hash) — SHA-256/384/512、BLAKE3、CRC-32/32C、XXH64、MurmurHash3（32
  位 + 128 位）
- [`mac`](/zh/docs/stdlib/mac) — HMAC-SHA 系列 + Poly1305
- [`kdf`](/zh/docs/stdlib/security/kdf) — HKDF + PBKDF2（HMAC-SHA256/384/512）
- [`cipher`](/zh/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/zh/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/zh/docs/stdlib/security/ecc) — Ed25519、X25519 ECDH、P-256、ECVRF（RFC
  9381）、BLS12-381 配对 + 门限签名
- [`pq`](/zh/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ 后量子密码
- [`zk`](/zh/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381）+ STARK + FRI（后量子安全）
- `hpke` — RFC 9180 混合公钥加密（Base 模式：DHKEM-X25519 + HKDF-SHA256 +
  ChaCha20-Poly1305）—— ECH、MLS、Privacy Pass 背后的原语
- [`util`](/zh/docs/stdlib/subtle) — 恒定时间操作、内存清零（zeroise）、RNG

### 令牌 / 凭据原语 {#token-credential-primitives}

- `jwt` — JSON Web Token（RFC 7519 + 7515），支持 HS256/384/512 与 EdDSA；拒绝
  `alg:none`，通过类型化 `JwtKey` 阻止算法混淆，恒定时间签名比较
- `cose` — CBOR 对象签名与加密（RFC 9052）；Sign1（EdDSA）+ Mac0（HS256/384/512）——
  WebAuthn 通行密钥（passkey）、CWT、mDoc 背后的格式
- `otp` — HOTP（RFC 4226）+ TOTP（RFC 6238）；拒绝采样均匀分布、±窗口抗漂移验证、`otpauth://`
  配置 URI
- `password_hash` — 采用 PBKDF2-HMAC-SHA256 后端的 PHC 模块化格式；10 万次迭代下限、恒定时间验证
- `token` — 由 CSPRNG 支持的会话/CSRF/OTP 令牌（URL 安全 base64、十六进制、数字），具备 128 位熵下限
- `merkle` — RFC 6962 CT 风格 Merkle 树；支持奇叶提升（odd-leaf promotion）的包含性证明（规避
  CVE-2012-2459）

:::caution{title="所有需要新鲜随机数的操作都会在 Tier 0 中止"}
经核查。上述模块中有三个无法在解释器下产生值，它们会在请求随机字节的位置失败：

```text
Pbkdf2Sha256Hasher.with_defaults().hash(pw)  →  [xmod-unresolved]
otp.generate_secret(20)                      →  [xmod-unresolved]
token.generate_bytes(16)                     →  [xmod-unresolved]

Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

`random.secure.fill_secure` 本身是正常的——从你自己的程序中直接调用它能够正确填充缓冲区，4
个字节中有 4 个非零。真正无法解析的是从一个标准库模块跨模块调用另一个标准库模块，因此盐值、OTP
密钥和会话令牌都会在生成时直接失败，而不是生成低质量随机数。同样的 panic 也会阻止 QUIC
地址令牌和无状态重置密钥的生成。

**请将其理解为“无法运行”，而非“运行得较弱”。** 这里不会产生低熵值；调用会直接中止。不需要新鲜随机数的
`rsa_oaep.mgf1_sha1` 可以正常工作——因此该失败完全对应于对随机性的依赖。
:::

### 身份、密钥与策略 {#identity-secrets-policy}

- [`spiffe`](/zh/docs/stdlib/security/spiffe) — 工作负载身份
- [`secrets`](/zh/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/zh/docs/stdlib/security/labels) — 运行时标签与信息流比较
- [`regions`](/zh/docs/stdlib/security/regions) — 基于区域的隔离
- [`capabilities`](/zh/docs/stdlib/security/capabilities) — 能力限制与注解局限性

## 从何处开始 {#where-to-start}

- **刚接触密码学？** 请先阅读 [安全概览](/zh/docs/stdlib/security/overview)
  以了解架构背景与威胁模型，再按需查阅对应原语的快速入门。
- **正在构建 TLS / QUIC？** 你将用到 [`aead`](/zh/docs/stdlib/security/aead)、[`kdf`](/zh/docs/stdlib/security/kdf)、[`ecc`](/zh/docs/stdlib/security/ecc)
  和 [`pq`](/zh/docs/stdlib/security/pq)。大多数 TLS 工作都在 [`core.net.tls`](/zh/docs/stdlib/net)
  内部完成，它把这些模块作为底层原语使用。
- **正在处理 PII / 受监管数据？** [`labels`](/zh/docs/stdlib/security/labels)
  描述了运行时标签及其局限性。你的应用程序必须在日志、响应及其他输出边界处自行强制执行策略。
- **正在 Kubernetes 中运行？** [`spiffe`](/zh/docs/stdlib/security/spiffe) 通过
  SPIRE 提供工作负载身份；[`secrets`](/zh/docs/stdlib/security/secrets) 提供 Vault / 云端密钥访问。

## 相关指南 {#related-guides}

- [安全实践指南](/zh/docs/guides/security)——哪些风险由 Verum 通过构造机制阻止，哪些仍需要程序员的严谨自律。
