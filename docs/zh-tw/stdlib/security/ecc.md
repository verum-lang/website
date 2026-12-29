---
sidebar_position: 7
title: "ecc — 橢圓曲線密碼學"
description: "Ed25519 簽章、X25519 ECDH、NIST P-256 ECDSA/ECDH、ECVRF (RFC 9381)，以及支援配對的 BLS12-381 門檻簽章。"
status: partial
status_detail: "Ring 1.5（位元組原語）。純 Verum 的 Ed25519、NIST P-256、X25519、ECVRF 與 BLS12-381 實作。core-tests/security/ecc/{ed25519, p256, x25519, vrf, bls12_381} 底下的全部五個測試套件皆已在直譯器下通過，且 BLS12-381 可在 Tier 1 AOT 原生執行。"
locale: "zh-tw"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "6bff1422971acf3a"
slug: "/zh-tw/docs/stdlib/security/ecc"
---

# `core.security.ecc` — 橢圓曲線密碼學 {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5 (`byte-primitive`) — 純 Verum 橢圓曲線簽章、金鑰交換、VRF 與配對**

:::info{title="純 Verum 曲線實作"}

`core.security.ecc` 提供了 **Ed25519** (RFC 8032)、**NIST P-256** (FIPS 186-5)、**ECVRF** (RFC 9381) 與 **BLS12-381** (IETF draft-05 簽章、配對與門檻聚合) 的純 Verum 實作，外加由已登錄的 `verum.x25519.scalar_mult` VBC 內建原語支援的 **X25519** (RFC 7748)，不含任何 C/C++ 墊片（shim）與未登錄的內建原語（intrinsic）。純 Verum 的 BLS12-381 點解壓縮、最佳 Ate 配對（optimal Ate pairing）、多重配對（multi-pairing）與雙線性（bilinearity）可直接在 Tier 1 AOT 原生執行，除了已記錄的 OS ABI 外不依賴任何 libc。

:::

此模組宣告了五個曲線介面。

| 原語 | 曲線 | 使用情境 |
|---|---|---|
| **`ed25519`** | Edwards25519 | 預設的現代簽章方案 — SSH、Signal、WireGuard、現代 TLS 1.3 憑證、EdDSA JWT。體積小（32 B 公鑰 / 64 B 簽章）、速度快、具決定性。 |
| **`x25519`** | Curve25519 (Montgomery) | 預設的 ECDH 原語 — TLS 1.3 / QUIC 金鑰交換、X3DH 風格的三重 DH 流程。與 `pq.ml_kem` 搭配構成後量子混合套件 `X25519MLKEM768`。 |
| **`p256`** | NIST P-256 (secp256r1) | 需要 FIPS 驗證的部署環境、JWS ES256、TLS ECDSA 套件。 |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | 可驗證隨機函式（Verifiable Random Function） — 領導者選舉、抽籤（sortition）、樂透、NSEC5。重用 Ed25519 金鑰對。 |
| **`bls12_381`** | BLS12-381（配對友善曲線） | 門檻簽章 + 多重簽章 + 聚合簽章、零知識配對後端（Halo2 / KZG10）。獲 Eth2 PoS、Drand、Filecoin、Zcash Sapling、Algorand 精簡憑證、Chia 採用。 |

## 快速入門 {#quick-start}

從 32 位元組種子衍生 Ed25519 公鑰、依 RFC 8032 具決定性地簽署訊息，並驗證遭到竄改的訊息無法通過身分驗證：

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` 在 GF(2^255 − 19) 上以純 Verum 實作了具決定性的 Ed25519 簽署與嚴格的 RFC 8032 §5.1.7 驗證。它是 SSH、JWT（`EdDSA`）、COSE、X.509 憑證與版本發布簽章的預設現代簽章選擇。

### API 介面 {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| 項目 | 簽章 | 備註 |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | 從 `core.random.secure` 抽取 32 個位元組 |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | 具決定性的公鑰衍生（`SHA-512(seed)`、夾擠、`s * B`） |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | 驗證切片輸入是否恰為 32 位元組的種子長度 |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | 具決定性的 RFC 8032 §5.1.6 簽署（簽署時無需 RNG） |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | 基於切片的簽署，回傳固定陣列或 `List<Byte>` |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | 嚴格的 RFC 8032 驗證 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | 基於切片的嚴格驗證 |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | 產生 64 位元組的 `seed \|\| public_key` 互通配置 |

### 嚴格驗證語意 {#strict-validation-semantics}

`verify` 與 `verify_slices` 在檢查簽章方程式前會先拒絕非標準編碼與小階數點：

- 純量 `S >= L` 會回傳 `Ed25519Error.Malformed`。
- 非標準的壓縮公鑰或 `R` 編碼，或任何小階數公鑰 / `R`，會回傳 `Ed25519Error.Malformed`。
- 簽章不符會回傳值盲化的 `Ed25519Error.VerificationFailed`（不洩露任何內部細節）。

### 快速範例 — Ed25519 簽署與驗證 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` 以純 Verum 實作了 NIST P-256（`secp256r1`），採用 8×32 位元 CIOS Montgomery 算術、Renes–Costello–Batina 完備射影加法、RFC 6979 決定性 ECDSA 簽署、非決定性 ECDSA 簽署、ECDH 金鑰協議，以及用於 X.509 / TLS / Sigstore 互通的 ASN.1 DER `ECDSA-Sig-Value` 轉換。

### API 介面 {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B 壓縮或 65 B 未壓縮 SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // 固定寬度 r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| 類別 | `P256` / `P256PublicKey` 上的方法 | 備註 |
|---|---|---|
| 金鑰產生與匯入 | `P256.generate_private_key()`、`P256.private_key_from_bytes(&[Byte; 32])`、`P256.public_key(&[Byte; 32])`、`P256.public_key_from_sk_slice(&[Byte])`、`P256.public_key_from_bytes(&[Byte])`、`P256PublicKey.into_bytes(self)` | 驗證私鑰純量落於 `[1, n - 1]` 並拒絕不在曲線上或為無窮遠點的 SEC 1 點；`public_key` 輸出 65 位元組未壓縮 SEC 1（`0x04 \|\| x \|\| y`） |
| ECDH 金鑰協議 | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`、`P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | 回傳 32 位元組大端序共享 `x` 座標；用於對稱加密前請先通過 HKDF |
| 決定性 ECDSA (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`、`P256.sign_slices(&[Byte], &[Byte])`、`P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`、`P256.sign_prehashed_slices(&[Byte], &[Byte])` | 透過 HMAC-SHA-256 DRBG 具決定性地衍生 nonce `k`（消除因 nonce 重複導致私鑰還原的風險） |
| 隨機化 ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`、`P256.sign_random_slices(&[Byte], &[Byte])` | 每次簽署抽取新的 CSPRNG nonce `k` |
| ECDSA 驗證 | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`、`P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`、`P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`、`P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | 嚴格的 FIPS 186-5 §6.4.2 範圍檢查（`r, s` 介於 `[1, n - 1]`）與值盲化 `VerificationFailed` |
| ASN.1 DER 互通 | `P256.signature_to_der(&[Byte; 64])`、`P256.signature_to_der_slice(&[Byte])`、`P256.signature_from_der(&[Byte])`、`P256.signature_from_der_bytes(&[Byte])` | 在固定寬度 `r \|\| s` 與嚴格 DER `SEQUENCE { INTEGER r, INTEGER s }`（RFC 3279 §2.2.3）之間轉換 |

### 快速範例 — P-256 ECDSA、DER 編碼與 ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // 用於 X.509 / TLS 的決定性 RFC 6979 ECDSA + DER 往返測試
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // ECDH 金鑰協議
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### 什麼是 ECDH？我們為何需要它？ {#what-is-ecdh-and-why-do-we-need-it}

雙方希望在不於網路上傳送共享秘密的情況下，針對同一份共享秘密達成共識。經典解法：[Diffie–Hellman 金鑰交換](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange)。

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Both end up with S = g^(ab)
```

竊聽網路的攻擊者看得到 `A` 與 `B`，但為了推導出 `S`，必須從 `g^a` 計算出 `a`（即被認為在計算上極為困難的**離散對數問題**）。

Diffie-Hellman 建構在任何離散對數困難的群（group）上都適用。**橢圓曲線 Diffie-Hellman**（ECDH）使用橢圓曲線上的點群來取代模質數的整數 — 在相同安全強度下金鑰更短（32 位元組對比約 400 位元組）。

### 為何選擇 Curve25519？ {#why-curve25519}

Daniel J. Bernstein 於 2005 年設計了 Curve25519，其中幾項卓越的設計決策使其成為現今部署最廣泛的 ECC 曲線：

1. **方程式：** 在質數體 `2^255 - 19` 上的 `y^2 = x^3 + 486662 x^2 + x`（因此命名為 "25519"）。
2. **Montgomery 形式 + Montgomery 階梯（ladder）** — 主要演算法結構天然以固定時間、無分支的方式執行，無需特別費心防範時序側通道。
3. **所有純量皆有效** — 無需檢查隨機產生的 32 位元組純量是否落在有效範圍內，只需進行夾擠（clamp）即可使用。
4. **無小階數子群攻擊（small-subgroup attacks）** — 小子群點正是會對應到全零共享秘密的「低階點（low-order points）」，RFC 8446 / RFC 7748 建議將其拒絕（本程式庫會自動拒絕）。
5. **純軟體執行快速。** 在無硬體加速的情況下，比 P-256 或 P-384 快約 50–100 倍，非常適合行動裝置與嵌入式系統。

採用情況：TLS 1.3 預設（RFC 8446）、QUIC（RFC 9001）、SSH、Signal、WireGuard、WhatsApp、OpenSSH、Tor、Apple iMessage、Google Fi — 幾乎涵蓋所有現代安全性協定。

### 後量子脈絡 {#post-quantum-context}

傳統 ECDH 在量子電腦上會被 Shor 演算法攻破。現今 TLS 1.3 / QUIC 中的後量子混合（PQ-hybrid）解決方案為**組合式**金鑰交換 `X25519MLKEM768`（Chrome 131+、Cloudflare 約 36% 的 HTTPS 流量、Apple iMessage）：同時執行 X25519 與 ML-KEM-768，接著一起透過 KDF 衍生兩個共享秘密。只要**任一**機制保持安全，整個交換即是安全的 — 這是一道同時防禦 ML-KEM 遭到傳統演算法破解與 ECDH 遭到量子破解的雙重保險。

混合式建構同時需要 X25519 純量乘法與 ML-KEM 金鑰封裝。Verum 分別宣告這兩個介面。[ML-KEM 參考](/zh-tw/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // 型別
    X25519SecretKey,        // [Byte; 32] — 已夾擠的純量
    X25519PublicKey,        // [Byte; 32] — u 座標
    X25519SharedSecret,     // [Byte; 32] — DH 結果
    X25519Error,
    // 大小
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — RFC 7748 基底點 (u=9)
    // 操作
    X25519,                 // 命名空間型別
};

public type X25519Error is
    | AllZeroOutput         // 對端傳送了低階點（攻擊！）
    | BackendNotReady;      // 缺少內建原語後端（建置錯誤）

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

這三種 32 位元組型別皆為語意化的 `[Byte; 32]` 型別別名，可在 API 簽章中清楚區分私鑰、公鑰與共享秘密。

## 快速入門 — 完整 ECDH 交換 {#quick-start-full-ecdh-exchange}

### 設定雙方 {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice（本機端）
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob（本機端）
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- 網路交換：Alice 傳送 alice_pk 給 Bob，Bob 傳送 bob_pk 給 Alice ---

// Alice 計算共享秘密
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob 計算共享秘密
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### 使用共享秘密 — 務必透過 HKDF {#using-the-shared-secret-always-via-hkdf}

原始的共享秘密**不**適合直接作為 AEAD 金鑰使用。務必讓它經過 HKDF 以取得均勻分布的會談金鑰：

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... 以類似方式衍生 mac_key、nonce_iv ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

這正是 TLS 1.3「早期秘密（early secret）」→「交握秘密（handshake secret）」→「主秘密（master secret）」鏈的基本形式。

### 決定性測試向量 {#deterministic-test-vectors}

若需要可重現的測試，請直接提供已夾擠的純量：

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes 會自動套用夾擠
```

這是 RFC 7748 §6.1 中的 `alice` 純量；搭配同一份 RFC 中 Bob 的純量即可進行決定性的往返測試。

---

## 演算法細節 — 給專業人士 {#algorithm-details-for-professionals}

### 純量夾擠（RFC 7748 §5） {#scalar-clamping-rfc-7748-5}

X25519 要求純量必須滿足：

```
scalar[0]  &= 248     // 清除最低 3 個位元
scalar[31] &= 127     // 清除最高位元
scalar[31] |=  64     // 設定次高位元
```

效果如下：

1. 最高位元固定 → 無論秘密純量為何，Montgomery 階梯的迭代次數皆為常數。這對於固定時間執行至關重要。
2. 清除最低 3 個位元可確保純量是餘因子（cofactor，8）的倍數 → 移除來自小階數扭轉（twist）分量的任何貢獻。
3. 設定位元 254 可確保純量 ≥ 2^254 → 阻斷針對弱純量的一系列攻擊。

我們的 `secret_key_from_bytes` 與 `generate_secret_key` 會自動套用此夾擠。呼叫端永遠不會接觸到未夾擠的純量。

### Montgomery 階梯（RFC 7748 §5） {#montgomery-ladder-rfc-7748-5}

Montgomery 曲線上的純量乘法 `k * P` 使用 **Montgomery 階梯**：

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

在實務上，實作會使用**條件交換（conditional swap, `cswap`）**將兩個分支統一為單一的固定時間程式碼路徑。這正是 Curve25519 以容易安全實作而聞名的原因。

X25519 API 將 Curve25519 純量乘法委派給 `verum.x25519.scalar_mult`，該原語已登錄於 VBC 內建原語登錄表中，並同時支援公鑰衍生與 ECDH。

### 基底點 {#base-point}

RFC 7748 的基底點為 `u = 9`。計算 `public_key(sk)` 會在基底點上執行階梯運算：

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # 以 Montgomery 表示法
```

`BASE_POINT` 以 `[Byte; 32]`（9 的小端序表示法）公開匯出，供需要明確執行 `sk * G` 的使用者使用 — 例如批次驗證多個公鑰。

### 全零輸出拒絕 {#all-zero-output-rejection}

當對端傳送「低階點」（Curve25519 上 12 個小階數點之一）時，共享秘密 `sk * peer_pk` 會是**全零點**。發生這種情況的原因可能是：

- **意外** — 瑕疵實作產生了無效金鑰。
- **惡意** — 在某些 TLS 交握攻擊情境中，`全零共享秘密` 可讓攻擊者強制將會談金鑰設為已知數值。

RFC 8446 §7.4.2 與 RFC 7748 §6.1 皆強制要求拒絕全零共享秘密。Verum 的 `diffie_hellman` 會自動執行此檢查並回傳 `Result.Err(X25519Error.AllZeroOutput)`。呼叫端應將此錯誤視為致命的交握失敗。

### 大小與轉換 {#sizes-and-conversions}

這三種型別在網路傳輸上皆為 `[Byte; 32]`：

- **私鑰**：已夾擠的純量，小端序位元組。絕對不可洩露。
- **公鑰**：`sk * G` 的 u 座標（Montgomery-X）。可安全以明文傳送。
- **共享秘密**：`sk * peer_pk` 的 u 座標。使用前請先經過 HKDF。

### 貢獻性 — 為何 `AllZeroOutput` 至關重要 {#contributory-property-why-allzerooutput-matters}

RFC 7748 規定 `X25519(k, u)` **即為** `k * u` 的 u 座標，但並未規定對於「退化（degenerate）」的 u 值是否應予以拒絕。RFC 將此選擇稱為「具貢獻性（contributory）」與「非貢獻性（non-contributory）」：

- **具貢獻性**（TLS 1.3 / QUIC 的作法）：拒絕全零輸出。要求雙方皆對秘密提供非平凡的貢獻。
- **非貢獻性**（Signal 的作法）：接受全零輸出並從中衍生後續金鑰。這允許其中一方單方面決定共享秘密。

我們預設採用具貢獻性，因為這是 TLS 1.3 所需的行為。若您需要非貢獻性行為（Signal 或部分 X3DH 變體），請捕捉 `AllZeroOutput` 並繼續執行。

---

## 安全性考量 {#security-considerations}

`X25519.generate_secret_key()` 會從作業系統填滿一個固定陣列。兩個 X25519 私鑰建構函式皆會清除第一個位元組的最低三個位元、清除最後一個位元組的最高位元，並設定其次高位元。`X25519.diffie_hellman` 在純量乘法後會檢查所有 32 個位元組，若結果為全零則回傳 `X25519Error.AllZeroOutput`。

### 您必須處理的事項 {#what-you-must-handle}

- **私鑰儲存。** 已夾擠的 32 位元組純量與長期金鑰一樣敏感。請儲存在安全的金鑰庫中；在釋放時將記憶體清零（關於 `core.subtle.zeroize.secure_zero` 請參閱 [`core.subtle`](/zh-tw/docs/stdlib/subtle)）。
- **下游 KDF。** 絕不要將原始的 `X25519SharedSecret` 直接作為 AEAD 金鑰使用。請透過具備協定專屬 salt 與 info 上下文的 HKDF 來衍生（參閱 [`kdf`](/zh-tw/docs/stdlib/security/kdf)）。
- **重放防護。** 單靠 ECDH 無法防止重放攻擊。請搭配 nonce 或序號使用。
- **身分驗證。** 短暫-短暫（ephemeral-ephemeral）ECDH 提供完美前向保密（perfect forward secrecy），但**不**提供身分驗證。若您需要確認通訊對象的真實身分，請結合簽章（Ed25519 或 ML-DSA）。

### 低階點攻擊詳解 {#low-order-point-attack-in-detail}

如果對端傳送以下任一值：

- 單位元素點（`u = 0`），
- 2-、4- 或 8-扭轉點（torsion point）的 `y` 座標，或
- [Curve25519](https://cr.yp.to/ecdh.html) 中列出的 9 個特定「小階數」u 座標之一，

那麼無論您的私鑰為何，`sk * peer_pk` 永遠等於單位元素。這意味著所有參與者的共享秘密都相同 — 攻擊者完全知道它的值。

我們的 `diffie_hellman` 會計算結果、比對全零模式，並回傳 `AllZeroOutput` 以安全地中止交握。

### 未經驗證的 DH — 缺少的另一半 {#unauthenticated-dh-the-missing-half}

X25519 提供**機密性**（攻擊者無法得知共享秘密），但**不**提供**身分驗證**（攻擊者可以透過中間人攻擊冒充對端）。實際協定會將 ECDH 與以下機制配對：

- **經憑證簽署的短暫金鑰**（帶有 `CertificateVerify` 的 TLS 1.3）。
- **預先共享的身分金鑰**（Signal、Noise）。
- **TOFU / 指紋驗證**（SSH known-hosts）。

單獨的 `X25519` 原語只是更大型驗證堆疊中的一層。除非雙方已建立經過驗證的通道，否則請勿單獨使用它。

---

## 測試向量 — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

這些數值來自 RFC 7748，並給出純量乘法的預期結果。可用的夾擠操作可另外單獨測試。

---

## 檔案配置 {#file-layout}

| 檔案 | 角色 |
|---|---|
| `core/security/ecc/ed25519.vr`   | 純 Verum Ed25519 簽章 (RFC 8032) |
| `core/security/ecc/p256.vr`      | 純 Verum NIST P-256 ECDH & ECDSA (FIPS 186-5) |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 Montgomery 階梯 ECDH (RFC 7748) |
| `core/security/ecc/vrf.vr`       | 依據 RFC 9381 的純 Verum ECVRF-EDWARDS25519-SHA512-TAI |
| `core/security/ecc/bls12_381.vr` | 純 Verum BLS12-381 群運算、最佳 Ate 配對、IETF 簽章與門檻機制 |

## 相關模組 {#related-modules}

- [`core.security.pq.ml_kem`](/zh-tw/docs/stdlib/security/pq) — 與 X25519 配對以構成後量子混合 `X25519MLKEM768`。
- [`core.security.kdf.hkdf`](/zh-tw/docs/stdlib/security/kdf) — 務必將共享秘密透過 HKDF 進行後處理。
- [`core.subtle`](/zh-tw/docs/stdlib/subtle) — 用於清除純量記憶體的 `core.subtle.zeroize.secure_zero`；若需比較公鑰請使用 `core.subtle.constant_time.constant_time_eq`。
- [`core.net.tls`](/zh-tw/docs/stdlib/net/tls/) — 在 TLS 1.3 交握的 key_share 中使用 X25519。

## 參考資料 {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — TLS 1.3 key_share
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — 關於合成已驗證有限體算術的研究
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — 基於離散對數之密碼學建議規範

---

## ECVRF — 可驗證隨機函式（RFC 9381） {#ecvrf-verifiable-random-function-rfc-9381}

VRF 是一種「可驗證」的偽隨機函式：私鑰持有者對任意輸入產生唯一輸出及一份正確性*證明*；任何擁有公鑰的人皆可檢查該證明。即使相對於公鑰，其輸出仍是不可偽造且偽隨機的。

### VRF 的應用場景 {#where-vrfs-are-used}

* **公平的領導者選舉** — 針對回合種子透過 VRF 選出區塊提議者。領導權可驗證但在事前無法預測。
* **權益加權委員會中的抽籤（Sortition）**（Algorand、drand）。
* **DNS 中的防列舉機制** — NSEC5 使用 VRF 隱藏區域記錄的存在集合。
* **樂透 / VRF-NFT 分配** — 可證明公平的鏈上隨機性。

### 密碼套件 {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI`（RFC 9381 §5.5） — Edwards25519 群 + SHA-512 雜湊 + try-and-increment 雜湊至曲線（hash-to-curve）。這是 `core.security.ecc.vrf` 提供的標準 ECVRF 密碼套件。

### 傳輸大小 {#wire-sizes}

| 物件 | 大小 |
|--------|------|
| 私鑰 (= Ed25519 種子) | 32 B |
| 公鑰 | 32 B |
| 證明 π (Γ‖c‖s = 32+16+32) | 80 B |
| 輸出 β (標準 Γ 編碼的 SHA-512) | 64 B |

### 與 Ed25519 重用金鑰 {#key-reuse-with-ed25519}

32 位元組的 sk 在位元層級**就是** Ed25519 種子；32 位元組的 pk 在位元層級**就是** Ed25519 公鑰。領域區隔來自每個內部雜湊前綴的 ECVRF 套件標籤（`0x03`），因此單一帳號金鑰可同時服務兩個協定而不產生跨協定偽造風險（RFC 9381 §3 認可此雙重用途）。

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// 證明 — 具決定性；相同的 (sk, alpha) → 相同的 (proof, β)。
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — 偽隨機)

// 驗證 — 嚴格模式拒絕 (s ≥ L、Γ 不在曲線上、低階公鑰)
// 會以型別化的 VrfError 呈現。
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// 在 [0, modulus) 範圍內的數值抽取 — 透過拒絕採樣消除偏差。
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### 決定性 {#determinism}

如同 Ed25519 簽章，ECVRF 證明是**完全具決定性**的。證明時無需新的隨機數。決定性 nonce 是透過 SHA-512 從 `sk` 與 `alpha` 衍生而來（RFC 9381 §5.4.2.2）。

### 參考資料 {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* IRTF CFRG 草案歷史 — `draft-irtf-cfrg-vrf-15`（已定案為無勘誤的 RFC 9381）。

---

## BLS12-381 — 支援配對的門檻簽章 {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 是配對友善（pairing-friendly）的橢圓曲線，獲現代需要簡短簽章及門檻／聚合組合的協定廣泛採用：Eth2 PoS、Drand、Filecoin、Zcash Sapling/Orchard、Algorand 精簡憑證與 Chia。

### 曲線摘要 {#curve-summary}

* 質數體 𝔽_p，其中 p ≈ 2³⁸¹（約 128 位元傳統安全強度）。
* G1：E(𝔽_p) 的質數階子群，階數 r ≈ 2²⁵⁵。壓縮點：**48 B**。
* G2：E'(𝔽_p²) 的相同階數 r 之質數階子群。壓縮點：**96 B**。
* GT：𝔽_p¹² 中的 r 次單位根。配對目標群。**576 B** (12 × 48 B)。
* 配對 e: G1 × G2 → GT（最佳 Ate 配對，約 64 位元 Miller 迴圈）。

### 兩種密碼套件 {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // G1 公鑰 (48 B), G2 簽章 (96 B) — Eth2 / Drand 預設
    | MinSig;   // G2 公鑰 (96 B), G1 簽章 (48 B) — Filecoin StorageMarket
```

IETF 草案固定了這兩種套件。`MinPk` 是門檻與多重簽章驗證者 BFT 的標準配置（每個現代驗證者集合區塊鏈皆使用它）。`MinSig` 則是個別簽章佔主導地位場景下的標準配置。

在同一個聚合中混用不同套件會在執行時期引發 `BlsError.AggregateMismatch` — 這項關鍵規則能防範大多數正式環境中的 BLS 錯誤。

### API 介面 {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// 金鑰產生。
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// 簽章 + 驗證。
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// 多重簽章（所有人都簽署相同的 m）。需先提供擁有證明 (PoP)。
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// 聚合驗證（每位簽署者各有其訊息）。
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` 實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`，可在全部八個錯誤變體之間進行直接的相等性斷言（`==` / `!=`）與格式化診斷訊息。

### 門檻簽章（t-of-n Shamir） {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// 將 ≥ t 個份額組合成群組公鑰下的完整簽章。
// 在 𝔽_r 中對相異的份額 ID 執行 Lagrange 內插。
let group_sig = threshold_combine(&shares, threshold)?;
```

### 雜湊至曲線 {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` 與 `G2Point.hash_to_curve(msg, dst)` 實作了 RFC 9380 §8.8.{1,2}：SSWU + XMD:SHA-256。DST 標籤由 `BlsCipherSuite.dst()` 依據 IETF 草案 §4.2.3 固定。

### 純 Verum 實作 {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` 是一個完整的 **100% 純 Verum** 實作，不含 FFI、不含 C/C++ 墊片，且不含未登錄的內建原語：

- **有限體與擴張體塔算術**：基於 `UInt64` 的 32 位元字肢（limb）CIOS Montgomery 算術（`F_p` 為 12 個字肢，`F_r` 為 8 個字肢）以及完整的擴張體塔 `F_{p^2} -> F_{p^6} -> F_{p^12}`。
- **群運算規則與子群檢查**：完整的射影座標 `E_1` / `E_2` 加法公式、快速的 `G1` / `G2` 子群成員檢查，以及具備 11-isogeny / 3-isogeny 映射與餘因子清除的 RFC 9380 SSWU 雜湊至曲線。
- **配對與簽章**：具備最佳最終冪次運算（optimal final exponentiation）的最佳 Ate 配對（`pairing`）與多重配對（`multi_pairing`）、IETF draft-05 BLS 簽章／驗證、擁有證明（`prove_possession` / `verify_possession`）、簽章與公鑰聚合，以及 `t`-of-`n` Shamir 門檻重建（`threshold_combine`）。
- **原生 Tier 1 AOT 執行**：點解壓縮（`G1Point.from_compressed` / `G2Point.from_compressed`）、最佳 Ate 配對、多重配對與雙線性在 Tier 1 AOT 與 Tier 0 中皆可原生執行，除了已記錄的 OS ABI 外不依賴任何 libc。

### 參考資料 {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — IETF BLS 簽章
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — BLS12-381 參數規範
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — 雜湊至橢圓曲線
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — 防惡意金鑰（anti-rogue-key）技巧
