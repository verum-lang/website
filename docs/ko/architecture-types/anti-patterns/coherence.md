---
sidebar_position: 4
title: "안티패턴 카탈로그 — 전체 패턴 색인"
description: "ATS-V 안티패턴 카탈로그의 5개 밴드(코어, 온톨로지, MTAC, CVE 서술 위생, 증명 정직성) 전반에 걸친 전체 AP-001..AP-046 패턴-페이지 색인."
slug: "/ko/docs/architecture-types/anti-patterns/coherence"
locale: "ko"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# 안티패턴 카탈로그 — 전체 패턴 색인 {#anti-pattern-catalog-full-pattern-index}

ATS-V 안티패턴 카탈로그는 `verum_kernel::arch_anti_pattern::AntiPatternBand` 및 `core.architecture.anti_patterns.AntiPatternCode`에 맞춰 5개 밴드로 구성된 **46개의 정규 패턴**을 정의합니다:

1. **권한 / 합성 코어** (`AP-001` .. `AP-010`) —
   [classical](./classical.md)을 참고하십시오.
2. **경계 / 생명주기 / 권한 온톨로지** (`AP-011` .. `AP-026`) —
   [articulation](./articulation.md)을 참고하십시오.
3. **양상-시간 아키텍처 미적분** (`AP-027` .. `AP-032`) —
   [mtac](./mtac.md)을 참고하십시오.
4. **CVE 서술 위생** (`AP-033` .. `AP-040`) —
   [articulation (CVE-AH 밴드)](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)를 참고하십시오.
5. **증명 정직성 및 보상 해킹 방지** (`AP-041` .. `AP-046`) —
   [overview (증명 정직성 밴드)](./overview.md#proof-honesty-band-ap-041--ap-046)를 참고하십시오.

이 페이지는 정규 카탈로그의 모든 `ATS-V-AP-NNN` 코드를 다루는 단일 패턴-앵커 색인을 제공합니다.

## 1. 전체 카탈로그 색인 {#1-full-catalog-index}

아래의 모든 `AP-NNN` 코드는 해당 명세 항목으로 직접 연결됩니다.

### 1.1 권한 / 합성 코어 (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

페이지: [classical.md](./classical.md)

| 코드 | 패턴 | 앵커 |
|---|---|---|
| AP-001 | CapabilityEscalation          | [#ap-001](./classical.md#ap-001) |
| AP-002 | CapabilityLeak                | [#ap-002](./classical.md#ap-002) |
| AP-003 | DependencyCycle               | [#ap-003](./classical.md#ap-003) |
| AP-004 | TierMixing                    | [#ap-004](./classical.md#ap-004) |
| AP-005 | FoundationDrift               | [#ap-005](./classical.md#ap-005) |
| AP-006 | RegisterMixing                | [#ap-006](./classical.md#ap-006) |
| AP-007 | TxStraddling                  | [#ap-007](./classical.md#ap-007) |
| AP-008 | ResourceStraddling            | [#ap-008](./classical.md#ap-008) |
| AP-009 | LifecycleRegression           | [#ap-009](./classical.md#ap-009) |
| AP-010 | CveIncomplete                 | [#ap-010](./classical.md#ap-010) |

### 1.2 경계 / 생명주기 / 권한 온톨로지 (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

페이지: [articulation.md](./articulation.md)

| 코드 | 패턴 | 앵커 |
|---|---|---|
| AP-011 | AbsoluteBoundaryAttempt       | [#ap-011](./articulation.md#ap-011) |
| AP-012 | InvariantViolation            | [#ap-012](./articulation.md#ap-012) |
| AP-013 | DanglingMessageType           | [#ap-013](./articulation.md#ap-013) |
| AP-014 | UnauthenticatedCrossing       | [#ap-014](./articulation.md#ap-014) |
| AP-015 | DeterministicViolation        | [#ap-015](./articulation.md#ap-015) |
| AP-016 | CapabilityDuplication         | [#ap-016](./articulation.md#ap-016) |
| AP-017 | OrphanCapability              | [#ap-017](./articulation.md#ap-017) |
| AP-018 | MissingHandoff                | [#ap-018](./articulation.md#ap-018) |
| AP-019 | FoundationDowngrade           | [#ap-019](./articulation.md#ap-019) |
| AP-020 | TimeBoundLeakage              | [#ap-020](./articulation.md#ap-020) |
| AP-021 | PersistenceMismatch           | [#ap-021](./articulation.md#ap-021) |
| AP-022 | CapabilityLaundering          | [#ap-022](./articulation.md#ap-022) |
| AP-023 | FoundationForgery             | [#ap-023](./articulation.md#ap-023) |
| AP-024 | TransitiveLifecycleRegression | [#ap-024](./articulation.md#ap-024) |
| AP-025 | DeclarationDrift              | [#ap-025](./articulation.md#ap-025) |
| AP-026 | FoundationContentMismatch     | [#ap-026](./articulation.md#ap-026) |

### 1.3 양상-시간 아키텍처 미적분 (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

페이지: [mtac.md](./mtac.md)

| 코드 | 패턴 | 앵커 |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE 서술 위생 (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

페이지: [articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| 코드 | 패턴 | 앵커 |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

### 1.5 증명 정직성 및 보상 해킹 방지 (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

페이지: [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| 코드 | 패턴 | 앵커 |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. 밴드 그룹화 참고 사항 {#2-band-history-note}

커널의 `AntiPatternBand` 열거형은 46개의 정규 코드를 다섯 개 밴드(`Core`, `Base`, `Mtac`, `CveAh`, `ProofHonesty`)로 분할하며, 문서 페이지에는 다음과 같이 매핑됩니다:

- `Core` (`AP-001..AP-010`)는 [classical.md](./classical.md)에 있습니다.
- `Base` (`AP-011..AP-026`)와 `CveAh` (`AP-033..AP-040`)는 경계/생명주기 온톨로지와 CVE 서술 위생 규율을 함께 묶어 [articulation.md](./articulation.md)에 수록되어 있습니다.
- `Mtac` (`AP-027..AP-032`)는 [mtac.md](./mtac.md)에 있습니다.
- `ProofHonesty` (`AP-041..AP-046`)는 [증명 정직성 감사](../../verification/proof-honesty.md)와 함께 [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)에 색인 및 상세 설명이 수록되어 있습니다.

## 3. 상호 참조 {#3-cross-reference}

- [안티패턴 카탈로그 개요](./overview.md) — 정규 카탈로그 요약, 심각도 표 및 `AP-041..AP-046` 정의
- [양측 핀 테스트](../cross-side-pin.md) — 커널과 Verum 간의 배리언트 집합 정렬
- [CVE 서술 위생 심층 분석](../cve/articulation-hygiene.md)
- [감사 프로토콜 표면](../audit-protocol.md)
- [증명 정직성 감사](../../verification/proof-honesty.md)
