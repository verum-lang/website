---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "區塊加密（AES）與串流加密（ChaCha20）原語。由 AEAD 建構在內部使用；極少直接使用。"
status: partial
status_detail: "Ring 1.5 (byte-primitive)。純 Verum 實作的 AES-128/256 與 ChaCha20。core-tests/security/cipher/{aes, chacha20} 已在直譯器下通過；單一區塊 AES FIPS 197 測試向量已通過直譯器與 AOT 驗證。"
locale: "zh-tw"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "3b57976ab0e9f854"
slug: "/zh-tw/docs/stdlib/security/cipher"
---

# `core.security.cipher` — 對稱式密碼 {#core-security-cipher-symmetric-ciphers}

**Ring 1.5（`byte-primitive`）— 純 Verum 實作的 AES-128/256 區塊加密與 ChaCha20 串流加密**

## 快速入門 {#quick-start}

使用 NIST FIPS 197 附錄 B 測試向量加解密單一 16 位元組區塊（針對應用程式資料，請優先使用 [`core.security.aead`](/zh-tw/docs/stdlib/security/aead)）：

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // NIST FIPS 197 附錄 B 金鑰與明文區塊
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
    // FIPS 197 附錄 B 密文開頭為 0x39, 0x25, 0x84, 0x1d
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

## 兩種密碼，皆透過 AEAD 使用 {#two-ciphers-both-used-through-aead}

Verum 內建兩種對稱式密碼，各自屬於不同的*家族*：

- **AES** — 一種*區塊加密*（block cipher）。每次加密或解密一個固定大小的區塊（16 位元組）。區塊加密只有在使用*作業模式*（CTR、GCM、CBC、ECB 等）包裝後，才能成為實用的加密方案。
- **ChaCha20** — 一種*串流加密*（stream cipher）。產生金鑰串流（keystream），並將其與明文進行 XOR 運算。天然可加密任意長度；無需區塊對齊，無需填充（padding）。

在正式環境的 Verum 程式碼中，您幾乎不會直接使用這些原語 — 您會使用 [`aead`](/zh-tw/docs/stdlib/security/aead) 層，它將每種密碼與驗證器配對，並提供 TLS 1.3 與 QUIC 所需的完整加密／解密驗證（sealed/opened）API。

此模組存在的原因如下：

1. AEAD 建構需要一個乾淨、隔離且可稽核的密碼核心。將加密與驗證分離可讓稽核軌跡更清晰。
2. 某些協定確實會直接使用原始密碼 — 例如 QUIC 的**標頭保護（header protection）**使用單一區塊 AES（無作業模式）來遮罩封包編號。這直接建構在 `aes.vr` 之上，繞過了 AEAD 層。
3. 在極少數情況下，應用程式需要客製化的金鑰串流 XOR 用法（例如自訂的串流協定）。

如果您想加密應用程式資料，**請略過本頁並使用 [`aead`](/zh-tw/docs/stdlib/security/aead)。**

## 底層使用哪種密碼？ {#which-cipher-underneath}

這個選擇主要體現在 AEAD 層：

| AEAD | 底層密碼 | 軟體固定時間行為 |
|---|---|---|
| AES-128-GCM | AES-128 | 查表驅動的純 Verum 參考實作（見[側通道](#side-channels)） |
| AES-256-GCM | AES-256 | 查表驅動的純 Verum 參考實作（256 位元金鑰） |
| ChaCha20-Poly1305 | ChaCha20 | 純軟體下天然具備固定時間特性（僅使用 ARX，無查表操作） |

選擇指引：

- 當您在純軟體環境中需要可預測的固定時間行為，或部署於多樣化的硬體平台時，請優先選擇 **ChaCha20-Poly1305**。
- 當協定相容性要求 AES-GCM（例如 TLS 1.3 / QUIC 套件），或法規強制要求 256 位元金鑰安全邊際時，請使用 **AES-128-GCM** 或 **AES-256-GCM**。

---

## AES — `core.security.cipher.aes` {#aes}

### 什麼是 AES？ {#what-is-aes}

AES（Advanced Encryption Standard，進階加密標準）是世界上部署最廣泛的對稱式密碼。於 2001 年發布為 NIST FIPS 197。區塊大小為 128 位元，金鑰長度為 128/192/256 位元。Verum 支援 128 與 256 — AES-192 被刻意省略，因為沒有現代協定會協商使用它。

AES 本身並不是一個加密方案 — 它是一個偽隨機置換（PRP, pseudorandom permutation）。您給它一個 16 位元組區塊與一把金鑰，它回傳一個轉換後的 16 位元組區塊。若要加密更長的資料，您必須將它與**作業模式**結合 — 用於 AEAD 的 CTR/GCM、用於舊版互通的 CBC，以及僅用於極少數特殊用途（如 QUIC 標頭保護）的單一區塊 ECB。

### API {#api}

```verum
mount core.security.cipher.aes.{
    // 固定常數
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — 回合數
    AES128_NK,                   // 4  — 以 u32 字組計算的金鑰長度
    AES128_RK_WORDS,             // 44 — 回合金鑰的 u32 字組總數

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // 型別化金鑰與回合金鑰狀態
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

### 概念 — 回合金鑰、SubBytes、ShiftRows、MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES 透過以下步驟處理每個 16 位元組區塊：

1. **初始金鑰加法**（將區塊與第 0 個回合金鑰進行 XOR 運算）。
2. 數個**完整回合**（AES-128 為 9 回合，AES-256 為 13 回合），每一回合包含：
   - **SubBytes** — 透過固定的 256 項 S-box 替換每個位元組。
   - **ShiftRows** — 在狀態矩陣中旋轉位元組位置。
   - **MixColumns** — 將每一行（column）乘以 GF(2^8) 中的固定多項式。將每個位元組擴散到整行。
   - **AddRoundKey** — 與下一個回合金鑰進行 XOR 運算。
3. **最終回合** — 與完整回合相同，但不包含 MixColumns。

回合金鑰序列（AES-128 為 44 個 `UInt32`，AES-256 為 60 個）透過 `RoundKeys128.expand` 或 `RoundKeys256.expand` 從密碼金鑰一次展開。將其儲存下來可讓區塊操作在每個區塊上略過重新衍生金鑰的步驟。

### 快速範例 — 加密單一區塊 {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 附錄 C.1 — 標準的 AES-128 測試向量。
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

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (十六進位)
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

### 單一區塊解密（FIPS 197 §5.3） {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` 與 `aes256_decrypt_block` 實作了 FIPS 197 §5.3 的反向密碼（`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`），以相反的回合順序走訪**同一組**已展開的 `RoundKeys128` / `RoundKeys256` 排程，因此呼叫端無需單獨的解密金鑰排程。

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

現代 AEAD 模式（例如 AES-GCM）皆基於計數器模式（counter mode），不論加密或解密都只會呼叫 `aes128_encrypt_block` / `aes256_encrypt_block`。反向區塊函式是為了與區塊模式協定互通的呼叫端而存在；針對應用程式資料，請務必優先使用 [`core.security.aead`](/zh-tw/docs/stdlib/security/aead)。

### 為何沒有 AES-192？ {#why-no-aes-192}

AES-192 提供了介於 AES-128 與 AES-256 之間的安全性，但代價是不太常見的尷尬金鑰長度（24 位元組）。TLS 1.3 與 QUIC 皆不協商 AES-192。排除它可讓稽核範圍保持精簡。

### 演算法深度剖析 — 給專業人士 {#algorithm-deep-dive-for-professionals}

#### 金鑰展開（FIPS 197 §5.2） {#key-expansion-fips-197-5-2}

對於 AES-128（Nk = 4，Nr = 10，總共 `Nk × (Nr+1) = 44` 個 u32 字組）：

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

對於 AES-256（Nk = 8，Nr = 14，總共 `4 * 15 = 60` 個字組），迴圈還會執行 `if i mod Nk == 4: temp = SubWord(temp)` 以符合規格 — 每 4 個字組多出的這次 SubWord 用於補償更長的金鑰排程。

Verum 的 `RoundKeys128.expand` 與 `RoundKeys256.expand` 是規格的直接對應實作。

#### 回合函式（FIPS 197 §5.1 & §5.3） {#round-function-fips-197-5-1-5-3}

正向回合透過 256 位元組的正向 S-box（`SBOX`）讀取 16 個狀態位元組，直接對應 ShiftRows 的行索引，套用 MixColumns，並與回合金鑰進行 XOR 運算。

**MixColumns** 將每一行乘以 GF(2^8) 中的 `{03}x^3 + {01}x^2 + {01}x + {02}`。輔助函式 `xtime` 實作了乘以 `{02}` 的運算（左移並套用化約多項式 `{1b}`）；`xtime(x) ^ x` 即為 `{03}x`。反向回合則使用 `INV_SBOX` 並組合 `xtime` 來構成 `InvMixColumns` 所需的 GF(2^8) 乘數 `{09}`、`{0b}`、`{0d}`、`{0e}`。

#### 有限體算術 {#field-arithmetic}

GF(2^8) 元素以 `Byte`（無符號 8 位元）表示。AES 的化約多項式為 `x^8 + x^4 + x^3 + x + 1`（作為 9 位元數值即 `0x11b`）。`xtime` 會左移 1 位元，遮罩為 8 位元，測試最高位元（`b & 0x80`），並在該位元被設定時有條件地與 `0x1B` 進行 XOR 運算。

### 側通道 {#side-channels}

`core/security/cipher/aes.vr` 提供了使用 256 位元組查表（`SBOX` 與 `INV_SBOX`）以及在 `xtime` 中包含資料相依分支的純 Verum 參考實作。**對 256 位元組 S-box 進行查表操作在共享硬體上容易受到快取時序攻擊（cache-timing attack）的影響** — 位於同一顆實體 CPU 上的攻擊者可透過觀察快取行（cache-line）存取，以統計方法復原金鑰位元組。硬體 AES-NI / ARMv8 Crypto Extension 替換並非此純 Verum 參考模組的一部分。

當您在沒有硬體 AES 指令的共享或不受信任硬體上需要固定時間的軟體執行時，請優先使用 **ChaCha20**（透過 [`core.security.aead.chacha20_poly1305`](/zh-tw/docs/stdlib/security/aead#chacha20-poly1305)），它僅使用固定時間的 ARX 運算。

### 測試向量 — FIPS 197 附錄 C {#test-vectors-fips-197-appendix-c}

單一區塊 AES-128（FIPS 197 附錄 C.1）與 AES-256（附錄 C.3）的加解密往返測試向量在直譯器與 AOT 執行下皆符合已發表的 FIPS 197 輸出。

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### 什麼是 ChaCha20？ {#what-is-chacha20}

ChaCha20 是由 Daniel J. Bernstein 設計的串流加密演算法，於 [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) 標準化。主要特性：

- 256 位元金鑰、96 位元 nonce（IETF 變體）、32 位元計數器。
- 每組（key, counter, nonce）產生一個 64 位元組的金鑰串流區塊。
- 加密 = 明文 XOR 金鑰串流。解密方式完全相同。
- **在軟體中天然具備固定時間特性。** 無查表操作，無資料相依分支。僅在 32 位元字組上執行 ADD / XOR / ROT 運算。

適用情境首選：

- 沒有 AES 硬體加速的平台（行動裝置、嵌入式裝置、較舊的 CPU）。
- 重視可預測的軟體固定時間執行的情境。
- TLS 1.3 的 `TLS_CHACHA20_POLY1305_SHA256` 密碼套件。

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

### 快速範例 — 原始金鑰串流 {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### 快速範例 — 加解密訊息 {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // 依據 RFC 8439 設為 counter=1
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // 解密方式完全相同 — XOR 是自身的反運算
    xor_stream(key, nonce, ct.as_slice())
}
```

### 計數器起始值 {#counter-starting-value}

- 計數器 **0** 保留用於在 ChaCha20-Poly1305 AEAD 中衍生一次性 Poly1305 金鑰。
- 計數器 **1** 是主體加密開始的位置。

如果您在 AEAD 之外使用原始 ChaCha20，若需要完整的金鑰串流請從 `counter = 0` 開始；若要遵循 RFC 8439 慣例以確保互通性，請從 `counter = 1` 開始。

### 演算法 — 給專業人士 {#algorithm-for-professionals}

#### 狀態矩陣（RFC 8439 §2.3） {#the-state-matrix-rfc-8439-2-3}

ChaCha20 在一個 4×4 的 `UInt32` 矩陣上運作：

```
row 0:  c   c   c   c       常數 "expand 32-byte k"（小端序）
row 1:  k0  k1  k2  k3      金鑰字組 0..4
row 2:  k4  k5  k6  k7      金鑰字組 4..8
row 3:  n0  n1  n2  n3      n0 = 計數器, n1..n3 = nonce
```

#### 四分之一回合（Quarter-round） {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

一個雙回合（double-round）會將四分之一回合套用於：

- 四組行四元組：(0,4,8,12)、(1,5,9,13)、(2,6,10,14)、(3,7,11,15)。
- 四組對角線四元組：(0,5,10,15)、(1,6,11,12)、(2,7,8,13)、(3,4,9,14)。

總共 20 回合（= 10 行 + 10 對角線）。在所有回合結束後，將初始狀態加回（32 位元環繞加法）並以小端序序列化 → 64 位元組。

#### 計數器與 nonce 的演進 {#counter-and-nonce-evolution}

每個區塊中，`counter` 會遞增 1（環繞；像 TLS 與 QUIC 這類呼叫端會強制執行每個 nonce 最多 2^32 × 64 位元組的明文上限，以確保在相同金鑰／nonce 配對下計數器永不回繞）。nonce 在整則訊息中保持不變。

### ChaCha20 側通道特性 {#chacha20-side-channel-profile}

ChaCha20 在軟體中原生具備固定時間特性 — 沒有查表操作，沒有對秘密資料進行分支。`core/security/cipher/chacha20.vr` 純粹以 32 位元環繞加法、XOR 與位元旋轉實作各回合，在無需特殊硬體的情況下於純 Verum 中保持固定時間執行。

### 測試向量 — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## 檔案配置 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/security/cipher/aes.vr` | AES-128 + AES-256 區塊加密與解密核心 |
| `core/security/cipher/chacha20.vr` | ChaCha20 區塊 + XOR 串流 |

## 相關模組 {#related-modules}

- [`core.security.aead.aes_gcm`](/zh-tw/docs/stdlib/security/aead#aes-gcm) — GCM 模式下的 AES，附帶驗證功能。
- [`core.security.aead.chacha20_poly1305`](/zh-tw/docs/stdlib/security/aead#chacha20-poly1305) — 與 Poly1305 配對的 ChaCha20。
- [`core.mac.poly1305`](/zh-tw/docs/stdlib/mac#poly1305) — 在 AEAD 中與 ChaCha20 配對的一次性驗證器。

## 參考資料 {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — ChaCha20 規格
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — AES 設計專書。
