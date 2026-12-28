---
sidebar_position: 3
title: "VBC 바이트코드"
description: "Verum 문서: VBC 바이트코드."
locale: "ko"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/ko/docs/architecture/vbc-bytecode"
---

# VBC — Verum 바이트코드 {#vbc-verum-bytecode}

VBC(Verum 바이트코드)는 Verum의 통합 중간 표현입니다. 모든 프로그램은
VBC로 로워링(lowering)되며, 여기에서 인터프리터가 이를 직접 실행하거나(Tier 0)
AOT 백엔드가 이를 LLVM IR로 로워링합니다(Tier 1). 동일한 모듈 포맷은
MLIR을 거쳐 PTX / HSACO / SPIR-V / Metal로 로워링되는 GPU 커널도 함께 운반합니다.

## 빠른 시작 {#quick-start}

간단한 루프와 분기 커널을 Tier 0(`verum run --interp`)에서 실행하거나, `verum build --emit-vbc`로 로어링된 레지스터 바이트코드를 확인해 보세요:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## 설계 목표 {#design-goals}

1. **단일 IR** — VBC는 바이트코드이자 로워링 대상입니다.
   메인 파이프라인에 별도의 MIR이 존재하지 않습니다.
2. **타입이 부여된 IR(Typed)** — 모든 값과 레지스터는 검증기가
   확인할 수 있는 타입을 가집니다.
3. **CBGR(권한 기반 세대 참조) 인식** — 세대(generation) / 에포크(epoch) / 권한(capability)
   검사가 명시적인 옵코드(`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`)로 표현되므로, 티어 결정이 백엔드까지
   그대로 유지됩니다.
4. **큐비컬(Cubical) 인식** — 경로 타입과 트랜스포트(transport)는 릴리스 빌드에서
   코드 생성기가 항등 연산으로 소거하는 옵코드를 가집니다.
5. **이식성** — 배포를 위해 직렬화할 수 있습니다(컴파일된 `.vbca` 아카이브는
   VBC + 메타데이터 + 선택적 증명 인증서를 함께 담습니다).

## 실제로 VBC 살펴보기 {#inspecting-vbc}

| 목표 | 명령 | 비고 |
|---|---|---|
| Tier 0 VBC 인터프리터에서 직접 실행 | `verum run --interp src/main.vr` | LLVM 코드 생성을 건너뛰어 1초 미만의 수정-실행 주기를 제공합니다 |
| 컴파일러의 VBC 포맷 버전과 아카이브 호환성 확인 | `verum vbc-version <ARCHIVE>` | `.vbca` 아카이브의 VBC 스키마/포맷 버전을 출력합니다 |
| 단계별 컴파일 시간 측정(VBC 로워링 포함) | `verum build --timings` | 파싱, 타입 검사, VBC 로워링 및 LLVM 코드 생성 시간을 세분화해 보여줍니다 |
| CBGR 참조 티어 승격 결정 검사 | `verum analyze --escape` | 어떤 `&T` 참조가 `Ref`에서 `RefChecked`로 승격되는지 보여줍니다 |

## 옵코드 맵 {#opcode-map}

VBC는 **기본 옵코드 249개**와 **확장 테이블 20개**에 걸쳐 **하위 옵코드 973개**를 정의합니다 (`crates/verum_vbc/src/instruction.rs`).
이 수치에는 예약된 항목도 포함됩니다.

기본 옵코드 표에서 `0x82` 바이트는 예약되어 있습니다. 캐시 슬롯만으로는 호출할 함수를 지정할 수 없습니다.

| 범위           | 계열                        | 대표 옵코드 |
|----------------|-----------------------------|-------------|
| 0x00 – 0x0F    | 로드 / 이동 / 변환          | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | 정수 산술 및 확장           | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | 부동소수점 산술 및 확장     | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | 비트 연산 + 제네릭 산술     | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | 비교                        | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | 제어 흐름                   | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | 객체 / 컬렉션               | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR 참조**               | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / 텍스트 / 타입 참조   | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | 제네릭 디스패치             | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | 패턴 매칭 및 논리           | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | 비동기 / 구조화된 동시성    | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | 컨텍스트 / 권한 / 메타      | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | 반복 / 텍스트 / 집합        | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | 예외 / 계약 / 큐비컬 / 채널 | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | 시스템 콜 / 원자적 연산 / 자동 미분 | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | 시스템 / 시간 / Mach / 동기화 | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / 텐서 / ML             | `GpuExtended` (0xF8), `GpuSync` (0xF9), `GpuMemcpy` (0xFA), `GpuAlloc` (0xFB), `TensorExtended` (0xFC), `MlExtended` (0xFD) |

옵코드 슬롯 `0xF4–0xF7` 및 `0xFE–0xFF`는 할당되지 않았습니다. 레거시
최상위 텐서 옵코드는 `TensorExtended`(`0xFC`)로 통합되어, 플랫폼 시간,
OS/런타임, Mach VM 및 동기화 확장을 위해 `0xF0–0xF3` 슬롯이 확보되었습니다.

### 확장 옵코드 테이블 {#extended-opcode-tables}

기본 접두사 옵코드는 두 번째 바이트의 하위 옵코드 테이블로 디스패치됩니다:

- **`TimeExtended` (0xF0)** — 단조 시계(monotonic), 실시간(realtime),
  원시 단조 시계(raw-monotonic), 스레드/프로세스 CPU 시계, 나노초/밀리초
  슬립(sleep) 및 `Rdtscp` (`TimeSubOpcode`, 8개 연산).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  엔트로피 및 RNG, Linux 시그널 감시, 실행 티어 질의, 백트레이스
  프레임, 환경 변수/argv, 컨텍스트 슬롯 연산 및 I/O 준비 상태
  대기(`SysSubOpcode`, 32개 연산).
- **`MachExtended` (0xF2)** — Darwin Mach VM(`VmAllocate`,
  `VmDeallocate`, `VmProtect`), Mach 세마포어, 오류 문자열 및
  `SleepUntil`(`MachSubOpcode`, 9개 연산).
- **`SyncExtended` (0xF3)** — futex wait/wake, 스핀락(spinlock),
  park/unpark, waitgroup, 원자적 RMW, 스레드/컴파일러 펜스 및
  TLS 슬롯 접근(`SyncSubOpcode`, 23개 연산).
- **`TensorExtended` (0xFC)** — `TensorSubOpcode`(행렬 곱, 배치 행렬 곱,
  합성곱, einsum, 소프트맥스, 레이어 정규화, 배치 정규화, 축소 연산,
  인덱싱, 정규식/기하 도우미 등 152개 연산)와 오버플로우 테이블
  `TensorExtSubOpcode`(`RmsNorm`, `FlashAttention`, `Fft`, `Scatter`,
  연속 뷰, 권한 훅 등 17개 연산)로 뒷받침되는 통합 텐서 명령어 네임스페이스.
- **`GpuExtended` (0xF8)** — 커널 실행, 동기화, memcpy, 스트림 및
  이벤트 관리, 디바이스 메모리 할당(`GpuSubOpcode`, 97개 연산).
- **`CubicalExtended` (0xDE)** — 경로 / 구간 / 일가성(univalence)
  (`CubicalSubOpcode`, 19개 연산): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — `VecSplat`, `VecLoad`, `VecAdd`,
  `VecFma`, `VecShuffle`, `VecReduce`, gather / scatter를 포함한
  67개의 SIMD 연산. 배리언트 개수는 `SimdSubOpcode::ALL`에 대한
  `simd_meta_count_pinned_at_sixty_seven` 회귀 테스트로 고정되어 있습니다.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — 계열별 확장 테이블.
- **`Extended` (0x1F)** — 단일 계열 네임스페이스에 속하지 않는
  일급 명령어를 위한 범용 확장 바이트(`ExtendedSubOpcode`, 109개 연산).
  와이어 포맷은 `[0x1F] [sub_op:u8] [operands...]`입니다. 하위 옵코드
  `0x00`은 상위 호환성(forward-compatibility) 앵커로 예약되어 있으며,
  인코더는 이를 방출하지 않고 디코더는 no-op으로 수용합니다.

#### 확장 피연산자 길이 접두사 {#extended-operand-length-prefix}

길이가 접두사로 붙는 계열에는 산술, FFI, 메모리, CBGR, 텐서 및
GPU 연산이 포함됩니다. 이들의 와이어 레이아웃은 다음과 같습니다:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

이 바이트 수 덕분에 구조적 디코더는 페이로드를 복사하기만 하면 될 때도
다음 명령어의 위치를 파악할 수 있습니다. 범용 `Extended` 옵코드는
하위 옵코드가 피연산자를 직접 결정하는 다른 형식을 사용합니다.

실행 시점에 각 레지스터, 정수 및 부동소수점 피연산자는 현재 함수
내부에 맞아떨어져야 합니다. 모듈에서 다른 함수가 바로 뒤따르더라도
잘린 피연산자는 시작 프로그램 카운터에서 `InvalidBytecode`를 발생시킵니다.

### 슬라이스 옵코드 (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

VBC의 슬라이스는 `reserved` 필드에 `(ptr, len, elem_size)` 메타데이터를
담는 `FatRef` 값입니다(`0 = NaN-boxed Value`, `1/2/4/8 = 원시 정수 스트라이드`,
`0x84/0x88 = 패킹된 부동소수점`). 해당하는 하위 옵코드는 다음과 같습니다:

| 하위 옵코드        | 코드  | 형식                                     | 비고 |
|--------------------|-------|------------------------------------------|------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | 배열/리스트의 하위 참조; 소스 ObjectHeader에서 스트라이드를 추론합니다. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | 구조체 내부 참조. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | 배열 원소 참조. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | 트레이트 객체 팻 포인터(fat pointer). |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | 원시 포인터를 추출합니다. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | FatRef에서 `metadata`를 읽습니다. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | 스트라이드 인식(`reserved` 반영). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | 동일하지만 경계 검사를 수행하지 않습니다. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | 스트라이드 인식 서브슬라이싱. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | 두 개의 FatRef `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | 지정된 원소 스트라이드(1, 2, 4 또는 8바이트)로 원시 포인터에서 시작하는 FatRef를 생성합니다. |

`TextSubOpcode::AsBytes`(`0x34`, `TextExtended` 0x79 하위)는 값이
NaN-boxed 작은 문자열인지 힙에 할당된 `Text`인지에 관계없이
`text.as_bytes()`의 디스패치 대상입니다. 이 연산은 `elem_size = 1`인
바이트 슬라이스 `FatRef`를 실체화하며, 반환된 참조가 안정적인 주소를
가지도록 작은 문자열의 인라인 6바이트를 새 힙 버퍼에 복사합니다.

가장 큰 테이블은 `TensorSubOpcode`(152), `ExtendedSubOpcode`(109),
`GpuSubOpcode`(97), `MathSubOpcode`(84), `MlSubOpcode`(70),
`MemSubOpcode`(67), `SimdSubOpcode`(67), `ArithSubOpcode`(64),
`CbgrSubOpcode`(60)입니다.

## 모듈 포맷 {#module-format}

VBC 모듈은 자기 서술형(self-describing) 레이아웃을 가집니다:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

모듈 바이트코드는 LZ4 및 Zstd 압축을 지원합니다. 로딩 시 디코딩된
테이블과 바이트코드를 구성하며, 이 포맷은 제로 카피(zero-copy) 역직렬화를
보장하지 않습니다.

### 아카이브 호환성 및 필드 가시성 {#archive-compatibility-and-field-visibility}

현재 VBC 바이너리 모듈 포맷은 **`2.157`**(`crates/verum_vbc/src/format.rs`의
`VERSION_MAJOR = 2`, `VERSION_MINOR = 157`)입니다. 외부 `.vbca` 아카이브
컨테이너는 자체 버전인 **`1.2`**(`crates/verum_vbc/src/archive.rs`의
`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2`)를 가지며,
가역 바이트 예측기 델타 런(delta run)을 사용하는 압축 공유 상수/타입
바이트 범위 페이지(`ArchiveFlags::SHARED_BASE`, `crates/verum_vbc/src/archive/compact.rs`를
통해 디코딩)를 추가하여 아카이브 내 모듈들이 동일한 바이트를 다시 저장하지 않고
공통 테이블 접두사를 재사용할 수 있도록 합니다.

컴파일러 메타데이터 사이드카(sidecar)는 샤딩(sharding)되고 요청 시 로드되는
**`VRMETA2`** 포맷(`b"VRMETA2\0"`, 스키마 **v51**, `crates/verum_types/src/core_metadata.rs`
및 `core_metadata_index.rs`의 `CORE_METADATA_VERSION = 51`)을 사용합니다.
64바이트 헤더는 O(1) BLAKE3 콘텐츠 해시를 노출하며, 그 뒤로 zstd로 압축된
메타데이터 디렉터리와 각 샤드의 BLAKE3 다이제스트에 대해 검증되고 첫 접근 시
지연 디코딩되는 모듈별 zstd 샤드가 이어집니다. 스키마 버전이 소비하는 컴파일러와
일치하지 않는 메타데이터 캐시는 거부되며 소스에서 다시 생성해야 합니다.

문자열 오프셋 0은 항상 빈 문자열을 식별합니다. 비어 있지 않은 이름들은
서로 다른 오프셋을 가지며, 모듈 헤더는 `module_name_offset`을 통해 자체
이름을 식별합니다. 문자열 항목들은 고유하고 연속적인 바이트 오프셋을 가집니다.
로더는 오프셋이 어떤 선언을 가리키려 했는지 추측하지 않고, 빈 문자열 항목이
누락되었거나 중복 문자열이 있거나 오프셋이 일관되지 않은 테이블을 거부합니다.
영향을 받는 아카이브는 현재 툴체인을 사용하여 소스에서 다시 빌드하십시오.
버전 헤더만 변경해서는 모호한 식별자를 복구할 수 없습니다.

VBC 2.25부터 필드 디스크립터는 cog 또는 모듈 스코프에 대한 제한을 포함하여
선언된 전체 가시성을 담습니다. VBC 2.25 이전의 모듈은 이 선언 정책 없이
디코딩되며, 기존의 거친 가시성 플래그로는 이를 재구성할 수 없으므로 누락된
정책은 알 수 없는(unknown) 상태로 남습니다. 따라서 포맷 호환성 검사를
통과하더라도 컴파일러가 요구하는 필드 접근 정책이 확립되는 것은 아닙니다.

컴파일러가 알 수 없는 아카이브 가시성 또는 선언 가시성을 보고하고 선언한
cog의 재빌드를 요청하는 경우, [`verum cog precompile`](/ko/docs/reference/cli-commands#verum-cog-precompile)을
사용해 현재 툴체인으로 해당 cog를 소스에서 다시 빌드하십시오. 재빌드를
수행하면 새 아카이브에 소스 선언의 정책이 보존되며, 아카이브의 버전 헤더를
변경하는 것만으로는 누락된 메타데이터를 채울 수 없습니다.

### 호출 가능 선언 및 환경 {#callable-declarations-and-environments}

소스 메타데이터는 호출 가능 요구사항 `F: fn(A) -> B`와 정확한 타입 등식
`where F = fn(A) -> B`를 구분합니다. 호출 가능 요구사항은 인수가 선언된
호출 계약을 만족하는지 검사할 뿐, 해당 인수의 정체성(identity)을 시그니처로
대체하지 않습니다. VBC는 유지되는 함수, 타입 및 구현 선언에서 이 구분을
보존합니다(VBC 2.64에 도입되어 2.155에서도 유지됨). 이 구분을 확립할 수
없는 구형 캐리어(carrier)는 거부되며, 이와 무관하고 모호하지 않은 선언은
더 새로운 소스 표현을 필요로 하지 않습니다.

클로저 생성은 선언된 캡처 타입, 어휘적 타입 인수 및 명시적 환경 소유권
계약을 함께 운반합니다(VBC 2.63에 추가됨). 함수 시그니처만으로는 누가
캡처를 소유하는지 확립할 수 없습니다. 인터프리터는 공유 타입 복사 트랜잭션을
통해 불변 캡처를 복사하고 호출 가능 객체의 복사에 걸쳐 결과 환경을 유지하며,
최종 소유자가 캡처를 파괴합니다. 증거가 누락되었거나 일관되지 않거나
지원되지 않으면 거부됩니다. 네이티브 및 가변 캡처 경계에 대해서는
[클로저](/ko/docs/language/functions#closures)를 참조하십시오.

### 스코프가 지정된 다형성 함수 타입 {#scoped-polymorphic-function-types}

Rank-2 타입 매개변수는 명시적 어휘 스코프를 가집니다. `N`개의 매개변수를
도입하는 바인더 아래에서 `N`보다 작은 ID는 지역 매개변수를 참조하고,
ID `N + k`는 둘러싼 스코프의 매개변수 `k`를 참조합니다. 중첩된 바인더에도
동일한 규칙이 적용됩니다. 치환은 지역적으로 전칭 양화된 매개변수를 보존하고
바인더를 건너뛸 때 자유 매개변수를 시프트하므로, 외부 타입이 지역 타입을
포획(capture)할 수 없습니다.

VBC 2.35부터 타입 태그 `0x0C`는 모듈 시그니처와 명령어 피연산자 모두에서
이 표현을 인코딩합니다. 모듈 테이블의 `0x09`와 명령어의 `0x08` 같은
이전 rank-2 태그는 이러한 스코프를 구분하지 않았기 때문에 거부됩니다.
헤더를 변경해도 누락된 구분을 복구할 수 없으므로, 일치하는 컴파일러로
cog와 표준 라이브러리 아티팩트를 소스에서 다시 빌드해야 합니다. 지원되는
다른 레거시 타입 인코딩은 기존 의미를 유지합니다.

JSON 타입 캐리어는 `ScopedRank2Function`을 사용하며, 이전의 `Rank2Function`
이름은 거부됩니다. 버전이 없는 바이너리 serde 인코딩은 두 의미를 구분할 수
없으므로 rank-2 타입에 대해 거부됩니다. 바이너리 도구는 버전이 지정된 VBC
코덱을 사용해야 합니다. 소스 사용 시그니처 봉인(seal) 또한 이 정규 타입
인코딩과 전용 해시 도메인을 사용하며, 이전 봉인은 변경된 스코프 시맨틱스를
승인할 수 없습니다.

### 소스 본문 존재 여부 {#source-body-presence}

VBC 2.24부터 함수 디스크립터는 플래그 비트 3을 사용하여 소스 선언에 본문이
있는지 기록합니다. 빈 블록은 본문으로 간주되며, 전방 선언(forward declaration)은
본문이 없는 것으로 간주됩니다. 합성 디스크립터와 구형 포맷 버전의 모듈은
이 사실을 확립하지 않습니다. 리더(reader)는 비어 있지 않은 바이트코드로부터
이를 추론하지 않습니다. 전방 선언에도 생성된 반환 명령어가 포함될 수 있기
때문입니다.

아카이브 로딩은 숫자 메서드 선택을 위해 이 정보를 보존합니다. 이는 반환
저장소, 소유권 동작 또는 정확성을 확립하지 않은 채, 선언된 소스 본문을
식별합니다. [숫자 메서드 디스패치](/ko/docs/stdlib/base#method-dispatch-surface)를
참조하십시오.

## 모듈 로드 신뢰 경계 {#module-load-trust-boundary}

`.vbc` 모듈을 로드하는 과정은 신뢰 경계를 넘습니다. 바이트가 이 프로세스
자체의 컴파일러에서 왔을 수도 있고(신뢰할 수 있음), 디스크, 네트워크 또는
공유 cog 아카이브에서 왔을 수도 있습니다(신뢰할 수 없음). 런타임은 각 호출
지점이 신뢰 가정을 명시적으로 선언할 수 있도록 **두 가지 로드 티어**를
제공합니다.

### 관대한 로드(신뢰할 수 있는 소스) {#lenient-load-trusted-source}

관대한(lenient) 티어는 구조적 디코딩과 V-LLSI "실행 가능 여부(interpretable?)"
플래그 검사만 수행하며 그 외에는 아무것도 하지 않습니다. 바이트코드가 현재
실행 중인 컴파일러에서 직접 넘어온 경우 — 예를 들어 `verum run`이 프로세스
내부에서 프로그램을 빌드하고 방금 방출된 바이트코드를 인터프리터로 바로
전달할 때 — 사용합니다. 이미 출처가 신뢰된 바이트코드에 대해 검증기를
실행하는 것은 불필요한 작업이 될 것입니다.

### 검증된 로드(신뢰할 수 없는 소스) {#validated-load-untrusted-source}

검증된(validated) 티어는 모듈 실행이 허용되기 전에 네 가지 패스를 실행합니다:

1. **구조적 디코딩** — 관대한 티어와 동일합니다.
2. **콘텐츠 해시 검증.** 헤더에는 헤더 이후의 바이트들에 대한 BLAKE3
   지문이 들어 있습니다. 로드 시점에 런타임은 이 지문을 다시 계산하여
   불일치가 있으면 거부합니다. 이는 디스크 아티팩트의 단일 비트 변조도
   포착합니다. 해시가 와이어 상의 원시 바이트를 대상으로 하므로 이 검사는
   **압축 해제 전에** 실행되며, 따라서 압축 해제 비용을 먼저 치르지
   않고도 변조를 잡아낼 수 있습니다.
3. **의존성 해시 검증.** cog 배포 의존성 그래프의 독립적인 지문(연결된
   의존성 해시들에 대한 BLAKE3)입니다. 이를 통해 빌드 캐시, 재현성
   검사기 또는 cog 리졸버가 전체 의존성 테이블을 순회하지 않고도
   `O(1)` 시간으로 두 모듈의 의존성 트리를 비교할 수 있습니다.
4. **명령어별 바이트코드 검증.** 모든 함수의 바이트코드를 순회하며
   다음을 거부합니다:
   - `Call` / `TailCall` / `CallG` / `NewClosure`에서 범위를 벗어난 함수 참조.
   - **호출 인자 개수(arity) 불일치** — 모든 호출 지점의 인수 개수는
     대상의 선언된 매개변수 개수와 일치해야 합니다.
   - 함수의 선언된 레지스터 파일 크기를 넘어서는 레지스터 참조.
   - 함수의 바이트코드 영역 밖으로 벗어나거나 다른 명령어의 피연산자
     스트림 중간에 떨어지는 분기 오프셋(`Jmp` / `JmpIf` / `JmpNot` /
     `JmpCmp` / `Switch` / `TryBegin`).
   - 범위를 벗어난 상수 풀, 문자열 테이블 또는 타입 테이블 참조.
   - 스트림 중간의 디코더 실패(인코딩된 명령어 시퀀스에 비해 함수의
     바이트코드 바이트 수가 너무 작은 경우).

검증기가 여러 결함을 발견하면 진단은 개수만 요약하는 대신 번호가 매겨진
목록으로 렌더링되어 전체 포렌식 세부 정보를 제공합니다.

디스크에서 로드된 아카이브, cog 레지스트리에서 가져온 모듈, 커맨드 라인으로
전달된 파일, 네트워크로 로드된 바이트코드 또는 IPC로 공유된 모듈 등 현재
프로세스의 컴파일러 이외의 출처에서 바이트코드가 오는 경우 언제나 검증된
티어를 사용하십시오. 비용은 전체 바이트에 대해 `O(N)`(해시) + 명령어 수에
대해 `O(M)`이며 로드 시 한 번만 지불됩니다. 실행 시점에는 활성 함수에 대해
각 피연산자를 검사합니다.

### 인코딩 계층 방어 {#encoding-layer-defenses}

위의 4패스 검증된 로드는 이미 디코딩된 바이트를 대상으로 동작합니다.
추가 방어는 한 계층 아래, 즉 바이트 디코더와 아카이브 리더 자체에
위치합니다:

#### 전체 폭 가변 길이 정수 {#full-width-variable-length-integers}

부호 없는 VBC 정수는 최대 10바이트를 사용합니다. 처음 9바이트 각각은 7개의
페이로드 비트를 제공합니다. 10번째 바이트가 존재하는 경우 유일하게 합법적인
값은 `0x00`과 `0x01`입니다. 더 큰 페이로드는 64비트를 초과하며, 연속 비트가
있다면 11번째 바이트가 필요할 것입니다. 9개의 `0xff` 바이트 뒤에 `0x01`이
오면 `u64::MAX`를 인코딩합니다. 명령어가 ZigZag 부호 있는 정수를 요구할
때 동일한 바이트들은 `i64::MIN`을 인코딩합니다.

아카이브와 인터프리터는 이 폭 규칙을 강제합니다. 짧은 값은 여전히 더 긴
인코딩을 가질 수 있습니다(예를 들어 `00`과 `80 00` 모두 0으로 디코딩됩니다).
고유한 바이트 표현이 필요한 시스템은 인코더의 최단 형식을 사용해야 합니다.

#### 적대적 크기 할당 가드 {#hostile-size-allocation-guards}

바이트코드 피연산자로부터 할당 `Layout`을 구성하는 인터프리터 디스패치
핸들러(`ffi_extended.rs`의 `CbgrAlloc`; `gpu.rs`의 `GpuAlloc`,
`MallocManaged`, `GpuMemAlloc`, `Free`)는 패닉을 일으키거나 조용히 더 작은
레이아웃으로 축소하지 않고 `isize::MAX` 근처의 적대적 크기를 처리합니다:

- **할당 경로**는 레이아웃 실패 시 널 포인터를 반환합니다(표준 할당 실패 계약).
- **할당 해제 경로**는 일치하지 않는 레이아웃으로 `dealloc`을 호출하는
  것을 거부하며, 레이아웃 재구성에 실패하더라도 안전하게 폴백합니다.

#### 아카이브 메모리 증폭 한계 {#archive-memory-amplification-bounds}

디스크 상의 컴파일된 `.vbca` 아카이브는 모듈 항목들의 디렉터리이며,
헤더는 `module_count`를, 각 인덱스 항목은 `name_len`, `dep_count`,
`data_size`를 선언합니다. 상한이 없다면 공격자가 제어하는 이러한 크기로 인해
페이로드를 읽기도 전에 32바이트짜리 적대적 헤더가 수 테라바이트 규모의
할당 요청으로 증폭될 수 있습니다.

[`verum cog precompile`](/ko/docs/reference/cli-commands#verum-cog-precompile)은
컴파일된 `.vbca` 아카이브를 생성합니다.
[`verum package publish`](/ko/docs/tooling/cog-packages#source-archive)는
별도의 게시 포맷을 사용하여 압축된 소스 타르볼을 전송합니다.

역직렬화기는 **어떤 할당도 수행하기 전에** 아키텍처 상한을 강제합니다
(`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — `u32::MAX`를 주장하는 헤더를
  포함하여 이 모듈 개수를 초과하는 아카이브는 헤더 게이트에서 거부됩니다.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — 모듈 이름은 점으로 구분된
  경로이며, 16 KB는 약 1,000개의 세그먼트를 수용합니다.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — 비현실적인 모듈별 의존성
  개수를 거부합니다.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — 1 GB를 초과하는 단일 모듈
  바이트코드는 거부됩니다.

각 거부 오류는 즉각적인 분류를 위해 위반한 필드 이름을 명시합니다.

#### 모듈 테이블 메모리 증폭 한계 {#module-table-memory-amplification-bounds}

모듈별 역직렬화기는 한 계층 아래에서도 동일한 유형의 방어를 강제합니다
(`crates/verum_vbc/src/deserialize.rs`): 모듈 헤더는 네 개의 `*_count`
필드 — `type_table_count`, `function_table_count`, `constant_pool_count`,
`specialization_table_count` — 를 선언하며, 각 필드는 테이블 버퍼가
할당되기 전에 **`1 048 576`**(`MAX_*_ENTRIES = 1 << 20`)으로 제한됩니다.
위반 시 타입이 지정된 `TableTooLarge { field, count, max }` 오류가 반환됩니다.

#### 디스크립터 수준 메모리 증폭 한계 {#descriptor-level-memory-amplification-bounds}

각 타입, 함수 및 특수화 디스크립터는 디스크립터별 컬렉션이 할당되기 전에
상한이 적용되는 varint 인코딩 개수를 가집니다:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — 프런트엔드 재귀
  상한과 일치합니다.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

중첩된 매개변수별, 배리언트별 및 type-ref별 개수는 더 엄격한 상한을 가집니다:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — 타입 매개변수의
  프로토콜 바운드(`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — 배리언트별 구조체
  필드(`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — 제네릭 인스턴스화
  인자 개수(`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — 함수 타입 시그니처
  매개변수 개수.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — 함수 타입 컨텍스트
  목록(`using [Logger, Database, …]`).

#### 바이트코드 섹션 한계 {#bytecode-section-bounds}

압축된 바이트코드 섹션은 압축 해제 할당 전에 `uncompressed_size`를
제한합니다:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — 압축 해제 버퍼를
  예약하기 전에 부풀려진 길이 헤더를 거부합니다.

크기가 0인 바이트코드 섹션은 진입 시 거부되며, 섹션 오프셋 산술은
전반적으로 검사된 덧셈(checked addition)을 사용합니다.

### 구현 표면(Rust) {#implementation-surface-rust}

신뢰 경계는 `verum_vbc` 크레이트에서 관대한/검증된 쌍(`deserialize_module` /
`deserialize_module_validated` 및 `Interpreter::try_new` / `try_new_validated`)으로
노출되며, `VbcArchive::load_module`은 무조건
`deserialize_archive_member_validated`를 호출합니다. 검증 실패는
`InterpreterError::ValidationFailed { module_name, reason }`으로 나타나며,
여기서 `reason`은 렌더링된 결함 목록을 담습니다.

### 코드 생성 시점 검증 {#codegen-time-validation}

로드 시점 검증 외에도, 코드 생성 파이프라인은 새로 빌드된 모든 모듈을
호출자에게 반환하기 전에 동일한 구조적 검증기를 실행합니다. 게이트는
`CodegenConfig.validate`이며 기본값은 `true`이므로 프로덕션 빌드는 항상
안전망을 갖춥니다:

| 필드 | 기본값 | 역할 |
|------|--------|------|
| `validate` | `true` | `build_module()`이 누적된 코드 생성 상태로부터 최종 `VbcModule`을 구성한 후, `finalize_module`이 `validate::validate_module(&module)`(엄격 모드)을 호출합니다. 검증기 실패는 메시지에 모듈 이름과 기본 진단이 포함된 `CodegenError::internal`로 나타납니다. |

호출자가 이미 상위 단계에서 검증을 마친 경우(예: 이전에 검증된 모듈을
재사용하는 증분 재빌드)에만 `config.validate = false`로 끌 수 있습니다.
검증기는 `O(module-size)` 시간에 실행됩니다.

## 인터프리터 {#interpreter}

바이트코드 인터프리터(`verum_vbc::interpreter`)는
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` 아래의
**89개 핸들러 파일**(`mod.rs`를 포함한 75개의 최상위 파일과
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/`,
`scalar_run/`에 걸쳐 중첩된 14개 파일)로 나뉜 테이블을 통해 계열별로
디스패치합니다:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / 티어 검사 및
  `CbgrExtended` (`0x78`).
- `cubical.rs` — `0xDE` 하위 연산(AOT 코드 생성 시 소거되며,
  인터프리터 / REPL에서는 직접 실행됨).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — `0xF0–0xF3` 타이밍, OS/런타임, Mach VM 및
  동기화 하위 옵코드.
- `tensor_extended.rs` — `0xFC` 통합 텐서 하위 옵코드(`TensorSubOpcode`
  및 `TensorExtSubOpcode`).
- `ml_extended.rs` — `0xFD` ML 하위 옵코드.
- `gpu.rs` — `0xF8–0xFB` GPU 디스패치(인터프리터에서 CPU 시뮬레이터를
  통해 실행됨).
- `method_dispatch.rs` + `object_dispatch.rs` — 프로토콜 및 객체
  메서드 해석.
- `async_nursery.rs` + `async_runtime.rs` — `0xA0–0xAF` 구조화된 동시성.
- `context.rs` + `ctx_runtime.rs` — `0xB0–0xB7` 권한 및 컨텍스트 스택.
- `meta.rs` — `0xB8–0xBB` 컴파일 타임 리플렉션 및 인용(quoting).
- 나머지 계열별 핸들러들은 정수/부동소수점/제네릭 산술, 비트 연산,
  비교, 제어 흐름, 호출, 타입 지정 복사/유지, 컬렉션(`list_storage.rs`,
  `deque_storage.rs`, `text_storage.rs`), 이터레이터, 제너레이터, 예외,
  파일/네트워크/프로세스/stdio/env/path 런타임 브리지 및 SIMD를 다룹니다.

실행 상태는 `interpreter::state` — 레지스터 파일, 호출 스택, CBGR 힙
및 컨텍스트 스택 — 에 위치합니다.

## AOT 로워링 {#aot-lowering}

`verum_codegen::llvm::vbc_lowering`은 VBC를 순회하며 동등한 LLVM IR을
방출합니다. 티어 인식 CBGR 로워링은 참조의 옵코드(`Ref` vs `RefChecked`
vs `RefUnsafe`)를 기반으로 `verum_vbc::types::CbgrTier`(`Tier0` / `Tier1` /
`Tier2`)를 `RefTier`(`Tier0` / `Tier1` / `Tier2`)에 매핑합니다. 큐비컬
옵코드는 항등 연산 / 패스스루(증명 소거)로 로워링됩니다.

배열 호출 바인딩은 물리적 저장소가 확립될 때까지 제네릭 원소 접근을
유지합니다. LLVM 로워링은 선언된 배열 형태나 소스 본문 플래그가 아니라
선택된 실행 가능 프로듀서(producer)로부터 해당 저장소를 도출합니다.
그 제한된 분석은 리스트 결과와 패킹된 결과를 구분하며, 지원되지 않는
매개변수 또는 제어 흐름 사례를 거부합니다. 자세한 내용은
[배열 호출 결과의 저장소](/ko/docs/architecture/codegen#storage-of-array-call-results)를
참조하십시오.

## GPU 로워링 {#gpu-lowering}

`@device(gpu)` 함수는 LLVM 대신 `verum_codegen::mlir`을 경유합니다 —
`BatchMatmul`, `Conv`, `FlashAttention` 같은 `TensorExtended`(`0xFC`)
연산은 `verum.tensor` → `linalg` → `gpu` 방언(dialect) → PTX / HSACO /
SPIR-V / Metal로 로워링됩니다. **[코드 생성 → MLIR 백엔드](/ko/docs/architecture/codegen#mlir-backend)**를
참조하십시오.

## 증명 운반 코드 {#proof-carrying-code}

`@verify(certified)`가 설정되면 VBC는 증명 인증서를 포함합니다:

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

다운스트림 소비자는 인증서를 신뢰하고 검증을 건너뛰거나, `verum_proof`를
통해 오프라인으로 증명을 재검사하거나, 새로운 솔버 실행으로 재검증할 수
있습니다.

## 검사 {#inspection}

빌드의 일부로 사람이 읽을 수 있는 VBC 덤프를 생성합니다:

```bash
verum build --emit-vbc
```

덤프 파일은 입력 파일 옆에 `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`)로 기록됩니다. 단계별 세부 내역을
보려면 `--timings`를 추가하십시오.

## 참고 항목 {#see-also}

- **[컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)**
  — VBC는 Phase 5에서 방출됩니다.
- **[코드 생성](/ko/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[런타임 티어](/ko/docs/architecture/runtime-tiers)** — Tier 0
  인터프리테이션 vs Tier 1 AOT.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — 0x70–0x77(및 타입 참조 0x7A–0x7D) 옵코드 상세 설명.
