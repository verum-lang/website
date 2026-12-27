---
sidebar_position: 15
title: 비동기 및 동시성
description: "Verum 문서: 비동기 및 동시성."
locale: "ko"
canonicalId: "language/async-concurrency"
canonicalSha256: "b899641aafa9e83f"
slug: "/ko/docs/language/async-concurrency"
---

# 비동기 및 동시성 {#async-and-concurrency}

Verum은 `async` / `.await` 문법, 명시적 퓨처(future), 스폰(spawn)된 태스크, 그리고
구조적 동시성(structured concurrency)을 제공합니다. 이를 올바르게 조합하려면
이미 실행이 완료된 연산과 아직 폴링(polling)이 필요한 값을 구분해야 합니다.

## `async` 함수 {#async-functions}

```verum
async fn answer() -> Int { 7 }
```

`async fn`을 호출하면 본문이 즉시(eagerly) 실행되고 선언된 결과를 반환합니다.
이것이 인터프리터와 네이티브 로어링(native lowering)에서의 언어 호출 모델입니다.
`async` 표식은 그 결과를 퓨처로 감싸지 않으며, 직접 호출에 `.await`를 붙여도
이미 수행된 작업이 지연되지 않습니다.

`async { … }` 블록도 동일한 즉시 실행 규칙을 따릅니다. 블록은 즉시 실행되며
본문 결과의 타입을 가집니다. 감싸는 함수를 비동기 컨텍스트로 만들지 않고도 블록
내부에서 `.await`를 사용할 수 있습니다. 블록이 반환하는 참조는 일반적인 차용(borrowing)
및 수명 제약을 그대로 유지하며, `async`는 지역 값의 수명을 연장하지 않습니다.
작업이 별도의 태스크에 속해야 한다면 `spawn { … }`을 사용하십시오.

명시적 퓨처와 스폰된 태스크는 별도의 완료 메커니즘을 가집니다. 스케줄링, 취소,
티어 간 제약은 아래에서 설명하며, 즉시 호출 법칙이 해당 메커니즘의 완전성을
보장하는 것은 아닙니다.

```verum
async fn answer() -> Int { 7 }
fn takes_int(value: Int) -> Int { value }

fn main() {
    // 즉시 호출이 Int를 직접 공급합니다.
    print(takes_int(answer()));
}
```

이 동작은 타임아웃, 취소 경계 또는 패닉 핸들러에 작업을 전달할 때 중요합니다.
수신 함수가 실행되기 전에 인자가 먼저 평가되기 때문입니다. 이미 계산된 `Result`를
전달받은 래퍼는 그 결과를 생성한 작업을 중단하거나 포착할 수 없습니다. 경계가
연산 자체를 감싸야 한다면 API의 지연 연산 형태(클로저 또는 명시적 퓨처)를
사용하십시오. 호출을 지연시키는 것은 타임아웃을 위한 첫 번째 요건일 뿐입니다.
블로킹 클로저는 반환될 때까지 스레드를 계속 점유할 수 있습니다. 연산과 타임아웃
API는 협력적 폴링(cooperative polling)이나 다른 명시적 중단 메커니즘을
지원해야 합니다.

## `.await` {#await}

`.await`에는 세 가지 구별되는 경우가 있습니다:

| 대기 대상 표현식 | 완료를 구동하는 주체 |
|---|---|
| `Future`를 구현하는 명시적 값 | `poll` 메서드가 `Poll.Pending` 또는 `Poll.Ready(value)`를 반환하며, `.await`는 선언된 `Output`을 산출합니다. |
| `spawn` 키워드에서 추론된 핸들 | 스폰된 태스크의 완료. 본문의 결과를 산출합니다. |
| 직접 `async fn` 호출 | 즉시 계산된 결과. 호출 자체는 퓨처를 생성하지 않습니다. |

명시적 프로토콜은 `core.async.future`에 선언되어 있습니다. `Output`은 연관
타입(associated type)이므로 퓨처는 스칼라, 레코드 또는 `Result<T, E>`를 산출할
수 있습니다. `Poll.Ready(Result.Err(error))`는 퓨처가 오류와 함께 완료되었음을
의미하며, `Poll.Pending`과는 구별됩니다.

`WriteFuture<TcpStream>`이 `IoResult<Int>`를 산출하는 것처럼 `Output`이 제네릭
또는 이름이 바뀐 타입 별칭을 통해 확장되는 소유(owned) 아카이브 퓨처는 `.await`에서
소유 출력 레이아웃을 직접 해석합니다. 반면 일시 중단이나 반환 경계를 넘어 차용된
참조를 운반하는 퓨처는 대여 검사(loan checking, `E312`)에 의해 거부됩니다.

**알려진 제한 사항:** 검증된 소유 래퍼 외부의 임의 중첩 제네릭 퓨처 출력과
사용자 정의 연관 타입 조합은 애플리케이션이 사용하는 실행 모드에서 검증이 필요합니다.

## `spawn` {#spawn}

```verum
let handle = spawn { 7 };
let result = handle.await;
```

`spawn`은 태스크 핸들을 생성합니다. 연산 자체가 자식 태스크 내부에서 실행되어야
할 때는 블록을 사용하십시오:

```verum
let handle = spawn { fetch(url).await };
```

핸들 완료와 명시적 `Future.poll`은 직접 `async fn` 호출의 즉시 로어링과는
별개의 메커니즘입니다.

라이브러리 `core.async.task.JoinHandle<T>`는 `Future.Output`을
`Result<T, JoinError>`로 선언합니다. `spawn` 키워드의 태스크 표현과 이 라이브러리
레코드는 하나의 검사된 완료 경로를 공유하지 않습니다. 추론된 키워드 핸들은 `T`를
직접 산출할 수 있습니다. 라이브러리 타입 주석을 붙인다고 해서 취소 지원이
확립되거나 join-error 계층이 삽입되지는 않습니다. 특히 `T` 자체가 `Result`인 경우의
구분은 [태스크 결과 경계](/ko/docs/cookbook/async-basics#task-results-and-join-errors)를
참고하십시오.

**알려진 제한 사항:** 동일한 핸들을 두 번 `await`하는 코드는 현재 허용됩니다.
검사기가 단일 소비자(single-consumer) 핸들 규율을 강제할 것이라고 의존하지 마십시오.
태스크 결과를 수집할 때는 핸들을 값으로 소비하십시오.

### 컨텍스트 전달 {#context-forwarding}

기본적으로 스폰된 태스크는 **부모의 컨텍스트 스택을 상속**합니다. 즉, 태스크는
부모가 `spawn`을 호출할 당시 가지고 있던 `Database`, `Logger`, `Http` 및 기타
컨텍스트를 그대로 봅니다.

명시적 전달(explicit forwarding)은 자식으로 전달할 컨텍스트를 지정하며, 나머지는
제외됩니다:

```verum
spawn using [Database, Logger] async { ... }
// ─ 자식은 Database와 Logger만 보며, Http / Clock / ... 등은 보지 않습니다.
```

이는 안전 기능(태스크 경계를 넘어 권한이 유출되는 것을 방지)이자 감사 도구(각
`spawn`이 자식이 사용할 수 있는 항목을 정확히 나열함)로 작동합니다.

## `select` {#select}

`select`는 명시적 `Future` 값이나 `spawn` 키워드가 생성한 핸들을 폴링합니다.
준비(ready)된 분기는 해당 결과를 분기 본문에 전달합니다. 대기(pending) 중인
분기는 다른 분기가 폴링되는 것을 막지 않습니다.

```verum
mount core.async.future.Future;
mount core.async.poll.Poll;
mount core.async.waker.Context;

type Countdown is { remaining: Int, value: Int };
implement Future for Countdown {
    type Output = Int;
    fn poll(&mut self, _context: &mut Context) -> Poll<Int> {
        if self.remaining > 0 {
            self.remaining = self.remaining - 1;
            Poll.Pending
        } else {
            Poll.Ready(self.value)
        }
    }
}

async fn main() {
    let result = select biased {
        first = Countdown { remaining: 2, value: 1 }.await => first,
        second = Countdown { remaining: 0, value: 7 }.await => second,
    };
    assert(result == 7);
    print(result);
}
```

이 예제는 `7`을 출력합니다. 두 번째 분기가 준비될 때 첫 번째 분기는 아직 대기
중이기 때문입니다. 각 피연산자는 `.await`를 사용해야 합니다. 반환된 값 자체가
`Future`를 구현하지 않는 한, 직접 호출한 즉시 실행 `async fn` 결과는 참여할 수
없습니다.

가드(guard)는 선택에 진입할 때 소스 순서대로 한 번 실행됩니다. 가드가 거짓이면
해당 분기의 퓨처는 생성되지 않습니다. 완료된 결과가 자신의 패턴과 일치하지 않으면
해당 분기는 이번 선택에서 영구적으로 비활성화되어 다시 폴링되지 않습니다.
`else` 분기는 활성화된 어떤 분기도 일치하는 준비 결과를 내지 못한 채 한 바퀴
순회(sweep)가 끝나면 실행됩니다. `else` 없이 모든 유효한 분기가 소진되면 오류가
발생합니다.

`biased`를 지정하면 매 순회마다 첫 번째 분기부터 시작합니다. 그렇지 않으면 선택은
무작위 시작 분기를 골라 순환 순서로 분기들을 방문합니다. 무작위 순서는 결정론적
공정성이나 지연 시간 상한을 보장하지 않습니다.

이름이 있는 퓨처와 필드 또는 참조를 통해 접근한 퓨처는 차용(borrowed)됩니다.
수신자(receiver) 교체를 포함하여 `poll`이 가한 변경 사항은 소유자에게 그대로
보입니다. 임시 퓨처는 선택(selection)에 속합니다. 이들의 정리는 선택된 본문
이전에 실행되며, 버려진 준비 결과는 선언된 출력 타입을 사용하여 정리됩니다.
지원되지 않는 소유권 메타데이터는 거부되며, 재귀적 소유 선언 그래프는 이 정리
경로에서 지원되지 않습니다.

**실행 제한 사항:** 드라이버는 대기 순회 사이에 협력적으로 양보(yield)합니다.
준비 알림(readiness notification)을 기다리며 스레드를 대기(park)시키지 않습니다.
블로킹 `poll` 메서드는 드라이버를 차단하며, 영구적으로 대기 상태인 선택은 계속
폴링됩니다. 범용적이고 확장 가능한 비동기 실행을 위해서는 완전한 비동기 상태 머신
로어링과 리액터(reactor) 통합이 필요합니다.

## `nursery` — 구조적 동시성 {#nursery-structured-concurrency}

`nursery`는 본문 안에서 스폰된 태스크의 범위를 제한합니다. 인터프리터에서는 본문의
지역 값을 해제하기 전에 모든 종료 경로에서 자식 태스크를 기다립니다. 여기에는 조기
`return`, 루프 탈출, 예외가 포함됩니다. 자식 내부의 일반 `spawn` 역시 동일한
범위에 속합니다. 중첩된 `nursery`는 자신의 자식을 추적하며 더 이른 마감 시간(deadline)을
상속합니다.

`recover` 매개변수의 타입은 `core.async.nursery.NurseryError`입니다. 다음 예제는
`37`을 반환합니다. 자식이 부모가 검사하는 메시지를 제공합니다.

```verum
mount core.async.nursery.NurseryError;

async fn checked_step() -> Int {
    throw NurseryError.Panic("child 37")
}

public async fn recover_step() -> Int {
    nursery(on_error: wait_all) {
        spawn checked_step();
        0
    } recover |fault| {
        match fault {
            NurseryError.Panic(message) => if message == "child 37" { 37 } else { -1 },
            _ => -2,
        }
    }
}
```

### 옵션 {#options}

| 옵션 | 허용되는 소스 타입 또는 값 | 인터프리터 동작 |
|---|---|---|
| `timeout` | `Duration` 또는 정수 밀리초 | 정수는 밀리초 단위의 단조(monotonic) 마감 시간을 설정합니다. 만료되면 협력적 중단 지점에서 대기 중인 자식들을 중단하고, 자식들이 종료된 후 `NurseryError.Timeout`을 보고합니다. |
| `max_tasks` | `Int` | 설정된 한도를 기록합니다. 인터프리터 스케줄러는 더 많은 태스크를 시작할 수 있습니다. |
| `on_error` | `cancel_all`, `wait_all`, `fail_fast` | 정책을 기록합니다. 본문 끝에서 인터프리터는 실패 후 남은 형제 태스크를 포함하여 자식들을 기다립니다. 기본값은 `cancel_all`입니다. |

### 완료 및 복구 {#completion-and-recovery}

성공적인 `nursery`는 본문의 값을 반환합니다. 자식이 실패하면 부모는
`NurseryError`를 받습니다. `recover` 블록은 본문과 같은 타입의 대체 값을 반환할
수 있습니다. `recover` 블록이 없는 `nursery`는 실패를 전파합니다. 자식에서 탈출한
소스 `throw 37`은 `unhandled exception: 37` 메시지를 가진 `NurseryError.Panic`으로
나타납니다.

타임아웃은 스케줄러가 만료를 관측했을 때 대기 중이던 직접 자식 수와 성공적으로
완료된 자식 수를 기록합니다. 스레드를 차단하거나 중단을 포착(catch)하는 태스크는
대기 시간을 연장할 수 있습니다. 본문에서 발생한 원래 예외는 정리 과정에서도
유지됩니다. `on_cancel` 문법은 인터프리터에서는 사용할 수 없는 외부 스케줄러
취소 지원을 필요로 합니다.

## 제너레이터: `fn*` 및 `async fn*` {#generators-fn-and-async-fn}

Verum은 `async`와 직교하는 일급 언어 기능으로 제너레이터(generator)를
제공합니다. **동기 제너레이터** `fn*`는 이터레이터를 생성하고, **비동기
제너레이터** `async fn*`는 비동기 이터레이터를 생성합니다.

```verum
context Http {
    async fn get_page(base: &Url, cursor: &Maybe<Text>) -> Result<Page, HttpError>;
}

fn* range(n: Int) -> Int {
    for i in 0..n { yield i; }
}

async fn* fetch_pages(base: &Url) -> Page
    using [Http]
{
    let mut cursor: Maybe<Text> = Maybe.None;
    loop {
        let page = Http.get_page(base, &cursor).await?;
        yield page.clone();
        cursor = page.next_cursor;
        if cursor.is_none() { break; }
    }
}
```

### 소비 {#consumption}

```verum
// 동기 제너레이터 → 일반 for 루프:
for i in range(10) { print(i); }

// 비동기 제너레이터 → `for await`:
for await page in fetch_pages(&base) {
    process(&page);
}
```

### 문법 {#grammar}

```ebnf
fn_keyword  = 'fn' , [ '*' ] ;
yield_expr  = 'yield' , expression ;
for_await_loop = 'for' , 'await' , pattern , 'in' , expression
              , { loop_annotation } , block_expr ;
```

- `yield`는 `fn*` 또는 `async fn*` 본문 내부에서만 유효합니다.
- 제너레이터는 `return expr`을 사용할 수 없습니다(중단하려면 인자 없는 `return`만 사용).
- 모든 `yield` 표현식은 호환되는 타입을 생성해야 합니다.

### 제너레이터 대 `cofix` {#generators-vs-cofix}

제너레이터는 *명령형(imperative)* 생산자 형태이고, `cofix`는 *관찰적(observational)*
생산자 형태입니다. 각각 언제 더 나은 선택인지는 [코패턴](/ko/docs/language/copatterns)을
참고하십시오.

## 취소 {#cancellation}

취소는 협력적입니다. 태스크에 취소 표시가 되면 다음 `.await`(또는 취소 검사 지점)가
플래그를 관찰하고 전파합니다. 구조적 동시성 계약에는 정리 작업과 `on_cancel`
핸들러가 포함됩니다. 네이티브 리소스 정리에는 [Mutex / RwLock](#mutex-rwlock)에
설명된 제한 사항이 있으며, 취소 문법만으로는 가드(guard)가 해제되었음을 입증하지
못합니다.

## `join` / `try_join` {#join-tryjoin}

```verum
let (a, b)    = join(fetch(u1), fetch(u2)).await;
let (a, b, c) = join3(fetch(u1), fetch(u2), fetch(u3)).await;
let (a, b)    = try_join(fetch(u1), fetch(u2)).await?;
```

`join`, `join3`, `join4`, `join5`, `join_all`은 모든 퓨처를 기다립니다.
`try_join`, `try_join3`, `try_join_all`은 첫 번째 `Err`에서 즉시 실패합니다.

## 채널 {#channels}

```verum
let (tx, rx) = bounded<Event>(64);

spawn produce(tx);
consume(rx).await
```

생성하는 생성자에 따른 채널 종류는 다음과 같습니다:
- `bounded<T>(n)` / `channel<T>()` — MPSC: 다수의 생산자, 단일 소비자.
  반환 쌍은 `(Sender<T>, Receiver<T>)`이며, `Sender`는 복제(clone) 가능하지만
  `Receiver`는 의도적으로 복제 불가능합니다.
- `broadcast_channel<T>(n)` — 다수의 생산자, 다수의 소비자(모든 수신자가 모든
  메시지를 봄). 반환 쌍은 `(BroadcastSender<T>, BroadcastReceiver<T>)`이며,
  `tx.subscribe()`로 추가 수신자를 발급받습니다.
- `oneshot<T>()` — 단일 송신, 단일 수신:
  `(OneshotSender<T>, OneshotReceiver<T>)`. 발행(publication), 송신자 드롭,
  수신자 폴링, 수신자 드롭이 하나의 상태 잠금 아래에서 동기화되므로 전송된 값은
  불필요한 `RecvError` 없이 최대 한 번 소비됩니다. 어느 쪽 끝단이 드롭되더라도
  대기 중인 웨이버(waker)와 소비되지 않은 값이 즉시 정리되며, 모든 웨이버 콜백과
  드롭은 뮤텍스 가드 밖에서 실행됩니다.

`Channel<T>` 자체는 그 아래에 있는 단순한 유한 링 버퍼입니다. 송신자/수신자 쌍이
아니라 단일 객체가 필요할 때 `Channel.new(capacity)`로 생성하십시오.

`T: Send`일 때 채널은 `Send`-안전합니다.

## Send / Sync {#send-sync}

- `Send` — 이 타입의 값을 스레드 간에 이동할 수 있습니다.
- `Sync` — `&T`를 스레드 간에 공유할 수 있습니다(`&T: Send`와 동등).

둘 다 자동으로 파생(auto-derived)됩니다. 명시적으로 제외하려면 `!Send` / `!Sync`를
사용하십시오.

## 원자적 연산 {#atomics}

```verum
mount core.sync.atomic.{AtomicInt, MemoryOrdering};

let counter = AtomicInt.new(0);
counter.fetch_add(1, MemoryOrdering.SeqCst);
```

`core.sync.atomic`은 명시적 메모리 순서(`Relaxed`, `Acquire`, `Release`, `AcqRel`,
`SeqCst`)와 함께 표준 원자적 타입을 제공합니다.

## Mutex / RwLock {#mutex-rwlock}

`core.sync.mutex.Mutex.lock()`은 **동기적 블로킹** 연산입니다.
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`를 반환하며, 호출 뒤에
`.await`를 붙인다고 해서 비동기가 되지 않습니다. 경합 중인 잠금을 기다리면서
협력적 실행기 스레드를 차단하지 않도록 하십시오.

가드는 `Deref`를 통해 보호된 값에 대한 접근을 제공합니다. 접근과 리소스 수명은
서로 다른 계약입니다. 가드를 통한 읽기가 성공했다고 해서 가드를 드롭할 때
뮤텍스가 잠금 해제된다는 것을 입증하지는 않습니다.

**알려진 제한 사항:** 양쪽 백엔드 모두에서 가드 수명 처리가 불완전합니다.
인터프리터는 가드가 아직 스코프 내에 있는데도 뮤텍스가 잠금 해제되었다고 보고할 수
있습니다. 네이티브 정리에서는 스코프 종료 후에도 잠금이 유지될 수 있습니다. 가드
사용 중의 소유권과 해제 여부를 모두 검증하십시오. 일반적인 네이티브 RAII 및 취소
정리는 확립되어 있지 않습니다. [참조와 리소스 수명](/ko/docs/language/references#resource-lifetime)을
참고하십시오.

## 작업 훔치기 실행기 {#work-stealing-executor}

런타임에는 작업 훔치기(work-stealing) 스케줄러와 플랫폼 I/O 드라이버가 포함되어
있습니다. 이러한 구성 요소가 즉시 실행 함수 본문을 일시 중단 가능하게 만들지는
않습니다. 연산이 협력적 폴링에 참여하려면 API가 실제로 퓨처를 반환하고 그 퓨처를
통해 준비 상태를 보고해야 합니다.

인터프리터와 네이티브 백엔드는 선택한 API에 대해 별도의 검증이 필요합니다.
[실행 모드](/ko/docs/architecture/runtime-tiers#axis-1-execution-mode)를 참고하십시오.

## 런타임 설정 {#runtime-configurations}

스케줄러 설정은 `[runtime]` 섹션을 사용합니다:

```toml
[runtime]
async_scheduler = "work_stealing"
async_worker_threads = 0          # 자동 워커 수
```

실행 모드는 `[codegen].tier` 또는 CLI 플래그를 통해 별도로 선택합니다. 제안된
런타임 프로파일은 [런타임 프로파일](/ko/docs/architecture/runtime-tiers#axis-3-runtime-profiles)에
설명되어 있으며, `[runtime] kind = "full"`은 지원되는 프로파일 선택자가 아닙니다.

## 실전 패턴 {#worked-patterns}

### 제한된 동시성을 통한 팬아웃 / 팬인 {#fan-out-fan-in-with-bounded-concurrency}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn process_bounded<T, U, F: Future<Output = U>>(
    items: List<T>,
    workers: Int,
    f: fn(T) -> F,
) -> List<U>
{
    let sem = Shared.new(AsyncSemaphore.new(workers));
    nursery(on_error: cancel_all) {
        let handles: List<_> = items.into_iter().map(|item| {
            let sem = sem.clone();
            spawn async {
                let _permit = sem.acquire().await.unwrap();
                f(item).await
            }
        }).collect();
        join_all(handles).await
    }
}
```

자세한 내용은 **[쿡북 → nursery](/ko/docs/cookbook/nursery)**를 참고하십시오.

### 배압(Backpressure)이 있는 생산자 / 소비자 {#producer-consumer-with-backpressure}

```verum
let (tx, mut rx) = bounded<Event>(128);

nursery {
    spawn async {
        while let Maybe.Some(ev) = fetch_next().await {
            tx.send_async(ev).await.unwrap();    // 가득 차면 일시 중단
        }
    };
    spawn async {
        while let Maybe.Some(ev) = rx.recv_fut().await {
            process(ev).await;
        }
    };
}
```

전체 파이프라인은 **[비동기 파이프라인 튜토리얼](/ko/docs/tutorials/async-pipeline)**에서
확인할 수 있습니다.

### 타임아웃 경합 {#racing-with-timeout}

타임아웃은 지연된 연산을 감싸서 시작하십시오. `fetch(url)`이 즉시 실행 `async fn`이라면
`fetch(url)`을 타임아웃 도우미에 전달하는 시점에 도우미가 시작되기도 전에 이미
페치가 평가됩니다. 클로저나 명시적 퓨처를 전달하는 것은 해당 도우미의 API가 이를
받아 구동할 때만 유효합니다. 양보(yield) 없이 블로킹되는 클로저는 콜백으로
전달된다고 해서 중단 가능해지지 않습니다.

다단계 연산에서는 마감 시간이 전체 연산에 적용되는지, 아니면 각 개별 시도에
적용되는지 결정하십시오. 예를 들어 바이트를 수신할 때마다 타임아웃을 재설정하면
느린 피어가 전체 요청 시간을 무기한 연장할 수 있습니다.

조합 어휘는 [쿡북 → resilience](/ko/docs/cookbook/resilience)를 참고하고, 각 API의
평가 계약을 확인하십시오.

## 참고 {#see-also}

- **[표준 라이브러리 → async](/ko/docs/stdlib/async)** — 퓨처, 실행기, 타이머.
- **[표준 라이브러리 → sync](/ko/docs/stdlib/sync)** — 원자적 연산, 잠금, 배리어.
- **[컨텍스트 시스템](/ko/docs/language/context-system)** — 전파.
- **[런타임 티어](/ko/docs/architecture/runtime-tiers)** — 동작 방식.
- **[아키텍처 → 실행 환경 (θ+)](/ko/docs/architecture/execution-environment)**
  — 태스크별 컨텍스트 구조.
- **[쿡북 → async 기초](/ko/docs/cookbook/async-basics)**
- **[쿡북 → 채널](/ko/docs/cookbook/channels)**
- **[쿡북 → 제너레이터](/ko/docs/cookbook/generators)**
- **[쿡북 → nursery](/ko/docs/cookbook/nursery)**
- **[쿡북 → 스케줄러](/ko/docs/cookbook/scheduler)**
- **[비동기 파이프라인 튜토리얼](/ko/docs/tutorials/async-pipeline)**
