---
sidebar_position: 32
title: 한정자
description: "forall 및 exists — 보편 한정 표현식과 존재 한정 표현식."
locale: "ko"
canonicalId: "language/quantifiers"
canonicalSha256: "7e7194128ff50d6a"
slug: "/ko/docs/language/quantifiers"
---

# 한정자 {#quantifiers}

Verum은 정제 타입, `ensures` / `requires` 절, `@verify` 검사, 그리고 정리 선언문 등
표현식이 올 수 있는 곳이라면 어디서나 사용할 수 있는 **일급 한정자 표현식**(first-class quantifier expressions)인 `forall`과 `exists`를 제공합니다.
이들은 런타임 기본 연산이 **아니며**, 컴파일러가 검증기를 위해 SMT 항(term)으로 낮춰(lowering) 변환합니다.

## 세 가지 바인딩 형식 {#the-three-binding-forms}

```ebnf
forall_expr =
    'forall' , quantifier_bindings , '.' , expression ;

exists_expr =
    'exists' , quantifier_bindings , '.' , expression ;

quantifier_bindings =
    quantifier_binding , { ',' , quantifier_binding }
    | '(' , quantifier_binding , { ',' , quantifier_binding } , ')' ;

quantifier_binding =
    pattern , [ ':' , type_expr ] , [ 'in' , expression ]
    , [ 'where' , expression ] ;
```

이 문법은 다음 세 가지 표기 스타일을 하나로 통합합니다.

### 타입 기반 — *집합이 곧 타입인 경우* {#type-based-the-set-is-the-type}

```text
forall x: Int. x + 0 == x
exists y: Float. y * y == 2.0
```

각각 "모든 정수 `x`에 대해 `x + 0 == x`이다", "`y² = 2`를 만족하는 부동소수점 `y`가 존재한다"로 읽습니다.

### 컬렉션 기반 — *집합이 값인 경우* {#collection-based-the-set-is-a-value}

```text
forall x in xs. x > 0
exists u in users. u.is_admin()
```

각각 "`xs`의 모든 원소는 양수이다", "`users` 안에 관리자가 존재한다"로 읽습니다.

컬렉션 표현식은 반드시 `IntoIterator`를 구현해야 하며, 원소 타입은 자동으로 추론됩니다.

### 결합형 — *명시적 타입, 명시적 도메인* {#combined-explicit-type-explicit-domain}

```verum
forall x: Int in 0..100. x * 2 < 200
```

도메인의 타입이 모호할 때(제네릭, 리터럴, 슬라이스 범위 등) 유용합니다.

## 가드 — `where Q(x)` {#guards-where-q-x}

선택적인 `where` 절로 도메인을 필터링할 수 있습니다.

```text
forall x in items where x.is_valid(). x.score > 0
exists n: Int in 0..1000 where n % 7 == 0. n > 500
```

의미론적으로 `forall x in S where Q(x). P(x)`는 `∀ x∈S. Q(x) ⇒ P(x)`이고,
`exists x in S where Q(x). P(x)`는 `∃ x∈S. Q(x) ∧ P(x)`입니다.

## 다중 바인더 {#multiple-binders}

한정자는 쉼표로 구분된 바인딩 목록을 받을 수 있습니다.

```text
forall x: Int, y: Int. x + y == y + x

exists i in 0..xs.len(), j in 0..xs.len()
    where i != j. xs[i] == xs[j]     // list has a duplicate
```

뒤에 오는 바인더는 앞선 바인더를 참조할 수 있으며, 왼쪽에서 오른쪽으로 중첩됩니다.

```verum
forall i in 0..n, j in 0..i. a[i] >= a[j]    // sorted array
```

이는 명시적 중첩인 `forall i. forall j. ...`와 동일합니다.

## 허용되는 위치 {#where-they-are-allowed}

### 정제 타입 내부 {#in-refinements}

필드의 정제에 한정자를 사용하면 모든 값을 제약합니다.

```verum
type SortedList is List<Int>
    where forall i in 0..self.len()-1. (self)[i] <= (self)[i+1];

type UniqueIds is List<Id>
    where forall i in 0..self.len(), j in 0..self.len()
           where i != j. (self)[i] != (self)[j];
```

:::note{title="괄호를 사용하는 이유와 한 줄로 작성해야 하는 이유"}

한정자 본문 안의 `self[i]`는 `unexpected operator '=='` 오류로 거부되지만,
한정자가 없는 정제의 `self[0] == 1`과 한정자 안의 매개변수 `xs[i]`는 모두 파싱됩니다.
현재 동작하는 두 가지 표기는 `(self)[i]`와 `self.get(i)`입니다. 또한 바인더 목록은 반드시 한 줄에 작성해야 합니다.
`forall i in …,` 다음에 `j in …`을 다음 줄에 쓰면 거부됩니다.

:::

:::caution{title="TYPE 위치의 한정 정제는 아직 파싱되지 않습니다"}
한정자 자체와 `where` 자체에는 문제가 없으나, 타입 위치에서 이 둘을 함께 쓰는 구문을 파서가 아직 받아들이지 못합니다.

    type C is Int where value > 0;                        parses
    fn f(..) where ensures (forall i in 0..3. xs[i] > 0)  parses
    type D is List<Int> where forall i in 0..3. self[i] > 0;
      -> error<E018>: Parse error: unexpected operator `>`,
                      expected operator `=>`

`grammar/verum.ebnf`는 이를 허용합니다. `value_where_clause = 'where', ['value'], refinement_expr`이고
`refinement_expr = expression`이며 한정자 역시 표현식이기 때문입니다. 따라서 문법 명세와 본 문서는 일치하며,
현재 파서만 이를 따라가지 못한 상태입니다.

파서가 이를 지원하기 전까지는 아래 절에서 설명하는 것처럼 값을 생성하거나 소비하는 함수의
`requires` / `ensures`에 한정 형식을 작성하십시오. 이 위치에서는 정상적으로 파싱되고 검사됩니다.
:::

### `requires` / `ensures` 내부 {#in-requires-ensures}

함수의 사전 조건과 사후 조건에서 사용합니다.

```verum
fn dedup<T: Eq>(xs: &List<T>) -> List<T>
    where ensures forall x in result.
                    (xs.contains(x)) &&
                    count(result, x) == 1
{
    ...
}
```

### `@verify` 내부 {#in-verify}

SMT 기반 명세 검사에서 사용합니다.

```verum
@verify(formal)
fn all_positive(xs: &List<Int>) -> Bool
    where ensures result == (forall x in xs. x > 0)
{
    xs.iter().all(|x| **x > 0)
}
```

### 정리 및 보조정리 내부 {#in-theorems-and-lemmas}

증명 DSL에서도 일상적으로 사용됩니다([proof-dsl](/ko/docs/language/proof-dsl) 참고).

```verum
theorem sum_nonneg(xs: &List<Int>)
    requires forall x in xs. x >= 0
    ensures  xs.sum() >= 0
{
    proof by induction xs
}
```

## 바인더로서의 패턴 {#patterns-as-binders}

바인더는 단순 식별자가 아니라 **패턴**이므로 구조 분해가 가능합니다.

```text
forall (k, v) in map. v > 0
forall Entry { id, priority } in queue. priority >= 0
```

한정자 바인딩 절이 문법의 `pattern` 생성 규칙을 사용하기 때문에 이와 같이 동작합니다.

## `.` 구분자 {#the-separator}

한정자의 본문은 `.`(마침표 문자)으로 시작합니다. 이는 바인더 목록과 본문 사이의 파싱 모호성을 없애기 위해
항상 필수입니다.

```verum
forall x: Int. x * 2 == x + x        // ok
forall x: Int x * 2 == x + x         // parse error — need `.`
```

## 의미론과 종료성 {#semantics-and-termination}

한정자는 **순수 논리**이며 런타임 실행 모델을 갖지 않습니다.
Verum은 한정자를 실행하려 하지 않고 검증만 수행합니다.

- **유한** 컬렉션(`in` 형식)에 대해서는 SMT 솔버가 일반적으로 한정자를 논리곱(conjunction)이나 논리합(disjunction)으로 전개합니다.
- **무한** 타입(예: `Int`)에 대해서는 검증기가 SMT 이론(`QF_LIA`, `QF_NIA`, `QF_LRA`, 배열 등)에 의존하여 목표를 해소합니다.

SMT 라우터가 해소를 포기하는 경우 `@verify(thorough)`(병렬 포트폴리오)로 전환하거나
[proof-dsl](/ko/docs/language/proof-dsl)을 통해 명시적 증명을 작성하는 것을 고려하십시오.

## SMT 솔버가 풀 수 있는 한정자 작성하기 {#writing-quantifiers-that-the-smt-solver-can-solve}

몇 가지 실용적인 원칙은 다음과 같습니다.

1. **유계 도메인(bounded domain)을 우선 사용하십시오.** `forall i in 0..n. ...`은 거의 항상 `forall i: Int. (0 <= i && i < n) => ...`보다 풀기 쉽습니다.
2. **중첩 한정자를 풀어내십시오.** 선택이 `i`와 무관하다면 `forall i. exists j. P`보다 `exists j. forall i. P`가 더 다루기 쉽습니다.
   수학적으로 허용된다면 순서를 바꾸십시오.
3. **정제 타입을 사용해 한정자를 생략하십시오.** `List<Int> { forall x in self. x > 0 }`와 같은 타입은
   한정자를 타입 경계로 밀어 올려, 모든 호출 지점에서 사전 조건을 생략할 수 있게 합니다.
4. **사후 조건에서 `exists` 사용을 피하십시오.** `ensures`에 포함된 `exists`는 **스콜렘화(skolemisation)**를 유발하므로
   솔버가 증인(witness)을 직접 구성해야 합니다. 가능하면 증인을 직접 제공하십시오.

## 표기법 요약 {#notation-cheatsheet}

| ∀ / ∃ 형식                     | Verum 문법                               |
|--------------------------------|------------------------------------------|
| `∀x: T. P(x)`                  | `forall x: T. P(x)`                      |
| `∃x: T. P(x)`                  | `exists x: T. P(x)`                      |
| `∀x ∈ S. P(x)`                 | `forall x in S. P(x)`                    |
| `∃x ∈ S. P(x)`                 | `exists x in S. P(x)`                    |
| `∀x ∈ S. Q(x) ⇒ P(x)`          | `forall x in S where Q(x). P(x)`         |
| `∃x ∈ S. Q(x) ∧ P(x)`          | `exists x in S where Q(x). P(x)`         |
| `∀x y. P(x, y)`                | `forall x, y. P(x, y)`                   |
| `∀i. ∀j. 0 ≤ j < i < n ⇒ …`    | `forall i in 0..n, j in 0..i. ...`       |

## 참고 {#see-also}

- **[정제 타입](/ko/docs/language/refinement-types)**
- **[증명 DSL](/ko/docs/language/proof-dsl)** — 정리, 전술(tactic)
- **[의존 타입](/ko/docs/language/dependent-types)** — Π/Σ
- **[verification/smt-routing](/ko/docs/verification/smt-routing)**
