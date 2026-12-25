---
sidebar_position: 6
title: "전술 DSL"
description: "Verum 문서: 전술 DSL."
locale: "ko"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/ko/docs/verification/tactic-dsl"
---

# 전술 DSL {#tactic-dsl}

> 전술(tactic)은 증명 목표를 받아 커널 항을 생성하거나 0개 이상의 더 작은 목표를 생성하는 작은 프로그램입니다. Verum의 전술 DSL은 일급(first-class)이면서 반영적(reflective)입니다. 즉, 전술은 Verum 자체로(`@tactic meta fn`으로) 작성되며, 목표를 내부 검사 가능한 데이터로 보고, 커널이 검증하는 `CoreTerm` 값을 방출합니다.

[증명](./proofs.md)에서 설명한 내장 전술들은 DSL의 핵심일 뿐이며, 사용자가 작성할 수 있는 것은 무엇이든 표준 라이브러리도 작성할 수 있습니다. 이 페이지는 커스텀 전술 작성자—라이브러리 개발자, 프레임워크 통합자, 그리고 표준 집합에 없는 증명 패턴이 필요한 모든 사용자—를 위한 것입니다.

:::note
전술 DSL은 여러 세분화 수준에서 합성 가능합니다: 표면 전술 표현식(`auto; simp`), 재사용 가능한 이름 있는 전술을 위한 `@tactic` 선언, 그리고 목표 형태를 검사하고 조작하는 메타 프로그래밍된 전술을 위한 `@tactic meta fn`. 인용/역인용(quote/unquote) 왕복은 명제 및 1차 논리 항에 대해 구조적으로 강제되며, 의존(Π/Σ/Path) 항에 대한 더 풍부한 인용은 자연스러운 확장 방향입니다.
:::

---

## 1. 실행 모델 {#1-the-execution-model}

전술은 **스테이지 1**—메타프로그래밍 스테이지—에서 실행됩니다. 타입 검사기가 정리의 명세를 정교화(elaborate)한 후, 그리고 커널이 증명 항을 검증하기 전에 `verum verify`의 증명 탐색 단계 동안 실행됩니다.

```mermaid
flowchart LR
    A[정리 명세<br/>정교화된 AST] --> B[증명 탐색 오케스트레이터]
    B --> C[전술 DSL 런타임]
    C --> D{전술 출력}
    D -->|단일 부분 목표| B
    D -->|복수 부분 목표| B
    D -->|종결됨| E[CoreTerm 값]
    E --> F[커널 검증]
    F --> G[정리 승인]
```

전술 런타임은 각 전술에 다음을 제공합니다:

- **목표(Goal).** 현재 증명 의무입니다: `Proposition`과 `Hypothesis` 가정 목록으로 구성됩니다.
- **컨텍스트(Context).** 스코프 정보입니다 — 스코프 내의 타입 매개변수, 사용 가능한 반영된 술어, 열거 가능한 프레임워크 공리.
- **캐시(Cache).** 이전에 증명된 부분 목표를 위한 메모 테이블입니다(현재 증명 탐색에 스코프가 지정됨).

전술은 네 가지 결과 중 하나를 반환합니다:

| 결과          | 의미론                                                         |
|---------------|----------------------------------------------------------------|
| `Closed(ct)`  | 전술이 증명을 찾았습니다. `ct`는 커널이 검증하는 `CoreTerm`입니다. |
| `Subgoals(g)` | 전술이 목표를 0개 이상의 부분 목표로 분해했습니다.             |
| `Unknown`     | 전술이 이 목표에 적용되지 않습니다. 다음 전술을 시도합니다.    |
| `Failed(r)`   | 전술이 적용되지만 진행할 수 없습니다. `r`은 진단 메시지입니다. |

---

## 2. 전술 작성하기 {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspect; emit Subgoals or Closed
}
```

`meta fn`은 함수를 스테이지 1 메타프로그램으로 표시합니다. `@tactic`은 이 함수를 증명 탐색 오케스트레이터에 등록하여 `proof by my_tactic`에서 이름으로 참조할 수 있게 합니다.

### 2.1 목표 내부 검사 {#2-1-goal-introspection}

`Goal`에는 세 개의 접근자가 있습니다:

```verum
// Source: `core/math/tactics.vr`.
public type Goal is {
    /// The proposition to be proved.
    proposition: TacticProp,
    /// Local hypotheses in scope, keyed by name.
    hypotheses:  List<Hypothesis>,
    /// An optional display hint used by the interactive mode.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="이 코드 블록은 라이브러리의 모든 필드와 일치하지 않습니다"}
기존 설명에는 `prop: Proposition`, `hyps: List<Hypothesis>`, `scope: ScopeInfo`라고 되어 있었습니다. 그러나 실제 선언된 필드 이름은 `proposition`, `hypotheses`, `label`이며, 선언된 타입은 `TacticProp`(아래에 설명된 풍부한 `Proposition` 합 타입이 아니라 `Int`에 대한 뉴타입)입니다. 또한 **`ScopeInfo`는 어디에도 선언되어 있지 않으므로**(`core/`에도 이 페이지에도 없음), 해당 블록을 복사한 독자는 존재하지 않는 타입을 참조하는 필드를 갖게 됩니다. `Hypothesis` 역시 세 개가 아니라 두 개의 필드(`name`, `hyp`)를 가지며, `HypSource`도 존재하지 않습니다.

다음 블록에 표시된 `Proposition` 합 타입은 `Goal`이 현재 보유한 타입이 아니라 더 풍부한 명제 뷰에 대한 **설계 스케치**입니다. 이는 DSL이 나아가는 방향의 형태로 이해하시고, 오늘날 전술이 실제로 받는 것은 `TacticProp`입니다.
:::

`Proposition`은 `CoreTerm`에 대한 판별 뷰입니다:

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // propositional equality
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // escape hatch
```

`@quote`는 Verum 표현식을 `CoreTerm`으로 리프팅합니다:

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }`은 `?{…}` 보간이 치환된 상태에서 `expr`을 나타내는 `CoreTerm`을 구축합니다. `prop_eq`는 `Proposition`에 대한 구조적 동치용 표준 라이브러리 헬퍼입니다.

### 2.2 부분 목표 방출 {#2-2-subgoal-emission}

구조적 전술은 목표를 분해합니다:

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

부분 목표 목록은 오케스트레이터에 의해 소비되며, 각 부분 목표는 이후 남은 전술 스크립트로 증명됩니다.

### 2.3 합성 {#2-3-composition}

전술은 콤비네이터를 통해 합성됩니다:

```verum
// Try each tactic in turn; first success wins.
proof by first(refl_if_identical, split_conjunction, smt)

// Apply first, then apply second to each resulting subgoal.
proof by split_conjunction; auto

// Apply until no further progress.
proof by repeat(split_conjunction)

// Apply at most N times.
proof by repeat(n: 5, simp)
```

콤비네이터 자체가 전술입니다. 내장 집합([증명](./proofs.md) §"콤비네이터" 참고)은 확장할 수 있습니다.

### 2.4 재작성 {#2-4-rewriting}

재작성 전술은 보조정리(lemma)를 좌에서 우로의 재작성으로 적용합니다:

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Look up the lemma's statement.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Expect it to be an equality l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Find occurrences of lhs in the goal; replace with rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nothing to rewrite
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Verum의 내장 `rewrite`는 이 패턴의 특수화이며, 사용자 정의 변형(단방향, 깊이 제한, 조건부)도 동일한 방식을 따릅니다.

---

## 3. 전술 콤비네이터: 대수 구조 {#3-tactic-combinators-the-algebra}

오케스트레이터는 전술을 작은 대수를 갖는 `Tactic` 타입의 값으로 취급합니다:

```text
Tactic ::= atomic        -- any @tactic meta fn
        |  Tactic ; Tactic     -- sequence
        |  Tactic | Tactic     -- choice (first success wins)
        |  repeat(Tactic)
        |  try(Tactic)         -- never fails; Unknown on Failed
        |  all(Tactic)         -- apply to every subgoal
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → try second
        |  fail(msg: Text)     -- never succeeds
```

열두 개의 의미 법칙이 성립합니다. 이 법칙들은 [전술 카탈로그](/ko/docs/tooling/tactic-catalogue#the-12-algebraic-laws)에 한 번 나열되어 있으며, 단순화기, `verum tactic laws` CLI, 그리고 `verum_verification::tactic_combinator` 모두가 읽는 단일 진실 공급원인 `crates/verum_smt/src/tactic_laws.rs`에서 생성됩니다.

여기서 전술을 읽을 때 중요한 두 가지 사항이 있습니다:

- 항등원은 `ok`가 아니라 **`skip`**입니다. `skip`은 항등 단순화의 0회 반복입니다.
- 순차 합성과 `orelse`는 각각 모노이드를 형성합니다: `;`는 항등원 `skip`을, `||`는 항등원 `fail`을 가집니다. 바로 이 성질 덕분에 오케스트레이터가 공통 접두사를 끌어올리고 선택 체인을 평탄화할 수 있습니다.

`tactic_laws::normalize()`는 `SIMPLIFIER_APPLIES`의 모든 법칙을 적용하는 고정점 재작성기이며, 모든 사용자 전술은 컴파일 타임에 이를 통해 정규화됩니다 — 따라서 실제로 실행되는 것은 사용자가 작성한 형태가 아니라 정규화된 형태입니다.

---

## 4. 표준 라이브러리 전술 {#4-stdlib-tactics}

표준 라이브러리는 여러 전술 계열을 제공합니다. 모두 `core.proof.tactics`에 있습니다:

| 계열                  | 파일                         | 목적                                         |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl, assumption, intro, split, left, right. |
| `decision`            | `decision.vr`                | auto, smt, omega, ring, field, simp, blast.  |
| `structural`          | `structural.vr`              | exists, witness, case, induction.            |
| `cubical`             | `cubical.vr`                 | transport, path, glue, hcomp.                |
| `combinators`         | `combinators.vr`             | first, repeat, try, all, fail, orelse.       |
| `scaffolding`         | `scaffolding.vr`             | have, show, suffices, let, obtain, calc.     |
| `unfolding`           | `unfolding.vr`               | rewrite, unfold, reduce.                     |

각 파일은 독립적으로 검토할 수 있습니다. 사용자가 작성한 전술은 사용자 cog에 배치되며, "표준"이 될 만한 전술은 stdlib RFC 절차를 거칩니다.

---

## 5. 프레임워크 공리 인식 전술 {#5-framework-axiom-aware-tactics}

전술은 종결 단계로 `@framework` 공리를 인용할 수 있습니다:

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emits the Baez-Dolan theorem as an asserted axiom.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

전술에 붙은 `@framework` 어트리뷰트는 그 전술이 종결하는 모든 정리에 **상속**됩니다 — 즉, `proof by g2_symmetry`로 끝나는 모든 정리는 인증서에 `baez_dolan` 프레임워크 의존성을 지니게 됩니다. `verum audit --framework-axioms --cone <mod>`가 이를 자동으로 수집합니다.

신뢰 모델에 대해서는 [프레임워크 공리](./framework-axioms.md)를 참고하십시오.

---

## 6. 진단 메시지 {#6-diagnostics}

### 6.1 전술 실패 진단 {#6-1-tactic-failure-diagnostic}

`Failed(reason)`이 최상위까지 전파되면 빌드 오류에 실패한 전술과 잔여 목표가 포함됩니다:

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

"제안된 다음 전술(Suggested next tactics)"은 `tactic_heuristics.rs`의 휴리스틱에서 나온 것으로, 목표를 반드시 종결한다는 보장은 없으며 사용자를 위한 출발점입니다.

### 6.2 텔레메트리 {#6-2-telemetry}

`verum smt-stats --tactics`는 전술별 사용량을 분류하여 보여줍니다:

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

어느 전술에 최적화 노력을 기울여야 할지 결정하거나, 새 전술의 사용량이 광범위한 채택을 나타내는 시점을 파악하는 데 유용합니다.

---

## 7. 오케스트레이터 확장하기 {#7-extending-the-orchestrator}

단일 `@tactic meta fn`으로 충분하지 않은 드문 경우(예: 역추적(backtracking)이 필요한 조율된 다단계 탐색)에는 컴파일 타임에 여러 전술을 등록하는 스테이지 1 메타 함수인 **전술 제공자(tactic provider)**를 등록할 수 있습니다:

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

제공자는 증명 탐색 초기화 단계 동안 실행되며, 등록한 전술들은 이후의 전술 스크립트에서 볼 수 있습니다. 스테이지 의미론에 대해서는 [메타프로그래밍 → 스테이징](../language/meta/staging.md)을 참고하십시오.

---

## 8. 전술 테스트하기 {#8-testing-tactics}

전술은 다른 모든 Verum 코드와 마찬가지로 테스트할 수 있습니다:

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

전술 테스트는 `verum test --meta`를 통해 스테이지 1(메타 실행)에서 실행되며, 런타임 바이너리를 생성하지 않습니다.

---

## 9. 안티패턴 {#9-anti-patterns}

전술을 작성할 때 피해야 할 다섯 가지 패턴입니다.

:::caution{title="현재 이를 플래그하는 린터는 없습니다"}
`verum_smt`나 `verum_verification`의 어떤 부분도 전술 트리에서 이러한 형태를 검사하지 않으며, `W501`은 어떤 오류 코드 레지스트리에도 없습니다. 컴파일러에서 해당 문자열이 등장하는 곳은 단 한 파일의 문서 주석뿐이며, 그마저도 완전히 다른 진단인 소프트 페일 폴백(soft-fail-fallback) 경고를 가리킵니다:

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
이 목록은 컴파일러가 대신 잡아주는 규칙이 아니라 작성자를 위한 지침으로 읽으시기 바랍니다.
:::

1. **진행 검사 없는 무제한 `repeat`** — `repeat(smt)`는 미결정(unknown) 목표에서 무한 루프에 빠질 수 있습니다. 항상 `repeat(n: 10, smt)`로 상한을 두거나 `try(repeat(smt))`를 사용하십시오.
2. **절대적 가설 이름에 의존하는 전술** — 사용자가 가설 이름을 바꾸면 전술이 조용히 깨집니다. 대신 `hyps.find(|h| h.ty == expected_ty)`를 사용하십시오.
3. **`@tactic meta fn`에서의 부수 효과** — 메타 함수는 정의상 순수해야 합니다. 모든 I/O나 변이(mutation)는 스테이징 위반입니다. 스테이지 검사기는 비순수 전술 본문을 거부합니다.
4. **`Failed` 시 진단 메시지가 없는 전술** — 항상 이유 문자열을 포함하십시오. "failed"만으로는 도움이 되지 않습니다.
5. **인용 없는 `@framework` 어트리뷰트** — 인용이 비어 있으면 신뢰 경계를 열거할 수 없으며, `verum audit`가 이를 회귀로 플래그합니다.

---

## 10. 메타프로그래밍 프리미티브 {#10-meta-programming-primitives}

세 가지 메타프로그래밍 전술 표현식 배리언트가 Ltac2 스타일 증명 스크립트 생성의 컴파일 타임 기반을 형성합니다:

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

역따옴표 축약 표기는 존재하지 않습니다: `` `(auto; simp) ``는 렉서가 인식하는 토큰이 아니며, `quote { … }`가 문법이 정의하고 `core/`의 105개 파일에서 사용하는 형식입니다.

`Quote(t)`는 `t`를 실행하지 *않고* `t`를 나타내는 일급 값을 반환합니다. 이 핸들은 사용자 정의 전술에 인자로 전달하거나, 다른 핸들과 합성하거나, 나중에 `Unquote`를 통해 호출할 수 있습니다. 컴파일 시 Quote 노드는 `skip_strategy()` 콤비네이터로 컴파일되며, 내부 전술의 부수 효과는 일치하는 Unquote가 실행될 때까지 발동하지 않습니다.

의미론적 계약: `Quote(t)`는 `t`-불활성(inert)입니다. 솔버는 Unquote 전까지 `t`의 효과를 관측하지 않습니다.

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)`은 내부 전술을 현재 증명 컨텍스트에 이어 붙이고(splice) 실행합니다. 왕복 불변식 `Unquote(Quote(t)) ≡ t`는 구조적으로 강제됩니다 — `compile_tactic`은 `Unquote(Quote(_))`를 패턴 매칭하여 중간 래핑을 벗겨 내고, `t`를 직접 컴파일한 것과 동일한 콤비네이터 계층 출력을 생성합니다.

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()`는 현재 목표 표현식의 스냅샷을 캡처하고, 메타 전술이 구조 분해하거나 검사하거나 다른 메타 전술에 전달할 수 있는 핸들을 반환합니다. 목표를 수정하는 후속 전술이 스냅샷을 소급해 갱신하지는 않습니다 — 그것은 뷰가 아니라 값입니다.

---

## 11. 대수 법칙과 정규화 {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws`는 모든 콤비네이터가 따르는 대수 법칙과 핫 패스(hot path)에서 `compile_tactic`을 통해 전달되는 `normalize()` 고정점 단순화기를 제공합니다. 컴파일된 모든 전술은 실행기에 도달할 때 이미 정규화된 형태를 갖춥니다.

### 11.1 법칙 목록 {#11-1-the-laws}

| 법칙 | 명세 |
|-----|-----------|
| L1 AndThen 좌항등원  | `skip ; t ≡ t` |
| L2 AndThen 우항등원 | `t ; skip ≡ t` |
| L3 AndThen 결합법칙  | `(a;b);c ≡ a;(b;c)` (정규 형식: 우결합) |
| L4 OrElse 좌항등원   | `fail \| t ≡ t` |
| L5 OrElse 우항등원  | `t \| fail ≡ t` |
| L7 Repeat 0회 전개   | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 1회 전개   | `Repeat(t, 1) ≡ t` |
| L9 OrElse-멱등 (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

적용되지 **않는** 법칙: `t ; t ≡ t`. 솔버 추적 부수 효과는 호출마다 다를 수 있으므로 AndThen-멱등성은 안전하지 않습니다. L9는 실제로 두 번째 호출이 절대 실행될 수 없는 리프 Single에만 적용됩니다(OrElse는 성공 시 단락 평가함).

### 11.2 정규화가 중요한 이유 {#11-2-why-normalization-matters}

패치 전에는 사용자가 작성한 전술 `Seq(GoalIntro, body)`가 `AndThen(skip, body)`로 컴파일되어 실행기가 `body` 전에 무동작 skip 단계를 디스패치했습니다. normalize가 연결됨으로써 모든 컴파일 출력은 skip/fail 항등원이 제거된 우결합 형태가 됩니다 — 즉, 실행기가 보는 형태가 사용자가 작성한 형태와 일치합니다.

### 11.3 항등원 {#11-3-identity-elements}

  * `skip()` — Simplify의 0회 반복 Repeat (성공하며 효과 없음)
  * `fail()` — `Single(Custom("fail"))` (항상 실패함)

`skip`과 `fail`은 의도적으로 서로 다른 형태를 가집니다. 각각 *서로 다른* 모노이드(각각 AndThen과 OrElse)의 흡수원/항등원이기 때문입니다.

---

## 12. 표준 라이브러리 전술 라이브러리 구조 {#12-stdlib-tactic-library-layout}

표준 전술 라이브러리는 `core.proof.tactics` 아래의 주제별 파일 7개에 걸쳐 구성되어 있습니다:

| 파일 | 전술 | 개수 |
|------|---------|-------|
| `basic.vr`       | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr`  | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr`     | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr`  | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr`     | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr`        | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

총 51개의 선언된 전술이 있습니다. `mount core.proof.tactics.*`는 라이브러리 전체를 가져오며, 일부만 원할 때는 주제별 `mount core.proof.tactics.arithmetic.*`를 사용하는 것이 관용적입니다.

---

## 13. 전술 패키지 레지스트리 {#13-tactic-package-registry}

cog 수준 전술 패키지 레지스트리는 내장 계층이 아니라 의존성 계층에서 전술 이름을 바인딩합니다. 네 가지 소비자 클래스가 있습니다:

  1. **표준 라이브러리** (`Stdlib` 스코프) — `core.proof.tactics.*`
  2. **사용자 프로젝트** (`Project` 스코프) — 지역 `@tactic` 선언
  3. **임포트된 cog** (`ImportedCog` 스코프) — 서드파티 전술 패키지
  4. **verify CLI** — 모든 DSL 참조에 대한 이름 조회

### 13.1 섀도잉 {#13-1-shadowing}

조회 순서:

```
Project > ImportedCog (registration order) > Stdlib
```

첫 번째로 일치하는 항목이 우선합니다. 프로젝트 지역 전술은 항상 동일한 이름의 표준 라이브러리나 임포트된 cog의 전술을 가립니다(shadow). 섀도잉은 우연이 아니라 명시적입니다 — 둘 다 `auto`를 정의하는 두 개의 임포트된 cog는 서로 충돌하지 않고, 더 일찍 등록된 cog가 결정론적으로 우선합니다.

### 13.2 중복 등록 {#13-2-duplicate-registration}

동일한 `(package, name)`을 두 번 등록하면 `E701 duplicate_tactic_registration`으로 실패합니다. 동일한 패키지를 두 개의 서로 다른 스코프(예: 한 번은 `Project`로, 한 번은 `Stdlib`로) 아래에 등록하면 `E702 package_scope_conflict`로 실패하며, 이는 대개 매니페스트 병합 버그입니다.

---

## 14. 확장 지점 {#14-extension-points}

- **cog 매니페스트를 통한 전술 패키지**: `cog add @math/ring-proofs`는 임포트된 전술 패키지를 `ImportedCog` 스코프에 자동으로 연결합니다.
- **SyGuS 기반 전술 합성**: `synthesize` 전략은 함수 본문 합성에서 전체 전술 합성을 제안하는 영역으로 확장됩니다.
- **의존 타입을 위한 인용/역인용**: 현재 인용은 명제와 1차 논리 항을 지원하며, Π / Σ / Path 항에 대한 더 풍부한 인용은 자연스러운 확장 방향입니다.
- **전술 프로파일링**: 증명 실행으로부터 생성되는 전술별 플레임그래프(flamegraph)를 통해 어느 전술이 증명 탐색 시간을 지배하는지 식별합니다.

---

## 11. 참고 자료 {#11-see-also}

- [증명](./proofs.md) — 내장 전술 레퍼런스.
- [신뢰 커널](./trusted-kernel.md) — 모든 전술이 궁극적으로 생성하는 대상.
- [프레임워크 공리](./framework-axioms.md) — 전술이 상속하는 신뢰 태그 시스템.
- [메타프로그래밍](../language/meta/overview.md) — 전술을 실행하는 스테이지 1 실행 모델.
- [레퍼런스 → 전술](../reference/tactics.md) — `proof by …` 블록의 구문 레퍼런스.
