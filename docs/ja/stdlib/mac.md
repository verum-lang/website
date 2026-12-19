---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "鍵付きメッセージ認証コード — HMAC-SHA-2 ファミリーと Poly1305 ワンタイム認証子です。"
locale: "ja"
canonicalId: "stdlib/mac"
canonicalSha256: "192120d0b561beed"
slug: "/ja/docs/stdlib/mac"
---

# `core.mac` — メッセージ認証コード（鍵付き） {#core-mac-message-authentication-codes-keyed}

## MAC とは何か、なぜ必要なのか？ {#what-is-a-mac-and-why-do-we-need-one}

**メッセージ認証コード**（MAC）は、次の 2 つから計算される固定長のタグです。

- **メッセージ**（任意のバイト列）、および
- **秘密鍵**（送信者と受信者の間で共有）。

このタグは、同じ鍵を持つ相手に対して次の 2 点を証明します。

1. **真正性（Authenticity）** — そのメッセージが間違いなく鍵を持つ送信者から送られたこと。
2. **完全性（Integrity）** — 通信経路上でメッセージが改ざんされていないこと。

MAC がなければ、通信経路上のバイト列を書き換えられる攻撃者はメッセージを偽造・改ざんできます。TLS、QUIC、HTTP クッキー、API トークン、ソフトウェアアップデート — これらはいずれも内部で MAC に依存しています。

### MAC・ハッシュ・署名の違い {#mac-vs-hash-vs-signature}

初学者はこれらを混同しがちですが、その違いは重要です。

| 方式 | 秘密情報？ | 公開検証可能？ | 用途 |
|---|---|---|---|
| ハッシュ（SHA-256） | ❌ 鍵なし | 誰でも計算可能 | チェックサム、ファイル同一性確認 |
| MAC（HMAC） | ✅ 共有秘密鍵 | 鍵保有者のみ | TLS レコード完全性、クッキー |
| 署名（Ed25519） | ✅ 秘密鍵（署名者）、公開鍵（検証者） | 公開鍵を持つ誰でも | 証明書署名、ソフトウェア署名 |

**双方**が秘密鍵を共有する場合は MAC を使用してください。**署名者のみ**がタグを生成できなければならない場合は署名を使用してください。

### 本モジュールで提供される 2 つの MAC {#two-macs-ship-here}

Verum の標準ライブラリは 2 種類の MAC を提供しており、それぞれ適した用途が異なります。

- **[HMAC](#hmac)** — 汎用的な鍵付きハッシュです。SHA-2 を基盤として構築されており、任意の鍵長・任意のメッセージ長に対応します。TLS 1.3 HKDF、JWT HS256/384/512、クッキー署名など、事実上あらゆる用途で使用されます。
- **[Poly1305](#poly1305)** — **ワンタイム**認証子です。非常に高速ですが、同じ鍵は**厳密に 1 回だけ**しか使用できません。ストリーム暗号（ChaCha20）と組み合わせることで完全な AEAD を構成でき、`chacha20_poly1305` の内部で使用されています。

どちらを選ぶべきか迷ったら、**HMAC-SHA-256** を使用してください。95% のケースでそれが正解です。

---

## HMAC {#hmac}

### 複数のメッセージ間で鍵を再利用する {#reuse-a-key-across-messages}

複数のメッセージに同じ鍵を使用する場合は、`core.mac.hmac.PreparedHmacSha256` をマウントしてください。`PreparedHmacSha256.new(key)` は鍵付きの内側パディングと外側パディングを最初に 1 度だけ吸収します。`mac(data)` を呼び出すたびにこの状態を借用し、新しい 32 バイトのタグを返します。準備済み状態は秘密鍵マテリアルとして扱ってください。PBKDF2-HMAC-SHA-256 は連続するラウンドでこの操作を使用します。

VBC の既知解テスト（known-answer test）では、1 つの鍵に対する異なるメッセージのタグ、SHA-256 ブロックより長い鍵、および複数ブロックの PBKDF2 結果を検証しています。ネイティブ実行では配列処理について別途検証が必要です。[Verum 既知解プログラム](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr) · [ネイティブ配列の格納方式](/ja/docs/architecture/codegen#storage-of-array-call-results)。

### HMAC とは？ {#what-is-hmac}

HMAC は [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104) で定義されており、任意のハッシュ関数（SHA-256、SHA-384、SHA-512 など）を MAC へと変換する構成法です。共有鍵でメッセージを認証するための業界標準となっています。

アルゴリズムの概要（直感的理解向け）：

```
HMAC(key, message) = H( (key XOR 0x5C...) || H( (key XOR 0x36...) || message ) )
```

ここで `H` は基盤となるハッシュ関数です。異なる XOR パディングを用いて二重にハッシュ化することで、単純な `H(key || message)` 構成を破る長さ伸長攻撃（length-extension attack）を防ぎます。

### API {#api}

Verum の `core.mac` は、3 つのストリーミング型 HMAC（各 SHA-2 バリアントにつき 1 つ）と 3 つのワンショットヘルパーを提供します。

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

### クイックスタート — クッキーへの署名 {#quick-start-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

// ハードコードせず、シークレットから読み込む
const COOKIE_KEY: [Byte; 32] = load_secret("cookie_key");

fn sign_cookie(payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(&COOKIE_KEY, payload);
    (payload.to_list(), tag)   // `to_list` を使用（`vec` は Verum の語彙ではない）
}

fn verify_cookie(payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(&COOKIE_KEY, payload);
    // ⚠ `==` ではなく constant_time_eq を使用すること。下記の「セキュリティに関する考慮事項」を参照。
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

| 実装対象 | 推奨バリアント |
|---|---|
| TLS 1.3 AES-128-GCM-SHA256 ハンドシェイク | HMAC-SHA-256 |
| TLS 1.3 AES-256-GCM-SHA384 ハンドシェイク | HMAC-SHA-384 |
| HS256 を用いる JWT | HMAC-SHA-256 |
| HS384 / HS512 を用いる JWT | HMAC-SHA-384 / -SHA-512 |
| 汎用 API トークン | HMAC-SHA-256（十分な安全性を保ちつつ最短のタグ） |
| 将来への余裕を見込んだカスタムプロトコル | HMAC-SHA-512（長期的なセキュリティマージン） |

### アルゴリズム — 専門家向け解説 {#algorithm-for-professionals}

RFC 2104 §2。ブロックサイズ `B`（ハッシュ依存：SHA-256 は 64、SHA-384/512 は 128）および出力サイズ `L` が与えられたとき：

```
1. If len(key) > B:   key' = H(key)         # 鍵を事前ハッシュ化
   else if len(key) < B:  key' = key || 0x00...0   # B バイトまでゼロパディング
   else:                 key' = key

2. ipad = 0x36...0x36 (B バイト)
   opad = 0x5C...0x5C (B バイト)

3. HMAC(key, msg) = H( (key' XOR opad) || H( (key' XOR ipad) || msg ) )
```

Verum の `HmacSha256.new` は構築時に `(key' XOR ipad)` を事前計算し、内側のハッシュ状態を事前シードするため、`update` 呼び出しは内側の圧縮関数へ直接データを供給します — 通常の SHA-256 と比較してバイトあたりの追加作業はゼロです。

### テストベクタ — RFC 4231 {#test-vectors-rfc-4231}

3 つのバリアントはすべて、[RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231) の全テストベクタに合格しています。抜粋確認：

- key = `0x0b * 20`, data = `b"Hi There"`
- HMAC-SHA-256 = `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7`
- HMAC-SHA-384 = `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6`
- HMAC-SHA-512 = `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854`

### セキュリティに関する考慮事項 {#security-considerations}

- **定数時間比較が必須です。** タグを `==` で比較するとタイミングサイドチャネルが発生し、攻撃者が応答時間を計測してタグを 1 バイトずつ特定できるようになります。必ず [`constant_time_eq`](/ja/docs/stdlib/subtle) を使用してください。

- **鍵長。** RFC 2104 は L（出力サイズ）バイト以上の鍵を推奨しています。より短い鍵も動作しますが、総当たり攻撃に対する耐性が低下します。B（ブロックサイズ）より長い鍵は L バイトへ事前ハッシュ化されます。

- **HMAC vs. `hash(key || msg)`。** 後者は Merkle-Damgård 型ハッシュ（SHA-2）において長さ伸長攻撃により破られます。MAC を自作せず、HMAC を使用してください。

- **基盤となる定数時間ハッシュ。** 3 つの SHA-2 バリアントはすべてネイティブに定数時間（入力バイトに依存する分岐なし）で動作するため、HMAC もこの性質を引き継ぎます。

- **アルゴリズムアジリティ。** 下流のプロトコル（TLS 1.3、JWT など）は実行時に HMAC バリアントをネゴシエートします。実装コードではネゴシエートされた暗号スイートに合致するバリアントを受け入れられるようにすべきです。

### よくある間違い {#common-mistakes}

1. **先にタグを検証せず信頼できないデータに HMAC を使う。** 不正な入力でペイロードパーサがクラッシュすると、タグ検証がまったく実行されません。必ず「長さの解析 → タグ検証 → 本体解析」の順で行ってください。

2. **複数のプロトコル間で鍵を使い回す。** HMAC の鍵は*ドメイン分離*すべきです。必要に応じてマスター鍵から HKDF で導出し、プロトコルごとに 1 つの鍵を割り当ててください。

3. **タグを切り詰める。** 一部のプロトコルは HMAC-SHA-256 を 16 バイトに切り詰めます（"HMAC-SHA-256-128"）。これによりセキュリティレベルは 128 ビットから 64 ビット（誕生日のパラドックス限界）へと低下します。仕様で明示的に要求されない限り切り詰めないでください（JWT JWS に対する TLS 1.3 などは許容されますが、独自アドホックプロトコルでは不可です）。

---

## Poly1305 {#poly1305}

### Poly1305 とは？ {#what-is-poly1305}

Poly1305 は [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) で定義されており、**Wegman-Carter ワンタイム認証子**です。32 バイトの鍵と任意長のメッセージから 16 バイトのタグを生成し、次の特徴を持ちます。

- **非常に高速** — ソフトウェア実装において HMAC-SHA-256 より約 10 倍高速です。
- **ワンタイム** — 鍵は**厳密に 1 回だけ**使用しなければなりません。例外はありません。同じ鍵を再利用すると、攻撃者は 2 つのタグから鍵を復元できます。

「ワンタイム」という制約は厳しく聞こえますが、満たすのは簡単です。メッセージごとに (鍵, ナンス) の組から新しい鍵を導出するストリーム暗号と Poly1305 を組み合わせればよいのです。まさにそれが ChaCha20-Poly1305 AEAD の仕組みであり、Poly1305 の鍵には `ChaCha20(key, counter=0, nonce)` の先頭 32 バイトが使われます。

### Poly1305 を直接使うべき場面 {#when-to-use-poly1305-directly}

基本的にはありません。代わりに [`chacha20_poly1305` AEAD](/ja/docs/stdlib/security/aead) を使用してください — メッセージごとの鍵導出を自動的に処理し、認証と暗号化を組み合わせてくれます。

`Poly1305` 型が公開されているのは次の理由からです。

- Poly1305 を異なる形で利用する**カスタム AEAD** を実装する場合（例：ネストされた認証方式の内側レイヤ、または学術研究用の変更）。
- 一時的な鍵を用いて Poly1305 を直接使用するプロトコル（例：WireGuard の `mac1` / `mac2` フィールド）を統合する場合。

いずれにも該当しない場合は、`chacha20_poly1305` または HMAC を選んでください。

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

### クイック例 {#quick-example}

```verum
// ⚠ Poly1305 で同じ鍵を 2 回使っては絶対にいけません！
// 実際の利用法: ChaCha20(master_key, counter=0, nonce) で `poly_key` を導出する。
let poly_key: Poly1305Key = derive_one_time_key();
let tag = poly1305_mac(&poly_key, message);
// ... 受信側でも同じタグを再計算し、constant_time_eq で比較する ...
```

### アルゴリズム — 専門家向け解説 {#algorithm-for-professionals-1}

RFC 8439 §2.5。素体 GF(2^130 − 5) 上で演算を行います。

```
1. 32 バイトの鍵を r（下位 16 B）と s（上位 16 B）に分割する。
2. r をクランプする: バイト 3,7,11,15 の上位 4 ビットと、バイト 4,8,12 の下位 2 ビットをクリアする。
3. アキュムレータ a = 0。
4. 入力の各 16 バイトブロック m について（最終ブロックは末尾内容バイトの直後に 0x01 を配置してゼロパディング）:
      a = (a + interpret_as_integer(m) + 2^128) * r   (mod p)
5. Tag = (a + s) mod 2^128    （リトルエンディアンでシリアライズ）
```

ステップ 4 の `2^128` 項はすべての完全ブロックに付加される暗黙の「1」ビットであり、短い最終ブロックではパディングされたブロック内にそのビットを明示的に配置します。

Verum のリファレンス実装は `a` を `UInt32` の 26 ビットリム 5 個として格納し、`UInt64` 中間値への教科書どおりの遅延リダクション付き乗算を行い、ブロックごとに 1 回キャリー伝搬を実行します。最終リダクションはキャリーマスクを介した定数時間条件付き減算を使用します（秘密情報に依存する分岐はありません）。

`@cfg(feature = "crypto-accel")` を指定すると、内側の乗算が遅延リダクションを用いた AVX2 / NEON ベクトル化バリアントに置き換わります — 典型的なスループットはリファレンス実装の ~100 MiB/s に対して 2–4 GiB/s です。

### クランプの根拠 {#clamping-rationale}

`r` をクランプすること（特定のビットを 0 でマスクすること）により、Poly1305 は情報理論的にワンタイム安全になります。クランプは一様ランダムにクランプされた `r` 全体にわたる `r * (a + m + 2^128) mod p` の分布がほぼ一様になることを保証し、標準的な Wegman-Carter ユニバーサルハッシュの上界が適用できるようになります。

クランプを省略または変更すると**セキュリティ上の根拠が崩壊します**。`Poly1305.new` は自動的にクランプを行うため、これをバイパスしないでください。

### セキュリティに関する考慮事項 {#security-considerations-1}

- **ワンタイム鍵、例外なし。** 異なる 2 つのメッセージに同じ `(r, s)` を再利用すると、攻撃者は `r` を復元して任意のタグを偽造できます。AEAD 構成が存在するのは、まさにナンスごとに新しい鍵を導出してこれを防ぐためです。

- **タグ長は 16 バイト。** 切り詰めないでください。128 ビットタグが標準の Poly1305 出力であり、これより短いタグではセキュリティが許容閾値を下回ります。

- **定数時間検証。** HMAC と同じ規則です — タグの比較には `==` ではなく [`constant_time_eq`](/ja/docs/stdlib/subtle) を使用してください。

- **Poly1305 はハッシュではない。** `(r, s)` の鍵がセキュリティに不可欠であり、鍵なしの Poly1305 には意味がありません。

### テストベクタ — RFC 8439 {#test-vectors-rfc-8439}

抜粋確認（RFC 8439 §2.5.2）：

```
r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
s = 上記テストに埋め込み済み。完全な 32 バイト鍵:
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

- [`core.hash.crypto`](/ja/docs/stdlib/hash) — HMAC が基盤とする SHA-2 プリミティブ。
- [`core.security.kdf.hkdf`](/ja/docs/stdlib/security/kdf) — 基盤 PRF として HMAC を使用。
- [`core.security.aead`](/ja/docs/stdlib/security/aead) — TLS / QUIC で実際に Poly1305 が使われる ChaCha20-Poly1305 AEAD。
- [`core.subtle.constant_time`](/ja/docs/stdlib/subtle) — 定数時間タグ比較（必須）。

## 参考文献 {#references}

- [RFC 2104 — HMAC](https://datatracker.ietf.org/doc/html/rfc2104)
- [RFC 4231 — Identifiers and test vectors for HMAC-SHA-2](https://datatracker.ietf.org/doc/html/rfc4231)
- [RFC 8439 — ChaCha20-Poly1305 for IETF protocols](https://datatracker.ietf.org/doc/html/rfc8439)
- Bellare, Canetti, Krawczyk, "Keying Hash Functions for Message Authentication" (1996) — HMAC の安全性証明。
- Bernstein, "The Poly1305-AES message-authentication code" (2005).
