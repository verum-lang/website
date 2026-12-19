---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: 分组密码（AES）与流密码（ChaCha20）原语。由 AEAD 构造内部使用；极少直接使用。
locale: "zh"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "a4d2d9c38557dbd6"
slug: "/zh/docs/stdlib/security/cipher"
---

# `core.security.cipher` — 对称密码 {#core-security-cipher-symmetric-ciphers}

## 两种密码算法，均通过 AEAD 使用 {#two-ciphers-both-used-through-aead}

Verum 内置两种对称密码，各自属于不同的*密码家族*：

- **AES** — 一种*分组密码*。每次加密一个固定大小的分组（16 字节）。分组密码只有包装在某种*工作模式*（CTR、GCM、CBC、ECB 等）中时才成为实用的加密方案。
- **ChaCha20** — 一种*流密码*。生成密钥流并与明文进行异或（XOR）。天然支持加密任意长度的数据；无需分组，也无需填充。

在生产环境的 Verum 代码中，你几乎永远不需要直接使用它们——而是使用 [`aead`](/zh/docs/stdlib/security/aead) 层，它将每种密码与认证器配对，提供 TLS 1.3 和 QUIC 所需的完整封装/解封（seal/open）API。

存在此模块的原因如下：

1. AEAD 构造需要一个清晰、隔离、可审计的密码核心。将加密与认证分离可以使审计路径更清晰。
2. 某些协议确实合法地使用原始密码——例如 QUIC 的**包头保护（header protection）**使用 AES-ECB（单分组，无模式）来掩码数据包编号。它直接基于 `aes.vr` 构建，绕过了 AEAD 层。
3. 在极少数情况下，应用程序需要定制的密钥流异或用法（例如自定义的流式协议）。

如果你需要加密应用数据，**请跳过本页，直接使用 [`aead`](/zh/docs/stdlib/security/aead)。**

## 底层使用哪种密码算法？ {#which-cipher-underneath}

这一选择仅体现在 AEAD 层中：

| AEAD | 底层密码 | 最适用的平台 |
|---|---|---|
| AES-128-GCM | AES-128 | 支持 AES-NI 的 x86_64、支持 AES 密码扩展的 ARMv8 |
| AES-256-GCM | AES-256 | 同上 — 更高的安全余量 |
| ChaCha20-Poly1305 | ChaCha20 | 没有 AES 硬件加速的主机（移动端、嵌入式、较老的 CPU） |

生产环境建议：

- 当你的服务器集群普遍具备硬件 AES 支持时，优先选择 **AES-128-GCM**。
- 当部署到异构硬件、移动设备，或希望在纯软件中获得可预测的恒定时间行为时，优先选择 **ChaCha20-Poly1305**。
- 当需要 256 位安全余量（长生命周期数据、严苛的威胁模型）时使用 **AES-256-GCM**。速度略慢，硬件支持相同。

大多数浏览器在移动端偏好 ChaCha20-Poly1305，在桌面端偏好 AES-GCM。TLS 1.3 允许服务器根据客户端偏好进行协商。

---

## AES — `core.security.cipher.aes` {#aes}

### 什么是 AES？ {#what-is-aes}

AES（高级加密标准，Advanced Encryption Standard）是世界上部署最广泛的对称密码（NIST FIPS 197，2001）。分组大小为 128 位，密钥长度为 128/192/256 位。Verum 支持 128 和 256 位——刻意省略了 AES-192，因为没有现代协议会协商使用它。

AES 本身不是一个完整的加密方案——它是一个伪随机置换（PRP）。输入一个 16 字节分组和密钥，输出一个 16 字节的加密分组。要加密更长的数据，必须将其与**工作模式**结合——AEAD 使用 CTR，遗留系统使用 CBC，仅极少数特殊用途使用 ECB（如 QUIC 包头保护）。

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
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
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

轮密钥序列（AES-128 为 44 个 `UInt32`，AES-256 为 60 个）通过 `RoundKeys*.expand` 从密码密钥一次性扩展得到。将其保存下来可以让 `encrypt_block` 跳过重复派生——每次 TLS 握手期间它会被调用数百万次。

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

### 为什么没有解密函数？ {#why-no-decrypt-function}

理由很充分。本库支持的 AEAD 模式（GCM）**基于计数器模式（CTR）**——它们从不需要 `aes_decrypt_block`，因为解密时只需将相同的 CTR 密钥流与密文异或。所有现代 AEAD 都以这种方式工作；AES 逆向解密轮（InvSubBytes / InvShiftRows / InvMixColumns）是我们不提供支持的 CBC 模式的遗留产物。

如果你确实需要 AES 解密（用于遗留 CBC 系统），请提交 issue——它只是一个约 100 行的扩展，但我们拒绝默认提供它，以引导用户远离 CBC 而转向 AEAD。

### 为什么没有 AES-192？ {#why-no-aes-192}

AES-192 提供了介于 AES-128 与 AES-256 之间的安全性，但代价是别扭的密钥长度（24 字节），硬件开销高且协议中极少使用。TLS 1.3 不协商 AES-192，QUIC 也不使用，几乎无人需要。排除它可以减小审计面。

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

Verum 的 `RoundKeys*.expand` 是上述规范的直接翻译。

#### 轮函数（FIPS 197 §5.1） {#round-function-fips-197-5-1}

Verum 将 **SubBytes + ShiftRows** 合并为一次带索引的 S-盒读取（移位后的位置在代码生成时已知，因此我们可以直接读取正确的偏移量）。

**MixColumns** 被编码为在 GF(2^8) 上乘以多项式 `{03}x^3 + {01}x^2 + {01}x + {02}`。辅助函数 `xtime` 实现乘以 `{02}`（左移并有条件地异或约简多项式 `{1b}`）；`xtime(x) ^ x` 即得到 `{03}x`。因此，完整的列变换只需异或和每字节少数几次 `xtime` 调用。

#### 有限域算术 {#field-arithmetic}

GF(2^8) 元素表示为 `Byte`（无符号 8 位整数）。AES 的约简多项式为 `x^8 + x^4 + x^3 + x + 1`（即 9 位值 `0x11b`，`xtime` 会隐式应用它）。所有算术均基于异或，唯独条件约简例外，且该条件约简通过最高有效位（MSB）掩码以无分支方式实现。

### 侧信道 {#side-channels}

Verum 的参考实现 AES 使用标准的 256 字节 S-盒。**这在共享硬件上容易受到缓存时序（cache-timing）攻击**——同处一块物理 CPU 上的攻击者可以观察每次加密访问了哪些 S-盒缓存行，并通过统计恢复密钥字节。

在生产环境中，请启用 `@cfg(feature = "crypto-accel")`——它会将 `aes{128,256}_encrypt_block` 和 `RoundKeys*.expand` 替换为硬件原语：

- **Intel AES-NI** — `aesenc`、`aesdec`、`aeskeygenassist`。原生恒定时间执行；现代 CPU 上可达单周期吞吐。
- **Intel VAES (AVX-512)** — 并行 4 路 AES；批量操作比标量 AES-NI 快约 4 倍。
- **ARMv8 AES 密码扩展** — `aese`、`aesd`、`aesmc`、`aesimc` — 在现代 Apple Silicon、Neoverse 等平台上提供同等保证。

所有这些指令在硬件设计上都是恒定时间执行的。参考实现则保留作为规范的“黄金”实现，通过 `vcs/specs/L1-core/security/run/` 中的基于属性的测试对加速路径进行差分测试。

### 性能 {#performance}

| 平台 | 参考实现（纯 Verum） | 硬件加速 |
|---|---|---|
| x86_64 Zen 4 + AES-NI | ~80 MiB/s | ~8 GiB/s |
| x86_64 Zen 4 + VAES-512 | ~80 MiB/s | ~20 GiB/s |
| ARMv8 Neoverse N1 + AES Ext | ~50 MiB/s | ~6 GiB/s |
| ARMv8 Apple M2 Ext | ~60 MiB/s | ~10 GiB/s |

对于单分组操作（QUIC 包头保护，每个数据包 8–12 个分组），即便是参考实现也完全足够——开销可以忽略不计。对于大吞吐量场景（AEAD 加密兆字节级数据），热路径上必须使用加速路径。

### 测试向量 — FIPS 197 附录 C {#test-vectors-fips-197-appendix-c}

抽检结果逐字节精确匹配。表面测试请参阅 `vcs/specs/L1-core/security/aes_gcm.vr`，KAT 驱动的运行测试位于 `run/` 目录。

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### 什么是 ChaCha20？ {#what-is-chacha20}

ChaCha20 是由 Daniel J. Bernstein 设计的流密码，在 [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) 中标准化。主要特性：

- 256 位密钥、96 位 Nonce（IETF 变体）、32 位计数器。
- 为每个 `(key, counter, nonce)` 生成一个 64 字节的密钥流块。
- 加密 = 明文 XOR 密钥流。解密过程完全相同。
- **在软件中天然恒定时间执行。** 没有查表，没有数据相关的分支，仅在 32 位字上执行 ADD / XOR / ROT。

在以下场景中为首选方案：

- 没有 AES 硬件加速的平台（大多数移动设备、部分嵌入式设备、较老的 x86）。
- 对可预测的恒定时间行为有严格要求的场景。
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

### 快速示例：加密消息 {#quick-example-encrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn encrypt(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let mut ct = List.with_capacity(pt.len());
    chacha20_xor(key, 1, nonce, pt, &mut ct);   // 依据 RFC 8439，counter=1
    ct
}

// 解密与加密完全相同 — XOR 是其自身的逆运算
let pt_again = encrypt(&key, &nonce, &ct);
```

### 计数器起始值 {#counter-starting-value}

- 计数器 **0** 保留用于在 ChaCha20-Poly1305 AEAD 中派生一次性 Poly1305 密钥。
- 计数器 **1** 是正文加密的起始位置。

如果你在 AEAD 之外使用原始 ChaCha20：需要完整密钥流时请从 `counter=0` 开始；如果为了互操作而遵循 RFC 8439 惯例，请从 `counter=1` 开始。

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

每一双轮（round）对以下元素应用四分之一轮：

- 四个列四元组：(0,4,8,12)、(1,5,9,13)、(2,6,10,14)、(3,7,11,15)。
- 四个对角线四元组：(0,5,10,15)、(1,6,11,12)、(2,7,8,13)、(3,4,9,14)。

共 20 轮（= 10 轮列操作 + 10 轮对角线操作）。轮操作完成后，将初始状态加回并按小端序序列化 → 得到 64 字节。

#### 计数器与 Nonce 演进 {#counter-and-nonce-evolution}

每处理一个块，将 `counter` 加 1（回绕；若在相同 Nonce 下达到 2^32 个块，则协议安全性已被破坏）。整个消息期间 Nonce 保持不变。

### 性能 {#performance-1}

| 平台 | 参考实现（纯 Verum） | 硬件加速 |
|---|---|---|
| x86_64 AVX2 | ~300 MiB/s | ~2.5 GiB/s |
| x86_64 AVX-512 | ~300 MiB/s | ~5 GiB/s |
| ARMv8 NEON | ~250 MiB/s | ~2 GiB/s |

ChaCha20 天然适合向量化——4 列恰好装入 SIMD 寄存器并并行处理。`@cfg(feature = "crypto-accel")` 替换会绑定到标准的 SSE3 / AVX2 / AVX-512 / NEON 实现。

### 侧信道 {#side-channels-1}

ChaCha20 在软件中原生恒定时间执行——无查表，无依赖秘密数据的分支。参考实现保留了这一特性。不需要任何特殊硬件；即便是向量化变体也保持恒定时间。

### 测试向量 — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```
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
| `core/security/cipher/aes.vr` | AES-128 + AES-256 核心 |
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
