---
title: 身份认证原语
description: JWT、COSE、TOTP/HOTP、密码哈希、令牌生成与 Merkle 树
locale: "zh"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/zh/docs/stdlib/security/auth-primitives"
---

# `core.security` 身份认证原语 {#core-security-auth-primitives}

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

## `jwt` — JSON Web Token（RFC 7519 + 7515） {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### 签名 {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### 验证 {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### 支持的算法 {#supported-algorithms}

| ID | 类型 | 密钥 |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### 安全准则 {#security-posture}

- **`"alg":"none"`** 无条件拒绝（CVE-2015-2951 绕过漏洞无法被重新启用）。
- **算法混淆攻击**由强类型的 `JwtKey` 枚举阻断——在预期使用非对称密钥的场景下，HMAC 密钥无法通过类型检查。
- **`allowed_algorithms`** 在验证时为必填项——不存在“无条件接受令牌所声称的任何算法”的通配策略。
- **签名比对**通过 `constant_time_eq` 完成。
- **声明强制校验** — 带可配置时钟偏差容限的 `exp` / `nbf` 检查，以及可选的 `iss` / `aud` 相等性校验。

## `cose` — CBOR 对象签名（RFC 9052） {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

这是支撑 WebAuthn 通行密钥、CWT（CBOR Web Token，RFC 8392）、mDoc 移动驾照（ISO 18013-5）以及 OAuth DPoP 绑定令牌的基于 CBOR 的签名信封。

### Sign1（单签名者） {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// 在对端验证。
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0（单接收方 MAC） {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### 线缆布局 {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

受保护标头（`{1: alg, [4: kid]}`）通过 `cbor.encode_canonical` 序列化，以确保无论 CBOR 映射键的插入顺序如何，验证方与签名方看到的输入都逐字节完全一致。

## `otp` — HOTP + TOTP（RFC 4226 / 6238） {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### 生成与验证 {#generate-verify}

```verum
// 32 字节共享密钥。
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// 经典 30 秒步长、6 位数字验证码、SHA-256（推荐优先于 SHA-1）。
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// 在 ±1 个步长的时钟漂移容限内进行验证。
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

验证过程使用 `constant_time_eq`——错误验证码的耗时与正确验证码的耗时在时间侧信道上不可区分。

### 注册二维码 {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password 可通过扫描二维码直接解析该 URI。

### 数字均匀性 {#digit-uniformity}

`generate_numeric(digits)` 在 32 位均匀采样上使用拒绝采样（rejection sampling）来消除取模偏差——即使对于非 10 的幂次大小的字符表，每个位置上的每个数字也都是等概率出现的。

## `password_hash` — PHC 模块化格式 {#passwordhash-phc-modular-format}

`PasswordHasher` 协议公开了 `hash` 和 `verify`。请显式选择具体实现。PHC 字符串中存储了算法标识符、参数、盐值和校验标签。

### Argon2id 支持 {#argon2id-support}

**Verum 无法生成或验证 Argon2id 哈希。** 该库公开了 `Argon2idHasher` 并校验其配置。对于有效输入，派生函数会返回 `PasswordHashError.UnsupportedBackend`。因此，构造哈希器或校验配置文件（profile）并不能说明派生算法可用。请将该错误视为不可用的操作；密码不匹配会返回 `Result.Ok(false)`。

`Argon2idHasher.from_profile` 校验以下参数。

| 配置文件 | 内存 (KiB) | 迭代次数 | 并行度 |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

`Custom` 配置文件接受 `memory_kib`、`iterations` 和 `parallelism`。校验器接受 12,288 至 4,194,304 KiB 的内存、2 至 2,147,483,647 次迭代以及 1 至 64 个并行通道（lane）。此外，每个通道的内存至少须为 8 KiB。超出范围的值会产生 `PasswordHashError.WeakParameters`。格式错误的 PHC 字符串可能在运行派生之前就在解析阶段失败。

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024 基线

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| 边界 | 下限/上限值 | 越界行为 |
| ----- | ----- | ------------ |
| 迭代次数 | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| 盐字节数 | 8 | `WeakParameters` |
| 输出字节数 | 16 | `WeakParameters` |
| 迭代次数上限 | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

显式选择 `Pbkdf2Sha256Hasher` 会使用 PBKDF2 实现。Argon2id 操作在出错时绝不会静默切换算法。

任何低于下限的配置在计算哈希时就会被拒绝——不会静默回退。PHC 字符串携带了全部参数，因此验证过程无需通过带外途径了解哈希器原本的配置。

## `token` — 会话 / CSRF / OTP 令牌 {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// OWASP 默认推荐 — URL 安全的 Base64，256 位熵。
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 十六进制在日志中更友好。
let api_key = token.generate_hex(16);

// 校验比对的耗时与前导字节匹配数无关。
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

所有构造函数均通过 `fill_secure`（CSPRNG）生成随机数；没有弱 PRNG 回退路径。`MIN_TOKEN_BYTES = 16` 会将任何意外请求的过短令牌长度向上钳制至 128 位熵。

## `hpke` — 混合公钥加密（RFC 9180） {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

单套件实现——所有部署环境都支持的通用 HPKE 配置：

| 角色 | ID | 值 |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

用于 ECH（Encrypted ClientHello，TLS 1.3）、MLS 消息传递、Privacy Pass 以及 Oblivious DoH。

### 发送方 {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 接收方 {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

序列号单调递增；依据 RFC 9180 §5.2，序号回绕为致命错误。AEAD 解密验证失败时绝不会暴露明文。

## `merkle` — 二叉 Merkle 树（RFC 6962 §2.1） {#merkle-binary-merkle-tree-rfc-6962-2-1}

每个叶节点都承诺其原始字节及其位置。验证方使用已认证的根哈希和树大小来校验包含性证明（inclusion proof）。

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

要传输证明，请调用 `proof.into_siblings()`。其结果包含按叶节点到根节点顺序排列的 32 字节 SHA-256 兄弟哈希。使用 `InclusionProof.from_siblings(siblings)` 重建证明，并针对已认证的根哈希、树大小、叶节点索引以及原始叶节点字节进行验证。多出或缺少任何一个兄弟节点都会导致验证失败。

对于仅追加（append-only）日志，`core.security.transparency_log.consistency_proof` 可生成两个前缀大小（包括历史树头）之间的路径。`verify_consistency` 会针对所提供的两个树头校验该路径。它会拒绝格式错误的哈希长度、非空前缀发生变更的根哈希以及多余的兄弟节点。在信任任何树头之前，请先用预期的操作员公钥验证其签名。[RFC 9162，Merkle 一致性证明](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### 域分离哈希 {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

0x00 / 0x01 前缀字节可防止叶节点与内部节点之间的第二原像碰撞（Halevi-Krawczyk 1997）。

对于 Rekor v1 条目，`core.security.sigstore.entry_id.RekorEntryId.parse` 接受带有可选 16 位十六进制树 ID 前缀的 64 位十六进制叶节点哈希。其 `decode_body` 方法在叶节点哈希匹配时返回解码后的字节。要确立包含关系，请针对已认证的检查点（checkpoint）验证审计路径。

### 奇数叶节点处理 {#odd-leaf-handling}

当某一层的条目数为奇数时，最后一个条目会原封不动地提升至下一层——这符合 RFC 6962 规范，并避免了比特币系列中的 CVE-2012-2459 复制碰撞问题（即两棵不同的树可能哈希到同一个根）。

## Sigstore 响应 {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` 接收包含 Fulcio v2 响应的字节切片。它接受嵌入式或分离式 SCT 变体，并按提供的顺序将每个 PEM 证书以 DER 形式返回。分离式变体还会将解码后的 `signedCertificateTimestamp` 字节返回在 `scts_raw` 中，嵌入式时间戳则保留在证书内。解析器会检查 256 KiB 大小限制、UTF-8 编码、重复的 JSON 键，以及每个数组元素中 PEM 块的标签和数量。`P256PublicKey` 通过 `into_bytes()` 提供其 SEC 1 编码。Fulcio 公钥与持有证明（proof-of-possession）辅助函数返回 `Result`，以便调用方传播 P-256 密钥操作失败。

`core.security.sigstore.rekor.parse_log_entry_response` 接收包含单个 Rekor v1 条目的字节列表。它会针对精确解码后的正文检查 UUID，并保留原始 Base64 正文和签名条目时间戳（SET）。它支持解码 hashedrekord 0.0.1、intoto 0.0.2 和 dsse 0.0.1；其他类型和版本则将其原始 JSON 保留在 `EntryBody.Raw` 中。解析后的摘要通过 `algorithm()` 和 `hex()` 提供其算法和十六进制字符串。`EntryBody` 实现了 `PartialEq`，其 `Raw` 变体在结构上比较保留的 JSON。

`core.security.sigstore.rekor.verify_inclusion_proof` 在证明的分片本地索引（shard-local index）处检查成员资格。条目还携带其已签名的虚拟日志索引。请先对检查点和 SET 进行身份认证，再将结果用作已签名的日志证据。

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)` 根据已认证的分片元数据构造 Rekor 检查点。未分片的日志从零开始。在起始索引为 1000 的分片中，位于位置 2 的证明必须与索引 1002 处的已签名条目配套使用。验证器要求日志、树大小和根哈希一致，验证签名条目时间戳，并重新计算 Merkle 路径。无效的哈希或不可表示的索引范围将返回 `None`。

`IdentityMatcher.matches(subject)` 测试精确主题（subject）、通配符（glob）或域名。glob 中的 `?` 匹配一个 Unicode 标量值。域名匹配 HTTP 或 HTTPS 主题 URI 的主机名，或电子邮件主题的域名；URL 用户信息、路径、查询和片段不作为主机名。Fulcio 当前的 OIDC 签发者扩展编码为一个 DER UTF8String；当证书同时携带旧版签发者扩展时，两者的文本必须一致。

使用 `ExpectedIdentity.new(issuer, matcher)` 和 `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)` 创建验证器输入。`RekorClientConfig.new(base_url, public_key, log_id_hex)` 从调用方的可信元数据中获取 P-256 公钥和日志标识符，并校验 32 字节的标识符编码。日志 ID 和 SET 均使用精确记录的字节。

解析后的 `X509Certificate` 通过不可变切片公开原始字节。`der_bytes()` 返回完整证书，`tbs_der_bytes()` 返回签发者签名的完整 DER 编码 TBSCertificate，`signature_bytes()` 返回 BIT STRING 未使用比特数之后的签名字节。每个切片都借用自其所属证书，验证器无需重新编码证书即可直接比较或哈希原始字节。

`validate_chain` 接收依次排列的终端实体证书、任意中间证书以及可选的信任锚（trust anchor）。空路径或仅包含信任锚的路径将返回 `ChainError.EmptyChain`。`TrustStore.contains` 比较编码后的主体名称和公钥。未知签发者、未到有效期的叶证书以及已过期的叶证书会产生不同的错误。

DNS 名称约束使用证书中允许和排除的 `GeneralSubtrees` 字段。匹配为 ASCII 大小写不敏感，并遵循标签边界。被排除的子树同时会排除其所有后代。Ed25519 证书签名直接通过 `core.security.ecc.ed25519` 中的纯 Verum RFC 8032 实现进行验证（采用 ref10 风格的 GF(2^255 − 19) 算术，并执行严格的规范编码和小阶点检查），无需任何外部库或独立的宿主内建函数。

## 延伸阅读 {#further-reading}

- [`hash`](/zh/docs/stdlib/hash) — 底层的 SHA / CRC / 非密码学指纹原语。
- [`ecc`](/zh/docs/stdlib/security/ecc) — 这些原语所依赖的 Ed25519 / X25519 / P-256 曲线。
- [encoding/cbor](/zh/docs/stdlib/encoding) + [encoding/jcs](/zh/docs/stdlib/encoding) — COSE 与 JCS 签名 JSON 运行其上的序列化层。
