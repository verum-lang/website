---
sidebar_position: 15
title: "실행 환경 (θ+)"
description: "메모리, 기능(capability), 오류 복구 및 동시성이 하나의 런타임 구조로 통합되는 방식을 구현 기준으로 정리한 Verum 런타임 내부 구조입니다."
locale: "ko"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/ko/docs/architecture/execution-environment"
---

# 통합 실행 환경 (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv`는 명시적으로 생성된 실행 환경의 메모리 설정, 기능(capability) 바인딩, 복구 상태 및 태스크 식별 정보를 보관합니다. `ExecutionEnv.new()`는 독립 실행형 루트를 생성합니다. `core.runtime.run`은 동기 콜백에 새로운 루트를 `&mut ExecutionEnv`로 전달하며, 대여는 콜백 내부에 유지해야 합니다. `fork()`는 고유한 식별 정보와 부모 ID에 대한 링크를 가진 자식 환경을 생성합니다.

## 빠른 시작 {#quick-start}

명시적 컨텍스트 값을 제공하고 호출 경계를 넘어 이를 읽어, Verum의 실행 환경 의존성 모델이 실제로 동작하는 방식을 확인합니다:

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## 환경 필드 {#environment-fields}

| 섹션 | 내용 |
| --- | --- |
| 헤더 | 환경 ID, 생성 시각, 부모 ID, 플래그 |
| `MemoryContext` | CBGR(권한 기반 세대 참조) 계층, 할당자, 세대 추적기, 전송 경계 상태 |
| `CapabilityContext` | 컨텍스트 슬롯 및 동적 바인딩 |
| `RecoveryContext` | 슈퍼바이저, 서킷 브레이커, 재시도 정책, 지연 핸들러 |
| `ConcurrencyContext` | 스케줄러, I/O 드라이버, 격리, 병렬성 및 태스크 식별 정보 |

## 축 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

독립 실행형 루트에는 연결된 할당자가 없습니다. 구성된 환경은 소유 프로필로부터 할당자를 대여합니다.

### 런타임 안전 계층(CBGR) {#runtime-safety-tiers-cbgr}

`core/runtime/env.vr`의 `detect_optimal_tier()`는 현재 빌드에 대한 환경 설정을 선택합니다. `@cfg(debug_assertions)`에서는 `Tier0_Full`, `@cfg(runtime = "embedded")`에서는 `Tier3_Unchecked`, 그 외의 경우에는 `Tier1_Epoch`를 선택합니다.

컴파일러가 참조별로 실제로 할당하는 계층은 `crates/verum_cbgr`의 3가지 배리언트를 가진 `CbgrTier`입니다. 두 계층이 일치하지 않는 이유는 [런타임 계층](/ko/docs/architecture/runtime-tiers)을 참고하십시오. 아래의 4가지 배리언트는 이 필드 자체의 열거형입니다:

| 배리언트           | 역참조당 설계 예산 | 보장 사항                                    |
|-------------------|-------------------------|----------------------------------------------|
| `Tier0_Full`      | < 15 ns 목표            | 전체 CBGR: 세대 + 에포크 + 경계 검사         |
| `Tier1_Epoch`     | ~8 ns 예산              | 세대 + 에포크만 검사                         |
| `Tier2_Gen`       | ~3 ns 예산              | 세대만 검사                                  |
| `Tier3_Unchecked` | 0 ns                    | 런타임 검사 없음 (`unsafe` 필요)             |

개별 참조에 대해 컴파일러는 건전성을 증명할 수 있는 최소 `CbgrTier`를 선택합니다. 이 선택을 구동하는 이스케이프 분석에 대해서는 [CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)를 참고하십시오.

### 포크 의미론(자식 태스크) {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // 새 세대
        send_boundary:       true,               // 태스크 간 경계 표시
        send_boundary_count: 0,
    }
}
```

자식은 할당자를 상속받고 자체 세대 추적기로 시작합니다. 포크 시 `send_boundary` 플래그가 설정됩니다.

각 `Shared<T>` 할당은 고유한 강한 참조(strong) 카운트와 약한 참조(weak) 카운트를 가집니다. 새 소유자는 강한 참조 카운트 1로 시작합니다. 소유자를 복제하면 카운트가 2로 증가하며, 복제된 소유자가 블록을 벗어나면 카운트가 1로 돌아옵니다.

## 축 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 값 제공 및 조회 {#providing-and-retrieving-a-value}

기존 값으로부터 `CapabilityLoan<T>`를 생성하고 해당 홀더에 대한 참조를 `provide`에 전달합니다. 바인딩은 홀더를 대여 상태로 유지하므로, 홀더와 값 모두 환경의 마지막 사용 시점까지 생존해야 합니다. `get<T>()`는 `Maybe<&T>`를 반환하며 요청된 타입을 홀더가 등록한 타입과 대조 검사합니다. 필드가 동일하더라도 다른 레코드 타입이면 다른 타입으로 취급됩니다. 이 검사된 조회의 네이티브 컴파일은 런타임 타입 테스트에서 중단되며, 인터프리터는 소스 컴파일된 바이트코드와 저장된 바이트코드 모두에서 이를 지원합니다.

### 번호 지정 슬롯 {#numbered-slots}

`set_slot`은 명시적 인덱스에 타입이 지정된 홀더를 설치합니다. `get_slot<T>`은 슬롯 경계와 기록된 타입을 검사합니다. 번호가 지정된 항목과 동적 항목은 별도의 맵을 가집니다. 조회는 값에 접근하지 않고도 `Maybe.None`을 반환할 수 있습니다.

### 바인딩 포크 {#forking-bindings}

`fork()`는 두 바인딩 테이블을 모두 복사합니다. 부모와 자식은 동일한 제공된 값을 읽을 수 있으며, 자식의 바인딩을 교체해도 부모 테이블은 그대로 유지됩니다. 두 테이블 중 하나라도 이를 참조하는 동안에는 원래 홀더가 살아 있어야 합니다.

## 축 3 — `RecoveryContext` {#pillar-3-recoverycontext}

슈퍼비전 트리와 통합된 내결함성(fault tolerance) 계층입니다. 핵심은 일반적인 경우가 힙이 아닌 **인라인으로** 저장되어 핫 패스에서 할당이 전혀 발생하지 않는다는 점입니다.

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` — 64바이트 {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // 인라인으로 최대 24 UTF-8 바이트
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // half-open 시험용
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

각 환경은 8개의 콤팩트한 `EnvInlineCircuitBreaker` 슬롯과 오버플로 테이블(`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`)을 소유합니다. 콤팩트 슬롯에는 최대 24 UTF-8 바이트의 서비스 이름, 16비트 실패(`<= 65535`) 및 시험(`<= 65535`) 횟수, 그리고 밀리초 단위의 32비트 쿨다운(`<= 4294967295`)이 저장됩니다. 더 넓은 정책, 더 긴 이름 및 추가 항목은 오버플로 맵으로 넘겨지며, 콤팩트 범위를 벗어나는 매개변수로 인라인 서비스를 재등록하면 해당 인라인 슬롯이 제거되고 `overflow`로 마이그레이션됩니다. 서비스는 `register_circuit_breaker`로 등록하고 `get_circuit_breaker`로 조회하며, 등록되지 않은 이름에 대해서는 `Maybe.None`을 반환합니다.

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32바이트 {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // 오류 타입별 조회에 사용
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

4개의 슬롯이 인라인 재시도 정책을 보관합니다(`core/runtime/env.vr`의 `RecoveryContext` 내부 `EnvInlineRetryPolicy`는 `backoff_strategy`, `jitter_factor`, `_padding: [Byte; 12]`를 포함한 위 레이아웃을 사용하며, `core/runtime/recovery.vr`는 `backoff_type`, `jitter_type`, `jitter_value`, `_padding: [Byte; 11]`를 가진 별도의 32바이트 `InlineRetryPolicy`를 정의합니다). 선택적 `retry_policies_overflow` 맵은 환경에 속합니다.

### 상속 규칙 {#inheritance-rules}

자식은 슈퍼바이저와 재시도 설정을 상속받으며, 빈 브레이커 테이블과 지연 스택으로 시작합니다. 부모는 자체 테이블을 유지합니다.

### 지연 핸들러 {#deferred-handlers}

`push_defer`는 이 환경에 `fn()`을 등록합니다. `run_defers()`는 등록의 역순으로 핸들러를 제거하고 각각을 한 번씩 호출합니다. 이 명시적 스택은 언어의 어휘적 `defer`와 독립적으로 실행할 수 있습니다.

## 축 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

새로 생성된 환경은 고유한 태스크 ID를 가집니다. 포크는 부모 식별 정보를 기록하고 구성된 서비스를 상속받으며 자체 태스크 로컬 스토리지로 시작합니다. 독립 실행형 루트는 실행기와 I/O 드라이버를 비워 둡니다.

## 격리 모델 {#isolation-models}

`Shared`, `SendOnly`, `Full`은 환경 설정입니다. `SupervisorSpawnConfig`에서 격리 또는 우선순위 재정의를 설정하면 스코프 지정 자식을 기술합니다. 분리된(detached) 제출 API는 스케줄러가 적용할 수 없는 설정에 대해 호출자에게 퓨처를 반환합니다.

## 런타임 프로필 {#runtime-profiles}

표준 라이브러리는 `core/runtime/` 및 `core/sys/` 전반에 걸쳐 `@cfg(runtime = "...")` 태그가 붙은 **6가지 런타임 프로필**을 중심으로 구성됩니다. 이 분류 체계는 **[런타임 계층 및 프로필](/ko/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**과 일치합니다:

:::caution{title="런타임 프로필 선택"}
이 6가지 프로필은 표준 라이브러리의 의도된 분류 체계를 정의하며 모듈들은 그에 따라 `@cfg(runtime = "...")` 어트리뷰트를 가집니다. 현재 프로필을 선택하는 CLI 플래그나 `[build] runtime` 매니페스트 키는 없으며, 지원되지 않는 기능의 빌드 타임 거부(예: `no_heap` 환경에서 `Heap<T>` 링크 거부)도 구현되어 있지 않습니다. stdlib 사전 컴파일러는 `verum_compiler::module_utils`의 `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]`을 통해 `embedded` 및 `none` 프로필을 제외하고 나머지 네 가지만 컴파일에 포함합니다.
:::

| 프로필 | 실행기 | 힙 | 스레드 | I/O 드라이버 | 사용 사례 |
|---|---|---|---|---|---|
| `full` | 작업 훔치기(Work-stealing) | 시스템 할당자 | OS 스레드 | `io_uring` / `kqueue` / IOCP | 서버, CLI, 데스크톱 앱 |
| `single_thread` | 협력형(Cooperative) | 시스템 할당자 | 현재 스레드만 | 단일 스레드 리액터 | WASM, 브라우저, 임베디드 단일 코어 |
| `no_async` | — | 시스템 할당자 | OS 스레드 | 블로킹 POSIX / Windows | 배치 도구, 퓨처 없는 CLI |
| `no_heap` | 협력형(Cooperative) | 스택 전용 | 현재 스레드만 | 폴링 전용 | 실시간, 안전 핵심(safety-critical) |
| `embedded` | — | 스택 전용 | 현재 스레드만 | MMIO / 레지스터 전용 | 마이크로컨트롤러, 프리스탠딩 |
| `no_runtime` (`@cfg(runtime = "none")`) | — | 스택 전용 | 현재 스레드만 | 없음 | 런타임 전혀 없음 — `core/sys/no_runtime.vr` |

`core/runtime/config.vr`에서 `FullRuntime`, `SingleThreadRuntime` 및 `SyncRuntime`은 `PlatformIOEngine`을 통해 `RuntimeIoDriver`를 구현합니다(`submit` 중 소유되고 단일 전달되는 큐 완료 항목을 포함한 바운드 블로킹 전송). 반면 `@cfg(any(runtime = "no_heap", runtime = "embedded"))`는 `no_heap`과 `embedded` 모두를 `EmbeddedRuntime`(`StackAllocator<4096>`, `NoopExecutor`, `NoopDriver`)에 매핑합니다.

## 스코프 및 태스크 수명 주기 {#scope-and-task-lifecycle}

`core.runtime.is_initialized()`는 `ctx_has(RUNTIME_SCOPE_SLOT)`(슬롯 `12_u8`)을 검사하여 호출 스레드가 활성 런타임 스코프 내부에 있는지 보고합니다. `run`, `run_operation`(`RuntimeOperation` 대상) 및 `with_runtime<R, F>`는 스레드 로컬 컨텍스트 프레임을 푸시하고 `RUNTIME_SCOPE_SLOT`에 토큰을 설치하는 아핀(affine) `RuntimeFrame`에 진입하며, `Result<(), RuntimeScopeError>`(`Initialization(RuntimeInitError) | Context(SysContextError)`)를 반환합니다. `with_runtime`은 또한 초기화된 프로필을 아핀 `RuntimeOwner<R>`로 감싸며, 이 `Drop`은 콜백과 환경이 종료된 후 `profile.shutdown()`을 실행합니다. 중첩 스코프는 독립적인 프레임을 푸시하고 서로 다른 환경을 수신하며, 반환 또는 언와인드 시 인터프리터는 이전 스레드 로컬 컨텍스트 슬롯을 복원합니다. 네이티브 언와인드는 콜백에 도달하기 전에 실패할 수 있습니다.

환경은 주변 전역 조회나 별도의 enter/exit 함수를 통해 노출되지 않고 스코프 콜백에 `&mut ExecutionEnv`로 직접 전달됩니다. `ExecutionEnv`는 `id()`, `parent_id()`, `age_nanos()`, `memory()` / `memory_mut()`, `capabilities()` / `capabilities_mut()`, `error_recovery()` / `error_recovery_mut()`, `concurrency()` / `concurrency_mut()`, 및 `cleanup()`(`Drop`에 의해서도 자동 호출됨)을 노출합니다.

`SupervisorSpawnConfig.apply_to_env(parent.fork())`는 타입이 지정된 바인딩과 지원되는 환경 설정을 스코프 지정 자식에 적용합니다. 반환된 환경은 프로바이더 대여를 유지하며 해당 스코프 내에 머무릅니다. 분리된 제출은 활성 `AsyncRuntime`과 타입이 지정된 `JoinHandle`을 사용하며, 거부된 제출은 `ConfiguredSpawnError`를 통해 원래의 퓨처를 반환합니다. 자세한 내용은 [표준 라이브러리 런타임 레퍼런스](/ko/docs/stdlib/runtime#execution-environment-runtime-env)를 참고하십시오.

언어 수준의 의존성 주입과 비동기 폴링에는 고유한 API가 있습니다. 애플리케이션은 `provide` 및 `using`과 독립적으로 명시적 기능 바인딩을 사용할 수 있습니다.

## 바이트코드와 OS 경계 {#zero-ffi-execution-path}

런타임은 `crates/verum_vbc/src/instruction.rs`에 정의된 **VBC 내장 함수 및 시스템 옵코드**를 통해 OS 연산을 모델링합니다. 아래 표는 바이트코드 경계를 설명하며, 그 자체로 인터프리터 핸들러나 네이티브 하강이 OS에 도달하는 방식을 규정하지는 않습니다.

### 직접 시스템 옵코드(`0xE0–0xEA`) {#direct-system-opcodes-0xe0-0xea}

| 옵코드 | 이름 | 역할 |
|---:|---|---|
| `0xE0` | `SyscallLinux` | 원시 Linux 시스템 콜: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | 메모리 매핑 영역(`sys.mmap`) |
| `0xE2` | `Munmap` | 메모리 매핑 해제 영역(`sys.munmap`) |
| `0xE3` | `AtomicLoad` | 원자적 로드(`sys.atomic_load`) |
| `0xE4` | `AtomicStore` | 원자적 스토어(`sys.atomic_store`) |
| `0xE5` | `AtomicCas` | 원자적 비교 후 교환(`sys.atomic_cas`) |
| `0xE6` | `AtomicFence` | 메모리 펜스(`sys.atomic_fence`) |
| `0xE7` | `IoSubmit` | 활성 I/O 엔진(`io_uring`, `kqueue`, IOCP)에 I/O 작업 제출 |
| `0xE8` | `IoPoll` | 완료 항목에 대해 활성 I/O 엔진 폴링 |
| `0xE9` | `TlsGet` | 스레드 로컬 스토리지 슬롯 읽기 |
| `0xEA` | `TlsSet` | 스레드 로컬 스토리지 슬롯 쓰기 |

### 확장 시스템 패밀리 게이트웨이(`0xF0–0xF3`) {#extended-system-family-gateways-0xf0-0xf3}

확장 시스템 패밀리는 `[opcode][sub_op:u8][len:varint][operands...]` 형태의 엔벨로프 인코딩(enveloped encoding)을 사용합니다:

| 옵코드 | 게이트웨이 | 하위 옵코드 열거형 | 다루는 연산 |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | 단조/실시간/CPU 클록(`clock_gettime`), `nanosleep`, 밀리초 슬립, x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`, `mmap` / `munmap` / `madvise`, `getentropy`, 환경 변수/argv, 컨텍스트 슬롯 연산, I/O 준비 대기, 계층 인트로스펙션, 백트레이스 |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Apple/Mach 연산: `vm_allocate` / `vm_deallocate` / `vm_protect`, Mach 세마포어, `mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | 크로스 플랫폼 `futex` / `__ulock_wait`, 스핀락, 스레드 park/unpark, waitgroup, 원자적 RMW, 스레드/컴파일러 펜스, TLS 슬롯 연산 |

cog의 바이트코드와 선언된 기능은 오프라인으로 검증할 수 있습니다. 그러나 이 검증이 인터프리터나 생성된 실행 파일의 의존성을 입증하는 것은 아닙니다. 호스트 인터프리터 핸들러는 기본 OS 라이브러리를 사용할 수 있지만, 생성된 AOT 코드는 엄격한 타깃 libc 비의존(no-libc) 경계를 충족해야 하며, 어떤 계층에서도 Verum 연산을 위해 프로젝트에서 작성한 C/C++ 중간 계층(interlayer)을 사용할 수 없습니다. 두 계층 모두 선언된 동일한 연산 의미론을 구현해야 합니다. 자세한 내용은 [호스트 및 AOT 아티팩트 분리 검사](/ko/docs/architecture/no-libc-architecture)를 참고하십시오.

## 참고 항목 {#see-also}

- **[런타임 계층](/ko/docs/architecture/runtime-tiers)** — 인터프리터/AOT 선택과 θ+가 각각과 상호작용하는 방식.
- **[비동기 및 동시성](/ko/docs/language/async-concurrency)** — 언어 수준의 스케줄링 및 조인.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — `MemoryContext` 의미론.
- **[컨텍스트 시스템](/ko/docs/language/context-system)** — `CapabilityContext` 의미론.
- **[오류 처리](/ko/docs/language/error-handling)** — `RecoveryContext` 의미론과 슈퍼비전 트리.
- **[stdlib → runtime](/ko/docs/stdlib/runtime)** — 사용자 대상 API(`run`, `with_runtime`, `ExecutionEnv`, `Supervisor`, `Runtime`).
