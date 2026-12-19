---
sidebar_position: 2
title: "security（セキュリティ）"
description: "セキュリティ標準ライブラリ — 暗号プリミティブ、実行時分類タグ、ワークロードアイデンティティ、シークレット、およびリージョン。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/security"
canonicalSha256: "984b720c8316b7be"
slug: "/ja/docs/stdlib/security"
---

# `core.security` {#core-security}

Verum のセキュリティ標準ライブラリは、以下の領域を網羅する統合サブツリーです。

- **暗号プリミティブ** — ハッシュ（SHA-2 ファミリ + BLAKE3 +
  非暗号用 CRC-32/32C/XXH64/MurmurHash3）、MAC、KDF（HKDF +
  PBKDF2）、共通鍵暗号、AEAD、楕円曲線暗号（Ed25519、X25519、
  P-256、ECVRF、BLS12-381 ペアリング）、耐量子暗号（ML-KEM、
  ML-DSA、SPHINCS+）、HPKE（RFC 9180）、ゼロ知識証明システム（Halo2 +
  KZG10、STARK + FRI）。
- **高レベル認証プリミティブ** — JWT（RFC 7519/7515）、COSE
  （RFC 9052）、TOTP/HOTP（RFC 4226/6238）、PHC モジュラー形式による
  パスワードハッシュ、CSPRNG ベースのセッション/CSRF/OTP トークン。
- **完全性・来歴（Provenance）** — Merkle ツリー（RFC 6962 CT スタイル）、
  X.509 + RFC 6125 サーバーアイデンティティ検証器。
- **実行時分類タグ**および明示的なフロー比較。
- **ワークロードアイデンティティ**（SPIFFE / SPIRE）。
- **シークレットストア**（HashiCorp Vault、AWS Secrets Manager、GCP
  Secret Manager）。
- **リージョンベースの分離** — ゼロオーバーヘッドの `&'r T` 参照。

全体のマップとアーキテクチャ上の文脈については、まず
**[セキュリティ概要](/ja/docs/stdlib/security/overview)**からご覧ください。

## 証明書のアイデンティティ、パス、および失効 {#certificate-identity-paths-and-revocation}

`parse_certificate` は証明書のバイト列、署名対象の TBSCertificate、および署名を保持します。
`X509Certificate` をクローンすると、その不変のパース結果が共有されます。
`verify_server_identity` は DNS 名を DNS サブジェクト代替名（SAN）と照合し、IP リテラルを IP エントリと照合します。
IP アドレスを含む DNS エントリは IP 参照を満たすことができません。

`build_paths` は、渡されたトラストストアのアンカーで終端する候補チェーンを返します。
呼び出し元は選択したチェーンを検証する必要があります。
`build_ocsp_request` はリーフ証明書のシリアル番号と、発行者のエンコード済みサブジェクト名および公開鍵ビット列のハッシュをエンコードします。
OCSP および CRL レスポンスパーサーは現在エラーを返します。
そのため、ハードフェイル（hard-fail）型の失効チェックは、取得したレスポンスから有効ステータスを確立できません。
汚染された CRL キャッシュロックは `CrlOperationError.CachePoisoned` を返します。

WebAuthn packed アテステーションおよび FIDO U2F アテステーションは、形式の規定に従ってクレデンシャルまたはリーフのアテステーション証明書を使用して署名を検証します。
呼び出し元は、設定済みのトラストルートに対してアテステーション証明書チェーンを検査します。
Apple アテステーションは、証明書ノンスとクレデンシャル鍵バインディングがサポートされていないため `WebAuthnError.InvalidAttestation` を返します。

`core.security.x509.SpkiRsaPublicKey` は SubjectPublicKeyInfo からデコードされた RSA コンポーネントを表します。
署名検証器は別の型である `core.security.sig.rsa.RsaPublicKey` を受け取ります。

## X.509 オブジェクト識別子 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` は `UInt32` アーク値の順序付きシーケンスを格納します。
`Oid.from` は渡されたスライスをコピーします。
その `PartialEq` および `Eq` 実装はシーケンス全体を比較します。
`Hash` 実装はシーケンス長と各アークを含む規範的な `List` ハッシュを使用します。
別個に割り当てられた識別子であってもアークが等しければ等価と比較され、ハッシャーに同じ値を供給します。
ジェネリック関数はこれらのプロトコルを要求できます。

## 来歴（Provenance）の値の等価性 {#provenance-value-equality}

`ResourceDescriptor`、`BuildDefinition`、`Builder`、`RunDetails`、および `SlsaProvenance` は `PartialEq` を実装します。
アノテーションとビルドパラメータには JSON 値の等価性を使用します。

## TUF ロール署名 {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` は、エンベロープの `signed` メンバーの正規化バイト列を `RoleDef` および信頼された鍵マップと照合します。
認可された各鍵識別子は、検証成功後に 1 回だけカウントされます。
重複した署名やロール外の鍵はカウントを増やしません。
`RoleDef.new(keyids, threshold)` は、しきい値が 1 未満の場合に `Maybe.None` を返します。
ロールがしきい値に達しない場合、`InsufficientSignatures` は検証済みカウントと必要なしきい値を報告します。

Verum の TUF プロファイルは RFC 8785 JSON Canonicalization Scheme（JCS）を使用します。
RSA の場合、鍵の `public` 値は PEM `PUBLIC KEY`（SubjectPublicKeyInfo）を含み、モジュラスは少なくとも 2048 ビットであり、署名は 16 進数形式です。
サポートされるスキームは `rsassa-pkcs1v15-sha256` と `rsassa-pss-sha256` です。
PSS は MGF1 に SHA-256 を使用し、32 バイトのソルトを用います。
`verify_one_signature` は Ed25519 および P-256 に対して `UnavailableVerifier` を返します。

より低レベルの `core.security.sig.rsa` 関数は、SHA-256、SHA-384、または SHA-512 を用いた PKCS#1 v1.5 および PSS を検証します。
`verify_pkcs1_v15` と `verify_pss` はメッセージバイト列を受け取ります。
対応する `_prehashed` 関数は、選択したハッシュの正確な長さのダイジェストを受け取ります。
両方の PSS 関数は明示的なソルト長を受け取ります。
[ロール検証](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)および [RSA 検証](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr)を参照してください。

## ローカル TUF リポジトリ {#local-tuf-repositories}

`TufKey` は `PartialEq` を通じて鍵の種類、スキーム、および JSON 鍵マテリアルを比較します。

`core.security.tuf.repository.LocalRepository` は `core.io.file.read_async` を通じてメタデータとターゲットを読み取ります。
ルートバージョン 2 のリクエストは、どちらのスナップショットモードでも `metadata/2.root.json` を読み取ります。
タイムスタンプは常に `metadata/timestamp.json` を使用します。
整合性スナップショット（consistent-snapshot）モードでは、要求されたバージョンが snapshot、targets、および委任メタデータの名前にもプレフィックスとして付与されます。
`compose_metadata_url` は HTTP リポジトリに対しても同じ命名規則に従います。
どちらのトランスポートも、要求されたロールまたはターゲットに対するサイズ制限を適用します。

OS の `NotFound` エラーは、メタデータの場合は `RepoError.NotFound`、ターゲットの場合は `RepoError.TargetNotFound` になります。
その他のファイルエラーは `RepoError.IoFailure` のままとなり、権限エラーやパス解決の失敗がコンテンツ欠如として報告されることはありません。
これらのメソッドはファイルシステムコンテキストを必要としません。

コンテンツピン留めされた `root.json` エンベロープを `parse_root_public` に渡し、得られたルートを `trusted_state_new` に渡します。
`rotate_root(&mut state, bytes)` は、前のルートのロールおよび提案された新しいルートのロールの下で署名済みペイロードを検証した上で、厳密に次のルートバージョンのみを受け入れます。
失敗時、`state.root_version()` は引き続き前のバージョンを返します。

`update(&mut state, &repository).await` はタイムスタンプ、スナップショット、およびトップレベルの targets メタデータを認証します。
`download_target(&state, &repository, &path)` は必要に応じて一致する委任を取得します。
各親は、その子に対して認可された鍵、署名しきい値、およびパス制限を供給します。
パスは署名付きグロブまたは UTF-8 バイト列の SHA-256 プレフィックスに一致させることができます。
クライアントは、ダウンロードしたターゲットの長さと宣言されたハッシュを検査してからそのバイト列を返します。

オフライン検索では、`cache_delegated_targets` が信頼されたスナップショットおよびその名前付き親に対して署名済み委任エンベロープを検証します。
`lookup_target` はすでに状態内に存在する検証済みメタデータを使用します。
リポジトリ実装は、欠落したメタデータリビジョンに対して `RepoError.NotFound { role, version }` を返すことができます。

整合性スナップショットの場合、`LocalRepository.fetch_target` と `compose_target_url` はどちらも、渡されたハッシュをターゲットのベース名の先頭に付加します。
たとえば、論理パス `bin/café` は `bin/<hash>.café` になります。
整合性スナップショットが無効であるかハッシュが渡されない場合、パスは `bin/café` のままです。

`repo_cache_insert` はバイト列のリストとその挿入時刻を格納します。
`repo_cache_lookup` は、エントリが TTL 内（有効期限の秒を含む）である間、独立したコピーを返します。
有効期限後の読み取り、挿入タイムスタンプより前の読み取り、または汚染されたロックからの読み取りは `Maybe.None` を返します。
汚染されたキャッシュを回復させた最初のライターは、その内容を新しいエントリで置き換えます。

ソース: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr)。

## クイックリンク {#quick-links}

### 暗号プリミティブ {#cryptographic-primitives}

- [`hash`](/ja/docs/stdlib/hash) — SHA-256/384/512、BLAKE3、
  CRC-32/32C、XXH64、MurmurHash3（32 + 128 ビット）
- [`mac`](/ja/docs/stdlib/mac) — HMAC-SHA ファミリ + Poly1305
- [`kdf`](/ja/docs/stdlib/security/kdf) — HKDF + PBKDF2（HMAC-SHA256/384/512）
- [`cipher`](/ja/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/ja/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/ja/docs/stdlib/security/ecc) — Ed25519、X25519 ECDH、P-256、ECVRF（RFC 9381）、BLS12-381 ペアリング + しきい値署名
- [`pq`](/ja/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ 耐量子暗号
- [`zk`](/ja/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381） + STARK + FRI（PQ セキュア）
- `hpke` — RFC 9180 Hybrid Public Key Encryption（Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305） — ECH、MLS、
  Privacy Pass を支えるプリミティブ
- [`util`](/ja/docs/stdlib/subtle) — 定数時間演算、ゼロ化（zeroise）、RNG

### トークン / 認証情報プリミティブ {#token-credential-primitives}

- `jwt` — JSON Web Tokens（RFC 7519 + 7515）。HS256/384/512 および
  EdDSA 対応。`alg:none` を拒否し、型付き `JwtKey` により
  アルゴリズム混同を防止、定数時間の署名比較を実施
- `cose` — CBOR Object Signing and Encryption（RFC 9052）。
  Sign1（EdDSA） + Mac0（HS256/384/512） — WebAuthn パスキー、
  CWT、mDoc の基盤形式
- `otp` — HOTP（RFC 4226） + TOTP（RFC 6238）。棄却サンプリングによる
  一様性、±ウィンドウのドリフト耐性検証、otpauth:// プロビジョニング URI 対応
- `password_hash` — PBKDF2-HMAC-SHA256 バックエンドを用いた PHC モジュラー形式。
  100k 反復下限、定数時間検証
- `token` — CSPRNG ベースのセッション/CSRF/OTP トークン（URL セーフ
  Base64、16 進数、数値）。128 ビットエントロピー下限
- `merkle` — RFC 6962 CT スタイル Merkle ツリー。奇数リーフ昇格を伴う
  包含証明（CVE-2012-2459 対策済み）

:::caution{title="新しい乱数を必要とする機能はすべて Tier 0 で停止します"}
検証済み。
上記のモジュールのうち 3 つはインタプリタ下で値を生成できず、ランダムバイトを要求する箇所で失敗します。

```text
Pbkdf2Sha256Hasher.with_defaults().hash(pw)  →  [xmod-unresolved]
otp.generate_secret(20)                      →  [xmod-unresolved]
token.generate_bytes(16)                     →  [xmod-unresolved]

Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

`random.secure.fill_secure` 自体は正常に動作します — 自身のプログラムから直接呼び出すとバッファを正しく埋め、4 バイト中 4 バイトが非ゼロになります。
解決に失敗するのは、ある標準ライブラリモジュールから別の標準ライブラリモジュールへの呼び出しであり、そのためソルト、OTP シークレット、およびセッショントークンは、低品質に生成されるのではなく、生成自体が失敗します。
同じパニックにより QUIC アドレストークンとステートレスリセット鍵も停止します。

**これは「弱く動作する」のではなく「実行できない」と解釈してください。**
低エントロピーの値が生成されることはなく、呼び出しがアボートします。
新しい乱数を必要としない `rsa_oaep.mgf1_sha1` は動作するため、この失敗は乱数への依存関係と厳密に対応しています。
:::

### アイデンティティ、シークレット、ポリシー {#identity-secrets-policy}

- [`spiffe`](/ja/docs/stdlib/security/spiffe) — ワークロードアイデンティティ
- [`secrets`](/ja/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/ja/docs/stdlib/security/labels) — 実行時タグおよびフロー比較
- [`regions`](/ja/docs/stdlib/security/regions) — リージョンベースの分離
- [`capabilities`](/ja/docs/stdlib/security/capabilities) — ケイパビリティ制限およびアノテーションの制約

## はじめに {#where-to-start}

- **暗号に不慣れな場合:** まず
  [概要](/ja/docs/stdlib/security/overview)を読んでアーキテクチャの文脈と脅威モデルを確認し、
  その後必要なプリミティブのクイックスタートに進んでください。
- **TLS / QUIC を構築する場合:**
  [`aead`](/ja/docs/stdlib/security/aead)、
  [`kdf`](/ja/docs/stdlib/security/kdf)、
  [`ecc`](/ja/docs/stdlib/security/ecc)、および
  [`pq`](/ja/docs/stdlib/security/pq) を使用します。
  ほとんどの TLS 処理は [`core.net.tls`](/ja/docs/stdlib/net) の内部で行われ、
  同モジュールがこれらを基盤プリミティブとして消費します。
- **PII / 規制対象データを扱う場合:**
  [`labels`](/ja/docs/stdlib/security/labels) で実行時タグとその制約を確認してください。
  アプリケーションはログ、レスポンス、およびその他の出力境界で独自のポリシーを強制する必要があります。
- **Kubernetes 上で実行する場合:**
  [`spiffe`](/ja/docs/stdlib/security/spiffe) で SPIRE 経由のワークロードアイデンティティを取得し、
  [`secrets`](/ja/docs/stdlib/security/secrets) で Vault / クラウドのシークレットを取得できます。

## 関連ガイド {#related-guides}

- [セキュリティ実践者ガイド](/ja/docs/guides/security) — Verum が構造上防ぐものと、
  プログラマの規律を要するものを解説します。
