---
sidebar_position: 12
title: "아키텍처 수반(Adjunctions)"
description: "분석기가 아키텍처 리팩터링에서 인식하는 4가지 정규 수반: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/ko/docs/architecture-types/adjunctions"
locale: "ko"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# 아키텍처 수반(Adjunctions) {#architectural-adjunctions}

아키텍처 관점에서 **수반(adjunction)**은 `F: Old → New` ⊣ `G: New → Old` 형태의 리팩터링 함자(functor) 쌍 `(F, G)`입니다. 즉, 정방향 변환과 그 역변환 짝, 그리고 어떤 명제가 보존되고 획득되는지에 대한 명시적 증거(witness)가 결합된 구조입니다. ATS-V 수반 분석기는 리팩터링 전후의 모듈 형상(shape)으로부터 네 가지 정규(canonical) 쌍(및 사용자 선언 커스텀 수반)을 인식하고, 두 형상에 대해 보존(preservation) 및 획득(gain) 주장을 검사합니다.

이 분석기는 커널 측 `crates/verum_kernel/src/arch_adjunction.rs`에 구현되어 있으며 Verum 측 데이터 미러는 `core/architecture/adjunction.vr`에 있고, 감사 게이트 `verum audit --adjunctions`에 의해 실행됩니다.

## 1. 네 가지 정규 수반 {#1-the-four-canonical-adjunctions}

| 좌수반 (`Forward`) | 우수반 (`Backward`) | 형상 차이 인식기 (`Forward` 방향 기준) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` 이며 `foundation`과 `stratum`이 변하지 않음 |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

`direction`이 `RefactoringDirection.Backward`인 경우, 분류기는 인식기를 실행하기 전에 `(before_shape, after_shape)`를 맞바꾸어 수반 쌍의 양쪽 방향 모두 동일한 `CanonicalAdjunction` 배리언트로 매핑되도록 합니다. 인식기는 `StrengthenWeaken`, `DecomposeCompose`, `InlineExtract`, `SpecialiseGeneralise`의 우선순위로 검사되며, 네 가지 정규 차이 중 어느 것과도 일치하지 않으면 마지막으로 `CustomAdjunction(name)`으로 분류됩니다.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. 보존 및 획득 범위 검사 {#2-preservation-and-gain-coverage}

모든 `Refactoring`은 리팩터링 전후의 `ModuleShape` 값을 `AdjunctionWitness`(`core.architecture.mtac` 제공)와 짝짓습니다:

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

각 리팩터링에 대해 `analyze_refactoring`은 다음 네 가지 검사를 수행합니다:

1. **분류(Classification)** — 리팩터링 전후 형상의 차이를 검사하여 `CanonicalAdjunction`(또는 커스텀 태그)을 선택합니다.
2. **수반 쌍 검증(Adjoint-pair verification)** — `is_adjoint_of` 아래에서 `(forward_name, backward_name)`의 구조적 대칭 동등성(`a.forward_name == b.backward_name && a.backward_name == b.forward_name`)을 검사합니다. 실패하면 `AdjunctionVerdict.BrokenAdjointPair`가 반환됩니다.
3. **보존 범위 검사 (`PreservedCoverage`)** — `witness.preserved`의 모든 `ArchProposition`을 `before_shape`와 `after_shape`에 대해 검사합니다:
   - `FoundationStable`은 `before.foundation == after.foundation`을 요구합니다.
   - `PublicApiUnchanged`는 `before.exposes == after.exposes`를 요구합니다.
   - `HasCapability` 및 커스텀 명제는 두 형상 모두에서 명제가 성립할 것(`held_before && held_after`)을 요구합니다.
   보존된다고 주장한 명제 중 하나라도 실패하면 판정은 `AdjunctionVerdict.PreservationFailure`가 됩니다.
4. **획득 범위 검사 (`GainedCoverage`)** — `witness.gained`의 모든 `ArchProposition`을 검사하여 `!held_before && held_after`를 요구합니다. 획득했다고 주장한 항목이 리팩터링 전에도 이미 참이었거나 리팩터링 후에도 성립하지 않으면 판정은 `AdjunctionVerdict.GainClaimFailure`가 됩니다.

모든 검사를 통과하면 빈 `diagnostics` 목록과 함께 `AdjunctionVerdict.Accepted` 판정이 반환됩니다.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Inline / Extract 수반은 합성 차수(composition-degree) 감소를 추적합니다:

- **Inline** (`Forward`) — 헬퍼 cog를 호출자 내부로 흡수하여 `after.composes_with`가 줄어듭니다(`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — 로직을 헬퍼 cog로 분리하여 `composes_with`가 추출된 파트너 목록만큼 다시 늘어납니다.

**대표적인 증거(witness)**: `forward_name: "inline"`, `backward_name: "extract"`, `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**실행 예시**:

```verum
// BEFORE — caller composes with my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// AFTER — helper inlined into my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

`foundation`과 `exposes`는 동일하게 유지된 채 `composes_with`가 파트너 1개에서 0개로 줄었으므로, 분석기는 이 변경을 `InlineExtract`(`inline_extract`)로 분류하고 `Accepted`를 반환합니다:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Specialise / Generalise 수반은 안정적인 기반(foundation)과 계층(stratum) 아래에서 인터페이스가 좁아지는 과정을 추적합니다:

- **Specialise** (`Forward`) — `foundation`과 `stratum`을 그대로 유지한 채 `exposes`를 유지하거나 축소합니다(`after.exposes.len() <= before.exposes.len()`). (단, `preserves` 또는 `composes_with` 개수가 더 높은 우선순위의 인식기를 발동시키지 않아야 합니다.)
- **Generalise** (`Backward`) — 동일한 `foundation`과 `stratum` 아래에서 `exposes`를 더 일반적인 권한(capability) 표면으로 다시 확장합니다.

분류기 우선순위에서 `SpecialiseGeneralise`는 `StrengthenWeaken`, `DecomposeCompose`, `InlineExtract` 뒤에 위치하므로, `preserves`나 `composes_with`까지 함께 변경하는 리팩터링은 더 구체적인 구조적 차이로 분류됩니다.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Decompose / Compose 수반은 모듈의 분할과 병합을 추적합니다:

- **Decompose** (`Forward`) — 하나의 cog를 하위 cog들로 분할하여 `after.composes_with.len() > before.composes_with.len()`이 됩니다.
- **Compose** (`Backward`) — 하위 cog들을 다시 하나로 병합하여 합성 차수 증가를 되돌립니다.

`Backward` 방향(Compose)을 실행할 때 분류기는 형상 차이를 검사하기 전에 `(before_shape, after_shape)`를 맞바꾸므로, 분할과 역방향 병합 모두 `DecomposeCompose`(`decompose_compose`)로 분류됩니다.

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Strengthen / Weaken 수반은 `ModuleShape.preserves`에 선언된 경계 불변식을 추적합니다:

- **Strengthen** (`Forward`) — `preserves`에 하나 이상의 `BoundaryInvariant` 항목을 추가합니다(`after.preserves.len() > before.preserves.len()`, 예: `BoundaryInvariant.AllOrNothing` 또는 `BoundaryInvariant.AuthenticatedFirst` 추가).
- **Weaken** (`Backward`) — `preserves`에서 선언된 불변식을 제거합니다.

`StrengthenWeaken`은 `classify_refactoring`에서 가장 높은 우선순위를 가집니다. 다른 세 가지 정규 쌍과 마찬가지로 동일한 네 갈래 `AdjunctionVerdict`(`Accepted`, `BrokenAdjointPair`, `PreservationFailure`, `GainClaimFailure`)를 통해 평가됩니다. 즉, 형상을 약화하면서 `witness.preserved`에 보존되지 않는 명제를 주장하면 `PreservationFailure`가 발생합니다.

## 7. 감사 게이트 출력 {#7-the-audit-gate-output}

`verum audit --adjunctions`는 네 가지 정규 인식기(`inline_extract`, `specialise_generalise`, `decompose_compose`, `strengthen_weaken`), 부정 대조군(`preservation_failure_pin`: `FoundationStable` 아래에서 `foundation`이 `ZfcTwoInacc`에서 `Hott`로 변동하며 반드시 `preservation_failure`를 반환해야 함), 그리고 2단계 연쇄 합성 핀(`chain_composition`)을 포괄하는 6개 항목의 검증 배터리를 실행합니다. 결과는 `target/audit-reports/adjunctions.json`에 기록됩니다:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

이 명령은 `preservation_failure_pin` 부정 대조군을 포함해 배터리의 모든 핀이 예상된 정규 분류 또는 판정과 일치할 때만 성공(`load_bearing: true`)합니다. 하나라도 실패하면 0이 아닌 종료 코드로 종료합니다.

## 8. 수반 연쇄 {#8-adjunction-chains}

수반은 순차적으로 합성됩니다. `F ⊣ G`이고 `F' ⊣ G'`이면 `(F ∘ F') ⊣ (G' ∘ G)`가 성립합니다. 다단계 시퀀스는 `RefactoringChain`으로 표현되며 `analyze_chain`에 의해 분석됩니다:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted`는 `step_analyses`가 **비어 있지 않고** 모든 단계의 판정이 `AdjunctionVerdict.Accepted`일 때만 `true`입니다. 단계가 없는 상태가 유효한 연쇄로 통과하지 못하도록 빈 연쇄는 거부됩니다(`empty_chain_rejected_pin`).

## 9. 이것이 중요한 이유 {#9-why-this-matters}

리팩터링을 명시적인 타입 지정 변환으로 만들면 아키텍처 변경을 검사 가능한 아티팩트로 전환할 수 있습니다:

1. **보존 주장을 형상에 대해 검증합니다.** 모듈의 `foundation`이나 `exposes` 표면을 변경하면서 `FoundationStable`이나 `PublicApiUnchanged`를 주장하는 리팩터링은 `PreservationFailure`로 실패합니다.
2. **획득 주장이 공허할 수 없습니다.** 권한 획득(`HasCapability`)을 주장하는 리팩터링은 해당 권한이 변경 전에는 없었고 변경 후에는 존재할 때만 통과하며, 그렇지 않으면 `GainClaimFailure`로 실패합니다.
3. **일방적 변경을 감지합니다.** 대응하는 수반 짝 없이 선언된 리팩터링은 [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029)로 보고됩니다.

## 10. 상호 참조 {#10-cross-references}

- [반사실적 추론](./counterfactual.md) — 대안 형상 전반에 걸친 아키텍처 명제의 비파괴적 평가.
- [MTAC](./mtac.md) — 수반 분석기와 공유되는 `AdjunctionWitness`, `ArchProposition` 및 양상-시간 프리미티브.
- [감사 프로토콜](./audit-protocol.md) — `--adjunctions` 게이트 실행기.
- [안티패턴 개요](./anti-patterns/overview.md) — `AP-029 MissedAdjoint`를 포함한 46개 패턴 카탈로그.
