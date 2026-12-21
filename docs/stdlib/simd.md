---
sidebar_position: 2
title: simd
description: Portable SIMD — Vec<T,N>, Mask<N>, arithmetic, reduction, shuffle, gather/scatter, GPU.
status: regression-only
---

# `core.simd` — Portable SIMD

Vectorised data types with platform dispatch.

:::caution{title="Execution support"}
The interpreter constructs and reads all lanes of a `Vec<T, N>` through
its fixed array. The arithmetic and reduction intrinsics use scalar
registers. Native compilation can also stop when proving the storage of a
returned array. See the construction and reduction sections below.
:::

| File | What's in it |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, arithmetic, reduction, comparison, shuffle, gather/scatter, CPU flags |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, device intrinsics |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64/Hex helpers |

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

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // aligned
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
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

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, single rounding
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### Reduction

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

### Comparison → `Mask<N>`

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

| mask operation |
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

## CPU feature flags (compile-time constants)

| capability constant | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

Used with `@cfg` for conditional compilation:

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

The `@multiversion` attribute is parsed and retained on declarations without
emitting multi-versioned bodies or runtime CPUID dispatch, so the function
compiles to its single written body. For a build fixed to one instruction set,
use `@target_feature` — see
[intrinsics → platform](/docs/stdlib/intrinsics#platform).

---

## GPU (`simd.gpu`)

SIMT primitives for `@kernel` functions and device orchestration.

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

type Grid     is { x: Int, y: Int, z: Int };
type GpuBlock is { x: Int, y: Int, z: Int };
```

### Grid & GpuBlock helpers

| launch geometry |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### Config factories

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // probe and pick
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

### Shared memory

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### Example — element-wise vector addition

:::caution{title="The launch line below does not compile"}

Everything in this block parses except the `<<<…>>>` call: `@kernel`
bodies are parsed and checked, while host-side triple-chevron launch syntax
is unsupported.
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

    // COMPILE ERROR: unsupported syntax. Triple-chevron launch (`<<<grid, block>>>`)
    // is not part of `grammar/verum.ebnf`.
    vec_add<<<Grid.d1(1), GpuBlock.d1(4)>>>(&a, &b, &mut c, 4);

    let host = c.to_host();
    print(f"{host:?}");    // [11.0, 22.0, 33.0, 44.0]
}
```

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

// Substring — two-way + SIMD block-scan
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 validation
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON structural-char / whitespace skip
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> u32
crc32c_update(prev: u32, bytes: &[Byte]) -> u32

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

| Layer | State |
|---|---|
| `Vec<T, N>` / `Mask<N>` types | Declared with public vector and mask operations (`lanes: [T; N]` / `lanes: [Bool; N]`) |
| `SimdElement` implement blocks for all int/float primitives | Implemented |
| `@intrinsic("simd_*")` declarations | Declared, including `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne` |
| **LLVM backend lowering to `<N x T>` vector ops** | **Single-lane scalar fallback** — `SimdExtended` lowers to scalar `f64` fallback operations because the VBC wire format does not carry element type `T` or lane count `N`; multi-lane vector stores abort rather than silently dropping writes |
| `@multiversion` runtime CPU-feature dispatch | Unimplemented (parsed attribute only; single written body compiled) |
| SWAR fallback for non-SIMD targets | Unimplemented (scalar byte loops in `core.simd.bytes`) |
| High-level byte-scan helpers (`core.simd.bytes`) | Implemented with portable scalar loops |

## Cross-references

- **[math → tensor](/docs/stdlib/math)** — tensor operations built on SIMD/GPU.
- **[intrinsics → simd / gpu / lowlevel](/docs/stdlib/intrinsics)** — the lower-level intrinsic functions.
- **[Language → attributes](/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
