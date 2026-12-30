---
sidebar_position: 15
title: 身份认证原语
description: "JWT、COSE、TOTP/HOTP、密码哈希（Argon2id 与 PBKDF2）、令牌生成、HPKE 与 Merkle 树"
status: partial
status_detail: "Ring 5（domain）与 Ring 5.5（供应链验证器）。解释器一致性测试套件已通过 core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}、sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}、tuf/{canonical, repository, role_verify} 与 x509 子模块；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/zh/docs/stdlib/security/auth-primitives"
---

# `core.security` 身份认证原语 {#core-security-auth-primitives}

**Ring 5（`domain`）—— 高层身份认证、签名、密码哈希与承诺原语**

构建在底层密码学之上的高层身份认证与授权原语。每个 Web 服务、移动应用以及双因素认证（2FA）流程都会用到其中之一。

## 一览 {#at-a-glance}

| 模块 | 格式 | 典型用途 |
| ------ | ------ | ----------- |
| `jwt` | 基于 JSON | API 持有者令牌（Bearer Token）、OAuth/OIDC |
| `cose` | 基于 CBOR | WebAuthn 通行密钥（Passkey）、CWT、mDoc |
| `otp` | 数字字符串 | 2FA / 邮箱验证码 |
| `password_hash` | PHC 字符串 | 用户账号密码存储 |
| `token` | 文本/字节 | 会话 ID、CSRF 令牌、API 密钥 |
| `hpke` | 二进制信封 | ECH、MLS、Privacy Pass |
| `merkle` | 哈希树 | 透明性日志、Sigstore、TUF |

## 快速开始 {#quick-start}

使用显式算法允许列表签发并验证紧凑格式的 HS256 JWT：

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Token（RFC 7519 + 7515） {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### 签发 {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### 验证 {#verify}

`VerifyOptions` 将其五个配置字段公开暴露（`allowed_algorithms`、`expected_iss`、`expected_aud`、`now_unix`、`clock_skew_sec`），同时提供便捷的构造器：使用 `VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` 构造（以 `Int` 传入 Unix 纪元秒数），并根据需要链式调用 `.with_iss(...)` 和 `.with_aud(...)`：

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

当需要在调用 `verify_compact` 前检查 `header.key_id()` 或 `header.algorithm()` 以选择验证密钥时，使用 `decode_header_only(&token)`（切勿信任未经验证的标头）。通过 `parsed.claims()` 访问已验证的声明。超过 `MAX_JWT_TOKEN_BYTES`（64 KiB）的令牌会在解析前被拒绝并返回 `JwtError.TokenTooLong`。

### 支持的算法 {#supported-algorithms}

| ID | 类别 | 密钥 |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` 还声明了 JOSE 变体（`RS256`..`ES512`、`None`）；目前 `parse_header`（同时由 `verify_compact` 和 `decode_header_only` 使用）仅识别 `"HS256"`、`"HS384"`、`"HS512"`、`"EdDSA"` 和 `"none"`（拒绝 `"none"` 并返回 `JwtError.AlgNone`，拒绝未识别的 `"RS256"`..`"ES512"` 标头并返回 `JwtError.AlgorithmMismatch`），而 `sign_compact` 则会拒绝 `None` 以及尚未实现的 RSA/ECDSA 变体并返回 `JwtError.WrongKeyKind`。

### 安全策略 {#security-posture}

- **无条件拒绝 `"alg":"none"`**（返回 `JwtError.AlgNone`）。
- **防止算法混淆** —— 由强类型 `JwtKey` 枚举阻断：在需要非对称密钥的位置无法传入 HMAC 密钥。
- **验证时强制指定 `allowed_algorithms`** —— 不允许通配符方式接受任意算法。
- **签名比较**通过 `constant_time_eq` 完成。
- **声明强制校验** —— 对照 Unix 纪元 `now_unix: Int` 检查 `exp` / `nbf`（支持可配置的 `clock_skew_sec`），并支持可选的 `iss` / `aud` 相等性校验。

## `cose` — CBOR 对象签名（RFC 9052） {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

支撑 WebAuthn 通行密钥（Passkey）、CWT（CBOR Web Token，RFC 8392）、mDoc 移动驾照（ISO 18013-5）以及 OAuth DPoP 绑定令牌的基于 CBOR 的签名信封。`CoseHeaders` 字段为私有；通过 `CoseHeaders.new(alg)` 构造标头，并用 `.with_kid(kid_bytes)` 附加可选的密钥 ID。

### Sign1（单签名者） {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0（单接收者 MAC） {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### 线协议布局 {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

受保护标头（`{1: alg, [4: kid]}`）通过 `core.encoding.cbor.encode_canonical` 序列化，确保无论 CBOR 映射键插入顺序如何，验证者与签名者看到的输入字节完全一致。

## `otp` — HOTP + TOTP（RFC 4226 / 6238） {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### 生成与验证 {#generate-verify}

`totp` 与 `totp_verify` 接收 `UInt64` 类型的 Unix 纪元秒数（而非 `Instant.now()`）。`step_sec == 0` 返回 `OtpError.InvalidStep`，且 `totp_verify` 拒绝负的偏移窗口或超过 `MAX_TOTP_WINDOW`（`100` 步）的窗口。

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32 字节 CSPRNG 共享密钥（钳制为 >= MIN_SECRET_BYTES = 20）
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30 秒步长、6 位验证码、HMAC-SHA-256（推荐优先于 SHA-1）
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // 以 ±1 步时钟偏移容差进行验证（恒定时间比较）
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### 注册二维码 {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator、Authy、FreeOTP 和 1Password 均可通过扫码直接解析此 URI。除 `OtpHash.Sha256` 与 `OtpHash.Sha512` 外，还提供 `OtpHash.Sha1` 以兼容传统验证器。

## `password_hash` — PHC 模块化格式 {#passwordhash-phc-modular-format}

`PasswordHasher` 协议暴露 `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>` 与 `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`。每个 PHC 字符串均携带其算法标识符、已校验参数、盐值和标签，验证过程以恒定时间比较标签。

### Argon2id 支持 {#argon2id-support}

由 RFC 7693 BLAKE2b 支撑的纯 Verum RFC 9106 **Argon2id**（版本 `0x13`）实现在 `core.security.kdf.argon2` 中，并由 `core.security.password_hash` 重导出（`Argon2idHasher`、`Argon2idProfile`、`Argon2idParams`、`params_from_profile`、`validate_params`、`ARGON2_OWASP_MIN_MEMORY_KIB`、`ARGON2_OWASP_MIN_TIME`）。如需使用可选密钥（pepper）和关联数据进行原始密钥派生，请调用 `core.security.kdf.argon2.derive_raw`。

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive 默认值：19,456 KiB、2 次迭代、1 通道、16 B 盐值、32 B 标签
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` 根据 OWASP 下限校验配置参数，并构造一个带有 16 字节 CSPRNG 盐值与 32 字节标签的哈希器：

| 配置档 | 内存（KiB） | 迭代次数 | 并行度 |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }`（或 `Argon2idProfile.custom(memory_kib, iterations, parallelism)`）依据相同的边界进行校验：内存 `12_288..=4_194_304` KiB、迭代次数 `2..=2_147_483_647`、并行通道 `1..=64`，且 `memory_kib >= 8 * parallelism`。越界值返回 `PasswordHashError.WeakParameters`。`derive_raw` 及完整参数常量请参阅 [`core.security.kdf`](/zh/docs/stdlib/security/kdf)。

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| 边界 | 限制 | 越界行为 |
| ----- | ----- | -------------------- |
| 迭代次数下限 | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| 迭代次数上限 | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters`（在 PHC `verify` 期间强制执行；`pbkdf2_hmac_sha256` 在 `hash` 期间将上限违规映射为 `EncodingError`） |
| 盐值字节数 | `>= 8`（默认 `DEFAULT_SALT_BYTES = 16`） | `PasswordHashError.WeakParameters` |
| 输出字节数 | `>= 16`（默认 `DEFAULT_OUTPUT_BYTES = 32`） | `PasswordHashError.WeakParameters` |

`Argon2idHasher` 与 `Pbkdf2Sha256Hasher` 绝不会静默降级或切换算法：带有不同算法标识符的 PHC 字符串在分段数量匹配时返回 `PasswordHashError.UnsupportedBackend`，当 `$` 分段数量不同时（Argon2id 为 `6` 段，PBKDF2-SHA256 为 `5` 段）返回 `PasswordHashError.MalformedHash`。

## `token` — 会话 / CSRF / 数字验证令牌 {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// OWASP 默认 —— URL 安全 Base64，256 位熵（32 字节）
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 小写十六进制令牌（128 位熵 = 16 字节）
let api_key = generate_hex(16);

// 均匀分布的十进制验证码（采用拒绝采样消除取模偏差）
let email_code = generate_numeric(6);

// 恒定时间比较
let ok = compare_tokens(&incoming, &stored_in_db);
```

所有构造器均从 `core.random.secure`（CSPRNG）获取随机性。`MIN_TOKEN_BYTES = 16` 会将过短的字节长度请求钳制到至少 128 位熵。`generate_numeric(digits)` 在 32 位均匀随机数上执行拒绝采样，从而保证每一位上的每一个十进制数字都等概率出现，不存在取模偏差。

## `hpke` — 混合公钥加密（RFC 9180） {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

单套件实现——所有部署均支持的通用 HPKE 配置：

| 角色 | ID | 值 |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

用于 ECH（Encrypted ClientHello，TLS 1.3）、MLS 消息传递、Privacy Pass 以及 Oblivious DoH。

### 发送端 {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 接收端 {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

序列号单调递增；依据 RFC 9180 §5.2，回绕属于致命错误。AEAD 解密打开失败时绝不会暴露任何明文。

## `merkle` — 二叉 Merkle 树（RFC 6962 §2.1） {#merkle-binary-merkle-tree-rfc-6962-2-1}

每个叶子节点承诺其原始字节与位置。验证者使用已认证的根哈希与树大小来校验包含性证明（inclusion proof）。

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

要传输证明，请调用 `proof.into_siblings()`。结果按从叶到根的顺序包含 32 字节 SHA-256 兄弟节点哈希。使用 `InclusionProof.from_siblings(siblings)` 重建证明，并对照已认证的根哈希、树大小、叶子索引及原始叶子字节进行验证。多出或缺失兄弟节点均会导致验证失败。

对于只增日志，[`core.security.transparency_log.consistency_proof`] 生成两个前缀大小（包括历史树头）之间的路径。`verify_consistency` 对照所提供的两个树头检查该路径。它会拒绝畸形的哈希长度、非空前缀根变化以及多余的兄弟节点。在信任任意树头之前，请先对照预期的操作员密钥验证其签名。[RFC 9162，Merkle 一致性证明](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### 域分离哈希 {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

`0x00` / `0x01` 前缀字节可防止叶子节点与内部节点之间发生第二原像碰撞（Halevi-Krawczyk 1997）。

对于 Rekor v1 条目，`core.security.sigstore.entry_id.RekorEntryId.parse` 接受 64 位十六进制叶子哈希及可选的 16 位十六进制树 ID 前缀。其 `decode_body` 方法在叶子哈希匹配时返回解码后的字节。要确立包含性，需对照已认证的检查点（checkpoint）验证审计路径。

### 奇数叶子处理 {#odd-leaf-handling}

当某一层具有奇数个条目时，最后一个条目直接原样提升到下一层——这符合 RFC 6962，并避免了比特币家族的 CVE-2012-2459 重复节点碰撞问题（两棵不同的树哈希出相同的根）。

## Sigstore 响应 {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` 接收包含 Fulcio v2 响应的字节切片。它接受内嵌或分离的 SCT 变体，并按提供的顺序以 DER 格式返回每张 PEM 证书。分离变体还会在 `scts_raw` 中返回解码后的 `signedCertificateTimestamp` 字节。内嵌时间戳保留在证书中。解析器会检查 256 KiB 上限、UTF-8 编码、重复 JSON 键以及每个数组元素中 PEM 块的标签与数量。`P256PublicKey` 通过 `into_bytes()` 提供其 SEC 1 编码。Fulcio 公钥与持有证明（proof-of-possession）辅助函数返回 `Result`，以便调用方传播 P-256 密钥操作失败。

`core.security.sigstore.rekor.parse_log_entry_response` 接收包含单个 Rekor v1 条目的字节列表。它对照精确解码后的主体校验 UUID，并保留原始 Base64 主体与已签名条目时间戳（SET）。它解码 hashedrekord 0.0.1、intoto 0.0.2 与 dsse 0.0.1；其他类型与版本则在 `EntryBody.Raw` 中保留其原始 JSON。解析后的摘要通过 `algorithm()` 与 `hex()` 提供算法与十六进制字符串。`EntryBody` 实现了 `PartialEq`，其 `Raw` 变体以结构方式比较所保留的 JSON。

`core.security.sigstore.rekor.verify_inclusion_proof` 在证明的分片本地索引处检查成员资格。条目同时携带其已签名的虚拟日志索引。需同时认证检查点与 SET，才能将结果用作已签名的日志证据。

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)` 根据已认证的分片元数据构造 Rekor 检查点。未分片日志从零开始。在起始索引为 1000 的分片中，位于位置 2 的证明必须匹配索引为 1002 的已签名条目。验证器要求日志、树大小和根哈希一致，校验已签名条目时间戳，并重新计算 Merkle 路径。无效哈希与无法表示的索引范围返回 `None`。

`IdentityMatcher.matches(subject)` 测试精确主体、通配符或域名。通配符中的 `?` 匹配一个 Unicode 标量。域名匹配 HTTP 或 HTTPS 主体 URI 的主机名，或电子邮件主体的域名。URL 用户信息、路径、查询串与片段不提供主机名。Fulcio 当前的 OIDC 签发者扩展编码为一个 DER UTF8String；当证书同时携带旧版签发者扩展时，两者的文本必须一致。

使用 `ExpectedIdentity.new(issuer, matcher)` 与 `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)` 创建验证器输入。`RekorClientConfig.new(base_url, public_key, log_id_hex)` 从调用方的可信元数据中获取 P-256 密钥与日志标识符，并检查 32 字节标识符编码。日志 ID 与 SET 使用精确记录的字节。

解析后的 `X509Certificate` 通过不可变切片暴露原始字节：`der_bytes()` 返回整张证书，`tbs_der_bytes()` 返回由签发者签名的完整 DER 编码 `TBSCertificate`，`signature_bytes()` 返回 `BIT STRING` 未使用比特计数之后的签名字节。每个切片均借用自该证书。验证器无需重新编码证书即可直接比较或哈希原始字节。

`validate_chain` 依次接收终端实体证书、任意中间证书以及可选的信任锚。空路径或仅包含信任锚的路径返回 `ChainError.EmptyChain`。`TrustStore.contains` 比较编码后的主体名称与公钥。未知签发者、尚未生效的叶子证书与已过期的叶子证书会产生各自不同的错误。

DNS 名称约束使用证书中的 permitted 与 excluded `GeneralSubtrees` 字段。匹配对 ASCII 大小写不敏感并遵守标签边界；被排除的子树同时排除其所有后代。Ed25519 证书签名直接通过 `core.security.ecc.ed25519` 中的纯 Verum RFC 8032 实现（采用 ref10 风格的 GF(2^255 − 19) 算术，附带严格的规范编码与小阶点检查）完成验证，无需任何外部库或单独的宿主内建原语。

## 延伸阅读 {#further-reading}

- [`hash`](/zh/docs/stdlib/hash) —— 底层 SHA / CRC / 非密码学指纹原语。
- [`ecc`](/zh/docs/stdlib/security/ecc) —— 上述原语所依赖的 Ed25519 / X25519 / P-256 椭圆曲线。
- [encoding/cbor](/zh/docs/stdlib/encoding) + [encoding/jcs](/zh/docs/stdlib/encoding) —— COSE 与 JCS 签名 JSON 所运行的序列化层。
