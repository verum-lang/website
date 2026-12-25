---
sidebar_position: 2
title: "simd"
description: "이식 가능한 SIMD — Vec<T,N>, Mask<N>, 산술, 리덕션, 셔플, gather/scatter, GPU."
status: regression-only
locale: "ko"
canonicalId: "stdlib/simd"
canonicalSha256: "dac8cece0cbaecb0"
slug: "/ko/docs/stdlib/simd"
---

# `core.simd` — 이식 가능한 SIMD {#core-simd-portable-simd}

플랫폼 디스패치를 지원하는 벡터화 데이터 타입입니다.

:::caution{title="실행 지원 범위"}
인터프리터는 `Vec<T, N>`의 모든 레인을 고정 배열을 통해 생성하고 읽습니다. 산술 및 리덕션 인트린직은 스칼라 레지스터를 사용합니다. 네이티브 컴파일에서는 반환된 배열의 저장소(storage)를 증명하는 과정에서 중단될 수도 있습니다. 아래의 생성 및 리덕션 절을 참고하십시오.
:::

| 파일 | 포함된 내용 |
|---|---|
| `mod.vr` | `SimdElement`, `Vec<T,N>`, `Mask<N>`, 산술, 리덕션, 비교, 셔플, gather/scatter, CPU 플래그 |
| `gpu.vr` | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `Grid`, `GpuBlock`, 디바이스 인트린직 |
| `bytes.vr` | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64/Hex 도우미 |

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

### 별칭(가장 흔히 쓰이는 너비) {#aliases-most-commonly-used-widths}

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

### 생성 {#construction}

```verum
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // broadcast scalar
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>       // aligned
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
v.store_unaligned(ptr: *mut T)
```

레인 배열은 비공개(private)입니다. `from_array`는 정확히 `N`개의 `T` 타입 원소를 받으며, `to_array`는 벡터를 소비합니다. `splat`은 인자를 한 번만 평가하여 모든 `N`개 위치로 브로드캐스트합니다. 예를 들어 인터프리터는 4개 레인 각각에서 binary32 음의 영(-0.0)의 부호 비트를 보존합니다.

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

### 산술 {#arithmetic}

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, single rounding
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### 리덕션 {#reduction}

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::danger{title="다중 레인 산술 및 리덕션"}
`10.0f32`, `20.0f32`, `30.0f32`, `40.0f32`를 담은 4레인 벡터의 스칼라 리덕션은 필요한 `100.0f32`를 생성하지 못합니다. `3.0f32`와 `4.0f32`의 4레인 브로드캐스트를 더하면 결과를 읽는 동안 타입 지정 저장소 검사(typed storage check)가 실패할 수 있습니다. 합계가 필요한 인터프리터 코드에서는 `to_array()`로 입력을 소비한 뒤 원소를 명시적으로 누적하십시오.

macOS에서 네이티브 백엔드는 고정 배열 브로드캐스트 연산을 로어링(lowering)할 수 있습니다. 그러나 이후 공개 벡터 API를 통해 반환된 배열을 읽는 프로그램은 네이티브 로어링 중 `UnprovenArrayStorage`로 인해 중단될 수 있습니다.
:::

### 비교 → `Mask<N>` {#comparison-mask}

```verum
v.cmp_lt(other) -> Mask<N>          v.cmp_le(other) -> Mask<N>
v.cmp_gt(other) -> Mask<N>          v.cmp_ge(other) -> Mask<N>
v.cmp_eq(other) -> Mask<N>          v.cmp_ne(other) -> Mask<N>
```

### 마스크를 통한 조건부 연산 {#conditional-operations-via-masks}

```verum
Vec<T, N>.select(mask: Mask<N>, a: Vec<T, N>, b: Vec<T, N>) -> Vec<T, N>
Vec<T, N>.masked_load(ptr: *const T, mask: Mask<N>) -> Vec<T, N>
v.masked_store(ptr: *mut T, mask: Mask<N>)
```

### 셔플 / 치환(permute) {#shuffle-permute}

```verum
v.shuffle<MASK: meta [UInt32; N]>(other: Vec<T, N>) -> Vec<T, N>
v.reverse() -> Vec<T, N>
v.rotate_left<COUNT: meta USize>() -> Vec<T, N>
```

### Gather / scatter {#gather-scatter}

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

// Aliases
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| 마스크 연산 |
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

## CPU 기능 플래그(컴파일 타임 상수) {#cpu-feature-flags-compile-time-constants}

| 기능 상수 | |
|---|---|
| `HAS_SSE42` | `Bool` |
| `HAS_AVX` | `Bool` |
| `HAS_AVX2` | `Bool` |
| `HAS_AVX512` | `Bool` |
| `HAS_NEON` | `Bool` |

조건부 컴파일을 위해 `@cfg`와 함께 사용합니다:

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

`@multiversion` 어트리뷰트는 선언부에 파싱 및 보존되지만 다중 버전 본문이나 런타임 CPUID 디스패치는 생성하지 않으므로, 함수는 작성된 단일 본문으로 컴파일됩니다. 특정 명령어 집합으로 고정된 빌드를 위해서는 `@target_feature`를 사용하십시오 — [인트린직 → 플랫폼](/ko/docs/stdlib/intrinsics#platform)을 참고하십시오.

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

`@kernel` 함수와 디바이스 오케스트레이션을 위한 SIMT 프리미티브입니다.

### 타입 {#types}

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

### Grid 및 GpuBlock 도우미 {#grid-gpublock-helpers}

| 실행 기하 구조(launch geometry) |
|---|
| `Grid.d1(x)` |
| `Grid.d2(x, y)` |
| `Grid.d3(x, y, z)` |
| `GpuBlock.d1(x) GpuBlock.d2(x, y) GpuBlock.d3(x, y, z)` |
| `block.total_threads() -> Int` |


### 설정 팩토리 {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig          GpuConfig.cuda(sm_version: Int)
GpuConfig.rocm() -> GpuConfig           GpuConfig.vulkan() -> GpuConfig
GpuConfig.auto() -> GpuConfig            // probe and pick
```

### 스레드 인트린직(`@device(gpu)` 스코프 내부) {#thread-intrinsics-inside-device-gpu-scope}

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

### 공유 메모리 {#shared-memory}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr, offset) -> Int
shared_store_i64(ptr, offset, value: Int)
shared_load_f64(ptr, offset) -> Float
shared_store_f64(ptr, offset, value: Float)

shared_atomic_add_i64(ptr, offset, value) -> Int
shared_atomic_add_f64(ptr, offset, value) -> Float
```

### 예제 — 원소별 벡터 덧셈 {#example-element-wise-vector-addition}

:::caution{title="아래의 실행(launch) 줄은 컴파일되지 않습니다"}

이 블록의 다른 모든 코드는 `<<<…>>>` 호출을 제외하면 정상 파싱됩니다: `@kernel` 본문은 파싱되고 검사되지만, 호스트 측 삼중 꺾쇠 실행 문법은 지원되지 않습니다.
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

## 바이트 스캔 프리미티브 — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

바이트 스캔은 스칼라 루프를 사용합니다. 체크섬 및 인코딩 도우미는 체크섬 및 인코딩 모듈에 있는 이식 가능한 구현을 공유합니다.

`crc32c_update`는 0으로 시작하여 매번 이전 호출 결과를 다음 호출에 전달하십시오. 인코더는 `out`에 추가하고 추가된 바이트 수를 반환합니다. 디코딩은 성공 시 해당 개수를 반환합니다. 형식이 잘못된 입력은 `out`을 변경하지 않고 바이트 단위로 측정된 오류 위치를 반환합니다. 패딩된 표준 Base64를 사용하며, 16진수 입력에서는 대소문자를 구분하지 않습니다.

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

사용 사례:

| 프리미티브 | 프레임워크 활용 |
|---|---|
| `find_byte` | HTTP/1.1 헤더 파서 — `\r\n`, `:`, `;` 탐색 |
| `find_any_of` | JSON — 모든 구조 문자 탐색(`{`, `}`, `[`, `]`, `,`, `:`, `"`) |
| `find_header_terminator` | HTTP 헤더 끝 감지(단일 호출) |
| `find_subslice` | 라우터 접두사 일치, 버퍼 내 경로 탐색 |
| `is_valid_utf8` | 네트워크 경계에서의 텍스트 디코딩 |
| `skip_whitespace` | JSON 파서 사전 패스 |
| `crc32c` | QUIC 헤더 무결성, DB 블록 체크섬 |
| `base64_encode/decode` | HTTP Basic 인증, JWT, 바이너리 전송 |
| `hex_encode/decode` | 해시 다이제스트 표시, bytea 와이어 포맷 |

## 구현 상태 {#implementation-status}

| 계층 | 상태 |
|---|---|
| `Vec<T, N>` / `Mask<N>` 타입 | 공개 벡터 및 마스크 연산(`lanes: [T; N]` / `lanes: [Bool; N]`)과 함께 선언됨 |
| 모든 정수/부동소수점 프리미티브에 대한 `SimdElement` 구현 블록 | 구현됨 |
| `@intrinsic("simd_*")` 선언 | `simd_cmp_lt`/`le`/`gt`/`ge`/`eq`/`ne`를 포함하여 선언됨 |
| **`<N x T>` 벡터 연산으로의 LLVM 백엔드 로어링** | **단일 레인 스칼라 폴백** — VBC(Verum 바이트코드) 와이어 포맷이 원소 타입 `T`나 레인 수 `N`을 전달하지 않으므로 `SimdExtended`는 스칼라 `f64` 폴백 연산으로 로어링됩니다. 다중 레인 벡터 저장은 쓰기를 조용히 누락하는 대신 중단됩니다. |
| `@multiversion` 런타임 CPU 기능 디스패치 | 미구현(파싱된 어트리뷰트만 존재하며 작성된 단일 본문만 컴파일됨) |
| 비 SIMD 타깃용 SWAR 폴백 | 미구현(`core.simd.bytes`의 스칼라 바이트 루프) |
| 고수준 바이트 스캔 도우미(`core.simd.bytes`) | 이식 가능한 스칼라 루프로 구현됨 |

## 상호 참조 {#cross-references}

- **[math → tensor](/ko/docs/stdlib/math)** — SIMD/GPU 기반 텐서 연산.
- **[intrinsics → simd / gpu / lowlevel](/ko/docs/stdlib/intrinsics)** — 저수준 인트린직 함수.
- **[언어 → 어트리뷰트](/ko/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
