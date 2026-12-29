---
sidebar_position: 6
title: "aead — AEAD 暗号（AES-GCM、ChaCha20-Poly1305）"
description: "認証付き関連データ暗号（AEAD）。AES-128/256-GCM および ChaCha20-Poly1305。TLS 1.3 および QUIC で使用される AEAD レイヤです。"
status: partial
status_detail: "Ring 1.5（バイトプリミティブ）。純粋 Verum 製の AES-GCM および ChaCha20-Poly1305 実装。core-tests/security/aead/{aes_gcm, chacha20_poly1305} はインタプリタ下で合格しています。ネイティブ AOT ではパック済みバイト配列フィールドのローワリング制限を共有しています。"
locale: "ja"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b62839559b5ade59"
slug: "/ja/docs/stdlib/security/aead"
---

# `core.security.aead` — 認証付き暗号 {#core-security-aead-authenticated-encryption}

**Ring 1.5（`byte-primitive`） — 純粋 Verum による認証付き関連データ暗号**

## クイックスタート {#quick-start}

`chacha20_poly1305_seal` / `chacha20_poly1305_open` でメッセージを封印（seal）および開封（open）し、関連データ（AAD）を改ざんすると認証に失敗することを確認します：

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // AAD を改ざんすると認証がクリーンに失敗する
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## AEAD とは何か、なぜ重要なのか {#what-is-aead-and-why-does-it-matter}

**AEAD** とは **A**uthenticated **E**ncryption with **A**ssociated **D**ata（認証付き関連データ暗号）の略です。通信中に改ざんされる可能性のあるデータを暗号化するための、現代における*必須の*標準方式です。

AEAD スキームは 1 回の呼び出しで次の 3 つの処理を行います。

1. 平文を暗号文へ**暗号化**します（共有鍵と一意なナンスを使用）。
2. 暗号文を**認証**します — 受信側が検証する短いタグ（16 バイト）を生成します。
3. **関連データ（AAD）を認証**します — 暗号化は*されない*ものの、タグによって*保護される*追加のバイト列です（パケットヘッダ、ルーティングメタデータなど）。

暗号文や AAD が通信途中で改変されていた場合、復号は `TagMismatch` エラーでクリーンに失敗し、平文は一切露出しません。これにより、次のような攻撃クラス全体を防止できます。

- 暗号文における**ビット反転攻撃**（古典的な CTR モード攻撃）。
- **パディングオラクル攻撃**（古典的な CBC モード攻撃）。
- **選択暗号文攻撃**全般。

TLS 1.3（RFC 8446）は AEAD を必須としています。QUIC（RFC 9001）も AEAD を必須としています。TLS 1.2 の古い「encrypt-then-MAC」CBC 暗号スイートは非推奨となりました。これらは後付けの AEAD 構成であり、多くの実装で MAC 検証に微妙なバグが生じたためです。

保存または送信されるデータを暗号化する場合は、必ず AEAD を使用してください。生の AES + 生の HMAC ではありません。CBC + HMAC-then-encrypt でもありません。常に AEAD を使用します。

## 2 つの AEAD、1 つの API 形状 {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                     AEAD API (same shape for both)               │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Pure Verum        │              │  Pure Verum (ARX)        │
   │  TLS/QUIC default  │              │  Constant-time software  │
   └────────────────────┘              └──────────────────────────┘
```

どちらの AEAD も同じ `encrypt(iv, aad, plaintext, &mut ct, &mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)` の契約を公開しており、AES-GCM では `Result<(), GcmError>`、ChaCha20-Poly1305 では `Result<(), AeadError>` を返します。

## どちらの AEAD を使うべきか {#which-aead-should-i-use}

| シナリオ | 推奨 |
|---|---|
| AES-NI を備え、大量に暗号化するサーバー | AES-128-GCM または AES-256-GCM |
| バッテリー消費を抑えたいモバイルクライアント | ChaCha20-Poly1305 |
| AES アクセラレーションのない組み込み環境 | ChaCha20-Poly1305 |
| 長期（50 年以上）のセキュリティが必要な場合 | AES-256-GCM |
| 保存データの暗号化（data at rest） | どちらでも可 — AES-256-GCM が一般的 |
| TLS 1.3 との相互運用 | ハンドシェイクでネゴシエート |
| QUIC との相互運用 | TLS 1.3 のネゴシエーションを継承 |

迷った場合は、**プロトコル仕様が推奨する方式に従ってください**。プロトコル上の制約がない新規設計では、**AES-NI があるホストでは AES-128-GCM、ないホストでは ChaCha20-Poly1305** を選択するのが適切です。これは実際の TLS 1.3 でもネゴシエートされる選択です。

## 3 つの絶対ルール — 二度読んでください {#the-three-hard-rules-read-twice}

1. **同じ鍵でナンスを絶対に再利用しないこと。** 一度たりとも許されません。ナンスの再利用は AES-GCM と ChaCha20-Poly1305 の双方を*壊滅的に*破綻させます — 攻撃者が認証鍵を復元し、任意のメッセージを偽造できるようになります。標準ライブラリは AES-GCM と ChaCha20-Poly1305 を提供しており、AES-GCM-SIV のようなナンス誤用耐性方式や拡張ナンスの XChaCha20-Poly1305 は現在提供されていません。提供されるすべての暗号方式において、ナンスは **(鍵, メッセージ) ごとに一意**でなければなりません。

2. **タグを絶対に切り詰めないこと。** 16 バイトの完全なタグこそが認証保証です。8 バイトや 12 バイトに切り詰めると、偽造耐性が著しく低下します。

3. **復号失敗時に部分的な平文を絶対に露出させないこと。** ライブラリはすでにこれを強制しています：`decrypt` は平文を一切公開する*前に*タグを検証します。より低レベルのプリミティブを直接呼び出す場合は、この不変条件を維持する必要があります。

これらは Verum 特有の癖ではなく、普遍的な AEAD のルールです。安全な AEAD の実装はすべてこれらに従います。

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### AES-GCM とは {#what-is-aes-gcm}

AES-GCM は **Counter モード**の AES（機密性のため）と **GHASH**（GF(2^128) 上の多項式ハッシュ MAC）を組み合わせた方式です。[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D) で定義されています。TLS 1.2 以降で標準化され、TLS 1.3 では必須となっています。

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — 同一の形状。鍵は &AesKey256（32 バイト）
```

### 12 バイト IV — TLS/QUIC の規約 {#12-byte-iv-the-tls-quic-convention}

本 API は 12 バイトの IV **のみ**を受け付けます。NIST SP 800-38D では内部で `GHASH(IV || 0^s || len(IV))` を導出することにより任意長の IV も許容していますが、次の理由によります。

- 12 バイト IV では直接的な `J_0 = IV || 0x00000001` 構成を使用できます（より高速かつ単純です）。
- すべての現代的プロトコル（TLS 1.3、QUIC、GCM-SIV の元仕様、IPsec ESP）が 12 バイトに標準化しています。
- 非標準の IV 長は誤用の罠です。フォールバックの GHASH 導出は余分な AES-ECB ブロックを消費し、ナンス一意性モデルを複雑にします。

12 バイトのパスのみを公開することで、誤ってナンス再利用を引き起こすコードを書かれにくくしています。

### クイック例 {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // 封緘（暗号化とタグ生成）
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … ct + tag（および aad）をネットワーク経由で送信 …

    // 開封（検証と復号）
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 バイト（鍵ストアから取得）
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// Aes128Gcm と同一の encrypt/decrypt API
```

### アルゴリズム — 専門家向け {#algorithm-for-professionals}

#### セットアップ {#setup}

```
H    = E_K(0^128)                    # "ハッシュサブ鍵" — GHASH 鍵
J_0  = IV || 0x00 0x00 0x00 0x01     # 初期カウンタ（96 ビット IV の場合）
```

#### 暗号化 {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # J_0+1 から開始するカウンタモード
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # 認証タグ
```

- `GCTR_K(counter, plain)` は `plain` と `E_K(counter)`、`E_K(counter+1)`、`E_K(counter+2)`、… の XOR をとります。
- `GHASH_H(X)` は `H` を鍵とする GF(2^128) 上の多項式ハッシュです。既約多項式は `x^128 + x^7 + x^2 + x + 1` です。

#### 復号 {#decrypt}

まずタグを*先に*検証します。

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

タグ比較には [`constant_time_eq`](/ja/docs/stdlib/subtle) を使用します — 攻撃者が 1 バイトずつタグを偽造できるようにしてしまうタイミング攻撃を防ぐために不可欠です。

### GHASH の内部構造と実装 {#ghash-internals-and-implementation}

GHASH は GF(2^128) 上の Wegman-Carter ユニバーサルハッシュです。各 16 バイトブロックについて、アキュムレータに XOR してから、GF(2^128) 上でアキュムレータに `H` を乗算します。既約多項式は 16 バイトブロックの上位バイトにビット反転した `0xE1` として表現されます — `core/security/aead/aes_gcm.vr`（`gf_mul`）を参照してください。

`core.security.aead.aes_gcm` は、C FFI シムや独立したハードウェアアクセラレーション機能フラグを持たない **純粋 Verum** 実装です。基盤となる純粋 Verum 製 AES ブロック暗号は S-box ルックアップテーブルを使用するため、共有ハードウェア上で定数時間の純粋ソフトウェア実行が必要な場合は `ChaCha20Poly1305` を優先してください。

単一呼び出しでのワイヤフレーミング（`ciphertext || tag`）用に、`aes128_gcm_seal`、`aes128_gcm_open`、`aes256_gcm_seal`、および `aes256_gcm_open` も提供しています。

---


## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### ChaCha20-Poly1305 とは {#what-is-it}

ChaCha20 と Poly1305 を組み合わせた RFC 8439 の AEAD 構成です。この設計の優れた点は次のとおりです。

- **Poly1305 はワンタイム MAC です** — しかし、この構成ではメッセージごとに `ChaCha20(key, counter=0, nonce)` から新しい Poly1305 鍵を導出します。
- 一意な (key, nonce) のペアごとに独立した専用の Poly1305 鍵が得られます。ワンタイム鍵の規律が自動的に保たれるため、利用者が意識する必要はありません。
- データは `ChaCha20(key, counter=1..N, nonce)` で暗号化されます。
- 基盤プリミティブのすべてが ADD、XOR、および整数乗算のみで動作します。**ソフトウェア実装において本質的に定数時間（constant-time）です。**

これが、モバイルや組み込み環境において第一選択の AEAD とされる理由です。

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

ナンス型のエイリアスについて：`cipher/chacha20.vr` の `ChaChaNonce` も `[Byte; 12]` であるため、AEAD パラメータの `[Byte; 12]` 型と互換に使用できます。

### クイック例 {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### アルゴリズム — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# 最初の ChaCha20 ブロックからワンタイム Poly1305 鍵を導出
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# counter=1 から開始して平文を暗号化
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# MAC 入力を構築
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# タグを計算
tag = Poly1305(poly_key, mac_data)
```

検証: 受信した暗号文 + AAD から `tag` を再計算し、`constant_time_eq` を用いて送信されてきたタグと比較します。一致した場合に限り、ChaCha20_XOR で復号します。

### 実装に関する注記 {#implementation-notes}

`core.security.aead.chacha20_poly1305` は、`core.security.cipher.chacha20` および `core.mac.poly1305` 上でテーブル参照も独立したハードウェアアクセラレーション機能フラグも使わずに完全に純粋な Verum で実行されます。単一呼び出しでの `ciphertext || tag` フレーミングには、`chacha20_poly1305_seal` および `chacha20_poly1305_open` を使用してください。

### テストベクトル — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## セキュリティ上の考慮事項 — 両 AEAD 共通 {#security-considerations-shared-by-both-aeads}

### ナンスの一意性 — 最重要ルール {#nonce-uniqueness-the-1-rule}

AES-GCM と ChaCha20-Poly1305 のどちらも、1 つの (key, nonce) ペアで 2 つの異なるメッセージを暗号化すると**壊滅的に破綻**します。

- 攻撃者は 2 つの暗号文の XOR をとることで、2 つの平文の XOR を得られます — 古典的なストリーム暗号の破綻です。
- さらに悪いことに、攻撃者は認証鍵を復元し、その (key, nonce) に対する任意のメッセージを偽造できます。

一意性を保証するための戦略は次のとおりです。

1. **カウンタベースのナンス** — 鍵ごとに 64 ビットのカウンタを維持し、12 バイトナンスの下位 8 バイトへシリアライズします。TLS / QUIC で最も一般的な構成です。
2. **ランダムな 96 ビットナンス** — 誕生日限界による衝突まで約 2^48 個のナンスが利用可能です。鍵あたり数十億メッセージ程度であれば許容できます。
3. **シーケンス番号との XOR** — 実際の TLS 1.3 では、鍵ごとに固定された静的 IV に対してレコードシーケンス番号を XOR しています。これは決定的でありながら、シーケンス番号がラップアラウンドしない限り一意性を保証します。

Verum の API はナンスの一意性を強制**しません** — これは呼び出し元の責任です。判断に迷う場合は、対象の仕様・プロトコルがどのように扱っているかを確認してください。

### メッセージ長の制限 {#message-length-limits}

- **AES-GCM**: メッセージあたり最大 `2^36 - 32 = ~64 GiB`。この上限は 32 ビットカウンタ + 128 ビットブロックサイズに由来します。この上限に近づく前に鍵をローテーションしてください。
- **ChaCha20-Poly1305**: メッセージあたり最大 `2^38 - 64 = 274_877_906_880` バイト（~256 GiB）（カウンタ `0` はワンタイム Poly1305 鍵の導出に使われるため `(2^32 - 1) × 64`）。

実際には、TLS 1.3 はこれらの上限より*はるかに*手前で鍵をローテーションします（`2^24 ≈ 16 M` レコードごと）。

### タグ偽造 {#tag-forgery}

どちらの AEAD も 128 ビットのタグを持ちます。偽造には平均 2^128 回の試行が必要であり、計算量的に実行不可能です。タグを切り詰めないでください。

### 認証付き関連データ (AAD) のセマンティクス {#authenticated-associated-data-aad-semantics}

- AAD は認証されますが**暗号化はされません**。平文のまま通信路を流れます。
- 典型的な用途: プロトコルヘッダ（TLS レコード種別、QUIC パケット番号、ルーティングメタデータ）。
- AAD + 平文は暗号学的に結合されています。鍵なしでどちらか一方を改変すると `TagMismatch` になります。

シークレットを AAD に入れないでください。AAD は平文です。

### ChaCha20-Poly1305 の方がわずかに安全な場合 {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 には AES-GCM に対して 1 つのアーキテクチャ上の利点があります。それは、定数時間の AES 実装を必要としないことです（ソフトウェアでの定数時間 AES 実装は困難です）。AES-NI を持たないプラットフォームでは、リファレンス AES がキャッシュタイミング脆弱性を持つパスになり得ますが、ChaCha20 は本質的にタイミングセーフです。

このため、AWS はモバイルデバイスでのクライアント側暗号化に ChaCha20-Poly1305 を推奨しており、Google も Android 上の QUIC に対して強く推奨しました。

---

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/security/aead/mod.vr` | モジュールのルート + 再エクスポート |
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## 関連モジュール {#related-modules}

- [`core.security.cipher.aes`](/ja/docs/stdlib/security/cipher#aes) — 基盤となるブロック暗号。
- [`core.security.cipher.chacha20`](/ja/docs/stdlib/security/cipher#chacha20) — 基盤となるストリーム暗号。
- [`core.mac.poly1305`](/ja/docs/stdlib/mac#poly1305) — ChaCha20-Poly1305 内部のワンタイム MAC。
- [`core.subtle.constant_time`](/ja/docs/stdlib/subtle) — 定数時間タグ検証。
- [`core.security.kdf.hkdf`](/ja/docs/stdlib/security/kdf) — 通常、共有シークレットから AEAD 鍵を導出するために使用されます。

## 参考文献 {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — AEAD インターフェース
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — ChaCha20-Poly1305 TLS 暗号スイート
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — TLS 1.3 における AEAD の使用法
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — QUIC パケット保護
- Rogaway, "Authenticated encryption and the GCM security proof" (2004)
