---
sidebar_position: 6
title: "hash — 保証によって分類されたダイジェスト"
description: "checksum / fast / crypto / legacy。これら 4 つは相互に代替可能ではなく、mount 行がどれに依存しているかを明示します。"
status: partial
status_detail: "checksum、fast、crypto、および legacy サブモジュール全体にわたる純粋 Verum 実装は、core-tests/hash/{checksum,fast,legacy,crypto} において IEEE CRC-32、RFC 3720 CRC-32C、FNV、MurmurHash3、XXH64、FIPS 180-4 SHA-1/SHA-2、FIPS 202 SHA-3/SHAKE、および BLAKE3 の既知解ベクトルを用いてインタプリタ上でカバーされています。固定長配列コンシューマにおけるネイティブ AOT パリティは引き続き追跡対象です。"
locale: "ja"
canonicalId: "stdlib/hash"
canonicalSha256: "82a226db0549d769"
slug: "/ja/docs/stdlib/hash"
---

# `core.hash` — 提供する保証によって分類されたハッシュ関数 {#core-hash-hash-functions-grouped-by-the-guarantee-they-give}

**Ring 1.5（`byte-primitive`）— プラットフォームやシステムコールへの依存がない純粋 Verum バイトダイジェスト**

ハッシュ関数は必要とする性質によって選ぶものであり、以下の 4 つの性質は**相互に代替可能ではありません**。`core.hash` はアルゴリズムの系統や時代ではなく**保証**によって分割されているため、呼び出し箇所の `mount` 行を見れば呼び出し側が何に依存しているかが明示され、安全でない置き換えは実装を開かなくてもコードレビューで判別できます。

## ハッシュファミリーの選択 {#choosing-a-hash-family}

| サブモジュール | 保証 | 用途 | 決して使ってはいけない用途 |
|---|---|---|---|
| `core.hash.checksum` | 偶発的な破損を検出する | ノイズに対する通信・ストレージの整合性検査 | 攻撃者が触れうるものすべて |
| `core.hash.fast` | 高速で分布が良好だが非暗号学的 | ハッシュテーブル、スケッチ、シャーディング、キャッシュキー | コンテンツアドレッシング、重複排除、署名 |
| `core.hash.crypto` | 耐衝突性および原像計算困難性 | コミットメント、署名、鍵スケジュール、コンテンツアドレッシング | — |
| `core.hash.legacy` | 設計上は暗号学的だが実用上は破綻済み | ワイヤープロトコルがその厳密なダイジェストを強制する場合のみ | あらゆるセキュリティ特性 |
| [`core.mac`](/ja/docs/stdlib/mac) | 鍵付きメッセージ認証 | 秘密鍵を用いた真正性および整合性の検証（HMAC、Poly1305、SipHash） | 鍵なしのコンテンツアドレッシングまたはチェックサム |

## クイックスタート {#quick-start}

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.hash.crypto.blake3.{blake3};
mount core.hash.checksum.crc32c.{crc32c};
mount core.hash.fast.xxhash.{xxh64};

fn main() {
    let payload: &[Byte] = b"verum-stdlib-hash";
    let sha_digest: [Byte; 32] = Sha256.digest(payload);
    let b3_digest: [Byte; 32] = blake3(payload);
    let frame_crc: UInt32 = crc32c(payload);
    let shard_key: UInt64 = xxh64(payload, 0_u64);

    assert_eq(sha_digest.len(), 32);
    assert_eq(b3_digest.len(), 32);
    assert(frame_crc != 0_u32);
    assert(shard_key != 0_u64);
    print(f"crc32c={frame_crc}, xxh64={shard_key}\n");
}
```

## `core.hash.checksum` — `crc32`、`crc32c` {#core-hash-checksum-crc32-crc32c}

チェックサムはビット反転、途切れた書き込み、およびメディア破損を検出します。セキュリティ特性は一切提供しません。同じ CRC を持つ別の入力を計算することは単純な線形代数にすぎません。脅威モデルが偶発的なノイズである場合にのみ使用してください。

### `crc32` — IEEE 802.3 / RFC 1952 {#crc32-ieee-802-3-rfc-1952}

事前 XOR `0xFFFFFFFF` と最終 XOR `0xFFFFFFFF` を備えた標準のビット反転多項式 `0xEDB88320`（`POLY`）であり、zlib、gzip、および PNG と一致します。

```verum
mount core.hash.checksum.crc32.{Crc32, POLY, crc32, crc32_continue};

// ワンショット
let digest: UInt32 = crc32(b"hello world");

// 非破壊の peek と継続を伴うストリーミング
let mut h = Crc32.new();
h.update(b"hello ");
let partial: UInt32 = h.peek();
h.update(b"world");
let final_crc: UInt32 = h.finalize();

// 以前に確定したダイジェストから継続
let continued: UInt32 = crc32_continue(partial, b"world");
assert_eq(continued, final_crc);
```

| 項目 | シグネチャ | 備考 |
|---|---|---|
| `POLY` | `const UInt32 = 0xEDB88320` | IEEE 802.3 ビット反転多項式 |
| `Crc32.new` | `fn() -> Crc32` | 事前 XOR 状態 `0xFFFFFFFF` を初期化 |
| `Crc32.from_state` | `fn(s: UInt32) -> Crc32` | 生の内部状態（最終 XOR 前）をシード設定 |
| `Crc32.update` | `fn(&mut self, chunk: &[Byte])` | 実行中の CRC にバイト列を取り込む |
| `Crc32.peek` | `fn(&self) -> UInt32` | アキュムレータを消費せずに確定済み XOR 値を返す |
| `Crc32.finalize` | `fn(&self) -> UInt32` | 最終的な 32 ビットダイジェスト（`state ^ 0xFFFFFFFF`）を返す |
| `crc32` | `fn(data: &[Byte]) -> UInt32` | ワンショット CRC-32 |
| `crc32_continue` | `fn(prev: UInt32, data: &[Byte]) -> UInt32` | 以前に確定した CRC-32 値から再開 |

### `crc32c` — Castagnoli 多項式 {#crc32c-castagnoli-polynomial}

ビット反転多項式 `0x82F63B78_u32`（`CRC32C_POLYNOMIAL`）です。短いフレームに対して IEEE CRC-32 よりも強力なハミング距離誤り検出を提供し、SCTP（RFC 4960 §6.8）、iSCSI（RFC 7143）、ext4/btrfs/XFS、およびクラウドオブジェクトチェックサムで使用されています。

```verum
mount core.hash.checksum.crc32c.{Crc32c, CRC32C_POLYNOMIAL, crc32c};

let digest: UInt32 = crc32c(b"123456789"); // 0xE3069283 (RFC 3720)

let mut h = Crc32c.new();
h.update(b"12345");
h.update(b"6789");
let out: UInt32 = h.finalize_into();
assert_eq(out, digest);
```

| 項目 | シグネチャ | 備考 |
|---|---|---|
| `CRC32C_POLYNOMIAL` | `const UInt32 = 0x82F63B78_u32` | Castagnoli ビット反転多項式 |
| `Crc32c.new` | `fn() -> Crc32c` | 事前 XOR 状態を初期化（`Default`、`Clone`、`PartialEq`、`Eq`、`Debug`） |
| `Crc32c.from_state` | `fn(s: UInt32) -> Crc32c` | 生の内部状態（最終 XOR 前）をシード設定 |
| `Crc32c.update` | `fn(&mut self, data: &[Byte])` | バイト列を取り込む |
| `Crc32c.peek` | `fn(&self) -> UInt32` | 実行中の確定済みチェックサムを非破壊的に取得 |
| `Crc32c.finalize` | `fn(&self) -> UInt32` | 非消費型の確定処理 |
| `Crc32c.finalize_into` | `fn(self) -> UInt32` | 消費型の確定処理 |
| `crc32c` | `fn(data: &[Byte]) -> UInt32` | ワンショット CRC-32C |
| `crc32c_continue` | `fn(previous: UInt32, data: &[Byte]) -> UInt32` | 以前に確定した CRC-32C 値から再開 |

## `core.hash.fast` — `fnv`、`murmur3`、`xxhash` {#core-hash-fast-fnv-murmur3-xxhash}

ハッシュテーブル、カーディナリティスケッチ、シャーディング、およびキャッシュキー向けの、高速で鍵なしの非暗号学的ハッシュです。

:::warning{title="ハッシュフラッディングの危険性"}
これらのハッシュは鍵なしであり公開されているため、キーを制御できる攻撃者は意図的に衝突を引き起こし、ハッシュテーブルの検索を線形時間に劣化させることができます。信頼できない境界を跨ぐ場合は、[`core.mac.hmac`](/ja/docs/stdlib/mac) でハッシュを鍵付きにするか、[`core.random.secure`](/ja/docs/stdlib/random) からシードを取得してください。
:::

### `xxhash` — XXH64 {#xxhash-xxh64}

32 バイト以上の入力に対して 4 レーンのアキュムレータと 3 ラウンドの雪崩効果ファイナライザを使用する Yann Collet の 64 ビットハッシュです。ストリーミングパスとワンショットパスは同一のダイジェストを生成します。

```verum
mount core.hash.fast.xxhash.{XxHash64, xxh64};

let h: UInt64 = xxh64(data, seed);

let mut hasher = XxHash64.new(seed);
hasher.update(chunk1);
hasher.update(chunk2);
let streamed: UInt64 = hasher.finalize();
```

### `murmur3` — MurmurHash3（32 ビットおよび 128 ビット x64） {#murmur3-murmurhash3-32-bit-and-128-bit-x64}

Cassandra の `Murmur3Partitioner`、Guava、および Apache Spark のパーティショニングとワイヤ互換性があります。

```verum
mount core.hash.fast.murmur3.{murmur3_32, murmur3_128, Murmur3Hash128};

public type Murmur3Hash128 is {
    public high: UInt64,
    public low: UInt64,
};

let h32: UInt32 = murmur3_32(key_bytes, seed_u32);
let h128: Murmur3Hash128 = murmur3_128(key_bytes, seed_u64);
let hi: UInt64 = h128.high();
let lo: UInt64 = h128.low();
```

`Murmur3Hash128` は `high: UInt64` と `low: UInt64` を格納し、`high(&self) -> UInt64` と `low(&self) -> UInt64` を通じてアクセスでき、`Clone`、`PartialEq`、`Eq`、および `Debug` を実装しています。`Crc32`、`Crc32c`、`Fnv1a32`、および `Fnv1a64` は `Default`、`Clone`、`PartialEq`、`Eq`、および `Debug` を実装し、`XxHash64` は `Default`（シード `0`）、`Clone`、および `Debug` を実装しています。

### `fnv` — FNV-1 および FNV-1a（32 ビットおよび 64 ビット） {#fnv-fnv-1-and-fnv-1a-32-bit-and-64-bit}

短いキーに適した、最小状態かつテーブル不要の Fowler–Noll–Vo ハッシュです。ワイヤフォーマットが明示的に FNV-1 を規定していない限り、FNV-1 よりも FNV-1a（XOR してから乗算）を優先してください。

```verum
mount core.hash.fast.fnv.{
    FNV_OFFSET_32, FNV_PRIME_32, FNV_OFFSET_64, FNV_PRIME_64,
    fnv1_32, fnv1a_32, fnv1_64, fnv1a_64,
    Fnv1a32, Fnv1a64,
};

let one_shot: UInt64 = fnv1a_64(b"short-key");

let mut h = Fnv1a64.new();
h.update(b"short-");
h.update(b"key");
assert_eq(h.finalize(), one_shot);
```

| 項目 | シグネチャ | 備考 |
|---|---|---|
| `FNV_OFFSET_32`, `FNV_PRIME_32` | `UInt32` 定数（`0x811C9DC5`, `0x01000193`） | 標準 32 ビット FNV 基底値および素数 |
| `FNV_OFFSET_64`, `FNV_PRIME_64` | `UInt64` 定数（`0xCBF29CE484222325`, `0x100000001B3`） | 標準 64 ビット FNV 基底値および素数 |
| `fnv1_32`, `fnv1a_32` | `fn(data: &[Byte]) -> UInt32` | ワンショット 32 ビット FNV-1 / FNV-1a |
| `fnv1_64`, `fnv1a_64` | `fn(data: &[Byte]) -> UInt64` | ワンショット 64 ビット FNV-1 / FNV-1a |
| `Fnv1a32`, `Fnv1a64` | `new()`, `update(&mut self, &[Byte])`, `finalize(&self)` | ストリーミング FNV-1a ハッシャー |

## `core.hash.legacy` — `sha1` {#core-hash-legacy-sha1}

:::caution{title="耐衝突性において暗号学的に破綻済み"}
SHA-1 の耐衝突性は実用上破綻しています（選択プレフィックス衝突を含む）。デジタル署名、証明書、コミットメント、またはコンテンツアドレッシング重複排除に `core.hash.legacy.sha1` を決して使用しないでください。外部のワイヤプロトコルが SHA-1 バイト列を必須とする場合（RFC 6455 WebSocket `Sec-WebSocket-Accept` ハンドシェイクやレガシー Git オブジェクト相互運用など）にのみ使用してください。
:::

```verum
mount core.hash.legacy.sha1.{Sha1, SHA1_DIGEST_SIZE, SHA1_BLOCK_SIZE};

let one_shot: [Byte; 20] = Sha1.digest(b"abc");

let mut h = Sha1.new();
h.update(b"ab");
h.update(b"c");
let streamed: [Byte; 20] = h.finalize();
```

| 項目 | シグネチャ | 備考 |
|---|---|---|
| `SHA1_DIGEST_SIZE` | `const Int = 20` | 160 ビットダイジェストサイズ |
| `SHA1_BLOCK_SIZE` | `const Int = 64` | 512 ビットブロックサイズ |
| `Sha1.new` | `fn() -> Sha1` | 新しいストリーミング状態を作成（`Default`） |
| `Sha1.fork` | `fn(&self) -> Sha1` | プレフィックス共有のためストリーミング途中の状態を複製 |
| `Sha1.update` | `fn(&mut self, data: &[Byte])` | 入力バイト列を取り込む |
| `Sha1.finalize` | `fn(mut self) -> [Byte; 20]` | 状態を消費して 20 バイトのダイジェストを返す |
| `Sha1.digest` | `fn(data: &[Byte]) -> [Byte; 20]` | ワンショット SHA-1 |

## `core.hash.crypto` — 耐衝突性ダイジェスト {#core-hash-crypto-the-collision-resistant-digests}

:::caution{title="バックエンド検証の範囲"}
VBC インタプリタ下では、`core-tests/hash/{checksum,fast,legacy,crypto}` が CRC-32、CRC-32C、FNV、MurmurHash3、XXH64、SHA-1、SHA-256、SHA-384、SHA-512、SHA3-256、SHA3-512、SHAKE128、SHAKE256、および BLAKE3（鍵なし、マルチチャンク木、鍵付き MAC、KDF、および XOF）をリファレンスベクトルに対して検証しています。

これは、完全な CAVP 認証やあらゆるコンシューマにわたるネイティブ AOT パリティを確立するものではありません。ネイティブの固定長配列コンシューマには[配列呼び出し結果のストレージおよび制御フロー制限](/ja/docs/architecture/codegen#storage-of-array-call-results)が残っています。対象となる各アルゴリズムとバックエンドを個別に検証してください。
:::

外部の C 依存関係を持たない分岐なしの整数演算を用いて、純粋 Verum で 3 つの耐衝突性ハッシュファミリーが提供されています。

- **SHA-2**（`sha256`、`sha384`、`sha512`）— FIPS PUB 180-4。TLS 1.3、署名、および標準的なワイヤダイジェストのデフォルトです。
- **SHA-3 および SHAKE**（`sha3`）— FIPS PUB 202 Keccak-f[1600] スポンジ（`Sha3_256`、`Sha3_512`、`Shake128`、`Shake256`）。耐量子方式（ML-KEM、ML-DSA、SLH-DSA）および XOF ワークロードで使用されます。
- **BLAKE3**（`blake3`）— 鍵なし、鍵付き MAC、コンテキスト束縛 KDF、および XOF モードを備えた高速な木構造ハッシュ。

| アルゴリズム | ブロック / レート | 出力 | 典型的な用途 |
|---|---|---|---|
| SHA-256 | 64 B | 32 B | TLS 1.3 HKDF デフォルト、署名、Rekor エントリ ID |
| SHA-384 | 128 B | 48 B | `TLS_AES_256_GCM_SHA384`, ML-DSA-65 |
| SHA-512 | 128 B | 64 B | Ed25519 内部ハッシュ、HKDF-SHA512 |
| SHA3-256 | 136 B（レート） | 32 B | FIPS 202 スポンジダイジェスト、耐量子鍵スケジュール |
| SHA3-512 | 72 B（レート） | 64 B | FIPS 202 広幅スポンジダイジェスト |
| SHAKE128 / SHAKE256 | 168 B / 136 B（レート） | 任意（XOF） | ML-KEM / ML-DSA 行列およびシード展開 |
| BLAKE3 | 64 B | 32 B / 任意（XOF） | コンテンツアドレッシング、Merkle コミットメント、高速ストリーミング |

### SHA-2 API サーフェス {#sha-2-api-surface}

```verum
mount core.hash.crypto.sha256.{Sha256, BLOCK_SIZE, OUTPUT_SIZE, H_INIT, K, digest};
mount core.hash.crypto.sha384.{Sha384};
mount core.hash.crypto.sha512.{Sha512, compress_block};

// ストリーミング状態
let mut s: Sha256 = Sha256.new();
s.update(b"prefix");

// Fork はプレフィックス共有のために連鎖ワード、バイト数、および部分ブロックをコピー
let mut branch = s.fork();
branch.update(b"-a");
let digest_a: [Byte; 32] = branch.finalize();

s.update(b"-b");
let digest_b: [Byte; 32] = s.finalize();

// ワンショット
let one_shot: [Byte; 32] = Sha256.digest(b"abc");
```

| モジュール | 定数 | ストリーミングメソッド | ワンショット / ヘルパー |
|---|---|---|---|
| `core.hash.crypto.sha256` | `BLOCK_SIZE = 64`, `OUTPUT_SIZE = 32`, `H_INIT`, `K` | `Sha256.new()`（`Default`）, `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 32]` | `Sha256.digest(&[Byte])`, 自由関数 `digest(&[Byte])` |
| `core.hash.crypto.sha384` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 48` | `Sha384.new()`（`Default`）, `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 48]` | `Sha384.digest(&[Byte])`, 自由関数 `digest(&[Byte])` |
| `core.hash.crypto.sha512` | `BLOCK_SIZE = 128`, `OUTPUT_SIZE = 64` | `Sha512.new()`（`Default`）, `fork(&self)`, `update(&mut self, &[Byte])`, `finalize(self) -> [Byte; 64]` | `Sha512.digest(&[Byte])`, 自由関数 `digest(&[Byte])`, `compress_block(&mut [UInt64; 8], &[Byte; 128])` |

`Sha384` は FIPS 180-4 §5.3.4 の初期値を使用して `core.hash.crypto.sha512` の内部ヘルパー `compress_words_buf` および `compress_words_slice` を再利用し、出力を 48 バイトに切り詰めます。

```verum
mount core.hash.crypto.sha256.{Sha256};
mount core.io.{Read, IoError};

fn hash_stream<R: Read>(reader: &mut R) -> Result<[Byte; 32], IoError> {
    let mut s = Sha256.new();
    let mut buf: [Byte; 8192] = [0; 8192];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        s.update(&buf[..n]);
    }
    Result.Ok(s.finalize())
}
```

### 標準 SHA-2 テストベクトル {#standard-sha-2-test-vectors}

自己検査用のリファレンス FIPS 180-4 期待出力です（すべてのバックエンドにわたる完全な CAVP 認証を主張するものではありません）。

| 入力 | SHA-256 出力（hex） |
|---|---|
| `""` | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `"abc"` | `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad` |
| `"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"` | `248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1` |

| 入力 | SHA-384 出力（hex） |
|---|---|
| `""` | `38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b` |
| `"abc"` | `cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7` |

| 入力 | SHA-512 出力（hex） |
|---|---|
| `""` | `cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e` |
| `"abc"` | `ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f` |

---

## SHA-3 および SHAKE（FIPS PUB 202） {#sha-3-and-shake-fips-pub-202}

`core.hash.crypto.sha3` は固定長ダイジェスト（`Sha3_256`、`Sha3_512`）および拡張出力関数（`Shake128`、`Shake256`）向けに純粋 Verum で Keccak-f[1600] スポンジを実装しています。

```verum
mount core.hash.crypto.sha3.{
    Sha3_256, Sha3_512, Shake128, Shake256,
    sha3_256, sha3_512, shake128, shake256,
    SHA3_256_RATE, SHA3_256_OUTPUT_SIZE,
    SHA3_512_RATE, SHA3_512_OUTPUT_SIZE,
    SHAKE128_RATE, SHAKE256_RATE,
};

// ワンショット固定長ダイジェスト（配列または List<Byte>）
let d256: [Byte; 32] = sha3_256(b"abc");
let d256_list: List<Byte> = Sha3_256.digest_list(b"abc");
let d512: [Byte; 64] = sha3_512(b"abc");

// ストリーミング SHA3-256
let mut s = Sha3_256.new();
s.update(b"hello ");
s.update_byte(0x77_u8);
let out_list: List<Byte> = s.finalize_list();

// SHAKE256 による拡張出力（XOF）
let mut xof = Shake256.new();
xof.update(b"domain-seed");
let first_32: List<Byte> = xof.squeeze(32);
let next_byte: Byte = xof.squeeze_byte();
let mut buf: List<Byte> = List.new();
xof.squeeze_into(&mut buf, 64);

// ワンショット XOF
let derived: List<Byte> = Shake256.xof(b"domain-seed", 64);
```

| 型 / 関数 | API | 備考 |
|---|---|---|
| `Sha3_256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `finalize(mut self) -> [Byte; 32]`, `finalize_list(&mut self) -> List<Byte>`, `digest(&[Byte]) -> [Byte; 32]`, `digest_list(&[Byte]) -> List<Byte>` | レート `SHA3_256_RATE` (136 B)、出力 `SHA3_256_OUTPUT_SIZE` (32 B) |
| `Sha3_512` | `[Byte; 64]` 出力を持つ同一サーフェス | レート `SHA3_512_RATE` (72 B)、出力 `SHA3_512_OUTPUT_SIZE` (64 B) |
| `Shake128`, `Shake256` | `new()`, `fork(&self)`, `update(&mut self, &[Byte])`, `update_byte(&mut self, Byte)`, `squeeze(&mut self, out_len: Int) -> List<Byte>`, `squeeze_into(&mut self, dst: &mut List<Byte>, out_len: Int)`, `squeeze_byte(&mut self) -> Byte`, `xof(data: &[Byte], out_len: Int) -> List<Byte>` | レート `SHAKE128_RATE` (168 B) および `SHAKE256_RATE` (136 B) |
| 自由短縮関数 | `sha3_256`, `sha3_512`, `shake128`, `shake256` | `.digest` および `.xof` に対するモジュールレベルのラッパー |

スクイーズ（squeeze）が開始された後に `Shake128` または `Shake256` インスタンス上で `update` または `update_byte` を呼び出すとパニックします。

---

## BLAKE3 {#blake3}

BLAKE3 は、3 つのドメイン分離モード（鍵なしダイジェスト、鍵付き MAC、コンテキスト束縛 KDF）と任意長 XOF 出力をサポートする単一の 7 ラウンド木構造圧縮プリミティブを提供します。

### BLAKE3 と SHA-2 の選択 {#choosing-blake3-vs-sha-2}

| 特性 | BLAKE3 | SHA-2 |
|---|---|---|
| 木構造圧縮 | あり | なし |
| ネイティブ鍵付きハッシュ MAC モード | あり（`blake3_keyed`） | HMAC ラッパーが必要 |
| ネイティブコンテキスト束縛 KDF | あり（`blake3_derive_key`） | HKDF ラッパーが必要 |
| 拡張出力（XOF） | あり（`finalize_xof`） | なし |
| FIPS 180-4 / TLS 1.3 暗号スイート | 非対応 | 対応 |

### API サーフェス {#api-surface}

```verum
mount core.hash.crypto.blake3.{
    Blake3, blake3, blake3_keyed, blake3_derive_key,
    BLOCK_SIZE, CHUNK_SIZE, OUTPUT_SIZE, KEY_LEN,
};

// ワンショット鍵なしハッシュ
let h: [Byte; 32] = blake3(b"hello world");

// 鍵付きハッシュ（MAC モード）
let mac: [Byte; 32] = blake3_keyed(&key32, b"message");

// コンテキスト束縛 KDF
let ctx = Text.from("my-app v1 token-signing");
let subkey: [Byte; 32] = blake3_derive_key(&ctx, &master_key);

// ストリーミング
let mut s = Blake3.new();
s.update(chunk_a);
s.update(chunk_b);
let digest: [Byte; 32] = s.finalize();

// XOF — スライスまたは新規確保した List<Byte> への任意長出力
let mut xof = Blake3.new();
xof.update(seed);
let mut output: [Byte; 1024] = [0; 1024];
xof.finalize_xof(&mut output);

let mut xof2 = Blake3.default();
xof2.update(seed);
let derived_bytes: List<Byte> = xof2.finalize_xof_list(64);
```

| モード | コンストラクタ | ドメイン分離 | ユースケース |
|---|---|---|---|
| 鍵なしダイジェスト | `Blake3.new()` | デフォルト IV | コンテンツアドレッシング、Merkle 木、汎用ダイジェスト |
| 鍵付き MAC | `Blake3.new_keyed(key: &[Byte; 32])` | `KEYED_HASH` フラグ | 認証タグ |
| 鍵導出 | `Blake3.new_derive_key(context: &Text)` | `DERIVE_KEY_*` フラグ | コンテキスト文字列ごとの独立したサブ鍵 |

定数：`BLOCK_SIZE = 64`、`CHUNK_SIZE = 1024`、`OUTPUT_SIZE = 32`、`KEY_LEN = 32`。低レベル圧縮関数も `compress_reference` として公開されています。

### 実装 {#backend-dispatch}

`core.hash.crypto.blake3` は、定数時間の `UInt32` 演算を用いて、1024 バイトチャンクと平衡親マージ上で単一の逐次純粋 Verum 実装を実行します。外部 C や SIMD ライブラリに依存することなく、VBC インタプリタとネイティブ AOT バックエンドの双方で同一の純粋 Verum コードが実行されます。

### サイドチャネルに関する注意 {#side-channel-notes}

- **MAC タグ検証：** `blake3_keyed` を MAC として使用する場合は、必ず [`core.subtle.constant_time.constant_time_eq`](/ja/docs/stdlib/subtle) でタグを比較し、決して `==` を使用しないでください。
- **長さ拡張攻撃：** SHA-256 と SHA-512 は Merkle–Damgård ハッシュであり、`hash(key || msg)` として誤用すると長さ拡張攻撃に対して脆弱です。鍵付き SHA-2 認証には必ず [`core.mac.hmac`](/ja/docs/stdlib/mac) を使用してください。（SHA-3、SHAKE、および BLAKE3 は構造上長さ拡張攻撃に耐性があります。）

## ステータスとファイル構成 {#status-file-layout}

| ファイル | ステータス | 役割 |
|---|---|---|
| `core/hash/checksum/crc32.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32 / IEEE 802.3 チェックサム |
| `core/hash/checksum/crc32c.vr` | **partial** | [core-tests/hash/checksum](https://github.com/verum-lang/verum/tree/main/core-tests/hash/checksum) — CRC-32C / Castagnoli チェックサム（RFC 3720） |
| `core/hash/fast/fnv.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — FNV-1 および FNV-1a（32 ビットおよび 64 ビット、ワンショットおよびストリーミング） |
| `core/hash/fast/murmur3.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — MurmurHash3（32 ビットおよび 128 ビット x64） |
| `core/hash/fast/xxhash.vr` | **partial** | [core-tests/hash/fast](https://github.com/verum-lang/verum/tree/main/core-tests/hash/fast) — XXH64 高速非暗号学的ハッシュ |
| `core/hash/crypto/sha256.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-256（FIPS 180-4） |
| `core/hash/crypto/sha384.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-384（FIPS 180-4、`sha512.compress_block` を共有） |
| `core/hash/crypto/sha512.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA-512（FIPS 180-4、`compress_block` を公開） |
| `core/hash/crypto/sha3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — SHA3-256、SHA3-512、SHAKE128、SHAKE256（FIPS 202 Keccak-f[1600]） |
| `core/hash/crypto/blake3.vr` | **partial** | [core-tests/hash/crypto](https://github.com/verum-lang/verum/tree/main/core-tests/hash/crypto) — BLAKE3（鍵なし、鍵付き、KDF、XOF） |
| `core/hash/legacy/sha1.vr` | **partial** | [core-tests/hash/legacy](https://github.com/verum-lang/verum/tree/main/core-tests/hash/legacy) — SHA-1（レガシーワイヤ互換用途のみ） |

## 関連項目 {#see-also}

- [`core.mac`](/ja/docs/stdlib/mac) — 鍵付き HMAC-SHA-{1, 256, 384, 512} および Poly1305
- [`core.subtle`](/ja/docs/stdlib/subtle) — `core.subtle.constant_time.constant_time_eq` および揮発性ゼロ化
- [`core.security.kdf`](/ja/docs/stdlib/security/kdf) — HKDF、PBKDF2、および Argon2id 鍵導出
- [`core.random`](/ja/docs/stdlib/random) — CSPRNG およびシード付き PRNG 生成器
- [FIPS PUB 180-4](https://doi.org/10.6028/NIST.FIPS.180-4)、[FIPS PUB 202](https://doi.org/10.6028/NIST.FIPS.202)、および [BLAKE3 仕様](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
