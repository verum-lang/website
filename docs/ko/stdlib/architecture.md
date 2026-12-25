---
sidebar_position: 4
title: "아키텍처 (architecture)"
description: "ATS-V 아키텍처 타입 시스템 라이브러리 — 정규 타입, 46개 패턴의 안티패턴 카탈로그, MTAC, 반사실적 추론, 수반(adjunction), 요네다(Yoneda), 합성, 코퍼스 및 단계 오케스트레이션."
status: regression-only
locale: "ko"
canonicalId: "stdlib/architecture"
canonicalSha256: "c950692efd120ef3"
slug: "/ko/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V 아키텍처 타입 시스템 {#core-architecture-ats-v-architectural-type-system}

`core.architecture`는 **아키텍처 타입 시스템(ATS-V, Architectural Type System)**의 Verum 네이티브 측 구현입니다. 이는 `crates/verum_kernel/tests/k_arch_v_alignment.rs`의 교차 측 핀(pin) 테스트를 통해 `crates/verum_kernel/src/arch*.rs`에 있는 커널 측 기본 요소들을 미러링하며, 불일치(drift)가 발생하면 CI가 실패합니다.

## 발명보다 재사용 원칙 {#reuse-over-invention-discipline}

ATS-V 확장은 의도적으로 별도의 타입 시스템이 아닙니다. 기존 언어 표면을 재사용합니다.

1. **하나의 타입 지정 속성** — `@arch_module(...)` — `grammar/verum.ebnf`의 일반 `identifier(args)` 형식을 사용하여 컴파일러 내부 디스패치로 인식됩니다.
2. **이 라이브러리** — 커널 측 기본 요소들을 미러링하는 Verum 네이티브 `type X is variant_list` 및 레코드 선언입니다.
3. **모듈별 커널 방출(kernel-discharge) 브리지** — `@kernel_discharge(<intrinsic>)` 공리로 선언되며, `core.verify.separation_soundness` 및 `core.verify.codegen_soundness`와 동일한 패턴을 따라 아키텍처 하위 시스템당 하나씩 제공됩니다.

새로운 키워드는 0개이고 새로운 문법 생성 규칙도 0개입니다. 모든 것이 기존의 속성, 공리, 교차 측 핀 메커니즘을 재사용합니다.

## 모듈 선언과 커버리지 {#module-declarations-and-coverage}

`core/` 아래의 모든 모듈은 파싱된 `@arch_module(...)` 선언을 가져야 합니다. `crates/verum_kernel/tests/k_arch_v_alignment.rs`의 `pin_universal_arch_module_coverage_in_core` 게이트는 모듈 속성을 검사하고 아키텍처 속성 파서를 통해 그 인자들을 검증합니다. 속성 이름이 포함된 주석은 선언이 아닙니다. 이 게이트는 누락되거나 잘못된 형식의 선언을 보고할 뿐, 모듈 아키텍처 분석의 기능적 정확성이나 완전성을 입증하지는 않습니다.

`Lifecycle.Definition`은 증명된 정리가 아니라 정의를 식별합니다. 커버리지를 충족할 목적으로만 정리 레이블, 보존 불변량 또는 증명 증인을 추가하지 마십시오. 모듈이 실제로 제공하는 제약과 증거만 추가하십시오. 특히 `requires` 또는 `exposes` 필드를 생략하면 작성된 제약을 부과하지 않지만, 명시적으로 빈 리스트를 지정하면 해당 표면이 비어 있도록 제약합니다. 추론된 값이나 기본값은 작성자의 의도에 대한 증거가 아닙니다.

타입 지정 어휘는 `core.architecture.types`와 공유됩니다. 선언은 여전히 컴파일러가 해결한 연산, 사용 가능한 분석 입력, 그리고 독립적으로 검사된 증거와 함께 해석되어야 합니다. 선언, 추론된 의존성, 증명 의무의 분리된 역할에 대해서는 [추론된 아키텍처와 고정된 아키텍처](../architecture-types/ats-v2-direction.md)를 참고하십시오.

## 모듈 목록 {#module-roster}

| 파일 | 제공 내용 |
|---|---|
| `types.vr` | 정규 기본 요소 — `Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `ModuleShape`, `CapabilitySchema` 및 CVE-아키텍처 명세 타입(`ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`, `Purpose`, `SelfReferenceWitness`) |
| `anti_patterns.vr` | 46개 패턴 카탈로그 — `AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`, 순수 헬퍼 및 20개의 커널 방출 브리지 |
| `mtac.vr` | 양상-시간 아키텍처 계산법(MTAC) — `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` 및 정규 5-관찰자 목록 |
| `adjunction.vr` | 리팩터링을 위한 수반 분석기 — `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `counterfactual.vr` | 비파괴적 반사실적 추론 — `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `yoneda.vr` | 요네다(Yoneda) 동치 검사기 — `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |
| `phase.vr` | ATS-V 컴파일 단계 오케스트레이터 표면 — `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `corpus.vr` | 교차 cog 불변량 — `CorpusInvariant`, `CorpusViolation`, `CorpusReport` 및 4가지 기준 검사 |
| `composition.vr` | `A ⊗ B` 타입 지정 합성 — `CompositionResult` 및 결합법칙 핀 |
| `parse.vr` | `@arch_module(...)` 파서 오류 타입 — `ArchParseError`(5개 배리언트) 및 13개 필드 정규 목록 핀(`arch_module_canonical_fields`) |
| `capability_ontology.vr` | 등록된 사용자 정의 역량 이름(`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `mod.vr` | 모듈 루트 및 재내보내기 |

## 정규 기본 요소 (`types.vr`) {#canonical-primitives-types-vr}

아래의 모든 배리언트는 `core/architecture/types.vr`에 선언되어 있습니다. 역량(capability)은 cog가 태그된 리소스에 대해 수행할 수 있는 연산을 지정합니다.

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);   // capability_ontology.vr에 등록됨

public type Foundation is
    | ZfcTwoInacc               // @arch_module의 기본값
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type MsfsStratum is
    | LFnd                      // 기초 계층 — 대부분의 모듈이 여기에 위치함
    | LCls
    | LClsTop
    | LAbs;

// 아홉 가지 수명 주기 단계; 대부분 근거 Text 또는 조건 리스트를 수반함.
public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

모듈 헤더는 증명을 단언하지 않고도 정의를 기술할 수 있습니다. 예를 들어 Windows 오류 코드 모듈은 다음과 같이 선언합니다.

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

## 안티패턴 목록 (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

다섯 개 대역(band)으로 구성된 46개의 정규 안티패턴이 있으며, 각 패턴은 `anti_pattern_code_str`이 반환하는 안정적인 `ATS-V-AP-NNN` 코드 문자열을 가집니다.

- **AP-001..010** — 역량 및 합성 핵심(예: `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `LifecycleRegression`).
- **AP-011..026** — 경계, 수명 주기 및 역량 온톨로지 확장(예: `AbsoluteBoundaryAttempt`, `FoundationDowngrade`, `DeclarationDrift`).
- **AP-027..032** — MTAC 양상-시간 항목(예: `TemporalInconsistency`, `CounterfactualBrittleness`, `YonedaInequivalentRefactor`).
- **AP-033..040** — CVE 정식화 위생 대역(예: `RetractedCitationUse`, `BoundlessAudit`, `SelfReferenceWithoutOperator`).
- **AP-041..046** — 증명 정직성 및 보상 해킹 방지 대역(`VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl`).

각 `AntiPatternViolation`은 `code`, `severity`, `summary`, `human_message` 및 `auto_fix_suggestion: Maybe<Text>`를 포함하며, `DiagnosticContext`는 `cog_name`과 `parent_module`을 제공합니다.

```verum
public type Severity is
    | Error     // 치명적 오류 — 엄격한 감사를 실패시킴
    | Warning   // 비차단 — 소프트 모드 기본값
    | Hint;     // 권고성 개선 사항
```

## 양상-시간 아키텍처 계산법 (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC는 `TimePoint`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `CounterfactualPair` 및 `AdjunctionWitness`를 사용하여 아키텍처 형태(shape)의 시간적·결정 분기적 진화를 형식화합니다.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);

public fn modal_is_temporal(m: ModalAssertion) -> Bool;
public fn modal_is_modal(m: ModalAssertion) -> Bool;
public fn time_point_precedes(a: TimePoint, b: TimePoint) -> Bool;
public fn observer_full_canonical_roster() -> List<Observer>;
public fn adjunction_witness_is_adjoint_of(
    a: AdjunctionWitness, b: AdjunctionWitness
) -> Bool;
```

## 반사실적 추론 (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

아키텍처 메트릭에 대한 비파괴적 "what if" 분석입니다. "대안 결정을 선택했다면 이 리팩터링이 불변량 X를 보존했을까?"를 묻습니다. 두 결정 모두 타입 지정 형태(shape)로 유지되며, 엔진은 소스 레지스트리를 변형하지 않고 비교 메트릭을 계산합니다.

```verum
public type ArchMetric is
    | ExposedCapabilityCount
    | RequiredCapabilityCount
    | ReadCapabilityCount
    | WriteCapabilityCount
    | NetworkCapabilityCount
    | BoundaryInvariantCount
    | CompositionDegree
    | LinearResourceCount
    | StratumOrdinal
    | CveCompleteness
    | StrictModeFlag
    | CustomMetric(Text);

public type CounterfactualReport is {
    schema_version:          Int,
    pair_name:               Text,
    base_decision:           Text,
    alt_decision:            Text,
    metric_comparisons:      List<MetricComparison>,
    invariant_evaluations:   List<InvariantEvaluation>,
    overall_stable:          Bool,
    diverging_metric_count:  Int,
};
```

`overall_stable`은 `invariant_evaluations`가 비어 있지 않고 모든 평가가 `InvariantStatus.HoldsBoth` 상태를 가질 때만 참입니다.

## 수반 분석기 (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

아키텍처 리팩터링을 수반 함자 쌍 `F: Old → New ⊣ G: New → Old`로 모델링하며, 네 가지 정규 수반(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`, `StrengthenWeaken`)과 `CustomAdjunction(Text)`를 인식합니다. 분석은 `Accepted`, `BrokenAdjointPair`, `PreservationFailure` 또는 `GainClaimFailure` 판정을 담은 `AdjunctionAnalysis`를 생성하며, `RefactoringChain` / `ChainAnalysis`를 통해 시퀀스를 합성합니다.

## 요네다 동치 검사기 (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict`는 정규 5-관찰자 목록(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`) 전반의 관찰자 합의를 요약하는 레코드입니다.

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

두 아키텍처 형태는 `agreements`가 비어 있지 않고 모든 정규 관찰자가 `AgreementStatus.Agree`를 투영할 때만 요네다 동치(Yoneda-equivalent)입니다. 각 관찰자의 기준(base) 및 대안(alternative) `ShapeObservation`을 확인하고 불일치하는 관찰자를 식별하려면 `agreements`를 직접 검사하십시오. `disagreement_count`는 `Disagree` 항목의 수를 요약합니다.

## 합성 (`composition.vr`) {#composition-composition-vr}

타입 지정 `A ⊗ B` 합성은 `CompositionResult`(`Composed(ModuleShape) | Rejected(List<AntiPatternViolation>)`)를 생성하며, 쌍별 호환 가능한 모든 세 원소에 대해 결합법칙 핀 `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`의 적용을 받습니다.

## 코퍼스 불변량 (`corpus.vr`) {#corpus-invariants-corpus-vr}

교차 cog 불변량은 단일 모듈이 아니라 전체 의존성 그래프에 걸쳐 성립합니다. 네 가지 정규 `CorpusInvariant` 검사는 다음과 같습니다.

- `NoCircularDependencies` — 합성 그래프는 모든 cog에 걸쳐 비순환(acyclic)이어야 합니다.
- `FoundationConsistency` — 모든 cog가 동일한 토대를 공유하거나, 교차 토대 쌍이 명시적으로 `@framework(bridge_corpus, ...)`를 선언해야 합니다.
- `NoLAbsClaim` — 어떤 cog도 `MsfsStratum.LAbs`를 선언해서는 안 됩니다.
- `CapabilityClosure` — 요구되는 모든 역량은 생산자 cog에 의해 노출되거나 `capability_ontology`에 `transfers_privilege: true`로 등록되어야 합니다.

각 `CorpusViolation`은 `kind`, `summary`, `human_message` 및 `affected_cogs`를 포함합니다.

## 단계 오케스트레이터 (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase`는 타입 추론과 VBC(Verum 바이트코드) 코드 생성 사이에서 실행되는(`crates/verum_compiler/src/pipeline/ats_v_phase.rs`에 연결됨) `verum_kernel::arch_phase`를 미러링합니다. Verum 측 표면은 `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`, 순수 load-bearing 및 집계 헬퍼(`module_arch_result_is_load_bearing`, `arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`, `composition_verification_is_load_bearing`), 그리고 `verum_kernel::arch_phase::run_arch_phase`가 뒷받침하는 `@kernel_discharge("kernel_arch_phase_orchestrator")` 브리지를 노출합니다.

## 상태 {#status}

| 파일 | 상태 |
|---|---|
| `mod.vr` | **미문서화(undocumented)** — 모듈 루트 및 재내보내기 |
| `types.vr` | **미검증(unverified)** — 정규 기본 요소 — [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **미검증(unverified)** — 46개 패턴 카탈로그 및 브리지 — [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **미검증(unverified)** — MTAC 기본 요소 및 헬퍼 — [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **미검증(unverified)** — 반사실적 메트릭 및 보고서 — [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **미검증(unverified)** — 분석기 및 리팩터링 체인 — [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **미검증(unverified)** — 검사기 및 관찰자 목록 — [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `composition.vr` | **회귀 테스트 전용(regression-only)** — `⊗` 합성 및 결합법칙 핀 — [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **회귀 테스트 전용(regression-only)** — 4가지 기준 불변량 — [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **회귀 테스트 전용(regression-only)** — 오케스트레이터 표면 — [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **회귀 테스트 전용(regression-only)** — 파서 오류 및 13개 필드 목록 핀 — [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |
| `capability_ontology.vr` | **미검증(unverified)** — 사용자 정의 역량 레지스트리 — [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |

## 교차 측 정렬 {#cross-side-alignment}

커널 측 기본 요소들은 `crates/verum_kernel/src/arch*.rs`에 있습니다. `crates/verum_kernel/tests/k_arch_v_alignment.rs`가 교차 측 핀이며, 어느 한쪽의 새 배리언트 추가, 다른 쪽의 필드 이름 변경, 심각도 대역 불일치 등 어떠한 편차라도 발생하면 병합 전에 CI가 실패합니다.

이는 `crates/verum_common/src/well_known_types.rs` ↔ `core/base/primitives.vr`와 동일한 정렬 규율을 따릅니다. 즉, 커널 측의 단일 정규 진실 공급원(single canonical source of truth), 라이브러리 측의 Verum 네이티브 투영, 그리고 편차 발생 시 실패하는 핀 테스트입니다.
