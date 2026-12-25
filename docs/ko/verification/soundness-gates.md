---
sidebar_position: 30
title: "증명 검증의 건전성 게이트"
description: "Verum 문서: 증명 검증의 건전성 게이트."
locale: "ko"
canonicalId: "verification/soundness-gates"
canonicalSha256: "96312dd90a122c86"
slug: "/ko/docs/verification/soundness-gates"
---

# 증명 검증의 건전성 게이트 {#soundness-gates-in-proof-validation}

증명 검증기(`verum_verification::proof_validator`)는 사용자가 제공한
증명 항과 커널 사이에 위치합니다. 그 역할은 모든 "사용자를 신뢰하는"
경로를 명시적인 검증 게이트로 전환하여, 타당한 이유로 증명을 수락하거나
진단 메시지와 함께 거부하도록 하는 것입니다. 이 페이지는 각 증명 규칙을
보호하는 건전성 게이트, 게이트가 작동할 때 발생하는 일, 그리고 새
규칙을 추가할 때 게이트 집합을 확장하는 방법을 열거합니다.

:::note{title="두 개의 구별되는 게이트 계층"}
여기에 문서화된 게이트는 **`proof_validator` 게이트**입니다 —
사용자가 작성한 전술과 구조화된 증명을 커널이 검사 가능한 항으로
정교화(elaborate)하는 상위 수준 증명 트리 검사기입니다.

신뢰 커널 자체(`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`) 내부에는
**두 번째** 건전성 게이트 계층이 존재합니다: 네 가지 결함 수정(η-완전성,
우주 오버플로, 연료 제한 `whnf`, 주장된 타입이 타입인지 검사), 비함수
적용에 대한 `Neutral::NStuck` 게이트, 그리고
[삼중 커널 차등 검증](../architecture/three-kernel-differential.md)이
강제하는 만장일치 합의 계약이 그것입니다. 어느 계층의 버그든 독립적으로
포착되며, 두 계층이 함께 완전한 건전성 파이프라인을 구현합니다.
:::

모든 게이트를 관통하는 아키텍처 규칙은 동일합니다: **검증기는 증명 항이
자신이 해소한다고 주장하는 목표와 구조적으로 대응하지 않는 한 상태를
진행시키지 않습니다**. 구문적 유사성은 수학적 속성의 증명이 아니며,
잘못된 연산자 아래에서의 형태 공유는 동치가 아닙니다.

## 게이트 목록 {#catalogue-of-gates}

### `apply` — 사용자 정의 추론 규칙 {#apply-user-defined-inference-rules}

경로: `validate_apply` → `apply_inference_rule` → catch-all 분기.

catch-all 분기는 `lookup_registered_rule`을 통해 라우팅되며, 이 함수는
`register_inference_rule(name, premises, conclusion)`으로 채워진
`self.inference_rules`를 읽습니다. 규칙 이름을 알 수 없는 경우
"사용자를 신뢰"하는 **폴백은 존재하지 않습니다**: 게이트는 해결책으로
`register_inference_rule`을 가리키는 힌트와 함께
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`를
반환합니다.

항수(arity) 검사도 같은 게이트에서 이루어집니다: 사용자는 규칙 스키마가
선언한 전제 수와 정확히 일치하는 수의 전제를 제공해야 하며, 그렇지
않으면 `"rule '<name>' expects N premises, got M"` 오류가 발생합니다.

### `forall_elim` / `exists_intro` — 양화사 규칙 {#forallelim-existsintro-quantifier-rules}

경로: `apply_inference_rule` → `"forall_elim" | "univ_elim"` 및
`"exists_intro" | "exist_intro"` 분기.

`forall_elim` 게이트는 `premises[0]`이 구문적으로
`ExprKind::Forall { .. }`일 것을 요구합니다. `exists_intro` 게이트는
기대 결론이 구문적으로 `ExprKind::Exists { .. }`일 것을 요구합니다.
이러한 게이트가 없었을 때는 두 규칙 모두 임의의 전제와 임의의 기대
결론을 받아들여 catch-all 건전성 누수와 동일한 문제를 일으켰습니다.

완전한 고차 매칭(어떤 t에 대해 expected = body[x := t]인지 검증)은
별도로 추적되며, 현재의 형태 게이트는 양화되지 않은 항에 이 규칙들을
적용하는 흔한 오용을 잡아냅니다.

### `Hypothesis { id, formula }` — 가설 참조 {#hypothesis-id-formula-referencing-a-hypothesis}

경로: `validate_hypothesis`.

세 가지 게이트가 작동합니다:

1. **건전성 기본 확인**: `formula == expected` (사용자의 논리식이
   주장과 일치함).
2. **참조 확인**: `h{id}`가 스코프 내에 존재함.
3. **내용 확인**: `h{id}` 위치의 가설이 실제로 `formula`를 자신의
   명제로 지니고 있음. 이 게이트가 없으면 `Q == expected`가 구문적으로
   성립할 때마다 사용자가 가설 `h0 : P`를 `Q`를 증명하는 것으로
   재라벨링할 수 있게 됩니다.

(3)에서 불일치하면
`ValidationError::PropositionMismatch { expected, actual }`을 반환합니다.

### `Rewrite { hypothesis, ... }` — 등식을 통한 치환 {#rewrite-hypothesis-substitution-via-equality}

경로: `try_rewrite` (proof_search) 및 `try_rewrite_at`.

이름이 지정된 가설은 `find_hypothesis_index`를 통해 해석됩니다.
해석된 가설은 구조적으로 `Binary { op: Eq, .. }`여야 하며, 그렇지
않으면 게이트는 `"rewrite: hypothesis '<name>' is not an equality"`를
반환합니다. 이름을 무시하고 첫 번째 등식을 찾아 스캔하는 폴백은 존재하지
않습니다 — 사용자의 가설 선택이 존중되며, 그 선택이 잘못되었을 때의
진단도 그대로 제공됩니다.

재귀 워커 `try_rewrite_once`는 전체 `ExprKind` 형태—Call,
MethodCall, Field, TupleIndex, Index, Tuple, Array, Cast, Pipeline,
NullCoalesce, Try—를 포괄하므로 부분항 매칭이 산술/불리언 트리뿐
아니라 함수 호출과 구조화된 리터럴 내부까지 도달합니다.

### `Exact { term }` — 제시를 통한 증명 종결 {#exact-term-discharging-by-exhibition}

경로: `apply_exact` (tactic_evaluation).

항이 다음 중 하나를 충족할 때만 목표를 종결합니다:

1. 이름이 가설로 해석되고 그 가설의 명제가 목표와 구조적으로 동일한
   `Path` — 전형적인 `exact h` 형태입니다.
2. 구조적 동치에 의한 목표 표현식 자체(리터럴 `true ⊢ true`, 반사적
   등식, 목표의 축어적 재진술을 포괄).

그 외의 모든 경우에는 증명 항의 형태와 종결에 실패한 목표를 명시한
`TacticError::Failed`를 반환합니다.

### `Commutativity { left, right }` — 대수적 등식 {#commutativity-left-right-algebraic-equation}

경로: `validate_commutativity` → `is_commutative_pair`.

연산자는 수학적으로 교환 법칙이 성립하는 연산자 화이트리스트(`Add`,
`Mul`, `And`, `Or`, `Eq`, `Ne`, `BitAnd`, `BitOr`, `BitXor`)에
속해야 합니다. 그 외의 모든 연산자(특히 `Sub`, `Div`, `Imply`, `Lt`,
`Le`, `Gt`, `Ge`, `Concat`, `Shl`, `Shr`, `In`)는 피연산자가
구문적으로 뒤바뀌어 있더라도 구조 매처에서 false를 반환합니다. 이
게이트가 없었을 때는 `5 - 3 = 3 - 5`에 대한 "교환 법칙" 증명도
수락되었습니다.

`is_commutative_pair`의 Call 분기는 무조건 false를 반환합니다 —
검증기는 임의의 사용자 정의 함수가 교환 법칙을 따른다고 가정하지
않습니다. 특정 교환 함수를 등록하는 기능은 향후 확장 사항입니다.

### `QuickExplain { unsat_core, explanation }` — 비충족 코어 결론 {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

경로: `validate_quick_explain`.

QuickExplain의 의미론: `unsat_core`의 논리곱은 비충족이므로 이 규칙은
`False`를 결론짓습니다. 결론은 코어 크기와 무관하게 리터럴
`false`입니다. 수정 전에는 빈 코어 분기만 `expected == False`를
검사했고 비어 있지 않은 코어 분기는 무조건 수락으로 빠졌기 때문에,
사용자가 임의의 비충족 코어 목록을 제공하고 임의의 명제를 주장할 수
있었습니다.

수정 후에는 게이트가 균일해져 빈 코어와 비어 있지 않은 코어 모두에 대해
`expr_eq(make_false(), expected)`를 검사합니다. 불일치 시 코어 크기와
사용자가 주장한 내용을 명시하는 진단을 반환합니다.

완전한 비충족 코어 건전성—논리곱이 실제로 비충족인지 확인하기 위해
SMT로 재검사하는 것—은 별도로 추적됩니다.

### `ApplyDef { def_proof, original, name }` — 정의 전개 {#applydef-defproof-original-name-definition-unfolding}

경로: `validate_apply_def`.

이 규칙의 의미론은 "`original`에서 정의 `name`을 전개하여 `expected`를
얻는다"입니다. 게이트는 `def_proof.conclusion()`이
`Binary { op: Eq, .. }`—즉, 정의 등식 `name == body`의 형태—일 것을
요구합니다. 이 게이트가 없으면 사용자는 `expected`의 임의의 증명을
임의의 `original`/`name` 주장과 짝지을 수 있었습니다. 수정 전에는
`def_proof`가 `expected`와 같기만 하면 무엇을 결론짓든 허용되었습니다.

완전한 apply-def 건전성(`expected = original[name := body]` 검증)은
치환 장치가 필요하며 별도로 추적됩니다. 형태 게이트는 가장 흔한
오용—전혀 정의 등식이 아닌 `def_proof`를 전달하는 경우—을 잡아냅니다.

### `SkHack { formula, skolemized }` — 스콜렘화 전제 형태 {#skhack-formula-skolemized-skolemization-premise-shape}

경로: `validate_sk_hack`.

스콜렘화는 변환 `∃x. P(x) → P(f(free_vars))`입니다. 게이트는
`formula.kind`가 `ExprKind::Exists { .. }`일 것을 요구합니다 — 그렇지
않으면 SkHack이 비존재 양화 논리식에 적용되는 것이므로 규칙이 건전하게
작동할 수 없습니다. 수정 전에는 `formula` 매개변수가 `_`로 바인딩되어
완전히 무시되었으므로, `skolemized == expected`가 구문적으로 일치하기만
하면 사용자가 어떤 항(리터럴 `true`, 산술 표현식 등 무엇이든)도
스콜렘화할 수 있었습니다.

완전한 스콜렘화 건전성(어떤 새로운 `f`에 대해
`skolemized = body[x := f(free_vars)]`인지 검증)은 고차 치환이
필요하며 별도로 추적됩니다. 형태 게이트는 가장 흔한 오용인 존재
양화사가 전혀 없는 논리식에 SkHack을 적용하는 경우를 포착합니다.

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — 양화사 재작성 {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

경로: `validate_pull_quantifier`, `validate_push_quantifier`,
`validate_elim_unused_vars`.

각 규칙은 입력 논리식에 대한 구조적 전제 조건을 가집니다:

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)`는 입력이 적어도 하나의
  피연산자가 양화사인 `Binary { left, right, .. }`일 것을 요구합니다.
  그렇지 않으면 끌어낼 양화사가 없습니다.
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)`는 본문이
  `Binary { .. }`인 양화사를 요구합니다. 그렇지 않으면 양화사를 밀어
  넣을 내부 구조가 없습니다.
- **ElimUnusedVars**: `∀x.P → P` (x ∉ FV(P)일 때)는 입력이 양화사일
  것을 요구합니다. 양화되지 않은 논리식에는 제거할 변수가 없습니다.

수정 전에는 세 검증기 모두 `_formula` 매개변수를 `_`에 바인딩하여
완전히 무시했고 `result == expected`만 검사했습니다. 사용자가 리터럴
`true`에 이 "재작성" 중 아무것이나 적용해도 규칙이 통과했습니다. 수정
후에는 각 규칙이 형태 검사를 통과하지 못한 논리식을 명시하는 진단과
함께 형태 불일치 입력을 거부합니다. 완전한 자유 변수 /
신선성(freshness) 검사는 별도로 추적됩니다.

### `IffOEq { iff_proof, left, right }` — 쌍조건에서 방향성 등식으로 {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

경로: `validate_iff_oeq`.

`iff_proof`를 내부적으로 검증하고 주장 형태
`(left = right) == expected`를 확인한 뒤, 게이트는
`iff_proof.conclusion()`이 구조적으로 `l == left`이고 `r == right`인
`Binary { op: Iff | Eq, left: l, right: r }`인지 검증합니다. 이
게이트가 없으면 사용자는 `P <=> Q`의 iff 증명을 무관한 `A`, `B`에 대한
주장 `A = B`와 짝지을 수 있었습니다 — 수정 전에는 iff 증명이
내부적으로 검증되고 `(A = B) == expected`가 일치하므로 불일치를
수락했습니다.

대칭성은 묵시적으로 추론되지 **않습니다**: 등호가 교환 가능하더라도
`B <=> A`는 `A = B` 주장을 충족하지 않습니다. 게이트가 의미적 동치가
아니라 구조적 형태를 검사하기 때문이며, 명시적 대칭성은 별도의 증명
단계에서 와야 합니다.

### `Distributivity { formula }` — 대수적 등식 {#distributivity-formula-algebraic-equation}

경로: `validate_distributivity` → `is_distributivity_shape`.

논리식은 인식된 `(outer, inner)` 연산자 쌍 중 하나에 대해 표준 분배
법칙 형태 중 하나와 구조적으로 일치해야 합니다:

| Outer    | Inner    | 도메인     |
|----------|----------|------------|
| `Mul`    | `Add`    | 산술       |
| `And`    | `Or`     | 논리       |
| `Or`     | `And`    | 논리, 쌍대 |
| `BitAnd` | `BitOr`  | 비트       |
| `BitOr`  | `BitAnd` | 비트, 쌍대 |

양방향 모두 검사합니다: 좌분배
`a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)`와 우분배
`(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`. 부분 표현식
비교는 `expr_eq`를 사용하므로 임의의 부분 표현식이 동작합니다 — 이
규칙은 리터럴이 아니라 구조적입니다. `BoolLit(true)`와 같은 논리식은
어떤 형태와도 일치하지 않으므로 거부됩니다.

### 재작성 규칙 조건 — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

경로: `validate_rewrite_rule_application` → 각 `rule.conditions[i]`에
대해 `discharge_rewrite_condition` 호출.

조건부 재작성(예: `b ≠ 0`을 요구하는 `safe_div(a, b) → a / b`)은
인스턴스화된 각 조건이 성립할 때만 건전합니다. 게이트는 정확히 네 가지
형태만 수락합니다:

1. 리터럴 `true`.
2. 반사적 등식 `x == x`.
3. 조건이 등록된 공리와 일치함.
4. 조건이 현재 스코프에 있는 가설과 일치함.

그 외의 모든 경우에는 해당 조건을 명시한
`ValidationError::RewriteError { "unverified condition" }`을
반환합니다. 조용한 수락은 존재하지 않습니다 — 이러한 구조적 일치 중
하나가 없으면 재작성은 `register_axiom` / `add_hypothesis`를 가리키는
해결책 힌트와 함께 거부됩니다.

### `recheck_with_smt` — 가설 번역 {#recheckwithsmt-translating-hypotheses}

경로: `recheck_with_smt`.

스코프 내의 각 가설은 공유 번역기를 통해 SMT 표현식으로 번역되어
솔버에 단언(assert)됩니다. 깔끔하게 번역되지 않는 가설은
건너뜁니다(건전하고 보수적인 처리 — 공허한 참을 단언하는 대신 해당
가정 없이 동작함). 수정 전에는 루프가 새로운 `Bool::new_const(name)`을
바인딩하고 **그것**을 단언하여 가설의 명제를 완전히 폐기했습니다.
솔버는 내용과 무관하게 모든 가설을 `h0 := true`로 보았으므로, 반례를
찾았어야 할 재검사들이 조용히 통과했습니다.

### `recheck_with_smt` — 자유 변수의 정렬(Sort) 추적 {#recheckwithsmt-sort-tracking-for-free-variables}

경로: `interpolation::quantifier_eliminate`.

`collect_typed_variables_from_bool`을 통해 논리식의 AST를 순회하여 각
변수의 실제 정렬(Int, Bool, Real, Bool, …)을 수집합니다. 바인딩된
변수 구성은 `Dynamic::fresh_const(name, &sort)`를 사용하므로 존재
양화사가 본문에 자유롭게 나타나는 것과 동일한 SMT 상수를 바인딩합니다.
수정 전에는 모든 변수의 기본값이 Bool로 설정되어 QE 전술이 공허한
양화사에 대해 작동했습니다(SMT는 이름과 정렬 모두로 상수를 구별하므로
`Bool::new_const("x")`는 자유 `Int::new_const("x")`를 바인딩하지
못함).

## 가설 컨텍스트 {#hypothesis-context}

`HypothesisContext::iter_propositions`는 모든 스코프의 모든 가설을
순회하며, 건전성 검사 코드가 대상 명제가 어떤 이름에 바인딩되었는지와
무관하게 현재 가정되어 있음을 O(n)으로 인식할 수 있게 합니다.
`discharge_rewrite_condition`과, 인스턴스화된 조건이 이미 컨텍스트에
있음을 인식해야 하는 임시 게이트들이 이를 사용합니다.

## Bool 타입 가설 {#bool-typed-hypotheses}

증명 탐색 엔진은 외부에서 채워지는
`bool_typed_hypotheses: HashSet<Text>` 레지스트리를 유지합니다.
호출자는 `register_bool_hypothesis(name)`을 통해 가설을 Bool로
등록합니다. `cases_on h` 흐름이 이 집합에 이름이 포함된 Path 형태의
가설을 만나면 두 개의 부분 목표로 분기합니다: 하나는 `hyp == true`를,
다른 하나는 `hyp == false`를 도출된 가설로 지닙니다(단순한 불리언
리터럴이 아님 — 등식이 선택된 분기를 분석 중인 변수에 다시 연결함).

엔진은 비어 있는 레지스트리 상태로 시작합니다: "이 이름은 Bool처럼
보인다"와 같은 하드코딩된 휴리스틱은 없습니다. Bool 여부는 호출자의
타이핑 컨텍스트에서 옵니다.

## 배리언트 타입 메타데이터 {#variant-type-metadata}

`register_variant_type(type_name, ctors)`를 통해 채워지는 단일
레지스트리 `variant_map: HashMap<TypeName, Vec<CtorName>>`가 여러
게이트를 구동합니다:

- **생성자 사례 분석** (`try_cases_on`): 헤드가 등록된 어떤 배리언트에
  속하는 `Call`은 해당 배리언트의 등록된 생성자당 하나의 부분 목표를
  생성합니다.
- **변수 타입 추론** (`infer_variable_type`): 목표/가설에서
  `var == Ctor(...)` 형태를 탐색하고 `variant_map`에서 Ctor를
  조회하여 부모 타입을 반환합니다. 이름 휴리스틱도, "Nat"으로의 기본값
  폴백도 없습니다.
- **귀납법을 위한 생성자 조회** (`get_type_constructors`):
  레지스트리에서 생성자 이름을 읽습니다. 재귀 인자 메타데이터는
  `register_variant_recursion`을 통해 채워지는 병렬
  `variant_recursive_args` 레지스트리에서 가져옵니다.

증명 엔진은 표준 라이브러리 타입 이름에 대한 하드코딩된 지식을 전혀
가지고 있지 않습니다. 배리언트 타입을 인식하는 모든 결정은
레지스트리를 거칩니다.

## 건전성 진단 읽기 {#reading-a-soundness-diagnostic}

게이트가 작동하면 진단 메시지에는 문제가 된 증명 단계의 위치와 해결
방법을 파악하기에 충분한 정보가 포함됩니다. 전형적인 형태는 다음과
같습니다:

- `unknown inference rule '<name>'. Register it via
  ProofValidator::register_inference_rule before referencing it
  in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' —
  register it as an axiom or introduce it as a hypothesis before
  rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical
  distributivity shape`
- `induction: type '<name>' is not registered. Call
  ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the
  variant type via register_variant_type, or attach the type to a
  hypothesis like '<var> == SomeCtor(...)'.`

각 진단은 무엇이 실패했는지, 왜 실패했는지, 그리고 이를 고치는 API
호출을 명시합니다. 검증기는 결코 일반적인 "proof failed"를 방출하지
않습니다 — 사용자의 전술이 잘못되었다면 어떤 게이트가 작동했는지 알 수
있습니다.

## 새 규칙 추가하기 {#adding-a-new-rule}

`validate_<new_rule>`을 구현할 때는 다음 절차를 따르십시오:

1. 규칙이 의존하는 **구조적 전제**를 식별합니다(예: "논리식은 두
   부분으로 된 등식이어야 한다", "전제는 양화되어 있어야 한다").
2. 테스트에서 독립적으로 실행할 수 있도록 해당 전제를 별도의
   `is_<shape>` 술어로 구현합니다.
3. 검증기 함수는 먼저 `is_<shape>(args)`를 호출하고, 불일치 시 실제
   형태와 기대 형태를 명시한 진단과 함께
   `ValidationError::ValidationFailed`를 반환합니다.
4. 무동작(no-op) 패스 이후에 **절대로** `Ok(expected.clone())`를
   반환하지 마십시오. `apply_inference_rule`의 catch-all 분기가 바로
   그 지름길을 택했기 때문에 여러 건전성 누수의 원인이
   되었습니다(`inference_rule_soundness.rs` 및
   `commutativity_soundness.rs` 회귀 스위트 참고).

## 회귀 테스트 코퍼스 {#regression-test-corpus}

각 게이트는 수정 전에는 조용히 통과했을 증명 항을 구성하고 수정
후에는 이를 거부함을 단언하는 회귀 테스트로 고정되어 있습니다. 이
코퍼스는 `verification` 테스트 스위트 아래에 있습니다:

- `inference_rule_soundness.rs` — 알 수 없는 규칙 + 항수 + 양화사 형태
  게이트.
- `hypothesis_content_check.rs` — 가설 내용 게이트.
- `rewrite_condition_soundness.rs` — 조건부 재작성 게이트.
- `recheck_smt_hypothesis_translation.rs` — SMT 재검사 컨텍스트.
- `expr_eq_alpha_equivalence.rs` — `expr_eq_with_binding`의 α-동치.
- `commutativity_soundness.rs` — 교환 법칙 연산자 화이트리스트.
- `exact_tactic_soundness.rs` — `exact` 구조적 검증.
- `vcgen_errdefer_normal_path.rs` — 정상 경로에서의 errdefer 무동작.
- `iff_oeq_soundness.rs` — `IffOEq`에서 `iff_proof`와 주장 쌍의 연결.
- `apply_def_soundness.rs` — `ApplyDef`에서 `def_proof`가 등식을
  결론지어야 하는 게이트.

코퍼스 전반에 걸쳐 소스 코드에 문서화된 모든 "우선은 사용자를 신뢰한다"
경로마다 해당 건전성 게이트를 검증하는 부정 테스트(negative test)가
최소 하나 이상 존재합니다.
