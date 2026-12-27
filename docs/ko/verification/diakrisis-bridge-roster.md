---
sidebar_position: 7
title: "Diakrisis 브리지 목록"
description: "신뢰 경계 표면 — 프리프린트 의존 타입 이론 결과를 Verum 커널에 노출하는 명시적이고 명명된 admit."
locale: "ko"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/ko/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis 브리지 목록 {#diakrisis-bridge-roster}

**Diakrisis 브리지** 메커니즘은 Verum 커널 내의 프리프린트 의존성을 증명
본문에 조용히 숨기지 않고 **커널 표면에 명시적으로** 드러냅니다. 각 브리지
admit은 특정 Diakrisis 결과(절 + 정리 번호)를 명명하고
[`BridgeAudit`](#bridgeaudit-api) 감사 추적을 통해 표면화됩니다.

## 빠른 시작 {#quick-start}

각 브리지 식별자를 해소 판정과 짝짓는 브리지 목록 레코드를 모델링합니다:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## 왜 브리지인가 {#why-bridges}

증명 커널이 결정 가능 단편(decidable fragment) 밖의 타입 이론적 의무를
만났을 때, **거부**(증명 실패)와 **묵시적 허용(silently admit)**(암묵적
가정으로 목표 해소) 사이의 이분법적 선택은 감사 가능한 증명 보조기에
적합하지 않습니다.

명명된 브리지 admit은 세 번째 선택지를 제공합니다. 커널은 **어느**
Diakrisis 결과가 허용되었는지 기록하고, 알고리즘적 결정 가능성 체계를
분류하며, 구조화된 감사 추적을 생성하고, `verum audit --bridge-admits`를
통해 하위 감사자에게 해당 의존성을 표면화합니다.

## 전체 목록 {#roster}

`verum_kernel::diakrisis_bridge::BridgeId`에 있는 브리지 admit의 전체
목록은 Diakrisis §16 결정 가능성 삼분법(`DecidableOnDConv`,
`UndecidableRequiresWitness`, `ConditionalAxiom`)을 따릅니다.

| `BridgeId` | 감사 문자열 | 결정 가능성 체계 | Diakrisis 결과 | 커널 소비자 |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | 정리 16.5 & 16.10(`D_conv` 위의 모달 재작성 합류성) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | 정리 16.5 & 16.10(`D_conv`로 게이트된 몫 정규 대표원) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | 정리 16.7(일반 `~_gauge` 비결정성) + 정리 16.6(`Σ₁` 증거 검사) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | 정리 14.3(응집 삼중 수반 `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | 명제 5.1 [C] / MSFS `(O-AC2)` / 공리 A-3(`σ_α / π_α` `τ`-증거) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | 보조정리 131.L4(`κ_2` 너머의 확장 Drake 반사) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — 모달 재작성의 합류성 {#diakrisis-16-10-confluence-of-modal-rewrite}

**진술** (프리프린트, 의역): 모달 연산자 `Box`, `Diamond`, `Shape`, `Flat`,
`Sharp`(응집 모달리티)에 대한 재작성 시스템은 수렴 단편 `D_conv` 위에서
합류적(confluent)이며 정규화 가능합니다(정의 16.3a, 정리 16.5 & 16.10).
`D_conv` 내에서 모달을 포함하는 항의 서로 다른 두 축약은 공통의 후속
축약 항에서 만납니다.

**프리프린트 의존 이유**: 증명이 `Box`/`Diamond` 필연화와 응집 삼중 수반
`(∫ ⊣ ♭ ⊣ ♯)` 간의 상호작용에 의존하며, 이에 대한 커널 내부의 구조적
공통 축약 항 계산 알고리즘이 아직 없습니다. Diakrisis 프리프린트에 증명이
수록되어 있으며, 구조적 알고리즘이 외부에 남아 있는 동안 커널은 명시적인
브리지 admit을 기록합니다.

**호출 위치**: `verum_kernel::round_trip::canonical_form` — 반복 예산
(`CANONICALIZE_ITERATION_BUDGET = 64`)이 소진되면
`admit_confluence_of_modal_rewrite`가
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`)를 기록합니다.

**승격 경로**: `admit_confluence_of_modal_rewrite` 본문을 구조적 공통 축약 항
계산으로 대체하면, 이전에 admit되었던 호출 지점이 `audit = {diakrisis-16.10}`에서
`audit = {}`로 전환되어 신뢰 경계가 단조롭게 축소됩니다.

### Diakrisis 16.10 (`D_conv`) — 몫 타입 정규 대표원 {#diakrisis-16-10-dconv-quotient-canonical-representative}

**진술**: **수렴 단편 `D_conv`로 엄격하게 게이트된** `Quotient(base, equiv)`의
결정 가능한 정규 대표원 선택(정의 16.3a, 정리 16.5 & 16.10).

**중요한 경계**: 이 브리지는 정리 16.7을 인용해서는 **안 됩니다**. 정리 16.7은
그 정반대 — 유한 공리화된 이론에서조차 일반 `~_gauge` 동치가 알고리즘적으로
결정 불가능함(Novikov–Boone / Adian–Rabin을 통해) — 을 증명합니다. 일반
유한 공리화 및 재귀 열거 표현은 `BridgeAudit`을 변경하지 않고
`QuotientSelectionError::UndecidableOutsideDConv`와 함께 거부됩니다.

**사전 조건 (`ConvergentFragmentCert`)**: `check_d_conv_membership`과
`admit_quotient_canonical_representative`는 `diakrisis-16.10-dconv`를
기록하기 전에 정의 16.3a의 세 가지 요구사항을 모두 검증합니다.

1. `presentation`이 `EquationalPresentation::GroundCongruenceClosure`이거나
   인증된 `EquationalPresentation::ConvergentTrs`(방향이 지정된 규칙, 비어
   있지 않은 합류성 인증서, 정초 종료 측도)여야 합니다 —
   `GeneralFinitelyAxiomatized` 또는 `RecursivelyEnumerable`은 절대 허용되지
   않습니다.
2. `finite_skeleton_objects`가 `Syn_fin(α)`에 대한 비어 있지 않은 유한 객체
   골격이어야 합니다.
3. `gauge_orbit_bound`가 `|Orb_D(α)|`에 대한 양의 유한 상한이어야 합니다.

**호출 위치**: `admit_quotient_canonical_representative` 및
`QuotientSelectionGate::ConvergentDConv` 아래의 통합 진입점
`select_quotient_representative`.

### Diakrisis 16.7 / 16.6 — 일반 게이지 동치성 증거 {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**진술**: `D_conv` 밖에서 일반 `~_gauge` 동치는 알고리즘적으로 결정
불가능하며(정리 16.7), 명시적인 유한 동치 인증서의 검증을 통해 기껏해야
`Σ₁` 반결정 가능(semi-decidable)합니다(정리 16.6).

**검증 (`GaugeEquivalenceWitness`)**: `D_conv` 밖의 호출자는 끝점 `(lhs, rhs)`,
비어 있지 않은 `forward_morphism` / `inverse_morphism`, 그리고 가역 2-셀
증거 `left_round_trip_cell` / `right_round_trip_cell`을 담은
`GaugeEquivalenceWitness`를 제공해야 합니다(`BridgeAudit`을 변경하지 않고
`QuotientSelectionError::InvalidGaugeWitness`를 통해 증명되지 않은
`CoreTerm::PathTy` 형성 및 일치하지 않는 `Refl(_)` 끝점을 거부함).

**호출 위치**: `admit_general_gauge_equivalence_with_witness` 및
`QuotientSelectionGate::ExplicitGaugeWitness` 아래의
`select_quotient_representative`에서 `BridgeId::GeneralGaugeEquivalenceWitness`
(`diakrisis-16.7-witness`)를 기록합니다.

### Diakrisis 14.3 — 응집 수반 함자 단위/여단위 {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**진술**: `(∫ ⊣ ♭ ⊣ ♯)` 응집 수반 삼중쌍에 대한 단위/여단위 자연성.

**프리프린트 의존 이유**: 적절한 수반 측에서 `Flat(Sharp(x))` 및
`Sharp(Flat(x))` 축약에 필요합니다. Diakrisis 14.3에 증명이 수록되어
있습니다.

**호출 위치**: `admit_cohesive_adjunction_unit_counit`(`canonical_form`에는
연결되지 않음; 응집 수반 재작성을 위해 예약됨).

### Diakrisis A-3 — K-Eps-Mu τ-증거 {#diakrisis-a-3-k-eps-mu-τ-witness}

**진술**: `K-Eps-Mu` 자연성 규칙(명제 5.1 [C] / MSFS `(O-AC2)` / 공리 A-3)을
위한 `σ_α / π_α` `τ`-증거 구성. 구체적으로, 2-함자 `M`과 분절(articulation)
`α`가 주어졌을 때 자연 동치 `τ : ε ∘ M ≃ A ∘ ε`을 구성합니다.

**프리프린트 의존 이유**: 이 증거는 공리 A-3을 통한 `Perform_{ε_math}`
자연성과 결합된 `Code_S` 사상입니다. 프리프린트에 전체 구성이 담겨 있으며,
커널 내 기계화는 대기 중입니다.

**호출 위치**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`은
결정 가능한 구조적 게이트가 수락한 후 항등이 아닌 정규 자연성 사각형에 대해
`EpsMuTauWitness` (`diakrisis-A-3`)를 기록합니다.

**결정 가능 게이트 범위**: 깊이 보존, 자유 변수 보존 및 β-정규화 불변성
게이트는 결정 가능하며 브리지를 호출하지 않습니다 — 이들은 핵심 결정 가능
단편과 `K-Adj-Unit/Counit` 항등 하위 사례를 다룹니다.

### Diakrisis 131.L4 — 확장 Drake 반사 {#diakrisis-131-l4-extended-drake-reflection}

**진술**: 정리 134.T의 빡빡한 `κ_2` 상한을 넘어 임의의 도달 불가능 계층
`n ≥ 3`에서의 `κ_n → κ_n` Drake 반사.

**프리프린트 의존 이유**: 정리 134.T는 `(∞,2)`-스택 모델에 `κ_2` 우주로
충분함을 확립합니다. 보조정리 131.L4는 커널에 아직 기계화되지 않은 다단계
상승 논증을 통해 Drake 반사 폐쇄를 더 높은 `κ`-타워 계층으로 확장합니다.

**호출 위치**: `verum_kernel::universe_ascent::check_universe_ascent_v2`는
`n ≥ 3`인 `KappaN(n)`을 포함하거나 `t > s + 1`인 다단계 도약 `κ_s → κ_t`를
포함하는 모든 상승에 대해 이를 허용합니다.

## BridgeAudit API {#bridgeaudit-api}

감사 추적은 `verum_kernel::diakrisis_bridge::BridgeAudit`입니다. API 표면은
다음과 같습니다.

`BridgeAudit`은 다음 연산을 제공하는 불투명(opaque) 감사 수집기입니다.

| 연산            | 효과 |
|-----------------|------|
| `new()`         | 빈 감사 추적을 생성합니다. |
| `record(bridge, context)` | `context`에서 `bridge`가 admit되었음을 기록합니다. `(bridge, context)` 쌍에 대해 멱등입니다. |
| `admits()`      | 기록된 `BridgeAdmit` 항목을 삽입 순서대로 반환합니다. |
| `is_decidable()`| 감사 추적이 비어 있을 때만(기록된 브리지 admit이 없을 때) `true`를 반환합니다. |
| `bridges()`     | 이 감사 추적에 기록된 정렬되고 중복 제거된 `as_audit_str()` 식별자를 반환합니다. |

**멱등성 불변식**: `record(bridge, ctx)`는 `(bridge, context)` 쌍에 대해
멱등입니다. 동일한 호출 지점에서 호출된 동일한 브리지는 한 번만 기록됩니다.

**결정 가능성 불변식**: `audit.is_decidable() == audit.admits().is_empty()`.
결정 가능 단편 내에서 완료된 실행은 감사 추적을 비어 있는 상태로 남깁니다.

## 엄격 강함 불변식 {#strict-stronger-invariant}

모든 브리지 확장 검사기는 핵심 결정 가능 단편보다 **엄격하게 더 강합니다**.

> 핵심 결정 가능 검사기가 수락한 모든 쌍 `p`에 대해, `p`는 빈 감사
> (`audit.is_decidable() == true`)와 함께 브리지 확장 검사기에서도
> 수락됩니다.

브리지 admit을 필요로 하는 쌍은 **비어 있지 않은 감사 추적**을 생성합니다.
브리지가 커널 내 구조적 알고리즘으로 대체됨에 따라 신뢰 경계는 단조롭게
축소됩니다.

## 감사자 워크플로 {#auditor-workflow}

외부 감사자는 `verum audit --bridge-admits`(스키마 버전 1 JSON)를 사용하여
코퍼스에서 브리지 admit에 의존하는 모든 정리를 열거합니다. 깨끗한 실행
결과는 다음과 같이 보고됩니다.

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

비어 있지 않은 발자취(footprint):

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## 외부 증명 내보내기 경계 {#foreign-proof-export-boundary}

`verum export`는 현재 정확한 명세 보존 프로젝트 변환이 아직 활성화되지 않았으므로
출력 파일을 생성하거나 수정하기 전에 외부 증명 대상(`lean`, `coq`, `agda`,
`dedukti`, `metamath`)을 **거부**합니다(종료 코드 `106`). 승인 요구 사항과
현재 활성화된 대상(`typed-ir` 및 `owl2-fs`)은 [증명 내보내기](proof-export.md)를
참고하십시오.

내부 `verum_codegen::proof_export` 렌더링 구성 요소 안에서는 브리지 admit이
숨겨진 도출이 아니라 명시적인 대상 수준 가정으로 표현됩니다.

| 대상 렌더러 | 브리지 admit 표현 |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (본문 없는 심볼) |
| Metamath | 해당 레이블의 `$a` 공리 문장 |

외부 증명 내보내기가 완전한 명세 보존과 대상 검사기 리플레이를 충족할 때까지는
`verum audit --bridge-admits`가 브리지 가정에 대한 권위 있는 감사 추적입니다.

## 브리지를 구조적 알고리즘으로 승격하기 {#v3-promotion-roadmap}

Diakrisis 브리지가 기계화 가능해지면, 이를 커널 내 알고리즘으로 승격하는
것은 국소적인 변경으로 끝납니다.

1. `admit_<bridge>`의 본문을 구조적 알고리즘으로 대체합니다.
2. `BridgeAudit` 장치는 변경되지 않습니다 — 이전에 admit을 기록하던 모든
   호출 지점이 `audit.record`를 호출하지 않고 완료됩니다.
3. `verum audit --bridge-admits` 순회기는 해소된 브리지에 대해 `0`을
   보고합니다.
4. 하위 감사 추적과 향후의 모든 외부 증명 내보내기 도구는 더 이상 해당 규칙에
   대한 브리지 가정을 포함하지 않습니다.

신뢰 경계는 단조롭게 축소됩니다.

## 감사 보고서 {#audit-reports}

브리지 admit 감사는 `--format json`과 함께 호출될 때 표준 출력으로
기계 파싱 가능한 JSON(`schema_version: 1`)을 방출합니다(`audit-reports/bridge-admits.json`
등의 파일로 리디렉션 가능). 예시:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

CI에서 활용하기:

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Compare against baseline; fail if any bridge count increased.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## 참고 {#see-also}

- [신뢰 커널](trusted-kernel.md) — 핵심 K-규칙 레퍼런스
- [증명 정직성](proof-honesty.md) — 코퍼스 전체 정리 본문 감사
- [증명 내보내기](proof-export.md) — 활성화된 내보내기 대상, 외부 증명 대상 거부 및 인증서 경계
- [프레임워크 공리](framework-axioms.md) — `@framework(name, "citation")` 출처 표기
