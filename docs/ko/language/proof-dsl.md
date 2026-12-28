---
sidebar_position: 27
title: 증명 DSL
description: Verum에서의 정리, 보조정리, 전술(tactic), 계산적 증명.
locale: "ko"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/ko/docs/language/proof-dsl"
---

# 증명 DSL {#the-proof-dsl}

Verum의 증명 DSL은 정제 타입과 `ensures` 절을 넘어 형식 검증을 수행하기 위한 언어 수준 표면입니다.
이를 통해 소스 코드에 직접 정리를 서술하고 증명하며, 사용자 정의 전술(tactic)을 작성하고,
기계 검증 가능한 인증서(certificate)를 추출할 수 있습니다.

이 문서는 `theorem`, `lemma`, `axiom`, `corollary`, `tactic`, `calc` 및
구조화된 증명(`have`/`show`)의 문법과 의미론을 설명합니다. 전술 목록은
**[reference/tactics](/ko/docs/reference/tactics)**를, 엔진이 백엔드를 선택하는 방식은
**[verification/smt-routing](/ko/docs/verification/smt-routing)**을 참고하십시오.

:::caution{title="tactic 본문은 파싱되지만 검사되지 않습니다"}

이름 해석과 타입 검사는 `tactic` 본문 내부로 진입하지 않습니다.
똑같은 두 줄이 `fn` 내부에서는 거부되지만 `tactic` 내부에서는 허용됩니다.

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

파서가 본문 내부로 들어가기는 하므로 문법적 손상만 잡힙니다. 따라서 전술이 포함된 파일에 대해
`verum check`가 오류 없이 통과하더라도, 그 전술 본문이 무엇을 참조하는지 또는 타입이 일치하는지에 대해서는
아무것도 보장하지 않습니다. 이 페이지의 전술 본문들은 형태를 보여 주는 예시로 읽으시고,
직접 작성할 때에는 컴파일러의 도움을 기대하지 마십시오.

:::

## 빠른 시작 {#quick-start}

`proof by auto`로 자동 증명되는 `theorem`과 `lemma`를 서술하고, 구체적인 정수에서 항등식을 검사하는 실행 가능한 `fn main()`을 함께 작성합니다:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## 다섯 가지 선언 형식 {#five-declaration-forms}

### `theorem` — 정식 형태 {#theorem-the-canonical-form}

정리(`theorem`)는 증명이 수반된 이름 있는 명제입니다.

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- 매개변수 목록은 보편 한정되는 변수들을 지정합니다.
- `requires` / `ensures`는 사전 조건과 사후 조건을 서술합니다.
- 하나 이상의 `ensures` 절 뒤에 `: P`가 이어지면, 증명은 동일한 가정 아래에서 모든 사후 조건과 `P`를 함께 성립시켜야 합니다.
- `proof` 본문은 증명 항(proof term)으로, 전술 표현식, 명시적 항, 또는 구조화된 블록입니다.

### `lemma` — 보조 결과 {#lemma-auxiliary-results}

문법적으로는 `theorem`과 동일하며, 다른 증명 내부에서만 쓰이는 보조 도구 용도로 사용합니다.
보조정리(`lemma`)의 이름이 스코프 안에 있으면 전술 탐색(`auto`, `blast`, `smt`)에 참여합니다.

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — 증명되지 않은 가정 {#axiom-unproven-assumptions}

`axiom`은 증명 없이 명제를 선언합니다. 컴파일러는 이를 받아들이지만,
**certified** 검증 전략은 공리에 이행적으로(transitively) 의존하는 증명에 대해서는 종료를 거부합니다
(따라서 공리 사용이 가시화되고 감사될 수 있습니다).

공리의 본문은 매개변수에 대해 보편 한정되어 단언되는 명제입니다. `ensures`가 표준적인 작성 방식입니다.

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

의미론:

| 존재하는 절                     | 단언되는 명제                        |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ` (레거시)   | `R₁ ∧ … ∧ Rₖ` (ensures로 취급)       |
| 둘 다 없음                      | `true`                               |

공리는 신뢰 모델의 누수이므로 꼭 필요한 경우에만 신중히 사용하십시오.

#### 프로토콜 수준의 공리 {#protocol-level-axioms}

공리는 프로토콜 본문 안에도 둘 수 있습니다. 이 경우 공리는 프로토콜의 **이론(theory)**의 일부가 되며,
해당 프로토콜에 대한 모든 `implement` 블록은 각 공리에 대한 증명 의무를 지게 되어 프로토콜에 대한 모형론적(model-theoretic) 해석을 강제합니다.

> `implement P for T` 블록이 이론 `P`의 모형인 것은 `P`의 모든 공리가 `T`의 구체 연산 위에서 성립할 때뿐이다.

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

검증 중에는 모든 `implement P for T` 블록이 `P`의 각 공리를 `T`의 구체 연산에 대해 인스턴스화하고,
실패 시 닫힘(fail-closed) 방식으로 검사합니다.

- `implement` 블록 내부의 명시적인 `proof <name> by <tactic>;` 절은 반드시 `P`에 선언된 공리와 일치해야 하며(알 수 없는 이름은 거부됨),
  허용되지 않은 `admit`/`sorry` 없이 모든 하위 목표를 닫아야 합니다.
- 명시적 `proof` 절이 없는 프로토콜 공리는 검증 백엔드(`auto`)에 의해 자동으로 해소되며,
  법칙을 위반하는 구현은 조용히 수용되는 대신 반례와 함께 기각됩니다.

### `corollary` — 따름정리 {#corollary-consequences}

따름정리(`corollary`)는 귀결을 명시적 명제나 사후 조건으로 서술합니다.
그 증명은 정리나 보조정리와 동일한 검사 메커니즘을 사용하며, 이름 자체만으로는 다른 선언에 대한 가정이나 의존성을 도입하지 않습니다.

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — 사용자 정의 증명 전략 {#tactic-custom-proof-strategies}

사용자 정의 전술은 기존 전술들을 조합하여 새로운 전술을 만듭니다.

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

이름이 붙은 전술은 이제 어디서든 `by` 위치에 사용할 수 있습니다.

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

전술은 **제네릭**이고, **타입이 있으며**, **구조화**되어 있습니다. 하나의 `tactic` 선언은 다음을 할 수 있습니다.

- 타입 변수 열기 — `tactic category_law<C>() { … }`,
  `category_law<F.Source>()`로 호출;
- 기본값이 있는 타입 지정 매개변수 받기 — `oracle(goal: Prop, confidence: Float = 0.9)`;
- 모나드식 합성과 패턴 기반 증명 탐색을 위해 본문 내부에서 `let`, `match`, `if`/`else`, `fail` 사용하기.

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle은 등록된 컴파일러 메타 함수가 아닙니다"}

표현식 위치의 모든 `@name(...)`은 타입 추론 전에 단일
`verum_ast::meta_fn::REGISTRY` 권한을 기준으로 검사됩니다. `@llm_oracle`은
등록된 컴파일러 메타 함수도 아니고 스코프 내의 `meta` 선언도 아니므로,
검사되는 코드에서 이를 호출하면 `Unit`으로 타입이 지정되거나 `nil`로 로어링되는 대신

    error<E0410>: unknown meta-function `@llm_oracle`

오류로 즉시 거부됩니다(확장되지 않은 지역 `meta` 선언에 대한 호출도 마찬가지로
`error<E0441>`로 거부됩니다). `tactic` 본문 내부에서는 위에서 설명했듯이 타입 검사가
본문으로 진입하지 않으므로 거기서는 파서의 `E0410` 경고만 적용됩니다.
`core/math/tactics.vr`에서 `tactic oracle`은 템플릿 전술로서 (`@cfg` 기능 게이트가
아니라) `@verify(formal)`을 지닙니다. 위 블록은 실행 가능한 코드가 아니라 오라클
전술의 의도된 형태를 보여 주는 예시로 읽으십시오.
:::

전체 문법, 매개변수 종류 표, 콤비네이터 레퍼런스는
**[reference/tactics — 사용자 정의 전술](/ko/docs/reference/tactics#user-defined-tactics)**을 참고하십시오.

## 세 가지 증명 본문 형태 {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

간결한 형식입니다. 전술 표현식은 단일 전술, 순차 결합(`t1; t2`), 또는 임의의 콤비네이터가 될 수 있습니다.

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

구조화된 `proof by induction`, `proof by cases`, 또는 `proof by contradiction` 방식은
자신의 분기 증명들을 소유합니다. 이러한 방식 뒤에 추가 전술을 이어 붙이는 것은 거부됩니다. 후행 전술이 버려져서는 안 되기 때문입니다.
분기 근거는 해당 방식의 내부에 두십시오. `induction path; exact(base)`처럼 case 블록이 없는 이름 있는 제거 전술(elimination tactic)은
여전히 일반 전술 시퀀스로 취급되며, 지원 여부는 선택된 증명 백엔드에 따라 달라집니다.

증명 문법은 제공된 근거를 버리지 않고 검사합니다. 강한 귀납법(strong induction)과 정초 귀납법(well-founded induction)은
서로 구별되는 방식 정체성을 유지하며, 정초 귀납법에는 `ordered_by` 관계가 필요합니다. 레거시 전술 백엔드는
검사된 제거자(eliminator)와 정초성 근거가 없는 두 방식을 거부하며, 일반 귀납법으로 대체하지 않습니다.
알 수 없는 방식 이름도 거부됩니다. 개별 구조화 증명 단계로 쓰인 중첩 방식이나 항 본문, `using` 수정자, 지원되지 않는 전술 설정 블록 역시 거부됩니다.
이름 있는 가설에는 일반 타입 지정 정리 매개변수를 사용하고, 따름정리의 결론은 명시적으로 서술하십시오. `verum_fast_parser`는 레거시 `given` 및 `from` 절(이전 `grammar/verum.ebnf` 생성 규칙에만 남아 있음)을 거부하고 `proof by cases on <expr> { case ... }`를 허용합니다.

구조화된 증명 `let` 바인딩의 타입 어노테이션은 구문 트리에 보존됩니다. 보존은 검증과 별개입니다.
레거시 전술 백엔드는 범위, 타입, 정의성(definedness)을 검사하지 않기 때문에 지역 정의, 존재 증인 추출, 패턴 바인딩 연산을 거부합니다.
계산된 값을 가정된 명제로 바꾸거나 기존의 자유 이름에 대한 등식을 도입해서는 안 됩니다.
검사된 인증서를 생성하는 형식들은 [소스 증명 프로파일](../tooling/proof-repl.md)에 명세되어 있습니다.

### `proof = term` {#proof-term}

증명 항(proof term)은 명제 타입을 갖는 명시적 표현식입니다. 이미 구성적 증인(constructive witness)을 가지고 있을 때 사용합니다.

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

증명 항은 의존 타입과 상호운용됩니다. 즉, 본문은 타입 수준에서의 일반 표현식입니다.

### 구조화된 증명 — `proof { ... }` {#structured-proofs-proof}

중간 사실들에 이름을 붙이는, 사람이 읽기 쉬운 단계별 증명입니다.

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...`는 중간 명제를 컨텍스트에 추가하기 전에 먼저 검사합니다. 정당화(justification)를 생략해도 귀납 가설이 부여되지는 않습니다.
- `show prop by ...`는 서술된 명제를 검사합니다. 이를 둘러싼 증명 또한 자신의 결론을 닫아야 합니다.
- 단독 전술은 현재 활성 목표에 대해 검사됩니다. 다른 전술이 정리를 증명할 수 있더라도 해당 전술이 실패하면 오류가 됩니다.
- `obtain`은 파싱되지만, 스코프가 지정된 증인 도입이 검사되지 않으므로 레거시 백엔드가 이를 거부합니다.

### 경우 포괄성과 귀납법 의무 {#case-coverage-and-induction-obligations}

가드가 있는 경우 분기(guarded cases)는 먼저 가드들이 원래 컨텍스트를 포괄함을 증명한 뒤, 각 가드 아래에서 원래 결론을 검사합니다.
패턴과 `where` 가드는 논리곱으로 결합됩니다. 겹치는 가드는 허용되지만, 누락된 경우는 허용되지 않습니다.

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

레거시 전술 백엔드에서 정수 귀납법은 세 가지 의무를 사용합니다. 영(zero), 음이 아닌 후속자(successor) 단계,
그리고 양이 아닌 선행자(predecessor) 단계입니다. 정리 `H(n) → P(n)`에 대해 단계 가설은 `H(n) → P(n)`이며,
사전 조건은 해당 단계의 실제 대상에서 검사됩니다. 이는 음수 값을 포함한 전체 수학적 정수 도메인을 포괄하지만,
고정 너비 머신 산술과의 대응을 확립하지는 않습니다.

생성된 귀납법 의무는 와일드카드 분기를 순서대로 허용합니다. 이름 있는 생성자 패턴은 타입 지정 대응 근거가 필요하므로
이 백엔드에서는 거부됩니다. 전체 예시는 [전술 레퍼런스](/ko/docs/reference/tactics#induction-target)를 참고하십시오.
레거시 백엔드는 리플레이된 네이티브 커널 인증서가 아니라 전술/SMT 해소를 보고합니다.
소스 증명 프로파일은 별도의 지원 단편과 독립적인 리플레이 요구 사항을 유지합니다.

## 계산적 증명 — `calc` {#calculational-proofs-calc}

각 단계가 정당화되는 관계 사슬로, 대수적 변환에 유용합니다.

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

관계 연산자는 `==`, `!=`, `<`, `<=`, `>`, `>=` 중 하나가 될 수 있습니다. 각 단계의 정당화는
지정된 전술이나 보조정리에 전달됩니다.

## 전술 콤비네이터 {#tactic-combinators}

전술 문법은 더 큰 전략을 구성할 수 있도록 다섯 가지 콤비네이터를 지원합니다.

| 콤비네이터                           | 의미                                                      |
|--------------------------------------|-----------------------------------------------------------|
| `t1 ; t2`                            | `t1`을 적용한 뒤, 남은 목표(들)에 `t2`를 적용합니다.      |
| `try { t } else { t2 }`              | `t`를 실행하고, 실패하면 `t2`로 폴백합니다.               |
| `try { t }`                          | `t`를 실행하고, 실패하면 아무것도 하지 않습니다.          |
| `repeat { t }`                       | 실패할 때까지 `t`를 반복 적용합니다(유계 반복은 `repeat(n) { t }`). |
| `first { t1 ; t2 ; t3 }`             | `t*` 중 처음으로 성공하는 것을 적용합니다.                |
| `all_goals { t }`                    | 열려 있는 모든 목표에 `t`를 적용합니다.                   |
| `focus(i) { t }`                     | *i*번째 열린 목표에만 `t`를 적용합니다.                   |

예시:

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## 내장 전술 목록 {#built-in-tactic-catalogue}

간략한 요약입니다. 시그니처와 반례는 [reference/tactics](/ko/docs/reference/tactics)를 참고하십시오.

| 분류           | 전술                                                                    |
|----------------|-------------------------------------------------------------------------|
| 자명성         | `trivial`, `assumption`, `contradiction`                                |
| 도입           | `intro`, `intros`, `exact`, `apply`                                     |
| 단순화         | `simp`, `unfold`, `rewrite`                                             |
| 산술           | `omega` (Presburger), `ring` (가환환), `field`                          |
| 구조적         | `induction`, `cases`, `blast`                                           |
| 자동화         | `auto`, `smt`                                                           |
| 큐비컬         | `cubical`                                                               |
| 범주론         | `category_simp`, `category_law`, `descent_check`                        |

`auto`는 주력 전술로, `simp`, `assumption`, 그리고 스코프 내의 가설 및 보조정리에 대한 유계 탐색을 조합합니다.

`smt`는 **역량 라우터**(capability router)가 선택한 백엔드로 SMT 엔진에 디스패치합니다.
자세한 내용은 [verification/smt-routing](/ko/docs/verification/smt-routing)을 참고하십시오.

## `@verify`와의 상호작용 {#interaction-with-verify}

`@verify(formal)`과 `ensures` 절이 붙은 함수는 함수 경계에서 익명의 정리를 생성하는 것과 동등합니다.

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

이는 검증기 관점에서 다음과 같습니다.

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

`@verify(formal)`이 실패하면 명시적 `theorem` 형태로 내려와 구조화된 증명을 작성하고
`auto`가 목표를 닫지 못한 이유를 진단할 수 있습니다.

### 정리에서의 `@verify` 배치 {#verify-placement-on-theorems}

`theorem` 앞의 선언 어트리뷰트 위치 외에도, 어트리뷰트는 **매개변수 목록과 계약 절 사이**에 놓일 수도 있습니다.
이 표기는 HoTT / ∞-토포스 표준 라이브러리가 사용하는 방식입니다.

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

이 예시는 Day 합성곱(Day convolution) 모듈 내부에서 가져온 것입니다. 이 계약은 준층(presheaf)들을 교환해도
저장된 기저 범주 핸들이 보존됨을 검사합니다.

파서는 선언 중간의 `@attr(args)` 어트리뷰트를 선행 어트리뷰트와 함께 선언의 어트리뷰트 목록에 연결하므로,
검증 인가는 두 위치 모두에서 요청된 모드(`formal | certified | runtime`)를 동일하게 존중합니다.

## 한정자 {#quantifiers}

한정자 표현식은 명세, 정제 타입, 전술 인자 등 표현식이 올 수 있는 곳이면 어디에나 나타날 수 있습니다.

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

이들은 솔버로 해소되는 문장입니다. 존재 전제는 명시된 제약만을 공급합니다. 즉, 음이 아닌 증인의 존재가
임의의 상한 미만의 증인이 존재함을 함의하지는 않습니다. 타입이 지정되거나 가드가 붙은 한정자는 백엔드가 보조정리를
인스턴스화할 때 소거될 수도 없습니다.

전체 문법은 [한정자](/ko/docs/language/quantifiers)를 참고하십시오.

## 신뢰 경계와 인증서 {#trust-boundaries-and-certificates}

검증 어노테이션은 모드를 요청할 뿐이며, 증명이 검사되었다는 증거는 아닙니다.
솔버 해소, 네이티브 증명 검사, 외부 번역, 실행 가능 코드와의 대응 관계는 서로 다른 신뢰 경계를 가집니다.

[네이티브 소스 프로파일](/ko/docs/tooling/native-proof-replay)은 두 네이티브 검사기 알고리즘을 모두 사용하여
지원되는 소스 판단(judgments)을 검사합니다. 논리 프로파일은 의존 타입과 항등 증명을 보존하며,
유한 함수 프로파일은 지원되는 함수 본문, 헬퍼 호출, 계약을 연결합니다. 각 프로파일에는 명시적인 허용 한계가 있습니다.
지원되지 않는 문법과 고갈된 자원은 증명된 문장으로 간주되지 않습니다. 독립적인 Lean 리플레이는
지원되는 인증서에 대한 별도의 검사를 제공할 뿐, 전체 Rust 컴파일러에 대한 증명은 아닙니다.

프로젝트 내보내기(exporter)는 완전한 타입 지정 소스 문장을 보존하지 못하므로 외부 증명 대상을 거부합니다.
지원되는 `verum check --export-proofs` 인증서 단축 경로는 존재하지 않습니다.
유지되는 렌더러 구성 요소는 지원되는 명시적 인자를 보존하며, 명제·바인딩·제네릭 인스턴스화를 번역할 수 없는
증명 본문은 거부합니다. 폴백이나 미완성 스캐폴드는 인증서가 아닙니다.
아티팩트 의미와 외부 증명 대상에 필요한 조건은 [증명 내보내기](/ko/docs/verification/proof-export)를 참고하십시오.

## 참고 {#see-also}

- **[reference/tactics](/ko/docs/reference/tactics)** — 전술 목록.
- **[verification/gradual-verification](/ko/docs/verification/gradual-verification)** — 전체 검증 사다리.
- **[verification/smt-routing](/ko/docs/verification/smt-routing)** — 솔버 어댑터 선택 방식.
- **[verification/proofs](/ko/docs/verification/proofs)** — 단계별 튜토리얼.
- **[verification/cubical-hott](/ko/docs/verification/cubical-hott)** — 큐비컬 전술과 경로 타입.
- **[language/quantifiers](/ko/docs/language/quantifiers)** — `forall`, `exists`.
