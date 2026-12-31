---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "带密钥的消息认证码 —— HMAC-SHA-{256, 384, 512, 1} 与 Poly1305 一次性认证器。"
status: partial
status_detail: "纯 Verum 实现的 HMAC 与 Poly1305。core-tests/mac/hmac 与 core-tests/mac/poly1305 中的解释器一致性套件已验证 RFC 4231（SHA-256/384/512）、RFC 2202（SHA-1）、RFC 8439 §2.5.2（Poly1305）、流式分块一致性、长密钥预哈希以及恒定时间 verify 的正/负例检查；原生 AOT 一致性仍需单独验证。"
locale: "zh"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/zh/docs/stdlib/mac"
---

# `core.mac` — 消息认证码（带密钥） {#core-mac-message-authentication-codes-keyed}

**Ring 1.5（`byte-primitive`）—— 纯 Verum 实现的带密钥消息认证码**

**消息认证码（MAC）**通过共享秘密密钥与消息计算固定大小的标签（tag），同时证明**真实性**（由密钥持有者生成）与**完整性**（传输途中未被篡改）。

| 原语 | 是否需要秘密？ | 公开验证者？ | 典型用途 |
|---|---|---|---|
| 哈希（`core.hash.crypto`） | 无 | 任何人 | 内容标识、承诺 |
| MAC（`core.mac`） | 共享密钥 | 仅密钥持有者 | Cookie、API 令牌、HKDF/PBKDF2、AEAD 标签 |
| 签名（`core.security.ecc`、`core.security.sig`） | 私密签名密钥 | 持有公钥的任何人 | 证书、发布版本签名、JWT RS/EdDSA |

`core.mac` 内置两大 MAC 家族：

- **[HMAC](#hmac)**（`core.mac.hmac`）—— 基于 SHA-256、SHA-384、SHA-512 与遗留 SHA-1 的通用带密钥哈希。支持任意密钥长度且可跨消息复用。默认选择 **HMAC-SHA-256**。
- **[Poly1305](#poly1305)**（`core.mac.poly1305`）—— 用于 `ChaCha20Poly1305` 内部的快速 16 字节**一次性**认证器。一个 Poly1305 密钥绝不可用于认证超过一条消息。

## 选择 MAC 原语 {#choosing-a-mac-primitive}

| 需求 | API | 标签大小 | 密钥纪律 |
|---|---|---|---|
| 通用消息认证（Cookie、Webhook、API 令牌、HKDF） | `hmac_sha256` / `verify_hmac_sha256`（`HmacSha256`） | `32` 字节 | 任意长度的可复用共享密钥（默认选择） |
| 在单一长期密钥下的高频签名/验证 | `PreparedHmacSha256` | `32` 字节 | 一次性预吸收内/外层填充块；请将该值视同秘密材料保护 |
| 宽输出 MAC 或 TLS 1.3 / JWT HS384 与 HS512 互操作 | `hmac_sha384` / `hmac_sha512`（`HmacSha384` / `HmacSha512`） | `48` / `64` 字节 | 可复用共享密钥；SHA-512 分组大小为 `128` 字节 |
| 遗留协议兼容性（RFC 4226 HOTP / RFC 6238 TOTP） | `hmac_sha1` / `verify_hmac_sha1`（`HmacSha1`） | `20` 字节 | 仅用于遗留线协议互操作；新协议请优先使用 `hmac_sha256` |
| 自定义 AEAD 或确保单次使用的认证器 | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` 字节 | **严格一次性** 32 字节密钥 —— 复用密钥会破坏认证性 |
| 同时需要机密性与完整性（认证加密） | [`core.security.aead`](/zh/docs/stdlib/security/aead)（`ChaCha20Poly1305`、`AesGcm`） | `16` 字节 | 自动管理每条消息的随机数（nonce）与标签派生 |

---

## HMAC {#hmac}

`core.mac.hmac` 以纯 Verum 实现 [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)：

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

双层哈希构造能够抵御针对 Merkle–Damgård 哈希上朴素 `H(key || message)` 方案的长度扩展攻击。

### API 表面 {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| 类型 / 函数 | 输出大小 | 方法 / 签名 | 典型用途 |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | 默认 MAC、TLS 1.3 SHA-256、JWT HS256、HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`、`mac(&self, data: &[Byte]) -> [Byte; 32]`、`verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | 预吸收内/外层填充，用于同一密钥下的重复 MAC 与恒定时间验证 |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384、JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512、宽输出密钥派生 |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`、`update(&mut self, &[Byte])`、`finalize(self)`、`verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | 遗留协议互操作（RFC 4226 HOTP、RFC 6238 TOTP） |

所有 `.verify(...)` 方法与 `verify_hmac_*` 独立函数均直接委托给 [`core.subtle.constant_time.constant_time_eq`](/zh/docs/stdlib/subtle)，避免调用方误入提前返回的 `==` 比较陷阱。

### 使用 `PreparedHmacSha256` 复用密钥 {#key-reuse-with-preparedhmacsha256}

当大量消息共享同一密钥时，`PreparedHmacSha256.new(key)` 会一次性吸收带密钥的内层与外层填充，并在每次 `mac(data)` 调用时分叉（fork）这些状态，从而避免重复的密钥填充与初始分组压缩。请将 `PreparedHmacSha256` 值视同秘密密钥材料保护。在原生 AOT 下执行返回数组的密码学调用需遵循[原生数组存储限制](/zh/docs/architecture/codegen#storage-of-array-call-results)单独验证。

### 快速开始 —— 签名与验证 Cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // 始终使用 constant_time_eq，绝不使用 `==`。
    constant_time_eq(&expected, tag)
}

fn main() {
    // 在生产环境中请从密钥管理器加载 32 字节密钥。
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### 流式处理 —— 大消息 {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` 与遗留互操作 {#hmacsha1-and-legacy-interop}

尽管 SHA-1 在数字签名中的抗碰撞性已被攻破，但 RFC 6151 指出 HMAC 的带密钥构造并不会以同样的方式崩溃。`HmacSha1` 与 `hmac_sha1` 专为强制要求 HMAC-SHA-1 的协议而设（尤其是 RFC 4226 HOTP 与 RFC 6238 TOTP 默认配置）。对于所有新协议，请优先选用 `hmac_sha256`。

### 参考测试向量（RFC 4231 / RFC 2202） {#reference-test-vectors-rfc-4231-rfc-2202}

对于重复 20 次的 `key = 0x0b` 与 `data = b"Hi There"`：

| 算法 | 预期标签（十六进制） |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### 安全性注意事项 {#security-considerations}

- **必须进行恒定时间验证。** 请使用 [`core.subtle.constant_time.constant_time_eq`](/zh/docs/stdlib/subtle) 比较标签，绝不要使用 `==`。
- **密钥长度。** RFC 2104 建议密钥长度至少与哈希输出长度 `L` 一致。长于分组大小（SHA-1/SHA-256 为 `64` B，SHA-384/SHA-512 为 `128` B）的密钥会被预哈希为 `L` 字节。
- **先验证再解析。** 在运行复杂的报文体解析器之前，先对线缆帧进行认证。
- **域分离密钥。** 请通过 HKDF 为每个协议派生独立的 HMAC 密钥，而不要跨上下文复用同一密钥。

---

## Poly1305 {#poly1305}

`core.mac.poly1305` 实现了 [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5)，这是一个基于 $\text{GF}(2^{130} - 5)$ 的 Wegman–Carter **一次性**认证器，从 32 字节密钥生成 16 字节标签。

:::caution{title="一次性密钥不变量 —— 绝不复用 Poly1305 密钥"}
在同一个 32 字节 Poly1305 密钥下认证两条不同的消息会泄露秘密参数 `r`，从而允许攻击者任意伪造标签。应用代码几乎总是应该使用 [`core.security.aead.chacha20_poly1305`](/zh/docs/stdlib/security/aead#chacha20-poly1305)，它会在每条消息中从 `ChaCha20(key, counter = 0, nonce)` 派生出全新的一次性密钥。仅当构建能够保证单次使用密钥的自定义 AEAD 或协议时，才应直接使用 `Poly1305`。
:::

### API 表面 {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// 流式接口
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// 一次性接口
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### 快速示例 {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### 算法与实现说明 {#algorithm-and-implementation-notes}

1. 将 32 字节一次性密钥拆分为 `r = key[0..16]`（低 16 字节）与 `s = key[16..32]`（高 16 字节）。
2. `Poly1305.new` 自动对 `r` 进行钳位（清除第 3、7、11、15 字节的高 4 位，以及第 4、8、12 字节的低 2 位）。
3. 每个 16 字节分组在 5 个 26 位 `UInt32` 支（limb）上累加，使用 `UInt64` 中间乘积并按模 $2^{130} - 5$ 执行惰性进位传播。
4. 最终约简使用无分支进位掩码，随后按模 $2^{128}$ 加上 `s` 并以小端序序列化。

`core.mac.poly1305` 完全以纯 Verum 执行，不依赖 C FFI 或额外的硬件加速特性开关。

### 参考测试向量（RFC 8439 §2.5.2） {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/mac/mod.vr` | 导出 `hmac` 与 `poly1305` 的伞形模块 |
| `core/mac/hmac.vr` | `HmacSha256`、`PreparedHmacSha256`、`HmacSha384`、`HmacSha512`、`HmacSha1` 及一次性函数 |
| `core/mac/poly1305.vr` | `Poly1305`、`Poly1305Key`、`Poly1305Tag` 与 `poly1305_mac` |

## 另请参阅 {#see-also}

- [`core.hash`](/zh/docs/stdlib/hash) —— 底层 SHA-2 与遗留 SHA-1 摘要
- [`core.security.kdf`](/zh/docs/stdlib/security/kdf) —— 基于 HMAC 构建的 HKDF 与 PBKDF2
- [`core.security.aead`](/zh/docs/stdlib/security/aead) —— ChaCha20-Poly1305 AEAD（推荐使用 Poly1305 的包装形式）
- [`core.subtle`](/zh/docs/stdlib/subtle) —— 时序安全标签比较（`constant_time_eq`）与内存清零
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)、[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231)、[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
