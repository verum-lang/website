---
sidebar_position: 2
title: "simd"
description: "可移植 SIMD —— Vec<T,N>、Mask<N>、算术运算、归约、洗牌、聚集/分散访存与 GPU。"
status: partial
status_detail: "core-tests/simd/bytes 在解释器下为 stable，core-tests/simd/gpu 对元数据类型具有 partial 解释器覆盖；硬件向量降级与原生数组返回存储证明仍在跟进中。"
locale: "zh"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/zh/docs/stdlib/simd"
---

# `core.simd` — 可移植 SIMD {#core-simd-portable-simd}

带有平台调度的向量化数据类型、GPU 核函数元数据与内建原语，以及可移植字节扫描辅助函数。

### 选择 SIMD 表层 {#choosing-a-simd-surface}

| 需求 | 模块 | 原因 |
|---|---|---|
| 字节搜索、UTF-8 校验、CRC-32C、Base64/Hex | `core.simd.bytes` | 具备稳定解释器覆盖的可移植字节级例程 |
| 可移植定宽向量通道与掩码 | `core.simd`（`Vec<T, N>`、`Mask<N>`） | 按通道算术运算、洗牌、比较与归约 |
| GPU 设备/网格/缓冲区元数据与内建原语 | `core.simd.gpu` | 核函数启动几何结构（`Grid`、`GpuBlock`）与缓冲区描述符 |
| 高层线性代数或张量 | [`core.math`](./math.md)（`linalg`、`tensor`） | 矩阵分解、步幅视图与自动微分 |

## 快速开始 {#quick-start}

使用 `core.simd.bytes` 快速上手可移植校验和与缓冲区编解码器：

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

### 环分层 {#ring-layering}

| 模块 | 环 | 依赖 | 内容 |
|---|---|---|---|
| `core.simd`（`mod.vr`、`gpu.vr`） | **Ring 1（`platform`，内聚）** | 仅基础模块与内建原语 | `SimdElement`、`Vec<T, N>`、`Mask<N>`、CPU 特性常量，以及 `core.simd.gpu` 核函数类型与设备内建原语。 |
| `core.simd.bytes` | **Ring 2（`data`）** | `core.collections.slice`、`core.encoding.{base64, hex}`、`core.hash.checksum` | 高层字节扫描（`find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`）、CRC-32C 以及 Base64/Hex 缓冲区辅助函数。 |

:::caution{title="执行支持情况"}
解释器通过定长数组构造并读取 `Vec<T, N>` 的所有通道（lane）。算术与归约内建原语使用标量寄存器。原生编译在证明返回数组的存储属性时也可能会中止。详情参见下文“构造”与“归约”两节。
:::

| 文件 | 环 | 内容 |
|---|---|---|
| `mod.vr` | Ring 1 | `SimdElement`、`Vec<T, N>`、`Mask<N>`、算术、归约、比较、洗牌、聚集/分散、CPU 特性常量 |
| `gpu.vr` | Ring 1 | `GpuDevice`、`GpuBackend`、`GpuConfig`、`GpuBuffer<T>`、`TransferKind`、`Grid`、`GpuBlock`、设备与共享内存内建原语 |
| `bytes.vr` | Ring 2 | `find_byte`、`find_any_of`、`find_header_terminator`、`find_subslice`、`is_valid_utf8`、`skip_whitespace`、`crc32c`、Base64/Hex 辅助函数 |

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

### 别名（最常用的位宽） {#aliases-most-commonly-used-widths}

```verum
// 128 位
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256 位 — 元素类型相同，通道数翻倍
type Vec8f  is Vec<Float32, 8>;
type Vec4d  is Vec<Float64, 4>;
type Vec8i  is Vec<Int32, 8>;
type Vec4l  is Vec<Int64, 4>;
type Vec32b is Vec<UInt8, 32>;
type Vec16s is Vec<Int16, 16>;

// 512 位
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

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

通道数组是私有的。`from_array` 接收恰好 `N` 个 `T` 类型元素，而 `to_array` 消费该向量。`splat` 会对其参数求值一次，并将其广播至全部 `N` 个位置。例如，解释器会在全部四个通道中保留 binary32 负零的符号位。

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

要求 `T: SimdElement + Numeric`：

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c，单次舍入
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### 归约 {#reduction}

要求 `T: SimdElement + Numeric`：

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::warning{title="多通道算术与归约"}
对包含 `10.0f32`、`20.0f32`、`30.0f32` 和 `40.0f32` 的四通道向量执行标量归约无法产生所需的 `100.0f32`。对 `3.0f32` 和 `4.0f32` 的四通道广播执行加法时，在读取结果期间可能会未通过带类型的存储检查。对于需要求和的解释器代码，请使用 `to_array()` 消费输入并显式累加各元素。

在 macOS 上，原生后端可以降级定长数组广播操作；但若程序随后通过公共向量 API 读取返回的数组，则在原生降级阶段可能会因 `UnprovenArrayStorage` 而中止。
:::

### 比较 → `Mask<N>` {#comparison-maskn}

要求 `T: SimdElement + Ord`：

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

| 掩码操作 | 行为 |
|---|---|
| `Mask<N>.all() -> Mask<N>` | 全部 `N` 个通道均激活（`true`） |
| `Mask<N>.none() -> Mask<N>` | 没有任何通道激活（`false`） |
| `m.count() -> USize` | 处于激活状态的通道数 |
| `m.any() -> Bool` | 若至少有一个通道激活则返回 `true` |
| `m.all_active() -> Bool` | 若所有通道均激活则返回 `true` |
| `m.and(other: Mask<N>) -> Mask<N>` | 按通道逻辑与（AND） |
| `m.or(other: Mask<N>) -> Mask<N>` | 按通道逻辑或（OR） |
| `m.not() -> Mask<N>` | 按通道逻辑非（NOT） |

---

## CPU 特性标志（编译期常量） {#cpu-feature-flags-compile-time-constants}

| 常量 | 类型 | 目标条件 |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

使用 `@cfg(target_feature = "...")` 门控特定架构路径（或在运行时/编译期检查这些布尔常量），并在任意切片上使用 `load_unaligned`（仅当指针满足 `ptr.is_aligned_to(N * T.size)` 时才使用 `load_aligned`）：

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

`@multiversion` 属性会在声明上解析并保留，但不会生成多版本函数体或运行时 CPUID 分派，因此函数仅编译为其编写的单一函数体。若需针对固定指令集构建，请使用 `@target_feature` —— 参见 [intrinsics → 平台](/zh/docs/stdlib/intrinsics#platform)。

---

## GPU（`simd.gpu`） {#gpu-simd-gpu}

`core.simd.gpu`（Ring 1）中的 SIMT 编译元数据、启动几何描述符与设备侧内建原语。

`GpuBackend` 枚举的是**编译目标**（`Cuda | Rocm | Metal | Vulkan`），刻意区别于 `core.math.gpu.GPUBackend`（设备可用性，还包含 `SYCL` 与 `None`）。`GpuDevice` 与 `GpuBuffer<T>` 为普通描述符记录类型——`GpuDevice` **不是** `context` 声明，且 `GpuBuffer<T>` 仅携带原始设备指针元数据，在 `core.simd.gpu` 中不包含宿主侧分配或传输方法。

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid` 与 `GpuBlock` 公开暴露 `public` 坐标字段；`GpuDevice`、`GpuConfig` 与 `GpuBuffer<T>` 则保持其字段私有（请通过下文的工厂方法构造 `GpuConfig`）。

### Grid 与 GpuBlock 辅助方法 {#grid-gpublock-helpers}

| 构造器 / 方法 | 签名 | 说明 |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 一维网格 `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 二维网格 `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 三维网格 `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 一维线程块 `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 二维线程块 `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 三维线程块 `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | 返回 `self.x * self.y * self.z` |

### 配置工厂 {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig               // Apple Silicon（32 KiB 共享内存，block 256）
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA（>= SM 70 启用 Tensor Core，>= SM 80 启用异步拷贝）
GpuConfig.rocm() -> GpuConfig                // AMD ROCm（64 KiB 共享内存，block 256）
GpuConfig.vulkan() -> GpuConfig              // Vulkan SPIR-V（32 KiB 共享内存，block 256）
GpuConfig.auto() -> GpuConfig                // macOS -> metal()，Linux/Windows -> cuda(80)
```

### 线程内建原语（位于 `@device(gpu)` 作用域内） {#thread-intrinsics-inside-device-gpu-scope}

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

### 共享内存内建原语 {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### 示例 — 核函数定义与启动配置 {#example-kernel-definition-and-launch-configuration}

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

:::note{title="宿主侧设备内存与核函数调度"}
`core.simd.gpu` 仅定义编译目标、启动几何结构以及设备侧线程/共享内存内建原语——它不提供宿主侧缓冲区分配（`GpuBuffer` 没有构造或传输方法）或三重尖括号（`<<<...>>>`）启动语法（该语法不属于 `grammar/verum.ebnf`）。如需底层宿主 GPU 内存、流与图内建原语，请参阅 [`core.intrinsics.gpu`](/zh/docs/stdlib/intrinsics#gpu)。
:::

---

## 字节扫描原语 — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

字节扫描采用标量循环。校验和与编码辅助函数共享校验和模块与编码模块中的可移植实现。

从零开始调用 `crc32c_update`，并将上一次的返回值传入下一次调用。编码器会将结果追加至 `out` 并返回新增的字节数。解码成功时返回该字节数；格式错误的输入会保持 `out` 不变，并返回以字节计量的错误位置。Base64 使用带填充的标准 Base64，十六进制输入则同时支持大小写。

```verum
// 单字节搜索
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// 多字节任意匹配
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (索引, 命中的 needle 索引)

// HTTP 标头终止符（\r\n\r\n 或 \n\n）
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// 子串 — 基于 find_byte 的标量搜索
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 校验
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON 结构字符 / 空白符跳过
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Base64 编解码
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// 十六进制编解码
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

典型用例：

| 原语 | 框架用途 |
|---|---|
| `find_byte` | HTTP/1.1 标头解析器 —— 查找 `\r\n`、`:`、`;` |
| `find_any_of` | JSON —— 查找任意结构字符（`{`、`}`、`[`、`]`、`,`、`:`、`"`） |
| `find_header_terminator` | HTTP 标头结束检测（单次调用） |
| `find_subslice` | 路由前缀匹配、缓冲区内路径查找 |
| `is_valid_utf8` | 网络边界处的文本解码 |
| `skip_whitespace` | JSON 解析器预处理 |
| `crc32c` | QUIC 标头完整性、数据库块校验和 |
| `base64_encode/decode` | HTTP Basic 认证、JWT、二进制传输 |
| `hex_encode/decode` | 哈希摘要展示、bytea 线格式 |

## 实现状态 {#implementation-status}

| 层级 | 状态 | 测试套件 |
|---|---|---|
| `core.simd`（`Vec<T, N>`、`Mask<N>`、`SimdElement`） | `unverified` — 已声明公共向量/掩码操作；LLVM 后端当前通过单通道标量回退降级 `SimdExtended` | — |
| `core.simd.gpu` | `partial` — 纯数据 ADT、配置工厂与设备内建原语声明 | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes`（Ring 2） | `stable` — 可移植标量字节扫描、UTF-8 校验、CRC-32C、Base64/Hex 辅助函数 | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` 运行时 CPU 特性分派 | 未实现 —— 在声明上解析并保留；仅编译编写的单一函数体 | — |

## 交叉引用 {#cross-references}

- **[math → 张量](/zh/docs/stdlib/math)** —— 构建于 SIMD/GPU 之上的张量运算。
- **[intrinsics → simd / gpu / lowlevel](/zh/docs/stdlib/intrinsics)** —— 更底层的内建函数。
- **[语言 → 属性](/zh/docs/language/attributes)** —— `@multiversion`、`@vectorize`、`@kernel`。
