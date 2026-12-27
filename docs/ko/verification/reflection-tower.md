---
sidebar_position: 9
title: "리플렉션 타워 — 구조적 진단"
description: "선언된 유니버스 풋프린트와 유한 리플렉션 샘플을 verum audit --reflection-tower로 검사하되, 이를 검증된 수학적 증명으로 오인하지 않도록 구분합니다."
slug: "/ko/docs/verification/reflection-tower"
locale: "ko"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# 리플렉션 타워 {#reflection-tower}

`verum audit --reflection-tower`는 선언된 커널 규칙 풋프린트, 네 개의
이름 있는 리플렉션 단계 기술자, 그리고 유니버스 인덱스에 대한 유한 스칼라
샘플을 검사합니다. 이 명령은 무모순성, 메타 분류 안정화, 기수(cardinal)
상계, 또는 공(empty) 절대 계층에 대한 증명을 리플레이하지 **않습니다**.
관측된 모든 구조적 진단이 성립하더라도 `proof_status`는 항상 `structural_only`이며
`load_bearing`은 항상 `false`입니다.

:::caution{title="증명 게이트로 실행 시 항상 0이 아닌 종료 코드 반환"}
이 감사는 수학적 정리를 리플레이하지 않으므로 `verum audit --reflection-tower`는
`target/audit-reports/reflection-tower.json`을 기록한 뒤 종료 상태 `1`로
종료합니다. 구조적 진단의 긍정 결과는 `structural_only` 보고서를 통과하는
증명 게이트로 바꿀 수 없습니다.
:::

이 구분이 보고서의 활용 방식을 결정합니다. 이 보고서는 메타데이터 드리프트,
풋프린트 상한 위반, 샘플링된 스칼라 계산의 회귀를 드러낼 수 있습니다.
그러나 유한한 인덱스 집합으로부터 보편 정리를 확립하거나, 문헌 인용을 증명으로
바꾸거나, 괴델의 불완전성 정리를 우회할 수는 없습니다.

## 빠른 시작 {#quick-start}

리플렉션 타워의 여러 단계에 걸쳐 추적되는 유한 고정점 안정성 순회(stability walk)를 모델링하십시오:

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## 명령 실행 {#command-invocation}

```bash
# 사람이 읽기 쉬운 진단 표 (JSON 보고서도 함께 기록)
verum audit --reflection-tower

# 표준 출력으로 기계 판독 가능한 schema v4 JSON 출력 (JSON 보고서도 함께 기록)
verum audit --reflection-tower --format json
```

두 모드 모두 프로젝트 매니페스트 디렉터리를 기준으로
`target/audit-reports/reflection-tower.json`에 전체 `schema_version: 4` JSON
페이로드를 기록하고, 포맷된 보고서를 표준 출력으로 방출한 다음, 해당 보고서
경로를 가리키는 진단 메시지와 함께 0이 아닌 종료 코드로 종료합니다.

## 네 단계가 설명하는 내용 {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage`는 각각 과거의
`MsfsCitation` 태그 및 코퍼스 경로와 짝지어진 네 개의 이름 있는 단계 기술자를
표준 순서로 유지합니다:

| 생성자 | 단계 이름 | 단계 태그 | 인용 태그 | 검사 대상 구조 데이터 | 입증되지 않는 사항 |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | 선언된 규칙별 ZFC 공리 및 도달 불가능 기수(inaccessible-cardinal) 풋프린트(`kernel_meta_soundness_holds()`). | 커널 규칙이 해당 가정들로부터 도출 가능하거나 의미론적으로 건전하다는 점. |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | 기본 풋프린트 플래그를 샘플링된 인덱스 기술자(`k ∈ {0, 1, 2, 3, 7, 42}`) 및 유한 안정성 순회(`k ∈ 0..=10`)와 함께 재사용. | 모든 유니버스 인덱스에서의 안정화 또는 기반 이론들의 범주론적 동치성. |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | 7-규칙 레지스트리 전반의 `max_inaccessible_required()`를 구성된 상한(`<= 3`)과 비교. | 전체 리플렉션 타워에 대한 상대적 무모순성 정리. |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | 모델의 상수 경계 플래그(`true`)와 과거 인용 경로를 기록. | 원 명제를 만족하는 수학적 대상의 부재. |

`ConstructiveMetaStabilisationWitness`, `ConstructiveDischarge`와 같은 과거 API
이름이나 `discharge`를 포함하는 필드는 소비자 호환성을 위해 유지됩니다.
이들의 불리언 값은 모델이 명명한 명제의 거주자(inhabitant)가 아니라 스칼라
관측값일 뿐입니다. 권위 있는 `proof_status: "structural_only"` 및
`discharges: false` 필드가 모든 단계와 샘플 항목에 명시적으로 동반됩니다.

## 샘플링된 인덱스와 유한 안정성 순회 {#sampled-indices-and-finite-stability-walk}

`build_tower_report()`가 `ReflectionTowerReport`를 생성할 때, 여섯 개의
재현 가능한 유니버스 인덱스 `k ∈ {0, 1, 2, 3, 7, 42}`에서
`discharge_at_universe_index(k)`를 평가합니다.

샘플링된 각 인덱스 `k`에 대해:

1. `synthesize_witness(k)`는 `a_m_cls_is_meta_cls_holds = base_discharges()`,
   `b_pi_inf_inf_plus_1_equivalent = (k >= 1)`,
   `b_universe_ascent_with_theory_idempotence = (k >= 1)`을 가지는
   `ConstructiveMetaStabilisationWitness`를 구성합니다.
2. `dispatch_intrinsic`은 두 가지 스칼라 진단을 평가합니다:
   `kernel_truncate_to_level(k, 0)`과 `kernel_straightening_equivalence(k)`.
3. `k = 0`인 경우 `diagnostic_holds`는 `base_discharges()`와 같습니다.
   `k >= 1`인 경우 `diagnostic_holds`는 증인 플래그와 두 내장 함수 판정이
   모두 성립해야 합니다.

이와 병행하여 `walk_stability_up_to(10)`은 해당 유한 구간에서 스칼라 플래그가
불변으로 유지되는지 확인하기 위해 인덱스 `k = 1..=10`을 `k = 1` 기술자와
비교합니다.

## 내장된 `base_footprint` 하위 블록 {#embedded-basefootprint-sub-block}

JSON 보고서는 `base_footprint` 아래에 `verum_kernel::zfc_self_recognition`의
선언된 7-규칙 `KernelRuleId` 풋프린트를 내장합니다:

| 규칙 (`KernelRuleId`) | 선언된 ZFC 공리 | 선언된 도달 불가능 기수 |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

일곱 개 규칙 전체의 합집합은 9개 ZFC 공리 중 6개(`Pairing`, `Union`,
`Separation`, `Replacement`, `Foundation`, `PowerSet`)와 2개의 도달 불가능
기수 레벨(`κ_1`, `κ_2`)을 포괄하여, `max_inaccessible_required: 2`(상한 `3`
이내)를 산출합니다.

## 일반 텍스트 출력 예시 {#sample-plain-text-output}

`verum audit --reflection-tower`를 실행하면 단계 표, 샘플링된 수치 관측값,
요약 개수 및 보고서 경로가 출력됩니다:

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

요약 줄의 의도적인 분리에 주목하십시오: 4개 단계와 6개 샘플 모두 구조적
진단에서는 `✓ yes`를 보고하는 반면, `Stages discharged: 0/4`와
`Constructive discharges held: 0/6`은 리플레이된 증명이 0건임을 확인해 줍니다.

## JSON 스키마 (`schema_version: 4`) {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json`은 표준 출력과
`target/audit-reports/reflection-tower.json` 모두에 다음 스키마를 기록합니다:

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### 스키마 필드 레퍼런스 {#schema-field-reference}

| 필드 | 값 / 타입 | 의미 |
|---|---|---|
| `schema_version` | `4` | 현재 보고서 스키마 버전. |
| `discipline` | `"reflection_structure_inspection"` | 감사 분야(discipline)를 식별합니다. |
| `proof_status` | `"structural_only"` | 이 감사에서는 수학적 증명이 리플레이되지 않았습니다. |
| `load_bearing` | `false` | 구조적 진단은 명시된 증명 의무를 해제(discharge)하지 않습니다. |
| `structurally_consistent` | `bool` | 네 개의 단계 진단이 모두 성립하고, 여섯 개의 샘플링된 인덱스가 모두 성립하며, `walk_stability_up_to(10)`에서 불일치가 보고되지 않을 때만 `true`. |
| `structurally_positive_stage_count` | `0..=4` | `diagnostic_holds == true`인 단계 수. |
| `structurally_positive_sample_count` | `0..=6` | `diagnostic_holds == true`인 샘플링 인덱스 수. |
| `discharged_stage_count` | `0` | 증명이 해제된 단계 수; 결코 `structurally_positive_stage_count`의 별칭이 아닙니다. |
| `constructive_discharged_count` | `0` | 증명이 해제된 샘플 수; 결코 `structurally_positive_sample_count`의 별칭이 아닙니다. |
| `max_inaccessible_required` | `u32` | `KernelRuleId::full_list()` 전체에서 선언된 도달 불가능 기수 인덱스의 최댓값. |
| `stages[]` | 4개 객체 배열 | 각각 `stage_name`, `stage_tag`, `msfs_citation`, `verum_corpus_path`, `diagnostic_holds`, `proof_status: "structural_only"`, `discharges: false`를 포함. |
| `constructive_discharges_at_sampled_indices[]` | 6개 객체 배열 | 인덱스별(`0, 1, 2, 3, 7, 42`) 증인 플래그, 내장 함수 불리언, `diagnostic_holds`, `proof_status: "structural_only"`, `discharges: false`. |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | 선언된 7개 규칙 풋프린트의 합집합이 ZFC + 2 도달 불가능 기수 이내에 머무는지 여부. |
| `base_footprint.rules[]` | 7개 객체 배열 | 규칙별 ZFC 공리 목록, 도달 불가능 기수 목록, 인용 및 상한 검사 결과. |

## 해석 실전 예제 {#worked-interpretation-examples}

### 1. CI에서 구조적 일관성과 증명 해제를 구분하기 {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

`target/audit-reports/reflection-tower.json`을 검사하는 CI 파이프라인은
구조적 건전성과 증명 권위를 별도의 필드에서 읽어야 합니다:

- `structurally_consistent == true`와 `base_footprint.declared_footprint_within_ceiling == true`는
  선언된 7-규칙 풋프린트가 `ZFC + 2·κ` 이내에 머물고, 상한 비교 `max_inaccessible_required <= 3`이
  성립하며, 6개의 샘플링된 인덱스와 `0..=10` 안정성 순회가 내부적으로 일관됨을 확인해 줍니다.
- `proof_status == "structural_only"`, `load_bearing == false`, `discharged_stage_count == 0`은
  증명 허용 게이트에서 종료 코드 `1`이 예상된 동작임을 확인해 줍니다. 즉, 이 명령을 실행했다고
  해서 리플렉션 정리가 증명된 것은 아닙니다.

### 2. 풋프린트 상한 또는 내장 함수 회귀 진단하기 {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

`structurally_consistent`가 `false`로 떨어지면 보고서를 위에서 아래로 점검하십시오:

1. `base_footprint.declared_footprint_within_ceiling`과 `base_footprint.rules[]`의 각 규칙 항목을
   확인합니다. 새로 추가된 규칙이 `ZFC + 2·κ` 상한을 초과하면 `REF^0`(`base_discharges()`)과
   `REF^≥1`이 `diagnostic_holds: false`로 바뀝니다.
2. `max_inaccessible_required`를 확인합니다. `3`을 초과하면 `REF^ω`(`omega_bounded_discharges()`)가
   `diagnostic_holds: false`로 바뀝니다.
3. `constructive_discharges_at_sampled_indices[]`에서 `kernel_truncate_to_level_holds: false`
   또는 `kernel_straightening_equivalence_holds: false`를 확인합니다. 이는 풋프린트 위반이
   아니라 `verum_kernel::intrinsic_dispatch`의 변경을 가리킵니다.

### 3. `diagnostic_holds = true`인데 `k = 0`에서 `b_* = false`인 이유 {#3-why-k-0-has-b-false-while-diagnosticholds-true}

`k = 0`에서는 기술자 관례상 양의 인덱스 분기가 `k >= 1`일 때만 활성화되므로,
증인 플래그 `b_pi_inf_inf_plus_1_equivalent`와 `b_universe_ascent_with_theory_idempotence`가
구성상 `false`입니다. `base_discharges()`가 성립하면 `k = 0` 행은 여전히
`diagnostic_holds: true`를 보고합니다.

## 신뢰 경계 {#trust-boundary}

`VerificationVerdict::StructuralOnly`는 (`verum audit --bundle`과 같은) 감사 집계가
긍정적인 구조적 진단을 해제된 증명으로 승격시키는 것을 방지합니다. 관련 없는 어떤 명제에
대해 수락된 네이티브 인증서라도 남아 있는 이러한 리플렉션 의무를 해제할 수는 없습니다.

명명된 수학적 주장 중 어느 하나라도 확립하려면 그 정확한 형식적 명제, 모든 가정, 그리고
해당 명제에 대해 검사된 증명 항을 제공해야 합니다. 네이티브 증명 경로는 `verum_proof`의
치환 및 정규화 검사기를 사용하여 닫힌 판단을 리플레이합니다. 소스 수준 인증에는 추가로
선택된 소스 선언의 충실한 정교화(elaboration)가 필요합니다. 어느 경로도 리플렉션
모델의 플래그로부터 외부 메타 정리를 도출하지는 않습니다.

진단 모델은 `crates/verum_kernel/src/reflection_tower.rs`(`crates/verum_kernel/src/zfc_self_recognition.rs`
소비)에 위치하며, CLI 직렬화, 보고서 방출 및 종료 동작은
`crates/verum_cli/src/commands/audit.rs`에 위치합니다.

## 관련 문서 {#related-documentation}

- [증명 정직성 감사](./proof-honesty.md): 증명 본문 형태 및 증거 인벤토리.
- [증명 내보내기](./proof-export.md): 소스 대응 관계 및 인증서 경계.
- [신뢰 커널](./trusted-kernel.md): 레이어 C 7-규칙 풋프린트 레지스트리 및 메타 건전성 술어.
- [커널 모듈 맵](./kernel-module-map.md): 서로 구별되는 검증 및 감사 표면.
- [감사 프로토콜](../architecture-types/audit-protocol.md): 게이트별 보고서 해석 방법.
