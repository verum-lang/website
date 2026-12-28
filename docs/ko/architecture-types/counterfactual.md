---
sidebar_position: 11
title: "반사실적 추론 엔진"
description: "아키텍처 Shape에 대한 비파괴적 '만약(what if?)' 추론 — 11개 기본 메트릭과 4가지 관계형 InvariantStatus 판정에 걸쳐 기본 결정과 대안 결정을 비교합니다."
slug: "/ko/docs/architecture-types/counterfactual"
locale: "ko"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# 반사실적 추론 엔진 {#counterfactual-reasoning-engine}

ATS-V는 **비파괴적 반사실적 평가기(non-destructive counterfactual evaluator)** 를 제공합니다. 이는 소스 코드를 수정하거나 구현을 전환하지 않고, 실행 중인 빌드에도 영향을 주지 않으면서 기본 결정(base decision)과 대안 결정(alternative decision) 아래에서 cog의 아키텍처 형태(shape)를 평가하는 추론 엔진입니다.

두 결정 모두 순수 데이터(커널 측에서는 `Shape`, Verum 측에서는 `ModuleShape`)로 유지됩니다. 이 엔진은 `crates/verum_kernel/src/arch_counterfactual.rs`에 구현되어 있고 `core/architecture/counterfactual.vr`에 미러링되어 있으며, `target/audit-reports/counterfactual.json`을 출력하는 감사 게이트 `verum audit --counterfactual`에 의해 실행됩니다.

이 페이지에서는 엔진의 4분기(four-arm) 판정, 표준 명제 및 메트릭 카탈로그, `CounterfactualReport` 스키마, 빈 불변식 건전성 계약, 그리고 기본 감사 배터리를 문서화합니다.

## 1. 핵심 활용 사례 {#1-the-motivating-use-cases}

엔진이 답하는 세 가지 구체적인 아키텍처 질문입니다.

### 1.1 *"이 불변식은 취약한가?"* {#1-1-is-this-invariant-fragile}

cog는 `CounterfactualPair`에 안정성 불변식을 선언합니다. 예를 들어 하나의 백엔드 결정(`use_pgsql`)에서 대안(`use_sqlite`)으로 전환할 때 기반 체계가 변하지 않고(`FoundationStable`) 노출된 기능도 그대로 유지됨(`PublicApiUnchanged`)을 선언합니다.

엔진은 선언된 모든 `ArchProposition`을 `(base_shape, alt_shape)` 쌍에 걸쳐 평가하고, 각 결과를 네 가지 `InvariantStatus` 분기 중 하나로 분류한 뒤, `overall_stable`이 성립하는지 보고합니다.

### 1.2 *"대안 결정 아래에서 어떤 메트릭이 변하는가?"* {#1-2-what-metrics-shift-under-an-alternative-decision}

스토리지, 네트워크 또는 프레임워크 변경을 확정하기 전에, 엔지니어는 대안 형태(shape)를 구성하고 11개 메트릭으로 이루어진 기본 `ArchMetric` 카탈로그에 걸쳐 이를 기본 형태와 비교합니다. 엔진은 양쪽 형태에 대해 각 메트릭을 투영하고, 모든 `diverges: true` 항목에 플래그를 지정하며, 어느 구현도 인스턴스화하지 않고 `diverging_metric_count`를 계산합니다.

### 1.3 *"반사실적 평가기 자체도 계속 유효하게 동작하는가?"* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

회의적인 검토자는 반사실적 게이트가 서로 다른 판정들을 하나의 통과 분기로 조용히 뭉개 버릴 수 있는지 물을 수 있습니다. `verum audit --counterfactual` 게이트는 네 가지 `InvariantStatus` 분기(`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`)를 모두 검증하는 5개 항목 건전성 배터리를 실행합니다. 커널 엔진에서 분기 라우팅이 어긋나면 최소 하나 이상의 항목이 핀(pin) 검증에 실패하고 게이트는 0이 아닌 종료 코드로 종료됩니다.

## 2. 4분기(four-arm) 판정 {#2-the-four-arm-verdict}

`(base_shape, alt_shape)`에 걸쳐 평가되는 모든 안정성 불변식에 대해 엔진은 네 가지 `InvariantStatus` 배리언트 중 하나를 방출합니다:

| 판정 | 진단 태그 | 의미 |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | 명제가 기본 형태와 대안 형태 모두에서 성립합니다. 이는 반사실적 안정성(`is_stable() == true`)을 만족하는 **유일한** 분기입니다. |
| **`HoldsBaseOnly`** | `holds_base_only` | 명제가 기본 형태에서만 성립하고 대안에서는 깨집니다. 교체 시 아키텍처가 취약해집니다. |
| **`HoldsAltOnly`** | `holds_alt_only` | 명제가 기본 형태에서는 성립하지 않고 대안 형태에서만 성립합니다. 전환하면 해당 속성이 새로 도입되므로 안정적이라기보다 결정 의존적입니다. |
| **`HoldsNeither`** | `holds_neither` | 명제가 양쪽 형태 모두에서 실패하거나, 관계형 불변식(`FoundationStable` / `PublicApiUnchanged`)이 기본과 대안 사이에서 분기합니다. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

안정성은 엄격하게 관계형입니다. `overall_stable`은 `invariant_evaluations`가 비어 있지 않고 **모든** 항목이 `HoldsBoth`로 평가될 때에만 `true`입니다. `core/architecture/counterfactual.vr`의 건전성 핀 `invariant_status_uniqueness_pin()`(및 `crates/verum_kernel/src/arch_counterfactual.rs`의 `architectural_pin_only_holds_both_is_stable`)은 `HoldsBoth`가 유일하게 안정적인 분기임을 강제합니다.

## 3. 기본 타입 — `ArchProposition`과 `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

엔진은 두 개의 표준 열거형과 `core.architecture.mtac`(`crates/verum_kernel/src/arch_mtac.rs`)의 `CounterfactualPair` 입력 레코드 위에서 동작합니다:

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — 기호 불변식 {#3-1-archproposition-symbolic-invariants}

`ArchProposition`(`core/architecture/mtac.vr` 및 `crates/verum_kernel/src/arch_mtac.rs`에 선언됨)은 네 가지 표준 배리언트를 가집니다:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (태그 `"has_capability"`, 커널 측 `HasCapability { capability_tag }`): `shape.exposes` 또는 `shape.requires`의 어떤 capability가 `capability_tag(c)` / `c.tag()`를 통해 `capability_tag`와 일치하는지 검사합니다. 양쪽 형태에서 독립적으로 평가되므로 네 가지 `InvariantStatus` 분기를 모두 생성할 수 있습니다.
- **`FoundationStable`** (태그 `"foundation_stable"`): 쌍 전체에 대한 관계형 검사입니다 — `base_shape.foundation == alt_shape.foundation`이면 `HoldsBoth`, 그렇지 않으면 `HoldsNeither`입니다.
- **`PublicApiUnchanged`** (태그 `"public_api_unchanged"`): 쌍 전체에 대한 관계형 검사입니다 — `base_shape.exposes == alt_shape.exposes`이면 `HoldsBoth`, 그렇지 않으면 `HoldsNeither`입니다.
- **`CustomProposition(description)`** (태그 `"custom"`, 커널 측 `Custom { name }`): 내장 커널 평가기가 없는 확장성 분기입니다. `proposition_holds`는 보수적으로 `false`(`HoldsNeither`)를 반환합니다.

### 3.2 `ArchMetric` — 정량적 기준선 {#3-2-archmetric-quantitative-baseline}

`ArchMetric`은 `Shape` / `ModuleShape`로부터 수치 또는 범주형 측정값을 `MetricValue`(Verum 측에서는 `IntegerMetric(Int)` / `FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`, 커널 측에서는 `Integer(i64)` / `Float(f64)` / `Categorical(String)` / `Unknown`)로 투영합니다.

호출자가 `evaluate_counterfactual`에 빈 메트릭 슬라이스를 전달하면 엔진은 표준 **11개 메트릭 기준선**(`ArchMetric::baseline_set()`)을 실행합니다:

| 배리언트 | 진단 태그 | `Shape` / `ModuleShape`에서의 투영 |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | `exposes` + `requires` 전반의 `Capability.Read` 항목 수 |
| `WriteCapabilityCount` | `write_capability_count` | `exposes` + `requires` 전반의 `Capability.Write` 항목 수 |
| `NetworkCapabilityCount` | `network_capability_count` | `exposes` + `requires` 전반의 `Capability.Network` 항목 수 |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `shape.strict`가 `true`이면 `1`, 아니면 `0` |

열두 번째 확장 가능 배리언트인 `CustomMetric(Text)`(커널 측 `Custom { name }`, 태그 `"custom"`)는 셀프 호스팅 분석을 위한 확장 훅으로서 `UnknownMetric` / `MetricValue::Unknown`으로 투영됩니다.

각 `MetricComparison`은 `MetricValue::equivalent`를 사용하여 `base`와 `alt`를 비교하고 `diverges: !base.equivalent(&alt)`를 설정합니다.

## 4. `CounterfactualReport` 스키마 {#4-the-counterfactualreport-schema}

`evaluate_counterfactual`을 호출할 때마다 `CounterfactualReport`(`core/architecture/counterfactual.vr` 및 `crates/verum_kernel/src/arch_counterfactual.rs`)가 반환됩니다:

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

`schema_version: 1`로 직렬화될 때 `CounterfactualReport`는 다음과 같은 JSON 레이아웃을 가집니다(여기서는 주석이 없는 형태와 `Capability.Read(ResourceTag.Logger)`를 노출하는 형태를 비교합니다):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

CLI 명령 `verum audit --counterfactual`은 `target/audit-reports/counterfactual.json`에 외부 보고서 엔벨로프를 기록합니다. 이 엔벨로프는 `schema_version: 1`, `kernel_version`, `discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`, `baseline_metric_count: 11`, `battery_size: 5`, 그리고 `entries`(배터리 사례당 하나의 객체로 `entry`, `pair_name`, `base_decision`, `alt_decision`, `expected_status`, `observed_statuses`, `diverging_metric_count`, `overall_stable`, `metric_comparisons`, `invariant_evaluations`, `pin_ok`, `schema_version`을 포함)를 담습니다.

## 5. 빈 불변식 처리 {#5-empty-invariant-handling}

`pair.stability_invariants`가 비어 있으면 엔진은 `invariant_evaluations: []`와 함께 **`overall_stable: false`** 를 설정하여, 증거의 부재로부터 긍정적 안정성 판정을 합성하는 것을 거부합니다.

양쪽 모두 이 계약을 강제합니다:

- 커널 측(`crates/verum_kernel/src/arch_counterfactual.rs`): `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`이며, `report_no_invariants_is_unstable_by_default`에 의해 고정됩니다.
- Verum 측(`core/architecture/counterfactual.vr`): `report_overall_stable_predicate(&report)`는 `r.invariant_evaluations.len() == 0`일 때 `false`를 반환하며, `empty_invariants_unstable_pin()`에 의해 고정됩니다.
- 안티패턴 카탈로그: 빈 `stability_invariants` 목록을 가진 `CounterfactualPair`를 제출하면 [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)가 트리거됩니다.

## 6. 5개 항목 기본 배터리 {#6-the-five-entry-default-battery}

`verum audit --counterfactual`(`crates/verum_cli/src/commands/audit.rs`)은 모든 `InvariantStatus` 분기를 고정하기 위해 11개 메트릭 기준선(`ArchMetric::baseline_set()`)에 대해 5개 항목의 합성 배터리를 실행합니다:

| # | 배터리 항목 | `pair_name` | 불변식 | 예상 상태 |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` 대 `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (빈 `exposes` 대 `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (빈 상태 대 `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` 대 빈 상태) | `holds_base_only` (`HoldsBaseOnly`) |

네 가지 `InvariantStatus` 분기가 모두 검증됩니다. 각 항목은 엔진이 관측한 상태가 `expected_status`와 일치하는지(`pin_ok: true`) 확인하며, 배터리의 모든 항목이 핀 검증을 통과할 때에만 `load_bearing`이 `true`가 됩니다.

## 7. `HoldsBaseOnly` 보고서 읽기 {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly`(및 그 대칭 상대인 `HoldsAltOnly`)는 어떤 아키텍처 속성이 선택된 결정에 따라 달라짐을 나타냅니다:

1. `CounterfactualReport`에서 `invariant_evaluations`를 검사하여 어떤 `ArchProposition`이 `HoldsBaseOnly` 또는 `HoldsAltOnly`를 반환했는지(이로 인해 `overall_stable`이 `false`가 되었는지) 확인합니다.
2. `diverges: true`인 `metric_comparisons` 항목과 `diverging_metric_count`를 검사하여 `base_decision`과 `alt_decision` 사이에서 정확히 어떤 capability 수, 경계 불변식, 합성 차수(composition degree), 계층(stratum), CVE 차수(CVE degree), 또는 엄격 모드 플래그가 변경되었는지 확인합니다.
3. 해당 의존성이 의도적인지 판단합니다:
   - **의도적** — capability 또는 API 표면이 실제로 한 분기에만 속하는 경우입니다. 아키텍처 기록에 해당 결정을 명시적으로 유지합니다.
   - **우발적** — 대안 형태(shape)를 정렬하거나(또는 노출/요구되는 capability 표면을 좁혀서) 선언된 모든 안정성 불변식이 `HoldsBoth`를 보고할 때까지 재평가합니다.

## 8. 사용자 지정 반사실적 시나리오 {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual`은 내장된 5개 항목 건전성 배터리를 실행하며 `verum.toml`에서 사용자 지정 시나리오 테이블을 로드하지는 않습니다. 사용자 지정 반사실적 비교는 커널 엔진에 대해 프로그래밍 방식으로 구성하거나 Verum 측 데이터 미러로 표현합니다:

- **단일 쌍(커널):** `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)` — `metrics`에 `&[]`를 전달하면 11개 기본 메트릭을 모두 자동으로 평가합니다.
- **다중 대안 배치(커널):** `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)` — 하나의 기본 형태를 `(alt_name, alt_shape)` 쌍의 슬라이스와 비교 평가하여, `pair_name`이 `"{pair_name}::{alt_name}"` 형식으로 지정된 `CounterfactualReport`를 대안당 하나씩 반환합니다.
- **Verum 측 분석 표면:** `core.architecture.counterfactual`은 `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`, 순수 데이터 술어(`report_overall_stable_predicate`, `report_diverging_metric_count_predicate`), 그리고 `@kernel_discharge("kernel_arch_counterfactual_engine")` 브리지 공리 `kernel_arch_counterfactual_engine`을 노출합니다.

## 9. 디스패치 테이블 — 불변식 술어 {#9-the-dispatch-table-invariant-predicates}

`crates/verum_kernel/src/arch_counterfactual.rs`에서의 불변식 평가는 `evaluate_invariant` 내에서 네 가지 `ArchProposition` 배리언트에 걸쳐 정적으로 디스패치됩니다(형태별 술어를 위한 `proposition_holds`가 이를 뒷받침합니다):

| `ArchProposition` 배리언트 | `evaluate_invariant`의 평가 규칙 | 가능한 `InvariantStatus` 결과 |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | 같으면 `HoldsBoth`, 다르면 `HoldsNeither` |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | 같으면 `HoldsBoth`, 다르면 `HoldsNeither` |
| `HasCapability(tag)` | `proposition_holds`가 각 형태에서 `exposes ∪ requires` 내에 `c.tag() == tag`인 항목이 있는지 검사 | 네 가지 분기 모두(`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | 내장 평가기 없음(`proposition_holds`가 양쪽 형태 모두에서 `false` 반환) | `HoldsNeither` |

Verum 측에서는 `core/architecture/counterfactual.vr`이 상응하는 순수 데이터 태그 및 건전성 헬퍼를 제공하며, 그중 일곱 개가 `crates/verum_kernel/tests/k_arch_v_alignment.rs`의 `pin_counterfactual_helpers_present`에 의해 직접 고정됩니다:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` 또한 이 일곱 개의 고정된 헬퍼와 나란히 `core/architecture/counterfactual.vr`에 정의되어 있습니다.)

## 10. 상호 참조 {#10-cross-references}

- [안티패턴 개요](./anti-patterns/overview.md) — `AP-028 CounterfactualBrittleness`를 포함한 전체 46개 패턴 카탈로그.
- [수반(Adjunctions)](./adjunctions.md) — 가역적 아키텍처 리팩터링(`F ⊣ G`)을 분류하는 동반 분석기.
- [MTAC](./mtac.md) — `CounterfactualPair`, `Decision`, `ArchProposition`을 정의하는 양상-시간(modal-temporal) 어휘.
- [감사 프로토콜](./audit-protocol.md) — 게이트 실행기 및 `verum audit --counterfactual` 통합.
- [검증 → 건전성 게이트](../verification/soundness-gates.md) — 감사 게이트 전반에 걸친 술어 수준의 형식화.
