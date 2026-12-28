---
sidebar_position: 5
title: "CBGR 내부 구조"
description: "Verum 문서: CBGR 내부 구조."
locale: "ko"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "f143a7102b3349dc"
slug: "/ko/docs/architecture/cbgr-internals"
---

# CBGR 내부 구조 {#cbgr-internals}

이 페이지에서는 CBGR(권한 기반 세대 참조, Counter-Based Generation References)의 런타임 레이아웃, 검증 시퀀스, 그리고 컴파일 타임 승격 분석을 다룹니다. 사용자 관점의 모델은 [언어 → CBGR](/ko/docs/language/cbgr)을 참조하십시오.

## 빠른 시작 {#quick-start}

함수 경계를 넘어 관리되는 공유 대여(`&SlotCounter`)와 가변 대여(`&mut SlotCounter`)를 전달하여 CBGR 참조 의미론을 직접 확인해 보세요:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## 자료 구조 {#data-structures}

### AllocationHeader {#allocationheader}

모든 CBGR 추적 힙 페이로드 바로 앞에 추가되는 32바이트 헤더로, 32바이트로 정렬됩니다(x86_64 및 aarch64에서 **64바이트 캐시 라인의 절반**). Tier 0 인터프리터와 Tier 1 AOT 런타임 모두 `core/mem/header.vr`에 선언되고 `crates/verum_common/src/layout.rs`의 `ALLOCATION_HEADER_*` 오프셋 상수로 고정된 이 단일 표준 레이아웃을 공유합니다.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // 오프셋  0 (4 B) — 페이로드 크기(바이트, 헤더 제외)
    alignment: UInt16,       // 오프셋  4 (2 B) — 요청된 사용자 정렬(≤ 4096 검증)
    base_offset: UInt16,     // 오프셋  6 (2 B) — 헤더 주소 − malloc 기준 주소(앞쪽 여백)
    generation: UInt32,      // 오프셋  8 (4 B) — CBGR 세대 카운터(원자적)
    epoch_and_caps: UInt32,  // 오프셋 12 (4 B) — 패킹됨: 에포크(하위 16비트) + 권한(상위 16비트)
    type_id: UInt32,         // 오프셋 16 (4 B) — 런타임 타입 식별자
    flags: UInt32,           // 오프셋 20 (4 B) — 할당 상태 플래그
    ref_count: UInt32,       // 오프셋 24 (4 B) — 원자적 참조 카운트(1부터 시작)
    total: UInt32,           // 오프셋 28 (4 B) — 전체 malloc 범위(앞쪽 여백 + 32 + 사용자 크기)
};
```

`generation`(오프셋 8)과 `epoch_and_caps`(오프셋 12)는 8바이트 경계에 인접해 배치되므로, 핫 패스(hot path)에서 `load_generation_epoch_combined()`가 단일 64비트 `Acquire` 원자적 로드로 두 필드를 함께 읽을 수 있습니다. 할당 해제와 철회는 `Release`/`AcqRel` 순서로 헤더를 갱신하므로 별도의 전체 펜스(full fence) 없이도 리더(reader)의 가시성이 보장됩니다.

### ThinRef\<T\> {#thinref}

16바이트(64비트 레지스터 두 개에 수용됨)입니다. Tier 0(`&T`) 및 Tier 1(`&checked T`)의 크기가 정해진 `T`에 사용되며, Tier 2(`&unsafe T`)는 8바이트 원시 포인터로 로어링됩니다.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // 오프셋  0 (8 B) — 사용자 페이로드 포인터(헤더는 ptr - 32에 위치)
    generation: UInt32,      // 오프셋  8 (4 B) — 예상 세대 카운터
    epoch_and_caps: UInt32,  // 오프셋 12 (4 B) — 권한(비트 0–15) + 에포크(비트 16–31)
};
```

### FatRef\<T\> {#fatref}

32바이트(64바이트 캐시 라인의 절반)입니다. 크기가 정해지지 않은 `T`(슬라이스, `dyn` 프로토콜 객체) 또는 기본 할당으로부터의 바이트 오프셋을 함께 전달하는 부분 슬라이스(subslice) 뷰에 사용됩니다.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // 오프셋  0 (8 B) — 사용자 페이로드 포인터
    generation: UInt32,        // 오프셋  8 (4 B) — 예상 세대 카운터
    epoch_and_caps: UInt32,    // 오프셋 12 (4 B) — 권한(비트 0–15) + 에포크(비트 16–31)
    metadata: Int,             // 오프셋 16 (8 B) — 슬라이스 길이 또는 dyn vtable 포인터
    offset_from_base: UInt32,  // 오프셋 24 (4 B) — 기본 할당으로부터의 바이트 오프셋(부분 슬라이스용)
    reserved: UInt32,          // 오프셋 28 (4 B) — 슬라이스 저장 형식(0 = 값 슬롯, 1/2/4/8 = 패킹된 정수, 0x84/0x88 = 패킹된 부동소수점)
};
```

## 검사 시퀀스 {#check-sequence}

사용자 페이로드가 `AllocationHeader`로부터 32바이트 뒤(`HEADER_SIZE = 32`)에서 시작하고 `generation`이 헤더 내부 오프셋 `+8`에 위치하므로, `header.generation`은 **`user_ptr - 24`**(`-32 + 8`)에 자리합니다.

```verum
// core/mem/header.vr과 일치하는 개념적 빠른 경로 검사
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

x86_64에서 세대 검사 빠른 경로(fast path)는 다음과 같이 로어링됩니다:

```asm
    mov    rax, [rdi]                 ; r.ptr 로드(사용자 페이로드, AllocationHeader로부터 32바이트 뒤)
    mov    ecx, [rax - 24]            ; header.generation 로드(32바이트 헤더 내 오프셋 +8)
    cmp    ecx, [rdi + 8]             ; r.generation과 비교
    jne    .uaf_handler
    ret
```

CBGR 검증 빠른 경로는 Tier 0 역참조당 **`< 15 ns` 설계 예산**을 목표로 합니다(AOT 환경의 Tier 1 `&checked T` 및 Tier 2 `&unsafe T`는 검사 오버헤드 `0 ns`).

## 할당자 {#allocator}

표준 라이브러리 메모리 계층(`core/mem/segment.vr`, `core/mem/size_class.vr`, `core/mem/allocator.vr`)은 Mimalloc 스타일의 세그먼트 기반 힙 설계를 따릅니다:

- **세그먼트**(`MemSegment`): 64 KiB 슬라이스로 분할되어 지연 커밋되는 32 MiB 가상 메모리 영역입니다.
- **페이지**: 세그먼트 내의 64 KiB 슬랩(slab) 페이지로, 각 페이지는 하나의 크기 클래스를 담당합니다.
- **크기 클래스**(`core/mem/size_class.vr`): 8바이트부터 5 MiB까지 약 12.5% 간격으로 배치된 73개 빈(`BIN_COUNT = 73`)이며, 빈 73은 초대형 직접 할당을 처리합니다.
- **스레드별 로컬 힙**(`AllocatorLocalHeap`): 락 프리(lock-free) 빠른 경로 할당 및 원격 해제 회수를 위한 스레드 로컬 캐시입니다.

객체 해제 절차:
1. `header.generation`을 원자적으로 철회합니다(값을 증가시키고 에포크 증가를 통해 래핑을 처리합니다).
2. `core/mem/hazard.vr`을 통해 회수(retirement)를 조율합니다:
   - `Heap<T>.drop`은 빠른 경로 술어 `hazard_domain_active()`(`TABLE != 0`)를 검사합니다. 해저드 포인터를 게시한 스레드가 없으면 `@intrinsic("heap_slot_drop", self.ptr)`과 `cbgr_dealloc`을 직접 실행합니다. 도메인이 활성 상태이면 `retire_cbgr_with_drop(ptr, drop_fn)`에 위임하여 세대를 철회(`cbgr_invalidate`, `SeqCst`)하고, 활성 `HazardGuard` / `ThinRefGuard<T>`가 `ptr`을 보호하는 동안 페이로드 소멸과 물리적 할당 해제를 모두 지연시킵니다.
   - `cbgr_dealloc`은 `retire_cbgr_raw(ptr)`을 경유하며, 활성 해저드 도메인이 없을 때는 곧바로 `cbgr_deallocate`로 빠른 경로를 타고, 그렇지 않으면 세대를 철회(`cbgr_invalidate`)한 뒤 `ptr`이 해저드로 보호되는 동안 물리적 할당 해제를 지연시킵니다.
   - `ptr`이 보호되는 상태에서 OOM으로 인해 `RetiredNode` 할당이 실패하면, `retire_cbgr_raw`와 `retire_cbgr_with_drop` 모두 `Drop` 밖으로 패닉을 전파(unwinding)하거나 보호 중인 블록을 해제하는 대신 해당 할당을 철회된 상태로 유지하고 누수시킵니다.

프로세스 전역 해저드 도메인(`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`)은 각각 `HAZARD_POINTERS_PER_THREAD = 8`개의 원자적 포인터 슬롯을 가진 캐시 라인 정렬 스레드 행 최대 `MAX_THREADS = 256`개를 유지하며, `RETIRED_THRESHOLD = 64` 단위로 배치 스캔되거나(`force_reclaim_all()` 및 `cleanup_thread_hazards()`로 요청 시 스캔) 처리되는 락 프리 회수 목록을 관리합니다. 리더는 `acquire_hazard`를 통해 CBGR 할당을 명시적으로 게시하고, 출처를 재검증한 뒤, 마지막 접근까지 `affine` `HazardGuard`(`ptr`, `is_protecting`, `release`, `release_in_place`, `Drop`)를 보유할 수 있으며, 공유 게시에서 할당을 제거하는 소유자는 이를 `retire_hazard(ptr, size)`에 전달합니다. 보호되는 리더와 회수하는 소유자 모두 이 프로토콜에 참여해야 합니다.

`ThinRef<T>.try_deref` 및 `deref_thin`을 통한 검사된 역참조는 AOT를 포함한 모든 실행 티어에서 전체 세대 및 에포크 검증을 실행하기 전에 `SeqCst` 해저드 포인터를 게시하고, 스코프가 지정된 `affine` `ThinRefGuard<T>`(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release`, `Drop`)를 반환합니다. `ThinRefGuard<T>`를 드롭하면 `HazardGuard.release_in_place()`가 호출되어 해저드 슬롯(`SeqCst`)을 비우고 `RETIRED_COUNT != 0`일 때마다 `force_reclaim_all()`을 실행하므로, 마지막 보호 가드가 해제될 때 지연된 페이로드 소멸과 물리적 해제가 결정론적으로 회수되며 파생된 빌림(borrow)은 가드의 스코프에 정적으로 묶입니다.

## 세대 래핑 {#generation-wraparound}

세대는 32비트(`GEN_INITIAL = 1`부터 `GEN_MAX = 0xFFFF_FFFE`까지, `0`은 `GEN_UNALLOCATED`용으로 예약)이므로 동일 슬롯에서 약 42억 9천만 번의 할당 후 래핑될 수 있습니다.

**해결책**: `AllocationHeader.epoch_and_caps`(오프셋 12)의 하위 16비트에 저장되고 `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`의 상위 16비트에 미러링되는 16비트 에포크(`UInt16`)입니다. `AllocationHeader.increment_generation`이 `GEN_MAX`에 도달하면 다음을 수행합니다:

1. `epoch_and_caps`에 대한 CAS 루프를 통해 16비트 에포크를 원자적으로 증가시킵니다(상위 16비트 권한 마스크를 보존하며, 조용히 래핑되어 ABA 에일리어싱을 유발하는 대신 `0xFFFF`에서 `UInt16` 오버플로 시 패닉을 발생시킵니다).
2. CAS를 통해 `generation`을 `GEN_INITIAL`로 재설정합니다.
3. 전역 에포크 관리자(`core/mem/epoch.vr`의 `core.mem.epoch.notify_generation_wraparound`)에 알립니다.

이전 에포크를 지닌 오래된 참조(stale reference)는 32비트 세대 카운터가 다시 같은 값에 도달하더라도 다음 역참조 시 검증에 실패합니다.

## 권한 비트 {#capability-bits}

16비트 `capabilities` 필드(`AllocationHeader.epoch_and_caps`의 상위 16비트, `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`의 하위 16비트)의 하위 8비트는 단조 약화(monotonically attenuating) 메모리 권한 집합(`core/mem/capability.vr`의 `MemCapability`)을 인코딩합니다:

| 비트 | 이름 | 의미 |
|-----|------|------|
| 0 | `CAP_READ` | 읽기 허용(살아 있는 참조에 대해 항상 설정됨) |
| 1 | `CAP_WRITE` | 쓰기 허용 |
| 2 | `CAP_EXECUTE` | 대상이 호출 가능함(함수 포인터) |
| 3 | `CAP_DELEGATE` | 참조가 하위 참조를 생성할 수 있음 |
| 4 | `CAP_REVOKE` | 보유자가 미결 사본을 철회할 수 있음 |
| 5 | `CAP_BORROWED` | 소유자가 아닌 빌림임 |
| 6 | `CAP_MUTABLE` | `&mut` 시맨틱스(배타적 접근) |
| 7 | `CAP_NO_ESCAPE` | 최적화 힌트: 함수를 탈출할 수 없음 |

**단조 약화(Monotonic attenuation)**: 참조가 전달되면서 권한은 오직 *제거*만 될 수 있습니다. `Database.readonly()` 변환은 `CAP_WRITE`를 한 번 해제하며 그 결과는 절대로 이를 다시 얻을 수 없습니다. 컴파일러는 모든 변환 지점에서 이를 강제하며, 런타임 헤더 약화(`AllocationHeader.attenuate_capabilities`)는 동시 실행 스레드가 제거된 비트를 복원할 수 없도록 원자적 `fetch_and` 마스크를 적용합니다.

쓰기 보호 디스패치(write-guarded dispatch)는 필요한 비트를 검사합니다:

```verum
assert(has_capability(caps, CAP_WRITE));
```

이 검사는 단일 비트 AND 연산과 조건 분기로 로어링됩니다.

## 컴파일 타임 분석 모음 {#compile-time-analysis-suite}

컴파일러가 기본 Tier 0 `&T` 대신 `&checked T`를 방출할 수 있도록 하는 티어 결정은 `verum_cbgr`의 일련의 분석에서 도출됩니다:

| 모듈 | 역할 |
|------|------|
| `tier_analysis.rs`          | 통합 API — 아래의 결과들을 참조별 티어 결정으로 조합 |
| `escape_analysis.rs`        | 순방향 데이터 흐름; 4가지 상태: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | SBGL 결정을 위해 출처(provenance) 데이터로 `Escapes`를 정제 |
| `ownership_analysis.rs`     | 참조별 이동/빌림/소비 추적 |
| `concurrency_analysis.rs`   | `Send`/`Sync` 기반 데이터 레이스 탐지 |
| `lifetime_analysis.rs`      | 고전적 빌림 검사(borrow checking) |
| `nll_analysis.rs`           | 비어휘적 수명(non-lexical lifetimes, 세밀한 영역 추론) |
| `polonius_analysis.rs`      | 어려운 사례를 위한 Polonius 스타일 기원(origin) 추적 |
| `dominance_analysis.rs`     | 지배자(dominator) 기반 승격 |
| `points_to_analysis.rs`     | Andersen 스타일 포인트-투(points-to) 그래프 |
| `smt_alias_verification.rs` | 다른 분석이 결론을 내리지 못할 때의 SMT 기반 에일리어스 증명 |

파이프라인은 각 분석을 통해 참조를 순회하며, 최적화기의 티어 분포 보고서에 사용되는 통계와 함께 `RefId`별 결정을 기록한 `TierAnalysisResult`를 생성합니다.

### 승격 규칙 {#promotion-rule}

`NoEscape`로 분류된 참조만이 SBGL(스택 기반 세대 비사용, stack-backed generation-less) 승격 대상이 됩니다. `MayEscape`와 `Escapes`는 Tier 0에 유지됩니다. 순수 구문 기반 분석만으로 결론을 내릴 수 없을 때는 `smt_alias_verification.rs`가 SMT 솔버에 두 참조의 에일리어싱 가능 여부를 질의하며, 비에일리어싱(non-aliasing) 증명에 이르지 못하는 모든 경우는 Tier 0으로 폴백합니다.

## 지연 시간 예산 {#latency-budgets}

CBGR은 엄격한 사용자 대면 지연 시간 및 메모리 예산을 중심으로 설계되었습니다:

| 연산 | 설계 예산 | 비고 |
|------|----------|------|
| Tier 0 `&T` 역참조 검사 | `< 15 ns` | `[ptr - 24]`의 `header.generation`에 대한 단일 로드-비교-분기(또는 `generation` + `epoch_and_caps`의 결합 64비트 로드). |
| Tier 1 `&checked T` 역참조 | 검사 오버헤드 `0 ns` | 컴파일 타임 이스케이프/지배성 승격 이후 직접 로드. |
| Tier 2 `&unsafe T` 역참조 | 검사 오버헤드 `0 ns` | `unsafe` 내부의 원시 8바이트 포인터 로드. |
| 메모리 오버헤드 | `< 5%` 목표 | 32바이트 `AllocationHeader`(캐시 라인의 절반) + 16바이트 `ThinRef<T>`. |
| 할당 / 해제 빠른 경로 | 스레드별 락 프리 | 해제 시 원자적 `generation` 증가와 함께 `AllocatorLocalHeap` 64 KiB 페이지에서 제공. |

## VBC 티어 옵코드 {#vbc-tier-opcodes}

각 티어는 구별되는 VBC 명령어이므로 바이트코드 수준까지 티어 결정이 드러납니다. Tier 0 인터프리터와 Tier 1 AOT 로어링 파이프라인 모두 동일한 옵코드를 읽습니다:

| 옵코드 | 니모닉 | 의미 |
|--------|--------|------|
| 0x70 | `Ref`           | Tier 0 불변 빌림 |
| 0x71 | `RefMut`        | Tier 0 가변 빌림 |
| 0x72 | `Deref`         | CBGR 검증을 동반한 역참조 |
| 0x73 | `DerefMut`      | 검증을 동반한 가변 역참조 |
| 0x74 | `ChkRef`        | 명시적 검증 검사(가드) |
| 0x75 | `RefChecked`    | Tier 1 — 컴파일러가 안전성을 증명함, AOT에서 검사 오버헤드 0 ns |
| 0x76 | `RefUnsafe`     | Tier 2 — 안전하지 않음(unsafe), AOT에서 검사 오버헤드 0 ns |
| 0x77 | `DropRef`       | 참조 드롭(관리 기록 전용) |
| 0x7A | `RefLocal`      | 타입이 지정된 스택-로컬 스칼라 참조(AOT에서 alloca 주소) |
| 0x7B | `RefObj`        | 타입이 지정된 힙 객체 참조(AOT에서 포인터 패스스루) |
| 0x7C | `RefCheckedMut` | Tier 1 가변 참조 |
| 0x7D | `RefUnsafeMut`  | Tier 2 가변 참조 |

### 실행 모드별 티어 동작 {#tier-behaviour-across-execution-modes}

| 모드 | Tier 0 역참조 | Tier 1 역참조 | Tier 2 역참조 |
|------|--------------|--------------|--------------|
| Tier 0 인터프리터 | 전체 검사 | 전체 검사(안전 우선) | 전체 검사(안전 우선) |
| Tier 1 AOT (LLVM, 디버그) | 전체 검사 | 직접 로드 | 직접 로드 |
| Tier 1 AOT (LLVM, 릴리스) | 전체 검사, 이스케이프 분석이 안전성을 증명한 경우 생략 | 직접 로드 | 직접 로드 |

인터프리터는 티어와 무관하게 *모든* 역참조를 의도적으로 검증합니다. 기본이 안전인 실행기이기 때문입니다. Tier 1과 Tier 2는 검사가 정적으로 제거되는 Tier 1 LLVM AOT에서 0 ns 검사 생략(check-elision) 이점을 제공합니다. 프로덕션 실행에서는 이 두 티어(Tier 0 VBC 인터프리터 및 Tier 1 LLVM AOT, GPU 커널의 경우 MLIR AOT)를 사용하며, `verum_compiler`와 `verum_codegen::mlir::jit`에 있는 실험적 JIT 진입점은 프로덕션 티어가 아니라 대화형 개발을 위해 존재합니다.

### MLIR 로어링 {#mlir-lowering}

`verum` MLIR 다이얼렉트는 VBC CBGR 연산을 그대로 반영합니다(`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

LLVM 로어링(`crates/verum_codegen/src/llvm/vbc_lowering.rs`)에서 각 `verum_vbc::types::CbgrTier`는 대응하는 `RefTier`에 매핑됩니다:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — 관리 참조; `core/mem` 헤더 계약에 대한 전체 검증을 방출합니다.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — 컴파일러가 증명한 `&checked T`; 세대 검사 없이 직접 로드로 로어링합니다.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — 프로그래머가 증명한 `&unsafe T`; 검사되지 않은 원시 로드로 로어링합니다.

## 스레드와 동시성 {#threads-and-concurrency}

CBGR은 빠른 경로에서 락 프리가 되도록 설계되었습니다:

- 스레드별 로컬 힙으로 경합을 회피합니다.
- 세대는 원자적 로드입니다(x86_64 TSO에서는 펜스가 필요하지 않습니다).
- 해저드 포인터(`core/mem/hazard.vr`)가 동시 실행 리더를 조기 회수로부터 보호합니다.

약한 순서(weakly-ordered) 아키텍처(aarch64)에서는 역참조 시 `Acquire` 순서가, 해제 및 철회 시 `Release`/`AcqRel` 순서가 필요한 스레드 간 가시성을 제공합니다.

## 분석 설정 옵션 {#analysis-configuration-knobs}

CBGR은 모든 정적 분석 패스 전반에 걸쳐 일관된 설정 인터페이스를 제공합니다. **아래에 나열된 모든 게이트는 소비 코드에서 실제로 준수되며** 해당 분석기 모듈 내부의 단위 테스트로 고정되어 있습니다. 사용자 대면 계약은 "필드를 설정하면 차이를 관찰한다"입니다.

설정은 일관된 형태를 공유합니다:

* 각 `*Config`는 프로덕션에 적합한 기본값을 가집니다.
* 동일한 설정에 여러 입장(공격적 vs 보수적 vs 비활성화)이 있는 경우 팩토리 생성자가 이를 노출합니다.
* 결과 구조체가 존재하는 경우, 진단 빌더가 분석기의 내부 상태를 다시 읽을 필요가 없도록 `*()` 접근자를 통해 설정 불리언 값을 미러링합니다.
* `min_confidence` 스타일의 임계값 필드는 모든 경고 클래스를 동일하게 필터링합니다(탐지기당 하나의 필터 패스를 중앙에서 적용).
* 기본값이 `0`인 `max_*` 상한 필드는 "무제한"을 의미합니다. 양수 값은 잘린 꼬리 부분의 항목을 놓칠 수 있는 대가로 분석 비용에 상한을 둡니다(분석기 소스에 인라인으로 문서화됨).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `infer_lifetimes`      | `true`  | Phase 1(참조별 수명 생성). `false`이면 분석기가 Phase 1을 완전히 건너뛰며, 하위 단계는 빈 `ref_lifetimes` 맵을 받습니다. 상위 IR에서 수명 ID를 가져오는 임베더가 사용합니다. |
| `check_outlives`       | `true`  | Phase 4(제약 해소). `false`여도 제약 벡터는 여전히 노출되지만(자체 솔버를 구동하는 호출자가 이를 소비함) `violations`는 비어 있고 `stats.constraints_solved == 0`으로 유지됩니다. |
| `detailed_diagnostics` | `true`  | `LifetimeAnalysisResult.detailed_diagnostics()`를 통해 노출됩니다. 진단 빌더가 이를 참조해 상세(스팬 / 영역 / 체인 세부 정보) 렌더링과 간결(한 줄 요약) 렌더링 중 하나를 선택합니다. |
| `max_iterations`       | `1000`  | 생존성(liveness) 고정점 루프의 상한입니다. 병리적인 CFG가 분석 시간을 무한정 실행하는 것을 방지합니다. |

### `NllConfig` {#nllconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `two_phase_borrows`    | `true`  | `NllAnalysisResult.two_phase_borrows_enabled()`를 통해 노출됩니다. 단일 단계 빌림 거부를 설명할 때 진단 빌더가 이를 참조합니다. `false`이면 수정 방법으로 2단계 빌림 활성화를 제안할 수 있고, `true`이면 해당 거부는 구조적입니다. |
| `polonius_mode`        | `false` | `NllAnalysisResult.polonius_mode()`를 통해 노출됩니다. 하위 Polonius 기원(origin) 추적 소비를 위해 결과에 태그를 지정합니다. |
| `max_iterations`       | `1000`  | 생존성 및 제약 솔버 고정점 루프 모두의 상한입니다. |
| `detailed_diagnostics` | `true`  | 상세 vs 간결 렌더링을 위해 `NllAnalysisResult.detailed_diagnostics()`를 통해 노출됩니다. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `track_stack`        | `false`         | `false`이면 `AllocationKind::Stack` 할당이 분석에서 제외됩니다(스택 수명은 힙 스타일이 아니라 구조적임). |
| `track_temporaries`  | `false`         | `AllocationKind::Temporary`(표현식 결과 할당)에 대해 `track_stack`과 동일한 형태입니다. 추적이 필요한 임베더는 옵트인합니다. |
| `detect_leaks`       | `true`          | 누수 탐지 패스입니다. `false`이면 분석 상태와 무관하게 누수 경고 목록이 비어 있습니다. |
| `min_confidence`     | `0.5`           | `confidence`가 임계값 미만인 모든 경고 클래스(이중 해제, 해제 후 사용, 누수)를 필터링합니다. |
| `max_blocks`         | `0` (무제한) | `extract_allocation_sites`의 CFG 블록 순회에 상한을 둡니다. 트레이드오프: 잘린 꼬리 부분의 할당을 놓칠 수 있는 대가로 분석 비용을 제한합니다. |

### `PoloniusConfig` {#poloniusconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `max_iterations`     | `1000`  | `compute_output_facts`의 Datalog 스타일 고정점 루프 상한입니다. |
| `location_sensitive` | `true`  | `PoloniusAnalysisResult.is_location_sensitive()`를 통해 노출됩니다. 대여(loan) 거부를 설명할 때 진단 빌더가 이를 참조합니다. `false`이면 수정 방법으로 위치 민감 분석 활성화를 제안할 수 있고, `true`이면 해당 거부는 구조적입니다. |
| `check_moves`        | `true`  | `PoloniusAnalysisResult.check_moves_enabled()`를 통해 노출됩니다. `MoveTracker` 통합으로 분석기를 감싸는 하위 소비자가 트래커를 참조하기 전에 이 플래그를 확인합니다. `false`이면 진단 표면에서 이동(move) 오류 클래스를 억제합니다. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `enable_interprocedural` | `true`  | 함수 간(interprocedural) 이스케이프 분석입니다. 비활성화하면 함수별 보수적 결과로 폴백합니다. |
| `max_iterations`         | `100`   | 함수 간 고정점 루프의 상한입니다. |

### `AbstractionConfig` (경로 민감 술어 추상화) {#abstractionconfig-path-sensitive-predicate-abstraction}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `max_abstraction_level`| `4`     | `abstract_predicate`가 요청하는 추상화 수준에 상한을 둡니다. 높을수록 더 공격적(정밀도 낮음)입니다. |
| `path_threshold`       | `50`    | 경로 수가 이 값 미만이면 `merge_similar_paths`가 작업을 건너뜁니다. |
| `use_z3_equivalence`   | `true`  | `check_equivalence_z3`를 게이팅합니다. `false`이면 SMT 계층을 호출하지 않고 보수적인 "동치 증명 불가" 응답을 반환합니다(통계 카운터는 계속 증가). `z3_equivalence_enabled()`를 통해 노출됩니다. |
| `use_subsumption`      | `true`  | 대칭적으로 `check_subsumption_z3`를 게이팅합니다. `subsumption_enabled()`를 통해 노출됩니다. |
| `use_widening`         | `true`  | `abstract_level3`에 대한 마스터 스위치입니다. `false`이면 레벨 3이 레벨 2(와이드닝 없음)로 폴백하여 깊게 중첩된 루프에서 수렴이 느려지는 대가로 정밀도를 보존합니다. `widening_enabled()`를 통해 노출됩니다. |
| `widening_threshold`   | `3`     | 와이드닝이 활성화된 경우 동일한 술어 해시에 대해 이 횟수만큼 반복한 뒤 와이드닝을 수행합니다. |
| `max_cache_size`       | `10000` | 장기 실행 시 메모리 증가를 제한하기 위해 추상화 / 동치 / 포함(subsumption) 캐시에 상한을 둡니다. |
| `incremental_merging`  | `true`  | `incremental_merging_enabled()`를 통해 노출됩니다. 경로 목록을 생성하는 외부 열거자가 경로가 생성되는 대로 병합기에 폴딩(증분)할지 전체 목록을 누적한 뒤 끝에 한 번에 병합할지 결정할 때 이를 참조합니다. |

### `PromotionConfig` {#promotionconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `enable_promotion`     | `true`  | 마스터 스위치입니다. `false`이면 분석과 무관하게 모든 참조가 `KeepManagedConservative`로 떨어집니다. |
| `extra_conservative`   | `false` | 승격 판정에 async/await 교차 및 예외 경로 안전성 검사를 추가합니다. `aggressive()`는 이를 해제하고, `conservative()`는 이를 설정합니다. |
| `allow_heap_promotion` | `false` | `false`(기본값)이면 지배성과 이스케이프 분석이 승인하더라도 `is_stack_allocated == false`인 참조는 `KeepManagedConservative`로 폴백합니다. 안전한 기본값으로, 힙 루트 승격에는 분석기가 해당 참조에 대해 아직 생성하지 않은 추가 생존성 분석이 필요합니다. `PromotionConfig::aggressive()`는 이를 `true`로 전환합니다. |
| `confidence_threshold` | `0.95`  | 승격 설정에 기록되는 정보성 신뢰도 임계값입니다. |

편의 생성자:

| 생성자 | 효과 |
|--------|------|
| `default()`      | 안전한 힙 기본값(힙 승격 없음)으로 활성화됩니다. |
| `aggressive()`   | 활성화되며 힙 승격을 허용하고 더 낮은 신뢰도 임계값(0.80)을 사용합니다. |
| `conservative()` | `extra_conservative`가 설정되고 엄격한 신뢰도 임계값(0.99)으로 활성화됩니다. |
| `disabled()`     | 마스터 스위치가 꺼져 모든 참조가 관리 상태로 유지됩니다. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `detect_data_races`   | `true`          | 레이스 탐지 패스입니다. `false`는 빈 데이터 레이스 경고 목록을 반환합니다. |
| `detect_deadlocks`    | `true`          | 락 순환 탐지입니다. `false`는 빈 데드락 경고 목록을 반환합니다. |
| `check_thread_safety` | `true`          | Send/Sync 표면 스캔입니다. |
| `min_confidence`      | `0.5`           | `confidence`가 임계값 미만인 모든 경고를 필터링합니다. |
| `max_accesses`        | `0` (무제한) | 분석기의 메모리 접근 목록에 상한을 둡니다. 상한에 도달하면 `extract_accesses`가 조기에 반환합니다. |

### `EnhancedContextConfig` (컨텍스트 민감 분석) {#enhancedcontextconfig-context-sensitive-analysis}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `flow_sensitive`  | `false` | `ContextSensitiveAnalyzer.flow_sensitive_enabled()`를 통해 노출됩니다. 흐름별 상태를 유지하는 하위 분석이 흐름 상태 맵을 설치할지 건너뛸지 결정할 때 이를 참조합니다. |
| `adaptive_depth`  | `false` | `true`이면 `with_config`가 `AdaptiveDepthPolicy::new(default_depth, max_depth)`를 설치하여 종속 슬롯이 동작하도록 합니다. `adaptive_depth_enabled()`를 통해 노출됩니다. |
| `compression`     | `false` | `true`이면 설정된 압축기가 없을 때 `with_config`가 새 `ContextCompressor`를 설치합니다. 기존 사용자 정의 압축기는 보존됩니다. `compression_enabled()`를 통해 노출됩니다. |
| `default_depth`   | `3`     | `adaptive_depth == false`일 때 사용되는 기본 분석 깊이입니다. `default_depth()`를 통해 노출됩니다. |
| `max_depth`       | `10`    | 컨텍스트 깊이의 엄격한 상한(안전 검사)입니다. `max_depth()`를 통해 노출됩니다. |

편의 생성자 `EnhancedContextConfig::all_enabled()`는 세 불리언을 `true`로 전환하고 깊이 기본값(`3` / `10`)을 유지합니다. 새 `ContextSensitiveAnalyzer::new()`에서 `with_config(EnhancedContextConfig::all_enabled())`를 호출하면 `with_all_enhancements()` 생성자와 동일한 실질 형태를 생성하여 `depth_policy` + 압축기가 자동 설치됩니다.

### `ParallelConfig` (컨텍스트 민감 병렬 분석) {#parallelconfig-context-sensitive-parallel-analysis}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `threshold`     | `10`    | `should_parallelize`는 입력 크기가 이 값 이상일 때만 `true`를 반환합니다. 임계값 미만에서는 `analyze_parallel`이 순차 실행됩니다. |
| `max_threads`   | `0` (rayon 기본값) | `> 0`이면 `analyze_parallel`이 호출 기간 동안 해당 수의 워커로 상한이 정해진 전용 `rayon::ThreadPool`을 설치합니다. 풀 생성 실패 시 전역 풀로 폴백합니다. |
| `work_stealing` | `true`  | 문서화된 입장입니다. Rayon의 기저 스케줄러는 항상 작업 훔치기(work-stealing) 방식이며, 선언된 입장을 노출하는 진단을 위해 `work_stealing_enabled()` 접근자가 존재합니다. |

### `ValueTrackingConfig` (이스케이프 정제를 위한 구체 값 추적) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `enable_constant_propagation`  | `true`  | `propagate_constant`의 구체 값 쓰기, `propagate_binop` 내부의 상수 빠른 경로, 그리고 `propagate_phi`의 구체 값 병합 경로입니다. `false`이면 구체 상태가 기록되지 않으며 하위 상수 폴딩은 아무것도 보지 못합니다. |
| `enable_range_analysis`        | `true`  | `propagate_binop` 내부의 범위 정제 분기입니다. `false`이면 범위 계산을 완전히 건너뜁니다. |
| `enable_symbolic_execution`    | `true`  | `propagate_constant`, `propagate_binop`, `propagate_phi`의 기호 미러 쓰기입니다. `false`이면 `SymbolicValue`가 생성되지 않습니다. |
| `max_iterations`               | `100`   | `track_concrete_values_with_config`의 작업 목록(worklist) 반복 상한입니다. 병리적인 CFG에서 분석 비용을 제한하며, 초과 시 그때까지 기록된 블록 상태로 전파를 중단합니다(최선 노력 부분 결과). |

세 도메인 게이트는 독립적입니다. 상수 추적을 비활성화해도 기호 추적과 범위 추적은 활성 상태로 유지되므로(그 반대도 마찬가지) 호출자가 정밀한 분석별 비용/정밀도 프로파일을 구성할 수 있습니다. 설정은 `ValuePropagator`를 생성하거나 향상된 이스케이프 분석기를 구동할 때 전달되며, 둘 다 동일한 `ValueTrackingConfig` 형태를 준수하고 작업 목록 전반에 게이트를 일관되게 전파합니다.

### `DiagnosticsConfig` {#diagnosticsconfig}

| 필드 | 기본값 | 게이트 대상 |
|------|--------|-------------|
| `file_name`            | `<source>`  | 렌더링된 진단에서 사용되는 스팬 소스 파일 이름입니다. |
| `include_tier_reasons` | `true`      | Tier 0 사유(이스케이프 종류, 지배성 상태 등)를 참고 사항으로 첨부합니다. |
| `confidence_threshold` | `0.7`       | `confidence`가 임계값 미만인 경고를 억제합니다. |
| `include_help`         | `true`      | 표준 수정(fix-it) 제안을 첨부합니다. |
| `include_doc_urls`     | `true`      | `verum-lang.org/errors/<code>` URL을 첨부합니다. |

### 연결 테스트(효과 증명) {#wire-up-tests-proof-of-effect}

위에 나열된 모든 게이트에는 해당 분석기 모듈 내부에 필드의 문서화된 효과를 단언하는 단위 테스트가 있습니다:

| 모듈 | 연결 테스트 |
|------|-------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (세 불리언에 대한 8셀 진리표) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (두 불리언에 대한 4셀 진리표) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (`tests/predicate_abstraction_integration_tests.rs`의 네 불리언에 대한 16셀 진리표) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive` |

로컬에서 다음 명령으로 목록을 실행하십시오:

```bash
cargo test -p verum_cbgr --lib analysis
```

## 함께 보기 {#see-also}

- **[표준 라이브러리 → mem](/ko/docs/stdlib/mem)** — 사용자 대면 API.
- **[언어 → CBGR](/ko/docs/language/cbgr)** — 프로그래머 모델.
- **[런타임 티어](/ko/docs/architecture/runtime-tiers)** — 인터프리터 / AOT 전반의 CBGR.
