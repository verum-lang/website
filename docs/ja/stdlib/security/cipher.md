---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "ブロック暗号 (AES) とストリーム暗号 (ChaCha20) のプリミティブ。AEAD 構成で内部的に使用され、直接使用されることはほとんどありません。"
locale: "ja"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "a4d2d9c38557dbd6"
slug: "/ja/docs/stdlib/security/cipher"
---

# `core.security.cipher` — 対称暗号 {#core-security-cipher-symmetric-ciphers}

## 2つの暗号、いずれも AEAD 経由で使用 {#two-ciphers-both-used-through-aead}

Verum は、それぞれ異なる*ファミリー*に属する2つの対称暗号を提供します:

- **AES** — *ブロック暗号*。一度に1つの固定サイズブロック（16バイト）を暗号化します。ブロック暗号は、*モード*（CTR、GCM、CBC、ECB など）でラップして初めて有用な暗号方式になります。
- **ChaCha20** — *ストリーム暗号*。平文と XOR するキーストリームを生成します。任意の長さのデータを自然に暗号化でき、ブロックやパディングは不要です。

本番環境の Verum コードでこれらを直接使うことはほとんどありません — 代わりに [`aead`](/ja/docs/stdlib/security/aead) レイヤーを使用します。このレイヤーは各暗号を認証子と組み合わせ、TLS 1.3 や QUIC が必要とする完全な暗号化・復号検証（sealed/opened）API を提供します。

このモジュールが存在する理由は以下の通りです:

1. AEAD 構成には、クリーンで独立した監査可能な暗号コアが必要です。暗号と認証を分離することで、監査証跡がより明確になります。
2. 一部のプロトコルでは正当な理由で生の暗号が使用されます — たとえば QUIC の**ヘッダ保護**では、パケット番号をマスクするために AES-ECB（単一ブロック、モードなし）を使用します。これは AEAD レイヤーをバイパスして `aes.vr` から直接構築されています。
3. まれに、アプリケーションが独自のキーストリーム XOR 利用（例: カスタムのストリームベースプロトコル）を必要とする場合があります。

アプリケーションデータを暗号化したい場合は、**このページをスキップして [`aead`](/ja/docs/stdlib/security/aead) を使用してください。**

## 下位暗号の選択 {#which-cipher-underneath}

暗号の選択は AEAD レイヤーでのみ表れます:

| AEAD | 下位暗号 | 最適な環境 |
|---|---|---|
| AES-128-GCM | AES-128 | AES-NI を備えた x86_64、AES Crypto Ext を備えた ARMv8 |
| AES-256-GCM | AES-256 | 同上 — より高いセキュリティマージン |
| ChaCha20-Poly1305 | ChaCha20 | AES ハードウェアのないホスト（モバイル、組み込み、旧世代 CPU） |

本番環境向けの推奨事項:

- フリート内のすべてのマシンでハードウェア AES が利用可能な場合は、**AES-128-GCM** を優先してください。
- 多様なハードウェアやモバイルデバイスにデプロイする場合、または純粋なソフトウェアで予測可能な定数時間動作が必要な場合は、**ChaCha20-Poly1305** を優先してください。
- **AES-256-GCM** — 256ビットのセキュリティマージンが必要な場合（長期間保存されるデータ、極めて厳格な脅威モデル）に使用します。わずかに低速ですが、ハードウェアサポートは同じです。

ほとんどのブラウザはモバイルでは ChaCha20-Poly1305 を、デスクトップでは AES-GCM を優先します。TLS 1.3 では、クライアントの優先順位に基づいてサーバーがネゴシエートできます。

---

## AES — `core.security.cipher.aes` {#aes}

### AES とは {#what-is-aes}

AES（Advanced Encryption Standard）は、世界で最も広くデプロイされている対称暗号です（NIST FIPS 197、2001年）。ブロックサイズは128ビット、鍵長は128/192/256ビットです。Verum は128と256をサポートします — AES-192 は現代のプロトコルでネゴシエートされることがないため、意図的に省略されています。

AES 単体は暗号方式ではなく、擬似ランダム置換（PRP）です。16バイトのブロックと鍵を与えると、16バイトの暗号化ブロックを返します。より長いデータを暗号化するには、**暗号利用モード**と組み合わせます — AEAD には CTR、レガシー用途には CBC、まれな特殊用途（QUIC ヘッダ保護など）にのみ ECB を使用します。

### API {#api}

```verum
mount core.security.cipher.aes.{
    // 固定定数
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — ラウンド数
    AES128_NK,                   // 4  — u32 ワード単位の鍵長
    AES128_RK_WORDS,             // 44 — ラウンド鍵の合計 u32 ワード数

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // 型付き鍵とラウンド鍵状態
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // 操作
    aes128_encrypt_block,
    aes256_encrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### 概念 — ラウンド鍵、SubBytes、ShiftRows、MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES は各16バイトブロックを以下の手順で処理します:

1. **初期鍵加算**（ブロックとラウンド鍵 0 の XOR）。
2. 指定回数の**フルラウンド**（AES-128 は9回、AES-256 は13回）。各ラウンドは以下で構成されます:
   - **SubBytes** — 固定の256エントリ S-box を使って各バイトを置換します。
   - **ShiftRows** — 状態行列内のバイト位置を巡回シフトします。
   - **MixColumns** — 各列に GF(2^8) 上の固定多項式を乗算します。これにより、列内のすべてのバイトが拡散されます。
   - **AddRoundKey** — 次のラウンド鍵と XOR します。
3. MixColumns を除いてフルラウンドと同一の**最終ラウンド**。

ラウンド鍵の列（AES-128 では44個の `UInt32`、AES-256 では60個）は、`RoundKeys*.expand` を通じて暗号鍵から一度だけ拡張されます。これらを保持することで、`encrypt_block` は再導出をスキップできます — TLS ハンドシェイクごとに何百万回も呼び出されるためです。

### クイック例 — 1ブロックの暗号化 {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 付録 C.1 — 標準的な AES-128 テストベクトル。
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### 復号関数がない理由 {#why-no-decrypt-function}

明確な理由があります。このライブラリがサポートする AEAD モード（GCM）は**カウンタモードベース**です — 復号時は同じ CTR キーストリームを暗号文と XOR するだけなので、`aes_decrypt_block` を必要としません。現代のすべての AEAD はこの仕組みで動作します。AES の逆ラウンド（InvSubBytes / InvShiftRows / InvMixColumns）は、私たちが提供しない CBC モードの遺物です。

（レガシーな CBC 用途などで）AES 復号が必要な場合は Issue を立ててください — 100行程度の拡張ですが、利用者を CBC から AEAD へ誘導するため、デフォルトでの提供は見送っています。

### AES-192 がない理由 {#why-no-aes-192}

AES-192 は AES-128 と AES-256 の中間のセキュリティを提供しますが、扱いにくい鍵サイズ（24バイト）という代償を伴い、ハードウェアコストが高くプロトコルでもほとんど使われません。TLS 1.3 も QUIC も AES-192 をネゴシエートせず、需要もありません。これを除外することで監査対象範囲を小さく保っています。

### アルゴリズム詳細 — 専門家向け {#algorithm-deep-dive-for-professionals}

#### 鍵拡張 (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

AES-128（Nk = 4、Nr = 10、合計 `Nk × (Nr+1) = 44` 個の u32 ワード）の場合:

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

AES-256（Nk = 8、Nr = 14、合計 `4 * 15 = 60` ワード）では、仕様に一致させるためにループ内で `if i mod Nk == 4: temp = SubWord(temp)` も実行します — 4ワードごとのこの追加 SubWord が、より長い鍵スケジュールを補償します。

Verum の `RoundKeys*.expand` はこれを直接実装したものです。

#### ラウンド関数 (FIPS 197 §5.1) {#round-function-fips-197-5-1}

Verum は **SubBytes + ShiftRows** を1回のインデックス付き S-box 読み取りに統合しています（シフト後の位置はコード生成時に既知であるため、適切なオフセットを直接読み取るだけです）。

**MixColumns** は GF(2^8) 上での多項式 `{03}x^3 + {01}x^2 + {01}x + {02}` の乗算として符号化されています。`xtime` ヘルパーは `{02}` による乗算（左シフトと既約多項式 `{1b}` の条件付き XOR）を実装し、`xtime(x) ^ x` で `{03}x` を得ます。したがって、列変換全体は1バイトあたり XOR と数回の xtime 呼び出しのみで実行できます。

#### 体演算 {#field-arithmetic}

GF(2^8) の元は `Byte`（符号なし8ビット）として表現されます。AES の既約多項式は `x^8 + x^4 + x^3 + x + 1`（9ビット値として 0x11b、これを `xtime` が暗黙に適用）です。すべての演算は XOR ベースであり、条件付き還元も MSB マスクによって分岐なしで実装されています。

### サイドチャネル {#side-channels}

Verum のリファレンス AES は標準の256バイト S-box を使用しています。**これは共有ハードウェア上でキャッシュタイミング攻撃に対して脆弱です** — 同じ物理 CPU 上に同居する攻撃者が、暗号化ごとにどの S-box キャッシュラインにアクセスされたかを観測し、鍵バイトを統計的に復元できてしまいます。

本番環境では `@cfg(feature = "crypto-accel")` を有効にしてください — これにより `aes{128,256}_encrypt_block` と `RoundKeys*.expand` がハードウェアプリミティブに置き換わります:

- **Intel AES-NI** — `aesenc`、`aesdec`、`aeskeygenassist`。ハードウェアレベルで定数時間であり、現代の CPU では単一サイクルのスループットを持ちます。
- **Intel VAES (AVX-512)** — 4並列の AES。バルク処理ではスカラー AES-NI より約4倍高速です。
- **ARMv8 AES Crypto Extensions** — `aese`、`aesd`、`aesmc`、`aesimc` — 現代の Apple Silicon や Neoverse などで同等の保証を提供します。

これらはすべてハードウェア設計により定数時間で実行されます。リファレンス実装は、高速化パスを差分テストするための正規の「ゴールデン」実装として保持されており、`vcs/specs/L1-core/security/run/` のプロパティテストで検証されています。

### パフォーマンス {#performance}

| プラットフォーム | リファレンス（純粋 Verum） | 高速化版 |
|---|---|---|
| x86_64 Zen 4 + AES-NI | ~80 MiB/s | ~8 GiB/s |
| x86_64 Zen 4 + VAES-512 | ~80 MiB/s | ~20 GiB/s |
| ARMv8 Neoverse N1 + AES Ext | ~50 MiB/s | ~6 GiB/s |
| ARMv8 Apple M2 Ext | ~60 MiB/s | ~10 GiB/s |

単一ブロック操作（QUIC ヘッダ保護、1パケットあたり8〜12ブロック）では、リファレンス実装でも問題ありません — オーバーヘッドは無視できるレベルです。バルク処理（数メガバイトを暗号化する AEAD）では、ホットパス上で高速化パスが必須になります。

### テストベクトル — FIPS 197 付録 C {#test-vectors-fips-197-appendix-c}

スポットチェックはバイト単位で完全に一致します。表層テストについては `vcs/specs/L1-core/security/aes_gcm.vr` を、`run/` 配下の KAT 駆動実行も参照してください。

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### ChaCha20 とは {#what-is-chacha20}

ChaCha20 は Daniel J. Bernstein によるストリーム暗号で、[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) で標準化されています。主な特徴:

- 256ビット鍵、96ビットナンス（IETF バリアント）、32ビットカウンタ。
- （鍵、カウンタ、ナンス）の組ごとに64バイトのキーストリームブロックを生成。
- 暗号化 = 平文 XOR キーストリーム。復号も同一。
- **ソフトウェアで自然に定数時間。** テーブル参照もデータ依存の分岐もありません。32ビットワードに対する ADD / XOR / ROT のみで構成されます。

以下の用途で優先的に選択されます:

- AES ハードウェアのないプラットフォーム（ほとんどのモバイル、一部の組み込み、旧世代 x86）。
- 予測可能な定数時間実行が重要な状況。
- TLS 1.3 の `TLS_CHACHA20_POLY1305_SHA256` 暗号スイート。

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### クイック例 — 生のキーストリーム {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### クイック例 — メッセージの暗号化 {#quick-example-encrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn encrypt(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let mut ct = List.with_capacity(pt.len());
    chacha20_xor(key, 1, nonce, pt, &mut ct);   // RFC 8439 に準拠し counter=1
    ct
}

// 復号も同一 — XOR は自身の逆演算
let pt_again = encrypt(&key, &nonce, &ct);
```

### カウンタの開始値 {#counter-starting-value}

- カウンタ **0** は、ChaCha20-Poly1305 AEAD におけるワンタイム Poly1305 鍵の導出用に予約されています。
- カウンタ **1** から本文の暗号化が開始されます。

AEAD 以外で生の ChaCha20 を使用する場合、完全なキーストリームが必要であれば counter=0 から開始し、相互運用性のために RFC 8439 の規約に従う場合は counter=1 から開始してください。

### アルゴリズム — 専門家向け {#algorithm-for-professionals}

#### 状態行列 (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 は `UInt32` の 4×4 行列上で動作します:

```
row 0:  c   c   c   c       定数 "expand 32-byte k"（リトルエンディアン）
row 1:  k0  k1  k2  k3      鍵ワード 0..4
row 2:  k4  k5  k6  k7      鍵ワード 4..8
row 3:  n0  n1  n2  n3      n0 = カウンタ, n1..n3 = ナンス
```

#### クォーターラウンド {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

1ラウンドでは、以下にクォーターラウンドを適用します:

- 4つの列カルテット: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15)。
- 4つの対角カルテット: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14)。

合計20ラウンド（= 10列ラウンド + 10対角ラウンド）。ラウンド完了後、初期状態を加算し、リトルエンディアンでシリアライズして 64 バイトを得ます。

#### カウンタとナンスの更新 {#counter-and-nonce-evolution}

ブロックごとに `counter` を 1 インクリメントします（ラップアラウンドします。同じナンスで 2^32 ブロックに達するデプロイはプロトコル破綻です）。ナンスはメッセージ全体を通じて固定されたままです。

### パフォーマンス {#performance-1}

| プラットフォーム | リファレンス（純粋 Verum） | 高速化版 |
|---|---|---|
| x86_64 AVX2 | ~300 MiB/s | ~2.5 GiB/s |
| x86_64 AVX-512 | ~300 MiB/s | ~5 GiB/s |
| ARMv8 NEON | ~250 MiB/s | ~2 GiB/s |

ChaCha20 は自然にベクトル化できます — 4つの列が SIMD レジスタに収まり並列処理されます。`@cfg(feature = "crypto-accel")` による置換は、標準の SSE3 / AVX2 / AVX-512 / NEON 実装にバインドされます。

### サイドチャネル {#side-channels-1}

ChaCha20 はソフトウェア上で本質的に定数時間です — テーブル参照も秘密に依存する分岐もありません。リファレンス実装もこれを維持しています。特別なハードウェアは不要であり、ベクトル化されたバリアントであっても定数時間のままです。

### テストベクトル — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/cipher/aes.vr` | AES-128 + AES-256 コア |
| `core/security/cipher/chacha20.vr` | ChaCha20 ブロック + XOR ストリーム |

## 関連モジュール {#related-modules}

- [`core.security.aead.aes_gcm`](/ja/docs/stdlib/security/aead#aes-gcm) — 認証付きの GCM モード AES。
- [`core.security.aead.chacha20_poly1305`](/ja/docs/stdlib/security/aead#chacha20-poly1305) — Poly1305 と組み合わせた ChaCha20。
- [`core.mac.poly1305`](/ja/docs/stdlib/mac#poly1305) — AEAD で ChaCha20 と組み合わされるワンタイム認証子。

## 参考文献 {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — ChaCha20 仕様
- Bernstein, ["ChaCha, a variant of Salsa20"](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — AES の設計解説書。
