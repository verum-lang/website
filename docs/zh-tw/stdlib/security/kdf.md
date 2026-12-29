---
sidebar_position: 4
title: "kdf — HKDF、PBKDF2 與 Argon2id"
description: "金鑰衍生函式 — HKDF（RFC 5869）、PBKDF2-HMAC（RFC 8018），以及記憶體密集型的 Argon2id（RFC 9106）。"
status: partial
status_detail: "HKDF 與 PBKDF2 位於 Ring 1.5（位元組原語層）並已在直譯器下通過（core-tests/security/kdf/{hkdf, pbkdf2}）；Argon2id 位於 Ring 5（領域層），core-tests/security/kdf/argon2 在一致性清單中仍為 unverified。"
locale: "zh-tw"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/zh-tw/docs/stdlib/security/kdf"
---

# `core.security.kdf` — 金鑰衍生函式 {#core-security-kdf-key-derivation-functions}

**Ring 1.5（`hkdf`、`pbkdf2`）／Ring 5（`argon2`）— 純 Verum 金鑰衍生與密碼展延函式**

| 子模組 | 標準 | Ring | 輸入熵 | 典型用途 |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | 高熵 IKM（ECDH、CSPRNG、HSM） | TLS 1.3 / QUIC 金鑰排程、具領域區隔的子金鑰 |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | 低熵密碼 | FIPS 140 密碼展延、SCRAM-SHA-256、舊版 KDF |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | 低熵密碼 | 現代記憶體密集型密碼雜湊與金鑰衍生 |

## 快速入門 {#quick-start}

使用 `hkdf_sha256` 從共用的輸入金鑰材料衍生出具備領域區隔的獨立 32 位元組金鑰：

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // 獨立的領域區隔上下文會產生不同的金鑰
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## 什麼是 KDF？我們為何需要它？ {#what-is-a-kdf-and-why-do-we-need-one}

**金鑰衍生函式（Key Derivation Function, KDF）** 將一個秘密轉換為多個秘密。當您擁有一個「根」秘密 — 可能是 Diffie-Hellman 交換的輸出、主密碼，或從 HSM 載入的秘密 — 而您需要從中衍生出：

- 一把 AEAD 加密金鑰，
- 一把獨立的 MAC 金鑰，
- 一個 IV / nonce，
- 應用程式專屬的子金鑰（每個會談一把、每個租戶一把，……），

並且要求它們在密碼學上彼此獨立。您無法直接切分根秘密：如果它是 128 位元，但您需要三把 256 位元金鑰怎麼辦？如果您需要子金鑰之間具備密碼學獨立性，使得其中一把洩露不會危及其他金鑰，又該怎麼辦？

KDF 正是為了解決這個問題。提供給它：

1. 一些**輸入金鑰材料（input keying material, IKM）** — 您的根秘密，
2. 一個選擇性的 **salt（鹽值）** — 用於多樣化的非機密字串，
3. 針對每個輸出的 **info** 字串 — 一個領域區隔（domain-separation）標籤，
4. **所需的輸出長度**。

它會回傳密碼學上強健且看似彼此獨立的輸出位元組。不同的 `info` 值會從相同的 IKM 產生獨立的金鑰；根據現今密碼學，沒有任何方法可以從輸出反推出 IKM，或從一個輸出交叉預測另一個輸出。

## HKDF — 標準解答 {#hkdf-the-standard-answer}

業界存在數種 KDF（PBKDF2、Argon2、scrypt、KDF1、KDF2、X9.63）。對於大多數現代協定而言，正確的解答是定義於 [RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) 的 **HKDF**：

- 已標準化。
- 建構於 HMAC 之上，因此其安全性可化約為底層雜湊的安全性。
- 支援任意輸出長度。
- 被 TLS 1.3 金鑰排程、QUIC 金鑰衍生、Signal 協定、現代 OAuth 權杖衍生、WireGuard、Noise 框架等採用。

**PBKDF2 / Argon2 / scrypt 則是完全不同的類別** — 它們是刻意設計得緩慢的*基於密碼的* KDF。請將它們用於使用者密碼，而非會談金鑰衍生。HKDF 適用於您已經擁有高熵（high-entropy）IKM（如 DH 共享秘密、隨機位元組）的情況。

## 兩階段：先提取（Extract），後展開（Expand） {#two-stage-extract-then-expand}

HKDF 分為兩個階段運作：

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract（提取）** 將可能較弱的輸入（IKM + salt）壓縮成固定大小、均勻分布的*偽隨機金鑰*（pseudorandom key, PRK）。

**Expand（展開）** 接受 PRK 與上下文（`info`），透過一連串 HMAC 鏈產生所請求數量的輸出位元組。

您可以在單次呼叫中結合兩者（`hkdf_sha256(salt, ikm, info, len, out)`），或在想針對多個不同的 `info` 上下文重用 PRK 時分開呼叫。

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // SHA-256 變體
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // SHA-384 變體
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // SHA-512 變體
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — 回傳固定大小的 PRK {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- 根據 RFC 5869 §2.2，`salt = &[]` 會被視為與雜湊輸出長度相同、全為零的字串（32/48/64 個 `0x00` 位元組）。這樣做雖然安全，但未加鹽的 HKDF 稍微弱於加鹽的版本；若您手邊有 salt，請務必傳入。

### Expand — 任意輸出長度，最高可達 255 × HashLen {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // 必須 ≥ 32 位元組 (HashLen)
    info: &[Byte],    // 領域區隔上下文（可為空）
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### 組合函式 — 單次呼叫完成 Extract + Expand {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — 介面形狀完全相同，僅雜湊不同
```

### 錯誤 {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — 您請求了超過 255 × HashLen 位元組的輸出。解決方案：使用更寬的雜湊（SHA-512：16320 B），或使用不同 `info` 值的兩個 PRK。
- `InvalidPrk` — 您提供給 `expand` 的 PRK 短於 HashLen。這只會發生在您繞過 `extract` 時。

### 常數 {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## 快速入門 — 從共享秘密衍生會談金鑰 {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // 步驟 1. Diffie-Hellman 提供給我們一把 32 位元組的共享秘密 (IKM)。
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // 步驟 2. 使用 HKDF 衍生分別用於加密、驗證與 nonce salt 的獨立金鑰，
    //         每把金鑰都以不同的 `info` 字串進行領域區隔。
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // Salt：任何非機密值皆可；會談 ID、交握紀錄、協定識別碼皆適用。
    // 此處我們使用一個常數標籤。
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

這三個 `info` 字串（`"aead key"`、`"mac key"`、`"nonce iv"`）提供了**領域區隔** — 即使這三把金鑰都衍生自同一個共享秘密，`expand` 中的 HMAC 鏈也能確保它們在密碼學上彼此獨立。

## Extract + 重用 PRK 以進行多次 Expand {#extract-reuse-prk-for-several-expands}

當您想從相同的 IKM 衍生多把金鑰而不重新執行 `extract` 時：

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // 僅提取一次。
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // 以不同的 info 展開多次。
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

這就是 TLS 1.3 如何從單一個由交握衍生出的 PRK 來建構其完整金鑰排程的模式。

## 演算法 — 給專業人士 {#algorithm-for-professionals}

### Extract（RFC 5869 §2.2） {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

若 `salt` 為空，則使用 `HashLen` 個零位元組作為 salt。輸出長度為 `HashLen` 位元組。

### Expand（RFC 5869 §2.3） {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i 為單一位元組
OKM  = T(1) || T(2) || ... || T(N), 截斷至 L 位元組
```

`i` 是從 1 開始的單一位元組計數器；`N ≤ 255` 正是將輸出限制在 `255 × HashLen` 位元組的原因。

鏈結特性（`T(i)` 相依於 `T(i-1)`）賦予了 HKDF 抵抗平行攻擊削弱的能力。

### 為何不直接使用 HMAC(PRK, info)？ {#why-not-just-hmac-prk-info}

因為那樣只會產生固定 32 位元組的輸出，而非任意長度。HKDF-Expand 將 HMAC 包裝在計數器模式建構中，讓您可以請求高達 255 × HashLen 的任意長度。

### 為何使用鏈結式的 T(i) 而非 HMAC(PRK, info || i)？ {#why-chained-t-i-instead-of-hmac-prk-info-i}

鏈結設計防禦了攻擊者取得早期輸出並試圖用其預測後續輸出的一類攻擊。有了鏈結，計算 T(3) 必須先計算 T(1) 與 T(2)；不存在捷徑。

## 我應該使用哪個變體？ {#which-variant-should-i-use}

| 您正在實作的協定 | 使用 |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC（繼承自協商後的 TLS 1.3 密碼） | 視 TLS 選擇而定 |
| Noise 框架 | HKDF-SHA-256（預設）或 -SHA-512（高安全性） |
| Signal 協定 | HKDF-SHA-256 |
| 自訂協定，128 位元安全性目標 | HKDF-SHA-256 |
| 自訂協定，256 位元安全性目標或預備支援後量子 (PQ-ready) | HKDF-SHA-512 |

對於全新設計，**HKDF-SHA-256 幾乎總是正確的選擇**。HKDF-SHA-512 將輸出上限加倍，並針對未來攻擊提供更大的安全邊際，但吞吐量成本約為 2 倍。

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3 在 HKDF-Expand 之上定義了一層具有特定 `info` 編碼的介面：

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

該 `HkdfLabel` 結構即成為 `info` 參數。`"tls13 "` 前綴讓 TLS 1.3 與其他使用相同 HKDF 的協定保有領域區隔。

Verum 的標準程式庫在原語層級提供 HKDF；TLS 1.3 的 `HKDF-Expand-Label` 包裝器（`hkdf_expand_label`）位於 `core.net.tls13.keyschedule.hkdf_label`，因為其編碼專屬於 TLS。QUIC 的對等金鑰衍生（RFC 9001）則一字不差地重用了 TLS 1.3 的 `HKDF-Expand-Label`。

## 效能 {#performance}

HKDF-Expand 的成本主要由鏈中的 HMAC 呼叫次數決定：每 `HashLen` 位元組的輸出執行一次 HMAC。使用純 Verum HMAC 參考實作時：

| 輸出大小 | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## 測試向量 — RFC 5869 §A {#test-vectors-rfc-5869-a}

抽樣檢查：

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## 安全性考量 {#security-considerations}

- **重用 salt 是可以的** — 與 nonce 不同，HKDF salt 可以（且通常應該）在每次部署中保持穩定。常見模式是使用協定識別碼，例如 `"tls13 key"` 或 `"my-app-v1 session"`。

- **只要 `info` 不同，跨領域重用 PRK 是安全的。** HKDF 專為讓您「提取一次、展開多次」而設計。

- **IKM 應具備 ≥ `HashLen` × 8 位元的熵**，才能從底層雜湊獲得完整的安全性。

- **截斷輸出是安全的** — 與 MAC 標籤不同，HKDF 輸出可在不損害安全性的前提下以不超過上限的任意長度使用（輸出位元組在密碼學上彼此獨立）。

- **HKDF 不是密碼雜湊。** 若您的 IKM 是使用者密碼（低熵，10-30 位元），請改用 PBKDF2 / Argon2 / scrypt。HKDF 假設 IKM 本身已是高熵值。

## 常見錯誤 {#common-mistakes}

1. **到處都使用空的 `info`。** 從同一個 IKM 衍生的不同用途金鑰，**必須**具有不同的 `info` 值。否則您會為不同目的衍生出同一把金鑰，進而破壞領域區隔。

2. **使用 HKDF 來雜湊密碼。** HKDF 並非設計為緩慢運算。密碼雜湊需要記憶體密集型（memory-hard）、可調成本的函式（Argon2id、scrypt）。

3. **請求超過 255 × HashLen 位元組。** 這是該建構的硬性限制 — Expand 中的 1 位元組計數器所致。若您需要更多位元組，請使用 SHA-512（上限 16 KiB），或使用不同的 salt 進行兩次提取。

4. **將 PRK 作為 IKM 傳入第二次 extract。** 這不符合 HKDF 的設計方式。相反地，請提取一次，然後展開多次。

## `pbkdf2` — 基於密碼的 KDF（RFC 8018 §5.2） {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2`（Ring 1.5）為低熵密碼與 FIPS 140 / SCRAM 互通性實作了跨越所有三種 SHA-2 HMAC 寬度的迭代式金鑰展延。

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| 約束 | 值 | 違反時的錯誤 |
|---|---|---|
| `out_len` | `1..=1_048_576`（1 MiB 上限） | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS`（`10_000_000_u32`） | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` 內部使用 `PreparedHmacSha256`，因此密碼的內外層 HMAC 襯墊（pad）每次衍生只會吸收一次，而非每次迭代都重複吸收。

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B 建議對 HMAC-SHA-256 使用 >= 600,000 次迭代
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

若需要具有強制最低迭代次數下限（`MIN_PBKDF2_ITERATIONS = 100_000`）與固定時間驗證的 PHC 格式密碼儲存，請參閱 [`core.security.password_hash`](/zh-tw/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format)。

---

## `argon2` — Argon2id 記憶體密集型 KDF（RFC 9106） {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2`（Ring 5）實作純 Verum 的 RFC 9106 Argon2id（版本 `0x13`），底層採用 RFC 7693 BLAKE2b、可變長度 `H'`、BlaMka `G`/`P` 壓縮函式，以及混合式資料無關／資料相依區塊索引。它同時提供：

- **`Argon2idHasher`** — 符合 OWASP 下限的密碼雜湊器，實作 `PasswordHasher`（亦由 `core.security.password_hash` 重新匯出），可產生與驗證標準 PHC 字串（`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`）。
- **`derive_raw`** — 直接的 RFC 9106 金鑰衍生，支援選用的 `secret`（pepper）與 `associated_data` 輸入。

### 常數與具名設定檔 {#constants-and-named-profiles}

| 常數／設定檔 | 值 | 備註 |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | 凍結的 RFC 9106 版本 |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | 預設密碼雜湊鹽值為 16 位元組（`derive_raw` 接受 `8..=256`） |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | 預設雜湊器標籤為 32 位元組（`derive_raw` 接受 `4..=64`） |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | 由 `validate_params` 與 `Argon2idHasher` 強制執行 |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | 由 `validate_params` 與 `Argon2idHasher` 強制執行 |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | 與 `memory_kib >= 8 * parallelism` 一同強制執行 |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | OWASP 敏感等級預設值（`Argon2idHasher.owasp_sensitive()`） |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | 互動式登入設定檔 |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | 高安全性離線金鑰保護 |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | 由操作者提供 | 直接建構或透過 `Argon2idProfile.custom(m, t, p)` 建構 |

### API 介面 {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### 快速範例 — PHC 密碼雜湊與原始金鑰衍生 {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive 預設值：19 MiB、2 次迭代、1 條通道、16 位元組 CSPRNG 鹽值、32 位元組標籤
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` 會強制執行 RFC 9106 §3 規範邊界（`m >= 8 * p`、`t >= 1`、`1 <= p <= 64`、`8 <= salt.len() <= 256`、`4 <= tag_len <= 64`），因此 RFC 9106 測試向量與自訂 KDF 呼叫端皆能直接運作；若用於使用者密碼儲存，請務必優先選用 `Argon2idHasher`，它在 `hash` 與 `verify` 上皆會強制實施更高的 OWASP 記憶體與迭代下限。

## 檔案配置 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512}（RFC 5869，Ring 1.5） |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512}（RFC 8018，Ring 1.5） |
| `core/security/kdf/argon2.vr` | 純 Verum Argon2id + BLAKE2b（RFC 9106，Ring 5） |

## 相關模組 {#related-modules}

- [`core.mac.hmac`](/zh-tw/docs/stdlib/mac) — HKDF 與 PBKDF2 底層的偽隨機函式（PRF）。
- [`core.hash.crypto`](/zh-tw/docs/stdlib/hash) — 底層的 SHA-2 雜湊函式。
- [`core.security.password_hash`](/zh-tw/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — `PasswordHasher` 協定與 PHC 模組化格式包裝器。
- [`core.net.tls`](/zh-tw/docs/stdlib/net/tls/) — 在 TLS 1.3 金鑰排程中使用 HKDF。

## 參考資料 {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — 金鑰材料衍生規範
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — 密碼驗證器迭代次數指引
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — HKDF 安全性證明。
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`。
