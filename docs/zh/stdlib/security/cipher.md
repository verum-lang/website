---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: 分组密码（AES）与流密码（ChaCha20）原语。由 AEAD 构造内部使用；极少直接使用。
status: partial
status_detail: "Ring 1.5（字节原语层）。纯 Verum 实现的 AES-128/256 与 ChaCha20。core-tests/security/cipher/{aes, chacha20} 在解释器下通过；单分组 AES FIPS 197 向量在解释器与 AOT 上均可通过。"
locale: "zh"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "3b57976ab0e9f854"
slug: "/zh/docs/stdlib/security/cipher"
---

# `core.security.cipher` — 对称密码 {#core-security-cipher-symmetric-ciphers}

**Ring 1.5（`byte-primitive`）—— 纯 Verum 实现的 AES-128/256 分组密码与 ChaCha20 流密码**

## 快速开始 {#quick-start}

使用 NIST FIPS 197 附录 B 测试向量对单个 16 字节分组进行加密与解密（对于应用数据，请优先使用 [`core.security.aead`](/zh/docs/stdlib/security/aead)）：

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // NIST FIPS 197 附录 B 密钥与明文分组
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // FIPS 197 附录 B 密文以 0x39, 0x25, 0x84, 0x1d 开头
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## 两种密码算法，均通过 AEAD 使用 {#two-ciphers-both-used-through-aead}

Verum 内置两种对称密码，各自属于不同的*密码家族*：

- **AES** — 一种*分组密码*。每次加密或解密一个固定大小的分组（16 字节）。分组密码只有包装在某种*工作模式*（CTR、GCM、CBC、ECB 等）中时才成为实用的加密方案。
- **ChaCha20** — 一种*流密码*。生成密钥流并与明文进行异或（XOR）。天然支持加密任意长度的数据；无需分组，也无需填充。

在生产环境的 Verum 代码中，你几乎永远不需要直接使用它们——而是使用 [`aead`](/zh/docs/stdlib/security/aead) 层，它将每种密码与认证器配对，提供 TLS 1.3 和 QUIC 所需的完整封装/解封（seal/open）API。

存在此模块的原因如下：

1. AEAD 构造需要一个清晰、隔离、可审计的密码核心。将加密与认证分离可以使审计路径更清晰。
2. 某些协议确实合法地使用原始密码——例如 QUIC 的**包头保护（header protection）**使用单分组 AES（无工作模式）来掩码数据包编号。它直接基于 `aes.vr` 构建，绕过了 AEAD 层。
3. 在极少数情况下，应用程序需要定制的密钥流异或用法（例如自定义的流式协议）。

如果你需要加密应用数据，**请跳过本页，直接使用 [`aead`](/zh/docs/stdlib/security/aead)。**

## 底层使用哪种密码算法？ {#which-cipher-underneath}

这一选择主要体现在 AEAD 层中：

| AEAD | 底层密码 | 纯软件恒定时间行为 |
|---|---|---|
| AES-128-GCM | AES-128 | 查表式纯 Verum 参考实现（参见[侧信道](#side-channels)） |
| AES-256-GCM | AES-256 | 查表式纯 Verum 参考实现（256 位密钥） |
| ChaCha20-Poly1305 | ChaCha20 | 在纯软件中天然恒定时间执行（仅使用 ARX 运算，无查表） |

选型指南：

- 当需要在纯软件中获得可预测的恒定时间行为，或需要部署到多样化硬件上时，优先选择 **ChaCha20-Poly1305**。
- 当协议兼容性要求使用 AES-GCM（例如 TLS 1.3 / QUIC 套件），或明确要求 256 位密钥安全余量时，使用 **AES-128-GCM** 或 **AES-256-GCM**。

---

## AES — `core.security.cipher.aes` {#aes}

### 什么是 AES？ {#what-is-aes}

AES（高级加密标准，Advanced Encryption Standard）是世界上部署最广泛的对称密码（NIST FIPS 197，2001）。分组大小为 128 位，密钥长度为 128/192/256 位。Verum 支持 128 和 256 位——刻意省略了 AES-192，因为没有现代协议会协商使用它。

AES 本身不是一个完整的加密方案——它是一个伪随机置换（PRP）。输入一个 16 字节分组和密钥，输出一个 16 字节的变换后分组。要加密更长的数据，必须将其与**工作模式**结合——AEAD 使用 CTR/GCM，遗留系统互操作使用 CBC，仅极少数特殊用途使用单分组 ECB（如 QUIC 包头保护）。

### API {#api}

```verum
mount core.security.cipher.aes.{
    // 固定常量
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — 轮数
    AES128_NK,                   // 4  — 以 u32 字计的密钥长度
    AES128_RK_WORDS,             // 44 — 轮密钥 u32 字总数

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // 强类型密钥与轮密钥状态
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // 操作
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### 概念：轮密钥、SubBytes、ShiftRows、MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES 按以下流程处理每个 16 字节分组：

1. **初始密钥加**（将分组与第 0 轮密钥异或）。
2. 若干轮**完整轮**（AES-128 为 9 轮，AES-256 为 13 轮），每轮包含：
   - **SubBytes** — 通过固定的 256 项 S-盒（S-box）替换每个字节。
   - **ShiftRows** — 在状态矩阵中循环移位字节位置。
   - **MixColumns** — 在 GF(2^8) 上将每一列乘以固定多项式，使每个字节扩散到整列。
   - **AddRoundKey** — 与下一轮密钥异或。
3. 一轮**最终轮**，与完整轮相同，但省略 MixColumns。

轮密钥序列（AES-128 为 44 个 `UInt32`，AES-256 为 60 个）通过 `RoundKeys128.expand` 或 `RoundKeys256.expand` 从密码密钥一次性扩展得到。将其保存下来可以让分组操作跳过在每个分组上的重复派生。

### 快速示例：加密单个分组 {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 附录 C.1 — 标准的 AES-128 测试向量。
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a（十六进制）
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### 单分组解密（FIPS 197 §5.3） {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` 与 `aes256_decrypt_block` 实现了 FIPS 197 §5.3 的逆密码（`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`），按逆轮次顺序遍历**同一份**已扩展的 `RoundKeys128` / `RoundKeys256` 轮密钥表，因此调用方无需单独维护解密密钥编排。

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

诸如 AES-GCM 的现代 AEAD 模式基于计数器模式，加密与解密均只调用 `aes128_encrypt_block` / `aes256_encrypt_block`。逆分组函数仅供需要与分组模式协议互操作的调用方使用；对于应用数据，请始终优先使用 [`core.security.aead`](/zh/docs/stdlib/security/aead)。

### 为什么没有 AES-192？ {#why-no-aes-192}

AES-192 提供了介于 AES-128 与 AES-256 之间的安全性，但代价是别扭且在协议中极少使用的密钥长度（24 字节）。TLS 1.3 不协商 AES-192，QUIC 也不协商使用它。排除它可以减小审计面。

### 算法深入解析（面向专业读者） {#algorithm-deep-dive-for-professionals}

#### 密钥扩展（FIPS 197 §5.2） {#key-expansion-fips-197-5-2}

对于 AES-128（Nk = 4，Nr = 10，共 `Nk × (Nr+1) = 44` 个 u32 字）：

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

对于 AES-256（Nk = 8，Nr = 14，共 `4 * 15 = 60` 个字），循环还会按照规范执行 `if i mod Nk == 4: temp = SubWord(temp)`——每隔 4 个字多出一次 SubWord，以补偿更长的密钥编排。

Verum 的 `RoundKeys128.expand` 与 `RoundKeys256.expand` 是上述规范的直接翻译。

#### 轮函数（FIPS 197 §5.1 与 §5.3） {#round-function-fips-197-5-1-5-3}

正向轮通过 256 字节的正向 S-盒（`SBOX`）读取 16 个状态字节，直接映射 ShiftRows 的列索引，应用 MixColumns，再与轮密钥异或。

**MixColumns** 在 GF(2^8) 上将每一列乘以多项式 `{03}x^3 + {01}x^2 + {01}x + {02}`。辅助函数 `xtime` 实现乘以 `{02}`（左移并使用约简多项式 `{1b}`）；`xtime(x) ^ x` 即得到 `{03}x`。逆向轮使用 `INV_SBOX`，并组合调用 `xtime` 构造用于 `InvMixColumns` 的 GF(2^8) 乘子 `{09}`、`{0b}`、`{0d}`、`{0e}`。

#### 有限域算术 {#field-arithmetic}

GF(2^8) 元素表示为 `Byte`（无符号 8 位整数）。AES 的约简多项式为 `x^8 + x^4 + x^3 + x + 1`（即 9 位值 `0x11b`）。`xtime` 将字节左移 1 位、掩码截断为 8 位、测试最高位（`b & 0x80`），并在该位为 1 时条件异或 `0x1B`。

### 侧信道 {#side-channels}

`core/security/cipher/aes.vr` 提供的是纯 Verum 参考实现，使用 256 字节查找表（`SBOX` 与 `INV_SBOX`）以及 `xtime` 中的数据相关分支。**对 256 字节 S-盒的查表访问在共享硬件上容易受到缓存时序（cache-timing）攻击**——同处一块物理 CPU 上的攻击者可以观察缓存行访问并统计恢复密钥字节。硬件 AES-NI / ARMv8 密码扩展替换不属于纯 Verum 参考模块的一部分。

当在缺乏硬件 AES 指令的共享或不可信硬件上需要恒定时间软件执行时，请优先使用 **ChaCha20**（通过 [`core.security.aead.chacha20_poly1305`](/zh/docs/stdlib/security/aead#chacha20-poly1305)），它仅使用恒定时间的 ARX 运算。

### 测试向量 — FIPS 197 附录 C {#test-vectors-fips-197-appendix-c}

单分组 AES-128（FIPS 197 附录 C.1）与 AES-256（附录 C.3）的加密/解密往返测试向量在解释器与 AOT 执行下均与已发布的 FIPS 197 输出一致。

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### 什么是 ChaCha20？ {#what-is-chacha20}

ChaCha20 是由 Daniel J. Bernstein 设计的流密码，在 [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) 中标准化。主要特性：

- 256 位密钥、96 位 Nonce（IETF 变体）、32 位计数器。
- 为每个 `(key, counter, nonce)` 生成一个 64 字节的密钥流块。
- 加密 = 明文 XOR 密钥流。解密过程完全相同。
- **在软件中天然恒定时间执行。** 没有查表，没有数据相关的分支，仅在 32 位字上执行 ADD / XOR / ROT。

在以下场景中为首选方案：

- 没有 AES 硬件加速的平台（移动端、嵌入式、较老的 CPU）。
- 对可预测的恒定时间软件执行有严格要求的场景。
- TLS 1.3 的 `TLS_CHACHA20_POLY1305_SHA256` 密码套件。

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### 快速示例：原始密钥流 {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### 快速示例：加密与解密消息 {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // 依据 RFC 8439，counter=1
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // 解密与加密完全相同 — XOR 是其自身的逆运算
    xor_stream(key, nonce, ct.as_slice())
}
```

### 计数器起始值 {#counter-starting-value}

- 计数器 **0** 保留用于在 ChaCha20-Poly1305 AEAD 中派生一次性 Poly1305 密钥。
- 计数器 **1** 是正文加密的起始位置。

如果你在 AEAD 之外使用原始 ChaCha20：需要完整密钥流时请从 `counter = 0` 开始；如果为了互操作而遵循 RFC 8439 惯例，请从 `counter = 1` 开始。

### 算法（面向专业读者） {#algorithm-for-professionals}

#### 状态矩阵（RFC 8439 §2.3） {#the-state-matrix-rfc-8439-2-3}

ChaCha20 在一个 4×4 的 `UInt32` 矩阵上运行：

```
row 0:  c   c   c   c       constants "expand 32-byte k" in little-endian
row 1:  k0  k1  k2  k3      key words 0..4
row 2:  k4  k5  k6  k7      key words 4..8
row 3:  n0  n1  n2  n3      n0 = counter, n1..n3 = nonce
```

#### 四分之一轮（Quarter-round） {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

每一双轮（double-round）对以下元素应用四分之一轮：

- 四个列四元组：(0,4,8,12)、(1,5,9,13)、(2,6,10,14)、(3,7,11,15)。
- 四个对角线四元组：(0,5,10,15)、(1,6,11,12)、(2,7,8,13)、(3,4,9,14)。

共 20 轮（= 10 轮列操作 + 10 轮对角线操作）。轮操作完成后，将初始状态加回（32 位回绕加法）并按小端序序列化 → 得到 64 字节。

#### 计数器与 Nonce 演进 {#counter-and-nonce-evolution}

每处理一个块，`counter` 加 1（回绕；TLS 与 QUIC 等调用方会强制限制每个 Nonce 最多加密 2^32 × 64 字节明文，从而确保计数器在同一组密钥/Nonce 下绝不回绕）。整个消息期间 Nonce 保持不变。

### ChaCha20 侧信道特性 {#chacha20-side-channel-profile}

ChaCha20 在软件中原生恒定时间执行——无查表，无依赖秘密数据的分支。`core/security/cipher/chacha20.vr` 纯粹使用 32 位回绕加法、异或和循环移位实现各轮运算，无需特殊硬件即可在纯 Verum 中保持恒定时间执行。

### 测试向量 — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/cipher/aes.vr` | AES-128 + AES-256 分组加密与解密核心 |
| `core/security/cipher/chacha20.vr` | ChaCha20 分组 + XOR 流 |

## 相关模块 {#related-modules}

- [`core.security.aead.aes_gcm`](/zh/docs/stdlib/security/aead#aes-gcm) — GCM 模式下的 AES，带认证功能。
- [`core.security.aead.chacha20_poly1305`](/zh/docs/stdlib/security/aead#chacha20-poly1305) — ChaCha20 与 Poly1305 配对。
- [`core.mac.poly1305`](/zh/docs/stdlib/mac#poly1305) — 在 AEAD 中与 ChaCha20 配对的一次性认证器。

## 参考资料 {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — ChaCha20 规范
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — AES 设计专著。
