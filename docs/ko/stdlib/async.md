---
sidebar_position: 1
title: "async (비동기)"
description: "Future, 태스크, 채널, 스트림, 타이머, nursery, select, 병렬 헬퍼."
status: partial
status_detail: "적합성 커버리지는 API와 백엔드에 따라 다릅니다. 일부 비동기 프로그램은 네이티브로 컴파일되고 실행되지만, 이것이 모든 실행기, 데드라인, 취소 또는 정리 경로의 동등성을 보장하지는 않습니다. 이 문서에서 설명하는 LocalExecutor 호출 순서는 구동할 태스크가 생기는 즉시 패닉하며, block_on 역시 실패합니다. spawn 호출 후 핸들을 await하는 방식은 동작하므로 LocalExecutor 섹션을 참고하시기 바랍니다."
locale: "ko"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/ko/docs/stdlib/async"
---

# `core.async` — 비동기 실행 {#core-async-asynchronous-execution}

**백엔드 점검:** 인터프리터 HTTP 점검은 바이너리 응답, 헤더 데드라인,
읽기 전 취소, 그리고 느리게 도착하는 헤더 전반에 걸친 전체 데드라인을
다룹니다. 동일한 전체 HTTP 경로에 대한 네이티브 AOT 검증은 아직 갖추어져
있지 않습니다. 네이티브 점검은 즉시 평가(eager) 핸들러의 성공, 타입 지정
오류 및 포착된 패닉을 다루며, 일반적인 취소나 리소스 정리의 정확성을
보장하지는 않습니다.
[즉시 비동기 평가](/ko/docs/language/async-concurrency#async-functions)와
[가드 수명](/ko/docs/language/async-concurrency#mutex-rwlock)을 참고하십시오.

**Ring 3 (`runtime`)**에 포함된 전체 비동기 툴킷: `Future` 프로토콜,
실행기, 채널, 비동기 스트림, 타이머와 인터벌(interval), 구조적
동시성(`nursery`), 레이싱(`select`), 비동기 I/O 프로토콜, 패닉 경계,
진단, 서킷 브레이커, 재시도 정책, 병렬 헬퍼를 제공합니다.

## 비동기 프리미티브 선택하기 {#choosing-an-async-primitive}

조정 패턴에 맞는 고수준 프리미티브부터 시작하십시오. 아래의 `Poll<T>`과 `Waker`는 커스텀 Future나 스트림을 직접 구현할 때만 사용하십시오.

| 필요한 기능 | 사용할 항목 | 모듈 |
|---|---|---|
| 단일 비동기 연산 | `async fn` + `.await` | 언어 내장 + `core.async.future` |
| 스코프에 제한된 동시 자식 태스크 | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| 분리된(detached) 백그라운드 태스크 | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| 점대점 메시지 전달 (MPSC / 유계) | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| 일대다 팬아웃(fan-out) 이벤트 | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| 여러 비동기 분기 레이싱 | `select { ... }` / `Either<A, B>` | `core.async.select` |
| 값의 비동기 시퀀스 | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| 동시 연산 수 제한 | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| 슬립, 타임아웃 또는 주기적 틱 | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| 명시적 Future 내부의 패닉 격리 | `panic_safe(future)` | `core.async.panic_fence` |

## 빠른 시작 {#quick-start}

`async fn`과 `.await`를 직접 작성하거나, 커스텀 Future를 구현할 때 타입이 지정된 `Poll<T>` 상태 머신을 조합할 수 있습니다:

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## 모듈 상태 {#module-status}

각 `core.async.*` 모듈에는 해당 API 표면의 측정된 커버리지와 백엔드
범위를 나타내는 명시적 적합성 상태가 표시되어 있습니다. 이 상태는
`verum test --interp`(Tier 0 VBC(Verum 바이트코드) 인터프리터)와
`verum test --aot`(Tier 1 LLVM AOT, `--test-threads 1`) 환경에서
`core-tests/async/<module>/`로 검증한 모듈 API 표면의 진리표입니다.

| 상태 | 의미 |
|---|---|
| **complete** | **stable**이 요구하는 모든 조건에 더해 적합성 인벤토리가 최고 등급을 위해 설정한 커버리지 기준을 충족합니다. 즉, 속성 테스트로 고정된 대수적 법칙, 표준 라이브러리 간 통합 검증, 감사 지적 사항의 반영 또는 라우팅이 완료되었습니다. 또한 인터프리터와 네이티브 AOT 백엔드 양쪽에서의 종단 간(end-to-end) 점검을 요구하며, **stable** 상태만으로는 이를 의미하지 않습니다. |
| **stable** | 포함된 테스트 스위트가 인터프리터에서 통과합니다. 네이티브 커버리지는 별도로 명시해야 하며, 이 상태가 백엔드 간 동등성을 보장하지는 않습니다. [공통 상태 규칙](./status-convention.md#status-keywords)을 참고하십시오. |
| **partial** | API의 일부에 대해서만 측정된 커버리지가 존재합니다. 사용하기 전에 백엔드별 제한 사항을 확인해야 하며, 테스트가 통과하거나 무시되지 않았다는 사실만으로는 프로덕션 안전성을 보장하지 않습니다. |
| **regression-only** | 상위 표준 라이브러리 또는 언어 수준의 결함으로 인해 모듈이 제한되어 있습니다. 공개 API 테스트는 통과하지 않으며, `@ignore`로 표시된 회귀 테스트만이 알려진 실패 형태를 고정하고 있습니다. 프로덕션 환경에서는 사용을 피하십시오. |
| **undocumented** | 이 레퍼런스의 문서가 공식 명세 역할을 하지만, 해당 모듈은 `core-tests/` 적합성 스위트를 거치지 않습니다. 런타임 세부 사항은 소스 선언을 참고하십시오. |
| **unverified** | 이 모듈에 대해 적합성 스위트가 실행되지 않았으므로 이 행의 항목은 측정 결과가 아닙니다. **undocumented**와 달리, 모듈이 `core-tests/`에 연결되어 있기는 하나 적합성 인벤토리에 기록된 결과가 없는 상태입니다. |

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — 단위, 속성, 통합 및 가드레일 회귀 스위트가 2상태 대수를 다룹니다. |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake`는 데이터 주소와 두 wake 콜백을 비교합니다. 복제본(clone)은 원본과 같다고 비교됩니다. 독립적으로 생성된 두 `noop_waker()` 값은 인터프리터에서 서로 다르다고 비교될 수 있습니다. |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — 생성, `SelectResult` 배리언트 및 `Maybe` 상호 운용을 다룹니다. 자체 구동(self-driving) Future는 소유된 값이나 호출자를 위해 유지되는 참조를 반환할 수 있습니다. 제네릭 `join`과 `select`에는 추가적인 소유권 제한이 있습니다. |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — `BackoffStrategy` 배리언트, `match` 커버리지, 그리고 `random_u64` 기반 `Backoff` 지터 지연 생성기(`exponential_no_jitter`, `exponential_full_jitter`, `exponential_decorrelated`, `fibonacci_full_jitter`)가 `--interp`에서 통과합니다. |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — 태스크 식별성과 조인 오류 대수에 대한 집중 커버리지가 있으며, 전체 스케줄러 실행은 런타임 통합에 의해 여전히 제한됩니다. |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — `TaskLifecycleState` 생명주기 배리언트, 분할, 종단 상태 분류 및 `List` 히스토그램을 다룹니다. 런타임 의존성이 없는 순수 데이터 타입 모듈입니다. |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — 대기 중인 관찰자는 자신의 waker를 교체하거나 드롭 시 등록을 해제할 수 있습니다. 취소 시 등록된 관찰자를 깨우고 콜백을 호출하기 전에 사유를 게시합니다. |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — `TrySendError` 및 `TryRecvError` 배리언트 대수, 페이로드 복구 및 재시도 신호 분류를 다룹니다. |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`, `TryRecvResult<T>`, `LagPolicy` 및 `Maybe` 상호 운용을 다룹니다. |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`, `SelectError` 및 레이스 결과 기록을 다룹니다. |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — `NurseryErrorBehavior` 정책과 우선순위/심각도 순서를 다룹니다. |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`, `IsolationLevel`, `Priority` 순서 및 재시작 분류를 다룹니다. |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — `CircuitState` 브레이커 생명주기(`Closed` → `Open` → `HalfOpen` → `Closed`)와 시도 분류를 다룹니다. |
| `executor.vr`      | **partial** (설정 표면) | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — 설정 표면이 `--interp`에서 통과합니다: `RuntimeBuilder` 생성, 세터(setter)와 전체 빌더 체인, `AsyncRuntimeConfig` 프리셋(`default` / `cpu_bound` / `io_bound`) 및 세터 표면, 빌더의 대량 컨테이너, 그리고 프리셋이 따르는 대수적 법칙을 다룹니다. 실제 `block_on(future)` 왕복에는 네이티브 런타임 동등성이 없습니다. |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — 단위, 속성, 통합 및 회귀 스위트가 `--interp`에서 통과하며, empty / once / repeat 경계에서의 `size_hint` 법칙, 폴(poll) 루프 소진 고착성, `stream_from_fn`을 통한 제너레이터 기반 종료, 수동 폴 드라이버를 통한 `List` 드레인, 제네릭 원소 복제를 다룹니다. 연쇄 어댑터(`map` / `filter` / `take` 중첩) 커버리지는 제약된 `implement` 디스패치로 인해 부분적으로만 지원됩니다. |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — 런타임에 결합되어 있어 실행기 테스트베드 커버리지가 필요합니다. |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — `Sleep`, `SleepUntil`, `Delay` 생성 표면, `TimerInterval`의 즉시 대 첫 틱(first-tick) 분할, 디바운스 및 스로틀 상태 머신 왕복, 비단조 시각(non-monotonic instant) 거부, 대표 간격에 걸친 리셋 후 획득, `TimeoutError` 동등성을 다룹니다. |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — 블로킹 `Interval.tick()` 드리프트 보정, `AsyncInterval` 생성자, `reset()` 및 음수 주기 클램핑; 실제 `AsyncInterval` 스트림 폴링에는 활성 실행기가 필요합니다. |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — 대기(pending), 부분 진행, `WriteZero` 및 I/O 오류 전반에 걸친 `AsyncRead`, `AsyncWrite`, `AsyncBufRead` 및 소유된 `WriteFuture<W>` 폴링을 다룹니다. |
| `parallel.vr` | **partial** (인터프리터) | 컬렉션 헬퍼는 원소를 순서대로 처리합니다. 인터프리터는 소유된 캡처를 지원하며 비지터(visitor)에서 가변 스택 캡처를 거부합니다. [컬렉션 테스트](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial** (인터프리터) | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — `panic_safe(future)`로 명시적 Future를 감쌉니다. `Pending` 폴은 재시도할 수 있습니다. `Ready` 폴은 `Result.Ok(value)`를 반환하며, 내부 폴 중 발생한 패닉은 메시지와 선택적 위치 정보를 담은 `Result.Err(info)`를 반환합니다. 두 결과 모두 펜스(fence)를 완료합니다. 완료 후 다시 폴하면 패닉합니다. 펜스는 드롭될 때까지 내부 Future를 유지하므로, 준비된 값이 내부 Future를 차용할 수 있습니다. |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — 대기열 기반 획득, 취소, 퍼밋(permit) 반환 및 닫기를 다룹니다. |
| `async_iterator.vr`| **complete** (프로토콜 표면) | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — 단위, 속성, 통합 및 회귀 스위트가 인터프리터에서 통과합니다. `AsyncIterator` 및 `IntoAsyncIterator` 장착, 프로토콜 제약 제네릭(`A: AsyncIterator`, `B: IntoAsyncIterator + Clone`), `IntoAsyncIterator` 자기 변환 블랭킷(blanket), 함수 경계에서의 연관 타입 투영 `B.IntoAsyncIter`, `List<A: AsyncIterator>` 왕복 시그니처를 다룹니다. `Stream`→`AsyncIterator` 블랭킷 구현은 제공되지 않으며, 각 `Stream` 형태 타입은 소속 모듈에 자체 직접 `AsyncIterator` 구현을 가집니다. |
| `intrinsics.vr`    | **partial**  | [폴링 테스트](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics)가 준비된 페이로드, 대기 중인 Future 및 호출자가 제공한 wake 알림을 다룹니다. `spawn` 및 `sleep` 연산에는 구성된 실행기가 필요합니다. |

### 백엔드 커버리지 {#backend-coverage}

기본적인 즉시 평가 비동기 프로그램은 네이티브 실행 파일로 컴파일됩니다:

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build`는 출력이 `async=42`로 기록되는 네이티브 바이너리를 생성합니다.
이 대조군은 기본적인 즉시 평가 비동기 실행을 검증할 뿐, 전체 실행기나
리소스 정리의 정확성을 보장하지는 않습니다.

획득한 세마포어 퍼밋은 슬롯 하나를 소모합니다. 명시적 해제와 스코프
종료 모두 해당 슬롯을 한 번 반환합니다. 대기자는 대기열 순서대로 퍼밋을
획득합니다. 알림을 받은 대기자가 퍼밋을 받기 전에 드롭되면 다음 활성
대기자가 깨어납니다. 세마포어를 닫으면 대기 중인 획득 요청들이
`SemaphoreError.Closed`로 깨어납니다.

## `Poll<T>` — 2상태 대수 {#poll-the-two-state-algebra}

> **상태: partial.**
> 인터프리터(`--interp`) 및 AOT(`--aot --test-threads 1`) 환경에서 단위,
> 속성, 통합 및 가드레일 회귀 스위트로 검증되었습니다. 대표 `Int` 페이로드
> 도메인에 걸쳐 `Functor` 형태 법칙(항등, 합성, 흡수 원소로서의 `Pending`),
> `Maybe` 동형 왕복 및 `Eq` / `Clone` / `Default` 프로토콜을 다룹니다.
> 적합성 스위트:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll).

기초가 되는 폴 상태 대수입니다. 표준 라이브러리의 모든 비동기 표면
(`Future.poll`, `Stream.poll_next`, `AsyncIterator.poll_next`, 취소 검사 등)은
핫 패스(hot-path) 완료 신호로 `Poll<T>`를 반환합니다.

```verum
public type Poll<T> is
    | Ready(T)      // 값과 함께 계산 완료
    | Pending;      // 미완료 — 호출자가 다시 폴링해야 함
```

### 술어 {#predicates}

```verum
p.is_ready() -> Bool         // O(1), 인라인됨
p.is_pending() -> Bool       // O(1), 인라인됨; 모든 p에 대해 is_ready ⊕ is_pending = true
```

### 함자 맵 {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending`은 흡수 원소입니다: 임의의 `f`에 대해 `Pending.map(f) == Pending`이며
클로저는 절대 호출되지 않습니다. `Ready(t).map(f)`는 `Ready(f(t))`를 구체화합니다.

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### 추출 {#extraction}

```verum
p.unwrap(self)            -> T                  // Pending이면 패닉
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()`는 `Maybe<T>`로 이어지는 표준 브리지입니다: `Ready(t) ↔ Some(t)`이고
`Pending ↔ None`입니다. 역방향은 아래의 `From<Maybe<T>>` 구현이며, 이 둘이
함께 관측 가능한 표면에서 `Poll<T>`와 `Maybe<T>` 사이의 구조적 동형을
형성합니다.

### 변환 {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **`Poll.Ready` 생성.** `Maybe<U>`에서의 변환이 제네릭 `From<T>` 블랭킷
> 구현과 절대 겹치지 않도록 `From<Maybe<T>> for Poll<T>`만 제공됩니다.
> 구체적인 값을 감쌀 때는 `Poll.Ready(value)`를 직접 작성하십시오.
> 이는 명시적이고 모호함이 없으며 배리언트 생성자로 직접 내려갑니다(lower).

### `Poll<Result<T, E>>` — 비동기 결과 합성 {#poll-async-result-composition}

`map_ok` / `map_err`는 `Poll<Result<T, E>>` 형태에 정의되어 있으므로,
`Output`이 `Result<T, E>`인 비동기 함수들이 중간 구조 분해 없이 합성됩니다.

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Ready(Ok(t))의 축약형
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Ready(Err(e))의 축약형

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

양쪽 분기 모두에서 `Pending`은 여전히 흡수 원소입니다:
`Pending.map_ok(f) == Pending`이고 `Pending.map_err(f) == Pending`입니다.
`Ready(Err(e)).map_ok(f) == Ready(Err(e))`(재포장 없음)이며 `map_err`도 대칭입니다.

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### 프로토콜 구현 {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // Ready/Pending에 대한 구조적 동등성
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### 대수적 법칙 {#algebraic-laws}

모두 `core-tests/async/poll/property_test.vr`에 의해 고정되어 있습니다:

| 법칙 | 명세 |
|---|---|
| **함자 항등 법칙** | `p.map(\|x\| x) == p` |
| **함자 합성 법칙** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending의 map 흡수** | `Pending.map(f) == Pending` |
| **Maybe 왕복** | `Poll.from(p.ready()) == p` |
| **Result 분기 보존** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; `map_err`에 대해 대칭 |
| **Eq 반사성 / 대칭성 / 추이성** | 2-배리언트 캐리어에 대한 표준 동등성 법칙 |
| **Default 불변성** | 모든 페이로드 타입에 대해 `Poll.default() = Pending` |

### 패턴 매칭 {#pattern-matching}

`Poll<T>`는 두 분기로 철저히(exhaustive) 매칭되며, 일반적인 복합 패턴에는
`Maybe` 또는 `Result`와 중첩하여 사용합니다:

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## `Future` 프로토콜 {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map`은 입력 Future가 `Ready`를 반환할 때 콜백을 한 번 호출합니다.
예를 들어 `reading`이 `Pending`을 두 번 반환한 뒤 `Ready(41)`을 반환한다고
가정해 봅시다. `adjust`가 정수에 `32`를 더하는 함수라면 `reading.map(adjust).await`는
`73`을 반환합니다.

`FutureExt.block()`은 Future를 소비하고 no-op waker로 이를 폴링합니다. `Pending`이
반환되면 현재 스레드를 양보(yield)한 뒤 다시 폴링합니다. 연속적인 폴링으로 진행되는
Future에 사용하십시오. I/O 이벤트, 타이머 또는 채널이 깨워주어야 하는 Future에는
비동기 런타임을 사용하십시오.

Future는 호출자가 제공한 참조를 반환할 수 있습니다. 예를 들어 `source: &Int`를
보유한 Future는 `Bool` 필드를 갱신하는 동안 `Pending`을 반환한 뒤 `Poll.Ready(self.source)`를
반환할 수 있습니다. 호출자는 결과를 사용하는 동안 원래 정수를 계속 살아 있게
유지해야 합니다. 소비된 Future 자체의 필드나 임시 폴링 컨텍스트에 대한 참조는
`block()` 밖으로 탈출할 수 없습니다.

구체(concrete) Future가 호출자가 제공한 참조를 반환할 때, `.await`는 `Pending`과
`Ready`를 거치는 동안 해당 참조의 수명을 보존합니다. `poll`이 `&self.value`를
반환한다면 Future를 지역 바인딩에 유지하십시오. Future를 다시 폴링하거나 변경하기
전에 해당 참조를 사용하십시오.

인터프리터에서는 임시 Future를 await할 때 폴링이 `Ready`를 반환하거나 예외를
던지면 이를 한 번 드롭합니다. 호출자는 원래 던져진 값을 받습니다. 이름이 지정된
Future를 await하면 소유자가 드롭할 때까지 살아 있습니다.

`F: Future` 타입의 매개변수를 await하면 선택된 `poll` 메서드가 호출됩니다.
제네릭 비동기 함수는 Future를 전달하고 `F.Output`을 반환할 수 있습니다.
호출자의 값을 차용하는 결과의 경우, 결과를 마지막으로 사용할 때까지 해당 값을
살아 있게 유지하십시오. 네이티브 코드에서는 `select` 분기가 캡처한 참조를
역참조하면 그 주소를 반환할 수 있습니다.

제네릭 함수는 자신이 await할 Future를 노출할 수 있습니다. 예를 들어
`async fn finish<F: Future>(job: F) -> F.Output { job.await }`를 가져와(import)
호출자가 제공한 참조를 반환하는 Future와 함께 호출할 수 있습니다. 호출자 측에는
선택된 `poll`이 해당 참조를 반환한다는 근거가 필요합니다. 소비된 Future나 그
임시 폴링 컨텍스트 내부를 가리키는 결과는 `E312` 오류를 받습니다. 별도의
폴백(fallback) 값만 반환하는 함수는 동일한 Future를 폴링하지 않고도 받을 수 있습니다.

아카이브가 `poll`의 선언만 제공하는 임포트된 구현은 `Poll.Ready(self.source)`가
반환하는 것을 포함하여 참조 결과에 대해 `E312`를 생성할 수 있습니다. 검사기는
그 참조의 출처를 필요로 합니다.

### 팩토리 {#factories}

```verum
ready(value) -> ReadyFuture<T>             // 즉시 완료됨
pending<T>() -> PendingFuture<T>         // 절대 완료되지 않음
lazy(|| compute()) -> Lazy<F, T>           // 지연 클로저
```

### 조합기(`FutureExt`에서도 사용 가능) {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // Result<T, E>를 반환하는 자식용
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // Err 시 빠른 실패
select(fut1, fut2)             -> Select2                 // 먼저 완료되는 쪽이 승리
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // 승자 반환; 패자는 취소됨
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all`은 하나가 준비될 때까지 Future들을 입력 순서대로
폴링합니다. 결과의 `value`와 0 기반 `index`가 승자를 식별합니다. `remaining`
리스트는 나머지 Future들을 원래 순서대로 호출자에게 이전합니다. 빈 입력은
`SelectError.EmptyInput`을 반환합니다.

`core.async.select.try_first`는 하나가 성공할 때까지 각 Future를 입력 순서대로
await합니다. 그 값을 반환하고 폴링되지 않은 Future들을 해제합니다. 모든 Future가
실패하면 마지막 오류와 함께 `TryFirstError.LastError`를 반환합니다. 빈 입력은
`TryFirstError.EmptyInput`을 반환합니다.

`try_join_all(futures).await`는 자식들을 입력 순서대로 폴링합니다. 어떤 자식이
오류를 반환하면 호출은 즉시 그 오류를 반환하고 나머지 자식들을 해제합니다.
성공 시에는 나중 자식이 먼저 끝나더라도 값들이 입력 순서대로 나타납니다.
빈 입력은 빈 리스트로 성공합니다.

`join(left, right).await`는 두 입력의 순서를 보존합니다. 각 자식이 호출자가
제공한 참조를 반환하면 쌍(pair)은 그 두 참조를 유지합니다. 두 참조 모두 여전히
원래 정수를 가리킵니다. 예를 들어 `41`과 `32`를 참조하는 입력의 결과를 역참조해
더하면 합이 `73`이 됩니다.

`Pending` 폴은 두 자식을 모두 살아 있게 유지합니다. 다음 폴에서 둘 다 완료되면
`join`은 출력을 반환하고 각 자식을 한 번씩 해제합니다. `select`의 경우 왼쪽
자식이 대기 중이고 오른쪽 자식이 `73`을 반환하면 결과는 `SelectResult.Right(73)`입니다.
이 폴이 반환될 때 두 자식은 모두 해제되어 있습니다.

`core.async.future.select(left, right).await`는 왼쪽 자식을 먼저 폴링합니다.
둘 다 준비되었으면 `SelectResult.Left`를 반환하고 오른쪽 자식을 드롭합니다.
승리한 자식은 호출자가 소유한 값에 대한 참조를 반환할 수 있습니다. 각 자식은
자신의 필드와 폴링 컨텍스트에 대한 참조를 `poll` 내부에만 유지해야 합니다.
검사기가 그 수명을 확립할 수 없으면 호출은 `E312`를 받습니다.

---

## 태스크 {#tasks}

태스크 API는 [`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)에
선언되어 있습니다. `TaskId`는 `Task.id()`, `JoinHandle.id()`, 또는 `TaskId.new()`로
얻을 수 있으며(`public id: Int` 필드는 직접 읽거나 `as_int()`로 읽을 수 있음),
`PartialEq`, `Eq`, `Hash` 및 `Debug`를 통해 식별자를 비교하거나 해싱할 수 있습니다.
`JoinError`는 `PartialEq`, `Eq`, `Debug` 및 `Display`를 구현하며, 배리언트는
`Cancelled`와 `Panicked`입니다.

| 연산 | 결과 / 동작 |
| --- | --- |
| `spawn(future)` | 전달된 Future에 대한 `JoinHandle<F.Output>` |
| `spawn_blocking(f)` | `T`를 반환하는 블로킹 함수에 대한 `JoinHandle<T>` |
| `spawn_detached(future)` | 조인 핸들 없이 태스크 시작 |
| `yield_now()` | 협력적 스케줄링 Future인 `YieldNow` |
| `h.cancel()` | `JoinHandle`의 취소 요청 |
| `h.detach()` | 태스크가 독립적으로 계속 실행되도록 핸들 분리 |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | 핸들의 `Future` 구현을 통한 `Result<T, JoinError>` |

블로킹 콜백은 소유된 값을 워커로 이전할 수 있습니다. 이름이 지정된 동기 함수를
전달하거나 `move` 클로저를 `spawn_blocking`에 직접 전달하십시오. 캡처된 값과
결과는 `Send`를 구현해야 합니다. 예를 들어 `input`이 `n`이 `74`인 `Send` 레코드를
소유하고 있다면 `spawn_blocking(move || { input.n + 3 })`은 `Result.Ok(77)`로
완료되는 핸들을 생성합니다. 호출자의 지역 변수에 대한 참조를 캡처하면 이전
검사에 실패합니다.

핸들의 `Future` 구현은 조인 결과를 덧붙입니다: `T`가 `Result<Value, WorkError>`인
태스크의 `Output`은 `Result<Result<Value, WorkError>, JoinError>`입니다.
애플리케이션 오류와 조인 오류는 서로 다른 계층에 놓이며, `Cancelled`와 `Panicked`에는
페이로드가 없습니다.

**알려진 제한 사항:** `spawn` 키워드에는 태스크 본문의 결과를 직접 산출하는
컴파일러 태스크 핸들 경로도 있습니다. 모든 키워드 핸들에 대해 라이브러리
레코드의 메서드와 `Future.Output`이 동일하다고 가정하거나 애노테이션을 추가해
얻으려 해서는 안 됩니다. 핸들을 컬렉션이나 제네릭 래퍼에 저장하기 전에
[태스크 완료 계약](/ko/docs/cookbook/async-basics#task-results-and-join-errors)을
참고하십시오.

### `JoinSet<T>` — 동적 태스크 컬렉션 {#joinset-dynamic-task-collection}

`core.async.task`에서 `JoinSet`을 명시적으로 마운트하십시오(`core.async` 루트는 이를 다시 내보내지 않습니다):

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` 자체가 Future입니다 — `Output = Result<T, JoinError>`인
// `implement<T> Future for JoinSet<T>`. await하면 가장 먼저 완료된 태스크를
// 반환하고 집합에서 제거하므로 루프 조건은 비어 있음 여부입니다. `join_next`는 없습니다.
// 또한 `len()`, `cancel_all()`, 및 `detach_all()`을 노출합니다.
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // 페이로드 없음
    }
}
```

---

## 채널 {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

각 엔드포인트는 아핀(affine)입니다. 송신자를 레코드 안으로 이동하면 그 송신자는
레코드로 이전됩니다. 두 소유자가 송신해야 할 때는 `tx.clone()`을 호출하십시오.
송신자 하나를 드롭해도 다른 송신자들의 연결은 유지됩니다. 마지막 송신자가 드롭된
뒤 수신자는 대기열에 남은 메시지를 모두 비울 수 있으며, 그 후 `try_recv()`는
`TryRecvError.Disconnected`를 보고합니다. 수신자를 드롭하면 `try_send(value)`가
전송되지 않은 값을 `TrySendError.Disconnected(value)`에 담아 반환합니다.

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // 무제한(unbounded) (`core.async`)
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // (`core.async.channel`)
unbounded_channel<T>()                                  // `core.async.channel`의 별칭
bounded_channel<T>(cap)                                 // `core.async.channel`의 별칭

// 동기 API
tx.send(value)  -> Result<(), SendError<T>>               // 유계 채널이 가득 차면(futex) 블로킹
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // 데드라인 지정

// 비동기 API — waker 기반 역압으로 await 가능
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>; 닫힐 때 완료

// 상태 조회
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// 수신자 (Future<Output = Maybe<T>> 및 AsyncIterator<Item = T>도 구현)
rx.recv() -> Maybe<T>                                     // 동기 블로킹
rx.recv_fut() -> RecvFut<T>                               // 명시적 비동기 Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // 단일 락으로 buf에 일괄 드레인
rx.recv_batch(max) -> List<T>                             // List<T>를 반환하는 일괄 드레인
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver는 Stream<Item = T>를 구현하므로 `for await msg in rx { ... }` 및
// 모든 StreamExt 조합기(map, filter, take 등)와 함께 동작합니다.
```

### 비동기 역압(Backpressure) {#async-backpressure}

송신 엔드포인트는 복제(`clone`)할 수 있습니다. 수신 엔드포인트는 단일 소유자를
가지며 이동할 수 있습니다. 유계(bounded) 채널은 여유 공간이 있을 때
`send_async(value)`를 즉시 수락합니다. 즉시 준비되는 송신은 waker를 복제하지 않고
완료됩니다. 대기열이 가득 차면 폴링이 송신자의 waker를 등록합니다. 등록 도중
공간이 생기거나 수신자가 닫히면 송신자는 또 다른 폴링을 예약합니다. 메시지를
제거하면 대기 중인 송신자들이 재시도하도록 깨어납니다. 대기 중인 송신을 드롭하면
등록이 제거됩니다.

`rx.recv_fut()`를 호출할 때마다 자체 wake 등록을 가진 Future가 생성됩니다.
여러 수신 Future가 동일한 엔드포인트에서 대기할 수 있습니다. 하나를 드롭하면
해당 대기만 취소되고 나머지 수신자들은 등록된 상태로 유지됩니다. 대기 중인
수신을 다시 폴링하면 기존 waker가 교체됩니다. 버퍼에 있는 메시지는 한 번
전달되며, 닫히고 비워진 채널은 `Maybe.None`을 반환합니다. 두 준비 경로 모두
waker 복제를 건너뜁니다.

수신자를 닫으면 대기 중인 송신들이 깨어납니다. 다음 폴링은 원래의 미전송 값을
담은 `Result.Err(SendError(value))`를 반환합니다. 메시지에 저장된 참조는
참조 대상의 수명을 유지합니다. 이미 대기열에 들어 있던 메시지는 수신자가 계속
사용할 수 있습니다. 동기 `send(value)`는 OS 대기 워드(wait word)를 사용해
동일한 용량 조건에서 대기합니다.

### 취소 통합 {#cancellation-integration}

두 비동기 변형 모두 `*_cancellable`을 통해 `&CancellationToken` 매개변수를
받으며, 토큰이 발화하면 Future가 즉시 `Err(CancellationError)` 또는
`Err(CancellableSendError.Cancelled(..))`로 결정(resolve)되고 waker 등록을
해제한 뒤 제어를 반환합니다. 사용 패턴:

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // 채널 닫힘
        Err(_)      => return,   // 종료(shutdown) 신호 발화
    },
    _ = idle_timeout.await => return,
}
```

### 원샷 — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

각 엔드포인트는 단일 소유자를 가집니다. `oneshot<T>()`는 단일 상태 락(lock)
아래에서 게시(`OneshotSender.send`), 송신자 드롭 닫기(`Drop for OneshotSender<T>`),
수신자 폴링(`Future for OneshotReceiver<T>`), 수신자 드롭(`Drop for OneshotReceiver<T>`)을
동기화하므로, 송신자가 게시하는 동안 동시 호출자가 가짜 `RecvError`를 관찰할 수
없으며 전송된 값은 최대 한 번만 소비됩니다. 미전송 송신자를 드롭하면 대기 중인
수신자를 `Err(RecvError)`로 깨웁니다. 수신자가 이미 드롭된 경우 `send(value)`는
전송되지 않은 값을 `Err(value)`에 담아 반환합니다. `OneshotReceiver`를 드롭하면
대기 중인 waker와 소비되지 않은 전송 값을 모두 즉시 해제하며, 모든 waker 콜백과
페이로드 또는 waker 드롭은 뮤텍스 가드 바깥에서 실행됩니다.

### 브로드캐스트(MPMC) — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// 송신자
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // 리스너 수 반환
tx.clone() -> BroadcastSender<T>                           // 다중 생산자
tx.subscribe() -> BroadcastReceiver<T>                     // 현재 시점부터 시작하는 새 수신자
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// 수신자 — Future와 Stream을 모두 구현
rx.recv() -> BroadcastRecv<T>                              // await 가능한 Future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### 지연 정책 — `LagPolicy` {#lag-policies-lagpolicy}

링 버퍼가 읽히지 않은 메시지를 덮어쓴 뒤 수신자가 다음에 폴링하거나
`try_recv()`를 호출할 때 지연 정책이 적용됩니다.

| 배리언트 | 의미론 |
|---|---|
| `LagTolerant` (기본값) | `BroadcastRecvError.Lagged(n)`을 반환하고 사용 가능한 가장 오래된 메시지로 이동합니다. |
| `DropOldest` | 조용히 건너뛰며 `Lagged`를 절대 반환하지 않습니다. 송신자는 절대 블로킹되지 않습니다. |
| `DropSlowReceiver` | 해당 구독을 닫고 활성 수신자 수를 한 번 감소시킵니다. 이후 수신 시도는 `Closed`를 반환합니다. |

각 엔드포인트는 아핀입니다. 새 바인딩에 대입하면 핸들이 이전됩니다. 두 번째
생산자에는 `tx.clone()`을 호출하고, 자체 커서를 가진 수신자에는 `tx.subscribe()`를
호출하십시오. 새 수신자는 현재 게시 위치에서 시작합니다.

각 수신은 게시된 값의 타입 지정 복사본을 가져옵니다. `Text` 수신자는 자체 텍스트를
소유하며, `Shared<T>` 복사본은 동일한 할당을 유지합니다. 아핀 객체에 대한 접근을
팬아웃(fan-out)하려면 그 객체의 `Shared<T>` 핸들을 게시하십시오. 브로드캐스트
채널에서 감싸지 않은 아핀 값을 읽으면 소유권 검사에 실패합니다.

`BroadcastReceiver<T>`는 `Future<Output = Result<T, BroadcastRecvError>>`(직접
`.await`)와 `Stream<Item = Result<T, BroadcastRecvError>>`(`for-await` 루프 및
조합기)를 모두 구현합니다. 마지막 송신자를 드롭하면 채널이 닫히고 대기 중인
수신자들이 깨어납니다. 각 수신자는 `Closed`를 관찰하기 전에 남은 값을 모두 비울 수
있습니다. waker는 채널이 게시 락과 등록 락을 해제한 뒤에 실행됩니다.

---

## 스트림 {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
};
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)`은 다음 항목에 대한 Future를 생성합니다. `Pending`
폴 후 Future를 드롭하면 스트림에 대한 차용이 해제됩니다. 새 Future로 동일한
스트림 폴링을 재개할 수 있습니다.

### 팩토리 {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // I: Iterator 필요
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // 무한 (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // 경량 스트림 플레이스홀더; 시간 기반 인터벌에는 core.async.interval.interval(Duration) 사용
```

`once_future(fut)`는 `Pending` 이후에도 동일한 Future를 계속 폴링합니다. 완료 시
항목 하나를 산출합니다. 이후 폴링은 스트림의 끝을 반환합니다. 전달된 Future는
스트림이 드롭될 때까지 살아 있습니다.

`stream_repeat_n(item, n)`은 처음 `n - 1`개 항목에 대해 `clone()`을 호출하고 마지막
폴링에서 저장된 값을 이동해 내보냅니다. 양수가 아닌 개수는 정확한 크기 힌트가
0인 빈 스트림을 생성합니다.

`stream_unfold(initial, step)`은 현재 상태로 `step`을 호출하고 반환된 Future를
폴링합니다. `Maybe.Some((item, next_state))`는 항목을 산출하고 다음 상태를
저장합니다. 각 커서는 `Pending`을 거치는 동안 자신의 단계를 유지합니다. 커서를
드롭하면 대기 중인 단계도 드롭됩니다. 단계가 한 번 `Maybe.None`을 반환하면 이후
폴링은 팩토리를 다시 호출하지 않고 소진 상태를 보고합니다.

### 어댑터(새 스트림 반환) {#adapters-return-new-streams}

`first.chain(second)`는 항목 타입이 동일한 두 스트림 타입을 받습니다. 첫 번째
스트림이 `Pending`을 반환하면 두 번째 스트림은 유휴 상태로 유지됩니다. 그 시점에
어댑터를 드롭하면 두 커서가 모두 해제됩니다. 첫 번째 스트림이 소진을 보고하면
어댑터는 이를 드롭하고 같은 호출 안에서 두 번째 스트림을 폴링합니다.

피킹 가능(peekable) 스트림은 `poll_next`가 호출자에게 항목을 이전할 때까지 준비된
항목을 보관합니다. `peek`를 반복 호출하면 동일한 항목을 차용합니다. 커서를
드롭하면 버퍼링된 항목이 해제됩니다. 커서는 스트림의 끝도 캐시합니다. `Pending`
이후 다음 `peek`는 소스를 다시 폴링합니다.

`then(make)`는 매핑된 Future를 한 번에 하나씩 폴링합니다. 그 Future가 `Pending`을
반환하면 다음 폴링은 다른 소스 항목을 요청하기 전에 해당 Future를 재개합니다.
어댑터를 드롭하면 대기 중인 Future가 해제됩니다.

소스가 `Pending`을 반환하면 건너뛰기(skip) 횟수는 변경되지 않습니다. 입력 `3`,
`5`, `7`, `9`에 대해 `skip(2)`는 `7`과 `9`를 산출합니다. 항목이 `6`보다 작은지
검사하는 `skip_while` 술어는 `3`, `5`, `7`을 검사합니다. `7`과 `9`를 산출하며
술어 호출 3회 후 종료됩니다.

`intersperse(separator)`는 인접한 항목 사이에 구분자(separator)의 복제본을
산출합니다. `2`를 산출하고 일시 정지한 뒤 `3`과 `5`를 산출하는 소스에 대해 `0`을
구분자로 사용하면 `2, 0, 3, 0, 5`가 생성됩니다. 구분자를 산출한 후 어댑터는
호출자가 다시 폴링하거나 커서를 드롭할 때까지 다음 항목을 보관합니다.

`fuse()`는 스트림의 끝이 처음 나타날 때 소스를 드롭합니다. 이후 폴링은 즉시
`Poll.Ready(Maybe.None)`을 반환합니다. 소스가 대기 중일 때 커서를 드롭해도
소스가 해제됩니다.

`filter`, `take_while`, `find`, `any`, `all`은 사용 가능한 각 항목을 공유 참조로
술어에 전달합니다. 소스가 `Pending`이면 술어는 호출되지 않습니다. `41`, `6`,
`8` 스트림에서 짝수 술어를 사용하면 `filter`는 순서대로 `6`과 `8`을 산출합니다.
동일한 입력에서 `find`는 두 항목을 검사한 후 `6`을 반환합니다. `take_while`은
`41`에서 멈추며, 이후 폴링에서는 술어를 호출하지 않습니다.

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()`은 각 외부 항목에 대해 `into_stream()`을 한 번 호출합니다. `Pending`을
거치는 동안 내부 커서를 유지하며 외부 스트림을 진행하기 전에 내부 스트림을
완료까지 폴링합니다. 어댑터를 드롭하면 활성 내부 커서도 드롭됩니다. `flat_map(f)`는
각 외부 항목에 `f`를 적용하고 그 결과를 스트림으로 변환한 뒤 `Pending`을 거치는
동안 해당 커서를 유지합니다.

`inspect`는 각 준비된 항목을 관찰한 뒤 변경 없이 산출합니다. 입력 `2`, `3`, `5`에
대해 `10`에서 시작해 각 항목을 더하고 `Maybe.Some(total)`을 반환하는 `scan` 콜백은
`12`, `15`, `20`을 산출합니다. 소스 폴링이 `Pending`이면 두 콜백 모두 유휴 상태로
남습니다.

`buffered(capacity)`는 최대 `capacity`개 항목까지 미리 읽어 소스 순서대로
산출합니다. 용량(`capacity`)은 양수여야 합니다. 소스가 `Pending`을 반환하더라도
어댑터는 버퍼링된 항목을 여전히 산출할 수 있습니다. 스트림의 끝을 보고하기 전에
버퍼를 모두 비웁니다.

`StreamExt`에는 `buffer_unordered`나 `timeout_each` 메서드가 없습니다. 항목별
데드라인을 적용하려면 각 Future를 `timeout`으로 감싸십시오.

### 소비자(종단 연산) {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)`는 `Output`이 `Maybe<Self.Item>`인 `StreamNext<Self>`
Future를 반환합니다(`StreamExt`에는 `try_next` 메서드가 없으므로, 실패 가능한
스트림의 경우 `Maybe.Some` 내부에 반환된 `Result<T, E>`를 매칭하십시오).

`for_each_concurrent(limit, f)`는 각 항목에 대해 `f`를 호출하고 결과 Future들을
폴링하는 Future를 반환합니다. 각 Future는 `()`를 반환해야 합니다. 양수 `n`과 함께
`Maybe.Some(n)`을 사용하여 미완료 Future 수를 제한하십시오. `Maybe.None`은 그
수를 무제한으로 둡니다.

소스가 `Pending`을 반환하면 실행 중인 자식 Future가 없더라도 소비자는 대기 상태를
유지합니다. 소스가 끝나고 모든 자식이 완료되면 완료됩니다. 일부 콜백에서는
컴파일러가 `StreamForEachConcurrent.poll`에 대한 반복 호출을 `E312`로 거부할 수
있습니다. 폴링 로직은 `core/async/stream.vr`에 있습니다.

### 예제 {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## 제너레이터 {#generators}

`core.async.generator`의 생성자들은 요청 시(on demand) 항목을 생성합니다.
모든 동기 제너레이터 타입(`Generator<T>`, `FnGenerator<T, F>`,
`UnfoldGenerator<T, St, F>`, `RangeGenerator`, `RepeatGenerator<T>`,
`SuccessorGenerator<T, F>`)은 `Iterator`와 `IntoIterator`를 모두 구현하므로
`for` 루프에서 직접 구동할 수 있습니다.
`Generator.from_fn` 또는 `generator_from_fn`에 전달된 동기 콜백은 각
`Maybe.Some(item)`을 산출합니다. 첫 번째 `Maybe.None`이 나오면 콜백과 캡처가
해제됩니다. `AsyncGenerator.from_fn`은 시그니처가
`fn(&mut Context) -> Poll<Maybe<T>>`인 폴 콜백을 받습니다. 각 폴링마다 호출자의
컨텍스트를 전달받습니다. `Pending`은 콜백을 살아 있게 유지하며, `Ready(None)`은
스트림을 종료합니다. `close()`는 활성 콜백을 조기에 해제합니다. 이후 폴링은
소진 상태를 보고합니다.

| 생성자 | 시퀀스 |
| --- | --- |
| `generator_range(start, end)` | `start`부터 배타적 `end`까지의 정수입니다. 비어 있거나 감소하는 범위는 항목을 산출하지 않습니다. |
| `generator_repeat(value)` | `close()`가 해제할 때까지 시드(seed)의 복제본을 생성합니다. |
| `generator_successors(first, step)` | 시드 다음으로 `step`의 연속된 결과를 산출합니다. 항목은 `Copy`를 구현하며 콜백은 이를 값으로 받습니다. |
| `generator_unfold(initial, step)` | 각 호출이 상태의 소유권을 가져가며 `(item, next_state)`를 반환합니다. 이는 아핀 상태를 허용합니다. |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()`는 `15`를 반환합니다. `for` 루프는 콜백을 가진 이터레이터를
여러 항목에 걸쳐 구동할 수 있습니다. 동일한 콜백 보유 지역 변수에 대한 두 개의
별도 `next()` 표현식은 캡처가 없는 명명된 함수라 하더라도 수명 검사 중에 거부될
수 있습니다.

범위 제너레이터에서는 `filter`와 `map`을 연쇄 호출할 때 메서드 조회 중 실패할 수
있습니다. `take` 어댑터를 리스트로 `collect`할 때 인터프리터가 `FromIterator`를
해석하는 과정에서 실패할 수 있습니다.

### 제너레이터 함수 구문 {#generator-function-syntax}

`fn*`로 선언된 제너레이터 함수는 일시 중단된 언어 프레임(suspended language
frame)을 사용합니다. 바이트코드 인터프리터는
`fn* numbers(seed: Int) -> Int { yield seed; }`와 같은 함수의 첫 번째 재개를
`incompatible owned parameter calling conventions` 오류로 거부할 수 있습니다.
위의 콜백 생성자들은 일반 이터레이터 및 스트림 메서드를 통해 실행됩니다.
[제너레이터 구문 및 예제](/ko/docs/cookbook/generators).

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — 동기 제너레이터; `Iterator<Item=T>`를 반환합니다.
- `async fn* name(...) -> T` — 비동기 제너레이터; `AsyncIterator<Item=T>`(`Stream<T>`)를 반환합니다.

제너레이터 내부:

```verum
yield value;                // 산출
// (값 없는) `return`은 제너레이터를 종료합니다
```

비동기 제너레이터는 `.await`를 지원합니다:

```verum
// `Http.get_streaming`과 `body.next_chunk()`는 존재하지 않습니다 —
// `Response`는 본문을 `List<Byte>` 필드로 보유하며 응답 객체를 손에 쥔 시점에는
// 이미 완전히 수신된 상태입니다. 제너레이터가 사용할 수 있는 `.await`는
// 요청 자체입니다.
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — 구조적 동시성 {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // 필드 이름이 표면 구문과 일치
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // 단일 태스크 실패
    | Multiple(List<Heap<Error>>)            // WaitAll이 수집한 다중 실패
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// 빌더
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // new의 별칭
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// 스코프 지정 표준 라이브러리 함수:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery`는 콜백에 `Shared<Nursery>`를 전달합니다. 활성 런타임에 자식을
제출하려면 `scope.get().try_spawn(future)`를 호출하십시오. Future와 그 출력은
`Send`를 만족해야 합니다. 호출에 성공하면 결과를 await하거나 `abort()`로 취소를
요청할 수 있는 `TaskHandle<T>`를 반환합니다. 해당 핸들을 드롭해도 nursery가 자식에
대한 책임을 계속 유지합니다.

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

핸들의 모든 복사본은 동일한 수락(admission) 상태를 관찰합니다. 정상적인 스코프
완료 후 `try_spawn`은 `NurseryError.Closed`를 반환합니다. 취소 시에는
`NurseryError.Cancelled`를 반환합니다. 설정된 동시성 한도에 도달하면
`NurseryError.TaskLimitExceeded { limit, attempted }`를 반환합니다. 편의 메서드
`spawn`은 이러한 실패 시 패닉합니다.

### 어휘적 nursery의 데드라인 {#a-deadline-on-a-lexical-nursery}

인터프리터에서 이 함수는 `504`를 반환합니다. 대기 중인 태스크는 다음 일시 중단
지점에서 인터럽트되며, nursery는 반환하기 전에 해당 태스크가 끝나기를 기다립니다.
예산은 정수 밀리초를 사용합니다. 블로킹 연산은 대기 시간을 연장할 수 있습니다.

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### 보장 사항 {#guarantees}

- 스코프 지정 함수는 수락된 모든 생산자가 완료되거나 실패하거나 취소를 확인할
  때까지 대기합니다. 직접 소유한 `Nursery`를 드롭하면 남은 자식들에 대해 취소를
  요청합니다.
- `spawned_count()`는 수락 횟수를 셉니다. `pending_count()`와 `completed_count()`는
  결과 소비와 무관하게 생산자의 종료 상태를 반영합니다.
- `CancelAll`은 처음 관찰된 실패 시 형제 태스크들의 취소를 요청합니다. `WaitAll`은
  모든 실패를 수집합니다. `FailFast`는 처음 관찰된 실패를 보존한 뒤 남은 자식들을
  취소하고 모두 비운 후 반환합니다.
- 타임아웃은 대기 중 및 완료된 수를 기록하고 취소를 시작합니다. 그런 다음 스코프
  지정 함수는 남은 생산자들이 종료될 때까지 기다립니다.
- 스폰된 태스크는 컨텍스트 스택을 상속합니다.

---

## 취소 {#cancellation}

협력적 취소는 `core.async.cancellation`에 의해 구현됩니다. 취소된 태스크는
*취소 지점(cancel point)* — 취소 인식 Future에 대한 `.await`, 명시적
`throw_if_cancelled` 검사, 또는 `CancelScope` 종료 — 에 도달할 때까지 계속
실행됩니다.

### 핵심 타입 {#core-types}

```verum
// 취소 플래그의 소스.
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // 정적 생성자; 부모로부터 전파되는 자식 소스
  .token()     -> CancellationToken                  // 관찰자 핸들 (복제 비용 저렴)
  .cancel()                                          // 기본 CancelReason.Cancelled 사용
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// 공유 플래그를 관찰하거나 취소하기 위한 핸들.
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // 동기 콜백; RAII 등록 해제
  .child_source() -> CancellationTokenSource          // 전파 트리
  .combine(&[t1, t2, ...]) -> CancellationToken       // any-of 집계 (정적 함수)
  .with_timeout(Duration) -> CancellationToken        // 자동 취소 (정적 함수)
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // 센티넬; 절대 발화하지 않음
```

`CancellationTokenSource.token()`은 소유된 관찰자를 반환합니다. 소스와 함께
반환하거나 소스가 스코프를 벗어난 뒤에도 유지할 수 있습니다.
`core.net.shutdown.GracefulShutdown.token()`(`core.async.cancellation`이 아닌
[`core.net`](/ko/docs/stdlib/net)에 위치)이 반환하는 토큰 역시 컨트롤러를
차용하지 않고 플래그를 공유합니다.

### 공유 상태 — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag`는 취소 그룹 내의 모든 `CancellationToken`,
`CancellationTokenSource` 및 `CancelScope`가 `Shared<CancellationFlag>`를
통해 공유하는 공개 원자적(atomic) 상태 레코드입니다:

| 메서드 | 시그니처 | 동작 |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | 대기자, 콜백 및 약한 자식(weak-child) 레지스트리가 비어 있는 활성(미취소) 플래그를 생성합니다. |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | 취소 상태 워드에 대한 락 프리(lock-free) `Acquire` 검사입니다. |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | 확정된 취소 사유의 복제본을 반환하거나, 활성 상태인 동안 `Maybe.None`을 반환합니다. |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | 활성 상태에서 취소 상태로 단 한 번 전이하고, 대기자, 동기 콜백 및 약한 자식 플래그를 각 락 바깥에서 비운(drain) 뒤, 먼저 취소를 확정한 호출자에게만 `true`를 반환합니다. |

`CancellationToken`은 `Clone`을 구현합니다. 원본과 그 복사본은 `Maybe<CancellationToken>`
내부에서 복사된 경우를 포함해 하나의 취소 플래그를 공유합니다. 이 핸들 중 어느
하나에서든 `cancel()`을 호출하면 모든 핸들에 대해 `is_cancelled()`가 참이 됩니다.
별도의 `CancellationToken.new()`는 자체 플래그를 가집니다.

### 구조화된 이유 {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason`은 `Clone`, `Display`, `Debug`, `PartialEq` 및 `Eq`를 구현하며,
`message(&self) -> Maybe<&Text>`와 `is_timeout(&self) -> Bool`을 노출합니다.
취소된 부모의 자식은 부모 자체의 사유가 아니라 `ParentCancelled`를 봅니다. 이를
통해 구조화된 추적성이 명시적으로 드러납니다.

### await 가능 통합 {#awaitable-integration}

`token.cancelled()`는 토큰의 `CancelReason`으로 완료되는 `CancelledFuture`를
반환합니다. `select`와 조합해 사용하십시오:

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

동등한 waker로 반복해서 `Pending` 폴링을 수행하면 하나의 등록이 유지됩니다.
데이터 주소나 wake 콜백이 변경되면 다음 폴링이 이전 waker를 교체합니다. 토큰을
취소하면 현재 waker를 한 번 깨웁니다. 대기 중인 Future를 드롭하면 등록이
제거됩니다.

### 동기 콜백 브리지 — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... 작업 수행 ...
// `reg`의 드롭은 취소가 발화하기 전에 등록을 해제합니다. 이미 취소가
// 발생했다면 콜백은 `register()` 내부에서 동기적으로 호출되었습니다.
```

### 스코프 취소 — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... 작업 ...
// `scope`를 드롭하면 `token`이 취소됩니다 (`scope.dismiss()`가 호출되지 않은 경우).
```

스코프 변형:

```verum
CancelScope.new()                              // 드롭 시 자동 취소
CancelScope.linked_to(&parent_token)           // 자식 소스 패턴
CancelScope.with_timeout(Duration)             // 자동 취소 + 타임아웃
scope.dismiss()                                // 드롭 시 취소 옵트아웃
scope.cancel()                                 // 명시적 취소
```

### 전파 규칙(규범적) {#propagation-rules-normative}

1. **부모 → 자식**: `source.cancel()`은 `child_source()` / `linked_to()`를 통해
   연결된 모든 토큰으로 전파됩니다. 자식들은 `CancelReason.ParentCancelled`로
   발화합니다.
2. **결합(Combine)**: `CancellationToken.combine(&inputs)`로 생성된 토큰은 입력 중
   어느 하나라도 발화하면 발화합니다.
3. **멱등성(Idempotent)**: 취소 이후의 `cancel_with()` 호출은 아무 동작도 하지
   않으며, 첫 번째 호출의 사유가 유지됩니다.
4. **등록된 콜백과 waker**는 락 아래에서 수집(drain)된 뒤 락을 잡지 않은 상태에서
   호출됩니다(재진입 없음).
5. **드롭된 등록 / Future**는 자동으로 등록이 해제됩니다.

## 비동기 시그널 구독 — `core.signal` {#async-signal-subscription-core-signal}

Linux와 macOS에서 `ctrl_c()`, `terminate()`, `hup()`은 각각 SIGINT, SIGTERM,
SIGHUP을 대기합니다. 세 함수 모두 `Result<(), SignalStreamError>`를 반환합니다.
여러 종료 시그널을 처리하는 서비스는 반환된 시그널을 사용하여 설정을 다시 불러올지
아니면 종료할지 결정할 수 있습니다.

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

반복적인 알림이 필요하면 `signal_stream(&signals)?`로
`Result<Signal, SignalStreamError>`를 산출하는 `AsyncIterator`를 생성할 수
있습니다. 각 구독자는 전달 이벤트를 독립적으로 관찰할 수 있으며, 동일한 시그널의
도착은 병합(coalesce)될 수 있습니다. [시그널 구독 레퍼런스](./signal.md)를
참고하십시오.

## 타이머 {#timers}

단조(monotonic) 비동기 타이머는 `core.async.timer`에, 주기적 인터벌 타입은
`core.async.interval`(및 `core.async.timer`의 `TimerInterval`)에 위치합니다.

### Sleep, delay 및 timeout (`core.async.timer`) {#sleep-delay-and-timeout-core-async-timer}

**`delay`와 `timeout`은 `duration`을 첫 번째 인자로, `future`를 두 번째 인자로** 받는다는 점에 유의하십시오:

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### `Debounce` 및 `Throttle` 상태 구조체 (`core.async.timer`) {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce`와 `Throttle`은 단일 Future를 감싸는 자유 함수가 아니라 상태를
유지하는 속도 제어 구조체입니다:

| 타입 | 생성자 및 메서드 | 의미론 |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`, `trigger(&mut self)`, `is_settled(&self) -> Bool`, `async fn settled(&self)`, `reset(&mut self)` | 각 `trigger()` 호출이 마감 시각을 `delay`만큼 뒤로 미루며, `settled().await`는 새로운 트리거 없이 `delay`가 경과하면 완료됩니다. |
| `Throttle` | `Throttle.new(interval: Duration)`, `try_acquire(&mut self) -> Bool`, `async fn acquire(&mut self)`, `reset(&mut self)` | `interval`당 최대 한 번의 연산만 허용합니다. 첫 번째 호출은 즉시 성공하고, 이후 호출은 `last_allowed + interval`까지 대기합니다. |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // 첫 번째 호출에서 즉시 실행
    limiter.acquire().await;   // 이전 호출 후 100 ms가 지날 때까지 대기
}
```

### 인터벌 타입 비교 {#interval-types-comparison}

`core.async` 전반에는 서로 다른 실행 모델에 대응하는 네 가지 인터벌 타입이
제공되므로, 블로킹 루프, 비동기 `.tick().await`, 조합 가능한 `Stream` 중
용도에 맞는 것을 선택하십시오:

| 타입 / 팩토리 | 모듈 | API 형태 | 동작 |
|---|---|---|---|
| `Interval` | `core.async.interval` | 블로킹 `tick(&mut self) -> Int` | `Time.sleep`을 통해 **호출 스레드**를 잠재우며, 경과한 주기 수(정상 시 `1`, 틱을 놓친 경우 `> 1`)를 반환하고 드리프트 없이 따라잡습니다. |
| `AsyncInterval` (`interval(period: Duration)`, `interval_ms(ms: Int)`) | `core.async.interval` | `Stream<Item = ()>` | 매 `period`마다 `()`를 산출하는 논블로킹 스트림입니다(음수 주기는 `0`으로 클램핑). `StreamExt` 조합기와 함께 조합됩니다. |
| `TimerInterval` | `core.async.timer` | 비동기 `tick(&mut self).await -> Instant` | `sleep_until`을 사용해 각 틱의 예약된 단조 `Instant`를 반환하는 비동기 메서드입니다. 생성자: `TimerInterval.new(period)` 및 `TimerInterval.immediate(period)`. |
| `StreamInterval` (`interval(period_ms: Int)`) | `core.async.stream` | `Stream<Item = ()>` | `poll_next`가 현재 즉시 `Poll.Ready(Maybe.Some(()))`를 반환하는 경량 정수 밀리초 스트림 플레이스홀더입니다. 실제 시간 간격 제어가 필요하면 `core.async.interval.interval(Duration)` 또는 `TimerInterval`을 사용하십시오. |

### 주기적 인터벌 (`core.async.interval`) {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. 블로킹 스레드 티커 (경과한 틱 수 반환)
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. 비동기 메서드 티커 (예약된 Instant 반환)
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. 스트림 기반 티커 (StreamExt와 조합)
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| 타입 | 생성자 및 메서드 |
|---|---|
| `Interval` | `Interval.new(period: Duration)`, `Interval.immediate(period: Duration)`, `tick(&mut self) -> Int`, `period(&self) -> Duration`, `reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`, `interval(period: Duration) -> AsyncInterval`, `interval_ms(ms: Int) -> AsyncInterval`, `period(&self) -> Duration`, `reset(&mut self)`, `Stream<Item = ()>` |

---

## 런타임과 실행기 {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor` (`core.async.select`에서는 `SelectTimeoutError`의 별칭으로 `TimeoutError`도 제공)
// ExecutionEnv는 `core.async.executor`가 아니라 `core.runtime.env` (`core.runtime`)에 위치합니다.

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // 데드라인 변형은 존재하지 않음
```

실행 중인 `AsyncRuntime` 내부에서는 `Future`에 `.await`를 호출하면 waker가
제공됩니다. 해당 Future가 대기 중인 동안 런타임은 대기열에 있는 태스크와 기한이
도래한 타이머를 처리합니다. 태스크는 형제 태스크를 스폰한 직후 그 `JoinHandle`을
await할 수 있습니다. 등록된 런타임 외부에서는 독립 실행형 Future를 await할 때
협력적 양보(yield) 이후 계속 폴링합니다.

### 전역 헬퍼 {#global-helpers}

```verum
block_on(future) -> Output                 // noop_context()를 사용하는 독립 실행형 폴링 루프; AsyncRuntime에 진입하지 않음
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

`!Send` Future를 위한 단일 스레드 실행기:

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int`는 Future를 인수로 받지 않으며
// 구동한 태스크 수를 반환합니다. 먼저 모든 태스크를 스폰한 뒤 구동하십시오.
// `run_until`은 존재하지 않습니다.
let completed = exec.run_until_complete();
```

:::warning

**알려진 제한 사항:** 위의 순서는 구동할 태스크가 생기는 즉시 패닉합니다.

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

각 호출은 단독으로는 문제없이 동작합니다 — `new()`, 단독 `spawn_local`, 그리고
빈 실행기에서의 `run_until_complete`는 모두 정상 반환됩니다. 패닉은 실제로
구동되는 스폰된 태스크가 있어야 발생하므로, 그 직전에서 멈춘 점검에서는 API가
정상인 것처럼 보일 수 있습니다. `block_on` 역시 다른 오류로 실패합니다:
`method 'poll' not found on receiver of runtime kind Int`.

**`spawn`과 `.await`로 Future 구동하기:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn`은 핸들을 반환하며 핸들을 await하면 태스크가 완료될 때까지 구동됩니다 —
동기 `fn main`에서도 await할 수 있습니다. 이것이 비동기 태스크를 구동하는
지원되는 진입점입니다.

:::

---

## 스폰 설정 {#spawn-configuration}

`core.async.spawn_config.spawn_with_config`는 Future를 활성 런타임에 제출하고
그 출력에 대한 `JoinHandle`을 반환합니다. Future와 그 출력 모두 `Send`를
구현해야 합니다. 스케줄링은 활성 런타임의 기본값을 사용합니다. 우선순위, 격리,
복구, 재시작, 타임아웃 및 이름 설정은 이 함수를 통해서는 스케줄링에 영향을
미치지 않습니다.

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## 재시도와 서킷 브레이커 {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)`는 `Result<T, Text>`를 반환하는
동기 연산을 호출합니다. 각 실패 이후 기본 지연 시간에 실패한 시도 횟수를 곱한
시간만큼 대기합니다. 첫 번째 성공 결과 또는 마지막 오류를 반환합니다. 시도 예산이
비어 있으면 즉시 오류를 반환합니다.

`execute_with_retry_config(f, config)`는 지수 백오프를 적용합니다. `RetryConfig.new`는
총 시도 횟수, 초기 지연(밀리초), 최대 지연(밀리초), 정수 증가 배수를 받습니다.
최대값은 첫 번째 지연을 포함한 모든 지연에 적용됩니다. 기본값은 3회 시도, 초기
지연 100 ms, 배수 2, 상한 5 s입니다.

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### 서킷 브레이커 {#circuit-breaker}

`CircuitBreakerConfig.new`는 서킷을 여는 연속 실패 횟수, 쿨다운(밀리초), 복구
중 허용할 최대 시험 호출 수를 받습니다. 세 값 모두 음수가 아니어야 합니다. 실패
임계값이 0이면 첫 번째 실패에서 서킷이 열립니다. 시험 한도가 0이면 열린 서킷이
복구 호출을 허용하지 않습니다.

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

쿨다운 이후 성공한 `is_call_allowed()` 검사마다 시험 호출 하나를 예약합니다.
시험 한도에 도달하면 이후 검사는 `false`를 반환합니다. 시험 호출이 성공하면 서킷이
닫힙니다. 시험 호출이 실패하면 새로운 쿨다운이 시작됩니다. 서킷이 이미 열려 있는
상태에서 성공이 보고되면 열린 상태를 유지합니다.

---

## 병렬 헬퍼 {#parallel-helpers}

이 헬퍼들은 리스트를 입력 순서대로 소비합니다. `parallel_map`은 입력당 하나의
값을 반환하고, `parallel_filter_map`은 각 `Some` 페이로드를 유지하며,
`parallel_for_each`는 원소마다 비지터를 한 번씩 호출합니다. 매퍼(mapper)는 소유된
값이나 충분히 오래 사는 외부 인수에 대한 참조를 반환할 수 있습니다. 인터프리터는
값으로 `Shared<AtomicInt>`를 캡처하는 비지터를 지원합니다. 캡처된 스택 변수를
변경(mutate)하는 비지터는 거부합니다.

`parallel_reduce`는 왼쪽 접기(left fold)를 수행하며 빈 리스트에 대해서는
`Maybe.None`을 반환합니다. 이 네 가지 헬퍼는 0을 포함한 모든 워커 수에서 입력을
순차적으로 처리합니다.

`parallel_scan_exclusive`(`core.async.parallel`에서 마운트)는 결합 법칙을 만족하는 연산과 초기값을 받습니다. 첫
번째 출력은 초기값이며 이후 각 출력에는 그 이전 입력들이 포함됩니다. 빈 리스트는
빈 리스트를 생성합니다. 비어 있지 않은 길이는 2의 거듭제곱이어야 합니다. 그 밖의
길이는 패닉합니다.

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## 저수준 인트린직(`intrinsics.vr`) {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // core.intrinsics.runtime.async_ops에서 재내보내기
```

`ExecutorHandle.current()`는 `core.sys.common.ctx_get(0_u8)`를 통해 스레드 로컬
컨텍스트 슬롯 `0`(`SLOT_RUNTIME = 0`)을 읽으며, 해당 스레드에서 `AsyncRuntime`이
활성 상태이면 `Maybe.Some(ExecutorHandle { handle: ptr as Int })`를, 그렇지 않으면
`Maybe.None`을 반환합니다. `ExecutorHandle.in_async_context()`는
`ExecutorHandle.current().is_some()`을 반환합니다.

`future_poll_sync`는 `Future`를 한 번 폴링합니다. 완료 시 `Maybe.Some(output)`을
반환하고 대기 중이면 `Maybe.None`을 반환합니다. Future는 호출자의 `Context`에서
waker를 전달받습니다. 수동 폴 루프의 경우 waker를 살아 있게 유지하고 각 폴링마다
그로부터 컨텍스트를 생성하십시오. 차용된 출력은 소스의 수명을 따릅니다.
`yield_now()`는 첫 번째 폴링에서 `cx.waker().wake_by_ref()`를 호출하고
`Poll.Pending`을 반환한 뒤, 다음 폴링에서 `Poll.Ready(())`를 반환하는
`IntrinsicsYieldNow` Future를 반환합니다.

---

## `Waker`와 `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| 연산 | 시그니처 / 동작 |
|---|---|
| `noop_waker()` | `-> Waker` — 아무 작업도 수행하지 않는(no-op) waker를 생성합니다 |
| `noop_context()` | `-> Context` — no-op waker를 기반으로 폴 컨텍스트를 생성합니다 |
| `Context.from_waker(waker: &Waker)` | `-> Context` — 폴링을 위해 대여한 waker를 래핑합니다 |
| `cx.waker()` | `-> &Waker` — `Context`에서 waker를 대여합니다 |
| `waker.wake()` | waker를 소비하고 태스크를 대기열에 삽입합니다 |
| `waker.wake_by_ref()` | waker를 소비하지 않고 태스크를 대기열에 삽입합니다 |
| `waker.will_wake(&other)` | `-> Bool` — 두 waker가 동일한 태스크를 대상으로 하는지 보고합니다 |
| `waker.clone()` | `-> Waker` — 알림 핸들을 복제합니다 |

복제본은 자신의 알림 핸들을 소유하며 원본 waker나 폴 컨텍스트보다 더 오래 살 수
있습니다. 원시 콜백을 구현하는 어댑터는 `unsafe { Waker.from_raw(raw) }`로 waker를
생성합니다. 호출자는 활성 핸들 하나를 이전하며 각 복제본이 유효한 데이터와 콜백을
유지함을 보장합니다. `wake_by_ref`는 핸들을 보존합니다. `wake` 또는 `drop` 중
하나가 핸들을 소비합니다.

---

## `.await` 및 `spawn` 간 컨텍스트 상속 {#context-inheritance-across-await-and-spawn}

- `.await`는 현재 컨텍스트 스택을 그대로 보존합니다.
- `spawn`은 스폰 시점에 부모의 컨텍스트 스택 스냅샷을 찍습니다.
- `nursery { spawn ... }` — 태스크는 nursery의 컨텍스트를 상속합니다.
- 채널은 컨텍스트를 전파하지 **않습니다**(순수 데이터 파이프입니다).

규칙은 **[언어 → 컨텍스트 시스템](/ko/docs/language/context-system)**을 참고하십시오.

---

## `semaphore` — 협력적 태스크 제한기 {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

대기 없이 획득을 시도하려면 `try_acquire()`를 사용하십시오. 슬롯을 소유하는
연산으로 퍼밋을 이전하거나, 조기에 반환하려면 `permit.release()`를 호출하십시오.
`add_permits(n)`은 사용 가능한 용량을 늘립니다. 세마포어를 닫으면 새 획득 요청을
거부하고 대기 중인 대기자들을 깨웁니다.

일반적인 활용 사례:

  - 유계 아웃바운드 팬아웃(동시 HTTP 페치 N개)
  - DB 커넥션 풀 체크아웃
  - 비동기 CPU 바운드 태스크 속도 제한(병렬 추론 N개)
  - 채널 없는 생산자/소비자 역압 제어

## `backoff` — 재시도 지연 정책 {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

업계 표준 4가지 전략:

| 전략 | 수식 | 비고 |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | 결정적(deterministic) |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS 기본값 |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS 백서; 대규모 플릿에 최적 |
| `FibonacciFullJitter` | `base × F(n+1)` 지터 적용 | 완만한 증가 |

마이크로초 단위의 오버플로 방지 정수 산술을 사용합니다. `base × 2^attempt`가
`UInt64`를 오버플로하게 되면 원시 값이 `cap_us`에서 포화(saturate)되므로,
과도하게 큰 `max_attempts` 값에서도 래핑(wrap)되지 않고 설정된 상한선에서
유지됩니다.

---

---

## 비동기 I/O 프로토콜 (`core.async.io_protocols`) {#async-i-o-protocols-core-async-ioprotocols}

폴링 기반 비동기 I/O 프로토콜과 소유된 원샷(one-shot) Future 어댑터입니다
(`core.io.protocols`에서 `IoResult`, `IoErrorKind`, `StreamError`를
재내보내기합니다):

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| 어댑터 / 팩토리 | 시그니처 | 동작 |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`; `reader.poll_read(cx, &mut self.buf)`를 폴링합니다. |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`; 모든 바이트가 기록될 때까지 부분 쓰기를 반복하며, 비어 있지 않은 입력에 대한 0바이트 쓰기 시 `WriteZero`, 범위를 벗어난 바이트 수에 대해 `InvalidData`를 보고합니다. |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`; `writer.poll_flush(cx)`를 폴링합니다. |

동기식 `Read`/`Write`/`Seek`/`BufRead` 프로토콜 및 구체 파일/스트림 래퍼는
[`core.io`](/ko/docs/stdlib/io)를 참고하십시오.

---

## 비동기 패닉 경계 (`core.async.panic_fence`) {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>`는 명시적 `Future`를 감싸 `F.poll` 도중 발생한 패닉을
실행기 태스크에서 조용히 언와인드(unwind)하는 대신 포착하여
`Result.Err(IntrinsicPanicInfo)`로 변환합니다:

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **대기 중 재시도 가능:** `Poll.Pending`은 완료 플래그를 초기화하므로 후속 폴링이 내부 Future를 정상적으로 구동합니다.
- **원샷 완료:** `Poll.Ready(Result.Ok(value))`와 포착된 패닉(`Poll.Ready(Result.Err(info))`) 모두 펜스를 완료시킵니다. 완료 후 다시 폴링하면 `"PanicFence polled after completion"`으로 패닉합니다.
- **제자리 소유권:** 펜스가 자체적으로 드롭될 때까지 `inner`를 살아 있게 유지하므로, 준비된 값이 `inner`나 호출자의 컨텍스트를 차용할 수 있습니다.
- **명시적 `Future` 경계:** 명시적 `Future` 값을 전달하십시오. 일반 즉시 실행 `async fn` 호출은 호출 시점에 실행되므로 호출 지점 경계가 필요합니다. `panic_safe`는 실행기 인프라 전체를 일괄 감싸기보다 요청별 또는 연결별 핸들러 경계에 사용하십시오.

---

## 런타임 진단 (`core.async.diagnostics`) {#runtime-diagnostics-core-async-diagnostics}

변경 표면이나 컨티뉴에이션(continuation) 탈출이 없는 비동기 태스크 상태의
읽기 전용 내부 검사 스냅샷입니다(`core.mem.diagnostics` 및 `core.diagnostics`의
짝 모듈):

### `TaskLifecycleState` {#tasklifecyclestate}

`Display`(소문자 `"pending"`..`"failed"`), `Debug`, `PartialEq`, `Eq`를
구현합니다:

| 배리언트 | 종단 여부 | 의미 |
|---|---|---|
| `Pending` | 아니오 | 스폰되었지만 아직 폴링되지 않았습니다. |
| `Running` | 아니오 | 현재 실행기에서 실행 중입니다. |
| `Parked` | 아니오 | `Poll.Pending`을 반환하고 `Waker`를 대기 중입니다. |
| `Completed` | 예 | 값과 함께 정상적으로 종료되었습니다. |
| `Cancelled` | 예 | 값을 생성하기 전에 명시적으로 취소되었습니다. |
| `Failed` | 예 | 실행 중 패닉이 발생했습니다(`last_error`에 메시지 저장). |

### `TaskInfo` {#taskinfo}

`Display`(단일 줄 로그 요약) 및 `Debug`(다중 줄 사후 덤프)를 구현합니다:

| 멤버 | 시그니처 / 타입 | 설명 |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | 태스크 스냅샷을 생성합니다. |
| `id` | `fn id(&self) -> &TaskId` | 안정적인 태스크 식별자입니다. |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `Completed`, `Cancelled`, `Failed`인 경우 `true`입니다. |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | `id`, `state`, `name`, `poll_count` 및 선택적 `last_error`를 포함하는 공백 2칸 들여쓰기 패닉 컨텍스트 블록입니다. |

---

## 참고 항목 {#see-also}

- **[sync](/ko/docs/stdlib/sync)** — 비동기 코드에서 사용하는 원자적 연산, 뮤텍스, 조건 변수.
- **[runtime](/ko/docs/stdlib/runtime)** — `ExecutionEnv`, 감독(supervision).
- **[time](/ko/docs/stdlib/time)** — `Duration`, `Instant`, 시간 인트린직.
- **[언어 → 비동기 및 동시성](/ko/docs/language/async-concurrency)** — 표면 구문(`async fn`, `.await`, `spawn`, `nursery`, `select`).
- **[아키텍처 → 런타임 계층](/ko/docs/architecture/runtime-tiers)** — 실행기 내부 구조.