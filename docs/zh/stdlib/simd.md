---
sidebar_position: 2
title: "simd"
description: "可移植 SIMD —— Vec<T,N>、Mask<N>、算术运算、归约、洗牌、聚集/分散访存与 GPU。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/zh/docs/stdlib/simd"
---

# `core.simd` — 可移植 SIMD {#core-simd-portable-simd}

支持平台调度的向量化数据类型。

:::caution{title="执行支持情况"}
解释器通过定长数组构造并读取 `Vec<T, N>` 的所有通道（lane）。算术与归约内建函数使用标量寄存器。原生编译在证明返回数组的存储属性时也可能会中止。详情参见下文“构造”与“归约”两节。
:::

| 文件 | 内容 |
|---|---|
| `mod.vr` | `SimdElement`、`Vec<T,N>`、`Mask<N>`、算术、归约、比较、洗牌、聚集/分散、CPU 特性标志 |
| `gpu.vr` | `GpuDevice`、`GpuBackend`、`GpuConfig`、`GpuBuffer<T>`、`Grid`、`GpuBlock`、设备内建函数 |
| `bytes.vr` | `find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`、`crc32c`、Base64/Hex 辅助函数 |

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

### 常用位宽别名 {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit —— 相同元素类型，通道数翻倍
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

### 构造 {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // 广播标量
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // 对齐加载
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

通道数组本身为私有字段。`from_array` 接收恰好 `N` 个类型为 `T` 的元素，`to_array` 则会消费该向量。`splat` 对其参数求值一次并将其广播至全部 `N` 个位置。例如，解释器会在所有四个通道中保留 binary32 负零的符号位。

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

### 算术运算 {#arithmetic}

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c，单次舍入
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### 归约 {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="多通道算术与归约限制"}
对包含 `10.0f32`、`20.0f32`、`30.0f32` 与 `40.0f32` 的四通道向量执行标量归约时，未能产出预期的 `100.0f32`。对广播得到的四通道 `3.0f32` 与 `4.0f32` 相加时，在读取结果阶段可能会触发带类型存储检查失败。对于需要求和的解释器代码，请先用 `to_array()` 消费输入，再显式累加各个元素。

在 macOS 上，原生后端能够降级（lower）定长数组广播操作。但随后通过公共向量 API 读取返回数组的程序，在原生降级阶段可能会因 `UnprovenArrayStorage` 而中止。
:::

### 比较 → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### 基于掩码的条件操作 {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### 洗牌 / 置换 {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### 聚集 / 分散访存 {#gather-scatter}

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

// 别名
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| 掩码操作 |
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

## CPU 特性标志（编译期常量） {#cpu-feature-flags-compile-time-constants}

| 能力常量 | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

配合 `@cfg` 用于条件编译：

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

`@multiversion` 属性会被解析并保留在声明上，但不生成多版本函数体或运行时 CPUID 调度，因此函数会编译为其唯一编写的函数体。对于固定面向单一指令集的构建，请使用 `@target_feature` —— 参见 [intrinsics → 平台](/zh/docs/stdlib/intrinsics#platform)。

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

面向 `@kernel` 函数与设备编排的 SIMT 原语。

### 类型 {#types}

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

### Grid 与 GpuBlock 辅助方法 {#grid-gpublock-helpers}

| 启动几何配置 |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### 配置工厂函数 {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // 自动探测并选择
```

### 线程内建函数（位于 `@device(gpu)` 作用域内） {#thread-intrinsics-inside-device-gpu-scope}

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

### 共享内存 {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### 示例 —— 逐元素向量加法 {#example-element-wise-vector-addition}

:::caution{title="下方核函数启动行无法编译"}

该代码块中除 `<<<…>>>` 调用外其余部分均可解析：`@kernel` 函数体会经过解析和检查，而宿主侧的三尖括号启动语法不受支持。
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

    // 编译错误：不受支持的语法。三尖括号启动语法（`<<<grid, block>>>`）
    // 不属于 `grammar/verum.ebnf`。
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

---

## 字节扫描原语 — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

字节扫描采用标量循环。校验和与编码辅助函数复用校验和模块及编码模块中的可移植实现。

调用 `crc32c_update` 时请从零开始，并将前一次的结果传入下一次调用。编码函数会向 `out` 追加内容并返回新增的字节数。解码成功时返回相同的字节计数。遇到格式错误的输入时，会保持 `out` 不变并返回以字节计的错误位置。请使用带填充的标准 Base64，十六进制输入则同时支持大小写。

```verum
// 单字节搜索
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// 多字节任一匹配
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (index, which-needle)

// HTTP 头部终止符（\r\n\r\n 或 \n\n）
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// 子切片搜索 —— Two-Way + SIMD 块扫描
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 合法性校验
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON 结构字符 / 空白跳过
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

// Base64 编解码
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// 十六进制编解码
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

使用场景：

| 原语 | 框架用途 |
|---|---|
| `find_byte` | HTTP/1.1 头部解析器 —— 查找 `\r\n`、`:`、`;` |
| `find_any_of` | JSON —— 查找任意结构字符（`{`、`}`、`[`、`]`、`,`、`:`、`"`） |
| `find_header_terminator` | 检测 HTTP 头部结束位置（单次调用） |
| `find_subslice` | 路由前缀匹配、缓冲区内路径查找 |
| `is_valid_utf8` | 网络边界处的文本解码校验 |
| `skip_whitespace` | JSON 解析器预扫描 |
| `crc32c` | QUIC 头部完整性校验、数据库块校验和 |
| `base64_encode/decode` | HTTP Basic 认证、JWT、二进制传输 |
| `hex_encode/decode` | 哈希摘要展示、bytea 线缆格式 |

## 实现状态 {#implementation-status}

| 层级 | 状态 |
|---|---|
| `Vec<T, N>` / `Mask<N>` 类型 | 已声明，提供公共向量与掩码操作（`lanes: [T; N]` / `lanes: [Bool; N]`） |
| 面向所有整数/浮点基元的 `SimdElement` `implement` 块 | 已实现 |
| `@intrinsic("simd_*")` 声明 | 已声明，包含 `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **LLVM 后端降级至 `<N x T>` 向量操作** | **单通道标量回退** — 由于 VBC 线缆格式不携带元素类型 `T` 和通道数 `N`，`SimdExtended` 会降级为标量 `f64` 回退操作；多通道向量存储会直接中止，而非静默丢弃写入 |
| `@multiversion` 运行时 CPU 特性调度 | 未实现（仅解析属性；编译唯一编写的函数体） |
| 面向非 SIMD 目标的 SWAR 回退方案 | 未实现（`core.simd.bytes` 中采用标量字节循环） |
| 高层字节扫描辅助函数（`core.simd.bytes`） | 已使用可移植标量循环实现 |

## 交叉引用 {#cross-references}

- **[math → 张量](/zh/docs/stdlib/math)** —— 构建于 SIMD/GPU 之上的张量运算。
- **[intrinsics → simd / gpu / lowlevel](/zh/docs/stdlib/intrinsics)** —— 更底层的内建函数。
- **[语言特性 → 属性](/zh/docs/language/attributes)** —— `@multiversion`、`@vectorize`、`@kernel`。