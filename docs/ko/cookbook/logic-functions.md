---
title: "리플렉션 친화적 술어"
description: "솔버가 펼칠 수 있는 순수 함수 작성법과 술어가 해당 단편을 벗어날 때의 대처 방법을 다룹니다."
locale: "ko"
canonicalId: "cookbook/logic-functions"
canonicalSha256: "c402ad6b2a1f970e"
slug: "/ko/docs/cookbook/logic-functions"
---

# 리플렉션 친화적 술어 {#reflection-friendly-predicates}

정제 타입과 정리 목표(theorem goal)가 프로그램에 이미 정의된 술어를 호출할 수 있다면 훨씬 유용해집니다. 술어가 **리플렉션(reflected)**되어 솔버가 펼칠 수 있는 SMT 정의로 변환될 때 이 기능이 동작합니다. 리플렉션은 자동으로 수행되므로 별도의 속성을 붙일 필요가 없습니다. 사용자가 제어하는 것은 함수가 *자격 요건을 충족하는지* 여부입니다.

리플렉션 메커니즘, 변환되는 정확한 단편, 그리고 생성되는 SMT-LIB는 **[검증 → 정제 리플렉션](/ko/docs/verification/refinement-reflection)**에 문서화되어 있습니다. 이 페이지는 리플렉션이 가능한 코드를 작성하는 방법을 다룹니다.

## 빠른 시작 {#quick-start}

SMT 정제 리플렉션 자격을 충족하는 순수(pure) 무컨텍스트 술어를 정의하고 런타임에 직접 평가합니다:

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

public pure fn in_bounds(lo: Int, hi: Int, x: Int) -> Bool {
    lo <= x && x <= hi
}

fn main() {
    assert(is_positive(42));
    assert(!is_positive(0));
    assert(in_bounds(1, 65535, 443));
    assert(!in_bounds(1, 65535, 70000));
    print("logic-functions ok");
}
```

## 자격을 갖추는 형태 {#the-shape-that-qualifies}

```verum
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}
```

다음 네 가지 요구사항을 모두 기계적으로 검사합니다:

- **컨텍스트 비의존** — `using [...]` 컨텍스트가 없어야 합니다. 주입된 상태에 따라 결과가 달라질 수 있는 함수는 고정된 의미가 없어 공리화할 수 없습니다.
- **매개변수와 본문 보유** — 매개변수가 없는 함수(nullary)는 펼쳐지는 정의가 아니라 상수이며, 본문이 없는 선언에는 펼칠 내용이 없습니다.
- **단일 표현식으로 접을 수 있음** — 본문이 단일 표현식이거나, 마지막 꼬리 표현식으로 끝나는 블록이어야 합니다. 블록 내 문장은 직선형 `let` 바인딩, 지역 변수에 대한 단순 `=` 재할당, 조기 반환 가드(`if c { return e; }`), 그리고 상수 반복 횟수의 `while` 루프(폴드의 제한된 문장 및 노드 예산 내에서 언롤링됨)로 구성되어야 합니다.
- **지원 단편(fragment) 내부** — 산술 연산, 64비트 정수 비트 연산(`&`, `|`, `^`), 비교 연산, 불리언 연결자, `if`/`else`, 다른 리플렉션된 함수 호출, nullary 및 페이로드를 갖는 배리언트에 대한 가드 없는 `match`, 확장 캐스트(widening cast), 레코드 필드 접근, 튜플/뉴타입 위치 기반 접근(`a.0`), 인덱싱(`xs[i]`), 그리고 프로토콜/구현 메서드 호출.

`pure`로 선언되었고(`async`, 제너레이터, `extern`, `throws`가 아니며) 매개변수와 본문을 가졌지만 위 단편을 벗어나는 함수는 거부되지 않고, 정의 공리가 없는 **불투명 선언(opaque declaration)** `(declare-fun f …)`를 받습니다. 따라서 합동성(`f(x) == f(x)`)은 여전히 성립하고 이를 참조하는 목표도 올바른 형식을 유지하지만, 본문은 펼쳐지지 않습니다. 반면 `pure`가 아니거나, 매개변수가 없거나, 본문이 없거나, 컨텍스트를 지닌 함수는 완전히 제외됩니다. 조용히 제외되는 이 동작을 주의 깊게 살펴보아야 합니다.

직선형 `let` 바인딩과 조기 반환 가드는 자동으로 꼬리 표현식으로 접힙니다:

```verum
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}
```

## 레코드에 대한 술어 {#predicates-over-records}

필드 접근도 리플렉션되므로, 증거(witness) 레코드의 술어를 일반 함수로 작성할 수 있습니다:

```verum
type Witness is { pnt_asymptotic: Bool, zeta_bridge: Bool };

public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

둘 다 리플렉션됩니다. 첫 번째는 필드 프로젝션을 통해, 두 번째는 그 프로젝션과 첫 번째 함수 호출을 통해 리플렉션됩니다.

## 프로토콜 수신자에 대한 술어 {#predicates-over-protocol-receivers}

메서드 호출 역시 연쇄 호출을 포함하여 리플렉션됩니다. 바깥쪽 호출의 수신자 타입은 안쪽 호출의 반환 타입입니다:

```verum
public pure fn admissible(c: &Candidate) -> Bool {
    c.cond_F_S().has_phi_X()
}
```

## 조합하기 {#composing}

자유롭게 조합하십시오. 각 리플렉션된 함수는 독립적인 정의이며, 조합 함수는 솔버 관점에서 단순한 호출일 뿐입니다.

```verum
public pure fn layer_predicate(p: &RefinedPrimitive) -> Bool {
    base_layer(p) && realisation_layer(p) && extension_layer(p)
}
```

말단(leaf) 함수는 작게 유지하십시오. 아래 설명처럼 말단 함수 하나가 단편을 벗어나면 이를 호출하는 상위 함수도 함께 제외됩니다.

## 말단 함수가 실패하면 집합 전체가 보고됨 {#when-a-leaf-fails-the-aggregate-is-reported}

리플렉션 레지스트리는 호출 그래프에 대해 닫혀 있습니다. 말단 함수가 리플렉션 불가능하면 이를 호출하는 모든 함수도 함께 제외되는데, 선언되지 않은 심볼을 참조하는 블록이 있으면 솔버가 블록 전체를 거부하기 때문입니다. 경고는 **말단 함수**를 지목합니다:

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

이 경고는 `chain_predicate`에 대한 판정이 아니라 `helper`를 가리키는 안내로 읽으십시오. 말단 함수가 자격을 갖추면 이를 호출하는 상위 함수들도 뒤따라 리플렉션됩니다.

## 재귀 {#recursion}

현재 재귀 술어는 **리플렉션되지 않습니다**. `decreases`로 검사되는 재귀 인코딩이 아직 없으므로 자기 자신을 호출하는 함수는 미해석(uninterpreted) 상태로 남습니다. 따라서 재귀 데이터에 대한 구조적 속성(cons-리스트의 정렬 여부, 트리의 균형 등)은 프로토콜 메서드나 레코드 필드로 표현하고 그 프로젝션을 통해 추론합니다.

재귀적 정식화가 꼭 필요한 경우에는 함수를 리플렉션하지 않은 채 두고, 해당 함수가 보장하는 성질을 이를 사용하는 정리의 명시적인 `requires` / `ensures`로 기술하십시오. 이렇게 하면 일어나지도 않는 펼침에 의존하지 않고 읽는 사람이 검증 의무를 명확히 볼 수 있는 곳으로 책임을 옮길 수 있습니다.

## 목표가 닫히지 않을 때 {#when-a-goal-will-not-close}

증명기가 무엇을 수행했는지 확인해 보십시오:

```bash
$ VERUM_TRACE_PROOFS=1 verum verify path/to/file.vr
```

트레이스는 각 전술(tactic), 마주친 목표, 보조정리(lemma)가 인스턴스화된 방식, 그리고 실패한 단일화(unification)의 양쪽 항을 출력합니다. 겉보기에는 같아 보이지만 내부 원인이 정반대인 두 가지 실패가 있습니다. 하나는 술어가 아예 리플렉션되지 않은 경우(목표에 제약이 없음)이고, 다른 하나는 전제가 실제로 가설 목록에 없는 경우입니다. `VERUM_LOG=debug`로 실행하여 어느 리플렉션 게이트가 함수를 제외했거나 불투명으로 선언했는지 확인하십시오.

## 주의사항 {#pitfalls}

- **런타임 함수와 정의는 같은 대상입니다.** 리플렉션은 자동이며 작성한 본문을 그대로 읽으므로 둘이 어긋날 일은 없지만, `pure fn`을 수정하면 공리도 함께 수정된다는 뜻이기도 합니다. 이러한 수정은 증명에 영향을 미치는 변경으로 다루십시오.
- **고차 술어.** 리플렉션된 함수는 함수를 인자로 받을 수 없으므로 특수화하십시오.
- **부정 위치의 비유한 존재 양화사.** `!exists x: Int. P(x)`는 솔버에게 모든 정수에 대해 부재를 증명하라고 요구합니다. 탐색 범위를 제한하거나 증명을 직접 제공하십시오.
- **양화사 아래의 비선형 산술.** 전략을 상향 조정하십시오. 각 단계와 비용은 **[점진적 검증](/ko/docs/verification/gradual-verification)**을 참고하십시오.

## 관련 문서 {#see-also}

- **[검증 → 정제 리플렉션](/ko/docs/verification/refinement-reflection)** — 지원 단편, 정렬(sort), 생성되는 SMT-LIB, 닫힘 게이트.
- **[증명의 정직성](/ko/docs/verification/proof-honesty)** — 판정이 주장할 수 있는 범위와 출처를 명시하는 방법.
- **[proof](/ko/docs/stdlib/proof#refinement-reflection-reflection-vr)** — 내부 데이터 타입.
