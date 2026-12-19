---
sidebar_position: 6
title: "hash — 保証ごとに分類されたダイジェスト"
description: "checksum / fast / crypto / legacy。この 4 つは互換性がなく、mount 行そのものがどの保証に依存しているかを明示します。"
locale: "ja"
canonicalId: "stdlib/hash"
canonicalSha256: "1736ac7ef930d629"
slug: "/ja/docs/stdlib/hash"
---

# `core.hash` — 保証ごとに分類されたハッシュ関数 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

ハッシュ関数は必要な性質によって選択するものであり、以下の 4 つの性質には**互換性がありません**。このモジュールはアルゴリズムファミリーや時代別ではなく、**保証**ごとに分割されています。そのため、呼び出し箇所の `mount` 行を見るだけで呼び出し元が何に依存しているかが分かり、誤った選択があればファイルを開かなくてもレビューで発見できます。

| モジュール | 保証 | 適切な用途 | 絶対に使ってはならない用途 |
|---|---|---|---|
| `core.hash.checksum` | **偶発的な**破損を検出する | ノイズに対する通信路/ストレージの整合性検証 | 攻撃者が触れうるあらゆるデータ |
| `core.hash.fast` | 高速、良好な分布、**非暗号学的** | ハッシュテーブル、スケッチ、シャーディング、キャッシュキー | コンテンツアドレッシング、重複排除、署名 |
| `core.hash.crypto` | 衝突耐性および原像計算困難性 | コミットメント、署名、鍵スケジュール、コンテンツアドレッシング | — |
| `core.hash.legacy` | 設計上は暗号学的だが、実用上は**破綻済み** | ワイヤプロトコルがそのバイト列を強制する場合のみ | あらゆるセキュリティ特性の担保 |

鍵付き認証はハッシュではありません — [`core.mac`](/ja/docs/stdlib/mac) を参照してください。

## `core.hash.checksum` — crc32, crc32c {#core-hash-checksum-crc32-crc32c}

チェックサムはビット反転、途切れた書き込み、および不良セクタを検出します。セキュリティ特性は一切提供しません。同じ CRC を持つ別の入力を生成することは線形代数の演習にすぎず、攻撃とすら言えません。敵が「ノイズ」である場合に使用してください。

## `core.hash.fast` — fnv, murmur3, xxhash {#core-hash-fast-fnv-murmur3-xxhash}

高速で鍵なし、非暗号学的です。ハッシュテーブル、カーディナリティスケッチ、シャーディング、キャッシュキーに適したデフォルト選択肢です。

**唯一のリスク:** これらは鍵なしであり内部構造も公開されているため、入力を選択できる攻撃者は衝突を計算し、ハッシュテーブルを線形リストへと劣化させることができます（アルゴリズム計算量 DoS 攻撃）。入力が信頼境界を越える場合は、[`core.mac.hmac`](/ja/docs/stdlib/mac) で鍵付きハッシュ化するか、[`core.random.secure`](/ja/docs/stdlib/random) からスケッチのシードを取得してください。

## `core.hash.legacy` — sha1 {#core-hash-legacy-sha1}

ここにあるものを自由選択で使ってはなりません。SHA-1 の衝突耐性はすでに失われています（SHAttered、2017 年。2020 年以降は選択プレフィックス衝突も実現）。原像計算困難性は依然として残っているため、RFC 6455 では引き続き使用が許されています（WebSocket の accept-key はハンドシェイクのエコーであり、ダイジェストからセキュリティ特性を導出していないためです）。署名、証明書、コミットメント、または重複排除には SHA-1 を絶対に使用しないでください。

## `core.hash.crypto` — 衝突耐性のあるダイジェスト {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="SHA-256 の検証はバックエンドに依存します"}

macOS arm64 上では、通常のインタプリタによる `Sha256.digest` 呼び出しが完了し、ブロックをまたぐ既知解入力に対して期待されるすべてのダイジェストバイトと一致します。これにより、推論された `UInt64.to_be_bytes()` 長さ変換を含め、[`Sha256` 実装](https://github.com/verum-lang/verum/blob/main/core/hash/crypto/sha256.vr) の更新（update）、圧縮（compression）、パディング、およびファイナライズが検証されます。

この結果は、完全なアルゴリズム適合性、他のハッシュ実装、またはネイティブでのダイジェスト実行を確立するものではありません。ネイティブの配列コンシューマには引き続き[ストレージおよび制御フローの制限](/ja/docs/architecture/codegen#storage-of-array-call-results)があります。限定的な LLVM/JIT 変換チェックは、完全な AOT ダイジェストプログラムを検証するものではありません。各アルゴリズムとバックエンドごとに個別の検証が必要です。

:::

2 つのハッシュファミリーがファーストクラスのプリミティブとして提供されています。

* **SHA-2** (`sha256`, `sha384`, `sha512`) — FIPS PUB 180-4。TLS 1.3 のデフォルト、ML-DSA-65 の内部ハッシュ、および従来の署名エコシステムで期待されるハッシュです。
* **BLAKE3** (`blake3`) — 単一のプリミティブで 3 つのモード（鍵なし / 鍵付き / コンテキスト結合 KDF）と拡張可能出力（XOF）モードを備えた現代的な高速ハッシュです。コンテンツアドレッシング、現代的な Merkle コミットメント、高速ストリーミングのデフォルトです。

| バリアント | ブロックサイズ | 出力サイズ | 主な用途 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF デフォルト、大半の署名、チェックサム、Rekor v1 エントリ ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384` スイート、ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 内部ハッシュ、HKDF-SHA512、広出力バリアント |
| BLAKE3 | 64 B | 32 B（デフォルト） / 任意（XOF） | コンテンツアドレッシング、IPFS CIDv1、Merkle コミットメント、高速ストリーミング |

すべてのバリアントはネイティブに定数時間であり、リンク時に SIMD / ハードウェアアクセラレーションバックエンドを有効化できるよう、ホットパスの圧縮処理を `@intrinsic` 経由でルーティングします（`@cfg(feature = "crypto-accel")` は SHA-2 に SHA-NI / ARMv8 SHA-2 Crypto Extensions をバインドし、BLAKE3 は実行時の機能フラグセットに応じて BLAKE3 チームの上流実装 / NEON / AVX2 / AVX-512 バックエンドを選択します）。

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

バイト列の供給には `update` を、ストリーミング状態の消費には `finalize` を使用します。SHA-256 では、`fork()` によりチェイニングワード、バイト数、および部分ブロックがコピーされます。複数のメッセージが共通のプレフィックスを持つ場合は、プレフィックスを一度吸収してから各サフィックスを追加する前にフォークしてください。一方の分岐をファイナライズしても、他の分岐は引き続き利用可能です。既知解プログラムはブロック内でのフォーク後に両方のダイジェストを検証します。[SHA-256 フォークテスト](https://github.com/verum-lang/verum/blob/main/vcs/specs/L1-core/security/run_pbkdf2_sha256_kat.vr)。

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

SHA-384、SHA-512/256、および圧縮関数を共有するその他すべての SHA-512 ベース方式向けに公開されています。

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

### より広い出力向けの SHA-512 {#sha-512-for-wider-outputs}

```verum
mount core.hash.crypto.sha512.{Sha512};

fn pbkdf2_wide_key(password: &[Byte], salt: &[Byte]) -> [Byte; 64] {
    // 2 つの 256 ビットサブ鍵を導出するために 512 ビットの鍵が必要な場合を想定。
    Sha512.digest(&concat(password, salt))
}
```

## アルゴリズムの詳細 {#algorithm-details}

### SHA-256 (FIPS 180-4 §6.2) {#sha-256-fips-180-4-6-2}

- 512 ビット（64 バイト）ブロックを処理します。
- ブロックあたり 64 ラウンドです。
- 8 つの 32 ビット作業レジスタ（H[0..8]）を使用します。
- 最終ダイジェストにはビッグエンディアン直列化を使用します。
- 初期 H 値 — 最初の 8 つの素数（2..19）の平方根の小数部の上位 32 ビット。
- ラウンド定数 K[0..64] — 最初の 64 個の素数の立方根の小数部の上位 32 ビット。

### SHA-512 (FIPS 180-4 §6.4) {#sha-512-fips-180-4-6-4}

- 1024 ビット（128 バイト）ブロックを処理します。
- ブロックあたり 80 ラウンドです。
- 8 つの 64 ビット作業レジスタを使用します。
- パディングに 128 ビットの長さフィールドを使用します（ストリーム状態内の `length_hi` + `length_lo` 間で桁上げ伝播）。

### SHA-384 (FIPS 180-4 §5.3.4) {#sha-384-fips-180-4-5-3-4}

SHA-512 と同一の圧縮処理を行い、次の点のみが異なります。

- 初期 H 値（FIPS §5.3.4、素数 23..53 の平方根の小数部から取得）。
- 最終出力は H[0..6]（384 ビット = 48 バイト）に切り詰められます。

そのため `sha384.vr` の実装は約 180 行で構成されており、そのほとんどは SHA-512 と同形状のストリーム定型コードであり、`sha512.compress_block` を直接再利用しています。

## テストベクタ {#test-vectors}

以下の表は実装を検証するための標準的な期待出力です。これらはすべてのバリアントとバックエンドが完全な FIPS または NIST CAVP 適合性試験に合格したことを証明するものではありません。

| 入力 | SHA-256 出力（16 進数） |
|---|---|
| `""`（空） | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| 入力 | SHA-384 出力（16 進数） |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| 入力 | SHA-512 出力（16 進数） |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

VCS 検証: `vcs/specs/L1-core/security/sha2_kat.vr`（形状検証）および `L1-core/security/run/` 配下の CAVP 駆動実行（バイト完全一致）。

---

## BLAKE3 {#blake3}

BLAKE3（O'Connor / Aumasson / Neves / Wilcox-O'Hearn 2020）は現代的な高速ハッシュです。単一のプリミティブによる 3 つのモード、並列化可能な木構造圧縮、任意長出力のためのオプションの XOF を備えています。

### SHA-2 ではなく BLAKE3 を選ぶべき場面 {#when-to-choose-blake3-over-sha-2}

| 特性 | BLAKE3 | SHA-2 |
|---|---|---|
| スループット（現代の x86 + AVX-512） | 2–4 GiB/s/core | 0.5–1.5 GiB/s/core（SHA-NI 使用時） |
| スループット（ARM NEON） | 1–2 GiB/s/core | ~1 GiB/s/core |
| 木構造（並列可能） | ✓ | ✗ |
| 鍵付きハッシュモード（HMAC の代替） | ✓ | HMAC ラッパーが必要 |
| コンテキスト結合 KDF | ✓ (`derive_key`) | HKDF ラッパーが必要 |
| 拡張可能出力（XOF） | ✓ | ✗ |
| FIPS 180-4 / NIST | ✗ | ✓ |
| TLS 1.3 暗号スイート ID | ✗ | ✓ |

コンテンツアドレッシング、現代的な Merkle コミットメント、高速ストリーミングには BLAKE3 を使用してください。FIPS / NIST / TLS 1.3 で規定されている場合は SHA-2 を使用してください。

### API サーフェス {#api-surface-1}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// ワンショットの鍵なしハッシュ。
let h: [Byte; 32] = blake3(b"hello world");

// 鍵付きハッシュ（MAC モード）— HMAC-BLAKE2 の代替。
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// コンテキスト結合 KDF — 用途タグごとに独立したサブ鍵を生成。
let subkey: [Byte; 32] = blake3_derive_key(
    &"my-app 2026-05-06 token-signing".into(),
    &master_key,
);

// ストリーミング。
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let h: [Byte; 32] = s.finalize();

// XOF — 任意長の出力。
let mut s = Blake3.new();
s.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
s.finalize_xof(&mut output);
```

### 3 つのモード — ドメイン分離 {#three-modes-domain-separation}

3 つのモードは単一の圧縮関数を共有し、IV に混合される**フラグバイト**のみが異なります。

| モード | コンストラクタ | ドメインフラグ | ユースケース |
|---|---|---|---|
| 鍵なしハッシュ | `Blake3.new()` | （なし） | コンテンツアドレッシング、汎用ダイジェスト |
| 鍵付きハッシュ | `Blake3.new_keyed(&key32)` | `KEYED_HASH` | MAC。HMAC-BLAKE2 の代替 |
| 鍵導出（derive_key） | `Blake3.new_derive_key(&context_text)` | `DERIVE_KEY_*` | KDF。BLAKE3 固定スキームにおける HKDF の代替 |

フラグバイトによる分離により、任意の入力に対して `blake3(x) ≠ blake3_keyed(k, x) ≠ blake3_derive_key(ctx, x)` が保証されます — ある鍵に対して誤ったモードを使用することは構造的に検出可能です。

### 木構造 {#tree-structure}

入力は 1024 バイトの**チャンク**に分割されます。各チャンクは圧縮関数を通じて 16 × 64 バイトブロックを処理し、32 バイトのチャンク CV（chaining value）を生成します。隣接するチャンク CV は**親圧縮（parent compression）**呼び出しによってペアごとに親 CV へとマージされます。ツリーは Bao スタイルの正規レイアウトで平衡化されます。`finalize` は右端をたどって 32 バイトのルートダイジェスト（または XOF モードでは無制限長のストリーム）を生成します。

ツリーは**並列化可能**です。独立したチャンクは並列に圧縮でき、マージパスは対数時間の畳み込みになります。

### バックエンドディスパッチ {#backend-dispatch}

ホットループは `@intrinsic("verum.crypto.blake3_*")` を経由してルーティングされます。

* `verum.crypto.blake3_compress` — 単一ブロック圧縮関数。バックエンドの選択（BLAKE3 チーム上流実装 / NEON / AVX2 / AVX-512）は、リンク時の実行時機能フラグセットによって決まります。
* `verum.crypto.blake3_compress_chunks` — 連続する N 個のチャンクを並列処理します（チャンクレベルの並列性に SIMD レーンを使用）。
* `verum.crypto.blake3_compress_parents` — マージパス用の同様の処理。
* `verum.crypto.blake3_finalize_xof` — XOF 状態から `n` バイトを抽出します。

バックエンド機能フラグが選択されていない場合、純粋 Verum のリファレンスパス（`compress_reference`）が正当性を保証します。リファレンス実装のスループットは現代の x86-64 上で約 150–400 MB/s であり、ハンドシェイクやメッセージ単位のハッシュ化には十分ですが、バルクハッシュ化には不向きです。本番環境では常にアクセラレーション対応バックエンドを有効にしてください。

### 定数 {#constants}

```verum
core.hash.crypto.blake3.BLOCK_SIZE   // 64
core.hash.crypto.blake3.CHUNK_SIZE   // 1024
core.hash.crypto.blake3.OUTPUT_SIZE  // 32
core.hash.crypto.blake3.KEY_LEN      // 32
```

### 定数時間 / サイドチャネル {#constant-time-side-channels}

BLAKE3 の圧縮処理は構造上、秘密データに依存する分岐やメモリアクセスを含みません（UInt32 上の算術演算のみのミキシング）。実装はこの性質を遵守しています。BLAKE3 を MAC（`keyed_hash`）として使用する場合は、**出力の比較**箇所に `core.subtle.constant_time_eq` を組み合わせてください。

### 参考文献 {#reference}

* BLAKE3 仕様書 "BLAKE3: one function, fast everywhere", O'Connor / Aumasson / Neves / Wilcox-O'Hearn, 2020-01-09. [github.com/BLAKE3-team/BLAKE3-specs](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
* IETF draft-aumasson-blake3-01（参考情報）。

## パフォーマンス {#performance}

リファレンス実装のスループット（純粋 Verum、アクセラレーションなし）:

| プラットフォーム | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 (Zen 4, 4.5 GHz) | ~300 MB/s | ~200 MB/s |
| ARM Neoverse N1 | ~200 MB/s | ~150 MB/s |

アクセラレーション有効時 (`@cfg(feature = "crypto-accel")`):

| プラットフォーム | SHA-256 | SHA-384/512 |
|---|---|---|
| x86_64 with SHA-NI | ~3 GB/s | —（SHA-NI にハードウェアアクセラレーションなし） |
| x86_64 with AVX-512 | ~2.5 GB/s | ~2 GB/s |
| ARMv8 FEAT_SHA2 | ~4 GB/s | ~2 GB/s |

メモリに余裕をもって収まらない入力にはストリーミング `update` を使用してください。ワンショットの便利な `digest` は、入力スライス以外の追加バッファを一切割り当てません。

## サイドチャネルに関する注意 {#side-channel-notes}

- **タイミング安全性。** リファレンス実装は入力バイトに対して分岐フリーです。ラウンドループの反復回数は固定されており、秘密データでインデックス参照されるテーブルルックアップはありません（すべてビット演算と固定インデックスの H[] / K[] アクセスです）。

- **長さ伸長攻撃（Length-extension）。** SHA-256 および SHA-512 は Merkle-Damgård 構造のハッシュであるため、`hash(key || message)` のように鍵付き MAC として直接使用すると長さ伸長攻撃に対して脆弱です。これはハッシュの欠陥ではなく、プロトコル上の誤りです。認証には、長さ伸長攻撃に耐性を持つよう設計された [`core.mac.hmac`](/ja/docs/stdlib/mac) を必ず使用してください。

- **衝突耐性。** SHA-256 は現在も暗号学的に衝突耐性を維持しており、現実的な原像攻撃および第 2 原像攻撃は依然として不可能です。SHA-1 は署名用途では非推奨ですが、それを必要とするプロトコル（Git SHA-1、TOTP のレガシー HMAC-SHA1 など）のために `core.hash.legacy.sha1` として利用可能なまま残されています。

## 他モジュールとの関係 {#relation-to-other-modules}

- [`core.mac.hmac`](/ja/docs/stdlib/mac) は圧縮関数として SHA-2 を使用します。
- [`core.security.kdf.hkdf`](/ja/docs/stdlib/security/kdf) は HMAC-SHA-{256, 384, 512} を基盤としています。
- [`core.net.tls`](/ja/docs/stdlib/net/tls/) は TLS 1.3 鍵スケジュールおよびトランスクリプトハッシュで SHA-256/SHA-384 を使用します。

## ファイル構成 {#file-layout}

| ファイル | 役割 |
|---|---|
| `core/hash/legacy/sha1.vr` | SHA-1（レガシー専用） |
| `core/hash/crypto/sha256.vr` | SHA-256 |
| `core/hash/crypto/sha384.vr` | SHA-384（sha512 コアを共有） |
| `core/hash/crypto/sha512.vr` | SHA-512（`compress_block` を公開） |
| `core/hash/checksum/crc32.vr` | CRC-32 / IEEE 802.3 — **非暗号学的**チェックサム |

## `crc32` — 非暗号学的チェックサム {#crc32-non-cryptographic-checksum}

バイト指向のダイジェストであるため SHA-2 ファミリーと並んで配置されていますが、**これは暗号学的ハッシュではありません** — 攻撃者は任意のターゲットチェックサムを容易に再現できます。整合性チェックに改ざん耐性が必要な場合は、SHA-256 または HMAC を使用してください。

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

標準的な IEEE 802.3 / RFC 1952（gzip）多項式 0xEDB88320 に、入力反転・出力反転・事前 XOR `0xFFFFFFFF`・最終 XOR `0xFFFFFFFF` を組み合わせた仕様です。zlib の `crc32`、`crc32` CLI、Python の `binascii.crc32`、Rust の `crc32fast.hash` と一致します。

## `crc32c` — Castagnoli 多項式 {#crc32c-castagnoli-polynomial}

```verum
mount core.hash.checksum.crc32c.{Crc32c, crc32c};
let digest: UInt32 = crc32c(b"123456789");   // 0xE3069283 (RFC 3720)
```

反転多項式 `0x82F63B78`（Castagnoli）です。27..127 ビットのペイロードにおいて CRC-32/IEEE より優れた誤り検出特性を持ちます（Koopman & Chakravarty 2004）。SCTP（RFC 4960 §6.8）、iSCSI データダイジェスト（RFC 7143 §10.4.3）、ext4/btrfs/f2fs/XFS ファイルシステム、Google Cloud Storage オブジェクトチェックサムで使用されています。SSE4.2 / ARMv8 CRC32C ハードウェア命令により、後続の組み込み命令（intrinsic）を通じて約 10 倍の高速化が可能です。

## `xxhash` — XXH64 高速非暗号ハッシュ {#xxhash-xxh64-fast-non-crypto-hash}

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let h: UInt64 = hasher.finalize();
```

Yann Collet 氏による XXH64 です。非暗号ハッシュの速度王者であり、純粋 Verum で約 3 GB/s を達成します（32 バイト以上の入力には 4 レーン並列アキュムレータ、それより小さい入力には seed + PRIME64_5、最後に 3 ラウンドの雪崩効果処理）。`update` / `finalize` パスは末尾データを同一にバッファリングするため、ストリーミング出力は常にワンショットと一致します。

Facebook RocksDB の blob ファイル整合性、LZ4 フレーム形式のコンテンツチェックサム、ClickHouse 分析カラムハッシュ、Redis rax、Ceph で使用されています。暗号学的では**ない**ため、敵対的入力は容易に衝突を起こします。

## `murmur3` — MurmurHash3（32 ビット + 128 ビット） {#murmur3-murmurhash3-32-bit-128-bit}

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

let h32: UInt32 = murmur3_32(key_bytes, seed);

let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed);
// { high: UInt64, low: UInt64 }
```

Austin Appleby 2011 のアルゴリズムです。Cassandra の Murmur3Partitioner、Guava の `Hashing.murmur3_*`、Apache Spark のパーティショニング、Apache Commons Codec、Rust の `fastmurmur3` とワイヤ互換です。ハッシュテーブル向けの 32 ビット版と、大規模環境で誕生日の衝突が問題になる場合向けの 128 ビット版（x64 バリアント）の 2 種類があります。

XXH64 と同じく「非暗号学的」という注意点があります — パーティションキー、BloomFilter フィンガープリント、重複排除フィンガープリントのみに使用してください。信頼できないピアに対しては SHA-256 または HMAC を使用してください。

## 参考文献 {#references}

- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4) — Secure Hash Standard
- [RFC 6234](https://datatracker.ietf.org/doc/html/rfc6234) — informational SHA-2
- [NIST CAVP テストベクタ](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program)
