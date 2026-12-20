---
title: "認証プリミティブ"
description: "JWT、COSE、TOTP/HOTP、パスワードハッシュ化、トークン生成、Merkle ツリー"
locale: "ja"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/ja/docs/stdlib/security/auth-primitives"
---

# `core.security` 認証プリミティブ {#core-security-auth-primitives}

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

## `jwt` — JSON Web Tokens (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### 署名 {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### 検証 {#verify}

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

### サポートされているアルゴリズム {#supported-algorithms}

| ID | 種別 | 鍵 |
| -- | ---- | --- |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### セキュリティ態勢 {#security-posture}

- **`"alg":"none"`** は無条件で拒否されます（CVE-2015-2951 バイパスを再度有効化することはできません）。
- **アルゴリズム混同（Algorithm confusion）** は型付きの `JwtKey` 列挙型によってブロックされます — 非対称鍵が期待される箇所に HMAC シークレットを渡すことはできません。
- **`allowed_algorithms`** は検証時に必須です — 「トークンが主張するものを何でも受け入れる」ワイルドカードは許可されません。
- **署名比較** は `constant_time_eq` を介して行われます。
- **クレームの強制** — 設定可能なクロック・スキューを伴う `exp` / `nbf`、およびオプションの `iss` / `aud` 等価チェックを行います。

## `cose` — CBOR オブジェクト署名 (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

WebAuthn パスキー、CWT（CBOR Web Token、RFC 8392）、mDoc モバイル運転免許証（ISO 18013-5）、および OAuth DPoP バインドトークンの背後にある CBOR ベースの署名エンベロープです。

### Sign1（単一署名者） {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// ピア側で検証します。
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0（単一受信者 MAC） {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### ワイヤレイアウト {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

保護ヘッダ（{1: alg, [4: kid]}）は `cbor.encode_canonical` を介してシリアライズされるため、CBOR マップキーの挿入順序に関係なく、検証者と署名者はバイト単位で同一の入力を参照します。

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### 生成と検証 {#generate-verify}

```verum
// 32バイトの共有シークレット。
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// 標準的な30秒ステップ、6桁コード、SHA-256（SHA-1 より推奨）。
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// ±1 ステップのクロックドリフト許容範囲で検証します。
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

検証には `constant_time_eq` が使用されます — 誤ったコードのタイミングは正しいコードのタイミングと区別できません。

### 登録用 QR {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password は、QR コードスキャンを通じてこの URI を直接利用できます。

### 数字の一様性 {#digit-uniformity}

`generate_numeric(digits)` は 32 ビット一様乱数からの棄却サンプリングを用いて剰余バイアス（modulo-bias）を排除します — 10 のべき乗でないアルファベットであっても、すべての位置ですべての数字が等確率で出現します。

## `password_hash` — PHC モジュラー形式 {#passwordhash-phc-modular-format}

`PasswordHasher` プロトコルは `hash` と `verify` を公開します。実装は明示的に選択してください。PHC 文字列はアルゴリズム識別子、パラメータ、ソルト、およびタグを格納します。

### Argon2id のサポート {#argon2id-support}

**Verum は Argon2id ハッシュの生成および検証を行えません。** このライブラリは `Argon2idHasher` を公開し、その設定を検証しますが、導出関数は有効な入力に対して `PasswordHashError.UnsupportedBackend` を返します。したがって、ハッシャーを構築したりプロファイルを検証したりしても、導出アルゴリズムが利用可能であることは意味しません。このエラーは利用不可能な操作として扱ってください。パスワードの不一致であれば `Result.Ok(false)` が返されます。

`Argon2idHasher.from_profile` は以下のパラメータを検証します。

| プロファイル | メモリ (KiB) | 反復回数 | 並列度 |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

`Custom` プロファイルは `memory_kib`、`iterations`、`parallelism` を取ります。バリデータはメモリ 12,288 〜 4,194,304 KiB、反復回数 2 〜 2,147,483,647、レーン数 1 〜 64 を受け入れます。また、メモリはレーンあたり少なくとも 8 KiB 以上でなければなりません。範囲外の値は `PasswordHashError.WeakParameters` を生成します。不正な形式の PHC 文字列は、導出が実行される前のパース中に失敗する場合があります。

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

| 境界 | 下限/上限 | 範囲外での動作 |
| ----- | ----- | ------------ |
| 反復回数 | `MIN_PBKDF2_ITERATIONS` = 100,000 | `WeakParameters` |
| ソルトのバイト数 | 8 | `WeakParameters` |
| 出力バイト数 | 16 | `WeakParameters` |
| 反復回数の上限 | `MAX_PBKDF2_ITERATIONS` = 10,000,000 | `WeakParameters` |

`Pbkdf2Sha256Hasher` を明示的に選択すると PBKDF2 実装が使用されます。Argon2id の操作でエラーが発生しても、アルゴリズムが自動的に切り替わることはありません。

下限を下回る設定はハッシュ化時に拒否され、暗黙的なフォールバックは行われません。PHC 文字列にはすべてのパラメータが含まれているため、検証時にハッシャーがどの設定で構成されたかというサイドチャネル知識は必要ありません。


## `token` — セッション / CSRF / OTP トークン {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// OWASP デフォルト — URL セーフ base64、256ビットのエントロピー。
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// 16進表記はログで扱いやすい形式です。
let api_key = token.generate_hex(16);

// 先頭バイトの一致に依存しない時間での検証チェック。
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

すべてのコンストラクタは `fill_secure` (CSPRNG) を経由します。弱い PRNG へのフォールバックはありません。`MIN_TOKEN_BYTES = 16` により、誤って短いトークンを要求した場合でも最低 128 ビットのエントロピーにクランプされます。

## `hpke` — ハイブリッド公開鍵暗号 (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

単一スイート実装 — あらゆるデプロイでサポートされる共通の HPKE プロファイルです:

| 役割 | ID | 値 |
| ---- | -- | ----- |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

ECH（Encrypted ClientHello、TLS 1.3）、MLS メッセージング、Privacy Pass、Oblivious DoH で使用されます。

### 送信者 {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### 受信者 {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

シーケンス番号は単調増加します。RFC 9180 §5.2 に従い、ラップアラウンドは致命的エラーとなります。AEAD の復号検証（open）に失敗した場合、平文が露出することはありません。

## `merkle` — 二分 Merkle ツリー (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

各リーフは元のバイト列とその位置にコミットします。検証者は認証済みのルートとツリーサイズを使って包含証明（inclusion proof）をチェックします。

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

証明を送信するには、`proof.into_siblings()` を呼び出します。結果には、リーフからルートへの順序で 32 バイトの SHA-256 兄弟ハッシュが含まれます。`InclusionProof.from_siblings(siblings)` で証明を再構築し、認証済みルート、ツリーサイズ、リーフインデックス、元のリーフバイト列に対して検証します。余分な兄弟ハッシュや欠落がある場合は検証に失敗します。

追記専用ログ（append-only log）の場合、`core.security.transparency_log.consistency_proof` は過去のヘッドを含む2つのプレフィックスサイズ間のパスを生成します。`verify_consistency` は、指定された両方のツリーヘッドに対してそのパスをチェックします。不正なハッシュ長、空でないプレフィックスに対するルートの変更、および余分な兄弟ハッシュは拒否されます。各ヘッドを信頼する前に、期待されるオペレータ鍵に対してその署名を検証してください。[RFC 9162, Merkle consistency proofs](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### ドメイン分離ハッシュ化 {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

`0x00` / `0x01` プレフィックスバイトにより、リーフと内部ノード間の第2原像衝突を防ぎます（Halevi-Krawczyk 1997）。

Rekor v1 エントリでは、`core.security.sigstore.entry_id.RekorEntryId.parse` がオプションの 16 文字の16進数ツリー ID プレフィックスを伴う 64 文字の16進数リーフハッシュを受け付けます。その `decode_body` メソッドは、リーフハッシュが一致した場合にデコード済みバイト列を返します。包含性を確立するには、認証済みチェックポイントに対して監査パスを検証してください。

### 奇数リーフの扱い {#odd-leaf-handling}

ある階層に奇数個のエントリがある場合、最後のエントリは変更されずに次の階層へ昇格されます — これは RFC 6962 に準拠しており、2つの異なるツリーが同じルートにハッシュ化され得る Bitcoin 系の CVE-2012-2459 重複衝突を回避します。

## Sigstore レスポンス {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` は、Fulcio v2 レスポンスを含むバイトスライスを受け取ります。埋め込み型（embedded）または分離型（detached）のいずれか1つの SCT バリアントを受け入れ、各 PEM 証明書を供給された順序で DER として返します。分離型バリアントは、デコードされた `signedCertificateTimestamp` バイト列も `scts_raw` に返します。埋め込み型タイムスタンプは証明書内に保持されます。パーサーは 256 KiB のサイズ上限、UTF-8、重複 JSON キー、および各配列要素内の PEM ブロックのラベルと数を検証します。`P256PublicKey` は `into_bytes()` を通じて SEC 1 エンコーディングを提供します。Fulcio の公開鍵および所有証明（proof-of-possession）ヘルパーは、呼び出し元が P-256 鍵操作の失敗を伝播できるよう `Result` を返します。

`core.security.sigstore.rekor.parse_log_entry_response` は、単一の Rekor v1 エントリを含むバイト列リストを受け取ります。デコードされた厳密な本体に対して UUID を検証し、元の Base64 本体と署名付きエントリタイムスタンプ（SET）を保持します。hashedrekord 0.0.1、intoto 0.0.2、dsse 0.0.1 をデコードします。その他の種別およびバージョンは、元の JSON を `EntryBody.Raw` に保持します。パースされたダイジェストは `algorithm()` および `hex()` を通じてアルゴリズムと16進数文字列を提供します。`EntryBody` は `PartialEq` を実装しています。その `Raw` バリアントは保持された JSON を構造的に比較します。

`core.security.sigstore.rekor.verify_inclusion_proof` は、証明のシャードローカルインデックスにおけるメンバーシップを検証します。エントリは署名された仮想ログインデックスも保持します。結果を署名付きログの証拠として使用するには、チェックポイントと SET を認証してください。

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)` は、認証済みシャードメタデータから Rekor チェックポイントを構築します。シャード化されていないログは 0 から始まります。1000 から始まるシャード内の位置 2 における証明は、インデックス 1002 の署名済みエントリと対になる必要があります。検証者は同一のログ、ツリーサイズ、ルートを要求し、署名付きエントリタイムスタンプを検証し、Merkle パスを再計算します。無効なハッシュおよび表現不可能なインデックス範囲は `None` を返します。

`IdentityMatcher.matches(subject)` は完全一致のサブジェクト、glob、またはドメインをテストします。glob 内の `?` は1つの Unicode スカラー値に一致します。ドメインは HTTP または HTTPS サブジェクト URI のホスト、あるいはメールサブジェクトのドメインに一致します。URL のユーザー情報、パス、クエリ、フラグメントはホストの照合対象になりません。Fulcio の現行 OIDC 発行者拡張は1つの DER UTF8String をエンコードします。証明書がレガシーの発行者拡張も保持している場合、それらのテキストは一致しなければなりません。

`ExpectedIdentity.new(issuer, matcher)` および `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)` を用いて検証者入力を作成します。`RekorClientConfig.new(base_url, public_key, log_id_hex)` は呼び出し元の信頼済みメタデータから P-256 鍵とログ識別子を受け取り、32 バイトの識別子エンコーディングをチェックします。ログ ID と SET は記録されたそのままの厳密なバイト列を使用します。

パースされた `X509Certificate` は、不変スライスを通じて元のバイト列を公開します。`der_bytes()` は証明書全体を返し、`tbs_der_bytes()` は発行者が署名した完全な DER エンコード済み TBSCertificate を返し、`signature_bytes()` は BIT STRING の未使用ビット数の後に続く署名オクテットを返します。各スライスは自身の証明書を借用します。検証者は証明書を再エンコードすることなく、元のバイト列を比較またはハッシュ化できます。

`validate_chain` は、最初にエンドエンティティ証明書を受け取り、続いて任意の中間証明書、およびオプションでトラストアンカーを受け取ります。空のパス、またはトラストアンカーのみを含むパスは `ChainError.EmptyChain` を返します。`TrustStore.contains` はエンコードされたサブジェクト名と公開鍵を比較します。未知の発行者、有効期間開始前のリーフ、および期限切れのリーフは、それぞれ異なるエラーを生成します。

DNS 名制約（name constraints）は、証明書内の許可された `GeneralSubtrees` フィールドおよび除外された `GeneralSubtrees` フィールドを使用します。マッチングは ASCII 大文字・小文字を区別せず、ラベル境界を尊重します。除外されたサブツリーは、その子孫も除外します。Ed25519 証明書の署名は、外部ライブラリや個別のホスト組み込み関数を必要とせず、`core.security.ecc.ed25519` の純粋な Verum による RFC 8032 実装（厳密な正規エンコーディング検証および小位数点検証を備えた ref10 方式の GF(2^255 − 19) 演算）で直接検証されます。

## 関連資料 {#further-reading}

- [`hash`](/ja/docs/stdlib/hash) — 下位の SHA / CRC / 非暗号学的フィンガープリントプリミティブ。
- [`ecc`](/ja/docs/stdlib/security/ecc) — これらのプリミティブが基盤とする Ed25519 / X25519 / P-256 曲線。
- [encoding/cbor](/ja/docs/stdlib/encoding) + [encoding/jcs](/ja/docs/stdlib/encoding) — COSE および JCS 署名付き JSON が動作するシリアライゼーションレイヤー。
