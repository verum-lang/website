---
sidebar_position: 4
title: "아키텍처 (architecture)"
description: "ATS-V 아키텍처 타입 시스템 라이브러리 — 정규 프리미티브, 스마트 생성자, CVE 명세 타입, 46개 패턴의 안티패턴 카탈로그, MTAC, 반사실적 추론, 수반(adjunction), 요네다(Yoneda), 합성, 코퍼스, 역량 온톨로지 및 단계 오케스트레이션."
status: partial
status_detail: "core-tests/architecture의 11개 하위 모듈 스위트(types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus 및 phase) 전체에서 인터프리터 적합성 테스트가 통과합니다. 커널 방출 브리지와 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/ko/docs/stdlib/architecture"
---

# `core.architecture` — ATS-V 아키텍처 타입 시스템 {#core-architecture-ats-v-architectural-type-system}

`core.architecture`는 **아키텍처 타입 시스템(ATS-V, Architectural Type System)**의
Verum 네이티브 측 구현입니다. `crates/verum_kernel/tests/k_arch_v_alignment.rs`의
교차 측 정합성 테스트 스위트를 통해 불일치(drift)를 방지하며
`crates/verum_kernel/src/arch*.rs`의 증명 커널 프리미티브를 미러링합니다.

- **Ring 계층:** `core/rings.toml` 기준 Ring 5(`domain`).
- **마운트 경로:** `core.architecture` (`types`, `capability_ontology`, `anti_patterns`, `mtac`, `counterfactual`, `adjunction`, `yoneda`, `composition`, `corpus`, `phase` 및 `parse`에서 타입, 순수 헬퍼, 커널 방출 브리지를 재내보내기함).
- **`core.architecture` 대 대안 선택 기준:** 코그(cog) 수준의 아키텍처 경계, 역량(capability), 기반(foundation), 생명주기(lifecycle) 및 리팩터링 불변식을 선언하고 검사할 때는 `@arch_module(...)`과 `core.architecture`를 사용하십시오. 런타임 의존성 주입에는 [`core.context`](./context.md)를, 증명 인증서와 전술 방출에는 [`core.proof`](./proof.md)를 사용하십시오.

## 발명보다 재사용 원칙 {#reuse-over-invention-discipline}

ATS-V는 별도의 타입 시스템이나 새로운 문법 생성 규칙을 도입하지 않습니다.
기존의 세 가지 Verum 메커니즘 위에 구축됩니다:

1. **하나의 타입 지정 속성** — `@arch_module(...)` — `grammar/verum.ebnf`의 표준 속성 인자 구문을 통해 파싱됩니다.
2. **이 라이브러리** — 커널 측 프리미티브를 미러링하는 일반 Verum 합 타입, 레코드 및 순수 함수입니다.
3. **커널 방출(kernel-discharge) 브리지** — `core.verify.separation_soundness` 및 `core.verify.codegen_soundness`와 동일한 패턴을 따라 결정 불가능한 정적 분석을 증명 커널에 바인딩하는 `@kernel_discharge("<intrinsic>")` 공리입니다.

부분구조적(substructural) 사용 규율(`Linear`, `Affine`, `Relevant`, `Unrestricted`)은 `Capability` 배리언트를 중복 정의하는 대신 바인딩 지점에 `@quantity(...)`를 통해 직교적으로 결합됩니다.

## ATS-V 하위 모듈 선택하기 {#choosing-an-atsv-submodule}

| 필요한 기능 | 사용할 모듈 | 주요 표면 |
| --- | --- | --- |
| 모듈 역량, 경계, 계층, 지층 및 생명주기 선언 | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| 사용자 지정 역량 등록 또는 46개 패턴의 안티패턴 카탈로그 검사 | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| 아키텍처 진화, 반사실적 트레이드오프 및 수반 리팩터링 모델링 | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| 5-관찰자 요네다 동치성, 타입 지정 `A ⊗ B` 합성 및 코퍼스 불변식 검증 | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| 런타임 의존성 주입 또는 형식 증명 인증서 방출 | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## 빠른 시작 {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## 모듈 선언, 속성 구문 및 커버리지 {#module-declarations-attribute-syntax-and-coverage}

### 강제 범위 {#enforcement-scope}

- **표준 라이브러리 커버리지 게이트:** `core/` 전반에 걸친
  `@arch_module(...)` 증명 커버리지는 완전합니다 — `module core;` 또는
  `module core.<path>;` 파일 헤더를 가진 모든 `.vr` 파일은 유효하게 파싱된
  단일 `@arch_module(...)` 모듈 경계를 선언하며, 이는
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`의 교차 측 정합성
  테스트 `pin_universal_arch_module_coverage_in_core`에 의해 지속적으로
  강제됩니다.
- **제외 또는 거부되는 대상:** `module core...;` 헤더가 없는 파일은 해당 stdlib 커버리지 게이트에서 검사하지 않습니다. `@arch_module`을 언급하는 주석, 함수에 붙은 속성, 인라인 하위 모듈에 붙은 속성은 파일 수준 선언으로 인정되지 않습니다. 동일한 모듈 경계에 중복된 `@arch_module(...)` 속성이 있거나 하나의 속성 내에 필드 이름이 중복되면 중복 선언으로 거부됩니다.
- **주석 없는 사용자 모듈:** 컴파일 도중 `@arch_module(...)` 선언이 없는 모듈은 `shape_default_for_unannotated()`를 부여받으며 소프트 모드(`strict: false`)에서 검사를 공허하게(vacuously) 통과합니다.
- **검사의 범위:** 커버리지 게이트는 속성 존재 여부와 인자 구문을 검증하며, 모듈의 아키텍처 분석에 대한 기능적 정확성이나 완전성을 보장하지는 않습니다.

### 속성 인자 구문 (`:` 대 `=`) {#attribute-argument-syntax-vs}

정규 `@arch_module(...)` 구문은 콜론으로 구분된 이름 지정 인자(`field: value`)를 사용합니다:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

커널 속성 파서(`crates/verum_kernel/src/arch_parse.rs`)는 다음과 같이 등호로 구분된 이름 지정 인자(`field = value`)도 허용합니다:

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

두 형식 모두 동일한 13개 필드 파서 디스패치로 매핑됩니다. 필드 이름이 없는 위치 인자는 항상 `ArchParseError.InvalidValue`로 거부됩니다.

### 작성된 의도와 `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition`은 증명된 정리가 아니라 정의임을 식별합니다. 커버리지를 충족하기 위해서만 정리 레이블, 보존된 불변식 또는 증명 증인을 추가하지 마십시오. 모듈이 실제로 제공하는 제약 조건과 근거만 추가하십시오. 특히 생략된 `requires` 또는 `exposes` 필드는 `ModuleShape.capability_fields`(`CapabilityFieldPresence`)에 `false`로 기록되어 작성된 제약을 부과하지 않는 반면, 명시적으로 비어 있는 리스트(`requires: []`)는 `true`로 기록되어 해당 표면을 비어 있도록 제약합니다.

선언은 여전히 컴파일러가 해석한 연산, 사용 가능한 분석 입력 및 독립적으로 검증된 근거와 함께 해석되어야 합니다. 선언, 추론된 의존성 및 증명 의무의 개별 역할은 [추론 및 고정 아키텍처](../architecture-types/ats-v2-direction.md)를 참고하십시오.

## 모듈 목록 {#module-roster}

| 파일 | 역할 |
| --- | --- |
| `types.vr` | 정규 프리미티브 (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), `capability_*` 스마트 생성자, CVE 명세 타입 및 순수 헬퍼 |
| `parse.vr` | `@arch_module(...)` 파싱 오류 타입(`ArchParseError`) 및 13개 필드 정규 목록(`arch_module_canonical_fields`) |
| `capability_ontology.vr` | 사용자 지정 역량 레지스트리 (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | 46개 패턴 카탈로그 (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), 순수 목록 헬퍼 및 커널 방출 브리지 |
| `mtac.vr` | 양상-시간 아키텍처 계산법 (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | 비파괴 반사실적 추론 (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | 리팩터링 수반 분석기 (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | 요네다 동치성 검사기 (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | 타입 지정 `A ⊗ B` 합성 (`CompositionResult`) 및 결합법칙 브리지 |
| `corpus.vr` | 코그 간 불변식 (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | 컴파일 단계 오케스트레이터 표면 (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | 통합 모듈 루트 및 재내보내기 |

## 정규 `@arch_module` 필드 및 파서 오류 (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()`는 `@arch_module(...)` 내부에서 허용되는
정확히 13개의 필드 이름을 반환하며, `arch_module_field_count_invariant()`로 고정됩니다.

| 필드 | 허용 값 형태 | 의미 |
| --- | --- | --- |
| `exposes` | `List<Capability>` | 모듈이 외부로 노출하는 역량 |
| `requires` | `List<Capability>` | 피어 모듈에 요구하는 역량 |
| `preserves` | `List<BoundaryInvariant>` | 내부 호출 전반에서 준수하는 경계 불변식 |
| `consumes` | `List<Text>` | `<resource_kind>/<positive_int> <unit>` 형식의 선형/아핀 리소스 예산 (`bytes`, `ops`, `ms` 또는 `ns`) |
| `at_tier` | `Tier` | 허용되는 실행 계층 (`Interp`, `Aot`, `Gpu`, `Check` 또는 `MultiTier([...])`) |
| `foundation` | `Foundation` | 메타이론 기반 프로필 (기본값 `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | MSFS 모듈라이 공간 내 위치 (기본값 `MsfsStratum.LFnd`; `LAbs`는 금지) |
| `lifecycle` | `Lifecycle` | 인식론적 성숙 단계 |
| `cve_closure_C` | `Text` | 구성적 증인 경로 (`CveClosure`의 K/C 축) |
| `cve_closure_V_strategy` | `VerifyStrategy` | 검증 사다리 단계 (`CveClosure`의 V 축) |
| `cve_closure_E` | `Text` | 실행 가능한 진입점 또는 감사 명령 (`CveClosure`의 E 축) |
| `composes_with` | `List<Text>` | 이 코그와 합성되는 피어 모듈 경로 |
| `strict` | `Bool` | 엄격 모드 전환 (`true`이면 누락된 CVE 폐포와 소프트 경고를 하드 오류로 처리) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse`는 `Display`, `Debug`, `PartialEq`, `Eq`를 구현하는
5-배리언트 `ArchParseError` 열거형과 함께
`arch_parse_error_tag(e: ArchParseError) -> Text`를 노출합니다:

| 배리언트 | `arch_parse_error_tag` | 발생 시점 |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | 필드 이름이 13개 필드 목록에 속하지 않음 (가능한 경우 유사 철자 제안 포함) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | 인자 값의 AST 형태가 잘못되었거나 위치 인자로 전달됨 |
| `MissingRequired { field: Text }` | `"missing_required"` | 엄격 모드에서 필수 필드가 생략됨 |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier` 등에 대해 인식할 수 없는 배리언트 이름 |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | 파서에 전달된 표현식이 `@arch_module(...)` 호출이 아님 |

커널 측(`crates/verum_kernel/src/arch_parse.rs`)에서는 중복된 `@arch_module`
속성이나 단일 속성 내의 중복된 필드 이름도 중복 선언 오류로 거부합니다.

## 정규 프리미티브 및 스마트 생성자 (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### 역량 및 태그 패밀리 {#capabilities-and-tag-families}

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
    | CustomCapability(Text);
```

지원 태그 타입:

- `ResourceTag`: `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget`: `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm`: `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime`: `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy`: `AtUnixTime(Int)`, `AfterDuration(Int)`(밀리초), `OnEvent(Text)`, 및 헬퍼 `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy`, `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium`: `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol`: `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection`: `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` 및 보수적 폴백 `capability_schema_inferred_default()`.

#### `Capability` 스마트 생성자 (`capability_*`) {#capability-smart-constructors-capability}

| 생성자 | 시그니처 | 동등한 `Capability` 값 |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### 경계, 기반, 계층, 지층 및 생명주기 {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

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

- **경계 헬퍼 타입:** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`), `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **기반 포섭 (`foundation_directly_subsumed_by`):** 비사용자 지정 배리언트 전반에 대해 반사적이며 브리지 없는 두 정규 포함 관계(`Mltt` → `Cic`, `Hott` → `Cubical`)를 지원합니다. 패러다임을 가로지르는 쌍(`ZfcTwoInacc`와 `Hott` 등)에는 명시적 `@framework(bridge_corpus, ...)`가 필요합니다. 표준 Verum(`ZfcTwoInacc`)으로 구현된 코드에 `Foundation.Hott` 또는 `Foundation.Cubical` 태그를 지정하면 `FoundationForgery` (`ATS-V-AP-023`)가 발생합니다.
- **계층 호환성 (`tier_compatible_with`):** `Interp`, `Aot`, `Gpu`에 대해 반사적이며 `MultiTier`에 대한 집합 소속 관계를 검사합니다. `Tier.Check`(타입 검사 전용)는 모든 실행 가능한 계층과 호환되지 않습니다.
- **지층 허용 가능성 (`stratum_is_admissible`):** `LFnd`, `LCls`, `LClsTop`에 대해서는 `true`, 오직 `LAbs`에 대해서만 `false`입니다(`LAbs`를 주장하면 `ATS-V-AP-011`이 발생합니다).
- **생명주기 순위 부분순서 (`lifecycle_rank` 및 `lifecycle_cve_glyph`):**
  `Theorem` (순위 6, `"T"`) `>` `Definition` / `Conditional` (순위 5, `"D"` / `"C"`) `>` `Postulate` (순위 4, `"P"`) `>` `Plan` (순위 3, `"Plan"`) `>` `Hypothesis` (순위 2, `"H"`) `>` `Interpretation` (순위 1, `"I"`, 성숙한 코퍼스에서 `lifecycle_is_mature_corpus_forbidden`에 의해 거부됨) `>` `Retracted` / `Obsolete` (순위 0, `"✗"` / `"O"`).
- **CVE 폐포 (`VerifyStrategy`, `CveClosure`, `CveAxisMode`):** `VerifyStrategy`는 `verify_strategy_rank`를 통해 `Runtime`(0)부터 `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`(8)까지 9가지 전략을 순서화합니다. `cve_closure_degree(cve)`는 채워진 축의 수(`0..=3`)를 세며, `cve_closure_is_fully_closed(cve)`는 세 축이 모두 설정된 경우에만 성립합니다. `CveAxisMode`(`Positive`, `Partial`, `Absent`)와 `seven_configurations_closure_witness(c, v, e)`는 27셀 구성 공간의 모든 삼중항을 정규 생산적 생명주기 글리프(`"[T]"`, `"[C]"`, `"[H]"` 또는 `"[I]"`)로 매핑합니다.

### `ModuleShape` 및 순수 건전성 핀 {#moduleshape-and-pure-soundness-pins}

`ModuleShape`는 `@arch_module(...)`로부터 구축된 집계 지문입니다(`exposes`,
`requires`, `capability_fields: CapabilityFieldPresence`, `preserves`,
`consumes`, `at_tier`, `foundation`, `stratum`, `cve_closure`, `lifecycle`,
`composes_with`, `strict` 및 `declarations: Maybe<ShapeDeclarations>`).
순수 태그 헬퍼(`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`)와 결정 가능한
불변식 핀(`lifecycle_rank_strict_order_holds`, `stratum_l_abs_unique_inadmissible`,
`foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`,
`seven_configurations_closure_exhaustive`)은 커널을 거치지 않고 Verum에서
직접 실행됩니다.

## CVE 명세 타입 (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types`는 선택적으로 `ShapeDeclarations`(`shape_declarations_empty()`로
빈 상태 생성) 내부에 패키징된 CVE 아키텍처 법칙 프리미티브를 운용합니다.

| 타입 | 배리언트 / 필드 | 순수 헬퍼 및 의미론 |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. 오직 `StructuralReadiness`만이 CVE-E 축의 정규 내용입니다. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. 명시적 공개가 없는 엄격 모드 `[T]` 코그는 `ATS-V-AP-038`을 유발합니다. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. 앵커링 없는 비-CHL 주장은 `ATS-V-AP-039`를 유발합니다. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — 충분한 구성적(constructive) 축 임계치 |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — 충분한 검증(verification) 축 임계치 |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — 충분한 구조적 준비성 임계치 |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. 임계치가 충족되면 엄격 감사를 종료합니다. 엄격 모드에서 생략하면 `ATS-V-AP-037`(`BoundlessAudit`)이 발생합니다. |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision`은 아키텍처 법칙을 수정하고, `L2Refinement`는 방법론을 정교화함) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | 아키텍처 자체에 대해 제기된 결함의 구조화된 출처(provenance) 레코드 |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | 스마트 생성자 `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)` 및 `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`를 갖춘 보편 성질 고정점 분류기 |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | 자기 참조 모듈 형태를 `(T_X, Fix(T_X))`로 재정식화합니다. 자기 참조 형태에서 누락되면 `ATS-V-AP-040`(`SelfReferenceWithoutOperator`)이 발생합니다. 테스트 플레이스홀더: `self_reference_witness_unspecified()`. |

`FixpointCategory`는 `CompleteMetricSpace`, `CompleteLattice`, `CocompleteCategory`, `CustomCategory(Text)` 배리언트를, `EndomorphismClass`는 `Contracting`, `Monotone`, `ContinuousFunctor`, `CustomEndomorphismClass(Text)`를, `FixpointTheorem`은 `Banach`, `Tarski`, `Adamek`, `Custom(Text)`를 가집니다.

## 사용자 지정 역량 온톨로지 (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

`@arch_module(...)` 선언에 사용되는 모든 `Capability.CustomCapability(name)`은
`ATS_V_CANONICAL_CAPABILITIES`(또는 코퍼스 확장 레지스트리)에 등록되어 있어야
합니다. 등록되지 않은 사용자 지정 이름은 코그가 인라인으로 권한 태그를 위조하지
못하도록 역량 온톨로지 검사에서 실패합니다.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | 설명 |
| --- | --- | --- |
| `"logger"` | `false` | 로그 레코드 방출을 위한 구조화된 로깅 싱크 |
| `"metrics"` | `false` | 카운터, 게이지 및 히스토그램용 메트릭 방출기 |
| `"tracing"` | `false` | 분산 추적 스팬 방출기 |
| `"config_read"` | `false` | 구성 저장소에 대한 읽기 전용 접근 |
| `"config_admin"` | `true` | 관리자 수준 구성 변경 |
| `"supervisor_spawn"` | `false` | 구조화된 감독 트리(supervision tree) 내 자식 태스크 스폰 |
| `"kernel_intrinsic"` | `true` | `@kernel_discharge`를 통한 커널 인트린직 호출 |

현재 모든 정규 항목은 `deprecation: Maybe.None`을 가집니다.

## 안티패턴 목록 (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode`는 다섯 개 대역에 걸친 46개의 정규 안티패턴을 열거하며,
각각은 `anti_pattern_code_str`에 의해 안정적인 `ATS-V-AP-NNN` 코드로,
`anti_pattern_name`에 의해 짧은 식별자로 매핑됩니다. `anti_pattern_full_roster()`는
46개 항목 전체를 반환하며(`anti_pattern_roster_size_invariant()`로 고정됨),
`anti_pattern_is_proof_honesty`는 증명 정직성 대역을 식별합니다.

| 대역 | 코드 | 대표 패턴 |
| --- | --- | --- |
| 역량 및 합성 핵심 | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| 경계, 생명주기 및 온톨로지 확장 | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| MTAC 양상-시간 분지 | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| CVE 정식화 위생 대역 | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| 증명 정직성 및 보상 해킹 방지 대역 | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

각 `AntiPatternViolation`은 `code`, `severity: Severity`(`Error`, `Warning` 또는
`Hint`, `severity_tag`로 태그 지정됨), `summary`, `human_message` 및
`auto_fix_suggestion: Maybe<Text>`를 포함합니다. `DiagnosticContext`는
`cog_name`과 `parent_module: Maybe<Text>`를 제공합니다(기본값은 `diagnostic_context_default()`).

## 양상-시간 아키텍처 계산법 (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC는 `TimePoint`(`Past(Int)`, `Now`, `Future(Int)`, `Counterfactual(Text)`),
`Decision` / `DecisionOption`, `Observer`(`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`), `ArchProposition`(`HasCapability(Text)`, `FoundationStable`,
`PublicApiUnchanged`, `CustomProposition(Text)`), `ModalAssertion`,
`ArchEvolution`(`ComplexityClass`, `Reversibility`), `CounterfactualPair` 및
`AdjunctionWitness`를 사용하여 아키텍처를 시간, 결정 및 관찰자에서 모듈
형태로 가는 함자(functor)로 모델링합니다.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

순수 헬퍼 및 건전성 핀: `time_point_tag`, `time_point_precedes`(비선형 격자;
서로 다른 반사실적 분기는 비교 불가), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster`(정확히 5명의 관찰자 목록, `observer_roster_size_invariant`로 고정),
`modal_assertion_tag`, `modal_is_temporal`, `modal_is_modal`(`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`(`adjunction_mirror_symmetry`),
`time_counterfactual_branches_isolated`.

## 반사실적 추론 (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

비파괴적인 "what if" 평가는 11개의 기본 `ArchMetric` 투영과 `CustomMetric(Text)`
(`MetricValue`: `IntegerMetric`, `FloatMetric`, `CategoricalMetric`, `UnknownMetric`)에
걸쳐 기본 `ModuleShape` 결정과 대안 결정을 비교하고, 각 안정성 명제를
`InvariantStatus`(`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`)로 평가합니다.

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

순수 헬퍼 및 핀: `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`,
`invariant_status_is_stable`, `report_overall_stable_predicate`(`invariant_evaluations`가
비어 있지 않고 모든 항목이 `InvariantStatus.HoldsBoth`일 때만 `true` 반환),
`report_diverging_metric_count_predicate`, `invariant_status_uniqueness_pin`,
`empty_invariants_unstable_pin`.

## 수반 분석기 (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

리팩터링을 네 가지 정규 인식기(`InlineExtract`, `SpecialiseGeneralise`,
`DecomposeCompose`, `StrengthenWeaken`)와 `CustomAdjunction(Text)` 및
`RefactoringDirection`(`Forward` 또는 `Backward`)에 걸친 수반 함자 쌍
`F: Old → New ⊣ G: New → Old`로 모델링합니다. 분석은 `PreservedCoverage`,
`GainedCoverage` 및 `AdjunctionVerdict`(`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`)를 담은 `AdjunctionAnalysis`를 반환합니다.
순차적 체인은 `RefactoringChain`과 `ChainAnalysis`를 통해 합성되며, 빈 체인은
`chain_acceptance_predicate`에 의해 거부됩니다(`empty_chain_rejected_pin` 및
`verdict_acceptance_uniqueness_pin`으로 고정). 순수 헬퍼:
`canonical_adjunction_tag`, `refactoring_direction_tag`,
`adjunction_verdict_tag`, `adjunction_verdict_is_accepted`,
`all_preservation_holds` 및 `all_gain_holds`.

## 요네다 동치성 검사기 (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict`는 정규 5-관찰자 목록 전반에서 `ShapeObservation` 투영(`EndUserView`,
`PeerCogView`, `StakeholderView`, `AuditorView`, `AdversaryView`)을 비교하는
`ObserverAgreement` 레코드(`AgreementStatus`: `Agree` 또는 `Disagree`)를 집계합니다:

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate`는 `agreements`가 비어 있지 않고
`all_agreements_agree`가 성립할 때만 `true`를 반환합니다. `count_disagreements`는
`Disagree` 항목을 집계하며, 커널 브리지 `kernel_arch_yoneda_canonical_roster_complete`는
전체 5-관찰자 목록이 모두 존재할 것을 요구합니다. 보조 헬퍼 및 핀:
`observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` 및
`agreement_status_disjoint_pin`.

## 합성 (`composition.vr`) {#composition-composition-vr}

타입 지정 `A ⊗ B` 합성은 `CompositionResult`(`Composed(ModuleShape)` 또는
`Rejected(List<AntiPatternViolation>)`)와 헬퍼 `composition_result_is_composed`,
`composition_result_tag`, `composition_result_violation_count`를 반환합니다.
적격 합성 검사는 역량 흐름(`B.requires ⊆ A.exposes`), 기반 호환성, 계층 호환성,
지층 허용 가능성(`LAbs` 금지) 및 비순환성을 확인합니다. 결합법칙
`(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`는 `kernel_arch_composition_associative`가 뒷받침합니다.

## 코퍼스 불변식 (`corpus.vr`) {#corpus-invariants-corpus-vr}

코그 간 검증은 마운트된 의존성 그래프 전반에 걸쳐 네 가지 정규 `CorpusInvariant`
규칙을 확인합니다(`corpus_invariant_full_list`로 반환되며
`corpus_invariant_roster_size_invariant`로 고정):

- `NoCircularDependencies` (`"no_circular_dependencies"`) — 모든 코그에 걸쳐 합성 그래프가 비순환적입니다.
- `FoundationConsistency` (`"foundation_consistency"`) — 코그들이 동일한 기반을 공유하거나 명시적 `@framework(bridge_corpus, ...)`를 선언합니다.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — 어떤 코그도 `MsfsStratum.LAbs`를 선언하지 않습니다.
- `CapabilityClosure` (`"capability_closure"`) — 요구되는 모든 역량이 생산자 코그에 의해 노출되거나 `capability_ontology`에 `transfers_privilege: true`로 등록되어 있습니다.

`CorpusReport`는 `total_cogs`와 `violations: List<CorpusViolation>`을 집계하며
헬퍼 `corpus_invariant_tag`, `corpus_invariant_name`,
`corpus_report_empty()` 및 `corpus_report_is_load_bearing`을 제공합니다.

## 단계 오케스트레이터 (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase`는 `crates/verum_kernel/src/arch_phase.rs`의 커널 단계
드라이버(`crates/verum_compiler/src/pipeline/ats_v_phase.rs`에서 타입 추론과
VBC 코드 생성 사이의 컴파일러 파이프라인에 연결됨)를 미러링합니다. 이 단계는
조기 종료 없이 모든 모듈을 순회하므로 모든 파싱 오류와 안티패턴 위반이 한 번의
패스에서 드러납니다.

`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport`와 순수 헬퍼 `module_arch_result_is_load_bearing`,
`arch_phase_report_empty`, `arch_phase_report_is_load_bearing`,
`arch_phase_report_total_violations`, `arch_phase_report_total_parse_errors`,
`arch_phase_report_annotated_count` 및 `composition_verification_is_load_bearing`을
노출합니다.

## 커널 방출 브리지 (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

`core.architecture`의 결정 불가능한 모든 아키텍처 검사는 증명 커널로 직접
라우팅되는 `@kernel_discharge("<intrinsic>")` 주석을 지닌 `@framework(ats_v, ...)`
공리로 선언됩니다:

| 하위 모듈 | `@kernel_discharge` 공리 | 방출되는 대상 |
| --- | --- | --- |
| `anti_patterns.vr` (기본 코어) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | 핵심 역량, 경계, 합성, 생명주기, 기반, CVE 폐포, 전체 46-패턴 디스패치 및 종단 간 건전성 증인 |
| `anti_patterns.vr` (강화 폐포) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | 등록된 사용자 지정 역량 검증, 전체 5-관찰자 요네다 완전성, `Lifecycle.Theorem`에 대한 무조건적 CVE 폐포 및 `consumes` 리소스 문법 검증 |
| `anti_patterns.vr` (CVE 정식화 위생) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | `ATS-V-AP-033`부터 `ATS-V-AP-040`까지의 패턴별 방출 |
| `mtac.vr` | `kernel_arch_mtac_calculus` | 양상-시간 구조적 불변식 및 `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | 비파괴 반사실적 메트릭 및 불변식 엔진 |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | 수반 리팩터링 분류 및 체인 분석 |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | 5-관찰자 요네다 동치성 검사기 |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | `A ⊗ B` 적격성 및 결합법칙 핀 |
| `corpus.vr` | `kernel_arch_corpus_verify` | 코그 간 코퍼스 불변식 순회기 (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | 컴파일러 ATS-V 단계 드라이버 (`run_arch_phase`) |

## 교차 측 정합성 {#cross-side-alignment}

커널 측 프리미티브는 `crates/verum_kernel/src/arch*.rs`에 위치하며,
`crates/verum_kernel/tests/k_arch_v_alignment.rs`는 배리언트, 필드, 태그 또는
헬퍼의 불일치가 발생하면 병합 전에 CI가 실패하도록 양측을 함께 고정합니다. 이는
`crates/verum_common/src/well_known_types.rs` 및 `core/base/primitives.vr`과
동일한 단일 진리 공급원(SSOT) 규율을 따릅니다.

## 상태 {#status}

| 파일 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `mod.vr` | **partial** | — (검증된 하위 모듈의 통합 재내보내기) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## 참고 항목 {#see-also}

- [추론 및 고정 아키텍처](../architecture-types/ats-v2-direction.md) — 작성된 선언, 추론된 의존성 및 증명 의무의 개별 역할.
- [표준 라이브러리 → proof](./proof.md) — 증명 커널 방출 및 인증서.
- [표준 라이브러리 → math](./math.md) — `@arch_module`이 참조하는 MSFS 지층 및 프레임워크 레지스트리.
- [표준 라이브러리 → action](./action.md) — DC 측 실행 및 일관성 검증.
