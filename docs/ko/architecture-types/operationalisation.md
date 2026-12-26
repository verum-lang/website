---
sidebar_position: 90
title: "운용화(Operationalisation) — 순수 데이터 헬퍼와 건전성 핀"
description: "ATS-V 방법론적 개념이 Verum 측에서 `public fn`으로 어떻게 노출되는지 설명합니다: 생명주기 순위, 계층 허용성, 기초론 포섭, 양상 분류, 관찰자 명단. 그리고 CI 이전에 불일치를 포착하는 건전성 핀 규율을 다룹니다."
slug: "/ko/docs/architecture-types/operationalisation"
locale: "ko"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# 운용화(Operationalisation) — 순수 데이터 헬퍼와 건전성 핀 {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V는 세 개의 계층에 존재합니다:

1. **선언적 표면(Declarative surface)** — `@arch_module(...)`, `Capability`, `Lifecycle`, … 등 cog가 스스로를 주석 처리하는 데 사용하는 구문입니다.
2. **운용화(Operationalisation)** — 표면 타입으로부터 방법론적으로 의미 있는 속성을 계산하는 `.vr` 파일 내 `public fn` 헬퍼입니다: `lifecycle_rank`, `tier_compatible_with`, `foundation_directly_subsumed_by`, …
3. **커널 방출(Kernel-discharge)** — 선언적 표면이 국소적으로 결정할 수 없는 불변량(권한 흐름 추론, 본문 수준 분석, 자동화된 정형 검증)을 위한 `@kernel_discharge(...)` 공리입니다.

이 페이지에서는 2계층 표면과, 헬퍼 자체 간의 불일치(drift)를 포착하는 Verum 측 함수인 **건전성 핀(soundness pins)**을 나열합니다.

## 1. 왜 세 번째 계층이 필요한가 {#1-why-a-third-layer}

9개의 분기를 가진 `match` 표현식인 `lifecycle_rank`처럼 표면 타입만으로도 결정 가능한 속성은 커널 공리 뒤에 두어서는 안 됩니다. 순수 데이터 계산을 FFI 뒤에 숨기면 세 가지 문제가 발생합니다:

1. **탐색 가능성(Discoverability).** 에디터가 평가할 수 없는 필드는 LSP가 자동 완성할 수 없습니다. `@arch_module(lifecycle: …)`는 에디터가 순위를 인라인으로 계산할 수 있게 해야 합니다.
2. **Verum 측 증명.** 생명주기 순서, 기초론 포섭 등에 관한 정리는 Rust 함수가 아니라 Verum 술어를 필요로 합니다.
3. **양측 간 불일치(Cross-side drift).** Verum 측 대응 함수가 없으면 비교할 대상이 없어지고, Rust 함수가 조용히 유일한 진실의 원천(source of truth)이 되어 버립니다.

운용화 계층은 이 문제를 해결합니다. 헬퍼는 해당 타입 바로 옆의 `.vr` 파일에 위치하고, cog는 그 위에서 속성을 증명하며, 교차 측 핀 테스트가 양쪽을 비교합니다.

## 2. `core.architecture`가 노출하는 헬퍼 {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | 인체공학적인 `AfterDuration(d.as_millis())` 생성자입니다. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | 인체공학적인 `AtUnixTime(unix_seconds)` 생성자입니다. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | 인체공학적인 `Capability.TimeBound(...)` 빌더입니다. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | 인체공학적인 `Capability.Spawn(...)` 빌더입니다. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | 인체공학적인 `Capability.Persist(...)` 빌더입니다. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | 인체공학적인 `Capability.Network(...)` 빌더입니다(6개 함수). |
| `tier_tag(t)`                          | `Tier → Text`                        | 감사 JSON을 위한 안정적인 단일 토큰 태그입니다. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | 호출자-피호출자 호환성 — 동일성, `MultiTier` 집합 소속, 또는 명시적 브리지(`Check`는 실행 가능한 티어와 호환되지 않음)입니다. |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | 안정적인 감사 태그입니다. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | `s ≠ LAbs`인 경우에만 참입니다(AFN-T α 경계 폐포). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | 안정적인 감사 태그입니다. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | 반사적 관계 + 표준 포함 관계: `Mltt → Cic`, `Hott → Cubical`입니다. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | 안정적인 감사 태그입니다. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | 단일 문자 CVE 글리프(`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, 및 레거시 `Plan`)입니다. |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | `AP-009 LifecycleRegression`을 위한 순위 부분 순서 집합(poset)입니다. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | 생명주기가 `[I]` Interpretation(성숙 코퍼스에서 금지됨)인 경우에만 참입니다. |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | §2.3.0의 세 가지 의미에 대한 안정적인 태그입니다(`structural_readiness`가 E의 표준입니다). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | 해당 의미가 CVE-E의 표준 내용(`StructuralReadiness`만 해당)인 경우에만 참입니다. |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | §1.5 기질(substrate) 배리언트를 위한 안정적인 태그입니다. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | ATS-V 주석의 기본값: `AnalyticDecompositional`입니다. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | §4.5 정박(anchoring) 배리언트를 위한 안정적인 태그입니다. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Verum 네이티브 아티팩트의 기본값: `CurryHowardLawvere`입니다. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | 선언된 `Purpose` 내 K 임계값을 위한 안정적인 태그입니다. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | V 임계값을 위한 안정적인 태그입니다. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | E 임계값(`StructuralReadiness` 의미)을 위한 안정적인 태그입니다. |
| `purpose_default()`                    | `() → Purpose`                       | 기본 미지정 목적입니다. `[T]` 엄격 모드 cog는 이를 재정의해야 합니다(SHOULD). |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | §20.4 아키텍처 결함 종류를 위한 안정적인 태그입니다. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | §20.4 해결 경로를 위한 안정적인 태그입니다. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | 보편 성질(universal-property) 고정점 클래스를 위한 스마트 생성자입니다. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | §16 고정점 클래스(`banach` / `tarski` / `adamek` / `custom_fixpoint`)를 위한 안정적인 태그입니다. |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | `Banach`, `Tarski`, 또는 `Adamek`인 경우에만 참입니다. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | 기본 생성자(테스트 전용)입니다. 프로덕션 cog는 구체적인 `operator`/`fixed_point` 경로를 제공해야 합니다(SHOULD). |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | 빈 선언 레코드입니다. 기본값은 감사 시점에 채워집니다. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — 존재하는 CVE 축의 개수입니다. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | 세 축이 모두 존재하는 경우에만 참입니다. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | 안정적인 태그(`positive` / `partial` / `absent`)입니다. |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | `CveAxisMode³`에서 생산적 CVE 글리프로 매핑되는 전체 27개 분기 마이그레이션 맵입니다. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | 안정적인 감사 태그입니다. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Diakrisis ν-사다리(`Runtime=0` .. `Synthesize=8`) 상의 엄격 순서입니다. |
| `capability_tag(c)`                    | `Capability → Text`                  | 안정적인 감사 태그입니다. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | 미해결 Custom 권한을 위한 보수적 스키마입니다. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `@arch_module`이 없는 cog를 위한 공허한(vacuous) `ModuleShape`입니다. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | 안정적인 감사 태그입니다. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | 연대기적 부분 순서입니다. 비교 불가능한 쌍에 대해서는 `false`를 반환합니다. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | `d.chosen`이 `Maybe.Some(_)`인 경우에만 참입니다. |
| `observer_tag(o)`                  | `Observer → Text`                | 안정적인 감사 태그입니다. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | 표준 5인 명단(`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`)입니다. |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | 안정적인 감사 태그입니다. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | `Eventually` / `Always` / `Until`인 경우에만 참입니다. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | `Necessity` / `Possibility`인 경우에만 참입니다. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | 안정적인 감사 태그입니다. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | `(forward_name, backward_name)` 쌍의 거울 동등성입니다. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | 안정적인 RFC 코드 `ATS-V-AP-NNN`입니다. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | 표준 짧은 이름입니다. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | 런타임 순회를 위한 전체 46개 코드(`AP-001`..`AP-046`)입니다. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | `c`가 증명 정직성 대역(`AP-041`..`AP-046`)에 속하는 경우에만 참입니다. |
| `severity_tag(s)`                 | `Severity → Text`                | 안정적인 감사 태그입니다. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | 호출자가 제공하는 컨텍스트를 위한 기본 초기화 값입니다. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | 합성이 성공한 경우에만 참입니다. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | 안정적인 감사 태그(`composed` 또는 `rejected`)입니다. |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | `Rejected` 결과 내의 위반 개수입니다. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | 안정적인 감사 태그입니다. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | 표준 짧은 이름입니다. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | 네 가지 기준 불변량입니다. |
| `corpus_report_empty()`                | `() → CorpusReport`              | 비어 있는 초기 누산기입니다. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | `r.violations`가 비어 있는 경우에만 참입니다. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | 파싱 오류가 없고 위반도 없는 경우에만 참입니다. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | 비어 있는 초기 누산기입니다. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | 모든 모듈이 하중 지지(load-bearing) 상태인 경우에만 참입니다. |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | 모든 모듈에 걸친 위반 수의 합계입니다. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | 모든 모듈에 걸친 파싱 오류 수의 합계입니다. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | 명시적 `@arch_module(...)`가 있는 모듈 수입니다. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | 모든 합성 단계가 성공한 경우에만 참입니다. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | 안정적인 감사 태그입니다. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | `@arch_module(...)`의 고정된 13개 기본 필드 이름입니다. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | 핀: 기본 명단 크기가 정확히 13개인지 확인합니다. |

`core.architecture.parse.ArchParseError`는 5개의 표준 Verum 오류 배리언트(`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`)를 노출하고 `Display`, `Debug`, `PartialEq`, `Eq`를 구현합니다(반면 `verum_kernel::arch_parse::ArchParseError`는 중복 선언 또는 필드를 위한 커널 전용 6번째 배리언트 `DuplicateDeclaration`을 추가합니다).

고정된 13개 기본 필드 이름(`exposes`, `requires`, `preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`, `cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`, `composes_with`, `strict`) 외에도 `verum_kernel::arch_parse::parse_arch_module`은 레코드 필드 `declarations` (`ShapeDeclarations`) 및 `cve_closure` (`CveClosure`, 세 개의 평면 `cve_closure_*` 필드와 동등함)를 허용합니다.

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | 안정적인 감사 태그(12개 분기)입니다. |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | 내부 페이로드를 노출하지 않고 직렬화하기 위한 안정적인 분기 태그입니다. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | 안정적인 감사 태그(4개 분기)입니다. |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | 분기가 유일한 안정 분기인 `HoldsBoth`인 경우에만 참입니다. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| 집계 안정성 — 빈 목록은 `false`를 산출합니다(증거 부재로 인한 안정성 거부). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | `diverges == true`인 항목의 수를 셉니다. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | 안정적인 감사 태그(5개 분기)입니다. |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | 안정적인 감사 태그입니다. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | 안정적인 감사 태그(4개 분기)입니다. |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | `Accepted` 분기인 경우에만 참입니다. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | 보존된 커버리지 항목 모두가 `held_before ∧ held_after ∧ preserved_actual`을 만족하는 경우에만 참입니다. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | 획득된 커버리지 항목 모두가 `¬held_before ∧ held_after ∧ gained_actual`을 만족하는 경우에만 참입니다. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | 모든 단계가 수락되고 체인이 비어 있지 않은 경우에만 참입니다. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| 헬퍼 | 타입 | 목적 |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Shape 투영을 위한 안정적인 관찰자 종류 태그입니다. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | 안정적인 감사 태그입니다. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | 모든 항목이 `Agree`인 경우에만 참입니다. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | `YonedaVerdict.disagreement_count`의 미러입니다. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent`는 비어 있지 않고 모든 합의가 일치할 때만 건전합니다. AT-3 폐포는 추가로 전체 표준 5인 명단을 요구합니다. |

## 3. 건전성 핀 {#3-soundness-pins}

**건전성 핀(soundness pin)**은 헬퍼들만으로부터 도출 가능하며, 헬퍼들의 비자명한 속성을 단언하는 Verum 측 함수입니다. 핀은 실행 가능한 명세 역할을 합니다. 헬퍼 구현이 계약에서 벗어나면 즉시 실패로 드러나며, 더 강력한 Verum 수준 증명을 위한 자연스러운 토대를 형성합니다.

### 3.1 `core.architecture.types`의 핀 {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// CVE-아키텍처 명세 프리미티브 (AP-033..AP-040 폐포)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — StructuralReadiness만 해당
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — 세 임계값 모두 설정됨
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom 구별됨
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — 표준 스마트 생성자
public fn seven_configurations_closure_exhaustive() -> Bool; // 27-셀 CveAxisMode³ 폐포
```

각 함수는 올바른 구현에서 `true`로 평가되며, 교차 측 핀 테스트가 이를 검증합니다.

### 3.2 `core.architecture.mtac`의 핀 {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 `core.architecture.anti_patterns` / `corpus` / `parse`의 핀 {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (기본 32 + CVE-AH 8 + 증명 정직성 6)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 `core.architecture.counterfactual` / `adjunction` / `yoneda`의 핀 {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth가 유일하게 안정
public fn empty_invariants_unstable_pin() -> Bool;        // 빈 목록 => 불안정

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted가 유일한 성공
public fn empty_chain_rejected_pin() -> Bool;             // 빈 체인은 거부됨

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // 비어 있음 => 동치 아님
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree 구별됨
```

## 4. 교차 측 정렬 보장 {#4-cross-side-alignment-guarantee}

Verum 측 헬퍼는 `verum_kernel::arch::*`에 있는 Rust 측 계산을 미러링합니다. 불일치가 발생하면 아키텍처 타입 검사기가 깨지므로, [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)가 배리언트 개수, 태그 문자열, 헬퍼 존재 여부 등 양측을 고정하고 불일치 시 CI를 실패시킵니다.

## 5. 왜 헬퍼가 순수 데이터인가 {#5-why-the-helpers-are-pure-data}

어떤 속성의 평가가 커널 상태, FFI, 검증 솔버, 또는 입력 자체를 넘어서는 AST 순회 없이 오직 입력 값만을 필요로 한다면, 그 속성은 *순수 데이터에서 결정 가능(decidable on pure data)*합니다. 위의 헬퍼들은 모두 이를 만족합니다:

- `lifecycle_rank`는 배리언트에 대해 매칭합니다 — 9개 분기, 상수 시간입니다.
- `stratum_is_admissible`은 배리언트에 대해 매칭합니다 — 4개 분기입니다.
- `foundation_directly_subsumed_by`는 쌍에 대해 매칭합니다 — 유한 사례 분석입니다.
- `tier_compatible_with`는 본질적으로 동일한 형태이며 내부에 유계(bounded) `tier_list_contains` 순회를 포함합니다.
- `cve_closure_degree`는 세 필드 레코드에서 `Maybe.Some` 판별자를 셉니다.
- `time_point_precedes`는 쌍에 대해 매칭합니다 — 분기하는 미래들은 명시적으로 비교 불가능합니다.

순수 데이터가 *아닌* 것들:

- **권한 흐름 추론(Capability-flow inference).** 함수 본문이 실제로 행사하는 권한 집합을 판별하려면 타입 검사된 AST를 순회해야 합니다. 이는 커널과 ATS-V 컴파일러 단계(`AP-001 CapabilityEscalation`)에 남습니다.
- **경계 불변량 검증(Boundary invariant verification).** cog의 실제 메시지 전달 코드가 선언된 불변량을 보존하는지 여부는 Shape 수준이 아닌 본문 수준의 속성입니다.
- **합성 그래프 순환 탐지(Composition graph cycle detection).** 단일 Shape가 아니라 전체 모듈 그래프 뷰가 필요합니다.

이들은 `@kernel_discharge(...)` 공리로 남습니다. 원칙은 다음과 같습니다. 어떤 속성이 표면 타입만으로부터 결정 가능*하다면* `public fn`이 되고, 그렇지 않다면 커널 방출 공리로 남습니다.

## 6. 보조 타입 주석 속성 {#6-auxiliary-typed-attributes}

`@arch_module(...)` 외에도 `verum_kernel::arch_parse`는 주 전달체를 집중적이고 직교적인 주석으로 보완하는 네 가지 보조 타입 속성용 파서를 제공합니다. 네 가지 모두 표준 Verum 속성 문법(`@name` 또는 `named_arg_list`를 포함한 `@name(...)`)을 사용하므로 새로운 문법 생성 규칙이 도입되지 않았습니다.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

주석이 달린 함수에 대해 `AP-004 TierMixing` 금지를 해제합니다. 브리지는 교차 티어 전환의 비용을 없애지는 않지만, 감사 연대기(audit chronicle)가 검토를 위해 모든 교차 티어 전환을 기록할 수 있도록 그 전환이 의도적임을 선언합니다.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

커널 측 타입은 `verum_kernel::arch::BridgeTier`이며, 파서는 `verum_kernel::arch_parse::parse_bridge_tier`입니다. 무연산 브리지(`from == to`)는 파싱 가능하지만 아키텍처 검사기에 의해 플래그가 지정됩니다.

### 6.2 `@deterministic` {#6-2-deterministic}

함수가 실행 환경, 호스트, 클럭 도메인에 관계없이 동일한 입력에 대해 동일한 출력을 생성해야 함을 선언하는 마커 속성(인자 없음)입니다. `AP-015 DeterministicViolation`에 의해 소비되며, 표시된 함수 내에서 비결정적 프리미티브(`Random`, 시스템 클럭, 파일 시스템 메타데이터, 네트워크)를 호출하면 위반이 발생합니다.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

`verum_kernel::arch_parse::parse_deterministic`에 의해 파싱됩니다(인자는 `ArchParseError.InvalidValue`로 거부됨). 결정성은 리플레이 검증과 결정적 시뮬레이션 테스트의 기초입니다.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

`verum_kernel::arch_parse::parse_mtac_decision`을 통해 함수 또는 cog에 타입이 지정된 양상-시간 아키텍처 계산(Modal-Temporal Architectural Calculus) 주장을 첨부합니다. 각 `MtacDecisionAttr`은 시간 인덱스가 부여되고, 관찰자에 의해 입증되며, 양상 타입이 지정된 아키텍처 약속입니다.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

네 개의 필드 모두 필수이며, 하나라도 누락되면 `ArchParseError.MissingRequired`가 발생합니다. 속성 파서는 매개변수 없는 배리언트 철자(`TimePoint.Now`, 5개의 표준 `Observer` 배리언트 모두, `ArchProposition.FoundationStable` / `PublicApiUnchanged`, 그리고 6개의 MAL 양상 `Necessity`, `Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` / `CounterfactualImpl` 모두)를 허용합니다.

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

교차 cog 불변량을 위한 범위 속성으로, `verum_kernel::arch_parse::parse_arch_corpus`에 의해 파싱됩니다. `@arch_module(...)`가 단일 cog의 Shape를 기술한다면, `@arch_corpus(...)`는 전체 코퍼스에 걸쳐 성립하는 속성을 기술합니다.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

두 필드 모두 선택 사항이며, 누락된 필드는 표준 4개 명단과 선언된 브리지 없음으로 기본 설정됩니다. `foundation_bridges` 선언은 명명된 쌍에 대해 교차 기초론 합성을 인가합니다(`AP-005 FoundationDrift` 방지).

## 7. 기초론 태그 — 사용 관례 {#7-foundation-tag-usage-convention}

`Foundation` 열거형에는 7개의 원소가 있으며, 표준 라이브러리 코퍼스 전반에서 `ZfcTwoInacc`가 활성 기본값으로 사용됩니다. 나머지 배리언트들은 메타이론에 의해 정의된 정밀한 역할을 가집니다:

| 태그 | 사용 시점 |
|---|---|
| `Foundation.ZfcTwoInacc` | **기본값(DEFAULT).** cog의 `.vr` 소스가 Verum의 표준 메타이론(ZFC + 2개의 강도달불가능 기수)에서 구현되었습니다. HoTT/큐비컬 프리미티브를 노출하지만 그 자체는 ZFC로 구현된 `core/math/hott.vr` 및 `core/math/cubical.vr`을 포함한 표준 라이브러리 cog들이 이 태그를 사용합니다. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **예약됨(RESERVED).** `.vr` 소스 의미론의 건전성을 위해 명명된 기초론이 필수적인 cog를 위한 것입니다. 즉, (a) 해당 기초론에 고유한 구성 요소(예: 공리가 아닌 정의적 동등성으로서의 단가성(univalence))를 사용하고, (b) 진리값이 해당 기초론 자체의 공리에 의존하는 정제 술어를 가진 cog입니다. 포섭 그래프(`foundation_directly_subsumed_by`) 및 다중 기초론 확장성을 위해 유지됩니다. |
| `Foundation.CustomFoundation(name, framework_corpus)` | `@framework(corpus, ...)` 등록 메커니즘을 통해 승인된 사용자 정의 기초론을 위한 것입니다. |

**아키텍처 핀 (`AP-023 FoundationForgery`)**: `.vr` 소스가 실제로는 ZFC로 구현되었음에도 cog에 `Foundation.Hott`(또는 `ZfcTwoInacc`가 아닌 임의의 배리언트) 태그를 붙이는 것 자체가 결함입니다. 아키텍처 검사기는 선언된 기초론이 인용된 공리와 일치하지 않을 때 `AP-023`을 발생시킵니다.

따라서 `core/math/hott.vr`(및 관련 파일)은 구현이 ZFC에서 건전하므로 `Foundation.ZfcTwoInacc` 태그를 올바르게 사용합니다. `@framework(hott, "...")` 주석을 통해 HoTT 공리를 인용하는 하위 cog들도 이를 바꾸지 않으며, 신뢰 경계 감사를 위한 인용 메타데이터만 추가합니다.

## 8. 배리언트 명명 참고 — `Tier.Check` {#8-variant-naming-note-tier-check}

`core.architecture.types.Tier`와 `verum_kernel::arch::Tier`는 모두 타입 검사 전용 실행 티어의 이름을 (`TierCheck`가 아닌) `Check`로 지정합니다. 커널 파서 `verum_kernel::arch_parse::parse_tier`는 `@arch_module(at_tier: Tier.Check)`에서 `Tier.Check`를 허용하고, `Tier.TierCheck`는 `ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`로 거부합니다. 교차 측 정렬 테스트 `pin_tier_variants_aligned`는 양쪽 모두 `Check` 식별자를 유지하도록 강제합니다.
