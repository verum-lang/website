---
sidebar_position: 4
title: mem
description: "CBGR(권한 기반 세대 참조) — Heap, Shared, 할당자, 원시 연산."
status: partial
status_detail: "CBGR ThinRef/FatRef 레이아웃, 역량(capability) 마스크, 세대 아레나, 해저드 포인터, 에포크 회수 및 할당기 크기 클래스는 core-tests/mem/* 전반에서 부분적인 인터프리터 및 네이티브 커버리지를 보유합니다."
locale: "ko"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/ko/docs/stdlib/mem"
---

# `core.mem` — 메모리 관리 {#core-mem-memory-management}

`core.mem`은 CBGR(권한 기반 세대 참조), 3계층 참조 표현(`ThinRef`, `FatRef`), 권한 감쇠(attenuation), 에포크 및 해저드 포인터 회수, 세대 범프 아레나, 그리고 Mimalloc 스타일 할당자 스택(`Segment`, 73개 크기 클래스, 스레드 로컬 `LocalHeap`)을 구현하는 **Ring 1 (`platform`)** 메모리 관리 계층입니다.

- **마운트 경로:** `mount core.mem.{...};` (루트 재내보내기용) 또는 `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator`, `core.mem.arena`와 같은 명시적 하위 모듈.
- **`core.mem` vs `core.base` 선택 기준:** 애플리케이션 코드는 일반적으로 `core.prelude`에 포함된 [`core.base`](/ko/docs/stdlib/base)의 `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` 및 타입이 지정된 참조를 통해 할당합니다. 사용자 정의 할당자, 스코프 아레나, 락프리 해저드 보호 리더, 권한 감쇠 로직 또는 런타임 진단을 작성할 때 `core.mem`을 사용하십시오.

## 할당 전략 선택하기 {#choosing-an-allocation-strategy}

| 요구 사항 | 타입 / 모듈 | 범위 및 오버헤드 |
|---|---|---|
| 단일 힙 소유 값 | `Heap<T>` (`core.base` / prelude) | 단일 소유자, 결정적 소멸, CBGR 추적 |
| 태스크 간 소유권 공유 | `Shared<T>` / `Weak<T>` (`core.base` / prelude) | 원자적 참조 카운팅 + 순환 참조 방지용 약한 참조 |
| 함께 해제되는 일괄 요청/프레임 할당 | `GenerationalArena` (`core.mem.arena`) | 빠른 범프 할당 + 아레나 전체 `reset()` |
| 지연 해제를 동반한 락프리 동시 읽기 | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | 전역 락 없는 안전한 락프리 회수 |
| 원시 포인터의 읽기/쓰기/위임 권한 감쇠 | `CAP_*`, `delegate_capability` (`core.mem.capability`) | 명시적 권한 비트마스크 검사 |
| 사용자 정의 슬랩 / 크기 클래스 할당 | `LocalHeap`, `Segment` (`core.mem.allocator`) | 런타임 내부용 Mimalloc 스타일 73개 크기 클래스 |

## 빠른 시작 {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## 모듈 상태 {#module-status}

각 `core.mem` 소스 모듈은 소스 코드 내에 `@arch_module(..., lifecycle: Lifecycle.Definition)`
선언을 포함하며, `core-tests/mem/` 아래에 적합성 테스트를 갖추고 있습니다.
아래 표는 각 하위 모듈에 선언된 생명주기와 Tier 0(`--interp`) 및 Tier 1(`--aot`)에서의
현재 런타임 적합성 커버리지를 기록합니다.

| 기준 | 기호 | 의미 |
|---|---|---|
| **티어** | `--interp` ✓ / `--aot` ✓ | 두 티어 모두 모듈의 공개 표면을 실행합니다. `--interp`는 필수이며, `--aot`는 네이티브 동등성을 추적합니다. |
| **테스트 커버리지** | full / partial / none | "full"은 `core-tests/<x>/<y>/` 아래의 단위, 속성, 통합 및 회귀 스위트를 모두 요구합니다. |

### `core.mem` 모듈별 상태 {#core-mem-per-module-status}

이 표는 각 소스 파일에 선언된 `@arch_module` 생명주기와 `core-tests/mem/`의
테스트 커버리지 상태를 반영합니다.

| 파일 | 생명주기 | 티어 | 테스트 | 비고 |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/capability/` — 권한 비트, 마스크 및 감쇠 법칙 |
| `header.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/header/` — 32바이트 `AllocationHeader` 레이아웃 및 세대/에포크 접근자 |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/size_class/` — 크기 클래스 조회, 정렬 및 페이지 헤더 크기 계산 |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/thin_ref/` — 생성자 필드 왕복 변환, `.message()` 및 `.eq()`가 인터프리터에서 검증됨 |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/fat_ref/` — 32바이트 팻 참조 레이아웃 및 메타데이터 접근자 |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/hazard/` — 라이브 `hazard_stats()`, `force_reclaim_all()` 및 `cleanup_thread_hazards()`가 인터프리터에서 통과 |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/epoch/` — 읽기 및 쓰기 표면이 검증됨. 에포크 증가는 `current_epoch` 및 리셋 헬퍼와 동일한 스칼라 셀과 원자적 연산을 공유함 |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/allocator/` — 정적 형태 및 `Heap<T>` / `Shared<T>`를 통한 라이브 `cbgr_alloc` 왕복 변환. 경계 간 `realloc`, 컨텍스트 할당자 및 전체 AOT 스윕은 부분적임 |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — 상수, `ArenaConfig` 생성자(`default`, `fixed`, `custom`), `ArenaError` 배리언트 페이로드, 라이브 청크 단위 증가, 스냅샷/복원 및 리셋 생명주기 |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/segment/` — Mimalloc 스타일의 32 MiB 청크 |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/heap/` — 스레드 로컬 빠른 경로, 라이브 `Heap.new`, `HeapError` 배리언트, `HeapStats` 필드, `From<SegmentError>` 변환 및 OS 엔트로피 포인터 인코딩 키(`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/diagnostics/` — 읽기 전용 관측 표면 |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/cap_audit/` — 권한 전이 이벤트 |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/cap_audit_ring/` — 락프리 SPMC 링 |
| `mem_raw.vr` (`core.intrinsics.runtime` 소속) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` 및 원시 로드/스토어 프리미티브 — `core-tests/intrinsics/` 참조 |
| `mod.vr` (모듈 루트) | Definition | `--interp` ✓ · `--aot` 대기 | full | `core-tests/mem/mod/` — 모듈 루트 타입(`UseAfterFreeError`, `RevocationError`, `CbgrTier`), 실행 티어 접근자 및 `mount core.mem.{Name}`을 통한 포괄 재내보내기(`init_encoding_keys` 및 `encoding_keys_are_seeded` 포함) |

단위, 속성, 통합 및 회귀 스위트가 두 티어 모두에서 통과하면 모듈은
`--interp` ✓ · `--aot` ✓ 상태로 승격됩니다.

### 커버리지 경계 {#coverage-boundaries}

집중적인 반복자 대조군은 인터프리터와 네이티브에서 일치하는 결과를 보입니다:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

이것이 모든 반복자 어댑터나 생성자 경로를 입증하는 것은 아닙니다.
참조 티어, `Heap<T>`, 아레나 및 에포크 표면은 인터프리터 적합성 스위트를
갖추고 있으며, 네이티브 커버리지는 사용 중인 특정 API에 대해 별도로
확인해야 합니다. 정확한 범위는 `core-tests/mem/` 아래 각 모듈의 적합성
스위트를 참조하십시오.

## 파일별 API 표면 {#file-by-file-api-surface}

| 파일 | 포함된 내용 |
|---|---|
| `allocator.vr` | `Allocator` 프로토콜, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader`(32바이트 CBGR 메타데이터), `MemValidationError` / `ValidationError` 별칭, `FLAG_*` 비트 |
| `thin_ref.vr` | `ThinRef<T>`(16바이트), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>`(32바이트) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — 에포크 추적 및 무효화 콜백 |
| `capability.vr` | `MemCapability` + `CAP_*` 비트, 포함/감쇠/위임/철회/검증 헬퍼, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — 청크 단위 고정(pinning) 증가와 O(1) 세대 무효화를 지원하는 바이트 범프 아레나 |
| `segment.vr` | `Segment` — mimalloc 스타일의 32 MiB 가상 영역 |
| `size_class.vr` | 73-빈 크기 클래스 테이블(Mimalloc 스타일), `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — 스레드 로컬 할당, `init_encoding_keys` / `encoding_keys_are_seeded` 프리리스트 포인터 인코딩 키 |
| `diagnostics.vr` | 읽기 전용 `MemHeaderView` 관측 표면, `live_allocations` |
| `cap_audit.vr` | `CapEvent` 권한 전이 이벤트 타입 |
| `cap_audit_ring.vr` | `CapEvent`용 락프리 SPMC 링 버퍼, `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (`core.mem`이 아닌 `core.intrinsics.runtime` 소속) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — 모두 주소 기반 |

---

## 참조 — 3계층 모델 {#references-three-tiers}

### `ThinRef<T>` — 16바이트 {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // 비트 0-15: 권한 플래그, 비트 16-31: 에포크
};
```

`T: Sized`일 때 `&T`에 사용됩니다. `generation`과 `epoch_and_caps`는
참조 생성 시점에 고정되며, CBGR 검사는 검증 중 이를 할당의 `AllocationHeader`와
비교합니다. 네이티브 검증은 0이 아닌 세대, 에포크, 그리고 스냅샷과 현재 권한의
교집합을 읽기 전에 할당 레지스트리의 버킷 락 아래에서 라이브 할당 멤버십을
확인하므로, 할당자가 OS 페이지를 해제한 뒤에도 폴트를 방지합니다.
`ThinRef<T>.try_deref(&self)` 또는 `deref_thin`을 통한 검사된 역참조는
드롭될 때까지 모든 읽기에 걸쳐 게시된 해저드 슬롯을 유지하는 범위 한정 `affine`
`ThinRefGuard<T>`를 반환합니다.

참조는 **하위 비트에 권한, 상위 비트에 에포크**를 패킹합니다. `pack_epoch_caps`
(`capability.vr`)는 `((epoch as UInt32) << 16) | (caps as UInt32)`입니다.
직접 비트 시프트를 수행하지 말고 `unpack_epoch` / `unpack_caps` 또는
참조의 `.epoch()` / `.capabilities()` 접근자로 읽으십시오.

### `FatRef<T>` — 32바이트 {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // Byte로 타입 소거됨. 원소 타입은 `T`에 유지됨
    generation: UInt32,
    epoch_and_caps: UInt32,   // 비트 0-15: 권한, 비트 16-31: 에포크
    metadata: Int,            // 슬라이스 길이, dyn-프로토콜 vtable 포인터 등
    offset_from_base: UInt32, // 내부(interior) 참조의 경우 0이 아님
    reserved: UInt32,         // 슬라이스 저장 형식
};
```

슬라이스 스냅샷은 원소 개수와 원본 할당으로부터의 바이트 오프셋을 저장합니다.
저장 형식은 메모리상에서 원소들이 얼마나 떨어져 배치되는지를 기록합니다.
0은 8바이트 값 슬롯을 의미하고, 1, 2, 4, 8은 패킹된 정수를, `0x84`와 `0x88`은
패킹된 부동소수점 수를 의미합니다. 프로토콜 객체의 메타데이터는 vtable 포인터를
보유합니다. 슬라이스 연산은 `FatRef<[T]>`를 받습니다.

라이브 CBGR 할당에 대해 안전하지 않은(unsafe) `fat_ref_from_heap` 생성자는
할당 헤더에서 세대, 에포크 및 현재 권한을 읽습니다. 초기화된 원소 개수,
요청된 권한 및 실제 저장 형식을 전달하십시오. `slice_view`와 `split_at`은
해당 식별성을 보존하며, 중첩된 슬라이스를 포함하여 바이트 단위로 오프셋을 계산합니다.

원소에 접근할 때는 타입이 지정된 원본 백킹(backing)을 전달하십시오. `read_element`는
타입이 `Copy`를 구현하는 값을 복사합니다. 두 방문자(visitor) 함수는 단일 원소 슬라이스를
받으며, `with_element`에는 공유 참조를, `with_element_mut`에는 배타적 참조를 전달합니다.
다음 예제에서 쓰기는 원본 백킹의 인덱스 3에 도달합니다.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

철회(revocation) 역시 원본 백킹을 빌립니다. 철회 권한이 있으면 `snapshot.revoke(backing)`은
해당 세대의 모든 복사본과 하위 슬라이스를 무효화합니다. 반복된 철회는 오류를 반환합니다.

물리적 캐리어는 위와 같은 레이아웃을 가집니다. `FatRef<[Int]>.size`와 같은 바이트코드 질의는
이 C 표현에 대한 타깃 레이아웃 근거가 필요합니다. 해당 근거가 없는 이미지는
`unresolved declared type layout`을 보고합니다.

### `AllocationHeader` — 32바이트, 캐시 정렬 {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // 오프셋  0 — 페이로드 바이트(헤더 제외)
    alignment:      UInt16,   // 오프셋  4 — 요청된 정렬(<= 4096 검증됨)
    base_offset:    UInt16,   // 오프셋  6 — 헤더 주소 - malloc 베이스
    generation:     UInt32,   // 오프셋  8 — 원자적. 해제 시 증가(HOT)
    epoch_and_caps: UInt32,   // 오프셋 12 — 원자적. 하위 에포크, 상위 권한
    type_id:        UInt32,   // 오프셋 16
    flags:          UInt32,   // 오프셋 20
    ref_count:      UInt32,   // 오프셋 24 — 원자적. 할당은 1에서 시작
    total:          UInt32,   // 오프셋 28 — 전방 슬랙 + 헤더 + 페이로드
};
```

정확히 32바이트, 32바이트 정렬이며, 필드 순서가 곧 바이트 순서입니다 —
`ALLOCATION_HEADER_EPOCH_OFFSET`(12)과 `_CAPABILITIES_OFFSET`(14)은 리틀 엔디안
타깃에서 헤더의 `epoch_and_caps`에 직접 인덱싱합니다.
이 할당 헤더 표현은 참조 스냅샷과 다릅니다.
헤더 필드는 `load_epoch()`와 `load_capabilities()`를 통해 읽으십시오.
참조용 패킹/언패킹 헬퍼는 `ThinRef`와 `FatRef` 스냅샷에만 적용됩니다.

모든 CBGR 추적 할당의 앞에 배치됩니다. 헤더는 객체와 동일한 캐시 라인에
(또는 인접하여) 위치하므로 CBGR 검사는 대개 L1 캐시 히트로 처리됩니다.

### 참조 검증 {#reference-validation}

안전한 접근을 위해서는 검증 및 후속 메모리 접근 내내 할당 메타데이터가 살아 있어야
합니다. 라이브 할당의 경우 검사는 참조의 0이 아닌 세대 및 에포크를 할당 헤더와
비교한 다음, 참조의 권한을 소유자의 현재 권한과 교차(intersect)시킵니다.
읽기에는 Read가 필요하며, 변경에는 Write도 필요합니다. 철회된 권한은
더 오래된 스냅샷에서 필드 참조를 생성하더라도 복구할 수 없습니다.

Tier 1 네이티브 AOT에서 CBGR 검증(`verum_cbgr_validate_ref`, `verum_cbgr_check`,
`verum_cbgr_check_write`, `verum_cbgr_check_fat`) 및 철회(`verum_cbgr_invalidate`)는
세대, 에포크 또는 권한 필드를 읽기 전에 할당 레지스트리의 버킷 락 아래에서 라이브 할당
멤버십을 확인합니다. 락 아래에서 멤버십을 확인하면 매핑 해제되었거나 반환된 할당
(OS 매핑 해제된 대형 페이지 포함)에서의 폴트를 방지하고, 시그널 마스킹이나 검증 후
무검사 헤더 읽기 없이 동시 회수 TOCTOU 경쟁을 제거합니다. 인터프리터 역시
브리지 할당 헤더를 읽기 전에 자체 할당 레지스트리를 확인합니다.

런타임 설계는 15 ns 미만의 CBGR 검사를 목표로 합니다. 이는 성능 예산이며,
모든 백엔드에 대한 보장이나 메모리 안전성 증명은 아닙니다.

---

## `Heap<T>` — 고유 소유 할당 {#heap-unique-owned-allocation}

`Heap<T>`와 `Shared<T>`는 `core.mem`이 아니라 `core.base.memory`에 선언되어 있으므로
`core.base`에서 마운트하십시오(`mount core.base.{Heap, Shared};`).
이들의 레이아웃이 CBGR 3요소(`ptr`, `generation`, `epoch`)이고 모든 연산이
`core.mem`의 할당자를 거치기 때문에 여기에서 문서화합니다.

```verum
Heap.new(value) -> Heap<T>                      // OOM 시 패닉
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### 소유권 {#ownership}

`Heap<T>`는 아핀(affine) 소유자를 가집니다. 값 전달(by-value) 인자는 해당 소유자를
이전합니다. `&Heap<T>` 또는 `&mut Heap<T>`로 빌리면 소유권은 호출자에게 남습니다.
`let item = Heap.new(value)`와 같은 타입 추론 바인딩도 명시적 타입 바인딩과 동일한
소유권 계약을 따릅니다.

`into_raw`는 할당을 호출자에게 이전합니다. 이를 다시 회수하려면 동일한 포인터를
원래 원소 타입과 함께 `Heap.from_raw`에 정확히 한 번 전달하십시오.

힙은 함수나 클로저를 소유할 수 있습니다. 저장된 시그니처에는 매개변수 및 반환 타입,
요구되는 컨텍스트, 그리고 함수의 중단(suspend) 가능 여부가 포함됩니다. 다른 시그니처를
기대하는 연산은 저장된 콜백이 해제되기 전에 실패합니다. 클로저는 마지막 소유자가
해제할 때까지 캡처된 값을 살아 있게 유지합니다.

`List<Heap<T>>`는 삽입된 각 할당을 소유합니다. 이름이 지정된 힙 값을 `push`에 전달하면
리스트가 읽히기 전에 제출 함수가 반환되는 경우를 포함하여 해당 할당을 해제할 책임이 이전됩니다.

### 내부 검사 {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // 누수 처리. 정적 수명 mut 참조 반환
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // 참조가 아닌 헤더의 에포크
```

### 구현 프로토콜 {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone`(`T: Clone`인 경우),
`Debug`, `Display`(둘 다 `T`가 구현한 경우), `Eq`, `Ord`, `Hash`,
`Default`(`T: Default`인 경우).

선언된 `Heap<T>.clone()` 구현은 `T.clone()`의 결과를 담는 새 `Heap`을 할당합니다.
새 할당은 해당 결과를 재귀적으로 독립시키지 않습니다. 중첩된 참조와 `Shared` 핸들은
각자의 클론 계약에 명시된 공유를 유지합니다.
[복사 깊이](/ko/docs/language/memory-model#copy-depth)를 참조하십시오. `T: Clone`만으로는
깊이 격리된 스냅샷이나 모든 백엔드에서의 지원을 보장하지 않습니다.

인터프리터는 네이티브 CBGR 할당에 대한 명시적 `Heap.clone()`을 캐리어 레이아웃 진단으로
거부합니다. 네이티브 CBGR 할당은 인터프리터에서 `Heap.clone()`을 지원하지 않습니다.
[인터프리터 캐리어 검사](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — 원자적 참조 카운팅 {#shared-atomically-ref-counted}

`Shared.new(value)` 호출이 성공할 때마다 별도의 할당이 생성됩니다.
핸들을 복제(clone)하면 동일한 할당에 대한 강한 소유자(strong owner)가 추가됩니다.
`s`가 유일한 소유자로 시작한 경우 `let copy = s.clone();`에 대해 `s.ptr_eq(&copy)`는
`true`를 반환합니다. 강한 참조 카운트는 1에서 2로 증가하고 `copy`가 스코프를 벗어나면
다시 1로 돌아옵니다.

자체 `Shared<T>`를 선언하는 모듈은 `mount core.base.memory.Shared as SharedAllocation;`으로
표준 타입을 가져올 수 있습니다. 해당 모듈에서 `SharedAllocation.new(37)`은 표준 생성자를
호출하고 `Shared.new(36)`은 로컬에 선언된 생성자를 호출합니다.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // 참조 카운트 증가
s.downgrade() -> Weak<T>            // 강한 참조 카운트를 증가시키지 않음
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1. weak에 대해서는 아무것도 보장하지 않음
s.get_mut() -> Maybe<&mut T>        // strong == 1 이고 weak == 0 일 때 Some
s.make_unique() -> &mut T           // 쓰기 시 복사(clone-on-write). T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // 유일할 때 Ok
s.ptr_eq(&other) -> Bool            // 같은 값인지가 아니라 같은 할당인지 확인
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

두 조건은 다릅니다. 단일 `downgrade()` 이후 `is_unique()`는 여전히 `true`이지만
(강한 참조 카운트가 아직 1이므로), 약한 관측자(weak observer)가 존재하기 때문에
`get_mut()`은 `Maybe.None`을 반환합니다.

`Weak<T>`는 동일한 3요소를 전달하며 값을 살아 있게 유지하지 않습니다:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // 대상이 살아 있는 동안 Some
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

약한 핸들을 복사하면 `weak_count()`가 1 증가합니다. 해당 복사본을 드롭하면
관측자 하나가 해제됩니다. 마지막 강한 소유자가 드롭된 후에도 다른 관측자들에게
할당이 계속 유효하게 남을 수 있으며, 이때 `upgrade()`는 `Maybe.None`을 반환합니다.

---

## 할당자 프로토콜 {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

이 시그니처에서 핵심적인 두 가지 사실은 다음과 같습니다:

* 이 프로토콜은 `Layout`이 아니라 **`size`와 `align`을 별도로** 받습니다 —
  `Layout`은 컨테이너 코드에서 사용하는 헬퍼 타입이지 이 프로토콜의 일부가 아닙니다.
* `alloc`은 단순 포인터가 아니라 **3요소 튜플** `(ptr, generation, epoch)`을
  반환합니다. 이는 헤더를 다시 읽어 들이지 않고 할당자의 응답 자체로부터 검증된
  `ThinRef`를 직접 구성하는 데 필요한 포인터, 세대(generation), 에포크(epoch)
  구성 요소입니다.

`GlobalAllocator`가 기본 구현이며, 아래의 `cbgr_alloc` 계열 함수로 전달됩니다.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // 바이트
    public align_: Int,   // 바이트(2의 거듭제곱)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // 잘못된 입력 시 패닉
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // 실패 가능
    fn from_size(size: Int) -> Layout                       // 자연 정렬
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // [T; N] 레이아웃
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // 순차 레이아웃
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align`은 유효하지 않은 정렬(0 이하 또는 2의 거듭제곱이 아님)이나
음수 크기에 대해 패닉을 일으킵니다 — 모든 신뢰 경계(FFI, 역직렬화된 입력)에서는
`try_from_size_align`을 사용하십시오.

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // 사람이 읽을 수 있는 메시지
```

`Display`(`.message()`를 통해 라우팅), `Debug` 및 `Eq`(배리언트별 비교,
페이로드가 있는 배리언트는 페이로드 비교)를 구현합니다.

### 기본 할당자 — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

원시 해제와 크기 변경에는 unsafe 스코프가 필요합니다. 호출자는 라이브 블록을
배타적으로 소유하고, 크기 변경 시 원래 크기를 제공하며, 성공 시 이전 주소의 모든
사용을 종료해야 합니다. 크기 변경에 실패하면 원래 할당은 그대로 유효하게 남습니다.
`cbgr_dealloc`은 할당 헤더에서 크기를 읽습니다.

### 컨텍스트 범위 할당자 {#context-scoped-allocator}

함수가 호출자의 할당자를 사용하려면 `using [AllocationContext]`를 선언합니다.
`provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`로
인스턴스를 바인딩합니다. 중첩된 스코프는 자체 인스턴스를 공급할 수 있으며,
해당 스코프를 벗어나면 감싸고 있던 상위 제공자가 복원됩니다.

`alloc`, `alloc_zeroed` 및 `realloc`은 쓰기 가능한 원시 포인터, 할당 세대 및 에포크를
반환합니다. 포인터는 동일한 할당자에게 되돌려 주십시오. `MemStackAllocator`의 경우
`reset()`은 예약된 바이트를 재사용 가능하게 만들고 `shutdown()`은 백킹 블록을 해제합니다.
먼저 남아 있는 모든 포인터의 사용을 끝내십시오. 아레나는 하나의 소유자를 가지며,
아레나를 드롭하면 백킹 블록이 해제됩니다.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

고정 너비 원시 스토어(`store_byte`, `store_i32`, `store_i64` 및 원시 `*ptr = value`)는
Tier 0뿐만 아니라 Tier 1 AOT에서도 네이티브로 로컬 슬롯 쓰기 권한을 추적하여,
읽기 전용 빌림에서 파생된 포인터를 통한 쓰기를 거부하는 동시에 `retain_copy` 전반에서
유지된 할당 쓰기 권한은 보존합니다.

### 슬랩 힙 통계 {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)`는 명시적 힙을 생성합니다(`TieredAllocator`,
`SimpleAllocator`, `MemStackAllocator`와 함께 제공됨). 이 힙의
`stats() -> AllocStats` 스냅샷은 성공한 할당 수, 해제 수, 직접 대형 매핑 수,
누적 요청 바이트 및 현재 매핑된 슬랩 페이지 수를 집계합니다. 프로세스 전체의
`mapped_slab_pages()`는 이러한 힙 전반에 걸쳐 슬랩 매핑 수를 집계합니다. 빈 페이지는
재사용을 위해 매핑된 상태로 유지될 수 있습니다. 반환된 슬롯을 수집하고 빈 페이지를
매핑 해제하려면 소유자에서 `release_empty_pages()`를 호출하십시오. 성공 결과는
해제된 페이지 수를 반환합니다.

`cbgr_alloc` 또는 `cbgr_realloc`에서 직접 얻은 라이브 블록의 경우, 안전하지 않은
`get_header_from_ptr`이 인라인 CBGR 헤더를 읽습니다.

---

## 정렬 {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

`is_aligned(value, align)`은 존재하지 않으므로 `align_down(value, align) == value`로
검사하십시오. 포인터 수준의 술어는 `core.intrinsics.memory`(`ptr_is_aligned`,
`ptr_is_aligned_to`)에 있습니다.

---

## 해저드 포인터 {#hazard-pointers}

읽기 작업자는 `acquire_hazard(ptr)`을 호출하고, 포인터를 제공한 공유 소스를 다시 확인한 뒤,
접근하는 내내 반환된 `HazardGuard`를 살아 있게 유지합니다. 각 스레드는 최대 8개의 가드를
보유할 수 있습니다. 가드를 드롭하면 순서와 무관하게 슬롯이 즉시 재사용 가능하도록 해제됩니다.
소유권을 소비하는 `guard.release()` 메서드는 보호를 명시적으로 종료하며, `guard.release_in_place()`는
게시를 멱등적으로 해제합니다(`ThinRefGuard<T>`와 같은 래퍼의 드롭에서 사용됨).

소유 스레드는 `unsafe { retire_hazard(ptr, size); }`를 정확히 한 번 호출하기 전에 공유 게시에서
할당을 제거합니다. `core.mem.allocator.cbgr_alloc` 또는 저수준 내장 함수 `core.intrinsics.runtime.cbgr.cbgr_allocate`에서
얻은 블록과 원래의 양수 크기를 전달하십시오. 스캔은 해당 주소를 보호하는 마지막 가드가 드롭된 후 기반 CBGR 저장소를
해제합니다. `force_reclaim_all()`은 모든 스레드의 보류 중인 회수를 스캔합니다.
`cleanup_thread_hazards()`는 호출 스레드의 등록을 해제합니다. 여전히 살아 있는 가드는
해당 할당을 계속 보호합니다.

`ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` 또는
`deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>`를 통한
검사된 역참조는 범위 한정 `affine` `ThinRefGuard<T>`를 반환합니다(`Deref<Target = T>`,
`as_ref`, `as_ptr`, `release` 및 `Drop` 구현). 널 포인터와 읽기 권한 누락을 거부한 후,
`try_deref`는 AOT를 포함한 모든 실행 티어에서 전체 세대 및 에포크 검증을 실행하기 전에
(널만 확인하는 우회 없이) `SeqCst` 순서로 해저드 포인터를 게시하며, 가드가 드롭될 때까지
모든 읽기에 걸쳐 `ThinRefGuard<T>` 내부에 게시된 해저드 슬롯을 유지합니다. `*guard` 또는
`guard.as_ref()`를 통해 파생된 빌림은 가드의 스코프에 정적으로 구속됩니다(`E312`가
탈출하는 빌림을 거부함). `Heap<T>.drop`과 `cbgr_dealloc`은 `core.mem.hazard`를 통해
회수를 조율합니다. 세대는 즉시 철회되는 반면 페이로드 소멸과 물리적 해제는 모든 활성
해저드 가드가 해제될 때까지 지연되며, 마지막 보호 가드가 드롭될 때 결정론적으로 회수됩니다.

### 해저드 도메인, 가드 및 CBGR 회수 API {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats`, `force_reclaim_all`은 `core.mem`에서 재내보내집니다. `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` 및 튜닝 상수는 `core.mem.hazard`에서 직접 마운트하십시오.

```verum
// 프로세스 전역 해저드 도메인 핸들 (core.mem.hazard에서 마운트)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; 이전 에포크 반환
    public fn current_epoch(&self) -> Int;   // Acquire 로드
}

// 빠른 경로 확인: 어떤 스레드라도 해저드 포인터를 게시한 적이 있으면 true
public fn hazard_domain_active() -> Bool;

// 아핀(affine) 단일 슬롯 게시 가드
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // 멱등적; 보류 중인 회수가 있으면 재수거 트리거
}

// 획득, 회수, 재수거 및 스레드 정리
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| 함수 | 동작 |
|---|---|
| `retire_hazard(ptr, size)` | CBGR 세대를 무효화하고 지연된 `cbgr_deallocate`를 위해 `ptr`(`cbgr_alloc` 또는 `core.intrinsics.runtime.cbgr.cbgr_allocate`에서 할당)을 큐에 넣습니다. `RETIRED_THRESHOLD`에 도달하면 `force_reclaim_all()`을 트리거합니다. `ptr`이 널이거나 `size <= 0`이면 패닉을 일으킵니다. |
| `retire_cbgr_raw(ptr)` | `cbgr_dealloc`에서 사용됩니다. 활성 해저드 도메인이 없으면 `cbgr_deallocate`로 직접 빠른 경로를 타며, 그렇지 않으면 세대를 철회(`SeqCst`)한 뒤 보호되지 않은 경우 즉시 해제하고, 살아 있는 `HazardGuard`가 `ptr`을 고정 중이면 큐에 넣습니다. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | `Heap<T>.drop`에서 사용됩니다. 먼저 세대를 철회(`SeqCst`)한 다음, 보호되지 않은 경우 `drop_fn(ptr)`과 `cbgr_deallocate`를 즉시 실행하고, 그렇지 않으면 마지막 보호 가드가 드롭될 때까지 페이로드 소멸과 해제를 모두 지연합니다. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | 해저드 도메인의 에포크 카운터를 원자적으로 증가시키거나 읽습니다(`AcqRel` / `Acquire`). |

### 관측성 — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // 모든 스레드에 걸쳐 보호되는 고유한 비-널 주소 수
    retired_count:   Int,    // 모든 스레드에 걸쳐 보류 중인 회수 수
    thread_count:    Int,    // 등록된 스레드 수
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### 상수 {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // 스레드당 슬롯 수
const RETIRED_THRESHOLD:          Int = 64;     // 스캔 비용 분할 상환
const MAX_THREADS:                Int = 256;    // 전역 상한
```

---

## 에포크 관리자 {#epoch-manager}

`global()` 생성자가 아닌 `GLOBAL_EPOCH` 정적 변수를 통해 접근하는 단일 전역 관리자입니다:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// 동일한 정적 변수에 대한 모듈 수준 래퍼 — 이쪽을 권장합니다.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

전역 에포크와 순환(wraparound) 카운터는 세대 변경을 기록하는 동일한 관리자로부터 읽습니다.
에포크가 증가하면 등록된 콜백을 호출하기 전에 먼저 카운터를 갱신합니다. 관리자는 락 아래에서
콜백 목록의 스냅샷을 찍고 콜백을 호출하기 전에 락을 해제합니다. 콜백을 제거하면 이후 스냅샷에
포함되지 않습니다.

`MemHeaderView.from_header(&header)`는 스냅샷 생성 시점의 할당 플래그를 캡처합니다.
이후 헤더가 변경되더라도 해당 스냅샷에서 `flags()`를 호출하면 캡처된 값을 반환합니다.

에포크 일치는 스냅샷 검증의 별도 부분입니다. 인터프리터 브리지 할당자와 네이티브 CBGR 할당자는
유한한(bounded) 세대 발급기를 사용합니다. 할당은 순환(wrap)하는 대신 고갈을 거부하며, 할당을
회수하면 해당 세대를 0으로 설정합니다. 명시적 세대 요청도 동일한 발급기를 사용하며 고갈 시
런타임 실패를 발생시키고, 기존 할당을 철회하지는 않습니다. 이러한 규칙이 해제된 메타데이터에
대한 접근을 안전하게 만드는 것은 아닙니다.

표준 라이브러리 에포크 관리자의 동작은 다음과 같습니다:

* 카운터는 **`UInt64`**이지만 하위 16비트만 참조에 전달됩니다 — 이것이 `epoch_and_caps`의
  `EPOCH_MAX: UInt16 = 0xFFFF` 절반에 해당합니다.
* 타이머가 아니라 무언가가 `increment_epoch()`를 호출할 때 증가합니다.
  `DEFAULT_SYNC_INTERVAL = 1000`은 밀리초가 아니라 스레드별 `EpochCache`에서 다시 로드하기
  전까지의 **검사 횟수**입니다.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// 결정론적 테스트 전용 에포크 제어
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## 권한(Capabilities) {#capabilities}

`core.mem.capability`(`core.mem`에서 전체 재내보내기됨)는 모든 `ThinRef`와 `FatRef`의 하위 16비트에 실리는 단조 권한 격자를 정의합니다. 권한은 감쇠(축소)만 가능하며, 한 번 제거된 권한은 더 높은 권한을 가진 소유자로부터 새 참조를 생성하지 않고는 복구할 수 없습니다.

```verum
// 권한별 원시 비트플래그.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // 비트 8..15는 미할당

// 위 비트를 기반으로 정의된 명명된 조합.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// 8개의 메모리 권한 비트에 대한 타입 안전 래퍼.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### 권한 헬퍼 (`core.mem.capability`) {#capability-helpers-core-mem-capability}

아래의 모든 헬퍼 함수는 `core.mem`에서 재내보내집니다:

| 범주 | 함수 | 의미 |
|---|---|---|
| **포함 여부** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `(flags & cap) != 0`일 때 `true`입니다. |
| **포함 여부** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `required`의 모든 비트가 `flags`에 존재할 때 `true`입니다. |
| **감쇠** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | `flags & mask`에 해당하는 비트만 유지합니다(단조 축소). |
| **감쇠** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | 지정된 비트를 지웁니다(`flags & !to_remove`). |
| **술어** | `can_delegate(flags: UInt16) -> Bool` | `CAP_DELEGATE`를 검사합니다. |
| **술어** | `can_revoke(flags: UInt16) -> Bool` | `CAP_REVOKE`를 검사합니다. |
| **술어** | `is_borrowed(flags: UInt16) -> Bool` | `CAP_BORROWED`를 검사합니다. |
| **술어** | `can_mutate(flags: UInt16) -> Bool` | `CAP_MUTABLE`과 `CAP_WRITE` **모두**를 요구합니다. |
| **술어** | `can_execute(flags: UInt16) -> Bool` | `CAP_EXECUTE`를 검사합니다. |
| **위임** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | `can_delegate(parent_caps)`이고 `has_all_capabilities(parent_caps, requested)`일 때만 `Maybe.Some(requested)`를 반환하며, 그렇지 않으면 `Maybe.None`을 반환합니다. |
| **철회** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | `can_revoke(caps)`일 때만 `Maybe.Some(caps & !to_revoke)`를 반환하며, 그렇지 않으면 `Maybe.None`을 반환합니다. |
| **프리셋** | `owned_capabilities() -> UInt16` | `CAP_OWNED`를 반환합니다. |
| **프리셋** | `shared_borrow_capabilities() -> UInt16` | `CAP_BORROW_SHARED`를 반환합니다. |
| **프리셋** | `mutable_borrow_capabilities() -> UInt16` | `CAP_BORROW_MUT`를 반환합니다. |
| **검증** | `validate_read(flags: UInt16) -> Bool` | `CAP_READ`를 요구합니다. |
| **검증** | `validate_write(flags: UInt16) -> Bool` | `CAP_WRITE`와 `CAP_MUTABLE`을 모두 요구합니다. |
| **검증** | `validate_execute(flags: UInt16) -> Bool` | `CAP_EXECUTE`를 요구합니다. |
| **패킹** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | 비트 16..31에 에포크를, 비트 0..15에 권한을 패킹합니다. |
| **패킹** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | 참조 워드에서 상위 16비트 에포크를 추출합니다. |
| **패킹** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | 참조 워드에서 하위 16비트 권한을 추출합니다. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // CAP_DELEGATE 없음

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

참조의 `epoch_and_caps` 필드 **하위** 16비트에 내장됩니다 — `unpack_caps`는
`(epoch_and_caps & 0xFFFF) as UInt16`입니다.
`Database with [Read]`는 `CAP_READ`만 설정된 참조로 컴파일되며, 쓰기 메서드를
호출하려고 하면 메서드가 요구하는 권한 집합에 대한 컴파일 타임 검사에 걸립니다.

---

## `GenerationalArena` {#generationalarena}

슬롯맵이 아니라 **바이트 기반 범프 아레나**입니다. 제네릭이 아니며, 타입이 지정된 핸들 대신
원시 주소(`Int`)를 반환하고, `ArenaHandle`, `insert`, `get` 또는 `remove`가 없습니다.
개별 해제는 지원하지 않으며, `reset()`은 회수된(retired) 청크를 모두 해제하고 활성 버퍼를
재사용하며 단일 공유 세대 카운터를 증가시켜 아레나를 가리키는 모든 미해결 참조를 한 번에
무효화합니다.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // 주소. 실패 시 0
a.alloc_aligned(size: Int, alignment: Int) -> Int // 이 경로에서는 자동 확장 없음
a.reset()                     // 회수된 청크 해제, 활성 버퍼 재사용, 세대 증가
a.destroy()                   // 모든 청크를 해제하고 아레나를 파괴됨으로 표시

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// 단일 세대 내에서 청크 경계를 넘어 범프 위치를 저장하고 롤백합니다.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // 오래되었거나 중간에 reset()이 실행된 경우 false
```

### 청크 단위 고정 증가 {#chunked-pinning-growth}

`GenerationalArena.new(capacity)`는 `ArenaConfig.fixed(capacity)`를 통해 고정 크기
아레나를 생성합니다. 확장 가능한 `ArenaConfig`(`ArenaConfig.default()` 또는
`ArenaConfig.custom(initial, max, growth)` 등)로 생성한 경우 `alloc(size)`는
**청크 단위 고정 증가(chunked pinning growth)**를 사용합니다. 활성 청크가 요청을 충족할 수
없을 때 아레나는 이전 메모리를 재배치하거나 해제하지 않고 0으로 초기화된 새 청크를 할당하여
이전 청크를 제자리에 고정합니다. 따라서 기존 원시 포인터와 내부 `ArenaRegion` 핸들은
`restore()`로 되감기거나 `reset()`으로 무효화되거나 `destroy()`로 해제될 때까지 정확한
주소에 유효하게 유지됩니다.

- `alloc(size)`는 모든 라이브 청크에 걸쳐 최대 `config.max_capacity`까지 확장됩니다.
  `ArenaConfig.custom`에서 `max_capacity == 0`을 설정하면 **무제한 확장**(OS 할당 및
  정수 범위로만 제한됨)이 선택됩니다.
- `alloc_aligned(size, alignment)`는 자동 확장을 트리거하지 **않습니다** — 정렬된 할당이
  활성 청크의 용량을 초과하거나 `alignment`가 0 이하이거나 2의 거듭제곱이 아니면 `0`을
  반환합니다. `ARENA_ALIGNMENT` 이상의 정렬이 필요한 할당이 있다면 초기 용량을 미리
  충분히 크게 잡으십시오.
- `used()`와 `capacity()`는 **모든 라이브 청크**(활성 청크 + 회수되어 고정된 청크)에
  걸친 합계를 보고합니다.
- `remaining()`은 확장 전 **활성 청크의** 남은 바이트(`active_capacity - active_used`)를
  보고합니다.
- `contains_ptr(ptr)`은 활성 청크와 모든 회수되어 고정된 청크 모두에서 주소 포함 여부를
  확인합니다(주소 확인만 수행하며 세대는 검증하지 않습니다).

### 스냅샷, 리셋 및 해제 {#snapshots-reset-and-teardown}

`snapshot()`은 청크 전반에 걸친 아레나의 위치(총 사용 바이트, 활성 청크 인덱스,
활성 청크 오프셋, 할당 횟수, 세대 및 되감기 리비전)를 캡처합니다. 스냅샷 이후 아레나가
확장되었을 때 `restore(snap)`은 청크 경계를 넘어 되감습니다. 즉, 활성 청크와 더 최신의
회수된 청크를 해제하고 스냅샷의 청크를 활성 상태로 복원하며 범프 포인터와 `alloc_count`를
롤백합니다. 스냅샷이 오래된 경우(다른 아레나, 중간의 `reset()` 또는 `destroy()`,
또는 폐기된 되감기 분기의 스냅샷) `restore`는 `false`를 반환합니다.

`restore`는 세대를 증가시키지 **않고** 되감으므로, 롤백된 범위로의 원시 참조는 CBGR 세대
검사에 실패하는 대신 주소 무효 상태가 됩니다(해제된 청크는 매핑 해제됨). 내부 `ArenaRegion`
핸들 역시 되감기 리비전을 기록하여 폐기된 할당이 되살아나지 않도록 합니다. `reset()`이
바로 CBGR이 오래된 참조를 감지하도록 세대를 전진시키는 연산입니다. 이 연산은 모든 회수된
청크를 해제하고, 회수 집계를 0으로 초기화하며, 활성 버퍼를 재사용할 수 있도록 매핑된 상태로
유지한 채 활성 버퍼의 범프 포인터와 `alloc_count`를 `0`으로 리셋하고, `generation`과
`reset_count`를 증가시킵니다.

`GenerationalArena`에는 `Drop` 구현이 없습니다. 회수된 청크와 활성 버퍼를 모두 해제하고
아레나를 파괴된 상태(`is_destroyed() == true`)로 표시하려면 `destroy()`를 명시적으로
호출하십시오.

`GenerationalArena`는 `Allocator`를 구현하지 **않습니다** — 특정 스코프에 범프 할당자를
설치하려면 `MemStackAllocator`를 사용하십시오([컨텍스트 범위 할당자](#context-scoped-allocator)
참조).

아레나는 다음과 같은 경우에 관용적으로 사용됩니다:
- AST 트리(파서 수명)
- 게임 엔진 객체(프레임 단위 스코프)
- 요청 범위 데이터(웹 서버 작업)

### 구성 — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // 바이트
    max_capacity:     Int,    // 바이트. 0 = 무제한 확장
    growth_factor:    Int,    // 백분율. 200 = 확장 시 2배
};
```

| 생성자 | 초기 / 최대 / 증가율 |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (확장 없음) |
| `ArenaConfig.custom(initial, max, growth)` | 명시적 바이트 지정. `max == 0`이면 무제한 확장 허용 |

### 오류 — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // 사람이 읽을 수 있는 포매터
```

`Display`(`.message()`를 통해 라우팅), `Debug`(배리언트와 페이로드 중괄호 렌더링),
`PartialEq` 및 `Eq`를 구현합니다.

### 상수 {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = 2배
const ARENA_ALIGNMENT:        Int = 8;            // 64비트 워드
const ARENA_GEN_INITIAL:      Int = 1;            // CBGR GEN_INITIAL과 일치
```

---

## 세그먼트 할당자(내부) {#segment-allocator-internal}

```verum
// 분할 상수
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// 슬라이스 상태 바이트
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// 세그먼트 종류
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // 별칭
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // 슬라이스별 SliceInfo와 함께 제공
```

할당은 약 12.5% 간격으로 배치된 `BIN_COUNT` (73)개의 크기 클래스로
그룹화됩니다(`size_class.vr`의 `SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`,
`QUEUE_COUNT`, `SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats`, 그리고 헬퍼
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent`). 작은 객체는 `segment_alloc`을 통해 스레드 로컬
세그먼트에서 할당되며, 중형/대형 할당은 별도로 기록·관리됩니다.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// 생명주기
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// 프리리스트 포인터 인코딩 키 (`core.mem`에서 재내보내기)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// 할당 (Tier-0: 직접 호출보다 CBGR `cbgr_alloc` 사용)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// 관측성
get_heap_stats() -> HeapStats
```

`heap_alloc`은 `(ptr, generation, epoch)`를 반환합니다. 슬랩 할당의 경우 세대는 페이지의
기본 세대에 슬롯 카운터를 더한 값입니다. 전용 초대형(huge) 할당은 세그먼트 헤더에서 두 값을
가져옵니다. 저장한 세대와 에포크를 `heap_free_validated`에 전달하십시오. 각 힙 연산은
호출 기간 동안 현재 스레드의 힙을 빌립니다. `get_heap`으로 가변 참조를 얻은 호출자는 다음
힙 연산이나 종료 전에 참조를 해제해야 합니다. 첫 번째 할당은 OS로부터 현재 스레드 ID를
얻습니다. ID를 얻을 수 없으면 `ThreadIdUnavailable`이 발생합니다. 통계를 읽는 것은
초기화되지 않은 힙을 건드리지 않습니다.

`init_encoding_keys()`는 `core.sys.common.random_bytes`를 통해 OS 엔트로피 소스로부터
프로세스 힙 포인터 인코딩 키(`ENCODE_KEY`)를 시드하며, 최대 2회의 비영(non-zero) 재시도를
수행하고 원자적 compare-and-swap(`AcqRel`/`Acquire`)으로 키를 설치합니다. 이 호출은
멱등적이며, 초기화된 각 슬랩 페이지가 자신이 선택한 키를 소유하므로 엔트로피 소스를
재시도하더라도 기존 프리리스트 링크가 무효화되지 않습니다. `encoding_keys_are_seeded() -> Bool`은
키 비트를 전혀 노출하지 않고 프로세스 힙 포인터 인코딩 키가 시드되었는지 여부를 보고하는
1비트 상태 술어입니다. 두 함수 모두 `core.mem`에서 재내보내집니다.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // 모든 필드가 0 — 부트스트랩 초기화자
```

### 오류 — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | 사람이 읽을 수 있는 메시지 |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | `From` 구현 |

`Display`(`.message()`를 통해 라우팅), `Debug` 및 `Eq`(배리언트별 비교,
페이로드가 있는 배리언트는 페이로드 비교)를 구현합니다.

### 상수 {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (락프리 빠른 경로)
const PAGE_HEADER_SIZE:          Int    = 128;   // size_class.vr에 선언됨
                                                 // (blocks_per_page가 사용함)

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

각 스레드는 자체 힙을 소유합니다. 스레드 간(cross-thread) 해제는 반환된 블록을 해당 블록을
소유한 페이지의 원자적 리스트에 추가합니다.

각 슬랩 페이지는 헤더를 위해 128바이트(`PAGE_HEADER_SIZE`)를 예약하여
`HeapPageHeader`를 저장합니다. 연속된 블록 저장소 뒤에는 블록당 1바이트의
세대 바이트가 뒤따릅니다. `blocks_per_page(bin)`은 두 영역을 모두 고려합니다. 64 KiB 페이지는
8바이트 블록 7,267개를 수용합니다.

`PageQueue.peek()`은 앞쪽 페이지의 매핑된 주소를 반환합니다. 안전하지 않은 메서드 `push_front`,
`push_back` 및 `remove`는 배타적으로 소유된 큐를 요구합니다. 연결된 페이지는 제거될 때까지
동일한 주소에 매핑된 상태를 유지해야 합니다. 다른 큐에 속한 페이지를 제거하면 `false`를
반환하고 두 큐를 모두 그대로 유지합니다.

---

## CBGR 오류 타입 {#cbgr-error-types}

참조 검증 표면은 두 가지 오류 타입인 `UseAfterFreeError` 레코드와 4개 배리언트 `RevocationError` 합 타입을 반환합니다.

### `UseAfterFreeError` — 레코드 타입 {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()`은 참조에 저장된 세대와 에포크를 반환합니다.
`actual_snapshot()`은 검사가 두 값을 모두 관측했을 때 `Maybe.Some((generation, epoch))`를
반환합니다. 널 참조, 권한 거부, 소유자 불일치 또는 불리언만 반환한 할당 검사는 `Maybe.None`을
담습니다. `type_name()`은 값 타입을 식별합니다. `message()`는 거부 사유를 설명합니다.
`Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

관측된 두 값이 모두 있을 때는 `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`을
사용하십시오. `null_pointer(type_name)`과 `capability_violation(capability, type_name)`은
해당 진단을 생성합니다. `Display`와 `Debug`는 메시지를 포함합니다.

### `RevocationError` — 4개 배리언트 합 타입 {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

`Display`, `Debug`, `PartialEq` 및 `Eq`를 구현합니다.

---

## 권한 감사 링 {#capability-audit-ring}

CBGR 시스템은 모든 권한 상태 전이를 `CapEvent`로 기록하여 락프리 단일 생산자 / 다중 소비자
링(`cap_audit_ring.vr`)에 커밋합니다. 관측자(패닉 사후 처리기, 런타임 모니터 및 디버거 UI)는
`recent(n)`을 통해 최근 이벤트를 읽습니다.

### `CapEventKind` — 6개 배리언트 태그 {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // 권한 철회 (예: write→read)
    | Attenuate      // 권한 축소 (부분집합 유지)
    | RefIncr        // 참조 카운트 증가
    | RefDecr        // 참조 카운트 감소
    | GenBump        // 세대 필드 증가 (해제 경로)
    | EpochAdvance   // 순환 방지용 에포크 증가
    ;
```

### `CapEvent` — 8개 필드 레코드 {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // 커밋 시 링이 할당. 0 = 미커밋
    ptr_id:              UInt64,    // 안정적인 ID로서의 CBGR 사용자 포인터 주소
    generation_before:   UInt32,
    generation_after:    UInt32,    // 이벤트가 세대를 증가시키지 않으면 동일
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // 이벤트가 권한을 건드리지 않으면 동일
    timestamp_ns:        UInt64,    // 단조 증가 시계. 미지원 시 0
};
```

마지막 필드는 에포크가 아니라 **타임스탬프**입니다 — 링은 전이가 발생한 시점을 기록하며,
에포크는 이벤트의 일부가 아닙니다.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | seq=0 반환 |
| `event.bumped_generation() -> Bool` | Revoke + GenBump에 대해 true |


`bumped_generation()`은 차이(diff) 기반이 아니라 **종류(kind) 기반**입니다. 즉, 전후 세대 값이
우연히 다른지 여부와 관계없이 종류가 `Revoke`이거나 `GenBump`일 때만 `true`를 반환합니다.
이러한 의도 기반 의미론은 문서 주석 계약과 일치하며 감사 스위트에 고정되어 있습니다.

### 링 API {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // 효율적인 나머지 연산을 위한 2의 거듭제곱

is_enabled() -> Bool
enable()                                         // 멱등적
disable()
count() -> UInt64                                // 리셋 이후 예약된 마지막 시퀀스
recent(n: Int) -> List<CapEvent>                 // min(n, 링 채움 수)로 제한됨

// 각 기록 함수는 자신의 종류가 변경할 수 있는 필드만 받으며,
// 커밋 시퀀스를 반환합니다(링이 비활성화되면 0).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // 전역. ptr_id = 0

commit(event: CapEvent) -> UInt64                // 기록 함수들의 공통 말단
```

`count()`는 가장 최근에 예약된 시퀀스를 반환합니다. 카운터를 읽는 시점에 기록 작업자가
아직 해당 이벤트를 게시하는 중일 수 있습니다. 기록을 비활성화해도 카운터와 기존 항목은
보존됩니다.

`recent(n)`은 최대 256개 슬롯을 검사하고 시퀀스 오름차순으로 이벤트를 반환합니다.
0 이하를 요청하면 빈 리스트를 반환합니다. 읽기 작업자는 페이로드를 복사하는 동안 슬롯을
점유하며 점유 중이거나 덮어쓰여진 슬롯은 건너뜁니다. 반환된 각 이벤트는 독립적인
스냅샷이므로 이후 커밋이나 테스트 리셋이 이미 반환된 내용을 변경하지 않습니다.

`core.mem` 통합 루트에서는 접두사가 없는 링 헬퍼들이 `commit_cap_event`,
`recent_cap_events`, `cap_event_count`, `enable_cap_audit`,
`disable_cap_audit`, `cap_audit_is_enabled`로 재내보내기됩니다.

---

## 읽기 전용 진단 {#read-only-diagnostics}

`core.mem.diagnostics`는 내부 검사 표면이며 변경(mutating) 연산이 없습니다.
패닉 사후 처리기, 런타임 모니터 및 디버거 통합에서 사용됩니다.

### `MemHeaderView` — 할당 헤더 스냅샷 {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 헤더 epoch_and_caps의 하위 16비트
    capabilities: UInt16,   // 같은 워드의 상위 16비트
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — 스택 트레이스 항목 {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // 심볼화에 실패한 경우 비어 있음
    file:                Text,   // 소스 맵을 찾지 못한 경우 비어 있음
    line:                Int,    // 1부터 시작. 0 = 알 수 없음
    column:              Int,    // 1부터 시작. 0 = 알 수 없음
    instruction_pointer: UInt64, // 0은 "프레임 없음" 센티널
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // 심볼화되지 않은 프레임
}
```

### 함수 {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

생산자 측 연결(각 `cbgr_alloc` 시 할당자에서 `MemHeaderView` 스냅샷 기록,
VBC 디버그 정보로부터 호출 스택 채우기)은 CBGR 할당자와 인터프리터 디버거가
담당하며 별도로 테스트됩니다.

---

## 원시 메모리 연산 {#raw-memory-operations}

두 계열의 함수가 있으며, 서로 호환되지 않습니다.

`core.intrinsics.memory` — 참조를 받으며, 같은 이름의 LLVM 인트린식으로
로워링됩니다:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // 겹침 안전
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — **주소**를 받으며, 참조 대신 원시 주소를
보유한 코드를 위해 Verum으로 작성된 인터프리터 폴백을 제공합니다:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // 겹침 안전
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // NUL 종료
fn strcmp(a: Int, b: Int) -> Int
```

두 계열 모두 CBGR을 우회합니다. 할당자 구현, FFI 경계 또는 다른 수단으로 안전성을
증명할 수 있는 경우에만 사용하십시오.

8바이트 원시 워드 연산(`ptr_read`, `ptr_write`)이 `List<Int>.as_ptr()` / `as_mut_ptr()`
또는 `Deque<Int>` 값 슬롯 힙 백킹에서 내보낸 포인터에 접근할 때, 런타임은 Tier 0과
Tier 1 전반에 걸쳐 내보낸 백킹 범위를 추적하여(Verum 값 슬롯 인코딩/디코딩을 보존하고
백킹이 해제되기 전에 프로젝션을 철회함) 원시 `cbgr_alloc` 메모리, 패킹된 `List<Byte>`
또는 외부 버퍼에 대한 일반 머신 워드 의미론을 변경하지 않고 안전하게 처리합니다.

`core.base.memory.zero(&mut first, count)`는 unsafe 스코프를 요구합니다. 호출자는
연속된 `count`개의 값을 덮는 배타적으로 쓰기 가능한 할당을 제공하고, 0 바이트가 각 값의
유효한 표현을 형성함을 보장해야 합니다. `count`는 0 이상이어야 하며 총 바이트 수는
`Int` 범위 내에 있어야 합니다. 이 연산은 소멸자를 실행하지 않고 이전 값을 덮어씁니다.

---

## 상수 {#constants-3}

```verum
// AllocationHeader 레이아웃 및 플래그 (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// AllocationFlags 비트 상수
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // 에포크 캐시 재동기화 주기

const SSO_CAPACITY:    Int = 23;              // core.text — 인라인 용량
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // 즉 4 KiB OS 페이지 16개
```

여기서의 `PAGE_SIZE`는 OS 페이지가 아니라 **할당자의** 페이지입니다. 4096바이트
페이지 크기는 `core.sys.common.PAGE_SIZE`(`USize`)입니다.

---

## 오류 {#errors}

세 가지 오류 타입은 각각 위에서 한 번씩 선언되어 있습니다. `UseAfterFreeError`와
`RevocationError`는 [CBGR 오류 타입](#cbgr-error-types)에, `AllocError`는
[할당자 프로토콜](#allocerror)에 정의되어 있습니다.

CBGR 위반이 발생하면 런타임은 다음을 수행합니다:
1. 전체 진단 컨텍스트를 포함한 `UseAfterFreeError`를 생성합니다.
2. 설치된 패닉 핸들러를 호출합니다(기본값: 스택 트레이스와 함께 중단).

---

## CBGR 실행 티어 {#cbgr-execution-tiers}

`core.mem` 자체의 선택자는 `CbgrTier`입니다 — 두 개가 아닌 네 개의 배리언트를
가지며 `ExecutionMode`나 `current_mode()`는 존재하지 않습니다:

```verum
type CbgrTier is
    | Interpreter    // 전체 검증
    | BaselineJit
    | OptimizingJit
    | Aot            // 최소 검증
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

런타임 프로브는 `core.intrinsics.runtime.tier`에 있습니다:

```verum
fn is_interpreted() -> Bool    // VBC 인터프리터 실행 시에만 true
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT baseline,
                               // 2 = JIT optimized, 3 = AOT
```

AOT에서는 두 함수 모두 컴파일 타임 상수입니다. 티어는 CBGR 검사가 실행되는지 여부가
아니라 어떻게 생성되는지에 영향을 미칩니다:

- **인터프리터**: VBC `Deref` / `DerefMut` 옵코드를 통해 모든 역참조마다 소프트웨어
  검사를 수행합니다 — 인터프리터는 참조의 정적 CBGR 티어와 무관하게 모든 참조를
  검증하므로 기본 안전 경로입니다.
- **AOT**: 각 CBGR 티어는 LLVM IR에서 서로 다른 코드 시퀀스로 로워링됩니다. Tier 0
  참조는 로드-비교-분기 패턴을 방출하고, 이스케이프 분석에 의해 안전함이 증명된 Tier 1
  참조는 직접 로드(0 ns)로 생략되며, Tier 2 `&unsafe T` 참조는 검사 없이 직접 로드로
  컴파일됩니다.

그 사이에 JIT 티어는 존재하지 않습니다. Verum 프로그램은 인터프리터에서 실행되거나
AOT 컴파일된 네이티브 코드로 실행됩니다. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` 및 `get_tier`의 `1` / `2`는 선택되거나 반환되지 않는
예약된 이름입니다 — 0이 아닌 티어는 "JIT 컴파일됨"이 아니라 "컴파일됨"으로 취급하십시오.

---

## 함께 보기 {#cross-references}

- **[언어 → 메모리 모델](/ko/docs/language/memory-model)** — 사용자 수준의 설명.
- **[언어 → 참조](/ko/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[언어 → CBGR](/ko/docs/language/cbgr)** — 개념 모델.
- **[아키텍처 → CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — 자료구조 + 알고리즘.
- **[intrinsics](/ko/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/ko/docs/stdlib/sys)** — 세그먼트 할당자 하부의 OS 수준 `os_alloc` / `os_free`.
