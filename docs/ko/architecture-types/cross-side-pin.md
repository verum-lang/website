---
sidebar_position: 92
title: "교차 측 정렬 — 커널 ↔ Verum 핀 테스트"
description: "Verum 측 `core.architecture.*` 선언이 Rust 측 `verum_kernel::arch*` 열거형, 구조체 및 헬퍼와 어떻게 정렬을 유지하는지 설명합니다. 핀 규율, 드리프트 탐지, 전체 양방향 인벤토리를 다룹니다."
slug: "/ko/docs/architecture-types/cross-side-pin"
locale: "ko"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# 교차 측 정렬 — 커널 ↔ Verum 핀 테스트 {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V는 구현을 두 측으로 나눕니다:

- **Verum 측**(`core/architecture/*.vr`)은 cog가 `@arch_module(...)`과 순수 데이터 분석 헬퍼를 작성할 때 보게 되는 표면으로, 타입, 배리언트, 헬퍼 함수, `@kernel_discharge(...)` 공리로 구성됩니다.
- **커널 측**(`crates/verum_kernel/src/arch*.rs`)은 `@arch_module(...)`을 파싱하고, `Shape`를 구축하며, 46개 패턴 카탈로그(`AP-001`..`AP-046`)를 실행하고, 내장 함수(intrinsics)를 통해 아키텍처 불변식을 해소하는 Rust 구현입니다.

양측은 반드시 일치해야 합니다. 파서는 `verum_kernel::arch::Tier::Check`를 구축하기 위해 배리언트 문자열 `"Check"`를 받습니다. 만약 Verum 측 타입이 `Tier.TierCheck`로 명명된다면 어떤 cog도 파싱 가능한 선언을 생성할 수 없습니다. 교차 측 핀 테스트 스위트는 이러한 종류의 조용한 드리프트(silent drift)를 원천적으로 제거합니다.

## 1. 동기화 유지 대상 {#1-what-stays-in-sync}

핀 규율은 아키텍처 타입 시스템을 위한 **모든 공유 배리언트, 모든 배리언트 태그, 모든 고정 헬퍼 함수, 모든 로스터 크기, 그리고 모든 안정적인 RFC 코드**를 다룹니다. 모든 `core/architecture/*.vr` 및 `crates/verum_kernel/src/arch*.rs` 모듈에 걸친 전체 양방향 인벤토리는 §10을 참조하십시오.

### 1.1 Capability/경계 기본 요소 {#1-1-capability-boundary-primitives}

| 요소 | Verum 측 | 커널 측 | 형태 / 배리언트 |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (레코드) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 필드 6개 |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 필드 3개 |

### 1.2 수명 주기 / 기반 체계 / 티어 / 계층 {#1-2-lifecycle-foundation-tier-stratum}

| 요소 | Verum 측 | 커널 측 | 배리언트 |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (표준 7개 + 레거시 2개) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 CVE 기본 요소 (구성 가능 / 검증 가능 / 실행 가능) {#1-3-cve-primitives-constructive-verifiable-executable}

| 요소 | Verum 측 | 커널 측 | 형태 / 배리언트 |
|---|---|---|---|
| `Purpose` (레코드) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 필드 4개 (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 필드 5개 |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 필드 2개 (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 필드 13개 |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (레코드) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 필드 3개 |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 필드 3개 |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 필드 3개 |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 결함 분류 체계 {#1-4-defect-taxonomy}

| 요소 | Verum 측 | 커널 측 | 형태 / 배리언트 |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 필드 10개 |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 필드 5개 |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | 레코드(Verum 요약 미러 / 전체 커널 컨텍스트) |

### 1.5 코퍼스 수준 {#1-5-corpus-level}

| 요소 | Verum 측 | 커널 측 | 형태 / 배리언트 |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | 레코드 |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | 레코드 |

어트리뷰트 파싱의 경우 `core.architecture.parse.ArchParseError`는 5개의 표준 Verum 오류 배리언트(`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`)를 미러링하고 `Display`, `Debug`, `PartialEq`, `Eq`를 구현하는 반면, `verum_kernel::arch_parse::ArchParseError`는 암묵적 재정의 우선순위가 없는 중복 선언이나 필드를 위해 커널 전용의 6번째 배리언트인 `DuplicateDeclaration`을 추가합니다.

### 1.6 헬퍼 함수 정렬 {#1-6-helper-function-alignment}

핀 스위트는 고정된 커널 `tag()` / `code()` / `rank()` / 술어 메서드가 `core/architecture/*.vr` 전반에 걸쳐 일치하는 Verum 측 `public fn` 헬퍼를 갖도록 강제합니다:

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`, `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`, `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`, `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_banach`, `fixpoint_class_tarski`, `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`, `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`, `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`, `modal_is_temporal`, `modal_is_modal`
- `core/architecture/types.vr`의 인체공학적 capability 생성자 13개(`capability_time_bounded`, `capability_spawn_structured`, `capability_spawn_detached`, `capability_spawn_deadlined`, `capability_persist_database`, `capability_persist_disk`, `capability_persist_log`, `capability_http_inbound`, `capability_http2_inbound`, `capability_http3_inbound`, `capability_http_outbound`, `capability_grpc_inbound`, `capability_websocket_inbound`)
- 인체공학적 `ExpirationPolicy` 생성자 2개(`expiration_after_duration`, `expiration_at_seconds`)

## 2. 핀 테스트 계약 {#2-the-pin-test-contract}

교차 측 핀 스위트는 `crates/verum_kernel/tests/k_arch_v_alignment.rs`에 위치하며(`cargo test -p verum_kernel --test k_arch_v_alignment`로 실행), 그 불변식을 아홉 개의 구조적 밴드로 구성합니다:

| 밴드 | 범위 |
|---|---|
| 배리언트 및 형식 정렬 | 모든 공유 열거형의 배리언트 집합 및 태그 문자열(`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, CVE 기본 요소, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| 로스터 및 폐포 핀 | 정확한 로스터 크기(`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) 및 전수적 27셀 `seven_configurations_closure_exhaustive` |
| 모듈 및 재내보내기 존재 여부 | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` 및 `core/architecture/mod.vr`의 형제 재내보내기 |
| 헬퍼, 파서 및 검사 존재 여부 | 46개 안티패턴 모두에 대한 `check_*` 함수, 레드팀 검사 및 공리, 타입 지정 어트리뷰트 파서, 보조 어트리뷰트 타입, 그리고 `counterfactual`, `adjunction`, `yoneda`의 운영화(operationalisation) 헬퍼 |
| 표준 라이브러리 커버리지 및 레지스트리 | `core/math/`, `core/verify/`, `core/proof/` 전반의 `@arch_module(...)` 커버리지, `core/` 전반의 보편적 커버리지, 그리고 `frameworks/registry.vr` 대 `frameworks/mod.vr` |
| Capability 온톨로지 및 레드팀 데이터 | 커널 `canonical_capability_registry()`(표준 태그 7개) ↔ `capability_ontology.vr` 및 `PhaseInputs` 전파 |
| 컴파일러 파이프라인 및 capability 추론 | `Session.arch_shape_registry`, 교차 cog `PhaseInputs` 슬롯, 모듈 전체 `@framework` 인용 집계, 본문 수준 capability 추론 온톨로지 및 AST 워커 |
| 전이적 피어 탐색기 | `arch_transitive.rs` DFS 탐색기, `PhaseInputs` 전파, `Session` 리졸버, 및 깊이 `≥ 2` 활성성 검사 |
| 공개 파일 위생 | `pin_no_internal_references_in_arch_vr`가 `core/architecture/*.vr`에 내부 사양 경로 참조가 없음을 보장 |

**세 가지 구조적 불변식:**

1. **배리언트 집합 동등성.** §1의 모든 고정된 열거형에 대해, 커널 측 `tag()` / `code()` / `name()` 메서드가 생성하는 배리언트 태그 집합은 고정된 표준 로스터와 같으며, 대응하는 모든 배리언트 토큰이 Verum 측에도 존재합니다.
2. **로스터 크기 핀.** 모든 전체 로스터 헬퍼(`observer_full_canonical_roster`, `anti_pattern_full_roster`, `corpus_invariant_full_list`, `arch_module_canonical_fields`, `seven_configurations_closure_exhaustive`)는 정확한 크기 또는 전수적 정의역에 고정됩니다. 카탈로그를 확장하려면 동일한 변경 집합에서 핀도 함께 업데이트해야 합니다.
3. **헬퍼 존재 여부.** 모든 운영화 헬퍼는 `core/architecture/*.vr`에 `public fn <helper_name>`으로 존재해야 하며, Rust 타입 시스템은 커널 측 대응물을 강제합니다.

CI가 핀 스위트를 실행할 때 어느 한쪽 방향으로라도 드리프트가 발생하면 누락되거나 불일치하는 요소의 이름을 명시한 진단과 함께 실패합니다.

## 3. 주석이 아닌 실제 테스트를 사용하는 이유 {#3-why-a-real-test-rather-than-a-comment}

실행 가능한 테스트 없이 "교차 측 정렬이 고정되어 있다"고 주장하는 주석은 *거짓 불변식(lying invariant)* 을 만듭니다. Verum 측 선언이 커널 파서와 조용히 어긋날 수 있기 때문입니다(예: `verum_kernel::arch_parse::parse_tier`가 `"Check"`만 허용하는데 `| TierCheck`를 선언하는 경우). `pin_tier_variants_aligned`는 `| Check`가 존재하고 `| TierCheck`가 부재함을 명시적으로 단언하여, 정렬 규칙을 단순한 산문이 아닌 빌드에서 강제되는 검사로 전환합니다.

## 4. 새 배리언트 추가 — 워크플로 {#4-adding-a-new-variant-the-workflow}

새로운 아키텍처 개념(새 `Capability` 배리언트, 새 `Lifecycle` 단계, 또는 새 안티패턴 코드)을 추가할 때는 고정된 형태의 변경 집합을 따릅니다:

1. **커널 측을 먼저 업데이트합니다.** `crates/verum_kernel/src/arch*.rs`에 Rust 열거형 배리언트, 해당 `tag()` / `code()` / `name()` 분기, 그리고 필요한 `impl` 메서드나 `check_*` 확장을 추가합니다.
2. **Verum 측을 업데이트합니다.** 일치하는 `core/architecture/*.vr` 파일에 배리언트를 추가하고, 해당되는 경우 `public fn` 헬퍼 분기와 `core/architecture/mod.vr`의 재내보내기를 추가합니다.
3. **핀 테스트를 업데이트합니다.** 예상 로스터 크기를 올리고 `crates/verum_kernel/tests/k_arch_v_alignment.rs`에 새 배리언트/태그/검사를 추가합니다.
4. **문서를 업데이트합니다.** 관련 카탈로그 페이지(안티패턴, 기본 요소, MTAC, CVE)를 확장하여 새 배리언트를 설명합니다.

코드 단계 중 하나라도 누락된 변경 집합은 CI에서 즉시 실패합니다.

## 5. 표준 라이브러리 규율 핀 {#5-stdlib-discipline-pins}

커널 ↔ Verum 표면 정렬에 더해, `k_arch_v_alignment.rs`는 `core/` 전반에 걸쳐 표준 라이브러리 규율 불변식을 강제합니다:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

`core/math/` 바로 아래의 모든 `.vr` 파일은 `@arch_module(...)` 자기 증명(self-attestation) 선언을 포함해야 합니다(최소 60개 파일 하한선 적용). 하위 디렉터리(`frameworks/`, `foundations/`)는 보편적 커버리지 핀과 레지스트리 핀으로 검사합니다.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

`core/math/frameworks/mod.vr`의 모든 공개 `mount core.math.frameworks.X` 대상은 `core/math/frameworks/registry.vr`에서 `registry_register(r, framework_record_new(...))`를 통해 등록되어야 합니다:

- 15개의 표준 마운트 대상(`lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`, `bounded_arithmetic`, `registry`, `msfs`)이 모두 `mod.vr`에 나타납니다.
- 등록된 29개 프레임워크 모두 — 15개의 Standard 티어(인용 패키지 7개 + 기반 구현 6개 `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) 및 14개의 VerifiedExtension 항목(diakrisis 확장 4개 + MSFS 카탈로그 4개 + 유계 산술 항목 6개) — 가 `registry.vr`에 나타납니다.
- `populate_full_canonical`과 `expected_full_canonical_count()`가 노출되며 정확한 리터럴 등록 수인 29와 일치합니다.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` 아래의 12개 파일 모두에는 내부 사양 경로 참조가 없어야 하며, 이를 통해 표준 라이브러리 표면의 자기 완결성을 유지합니다.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

커널 정적 함수 `verum_kernel::arch::canonical_capability_registry()`는 `core/architecture/capability_ontology.vr`에 선언된 것과 동일한 7개의 표준 capability 태그(`logger`, `metrics`, `tracing`, `config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`)를 반환합니다. 새 표준 capability를 추가하려면 양측과 이 핀을 함께 업데이트해야 합니다.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with`는 기본적으로 `canonical_capability_registry()`로부터 `DiagnosticContext.capability_ontology_registry`를 채워, 격리된 단위 테스트뿐만 아니라 실제 컴파일러 빌드에서도 AT-1 사용자 지정 capability 온톨로지 검사를 활성화합니다.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs`는(단순 `run_arch_phase_one`이 아니라) `run_arch_phase_one_with`를 호출하고 `extract_foreign_foundation_constructs`를 통해 추출한 `foreign_foundation_constructs`로 `PhaseInputs`를 구성하여, 실제 빌드에서 `AP-026 FoundationContentMismatch`를 활성화합니다.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

`core/verify/` 및 `core/proof/` 바로 아래의 모든 `.vr` 파일은 `@arch_module(...)` 자기 증명 선언을 포함해야 합니다.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

`core/` 표준 라이브러리는 모든 모듈을 포함하는 `.vr` 파일 전반에 걸쳐 **100% `@arch_module` 커버리지**를 유지합니다. 즉, `core/` 아래(`target/` 제외)에서 재귀적으로 탐색했을 때 `module core...;` 헤더로 파싱되는 모든 `.vr` 파일은 `verum_fast_parser::FastParser`와 `verum_kernel::arch_parse::declared_arch_shape_of_module`이 수용하는 유효한 모듈 경계 `@arch_module(...)` 메타데이터를 포함해야 합니다. 이는(증명 커버리지나 모듈 적합성이 아닌) 모듈을 포함하는 파일에 누락이 전혀 없는 완전한 선언 커버리지를 단언하며, 우발적인 디렉터리 삭제를 방지하기 위해 `k_arch_v_alignment.rs`의 회귀 정상성(sanity) 하한선(최소 1500개 이상의 주석 달린 cog)으로 뒷받침됩니다. `module core...;` 헤더가 없는 파일은 자동으로 건너뜁니다.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

세 개의 운영화(operationalisation) 핀은 `core/architecture/counterfactual.vr`, `adjunction.vr`, `yoneda.vr`이 각각의 전체 `public fn` 태그, 술어 및 건전성 핀 헬퍼 표면을 제공함을 단언합니다.

## 6. 컴파일러 파이프라인 및 capability 추론 핀 {#6-compiler-pipeline-and-capability-inference-pins}

여섯 개의 핀이 `verum_kernel`과 `verum_compiler` 사이의 경계를 고정하여, 교차 cog 해석과 본문 수준 capability 추론이 실제 컴파일 과정에서 실행되도록 보장합니다:

- **`pin_phase_inputs_cross_cog_fields_present`** — `PhaseInputs`가 `composed_foundations`, `cited_lifecycles`, `callee_tiers`를 노출하고, `run_arch_phase_one_with`가 이 세 가지를 모두 `DiagnosticContext`로 전파하여(`AP-005`, `AP-009`, `AP-004` 활성화) 처리함을 검증합니다.
- **`pin_compiler_session_arch_shape_registry_present`** — `verum_compiler::session::Session`이 `arch_shape_registry`, `register_arch_shape`, `resolve_composed_foundations`, `resolve_cited_lifecycles`, `resolve_callee_tiers`를 노출하며, `ats_v_phase.rs`가 `run_arch_phase_for_attrs_registry_aware`를 통해 이들을 호출함을 검증합니다.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** — `AP-026`이 모듈 본문 전체의 `@framework(...)` 인용을 볼 수 있도록 `ats_v_phase.rs`가 `collect_module_wide_foreign_foundations(module)`을 통해 `module.items`를 순회함을 검증합니다.
- **`pin_capability_inference_ontology_present`** — `verum_kernel::arch_capability_inference::ontology_size()`가 최소 30개 항목 이상이며, 표준 라이브러리 경로(`core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec` 등)가 `lookup_capability`를 통해 해석되고 알 수 없는 경로는 `None`을 반환함을 검증합니다.
- **`pin_phase_inputs_inferred_used_capabilities_present`** — `AP-001`을 위해 `PhaseInputs.inferred_used_capabilities`가 `DiagnosticContext.inferred_used_capabilities`로 전파됨을 검증합니다.
- **`pin_compiler_phase_walks_body_for_capability_inference`** — `ats_v_phase.rs`가 `lookup_capability`를 통해 항목별 순회(`infer_used_capabilities_in_item`)와 행 기반(row-based) 전이적 모듈 추론(`infer_module_summaries`, `extract_module_facts`, `walk_expr_for_facts`)을 모두 연결함을 검증합니다.

## 7. 전이적 피어 탐색기 핀 {#7-transitive-peer-walker-pins}

전이적 다중 홉(multi-hop) 폐포(`AP-019` + `AP-024`)에는 교차 cog DFS 순회를 위한 커널 ↔ 컴파일러 경계를 고정하는 별도의 4개 핀 밴드가 있습니다.

탐색기는 커널 측 `crates/verum_kernel/src/arch_transitive.rs`에 위치합니다. 두 개의 정책 어댑터(`resolve_transitive_lifecycle_regressions`, `resolve_transitive_foundation_downgrades`)는 `for_each_transitive_peer`와 합성되어 `depth ≥ 2`로 방문을 필터링합니다 — 직접 1홉 검사는 이미 표준 피어 해석 표면에서 처리됩니다. 컴파일러의 `Session`은 `resolve_transitive_lifecycle_regressions`와 `resolve_foundation_downgrades`를 노출하며, `DiagnosticContext`로 전파되는 대응 `PhaseInputs` 필드(`transitive_lifecycle_regressions`, `foundation_downgrades`)를 채웁니다.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

`crates/verum_kernel/src/arch_transitive.rs`가 다음 표준 표면을 제공함을 단언합니다:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32`는 순환 안전한(cycle-safe) 깊이 상한입니다.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

`PhaseInputs`가 `transitive_lifecycle_regressions`와 `foundation_downgrades`를 노출함과 동시에 `run_arch_phase_one_with`가 이를 `DiagnosticContext`로 전파함을 단언합니다.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

`crates/verum_compiler/src/session.rs`가 `resolve_transitive_lifecycle_regressions`와 `resolve_foundation_downgrades`를 노출하고, `crates/verum_compiler/src/pipeline/ats_v_phase.rs`가 이를 호출하여 대응하는 `PhaseInputs` 필드를 채움을 단언합니다.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

3개의 cog 레지스트리(정리 `start` → 정리 `A` → 가설 `B`)를 구성하고 `resolve_transitive_lifecycle_regressions`를 호출한 뒤, `intermediate = "A"` 및 `terminal = "B"`를 갖는 정확히 하나의 회귀 체인이 보고됨을 단언하는 기능적 활성성(liveness) 핀입니다. 직접 간선 `start → A`는 회귀하지 않으며, `A`를 거쳐 `B`에 이르는 깊이 2 체인만 위반합니다.

이 밴드에 추가되는 모든 다중 홉 리졸버는 DFS 순회와 순환 방지를 중복 구현하지 않고 `for_each_transitive_peer`에 합성됩니다.

## 8. 진단 번들 통합 {#8-diagnostic-bundle-integration}

`verum audit --arch-discharges` 게이트(`l4_load_bearing: false`와 함께 실행 바운드 실행 진단을 방출하는 `verum audit --bundle`에서도 호출됨)는 `crates/verum_cli/src/commands/audit.rs`의 정적 `arch_intrinsics` 목록을 순회합니다. `pin_audit_bundle_walks_all_ats_v_intrinsics`는 `audit.rs`가 순회하는 **20개** 항목 전체를 고정합니다:

- **기본 (8개):** `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0`
- **표면 (4개):** `kernel_arch_mtac_calculus`, `kernel_arch_counterfactual_engine`, `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **운영 엔진 (4개):** `kernel_arch_composition_engine`, `kernel_arch_composition_associative`, `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **레드팀 폐포 (4개):** `kernel_arch_capability_ontology_check`(AT-1), `kernel_arch_yoneda_canonical_roster_complete`(AT-3), `kernel_arch_theorem_cve_required`(AT-2), `kernel_arch_consumes_format_check`(AT-5)

또한 `crates/verum_kernel/src/intrinsic_dispatch.rs`와 `core/architecture/anti_patterns.vr`은 **8개의 CVE-AH 내장 함수(intrinsics)**(`kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check`)를 등록하여, 커널 디스패치 테이블 전체에 걸쳐 총 28개의 `kernel_arch_*` 내장 함수를 구성합니다.

## 9. 상호 참조 {#9-cross-reference}

- [운영화 표면](./operationalisation.md)
- [적대적 위협 모델링 — 닫힌 공격 벡터](./red-team.md)
- [안티패턴 카탈로그 개요](./anti-patterns/overview.md)

## 10. 전체 양방향 인벤토리 비교 {#10-full-bidirectional-inventory-diff}

아키텍처 타입 생태계는 `core/architecture/*.vr`과 `crates/verum_kernel/src/arch*.rs` 전반에 걸쳐 세 가지 영역으로 나뉩니다.

### 10.1 공유 미러링 영역 (84개 타입) {#10-1-shared-zone-47-types-alignment-pinned}

10개의 쌍을 이루는 모듈에 걸쳐 **84개 타입**에 대해 Rust(`crates/verum_kernel/src/arch*.rs`의 `pub enum` / `pub struct`)와 Verum(`core/architecture/*.vr`의 `public type`) 선언이 모두 존재합니다:

| 쌍 모듈 (`core/architecture/` ↔ `verum_kernel::`) | 개수 | 타입 |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | §1.1–§1.4에 나열된 capability/경계, 수명 주기/기반 체계/티어/계층, CVE, 고정점, 결함, `CapabilityFieldPresence`, 그리고 `ModuleShape`/`Shape` 기본 요소 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (`Display`, `Debug`, `PartialEq`, `Eq`를 구현하는 5개의 Verum 배리언트; 커널은 6번째 `DuplicateDeclaration` 배리언트 추가) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

이 10개 모듈 전반의 핵심 열거형, 로스터 크기 및 헬퍼 표면은 `crates/verum_kernel/tests/k_arch_v_alignment.rs`에 의해 고정되며 `core/architecture/mod.vr`을 통해 재내보내기됩니다.

### 10.2 커널 전용 영역 (24개 타입) — 파서, 페이즈 및 솔버 내부 구조 {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

이 Rust 타입들은 사용자 `.vr` 코드가 직접 생성하지 않는 **내부 어트리뷰트 표현, 페이즈 배선(plumbing), 프로브 기술자, 행 추론(row-inference) 상태, 또는 DFS 탐색기 상태**이므로 커널 측에만 존재합니다:

| 파일 | 커널 전용 타입 | 역할 |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | 배리언트별 수명 주기 메타데이터 테이블 및 파싱된 `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`, `@arch_corpus(...)` 어트리뷰트 페이로드 |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | `AP-006`, `AP-009`, `AP-024`, `AP-025`를 위한 카탈로그 밴드 분류/메타데이터 및 내부 결함 입력 |
| `arch_capability_inference.rs` | `OntologyEntry` | 본문 수준 추론을 위한 정적 호출 경로 → `Capability` 온톨로지 테이블 항목 |
| `arch_phase.rs` | `PhaseInputs` | `run_arch_phase_one_with`에 의해 `DiagnosticContext`로 전달되는 컴파일러 제공 입력 |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | 안티패턴 자가 테스트를 위한 합성 활성성 프로브 하네스 타입 |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | 행 다형성(row-polymorphic) 프로시저 간 capability 추론 솔버 상태 |
| `arch_transitive.rs` | `PeerVisit` | `for_each_transitive_peer`가 방출하는 단계별 방문 레코드 |

일시적인 파서, 페이즈 및 솔버 내부 구조를 커널 측에만 유지함으로써, 사용자 대상 `.vr` 모듈이 불안정한 컴파일러 내부 레이아웃에 종속되는 것을 방지합니다.

### 10.3 Verum 전용 영역 (1개 타입) — capability 온톨로지 레지스트리 레코드 {#10-3-verum-only-zone-37-types-analysis-libraries}

| 모듈 | Verum 전용 타입 | 목적 |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | AT-1 폐포를 위한 `ATS_V_CANONICAL_CAPABILITIES`를 뒷받침하는 capability별 레지스트리 레코드(`name`, 설명, 권한 플래그, 사용 중단 메타데이터) |

커널 측에서는 `verum_kernel::arch::canonical_capability_registry()`가 표준 태그 이름을 `Vec<String>`으로 직접 노출하며, `pin_capability_ontology_aligned`가 양측 간의 정확한 태그 집합 동등성을 검증합니다.

### 10.4 인벤토리 읽기 {#10-4-reading-the-inventory}

특정 개념(예: `ResourceTag` 또는 `CounterfactualReport`)의 정렬 상태를 감사하려면:

1. §1 또는 §10.1에서 해당 타입을 찾아 Verum 측 모듈과 커널 측 대응물을 확인합니다.
2. `crates/verum_kernel/tests/k_arch_v_alignment.rs`를 열고 일치하는 핀을 찾습니다:
   - 배리언트 수준 핀(`pin_tier_variants_aligned`, `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`, `pin_anti_pattern_code_count_canonical`, `pin_observer_canonical_roster_size_five`, `pin_modal_assertion_six_operators` 등).
   - 모듈/헬퍼 핀(`pin_composition_module_present`, `pin_corpus_module_present`, `pin_phase_module_present`, `pin_parse_module_present`, `pin_counterfactual_helpers_present`, `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - 재내보내기 및 표준 라이브러리 커버리지 핀(`pin_mod_re_exports_full_surface`, `pin_universal_arch_module_coverage_in_core`).
