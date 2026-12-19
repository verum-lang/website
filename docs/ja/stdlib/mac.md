---
sidebar_position: 7
title: mac — HMAC + Poly1305
description: 鍵付きメッセージ認証コード — HMAC-SHA-2 ファミリーと Poly1305 ワンタイム認証子。
status: unverified
locale: "ja"
canonicalId: "stdlib/mac"
canonicalSha256: "a0971a9da5da4c8e"
slug: "/ja/docs/stdlib/mac"
---

# `core.mac` — 鍵付きメッセージ認証コード {#core-mac-message-authentication-codes-keyed}

## MAC とは何か、なぜ必要なのか？ {#what-is-a-mac-and-why-do-we-need-one}

**メッセージ認証コード**（MAC）は、次の 2 つから計算される固定長のタグです。

- **メッセージ**（任意のバイト列）
- **秘密鍵**（送信者と受信者の間で共有される鍵）

このタグは、同じ鍵を保持する相手に対して次の 2 点を証明します。

1. **真正性（Authenticity）** — メッセージが確かにその鍵を持つ送信者から送られたこと。
2. **完全性（Integrity）** — メッセージが転送中に改変されていないこと。

MAC がなければ、通信経路上のバイト列を変更できる攻撃者は、メッセージを偽造したり改ざんしたりできます。TLS、QUIC、HTTP Cookie、API トークン、ソフトウェアアップデートなど、いずれも内部で MAC に依存しています。

### MAC、ハッシュ、署名の違い {#mac-vs-hash-vs-signature}

初学者はこれらを混同しがちですが、その違いは重要です。

| 方式 | 秘密鍵はあるか？ | 公開検証可能か？ | 用途 |
|---|---|---|---|
| ハッシュ（SHA-256） | ❌ 鍵なし | 誰でも計算可能 | チェックサム、ファイル同一性確認 |
| MAC（HMAC） | ✅ 共有秘密鍵 | 鍵保持者のみ | TLS レコード完全性、Cookie |
| 署名（Ed25519） | ✅ 秘密鍵（署名者）、公開鍵（検証者） | 公開鍵を持つ誰でも可能 | 証明書署名、ソフトウェア署名 |

**双方**が秘密鍵を共有する場合は MAC を使用します。**署名者のみ**がタグを生成できるようにすべき場合は署名を使用します。

### 提供されている 2 つの MAC {#two-macs-ship-here}

Verum の標準ライブラリは 2 種類の MAC を提供しており、それぞれ適した用途が異なります。

- **[HMAC](#hmac)** — 汎用的な鍵付きハッシュです。SHA-2 の上に構築されており、任意の鍵サイズおよび任意のメッセージサイズで動作します。TLS 1.3 HKDF、JWT HS256/384/512、Cookie 署名など、事実上あらゆる場面で使われます。
- **[Poly1305](#poly1305)** — **ワンタイム**認証子です。非常に高速ですが、同じ鍵は**厳密に 1 回だけ**しか使えません。ストリーム暗号（ChaCha20）と組み合わせることで完全な AEAD を構成します。`chacha20_poly1305` の内部で使用されています。

どちらを選ぶべきか迷った場合は、**HMAC-SHA-256** を使用してください。95% のケースでそれが正解です。

---

## HMAC {#hmac}

### 複数メッセージ間での鍵の再利用 {#reuse-a-key-across-messages}

複数のメッセージで同じ鍵を使用する場合は、`core.mac.hmac.PreparedHmacSha256` をマウントしてください。`PreparedHmacSha256.new(key)` は鍵付きの内側・外側パディングを一度だけ吸収します。`mac(data)` を呼び出すたびにこの状態を借用し、新しい 32 バイトのタグを返します。準備された状態は秘密鍵マテリアルとして扱ってください。PBKDF2-HMAC-SHA-256 は連続するラウンドでこの操作を使用します。

VBC（Verum バイトコード）の既知解答テストでは、1 つの鍵に対する異なるメッセージのタグ、SHA-256 ブロック長より長い鍵、および複数ブロックの PBKDF2 結果を検証します。ネイティブ実行では配列処理に関する個別の検証が必要です。[Verum 既知解答プログラム](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr) · [ネイティブ配列ストレージ](/ja/docs/architecture/codegen#storage-of-array-call-results)。

### HMAC とは何か？ {#what-is-hmac}

[RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104) で定義されている HMAC は、任意のハッシュ関数（SHA-256、SHA-384、SHA-512 など）を MAC に変換する構成法です。共有鍵によるメッセージ認証における事実上の業界標準となっています。

アルゴリズムの直感的な式は次のとおりです。

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

ここで `H` は基盤となるハッシュ関数です。異なる XOR パディングを用いた二重ハッシュ化により、単純な `H(key || message)` 構成を破る伸長攻撃（length-extension attack）を防ぎます。

### API {#api}

Verum の `core.mac` は、3 つのストリーミング HMAC 型（SHA-2 バリアントごとに 1 つ）と 3 つのワンショットヘルパーを提供します。

```verum
mount core.mac.hmac.{
    HmacSha256, HmacSha384, HmacSha512,
    hmac_sha256, hmac_sha384, hmac_sha512,
};
```

#### ストリーミング — 大きなメッセージ向け {#streaming-for-large-messages}

```verum
public type HmacSha256 is { ... };

implement HmacSha256 {
    public fn new(key: &[Byte]) -> HmacSha256;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> [Byte; 32];
}

// HmacSha384 — finalize は [Byte; 48] を返す
// HmacSha512 — finalize は [Byte; 64] を返す
```

#### ワンショット — 小さなメッセージ向けの簡易 API {#one-shot-convenience-for-small-messages}

```verum
public fn hmac_sha256(key: &[Byte], data: &[Byte]) -> [Byte; 32];
public fn hmac_sha384(key: &[Byte], data: &[Byte]) -> [Byte; 48];
public fn hmac_sha512(key: &[Byte], data: &[Byte]) -> [Byte; 64];
```

### クイックスタート — Cookie の署名 {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// シークレットから読み込む（ハードコードは厳禁）
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list` を使用（`vec` は Verum の語彙ではない）
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ `==` ではなく constant_time_eq を使用。下記の「セキュリティ上の考慮事項」を参照。
    constant_time_eq(&expected, tag)
}
```

### ストリーミング — 大きなメッセージ向け {#streaming-for-large-messages-1}

```verum
fn sign_large_file<R: Read>(reader: &mut R, key: &[Byte]) -> [Byte; 32] {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf).unwrap();
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    mac.finalize()
}
```

### どの HMAC バリアントを使うべきか？ {#which-hmac-variant}

| 実装対象 | 使用するバリアント |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 ハンドシェイク | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 ハンドシェイク | HMAC-SHA-384 |
| HS256 を使う JWT | HMAC-SHA-256 |
| HS384 / HS512 を使う JWT | HMAC-SHA-384 / -SHA-512 |
| 汎用的な API トークン | HMAC-SHA-256（十分な安全性を保ちつつ最短のタグ） |
| カスタムプロトコル、将来のための安全性マージン | HMAC-SHA-512（長期的なセキュリティマージン） |

### アルゴリズム — 専門家向け {#algorithm-for-professionals}

RFC 2104 §2。ブロックサイズ `B`（ハッシュ依存：SHA-256 は 64、SHA-384/512 は 128）および出力サイズ `L` が与えられたとき：

```
1. If len(key) > B:   key' = H(key)         # 鍵を事前ハッシュ化
   else if len(key) < B:  key' = key || 0x00...0   # B バイトまでゼロパディング
   else:                 key' = key

2. ipad = 0x36...0x36 (B bytes)
   opad = 0x5C...0x5C (B bytes)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verum の `HmacSha256.new` は構築時に `(key' XOR ipad)` を事前計算して内部ハッシュ状態にシードするため、`update` 呼び出しは内部圧縮関数へ直接データを供給します — 通常の SHA-256 と比較して 1 バイトあたりの追加コストはゼロです。

### テストベクター — RFC 4231 {#test-vectors-rfc-4231}

3 つのバリアントはすべて、[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231) の全テストベクターを通過します。スポットチェック例：

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### セキュリティ上の考慮事項 {#security-considerations}

- **定数時間比較が必須。** `==` でタグを比較するとタイミングサイドチャネルが開き、攻撃者は応答時間を計測してタグを 1 バイトずつ特定できてしまいます。必ず [`constant_time_eq`](/ja/docs/stdlib/subtle) を使用してください。

- **鍵長。** RFC 2104 は L（出力サイズ）バイト以上の鍵を推奨しています。それより短い鍵でも動作はしますが、総当たり攻撃に対するマージンが低下します。B（ブロックサイズ）より長い鍵は L バイトに事前ハッシュ化されます。

- **HMAC と `hash(key || msg)` の比較。** 後者は Merkle-Damgård 型ハッシュ（SHA-2）において伸長攻撃により破綻します。MAC を自作せず、必ず HMAC を使用してください。

- **基盤となる定数時間ハッシュ。** 3 つの SHA-2 バリアントはすべてネイティブに定数時間（入力バイトに依存する分岐なし）です。したがって HMAC もこの性質を継承します。

- **アルゴリズムの機敏性（Algorithm agility）。** 下流のプロトコル（TLS 1.3、JWT など）は実行時に HMAC バリアントをネゴシエートします。コード側では、ネゴシエートされた暗号スイートに一致するどのバリアントでも受け入れられるようにすべきです。

### よくある誤り {#common-mistakes}

1. **検証せずに信頼できないデータへ HMAC を使う。** ペイロードのパーサーが不正な入力でクラッシュすると、タグ検証が一切実行されません。必ず「長さのパース → タグの検証 → 本体のパース」の順で行ってください。

2. **プロトコル間で鍵を再利用する。** HMAC の鍵は*ドメイン分離*すべきです。つまりプロトコルごとに 1 つの鍵とし、必要に応じてマスター鍵から HKDF で導出します。

3. **タグを切り詰める。** プロトコルによっては HMAC-SHA-256 を 16 バイトに切り詰めることがあります（"HMAC-SHA-256-128"）。これによりセキュリティレベルは 128 ビットから 64 ビット（誕生日のパラドックスの限界）へ低下します。仕様が明示的に要求していない限り切り詰めないでください（JWT JWS や TLS 1.3 での利用は問題ありませんが、独自の一時的なプロトコルでは避けるべきです）。

---

## Poly1305 {#poly1305}

### Poly1305 とは何か？ {#what-is-poly1305}

[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) で定義されている Poly1305 は、**Wegman-Carter ワンタイム認証子**です。32 バイトの鍵と任意長のメッセージから 16 バイトのタグを生成し、次の特徴を持ちます。

- **非常に高速** — ソフトウェア実装で HMAC-SHA-256 の約 10 倍高速です。
- **ワンタイム** — 同じ鍵は**厳密に 1 回だけ**しか使用できません。例外はありません。鍵を再利用すると、攻撃者は 2 つのタグから鍵を復元できてしまいます。

「ワンタイム」という制約は厳しく聞こえますが、満たすのは簡単です。メッセージごとに `(key, nonce)` ペアから新しい鍵を導出するストリーム暗号と組み合わせればよいのです。ChaCha20-Poly1305 AEAD がまさにそれを行っています — Poly1305 の鍵は `ChaCha20(key, counter=0, nonce)` の先頭 32 バイトです。

### Poly1305 を直接使うべき場面 {#when-to-use-poly1305-directly}

基本的にはありません。代わりに [`chacha20_poly1305` AEAD](/ja/docs/stdlib/security/aead) を使用してください — メッセージごとの鍵導出を自動的に処理し、認証と暗号化を統合します。

`Poly1305` 型が公開されている理由は次のとおりです。

- Poly1305 を異なる方法で使用する**カスタム AEAD**（例：ネストされた認証方式の内側レイヤーや学術研究用の変種）を実装する場合。
- 一時的な鍵で Poly1305 を直接使用するプロトコル（例：WireGuard の `mac1` / `mac2` フィールド）を統合する場合。

どちらにも該当しない場合は、`chacha20_poly1305` または HMAC を選択してください。

### API {#api-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac,
    KEY_SIZE, TAG_SIZE,
};

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// ストリーミング
public type Poly1305 is { ... };
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
}

// ワンショット
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
```

### 簡単な使用例 {#quick-example}

```verum
// ⚠ Poly1305 で同じ鍵を二度と使わないこと！
// 実際の使用例：ChaCha20(master_key, counter=0, nonce) 経由で `poly_key` を導出する。
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... 受信側は同じタグを再計算し、constant_time_eq で比較する ...
```

### アルゴリズム — 専門家向け {#algorithm-for-professionals-1}

RFC 8439 §2.5。素体 GF(2^130 − 5) 上で演算を行います。

```
1. Split the 32-byte key into r (low 16 B) and s (high 16 B).
2. Clamp r: clear top 4 bits of bytes 3,7,11,15 and low 2 bits of 4,8,12.
3. Accumulator a = 0.
4. For each 16-byte block m of input (last block zero-padded with
   trailing 0x01 placed after the last content byte):
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    (serialise little-endian)
```

ステップ 4 の `2^128` 項は、すべての完全ブロックの末尾に暗黙的に付加される「1」ビットです。短い最終ブロックでは、パディングされたブロック内の最後のデータバイトの直後にこのビット（`0x01`）が明示的に配置されます。

Verum のリファレンス実装は `a` を `UInt32` の 5 個の 26 ビットリム（limb）として保持し、`UInt64` 中間値への筆算的遅延簡約（schoolbook lazy reduction）で乗算を行い、ブロックごとに 1 回キャリーを伝播させます。最終簡約では、キャリーマスクを介した定数時間の条件付き減算を使用します（秘密値に依存する分岐なし）。

`@cfg(feature = "crypto-accel")` を有効にすると、内側の乗算が遅延簡約を用いた AVX2 / NEON ベクトル化バリアントに置き換わり、リファレンス実装の約 100 MiB/s に対して通常 2〜4 GiB/s のスループットを達成します。

### クランプの根拠 {#clamping-rationale}

`r` のクランプ（特定のビットを 0 にマスクすること）は、Poly1305 を情報理論的にワンタイム安全たらしめる要素です。クランプにより、一様ランダムにクランプされた `r` にわたる `r * (a + m + 2^128) mod p` の分布がほぼ一様になり、標準的な Wegman-Carter 万能ハッシュ境界が適用されるようになります。

クランプを省略または変更すると**セキュリティの根拠が完全に崩壊します**。`Poly1305.new` は自動的にクランプを行うため、決してバイパスしないでください。

### セキュリティ上の考慮事項 {#security-considerations-1}

- **例外なしのワンタイム鍵。** 異なる 2 つのメッセージで同じ `(r, s)` を再利用すると、攻撃者は `r` を復元して任意のタグを偽造できます。AEAD 構成はまさにこれを防ぐため、ナンスごとに新しい鍵を導出するように設計されています。

- **タグ長は 16 バイト。** 切り詰めないでください。128 ビットタグが標準の Poly1305 出力であり、それより短いタグは許容可能な閾値を下回るセキュリティ低下を招きます。

- **定数時間検証。** HMAC と同じルールです — タグの比較には `==` ではなく [`constant_time_eq`](/ja/docs/stdlib/subtle) を使用してください。

- **Poly1305 はハッシュではない。** `(r, s)` 鍵がセキュリティの本質であり、鍵なしの Poly1305 には意味がありません。

### テストベクター — RFC 8439 {#test-vectors-rfc-8439}

スポットチェック（RFC 8439 §2.5.2）：

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = already embedded in the test; full 32-byte key:
key = 85d6be7857556d337f4452fe42d506a8 0103808afb0db2fd4abff6af4149f51b
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/mac/hmac.vr` | HMAC-SHA-{256, 384, 512} |
| `core/mac/poly1305.vr` | Poly1305 |

## 関連モジュール {#related-modules}

- [`core.hash.crypto`](/ja/docs/stdlib/hash) — HMAC の基盤となる SHA-2 プリミティブ。
- [`core.security.kdf.hkdf`](/ja/docs/stdlib/security/kdf) — 基盤となる PRF として HMAC を使用。
- [`core.security.aead`](/ja/docs/stdlib/security/aead) — TLS / QUIC で Poly1305 が実際に使われる形態である ChaCha20-Poly1305 AEAD。
- [`core.subtle.constant_time`](/ja/docs/stdlib/subtle) — 定数時間タグ比較（必須）。

## 参考文献 {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message Authentication" (1996) — HMAC の安全性証明。
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
