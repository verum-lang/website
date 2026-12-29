---
sidebar_position: 4
title: "kdf — HKDF、PBKDF2、および Argon2id"
description: "鍵導出関数 — HKDF (RFC 5869)、PBKDF2-HMAC (RFC 8018)、およびメモリハードな Argon2id (RFC 9106)。"
status: partial
status_detail: "HKDF と PBKDF2 は Ring 1.5（byte-primitive）に属し、インタプリタ下で合格しています（core-tests/security/kdf/{hkdf, pbkdf2}）。Argon2id は Ring 5（domain）に属し、core-tests/security/kdf/argon2 は適合性インベントリにおいて unverified のままです。"
locale: "ja"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "cb495c5d8efa7ffa"
slug: "/ja/docs/stdlib/security/kdf"
---

# `core.security.kdf` — 鍵導出関数 {#core-security-kdf-key-derivation-functions}

**Ring 1.5（`hkdf`、`pbkdf2`）/ Ring 5（`argon2`）— 純粋 Verum による鍵導出およびパスワードストレッチング関数群**

| サブモジュール | 標準規格 | Ring | 入力エントロピー | 典型的な用途 |
|---|---|---|---|---|
| `core.security.kdf.hkdf` | RFC 5869 | Ring 1.5 | 高エントロピー IKM（ECDH、CSPRNG、HSM） | TLS 1.3 / QUIC 鍵スケジュール、ドメイン分離されたサブ鍵 |
| `core.security.kdf.pbkdf2` | RFC 8018 §5.2 | Ring 1.5 | 低エントロピーパスワード | FIPS 140 パスワードストレッチング、SCRAM-SHA-256、レガシー KDF |
| `core.security.kdf.argon2` | RFC 9106 (v0x13) | Ring 5 | 低エントロピーパスワード | 現代的なメモリハードパスワードハッシュ化および鍵導出 |

## クイックスタート {#quick-start}

`hkdf_sha256` を使用して、共有の入力鍵材料からドメイン分離された独立な 32 バイト鍵を導出します：

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};

fn main() {
    let salt: &[Byte] = b"verum-kdf-salt";
    let ikm: &[Byte] = b"high-entropy-input-keying-material";
    let info: &[Byte] = b"verum-session-key-v1";

    let mut derived: List<Byte> = [];
    hkdf_sha256(salt, ikm, info, 32, &mut derived).unwrap();
    assert_eq(derived.len(), 32);

    // 独立したドメイン分離コンテキストにより異なる鍵が生成される
    let mut other: List<Byte> = [];
    hkdf_sha256(salt, ikm, b"verum-mac-key-v1", 32, &mut other).unwrap();
    assert(derived != other);
    print(f"hkdf derived {derived.len()} bytes\n");
}
```

## KDF とは何か、なぜ必要か {#what-is-a-kdf-and-why-do-we-need-one}

**鍵導出関数（Key Derivation Function: KDF）** は、1つのシークレットを多数のシークレットに変換します。たとえば Diffie-Hellman 鍵交換の出力、マスターパスワード、あるいは HSM から読み込んだシークレットといった「ルート」シークレットがあり、そこから次のようなものを導出したいとします:

- AEAD 暗号化鍵、
- 別の MAC 鍵、
- IV / ナンス、
- アプリケーション固有のサブ鍵（セッションごと、テナントごとなど）、

しかも、これらはすべて暗号学的に独立している必要があります。ルートシークレットを単に分割するだけでは不十分です。ルートが128ビットなのに256ビットの鍵が3つ必要な場合はどうでしょうか。1つのサブ鍵が漏洩しても他の鍵が危殆化しないよう、サブ鍵間の暗号学的独立性が必要な場合はどうでしょうか。

KDF はまさにこの問題を解決します。以下の入力を与えます:

1. **入力鍵材料（IKM: Input Keying Material）** — ルートシークレット、
2. オプションの **ソルト（salt）** — 多様化のために使われる非秘密の文字列、
3. 出力ごとの **info** 文字列 — ドメイン分離タグ、
4. **希望する出力長**。

すると KDF は、暗号学的に強力で独立に見える出力バイト列を返します。異なる `info` 値を与えると、同じ IKM から互いに独立な鍵が得られます。現在の暗号技術では、出力から IKM を復元したり、ある出力から別の出力を予測したりする方法はありません。

## HKDF — 標準的な解 {#hkdf-the-standard-answer}

世の中にはいくつかの KDF（PBKDF2、Argon2、scrypt、KDF1、KDF2、X9.63）が存在します。ほとんどの現代的なプロトコルにおける正解は、[RFC 5869](https://datatracker.ietf.org/doc/html/rfc5869) で定義されている **HKDF** です:

- 標準化されている。
- HMAC から構築されているため、その安全性は下位のハッシュ関数の安全性に帰着する。
- 任意の出力長をサポートする。
- TLS 1.3 の鍵スケジュール、QUIC の鍵生成、Signal Protocol、最新の OAuth トークン導出、WireGuard、Noise フレームワークなどで使用されている。

**PBKDF2 / Argon2 / scrypt は別物です** — これらは意図的に低速になるよう設計された*パスワードベース*の KDF です。セッション鍵の導出ではなく、パスワードに対して使用してください。HKDF は、すでに高いエントロピーを持つ IKM（DH 共有シークレット、ランダムバイト列）が手元にある場合のためのものです。

## 2段階構成: Extract の後に Expand {#two-stage-extract-then-expand}

HKDF は2つの段階で動作します:

```
           ┌─────────────┐        ┌──────────────┐
  IKM  ───▶│   EXTRACT   ├──PRK──▶│    EXPAND    ├───▶ output bytes
  salt ───▶│  HMAC-based │        │  HMAC-based  │
           └─────────────┘        └──────────────┘
                                          ▲
                                    info  │
                                  length  │
```

**Extract** は、エントロピーが均一でない可能性のある入力（IKM + salt）を、固定サイズの一様分布した*擬似ランダム鍵*（PRK: Pseudorandom Key）に圧縮します。

**Expand** は、その PRK とコンテキスト（`info`）を受け取り、HMAC の連鎖を通じて要求されたバイト数の出力を生成します。

これらを1回の呼び出しにまとめる（`hkdf_sha256(salt, ikm, info, len, out)`）ことも、複数の異なる `info` コンテキストに対して PRK を再利用したい場合に別々に呼び出すこともできます。

## API {#api}

```verum
mount core.security.kdf.hkdf.{
    HkdfError,
    // SHA-256 バリアント
    hkdf_extract_sha256, hkdf_expand_sha256, hkdf_sha256,
    MAX_EXPAND_OUTPUT_256,
    // SHA-384 バリアント
    hkdf_extract_sha384, hkdf_expand_sha384, hkdf_sha384,
    MAX_EXPAND_OUTPUT_384,
    // SHA-512 バリアント
    hkdf_extract_sha512, hkdf_expand_sha512, hkdf_sha512,
    MAX_EXPAND_OUTPUT_512,
};
```

### Extract — 固定サイズの PRK を返す {#extract-returns-prk-of-fixed-size}

```verum
public fn hkdf_extract_sha256(salt: &[Byte], ikm: &[Byte]) -> [Byte; 32];
public fn hkdf_extract_sha384(salt: &[Byte], ikm: &[Byte]) -> [Byte; 48];
public fn hkdf_extract_sha512(salt: &[Byte], ikm: &[Byte]) -> [Byte; 64];
```

- `salt = &[]` は RFC 5869 §2.2 に従い、ハッシュ出力長（32/48/64 バイトの 0x00）のゼロ埋め文字列として扱われます。これでも安全ですが、ソルトなしの HKDF はソルトありよりわずかに弱いため、利用可能であれば常にソルトを渡してください。

### Expand — 最大 255 × HashLen までの任意の出力長 {#expand-any-output-length-up-to-255-hashlen}

```verum
public fn hkdf_expand_sha256(
    prk: &[Byte],     // 32 バイト以上 (HashLen) でなければならない
    info: &[Byte],    // ドメイン分離コンテキスト（空でも可）
    length: Int,      // ≤ 255 * 32 = 8160
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_expand_sha384 — prk ≥ 48, length ≤ 255 * 48 = 12240
// hkdf_expand_sha512 — prk ≥ 64, length ≤ 255 * 64 = 16320
```

### 統合呼び出し — Extract と Expand を1回で実行 {#combined-extract-expand-in-one-call}

```verum
public fn hkdf_sha256(
    salt: &[Byte], ikm: &[Byte],
    info: &[Byte], length: Int,
    out: &mut List<Byte>,
) -> Result<(), HkdfError>;

// hkdf_sha384 / hkdf_sha512 — 同一のシグネチャ形状、異なるハッシュ
```

### エラー {#errors}

```verum
public type HkdfError is
    | OutputTooLong { public requested: Int, public limit: Int }
    | InvalidPrk { public len: Int };
```

- `OutputTooLong` — 255 × HashLen バイトを超える長さを要求しました。解決策: より幅の広いハッシュ（SHA-512: 16320 B）を使用するか、異なる `info` 値で2つの PRK を使用してください。
- `InvalidPrk` — `expand` に渡された PRK が HashLen より短いです。`extract` をバイパスした場合にのみ発生します。

### 定数 {#constants}

```verum
MAX_EXPAND_OUTPUT_256  // 255 * 32 = 8160
MAX_EXPAND_OUTPUT_384  // 255 * 48 = 12240
MAX_EXPAND_OUTPUT_512  // 255 * 64 = 16320
```

## クイックスタート — 共有シークレットからのセッション鍵導出 {#quick-start-deriving-session-keys-from-a-shared-secret}

```verum
mount core.security.kdf.hkdf.{hkdf_sha256};
mount core.security.ecc.x25519.{X25519, X25519SecretKey, X25519PublicKey};

fn establish_session(my_sk: &X25519SecretKey, peer_pk: &X25519PublicKey)
    -> Result<SessionKeys, Error>
{
    // ステップ 1. Diffie-Hellman で32バイトの共有シークレット (IKM) を得る。
    let shared = X25519.diffie_hellman(my_sk, peer_pk)?;

    // ステップ 2. HKDF を使って暗号化用 + 認証用 + ナンスソルト用の
    //             別々の鍵を導出する。ドメイン分離のためにそれぞれ異なる
    //             `info` 文字列を指定する。
    let mut aead_key: List<Byte> = List.with_capacity(32);
    let mut mac_key:  List<Byte> = List.with_capacity(32);
    let mut nonce_iv: List<Byte> = List.with_capacity(12);

    // ソルト: 秘密でない任意の値（セッション ID、ハンドシェイク記録、
    // プロトコル識別子など）。ここでは定数ラベルを使用。
    let salt = b"my-protocol-v1";

    hkdf_sha256(salt, shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Result.Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
}
```

3つの `info` 文字列（`"aead key"`、`"mac key"`、`"nonce iv"`）が**ドメイン分離**を提供します — 3つの鍵すべてが同じ共有シークレットから導出されていても、`expand` 内の HMAC チェーンによって互いに暗号学的に独立であることが保証されます。

## Extract による PRK の複数回 Expand への再利用 {#extract-reuse-prk-for-several-expands}

`extract` を再実行せずに同じ IKM から複数の鍵を導出したい場合:

```verum
fn derive_suite_of_keys(master: &[Byte]) -> Result<SessionKeys, HkdfError> {
    // 1回だけ Extract する。
    let prk = hkdf_extract_sha256(b"session-salt", master);

    // 異なる info で何度も Expand する。
    let mut k1: List<Byte> = List.with_capacity(32);
    let mut k2: List<Byte> = List.with_capacity(32);
    let mut k3: List<Byte> = List.with_capacity(16);
    hkdf_expand_sha256(&prk, b"enc", 32, &mut k1)?;
    hkdf_expand_sha256(&prk, b"mac", 32, &mut k2)?;
    hkdf_expand_sha256(&prk, b"iv",  16, &mut k3)?;

    Result.Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
}
```

このパターンは、TLS 1.3 がハンドシェイクで導出された単一の PRK から鍵スケジュール全体を導出する仕組みそのものです。


## アルゴリズム — 専門家向け {#algorithm-for-professionals}

### Extract (RFC 5869 §2.2) {#extract-rfc-5869-2-2}

```
PRK = HMAC-Hash(salt, IKM)
```

`salt` が空の場合は、ソルトとして `HashLen` バイトのゼロを使用します。出力長は `HashLen` バイトです。

### Expand (RFC 5869 §2.3) {#expand-rfc-5869-2-3}

```
N = ceil(L / HashLen)
T(0) = empty string
T(i) = HMAC-Hash(PRK, T(i-1) || info || i)   # i は1バイト
OKM  = T(1) || T(2) || ... || T(N), L バイトに切り詰め
```

`i` は 1 から始まる1バイトのカウンタです。`N ≤ 255` という制約により、出力は最大 `255 × HashLen` バイトに制限されます。

この連鎖構造（`T(i)` が `T(i-1)` に依存すること）が、並列攻撃による弱体化に対する HKDF の耐性を与えています。

### なぜ単なる HMAC(PRK, info) ではいけないのか {#why-not-just-hmac-prk-info}

それは出力が32バイト固定になり、任意長に対応できないためです。HKDF-Expand は HMAC をカウンタモード構成でラップすることで、最大 255 × HashLen までの任意の長さの要求を可能にしています。

### なぜ HMAC(PRK, info || i) ではなく連鎖した T(i) なのか {#why-chained-t-i-instead-of-hmac-prk-info-i}

連鎖構造は、攻撃者が初期の出力を入手してそれを使い後続の出力を予測しようとする一連の攻撃を防ぎます。連鎖により、T(3) を計算するにはまず T(1) と T(2) を計算する必要があり、近道が存在しません。

## どのバリアントを使うべきか {#which-variant-should-i-use}

| 実装しているプロトコル | 使用するバリアント |
|---|---|
| TLS 1.3 `TLS_AES_128_GCM_SHA256` | HKDF-SHA-256 |
| TLS 1.3 `TLS_AES_256_GCM_SHA384` | HKDF-SHA-384 |
| TLS 1.3 `TLS_CHACHA20_POLY1305_SHA256` | HKDF-SHA-256 |
| QUIC（ネゴシエートされた TLS 1.3 暗号から継承） | TLS が選択したもの |
| Noise フレームワーク | HKDF-SHA-256（デフォルト）または -SHA-512（高セキュリティ） |
| Signal Protocol | HKDF-SHA-256 |
| カスタムプロトコル、128ビットセキュリティ目標 | HKDF-SHA-256 |
| カスタムプロトコル、256ビットセキュリティ目標または耐量子対応 | HKDF-SHA-512 |

新規設計では、**ほとんどの場合 HKDF-SHA-256 が適切です**。HKDF-SHA-512 は出力予算を倍増させ将来の攻撃に対するより大きなセキュリティマージンを提供しますが、スループット面で約2倍のコストがかかります。

## TLS 1.3 HKDF-Expand-Label {#tls-1-3-hkdf-expand-label}

TLS 1.3 は、特定の `info` エンコーディングを用いた HKDF-Expand 上のレイヤーを定義しています:

```text
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

この `HkdfLabel` 構造体が `info` パラメータになります。`"tls13 "` プレフィックスは、同じ HKDF を使用する他のプロトコルから TLS 1.3 をドメイン分離します。

Verum の標準ライブラリはプリミティブレベルの HKDF を提供します。TLS 1.3 の `HKDF-Expand-Label` ラッパー（`hkdf_expand_label`）は、そのエンコーディングが TLS 固有であるため `core.net.tls13.keyschedule.hkdf_label` に配置されています。QUIC の同等の鍵導出（RFC 9001）は TLS 1.3 の `HKDF-Expand-Label` をそのまま再利用します。

## パフォーマンス {#performance}

HKDF-Expand のコストは連鎖内の HMAC 呼び出しによって支配されます（出力 `HashLen` バイトごとに1回の HMAC）。純粋 Verum の HMAC リファレンスでの性能は以下の通りです:

| 出力サイズ | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

## テストベクトル — RFC 5869 §A {#test-vectors-rfc-5869-a}

スポットチェック:

```text
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

## セキュリティ上の考慮事項 {#security-considerations}

- **ソルトの再利用は問題ありません** — ナンスとは異なり、HKDF のソルトはデプロイごとに固定にすることができます（そして通常はそうすべきです）。一般的なパターンは `"tls13 key"` や `"my-app-v1 session"` のようなプロトコル識別子です。

- **`info` が異なればドメイン間での PRK 再利用は問題ありません。** HKDF はまさに、1回 extract して何度も expand できるよう設計されています。

- **IKM には `HashLen` × 8 ビット以上のエントロピーが必要です**。これにより、下位のハッシュ関数から完全な安全性を得られます。

- **出力の切り詰めは安全です** — MAC タグとは異なり、HKDF の出力は最大長までであれば任意の長さで安全性を損なうことなく使用できます（出力バイト列は暗号学的に独立しています）。

- **HKDF はパスワードハッシュではありません。** IKM がユーザーパスワード（低エントロピー、10〜30ビット）である場合は、代わりに PBKDF2 / Argon2 / scrypt を使用してください。HKDF は IKM がすでに高エントロピーであることを前提としています。

## よくある誤り {#common-mistakes}

1. **すべての場所で空の `info` を使用する。** 同じ IKM から導出された鍵でも、用途が異なる場合は必ず異なる `info` 値を指定しなければなりません。そうしないと異なる目的で同じ鍵を導出することになり、ドメイン分離が破られます。

2. **パスワードのハッシュ化に HKDF を使用する。** HKDF は低速になるようには設計されていません。パスワードハッシュ化には、メモリハードでコスト調整可能な関数（Argon2id、scrypt）が必要です。

3. **255 × HashLen バイトを超える出力を要求する。** これは Expand 内の1バイトカウンタによる構成上の厳格な上限です。より長い出力が必要な場合は、SHA-512（最大 16 KiB）を使用するか、異なるソルトで2回 extract してください。

4. **2回目の extract の IKM として PRK を渡す。** それは HKDF の設計された使い方ではありません。代わりに、1回 extract して何度も expand してください。

## `pbkdf2` — パスワードベース KDF (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

`core.security.kdf.pbkdf2`（Ring 1.5）は、低エントロピーのパスワードおよび FIPS 140 / SCRAM 相互運用性のための反復ベースの鍵ストレッチングを、3 種類の SHA-2 HMAC 幅すべてにわたって実装します。

```verum
mount core.security.kdf.pbkdf2.{
    MAX_PBKDF2_ITERATIONS, Pbkdf2Error,
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

public const MAX_PBKDF2_ITERATIONS: UInt32 = 10_000_000_u32;

public type Pbkdf2Error is
      OutputTooLong
    | BadIterations
    | BadOutputLength;

public fn pbkdf2_hmac_sha256(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha384(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;

public fn pbkdf2_hmac_sha512(
    password: &[Byte], salt: &[Byte], iterations: UInt32, out_len: Int,
) -> Result<List<Byte>, Pbkdf2Error>;
```

| 制約 | 値 | 違反時のエラー |
|---|---|---|
| `out_len` | `1..=1_048_576`（1 MiB 上限） | `Pbkdf2Error.BadOutputLength` |
| `iterations` | `1..=MAX_PBKDF2_ITERATIONS`（`10_000_000_u32`） | `Pbkdf2Error.BadIterations` |

`pbkdf2_hmac_sha256` は内部で `PreparedHmacSha256` を使用するため、パスワードの内側および外側 HMAC パッドは反復ごとではなく導出あたり 1 回だけ吸収されます。

```verum
mount core.security.kdf.pbkdf2.{pbkdf2_hmac_sha256, Pbkdf2Error};

fn derive_fips_key(password: &[Byte], salt: &[Byte]) -> Result<List<Byte>, Pbkdf2Error> {
    // NIST SP 800-63B は HMAC-SHA-256 に対して 600,000 回以上の反復を推奨
    pbkdf2_hmac_sha256(password, salt, 600_000_u32, 32)
}
```

強制された最小反復回数下限（`MIN_PBKDF2_ITERATIONS = 100_000`）および定数時間検証を備えた PHC 形式のパスワード保存については、[`core.security.password_hash`](/ja/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) を参照してください。

---

## `argon2` — Argon2id メモリハード KDF (RFC 9106) {#argon2-argon2id-memory-hard-kdf-rfc-9106}

`core.security.kdf.argon2`（Ring 5）は、RFC 7693 BLAKE2b、可変長 `H'`、BlaMka `G`/`P` 圧縮、およびデータ非依存・データ依存のハイブリッドブロックインデックス付けによって支えられた、純粋 Verum による RFC 9106 Argon2id（バージョン `0x13`）を実装します。次の 2 つを提供します。

- **`Argon2idHasher`** — `PasswordHasher` を実装する OWASP 下限付きのパスワードハッシュ化（`core.security.password_hash` からも再エクスポート）であり、標準の PHC 文字列（`$argon2id$v=19$m=<m>,t=<t>,p=<p>$<salt_b64u>$<tag_b64u>`）を生成および検証します。
- **`derive_raw`** — オプションの `secret`（ペッパー）および `associated_data` 入力をサポートする直接的な RFC 9106 鍵導出。

### 定数と名前付きプロファイル {#constants-and-named-profiles}

| 定数 / プロファイル | 値 | 備考 |
|---|---|---|
| `ARGON2_VERSION` | `0x13` (19) | 固定された RFC 9106 バージョン |
| `ARGON2_MIN_SALT_BYTES` / `ARGON2_MAX_SALT_BYTES` | `16` / `256` | デフォルトのパスワードハッシュソルトは 16 バイト（`derive_raw` は `8..=256` を受け付け） |
| `ARGON2_MIN_TAG_BYTES` / `ARGON2_MAX_TAG_BYTES` | `16` / `64` | デフォルトのハッシャータグは 32 バイト（`derive_raw` は `4..=64` を受け付け） |
| `ARGON2_OWASP_MIN_MEMORY_KIB` / `ARGON2_MAX_MEMORY_KIB` | `12_288` (12 MiB) / `4_194_304` (4 GiB) | `validate_params` と `Argon2idHasher` によって強制 |
| `ARGON2_OWASP_MIN_TIME` / `ARGON2_MAX_TIME` | `2` / `2_147_483_647` | `validate_params` と `Argon2idHasher` によって強制 |
| `ARGON2_MIN_PARALLELISM` / `ARGON2_MAX_PARALLELISM` | `1` / `64` | `memory_kib >= 8 * parallelism` とともに強制 |
| `Argon2idProfile.Sensitive` | `m = 19_456` KiB, `t = 2`, `p = 1` | OWASP sensitive デフォルト（`Argon2idHasher.owasp_sensitive()`） |
| `Argon2idProfile.Interactive` | `m = 65_536` KiB, `t = 3`, `p = 4` | インタラクティブログイン用プロファイル |
| `Argon2idProfile.Paranoid` | `m = 262_144` KiB, `t = 8`, `p = 1` | 高セキュリティなオフライン鍵保護 |
| `Argon2idProfile.Custom { memory_kib, iterations, parallelism }` | 利用者指定 | 直接または `Argon2idProfile.custom(m, t, p)` で構築 |

### API サーフェス {#api-surface}

```verum
mount core.security.kdf.argon2.{
    ARGON2_VERSION,
    ARGON2_MIN_SALT_BYTES, ARGON2_MAX_SALT_BYTES,
    ARGON2_MIN_TAG_BYTES, ARGON2_MAX_TAG_BYTES,
    ARGON2_OWASP_MIN_MEMORY_KIB, ARGON2_MAX_MEMORY_KIB,
    ARGON2_OWASP_MIN_TIME, ARGON2_MAX_TIME,
    ARGON2_MIN_PARALLELISM, ARGON2_MAX_PARALLELISM,
    Argon2idProfile, Argon2idParams, Argon2idHasher,
    params_from_profile, validate_params, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

public type Argon2idParams is {
    public memory_kib:  Int,
    public iterations:  Int,
    public parallelism: Int,
};

public fn params_from_profile(profile: &Argon2idProfile) -> Argon2idParams;
public fn validate_params(p: &Argon2idParams) -> Result<(), PasswordHashError>;

public fn derive_raw(
    password:        &[Byte],
    salt:            &[Byte],
    secret:          &[Byte],
    associated_data: &[Byte],
    params:          &Argon2idParams,
    tag_len:         Int,
) -> Result<List<Byte>, PasswordHashError>;
```

### クイック例 — PHC パスワードハッシュ化と生鍵導出 {#quick-examples-phc-password-hashing-and-raw-key-derivation}

```verum
mount core.security.kdf.argon2.{
    Argon2idHasher, Argon2idProfile, Argon2idParams, derive_raw,
};
mount core.security.password_hash.{PasswordHasher, PasswordHashError};

fn hash_and_verify_password(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // OWASP Sensitive デフォルト: 19 MiB、2 反復、1 レーン、16 バイト CSPRNG ソルト、32 バイトタグ
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    hasher.verify(password, &phc)
}

fn derive_vault_key(
    passphrase: &[Byte],
    salt: &[Byte],
    pepper: &[Byte],
) -> Result<List<Byte>, PasswordHashError> {
    let params = Argon2idParams.new(65_536, 3, 4);
    derive_raw(passphrase, salt, pepper, b"vault-v1", &params, 32)
}
```

`derive_raw` は RFC 9106 §3 の仕様境界（`m >= 8 * p`、`t >= 1`、`1 <= p <= 64`、`8 <= salt.len() <= 256`、`4 <= tag_len <= 64`）を強制するため、RFC 9106 テストベクターおよびカスタム KDF 呼び出し元をそのまま動作させることができます。ユーザーパスワードの保存には、常に `hash` と `verify` の双方でより高い OWASP メモリおよび反復回数の下限を強制する `Argon2idHasher` を優先してください。

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} (RFC 5869, Ring 1.5) |
| `core/security/kdf/pbkdf2.vr` | PBKDF2-HMAC-SHA-{256, 384, 512} (RFC 8018, Ring 1.5) |
| `core/security/kdf/argon2.vr` | 純粋 Verum Argon2id + BLAKE2b (RFC 9106, Ring 5) |

## 関連モジュール {#related-modules}

- [`core.mac.hmac`](/ja/docs/stdlib/mac) — HKDF と PBKDF2 の下位擬似ランダム関数（PRF）。
- [`core.hash.crypto`](/ja/docs/stdlib/hash) — 下位の SHA-2 ハッシュ関数群。
- [`core.security.password_hash`](/ja/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) — `PasswordHasher` プロトコルおよび PHC モジュラー形式ラッパー。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) — TLS 1.3 の鍵スケジュールで HKDF を利用。

## 参考文献 {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [RFC 9106 — Argon2 Memory-Hard Function](https://www.rfc-editor.org/rfc/rfc9106.html)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — パスワード検証者の反復回数ガイダンス
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — HKDF 安全性証明。
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`。
