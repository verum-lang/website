---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "带密钥的消息认证码——HMAC-SHA-2 系列与 Poly1305 一次性认证器。"
status: unverified
locale: "zh"
canonicalId: "stdlib/mac"
canonicalSha256: "a0971a9da5da4c8e"
slug: "/zh/docs/stdlib/mac"
---

# `core.mac` — 消息认证码（带密钥） {#core-mac-message-authentication-codes-keyed}

## 什么是 MAC？为什么需要它？ {#what-is-a-mac-and-why-do-we-need-one}

**消息认证码**（Message Authentication Code，MAC）是一个固定长度的标签（tag），由以下两部分计算得出：

- 一条**消息**（任意字节），以及
- 一个**密钥**（由发送方与接收方共享）。

对于持有同一密钥的接收方而言，该标签证明了两件事：

1. **真实性（Authenticity）** — 消息确实来自持有该密钥的一方。
2. **完整性（Integrity）** — 消息在传输过程中未被篡改。

如果没有 MAC，能够修改网络传输字节的攻击者就可以伪造或篡改消息。TLS、QUIC、HTTP Cookie、API 令牌以及软件更新都在底层依赖 MAC。

### MAC vs. 哈希 vs. 签名 {#mac-vs-hash-vs-signature}

初学者常常会混淆这三者，它们之间的差异至关重要：

| 方案 | 是否需要秘密？ | 公开验证者？ | 典型用途 |
|---|---|---|---|
| 哈希（SHA-256） | ❌ 无密钥 | 任何人均可计算 | 校验和、文件标识 |
| MAC（HMAC） | ✅ 共享密钥 | 仅限密钥持有者 | TLS 记录完整性、Cookie |
| 签名（Ed25519） | ✅ 私钥（签名方）、公钥（验证方） | 持有公钥的任何人 | 证书签名、软件签名 |

当**双方**共享一个密钥时使用 MAC；当应当**只有签名方**能够生成标签时使用签名。

### 本模块提供的两种 MAC {#two-macs-ship-here}

Verum 标准库内置了两种 MAC，各自擅长不同的场景：

- **[HMAC](#hmac)** — 通用的带密钥哈希，构建于 SHA-2 之上。支持任意密钥长度和任意消息长度。广泛应用于 TLS 1.3 HKDF、JWT HS256/384/512、Cookie 签名等几乎所有场景。
- **[Poly1305](#poly1305)** — 一种**一次性**认证器。速度极快，但每个密钥只能使用**恰好一次**。将其与流密码（ChaCha20）配对即可构成完整的 AEAD，用于 `chacha20_poly1305` 内部。

如果你不确定该如何选择：请使用 **HMAC-SHA-256**。在 95% 的场景中它都是正确答案。

---

## HMAC {#hmac}

### 跨消息复用密钥 {#reuse-a-key-across-messages}

当多条消息共享同一密钥时，可挂载 `core.mac.hmac.PreparedHmacSha256`。`PreparedHmacSha256.new(key)` 会一次性吸收带密钥的内部填充与外部填充（inner and outer pads）。每次调用 `mac(data)` 都会借用该状态并返回一个新的 32 字节标签。请将预处理后的状态视为秘密密钥材料。PBKDF2-HMAC-SHA-256 在连续轮次中正是使用了这一操作。

VBC（Verum 字节码）已知答案测试检查了同一密钥下不同消息的标签、长度超过 SHA-256 分组长度的密钥以及多分组 PBKDF2 结果。原生执行对其数组处理需要单独验证。
[Verum 已知答案测试程序](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)
· [原生数组存储](/zh/docs/architecture/codegen#storage-of-array-call-results)。

### 什么是 HMAC？ {#what-is-hmac}

HMAC 定义于 [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)，是一种将任意哈希函数（SHA-256、SHA-384、SHA-512 等）转换为 MAC 的构造。它是使用共享密钥认证消息的事实工业标准。

该算法（直观形式）如下：

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

其中 `H` 是底层哈希函数。使用不同 XOR 填充进行的双重哈希可抵御长度扩展攻击（length-extension attacks），而朴素的 `H(key || message)` 构造则会遭到此类攻击的破坏。

### API {#api}

Verum 的 `core.mac` 提供了三种流式 HMAC 类型（每种 SHA-2 变体对应一个）以及三个一次性辅助函数：

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### 流式处理 — 适用于大消息 {#streaming-for-large-messages}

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

#### 一次性调用 — 适用于小消息的便捷接口 {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### 快速开始 — 签名 Cookie {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// 从机密存储加载，切勿硬编码
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // 使用 `to_list`；`vec` 并非 Verum 词汇
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ 必须使用 constant_time_eq，而非 `==`。请参阅下方的“安全性考量”章节。
    constant_time_eq(&expected, tag)
}
```

### 流式处理 — 适用于大消息 {#streaming-for-large-messages-1}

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

### 选择哪种 HMAC 变体？ {#which-hmac-variant}

| 你正在实现…… | 使用 |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 握手 | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 握手 | HMAC-SHA-384 |
| 使用 HS256 的 JWT | HMAC-SHA-256 |
| 使用 HS384 / HS512 的 JWT | HMAC-SHA-384 / -SHA-512 |
| 通用 API 令牌 | HMAC-SHA-256（仍具足够强度的最短标签） |
| 自定义协议，留足未来安全裕量 | HMAC-SHA-512（长期安全裕量） |

### 算法原理 — 面向专业人士 {#algorithm-for-professionals}

RFC 2104 §2。给定分组大小 `B`（取决于哈希函数：SHA-256 为 64，SHA-384/512 为 128）以及输出大小 `L`：

```
1. If len(key) > B:   key' = H(key)         # 预哈希密钥
   else if len(key) < B:  key' = key || 0x00...0   # 零填充至 B
   else:                 key' = key

2. ipad = 0x36...0x36 (B 字节)
   opad = 0x5C...0x5C (B 字节)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verum 的 `HmacSha256.new` 会在构造时预计算 `(key' XOR ipad)` 并预置内部哈希状态，因此 `update` 调用可直接向内部压缩函数馈入数据——相比普通 SHA-256 没有任何额外的逐字节开销。

### 测试向量 — RFC 4231 {#test-vectors-rfc-4231}

全部三种变体均通过了 [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231) 中的所有测试向量。抽检示例：

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### 安全性考量 {#security-considerations}

- **必须使用常量时间比较。** 使用 `==` 比较标签会引入时序侧信道——攻击者可以通过测量响应时间逐字节推断出标签。请务必使用 [`constant_time_eq`](/zh/docs/stdlib/subtle)。

- **密钥长度。** RFC 2104 建议密钥长度 ≥ L（输出长度）字节。较短的密钥虽可工作，但会降低抗暴力破解裕量；长于 B（分组大小）的密钥会被预哈希为 L 字节。

- **HMAC vs. `hash(key || msg)`。** 后者对于 Merkle-Damgård 结构的哈希函数（SHA-2）是不安全的，因为存在长度扩展攻击。切勿自行拼凑 MAC，请使用 HMAC。

- **底层采用常量时间哈希。** 所有三种 SHA-2 变体在原生实现上均为常量时间（对输入字节无分支依赖），因此 HMAC 自动继承了这一属性。

- **算法敏捷性（Algorithm agility）。** 下游协议（TLS 1.3、JWT 等）会在运行时协商 HMAC 变体。你的代码应当能够接受与所协商密码套件相匹配的任意变体。

### 常见错误 {#common-mistakes}

1. **在未先验证的情况下对不可信数据使用 HMAC。** 如果载荷解析器在畸形输入上崩溃，标签检查就永远不会执行。务必遵循：解析长度 → 验证标签 → 解析正文。

2. **跨协议复用密钥。** HMAC 密钥应当做到*域分离（domain-separated）*：每个协议使用独立密钥，必要时通过 HKDF 从主密钥派生。

3. **截断标签。** 某些协议会将 HMAC-SHA-256 截断为 16 字节（“HMAC-SHA-256-128”）。这会将安全强度从 128 位削弱至 64 位（生日界）。除非规范明确要求（如用于 JWT JWS 的 TLS 1.3 场景可以；你自研的临时协议则不应如此），否则不要截断。

---

## Poly1305 {#poly1305}

### 什么是 Poly1305？ {#what-is-poly1305}

Poly1305 定义于 [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)，是一种 **Wegman-Carter 一次性认证器**。它根据一个 32 字节密钥和任意长度的消息生成一个 16 字节标签，具有以下特点：

- **极快** — 在软件实现中比 HMAC-SHA-256 快约 10 倍。
- **一次性** — 每个密钥必须**恰好使用一次**，绝无例外。复用密钥会使攻击者能够从两个标签中恢复出密钥。

“一次性”限制听起来令人望而生畏，但实际上很容易满足：将 Poly1305 与一个每条消息都从 `(key, nonce)` 对派生新密钥的流密码配对即可。这正是 ChaCha20-Poly1305 AEAD 的做法——Poly1305 密钥取自 `ChaCha20(key, counter=0, nonce)` 的前 32 字节。

### 何时直接使用 Poly1305 {#when-to-use-poly1305-directly}

几乎从不。请改用 [`chacha20_poly1305` AEAD](/zh/docs/stdlib/security/aead)——它会为你处理每条消息的密钥派生，并将认证与加密结合在一起。

`Poly1305` 类型之所以对外公开，是因为：

- 你可能正在实现一个以不同方式使用 Poly1305 的**自定义 AEAD**（例如嵌套认证方案的内层，或用于学术研究的变体）。
- 你可能正在集成一个直接配合临时密钥使用 Poly1305 的协议（例如 WireGuard 的 `mac1` / `mac2` 字段）。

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

// 流式处理
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// 一次性调用
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### 快速示例 {#quick-example}

```verum
// ⚠ 切勿对同一密钥使用两次 Poly1305！
// 实际用法：通过 ChaCha20(master_key, counter=0, nonce) 派生 `poly_key`。
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... 接收方重新计算相同标签，并使用 constant_time_eq 进行比较 ...
```

### 算法原理 — 面向专业人士 {#algorithm-for-professionals-1}

RFC 8439 §2.5。在素数域 GF(2^130 − 5) 上运算：

```
1. 将 32 字节密钥拆分为 r（低 16 字节）与 s（高 16 字节）。
2. 钳位 r：清除字节 3、7、11、15 的高 4 位，以及字节 4、8、12 的低 2 位。
3. 累加器 a = 0。
4. 对输入的每个 16 字节分组 m（最后一个分组在末尾内容字节之后补上 0x01 并零填充）：
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    （按小端序序列化）
```

第 4 步中的 `2^128` 项是附加在每个完整分组上的隐式“1”比特；不足一组的末尾分组则将该比特显式放置在填充后的分组内部。

Verum 的参考实现将 `a` 存储为 `UInt32` 中的五个 26 位 limb，在 `UInt64` 中间值上采用教科书式延迟约简乘法，并在每个分组后传播一次进位。最终约简通过进位掩码使用常量时间条件减法完成（不存在依赖秘密值的分支）。

`@cfg(feature = "crypto-accel")` 会将内部乘法替换为采用延迟约简的 AVX2 / NEON 向量化变体——典型吞吐量为 2–4 GiB/s，而参考实现约为 100 MiB/s。

### 钳位（Clamping）原理 {#clamping-rationale}

对 `r` 进行钳位（将特定位掩码置 0）是使 Poly1305 具备信息论意义上一次性安全性的关键。钳位操作保证了在均匀随机的钳位后 `r` 下，`r * (a + m + 2^128) mod p` 的分布几乎均匀——从而使标准的 Wegman-Carter 通用哈希界得以成立。

跳过或修改钳位操作会**彻底破坏安全性论证**。`Poly1305.new` 会自动执行钳位——切勿绕过它。

### 安全性考量 {#security-considerations-1}

- **一次性密钥，毫无例外。** 对两条不同消息复用相同的 `(r, s)` 会使攻击者恢复出 `r` 并伪造任意标签。AEAD 构造正是为了通过为每个随机数（nonce）派生新密钥来防止这种情况发生。

- **标签长度为 16 字节。** 切勿截断。128 位标签是 Poly1305 的标准输出；更短的标签会使安全性降至可接受阈值以下。

- **常量时间验证。** 与 HMAC 相同原则——使用 [`constant_time_eq`](/zh/docs/stdlib/subtle) 比较标签，而非 `==`。

- **Poly1305 不是哈希函数。** `(r, s)` 密钥是其安全性的核心组成部分；无密钥的 Poly1305 没有任何意义。

### 测试向量 — RFC 8439 {#test-vectors-rfc-8439}

抽检示例（RFC 8439 §2.5.2）：

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = 已嵌入测试中；完整的 32 字节密钥：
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

- [`core.hash.crypto`](/zh/docs/stdlib/hash) — HMAC 所构建于其上的 SHA-2 原语。
- [`core.security.kdf.hkdf`](/zh/docs/stdlib/security/kdf) — 使用 HMAC 作为其底层 PRF。
- [`core.security.aead`](/zh/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD，即 Poly1305 在 TLS / QUIC 中的实际使用方式。
- [`core.subtle.constant_time`](/zh/docs/stdlib/subtle) — 常量时间标签比较（强制要求）。

## 参考资料 {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message Authentication" (1996) — HMAC 安全性证明。
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
