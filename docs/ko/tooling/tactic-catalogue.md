---
sidebar_position: 11
title: "전술 카탈로그"
description: "Verum 문서: 전술 카탈로그."
locale: "ko"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/ko/docs/tooling/tactic-catalogue"
---

# `verum tactic` — 산업 등급 전술 조합기 카탈로그 {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

이 페이지는 한 번도 정리를 증명해 본 적 없는 개발자를 위해 작성된
Verum 전술(tactic) 시스템의 완전한 레퍼런스입니다. 먼저 기본 개념(전술이란
*무엇인가*? 왜 필요한가?)에서 출발해 목표 스택(goal-stack) 멘탈 모델을
쌓은 뒤, 15가지 표준 조합기와 그 대수적 법칙을 살펴봅니다.

이 문서를 다 읽고 나면 다음 내용을 이해하게 됩니다.

- 증명 목표(goal)란 무엇이며 Verum이 이를 어떻게 표현하는가.
- 왜 커널이 모든 단계를 검증하는 가운데 전술을 한 번에 하나씩 적용해
  증명을 구성하는가.
- 어떤 Verum 증명으로든 조합할 수 있는 15가지 표준 조합기.
- 증명 단순화기(simplifier)가 전술 표현식을 정규화할 때 사용하는
  12가지 대수적 법칙.
- `verum tactic list / explain / laws`가 이 카탈로그를 프로그래밍 방식으로
  어떻게 제공하는가.

Coq / Lean / Isabelle에 이미 익숙하다면 바로
**[15가지 표준 조합기](#the-15-canonical-combinators)**로 건너뛰어도 좋습니다.
증명을 처음 작성해 본다면 여기부터 시작하세요.

---

## 빠른 시작 {#quick-start}

실행 가능한 `fn main()`과 같은 모듈에서 `proof by auto`로 두 개의 대수 항등식
정리를 해소하세요:

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## 전술이란 무엇인가? {#what-is-a-tactic}

**정리(theorem)**는 "모든 정수 `x`에 대해, `x > 0`이면 `succ(x) > 0`이다"와
같은 주장입니다. **증명(proof)**은 그 주장을 정당화하는 구성(construction)입니다.

증명 지원이 없는 프로그래밍 언어에서 그러한 주장은 단순한 주석에
불과합니다. 반면 Verum에서는 정리와 함께 그 증명을 작성하며, Verum의
작은 신뢰 핵심인 **커널(kernel)**은 모든 추론 단계가 유효할 때만 증명을
수락합니다. 커널이 수락하면 그 정리는 영구히 코퍼스의 일부가 되며, 향후
어떠한 편집도 이를 무너뜨릴 수 없습니다.

그렇다면 증명을 어떻게 *구축*할까요? 모든 변수 바인딩, 모든 타입 상승,
모든 커널 규칙 호출을 포함해 전체 증명 항(proof term)을 수작업으로 작성할
수도 있습니다. 한 줄짜리 정리라면 괜찮지만 실제 코퍼스에서는 작성이
불가능합니다. 일반적인 Verum 정리 하나만 해도 내부적으로는 수십 번의
커널 규칙 적용을 생성합니다.

**전술(tactic)**은 "현재 목표에 대해 이 증명 단계를 실행하라"고 지시하는
작은 명령입니다. 예를 들면 다음과 같습니다.

- `intro` — "목표가 `forall x. P(x)`라면 `x`를 도입하고 목표를
  `P(x)`로 축소하라."
- `apply succ_pos` — "보조정리 `succ_pos`의 결론이 내 목표와 일치하므로
  이를 사용하라."
- `auto` — "단순화, 반사성(reflexivity), 결정 절차 등 표준 자동화를
  시도하라."

증명은 **전술의 시퀀스**로 작성합니다. 커널은 각 전술을 순회하며 효과를
검증하고, 수락(목표 해소)하거나 거부(무엇이 잘못되었는지 알려주는 오류)합니다.
개발자가 커널 항을 직접 구성할 필요는 없으며, 전술이 이를 대신해 줍니다.

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // x와 가설 x > 0을 도입
        apply add_pos_pos        // succ(x) = x + 1; 두 피가수 모두 양수
        auto                     // 남아 있는 자명한 목표를 모두 해소
    };
```

세 개의 전술만으로 커널이 수락하는 정리가 완성됩니다. 원시 증명 항은
직접 다룰 필요가 없습니다.

---

## 목표 스택 모델 {#the-goal-stack-model}

커널이 증명을 검사하기 시작할 때, 커널은 하나의 **목표(goal)** — 즉
증명하려는 정리(`ensures` 절과 로컬 컨텍스트인 변수, 가설, 스코프 내
보조정리의 결합) — 를 제시합니다.

각 전술은 다음 세 가지 중 하나를 수행합니다.

1. **목표를 닫음(Closes the goal)** — 커널이 이 목표에 대한 증명을 완료로
   표시합니다. 더 이상 남은 작업이 없습니다.
2. **목표를 더 작은 목표로 교체함** — 예를 들어 `P -> Q`에 `intro`를
   적용하면 목표가 `Q`로 줄어들고 `P`는 가설 컨텍스트로 이동합니다.
3. **목표를 여러 목표로 분할함** — 예를 들어 `A ∧ B`에 `split`을
   적용하면 `A`와 `B`라는 두 개의 목표가 생성됩니다. 각각은 별도로
   해소해야 합니다.

따라서 어느 시점에서든 증명 상태는 **미해결 목표(open goals)의 스택**입니다.
증명 본문은 스택이 비어 있는 상태로 끝나야 합니다. 세 개의 목표 중 하나를
전술이 닫으면 두 개가 남고, 다음 전술은 스택 최상단에서 동작합니다.

이 구조가 아래의 **포커스 조합기**(`all_goals`, `index_focus`, `named_focus`,
`per_goal_split`)의 기반이 됩니다. 이 조합기들을 사용하면 스택 최상단뿐
아니라 미해결 목표 스택 전반에 걸쳐 초점을 지정할 수 있습니다.

---

## "커널 검증됨"의 의미 {#what-does-kernel-checked-mean}

Verum은 **LCF 원칙**을 따릅니다. 즉, 오직 작은 코어(커널)만이 증명 항을
구성할 수 있도록 신뢰받습니다. 아무리 정교한 전술이라도 결국에는 커널이
검사하는 커널 규칙 적용을 방출합니다. 커널이 거부하면 전술이 실패하므로
잘못된 증명을 커밋할 방법은 없습니다.

이는 다음을 의미합니다.

- 버그가 있는 사용자 정의 전술은 실패를 명확히 알릴 수는 있어도 거짓
  정리를 만들어 낼 수는 없습니다.
- LLM이 생성한 증명 단계(**[LLM 전술 프로토콜](/ko/docs/tooling/llm-tactic)**
  참고)도 커널이 다시 검사하므로, LLM의 환각이 코퍼스를 오염시킬 수
  없습니다.
- 잘못 구성된 자동화(`auto`가 틀린 항을 반환하는 경우)는 증명이 커밋된
  뒤가 아니라 경계에서 즉시 포착됩니다.

커널은 작습니다(이식 가능한 네이티브 `proof_checker`의 17개 타이핑 및 변환 규칙,
`verum audit --kernel-rules`가 보고하는 25개의 감사 규칙, 그리고
`verum_kernel::proof_tree::KernelRule`의 38개 타입 배리언트 —
**[신뢰 커널](/ko/docs/verification/trusted-kernel)** 참고).
이 페이지에서 읽는 모든 요소 — 전술, 조합기, 단순화기, 증명 탐색 — 는
커널 **외부**에 존재합니다. 커널은 어떤 전술이 항을 생성했는지는 신경
쓰지 않고, 오직 그 항이 올바르게 형성되었는지만 검사합니다. 이러한 분리가
Verum의 신뢰 경계(trust boundary)를 견고하게 만듭니다.

---

## 왜 조합기인가? {#why-combinators}

작은 전술 집합은 개별 목표를 처리하지만, 이를 합성할 수단이 필요합니다.
"이것을 실행한 뒤 저것을 실행하라", "이것을 시도하고 실패하면 저것을
시도하라", "목표가 변하지 않을 때까지 반복하라", "남은 모든 목표에 대해
이것을 실행하라"와 같은 합성 수단이 바로 **조합기(combinators)**입니다.

Verum은 중복이나 누락 없이 모든 합성 패턴을 포괄하는 정확히 15가지
표준 조합기를 제공합니다.

| 필요 | 조합기 |
|---|---|
| 두 전술을 순서대로 실행 | `seq` (`a ; b`) |
| `a`를 시도하고 실패하면 `b`를 시도 | `orelse` (`a \|\| b`) |
| 여러 대안을 시도해 처음 성공한 것을 채택 | `first_of` (`first { … }`) |
| 고정점에 도달할 때까지 전술 반복 실행 | `repeat` |
| 횟수를 제한하여 동일하게 반복 실행 | `repeat_n` |
| 전술을 시도하고 실패 시 아무것도 하지 않음 | `try` |
| 목표를 완전히 닫도록 강제 | `solve` |
| 아무 작업 없이 항상 성공하는 전술 | `skip` |
| 항상 실패하는 전술 | `fail` |
| 모든 미해결 목표에 전술 실행 | `all_goals` |
| i번째 미해결 목표에 포커스 | `index_focus` |
| 레이블로 목표에 포커스 | `named_focus` |
| 미해결 목표들에 분기를 일대일로 분배 | `per_goal_split` |
| 전방(forward) 스타일의 중간 사실 도입 | `have` |
| 명시적 인자로 보조정리 적용 | `apply_with` |

이 조합기들은 함께 작고 완전한 대수 구조를 이룹니다. 증명 단순화기는
아래의 대수적 법칙을 사용해 커널이 전술 표현식을 받기 전에 이를
정규화합니다(`skip ; t`는 `t`가 되고, `(t || u) || v`는 `t || (u || v)`가
됩니다).

---

## 처음부터 끝까지 따라가는 예제 {#end-to-end-worked-example}

표준 조합기만 사용해 처음부터 정리를 하나 증명해 봅시다.

주장: **모든 정수 x에 대해, x가 양수이면 x + 1도 양수이다**.

```verum
mount core.proof.tactics.*;          // 표준 전술들을 스코프로 가져옴

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // 단계 1: 가설 `x > 0`을 로컬 컨텍스트에 이름 있는 가설 `h`로 도입
        intro h

        // 단계 2: 단순 산술을 사용해 목표를 재작성
        // `linarith`는 정수 위의 선형 산술 결정 절차이며,
        // `h : x > 0`을 보고 `x + 1 > 0`을 증명합니다.
        linarith
    };
```

두 개의 전술입니다. 커널은 다음과 같이 단계별로 처리합니다.

- `intro h` — `forall x. x > 0 -> x + 1 > 0`(정교화된 목표)을 보고 `x`를
  도입한 뒤 `x > 0`을 `h`로 바인딩합니다. 새 목표는 `x + 1 > 0`입니다.
- `linarith` — 스코프에 `h : x > 0`이 있는 상태에서 목표 `x + 1 > 0`을
  보고 선형 산술 결정 절차를 실행해 닫힌 증명을 생성합니다. 이제 목표
  스택이 비어 있습니다.

증명이 완료되었습니다. 커널은 인증서를 발행하고, 클로저 해시가
기록되며(**[증분 캐시](/ko/docs/tooling/incremental-cache)** 참고),
정리는 영구히 코퍼스의 일부가 됩니다.

만약 `apply some_nonsense_lemma`처럼 잘못된 전술을 작성하면 커널은
어느 단계가 왜 실패했는지 알려주는 구조화된 거부를 반환합니다. 이러한
거부를 조치 가능한 수정 제안으로 바꾸는 구조화 제안 엔진은
**[증명 복구](/ko/docs/tooling/proof-repair)**를 참고하세요.

---

## 15가지 표준 조합기 {#the-15-canonical-combinators}

이 카탈로그는 Verum 전술 시스템의 **단일 진실 공급원(single source of truth)**입니다.
IDE 자동 완성, 문서 생성기, 증명 단순화기, CI 형태 고정 검증 모두 이
카탈로그를 참조합니다. `verum tactic` 하위 명령은 이 카탈로그를
프로그래밍 방식으로 제공합니다.

### 범주 {#categories}

15가지 조합기는 5개의 개념적 범주로 묶입니다.

| 범주 | 구성원 | 역할 |
|---|---|---|
| **identity** | `skip`, `fail` | `seq` / `orelse`의 항등원(대수적 중립 원소). |
| **composition** | `seq`, `orelse`, `first_of` | 여러 전술을 하나로 합성. |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | 평가 흐름 제어(루프, 소프트 실패, 완전 해소 가드). |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | 미해결 목표 스택 전반에 걸쳐 초점 지정. |
| **forward** | `have`, `apply_with` | Lean / SSReflect 스타일 전방 체이닝(forward chaining). |

`verum tactic list --category <C>`는 범주별로 필터링하며,
`verum tactic explain <name>`은 단일 조합기에 대한 전체 문서를 제공합니다.

### 항등(Identity) {#identity}

#### `skip` {#skip}

항등 전술입니다. 항상 성공하며 증명 상태를 변경하지 않습니다. `seq`의
항등원으로, `skip ; t ≡ t ≡ t ; skip`이 성립합니다.

단독으로 `skip`을 작성할 일은 없지만 조건부 조합기에서 핵심적인 역할을
합니다.

```verum
if has_hypothesis(h) { intro } else { skip }
```

`h`가 스코프에 있으면 `intro`가 실행되고, 그렇지 않으면 조건문은
무동작(no-op)으로 축소됩니다.

#### `fail` {#fail}

항상 실패하는 전술입니다. `orelse`의 항등원으로, `fail || t ≡ t`가
성립합니다. "아무것도 하지 않고 통과"하는 것이 버그가 되는 체인에서
사용자가 반드시 성공하는 분기를 제공하도록 강제합니다.

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      반드시 목표를 닫아야 함; 폴백 없음.
```

### 합성(Composition) {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

순차 합성입니다. `t1`을 실행한 뒤 그 결과로 생성된 모든 하위 목표에
`t2`를 실행합니다. 결합법칙이 성립하며, 단순화기는 이를 우측 결합으로
정규화합니다.

```verum
intro ; split ; auto
```

이는 `intro`를 실행한 다음 각 미해결 목표에 `split`을 실행하고, 그 결과로
나온 각 목표에 `auto`를 실행합니다.

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

선택 조합기입니다. `primary`를 시도하고 실패하면 `fallback`을 시도하며,
먼저 성공하는 쪽이 채택됩니다. 디스패치 체인에서 널리 사용됩니다.

```verum
ring || nlinarith
```

`ring`은 빠르지만 환(ring) 항등식만 처리하고, `nlinarith`는 더 느리지만
더 일반적입니다. 먼저 `ring`을 시도하고 실패하면 폴백합니다.

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

목록에서 첫 성공 선택을 수행합니다. 중첩된 `orelse`와 동일하지만 대안이
3개 이상일 때 가독성이 더 좋습니다. 단일 원소 형태는
`first_of([t]) ≡ t`로 축소됩니다.

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// 쉼표를 사용하는 리스트 형식도 허용됩니다:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### 제어(Control) {#control}

#### `repeat` {#repeat}

무제한 반복입니다. 고정점에 도달하거나 본문이 실패하거나 더 이상 진전이
없을 때 멈춥니다. 종료성은 증명 상태 관리자의 "목표 변경 없음" 감지기에
의해 보장되며, 상태를 진전시키지 못하는 전술은 즉시 루프를 중단합니다.

```text
repeat { simp ; rewrite_with(assoc) }
```

항이 안정화될 때까지 계속 단순화하고 재작성합니다.

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

제한된 반복으로 `body`를 최대 `count`번 실행합니다. 단순화기가 활용하는
두 가지 대수적 지름길이 있습니다.

- `repeat_n(0, t) ≡ skip` — 0회 반복은 어떤 작업도 수행할 수 없으므로
  축소됩니다.
- `repeat_n(1, t) ≡ t` — 1회 반복은 본문 그 자체와 같으며, 루프
  오버헤드는 `n ≥ 2`일 때만 나타납니다.

#### `try` (`try { t }`) {#try-try-t}

소프트 실패(soft-fail)입니다. `body`를 실행하고 실패하면 증명 상태를
변경하지 않은 채 `try` 자체는 성공합니다. `t || skip`으로 디슈거(desugar)됩니다.

```verum
try { norm_num } ; auto
```

적용 가능하면 `norm_num`을 실행하고, 그렇지 않으면 상태를 그대로 두고
다음으로 넘어갑니다. "적용되면 좋은" 전처리 단계로 유용합니다.

#### `solve` (`solve { t }`) {#solve-solve-t}

**완전 해소 가드(Total-discharge guard)**입니다. `body`를 실행한 뒤
미해결 목표가 하나라도 남아 있으면 전체 전술이 **실패**합니다. 이는
조합기가 선언할 수 있는 가장 강력한 계약으로, 포커스된 목표를 완전히
닫겠다고 보장합니다.

```verum
solve { intro ; auto }   // 목표를 완전히 닫도록 보장
```

대수적 법칙: 목표가 비어 있지 않은 상태로 남아 있을 때마다
`solve { skip } ≡ fail`이 성립합니다. 완전 해소를 기대하는 증명의
말단(leaf)에서 `solve`를 사용하면, "자동화"가 실수로 목표를 열어 두고
조용히 반만 성공하는 대신 즉시 오류를 드러냅니다.

### 포커스(Focus) {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

열려 있는 모든 목표에 독립적으로 `body`를 적용합니다. 어느 하나의
목표에서라도 `body`가 실패하면 전체가 실패합니다. 분기 전술과 자주 함께
사용됩니다.

```verum
split ; all_goals { auto }
```

`split`이 두 개의 목표(`A`와 `B`)를 생성한 뒤 `all_goals { auto }`가
각 목표에 `auto`를 실행합니다.

`all_goals { skip } ≡ skip` — 모든 목표에 `skip`을 적용하는 것은
동작상 무동작(no-op)과 같습니다.

#### `index_focus` (`i: t`) {#indexfocus-i-t}

`i`번째 목표(1부터 시작)에 포커스합니다. 해당 목표에만 `body`를
실행하고, 나머지 목표는 나중을 위해 보존합니다.

```text
split ; 1: { auto } ; 2: { ring }
```

`split`이 두 개의 목표를 생성한 뒤 첫 번째 목표에는 `auto`를, 두 번째
목표에는 `ring`을 실행합니다.

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

`label`이라는 레이블이 붙은 목표에 포커스합니다. 목표 레이블은
`intro_as` / `case` 도입에서 생성됩니다.

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

`destruct h`가 두 개의 이름 있는 목표(`left`와 `right`)를 생성하면 각
핸들러는 자신이 맡은 레이블의 분기에서만 실행됩니다.

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

미해결 목표들에 분기를 일대일로 분배합니다. 목표 수와 분기 수가 다르면
실패합니다. 이러한 엄격한 일치는 의도된 설계로, 목표 수가 예상보다 적을
때 분기를 조용히 버려 논리 오류가 숨겨지는 것을 방지합니다.

```verum
split ; [ auto ; ring ]
```

첫 번째 분기는 첫 번째 목표를, 두 번째 분기는 두 번째 목표를 처리합니다.
만약 `split`이 두 개가 아닌 세 개의 목표를 생성했다면 이 전술은 즉시
실패합니다.

### 전방(Forward) {#forward}

전방 스타일 조합기는 증명의 나머지 부분에서 이름으로 인용할 수 있는
중간 사실을 도입합니다. 이는 목표에서 거꾸로 거슬러 올라가는 후방
체이닝(`intro` / `apply`)과 대비됩니다.

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

전방 스타일의 가설 도입입니다. `proof`를 통해 `T`를 증명하고 이를
`h`로 바인딩한 뒤 원래 목표로 계속 진행합니다.

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

이후 증명의 뒷부분에서 가설 `h`를 인용할 수 있습니다. `proof`가 `T`를
해소하지 못하면 실패하며, 바인딩된 이름은 성공했을 때만 스코프에
진입합니다.

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

명시적 인스턴스화를 동반한 보조정리 적용입니다. 타입 추론이 적절한
증인(witness)을 선택하지 못할 때 사용합니다. 인자들은 선언 순서대로
보조정리의 타입 변수에 치환되며, 인자 개수(arity)가 맞지 않으면 즉시
실패합니다.

```text
apply add_comm with [a, b]
```

개념적으로는 `apply add_comm; instantiate(a); instantiate(b)`와
동일하지만 한 줄로 작성할 수 있습니다.

---

## 12가지 대수적 법칙 {#the-12-algebraic-laws}

증명 단순화기는 실행 전에 전술 표현식을 정규화하기 위해 다음 항등식을
활용합니다. 단순화기가 사용자가 작성한 표현식을 재작성할 수 있으므로
증명 항을 읽거나 디버깅할 때 이 법칙들을 이해하고 있으면 유용합니다.

| 법칙 | 명제 |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (미해결 목표가 남아 있을 때)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

각 법칙은 아래 JSON 스키마에서 참여하는 조합기들과 연결되어 있습니다.

:::note{title="이 법칙들에서 &quot;성립한다&quot;의 의미"}
12개 법칙 중 8개는 조합기 트리의 구조적 동등성 위에서 이를 판정하는
전용 술어(`crates/verum_smt/src/tactic_laws.rs`의
`check_andthen_left_identity` 및 관련 함수들)를 가지고 있으며, 나머지
4개는 `normalize()`를 통해 검증됩니다. 단위 테스트 스위트가 기본 전술들에
대해 이들을 검증하며, 그중 두 테스트는 목록 자체 — `SIMPLIFIER_APPLIES`에
정확히 12개 항목이 존재하고 카탈로그의 모든 법칙이 그 안에 포함된다는 점 —
를 고정해 법칙이 조용히 문서에만 남는 일이 없도록 합니다.

이 법칙들은 단순화기가 소비하는 수준인 **조합기 대수 위의 재작성 규칙
항등식**으로 검사됩니다. 증명 상태에 대한 의미론적 동치성으로 기계 검증된
것은 아닙니다. 현재 전술 조합기에 대한 Verum 측 증명 코퍼스는 없으며,
`core/proof/tactics/`에는 `theorem`이 포함되어 있지 않습니다.
:::

---

## CLI 인터페이스 {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

표준 카탈로그의 모든 조합기를 한 줄 의미 요약과 함께 출력합니다. JSON
출력은 안정적인 스키마를 제공합니다.

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

`--category`가 없으면 `count`는 항상 15입니다. `--category <C>`를
지정하면 `count`는 해당 범주의 원소 개수입니다. 다섯 범주의 원소 수를
합하면 15가 됩니다.

### `verum tactic explain <name>` {#verum-tactic-explain}

단일 조합기에 대한 전체 문서를 제공합니다. 시그니처, 시맨틱, 예제,
이 조합기가 참여하는 대수적 법칙(`lhs ≡ rhs` 표기와 근거 포함), 그리고
문서 생성기가 사용하는 안정적인 `doc_anchor`가 출력됩니다.

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

알 수 없는 이름을 입력하면 0이 아닌 종료 코드로 종료합니다.

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

12가지 표준 대수적 법칙을 구조화된 목록으로 출력합니다. 조합기 항목에서
참조되는 모든 법칙은 반드시 이 목록에 존재해야 하며, 카탈로그는 문서
생성기와 증명 단순화기 모두의 단일 진실 공급원입니다.

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## 표준 라이브러리 mount 트리 {#standard-library-mount-tree}

Verum 표준 라이브러리는 `core.proof.tactics` 아래에 8개의 주제별 모듈을
제공합니다. 각 모듈은 표준 조합기를 도메인 특화 이름으로 감싼 `tactic`
선언을 내보냅니다.

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

와일드카드(`*`)를 사용한 `mount`로 전체 라이브러리를 스코프에 가져올 수
있습니다.

```verum
mount core.proof.tactics.*;
```

래핑된 모든 전술의 기반 조합기는 이 페이지에 문서화되어 있으며, 래퍼
자체에 대해서는 **[레퍼런스 → 전술](/ko/docs/reference/tactics)** 아래의
모듈별 레퍼런스를 참고하세요.

---

## 사용자 정의 조합기 작성하기 {#composing-your-own-combinators}

`tactic`으로 선언한 사용자 정의 전술은 일급 객체이므로 다른 전술을
인자로 받거나 카탈로그의 어떤 조합기든 호출할 수 있습니다.

```verum
// 도메인 특화 단축 전술: ring, linarith, auto 순으로 시도
tactic algebra_try() {
    first { ring; linarith; auto }
}

// 성공하지 않으면 실패하는 auto 변형
tactic auto_solve() {
    solve { auto }
}

// 추론된 최대 두 개의 인자로 보조정리 적용
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

단순화기는 실행 전 모든 전술 표현식에 12가지 대수적 법칙을 적용하므로
`algebra_try() ; skip`은 자동으로 `algebra_try()`로 축소됩니다.

---

## CI 활용 {#ci-usage}

카탈로그의 형태를 고정하는 것이 표준 CI 게이트입니다.

```bash
# 나머지 툴체인을 업데이트하지 않고 조합기를 추가하거나 제거하는
# 향후 커밋을 차단합니다.
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

이를 통해 단순화기나 문서 파이프라인을 함께 갱신하지 않은 채 전술
인터페이스만 변경되는 버그 부류를 사전에 포착할 수 있습니다.

---

## 멘탈 모델 요약 {#mental-model-summary}

- **전술(tactic)**은 하나의 증명 단계를 위한 작은 명령입니다.
- **증명 본문(proof body)**은 미해결 목표 스택이 빌 때까지 순회하는
  전술의 시퀀스입니다.
- **커널(kernel)**은 모든 단계를 검증하며, 커널 외부의 전술은 거짓
  정리를 구성할 수 없습니다.
- **조합기(combinator)**는 순차 실행, 선택, 반복, 포커스, 전방 체이닝을
  통해 전술들을 합성합니다.
- Verum은 15가지 표준 조합기와 12가지 대수적 법칙을 제공하며, 모두
  `verum tactic`을 통해 조회할 수 있습니다.
- 이 카탈로그는 단일 진실 공급원으로, IDE / 문서 / 단순화기 / CI가
  모두 이를 참조합니다.

---

## 상호 참조 {#cross-references}

- **[검증 → 전술 DSL](/ko/docs/verification/tactic-dsl)** — 사용자 정의
  전술을 *작성*하기 위한 표면 문법 및 매크로 수준 시맨틱입니다.
- **[검증 → 증명](/ko/docs/verification/proofs)** — 증명 본문 문법과
  전술이 커널과 맺는 관계입니다.
- **[레퍼런스 → 전술](/ko/docs/reference/tactics)** — `core.proof.tactics.*`의
  모든 `tactic`에 대한 전술별 전체 레퍼런스입니다.
- **[자동 논문 생성기](/ko/docs/tooling/auto-paper)** — 안정적인 교차 형식
  하이퍼링크를 위해 `doc_anchor` 필드를 사용합니다.
- **[증명 초안 작성](/ko/docs/tooling/proof-drafting)** — 목표에서 막혔을
  때 다음에 어떤 전술을 적용할지 제안 엔진에 질의합니다.
- **[증명 복구](/ko/docs/tooling/proof-repair)** — 커널이 전술을 거부했을
  때 복구 엔진에 순위별 구조화 수정 방안을 요청합니다.
- **[LLM 전술 프로토콜](/ko/docs/tooling/llm-tactic)** — 커널의 신뢰 경계를
  훼손하지 않으면서 LLM이 전술을 제안할 수 있게 하는 LCF 스타일 실패
  폐쇄 루프입니다.
- **[증분 캐시](/ko/docs/tooling/incremental-cache)** — 증명이 수락되면
  클로저 해시가 캐싱되어 이후 실행 시 커널 재검사를 건너뜁니다.
