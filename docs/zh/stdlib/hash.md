---
sidebar_position: 6
title: "hash — 按保证分组的摘要算法"
description: "checksum / fast / crypto / legacy 四类摘要算法。四者不可互换，mount 导入行即表明调用方所依赖的安全保证。"
status: partial
status_detail: "checksum、fast、crypto 与 legacy 子模块的纯 Verum 实现已在解释器下通过 core-tests/hash/{checksum,fast,legacy,crypto} 覆盖 IEEE CRC-32、RFC 3720 CRC-32C、FNV、MurmurHash3、XXH64、FIPS 180-4 SHA-1/SHA-2、FIPS 202 SHA-3/SHAKE 与 BLAKE3 已知答案向量；定长数组调用方的原生 AOT 一致性仍在持续跟进中。"
locale: "zh"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/zh/docs/stdlib/hash"
---

# `core.hash` — 按所提供保证分组的哈希函数 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5（`byte-primitive`）—— 纯 Verum 实现的字节摘要，无平台或系统调用依赖**

哈希函数应根据你所需要的性质来选择，下面列出的四种性质**不可**互换。`core.hash` 按保证级别划分——而非按算法家族或年代划分——从而使调用点处的 `mount` 语句直接表明调用方所依赖的保证，在代码审查时无需打开具体实现即可发现不安全的替换。

## 选择哈希家族 {#choosing-a-hash-family}

| 子模块 | 保证 | 适用场景 | 切勿用于 |
|---|---|---|---|
| `core.hash.checksum` | 检测偶然损坏 | 抵御噪声的传输与存储完整性校验 | 任何攻击者可接触的场景 |
| `core.hash.fast` | 快速、分布均匀、非密码学级 | 哈希表、草图、分片、缓存键 | 内容寻址、去重、签名 |
| `core.hash.crypto` | 抗碰撞与抗原像 | 承诺、签名、密钥编排、内容寻址 | — |
| `core.hash.legacy` | 设计上为密码学级，但在实践中已被攻破 | 仅限传输协议强制要求相应字节输出的场合 | 任何安全性质 |
| [`core.mac`](/zh/docs/stdlib/mac) | 带密钥的消息认证 | 使用密钥校验真实性与完整性（HMAC、Poly1305、SipHash） | 无密钥内容寻址或校验和 |

## 快速开始 {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`、`crc32c` {#core-hash-checksum-crc32-crc32c}

校验和用于检测比特翻转、截断写入与介质损坏。它们不提供任何安全性质：计算具有相同 CRC 的第二个输入只是直接的线性代数运算。仅当威胁模型为偶然噪声时使用此类函数。

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

采用标准反转多项式 `0xEDB88320`（`POLY`），前异或值为 `0xFFFFFFFF`，最终异或值为 `0xFFFFFFFF`，与 zlib、gzip 和 PNG 一致。

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// 一次性计算
let digest: UInt32 = crc32(b"hello world");

// 带非破坏性 peek 与延续计算的流式接口
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// 从先前的最终摘要继续计算
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| 条目 | 签名 | 说明 |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | IEEE 802.3 反转多项式 |
| `Crc32.new` | `fn() -> Crc32` | 初始化前异或状态 `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | 使用原始内部状态（最终异或前）初始化 |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | 将字节吸收到当前 CRC 中 |
| `Crc32.peek` | `fn(&self) -> UInt32` | 在不消费累加器的情况下返回经过最终异或的值 |
| `Crc32.finalize` | `fn(&self) -> UInt32` | 返回最终 32 位摘要（`state ^ 0xFFFFFFFF`） |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | 一次性 CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | 从先前的最终 CRC-32 值恢复计算 |

### `crc32c` — Castagnoli 多项式 {#crc32c-castagnoli-polynomial}

反转多项式为 `0x82F63B78_u32`（`CRC32C_POLYNOMIAL`）。在短帧上比 IEEE CRC-32 提供更强的汉明距离错误检测能力；被 SCTP（RFC 4960 §6.8）、iSCSI（RFC 7143）、ext4/btrfs/XFS 以及云对象校验和广泛采用。

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| 条目 | 签名 | 说明 |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Castagnoli 反转多项式 |
| `Crc32c.new` | `fn() -> Crc32c` | 初始化前异或状态（`Default`、`Clone`、`PartialEq`、`Eq`、`Debug`） |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | 使用原始内部状态（最终异或前）初始化 |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | 吸收字节 |
| `Crc32c.peek` | `fn(&self) -> UInt32` | 非破坏性查看当前最终校验和 |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | 非消费式终结计算 |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | 消费式终结计算 |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | 一次性 CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | 从先前的最终 CRC-32C 值恢复计算 |

## `core.hash.fast` — `fnv`、`murmur3`、`xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

用于哈希表、基数草图、分片与缓存键的快速、无密钥、非密码学级哈希。

:::warning{title="哈希洪水攻击隐患"}
由于这些哈希无密钥且公开，控制键的攻击者可以刻意触发碰撞，将哈希表查找退化为线性时间。跨越不可信边界时，请使用 [`core.mac.hmac`](/zh/docs/stdlib/mac) 对哈希加密钥，或从 [`core.random.secure`](/zh/docs/stdlib/random) 获取随机种子。
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Yann Collet 设计的 64 位哈希，对至少 32 字节的输入采用 4 通道累加器，并配合 3 轮雪崩终结器。流式路径与一次性路径产生完全一致的摘要。

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3（32 位与 128 位 x64） {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

在线格式上与 Cassandra `Murmur3Partitioner`、Guava 及 Apache Spark 分区器兼容。

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` 存储 `high: UInt64` 与 `low: UInt64`，可通过 `high(&self) -> UInt64` 和 `low(&self) -> UInt64` 访问，并实现了 `Clone`、`PartialEq`、`Eq` 与 `Debug`。`Crc32`、`Crc32c`、`Fnv1a32` 与 `Fnv1a64` 实现了 `Default`、`Clone`、`PartialEq`、`Eq` 与 `Debug`；`XxHash64` 实现了 `Default`（种子 `0`）、`Clone` 与 `Debug`。

### `fnv` — FNV-1 与 FNV-1a（32 位与 64 位） {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

无查找表、状态极简的 Fowler–Noll–Vo 哈希，适合短键。除非传输格式明确指定 FNV-1，否则请优先使用 FNV-1a（先异或再乘法）。

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| 条目 | 签名 | 说明 |
|---|---|---|
| `FNV_OFFSET_32`、`FNV_PRIME_32` | `UInt32` 常量（`0x811C9DC5`、`0x01000193`） | 标准 32 位 FNV 偏移基数与素数 |
| `FNV_OFFSET_64`、`FNV_PRIME_64` | `UInt64` 常量（`0xCBF29CE484222325`、`0x100000001B3`） | 标准 64 位 FNV 偏移基数与素数 |
| `fnv1_32`、`fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | 一次性 32 位 FNV-1 / FNV-1a |
| `fnv1_64`、`fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | 一次性 64 位 FNV-1 / FNV-1a |
| `Fnv1a32`、`Fnv1a64` | `new()`、`update(&mut self, &[Byte])`、`finalize(&self)` | 流式 FNV-1a 哈希器 |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="抗碰撞性已在密码学上被攻破"}
SHA-1 的抗碰撞性在实践中已被攻破（包括选定前缀碰撞）。切勿将 `core.hash.legacy.sha1` 用于数字签名、证书、承诺或基于内容寻址的去重。仅在外部传输协议强制要求 SHA-1 字节时使用（例如 RFC 6455 WebSocket `Sec-WebSocket-Accept` 握手或遗留 Git 对象互操作）。
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| 条目 | 签名 | 说明 |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160 位摘要长度 |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512 位分组长度 |
| `Sha1.new` | `fn() -> Sha1` | 创建新的流式状态（`Default`） |
| `Sha1.fork` | `fn(&self) -> Sha1` | 克隆流式中间状态以便共享前缀 |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | 吸收输入字节 |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | 消费状态并返回 20 字节摘要 |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | 一次性 SHA-1 |

## `core.hash.crypto` — 抗碰撞摘要算法 {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="后端验证范围"}
在 VBC 解释器下，`core-tests/hash/{checksum,fast,legacy,crypto}` 使用参考向量验证了 CRC-32、CRC-32C、FNV、MurmurHash3、XXH64、SHA-1、SHA-256、SHA-384、SHA-512、SHA3-256、SHA3-512、SHAKE128、SHAKE256 以及 BLAKE3（无密钥、多块树、带密钥 MAC、KDF 与 XOF）。

这并不等同于完整的 CAVP 认证或所有调用方的原生 AOT 一致性；原生定长数组调用方仍受[数组调用结果存储与控制流限制](/zh/docs/architecture/codegen#storage-of-array-call-results)制约。请针对每个目标算法与后端单独验证。
:::

内置三大抗碰撞哈希家族，均使用无分支整数算术的纯 Verum 代码实现，不依赖任何外部 C 库：

- **SHA-2**（`sha256`、`sha384`、`sha512`）—— FIPS PUB 180-4。TLS 1.3、签名与标准线缆摘要的默认选择。
- **SHA-3 与 SHAKE**（`sha3`）—— FIPS PUB 202 Keccak-f[1600] 海绵结构（`Sha3_256`、`Sha3_512`、`Shake128`、`Shake256`）。用于后量子方案（ML-KEM、ML-DSA、SLH-DSA）与可扩展输出（XOF）场景。
- **BLAKE3**（`blake3`）—— 快速树形结构哈希，支持无密钥、带密钥 MAC、上下文绑定 KDF 与 XOF 模式。

| 算法 | 分组 / 速率 | 输出 | 典型用途 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF 默认算法、签名、Rekor 条目 ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`、ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 内部哈希、HKDF-SHA512 |
| SHA3-256 | 136 B（速率） | 32 B | FIPS 202 海绵摘要、后量子密钥编排 |
| SHA3-512 | 72 B（速率） | 64 B | FIPS 202 宽海绵摘要 |
| SHAKE128 / SHAKE256 | 168 B / 136 B（速率） | 任意长度（XOF） | ML-KEM / ML-DSA 矩阵与种子扩展 |
| BLAKE3 | 64 B | 32 B / 任意长度（XOF） | 内容寻址、Merkle 承诺、快速流式计算 |

### SHA-2 API 表面 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// 流式状态
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// fork 会复制链接字、字节计数与部分分组以共享前缀状态
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// 一次性计算
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| 模块 | 常量 | 流式方法 | 一次性 / 辅助函数 |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`、`OUTPUT_SIZE = 32`、`H_INIT`、`K` | `Sha256.new()`（`Default`）、`fork(&self)`、`update(&mut self, &[Byte])`、`finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`、自由函数 `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`、`OUTPUT_SIZE = 48` | `Sha384.new()`（`Default`）、`fork(&self)`、`update(&mut self, &[Byte])`、`finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`、自由函数 `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`、`OUTPUT_SIZE = 64` | `Sha512.new()`（`Default`）、`fork(&self)`、`update(&mut self, &[Byte])`、`finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`、自由函数 `digest(&[Byte])`、`compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` 复用 `core.hash.crypto.sha512` 的内部辅助函数 `compress_words_buf` 和 `compress_words_slice`，配合 FIPS 180-4 §5.3.4 初始值并将输出截断为 48 字节。

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### 标准 SHA-2 测试向量 {#standard-sha-2-test-vectors}

用于自检的 FIPS 180-4 参考预期输出（并非对所有后端完整 CAVP 认证的声明）：

| 输入 | SHA-256 输出（十六进制） |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

---

## SHA-3 与 SHAKE（FIPS PUB 202） {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` 以纯 Verum 实现 Keccak-f[1600] 海绵结构，提供定长摘要（`Sha3_256`、`Sha3_512`）与可扩展输出函数（`Shake128`、`Shake256`）。

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// 一次性定长摘要（数组或 List<Byte>）
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// 流式 SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// 通过 SHAKE256 进行可扩展输出（XOF）
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// 一次性 XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| 类型 / 函数 | API | 说明 |
|---|---|---|
| `Sha3_256` | `new()`、`fork(&self)`、`update(&mut self, &[Byte])`、`update_byte(&mut self, Byte)`、`finalize(mut self) -> [Byte; 32]`、`finalize_list(&mut self) -> List<Byte>`、`digest(&[Byte]) -> [Byte; 32]`、`digest_list(&[Byte]) -> List<Byte>` | 速率 `SHA3_256_RATE`（136 B），输出 `SHA3_256_OUTPUT_SIZE`（32 B） |
| `Sha3_512` | 与上方相同接口，输出为 `[Byte; 64]` | 速率 `SHA3_512_RATE`（72 B），输出 `SHA3_512_OUTPUT_SIZE`（64 B） |
| `Shake128`、`Shake256` | `new()`、`fork(&self)`、`update(&mut self, &[Byte])`、`update_byte(&mut self, Byte)`、`squeeze(&mut self, out_len: Int) -> List<Byte>`、`squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`、`squeeze_byte(&mut self) -> Byte`、`xof(data: &[Byte], out_len: Int) -> List<Byte>` | 速率分别为 `SHAKE128_RATE`（168 B）与 `SHAKE256_RATE`（136 B） |
| 自由简写函数 | `sha3_256`、`sha3_512`、`shake128`、`shake256` | 封装 `.digest` 与 `.xof` 的模块级函数 |

在已经开始挤出（squeeze）之后，再对 `Shake128` 或 `Shake256` 实例调用 `update` 或 `update_byte` 会触发 panic。

---

## BLAKE3 {#blake3}

BLAKE3 提供单一的 7 轮树形结构压缩原语，支持三种域分离模式（无密钥摘要、带密钥 MAC 与上下文绑定 KDF）以及任意长度的 XOF 输出。

### 选择 BLAKE3 还是 SHA-2 {#choosing-blake3-vs-sha-2}

| 特性 | BLAKE3 | SHA-2 |
|---|---|---|
| 树形结构压缩 | 是 | 否 |
| 原生带密钥哈希 MAC 模式 | 是（`blake3_keyed`） | 需要 HMAC 包装 |
| 原生上下文绑定 KDF | 是（`blake3_derive_key`） | 需要 HKDF 包装 |
| 可扩展输出（XOF） | 是（`finalize_xof`） | 否 |
| FIPS 180-4 / TLS 1.3 密码套件 | 否 | 是 |

### API 表面 {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// 一次性无密钥哈希
let h: [Byte; 32] = blake3(b"hello world");

// 带密钥哈希（MAC 模式）
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// 上下文绑定 KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// 流式计算
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — 向切片或新分配的 List<Byte> 输出任意长度字节
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| 模式 | 构造器 | 域分离 | 用例 |
|---|---|---|---|
| 无密钥摘要 | `Blake3.new()` | 默认 IV | 内容寻址、Merkle 树、通用摘要 |
| 带密钥 MAC | `Blake3.new_keyed(key: &[Byte; 32])` | `KEYED_HASH` 标志 | 认证标签 |
| 密钥派生 | `Blake3.new_derive_key(context: &Text)` | `DERIVE_KEY_*` 标志 | 按上下文字符串派生独立子密钥 |

常量：`BLOCK_SIZE = 64`、`CHUNK_SIZE = 1024`、`OUTPUT_SIZE = 32`、`KEY_LEN = 32`。底层压缩函数也作为 `compress_reference` 公开导出。

### 实现 {#backend-dispatch}

`core.hash.crypto.blake3` 使用恒定时间 `UInt32` 算术在 1024 字节数据块与平衡父节点归并上运行单一的顺序纯 Verum 实现。VBC 解释器与原生 AOT 后端均执行完全相同的纯 Verum 代码，无需外部 C 或 SIMD 库依赖。

### 侧信道注意事项 {#side-channel-notes}

- **MAC 标签校验：** 将 `blake3_keyed` 用作 MAC 时，请始终使用 [`core.subtle.constant_time.constant_time_eq`](/zh/docs/stdlib/subtle) 比较标签，切勿使用 `==`。
- **长度扩展攻击：** SHA-256 与 SHA-512 属于 Merkle–Damgård 哈希，若被误用为 `hash(key || msg)` 会遭受长度扩展攻击。带密钥 SHA-2 认证请始终使用 [`core.mac.hmac`](/zh/docs/stdlib/mac)。（SHA-3、SHAKE 与 BLAKE3 在构造上天然免疫长度扩展攻击。）

## 状态与文件布局 {#status-file-layout}

| 文件 | 状态 | 职责 |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32 / IEEE 802.3 校验和 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32C / Castagnoli 校验和（RFC 3720） |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 与 FNV-1a（32 位和 64 位，一次性与流式） |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3（32 位与 128 位 x64） |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — XXH64 快速非密码学哈希 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256（FIPS 180-4） |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384（FIPS 180-4，共享 `sha512.compress_block`） |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512（FIPS 180-4，暴露 `compress_block`） |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256、SHA3-512、SHAKE128、SHAKE256（FIPS 202 Keccak-f[1600]） |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3（无密钥、带密钥、KDF、XOF） |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1（仅用于遗留线协议兼容） |

## 另请参阅 {#see-also}

- [`core.mac`](/zh/docs/stdlib/mac) —— 带密钥的 HMAC-SHA-{1, 256, 384, 512} 与 Poly1305
- [`core.subtle`](/zh/docs/stdlib/subtle) —— `core.subtle.constant_time.constant_time_eq` 与易失性清零
- [`core.security.kdf`](/zh/docs/stdlib/security/kdf) —— HKDF、PBKDF2 与 Argon2id 密钥派生
- [`core.random`](/zh/docs/stdlib/random) —— CSPRNG 与带种子的 PRNG 生成器
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4)、[FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) 与 [BLAKE3 规范](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
