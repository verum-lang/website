---
sidebar_position: 4
title: "Composition — cog 합성 대수"
description: "Composition 프리미티브: cog가 합성되는 방식, 보존 법칙, 그리고 composes_with의 규율."
slug: "/ko/docs/architecture-types/primitives/composition"
locale: "ko"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — cog 합성 대수 {#composition-cog-composition-algebra}

ATS-V에서 **Composition(합성)**은 한 cog가 다른 cog와 합성(mount/인용)되는 두 cog 간의 타입화된 관계입니다. 선언적 `ModuleShape` 표면에서 Composition은 단일 리스트 필드로 나타납니다.

```verum
composes_with: List<Text>,    // 이 cog가 합성하는 피어 cog 이름
```

이 필드 뒤에는 `verum_kernel::arch_composition`에 구현되고 `core.architecture.composition`에 미러링된 타입화된 **합성 대수** `A ⊗ B`가 자리하고 있습니다. 이는 어떤 cog들이 합법적으로 합성될 수 있는지, 경계를 넘어 Capability와 메타데이터가 어떻게 결합되는지, 그리고 결과 그래프가 어떤 불변식을 만족해야 하는지를 규정합니다.

## 1. `composes_with` 필드 {#1-the-composeswith-field}

모든 cog는 `@arch_module(composes_with: [...])`를 통해 자신이 합성하는 피어 cog를 선언합니다.

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

`composes_with`에는 두 가지 체계가 적용됩니다.

- **`composes_with: ["a", "b", "c"]`** — 명시적 피어 리스트입니다. ATS-V 단계와 cog 간 검사기는 세션 Shape 레지스트리에서 `"a"`, `"b"`, `"c"`를 해석하여 직접적 및 추이적 기반 호환성(`AP-005` / `AP-019`), 수명 주기 순서(`AP-009` / `AP-024`), 티어 호환성(`AP-004`), 그리고 철회된 인용(`AP-033`)을 검사합니다. 비순환성(`AP-003` / `CorpusInvariant.NoCircularDependencies`)은 `verum_kernel::arch_anti_pattern` 및 `verum_kernel::arch_corpus`에 구현되어 있습니다(`composes_with`로부터 `phase_ats_v`에 아직 연결되지는 않음).
- **`composes_with: []` (또는 생략)** — 나가는(outgoing) 합성 피어가 선언되지 않았습니다(`shape_default_for_unannotated()`는 `composes_with`를 `[]`로 초기화함). 코퍼스 감사 수준에서 `verum audit --arch-corpus`는 (`composes_with` 선언에서 가져오거나 `verify_corpus`를 호출하는 대신) `.vr` 파일 전반의 해석된 `mount` 간선으로부터 `AP-003`용 `composes_graph`를 구축합니다.

## 2. 합성 그래프 {#2-the-composition-graph}

프로젝트 전반에 걸쳐 `composes_with` 선언은 피어 검사를 구동하고, `verum audit --arch-corpus`는 `.vr` 파일 전반의 해석된 `mount` 간선으로부터 `AP-003` 순환 그래프를 구축합니다. 이 둘이 합쳐져 유향 의존성 그래프를 모델링합니다. cog `A`에서 cog `B`로 향하는 간선은 `A`가 `B`에 의존하거나 `B`와 합성됨을 기록합니다.

이 그래프는 프로젝트의 *아키텍처 골격*입니다. 세 가지 속성이 중요합니다.

1. **비순환성(Acyclicity).** 그래프는 반드시 DAG여야 합니다. 순환에 참여하는 cog는 [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)을 발생시키며, 코퍼스 수준 검사인 [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)는 전체 그래프에 걸친 다중 홉 순환을 포착합니다.
2. **Capability 인계 규율.** 쌍별 합성 `A ⊗ B`에서 `B.requires`의 모든 Capability는 반드시 `A.exposes`에 의해 충족되어야 합니다(`B.requires ⊆ A.exposes`). 누락된 Capability는 [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)를 발생시킵니다. [Capability 프리미티브](./capability.md#3-capability-conservation-across-composition)를 참조하십시오.
3. **수명 주기 순서에 대한 닫힘.** `A`가 `B`를 인용하고 `A`의 `Lifecycle` 순위가 `R`이라면, `B`의 `Lifecycle` 순위는 반드시 `≥ R`이어야 합니다(직접: `AP-009`, 추이적: `AP-024`). [Lifecycle 프리미티브](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline)를 참조하십시오.

이러한 검사들이 *합성 대수*의 구조적 규율을 형성합니다.

## 3. 네 가지 정규 합성 이동 {#3-the-four-canonical-composition-moves}

[수반(adjunction) 분석기](../adjunctions.md)(`verum_kernel::arch_adjunction`을 미러링하는 `core.architecture.adjunction`)는 아키텍처 리팩토링을 네 가지 정규 수반 쌍 `F ⊣ G`(및 `CustomAdjunction(Text)`)로 분류합니다.

| 수반 쌍 (`CanonicalAdjunction`) | 순방향 (`F`) / 역방향 (`G`) | Shape 변화 인식기 |
|--------------------------------------|--------------------------------|------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | 합성 차수가 감소 / 증가함 |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | 특수화 / 일반화하는 동안 기반(Foundation)과 계층(Stratum)이 안정적으로 유지됨 |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | cog가 이음새를 따라 분할되거나 병합됨에 따라 `composes_with`가 증가 / 감소함 |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves`가 증가 / 감소함 |

각 이동은 `analyze_refactoring`에 의해 검증되고 [수반(adjunctions)](../adjunctions.md)에 문서화된 보존/이득 커버리지 매니페스트를 지닙니다.

## 4. cog 간 Capability 흐름 {#4-cross-cog-capability-flow}

`verum_kernel::arch_composition`에서 `compose(A, B)`(`A ⊗ B`)가 두 Shape를 평가할 때, Capability 인계를 강제하고 합성된 `ModuleShape` 필드를 결정론적으로 계산합니다.

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (B.requires ⊆ A.exposes 요구)
                        ▼
   합성 결과 (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

구체적으로, `compose(A, B)`는 다음 병합 규칙을 적용합니다.

- **`exposes`**: `A.exposes`와 `B.exposes`의 합집합에서 `B.requires`가 소비한 `A.exposes`의 Capability를 뺀 집합입니다(소비된 Capability는 내부 인계가 되어 외부에 더 이상 노출되지 않습니다).
- **`requires`**: `A.requires`에 `A.exposes`로 충족되지 않은 `B.requires`를 합친 집합입니다(규칙 1이 성공하면 모든 `B.requires`가 `A.exposes`로 충족되므로 `requires`는 `A.requires`와 같습니다).
- **`preserves`**, **`consumes`**, **`composes_with`**: 양쪽의 집합 형태 합집합입니다(병합된 `preserves` 항목은 선언으로 남으며, 그 자체만으로 동작 보존을 증명하지는 않습니다).
- **`foundation`**: `directly_subsumed_by`(`Mltt ⊑ Cic`, `Hott ⊑ Cubical`)에 따른 더 구체적인 기반(foundation)입니다.
- **`at_tier`**: 티어 교집합(`compose_tiers`)입니다. 구체적 티어는 `MultiTier` 집합을 좁히며, 두 `MultiTier` 집합은 교집합을 취합니다.
- **`stratum`**: `LFnd < LCls < LClsTop`에 대한 하한(meet)입니다(`LAbs`는 거부됩니다).
- **`lifecycle`**: 더 낮은 순위의 수명 주기(`min(A.rank, B.rank)` — 합성은 가장 취약한 구성원만큼만 성숙합니다).
- **`cve_closure`**: 각 축에 대한 하한(meet)입니다(각 축은 양쪽 모두 닫은 경우에만 닫히며, `verifiable_strategy`는 더 낮은 순위의 전략을 취합니다).
- **`strict`**: 논리적 AND (`A.strict && B.strict`)입니다.
- **`capability_fields`**: 합성은 새 선언을 작성하는 것이 아니라 값을 도출하므로 `CapabilityFieldPresence { requires: false, exposes: false }`입니다.

`A.exposes`에 없는 Capability가 `B.requires`에 있으면 `A ⊗ B`는 [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)와 함께 거부됩니다. cog 본문 및 다중 홉 수준에서는 [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)과 [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)이 선언되지 않은 본문 사용과 다중 홉 권한 상승을 방지합니다.

## 5. 결합 법칙 {#5-the-associativity-law}

아키텍처 합성은 쌍별 호환 가능한 세 쌍(triple)에 대해 **결합 법칙(associativity)**을 만족하도록 설계되었습니다.

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

호환되는 세 쌍을 다르게 괄호로 묶더라도 결과 Shape 필드(`foundation`, `stratum`, `tier`, `strict`, `lifecycle`)는 반드시 일치해야 합니다. 이는 매크로나 다중 cog 빌드 파이프라인이 합성을 기계적으로 조립할 때 특히 중요합니다.

Verum 측에서는 `core.architecture.composition`이 커널 방전 브리지 `kernel_arch_composition_associative`를 선언하고, 커널 측에서는 `verum_kernel::arch_composition`에 대한 단위 테스트와 속성 테스트가 메타데이터 대수를 직접 실행합니다(속성 테스트는 합성된 구현의 동작적 세분화를 증명하는 대신 대수의 메타데이터 동작을 검증합니다). 실패 시 정규 46개 패턴 카탈로그(`AP-001`..`AP-046`)의 별도 `AP-NNN` 코드가 아니라 커널 합성 테스트 스위트가 직접 실패합니다.

## 6. 항등원 {#6-the-identity-element}

자명한 단위 Shape는 `shape_default_for_unannotated()`(`verum_kernel::arch::Shape::default_for_unannotated()`)입니다.

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`, `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

두 기본 Shape의 합성은 자명하게 성공하며(`compose(u, u)`는 `CompositionResult.Composed(...)`를 반환함), 애너테이션이 없는 cog를 호환되는 임의의 ZFC/LFnd Shape와 합성하더라도 새로운 Capability 요구 사항이나 노출이 추가되지 않습니다.

## 7. cog 패키지 합성 대 소스 트리 합성 {#7-cog-package-composition-vs-source-tree-composition}

`composes_with` 필드는 파일 경로 기반이 아니라 *cog 이름* 기반입니다. 합성되는 cog가 어디에 위치하든 동일한 합성 규칙이 적용됩니다.

- 동일한 소스 트리(로컬 cog).
- 워크스페이스 의존성(형제 cog).
- 레지스트리에서 가져온 cog 패키지(원격 cog).

아키텍처 검사기는 물리적 파일 배치와 무관하게 cog 이름 그래프를 순회하므로, 파일이나 저장소가 이동하더라도 합성 선언이 불변으로 유지됩니다.

## 8. 추이적 합성 규율 {#8-the-transitive-composition-discipline}

미묘한 질문 하나를 살펴보겠습니다. *`A`가 `B`와 합성되고 `B`가 `C`와 합성된다면, `C`는 `A`에 어떤 영향을 미칩니까?*

두 가지 구별된 메커니즘이 적용됩니다.

- **Capability 표면**: `A ⊗ B`에서 `B.requires`에 의해 소비된 `A.exposes`의 Capability는 내부 인계가 되어 합성된 `exposes` 리스트에서 제외되며, `B`가 다시 노출하지 않는 Capability는 `B`의 `Boundary`(`messages_in` / `messages_out`) 뒤에 캡슐화된 상태로 남습니다.
- **추이적 피어 규율**: 추이적 피어 워커(`verum_kernel::arch_transitive::for_each_transitive_peer`, 깊이 `32`로 제한)는 다중 홉 수명 주기 퇴행([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))과 다중 홉 기반 하향([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019))을 포착하기 위해 `composes_with` 간선을 따라 `A → B → C`를 여전히 순회합니다.

캡슐화는 상위 호출자로부터 내부 Capability를 숨기지만, 추이적 감사 워커로부터 더 약한 기반이나 증명되지 않은 수명 주기를 숨기지는 못합니다.

## 9. `composes_with`와 CVE Lifecycle {#9-composeswith-and-cve-lifecycle}

`composes_with`에 피어를 선언하는 것은 [CVE](../cve/overview.md) 관점에서 인용(citation)으로 작용합니다. 이에 따라 세 가지 직접적·추이적 결과가 뒤따릅니다.

1. **수명 주기 순서** — 모든 직접 피어 `B`의 `Lifecycle` 순위는 반드시 `A`의 순위 이상(`≥`)이어야 하며(그렇지 않으면 `AP-009 LifecycleRegression`), 깊이 `≥ 2`에서 추이적으로 도달 가능한 모든 피어 역시 `rank ≥ A.rank`를 만족해야 합니다(그렇지 않으면 `AP-024 TransitiveLifecycleRegression`). 활성 수명 주기에서 `[✗]` `Retracted` cog를 인용하면 `AP-033 RetractedCitationUse`가 발생합니다.
2. **기반 호환성** — `B`의 `Foundation`은 `A`의 `Foundation`과 같거나 직접 포섭 관계에 있어야 합니다(그렇지 않으면 직접적으로는 `AP-005 FoundationDrift`, 추이적으로는 `AP-019 FoundationDowngrade` 발생).
3. **계층 허용 가능성** — 어느 쪽도 `MsfsStratum.LAbs`를 선언할 수 없습니다(`AP-011 AbsoluteBoundaryAttempt`).

따라서 합성 대수는 자유 모노이드(free monoid)가 *아니며*, 축별 허용 가능성 규칙에 의해 제약을 받습니다.

## 10. 운영 엔진 — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

지금까지의 논의는 *선언적* 표면, 즉 `composes_with` 필드, 허용 가능성 규칙, 그리고 보존 법칙을 다루었습니다. ATS-V는 커널 측 `verum_kernel::arch_composition` 모듈을 미러링하는 Verum 측 cog `core.architecture.composition`을 통해 *운영(operational)* 표면도 노출합니다.

운영 표면은 다음을 노출합니다.

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

커널 엔진 `verum_kernel::arch_composition::compose`는 `verum_kernel::arch_phase`의 `verify_composition_chain`([`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)에 의해 미러링됨)에 의해 다중 모듈 체인에 걸쳐 호출됩니다. 체인의 각 단계 `(A, B)`에 대해 `compose(A, B)`는 네 가지 쌍별 메타데이터 규칙을 평가합니다.

1. Capability 흐름 (`B.requires ⊆ A.exposes`, 위반 시 `AP-018 MissingHandoff`).
2. 기반 호환성 (`directly_subsumed_by`, 위반 시 `AP-005 FoundationDrift`).
3. 티어 호환성 (`tier_compatible_with`, 위반 시 `AP-004 TierMixing`).
4. 계층 허용 가능성 (양쪽 모두 `LAbs`가 아님, 위반 시 `AP-011 AbsoluteBoundaryAttempt`).

비순환성(`AP-003 DependencyCycle` 및 `CorpusInvariant.NoCircularDependencies`)은 전체 `composes_with` 그래프를 사용할 수 있는 그래프 및 코퍼스 수준에서 강제됩니다. 성공 시 `compose`는 `CompositionResult.Composed(merged_shape)`를 반환하고, 실패 시 정규 46개 패턴 카탈로그(`AP-001`..`AP-046`)의 안정적인 코드를 담은 `CompositionResult.Rejected(violations)`를 반환합니다.

`compose`는 제공된 아키텍처 메타데이터를 검사할 뿐, 구현 본문을 검사하거나, 동작적 세분화를 증명하거나, 런타임 소유권 대응을 확립하지는 않습니다.

## 11. 상호 참조 {#11-cross-references}

- [Capability 프리미티브](./capability.md) — 합성을 통해 흐르는 요소.
- [Lifecycle 프리미티브](./lifecycle.md) — 합성이 준수해야 하는 순위 규율.
- [Foundation 프리미티브](./foundation.md) — 합성이 준수해야 하는 메타 이론적 프로필.
- [Stratum 프리미티브](./stratum.md) — 합성이 준수해야 하는 논리적 허용 가능성 계층.
- [Boundary 프리미티브](./boundary.md) — 합성의 전달이 일어나는 경계 트래픽의 규율.
- [Shape](./shape.md) — 집계 운반체.
- [Corpus](./corpus.md) — cog 간 불변식과 추이적 피어 워커.
- [수반(Adjunctions)](../adjunctions.md) — 리팩토링 그래프 위의 네 가지 정규 수반 쌍.
- [운영 가능화 표면](../operationalisation.md) — 순수 데이터 헬퍼 및 건전성 고정의 전체 카탈로그.
- [교차 측 핀 테스트](../cross-side-pin.md) — 정렬 규율.
- [안티패턴 AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [안티패턴 AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [안티패턴 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [안티패턴 AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
