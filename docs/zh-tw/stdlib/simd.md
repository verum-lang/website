---
sidebar_position: 2
title: "simd"
description: "可攜式 SIMD — Vec<T,N>、Mask<N>、算術、規約、重排、gather/scatter 與 GPU。"
status: partial
status_detail: "core-tests/simd/bytes 在直譯器下為 stable，而 core-tests/simd/gpu 對中繼資料型別具 partial 直譯器涵蓋率；硬體向量降階與原生陣列回傳儲存空間證明仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/zh-tw/docs/stdlib/simd"
---

# `core.simd` — 可攜式 SIMD {#core-simd-portable-simd}

具備平台分派（platform dispatch）功能的向量化資料型別、GPU 核心中繼資料與內建函式，以及可攜式位元組掃描輔助函式。

### 選擇 SIMD 介面 {#choosing-a-simd-surface}

| 需求 | 模組 | 原因 |
|---|---|---|
| 位元組搜尋、UTF-8 檢查、CRC-32C、Base64/Hex | `core.simd.bytes` | 具備穩定直譯器涵蓋的可攜式位元組層級常式 |
| 可攜式固定寬度向量通道與遮罩 | `core.simd`（`Vec<T, N>`、`Mask<N>`） | 逐通道算術、重排、比較與規約 |
| GPU 裝置／網格／緩衝區中繼資料與內建函式 | `core.simd.gpu` | 核心啟動幾何結構（`Grid`、`GpuBlock`）與緩衝區描述子 |
| 高階線性代數或張量 | [`core.math`](./math.md)（`linalg`、`tensor`） | 矩陣分解、跨步視圖與自動微分 |

## 快速入門 {#quick-start}

從 `core.simd.bytes` 開始使用可攜式校驗和與緩衝區編解碼器：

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

### 環層級分層 {#ring-layering}

| 模組 | 環層級 | 相依項目 | 內容 |
|---|---|---|---|
| `core.simd`（`mod.vr`、`gpu.vr`） | **Ring 1（`platform`，內聚）** | 僅基礎型別與內建函式 | `SimdElement`、`Vec<T, N>`、`Mask<N>`、CPU 功能常數，以及 `core.simd.gpu` 核心型別與裝置內建函式。 |
| `core.simd.bytes` | **Ring 2（`data`）** | `core.collections.slice`、`core.encoding.{base64, hex}`、`core.hash.checksum` | 高階位元組掃描（`find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`）、CRC-32C 與 Base64/Hex 緩衝區輔助函式。 |

:::caution{title="執行支援"}
直譯器透過固定陣列來建構與讀取 `Vec<T, N>` 的所有通道（lane），而算術與規約內建函式則使用純量暫存器。原生編譯在證明回傳陣列的儲存空間時亦可能中止。詳見下方的建構與規約章節。
:::

| 檔案 | 環層級 | 內容 |
|---|---|---|
| `mod.vr` | Ring 1 | `SimdElement`、`Vec<T, N>`、`Mask<N>`、算術、規約、比較、重排、gather/scatter、CPU 功能常數 |
| `gpu.vr` | Ring 1 | `GpuDevice`、`GpuBackend`、`GpuConfig`、`GpuBuffer<T>`、`TransferKind`、`Grid`、`GpuBlock`、裝置與共用記憶體內建函式 |
| `bytes.vr` | Ring 2 | `find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`、`crc32c`、Base64/Hex 輔助函式 |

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

### 別名（最常用的寬度） {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — 相同元素型別，兩倍通道數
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

### 建構 {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // broadcast scalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

通道陣列為私有欄位。`from_array` 接收恰好 `N` 個型別為 `T` 的元素，而 `to_array` 會消耗該向量。`splat` 會對其引數求值一次，並將結果廣播至所有 `N` 個位置。例如，直譯器會在四個通道的每一個位置中保留 binary32 負零的符號位元。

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

### 算術 {#arithmetic}

需要 `T: SimdElement + Numeric`：

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, single rounding
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### 規約 {#reduction}

需要 `T: SimdElement + Numeric`：

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::caution{title="多通道算術與規約"}
對包含 `10.0f32`、`20.0f32`、`30.0f32` 與 `40.0f32` 的四通道向量執行純量規約時，無法得出預期的 `100.0f32`。將 `3.0f32` 與 `4.0f32` 的四通道廣播相加時，讀取結果可能會觸發型別儲存檢查失敗。若直譯器程式碼需要總和，請透過 `to_array()` 消耗輸入並明確累加各個元素。

在 macOS 上，原生後端可降階固定陣列廣播操作；但若程式隨後透過公開向量 API 讀取回傳的陣列，則可能在原生降階階段因 `UnprovenArrayStorage` 而中止。
:::

### 比較 → `Mask<N>` {#comparison-maskn}

需要 `T: SimdElement + Ord`：

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### 透過遮罩進行條件操作 {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### 重排／置換 {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### 收集／分散（Gather / scatter） {#gather-scatter}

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

// 別名
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| 遮罩操作 | 行為 |
|---|---|
| `Mask<N>.all() -> Mask<N>` | 所有 `N` 個通道皆為啟用（`true`） |
| `Mask<N>.none() -> Mask<N>` | 沒有通道啟用（`false`） |
| `m.count() -> USize` | 啟用通道的數量 |
| `m.any() -> Bool` | 若至少有一個通道啟用則為 `true` |
| `m.all_active() -> Bool` | 若每個通道皆啟用則為 `true` |
| `m.and(other: Mask<N>) -> Mask<N>` | 逐通道邏輯 AND |
| `m.or(other: Mask<N>) -> Mask<N>` | 逐通道邏輯 OR |
| `m.not() -> Mask<N>` | 逐通道邏輯 NOT |

---

## CPU 功能旗標（編譯時期常數） {#cpu-feature-flags-compile-time-constants}

| 常數 | 型別 | 目標條件 |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

使用 `@cfg(target_feature = "...")` 閘控特定架構的路徑（或在執行期／編譯時期檢視布林常數），並在任意切片上使用 `load_unaligned`（僅當指標滿足 `ptr.is_aligned_to(N * T.size)` 時才使用 `load_aligned`）：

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

`@multiversion` 屬性在宣告上會被剖析並保留，但不會發出多版本本體或執行期 CPUID 分派，因此函式僅編譯為其單一撰寫的本體。若要針對單一指令集進行固定建置，請使用 `@target_feature` —— 請參閱 [intrinsics → 平台](/zh-tw/docs/stdlib/intrinsics#platform)。

---

## GPU（`simd.gpu`） {#gpu-simd-gpu}

位於 `core.simd.gpu`（Ring 1）的 SIMT 編譯中繼資料、啟動幾何描述子與裝置端內建函式。

`GpuBackend` 列舉**編譯目標**（`Cuda | Rocm | Metal | Vulkan`），刻意與 `core.math.gpu.GPUBackend`（裝置可用性，包含 `SYCL` 與 `None`）區分。`GpuDevice` 與 `GpuBuffer<T>` 為單純的描述子記錄 —— `GpuDevice` **並非** `context` 宣告，而 `GpuBuffer<T>` 僅攜帶原始裝置指標中繼資料，在 `core.simd.gpu` 中不提供主機端配置或傳輸方法。

### 型別 {#types}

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

`Grid` 與 `GpuBlock` 公開了 `public` 座標欄位；`GpuDevice`、`GpuConfig` 與 `GpuBuffer<T>` 則將其欄位保持為私有（請透過下方的工廠方法建構 `GpuConfig`）。

### Grid 與 GpuBlock 輔助函式 {#grid-gpublock-helpers}

| 建構子／方法 | 簽章 | 說明 |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 一維網格 `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 二維網格 `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 三維網格 `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 一維執行緒區塊 `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 二維執行緒區塊 `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 三維執行緒區塊 `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | 回傳 `self.x * self.y * self.z` |

### 組態工廠 {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB shared, block 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor cores >= SM 70, async copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB shared, block 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB shared, block 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### 執行緒內建函式（位於 `@device(gpu)` 作用域內） {#thread-intrinsics-inside-device-gpu-scope}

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

### 共用記憶體內建函式 {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### 範例 — 核心定義與啟動組態 {#example-kernel-definition-and-launch-configuration}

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

:::note{title="主機端裝置記憶體與核心分派"}
`core.simd.gpu` 僅定義編譯目標、啟動幾何形狀與裝置端執行緒／共用記憶體內建函式 —— 它不提供主機端緩衝區配置（`GpuBuffer` 沒有建構子或傳輸方法），也不支援三重角括號（`<<<...>>>`）啟動語法（該語法不屬於 `grammar/verum.ebnf`）。關於低階主機 GPU 記憶體、串流與圖形內建函式，請參閱 [`core.intrinsics.gpu`](/zh-tw/docs/stdlib/intrinsics#gpu)。
:::

---

## 位元組掃描原語 — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

位元組掃描使用純量迴圈。校驗和與編碼輔助函式則共用校驗和與編碼模組中的可攜式實作。

請以零作為 `crc32c_update` 的起始值，並將其前一次的結果傳遞給每次新呼叫。編碼器會將資料附加至 `out` 並回傳新增的位元組數。解碼成功時亦回傳該位元組數；格式錯誤的輸入會保留 `out` 原狀，並回傳以位元組為單位的錯誤位置。Base64 輸入應使用帶填補的標準格式，十六進位輸入則不限大小寫。

```verum
// 單一位元組搜尋
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// 多位元組任一比對
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (index, which-needle)

// HTTP 標頭終止符號（\r\n\r\n 或 \n\n）
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// 子字串 — 基於 find_byte 的純量搜尋
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 驗證
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON 結構字元／空白略過
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Base64 編碼／解碼
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// 十六進位編碼／解碼
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

使用情境：

| 原語 | 框架用途 |
|---|---|
| `find_byte` | HTTP/1.1 標頭剖析器 — 尋找 `\r\n`、`:`、`;` |
| `find_any_of` | JSON — 尋找任何結構字元（`{`、`}`、`[`、`]`、`,`、`:`、`"`） |
| `find_header_terminator` | HTTP 標頭結尾偵測（單次呼叫） |
| `find_subslice` | 路由器前綴比對、緩衝區內路徑搜尋 |
| `is_valid_utf8` | 網路邊界的文字解碼 |
| `skip_whitespace` | JSON 剖析器前置掃描 |
| `crc32c` | QUIC 標頭完整性、資料庫區塊校驗和 |
| `base64_encode/decode` | HTTP Basic 驗證、JWT、二進位傳輸 |
| `hex_encode/decode` | 雜湊摘要顯示、bytea 線路格式 |

## 實作狀態 {#implementation-status}

| 層級 | 狀態／現況 | 測試套件 |
|---|---|---|
| `core.simd`（`Vec<T, N>`、`Mask<N>`、`SimdElement`） | `unverified` — 已宣告公開向量／遮罩操作；LLVM 後端目前透過單通道純量備援降階 `SimdExtended` | — |
| `core.simd.gpu` | `partial` — 純資料代數資料型別、組態工廠與裝置內建函式宣告 | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes`（Ring 2） | `stable` — 可攜式純量位元組掃描、UTF-8 驗證、CRC-32C、Base64/Hex 輔助函式 | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` 執行期 CPU 功能分派 | 尚未實作 — 僅於宣告上剖析並保留；編譯單一撰寫的本體 | — |

## 交叉參考 {#cross-references}

- **[math → 張量](/zh-tw/docs/stdlib/math)** — 建構於 SIMD/GPU 之上的張量運算。
- **[intrinsics → simd / gpu / lowlevel](/zh-tw/docs/stdlib/intrinsics)** — 更底層的內建函式。
- **[語言 → 屬性](/zh-tw/docs/language/attributes)** — `@multiversion`、`@vectorize`、`@kernel`。
