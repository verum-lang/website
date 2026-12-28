---
sidebar_position: 13
title: "감사 프로토콜 — 게이트 실행"
description: "아키텍처 감사 게이트를 실행, 해석 및 아카이빙하는 방법. 번들 집계기, 게이트별 의미론, 그리고 이중 판정 표면."
slug: "/ko/docs/architecture-types/audit-protocol"
locale: "ko"
canonicalId: "architecture-types/audit-protocol"
canonicalSha256: "86cd2fc7fb9e2bee"
---

# 감사 프로토콜 — 게이트 실행 {#audit-protocol-running-the-gates}

ATS-V의 컴파일 타임 장치는 진단을 방출하며, **감사 프로토콜(audit protocol)**은
이러한 진단을 최종 승인(sign-off)에 적합한 아카이브용 보고서로 변환하는
런타임 워크플로입니다. 이 프로토콜은 최상위 **번들 집계기(bundle aggregator)**로
합성되는 소수의 게이트 집합과 단일 CLI 표면(`verum audit ...`)을 중심으로
동작합니다.

이 페이지는 다음을 문서화합니다.

1. 감사 게이트 카탈로그 및 각 게이트가 검증하는 대상.
2. 번들 집계기와 그 증거의 범위.
3. JSON 출력을 읽고, 아카이빙하며, CI에 통합하는 방법.
4. 이중 판정 표면(개발자용 요약 + 감사자용 상세 정보).

## 0. 선언된 Purpose를 통한 종료 {#purpose-termination}

단순한 감사는 내재된 종료 기준이 없습니다. 매 점검마다 개선점이 발견될 수
있으며, 프로토콜은 끝없는 다듬기 작업으로 흘러가게 됩니다.
[CVE — 선언된 Purpose를 통한 감사 종료](./cve/overview.md#purpose-disclosure)에
따르면, 감사는 각 아티팩트의 **선언된 목적(declared purpose)**, 즉 K/V/E
축에 대한 명시적 임곗값과 함께 아티팩트가 구축된 역할에 비추어 종결됩니다.

Verum 측의 `Shape.declarations.purpose: Maybe<Purpose>`가 이 선언을 담습니다.

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "payment.checkout fan-out router",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.TypecheckPlusTests,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.payment.checkout;
```

모든 아티팩트의 구성이 선언된 임곗값을 충족하면 감사는 **완료(complete)**됩니다.
선언된 `Purpose`가 없는 Shape에 대해 엄격 모드를 호출하는 것은 전형적인
[`AP-037 BoundlessAudit`](anti-patterns/articulation.md#ap-037) 레지스터
충돌입니다. 즉, 감사에 종료 기준이 없어 영구적인 비평으로 변질됩니다.

**매 감사 라운드의 네 가지 기능**([CVE — 선언된 Purpose를 통한 감사 종료](./cve/overview.md#purpose-disclosure) 기준):

1. **구분(Differentiating)** — 아티팩트가 어느 축에서는 닫혀 있고 어느
   축에서는 닫혀 있지 않은지 결정합니다.
2. **목표 지향(Goal-directing)** — 관측된 구성을 선언된 임곗값과 비교합니다.
3. **변환(Translating)** — 관측된 결함을 세 가지 조치 중 하나로 변환합니다:
   보충(조치 A), 하향(조치 B), 삭제(조치 C).
4. **종료(Terminating)** — "감사 완료" 또는 "추가 라운드 필요" 판정을
   내립니다.

네 번째 기능이 바로 감사를 영구적 비평과 구별 짓는 요소입니다. 명시적인
종료 기능 없이는 앞선 세 기능이 공회전합니다.

## 1. 감사 게이트 카탈로그 — `verum audit` {#1-the-catalog-of-audit-gates}

`verum audit`은 각 게이트를 플래그 형태로 노출합니다. 게이트 플래그는
상호 배타적인 `if / else if` 체인을 통해 디스패치됩니다(호출당 하나의
게이트만 실행되며, `--format`, `--backend`, `--strict`, `--docker`,
`--no-coord`, `--details`, `--direct-only` 같은 수정자 플래그만
게이트와 함께 조합됩니다). 카탈로그는 게이트를 여덟 개 밴드로 구성합니다.

### 1.1 커널 건전성 밴드 {#1-1-kernel-soundness-band}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--kernel-rules` | 신뢰 기반 추론 규칙 목록 (인용이 포함된 규칙당 한 행) | stdout (`--format plain\|json`) |
| `--kernel-recheck` | 신뢰 기반에 대조해 프로젝트의 모든 정리를 재검사 | stdout (`--format plain\|json`) |
| `--kernel-soundness` | 추상 규칙 인벤토리, 백엔드별 커버리지 및 Lean / Coq 스키마 파일 | `kernel-soundness/` (다중 파일) |
| `--trust-extension-report` | 해소 및 인용 상태별로 모든 커널 규칙을 분류하는 규칙별 스냅샷 | `trust-extension/report.json` |
| `--external-prover-replay` | Lake(Lean 4), `coqc`(Coq/Rocq) 및 Isabelle을 통해 커널 건전성 스키마 카탈로그를 실행; `--backend` 및 `--strict` 지원 | `external-prover-replay.json` |
| `--differential-lean-checker` | 표준 배터리에 대한 인증서별 Rust ↔ Lean `ReferenceChecker` 일치성 검사 | `differential-lean/{battery,agreement}.json` |
| `--kernel-v0-roster` | `kernel_v0` Verum 자체 호스팅 매니페스트 대 파일시스템 | `kernel-v0-roster.json` |
| `--kernel-intrinsics` | 커널 내장 함수 레지스트리 — 모든 `kernel_*` 디스패치 항목 | stdout (`--format plain\|json`) |
| `--kernel-discharged-axioms` | 내장 함수 증거 인벤토리; 구조적 상태 및 0건의 증명 해소 | `kernel-discharged-axioms.json` |
| `--differential-kernel` | 3-슬롯 커널 일치성 (`proof_checker`, `proof_checker_nbe`, `kernel_v0`) | `differential-kernel.json` |
| `--differential-kernel-fuzz` | 커널 레지스트리에 대한 변이 속성 퍼저 | `differential-kernel-fuzz.json` |
| `--reflection-tower` | 정리 리플레이 없이 선언된 풋프린트 및 유한 반영(reflection) 진단 | `reflection-tower.json` |
| `--codegen-attestation` | 패스별 코드 생성 커널-해소 상태 (6개 코드 생성 패스) | `codegen-attestation.json` |

### 1.2 ATS-V (아키텍처 타입) 밴드 {#1-2-ats-v-architectural-types-band}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--arch-discharges` | 46개 패턴 안티패턴 카탈로그 및 20개 ATS-V 커널 내장 함수 | `arch-discharges.json` |
| `--arch-coverage` | 어노테이션 밀도 + 누락된 Shape 보고서 | `arch-coverage.json` |
| `--arch-corpus` | 어노테이션된 cog의 수명 주기(Lifecycle)별 인벤토리 | `arch-corpus.json` |
| `--counterfactual` | Shape 전반에 걸친 비파괴 시나리오 배터리 | `counterfactual.json` |
| `--adjunctions` | 아키텍처 수반(adjunction) 탐지 (4개 표준 쌍) | `adjunctions.json` |
| `--yoneda` | 명세 §20.7에 따른 요네다(Yoneda) 동치성 검사기 | `yoneda.json` |

### 1.3 프레임워크 공리 + 인용 밴드 {#1-3-framework-axiom-citation-band}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--framework-axioms` | 인용 로스터 — 모든 `@framework(name, "...")` 마커 | stdout (`--format plain\|json`) |
| `--framework-conflicts` | 증명이 상호 일관되지 않은 인용 쌍 탐지 | stdout (`--format plain\|json`) |
| `--framework-soundness` | 코퍼스 측 인용 메타데이터 분류기; 참조는 증명을 인증하지 않음 | stdout (`--format plain\|json`) |
| `--foundation-profiles` | cog별 기반 인벤토리 (ZFC / HoTT / Cubical / Cic / MLTT / Eff / Custom) | `foundation-profiles.json` |
| `--accessibility` | `@accessibility(λ)` Diakrisis Axi-4 마커 열거 | stdout (`--format plain\|json`) |
| `--soundness-iou` | 범주별 미해결 규칙 (인정, 미검증 참조, 미지원 연산 및 누락된 모델 판정에 대한 별도 집계 포함) | `soundness-iou.json` |
| `--dependent-theorems <axiom>` | 하위 정리 영향 분석을 위한 apply-graph 워커 | `dependent-theorems-<axiom>.json` |
| `--apply-graph` | 의존성 해석 및 별도로 보고되는 미검증 정리 의무 | `apply-graph.json` |
| `--bridge-discharge` | `verum_kernel::dispatch_intrinsic`을 통한 증명 본문 `apply kernel_*_strict(...)` 호출 지점 리플레이 | `bridge-discharge.json` |
| `--bridge-admits` | 브리지 마커 인정(admit) 및 해당 인용 IOU | stdout (`--format plain\|json`) |

### 1.4 위생 + 일관성 밴드 {#1-4-hygiene-coherence-band}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--hygiene` | 발화 위생 검사: 모든 self-X가 `(Φ, κ, t)`로 인수분해되는지 확인 | stdout (`--format plain\|json`) |
| `--hygiene-strict` | 최상위 자유 함수를 순회하며 인수분해되지 않은 원시 `self` 출현을 거부 (`E_HYGIENE_UNFACTORED_SELF`) | stdout (`--format plain\|json`) |
| `--coord` | cog별 MSFS 좌표 열거 (Foundation × Stratum) | stdout (`--format plain\|json`) |
| `--coord-consistency` | cog 간 MSFS-좌표 일관성 (인용된 좌표의 상한(supremum) 게이트) | stdout (`--format plain\|json`) |
| `--no-coord` | 기본 정리별 좌표(coord) 감사를 건너뛰는 단독 `verum audit`용 수정자 | 단독 `verum audit`용 수정자 |
| `--coherent` | 운용 일관성: α/ε 양방향 인증서 판정 | stdout (`--format plain\|json`) |
| `--epsilon` | ε 측 시행 감사 (Diakrisis 108.T 쌍대성) | stdout (`--format plain\|json`) |
| `--proof-honesty` | 9개 범주에 걸친 구문적 증명 본문 분류 (증명 리플레이 없음); `verum_verification::contract_honesty` (`ARH-001..004`)와 짝을 이룸 | stdout (`--format plain\|json`) |

### 1.5 교차 형식 + 내보내기 밴드 {#1-5-cross-format-export-band}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--round-trip` | 108.T AC/OC 쌍대성 왕복(round-trip) 상태 분류 (`Decidable` / `SemiDecidable` / `Undecidable`) | stdout (`--format plain\|json`) |
| `--cross-format-roundtrip` | `coqc` / `lean`으로 검증되는 정리별 Coq (`.v`) 및 Lean 4 (`.lean`) 방출 (`--docker` 지원) | `cross-format-roundtrip/cross-format-roundtrip.json` |
| `--cross-format` | 필수 외부 백엔드(`Coq`, `Lean4`, `Dedukti`) 전반의 교차 형식 CI 하드 게이트 | stdout (`--format plain\|json`) |
| `--owl2-classify` | 코퍼스용 OWL 2 FS 온톨로지 분류 그래프 | stdout (`--format plain\|json`) |

### 1.6 기계화 및 커버리지 밴드 {#16-roadmap-coverage-band}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--htt-roadmap` | Lurie Higher Topos Theory 기계화 커버리지 (`verum_kernel::mechanisation_roadmap`) | stdout (`--format plain\|json`) |
| `--ar-roadmap` | Adámek–Rosický (1994) 국소 표현 가능 및 접근 가능 범주 기계화 커버리지 | stdout (`--format plain\|json`) |
| `--manifest-coverage` | `Verum.toml` 매니페스트 필드 연결 상태 (`load-bearing` / `partial` / `embedder-load-bearing` / `forward-looking`) | `manifest-coverage.json` |
| `--mls-coverage` | 다중 수준 보안(MLS) 분류 토폴로지 (분류된 함수/매개변수, `@declassify` 경계, 싱크 컨텍스트) | `mls-coverage.json` |
| `--verify-ladder` | cog별 검증 전략 사다리(ladder) 열거 | stdout (`--format plain\|json`) |
| `--ladder-monotonicity` | 검증 사다리의 ν-서수 단조성 검사 | stdout (`--format plain\|json`) |

### 1.7 도구 측 밴드 {#1-7-tooling-side-band}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--proof-term-library` | 표준 증명 항 예제 인벤토리 | `proof-term-library.json` |
| `--signatures` | 교차 형식 왕복 출처 서명 감사 | `signatures.json` |
| `--attribute-registry` | 컴파일러 속성 레지스트리 내보내기 (`name`, `category`, `doc`) | `attribute-registry.json` (`--format json` 사용 시) |
| `--stdlib-layers` | 내장 표준 라이브러리 계층 분류 (`runtime` / `proof` / `meta`) | `stdlib-layers.{md,json}` |
| `--proof-archive` | 내장 VBC 증명 아카이브 정리 영수증 및 무결성 감사 | `proof-archive.{md,json}` |
| `--docker` | `--cross-format-roundtrip`용 컨테이너 백엔드 수정자 (표준 이미지에서 `coqc` / `lean` 실행) | `--cross-format-roundtrip`용 수정자 |

### 1.8 집계기 {#1-8-aggregator}

| 플래그 | 검증 대상 | 출력 |
|------|----------|--------|
| `--bundle` | 실행 및 실행 파일 식별자가 포함된 현재 게이트 실행 진단; 종합 증명 주장은 없음 | `bundle.json` |

실행에 바인딩된 영수증은 입력이 변경되지 않더라도 서로 다른 호출
식별자를 가집니다. 결정론적 의미 결과가 두 실행을 동일한 실행으로
만들지는 않습니다.

## 2. 번들 집계기 {#2-the-bundle-aggregator}

`verum audit --bundle`은 구성된 감사 게이트를 오케스트레이션하고,
새로운 실행 ID와 실행 파일 해시 아래에 실행 결과를 기록합니다. 입력과
호출이 바인딩되지 않은 레거시 보고서 파일은 가져오지 않습니다.
`checks_passed`는 구성된 게이트 실행을 보고하며, `l4_load_bearing`은
false입니다. 번들은 증명 증거가 아니며 저장소의 모든 정리에 대한 암묵적
리플레이도 아닙니다. 정확한 실행 증명 영수증에 대해서는
[네이티브 리플레이](../tooling/native-proof-replay.md)를 참조하십시오.

성공의 의미는 각 게이트마다 고유합니다. 의존성 해석, 메타데이터 일관성,
유한 진단 샘플, 그리고 인증서 리플레이는 서로 다른 질문에 답합니다.
한 게이트의 긍정적 결과가 다른 게이트의 미검증 의무를 해소하지는 않습니다.
`verum_kernel::verdict::VerificationVerdict::StructuralOnly`는 판정 집계 중에 이러한 구분을
유지합니다.

증명 승인(admission) 워크플로에서는 정확한 원시 명제, 명시적 가정,
정교화(elaboration) 영수증 및 네이티브 인증서 결과를 아카이빙하십시오.
녹색 아키텍처 감사 결과나 생성된 스캐폴드의 외부 컴파일 성공이 이러한
아티팩트를 대체할 수는 없습니다.

## 3. 게이트별 의미론 {#3-gate-by-gate-semantics}

### 3.1 `--arch-discharges` — 카탈로그 게이트 {#3-1-arch-discharges-the-catalog-gate}

20개의 ATS-V 커널 해소 내장 함수(기반 8개, 표면 4개, 운용 엔진 4개,
적대적 폐포 내장 함수 4개)를 디스패치하고, [46개 패턴 카탈로그](./anti-patterns/overview.md)(`AP-001`..`AP-046`)의
46개 항목 전체를 안정적인 RFC 코드 및 문서 URL과 함께 열거하여
`target/audit-reports/arch-discharges.json`에 기록합니다. 나열된 내장
함수 중 하나라도 디스패치에 실패하면 게이트는 0이 아닌 종료 코드로
종료됩니다.

cog별 안티패턴 검사는 컴파일 중 `phase_ats_v`에서 실행되며, `--arch-corpus`
하에서 전체 코퍼스에 걸쳐 실행됩니다. ATS-V에는 억제 속성이나 전역 억제
재정의가 **없습니다**. 의도적인 교차는 타입이 지정된 브리지나 증인을 통해
선언됩니다([명시적 브리지와 증인](./anti-patterns/overview.md#6-suppressions-and-exceptions) 참조).

### 3.2 `--counterfactual` — 비파괴 시나리오 배터리 {#3-2-counterfactual-non-destructive-scenario-battery}

반사실적 게이트는 [11개 지표 기준선 `ArchMetric` 집합](./counterfactual.md)과
모든 표준 [`ArchProposition`](./mtac.md)의 곱집합(cross-product)을 다루는
합성 배터리를 실행합니다. 각 배터리 항목은 다음을 묻습니다.

> *이 Shape가 주어졌을 때 기본 요소 하나를 변경해도 불변량이 여전히
> 성립하는가?*

CLI 게이트는 네 가지 `InvariantStatus` 결과 모두(항목 1에서 `HoldsBoth`,
항목 2와 3에서 `HoldsNeither`, 항목 4에서 `HoldsAltOnly`, 항목 5에서
`HoldsBaseOnly`)를 의도적으로 검증하는 고정 5-항목 핀 배터리를 실행하며,
모든 항목이 자신의 `expected_status`와 일치할 때에만(`pin_ok: true`)
통과(`load_bearing: true`)합니다.

출력 JSON에는 각 배터리 항목의 관측된 `InvariantStatus`와 예상
`InvariantStatus`(네 가지 분기: `HoldsBoth` / `HoldsBaseOnly` /
`HoldsAltOnly` / `HoldsNeither`)가 모두 포함되므로, 감사자는 게이트를
다시 실행하지 않고도 네 분기가 모두 유효하게 동작함을 확인할 수 있습니다.

### 3.3 `--differential-kernel` — 3-슬롯 커널 일치성 {#3-3-differential-kernel-two-kernel-agreement}

**3-슬롯** `verum_kernel::kernel_registry::KernelRegistry::default()`
레지스트리를 통해 표준 인증서 배터리를 실행합니다.

1. **`proof_checker`** (알고리즘 A) — 명시적 치환 + WHNF를 사용하는 양방향
   타입 검사(`verum_proof::proof_checker`, `verum_kernel::proof_checker`에서
   재내보내기), LCF 스타일의 신뢰 기반.
2. **`proof_checker_nbe`** (알고리즘 B) — 클로저 + 레벨 인덱싱 인용(quote)을
   사용하는 독립적인 평가에 의한 정규화(`verum_proof::proof_checker_nbe`,
   `verum_kernel::proof_checker_nbe`에서 재내보내기).
3. **`kernel_v0`** (슬롯 C) — 알고리즘 A를 감싸는 부트스트랩 메타데이터
   일관성 래퍼(`verum_kernel::kernel_registry::KernelV0Kernel`)로, 인증서
   수락과 함께 매니페스트 청결성, 유계된 기반 풋프린트 및 엄격 내장 함수
   디스패치를 검사합니다(독립적인 항 검사 구현체는 아님).

인증서별로 게이트는 `verum_kernel::kernel_registry::AgreementVerdict`를
방출합니다.

- `Unanimous` (JSON 태그 `"unanimous_accept"`) — 등록된 모든 커널이
  인증서를 수락함.
- `UnanimousReject` (JSON 태그 `"unanimous_reject"`) — 등록된 모든 커널이
  거부함(의도된 음성 대조군).
- `Disagreement` (JSON 태그 `"disagreement"`) — 커널 간 불일치로,
  `accepting` 및 `rejecting` 커널 이름을 나열함(게이트 실패; 검사기
  분기 버그를 의미함).
- `Incomplete` (JSON 태그 `"incomplete"`) — 검사기가 운용상 완료에
  실패했거나 서로 다른 커널이 2개 미만 실행됨.

일치성은 제공된 인증서에 관한 것입니다. 이는 모든 원시 정리가 정교화되고
검사되었음을 의미하지 않으며, 검사기 자체의 건전성에 대한 증명을 구성하지도
않습니다. 불일치가 발생하면 감사는 실패합니다.

### 3.4 `--differential-kernel-fuzz` — 변이 속성 퍼징 {#3-4-differential-kernel-fuzz-mutation-property-fuzzing}

`--differential-kernel` 위에 계층화됩니다. 표준 인증서 로스터를 가져와
11가지 변이 문법(유니버스 리프트, 부분항 교환, 바인더 재작성, 적용
주입 등)을 적용하고, 모든 변이체를 모든 커널에서 실행합니다. 속성
불변량은 모든 변이체가 커널 간 만장일치 합의를 생성해야 한다는 것입니다.
어떠한 불일치도 커널 버그입니다.

캠페인은 제한되어 있으므로(기본값 500회 반복, 결정론적 xorshift64* 시드)
불일치는 실행 간에 재현 가능합니다.

### 3.5 `--reflection-tower` — 구조적 진단 {#3-5-reflection-tower-structural-diagnostics}

모델의 네 가지 명명된 단계(`Base`, `StableUnderUniverseAscent`,
`BoundedByOneInaccessible`, `AbsoluteBoundaryEmpty`)를 점검합니다. 해당
데이터는 선언된 규칙 풋프린트, 유한 증거 샘플 및 인용으로 구성됩니다.

보고서는 `proof_status: "structural_only"` 및 `load_bearing: false`를
포함합니다. 양수인 단계 및 샘플 개수는 진단으로 계속 제공되며, 두
증명 해소 개수는 모두 0입니다. 명명된 수학적 의무에 대한 어떠한 증명도
리플레이되지 않았기 때문에 명령은 0이 아닌 종료 코드를 반환합니다.

선언된 기수(cardinal) 인덱스를 비교하는 것은 일관성 상한을 확립하지
못합니다. 유한하게 많은 유니버스 인덱스를 검사하는 것은 보편적
안정화를 확립하지 못합니다. 전체 필드 계약에 대해서는
[반영 타워](../verification/reflection-tower.md)를 참조하십시오.

### 3.6 `--codegen-attestation` — 패스별 해소 상태 {#3-6-codegen-attestation-per-pass-discharge-status}

Verum의 코드 생성 파이프라인은 패스의 연쇄(VBC 하강, SSA 구축, 레지스터
할당, 선형 스캔 레지스터 할당, LLVM 방출, 기계어 코드 방출)입니다. 각
패스에는 공개된 건전성 불변량(예: "레지스터 할당은 프로그램 의미론을
보존한다")이 있습니다. 코드 생성 증명 게이트는 패스별로 다음을 보고합니다.

- `Discharged` — 불변량에 Verum 내부의 공개된 증명이 있음.
- `DischargedByFramework` — 등록된 프레임워크 내 인용된 상위 증명
  `(lemma_path, framework, citation)`에 의해 불변량이 해결됨.
- `AdmittedWithIou` — 공개된 외부 문헌(CompCert, Vellvm, CompCertELF 등)과
  일치하는 `core/verify/codegen_soundness/<tag>.vr` 선언을 인용하는,
  이름이 지정되었으나 미해결된 IOU와 함께 불변량이 인정됨.
- `NotYetAttested` — 기록된 증명 없이 코드 리뷰에 의해서만 불변량이 신뢰됨.

`verum_kernel::codegen_attestation::manifest()`의 여섯 개 패스 모두
문헌 인용 및 일치하는 `.vr` 선언과 함께 `AdmittedWithIou`를 지니며,
시뮬레이션 증명이 기계화됨에 따라 개별 항목이 `DischargedByFramework`
또는 `Discharged`로 승격됩니다.

### 3.7 `--framework-axioms` — 인용 로스터 {#3-7-framework-axioms-citation-roster}

공리, 정리 및 보조정리에 붙은 모든 `@framework(name, "citation")` 마커를
순회하고, 프레임워크별로 그룹화하여 구조화된 인벤토리를 방출합니다.
이것이 바로 프로젝트의 외부 신뢰 경계입니다.

인벤토리를 읽는 감사자는 프로젝트의 증명 건전성이 정확히 어떤 외부
코퍼스에 의존하는지 인용별로 열거할 수 있어야 합니다. 기반과 인용의
불일치는 [`AP-023 FoundationForgery`](./anti-patterns/articulation.md#ap-023)(선언된
기반이 인용된 `@framework` 코퍼스와 모순됨) 및
[`AP-026 FoundationContentMismatch`](./anti-patterns/articulation.md#ap-026)(코드
본문이 브리지 없이 외부 기반의 구문을 사용함)에 의해 포착되며,
`--coord-consistency`는 `@framework(...)` 인용이 누락된 검증 정리에
플래그를 지정합니다.

### 3.8 `--kernel-soundness` — 외부 규칙 모델 {#3-8-kernel-soundness-external-rule-models}

`target/audit-reports/kernel-soundness/` 아래에 규칙 모델 파일을 방출합니다.
이러한 모델과 그 가정은 별도로 검토해야 합니다. 외부 보조 도구가 생성된
정의나 공리화를 수락한다고 해서, 그것이 Verum의 구현이나 원시 정리를
충실히 대변한다는 것이 증명되지는 않습니다. 이 감사는 지원되지 않는 외부
정리 내보내기를 거부하는 공개 `verum export` 명령과 구별됩니다.
[증명 내보내기](../verification/proof-export.md)를 참조하십시오.

## 4. JSON 스키마 {#4-json-schema}

스키마 버전은 개별 보고서 유형에 속합니다. 소비자는 모든 감사 명령이
하나의 스키마를 공유한다고 가정하지 말고, 보고서 종류와 지원되는 버전에
따라 분기해야 합니다.

| 보고서 | 버전 | 증명 권위 필드 |
|---|---|---|
| `--proof-honesty` | `3` | 9개 증명 본문 범주에 걸친 구문적 분류 (`crates/verum_cli/src/commands/audit/proof_honesty.rs`); 증명 리플레이 결과 없음. 명세 정직성(`ARH-001` 빈/기본값 `true` 명제, `ARH-002` 공허한 사후 조건/항진 명제, `ARH-003` 가정 반복 `ensures ⊆ requires`, `ARH-004` 모순된 사전 조건)은 깊이 제한 순회(`MAX_ANALYSIS_DEPTH = 256`)를 사용하여 `crates/verum_verification/src/contract_honesty.rs`에서 별도로 강제됨. |
| `--kernel-discharged-axioms` | `3` | `proof_status`, `citation_count`, `discharge_count`, `evidence_breakdown`. |
| `--kernel-soundness` | `2` | `backend_models`가 추상 타이핑-스키마 도출 수를 집계함. `external_replay`는 `not_run`. |
| `--external-prover-replay` | `2` | `execution_passes`, `schema_elaboration_complete`, `axiom_dependencies` 및 `implementation_correspondence`. |
| `--trust-extension-report` | `2` | 규칙 분류, 미해결 인용 및 사유. |
| `--soundness-iou` | `3` | 미해결 규칙의 각 종류별 개별 합계 및 행. |
| `--reflection-tower` | `4` | `proof_status`, `load_bearing`, `structurally_consistent`, 양수 진단 개수 및 별도의 0건 해소 개수. |

apply-graph 보고서는 각 정리에 대해 `dependencies_resolved`를
`proof_status` 및 `unverified_theorems` 합계와 별도로 노출합니다. 알 수
없는 스키마에는 명시적 어댑터가 필요하며, 누락된 증명 상태를 인증
성공으로 조용히 해석하지 마십시오.

내장 함수 보고서에서는 `computed`, `cited` 및 `needs_structural_args`가
증거 출처를 기술합니다. 반영 보고서에서는 `diagnostic_holds`가 관측
사실을 기술하고 `discharges: false`가 그 증명의 한계를 명시합니다.
대시보드와 아카이브에서도 이러한 구분을 유지하십시오.

## 5. CI 통합 {#5-ci-integration}

일반적인 CI 파이프라인은 모든 PR과 main 브랜치의 최신 커밋(tip)에서
`verum audit --bundle`을 실행합니다.

```yaml
# .github/workflows/ats-v-audit.yml
name: ATS-V audit

on: [push, pull_request]

jobs:
  bundle:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Install Verum CLI (workspace crate verum_cli)
        run: cargo install --path crates/verum_cli
      - run: verum audit --bundle
      - uses: actions/upload-artifact@v4
        with:
          name: audit-reports
          path: target/audit-reports/
```

확립할 가치가 있는 두 가지 패턴은 다음과 같습니다.

1. **main 브랜치의 모든 bundle.json을 아카이빙합니다.** `bundle.json`
   파일들은 프로젝트의 *감사 연대기(audit chronicle)* — 즉 모든 리비전
   판정의 시간순 기록을 형성합니다. 감사자는 최신 스냅샷만 보는 것이
   아니라 연대기 전체를 검토합니다.
2. **PR 간 게이트별 판정 차이를 비교합니다.** `arch-discharges`를
   `ok`에서 `violations`로 뒤집는 PR은 위반의 절대 개수보다 훨씬 더
   유익한 정보를 제공합니다. CI는 변화량(delta)을 표면화해야 합니다.

## 6. 이중 판정 표면 {#6-the-dual-verdict-surface}

일반 출력은 간결한 개발자용 요약을 제공하고, JSON은 검토 및 아카이빙을
위한 상세한 관측 결과를 보존합니다. 두 출력 모두 결과의 적용 범위를
유지해야 합니다. 모든 진단 플래그가 긍정적이라는 이유만으로 사용자
인터페이스가 `structural_only`를 검증됨(verified) 배지로 바꾸어서는
안 됩니다.

## 7. "핵심 근거(load-bearing)"의 의미 {#7-what-load-bearing-means}

`load_bearing`은 해당 보고서를 생성한 계약 아래에서 해석해야 합니다.
아키텍처 일관성 검사는 프로젝트 내 모든 정리에 대한 증명이 아닙니다.
성공적인 네이티브 리플레이는 선언된 가정 아래에서 특정 형식 판정을
확립하며, 원시 코드와의 대응성은 원시 코드 수준 인증의 별도 영역입니다.

내장 함수, 반영(reflection) 및 apply-graph 감사는 명명된 수학적 의무에
필요한 증명 항을 수반하지 않습니다. 이들의 구조적 관측 결과는 여전히
유용하지만, 번들 요약이나 인용, 또는 다른 명제에 대한 검사 성공을 통해
증명 권위를 획득할 수는 없습니다.

## 8. 활성 고정(liveness pins) — 감사의 감사 {#8-liveness-pins-the-audit-s-audit}

자연스러운 질문이 뒤따릅니다. *"감사 게이트가 조용히 통과하고 있지 않다는
것을 어떻게 알 수 있는가?"* Verum의 답은 **활성 고정(liveness pins)** —
즉 게이트를 *실패*시키도록 설계된 합성 입력입니다. 모든 게이트는 최소
하나의 활성 고정과 함께 제공됩니다.

- `verum_kernel` 단위 테스트 스위트(`crates/verum_kernel/src/kernel_registry.rs`)는
  실제 커널과 나란히 합성 `AlwaysAcceptKernel`을 고정해 두어,
  `KernelRegistry::verify_all`의 암묵적 수락 퇴행이 발생하면 CI가
  실패하도록 합니다(반면 CLI `--differential-kernel` 게이트는 세 개의 실제
  슬롯인 `proof_checker`, `proof_checker_nbe`, `kernel_v0`만으로
  `KernelRegistry::default()`를 실행합니다).

이러한 음성 대조군은 실행된 사례에서 암묵적 수락과 고장 난 진단을
탐지합니다. 이는 테스트 증거를 강화하지만, 검사기 건전성에 대한 증명을
구성하거나 테스트되지 않은 코퍼스 선언을 인증하지는 않습니다.

## 9. 적대적 진단 내장 함수 {#9-adversarial-diagnostic-intrinsics}

내장 함수 레지스트리에는 ATS-V 선언적 표면에 대한 공격 패턴을 다루는
검사가 포함됩니다. 그 결과는 구조적 진단이지, 어노테이션된 공리 선언에
대한 증명이 아닙니다. 공격 카탈로그는 [적대적 위협 모델링](./red-team.md)을
참조하십시오.

| 내장 함수 | 패턴 | 진단 목적 |
|---|---|---|
| `kernel_arch_capability_ontology_check`            | AT-1   | 모든 `Capability.CustomCapability(tag)`는 ATS-V 단계를 통과하기 전에 해당 `tag`가 등록되어 있어야 합니다. 가짜 고권한 역량 주입을 차단합니다. |
| `kernel_arch_theorem_cve_required`                 | AT-2   | `Lifecycle.Theorem(...)`은 `strict` 플래그와 무관하게 완전한 CVE-폐포를 요구합니다 — Theorem 상태는 의미론적으로 CVE+를 함의합니다. |
| `kernel_arch_yoneda_canonical_roster_complete`     | AT-3   | 요네다 동치성 판정은 `agreements` 목록이 전체 표준 5-로스터를 포괄할 때만 구속력을 가집니다. 단일 관찰자 위조를 차단합니다. |
| `kernel_arch_consumes_format_check`                | AT-5   | `consumes` 필드 항목은 `<resource>/<positive_int> <unit>` 형식과 일치해야 합니다. 형식 위반은 AP-025 DeclarationDrift로 표면화됩니다. |

AT-4(`composes_with` 해석에서의 합성 경로 순회)는 모듈 로더에 위임되며,
완전성을 위해 [적대적 위협 모델링](./red-team.md)에 문서화되어 있습니다.

이러한 이름들에는 Verum 선언과 대응하는 `dispatch_intrinsic` 분기가
있습니다. `crates/verum_kernel/tests/k_arch_v_alignment.rs`를 포함한
양측 정렬 검사는 이들 레지스트리 간의 이탈을 탐지할 수 있습니다. 정렬이
어노테이션된 정리에 대한 증명을 공급하지는 않으며, 그 명제, 전제 및
증명 항은 여전히 실제 검증을 필요로 합니다.

## 10. 전이적 피어 해석 계층 {#10-the-transitive-peer-resolution-layer}

대부분의 ATS-V 검사는 *로컬(local)*입니다 — 단일 cog의 선언된 Shape를
자체 본문과 대조해 점검합니다. 두 가지 검사인 AP-019 `FoundationDowngrade`와
AP-024 `TransitiveLifecycleRegression`은 *cog 간(cross-cog)* 수준에서
동작합니다. 둘 다 `composes_with` 그래프를 순회하지만, 순회 방식은 두
가지 면에서 로컬 검사와 다르게 동작합니다.

1. **그래프는 점진적으로 구축됩니다.** 각 cog의 파싱된 `@arch_module(...)`
   Shape는 컴파일될 때 등록되어 세션 범위의 피어 레지스트리를 구축합니다.
   해석기가 실행될 때 등록되지 않은 피어는 조용히 건너뜁니다(거짓 양성
   없음). 단일 패스 아키텍처가 유지됩니다.
2. **순회는 깊이를 인식합니다.** 직접적인 1-홉 이탈은 이미 표준 피어
   해석 검사에서 포착됩니다. 전이적 계층은 *더 깊이* — 깊이 `≥ 2`만 —
   순회하므로 엄격히 구별되는 진단 클래스를 생성합니다.

### 10.1 전이적 워커(transitive walker) {#10-1-the-transitive-walker}

깊이 우선 워커는 시작 cog에서 피어 그래프를 순회하며, 순환 방지와 **32**홉의
깊이 퓨즈(관측된 모든 실제 그래프에 충분함)를 적용해 도달 가능한 모든
cog를 방문합니다. 각 방문은 순회된 `path`, 방문한 cog의 `shape`, 그리고
현재 `depth`를 수반하며, 호출자는 `depth ≥ 2`로 필터링하여 전이적 클래스를
격리합니다.

두 가지 정책 어댑터가 이 워커를 사용합니다.

- `resolve_transitive_lifecycle_regressions` — 시작 cog의 수명 주기 등급보다
  `Lifecycle.rank()`가 엄격히 **작은**(`Theorem(6) > ... > Retracted(0)`)
  도달 가능한 모든 피어를 보고하며,
  `(intermediate, terminal, regressed_lifecycle)` 튜플을 표면화합니다.
- `resolve_transitive_foundation_downgrades` — 시작 cog의 기반과
  서로 다르고 상호 포섭되지 않는 `foundation`을 가진 도달 가능한 모든
  피어를 보고하며, `(peer, peer_foundation, self_foundation)` 튜플을
  표면화합니다.

두 어댑터 모두 피어 레지스트리 스냅샷에 대한 *순수 함수*이며, 재실행
가능하고 결정론적이며 멱등(idempotent)합니다.

### 10.2 감사 파이프라인에 연결하기 {#10-2-wiring-into-the-audit-pipeline}

각 cog의 ATS-V 단계는 세션 피어 레지스트리에 대해 두 어댑터를 호출하여
두 개의 새로운 진단 컨텍스트 필드를 채웁니다. 그러면 일반 AP-019 및
AP-024 방출기가 직접 에지 발견 사항과 함께 이를 소비하므로, 단일 cog의
감사 보고서에 즉각적 위반과 전이적 위반이 모두 포함됩니다.

(사용 가능한 피어 레지스트리가 없을 때 사용되는) 어트리뷰트별 빠른
경로는 이 필드들을 비워 둡니다. cog 간 주장은 해석 전에 피어 그래프의
스냅샷을 찍는 레지스트리 인식 진입점에서만 지원됩니다.

### 10.3 계층 검증하기 {#10-3-verifying-the-layer}

양측 고정 스위트에는 이 계층 전용 고정 항목이 네 개 포함되어 있습니다.
전체 계약은
[양측 고정 테스트 §7](./cross-side-pin#7-transitive-peer-walker-pins)을
참조하십시오.

참고로 `verum audit --arch-discharges`는 cog별 그래프를 순회하지 않고
20개의 정적 `arch_intrinsics`를 디스패치하고 `AntiPatternCode::full_list()`를
열거합니다. 전이적 수명 주기 및 기반 해석은 세션 인식 컴파일 패스(`phase_ats_v`)
중에 `verum_kernel::arch_transitive`를 통해 실행되며,
`verum audit --arch-corpus`는 파싱된 코퍼스 전반에 걸친 cog별 위반
요약(`{"code", "name", "summary"}`)을 보고합니다.

### 10.4 워커 재사용하기 {#10-4-reusing-the-walker}

깊이 인식 순회가 필요한 cog 간 안티패턴은 이 워커를 공유하여 감사
카탈로그 전반에서 순환 방지와 32홉 깊이 제한을 일관되게 유지할 수
있습니다.

- AP-018 `MissingHandoff` — `exposes`에서 누락된 필수 피어 역량을 찾기 위해
  직접 에지를 점검합니다. 중간 cog를 거치는 전이적 역량 전달은 해당 직접
  에지 검사의 범위 밖입니다.
- AP-022 `CapabilityLaundering` — 전이적 피어 워커를 공유하는 대신 권한
  체인에 대해 자체 다중 홉 순회를 수행합니다.

*첫 번째* 위반만 필요한 어댑터는 순회를 조기 종료(short-circuit)할 수
있으며, 이는 팬아웃이 높은 피어 그래프에 유용한 최적화입니다.

## 11. 상호 참조 {#11-cross-references}

- [안티패턴 개요](./anti-patterns/overview.md) — `--arch-discharges` 게이트가
  소비하는 46개 패턴 카탈로그.
- [적대적 위협 모델링](./red-team.md) — AT-1..AT-10 공격 벡터와 그 폐포에
  대한 상세 설명.
- [양측 고정 테스트](./cross-side-pin.md) — 해소 카탈로그의 이탈을 방지하는
  커널 ↔ Verum 정렬 규율.
- [운용화 표면](./operationalisation.md) — 감사 보고서가 인용하는 순수
  데이터 헬퍼.
- [반사실적 추론](./counterfactual.md) — `--counterfactual` 게이트의 기반 엔진.
- [수반(Adjunctions)](./adjunctions.md) — `--adjunctions` 게이트용 인식기.
- [검증 → 건전성 게이트](../verification/soundness-gates.md) — 모든 게이트의
  술어 수준 형식화.
- [검증 → 신뢰 커널](../verification/trusted-kernel.md) — kernel-recheck 및
  differential-kernel 게이트가 검증 기준으로 삼는 신뢰 기반.
- [도구 → CLI](../tooling/cli.md) — 전체 `verum audit` CLI 표면.
