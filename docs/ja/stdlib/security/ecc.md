---
sidebar_position: 7
title: "ecc — 楕円曲線暗号"
description: "Ed25519 署名、X25519 ECDH、NIST P-256 ECDSA/ECDH、ECVRF (RFC 9381)、および BLS12-381 ペアリング対応しきい値署名。"
status: unverified
status_detail: "Ring 1.5（バイトプリミティブ）。純粋 Verum 製の Ed25519、NIST P-256、X25519、ECVRF、および BLS12-381 実装。core-tests/security/ecc/* 配下の適合性スイートはインベントリ上では未検証のままであり、X25519 はインタプリタ下で RFC 7748 ベクトルを再現し、BLS12-381 は Tier 1 AOT でネイティブ実行されます。"
locale: "ja"
canonicalId: "stdlib/security/ecc"
canonicalSha256: "0067d9d9f1c785fb"
slug: "/ja/docs/stdlib/security/ecc"
---

# `core.security.ecc` — 楕円曲線暗号 {#core-security-ecc-elliptic-curve-cryptography}

**Ring 1.5（`byte-primitive`） — 純粋 Verum による楕円曲線署名、鍵交換、VRF、およびペアリング**

:::info{title="純粋 Verum による曲線実装"}

`core.security.ecc` は、**Ed25519**（RFC 8032）、**NIST P-256**（FIPS 186-5）、**ECVRF**（RFC 9381）、および **BLS12-381**（IETF draft-05 署名、ペアリング、しきい値集約）の純粋 Verum 実装に加え、登録済み `verum.x25519.scalar_mult` VBC 組み込み関数に支えられた **X25519**（RFC 7748）を、C/C++ シムや未登録組み込み関数なしで提供しています。純粋 Verum による BLS12-381 の点解凍、最適 Ate ペアリング、マルチペアリング、および双線形性は、ドキュメント化された OS ABI の外側で libc を使用せず Tier 1 AOT でネイティブに実行されます。

:::

このモジュールは5つの曲線インターフェースを宣言しています。

| プリミティブ | 曲線 | ユースケース |
|---|---|---|
| **`ed25519`** | Edwards25519 | デフォルトの現代的署名方式 — SSH、Signal、WireGuard、最新の TLS 1.3 証明書、EdDSA JWT。小型（公開鍵 32 B / 署名 64 B）、高速、決定論的。 |
| **`x25519`** | Curve25519 (Montgomery) | デフォルトの ECDH プリミティブ — TLS 1.3 / QUIC 鍵交換、X3DH 風のトリプル DH フロー。耐量子ハイブリッド `X25519MLKEM768` のために `pq.ml_kem` と組み合わせて使用。 |
| **`p256`** | NIST P-256 (secp256r1) | FIPS 検証済みデプロイ、JWS ES256、TLS ECDSA スイート。 |
| **`vrf`** | Edwards25519 (ECVRF, RFC 9381) | 検証可能ランダム関数（Verifiable Random Function）— リーダー選出、抽選（sortition）、宝くじ、NSEC5。Ed25519 鍵ペアを再利用。 |
| **`bls12_381`** | BLS12-381（ペアリング対応） | しきい値署名・マルチ署名・集約署名、ZK ペアリングバックエンド（Halo2 / KZG10）。Eth2 PoS、Drand、Filecoin、Zcash Sapling、Algorand コンパクト証明書、Chia で採用。 |

## クイックスタート {#quick-start}

32 バイトのシードから Ed25519 公開鍵を導出し、RFC 8032 に準拠して決定論的にメッセージへ署名し、改ざん時に認証が失敗することを検証します：

```verum
mount core.security.ecc.ed25519.{
    Ed25519Seed, public_key, sign, verify,
};

fn main() {
    let seed: Ed25519Seed = [0x11 as Byte; 32];
    let pk = public_key(&seed);
    let msg: &[Byte] = b"verum-release-manifest-v1";
    let sig = sign(&seed, msg);
    assert(verify(&pk, msg, &sig).is_ok());
    assert(verify(&pk, b"tampered", &sig).is_err());
    print(f"ed25519 ok: pk={pk.len()}B, sig={sig.len()}B\n");
}
```

---

## Ed25519 — `core.security.ecc.ed25519` (RFC 8032) {#ed25519-core-security-ecc-ed25519-rfc-8032}

`core.security.ecc.ed25519` は、GF(2^255 − 19) 上の純粋な Verum で決定論的 Ed25519 署名および厳格な RFC 8032 §5.1.7 検証を実装しています。SSH、JWT（`EdDSA`）、COSE、X.509 証明書、およびリリース署名における現代的なデフォルトの署名方式です。

### API サーフェス {#api-surface}

```verum
mount core.security.ecc.ed25519.{
    SEED_SIZE, PUBLIC_KEY_SIZE, SIGNATURE_SIZE,
    Ed25519Seed, Ed25519PublicKey, Ed25519Signature,
    Ed25519Error, Ed25519,
    sign, public_key, verify,
};

public const SEED_SIZE: Int = 32;
public const PUBLIC_KEY_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type Ed25519Seed is [Byte; 32];
public type Ed25519PublicKey is [Byte; 32];
public type Ed25519Signature is [Byte; 64];

public type Ed25519Error is
    | Malformed(Text)
    | VerificationFailed
    | BackendNotReady;
```

| 項目 | シグネチャ | 注記 |
|---|---|---|
| `Ed25519.generate_seed` | `fn() -> Ed25519Seed` | `core.random.secure` から 32 バイトを生成 |
| `Ed25519.public_key` / `public_key` | `fn(seed: &[Byte; 32]) -> [Byte; 32]` | 決定論的公開鍵導出（`SHA-512(seed)`、クランプ、`s * B`） |
| `Ed25519.public_key_from_slice` / `public_key_bytes` | `fn(&[Byte]) -> Result<[Byte; 32] / List<Byte>, Ed25519Error>` | 厳密に 32 バイトのシード長を検証するスライス入力版 |
| `Ed25519.sign` / `sign` | `fn(seed: &[Byte; 32], message: &[Byte]) -> [Byte; 64]` | 決定論的 RFC 8032 §5.1.6 署名（署名時 RNG なし） |
| `Ed25519.sign_from_slice` / `sign_bytes` | `fn(&[Byte], &[Byte]) -> Result<[Byte; 64] / List<Byte>, Ed25519Error>` | 固定配列または `List<Byte>` を返すスライスベースの署名 |
| `Ed25519.verify` / `verify` | `fn(public_key: &[Byte; 32], message: &[Byte], signature: &[Byte; 64]) -> Result<(), Ed25519Error>` | 厳格な RFC 8032 検証 |
| `Ed25519.verify_slices` | `fn(public_key: &[Byte], message: &[Byte], signature: &[Byte]) -> Result<(), Ed25519Error>` | スライスベースの厳格検証 |
| `Ed25519.expanded_secret_key` | `fn(seed: &Ed25519Seed, public_key: &Ed25519PublicKey) -> [Byte; 64]` | 64 バイトの `seed \|\| public_key` 相互運用レイアウトを生成 |

### 厳格な検証セマンティクス {#strict-validation-semantics}

`verify` および `verify_slices` は、署名方程式を検査する前に非正規エンコーディングおよび小位数の点を拒否します：

- スカラー `S >= L` は `Ed25519Error.Malformed` を返します。
- 非正規圧縮公開鍵もしくは `R` エンコーディング、または任意の小位数公開鍵／`R` は `Ed25519Error.Malformed` を返します。
- 署名不一致は値に依存しない `Ed25519Error.VerificationFailed` を返します（内部詳細を露出しません）。

### クイック例 — Ed25519 の署名と検証 {#quick-example-ed25519-sign-and-verify}

```verum
mount core.security.ecc.ed25519.{Ed25519, Ed25519Error};

fn ed25519_roundtrip(msg: &[Byte]) -> Result<(), Ed25519Error> {
    let seed = Ed25519.generate_seed();
    let pk = Ed25519.public_key(&seed);
    let sig = Ed25519.sign(&seed, msg);
    Ed25519.verify(&pk, msg, &sig)
}
```

---

## NIST P-256 — `core.security.ecc.p256` (FIPS 186-5 / SEC 1) {#nist-p-256-core-security-ecc-p256-fips-186-5-sec-1}

`core.security.ecc.p256` は、8×32 ビット CIOS モンゴメリ算術、Renes–Costello–Batina 完全射影加算、RFC 6979 決定論的 ECDSA 署名、非決定論的 ECDSA 署名、ECDH 鍵合意、および X.509 / TLS / Sigstore 相互運用向けの ASN.1 DER `ECDSA-Sig-Value` 変換を純粋 Verum で実装しています。

### API サーフェス {#api-surface-1}

```verum
mount core.security.ecc.p256.{
    PRIVATE_KEY_SIZE, PUBLIC_KEY_UNCOMPRESSED_SIZE,
    PUBLIC_KEY_COMPRESSED_SIZE, SHARED_SECRET_SIZE, SIGNATURE_SIZE,
    P256PrivateKey, P256PublicKey, P256SharedSecret, P256Signature,
    P256Error, P256,
};

public const PRIVATE_KEY_SIZE: Int = 32;
public const PUBLIC_KEY_UNCOMPRESSED_SIZE: Int = 65;
public const PUBLIC_KEY_COMPRESSED_SIZE: Int = 33;
public const SHARED_SECRET_SIZE: Int = 32;
public const SIGNATURE_SIZE: Int = 64;

public type P256PrivateKey is [Byte; 32];
public type P256PublicKey is { bytes: List<Byte> }; // 33 B 圧縮または 65 B 非圧縮 SEC 1
public type P256SharedSecret is [Byte; 32];
public type P256Signature is [Byte; 64];            // 固定幅 r || s

public type P256Error is
    | InvalidPrivateKey(Text)
    | InvalidPublicKey(Text)
    | InvalidSignature(Text)
    | VerificationFailed
    | DerDecodeError(Text)
    | BackendNotReady;
```

| カテゴリ | `P256` / `P256PublicKey` 上のメソッド | 注記 |
|---|---|---|
| 鍵生成とインポート | `P256.generate_private_key()`、`P256.private_key_from_bytes(&[Byte; 32])`、`P256.public_key(&[Byte; 32])`、`P256.public_key_from_sk_slice(&[Byte])`、`P256.public_key_from_bytes(&[Byte])`、`P256PublicKey.into_bytes(self)` | `[1, n - 1]` 内の秘密スカラーを検証し、曲線外または単位元の SEC 1 点を拒否します；`public_key` は 65 バイト非圧縮 SEC 1（`0x04 \|\| x \|\| y`）を出力します |
| ECDH 鍵合意 | `P256.ecdh(&[Byte; 32], &P256PublicKey) -> Result<[Byte; 32], P256Error>`、`P256.ecdh_slices(&[Byte], &P256PublicKey) -> Result<List<Byte>, P256Error>` | 32 バイトのビッグエンディアン共有 `x` 座標を返します；対称鍵として使用する前に HKDF を通してください |
| 決定論的 ECDSA (RFC 6979) | `P256.sign(&[Byte; 32], &[Byte])`、`P256.sign_slices(&[Byte], &[Byte])`、`P256.sign_prehashed(&[Byte; 32], &[Byte; 32])`、`P256.sign_prehashed_slices(&[Byte], &[Byte])` | HMAC-SHA-256 DRBG を介してナンス `k` を決定論的に導出します（ナンス再利用による鍵復元を排除） |
| ランダム化 ECDSA | `P256.sign_random(&[Byte; 32], &[Byte])`、`P256.sign_random_slices(&[Byte], &[Byte])` | 署名ごとに新たな CSPRNG ナンス `k` を生成します |
| ECDSA 検証 | `P256.verify(&P256PublicKey, &[Byte], &[Byte; 64])`、`P256.verify_slices(&P256PublicKey, &[Byte], &[Byte])`、`P256.verify_prehashed(&P256PublicKey, &[Byte; 32], &[Byte; 64])`、`P256.verify_prehashed_slices(&P256PublicKey, &[Byte], &[Byte])` | 厳格な FIPS 186-5 §6.4.2 範囲チェック（`r, s` が `[1, n - 1]` 内）と値に依存しない `VerificationFailed` |
| ASN.1 DER 相互運用 | `P256.signature_to_der(&[Byte; 64])`、`P256.signature_to_der_slice(&[Byte])`、`P256.signature_from_der(&[Byte])`、`P256.signature_from_der_bytes(&[Byte])` | 固定幅 `r \|\| s` と厳格な DER `SEQUENCE { INTEGER r, INTEGER s }`（RFC 3279 §2.2.3）の間で変換します |

### クイック例 — P-256 ECDSA、DER エンコーディング、および ECDH {#quick-example-p-256-ecdsa-der-encoding-and-ecdh}

```verum
mount core.security.ecc.p256.{P256, P256Error};

fn p256_sign_and_ecdh(msg: &[Byte]) -> Result<Bool, P256Error> {
    let alice_sk = P256.generate_private_key();
    let alice_pk = P256.public_key(&alice_sk)?;

    // X.509 / TLS 向けの決定論的 RFC 6979 ECDSA + DER 往復変換
    let raw_sig = P256.sign(&alice_sk, msg)?;
    let der_sig = P256.signature_to_der(&raw_sig);
    let parsed_sig = P256.signature_from_der(der_sig.as_slice())?;
    P256.verify(&alice_pk, msg, &parsed_sig)?;

    // ECDH 鍵合意
    let bob_sk = P256.generate_private_key();
    let bob_pk = P256.public_key(&bob_sk)?;
    let s1 = P256.ecdh(&alice_sk, &bob_pk)?;
    let s2 = P256.ecdh(&bob_sk, &alice_pk)?;
    Result.Ok(s1 == s2)
}
```

---

## X25519 — `core.security.ecc.x25519` (RFC 7748) {#x25519-core-security-ecc-x25519-rfc-7748}

### ECDH とは何か、なぜ必要か {#what-is-ecdh-and-why-do-we-need-it}

通信経路上に秘密を送ることなく、2つの当事者が共有シークレットに合意したいとします。古典的な解決策は [Diffie–Hellman 鍵交換](https://en.wikipedia.org/wiki/Diffie%E2%80%93Hellman_key_exchange) です。

```
Alice:                               Bob:
    a  ← random                        b  ← random
    A = g^a                            B = g^b
               ── A ──▶
               ◀── B ──
    S = B^a                            S = A^b
         Both end up with S = g^(ab)
```

通信路を監視している攻撃者は `A` と `B` を見ることができますが、`S` を導出するには `g^a` から `a` を計算する必要があります（困難と信じられている**離散対数問題**）。

Diffie-Hellman 構成は離散対数問題が困難な任意の群で機能します。**楕円曲線 Diffie-Hellman**（ECDH）は、素数を法とする整数の代わりに楕円曲線上の点の群を使用します — 同じセキュリティレベルでより小さな鍵（約400バイトに対して32バイト）が得られます。

### なぜ Curve25519 なのか {#why-curve25519}

Daniel J. Bernstein は 2005 年にいくつかの優れた設計選択のもとで Curve25519 を設計し、現在最も広くデプロイされている ECC 曲線となりました:

1. **方程式:** 素体 `2^255 - 19` 上の `y^2 = x^3 + 486662 x^2 + x`（これが "25519" の由来です）。
2. **モンゴメリ形式 + モンゴメリラダー** — 主流のアルゴリズム構造が自然に分岐なしの定数時間で動作します。タイミングサイドチャネルを回避するための特別な配慮が不要です。
3. **すべてのスカラーが有効** — ランダムな32バイトスカラーが有効範囲内に収まっているか確認する必要がありません。クランプするだけでそのまま使えます。
4. **素数位数部分群攻撃がない** — 小部分群の点は、まさにオールゼロの共有シークレットに写像される「低位数点（low-order points）」であり、RFC 8446 / RFC 7748 が拒否を推奨しているものです（本ライブラリはこれを自動的に行います）。
5. **ソフトウェアで高速。** ハードウェアアクセラレーションなしで P-256 や P-384 より約50〜100倍高速です。モバイルや組み込み環境に適しています。

採用実績: TLS 1.3 デフォルト (RFC 8446)、QUIC (RFC 9001)、SSH、Signal、Wireguard、WhatsApp、OpenSSH、Tor、Apple iMessage、Google Fi — 実質的にすべての現代的セキュリティプロトコルで採用されています。

### 耐量子暗号の文脈 {#post-quantum-context}

古典的な ECDH は量子コンピュータ上の Shor のアルゴリズムによって破られます。今日の TLS 1.3 / QUIC における耐量子ハイブリッド（PQ-hybrid）の解決策は、**複合**鍵交換 `X25519MLKEM768`（Chrome 131+、Cloudflare の HTTPS の約36%、Apple iMessage）です。X25519 と ML-KEM-768 の両方を同時に実行し、両方の共有シークレットをまとめて KDF に通します。どちらか一方が安全であれば鍵交換は安全であり、ML-KEM の古典的解読と ECDH の量子的解読の双方に対する二重の保険となります。

ハイブリッド構成には、X25519 スカラー乗算と ML-KEM 鍵カプセル化の両方が必要です。Verum はこの2つのインターフェースを別々に宣言しています。[ML-KEM リファレンス](/ja/docs/stdlib/security/pq)

---

## API {#api}

```verum
mount core.security.ecc.x25519.{
    // 型
    X25519SecretKey,        // [Byte; 32] — クランプ済みスカラー
    X25519PublicKey,        // [Byte; 32] — u 座標
    X25519SharedSecret,     // [Byte; 32] — DH の結果
    X25519Error,
    // サイズ
    SCALAR_SIZE,            // 32
    POINT_SIZE,             // 32
    SHARED_SECRET_SIZE,     // 32
    BASE_POINT,             // [Byte; 32] — RFC 7748 ベースポイント (u=9)
    // 操作
    X25519,                 // 名前空間型
};

public type X25519Error is
    | AllZeroOutput         // ピアが低位数点を送信した（攻撃！）
    | BackendNotReady;      // 組み込みバックエンドの欠落（ビルドエラー）

implement X25519 {
    public fn generate_secret_key() -> X25519SecretKey;
    public fn public_key(sk: &X25519SecretKey) -> X25519PublicKey;
    public fn diffie_hellman(
        sk: &X25519SecretKey,
        peer_pk: &X25519PublicKey,
    ) -> Result<X25519SharedSecret, X25519Error>;
    public fn secret_key_from_bytes(raw: &[Byte; 32]) -> X25519SecretKey;
}
```

3つの32バイト型はいずれも `[Byte; 32]` に対する意味的な型エイリアスであり、API シグネチャ上で秘密鍵・公開鍵・共有秘密を明確に区別します。

## クイックスタート — 完全な ECDH 鍵交換 {#quick-start-full-ecdh-exchange}

### 双方の準備 {#setting-up-both-ends}

```verum
mount core.security.ecc.x25519.{X25519, X25519Error};

// Alice（ローカル）
let alice_sk = X25519.generate_secret_key();
let alice_pk = X25519.public_key(&alice_sk);

// Bob（ローカル）
let bob_sk = X25519.generate_secret_key();
let bob_pk = X25519.public_key(&bob_sk);

// --- ワイヤ上の交換: Alice は alice_pk を Bob に送り、Bob は bob_pk を Alice に送る ---

// Alice が共有シークレットを計算
let alice_shared = X25519.diffie_hellman(&alice_sk, &bob_pk)?;

// Bob が共有シークレットを計算
let bob_shared = X25519.diffie_hellman(&bob_sk, &alice_pk)?;

// alice_shared == bob_shared
```

### 共有シークレットの使用 — 必ず HKDF 経由で {#using-the-shared-secret-always-via-hkdf}

生の共有シークレットをそのまま AEAD 鍵として使用するのは安全では**ありません**。一様分布したセッション鍵を得るために、必ず HKDF を通してください:

```verum
mount core.security.kdf.hkdf.{hkdf_sha256, HkdfError};

fn session_keys(shared: &X25519SharedSecret) -> Result<SessionKeys, HkdfError> {
    let mut aead_key: List<Byte> = List.with_capacity(32);
    hkdf_sha256(
        b"protocol-v1-salt",
        shared.as_slice(),
        b"aead key",
        32,
        &mut aead_key,
    )?;
    // ... mac_key や nonce_iv も同様に導出 ...
    Result.Ok(SessionKeys { aead: aead_key, /* ... */ })
}
```

これは TLS 1.3 の「early secret」→「handshake secret」→「master secret」チェーンの基本形です。

### 決定論的テストベクトル {#deterministic-test-vectors}

再現可能なテストのために、クランプ済みスカラーを直接渡すことができます:

```verum
let alice_sk: X25519SecretKey = X25519.secret_key_from_bytes(&[
    0x77, 0x07, 0x6d, 0x0a, 0x73, 0x18, 0xa5, 0x7d,
    0x3c, 0x16, 0xc1, 0x72, 0x51, 0xb2, 0x66, 0x45,
    0xdf, 0x4c, 0x2f, 0x87, 0xeb, 0xc0, 0x99, 0x2a,
    0xb1, 0x77, 0xfb, 0xa5, 0x1d, 0xb9, 0x2c, 0x2a,
]);
// secret_key_from_bytes は自動的にクランプを適用します
```

これは RFC 7748 §6.1 の `alice` スカラーです。同じ RFC の Bob のスカラーと組み合わせることで、決定論的なラウンドトリップテストが行えます。

---

## アルゴリズム詳細 — 専門家向け {#algorithm-details-for-professionals}

### スカラークランプ (RFC 7748 §5) {#scalar-clamping-rfc-7748-5}

X25519 では、スカラーが以下を満たす必要があります:

```
scalar[0]  &= 248     // 下位3ビットをクリア
scalar[31] &= 127     // 最上位ビットをクリア
scalar[31] |=  64     // 上位2番目のビットをセット
```

効果:

1. 最上位ビットが固定される → 秘密スカラーに関わらずモンゴメリラダーの反復回数が一定になります。定数時間実行に不可欠です。
2. 下位3ビットをクリアすることで、スカラーがコファクタ（8）の倍数になる → 小位数ツイスト成分からの寄与をすべて除去します。
3. ビット254をセットすることでスカラー ≥ 2^254 が保証される → 弱いスカラーに対する一連の攻撃を退けます。

`secret_key_from_bytes` と `generate_secret_key` はこのクランプを自動的に適用します。呼び出し元がクランプされていないスカラーを目にすることはありません。

### モンゴメリラダー (RFC 7748 §5) {#montgomery-ladder-rfc-7748-5}

モンゴメリ曲線上のスカラー乗算 `k * P` は**モンゴメリラダー**を使用します:

```python
for each bit of k from msb to lsb:
    if bit == 0:  (X_1, X_2) = (ladder_double(X_1), ladder_add(X_1, X_2, base))
    else:         (X_1, X_2) = (ladder_add(X_1, X_2, base), ladder_double(X_2))
```

実際には、実装では**条件付きスワップ**（`cswap`）を使って両方の分岐を単一の定数時間コードパスに統合します。これが Curve25519 が安全に実装しやすいことで有名な理由です。

X25519 API は Curve25519 のスカラー乗算を `verum.x25519.scalar_mult` に委譲します。この操作は VBC 組み込みレジストリに登録されており、公開鍵導出と ECDH の両方を支えています。

### ベースポイント {#base-point}

RFC 7748 のベースポイントは `u = 9` です。`public_key(sk)` の計算はベースポイント上でラダーを実行します:

```
public = X25519_scalar_mult(sk, BASE_POINT)
       = sk * G on Curve25519   # モンゴメリ表現
```

`BASE_POINT` は `[Byte; 32]`（9 のリトルエンディアン表現）として公開されており、複数の公開鍵をバッチ検証する場合など、明示的に `sk * G` を計算したい場合に利用できます。

### オールゼロ出力の拒否 {#all-zero-output-rejection}

ピアが「低位数点」（Curve25519 上の小位数を持つ12個の点のいずれか）を送信すると、共有シークレット `sk * peer_pk` は**オールゼロの点**になります。これは以下の場合に発生し得ます:

- **偶発的** — 不正な実装がゴミのような鍵を生成した場合。
- **悪意のある攻撃** — TLS ハンドシェイクにおける特定の攻撃シナリオでは、`オールゼロの共有シークレット` により攻撃者がセッション鍵を既知の値に強制できます。

RFC 8446 §7.4.2 と RFC 7748 §6.1 はいずれも、オールゼロの共有シークレットを拒否することを義務付けています。Verum の `diffie_hellman` はこれを自動的に行い、`Result.Err(X25519Error.AllZeroOutput)` を返します。呼び出し元はこのエラーを致命的なハンドシェイク失敗として扱うべきです。

### サイズと変換 {#sizes-and-conversions}

3つの型はすべてワイヤ上では `[Byte; 32]` です:

- **秘密鍵**: クランプ済みスカラー、リトルエンディアンバイト列。決して公開しないでください。
- **公開鍵**: `sk * G` の u 座標（モンゴメリ X）。平文で送信して安全です。
- **共有シークレット**: `sk * peer_pk` の u 座標。使用前に HKDF を通してください。

### 寄与性（Contributory property）— `AllZeroOutput` が重要な理由 {#contributory-property-why-allzerooutput-matters}

RFC 7748 は、`X25519(k, u)` が `k * u` の u 座標**である**と規定しています。「退化した」u 値に対してこれを拒否すべきかどうかは規定していません。RFC はこの選択を「寄与的（contributory）」対「非寄与的（non-contributory）」と呼んでいます:

- **寄与的**（TLS 1.3 / QUIC の動作）: オールゼロの出力を拒否します。双方がシークレットに対して非自明な寄与をすることを要求します。
- **非寄与的**（Signal の動作）: オールゼロの出力を受け入れ、そこからさらに鍵を導出します。これにより、一方の参加者が単独で共有シークレットを決定できるようになります。

TLS 1.3 が必要とするため、デフォルトは寄与的です。非寄与的（Signal、一部の X3DH バリアント）が必要な場合は、`AllZeroOutput` を捕捉して続行してください。

---

## セキュリティ上の考慮事項 {#security-considerations}

`X25519.generate_secret_key()` は固定配列をオペレーティングシステムからの乱数で埋めます。両方の X25519 秘密鍵コンストラクタは、先頭バイトの下位3ビットをクリアし、末尾バイトの最上位ビットをクリアし、その次の上位ビットをセットします。`X25519.diffie_hellman` はスカラー乗算後に全32バイトをチェックし、オールゼロの結果に対して `X25519Error.AllZeroOutput` を返します。

### 呼び出し側で対処すべき事項 {#what-you-must-handle}

- **秘密鍵の保管。** クランプ済み32バイトスカラーは長期鍵と同等に機密性が高いデータです。安全なキーストアに保存し、破棄時にメモリをゼロ消去してください（`core.subtle.zeroize.secure_zero` については [`core.subtle`](/ja/docs/stdlib/subtle) を参照）。
- **後段の KDF。** 生の `X25519SharedSecret` を決してそのまま AEAD 鍵として使用しないでください。プロトコル固有のソルトおよび info コンテキストとともに HKDF に通してください（[`kdf`](/ja/docs/stdlib/security/kdf) を参照）。
- **リプレイ防止。** ECDH 単体ではリプレイ攻撃を防げません。ナンスまたはシーケンス番号と組み合わせてください。
- **認証。** エフェメラル同士の ECDH は前方秘匿性（perfect forward secrecy）を提供しますが、認証は**提供しません**。正しいピアと通信していることを確認する必要がある場合は、署名（Ed25519 または ML-DSA）と組み合わせてください。

### 低位数点攻撃の詳細 {#low-order-point-attack-in-detail}

ピアが以下を送信した場合:

- 単位元（`u = 0`）、
- 位数 2、4、または 8 のねじれ点の `y` 座標、または
- [Curve25519](https://cr.yp.to/ecdh.html) に記載された9つの特定の「小位数」u 座標のいずれか、

あなたの秘密鍵に関わらず `sk * peer_pk` は常に単位元に等しくなります。これは、共有シークレットがすべての参加者で同一になることを意味し、攻撃者はその値を知っていることになります。

`diffie_hellman` は結果を計算してオールゼロパターンと照合し、`AllZeroOutput` を返すことでハンドシェイクを安全に失敗させます。

### 認証なしの DH — 欠けている半分 {#unauthenticated-dh-the-missing-half}

X25519 は**機密性**（攻撃者が共有シークレットを知ることができない）を提供しますが、**認証**（攻撃者が中間者攻撃でピアになりすますことを防ぐ）は提供**しません**。実際のプロトコルでは ECDH を以下と組み合わせます:

- **証明書で署名されたエフェメラル鍵**（`CertificateVerify` を伴う TLS 1.3）。
- **事前共有アイデンティティ鍵**（Signal、Noise）。
- **TOFU / フィンガープリント検証**（SSH の known-hosts）。

`X25519` プリミティブ単体は、より大きな認証スタックの一層に過ぎません。双方にすでに認証済みチャネルがない限り、単独で使用しないでください。

---

## テストベクトル — RFC 7748 §6.1 {#test-vectors-rfc-7748-6-1}

```
alice_sk = 77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a
alice_pk = 8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a

bob_sk   = 5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb
bob_pk   = de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f

shared = 4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742
```

これらの値は RFC 7748 に由来し、スカラー乗算の期待結果を与えます。利用可能なクランプ操作は個別に検証できます。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/ecc/ed25519.vr`   | 純粋 Verum 製 Ed25519 署名（RFC 8032） |
| `core/security/ecc/p256.vr`      | 純粋 Verum 製 NIST P-256 ECDH および ECDSA（FIPS 186-5） |
| `core/security/ecc/x25519.vr`    | Curve25519 / X25519 モンゴメリラダー ECDH（RFC 7748） |
| `core/security/ecc/vrf.vr`       | 純粋 Verum 製 RFC 9381 準拠 ECVRF-EDWARDS25519-SHA512-TAI |
| `core/security/ecc/bls12_381.vr` | 純粋 Verum 製 BLS12-381 群演算、最適 Ate ペアリング、IETF 署名およびしきい値署名 |

## 関連モジュール {#related-modules}

- [`core.security.pq.ml_kem`](/ja/docs/stdlib/security/pq) — 耐量子ハイブリッド `X25519MLKEM768` のために X25519 と組み合わせて使用。
- [`core.security.kdf.hkdf`](/ja/docs/stdlib/security/kdf) — 共有シークレットは必ず HKDF で後処理してください。
- [`core.subtle`](/ja/docs/stdlib/subtle) — スカラーメモリの消去用 `core.subtle.zeroize.secure_zero`、および公開鍵を比較する場合の `core.subtle.constant_time.constant_time_eq`。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) — TLS 1.3 ハンドシェイクの key_share で X25519 を利用。

## 参考文献 {#references}

- [RFC 7748 — Elliptic Curves for Security](https://datatracker.ietf.org/doc/html/rfc7748)
- [RFC 8446 §4.2.8](https://datatracker.ietf.org/doc/html/rfc8446#section-4.2.8) — TLS 1.3 key_share
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC
- Bernstein, [Curve25519: new Diffie-Hellman speed records](https://cr.yp.to/ecdh/curve25519-20060209.pdf) (2006)
- [The fiat-crypto project](https://github.com/mit-plv/fiat-crypto) — 検証済み体演算の合成に関する研究
- [NIST SP 800-186](https://doi.org/10.6028/NIST.SP.800-186) — Recommendations for Discrete Logarithm-based Cryptography

---

## ECVRF — 検証可能ランダム関数 (RFC 9381) {#ecvrf-verifiable-random-function-rfc-9381}

VRF は「検証可能な」擬似ランダム関数です。秘密鍵の保持者が任意の入力に対して一意の出力と正当性の*証明（proof）*を生成し、公開鍵を持つ誰もがその証明を検証できます。出力は公開鍵に対してさえ偽造不可能かつ擬似ランダムです。

### VRF が使われる場面 {#where-vrfs-are-used}

* **公平なリーダー選出** — ラウンドシードに対する VRF によってブロック提案者を選出します。リーダーシップは検証可能でありながら、事前には予測不可能です。
* ステーク重み付き委員会における **抽選（Sortition）**（Algorand、drand）。
* **DNS における列挙防止** — NSEC5 はゾーンレコードの集合の存在を隠すために VRF を使用します。
* **宝くじ / VRF-NFT 配布** — 証明可能な形で公平なオンチェーン乱数。

### 暗号スイート {#ciphersuite}

`ECVRF-EDWARDS25519-SHA512-TAI` (RFC 9381 §5.5) — Edwards25519 群 + SHA-512 ハッシュ + try-and-increment 方式の hash-to-curve。これは `core.security.ecc.vrf` が提供する標準の ECVRF 暗号スイートです。

### ワイヤサイズ {#wire-sizes}

| オブジェクト | サイズ |
|--------|------|
| 秘密鍵 (= Ed25519 シード) | 32 B |
| 公開鍵 | 32 B |
| 証明 π (Γ‖c‖s = 32+16+32) | 80 B |
| 出力 β (正規 Γ エンコーディングの SHA-512) | 64 B |

### Ed25519 との鍵の再利用 {#key-reuse-with-ed25519}

32バイトの sk はビット単位で Ed25519 シードそのもの**であり**、32バイトの pk はビット単位で Ed25519 公開鍵そのもの**です**。ドメイン分離は、内部のすべてのハッシュに前置される ECVRF スイートタグ（`0x03`）によって行われるため、1つのアカウント鍵を両方のプロトコルでクロスプロトコル偽造なしに利用できます（RFC 9381 §3 でこの二重利用が推奨されています）。

### API {#api-1}

```verum
mount core.security.ecc.vrf.{
    Ecvrf, VrfSecretKey, VrfPublicKey, VrfProof, VrfOutput,
    VrfProveResult, VrfError,
};

let sk = Ecvrf.generate_secret_key();
let pk = Ecvrf.public_key(&sk);

// 証明 — 決定論的。同じ (sk, alpha) → 同じ (proof, β)。
let alpha = b"synarc/proposer-election/v1/epoch=42/slot=137";
let r = Ecvrf.prove(&sk, alpha);
//  r.proof : VrfProof  (80 B)
//  r.output: VrfOutput (64 B — 擬似ランダム)

// 検証 — 厳格モードの拒否 (s ≥ L, Γ が曲線外, 低位数 pk) は
// 型付きの VrfError として返される。
let beta = Ecvrf.verify(&pk, alpha, &r.proof)?;
assert_eq(beta, r.output);

// [0, modulus) の範囲の数値抽出 — 棄却サンプリングによりバイアスなし。
let leader_index: UInt64 = Ecvrf.output_to_int_below(&beta, validator_count);
```

### 決定論性 {#determinism}

Ed25519 署名と同様に、ECVRF の prove は**完全に決定論的**です。証明時に新たな乱数は使用しません。決定論的ナンスは SHA-512 を介して `sk` と `alpha` から導出されます（RFC 9381 §5.4.2.2）。

### 参考文献 {#references-1}

* [RFC 9381 — Verifiable Random Functions (VRFs)](https://www.rfc-editor.org/rfc/rfc9381.html)
* IRTF CFRG ドラフト履歴 — `draft-irtf-cfrg-vrf-15`（エラッタ修正済みで RFC 9381 に統合）。

---

## BLS12-381 — ペアリング対応しきい値署名 {#bls12-381-pairing-friendly-threshold-signatures}

BLS12-381 は、短い署名としきい値署名・集約署名の合成を必要とする現代のプロトコルで採用されているペアリング対応楕円曲線です。Eth2 PoS、Drand、Filecoin、Zcash Sapling/Orchard、Algorand コンパクト証明書、Chia などで採用されています。

### 曲線の概要 {#curve-summary}

* 素体 𝔽_p、p ≈ 2³⁸¹（古典セキュリティ約128ビット）。
* G1: 位数 r ≈ 2²⁵⁵ の E(𝔽_p) の素数位数部分群。圧縮点: **48 B**。
* G2: 同じ位数 r の E'(𝔽_p²) の素数位数部分群。圧縮点: **96 B**。
* GT: 𝔽_p¹² における r 乗根。ペアリングの終域。**576 B** (12 × 48 B)。
* ペアリング e: G1 × G2 → GT（最適 Ate ペアリング、約64ビット Miller ループ）。

### 2つの暗号スイート {#two-ciphersuites}

```verum
public type BlsCipherSuite is
    | MinPk     // G1 公開鍵 (48 B), G2 署名 (96 B) — Eth2 / Drand のデフォルト
    | MinSig;   // G2 公開鍵 (96 B), G1 署名 (48 B) — Filecoin StorageMarket
```

IETF ドラフトはこの両方を規定しています。`MinPk` はしきい値署名とマルチ署名バリデータ BFT の標準です（現代のすべてのバリデータセット型チェーンがこれを使用しています）。`MinSig` は個別の署名が支配的な場面での標準です。

集約内でスイートを混在させると実行時に `BlsError.AggregateMismatch` が発生します — これは本番環境における BLS のバグの大半を防ぐための重要なルールです。

### API サーフェス {#api-surface-2}

```verum
mount core.security.ecc.bls12_381.{
    BlsCipherSuite, G1Point, G2Point, GTElement, Scalar,
    BlsSecretKey, BlsPublicKey, BlsSignature, BlsProofOfPossession,
    BlsError,
    pairing, multi_pairing,
    aggregate_signatures, aggregate_public_keys,
    aggregate_verify, fast_aggregate_verify,
    threshold_combine, ThresholdId, ThresholdShare,
};

// 鍵生成。
let sk = BlsSecretKey.generate();                       // CSPRNG
let pk = sk.public_key(BlsCipherSuite.MinPk);

// 署名 + 検証。
let sig = sk.sign(BlsCipherSuite.MinPk, b"message");
sig.verify(&pk, b"message")?;

// マルチ署名（全員が同じ m に署名）。先に PoP（所有証明）が必要。
let pop  = sk.prove_possession(BlsCipherSuite.MinPk);
pk.verify_possession(&pop)?;
let sigs: List<BlsSignature> = [sig1, sig2, sig3];
let pks:  List<BlsPublicKey> = [pk1, pk2, pk3];
let agg_sig = aggregate_signatures(&sigs)?;
let agg_pk  = aggregate_public_keys(&pks)?;
fast_aggregate_verify(&pks, b"message", &agg_sig)?;

// 集約検証（各署名者が独自のメッセージを持つ）。
aggregate_verify(&public_keys, &messages, &agg_sig)?;
```

### `BlsError` {#blserror}

```verum
public type BlsError is
    | InvalidPoint(Text)
    | InvalidScalar
    | InvalidPublicKey
    | InvalidSignature(Text)
    | VerificationFailed
    | AggregateMismatch(Text)
    | ThresholdRebuildFailed(Text)
    | BackendNotReady;
```

`BlsError` は `Display`、`Debug`、`PartialEq`、および `Eq` を実装しており、8 つすべてのエラーバリアントにわたる直接的な等値アサーション（`==` / `!=`）およびフォーマットされた診断を可能にします。

### しきい値署名（t-of-n Shamir） {#threshold-t-of-n-shamir}

```verum
let share_sig = ThresholdShare.sign(
    &my_share_scalar,
    BlsCipherSuite.MinPk,
    ThresholdId { value: 7 },
    b"epoch-boundary-block-hash",
);

// t 個以上のシェアをグループ公開鍵の下での完全な署名に結合する。
// 異なるシェア ID 上での 𝔽_r におけるラグランジュ補間。
let group_sig = threshold_combine(&shares, threshold)?;
```

### Hash-to-curve {#hash-to-curve}

`G1Point.hash_to_curve(msg, dst)` および `G2Point.hash_to_curve(msg, dst)` は RFC 9380 §8.8.{1,2}（SSWU + XMD:SHA-256）を実装しています。DST タグは IETF ドラフト §4.2.3 に準拠して `BlsCipherSuite.dst()` により固定されています。

### 純粋 Verum 実装 {#pure-verum-implementation}

`core/security/ecc/bls12_381.vr` は、FFI ゼロ、C/C++ シムゼロ、未登録組み込み関数ゼロの完全な **100% 純粋 Verum** 実装です。

- **体および拡大体タワー演算**：`UInt64` 上の 32 ビットリム CIOS モンゴメリ算術（`F_p` 用 12 リム、`F_r` 用 8 リム）および完全な拡大体タワー `F_{p^2} -> F_{p^6} -> F_{p^12}`。
- **群法則と部分群チェック**：完全射影座標による `E_1` / `E_2` 加算公式、高速な `G1` / `G2` 部分群所属検査、および 11-同種写像／3-同種写像マップと余因子除去を備えた RFC 9380 SSWU hash-to-curve。
- **ペアリングと署名**：最適最終べき乗を備えた最適 Ate ペアリング（`pairing`）およびマルチペアリング（`multi_pairing`）、IETF draft-05 BLS 署名／検証、所有証明（`prove_possession` / `verify_possession`）、署名および公開鍵の集約、ならびに `t`-of-`n` Shamir しきい値復元（`threshold_combine`）。
- **Tier 1 AOT でのネイティブ実行**：点解凍（`G1Point.from_compressed` / `G2Point.from_compressed`）、最適 Ate ペアリング、マルチペアリング、および双線形性は、ドキュメント化された OS ABI の外側で libc を使用せず Tier 0 に加えて Tier 1 AOT でもネイティブに実行されます。

### 参考文献 {#references-2}

* [draft-irtf-cfrg-bls-signature-05](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bls-signature/) — IETF BLS 署名
* [draft-irtf-cfrg-pairing-friendly-curves-11](https://datatracker.ietf.org/doc/draft-irtf-cfrg-pairing-friendly-curves/) — BLS12-381 パラメータの固定
* [RFC 9380](https://www.rfc-editor.org/rfc/rfc9380.html) — 楕円曲線へのハッシュ化
* Bowe, "[BLS12-381: New zk-SNARK Elliptic Curve Construction](https://electriccoin.co/blog/new-snark-curve/)" (2017)
* Boneh, Drijvers, Neven, "[Compact Multi-Signatures for Smaller Blockchains](https://eprint.iacr.org/2018/483)" (2018) — ローグ鍵攻撃対策手法
