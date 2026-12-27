---
sidebar_position: 26
title: 컴프리헨션
description: "통합 절 문법을 사용하는 리스트, 스트림, 맵, 집합, 제너레이터 컴프리헨션."
locale: "ko"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/ko/docs/language/comprehensions"
---

# 컴프리헨션 {#comprehensions}

Verum에는 다섯 가지 형태의 컴프리헨션이 있으며, 모두 동일한 절(clause) 문법을 공유합니다. 유일하게 다른 점은 표현식이 생성하는 **컨테이너**입니다.

| 형태 | 문법 | 결과 타입 |
|---|---|---|
| 리스트 컴프리헨션 | `[expr for p in iter …]` | `List<T>` |
| 스트림 컴프리헨션 | `stream[expr for p in iter …]` | `Stream<T>` |
| 맵 컴프리헨션 | `{key: val for p in iter …}` | `Map<K, V>` |
| 집합 컴프리헨션 | `set{expr for p in iter …}` | `Set<T>` |
| 제너레이터 표현식 | `gen{expr for p in iter …}` | 존재 타입 `Iterator<T>` (`some I: Iterator<Item = T>`) |

절 문법은 공통으로 사용됩니다.

```text
for pattern in iterable         // 요소 순회 추출
let pattern [: Type] = expr     // 중간 값 바인딩
if condition                    // 필터링
```

첫 번째 `for` 절 뒤에는 임의의 개수의 절을 어떤 순서로든 연쇄할 수 있습니다.

즉시 평가(eager) 리스트, 고정 크기 배열, 맵, 집합은 참조를 저장할 수 있습니다. 각 참조는 `let` 절에서 새 이름을 부여받은 경우를 포함해 자신이 가리키는 저장소의 수명을 유지합니다. 호출자가 입력 슬라이스를 계속 살아 있게 유지하는 동안 함수는 해당 슬라이스 내부를 가리키는 참조들을 반환할 수 있습니다. 지역 변수나 반복별 값에 대한 참조는 소유자가 스코프를 벗어나면 만료됩니다.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## 리스트 — `[expr for ... ]` {#lists-expr-for}

리스트 컴프리헨션은 즉시(eager) 평가됩니다. 기본 결과는 `List<T>`입니다. 기대 타입이 고정 크기 배열일 때는 필터링 없는 단일 반열림 범위(half-open range)가 정확한 길이를 결정할 수 있습니다. 예를 들어 `let sequence: [Int; 3] = [i for i in 1..4];`는 1, 2, 3을 저장합니다. `N`이 동일한 상수 매개변수인 경우 범위 `0..N`도 `[T; N]`과 일치합니다. 런타임 경계나 필터가 있는 경우에는 배열 길이를 확정할 수 없습니다.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

컴파일러는 표현식 타입을 단일화(unify)하여 요소 타입을 결정합니다. 타입 추론이 실패하면 대상 바인딩에 타입 주석을 달아 모호성을 해소하십시오.

## 스트림 — `stream[expr for ...]` {#streams-stream-expr-for}

지연(lazy) 풀(pull) 기반 컴프리헨션 문법입니다(`stream[yield n for n in source]`처럼 명시적 `yield`도 허용합니다). 이 표현식은 `Stream<T>`로 타입 검사됩니다.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="현재 stream[...] 컴프리헨션의 제한 사항"}
현재 타입 검사기에서 `stream[...]` 컴프리헨션은 제네릭 타입 `Stream<T>`를 생성하며, 이 타입은 아직 `StreamExt` 콤비네이터(`take`, `collect`, `next`, …)나 `Iterator` 구현을 직접 노출하지 않습니다.

- `stream[...]` 값에 `.collect()`, `.take()`, 또는 `.next()`를 호출하면 `error<E400>: no method named ... found for type 'Stream<Int>'` 오류로 거부됩니다.
- `for`로 `stream[...]` 값을 순회하면 `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator` 오류로 거부됩니다.

콤비네이터(`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …)를 지원하는 동작 가능한 비동기 스트림을 사용하려면 `core.async.stream` 생성자(`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …)와 `Stream` / `StreamExt` 프로토콜을 사용하여 구체적인 스트림을 구성하십시오.
:::

스트림 컴프리헨션은 텍스트의 줄 단위 순회와 같이 모든 반복 가능 객체(iterable)나 `Stream<T>` 소스를 받을 수 있습니다.

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

`Stream` 및 `StreamExt` 콤비네이터(`take`, `filter`, `map`, `chunks`, `throttle`, …)에 대해서는 [`stdlib/async`](/ko/docs/stdlib/async)를 참조하십시오.

## 맵 — `{key: val for ... }` {#maps-key-val-for}

`Map<K, V>`를 생성합니다. 값 표현식 뒤에 나오는 `for` 키워드로 맵 리터럴과 구분됩니다.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// 키와 값 바꾸기:
let inverse = {v: k for (k, v) in original};
```

키 표현식이 먼저 평가되고, 그다음 값이 평가됩니다. 중복 키는 맵의 문서화된 동작을 따릅니다([`stdlib/collections`](/ko/docs/stdlib/collections) 참조).

## 집합 — `set{expr for ... }` {#sets-set-expr-for}

접두사 `set`은 블록 및 맵 리터럴과의 모호성을 제거합니다. `Set<T>`를 생성합니다.

```verum
// `split_once`는 구분자 양쪽 절반을 담은 `Maybe<(Text, Text)>`를 반환합니다.
// `Text.after_at`은 존재하지 않습니다.
//
// 절은 `if <expression>`, `let <pattern> = <expression>`, 또는 또 다른
// `for`(문법: `comprehension_clause`)입니다. `if let`은 없으며, 가드와
// 바인딩은 순서대로 두 개의 별도 절로 작성합니다.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="let 절은 반박 불가능(irrefutable)해야 하며 필터링을 수행하지 않습니다"}

컴프리헨션의 `let` 절은 각 행마다 한 번씩 바인딩되며 항상 매칭되어야 합니다.
`let Maybe.Some((_, domain)) = email.split_once(&"@")`와 같은 반박 가능한(refutable) 한정 배리언트 패턴을 작성하면 컴파일 타임에 `error<E429>: a qualified variant pattern cannot bind in a comprehension's 'let' clause — the clause binds once per row and must always match` 오류로 거부됩니다.

먼저 `if` 절로 필터링한 다음 `let`으로 바인딩하십시오.

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // `if`가 먼저 필터링하고, 그다음 `let`이 매칭된 값을 바인딩합니다.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## 제너레이터 — `gen{expr for ... }` {#generators-gen-expr-for}

컨테이너 형태 중 가장 지연 평가되는 형태입니다. 메모리 구체화(materialisation)도, 스트림 배관(plumbing)도 없이 오직 이터레이터 프로토콜만 사용합니다. `gen{…}` 표현식은 `Generator<T>`로 평가되며, 함수는 이를 구체 타입 이름으로 반환하거나 표준 존재 반환 타입 문법인 `some I: Iterator<Item = T>` 뒤에 숨길 수 있습니다(문법에서는 정적 프로토콜 타입으로 `implement Protocol` 및 `impl Protocol`도 허용하지만, `some`이 관용적인 존재 타입 형식입니다. [제네릭 → 존재 타입](/ko/docs/language/generics#existential-types) 참조).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

제너레이터는 이터레이터 프로토콜을 통해 소비하거나 `some I: Iterator<Item = T>` 뒤에 감싸서 사용합니다.

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="현재 gen{...} 표현식의 제한 사항"}
`core.async.generator.Generator<T>`가 `Iterator`를 구현하고 있음에도, `gen{...}` 표현식에 대해 추론되는 제네릭 `Generator<T>` 타입은 아직 타입 검사기에서 `Iterator` 메서드 디스패치가 연결되어 있지 않습니다. `.collect()`나 `.next()`를 호출하면 `error<E400>`이 발생하고, `for`로 구동하면 `error<E405>`가 발생합니다. 실행 가능한 지연 이터레이터를 사용하려면 `core.async.generator`의 생성자(`Generator.from_fn`, `generator_from_fn`, `generator_unfold`, `generator_range`, `generator_repeat`, `generator_successors`)를 사용하거나 제너레이터 함수(`fn*`)를 정의하십시오.
:::

파서 주의 사항 하나: 반복 대상 위치에 직접 배치하면(`for v in gen{…}`) `{`가 루프 본문으로 해석되므로, 먼저 `let`에 제너레이터를 바인딩하거나 `(gen{…})`처럼 괄호로 감싸십시오. 이는 `if` 조건문의 레코드 리터럴과 동일한 모호성 해소 규칙입니다.

제너레이터 표현식은 이름 있는 이터레이터 타입을 정의하지 않고도 이터레이터를 반환하는 가장 간단한 방법입니다. `yield` 지점을 갖는 상태 기반 이터레이터의 경우에는 대신 제너레이터 함수(`fn*`)를 정의하십시오. **[함수 → 제너레이터 함수](/ko/docs/language/functions#generator-functions)**를 참조하십시오.

## 절 상세 설명 {#clauses-in-detail}

### `for` 절 {#for-clause}

리스트 컴프리헨션은 `for` 루프와 동일한 이터레이터 및 항목 타입을 사용합니다. 빌린 리스트를 순회하면 각 요소가 대여되므로, 호출자가 리스트의 소유권을 유지한 채로 표현식이 요소의 필드를 검사할 수 있습니다.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

여러 개의 `for` 절은 중첩됩니다(가장 왼쪽이 가장 바깥쪽입니다).

```verum
[(a, b)
    for a in xs
    for b in ys]       // xs × ys의 카테시안 곱
```

### `let` 절 {#let-clause}

중간 값을 바인딩하여 본문과 후속 절에서 값을 다시 계산하지 않도록 합니다.

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### `if` 절 {#if-clause}

필터링을 수행합니다. 앞선 모든 `for`/`let` 절이 스코프에 들어온 상태에서 실행됩니다.

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // 반지름 r인 원판
```

## 스트림 리터럴 {#stream-literals}

컴프리헨션 외에도 스트림은 흔히 쓰이는 형태를 위한 **리터럴** 문법을 제공합니다.

```verum
let fives  = stream[5, 5, 5, ...];       // 5의 무한 순환
let nats   = stream[0, 1, 2, ...];       // 패턴 감지: 0, 1, 2, 3, ...
let counts = stream[0..];                // 무한 증가 범위
let lazy_r = stream[0..100];             // 지연 평가 [0, 100)
let inc    = stream[0..=100];            // 지연 평가 [0, 100]
```

스트림 리터럴은 파서(`stream_literal_expr`)에서 허용되며 VBC(Verum 바이트코드) 로우어링도 갖추고 있으나, 현재 스트림 리터럴에 대한 독립 실행형 타입 추론에는 추가적인 타입 문맥이 필요합니다. 실행 가능한 스트림을 사용하려면 `core.async.stream`의 생성자(`iter`, `stream_once`, `stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`, `stream_unfold`, `interval`)를 사용하십시오([`stdlib/async`](/ko/docs/stdlib/async) 참조).

## 스트림 패턴 {#stream-patterns}

스트림 리터럴 및 컴프리헨션과 짝을 이루는 기능은 스트림 접두사에 대한 **패턴 매칭**입니다.

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest`는 남은 스트림(여전히 지연 평가됨)을 캡처하는 식별자입니다. `stream[...all]`은 요소를 소비하지 않고 전체 스트림을 바인딩합니다.

스트림 패턴은 요소를 **지연(lazily)** 소비합니다. `stream[a, b, ...rest]`는 정확히 두 개의 값만 가져오고 `rest`는 이후 반복을 위해 남겨 둡니다.

## 디슈가링 (내부 변환 원리) {#desugaring-for-the-curious}

컴프리헨션은 기반 이터레이터 프로토콜에 대한 중첩 호출과 동일합니다. 예를 들어 다음 코드는

```verum
[f(x) for x in xs if p(x)]
```

다음과 같이 디슈가링(desugaring)됩니다.

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

컴파일러는 리스트가 아닌 컨테이너(`Stream`, `Map`, `Set`, 그리고 존재 타입 `some I: Iterator`)에 대해서는 이 중첩 형태를 직접 생성합니다. 중간 `List`는 할당되지 않습니다.

## 언제 무엇을 선택해야 하는가 {#when-to-choose-which}

| 필요한 동작 | 사용할 형태 |
|---|---|
| 지금 즉시 메모리에 적재된 컬렉션 | **리스트 컴프리헨션** |
| 무한하거나 비용이 큰 입력 | **스트림 컴프리헨션** |
| 계산된 키로 색인되는 조회 구조 | **맵 컴프리헨션** |
| 중복 제거 | **집합 컴프리헨션** |
| 다른 콤비네이터에 전달할 이터레이터 | **제너레이터 표현식** |

## 문법 {#grammar}

[문법 레퍼런스](/ko/docs/reference/grammar-ebnf)에서 발췌한 정의입니다.

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## 관련 문서 {#see-also}

- **[패턴](/ko/docs/language/patterns)** — `for`/`let` 절에서의 구조 분해.
- **[함수 → 제너레이터](/ko/docs/language/functions#generator-functions)** — `fn*` 형태.
- **[`stdlib/async`](/ko/docs/stdlib/async)** — `Stream` API.
- **[`stdlib/collections`](/ko/docs/stdlib/collections)** — `List`, `Map`, `Set`.
