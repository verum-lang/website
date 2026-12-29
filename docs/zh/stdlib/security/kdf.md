---
sidebar_position: 4
title: "kdf — HKDF、PBKDF2 与 Argon2id"
description: "密钥派生函数 —— HKDF（RFC 5869）、PBKDF2-HMAC（RFC 8018）以及内存困难型 Argon2id（RFC 9106）。"
status: partial
status_detail: "HKDF 与 PBKDF2 位于 Ring 1.5（字节原语层）并在解释器下通过（core-tests/security/kdf/{hkdf, pbkdf2}）；Argon2id 位于 Ring 5（领域层），core-tests/security/kdf/argon2 在一致性清单中仍处于未验证（unverified）状态。"
locale: "zh"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/zh/docs/stdlib/security/kdf"
---

# `core.security.kdf` — 密钥派生函数 {#core-security-kdf-key-derivation-functions}

**Ring 1.5（`hkdf`、`pbkdf2`）/ Ring 5（`argon2`）—— 纯 Verum 密钥派生与口令拉伸函数**

| 子模块 | 标准 | Ring 层级 | 输入熵 | 典型用途 |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | 高熵 IKM（ECDH、CSPRNG、HSM） | TLS 1.3 / QUIC 密钥编排、域分离的子密钥 |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | 低熵口令 | FIPS 140 口令拉伸、SCRAM-SHA-256、传统 KDF |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | 低熵口令 | 现代内存困难型口令哈希与密钥派生 |

## 快速开始 {#quick-start}

使用 `hkdf_sha256` 从共享输入密钥材料派生相互独立的域分离 32 字节密钥：

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // 不同的域分离上下文会产生截然不同的密钥
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## 什么是 KDF，为什么需要它？ {#what-is-a-kdf-and-why-do-we-need-one}

**密钥派生函数**（Key Derivation Function，KDF）可以将一个密钥转化为多个密钥。假设你有一个“根”密钥——可能来自 Diffie-Hellman 交换的输出、主密码或从 HSM 加载的密钥——而你需要从中得到：

- 一个 AEAD 加密密钥，
- 一个独立的 MAC 密钥，
- 一个 IV / Nonce，
- 应用程序专用的子密钥（每个会话一个、每个租户一个……），

并且它们之间在密码学上相互独立。你不能简单地切分根密钥：如果根密钥只有 128 位而你需要三个 256 位密钥怎么办？如果你需要子密钥之间具有密码学独立性，从而确保泄漏其中一个不会危及其他密钥又该怎么办？

KDF 正是为此而生。向它提供：

1. 一些**输入密钥材料**（Input Keying Material，IKM）——你的根密钥，
2. 一个可选的**盐值（salt）**——用于增强多样性的非保密字符串，
3. 一个按输出区分的 **info** 字符串——域分离（domain-separation）标签，
4. 所需的**输出长度**。

它会返回密码学强度高、外观彼此独立的输出字节。不同的 `info` 值会从同一 IKM 产生相互独立的密钥；在现有密码学条件下，无法从输出反推 IKM，也无法从一个输出交叉预测另一个输出。

## HKDF — 标准答案 {#hkdf-the-standard-answer}

现存的 KDF 有多种（PBKDF2、Argon2、scrypt、KDF1、KDF2、X9.63）。对于大多数现代协议而言，正确的选择是定义于 [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) 中的 **HKDF**：

- 已标准化。
- 基于 HMAC 构建，因此其安全性归约到底层哈希函数的安全性。
- 支持任意输出长度。
- 被 TLS 1.3 密钥编排、QUIC 密钥生成、Signal 协议、现代 OAuth 令牌派生、WireGuard、Noise 框架等广泛采用。

**PBKDF2 / Argon2 / scrypt 属于另一类算法**——它们是专为“慢速计算”而设计的*基于口令的* KDF。请将它们用于用户密码，而非会话密钥派生。HKDF 适用于你已经拥有高熵 IKM（如 DH 共享密钥、随机字节）的场景。

## 两阶段：先 Extract 后 Expand {#two-stage-extract-then-expand}

HKDF 分两个阶段工作：

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract（提取）**将可能较弱的输入（IKM + salt）压缩成一个固定大小、均匀分布的*伪随机密钥*（PRK）。

**Expand（扩展）**接收 PRK 和上下文（`info`），通过一条 HMAC 链生成所需字节数的输出。

你可以通过单次调用将它们组合起来（`hkdf_sha256(salt, ikm, info, len, out)`），也可以分开调用，以便针对多个不同的 `info` 上下文复用同一个 PRK。

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // SHA-256 变体
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // SHA-384 变体
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // SHA-512 变体
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — 返回固定大小的 PRK {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- 根据 RFC 5869 §2.2，`salt = &[]` 会被视为长度为哈希输出长度的全零字符串（32/48/64 个 `0x00` 字节）。这样做是安全的，但无盐 HKDF 略弱于加盐 HKDF；如果你手头有盐值，请务必传入。

### Expand — 任意输出长度，最高 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // 必须 ≥ 32 字节（HashLen）
    info: &[Byte],    // 域分离上下文（可为空）
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48，length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64，length ≤ 255 * 64 = 16320
```

### 组合接口 — 单次调用完成 Extract + Expand {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — 签名形式完全相同，仅哈希算法不同
```

### 错误 {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — 请求的字节数超过了 `255 × HashLen`。解决方法：改用更宽的哈希（SHA-512：16320 字节），或使用不同的 `info` 值派生两个 PRK。
- `InvalidPrk` — 提供给 `expand` 的 PRK 短于 `HashLen`。只有绕过 `extract` 时才会发生此错误。

### 常量 {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## 快速开始：从共享密钥派生会话密钥 {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // 第 1 步：Diffie-Hellman 为我们提供一个 32 字节的共享密钥（IKM）。
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // 第 2 步：使用 HKDF 分别为加密、认证和 Nonce 盐值派生独立密钥，
    //         每个密钥使用不同的 `info` 字符串进行域分离。
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt：任意非保密数据；会话 ID、握手记录、协议标识符均可。此处使用常量标签。
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

这三个 `info` 字符串（`"aead key"`、`"mac key"`、`"nonce iv"`）提供了**域分离**——尽管所有三个密钥都源自同一个共享密钥，`expand` 中的 HMAC 链仍能保证它们在密码学上相互独立。

## Extract 并复用 PRK 进行多次 Expand {#extract-reuse-prk-for-several-expands}

当你希望从同一个 IKM 派生多个密钥而无需重复运行 `extract` 时：

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // 提取一次。
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // 使用不同的 info 多次扩展。
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

TLS 1.3 正是使用这种模式从单个握手派生的 PRK 生成其整套密钥编排的。

## 算法（面向专业读者） {#algorithm-for-professionals}

### Extract（RFC 5869 §2.2） {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

如果 `salt` 为空，则使用 `HashLen` 个零字节作为盐。输出长度为 `HashLen` 字节。

### Expand（RFC 5869 §2.3） {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i is a single byte
OKM  = T(1) || T(2) || ... || T(N), truncated to L bytes
```

`i` 是从 1 开始的单字节计数器；`N ≤ 255` 将输出上限限制为 `255 × HashLen` 字节。

链式性质（`T(i)` 依赖于 `T(i-1)`）使 HKDF 能够抵御削弱安全性的并行攻击。

### 为什么不直接使用 HMAC(PRK, info)？ {#why-not-just-hmac-prk-info}

因为那样只能输出固定的 32 字节，而非任意长度。HKDF-Expand 将 HMAC 封装在计数器模式构造中，使你可以请求最高达 `255 × HashLen` 的任意长度。

### 为什么使用链式 T(i) 而不是 HMAC(PRK, info || i)？ {#why-chained-t-i-instead-of-hmac-prk-info-i}

链式结构挫败了一类攻击：攻击者获取较早的输出并试图用它预测后续输出。有了链式依赖后，计算 `T(3)` 必须先计算 `T(1)` 和 `T(2)`；不存在任何捷径。

## 我应该使用哪个变体？ {#which-variant-should-i-use}

| 你正在实现的协议 | 使用 |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC（继承自协商的 TLS 1.3 密码套件） | 遵循 TLS 所选变体 |
| Noise 框架 | HKDF-SHA-256（默认）或 -SHA-512（高安全性） |
| Signal 协议 | HKDF-SHA-256 |
| 自定义协议，128 位安全目标 | HKDF-SHA-256 |
| 自定义协议，256 位安全目标或后量子就绪 | HKDF-SHA-512 |

对于新设计，**HKDF-SHA-256 几乎总是正确的选择**。HKDF-SHA-512 将输出预算翻倍，并提供更大的安全余量以抵御未来攻击，但吞吐量开销约为 2 倍。

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3 在 HKDF-Expand 之上定义了一层特定的 `info` 编码：

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

该 `HkdfLabel` 结构体即作为 `info` 参数传入。`"tls13 "` 前缀使 TLS 1.3 与使用相同 HKDF 的其他协议实现域分离。

Verum 的标准库在原语层提供 HKDF；TLS 1.3 的 `HKDF-Expand-Label` 包装器（`hkdf_expand_label`）位于 `core.net.tls13.keyschedule.hkdf_label` 中，因为其编码是 TLS 专用的。QUIC 的等效密钥派生（RFC 9001）原封不动地复用了 TLS 1.3 的 `HKDF-Expand-Label`。

## 性能 {#performance}

HKDF-Expand 的开销主要由其链中的 HMAC 调用主导：每 `HashLen` 字节输出执行一次 HMAC。使用纯 Verum HMAC 参考实现时：

| 输出大小 | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## 测试向量 — RFC 5869 §A {#test-vectors-rfc-5869-a}

抽检：

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## 安全注意事项 {#security-considerations}

- **复用 Salt 是允许的** — 与 Nonce 不同，HKDF 的盐可以（而且通常应该）在每次部署中保持稳定。常见做法是使用协议标识符，例如 `"tls13 key"` 或 `"my-app-v1 session"`。

- **只要 `info` 不同，跨作用域复用 PRK 就是安全的。** HKDF 专门设计为允许你提取一次、扩展多次。

- **IKM 应具有 ≥ `HashLen` × 8 位的熵**，以充分发挥底层哈希函数的安全性。

- **截断输出是安全的** — 与 MAC 标签不同，HKDF 的输出可以在不超过上限的任意长度上安全使用（输出字节在密码学上彼此独立）。

- **HKDF 不是密码哈希。** 如果你的 IKM 是用户口令（低熵，10–30 位），请改用 PBKDF2 / Argon2 / scrypt。HKDF 假设 IKM 本身已是高熵数据。

## 常见错误 {#common-mistakes}

1. **到处使用空 `info`。** 从同一 IKM 派生的不同用途密钥**必须**使用不同的 `info` 值。否则你是在为不同目的派生相同的密钥，从而破坏域分离。

2. **使用 HKDF 来哈希用户密码。** HKDF 的设计目标不是慢速计算。密码哈希需要内存困难且成本可调的函数（Argon2id、scrypt）。

3. **请求超过 `255 × HashLen` 字节。** 这是该构造的硬性限制——由 Expand 中的 1 字节计数器决定。如果需要更多字节，请改用 SHA-512（上限 16 KiB），或使用不同的盐执行两次 Extract。

4. **将 PRK 作为 IKM 传给第二次 Extract。** 这不是 HKDF 的设计用法。正确的做法是提取一次、扩展多次。

## `pbkdf2` — 基于口令的 KDF（RFC 8018 §5.2） {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2`（Ring 1.5）实现了面向低熵口令以及 FIPS 140 / SCRAM 互操作性的基于迭代的密钥拉伸，覆盖全部三种 SHA-2 HMAC 位宽。

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| 约束 | 取值 | 违例错误 |
|---|---|---|
| `out_len` | `1..=1_048_576`（1 MiB 上限） | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS`（`10_000_000_u32`） | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` 在内部使用 `PreparedHmacSha256`，因此口令的内外两层 HMAC 填充只需在每次派生时吸收一次，而不必在每次迭代中重复吸收。

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B 建议 HMAC-SHA-256 至少使用 600,000 次迭代
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

对于具有强制最小迭代次数下限（`MIN_PBKDF2_ITERATIONS = 100_000`）和恒定时间验证的 PHC 格式密码存储，请参阅 [`core.security.password_hash`](/zh/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format)。

---

## `argon2` — Argon2id 内存困难型 KDF（RFC 9106） {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2`（Ring 5）实现了纯 Verum 的 RFC 9106 Argon2id（版本 `0x13`），底层基于 RFC 7693 BLAKE2b、可变长 `H'`、BlaMka `G`/`P` 压缩以及数据无关与数据相关混合块索引。它同时提供：

- **`Argon2idHasher`** —— 符合 OWASP 基线要求的口令哈希器，实现 `PasswordHasher`（同时由 `core.security.password_hash` 重新导出），生成并验证标准 PHC 字符串（`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`）。
- **`derive_raw`** —— 直接遵循 RFC 9106 的密钥派生函数，支持可选的 `secret`（pepper）与 `associated_data` 输入。

### 常量与命名配置文件 {#constants-and-named-profiles}

| 常量 / 配置文件 | 取值 | 说明 |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | 冻结的 RFC 9106 版本号 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | 默认口令哈希盐长为 16 字节（`derive_raw` 接受 `8..=256`） |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | 默认哈希器标签长为 32 字节（`derive_raw` 接受 `4..=64`） |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | 由 `validate_params` 和 `Argon2idHasher` 强制执行 |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | 由 `validate_params` 和 `Argon2idHasher` 强制执行 |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | 与 `memory_kib >= 8 * parallelism` 一并强制校验 |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | OWASP 敏感场景默认值（`Argon2idHasher.owasp_sensitive()`） |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | 交互式登录配置文件 |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | 高安全离线密钥保护 |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | 操作方指定 | 直接构造或通过 `Argon2idProfile.custom(m, t, p)` 构造 |

### API 接口 {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### 快速示例 —— PHC 口令哈希与原始密钥派生 {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive 默认值：19 MiB，2 次迭代，1 条通道，16 字节 CSPRNG 盐，32 字节标签
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` 强制执行 RFC 9106 §3 规范边界（`m >= 8 * p`、`t >= 1`、`1 <= p <= 64`、`8 <= salt.len() <= 256`、`4 <= tag_len <= 64`），使 RFC 9106 测试向量与自定义 KDF 调用方能够直接工作；对于用户口令存储，请始终优先使用 `Argon2idHasher`，它在 `hash` 与 `verify` 阶段均强制执行更高的 OWASP 内存与迭代次数下限。

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512}（RFC 5869，Ring 1.5） |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512}（RFC 8018，Ring 1.5） |
| `core/security/kdf/argon2.vr` | 纯 Verum Argon2id + BLAKE2b（RFC 9106，Ring 5） |

## 相关模块 {#related-modules}

- [`core.mac.hmac`](/zh/docs/stdlib/mac) — HKDF 与 PBKDF2 的底层 PRF。
- [`core.hash.crypto`](/zh/docs/stdlib/hash) — 底层的 SHA-2 哈希函数。
- [`core.security.password_hash`](/zh/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — `PasswordHasher` 协议与 PHC 模块化格式封装。
- [`core.net.tls`](/zh/docs/stdlib/net/tls/) — 在 TLS 1.3 密钥编排中使用 HKDF。

## 参考资料 {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — 密钥材料派生规范
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — 口令验证器迭代次数指南
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — HKDF 安全性证明。
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`。
