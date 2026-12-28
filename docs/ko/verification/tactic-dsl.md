---
sidebar_position: 6
title: "전술 DSL"
description: "Verum 문서: 전술 DSL."
locale: "ko"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/ko/docs/verification/tactic-dsl"
---

# 전술 DSL {#tactic-dsl}

> 전술(tactic)은 증명 목표를 변환하거나 닫는 구조화된 증명 전략입니다. Verum의 전술 DSL은 `tactic` 키워드를 통해 문법에 직접 내장되어 있으며, 대수적 콤비네이터(combinator) 계층을 통해 합성되고, `core.proof.tactics` 아래 8개의 주제별 모듈에 걸쳐 56개의 전술로 구성된 표준 라이브러리를 제공합니다.

[증명](./proofs.md)에서 설명한 내장 전술들은 DSL의 기본 요소(primitive)를 형성하며, 사용자 라이브러리와 표준 라이브러리는 정확히 동일한 표면 위에서 더 높은 수준의 전략을 구축합니다. 이 페이지는 커스텀 `tactic` 선언, 증명 상태(proof-state) 타입, 콤비네이터 대수, 메타프로그래밍 기본 요소 및 표준 라이브러리 구성을 다룹니다.

:::note{title="표면 형식과 신뢰 경계"}
커스텀 전술은 어트리뷰트가 아니라 `tactic` 키워드(`tactic name(...) { ... }`)로 선언합니다. 내장 전술, 표준 라이브러리 전술, 사용자 작성 전술 모두 Verum의 신뢰 컴퓨팅 기반(TCB) 밖에 위치합니다. 전술이 구성하는 모든 증명 항은 `verum_kernel`에 의해 다시 검사되며, SMT 기반 전술은 계속해서 솔버 신뢰 경계의 적용을 받습니다(`replay_smt_cert`는 불투명한 솔버 추적(trace)을 커널 도출로 허용하는 대신 `Err(KernelError.UnsupportedSmtCertificate)`를 반환합니다).
:::

---

## 빠른 시작 — 커스텀 전술과 검증된 정리 {#quick-start}

내장 전술(`auto`, `omega`, `cases`, `refl`, `apply`)로 해소되는 `@verify(formal)`
정리와 함께 `tactic` 키워드로 재사용 가능한 전술 콤비네이터를 선언합니다:

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

`verum verify`를 실행하여 전술 선언을 타입 검사하고 솔버와 증명 커널을 통해 정리를 해소합니다:

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="현재 전술 확장 경계"}
사용자 정의 `tactic` 선언은 파싱, 타입 검사 및 `compile_tactic` /
`tactic_laws::normalize()`를 통한 컴파일을 지원합니다. `proof by custom_tactic()`에서
커스텀 명명 전술을 직접 증명 탐색으로 디스패치하는 기능은 아직 `verum verify`에 연결 중이므로,
현재는 종단 간 의무 해소에 내장 전술(`auto`, `omega`, `cases`, `refl`, `apply`)을 사용하십시오.
:::

---

### 실행 가능한 전술 예제 {#runnable-tactic-example}

실행 가능한 `main`과 함께 내장 `auto` 전술로 정리가 닫히는 자체 완결형 파일을 실행하십시오:

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. 실행 모델 {#1-the-execution-model}

전술은 타입 검사기가 정리(theorem)의 명세를 정교화(elaborate)한 뒤, 그리고 증명 항 검증 전에 `verum verify`의 증명 탐색 단계 동안 실행됩니다.

```mermaid
flowchart LR
    A[정리 명세<br/>정교화된 AST] --> B[전술 파서<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[TacticCombinator<br/>실행기]
    D -->|하위 목표| D
    D -->|증명 항| E[커널 검증]
    E --> F[정리 검증 완료]
```

표면 전술 표현식(`grammar/verum.ebnf`의 `tactic_expr`)은 `verum_ast::decl::TacticExpr`(내부 `verum_smt::user_tactic::TacticExpr` 표현과 구별됨)로 파싱되고, `compile_tactic`을 통해 `TacticCombinator` 트리로 컴파일된 뒤, 실행 전에 `verum_smt::tactic_laws::normalize()`를 거쳐 정규화됩니다.

Verum 표준 라이브러리 수준(`core.math.tactics`)에서는 전술 실행이 `ProofState`와 `TacticResult`를 통해 모델링됩니다.

| 배리언트 | 의미론 |
|---|---|
| `TacticResult.Success { remaining_goals }` | 전술이 성공했습니다. `remaining_goals` 리스트가 비어 있으면 증명이 닫히며, 비어 있지 않은 항목은 열린 하위 목표를 나타냅니다. |
| `TacticResult.Failure { reason }` | 전술이 목표를 닫거나 진전시키지 못했습니다. `reason`에 진단 텍스트가 담깁니다. |

---

## 2. 전술 작성하기 {#2-writing-a-tactic}

### 2.1 선언 문법 {#2-1-declaration-grammar}

커스텀 전술은 `tactic` 키워드로 선언합니다(`grammar/verum.ebnf`의 `tactic_decl`):

```verum
tactic name<T: Bound>(param: Type = default) {
    // let 바인딩, if/else, match, fail(...) 및 전술 표현식
}
```

매개변수는 전술 DSL 카인드(`Expr`, `Type`, `Tactic`, `Hypothesis`, `Int`, `Prop`)와 임의의 구체적인 Verum 타입(`Float`, `Text`, `List<Expr>`, `Maybe<TacticProp>` 등)을 모두 허용하며, 선택적으로 기본값을 지정할 수 있습니다.

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

매개변수화된 다형 전술은 타입 매개변수에 제약을 걸고 다른 이름 있는 전술을 합성할 수 있습니다:

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

정리의 `proof` 블록 내부에서는 이름(및 선택적 타입 인수와 괄호)으로 커스텀 전술을 호출합니다:

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 증명 상태 및 목표 타입 (`core.math.tactics`) {#2-2-proof-state-and-goal-types-core-math-tactics}

표준 라이브러리는 `core/math/tactics.vr`에 증명 상태 데이터 모델을 노출합니다:

```verum
// 출처: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

`core.math.tactics`의 헬퍼 함수들은 `ProofState`를 직접 조작합니다:

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — 최상위 명제들로부터 초기 증명 상태를 생성합니다.
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult` — 상태를 변환하는 전술 함수를 적용합니다.
- `all_solved(state: ProofState) -> Bool` — `state.goals`가 비어 있을 때 `true`를 반환합니다.
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState` — 현재 포커스된 목표 앞에 지역 가설을 추가합니다.
- `close_goal(state: ProofState) -> ProofState` — 목표가 해소된 후 포커스된 목표를 제거합니다.

### 2.3 전술 블록 내부의 제어 흐름 {#2-3-control-flow-inside-tactic-blocks}

전술 블록 본문(`grammar/verum.ebnf`의 `tactic_stmt`)은 지역 `let` 바인딩, `if`/`else` 체인, `match` 분기, 그리고 명시적인 `fail(expr)` 종료를 지원합니다:

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle은 등록된 메타 함수가 아닙니다"}
`@llm_oracle`은 `verum_ast::meta_fn::REGISTRY`에 등록되어 있지 않습니다. 일반
표현식 위치에서 알 수 없는 `@name(...)`을 호출하면
`error<E0410>: unknown meta-function`으로 거부됩니다. `tactic` 본문 내부는
표현식 위치 메타 함수 검사 없이 파싱되므로, 위 코드 블록은 실행 가능한 런타임
오라클이 아니라 오라클 전술의 의도된 형태를 보여 주는 예시로 읽어야 합니다.
:::

### 2.4 합성과 콤비네이터 {#2-4-composition-and-combinators}

전술은 `grammar/verum.ebnf`(`tactic_expr`)에 정의된 블록 및 리스트 콤비네이터로 합성됩니다:

```verum
// 대안들을 순서대로 시도; 첫 번째 성공이 채택됨(블록 형태는 `;` 사용).
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// 리스트 형태는 대괄호 안에서 `,` 사용.
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// 순차 합성: 첫 번째를 적용한 뒤, 생성된 하위 목표에 두 번째를 적용.
tactic split_and_close() {
    split; auto
}

// 명시적 폴백을 동반한 시도.
tactic ring_or_smt() {
    try { ring } else { smt }
}

// 고정점까지 반복(`repeat(n)`은 grammar/verum.ebnf에 예약되어 있으며
// 아직 verum_fast_parser에서 수락되지 않음).
tactic simplify_loop() {
    repeat { simp }
}

// 남은 모든 열린 목표에 적용하거나 활성 목표에 포커스(`focus(n)`은
// grammar/verum.ebnf에 예약되어 있으며 아직 verum_fast_parser에서 수락되지 않음).
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. 전술 콤비네이터: 대수 {#3-tactic-combinators-the-algebra}

내부적으로 `compile_tactic`은 표면 전술 표현식을 `TacticCombinator` 트리(`Single`, `AndThen`, `OrElse`, `Repeat`, `TryFor`, `WithParams`, `IfThenElse`, `ParOr`)로 로어링(lower)합니다.

12개의 의미론적 법칙이 이 콤비네이터들을 지배합니다. 전체 목록은 [전술 카탈로그](/ko/docs/tooling/tactic-catalogue#the-12-algebraic-laws)에 있으며, 단순화기(simplifier), `verum tactic laws` CLI, 그리고 `verum_verification::tactic_combinator`가 단일 진실 공급원(single source of truth)으로 삼는 `crates/verum_smt/src/tactic_laws.rs`가 이를 뒷받침합니다.

두 가지 대수적 항등원이 특히 중요합니다:

- 순차 합성(`;`)의 항등원은 **`skip`**입니다(`Simplify`의 0회 반복: 아무 효과 없이 성공함).
- 선택 합성(`|`)의 항등원은 **`fail`**입니다(`Single(Custom("fail"))`: 항상 실패함).

순차 합성 `(; , skip)`과 선택 합성 `(| , fail)`은 각각 모노이드를 이루므로, 증명 의미를 바꾸지 않으면서 정규화(canonical normalization)를 수행할 수 있습니다.

---

## 4. 대수적 법칙과 정규화 {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()`는 `compile_tactic`의 모든 `Ok` 출력에 대해 호출되는 고정점 단순화기입니다. 컴파일된 전술이 실행기에 도달할 때쯤에는 이미 우결합화(right-association)와 항등원 소거가 완료되어 있습니다.

### 4.1 핵심 재작성 법칙 {#4-1-core-rewrite-laws}

| 법칙 | 명세 |
|---|---|
| L1 AndThen 좌항등원 | `skip ; t ≡ t` |
| L2 AndThen 우항등원 | `t ; skip ≡ t` |
| L3 AndThen 결합법칙 | `(a ; b) ; c ≡ a ; (b ; c)` (우결합 정규형) |
| L4 OrElse 좌항등원 | `fail \| t ≡ t` |
| L5 OrElse 우항등원 | `t \| fail ≡ t` |
| L6 OrElse 결합법칙 | `(a \| b) \| c ≡ a \| (b \| c)` (우결합 정규형) |
| L7 Repeat 0회 전개 | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 1회 전개 | `Repeat(t, 1) ≡ t` |
| L9 OrElse-멱등성 (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

단순화되지 **않는** 것: `t ; t ≡ t`. 솔버 추적 부수 효과와 통계 카운터는 반복 호출마다 달라질 수 있으므로, AndThen 멱등성은 의도적으로 생략되어 있습니다. L9는 첫 번째 분기가 성공하면 두 번째 분기가 절대 실행되지 않음이 단락 평가(short-circuiting)로 보장되는 리프 `Single` 전술에만 적용됩니다.

### 4.2 정규화가 중요한 이유 {#4-2-why-normalization-matters}

`Quote`와 `GoalIntro` 같은 메타프로그래밍 노드는 콤비네이터 계층에서 `skip` 단계로 컴파일됩니다. `compile_tactic` 내부에서 `normalize()`를 실행하면 불필요한 `AndThen(skip, body)` 래퍼가 제거되고 결정론적인 정규 콤비네이터 트리가 생성되어, 구조적으로 동등한 전술들이 패키지 간에 동일하게 비교될 수 있습니다.

---

## 5. 메타프로그래밍 기본 요소 {#5-meta-programming-primitives}

`core/proof/tactics/meta.vr`에는 4개의 표준 라이브러리 메타 전술이 정의되어 있으며, `verum_smt::user_tactic::TacticExpr`의 `Quote`, `Unquote`, `GoalIntro` 배리언트에 대응합니다:

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }`는 전술 표현식을 실행하지 않고 일급 값으로 포착합니다. (렉서에는 백틱 축약 표기가 없으며, `quote { ... }`가 문법 형식입니다.) 컴파일 시 `Quote(t)`는 `skip()`으로 로어링되며, 내부 전술의 효과는 대응하는 `unquote`가 이를 실행할 때까지 발동하지 않습니다.

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)`은 인용된 전술을 현재 증명 컨텍스트에 이어 붙여(splice) 실행합니다. 왕복 불변식 `Unquote(Quote(t)) ≡ t`는 `compile_tactic`이 불필요한 quote/unquote 래퍼를 직접 벗겨냄으로써 구조적으로 강제됩니다.

### 5.3 `goal_intro`와 `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro`는 현재 증명 목표의 스냅샷을 지역 핸들로 포착해 검사하거나 헬퍼 전술에 전달할 수 있게 하며, `hypotheses_intro`는 지역 가설 리스트의 스냅샷을 포착합니다. 이후 증명 상태를 변환하는 전술이 실행되더라도 이전 스냅샷을 소급하여 변경하지는 않습니다.

---

## 6. 프레임워크 공리 인식 증명 및 전술 {#6-framework-axiom-aware-tactics}

`axiom`, `theorem`, `lemma`, 또는 `corollary` 선언에 `@framework(id, "citation")`
어트리뷰트를 배치하십시오(`verum_fast_parser`는 현재 `tactic` 항목의 외부
어트리뷰트를 버리며, `verum audit --framework-axioms`는 `Theorem`, `Lemma`,
`Corollary`, 그리고 `Axiom` 선언을 검사합니다):

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

`@framework(id, "citation")`의 프레임워크 식별자는 따옴표 없는 식별자입니다(문자열 리터럴이 아닙니다). 프로젝트 전체의 모든 프레임워크 인용을 검사하고 어떤 정리가 특정 공리에 의존하는지 추적하려면 다음을 실행하십시오:

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

신뢰 모델과 인용 규칙에 대해서는 [프레임워크 공리](./framework-axioms.md)를 참고하십시오.

---

## 7. 진단 및 프로파일링 {#7-diagnostics-and-profiling}

### 7.1 전술 실패 진단 {#7-1-tactic-failure-diagnostics}

전술이 목표를 닫는 데 실패하면, 검증기는 실패한 전술 단계와 함께 남은 목표 및 스코프 내 가설을 보고합니다:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 검증 시간 프로파일링 {#7-2-profiling-verification-time}

정리 증명과 계약 검사를 포함한 의무(obligation)별 검증 시간을 확인하려면 `--profile-obligation`을 사용하고, 전체 솔버 및 이론(theory)별 통계를 보려면 `verum smt-stats`를 사용하십시오:

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. 모듈형 전술 패키징 {#8-modular-tactic-packaging}

모듈이나 cog 전반에 걸쳐 도메인 특화 전술 패밀리를 공유하려면, 전용 모듈에 매개변수화된 `tactic` 항목을 선언하고 `public mount`로 재내보내기(re-export)하십시오:

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

하위 모듈에서는 `core.proof.tactics`가 8개의 하위 모듈을 재내보내는 것과 마찬가지로 `mount my_cog.ring_tactics.*;`를 사용해 전체 패밀리를 마운트합니다.

---

## 9. 전술 테스트 {#9-testing-tactics}

표준 `@test` 함수로 증명 상태 헬퍼 함수를 테스트하고, 대표적인 `theorem` 선언에서 커스텀 `tactic` 선언을 검증하십시오:

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

단위 테스트는 `verum test`(`--filter`로 필터링)로 실행하고, 전술로 해소되는 정리는 `verum verify`로 검증하십시오:

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. 작성 가이드라인 {#10-authoring-guidelines}

다음 다섯 가지 실용적인 규칙을 따라 커스텀 전술을 예측 가능하고 유지보수하기 쉽게 유지하십시오:

1. **`repeat` 루프를 보호하십시오.** 상한이 없는 `repeat { smt }`는 비결정적 목표에서 무한 회전할 수 있으므로, 종료가 보장되는 단순화 단계를 선호하거나 실패 가능한 단계를 `try { ... } else { ... }`로 감싸십시오(횟수 제한 `repeat(n)`은 EBNF에 예약되어 있으며 아직 파싱되지 않음에 유의하십시오).
2. **취약한 가설 이름에 의존하지 마십시오.** 사용자는 지역 바인딩 이름을 바꿀 수 있으므로, 지역 변수 이름을 하드코딩하기보다 명제의 형태로 탐색하는 전술(`assumption`, `contradiction`, `rewrite`)을 선호하십시오.
3. **전술을 순수하게 유지하십시오.** 전술은 증명 정교화와 탐색 중에 실행되므로, 외부 I/O나 숨겨진 가변 상태에 의존하지 마십시오.
4. **명확한 실패 사유를 제공하십시오.** `fail(...)`을 호출할 때 누락된 전제 조건이나 지원되지 않는 목표 형태를 포함하여 호출자가 진단에 따라 조치할 수 있게 하십시오.
5. **프레임워크 공리는 항상 인용하십시오.** 모든 `@framework(id, "citation")` 마커는 비어 있지 않은 인용 문자열을 포함해야 합니다. 형식이 잘못된 마커는 `verum audit --framework-axioms`에서 실패합니다.

---

## 11. 표준 라이브러리 전술 구성 {#11-stdlib-tactic-library-layout}

표준 전술 라이브러리(`core/proof/tactics/`)는 **8개**의 주제별 파일에 걸쳐 **56개**의 전술을 선언하며 구성된(모두 `core/proof/tactics/mod.vr`에서 공개 재내보내기됨) 구조를 갖습니다:

| 파일 | 전술 | 개수 |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

합계: **8개 파일**에 걸쳐 **56개 전술 선언**.
`mount core.proof.tactics.*;`는 전체 라이브러리를 스코프에 가져오며, 한 패밀리만 필요한 경우에는 `mount core.proof.tactics.arithmetic.*;` 같은 주제별 임포트가 관용적입니다.

도메인 특화 대수, 범주론 및 HoTT 전술(`ring_law`, `field_law`, `group_law`, `lattice_law`, `category_law`, `category_simp`, `functor_law`, `cubical`, `descent_check`, `topos_simp`, `homotopy`, `oracle`, `norm_num`, `decide`, `assumption`, `contradiction`)은 추가로 `core.math.tactics`에 위치합니다.

---

## 12. 전술 패키지 레지스트리 {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry`는 전술 이름을 하드코딩된 컴파일러 내장 함수(intrinsic)가 아니라 cog 의존성 계층에서 바인딩합니다. 이 레지스트리는 네 가지 소비자 스코프를 지원합니다:

1. **표준 라이브러리 (`Stdlib` 스코프)** — `core.proof.tactics.*`.
2. **사용자 프로젝트 (`Project` 스코프)** — 현재 프로젝트의 `.vr` 파일에 있는 지역 `tactic` 선언.
3. **임포트된 cog (`ImportedCog` 스코프)** — 프로젝트 매니페스트에 추가된 서드파티 전술 패키지(예: `verum deps add <package>`).
4. **검증기 CLI** — 증명 스크립트의 전술 참조에 대한 이름 해석.

### 12.1 섀도잉 {#12-1-shadowing}

조회는 결정론적인 우선순위 순서에 따라 스코프를 검색합니다:

```text
Project > ImportedCog (등록 순서) > Stdlib
```

가장 먼저 일치하는 항목이 선택됩니다. 프로젝트 지역 전술은 동일한 이름의 임포트된 cog 또는 표준 라이브러리 전술을 가리며(shadow), 임포트된 cog 간에는 먼저 등록된 패키지가 결정론적으로 우선합니다.

### 12.2 중복 등록 및 스코프 충돌 {#12-2-duplicate-registration-and-scope-conflicts}

동일한 `(package, name)` 쌍을 두 번 등록하면 `E701 duplicate_tactic_registration`이 반환됩니다. 하나의 패키지를 두 개의 서로 다른 스코프(예: 한 번은 `Project`로, 한 번은 `Stdlib`로)에 등록하면 `E702 package_scope_conflict`가 반환됩니다.

---

## 13. 관련 문서 {#13-see-also}

- [증명](./proofs.md) — 내장 전술 및 구조화된 증명 문법.
- [도구 → 전술 카탈로그](../tooling/tactic-catalogue.md) — 12가지 대수적 콤비네이터 법칙과 `verum tactic` CLI 하위 명령.
- [신뢰 커널](./trusted-kernel.md) — 네이티브 증명 항을 검사하는 커널 규칙.
- [프레임워크 공리](./framework-axioms.md) — 코퍼스 전반에서 감사되는 명시적 신뢰 인용.
- [레퍼런스 → 전술](../reference/tactics.md) — `proof by …` 블록의 문법 레퍼런스.
