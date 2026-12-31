---
sidebar_position: 3
title: "런타임"
description: "core.runtime — core/runtime 구현을 기준으로 문서화한 Verum 런타임(ExecutionEnv, 실행기, 슈퍼비전, 스레드 풀, 복구, 타이머, TLS)입니다."
status: partial
status_detail: "인터프리터에서의 슈퍼바이저 접근은 정상 작동하지만, 지연 초기화 접근자를 통해 빌린(borrowed) 결과를 네이티브에서 사용할 때 실패할 수 있습니다. 뮤텍스 가드 수명과 일반적인 네이티브 리소스 정리는 아직 불완전합니다. 아래의 API 및 하위 모듈 제한 사항을 참고하십시오."
status_defects:
  - area: "인터프리터 내 네이티브 스레드"
    summary: "pthread 생성, join, detach는 명시적으로 거부됩니다. 인터프리터는 네이티브 스레드 콜백의 격리된 동시 실행을 제공하지 않습니다."
  - area: "스레드 풀"
    summary: "작업 제출 및 PoolTaskHandle.join을 통한 정수 결과 join은 인터프리터에서 실행됩니다. 제네릭 타입 반환값은 여전히 채널을 통해 결과를 전달해야 합니다."
  - area: "컨텍스트 브리지"
    summary: "단일 태스크에서 컨텍스트 슬롯을 읽고 쓰는 동작은 정상 작동합니다. 두 태스크가 동일한 슬롯에 병렬로 쓰는 동작은 일관성이 보장되지 않으므로, 컨텍스트를 제공한 태스크 내부로 한정하여 사용하십시오."
  - area: "스택 할당"
    summary: "할당기는 독립적으로 제공되어 사용할 수 있으나, const 제네릭으로 매개변수화된 implement 블록의 메서드는 해석되지 않아 편의 API 대부분을 사용할 수 없습니다. 자유 함수를 직접 호출하십시오."
  - area: "텍스트"
    summary: "하나의 유니코드 대소문자 범주 쌍이 잘못 분류됩니다. 런타임 텍스트 영역의 나머지 기능은 모두 정상입니다."
  - area: "비동기 연산"
    summary: "슬립 전후로 경과 시간을 측정하는 동작은 인터프리터에서 신뢰할 수 없습니다. 대신 양쪽에서 클록을 직접 읽으십시오."
locale: "ko"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/ko/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **상태 범례.** [표준 라이브러리 상태 배지 시스템](/ko/docs/stdlib/overview#stdlib-status-badge-system)을 참고하십시오.

런타임 모듈은 언어가 운영체제와 만나는 유일한 지점입니다. 하부에 `sys.*` 호출이
포함된 모든 기능(스케줄링, 퓨처, 스레드, 타이머, 메모리 아레나, TLS, 재시도
루프)이 이곳에 위치합니다. `core/runtime/`은 6개 프로파일 분류 체계에서 기본
`none` 프로파일(`core/sys/no_runtime.vr`)과 함께 5개의 런타임 프로파일
(`full`, `single_thread`, `no_async`, `no_heap`, `embedded`)을 정의하며,
각 프로파일은 아래 인터페이스의 호환 가능한 구현으로 교체하여 동작합니다.
어느 프로파일을 선택해야 하는지는
[런타임 티어 → 프로파일](/ko/docs/architecture/runtime-tiers#axis-3-runtime-profiles)을
참고하십시오.

여기에 문서화된 모든 내용은 `core/runtime/`의 `.vr` 소스와 일치합니다.
*(프로토콜)*로 표시된 항목은 여러 프로파일이 구현하는 타입 지정 인터페이스이고,
*(레코드)*로 표시된 항목은 구체 타입입니다.

## 런타임 표면 선택하기 {#choosing-a-runtime-surface}

| 목표 | 하위 모듈 | 주요 타입 및 진입점 |
|---|---|---|
| 태스크별 메모리, 역량(capability), 복구 및 동시성 기둥(pillar) 전달 | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| 대상 런타임 프로파일 선택 (`full`, `single_thread`, `no_async`, `embedded`) | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| 재시작 가능한 자식 태스크 및 트리 감독(supervise) | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| 일시적 실패 재시도 또는 연쇄 오류 차단 | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| 블로킹 작업을 제한된 워커 스레드로 오프로드 | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| OS 스레드 직접 생성 또는 검사 | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| 고정 버퍼 / 힙 없는(no-heap) 할당 아레나 | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## 빠른 시작 {#quick-start}

`core.runtime.env`를 통해 CBGR 실행 티어 계약과 루트 태스크 식별자를 검사할 수 있습니다:

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## 하위 모듈 상태 개요 {#submodule-status-overview}

아래 표는 `core-tests/runtime/` 전반에 걸친 하위 모듈별 적합성 상태를
요약합니다(`Ring 3`, `runtime.thread`와 `runtime.pool`이 `core.async`의 기반이
되는 OS 스레드 및 워커 풀 프리미티브를 제공함):

| 모듈 | 상태 | 적합성 스위트 및 비고 |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — CBGR(권한 기반 세대 참조) 런타임 인터페이스의 정식 재내보내기 |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — `spin_loop_hint`의 얇은 재내보내기(`core.intrinsics.runtime.sync`에서) |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — 원시 시스템 콜 인트린직의 얇은 정식 재내보내기 |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — `core.intrinsics.runtime.time`의 얇은 재내보내기 |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — 스레드 로컬 슬롯 재내보내기 |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — 텍스트 파싱, 포매팅, UTF-8 인코딩 및 문자 분류 인트린직 |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — 슬립 전후로 측정한 경과 시간을 인터프리터에서 신뢰할 수 없음 |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — 활성 인터프리터 및 네이티브 테스트는 통과하며, 단일 컨텍스트 슬롯에 대한 병렬 쓰기는 계속 추적 중임 |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — 제출과 join은 실행됨; `ThreadPool`은 `fn(Int) -> Int` / `fn(Int)` 콜백을 받음 |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`로 범위 지정; macOS 네이티브 스레드는 생성/join/detach를 지원하는 반면 인터프리터는 네이티브 스레드 생성을 거부함 |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — 프로파일 구성(`RuntimeConfig`, `IoOp`); 두 개의 표시 경로가 불완전함 |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — 스택, 아레나, 풀 할당기는 소스 컴파일 및 저장된 VBC(Verum 바이트코드)에서 실행됨; const 제네릭 메서드에 대한 아카이브 조회에는 별도의 제한이 있음 |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — 재시도 정책 및 서킷 브레이커; 스코프 가드의 외부 `Drop`이 실행되지 않음 |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — 옵션이 구성된 분리(detached) 태스크는 스케줄러의 옵션 지원이 필요함 |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — 제네릭 큐는 링마다 뮤텍스를 사용함; 네이티브 동시성은 별도 검증이 필요함 |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — 인터프리터 루트 슈퍼바이저 접근은 통과; 네이티브에서 빌린 루트 슈퍼바이저 접근은 실패할 수 있음 |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — 동기 스코프는 인터프리터에서 스레드 로컬 상태를 복원함; 네이티브 콜백 진입에는 소유권 제한이 있음 |

백엔드 지원 범위는 별도로 검증해야 합니다. 인터프리터 검사가 통과하더라도
네이티브에서의 반환 참조나 리소스 수명의 정확성이 보장되지는 않습니다.

**알려진 제한 사항:** 인터프리터에서는 반복적인 루트 슈퍼바이저 접근이 정상
작동합니다. 네이티브 실행에서는 지연 초기화가 기대한 값을 한 번 생성하지만,
`root_supervisor()`가 사용하는 접근자 체인을 통해 빌린 결과를 사용할 때 실패할
수 있습니다. 초기화가 성공했다는 사실만으로는 반환된 참조에 대한 안전한 접근이
보장되지 않습니다.

뮤텍스 가드 수명 역시 아직 불완전합니다. 인터프리터 검사에서도 가드가 아직
스코프 내에 있는 동안 뮤텍스가 잠금 해제된 것으로 보고될 수 있습니다. 일반적인
네이티브 소유 리소스 소멸과 잠금 가드 정리도 아직 불완전합니다.
[뮤텍스 제한 사항](./sync.md#mutex) 및
[리소스 수명](/ko/docs/language/references#resource-lifetime)을 참고하십시오.

## 모듈 맵 {#module-map}

| 하위 모듈         | 내용                                                              |
|-------------------|-------------------------------------------------------------------|
| `runtime.env`     | **`ExecutionEnv` (θ+)** — 메모리 / 권한 / 복구 / 동시성.          |
| `runtime.config`  | `RuntimeConfig` 프로토콜 및 프로파일별 구현.                      |
| `runtime.executor` | `RuntimeExecutor` 프로토콜 및 `NoopExecutor`.                    |
| `runtime.supervisor` | 슈퍼비전 트리 — `Supervisor`, `SupervisorHandle`, `ChildSpec`, 재시작 전략. |
| `runtime.recovery` | 재시도 정책, 서킷 브레이커, 백오프 및 지터.                       |
| `runtime.pool`    | 블로킹 작업, 제한된 워커 큐 및 결과 핸들(`ThreadPool`, `PoolTaskHandle`). |
| `runtime.thread`  | OS 스레드(`Thread`, `ThreadBuilder`, `ThreadJoinHandle<T>`, `StackTrace`). |
| `runtime.time`    | `monotonic_nanos`, `realtime_secs`, `realtime_nanos`, `num_cpus`, `sleep_ms`, `sleep_ns` 재내보내기. |
| `runtime.tls`     | 스레드 로컬 스토리지 프리미티브.                                  |
| `runtime.stack_alloc` | 고정 버퍼 기반 `StackAllocator`, `ArenaAllocator`, `PoolAllocator`. |
| `runtime.task_queue` | 작업 훔치기(work-stealing) 및 제한된 큐(`WorkDeque`, `Stealer`, `StealResult`, `WorkStealingPool`, `BoundedQueue`). |
| `runtime.syscall` | 플랫폼 `sys.*` 인트린직 임포트.                                   |
| `runtime.sync`    | `core.intrinsics.runtime.sync`에서 `spin_loop_hint`만 얇게 재내보냄. |
| `runtime.cbgr`    | CBGR(권한 기반 세대 참조)-런타임 연결: 세대 / 에포크 추적기.      |
| `runtime.ctx_bridge` | 슬롯 기반 컨텍스트 접근과 언어의 `using [...]` 절 사이의 브리지.  |
| `runtime.text`    | 런타임 텍스트 인트린직 재내보내기.                                |
| `runtime.async_ops` | 옵코드 수준의 `await` / `select` 구현.                            |
| `runtime.spawn`   | 스코프 지정 환경 옵션 및 활성 비동기 실행기로의 타입 지정 제출.  |

## 실행 환경 — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()`는 할당기, 실행기, I/O 드라이버가 연결되지 않은 독립 루트
환경을 생성합니다. `root.fork()`는 권한 바인딩, 재시도 정책, 구성된 런타임
서비스를 상속하면서 새로운 ID, 세대 추적기, 서킷 브레이커 테이블, defer 스택을
가진 자식 환경을 생성합니다. 이 환경의 네 가지 기둥은 `MemoryContext`
(`ExecutionTier` 포함), `CapabilityContext`, `RecoveryContext`, 그리고
`ConcurrencyContext`(`EnvIsolationLevel` 및 `RuntimeRestartPolicy` 포함)입니다.
`ExecutionEnv`는 `id()`, `parent_id()`,
`age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` /
`capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`,
`concurrency()` / `concurrency_mut()`, 그리고 `cleanup()`(`Drop` 시 자동 호출)을
제공합니다.

동기 연산에 환경을 스코프로 지정하려면
`core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`를
호출하거나, `RuntimeOperation` 프로토콜(`fn apply(self, env: &mut ExecutionEnv)`)을
구현한 값을 `run_operation`에 전달하십시오. 스코프 진입 시 스레드 로컬 컨텍스트
프레임이 푸시되고 해당 프레임 토큰이 `RUNTIME_SCOPE_SLOT`(슬롯 `12_u8`)에
기록되므로, `core.runtime.is_initialized()`는 호출 스레드가 활성 런타임 스코프
내부에 있는지 여부를 보고합니다. 환경 자체는 암묵적인 전역 접근자로 조회하는
대신 콜백에 `&mut ExecutionEnv`로 명시적으로 전달됩니다. 중첩 호출은 독립적인
프레임을 푸시하고 서로 다른 환경을 전달받으며, 내부 아핀(affine) 가드인
`RuntimeFrame`이 드롭될 때 인터프리터에서는 정상 반환과 언와인드(unwind) 모두에서
프레임을 팝합니다. 초기화 및 컨텍스트 프레임 실패는 `RuntimeScopeError`
(`Initialization(RuntimeInitError) | Context(SysContextError)`)를 반환합니다.
네이티브 콜백 진입은 소유된 값 복사 중에 실패할 수 있습니다.

`CapabilityLoan<T>`(`CapabilityLoan.new(&value)`)는 `CapabilityBinding.from(&loan)`이
`CapabilityContext`의 번호가 매겨진 `slots` 또는 동적 `dynamic_ctx` 테이블에
저장하는 타입 지정 대여(borrow)를 보유합니다. 해당 값과 대여 보유자 모두 이를
빌리는 모든 환경이 살아 있는 동안 유지해야 합니다. 다음 예제는 자식 환경에서
할당량(quota)을 재정의하고 두 할당량을 다시 읽어 옵니다. 검사된 조회는
인터프리터에서 실행되며, 네이티브 컴파일은 동적 타입 테스트 단계에서 중단됩니다.

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext`는 핫 패스에서 힙 할당을 피하기 위해 태스크 로컬 내결함성 상태를
인라인으로 내장합니다:

- **서킷 브레이커(`EnvCircuitBreakers`):** 8개의 인라인 64바이트
  `EnvInlineCircuitBreaker` 슬롯에 이름이 UTF-8 24바이트 이내이고 정책 경계가
  `failures_to_open <= 65535`, `trial_limit <= 65535`,
  `cooldown_ms <= 4294967295` 범위 안에 드는 서비스를 저장합니다. 더 넓은 정책,
  더 긴 이름, 또는 8개를 초과하는 항목은 소유된 힙 맵
  (`overflow: Maybe<Map<Text, CircuitBreaker>>`)으로 넘겨집니다. 압축 제한을
  벗어나는 매개변수로 인라인 서비스를 재등록하면 해당 인라인 슬롯이 제거되고
  `overflow`로 이동합니다. 서비스는 `register_circuit_breaker(name, config)`와
  `get_circuit_breaker(&name)`를 통해 등록하고 조회합니다.
- **재시도 정책 및 defer:** 선택적 `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`를
  동반하는 4개의 인라인 32바이트 `EnvInlineRetryPolicy` 슬롯과, `push_defer` /
  `run_defers`로 구동되는 LIFO `defer_stack`을 포함합니다(`Drop` 시
  `ExecutionEnv.cleanup`이 자동으로 실행합니다).

`SupervisorSpawnConfig.with_context(&holder)`(태스크 `PriorityLevel`과 함께
`SpawnConfigBuilder`로도 구성 가능)는 동일한 종류의 바인딩을
`apply_to_env(parent.fork())`에 제공합니다. 분리된 `spawn_with`는 `Send` 출력을
가진 `Send` 퓨처를 받아 `Result`를 반환합니다. 성공 값은 활성 실행기의 타입 지정
조인 핸들입니다. 각 오류는 입력 퓨처의 소유권을 가집니다. `NoActiveExecutor`는
실행기가 없음을, `ScopedEnvironment`는 명시적으로 활성화된 빌린 환경을,
`UnsupportedConfiguration`은 실행기가 폴링(poll) 간에 유지할 수 없는 재정의를
보고합니다. 자세한 내용은 [환경 필드 및 포크 의미론](/ko/docs/architecture/execution-environment)을
참고하십시오.

## 런타임 구성 {#runtime-configuration}

`with_runtime<R, F>(operation)`은 프로파일 `R: RuntimeConfig`를 초기화하고,
`RUNTIME_SCOPE_SLOT` 프레임에 진입하며, 프로파일의 할당기(그리고 `async` / `io`
기능이 활성화된 경우 실행기 및 I/O 드라이버)에 대한 빌린 핸들로 구성된
`ExecutionEnv`를 생성하여 동기 콜백에 `(&R, &mut ExecutionEnv)`를 대여합니다.
내부 아핀 가드 `RuntimeOwner<R>`는 콜백과 해당 환경이 종료된 후 인터프리터에서
정상 반환과 언와인드 모두에 대해 `profile.shutdown()`이 정확히 한 번 실행되도록
보장합니다. `run`과 `run_operation`은 사용자 지정 프로파일을 초기화하지 않고
스코프를 생성합니다.

호스트 프로파일(`FullRuntime`, `SingleThreadRuntime`, `SyncRuntime`)은
`TieredAllocator` 또는 `SimpleAllocator`로 `RuntimeAllocator`를 뒷받침합니다
(macOS에서는 `ProfileTls` 스레드 로컬 임대 추적과 결합됨). `EmbeddedRuntime`은
`NoopExecutor` 및 `NoopDriver`와 함께 인라인 `StackAllocator<4096>`을 사용합니다.

`core.runtime.config.RuntimeConfig`는 각 프로파일을 할당기, 실행기, I/O 드라이버와
연결합니다. 모든 실행기는 수명 주기를 가집니다. `RuntimeExecutor`에 대해 제네릭인
코드는 태스크 수를 검사하고 실행기를 종료할 수 있습니다. 예를 들어 동기 프로파일에는
예약된 비동기 작업이 없습니다.

프로파일은 `allocator_ref()`, `executor_handle()`, `io_driver_ref()`를 통해
자체 서비스를 대여합니다. 이를 호출하려면 `RuntimeConfig`를 마운트(mount)하십시오.
이 메서드들은 애플리케이션이 패키지 기능을 활성화하지 않은 경우에도 모든
프로파일에서 프로토콜의 일부입니다. 사용자 지정 프로파일은 세 접근자를 모두
구현합니다. 동기 프로파일은 `NoopExecutor`를 반환할 수 있고 임베디드 프로파일은
`NoopDriver`를 반환할 수 있습니다. 실제 동작하는 연산은 구체 서비스에 의해
결정됩니다.

요청을 준비하려면 `core.runtime.config`에서 `IoOp`를 마운트하십시오(드라이버는
`RuntimeIoDriver`를 구현하고, `IoCompletion`을 산출하며, `RuntimeIoError`로
실패를 보고합니다). 각 배리언트는
이를 생성하는 데 필요한 필드를 노출합니다. `Read`와 `Write`는 디스크립터, 빌린
버퍼, 오프셋을 받습니다. `Connect`는 디스크립터와 빌린 소켓 주소를 받습니다.
`Accept`와 `Close`는 디스크립터를 받습니다. 요청을 생성하는 것만으로는 I/O가
수행되지 않습니다.

full 프로파일의 드라이버는 `submit` 중에 연산을 수행하며 호출자를 블록(block)할 수
있습니다. 제출이 성공하면 불투명한 `IoHandle`을 반환합니다. 동일한 드라이버의
`wait`에 이를 전달하여 결과를 한 번 소비하십시오. 제출이 성공했더라도 연산 자체는
실패할 수 있습니다.

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### 런타임 프로파일 선택 {#choosing-a-runtime-profile}

x86-64 또는 ARM64의 macOS와 Linux, 그리고 x86-64의 Windows에 대한 기본 구성은
`runtime = "full"`을 활성화합니다. 명시적 런타임 설정은 이 기본값을 대체합니다.
라이브러리를 준비하는 데 사용된 프로파일에 따라 해당 아카이브에 포함되는 선언이
결정됩니다. 축소된 아카이브는 `FullRuntime`을 요청하는 애플리케이션에 이를
공급할 수 없습니다.

`full` 및 `single_thread` 프로파일은 `core.runtime.task_queue`를 노출합니다.
`WorkDeque` 소유자는 가장 최신 태스크를 팝합니다. 훔치는 쪽(stealer)은 가장
오래된 태스크를 가져갑니다. 바쁜 링(ring)은 `steal()`에 `StealResult.Retry`를
반환합니다. 링 뮤텍스를 대기하는 연산에는 `push`, `pop`, `try_pop`, `steal_retry`가
포함됩니다. 실행기는 예약된 태스크에 별도의 큐를 사용합니다.

`full`, `single_thread`, `no_async`의 플랫폼 I/O 드라이버는 `submit` 중에 연산을
수행합니다. 제출은 블록될 수 있습니다. 드라이버는 결과를 큐에 넣고 반환하기 전에
호출자의 빌린 버퍼를 해제합니다. 읽기와 쓰기는 부분적으로 완료될 수 있으며 제출당
최대 4096바이트까지 처리됩니다. 각 결과는 `wait(handle)` 또는 `poll`로 한 번만
소비하십시오. 드라이버가 열려 있는 동안 존재하지 않는 핸들은 `WouldBlock`을
반환합니다.

`FullRuntime`과 `SingleThreadRuntime`은 `ProfileExecutor`를 사용합니다. 이 타입의
`AsyncExecutor` 계약은 두 가지 연산을 추가합니다. `block_on(future)`는 구체 퓨처의
연관 `Output`을 반환합니다. `spawn(future)`는 `JoinHandle<F.Output>`을 반환하며
퓨처와 그 출력 모두 `Send`를 충족해야 합니다. 두 연산 중 하나가 필요한 코드는
`AsyncExecutor` 바운드를 선언할 수 있습니다.

## 비동기 워커 구성 {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)`는 프로파일의 워커 수를 재정의합니다.
0은 호출 스레드에서 폴링을 유지합니다. 양수 값은 해당 개수만큼의 워커를
요청합니다. 음수 값은 오류를 반환합니다.

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

검증된 구성을 `AsyncRuntime.with_config`에 전달하십시오. full 프로파일은 호스트의
논리 CPU 수를 요청합니다. single-thread 프로파일은 개수를 0으로 설정하고 작업
훔치기를 비활성화합니다.

## 런타임 메트릭 및 벤치마킹 — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime`은 경량 `Runtime` 메트릭 퍼사드와 `@bench` 함수에서 사용하는
내장 벤치마킹 하네스도 정의합니다:

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

`Runtime` 퍼사드 메서드는 `0`을 보고하거나(`current_epoch`, `memory_usage`,
`allocation_count`) 아무 작업도 하지 않는(`advance_epoch`, `validate_all`)
플레이스홀더 접근자입니다.

반복 기반 시간 측정을 위해 `core.runtime`은 `Bencher`(`new`, `iter`,
`ns_per_iter`, `elapsed`, `with_iterations`), `benchmark(name, f) -> BenchmarkResult`
헬퍼, `BenchmarkResult`(`name`, `ns_per_iter`, `iterations`, `total_ns`),
그리고 `Benchmark` 컨텍스트(`new`, `run`, `report`)를 제공합니다.

`core.runtime`은 또한 실행기와 슈퍼바이저 연결을 위해 `core.intrinsics`의
저수준 런타임 인트린직을 재내보내기합니다: `global_allocator`,
`default_executor`, `default_io_driver`, `middleware_chain_empty`,
`single_thread_block_on`, `exec_with_recovery`, `spawn_supervised`,
`supervisor_log_escalation`, `supervisor_set_parent`.

## 슈퍼비전 — `runtime.supervisor` {#supervision-runtime-supervisor}

비동기 태스크에 대한 Erlang/OTP 스타일의 슈퍼비전입니다. 슈퍼바이저는 자식
집합을 소유하며, 각 자식은 자식이 실패했을 때 슈퍼바이저가 어떻게 대응할지를
선언하는 `ChildSpec`을 가집니다.

### 주요 타입 {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // 실패한 자식만 재시작
    | OneForAll          // 어느 하나라도 실패하면 모든 자식 재시작
    | RestForOne;        // 실패한 자식과 그 후속 자식들 재시작

// `RestartStrategy`가 아님 — 해당 이름은 `runtime.env`의 다른 타입에 속함.
// 슈퍼바이저용 타입에는 접두사가 붙음.
public type SupervisorRestartStrategy is
    | Permanent          // 항상 재시작
    | Transient          // 비정상 종료 시에만 재시작
    | Temporary;         // 절대 재시작하지 않음

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // 운영자가 시작한 재시작
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// 한 쌍의 설정값이 아니라 추적기임: 카운터들이 원자적이고 타입 내부에
// 존재하므로, 슈퍼바이저가 잠금 없이 윈도우를 읽음.
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// `start` 팩토리, `modules` 목록, `ty`, `significant` 없음 —
// 자식은 이름이 지정되고 스케줄링되며, 작업은 spec에 저장되는 대신
// `SupervisorHandle.supervise`에 전달됨.
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // 높을수록 먼저 시작되고 나중에 중지됨
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // 취소 후 대기, 이후 강제 종료
    | Brutal   { public timeout_ms: UInt32 }   // 최소 타임아웃 후 강제 종료
    | Infinite;                                // 무한 대기
```

`ChildSpec.new(name)`은 Transient / 5000 ms / 60초당 재시작 10회 / 우선순위
100을 제공합니다. `ChildSpec.permanent(name)`은 재시작 전략만 다릅니다.
`ShutdownStrategy.graceful()`은 5000 ms이고 `ShutdownStrategy.brutal()`은
100 ms입니다.

`ChildSpec`과 `SupervisorRestartStrategy`는 `Clone`을 구현합니다. 자식 명세를
복제하면 이름, 재시작 정책, 제한, 타임아웃 및 우선순위가 보존됩니다. 구성은
선택적 자식 명세를 보유하고 복제할 수도 있습니다.

### 슈퍼바이저 생성 {#creating-a-supervisor}

```verum
// 여기서는 윈도우가 두 개의 일반 숫자로 존재하며, `RestartIntensity`는
// 슈퍼바이저가 이로부터 구축하는 런타임 추적기임. `AutoShutdownStrategy`는
// 없으며, 이름은 `Maybe<Text>`가 아닌 `Text`임.
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // 나머지 두 전략도 제공
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

각 재시작 시 새 퓨처가 생성되도록 팩토리를 `supervise`에 전달하십시오.
등록된 자식 수와 실행 중인 자식 수를 확인하려면 `status()`를 사용하십시오.
`shutdown()` 동안 슈퍼바이저는 등록을 닫고 우선순위 순서대로 자식을 중지합니다.

`set_parent(&parent)`는 약한(weak) 링크를 유지합니다. 부모가 에스컬레이션을
수신해야 하는 동안 부모 핸들을 유지하십시오. 슈퍼바이저를 자기 자신이나 자손 중
하나에 연결하려고 시도하면 `SupervisorError.InvalidSpec`을 반환하고 기존 부모를
유지합니다.

### 내장 단축 함수 {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### 에스컬레이션 {#escalation}

슈퍼바이저가 `RestartIntensity`를 초과하면 `EscalationPolicy`에 따라 부모
슈퍼바이저로 에스컬레이션합니다:

```verum
public type EscalationPolicy is
    | RestartSubtree         // 이 슈퍼바이저의 모든 자식 재시작
    | EscalateToParent       // @default 분기
    | Terminate              // 전체 트리 중지
    | LogAndIgnore;          // 비중요 자식용

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent`는 다른 정책을 가진 슈퍼바이저에 도달할 때까지 살아 있는
부모 링크를 따라 올라갑니다. 체인의 마지막 슈퍼바이저도 `EscalateToParent`를
사용하는 경우, 실패를 기록하고 자신의 자식들을 종료합니다. 에스컬레이션 메시지에는
원인이 된 실패와 이를 전달한 슈퍼바이저들의 ID가 포함됩니다.

## 복구 — `runtime.recovery` {#recovery-runtime-recovery}

재시도 루프, 서킷 브레이커, 백오프 및 지터를 제공합니다. 모든 프로파일에서
사용할 수 있습니다(`no_async` 포함 — 동기 형태도 동일한 타입을 사용합니다).

### 재시도 {#retry}

이 모듈의 모든 이름은 `Recovery` 접두사를 가집니다 — 접두사가 없는
`BackoffStrategy`와 `RetryPolicy`는 선언되어 있지 않습니다. 지연 시간은
`Duration`이 아니라 밀리초 단위이며, 피보나치(Fibonacci) 분기는 없습니다.

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // 즉시 재시도

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // 승수 2
}

// 함수 타입이 아니라 합 타입임.
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // 타임아웃, 연결 재설정
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // 지연 시간의 0-100 퍼센트
    | Fixed(UInt64)                    // 이 밀리초만큼 가감
    | Full;                            // 0 .. 지연 시간

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// 구성과 정책은 두 개의 별도 타입임: 정책은 실행 중 상태를 보유함.
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // 기록된 재시도 횟수; 0에서 시작
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

재시도 정책은 `record_retry(message)`에 전달된 메시지의 소유권을 가져갑니다.
가장 최근의 메시지는 `last_error`에서 확인할 수 있습니다. `reset()`을 호출하면
해당 메시지가 지워지고 `current_attempt`가 초기화됩니다. 누적 수명 카운터인
`total_retries`는 보존됩니다.

### 서킷 브레이커 {#circuit-breaker}

```verum
// 세 개의 단순 배리언트 — 마감 시한과 시도 횟수는 상태의 페이로드가 아니라
// 브레이커 자체의 상태임.
public type RecoveryCircuitState is
    | Closed                 // 정상
    | Open                   // 거부 중
    | HalfOpen;              // 복구 테스트 중

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // 이 시간 후 Open -> HalfOpen 전환
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* 원자적 상태 */ };
public type CircuitBreakerStats is { /* 카운터 */ };
public type CircuitBreakerError<E> is
    | Open                     // 브레이커가 호출을 거부함; 내부 오류 없음
    | Failed(E);               // 호출이 실행되어 E와 함께 실패함
```

`execute_with_retry`는 가변 정책과 인자가 없는 함수를 받습니다. 각 시도는
`Output = Result<T, E>`인 새 퓨처를 생성하기 위해 해당 함수를 호출합니다.
`execute_with_circuit_breaker`는 공유 브레이커와 동일한 종류의 함수를 받습니다.
열린(open) 상태의 브레이커는 함수를 호출하기 전에 `CircuitBreakerError.Open`을
반환합니다. 실패한 호출은 구성된 술어(predicate)가 해당 오류를 실패 카운터에서
제외하더라도 `CircuitBreakerError.Failed(error)`를 반환합니다.

두 헬퍼 모두 팩토리가 이미 보유하고 있는 참조를 반환할 수 있습니다. 참조
대상(referent)은 반환된 결과보다 오래 살아 있어야 합니다. 퓨처는 일시
중단(suspend)되었다가 해당 참조를 반환할 수 있습니다. 임시 퓨처가 소유한 필드에
대한 참조를 반환하면 호출자에게 댕글링 참조(dangling reference)가 남게 되므로
컴파일러는 그러한 구현을 거부합니다.

### 인라인 배리언트 {#the-inline-variants}

`InlineCircuitBreaker`와 `InlineRetryPolicy`는 핫 패스에서 힙 할당을 피하기
위해 값으로 저장되며, 위의 `RecoveryCircuitBreaker`와 `RecoveryRetryPolicy`는
태스크 간에 공유되는 장기 수명 상태를 위한 것입니다. `RuntimeRecoveryStrategy`가
둘 중 하나를 선택합니다.

## 스레드 — `runtime.thread` {#threads-runtime-thread}

OS 수준 스레드입니다. 스레딩을 지원하는 프로파일(`full`, `no_async`)에서만
사용할 수 있습니다. `single_thread`, `no_heap`, `embedded`에서는 중단됩니다.
이 모듈은 지원하는 플랫폼 경계로
`@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`를
선언합니다. FreeBSD는 호스트 구현으로 폴백하지 않고 모듈 경계에서 제외됩니다.

macOS에서 `ThreadId.current()`와 `Thread.current_id()`는 호출 스레드에 대한
Darwin 커널 식별자를 반환합니다. 양보(yield)해도 해당 식별자는 유지됩니다.
`Thread.available_parallelism()`은 프로세스에서 사용할 수 있는 프로세서 수를
보고합니다. `Thread.sleep_ms(n)`과 `Thread.sleep(duration)`은 호출 스레드를
일시 중단합니다. 0 또는 음수 기간은 즉시 반환합니다. 스케줄링으로 인해 양수
슬립은 요청한 시간보다 더 오래 지속될 수 있습니다.

네이티브 macOS에서 `Thread.builder().name("sum").spawn(calculate)`는 join
가능한 스레드를 시작합니다. `calculate`가 `19 * 4 - 3`을 반환하면 핸들을
join할 때 `Result.Ok(73)`을 반환합니다. 콜백은 동기식이어야 하며 어떠한 값도
캡처하지 않아야 합니다. 지역 변수를 캡처하는 클로저나 거부된 스택 크기는
콜백이 실행되기 전에 `ThreadError.SpawnFailed`를 발생시킵니다. 시작 실패를
처리하려면 `ThreadBuilder.spawn`을 사용하십시오. 편의 메서드 `Thread.spawn`은
실패 시 패닉(panic)을 일으킵니다. 고수준 빌더는 네이티브 Linux 및 Windows에서
`SpawnFailed`를 반환합니다.

핸들은 한 번 join할 수 있습니다. 워커가 시작되면 해당 식별자를 사용할 수
있습니다. join은 워커를 기다렸다가 결과를 호출자에게 이동합니다. 콜백 내부의
패닉은 `ThreadError.Panicked`를 생성합니다. 실패한 네이티브 join은
`ThreadError.JoinFailed`를 생성합니다. join하지 않은 핸들을 드롭하면 워커가
분리(detach)됩니다. 워커가 종료되면 그 결과는 해제됩니다.

인터프리터는 명시적인 외부 링크 이름이 있는 선언을 포함하여 `pthread_create`,
`pthread_join`, `pthread_detach`에 대해 지원되지 않는 연산 오류를 보고합니다.
또한 원시 Linux `clone` 및 `clone3` 시스템 호출도 거부합니다.

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* 비공개 필드 */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()`는 호출 스레드에서 가장 안쪽 호출부터 시작하여 최대
64개의 활성 프레임을 기록합니다. 인터프리터는 함수 이름과 사용 가능한 소스
위치를 제공합니다. 인터프리터의 프레임은 명령어 포인터가 0입니다. 네이티브
macOS 프레임은 반환 주소를 포함합니다. 심볼 및 소스 필드는 비어 있습니다.
다른 네이티브 타겟은 빈 트레이스를 반환할 수 있습니다.

`trace.frames()`를 인덱싱하기 전에 `trace.len()` 또는 `trace.is_empty()`를
사용하십시오. 예를 들어, `trace.frames()[0].ip`는 네이티브 macOS에서 가장
안쪽의 반환 주소를 읽습니다. `StackTrace.empty()`는 모든 티어에서 빈 트레이스를
생성합니다.

## 블로킹 워커 풀 {#blocking-worker-pools}

정수 인자를 받는 블로킹 작업에는 `ThreadPool`을 사용하십시오. 자유 함수나
캡처된 값이 없는 클로저를 사용하십시오. 제출 시 호출 가능 객체(callable)가
다른 함수를 통해 전달되더라도 검사를 수행합니다. 값이나 참조를 캡처하는 콜백은
작업이 큐에 들어가기 전에 거부됩니다.

로컬 풀은 워커를 재사용합니다. 프로세스 전역 풀은 첫 번째 제출 시 시작됩니다.
`pool.submit(func, arg)`는 인스턴스 메서드인 반면 `ThreadPool.global_submit(func, arg)`는
`ThreadPool`의 **정적** 메서드입니다. 두 메서드 모두 `fn(Int) -> Int`를 받아
`PoolTaskHandle`을 반환하므로 작업을 임의의 순서로 수집할 수 있습니다.

| 메서드 | 종류 | 시그니처 |
|---|---|---|
| `ThreadPool.new` | 정적 | `fn new(num_workers: Int) -> ThreadPool` (`<= 0`일 때 기본값 `4`) |
| `ThreadPool.submit` | 인스턴스 | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | 정적 | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | 인스턴스 | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | 정적 | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | 인스턴스 | `fn join(&mut self) -> Int` (멱등적; 이후 호출은 `0` 반환) |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

인터프리터는 `submit`과 `global_submit`으로 제출된 작업을 호출 스레드에서
실행합니다. Darwin에서는 네이티브 워커가 운영체제 스레드에서 콜백을 실행합니다.
다른 네이티브 타겟은 이 풀을 제공하지 않습니다. 양수의 워커 수는 로컬 풀의
크기를 선택합니다. 0이나 음수를 전달하면 워커 4개를 선택합니다.

완료 여부를 자체적으로 알리는 작업에는 `pool.dispatch(callback, arg)` 또는
`ThreadPool.global_dispatch(callback, arg)`를 사용하십시오. 둘 다 `fn(Int)`를
받고 `Unit`을 반환합니다. 공개 풀 콜백은 일시 중단 없이 완료되어야 합니다.
Darwin에서 `dispatch`는 큐가 작업을 수락할 때 반환됩니다. 가득 찬 큐는 여유
공간이 생길 때까지 대기합니다. 인터프리터는 제출 중에 로컬 콜백을 실행하고
중첩된 전역 콜백은 다음 스케줄러 턴에 큐에 넣습니다. 로컬 풀을 닫으면 수락된
작업들이 모두 소진될 때까지 처리됩니다.

비동기 데이터베이스 워커와 파일시스템 워처는 별도의 스케줄러 연산을 통해
진입합니다. 인터프리터는 첫 번째 명령어를 실행하기 전에 워커를 큐에 넣고,
양보(yield) 전후로 지역 값을 보존합니다.

로컬 풀을 드롭하면 워커들을 join합니다. 완료 핸들은 해당 풀보다 오래 살아
있을 수 있습니다. 첫 번째 `join()` 호출은 콜백 결과를 반환하고, 이후 호출은
0을 반환합니다. 수집되지 않은 핸들을 드롭하면 완료를 기다린 뒤 결과를 버립니다.

## 시간 — `runtime.time` {#time-runtime-time}

`runtime.time`은 `core.intrinsics.runtime.time`에 있는 정식의 연결된 선언들에
대한 얇은 재내보내기입니다 — 런타임 트리를 중복하지 않고 단일 정식 정의를
유지함으로써 두 티어 모두를 위한 단일 진실 공급원(single source of truth)
역할을 합니다. `Instant`, `Duration` 및 달력 타입은 여기가 아니라
[`core.time`](/ko/docs/stdlib/time)에 위치합니다.

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — 단조 나노초
    realtime_secs,     // fn() -> Int64  — Unix 초
    realtime_nanos,    // fn() -> UInt64 — Unix 나노초
    num_cpus,          // fn() -> Int    — 논리 CPU 수
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

소비자 마운트(mount)는 각 재내보내기의 정규화된 대상을 유지합니다.
`core-tests/runtime/time/`은 이 심(shim)을 통해 `monotonic_nanos`와
`num_cpus`가 의도한 런타임 구현에 도달하는지 검사합니다.

## 스레드 로컬 스토리지 — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls`는 전용 `user_tls_slots` 저장소(VBC 옵코드 `TlsGet` `0xE9` /
`TlsSet` `0xEA`, `SyncExtended` `0xF3` `TlsSlot*` 하위 옵코드 `0x50–0x54`,
및 `PushContext` / `PopContext` `0xB3` / `0xB4`; 컨텍스트 시스템은 별도의 상위
슬롯을 채우므로 충돌할 수 없습니다) 위의 원시 슬롯 API인
`core.intrinsics.runtime.tls`의 얇은 재내보내기입니다.

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — 균형 쌍:
    tls_frame_pop,     // fn()                  — 최상위(TOP) 프레임을 팝
    tls_read_ptr, tls_write_ptr,      // <T> 원시 오프셋 접근
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

프레임 규율에 유의하십시오: `tls_frame_pop()`은 인자를 받지 않습니다 — 토큰
주소 기반 복원이 아니라 균형 스택 팝(balanced-stack pop)입니다.

## 스택 / 아레나 / 풀 할당기 — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

고정 `[Byte; SIZE]` 버퍼 위에서 동작하는 결정론적 지연 시간 할당기입니다.
주 용도는 `no_heap` / `embedded` 프로파일(`EmbeddedRuntime`의 할당기)입니다.
이 모듈은 cfg로 제한되어 있지 않으므로, 자체 완결적인 구현을 full 런타임에서도
사용할 수 있습니다(요청 아레나, 연결 풀). 실제 API 표면은 다음과 같습니다:

```verum
public type StackAllocator<const SIZE: Int> is { /* 버퍼 + 범프 top + 워터마크 */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* 청크 기반 */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* 프리리스트 */ };
// 프리셋: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // LIFO 전용
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // 누적 워터마크는 유지
    public fn reset_all(&mut self);   // 워터마크까지 초기화
}
```

세 할당기는 모두 `core.mem.allocator.Alloc`을 구현합니다. 스택 할당은 반환된
주소를 백킹 버퍼 내에서 정렬합니다. 아레나는 요청된 크기와 정렬이 현재 청크에
들어가지 않을 때 다음 청크로 이동합니다. 풀은 머신 워드보다 작은 블록을 포함하여
자유 블록을 해당 내용과 별도로 추적합니다. 크기를 초과하거나 고갈된 요청이
들어와도 살아 있는 할당은 보존됩니다. 재할당은 새 크기에 들어맞는 초기화된
접두사를 보존합니다.

다음 풀은 1개의 블록을 위한 공간이 있습니다. 두 번째 할당은 고갈을 보고하며,
첫 번째 블록의 바이트는 해제될 때까지 읽을 수 있는 상태로 유지됩니다.

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

구체 타입과 `Alloc`을 통한 호출은 소스 컴파일 및 저장된 VBC(Verum 바이트코드)에서
작동합니다. 표준 라이브러리 아카이브를 통해 const 제네릭 메서드를 로드하는
것에는 별도의 메서드 조회 제한이 있습니다.

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>`와 `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>`는 `StackAllocator`
또는 `ArenaAllocator`에 대한 가변 대여를 감싸고 `Drop` 시 세이브포인트를
자동으로 복원합니다. 편의 별칭으로는 `SmallArena`(4 KiB × 16), `MediumArena`
(16 KiB × 32), `ConnectionPool`(`PoolAllocator<1024, 128>`)이 있습니다.

`no_heap` 환경에서 `Heap.new(v)`를 거부하는 것과 같은 빌드 타임 프로파일 강제는
구현되지 않았습니다.
[런타임 티어 → 프로파일](/ko/docs/architecture/runtime-tiers#axis-3-runtime-profiles)을
참고하십시오.

## 컨텍스트 브리지 — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge`는 AOT에서 방출되는 `CtxGet`, `CtxProvide`, `CtxEnd` 및
스폰 트램폴린을 `core.sys.common`의 정식 슬롯 저장소(AOT에서는 플랫폼 TLS 슬롯,
Tier 0에서는 인터프리터의 `ContextStack`)에 연결합니다.

| 함수 | 시그니처 | 동작 |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | `slot_id`의 원시 슬롯 워드를 읽으며, 설정되지 않았거나 범위를 벗어나면 `0`을 반환합니다. |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | `slot_id` 슬롯에 `value`를 설치합니다. `slot_id`가 `0..CONTEXT_SLOT_COUNT` 밖이면 패닉합니다. |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | 스코프 종료 시 `slot_id` 슬롯을 비웁니다. `slot_id`가 `0..CONTEXT_SLOT_COUNT` 밖이면 패닉합니다. |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | `0..CONTEXT_SLOT_COUNT`에서 현재 채워진 컨텍스트 슬롯 수를 셉니다. |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | 널, 음수 개수, 오버플로 가드와 함께 부모 스폰 버퍼에서 자식 스레드의 TLS 슬롯으로 16바이트로 패킹된 `(slot_id: Int64, value: Int64)` 항목 `count`개를 복사합니다. |

## 작업 훔치기 및 제한된 큐 — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue`는 뮤텍스로 보호되는 제네릭 작업 훔치기 덱(deque)과
제한된 MPMC FIFO 큐를 제공합니다(실행기의 내부 고정 크기 `ChaseLevDeque`와는
별개입니다). 소유자는 가장 최신 태스크(`pop_back`)를 팝하는 반면, 훔치는
쪽(stealer)은 가장 오래된 태스크(`pop_front`)를 가져갑니다.

| 타입 | 주요 메서드 | 의미론 |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | 논블로킹 훔치기 시도의 결과(대상 큐의 잠금이 경합 중일 때 `Retry`). |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | 소유자 측 덱(`DEFAULT_CAPACITY = 256`, `MIN_CAPACITY = 16`, `MAX_CAPACITY = 1 << 24`). `T: Send`일 때 `Send` + `Sync`를 구현합니다. |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | 복제 가능한 스틸러 핸들. `steal()`은 바쁜 링을 `Retry`로 건너뛰며, `steal_retry()`와 `steal_batch()`는 잠금을 대기합니다. |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | 성공 시 `start_index`를 전진시키는 라운드 로빈 피어 훔치기를 갖춘 워커별 덱 모음. |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | 제한된 MPMC FIFO(용량은 최소 2 이상인 2의 거듭제곱으로 올림됨). 가득 찬 큐는 항목을 버리지 않고 `Result.Err(value)`를 반환합니다. |

## 타입 지정 동시성 — `core.concurrency` {#typed-concurrency-core-concurrency}

`core.async` 및 `core.sync` 너머의 고수준 타입 지정 동시성 모델은
**[`core.concurrency`](/ko/docs/stdlib/concurrency)**를 참고하십시오:

- `core.concurrency.process` — 동시성 프로세스들이 타입 지정 채널 위에서
  합성되는 Hoare-CSP 및 π-미적분(π-calculus) 프로세스 대수.
- `core.concurrency.session` — 프로토콜 불일치와 교착 상태를 방지하기 위해
  컴파일 타임에 검사되는 Honda-Vasconcelos-Kubo 세션 타입 채널
  프로토콜(`Send`, `Recv`, `End`).

OS 자식 프로세스 실행(`Command`, `Child`, `ExitStatus`, `Stdio`)은
**[`core.io`](/ko/docs/stdlib/io)**(`core.io.process`)를 참고하십시오.
터미널 및 TTY 제어는 **[`core.term`](/ko/docs/stdlib/term)**을 참고하십시오.

## 참고 자료 {#see-also}

- **[아키텍처 → 실행 환경](/ko/docs/architecture/execution-environment)**
  — 전체 θ+ 레이아웃 및 수명 주기.
- **[아키텍처 → 런타임 티어](/ko/docs/architecture/runtime-tiers)**
  — 실행 모드, CBGR(권한 기반 세대 참조) 안전성 티어 및 6개 런타임 프로파일.
- **[표준 라이브러리 → 비동기](/ko/docs/stdlib/async)** — `Future`, `Task`,
  `nursery`, `spawn_with`, 채널, 스트림.
- **[표준 라이브러리 → 동시성](/ko/docs/stdlib/concurrency)** — π-미적분
  프로세스 대수와 세션 타입 프로토콜.
- **[표준 라이브러리 → io](/ko/docs/stdlib/io)** — 파일, 스트림 및 자식 프로세스 (`core.io.process`).
- **[표준 라이브러리 → 동기화](/ko/docs/stdlib/sync)** — 뮤텍스, rwlock,
  원자적 연산, 배리어.
- **[표준 라이브러리 → term](/ko/docs/stdlib/term)** — 터미널 스타일링, 레이아웃 및 TTY 프리미티브.
- **[언어 → 비동기 및 동시성](/ko/docs/language/async-concurrency)**
  — 사용자 대상 언어 구문.
- **[언어 → 오류 처리](/ko/docs/language/error-handling)** —
  `throws`, `try`, `recover`, `defer`, `errdefer`.
