---
sidebar_position: 1
title: "security — 概覽"
description: "Verum 的安全原語——密碼學、執行期分類標籤、區域、權能、身分識別與機密管理。統一的工業標準程式庫。"
locale: "zh-tw"
canonicalId: "stdlib/security/overview"
canonicalSha256: "c90a33ee16833964"
slug: "/zh-tw/docs/stdlib/security/overview"
---

# `core.security` — 概覽 {#core-security-overview}

`core.security` 子樹是 Verum 整合後的安全層。它包含執行期分類標籤與明確的資料流比較；應用程式可自行決定如何套用這些比較結果。此層沒有平行並存的密碼學堆疊，也沒有抄捷徑的 FFI 包裝函式——位於 TLS、QUIC、SPIFFE、gRPC 權杖以及應用程式層 AEAD 權杖之下的，全都是**同一份程式碼**。

## 設計原則 {#design-principles}

### 1. 單一水平分層、零重複實作 {#1-single-horizontal-layer-zero-duplication}

指導性的架構決策如下：所有密碼學原語只實作一次，集中於 `core.security`，並供所有協定使用。當 QUIC 封包需要 AEAD 時，它呼叫的是與 TLS 1.3 記錄層相同的 `aead.chacha20_poly1305`，同時也是應用程式本身用來密封 Cookie 的同一個實作。

如果您發現自己想要「只為了某個特定使用案例」而去包裝另一個不同的密碼學程式庫，這就是一個缺陷。請回報 issue。

### 2. 精化型別化的金鑰與 Nonce {#2-refinement-typed-keys-and-nonces}

所有金鑰與 Nonce 型別皆為固定長度的位元組陣列。`AesKey128` 是 `[Byte; 16]`，`AesKey256` 是 `[Byte; 32]`，`ChaChaKey` 是 `[Byte; 32]`，而每個 AEAD Nonce 皆為 `[Byte; 12]`（遵循 RFC 8446 / RFC 9001 慣例）。大小錯誤的金鑰或 Nonce 屬於**型別錯誤**，而非執行期狀況。這使得在其他生態系中長期困擾密碼 API 的 Nonce 重用錯誤，在結構上更難被寫出。

### 3. 天生具備常數時間特性 {#3-constant-time-by-construction-with-hardware-accel-for-perf}

此層中的每一個原語皆以純 Verum 實作，並在演算法層級針對常數時間執行進行設計：

- 不會對機密資料進行相依於資料的分支跳轉；
- 不會以機密位元組作為索引來存取記憶體（唯一的例外是 AES，其使用 S-box 查表——請參閱 [`cipher`](/zh-tw/docs/stdlib/security/cipher#side-channels)）；
- 固定次數的迴圈疊代；
- 透過 [`core.subtle.constant_time.constant_time_eq`](/zh-tw/docs/stdlib/subtle) 進行常數時間比較。

所有密碼學演算法皆直接透過 VBC（Verum 位元組碼）與原生 LLVM 降階進行編譯，無需外部 C 程式庫或獨立的硬體加速墊片層。

### 4. 生產優先、對齊標準 {#4-production-first-standards-aligned}

各項演算法標準定義了預期的行為與測試向量。在 Verum 中符合這些向量需要特定 API 與後端的成功執行；已知限制請參閱[執行期狀態](#runtime-status)。

- FIPS 180-4（SHA-2 家族）
- FIPS 197（AES）
- NIST SP 800-38D（AES-GCM）
- NIST FIPS 203 / 204 / 205（ML-KEM / ML-DSA / SLH-DSA 後量子密碼學）
- RFC 2104（HMAC）、4231（HMAC 測試向量）
- RFC 5869（HKDF）
- RFC 7748（Curve25519 / X25519）
- RFC 8032（Ed25519）
- RFC 8439（ChaCha20-Poly1305）
- RFC 8446（TLS 1.3）、9001（QUIC）、9113（HTTP/2）
- RFC 9381（ECVRF——可驗證隨機函式）
- IETF draft-irtf-cfrg-bls-signature（BLS12-381 簽章 + 門檻聚合）
- IETF draft-irtf-cfrg-pairing-friendly-curves（BLS12-381 參數固定）
- BLAKE3 規範（O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020）
- Halo2 規範（Zcash Foundation，建基於 Bowe / Grigg / Hopwood 2019）
- Ben-Sasson 等人提出的 STARK + FRI（2018）

## 模組對照表 {#module-map}

以下樹狀結構精確對應 `core/security/`——每個檔案名稱皆連結至專屬的文件頁面。

```
# 摘要、MAC、熵源與常數時間原語不在此處：它們是針對位元組的運算，
# 僅相依於 `core`，並且位於此模組之下，以便布隆過濾器（Bloom filter）
# 無需相依於整個密碼學堆疊即可取得雜湊函式。
#
#   core/hash/    — 校驗碼 / 快速 / 密碼學 / 傳統雜湊  （參閱：stdlib/hash）
#   core/mac/     — HMAC、Poly1305                      （參閱：stdlib/mac）
#   core/random/  — 安全隨機 vs 決定性隨機              （參閱：stdlib/random）
#   core/subtle/  — 常數時間比較、記憶體歸零            （參閱：stdlib/subtle）
#
# 下方保留的則是真正用於推論信任邊界的模組。

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — AES-128 / AES-256 區塊密碼
│   └── chacha20.vr     — ChaCha20 串流密碼
├── aead/
│   ├── aes_gcm.vr      — AES-128-GCM / AES-256-GCM AEAD
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 AEAD
├── ecc/
│   ├── ed25519.vr      — Ed25519 簽章（RFC 8032）
│   ├── p256.vr         — NIST P-256（FIPS 186-4）
│   ├── x25519.vr       — Curve25519 ECDH（RFC 7748）
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI（RFC 9381）
│   └── bls12_381.vr    — BLS12-381 配對曲線、門檻與聚合簽章
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024（FIPS 203）
│   ├── ml_dsa.vr       — ML-DSA（FIPS 204）
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+（FIPS 205）— 12 組參數集
├── zk/
│   ├── halo2/          — Halo2 + KZG10（基於 BLS12-381 的 Plonk 風格）
│   │   ├── circuit.vr  —   電路 DSL（Column / Selector / Gate / Lookup）
│   │   ├── srs.vr      —   通用 SRS + 初始化儀式
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI（後量子安全、透明設定）
│       ├── air.vr      —   AIR DSL（Expr / TransitionConstraint / BoundaryConstraint）
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — SPIFFE URI 解析
│   ├── svid.vr         — X.509-SVID + JWT-SVID 型別
│   └── workload_api.vr — SPIRE 用戶端
├── secrets/
│   ├── core_protocol.vr — 機密後端抽象介面
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — 執行期分類標籤
└── regions.vr          — 基於區域的隔離模型
```

## 文件導覽 {#documentation-map}

### 密碼學原語 {#cryptographic-primitives}

- [**`kdf`**](/zh-tw/docs/stdlib/security/kdf) — HKDF（Extract/Expand）
- [**`cipher`**](/zh-tw/docs/stdlib/security/cipher) — AES、ChaCha20
- [**`aead`**](/zh-tw/docs/stdlib/security/aead) — AES-GCM、ChaCha20-Poly1305
- [**`ecc`**](/zh-tw/docs/stdlib/security/ecc) — Ed25519、P-256、X25519、ECVRF（RFC 9381）、BLS12-381（配對 + 門檻簽章）
- [**`pq`**](/zh-tw/docs/stdlib/security/pq) — ML-KEM、ML-DSA、SPHINCS+ 後量子密碼學
- [**`zk`**](/zh-tw/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381）與 STARK + FRI（後量子安全）

### 本模組之下——位元組原語，而非安全策略 {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/zh-tw/docs/stdlib/hash) — 依保證層級分組的摘要演算法：校驗碼 / 快速 / 密碼學 / 傳統雜湊
- [**`core.mac`**](/zh-tw/docs/stdlib/mac) — HMAC-SHA 家族 + Poly1305
- [**`core.random`**](/zh-tw/docs/stdlib/random) — 安全（CSPRNG）與決定性（可重現）隨機數產生器
- [**`core.subtle`**](/zh-tw/docs/stdlib/subtle) — 常數時間比較、記憶體歸零

### 身分識別、機密管理與安全策略 {#identity-secrets-policy}

- [**`spiffe`**](/zh-tw/docs/stdlib/security/spiffe) — 工作負載身分識別（SPIFFE/SPIRE）
- [**`secrets`**](/zh-tw/docs/stdlib/security/secrets) — 雲端 / Vault 機密儲存區後端
- [**`labels`**](/zh-tw/docs/stdlib/security/labels) — 執行期標籤與資料流比較
- [**`regions`**](/zh-tw/docs/stdlib/security/regions) — 基於區域的隔離模型
- [**`capabilities`**](/zh-tw/docs/stdlib/security/capabilities) — 權能限制與註記限制

## TLS 1.3 / QUIC 密碼套件涵蓋範圍 {#tls-1-3-quic-cipher-suite-coverage}

此矩陣具體印證了「單一水平分層」的設計主張。QUIC 所協商的每一個 TLS 1.3 密碼套件，皆可完全透過此子樹中的模組來實作。

| 密碼套件 | 雜湊 | KDF | AEAD | 金鑰交換（KEX） |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/zh-tw/docs/stdlib/hash) | [`hkdf_sha256`](/zh-tw/docs/stdlib/security/kdf) | [`aes_gcm-128`](/zh-tw/docs/stdlib/security/aead) | [`x25519`](/zh-tw/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/zh-tw/docs/stdlib/hash) | [`hkdf_sha384`](/zh-tw/docs/stdlib/security/kdf) | [`aes_gcm-256`](/zh-tw/docs/stdlib/security/aead) | [`x25519`](/zh-tw/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/zh-tw/docs/stdlib/hash) | [`hkdf_sha256`](/zh-tw/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/zh-tw/docs/stdlib/security/aead) | [`x25519`](/zh-tw/docs/stdlib/security/ecc) |
| `X25519MLKEM768`（PQ 混合式） | — | — | — | [`x25519`](/zh-tw/docs/stdlib/security/ecc) + [`ml_kem-768`](/zh-tw/docs/stdlib/security/pq) |

:::caution{title="此矩陣所聲明與未聲明的範圍"}

`X25519`、`ML-KEM`、`ML-DSA`、`SLH-DSA`、`BLS12-381`、`Halo2` 與 `STARK` 皆以純 Verum 實作，不含外部 C 墊片層或未註冊的內建原語（intrinsics）。端對端的協定一致性仍需針對個別演算法與執行層級分別進行驗證；各原語的層級狀態請參閱下表。

:::

## 威脅模型與本層未涵蓋的範疇 {#threat-model-and-what-the-layer-does-not-cover}

- **端點遭入侵。** 若執行程序本身已被攻陷，此程式庫的任何設計都無法防止金鑰竊取。對於高價值金鑰，請使用硬體支援的金鑰儲存區（平台 KMS、透過 [`secrets`](/zh-tw/docs/stdlib/security/secrets) 存取的 HSM）。

- **實體側通道攻擊。** 功耗分析、電磁輻射、聲學攻擊皆不在本層防護範疇內。若您需要抵禦此類攻擊，請在 TEE（Intel SGX / TDX、AMD SEV-SNP、ARM CCA）內執行機密運算。本程式庫的常數時間紀律僅針對*計時*側通道提供防護。

- **密碼分析破解。** 當某項原語遭到破解時，本程式庫的緩解措施是發出編譯期棄用警告並提供遷移路徑。具備公開組態的下游協定（例如 TLS 1.3 密碼套件協商）會將已破解的原語從預設清單中移除，僅在明確啟用選擇性加入（opt-in）旗標時保留其可用性。

- **一次性金鑰的誤用。** Poly1305 的安全性取決於 MAC 金鑰是否**嚴格僅使用一次**。[`aead`](/zh-tw/docs/stdlib/security/aead) 建構會為每則訊息從 ChaCha20 推導出全新的 Poly1305 金鑰——若您要建置自訂方案，請遵循相同模式。

- **弱隨機數產生器（RNG）。** 本程式庫中的所有隨機性皆來自平台 CSPRNG（`getrandom(2)`、`arc4random_buf`、`BCryptGenRandom`）。除非您的位元組來源於經過稽核的 CSPRNG，否則**請勿**自行提供「隨機」位元組。

## 與其他 Verum 文件的關係 {#relationship-to-other-verum-docs}

- **[guides/security](/zh-tw/docs/guides/security)** — 高階實務指南：Verum 在架構上預設防止了哪些風險，以及哪些仍需程式設計師保持紀律。
- **[language/cbgr](/zh-tw/docs/language/cbgr)** — 記憶體安全。
- **[verification/contracts](/zh-tw/docs/verification/contracts)** — 密碼學函式的形式化契約（常數時間精化與 Nonce 不可重用不變量）。
- **[stdlib/net](/zh-tw/docs/stdlib/net)** — TLS 1.3 記錄層、QUIC、HTTP/3 皆取用此處的原語。

## 執行期狀態 {#runtime-status}

| 原語 | 狀態 | 備註 |
|---|---|---|
| SHA-256、SHA-384、SHA-512 | 部分支援 | 純 Verum 實作；`Sha256.digest` 在直譯器下符合 FIPS 180-4 測試向量。原生 AOT 摘要執行仍受限於固定長度陣列的表示法限制，且需針對各演算法分別驗證；參閱 [`core.hash`](/zh-tw/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)。 |
| SHA-3 / SHAKE | 純 Verum | 純 Verum Keccak-f[1600] 海綿結構，支援 SHA3-256/384/512 與 SHAKE128/256（與 ML-KEM、ML-DSA 及 SLH-DSA 共用）。 |
| SHA-1（傳統） | 直譯器 | 純 Verum；在直譯器下符合已知答案向量（`abc` → `a9993e36…`）；原生 AOT 執行仍受限於固定長度位元組陣列欄位的降階限制。 |
| BLAKE3 | 直譯器 | 純 Verum；在直譯器下符合已知答案向量（`abc` → `6437b3ac…`）；原生 AOT 執行仍受限於固定長度位元組陣列欄位的降階限制。 |
| HMAC-SHA-{256,384,512} | 部分支援 | 純 Verum；`hmac_sha256` 在直譯器下通過 RFC 4231 測試向量；原生 AOT 執行需另行驗證。參閱 [HMAC](/zh-tw/docs/stdlib/mac#hmac)。 |
| HKDF-SHA-{256,384,512} | 部分支援 | 純 Verum；`hkdf_sha256` 在直譯器下可端對端執行；原生 AOT 執行需另行驗證。參閱 [HKDF](/zh-tw/docs/stdlib/security/kdf)。 |
| AES-128（區塊密碼） | 雙層皆支援 | 純 Verum 參考實作在 Tier 0 與 Tier 1 AOT 上皆已通過 FIPS-197 C.1 向量驗證（金鑰 `2b7e151628aed2a6abf7158809cf4f3c`，明文 `3243f6a8885a308d313198a2e0370734`，密文 `3925841d02dc09fbdc118597196a0b32`）。 |
| AES-256（區塊密碼） | 雙層皆支援 | 純 Verum 實作在 Tier 0 與 Tier 1 AOT 上皆已通過 FIPS-197 C.3 向量驗證（金鑰 `000102…1f`，明文 `00112233445566778899aabbccddeeff`，密文 `8ea2b7ca516745bfeafc49904b496089`）。 |
| AES-GCM | 直譯器 | TLS/QUIC 使用的 12 位元組 IV 路徑在直譯器下通過驗證。原生 AOT 在 `gcm_encrypt_common` 內透過封裝位元組陣列欄位參考讀取 GHASH 子金鑰時會發生錯誤。 |
| ChaCha20 | 直譯器 | 純 Verum RFC 8439 密碼已在直譯器下驗證；原生 AOT 在索引回傳的封裝 `[Byte; 64]` 區塊時會發生錯誤。 |
| Poly1305 | 直譯器 | 5 × 26-bit limbs 已在直譯器下驗證；原生 AOT 在 `Poly1305.update` 內讀取封裝 `[Byte; N]` 緩衝區欄位時會發生錯誤。 |
| ChaCha20-Poly1305 AEAD | 直譯器 | 純 Verum RFC 8439 AEAD 已在直譯器下驗證；原生 AOT 與上述 ChaCha20 和 Poly1305 共用相同的封裝陣列降階限制。 |
| X25519 | 直譯器 | 公鑰推導與金鑰協商從原始碼與序列化位元組碼皆可重現 RFC 7748 向量。原生純量運算實作了 Montgomery 階梯演算法；公開方法的原生建置仍可能遇到固定陣列降階限制。 |
| ML-KEM | 純 Verum | FIPS 203 ML-KEM-512 / 768 / 1024 以純 Verum 實作（`core/security/pq/ml_kem.vr`），建基於 SHA-3 / SHAKE 之上，具備 NTT 算術與隱式拒絕解封裝。 |
| ML-DSA | 純 Verum | FIPS 204 ML-DSA-44 / 65 / 87 以純 Verum 實作（`core/security/pq/ml_dsa.vr`），具備避險簽章與驗證功能。 |
| SLH-DSA（SPHINCS+） | 純 Verum | FIPS 205 全部 12 組參數集（SHA-2 與 SHAKE、`s`/`f`）以純 Verum 實作（`core/security/pq/sphincs_plus.vr`），採用疊代式 treehash。 |
| BLS12-381 | 純 Verum | 32-bit-limb CIOS Montgomery 算術、擴張體塔 `F_{p^2} -> F_{p^6} -> F_{p^12}`、點解壓縮、最佳 Ate 配對、多重配對、雙線性、RFC 9380 SSWU 雜湊至曲線、IETF draft-05 簽章、聚合及門檻 Shamir 組合（`core/security/ecc/bls12_381.vr`）；在 Tier 1 AOT 與 Tier 0 中皆可原生執行，且除了文件記載的 OS ABI 之外不含 libc。 |
| Halo2 + KZG10 與 STARK + FRI | 純 Verum | 基於 BLS12-381 的純 Verum Plonkish + KZG10 引擎（`core/security/zk/halo2/engine.vr`）與基於 Goldilocks/BabyBear/Mersenne31/自訂有限體的 STARK + FRI 引擎（`core/security/zk/stark/engine.vr`）。 |
| Ed25519 | 純 Verum | 位於 `core/security/ecc/ed25519.vr` 的 RFC 8032 簽章（與 ECVRF 共用）。 |
| P-256（ECDSA + ECDHE） | 純 Verum | 位於 `core/security/ecc/p256.vr` 的 FIPS 186-4 NIST P-256 曲線算術、ECDH 與 ECDSA。 |
| RSA（PKCS#1 v1.5 / PSS / OAEP） | 純 Verum | 純 Verum 實作的簽章驗證（`core/security/sig/rsa.vr`）與 OAEP 加密（`core/security/encrypt/rsa_oaep.vr`）。 |
| AES-GCM-SIV | 部分支援 | 抗 Nonce 誤用的 AEAD。 |

## 引用格式 {#citations}

在論文或稽核報告中引用此程式庫時，請使用：

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

各項實作對齊以下標準：

- NIST FIPS 180-4（安全雜湊標準）
- NIST FIPS 197（進階加密標準）
- NIST FIPS 203（基於模組晶格的金鑰封裝）
- NIST FIPS 204（基於模組晶格的數位簽章）
- NIST SP 800-38D（Galois/計數器模式）
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
