---
sidebar_position: 6
title: "코드 생성"
description: "Verum 문서: 코드 생성."
locale: "ko"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/ko/docs/architecture/codegen"
---

# 코드 생성 {#code-generation}

`verum_codegen`은 두 가지 AOT 백엔드를 통해 VBC(Verum 바이트코드)를 네이티브 기계어 코드로 변환합니다: CPU의 사전 컴파일(Tier 1)을 담당하는 **LLVM**과 GPU 경로(`@device(gpu)` 함수 및 텐서 커널)를 담당하는 **MLIR**입니다. Verum의 두 **프로덕션 실행 티어**는 Tier 0 VBC 인터프리터와 Tier 1 AOT 컴파일 네이티브 바이너리입니다. 실험적 JIT 모드(LLVM `ExecutionEngine` 기반 `CompilationMode::Jit` 및 MLIR `ExecutionEngine` 기반 `CompilationMode::MlirJit`)는 프로덕션 실행 파일 배포가 아니라 대화형 개발과 핫 리로드(hot-reload)를 위해 존재합니다.

## 빠른 시작 {#quick-start}

VBC에서 Tier 0 인터프리터와 Tier 1 LLVM 백엔드로 동일하게 로어링되는 순수 수치 루프를 실행해 보세요:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## LLVM 백엔드 {#llvm-backend}

`verum_codegen::llvm`에 위치합니다. 관심사별로 구성되어 있습니다: 명령어 로어링(`instruction.rs` 및 `instruction/`), VBC 변환(`vbc_lowering.rs`), 방출 측 소유 내장 함수 바인딩(`native_intrinsic.rs`), 런타임 IR 헬퍼(`runtime.rs`), FFI 트램펄린(`ffi.rs`), 텐서 / SIMD 내장 함수 매핑(`tensor_ir.rs`, `simd.rs`), 플랫폼별 IR(`platform_ir.rs`), 시스템 콜 레지스트리(`syscall_registry.rs`), 그리고 타깃 트리플 게이팅(`target_triple.rs`)입니다.

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs`는 VBC 함수를 순회하며 LLVM IR을 방출합니다:

- **값**은 SSA 레지스터가 됩니다.
- **제어 흐름**은 LLVM 기본 블록 + `br` / `br-cond`로 매핑됩니다.
- **함수 호출**은 `call` / `invoke`(후자는 예외 전파 컨텍스트용)로 매핑됩니다.
- **CBGR 검사**는 `[ptr - 24]`의 `header.generation`에 대한 로드-비교-분기 시퀀스로 로어링된 뒤 LLVM 패스에 의해 최적화됩니다.
- **입방형(Cubical) 옵코드**는 항등(identity) / noop(증명 소거)으로 로어링됩니다.

### VBC 내장 함수 로어링 및 LLVM `.ll` 모듈 {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum은 모든 실행 티어 전반에 걸쳐 엄격한 소스 경계를 강제합니다: Verum 언어 또는 표준 라이브러리 기본 연산을 구현하는 **프로젝트 작성 C/C++ 심(shim)이나 컴파일된 C 중간 계층은 전혀 허용되지 않습니다**.

- VBC 내장 함수 레지스트리(`crates/verum_vbc/src/intrinsics/`)가 모든 기본 연산의 표준 식별자(canonical identity)를 소유합니다.
- Tier 0 인터프리터는 VBC 디스패치 핸들러를 통해 각 기본 연산을 직접 실행합니다.
- Tier 1 LLVM 백엔드는 각 VBC 연산을 타깃 명령어, 프로그래밍 방식으로 구성된 LLVM IR, 또는 내장된 LLVM IR(`.ll`) 내장 모듈로 직접 로어링합니다.
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`(`NativeIntrinsicImplementations`)는 정확한 LLVM 함수 ABI 일치와 단일 소유자 유일성을 강제하면서 각 표준 내장 함수 식별자를 방출된 네이티브 본문에 바인딩합니다.

수작업으로 작성된 IR의 이점을 얻는 복잡한 저수준 런타임 루틴은 `crates/verum_codegen/src/llvm/` 아래에 내장 LLVM IR 모듈로 존재하며 로어링 모듈에 직접 링크됩니다:

| LLVM `.ll` 모듈 | 용도 | 로더 모듈 |
|-------------------|------|-----------|
| `context_slots.ll` | VBC 런타임 컨텍스트 슬롯 조회 및 프레임 바인딩 | `platform_ir.rs` |
| `float_math.ll` | 부동소수점 수학 내장 함수 | `instruction/float_math.rs` |
| `x25519.ll` | X25519 타원 곡선 스칼라 산술 | `instruction/x25519.rs` |
| `linux_signal.ll` | Linux 커널 시그널 감시 핸들러 글루(직접 시스템 콜, 원자적 카운터) | `linux_signal.rs` |
| `static_initialization.ll` | 모듈 정적 변수의 일회성 초기화 조율 | `static_initialization.rs` |
| `recording_guards.ll` | 자동 미분(autodiff) 그래디언트 기록 가드 | `recording_guards.rs` |
| `dense_hessian.ll` | 밀집 헤시안(Dense Hessian) 자동 미분 헬퍼 | `dense_hessian.rs` |
| `reverse_tape.ll` | 스칼라 역방향 모드 자동 미분(autodiff) 테이프 기록 및 VJP 리플레이 | `dense_hessian.rs` |

전체 내장 함수 디스패치 권한, 반환 참조 캐리어 규칙, FFI 바이트 버퍼 계약은 **[내장 함수 및 ABI 계약](/ko/docs/architecture/intrinsic-and-abi-contracts)**을 참조하십시오.

### 타깃 트리플 게이팅(크로스 컴파일 계약) {#target-triple-gating-cross-compilation-contract}

LLVM IR 방출에서의 모든 플랫폼별 결정(시스템 콜 번호, `sockaddr` 레이아웃, errno 함수 이름, 소켓 옵션 상수, 네이티브 futex 로어링, 힙 포인터 타당성 하한)은 컴파일 호스트의 `#[cfg(target_os = "...")]` 지시자가 **아니라** `module.get_triple()`(**타깃** 트리플)을 읽습니다. 호스트 `cfg` 게이트는 `verum_codegen` 자체가 컴파일될 때 바인딩되어 크로스 빌드를 조용히 오컴파일합니다(예: Linux 바이너리에 Darwin `libSystem` 호출을 방출하거나 macOS 바이너리에 Linux `syscall` 명령어를 방출).

표준 검사 API는 `crates/verum_codegen/src/llvm/target_triple.rs`에 있습니다:

- **LLVM 모듈 술어**(`module.get_triple()`을 읽음):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`, `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`, `target_is_x86_64`, `target_supports_native_futex`, 및 `heap_floor`.
- **원시 트리플 문자열 술어**(사전 모듈 링커 및 드라이버 설정용):
  `triple_str_is_linux`, `triple_str_is_darwin`, `triple_str_is_windows`, `triple_str_is_freebsd`, `triple_str_is_bsd`, 및 `triple_str_os_family`.

### 배열 호출 결과의 저장소 {#storage-of-array-call-results}

고정 크기 결과 타입 `[T; N]`은 원소 타입과 길이를 지정합니다. 반환된 값은 선택된 생성자(producer)에 따라 리스트 저장소 또는 패킹된(packed) 숫자 저장소를 사용할 수 있습니다. 추론된 호출 바인딩과 명시적으로 타입이 지정된 호출 바인딩 모두 이 구분을 보존합니다: 시그니처만으로는 패킹된 로드를 선택하거나 결과를 연속 버퍼로 복사하지 않습니다.

네이티브 로어링은 호출을 위해 선택된 최종 실행 가능 본문을 검사합니다. 두 함수가 동일한 배열 시그니처를 가지더라도 지원되는 직선형 할당과 반환 레지스터로의 값 이동을 추적하여 리스트 결과와 패킹된 결과를 구분할 수 있습니다. 인덱싱, 인덱스 할당 및 길이 조회도 동일한 저장소 근거를 사용합니다. 선언의 소스 본문 플래그는 본문의 존재 여부만 확립할 뿐 물리적 결과 레이아웃을 확립하지 않습니다.

이 분석은 보수적입니다. 알 수 없는 생성자, 다른 호출에서 전달된 결과, 혼합된 반환 경로, 그리고 선택된 본문의 모호한 소유권은 저장소 증명을 제공하지 않습니다. 제네릭 원소 또는 길이 접근을 포함하고 분기나 루프 등 지원되지 않는 제어 흐름이 있는 함수에서 패킹되거나 알 수 없는 배열 결과가 발생하면 네이티브 컴파일이 실패합니다. 고정 배열 매개변수(이에 대한 참조 포함)와 제네릭 원소 또는 길이 접근을 결합한 함수 역시 인자 저장소가 확립될 때까지 거부됩니다. 이러한 거부는 `Unproven native array storage`를 보고하며, 성공적인 제로 결과 스텁으로 대체될 수 없습니다.

구현은 `crates/verum_vbc/src/codegen/statements.rs`와 `crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`에 있습니다. 소스 및 디코딩된 바이트코드 제어는 인덱싱, 변경 및 길이를 포함하여 리스트 및 패킹된 생성자 모두에 대해 추론되고 명시된 `Byte`, `UInt32` 및 `Float` 결과 바인딩을 포괄합니다. 일반 인터프리터 검사 또한 [엔디안 변환](/ko/docs/stdlib/intrinsics#byte-conversion-limitations) 및 [SHA-256 기지 답안 입력(known-answer input)](/ko/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)을 포괄합니다. 이러한 결과가 일반적인 호출 경계 변환이나 배포된 AOT 실행 파일을 확립하는 것은 아닙니다. 패킹된 배열을 가변 크기 리스트로 반환하는 것은 [고유한 한계를 가진 별개의 변환](/ko/docs/language/types#returning-an-array-as-a-list)으로 남아 있습니다.

### 런타임 지원 {#runtime-support}

`runtime.rs`는 다음을 생성합니다:
- CBGR 헬퍼 함수(빠른 경로는 인라인으로 오픈 코딩되고, 느린 경로는 같은 모듈 내 IR 헬퍼로 방출됨).
- `Heap.new(value)`는 힙 할당자를 사용합니다. OS 할당 헬퍼는 `verum_os_alloc`과 `verum_os_free`입니다. 두 헬퍼 모두 `platform_ir.rs`에 의해 Unix에서는 `mmap` / `munmap`을, Windows에서는 `VirtualAlloc` / `VirtualFree`를 대상으로 방출됩니다. 이 헬퍼들은 할당자의 OS 경계를 구현할 뿐 전체 실행 파일의 의존성 집합을 확립하지는 않습니다 — **[libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)**를 참조하십시오.
- 컨텍스트 스택 기본 연산(push, pop, lookup).
- 패닉 및 언와인드(unwind) 메커니즘.

### FFI 트램펄린 {#ffi-trampolines}

`ffi.rs`는 `extern "C"` 함수를 위한 트램펄린을 방출합니다:
- 인자 마샬링(Verum 타입 ↔ C 타입).
- 반환값 처리.
- 예외 변환(C errno / 반환 코드 → Verum `Result`).
- 외부로 나가는 포인터의 CBGR 보호(`&unsafe T`로 래핑됨).

### 텐서 및 SIMD {#tensor-and-simd}

`tensor_ir.rs`와 `simd.rs`는 텐서 및 SIMD 옵코드를 LLVM IR과 플랫폼 내장 함수(x86_64의 SSE / AVX / AVX-512, aarch64의 NEON, 기타 타깃의 스칼라 폴백)로 매핑합니다. 융합(fused) 타깃 형태를 갖는 텐서 연산(flash attention, layer norm, RMS norm 등)은 기본 루프에서 재구성하는 대신 타깃 내장 함수를 직접 방출할 수 있도록 끝까지 단일 VBC 연산으로 유지됩니다.

### GPU(Metal) {#gpu-metal}

`metal_ir.rs`는 `@kernel` 함수를 위한 Metal 셰이딩 언어 IR을 방출합니다.

### 인라인 어셈블리 {#inline-assembly}

`asm.rs`는 커널과 드라이버를 위해 `@cfg(target_arch = ...)` 및 `@llvm_only(...)`와 짝을 이룬 타깃별 명령어 템플릿을 사용하여 Verum의 `@asm(...)` 속성과 인라인 어셈블리 호출을 LLVM 인라인 어셈블리로 직접 로어링합니다:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

메모리 맵 I/O를 위한 비트필드 레이아웃은 `mmio.rs` 및 `interrupt.rs`와 짝을 이루어 `bitfield.rs`가 처리합니다.

## MLIR 백엔드 {#mlir-backend}

`verum_codegen::mlir`에 위치합니다. GPU 경로(`@device(gpu)` 함수 및 텐서 커널)를 담당합니다. LLVM 백엔드가 CPU AOT를 담당하고, MLIR이 GPU 타깃 계열을 관장합니다.

프로덕션 AOT 빌드(`verum build`)에서 MLIR은 엄격히 사전에(ahead of time) 실행됩니다. GPU 커널은 타깃 IR(PTX, HSACO, SPIR-V 또는 Metal AIR)로 컴파일되어 최종 실행 파일에 내장됩니다. 런타임은 커널을 ID로 조회하여 MLIR을 호출하지 않고 실행합니다.

### 다이얼렉트 스택 {#dialect-stack}

VBC는 고정된 다이얼렉트(dialect) 사다리를 따라 점진적으로 로어링됩니다:

```mermaid
flowchart TD
    VBC[["VBC TensorExtended / GPU 옵코드"]]
    VT["verum.tensor<br/><i>사용자 정의 · Verum 시맨틱스 보존</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

`passes/`의 패스가 각 로어링 단계를 구동합니다. 표준 다이얼렉트(`arith`, `cf`, `math`, `memref`)가 배관(plumbing)을 처리하며, `verum.tensor`는 `linalg`로 내려가기 전에 융합 패스가 실행될 수 있을 만큼 충분히 오래 고수준 형상(shape) 정보를 살아 있게 유지합니다.

### VBC → 다이얼렉트 매핑(선별) {#vbc-dialect-mapping-selected}

모든 텐서 연산은 기본 옵코드 `TensorExtended`(`0xFC`)를 통해 흐르며, `crates/verum_vbc/src/instruction.rs`에 정의된 2바이트째 `TensorSubOpcode`에 따라 디스패치됩니다. `TensorExtSubOpcode`의 오버플로 연산은 길이 접두사가 붙은 엔벨로프(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, 아래에서는 옵코드 접두사 `0xFC 0xFF <ext_sub_op>`로 표시)에서 예약된 이스케이프 바이트 `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF`를 사용합니다:

| VBC 서브 옵코드 (`TensorExtended`, `0xFC`) | 인코딩 | `verum.tensor` / MLIR 연산 | 타깃 로어링 |
|-------------------------------------------|--------|----------------------------|-------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | 암묵적 GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | 배치 MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | 타깃별 축약(contraction) |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | 온라인 softmax |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | 사용자 정의 | 융합 커널 |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | 사용자 정의 | 융합 커널 |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | 사용자 정의 | 융합 커널 |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | 벤더 내장 함수 |

Flash attention(`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)은 타깃까지 단일 `verum.tensor.flash_attention` 연산으로 유지됩니다. 로어링은 `linalg`에서 패턴을 재구성하는 대신 벤더 내장 함수를 직접 방출합니다.

### GPU 타깃 {#gpu-targets}

4개의 백엔드가 MLIR 파이프라인을 공유합니다. 표준 매핑은 `crates/verum_codegen/src/mlir/vbc_lowering.rs`의 `GpuTarget` 열거형이며, 아래의 모든 행은 해당 열거형의 `target_triple()` / `dialect()` / `memory_space()` 접근자를 직접 투영한 것입니다:

| 타깃 | MLIR 타깃 트리플 | 기본 다이얼렉트 | memref 메모리 공간 |
|------|------------------|-----------------|:------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (디바이스 전역)   |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`         | 1 (디바이스 전역)   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (호스트 공유)     |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (호스트 공유)     |

`GpuTarget` 표면의 두 가지 자연스러운 구분:

* **디바이스 전역 메모리**(`memory_space == 1`): CUDA + ROCm.
  이 타깃들은 별도의 디바이스 주소 공간을 가지며, memref 속성이 할당을 디바이스 전역 메모리에 고정합니다.
* **호스트 공유 메모리**(`memory_space == 0`): Vulkan + Metal.
  주소 공간 0이 기본값이며, 호스트 공유 모델 덕분에 CPU와 GPU가 명시적 복사 없이 동일한 할당에 접근할 수 있습니다. 이 축에서 잘못 분류하면 memref 속성이 조용히 오컴파일되며, 이는 `crates/verum_codegen/src/mlir/vbc_lowering.rs`의 `meta_pin_gpu_target_round_trip_unique_and_classification` 테스트로 고정되어 있습니다.

Matmul 타일 크기는 타깃별로 정적으로 선언되지 않고 감지된 디바이스 성능에 따라 MLIR GPU 로워링 중에 선택됩니다. 수치는 CUDA SM 버전, ROCm CDNA 배리언트, Vulkan 드라이버 및 Metal GPU 패밀리에 따라 달라지며 타깃당 단일 행 표로 열거할 수 없습니다.

### AOT 컴파일 {#aot-compilation}

`aot/`는 전체 패스 파이프라인을 실행하고 LLVM이 생성한 호스트 코드와 함께 링크되는 오브젝트 파일을 방출합니다. Verum 프로덕션 바이너리의 모든 GPU 커널은 런타임이 아니라 `verum build` 중에 이 방식으로 생성됩니다. 출력은 실행 파일에 내장되어 첫 커널 실행 시 런타임이 로드하는 타깃별 바이너리(PTX, HSACO, SPIR-V 또는 Metal AIR)입니다.

### 캐싱 {#caching}

컴파일된 커널 바이너리는 `(vbc_fingerprint, target, opt_level)`을 키로 캐싱되므로 증분 리빌드 시 실제로 VBC가 변경된 커널만 다시 처리합니다. 첫 빌드 커널 컴파일 비용은 프로그램 실행당이 아니라 편집당 한 번만 지불됩니다.

### JIT가 프로덕션 실행 티어가 아닌 이유 {#why-jit-is-not-a-production-execution-tier}

Verum의 두 **프로덕션** 실행 티어는 Tier 0 VBC 인터프리터와 Tier 1 AOT 컴파일 네이티브 바이너리입니다. 컴파일러에는 LLVM의 `ExecutionEngine`을 사용하는 `CompilationMode::Jit`(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`)과 MLIR의 `ExecutionEngine`을 사용하는 `CompilationMode::MlirJit`(`crates/verum_codegen/src/mlir/jit/`) 등 실험적 JIT 모드가 존재하지만, 이는 프로덕션 코드 배포가 아니라 대화형 핫 리로드와 증분 개발을 위한 것입니다.

JIT를 프로덕션 티어 목록에서 제외한 이유:

* Tier 0 인터프리터는 이미 밀리초 단위로 시작하며(입방형, HoTT, 자동 미분 옵코드를 포함한) 전체 VBC 명령어 집합을 처리합니다.
* Tier 1 AOT 경로는 전체 LLVM 최적화와 0의 웜업 지연 시간을 갖춘 네이티브 코드를 생성합니다.
* JIT를 세 번째 프로덕션 티어로 승격하면 기존 두 티어가 아직 포괄하지 못하는 프로덕션 워크로드를 해결하지도 못하면서 백엔드 검증 매트릭스(인터프리터 × JIT × AOT, 각각 고유의 CBGR 티어 로어링 보유)만 확장하게 됩니다.

실험적 JIT 진입점은 `CompilationMode::Jit` 또는 `CompilationMode::MlirJit`를 명시적으로 선택할 때만 도달 가능하며, 표준 `verum run` 및 `verum build` 흐름은 각각 Tier 0 인터프리터와 Tier 1 AOT 백엔드로 라우팅됩니다.

### GPU 바이너리 {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs`는 GPU 로워링 파이프라인이 방출한 `gpu.binary` 및 `#gpu.object` 속성에 대한 MLIR 검사 및 검증 유틸리티(`GpuBinary`, `gpu_binaries`, `outlined_modules`, `verify_emission`)를 제공하여 네이티브 링킹 전에 아웃라인된(outlined) 디바이스 모듈을 검사합니다.

## 자동 미분 로어링 {#autodiff-lowering}

자동 미분(automatic differentiation)은 컴파일러 경로와 인터프리터 경로가 분리되어 있습니다. 컴파일러의 [`@differentiable` 단계](/ko/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)는 소스 AST로부터 도함수 선언을 구축합니다. 스칼라 인터프리터 기록은 [`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs)에 구현되어 있으며, 실행된 산술 연산이 그래디언트 테이프에 연산을 기여합니다.

선별된 수치 소스 메서드는 일반 인터프리터 호출을 사용하여 [지원되는 스칼라 수신자 및 인자 경로](/ko/docs/stdlib/math#scalar-gradients-in-the-interpreter)에 대한 그래디언트 연결을 보존합니다. 이는 MLIR GPU 로어링과 별개입니다. CPU AOT, 텐서 그래디언트 및 GPU 커널 미분은 자체적인 검증이 필요하며, 스칼라 인터프리터 제어 테스트가 융합이나 네이티브 그래디언트 지원을 확립하는 것은 아닙니다.

## 링킹 {#linking}

`link.rs`는 인트리(in-tree) LLD 래퍼(`verum_llvm_sys::lld`)를 구동하고 각 플랫폼의 **libc 비의존(no-libc)** 링킹 구성을 정의합니다. 생성된 AOT 런타임의 필수 경계는 다음과 같습니다:

- **Linux**: `lld` (ELF 플레이버). libc 없음, libm 없음, libpthread 없음 — 런타임 연산은 직접 시스템 콜을 사용해야 합니다.
- **macOS**: `lld` (Mach-O 플레이버), Apple의 지원 시스템 경계인 `libSystem.B.dylib`만 링크합니다.
- **Windows**: `lld-link`, `ntdll.dll` + `kernel32.dll`만 링크합니다 — MSVC CRT 없음, UCRT 없음.
- **FreeBSD**: 직접 시스템 콜을 사용하는 `lld` (ELF 플레이버).
- **크로스 컴파일**: 모든 플랫폼별 코드 생성 결정은 호스트의 `#[cfg(target_os)]`가 아니라 `target_triple.rs`를 통해 **타깃** 트리플을 읽습니다. 이것이 보장하는 바와 아직 열려 있는 사항은 [libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)를 참조하십시오. `verum`은 sysroot나 크로스 링커를 번들링하지 **않으므로**, 최종 링크에는 별도로 설치된 타깃 자체 툴체인이 필요합니다.

컴파일러 드라이버 폴백은 아직 기본적으로 전체 libc 비의존 구성을 활성화하지 않습니다. 생성된 일부 런타임 연산 또한 libc 호출을 유지하고 있습니다. 최종 AOT 실행 파일을 감사하십시오. `NoLibcConfig`의 존재가 모든 링크가 적합하다는 증거는 아닙니다. 호스트 CLI/인터프리터는 별도의 클린 타깃 호환성 요구 사항 아래에서 libc를 사용할 수 있습니다.

LTO 옵션:
- `thin` (기본값): 빠르며 우수한 인라이닝을 제공합니다.
- `full`: 더 느리지만 최대의 모듈 간 최적화를 제공합니다.

전체 규칙 집합과 플랫폼별 링크 감사 절차(`readelf` / `otool` / `dumpbin`)는 **[libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)**를 참조하십시오.

## 디버그 정보 {#debug-information}

- Linux / macOS에서는 **DWARF**.
- Windows에서는 **PDB**.
- 소스 수준 디버깅: 변수, 타입, 표현식.
- **CBGR 헤더 인식**: 디버거가 세대와 에포크를 읽기 좋게 출력(pretty-print)할 수 있습니다.

## 아티팩트 레이아웃 {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (컴파일된 네이티브 실행 파일)
├── release/
│   └── <name>         (최적화된 네이티브 실행 파일)
└── cog-vbca/
    └── <name>.vbca    (`verum cog precompile`에서 생성된 사전 컴파일 cog 아카이브)
```

텍스트 형식의 VBC 역어셈블리(`<input>.vbc.txt`)는 모든 빌드에서 무조건
방출되지 않고 `verum build --emit-vbc`를 통해 선택적으로(opt-in) 생성됩니다.
사전 컴파일된 cog 아카이브(`.vbca`)는 모듈 간 재사용을 위해 VBC 바이트코드와
메타데이터를 함께 번들링합니다.

## 함께 보기 {#see-also}

- **[내장 함수 및 ABI 계약](/ko/docs/architecture/intrinsic-and-abi-contracts)** — VBC 내장 함수 디스패치 권한, 무 C-심(zero-C-shim) 로어링 및 ABI 계약.
- **[VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)** — 코드 생성의 입력.
- **[런타임 티어](/ko/docs/architecture/runtime-tiers)** — 각 백엔드가 실행되는 시점.
- **[libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)** — AOT OS 경계 및 링크 감사.
- **[언어 → FFI](/ko/docs/language/ffi)** — 사용자 대면 FFI 경계.
