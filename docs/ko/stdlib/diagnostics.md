---
sidebar_position: 3
title: core.diagnostics
description: "읽기 전용 런타임 인트로스펙션 우산 모듈 — PanicReport, CBGR(권한 기반 세대 참조) 할당 뷰, 권한 감사 링, 호출 프레임 및 비동기 태스크 스냅샷."
status: partial
status_detail: "core-tests/diagnostics는 PanicReport, Location 합성 및 panic-context 포맷팅에 대한 부분적인 인터프리터 커버리지를 갖추고 있으며, 비동기 TaskInfo 및 MemHeaderView 런타임 빌더는 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/ko/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics`는 Verum의 사용자용 관측 가능성 우산 모듈(Ring 4, `language-services`, `core/diagnostics.vr`에 정의됨)입니다. 이 모듈은 하위 세 계층의 읽기 전용 인트로스펙션 표면을 하나의 안정적인 임포트 대상으로 조합하며, 다계층 패닉 덤프를 조립하기 위한 `PanicReport`를 추가합니다.

| 원본 모듈 | Ring | `core.diagnostics`가 다시 내보내는 표면 |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, `record_*` 도우미, 링 커밋/조회/토글 함수 |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

애플리케이션 및 패닉 훅 코드가 내부 레이아웃 변경으로부터 격리되도록 각 계층의 로컬 모듈에 직접 접근하기보다 `core.diagnostics`에서 `mount`하십시오.

## 설계 보장 {#design-guarantees}

- **읽기 전용 스냅샷.** 모든 진단 타입은 값으로 전달되는 메타데이터 스냅샷입니다. 가변 런타임 상태, 원시 태스크 컨티뉴에이션, 퓨처(future), 또는 CBGR(권한 기반 세대 참조)이나 비동기 취소를 우회할 수 있는 `&unsafe T` 페이로드 포인터를 노출하지 않습니다.
- **스레드 간 안전성.** 스냅샷 값은 패닉이 발생한 스택이나 활성 실행기(executor) 프레임에 대한 빌린 참조(borrowed reference)를 포함하지 않으므로, 리포트를 스레드 경계 너머로 전달하고 로그로 안전하게 직렬화할 수 있습니다.
- **선택적 런타임 비용.** 참조하지 않을 때는 재내보내기(re-export) 비용이 전혀 들지 않으며, 권한 감사 링은 원자적 게이트(`enable_cap_audit` / `disable_cap_audit`) 뒤에서 비활성화된 상태로 시작하므로 CBGR 핫 패스가 15ns 미만의 검증 예산을 유지합니다.

## 진단 프리미티브 선택하기 {#choosing-a-diagnostic-primitive}

| 요구 사항 | 프리미티브 | 비고 |
| --- | --- | --- |
| 스레드, 태스크, CBGR 컨텍스트를 결합한 패닉 지점 덤프 조립 | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | OOM 경로용 간결한 한 줄 `Display`; 충돌 로그용 다중 섹션 덤프 |
| CBGR 할당 헤더 또는 활성 할당 수 검사 | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | `&unsafe` 페이로드 포인터를 노출하지 않는 읽기 전용 값 복사 스냅샷 |
| 필요 시 CBGR 권한 검사 감사 | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | 15ns 미만 핫 패스에 영향을 주지 않도록 원자적 게이트 뒤에서 기본적으로 비활성화 |
| 가장 안쪽 프레임부터 호출 프레임 캡처 | `CallFrame`, `current_call_stack(skip)` | 패닉 훅 프레임을 건너뛰려면 `1`, 캡처 지점부터 시작하려면 `0` 전달 |
| 비동기 실행기 태스크 메타데이터 스냅샷 | `TaskInfo`, `TaskLifecycleState` | 활성 컨티뉴에이션을 빌리지 않는 스레드 간 안전한 메타데이터 스냅샷 |
| 지속적인 프로덕션 카운터, 히스토그램 또는 분산 스팬 | [`core.metrics`](/ko/docs/stdlib/metrics) / [`core.tracing`](/ko/docs/stdlib/tracing) | 충돌 시점 진단 스냅샷 대신 운영 텔레메트리 모듈 사용 |

## 빠른 시작 {#quick-start}

`PanicInfo`로 `PanicReport`를 구성하고, 사용 가능한 스레드, 태스크, CBGR 또는 호출 스택 컨텍스트를 겹쳐 쌓은 뒤, 간결한 한 줄 로그 항목(`Display`) 또는 다중 섹션 덤프(`format_panic_context`)로 포맷팅합니다.

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Display를 통한 한 줄 요약:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // 들여쓰기된 다중 섹션 덤프:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport`는 패닉 지점 덤프를 위해 우산 모듈이 제공하는 조합 레코드 타입입니다. `info`만 필수이며, 나머지 모든 필드는 패닉 지점(동기 코드 대 실행기 태스크 대 CBGR 포인터 위반)에 존재할 수도 있고 존재하지 않을 수도 있는 컨텍스트를 반영합니다.

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| 필드 | 의미 |
| --- | --- |
| `info` | 항상 존재합니다. 패닉 메시지와 선택적 소스 `Location`입니다. |
| `task` | 태스크 진단이 활성화된 실행기 구동 태스크 내부에서 패닉이 발생했을 때의 비동기 태스크 스냅샷입니다. |
| `header` | 포인터 연산(해제 후 사용, 권한 위반)이 패닉을 유발하고 `AllocationHeader`에 접근할 수 있었을 때의 CBGR 할당 스냅샷입니다. |
| `call_stack` | 가장 안쪽 프레임부터 나열된 호출 프레임(`current_call_stack`과 일치)입니다. 프레임 워킹을 사용할 수 없거나 건너뛴 경우 비어 있습니다. |
| `thread_name` | 설정된 경우의 OS 스레드 레이블입니다. 빈 `Text`는 이름 없음으로 취급합니다. |

### 생성자, 빌더 및 술어 {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)`는 `task`와 `header`가 `Maybe.None`이고, `call_stack`이 비어 있으며, `thread_name`이 비어 있는(`has_*()`가 모두 `false`를 반환하는) 최소 리포트를 생성합니다.
- `with_thread_name("")`를 호출하면 `has_thread_name()`은 계속 `false`를 반환합니다.
- `with_call_stack(current_call_stack(1))`은 패닉 훅 프레임 자체를 건너뜁니다. 캡처 호출 지점부터 시작하려면 `0`을 전달하십시오.

### 포맷팅 프로토콜 {#formatting-protocols}

- **`format_panic_context(&self) -> Text`**는 `PanicReport at panic site:`로 시작하는 다중 섹션 덤프를 렌더링하며, 두 칸 들여쓰기된 섹션을 `panic`, `at`(`info.location()`이 `Some`일 때), `thread`, `task`(`TaskInfo.format_panic_context` 경유), `header`(`MemHeaderView.format_panic_context` 경유), `call stack`(`#0`, `#1`, …) 순서로 출력합니다. 이 메서드는 소유된 `Text`를 생성하므로, OOM(메모리 부족) 경로 패닉 핸들러에서는 `Display` 또는 개별 구성 요소 포매터를 사용하는 것이 좋습니다.
- **`Display`**는 로그 친화적인 한 줄 `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`을 출력하며, 존재하지 않는 선택적 세그먼트는 생략합니다.
- **`Debug`**는 존재하는 각 구성 요소의 `Debug` 구현에 위임하여 여러 줄로 된 구조화된 덤프를 출력합니다.

## 패닉 식별 정보(`PanicInfo` 및 `Location`) {#panic-identity-panicinfo-and-location}

`core.base.panic`에서 다시 내보냅니다.

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| 타입 / 메서드 | 시그니처 / 동작 |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | `file:line:column` 형식으로 포맷팅합니다. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | `PanicInfo { message: ..., at file:line:column }` 형식으로 포맷팅합니다(`location`이 `Maybe.None`이면 `at`을 생략함). |

## CBGR 할당 인트로스펙션(`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

`core.mem.diagnostics`에서 다시 내보내는 `MemHeaderView`는 사용자 데이터에 대한 원시 포인터를 노출하지 않으면서 32바이트 CBGR `AllocationHeader`의 일관된 Acquire 순서 스냅샷을 캡처합니다.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| 항목 | 시그니처 / 동작 |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — Acquire 고속 경로를 통해 `generation`/`epoch`를 로드하고 권한, 레이아웃 필드, 플래그 및 참조 카운트를 스냅샷으로 캡처합니다. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — CBGR이 관리하는 사용자 포인터에서 `HEADER_SIZE`(32바이트)만큼 뒤로 이동합니다. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — 널 포인터이면 `Maybe.None`을 반환하고, 그렇지 않으면 `ptr`을 뒷받침하는 헤더의 스냅샷을 생성합니다. 패닉 훅에 권장되는 진입점입니다. |
| `generation(&self)` / `flags(&self)` | `UInt32`를 반환하는 접근자입니다. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | 권한 비트 술어입니다(`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (헤더와 페이로드 바이트의 합)입니다. |
| `format_panic_context(&self)` | 패닉 덤프용 두 칸 들여쓰기된 CBGR 헤더 블록입니다. |
| `Display` / `Debug` | 한 줄 `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]`(`Display`) 및 여러 줄 필드 분석(`Debug`)입니다. |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — 포맷이 안정된 열거 경계입니다. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — 포맷이 안정된 활성 할당 카운터 경계입니다. |

## 호출 스택(`CallFrame` 및 `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

`core.mem.diagnostics`에서 다시 내보내는 `CallFrame`은 가장 안쪽 프레임부터 정렬된 호출 스택의 값 기반 단일 프레임을 나타냅니다.

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| 항목 | 시그니처 / 동작 |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — 원시 반환 주소나 VBC(Verum 바이트코드) 명령 오프셋으로부터 심볼화되지 않은(unsymbolicated) 프레임을 생성합니다(`0`은 프레임 없음 센티넬로 예약되어 있습니다). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — 심볼화된 프레임을 생성합니다. |
| `is_symbolicated(&self)` | `function`이 비어 있지 않을 때 `true`를 반환합니다. |
| `Display` / `Debug` | `Display`는 심볼화된 경우 `function (file:line:column)`으로, 그렇지 않은 경우 `<unsymbolicated 0xIP>`로 포맷팅합니다. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — 상위 `skip`개의 프레임을 건너뛰고 가장 안쪽 프레임부터 순차적으로 프레임을 캡처합니다. |

:::note{title="런타임 프로듀서를 기다리는 경계 함수"}
`live_allocations()`, `live_allocation_count()`, 그리고 `current_call_stack(skip)`은 프로듀서 측 런타임 훅이 아직 연결되지 않은 포맷 안정 API 경계입니다. 전역 할당 인덱스 사이드카(sidecar)와 Tier 0 VBC / Tier 1 DWARF 프레임 워커가 구현되기 전까지는 `live_allocations()`와 `current_call_stack(_)`가 빈 `List`를 반환하고, `live_allocation_count()`는 `0`을 반환합니다. 따라서 빈 결과는 할당이나 프레임이 하나도 없다는 뜻이 아니라 프로듀서가 비활성 상태임을 의미합니다.
:::

## CBGR 권한 감사 링(`CapEvent` 및 `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

`MemHeaderView`가 할당의 현재 상태를 스냅샷으로 찍는 반면, 권한 감사 링은 해제 후 사용(use-after-free), 이중 철회(double-revoke), 권한 축소(capability narrowing), 참조 카운트 버그에 대한 사후 포렌식 디버깅을 위해 커밋된 CBGR 상태 전이의 제한된 이력을 기록합니다.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

`Display`(스네이크 케이스 이름: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq`, `Eq` 프로토콜을 구현합니다.

| 배리언트 | 기록되는 전이 |
| --- | --- |
| `Revoke` | 성공적인 `try_revoke` CAS(세대가 증가함; 경합에 실패한 경우는 아무것도 기록하지 않음). |
| `Attenuate` | `attenuate_capabilities`를 통한 단조로운 권한 축소. |
| `RefIncr` | 저속 경로(slow-path) 참조 카운트 증가(`&checked` 대여는 `ref_count`를 수정하지 않음). |
| `RefDecr` | 참조 카운트 감소. |
| `GenBump` | 세그먼트 재사용 시 명시적 `increment_generation` 호출. |
| `EpochAdvance` | 세대 래핑(wraparound) 시 전역 에포크(epoch) 진행(`ptr_id == 0`; 에포크 변화량은 `capabilities_before` / `capabilities_after` 필드에 저장됨). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| 메서드 | 시그니처 / 동작 |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — 커밋되지 않은 이벤트(`seq == 0`)를 생성합니다. |
| `sequence(&self)` | 링이 할당한 단조 증가 시퀀스 번호(커밋 전에는 `0`)를 반환합니다. |
| `is_committed(&self)` | `self.seq != 0`을 반환합니다. |
| `bumped_generation(&self)` | `CapEventKind.Revoke` 및 `CapEventKind.GenBump`에 대해 `true`를 반환합니다. |
| `modified_capabilities(&self)` | `CapEventKind.Revoke` 및 `CapEventKind.Attenuate`에 대해 `true`를 반환합니다. |
| `cleared_capabilities(&self)` | `self.capabilities_before & !self.capabilities_after`를 반환합니다. |
| `format_panic_context(&self)` | 패닉 덤프용 두 칸 들여쓰기된 감사 이벤트 블록입니다. |
| `Display` / `Debug` | 한 줄 `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]`(`Display`) 및 여러 줄 덤프(`Debug`)입니다. |

### 링 버퍼 제어, 기록기 및 판독기 {#ring-buffer-controls-recorders-and-readers}

`core.mem.cap_audit_ring`에서 안정적인 이름으로 다시 내보냅니다.

| 항목 | 시그니처 | 역할 |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | 전역 감사 링의 고정된 2의 거듭제곱 슬롯 용량입니다. |
| `enable_cap_audit` | `fn enable_cap_audit()` | 런타임 기록 플래그를 활성화로 Release-store 합니다(멱등성 보장). |
| `disable_cap_audit` | `fn disable_cap_audit()` | 새로운 커밋을 비활성화합니다. 이미 커밋된 이벤트는 계속 읽을 수 있습니다. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | 기록이 활성화되어 있는지 확인하는 Relaxed 핫 패스 검사입니다. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | 비활성화 시 `0`을 반환합니다. 그렇지 않으면 단조 시퀀스 번호를 예약하고, 락 프리(lock-free) 슬롯 링에 게시한 뒤 할당된 시퀀스를 반환합니다. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | 현재 사용 중이거나 덮어쓰인 슬롯을 건너뛰고, 가장 최근에 커밋된 이벤트를 최대 `n`개(`CAP_AUDIT_RING_CAPACITY`로 제한)까지 `seq` 오름차순으로 스냅샷합니다. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | 프로세스 시작 이후 예약된 가장 높은 시퀀스 번호를 반환합니다. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.Revoke` 전이를 기록합니다. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.Attenuate` 전이를 기록합니다. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.RefIncr` 전이를 기록합니다. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.RefDecr` 전이를 기록합니다. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | `CapEventKind.GenBump` 전이를 기록합니다. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | 전역 `CapEventKind.EpochAdvance` 전이를 기록합니다. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## 비동기 태스크 인트로스펙션(`TaskInfo` 및 `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

`core.async.diagnostics`에서 다시 내보내는 이 타입들은 이기종 태스크 테이블과 패닉 리포트에 적합한, 타입이 소거된(type-erased) 실행기 태스크 상태 투영을 제공합니다.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

`Display`(소문자: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq`, `Eq`를 구현합니다. `Completed`, `Cancelled`, `Failed`는 종료 상태입니다.

### `TaskInfo` {#taskinfo}

`TaskInfo`의 다섯 개 필드는 모두 비공개(private)입니다. `TaskInfo.new`를 통해 값을 생성하고 아래의 공개 게터(getter)를 통해 필드를 읽으십시오:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| 메서드 | 시그니처 / 동작 |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | `&TaskId`를 반환합니다(숫자 태스크 식별자를 얻으려면 `.as_int()`를 호출하십시오). |
| `state(&self)` | `&TaskLifecycleState`를 반환합니다 — 태스크의 현재 생명주기 상태입니다. |
| `name(&self)` | `&Text`를 반환합니다 — 태스크의 진단 이름입니다(이름이 없으면 비어 있음). |
| `poll_count(&self)` | `Int`를 반환합니다 — 지금까지 태스크가 완료한 총 폴링 횟수입니다. |
| `last_error(&self)` | `&Text`를 반환합니다 — 마지막으로 기록된 실패 설명입니다(없으면 비어 있음). |
| `is_terminal(&self)` | `Completed`, `Cancelled`, `Failed`인 경우 `true`를, `Pending`, `Running`, `Parked`인 경우 `false`를 반환합니다. |
| `format_panic_context(&self)` | 두 칸 들여쓰기된 비동기 태스크 블록입니다(`last_error`가 비어 있지 않으면 이를 포함합니다). |
| `Display` / `Debug` | 한 줄 `task[id=...,state=...,polls=...,name=...]`(`Display`) 및 여러 줄로 구조화된 덤프(`Debug`)입니다. |

## 적합성 현황 {#conformance-status}

| 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — 인터프리터 상에서 `PanicReport.from_info`, `with_thread_name`, `has_*` 술어, `format_panic_context`, `Display`/`Debug`, 그리고 `Location` 조합을 다룹니다. `with_task`, `with_header`, 실시간 `with_call_stack` 통합 경로, 권한 감사 우산 테스트 및 네이티브 AOT 동등성(parity)은 아직 미완성입니다. |

레이블 정의는 [상태 규칙](/ko/docs/stdlib/status-convention)을 참조하십시오.

## 관련 문서 {#related-documentation}

- [`core.mem`](/ko/docs/stdlib/mem) — CBGR 할당기, `AllocationHeader` 및 권한 마스크.
- [`core.async`](/ko/docs/stdlib/async) — 태스크, 실행기, 너서리(nursery) 및 취소.
- [`core.tracing`](/ko/docs/stdlib/tracing) — OpenTelemetry 호환 분산 추적.
- [`core.metrics`](/ko/docs/stdlib/metrics) — Prometheus 호환 카운터, 게이지 및 히스토그램.
- [충돌 진단](/ko/docs/tooling/diagnostics) — 툴체인 수준의 충돌 리포트 및 `verum diagnose`.
