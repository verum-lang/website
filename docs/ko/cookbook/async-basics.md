---
title: "Async / await 기초"
description: "즉시 실행(eager) 비동기 호출, 명시적 퓨처, 스폰된 태스크, 그리고 완료 처리를 올바르게 다루는 방법입니다."
locale: "ko"
canonicalId: "cookbook/async-basics"
canonicalSha256: "bf631415de345f69"
slug: "/ko/docs/cookbook/async-basics"
---

# Async / await 기초 {#async-await-basics}

현재 구현에는 `async fn` 호출, `Future`를 구현하는 명시적 값, 그리고 `spawn`으로 생성된 태스크 각각에 대해 서로 다른 완료 경로가 존재합니다. 이들을 조합할 때는 아래의 제한 사항을 유의해야 합니다. 문법에 대해서는 [비동기와 동시성](/ko/docs/language/async-concurrency)을 참조하십시오.

## `async fn` {#an-async-fn}

**현재 구현의 제한 사항:** `async fn`을 호출하면 본문이 즉시(eagerly) 실행되고 그 결과를 반환합니다. 로어링(lowering)은 `.await`가 호출될 때까지 시작을 기다리는 지연된 퓨처를 생성하지 않습니다. `async` 수정자는 함수 내부에서 await 지점을 허용할 뿐, 호출의 부수 효과를 지연시키지 않습니다.

`spawn` 블록은 연산을 자식 태스크에 배치합니다. 키워드의 태스크 핸들을 await하면 해당 태스크의 결과를 가져옵니다:

```verum
async fn double(value: Int) -> Int {
    print("double ran");
    value * 2
}

fn main() {
    print("before call");
    let value: Int = double(21);
    print("after call");
    assert(value == 42);

    let handle = spawn { double(3).await };
    let completed = handle.await;
    assert(completed == 6);
    print("async-basics: ok");
}
```

예상 출력:

```text
before call
double ran
after call
double ran
async-basics: ok
```

첫 번째 `double` 호출은 `after call`이 출력되기 전에 실행됩니다. 두 번째 호출은 스폰된 블록 내부에서 실행됩니다. 직접적인 비동기 호출에 대한 `.await`는 즉시 계산된 값 주변의 양보 지점(yield point)이며, 키워드 핸들에 대한 `.await`는 자식 태스크를 대기합니다. 자세한 내용은 [비동기 호출 의미론](/ko/docs/language/async-concurrency#async-functions) 및 [키워드 await 핸들러](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/async_nursery.rs)를 참조하십시오.

## 명시적 퓨처 구동하기 {#driving-an-explicit-future}

명시적 퓨처는 `core.async.future.Future`를 구현합니다. 그 `poll` 메서드는 작업이 남아 있는 동안 `Poll.Pending`을 반환하고 완료되면 `Poll.Ready(output)`을 반환합니다. `.await`는 연관 타입 `Output`을 산출하며, 그 출력 자체가 `Result`일 수 있습니다.

이는 즉시 실행 비동기 호출의 결과를 변수에 대입하는 것과는 다릅니다. `Future` 프로토콜 주석을 추가하더라도 즉시 실행 `async fn` 호출이 지연되지는 않습니다.

`block_on`(`core.async.executor.block_on`)은 명시적 퓨처를 위한 실행기(executor) API입니다. 실행기가 이전의 부수 효과를 대신 실행해 줄 것이라 기대하며 이미 계산된 비동기 결과를 전달하지 마십시오. 이 경로를 선택하기 전에 [실행기 제한 사항](/ko/docs/stdlib/async#localexecutor)을 확인하십시오. `block_on`과 명시적 실행기 API는 위의 키워드 예제와 동일한 수준의 검증된 커버리지를 갖추고 있지 않습니다.

## 태스크 결과와 조인 오류 {#task-results-and-join-errors}

현재 구현은 두 가지 서로 다른 완료 경로를 제공합니다:

| await 대상 값 | 완료 값 |
|---|---|
| `spawn` 키워드로부터 추론된 핸들 | 현재 키워드 경로에서는 태스크 본문의 결과 `T`입니다. 본문이 `Result<T, E>`를 반환하면 그 결과를 그대로 받습니다. |
| 선언된 `Future` 구현을 통한 라이브러리 `core.async.task.JoinHandle<T>` | `Result<T, JoinError>`입니다. `T`가 이미 `Result<Value, WorkError>`라면 완료 값은 두 겹의 `Result` 계층을 가집니다. |

라이브러리 `core.async.task.spawn(future)`는 전달된 `Future + Send` 값을 활성 `AsyncRuntime`(`current_runtime()`)에 스케줄링하고 `JoinHandle<F.Output>`을 반환합니다. 활성 `AsyncRuntime` 바깥에서 `core.async.task.spawn`을 호출하면 명시적으로 패닉이 발생합니다. 반면, 위 실행 예제는 `spawn { ... }` 키워드를 사용하며, 이는 컴파일러의 키워드 태스크 경로에서 실행되어 `T`를 직접 반환합니다.

라이브러리 `JoinHandle<T>` 계약에서는 `Result.Ok(Result.Ok(value))`가 애플리케이션 성공, `Result.Ok(Result.Err(error))`가 애플리케이션 거부, `Result.Err(JoinError.Cancelled)` 또는 `Result.Err(JoinError.Panicked)`가 조인 실패입니다. 두 `JoinError` 배리언트에는 페이로드가 없습니다. 취소 메서드는 `cancel()`입니다.

**알려진 제한 사항:** 키워드 태스크 표현과 라이브러리 `JoinHandle<T>` 레코드는 상호 호환되지 않습니다. 명시적 주석, 레코드 필드, 임포트된 제네릭 래퍼는 서로 다른 검사 또는 await 경로를 선택할 수 있습니다. 취소 기능이나 추가 오류 계층을 얻기 위해 키워드 태스크에 라이브러리 핸들 주석을 달지 마십시오. 특히 라이브러리에 `JoinError` 배리언트가 선언되어 있다는 이유만으로 키워드 태스크 실패가 `JoinError`로 전달된다고 보장되지 않습니다. 이 차이는 [타입 검사기 await 규칙](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/expr.rs), [await 로어링](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/expressions.rs), [라이브러리 태스크 구현](https://github.com/verum-lang/verum/blob/main/core/async/task.vr)에서 확인할 수 있습니다.

키워드 핸들은 `let mut pending = List.new()`로 초기화한 것과 같은 추론된 리스트에 모을 수 있습니다. 컬렉션에 관련 없는 라이브러리 레코드 타입을 주석으로 다는 대신 추론된 핸들 타입을 그대로 유지하십시오.

태스크 결과를 수집할 때는 각 핸들을 한 번만 소비하십시오. 데이터를 커밋하기 전에 모든 자식 태스크가 완료되어야 하는 연산이라면, 나머지 자식들을 조인하는 동안 실패를 보관해 둔 뒤 커밋 여부를 결정하십시오. 첫 번째 애플리케이션 오류에서 즉시 반환하면 형제 태스크들이 완료되었음을 보장할 수 없습니다. 성공 사례만 테스트하는 예제는 패닉이나 취소 시의 정리 동작을 입증하지 못하므로, 실제로 배포하는 실행 모드에서 해당 경로를 검증하십시오.

## 타임아웃과 취소 {#timeouts-and-cancellation}

인자는 함수가 전달받기 전에 평가됩니다. 즉시 실행 비동기 호출을 `timeout`, `join` 또는 다른 퓨처 콤비네이터에 전달하더라도 그 호출이 지연 실행(lazy)으로 바뀌지 않습니다. 경계가 연산 전체를 감싸야 할 때는 명시적 퓨처나 API가 문서화한 지연 연산 형식을 사용하십시오. 지연된 블로킹 호출이라 하더라도 타임아웃이 작업을 중단시키려면 인터럽트 메커니즘이나 협력적 폴링(cooperative polling)이 필요합니다.

`.await`는 보편적인 취소 검사 지점이 아닙니다. 취소와 정리 동작은 연산, 실행기, 백엔드에 따라 달라집니다. 블로킹 작업은 임계 영역(critical section) 바깥에 두고, 관련 없는 I/O를 기다리는 동안 락을 점유하지 마십시오. [취소 API](/ko/docs/stdlib/async#cancellation)와 [가드 수명 제한 사항](/ko/docs/language/async-concurrency#mutex-rwlock)을 참조하십시오.

## 버려진 결과 {#discarded-results}

즉시 실행 비동기 호출의 결과를 버려도 그 본문은 실행됩니다. 명시적 퓨처를 버리면 그 `poll` 구현이 구동되지 않으며, 태스크 핸들을 버린다고 해서 자식 태스크가 완료되었음이 보장되지는 않습니다. 애플리케이션 결과를 적절히 처리하고, 연산의 완료 요구 사항이 충족될 때까지 해당 퓨처나 태스크 핸들을 유지하십시오.

## 참고 {#see-also}

- [비동기와 동시성](/ko/docs/language/async-concurrency) — 문법과 실행 경계.
- [`core.async`](/ko/docs/stdlib/async) — API 시그니처와 백엔드 제한 사항.
- [너서리(Nursery)](/ko/docs/cookbook/nursery) — 태스크 스코프.
- [채널](/ko/docs/cookbook/channels) — 태스크 간 통신.
- [제너레이터](/ko/docs/cookbook/generators) — `fn*` 및 `async fn*`.
