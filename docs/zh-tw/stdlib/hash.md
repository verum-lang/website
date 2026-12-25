---
sidebar_position: 6
title: "hash — 依保證區分的摘要函式"
description: "checksum / fast / crypto / legacy。這四者不可互換，而 mount 行即表明您所依賴的保證。"
status: unverified
locale: "zh-tw"
canonicalId: "stdlib/hash"
canonicalSha256: "f84b4b37991587a6"
slug: "/zh-tw/docs/stdlib/hash"
---

# `core.hash` — 依所提供保證分組的雜湊函式 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

雜湊函式的選擇取決於您所需的性質，而下方四種性質**不可**互換。本模組依保證分組 — 而非依演算法家族或年代 — 因此呼叫點的 `mount` 行本身就說明了呼叫端所依賴的保證，錯誤的選擇在程式碼審查時無須開啟檔案即可察覺。

| 模組 | 保證 | 適用於 | 絕不可用於 |
|---|---|---|---|
| `core.hash.checksum` | 偵測**意外**損毀 | 針對雜訊的傳輸／儲存完整性 | 任何攻擊者能接觸到的情境 |
| `core.hash.fast` | 快速、分佈均勻、**非密碼學** | 雜湊表、基數草圖（sketches）、分片、快取鍵 | 內容定址、去重、簽章 |
| `core.hash.crypto` | 具抗碰撞性與抗前像性 | 承諾（commitments）、簽章、金鑰排程、內容定址 | — |
| `core.hash.legacy` | 設計上屬密碼學性質，實務上**已遭破解** | 僅限於傳輸協定強制要求該位元組格式之處 | 任何安全性質 |

含金鑰的驗證（Keyed authentication）並非雜湊 — 請參閱 [`core.mac`](/zh-tw/docs/stdlib/mac)。

## `core.hash.checksum` — crc32、crc32c {#core-hash-checksum-crc32-crc32c}

檢查碼（Checksum）用於偵測位元翻轉、截斷寫入與壞軌。它們完全不提供任何安全性質：要產生具有相同 CRC 的第二筆輸入只是線性代數練習，算不上攻擊。當對手是雜訊時使用。

## `core.hash.fast` — fnv、murmur3、xxhash {#core-hash-fast-fnv-murmur3-xxhash}

快速、無金鑰、非密碼學雜湊。是雜湊表、基數草圖、分片與快取鍵的預設首選。

**唯一風險：** 由於它們無金鑰且內部實作公開，能自行選擇輸入的攻擊者可以計算出碰撞，進而將雜湊表退化成串列 — 造成演算法複雜度阻斷服務（DoS）攻擊。當輸入跨越信任邊界時，請使用 [`core.mac.hmac`](/zh-tw/docs/stdlib/mac) 為雜湊加上金鑰，或從 [`core.random.secure`](/zh-tw/docs/stdlib/random) 為草圖取得隨機種子。

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

此處沒有自由選擇的餘地。SHA-1 的抗碰撞性已宣告死亡（2017 年 SHAttered 攻擊；自 2020 年起出現選擇前綴碰撞）。抗前像性仍舊存在，這也是 RFC 6455 得以繼續使用它的原因：WebSocket accept-key 只是一種交握回聲，並不從摘要中衍生任何安全性質。絕對不要將 SHA-1 用於簽章、憑證、承諾或去重。

## `core.hash.crypto` — 具抗碰撞性的摘要函式 {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="SHA-256 驗證取決於特定後端"}

在 macOS arm64 上，一般的直譯器 `Sha256.digest` 呼叫能順利完成，且對跨區塊的已知答案輸入，每個預期摘要位元組皆完全相符。這驗證了 [`Sha256` 實作](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr) 中的更新、壓縮、填補與定案流程，包含其推斷的 `UInt64.to_be_bytes()` 長度轉換。

此結果並不代表完整的演算法一致性、其他雜湊實作或原生摘要執行皆已通過驗證。原生陣列消費端仍受限於[儲存與控制流限制](/zh-tw/docs/architecture/codegen#storage-of-array-call-results)。針對性的 LLVM/JIT 轉換檢查並無法驗證完整的 AOT 摘要程式。每種演算法與後端皆需要各自的驗證。

:::

提供三個一級原語雜湊家族：

* **SHA-2**（`sha256`、`sha384`、`sha512`）— FIPS PUB 180-4。TLS 1.3 的預設標準、簽章生態系與標準傳輸摘要。
* **SHA-3 與 SHAKE**（`sha3`）— FIPS PUB 202 Keccak-f[1600] 海綿結構（`Sha3_256`、`Sha3_512`、`Shake128`、`Shake256`）。用於後量子密碼學方案（ML-KEM、ML-DSA、SLH-DSA）與可擴展輸出函式（XOF）工作負載。
* **BLAKE3**（`blake3`）— 具備三種模式（無金鑰／含金鑰／上下文繫結 KDF）與可擴展輸出 XOF 模式的現代快速雜湊。為內容定址、現代 Merkle 承諾與快速串流的預設首選。

| 變體 | 區塊／速率大小 | 輸出大小 | 典型用途 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF 預設值、多數簽章、檢查碼、Rekor v1 項目 ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384` 套件、ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 內部雜湊、HKDF-SHA512、寬輸出變體 |
| SHA3-256 | 136 B（速率） | 32 B | FIPS 202 海綿摘要、後量子金鑰排程 |
| SHA3-512 | 72 B（速率） | 64 B | FIPS 202 寬海綿摘要 |
| SHAKE128 / SHAKE256 | 168 B / 136 B（速率） | 任意長度（XOF） | ML-KEM / ML-DSA 矩陣與種子擴展 |
| BLAKE3 | 64 B | 32 B（預設）／任意長度（XOF） | 內容定址、IPFS CIDv1、Merkle 承諾、快速串流 |

所有三個家族 — SHA-2（`sha256`、`sha384`、`sha512`）、SHA-3 / SHAKE（`sha3`）與 BLAKE3（`blake3`）— 皆以純 Verum 實作，採用無分支（branch-free）、固定時間（constant-time）的整數算術，無外部 C 相依性，亦無獨立的主機密碼學內建函式分派。

## API 介面 {#api-surface}

### 型別與建構子 {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// 串流狀態
let mut s: Sha256 = Sha256.new();

// 單次呼叫
let digest: [Byte; 32] = Sha256.digest(data);
```

### 串流操作 {#streaming-operations}

使用 `update` 餵入位元組，並以 `finalize` 消耗串流狀態。對於 SHA-256，`fork()` 會複製鏈結字組（chaining words）、位元組計數與部分區塊。當多則訊息共用前綴時，只需吸收該前綴一次，並在附加各自後綴前進行分岔（fork）。對其中一個分支定案後，其餘分支仍可繼續使用。已知答案程式已驗證在區塊內進行分岔後的兩個摘要結果。[SHA-256 分岔測試](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)。

### 大小常數 {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128（繼承自 SHA-512）
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### 低階壓縮原語（SHA-512） {#low-level-compression-primitive-sha-512}

公開供 SHA-384、SHA-512/256 以及任何其他共用此壓縮函式的 SHA-512 衍生方案使用：

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## 基本用法 {#basic-usage}

### 單次雜湊 {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### 串流（適用於大型輸入） {#streaming-for-large-inputs}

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

### 使用 SHA-512 取得更寬的輸出 {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // 假設您需要一把 512 位元金鑰來衍生兩把 256 位元子金鑰。
    Sha512.digest(&concat(password, salt))
}
```

## 演算法細節 {#algorithm-details}

### SHA-256（FIPS 180-4 §6.2） {#sha-256-fips-180-4-6-2}

- 處理 512 位元（64 位元組）區塊。
- 每個區塊執行 64 回合。
- 八個 32 位元工作暫存器（H[0..8]）。
- 最終摘要採用大端序（big-endian）序列化。
- 初始 H 值 — 前 8 個質數（2..19）平方根的小數部分前 32 位元。
- 回合常數 K[0..64] — 前 64 個質數立方根的小數部分前 32 位元。

### SHA-512（FIPS 180-4 §6.4） {#sha-512-fips-180-4-6-4}

- 處理 1024 位元（128 位元組）區塊。
- 每個區塊執行 80 回合。
- 八個 64 位元工作暫存器。
- 填補中包含 128 位元長度欄位（在串流狀態中跨 `length_hi` + `length_lo` 進行進位傳遞）。

### SHA-384（FIPS 180-4 §5.3.4） {#sha-384-fips-180-4-5-3-4}

壓縮過程與 SHA-512 完全相同，僅有以下兩處差異：

- 初始 H 值（FIPS §5.3.4，取自質數 23..53 平方根的小數部分）。
- 最終輸出截斷至 H[0..6]（384 位元 = 48 位元組）。

因此 `sha384.vr` 模組是一個直接重用 `sha512.compress_block` 的薄型串流包裝器。

## 測試向量 {#test-vectors}

下表提供用於檢查實作的標準預期輸出。這並不表示每個變體與後端皆已通過完整的 FIPS 或 NIST CAVP 一致性執行。

| 輸入 | SHA-256 輸出（十六進位） |
|---|---|
| `""`（空字串） | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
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

VCS 驗證卸載：`vcs/specs/L1-core/security/sha2_kat.vr`（形態）與 `L1-core/security/run/` 底下的 CAVP 驅動執行（位元組精確）。

---

## SHA-3 與 SHAKE（FIPS PUB 202） {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` 以純 Verum 實作了 Keccak-f[1600] 海綿結構，提供固定長度摘要（`Sha3_256`、`Sha3_512`）與可擴展輸出函式（`Shake128`、`Shake256`）。每個雜湊器皆支援串流式 `update` / `update_byte`，並可透過 `fork()` 共用前綴。

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// 單次呼叫固定長度摘要
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// 串流式 SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// 透過 SHAKE256 進行可擴展輸出（XOF）
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

速率與輸出常數：`SHA3_256_RATE`（136）、`SHA3_256_OUTPUT_SIZE`（32）、`SHA3_512_RATE`（72）、`SHA3_512_OUTPUT_SIZE`（64）、`SHAKE128_RATE`（168）以及 `SHAKE256_RATE`（136）。在擠出（squeeze）之後對 `Shake128` 或 `Shake256` 實例呼叫 `update` 或 `update_byte` 將會觸發 panic。

---

## BLAKE3 {#blake3}

BLAKE3（O'Connor / Aumasson / Neves / Wilcox-O'Hearn，2020）是現代高速雜湊函式。單一原語支援三種模式、可平行化的樹狀結構壓縮，以及用於任意輸出長度的選用 XOF。

### 何時選擇 BLAKE3 而非 SHA-2 {#when-to-choose-blake3-over-sha-2}

| 性質 | BLAKE3 | SHA-2 |
|---|---|---|
| 吞吐量（現代 x86 + AVX-512） | 2–4 GiB/s/核心 | 0.5–1.5 GiB/s/核心（具 SHA-NI） |
| 吞吐量（ARM NEON） | 1–2 GiB/s/核心 | ~1 GiB/s/核心 |
| 樹狀結構（可平行化） | ✓ | ✗ |
| 含金鑰雜湊模式（取代 HMAC） | ✓ | 需要 HMAC 包裝 |
| 上下文繫結 KDF | ✓（`derive_key`） | 需要 HKDF 包裝 |
| 可擴展輸出（XOF） | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS 1.3 密碼套件 ID | ✗ | ✓ |

內容定址、現代 Merkle 承諾與高速串流請使用 BLAKE3。在 FIPS / NIST / TLS 1.3 強制要求的場景則使用 SHA-2。

### API 介面 {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// 單次無金鑰雜湊。
let h: [Byte; 32] = blake3(b"hello world");

// 含金鑰雜湊（MAC 模式）— 取代 HMAC-BLAKE2。
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// 上下文繫結 KDF — 依用途標籤產生獨立子金鑰。
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// 串流式。
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — 任意長度輸出。
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### 三種模式 — 網域分離 {#three-modes-domain-separation}

這三種模式共用單一壓縮函式，僅在混入 IV 的**旗標位元組**有所區別：

| 模式 | 建構子 | 網域旗標 | 使用情境 |
|---|---|---|---|
| 無金鑰雜湊 | `Blake3.new()` | （無） | 內容定址、一般摘要 |
| 含金鑰雜湊 | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC；取代 HMAC-BLAKE2 |
| 金鑰衍生 | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF；在指定 BLAKE3 的方案中取代 HKDF |

旗標位元組分離確保了對於任何輸入皆滿足 `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` — 對特定金鑰誤用模式可在結構上被區別出來。

### 樹狀結構 {#tree-structure}

輸入會被切分為 1024 位元組的**區塊組（chunks）**。每個區塊組透過壓縮函式處理 16 × 64 位元組的區塊，並產生一個 32 位元組的區塊組鏈結值（chunk-CV）。相鄰的區塊組 CV 會透過**父節點壓縮**呼叫成對合併為父節點 CV；該樹採用 Bao 風格的正規平衡配置。`finalize` 沿右邊緣走訪以產生 32 位元組的根摘要（或在 XOF 模式下產生無限長的串流）。

樹狀結構具備*可平行化*特性：獨立的區塊組可平行壓縮，而合併階段則為對數時間摺疊。

### 實作 {#backend-dispatch}

`core.hash.crypto.blake3` 使用單一純 Verum 實作（`compress`）來處理區塊壓縮、區塊組鏈結、父節點合併與 XOF 輸出提取。它不會分派至 `verum.crypto.blake3_*` 內建函式或外部 C/SIMD 程式庫。

完整的 BLAKE3 樹與七回合壓縮函式皆以固定時間的 `UInt32` 算術循序執行，因此 VBC 直譯器與原生 AOT 後端執行的是完全相同的純 Verum 程式碼。

### 常數 {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### 固定時間／旁道防護 {#constant-time-side-channels}

BLAKE3 的壓縮函式在設計上不含與秘密資料相關的分支與記憶體存取（完全以 `UInt32` 進行算術混合）。本實作遵循此性質；當將 BLAKE3 用作 MAC（`keyed_hash`）時，請在*輸出比較*位置搭配 `core.subtle.constant_time_eq` 使用。

### 參考文獻 {#reference}

* BLAKE3 規格，〈BLAKE3: one function, fast everywhere〉，O'Connor / Aumasson / Neves / Wilcox-O'Hearn，2020-01-09。
  [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01（資訊性文件）。

## 效能 {#performance}

SHA-2、SHA-3/SHAKE 與 BLAKE3 皆透過其純 Verum 實作執行，不依賴外部 C 或硬體密碼學程式庫。代表性純 Verum 參考吞吐量：

| 平台 | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64（Zen 4，4.5 GHz） | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

對於無法輕鬆放入記憶體的輸入，請使用串流式 `update`；單次呼叫的便利函式 `digest` 除了輸入切片外不額外配置緩衝區。

## 旁道安全注意事項 {#side-channel-notes}

- **時序安全。** 參考實作對輸入位元組完全無分支：回合迴圈具有固定疊代次數，且沒有任何查表操作以秘密資料作為索引（全數為位元運算與固定索引的 H[] / K[] 存取）。

- **長度擴展攻擊（Length-extension）。** SHA-256 與 SHA-512 屬於 Merkle-Damgård 雜湊，若直接作為含金鑰 MAC（`hash(key || message)`）使用，會容易遭受長度擴展攻擊。這**並非**雜湊函式本身的缺陷 — 而是協定設計錯誤。進行訊息驗證時，請務必使用專門設計來抵禦長度擴展攻擊的 [`core.mac.hmac`](/zh-tw/docs/stdlib/mac)。

- **抗碰撞性。** SHA-256 在密碼學上仍具抗碰撞性；公開的前像與第二前像攻擊仍遙不可及。SHA-1 已不建議用於簽章，但仍保留於 `core.hash.legacy.sha1` 中供需要它的協定使用（Git SHA-1、TOTP 中的舊版 HMAC-SHA1 等）。

## 與其他模組的關係 {#relation-to-other-modules}

- [`core.mac.hmac`](/zh-tw/docs/stdlib/mac) 使用 SHA-2 作為其壓縮函式。
- [`core.security.kdf.hkdf`](/zh-tw/docs/stdlib/security/kdf) 建構於 HMAC-SHA-{256, 384, 512} 之上。
- [`core.net.tls`](/zh-tw/docs/stdlib/net/tls/) 在 TLS 1.3 金鑰排程與交握紀錄雜湊（transcript hash）中使用 SHA-256/SHA-384。

## 檔案結構 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — 非密碼學檢查碼 |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — 非密碼學檢查碼 |
| `core/hash/fast/fnv.vr` | FNV-1 與 FNV-1a（32 位元與 64 位元）— 快速非密碼學雜湊 |
| `core/hash/fast/murmur3.vr` | MurmurHash3（32 位元與 128 位元）— 快速非密碼學雜湊 |
| `core/hash/fast/xxhash.vr` | XXH64 — 快速非密碼學雜湊 |
| `core/hash/crypto/sha256.vr` | SHA-256（FIPS 180-4） |
| `core/hash/crypto/sha384.vr` | SHA-384（FIPS 180-4，共用 `sha512.compress_block`） |
| `core/hash/crypto/sha512.vr` | SHA-512（FIPS 180-4，公開 `compress_block`） |
| `core/hash/crypto/sha3.vr` | SHA3-256、SHA3-512、SHAKE128、SHAKE256（FIPS 202 Keccak-f[1600]） |
| `core/hash/crypto/blake3.vr` | BLAKE3（無金鑰摘要、含金鑰 MAC、KDF、XOF） |
| `core/hash/legacy/sha1.vr` | SHA-1（僅供舊版傳輸協定相容） |

模組總覽檔位於 `core/hash/mod.vr` 與 `core/hash/{checksum,fast,crypto,legacy}/mod.vr`。

## `crc32` — 非密碼學檢查碼 {#crc32-non-cryptographic-checksum}

因為同樣屬於面向位元組的摘要而與 SHA-2 家族一同打包，但**這並非密碼學雜湊函式** — 攻擊者可以輕易重現任何目標檢查碼。當完整性檢查必須具備防竄改能力時，請使用 SHA-256 或 HMAC。

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// 單次呼叫
let digest: UInt32 = crc32(b"hello world");

// 串流式
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

標準 IEEE 802.3 / RFC 1952（gzip）多項式 0xEDB88320，具備反轉輸入、反轉輸出、前互斥或 `0xFFFFFFFF` 與最終互斥或 `0xFFFFFFFF`。結果與 zlib 的 `crc32`、`crc32` 命令列工具、Python 的 `binascii.crc32` 及 Rust 的 `crc32fast.hash` 相符。

## `crc32c` — Castagnoli 多項式 {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

反轉多項式 `0x82F63B78`（Castagnoli）。在 27..127 位元承載上具備優於 CRC-32/IEEE 的錯誤偵測能力（Koopman & Chakravarty，2004）。用於 SCTP（RFC 4960 §6.8）、iSCSI 資料摘要（RFC 7143 §10.4.3）、ext4/btrfs/f2fs/XFS 檔案系統與 Google Cloud Storage 物件檢查碼。後續可於內建函式後方引入 SSE4.2 / ARMv8 CRC32C 硬體指令以獲得約 10× 加速。

## `xxhash` — XXH64 快速非密碼學雜湊 {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collet 的 XXH64。非密碼學速度冠軍：純 Verum 實作可達約 3 GB/s（對 ≥ 32 位元組的輸入採用 4 通道平行累加器；較小輸入採用 seed + PRIME64_5；最後進行 3 回合雪崩混合）。串流輸出永遠等於單次輸出 — `update` / `finalize` 路徑以完全相同的方式緩衝尾部資料。

用於 Facebook RocksDB blob 檔案完整性、LZ4 影格格式內容檢查碼、ClickHouse 分析欄位雜湊、Redis rax 與 Ceph。**非**密碼學雜湊 — 惡意輸入可輕易製造碰撞。

## `murmur3` — MurmurHash3（32 位元 + 128 位元） {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby，2011 年提出。傳輸格式相容於 Cassandra Murmur3Partitioner、Guava `Hashing.murmur3_*`、Apache Spark 分割、Apache Commons Codec 與 Rust `fastmurmur3`。提供兩種變體 — 32 位元用於雜湊表，128 位元（x64 變體）用於大規模情境下需要考量生日碰撞機率之處。

與 XXH64 同樣具備「非密碼學」警語 — 僅適用於分割鍵、BloomFilter 指紋與去重指紋。面對不可信的對等端時，請使用 SHA-256 或 HMAC。

## `fnv` — FNV-1 與 FNV-1a（32 位元 + 64 位元） {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

Fowler–Noll–Vo 非密碼學雜湊，無查表且啟動負擔極低，適合短鍵與精簡目標平台。除非傳輸格式明確要求 FNV-1，否則請優先選用 `fnv1a_*`（先 XOR 再乘法）而非 `fnv1_*`。

## 參考資料 {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — 安全雜湊標準
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — 資訊性 SHA-2 文件
- [NIST CAVP 測試向量](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
