---
sidebar_position: 12
title: "양상-시간 아키텍처 미적분 (MTAC)"
description: "아키텍처 결정이 언제 내려졌는지, 누가 이를 관찰하는지, 그리고 어떤 양상 아래에서 성립하는지를 추론합니다. 여섯 가지 MAL 연산자, 다섯 가지 정규 관찰자, 여섯 가지 안티패턴을 다룹니다."
slug: "/ko/docs/architecture-types/mtac"
locale: "ko"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# 양상-시간 아키텍처 미적분 (MTAC) {#modal-temporal-architectural-calculus-mtac}

정적 아키텍처 타이핑은 *지금 당장 무엇이 허용되는가*에 답합니다. 실제 시스템은 *이 결정은 언제 내려졌는가?*, *누가 이를 관찰하는가?*, 그리고 *어떤 양상(modality) 아래에서 성립하는가?*에 대한 답도 필요로 합니다. **양상-시간 아키텍처 미적분(MTAC, Modal-Temporal Architectural Calculus)**은 분기하는 시간, 아키텍처 결정, Yoneda 관찰자, 그리고 양상/시간 한정으로 ATS-V를 확장한 체계입니다.

고전적인 정적 표기법은 아키텍처를 shape 공간의 한 점으로 취급합니다. 반면 MTAC는 아키텍처를 하나의 함자(functor)로 다룹니다:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC는 `core.architecture.mtac`(`crates/verum_kernel/src/arch_mtac.rs` 미러링)에 프리미티브를 추가하여 *무엇*이 아니라 *언제*, *어떤 결정 분기 아래에서*, 그리고 *어떤 관찰자에 대해* 발생하는 결함을 다루는 전용 안티패턴 클래스를 강제합니다. 여섯 가지 MTAC 안티패턴(`AP-027` .. `AP-032`)이 이 계층에 속합니다.

이 페이지에서는 프리미티브, 다섯 가지 정규 관찰자, 여섯 가지 양상 아키텍처 논리(MAL) 연산자, 그리고 감사 게이트가 이를 어떻게 소비하는지 다룹니다.

## 1. 왜 시간/양상 계층이 필요한가? {#1-why-a-temporal-modal-layer}

순수 정적 타이핑으로는 포착할 수 없는 세 가지 구체적인 버그 클래스가 있습니다:

### 1.1 시간적 비일관성 {#1-1-temporal-inconsistency}

cog의 아키텍처 속성이 샘플링된 시점들 사이에서 안정적으로 유지되지 못하는 경우입니다. `t₀` 시점에 성립했던 것이 `t₁` 시점에 이르러 이탈합니다.

예시: cog의 `temporal_samples`가 `TimePoint.Now`에서는 `Foundation.Hott`를, `TimePoint.Future(...)`에서는 `Foundation.Cubical`을 기록하고 있는데 명시적인 foundation 브리지가 없는 경우 — 궤적 전체에서 `Always(FoundationStable)` 불변식이 실패합니다.

이것이 [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027)입니다.

### 1.2 반사실적 취약성 {#1-2-counterfactual-brittleness}

반사실적 결정 쌍이 명시적인 안정성 불변식 없이(`stability_invariants: []`) 선언되거나, 안정성 불변식이 교체의 한쪽 분기에서만 성립하는 경우(`HoldsBaseOnly` / `HoldsAltOnly`)입니다.

예시: 두 전송 계층 또는 foundation 선택지 간의 교체를 평가하면서 교체 후에도 유지되어야 할 `ArchProposition`(예: `PublicApiUnchanged` 또는 `FoundationStable`)을 선언하지 않는 것은 증거의 부재를 근거로 안정성을 주장하는 것과 같습니다.

이것이 [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)입니다.

### 1.3 보편 성질 위반 {#1-3-universal-property-violation}

유일성 증거(witness) 없이 보편 성질 유일성 명제가 제시되는 경우(`claimed_universal_property`는 설정되어 있으나 `uniqueness_witness: None`)입니다. 증거를 제시하지 못하면 해당 cog는 Yoneda 정규 모델 역할을 할 수 없습니다.

예시: cog가 어떤 분해(factorisation)에 대해 보편 성질 유일성 보장을 주장하면서도 유일성을 해소(discharge)하는 `uniqueness_witness` 식별자를 제공하지 않는 경우입니다.

이것이 [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030)입니다.

## 2. MTAC 프리미티브 집합 {#2-the-mtac-primitive-set}

Verum의 `core.architecture.mtac` 모듈(`verum_kernel::arch_mtac` 미러링)은 정규 MTAC 타입들을 정의합니다:

```verum
public type TimePoint is
    | Past(Int)              // Unix 에포크 초 (구체적 과거)
    | Now                    // 현재 시점
    | Future(Int)            // 예상 타임스탬프
    | Counterfactual(Text);  // 대안 역사 분기 태그

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // 종류
    | PeerCog(Text)          // 모듈 경로
    | Stakeholder(Text)      // 역할
    | Auditor(Text)          // 감사 종류
    | Adversary(Text);       // 위협 모델

public type ArchProposition is
    | HasCapability(Text)    // capability 태그
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // 허용 시간(초)

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint`는 비선형 부분 순서(엄격한 전순서가 아님)를 형성합니다: `time_point_precedes`는 `Past(a) <= Past(b) < Now < Future(c) <= Future(d)` 순서를 따르지만, 서로 다른 `Counterfactual(branch)` 레이블은 비교 불가능합니다(`time_counterfactual_branches_isolated()`).

커널 측(`verum_kernel::arch_mtac`)에서는 `ModalAssertion::Counterfactual`과 `ArchProposition::Custom`이 동일한 태그(`"counterfactual"` 및 `"custom"`)에 대응하는 이름 있는 구조체 필드를 사용하며, 이는 `crates/verum_kernel/tests/k_arch_v_alignment.rs`에 의해 양쪽에서 고정(pinned)됩니다.

## 3. 다섯 가지 정규 관찰자 명부 {#3-the-five-roster-observer-set}

MTAC의 다섯 가지 정규 관찰자 종류는 완전하며 `observer_full_canonical_roster()`가 이를 반환합니다(크기는 `observer_roster_size_invariant()`에 의해 5로 고정됨). 아키텍처에 적용된 알고리즘적 Yoneda 보조정리에 의해, cog의 `ModuleShape`는 다섯 관찰자 모두에 대한 투영에 의해 유일하게 특성화됩니다(`core.architecture.yoneda.ShapeObservation` 참조):

| 관찰자 | 태그 | 투영 표면 |
|----------|-----|--------------------|
| **`EndUser(kind)`** | `end_user` | 공개 인터페이스: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | 합성 멤버십 + 경계 capability (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | 배포 수준 프로파일: `at_tier`, `foundation`, `lifecycle`, 영속성 capability. |
| **`Auditor(audit_kind)`** | `auditor` | 전체 `ModuleShape` 투영(가장 엄격한 관찰자). |
| **`Adversary(threat_model)`** | `adversary` | 공격 표면: `exposes` + 아웃바운드 네트워크 / 실행 capability. |

관찰자는 런타임 권한 시스템이 *아닙니다* — 이들은 Yoneda 동치성 및 감사 귀속(attribution)에 사용되는 표현 가능 함자(representable-functor) 투영입니다. 리팩터링은 전체 5-명부의 모든 관찰자가 동의할 때만 Yoneda-동치입니다(`AT-3` 폐포 `kernel_arch_yoneda_canonical_roster_complete`는 선별된 부분집합을 거부합니다).

감사 기록 산문에서의 관찰자-층위 불일치는 CVE-AH 대역의 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)가 포착합니다. 이는 관찰자 역할이 상충하는 층위에서 단언할 때(예: `EndUser` 관찰이 감사자나 아키텍처 법칙의 층위에서 주장을 펼칠 때) 발동됩니다. 이는 역 수반(inverse adjoint) 없이 선언된 아키텍처 리팩터링에서 발동되는 [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029)와는 구별됩니다.

## 4. 여섯 가지 양상 연산자 {#4-the-six-modal-operators}

여섯 가지 `ModalAssertion` 연산자는 두 개의 S4/S5 양상 연산자, 세 개의 LTL 시간 연산자, 그리고 하나의 반사실 조건문을 결합하여 **양상 아키텍처 논리(MAL, Modal Architectural Logic)**를 형성합니다:

| 연산자 | 표기 | 분류 | 작동적 의미 |
|----------|----------|----------------|---------------------|
| `Necessity(A)` | `□ A` | 양상 (`modal_is_modal`) | `A`는 가능한 모든 미래 / 결정 분기에서 성립해야 합니다. |
| `Possibility(A)` | `◇ A` | 양상 (`modal_is_modal`) | `A`는 가능한 미래 / 결정 분기 중 적어도 하나에서 성립합니다. |
| `Eventually(A)` | `◇F A` | 시간 (`modal_is_temporal`) | `A`는 어떤 미래의 `TimePoint`에서 성립합니다. |
| `Always(A)` | `□G A` | 시간 (`modal_is_temporal`) | `A`는 모든 미래의 `TimePoint`에서 성립합니다. |
| `Until(A, B)` | `A U B` | 시간 (`modal_is_temporal`) | `B`가 성립할 때까지 `A`가 성립합니다. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | 반사실 (양상도 시간도 아님) | 대안 결정 아래에서 `A`가 성립했다면 `B`가 성립했을 것입니다. [반사실 엔진](./counterfactual.md)과 연결됩니다. |

건전성 핀 `modal_temporal_disjoint()`는 여섯 개 배리언트 전체에 걸쳐 `modal_is_modal`과 `modal_is_temporal`이 엄격하게 서로소임을 강제하며, `CounterfactualImpl`은 독립된 분기를 차지합니다.

## 5. 진단 컨텍스트 {#5-the-diagnostic-context}

커널의 `verum_kernel::arch_anti_pattern::DiagnosticContext`는 번들 단계 검사기가 소비하는 MTAC 입력 슬롯을 보유합니다:

| `DiagnosticContext`의 필드 | 타입 (커널) | 추적 대상 |
|------------------------------|---------------|----------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | 시간적 안정성을 확인하기 위해 시점별로 샘플링된 Shape. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | 결정 교체 및 선언된 `stability_invariants`. |
| `refactorings_without_adjoint` | `Vec<String>` | 역 수반 증거 없이 주장된 리팩터링. |
| `claimed_universal_property` | `Option<String>` | cog에 부여된 보편 성질 유일성 주장. |
| `uniqueness_witness` | `Option<String>` | `claimed_universal_property`를 해소하는 증거 항. |
| `declared_evolutions` | `Vec<ArchEvolution>` | 선언된 미래 진화 및 그 트리거 문자열. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Yoneda-동치로 주장된 리팩터링의 관찰자별 일치 플래그. |

각 MTAC 안티패턴은 전용 슬롯을 소비하며, CVE-AH 대역의 `AP-036`은 `observer_role_register_mismatches`를 소비합니다:

| 안티패턴 | 소비하는 필드 |
|--------------|-----------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. 수반(Adjunction) — 타입 지정 변환으로서의 리팩터링 {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness`는 [수반 분석기](./adjunctions.md)의 진입점입니다. 이 분석기는 **네 가지 정규 아키텍처 수반**(및 `CustomAdjunction(Text)`)을 인식하고 보존/획득 매니페스트를 보고합니다:

- **Inline ⊣ Extract** (`InlineExtract`) — 모듈/도우미를 인라인으로 접어 넣기(왼쪽 수반) vs 별도의 cog로 추출하기(오른쪽 수반).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — 제네릭 인터페이스를 구체화하기(왼쪽) vs 구체적인 인터페이스를 제네릭으로 끌어올리기(오른쪽).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — 하나의 cog를 하위 cog들로 분할하기(왼쪽) vs 하위 cog들을 하나로 병합하기(오른쪽).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — `preserves`의 경계 불변식을 강화하기(왼쪽) vs 완화하기(오른쪽).

인식된 각 쌍에 대해 분석기는 거울 대칭성(`adjunction_witness_is_adjoint_of(f, g)`)을 검증하고 **보존/획득 매니페스트**(`PreservedCoverage` 및 `GainedCoverage`)를 생성합니다. 감사 기록은 이러한 매니페스트를 아카이브하므로 프로젝트의 아키텍처 진화 이력 자체도 감사할 수 있습니다.

## 7. MTAC 안티패턴 대역 {#7-the-mtac-anti-pattern-band}

여섯 가지 MTAC 안티패턴(`AP-027` .. `AP-032`)은 모두 **번들 단계**에서 발동됩니다 — 단일 정적 모듈 AST가 아니라 프로젝트 그래프 전반에서 제공되는 다중 시점 샘플, 결정 쌍, 리팩터링 증거 또는 관찰자 투영이 필요하기 때문입니다.

요약하면 다음과 같습니다:

- **AP-027 TemporalInconsistency** — `temporal_samples`의 두 개 이상 샘플링된 시점에 걸쳐 foundation이 이탈합니다(오류).
- **AP-028 CounterfactualBrittleness** — `CounterfactualPair`가 비어 있는 `stability_invariants` 목록을 선언합니다(경고).
- **AP-029 MissedAdjoint** — 리팩터링이 역 수반 쌍 없이 선언됩니다(경고).
- **AP-030 UniversalPropertyViolation** — `uniqueness_witness: None`인 상태로 보편 성질 유일성이 주장됩니다(오류).
- **AP-031 PhantomEvolution** — 선언된 `ArchEvolution`의 트리거가 비어 있거나 `"never"`입니다(경고).
- **AP-032 YonedaInequivalentRefactor** — Yoneda-동치라고 주장된 리팩터링이 `yoneda_observer_diff`에서 적어도 하나의 관찰자 투영을 변경합니다(오류).

감사 기록 산문의 관찰자 역할-층위 불일치는 MTAC 안티패턴이 아니라 CVE-AH 대역의 [`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)가 포착합니다.

각 항목은 [양상-시간 안티패턴](./anti-patterns/mtac.md)에 완전히 명세되어 있습니다.

## 8. 실전 예제 — 진화와 양상 약정 {#8-worked-example-evolution-and-modal-commitments}

Verum 코드에서 `core.architecture.mtac` 데이터 타입을 직접 사용하여 확정된 키 순환 결정, 가역적 진화 경로, 그리고 반사실적 안정성 쌍을 선언하는 예제입니다:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

이 데이터에 대해 MTAC 검사가 검증하는 내용은 다음과 같습니다:

- `trigger`가 비어 있지 않고 `"never"`도 아니므로(`"key_age_exceeds_90_days"`) `AP-031 PhantomEvolution`이 발동되지 않습니다.
- `stability_invariants`가 비어 있지 않으므로(`FoundationStable`, `PublicApiUnchanged`) `AP-028 CounterfactualBrittleness`가 발동되지 않습니다.
- 두 `Decision` 값 모두 선언된 옵션으로 귀결됩니다(`decision_is_resolved`가 `true`를 반환합니다).

어트리뷰트 수준에서는 `verum_kernel::arch_parse::parse_mtac_decision`이 매개변수가 없는 배리언트 이름(`TimePoint.Now`, 다섯 가지 `Observer` 이름 중 하나, `ArchProposition.FoundationStable` / `PublicApiUnchanged`, 여섯 가지 MAL 양상 중 하나)을 사용하여 보조적인 `@mtac_decision(...)` 형식도 파싱합니다:

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. 왜 MTAC가 속성 시스템이 아니라 ATS-V의 일부인가? {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

자연스러운 질문이 떠오릅니다: *왜 MTAC는 함수별(per-function)이 아니라 아키텍처 수준인가?* 두 가지 이유가 있습니다:

1. **세분성(Granularity).** MTAC는 *프로젝트의 전체 수명 주기*에 걸친 결정과 진화 경로를 추적합니다 — v1.0에서 내려진 foundation 또는 합성 결정이 v3.5에서도 여전히 핵심 역할을 할 수 있습니다. 함수별 양상 주석은 정밀도를 높이지 못한 채 주석 부담만 가중시킬 것입니다.
2. **관찰자 투영.** 정규 다섯 관찰자 명부(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`)는 cog의 `ModuleShape`(`exposes`, `requires`, `foundation`, `at_tier`, `lifecycle`, `composes_with`)를 투영합니다. 이러한 투영은 본질적으로 cog 수준 및 코퍼스 수준입니다.

따라서 MTAC는 아키텍처 표면에 위치하여, 결정, 진화, 관찰자 동치성이 shape 위에서 검사되고 감사 기록에 기록됩니다.

## 10. 상호 참조 {#10-cross-references}

- [MTAC 안티패턴 (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [반사실 추론](./counterfactual.md) — `CounterfactualPair`와 `InvariantStatus`를 평가하는 엔진.
- [수반(Adjunctions)](./adjunctions.md) — 네 가지 정규 아키텍처 수반.
- [감사 프로토콜](./audit-protocol.md) — MTAC 프리미티브를 소비하는 게이트(`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`).
- [작동화(Operationalisation)](./operationalisation.md) — `core.architecture.mtac`의 순수 데이터 도우미 및 건전성 핀.
- [세 가지 직교 축](./orthogonality.md) — MTAC가 왜 함수별이 아니라 아키텍처 수준인지 설명.
