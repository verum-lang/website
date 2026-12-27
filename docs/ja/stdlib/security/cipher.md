---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "ブロック暗号 (AES) とストリーム暗号 (ChaCha20) のプリミティブ。AEAD 構成で内部的に使用され、直接使用されることはほとんどありません。"
status: unverified
status_detail: "Ring 1.5（byte-primitive）。純粋 Verum による AES-128/256 および ChaCha20 実装。適合性スイートはインベントリ上で unverified のままですが、単一ブロック AES の FIPS 197 テストベクトルはインタプリタと AOT の双方で合格し、ChaCha20 はインタプリタで合格しています。"
locale: "ja"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/ja/docs/stdlib/security/cipher"
---

# `core.security.cipher` — 対称暗号 {#core-security-cipher-symmetric-ciphers}

**Ring 1.5（`byte-primitive`）— 純粋 Verum による AES-128/256 ブロック暗号および ChaCha20 ストリーム暗号**

## クイックスタート {#quick-start}

NIST FIPS 197 Appendix B のテストベクトルを使用して単一の 16 バイトブロックを暗号化および復号します（アプリケーションデータには [`core.security.aead`](/ja/docs/stdlib/security/aead) の使用を推奨します）：

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // NIST FIPS 197 Appendix B の鍵と平文ブロック
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // FIPS 197 Appendix B の暗号文は 0x39, 0x25, 0x84, 0x1d で始まる
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## 2つの暗号、いずれも AEAD 経由で使用 {#two-ciphers-both-used-through-aead}

Verum は、それぞれ異なる*ファミリー*に属する2つの対称暗号を提供します:

- **AES** — *ブロック暗号*。一度に1つの固定サイズブロック（16バイト）を暗号化または復号します。ブロック暗号は、*モード*（CTR、GCM、CBC、ECB など）でラップして初めて有用な暗号方式になります。
- **ChaCha20** — *ストリーム暗号*。平文と XOR するキーストリームを生成します。任意の長さのデータを自然に暗号化でき、ブロックやパディングは不要です。

本番環境の Verum コードでこれらを直接使うことはほとんどありません — 代わりに [`aead`](/ja/docs/stdlib/security/aead) レイヤーを使用します。このレイヤーは各暗号を認証子と組み合わせ、TLS 1.3 や QUIC が必要とする完全な暗号化・復号検証（sealed/opened）API を提供します。

このモジュールが存在する理由は以下の通りです:

1. AEAD 構成には、クリーンで独立した監査可能な暗号コアが必要です。暗号と認証を分離することで、監査証跡がより明確になります。
2. 一部のプロトコルでは正当な理由で生の暗号が使用されます — たとえば QUIC の**ヘッダ保護**では、パケット番号をマスクするために単一ブロック AES（モードなし）を使用します。これは AEAD レイヤーをバイパスして `aes.vr` から直接構築されています。
3. まれに、アプリケーションが独自のキーストリーム XOR 利用（例: カスタムのストリームベースプロトコル）を必要とする場合があります。

アプリケーションデータを暗号化したい場合は、**このページをスキップして [`aead`](/ja/docs/stdlib/security/aead) を使用してください。**

## 下位暗号の選択 {#which-cipher-underneath}

暗号の選択は主に AEAD レイヤーで表れます:

| AEAD | 下位暗号 | 定数時間ソフトウェア動作 |
|---|---|---|
| AES-128-GCM | AES-128 | テーブル駆動の純粋 Verum リファレンス（[サイドチャネル](#side-channels)を参照） |
| AES-256-GCM | AES-256 | テーブル駆動の純粋 Verum リファレンス（256 ビット鍵） |
| ChaCha20-Poly1305 | ChaCha20 | 純粋ソフトウェアで自然に定数時間（ARX のみ、テーブル参照なし） |

選択の指針:

- 純粋ソフトウェアで予測可能な定数時間動作が必要な場合や、多様なハードウェアにデプロイする場合は、**ChaCha20-Poly1305** を優先してください。
- プロトコル互換性のため AES-GCM が必要な場合（TLS 1.3 / QUIC の暗号スイートなど）、または 256 ビットの鍵マージンが義務付けられている場合は、**AES-128-GCM** または **AES-256-GCM** を使用してください。

---

## AES — `core.security.cipher.aes` {#aes}

### AES とは {#what-is-aes}

AES（Advanced Encryption Standard）は、世界で最も広くデプロイされている対称暗号です（NIST FIPS 197、2001年）。ブロックサイズは128ビット、鍵長は128/192/256ビットです。Verum は128と256をサポートします — AES-192 は現代のプロトコルでネゴシエートされることがないため、意図的に省略されています。

AES 単体は暗号方式ではなく、擬似ランダム置換（PRP）です。16バイトのブロックと鍵を与えると、変換された16バイトのブロックを返します。より長いデータを暗号化するには、**暗号利用モード**と組み合わせます — AEAD には CTR/GCM、レガシー相互運用には CBC、まれな特殊用途（QUIC ヘッダ保護など）にのみ単一ブロック ECB を使用します。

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
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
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

ラウンド鍵の列（AES-128 では44個の `UInt32`、AES-256 では60個）は、`RoundKeys128.expand` または `RoundKeys256.expand` を通じて暗号鍵から一度だけ拡張されます。これらを保持することで、ブロック操作のたびに再導出する手間を省けます。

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

### 単一ブロック復号 (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` および `aes256_decrypt_block` は、FIPS 197 §5.3 の逆暗号（`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`）を実装しており、拡張済みの**同一の** `RoundKeys128` / `RoundKeys256` スケジュールを逆順のラウンドで走査します。そのため、呼び出し側で復号用の別鍵スケジュールを用意する必要はありません。

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

AES-GCM などの現代的な AEAD モードはカウンタモードベースであり、暗号化と復号のどちらでも `aes128_encrypt_block` / `aes256_encrypt_block` のみを呼び出します。逆ブロック関数はブロックモードのプロトコルと相互運用する呼び出し側のために用意されています。アプリケーションデータには常に [`core.security.aead`](/ja/docs/stdlib/security/aead) を優先して使用してください。

### AES-192 がない理由 {#why-no-aes-192}

AES-192 は AES-128 と AES-256 の中間のセキュリティを提供しますが、プロトコルでほとんど使われない扱いにくい鍵サイズ（24バイト）という代償を伴います。TLS 1.3 も QUIC も AES-192 をネゴシエートしません。これを除外することで監査対象範囲を小さく保っています。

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

Verum の `RoundKeys128.expand` と `RoundKeys256.expand` はこれを直接実装したものです。

#### ラウンド関数 (FIPS 197 §5.1 & §5.3) {#round-function-fips-197-5-1-5-3}

順方向ラウンドでは、16 個の状態バイトを 256 バイトの順方向 S-box（`SBOX`）に通して読み取り、ShiftRows の列インデックスを直接対応付けて MixColumns を適用し、ラウンド鍵と XOR します。

**MixColumns** は各列に GF(2^8) 上の `{03}x^3 + {01}x^2 + {01}x + {02}` を乗算します。`xtime` ヘルパーは `{02}` による乗算（左シフトと還元多項式 `{1b}`）を実装しており、`xtime(x) ^ x` で `{03}x` を得ます。逆ラウンドでは `INV_SBOX` を使用し、`xtime` を合成して `InvMixColumns` 向けの GF(2^8) 乗数 `{09}`、`{0b}`、`{0d}`、`{0e}` を構成します。

#### 体演算 {#field-arithmetic}

GF(2^8) の元は `Byte`（符号なし8ビット）として表現されます。AES の還元多項式は `x^8 + x^4 + x^3 + x + 1`（9ビット値として `0x11b`）です。`xtime` は左に 1 ビットシフトして 8 ビットにマスクし、最上位ビット（`b & 0x80`）を判定して、立っている場合に条件付きで `0x1B` を XOR します。

### サイドチャネル {#side-channels}

`core/security/cipher/aes.vr` は、256 バイトのルックアップテーブル（`SBOX` および `INV_SBOX`）と `xtime` 内のデータ依存分岐を用いた純粋 Verum リファレンス実装を提供しています。**256 バイト S-box へのテーブル参照は共有ハードウェア上でキャッシュタイミング攻撃に対して脆弱です** — 同じ物理 CPU 上に同居する攻撃者がキャッシュラインアクセスを観測し、鍵バイトを統計的に復元できてしまいます。ハードウェア AES-NI / ARMv8 Crypto Extension による置換は、この純粋 Verum リファレンスモジュールには含まれていません。

ハードウェア AES 命令のない共有ハードウェアや信頼できないハードウェア上で定数時間ソフトウェア実行が必要な場合は、定数時間の ARX 演算のみを使用する **ChaCha20**（[`core.security.aead.chacha20_poly1305`](/ja/docs/stdlib/security/aead#chacha20-poly1305) 経由）を優先してください。

### テストベクトル — FIPS 197 付録 C {#test-vectors-fips-197-appendix-c}

単一ブロック AES-128（FIPS 197 付録 C.1）および AES-256（付録 C.3）の暗号化・復号ラウンドトリップテストベクトルは、インタプリタおよび AOT 実行の双方で公開されている FIPS 197 出力と一致します。

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### ChaCha20 とは {#what-is-chacha20}

ChaCha20 は Daniel J. Bernstein によるストリーム暗号で、[RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439) で標準化されています。主な特徴:

- 256ビット鍵、96ビットナンス（IETF バリアント）、32ビットカウンタ。
- （鍵、カウンタ、ナンス）の組ごとに64バイトのキーストリームブロックを生成。
- 暗号化 = 平文 XOR キーストリーム。復号も同一。
- **ソフトウェアで自然に定数時間。** テーブル参照もデータ依存の分岐もありません。32ビットワードに対する ADD / XOR / ROT のみで構成されます。

以下の用途で優先的に選択されます:

- AES ハードウェアのないプラットフォーム（モバイル、組み込み、旧世代 CPU）。
- 予測可能な定数時間ソフトウェア実行が重要な状況。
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

### クイック例 — メッセージの暗号化と復号 {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // RFC 8439 に準拠し counter=1
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // 復号も同一 — XOR は自身の逆演算
    xor_stream(key, nonce, ct.as_slice())
}
```

### カウンタの開始値 {#counter-starting-value}

- カウンタ **0** は、ChaCha20-Poly1305 AEAD におけるワンタイム Poly1305 鍵の導出用に予約されています。
- カウンタ **1** から本文の暗号化が開始されます。

AEAD 以外で生の ChaCha20 を使用する場合、完全なキーストリームが必要であれば `counter = 0` から開始し、相互運用性のために RFC 8439 の規約に従う場合は `counter = 1` から開始してください。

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

1回のダブルラウンドでは、以下にクォーターラウンドを適用します:

- 4つの列カルテット: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15)。
- 4つの対角カルテット: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14)。

合計20ラウンド（= 10列ラウンド + 10対角ラウンド）。ラウンド完了後、初期状態を加算（ラップアラウンドする 32 ビット加算）し、リトルエンディアンでシリアライズして 64 バイトを得ます。

#### カウンタとナンスの更新 {#counter-and-nonce-evolution}

ブロックごとに `counter` を 1 インクリメントします（ラップアラウンドします。TLS や QUIC などの呼び出し側では、同一の鍵・ナンス組のもとでカウンタが決してラップアラウンドしないよう、1 ナンスあたり最大 2^32 × 64 バイトの平文上限を強制します）。ナンスはメッセージ全体を通じて固定されたままです。

### ChaCha20 のサイドチャネル特性 {#chacha20-side-channel-profile}

ChaCha20 はソフトウェア上で本質的に定数時間です — テーブル参照も秘密に依存する分岐もありません。`core/security/cipher/chacha20.vr` は 32 ビットのラップアラウンド加算、XOR、およびビット回転のみでラウンドを実装しており、特別なハードウェアなしで純粋 Verum のまま定数時間実行を維持します。

### テストベクトル — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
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
| `core/security/cipher/aes.vr` | AES-128 + AES-256 ブロック暗号化・復号コア |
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
