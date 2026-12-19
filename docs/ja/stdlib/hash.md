---
sidebar_position: 6
title: "hash — 保証によって分類されたダイジェスト"
description: "checksum / fast / crypto / legacy。これら 4 つは相互に代替可能ではなく、mount 行がどれに依存しているかを明示します。"
status: unverified
locale: "ja"
canonicalId: "stdlib/hash"
canonicalSha256: "5da58f27d8bcdffd"
slug: "/ja/docs/stdlib/hash"
---

# `core.hash` — 提供する保証によって分類されたハッシュ関数 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

ハッシュ関数は必要とする性質によって選ぶものであり、以下の 4 つの性質は**相互に代替可能ではありません**。このモジュールはアルゴリズムの系統や時代ではなく**保証**によって分割されているため、呼び出し箇所の `mount` 行を見れば呼び出し側が何に依存しているかが即座に分かり、誤った選択はファイルを開かなくてもレビュー時に判別できます。

| モジュール | 保証 | 用途 | 決して使ってはいけない用途 |
|---|---|---|---|
| `core.hash.checksum` | **偶発的な**破損を検出する | ノイズに対する通信・ストレージの整合性検査 | 攻撃者が触れうるものすべて |
| `core.hash.fast` | 高速で分布が良好だが**非暗号学的** | ハッシュテーブル、スケッチ、シャーディング、キャッシュキー | コンテンツアドレッシング、重複排除、署名 |
| `core.hash.crypto` | 耐衝突性および原像計算困難性 | コミットメント、署名、鍵スケジュール、コンテンツアドレッシング | — |
| `core.hash.legacy` | 設計上は暗号学的だが実用上は**破綻済み** | ワイヤープロトコルがそのバイト列を強制する場合のみ | あらゆるセキュリティ特性 |

鍵付き認証はハッシュではありません — [`core.mac`](/ja/docs/stdlib/mac) を参照してください。

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

チェックサムはビット反転、途切れた書き込み、および不良セクタを検出します。セキュリティ特性は一切提供しません。同じ CRC を持つ別の入力を生成することは攻撃ではなく、線形代数の演習問題にすぎません。敵対者が「ノイズ」である場合に使用してください。

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

高速・鍵なし・非暗号学的です。ハッシュテーブル、カーディナリティスケッチ、シャーディング、キャッシュキーの適切なデフォルトです。

**唯一のリスク:** これらは鍵なしであり内部仕様も公開されているため、入力を選択できる攻撃者は衝突を計算してハッシュテーブルをリストへ劣化させることができます（アルゴリズム計算量 DoS 攻撃）。入力が信頼境界を越える場合は、[`core.mac.hmac`](/ja/docs/stdlib/mac) で鍵付きハッシュ化するか、[`core.random.secure`](/ja/docs/stdlib/random) からスケッチのシードを取得してください。

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

ここに自由な選択の余地はありません。SHA-1 の耐衝突性は失われています（SHAttered、2017 年；chosen-prefix 衝突は 2020 年以降可能）。原像計算困難性は依然として維持されており、RFC 6455 が使い続けられる理由もそこにあります（WebSocket の accept-key はダイジェストからセキュリティ特性を導出しないハンドシェイクのエコーにすぎません）。署名、証明書、コミットメント、または重複排除には決して SHA-1 を使用しないでください。

## `core.hash.crypto` — 耐衝突性ダイジェスト {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="SHA-256 の検証はバックエンド固有です"}

macOS arm64 環境では、通常のインタプリタによる `Sha256.digest` 呼び出しは完了し、ブロックをまたぐ既知解入力（known-answer input）の期待されるすべてのダイジェストバイトと一致します。これは [`Sha256` 実装](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr) における更新、圧縮、パディング、最終化、および推論された `UInt64.to_be_bytes()` の長さ変換を検証するものです。

この結果は、完全なアルゴリズム適合性、他のハッシュ実装、あるいはネイティブでのダイジェスト実行を保証するものではありません。ネイティブ配列コンシューマには引き続き [配列呼び出し結果のストレージおよび制御フローの制限](/ja/docs/architecture/codegen#storage-of-array-call-results) があります。焦点を絞った LLVM/JIT 変換チェックは、完全な AOT ダイジェストプログラムを検証するものではありません。各アルゴリズムおよびバックエンドにはそれぞれ固有の検証が必要です。

:::

3 つのハッシュファミリーがファーストクラスのプリミティブとして提供されています:

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4。TLS 1.3 のデフォルト、署名エコシステム、および標準ワイヤーダイジェスト。
* **SHA-3 & SHAKE** (`sha3`) — FIPS PUB 202 Keccak-f[1600] スポンジ（`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`）。耐量子方式（ML-KEM、ML-DSA、SLH-DSA）および XOF ワークロードで使用されます。
* **BLAKE3** (`blake3`) — 3 つのモード（鍵なし / 鍵付き / コンテキスト束縛 KDF）および拡張出力（XOF）モードを備えた最新の高速ハッシュ。コンテンツアドレッシング、最新の Merkle コミットメント、および高速ストリーミングのデフォルトです。

| バリアント | ブロック / レートサイズ | 出力サイズ | 典型的な用途 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF デフォルト、大半の署名、チェックサム、Rekor v1 エントリ ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384` スイート、ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 内部ハッシュ、HKDF-SHA512、広幅出力バリアント |
| SHA3-256 | 136 B（レート） | 32 B | FIPS 202 スポンジダイジェスト、耐量子鍵スケジュール |
| SHA3-512 | 72 B（レート） | 64 B | FIPS 202 広幅スポンジダイジェスト |
| SHAKE128 / SHAKE256 | 168 B / 136 B（レート） | 任意（XOF） | ML-KEM / ML-DSA の行列およびシード拡張 |
| BLAKE3 | 64 B | 32 B（デフォルト）/ 任意（XOF） | コンテンツアドレッシング、IPFS CIDv1、Merkle コミットメント、高速ストリーミング |

すべてのバリアントは設計上定数時間であり、ホットパスの圧縮処理を `@intrinsic` 経由でルーティングするため、リンク時に SIMD / ハードウェアアクセラレーションバックエンドが有効化されます（`@cfg(feature = "crypto-accel")` により SHA-2 には SHA-NI / ARMv8 SHA-2 Crypto Extensions がバインドされ、BLAKE3 は実行時機能フラグセットに応じて BLAKE3 チームの上流実装 / NEON / AVX2 / AVX-512 バックエンドから選択します）。

## API サーフェス {#api-surface}

### 型とコンストラクタ {#type-constructors}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512};

// ストリーミング状態
let mut s: Sha256 = Sha256.new();

// ワンショット
let digest: [Byte; 32] = Sha256.digest(data);
```

### ストリーミング操作 {#streaming-operations}

バイト列を供給するには `update` を、ストリーミング状態を消費するには `finalize` を使用します。SHA-256 では、`fork()` が連鎖ワード、バイト数、および部分ブロックをコピーします。複数のメッセージが共通のプレフィックスを持つ場合、一度だけ吸収してから各サフィックスを追加する前にフォークできます。一方のブランチを最終化しても、他方のブランチは引き続き利用可能です。既知解テストプログラムはブロック内部でのフォーク後の両方のダイジェストを検査します。[SHA-256 フォークテスト](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)

### サイズ定数 {#size-constants}

```verum
core.hash.crypto.sha256.BLOCK_SIZE   // 64
core.hash.crypto.sha256.OUTPUT_SIZE  // 32

core.hash.crypto.sha384.BLOCK_SIZE   // 128（SHA-512 から継承）
core.hash.crypto.sha384.OUTPUT_SIZE  // 48

core.hash.crypto.sha512.BLOCK_SIZE   // 128
core.hash.crypto.sha512.OUTPUT_SIZE  // 64
```

### 低レベル圧縮プリミティブ（SHA-512） {#low-level-compression-primitive-sha-512}

SHA-384、SHA-512/256、および圧縮関数を共有するその他の SHA-512 ベース方式向けに公開されています。

```verum
public fn compress_block(
    h: &mut [UInt64; 8],
    block: &[Byte; 128],
);
```

## 基本的な使い方 {#basic-usage}

### ワンショットハッシュ {#one-shot-hash}

```verum
mount core.hash.crypto.sha256.{Sha256};

fn example_one_shot() {
    let data = b"The quick brown fox jumps over the lazy dog";
    let digest: [Byte; 32] = Sha256.digest(data);
    // digest == d7a8fbb307d7809469ca9abcb0082e4f8d5651e46d3cdb762d02d0bf37c9e592
}
```

### ストリーミング（大きな入力向け） {#streaming-for-large-inputs}

```verum
fn hash_file<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Ok(s.finalize())
}
```

### より長い出力のための SHA-512 {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // 2 つの 256 ビットサブキーを導出するために 512 ビットキーが必要な場合を想定します。
    Sha512.digest(&concat(password, salt))
}
```

## アルゴリズムの詳細 {#algorithm-details}

### SHA-256（FIPS 180-4 §6.2） {#sha-256-fips-180-4-6-2}

- 512 ビット（64 バイト）ブロックを処理します。
- ブロックあたり 64 ラウンドを実行します。
- 8 個の 32 ビット作業レジスタ（H[0..8]）を使用します。
- 最終ダイジェストはビッグエンディアンでシリアライズされます。
- 初期 H 値 — 最初の 8 個の素数（2..19）の平方根の小数部の上位 32 ビット。
- ラウンド定数 K[0..64] — 最初の 64 個の素数の立方根の小数部の上位 32 ビット。

### SHA-512（FIPS 180-4 §6.4） {#sha-512-fips-180-4-6-4}

- 1024 ビット（128 バイト）ブロックを処理します。
- ブロックあたり 80 ラウンドを実行します。
- 8 個の 64 ビット作業レジスタを使用します。
- パディング内に 128 ビットの長さフィールドを持ちます（ストリーム状態内の `length_hi` + `length_lo` 間で桁上げ伝播）。

### SHA-384（FIPS 180-4 §5.3.4） {#sha-384-fips-180-4-5-3-4}

SHA-512 と同一の圧縮処理を行い、以下の点のみが異なります:

- 初期 H 値（FIPS §5.3.4、素数 23..53 の平方根の小数部から取得）。
- 最終出力は H[0..6] に切り詰められます（384 ビット = 48 バイト）。

したがって、`sha384.vr` モジュールは `sha512.compress_block` を直接再利用する薄いストリーミングラッパーです。

## テストベクタ {#test-vectors}

以下の表は実装を検証するための標準的な期待出力を示しています。これらはすべてのバリアントおよびバックエンドが完全な FIPS または NIST CAVP 適合性実行にパスしたことを立証するものではありません。

| 入力 | SHA-256 出力（16 進） |
|---|---|
| `""`（空） | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| 入力 | SHA-384 出力（16 進） |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| 入力 | SHA-512 出力（16 進） |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

VCS 検証: `vcs/specs/L1-core/security/sha2_kat.vr`（構造）および `L1-core/security/run/` 配下の CAVP 駆動実行（バイト単位の一致）。

---

## SHA-3 および SHAKE（FIPS PUB 202） {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` は固定長ダイジェスト（`Sha3_256`、`Sha3_512`）および拡張可能出力関数（`Shake128`、`Shake256`）向けに Keccak-f[1600] スポンジを純粋な Verum で実装しています。各ハッシャーはストリーミング `update` / `update_byte` および `fork()` によるプレフィックス共有をサポートします。

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
};

// ワンショット固定長ダイジェスト
let d256: [Byte; 32] = sha3_256(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// ストリーミング SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update(b"world");
let digest: [Byte; 32] = s.finalize();

// SHAKE256 による拡張可能出力（XOF）
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_64: List<Byte> = xof.squeeze(64);
```

レートおよび出力定数: `SHA3_256_RATE` (136)、`SHA3_256_OUTPUT_SIZE` (32)、`SHA3_512_RATE` (72)、`SHA3_512_OUTPUT_SIZE` (64)、`SHAKE128_RATE` (168)、および `SHAKE256_RATE` (136)。スクイーズ開始後に `Shake128` または `Shake256` インスタンスへ `update` または `update_byte` を呼び出すとパニックします。

---

## BLAKE3 {#blake3}

BLAKE3（O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020）は最新の高速ハッシュです。単一のプリミティブによる 3 つのモード、並列化可能なツリー構造の圧縮、および任意の出力長に対応するオプションの XOF を備えています。

### SHA-2 ではなく BLAKE3 を選ぶべき場面 {#when-to-choose-blake3-over-sha-2}

| 特性 | BLAKE3 | SHA-2 |
|---|---|---|
| スループット（最新 x86 + AVX-512） | 2〜4 GiB/s/core | 0.5〜1.5 GiB/s/core（SHA-NI 使用時） |
| スループット（ARM NEON） | 1〜2 GiB/s/core | 〜1 GiB/s/core |
| ツリー構造（並列処理可能） | ✓ | ✗ |
| 鍵付きハッシュモード（HMAC の代替） | ✓ | HMAC ラッパーが必要 |
| コンテキスト束縛 KDF | ✓ (`derive_key`) | HKDF ラッパーが必要 |
| 拡張可能出力（XOF） | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS 1.3 暗号スイート ID | ✗ | ✓ |

コンテンツアドレッシング、最新の Merkle コミットメント、高速ストリーミングには BLAKE3 を使用してください。FIPS / NIST / TLS 1.3 で要求される場合は SHA-2 を使用してください。

### API サーフェス {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// ワンショット鍵なしハッシュ
let h: [Byte; 32] = blake3(b"hello world");

// 鍵付きハッシュ（MAC モード）— HMAC-BLAKE2 を置き換えます。
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// コンテキスト束縛 KDF — 用途タグごとに独立したサブキーを生成します。
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app v1 token-signing".into(),
    &master_key,
);

// ストリーミング
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — 任意長の出力
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### 3 つのモード — ドメイン分離 {#three-modes-domain-separation}

これら 3 つのモードは単一の圧縮関数を共有し、IV に混ぜ込まれる**フラグバイト**のみが異なります。

| モード | コンストラクタ | ドメインフラグ | ユースケース |
|---|---|---|---|
| 鍵なしハッシュ | `Blake3.new()` | （なし） | コンテンツアドレッシング、汎用ダイジェスト |
| 鍵付きハッシュ | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC; HMAC-BLAKE2 の代替 |
| derive_key | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF; BLAKE3 固定方式における HKDF の代替 |

フラグバイトによる分離により、いかなる入力に対しても `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` が保証されます — ある鍵に対して誤ったモードを使用することは構造的に検出可能です。

### ツリー構造 {#tree-structure}

入力は 1024 バイトの**チャンク**に分割されます。各チャンクは圧縮関数を通じて 16 × 64 バイトブロックを処理し、32 バイトのチャンク CV（連鎖値: chaining value）を生成します。隣接するチャンク CV は**親圧縮（parent compression）**呼び出しによってペアごとにマージされて親 CV となり、ツリーは Bao 形式の正規レイアウトで平衡化されます。`finalize` は右端をたどって 32 バイトのルートダイジェスト（または XOF モードでは無制限長のストリーム）を生成します。

ツリーは*並列化可能*です。独立したチャンクは並列に圧縮でき、マージパスは対数時間のフォールドとなります。

### バックエンドディスパッチ {#backend-dispatch}

ホットループは `@intrinsic("verum.crypto.blake3_*")` 経由でルーティングされます:

* `verum.crypto.blake3_compress` — 単一ブロック圧縮関数。バックエンドの選択（BLAKE3 チーム上流実装 / NEON / AVX2 / AVX-512）はリンク時の実行時機能フラグセットによって決まります。
* `verum.crypto.blake3_compress_chunks` — N 個の連続したチャンクを並列処理します（チャンクレベル並列性のために SIMD レーンを使用）。
* `verum.crypto.blake3_compress_parents` — マージパスに対する同様の形式です。
* `verum.crypto.blake3_finalize_xof` — XOF 状態から `n` バイトを抽出します。

バックエンド機能フラグが選択されていない場合、純粋な Verum リファレンスパス（`compress_reference`）が正当性を提供します。リファレンス実装のスループットは最新の x86-64 上で約 150〜400 MB/s であり、ハンドシェイクやメッセージ単位のハッシュ計算には十分ですが、バルクハッシュ計算には不向きです。本番デプロイメントでは常に高速化バックエンドを有効にしてください。

### 定数 {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### 定数時間実行 / サイドチャネル {#constant-time-side-channels}

BLAKE3 の圧縮処理は構造上、秘密データに依存する分岐およびメモリアクセスを含みません（すべて UInt32 上の算術ミキシングで構成されます）。この実装はこの性質を尊重しています。BLAKE3 を MAC（`keyed_hash`）として使用する場合は、*出力比較*箇所と `core.subtle.constant_time_eq` を組み合わせてください。

### 参考文献 {#reference}

* BLAKE3 仕様書 "BLAKE3: one function, fast everywhere", O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09. [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01（情報提供用）。

## パフォーマンス {#performance}

リファレンススループット（純粋な Verum、アクセラレーションなし）:

| プラットフォーム | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | 〜300 MB/s | 〜200 MB/s |
| ARM Neoverse N1 | 〜200 MB/s | 〜150 MB/s |

高速化時（`@cfg(feature = "crypto-accel")`）:

| プラットフォーム | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (SHA-NI) | 〜3 GB/s | —（SHA-NI に HW アクセラレーションなし） |
| x86_64 (AVX-512) | 〜2.5 GB/s | 〜2 GB/s |
| ARMv8 FEAT_SHA2 | 〜4 GB/s | 〜2 GB/s |

メモリに余裕を持って収まらない入力にはストリーミング `update` を使用してください。ワンショットの `digest` 利便関数は入力スライス以外の余分なバッファを一切割り当てません。

## サイドチャネルに関する注意 {#side-channel-notes}

- **タイミング安全性。** リファレンス実装は入力バイト列に対して分岐フリーです。ラウンドループの反復回数は固定であり、秘密データによってインデックス付けされるテーブル参照は存在しません（すべてビット演算および固定インデックスの H[] / K[] アクセス）。

- **伸長攻撃（Length-extension）。** SHA-256 および SHA-512 は Merkle-Damgård 構成のハッシュであるため、`hash(key || message)` のように直接鍵付き MAC として使用すると伸長攻撃に対して脆弱です。これはハッシュの欠陥ではなく、プロトコルの誤りです。認証には、伸長攻撃に耐性を持つよう設計された [`core.mac.hmac`](/ja/docs/stdlib/mac) を常に使用してください。

- **耐衝突性。** SHA-256 は現在も暗号学的に耐衝突性を維持しており、公開されている原像攻撃および第二原像攻撃は現実的な範囲にありません。SHA-1 は署名用途では非推奨ですが、それを必要とするプロトコル（Git SHA-1、TOTP におけるレガシーな HMAC-SHA1 など）のために `core.hash.legacy.sha1` で引き続き利用可能です。

## 他モジュールとの関係 {#relation-to-other-modules}

- [`core.mac.hmac`](/ja/docs/stdlib/mac) は圧縮関数として SHA-2 を使用します。
- [`core.security.kdf.hkdf`](/ja/docs/stdlib/security/kdf) は HMAC-SHA-{256, 384, 512} を基盤としています。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) は TLS 1.3 鍵スケジュールおよびトランスクリプトハッシュで SHA-256/SHA-384 を使用します。

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — 非暗号学的チェックサム |
| `core/hash/checksum/crc32c.vr` | CRC-32C / Castagnoli — 非暗号学的チェックサム |
| `core/hash/fast/fnv.vr` | FNV-1 および FNV-1a（32 ビットおよび 64 ビット）— 高速非暗号学的ハッシュ |
| `core/hash/fast/murmur3.vr` | MurmurHash3（32 ビットおよび 128 ビット）— 高速非暗号学的ハッシュ |
| `core/hash/fast/xxhash.vr` | XXH64 — 高速非暗号学的ハッシュ |
| `core/hash/crypto/sha256.vr` | SHA-256 (FIPS 180-4) |
| `core/hash/crypto/sha384.vr` | SHA-384 (FIPS 180-4、`sha512.compress_block` を共有) |
| `core/hash/crypto/sha512.vr` | SHA-512 (FIPS 180-4、`compress_block` を公開) |
| `core/hash/crypto/sha3.vr` | SHA3-256、SHA3-512、SHAKE128、SHAKE256 (FIPS 202 Keccak-f[1600]) |
| `core/hash/crypto/blake3.vr` | BLAKE3（鍵なしダイジェスト、鍵付き MAC、KDF、XOF） |
| `core/hash/legacy/sha1.vr` | SHA-1（レガシーなワイヤー互換性のみ） |

モジュール統合ファイルは `core/hash/mod.vr` および `core/hash/{checksum,fast,crypto,legacy}/mod.vr` に配置されています。

## `crc32` — 非暗号学的チェックサム {#crc32-non-cryptographic-checksum}

バイト指向のダイジェストであるため SHA-2 ファミリーと並べてパッケージ化されていますが、**これは暗号学的ハッシュではありません** — 攻撃者は任意の目標チェックサムを容易に再現できます。整合性検査に耐改ざん性が必要な場合は SHA-256 または HMAC を使用してください。

```verum
mount core.hash.checksum.crc32.{Crc32, crc32, crc32_continue};

// ワンショット
let digest: UInt32 = crc32(b"hello world");

// ストリーミング
let mut h = Crc32.new();
h.update(chunk1);
h.update(chunk2);
let digest: UInt32 = h.finalize();
```

標準の IEEE 802.3 / RFC 1952（gzip）多項式 `0xEDB88320` に加え、ビット反転入力、ビット反転出力、事前 XOR `0xFFFFFFFF`、および最終 XOR `0xFFFFFFFF` を採用しています。zlib の `crc32`、`crc32` CLI、Python の `binascii.crc32`、および Rust の `crc32fast.hash` と一致します。

## `crc32c` — Castagnoli 多項式 {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

ビット反転多項式 `0x82F63B78`（Castagnoli）を使用します。27..127 ビットのペイロードにおいて CRC-32/IEEE より優れた誤り検出特性を持ちます（Koopman & Chakravarty 2004）。SCTP（RFC 4960 §6.8）、iSCSI データダイジェスト（RFC 7143 §10.4.3）、ext4/btrfs/f2fs/XFS ファイルシステム、および Google Cloud Storage オブジェクトチェックサムで使用されています。後続の組み込み命令により、SSE4.2 / ARMv8 CRC32C ハードウェア命令で約 10 倍の高速化が可能です。

## `xxhash` — XXH64 高速非暗号ハッシュ {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collet 氏による XXH64 です。純粋な Verum で約 3 GB/s を達成する非暗号ハッシュの速度王者です（32 バイト以上の入力には 4 レーン並列アキュムレータ、より小さい入力には seed + PRIME64_5、そして最終 3 ラウンドのアバランシェ）。`update` / `finalize` パスは末尾を同一にバッファリングするため、ストリーミング出力は常にワンショットと一致します。

Facebook RocksDB のブロブファイル整合性、LZ4 フレームフォーマットのコンテンツチェックサム、ClickHouse 分析カラムハッシュ、Redis rax、Ceph などで使用されています。暗号学的では**ありません** — 敵対的な入力は容易に衝突します。

## `murmur3` — MurmurHash3（32 ビット + 128 ビット） {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011。Cassandra Murmur3Partitioner、Guava `Hashing.murmur3_*`、Apache Spark パーティショニング、Apache Commons Codec、Rust `fastmurmur3` とワイヤー互換です。ハッシュテーブル向けの 32 ビット版と、大規模環境での誕生日衝突が問題になる場面向けの 128 ビット版（x64 バリアント）の 2 種類があります。

XXH64 と同様に「非暗号学的」である点に注意してください — パーティションキー、BloomFilter フィンガープリント、重複排除フィンガープリントのみに使用してください。信頼できないピアに対しては SHA-256 または HMAC を使用してください。

## `fnv` — FNV-1 および FNV-1a（32 ビット + 64 ビット） {#fnv-fnv-1-and-fnv-1a-32-bit-64-bit}

```verum
mount core.hash.fast.fnv.{fnv1_32, fnv1a_32, fnv1_64, fnv1a_64};

let h32: UInt32 = fnv1a_32(b"short-key");
let h64: UInt64 = fnv1a_64(b"short-key");
```

ルックアップテーブルを持たず起動オーバーヘッドが最小限に抑えられた Fowler–Noll–Vo 非暗号学的ハッシュであり、短いキーやコンパクトなターゲットに適しています。ワイヤーフォーマットが明示的に FNV-1 を要求しない限り、`fnv1_*` より `fnv1a_*`（XOR してから乗算）を優先してください。

## 参考文献 {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — 情報提供用 SHA-2
- [NIST CAVP テストベクタ](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
