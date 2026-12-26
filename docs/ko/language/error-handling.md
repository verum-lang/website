---
sidebar_position: 16
title: 오류 처리
description: "Verum 문서: 오류 처리."
locale: "ko"
canonicalId: "language/error-handling"
canonicalSha256: "319eef3518946566"
slug: "/ko/docs/language/error-handling"
---

# 오류 처리 {#error-handling}

Verum은 오류에 대해 5단계 방어 체계를 갖추고 있습니다:

1. **타입으로 예방** — 정제 타입(refinement type)은 전체 오류 범주를 아예 표현 불가능하게 만듭니다.
2. **정적 검증** — SMT가 런타임 이전에 의무를 증명합니다.
3. **명시적 처리** — `Result<T, E>`와 `Maybe<T>`는 값으로 다뤄집니다.
4. **결함 허용(Fault tolerance)** — 감시(supervision), 재시작, 서킷 브레이커를 제공합니다.
5. **패닉 격리** — `panic`은 최후의 수단이며 격리됩니다.

## `Result<T, E>` {#result}

표준 오류 타입입니다:

```verum
type Result<T, E> is
    | Ok(T)
    | Err(E);
```

### `?`로 전파하기 {#propagating-with}

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;    // Err일 경우 조기 반환
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

`?`는 `Result.Ok` 또는 `Maybe.Some`을 언래핑합니다. 같은 호출 가능 객체(callable) 내의 `try` 블록 바깥에서는 실패 시 가장 가까운 바깥쪽 함수나 클로저에서 조기 반환합니다. 해당 반환 타입이 `FromResidual` 변환을 선택합니다. 레코드 필드, 함수 인자 또는 타입 어노테이션이 붙은 지역 변수가 표현식에 기대 타입을 제공할 수는 있지만, 이 반환 경계를 바꾸지는 않습니다.

`F: fn(Int) -> Result<Int, E>` 같은 콜백 바운드는 선택된 호출에서 클로저의 오류 타입 `E`를 제공합니다. 중첩된 콜백은 자체 결과 타입을 통해 `?`를 전파합니다.

이름이 있는 제네릭 함수도 복구 연산을 제공할 수 있습니다. `value: Result<T, ParseError>`가 주어졌을 때 `recover<X>(ParseError) -> Result<X, FrameError>`를 `value.or_else(recover)`에 전달하면 `X = T`가 선택되어 `Result<T, FrameError>`가 생성됩니다. 이름이 있는 함수의 각 타입 매개변수는 호출에서 결정되어야 합니다.

피연산자와 반환 타입이 서로 다른 오류 타입을 사용하는 경우, `Result<_, F>`는 `E: From<F>` 바운드와 함께 `E.from(error)`를 통해 `Result<_, E>`로 전파됩니다. `Maybe.None`을 `Result`로 전파하려면 `E: Default`가 필요하며 `Result.Err(E.default())`를 반환합니다. 반대로 `Result.Err`를 `Maybe`로 전파하면 `Maybe.None`을 반환하고 오류를 버립니다. 값이 없을 때 특정 오류가 필요하다면 `?` 앞에 `ok_or` 또는 `ok_or_else`를 사용하세요.

`Try` 및 `FromResidual` 계약에 대해서는 [표준 라이브러리 변환 표](/ko/docs/stdlib/base#controlflow-and-try)를 참조하세요.

### 결과 수집 및 분할 {#collecting-and-partitioning-results}

`collect_results`는 성공한 값들을 순서대로 반환하며 오류를 만나는 즉시 중단합니다. `partition_results`는 전체 입력을 소비하고 두 출력 리스트 각각에서 원래 순서를 유지합니다.

```verum
mount core.base.iterator.IntoIterator;
mount core.base.result.{Result, collect_results, partition_results};
mount core.collections.list.List;

fn main() {
    let batch: List<Result<Int, Text>> = [Result.Ok(1), Result.Err("late")];
    match collect_results(batch.into_iter()) {
        Result.Err(message) => assert(message == "late"),
        Result.Ok(_) => panic("expected an error"),
    }

    let items: List<Result<Int, Text>> = [Result.Ok(3), Result.Err("bad"), Result.Ok(5)];
    let (values, errors) = partition_results(items.into_iter());
    assert(values.len() == 2 && values[0] == 3 && values[1] == 5);
    assert(errors.len() == 1 && errors[0] == "bad");
}
```

사용자 정의 지연(lazy) 소스는 `core.base.iterator.ConsumingIterator`를 구현합니다. `Item`을 `Result<T, E>`로 선언하세요. `into_next(self) -> Maybe<(Self.Item, Self)>` 호출은 각각 현재 커서를 소비합니다. 항목이 있으면 `Maybe.Some((item, next_cursor))`를 반환하고 끝에서는 `Maybe.None`을 반환합니다. 이를 통해 수집기(collector)가 커서의 나머지 부분을 전진시키거나 드롭하는 동안 각 항목을 보존할 수 있습니다. 반환된 참조는 소비된 커서보다 오래 살아남는 피참조체(referent)를 가져야 합니다. 선택적 메서드인 `remaining_lower_bound`는 용량 힌트를 제공하며 기본값은 0입니다.

## `throws` {#throws}

일부 함수는 타입이 지정된 오류 경계를 선언합니다:

```verum
fn parse_addr(s: Text) throws(ParseError | DnsError) -> Addr {
    let text_addr = validate_syntax(s)?;   // ParseError를 던질 수 있음
    resolve(text_addr)?                    // DnsError를 던질 수 있음
}
```

- `throws(E)`는 던져질 수 있는 의도된 오류 타입들을 선언합니다. 현재 `try/recover` 바깥에서 `throws` 선언이 누락되었거나 호환되지 않는 `throw`는 경고를 발생시킵니다. 이 어노테이션은 모든 실패가 처리되었음을 보장하지는 않습니다.
- `throw ErrorValue`는 오류를 생성하여 전파합니다.
- 여러 오류 타입은 `throws(A | B | C)`로 작성하며, 컴파일러가 합 타입을 합성합니다.

## `try` / `recover` / `finally` {#try-recover-finally}

구조화된 오류 처리입니다:

```verum
try {
    risky_op()
} recover {
    Error.NotFound     => default_value(),
    Error.Timeout      => retry_op()?,
} finally {
    cleanup();
}
```

- `try` — 예외를 던질 수 있는 블록입니다.
- `recover` — 오류에 대한 패턴 매칭입니다.
- `finally` — 항상 실행됩니다(성공, 실패 또는 조기 반환 모두 포함).

클로저 스타일 변형도 지원합니다:

```verum
try { risky_op() } recover |e| {
    log_error(&e);
    default_value()
}
```

각 복구 핸들러는 자신의 패턴 바인딩을 소유합니다. 바인딩은 해당 핸들러의 가드와 본문에서 사용할 수 있으며, 형제 핸들러나 `recover` 이후에서는 사용할 수 없습니다. 주변 표현식의 타입이 추론되든 어노테이션으로 지정되든 가드는 반드시 `Bool` 타입이어야 합니다. 핸들러는 바깥쪽 바인딩을 가릴(shadow) 수 있으며, 핸들러가 종료된 후에도 바깥쪽 바인딩을 교체하지 않습니다.

예외가 스코프를 벗어날 때 정리(cleanup)는 바깥쪽 핸들러가 예외를 받기 전에 살아 있는 소유자(owner)들을 해제합니다. 일반적인 스코프 종료 중 동기식 `Drop.drop` 소멸자가 명시적 `throw`를 발생시키면 — 스칼라 값이든, `Heap<T>` 드롭 및 튜플 형제 드롭을 포함해 한 번 소유된 레코드든 관계없이 — 던져진 값은 소스 컴파일과 와이어 VBC(Verum 바이트코드) 이미지 양쪽 모두에서 `try ... recover`에 걸쳐 보존되며, `panic(...)`이 발생시키는 런타임 `PanicInfo` 패킷과는 구별됩니다. `throw`로 이전된 이름 있는 소유 지역 변수와 `recover`가 캡처한 소유 바인딩은 각각 정확히 한 번 깔끔하게 드롭됩니다. 이미 이전 예외가 스택 풀기(unwinding) 중인 상태에서 `Drop` 메서드가 예외를 발생시키면, 런타임은 보조 실패를 표준 오류(stderr)에 보고하고 정리를 계속한 뒤 원래 예외를 `recover`로 전달합니다.

### 중첩된 호출 가능 객체와 복구 {#nested-callables-and-recovery}

`try` 블록 내부에서 `?`는 실패를 해당 호출 가능 객체(callable) 내의 복구 핸들러로 라우팅합니다. 중첩된 함수나 클로저는 자체 복구 스코프를 가집니다. 바깥쪽 `try` 내부에서 클로저를 선언하더라도 바깥쪽 `recover`가 클로저 자체의 `?`를 처리하지는 않습니다. 지역 `try`가 없으면 `Result`를 반환하는 클로저는 호출자에게 오류를 반환하며, 이는 주변 `try`가 이미 끝난 뒤에 호출되는 경우에도 마찬가지입니다.

클로저 내부의 `try`는 실패를 지역적으로 처리합니다. 주변 호출 가능 객체는 후속 표현식을 위해 자체 핸들러를 유지합니다. 호출자가 자신의 `try` 내부에서 클로저가 반환한 `Result`에 `?`를 적용하면, 그 별도의 전파는 호출자의 복구 핸들러를 사용합니다.

## 정제 타입으로 오류 방지하기 {#preventing-errors-with-refinements}

정제 타입(refinement type)은 전체 오류 범주를 도달 불가능하게 만듭니다:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

`b`가 0일 수 없으므로 `Err(DivByZero)` 경우가 존재하지 않습니다 — 0일 가능성이 있는 `b`로 `divide`를 호출하는 것은 타입 오류입니다.

## 감시(Supervision) {#supervision}

오래 실행되는 동시성 시스템에서 `SupervisorHandle`(`core.runtime.supervisor`의 `Supervisor` 프로토콜을 구현함)은 `SupervisionStrategy`에 따라 실패한 자식 태스크를 감시하고 재시작합니다:

```verum
mount core.runtime.supervisor.{
    ChildSpec,
    SupervisorConfig,
    SupervisorError,
    SupervisorHandle,
};

async fn start_workers() -> Result<SupervisorHandle, SupervisorError> {
    let sup = SupervisorHandle.new(SupervisorConfig.one_for_one("workers"));
    sup.supervise(worker_loop, ChildSpec.permanent("worker")).await?;
    Result.Ok(sup)
}
```

`supervise`는 감시자가 매 재시작마다 새로운 퓨처를 생성할 수 있도록 퓨처 팩토리(`fn() -> F`)를 받으며, 이는 `SupervisorRestartStrategy`(`Permanent`, `Transient`, 또는 `Temporary`)로 구성된 `ChildSpec`과 함께 사용됩니다. 감시자와 감시 중인 모든 자식 태스크를 깔끔하게 중지하려면 `sup.shutdown().await`를 호출하세요.

감시 전략(`SupervisionStrategy`):
- `OneForOne` — 실패한 자식만 재시작하고, 형제 태스크들은 계속 실행합니다.
- `OneForAll` — 실패한 자식과 모든 형제 태스크를 재시작합니다.
- `RestForOne` — 실패한 자식과 그 이후에 시작된 모든 자식 태스크를 재시작합니다.

## 서킷 브레이커 {#circuit-breakers}

불안정한 다운스트림 의존성을 위한 기능입니다:

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
    failure_threshold:   5,
    reset_timeout_ms:    30_000,
    half_open_max_calls: 1,
});

// 브레이커는 클로저를 직접 감싸지 않습니다 — 호출 전에 준비 상태를 확인하세요.
// 호출이 허용되는지 답하고 호출 결과를 보고받습니다.
async fn call_remote() -> Result<Data, Error> {
    if !breaker.is_call_allowed() {
        return Result.Err(Error.CircuitOpen);
    }
    match remote_api.fetch().await {
        Result.Ok(d)  => { breaker.record_success(); Result.Ok(d) }
        Result.Err(e) => { breaker.record_failure(); Result.Err(e) }
    }
}
```

`CircuitBreaker.with_defaults()`는 위 값들과 동일한 설정으로 생성합니다. `failure_threshold`만큼 연속 실패하면 브레이커가 열립니다. `is_call_allowed`는 `reset_timeout_ms`가 경과할 때까지 `false`를 반환한 뒤, 다시 닫히기 전에 `half_open_max_calls`만큼의 프로브(probe) 호출을 허용합니다.

판단과 보고를 분리한 것은 의도적입니다. 브레이커는 퓨처를 소유하지 않으므로 비동기 호출, 블로킹 호출, 또는 직접 횟수를 세는 배치 작업 모두에서 동일하게 동작합니다.

## 재시도 {#retries}

정책을 가변 참조로 전달하고, 시도당 하나의 퓨처를 생성하는 함수를 제공합니다. 해당 퓨처는 그 시도의 값 또는 오류를 반환합니다.

```verum
mount core.async.future.{ready, ReadyFuture};
mount core.base.result.Result;
mount core.runtime.recovery.{execute_with_retry, RecoveryRetryPolicy};

fn read_value() -> ReadyFuture<Result<Int, Text>> {
    ready(Result.Ok(73))
}

async fn read_with_retry(policy: &mut RecoveryRetryPolicy) -> Result<Int, Text> {
    execute_with_retry(policy, read_value).await
}
```

## `panic`과 `assert` {#panic-and-assert}

```verum
assert(x > 0);
assert_eq(left, right);
panic("invariant violated");
```

- `assert(cond)`는 `cond`가 거짓이면 패닉을 일으킵니다(또는 `@cfg(release)` + `@verify(static)` 증명을 사용한 릴리스 빌드에서는 제거됩니다).
- `panic(msg)`는 현재 태스크의 스택을 풉니다. 감시(supervised) 컨텍스트에서는 감시자(supervisor)가 대응 방식을 결정합니다. 감시자 바깥에서는 `panic`이 프로세스를 중단합니다.

`unreachable()`과 `todo()`는 관례적인 의미를 갖는 패닉입니다.

## 제어 흐름에 패닉을 사용하지 마세요 {#don-t-use-panic-for-control-flow}

패닉은 "절대 일어나서는 안 되는 일"을 위한 것입니다. "성공하지 않을 수도 있는 일"에는 `Result` / `Maybe`를 사용하세요.

## 오류와 `Drop` {#errors-and-drop}

API 설계에서 `Drop.drop`은 실패하지 않는 정리(infallible cleanup)로 취급하세요. 일반적인 동기식 드롭 중 명시적으로 발생한 `throw`는 바깥쪽 `recover` 핸들러로 전파되지만(그리고 스택 풀기 중 발생한 보조 소멸자 실패는 원래 예외를 주 예외로 유지하면서 표준 오류에 보고됨), 정당하게 실패할 수 있는 정리 작업은 호출자가 오류를 명시적으로 처리할 수 있도록 `Result`를 반환하는 실패 가능한 `close()` 메서드로 노출해야 합니다.

## 실전 예제 — 다섯 계층 조합하기 {#worked-example-composing-the-five-layers}

불안정한 원격 서비스를 위한 회복 탄력적 클라이언트는 올바른 순서로 모든 계층을 거칩니다:

```verum
type Error is
    | InvalidInput(Text)
    | Upstream { status: Int, body: Text }
    | CircuitOpen
    | Exhausted;

type NonEmpty<T> is List<T> { self.len() > 0 };

async fn push_all(events: NonEmpty<Event>) -> Result<(), Error>
    using [Http, Logger]
{
    let mut breaker = CircuitBreaker.new(CircuitBreakerConfig {
        failure_threshold: 3, reset_timeout_ms: 10_000,
        half_open_max_calls: 1,
    });

    for ev in events.iter() {
        // 재시도는 `retry` 객체의 메서드가 아니라 설정을 받는 자유(free) 함수입니다:
        // `core.async.spawn_with`의 `execute_with_retry_config(f, config)`.
        // `max_retries` 이후에 반환되므로 소진(EXHAUSTION) 자체가 `Err`입니다 —
        // 물어볼 `retry.exhausted()` 술어는 없으며 재시도는 내부에서 일어납니다.
        if !breaker.is_call_allowed() {
            return Result.Err(Error.CircuitOpen);
        }
        let outcome = execute_with_retry_config(
            || post_event(ev),
            RetryConfig.default(),
        );
        if outcome.is_ok() { breaker.record_success(); }
        else               { breaker.record_failure(); }

        match outcome {
            Result.Ok(_)  => Logger.info(&f"sent {ev.id}"),
            Result.Err(_) => return Result.Err(Error.Exhausted),
        }
    }
    Result.Ok(())
}
```

계층별 동작:

1. **예방(Prevent)** — `events: NonEmpty<Event>`가 호출 경계에서 빈 배치(empty-batch) 엣지 케이스를 제거합니다.
2. **검증(Verify)** — 재시도 예산이 `RetryConfig`에 담겨 있어 컴파일러는 해당 분기가 재시도 예산을 모두 소진한 뒤에만 도달 가능함을 압니다.
3. **처리(Handle)** — `Result`가 전체 흐름에 전달되며, 서킷 열림 신호를 가릴 수 있는 `?` 단축 전파를 쓰지 않습니다.
4. **허용(Tolerate)** — `CircuitBreaker`와 `RetryConfig`가 조합되며, 이 함수 위의 감시자(supervisor)는 패닉 시 함수를 재시작합니다.
5. **격리(Contain)** — 어디에도 `panic`이 없으며, 호출자는 항상 타입이 지정된 `Error`를 받습니다.

이 함수를 감싸는 감시 트리(supervision tree) 연결에 대해서는 **[쿡북 → 회복 탄력성](/ko/docs/cookbook/resilience)**을 참조하세요.

## 참고 {#see-also}

- **[함수](/ko/docs/language/functions)** — `throws`, `ensures`, `requires`.
- **[표준 라이브러리 → base](/ko/docs/stdlib/base)** — `Result`, `Maybe`, 오류 타입.
- **[검증 → 계약](/ko/docs/verification/contracts)** — 계약이 어떻게 오류를 컴파일 타임 의무로 바꾸는지 설명합니다.
- **[쿡북 → 회복 탄력성](/ko/docs/cookbook/resilience)** — 전체 파이프라인에서의 재시도 + 서킷 브레이커 + 감시(supervision).
- **[비동기 및 동시성](/ko/docs/language/async-concurrency)** — 구조화된 동시성과 취소가 오류 흐름과 상호작용하는 방식을 다룹니다.
