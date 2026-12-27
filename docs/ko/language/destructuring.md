---
sidebar_position: 31
title: 구조 분해
description: "let, 대입, 매개변수에서의 튜플, 배열, 레코드 및 중첩 구조 분해."
locale: "ko"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/ko/docs/language/destructuring"
---

# 구조 분해 {#destructuring}

Verum은 `let` 바인딩, 대입, 복합 대입, 그리고 함수 매개변수의 좌변에 패턴을 사용할 수 있도록 허용합니다. 이 페이지는 이에 대한 전체 문법 및 의미론 레퍼런스입니다. 패턴 형태 자체에 대해서는 [패턴](/ko/docs/language/patterns)을 참조하십시오.

공통된 성질은 다음과 같습니다. 바인딩 이름이 유효한 곳이라면 어디든 구조적 패턴도 유효합니다.

## 빠른 시작 {#quick-start}

하나의 독립 실행 가능한 프로그램에서 튜플, `..`를 사용한 고정 크기 배열, `let ... else` 배리언트, 그리고 이름 있는 레코드를 구조 분해합니다:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## `let` 구조 분해 {#destructuring-let}

### 튜플 {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// 구성 요소 무시:
let (first, _, _, fourth) = four_tuple();

// 단일 요소 튜플에는 후행 쉼표가 필요합니다:
let (a,) = (5,);
```

이름이 부여된 소유권 있는 아핀(affine) 또는 선형(linear) 튜플을 구조 분해할 때(함수 매개변수, `let (key, _) = entry;`와 같은 부분 패턴, 투명 타입 별칭 포함) 바인딩된 각 구성 요소의 소유권은 복제 없이 직접 이전되며, 건너뛴 구성 요소는 Tier 0과 Tier 1 AOT 모두에서 스코프 종료 시 소멸됩니다.

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // `first`를 이동하고 건너뛴 두 번째 요소는 소멸시킴
    first
}
```

비제한(unrestricted) 튜플은 평소처럼 복사되며, 역참조된 대여(dereferenced borrow)를 통해 아핀 또는 선형 요소를 이동해 내보내려는 시도는 거부됩니다.

### 배열과 슬라이스 {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // 나머지 버리기
let [.., last] = list;                      // 마지막 요소만 가져오기
let [a, b, .., y, z] = list;                // 접두사와 접미사

// 정확한 크기 — 주석이 길이를 명시합니다:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="길이 검사 및 초기화"}
**길이는 검사됩니다.** `[T; N]`과 길이가 맞지 않는 패턴은 `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]` 오류를 발생시킵니다.

고정 크기 배열 주석은 함수 호출이 반환한 값을 포함하여 초기화 식을 보존합니다.

슬라이스 패턴은 **하한(lower bound)**이므로 길이를 초과하는 경우에만 오류가 됩니다. `[Int; 3]`에 대해 `[first, ..]`, `[.., last]`, `[a, .., z]`는 모두 정상이며, `[a, b, c, d, ..]`는 `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]` 오류입니다.
:::

`..`는 패턴당 **한 번**만 나타날 수 있습니다. `..tail`은 남은 슬라이스를 바인딩하고, 단독 `..`는 버립니다.

### 레코드 {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // 같은 이름의 필드로 바인딩
let Point { x, y, .. } = origin();           // 두 개만 취하고 z는 버림
let Point { x: px, y: py, .. } = origin();   // 바인딩하면서 이름 변경
```

레코드 구조 분해에는 해당 타입으로 가는 경로가 필요합니다.

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### 배리언트 {#variants}

배리언트 구조 분해는 레코드 형태와 튜플 형태를 결합합니다. 다중 배리언트 합 타입은 **반박 가능(refutable)**하므로 단독 `let`은 거부됩니다. `let ... else`, `if let` 또는 `match`를 사용하십시오.

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // 반박 가능한 튜플 배리언트

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

단독 `let`은 반박 불가능한 단일 배리언트 타입에 대해서만 유효합니다.

## 구조 분해 대입 {#destructuring-assignment}

좌변의 기존 바인딩에 동일한 패턴을 사용하여 **재대입**할 수 있습니다.

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // 병렬 교환

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // 배열 위치 대입
```

레코드 구조 분해 대입은 패턴에 이름이 지정된 기존 가변 변수를 재대입합니다.

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // 지역 변수 `timeout` 재대입
cfg.timeout = timeout;
```

### 구조 분해를 사용한 복합 대입 {#compound-assignment-with-destructuring}

복합 연산자는 구성 요소별로 적용됩니다.

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

구조 분해가 실패할 수 있는 경우(반박 가능한 패턴) `let else`를 사용하여 발산하는(diverging) 대체 경로를 강제합니다.

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// `else` 블록은 반드시 발산해야 합니다(return, continue, break, panic 등)
```

`let else` 이후에는 바인딩이 스코프에 들어오며, **좁혀진(narrowed)** 타입인 `user: User` (`Maybe<User>`가 아님)를 가집니다.

`let ... else`의 임시 피검사자(temporary scrutinee)는 매칭 동안 소유되며, 실행이 발산하는 `else` 블록으로 들어가면(스택 풀기(unwind) 중 포함) 깔끔하게 드롭(drop)됩니다. `let ... else` 패턴이 곧 소멸될 임시 값이나 아핀/선형 피검사자(예: 아핀 레코드 내부에 저장된 배리언트 페이로드)에서 중첩된 소유권 있는 필드, 아핀 필드, drop을 가지는 필드, 또는 제네릭 필드를 추출할 때는 추출된 필드를 이중 드롭하거나 허용되지 않는 복제를 유발하지 않으면서 소유권이 바인딩된 지역 변수로 한 번만 이전되며, 매칭되지 않거나 건너뛴 형제 필드는 Tier 0과 Tier 1 AOT 모두에서 스코프 종료 시 한 번 드롭됩니다.

## `if let` 체인 {#if-let-chains}

여러 개의 반박 가능한 패턴을 `if`/`while`에서 `&&`로 연결할 수 있습니다.

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

바인딩은 누적됩니다. `b`의 패턴을 평가할 때 `a`가 스코프에 있으며, 본문에서는 둘 다 스코프에 있습니다. `else` 분기에서는 **어느 것도** 보이지 않습니다.

`while let`도 같은 방식으로 동작합니다.

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## `for`에서의 구조 분해 {#destructuring-in-for}

루프 변수에는 전체 패턴 문법을 사용할 수 있습니다.

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## 함수 매개변수에서의 구조 분해 {#destructuring-in-function-parameters}

매개변수의 패턴으로는 모든 **반박 불가능(irrefutable)** 패턴(튜플, 레코드, 고정 길이 배열)을 사용할 수 있습니다.

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// 거부됨 — 다중 배리언트 합 타입의 배리언트는 반박 가능합니다:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

매개변수에 오는 패턴은 반드시 **반박 불가능(irrefutable)**해야 합니다. 즉, 항상 매칭되어야 합니다. 매개변수 위치에 반박 가능한 패턴(예: 다중 배리언트 합 타입의 배리언트)이 오면 컴파일 오류입니다. 반박 가능한 형태가 필요할 때는 본문 안에서 `match`를 사용하십시오.

## 나머지(`..`)와 무시(`_`) {#rest-and-ignore}

| 구문 | 튜플/배열에서 | 레코드에서 |
|---|---|---|
| `_` | 한 슬롯 무시 | 한 필드 무시 |
| `..` | 중간 무시 | 나머지 무시 |
| `..name` | 나머지를 슬라이스로 바인딩 | — (레코드에서 유효하지 않음) |

```verum
let [_, _, x, ..] = items;             // 처음 두 개 무시, 세 번째 바인딩
let [a, _, b, _, c] = five_slot();     // 짝수 인덱스 슬롯 건너뛰기
let Point { x, .. } = pt;              // 레코드는 건너뛰기에 .. 사용
```

## 중첩 패턴 {#nested-patterns}

패턴은 임의의 깊이로 중첩할 수 있습니다.

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

구조 분해, 대입, `let else` 모두 중첩 형태를 지원합니다.

## 패턴의 어트리뷰트 {#attributes-on-patterns}

함수 매개변수 패턴에는 `@unused`, `@noescape`, `@no_alias`와 같이 매개변수에 유효한 어트리뷰트를 붙일 수 있습니다.

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

`@must_use` 및 `@cold`와 같이 함수나 타입을 대상으로 하는 어트리뷰트는 개별 매개변수(`W0401`)나 `let` 바인딩(`let` 문은 `let`과 패턴 사이에 어트리뷰트를 허용하지 않음)이 아니라 함수 또는 타입 선언에 부착합니다.

## 문법 {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## 관련 문서 {#see-also}

- **[패턴](/ko/docs/language/patterns)** — 패턴 문법 및 match 분기.
- **[액티브 패턴](/ko/docs/language/active-patterns)** — 사용자 정의 패턴 매처.
- **[문법](/ko/docs/language/syntax)** — 표현식과 문.
