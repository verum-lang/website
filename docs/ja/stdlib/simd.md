---
sidebar_position: 2
title: "simd"
description: "ポータブル SIMD — Vec<T,N>、Mask<N>、算術演算、リダクション、シャッフル、ギャザー / スキャッター、GPU。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/ja/docs/stdlib/simd"
---

# `core.simd` — ポータブル SIMD {#core-simd-portable-simd}

プラットフォームディスパッチを備えたベクトル化データ型です。

:::caution{title="実行サポート"}
インタープリタは固定配列を通じて `Vec<T, N>` の全レーンを構築・読み取りします。算術演算およびリダクションの組込み関数はスカラーレジスタを使用します。また、ネイティブコンパイルでは返却された配列のストレージを証明する段階で停止する場合があります。下記の「構築」および「リダクション」セクションを参照してください。
:::

| ファイル | 内容 |
|---|---|
| `mod.vr` | `SimdElement`、`Vec<T,N>`、`Mask<N>`、算術演算、リダクション、比較、シャッフル、ギャザー / スキャッター、CPU フラグ |
| `gpu.vr` | `GpuDevice`、`GpuBackend`、`GpuConfig`、`GpuBuffer<T>`、`Grid`、`GpuBlock`、デバイス組込み関数 |
| `bytes.vr` | `find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`、`crc32c`、Base64 / 16 進数ヘルパー |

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
// 128 ビット
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 ビット — 同じ要素型でレーン数が 2 倍
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 ビット
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### 構築 {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // スカラーをブロードキャスト
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // アライン済み
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

レーン配列は非公開です。`from_array` は型 `T` のちょうど `N` 個の要素を受け取り、`to_array` はベクトルを消費します。`splat` は引数を 1 回評価し、すべての `N` 箇所にブロードキャストします。たとえばインタープリタは、4 つの各レーンにおいて binary32 の負のゼロの符号ビットを保持します。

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

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c、単一丸め
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### リダクション {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="マルチレーン算術演算とリダクション"}
`10.0f32`、`20.0f32`、`30.0f32`、および `40.0f32` を含む 4 レーンベクトルのスカラーリダクションは、期待される `100.0f32` を生成できません。`3.0f32` と `4.0f32` の 4 レーンブロードキャストを加算すると、結果の読み取り時に型付きストレージ検査に失敗する場合があります。合計が必要なインタープリタコードでは、`to_array()` で入力を消費し、要素を明示的に累積してください。

macOS では、ネイティブバックエンドは固定配列のブロードキャスト演算をロワーリングできます。その後、公開ベクトル API を通じて返却された配列を読み取るプログラムは、ネイティブロワーリング中に `UnprovenArrayStorage` で停止する場合があります。
:::

### 比較 → `Mask<N>` {#comparison-mask}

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

| マスク演算 |
|---|
| `Mask<N>.all()` |
| `Mask<N>.none()` |
| `m.count() -> USize` |
| `m.any() -> Bool` |
| `m.all_active() -> Bool` |
| `m.and(other)` |
| `m.or(other)` |
| `m.not()` |


---

## CPU 機能フラグ（コンパイル時定数） {#cpu-feature-flags-compile-time-constants}

| ケイパビリティ定数 | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

条件付きコンパイルのために `@cfg` と組み合わせて使用します：

```verum
@cfg(HAS_AVX2)
fn fast_dot(a: &[Float32], b: &[Float32]) -> Float32 {
    let mut acc = Vec8f.splat(0.0);
    for chunk in (0..a.len()).step_by(8) {
        let va = Vec8f.load_aligned(&a[chunk]);
        let vb = Vec8f.load_aligned(&b[chunk]);
        acc = va.fma(vb, acc);
    }
    acc.reduce_add()
}
```

`@multiversion` 属性は宣言上でパース・保持されますが、マルチバージョン本体や実行時 CPUID ディスパッチは生成されないため、関数は記述された単一の本体にコンパイルされます。特定の命令セットに固定されたビルドには `@target_feature` を使用してください — [intrinsics → platform](/ja/docs/stdlib/intrinsics#platform) を参照してください。

---

## GPU（`simd.gpu`） {#gpu-simd-gpu}

`@kernel` 関数およびデバイスオーケストレーション向けの SIMT プリミティブです。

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

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### Grid & GpuBlock ヘルパー {#grid-gpublock-helpers}

| 起動ジオメトリ |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### 設定ファクトリ {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // プローブして自動選択
```

### スレッド組込み関数（`@device(gpu)` スコープ内） {#thread-intrinsics-inside-device-gpu-scope}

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

### 共有メモリ {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### 例 — 要素ごとのベクトル加算 {#example-element-wise-vector-addition}

:::caution{title="以下の起動行はコンパイルされません"}

このブロック内のコードは `<<<…>>>` 呼び出しを除いてすべてパースされます。`@kernel` 本体はパース・検査されますが、ホスト側の三重山括弧（`<<<…>>>`）起動構文はサポートされていません。
:::

```verum
@kernel
fn vec_add(a: &[Float], b: &[Float], c: &mut [Float], n: Int) {
    let i = global_thread_id();
    if i < n {
        c[i] = a[i] + b[i];
    }
}

fn main() using [GpuDevice] {
    let cfg = GpuConfig.auto();
    let a = GpuBuffer.from_slice(&[1.0, 2.0, 3.0, 4.0]);
    let b = GpuBuffer.from_slice(&[10.0, 20.0, 30.0, 40.0]);
    let mut c = GpuBuffer<Float>.allocate(4);

    // コンパイルエラー: 未サポートの構文です。三重山括弧による起動（`<<<grid, block>>>`）は
    // `grammar/verum.ebnf` に含まれていません。
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## バイトスキャンプリミティブ — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

バイトスキャンはスカラー・ループを使用します。チェックサムおよびエンコーディングヘルパーは、チェックサムモジュールおよびエンコーディングモジュール内のポータブル実装を共有します。

`crc32c_update` は 0 から開始し、前回の結果を次の各呼び出しに渡します。エンコーダは `out` に追記し、追加したバイト数を返します。デコードは成功時にそのバイト数を返します。不正な入力は `out` を変更しないままにし、バイト単位で測定されたエラー位置を返します。Base64 はパディング付き標準形式を使用し、16 進数入力には大文字・小文字のどちらも使用できます。

```verum
// 単一バイト検索
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// いずれかのバイト検索
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (インデックス, 一致した needle)

// HTTP ヘッダー終端 (\r\n\r\n または \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// 部分スライス — Two-Way + SIMD ブロックスキャン
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 検証
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON 構造文字 / 空白スキップ
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Base64 エンコード / デコード
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// 16 進数エンコード / デコード
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

ユースケース：

| プリミティブ | フレームワークでの用途 |
|---|---|
| `find_byte` | HTTP/1.1 ヘッダーパーサー — `\r\n`、`:`、`;` の検索 |
| `find_any_of` | JSON — 任意の構造文字（`{`、`}`、`[`、`]`、`,`、`:`、`"`）の検索 |
| `find_header_terminator` | HTTP ヘッダー終端の検出（単一呼び出し） |
| `find_subslice` | ルータープレフィックス一致、バッファ内パス検索 |
| `is_valid_utf8` | ネットワーク境界でのテキストデコード |
| `skip_whitespace` | JSON パーサーの事前パス |
| `crc32c` | QUIC ヘッダー整合性、DB ブロックチェックサム |
| `base64_encode/decode` | HTTP Basic 認証、JWT、バイナリトランスポート |
| `hex_encode/decode` | ハッシュダイジェスト表示、bytea ワイヤフォーマット |

## 実装ステータス {#implementation-status}

| レイヤー | 状態 |
|---|---|
| `Vec<T, N>` / `Mask<N>` 型 | 公開ベクトル演算・マスク演算とともに宣言済み（`lanes: [T; N]` / `lanes: [Bool; N]`） |
| すべての整数 / 浮動小数点プリミティブに対する `SimdElement` の implement ブロック | 実装済み |
| `@intrinsic("simd_*")` 宣言 | `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` を含めて宣言済み |
| **LLVM バックエンドの `<N x T>` ベクトル演算へのロワーリング** | **単一レーンのスカラーフォールバック** — VBC ワイヤ形式が要素型 `T` やレーン数 `N` を保持しないため、`SimdExtended` はスカラー `f64` のフォールバック演算に降格され、複数レーンのベクトルストアは書き込みを黙って破棄する代わりにアボートします |
| `@multiversion` 実行時 CPU 機能ディスパッチ | 未実装（属性のパースのみ、単一の記述済み本体をコンパイル） |
| 非 SIMD ターゲット向け SWAR フォールバック | 未実装（`core.simd.bytes` ではスカラーバイトループを使用） |
| 高レベルバイトスキャンヘルパー（`core.simd.bytes`） | ポータブルなスカラー・ループにより実装済み |

## 相互参照 {#cross-references}

- **[math → テンソル](/ja/docs/stdlib/math)** — SIMD / GPU 上に構築されたテンソル演算。
- **[intrinsics → simd / gpu / lowlevel](/ja/docs/stdlib/intrinsics)** — より低レベルな組込み関数。
- **[Language → 属性](/ja/docs/language/attributes)** — `@multiversion`、`@vectorize`、`@kernel`。
