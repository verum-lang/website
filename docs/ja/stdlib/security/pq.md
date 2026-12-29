---
sidebar_position: 8
title: "pq — 耐量子暗号 (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber)、FIPS 204 (ML-DSA / Dilithium)、FIPS 205 (SLH-DSA / SPHINCS+) — 耐量子 KEM および電子署名。"
status: partial
status_detail: "Ring 5（domain）。純粋 Verum による FIPS 203 ML-KEM、FIPS 204 ML-DSA、および FIPS 205 SLH-DSA の実装。core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} はインタプリタ下で合格しており、ネイティブ AOT パリティは個別に追跡されています。"
locale: "ja"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/ja/docs/stdlib/security/pq"
---

# `core.security.pq` — 耐量子暗号 {#core-security-pq-post-quantum-cryptography}

**Ring 5（`domain`）— 純粋 Verum による NIST 耐量子鍵カプセル化および電子署名**

:::info{title="純粋 Verum 実装"}

3 つの NIST 耐量子標準すべて — **ML-KEM**（FIPS 203）、**ML-DSA**（FIPS 204）、および **SLH-DSA / SPHINCS+**（FIPS 205、SHA-2 および SHAKE の全 12 パラメータセット） — は、Verum の SHA-2、SHA-3、SHAKE、および CSPRNG モジュールを用いて `core/security/pq/` 内に純粋な Verum で直接実装されており、C/C++ シムや未登録のランタイム組み込み関数を一切使用していません。

:::


## クイックスタート {#quick-start}

純粋な Verum で決定論的な FIPS 203 ML-KEM-768 の鍵生成、カプセル化、およびカプセル化解除のラウンドトリップを実行します：

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## なぜ今、耐量子暗号なのか？ {#why-post-quantum-now}

古典的な公開鍵暗号（RSA、ECDH、ECDSA）は、素因数分解および離散対数問題の計算困難性によって保護されています。十分に大規模な量子コンピューター上で動作する **Shor のアルゴリズム**は、これら両方を多項式時間で解きます。そのような量子コンピューターは現在存在しませんが、次の事情があります。

- 「今記録して、後で復号する（Record now, decrypt later）」— 今日の TLS ハンドシェイクを記録している攻撃者は、量子コンピューターが登場した時点でそれらを復号できます。長い機密保持期間を持つデータ（医療記録、国家機密）は、*今日すでに*リスクに晒されています。
- NIST は 2024 年 8 月に 3 つの PQ 標準を最終化しました。ブラウザーや主要 CDN はすでに本番環境にデプロイしています。
  - Chrome 131+（デフォルトで X25519MLKEM768）。
  - Cloudflare（HTTPS トラフィック全体に広く展開）。
  - Apple iMessage（PQ3 ロールアウト）。

Verum は 2024 年 8 月に最終化された 3 つの NIST PQ 標準すべてを搭載しています。

| 標準 | 目的 | 役割 |
|---|---|---|
| **FIPS 203 — ML-KEM**（Module-Lattice KEM、旧 Kyber） | 鍵カプセル化メカニズム | 古典的 ECDH の置換 / ハイブリッド |
| **FIPS 204 — ML-DSA**（Module-Lattice DSA、旧 Dilithium） | 電子署名 | 古典的 RSA / ECDSA の置換 |
| **FIPS 205 — SLH-DSA**（ステートレスハッシュベース DSA、旧 SPHINCS+） | 電子署名 | ML-DSA の代数的構造に対する破綻へのヘッジ — 安全性はハッシュの衝突耐性のみに依拠 |

## PQ 暗号が必要になるのはいつか？ {#when-do-i-need-pq-crypto}

現在、「今収集して後で復号する（harvest-now-decrypt-later）」攻撃への防御を必要とするプロトコル向けには、`core.security.ecc.x25519`、`core.security.pq.ml_kem`、および `core.security.kdf.hkdf` を用いて**ハイブリッド** `X25519 + ML-KEM-768` 鍵交換を構成してください（注記：`core.net.tls` / `core.net.tls13` は現在、古典的な `X25519` および `Secp256r1` をネゴシエートしており、TLS 1.3 ハンドシェイクへの `X25519MLKEM768` の組み込みはまだ行われていません）。

ハイブリッドとは、X25519 と ML-KEM-768 を同時に実行し、2 つの共有秘密を HKDF で結合することを意味します。どちらか一方のスキームが安全である限り安全であり、次の両方に対する二重の備えとなります。

- ML-KEM に対する古典的解読（PQ スキームは新しく、研究年数が少ない）。
- X25519 に対する量子解読（長期的脅威）。

証明書やソフトウェア更新の署名については、エコシステムはまだ移行期にあります。ML-DSA は FIPS 承認済みですが、現在それを使用している X.509 チェーンはごくわずかです（証明書の圧縮やサイズがデプロイの障壁となっています）。両端を自身で制御できる内部サービス間認証には ML-DSA を使用し、パブリック PKI については CA エコシステムが追いつくまで見送ってください。

## アーキテクチャ：純粋 Verum {#architecture-pure-verum}

3 つの耐量子モジュールはすべて、C/C++ 中間層や外部 FFI 依存なしで純粋な Verum で直接実装されています。

- `core/security/pq/ml_kem.vr` — `core.hash.crypto.sha3`（`Sha3_256`、`Sha3_512`、`Shake128`、`Shake256`）および `core.random.secure` 上の NTT 多項式演算を備えた FIPS 203 ML-KEM-512/768/1024。
- `core/security/pq/ml_dsa.vr` — NTT 演算、棄却サンプリング、ヘッジ付き／決定論的署名、およびコンテキスト付き署名・検証を備えた FIPS 204 ML-DSA-44/65/87。
- `core/security/pq/sphincs_plus.vr` — 厳密に反復的で再帰を一切使用しない treehash 構築による、全 12 パラメータセット（SHA-2 および SHAKE、`s`/`f`）対応の FIPS 205 SLH-DSA。

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### ML-KEM とは？ {#what-is-ml-kem}

**鍵カプセル化メカニズム**（KEM）は、公開鍵暗号の 2 メッセージ版バリアントです。

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   pk_A を使用、 │
                                  │   (ct, ss) を  │
                                  │     生成       │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  sk_A を使用、│
   │  ss を復元    │
   └──────────────┘
```

`ss` は共有秘密（ML-KEM では 32 バイト）です。公開鍵（PK）を 1 回、暗号文（CT）を 1 回やり取りすると、双方が `ss` を持ちます。ECDH とは異なり、これは非対称であり、`sk_A` の保持者のみがカプセル化解除（decapsulate）できます。

### パラメータセット {#parameter-sets}

FIPS 203 §8 は 3 つのパラメータセットを定義しています。

| バリアント | NIST カテゴリ | 安全性 | PK | SK | CT | 用途 |
|---|---|---|---|---|---|---|
| ML-KEM-512 | カテゴリ 1 | ~128-bit | 800 B | 1632 B | 768 B | サイズ制約あり |
| ML-KEM-768 | カテゴリ 3 | ~192-bit | 1184 B | 2400 B | 1088 B | **推奨デフォルト**（TLS） |
| ML-KEM-1024 | カテゴリ 5 | ~256-bit | 1568 B | 3168 B | 1568 B | 高い安全余裕 |

TLS 1.3 / QUIC ハイブリッドの `X25519MLKEM768` は、安全余裕とハンドシェイク帯域幅のバランスを取るため、中央のバリアントを使用します。

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // 長さ定数
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // 操作
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // 長さ = variant.public_key_len()
    public secret_key: List<Byte>,    // 長さ = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // 長さ = variant.ciphertext_len()
    public shared_secret: List<Byte>, // 長さ = 常に 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// 決定論的 FIPS 203 内部エントリポイント（既知回答テスト用）：
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

バリアントのヘルパーメソッドは次のとおりです。

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // 常に 32
}
```

### エラー {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // まれ — 不正な形式の入力の場合のみ
```

注記：正しいデプロイ環境では、**純粋に不正な暗号文に対してカプセル化解除が失敗することはありません**。ML-KEM は藤崎・岡本（Fujisaki-Okamoto）変換によって IND-CCA2 安全であり、攻撃者の暗号文は決定論的な「暗黙的拒否（implicit-rejection）」共有秘密を生成します。ピアはその秘密を使用するため、観測可能なエラーではなく下流での認証不一致につながります。これにより選択暗号文オラクル攻撃から保護されます。

### クイックスタート — 完全な PQ-KEM ラウンドトリップ {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Alice が鍵ペアを生成します。
    let alice = ml_kem_keygen(v)?;

    // 2. Alice が alice.public_key を公開し、Bob が取得します。
    // … ワイヤ転送 …

    // 3. Bob が Alice の PK に対してカプセル化します。
    //    送信する暗号文と、保持する共有秘密を得ます。
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … bob_enc.ciphertext を Alice に送信 …

    // 4. Alice が秘密鍵でカプセル化解除します。
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### X25519 を用いた PQ ハイブリッド KEX {#pq-hybrid-kex-with-x25519}

標準的な TLS 1.3 / QUIC パターンは次のとおりです。

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// クライアントは古典共有と PQ 共有の両方を提示します。
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// ワイヤ上で送信されるクライアントの `key_share` = ecdh_pk || pq_kp.public_key

// サーバーが受信してカプセル化し、両方の共有を返送します。
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// 結合：「ハイブリッド」共有秘密は ecdh_ss || pq_ss で、その後 HKDF を適用します。
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

ハイブリッド耐量子鍵合意を必要とするアプリケーションは、`X25519`、`ml_kem`、および `hkdf_sha256` 上にこの組み合わせを直接組み込むことができます（`core.net.tls` の組み込み TLS 1.3 ハンドシェイクは現在 `X25519` および `Secp256r1` をネゴシエートします）。

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### ML-DSA とは？ {#what-is-ml-dsa}

電子署名スキームです。Alice が自分の秘密鍵でメッセージに署名し、彼女の公開鍵を保持する誰でもその署名を検証できます。ECDH/ML-KEM（二者間の共有秘密）とは異なり、署名は*公的検証可能性（public verifiability）*を持ちます。

### パラメータセット {#parameter-sets-1}

FIPS 204 §3.6：

| バリアント | NIST カテゴリ | 安全性 | PK | SK | Sig | 用途 |
|---|---|---|---|---|---|---|
| ML-DSA-44 | カテゴリ 2 | ~128-bit | 1312 B | 2560 B | 2420 B | サイズ制約あり |
| ML-DSA-65 | カテゴリ 3 | ~192-bit | 1952 B | 4032 B | 3309 B | **推奨デフォルト** |
| ML-DSA-87 | カテゴリ 5 | ~256-bit | 2592 B | 4896 B | 4627 B | 高い安全余裕 |

署名は古典的手法（ECDSA P-256 署名 = 64 バイト）よりもはるかに大きくなります。証明書チェーンは顕著な帯域幅コストとなり、これが現在パブリック PKI における主な導入の障壁となっています。

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // 定数
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // 操作
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

`ml_dsa_verify` は `Result<Bool, PqError>` を返す点に注意してください。

- `Result.Ok(true)` — 署名は有効です。
- `Result.Ok(false)` — 署名は無効です（署名長の誤りや 255 バイトを超えるコンテキストを含みます）。
- `Result.Err(PqError.InvalidKeyLength { ... })` — 公開鍵長の誤りです。

### クイック例 {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // 署名者
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // 検証者（別パーティ、すでに kp.public_key を保持している）
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### ヘッジ付き署名 {#hedged-signing}

FIPS 204 §6 は**決定論的（deterministic）**署名と**ヘッジ付き（hedged）**署名の両方を定義しています。Verum の `ml_dsa_sign` はヘッジ付き署名を使用します。各署名はランタイム CSPRNG から新しい乱数をサンプリングし、メッセージハッシュと結合します。これにより、両モードのセキュリティ特性を維持したまま、決定論的署名に対するフォールトインジェクション攻撃を防御します。

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### SPHINCS+ とは {#what-is-sphincs}

*ステートレスなハッシュベース*の電子署名スキームです。安全性は基盤となるハッシュ関数の**衝突耐性 + 第 2 原像計算困難性**のみに依拠しており、それ以外のものには一切依存しません。代数的構造も、格子の仮定も、数論的難問も使用しません。

これにより、SPHINCS+ は利用可能な中で最も保守的な PQ オプションとなっています。既知の量子アルゴリズム（Grover および Brassard のバリアント）でも攻撃計算量は汎用的な $O(2^{n/2})$ に抑えられ、これはすべてのハッシュベースプリミティブが直面する同じ下限です。格子暗号解読が予想以上に急速に進歩し ML-DSA が破られた場合でも、SPHINCS+ は同じ失敗モードを共有しないフォールバックとなります。

### ML-DSA とのトレードオフ {#trade-offs-vs-ml-dsa}

| 特性 | SPHINCS+ | ML-DSA |
|---|---|---|
| 公開鍵 | 32–64 B | 1.3–2.6 KB |
| 秘密鍵 | 64–128 B | 2.5–4.9 KB |
| 署名 | 7.8–49.9 KB | 2.4–4.6 KB |
| 署名スループット | 低速（~3–100 ms） | 高速（~0.5–2 ms） |
| 検証スループット | 高速（~30–200 µs） | 高速（~50–200 µs） |
| 安全性仮定 | ハッシュの衝突耐性のみ | 格子（M-LWE / M-SIS） |

ほとんどの本番デプロイでは、主要な署名として ML-DSA を使用し、ヘッジとして SPHINCS+ を使用します（たとえば、両方のスキームで相互署名する X.509 ハイブリッド証明書など）。アプリケーションはその結合を信頼でき、攻撃者は両方を破らなければなりません。

### 12 個のパラメータセット {#twelve-parameter-sets}

12 個の標準化されたパラメータセット（FIPS 205 §10.1 表 2）：

* **ハッシュファミリー** — SHA-2 または SHAKE。
* **セキュリティレベル** — 128 / 192 / 256 ビット PQ。
* **バリアント** — `s`（小さい署名、署名は低速）または `f`（高速署名、大きい署名）。

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

バリアントごとのサイズアクセサは ML-DSA と対称です。

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3, または 5
    public fn is_fast(&self) -> Bool;          // `f` バリアントなら true
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### ヘッジ付き署名（デフォルト） {#hedged-signing-default}

`slh_dsa_sign` は FIPS 205 Alg. 19/22 に準拠したヘッジ付き署名です。`core.random.secure.secure_random_bytes(n)` から新しい `n` バイトの乱数（`opt_rand`）を取得し、`PRF_msg(SK.prf, opt_rand, M')` に直接渡します。CSPRNG が `n` バイト未満しか返さない場合は `PK.seed`（決定論的モード）にフォールバックします。署名は引き続き有効であり、失われるのはフォールトインジェクション耐性のみです。決定論的エントリポイント（`slh_dsa_sign_deterministic`）およびコンテキスト付きエントリポイント（`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`）もエクスポートされています。

### どのバリアントをいつ選ぶべきか {#when-to-choose-which-variant}

| シナリオ | 推奨 |
|---|---|
| オンチェーンの公開鍵予算が極めて小さい；1 回限りの署名 | `SlhDsaSha2_128s` |
| 高スループットのログストリーミング向け高速署名 | `SlhDsaSha2_128f` |
| 最上位の 256 ビット PQ 下限；1 回署名・多数検証 | `SlhDsaSha2_256s` |
| オール SHAKE 暗号スタック | 対応する `SlhDsaShake_*` |

---

## セキュリティ上の考慮事項 {#security-considerations}

### ML-KEM における暗黙的拒否 {#implicit-rejection-in-ml-kem}

ML-KEM の `decapsulate` は、正しい長さの適切な形式の入力に対して、明確な「無効な暗号文」エラーを**決して**返しません。ゴミのような暗号文を送信した攻撃者は、決定論的な共有秘密（具体的には `Hash(sk, ct)`）を受け取りますが、sk なしではそれを予測できません。

これが藤崎・岡本変換の重要な特性です。「誤った」共有秘密を下流で使用することで、カプセル化解除から遠く離れた場所で認証失敗が発生し、攻撃者に一切の情報を与えません。

プロトコルは返された共有秘密をそのまま使用し続け、通常の AEAD 認証を失敗させなければなりません。「おかしいように見える」暗号文を早期に拒否する特別処理を**行わないでください**。それは情報を漏洩させます。

### 鍵の保管 {#key-storage}

- ML-KEM 秘密鍵は 1.6–3.2 KiB あり、32 バイトの ECDH スカラーのような単一の密な値ではありません。慎重に保管し、他の鍵と一部を入れ替えたりしないでください。
- ML-DSA 秘密鍵は 2.5–4.9 KiB です。
- 破棄（drop）時にメモリを消去してください。長期鍵にはハードウェアキーストアを優先してください。

### サイドチャネル {#side-channels}

- 3 つのスキームはすべて純粋 Verum で定数時間規律に従って実装されており、格子演算およびハッシュ木演算は秘密ビットによる分岐を回避します。
- 多項式乗算（ホットパス）には、本質的に定数時間実行である数論変換（NTT）を使用しています。
- 秘密ビットでインデックス付けされるテーブルはゼロです。

### 古典暗号とのハイブリッド — 推奨 {#hybrid-with-classical-recommended}

どちらの PQ スキームも、RSA や ECC のような数十年にわたる暗号解読の精査を受けていません。コミュニティの合意（NIST、IETF、Chrome、Cloudflare など）は、当面の間は**ハイブリッド**をデプロイすることです。たとえ ML-KEM の破綻が発見されたとしても、古典的な X25519 レッグがハンドシェイクの安全性を保ちます。

プロトコルがハイブリッド鍵交換を必要とする場合は常に `X25519` + `ml_kem` + `hkdf_sha256` を組み合わせて構成してください（`core.net.tls` は現在、古典的な `X25519` および `Secp256r1` をネゴシエートします）。

### 署名のリプレイ {#signature-replay}

ML-DSA は誰がメッセージに署名したかの*否認防止*を提供しますが、リプレイ防止は提供**しません**。リプレイが懸念される場合は、署名対象メッセージに常に一意な識別子（ナンス、タイムスタンプ、シーケンス番号）を含めてください。

---

## パフォーマンス特性 {#performance-characteristics}

3 つのスキームはすべて、外部 C ライブラリを使用せず純粋 Verum の NTT、SHA-2、および SHA-3/SHAKE 実装を通じて実行されます。ML-KEM 操作はネイティブコードでサブミリ秒で完了します（X25519 ECDH より数倍低速）。ML-DSA の署名は棄却サンプリングループによりレイテンシが変動します。SLH-DSA の `f` バリアントは署名サイズが大きくなる代わりに署名レイテンシを最適化し、`s` バリアントは署名サイズを最小化します。

## テストベクター {#test-vectors}

公開されている NIST ACVP の既知解ベクターは ML-KEM、ML-DSA、および SLH-DSA を網羅しています。

- [NIST ACVP 耐量子暗号](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

適合性テストディレクトリは `core-tests/security/pq/ml_kem`、`core-tests/security/pq/ml_dsa`、および `core-tests/security/pq/sphincs_plus` に配置されています（インタプリタ下で合格しており、ネイティブ AOT パリティは個別に追跡されています）。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 パラメータセット |
| `core/security/pq/mod.vr`          | パブリック再エクスポート |

## 関連モジュール {#related-modules}

- [`core.security.ecc.x25519`](/ja/docs/stdlib/security/ecc) — PQ ハイブリッド KEX のために ML-KEM とペアで使用します。
- [`core.security.kdf.hkdf`](/ja/docs/stdlib/security/kdf) — HKDF 経由でハイブリッド共有秘密を結合します。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) — TLS 1.3 トランスポート（現在 `X25519` および `Secp256r1` をネゴシエートします）。

## 参考文献 {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — TLS ハイブリッド設計
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
