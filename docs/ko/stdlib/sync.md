---
sidebar_position: 2
title: "sync (동기화)"
description: "원자적 연산, Mutex, RwLock, Once, Semaphore, Condvar, Barrier, WaitGroup — 스레드 동기화 프리미티브."
status: partial
status_detail: "동기화 API의 백엔드 지원 범위는 부분적입니다. Mutex 가드 수명은 두 실행 백엔드 모두에서 아직 불완전합니다. 네이티브 OnceLock은 macOS에서 경합하는 스레드 간에 정수를 게시하고 읽는 동작을 지원합니다. 제네릭 초기화 함수 호출과 빌린 레코드를 전달하는 일부 래퍼는 네이티브 지원이 제한적입니다."
status_defects:
  - area: "MutexGuard"
    summary: "인터프리터가 가드가 아직 스코프 내에 있는 동안 잠금이 해제되었다고 보고할 수 있습니다. 네이티브 스코프 종료 정리 역시 불완전합니다."
  - area: "Condvar"
    summary: "lock 또는 notify_one을 호출하는 ThreadBuilder 워커가 타입 검사 중 거부될 수 있습니다. 네이티브 가드 정리와 타깃별 futex 지원으로 인해 블로킹 대기가 제한됩니다."
  - area: "OnceLock"
    summary: "네이티브 컴파일이 제네릭 초기화 함수를 통한 호출을 거부할 수 있습니다. 저장된 레코드에 대한 참조를 전달하는 래퍼는 호출자가 필드를 읽을 때 실패할 수 있습니다."
locale: "ko"
canonicalId: "stdlib/sync"
canonicalSha256: "d4cc667ae03d24dd"
slug: "/ko/docs/stdlib/sync"
---

# `core.sync` — 동기화 프리미티브 {#core-sync-synchronisation-primitives}

원자적 연산, 잠금 타입, 조건 변수, 배리어, 그리고 `Send`/`Sync` 마커 프로토콜을 제공합니다.

### 링 계층 구조와 마운트 경로 {#ring-layering-and-mount-paths}

`core.sync`는 두 개의 표준 라이브러리 링에 걸쳐 있습니다. 원자적 프리미티브는 하드웨어/시스템 콜 경계에 놓이고, 잠금 컨테이너는 데이터 계층에 놓이기 때문입니다:

| 계층 | 모듈 | 링 | `core.sync` 재내보내기 여부 |
|---|---|---|---|
| **원자적 연산 및 저수준 잠금** | `core.sync.atomic` | **Ring 1 (`platform`, 응집형)** | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering`, `AtomicOrdering`, `fence`가 재내보내기됩니다. `SpinLock`과 `FutexLock`은 `core.sync.atomic`에서 명시적으로 마운트하십시오. |
| **고수준 프리미티브** | `core.sync` (`mutex`, `rwlock`, `once`, `semaphore`, `condvar`, `barrier`, `waitgroup`) | **Ring 2 (`data`)** | 핵심 타입들이 `core.sync`에서 재내보내기됩니다. `OnceLock`은 `core.sync.once`에서, `LockResult`, `TryLockResult`, `PoisonError`, `TryLockError`는 `core.sync.mutex`에서 명시적으로 마운트하십시오. |

| 파일 | 링 | 내용 |
|---|---|---|
| `atomic.vr` | Ring 1 | `AtomicInt`, `AtomicU8`..`AtomicU64`, `AtomicBool`, `AtomicPtr<T>`, `MemoryOrdering` (`Relaxed`/`Acquire`/`Release`/`AcqRel`/`SeqCst`), `AtomicOrdering` 별칭, `fence(order)`, `SpinLock`, `FutexLock` |
| `mutex.vr` | Ring 2 | `Mutex<T>`, `MutexGuard<T>`, `LockResult<T>`, `TryLockResult<T>`, `PoisonError<T>`, `TryLockError<T>` |
| `rwlock.vr` | Ring 2 | `RwLock<T>`, `RwLockReadGuard<T>`, `RwLockWriteGuard<T>` |
| `once.vr` | Ring 2 | `Once`, `OnceState` (`New`/`InProgress`/`Done`/`Poisoned`), `OnceLock<T>` |
| `semaphore.vr` | Ring 2 | `Semaphore`, `SemaphoreGuard` |
| `condvar.vr` | Ring 2 | `Condvar`, `CondvarNotifyGuard`, `WaitTimeoutResult`, `producer_consumer_pair<T>` |
| `barrier.vr` | Ring 2 | `Barrier`, `BarrierWaitResult`, `Phaser`, `CountDownLatch` |
| `waitgroup.vr` | Ring 2 | `WaitGroup` |
| `mod.vr` | Ring 2 | 최상위 재내보내기 + `Send`/`Sync` 마커 프로토콜 구현 + `prelude` |

이 모듈의 모든 잠금은 **futex 기반**입니다. 경합이 발생하면 바쁜 대기(busy-spinning) 대신 스레드(또는 비동기 런타임의 태스크)를 파킹(park)합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.sync.{AtomicInt, MemoryOrdering, Mutex, Once};

fn main() {
    let counter = AtomicInt.new(0);
    counter.fetch_add(1, MemoryOrdering.Relaxed);
    assert_eq(counter.load(MemoryOrdering.Acquire), 1);

    let shared = Mutex.new(41);
    let mut guard = match shared.lock() {
        Result.Ok(g) => g,
        Result.Err(p) => p.into_inner(),
    };
    *guard = *guard + 1;
    assert_eq(*guard, 42);

    let init = Once.new();
    let mut runs = 0;
    init.call_once(|| { runs = runs + 1; });
    init.call_once(|| { runs = runs + 1; });
    assert_eq(runs, 1);
}
```

### 동기화 프리미티브 선택하기 {#choosing-a-primitive}

| 용도 | 프리미티브 | 참고 |
|---|---|---|
| 단일 락프리(lock-free) 카운터, 플래그 또는 포인터 | `AtomicInt` / `AtomicU*` / `AtomicBool` / `AtomicPtr<T>` | 오버헤드가 가장 낮음; 명시적 `MemoryOrdering`을 선택하십시오. |
| 공유 가변 상태에 대한 상호 배제 | `Mutex<T>` | 배타적 접근; 권고적 포이즈닝(`mutex.poison()`). |
| 쓰기가 간헐적인 읽기 위주 공유 상태 | `RwLock<T>` | 동시 리더 허용, 배타적 쓰기 우선 쓰기. |
| 일회성 지연 초기화 | `Once` / `OnceLock<T>` | 초기화 함수를 한 번 실행; `OnceLock<T>`는 결과를 저장합니다. |
| 제한된 동시성 퍼밋 | `Semaphore` / `SemaphoreGuard` | 카운팅 퍼밋; `Semaphore.binary()`는 `new(1)`과 동일합니다. |
| 술어가 참이 될 때까지 대기 | `Condvar` + `Mutex<T>` | `wait_while`을 통해 루프에서 술어를 재검사하십시오. |
| 고정 크기 N-스레드 랑데부 / 페이즈 | `Barrier` / `Phaser` / `CountDownLatch` | `Barrier` 세대당 하나의 `is_leader()`. |
| 동적 태스크 그룹의 완료 대기 | `WaitGroup` | 실행 전 `add(n)`, 워커당 `done()`, 합류 시 `wait()`. |
| 실행기(executor) 위의 논블로킹 비동기 태스크 | [`core.async`](/ko/docs/stdlib/async) | OS 스레드를 블로킹하는 대신 비동기 채널, `AsyncSemaphore` 및 `Nursery`를 우선 사용하십시오. |

## 모듈 상태 {#module-status}

각 `core.sync.*` 모듈은 [`core.base`](./base.md#module-status), [`core.collections`](./collections.md#module-status), [`core.time`](./time.md#module-status)과 동일한 계약으로 명시적인 적합성 상태를 가집니다. 상태 행은 인터프리터(Tier 0)와 네이티브 AOT(Tier 1)를 대상으로 `core-tests/sync/<module>/`에서 검증된 모듈 공개 API의 진리표입니다. 각 행의 지원 범위는 아래의 백엔드 제한 사항과 함께 읽으시기 바랍니다. 인터프리터 결과는 네이티브 동등성을 보장하지 않습니다. 상태 명칭은 [공통 규약](./status-convention.md#status-keywords)을 따릅니다.

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `atomic.vr`    | **stable** | [core-tests/sync/atomic](https://github.com/verum-lang/verum/tree/main/core-tests/sync/atomic) — `MemoryOrdering` 배리언트 서로소성, `name()` 정규 토큰 단사성 및 `Eq` 법칙; 단일 스레드 `AtomicInt`/`AtomicBool` load/store/fetch_add 왕복 동작. 실제 원자적 경합은 언어 수준 적합성 스위트에서 다룹니다. |
| `mutex.vr` | **partial** | [core-tests/sync/mutex](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex) — 생성 및 포이즈닝(poison) 상태 검사가 가드 수명을 보장하지는 않습니다. 아래의 백엔드 제한 사항을 참고하십시오. |
| `rwlock.vr` | **partial** | [core-tests/sync/rwlock](https://github.com/verum-lang/verum/tree/main/core-tests/sync/rwlock) — 소스는 쓰기 우선, 포이즈닝 복구 및 분리된 대기 큐를 정의하지만, 동시성 가드 인계(handoff)에 대한 종단 간 런타임 검증이 여전히 필요합니다. |
| `semaphore.vr` | **stable** | [core-tests/sync/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/sync/semaphore) — 순차적 `try_acquire`/`release`/`try_acquire_many`/`release_many` 사이클, `add_permits` 용량 및 가용량 갱신, `forget_permit`, 그리고 `binary()`와 `new(1)`의 동등성 검증. 실제 경합은 L2 명세에서 다룹니다. |
| `condvar.vr` | **partial** | [core-tests/sync/condvar](https://github.com/verum-lang/verum/tree/main/core-tests/sync/condvar) — 공개 API는 술어(predicate) 대기, 타임아웃, 가드 복구를 지원합니다. 블로킹 전달에는 아래에 설명된 인터프리터 및 네이티브 제한 사항이 있습니다. [조건 변수](#condvar-condition-variable) |
| `barrier.vr`   | **stable** | [core-tests/sync/barrier](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier) — `Barrier.new`, 접근자, `BarrierWaitResult`, `Default`, `Phaser.new`, 원자적 접근자, `CountDownLatch.new` 0 카운터 빠른 경로 통과; futex 의존 대기 경로는 L2에서 다룹니다. |
| `waitgroup.vr` | **partial** | [core-tests/sync/waitgroup](https://github.com/verum-lang/verum/tree/main/core-tests/sync/waitgroup) — `crates/verum_vbc/src/interpreter/waitgroup.rs`의 Tier 0 인터프리터 핸들 테이블로 지원되며, 실제 동시성 `wait()`/`done()` 커버리지는 L2에 있습니다. |
| `once.vr`      | **stable** | [core-tests/sync/once](https://github.com/verum-lang/verum/tree/main/core-tests/sync/once) — `OnceState` 배리언트 서로소성, `name()` 정규 토큰(`New` / `InProgress` / `Done` / `Poisoned`) 및 `Eq` 법칙. 다중 스레드 `Once.call_once` / `call_once_force` 커버리지는 L2에 있습니다. |
| `mod.vr`       | **stable** | [core-tests/sync/mod](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mod) — 최상위 재내보내기 해석, 하위 모듈 직접 접근 동등성, 큐레이션된 프렐류드 해석(`Mutex`, `MutexGuard`, `RwLock`, `AtomicInt`, `AtomicBool`, `Send`, `Sync`). |

위 상태 표는 각 파일의 `@arch_module(..., lifecycle: Lifecycle.Definition)` 소스 선언과는 독립적으로 현재 런타임 적합성을 기록합니다. 오늘날 백엔드가 실제로 무엇을 제공하는지 평가할 때는 위 표와 링크된 적합성 스위트를 기준으로 삼으십시오.

---

## 원자적 연산 {#atomics}

```verum
type MemoryOrdering is Relaxed | Acquire | Release | AcqRel | SeqCst;
type AtomicOrdering is MemoryOrdering;   // 원자적 컨텍스트용 별칭
```

`MemoryOrdering`은 `name() -> Text` + `Display` + `Debug` + `PartialEq` + `Eq`를 구현하므로 상태 머신 단언(assertion)에 유용합니다:

```verum
assert_eq(o, MemoryOrdering.Acquire);
assert_eq(o.name(), "Acquire");
```

### 원자적 정수 타입 {#atomic-integer-types}

`AtomicInt`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64` 및
`AtomicBool`은 스칼라 값에 대한 연산을 노출합니다(모두 `Default`와 `Debug`를
구현하며, `AtomicPtr`, `SpinLock` 및 `FutexLock`도 `Default`를 구현합니다).
`AtomicBool`은 `new`, `load`, `store`, `swap`, `compare_exchange`,
`compare_exchange_weak` 및 `get_mut`을 노출하며(`fetch_*` 메서드는 없음),
`AtomicInt`는 추가로 `increment(order)`와 `decrement(order)`를 제공합니다.

```verum
A.new(value) -> A
a.load(order) -> V
a.store(value, order)
a.swap(value, order) -> V
a.compare_exchange(current, new, success_order, failure_order) -> Result<V, V>
a.compare_exchange_weak(current, new, success_order, failure_order) -> Result<V, V>
a.fetch_add(delta, order) -> V
a.fetch_sub(delta, order) -> V
a.increment(order) / decrement(order)                   // AtomicInt
a.fetch_and(mask, order)  / fetch_or  / fetch_xor       // 비트 연산 (AtomicU8 전용 fetch_xor)
a.fetch_max(value, order) / fetch_min                   // 단조 연산 (AtomicInt)
a.get_mut() -> &mut V                                   // 독점 접근
```

`AtomicU16`에서 `swap`, `fetch_add`, `fetch_sub`, `fetch_and`, `fetch_or`는 이전 16비트 값을 반환합니다. 덧셈과 뺄셈은 65,536을 법(modulo)으로 순환(wrap)합니다. `compare_exchange`가 성공하면 이전 값을 `Ok`에 담아 반환합니다. 비교가 실패하면 관측된 값을 `Err`에 담아 반환하고 카운터는 변경하지 않습니다. 각 연산은 지정된 주소의 카운터에 접근합니다.

원자적 load, store, compare-exchange 및 read-modify-write 연산은 Tier 0과 Tier 1 전반에서 노출된 로컬 스칼라 레지스터와 레코드 필드 모두에 대해 호출 경계를 넘어 일관되게 동작하며, 호환되지 않는 캐리어(관리되는 힙 객체 헤더, 불일치하는 스칼라 너비, 회수된 노출 레지스터 주소, 정수가 아닌 피연산자, 읽기 전용 대여를 통한 쓰기)는 메모리 접근 전에 깔끔하게 거부합니다.

### 메모리 펜스 {#memory-fence}

```verum
mount core.sync.fence;
mount core.intrinsics.{compiler_fence, MemoryOrder};

fence(MemoryOrdering.SeqCst);          // 독립형 하드웨어 배리어 (x86_64에서는 mfence/lfence/sfence,
                                       // aarch64에서는 dmb 계열)
compiler_fence(MemoryOrder.SeqCst);    // 컴파일러 재배치만 방지 (core.intrinsics에서 마운트)
```

`core.sync`는 `core.sync.atomic`의 `fence(order: MemoryOrdering)`를 재내보내기하지만, `compiler_fence(order: MemoryOrder)`는 `core.sync`에서 재내보내기되지 않으므로 `core.intrinsics`(또는 `core.intrinsics.atomic`)에서 명시적으로 마운트해야 합니다.

### 메모리 순서 가이드 {#ordering-guide}

| 순서 | 사용 시점 |
|---|---|
| `Relaxed` | 카운터, 통계 — 스레드 간 순서 보장이 필요 없는 경우 |
| `Acquire` | 이전 `Release` 쓰기를 반드시 관측해야 하는 로드(잠금의 읽기 측) |
| `Release` | 이전 쓰기를 게시하는 스토어(잠금의 쓰기 측) |
| `AcqRel`  | 획득(acquire)과 해제(release)를 모두 수행하는 read-modify-write |
| `SeqCst`  | 모든 `SeqCst` 연산 간의 전체 순서(가장 강력함; 확실하지 않을 때 사용) |

### 힙 소유권 및 원자적 포인터 {#heap-ownership-and-atomic-pointers}

`AtomicPtr.null()`은 빈 주소 슬롯을 생성합니다. `Heap.new(value)`는 할당된 값에 대한 소유자를 생성합니다.

```verum
let slot: AtomicPtr<Int> = AtomicPtr.null();
assert(slot.is_null());
let owner: Heap<Int> = Heap.new(42);
assert_eq(*owner, 42);
```

`AtomicPtr.compare_exchange`는 예상 주소와 교체 주소를 받으며 둘 다 `&unsafe T` 타입입니다. 교환이 성공하면 해당 주소를 게시합니다. 호출자는 모든 리더(reader)가 끝날 때까지 할당을 살아있는 상태로 유지해야 하며, `Heap.into_raw()`를 통해 전달된 각 할당을 원래 요소 타입으로 `unsafe { Heap.from_raw(raw) }`를 통해 정확히 한 번 회수해야 합니다.

---

## `Mutex<T>` {#mutex}

```verum
Mutex.new(value: T) -> Mutex<T>

let r = m.lock();                        // -> LockResult<MutexGuard<T>>
let r = m.try_lock();                    // -> TryLockResult<MutexGuard<T>>

m.is_poisoned() -> Bool
m.poison()           // 권고 사항 — 패닉 구동이 아닌 명시적 호출
m.clear_poison()
m.is_locked() -> Bool                    // 최선 노력(best-effort)

m.get_mut() -> LockResult<&mut T>        // 독점 대여, 잠금 없음
m.into_inner() -> LockResult<T>          // 소유권 소비
```

`MutexGuard<T>`는 `Deref<Target=T>` + `DerefMut`를 구현합니다. 이 가드의 계약은 가드가 드롭될 때까지 잠금을 유지하고 소멸 시 잠금을 해제하는 것입니다.

**알려진 제한 사항:** 이 수명 계약은 아직 두 백엔드 모두에서 신뢰할 수 없습니다. 인터프리터는 가드가 아직 스코프 내에 있는 동안 잠금 해제된 뮤텍스를 보고할 수 있으며, 네이티브 가드 정리는 스코프 종료 시 잠금을 해제하지 못할 수 있습니다. 의도된 다음 스코프 종료 패턴을 검증된 동기화 보장으로 의존하지 마십시오.

```verum
{
    let mut g = match config.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    g.apply(update);
}   // 의도된 해제 지점; 위의 수명 제한 사항을 참고하십시오
```

### Verum에서 포이즈닝은 권고 사항입니다 {#poisoning-is-advisory-in-verum}

Rust와 달리 Verum은 가드 드롭 도중 패닉이 발생할 때 자동으로 포이즈닝하지 않습니다. 언어 차원에서 아직 "현재 언와인딩(unwinding) 중" 술어를 노출하지 않기 때문입니다. 가드를 보유한 상태에서 일관되지 않은 상태를 감지한 호출자는 예외를 발생시키기 전에 반드시 명시적으로 `mutex.poison()`을 호출해야 합니다. `core/sync/mutex.vr`과 [회귀 테스트 스위트](https://github.com/verum-lang/verum/tree/main/core-tests/sync/mutex/regression_test.vr)를 참고하십시오.

---

## `RwLock<T>` {#rwlock}

```verum
RwLock.new(value)

rw.read()       -> LockResult<RwLockReadGuard<T>>
rw.write()      -> LockResult<RwLockWriteGuard<T>>
rw.try_read()   -> TryLockResult<RwLockReadGuard<T>>
rw.try_write()  -> TryLockResult<RwLockWriteGuard<T>>

rw.is_poisoned() / rw.poison() / rw.clear_poison()
rw.get_mut() / rw.into_inner()
```

여러 리더가 동시에 잠금을 보유할 수 있습니다. 라이터(writer)는 배타적 접근이 필요합니다. 리더가 대기 중인 라이터를 관측하면, 해당 라이터를 지연시키지 않고 가드를 획득할 수 있을 때까지 대기합니다. 마지막 리더는 대기 중인 라이터 하나를 깨웁니다. 라이터는 잠금을 해제하고 두 큐 모두에 신호를 보내 적격한 리더들이 함께 진행할 수 있도록 합니다. 개별 라이터가 얼마나 오래 기다리는지는 스케줄링에 의해 결정됩니다.

획득에 성공하면 가드를 반환합니다. 포이즈닝된 잠금을 획득하면 가드를 담은 오류를 반환합니다. 보호된 값을 검사하거나 복구하려면 포이즈닝 오류에서 `into_inner()`를 사용하십시오. `try_read()`와 `try_write()`는 경합 시 `WouldBlock`을 반환합니다. [RwLock 구현](https://github.com/verum-lang/verum/blob/main/core/sync/rwlock.vr)

---
## `Once` — 일회성 초기화 {#once-one-time-initialisation}

`Once.call_once(f)`는 동기 초기화 함수 하나를 실행합니다. 초기화 도중에 도착한 호출자는 완료될 때까지 대기합니다. 이미 완료된 `Once`를 본 호출자는 즉시 반환합니다. `state()`는 `OnceState.New`, `InProgress`, `Done` 또는 `Poisoned`를 보고하며, `is_completed()`는 초기화 완료 여부를 보고합니다.

초기화 함수가 패닉을 일으키면 호출자는 패닉을 전달받고, 이후의 `call_once`는 셀이 포이즈닝되었음을 보고합니다. `call_once_force`는 포이즈닝된 셀을 점유하여 복구 초기화 함수를 실행할 수 있습니다. `try_call_once`는 `Result`를 반환하는 초기화 함수도 받습니다. `Err(e)`를 반환하면 호출자에게 오류를 돌려주고 셀을 다시 시도할 수 있는 상태로 둡니다.

`OnceLock<T>`는 승리한 초기화 함수가 생성한 값을 저장합니다(`is_initialized()`는 대여 없이 존재 여부를 확인합니다). `get()`은 `Maybe<&T>`를 반환합니다. 저장된 값을 대여하거나 먼저 초기화하려면 `get_or_init(f)`를 사용하십시오. `take(&mut self)`로 값을 꺼내 슬롯을 다시 사용 가능하게 만들기 전에 대여가 먼저 끝나야 합니다.

```verum
mount core.sync.once.OnceLock;

fn read_limit() -> Int { 64 }

fn probe_limit() -> Int {
    let mut limit: OnceLock<Int> = OnceLock.new();
    {
        let value: &Int = limit.get_or_init(read_limit);
        if *value != 64 { return 0; }
    }
    match limit.take() {
        Maybe.Some(64) => 1,
        _ => 0,
    }
}
```

`set(value)`는 값을 설치했을 때 `Ok(())`를 반환합니다. `try_get_or_set(value)`는 승리한 호출자에게 `Ok(&T)`를 반환합니다. 두 메서드 모두 슬롯이 이미 초기화되어 있으면 호출자가 전달한 값을 `Err(value)`로 돌려줍니다. `get_or_try_init(f)`는 초기화 함수가 오류를 반환할 때 슬롯을 사용 가능 상태로 남깁니다. 초기화 함수가 패닉을 일으킨 후에는 배타적 `take()`가 포이즈닝을 해제합니다.

macOS에서는 `set`과 `try_get_or_set`에 대한 경합 호출이 각 스레드가 `get()`을 통해 읽는 정수를 게시할 수 있습니다. 네이티브 컴파일은 여전히 제네릭 초기화 함수를 통한 호출을 거부할 수 있습니다. 래퍼를 통해 빌린 레코드를 전달하는 경우에도 호출자가 필드를 읽을 때 실패할 수 있습니다. [런타임 커버리지](./runtime.md#submodule-status-overview)

---

## `Semaphore` — 카운팅 퍼밋 {#semaphore-counting-permits}

```verum
Semaphore.new(permits: Int)
Semaphore.binary()                       // new(1)의 별칭

sem.acquire()                            // 사용 가능할 때까지 futex로 블로킹
sem.try_acquire() -> Bool                // 논블로킹
sem.acquire_many(n) / try_acquire_many(n) -> Bool

sem.release() / sem.release_many(n)
sem.acquire_guard() -> SemaphoreGuard    // RAII
sem.try_acquire_guard() -> Maybe<SemaphoreGuard>
sem.acquire_many_guard(n) -> SemaphoreGuard

sem.available_permits() -> Int           // 음수가 되지 않도록 클램핑됨
sem.max_permits() -> Int
sem.add_permits(n)                       // 용량과 가용량을 모두 증가
sem.forget_permit()                      // 용량을 영구적으로 축소
```

`SemaphoreGuard`는 드롭 시 보유한 퍼밋을 해제합니다(퍼밋을 반환하지 않고 가드를 소비하려면 `guard.forget()`을 호출하십시오).

### 누락된 웨이크업 순서 근거 {#missed-wakeup-ordering-rationale}

`acquire()` / `acquire_many()`는 대기자 등록이 `release()` / `release_many()` / `add_permits()`의 `Acquire` 로드와 동기화(synchronises-with)되도록 `waiters.fetch_add`에 `Release` 순서를 사용합니다. `Relaxed`를 사용하면 동시 실행 중인 해제자가 대기자의 증가가 가시화되기 전에 `waiters == 0`을 읽어 `futex_wake`를 건너뛸 수 있습니다. `core/sync/semaphore.vr`을 참고하십시오.

---

## `Condvar` — 조건 변수 {#condvar-condition-variable}

```verum
Condvar.new()
cv.wait(mutex_guard) -> LockResult<MutexGuard<T>>
cv.wait_timeout(guard, timeout_ns) -> LockResult<(MutexGuard<T>, Bool)>
cv.wait_while(guard, predicate) -> LockResult<MutexGuard<T>>

cv.notify_one()                          // 무조건 실행 — `if waiters > 0` 게이트 없음
cv.notify_all()
cv.waiter_count() -> Int
```

대기자는 뮤텍스를 보유한 상태에서 32비트 시퀀스 스냅샷을 찍고, 가드를 해제한 뒤, 시퀀스가 여전히 일치하면 파킹합니다. 각 알림(notification)은 대기자를 깨우기 전에 시퀀스를 증가시킵니다. 이는 알림을 보내기 전에 술어 뮤텍스를 해제하는 생산자도 포괄합니다. `wait_while`은 매번 깨어난 후 다시 획득한 뮤텍스 아래에서 술어를 검사합니다.

`wait_timeout`은 `LockResult<(MutexGuard<T>, Bool)>`를 반환합니다. 즉, 다시 획득한 가드와 불리언 타임아웃 플래그(`true`는 타임아웃, `false`는 알림 또는 허위 기상)의 쌍을 직접 반환합니다. 양수가 아닌 기간을 전달하면 즉시 재획득을 요청합니다. 포이즈닝된 뮤텍스는 가드와 타임아웃 플래그를 모두 담은 `PoisonError<(MutexGuard<T>, Bool)>`를 반환합니다. `core.sync.condvar`는 `WaitTimeoutResult`(`WaitTimeoutResult.new(timed_out)`, `.timed_out() -> Bool`)와 `CondvarNotifyGuard`(드롭 시 `notify_one()` 또는 `notify_all()`을 호출하는 RAII 가드)도 내보냅니다.

인터프리터는 하나의 큐 잠금 아래에서 시퀀스를 비교하고 대기자를 등록합니다. 빈 주소를 깨우면 0을 반환합니다. 브로드캐스트는 해당 주소에 등록된 스레드에만 도달합니다. `Mutex.lock` 또는 `Condvar.notify_one`을 호출하는 `ThreadBuilder.spawn` 콜백은 컴파일러가 임포트된 메서드에 대한 동기 속성 증거를 갖추지 못해 거부될 수 있습니다. 네이티브 블로킹 역시 가드 정리와 타깃의 futex 구현에 의존합니다(타깃 트리플 검사를 통해 macOS에서는 Darwin `__ulock_wait`/`__ulock_wake`를, Linux에서는 직접 `SYS_futex`를 선택). [인터프리터 파킹 구현](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs) · [네이티브 futex 구현](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/src/llvm/platform_ir.rs)

```verum
// `producer_consumer_pair<T>(initial: T) -> (Mutex<T>, Condvar)`는 보호하고자 하는
// 무엇이든 받습니다. 라이브러리에 단순 `Queue`는 없으며, `Deque`가 양방향 큐입니다.
let (mu, cv) = producer_consumer_pair(Deque.new());
// 생산자
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q.push_back(msg);
    cv.notify_one();
}
// 소비자
{
    let mut q = match mu.lock() {
        Result.Ok(guard) => guard,
        Result.Err(poison) => poison.into_inner(),
    };
    q = cv.wait_while(q, |q| q.is_empty()).unwrap();
    let msg = q.pop_front().unwrap();          // FIFO: back이 아니라 front
}
```

---

## `Barrier` — N-스레드 랑데부 {#barrier-n-thread-rendezvous}

```verum
Barrier.new(n: Int)
barrier.wait() -> BarrierWaitResult       // is_leader: 동기화당 정확히 하나만 true
barrier.num_threads() -> Int
barrier.waiting_count() -> Int            // 근사치
barrier.generation() -> Int               // 통과할 때마다 증가
```

`Barrier`는 재사용 가능합니다. N개의 스레드가 모두 도착할 때마다 `generation`이 증가하며, 배리어는 다음 배치를 받을 수 있도록 초기화됩니다.

### `Phaser` — 재사용 가능하고 확장 가능하며 종료 가능한 배리어 {#phaser-reusable-growable-terminable-barrier}

```verum
Phaser.new(initial_parties: Int)
phaser.register() -> Int                  // 현재 페이즈 반환
phaser.arrive_and_await() -> Int          // 방금 완료된 페이즈 반환
phaser.arrive_and_deregister() -> Int

phaser.get_phase() / get_registered_parties() / get_arrived_parties()
phaser.is_terminated() -> Bool
phaser.terminate()
```

**패킹된 상태 인코딩** (`core/sync/barrier.vr` 참고):

```
Bits 0-15:  parties (≤ 0xFFFF)
Bits 16-31: arrived (≤ 0xFFFF)
Bits 32-61: phase (30비트 = 약 10억 7천만 페이즈)
Bit  62:    terminated
Bit  63:    미사용 (부호 비트 — 과거에는 여기에 terminated가 저장되어 산술 우측
            시프트를 통해 페이즈 디코딩을 조용히 손상시켰으며, 현재는 비트 62에 위치함)
```

동시 `register` / `arrive_and_await` 상황에서의 페이즈 전진은 반드시 `TERMINATED_BIT`를 보존해야 하는 CAS 루프를 사용합니다. 이를 유실하면 다음 도착 시 페이저의 종료 상태가 조용히 해제됩니다. 이는 `arrive_and_deregister` 수정과 동일한 데이터 유실 범주이며, 두 가지 모두 [core-tests/sync/barrier/regression_test.vr](https://github.com/verum-lang/verum/tree/main/core-tests/sync/barrier/regression_test.vr)에 고정되어 있습니다.

### `CountDownLatch` — 일회용 카운트다운 배리어 {#countdownlatch-single-use-count-down-barrier}

```verum
let latch = CountDownLatch.new(N);
for _ in 0..N {
    spawn { do_work(); latch.count_down(); };
}
latch.wait_for_zero();
latch.wait_for_zero_timeout(timeout_ns) -> Bool
latch.get_count() -> Int                  // Debug 구현
```

`wait_for_zero_timeout`은 뮤텍스 아래에서 술어를 루프로 검사하며, 매 반복마다 절대 단조 데드라인(monotonic deadline)을 기준으로 `remaining_ns`를 다시 계산합니다. 허위 기상(spurious wake) 시에는 타임아웃을 보고하지 않고 술어를 다시 검사해야 합니다. `core/sync/barrier.vr`의 `CountDownLatch.wait_for_zero_timeout`을 참고하십시오.

---

## `WaitGroup` — Go 스타일 작업 완료 배리어 {#waitgroup-go-style-task-completion-barrier}

```verum
let wg = WaitGroup.new();
for item in items {
    wg.add(1);
    spawn { work(item); wg.done(); };
}
wg.wait();                                // 카운터가 0이 될 때까지 블로킹
wg.try_wait() -> Bool                     // 논블로킹
wg.destroy();                             // 핸들 테이블 슬롯 명시적 해제
```

### Tier 0 인터프리터 핸들 테이블 {#tier-0-interpreter-handle-table}

인터프리터(`crates/verum_vbc/src/interpreter/waitgroup.rs`)는 `WaitGroup`을 뒷받침하는 스레드 안전 핸들 테이블(`__waitgroup_new_raw`, `__waitgroup_add_raw`, `__waitgroup_done_raw`, `__waitgroup_wait_raw`, `__waitgroup_try_wait_raw`, `__waitgroup_destroy_raw`)을 제공합니다. 이 핸들 테이블은 `new()` 호출마다 단조 증가하는 새 핸들을 할당하고, `Mutex` 아래에서 각 그룹의 카운터를 추적하며, 이미 0이 된 카운터에서 `done()`을 호출할 때 언더플로가 발생하지 않도록 클램핑합니다.

### 단일 필드 `WaitGroup`에서의 메서드 디스패치 {#single-field-record-add-intercept-removed}

단일 필드 레코드 언박싱(unboxing)이 적용된 상태에서도 `WaitGroup.add(delta)`는 `WaitGroup` 고유의 메서드 본문과 `__waitgroup_add_raw`를 통해 디스패치되며, `Duration`의 `Add.add`는 이와 별개로 자체 표준 라이브러리 본문과 `time_duration_add`를 통해 디스패치됩니다.

---

## `Send`와 `Sync` {#send-and-sync}

`core.base.protocols`에서 임포트되어 `core.sync`가 재내보내기하는 마커 프로토콜입니다. `core/sync/mod.vr`은 적절한 `T: Send` / `T: Send + Sync` 제약 조건 하에서 프리미티브, `Text`, `Heap<T>`, `Shared<T>`, `List<T>`, `Map<K, V>`, `Set<T>`, `Mutex<T>`, `Maybe<T>`, `Result<T, E>`, `AtomicInt`, `AtomicBool`에 대한 구현을 제공합니다. 비동기 메시지 전달 채널은 `core.sync`가 아니라 [`core.async.channel`](/ko/docs/stdlib/async#channels)(`Sender<T>` 및 `Receiver<T>`)에 있습니다.

```verum
type Send is protocol {};      // 값을 스레드 간에 이동할 수 있음
type Sync is protocol {};      // &T를 스레드 간에 공유할 수 있음
```

### 자동 파생 표 {#auto-derivation-table}

| 타입 | `Send` 조건 | `Sync` 조건 |
|---|---|---|
| 프리미티브 (`Int` / `Float` / `Bool` / `Byte` / `Char` / `Text`) | 항상 | 항상 |
| `Heap<T>` | `T: Send` | `T: Send + Sync` |
| `Shared<T>` | `T: Send + Sync` | `T: Send + Sync` |
| `List<T>` | `T: Send` | `T: Send + Sync` |
| `Set<T>` | `T: Hash + Eq + Send` | `T: Hash + Eq + Send + Sync` |
| `Map<K, V>` | `K: Hash + Eq + Send, V: Send` | `K: Hash + Eq + Send + Sync, V: Send + Sync` |
| `Mutex<T>` | `T: Send` | `T: Send` (잠금이 상호 배제를 보장) |
| `Maybe<T>` / `Result<T, E>` | 모든 멤버가 `Send` | 모든 멤버가 `Send + Sync` |
| `AtomicInt` / `AtomicBool` | 항상 | 항상 |

### 옵트아웃 {#opting-out}

```verum
// 제네릭 바운드나 조건부 프로토콜 구현에서 Sync를 제외합니다:
fn requires_not_sync<T: !Sync>(x: T) { ... }
implement<T> MyProtocol for T where T: Send + !Sync { ... }
```

---

## 프렐류드 {#prelude}

```verum
public module prelude {
    public mount super.Mutex;
    public mount super.MutexGuard;
    public mount super.RwLock;
    public mount super.AtomicInt;
    public mount super.AtomicBool;
    public mount super.Send;
    public mount super.Sync;
}
```

큐레이션된 프렐류드, 전체 `core.sync` 통합 모듈, 또는 특정 하위 모듈 전용 타입을 임포트하십시오:

```verum
mount core.sync.prelude.*;                              // 큐레이션된 핵심 동기화 타입 및 Send/Sync 마커
mount core.sync.*;                                      // 통합 모듈 재내보내기
mount core.sync.once.OnceLock;                          // 하위 모듈 전용 (core.sync 통합 모듈에 미포함)
mount core.sync.atomic.{SpinLock, FutexLock};           // 하위 모듈 전용 저수준 잠금
mount core.sync.mutex.{LockResult, TryLockResult, PoisonError, TryLockError};
```

---

## 상호 참조 {#cross-references}

- **[base → Cell/RefCell](/ko/docs/stdlib/base)** — 비스레드 안전 대안(잠금 없는 가변성).
- **[async](/ko/docs/stdlib/async)** — 비동기 인식 잠금을 뒷받침하는 실행기.
- **[intrinsics](/ko/docs/stdlib/intrinsics)** — `atomic_load_*`, `atomic_store_*`, `atomic_cas_*`, `atomic_fetch_*`, `fence`, `futex_wait`, `futex_wake`, `spinlock_*`.
- **[runtime](/ko/docs/stdlib/runtime)** — 전역 런타임 컨텍스트 부트스트랩(`Once` 사용).
