---
sidebar_position: 1
title: "안티패턴 카탈로그 — 개요"
description: "ATS-V가 다섯 개 밴드(core, ontology, MTAC, CVE 발화 위생, 증명 정직성)에 걸쳐 탐지하는 46가지 표준 아키텍처 결함."
slug: "/ko/docs/architecture-types/anti-patterns"
locale: "ko"
canonicalId: "architecture-types/anti-patterns/overview"
canonicalSha256: "99c69018e900d95e"
---

# 안티패턴 카탈로그 — 개요 {#anti-pattern-catalog-overview}

Verum용 아키텍처 타입 시스템(ATS-V)은 **46가지 아키텍처 결함의 표준
카탈로그**를 유지 관리합니다. 각 결함은 `crates/verum_kernel/src/arch_anti_pattern.rs`에서
검사되는 술어로 등록되어 있으며 `core/architecture/anti_patterns.vr`에
미러링되어 있습니다. 이 페이지는 카탈로그를 색인화하고, 증명 정직성
밴드(`AP-041` .. `AP-046`)를 문서화하며, 밴드별 참조 페이지로 연결합니다.

닫힌 열거형 `AntiPatternCode`가 단일 진실 공급원(single source of truth)이며,
문서는 카탈로그를 직접 따릅니다. 카탈로그는 `verum audit --arch-discharges`를
통해 *열거 가능(enumerable)*하며 *추가 전용(append-only)*입니다. 향후
버전에서는 새 코드를 추가할 수 있지만, 기존 코드는 번호를 다시 매기거나
재사용하지 않습니다.

## `AP-001` 위반 진단 및 수정 {#diagnose-and-fix-ap-001}

`src/fetcher.vr`이 `@arch_module`의 `requires` 목록에 `Capability.Network`를 선언하지 않고 아웃바운드 TCP 연결을 연다고 가정해 보겠습니다:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    requires:   [],
)
module app.fetcher;
```

1. **모듈 검사:** 본문에서 추론된 역량 표면을 작성된 `@arch_module(...)` 핀과 비교하려면 `verum arch query --at src/fetcher.vr --json`을 실행하거나, 컴파일 타임 `ATS-V-AP-NNN` 진단을 방출하려면 `verum check` / `verum build`(`phase_ats_v`)를 실행합니다(`verum arch check src/fetcher.vr`은 본문 역량 추론 없이 `@arch_module(...)` 속성 일관성만 검사합니다).
2. **진단 확인:** 추론된 본문이 `requires`에 없는 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`를 사용하므로 ATS-V가 **`AP-001` (`CapabilityEscalation`)**을 보고합니다.
3. **두 가지 방법 중 하나로 수정:**
   - **역량 인가:** `requires: [...]`에 `Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)`를 추가합니다(네트워크 경계를 넘는 경우 `AP-014`를 방지하기 위해 `preserves: [...]`에 `BoundaryInvariant.AuthenticatedFirst`도 함께 추가).
   - **의도치 않은 호출 제거:** 본문이 `requires: []`와 일치하도록(예: 테스트에서 읽기 전용 모의 컨텍스트 주입) 해당 호출을 제거합니다.
4. **재확인:** `verum arch query --at src/fetcher.vr --json` 및 `verum check`(카탈로그/내장 요소 자체 검사를 위해 `verum audit --arch-discharges` 포함)를 다시 실행하여 위반이 0건인지 확인합니다.

## 1. 다섯 개 밴드 {#1-the-four-bands}

46개 패턴은 `verum_kernel::arch_anti_pattern::AntiPatternBand`에 대응하는
다섯 개 밴드로 나뉩니다.

| 밴드 | 범위 | 관심사 | 페이지 |
|---|---|---|---|
| **역량 / 합성 코어** (`Core`) | AP-001 .. AP-010 | 역량(capability) 규율, 합성 대수, 수명 주기 순서, 기반(foundation) 이탈, 레지스터 혼용, 트랜잭션 / 리소스 경계 걸침, CVE-폐포 완전성 | [classical](./classical.md) |
| **경계 / 수명 주기 / 역량 온톨로지** (`Base`) | AP-011 .. AP-026 | 계층(stratum) 허용성, 경계 불변량, 메시지 선언, 인증, `@deterministic` 규율, 선형 / 아핀 / 연관(relevant) 역량 종류, 영속성 및 시간 제한 계약, 전이적 수명 주기, 선언 대 본문 이탈, 기반-내용 정합성 | [ontology](./articulation.md) |
| **양상-시간 아키텍처 미적분** (`Mtac`) | AP-027 .. AP-032 | 시간적 일관성, 반사실적 취약성, 리팩토링 수반(adjunction), 보편 성질 유일성, 진화 트리거 충족 가능성, 요네다(Yoneda) 관찰자-함자 불변성 | [mtac](./mtac.md) |
| **CVE 발화 위생** (`CveAh`) | AP-033 .. AP-040 | [CVE-아키텍처](../cve/overview.md) 기본 요소를 운용화: 철회된 인용 사용, 성숙 계획 없는 가설, 성숙한 코퍼스 내 해석, 관찰자 사칭, 경계 없는 감사, 암묵적 기질(substrate), 앵커링 과도 확장, 연산자+고정점 없는 자기 참조 | [cve-ah](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040) |
| **증명 정직성 및 보상 해킹 방지** (`ProofHonesty`) | AP-041 .. AP-046 | 증명 정직성 불변량을 운용화: 공허한(vacuous) 계약, 암묵적 `admit`/`sorry` 누수, 단순 `bool` 증거(witness) 필드, 비공허성 증거 누락, 미인증 내장 요소/공리, 의미적 음성 대조군 누락 | [proof-honesty](#proof-honesty-band-ap-041--ap-046) |

`Core` 및 `Base` 밴드는 cog별 Shape와 cog 간 피어(peer) 그래프로부터
결정 가능한 정적 아키텍처 결함을 다룹니다. `Mtac` 밴드는 양상-시간 표면
(비선형 시간 격자, 반사실적 쌍, 리팩토링 수반, 요네다 관찰자)을 다룹니다.
`CveAh` 밴드는 CVE 공개 및 발화 규칙(선언된 `Purpose`, `CognitiveSubstrate`,
`FormalAnchoring`, `SelfReferenceWitness`, 그리고 `[I]` / `[H]` / `[✗]`
수명 주기 위생)을 강제합니다. `ProofHonesty` 밴드는 공허한 명세, 추적되지
않은 인정(admission), 반증 불가능한 검증 주장을 방지합니다.

## 2. 카탈로그 한눈에 보기 {#2-the-catalog-at-a-glance}

| 코드 | 이름 | 밴드 | 트리거 조건 |
|---|---|---|---|
| AP-001 | CapabilityEscalation | core | 본문이 작성된 `requires`에 선언되지 않은 역량을 사용함 |
| AP-002 | CapabilityLeak | core | 선형 / 아핀 역량이 선언된 범위를 넘어 전달됨 |
| AP-003 | DependencyCycle | core | `composes_with` 그래프에 순환(cycle)이 포함됨 |
| AP-004 | TierMixing | core | tier-N cog가 브리지 없이 호환되지 않는 tier-M을 호출함 |
| AP-005 | FoundationDrift | core | 브리지 없이 호환되지 않는 기반을 가진 cog들을 합성함 |
| AP-006 | RegisterMixing | core | 증명 / 해소(discharge)가 금지된 레지스터를 인용함 |
| AP-007 | TxStraddling | core | 아핀 트랜잭션이 범위 지정 없이 `await` 경계를 가로질러 유지됨 |
| AP-008 | ResourceStraddling | core | 선형 리소스(파일 핸들, DB 연결)가 자신의 범위를 넘어 생존함 |
| AP-009 | LifecycleRegression | core | 직접 인용이 엄격히 더 낮은 수명 주기 등급으로 퇴행함 |
| AP-010 | CveIncomplete | core | 엄격 모드 또는 `Lifecycle.Theorem` cog에 CVE-폐포 축이 누락됨 |
| AP-011 | AbsoluteBoundaryAttempt | ontology | cog가 `MsfsStratum.LAbs`를 선언함 (AFN-T α 위반) |
| AP-012 | InvariantViolation | ontology | `preserves`에 선언된 `BoundaryInvariant`가 준수되지 않음 |
| AP-013 | DanglingMessageType | ontology | 모듈 간 메시지 타입이 `messages_in` / `messages_out`에 선언되지 않음 |
| AP-014 | UnauthenticatedCrossing | ontology | `BoundaryInvariant.AuthenticatedFirst`가 없는 네트워크 경계 |
| AP-015 | DeterministicViolation | ontology | `@deterministic` 함수가 비결정적 기본 요소를 호출함 |
| AP-016 | CapabilityDuplication | ontology | 선형(`@quantity(1)`) 역량이 두 번 이상 소비됨 |
| AP-017 | OrphanCapability | ontology | 연관(relevant) 역량이 `requires`에 선언되었으나 전혀 행사되지 않음 |
| AP-018 | MissingHandoff | ontology | `composes_with`의 피어가 `exposes`에 없는 역량을 요구함 |
| AP-019 | FoundationDowngrade | ontology | 브리지 없이 강한 기반이 더 약한 기반으로 하향됨 |
| AP-020 | TimeBoundLeakage | ontology | `Capability.TimeBound`가 선언된 TTL을 초과해 사용됨 |
| AP-021 | PersistenceMismatch | ontology | 비영속(non-durable) 연산에 `Capability.Persist`가 선언됨 |
| AP-022 | CapabilityLaundering | ontology | 다중 홉 권한 상승 체인 (`chain_length >= 2`) |
| AP-023 | FoundationForgery | ontology | 선언된 기반이 인용된 `@framework` 코퍼스와 모순됨 |
| AP-024 | TransitiveLifecycleRegression | ontology | 다중 홉 전이적 인용이 더 낮은 수명 주기 등급에 도달함 |
| AP-025 | DeclarationDrift | ontology | 선언된 `@arch_module` Shape가 추론된 Shape와 괴리됨 (또는 잘못된 형식의 `consumes`) |
| AP-026 | FoundationContentMismatch | ontology | 코드 본문이 브리지 없이 이질적인 기반의 구문을 사용함 |
| AP-027 | TemporalInconsistency | mtac | 샘플링된 시점들 사이에서 기반이 이탈함 |
| AP-028 | CounterfactualBrittleness | mtac | `CounterfactualPair`가 `stability_invariants`를 생략함 |
| AP-029 | MissedAdjoint | mtac | 리팩토링이 그 역 수반(inverse adjoint) 대응물 없이 선언됨 |
| AP-030 | UniversalPropertyViolation | mtac | `uniqueness_witness` 없는 보편 성질 유일성 주장 |
| AP-031 | PhantomEvolution | mtac | 선언된 `ArchEvolution`의 트리거가 비어 있거나 `"never"`임 |
| AP-032 | YonedaInequivalentRefactor | mtac | 리팩토링이 표준 관찰자 사영을 변경하거나 표준 관찰자를 생략함 |
| AP-033 | RetractedCitationUse | cve-ah | 활성 cog가 `[✗]` `Lifecycle.Retracted` 아티팩트를 인용함 |
| AP-034 | HypothesisWithoutMaturationPlan | cve-ah | `@plan(...)`이 없는 `[H]` `Lifecycle.Hypothesis` cog |
| AP-035 | InterpretationInMatureCorpus | cve-ah | 엄격 모드 또는 성숙한 코퍼스 내 `[I]` `Lifecycle.Interpretation` |
| AP-036 | ObserverImpersonation | cve-ah | 관찰자 역할이 연대기(chronicle) 산문의 단언 레지스터와 불일치함 |
| AP-037 | BoundlessAudit | cve-ah | 선언된 `Purpose` 종료 기준이 없는 엄격 모드 cog |
| AP-038 | ImplicitSubstrate | cve-ah | 선언된 `CognitiveSubstrate`가 없는 엄격 `[T]` `Lifecycle.Theorem` cog |
| AP-039 | AnchoringOverextension | cve-ah | 선언된 `FormalAnchoring` 없이 비-CHL 기반 아래에 있는 `[T]` cog |
| AP-040 | SelfReferenceWithoutOperator | cve-ah | 선언된 `SelfReferenceWitness`가 없는 자기 참조적 `Shape` |
| AP-041 | VacuousContract | proof-honesty | 계약, 정리 또는 공리가 공허하거나(`ensures true`), 가정을 그대로 되풀이하거나(`requires == ensures`), 충족 불가능한 전제를 가짐 |
| AP-042 | SilentAdmitLeak | proof-honesty | 증명 불완전성을 기록하지 않고 `admit` / `sorry`를 통해 증명 목표를 닫음 |
| AP-043 | BareBoolWitnessField | proof-honesty | 검사된 커널 증명 항 대신 단순 `Bool` 증거 필드를 사용함 |
| AP-044 | MissingNonVacuityWitness | proof-honesty | 명세 또는 검증 게이트에 비공허성 충족 가능성 증거가 누락됨 |
| AP-045 | UncertifiedBuiltinOrAxiom | proof-honesty | 커널 리플레이 없이 미인증 내장 요소, 내장 함수(intrinsic) 또는 공리를 증명 권위로 주장함 |
| AP-046 | MissingNegativeControl | proof-honesty | 검증 주장 또는 테스트 스위트에 반증 가능성을 입증하는 의미적 음성 대조군이 누락됨 |

## 증명 정직성 및 보상 해킹 방지 밴드 (AP-041 .. AP-046) {#proof-honesty-band-ap-041--ap-046}

`AP-041` .. `AP-046` 패턴은 명세, 증명 항, 검증 게이트 전반에 걸쳐
기계 검증의 정직성을 강제합니다. 여섯 가지 모두 `arch-check` /
`ats_v_phase` 분석 중에 `Error` 심각도로 발생합니다(또한
[증명 정직성 감사](../../verification/proof-honesty.md) 참조).

### AP-041 — VacuousContract {#ap-041}

**심각도:** error · **단계:** arch-check · **밴드:** proof-honesty

**술어.** `DiagnosticContext.vacuous_contracts.is_empty()`. 사후 조건이
자명하게 참(`ensures true`, `x == x`, `x - x == 0`)이거나, 자체 사전 조건을
반복(`requires == ensures`)하거나, 충족 불가능한 사전 조건(`requires false`,
`P && !P`)을 가정하는 계약, 정리 또는 공리를 플래그 지정합니다.

**해결 방법.** 공허한 절을 입력, 사전 상태 및 출력 간의 관계를 규정하는
실질적인 명세로 대체하고, 사전 조건의 충족 가능성을 검증하십시오.

### AP-042 — SilentAdmitLeak {#ap-042}

**심각도:** error · **단계:** arch-check · **밴드:** proof-honesty

**술어.** `DiagnosticContext.silent_admit_leaks.is_empty()`. 검증 결과나
감사 표면에 증명 불완전성을 기록하지 않은 채 `admit` 또는 `sorry`로
증명 의무를 해소한 경우를 플래그 지정합니다.

**해결 방법.** `admit`/`sorry` 없이 증명 본문을 완성하거나, 평가기가
`allow_admits = false`로 실행되어 미완성 목표를 명시적으로 기록하도록
하십시오.

### AP-043 — BareBoolWitnessField {#ap-043}

**심각도:** error · **단계:** arch-check · **밴드:** proof-honesty

**술어.** `DiagnosticContext.bare_bool_witness_fields.is_empty()`. 커널에서
검증된 증명 항 대신 미검사 `Bool` 플래그(예: `has_universal_property: Bool`)를
지닌 증명 또는 범주론적 증거 구조체를 플래그 지정합니다.

**해결 방법.** 단순 불리언 증거 필드를 타입이 부여된 커널 검사 가능
증명 항으로 대체하거나, 모듈을 `verum_kernel::mechanisation_roadmap::MechanisationStatus::SkeletonOnly`로
명시적으로 분류하십시오.

### AP-044 — MissingNonVacuityWitness {#ap-044}

**심각도:** error · **단계:** arch-check · **밴드:** proof-honesty

**술어.** `DiagnosticContext.missing_non_vacuity_witnesses.is_empty()`.
전제가 공동으로 충족 가능함을 보이는 비공허성 증거가 누락된 명세,
사전 조건 또는 검증 게이트를 플래그 지정합니다.

**해결 방법.** 명시된 사전 조건이 최소 하나의 유효한 원소(inhabitant)를
허용함을 보이는 구체적 모델이나 충족 가능성 증거를 제공하십시오.

### AP-045 — UncertifiedBuiltinOrAxiom {#ap-045}

**심각도:** error · **단계:** arch-check · **밴드:** proof-honesty

**술어.** `DiagnosticContext.uncertified_builtins_or_axioms.is_empty()`.
명제에 바인딩된 커널 검증이나 리플레이 없이 증명 권위로 의존하는 내장
요소, 커널 내장 함수(intrinsic) 또는 프레임워크 공리를 플래그 지정합니다.

**해결 방법.** `verum_kernel::verify_full`을 통해 증명 항을 리플레이하거나,
해당 의존성을 `verum_kernel::intrinsic_dispatch::Evidence::Computed`가 아닌
미검증 인용으로 명시적으로 기록하십시오.

### AP-046 — MissingNegativeControl {#ap-046}

**심각도:** error · **단계:** arch-check · **밴드:** proof-honesty

**술어.** `DiagnosticContext.missing_negative_controls.is_empty()`.
유효하지 않거나 공허한 입력이 거부됨을 입증하는 의미적 음성 대조군이
누락된 검증 주장, 안티패턴 검사기 또는 테스트 스위트를 플래그 지정합니다.

**해결 방법.** 검사기가 유효하지 않거나 공허한 입력을 거부함을 단언하는
반증 반례 테스트를 양성 대조군과 짝지어 구성하십시오.

## 3. 안티패턴의 해부학 {#3-the-anatomy-of-an-anti-pattern}

카탈로그의 각 항목은 동일한 구조를 가집니다. 모든 패턴은 정제 수준
술어이며, 모든 진단은 구조화된 반례입니다.

```text
┌─ AP-NNN — name ──────────────────────────────────────────────────┐
│                                                                   │
│  Severity:    error / warning / hint                              │
│  Band:        core | ontology | mtac | cve-ah | proof-honesty     │
│  Phase:       arch-check | post-arch | bundle                     │
│  Stable:      yes (RFC 고정)                                      │
│                                                                   │
│  Predicate:   forall Shape s, DiagnosticContext ctx.              │
│               P(s, ctx) → defect                                  │
│                                                                   │
│  Diagnostic:  [summary + human_message + auto_fix_suggestion]     │
│                                                                   │
│  Remediation: [표준 수정 절차]                                    │
│                                                                   │
│  Probe:       가장 작은 합성 Shape + ctx 반례                     │
│                                                                   │
└───────────────────────────────────────────────────────────────────┘
```

세 가지 속성이 핵심 역할을 수행합니다.

1. **RFC 코드는 안정적입니다.** `ATS-V-AP-001`은 항상
   `CapabilityEscalation`을 식별합니다. 감사 보고서를 소비하는 도구는
   이 코드를 영구 식별자로 신뢰할 수 있습니다.
2. **술어는 공개되어 있습니다.** `check_all_anti_patterns`가 호출하는
   모든 검사는 `verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`에
   등록된 항목에 매핑됩니다.
3. **모든 패턴에는 실행 가능한 프로브(probe)가 있습니다.**
   `verum_kernel::arch_probe`는 각 코드를 위반 반례(양성 대조군) 및
   깨끗한 기본 기준선(음성 대조군)과 짝지어, 검사기가 조용히 제거되거나
   무차별적으로 발동되는 것을 방지합니다.

## 4. 심각도 수준 {#4-severity-levels}

`Severity`는 세 가지 진단 수준을 정의합니다.

- **Error** — 컴파일러/감사 오류로 보고되는 엄격한 위반입니다.
- **Warning** — 컴파일러와 `verum audit`에서 노출되는 비차단(non-blocking)
  진단입니다. 소프트 모드 승격(`strict: false`일 때의 `AP-001`, `AP-034`,
  `AP-039`, `AP-040`) 및 권고 검사(`AP-017`, `AP-021`, `AP-025`, `AP-028`,
  `AP-029`, `AP-031`)에 사용됩니다.
- **Hint** — 우선순위가 낮은 제안을 위해 `Severity`에 정의된 수준입니다
  (`Error | Warning | Hint`).

심각도 선택은 `verum_kernel::arch_anti_pattern`의 각 `check_*` 함수에
인코딩되어 있습니다. 네 가지 검사(`AP-001`, `AP-034`, `AP-039`, `AP-040`)는
`@arch_module(strict: true)`가 설정되면 `Warning`에서 `Error`로 승격됩니다.
`AP-010`(`CveIncomplete`)은
`verum_kernel::arch_anti_pattern::AntiPatternCode::is_unmet_obligation()`을
통해 미이행 의무로 추가 분류됩니다. 일반 컴파일에서는 미지급 증명 부채가
의존 모듈 전체로 연쇄 전파되지 않도록 동일한 안정 코드와 함께 경고로
표시하지만, `verum arch check --strict` 및 `verum audit`에서는 실패 오류로
취급합니다.

## 5. 단계 {#5-phases}

패턴은 세 가지 아키텍처 검사 단계에 걸쳐 트리거됩니다.

- **arch-check** — `phase_ats_v`(`verum_compiler::pipeline::ats_v_phase`,
  각 모듈이 `on_module_parsed`를 통해 파싱된 후 코드 생성/실행 전에 호출됨)
  중에 cog별로 수행됩니다. 코어 역량/CVE 검사, 온톨로지 검사, 로컬
  CVE-AH 검사, 그리고 증명 정직성 검사가 이 단계에서 실행됩니다.
- **post-arch** — cog 간 피어 레지스트리와 전이적 의존성 그래프를
  순회합니다(`AP-003`, `AP-005`, `AP-009`, `AP-012`, `AP-018`, `AP-019`,
  `AP-022`, `AP-023`, `AP-024`, `AP-033`, `AP-036`).
- **bundle** — 감사 시점에 `verum audit --bundle`이 프로젝트 전반의
  양상-시간 입력(`verum_kernel::arch_anti_pattern::DiagnosticContext`
  필드 `temporal_samples`, `counterfactual_pairs`,
  `refactorings_without_adjoint`, `claimed_universal_property`,
  `declared_evolutions`, `yoneda_observer_diff`를 통한 `AP-027` .. `AP-032`)을 실행할 때 수행됩니다.

## 6. 명시적 브리지와 증거(암묵적 억제 없음) {#6-suppressions-and-exceptions}

ATS-V에는 전역 억제 플래그나 `@allow(...)` 탈출구가 없습니다. 아키텍처
결함은 컴파일러와 감사 출력에서 계속 관측 가능한 상태로 유지됩니다.
경계 교차나 구조적 패턴이 의도된 경우, 작성자는 진단을 묵살하는 대신
해당하는 타입 지정 브리지나 증거를 선언합니다.

- **교차 기반 합성** (`AP-005`, `AP-019`, `AP-023`, `AP-026`) —
  `@framework(bridge_corpus, ...)` 또는 `@arch_corpus(foundation_bridges: [...])`를
  통해 브리지를 선언합니다.
- **교차 계층(tier) 호출** (`AP-004`) — `@bridge_tier(from: Tier.X, to: Tier.Y)`를
  선언하거나 `at_tier: Tier.MultiTier([...])`에 허용된 계층을 나열합니다.
- **의도적 자기 참조** (`AP-040`) — `@arch_module(declarations: ShapeDeclarations { ... })`
  내부에 `SelfReferenceWitness`를 제공합니다.
- **점진적 도입** — cog를 준수 상태로 전환하는 동안 `strict: true`를
  생략하여 엄격 승격 검사(`AP-001`, `AP-034`, `AP-039`, `AP-040`)가
  오류 대신 경고를 방출하도록 합니다.

## 7. 카탈로그 확장 {#7-catalog-growth}

카탈로그는 추가 전용(append-only)입니다.

- 새 패턴은 사용되지 않은 다음 RFC 코드(`ATS-V-AP-NNN`)에 추가됩니다.
- 기존 코드는 절대 재사용되지 않으며, 패턴을 제거하거나 사용 중단(deprecate)하려면
  최소 두 번의 마이너 릴리스에 걸친 사용 중단 주기가 필요합니다.
- 코드를 추가할 때는 동일한 변경 사항 내에서 `verum_kernel::arch_anti_pattern::AntiPatternCode`,
  해당 `check_*` 함수, `verum_kernel::arch_probe`의 프로브,
  `core/architecture/anti_patterns.vr`, 그리고 양측 정렬 테스트
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`를 함께 업데이트해야 합니다.

## 8. 감사 게이트 {#8-the-audit-gate}

`verum audit --arch-discharges`는 ATS-V 커널 해소 내장 함수를 디스패치하고,
`verum_kernel::arch_anti_pattern::AntiPatternCode::full_list()`를 열거하며,
`target/audit-reports/arch-discharges.json`을 작성합니다.

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_architectural_type_system",
  "spec": "ats-v spec",
  "load_bearing": true,
  "intrinsics": [
    {
      "intrinsic": "kernel_arch_capability_discipline",
      "description": "Capability discipline (AP-001 + AP-002)",
      "holds": true,
      "reason": "..."
    }
  ],
  "anti_pattern_catalog": {
    "patterns": [
      {
        "code": "ATS-V-AP-001",
        "name": "CapabilityEscalation",
        "docs_url": "https://verum-lang.org/docs/architecture-types/anti-patterns/classical/#ap-001",
        "is_mtac": false,
        "stability": "v1.0"
      }
    ]
  }
}
```

JSON 보고서를 stdout으로 직접 출력하려면 `--format json`을 전달하십시오.
나열된 커널 내장 함수 중 하나라도 디스패치에 실패하면 명령은 0이 아닌
종료 코드로 종료합니다.

## 9. 기본 심각도 한눈에 보기 {#9-default-severity-at-a-glance}

`strict: true` 모드에서 `crates/verum_kernel/src/arch_anti_pattern.rs`에
있는 46개의 `check_*` 함수는 다음과 같이 분류됩니다.

| 심각도 | 개수 | 패턴 |
|---|---|---|
| Error | 40 | `AP-001`..`AP-010` (core), `AP-011`..`AP-016`, `AP-018`..`AP-020`, `AP-022`..`AP-024`, `AP-026` (ontology), `AP-027`, `AP-030`, `AP-032` (mtac), `AP-033`..`AP-040` (cve-ah), `AP-041`..`AP-046` (proof-honesty) |
| Warning | 6 | `AP-017` (`OrphanCapability`), `AP-021` (`PersistenceMismatch`), `AP-025` (`DeclarationDrift`, 단 `Error`를 방출하는 AT-5 잘못된 형식의 `consumes`는 제외), `AP-028` (`CounterfactualBrittleness`), `AP-029` (`MissedAdjoint`), `AP-031` (`PhantomEvolution`) |
| Hint | 0 | `Severity.Hint`가 열거형에 정의되어 있으나, 46개 기본 검사 중 `Hint`를 방출하는 검사는 없음 |

`strict: false`일 때, 네 가지 엄격 모드 오류(`AP-001`, `AP-034`, `AP-039`,
`AP-040`)는 `Warning`으로 완화되며, `AP-010`(`CveIncomplete`)은
`lifecycle`이 `Lifecycle.Theorem(...)`일 때만 (AT-2 폐포 검사를 통해)
발동합니다.

## 10. Verum 측 표면 {#10-verum-side-surface}

46개 패턴 카탈로그는 Verum 측에서 `core.architecture.anti_patterns`의
일급 합 타입으로 노출됩니다.

```verum
public type AntiPatternCode is
    | CapabilityEscalation       // AP-001
    | CapabilityLeak             // AP-002
    // ... 나머지 43개 배리언트
    | MissingNegativeControl;    // AP-046

public fn anti_pattern_code_str(c: AntiPatternCode) -> Text;      // "ATS-V-AP-NNN"
public fn anti_pattern_name(c: AntiPatternCode) -> Text;          // "PascalCase"
public fn anti_pattern_full_roster() -> List<AntiPatternCode>;    // 전체 46개
public fn anti_pattern_roster_size_invariant() -> Bool;           // 고정: == 46
public fn anti_pattern_is_proof_honesty(c: AntiPatternCode) -> Bool;
```

Verum cog는 `anti_pattern_full_roster()`를 순회하여 런타임 순회를 구축할
수 있습니다. 로스터 크기는 `crates/verum_kernel/tests/k_arch_v_alignment.rs`
(`pin_anti_pattern_code_count_canonical`) 및 `verum_kernel::arch_probe`의
실행 가능한 프로브(`every_roster_code_has_a_probe`는 반증할 수 없는 모든
로스터 항목을 거부함)에 의해 고정되어 있습니다.

동반 타입은 다음과 같습니다.

```verum
public type Severity is | Error | Warning | Hint;
public fn severity_tag(s: Severity) -> Text;

public type AntiPatternViolation is {
    code: AntiPatternCode,
    severity: Severity,
    summary: Text,
    human_message: Text,
    auto_fix_suggestion: Maybe<Text>,
};

public type DiagnosticContext is {
    cog_name: Text,
    parent_module: Maybe<Text>,
};

public fn diagnostic_context_default() -> DiagnosticContext;
```

`AntiPatternViolation`은 ATS-V 단계에서 구조화된 컴파일러 진단으로
표면화되는 이중 대상 페이로드(사람이 읽을 수 있는 설명과 기계가 읽을
수 있는 RFC 코드 모두)를 담습니다.

## 11. 구현 상태 {#11-implementation-status}

표준 46개 패턴 로스터의 모든 코드에는 `crates/verum_kernel/src/arch_anti_pattern.rs`에
대응하는 `pub fn check_*` 구현이 존재합니다.

| AP 코드 | 검사 함수 | 밴드 |
|---|---|---|
| AP-001 | `check_capability_escalation` | core |
| AP-002 | `check_capability_leak` | core |
| AP-003 | `check_dependency_cycle` | core |
| AP-004 | `check_tier_mixing` | core |
| AP-005 | `check_foundation_drift` | core |
| AP-006 | `check_register_mixing` | core |
| AP-007 | `check_tx_straddling` | core |
| AP-008 | `check_resource_straddling` | core |
| AP-009 | `check_lifecycle_regression` | core |
| AP-010 | `check_cve_incomplete` | core |
| AP-011 | `check_stratum_admissible` | ontology |
| AP-012 | `check_invariant_violation` | ontology |
| AP-013 | `check_dangling_message_type` | ontology |
| AP-014 | `check_unauthenticated_crossing` | ontology |
| AP-015 | `check_deterministic_violation` | ontology |
| AP-016 | `check_capability_duplication` | ontology |
| AP-017 | `check_orphan_capability` | ontology |
| AP-018 | `check_missing_handoff` | ontology |
| AP-019 | `check_foundation_downgrade` | ontology |
| AP-020 | `check_time_bound_leakage` | ontology |
| AP-021 | `check_persistence_mismatch` | ontology |
| AP-022 | `check_capability_laundering` | ontology |
| AP-023 | `check_foundation_forgery` | ontology |
| AP-024 | `check_transitive_lifecycle_regression` | ontology |
| AP-025 | `check_declaration_drift` | ontology |
| AP-026 | `check_foundation_content_mismatch` | ontology |
| AP-027 | `check_temporal_inconsistency` | mtac |
| AP-028 | `check_counterfactual_brittleness` | mtac |
| AP-029 | `check_missed_adjoint` | mtac |
| AP-030 | `check_universal_property_violation` | mtac |
| AP-031 | `check_phantom_evolution` | mtac |
| AP-032 | `check_yoneda_inequivalent_refactor` | mtac |
| AP-033 | `check_retracted_citation_use` | cve-ah |
| AP-034 | `check_hypothesis_without_maturation_plan` | cve-ah |
| AP-035 | `check_interpretation_in_mature_corpus` | cve-ah |
| AP-036 | `check_observer_impersonation` | cve-ah |
| AP-037 | `check_boundless_audit` | cve-ah |
| AP-038 | `check_implicit_substrate` | cve-ah |
| AP-039 | `check_anchoring_overextension` | cve-ah |
| AP-040 | `check_self_reference_without_operator` | cve-ah |
| AP-041 | `check_vacuous_contract` | proof-honesty |
| AP-042 | `check_silent_admit_leak` | proof-honesty |
| AP-043 | `check_bare_bool_witness_field` | proof-honesty |
| AP-044 | `check_missing_non_vacuity_witness` | proof-honesty |
| AP-045 | `check_uncertified_builtin_or_axiom` | proof-honesty |
| AP-046 | `check_missing_negative_control` | proof-honesty |

모든 검사는 `Option<AntiPatternViolation>`을 반환합니다. `None`은 술어가
성립함(위반 없음)을 의미하고, `Some(v)`는 구조화된 진단을 담습니다.
`check_all_anti_patterns`는 46개 검사기 전체와 4개의 적대적 폐포 검사를
실행하고 위반 사항을 집계합니다. 정렬 테스트
`crates/verum_kernel/tests/k_arch_v_alignment.rs::pin_all_canonical_codes_have_check_function`은
`AntiPatternCode`의 모든 배리언트가 대응하는 `pub fn check_*` 구현을
갖는지 검증합니다.

## 12. 패턴 해소 방식 {#12-how-a-pattern-is-discharged}

`@kernel_discharge("kernel_arch_…")` 인용은 `verum_kernel::arch_probe`에서
해당 패턴의 커널 프로브를 호출합니다. 커널은 라이브 드라이버
`check_all_anti_patterns`에 대해 두 대조군과 함께 패턴의 표준 반례를
실행합니다.

- 위반 반례는 반드시 해당 패턴의 코드로 보고되어야 하므로, 삭제되었거나
  연결되지 않았거나 공허한 검사는 실패합니다(`CheckerSilent`).
- 깨끗한 기준선(빈 `verum_kernel::arch_anti_pattern::DiagnosticContext`를 가진
  `verum_kernel::arch::Shape::default_for_unannotated()`)은 침묵을 유지해야
  하므로, 무차별적인 검사는 실패합니다(`CheckerIndiscriminate`).

따라서 46개 패턴 모두 개별적으로 반증 가능한 진단 프로브입니다. 판정은
*계산된(computed)* 진단 검사를 형식 증명 리플레이와 구별합니다. 증거
종류가 기록되고 감사되는 방식에 대해서는
[증명 정직성](/ko/docs/verification/proof-honesty#evidence-not-just-a-count)을
참조하십시오.

### 적대적 폐포 공리 {#adversarial-closure-axioms}

46개의 선언적 패턴 외에도, `core.architecture.anti_patterns`는 선언적
표면에 대한 알려진 공격 벡터를 닫는 커널-해소 공리를 선언합니다.

- `kernel_arch_capability_ontology_check` (AT-1) — `Capability.CustomCapability(Text)`에
  대한 레지스트리 검증(`core/architecture/types.vr`).
- `kernel_arch_theorem_cve_required` (AT-2) — `Lifecycle.Theorem(...)`은
  `strict` 여부와 무관하게 완전한 CVE-폐포를 요구합니다.
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3) — 요네다 동치성
  판정은 다섯 개의 표준 관찰자 모두를 포괄해야 합니다.
- `kernel_arch_consumes_format_check` (AT-5) — `consumes` 항목은
  `<resource>/<positive_int> <unit>` 형식과 일치해야 합니다.

CVE 발화 위생 밴드(`AP-033` .. `AP-040`)는 개별 해소 엔드포인트를
노출합니다: `kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`, 그리고
`kernel_arch_self_reference_check`.

공격 벡터 분석에 대해서는 [적대적 위협 모델링](../red-team.md)을
참조하십시오.

## 13. 상호 참조 {#13-cross-references}

- [역량 / 합성 코어 (AP-001 .. AP-010)](./classical.md)
- [경계 / 수명 주기 / 역량 온톨로지 + CVE 발화 위생 (AP-011 .. AP-026 + AP-033 .. AP-040)](./articulation.md)
- [양상-시간 안티패턴 (AP-027 .. AP-032)](./mtac.md)
- [전체 패턴 색인 (AP-001 .. AP-046)](./coherence.md)
- [증명 정직성 감사](../../verification/proof-honesty.md) — 구문적 증명
  본문 감사 및 증거 분류.
- [감사 프로토콜](../audit-protocol.md) — 게이트 실행.
- [적대적 위협 모델링](../red-team.md) — 공격 벡터 및 그 폐포 공리.
- [운용화 표면](../operationalisation.md) — 안티패턴 열거 가능 표면을
  포함한 순수 데이터 헬퍼 카탈로그.
- [교차 측 고정 테스트](../cross-side-pin.md) — 46개 패턴 로스터를
  고정하는 커널 ↔ Verum 정렬 규율.
- [세 가지 직교 축](../orthogonality.md) — `AP-001`이 계산 속성 시스템과
  다른 부류의 결함을 포착하는 이유.
