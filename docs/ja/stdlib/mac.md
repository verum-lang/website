---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "鍵付きメッセージ認証コード — HMAC-SHA-{256, 384, 512, 1} および Poly1305 ワンタイム認証子。"
status: partial
status_detail: "純粋 Verum による HMAC および Poly1305 実装。core-tests/mac/hmac および core-tests/mac/poly1305 のインタプリタ適合性スイートが RFC 4231（SHA-256/384/512）、RFC 2202（SHA-1）、RFC 8439 §2.5.2（Poly1305）、ストリーミングチャンク同等性、長鍵の事前ハッシュ化、および定数時間検証の正負チェックを検証しています。ネイティブ AOT との同等性には個別の検証が必要です。"
locale: "ja"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/ja/docs/stdlib/mac"
---

# `core.mac` — 鍵付きメッセージ認証コード {#core-mac-message-authentication-codes-keyed}

**Ring 1.5（`byte-primitive`）— 純粋 Verum による鍵付きメッセージ認証コード**

**メッセージ認証コード（MAC）** は、共有された秘密鍵とメッセージから固定長のタグを計算し、**真正性**（鍵の保持者によって作成されたこと）と**完全性**（転送中に改変されていないこと）の双方を証明します。

| プリミティブ | 秘密情報 | 公開検証者 | 典型的な用途 |
|---|---|---|---|
| ハッシュ（`core.hash.crypto`） | なし | 誰でも可 | コンテンツの同一性、コミットメント |
| MAC（`core.mac`） | 共有鍵 | 鍵の保持者のみ | Cookie、API トークン、HKDF/PBKDF2、AEAD タグ |
| 署名（`core.security.ecc`, `core.security.sig`） | 秘密署名鍵 | 公開鍵を持つ誰でも可 | 証明書、リリース署名、JWT RS/EdDSA |

`core.mac` には 2 つの MAC ファミリーが含まれています。

- **[HMAC](#hmac)**（`core.mac.hmac`）— SHA-256、SHA-384、SHA-512、およびレガシー SHA-1 上の汎用鍵付きハッシュ。任意の鍵長で動作し、複数メッセージにわたって再利用可能です。デフォルトでは **HMAC-SHA-256** を選択してください。
- **[Poly1305](#poly1305)**（`core.mac.poly1305`）— `ChaCha20Poly1305` 内部で使用される高速な 16 バイトの**ワンタイム**認証子。1 つの Poly1305 鍵で 2 つ以上のメッセージを認証してはなりません。

## MAC プリミティブの選択 {#choosing-a-mac-primitive}

| 用途 | API | タグサイズ | 鍵の運用規律 |
|---|---|---|---|
| 汎用メッセージ認証（Cookie、Webhook、API トークン、HKDF） | `hmac_sha256` / `verify_hmac_sha256`（`HmacSha256`） | `32` バイト | 任意の長さの再利用可能な共有鍵（デフォルト選択） |
| 単一の長期鍵での高頻度な署名／検証 | `PreparedHmacSha256` | `32` バイト | inner／outer パッドブロックを一度だけ事前吸収。値は秘密鍵マテリアルとして扱うこと |
| 広幅出力の MAC または TLS 1.3 / JWT HS384 & HS512 との相互運用 | `hmac_sha384` / `hmac_sha512`（`HmacSha384` / `HmacSha512`） | `48` / `64` バイト | 再利用可能な共有鍵。SHA-512 のブロックサイズは `128` バイト |
| レガシープロトコル互換性（RFC 4226 HOTP / RFC 6238 TOTP） | `hmac_sha1` / `verify_hmac_sha1`（`HmacSha1`） | `20` バイト | レガシーワイヤ相互運用専用。新規プロトコルでは `hmac_sha256` を優先 |
| カスタム AEAD または単一使用が保証された認証子 | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` バイト | **厳密にワンタイム**の 32 バイト鍵 — 鍵の再利用は真正性を破壊 |
| 機密性と完全性の同時保証（認証付き暗号） | [`core.security.aead`](/ja/docs/stdlib/security/aead)（`ChaCha20Poly1305`、`AesGcm`） | `16` バイト | メッセージごとのナンスとタグ導出を自動的に管理 |

---

## HMAC {#hmac}

`core.mac.hmac` は純粋 Verum で [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104) を実装しています。

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

この二重ハッシュ構成は、Merkle–Damgård ハッシュ上の素朴な `H(key || message)` 方式を破綻させる長さ拡張攻撃に耐性を持ちます。

### API サーフェス {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| 型 / 関数 | 出力サイズ | メソッド / シグネチャ | 典型的な用途 |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | デフォルト MAC、TLS 1.3 SHA-256、JWT HS256、HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | 同一鍵での反復 MAC および定数時間検証向けの事前吸収済み inner/outer パッド（例：PBKDF2 ループ） |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384、JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512、広幅出力の鍵導出 |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | レガシープロトコル相互運用（RFC 4226 HOTP、RFC 6238 TOTP） |

すべての `.verify(...)` メソッドおよび `verify_hmac_*` 独立関数は [`core.subtle.constant_time.constant_time_eq`](/ja/docs/stdlib/subtle) へ直接委譲するため、呼び出し元が早期終了する `==` 比較に陥ることはありません。

### `PreparedHmacSha256` による鍵の再利用 {#key-reuse-with-preparedhmacsha256}

多数のメッセージが同じ鍵を共有する場合、`PreparedHmacSha256.new(key)` は鍵付き inner パッドと outer パッドを一度だけ吸収し、各 `mac(data)` 呼び出しでそれらの状態をフォークすることで、繰り返しの鍵パディングと初期ブロック圧縮を回避します。`PreparedHmacSha256` 値は秘密鍵マテリアルとして扱ってください。配列を返す暗号呼び出しのネイティブ AOT 実行には、[ネイティブ配列ストレージ制限](/ja/docs/architecture/codegen#storage-of-array-call-results)に従った個別の検証が必要です。

### クイックスタート — Cookie の署名と検証 {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // 必ず constant_time_eq を使用し、決して `==` を使わないこと。
    constant_time_eq(&expected, tag)
}

fn main() {
    // 本番環境ではシークレットマネージャから 32 バイトの鍵を読み込むこと。
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### ストリーミング — 大きなメッセージ {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` とレガシー相互運用 {#hmacsha1-and-legacy-interop}

デジタル署名における耐衝突性としては SHA-1 は破綻していますが、RFC 6151 は HMAC の鍵付き構成が同じように崩壊するわけではないと指摘しています。`HmacSha1` と `hmac_sha1` は HMAC-SHA-1 を必須とするプロトコル（特に RFC 4226 HOTP や RFC 6238 TOTP のデフォルト）のために存在します。新規のプロトコルではすべて `hmac_sha256` を優先してください。

### リファレンステストベクトル（RFC 4231 / RFC 2202） {#reference-test-vectors-rfc-4231-rfc-2202}

`key = 0x0b` を 20 回繰り返したもの、および `data = b"Hi There"` に対して：

| アルゴリズム | 期待タグ（hex） |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### セキュリティ上の考慮事項 {#security-considerations}

- **定数時間検証が必須です。** タグの比較には [`core.subtle.constant_time.constant_time_eq`](/ja/docs/stdlib/subtle) を使用し、決して `==` を使用しないでください。
- **鍵サイズ設定。** RFC 2104 は少なくともハッシュ出力 `L` と同じ長さの鍵を推奨しています。ブロックサイズ（SHA-1/SHA-256 では `64` B、SHA-384/SHA-512 では `128` B）より長い鍵は `L` バイトに事前ハッシュ化されます。
- **パース前の検証。** 複雑なボディパーサを実行する前にワイヤフレームを認証してください。
- **鍵のドメイン分離。** 1 つの鍵をコンテキスト間で再利用するのではなく、HKDF を介してプロトコルごとに別個の HMAC 鍵を導出してください。

---

## Poly1305 {#poly1305}

`core.mac.poly1305` は [RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5) を実装しています。これは GF(2^130 − 5) 上の Wegman–Carter **ワンタイム**認証子であり、32 バイトの鍵から 16 バイトのタグを生成します。

:::caution{title="ワンタイム鍵不変条件 — Poly1305 鍵を絶対に再利用しないこと"}
同じ 32 バイトの Poly1305 鍵で異なる 2 つのメッセージを認証すると、秘密の `r` パラメータが漏洩し、任意のタグ偽造が可能になります。アプリケーションコードではほぼ常に [`core.security.aead.chacha20_poly1305`](/ja/docs/stdlib/security/aead#chacha20-poly1305) を使用すべきです。これはメッセージごとに `ChaCha20(key, counter = 0, nonce)` から新しいワンタイム鍵を導出します。単一使用が保証された鍵を供給するカスタム AEAD やプロトコルを構築する場合にのみ `Poly1305` を直接使用してください。
:::

### API サーフェス {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// ストリーミング
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// ワンショット
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### クイック例 {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### アルゴリズムおよび実装メモ {#algorithm-and-implementation-notes}

1. 32 バイトのワンタイム鍵を `r = key[0..16]`（下位 16 バイト）と `s = key[16..32]`（上位 16 バイト）に分割します。
2. `Poly1305.new` は自動的に `r` をクランプします（バイト 3、7、11、15 の上位 4 ビットとバイト 4、8、12 の下位 2 ビットをクリアします）。
3. 各 16 バイトブロックは、`UInt64` 中間積と 2^130 − 5 を法とする遅延キャリー伝播を用いて、5 個の 26 ビット `UInt32` リム上で累算されます。
4. 最終簡約では分岐なしのキャリーマスキングを使用してから 2^128 を法として `s` を加算し、リトルエンディアンでシリアライズします。

`core.mac.poly1305` は C FFI や別個のハードウェアアクセラレーションフィーチャフラグなしで、完全に純粋 Verum で実行されます。

### リファレンステストベクトル（RFC 8439 §2.5.2） {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, 32-byte one-time key):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (bytes 0..16, clamped before use)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (bytes 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/mac/mod.vr` | `hmac` と `poly1305` をエクスポートするアンブレラモジュール |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1`, およびワンショット関数 |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag`, および `poly1305_mac` |

## 関連項目 {#see-also}

- [`core.hash`](/ja/docs/stdlib/hash) — 基盤となる SHA-2 およびレガシー SHA-1 ダイジェスト
- [`core.security.kdf`](/ja/docs/stdlib/security/kdf) — HMAC 上に構築された HKDF および PBKDF2
- [`core.security.aead`](/ja/docs/stdlib/security/aead) — ChaCha20-Poly1305 AEAD（Poly1305 の推奨ラッパー）
- [`core.subtle`](/ja/docs/stdlib/subtle) — タイミング安全なタグ比較（`constant_time_eq`）およびゼロ化
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)、[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231)、[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
