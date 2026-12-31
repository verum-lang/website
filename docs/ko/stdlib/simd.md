---
sidebar_position: 2
title: "simd"
description: "이식 가능한 SIMD — Vec<T,N>, Mask<N>, 산술, 리덕션, 셔플, gather/scatter, GPU."
status: partial
status_detail: "core-tests/simd/bytes는 인터프리터에서 stable 상태이며 core-tests/simd/gpu는 메타데이터 타입에 대한 partial 인터프리터 커버리지를 가집니다. 하드웨어 벡터 로어링 및 네이티브 배열 반환 저장소 증명은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/simd"
canonicalSha256: "9f8e1b2fd6e9e2fc"
slug: "/ko/docs/stdlib/simd"
---

# `core.simd` — 이식 가능한 SIMD {#core-simd-portable-simd}

플랫폼 디스패치를 지원하는 벡터화 데이터 타입, GPU 커널 메타데이터 및 인트린직, 그리고 이식 가능한 바이트 스캔 헬퍼를 제공합니다.

### SIMD 표면 선택하기 {#choosing-a-simd-surface}

| 요구 사항 | 모듈 | 이유 |
|---|---|---|
| 바이트 검색, UTF-8 검사, CRC-32C, Base64/Hex | `core.simd.bytes` | 안정적인 인터프리터 커버리지를 갖춘 이식 가능한 바이트 수준 루틴 |
| 이식 가능한 고정 너비 벡터 레인 및 마스크 | `core.simd` (`Vec<T, N>`, `Mask<N>`) | 레인별 산술, 셔플, 비교 및 리덕션 |
| GPU 디바이스/그리드/버퍼 메타데이터 및 인트린직 | `core.simd.gpu` | 커널 실행 기하 구조(`Grid`, `GpuBlock`) 및 버퍼 디스크립터 |
| 고수준 선형대수 또는 텐서 | [`core.math`](./math.md) (`linalg`, `tensor`) | 행렬 분해, 스트라이드 뷰 및 자동 미분 |

## 빠른 시작 {#quick-start}

이식 가능한 체크섬과 버퍼 코덱을 사용하려면 `core.simd.bytes`부터 시작하십시오:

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

### 링 계층화 {#ring-layering}

| 모듈 | 링 | 의존성 | 내용 |
|---|---|---|---|
| `core.simd` (`mod.vr`, `gpu.vr`) | **Ring 1 (`platform`, 응집)** | 기초 타입 및 인트린직만 포함 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, CPU 기능 상수, 그리고 `core.simd.gpu` 커널 타입 및 디바이스 인트린직. |
| `core.simd.bytes` | **Ring 2 (`data`)** | `core.collections.slice`, `core.encoding.{base64, hex}`, `core.hash.checksum` | 고수준 바이트 스캔(`find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`), CRC-32C 및 Base64/Hex 버퍼 헬퍼. |

:::caution{title="실행 지원 범위"}
인터프리터는 `Vec<T, N>`의 모든 레인을 고정 배열을 통해 생성하고 읽습니다. 산술 및 리덕션 인트린직은 스칼라 레지스터를 사용합니다. 네이티브 컴파일에서는 반환된 배열의 저장소(storage)를 증명하는 과정에서 중단될 수도 있습니다. 아래의 생성 및 리덕션 절을 참고하십시오.
:::

| 파일 | 링 | 포함된 내용 |
|---|---|---|
| `mod.vr` | Ring 1 | `SimdElement`, `Vec<T, N>`, `Mask<N>`, 산술, 리덕션, 비교, 셔플, gather/scatter, CPU 기능 상수 |
| `gpu.vr` | Ring 1 | `GpuDevice`, `GpuBackend`, `GpuConfig`, `GpuBuffer<T>`, `TransferKind`, `Grid`, `GpuBlock`, 디바이스 및 공유 메모리 인트린직 |
| `bytes.vr` | Ring 2 | `find_byte`, `find_any_of`, `find_header_terminator`, `find_subslice`, `is_valid_utf8`, `skip_whitespace`, `crc32c`, Base64/Hex 헬퍼 |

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

### 별칭 (가장 흔히 쓰이는 너비) {#aliases-most-commonly-used-widths}

```verum
// 128-bit
type Vec4f  is Vec<Float32, 4>;
type Vec2d  is Vec<Float64, 2>;
type Vec4i  is Vec<Int32, 4>;
type Vec2l  is Vec<Int64, 2>;
type Vec16b is Vec<UInt8, 16>;
type Vec8s  is Vec<Int16, 8>;

// 256-bit — 동일한 원소 타입, 두 배의 레인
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
Vec<T, N>.splat(value: T) -> Vec<T, N>                   // 스칼라 브로드캐스트
Vec<T, N>.from_array(arr: [T; N]) -> Vec<T, N>
v.to_array() -> [T; N]

Vec<T, N>.load_aligned(ptr: *const T) -> Vec<T, N>
    where meta ptr.is_aligned_to(N * T.size)
Vec<T, N>.load_unaligned(ptr: *const T) -> Vec<T, N>
v.store_aligned(ptr: *mut T)
    where meta ptr.is_aligned_to(N * T.size)
v.store_unaligned(ptr: *mut T)
```

레인 배열은 비공개입니다. `from_array`는 `T` 타입의 원소 정확히 `N`개를 받으며, `to_array`는 벡터를 소비합니다. `splat`은 인자를 한 번 평가해 모든 `N`개 위치에 브로드캐스트합니다. 예를 들어 인터프리터는 4개 레인 각각에서 binary32 음의 0의 부호 비트를 보존합니다.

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

### 산술 연산 {#arithmetic}

`T: SimdElement + Numeric` 필요:

```verum
v.add(other)     v.sub(other)     v.mul(other)     v.div(other)
v.fma(b, c)                             // (self * b) + c, 단일 반올림
v.abs()          v.neg()
v.min(other)     v.max(other)
```

### 리덕션 {#reduction}

`T: SimdElement + Numeric` 필요:

```verum
v.reduce_add() -> T        v.reduce_mul() -> T
v.reduce_min() -> T        v.reduce_max() -> T
```

:::warning{title="다중 레인 산술 및 리덕션"}
`10.0f32`, `20.0f32`, `30.0f32`, `40.0f32`를 담은 4-레인 벡터의 스칼라 리덕션은 필요한 `100.0f32`를 생성하지 못합니다. `3.0f32`와 `4.0f32`의 4-레인 브로드캐스트를 더하면 결과를 읽는 도중 타입 지정 저장소 검사에 실패할 수 있습니다. 합계가 필요한 인터프리터 코드에서는 `to_array()`로 입력을 소비한 뒤 원소들을 명시적으로 누적하십시오.

macOS에서 네이티브 백엔드는 고정 배열 브로드캐스트 연산을 로어링할 수 있습니다. 그런 다음 공개 벡터 API를 통해 반환된 배열을 읽는 프로그램은 네이티브 로어링 중 `UnprovenArrayStorage`로 중단될 수 있습니다.
:::

### 비교 → `Mask<N>` {#comparison-maskn}

`T: SimdElement + Ord` 필요:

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

### 셔플 / 치환 {#shuffle-permute}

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

// 별칭
type Mask4  is Mask<4>;
type Mask8  is Mask<8>;
type Mask16 is Mask<16>;
```

| 마스크 연산 | 동작 |
|---|---|
| `Mask<N>.all() -> Mask<N>` | 모든 `N`개 레인이 활성(`true`) |
| `Mask<N>.none() -> Mask<N>` | 활성 레인 없음(`false`) |
| `m.count() -> USize` | 활성 레인 수 |
| `m.any() -> Bool` | 하나 이상의 레인이 활성이면 `true` |
| `m.all_active() -> Bool` | 모든 레인이 활성이면 `true` |
| `m.and(other: Mask<N>) -> Mask<N>` | 레인별 논리 AND |
| `m.or(other: Mask<N>) -> Mask<N>` | 레인별 논리 OR |
| `m.not() -> Mask<N>` | 레인별 논리 NOT |

---

## CPU 기능 플래그 (컴파일 타임 상수) {#cpu-feature-flags-compile-time-constants}

| 상수 | 타입 | 대상 조건 |
|---|---|---|
| `HAS_SSE42` | `Bool` | `@cfg(target_feature = "sse4.2")` |
| `HAS_AVX` | `Bool` | `@cfg(target_feature = "avx")` |
| `HAS_AVX2` | `Bool` | `@cfg(target_feature = "avx2")` |
| `HAS_AVX512` | `Bool` | `@cfg(target_feature = "avx512f")` |
| `HAS_NEON` | `Bool` | `@cfg(target_arch = "aarch64")` |

아키텍처별 경로를 `@cfg(target_feature = "...")`로 게이팅하고(또는 런타임/컴파일 타임에 불리언 상수를 검사하고), 임의의 슬라이스에서는 `load_unaligned`를 사용하십시오(`load_aligned`는 포인터가 `ptr.is_aligned_to(N * T.size)`를 만족할 때만 사용하십시오):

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

`@multiversion` 속성은 다중 버전 본문이나 런타임 CPUID 디스패치를 방출하지 않고 선언에 파싱 및 유지되므로, 함수는 작성된 단일 본문으로 컴파일됩니다. 단일 명령어 집합으로 고정된 빌드에는 `@target_feature`를 사용하십시오 — [인트린직 → 플랫폼](/ko/docs/stdlib/intrinsics#platform)을 참고하십시오.

---

## GPU (`simd.gpu`) {#gpu-simd-gpu}

`core.simd.gpu`(Ring 1)의 SIMT 컴파일 메타데이터, 실행 지오메트리 서술자 및 디바이스 측 인트린직입니다.

`GpuBackend`는 **컴파일 대상**(`Cuda | Rocm | Metal | Vulkan`)을 열거하며, 이는 `core.math.gpu.GPUBackend`(디바이스 가용성, `SYCL` 및 `None` 포함)와 의도적으로 구분됩니다. `GpuDevice`와 `GpuBuffer<T>`는 일반 서술자 레코드입니다 — `GpuDevice`는 `context` 선언이 **아니며**, `GpuBuffer<T>`는 `core.simd.gpu`에서 호스트 측 할당이나 전송 메서드 없이 원시 디바이스 포인터 메타데이터만 보유합니다.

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

type Grid     is { public x: Int, public y: Int, public z: Int };
type GpuBlock is { public x: Int, public y: Int, public z: Int };
```

`Grid`와 `GpuBlock`은 `public` 좌표 필드를 노출하며, `GpuDevice`, `GpuConfig` 및 `GpuBuffer<T>`는 필드를 비공개로 유지합니다(`GpuConfig`는 아래의 팩토리 메서드를 통해 생성하십시오).

### Grid & GpuBlock 헬퍼 {#grid-gpublock-helpers}

| 생성자 / 메서드 | 시그니처 | 설명 |
|---|---|---|
| `Grid.d1` | `fn d1(x: Int) -> Grid` | 1D 그리드 `(x, 1, 1)` |
| `Grid.d2` | `fn d2(x: Int, y: Int) -> Grid` | 2D 그리드 `(x, y, 1)` |
| `Grid.d3` | `fn d3(x: Int, y: Int, z: Int) -> Grid` | 3D 그리드 `(x, y, z)` |
| `GpuBlock.d1` | `fn d1(x: Int) -> GpuBlock` | 1D 스레드 블록 `(x, 1, 1)` |
| `GpuBlock.d2` | `fn d2(x: Int, y: Int) -> GpuBlock` | 2D 스레드 블록 `(x, y, 1)` |
| `GpuBlock.d3` | `fn d3(x: Int, y: Int, z: Int) -> GpuBlock` | 3D 스레드 블록 `(x, y, z)` |
| `GpuBlock.total_threads` | `fn total_threads(&self) -> Int` | `self.x * self.y * self.z` 반환 |

### 구성 팩토리 {#config-factories}

```verum
GpuConfig.metal() -> GpuConfig               // Apple Silicon (32 KiB 공유 메모리, 블록 256)
GpuConfig.cuda(sm_version: Int) -> GpuConfig // NVIDIA CUDA (텐서 코어 >= SM 70, 비동기 복사 >= SM 80)
GpuConfig.rocm() -> GpuConfig                // AMD ROCm (64 KiB 공유 메모리, 블록 256)
GpuConfig.vulkan() -> GpuConfig              // Vulkan SPIR-V (32 KiB 공유 메모리, 블록 256)
GpuConfig.auto() -> GpuConfig                // macOS -> metal(), Linux/Windows -> cuda(80)
```

### 스레드 인트린직 (`@device(gpu)` 스코프 내부) {#thread-intrinsics-inside-device-gpu-scope}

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

### 공유 메모리 인트린직 {#shared-memory-intrinsics}

```verum
shared_alloc(size_bytes: Int) -> Int
shared_load_i64(ptr: Int, offset: Int) -> Int
shared_store_i64(ptr: Int, offset: Int, value: Int)
shared_load_f64(ptr: Int, offset: Int) -> Float
shared_store_f64(ptr: Int, offset: Int, value: Float)

shared_atomic_add_i64(ptr: Int, offset: Int, value: Int) -> Int
shared_atomic_add_f64(ptr: Int, offset: Int, value: Float) -> Float
```

### 예제 — 커널 정의 및 실행 구성 {#example-kernel-definition-and-launch-configuration}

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

:::note{title="호스트 측 디바이스 메모리 및 커널 디스패치"}
`core.simd.gpu`는 컴파일 대상, 실행 지오메트리, 디바이스 측 스레드/공유 메모리 인트린직만 정의합니다 — 호스트 측 버퍼 할당(`GpuBuffer`에는 생성자/전송 메서드가 없음)이나 삼중 꺾쇠(`<<<...>>>`) 실행 구문(`grammar/verum.ebnf`에 포함되지 않음)은 제공하지 않습니다. 저수준 호스트 GPU 메모리, 스트림 및 그래프 인트린직은 [`core.intrinsics.gpu`](/ko/docs/stdlib/intrinsics#gpu)를 참고하십시오.
:::

---

## 바이트 스캔 프리미티브 — `core.simd.bytes` {#byte-scan-primitives-core-simd-bytes}

바이트 스캔은 스칼라 루프를 사용합니다. 체크섬 및 인코딩 헬퍼는 체크섬 및 인코딩 모듈의 이식 가능한 구현을 공유합니다.

`crc32c_update`는 0으로 시작하여 이전 결과를 각 새 호출에 전달하십시오. 인코더는 `out`에 추가하고 추가된 바이트 수를 반환합니다. 디코딩은 성공 시 해당 개수를 반환합니다. 잘못된 입력은 `out`을 변경하지 않은 채 바이트 단위로 측정된 오류 위치를 반환합니다. 패딩된 표준 Base64와 대소문자를 가리지 않는 16진수 입력을 사용하십시오.

```verum
// 단일 바이트 검색
find_byte(haystack: &[Byte], needle: Byte) -> Maybe<Int>

// 여러 바이트 중 하나 검색
find_any_of(haystack: &[Byte], needles: &[Byte]) -> Maybe<(Int, Int)>
  // (index, which-needle)

// HTTP 헤더 종결자 (\r\n\r\n 또는 \n\n)
find_header_terminator(haystack: &[Byte]) -> Maybe<Int>

// 부분 문자열 — find_byte 기반 스칼라 검색
find_subslice(haystack: &[Byte], needle: &[Byte]) -> Maybe<Int>

// UTF-8 유효성 검사
is_valid_utf8(bytes: &[Byte]) -> Bool

// JSON 구조 문자 / 공백 건너뛰기
skip_whitespace(bytes: &[Byte]) -> Int

// CRC-32C (Castagnoli)
crc32c(bytes: &[Byte]) -> UInt32
crc32c_update(prev: UInt32, bytes: &[Byte]) -> UInt32

// Base64 인코드/디코드
base64_encode(input: &[Byte], out: &mut List<Byte>) -> Int
base64_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>

// 16진수 인코드/디코드
hex_encode(input: &[Byte], out: &mut List<Byte>) -> Int
hex_decode(input: &[Byte], out: &mut List<Byte>) -> Result<Int, Int>
```

사용 사례:

| 프리미티브 | 프레임워크 용도 |
|---|---|
| `find_byte` | HTTP/1.1 헤더 파서 — `\r\n`, `:`, `;` 찾기 |
| `find_any_of` | JSON — 임의의 구조 문자(`{`, `}`, `[`, `]`, `,`, `:`, `"`) 찾기 |
| `find_header_terminator` | HTTP 헤더 끝 탐지 (단일 호출) |
| `find_subslice` | 라우터 접두사 일치, 버퍼 내 경로 찾기 |
| `is_valid_utf8` | 네트워크 경계에서의 텍스트 디코딩 |
| `skip_whitespace` | JSON 파서 사전 패스 |
| `crc32c` | QUIC 헤더 무결성, DB 블록 체크섬 |
| `base64_encode/decode` | HTTP Basic 인증, JWT, 바이너리 전송 |
| `hex_encode/decode` | 해시 다이제스트 표시, bytea 와이어 포맷 |

## 구현 상태 {#implementation-status}

| 계층 | 상태 / 현황 | 테스트 스위트 |
|---|---|---|
| `core.simd` (`Vec<T, N>`, `Mask<N>`, `SimdElement`) | `unverified` — 공개 벡터/마스크 연산과 함께 선언됨; LLVM 백엔드는 현재 단일 레인 스칼라 폴백을 통해 `SimdExtended`를 로어링함 | — |
| `core.simd.gpu` | `partial` — 순수 데이터 ADT, 구성 팩토리 및 디바이스 인트린직 선언 | [`core-tests/simd/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/gpu) |
| `core.simd.bytes` (Ring 2) | `stable` — 이식 가능한 스칼라 바이트 스캔, UTF-8 유효성 검사, CRC-32C, Base64/Hex 헬퍼 | [`core-tests/simd/bytes`](https://github.com/verum-lang/verum/tree/main/core-tests/simd/bytes) |
| `@multiversion` 런타임 CPU 기능 디스패치 | 미구현 — 선언에 파싱 및 유지되나 작성된 단일 본문만 컴파일됨 | — |

## 상호 참조 {#cross-references}

- **[math → tensor](/ko/docs/stdlib/math)** — SIMD/GPU 위에 구축된 텐서 연산.
- **[intrinsics → simd / gpu / lowlevel](/ko/docs/stdlib/intrinsics)** — 저수준 인트린직 함수.
- **[언어 → 속성](/ko/docs/language/attributes)** — `@multiversion`, `@vectorize`, `@kernel`.
