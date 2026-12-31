---
sidebar_position: 2
title: simd
description: Portable SIMD — Vec<T,N>, Mask<N>, arithmetic, reduction, shuffle, gather/scatter, GPU.
status: partial
status_detail: "core-tests/simd/bytes is stable under the interpreter and core-tests/simd/gpu carries partial interpreter coverage for metadata types; hardware vector lowering and native array-return storage proofs remain tracked."
---

# `core.simd` — Portable SIMD

Vectorised data types with platform dispatch, GPU kernel metadata and
intrinsics, and portable byte-scan helpers.

### Choosing a SIMD surface {#choosing-a-simd-surface}

| Need | Module | Why |
|---|---|---|
| Byte search, UTF-8 checks, CRC-32C, Base64/Hex | `core.simd.bytes` | Portable byte-level routines with stable interpreter coverage |
| Portable fixed-width vector lanes and masks | `core.simd` (`Vec<T, N>`, `Mask<N>`) | Lane-wise arithmetic, shuffles, comparisons, and reductions |
| GPU device/grid/buffer metadata and intrinsics | `core.simd.gpu` | Kernel launch geometry (`Grid`, `GpuBlock`) and buffer descriptors |
| High-level linear algebra or tensors | [`core.math`](./math.md) (`linalg`, `tensor`) | Matrix decompositions, strided views, and automatic differentiation |

## Quick start {#quick-start}

Start with `core.simd.bytes` for portable checksums and buffer codecs:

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

### Ring layering

| Module | Ring | Dependencies | Contents |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Ring 1 (`platform`, cohesive)** | Foundation & intrinsics only | `SimdElement`, `Vec<T, N>`, `Mask<N>`, CPU feature constants, and `core.simd.gpu` kernel types and device intrinsics. |
| `core.simd.bytes` | **Ring 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | High-level byte scans (`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C, and Base64/Hex buffer helpers. |

:::caution{title="Execution support"}
The interpreter constructs and reads all lanes of a `Vec<T, N>` through
its fixed array. The arithmetic and reduction intrinsics use scalar
registers. Native compilation can also stop when proving the storage of a
returned array. See the construction and reduction sections below.
:::

| File | Ring | What's in it |
|---|---|---|
| `mod.vr` | Ring 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, arithmetic, reduction, comparison, shuffle, gather/scatter, CPU feature constants |
| `gpu.vr` | Ring 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, device & shared-memory intrinsics |
| `bytes.vr` | Ring 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64/Hex helpers |

---

## `Vec<T, N>`

```verum
type SimdElement is protocol {
    const BITS: USize;
    const LANES_128: USize;
    const LANES_256: USize;
    const LANES_512: USize;
};

type Vec<T: SimdElement, N: meta USize> is { lanes: [T; N] };
```

### Aliases (most commonly used widths)

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — same element types, twice the lanes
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

### Construction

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

The lane array is private. `from_array` takes exactly `N` elements of type
`T`, and `to_array` consumes the vector. `splat` evaluates its argument
once and broadcasts it to all `N` positions. For example, the interpreter
preserves the sign bit of binary32 negative zero in each of four lanes.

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

### Arithmetic

Requires `T: SimdElement + Numeric`:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, single rounding
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reduction

Requires `T: SimdElement + Numeric`:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="Multi-lane arithmetic and reductions"}
The scalar reduction of a four-lane vector containing `10.0f32`,
`20.0f32`, `30.0f32` and `40.0f32` fails to produce the required
`100.0f32`. Adding four-lane broadcasts of `3.0f32` and `4.0f32` can
fail a typed storage check while reading the result. For interpreter code
that needs a sum, consume the input with `to_array()` and accumulate the
elements explicitly.

On macOS, the native backend can lower the fixed-array broadcast operation.
A program that then reads a returned array through the public vector API can
stop during native lowering with `UnprovenArrayStorage`.
:::

### Comparison → `Mask<N>` {#comparison-maskn}

Requires `T: SimdElement + Ord`:

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### Conditional operations via masks

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### Shuffle / permute

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Gather / scatter

```verum
Vec<T, N>.gather(base: *const T, indices: Vec<Int32, N>) -> Vec<T, N>
v.scatter(base: *mut T, indices: Vec<Int32, N>)
Vec<T, N>.masked_gather(base: *const T, indices: Vec<Int32, N>, mask: Mask<N>, default: Vec<T, N>) -> Vec<T, N>
v.masked_scatter(base: *mut T, indices: Vec<Int32, N>, mask: Mask<N>)
```

---

## `Mask<N>`

```verum
type Mask<N: meta USize> is { lanes: [Bool; N] };

// Aliases
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| Mask operation | Behaviour |
|---|---|
| `Mask<N>.all() -> Mask<N>` | All `N` lanes active (`true`) |
| `Mask<N>.none() -> Mask<N>` | No lanes active (`false`) |
| `m.count() -> USize` | Number of active lanes |
| `m.any() -> Bool` | `true` if at least one lane is active |
| `m.all_active() -> Bool` | `true` if every lane is active |
| `m.and(other: Mask<N>) -> Mask<N>` | Lane-wise logical AND |
| `m.or(other: Mask<N>) -> Mask<N>` | Lane-wise logical OR |
| `m.not() -> Mask<N>` | Lane-wise logical NOT |

---

## CPU feature flags (compile-time constants)

| Constant | Type | Target condition |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

Gate architecture-specific paths with `@cfg(target_feature = "...")` (or inspect the boolean constants at runtime/compile time), and use `load_unaligned` on arbitrary slices (use `load_aligned` only when the pointer satisfies `ptr.is_aligned_to(N * T.size)`):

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

The `@multiversion` attribute is parsed and retained on declarations without
emitting multi-versioned bodies or runtime CPUID dispatch, so the function
compiles to its single written body. For a build fixed to one instruction set,
use `@target_feature` — see
[intrinsics → platform](/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

SIMT compilation metadata, launch geometry descriptors, and device-side
intrinsics in `core.simd.gpu` (Ring 1).

`GpuBackend` enumerates **compilation targets** (`Cuda | Rocm | Metal | Vulkan`),
which is intentionally distinct from `core.math.gpu.GPUBackend` (device
availability, which includes `SYCL` and `None`). `GpuDevice` and `GpuBuffer<T>`
are plain descriptor records — `GpuDevice` is **not** a `context` declaration,
and `GpuBuffer<T>` carries raw device-pointer metadata without host-side
allocation or transfer methods in `core.simd.gpu`.

### Types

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

`Grid` and `GpuBlock` expose `public` coordinate fields; `GpuDevice`, `GpuConfig`, and `GpuBuffer<T>` keep their fields private (construct `GpuConfig` through its factory methods below).

### Grid & GpuBlock helpers

| Constructor / Method | Signature | Description |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 1D grid `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 2D grid `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 3D grid `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 1D thread block `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 2D thread block `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 3D thread block `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | Returns `self.x * self.y * self.z` |

### Config factories

```verum
GpuConfig.metal() -> GpuConfig              // Apple Silicon (32 KiB shared, block 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (tensor cores >= SM 70, async copy >= SM 80)
GpuConfig.rocm() -> GpuConfig               // AMD ROCm (64 KiB shared, block 256)
GpuConfig.vulkan() -> GpuConfig             // Vulkan SPIR-V (32 KiB shared, block 256)
GpuConfig.auto() -> GpuConfig               // macOS -> metal(), Linux/Windows -> cuda(80)
```

### Thread intrinsics (inside `@device(gpu)` scope)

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

### Shared memory intrinsics

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### Example — kernel definition and launch configuration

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

:::note{title="Host-side device memory and kernel dispatch"}
`core.simd.gpu` defines compilation targets, launch geometry, and
device-side thread/shared-memory intrinsics only — it does not provide
host-side buffer allocation (`GpuBuffer` has no constructor/transfer
methods) or triple-chevron (`<<<...>>>`) launch syntax (not part of
`grammar/verum.ebnf`). For low-level host GPU memory, stream, and graph
intrinsics, see [`core.intrinsics.gpu`](/docs/stdlib/intrinsics#gpu).
:::

---

## Byte-scan primitives — `core.simd.bytes`

The byte scans use scalar loops. The checksum and encoding helpers share
the portable implementations in the checksum and encoding modules.

Start `crc32c_update` with zero and pass its previous result to each new call.
The encoders append to `out` and return the number of bytes added. Decoding
returns that count on success. A malformed input leaves `out` unchanged and
returns an error position measured in bytes. Use padded standard Base64 and
either case for hexadecimal input.

```verum
// Single-byte search
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// Any-of-many bytes
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (index, which-needle)

// HTTP header terminator (\r\n\r\n or \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// Substring — scalar search over find_byte
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 validation
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON structural-char / whitespace skip
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Base64 encode/decode
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// Hex encode/decode
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

Use cases:

| Primitive | Framework use |
|---|---|
| `find_byte` | HTTP/1.1 header parser — find `\r\n`, `:`, `;` |
| `find_any_of` | JSON — find any structural char (`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | End-of-HTTP-headers detection (single call) |
| `find_subslice` | Router-prefix match, path-in-buffer find |
| `is_valid_utf8` | Text decode at network boundary |
| `skip_whitespace` | JSON parser pre-pass |
| `crc32c` | QUIC header integrity, DB block checksums |
| `base64_encode/decode` | HTTP Basic auth, JWT, binary transport |
| `hex_encode/decode` | Hash-digest display, bytea wire format |

## Implementation status

| Layer | Status / State | Test suite |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — declared with public vector/mask ops; LLVM backend currently lowers `SimdExtended` via single-lane scalar fallback | — |
| `core.simd.gpu` | `partial` — pure-data ADTs, config factories, and device intrinsic declarations | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Ring 2) | `stable` — portable scalar byte scans, UTF-8 validation, CRC-32C, Base64/Hex helpers | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` runtime CPU-feature dispatch | Unimplemented — parsed and retained on declarations; single written body compiled | — |

## Cross-references

- **[math → tensor](/docs/stdlib/math)** — tensor operations built on SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/docs/stdlib/intrinsics)** — the lower-level intrinsic functions.
- **[Language → attributes](/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
