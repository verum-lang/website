---
sidebar_position: 4
title: "kdf — HKDF 鍵導出"
description: "SHA-256 / SHA-384 / SHA-512 上の HKDF (RFC 5869) — TLS 1.3、QUIC、および現代的なプロトコル向けの標準鍵導出関数。"
locale: "ja"
canonicalId: "stdlib/security/kdf"
canonicalSha256: "4950e43dfe010352"
slug: "/ja/docs/stdlib/security/kdf"
---

# `core.security.kdf` — HKDF 鍵導出 {#core-security-kdf-hkdf-key-derivation}

:::caution{title="HKDF-SHA-256 は影響を受けるダイジェスト実装に依存します"}

SHA-256 の HKDF 関数は HMAC-SHA-256 を呼び出し、内部で SHA-256 の状態をファイナライズします。そのため、[SHA-256 インタプリタのバイト変換障害](/ja/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)の影響を受けます。これは依存関係上の制限であり、鍵導出が成功するかは個別の実行確認が必要です。以下の API およびアルゴリズムの説明は、すべてのバリアントについてインタプリタまたは AOT の動作を保証するものではありません。

:::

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
    | OutputTooLong { requested: Int, limit: Int }
    | InvalidPrk { len: Int };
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
mount core.security.ecc.x25519.{X25519};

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

    hkdf_sha256(salt, &shared.as_slice(), b"aead key",
                32, &mut aead_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"mac key",
                32, &mut mac_key)?;
    hkdf_sha256(salt, &shared.as_slice(), b"nonce iv",
                12, &mut nonce_iv)?;

    Ok(SessionKeys { aead: aead_key, mac: mac_key, iv: nonce_iv })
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

    Ok(SessionKeys { enc: k1, mac: k2, iv: k3 })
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

```
HKDF-Expand-Label(Secret, Label, Context, Length) =
    HKDF-Expand(Secret, HkdfLabel, Length)

struct {
    uint16 length = Length;
    opaque label<7..255> = "tls13 " + Label;
    opaque context<0..255> = Context;
} HkdfLabel;
```

この `HkdfLabel` 構造体が `info` パラメータになります。`"tls13 "` プレフィックスは、同じ HKDF を使用する他のプロトコルから TLS 1.3 をドメイン分離します。

Verum の標準ライブラリはプリミティブレベルの HKDF を提供します。TLS 1.3 の `HKDF-Expand-Label` ラッパーは、そのエンコーディングが TLS 固有であるため `core.net.tls` に配置されています。QUIC の同等の鍵導出（RFC 9001）は TLS 1.3 の `HKDF-Expand-Label` をそのまま再利用します。

## パフォーマンス {#performance}

HKDF-Expand のコストは連鎖内の HMAC 呼び出しによって支配されます（出力 `HashLen` バイトごとに1回の HMAC）。純粋 Verum の HMAC リファレンスでの性能は以下の通りです:

| 出力サイズ | HKDF-SHA-256 | HKDF-SHA-384 | HKDF-SHA-512 |
|---|---|---|---|
| 32 B | ~10 µs | ~13 µs | ~13 µs |
| 256 B | ~80 µs | ~100 µs | ~100 µs |
| 4 KiB | ~1.3 ms | ~1.6 ms | ~1.6 ms |

高速化版（SHA-NI / AVX-512）では約10分の1の時間になります。

## テストベクトル — RFC 5869 §A {#test-vectors-rfc-5869-a}

スポットチェック:

```
IKM  = 0x0b0b0b0b0b0b0b0b0b0b0b (11 * 0x0b)
salt = 0x000102030405060708090a0b0c
info = 0xf0f1f2f3f4f5f6f7f8f9
L    = 42
OKM  = 3cb25f25faacd57a90434f64d0362f2a 2d2d0a90cf1a5a4c5db02d56ecc4c5bf 34007208d5b887185865
```

VCS 検証対象: `vcs/specs/L1-core/security/hmac_hkdf.vr`（形状検証）および `L1-core/security/run/` 配下の RFC-5869 駆動実行。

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

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/kdf/hkdf.vr` | HKDF-SHA-{256, 384, 512} |

## 関連モジュール {#related-modules}

- [`core.mac.hmac`](/ja/docs/stdlib/mac) — 下位の擬似ランダム関数（PRF）。
- [`core.hash.crypto`](/ja/docs/stdlib/hash) — HMAC の鍵付き対象となるハッシュ関数群。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) — TLS 1.3 の鍵スケジュールで HKDF を利用。

## `pbkdf2` — パスワードベース KDF (RFC 8018 §5.2) {#pbkdf2-password-based-kdf-rfc-8018-5-2}

HKDF はすでに高エントロピーなシークレット（例: DH で導出された共有シークレット）のための入力鍵材料伸長器です。PBKDF2 は**低エントロピー入力** — すなわちパスワード — のための反復ベースの伸長器です。

```verum
mount core.security.kdf.pbkdf2.{
    pbkdf2_hmac_sha256, pbkdf2_hmac_sha384, pbkdf2_hmac_sha512,
};

let derived = pbkdf2_hmac_sha256(
    password_bytes, salt_bytes,
    600_000_u32,    // NIST SP 800-63B 2024 ベースライン
    32,             // 出力バイト数
)?;
```

出力長は 1 MiB が上限です。反復回数 0 の入力は拒否されます。既存の HMAC ファミリーに対応する3つの PRF 幅が用意されています — 後段の鍵長に一致する幅を選択してください。

PHC モジュラー形式文字列、反復回数の下限、および定数時間検証を備えたより高レベルな**パスワードハッシュ化プロトコル**については、[`password_hash`](/ja/docs/stdlib/security/auth-primitives#passwordhash-phc-modular-format) を参照してください。

## 参考文献 {#references}

- [RFC 5869 — HMAC-based Key Derivation Function (HKDF)](https://datatracker.ietf.org/doc/html/rfc5869)
- [RFC 8018 §5.2 — PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018#section-5.2)
- [NIST SP 800-56C Rev.2](https://doi.org/10.6028/NIST.SP.800-56Cr2) — Derivation of Keying Material
- [NIST SP 800-63B §5.1.1.2](https://pages.nist.gov/800-63-3/sp800-63b.html#memsecretver) — パスワード検証者の反復回数ガイダンス（2024年改訂では SHA-256 に対して 600k 以上を推奨）。
- Krawczyk, "Cryptographic Extraction and Key Derivation" (2010) — HKDF 安全性証明。
- [RFC 8446 §7.1](https://datatracker.ietf.org/doc/html/rfc8446#section-7.1) — TLS 1.3 `HKDF-Expand-Label`。
