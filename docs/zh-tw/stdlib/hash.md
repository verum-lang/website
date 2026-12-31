---
sidebar_position: 6
title: "hash — 依保證區分的摘要函式"
description: "checksum / fast / crypto / legacy。這四者不可互換，而 mount 行即表明您所依賴的保證。"
status: partial
status_detail: "跨 checksum、fast、crypto 與 legacy 子模組的純 Verum 實作已在直譯器下透過 core-tests/hash/{checksum,fast,legacy,crypto} 涵蓋 IEEE CRC-32、RFC 3720 CRC-32C、FNV、MurmurHash3、XXH64、FIPS 180-4 SHA-1/SHA-2、FIPS 202 SHA-3/SHAKE 與 BLAKE3 已知答案向量；固定陣列消費者的原生 AOT 對等性仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/zh-tw/docs/stdlib/hash"
---

# `core.hash` — 依所提供保證分組的雜湊函式 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5（`byte-primitive`）— 不依賴平台或系統呼叫的純 Verum 位元組摘要**

雜湊函式的選擇取決於您所需的性質，而下方四種性質**不可**互換。`core.hash` 依保證分組——而非依演算法家族或年代——因此呼叫點的 `mount` 行本身就說明了呼叫端所依賴的保證，不安全的替換在程式碼審查時無須開啟實作檔案即可察覺。

## 選擇雜湊家族 {#choosing-a-hash-family}

| 子模組 | 保證 | 適用於 | 絕不可用於 |
|---|---|---|---|
| `core.hash.checksum` | 偵測意外損毀 | 針對雜訊的傳輸／儲存完整性 | 任何攻擊者能接觸到的情境 |
| `core.hash.fast` | 快速、分佈均勻、非密碼學 | 雜湊表、草圖（sketches）、分片、快取鍵 | 內容定址、去重、簽章 |
| `core.hash.crypto` | 具抗碰撞性與抗前像性 | 承諾（commitments）、簽章、金鑰排程、內容定址 | — |
| `core.hash.legacy` | 設計上屬密碼學性質，實務上已遭破解 | 僅限於傳輸協定強制要求該確切摘要之處 | 任何安全性質 |
| [`core.mac`](/zh-tw/docs/stdlib/mac) | 含金鑰訊息驗證 | 使用秘密金鑰驗證真實性與完整性（HMAC、Poly1305、SipHash） | 無金鑰內容定址或檢查碼 |

## 快速開始 {#quick-start}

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

檢查碼（Checksum）用於偵測位元翻轉、截斷寫入與媒體損毀。它們不提供任何安全性質：要計算出具有相同 CRC 的第二筆輸入只是直接的線性代數。僅當威脅模型為意外雜訊時使用。

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

標準反射多項式 `0xEDB88320`（`POLY`），搭配初始 XOR `0xFFFFFFFF` 與最終 XOR `0xFFFFFFFF`，與 zlib、gzip 及 PNG 相符。

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// 單次計算
let digest: UInt32 = crc32(b"hello world");

// 串流計算，支援非破壞性窺視與接續
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// 從先前的最終摘要接續計算
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| 項目 | 簽章 | 備註 |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | IEEE 802.3 反射多項式 |
| `Crc32.new` | `fn() -> Crc32` | 初始化初始 XOR 狀態 `0xFFFFFFFF` |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | 植入原始內部狀態（最終 XOR 前） |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | 將位元組吸收進執行中的 CRC |
| `Crc32.peek` | `fn(&self) -> UInt32` | 在不消耗累加器的情況下回傳已完成最終 XOR 的值 |
| `Crc32.finalize` | `fn(&self) -> UInt32` | 回傳最終 32 位元摘要（`state ^ 0xFFFFFFFF`） |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | 單次 CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | 從先前的最終 CRC-32 值接續計算 |

### `crc32c` — Castagnoli 多項式 {#crc32c-castagnoli-polynomial}

反射多項式 `0x82F63B78_u32`（`CRC32C_POLYNOMIAL`）。在短訊框上提供比 IEEE CRC-32 更強的漢明距離（Hamming-distance）錯誤偵測能力；廣泛用於 SCTP（RFC 4960 §6.8）、iSCSI（RFC 7143）、ext4/btrfs/XFS 與雲端物件檢查碼。

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| 項目 | 簽章 | 備註 |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Castagnoli 反射多項式 |
| `Crc32c.new` | `fn() -> Crc32c` | 初始化初始 XOR 狀態（`Default`、`Clone`、`PartialEq`、`Eq`、`Debug`） |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | 植入原始內部狀態（最終 XOR 前） |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | 吸收位元組 |
| `Crc32c.peek` | `fn(&self) -> UInt32` | 非破壞性窺視目前已完成最終 XOR 的檢查碼 |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | 非消耗性終結 |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | 消耗性終結 |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | 單次 CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | 從先前的最終 CRC-32C 值接續計算 |

## `core.hash.fast` — `fnv`、`murmur3`、`xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

快速、無金鑰、非密碼學的雜湊函式，適用於雜湊表、基數草圖、分片與快取鍵。

:::warning{title="雜湊洪水攻擊風險"}
由於這些雜湊函式無金鑰且為公開演算法，控制鍵值的攻擊者可以蓄意製造碰撞，將雜湊表查詢退化為線性時間。跨越不受信任的邊界時，請改用 [`core.mac.hmac`](/zh-tw/docs/stdlib/mac) 加以金鑰化，或從 [`core.random.secure`](/zh-tw/docs/stdlib/random) 取得種子。
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

Yann Collet 的 64 位元雜湊演算法，對至少 32 位元組的輸入使用 4 通道累加器與 3 回合雪崩終結器。串流與單次路徑會產生完全相同的摘要。

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3（32 位元與 128 位元 x64） {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

在傳輸格式上與 Cassandra `Murmur3Partitioner`、Guava 及 Apache Spark 分區相容。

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

`Murmur3Hash128` 儲存了 `high: UInt64` 與 `low: UInt64`，可透過 `high(&self) -> UInt64` 與 `low(&self) -> UInt64` 存取，並實作 `Clone`、`PartialEq`、`Eq` 與 `Debug`。`Crc32`、`Crc32c`、`Fnv1a32` 與 `Fnv1a64` 實作 `Default`、`Clone`、`PartialEq`、`Eq` 與 `Debug`；`XxHash64` 實作 `Default`（種子 `0`）、`Clone` 與 `Debug`。

### `fnv` — FNV-1 與 FNV-1a（32 位元與 64 位元） {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

無查表且狀態極簡的 Fowler–Noll–Vo 雜湊函式，適合短鍵值。除非傳輸格式明確強制要求 FNV-1，否則請優先使用 FNV-1a（先 XOR 再相乘）。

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

| 項目 | 簽章 | 備註 |
|---|---|---|
| `FNV_OFFSET_32`、`FNV_PRIME_32` | `UInt32` 常數（`0x811C9DC5`、`0x01000193`） | 標準 32 位元 FNV 基底與質數 |
| `FNV_OFFSET_64`、`FNV_PRIME_64` | `UInt64` 常數（`0xCBF29CE484222325`、`0x100000001B3`） | 標準 64 位元 FNV 基底與質數 |
| `fnv1_32`、`fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | 單次 32 位元 FNV-1 / FNV-1a |
| `fnv1_64`、`fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | 單次 64 位元 FNV-1 / FNV-1a |
| `Fnv1a32`、`Fnv1a64` | `new()`、`update(&mut self, &[Byte])`、`finalize(&self)` | 串流式 FNV-1a 雜湊器 |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="抗碰撞性在密碼學上已遭破解"}
SHA-1 的抗碰撞性在實務上已遭破解（包含選擇前綴碰撞攻擊）。絕對不要將 `core.hash.legacy.sha1` 用於數位簽章、憑證、承諾或內容定址去重。僅在外部傳輸協定強制要求 SHA-1 位元組時使用（例如 RFC 6455 WebSocket `Sec-WebSocket-Accept` 交握或舊版 Git 物件互通）。
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| 項目 | 簽章 | 備註 |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160 位元摘要大小 |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512 位元區塊大小 |
| `Sha1.new` | `fn() -> Sha1` | 建立新的串流狀態（`Default`） |
| `Sha1.fork` | `fn(&self) -> Sha1` | 複製串流中途狀態以供前綴共享 |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | 吸收輸入位元組 |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | 消耗狀態並回傳 20 位元組摘要 |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | 單次 SHA-1 |

## `core.hash.crypto` — 具抗碰撞性的摘要函式 {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="後端驗證範圍"}
在 VBC 直譯器下，`core-tests/hash/{checksum,fast,legacy,crypto}` 針對參考向量驗證了 CRC-32、CRC-32C、FNV、MurmurHash3、XXH64、SHA-1、SHA-256、SHA-384、SHA-512、SHA3-256、SHA3-512、SHAKE128、SHAKE256 與 BLAKE3（無金鑰、多區塊樹、含金鑰 MAC、KDF 與 XOF）。

這並不代表已取得完整 CAVP 認證或跨每個消費者的原生 AOT 對等性；原生固定陣列消費者仍保有[陣列呼叫結果的儲存與控制流限制](/zh-tw/docs/architecture/codegen#storage-of-array-call-results)。請分別驗證每個目標演算法與後端。
:::

三個具抗碰撞性的雜湊家族皆以純 Verum 實作，採用無分支整數算術且無外部 C 相依性：

- **SHA-2**（`sha256`、`sha384`、`sha512`）— FIPS PUB 180-4。TLS 1.3、簽章與標準線路摘要的預設選擇。
- **SHA-3 與 SHAKE**（`sha3`）— FIPS PUB 202 Keccak-f[1600] 海綿結構（`Sha3_256`、`Sha3_512`、`Shake128`、`Shake256`）。用於後量子方案（ML-KEM、ML-DSA、SLH-DSA）與可擴展輸出（XOF）工作負載。
- **BLAKE3**（`blake3`）— 快速的樹狀結構雜湊，支援無金鑰、含金鑰 MAC、上下文繫結 KDF 與 XOF 模式。

| 演算法 | 區塊／速率 | 輸出 | 典型用途 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF 預設值、簽章、Rekor 項目 ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`、ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 內部雜湊、HKDF-SHA512 |
| SHA3-256 | 136 B（速率） | 32 B | FIPS 202 海綿摘要、後量子金鑰排程 |
| SHA3-512 | 72 B（速率） | 64 B | FIPS 202 寬海綿摘要 |
| SHAKE128 / SHAKE256 | 168 B / 136 B（速率） | 任意長度（XOF） | ML-KEM / ML-DSA 矩陣與種子擴展 |
| BLAKE3 | 64 B | 32 B / 任意長度（XOF） | 內容定址、Merkle 承諾、快速串流 |

### SHA-2 API 介面 {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// 串流狀態
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork 會複製鏈結字組、位元組計數與部分區塊以供前綴共享
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// 單次計算
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| 模組 | 常數 | 串流方法 | 單次／輔助函式 |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`、`OUTPUT_SIZE = 32`、`H_INIT`、`K` | `Sha256.new()`（`Default`）、`fork(&self)`、`update(&mut self, &[Byte])`、`finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`、獨立函式 `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`、`OUTPUT_SIZE = 48` | `Sha384.new()`（`Default`）、`fork(&self)`、`update(&mut self, &[Byte])`、`finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`、獨立函式 `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`、`OUTPUT_SIZE = 64` | `Sha512.new()`（`Default`）、`fork(&self)`、`update(&mut self, &[Byte])`、`finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`、獨立函式 `digest(&[Byte])`、`compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` 重複使用 `core.hash.crypto.sha512` 內部的 `compress_words_buf` 與 `compress_words_slice` 輔助函式，搭配 FIPS 180-4 §5.3.4 初始值並將輸出截斷為 48 位元組。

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

### 標準 SHA-2 測試向量 {#standard-sha-2-test-vectors}

用於自我檢查的參考 FIPS 180-4 預期輸出（不代表對每個後端皆已取得完整 CAVP 認證）：

| 輸入 | SHA-256 輸出（十六進位） |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| 輸入 | SHA-384 輸出（十六進位） |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| 輸入 | SHA-512 輸出（十六進位） |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 與 SHAKE（FIPS PUB 202） {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` 以純 Verum 實作 Keccak-f[1600] 海綿結構，提供固定長度摘要（`Sha3_256`、`Sha3_512`）與可擴展輸出函式（`Shake128`、`Shake256`）。

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// 單次固定長度摘要（陣列或 List<Byte>）
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// 串流 SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// 透過 SHAKE256 進行可擴展輸出（XOF）
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// 單次 XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| 型別／函式 | API | 備註 |
|---|---|---|
| `Sha3_256` | `new()`、`fork(&self)`、`update(&mut self, &[Byte])`、`update_byte(&mut self, Byte)`、`finalize(mut self) -> [Byte; 32]`、`finalize_list(&mut self) -> List<Byte>`、`digest(&[Byte]) -> [Byte; 32]`、`digest_list(&[Byte]) -> List<Byte>` | 速率 `SHA3_256_RATE`（136 B），輸出 `SHA3_256_OUTPUT_SIZE`（32 B） |
| `Sha3_512` | 相同介面，輸出為 `[Byte; 64]` | 速率 `SHA3_512_RATE`（72 B），輸出 `SHA3_512_OUTPUT_SIZE`（64 B） |
| `Shake128`、`Shake256` | `new()`、`fork(&self)`、`update(&mut self, &[Byte])`、`update_byte(&mut self, Byte)`、`squeeze(&mut self, out_len: Int) -> List<Byte>`、`squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`、`squeeze_byte(&mut self) -> Byte`、`xof(data: &[Byte], out_len: Int) -> List<Byte>` | 速率分別為 `SHAKE128_RATE`（168 B）與 `SHAKE256_RATE`（136 B） |
| 獨立簡寫函式 | `sha3_256`、`sha3_512`、`shake128`、`shake256` | 封裝 `.digest` 與 `.xof` 的模組層級函式 |

開始擠出（squeeze）之後，若在 `Shake128` 或 `Shake256` 執行個體上呼叫 `update` 或 `update_byte` 將會觸發 panic。

---

## BLAKE3 {#blake3}

BLAKE3 提供單一的 7 回合樹狀結構壓縮原語，支援三種網域分離（domain-separated）模式（無金鑰摘要、含金鑰 MAC 與上下文繫結 KDF）以及任意長度的 XOF 輸出。

### 選擇 BLAKE3 與 SHA-2 {#choosing-blake3-vs-sha-2}

| 性質 | BLAKE3 | SHA-2 |
|---|---|---|
| 樹狀結構壓縮 | 是 | 否 |
| 原生含金鑰雜湊 MAC 模式 | 是（`blake3_keyed`） | 需要 HMAC 包裝 |
| 原生上下文繫結 KDF | 是（`blake3_derive_key`） | 需要 HKDF 包裝 |
| 可擴展輸出（XOF） | 是（`finalize_xof`） | 否 |
| FIPS 180-4 / TLS 1.3 密碼套件 | 否 | 是 |

### API 介面 {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// 單次無金鑰雜湊
let h: [Byte; 32] = blake3(b"hello world");

// 含金鑰雜湊（MAC 模式）
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// 上下文繫結 KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// 串流模式
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — 輸出任意長度至切片或新配置的 List<Byte>
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| 模式 | 建構子 | 網域分離 | 使用情境 |
|---|---|---|---|
| 無金鑰摘要 | `Blake3.new()` | 預設 IV | 內容定址、Merkle 樹、一般摘要 |
| 含金鑰 MAC | `Blake3.new_keyed(key: &[Byte; 32])` | `KEYED_HASH` 旗標 | 驗證標籤 |
| 金鑰衍生 | `Blake3.new_derive_key(context: &Text)` | `DERIVE_KEY_*` 旗標 | 依上下文字串產生的獨立子金鑰 |

常數：`BLOCK_SIZE = 64`、`CHUNK_SIZE = 1024`、`OUTPUT_SIZE = 32`、`KEY_LEN = 32`。低階壓縮函式亦以 `compress_reference` 公開。

### 實作 {#backend-dispatch}

`core.hash.crypto.blake3` 使用固定時間的 `UInt32` 算術，在 1024 位元組區塊與平衡父節點合併上執行單一循序純 Verum 實作。VBC 直譯器與原生 AOT 後端下皆執行完全相同的純 Verum 程式碼，無外部 C 或 SIMD 程式庫相依性。

### 側通道注意事項 {#side-channel-notes}

- **MAC 標籤驗證：** 將 `blake3_keyed` 用作 MAC 時，請務必使用 [`core.subtle.constant_time.constant_time_eq`](/zh-tw/docs/stdlib/subtle) 比較標籤，切勿使用 `==`。
- **長度擴展攻擊：** SHA-256 與 SHA-512 屬於 Merkle–Damgård 雜湊，若誤用為 `hash(key || msg)` 會遭受長度擴展攻擊。含金鑰的 SHA-2 驗證請一律使用 [`core.mac.hmac`](/zh-tw/docs/stdlib/mac)。（SHA-3、SHAKE 與 BLAKE3 在建構上即免疫長度擴展攻擊。）

## 狀態與檔案配置 {#status-file-layout}

| 檔案 | 狀態 | 角色 |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32 / IEEE 802.3 檢查碼 |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32C / Castagnoli 檢查碼（RFC 3720） |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 與 FNV-1a（32 位元與 64 位元，單次與串流） |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3（32 位元與 128 位元 x64） |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — XXH64 快速非密碼學雜湊 |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256（FIPS 180-4） |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384（FIPS 180-4，共用 `sha512.compress_block`） |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512（FIPS 180-4，公開 `compress_block`） |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256、SHA3-512、SHAKE128、SHAKE256（FIPS 202 Keccak-f[1600]） |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3（無金鑰、含金鑰、KDF、XOF） |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1（僅供舊版線路相容性） |

## 延伸閱讀 {#see-also}

- [`core.mac`](/zh-tw/docs/stdlib/mac) — 含金鑰的 HMAC-SHA-{1, 256, 384, 512} 與 Poly1305
- [`core.subtle`](/zh-tw/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` 與揮發性清零
- [`core.security.kdf`](/zh-tw/docs/stdlib/security/kdf) — HKDF、PBKDF2 與 Argon2id 金鑰衍生
- [`core.random`](/zh-tw/docs/stdlib/random) — CSPRNG 與種子化 PRNG 產生器
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4)、[FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202) 與 [BLAKE3 規格](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
