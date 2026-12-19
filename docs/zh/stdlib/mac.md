---
sidebar_position: 7
title: "mac — HMAC 与 Poly1305"
description: "带密钥的消息认证码——HMAC-SHA-2 系列与 Poly1305 一次性认证器。"
locale: "zh"
canonicalId: "stdlib/mac"
canonicalSha256: "192120d0b561beed"
slug: "/zh/docs/stdlib/mac"
---

# `core.mac` — 消息认证码（带密钥） {#core-mac-message-authentication-codes-keyed}

## 什么是 MAC，为什么需要它？ {#what-is-a-mac-and-why-do-we-need-one}

**消息认证码**（MAC）是一个固定大小的标签，由以下两项计算得出：

- **消息**（任意字节），以及
- **密钥**（在发送方与接收方之间共享）。

该标签向持有同一密钥的任何一方证明两件事：

1. **真实性** —— 消息确实来自拥有该密钥的人。
2. **完整性** —— 消息在传输过程中未被篡改。

如果没有 MAC，能够修改传输中字节的攻击者就可以伪造或篡改消息。TLS、QUIC、HTTP Cookie、API 令牌、软件更新——底层都依赖 MAC。

### MAC vs. 哈希 vs. 签名 {#mac-vs-hash-vs-signature}

初学者经常混淆这三者。其区别至关重要：

| 方案 | 是否保密？ | 公开验证者？ | 用途 |
|---|---|---|---|
| 哈希（SHA-256） | ❌ 无密钥 | 任何人均可计算 | 校验和、文件标识 |
| MAC（HMAC） | ✅ 共享密钥 | 仅密钥持有者 | TLS 记录完整性、Cookie |
| 签名（Ed25519） | ✅ 私钥（签名者）、公钥（验证者） | 任何拥有公钥者 | 证书签名、软件签名 |

当**双方**共享一个密钥时使用 MAC。当**只有签名者**应能生成标签时使用签名。

### 内置的两种 MAC {#two-macs-ship-here}

Verum 标准库提供两种 MAC，各自擅长不同场景：

- **[HMAC](#hmac)** —— 通用带密钥哈希。基于 SHA-2 构建，支持任意密钥大小和任意消息大小。用于 TLS 1.3 HKDF、JWT HS256/384/512、Cookie 签名等几乎所有场景。
- **[Poly1305](#poly1305)** —— **一次性**认证器。速度极快，但每个密钥**只能使用一次**。将其与流密码（ChaCha20）配对即可构成完整的 AEAD，用于 `chacha20_poly1305` 内部。

如果不确定选哪一种：使用 **HMAC-SHA-256**。在 95% 的场景中这都是正确答案。

---

## HMAC {#hmac}

### 跨消息复用密钥 {#reuse-a-key-across-messages}

当多条消息使用同一密钥时，挂载 `core.mac.hmac.PreparedHmacSha256`。`PreparedHmacSha256.new(key)` 会一次性吸收带密钥的内外填充块。每次调用 `mac(data)` 都会借用该状态并返回一个全新的 32 字节标签。请将预处理后的状态视为密钥材料。PBKDF2-HMAC-SHA-256 使用此操作进行连续多轮迭代。

VBC（Verum 字节码）已知答案测试检查同一密钥下不同消息的标签、超过 SHA-256 块大小的密钥以及多块 PBKDF2 结果。原生执行需要针对其数组处理进行单独验证。[Verum 已知答案程序](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr) · [原生数组存储](/zh/docs/architecture/codegen#storage-of-array-call-results)。

### 什么是 HMAC？ {#what-is-hmac}

HMAC 定义于 [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)，是一种将任意哈希函数（SHA-256、SHA-384、SHA-512 等）转化为 MAC 的构造。它是使用共享密钥认证消息的事实行业标准。

算法直观表达如下：

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

其中 `H` 是底层哈希函数。使用不同 XOR 填充进行双重哈希，可以抵御原本会破坏朴素 `H(key || message)` 构造的长度扩展攻击。

### API {#api}

Verum 的 `core.mac` 提供了三种流式 HMAC 类型（每种 SHA-2 变体对应一个）以及三个单次辅助函数：

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### 流式 —— 适用于大型消息 {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize 返回 [Byte; 48]
// HmacSha512 — finalize 返回 [Byte; 64]
```

#### 单次 —— 适用于小型消息的便捷接口 {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### 快速上手 —— 签名 Cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// 从密钥管理中加载，切勿硬编码
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // 使用 `to_list`；`vec` 并非 Verum 术语
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ 使用 constant_time_eq，切勿用 `==`。参见下文“安全注意事项”一节。
    constant_time_eq(&expected, tag)
}
```

### 流式 —— 适用于大型消息 {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### 选用哪种 HMAC 变体？ {#which-hmac-variant}

| 你正在实现…… | 选用 |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 握手 | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 握手 | HMAC-SHA-384 |
| 使用 HS256 的 JWT | HMAC-SHA-256 |
| 使用 HS384 / HS512 的 JWT | HMAC-SHA-384 / -SHA-512 |
| 通用 API 令牌 | HMAC-SHA-256（已足够且标签最短） |
| 自定义协议、面向未来的安全余量 | HMAC-SHA-512（长期安全余量） |

### 算法细节 —— 面向专业开发者 {#algorithm-for-professionals}

RFC 2104 §2。给定块大小 `B`（取决于哈希：SHA-256 为 64，SHA-384/512 为 128）与输出大小 `L`：

```
1. If len(key) > B:   key' = H(key)         # 预哈希密钥
   else if len(key) < B:  key' = key || 0x00...0   # 零填充至 B
   else:                 key' = key

2. ipad = 0x36...0x36 (B 字节)
   opad = 0x5C...0x5C (B 字节)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verum 的 `HmacSha256.new` 在构造时即预计算 `(key' XOR ipad)` 并预置入内部哈希状态，因此后续 `update` 调用可直接送入内部压缩函数——相较于普通 SHA-256，每字节零额外开销。

### 测试向量 —— RFC 4231 {#test-vectors-rfc-4231}

三种变体均通过 [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231) 中的全部测试向量。抽检结果：

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### 安全注意事项 {#security-considerations}

- **必须使用恒定时间比较。** 使用 `==` 比较标签会引入时序侧信道——攻击者可以通过测量响应时间逐字节推断出标签。请始终使用 [`constant_time_eq`](/zh/docs/stdlib/subtle)。

- **密钥长度。** RFC 2104 建议密钥长度 ≥ L（输出大小）字节。更短的密钥虽可工作，但会降低抗暴力破解余量。长于 B（块大小）的密钥会被预哈希为 L 字节。

- **HMAC 与 `hash(key || msg)` 的对比。** 后者对于 Merkle-Damgård 结构哈希（SHA-2）而言因长度扩展攻击而是不安全的。切勿自行拼装 MAC，请使用 HMAC。

- **底层恒定时间哈希。** 所有三种 SHA-2 变体在原生实现上均为恒定时间（对输入字节无分支依赖）。因此 HMAC 继承了这一特性。

- **算法敏捷性。** 下游协议（TLS 1.3、JWT 等）会在运行时协商 HMAC 变体。你的代码应当能够接受与所协商密码套件相匹配的任意变体。

### 常见错误 {#common-mistakes}

1. **在未先验证的情况下对不可信数据使用 HMAC。** 如果载荷解析器在畸形输入上崩溃，标签校验就永远不会执行。务必遵循：解析长度 → 验证标签 → 解析主体。

2. **跨协议复用密钥。** HMAC 密钥应当*域隔离*：每个协议使用一个密钥，如有需要可通过 HKDF 从主密钥派生。

3. **截断标签。** 某些协议会将 HMAC-SHA-256 截断为 16 字节（“HMAC-SHA-256-128”）。这会将安全强度从 128 位降至 64 位（生日界）。除非规范明确要求，否则不要截断（例如 TLS 1.3 或 JWT JWS 可以；你临时自研的协议不行）。

---

## Poly1305 {#poly1305}

### 什么是 Poly1305？ {#what-is-poly1305}

Poly1305 定义于 [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)，是一种 **Wegman-Carter 一次性认证器**。它根据 32 字节密钥和任意长度的消息生成 16 字节标签，并具有以下特点：

- **极快** —— 软件实现比 HMAC-SHA-256 快约 10×。
- **一次性** —— 密钥**必须恰好只使用一次**，绝对不能例外。复用密钥会让攻击者从两个标签中直接恢复出密钥。

“一次性”限制听起来很苛刻，但其实很容易满足：将 Poly1305 与流密码配对，每条消息都从 `(key, nonce)` 对派生出全新密钥。这正是 ChaCha20-Poly1305 AEAD 的做法——Poly1305 密钥就是 `ChaCha20(key, counter=0, nonce)` 的前 32 个字节。

### 何时直接使用 Poly1305 {#when-to-use-poly1305-directly}

几乎从不。请改用 [`chacha20_poly1305` AEAD](/zh/docs/stdlib/security/aead)——它会为你处理每条消息的密钥派生，并将认证与加密结合在一起。

`Poly1305` 类型之所以公开暴露，是因为：

- 你可能在实现一个以不同方式使用 Poly1305 的**自定义 AEAD**（例如嵌套认证方案的内层，或用于学术研究的变体）。
- 你可能在集成一个直接使用 Poly1305 搭配临时密钥的协议（例如 WireGuard 的 `mac1` / `mac2` 字段）。

如果两者都不适用：请直接使用 `chacha20_poly1305` 或 HMAC。

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// 流式
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// 单次
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### 快速示例 {#quick-example}

```verum
// ⚠ 切勿对 Poly1305 两次使用同一密钥！
// 实际用法：通过 ChaCha20(master_key, counter=0, nonce) 派生 `poly_key`。
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... 接收方重新计算同一标签，并使用 constant_time_eq 进行比较 ...
```

### 算法细节 —— 面向专业开发者 {#algorithm-for-professionals-1}

RFC 8439 §2.5。在素域 GF(2^130 − 5) 中运算：

```
1. 将 32 字节密钥拆分为 r（低 16 B）与 s（高 16 B）。
2. 钳位（Clamp）r：清除字节 3,7,11,15 的高 4 位以及字节 4,8,12 的低 2 位。
3. 累加器 a = 0。
4. 对输入的每个 16 字节块 m（最后一个块零填充，并在最后一个内容字节之后附加 0x01）：
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    （按小端序序列化）
```

第 4 步中的 `2^128` 项是附加到每个完整块上的隐式“1”位；较短的末尾块则将该位显式放在填充块内。

Verum 的参考实现将 `a` 存储为 `UInt32` 中的五个 26 位分肢（limb），使用教科书式乘法与惰性约减进入 `UInt64` 中间值，并在每块结束后传播一次进位。最终约减通过进位掩码使用恒定时间条件减法（无依赖秘密值的分支）。

`@cfg(feature = "crypto-accel")` 会将内部乘法替换为使用惰性约减的 AVX2 / NEON 向量化变体——典型吞吐量为 2–4 GiB/s，而参考实现约为 ~100 MiB/s。

### 钳位原理 {#clamping-rationale}

对 `r` 进行钳位（将特定位掩码置 0）是使 Poly1305 具备信息论一次性安全性的关键。钳位保证了在均匀随机钳位后的 `r` 上，`r * (a + m + 2^128) mod p` 的分布几乎均匀——从而使标准的 Wegman-Carter 通用哈希界得以适用。

跳过或修改钳位操作**会彻底破坏其安全性论证**。`Poly1305.new` 会自动执行钳位——切勿绕过它。

### 安全注意事项 {#security-considerations-1}

- **一次性密钥，毫无例外。** 对两条不同消息复用同一 `(r, s)` 会让攻击者恢复出 `r` 并伪造任意标签。AEAD 构造的存在正是为了通过为每个 nonce 派生全新密钥来避免这一问题。

- **标签长度为 16 字节。** 切勿截断。128 位标签是 Poly1305 的标准输出；更短的标签会使安全性低于可接受阈值。

- **恒定时间验证。** 与 HMAC 规则相同——使用 [`constant_time_eq`](/zh/docs/stdlib/subtle) 比较标签，而不要使用 `==`。

- **Poly1305 不是哈希函数。** `(r, s)` 密钥是安全性的核心组成部分；无密钥的 Poly1305 没有任何意义。

### 测试向量 —— RFC 8439 {#test-vectors-rfc-8439}

抽检（RFC 8439 §2.5.2）：

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = 已嵌入在测试中；完整 32 字节密钥：
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## 相关模块 {#related-modules}

- [`core.hash.crypto`](/zh/docs/stdlib/hash) —— HMAC 所基于的 SHA-2 原语。
- [`core.security.kdf.hkdf`](/zh/docs/stdlib/security/kdf) —— 使用 HMAC 作为底层 PRF。
- [`core.security.aead`](/zh/docs/stdlib/security/aead) —— ChaCha20-Poly1305 AEAD，即 Poly1305 在 TLS / QUIC 中的实际使用方式。
- [`core.subtle.constant_time`](/zh/docs/stdlib/subtle) —— 恒定时间标签比较（强制要求）。

## 参考文献 {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message Authentication" (1996) —— HMAC 安全性证明。
- Bernstein, "The Poly1305-AES message-authentication code" (2005)。
