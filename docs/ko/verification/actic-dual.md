---
sidebar_position: 19
title: "OC / DC 이중 표준 라이브러리 (Actic)"
description: "Verum 문서: OC / DC 이중 표준 라이브러리 (Actic)."
locale: "ko"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/ko/docs/verification/actic-dual"
---

# 객체 중심 vs 의존성 중심 — 이중 표준 라이브러리 {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Diakrisis 108.T(AC/OC Morita 이중성)에 따르면, 모든 표현(articulation)
> α는 표준 실행 기록(canonical enactment) ε(α)을 가집니다. Verum은 이
> 이중 구조를 일급 표준 라이브러리 계층으로 제공합니다: `core.math.*`(OC,
> 표현) 및 `core.action.*`(DC, 실행 기록). α ⊣ ε 수반(adjunction)은
> `epsilon` / `alpha_of` 쌍으로 구현되며, 단위(unit) 항등식은 커널이
> 강제하고 여단위(counit) 항등식은 게이지 정규화(gauge canonicalisation)
> 수준까지 증거를 제공합니다.

---

## 1. 이중성 개요 {#1-the-duality-briefly}

하나의 **수학적 이론**은 상호 보완적인 두 가지 방식으로 제시될 수
있습니다.

- **객체 중심(Object-centric, OC)** — *무엇이 존재하는가*: 객체,
  사상(morphism), 공리, 논의의 영역(universe of discourse).
- **의존성 중심(Dependency-centric, DC)** — *무엇이 수행되는가*:
  실천(practice), 에이전트가 밟는 단계, 도출(derivation)의 연산적 기록.

고전적인 증명 보조기(Coq, Lean, Agda, F\*, …)는 OC 측, 즉 정리, 타입,
전술(tactic)만 제공합니다. DC 측 — 어떤 표현에 대해 어떤 ε-원시 연산
(math, compute, observe, prove, decide, translate, construct)이
활성화되었는지에 대한 추적 — 은 사용자 / IDE / 도구에 맡겨져 있습니다.
Diakrisis 108.T(AC/OC Morita 이중성 정리)는 두 측면이 범주론적으로
동치임을 보여 줍니다. 즉, 모든 표현은 표준 실행 기록을 자동으로 유도하며,
모든 실행 기록은 고유한 표현을 지닙니다.

Verum은 이중성의 **양쪽 절반을 모두** 표준 라이브러리로 제공하는 최초의
증명 보조기입니다. DC 측은 다음을 가능하게 합니다.

- 함수별 ε-좌표 감사(`verum audit --epsilon`).
- 정리별 MSFS 좌표 `(Framework, ν, τ)` 투영.
- 연쇄(chain)의 어느 단계에서 *어떤* ε-원시 연산이 활성화되었는지에 대한
  합성적 추론 — 순수 OC 시스템에서는 불가능한 세분성입니다.

---

## 2. 여덟 가지 ε-원시 연산 {#2-the-eight-ε-primitives}

`core.action.primitives`는 일곱 가지 표준 Diakrisis 원시 행위와 더불어
온톨로지 분류 및 포섭 검사를 위한 카탈로그 확장 `ε_classify`를
제공합니다. 여덟 가지 모두 Actic 이중 구조의 리프(leaf)입니다.

| 원시 연산 | 표면 이름 | Diakrisis 의도 |
|---|---|---|
| `EpsilonMath` | `ε_math` | 순수 수학적 추론(직관주의, 타입으로서의 명제). |
| `EpsilonCompute` | `ε_compute` | 전(total) 계산 가능 함수 평가. |
| `EpsilonObserve` | `ε_observe` | 외부 상태에 대한 읽기 전용 관찰. |
| `EpsilonProve` | `ε_prove` | 전술 / 커널 재검사를 통한 증명 증거(witness) 생성. |
| `EpsilonDecide` | `ε_decide` | 결정 가능한 술어(decidable predicate)에서의 분기. |
| `EpsilonTranslate` | `ε_translate` | 프레임워크 간 표현 변환(Kan 확장). |
| `EpsilonConstruct` | `ε_construct` | 증거를 생성하는 구성적 존재 증명. |
| `EpsilonClassify` | `ε_classify` | 온톨로지 분류 / 포섭(subsumption) / 인스턴스 검사(검증 표면 확장). |

분류 술어(`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`)는 각 원시 연산을 Bool 값으로 끌어올려, 사용자
코드가 여덟 가지 경우를 모두 열거하지 않고도 ε의 *종류*에 대해 패턴
매칭할 수 있게 합니다.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Articulation 타입 {#3-the-articulation-type}

`core.action.articulation`은 표현(Articulation)의 구문적 투영 — 즉,
프레임워크 이름, 인용(citation), 계보(lineage)를 담는 평면 레코드를
제공합니다.

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

항등원 요소 `raw_actic_articulation()`은 단순 ε-원시 연산에서 직접
끌어올린 실행 기록에 사용됩니다. 이는 "이것은 Diakrisis Actic §1(표준
원시 연산)이며, 아직 특정 기초 체계가 선택되지 않음"을 나타냅니다.
`primitive_articulation(p)`는 원시 연산별 Actic 표현을 생성하며,
`articulation_eq(a, b)`는 구조적 동등성입니다.

이는 Diakrisis 2-범주 개념의 *구문적* 투영입니다. 진정한 표현은
`⟨⟨·⟩⟩`(Rich 기초 체계들의 분류 2-스택 `𝔐`, MSFS)의 객체입니다. 평면
레코드는 표준 라이브러리 수준의 산술에는 충분하며, 전체 2-범주 구조는
[`core.theory_interop`](msfs-coord.md)에 있습니다.

---

## 4. 실행 기록(Enactment) {#4-enactments}

`core.action.enactments`는 Enactment 타입 — 즉, ε-원시 연산들의
시퀀스와 A-양상(A-modality) 활성화 순위(rank)를 자신이 실행하는
Articulation에 결합한 타입을 제공합니다.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 생성자와 기본 연산 {#4-1-constructors-and-elementary-operations}

| 연산 | Diakrisis 표준 별칭 | 의미론 |
|---|---|---|
| `primitive_enact(p)` | — | 하나의 ε-원시 연산을 `articulation = primitive_articulation(p)`를 갖는 Enactment로 끌어올립니다. |
| `identity_enact()` | — | 빈 실행 기록; 활성화 순위 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | 순차 합성 `a then b`. 단계 리스트는 연결(concatenate)되고, 활성화 순위는 최댓값(max)을 취하며, 표현은 흡수됩니다(raw는 non-raw에 흡수되고, 서로 다른 non-raw가 충돌하면 게이지 충돌을 표시하기 위해 raw로 폴백합니다). |
| `enact_par(a, b)` | — | 병렬 합성 `a ‖ b`. 표준 라이브러리 계층에서는 관찰상 `compose`와 동일하며, 향후 CCS 스타일 병렬성이 호출 지점을 깨뜨리지 않고 특수화할 수 있도록 별도의 공개 표면으로 유지됩니다. |
| `activation(e)` | `activate(e)` | A-양상을 한 번 적용합니다. `activation_rank`를 1 증가시킵니다. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | 유한한 n만큼 A-양상을 유계 반복합니다. |
| `is_autopoietic(e)` | — | 술어: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | 폐포 연산(closure operation): 자기생성적(autopoietic)이면 `canonicalise(e)`, 그렇지 않으면 `e`를 그대로 반환합니다. |

Diakrisis 표준 이름(`enact_then`, `enact_par`, `activate`,
`activate_n`, `autopoiesis`)과 Verum 기존 이름(`compose`,
`activation`, `activation_iterate`, `is_autopoietic`) 모두 공개되어
안정적으로 유지되므로, 사용자 코드는 어느 쪽이든 선택할 수 있습니다.

### 4.2 α ⊣ ε 수반(adjunction) {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

수반 `α ⊣ ε`는 *핵심 데이터(core data)* 수준에서 구현됩니다.

- **단위(Unit) 항등식** `η_α : α ≡ alpha_of(epsilon(α))`는
  **정의적(definitional)**입니다 — 커널이 정규화 이후 등식을 생성합니다.
  타입 규칙 `K-Adj-Unit`이 이 지위를 부여합니다.

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **여단위(Counit) 항등식** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`는
  일반적인 `e`에 대해 **고유한 느슨한 2-셀(proper lax 2-cell)**입니다.
  `epsilon(alpha_of(e))`는 단계가 없는 `e`의 표현에 대한 구문적 자기 실행
  기록인 반면, 일반적인 `e`는 자체 단계를 지닙니다. 두 실행 기록은 `e`가
  자신의 구문적 자기 자신과 게이지 동치일 때만(`gauge_equivalent`로 결정)
  *게이지 동치(gauge-equivalent)*입니다. 두 쪽이 일치하면 다음이 성립합니다.

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T는 이 이중성을 엄격한(strict) (∞, ∞)-범주론적 동치로
진술합니다. Verum의 표준 라이브러리 구현은 단위 방향에서는 엄격한
등식을 충실히 따르고, 여단위 방향에서는 느슨한(게이지 동치) 형태를
취합니다. 느슨한 여단위는 1차 타입(first-order types)을 벗어나지 않고
표준 라이브러리 데이터 계층이 증명할 수 있는 정확한 수준입니다. 이를
엄격한 형태로 강화하려면 커널 수준의 2-함자(2-functor) 장치가 필요하며,
이 계층은 의도적으로 그 영역에 머무르지 않습니다.

### 4.3 게이지 정규화 {#4-3-gauge-canonicalisation}

`core.action.gauge`는 어떤 실행 기록들이 "게이지 수준에서 동일한지"를
결정하는 정규화 기능을 제공합니다.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise`는 인접한 관찰 연속 구간을 축약하고(`ε_observe ∘
ε_observe = ε_observe`의 멱등성), `steps`가 비어 있지 않을 때
`activation_rank`를 보존하며(`steps`가 비어 있으면 `activation_rank = 0`으로
재설정), 표현을 보존합니다. `gauge_equivalent`는 양변을 표준 형식으로 축약하여
동치성을 결정합니다.

### 4.4 ε-감사 {#4-4-ε-audit}

`core.action.verify`는 연산적 ε-감사를 제공합니다.

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon`은 *선언된* ε-좌표(사용자가 `@enact(epsilon = "ε_prove")`로
표시한 값)가 *관찰된* 실행 기록(실제로 실행된 원시 연산의 연쇄)과
일치하는지 검사합니다. 예를 들어, `ε_prove`를 선언했으나 증명 증거를
생성하지 않으면 `TooStrong`이 되고, 구성적 원시 연산을 실행하면서
`ε_observe`를 선언하면 `TooWeak`가 됩니다. 감사는 `verum audit --epsilon`을
통해 CLI에 연결되어 있습니다.

---

## 5. `@enact` 애노테이션 {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

동등한 세 가지 표면 형태가 있습니다.

| 형태 | 하향 변환(Lowering) |
|---|---|
| `@enact(epsilon: "...")` | 이름 있는 인자 콜론 ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | 이름 있는 인자 등호 ⇒ 동일한 Binary Assign 형태 |
| `@enact("...")` | 위치 기반 ⇒ 단순 문자열 리터럴 |

`EnactAttr::from_attribute` 파서는 세 가지 모두를 허용합니다. 정규화는
여덟 가지 원시 연산 이름(`epsilon_prove`, `epsilon_decide` 같은 ASCII
대체 표기를 `ε_prove`, `ε_decide`, …로 매핑)과 칸토어 정규형 순서수 좌표
(`"0"`, `"ω"`, `"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`, 그리고 `"omega"`,
`"omega^2"` 같은 ASCII 표기)를 모두 수용합니다.

`verum audit --epsilon`은(선택적으로 `--format json`과 함께) `verum.toml`을
루트로 하는 프로젝트를 순회하며 ε-분포, 즉 각 ε-버킷에 속한 선언 수를
출력합니다. 잘못된 형식의 마커(알 수 없는 원시 연산이나 순서수, 누락된
인자)는 수정 제안을 위해 표준 원시 연산 목록과 함께 표시됩니다.

---

## 6. Diakrisis 명세와의 교차 검증 {#6-cross-checking-against-the-diakrisis-specification}

DC 계층의 Diakrisis 명세는 여섯 개 장으로 구성됩니다: 기본 이중 원시
연산(Ch 02), 일곱 가지 표준 연산(Ch 03–05), Actic 측 정리(Ch 06),
건전성 논증(Ch 07–08), 그리고 Verum 표준 라이브러리 매핑(Ch 09).
Verum의 구현은 일곱 가지 원시 연산과 표준 연산 이름에 대해 Ch 09 매핑과
글자 그대로 일치하며, 다음 세 곳에서 의도적으로 차이를 둡니다.

| 측면 | Diakrisis 초안 | Verum 구현 |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n이 초한 순서수(transfinite Ordinal) | n이 유한 `Int` |
| `enact_par` 의미론 | "진정한 병렬 합성" (CCS 스타일) | 관찰상 `compose`(순차)와 동일 — 동일한 관찰 가능 트레이스, CCS 스케줄링 계층 없음 |
| α ⊣ ε 여단위 항등식 | 108.T에 따른 엄격한 (∞, ∞)-범주론적 동치 | 게이지 정규화 수준까지의 느슨한 2-셀 |

이러한 차이는 의도적인 계층화입니다. 표준 라이브러리 계층은 1차 타입과
유한 산술로 증명할 수 있는 만큼의 이중성을 제공하고, 커널 계층이
엄격한/초한적 형태를 위한 장치를 담당합니다.

---

## 7. 실전 예제 — `prove_yoneda` 실행 기록 {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Lurie HTT 표현 위에서 증명을 생성하는 실행 기록을 구성합니다.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // 다이어그램 관찰
        compose(
            primitive_enact(EpsilonMath),   // 수학적 추론 단계
            primitive_enact(EpsilonProve),  // 증거 생성
        ),
    );

    // 연쇄가 원시 연산으로부터 직접 구성되었으므로 alpha_of는 "actic.raw"를
    // 반환합니다 — Lurie HTT 표현을 부착하려면 epsilon(alpha)와 합성합니다:
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // 수반 단위: alpha_of가 표현을 왕복 보존합니다.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-감사: 선언된 ε_prove는 관찰된 연쇄와 일치해야 합니다.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

이 예제는 세 가지 연산 계층을 보여 줍니다.

1. **원시 연산 합성** — ε-원시 연산들의 순차적 `then` 연결.
2. **표현 부착** — `compose(epsilon(α), e)`는 원시 연쇄를 특정 Rich
   기초 체계에 부착된 연쇄로 끌어올립니다.
3. **감사** — `verify_epsilon`은 선언된 의도(`ε_prove`)가 관찰된
   연쇄와 일관되는지 판정합니다.

---

## 8. 표준 라이브러리 위치 안내 {#8-where-to-look-in-the-standard-library}

| 표면 | 소스 |
|---------|--------|
| `core.action.*` 골격 — 타입, 생성자, 순회 | `core/action/` |
| Articulation + α ⊣ ε 쌍 (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| `@enact` 애노테이션 및 `verum audit --epsilon` | `audit` 모듈 |
| `core.theory_interop` Yoneda / Kan / 강하(descent) — [MSFS 좌표](msfs-coord.md)도 참조 | `core/theory_interop/` |
| Diakrisis 표준 별칭 (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. 더 읽을거리 {#9-further-reading}

- [연산 정합성(Operational coherence)](coherence.md) — `core/verify/coherence.vr`:
  `@verify(coherent)` 전략 계층에서 AC/OC 이중성을 실행 가능하게 만드는
  `CoherenceCert` 전달자 프로토콜입니다. `verum audit --coherent`가
  소비하는 양방향 α-cert ⟺ ε-cert 증거를 제공합니다.
- [좌표 일관성 + 프레임워크 건전성 감사](coord-consistency-audit.md)
  — 말뭉치 감사 시점에 Articulation 인용을 교차 검사하는 감사 워커(walker)입니다.
- [MSFS 좌표](msfs-coord.md) — Articulation을 소비하는 `core.theory_interop` 및
  `(Framework, ν, τ)` 격자 투영입니다.
- [표현 위생(Articulation Hygiene)](articulation-hygiene.md) — 타입 수준에서
  OC/DC 표준 라이브러리와 짝을 이루는 표면 위생 검사입니다.
- [프레임워크 공리](framework-axioms.md) — `@framework(name, citation)` 공리가
  Articulation을 커널에 설치하는 방법입니다.

## 구현 표면 — 커널 모듈 {#implementation-surface-kernel-modules}

α/ε 양방향 시스템은 세 개의 커널 모듈에 구현되어 있습니다(전체 신뢰
배치는 [커널 모듈 맵](./kernel-module-map.md) 참조).

| 모듈 | 역할 |
|--------|------|
| `verum_kernel::eps_mu` | ε-μ 스타일 정합성 장치. `@verify(coherent_*)` 전략이 호출하는 `check_eps_mu_coherence`(엄격히 fail-closed), `check_eps_mu_coherence_with_witness`, `check_eps_mu_coherence_v3_final`(감사 기록용) 술어를 제공합니다. |
| `verum_kernel::diakrisis_bridge` | K-Round-Trip의 보편 `canonicalize`를 위한 신뢰 경계입니다. 각 `BridgeId` admit은 특정 Diakrisis 프리프린트 결과(문단 + 정리 번호)를 지정합니다(예: `BridgeId::ConfluenceOfModalRewrite`는 Diakrisis 정리 16.10을 인용). 프리프린트가 확정되어 해당 결과가 구조적 알고리즘으로 반영되면, 대응하는 admit은 제거되고 호출 지점은 이제 도출 가능한 보조정리에 대해 재검사됩니다. |
| `verum_kernel::adjoint_functor` | 수반 쌍 L ⊣ R — α ⊣ ε 쌍이 인스턴스화하는 범주론적 기반 구조입니다. |

`verum audit --bridge-admits` 게이트는 활성화된 모든 `BridgeId` admit
(`verum_kernel::round_trip::enumerate_bridge_admits`)을 열거하여
릴리스별 IOU 매니페스트를 표면화하므로, 사용자는 어떤 Diakrisis 프리프린트
결과가 아직 admit 상태이고 어떤 것이 해소(discharged)되었는지 추적할 수
있습니다. 이와 별도로, `verum audit --bridge-discharge`는
`apply kernel_*_strict(args)` 호출 지점을 순회하며 리터럴 인자 호출을
`verum_kernel::dispatch_intrinsic`을 통해 리플레이합니다.
[감사 프로토콜](../architecture-types/audit-protocol.md)을 참조하십시오.

- Diakrisis Ch 12-actic — 이 계층이 구현하는 상위 명세입니다. 핵심 장은
  Ch 02(AC 원시 연산과 ε-원시 연산 목록), Ch 04(108.T 이중성 정리),
  Ch 09(이 모듈이 글자 그대로 따르는 Verum 표준 라이브러리 매핑 지침)입니다.
