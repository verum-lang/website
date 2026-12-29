---
sidebar_position: 6
title: "aead — AEAD 密码算法（AES-GCM、ChaCha20-Poly1305）"
description: "带关联数据的认证加密（AEAD）。AES-128/256-GCM 与 ChaCha20-Poly1305。TLS 1.3 与 QUIC 所使用的 AEAD 层。"
status: partial
status_detail: "Ring 1.5（byte-primitive）。纯 Verum 实现的 AES-GCM 与 ChaCha20-Poly1305。core-tests/security/aead/{aes_gcm, chacha20_poly1305} 在解释器下通过；原生 AOT 仍受紧致字节数组字段降级的共同限制。"
locale: "zh"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b62839559b5ade59"
slug: "/zh/docs/stdlib/security/aead"
---

# `core.security.aead` — 认证加密 {#core-security-aead-authenticated-encryption}

**Ring 1.5（`byte-primitive`）— 纯 Verum 带关联数据的认证加密**

## 快速开始 {#quick-start}

使用 `chacha20_poly1305_seal` / `chacha20_poly1305_open` 对消息进行封装与解封，并验证篡改关联数据（AAD）会导致认证失败：

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // 篡改 AAD 会干净地导致认证失败
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## 什么是 AEAD，为什么它如此重要？ {#what-is-aead-and-why-does-it-matter}

**AEAD** 代表**带关联数据的认证加密**（**A**uthenticated **E**ncryption with **A**ssociated **D**ata）。对于可能在传输过程中遭篡改的数据，它是现代加密中*不可省略*的标准方案。

一次 AEAD 调用会同时完成三件事：

1. **加密**明文 → 密文（使用共享密钥与唯一 nonce）。
2. **认证**密文——生成一段简短的认证标签（16 字节），由接收方校验。
3. **认证关联数据（AAD）**——那些*不*被加密但*受*标签保护的额外字节（数据包头、路由元数据等）。

如果在传输过程中密文或 AAD 被篡改，解密会以 `TagMismatch` 错误干净地失败——明文绝不会暴露。这从根源上阻断了整类攻击：

- 密文中的**比特翻转**（经典的 CTR 模式攻击）。
- **填充预言机（Padding-oracle）**攻击（经典的 CBC 模式攻击）。
- 通用的**选择密文攻击**。

TLS 1.3（RFC 8446）强制要求使用 AEAD。QUIC（RFC 9001）强制要求使用 AEAD。TLS 1.2 中旧式的“先加密后 MAC（encrypt-then-MAC）”CBC 密码套件已被弃用，因为它们只是外挂式的 AEAD 拼接方案，许多实现在 MAC 验证细节上都曾出错。

如果你要加密将用于存储或传输的数据：请务必使用 AEAD。不要用原始 AES 加原始 HMAC，也不要用 CBC 加先 MAC 后加密。始终选择 AEAD。

## 两种 AEAD，统一的 API 形态 {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                     AEAD API（两者形态相同）                      │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  纯 Verum 实现      │              │  纯 Verum 实现 (ARX)      │
   │  TLS/QUIC 默认方案  │              │  恒定时间纯软件实现        │
   └────────────────────┘              └──────────────────────────┘
```

两种 AEAD 都暴露完全相同的 `encrypt(iv, aad, plaintext, &mut ct, &mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)` 契约，其中 AES-GCM 返回 `Result<(), GcmError>`，ChaCha20-Poly1305 返回 `Result<(), AeadError>`。

## 我应该选择哪种 AEAD？ {#which-aead-should-i-use}

| 场景 | 建议 |
|---|---|
| 具备 AES-NI 指令的服务器，批量加密 | AES-128-GCM 或 AES-256-GCM |
| 移动客户端，对功耗敏感 | ChaCha20-Poly1305 |
| 无 AES 硬件加速的嵌入式设备 | ChaCha20-Poly1305 |
| 需要长期（50 年以上）安全性 | AES-256-GCM |
| 静态数据落盘存储 | 任选其一——常见为 AES-256-GCM |
| 与 TLS 1.3 互操作 | 在握手阶段协商决定 |
| 与 QUIC 互操作 | 继承 TLS 1.3 的协商结果 |

拿不准时，请**遵循协议规范的推荐**。对于没有协议约束的新设计，**在具备 AES-NI 的主机上使用 AES-128-GCM，在无 AES-NI 的主机上使用 ChaCha20-Poly1305**——这正是 TLS 1.3 在实践中的协商方式。

## 三条铁律——请读两遍 {#the-three-hard-rules-read-twice}

1. **绝不要在同一密钥下复用 nonce。** 一次都不行。nonce 复用会*灾难性地*击穿 AES-GCM 与 ChaCha20-Poly1305——攻击者可以恢复认证密钥并伪造任意消息。标准库提供 AES-GCM 与 ChaCha20-Poly1305；当前不提供 AES-GCM-SIV 等抗 nonce 误用方案或扩展 nonce 的 XChaCha20-Poly1305。对于标准库提供的每一种算法，nonce 都必须**针对每个 `(key, message)` 保持唯一**。

2. **绝不要截断认证标签。** 完整的 16 字节标签才是认证强度的保证。将其截断为 8 或 12 字节会显著削弱抗伪造界限。

3. **绝不要暴露解密失败时的部分明文。** 本库已经强制保证了这一点：`decrypt` 会在暴露任何明文*之前*先验证标签。如果你直接调用更底层的原语，也必须维持这一不变量。

这些并非 Verum 特有的怪癖——而是通用的 AEAD 准则。每一套安全的 AEAD 部署都必须遵守它们。

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### 什么是 AES-GCM？ {#what-is-aes-gcm}

AES-GCM 将**计数器模式（Counter mode）**的 AES（用于机密性）与 **GHASH**（GF(2^128) 上的多项式哈希 MAC）结合在一起。定义于 [NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D)。自 TLS 1.2 起成为标准，并在 TLS 1.3 中成为强制要求。

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — 形态完全一致；密钥为 &AesKey256（32 字节）
```

### 12 字节 IV —— TLS/QUIC 惯例 {#12-byte-iv-the-tls-quic-convention}

我们的 API **仅**接受 12 字节的 IV。虽然 NIST SP 800-38D 也允许通过内部的 `GHASH(IV || 0^s || len(IV))` 推导来使用任意长度的 IV，但：

- 12 字节 IV 可直接使用 `J_0 = IV || 0x00000001` 构造（更快、更简洁）。
- 所有现代协议（TLS 1.3、QUIC、GCM-SIV 基础构件、IPsec ESP）都统一采用 12 字节标准。
- 非标准 IV 长度是常见的误用陷阱：回退的 GHASH 推导不仅会额外消耗一次 AES-ECB 分组计算，还会打乱 nonce 唯一性模型。

通过仅暴露 12 字节路径，我们让意外写出 nonce 复用的错误变得更加困难。

### 快速示例 {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // 封装（加密并生成标签）
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … 通过网络发送 ct + tag（以及 aad）…

    // 解封（验证标签并解密）
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 字节，来自你的密钥存储
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// encrypt/decrypt API 与 Aes128Gcm 完全相同
```

### 算法细节——面向专业读者 {#algorithm-for-professionals}

#### 初始化 {#setup}

```
H    = E_K(0^128)                    # “哈希子密钥” —— GHASH 密钥
J_0  = IV || 0x00 0x00 0x00 0x01     # 初始计数器（96 位 IV 情形）
```

#### 加密 {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # 从 J_0+1 开始的计数器模式加密
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # 认证标签
```

- `GCTR_K(counter, plain)` 将明文与 `E_K(counter)`、`E_K(counter+1)`、`E_K(counter+2)` 等逐块异或。
- `GHASH_H(X)` 是以 H 为密钥的 GF(2^128) 多项式哈希；约简多项式为 `x^128 + x^7 + x^2 + x + 1`。

#### 解密 {#decrypt}

*首先*验证标签：

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

标签比较使用 [`constant_time_eq`](/zh/docs/stdlib/subtle) —— 这对于防止时序攻击至关重要，否则攻击者可逐字节伪造认证标签。

### GHASH 内部机制与实现 {#ghash-internals-and-implementation}

GHASH 是 GF(2^128) 上的 Wegman-Carter 通用哈希。对于每个 16 字节分组，先将其异或进累加器，再在 GF(2^128) 上将累加器乘以 `H`。约简多项式按位反转后表示为 16 字节分组高字节中的 `0xE1` —— 参见 `core/security/aead/aes_gcm.vr`（`gf_mul`）。

`core.security.aead.aes_gcm` 是**纯 Verum** 实现，没有任何 C FFI 垫片，也没有单独的硬件加速特性开关。由于底层的纯 Verum AES 分组密码使用了 S-box 查表，在共享硬件上需要恒定时间纯软件执行时，请优先选用 `ChaCha20Poly1305`。

对于单次调用的线格式封装（`ciphertext || tag`），该模块还提供了 `aes128_gcm_seal`、`aes128_gcm_open`、`aes256_gcm_seal` 和 `aes256_gcm_open`。

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### 它是什么？ {#what-is-it}

RFC 8439 定义的 AEAD 构造，将 ChaCha20 与 Poly1305 配对。这一设计的精妙之处在于：

- **Poly1305 是一次性 MAC** —— 但该构造会通过 `ChaCha20(key, counter=0, nonce)` 为每条消息派生一个新的 Poly1305 密钥。
- 每个唯一的 `(key, nonce)` 对都会获得各自独立的 Poly1305 密钥。一次性密钥纪律由协议自动保证——你无需手动操心。
- 数据使用 `ChaCha20(key, counter=1..N, nonce)` 加密。
- 所有底层原语仅依赖 ADD、XOR 和整数乘法运算。**在软件实现中天然具备恒定时间特性。**

这使它成为移动端与嵌入式场景下的首选 AEAD。

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Nonce 类型别名：`cipher/chacha20.vr` 中的 `ChaChaNonce` 同样是 `[Byte; 12]`，因此可与 AEAD 参数中的 `[Byte; 12]` 类型互换使用。

### 快速示例 {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### 算法 —— RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# 从第一个 ChaCha20 分组派生一次性 Poly1305 密钥。
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# 从 counter=1 开始加密明文。
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# 构造 MAC 输入。
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# 计算标签。
tag = Poly1305(poly_key, mac_data)
```

验证过程：根据收到的密文与 AAD 重新计算 `tag`，使用 `constant_time_eq` 与传输过来的标签比较，当且仅当校验通过后才使用 `ChaCha20_XOR` 解密。

### 实现说明 {#implementation-notes}

`core.security.aead.chacha20_poly1305` 完全以纯 Verum 运行在 `core.security.cipher.chacha20` 与 `core.mac.poly1305` 之上，不包含查表操作，也没有单独的硬件加速特性开关。对于单次调用的 `ciphertext || tag` 封装，请使用 `chacha20_poly1305_seal` 与 `chacha20_poly1305_open`。

### 测试向量 —— RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## 安全注意事项——两种 AEAD 共有 {#security-considerations-shared-by-both-aeads}

### Nonce 唯一性——第一铁律 {#nonce-uniqueness-the-1-rule}

如果同一组 `(key, nonce)` 对加密了两条不同的消息，AES-GCM 和 ChaCha20-Poly1305 都会**灾难性崩溃**：

- 攻击者只需将两份密文异或，即可得到两份明文的异或结果——经典的流密码击穿。
- 更严重的是，攻击者可以恢复出认证密钥，并针对该 `(key, nonce)` 伪造任意消息。

确保唯一性的策略：

1. **基于计数器的 nonce** —— 为每个密钥维护一个 64 位计数器，将其序列化至 12 字节 nonce 的低 8 字节。这是 TLS / QUIC 最常见的构造。
2. **随机 96 位 nonce** —— 在达到生日界碰撞前大约可生成 `2^48` 个 nonce。适用于每个密钥仅加密数十亿条消息的场景。
3. **与序列号异或** —— TLS 1.3 实际上将其记录序列号异或到一个每个密钥固定的静态 IV 中。这种做法是确定性的，只要序列号不回绕就能保证唯一性。

Verum 的 API **不会**强制校验 nonce 唯一性——这是调用方的职责。如果你不确定如何处理，请查阅目标协议的规范做法。

### 消息长度限制 {#message-length-limits}

- **AES-GCM**：每条消息最大 `2^36 - 32 = ~64 GiB`。该限制源于 32 位计数器与 128 位分组大小。请在接近此上限前轮换密钥。
- **ChaCha20-Poly1305**：每条消息最大 `2^38 - 64 = 274_877_906_880` 字节（~256 GiB）（即 `(2^32 - 1) × 64`，因为计数器 `0` 用于派生一次性 Poly1305 密钥）。

实践中，TLS 1.3 会在远低于这些上限时轮换密钥（每 `2^24 ≈ 1600 万` 条记录轮换一次）。

### 标签伪造 {#tag-forgery}

两种 AEAD 都使用 128 位标签。伪造攻击平均需要 `2^128` 次猜测——在计算上不可行。请勿截断标签。

### 关联认证数据（AAD）语义 {#authenticated-associated-data-aad-semantics}

- AAD 只做认证，**不加密**。它以明文形式传输。
- 典型用途：协议头（TLS 记录类型、QUIC 数据包编号、路由元数据）。
- AAD 与明文以密码学方式绑定。在没有密钥的情况下修改任一方都会导致 `TagMismatch`。

请勿将机密信息放入 AAD。它是明文。

### 何时 ChaCha20-Poly1305 略微更安全 {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 相比 AES-GCM 有一项架构优势：它**不需要**恒定时间的 AES 实现（这在纯软件中很难做到）。在没有 AES-NI 的平台上，参考实现 AES 会成为容易遭受缓存时序攻击的路径；而 ChaCha20 在设计上天然具备时序安全性。

因此，AWS 建议在移动设备上进行客户端加密时使用 ChaCha20-Poly1305，Google 在 Android 上的 QUIC 实现也强烈倾向于使用它。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## 相关模块 {#related-modules}

- [`core.security.cipher.aes`](/zh/docs/stdlib/security/cipher#aes) —— 底层分组密码。
- [`core.security.cipher.chacha20`](/zh/docs/stdlib/security/cipher#chacha20) —— 底层流密码。
- [`core.mac.poly1305`](/zh/docs/stdlib/mac#poly1305) —— ChaCha20-Poly1305 内部使用的一次性 MAC。
- [`core.subtle.constant_time`](/zh/docs/stdlib/subtle) —— 恒定时间标签校验。
- [`core.security.kdf.hkdf`](/zh/docs/stdlib/security/kdf) —— 通常用于从共享密钥派生 AEAD 密钥。

## 参考资料 {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — AEAD 接口规范
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — ChaCha20-Poly1305 TLS 密码套件
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — TLS 1.3 中的 AEAD 用法
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC 数据包保护
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
