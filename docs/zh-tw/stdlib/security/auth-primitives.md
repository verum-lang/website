---
sidebar_position: 15
title: "驗證原語"
description: "JWT、COSE、TOTP/HOTP、密碼雜湊（Argon2id 與 PBKDF2）、權杖產生、HPKE 與 Merkle 樹"
status: partial
status_detail: "Ring 5（領域層）與 Ring 5.5（供應鏈驗證器）。直譯器一致性測試套件已全面通過 core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}、sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}、tuf/{canonical, repository, role_verify} 與 x509 子模組；原生 AOT 對等性另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/zh-tw/docs/stdlib/security/auth-primitives"
---

# `core.security` 驗證原語 {#core-security-auth-primitives}

**Ring 5（`domain`）— 高階驗證、簽章、密碼雜湊與承諾原語**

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

## 快速入門 {#quick-start}

透過明確的演算法允許清單簽署並驗證精簡型 HS256 JWT：

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Tokens（RFC 7519 + 7515） {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### 簽章 {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### 驗證 {#verify}

`VerifyOptions` 公開揭露其五個設定欄位（`allowed_algorithms`、`expected_iss`、`expected_aud`、`now_unix`、`clock_skew_sec`），並同時提供便利的建構函式：可透過 `VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` 建構（以 `Int` 傳入 Unix 紀元秒數），並視需要鏈式呼叫 `.with_iss(...)` 與 `.with_aud(...)`：

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

若在呼叫 `verify_compact` 前需要檢視 `header.key_id()` 或 `header.algorithm()` 以選擇驗證金鑰，請使用 `decode_header_only(&token)`（切勿信任未經紀要驗證的標頭）。可透過 `parsed.claims()` 讀取已驗證的宣告（claims）。超過 `MAX_JWT_TOKEN_BYTES`（64 KiB）的權杖會在剖析前即回傳 `JwtError.TokenTooLong` 遭拒。

### 支援演算法 {#supported-algorithms}

| ID | 種類 | 金鑰 |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` 亦宣告了 JOSE 變體（`RS256`..`ES512`、`None`）；目前 `parse_header`（同時供 `verify_compact` 與 `decode_header_only` 使用）可辨識 `"HS256"`、`"HS384"`、`"HS512"`、`"EdDSA"` 與 `"none"`（會以 `JwtError.AlgNone` 拒絕 `"none"`，並以 `JwtError.AlgorithmMismatch` 拒絕未受辨識的 `"RS256"`..`"ES512"` 標頭），而 `sign_compact` 則會以 `JwtError.WrongKeyKind` 拒絕 `None` 以及尚未實作的 RSA/ECDSA 變體。

### 安全性態勢 {#security-posture}

- **無條件拒絕 `"alg":"none"`**（`JwtError.AlgNone`）。
- **透過具型別 `JwtKey` 列舉阻絕演算法混淆**——HMAC 密鑰無法傳入預期非對稱金鑰的位置。
- **驗證時強制指定 `allowed_algorithms`**——不允許萬用字元式的演算法接受行為。
- **經由 `constant_time_eq` 進行簽章比對**。
- **宣告強制檢查**——針對 Unix 紀元 `now_unix: Int` 搭配可設定的 `clock_skew_sec` 檢查 `exp` / `nbf`，外加選用的 `iss` / `aud` 相等性檢查。

## `cose` — CBOR 物件簽章（RFC 9052） {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

用於 WebAuthn 通行金鑰、CWT（CBOR Web Token，RFC 8392）、mDoc 行動駕照（ISO 18013-5）與 OAuth DPoP 繫結權杖背後的 CBOR 簽章封套。`CoseHeaders` 的欄位為私有；請透過 `CoseHeaders.new(alg)` 建構標頭，並以 `.with_kid(kid_bytes)` 附加選用的金鑰 ID。

### Sign1（單一簽章者） {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0（單一接收者 MAC） {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### 線路佈局 {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

受保護標頭（`{1: alg, [4: kid]}`）透過 `core.encoding.cbor.encode_canonical` 進行序列化，因此無論 CBOR 映射鍵的插入順序為何，驗證者與簽章者見到的輸入位元組都完全一致。

## `otp` — HOTP + TOTP（RFC 4226 / 6238） {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### 產生與驗證 {#generate-verify}

`totp` 與 `totp_verify` 以 `UInt64` 接收 Unix 紀元秒數（而非 `Instant.now()`）。`step_sec == 0` 會回傳 `OtpError.InvalidStep`，而 `totp_verify` 會拒絕負值偏移視窗或超過 `MAX_TOTP_WINDOW`（`100` 步）的視窗。

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32 位元組 CSPRNG 共享密鑰（會夾限至 >= MIN_SECRET_BYTES = 20）
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30 秒步階、6 位數代碼、HMAC-SHA-256（建議優先於 SHA-1）
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // 以 ±1 步時鐘偏移容忍度進行驗證（常數時間比較）
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### 註冊 QR 碼 {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator、Authy、FreeOTP 與 1Password 皆可透過 QR 掃描直接使用此 URI。除了 `OtpHash.Sha256` 與 `OtpHash.Sha512` 之外，亦提供 `OtpHash.Sha1` 以相容舊版驗證器。

## `password_hash` — PHC 模組化格式 {#passwordhash-phc-modular-format}

`PasswordHasher` 協定公開了 `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>` 與 `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`。每個 PHC 字串都攜帶其演算法識別碼、經驗證的參數、鹽值（salt）與標籤（tag），且驗證時會以常數時間比對標籤。

### Argon2id 支援 {#argon2id-support}

以純 Verum 實作、並由 RFC 7693 BLAKE2b 支撐的 RFC 9106 **Argon2id**（版本 `0x13`）位於 `core.security.kdf.argon2`，並由 `core.security.password_hash` 重新匯出（`Argon2idHasher`、`Argon2idProfile`、`Argon2idParams`、`params_from_profile`、`validate_params`、`ARGON2_OWASP_MIN_MEMORY_KIB`、`ARGON2_OWASP_MIN_TIME`）。若需使用選用密鑰（pepper）與關聯資料進行原始金鑰衍生，請呼叫 `core.security.kdf.argon2.derive_raw`。

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive 預設值：19,456 KiB、2 次疊代、1 條通道、16 B 鹽值、32 B 標籤
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` 會依據 OWASP 最低標準驗證設定檔參數，並建構帶有 16 位元組 CSPRNG 鹽值與 32 位元組標籤的雜湊器：

| 設定檔 | 記憶體 (KiB) | 疊代次數 | 並行度 |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }`（或 `Argon2idProfile.custom(memory_kib, iterations, parallelism)`）同樣會依相同界限進行驗證：記憶體 `12_288..=4_194_304` KiB、疊代次數 `2..=2_147_483_647`、通道數 `1..=64`，且 `memory_kib >= 8 * parallelism`。超出範圍的值會回傳 `PasswordHashError.WeakParameters`。關於 `derive_raw` 與完整參數常數，請參閱 [`core.security.kdf`](/zh-tw/docs/stdlib/security/kdf)。

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| 界限 | 限制 | 超出範圍時的行為 |
| ----- | ----- | -------------------- |
| 疊代次數下限 | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| 疊代次數上限 | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters`（於 PHC `verify` 期間強制檢查；`pbkdf2_hmac_sha256` 在 `hash` 期間會將違反上限映射為 `EncodingError`） |
| 鹽值位元組數 | `>= 8`（預設 `DEFAULT_SALT_BYTES = 16`） | `PasswordHashError.WeakParameters` |
| 輸出位元組數 | `>= 16`（預設 `DEFAULT_OUTPUT_BYTES = 32`） | `PasswordHashError.WeakParameters` |

`Argon2idHasher` 與 `Pbkdf2Sha256Hasher` 絕不會靜默降級或切換演算法：帶有不同演算法識別碼的 PHC 字串在區段數相符時會回傳 `PasswordHashError.UnsupportedBackend`，若 `$` 區段數不同則會回傳 `PasswordHashError.MalformedHash`（Argon2id 為 `6` 個區段，PBKDF2-SHA256 為 `5` 個區段）。

## `token` — 工作階段／CSRF／數字驗證權杖 {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// OWASP 預設值 — URL 安全 Base64，256 位元熵值（32 位元組）
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 小寫十六進位權杖（128 位元熵值 = 16 位元組）
let api_key = generate_hex(16);

// 均勻分布的十進位驗證碼（採用拒絕採樣以消除模數偏差）
let email_code = generate_numeric(6);

// 常數時間比對
let ok = compare_tokens(&incoming, &stored_in_db);
```

所有建構函式皆取自 `core.random.secure`（CSPRNG）。`MIN_TOKEN_BYTES = 16` 會將較短的位元組長度請求夾限提高至至少 128 位元熵值。`generate_numeric(digits)` 會對 32 位元均勻隨機取樣進行拒絕採樣，因此每個位置上的每個十進位數字出現機率皆完全相等，沒有模數偏差。

## `hpke` — 混合式公開金鑰加密（RFC 9180） {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

單一套件實作 —— 每個部署環境皆支援的通用 HPKE 設定檔：

| 角色 | ID | 值 |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| 模式 | `0` | Base |

廣泛用於 ECH（Encrypted ClientHello，TLS 1.3）、MLS 訊息傳遞、Privacy Pass 與 Oblivious DoH。

### 傳送端 {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 接收端 {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

序號會單調遞增；依 RFC 9180 §5.2 規定，發生繞回（wrap-around）屬於致命錯誤。若 AEAD 解密開啟失敗，絕不會暴露明文。

## `merkle` — 二元 Merkle 樹（RFC 6962 §2.1） {#merkle-binary-merkle-tree-rfc-6962-2-1}

每個葉節點皆對其原始位元組與位置作出承諾。驗證者使用經認證的樹根（root）與樹大小來檢查包含性證明（inclusion proof）。

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

若要傳輸證明，請呼叫 `proof.into_siblings()`。結果包含依葉節點到樹根順序排列的 32 位元組 SHA-256 兄弟雜湊值。可使用 `InclusionProof.from_siblings(siblings)` 重建證明，並針對經認證的樹根、樹大小、葉節點索引與原始葉節點位元組進行驗證。多餘或缺少兄弟節點皆會導致驗證失敗。

針對僅限附加（append-only）的日誌，`core.security.transparency_log.consistency_proof` 可產生兩個前綴大小（包含歷史樹頭）之間的路徑。`verify_consistency` 會針對所提供的兩個樹頭檢查該路徑。它會拒絕格式錯誤的雜湊長度、非空前綴下變更的樹根以及多餘的兄弟節點。信任樹頭之前，請務必使用預期的維運者金鑰驗證每個樹頭的簽章。[RFC 9162，Merkle 一致性證明](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### 網域分隔雜湊 {#domain-separated-hashing}

```text
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

`0x00` / `0x01` 前綴位元組可防止葉節點與內部節點之間的次原像碰撞（second-preimage collision，Halevi-Krawczyk 1997）。

針對 Rekor v1 項目，`core.security.sigstore.entry_id.RekorEntryId.parse` 接受 64 字元十六進位葉雜湊，並可選附 16 字元十六進位樹 ID 前綴。其 `decode_body` 方法會在葉雜湊相符時回傳解碼後的位元組。若要確立包含性，請針對已認證的檢查點驗證稽核路徑。

### 奇數葉節點處理 {#odd-leaf-handling}

當某一層擁有奇數個項目時，最後一個項目會原封不動地晉升至下一層——此行為符合 RFC 6962，並避免 Bitcoin 系列 CVE-2012-2459 的複製碰撞漏洞（該漏洞會讓兩棵不同的樹雜湊出相同的樹根）。

## Sigstore 回應 {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` 接收包含 Fulcio v2 回應的位元組切片。它接受內嵌或分離（detached）SCT 變體之一，並依提供的順序將每個 PEM 憑證以 DER 格式回傳。分離變體亦會在 `scts_raw` 中回傳解碼後的 `signedCertificateTimestamp` 位元組；內嵌時間戳記則保留於憑證內。剖析器會檢查 256 KiB 限制、UTF-8、重複 JSON 鍵以及每個陣列元素中 PEM 區塊的標籤與數量。`P256PublicKey` 透過 `into_bytes()` 提供其 SEC 1 編碼。Fulcio 公開金鑰與持有證明（proof-of-possession）輔助函式會回傳 `Result`，讓呼叫端可傳播 P-256 金鑰操作失敗。

`core.security.sigstore.rekor.parse_log_entry_response` 接收包含單一 Rekor v1 項目的位元組串列。它會比對 UUID 與精確的解碼主體，並保留原始 Base64 主體及已簽章的項目時間戳記（SET）。它可解碼 hashedrekord 0.0.1、intoto 0.0.2 與 dsse 0.0.1；其他種類與版本則將原始 JSON 保留於 `EntryBody.Raw`。已剖析的摘要透過 `algorithm()` 與 `hex()` 提供其演算法與十六進位字串。`EntryBody` 實作 `PartialEq`，其 `Raw` 變體會結構化比較保留的 JSON。

`core.security.sigstore.rekor.verify_inclusion_proof` 會在證明的分片區域（shard-local）索引處檢查成員資格。該項目亦攜帶其已簽章的虛擬日誌索引。請認證檢查點與 SET，以將結果作為已簽章的日誌證據使用。

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)` 從經認證的分片中繼資料建構 Rekor 檢查點。未分片的日誌從零開始。在從 1000 開始的分片中位於位置 2 的證明，必須搭配索引 1002 的已簽章項目。驗證者會要求相同的日誌、樹大小與樹根，驗證已簽章的項目時間戳記，並重新計算 Merkle 路徑。無效的雜湊與無法表示的索引範圍會回傳 `None`。

`IdentityMatcher.matches(subject)` 測試精確主體、glob 或網域。glob 中的 `?` 比對一個 Unicode 純量值。網域會比對 HTTP 或 HTTPS 主體 URI 的主機，或電子郵件主體的網域。URL 使用者資訊、路徑、查詢與片段不會作為主機來源。Fulcio 目前的 OIDC 核發者擴充欄位編碼為單一 DER UTF8String；當憑證同時攜帶舊版核發者擴充欄位時，兩者的文字必須一致。

可使用 `ExpectedIdentity.new(issuer, matcher)` 與 `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)` 建立驗證器輸入。`RekorClientConfig.new(base_url, public_key, log_id_hex)` 從呼叫端信任的中繼資料取得 P-256 金鑰與日誌識別碼，並檢查 32 位元組識別碼編碼。日誌 ID 與 SET 會使用精確記錄的位元組。

已剖析的 `X509Certificate` 透過不可變切片公開原始位元組：`der_bytes()` 回傳完整憑證、`tbs_der_bytes()` 回傳核發者簽章的完整 DER 編碼 TBSCertificate，而 `signature_bytes()` 則回傳 BIT STRING 未使用位元計數之後的簽章八位元組。每個切片皆借用自該憑證。驗證者可直接比較或雜湊原始位元組，無需重新編碼憑證。

`validate_chain` 依序接收終端實體憑證、任意中繼憑證以及選用的信任錨（trust anchor）。空路徑或僅含信任錨的路徑會回傳 `ChainError.EmptyChain`。`TrustStore.contains` 會比較編碼後的主體名稱與公開金鑰。未知核發者、尚未生效的葉憑證以及已過期的葉憑證各自產生不同的錯誤。

DNS 名稱約束使用憑證中的允許與排除 `GeneralSubtrees` 欄位。比對不區分 ASCII 大小寫且遵守標籤邊界。被排除的子樹亦會一併排除其後代。Ed25519 憑證簽章直接透過 `core.security.ecc.ed25519` 中的純 Verum RFC 8032 實作（ref10 風格的 GF(2^255 − 19) 算術，搭配嚴格的標準編碼與小階檢查）進行驗證，無須依賴任何外部程式庫或獨立主機內建函式。

## 延伸閱讀 {#further-reading}

- [`hash`](/zh-tw/docs/stdlib/hash) — 底層 SHA / CRC / 非密碼學指紋原語。
- [`ecc`](/zh-tw/docs/stdlib/security/ecc) — 這些原語所依賴的 Ed25519 / X25519 / P-256 曲線。
- [encoding/cbor](/zh-tw/docs/stdlib/encoding) + [encoding/jcs](/zh-tw/docs/stdlib/encoding) — 供 COSE + JCS 簽章 JSON 執行的序列化層。
