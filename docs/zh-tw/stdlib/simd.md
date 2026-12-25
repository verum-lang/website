---
sidebar_position: 2
title: "simd"
description: "可攜式 SIMD — Vec<T,N>、Mask<N>、算術、規約、重排、gather/scatter 與 GPU。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/zh-tw/docs/stdlib/simd"
---

# `core.simd` — 可攜式 SIMD {#core-simd-portable-simd}

具備平台分派（platform dispatch）功能的向量化資料型別。

:::caution{title="執行支援"}
直譯器透過固定陣列來建構與讀取 `Vec<T, N>` 的所有通道（lane），而算術與規約內建函式則使用純量暫存器。原生編譯在證明回傳陣列的儲存空間時亦可能中止。詳見下方的建構與規約章節。
:::

| 檔案 | 內容 |
|---|---|
| `mod.vr` | `SimdElement`、`Vec<T,N>`、`Mask<N>`、算術、規約、比較、重排、gather/scatter、CPU 旗標 |
| `gpu.vr` | `GpuDevice`、`GpuBackend`、`GpuConfig`、`GpuBuffer<T>`、`Grid`、`GpuBlock`、裝置內建函式 |
| `bytes.vr` | `find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`、`crc32c`、Base64/Hex 輔助函式 |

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
// 128 位元
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 位元 — 相同元素型別，通道數加倍
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 位元
type Vec16f is Vec<Float32, 16>;
type Vec8d  is Vec<Float64, 8>;
type Vec16i is Vec<Int32, 16>;
type Vec8l  is Vec<Int64, 8>;
type Vec64b is Vec<UInt8, 64>;
type Vec32s is Vec<Int16, 32>;
```

### 建構 {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // 廣播純量值
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // 對齊載入
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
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

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c，單次捨入
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### 規約 {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="多通道算術與規約"}
對包含 `10.0f32`、`20.0f32`、`30.0f32` 與 `40.0f32` 的四通道向量執行純量規約時，無法得出預期的 `100.0f32`。將 `3.0f32` 與 `4.0f32` 的四通道廣播相加時，讀取結果可能會觸發型別儲存檢查失敗。若直譯器程式碼需要總和，請透過 `to_array()` 消耗輸入並明確累加各個元素。

在 macOS 上，原生後端可降階固定陣列廣播操作；但若程式隨後透過公開向量 API 讀取回傳的陣列，則可能在原生降階階段因 `UnprovenArrayStorage` 而中止。
:::

### 比較 → `Mask<N>` {#comparison-mask}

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

| 遮罩操作 |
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

## CPU 功能旗標（編譯期常數） {#cpu-feature-flags-compile-time-constants}

| 權能常數 | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

搭配 `@cfg` 用於條件編譯：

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

`@multiversion` 屬性會被剖析並保留在宣告上，但不會發出多版本函式主體或執行期 CPUID 分派，因此該函式僅會編譯為其所撰寫的單一主體。若要將建置固定於單一指令集，請使用 `@target_feature`——參見[內建函式 → 平台](/zh-tw/docs/stdlib/intrinsics#platform)。

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

用於 `@kernel` 函式與裝置編排的 SIMT 原語。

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

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### `Grid` 與 `GpuBlock` 輔助方法 {#grid-gpublock-helpers}

| 啟動幾何配置 |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### 設定工廠函式 {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // 探測並自動選擇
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

### 共享記憶體 {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### 範例 — 逐元素向量加法 {#example-element-wise-vector-addition}

:::caution{title="下方的啟動敘述無法編譯"}

此程式碼區塊中的所有內容皆可通過剖析，唯有 `<<<…>>>` 呼叫除外：`@kernel`
函式主體會經過剖析與檢查，但主機端的三重尖括號啟動語法不受支援。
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

    // 編譯錯誤：不支援的語法。三重尖括號啟動（`<<<grid, block>>>`）
    // 並非 `grammar/verum.ebnf` 的一部分。
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## 位元組掃描原語 — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

位元組掃描使用純量迴圈實作。總和檢查碼與編碼輔助函式則共用總和檢查碼與編碼模組中的可攜式實作。

請以零作為 `crc32c_update` 的起始值，並將其前一次的結果傳入每次新呼叫中。
編碼器會將結果附加至 `out` 並傳回新增的位元組數。解碼成功時同樣傳回該計數；
若輸入格式錯誤，則會保持 `out` 不變並傳回以位元組為單位的錯誤位置。
請使用帶填充的標準 Base64，十六進位輸入則支援大小寫。

```verum
// 單一位元組搜尋
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// 多位元組任一比對
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (索引, 比對到的 needle 索引)

// HTTP 標頭終止符號 (\r\n\r\n 或 \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// 子切片搜尋 — two-way + SIMD 區塊掃描
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 驗證
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON 結構字元／空白略過
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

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
| `find_any_of` | JSON — 尋找任意結構字元（`{`、`}`、`[`、`]`、`,`、`:`、`"`） |
| `find_header_terminator` | HTTP 標頭結尾偵測（單次呼叫） |
| `find_subslice` | 路由器前綴比對、緩衝區內路徑搜尋 |
| `is_valid_utf8` | 網路邊界處的文字解碼 |
| `skip_whitespace` | JSON 剖析器前置掃描 |
| `crc32c` | QUIC 標頭完整性、資料庫區塊總和檢查碼 |
| `base64_encode/decode` | HTTP Basic 驗證、JWT、二進位傳輸 |
| `hex_encode/decode` | 雜湊摘要顯示、bytea 網路傳輸格式 |

## 實作狀態 {#implementation-status}

| 層級 | 狀態 |
|---|---|
| `Vec<T, N>` / `Mask<N>` 型別 | 已宣告公開向量與遮罩操作（`lanes: [T; N]` / `lanes: [Bool; N]`） |
| 所有整數／浮點原語的 `SimdElement` `implement` 區塊 | 已實作 |
| `@intrinsic("simd_*")` 宣告 | 已宣告，包含 `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **LLVM 後端降階至 `<N x T>` 向量操作** | **單通道純量後備實作** — 由於 VBC 傳輸格式不攜帶元素型別 `T` 或通道數 `N`，`SimdExtended` 會降階為純量 `f64` 後備操作；多通道向量儲存會直接中止，而非靜默丟棄寫入 |
| `@multiversion` 執行期 CPU 功能分派 | 未實作（僅剖析屬性；編譯單一撰寫主體） |
| 非 SIMD 目標的 SWAR 後備實作 | 未實作（`core.simd.bytes` 中採純量位元組迴圈） |
| 高階位元組掃描輔助函式（`core.simd.bytes`） | 已以可攜式純量迴圈實作 |

## 交叉參考 {#cross-references}

- **[數學 → 張量](/zh-tw/docs/stdlib/math)** — 建構於 SIMD/GPU 之上的張量操作。
- **[內建函式 → simd / gpu / lowlevel](/zh-tw/docs/stdlib/intrinsics)** — 較底層的內建函式。
- **[語言 → 屬性](/zh-tw/docs/language/attributes)** — `@multiversion`、`@vectorize`、`@kernel`。
