---
sidebar_position: 15
title: "認証プリミティブ"
description: "JWT、COSE、TOTP/HOTP、パスワードハッシュ化（Argon2id および PBKDF2）、トークン生成、HPKE、および Merkle ツリー"
status: partial
status_detail: "Ring 5（domain）および Ring 5.5（サプライチェーン検証器）。core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}、sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}、tuf/{canonical, repository, role_verify}、および x509 サブモジュールにわたるインタプリタ適合性スイートが合格しています。ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/ja/docs/stdlib/security/auth-primitives"
---

# `core.security` 認証プリミティブ {#core-security-auth-primitives}

**Ring 5（`domain`）— 高レベルの認証、署名、パスワードハッシュ化、およびコミットメントプリミティブ**

低レベルの暗号プリミティブの上に構築された、高レベルの認証および認可プリミティブです。あらゆる Web サービス、モバイルアプリ、2FA フローでこれらのいずれかが利用されます。

## 概要 {#at-a-glance}

| モジュール | 形式 | 主な用途 |
| ------ | ------ | ----------- |
| `jwt` | JSON ベース | API ベアラートークン、OAuth/OIDC |
| `cose` | CBOR ベース | WebAuthn パスキー、CWT、mDoc |
| `otp` | 数字文字列 | 2FA / メール確認コード |
| `password_hash` | PHC 文字列 | ユーザーアカウントのパスワード保存 |
| `token` | テキスト/バイト列 | セッション ID、CSRF トークン、API キー |
| `hpke` | バイナリエンベロープ | ECH、MLS、Privacy Pass |
| `merkle` | ハッシュツリー | 透明性ログ、Sigstore、TUF |

## クイックスタート {#quick-start}

明示的なアルゴリズム許可リストを指定して、コンパクトな HS256 JWT に署名および検証します：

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### 署名 {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### 検証 {#verify}

`VerifyOptions` は 5 つの設定フィールド（`allowed_algorithms`、`expected_iss`、`expected_aud`、`now_unix`、`clock_skew_sec`）を公開しつつ、エルゴノミックなコンストラクタも備えています。`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)`（Unix エポック秒を `Int` として渡します）で構築し、必要に応じて `.with_iss(...)` や `.with_aud(...)` をチェーンしてください。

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

`verify_compact` を呼び出す前に検証鍵を選択する目的で `header.key_id()` や `header.algorithm()` を検査する必要がある場合は、`decode_header_only(&token)` を使用してください（未検証のヘッダをそのまま信頼してはなりません）。検証済みクレームには `parsed.claims()` でアクセスします。`MAX_JWT_TOKEN_BYTES`（64 KiB）を超えるトークンは、パース前に `JwtError.TokenTooLong` で拒否されます。

### サポートされているアルゴリズム {#supported-algorithms}

| ID | 種別 | 鍵 |
| -- | ---- | ---- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` は JOSE バリアント（`RS256`..`ES512`、`None`）も宣言しています。現在、`parse_header`（`verify_compact` と `decode_header_only` の両方で使用）は `"HS256"`、`"HS384"`、`"HS512"`、`"EdDSA"`、および `"none"` を認識し（`"none"` は `JwtError.AlgNone` で、未認識の `"RS256"`..`"ES512"` ヘッダは `JwtError.AlgorithmMismatch` で拒否）、一方 `sign_compact` は `None` および未実装の RSA/ECDSA バリアントを `JwtError.WrongKeyKind` で拒否します。

### セキュリティ姿勢 {#security-posture}

- **`"alg":"none"`** は無条件に拒否されます（`JwtError.AlgNone`）。
- **アルゴリズム混同攻撃**は型付きの `JwtKey` 列挙型によって防止されます — 非対称鍵が期待される箇所に HMAC シークレットを渡すことはできません。
- 検証時には **`allowed_algorithms`** の指定が必須です — ワイルドカードによるアルゴリズム受理は許可されません。
- **署名比較**には `constant_time_eq` を使用します。
- **クレーム検証** — Unix エポック `now_unix: Int` に対して設定可能な `clock_skew_sec` を用いた `exp` / `nbf` の検査、およびオプションの `iss` / `aud` 一致検査を行います。

## `cose` — CBOR オブジェクト署名 (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

WebAuthn パスキー、CWT（CBOR Web Token、RFC 8392）、mDoc モバイル運転免許証（ISO 18013-5）、および OAuth DPoP バインドトークンの基盤となる CBOR ベースの署名エンベロープです。`CoseHeaders` のフィールドは非公開であり、`CoseHeaders.new(alg)` でヘッダを構築し、`.with_kid(kid_bytes)` で任意の鍵 ID を付与します。

### Sign1（単一署名者） {#sign1-single-signer}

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

### Mac0（単一受信者 MAC） {#mac0-single-recipient-mac}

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

### ワイヤレイアウト {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

保護ヘッダ（`{1: alg, [4: kid]}`）は `core.encoding.cbor.encode_canonical` を通じてシリアライズされるため、CBOR マップキーの挿入順に関わらず検証側と署名側はバイト単位で同一の入力を参照します。

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### 生成と検証 {#generate-verify}

`totp` および `totp_verify` は Unix エポック秒を `UInt64` として受け取ります（`Instant.now()` ではありません）。`step_sec == 0` は `OtpError.InvalidStep` を返し、`totp_verify` は負のドリフトウィンドウや `MAX_TOTP_WINDOW`（`100` ステップ）を超えるウィンドウを拒否します。

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // 32 バイトの CSPRNG 共有シークレット（MIN_SECRET_BYTES = 20 以上にクランプ）
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // 30 秒ステップ、6 桁コード、HMAC-SHA-256（SHA-1 より推奨）
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // ±1 ステップのクロックドリフト許容範囲で検証（定数時間比較）
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### 登録用 QR {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator、Authy、FreeOTP、1Password は QR スキャン経由でこの URI を直接読み取れます。`OtpHash.Sha256` および `OtpHash.Sha512` と並んで、レガシーな認証アプリとの互換性のために `OtpHash.Sha1` も利用可能です。

## `password_hash` — PHC モジュラー形式 {#passwordhash-phc-modular-format}

`PasswordHasher` プロトコルは `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>` と `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>` を公開します。各 PHC 文字列はアルゴリズム識別子、検証済みパラメータ、ソルト、およびタグを保持し、検証時は定数時間でタグを比較します。

### Argon2id サポート {#argon2id-support}

RFC 7693 BLAKE2b を基盤とする純粋 Verum 製の RFC 9106 **Argon2id**（バージョン `0x13`）が `core.security.kdf.argon2` に実装されており、`core.security.password_hash` から再エクスポートされます（`Argon2idHasher`、`Argon2idProfile`、`Argon2idParams`、`params_from_profile`、`validate_params`、`ARGON2_OWASP_MIN_MEMORY_KIB`、`ARGON2_OWASP_MIN_TIME`）。任意のシークレット（ペッパー）および関連データを用いた生の鍵導出には、`core.security.kdf.argon2.derive_raw` を呼び出してください。

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive の既定値: 19,456 KiB、反復 2 回、レーン数 1、ソルト 16 B、タグ 32 B
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` は OWASP の下限値に対してプロファイルパラメータを検証し、16 バイトの CSPRNG ソルトと 32 バイトのタグを持つハッシャーを構築します。

| プロファイル | メモリ (KiB) | 反復回数 | 並列度 |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }`（または `Argon2idProfile.custom(memory_kib, iterations, parallelism)`）も同じ境界に対して検証されます。メモリ `12_288..=4_194_304` KiB、反復回数 `2..=2_147_483_647`、レーン数 `1..=64`、かつ `memory_kib >= 8 * parallelism` です。範囲外の値は `PasswordHashError.WeakParameters` を返します。`derive_raw` およびパラメータ定数の詳細については [`core.security.kdf`](/ja/docs/stdlib/security/kdf) を参照してください。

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

| 境界 | 制限値 | 範囲外時の動作 |
| ----- | ----- | -------------------- |
| 反復回数の下限 | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| 反復回数の上限 | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters`（PHC `verify` 時に強制；`pbkdf2_hmac_sha256` は `hash` 中の上限超過を `EncodingError` にマップ） |
| ソルトバイト長 | `>= 8`（既定値 `DEFAULT_SALT_BYTES = 16`） | `PasswordHashError.WeakParameters` |
| 出力バイト長 | `>= 16`（既定値 `DEFAULT_OUTPUT_BYTES = 32`） | `PasswordHashError.WeakParameters` |

`Argon2idHasher` と `Pbkdf2Sha256Hasher` は暗黙のダウングレードやアルゴリズム切り替えを決して行いません。異なるアルゴリズム識別子を持つ PHC 文字列は、セグメント数が一致する場合は `PasswordHashError.UnsupportedBackend` を返し、`$` セグメント数が異なる場合（Argon2id の `6` セグメント vs PBKDF2-SHA256 の `5` セグメント）は `PasswordHashError.MalformedHash` を返します。

## `token` — セッション / CSRF / 数値確認トークン {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// OWASP デフォルト — URL セーフ Base64、256 ビットエントロピー（32 バイト）
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 小文字の 16 進トークン（128 ビットエントロピー = 16 バイト）
let api_key = generate_hex(16);

// 一様な 10 進確認コード（剰余バイアスを排除するため棄却サンプリングを使用）
let email_code = generate_numeric(6);

// 定数時間比較
let ok = compare_tokens(&incoming, &stored_in_db);
```

すべてのコンストラクタは `core.random.secure`（CSPRNG）から乱数を取得します。`MIN_TOKEN_BYTES = 16` は短いバイト長要求を 128 ビットのエントロピー以上に切り上げます。`generate_numeric(digits)` は 32 ビット一様抽出に対して棄却サンプリングを行うため、すべての位置の各 10 進数字が剰余バイアスなく等確率で生成されます。

## `hpke` — ハイブリッド公開鍵暗号 (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

単一スイート実装 — あらゆるデプロイ環境がサポートする共通の HPKE プロファイルです。

| 役割 | ID | 値 |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

ECH（Encrypted ClientHello, TLS 1.3）、MLS メッセージング、Privacy Pass、および Oblivious DoH で使用されます。

### 送信側 {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 受信側 {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

シーケンス番号は単調増加し、ラップアラウンドは RFC 9180 §5.2 に準拠して致命的エラーとなります。AEAD の復号（open）失敗時に平文が露出することは決してありません。

## `merkle` — 二分 Merkle ツリー (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

各葉は元のバイト列と位置にコミットします。検証者は認証済みのルートとツリーサイズを用いて包含証明を検査します。

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

証明を送信するには `proof.into_siblings()` を呼び出します。戻り値には葉からルートへの順序で 32 バイトの SHA-256 兄弟ハッシュが含まれます。`InclusionProof.from_siblings(siblings)` で証明を再構築し、認証済みのルート、ツリーサイズ、葉インデックス、および元の葉バイト列に対して検証します。兄弟ハッシュが余分にある場合や欠落している場合は検証に失敗します。

追記専用ログ向けには、`core.security.transparency_log.consistency_proof` が履歴上のヘッドを含む 2 つのプレフィックスサイズ間の一貫性パスを生成します。`verify_consistency` は供給された両方のツリーヘッドに対してそのパスを検証し、不正なハッシュ長、空でないプレフィックスに対するルートの変化、および余分な兄弟を拒否します。各ヘッドの署名は、信頼する前に期待される運用者の鍵に対して検証してください。[RFC 9162, Merkle consistency proofs](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### ドメイン分離ハッシュ {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

先頭の `0x00` / `0x01` バイトにより、葉と内部ノード間での第 2 原像衝突を防止します（Halevi-Krawczyk 1997）。

Rekor v1 エントリでは、`core.security.sigstore.entry_id.RekorEntryId.parse` が任意の 16 文字の 16 進ツリー ID プレフィックスを伴う 64 文字の 16 進葉ハッシュを受け付けます。その `decode_body` メソッドは、葉ハッシュが一致した場合にデコード済みバイト列を返します。包含を確立するには、認証済みチェックポイントに対して監査パスを検証してください。

### 奇数葉の扱い {#odd-leaf-handling}

あるレベルのエントリ数が奇数個の場合、最後のエントリは変更されずに次のレベルへ昇格します — これは RFC 6962 に準拠しており、2 つの異なるツリーが同じルートにハッシュされてしまう Bitcoin 系の CVE-2012-2459 重複衝突を回避します。

## Sigstore レスポンス {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` は Fulcio v2 レスポンスを含むバイトスライスを受け取ります。埋め込み型または分離型 SCT バリアントの一方を受理し、各 PEM 証明書を供給された順序で DER として返します。分離型バリアントはデコードされた `signedCertificateTimestamp` バイト列も `scts_raw` に返します。埋め込みタイムスタンプは証明書内に留まります。パーサは 256 KiB 上限、UTF-8、重複 JSON キー、および各配列要素の PEM ブロックのラベルと個数を検査します。`P256PublicKey` は `into_bytes()` を通じて SEC 1 エンコーディングを提供します。Fulcio の公開鍵および所有証明（proof-of-possession）ヘルパーは、呼び出し側が P-256 鍵操作の失敗を伝播できるよう `Result` を返します。

`core.security.sigstore.rekor.parse_log_entry_response` は単一の Rekor v1 エントリを含むバイト列リストを受け取ります。デコードされた正確なボディに対して UUID を検査し、元の Base64 ボディと署名付きエントリタイムスタンプ（SET）を保持します。hashedrekord 0.0.1、intoto 0.0.2、および dsse 0.0.1 をデコードします。その他の種別およびバージョンは元の JSON を `EntryBody.Raw` に保持します。パースされたダイジェストは `algorithm()` および `hex()` を通じてアルゴリズムと 16 進文字列を提供します。`EntryBody` は `PartialEq` を実装しており、その `Raw` バリアントは保持された JSON を構造的に比較します。

`core.security.sigstore.rekor.verify_inclusion_proof` は証明のシャードローカルインデックスにおける帰属を検査します。エントリは署名された仮想ログインデックスも保持しています。結果を署名済みログの証拠として利用するには、チェックポイントと SET を認証してください。

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)` は認証済みシャードメタデータから Rekor チェックポイントを構築します。シャード化されていないログは 0 から始まります。1000 から始まるシャード内の位置 2 における証明は、インデックス 1002 の署名済みエントリと対でなければなりません。検証器は同一のログ・ツリーサイズ・ルートを要求し、署名済みエントリタイムスタンプを検証し、Merkle パスを再計算します。不正なハッシュや表現不能なインデックス範囲は `None` を返します。

`IdentityMatcher.matches(subject)` は完全一致サブジェクト、glob、またはドメインをテストします。glob の `?` は 1 つの Unicode スカラーに一致します。ドメインは HTTP または HTTPS サブジェクト URI のホスト、あるいはメールサブジェクトのドメインに一致します。URL のユーザー情報、パス、クエリ、フラグメントはホストの提供元にはなりません。Fulcio の現行 OIDC 発行者拡張は 1 つの DER UTF8String をエンコードします。証明書がレガシーの発行者拡張も保持している場合、双方のテキストが一致しなければなりません。

検証器の入力は `ExpectedIdentity.new(issuer, matcher)` および `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)` で作成します。`RekorClientConfig.new(base_url, public_key, log_id_hex)` は呼び出し側の信頼済みメタデータから P-256 鍵とログ識別子を受け取り、32 バイトの識別子エンコーディングを検査します。ログ ID と SET は記録された正確なバイト列を使用します。

パースされた `X509Certificate` は不変スライスを通じて元のバイト列を公開します。`der_bytes()` は証明書全体を、`tbs_der_bytes()` は発行者が署名した完全な DER エンコード済み TBSCertificate を、`signature_bytes()` は BIT STRING の未使用ビット数以降の署名オクテット列を返します。各スライスは元の証明書を借用します。検証器は証明書を再エンコードすることなく元のバイト列を比較またはハッシュできます。

`validate_chain` は最初にエンドエンティティ証明書を受け取り、その後に任意の中間証明書と（省略可能な）トラストアンカーが続きます。空のパス、またはトラストアンカーのみを含むパスは `ChainError.EmptyChain` を返します。`TrustStore.contains` はエンコードされたサブジェクト名と公開鍵を比較します。未知の発行者、有効期間前のリーフ、および期限切れのリーフはそれぞれ異なるエラーを生成します。

DNS 名制約は証明書内の許可済み（permitted）および除外済み（excluded）`GeneralSubtrees` フィールドを使用します。照合は ASCII 大文字・小文字を区別せず、ラベル境界を尊重します。除外されたサブツリーはその子孫も除外します。Ed25519 証明書署名は、外部ライブラリや別個のホスト組み込み関数を必要とせず、`core.security.ecc.ed25519` の純粋 Verum 実装の RFC 8032（厳密な正規エンコーディングおよび小位数チェックを備えた ref10 スタイルの GF(2^255 − 19) 算術）を通じて直接検証されます。

## 関連資料 {#further-reading}

- [`hash`](/ja/docs/stdlib/hash) — 基盤となる SHA / CRC / 非暗号フィンガープリントプリミティブ。
- [`ecc`](/ja/docs/stdlib/security/ecc) — これらのプリミティブが基盤とする Ed25519 / X25519 / P-256 曲線。
- [encoding/cbor](/ja/docs/stdlib/encoding) + [encoding/jcs](/ja/docs/stdlib/encoding) — COSE + JCS 署名付き JSON が動作するシリアライズ層。
