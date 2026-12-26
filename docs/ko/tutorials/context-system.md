---
sidebar_position: 9
title: "컨텍스트 시스템(DI)"
description: 전역 변수가 뒤섞인 지저분한 함수를 깔끔하고 테스트 가능한 컨텍스트 기반 코드로 리팩토링합니다.
locale: "ko"
canonicalId: "tutorials/context-system"
canonicalSha256: "14a76e5bba3724dd"
slug: "/ko/docs/tutorials/context-system"
---

# 튜토리얼: 컨텍스트 시스템 {#tutorial-context-system}

Verum의 컨텍스트 시스템은 암묵적 전역 상태, 스레드 로컬 변수,
의존성 주입 프레임워크를 **타입이 지정되고 명시적이며 컴파일 타임에 검사되는**
메커니즘으로 대체합니다.

이 튜토리얼에서는 "암묵적 전역 변수" 스타일로 작성된 함수를 단계별로
리팩토링합니다. 끝까지 따라가면 모든 의존성이 시그니처에 드러나는
깔끔한 함수와 모킹(mocking) 프레임워크가 필요 없는 테스트를 얻게 됩니다.

**소요 시간: 30분.**

**선수 지식:** [Hello, World](/ko/docs/getting-started/hello-world).

## 출발점 — 익숙한 난장판 {#the-starting-point-a-familiar-mess}

```verum
// 잘못된 코드 — 설명용 예시

static mut GLOBAL_LOGGER: Maybe<Shared<Logger>> = Maybe.None;
static mut GLOBAL_DB:     Maybe<Shared<Database>> = Maybe.None;

fn order_total(order_id: Int) -> Float {
    // 암묵적 전역 변수:
    let logger = unsafe { GLOBAL_LOGGER.clone().unwrap() };
    let db     = unsafe { GLOBAL_DB.clone().unwrap() };

    logger.info(f"computing total for order {order_id}");
    let order = db.find_order(order_id).unwrap();
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    logger.info(f"order {order_id} total = {total}");
    total
}
```

문제점은 다음과 같습니다.

- **`static mut`** — 시그니처에 숨겨진 암묵적 상태로, 테스트하기 매우 어렵습니다.
- **접근 시 `unsafe` 필요** — 컴파일러가 내부에서 무슨 일이 일어나는지 알 수 없습니다.
- **`.unwrap()`** — 전역 변수가 초기화되지 않았다면 런타임에 패닉이 발생합니다.
- **테스트마다 전역 초기화 필요** — 각 테스트가 다른 테스트의 상태를 덮어쓸 위험이 있습니다.

이를 개선해 봅시다.

## 1단계 — 도메인 타입과 의존성 정의하기 {#step-1-define-the-domain-types-and-dependencies}

애플리케이션 전반에서 공유할 도메인 레코드와 오류 타입부터 시작합니다:

```verum
// src/lib.vr
@derive(Clone, Debug)
public type Item is {
    price:    Float,
    quantity: Int,
};

@derive(Clone, Debug)
public type Order is {
    id:    Int,
    items: List<Item>,
};

@derive(Debug)
public type DbError is ConnectionLost | WriteFailed(Text);

@derive(Debug)
public type Error is OrderNotFound(Int) | Database(DbError);
```

이제 애플리케이션이 각 항목의 구체 구현을 제공할 수 있도록 `Logger`와 `Database`를
컨텍스트 프로토콜로 선언합니다(동등한 형태인 `context type Logger is protocol { ... };`도
동일한 의미를 갖습니다). `core.context.standard`에는 범용 `Logger`와 `Database`
컨텍스트가 포함되어 있지만, 여기서는 `Order` 레코드에 맞춘 도메인 전용 컨텍스트 프로토콜을 정의합니다.

```verum
public context protocol Logger {
    fn info(&self, msg: Text);
    fn warn(&self, msg: Text);
    fn error(&self, msg: Text);
}

public context protocol Database {
    fn find_order(&self, id: Int) -> Maybe<Order>;
    fn save(&self, order: &Order) -> Result<(), DbError>;
}
```

각 선언은 구현체에 메서드 계약을 부여하고, 호출자에게는 `using`으로
요청할 수 있는 이름을 제공합니다. `provide` 시점에 컴파일러는 제공된 값이
해당 프로토콜을 구현했는지 검사합니다.

## 2단계 — 시그니처에 의존성 선언하기 {#step-2-declare-the-dependencies-in-the-signature}

```verum
public fn order_total(order_id: Int) -> Result<Float, Error>
    using [Database, Logger]
{
    Logger.info(f"computing total for order {order_id}");
    let order = Database.find_order(order_id)
        .ok_or(Error.OrderNotFound(order_id))?;
    let mut total = 0.0;
    for item in &order.items {
        total = total + item.price * item.quantity.to_float();
    }
    Logger.info(f"order {order_id} total = {total}");
    Result.Ok(total)
}
```

전역 변수도, `unsafe`도, `.unwrap()`도 없습니다. 이제 함수 시그니처가
이 함수가 필요로 하는 모든 것을 정직하게 드러냅니다.

## 3단계 — 컨텍스트 구현하기 {#step-3-implement-the-contexts}

`core.sync.mutex.Mutex.lock()`은 동기 함수이며
`Result<MutexGuard<T>, PoisonError<MutexGuard<T>>>`를 반환합니다. 내부의 `Mutex`에는
`Shared.get()`을 통해 접근합니다.

```verum
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

public type ConsoleLogger is { prefix: Text };

implement Logger for ConsoleLogger {
    fn info(&self, msg: Text) {
        print(f"[{self.prefix} INFO] {msg}");
    }
    fn warn(&self, msg: Text) {
        print(f"[{self.prefix} WARN] {msg}");
    }
    fn error(&self, msg: Text) {
        print(f"[{self.prefix} ERR] {msg}");
    }
}

public type MemoryDatabase is {
    orders: Shared<Mutex<Map<Int, Order>>>,
};

implement MemoryDatabase {
    public fn seeded_with(orders: List<Order>) -> MemoryDatabase {
        let mut map: Map<Int, Order> = Map.new();
        for order in orders {
            map.insert(order.id, order);
        }
        MemoryDatabase { orders: Shared.new(Mutex.new(map)) }
    }
}

implement Database for MemoryDatabase {
    fn find_order(&self, id: Int) -> Maybe<Order> {
        let guard = self.orders.get().lock().unwrap();
        match (*guard).get(&id) {
            Maybe.Some(order) => Maybe.Some(order.clone()),
            Maybe.None => Maybe.None,
        }
    }
    fn save(&self, order: &Order) -> Result<(), DbError> {
        let mut guard = self.orders.get().lock().unwrap();
        (*guard).insert(order.id, order.clone());
        Result.Ok(())
    }
}
```

콘솔에 로그를 남기는 구현과 인메모리에 주문을 저장하는 구현, 두 가지 구체 구현을
작성했습니다. 파일 로거, syslog 핸들러, 출력을 버리는 싱크(sink) 등도
마찬가지로 손쉽게 `Logger`로 구현할 수 있습니다.

## 4단계 — 진입점에서 제공(Provide)하기 {#step-4-provide-at-the-entry-point}

```verum
fn main() {
    let logger = ConsoleLogger { prefix: "app" };
    let db     = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = logger,
            Database = db {
        match order_total(42) {
            Result.Ok(total) => print(f"total: {total}"),
            Result.Err(e)    => print(f"error: {e:?}"),
        }
    }
}
```

다중 컨텍스트 `provide A = x, B = y { ... }`는 쉼표로 구분된 바인딩과
필수 블록을 받습니다. 단일 컨텍스트의 경우에는 `provide Logger = logger;`
(둘러싼 블록의 끝까지 유효), `provide Logger = logger { ... }`, 또는
`provide Logger = logger in { ... }`로 작성할 수 있습니다. 이 스코프 내부에서는
`using [Context]`를 선언한 어떤 함수든 제공된 값을 해석합니다.

## 5단계 — 모킹 프레임워크 없는 테스트 {#step-5-tests-no-mocking-framework}

```verum
// tests/order_test.vr
mount my_project.*;
mount core.base.memory.Shared;
mount core.sync.mutex.Mutex;

type TestLog is {
    messages: Shared<Mutex<List<Text>>>,
};

implement Clone for TestLog {
    fn clone(&self) -> TestLog {
        TestLog { messages: self.messages.clone() }
    }
}

implement Logger for TestLog {
    fn info(&self, msg: Text) {
        let mut guard = self.messages.get().lock().unwrap();
        (*guard).push(f"INFO: {msg}");
    }
    fn warn(&self, msg: Text) { }
    fn error(&self, msg: Text) { }
}

@test
fn test_order_total() {
    let log = TestLog { messages: Shared.new(Mutex.new(List.new())) };
    let db  = MemoryDatabase.seeded_with(List.from([
        Order { id: 42, items: List.from([
            Item { price: 10.0, quantity: 2 },
            Item { price: 5.0,  quantity: 3 },
        ])},
    ]));

    provide Logger = log.clone(),
            Database = db {
        let total = order_total(42).unwrap();
        assert_eq(total, 35.0);
    }

    let messages = (*log.messages.get().lock().unwrap()).clone();
    assert_eq(messages.len(), 2);
    assert(messages[0].contains("computing total"));
}
```

`when(x).thenReturn(y)`도 없고, `@MockBean`도 없으며, 테스트 픽스처의
상속 계층도 없습니다. 그저 평범한 값과 `provide`만 있을 뿐입니다.

## 6단계 — 심화: 순수성 증명을 위한 부정 컨텍스트 {#step-6-advanced-negative-contexts-for-purity-proofs}

함수는 `!`를 사용해 **선언된 특정 컨텍스트를 사용하지 않음을 명시적으로 선언**할 수 있습니다.

```verum
context IO {
    fn write(msg: Text);
}

fn sum(xs: &List<Int>) -> Int using [!IO] {
    let mut total = 0;
    let mut i = 0;
    while i < xs.len() {
        total = total + xs[i];
        i = i + 1;
    }
    total
}
```

`sum`이 `using` 절에 `IO`가 포함된 함수를 호출하면 컴파일러가 이를 거부합니다.
제외된 모든 이름은 스코프 내에 선언된 컨텍스트를 가리켜야 하므로(선언되지 않은
이름은 `error<E605>: undefined context`로 거부됨), 오타가 조용히 보장처럼 보이는
일은 발생하지 않습니다. 위 예제의 `IO`는 애플리케이션이 선언한 컨텍스트이며,
컴파일러가 추론하는 계산 속성(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`)은
별도로 추적되어 `using`에는 절대 나타나지 않습니다.

## 7단계 — 심화: 조건부 컨텍스트 {#step-7-advanced-conditional-contexts}

컴파일 타임 플래그를 통한 선택적 기능(opt-in) 활성화:

```verum
type Data  is { key: Text };
type Value is { body: Text };

context protocol QueryStore {
    fn query(&self, x: &Data) -> Value;
}

context protocol Cache {
    fn get(&self, key: &Text) -> Maybe<Value>;
}

context protocol Metrics {
    fn increment(&self, name: &Text);
}

fn fast_path(x: &Data) -> Value
    using [QueryStore,
           Cache if cfg.cache,
           Metrics if cfg.metrics]
{
    if cfg.cache {
        if let Maybe.Some(v) = Cache.get(&x.key) { return v; }
    }
    let result = QueryStore.query(x);
    if cfg.metrics {
        Metrics.increment(&"db_hits");
    }
    result
}
```

`--features cache` 없이 빌드하면 `Cache` 요구 사항이 사라지고,
`--features cache`를 지정하여 빌드하면 호출자는 반드시 `Cache`를 제공해야 합니다.

## 8단계 — 컨텍스트 식별자 선택 {#step-8-choose-context-identities}

하나의 연산에서 주 데이터베이스와 복제본 데이터베이스 모두에 주문을 기록해야 한다고
가정해 봅시다. 각 역할에 고유의 컨텍스트 선언을 부여하고, 연산 시그니처에서
두 컨텍스트를 모두 요구하도록 작성하십시오. 그러면 제공자(provider)가 각 역할을
서로 다른 데이터베이스에 연결할 수 있습니다.

의존성의 로컬 이름을 지정하려면 `Database as db`(또는 `db: Database`) 같은
별칭을 사용하십시오. 동일한 선언에 대한 두 별칭은 하나의 런타임 슬롯을 공유합니다.

## 배운 내용 {#what-you-learned}

- **암묵적 상태를 추출하여** 타입이 지정된 컨텍스트로 만드는 방법.
- `using [...]`을 통해 의존성을 시그니처의 일부로 만드는 방법.
- `provide`로 구체 구현을 주입하는 방법.
- 컨텍스트 시스템이 어떻게 다른 값만 제공함으로써 **테스트를 직관적으로** 만드는지.
- 부정 컨텍스트(`!IO`)가 컴파일 타임에 특정 컨텍스트를 배제하는 방법.
- 조건부 컨텍스트(`X if cfg.flag`)가 피처 플래그 기반 DI를 제공하는 방법.
- 독립적인 의존성들이 별도의 컨텍스트 선언을 필요로 하는 경우.

## 다음으로 살펴볼 문서 {#where-to-go-next}

- **[language/context-system](/ko/docs/language/context-system)** —
  규범적 레퍼런스.
- **[language/capability-types](/ko/docs/language/capability-types)** —
  `Database with [Read]` 타입 수준 권한 축소.
- **[`stdlib/context`](/ko/docs/stdlib/context)** — `Provider`,
  `Scope`, `ContextError` 타입.
- **[tutorials/async-pipeline](/ko/docs/tutorials/async-pipeline)** —
  비동기 경계를 넘어서는 컨텍스트 전파.
- **[tutorials/http-service](/ko/docs/tutorials/http-service)** —
  컨텍스트 우선으로 구축한 실제 서비스.
