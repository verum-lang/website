---
sidebar_position: 6
title: "hash — 按保证分组的摘要算法"
description: "checksum / fast / crypto / legacy。四者不可互换，mount 语句即表明调用方所依赖的属性保证。"
locale: "zh"
canonicalId: "stdlib/hash"
canonicalSha256: "1736ac7ef930d629"
slug: "/zh/docs/stdlib/hash"
---

# `core.hash` — 按所提供保证分组的哈希函数 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

选择哈希函数取决于你所需的属性，而以下四种属性**互不可替代**。本模块按保证属性划分——而非按算法家族或年代——因此调用点的 `mount` 语句本身就已经声明了调用方所依赖的保证，选错时在代码审查中无需打开文件即可一目了然。

| 模块 | 保证 | 适用场景 | 严禁用于 |
|---|---|---|---|
| `core.hash.checksum` | 检测**意外**损坏 | 抵御传输/存储噪声的数据完整性校验 | 攻击者可接触的任何数据 |
| `core.hash.fast` | 快速、分布均匀、**非密码学** | 哈希表、基数草图、分片、缓存键 | 内容寻址、去重、数字签名 |
| `core.hash.crypto` | 抗碰撞与抗原像 | 承诺、数字签名、密钥派生、内容寻址 | — |
| `core.hash.legacy` | 设计上为密码学哈希，但在实践中**已被攻破** | 仅限传输协议强制要求对应字节格式时 | 任何安全属性 |

带密钥的消息认证并非哈希——请参见 [`core.mac`](/zh/docs/stdlib/mac)。

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

校验和用于检测比特翻转、截断写入与坏道。它们不提供任何安全属性：构造出具有相同 CRC 值的第二个输入只是一个线性代数练习，算不上攻击。当面对的对手是随机噪声时请使用此类算法。

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

快速、无密钥、非密码学级。是哈希表、基数草图、分片和缓存键的正确默认选择。

**唯一风险**：这些算法无密钥且内部结构公开，因此能够选择输入的攻击者可以计算出碰撞，将哈希表退化为链表——即算法复杂度拒绝服务攻击（Algorithmic-Complexity DoS）。当输入跨越信任边界时，请使用 [`core.mac.hmac`](/zh/docs/stdlib/mac) 对哈希加密钥，或使用 [`core.random.secure`](/zh/docs/stdlib/random) 为草图提供随机种子。

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

此处没有自由选择的余地。SHA-1 的抗碰撞性已经死亡（2017 年 SHAttered；自 2020 年起已可构造选定前缀碰撞）。其抗原像性依然成立，这也正是 RFC 6455 仍可使用它的原因：WebSocket 的 accept-key 只是一次握手回显，并不从摘要中推导任何安全属性。切勿将 SHA-1 用于签名、证书、承诺或去重。

## `core.hash.crypto` — 抗碰撞摘要 {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="SHA-256 的验证因后端而异"}

在 macOS arm64 上，常规的解释器 `Sha256.digest` 调用能够完成执行，并且对于跨区块的已知答案测试（KAT）输入，其结果的每一个字节都与预期摘要匹配。这验证了 [`Sha256` 实现](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr) 中的更新（update）、压缩（compression）、填充（padding）和最终化（finalization）流程，包括其推导出的 `UInt64.to_be_bytes()` 长度转换。

这一结果并不代表完整的算法一致性、其他哈希实现或原生代码（native）摘要执行的验证已完成。原生数组消费者仍受限于[存储与控制流限制](/zh/docs/architecture/codegen#storage-of-array-call-results)。局部的 LLVM/JIT 转换检查也不能等同于对完整 AOT 摘要程序的验证。每种算法和每个后端都需要各自独立的验证。

:::

本模块将两个哈希家族作为一等原语提供：

* **SHA-2**（`sha256`、`sha384`、`sha512`）—— FIPS PUB 180-4。TLS 1.3 默认算法、ML-DSA-65 内部哈希以及传统签名生态系统的标准预期哈希。
* **BLAKE3**（`blake3`）—— 现代高速哈希，提供三种模式（无密钥 / 带密钥 / 上下文绑定 KDF）以及可扩展输出（XOF）模式。适用于内容寻址、现代 Merkle 承诺以及高速流式处理。

| 变体 | 块大小 | 输出大小 | 典型用途 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF 默认算法、大多数签名、校验和、Rekor v1 条目 ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384` 密码套件、ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 内部哈希、HKDF-SHA512、宽输出变体 |
| BLAKE3 | 64 B | 32 B（默认） / 任意长度（XOF） | 内容寻址、IPFS CIDv1、Merkle 承诺、高速流式处理 |

所有变体在原生实现上均保持恒定时间（constant-time），并通过 `@intrinsic` 路由热路径压缩函数，以便在链接时激活 SIMD / 硬件加速后端（`@cfg(feature = "crypto-accel")` 为 SHA-2 绑定 SHA-NI / ARMv8 SHA-2 加密扩展；BLAKE3 则根据运行时特性标志集合在 BLAKE3 官方上游 / NEON / AVX2 / AVX-512 后端之间进行选择）。

## API 接口 {#api-surface}

### 类型与构造函数 {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// 流式状态
let mut s: Sha256 = Sha256.new();

// 单次计算
let digest: [Byte; 32] = Sha256.digest(data);
```

### 流式操作 {#streaming-operations}

使用 `update` 输入字节，并使用 `finalize` 消费流式状态。对于 SHA-256，`fork()` 会复制链式字（chaining words）、字节计数器和部分块缓冲区。当多个消息共享同一前缀时，可以先吸收一次前缀，再在追加各个后缀之前调用 `fork`。对其中一个分支调用 `finalize` 不会影响其他分支的可用性。已知答案测试程序验证了在块内部进行 fork 后两个分支的摘要结果。[SHA-256 fork 测试](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)。

### 大小常量 {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128（继承自 SHA-512）
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### 底层压缩原语（SHA-512） {#low-level-compression-primitive-sha-512}

面向 SHA-384、SHA-512/256 及其他任何共享同一压缩函数的基于 SHA-512 的方案导出：

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## 基本用法 {#basic-usage}

### 单次哈希 {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### 流式处理（适用于大输入） {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### 使用 SHA-512 获取更宽输出 {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // 假设需要一个 512 位密钥来派生两个 256 位子密钥。
    Sha512.digest(&concat(password, salt))
}
```

## 算法细节 {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- 处理 512 位（64 字节）块。
- 每块执行 64 轮运算。
- 八个 32 位工作寄存器（H[0..8]）。
- 最终摘要采用大端序序列化。
- 初始 H 值 —— 前 8 个素数（2..19）平方根小数部分的前 32 位。
- 轮常量 K[0..64] —— 前 64 个素数立方根小数部分的前 32 位。

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- 处理 1024 位（128 字节）块。
- 每块执行 80 轮运算。
- 八个 64 位工作寄存器。
- 填充中包含 128 位长度字段（在流状态中通过 `length_hi` + `length_lo` 进行进位传播）。

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

压缩过程与 SHA-512 完全相同，仅在以下两点有所区别：

- 初始 H 值（FIPS §5.3.4，取自素数 23..53 平方根的小数部分）。
- 最终输出截断为 H[0..6]（384 位 = 48 字节）。

因此 `sha384.vr` 的实现仅约 180 行——其中大部分是与 SHA-512 结构相同的流式模板代码——并直接复用了 `sha512.compress_block`。

## 测试向量 {#test-vectors}

下表给出了用于核对实现的标准预期输出。它们并不代表每个变体和后端均已通过完整的 FIPS 或 NIST CAVP 一致性测试。

| 输入 | SHA-256 输出（十六进制） |
|---|---|
| `""`（空） | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| 输入 | SHA-384 输出（十六进制） |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| 输入 | SHA-512 输出（十六进制） |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

VCS 履行测试：`vcs/specs/L1-core/security/sha2_kat.vr`（结构检查）与 `L1-core/security/run/` 下的 CAVP 驱动运行（字节精确匹配）。

---

## BLAKE3 {#blake3}

BLAKE3（O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020）是现代高速哈希函数。单一原语即可提供三种模式，支持可并行的树状压缩结构，并可选 XOF 模式以输出任意长度。

### 何时优先选择 BLAKE3 而非 SHA-2 {#when-to-choose-blake3-over-sha-2}

| 特性 | BLAKE3 | SHA-2 |
|---|---|---|
| 吞吐量（现代 x86 + AVX-512） | 2–4 GiB/s/核 | 0.5–1.5 GiB/s/核（启用 SHA-NI） |
| 吞吐量（ARM NEON） | 1–2 GiB/s/核 | ~1 GiB/s/核 |
| 树状结构（可并行） | ✓ | ✗ |
| 密钥哈希模式（替代 HMAC） | ✓ | 需要 HMAC 包装 |
| 上下文绑定 KDF | ✓（`derive_key`） | 需要 HKDF 包装 |
| 可扩展输出（XOF） | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS 1.3 密码套件 ID | ✗ | ✓ |

用于内容寻址、现代 Merkle 承诺与高速流式处理时请选择 BLAKE3。在 FIPS / NIST / TLS 1.3 强制要求时请使用 SHA-2。

### API 接口 {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// 单次无密钥哈希。
let h: [Byte; 32] = blake3(b"hello world");

// 密钥哈希（MAC 模式）—— 替代 HMAC-BLAKE2。
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// 上下文绑定 KDF —— 为不同用途标签派生独立子密钥。
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app 2026-05-06 token-signing".into(),
    &master_key,
);

// 流式处理。
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF —— 任意长度输出。
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```


### 三种模式 —— 域分离 {#three-modes-domain-separation}

三种模式共享同一个压缩函数，仅在混入 IV 的**标志字节**上有所不同：

| 模式 | 构造函数 | 域标志 | 用途 |
|---|---|---|---|
| 无密钥哈希（keyless hash） | `Blake3.new()` | （无） | 内容寻址、通用摘要 |
| 带密钥哈希（keyed hash） | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC；替代 HMAC-BLAKE2 |
| 密钥派生（derive_key） | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF；在绑定 BLAKE3 的方案中替代 HKDF |

标志字节分离保证了对于任意输入均有 `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)`——对给定密钥误用模式在结构上即可区分。

### 树结构 {#tree-structure}

输入被切分为 1024 字节的**分块（chunk）**。每个分块通过压缩函数处理 16 × 64 字节块，生成 32 字节的分块链值（chunk-CV）。相邻的分块链值通过**父节点压缩**调用两两合并为父节点链值（parent-CV）；整棵树采用 Bao 风格的规范布局保持平衡。`finalize` 沿着树的最右边缘归约，产出 32 字节的根摘要（或在 XOF 模式下产出无限长的流）。

树结构是**可并行的**：彼此独立的分块可以并行压缩，合并阶段则是对数深度的折叠。

### 后端分发 {#backend-dispatch}

热循环通过 `@intrinsic("verum.crypto.blake3_*")` 路由：

* `verum.crypto.blake3_compress` —— 单块压缩函数。后端选择（BLAKE3 官方上游 / NEON / AVX2 / AVX-512）由链接时的运行时特性标志集合决定。
* `verum.crypto.blake3_compress_chunks` —— 并行处理 N 个连续分块（利用 SIMD 通道实现分块级并行）。
* `verum.crypto.blake3_compress_parents` —— 与上述形式相同，用于合并阶段。
* `verum.crypto.blake3_finalize_xof` —— 从 XOF 状态中提取 `n` 个字节。

当未选择任何后端特性标志时，纯 Verum 参考路径（`compress_reference`）负责保证正确性。参考实现的吞吐量在现代 x86-64 上约为 150–400 MB/s；这足以应付握手或逐消息哈希，但不适合大批量数据哈希。生产部署应始终启用硬件加速后端。

### 常量 {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### 恒定时间 / 侧信道 {#constant-time-side-channels}

BLAKE3 的压缩过程在构造上不含依赖秘密数据的分支和内存访问（全部为基于 UInt32 的算术混合运算）。本实现遵循这一属性；在将 BLAKE3 用作 MAC（`keyed_hash`）时，请在**输出比较**处配合使用 `core.subtle.constant_time_eq`。

### 参考文献 {#reference}

* BLAKE3 规范，"BLAKE3: one function, fast everywhere"，O'Connor / Aumasson / Neves / Wilcox-O'Hearn，2020-01-09。[github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01（信息性草案）。

## 性能 {#performance}

参考吞吐量（纯 Verum，无硬件加速）：

| 平台 | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

硬件加速（`@cfg(feature = "crypto-accel")`）：

| 平台 | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (带 SHA-NI) | ~3 GB/s | —（SHA-NI 无硬件加速） |
| x86_64 (带 AVX-512) | ~2.5 GB/s | ~2 GB/s |
| ARMv8 FEAT_SHA2 | ~4 GB/s | ~2 GB/s |

对于无法轻松装入内存的输入，请使用流式 `update`；单次计算便利函数 `digest` 在输入切片之外不分配任何额外缓冲区。

## 侧信道说明 {#side-channel-notes}

- **时序安全。** 参考实现对于输入字节无分支：轮循环具有固定的迭代次数，且没有任何表查找以秘密数据作为索引（全部为位运算和固定索引的 H[] / K[] 访问）。

- **长度扩展攻击。** SHA-256 和 SHA-512 属于 Merkle-Damgård 结构哈希，因此如果直接用作带密钥 MAC（`hash(key || message)`），容易受到长度扩展攻击。这**不是**哈希算法本身的缺陷——而是协议层面的错误。进行消息认证时，请务必使用专为抵御长度扩展攻击而设计的 [`core.mac.hmac`](/zh/docs/stdlib/mac)。

- **抗碰撞性。** SHA-256 在密码学上仍然具有抗碰撞性；公开的原像和二次原像攻击仍然不可行。SHA-1 已不推荐用于数字签名，但仍保留在 `core.hash.legacy.sha1` 中以供必需协议使用（Git SHA-1、TOTP 中的传统 HMAC-SHA1 等）。

## 与其他模块的关系 {#relation-to-other-modules}

- [`core.mac.hmac`](/zh/docs/stdlib/mac) 使用 SHA-2 作为其压缩函数。
- [`core.security.kdf.hkdf`](/zh/docs/stdlib/security/kdf) 构建在 HMAC-SHA-{256, 384, 512} 之上。
- [`core.net.tls`](/zh/docs/stdlib/net/tls/) 在 TLS 1.3 密钥派生表和握手记录哈希（transcript hash）中使用 SHA-256/SHA-384。

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/hash/legacy/sha1.vr` | SHA-1（仅限兼容遗留协议） |
| `core/hash/crypto/sha256.vr` | SHA-256 |
| `core/hash/crypto/sha384.vr` | SHA-384（共享 sha512 核心） |
| `core/hash/crypto/sha512.vr` | SHA-512（导出 `compress_block`） |
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 —— **非密码学**校验和 |

## `crc32` — 非密码学校验和 {#crc32-non-cryptographic-checksum}

与 SHA-2 家族打包在一起是因为它同样是面向字节的摘要，但**它并非密码学哈希**——攻击者可以轻而易举地伪造出任意目标校验和。当完整性校验必须具备防篡改能力时，请使用 SHA-256 或 HMAC。

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// 单次计算
let digest: UInt32 = crc32(b"hello world");

// 流式计算
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

采用标准 IEEE 802.3 / RFC 1952 (gzip) 多项式 `0xEDB88320`，具有输入反转、输出反转、初始异或 `0xFFFFFFFF` 和最终异或 `0xFFFFFFFF`。结果与 zlib 的 `crc32`、`crc32` 命令行工具、Python 的 `binascii.crc32` 以及 Rust 的 `crc32fast.hash` 一致。

## `crc32c` — Castagnoli 多项式 {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

反转多项式 `0x82F63B78`（Castagnoli）。在 27..127 位载荷上具有比 CRC-32/IEEE 更好的检错特性（Koopman & Chakravarty 2004）。广泛用于 SCTP（RFC 4960 §6.8）、iSCSI 数据摘要（RFC 7143 §10.4.3）、ext4/btrfs/f2fs/XFS 文件系统以及 Google Cloud Storage 对象校验和。SSE4.2 / ARMv8 CRC32C 硬件指令可在后续内建原语（intrinsic）支持下实现约 10 倍加速。

## `xxhash` — XXH64 快速非密码学哈希 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collet 设计的 XXH64。非密码学哈希的速度冠军：纯 Verum 实现可达 ~3 GB/s（输入 ≥ 32 字节时使用 4 通道并行累加器；更短输入使用 seed + PRIME64_5；最后执行 3 轮雪崩混合）。流式输出始终与单次计算一致——`update` / `finalize` 路径以完全相同的方式缓冲尾部字节。

被 Facebook RocksDB blob 文件完整性校验、LZ4 帧格式内容校验和、ClickHouse 分析列哈希、Redis rax 和 Ceph 采用。**非**密码学哈希——对抗性输入可轻易构造碰撞。

## `murmur3` — MurmurHash3（32 位 + 128 位） {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011。在线路格式上与 Cassandra Murmur3Partitioner、Guava `Hashing.murmur3_*`、Apache Spark 分区、Apache Commons Codec 及 Rust `fastmurmur3` 兼容。提供两个变体——用于哈希表的 32 位版本，以及在大规模场景下关注生日碰撞时使用的 128 位（x64 变体）版本。

与 XXH64 具有相同的“非密码学”注意事项——仅限用于分区键、BloomFilter 指纹与去重指纹。面对不可信对端时请使用 SHA-256 或 HMAC。

## 参考资料 {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) —— 安全哈希标准（Secure Hash Standard）
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) —— 信息性 SHA-2 规范
- [NIST CAVP 测试向量](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
