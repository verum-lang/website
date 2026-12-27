---
sidebar_position: 20
title: "내장 함수, 값 복사 및 ABI 계약"
description: "VBC 내장 함수 디스패치, 반환 참조, 값 복사, FFI 바이트 버퍼, 크로스 타깃 로어링 및 유계 스택 순회를 규율하는 컴파일러와 런타임 불변식입니다."
locale: "ko"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/ko/docs/architecture/intrinsic-and-abi-contracts"
---

# 내장 함수, 값 복사 및 ABI 계약 {#intrinsic-value-copy-abi-contracts}

Verum은 모든 프로그램을 단일 중간 표현인 [VBC(Verum 바이트코드)](/ko/docs/architecture/vbc-bytecode)를 통해 실행하며, 이는 Tier 0 인터프리터와 Tier 1 LLVM AOT 백엔드가 공통으로 소비합니다. 두 티어가 숨겨진 런타임 심(shim) 없이 동일한 의미를 관찰해야 하므로, 언어 선언, VBC 옵코드(opcode), 메모리 레이아웃, 외부 ABI 사이의 경계는 다음 여섯 가지 엄격한 아키텍처 계약으로 규율됩니다.

1. **VBC 우선 내장 함수 디스패치(VBC-First Intrinsic Dispatch)** — 단일 레지스트리가 프리미티브 정체성을 소유하며, 어떤 티어에도 프로젝트에서 직접 작성한 C/C++ 중간 계층이 존재하지 않습니다.
2. **유계 순회 및 스택 확장 금지 원칙(Bounded Traversal & No-Stack-Growing Law)** — 컴파일러와 런타임 패스는 일반 OS 스레드 스택 위에서 명시적 유계 작업 목록(worklist)을 사용합니다.
3. **반환 참조 계약(`&T`)** — 실제로 선택된 네이티브 생성자와 호출 지점 영수증(receipt)이 레지스터가 주소를 담는지 아니면 미리 적재된 값을 담는지를 결정합니다.
4. **값 복사 계약(Value-Copy Contract)** — `CloneTyped`는 일곱 가지 구문적 복사 경계 전반에서 해석된 선언에 따라 소유된 저장소를 복사합니다.
5. **FFI 바이트 버퍼 계약(FFI Byte-Buffer Contract)** — 패킹된 `[Byte; N]` 버퍼, 예약 보폭(reserved-stride) `FatRef<T>` 슬라이스, 타깃 인지형 `sockaddr` 레이아웃이 C ABI를 안전하게 통과합니다.
6. **크로스 타깃 로어링 불변식(Cross-Target Lowering Invariant)** — 플랫폼별 모든 코드 생성 결정은 컴파일러 호스트의 OS나 아키텍처가 아니라 LLVM 모듈의 타깃 트리플(target triple)을 읽습니다.

```mermaid
flowchart LR
    Src["Verum 소스 (.vr)"] --> VBC["VBC 바이트코드 + TypeRef"]
    Reg["내장 함수 레지스트리<br/>(verum_vbc::intrinsics)"] -. "정체성 및 인자 수(arity)" .-> VBC
    VBC --> T0["Tier 0: VBC 인터프리터<br/>직접 옵코드 핸들러"]
    VBC --> T1["Tier 1: LLVM AOT 로어링<br/>target_triple.rs + 네이티브 영수증"]
    T0 --> OS["문서화된 OS ABI<br/>(시스템 콜 / libSystem / Win32)"]
    T1 --> OS
```

---

## 빠른 시작 {#quick-start}

실행 가능한 코드 조각으로 레코드 경계를 넘는 대여 필드 읽기와 명시적 값 복사를 검증해 봅니다:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. VBC 우선 내장 함수 디스패치 계약 {#vbc-intrinsic-dispatch}

### 멘탈 모델 {#mental-model}

언어 및 표준 라이브러리 프리미티브는 **VBC 내장 함수(VBC intrinsics)**입니다. 내장 함수 레지스트리(`crates/verum_vbc/src/intrinsics/`)는 각 연산의 정규 정체성과 인자 수(arity)를 소유합니다. Tier 0 인터프리터는 해당 VBC 명령어를 직접 실행하며, Tier 1 백엔드는 동일한 VBC 명령어를 타깃 머신 명령어나 LLVM IR로 로어링합니다.

:::caution{title="직접 작성한 C/C++ 중간 계층 금지"}
어떤 실행 티어도 프로젝트에서 직접 작성한 C 또는 C++ 코드를 호출하거나, C 심을 비트코드나 정적 아카이브로 컴파일하거나, 불투명한 호스트 Rust 단축 경로로 대체하여 Verum 프리미티브를 구현할 수 없습니다. LLVM, LLD, TableGen에 대한 컴파일러 호스트 바인딩과 플랫폼 경계의 문서화된 OS ABI([libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture) 참조)는 Verum 연산 로어링과 구별됩니다.
:::

표준 라이브러리는 두 가지 적법한 형식으로 내장 함수를 선언합니다.

```verum
// 형식 1: @intrinsic(...) 호출 형식을 사용하는 본문 보유 래퍼
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// 형식 2: LLVM 정규 내장 함수 이름을 지닌 본문 없는 선언
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### 본문 `@intrinsic` 대 테이블 권한 {#body-intrinsic-vs-table-authority}

본문이 단일 `@intrinsic("...", args)` 호출로 이루어진 모든 공개 표준 라이브러리 함수는 `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`)에 중복으로 사전 등록해서는 **안 됩니다**.

- 소스 본문의 `@intrinsic(...)` 호출이 단일 디스패치 권한을 가집니다.
- 사전 등록 테이블은 대응하는 Verum 본문이 없는 본문 미보유 메서드 별칭(예: `Duration`, `Instant`, `Stopwatch`, `PerfCounter`, `DeadlineTimer` 런타임 메서드)만을 위해 예약됩니다.
- 호출 가능 개체의 정체성은 `intrinsic_name`에서 오며, 실행 가능한 소스 소유권은 `has_source_body`에서 옵니다. 직접 호출과 일급 함수 값을 통한 호출 모두 동일한 정체성, 인자 수, 권한(capability) 검사를 유지합니다.
- 네이티브 구현은 정규 레지스트리 정체성과 검증된 ABI를 통해서만 엄격하게 바인딩됩니다. 일치하는 심볼 이름만으로는 내장 함수 바인딩이 부여되지 않으며, 지원되지 않는 내장 함수 선언은 기본 `Unit` 값을 임의로 만들어 내는 대신 명시적으로 실패합니다.

### LLVM 정규 별칭 요구사항 {#llvm-canonical-alias-requirement}

`core/`에 있는 모든 본문 없는 `@intrinsic("llvm.<name>.<width>")` 선언은 `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`에 대응하는 별칭을 가져야 합니다. 해당 매핑이 없으면 호출 로어링이 선언을 가로채지 못해 `Unit`을 반환하는 빈 본문 없는 호출로 폴스루(fall through)됩니다.

| LLVM 정규 어트리뷰트 | 정규 레지스트리 항목 |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### 호출 지점 인자 수 규율 {#call-site-arity-discipline}

모든 `@intrinsic("...", args)` 호출 지점은 레지스트리 항목의 `param_count`와 같은 개수의 인자를 전달해야 합니다. 예를 들어 2피연산자 회전(`rotl`, `rotr`)은 `@intrinsic("rotate_left", x, n)` 및 `@intrinsic("rotate_right", x, n)`으로 디스패치하고, 3피연산자 퍼널 시프트(funnel shift, `fshl`, `fshr`)는 세 피연산자를 모두 전달합니다(`@intrinsic("fshl", a, b, c)`). 암묵적인 0 레지스터 패딩이나 피연산자 절단은 금지됩니다.

### `static mut` 백킹 셀 아키텍처 {#static-mut-backing-cell-architecture}

일반 `static` 선언은 프로그램 수명 동안 하나의 안정적인 백킹 셀(backing cell)을 소유하며, `@thread_local static`은 네이티브 OS 스레드마다 하나의 안정적인 백킹 셀을 소유합니다. 이름 있는 static의 원시 주소를 취하는 연산은 레지스터로 인코딩된 참조 비트 패턴을 임의로 생성하는 대신 셀 주소 옵코드로 직접 로어링됩니다.

- `MemSubOpcode::StaticMutAddr` (`0x40`) — 대상 레지스터와 16비트 재배치 선언 슬롯을 인코딩합니다.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — 더 넓은 평탄(flat) 할당을 위해 인라인 바이트 너비를 추가합니다.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // 안정적인 백킹 셀을 가리키는 StaticMutAddr (0x40)로 로어링됩니다.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

두 실행 티어는 동일한 저장소 불변식을 유지합니다.

- 관리되는 로드, 대입, 빌린 참조(`StaticSlotRef`), 원시 포인터 캐스팅 모두 선언된 너비로 정렬된 완전히 동일한 백킹 셀을 관찰하며, 좁은 부호 있는 정수, `Bool` 바이트 인코딩, IEEE `Float32`/`Float64` 비트 패턴을 보존합니다.
- 프로그램 시작 시 런타임 초기화 이후 선언 순서대로 static 생성자를 실행하며, 각 네이티브 스레드는 첫 진입 시 자체 `@thread_local` 초기화자를 지연 실행합니다. 완료된 초기화자는 재진입 시 값을 유지하며, 실패한 초기화자는 스택 풀기(unwinding) 이후 재시도할 수 있습니다.
- 별도의 인터프리터 인스턴스는 독립적인 static 셀을 소유합니다.

### CBGR(권한 기반 세대 참조) 태깅 및 3티어 디스패치 {#cbgr-reference-tagging-three-tier-dispatch}

Verum의 [3티어 참조 모델](/ko/docs/architecture/cbgr-internals)은 이스케이프 분석과 안전성 증명 보장에 따라 대여(borrow)를 로어링합니다.

| 티어 | 구문 | 목표 오버헤드 | 강제 방식 |
|---|---|---|---|
| Tier 0 | `&T`, `&mut T` | `< 15 ns` | 런타임 세대 + 에포크 + 권한 검사 |
| Tier 1 | `&checked T`, `&checked mut T` | `0 ns` | 컴파일러가 증명한 이스케이프 안전성 |
| Tier 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | 명시적 `unsafe` 증명 의무 |

Tier 0에서 인터프리터는 철회 가능한 힙 슬롯 투영(`RefField`, `RefFieldNamed`, `RefListElement`) 외에 세 가지 구별되는 런타임 형태로 참조를 표현합니다.

1. **구별된 CBGR 레지스터 참조(`Value::cbgr_regref`)** — 프레임 레지스터 대여(`&x`)에 대해 방출됩니다. `TAG_UNIT` (`0x3`) 내부에 패킹되며 페이로드 비트 47은 구별 마커, 비트 46은 가변성, 비트 24–45는 22비트 세대 카운터, 비트 0–23은 24비트 절대 레지스터 인덱스로 사용됩니다(`crates/verum_vbc/src/value.rs`). 비트 47이 설정된 `TAG_UNIT`은 `TAG_INTEGER` 및 `Value::unit()`(페이로드 0)과 완전히 서로소이므로, 부호나 크기에 관계없이 어떤 사용자 정수도 레지스터 참조와 충돌하거나 이를 위조할 수 없습니다. 모든 조회는 활성 레지스터 프레임 경계(`registers.is_live_slot`)와 세대 동등성을 모두 검증합니다(`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **힙 내부 포인터 / 슬롯 투영** — 레코드 필드나 컨테이너 원소를 빌릴 때(`&record.field`, `&xs[i]`) 방출됩니다. 관리되는 필드 투영은 정확한 소유자, 필드 범위, 세대, 에포크, 권한을 기록한 철회 가능한 힙 티켓을 발급하며, 소유자를 해제하면 미결 티켓이 모두 즉시 철회됩니다.
3. **`ThinRef<T>`** — 16바이트 힙/CBGR 구조체(`ptr`, `generation`, `epoch_and_caps`)입니다.

모든 인터프리터 언랩 지점(`resolve_arg_value`, 메서드 디스패치, 인덱싱)은 빌린 스칼라, 빌린 필드, 빌린 슬라이스 원소가 동일하게 동작하도록 모든 참조 형태를 대칭적으로 처리해야 합니다.

### 정규 슬라이스 키 및 표현 대칭성 {#canonical-slice-keys-representation-symmetry}

함께 동작하는 두 가지 디스패치 불변식이 티어 간 분기를 방지합니다.

- **정규 슬라이스 디스패치 키(`Slice`)**: `core/collections/slice.vr`의 `implement<T> [T]`는 모든 슬라이스 메서드를 `Slice` 접두사(`Slice.len`, `Slice.is_empty`, `Slice.iter`, …) 아래에 등록합니다. VBC 코드 생성, Tier 0 디스패치, Tier 1 `lower_call_method` 등 모든 메서드 해석 계층은 고정 배열 `[T; N]`을 별개로 유지하면서 `[T]`, `&[T]`, `&mut [T]`, `&checked [T]`, `&unsafe [T]`를 `Slice`로 정규화합니다. 도달 가능성 분석 역시 슬라이스가 `New`/`NewG`가 아닌 `RefSlice`로 생성되더라도 `Slice.*` 메서드를 보존합니다.
- **생성자–메서드 레이아웃 소유권**: 표준 라이브러리 타입에 대해 사용자 지정 힙 레이아웃을 대체하는 모든 런타임 가로채기(intercept)는 단일 술어(`WellKnownType::has_builtin_constructor_intercept`) 아래에서 생성과 메서드 읽기를 **모두** 소유하거나, 둘 다 소유하지 않아야 합니다. `Channel<T>`와 `Once` 같은 타입은 모든 연산을 포괄하는 통합 레이아웃 가로채기가 없을 때 선언된 표준 라이브러리 본문을 처음부터 끝까지 실행합니다.

---

## 2. 유계 순회 및 스택 확장 금지 원칙 {#bounded-traversal}

재귀적 AST, 중첩된 제네릭 인스턴스화, 순환 타입 정의, 깊은 값 그래프는 결코 호스트 호출 스택 오버플로를 유발할 위험을 만들어서는 안 됩니다.

:::warning{title="스택 확장 우회 기법 금지"}
`stacker`, 동적 스택 전환, 분할 스택(segmented stack), OS 스레드 스택 크기 상향은 컴파일러, 사전 컴파일러(precompiler), 런타임 전역에서 금지됩니다. 재귀적 호스트 스택 증폭은 명시적 힙 기반 작업 큐와 구조적으로 유계인 연산으로 대체해야 합니다.
:::

모든 재귀적 도메인은 다음 세 가지 규칙을 따릅니다.

1. **명시적 반복 작업 목록**: 타입 단일화(unification), 값 복사 계획(`copy_plan`), CFG 데이터흐름 분석, 직렬화는 네이티브 호출 스택에서 재귀 호출하는 대신 명시적 유계 스택이나 큐를 순회합니다.
2. **유한 자원 예산**: 모든 유계 패스는 명시적 상한을 정의하며, 예산이 소진되면 미정의 동작이나 스택 폴트(fault)가 아니라 깔끔한 진단 메시지나 보수적 폴백(fallback)을 생성합니다.
3. **일반 스택 검증**: 깊게 중첩된 유효 입력과 자원 한계 거부 경로 모두 기본 OS 스레드 스택(독립형 `verum_stdlib_precompiler` 워커 스레드 포함)에서 테스트됩니다.

| 서브시스템 | 유계 자료구조 | 명시적 한계 | 소진 시 동작 |
|---|---|---|---|
| 타입 기반 값 복사(`verum_vbc::copy_plan`) | 명시적 작업 스택 + 트랜잭션 원장 | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (페이로드/백킹) | 결정론적 `CopyFailure::WorkLimit` 또는 `AllocationLimit` + 전체 롤백 |
| 네이티브 방출 영수증(`verum_codegen`) | 컴파일당 컴팩트 지점/본문 테이블 | `131,072`개 지점, `524,288`개 인자 워드, 지점당 `1,024`개 인자, 본문당 `262,144`개 명령어 | 증거를 안전하게 폐기하고 보수적으로 폴백 |
| 네이티브 투영 분석(`verum_codegen`) | 정렬된 CFG 작업 목록 + 사전 할당 심볼릭 트리 | `512`개 심볼릭 노드(깊이 `16`), `4,096`개 활성 팩트 노드, `256`개 레지스터, `64`개 신규 객체, `64`개 대기 CFG 상태, 본문당 `16,384`개 명령어, `32`개 활성 재귀 본문, 총 `2,000,000`개 명령어 | `Unknown` 반환(추측성 로드 방출 안 함) |

---

## 3. 반환 참조 계약(`&T`) {#returned-reference-contract}

### 멘탈 모델 {#mental-model-1}

수신자(receiver)가 소유한 저장소 내부로의 참조를 반환하는 표준 접근자를 생각해 봅시다.

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

런타임에 표면 타입 `&Text`만으로는 Tier 1 네이티브 백엔드가 호출자의 대상 레지스터에 어떤 물리적 64비트 워드가 들어 있는지 알 수 없습니다.

- **슬롯 주소(ADDRESS) 규약**: 레지스터가 `Text` 핸들을 담은 저장소 슬롯의 주소를 보관합니다. 필드 리더나 메서드 소비자는 레이아웃을 적용하기 전에 한 번의 로드를 수행해야 하는 반면, `*r`이나 `r`을 그대로 반환하는 경우에는 해당 주소를 직접 소비합니다.
- **사전 적재 값(VALUE) 규약**: 레지스터가 이미 적재된 원소 값(`InteriorReference::LoadedElement`로 태깅됨)을 보관합니다. 필드 리더는 해당 값에서 직접 읽으며, 여기서 추가 로드를 수행하면 사용자 데이터를 포인터로 역참조하게 됩니다.

### 네 가지 네이티브 생성자 {#the-four-native-producers}

구문만으로는 대여에 대해 방출되는 VBC 옵코드를 유일하게 결정하지 못하므로, 계약은 VBC 명령어별로 참조 생성자를 분류합니다.

| 소스 형식 | VBC 명령어 | Tier 0 레지스터 표현 | Tier 1 네이티브 표현 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | 철회 가능한 힙 슬롯 티켓 | 슬롯 **ADDRESS** |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | 관리되는 슬롯 또는 외부 ABI 바이트 **ADDRESS** | 필드 **ADDRESS** |
| `&self.items[i]` (공유) | `CbgrExtended::RefListElement` (`0x0B`, access `1`) | 검사된 철회 가능 원소 참조 | 사전 적재된 원소 **VALUE** (`LoadedElement`) |
| `&mut self.items[i]` (쓰기 가능) | `CbgrExtended::RefListElement` (`0x0B`, access `2`) | 검사된 쓰기 가능 원소 참조 | 저장소 **ADDRESS** + 물리적 원소 너비 |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | 사전 적재된 원소 **VALUE** | 저장소 **ADDRESS** |

:::note{title="DerefValue가 티어별로 다른 이유"}
`DerefValue` (`0x1E`)는 불변 원시 포인터가 (인라인 C 레이아웃 레코드 배열이 아니라) 단일 Verum `Value` 슬롯을 가리킨다는 것을 나타냅니다. Tier 0에서는 일반 `Deref`가 정수 태깅된 주소와 정수 값을 구별할 수 없으므로 `DerefValue`가 생성자 시점에 로드를 수행합니다. Tier 1에서는 `Deref`가 이미 원시 주소를 통해 로드를 수행하므로 `DerefValue`가 주소를 유지하여 이중 역참조를 방지합니다. 가변 대여(`&mut *p`)는 쓰기가 백킹 저장소에 도달하도록 두 티어 모두에서 항상 주소를 유지합니다.
:::

### 선언된 `&T`만으로는 권한이 되지 않는 이유 {#why-declared-t-alone-is-not-authority}

네이티브 로어링은 로드 방출 여부를 결정하기 위해 선언된 `&T` 시그니처나 심지어 고립된 VBC 본문 읽기에도 의존할 수 없습니다.

1. **동일한 표기, 서로 다른 운반체**: `SliceIter.next` (`RefListElement`)와 원시 포인터 반복자(`RefRawAddr` / `0x0D`)는 모두 `-> Maybe<&T>`로 선언되지만 정반대의 페이로드 워드를 운반할 수 있습니다.
2. **래핑된 참조(`Maybe<&T>`)**: 참조가 합(sum) 페이로드 내부(`GetVariantData` / `GetVariantDataRef`)에서 반환 경계를 넘을 때, 추출 권한은 정확한 합 소유자, 배리언트 태그, 필드로 범위가 제한되어야 합니다. `Result<&T, E>`에 무조건적인 언래핑을 적용하면 (마찬가지로 필드 0을 점유하는) `Err`가 손상되고, `Maybe<&mut T>`를 언래핑하면 쓰기 관통(write-through) 저장소를 잃게 됩니다.
3. **런타임 대체로 인한 VBC 본문 가정 무효화**: 네이티브 로어링이 호출을 소스 VBC 본문 대신 내장 함수나 런타임 헬퍼로 리다이렉트하면, 실행되지 않는 VBC 본문을 읽는 것만으로는 스칼라 결과에 대해 슬롯 주소를 잘못 추론하게 됩니다.

### 공유 네이티브 호출 영수증(`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

정적으로 해석된 메서드는 `Call { func_id }`로, 제네릭 호출은 `CallG`로, 동적/프로토콜 메서드 호출은 `CallM`으로 로어링됩니다. 세 방출 경로는 모두 실제 방출된 호출을 나타내는 하나의 공유 **네이티브 방출 영수증(native emission receipt)**을 기록합니다.

```mermaid
flowchart TD
    Emit["Call / CallG / CallM 방출"] --> Receipt["네이티브 방출 영수증<br/>• 봉인된 LLVM 피호출 본문<br/>• 적응 후 인자 위치<br/>• 정규화된 결과 운반체"]
    Receipt --> Check{"본문이 봉인되고<br/>생성자가 증명되었는가?"}
    Check -- "아니오 (대체됨 / 불투명 / 순환 / 예산 초과)" --> Noop["Unknown → 추측성 로드 방출 안 함"]
    Check -- "SlotAddress + 호출자가 내용 원함" --> Load["호출 지점에 단일 로드 방출"]
    Check -- "SlotAddress + 호출자가 역참조 / 쓰기 / 반환" --> Pass["슬롯 주소 유지"]
    Check -- "LoadedElement" --> Mark["InteriorReference::LoadedElement 기록"]
```

- **비대칭 순회 엄격성**: `Ret`에서 시작하는 피호출자 측 역방향 순회는 **건전(sound)**해야 합니다. 읽을 수 없는 명령어, 불투명한 대체, 혼합 반환은 모두 `Unknown`을 산출하는 장벽으로 작용합니다(거짓 양성은 비포인터를 역참조하게 만듭니다). 반면 호출자 측 순방향 운명(fate) 순회는 상호 배타적인 제어 흐름 분기들에 걸쳐 **비소멸적(non-killing)**이므로, 반환된 가변 대여(예: `MapEntry.or_insert_with`)가 지역 내용 읽기로 오인되지 않습니다.
- **인자로 전달된 필드 참조**: 네이티브 `RefField` 로어링은 지역 리더를 위해 적재된 필드 값을 유지하면서도 원래 필드 주소를 보관하는 별칭별 런타임 사이드카(덮어쓰기 시 소거, `Mov` 시 전파)를 유지할 수 있습니다. 스칼라 참조, 안전하지 않은 참조, 쓰기 전용 가변 매개변수는 원래 필드 주소를 전달받으므로 제자리 교체(`swap`, `replace`)가 소유 레코드 필드를 직접 갱신합니다.
- **제네릭 어댑터와 좁은 보폭**: `EnumerateIter.next` 또는 `SkipIter.next`와 같은 단일 다형 어댑터는 이질적인 내부 반복자(8바이트 슬롯을 가진 `List<Int>` 대 1바이트 보폭을 가진 `&[Byte]`) 위에서 동적으로 디스패치합니다. 임의의 어댑터 깊이를 넘어 소거된 좁은 보폭을 복구할 수 있는 정적 호출 지점 규칙은 존재하지 않으며, 좁은 원소 참조 전달에는 호출 지점 추측이 아니라 운반체 수준 너비 메타데이터가 필요합니다.

---

## 4. 값 복사 계약 {#value-copy-contract}

### 멘탈 모델 {#mental-model-2}

Verum에서 값을 복사하면 원본을 보존하면서 대상에게 모든 소유 구성 요소에 대한 독립적인 소유권을 부여합니다. 소유권 경계는 오직 **해석된 타입 선언**(`CloneTyped`가 `verum_vbc::copy_plan`으로 전달하는 `TypeRef`)에 의해서만 결정되며, 짧은 타입 이름, 힙 헤더, 원시 포인터 형태에서 추론되지 않습니다.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // 장소 복사 -> CloneTyped:
                                            //   title과 tags는 깊은 복사;
                                            //   owner는 동일한 Shared<Text> 할당을 유지.
    let fresh = Document {                  // 새로운 임시값 -> 추가 복사 없이 직접 이동.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Shared<Text>의 장소 복사 -> 원자적 retain (+1).
    };
    (independent, fresh)
}
```

### 핵심 복사 규칙 {#core-copy-rules}

1. **장소는 복사되고, 임시값은 이동합니다**: 이름 있는 바인딩(`self` 포함)과 명시적 역참조(`*r`)는 타입이 복사를 허용할 때 복사되며, 새로운 임시값은 대상 위치로 직접 이동합니다. 어파인(affine) 및 선형(linear) 소유자는 `CloneTyped`를 호출하는 대신 의무를 이전합니다.
2. **소유 구성 요소는 선언된 타입에 따라 복사됩니다**: 레코드, 튜플, 활성 합 페이로드, 고정 배열, `Text`, `List<T>`, `Deque<T>`, `Map<K, V>`는 독립적인 소유 저장소를 할당하고 `copy_plan`을 통해 각 소유 자식을 재귀적으로 복사합니다.
3. **공유 소유권은 공유 상태로 유지됩니다**: `Shared<T>`를 복사하면 `RetainCopy`(1씩 원자적 증가)를 통해 기존 할당을 유지합니다. `Weak<T>`를 복사하면 관찰자를 하나 추가합니다(페이로드 소멸 중 사용되는 강한 참조 그룹의 하위 클레임 비트를 보존하면서 2씩 원자적 증가). 마지막 강한 핸들이 드롭된 후에도 `Weak<T>`는 여전히 복사될 수 있으며 항상 `Maybe.None`으로 업그레이드됩니다.
4. **참조는 참조로 남습니다**: `&T`, `&checked T`, `&unsafe T`를 복사하면 지시 대상의 수명을 복제하거나 연장하지 않고 참조 서술자(descriptor)와 한정자만 복사합니다.
5. **권한이 복사에 선행합니다**: 어파인 또는 선형 리소스, 가변 참조, 미해석 타입 선언, 또는 미소유 캡처 환경을 가진 클로저는 런타임 표현으로부터 복사 권한을 얻지 못합니다. 일반 값 복사는 임의의 사용자 정의 `Clone` 메서드를 호출하지 않습니다.

### 일곱 가지 구문적 복사 위치 {#the-seven-syntactic-copy-positions}

VBC 코드 생성은 일곱 가지 구문적 경계에서 선언을 수반하는 `CloneTyped`를 방출합니다(사용자 메서드 오버라이드가 적용되지 않을 때의 검사된 구조적 `.clone()` 호출 포함).

| # | 복사 위치 | Verum 예제 | 의미 |
|---|---|---|---|
| 1 | 지역 바인딩 | `let b = a;` | 장소 `a`를 복사하고, 새로운 임시값은 이동 |
| 2 | 대입 | `b = a;` | 장소 `a`를 대상 슬롯 `b`로 복사 |
| 3 | 레코드 필드 / 축약 표기 | `Holder { value }` | 이름 있는 장소를 소유 필드 저장소로 복사 |
| 4 | 합 페이로드 / 배리언트 필드 | `Choice.Value(value)` | 페이로드를 활성 배리언트 저장소로 복사 |
| 5 | 즉시 값 전달 호출 인자 | `fn consume(v: Holder)` / `async fn` / `CallM` | 호출 경계에서 복사 가능한 장소를 복사하고, 피호출자가 값 매개변수를 목록화 및 정리 |
| 6 | 투영된 매개변수 결과 | `fn take_item(h: Holder) -> Item { h.item }` | 감싸는 매개변수 정리가 실행되기 전에 투영된 필드/원소를 복사 |
| 7 | 제네릭 소유 인계 및 배열 반복 | `[seed; count]` (`count > 1`) 또는 제네릭 `T` 장소 | 구체적 타입 증인(witness) 아래 각 슬롯을 복사하며, 단일 원소 반복은 직접 이동 |

블록 꼬리(block-tail) 인계는 `ResultDemand`로 제어됩니다. 감싸는 표현식이 블록의 꼬리 값을 소비하고 그 꼬리가 지역 바인딩을 지칭할 때, 해당 바인딩은 성급한 어휘적 `DropRef`를 촉발하지 않고 결과 레지스터로 이동합니다. 반면 표현식 문이나 루프 본문처럼 블록의 값이 버려질 때 지역 변수는 일반 스코프 정리를 유지합니다.

### 저장소 연산 및 트랜잭션 보장 {#storage-operations-transactional-guarantees}

| 선언 형태 | `CloneTyped` 저장소 연산 |
|---|---|
| 스칼라 또는 즉시 값 `Text` 코덱 | 힙 할당 없이 운반체 값을 보존 |
| 힙 `Text` 레코드 | 초기화된 접두사만큼 독립 레코드와 바이트 버퍼를 할당(여분 용량 제외); 생성자 저장소 영수증으로 검증 |
| 참조(`&T`, `&checked T`, `&unsafe T`) | 피지시체를 순회하지 않고 참조와 한정자를 보존 |
| 호출 가능 객체(`fn(...) -> ...`) | 운반체를 보존하기 전에 정확한 빈 환경 생성자와 의미 시그니처를 검증하고, 미소유 캡처 거부 |
| 레코드 또는 튜플 | 독립 저장소를 할당하고 모든 소유 필드를 복사 |
| 합 타입 | 활성 선언 배리언트 페이로드를 독립 저장소로 복사 |
| 고정 배열 `[T; N]` | (읽기 권한, 활성 범위, 형식, 정확한 길이를 검사하며) 원소 선언에 따라 정확히 `N`개 원소를 복사 |
| 등록된 `List<T>` 또는 `Deque<T>` | 독립 백킹 저장소를 할당하고 초기화된 원소를 복사 |
| 등록된 `Map<K, V>` | 독립 테이블을 할당하고 점유된 키와 값을 복사 |
| 등록된 `Shared<T>` / `Weak<T>` | 얕은 핸들 래퍼를 할당하고 `RetainCopy`를 통해 카운터를 원자적으로 유지(네이티브 로어링 전반에서 슬롯 쓰기 권한 보존) |

모든 `CloneTyped` 실행은 **트랜잭션(transactional)**입니다.

- 공유 핸들의 retain 증가가 실행되기 **전에** 저장소 검증과 모든 신규 페이로드 할당이 완료됩니다.
- 모든 retain이 성공한 뒤에만 결과가 게시되며, 어떤 실패든 발생하면 새로 할당된 저장소는 해제되고 현재 트랜잭션의 retain 증가분만 롤백됩니다.
- 반복되는 소유 자식은 독립적으로 복사되며, 소유 저장소를 통과하는 순환은 거부되는(`CopyFailure::OwnedCycle`) 반면 `Shared<T>`나 참조를 통과하는 순환은 순회하지 않습니다.
- 실패 코드(`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`)는 결코 얕은 별칭 지정으로 폴백하지 않습니다.
- 고정 너비 원시 메모리 저장(`store_byte`, `store_i32`, `store_i64` 및 원시 `*ptr = v`)은 주소 지정된 슬롯의 운명을 추적하고 Tier 0뿐만 아니라 Tier 1 AOT에서도 네이티브로 지역 읽기 전용 대여 권한을 강제하여, 불변 대여에서 파생된 포인터를 통한 쓰기를 거부합니다.

---

## 5. FFI 바이트 버퍼 계약 {#ffi-byte-buffer-contract}

### 멘탈 모델 {#mental-model-3}

외부 C 및 OS API는 연속된 원시 바이트(`void*`, `const uint8_t*`)를 기대하는 반면, 제네릭 Verum 컨테이너는 NaN 박싱(NaN-boxed)된 8바이트 `Value` 슬롯을 저장합니다. FFI 경계를 안전하게 넘으려면 **패킹된 바이트 배열**, **예약 보폭 슬라이스**, 그리고 **슬라이스를 받는 래퍼 시그니처**가 필요합니다.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// 규칙: FFI 래퍼는 &[Byte] / &mut [Byte]를 받고 내부에서 원시 포인터를 추출합니다.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // 규칙: 패킹된 TypeId::U8 저장소를 할당하려면 [Byte; N]을 명시적으로 표기합니다.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### 패킹된 `[Byte; N]` 대 NaN 박싱된 `List<Byte>` {#packed-byte-n-vs-nan-boxed-list}

| 형식 | 백킹 표현 | 원소 보폭 | C `void*`에 안전한가? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | 패킹된 `NewByteArray` (`0x30`, `TypeId::U8`) | `1바이트` 연속 | **예** |
| `let mut b = [0_u8; N];` (표기 생략) | 제네릭 `List` (`TypeId::LIST`) | `8바이트` (NaN 박싱된 `Value` 슬롯) | **아니오** (AOT 손상; 마샬링 필요) |

Tier 0과 Tier 1은 또한 패킹된 배열 주위에 할당 메타데이터를 서로 다르게 배치합니다.

- **Tier 0 인터프리터**: `heap.alloc`이 앞에 `ObjectHeader`를 붙입니다. 객체 참조는 헤더 베이스를 가리키며 연속 바이트 페이로드는 `base + OBJECT_HEADER_SIZE`에서 시작합니다.
- **Tier 1 LLVM AOT**: `verum_cbgr_allocate`는 32바이트 `AllocationHeader`를 반환된 사용자 포인터 **뒤(앞쪽 메모리)**(`user_ptr - 32`)에 배치합니다. 사용자 포인터로부터의 양의 오프셋은 페이로드 바이트를 직접 읽으며, `[T; N]`의 컴파일 타임 길이 `N`은 프론트엔드에서 `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]`, `&a` 위치에 접어 넣습니다(fold).

### 예약 보폭 `FatRef<T>` 레이아웃 {#reserved-stride-fatref-layout}

크기 미지정 슬라이스(unsized slice)는 32바이트 `FatRef<T>` 서술자(`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`)로 VBC를 가로질러 전달됩니다.

```text
Offset   Size   Field              Meaning
------   ----   -----              -------
0x00     8 B    ptr                연속 데이터 포인터(베이스 + 헤더 또는 백킹 데이터)
0x08     4 B    generation         기대되는 CBGR 할당 세대
0x0C     4 B    epoch_and_caps     비트 0..15: 권한 | 비트 16..31: 에포크
0x10     8 B    metadata           원소 개수(슬라이스) 또는 vtable 포인터(dyn)
0x18     4 B    offset_from_base   할당 베이스로부터의 바이트 오프셋(부분 슬라이스)
0x1C     4 B    reserved           저장 형식: 0 = Value 슬롯, 1/2/4/8 = 패킹된 정수,
                                   0x84/0x88 = 패킹된 Float32/Float64
```

`RefSlice`와 슬라이스 소비자(`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`)는 모두 정규 24바이트 슬라이스 셀(`{data@0, len@8, elem@16}`), 스탬프 찍힌 `BYTE_SLICE` 팩(`Text.as_bytes()`가 생성), `List` 객체를 포괄하는 단일 통합 컨테이너 분류기(`emit_container_view`)를 참조하며, 배열 타입이 정적으로 알려진 경우에는 항상 프론트엔드가 방출한 정적 원소 보폭을 따릅니다.

### 포인터 추출, 언사이징 및 레코드 대여 {#pointer-extraction-unsizing-and-record-borrowing}

- **부분 슬라이스 강제 변환**: 모든 `[T; N]` 위의 단순한 `&arr` / `&mut arr`은 `RefSlice`를 통해 `&arr[..]` / `&mut arr[..]`와 완전히 동일한 보폭 태그 `FatRef`로 언사이징(unsizing)됩니다. FFI 경계에서는 여전히 `&buf[..]` / `&mut buf[..]`로 쓰는 것이 가장 명확한 표기입니다.
- **`.as_ptr()` / `.as_mut_ptr()`**: `&[Byte]` / `&mut [Byte]` 부분 슬라이스와 패킹된 `[Byte; N]` 배열 모두에서 연속된 첫 번째 원소 데이터 포인터를 반환합니다.
- **슬라이스에 절대 `transmute`를 사용하지 마십시오**: `transmute(slice)`는 `slice.ptr`을 추출하는 대신 32바이트 `FatRef` 서술자 비트를 재해석하므로, C의 쓰기가 버퍼 대신 서술자를 손상시키게 됩니다.
- **안전한 래퍼에서는 원시 포인터가 아닌 슬라이스를 받으십시오**: 안전한 FFI 헬퍼는 `&[Byte]` / `&mut [Byte]`를 받고 래퍼 내부에서 `.as_ptr()` / `.as_mut_ptr()`를 호출합니다.
- **스칼라와 레코드는 비타입 바이트 버퍼가 아닙니다**: 원시 `void*` 페이로드를 위해 `&scalar as &unsafe Byte` 또는 `&record as &unsafe Byte`로 캐스팅하지 말고, 비타입 바이트는 패킹된 `[Byte; N]`으로 직렬화하십시오. 타입이 지정된 C 구조체에는 `@repr(C)`를 선언하십시오. 포인터 필드 접근 `(*p).field`는 타깃 ABI 바이트 오프셋을 사용하며, 불리언과 정수 필드로 구성된 구체적 `@repr(C)` 레코드를 빌리는 고정 시그니처 외부 호출은 Verum 워드 슬롯을 정렬된 C 임시 변수로 패킹하고 반환 시 가변 필드를 다시 복사합니다.
- **원시 포인터 별칭을 위한 가변 출력 매개변수(out-parameter)**: 타입이 원시 포인터 별칭(예: `type Handle is *mut Byte;` 또는 `PthreadT`)인 가변 지역 변수나 매개변수에 대해 `&mut handle as *mut Handle`을 취하면 저장된 포인터 값이 아니라 바인딩의 스택 슬롯 주소를 가리키므로, `&ptr`에 대한 불변 대여 검사를 유지하면서도 두 티어 모두에서 C 출력 매개변수(`*mut Handle`)가 핸들을 깔끔하게 다시 쓸 수 있습니다.

### 플랫폼별 `sockaddr` 레이아웃 {#per-platform-sockaddr-layout}

소켓 주소 직렬화(`core/net/udp.vr`와 `core/net/tcp.vr`의 `serialize_socket_addr` 및 `deserialize_socket_addr`)는 타깃 커널의 바이트 레이아웃과 일치해야 합니다.

| 오프셋 | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (IPv4는 `16`, IPv6는 `28`) | `sin_family` 하위 바이트 (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | `sin_family` 상위 바이트 (`0`) |
| `2..3` | `sin_port` (빅 엔디언) | `sin_port` (빅 엔디언) |
| `4..7` | `sin_addr` (4개의 IPv4 옥텟) | `sin_addr` (4개의 IPv4 옥텟) |
| `8..15` | `sin_zero` (0 바이트 8개) | `sin_zero` (0 바이트 8개) |

macOS에서 바이트 `0`을 읽으면 `AF_INET`이 아니라 `sin_len` (`16`)이 반환됩니다. 플랫폼별로 게이트된 `@cfg(target_os = ...)` 분기가 직렬화와 역직렬화 모두 커널과 일치하도록 보장합니다.

---

## 6. 크로스 타깃 로어링 불변식(`target_triple.rs`) {#cross-target-lowering}

LLVM IR 방출에서의 플랫폼별 모든 결정 — 시스템 콜 번호, `sockaddr` 레이아웃, 소켓 옵션 상수, `errno` 접근자, futex 프리미티브, 포인터 타당성 힙 하한선(heap floor) — 은 호스트 Rust의 `#[cfg(target_os = "...")]` 또는 `#[cfg(target_arch = "...")]` 게이트가 아니라 **반드시 LLVM 모듈의 타깃 트리플을 검사해야 합니다**.

:::warning{title="호스트 #[cfg] 게이트는 크로스 컴파일을 깨뜨립니다"}
호스트 `#[cfg(target_os = "...")]`는 사용자 프로그램이 로어링될 때가 아니라 `verum_codegen` 자체가 컴파일될 때 바인딩됩니다. Linux aarch64를 타깃으로 하는 macOS 컴파일러는 Linux `svc #0` 시스템 콜(aarch64에서 `SYS_clock_gettime = 113`, x86_64에서는 `228`) 대신 Darwin `libSystem` 호출과 Darwin `CLOCK_MONOTONIC` 상수를 방출하게 되며, Darwin을 타깃으로 하는 Linux 컴파일러는 Mach-O 바이너리에 원시 Linux 커널 트랩을 방출하게 됩니다.
:::

`crates/verum_codegen/src/llvm/target_triple.rs`가 유일한 정규 검사 API입니다.

| 헬퍼 API | 범위 | 선택 대상 |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | 직접 `syscall` / `svc #0` libc 비의존 로어링 |
| `target_is_darwin(module)` | LLVM `Module` | Apple `libSystem.B.dylib` ABI (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | LLVM `Module` | `kernel32.dll` + `ntdll.dll` ABI |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | BSD ABI 계열 (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | 아키텍처별 시스템 콜 테이블 및 명령어 로어링 |
| `target_supports_native_futex(module)` | LLVM `Module` | Darwin `__ulock_wait`/`__ulock_wake` 또는 Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM `Module` | 포인터 타당성 하한선 (Darwin은 `0x1_0000_0000`, 그 외에는 `0x1_0000`) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | 원시 트리플 문자열 | 모듈 이전 링커 플래그 및 런타임 선택 |

---

## 참고 자료 {#see-also}

- [VBC 바이트코드](/ko/docs/architecture/vbc-bytecode) — 명령어 인코딩, 확장 옵코드 테이블 및 바이트코드 와이어 포맷.
- [CBGR 내부 구조](/ko/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` 및 세대 검사 메커니즘.
- [코드 생성](/ko/docs/architecture/codegen) — Tier 1 VBC-to-LLVM 로어링 파이프라인.
- [libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture) — 엄격한 생성 프로그램 OS 경계 및 검증 워크플로.
- [표준 라이브러리 링 아키텍처](/ko/docs/architecture/stdlib-ring-architecture) — `core/`의 9개 링 계층화 및 `.vbca` 사전 컴파일.
