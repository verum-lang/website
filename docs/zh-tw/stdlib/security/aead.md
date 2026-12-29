---
sidebar_position: 6
title: "aead — AEAD 加密演算法（AES-GCM、ChaCha20-Poly1305）"
description: "認證加密與關聯資料（AEAD）。AES-128/256-GCM 與 ChaCha20-Poly1305。TLS 1.3 與 QUIC 所採用的 AEAD 層。"
status: partial
status_detail: "Ring 1.5（位元組原語）。純 Verum 的 AES-GCM 與 ChaCha20-Poly1305 實作。core-tests/security/aead/{aes_gcm, chacha20_poly1305} 已在直譯器下通過；原生 AOT 則共有緊密打包位元組陣列欄位的降階限制。"
locale: "zh-tw"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b62839559b5ade59"
slug: "/zh-tw/docs/stdlib/security/aead"
---

# `core.security.aead` — 認證加密 {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — 純 Verum 認證加密與關聯資料**

## 快速入門 {#quick-start}

使用 `chacha20_poly1305_seal` / `chacha20_poly1305_open` 封裝與開啟訊息，並驗證竄改關聯資料（AAD）會導致驗證失敗：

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

    // 竄改 AAD 會乾淨地導致驗證失敗
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## 什麼是 AEAD？為何它至關重要？ {#what-is-aead-and-why-does-it-matter}

**AEAD** 代表**認證加密與關聯資料**（**A**uthenticated **E**ncryption with **A**ssociated **D**ata）。對於可能在傳輸過程中遭竄改的資料而言，這是現代標準中*不可或缺*的加密方式。

AEAD 方案在單一次呼叫中同時完成三件事：

1. **加密**明文 → 密文（使用共用金鑰 + 唯一 nonce）。
2. **驗證密文** — 產生短標籤（16 位元組），由接收端進行檢查。
3. **驗證關聯資料（AAD）** — *不經*加密但*受*標籤保護的額外位元組（封包標頭、路由中繼資料等）。

若密文或 AAD 在傳輸過程中遭修改，解密會乾淨俐落地失敗並回傳 `TagMismatch` 錯誤 — 明文絕不會暴露。這能防堵整類型的攻擊：

- 密文中的**位元翻轉**（經典 CTR 模式攻擊）。
- **填補預言機（Padding-oracle）** 攻擊（經典 CBC 模式攻擊）。
- 一般性的**選擇密文**攻擊。

TLS 1.3（RFC 8446）強制要求 AEAD，QUIC（RFC 9001）亦同。TLS 1.2 舊式的「encrypt-then-MAC」CBC 密碼套件已被棄用，因為它們只是外掛式的 AEAD，許多實作都在 MAC 驗證細節上出錯。

若您要加密將會儲存或傳輸的資料：請使用 AEAD。不要用原始 AES 搭配原始 HMAC，也不要用 CBC 搭配 HMAC-then-encrypt。每次都應使用 AEAD。

## 兩種 AEAD，同一套 API 形狀 {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                     AEAD API (兩者形狀相同)                      │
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
   │  純 Verum          │              │  純 Verum (ARX)          │
   │  TLS/QUIC 預設首選 │              │  常數時間軟體實作        │
   └────────────────────┘              └──────────────────────────┘
```

兩種 AEAD 皆暴露相同的 `encrypt(iv, aad, plaintext, &mut ct, &mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)` 契約，分別對 AES-GCM 回傳 `Result<(), GcmError>`、對 ChaCha20-Poly1305 回傳 `Result<(), AeadError>`。

## 我該使用哪一種 AEAD？ {#which-aead-should-i-use}

| 使用情境 | 建議方案 |
|---|---|
| 具備 AES-NI 的伺服器，大量加密 | AES-128-GCM 或 AES-256-GCM |
| 行動裝置客戶端，重視電量消耗 | ChaCha20-Poly1305 |
| 無 AES 硬體加速的嵌入式裝置 | ChaCha20-Poly1305 |
| 需要長期（50 年以上）安全性 | AES-256-GCM |
| 靜態資料儲存加密 | 皆可 — AES-256-GCM 較常見 |
| 與 TLS 1.3 互通 | 於交握階段協商決定 |
| 與 QUIC 互通 | 繼承 TLS 1.3 協商結果 |

若有疑問，**請遵循協定規範的建議**。對於沒有協定限制的新設計，**具備 AES-NI 的主機選用 AES-128-GCM，不具備的主機選用 ChaCha20-Poly1305** — 這也正是 TLS 1.3 在實務上的協商方式。

## 三條鐵律 — 請仔細閱讀兩遍 {#the-three-hard-rules-read-twice}

1. **絕不對同一把金鑰重複使用同一個 nonce。** 一次都不行。重複使用 nonce 會對 AES-GCM 與 ChaCha20-Poly1305 造成*災難性*破壞 — 攻擊者可藉此還原驗證金鑰並偽造任意訊息。標準程式庫目前提供 AES-GCM 與 ChaCha20-Poly1305；尚未提供如 AES-GCM-SIV 或延伸 nonce 的 XChaCha20-Poly1305 等抗 nonce 誤用方案。對於所有已內建的密碼演算法，每個（金鑰、訊息）配對都必須具備**唯一的** nonce。

2. **絕不截斷標籤。** 完整的 16 位元組標籤才是驗證保證。截斷為 8 或 12 位元組會大幅削弱抗偽造的安全性上限。

3. **絕不暴露解密失敗的部分明文。** 程式庫已強制保證此點：`decrypt` 會在揭露任何明文*之前*先驗證標籤。若您直接呼叫底層原語，也必須維持此不變量。

這些並非 Verum 特有的規定 — 而是通用的 AEAD 準則。所有安全的 AEAD 部署都必須遵守。

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### 什麼是 AES-GCM？ {#what-is-aes-gcm}

AES-GCM 將**計數器模式（Counter mode）**的 AES（提供機密性）與 **GHASH**（GF(2^128) 上的多項式雜湊 MAC）結合。定義於 [NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D)，自 TLS 1.2 起成為標準，並在 TLS 1.3 中列為強制支援。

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

// Aes256Gcm — 形狀完全相同；金鑰為 &AesKey256（32 位元組）
```

### 12 位元組 IV — TLS/QUIC 慣例 {#12-byte-iv-the-tls-quic-convention}

本 API **僅**接受 12 位元組 IV。雖然 NIST SP 800-38D 也透過內部的 `GHASH(IV || 0^s || len(IV))` 衍生允許任意長度的 IV，但：

- 12 位元組 IV 直接採用 `J_0 = IV || 0x00000001` 建構（更快、更簡潔）。
- 所有現代協定（TLS 1.3、QUIC、GCM-SIV 素材、IPsec ESP）皆已標準化為 12 位元組。
- 非標準 IV 長度容易造成誤用陷阱：回退的 GHASH 衍生會額外耗費一個 AES-ECB 區塊運算，並混淆 nonce 唯一性模型。

藉由僅暴露 12 位元組路徑，我們能大幅降低意外寫出 nonce 重複的風險。

### 快速範例 {#quick-example}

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

    // 封裝加密
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … 透過網路傳送 ct + tag（以及 aad）…

    // 開啟解密
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 位元組，取自您的金鑰儲存庫
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// encrypt/decrypt API 與 Aes128Gcm 完全相同
```

### 演算法細節 — 進階參考 {#algorithm-for-professionals}

#### 初始化 {#setup}

```
H    = E_K(0^128)                    # "hash sub-key" — GHASH 金鑰
J_0  = IV || 0x00 0x00 0x00 0x01     # 初始計數器（96 位元 IV 情況）
```

#### 加密 {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # 從 J_0+1 開始的計數器模式
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # 驗證標籤
```

- `GCTR_K(counter, plain)` 將明文與 `E_K(counter)`、`E_K(counter+1)`、`E_K(counter+2)` … 執行互斥或（XOR）。
- `GHASH_H(X)` 是以 H 為金鑰的 GF(2^128) 多項式雜湊；約化多項式為 `x^128 + x^7 + x^2 + x + 1`。

#### 解密 {#decrypt}

*先*驗證標籤：

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

標籤比較使用 [`constant_time_eq`](/zh-tw/docs/stdlib/subtle) — 這對於防止時序攻擊（timing attacks）至關重要，否則攻擊者可逐位元組猜測並偽造標籤。

### GHASH 內部原理與實作 {#ghash-internals-and-implementation}

GHASH 是 GF(2^128) 上的 Wegman-Carter 通用雜湊。針對每個 16 位元組區塊，先將其 XOR 至累加器中，再將累加器於 GF(2^128) 中乘以 `H`。約化多項式在 16 位元組區塊的高位元組以位元反轉表示為 `0xE1` — 請參閱 `core/security/aead/aes_gcm.vr`（`gf_mul`）。

`core.security.aead.aes_gcm` 為**純 Verum** 實作，不含任何 C FFI 墊片，亦無獨立的硬體加速功能旗標。由於底層的純 Verum AES 區塊密碼使用了 S-box 查表，當共用硬體環境需要純軟體的常數時間執行時，請優先選用 `ChaCha20Poly1305`。

針對單次呼叫的傳輸分幀（`ciphertext || tag`），此模組亦提供 `aes128_gcm_seal`、`aes128_gcm_open`、`aes256_gcm_seal` 與 `aes256_gcm_open`。

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### 這是什麼？ {#what-is-it}

結合 ChaCha20 與 Poly1305 的 RFC 8439 AEAD 建構。此設計的精妙之處在於：

- **Poly1305 是一種一次性 MAC** — 但此建構會針對每則訊息從 `ChaCha20(key, counter=0, nonce)` 衍生出全新的 Poly1305 金鑰。
- 每一組唯一的（金鑰、nonce）配對都會取得自己獨立的 Poly1305 金鑰。一次性金鑰紀律是自動達成的 — 您無需費心管理。
- 資料則使用 `ChaCha20(key, counter=1..N, nonce)` 進行加密。
- 底層原語完全只依賴 ADD、XOR 與整數乘法。**在純軟體環境中天生具備常數時間（constant-time）特性。**

這正是它成為行動裝置與嵌入式系統首選 AEAD 的原因。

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

Nonce 型別別名：來自 `cipher/chacha20.vr` 的 `ChaChaNonce` 同樣是 `[Byte; 12]`，因此可與 AEAD 參數中的 `[Byte; 12]` 型別互換使用。

### 快速範例 {#quick-example-1}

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

### 演算法 — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# 從第一個 ChaCha20 區塊衍生一次性 Poly1305 金鑰。
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# 從 counter=1 開始加密明文。
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# 建構 MAC 輸入。
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# 計算標籤。
tag = Poly1305(poly_key, mac_data)
```

驗證流程：從收到的密文與 AAD 重新計算 `tag`，使用 `constant_time_eq` 與線上的標籤進行比較，僅在相符後才使用 ChaCha20_XOR 進行解密。

### 實作備註 {#implementation-notes}

`core.security.aead.chacha20_poly1305` 完全以純 Verum 執行於 `core.security.cipher.chacha20` 與 `core.mac.poly1305` 之上，不使用查表，亦無獨立的硬體加速功能旗標。針對單次呼叫的 `ciphertext || tag` 分幀，請使用 `chacha20_poly1305_seal` 與 `chacha20_poly1305_open`。

### 測試向量 — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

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

## 安全性考量 — 兩種 AEAD 共通事項 {#security-considerations-shared-by-both-aeads}

### Nonce 唯一性 — 第一準則 {#nonce-uniqueness-the-1-rule}

若同一組（金鑰、nonce）配對用於加密兩則不同訊息，AES-GCM 與 ChaCha20-Poly1305 都會發生**災難性崩潰**：

- 攻擊者將兩份密文執行 XOR，即可取得兩份明文的 XOR — 這是經典的串流密碼破解法。
- 更糟的是，攻擊者能藉此還原驗證金鑰，並為該組（金鑰、nonce）偽造任意訊息。

確保唯一性的策略：

1. **基於計數器的 nonce** — 為每把金鑰維護一個 64 位元計數器，序列化至 12 位元組 nonce 的低 8 位元組。這是最常見的 TLS / QUIC 建構方式。
2. **隨機 96 位元 nonce** — 在生日碰撞界限之前約可產生 2^48 個 nonce。對於每把金鑰僅加密數十億則訊息的場景已足夠。
3. **與序號執行 XOR** — TLS 1.3 實際上是將記錄序號與每把金鑰固定的靜態 IV 執行 XOR。這種方式具備決定性，且只要序號不發生溢位回繞就能確保唯一性。

Verum 的 API **不會**強制檢查 nonce 唯一性 — 這屬於呼叫端的責任。若您不確定該怎麼做，請查閱目標協定的標準規範。

### 訊息長度限制 {#message-length-limits}

- **AES-GCM**：每則訊息最大 `2^36 - 32 = ~64 GiB`。此限制來自 32 位元計數器與 128 位元區塊大小。請在接近此上限前輪替金鑰。
- **ChaCha20-Poly1305**：每則訊息最大 `2^38 - 64 = 274_877_906_880` 位元組（約 256 GiB）（`(2^32 - 1) × 64`，因為計數器 `0` 用於衍生一次性 Poly1305 金鑰）。

實務上，TLS 1.3 會在*遠低於*這些上限時便輪替金鑰（每 2^24 ≈ 1,600 萬筆記錄）。

### 標籤偽造 {#tag-forgery}

兩種 AEAD 皆採用 128 位元標籤。偽造平均需要 2^128 次猜測 — 在計算上不可行。請勿截斷標籤。

### 關聯資料（AAD）語意 {#authenticated-associated-data-aad-semantics}

- AAD 受驗證但**不加密**，它會以明文形式傳輸。
- 典型用途：協定標頭（TLS 記錄型別、QUIC 封包編號、路由中繼資料）。
- AAD 與明文以密碼學方式繫結。在沒有金鑰的情況下修改任一方 → 回傳 `TagMismatch`。

請勿將機密資訊放入 AAD。它是明文。

### 何時 ChaCha20-Poly1305 略為更安全 {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 相較於 AES-GCM 有一項架構優勢：它**不**需要常數時間的 AES 實作（這在純軟體中很難做到）。在缺乏 AES-NI 的平台上，參考實作的 AES 會成為容易遭受快取時序攻擊的路徑；而 ChaCha20 則天生具備時序安全性。

基於此原因，AWS 建議行動裝置上的客戶端加密採用 ChaCha20-Poly1305，Google 也在 Android 上的 QUIC 實作中優先採用它。

---

## 檔案配置 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## 相關模組 {#related-modules}

- [`core.security.cipher.aes`](/zh-tw/docs/stdlib/security/cipher#aes) — 底層區塊密碼。
- [`core.security.cipher.chacha20`](/zh-tw/docs/stdlib/security/cipher#chacha20) — 底層串流密碼。
- [`core.mac.poly1305`](/zh-tw/docs/stdlib/mac#poly1305) — ChaCha20-Poly1305 內部使用的一次性 MAC。
- [`core.subtle.constant_time`](/zh-tw/docs/stdlib/subtle) — 常數時間標籤驗證。
- [`core.security.kdf.hkdf`](/zh-tw/docs/stdlib/security/kdf) — 通常用於從共用機密衍生 AEAD 金鑰。

## 參考文獻 {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — AEAD 介面
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — ChaCha20-Poly1305 TLS 密碼套件
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — TLS 1.3 AEAD 用法
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC 封包保護
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
