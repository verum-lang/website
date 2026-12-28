---
sidebar_position: 33
title: 활성 패턴
description: F# 스타일의 사용자 정의 패턴 — 전체 패턴, 부분 패턴, 매개변수화 패턴.
locale: "ko"
canonicalId: "language/active-patterns"
canonicalSha256: "fbf608ccaf50d61f"
slug: "/ko/docs/language/active-patterns"
---

# 활성 패턴 {#active-patterns}

**활성 패턴(Active pattern)**은 사용자 정의 `match` 분기입니다. 생성자 패턴처럼
보이고 동작하지만, 매칭 로직은 일반 함수 본문으로 작성됩니다. 즉, 매처(matcher)가
매칭 여부와 방식을 결정하기 전에 입력을 계산하거나, 파싱하거나, 조사할 수 있습니다.

이 문서에서는 다음을 설명합니다:

- 활성 패턴을 **선언**하는 방법 (`pattern …`).
- `match` 분기에서 활성 패턴을 **사용**하는 방법.
- **전체(total)** 패턴과 **부분(partial)** 패턴의 차이.
- 패턴 조합자 (`&`, `|`).

## 빠른 시작 {#quick-start}

실행 가능한 Verum에서 사용자 정의 패턴 뷰를 깔끔하게 모델링하기 위해 전체(total) 합 타입 분류기를 실행해 보십시오:

```verum
/// Executable classifier helper pairing `match` with custom parity decomposition.
type Parity is Even(Int) | Odd(Int);

fn classify_parity(n: Int) -> Parity {
    if n % 2 == 0 { Parity.Even(n / 2) } else { Parity.Odd(n) }
}

fn main() {
    let half = match classify_parity(14) {
        Parity.Even(k) => k,
        Parity.Odd(_) => -1,
    };
    assert_eq(half, 7);
    print(f"active-patterns parity split: 14 = 2 * {half}");
}
```

## 첫 번째 예제 {#a-first-example}

관용적인 F# 스타일의 "짝수" 패턴입니다:

```verum
pattern Even(n: Int) -> Bool = n % 2 == 0;

fn describe(n: Int) -> Text {
    match n {
        0 => "zero",
        Even() => f"{n} is even",
        _ => f"{n} is odd",
    }
}
```

선언 `pattern Even(n: Int) -> Bool = n % 2 == 0;`은 다음과 같이 읽습니다:
*"`Even`은 `Int`를 받아 `n % 2 == 0`일 때 매칭되는 패턴입니다."*

`match` 분기에서 `Even()`에는 괄호 인자가 없습니다. `n` 자체가 매칭 대상이기
때문입니다. 빈 괄호는 이 패턴이 **전체** 패턴임을 나타냅니다. 즉, 항상 참/거짓
결정만 내리며 하위 값을 추출하지는 않습니다.

## 선언 문법 {#declaration-grammar}

```ebnf
pattern_def         = visibility , 'pattern' , identifier , [ generics ]
                    , [ pattern_type_params ]
                    , '(' , pattern_params , ')'
                    , '->' , type_expr , '=' , expression , ';' ;

pattern_type_params = '(' , param_list , ')' ;   (* 패턴용 매개변수 *)
pattern_params      = [ param , { ',' , param } ] ;  (* 매칭 대상 *)
```

패턴의 **반환 타입**이 패턴의 종류를 결정합니다:

| 반환 타입 | 종류 | 의미 |
|---|---|---|
| `Bool` | 전체(Total) | 대상이 매칭되는지 여부. 추출 값 없음. |
| `Maybe<T>` | 부분(Partial) | 대상이 매칭되면 `T` 값을 추출. |

## 전체 패턴 {#total-patterns}

`Bool`을 반환합니다. 조건을 패턴으로 검사할 때 사용합니다:

```verum
pattern Positive(n: Int) -> Bool = n > 0;
pattern Empty(t: &Text) -> Bool  = t.is_empty();

match number {
    Positive() => handle_positive(number),
    _ => handle_nonpositive(number),
}
```

`&` 패턴-AND와 결합하면 조합하여 사용할 수 있습니다:

```verum
match number {
    Positive() & Even() => "positive even",
    Positive() & _      => "positive odd",
    _                   => "nonpositive",
}
```

`&`는 **두** 패턴이 모두 매칭될 때 매칭됩니다. `|`(또는-패턴)와 달리 `&`는
분기를 만들지 않으며, 동일한 대상을 두 조건에 순차적으로 통과시킵니다.

## 매개변수화 패턴 {#parameterised-patterns}

패턴은 매칭 대상 외에도 매칭 위치에서 전달받는 **패턴 매개변수(pattern
parameters)**를 가질 수 있습니다. 문법은 두 개의 괄호 그룹을 사용합니다:

```verum
//                       패턴 매개변수         매칭 대상
//                           ↓                     ↓
pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;

match temperature {
    InRange(60, 72)() => "comfortable",
    InRange(0, 32)() => "freezing",
    InRange(90, 130)() => "hot",
    _ => "extreme",
}
```

**첫 번째** 괄호 그룹이 패턴 매개변수이고, **두 번째**가 매칭 대상입니다.
전체 매개변수화 패턴은 `match` 분기에서 항상 이중 괄호를 사용합니다: `InRange(0, 100)()`.

:::caution{title="패턴 매개변수는 파싱되지만 아직 타입 검사에 연결되어 있지 않습니다"}

파서는 두 개의 괄호 그룹을 사용하는 매개변수화 문법(`pattern Name(p: T)(subject: U)`)을
허용하지만, 현재 `PatternDecl`을 구성할 때 첫 번째 매개변수 그룹을 버리며,
`verum_types`는 매칭 대상 매개변수만 등록합니다. 매개변수 바인딩이 검사 및
로우어링 단계까지 연결될 때까지는 값으로 매개변수화되는 술어에 대해 매개변수
없는 전체/부분 활성 패턴이나 `match` `if` 가드를 사용하십시오.

:::

## 부분 패턴 {#partial-patterns}

`Maybe<T>`를 반환하는 패턴은 **부분(partial)** 패턴입니다. 매칭에 성공하면
`match` 분기에서 바인딩할 수 있는 `T`를 생성합니다:

```verum
pattern ParseInt(s: &Text) -> Maybe<Int> = s.parse_int().ok();

match input {
    ParseInt()(n) => print(f"parsed {n}"),
    _ => print("not a number"),
}
```

두 번째 괄호 `(n)`에는 **바인딩 패턴(binding pattern)**이 들어갑니다. 즉,
부분 패턴이 추출한 값을 바인딩하는 일반 패턴입니다.

매개변수화 부분 패턴도 동일한 방식으로 동작합니다:

```verum
mount core.text.regex.Regex;

pattern RegexMatch(re: Text)(s: &Text) -> Maybe<List<Text>> =
    match Regex.new(re) {
        Result.Ok(compiled) => compiled.captures(s.clone()),
        Result.Err(_) => Maybe.None,
    };

fn describe(email: &Text) {
    match email {
        RegexMatch("^([^@]+)@([^@]+)$")(groups) =>
            print(f"user = {groups[1]}, domain = {groups[2]}"),
        _ => print("invalid email"),
    }
}
```

매개변수가 없는 간결한 형태는 다음과 같습니다:

```verum
pattern HeadTail<T>(xs: &List<T>) -> Maybe<(T, List<T>)> =
    if xs.is_empty() { Maybe.None }
    else { Maybe.Some((xs[0], xs.slice(1, xs.len()))) };

match items {
    HeadTail()((h, t)) => process(h, t),
    _ => handle_empty(),
}
```

## 중첩 위치에서 패턴 사용하기 {#using-patterns-in-nested-positions}

활성 패턴은 `match`의 최상위 수준뿐만 아니라 **패턴이 올 수 있는 모든 곳**에
사용할 수 있습니다:

```verum
let [Positive() & Even() & first, ..] = numbers
    else { fallback() };

for (InRange(0, 255)() & byte, offset) in stream.enumerate() {
    write_at(offset, byte);
}

if let ParseInt()(n) = text.trim() && n > 100 {
    print(f"big number: {n}");
}
```

활성 패턴은 구조 분해, `let else`, `if let` 체인, 스트림 패턴과 자유롭게 조합됩니다.

## 가드와의 상호작용 {#interaction-with-guards}

활성 패턴은 `match` 분기의 `if` 가드 사용을 대부분 대체합니다. 두 형태는 서로
대체 가능하지만 서로 다른 의도를 전달합니다:

```verum
// 가드 형태: 조건이 임시적이며 이 분기에만 국한됩니다.
match n {
    x if x > 0 && x % 2 == 0 => "positive even",
    _ => "other",
}

// 활성 패턴 형태: 조건에 이름이 부여되어 재사용 및 조합이 가능합니다.
match n {
    Positive() & Even() => "positive even",
    _ => "other",
}
```

조건을 재사용하거나 여러 곳에서 사용한다면 활성 패턴을, 일회성 검사에는 가드를
사용하는 것이 좋습니다.

## 가시성 {#visibility}

`public pattern`은 다른 최상위 항목과 마찬가지로 외부로 내보내집니다. 비공개(private)
패턴은 모듈 지역 범위를 가집니다. 액티브 패턴은 항상 최상위 선언입니다 —
`implement` 블록은 `pattern` 항목이 아니라 함수, 연관 타입, 상수, 증명 절만
허용합니다 — 따라서 제네릭 타입을 대상으로 하는 패턴은 자체 타입 매개변수를
선언합니다:

```verum
public pattern Sorted<T: Ord>(xs: &List<T>) -> Bool =
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1];

match numbers {
    Sorted() => "already sorted",
    _ => "needs sort",
}
```

## 제네릭 패턴 {#generic-patterns}

패턴은 대상 타입에 대해 제네릭일 수 있습니다:

```verum
pattern NonEmpty<T>(xs: &List<T>) -> Bool = !xs.is_empty();
pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();

match list {
    First()(hd) => process(hd),
    _ => handle_empty(),
}
```

타입 매개변수는 일반 제네릭 문법(꺾쇠괄호)으로 선언합니다.

## 완전성 검사 {#exhaustiveness}

활성 패턴은 완전성 검사기(exhaustiveness checker)에 대해 **불투명(opaque)**합니다.
컴파일러는 일반적으로 일련의 활성 패턴이 모든 경우를 포괄하는지 증명할 수 없습니다.
따라서 활성 패턴만 분기로 나열할 때는 포괄 분기 `_ =>`를 **반드시** 포함해야 합니다:

```verum
match n {
    Even() => "even",
    Odd()  => "odd",
    _ => unreachable(),      // Even과 Odd가 논리적으로 Int 전체를 포괄하더라도 필수입니다
}
```

`@verify(formal)` 함수에서 솔버가 분기의 완전성을 증명할 수 있으면 `unreachable()`
본문은 최적화 과정에서 제거됩니다. 자세한 내용은 [증명 DSL](/ko/docs/language/proof-dsl)을 참고하십시오.

## 선언 치트시트 {#declaration-cheatsheet}

| 형태 | 선언 | 매칭 위치 사용법 |
|---|---|---|
| 전체, 매개변수 없음 | `pattern Even(n: Int) -> Bool = n % 2 == 0;` | `Even()` |
| 전체, 매개변수 있음 | `pattern InRange(lo: Int, hi: Int)(n: Int) -> Bool = lo <= n && n <= hi;` | `InRange(0, 100)()` |
| 부분, 매개변수 없음 | `pattern Parse(s: &Text) -> Maybe<Int> = s.parse_int().ok();` | `Parse()(n)` |
| 부분, 매개변수 있음 | `pattern Match(re: Regex)(s: &Text) -> Maybe<Text> = re.find(s.clone());` | `Match(rx#"...")(g)` |
| 제네릭 부분 | `pattern First<T>(xs: &List<T>) -> Maybe<T> = xs.first();` | `First()(h)` |

## 문법 {#grammar}

```ebnf
pattern_def     = visibility , 'pattern' , identifier , [ generics ] , [ pattern_type_params ]
                , '(' , pattern_params , ')' , '->' , type_expr , '=' , expression , ';' ;

active_pattern  = identifier , active_pattern_tail ;
active_pattern_tail
    = '(' , ')'                                             (* 전체, 매개변수 없음 *)
    | '(' , ')' , '(' , pattern_list_nonempty , ')'         (* 부분, 매개변수 없음 *)
    | '(' , expression_list , ')' , '(' , [ pattern_list ] , ')' ;   (* 매개변수 있음 *)
```

## 참고 {#see-also}

- **[패턴](/ko/docs/language/patterns)** — 전체 패턴 문법.
- **[구조 분해](/ko/docs/language/destructuring)** — 바인딩에서의 패턴 형태.
- **[태그된 리터럴](/ko/docs/language/tagged-literals)** — `RegexMatch`에 자연스럽게
  전달할 수 있는 `rx#"..."`.
