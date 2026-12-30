---
sidebar_position: 2
title: security
description: セキュリティ標準ライブラリ — 暗号プリミティブ、実行時分類タグ、ワークロードアイデンティティ、シークレット、リージョン分離。
status: partial
status_detail: "暗号プリミティブ（Argon2id を含む KDF、共通鍵暗号、AEAD、ECC、耐量子暗号、Halo2/STARK ZK）、JWT、COSE、OTP、WebAuthn（型、COSE 鍵、認証器データ、アテステーション、登録、およびエンドツーエンド Ed25519 認証）、セキュリティラベル、ケイパビリティ、シークレット、リージョン、SPIFFE、X.509、TUF、Sigstore、および定数時間／ゼロ化ユーティリティは、core-tests/security/* 全体で部分的なインタプリタカバレッジを持ちます。外部のライブ KMS/OIDC エンドポイントおよびネイティブ AOT パリティは別途追跡されています。"
locale: "ja"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/ja/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` は暗号構成要素、クレデンシャル、PKI、サプライチェーン検証、
ワークロードアイデンティティ、シークレットストア、実行時分類タグ、
およびリージョンベース分離をカバーしています：

- **暗号構成要素** — KDF（`core.security.kdf`: `hkdf` RFC 5869、`pbkdf2` RFC 8018、`argon2` RFC 9106 Argon2id）、共通鍵暗号（`cipher`: AES、
  ChaCha20）、AEAD（`aead`: AES-GCM、ChaCha20-Poly1305）、楕円曲線暗号
  （`ecc`: Ed25519、X25519、P-256、ECVRF、BLS12-381 ペアリング）、RSA 署名
  および暗号化（`sig`、`encrypt`）、耐量子暗号（`pq`: ML-KEM、ML-DSA、
  SPHINCS+）、HPKE（`hpke`: RFC 9180）、およびゼロ知識証明システム
  （`zk`: Halo2 + KZG10、STARK + FRI）。
- **高水準な認証・クレデンシャルプリミティブ** — JWT（`jwt`、RFC 7519/7515）、
  COSE（`cose`、RFC 9052）、TOTP/HOTP（`otp`、RFC 4226/6238）、PHC モジュラー形式による
  パスワードハッシュ化（`password_hash`）、セッション/CSRF/OTP トークン（`token`）、WebAuthn/FIDO2（`webauthn`）、OIDC（`oidc`）、
  および AWS クレデンシャル（`aws_credentials`）。
- **完全性・PKI・来歴証明（プロベナンス）** — マークルツリー（`merkle`、RFC 6962）、
  透明性ログ（`transparency_log`）、SLSA/DSSE/in-toto プロベナンス（`provenance`）、TUF（`tuf`）、Sigstore（`sigstore`）、および
  X.509（`x509`）+ RFC 6125 サーバーアイデンティティ検証。
- **実行時分類タグ**（`labels`）および明示的なフロー比較。
- **ワークロードアイデンティティ**（`spiffe` — SPIFFE / SPIRE）。
- **シークレットストア**（`secrets` — HashiCorp Vault、AWS Secrets Manager、
  GCP Secret Manager）。
- **リージョンベース分離**（`regions`）および実行時ケイパビリティ制御
  （`permission`）。

## クイックスタート {#quick-start}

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

## セキュリティサブモジュールの選択 {#choosing-a-security-submodule}

| 目的 | サブモジュール | ガイド |
|---|---|---|
| 鍵導出またはパスワードハッシュ化 | `core.security.kdf.{hkdf, pbkdf2, argon2}`、`core.security.password_hash` | [`kdf`](./security/kdf) |
| 認証付き暗号（AEAD） | `core.security.aead`（AES-GCM、ChaCha20-Poly1305）、`core.security.hpke` | [`aead`](./security/aead) |
| デジタル署名と鍵交換 | `core.security.ecc`（Ed25519、X25519、P-256、BLS12-381）、`core.security.pq`（ML-KEM、ML-DSA） | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Web / API トークンと認証 | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| クラウドシークレットとワークロードアイデンティティ | `core.security.secrets.{vault, aws, gcp}`、`core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI、マークルログ、サプライチェーン | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | 以下で解説 |
| 実行時ラベル、リージョン、権限 | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| 定数時間比較とゼロ化 | `core.subtle.{constant_time, zeroize}`（Ring 1.5） | [`subtle`](./subtle) |

:::info{title="ハッシュ、MAC、乱数、定数時間プリミティブは Ring 1.5 に配置されています"}
バイト単位のダイジェスト、MAC、エントロピー、定数時間・ゼロ化プリミティブは
`core.security` 配下には**ありません**。下位レイヤー（`core.collections`、
`core.encoding`、`core.storage`）がセキュリティスタックに依存せずに利用
できるよう、その下の Ring 1.5 に配置されています：

- [`core.hash`](/ja/docs/stdlib/hash) — チェックサム、高速非暗号ハッシュ、SHA-2 / SHA-3 / BLAKE3、レガシー SHA-1
- [`core.mac`](/ja/docs/stdlib/mac) — HMAC-SHA-2 および Poly1305
- [`core.random`](/ja/docs/stdlib/random) — 安全な CSPRNG（`core.random.secure`）および決定的 PRNG（`core.random.deterministic`）
- [`core.subtle`](/ja/docs/stdlib/subtle) — 定数時間比較および volatile メモリゼロ化

`core.security` は利便性のために使用頻度の高い一部の型（`Sha256`、`Blake3`、
`HmacSha256`、`constant_time_eq`）を再エクスポートしていますが、正規の配置先は
上記の Ring 1.5 モジュールです。
:::

全体マップとアーキテクチャ上の文脈については、
**[セキュリティ概要](/ja/docs/stdlib/security/overview)** からご覧ください。

## 証明書のアイデンティティ、パス、および失効 {#certificate-identity-paths-and-revocation}

`parse_certificate` は証明書、署名対象の TBSCertificate、および署名の
バイト列を保持します。`X509Certificate` をクローンすると、その不変な
パース結果が共有されます。`verify_server_identity` は DNS 名を DNS
サブジェクト代替名（SAN）と照合し、IP リテラルを IP エントリと照合します。
IP アドレスを含む DNS エントリは IP 参照を満たすことができません。

`build_paths` は指定されたトラストストア内のアンカーで終端する候補チェーンを
返します。呼び出し側は選択したチェーンを検証する必要があります。
`build_ocsp_request` はリーフ証明書のシリアル番号と、発行者のエンコード済み
サブジェクト名および公開鍵ビット列のハッシュをエンコードします。現在、OCSP
および CRL レスポンスパーサーはエラーを返します。そのため、ハードフェイル型の
失効チェックでは取得したレスポンスから良好なステータスを確立することは
できません。汚染された CRL キャッシュロックは
`CrlOperationError.CachePoisoned` を返します。

WebAuthn packed アテステーションおよび FIDO U2F アテステーションは、形式の
仕様に従い、クレデンシャルまたはリーフアテステーション証明書を使用して署名を
検証します。呼び出し側はアテステーション証明書チェーンを設定済みの
トラストルートに対して検証します。Apple アテステーションは証明書ナンスおよび
クレデンシャル鍵バインディングが未対応であるため、
`WebAuthnError.InvalidAttestation` を返します。

`core.security.x509.SpkiRsaPublicKey` は SubjectPublicKeyInfo から
デコードされた RSA コンポーネントを表します。署名検証器は別の型である
`core.security.sig.rsa.RsaPublicKey` を受け取ります。

## X.509 オブジェクト識別子 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` は順序付けられた `UInt32` アーク値のシーケンスを
格納します。`Oid.from` は渡されたスライスをコピーします。`Clone`、
`PartialEq`、`Eq`、`Hash`、`Display`、および `Debug` を実装しており、
等価性比較ではシーケンス全体を比較し、`Hash` ではシーケンス長と各アークを含む
標準の `List` ハッシュを使用します。別々にアロケートされた識別子であっても、
アークが等しければ等価と判定され、ハッシャーに同じ値を渡します。ジェネリック関数は
これらのプロトコルを要求できます。

## プロベナンス値の等価性 {#provenance-value-equality}

`ResourceDescriptor`、`BuildDefinition`、`Builder`、`RunDetails`、および
`SlsaProvenance` は `PartialEq` を実装しています。これらはアノテーションおよび
ビルドパラメータに対して JSON 値の等価性を使用します。

## TUF ロール署名 {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` はエンベロープの
`signed` メンバーの正規バイト列を、`RoleDef` および信頼された鍵マップに対して
検証します。認可された各鍵識別子は、検証に成功した後に 1 回だけカウント
されます。重複した署名やロール外の鍵によってカウントが増えることはありません。
`RoleDef.new(keyids, threshold)` はしきい値が 1 未満の場合に `Maybe.None` を
返します。ロールの要件を満たさない場合、`InsufficientSignatures` が検証済み
カウントと必要なしきい値を報告します。

Verum TUF プロファイルは RFC 8785 JSON Canonicalization Scheme（JCS）を
使用します。`verify_one_signature` は 4 つの純粋 Verum 署名スキームをサポートします。

- `ed25519` — 32 バイト公開鍵（16 進数または PEM `PUBLIC KEY`
  SubjectPublicKeyInfo）と 64 バイトの 16 進数署名（`core.security.ecc.ed25519.Ed25519` 経由）。
- `ecdsa-sha2-nistp256` — P-256 公開鍵（16 進数または PEM `PUBLIC KEY`
  SubjectPublicKeyInfo）と 16 進数 DER 署名（`core.security.ecc.p256.P256` 経由）。
- `rsassa-pkcs1v15-sha256` および `rsassa-pss-sha256` — 2048 ビット以上のモジュラスを持つ
  RSA PEM `PUBLIC KEY`（SubjectPublicKeyInfo）と 16 進数署名（PSS は MGF1 に SHA-256、
  ソルト長 32 バイトを使用）。

未認識のスキーム名は `UnsupportedScheme` を返し、鍵種別とスキームの不一致は
`MalformedKey` を返します。

より低レベルの `core.security.sig.rsa` 関数群は、SHA-256、SHA-384、または
SHA-512 を用いた PKCS#1 v1.5 および PSS を検証します。`verify_pkcs1_v15` と
`verify_pss` はメッセージバイト列を受け取ります。それらの `_prehashed` 版は、
選択されたハッシュの正確な長さのダイジェストを受け取ります。いずれの PSS 関数も
明示的なソルト長を受け取ります。
[ロール検証](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
および [RSA 検証](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr) を参照してください。

## ローカル TUF リポジトリ {#local-tuf-repositories}

`TufKey` は `PartialEq` を通じて鍵タイプ、スキーム、および JSON 鍵マテリアルを
比較します。

`core.security.tuf.repository.LocalRepository` は `core.io.file.read_async` を
通じてメタデータとターゲットを読み込みます。ルートバージョン 2 への
リクエストは、いずれのスナップショットモードでも `metadata/2.root.json` を
読み込みます。タイムスタンプは常に `metadata/timestamp.json` を使用します。
一貫性スナップショットモード（consistent-snapshot mode）では、要求された
バージョンがスナップショット、ターゲット、および委任メタデータの名前にも
プレフィックスとして付与されます。`compose_metadata_url` は HTTP リポジトリに
対して同じ命名規則に従います。どちらのトランスポートも要求されたロールまたは
ターゲットのサイズ制限を適用します。

オペレーティングシステムの `NotFound` エラーは、メタデータの場合は
`RepoError.NotFound` に、ターゲットの場合は `RepoError.TargetNotFound` に
なります。その他のファイルエラーは `RepoError.IoFailure` のままとなり、
パーミッションエラーやパス解決失敗がコンテンツ欠如として報告されることは
ありません。これらのメソッドはファイルシステムコンテキストを必要としません。

コンテンツピン留めされた `root.json` エンベロープを `parse_root_public` に渡し、
得られたルートを `trusted_state_new` に渡します。`rotate_root(&mut state, bytes)`
は、前のルートのロールおよび提案されたルートのロールの下で署名済みペイロードを
検証した上で、厳密に次のルートバージョンのみを受け入れます。失敗した場合、
`state.root_version()` は引き続き前のバージョンを返します。

`update(&mut state, &repository).await` はタイムスタンプ、スナップショット、および
トップレベルターゲットのメタデータを認証します。`download_target(&state, &repository, &path)`
は必要に応じて一致する委任を取得します。各親はその子に対して認可された鍵、
署名しきい値、およびパス制限を提供します。パスは署名されたグロブまたはその
UTF-8 バイト列の SHA-256 プレフィックスに一致させることができます。クライアントは
ダウンロードしたターゲットのバイト列を返す前に、長さと宣言されたハッシュを
確認します。

オフライン検索のために、`cache_delegated_targets` は信頼されたスナップショット
およびその名前付き親に対して、署名された委任エンベロープを検証します。
`lookup_target` はすでに状態内に存在する検証済みメタデータを使用します。
リポジトリ実装は欠落しているメタデータリビジョンに対して
`RepoError.NotFound { role, version }` を返すことができます。

一貫性スナップショットの場合、`LocalRepository.fetch_target` と
`compose_target_url` はどちらも指定されたハッシュをターゲットのベース名の先頭に
付加します。たとえば、論理パス `bin/café` は `bin/<hash>.café` になります。
一貫性スナップショットが無効な場合やハッシュが指定されていない場合、パスは
`bin/café` のままです。

`repo_cache_insert` はバイト列のリストとその挿入時刻を格納します。
`repo_cache_lookup` はエントリが有効期限（TTL）内（有効期限の秒を含む）で
ある間、独立したコピーを返します。有効期限切れ後、挿入タイムスタンプより前、
または汚染されたロックからの読み取りは `Maybe.None` を返します。汚染された
キャッシュを回復する最初の書き込み処理は、その内容を新しいエントリで
置き換えます。

ソース: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr)（リポジトリ、URL 構成、および `RepoCache`）および [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr)（`parse_root_public`、`trusted_state_new`、`rotate_root`、`update`、`download_target`、`cache_delegated_targets`、および `lookup_target`；`parse_root_public`、`rotate_root`、および `cache_delegated_targets` は `core.security.tuf.client` から直接 mount してください）。

## クレデンシャル、OIDC、および透明性ログ {#credentials-oidc-transparency-log}

3 つの上位レイヤーセキュリティモジュールが、`core.storage`、`core.cog`、および `core.security` 全体でクレデンシャル、フェデレーテッドアイデンティティ検証、および追記専用の監査可能性を共有しています：

| モジュール | 役割 | 主な公開 API |
|---|---|---|
| `core.security.aws_credentials` | `core.security.secrets.aws` と `core.storage.s3.signing` で共有される AWS IAM / STS クレデンシャル情報の単一の信頼源（Ring 5） | `AwsCredentials.new`、`.with_session_token`、`.access_key_id`；`Debug` は常に `AwsCredentials([redacted])` を出力 |
| `core.security.oidc` | OpenID Connect ディスカバリ（`/.well-known/openid-configuration`）、TTL キャッシュ付き JWKS 取得、および RFC 8725 JWT 検証（Ring 5.5） | `OidcProviderConfig`、`DiscoveryError`、`Jwks`、`decode_jwks`、`jwks_lookup`、`JwksCache`、`jwks_cache_new`、`OidcAudience`、`OidcVerifyOptions`、`verify_options_default`、`OidcVerifier`、`well_known_issuer`、`ISSUER_GITHUB_ACTIONS`、`ISSUER_GITLAB_CI`、`ISSUER_SIGSTORE_PUBLIC`、`ISSUER_GOOGLE`、`ISSUER_BUILDKITE`、`ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Ed25519 `SignedTreeHead` コミットメントおよび一貫性証明を備えた RFC 6962 / RFC 9162 タイルアドレス指定の追記専用透明性ログ（Ring 5.5） | `TILE_SIZE` (256)、`LogLeaf`、`SignedTreeHead`、`TileCoord`、`Tile`、`LogError`、`TransparencyLog`、`new`、`append`、`sign_current_tree_head`、`verify_sth`、`inclusion_proof`、`verify_inclusion`、`consistency_proof`、`verify_consistency`、`tiles_for_inclusion`、`tile_at`、`canonical_sth_message` |
| `core.security.sigstore` | Rekor v2、Fulcio CSR 証明書、DSSE バンドル、および OIDC アイデンティティバインディングにわたるキーレスコード署名および検証 | `SigstoreBundle`、`SigstoreTrustRoot`、`ExpectedIdentity`、`IdentityMatcher`、`RekorClientConfig`、`FulcioClientConfig`、`TrustedCheckpoint`、`verify_bundle`、`submit_entry`、`request_signing_cert`、`verify_inclusion_proof` |
| `core.security.webauthn` | COSE_Key（Ed25519、EC2、RSA）およびアテステーション検証を備えた、サーバーサイド WebAuthn Level 3 / FIDO2 CTAP2 リライングパーティの登録および認証セレモニー | `AuthenticatorData`、`AttestationObject`、`CredentialPublicKey`、`RegistrationOptions`、`AuthenticationOptions`、`VerifiedCredential`、`AuthenticationResult`、`WebAuthnError`、`decode_cose_key`、`parse_authenticator_data`、`verify_registration`、`verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Secrets Manager と S3 SigV4 で共有されるマスク済み AWS クレデンシャルコンテナ。
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // 信頼されたパブリッシング用の OIDC 検証オプション（発行者とオーディエンスの完全一致；
    // OidcAudience は Single(Text) と OneOf(Set<Text>) を提供します）。
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // X.509 OID の値等価性とハッシュ化。
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## クイックリンク {#quick-links}

### 基盤プリミティブ（Ring 1.5 — `core.security` 外） {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/ja/docs/stdlib/hash) — SHA-256/384/512、SHA-3/SHAKE、BLAKE3、
  CRC-32/32C、FNV、XXH64、MurmurHash3（32 + 128 ビット）、レガシー SHA-1
- [`core.mac`](/ja/docs/stdlib/mac) — HMAC-SHA-2 ファミリー + Poly1305
- [`core.random`](/ja/docs/stdlib/random) — OS CSPRNG（`core.random.secure`）+
  決定的 PRNG（`core.random.deterministic`）
- [`core.subtle`](/ja/docs/stdlib/subtle) — 定数時間比較
  （`constant_time`）+ volatile メモリゼロ化（`zeroize`）

### `core.security` 内の暗号構成要素 {#cryptographic-constructions-in-core-security}

- [`kdf`](/ja/docs/stdlib/security/kdf) — `hkdf`（RFC 5869）、`pbkdf2`（RFC 8018 HMAC-SHA256/384/512）、および `argon2`（OWASP 2024 プロファイルと PHC フォーマットを備えた RFC 9106 Argon2id）
- [`cipher`](/ja/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/ja/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/ja/docs/stdlib/security/ecc) — Ed25519、X25519 ECDH、P-256、ECVRF（RFC 9381）、BLS12-381 ペアリング + しきい値署名
- [`pq`](/ja/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ 耐量子暗号
- [`zk`](/ja/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381）+ STARK + FRI（耐量子安全）
- `hpke` — RFC 9180 ハイブリッド公開鍵暗号（Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305）— ECH、MLS、
  Privacy Pass の基盤プリミティブ
- `sig` / `encrypt` — レガシー相互運用性のための RSA PKCS#1 v1.5 / PSS 署名検証
  および RSA-OAEP 暗号化

### トークン / クレデンシャルプリミティブ {#token-credential-primitives}

- `jwt` — HS256/384/512 および EdDSA を備えた JSON Web Tokens（RFC 7519 + 7515）。
  `alg:none` 拒否、型付き `JwtKey` によるアルゴリズム混同防止、定数時間署名比較
- `cose` — CBOR Object Signing and Encryption（RFC 9052）。
  Sign1（EdDSA）+ Mac0（HS256/384/512）— WebAuthn パスキー、CWT、mDoc の
  背後にある形式
- `webauthn` — FIDO2 / WebAuthn Level 2 リライングパーティ検証
  （`types`、`cose_key`、`authenticator_data`、`attestation`、
  `register`、`authenticate`）。COSE 鍵デコード、CBOR アテステーション解析、
  `rpIdHash`/UP/UV/signCount の強制、および Ed25519/ECDSA/RSA
  アサーション検証を実装
- `otp` — HOTP（RFC 4226）+ TOTP（RFC 6238）。棄却サンプリングによる一様性、
  ±ウィンドウのドリフト対策検証、`otpauth://` プロビジョニング URI
- `password_hash` — PBKDF2-HMAC-SHA256 バックエンドを用いた PHC モジュラー形式。
  10 万回反復の下限、定数時間検証
- `token` — 128 ビットエントロピー下限を備えた CSPRNG ベースのセッション/CSRF/OTP
  トークン（URL セーフ base64、16 進数、数値）
- `merkle` — RFC 6962 CT スタイルのマークルツリー。奇数リーフ昇格
  （CVE-2012-2459 対策済み）を備えた包含証明

`password_hash`、`otp`、および `token` は、OS の CSPRNG に裏付けられた
`core.random.secure`（`fill_secure` / `fill_secure_array`）を通じて新鮮なソルト、
シークレット、およびランダムバイト列を取得します。

### アイデンティティ、シークレット、ポリシー {#identity-secrets-policy}

- [`spiffe`](/ja/docs/stdlib/security/spiffe) — ワークロードアイデンティティ
- [`secrets`](/ja/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/ja/docs/stdlib/security/labels) — 実行時タグおよびフロー比較
- [`regions`](/ja/docs/stdlib/security/regions) — リージョンベース分離
- [`capabilities`](/ja/docs/stdlib/security/capabilities) — ケイパビリティ制限とアノテーションの制約

## どこから始めるか {#where-to-start}

- **暗号に不慣れな場合:** まず
  [概要](/ja/docs/stdlib/security/overview) でアーキテクチャ上の文脈と
  脅威モデルを確認してから、必要なプリミティブのクイックスタートに
  進んでください。
- **TLS / QUIC を構築する場合:**
  [`aead`](/ja/docs/stdlib/security/aead)、
  [`kdf`](/ja/docs/stdlib/security/kdf)、
  [`ecc`](/ja/docs/stdlib/security/ecc)、および
  [`pq`](/ja/docs/stdlib/security/pq) を使用します。ほとんどの TLS 処理は
  [`core.net.tls`](/ja/docs/stdlib/net) の内部で行われ、これらを下位
  プリミティブとして消費します。
- **PII / 規制対象データを扱う場合:**
  [`labels`](/ja/docs/stdlib/security/labels) が実行時タグとその限界に
  ついて説明しています。アプリケーション側でログ、レスポンス、その他の
  出力境界における独自のポリシーを強制する必要があります。
- **Kubernetes 上で実行する場合:**
  [`spiffe`](/ja/docs/stdlib/security/spiffe) が SPIRE 経由の
  ワークロードアイデンティティを提供し、
  [`secrets`](/ja/docs/stdlib/security/secrets) が Vault やクラウドの
  シークレットを提供します。

## 関連ガイド {#related-guides}

- [セキュリティ実践者ガイド](/ja/docs/guides/security) — Verum が構造上
  防止するものと、プログラマの規律を必要とするもの。
