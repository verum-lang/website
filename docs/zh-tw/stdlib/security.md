---
sidebar_position: 2
title: "security（安全性）"
description: "安全性標準程式庫 — 密碼學原語、執行期分類標籤、工作負載識別、機密資訊與區域隔離。"
status: partial
status_detail: "密碼學原語（含 Argon2id 的 KDF、加密演算法、AEAD、ECC、PQ、Halo2/STARK ZK）、JWT、COSE、OTP、WebAuthn（型別、COSE 金鑰、驗證器資料、證明、註冊與端對端 Ed25519 驗證）、安全標籤、權能、機密資訊、區域隔離、SPIFFE、X.509、TUF、Sigstore 與常數時間／歸零工具在 core-tests/security/* 中具備 partial 直譯器涵蓋率；即時外部 KMS／OIDC 端點與原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/zh-tw/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` 涵蓋密碼學建構、憑證、PKI、供應鏈驗證、工作負載識別、機密資訊儲存庫、
執行期分類標籤與基於區域的隔離機制：

- **密碼學建構** — KDF（`core.security.kdf`：`hkdf` RFC 5869、`pbkdf2` RFC 8018、`argon2` RFC 9106 Argon2id）、對稱式密碼（`cipher`：AES、ChaCha20）、
  AEAD（`aead`：AES-GCM、ChaCha20-Poly1305）、橢圓曲線密碼學（`ecc`：Ed25519、
  X25519、P-256、ECVRF、BLS12-381 配對）、RSA 簽章與加密（`sig`、`encrypt`）、
  後量子密碼學（`pq`：ML-KEM、ML-DSA、SPHINCS+）、HPKE（`hpke`：RFC 9180），
  以及零知識證明系統（`zk`：Halo2 + KZG10、STARK + FRI）。
- **高階驗證與憑證原語** — JWT（`jwt`，RFC 7519/7515）、COSE（`cose`，RFC 9052）、
  TOTP/HOTP（`otp`，RFC 4226/6238）、採用 PHC 模組化格式的密碼雜湊（`password_hash`）、工作階段／CSRF／OTP 權杖（`token`）、
  WebAuthn/FIDO2（`webauthn`）、OIDC（`oidc`）與 AWS 憑證（`aws_credentials`）。
- **完整性、PKI 與出處來源（provenance）** — Merkle 樹（`merkle`，RFC 6962）、透明度日誌（`transparency_log`，transparency
  logs）、SLSA/DSSE/in-toto 出處來源（`provenance`）、TUF（`tuf`）、Sigstore（`sigstore`），以及 X.509（`x509`）+ RFC 6125
  伺服器身分驗證。
- **執行期分類標籤**（`labels`）與明確流向比較。
- **工作負載識別**（`spiffe` — SPIFFE / SPIRE）。
- **機密資訊儲存庫**（`secrets` — HashiCorp Vault、AWS Secrets Manager、GCP Secret Manager）。
- **基於區域的隔離**（`regions`）與執行期權能閘控（`permission`）。

## 快速開始 {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## 選擇安全性子模組 {#choosing-a-security-submodule}

| 目標 | 子模組 | 指南 |
|---|---|---|
| 衍生金鑰或雜湊密碼 | `core.security.kdf.{hkdf, pbkdf2, argon2}`、`core.security.password_hash` | [`kdf`](./security/kdf) |
| 驗證加密（AEAD） | `core.security.aead`（AES-GCM、ChaCha20-Poly1305）、`core.security.hpke` | [`aead`](./security/aead) |
| 數位簽章與金鑰交換 | `core.security.ecc`（Ed25519、X25519、P-256、BLS12-381）、`core.security.pq`（ML-KEM、ML-DSA） | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| 網頁 / API 權杖與身分驗證 | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| 雲端機密與工作負載身分 | `core.security.secrets.{vault, aws, gcp}`、`core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI、Merkle 日誌、供應鏈 | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | 見下文說明 |
| 執行期標籤、區域與權限 | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| 常數時間比較與記憶體零化 | `core.subtle.{constant_time, zeroize}`（Ring 1.5） | [`subtle`](./subtle) |

:::info{title="雜湊、MAC、隨機數與常數時間原語位於 Ring 1.5"}
位元組層級的摘要、MAC、熵源與常數時間／零化原語並**不**位於 `core.security` 之下，
而是位於其下方的 Ring 1.5，以便較低層級（`core.collections`、`core.encoding`、
`core.storage`）能直接使用而不相依於安全性堆疊：

- [`core.hash`](/zh-tw/docs/stdlib/hash) — 總和檢查碼、快速非密碼學雜湊、SHA-2 / SHA-3 / BLAKE3、舊版 SHA-1
- [`core.mac`](/zh-tw/docs/stdlib/mac) — HMAC-SHA-2 與 Poly1305
- [`core.random`](/zh-tw/docs/stdlib/random) — 安全的 CSPRNG（`core.random.secure`）與決定性 PRNG（`core.random.deterministic`）
- [`core.subtle`](/zh-tw/docs/stdlib/subtle) — 常數時間比較與揮發性記憶體零化

為了方便使用，`core.security` 重新匯出了部分高頻型別（`Sha256`、`Blake3`、
`HmacSha256`、`constant_time_eq`），但它們的正準歸屬仍是上述 Ring 1.5 模組。
:::

如需完整模組地圖與架構脈絡，請從
**[安全性概觀](/zh-tw/docs/stdlib/security/overview)** 開始閱讀。

## 憑證識別、路徑與撤銷 {#certificate-identity-paths-and-revocation}

`parse_certificate` 會保留憑證位元組、經簽署的 TBSCertificate 與簽章。複製一個
`X509Certificate` 會共用其不可變的剖析結果。`verify_server_identity` 會將 DNS 名稱與
DNS 主體別名（SAN）比對，並將 IP 常值與 IP 項目比對。包含 IP 位址的 DNS 項目無法滿足 IP
參考驗證。

`build_paths` 會回傳終止於所提供信任存放區中信任錨點的候選憑證鏈。呼叫端必須驗證所選的憑證鏈。
`build_ocsp_request` 會編碼葉節點序號，以及簽發者已編碼主體名稱和公開金鑰位元字串的雜湊值。
OCSP 與 CRL 回應剖析器目前會回傳錯誤，因此嚴格失敗（hard-fail）的撤銷檢查無法從擷取的回應中確立有效狀態。
中毒（poisoned）的 CRL 快取鎖會回傳 `CrlOperationError.CachePoisoned`。

WebAuthn packed 與 FIDO U2F 證明（attestation）會依格式規範使用憑證或葉節點證明憑證來驗證簽章。
呼叫端需針對其設定的信任根檢查證明憑證鏈。Apple 證明會回傳
`WebAuthnError.InvalidAttestation`，因為不支援其憑證 nonce 與憑證金鑰繫結。

`core.security.x509.SpkiRsaPublicKey` 代表從 SubjectPublicKeyInfo 解碼的 RSA 元件。
簽章驗證器則接受另一個型別 `core.security.sig.rsa.RsaPublicKey`。

## X.509 物件識別碼 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` 儲存一組有序的 `UInt32` 弧（arc）值序列。`Oid.from`
會複製傳入的切片。它實作了 `Clone`、`PartialEq`、`Eq`、`Hash`、`Display` 與
`Debug`；相等性比較完整序列，而 `Hash` 使用正準的 `List` 雜湊，包含序列長度與每個弧值。
分別配置但具備相同弧值的識別碼會比較為相等，並將相同的值送入雜湊器。泛型函式可以要求這些協定。

## 出處來源值相等性 {#provenance-value-equality}

`ResourceDescriptor`、`BuildDefinition`、`Builder`、`RunDetails` 與 `SlsaProvenance`
皆實作了 `PartialEq`。它們對註記與建置參數使用 JSON 值相等性。

## TUF 角色簽章 {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` 會針對 `RoleDef`
與受信任金鑰映射，檢查封套中 `signed` 成員的正準位元組。每個經授權的金鑰識別碼在驗證成功後僅計數一次。
重複的簽章與該角色以外的金鑰不會增加計數。當門檻值低於 1 時，`RoleDef.new(keyids, threshold)`
會回傳 `Maybe.None`。當角色簽章數量不足時，`InsufficientSignatures` 會回報已驗證計數與所需門檻。

Verum TUF 設定檔採用 RFC 8785 JSON 正準化方案（JCS）。`verify_one_signature`
支援四種純 Verum 簽章方案：

- `ed25519` — 32 位元組公開金鑰（十六進位或 PEM `PUBLIC KEY` SubjectPublicKeyInfo）與透過
  `core.security.ecc.ed25519.Ed25519` 處理的 64 位元組十六進位簽章。
- `ecdsa-sha2-nistp256` — P-256 公開金鑰（十六進位或 PEM `PUBLIC KEY` SubjectPublicKeyInfo）
  與透過 `core.security.ecc.p256.P256` 處理的十六進位 DER 簽章。
- `rsassa-pkcs1v15-sha256` 與 `rsassa-pss-sha256` — 模數至少 2048 位元的 RSA PEM
  `PUBLIC KEY`（SubjectPublicKeyInfo）與十六進位簽章（PSS 使用 SHA-256 作為 MGF1 並採用 32 位元組鹽值）。

無法識別的方案名稱會回傳 `UnsupportedScheme`，不相符的金鑰型別／方案配對會回傳 `MalformedKey`。

較低階的 `core.security.sig.rsa` 函式會使用 SHA-256、SHA-384 或 SHA-512 驗證 PKCS#1 v1.5
與 PSS。`verify_pkcs1_v15` 與 `verify_pss` 接收訊息位元組；其 `_prehashed`
對應函式則接收與所選雜湊完全等長的摘要。兩個 PSS 函式皆須傳入明確的鹽值長度。請參閱
[角色驗證](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
與 [RSA 驗證](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr)。

## 本機 TUF 儲存庫 {#local-tuf-repositories}

`TufKey` 透過 `PartialEq` 比較其金鑰型別、方案與 JSON 金鑰材料。

`core.security.tuf.repository.LocalRepository` 透過 `core.io.file.read_async`
讀取中繼資料與目標檔案。無論在哪種快照模式下，請求 root 第 2 版皆會讀取 `metadata/2.root.json`。
Timestamp 一律使用 `metadata/timestamp.json`。在一致快照（consistent-snapshot）模式下，
請求的版本號也會作為 snapshot、targets 與委派中繼資料檔名的前綴。`compose_metadata_url`
對 HTTP 儲存庫遵循相同的命名規則。兩種傳輸方式都會對所請求的角色或目標套用大小限制。

作業系統的 `NotFound` 錯誤在中繼資料上會轉為 `RepoError.NotFound`，在目標檔案上則轉為
`RepoError.TargetNotFound`。其他檔案錯誤維持為 `RepoError.IoFailure`；權限與路徑解析失敗不會被回報為缺少內容。
這些方法不需要檔案系統上下文（context）。

將內容固定的 `root.json` 封套傳入 `parse_root_public`，再將產生的根物件傳入 `trusted_state_new`。
`rotate_root(&mut state, bytes)` 會在依據前一個根角色與提議的新根角色驗證已簽署承載資料後，
僅接受剛好下一個根版本。若失敗，`state.root_version()` 會繼續回傳先前的版本。

`update(&mut state, &repository).await` 會驗證 timestamp、snapshot 與頂層 targets 中繼資料。
`download_target(&state, &repository, &path)` 則視需要擷取相符的委派資料。
每個父角色會為其子角色提供授權金鑰、簽章門檻與路徑限制。路徑可比對已簽署的 glob 或其 UTF-8 位元組的
SHA-256 前綴。客戶端會在回傳位元組前檢查已下載目標的長度與宣告的雜湊值。

針對離線查詢，`cache_delegated_targets` 會針對受信任的快照與其具名父角色驗證已簽署的委派封套。
`lookup_target` 則使用狀態中已存在的已驗證中繼資料。當找不到中繼資料修訂版時，儲存庫實作可回傳
`RepoError.NotFound { role, version }`。

對於一致快照，`LocalRepository.fetch_target` 與 `compose_target_url`
皆會將所提供的雜湊值加在目標檔名的基底名稱之前。例如，邏輯路徑 `bin/café` 會變成
`bin/<hash>.café`。停用一致快照或未提供雜湊值時，路徑仍維持 `bin/café`。

`repo_cache_insert` 會儲存位元組列表與其插入時間。當項目仍在 TTL 期限內（含到期那一秒）時，
`repo_cache_lookup` 會回傳一份獨立複本。於過期後、插入時間戳記前，或從中毒的鎖讀取時，皆會回傳
`Maybe.None`。第一個從中毒快取復原的寫入者會以新項目取代其內容。

原始碼：[`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr)（儲存庫、URL 組合與 `RepoCache`）與 [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr)（`parse_root_public`、`trusted_state_new`、`rotate_root`、`update`、`download_target`、`cache_delegated_targets` 與 `lookup_target`；請直接從 `core.security.tuf.client` 掛載 `parse_root_public`、`rotate_root` 與 `cache_delegated_targets`）。

## 憑證、OIDC 與透明度日誌 {#credentials-oidc-transparency-log}

三個較高層級的安全性模組在 `core.storage`、`core.cog` 與 `core.security` 之間提供共用的憑證管理、聯邦身分驗證與僅附加（append-only）可稽核性：

| 模組 | 角色 | 主要公開介面 |
|---|---|---|
| `core.security.aws_credentials` | 由 `core.security.secrets.aws` 與 `core.storage.s3.signing` 共用的 AWS IAM / STS 憑證材料單一權威來源（Ring 5） | `AwsCredentials.new`、`.with_session_token`、`.access_key_id`；`Debug` 一律輸出 `AwsCredentials([redacted])` |
| `core.security.oidc` | OpenID Connect 探索（`/.well-known/openid-configuration`）、具 TTL 快取的 JWKS 擷取，以及 RFC 8725 JWT 驗證（Ring 5.5） | `OidcProviderConfig`、`DiscoveryError`、`Jwks`、`decode_jwks`、`jwks_lookup`、`JwksCache`、`jwks_cache_new`、`OidcAudience`、`OidcVerifyOptions`、`verify_options_default`、`OidcVerifier`、`well_known_issuer`、`ISSUER_GITHUB_ACTIONS`、`ISSUER_GITLAB_CI`、`ISSUER_SIGSTORE_PUBLIC`、`ISSUER_GOOGLE`、`ISSUER_BUILDKITE`、`ISSUER_CIRCLECI` |
| `core.security.transparency_log` | 符合 RFC 6962 / RFC 9162 的圖磚定址（tile-addressed）僅附加透明度日誌，具備 Ed25519 `SignedTreeHead` 承諾與一致性證明（Ring 5.5） | `TILE_SIZE`（256）、`LogLeaf`、`SignedTreeHead`、`TileCoord`、`Tile`、`LogError`、`TransparencyLog`、`new`、`append`、`sign_current_tree_head`、`verify_sth`、`inclusion_proof`、`verify_inclusion`、`consistency_proof`、`verify_consistency`、`tiles_for_inclusion`、`tile_at`、`canonical_sth_message` |
| `core.security.sigstore` | 跨 Rekor v2、Fulcio CSR 憑證、DSSE 套件與 OIDC 身分繫結的無金鑰程式碼簽章與驗證 | `SigstoreBundle`、`SigstoreTrustRoot`、`ExpectedIdentity`、`IdentityMatcher`、`RekorClientConfig`、`FulcioClientConfig`、`TrustedCheckpoint`、`verify_bundle`、`submit_entry`、`request_signing_cert`、`verify_inclusion_proof` |
| `core.security.webauthn` | 伺服器端 WebAuthn Level 3 / FIDO2 CTAP2 信賴憑證方（relying-party）註冊與驗證程序，具備 COSE_Key（Ed25519、EC2、RSA）與證明（attestation）檢查 | `AuthenticatorData`、`AttestationObject`、`CredentialPublicKey`、`RegistrationOptions`、`AuthenticationOptions`、`VerifiedCredential`、`AuthenticationResult`、`WebAuthnError`、`decode_cose_key`、`parse_authenticator_data`、`verify_registration`、`verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // 由 Secrets Manager 與 S3 SigV4 共用的遮罩式 AWS 憑證容器。
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // 用於信任發佈（trusted publishing）的 OIDC 驗證器選項（精確簽發者與受眾比對；
    // OidcAudience 提供 Single(Text) 與 OneOf(Set<Text>)）。
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // X.509 OID 值相等性與雜湊。
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## 快速連結 {#quick-links}

### 基礎原語（Ring 1.5 — 位於 `core.security` 之外） {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/zh-tw/docs/stdlib/hash) — SHA-256/384/512、SHA-3/SHAKE、BLAKE3、
  CRC-32/32C、FNV、XXH64、MurmurHash3（32 + 128 位元）、舊版 SHA-1
- [`core.mac`](/zh-tw/docs/stdlib/mac) — HMAC-SHA-2 系列 + Poly1305
- [`core.random`](/zh-tw/docs/stdlib/random) — 作業系統 CSPRNG（`core.random.secure`）+
  決定性 PRNG（`core.random.deterministic`）
- [`core.subtle`](/zh-tw/docs/stdlib/subtle) — 常數時間比較（`constant_time`）+
  揮發性記憶體零化（`zeroize`）

### `core.security` 中的密碼學建構 {#cryptographic-constructions-in-core-security}

- [`kdf`](/zh-tw/docs/stdlib/security/kdf) — `hkdf`（RFC 5869）、`pbkdf2`（RFC 8018 HMAC-SHA256/384/512），以及 `argon2`（RFC 9106 Argon2id，支援 OWASP 2024 設定檔與 PHC 格式化）
- [`cipher`](/zh-tw/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/zh-tw/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/zh-tw/docs/stdlib/security/ecc) — Ed25519、X25519 ECDH、P-256、ECVRF（RFC 9381）、BLS12-381 配對 + 門檻簽章
- [`pq`](/zh-tw/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ 後量子密碼學
- [`zk`](/zh-tw/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381）+ STARK + FRI（具後量子安全性）
- `hpke` — RFC 9180 混合公開金鑰加密（Mode Base：DHKEM-X25519 + HKDF-SHA256 +
  ChaCha20-Poly1305）— ECH、MLS、Privacy Pass 背後的原語
- `sig` / `encrypt` — 用於舊版互通性的 RSA PKCS#1 v1.5 / PSS 簽章驗證與 RSA-OAEP 加密

### 權杖／憑證原語 {#token-credential-primitives}

- `jwt` — 支援 HS256/384/512 與 EdDSA 的 JSON Web Tokens（RFC 7519 + 7515）；拒絕
  `alg:none`，透過強型別 `JwtKey` 阻斷演算法混淆，並採用常數時間簽章比較
- `cose` — CBOR 物件簽章與加密（RFC 9052）；Sign1（EdDSA）+ Mac0（HS256/384/512）—
  WebAuthn 通行金鑰、CWT、mDoc 背後的格式
- `webauthn` — FIDO2 / WebAuthn Level 2 依賴方驗證（`types`、`cose_key`、`authenticator_data`、`attestation`、`register`、`authenticate`），支援 COSE 金鑰解碼、CBOR 證明剖析、`rpIdHash`/UP/UV/signCount 強制檢查與 Ed25519/ECDSA/RSA 斷言驗證
- `otp` — HOTP（RFC 4226）+ TOTP（RFC 6238）；採用拒絕取樣確保均勻分佈、±window
  防時鐘飄移驗證、otpauth:// 佈建 URI
- `password_hash` — 採用 PBKDF2-HMAC-SHA256 後端的 PHC 模組化格式；10 萬次迭代下限、常數時間驗證
- `token` — 由 CSPRNG 支援的工作階段／CSRF／OTP 權杖（URL 安全 Base64、十六進位、數字），具備 128 位元熵下限
- `merkle` — RFC 6962 CT 風格 Merkle 樹；含奇數葉節點提升的包含性證明（免於 CVE-2012-2459 攻擊）

`password_hash`、`otp` 與 `token` 皆透過由作業系統 CSPRNG 支援的
`core.random.secure`（`fill_secure` / `fill_secure_array`）取得全新鹽值、機密與隨機位元組。

### 識別、機密資訊與原則 {#identity-secrets-policy}

- [`spiffe`](/zh-tw/docs/stdlib/security/spiffe) — 工作負載識別
- [`secrets`](/zh-tw/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/zh-tw/docs/stdlib/security/labels) — 執行期標籤與流向比較
- [`regions`](/zh-tw/docs/stdlib/security/regions) — 基於區域的隔離
- [`capabilities`](/zh-tw/docs/stdlib/security/capabilities) — 權能限制與註解限制

## 從哪裡開始 {#where-to-start}

- **剛接觸密碼學？** 請先閱讀[概觀](/zh-tw/docs/stdlib/security/overview)了解架構脈絡與威脅模型，
  再依循您所需原語的快速入門指南。
- **正在建構 TLS / QUIC？** 您會用到 [`aead`](/zh-tw/docs/stdlib/security/aead)、
  [`kdf`](/zh-tw/docs/stdlib/security/kdf)、[`ecc`](/zh-tw/docs/stdlib/security/ecc)
  與 [`pq`](/zh-tw/docs/stdlib/security/pq)。大多數 TLS 運作皆在
  [`core.net.tls`](/zh-tw/docs/stdlib/net) 內部進行，該模組會使用這些作為底層原語。
- **正在處理 PII／受管制資料？** [`labels`](/zh-tw/docs/stdlib/security/labels)
  說明了執行期標籤及其限制。您的應用程式必須在日誌、回應與其他輸出邊界自行強制執行原則。
- **在 Kubernetes 中執行？** [`spiffe`](/zh-tw/docs/stdlib/security/spiffe)
  透過 SPIRE 提供工作負載識別；[`secrets`](/zh-tw/docs/stdlib/security/secrets)
  則為您提供 Vault / 雲端機密資訊存取。

## 相關指南 {#related-guides}

- [安全性實務指南](/zh-tw/docs/guides/security) —
  Verum 透過建構期保證防止的問題，以及需要程式設計師紀律維持的事項。
