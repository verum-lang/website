---
sidebar_position: 1
title: "security — 概要"
description: "Verum のセキュリティプリミティブ — 暗号技術、実行時分類タグ、リージョン、ケイパビリティ、アイデンティティ、シークレット。統一された産業標準ライブラリ。"
locale: "ja"
canonicalId: "stdlib/security/overview"
canonicalSha256: "3caaa60273ceff8b"
slug: "/ja/docs/stdlib/security/overview"
---

# `core.security` — 概要 {#core-security-overview}

`core.security` サブツリーは、Verum の統合セキュリティレイヤーです。実行時分類タグと明示的なフロー比較が含まれており、それらの比較をどのように適用するかはアプリケーション側が決定します。並列の暗号スタックも、場当たり的な FFI ラッパーも存在しません。TLS、QUIC、SPIFFE、gRPC トークン、およびアプリケーションレベルの AEAD トークンの下位にあるレイヤーは**同一のコード**です。

## 設計原則 {#design-principles}

### 1. 単一の水平レイヤー、重複ゼロ {#1-single-horizontal-layer-zero-duplication}

指針となるアーキテクチャ上の決定は次のとおりです。暗号プリミティブは `core.security` に一箇所だけ配置され、すべてのプロトコルによって利用されます。QUIC パケットで AEAD が必要なとき、それは TLS 1.3 のレコードレイヤーが使用するのと同じ `aead.chacha20_poly1305` を呼び出し、アプリケーション自身が Cookie を封印するために使用できるのと同じものを利用します。

「この 1 つのユースケースのためだけに」別の暗号ライブラリをラップしたくなった場合、それはバグです。Issue を起票してください。

### 2. 篩型付きの鍵とナンス {#2-refinement-typed-keys-and-nonces}

すべての鍵型とナンス型は固定長バイト配列です。`AesKey128` は `[Byte; 16]`、`AesKey256` は `[Byte; 32]`、`ChaChaKey` は `[Byte; 32]` であり、すべての AEAD ナンスは `[Byte; 12]`（RFC 8446 / RFC 9001 規約）です。サイズの誤った鍵やナンスは実行時条件ではなく**型エラー**となります。他のエコシステムで暗号 API を悩ませてきたナンス再利用バグを構造的に書きにくくしています。

### 3. 構造による定数時間実行 — パフォーマンスのためのハードウェアアクセラレーション付き {#3-constant-time-by-construction-with-hardware-accel-for-perf}

このレイヤーのすべてのプリミティブは、アルゴリズムレベルで定数時間実行です。リファレンス実装では次を採用しています。

- 秘密データに依存するデータ依存分岐を行わない。
- 秘密バイトでインデックス付けされたメモリアクセスを行わない（S-box ルックアップを使用する AES を除く — [`cipher`](/ja/docs/stdlib/security/cipher#side-channels) を参照）。
- 固定回数の反復。
- [`core.subtle.constant_time.constant_time_eq`](/ja/docs/stdlib/subtle) による定数時間比較。

本番環境のスループットのために、すべてのホットパスにはハードウェアプリミティブ（AES-NI、VAES-512、SHA-NI、PCLMULQDQ、ARMv8 Crypto Extensions）にバインドする `@cfg(feature = "crypto-accel")` 置換ポイントがあります。リファレンスコードは引き続き利用可能であり、`vcs/specs/L1-core/security/` のプロパティテストを通じてアクセラレーションパスとの差分テストが行われます。

### 4. 本番環境優先、標準準拠 {#4-production-first-standards-aligned}

アルゴリズム標準が期待される動作とテストベクターを定義します。Verum でそれらのベクターに一致させるには、特定の API とバックエンドが正常に実行される必要があります。既知の制限事項については[ランタイムステータス](#runtime-status)を参照してください。

- FIPS 180-4（SHA-2 ファミリー）
- FIPS 197（AES）
- NIST SP 800-38D（AES-GCM）
- NIST FIPS 203 / 204 / 205（ML-KEM / ML-DSA / SLH-DSA 耐量子暗号）
- RFC 2104（HMAC）、4231（HMAC テストベクター）
- RFC 5869（HKDF）
- RFC 7748（Curve25519 / X25519）
- RFC 8032（Ed25519）
- RFC 8439（ChaCha20-Poly1305）
- RFC 8446（TLS 1.3）、9001（QUIC）、9113（HTTP/2）
- RFC 9381（ECVRF — 検証可能ランダム関数）
- IETF draft-irtf-cfrg-bls-signature（BLS12-381 署名 + しきい値集約）
- IETF draft-irtf-cfrg-pairing-friendly-curves（BLS12-381 パラメータ固定）
- BLAKE3 仕様（O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020）
- Halo2 仕様（Zcash Foundation、Bowe / Grigg / Hopwood 2019 に基づく）
- Ben-Sasson et al. STARK + FRI（2018）

## モジュールマップ {#module-map}

以下のツリーは `core/security/` と正確に対応しており、各ファイル名は専用のドキュメントページにリンクされています。

```
# ダイジェスト、MAC、エントロピー、定数時間プリミティブはここにはありません。
# これらはバイト列に対する計算であり、`core` のみに依存し、ブルームフィルタが
# 暗号スタックに依存せずにハッシュを取得できるよう、このモジュールより下位に配置されています。
#
#   core/hash/    — チェックサム / 高速 / 暗号学的 / レガシー (参照: stdlib/hash)
#   core/mac/     — HMAC, Poly1305                         (参照: stdlib/mac)
#   core/random/  — セキュア vs 決定論的                   (参照: stdlib/random)
#   core/subtle/  — 定数時間比較、ゼロ化                   (参照: stdlib/subtle)
#
# 以下に残るのは、真に信頼について推論するものです。

core/security/
├── kdf/
│   └── hkdf.vr         — HKDF-{SHA-256, SHA-384, SHA-512}
├── cipher/
│   ├── aes.vr          — AES-128 / AES-256 ブロック暗号
│   └── chacha20.vr     — ChaCha20 ストリーム暗号
├── aead/
│   ├── aes_gcm.vr      — AES-128-GCM / AES-256-GCM AEAD
│   └── chacha20_poly1305.vr — ChaCha20-Poly1305 AEAD
├── ecc/
│   ├── ed25519.vr      — Ed25519 署名 (RFC 8032)
│   ├── p256.vr         — NIST P-256 (FIPS 186-4)
│   ├── x25519.vr       — Curve25519 ECDH (RFC 7748)
│   ├── vrf.vr          — ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381)
│   └── bls12_381.vr    — BLS12-381 ペアリング曲線、しきい値 + 集約署名
├── pq/
│   ├── ml_kem.vr       — ML-KEM-512/768/1024 (FIPS 203)
│   ├── ml_dsa.vr       — ML-DSA (FIPS 204)
│   └── sphincs_plus.vr — SLH-DSA / SPHINCS+ (FIPS 205) — 12 パラメータセット
├── zk/
│   ├── halo2/          — Halo2 + KZG10 (BLS12-381 上の Plonk スタイル)
│   │   ├── circuit.vr  —   回路 DSL (Column / Selector / Gate / Lookup)
│   │   ├── srs.vr      —   汎用 SRS + セレモニー
│   │   ├── prover.vr   —   precompute + prove + prove_with_aux
│   │   └── verifier.vr —   verify + verify_batch
│   └── stark/          — STARK + FRI (PQ 安全、透過的セットアップ)
│       ├── air.vr      —   AIR DSL (Expr / TransitionConstraint / BoundaryConstraint)
│       ├── prover.vr   —   prove
│       └── verifier.vr —   AirVk + verify + verify_batch
├── spiffe/
│   ├── id.vr           — SPIFFE URI パース
│   ├── svid.vr         — X.509-SVID + JWT-SVID 型
│   └── workload_api.vr — SPIRE クライアント
├── secrets/
│   ├── core_protocol.vr — シークレットバックエンド抽象化
│   ├── aws.vr          — AWS Secrets Manager
│   ├── gcp.vr          — GCP Secret Manager
│   └── vault.vr        — HashiCorp Vault
├── labels.vr           — 実行時分類タグ
└── regions.vr          — リージョンベースの分離
```

## ドキュメントマップ {#documentation-map}

### 暗号プリミティブ {#cryptographic-primitives}

- [**`kdf`**](/ja/docs/stdlib/security/kdf) — HKDF（Extract/Expand）
- [**`cipher`**](/ja/docs/stdlib/security/cipher) — AES、ChaCha20
- [**`aead`**](/ja/docs/stdlib/security/aead) — AES-GCM、ChaCha20-Poly1305
- [**`ecc`**](/ja/docs/stdlib/security/ecc) — Ed25519、P-256、X25519、ECVRF（RFC 9381）、BLS12-381（ペアリング + しきい値署名）
- [**`pq`**](/ja/docs/stdlib/security/pq) — ML-KEM、ML-DSA、SPHINCS+ 耐量子暗号
- [**`zk`**](/ja/docs/stdlib/security/zk) — Halo2 + KZG10（BLS12-381）および STARK + FRI（PQ 安全）

### このモジュールより下位 — セキュリティポリシーではなくバイトプリミティブ {#below-this-module-byte-primitives-not-security-policy}

- [**`core.hash`**](/ja/docs/stdlib/hash) — 保証ごとに分類されたダイジェスト：チェックサム / 高速 / 暗号学的 / レガシー
- [**`core.mac`**](/ja/docs/stdlib/mac) — HMAC-SHA ファミリー + Poly1305
- [**`core.random`**](/ja/docs/stdlib/random) — セキュア（CSPRNG）vs 決定論的（再現可能）
- [**`core.subtle`**](/ja/docs/stdlib/subtle) — 定数時間比較、ゼロ化

### アイデンティティ、シークレット、ポリシー {#identity-secrets-policy}

- [**`spiffe`**](/ja/docs/stdlib/security/spiffe) — ワークロードアイデンティティ（SPIFFE/SPIRE）
- [**`secrets`**](/ja/docs/stdlib/security/secrets) — クラウド / Vault シークレットバックエンド
- [**`labels`**](/ja/docs/stdlib/security/labels) — 実行時タグとフロー比較
- [**`regions`**](/ja/docs/stdlib/security/regions) — リージョンベースの分離
- [**`capabilities`**](/ja/docs/stdlib/security/capabilities) — ケイパビリティ制限とアノテーションの制限事項

## TLS 1.3 / QUIC 暗号スイートの網羅範囲 {#tls-1-3-quic-cipher-suite-coverage}

このマトリクスは「単一の水平レイヤー」という主張の具体的な根拠です。QUIC がネゴシエートするすべての TLS 1.3 暗号スイートは、このサブツリー内のモジュールのみで実装可能です。

| 暗号スイート | ハッシュ | KDF | AEAD | KEX |
|--------------|------|-----|------|-----|
| `TLS_AES_128_GCM_SHA256` | [`sha256`](/ja/docs/stdlib/hash) | [`hkdf_sha256`](/ja/docs/stdlib/security/kdf) | [`aes_gcm-128`](/ja/docs/stdlib/security/aead) | [`x25519`](/ja/docs/stdlib/security/ecc) |
| `TLS_AES_256_GCM_SHA384` | [`sha384`](/ja/docs/stdlib/hash) | [`hkdf_sha384`](/ja/docs/stdlib/security/kdf) | [`aes_gcm-256`](/ja/docs/stdlib/security/aead) | [`x25519`](/ja/docs/stdlib/security/ecc) |
| `TLS_CHACHA20_POLY1305_SHA256` | [`sha256`](/ja/docs/stdlib/hash) | [`hkdf_sha256`](/ja/docs/stdlib/security/kdf) | [`chacha20_poly1305`](/ja/docs/stdlib/security/aead) | [`x25519`](/ja/docs/stdlib/security/ecc) |
| `X25519MLKEM768`（PQ ハイブリッド） | — | — | — | [`x25519`](/ja/docs/stdlib/security/ecc) + [`ml_kem-768`](/ja/docs/stdlib/security/pq) |

:::caution{title="このマトリクスが主張すること、しないこと"}

`X25519`、`ML-KEM`、`ML-DSA`、`SLH-DSA`、`BLS12-381`、`Halo2`、および `STARK` は、外部の C シムや未登録組み込み関数を使わず純粋な Verum で実装されています。エンドツーエンドのプロトコル適合性については、依然としてアルゴリズムおよび実行ティアごとの個別検証が必要です。現在のプリミティブごとのティア状況は以下の表を参照してください。

:::

## 脅威モデルとこのレイヤーがカバーしない範囲 {#threat-model-and-what-the-layer-does-not-cover}

- **エンドポイントの侵害。** プロセスが侵害された場合、このライブラリが鍵の盗難を防ぐことはできません。価値の高い鍵にはハードウェア支援のキーストア（プラットフォーム KMS、[`secrets`](/ja/docs/stdlib/security/secrets) 経由の HSM）を使用してください。

- **物理的サイドチャネル。** 電力解析、電磁波放射、音響攻撃は対象外です。これらに対する耐性が必要な場合は、TEE（Intel SGX / TDX、AMD SEV-SNP、ARM CCA）内でシークレットを実行してください。このライブラリの定数時間規律は、*タイミング*サイドチャネルのみから保護します。

- **暗号解読による破綻。** プリミティブが破られた場合、ライブラリの緩和策は、次のリリースでコンパイル時警告を通じて非推奨フラグを立て、移行パスを提供することです。パブリック設定を持つ下流プロトコル（TLS 1.3 暗号スイートネゴシエーション）は、破られたプリミティブをデフォルトから削除しつつ、明示的なオプトインフラグの下では利用可能なままにします。

- **ワンタイム鍵の誤用。** Poly1305 の安全性は MAC 鍵が**厳密に 1 回だけ**使用されることに依存します。[`aead`](/ja/docs/stdlib/security/aead) 構成は、メッセージごとに ChaCha20 から新しい Poly1305 鍵を導出します。独自のスキームを構築する場合も同じパターンに従ってください。

- **弱い RNG。** このライブラリのすべての乱数は、プラットフォームの CSPRNG（`getrandom(2)`、`arc4random_buf`、`BCryptGenRandom`）から取得されます。監査済みの CSPRNG に由来するものでない限り、独自の「ランダム」バイト列を提供しないでください。

## 他の Verum ドキュメントとの関係 {#relationship-to-other-verum-docs}

- **[guides/security](/ja/docs/guides/security)** — 実践者向けの高レベルガイド：Verum が構造的に防ぐことと、プログラマーの規律を必要とすること。
- **[language/cbgr](/ja/docs/language/cbgr)** — メモリ安全性。
- **[verification/contracts](/ja/docs/verification/contracts)** — 暗号関数に対する形式的契約（定数時間篩型、ナンス非再利用不変条件は進行中）。
- **[stdlib/net](/ja/docs/stdlib/net)** — TLS 1.3 レコードレイヤー、QUIC、HTTP/3 はすべてここのプリミティブを利用します。

## ランタイムステータス {#runtime-status}

| プリミティブ | ステータス | 備考 |
|---|---|---|
| SHA-256, SHA-384, SHA-512 | ⚠️ 部分的 | SHA-256 のインタープリターファイナライズは、推論されたビッグエンディアンバイト結果のインデックス参照中に失敗します。ネイティブダイジェスト実行にも配列表現の制限があります。各アルゴリズムとバックエンドには個別の検証が必要です。[ハッシュのランタイム制限事項](/ja/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)を参照してください。 |
| SHA-1（レガシー） | ⚠️ インタープリターのみ | 同じ形状および同じ障害：`abc` はインタープリター下では `a9993e36…` を返しますが、AOT 下では `Sha1.update` 内部で `0x0` になります。 |
| BLAKE3 | ⚠️ インタープリターのみ | 同じ形状および同じ障害：`abc` はインタープリター下では `6437b3ac…` を返しますが、AOT 下では `Blake3.update` 内部で `0x0` になります。 |
| HMAC-SHA-{256,384,512} | ⚠️ 部分的 | HMAC-SHA-256 は影響を受ける SHA-256 状態をファイナライズします。この依存関係により、汎用的なインタープリターサポートを主張できません。ネイティブ実行にも配列アクセスの制限があります。範囲については [HMAC](/ja/docs/stdlib/mac#hmac) を参照してください。 |
| HKDF-SHA-{256,384,512} | ⚠️ 部分的 | HKDF-SHA-256 は HMAC-SHA-256 および影響を受ける SHA-256 ファイナライザーに依存しています。正常な導出には、各バリアントとバックエンドごとの個別実行チェックが必要です。[HKDF](/ja/docs/stdlib/security/kdf) を参照してください。 |
| AES-128（ブロック暗号） | ✅ 本番対応 | リファレンス + AES-NI / ARMv8 フック。両方の Tier で FIPS-197 C.1 ベクターに対してバイト単位で検証済み：鍵 `2b7e151628aed2a6abf7158809cf4f3c`、平文 `3243f6a8885a308d313198a2e0370734`、暗号文 `3925841d02dc09fbdc118597196a0b32`。「クラッシュしなくなった」ではなく公開されたベクターと照合して確認済み — 解決されたが誤ったブロック暗号はゼロタグを生成し、まったくクラッシュしません。 |
| AES-256（ブロック暗号） | ✅ 本番対応 | 両方の Tier で FIPS-197 C.3 ベクターに対してバイト単位で検証済み：鍵 `000102…1f`、平文 `00112233445566778899aabbccddeeff`、暗号文 `8ea2b7ca516745bfeafc49904b496089`。AES-128 とは別に計測済み — 60 ワードの鍵スケジュールは独自のコードパスであり、128 ビットベクターはそれを代弁しません。 |
| AES-GCM | ⚠️ インタープリターのみ | TLS/QUIC で使用される 12 バイト IV パスには、4 バイトの暗号文と 16 バイトのタグを持つインタープリターのコントロールがあります。記録された AOT コントロールは `Aes128Gcm.new` を完了しますが、パックされたバイトフィールドへの参照である `h: &[Byte; 16]` を通じて GHASH サブキーを読み取る際に `gcm_encrypt_common` でフォールトします。 |
| ChaCha20 | ⚠️ インタープリターのみ | RFC 8439。インタープリター下では正常に動作し（8 バイトのゼロに対する `chacha20_xor` は 8 バイトの非ゼロ鍵ストリームを返します）、AOT バイナリは `0x7a385155bee7079f` でフォールトします。そのアドレスは鍵ストリーム自体がポインターとして使用されたものです：`chacha20_block` はパックされた `[Byte; 64]` を**返し**、それをインデックス参照するとダイジェストの項で説明したのと同じランタイムコンテナ分類器にヒットします。低レベルブロック関数と `chacha20_xor` API の両方で確認済みで、同一アドレスでフォールトします。 |
| Poly1305 | ⚠️ インタープリターのみ | 5 × 26 ビットリム。インタープリター下では正常に動作し（`poly1305_mac` は 16 バイトのすべて非ゼロのタグを返します）、AOT バイナリは `Poly1305.update` 内部の `0x0` でフォールトします。ダイジェストと同じ形状です：ランタイムコンテナ分類器を通じて読み取られる `[Byte; N]` バッファフィールド。確認済み。 |
| ChaCha20-Poly1305 AEAD | ⚠️ インタープリターのみ | RFC 8439。インタープリター下では正常に動作し、4 バイトの平文に対して 4 バイトの暗号文と 16 バイトのすべて非ゼロのタグを返します。AOT バイナリは `chacha20_block` 内部の `0x0` でフォールトします。この構成の両半分がそれぞれ影響を受けており（上の 2 行を参照）、最初に暗号側で停止します。確認済み。 |
| X25519 | インタープリター | 公開鍵導出および鍵共有は、ソースおよびシリアライズされたバイトコードから RFC 7748 ベクターを再現します。ネイティブスカラー演算はモンゴメリラダーを実装しています。パブリックメソッドのネイティブビルドは固定長配列のローワリング中に停止する場合があります。 |
| ML-KEM | ✅ 純粋 Verum | FIPS 203 ML-KEM-512 / 768 / 1024。SHA-3 / SHAKE 上で NTT 演算および暗黙的拒否カプセル化解除を備えた純粋 Verum 実装（`core/security/pq/ml_kem.vr`）。 |
| ML-DSA | ✅ 純粋 Verum | FIPS 204 ML-DSA-44 / 65 / 87。ヘッジ付き署名および検証を備えた純粋 Verum 実装（`core/security/pq/ml_dsa.vr`）。 |
| SLH-DSA (SPHINCS+) | ✅ 純粋 Verum | FIPS 205 全 12 パラメータセット（SHA-2 および SHAKE、`s`/`f`）。反復 treehash を用いた純粋 Verum 実装（`core/security/pq/sphincs_plus.vr`）。 |
| BLS12-381 | ✅ 純粋 Verum | 32 ビットリム CIOS モンゴメリ算術、タワー `F_{p^2} -> F_{p^6} -> F_{p^12}`、点解凍、最適 Ate ペアリング、マルチペアリング、双線形性、RFC 9380 SSWU hash-to-curve、IETF draft-05 署名、集約、およびしきい値 Shamir 結合（`core/security/ecc/bls12_381.vr`）。ドキュメント化された OS ABI の外側で libc を使用せず、Tier 1 AOT および Tier 0 でネイティブに実行されます。 |
| Halo2 + KZG10 & STARK + FRI | ✅ 純粋 Verum | BLS12-381 上の純粋 Verum Plonkish + KZG10 エンジン（`core/security/zk/halo2/engine.vr`）および Goldilocks / BabyBear / Mersenne31 / カスタム体上の STARK + FRI エンジン（`core/security/zk/stark/engine.vr`）。 |
| Ed25519 | ✅ 純粋 Verum | `core/security/ecc/ed25519.vr` における RFC 8032 署名（ECVRF と共有）。 |
| P-256（ECDSA + ECDHE） | ✅ 純粋 Verum | `core/security/ecc/p256.vr` における FIPS 186-4 NIST P-256 曲線演算、ECDH、および ECDSA。 |
| RSA-PSS（検証のみ） | ⚠️ 部分的 | レガシー証明書チェーン |
| AES-GCM-SIV | ⚠️ 部分的 | ナンス誤用耐性 |

## 引用 {#citations}

論文や監査レポートでこのライブラリを引用する場合は、次を使用してください。

```
Verum Security Library, core.security/*.vr,
Verum Language Platform, 2026.
```

実装は以下に準拠しています。

- NIST FIPS 180-4 (Secure Hash Standard)
- NIST FIPS 197 (Advanced Encryption Standard)
- NIST FIPS 203 (Module-Lattice-Based Key-Encapsulation)
- NIST FIPS 204 (Module-Lattice-Based Digital Signature)
- NIST SP 800-38D (Galois/Counter Mode)
- IETF RFC 2104, 4231, 5869, 7748, 8439, 8446, 9001
