---
sidebar_position: 10
title: 전술 카탈로그
description: 모든 내장 전술 — 시그니처, 의미론, 상황별 선택 기준.
locale: "ko"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/ko/docs/reference/tactics"
---

# 전술 카탈로그 {#tactic-catalogue}

전술(tactic)은 Verum 증명 DSL의 동사입니다. 전술은 증명 상태 — 각각 가설 컨텍스트를 가지는 0개 이상의 열린 목표(open goals) — 를 새로운 증명 상태로 변환합니다. `proof by T`는 `T`가 증명 상태의 목표를 0개로 만들 때 성공합니다.

이 문서는 모든 **내장** 전술에 대한 레퍼런스입니다. DSL 문법은 [증명 DSL](/ko/docs/language/proof-dsl)을 참조하십시오.

문법:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## 빠른 시작 {#quick-start}

실행 가능한 `fn main()`과 함께 `theorem` 선언 내부에서 `proof by auto`를 사용하여 산술 항등식을 자동으로 증명합니다:

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## 자명한 전술 {#trivial-tactics}

### `trivial` {#trivial}

`true`, `0 <= 0`, `forall x: Unit. x == ()`, 그리고 단순한 반사적 등식처럼 정의상 참인 목표를 해결합니다.

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

목표가 현재 가설 중 하나와 **정확히** 일치하면 목표를 닫습니다.

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

가설에 논리적 모순(예: `h: False`, 또는 `a > b`와 `a <= b`가 함께 존재)이 포함되어 있으면 모든 목표를 닫습니다.

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## 도입 전술 {#introduction-tactics}

### `intro` {#intro}

목표에서 변수나 가설 하나를 도입합니다:

- `forall x: T. P(x)` → 컨텍스트에 `x: T`를 두고 목표를 `P(x)`로 바꿉니다.
- `P -> Q` → 컨텍스트에 `h: P`를 두고 목표를 `Q`로 바꿉니다.

```text
// 목표: forall n: Int. n == n
proof {
    intro n;
    // 현재 상태: n: Int, 목표: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

목표가 더 이상 `forall`이나 함의(implication)가 아닐 때까지 `intro`를 반복합니다. 흔히 쓰이는 첫 단계 전술입니다.

### `exact(term)` {#exact-term}

정확한 증명 항(proof term)을 직접 제공합니다 — 호출자가 증인(witness)을 가지고 있을 때 사용합니다.

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

보조정리(lemma)나 가설을 적용합니다. 목표를 보조정리의 결론과 매칭하고, 남은 전제들이 새로운 하위 목표(subgoal)가 됩니다. 전술 백엔드는 추론된 동일한 인자들을 결론과 모든 전제에 대입합니다. 선언된 보조정리 매개변수만 추론될 수 있으며, 함수와 술어 이름은 고정된 상태로 유지됩니다. 명시적 인자들은 표현식 구조를 유지하며 선언된 항수와 일치해야 합니다. 목표에 맞추기 위해 다른 추론값으로 대체할 수 없습니다. 존재 양화 바인더(existential binders)는 보편 인스턴스화 가능한(universally instantiable) 보조정리 매개변수가 아닙니다.

```text
// 목표: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## 단순화 전술 {#simplification-tactics}

### `simp` {#simp}

재작성(rewrite) 기반 단순화기입니다. 내장 단순화 보조정리 집합과 스코프 내 등식을 고정점에 도달할 때까지 적용합니다.

```text
proof by simp
```

`simp`는 대수적 항등식, 자명한 컨테이너, 표준 라이브러리 보조정리에 대해 가장 먼저 시도해 볼 전술입니다.

Verum에는 이름 있는 인자 호출 문법이 없습니다. 단순화에 추가 보조정리를 제공하려면 `simp_with([lemma1, lemma2])`를 사용하십시오. 전술 백엔드는 특정 가설의 변환을 검증할 수 있을 때까지 `simp at hypothesis`를 거부하며, 요청된 연산 대신 전개(unfolding)나 목표 단순화로 대체하지 않습니다.

### `unfold(name)` {#unfold-name}

정의를 한 단계 확장합니다. 불투명성(opacity) 때문에 `simp`가 진행을 거부할 때 유용합니다:

```text
proof {
    unfold is_sorted;          // 술어 전개
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

주어진 등식을 사용하여 목표를 왼쪽에서 오른쪽으로 재작성합니다(`rewrite` 또는 짧은 별칭 `rw`). 오른쪽에서 왼쪽(역방향)으로 재작성하려면 등식 항 앞에 `<`를 배치합니다(`rewrite < eq`). 증명 백엔드가 지원하는 경우 선택적 `at hyp` 절로 특정 가설을 대상으로 지정할 수 있습니다.

```text
proof {
    rewrite add_comm(a, b);    // `a + b`를 `b + a`로 치환
    rewrite < add_zero(a);     // 역방향
    simp
}
```

## 산술 전술 {#arithmetic-tactics}

### `omega` {#omega}

**프레스버거 산술(Presburger arithmetic)** — `+`, `−`, 상수 곱셈, `<`, `≤`, `=`, `≠` 및 양화사를 포함하는 선형 정수 산술에 대한 결정 절차입니다.

다음과 같은 목표를 해결합니다:

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

비선형 목표(`a * b == b * a`는 실패할 수 있으며, `a * a >= 0`은 실패함)는 해결하지 **못합니다**. 이러한 경우에는 `ring`을 사용하십시오.

### `ring` {#ring}

가환환(commutative rings)에서의 등식을 결정합니다 — `Int`, `Float`, `Rational` 및 사용자 정의 환에서의 다항식 항등식입니다.

```verum
proof by ring          // (a + b)² = a² + 2ab + b²에 대해 사용
```

### `field` {#field}

`ring`과 유사하지만 체(fields) 위에서 동작하여 0이 아닌 수로의 나눗셈을 허용합니다. 분모가 0이 아니라는 가설이 필요합니다.

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## 구조적 전술 {#structural-tactics}

### `induction(target)` {#induction-target}

레거시 전술 백엔드는 부호 있는 정수 귀납법(signed integer induction)을 지원합니다. 0에서의 의무(obligation), 음이 아닌 `k`에 대한 `k + 1`에서의 의무, 그리고 양이 아닌 `k`에 대한 `k - 1`에서의 의무를 생성합니다. 정리의 선행 조건(precondition)은 각 대상에 대입되며, 무관한 선행자(predecessor)에는 부여되지 않습니다.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

생성된 모든 의무에는 분기가 필요합니다. 작성된 분기 증명은 원래 목표가 자동으로 결정 가능한지 여부와 관계없이 검사됩니다. `have`는 실제 생성된 컨텍스트로부터 증명되어야 하며, 귀납 가설을 임의로 만들어낼 수 없습니다. 이름 있는 생성자 패턴, 일반 구조적 귀납법, 강한 귀납법(strong induction), 정초 귀납법(well-founded induction)은 이 백엔드가 아직 제공하지 않는 검사된 타입 제거자(checked typed eliminators)를 필요로 하므로 명시적으로 거부됩니다.

### `cases(target)` {#cases-target}

이름 있는 전술은 불리언 매개변수나 선언적(disjunctive) 가설을 분할할 수 있습니다. 구조화된 `cases`는 바인딩이 없는 리터럴 패턴이나 명시적 술어를 사용합니다. 가드 완전성(guard coverage)을 증명해야 하며 모든 분기에서 원래의 결론을 확립해야 합니다. 바인더와 생성자 패턴은 별도의 타입화된 대응 증거(typed correspondence evidence)를 필요로 합니다.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

강력한 구조적 탐색 전술입니다 — `intro`들, `cases`, `simp`, `assumption`, 그리고 유계된 보조정리 적용 집합을 시도합니다. `auto`로는 부족하지만 목표가 여전히 명제적이거나 단순하게 양화되어 있을 때 가장 적합합니다.

## 자동화 {#automation}

### `auto` {#auto}

핵심 자동 전술입니다. `intros`, `simp`, `assumption`, `omega`, 그리고 스코프 내 보조정리에 대한 유계 탐색을 결합합니다. `@verify(formal)` 함수에서 전술을 지정하지 않았을 때의 기본값입니다.

`auto`는 **매개변수를 받지 않습니다** — `tactic auto() { auto }`. 전달할 `depth`, `lemmas`, `timeout` 설정이 없으며, 언어 자체에 이름 있는 인자 호출 형식(named-argument call form)이 전혀 없습니다. `grammar/verum.ebnf`의 `arg_list`는 표현식 목록이므로, `auto(depth = 8)`은 `depth = 8`을 대입식으로 파싱하고 `unbound variable: depth` 오류로 실패합니다.

라이브러리에서 전술에 변형을 주는 방식은 옵션 묶음(options bag)이 아니라 **별도의 전술**을 제공하는 것입니다 — `simp()` 옆의 `simp_with(lemmas)`, `intro()` 옆의 `intro_as(name)`, `destruct(var)` 옆의 `destruct_as(...)`와 같습니다. 탐색에 추가 보조정리를 포함하려면 이름을 지정하십시오:

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

목표를 SMT 계층 — 라우터가 선택한 단일 어댑터 또는 포트폴리오 — 으로 넘깁니다. [verification/smt-routing](/ko/docs/verification/smt-routing)을 참조하십시오.

```text
proof by smt
```

`smt` 역시 매개변수를 받지 않습니다 — `tactic smt() { smt }`. 백엔드, 논리(logic), 제한 시간은 호출 인자가 아니라 라우터가 결정합니다. 무엇이 이를 결정하는지는 [verification/smt-routing](/ko/docs/verification/smt-routing)을 참조하십시오.

## 큐비컬 타입 이론 {#cubical-type-theory}

### `cubical` {#cubical}

큐비컬 타입 이론의 `transport`, `hcomp`, 그리고 일관성 법칙(coherence laws)을 통해 큐비컬 추론으로 등식을 해결합니다. `HottPath<T>(a, b)` 경로가 포함된 증명에 필요합니다.

[verification/cubical-hott](/ko/docs/verification/cubical-hott)를 참조하십시오.

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## 범주론 {#category-theory}

### `category_simp` {#categorysimp}

가환 도표와 범주론적 항등식을 단순화합니다. `id ; f = f`, `f ; (g ; h) = (f ; g) ; h`, 함자 법칙(functor laws), 모나드 법칙(monad laws), 수반 법칙(adjunction laws)을 알고 있습니다.

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

`core.math.tactics`에 `tactic category_law<C: Category>()`로 선언되어 있습니다(값 매개변수 없음). 법칙 이름 인자를 받지 않고 범주론적 목표에 따라 자동으로 디스패치하여 항등 법칙, 결합 법칙, 함자/모나드 법칙을 적용합니다.

### `descent_check` {#descentcheck}

덮개 범주(category of covers) 위의 구성이 일관성을 유지하는지 검증합니다 — 층 이론(sheaf-theoretic) 및 스킴 이론(scheme-theoretic) 검증 컨텍스트에서 사용됩니다.

## 조합기 {#combinators}

### `;` (순차 실행) {#sequencing}

전술들을 순서대로 실행합니다. 자주 쓰이는 관용구입니다:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

`t`가 실패하면(목표를 변경하지 못하거나 오류가 발생하면), 대신 `t2`를 실행합니다.

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

`try { t } else { trivial }`의 축약형입니다 — `t`가 아무 일도 하지 못하더라도 절대 실패하지 않습니다.

### `repeat { t }`와 `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }`는 진전이 멈출 때까지 `t`를 적용합니다(`TacticExpr::Repeat(Heap<TacticExpr>)`). 유계 형태인 `repeat(n) { t }`는 `grammar/verum.ebnf`에 예약되어 있으며 아직 `verum_fast_parser`나 전술 평가기에서 허용되지 않습니다.

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

각 `t_i`를 순서대로 시도하며, 처음 성공하는 전술이 선택됩니다. 모두 실패하면 `first`가 실패합니다.

```text
proof by first {
    omega ;         // 비용이 낮고 자주 동작함
    ring ;
    smt             // 최후의 수단인 무거운 절차
}
```

### `all_goals { t }` {#allgoals-t}

앞선 전술이 생성한 각 하위 목표에 `t`를 적용합니다:

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

구현된 인덱스 없는 형태는 활성 목표에 `t`를 적용합니다. 명시적 목표 스택에 걸친 인덱스 기반 선택은 이 전술 표면에서 지원되지 않으므로, 분기를 선택하기 위해 `focus(i)`에 의존하지 마십시오. 분기마다 다른 증거가 필요할 때는 명시적인 검사된 `case` 본문을 사용하십시오.

## 사용자 정의 전술 {#user-defined-tactics}

:::caution{title="tactic 본문은 파싱되지만 검사되지 않습니다"}

이름 해석과 타입 검사는 `tactic` 본문 내부로 진입하지 않습니다. 동일한 두 줄이 `fn` 내부에서는 거부되고 `tactic` 내부에서는 허용됩니다:

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

파서는 본문에 진입하므로 구문적 손상만 포착됩니다. 따라서 전술을 포함한 파일에 대한 `verum check`가 깨끗하게 통과하더라도 전술 본문이 무엇을 참조하는지 또는 타입이 일치하는지에 대해서는 아무것도 보장하지 않습니다. 이 문서의 본문들은 형태의 예시로 읽으시고, 직접 전술을 작성할 때는 컴파일러의 도움을 기대하지 마십시오.

:::

`tactic name<generics>(params) { body }`는 내장 전술과 사용자 정의 전술을 조합하는 전술을 선언합니다. 전술은 다형적이고 타입이 지정되며 구조화되어 있습니다 — 기본값이 있는 타입 지정 매개변수와 열린 타입 변수를 받을 수 있으며, 일반적인 조합기 외에도 `let`, `match`, `if`, 및 `fail`을 사용하여 증명 탐색을 구성할 수 있습니다.

### 최소 형태 {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### 제네릭 전술 {#generic-tactics}

전술은 타입으로 매개변수화할 수 있습니다 — 한 번 작성하여 이론의 모든 모델에 걸쳐 적용하는 데 필수적입니다:

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

호출 지점에서는 꺾쇠 괄호로 타입 인자를 전달합니다: `category_law<C>()`, `functor_law<F.Source>()`.

### 타입이 지정된 매개변수 {#typed-parameters}

매개변수는 고전적인 *카인드(kind)* 형식(`Expr`, `Type`, `Tactic`, `Hypothesis`, `Int`, `Prop`)과 임의의 구체 타입을 모두 허용합니다. 선택적 기본값은 `= expr`로 제공합니다:

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle은 등록된 메타 함수가 아닙니다"}

`@llm_oracle`은 `verum_ast::meta_fn::REGISTRY`에 등록되어 있지 않습니다. 일반 표현식 위치에서 알 수 없는 `@name(...)`을 호출하면 `error<E0410>: unknown meta-function` 오류로 거부됩니다. (`TacticProp`을 사용하는 `core/math/tactics.vr` 같은) `tactic` 본문 내부에서는 본문이 타입 검사 없이 파싱됩니다. 위 블록은 오라클 전술의 의도된 형태로만 읽으시기 바라며, 아래의 매개변수 카인드 표에는 영향을 주지 않습니다.
:::

| 매개변수 카인드 | 의미                                                     |
|----------------|-------------------------------------------------------------|
| `Expr`         | 임의의 표현식 — 있는 그대로 바인딩되어 본문에 대입됨     |
| `Type`         | 타입 표현식                                            |
| `Tactic`       | 고차 전술(전술을 인자로 받는 전술)         |
| `Hypothesis`   | 스코프 내의 가설을 가리키는 단순 식별자     |
| `Int`          | 정수 리터럴                                          |
| `Prop`         | 일급 명제                                   |
| *임의의 타입*     | 임의의 타입이 지정된 매개변수 — `Float`, `List<T>`, `Maybe<U>`, …|

### 구조화된 전술 본문 {#structured-tactic-bodies}

전술 본문은 조합기의 나열뿐만 아니라 지역 상태를 이어가고 값에 따라 분기할 수도 있습니다:

- `let name: T = expr;` — Lean의 모나딕 `let x ← …`와 유사한 지역 바인딩입니다. 바인딩된 값은 전술 시퀀스의 나머지 부분에서 사용할 수 있습니다.
- `match scrutinee { P => tactic, … }` — 패턴 기반 분기입니다. 각 분기는 완전한 전술 표현식입니다.
- `if cond { t1 } else { t2 }` — 조건부 전술 실행입니다.
- `fail("reason")` — 진단 메시지와 함께 이 증명 분기를 중단합니다. 복구를 위해 감싸고 있는 `try`/`first` 조합기로 전달됩니다.

### 문법 {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## 치트 시트: 상황별 전술 선택 {#cheat-sheet-when-to-reach-for-which}

| 목표 종류                                   | 첫 번째 시도       | 대체 수단           |
|---------------------------------------------|-----------------|--------------------|
| 자명한 등식                            | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| 선형 정수 산술                   | `omega`         | `smt`              |
| 다항식 항등식                         | `ring`          | `field`, `smt`     |
| 부호 있는 정수 귀납법                    | `induction`     | 생성된 각 의무에 대해 `auto` |
| 단발성 경우의 수 분할(case split)                         | `cases`         | `blast`            |
| 알려진 보조정리로 재작성                    | `rewrite`       | `simp_with([...])` |
| 명명된 정의 전개                   | `unfold`        | `simp`             |
| 미지 — 일반 SMT 이론                 | `smt`           | `auto`             |
| 큐비컬 경로 / HoTT                         | `cubical`       | —                  |
| 범주 / 함자 / 모나드 법칙              | `category_simp` | `category_law`     |
| "증인이 있음"                           | `exact`         | `apply`            |
| "보편 양화사 및 함의 제거"     | `intros`        | `auto`             |
| 잘 모를 때 — 엔진이 시도하도록 맡김        | `auto`          | `smt`, `blast`     |

## 참고 항목 {#see-also}

- **[증명 DSL](/ko/docs/language/proof-dsl)** — theorem/lemma/axiom 선언, `calc`, 구조화된 증명.
- **[verification/smt-routing](/ko/docs/verification/smt-routing)** — `smt`가 단일 어댑터와 포트폴리오 중 무엇을 선택하는지 설명합니다.
- **[verification/cubical-hott](/ko/docs/verification/cubical-hott)** — `cubical` 전술에 대한 심층 설명.
- **[cookbook/calc-proofs](/ko/docs/cookbook/calc-proofs)** — calc 체인 예시.
