---
sidebar_position: 1
title: "security — 概覽"
description: "Verum 的安全原語 — 密碼學、PKI、供應鏈驗證、執行期分類標籤、區域、權限閘控、工作負載身分識別與機密管理。"
status: partial
status_detail: "橫跨 Ring 1.5（aead、cipher、ecc、kdf.hkdf、kdf.pbkdf2）、Ring 5（領域安全）與 Ring 5.5（整合客戶端）。直譯器一致性測試套件已通過 aead、cipher、ecc、kdf.{hkdf, pbkdf2}、pq.{ml_kem, ml_dsa, sphincs_plus}、zk.{halo2, stark.air}、驗證原語（jwt、cose、otp、password_hash、token、hpke、merkle）、transparency_log、x509 子模組（包括 ext/key_usage、name、ocsp、path_building、path_validation、sct、server_identity、spki、time、trust_store）、tuf.{canonical, repository, role_verify}、sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}、webauthn.{attestation, authenticator_data, cose_key}、oidc、provenance、spiffe.{id, svid}、secrets.{core_protocol, aws, gcp, vault}、aws_credentials、permission、labels、regions、sig.rsa 與 encrypt.rsa_oaep，並在 kdf.argon2（快速測試套件）、sigstore.rekor、util.zeroize 與 webauthn.types 上具備經實測的 partial 涵蓋；x509 validity_test、zk.stark.verifier 與原生 AOT 對等性需另行驗證。"
locale: "zh-tw"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/zh-tw/docs/stdlib/security/overview"
---

# `core.security` — 概覽 {#core-security-overview}

**Ring 1.5 (`byte-primitive`) / Ring 5 (`domain`) / Ring 5.5 (`integration-client`) — 整合式純 Verum 安全程式庫**

`core.security` 子樹是 Verum 整合後的安全層。其中沒有平行並存的密碼學堆疊或 C FFI 墊片：TLS 1.3、QUIC、SPIFFE、WebAuthn、Sigstore、TUF 與應用程式層級的權杖全數建構於同一套純 Verum 實作之上。

不具信任策略相依性的位元組層級原語位於此子樹下方的 Ring 1.5（`core.hash`、`core.mac`、`core.random`、`core.subtle`），而 `core.security` 內部的純密碼學演算法（`cipher`、`aead`、`ecc`、`kdf.hkdf`、`kdf.pbkdf2`）同樣位於 Ring 1.5，使 `core.net` 與 `core.cog` 能在不產生向上相依性的情況下使用它們。連網客戶端（`spiffe.workload_api`、`x509.{crl_client, ocsp_client, verifier}`、`sigstore`、`tuf`、`oidc`、`transparency_log`、`secrets`）則位於 `core.net` 之上的 Ring 5.5。

## 設計原則 {#design-principles}

### 1. 單一水平分層、零重複實作 {#1-single-horizontal-layer-zero-duplication}

密碼學原語僅實作一次，並跨協定與使用者程式碼共用。當 QUIC 封裝一個封包時，它呼叫的是與 TLS 1.3 及應用程式權杖加密相同的 `core.security.aead.chacha20_poly1305`。

### 2. 固定大小的金鑰與 Nonce {#2-fixed-size-keys-and-nonces}

金鑰與 Nonce 型別皆為固定大小的位元組陣列：`AesKey128` 為 `[Byte; 16]`、`AesKey256` 為 `[Byte; 32]`、`ChaChaKey` 為 `[Byte; 32]`，而 AEAD Nonce 則為 `[Byte; 12]`。大小錯誤的金鑰或 Nonce 會在型別檢查階段失敗，而不會在執行期靜默截斷或觸發 panic。

### 3. 天生具備常數時間特性 {#3-constant-time-by-construction-with-hardware-accel-for-perf}

此層中的原語皆以純 Verum 實作，並在原始碼層級組織為可避免相依於機密的時序洩漏：

- 無相依於機密的控制流程分支；
- 無以機密作為索引的記憶體查表（唯一例外為 AES S-box 查表 — 請參閱 [`cipher`](/zh-tw/docs/stdlib/security/cipher#side-channels)）；
- 固定疊代上界；
- 透過 [`core.subtle.constant_time.constant_time_eq`](/zh-tw/docs/stdlib/subtle) 進行時序安全的比較。

所有密碼學演算法皆直接透過 VBC（Verum 位元組碼）與原生 LLVM 降階進行編譯，無需外部 C 程式庫或獨立的硬體加速墊片。編譯器自動強制執行常數時間程式碼生成驗證的功能尚未啟用；請參閱 [`core.subtle`](/zh-tw/docs/stdlib/subtle)。

### 4. 對齊標準 {#4-standards-aligned}

各項實作皆遵循已發布的標準與已知答案測試向量（直譯器與 AOT 層級上的個別演算法執行狀態彙整於[執行期狀態](#runtime-status)）：

- FIPS 180-4 (SHA-2)、FIPS 202 (SHA-3 / SHAKE)、FIPS 197 (AES)、SP 800-38D (AES-GCM)
- FIPS 203 (ML-KEM)、FIPS 204 (ML-DSA)、FIPS 205 (SLH-DSA / SPHINCS+)
- RFC 2104 / 4231 (HMAC)、RFC 5869 (HKDF)、RFC 8018 (PBKDF2)、RFC 9106 (Argon2id)
- RFC 7748 (X25519)、RFC 8032 (Ed25519)、FIPS 186-4 (P-256)、RFC 8017 (RSA PKCS#1 v1.5 / PSS / OAEP)
- RFC 8439 (ChaCha20-Poly1305)、RFC 9180 (HPKE)、RFC 9381 (ECVRF)
- RFC 5280 (X.509)、RFC 7515 / 7519 (JWS / JWT)、RFC 9052 (COSE)、RFC 4226 / 6238 (HOTP / TOTP)
- RFC 6962 / 9162 (憑證／透明日誌)、TUF、SLSA / in-toto / DSSE、Sigstore、WebAuthn / FIDO2、OIDC
- IETF draft-irtf-cfrg-bls-signature (BLS12-381)、Halo2 + KZG10、STARK + FRI

## 模組對照表 {#module-map}

```text
# 位於 core.security 下方的 Ring 1.5 位元組原語：
#   core/hash/    — 總和檢查碼 / 快速 / 密碼學 / 傳統 (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}、Poly1305 (stdlib/mac)
#   core/random/  — 安全 CSPRNG 與確定性 PRNG          (stdlib/random)
#   core/subtle/  — 常數時間比較、記憶體清零              (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — AES-128 / AES-256 區塊密碼 (Ring 1.5)
│   └── chacha20.vr         — ChaCha20 串流密碼 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Ed25519 簽章 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — BLS12-381 配對、聚合與門檻簽章 (Ring 1.5)
├── sig/
│   └── rsa.vr              — RSASSA-PKCS1-v1_5 與 RSA-PSS 驗證 (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — RSA-OAEP 公鑰加密 (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — 基於 BLS12-381 的 Halo2 + KZG10 (circuit, srs, prover, verifier, engine)
│   └── stark/              — STARK + FRI 透明證明 (air, prover, verifier, engine)
├── x509/                   — X.509 DER 憑證、擴充、憑證鏈／路徑驗證、
│                             信任存放區、SPKI、SCT、CRL/OCSP 客戶端與驗證器 (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR 物件簽章與加密 (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) 與 TOTP (RFC 6238)
├── password_hash.vr        — PHC 模組化格式 (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — 密碼學隨機權杖 (URL 安全、十六進位、數字)
├── hpke/                   — 混合公鑰加密 (RFC 9180)
├── merkle.vr               — RFC 6962 二元 Merkle 樹與包含證明
├── transparency_log.vr     — 僅附加透明日誌、檢查點、一致性證明 (Ring 5.5)
├── provenance.vr           — DSSE 信封、in-toto 聲明、SLSA Build L3 認證
├── tuf/                    — The Update Framework (客戶端、儲存庫、角色驗證；Ring 5.5)
├── sigstore/               — 無金鑰簽署驗證 (Fulcio、Rekor、檢查點；Ring 5.5)
├── webauthn/               — FIDO2 / WebAuthn 註冊與認證儀式
├── oidc.vr                 — OpenID Connect 探索、JWKS 快取、權杖驗證 (Ring 5.5)
├── spiffe/
│   ├── id.vr               — SPIFFE URI 解析 (Ring 5)
│   ├── svid.vr             — X.509-SVID 與 JWT-SVID 型別 (Ring 5)
│   └── workload_api.vr     — SPIRE Workload API 客戶端 (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — SecretStore 協定 (Ring 5.5)
│   ├── aws.vr              — AWS Secrets Manager 客戶端 (Ring 5.5)
│   ├── gcp.vr              — GCP Secret Manager 客戶端 (Ring 5.5)
│   └── vault.vr            — HashiCorp Vault KV v2 客戶端 (Ring 5.5)
├── aws_credentials.vr      — 共用 AWS IAM / STS 憑證材料 (Ring 5)
├── permission.vr           — 執行期權限路由器閘控 (`PermissionScope`, `check_permission`)
├── labels.vr               — 執行期分類標籤 (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Tofte-Talpin 區域演算模型
```

總覽模組 `core.security` 重新匯出了 `Sha256`、`Sha1`、`Blake3`、`blake3`、`blake3_keyed`、`blake3_derive_key`、`HmacSha256`、`hmac_sha256`、`hkdf_extract_sha256`、`hkdf_expand_sha256`、`hkdf_sha256`、`HkdfError`、`constant_time_eq` 與 `constant_time_compare`。

## 選擇安全模組 {#choosing-a-security-module}

| 需求 | 模組 | Ring | 專屬頁面 |
| --- | --- | --- | --- |
| 驗證加密（AES-GCM、ChaCha20-Poly1305） | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| 金鑰衍生與密碼雜湊（HKDF、PBKDF2、Argon2id） | `core.security.kdf`、`core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| 數位簽章與金鑰交換（Ed25519、P-256、X25519、BLS12-381、RSA） | `core.security.ecc`、`core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| 後量子 KEM 與簽章（ML-KEM、ML-DSA、SLH-DSA） | `core.security.pq` | Ring 5 | [後量子密碼](./pq) |
| 零知識證明（Halo2/KZG10、STARK/FRI） | `core.security.zk` | Ring 5 | [零知識證明](./zk) |
| 權杖、MFA、WebAuthn、HPKE、Merkle 與供應鏈（JWT、COSE、TOTP、TUF、Sigstore） | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [驗證原語](./auth-primitives) |
| 工作負載身分識別（SPIFFE / SPIRE SVID）與雲端機密存放區 | `core.security.spiffe`、`core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [機密管理](./secrets) |
| 執行期權限閘控、IFC 分類標籤與區域生命週期 | `core.security.{permission, labels, regions}` | Ring 5 | [權能](./capabilities) · [標籤](./labels) · [區域](./regions) |

## 快速入門 {#quick-start}

```verum
mount core.collections.list.{List};
mount core.security.{Sha256, hmac_sha256, hkdf_sha256, constant_time_eq};

fn main() {
    let payload: [Byte; 5] = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let digest = Sha256.digest(&payload[..]);

    let key: [Byte; 4] = [0x01_u8, 0x02_u8, 0x03_u8, 0x04_u8];
    let tag_a = hmac_sha256(&key[..], &digest[..]);
    let tag_b = hmac_sha256(&key[..], &digest[..]);
    assert(constant_time_eq(&tag_a[..], &tag_b[..]));

    let mut derived: List<Byte> = List.new();
    let salt: [Byte; 0] = [];
    let info: [Byte; 4] = [0x76_u8, 0x31_u8, 0x2D_u8, 0x6B_u8];
    hkdf_sha256(&salt[..], &key[..], &info[..], 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);
    print(f"security quick start ok: {derived.len()}B\n");
}
```

## 文件導覽 {#documentation-map}

### 密碼學原語 {#cryptographic-primitives}

- [**`kdf`**](/zh-tw/docs/stdlib/security/kdf) — HKDF、PBKDF2-HMAC 與 Argon2id
- [**`cipher`**](/zh-tw/docs/stdlib/security/cipher) — AES-128 / AES-256 與 ChaCha20
- [**`aead`**](/zh-tw/docs/stdlib/security/aead) — AES-GCM 與 ChaCha20-Poly1305
- [**`ecc`**](/zh-tw/docs/stdlib/security/ecc) — Ed25519、NIST P-256、X25519、ECVRF 與 BLS12-381
- [**`pq`**](/zh-tw/docs/stdlib/security/pq) — ML-KEM、ML-DSA 與 SLH-DSA (SPHINCS+)
- [**`zk`**](/zh-tw/docs/stdlib/security/zk) — Halo2 + KZG10 與 STARK + FRI

### 身分認證、權杖與高階原語 {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/zh-tw/docs/stdlib/security/auth-primitives) — JWT、COSE、HOTP/TOTP、`token`、PHC `password_hash`（PBKDF2 + Argon2id）、HPKE 與 Merkle 證明

### 此模組下方 — 位元組原語 {#below-this-module-byte-primitives}

- [**`core.hash`**](/zh-tw/docs/stdlib/hash) — 依保證強度分組的摘要：總和檢查碼 / 快速 / 密碼學 / 傳統
- [**`core.mac`**](/zh-tw/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} 與 Poly1305
- [**`core.random`**](/zh-tw/docs/stdlib/random) — 安全 CSPRNG 與確定性 PRNG
- [**`core.subtle`**](/zh-tw/docs/stdlib/subtle) — 常數時間比較與 volatile 記憶體清零

### 身分識別、機密與原則 {#identity-secrets-and-policy}

- [**`spiffe`**](/zh-tw/docs/stdlib/security/spiffe) — 工作負載身分識別（SPIFFE / SPIRE）
- [**`secrets`**](/zh-tw/docs/stdlib/security/secrets) — AWS、GCP 與 Vault 機密後端
- [**`capabilities`**](/zh-tw/docs/stdlib/security/capabilities) — `core.security.permission`、值層級權能與編譯器註記邊界
- [**`labels`**](/zh-tw/docs/stdlib/security/labels) — 執行期分類標籤與資料流比較
- [**`regions`**](/zh-tw/docs/stdlib/security/regions) — Tofte-Talpin 區域演算模型

## TLS 1.3 / QUIC 密碼套件覆蓋範圍 {#tls-1-3-quic-cipher-suite-coverage}

QUIC 所協商的每個 TLS 1.3 密碼套件皆直接由 Ring 1.5 原語組合而成：

| 密碼套件 | 雜湊 | KDF | AEAD | 金鑰交換 |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/zh-tw/docs/stdlib/hash) | [`hkdf_sha256`](/zh-tw/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/zh-tw/docs/stdlib/security/aead) | [`x25519`](/zh-tw/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/zh-tw/docs/stdlib/hash) | [`hkdf_sha384`](/zh-tw/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/zh-tw/docs/stdlib/security/aead) | [`x25519`](/zh-tw/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/zh-tw/docs/stdlib/hash) | [`hkdf_sha256`](/zh-tw/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/zh-tw/docs/stdlib/security/aead) | [`x25519`](/zh-tw/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE 亦可透過 `NamedGroup.Secp256r1` 進行協商；後量子混合式 `X25519MLKEM768` 可使用 Ring 5 的 [`ml_kem`](/zh-tw/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256` 手動組合，目前尚未接線至 `core.net.tls13` 的協商流程中。)*

## 威脅模型與邊界 {#threat-model-and-boundaries}

- **端點失陷。** 行程內密碼學無法防禦已失陷的主機或行程記憶體傾印。請透過 [`secrets`](/zh-tw/docs/stdlib/security/secrets) 將根金鑰儲存於外部 KMS/HSM 後端。
- **實體側通道。** 功耗、電磁與故障注入攻擊超出軟體防護範疇。
- **一次性金鑰與 Nonce。** 絕不可重複使用 Poly1305 金鑰或 AEAD `(key, nonce)` 配對。
- **熵來源。** 密碼學亂數必須來自 [`core.random.secure`](/zh-tw/docs/stdlib/random)，絕不可使用 `core.random.deterministic`。

## 執行期狀態 {#runtime-status}

| 原語 | 狀態 | 備註 |
|---|---|---|
| SHA-256、SHA-384、SHA-512 | 部分支援（Partial） | 純 Verum；`Sha256.digest` 在直譯器下符合 FIPS 180-4 向量。原生 AOT 執行存在固定陣列表示法限制，且需依個別演算法另行驗證；請參閱 [`core.hash`](/zh-tw/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)。 |
| SHA-3 / SHAKE | 純 Verum | 純 Verum Keccak-f[1600] 海綿結構，支援 `Sha3_256`、`Sha3_512`、`Shake128` 與 `Shake256`（與 ML-KEM、ML-DSA 及 SLH-DSA 共用）。 |
| SHA-1（傳統） | 直譯器 | 純 Verum（`core.hash.legacy.sha1`）；僅供舊版協定互通使用。 |
| BLAKE3 | 直譯器 | 純 Verum（`core.hash.crypto.blake3`）；無金鑰、具金鑰、KDF 與 XOF 模式。 |
| HMAC-SHA-{1, 256, 384, 512} | 部分支援（Partial） | 純 Verum；`hmac_sha256` 在直譯器下通過 RFC 4231 向量；原生 AOT 需另行驗證。見 [HMAC](/zh-tw/docs/stdlib/mac#hmac)。 |
| HKDF、PBKDF2、Argon2id | 部分支援 / 純 Verum | 橫跨 `hkdf.vr`、`pbkdf2.vr` 與 `argon2.vr` 的純 Verum 實作（RFC 9106 Argon2id + BLAKE2b）；見 [`kdf`](/zh-tw/docs/stdlib/security/kdf)。 |
| AES-128 / AES-256（區塊密碼） | 雙層支援 | 純 Verum 參考實作在直譯器與 AOT 上皆通過 FIPS 197 C.1 / C.3 向量驗證。 |
| AES-GCM | 直譯器 | 12 位元組 nonce 路徑在直譯器下通過驗證；原生 AOT 目前受限於緊密打包位元組陣列欄位的降階限制。 |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | 直譯器 | 純 Verum RFC 8439 實作在直譯器下通過驗證；原生 AOT 共有緊密打包陣列的降階限制。 |
| Ed25519 / P-256 / ECVRF / X25519 | 純 Verum + X25519 內建原語 | Ed25519、P-256 與 ECVRF 為位於 `core/security/ecc/` 的純 Verum 實作；X25519 將純量乘法委派給 `@intrinsic("verum.x25519.scalar_mult")`，並在直譯器上重現 RFC 7748 向量。 |
| BLS12-381 | 純 Verum | 純 Verum CIOS Montgomery 算術、`F_{p^2} → F_{p^6} → F_{p^12}` 擴張體塔、最佳 Ate 配對、RFC 9380 SSWU 雜湊至曲線、聚合與 Shamir 門檻重建（`core/security/ecc/bls12_381.vr`）。 |
| RSA (PKCS#1 v1.5 / PSS / OAEP) | 部分支援（Partial） | 驗證（`core/security/sig/rsa.vr`）具備部分雙層覆蓋；OAEP 加密位於 `core/security/encrypt/rsa_oaep.vr`。 |
| ML-KEM / ML-DSA / SLH-DSA | 純 Verum | 位於 `core/security/pq/` 下的 FIPS 203、FIPS 204 與 FIPS 205 純 Verum 實作。 |
| Halo2 + KZG10 與 STARK + FRI | 純 Verum | 位於 `core/security/zk/halo2/` 與 `core/security/zk/stark/` 下的純 Verum 引擎。 |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | 部分支援（Partial） | 位於 `core/security/` 下的純 Verum 模組；`x509` 子模組（包括 `ext/key_usage`、`name`、`ocsp`、`path_building`、`path_validation`、`sct`、`server_identity`、`spki`、`time`、`trust_store`）、`tuf.{canonical, repository, role_verify}`、`sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`、`transparency_log`、`webauthn.{attestation, authenticator_data, cose_key}`、`oidc` 與 `provenance` 的直譯器一致性測試套件已通過，而 `sigstore/rekor`、`webauthn/types` 與 `x509/validity_test` 仍為 unverified。 |
| Labels / JWT / 驗證原語 | 部分支援（Partial） | `labels`、`jwt`、`cose`、`otp`、`password_hash`、`token`、`hpke`、`merkle`、`permission` 與 `regions` 的直譯器一致性測試套件已通過；原生 AOT 對等性需另行驗證。 |

## 另請參閱 {#see-also}

- [安全性指南](/zh-tw/docs/guides/security) — 應用程式安全實務
- [CBGR 記憶體安全](/zh-tw/docs/language/cbgr) — 三層參考模型
- [契約與驗證](/zh-tw/docs/verification/contracts) — 形式化契約註記
- [`core.net`](/zh-tw/docs/stdlib/net) — TLS 1.3、QUIC 與 HTTP/3 消費者
