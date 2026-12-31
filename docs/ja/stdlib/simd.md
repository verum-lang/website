---
sidebar_position: 2
title: "simd"
description: "ポータブル SIMD — Vec<T,N>、Mask<N>、算術演算、リダクション、シャッフル、ギャザー / スキャッター、GPU。"
status: partial
status_detail: "core-tests/simd/bytes はインタープリタ下で stable であり、core-tests/simd/gpu はメタデータ型に対する部分的なインタープリタカバレッジを持ちます。ハードウェアベクトルローワリングおよびネイティブの配列戻り値ストレージ証明は引き続き追跡されています。"
locale: "ja"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/ja/docs/stdlib/simd"
---

# `core.simd` — ポータブル SIMD {#core-simd-portable-simd}

プラットフォームディスパッチを備えたベクトル化データ型、GPU カーネルメタデータと組み込み関数、およびポータブルなバイトスキャンヘルパーです。

### SIMD サーフェスの選択 {#choosing-a-simd-surface}

| 用途 | モジュール | 理由 |
|---|---|---|
| バイト検索、UTF-8 検証、CRC-32C、Base64/Hex | `core.simd.bytes` | 安定したインタープリタカバレッジを持つポータブルなバイト単位ルーチン |
| ポータブルな固定幅ベクトルレーンおよびマスク | `core.simd` (`Vec<T, N>`, `Mask<N>`) | レーンごとの算術演算、シャッフル、比較、およびリダクション |
| GPU デバイス／グリッド／バッファのメタデータと組み込み関数 | `core.simd.gpu` | カーネル起動ジオメトリ（`Grid`、`GpuBlock`）およびバッファ記述子 |
| 高レベルな線形代数またはテンソル | [`core.math`](./math.md) (`linalg`, `tensor`) | 行列分解、ストライドビュー、および自動微分 |

## クイックスタート {#quick-start}

ポータブルなチェックサムやバッファコーデックには、まず `core.simd.bytes` から始めましょう。

```verum
mount core.simd.bytes.{crc32c, base64_encode, hex_encode};

fn main() {
    let payload = "123456789";
    assert_eq(crc32c(payload.as_bytes()), 0xE3069283_u32);

    let mut encoded: List<Byte> = List.new();
    let b64_len = base64_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    let hex_len = hex_encode(&[0xFB_u8, 0xFF_u8], &mut encoded);
    assert_eq(b64_len, 4);
    assert_eq(hex_len, 4);
}
```

### リング階層 {#ring-layering}

| モジュール | リング | 依存先 | 内容 |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Ring 1（`platform`、結合）** | 基礎型および組み込み関数のみ | `SimdElement`, `Vec<T, N>`, `Mask<N>`, CPU 機能定数、および `core.simd.gpu` カーネル型とデバイス組み込み関数。 |
| `core.simd.bytes` | **Ring 2（`data`）** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | 高レベルバイトスキャン（`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`）、CRC-32C、および Base64/Hex バッファヘルパー。 |

:::caution{title="実行サポート"}
インタープリタは固定配列を通じて `Vec<T, N>` の全レーンを構築・読み取りします。算術演算およびリダクションの組込み関数はスカラーレジスタを使用します。また、ネイティブコンパイルでは返却された配列のストレージを証明する段階で停止する場合があります。下記の「構築」および「リダクション」セクションを参照してください。
:::

| ファイル | リング | 内容 |
|---|---|---|
| `mod.vr` | Ring 1 | `SimdElement`、`Vec<T, N>`、`Mask<N>`、算術演算、リダクション、比較、シャッフル、ギャザー / スキャッター、CPU 機能定数 |
| `gpu.vr` | Ring 1 | `GpuDevice`、`GpuBackend`、`GpuConfig`、`GpuBuffer<T>`、`TransferKind`、`Grid`、`GpuBlock`、デバイスおよび共有メモリ組み込み関数 |
| `bytes.vr` | Ring 2 | `find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`、`crc32c`、Base64 / 16 進数ヘルパー |

---

## `Vec<T, N>` {#vec}

```verum
type SimdElement is protocol {
    const BITS: USize;
    const LANES_128: USize;
    const LANES_256: USize;
    const LANES_512: USize;
};

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### エイリアス（最もよく使われる幅） {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — 要素型は同じで、レーン数が 2 倍
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512-bit
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### 構築 {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // スカラーのブロードキャスト
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

レーン配列は非公開です。`from_array` は型 `T` の要素をちょうど `N` 個受け取り、`to_array` はベクトルを消費します。`splat` は引数を 1 回評価し、すべての `N` 個の位置にブロードキャストします。たとえば、インタープリタは 4 レーンそれぞれにおいて binary32 の負のゼロの符号ビットを保持します。

```verum
mount core.simd.{Vec, Vec4f};
mount core.intrinsics.float.{f32_from_bits, f32_to_bits};

fn main() {
    let bits = 2147483648_u32;
    let v: Vec4f = Vec4f.splat(f32_from_bits(bits));
    let lanes = v.to_array();
    for i in 0..4 { assert(f32_to_bits(lanes[i]) == bits); }
}
```

### 算術演算 {#arithmetic}

`T: SimdElement + Numeric` が必要です:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c、単一の丸め
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### リダクション {#reduction}

`T: SimdElement + Numeric` が必要です:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::warning{title="マルチレーン算術演算とリダクション"}
`10.0f32`、`20.0f32`、`30.0f32`、および `40.0f32` を含む 4 レーンベクトルのスカラーリダクションは、期待される `100.0f32` を生成することに失敗します。`3.0f32` と `4.0f32` の 4 レーンブロードキャスト同士を加算すると、結果の読み取り時に型付きストレージチェックに失敗する場合があります。合計を必要とするインタープリタコードでは、`to_array()` で入力を消費し、明示的に要素を累積してください。

macOS では、ネイティブバックエンドは固定配列のブロードキャスト操作をローワリング（lower）できます。しかし、その後公開ベクトル API を通じて返された配列を読み取るプログラムは、ネイティブのローワリング中に `UnprovenArrayStorage` で停止する場合があります。
:::

### 比較 → `Mask<N>` {#comparison-maskn}

`T: SimdElement + Ord` が必要です:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### マスクを用いた条件付き演算 {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### シャッフル / 置換 {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### ギャザー / スキャッター {#gather-scatter}

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base: *const T, indices: Vec<Int32, N>, mask: Mask<N>, default: Vec<T, N>) -> Vec<T, N>
v.masked_scatter(base: *mut T, indices: Vec<Int32, N>, mask: Mask<N>)
```

---

## `Mask<N>` {#mask}

```verum
type Mask<N: meta USize> is { lanes: [Bool; N] };

// エイリアス
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| マスク操作 | 挙動 |
|---|---|
| `Mask<N>.all() -> Mask<N>` | すべての `N` レーンが有効（`true`） |
| `Mask<N>.none() -> Mask<N>` | 有効なレーンなし（`false`） |
| `m.count() -> USize` | 有効なレーン数 |
| `m.any() -> Bool` | 少なくとも 1 つのレーンが有効なら `true` |
| `m.all_active() -> Bool` | すべてのレーンが有効なら `true` |
| `m.and(other: Mask<N>) -> Mask<N>` | レーンごとの論理 AND |
| `m.or(other: Mask<N>) -> Mask<N>` | レーンごとの論理 OR |
| `m.not() -> Mask<N>` | レーンごとの論理 NOT |

---

## CPU 機能フラグ（コンパイル時定数） {#cpu-feature-flags-compile-time-constants}

| 定数 | 型 | ターゲット条件 |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

アーキテクチャ固有のパスは `@cfg(target_feature = "...")` でゲート制御し（あるいは実行時／コンパイル時に真偽値定数を参照し）、任意のスライスには `load_unaligned` を使用します（`load_aligned` はポインタが `ptr.is_aligned_to(N * T.size)` を満たす場合にのみ使用してください）：

```verum
mount core.simd.Vec8f;

@cfg(target_feature = "avx2")
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0f32);
    let mut i = 0;
    while i + 8 <= a.len() && i + 8 <= b.len() {
        let va = Vec8f.load_unaligned(&a[i] as *const Float32);
        let vb = Vec8f.load_unaligned(&b[i] as *const Float32);
        acc = va.fma(vb, acc);
        i = i + 8;
    }
    acc.reduce_add()
}
```

`@multiversion` 属性は宣言上で解析・保持されますが、マルチバージョン化された本体や実行時の CPUID ディスパッチは生成されないため、関数は記述された単一の本体へコンパイルされます。単一の命令セットに固定したビルドには `@target_feature` を使用してください — [intrinsics → platform](/ja/docs/stdlib/intrinsics#platform) を参照してください。

---

## GPU（`simd.gpu`） {#gpu-simd-gpu}

`core.simd.gpu`（Ring 1）における SIMT コンパイルメタデータ、起動ジオメトリ記述子、およびデバイス側組み込み関数です。

`GpuBackend` は**コンパイルターゲット**（`Cuda | Rocm | Metal | Vulkan`）を列挙しており、`core.math.gpu.GPUBackend`（`SYCL` や `None` を含むデバイスの利用可能性）とは意図的に区別されています。`GpuDevice` と `GpuBuffer<T>` はプレーンな記述子レコードです — `GpuDevice` は `context` 宣言では**なく**、`GpuBuffer<T>` は `core.simd.gpu` 内にホスト側の割り当てメソッドや転送メソッドを持たない生のデバイスポインタメタデータを運びます。

### 型 {#types}

```verum
type GpuBackend is Cuda | Rocm | Metal | Vulkan;

type GpuDevice is {
    id: Int,
    name: Text,
    compute_capability: Int,
    memory_bytes: Int,
    max_threads_per_block: Int,
    max_shared_memory: Int,
    warp_size: Int,
};

type GpuConfig is {
    backend: GpuBackend,
    opt_level: Int,
    enable_tensor_cores: Bool,
    max_shared_memory: Int,
    default_block_size: Int,
    enable_async_copy: Bool,
    compute_capability: Int,
};

type GpuBuffer<T> is { ptr: Int, len: Int, size_bytes: Int, device_id: Int };

type TransferKind is HostToDevice | DeviceToHost | DeviceToDevice;

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` と `GpuBlock` は `public` な座標フィールドを公開します。`GpuDevice`、`GpuConfig`、および `GpuBuffer<T>` はフィールドを非公開のまま維持します（`GpuConfig` は下記のファクトリメソッドを通じて構築してください）。

### Grid & GpuBlock ヘルパー {#grid-gpublock-helpers}

| コンストラクタ / メソッド | シグネチャ | 説明 |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 1 次元グリッド `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 2 次元グリッド `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 3 次元グリッド `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 1 次元スレッドブロック `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 2 次元スレッドブロック `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 3 次元スレッドブロック `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | `self.x * self.y * self.z` を返す |

### 設定ファクトリ {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (共有メモリ 32 KiB、ブロックサイズ 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (Tensor コア >= SM 70、非同期コピー >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (共有メモリ 64 KiB、ブロックサイズ 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (共有メモリ 32 KiB、ブロックサイズ 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal()、Linux/Windows -> cuda(80)
```

### スレッド組み込み関数（`@device(gpu)` スコープ内） {#thread-intrinsics-inside-device-gpu-scope}

```verum
thread_id_x() -> Int       thread_id_y() -> Int       thread_id_z() -> Int
block_id_x() -> Int        block_id_y() -> Int        block_id_z() -> Int
block_dim_x() -> Int       block_dim_y() -> Int       block_dim_z() -> Int
grid_dim_x() -> Int        grid_dim_y() -> Int        grid_dim_z() -> Int

sync_threads()             sync_warp()
warp_size() -> Int
global_thread_id() -> Int
global_thread_id_2d() -> (Int, Int)
```

### 共有メモリ組み込み関数 {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### 例 — カーネル定義と起動設定 {#example-kernel-definition-and-launch-configuration}

```verum
mount core.simd.gpu.{
    GpuConfig, Grid, GpuBlock,
    global_thread_id, sync_threads,
    shared_alloc, shared_load_f64, shared_store_f64,
};

@device(gpu)
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn plan_launch(len: Int) -> (GpuConfig, Grid, GpuBlock) {
    let cfg = GpuConfig.auto();
    let block = GpuBlock.d1(256);
    let blocks = (len + block.total_threads() - 1) / block.total_threads();
    (cfg, Grid.d1(blocks), block)
}
```

:::note{title="ホスト側のデバイスメモリおよびカーネルディスパッチ"}
`core.simd.gpu` が定義するのはコンパイルターゲット、起動ジオメトリ、およびデバイス側のスレッド／共有メモリ組み込み関数のみです。ホスト側のバッファ割り当て（`GpuBuffer` にはコンストラクタ／転送メソッドがありません）やトリプル山括弧（`<<<...>>>`）による起動構文（`grammar/verum.ebnf` には含まれません）は提供しません。低レベルのホスト GPU メモリ、ストリーム、およびグラフ組み込み関数については [`core.intrinsics.gpu`](/ja/docs/stdlib/intrinsics#gpu) を参照してください。
:::

---

## バイトスキャンプリミティブ — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

バイトスキャンはスカラー・ループを使用します。チェックサムとエンコーディングのヘルパーは、checksum モジュールおよび encoding モジュール内のポータブル実装を共有しています。

`crc32c_update` は 0 から開始し、前回の結果を次の各呼び出しへ渡してください。エンコーダは `out` に追記し、追加されたバイト数を返します。デコードは成功時にそのカウントを返します。不正な入力は `out` を変更せずに残し、バイト単位のエラー位置を返します。パディングされた標準 Base64 を使用し、16 進数入力には大文字・小文字のどちらも使用できます。

```verum
// 単一バイト検索
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// 多バイトのうちいずれか
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (index, which-needle)

// HTTP ヘッダ終端 (\r\n\r\n または \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// 部分文字列 — find_byte を用いたスカラー探索
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 検証
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON 構造文字 / 空白スキップ
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Base64 エンコード / デコード
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// 16 進数エンコード / デコード
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

ユースケース:

| プリミティブ | フレームワークでの用途 |
|---|---|
| `find_byte` | HTTP/1.1 ヘッダパーサー — `\r\n`, `:`, `;` の検索 |
| `find_any_of` | JSON — 構造文字（`{`, `}`, `[`, `]`, `,`, `:`, `"`）の検索 |
| `find_header_terminator` | HTTP ヘッダ終端の検出（単一呼び出し） |
| `find_subslice` | ルーター接頭辞マッチ、バッファ内パス検索 |
| `is_valid_utf8` | ネットワーク境界でのテキストデコード |
| `skip_whitespace` | JSON パーサーの事前パス |
| `crc32c` | QUIC ヘッダ整合性、DB ブロックチェックサム |
| `base64_encode/decode` | HTTP Basic 認証、JWT、バイナリトランスポート |
| `hex_encode/decode` | ハッシュダイジェスト表示、bytea ワイヤフォーマット |

## 実装ステータス {#implementation-status}

| レイヤー | ステータス / 状態 | テストスイート |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — 公開のベクトル／マスク演算とともに宣言済み。LLVM バックエンドは現在 `SimdExtended` を単一レーンのスカラーフォールバック経由でローワリングします | — |
| `core.simd.gpu` | `partial` — 純粋データ ADT、設定ファクトリ、およびデバイス組み込み関数宣言 | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Ring 2) | `stable` — ポータブルなスカラー・バイトスキャン、UTF-8 検証、CRC-32C、Base64/Hex ヘルパー | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` 実行時 CPU 機能ディスパッチ | 未実装 — 宣言上で解析・保持されますが、記述された単一の本体がコンパイルされます | — |

## 相互参照 {#cross-references}

- **[math → tensor](/ja/docs/stdlib/math)** — SIMD/GPU 上に構築されたテンソル演算。
- **[intrinsics → simd / gpu / lowlevel](/ja/docs/stdlib/intrinsics)** — より低レベルな組み込み関数。
- **[言語仕様 → 属性](/ja/docs/language/attributes)** — `@multiversion`、`@vectorize`、`@kernel`。
