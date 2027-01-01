---
sidebar_position: 1
title: "security — 概要"
description: "Verum のセキュリティプリミティブ — 暗号技術、PKI、サプライチェーン検証、実行時分類タグ、リージョン、権限ゲーティング、ワークロードアイデンティティ、およびシークレット。"
status: partial
status_detail: "Ring 1.5（aead、cipher、ecc、kdf.hkdf、kdf.pbkdf2）、Ring 5（ドメインセキュリティ）、および Ring 5.5（統合クライアント）にまたがります。インタプリタ適合性スイートは aead、cipher、ecc、kdf.{hkdf, pbkdf2}、pq.{ml_kem, ml_dsa, sphincs_plus}、zk.{halo2, stark.air}、認証プリミティブ（jwt、cose、otp、password_hash、token、hpke、merkle）、transparency_log、x509 サブモジュール（ext/key_usage、name、ocsp、path_building、path_validation、sct、server_identity、spki、time、trust_store を含む）、tuf.{canonical, repository, role_verify}、sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}、webauthn.{attestation, authenticator_data, cose_key}、oidc、provenance、spiffe.{id, svid}、secrets.{core_protocol, aws, gcp, vault}、aws_credentials、permission、labels、regions、sig.rsa、および encrypt.rsa_oaep で合格しており、kdf.argon2（高速スイート）、sigstore.rekor、util.zeroize、および webauthn.types でも計測済みの部分的カバレッジを備えています。x509 validity_test、zk.stark.verifier、およびネイティブ AOT パリティには個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/security/overview"
canonicalSha256: "70c27312c22b2e9e"
slug: "/ja/docs/stdlib/security/overview"
---

# `core.security` — 概要 {#core-security-overview}

**Ring 1.5（`byte-primitive`） / Ring 5（`domain`） / Ring 5.5（`integration-client`） — 統合された純粋 Verum セキュリティライブラリ**

`core.security` サブツリーは Verum の統合セキュリティレイヤーです。並列の暗号スタックや C FFI シムは存在せず、TLS 1.3、QUIC、SPIFFE、WebAuthn、Sigstore、TUF、およびアプリケーションレベルのトークンはすべて同一の純粋 Verum 実装の上に構築されています。

信頼ポリシーへの依存を持たないバイトレベルのプリミティブは、このサブツリーの下位の Ring 1.5（`core.hash`、`core.mac`、`core.random`、`core.subtle`）に配置されています。一方、`core.security` 内の純粋な暗号アルゴリズム（`cipher`、`aead`、`ecc`、`kdf.hkdf`、`kdf.pbkdf2`）も同様に Ring 1.5 に配置されているため、`core.net` や `core.cog` は上向きの依存関係なしにそれらを利用できます。ネットワーククライアント（`spiffe.workload_api`、`x509.{crl_client, ocsp_client, verifier}`、`sigstore`、`tuf`、`oidc`、`transparency_log`、`secrets`）は `core.net` の上位の Ring 5.5 に位置します。

## 設計原則 {#design-principles}

### 1. 単一の水平レイヤー、重複ゼロ {#1-single-horizontal-layer-zero-duplication}

暗号プリミティブは 1 箇所にのみ存在し、プロトコルとユーザーコード全体で共有されます。QUIC がパケットを封印するとき、TLS 1.3 やアプリケーショントークン暗号化で使用されるのと同じ `core.security.aead.chacha20_poly1305` を呼び出します。

### 2. 固定長の鍵とナンス {#2-fixed-size-keys-and-nonces}

鍵型とナンス型は固定長バイト配列です：`AesKey128` は `[Byte; 16]`、`AesKey256` は `[Byte; 32]`、`ChaChaKey` は `[Byte; 32]`、AEAD ナンスは `[Byte; 12]` です。サイズの誤った鍵やナンスは、実行時に暗黙的に切り詰められたりパニックしたりするのではなく、型チェック時に失敗します。

### 3. 構造による定数時間実行 {#3-constant-time-by-construction-with-hardware-accel-for-perf}

このレイヤーのプリミティブは純粋 Verum で実装されており、秘密に依存するタイミングリークを回避するようソースレベルで構造化されています：

- 秘密に依存する制御フロー分岐を行わないこと；
- 秘密をインデックスとするメモリアクセスを行わないこと（ただし AES の S-box テーブル参照は例外 — [`cipher`](/ja/docs/stdlib/security/cipher#side-channels) を参照）；
- 固定された反復境界；
- [`core.subtle.constant_time.constant_time_eq`](/ja/docs/stdlib/subtle) を介したタイミング安全な比較。

すべての暗号アルゴリズムは、外部の C ライブラリや独立したハードウェアアクセラレーションシムを介さず、VBC およびネイティブ LLVM ローワリングを通じて直接コンパイルされます。コンパイラによって自動的に強制される定数時間コード生成検証はまだ有効になっていません。[`core.subtle`](/ja/docs/stdlib/subtle) を参照してください。

### 4. 標準準拠 {#4-standards-aligned}

実装は公開された標準仕様および既知回答テストベクトルに従っています（インタプリタおよび AOT Tier におけるアルゴリズムごとの実行ステータスは [実行時ステータス](#runtime-status) にまとめています）：

- FIPS 180-4（SHA-2）、FIPS 202（SHA-3 / SHAKE）、FIPS 197（AES）、SP 800-38D（AES-GCM）
- FIPS 203（ML-KEM）、FIPS 204（ML-DSA）、FIPS 205（SLH-DSA / SPHINCS+）
- RFC 2104 / 4231（HMAC）、RFC 5869（HKDF）、RFC 8018（PBKDF2）、RFC 9106（Argon2id）
- RFC 7748（X25519）、RFC 8032（Ed25519）、FIPS 186-4（P-256）、RFC 8017（RSA PKCS#1 v1.5 / PSS / OAEP）
- RFC 8439（ChaCha20-Poly1305）、RFC 9180（HPKE）、RFC 9381（ECVRF）
- RFC 5280（X.509）、RFC 7515 / 7519（JWS / JWT）、RFC 9052（COSE）、RFC 4226 / 6238（HOTP / TOTP）
- RFC 6962 / 9162（証明書 / 透明性ログ）、TUF、SLSA / in-toto / DSSE、Sigstore、WebAuthn / FIDO2、OIDC
- IETF draft-irtf-cfrg-bls-signature（BLS12-381）、Halo2 + KZG10、STARK + FRI

## モジュールマップ {#module-map}

```text
# core.security の下位にある Ring 1.5 バイトプリミティブ:
#   core/hash/    — checksum / fast / crypto / legacy   (stdlib/hash)
#   core/mac/     — HMAC-SHA-{1,256,384,512}, Poly1305  (stdlib/mac)
#   core/random/  — secure CSPRNG vs deterministic PRNG (stdlib/random)
#   core/subtle/  — constant-time compare, zeroization  (stdlib/subtle)

core/security/
├── kdf/
│   ├── hkdf.vr             — HKDF-SHA-{256, 384, 512} (Ring 1.5)
│   ├── pbkdf2.vr           — PBKDF2-HMAC-SHA-{256, 384, 512} (Ring 1.5)
│   └── argon2.vr           — Argon2id + BLAKE2b (RFC 9106, Ring 5)
├── cipher/
│   ├── aes.vr              — AES-128 / AES-256 ブロック暗号 (Ring 1.5)
│   └── chacha20.vr         — ChaCha20 ストリーム暗号 (Ring 1.5)
├── aead/
│   ├── aes_gcm.vr          — AES-128-GCM / AES-256-GCM (Ring 1.5)
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 (Ring 1.5)
├── ecc/
│   ├── ed25519.vr          — Ed25519 署名 (RFC 8032, Ring 1.5)
│   ├── p256.vr             — NIST P-256 ECDSA + ECDH (Ring 1.5)
│   ├── x25519.vr           — Curve25519 ECDH (RFC 7748, Ring 1.5)
│   ├── vrf.vr              — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381, Ring 1.5)
│   └── bls12_381.vr        — BLS12-381 ペアリング、集約・しきい値署名 (Ring 1.5)
├── sig/
│   └── rsa.vr              — RSASSA-PKCS1-v1_5 および RSA-PSS 検証 (Ring 5)
├── encrypt/
│   └── rsa_oaep.vr         — RSA-OAEP 公開鍵暗号化 (Ring 5)
├── pq/
│   ├── ml_kem.vr           — ML-KEM-512/768/1024 (FIPS 203, Ring 5)
│   ├── ml_dsa.vr           — ML-DSA-44/65/87 (FIPS 204, Ring 5)
│   └── sphincs_plus.vr     — SLH-DSA / SPHINCS+ (FIPS 205, Ring 5)
├── zk/
│   ├── halo2/              — BLS12-381 上の Halo2 + KZG10 (circuit, srs, prover, verifier, engine)
│   └── stark/              — STARK + FRI 透過的証明 (air, prover, verifier, engine)
├── x509/                   — X.509 DER 証明書、拡張、チェーン／パス検証、
│                             トラストストア、SPKI、SCT、CRL/OCSP クライアント＆検証器 (Ring 5 / 5.5)
├── jwt.vr                  — JSON Web Tokens (RFC 7519 / 7515)
├── cose.vr                 — CBOR Object Signing and Encryption (RFC 9052)
├── otp.vr                  — HOTP (RFC 4226) および TOTP (RFC 6238)
├── password_hash.vr        — PHC モジュラー形式 (PBKDF2-HMAC-SHA256 + Argon2id)
├── token.vr                — 暗号論的ランダムトークン (URL-safe, hex, numeric)
├── hpke/                   — Hybrid Public Key Encryption (RFC 9180)
├── merkle.vr               — RFC 6962 バイナリマークル木と包含証明
├── transparency_log.vr     — 追記専用透明性ログ、チェックポイント、一貫性証明 (Ring 5.5)
├── provenance.vr           — DSSE エンベロープ、in-toto ステートメント、SLSA Build L3 アテステーション
├── tuf/                    — The Update Framework (クライアント、リポジトリ、ロール検証; Ring 5.5)
├── sigstore/               — キーレス署名検証 (Fulcio, Rekor, チェックポイント; Ring 5.5)
├── webauthn/               — FIDO2 / WebAuthn 登録＆認証セレモニー
├── oidc.vr                 — OpenID Connect ディスカバリ、JWKS キャッシュ、トークン検証 (Ring 5.5)
├── spiffe/
│   ├── id.vr               — SPIFFE URI パース (Ring 5)
│   ├── svid.vr             — X.509-SVID および JWT-SVID 型 (Ring 5)
│   └── workload_api.vr     — SPIRE Workload API クライアント (Ring 5.5)
├── secrets/
│   ├── core_protocol.vr    — SecretStore プロトコル (Ring 5.5)
│   ├── aws.vr              — AWS Secrets Manager クライアント (Ring 5.5)
│   ├── gcp.vr              — GCP Secret Manager クライアント (Ring 5.5)
│   └── vault.vr            — HashiCorp Vault KV v2 クライアント (Ring 5.5)
├── aws_credentials.vr      — 共有 AWS IAM / STS 認証情報マテリアル (Ring 5)
├── permission.vr           — 実行時権限ルーターゲーティング (`PermissionScope`, `check_permission`)
├── labels.vr               — 実行時分類タグ (`Label`, `Labeled<T>`, `flows_to`, `join`)
└── regions.vr              — Tofte-Talpin リージョン計算モデル
```

アンブレラ `core.security` は `Sha256`、`Sha1`、`Blake3`、`blake3`、`blake3_keyed`、`blake3_derive_key`、`HmacSha256`、`hmac_sha256`、`hkdf_extract_sha256`、`hkdf_expand_sha256`、`hkdf_sha256`、`HkdfError`、`constant_time_eq`、および `constant_time_compare` を再エクスポートしています。

## セキュリティモジュールの選択 {#choosing-a-security-module}

| 用途 | モジュール | Ring | 専用ページ |
| --- | --- | --- | --- |
| 認証付き暗号（AES-GCM、ChaCha20-Poly1305） | `core.security.aead` | Ring 1.5 | [AEAD](./aead) |
| 鍵導出とパスワードハッシュ（HKDF、PBKDF2、Argon2id） | `core.security.kdf`, `core.security.password_hash` | Ring 1.5 / 5 | [KDF](./kdf) |
| デジタル署名と鍵交換（Ed25519、P-256、X25519、BLS12-381、RSA） | `core.security.ecc`, `core.security.sig.rsa` | Ring 1.5 / 5 | [ECC](./ecc) |
| 耐量子 KEM および署名（ML-KEM、ML-DSA、SLH-DSA） | `core.security.pq` | Ring 5 | [耐量子](./pq) |
| ゼロ知識証明（Halo2/KZG10、STARK/FRI） | `core.security.zk` | Ring 5 | [ゼロ知識証明](./zk) |
| トークン、MFA、WebAuthn、HPKE、マークル、およびサプライチェーン（JWT、COSE、TOTP、TUF、Sigstore） | `core.security.{jwt, cose, otp, webauthn, hpke, tuf, sigstore, provenance}` | Ring 5 / 5.5 | [認証プリミティブ](./auth-primitives) |
| ワークロードアイデンティティ（SPIFFE / SPIRE SVID）およびクラウドシークレットストア | `core.security.spiffe`, `core.security.secrets` | Ring 5 / 5.5 | [SPIFFE](./spiffe) · [シークレット](./secrets) |
| 実行時権限ゲート、IFC ラベル、およびリージョンライフタイム | `core.security.{permission, labels, regions}` | Ring 5 | [ケイパビリティ](./capabilities) · [ラベル](./labels) · [リージョン](./regions) |

## クイックスタート {#quick-start}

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

## ドキュメントマップ {#documentation-map}

### 暗号プリミティブ {#cryptographic-primitives}

- [**`kdf`**](/ja/docs/stdlib/security/kdf) — HKDF、PBKDF2-HMAC、および Argon2id
- [**`cipher`**](/ja/docs/stdlib/security/cipher) — AES-128 / AES-256 および ChaCha20
- [**`aead`**](/ja/docs/stdlib/security/aead) — AES-GCM および ChaCha20-Poly1305
- [**`ecc`**](/ja/docs/stdlib/security/ecc) — Ed25519、NIST P-256、X25519、ECVRF、および BLS12-381
- [**`pq`**](/ja/docs/stdlib/security/pq) — ML-KEM、ML-DSA、および SLH-DSA（SPHINCS+）
- [**`zk`**](/ja/docs/stdlib/security/zk) — Halo2 + KZG10 および STARK + FRI

### 認証、トークン、および高水準プリミティブ {#authentication-tokens-and-higher-level-primitives}

- [**`auth-primitives`**](/ja/docs/stdlib/security/auth-primitives) — JWT、COSE、HOTP/TOTP、`token`、PHC `password_hash`（PBKDF2 + Argon2id）、HPKE、およびマークル証明

### このモジュールの下位 — バイトプリミティブ {#below-this-module-byte-primitives}

- [**`core.hash`**](/ja/docs/stdlib/hash) — 保証レベル別に分類されたダイジェスト：checksum / fast / crypto / legacy
- [**`core.mac`**](/ja/docs/stdlib/mac) — HMAC-SHA-{1, 256, 384, 512} および Poly1305
- [**`core.random`**](/ja/docs/stdlib/random) — 安全な CSPRNG と決定論的 PRNG
- [**`core.subtle`**](/ja/docs/stdlib/subtle) — 定数時間比較と volatile ゼロ消去

### アイデンティティ、シークレット、およびポリシー {#identity-secrets-and-policy}

- [**`spiffe`**](/ja/docs/stdlib/security/spiffe) — ワークロードアイデンティティ（SPIFFE / SPIRE）
- [**`secrets`**](/ja/docs/stdlib/security/secrets) — AWS、GCP、および Vault シークレットバックエンド
- [**`capabilities`**](/ja/docs/stdlib/security/capabilities) — `core.security.permission`、値レベルケイパビリティ、およびコンパイラアノテーション境界
- [**`labels`**](/ja/docs/stdlib/security/labels) — 実行時分類タグとフロー比較
- [**`regions`**](/ja/docs/stdlib/security/regions) — Tofte-Talpin リージョン計算モデル

## TLS 1.3 / QUIC 暗号スイートのカバー範囲 {#tls-1-3-quic-cipher-suite-coverage}

QUIC によってネゴシエートされるすべての TLS 1.3 暗号スイートは、Ring 1.5 プリミティブから直接構成されます：

| 暗号スイート | ハッシュ | KDF | AEAD | 鍵交換 |
|---|---|---|---|---|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/ja/docs/stdlib/hash) | [`hkdf_sha256`](/ja/docs/stdlib/security/kdf) | [`aes_gcm` (128)](/ja/docs/stdlib/security/aead) | [`x25519`](/ja/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/ja/docs/stdlib/hash) | [`hkdf_sha384`](/ja/docs/stdlib/security/kdf) | [`aes_gcm` (256)](/ja/docs/stdlib/security/aead) | [`x25519`](/ja/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/ja/docs/stdlib/hash) | [`hkdf_sha256`](/ja/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/ja/docs/stdlib/security/aead) | [`x25519`](/ja/docs/stdlib/security/ecc) |

*(NIST P-256 ECDHE も `NamedGroup.Secp256r1` 経由でネゴシエートされます。耐量子ハイブリッド `X25519MLKEM768` は Ring 5 の [`ml_kem`](/ja/docs/stdlib/security/pq) + `x25519` + `hkdf_sha256` を用いて手動で構成できますが、`core.net.tls13` のネゴシエーションにはまだ組み込まれていません。)*

## 脅威モデルと境界 {#threat-model-and-boundaries}

- **エンドポイントの侵害。** プロセス内暗号は、侵害されたホストやプロセスメモリダンプに対する防御にはなりません。ルート鍵は [`secrets`](/ja/docs/stdlib/security/secrets) を介して外部の KMS/HSM バックエンドに保管してください。
- **物理的サイドチャネル。** 電力、電磁波、およびフォールトインジェクション攻撃はソフトウェアの適用範囲外です。
- **ワンタイム鍵とナンス。** Poly1305 鍵や AEAD の `(key, nonce)` ペアを決して再利用しないでください。
- **エントロピー源。** 暗号論的乱数は必ず [`core.random.secure`](/ja/docs/stdlib/random) から取得し、`core.random.deterministic` は決して使用しないでください。

## 実行時ステータス {#runtime-status}

| プリミティブ | ステータス | 注記 |
|---|---|---|
| SHA-256、SHA-384、SHA-512 | Partial | 純粋 Verum；`Sha256.digest` はインタプリタ下で FIPS 180-4 ベクトルに一致。ネイティブ AOT 実行には固定配列表現の制限があり、アルゴリズムごとに個別の検証が必要；[`core.hash`](/ja/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) を参照。 |
| SHA-3 / SHAKE | Pure Verum | `Sha3_256`、`Sha3_512`、`Shake128`、および `Shake256` を支える純粋 Verum Keccak-f[1600] スポンジ（ML-KEM、ML-DSA、SLH-DSA と共有）。 |
| SHA-1（レガシー） | Interpreter | 純粋 Verum（`core.hash.legacy.sha1`）；レガシープロトコル相互運用のみ。 |
| BLAKE3 | Interpreter | 純粋 Verum（`core.hash.crypto.blake3`）；キーレス、キー付き、KDF、および XOF モード。 |
| HMAC-SHA-{1, 256, 384, 512} | Partial | 純粋 Verum；`hmac_sha256` はインタプリタ下で RFC 4231 ベクトルを通過；ネイティブ AOT には個別の検証が必要。[HMAC](/ja/docs/stdlib/mac#hmac) を参照。 |
| HKDF、PBKDF2、Argon2id | Partial / Pure Verum | `hkdf.vr`、`pbkdf2.vr`、および `argon2.vr`（RFC 9106 Argon2id + BLAKE2b）にわたる純粋 Verum；[`kdf`](/ja/docs/stdlib/security/kdf) を参照。 |
| AES-128 / AES-256（ブロック暗号） | Both tiers | インタプリタおよび AOT 上で FIPS 197 C.1 / C.3 ベクトルに対して検証された純粋 Verum リファレンス。 |
| AES-GCM | Interpreter | 12 バイトナンスパスがインタプリタ下で検証済み；ネイティブ AOT は現在パック済みバイト配列フィールドのローワリング制限に当たります。 |
| ChaCha20 / Poly1305 / ChaCha20-Poly1305 | Interpreter | インタプリタ下で検証された純粋 Verum RFC 8439 実装；ネイティブ AOT はパック済み配列ローワリング制限を共有。 |
| Ed25519 / P-256 / ECVRF / X25519 | Pure Verum + X25519 intrinsic | Ed25519、P-256、および ECVRF は `core/security/ecc/` 内の純粋 Verum 実装；X25519 はスカラー乗算を `@intrinsic("verum.x25519.scalar_mult")` に委譲し、インタプリタ上で RFC 7748 ベクトルを再現。 |
| BLS12-381 | Pure Verum | 純粋 Verum CIOS モンゴメリ算術、拡大体タワー `F_{p^2} → F_{p^6} → F_{p^12}`、最適 Ate ペアリング、RFC 9380 SSWU hash-to-curve、集約、および Shamir しきい値復元（`core/security/ecc/bls12_381.vr`）。 |
| RSA（PKCS#1 v1.5 / PSS / OAEP） | Partial | 検証（`core/security/sig/rsa.vr`）は部分的な両 Tier カバレッジを持ち、OAEP 暗号化は `core/security/encrypt/rsa_oaep.vr` に配置。 |
| ML-KEM / ML-DSA / SLH-DSA | Pure Verum | `core/security/pq/` 配下の FIPS 203、FIPS 204、および FIPS 205 純粋 Verum 実装。 |
| Halo2 + KZG10 & STARK + FRI | Pure Verum | `core/security/zk/halo2/` および `core/security/zk/stark/` 配下の純粋 Verum エンジン。 |
| X.509 / TUF / Sigstore / Transparency Log / WebAuthn / OIDC / Provenance | Partial | `core/security/` 配下の純粋 Verum モジュール；インタプリタ適合性スイートは `x509` サブモジュール（`ext/key_usage`、`name`、`ocsp`、`path_building`、`path_validation`、`sct`、`server_identity`、`spki`、`time`、`trust_store` を含む）、`tuf.{canonical, repository, role_verify}`、`sigstore.{attestation, checkpoint, entry_id, fulcio, types, verify}`、`transparency_log`、`webauthn.{attestation, authenticator_data, cose_key}`、`oidc`、および `provenance` で合格していますが、`sigstore/rekor`、`webauthn/types`、および `x509/validity_test` は未検証のままです。 |
| Labels / JWT / 認証プリミティブ | Partial | インタプリタ適合性スイートは `labels`、`jwt`、`cose`、`otp`、`password_hash`、`token`、`hpke`、`merkle`、`permission`、および `regions` で合格しています；ネイティブ AOT パリティには個別の検証が必要です。 |

## 関連項目 {#see-also}

- [セキュリティガイド](/ja/docs/guides/security) — アプリケーションセキュリティの実践
- [CBGR メモリ安全性](/ja/docs/language/cbgr) — 3 段階参照モデル
- [契約と検証](/ja/docs/verification/contracts) — 形式契約アノテーション
- [`core.net`](/ja/docs/stdlib/net) — TLS 1.3、QUIC、および HTTP/3 の利用者
