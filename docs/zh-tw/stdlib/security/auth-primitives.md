---
title: "驗證原語"
description: "JWT、COSE、TOTP/HOTP、密碼雜湊、權杖產生與 Merkle 樹"
locale: "zh-tw"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/zh-tw/docs/stdlib/security/auth-primitives"
---

# `core.security` 驗證原語 {#core-security-auth-primitives}

建構於底層密碼學之上的高階驗證與授權原語。每個 Web 服務、行動應用程式與雙因素驗證（2FA）流程都會用到其中一項。

## 一覽表 {#at-a-glance}

| 模組 | 格式 | 典型用途 |
| ------ | ------ | ----------- |
| `jwt` | 基於 JSON | API Bearer 權杖、OAuth/OIDC |
| `cose` | 基於 CBOR | WebAuthn 通行金鑰、CWT、mDoc |
| `otp` | 數字字串 | 2FA / 電子郵件驗證碼 |
| `password_hash` | PHC 字串 | 使用者帳號密碼儲存 |
| `token` | 文字／位元組 | 工作階段 ID、CSRF 權杖、API 金鑰 |
| `hpke` | 二進位封套 | ECH、MLS、Privacy Pass |
| `merkle` | 雜湊樹 | 透明度日誌、Sigstore、TUF |

## `jwt` — JSON Web Tokens（RFC 7519 + 7515） {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### 簽章 {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### 驗證 {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### 支援的演算法 {#supported-algorithms}

| ID | 種類 | 金鑰 |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### 安全性態勢 {#security-posture}

- **`"alg":"none"`** 無條件拒絕（無法重新啟用 CVE-2015-2951 繞過漏洞）。
- **演算法混淆** 由強型別 `JwtKey` 列舉阻斷 — 需要非對稱金鑰的位置無法傳入 HMAC 機密。
- **`allowed_algorithms`** 在驗證時為必填 — 不提供「接受權杖自行宣稱的任何演算法」之萬用態勢。
- **簽章比較** 透過 `constant_time_eq` 執行。
- **宣告（Claim）強制檢查** — `exp` / `nbf` 支援可設定的時鐘偏差容許量，`iss` / `aud` 支援選用的相等性檢查。

## `cose` — CBOR 物件簽章（RFC 9052） {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

基於 CBOR 的簽章封套，支撐 WebAuthn 通行金鑰、CWT（CBOR Web Token，RFC 8392）、mDoc 行動駕照（ISO 18013-5）以及 OAuth DPoP 繫結權杖。

### Sign1（單一簽署者） {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// 在對等端進行驗證。
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0（單一接收者 MAC） {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### 連線傳輸格式 {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

受保護標頭（{1: alg, [4: kid]}）透過 `cbor.encode_canonical` 序列化，使驗證者與簽署者無論 CBOR 映射鍵的插入順序為何，皆能看到逐位元組完全一致的輸入。

## `otp` — HOTP + TOTP（RFC 4226 / 6238） {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### 產生與驗證 {#generate-verify}

```verum
// 32 位元組共用機密。
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// 經典 30 秒步階、6 位數字、SHA-256（建議優先於 SHA-1 使用）。
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// 以 ±1 步階的時鐘飄移容許量進行驗證。
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

驗證使用 `constant_time_eq` — 錯誤驗證碼與正確驗證碼的執行時間無法區分。

### 註冊用 QR 碼 {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password 可透過掃描 QR 碼直接讀取此 URI。

### 數字均勻性 {#digit-uniformity}

`generate_numeric(digits)` 對 32 位元均勻隨機抽樣採用拒絕取樣法以消除模數偏差（modulo-bias）— 即使對於非 10 的冪次之字母表，每個位置上的每個數字都具有完全相等的出現機率。

## `password_hash` — PHC 模組化格式 {#passwordhash-phc-modular-format}

`PasswordHasher` 協定暴露 `hash` 與 `verify`。請明確選擇實作。PHC 字串儲存演算法識別碼、參數、鹽值與驗證標籤。

### Argon2id 支援狀態 {#argon2id-support}

**Verum 無法產生或驗證 Argon2id 雜湊。** 程式庫雖有暴露 `Argon2idHasher` 並驗證其組態，但衍生函式對有效輸入一律回傳 `PasswordHashError.UnsupportedBackend`。因此建構雜湊器或驗證設定檔並不代表衍生演算法可用，請將該錯誤視為不支援的操作。密碼不符時則會回傳 `Result.Ok(false)`。

`Argon2idHasher.from_profile` 會驗證下列參數。

| 設定檔 | 記憶體 (KiB) | 迭代次數 | 平行度 |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

`Custom` 設定檔接受 `memory_kib`、`iterations` 與 `parallelism`。驗證器接受 12,288 至 4,194,304 KiB 的記憶體、2 至 2,147,483,647 次迭代，以及 1 至 64 個通道（lanes）。記憶體也必須達到每個通道至少 8 KiB。超出範圍的值會產生 `PasswordHashError.WeakParameters`。格式錯誤的 PHC 字串則可能在執行衍生之前於剖析階段即失敗。

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| 邊界 | 下限／上限 | 超界時動作 |
| ----- | ----- | ------------ |
| 迭代次數下限 | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| 鹽值位元組數 | 8 | `WeakParameters` |
| 輸出位元組數 | 16 | `WeakParameters` |
| 迭代次數上限 | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

明確選用 `Pbkdf2Sha256Hasher` 即會使用 PBKDF2 實作。Argon2id 操作在發生錯誤時絕不會自動切換演算法。

任何低於下限的組態都會在雜湊時遭到拒絕 — 不會靜默降級回退。PHC 字串本身攜帶所有參數，因此驗證階段不需要透過旁路通道得知雜湊器原本的組態。

## `token` — 工作階段／CSRF／OTP 權杖 {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// OWASP 預設值 — URL 安全 Base64，256 位元熵。
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 十六進位格式在日誌中較友善。
let api_key = token.generate_hex(16);

// 以與前導位元組相符數量無關的時間執行驗證檢查。
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

所有建構函式皆透過 `fill_secure`（CSPRNG）運作；不具備弱 PRNG 回退機制。`MIN_TOKEN_BYTES = 16` 會將任何誤傳的過短權杖請求鉗制（clamp）至至少 128 位元熵。

## `hpke` — 混合公開金鑰加密（RFC 9180） {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

單一密碼套件實作 — 所有部署環境皆支援的通用 HPKE 設定檔：

| 角色 | ID | 值 |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

用於 ECH（Encrypted ClientHello，TLS 1.3）、MLS 訊息傳遞、Privacy Pass 與 Oblivious DoH。

### 傳送端 {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 接收端 {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

序號會單調遞增；依據 RFC 9180 §5.2，發生溢位回繞（wrap-around）即為致命錯誤。AEAD 開啟失敗時絕不會暴露明文。

## `merkle` — 二元 Merkle 樹（RFC 6962 §2.1） {#merkle-binary-merkle-tree-rfc-6962-2-1}

每個葉節點皆對其原始位元組與位置進行承諾（commit）。驗證者使用已驗證的根雜湊與樹大小來檢查包含性證明。

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

若要傳輸證明，請呼叫 `proof.into_siblings()`。結果包含依葉節點至根節點順序排列的 32 位元組 SHA-256 兄弟雜湊值。請使用 `InclusionProof.from_siblings(siblings)` 重建證明，並針對已驗證的根雜湊、樹大小、葉節點索引與原始葉節點位元組進行驗證。多餘或缺少兄弟節點皆會導致驗證失敗。

對於僅附加日誌，由 `core.security.transparency_log.consistency_proof` 產生兩個前綴大小（包含歷史樹頭）之間的路徑。`verify_consistency` 會針對所提供的兩個樹頭檢查該路徑，並拒絕格式錯誤的雜湊長度、非空前綴卻改變的根雜湊，以及多餘的兄弟節點。信任樹頭之前，請先依據預期的營運商金鑰驗證每個樹頭的簽章。[RFC 9162，Merkle 一致性證明](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### 網域分離雜湊 {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

0x00 與 0x01 前綴位元組可防止葉節點與內部節點之間的第二原像碰撞（Halevi-Krawczyk 1997）。

針對 Rekor v1 項目，`core.security.sigstore.entry_id.RekorEntryId.parse` 接受 64 字元的十六進位葉節點雜湊，並可選配 16 字元的十六進位樹 ID 前綴。其 `decode_body` 方法會在葉節點雜湊相符時回傳已解碼的位元組。若要確立包含性，請針對已驗證的檢查點驗證稽核路徑。

### 奇數葉節點處理 {#odd-leaf-handling}

當某一層的項目數為奇數時，最後一個項目會原封不動地提升至下一層 — 此作法符合 RFC 6962，並可避免比特幣家族的 CVE-2012-2459 複製碰撞（兩棵不同的樹可能雜湊出相同的根雜湊）。

## Sigstore 回應 {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` 接收包含 Fulcio v2 回應的位元組切片。它接受單一內嵌（embedded）或分離（detached）的 SCT 變體，並依傳入順序將每張 PEM 憑證作為 DER 回傳。分離變體亦會在 `scts_raw` 中回傳已解碼的 `signedCertificateTimestamp` 位元組；內嵌時間戳記則保留於憑證內。剖析器會檢查 256 KiB 上限、UTF-8 編碼、重複的 JSON 鍵，以及每個陣列元素中 PEM 區塊的標籤與數量。`P256PublicKey` 透過 `into_bytes()` 提供其 SEC 1 編碼。Fulcio 公開金鑰與持有證明（proof-of-possession）輔助函式會回傳 `Result`，以便呼叫端傳遞 P-256 金鑰操作失敗。

`core.security.sigstore.rekor.parse_log_entry_response` 接收包含單一 Rekor v1 項目的位元組列表。它會依據精確解碼的本體檢查 UUID，並保留原始 Base64 本體與已簽署項目時間戳記（SET）。它可解碼 hashedrekord 0.0.1、intoto 0.0.2 與 dsse 0.0.1；其他種類與版本則將原始 JSON 保留於 `EntryBody.Raw` 中。已剖析的摘要透過 `algorithm()` 與 `hex()` 提供其演算法與十六進位字串。`EntryBody` 實作了 `PartialEq`，其 `Raw` 變體以結構化方式比較保留的 JSON。

`core.security.sigstore.rekor.verify_inclusion_proof` 會檢查證明於分片本機索引（shard-local index）處的成員資格。該項目亦攜帶其已簽署的虛擬日誌索引。請驗證檢查點與 SET，以將該結果作為已簽署的日誌證據使用。

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)` 會從已驗證的分片中繼資料建構 Rekor 檢查點。未分片的日誌從零開始。在起始索引為 1000 的分片中位於位置 2 的證明，必須對應索引 1002 的已簽署項目。驗證器要求相同的日誌、樹大小與根雜湊，驗證已簽署項目時間戳記，並重新計算 Merkle 路徑。無效的雜湊與不可表示的索引範圍會回傳 `None`。

`IdentityMatcher.matches(subject)` 會測試精確主體、glob 或網域。glob 中的 `?` 會比對單一 Unicode 純量值。網域會比對 HTTP 或 HTTPS 主體 URI 的主機名稱，或電子郵件主體的網域。URL 的使用者資訊、路徑、查詢字串與片段不會作為主機名稱。Fulcio 目前的 OIDC 簽發者擴充欄位編碼為單一 DER UTF8String；當憑證同時攜帶舊版簽發者擴充欄位時，兩者的文字必須一致。

請使用 `ExpectedIdentity.new(issuer, matcher)` 與 `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)` 建立驗證器輸入。`RekorClientConfig.new(base_url, public_key, log_id_hex)` 會從呼叫端的受信任中繼資料取得 P-256 金鑰與日誌識別碼，並檢查 32 位元組識別碼編碼。日誌 ID 與 SET 皆使用精確記錄的位元組。

已剖析的 `X509Certificate` 透過不可變切片暴露原始位元組：`der_bytes()` 回傳整張憑證，`tbs_der_bytes()` 回傳簽發者簽署的完整 DER 編碼 TBSCertificate，而 `signature_bytes()` 則回傳 BIT STRING 未使用位元計數之後的簽章位元組。每個切片皆借用自其憑證，驗證器無需重新編碼憑證即可比較或雜湊原始位元組。

`validate_chain` 的參數依序為終端實體憑證、任何中繼憑證，以及選用的信任錨點。空路徑或僅含信任錨點的路徑會回傳 `ChainError.EmptyChain`。`TrustStore.contains` 會比較已編碼的主體名稱與公開金鑰。未知的簽發者、尚未進入有效期的葉憑證與已過期的葉憑證會產生各自獨立的錯誤。

DNS 名稱限制（name constraints）使用憑證中的允許與排除 `GeneralSubtrees` 欄位。比對採 ASCII 不區分大小寫並遵守標籤邊界；被排除的子樹亦會排除其後代。Ed25519 憑證簽章直接透過 `core.security.ecc.ed25519` 中的純 Verum RFC 8032 實作進行驗證（採用 ref10 風格的 GF(2^255 − 19) 算術，搭配嚴格的正準編碼與小階檢查），無需任何外部程式庫或獨立的宿主內建函式。

## 延伸閱讀 {#further-reading}

- [`hash`](/zh-tw/docs/stdlib/hash) — 底層 SHA / CRC / 非密碼學指紋原語。
- [`ecc`](/zh-tw/docs/stdlib/security/ecc) — 這些原語所建構於其上的 Ed25519 / X25519 / P-256 曲線。
- [encoding/cbor](/zh-tw/docs/stdlib/encoding) + [encoding/jcs](/zh-tw/docs/stdlib/encoding) — COSE 與 JCS 簽署 JSON 所採用的序列化層。
