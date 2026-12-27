---
sidebar_position: 2
title: TypeScript에서 전환하기
description: 웹 개발자를 위한 TypeScript 개념의 Verum 개괄적 대응 가이드.
locale: "ko"
canonicalId: "migrating/from-typescript"
canonicalSha256: "d6c2d05b10002493"
slug: "/ko/docs/migrating/from-typescript"
---

# TypeScript에서 마이그레이션 {#migrating-from-typescript}

Verum은 정적 타입을 추구한다는 점에서 TypeScript와 맞닿아 있지만, 한 걸음 더 나아갑니다. 타입은 단순한 구조적 타입 시스템이 아니라 SMT 솔버로 검사되며, 런타임에는 아무것도 남기지 않습니다 — 검증이 끝나면 완전히 소거됩니다.

:::tip{title="TypeScript 개발자가 가장 먼저 마주치는 5가지 컴파일러 오류"}
1. **대여된 `&Text` 매개변수 (`E400`):** `"hello"`는 소유권을 가진 `Text`입니다. 함수 시그니처가 `&Text`를 기대할 때는 `&"hello"`를 전달하십시오.
2. **`null` 및 `undefined` 없음:** 선택적 값에는 `Maybe.Some(v)` / `Maybe.None`을 사용하고, 실패 가능한 호출은 `?`와 함께 `Result.Ok(v)` / `Result.Err(e)`를 반환합니다.
3. **예약된 짧은 식별자 (`E071`):** `view`, `checked`, `is`, `match` 같은 단어는 변수 위치에 바인딩할 수 없습니다.
4. **OS / env 도우미의 명시적 임포트:** `List`, `Map`, `Set`, `Text`, `Maybe`, `Result`는 프렐루드(prelude)에 포함되어 있으며, CLI 인수는 `mount core.base.env;`에 있습니다.
5. **SMT 검증 실행:** `verum check`는 타입만 검사합니다. 정제 타입과 계약을 증명하려면 `verum verify`를 실행하십시오.
:::

## 빠른 시작 {#quick-start}

이 예제를 실행하여 TypeScript의 판별 유니온과 `T | null | undefined`를 대체하는 Verum의 명목적 합 타입과 `Maybe<T>`를 확인해 보십시오:

```verum
/// Nominal discriminated unions (`type ... is A | B`) and `Maybe<T>` replacing `T | null | undefined`.
type AuthState is Anonymous | SignedIn { user: Text, role: Text };

fn describe_session(state: &AuthState) -> Text {
    match state {
        AuthState.Anonymous => "guest",
        AuthState.SignedIn { user, role } => f"{user} ({role})",
    }
}

fn lookup_header(headers: &Map<Text, Text>, key: &Text) -> Maybe<Text> {
    match headers.get(key) {
        Maybe.Some(v) => Maybe.Some(v.clone()),
        Maybe.None => Maybe.None,
    }
}

fn main() {
    let s = AuthState.SignedIn { user: "ada", role: "admin" };
    let mut headers: Map<Text, Text> = Map.new();
    headers.insert("x-env", "prod");
    let key = "x-env";
    assert_eq(describe_session(&s), "ada (admin)");
    assert_eq(lookup_header(&headers, &key), Maybe.Some("prod"));
    print(f"session={describe_session(&s)}");
}
```

## 빠른 참조 {#quick-reference}

| TypeScript | Verum |
|---|---|
| `interface Foo { x: number }` | `type Foo is { x: Int };` |
| `type Foo = { x: number }` | `type Foo is { x: Int };` (동일한 문법 형태) |
| `type Status = "ok" \| "error"` | `type Status is Ok \| Error;` — 진정한 합 타입 |
| `class Foo { constructor(x) {} greet() {} }` | `type Foo is { x: Int }; implement Foo { fn new(x: Int) -> Foo; fn greet(&self); }` |
| `interface Greeter { greet(): void }` | `type Greeter is protocol { fn greet(&self); };` |
| `class Impl implements Greeter` | `implement Greeter for Impl` |
| `array.map(f)`, `array.filter(p)` | `xs.iter().map(f).collect()`, `xs.iter().filter(p).collect()` |
| `async function / await` | `async fn` / `.await` (동일) |
| `Promise<T>` | `Future<Output=T>` |
| `Promise.all(p)` | `join_all(futures).await` |
| `Promise.race(p)` | `race(f1, f2).await` |
| `Map<K, V>` | `Map<K, V>` (동일) |
| `Set<T>` | `Set<T>` (동일) |
| `Array<T>`, `T[]` | `List<T>`, 고정 배열은 `[T; N]` |
| `string`, `number`, `boolean` | `Text`, `Int` / `Float`, `Bool` |
| `null`, `undefined` | `null` 없음; `Maybe<T>` 사용 |
| `T \| null`, `T \| undefined` | `Maybe<T>` |
| `any` | `unknown` — 최상위 타입, 반드시 좁히기(narrowing) 필요 |
| `unknown` | `unknown` (동일한 의도) |
| `never` | `!` — never 타입 |
| `keyof T`, `T[K]` | `meta fn` 내의 `core.meta.contexts.TypeInfo`를 통한 컴파일 타임 리플렉션 |
| `as const` | 바인딩 위치에서 `const NAME: T = ...;` |
| `readonly` | `&T` — 참조는 기본적으로 불변; 가변 참조는 `&mut T` 사용 |
| `throw new Error("msg")` | `throw Error.new("msg")` (`throws`로 선언된 함수 내부) |
| `try / catch / finally` | `try { } recover { } finally { }` |
| `import { foo } from "bar"` | `mount bar.foo` (또는 `mount bar.{foo, baz}`) |
| `export default` | `public fn / type / const` |
| `JSON.parse(s)` | `json.parse(&s) -> Result<JsonValue, JsonError>` (또는 소유권을 가진 `Text`와 함께 `parse_json(s) -> Result<Data, DataError>`) |
| `JSON.stringify(v)` | `json.stringify(&v)` (또는 `json.stringify_pretty(&v)` / `data.to_json()`) |
| 템플릿 리터럴 `` `hi ${x}` `` | `f"hi {x}"` (포맷 리터럴) |

---

## 타입은 단순한 문서화가 아닙니다 {#types-aren-t-just-documentation}

TypeScript에서 `x: number`는 컴파일러가 사용처를 검사하기 위한 힌트입니다. Verum에서 `x: Int { self > 0 }`은 SMT 솔버가 모든 호출 지점에서 성립함을 증명하는 **명제(proposition)**입니다. 런타임 비용은 같지만(모든 것이 소거되므로 제로), 보장의 수준은 훨씬 강력합니다.

예제:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, x);                            // 오류: x != 0을 증명할 수 없음
    if x != 0 {
        divide(10, x);                        // 정상; 흐름 분석이 x의 타입을 좁힘
    }
}
```

---

## `null` / `undefined` 없음 {#no-null-undefined}

`Maybe<T>`를 사용하십시오:

```verum
type User is { id: UserId, name: Text, email: Maybe<Text> };

match user.email {
    Maybe.Some(e) => send_to(&e),
    Maybe.None    => skip(),
}
```

`?.` 옵셔널 체이닝도 같은 방식으로 동작합니다:

```verum
let city = user.address?.city?.name;           // Maybe<Text>
let city_or_default = city.unwrap_or_default();
```

---

## 판별 유니온 ↔ 합 타입 {#discriminated-unions-sum-types}

TypeScript:

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };
```

Verum:

```verum
type Shape is
    | Circle { radius: Float }
    | Square { side:   Float };

match shape {
    Shape.Circle { radius } => 3.14 * radius * radius,
    Shape.Square { side }   => side * side,
}
```

Verum 배리언트는 언제나 망라적으로(exhaustively) 패턴 매칭할 수 있으며(`.kind` 문자열 검사가 필요 없음), 컴파일러는 모든 경우를 다루지 않은 매칭을 거부합니다.

---

## 클래스 ↔ `type` + `implement` {#classes-type-implement}

클래스는 없습니다. 레코드 + `implement` 블록을 사용하십시오:

```verum
type Counter is { value: Int };

implement Counter {
    fn new() -> Counter { Counter { value: 0 } }
    fn inc(&mut self) { self.value += 1; }
    fn get(&self) -> Int { self.value }
}
```

`self`는 명시적입니다(`&self`, `&mut self`, `self`) — 숨겨진 `this`는 없습니다.

---

## 인터페이스 ↔ 프로토콜 {#interfaces-protocols}

```verum
type Serializable is protocol {
    fn serialize(&self) -> Text;
};

implement Serializable for User {
    fn serialize(&self) -> Text {
        f"""{{"id": {self.id}, "name": "{self.name}"}}"""
    }
}
```

프로토콜은 다른 프로토콜을 확장할 수 있습니다 — `extends Base1 + Base2`.

---

## 제네릭과 유틸리티 타입 {#generics-utility-types}

- `<T>` — 같은 방식으로 동작합니다.
- 바운드: `<T extends Serializable>` → `<T: Serializable>`.
- `<T extends Serializable & Clone>` → `<T: Serializable + Clone>`.
- **부정 바운드(Negative bounds)**: `<T: Send + !Sync>` — TS에는 이에 해당하는 기능이 없습니다.
- **고차 타입(Higher-kinded)**: `<F<_>: Functor>` — TS에서는 조건부 타입으로 어느 정도 흉내만 낼 수 있지만, Verum은 직접 지원합니다.
- `keyof`, `typeof`, 매핑된 타입(mapped types) → `meta fn` 내부에서 `core.meta.contexts.TypeInfo`(`TypeInfo.fields_of<T>()`, `TypeInfo.name_of<T>()` 등)를 통한 컴파일 타임 리플렉션을 사용합니다. (표현식 위치의 `@type_fields` 및 `@type_name` 축약 표기는 현재 구현되어 있지 않으며 컴파일 타임에 거부됩니다.)

---

## 비동기 {#async}

거의 동일합니다:

- `async function` → `async fn`.
- `await` → `.await` (후위 표기).
- `Promise<T>` → `Future<Output = T>`.
- `Promise.all([p1, p2])` → `join_all([p1, p2]).await` 또는 `join(p1, p2).await` (튜플 반환).
- `Promise.race([p1, p2])` → `race(p1, p2).await`.

**새로운 점**: `nursery { ... }`를 통한 구조화된 동시성 — `nursery` 스코프가 모든 자식 태스크가 대기되거나 취소됨을 보장하므로 "처리되지 않은 거부(unhandled rejection)" 경고가 발생하지 않습니다.

---

## 모듈 {#modules}

TypeScript ESM:

```ts example
import { foo, bar } from "./util";
export default class Foo { }
export const bar = 42;
```

Verum:

```verum
mount self.util.{foo, bar};

public type Foo is { ... };
public const BAR: Int = 42;
```

기본 내보내기(default export)는 없으며 이름 있는 내보내기(named export)만 지원합니다. 현재 모듈은 `self`, 부모 모듈은 `super`, 현재 cog 루트는 `cog`로 가리킵니다.

---

## 오류 처리 {#error-handling}

예외를 주된 오류 처리 메커니즘으로 사용하지 않습니다:

```ts
// TypeScript
try {
    const x = JSON.parse(input);
    return process(x);
} catch (e) {
    return handleError(e);
}
```

```verum
// Verum: Result + `?`
fn load(input: &Text) -> Result<Output, JsonError> {
    let x = json.parse(input)?;
    process(x)
}

// 또는 `throws`와 함께 사용할 때 try/recover 활용:
fn load_or_default(input: &Text) -> Output {
    try { load(input)? }
    recover { _ => Output.default() }
}
```

---

## 도구 {#tooling}

| TypeScript | Verum |
|---|---|
| `npm init` / `npm create` | `verum new` |
| `npm install` | `verum deps add <dep>` |
| `tsc --watch` | `verum watch` |
| `tsc` / `tsc --noEmit` | `verum build` / `verum check` |
| `jest` / `vitest` | `verum test` (libtest 스타일 플래그 집합) |
| `fast-check` | `@property` (내장 — 정제 타입이 생성기에 정보를 제공) |
| `jest --coverage` | `verum test --coverage` (함수 카운터를 계측함; 디스크 내보내기는 아직 구현되지 않음) |
| `jest-junit` | `verum test --format junit` (내장) |
| `eslint` | `verum lint` |
| `prettier` | `verum fmt` |
| `tsconfig.json` | `Verum.toml` (`verum.toml`도 허용) |
| `package.json` | `Verum.toml` (동일 파일) |

---

## 테스팅 {#testing}

테스트는 소스 코드 옆이 아니라 `tests/` 아래에 위치합니다. 러너가 디렉터리를 순회하며 어트리뷰트(`@test`, `@property`, `@test_case`)에 따라 실행하고 각각을 개별 항목으로 보고합니다:

```typescript
// jest
import { add } from './math';
import fc from 'fast-check';

test('add is commutative', () => {
    fc.assert(fc.property(fc.integer(), fc.integer(), (a, b) =>
        add(a, b) === add(b, a)
    ));
});

test.each([
    [0, 0, 0],
    [1, 2, 3],
])('%i + %i = %i', (a, b, expected) => {
    expect(add(a, b)).toBe(expected);
});
```

```verum
// Verum
@property
fn add_is_commutative(a: Int, b: Int) {
    assert_eq(add(a, b), add(b, a));
}

@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
fn add_table(a: Int, b: Int, expected: Int) {
    assert_eq(add(a, b), expected);
}
```

주목할 만한 대응 관계는 다음과 같습니다:

- **`describe` 블록** → 별도의 `tests/*.vr` 파일로 분리합니다.
- **`expect(...).toBe(...)`** → `assert_eq(left, right)`.
- **`expect(...).toBeCloseTo(x, digits)`** → `assert_approx_eq(a, b, tol)`.
- **`expect(fn).toThrow()`** → `catch_unwind(|| f())` 호출 후 `Result`가 `Result.Err`인지 단언합니다. (`assert_panics`가 더 비슷해 보이지만 현재는 동작하지 않습니다 — 테스팅 가이드를 참고하십시오.)
- **`test.each(...)`** → `@test_case(...)` (행마다 어트리뷰트 하나씩 지정).
- **`fc.assert(fc.property(...))`** → 타입이 지정된 함수에 `@property` 적용.
- **`it.skip` / `xit`** → `@ignore(reason = "…")`.
- **`it.only`** → `verum test --filter <name> --exact`.

CI 출력: `verum test --format junit > results.xml`은 `jest-junit`을 그대로 대체합니다. GitHub Code Scanning을 위한 SARIF도 내장되어 있습니다.

전체 레퍼런스: **[도구 → 테스팅](/ko/docs/tooling/testing)**.
워크스루: **[튜토리얼 → 테스팅 워크스루](/ko/docs/tutorials/testing-walkthrough)**.

---

## 처음 마주하는 흔한 어려움 {#common-first-pain-points}

1. **"왜 굳이 컴파일해야 하나요?"** — Verum은 예측 가능한 성능을 확보하고 강력한 정적 보장을 제공하기 위해 네이티브 바이너리로 컴파일합니다.
2. **"`any`는 어디 있나요?"** — `unknown`이 최상위 타입이며, 값을 사용하기 전에 반드시 `match` 또는 `is`로 타입을 좁혀야 합니다. `any`가 없는 것은 의도적인 설계입니다 — 있다면 타입 시스템 전체가 무너집니다.
3. **"구조적 타이핑(structural typing)은 어디 있나요?"** — Verum은 안전성을 위해 명목적 타이핑(nominal typing)을 사용합니다. 구조가 같더라도 두 레코드는 서로 다른 타입입니다. 명시적으로 변환하려면 `implement From<A> for B { fn from(value: A) -> B { ... } }` 블록을 직접 작성하십시오(이는 표준 블랭킷 구현을 통해 `Into<B>`도 함께 제공합니다).
4. **"문자열 메서드 체이닝은 어디 있나요?"** — `s.trim().to_uppercase().replace(&"A", &"B")`. 형태는 같으며, TS가 일반 문자열을 받는 자리에서 일부 메서드가 `&Text`를 받는다는 점만 다릅니다.
5. **"왜 `T[]`가 아니라 `List<T>`인가요?"** — `[T; N]`은 고정 크기 배열이고, `List<T>`는 동적 배열입니다. 이 둘("배열 대 튜플")의 구분이 TS보다 훨씬 엄격합니다.

---

## 관련 문서 {#see-also}

- **[언어 둘러보기](/ko/docs/getting-started/tour)** — 10분.
- **[철학 → 의미적 정직성](/ko/docs/foundations/semantic-honesty)** — 왜 `Vec`과 `String`이 아니라 `List`와 `Text`인가.
- **[정제 타입](/ko/docs/language/refinement-types)** — TS가 내심 바라던 바로 그 기능.
