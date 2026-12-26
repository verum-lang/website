---
sidebar_position: 3
title: "경계 / 생명주기 / 권한 온톨로지 + CVE 서술 위생 (AP-011..AP-026 + AP-033..AP-040)"
description: "경계, 생명주기 및 권한 온톨로지 안티패턴(AP-011..AP-026)과 CVE 서술 위생 밴드(AP-033..AP-040): 계층 허용 가능성, 경계 불변식, 메시지 선언, 인증, 결정론, 권한 종류, 생명주기 추이성, 선언 드리프트, 기반 정합성 및 CVE 서술 규율."
slug: "/ko/docs/architecture-types/anti-patterns/articulation"
locale: "ko"
canonicalId: "architecture-types/anti-patterns/articulation"
canonicalSha256: "1ddb5d6f5c568d50"
---

# 경계 / 생명주기 / 권한 온톨로지 + CVE 서술 위생 (AP-011..AP-026 + AP-033..AP-040) {#boundary-lifecycle-capability-ontology-cve-articulation-hygiene-ap-011-ap-026-ap-033-ap-040}

이 페이지는 두 개의 밴드에서 도출된 **24개의 안티패턴**을 다룹니다:

- **AP-011..AP-026 (16개 패턴)** — 경계, 생명주기 및 권한(capability) 온톨로지. 여기에는 **권한 온톨로지**(선형 / 아핀 / 유관 / 무제한 종류), **경계 규율**(메시지 선언, 인증, 불변식), 그리고 **생명주기 / 기반 추이성**(추이적 인용 체인, 선언 대 본문 드리프트, 기반-내용 정합성)이 포함됩니다.
- **AP-033..AP-040 (8개 패턴)** — CVE 서술 위생(articulation-hygiene). 여기에는 cog가 자신의 구성적(Constructive) / 검증 가능(Verifiable) / 실행 가능(Executable) 해제를 어떻게 *서술*하는지를 다룹니다: 철회된 인용 사용, 성숙 계획 없는 가설, 성숙한 코퍼스 내의 해석, 관찰자 사칭, 끝없는 감사, 암묵적 기질(substrate), 앵커링 과잉 확장, 그리고 명시적 연산자 증거가 없는 자기 참조.

이 페이지의 패턴은 **arch-check**(`Shape` 및 [`DiagnosticContext`](../../reference/glossary)에 대한 cog별 술어) 또는 **post-arch**(cog 그래프를 순회하는 추이적 술어) 단계에서 발동합니다.

각 항목은 `crates/verum_kernel/src/arch_anti_pattern.rs`에서 강제되는 술어를 풀어 설명합니다. 전체 46개 패턴 카탈로그 색인은 [안티패턴 개요](./overview.md)와 [카탈로그 색인](./coherence.md)을 참고하십시오.

---

## AP-011 — AbsoluteBoundaryAttempt {#ap-011}

**심각도:** 오류 · **단계:** arch-check · **밴드:** ontology

**술어.** `Shape.stratum ≠ MsfsStratum.LAbs`. `stratum: MsfsStratum.LAbs`를 선언하는 cog는 AFN-T α(MSFS 정리 5.1)를 위반합니다. 절대 기반 계층은 구성상 일관되게 비어 있습니다.

**중요한 이유.** `LAbs`는 MSFS 계층 구조의 "계층 외부" 표식입니다. `LAbs`에 속한다고 *주장*하는 cog는 AFN-T α가 반박하는 내용을 단언하는 셈입니다. 이 검사는 [반사 탑(reflection tower)](../../verification/reflection-tower)을 조용한 계층 손상으로부터 보호합니다.

**해결 방법.** 모듈라이 공간 내 cog의 실제 위치에 따라 계층을 `{LFnd, LCls, LClsTop}` 중 하나로 변경하십시오.

---

## AP-012 — InvariantViolation {#ap-012}

**심각도:** 오류 · **단계:** post-arch · **밴드:** ontology

**술어.** `forall (boundary, invariant, holds) ∈ DiagnosticContext.boundary_invariant_status. holds == true`. `preserves`에 선언된 모든 `BoundaryInvariant`(`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`)는 cog의 구현에 의해 보존되어야 합니다.

**중요한 이유.** 경계 불변식은 양측이 고정하는 계약입니다. `AllOrNothing`을 *선언*하면서도 부분 상태 트래픽을 허용하는 경계는 건전하지 못한 트랜잭션 의미론을 가지며, 하류 소비자는 해당 계약이 준수된다고 의존하게 됩니다.

**해결 방법.** `preserves`에서 해당 불변식을 제거하여 완화된 계약을 인정하거나, 이를 준수하도록 본문을 재구성하십시오(예: 상태 업데이트를 코디네이터나 2단계 커밋으로 감싸기).

---

## AP-013 — DanglingMessageType {#ap-013}

**심각도:** 오류 · **단계:** arch-check · **밴드:** ontology

**술어.** `DiagnosticContext.dangling_message_types.is_empty()`. cog 본문이 송신하거나 수신하는 모든 모듈 간 메시지 타입은 해당 경계의 `messages_in` 또는 `messages_out` 목록에 선언되어야 합니다.

**중요한 이유.** 선언되지 않은 모듈 간 트래픽은 조용한 스키마 드리프트를 유발합니다. 소비자는 경계를 넘나드는 데이터를 검증할 수 없으며, 감사자는 송신자와 수신자 간의 호환성을 검증할 수 없습니다.

**해결 방법.** 경계를 교차하는 모든 타입을 타입이 지정된 `WireEncoding`(`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, 또는 `MsgPack` — 정당한 사유 없는 `RawBytes`는 피함)과 짝지어진 선언된 `MessageType`(예: `core.architecture.types`의 `MessageType.TypedMessage(name, schema_hash)`)으로 경계의 `messages_in` / `messages_out` 목록에 추가하십시오.

---

## AP-014 — UnauthenticatedCrossing {#ap-014}

**심각도:** 오류 · **단계:** arch-check · **밴드:** ontology

**술어.** `boundary.physical_layer == BoundaryPhysicalLayer.NetworkLayer ⇒ BoundaryInvariant.AuthenticatedFirst ∈ boundary.invariants`(`DiagnosticContext.network_boundaries_without_auth`를 통해 검사됨). 모든 네트워크 경계는 `BoundaryInvariant.AuthenticatedFirst`를 선언해야 합니다.

**중요한 이유.** 선인증(authenticated-first)이 없는 네트워크 트래픽은 신뢰 경계를 넘어 미인증 명령을 허용합니다. 이 검사는 페이로드 처리 전 피어 인증을 명시적인 아키텍처 요구사항으로 만듭니다.

**해결 방법.** 경계의 `invariants` 목록에 `BoundaryInvariant.AuthenticatedFirst`를 추가하고 해당하는 인증 메커니즘(mTLS, TLS 클라이언트 인증서, OAuth2 베어러 토큰, 또는 SPIFFE 신원)을 연결하십시오.

---

## AP-015 — DeterministicViolation {#ap-015}

**심각도:** 오류 · **단계:** arch-check · **밴드:** ontology

**술어.** `DiagnosticContext.deterministic_violations.is_empty()`. `@deterministic` 어노테이션이 붙은 모든 함수는 비결정적 프리미티브(시스템 시간, 난수 생성, 파일시스템 mtime, 또는 네트워크 순서)를 호출해서는 안 됩니다.

**중요한 이유.** `@deterministic` 함수는 리플레이 검증과 결정론적 시뮬레이션 테스팅(DST)을 뒷받침합니다. 실행, 호스트 및 클록 도메인 전반에 걸쳐 출력이 입력과 시드의 순수 함수여야 합니다.

**해결 방법.** `@deterministic`을 제거하거나, 비결정적 의존성을 [컨텍스트](../../language/context-system)(`using [Clock, Rng]`) 또는 매개변수로 명시적으로 주입하고 테스트에서 결정론적 구현을 제공하십시오.

---

## AP-016 — CapabilityDuplication {#ap-016}

**심각도:** 오류 · **단계:** arch-check · **밴드:** ontology

**술어.** `forall c : Linear ∈ Shape.requires. multiplicity(c, Shape.exposes ∪ uses(cog)) ≤ 1`(`DiagnosticContext.linear_capability_duplications`를 통해 검사됨). 선형 권한(`@quantity(1)`)은 바인딩당 최대 한 번만 소비될 수 있습니다.

**중요한 이유.** 선형성은 다중성 1입니다. 선형 권한을 두 번 사용하는 것은 새로운 권한을 위조하는 것과 같으며, ATS-V 리소스 회계를 뒷받침하는 부분구조 논리(substructural-logic) 규율을 위반합니다.

**해결 방법.** 권한을 한 번만 소비하거나, 복제가 허용되는 경우 바인딩을 `@quantity(1)`에서 `@quantity(omega)`로 승격하거나, 리소스가 분할을 지원한다면 명시적 분할 결합자(split combinator)를 사용하십시오.

---

## AP-017 — OrphanCapability {#ap-017}

**심각도:** 경고 · **단계:** arch-check · **밴드:** ontology

**술어.** `forall c : Relevant ∈ Shape.requires. exercised(c, body(cog))`(`DiagnosticContext.relevant_capability_orphans`를 통해 검사됨). `requires`에 선언된 유관(relevant) 권한은 cog 본문에서 최소 한 번 이상 행사되어야 합니다.

**중요한 이유.** 유관 권한은 최소 1회 사용 계약을 수반합니다. 사용되지 않는 유관 권한은 죽은 코드(dead code)이거나 cog가 실제로 필요로 하는 것보다 과장된 오래된 `requires` 선언임을 시사합니다.

**해결 방법.** `requires`에서 고아 권한을 제거하거나, 본문에 누락된 소비 지점을 추가하십시오.

---

## AP-018 — MissingHandoff {#ap-018}

**심각도:** 오류 · **단계:** post-arch · **밴드:** ontology

**술어.** 모든 합성 `A ⊗ B`에 대해 `B.requires ⊆ A.exposes`(`DiagnosticContext.composition_handoff_gaps`를 통해 검사됨). `composes_with`의 피어 cog가 요구하는 모든 권한은 인계(handoff) 과정에서 노출되어야 합니다.

**중요한 이유.** 피어가 송신 cog에서 노출하지 않는 권한을 요구하면 합성 `A ⊗ B`는 타입 검사를 통과할 수 없으며, 기록되지 않은 인계는 감사자로부터 권한 흐름을 숨깁니다.

**해결 방법.** `exposes`에 누락된 권한을 추가하거나, `composes_with`에서 해당 피어를 제거하고 인계를 제공하는 중간 cog를 거치도록 경로를 변경하십시오.

---

## AP-019 — FoundationDowngrade {#ap-019}

**심각도:** 오류 · **단계:** post-arch · **밴드:** ontology

**술어.** `forall (A → ... → B) ∈ proof_chain. A.foundation.strength ≥ B.foundation.strength ∨ exists bridge(A, B)`(`DiagnosticContext.foundation_downgrades`를 통해 검사됨). 직접 또는 추이적 증명 체인은 명시적인 함자-브리지 없이 단계 간에 기반을 조용히 하향 조정해서는 안 됩니다.

**중요한 이유.** 기반이 엄격히 더 약한 피어와 합성하면 핵심 증명이 조용히 강등됩니다. 추이적 사례에서 `Cubical → HoTT → ZFC`와 같은 다중 홉 체인은 국소적으로는 그럴듯해 보일 수 있지만 종단 간(end-to-end) 기반은 여전히 하락하게 됩니다.

**구현.** 이 검사는 직접 1-홉 간선 표면과 `verum_kernel::arch_transitive::for_each_transitive_peer`가 뒷받침하는 추이적 계층 모두에서 실행됩니다. 간접 위반은 `depth ≥ 2`와 함께 `PhaseInputs.foundation_downgrades`에 나타나며, AP-019 검사기는 두 출처를 모두 소비합니다. [감사 프로토콜 → 추이적 피어 해석 계층](../audit-protocol#10-the-transitive-peer-resolution-layer)을 참고하십시오.

**해결 방법.** `@framework(bridge_corpus, ...)` 또는 `@arch_corpus(foundation_bridges: [...])`를 통해 인용되는 함자-브리지를 추가하거나, 증명 체인 전반을 호환되는 기반으로 정렬하십시오.

---

## AP-020 — TimeBoundLeakage {#ap-020}

**심각도:** 오류 · **단계:** arch-check · **밴드:** ontology

**술어.** `forall c : TimeBound ∈ Shape.requires. exercised_within(c.until, c)`(`DiagnosticContext.time_bound_leaks`를 통해 검사됨). `Capability.TimeBound`는 선언된 TTL이 지난 후 사용되어서는 안 됩니다.

**중요한 이유.** 선언된 만료 기한이 지난 시간 제한(time-bound) 권한을 사용하는 것은 권한 수명 측면에서 해제 후 사용(use-after-free)과 같습니다. 발행자는 호출 지점이 실행되기 전에 해당 권리가 만료될 것이라고 가정했습니다.

**해결 방법.** 발행 스코프를 좁히거나 사용 창을 포함하도록 TTL을 조정하거나, 늦은 연산을 새로운 시간 제한 권한을 획득하는 별도의 cog로 분리하십시오.

---

## AP-021 — PersistenceMismatch {#ap-021}

**심각도:** 경고 · **단계:** arch-check · **밴드:** ontology

**술어.** `forall c : Persist ∈ Shape.requires. durable(operations_under(c))`(`DiagnosticContext.persistence_mismatches`를 통해 검사됨). `Capability.Persist` 선언은 영속성 있는 의미론을 가진 연산에 대응해야 합니다.

**중요한 이유.** 인메모리 버퍼 쓰기에 대해 `Capability.Persist(PersistenceMedium.Disk(path))`(또는 `capability_persist_disk(path)`)를 선언하면 내구성 보장이 과장됩니다. 프로세스 종료 시 상태가 사라짐에도 불구하고 감사 연대기에는 지속적 영속성으로 기록됩니다.

**해결 방법.** 해당 연산에 내구성 장벽(fsync, 데이터베이스 커밋, 또는 내구성 있는 로그 추가)을 추가하거나, `Persist`를 `Write`와 같은 비영속 권한으로 대체하십시오.

---

## AP-022 — CapabilityLaundering {#ap-022}

**심각도:** 오류 · **단계:** post-arch · **밴드:** ontology

**술어.** `DiagnosticContext.capability_laundering_chain_length < 2`. 각 홉별 명시적 정당화 없이 중간 cog들을 거치는 다중 홉 권한 상승 체인(예: `Escalate → Persist → Network`)은 거부됩니다.

**중요한 이유.** 권한 세탁(capability laundering)은 다중 홉 권한 상승의 아키텍처적 유사체입니다. 체인의 끝에서 행사되는 실질적 권한이 어떤 단일 선언이 명시적으로 정당화하는 범위를 초과하게 됩니다.

**해결 방법.** 송신 cog의 `composes_with` / `exposes` 목록과 수신 cog의 `requires` 목록에 각 권한 상승 홉을 명시하거나, 체인을 검토 가능한 단일 권한 상승 지점으로 축소하십시오.

---

## AP-023 — FoundationForgery {#ap-023}

**심각도:** 오류 · **단계:** post-arch · **밴드:** ontology

**술어.** `DiagnosticContext.foundation_forgeries.is_empty()` — `Shape.foundation`은 cog 내부의 `@framework(...)` 선언이 인용하는 공리 코퍼스와 일치해야 합니다.

**중요한 이유.** ZFC를 요구하는 공리를 인용하면서 `foundation: Foundation.Hott`를 선언하는 cog는 잘못된 메타이론적 우주로부터 가정을 가져오게 되어 국소 증명 코퍼스를 비일관적으로 만듭니다.

**해결 방법.** 인용된 코퍼스를 선언된 기반과 일치시키거나, `Shape.foundation`을 인용된 코퍼스에 맞게 변경하거나, 명시적인 기반 브리지를 삽입하십시오.

---

## AP-024 — TransitiveLifecycleRegression {#ap-024}

**심각도:** 오류 · **단계:** post-arch · **밴드:** ontology

**술어.** `forall path = (A_1 → ... → A_n) ∈ citation_chain. A_1.lifecycle.rank() ≤ A_n.lifecycle.rank()`. cog는 엄격히 더 낮은 생명주기 등급의 아티팩트를 추이적으로 인용해서는 안 됩니다(도달 가능한 어떤 종단 cog라도 `lc.rank() < self_rank`를 만족할 때마다 위반이 발동합니다). 이는 [AP-009 LifecycleRegression](./classical.md#ap-009)을 다중 홉 체인으로 확장한 것입니다.

**중요한 이유.** 가설 `[H]`나 해석 `[I]`를 인용하는 조건부 `[C]`를 인용하는 정리 `[T]`는 직접 인용이 무해해 보이더라도 여전히 증명되지 않은 토대 위에 놓여 있습니다.

**구현.** 순환 방지 및 `MAX_TRANSITIVE_DEPTH = 32`를 갖춘 `Session.arch_shape_registry` 상의 깊이 우선 순회기인 `verum_kernel::arch_transitive::resolve_transitive_lifecycle_regressions`를 통해 검사됩니다. 깊이 1의 퇴행은 AP-009가 포착하며, 다중 홉 체인(`depth ≥ 2`)은 중간 cog 경로가 보존된 채 `PhaseInputs.transitive_lifecycle_regressions`에 나타납니다.

**해결 방법.** 체인의 모든 연결 고리를 최소한 인용하는 아티팩트 등급 이상으로 성숙시키거나, 인용하는 의존성을 철회/강등하십시오.

---

## AP-025 — DeclarationDrift {#ap-025}

**심각도:** 경고 (AT-5 잘못된 형식의 `consumes` 항목에 대해서는 오류) · **단계:** arch-check · **밴드:** ontology

**술어.** `Shape == infer_shape(body(cog))`(`DiagnosticContext.declaration_drift`를 통해 검사됨), 그리고 `Shape.consumes`의 모든 항목은 `unit ∈ {bytes, ops, ms, ns}`인 `<resource>/<positive_int> <unit>` 형식과 일치해야 합니다(`Error` 심각도로 `AP-025`를 발생시키는 `check_consumes_format_v`에 의해 검사됨).

**중요한 이유.** 선언 드리프트는 `@arch_module(...)` 지문이 본문이 실제로 수행하는 작업과 불일치함을 의미합니다 — 즉, 사용된 권한을 누락했거나(숨겨진 표면) 사용되지 않는 권한을 주장한 것(오래된 발자국)입니다. 자유 형식의 `consumes` 문자열 역시 하류 리소스 회계를 망가뜨립니다.

**해결 방법.** 추론된 형상과 일치하도록 `@arch_module(...)`을 업데이트(또는 선언에 맞게 본문을 조정)하고, 모든 `consumes` 항목을 정규 형식(예: `"randomness/16384 bytes"` 또는 `"compute/1000000 ops"`)으로 다시 작성하십시오.

---

## AP-026 — FoundationContentMismatch {#ap-026}

**심각도:** 오류 · **단계:** arch-check · **밴드:** ontology

**술어.** `forall (construct, f) ∈ DiagnosticContext.foreign_foundation_constructs. f.directly_subsumed_by(&Shape.foundation)`. 본문에서 사용되는 모든 기반 고유 구문(construct)은 cog의 선언된 기반 또는 그에 의해 직접 포섭되는 기반(항등, `Mltt → Cic`, `Hott → Cubical`)에 속해야 합니다.

**중요한 이유.** AP-023이 선언 대 코퍼스 수준에서 기반 위조를 검사하는 반면, AP-026은 본문 자체 내부의 이질적인 기반 구문(예: 브리지 없이 HoTT 선언 cog 내부에서 CIC 전용 제거자 사용)을 포착합니다.

**해결 방법.** 해당 구문에 대한 기반 브리지를 삽입하거나, `Shape.foundation`을 이를 포섭하는 기반으로 변경하거나, 선언된 기반에 고유한 구문을 사용하여 본문을 다시 작성하십시오.

---

## CVE 서술 위생 밴드 (AP-033 .. AP-040) {#cve-articulation-hygiene-band-ap-033--ap-040}

CVE 서술 위생(articulation-hygiene) 밴드는 [CVE-아키텍처](../cve/overview.md)의 핵심 개념을 작동화합니다: [E 축의 세 가지 의미](../cve/three-axes.md#three-senses), [7기호 서술 규율](../cve/seven-symbols.md), [인지 기질(substrate) 공개](../cve/overview.md#substrate-disclosure), [형식 앵커링 경계](../cve/overview.md#anchoring-disclosure), [선언된 목적을 통한 감사 종료](../cve/overview.md#purpose-disclosure), L6 레지스터 규율, 그리고 자기 참조를 위한 연산자-및-고정점 규칙. AP-040은 [아키텍처 개정 불변식 **R4**](../cve/architectural-revisions.md)를 강제합니다.

이 밴드의 패턴은 **arch-check**(`Shape.lifecycle` 및 `Shape.declarations`를 검사하는 cog별 술어) 또는 **post-arch**(그래프 및 연대기 검사) 단계에서 발동합니다.

---

## AP-033 — RetractedCitationUse {#ap-033}

**심각도:** 오류 · **단계:** post-arch · **밴드:** cve-ah

**술어.** `¬ matches(Shape.lifecycle, Lifecycle.Retracted(..)) ⇒ forall (_, lc) ∈ DiagnosticContext.cited_lifecycles. ¬ matches(lc, Lifecycle.Retracted(..))`. 활성(철회되지 않은) cog는 `[✗]` `Lifecycle.Retracted` cog를 인용할 수 없습니다.

**중요한 이유.** [AP-009 LifecycleRegression](./classical.md#ap-009)과 구분됩니다. AP-009는 일반적인 등급 퇴행에 발동하고, AP-033은 인용하는 등급과 무관하게 특히 `[✗]` 인용에 대해 발동합니다. 철회의 사유(reason) 필드는 핵심적이며, [cve-architecture spec §3.5](../cve/seven-symbols.md#37-retracted--withdrawn)에 따라 조용한 인용은 감사 연대기에서 부정적 예시의 역할을 무력화합니다.

**해결 방법.** 인용을 제거하거나, 철회 기록에 선언된 대체 아티팩트로 마이그레이션하십시오.

---

## AP-034 — HypothesisWithoutMaturationPlan {#ap-034}

**심각도:** 엄격 모드에서 오류, 그 외에는 경고 · **단계:** arch-check · **밴드:** cve-ah

**술어.** `matches(Shape.lifecycle, Lifecycle.Hypothesis(..)) ⇒ DiagnosticContext.has_plan_attribute`.

**중요한 이유.** [cve-architecture spec §3.5](../cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)에 따라, `[H]` 가설(Hypothesis)은 서술된 성숙 경로에 대한 구조적 약속을 수반합니다. `@plan(...)`이 없으면 cog는 작동상 `[I]` 해석(Interpretation) — 즉 인정되지 않은 CVE 위반자 — 으로 격하됩니다.

**해결 방법.** cog에 `@plan(target: "...", milestones: [...])`를 추가하거나, 명시적으로 `Lifecycle.Interpretation("...")`로 강등하십시오.

---

## AP-035 — InterpretationInMatureCorpus {#ap-035}

**심각도:** 오류 · **단계:** arch-check · **밴드:** cve-ah

**술어.** `matches(Shape.lifecycle, Lifecycle.Interpretation(..)) ⇒ ¬ Shape.strict ∧ ¬ DiagnosticContext.in_mature_corpus`.

**중요한 이유.** [cve-architecture spec §3.4 + §6.7 L6](../cve/seven-layers.md#9-l6--the-frame-itself)에 따라, 성숙하거나 엄격한 코퍼스에는 `[I]` 항목이 전혀 없어야 합니다. `[I]` 상태는 형식화 계획 없이 세 가지 CVE 축이 모두 부재함을 나타냅니다. 모든 `[I]`는 증명하거나(`[T]`/`[C]`), `@plan(...)`과 함께 `[H]`로 강등하거나, cog를 제거하여 닫으십시오.

**해결 방법.** 엄격하거나 성숙한 코퍼스 내부에 `[I]` 항목을 남겨두지 말고 위의 세 가지 변환 중 하나를 적용하십시오.

---

## AP-036 — ObserverImpersonation {#ap-036}

**심각도:** 오류 · **단계:** post-arch · **밴드:** cve-ah

**술어.** `DiagnosticContext.observer_role_register_mismatches.is_empty()`. 감사 연대기에서 관찰자 태그가 붙은 모든 출력(emit)은 단언 레지스터가 선언된 관찰자 역할과 일치해야 합니다.

**중요한 이유.** [cve-architecture spec §6.7 L6 + §16](../cve/articulation-hygiene.md)에 따라, 관찰자 역할 간의 레지스터 충돌(예: `Auditor` 또는 `Architect` 레지스터의 아키텍처 형상 주장에 `EndUser` 단언이 부착됨)은 감사 연대기에 조용한 결함을 유입시킵니다. [AP-029 MissedAdjoint](./mtac.md#ap-029)와 구분됩니다. AP-029는 쌍을 이루지 않은 리팩터링에 발동하며, AP-036은 연대기 산문에서의 관찰자/레지스터 불일치에 발동합니다.

**해결 방법.** 단언 내용과 일치하도록 관찰자 역할을 좁히거나, 단언이 포괄하는 계층을 명시하도록 단언을 한정하십시오. 이는 서술 검토 기준이며, `verum audit --bundle`이 이 속성에 대한 보편적인 L6 증명을 확립하는 것은 아닙니다.

---

## AP-037 — BoundlessAudit {#ap-037}

**심각도:** 오류 · **단계:** arch-check · **밴드:** cve-ah

**술어.** `Shape.strict ⇒ Shape.declarations.is_some() ∧ Shape.declarations.purpose.is_some()`.

**중요한 이유.** [cve-architecture spec §14.6](../audit-protocol.md#purpose-termination)에 따라, 감사는 선언된 `Purpose`에 상대적으로 종료됩니다. 목적 선언이 없으면 프로토콜에 정지 기준이 없어 끝없는 다듬기 작업으로 변질됩니다.

**해결 방법.** `@arch_module(declarations: ...)` 내부에 `Purpose`를 추가하십시오:

```verum
@arch_module(
    strict: true,
    cve_closure_C: "my_app.service.new",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum test",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role: "order_validation",
            k_min: CveThresholdK.FullWitness,        // or TypedSchema, ReferenceImplBounded
            v_min: CveThresholdV.TypecheckPlusTests, // or FullFormalProof, NamedCertification
            e_min: CveThresholdE.StructurallyReady,  // or DeployedInOneEnv, FunctorialOnly
        }),
        ..shape_declarations_empty()
    },
)
module my_app.service;
```

---

## AP-038 — ImplicitSubstrate {#ap-038}

**심각도:** 오류 · **단계:** arch-check · **밴드:** cve-ah

**술어.** `(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ Shape.strict) ⇒ Shape.declarations.substrate.is_some()`.

**중요한 이유.** [cve-architecture spec §1.5](../cve/overview.md#substrate-disclosure)에 따라, 인지 기질(cognitive substrate)을 선언하는 것은 운영 위생의 일부입니다 — CVE는 자신을 중립적이고 보편적인 장치로 제시하지 않고 자신의 분석 모드를 공개합니다.

**해결 방법.** `@arch_module(declarations: ...)`에 `substrate`를 추가하십시오:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "my_app.proof.witness",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        // ... or HolisticRelational, ActionCentric, TraditionTransmitting
        ..shape_declarations_empty()
    },
)
module my_app.proof;
```

---

## AP-039 — AnchoringOverextension {#ap-039}

**심각도:** 엄격 모드에서 오류, 그 외에는 경고 · **단계:** arch-check · **밴드:** cve-ah

**술어.** `(matches(Shape.lifecycle, Lifecycle.Theorem(..)) ∧ ¬ in_chl_domain(Shape.foundation)) ⇒ Shape.declarations.anchoring.is_some()`.

CHL 도메인은 `{ZfcTwoInacc, Cic, Mltt, Hott, Cubical, Eff}`이며, `CustomFoundation(name, corpus)`는 CHL 도메인 **외부**입니다.

**중요한 이유.** [cve-architecture spec §4.5](../cve/overview.md#anchoring-disclosure)에 따라, Curry-Howard-Lawvere 앵커링 너머(오토마타 이론, 제어 이론, 분산 프로토콜, 함수형 시스템, 제도 설계)로 CVE 법칙을 확장하려면 명시적 선언이 필요하며, 이를 통해 아티팩트가 자신이 충족하지 못하는 CHL 의미론을 조용히 상속받지 않도록 합니다.

**해결 방법.** `Lifecycle.Theorem(...)` cog가 CHL 이외의 사용자 정의 기반 아래에서 동작할 때마다 `ShapeDeclarations` 내부에 `anchoring`을 제공하십시오. `verum_kernel::arch_parse::parse_foundation`은 현재 `@arch_module(foundation: ...)`에서 여섯 개의 표준 CHL 단독 배리언트(`ZfcTwoInacc`, `Hott`, `Cubical`, `Cic`, `Mltt`, `Eff`)만 허용하고 `CustomFoundation(...)`은 `ArchParseError.UnknownVariant`로 거부하므로, 사용자 정의 기반은 `ModuleShape` 상에서 프로그래밍 방식으로 구성(또는 어트리뷰트 선언과 함께 `@framework(<corpus>, "<citation>")`를 통해 인용)합니다:

```verum
mount core.architecture.types.{
    FormalAnchoring, Foundation, Lifecycle, ModuleShape,
    ShapeDeclarations, shape_declarations_empty,
    shape_default_for_unannotated,
};

public fn automaton_shape() -> ModuleShape {
    ModuleShape {
        lifecycle:  Lifecycle.Theorem("v1.0"),
        foundation: Foundation.CustomFoundation("automata", "dfa_corpus"),
        declarations: Maybe.Some(ShapeDeclarations {
            anchoring: Maybe.Some(FormalAnchoring.AutomataTheory),
            // ... or ControlTheory, DistributedProtocols, FunctionalSystems,
            //     InstitutionalDesign, CustomAnchoring("...")
            ..shape_declarations_empty()
        }),
        ..shape_default_for_unannotated()
    }
}
```

외부 코퍼스가 CHL 외부에 존재하는 모듈에서 `@arch_module(...)`을 사용할 때는 `@framework(dfa_corpus, "...")`를 부착하고 어트리뷰트에 직접 `declarations: ShapeDeclarations { anchoring: Maybe.Some(FormalAnchoring.AutomataTheory), ..shape_declarations_empty() }`를 선언하십시오.

---

## AP-040 — SelfReferenceWithoutOperator {#ap-040}

**심각도:** 엄격 모드에서 오류, 그 외에는 경고 · **단계:** arch-check · **밴드:** cve-ah

**술어.**
`(self_path ∈ shape.composes_with
   ∨ ∃ c ∈ shape.exposes ∪ shape.requires.
       capability_target_text(c) ⊇ self_path)
⟹ shape.declarations.self_reference.is_some()`,
여기서 `self_path`는 cog의 정규화된 모듈 경로(`DiagnosticContext.self_module_path`, 비어 있으면 탐지를 건너뜁니다)입니다.

**중요한 이유.** [cve-architecture spec §16](../cve/articulation-hygiene.md#self-reference-spec) 서술 위생에 따라, 모든 자기-X(self-X) 주장은 인용된 고정점-부류 정리와 함께 `(연산자 T_X, 고정점 Fix(T_X))`로 재서술되어야 합니다. 증거 없는 단순 자기-X 단언(`composes_with`에서 자기 자신을 인용하거나 권한에서 자신의 경로를 대상으로 삼는 cog)은 건전하지 못한 순환 구성과 구별할 수 없습니다. AP-040은 [아키텍처 개정 불변식 **R4**](../cve/architectural-revisions.md#7-open-invariants)를 강제합니다.

**탐지 범위.** 이 검사는 세 가지 텍스트 표면을 검사합니다:

1. `shape.composes_with` — 직접 자기 인용.
2. `shape.exposes` 및 `shape.requires` — 대상 텍스트에 `self_path`가 포함된 `Read`/`Write` 리소스 태그 및 `CustomCapability` 태그:
   - `synarc.governance.constitution`이 선언한 `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`.
   - 경로가 `<self>`와 일치하는 cog가 선언한 `Capability.CustomCapability("synarc:holon/<self>")`.
3. 이 검사는 의미론적 검사가 아니라 **문자열 수준** 검사이며, 다중 cog 순환은 [AP-003 `DependencyCycle`](./classical.md#ap-003)이 포착합니다.

**해결 방법.** `core.architecture.types`의 `FixpointClass` 스마트 생성자 중 하나(`verum_kernel::arch_parse::parse_fixpoint_class`로 파싱됨)를 사용하여 `@arch_module(...)`에 `declarations.self_reference: Maybe.Some(...)`를 추가하십시오:

```verum
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "path.to.operator_cog",     // T_X
            fixed_point:    "path.to.fixed_point_cog",  // Fix(T_X)
            fixpoint_class: fixpoint_class_banach(),
            // or fixpoint_class_tarski() / fixpoint_class_adamek()
            // or fixpoint_class_custom_fixpoint("citation")
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

`FixpointClass`는 레코드 `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }`이며, 스마트 생성자는 `Fix(T_X)`의 존재성(및 해당하는 경우 유일성)을 해제하는 정리를 선택합니다:

| 스마트 생성자 | `FixpointTheorem` | 범주 및 자기사상(endomorphism) 부류 |
|---|---|---|
| `fixpoint_class_banach()` | `Banach` | `CompleteMetricSpace` · `Contracting` |
| `fixpoint_class_tarski()` | `Tarski` | `CompleteLattice` · `Monotone` |
| `fixpoint_class_adamek()` | `Adamek` | `CocompleteCategory` · `ContinuousFunctor` |
| `fixpoint_class_custom_fixpoint(citation)` | `Custom(citation)` | 사용자 인용 정리 (`@framework(...)` 필요) |

연산자 cog는 생명주기 ≥ `Conditional`을 가져야 하며 인용된 고정점-부류 의무를 해제해야 합니다.

**실행 예시.** 증거가 없는 헌법 개정 cog 대 증거가 있는 헌법 개정 cog:

```verum
// Triggers AP-040 in strict mode:
@arch_module(
    composes_with: ["synarc.governance.constitution"],  // SELF
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    // declarations omitted
)
module synarc.governance.constitution;
```

```verum
// Admitted (constitution as fixed point of amendment operator):
@arch_module(
    composes_with: ["synarc.governance.constitution"],
    strict:        true,
    cve_closure_C: "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E: "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "synarc.governance.amendment_operator",
            fixed_point:    "synarc.governance.constitution",
            fixpoint_class: fixpoint_class_banach(),
        }),
        ..shape_declarations_empty()
    },
)
module synarc.governance.constitution;
```

두 번째 형식은 단순한 자기-X를 바나흐(Banach) 고정점 정리 하의 `synarc.governance.amendment_operator`의 유일한 고정점으로 재서술합니다. 개정-연산자 cog는 축소 계수(contraction-coefficient) 상계를 해제하며, 증거가 존재하므로 AP-040은 해당 cog를 허용합니다.

---

## 함께 보기 {#see-also}

- [안티패턴 카탈로그 개요](./overview.md) — 전체 46개 항목 표와 증명 정직성 밴드(AP-041..AP-046)가 포함된 색인 페이지.
- [권한 / 합성 코어 (AP-001..AP-010)](./classical.md)
- [양상-시간 안티패턴 (AP-027..AP-032)](./mtac.md)
- [반사 탑](../../verification/reflection-tower) — AP-011 (`LAbs`)을 뒷받침하는 MSFS 정리 5.1.
- [3단계 참조 모델](../../language/memory-model) — AP-016 `CapabilityDuplication`과 관련된 부분구조 규율.
- [CVE 개요](../cve/overview.md) — CVE-AH 밴드(AP-033..AP-040)에 의해 작동화되는 프리미티브.
- [감사 프로토콜 — Purpose를 통한 종료](../audit-protocol.md#purpose-termination) — AP-037을 위한 종료 규율.
- [서술 위생 — 자기 참조](../cve/articulation-hygiene.md#self-reference-spec) — AP-040 배후의 연산자+고정점 규율.
- [아키텍처 개정 연대기 — R4 폐포](../cve/architectural-revisions.md) — AP-040이 강제하는 불변식.
