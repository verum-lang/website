---
sidebar_position: 91
title: "적대적 위협 모델링 — 차단된 공격 벡터"
description: "ATS-V 아키텍처 타입 시스템에 대한 열 가지 명시적 공격 벡터(표면 5종 + CVE-AH 대역 5종), 이를 무력화하는 폐쇄 공리, 그리고 카탈로그 이면의 적대적 위협 모델링 규율입니다."
slug: "/ko/docs/architecture-types/red-team"
locale: "ko"
canonicalId: "architecture-types/red-team"
canonicalSha256: "38ef85c6c9fc530c"
---

# 적대적 위협 모델링 — 차단된 공격 벡터 {#adversarial-threat-modelling-closed-attack-vectors}

정직한 실수를 잡아내는 타입 시스템은 필요조건이지만 충분조건은 아닙니다.
`@arch_module(...)` 선언을 작성하는 공격자는 경계를 탐색할 것입니다.
어떤 검사가 표면만으로 결정 가능한지, 어떤 검사가 커널 상태에 의존하는지,
그리고 어떤 검사가 조용히 빠져 있는지를 파고듭니다. 이 문서는 ATS-V에 대한
열 가지 표준 공격 벡터 — 표준 표면에 대한 다섯 가지(AT-1..AT-5)와
[CVE-아키텍처](./cve/overview.md)의 핵심 개념에 대한 다섯 가지(AT-6..AT-10) — 와
이를 무력화하는 폐쇄 공리(closure axiom), 그리고 새로운 벡터를 열거하는 데
사용되는 위협 모델링 규율을 문서화합니다.

## 공격 벡터 AT-1 — Capability 온톨로지 위조 {#attack-vector-at-1-capability-ontology-forgery}

**설정.** 악의적인 cog가 등록되지 않은 사용자 정의 capability를 선언합니다:

```verum
@arch_module(
    exposes: [
        Capability.Custom("admin"),
    ],
)
module evil.cog;
```

`core.architecture.types`에서 사용자 정의 capability는
`Capability.CustomCapability(Text)`를 사용하며, 커널 측에서는
`CapabilitySchema` 레코드(`description`, `transfers_privilege`, `subsumed_by`)를
가진 `verum_kernel::arch::Capability::Custom { tag, schema }`로 미러링됩니다. 파싱 시점에
`@arch_module(...)`은 `Capability.Custom("admin")`(및 인식되지 않은 모든
capability 표현식)을 보수적 스키마 기본값(`transfers_privilege: false`)을 가진
`verum_kernel::arch::Capability::Custom`으로 파싱합니다.

**폐쇄 없이 작동할 수 있는 이유.** 커널 파서는 소스가 사용자 정의 태그를
제공할 때 보수적인 기본값으로 스키마를 채우지만, 레지스트리에 대해 `tag`를
검증하지는 않습니다. 합성 검사 `B.requires ⊆ A.exposes`가 태그 이름으로
사용자 정의 capability를 일치시키기 때문에, 동일한 미등록 `"admin"` 태그를
요구하는 하위 cog가 아무런 경고 없이 합성될 수 있어 임의의 사용자 정의
capability 이름이 온톨로지 검토를 우회할 수 있게 됩니다.

**폐쇄.** `core.architecture.anti_patterns`의 공리
`kernel_arch_capability_ontology_check`(`verum_kernel::arch_anti_pattern`의
`check_capability_ontology_v`로 구현됨)는 모든 사용자 정의 capability 태그가
`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`(또는
제공된 코퍼스 확장 레지스트리)에 존재할 것을 요구합니다. 미등록 태그는
`strict` 여부와 무관하게 ATS-V 단계에서 `AP-001 CapabilityEscalation`
(`ATS-V-AP-001`, `Severity.Error`)으로 표면화됩니다.

## 공격 벡터 AT-2 — CVE 없는 Theorem {#attack-vector-at-2-theorem-without-cve}

**설정.** cog가 다음과 같이 선언합니다:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: false,            // 소프트 모드
    // cve_closure_C, cve_closure_V_strategy, cve_closure_E 생략됨
)
module honest_looking.cog;
```

`[T]` Theorem 상태는 모든 리뷰어와 이 cog를 인용하는 모든 cog에게
"완전히 증명됨, 핵심 기반(load-bearing)"임을 전달합니다(`AP-009`는 `Theorem`을
최고 순위로 취급하므로, 하위 순위 cog는 이에 안전하게 의존할 수 있습니다).

**폐쇄 없이 작동할 수 있는 이유.** 기본 `AP-010 CveIncomplete` 검사는
`strict: true`일 때만 치명적 오류(hard error)를 발행합니다. 소프트 모드에서는
누락된 CVE 축이 경고로만 남아 빌드가 통과하게 됩니다. 소프트 모드 경고를
간과한 리뷰어는 세 가지 CVE 축 — 구성적 증거(Constructive witness), 검증 가능
전략(Verifiable strategy), 실행 가능 산출물(Executable artefact) — 이 모두
비어 있는 `[T]` 주장을 녹색 빌드로 통과시키게 됩니다.

**폐쇄.** 공리 `kernel_arch_theorem_cve_required`
(`check_theorem_cve_required_v`로 구현됨)는 `strict` 플래그와 무관하게
완전한 CVE 폐쇄 삼중쌍이 결여된(`closure_degree < 3`) 모든
`Lifecycle.Theorem(...)` 선언에 대해 `AP-010 CveIncomplete`를
`Severity.Error`로 격상합니다. `Theorem`이 완전한 CVE+ 폐쇄를 함의한다는
의미론적 제약이 엄격도 토글보다 우선합니다.

## 공격 벡터 AT-3 — Yoneda 동치 위조 {#attack-vector-at-3-yoneda-equivalence-forgery}

**설정.** cog가 선별된 단일 합의를 근거로 두 shape가 동치라고 주장하는
Yoneda 판정을 제출합니다:

```verum
fn forged_verdict(auditor_view: ShapeObservation) -> YonedaVerdict {
    YonedaVerdict {
        schema_version: 1,
        agreements: [
            ObserverAgreement {
                observer: Observer.Auditor("compliance"),
                status: AgreementStatus.Agree,
                base_observation: auditor_view,
                alt_observation: auditor_view,
            },
        ],
        equivalent: true,
        disagreement_count: 0,
    }
}
```

`Auditor` 관찰자는 전체 shape를 투영하므로 그 합의는 구조적으로 강력합니다.
그러나 선별된 단일 관찰자 목록은 여전히 다른 관찰자들(`EndUser`, `PeerCog`,
`Stakeholder`, `Adversary`)의 독립적인 검사를 누락합니다.

**폐쇄 없이 작동할 수 있는 이유.** `YonedaVerdict` 레코드는 임의의
`ObserverAgreement` 항목 목록을 허용합니다. 빈 목록은
`yoneda_verdict_equivalent_predicate`에 의해 `equivalent: false`를 산출하지만,
`equivalent: true`를 가진 단일 요소 목록은 구조적으로 올바른 타입을 갖습니다.

**폐쇄.** 공리 `kernel_arch_yoneda_canonical_roster_complete`
(`check_yoneda_canonical_roster_complete_v`로 구현됨)는 동치를 주장하는 모든
판정이 표준 5인 관찰자 명단(`end_user`, `peer_cog`, `stakeholder`, `auditor`,
`adversary`) 전체를 포괄할 것을 요구합니다. 불완전한 명단은
`AP-032 YonedaInequivalentRefactor`(`ATS-V-AP-032`, `Severity.Error`)로
표면화됩니다. 이는 `core.architecture.mtac`의 `observer_full_canonical_roster()`와
짝을 이룹니다.

## 공격 벡터 AT-4 — 합성 경로 탐색 {#attack-vector-at-4-composition-path-traversal}

**설정.** cog가 다음과 같이 선언합니다:

```verum
@arch_module(
    composes_with: ["./../some-cog"],
)
module sus.cog;
```

`composes_with` 필드는 shape 레코드 내부에 경로 문법 제한이 없는 `List<Text>`
타입을 가집니다. 공격자는 해석(resolution)이 의도된 모듈 계층 구조를
벗어나는지 탐색하기 위해 경로 탐색(path-traversal) 스타일의 문자열을 제공합니다.

**폐쇄 없이 작동할 수 있는 이유.** ATS-V 자체는 `composes_with`를 불투명한
모듈 이름으로 취급하고 해결된 shape에 대해서만 합성을 검사합니다. 경로 해석은
아키텍처 타입 경계 바깥의 모듈 로더에서 이루어집니다.

**폐쇄 상태.** ATS-V 본래 범위 밖입니다. 모듈 해석 및 경로 탐색 방어는 모듈 로더
(`verum_modules`)에 위치합니다. ATS-V 단계는 `composes_with`의 모든 항목을
조회할 이름으로 취급하며, 조회를 모듈 그래프로 제한하는 것은 로더의 책임입니다.
위협 모델의 완전성을 위해 여기에 문서화합니다.

## 공격 벡터 AT-5 — `consumes` 필드 인젝션 {#attack-vector-at-5-consumes-field-injection}

**설정.** cog가 다음과 같이 선언합니다:

```verum
@arch_module(
    consumes: ["'; DROP TABLE--", "very_legitimate"],
)
module exploit.cog;
```

`consumes: List<Text>` 필드는 자원 소비 항목을 담습니다. 하류 가스(gas) 회계 및
감사 소비자는 임의의 문자열이 아니라 구조화된 `<resource>/<N> <unit>` 항목을
기대합니다.

**폐쇄 없이 작동할 수 있는 이유.** `List<Text>` 항목에 대한 형식 강제가
없다면 `arch_parse`는 임의의 문자열 리터럴을 그대로 받아들여 하류로 전달합니다.

**폐쇄.** 공리 `kernel_arch_consumes_format_check`
(`check_consumes_format_v`로 구현됨)는 각 항목이
`<resource_kind>/<positive_integer> <unit>` 형식과 일치할 것을 요구합니다.
여기서 `<positive_integer>`는 선행 0이 없는 순수 양의 10진 정수이며,
`<unit>`은 닫힌 집합 `{bytes, ops, ms, ns}`에 속해야 합니다. 형식 위반은
하류 소비자가 값을 처리하기 전에 ATS-V 단계에서 `AP-025 DeclarationDrift`
(`ATS-V-AP-025`, `Severity.Error`)로 표면화됩니다.

## 공격 벡터 AT-6 — 철회된 인용 세탁 {#attack-vector-at-6-retracted-citation-laundering}

**설정.** 악의적인 cog가 `[✗] Retracted` 라이브러리 코드를 인용합니다:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    composes_with: ["legacy.crypto.des_v1"],  // Retracted로 선언됨
)
module evil.payment;
```

CVE에 따르면 인용하는 cog는 `[T]` Theorem인 반면, 인용되는 cog는 철회 사유가
기록된 `[✗]` Retracted 상태입니다.

**폐쇄 없이 작동할 수 있는 이유.** `AP-009 LifecycleRegression`은 일반적으로
순위 회귀(`✗`는 순위 0)에 대해 발생하므로, 작성자가 철회된 모듈에 대한 의존성을
제거하는 대신 인용하는 cog를 `[H]`와 같은 더 낮은 수명 주기 순위로 강등시켜
순위 격차를 무마하려 유혹할 수 있습니다.

**폐쇄.** [`AP-033 RetractedCitationUse`](./anti-patterns/articulation.md#ap-033)
(커널 이행 `kernel_arch_retracted_citation_check`, `check_retracted_citation_use`로
구현됨)은 `cited_lifecycles`를 검사하여 철회되지 않은 cog가 `Lifecycle.Retracted(...)`
cog를 인용할 때마다 — 인용하는 cog 자신의 순위와 무관하게 — `Severity.Error`로
거부합니다. 진단은 인용된 철회 cog의 이름을 명시하고 제거하거나 선언된 대체물로
마이그레이션할 것을 지시합니다(오직 다른 `Lifecycle.Retracted(...)` cog만이
철회된 연대기 항목에 연결될 수 있습니다).

## 공격 벡터 AT-7 — 침묵하는 CVE 위반자로서의 Hypothesis {#attack-vector-at-7-hypothesis-as-silent-cve-violator}

**설정.** 연구용 cog가 성숙화 계획 없이 `[H]`를 선언합니다:

```verum
@arch_module(
    lifecycle: Lifecycle.Hypothesis(ConfidenceLevel.High),
    // @plan(...) 애트리뷰트 없음
)
module my_app.experimental.zk_proof;

public fn prove(witness: List<Byte>) -> List<Byte> {
    witness
}
```

하위 cog가 `my_app.experimental.zk_proof`를 인용합니다. `AP-009
LifecycleRegression`은 `[T]`가 `[H]`를 인용하는 것을 거부하지만, 작성자는
검증 가능한 산출물로 나아가는 성숙화 경로를 전혀 제공하지 않은 채 하위 모듈
전반에 `[H]`를 전파할 수 있습니다.

**폐쇄 없이 작동할 수 있는 이유.**
[CVE 7-기호 분류체계](./cve/seven-symbols.md#3-5-h-hypothesis-speculative-with-a-plan)에
따르면, `[H]` Hypothesis는 명시적으로 진술된 성숙화 경로에 대한 **구조적 약정**을
수반합니다. `@plan(...)`이 없으면 해당 cog는 문법적으로는 `[H]`처럼 보이지만
운영상으로는 `[I]` Interpretation(CVE 위반자)과 다름없습니다.

**폐쇄.** [`AP-034 HypothesisWithoutMaturationPlan`](./anti-patterns/articulation.md#ap-034)
(커널 이행 `kernel_arch_hypothesis_plan_check`, `check_hypothesis_without_maturation_plan`으로
구현됨)은 모든 `Lifecycle.Hypothesis(...)` cog를 `DiagnosticContext.has_plan_attribute`와
대조해 검사합니다. `strict: true`일 때는 `Severity.Error`를, `strict: false`일 때는
`Severity.Warning`을 발행하며, 명시적 `@plan(...)` 애트리뷰트를 추가하거나
`Lifecycle.Interpretation("...")`으로 명시적 강등을 수행하도록 요구합니다.

## 공격 벡터 AT-8 — 감사 무한 다듬기 {#attack-vector-at-8-audit-infinite-polish}

**설정.** cog가 `Purpose`를 선언하지 않은 채 엄격 감사 게이트를 호출하기 위해
`strict: true`를 선언합니다:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    strict: true,
    cve_closure_C: "scratch_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "scratch_main",
    // declarations 생략됨 (Maybe.None)
)
module my_app.scratch;
```

선언된 종료 기준이 없으면 연속적인 감사 패스들이 cog가 언제 닫힐 준비가
되었는지에 대한 유계 목표를 갖지 못합니다.

**폐쇄 없이 작동할 수 있는 이유.** [감사 프로토콜 §0](./audit-protocol.md#purpose-termination)에
구체화된 [CVE 감사 종료 규율](./cve/overview.md#purpose-disclosure)에 따르면,
선언된 `Purpose`가 없는 감사는 정지 기준이 없어 끝없는 비평으로 변질됩니다.

**폐쇄.** [`AP-037 BoundlessAudit`](./anti-patterns/articulation.md#ap-037)
(커널 이행 `kernel_arch_boundless_audit_check`, `check_boundless_audit`로 구현됨)은
엄격 모드에서 `declarations` 또는 `declarations.purpose`가 `Maybe.None`인 모든
`ModuleShape`(커널 `Shape`)에 대해 `Severity.Error`로 발생합니다. 해결을 위해서는
설정된 K/V/E 임계값이 충족되면 감사가 종료되도록 `Purpose { role, k_min, v_min, e_min }`를
선언해야 합니다.

## 공격 벡터 AT-9 — 보편 기질 위장 {#attack-vector-at-9-universal-substrate-disguise}

**설정.** cog가 어떤 인지 기질(cognitive substrate) 아래에서 동작하는지 공개하지
않은 채 엄격 모드에서 아키텍처 법칙 지위를 주장합니다:

```verum
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    foundation: Foundation.ZfcTwoInacc,
    strict: true,
    cve_closure_C: "law_witness",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "law_main",
    // declarations.substrate 생략됨
)
module my_app.universal_law;
```

명시적인 기질 공개가 없으면, 엄격한 `[T]` 주장은 CVE의 분석-분해적
(analytic-decompositional) 모드가 본래 적용되지 않는 도메인 전반에서도
보편적으로 적용 가능한 것처럼 보이게 됩니다.

**폐쇄 없이 작동할 수 있는 이유.**
[CVE 인지 기질 공개](./cve/overview.md#substrate-disclosure)에 따르면,
`substrate`를 생략하면 주장이 평가되는 운영 모드가 은폐되어 레지스터 간
오용을 허용하게 됩니다.

**폐쇄.** [`AP-038 ImplicitSubstrate`](./anti-patterns/articulation.md#ap-038)
(커널 이행 `kernel_arch_implicit_substrate_check`, `check_implicit_substrate`로
구현됨)은 `declarations.substrate`가 `Maybe.None`인 모든 엄격 모드
`Lifecycle.Theorem(...)` cog에 대해 `Severity.Error`로 발생합니다.
`CognitiveSubstrate`를 명시적으로 선언하면 주장을 명시된 운영 모드로 경계 짓습니다.

## 공격 벡터 AT-10 — 정박 과확장 {#attack-vector-at-10-anchoring-overextension}

**설정.** cog가 병렬 `FormalAnchoring`을 선언하지 않은 채 사용자 정의
비-CHL 기반 아래에서 비-CHL 도메인(예: 제도적 거버넌스 절차)을 `[T]` Theorem으로
형식화합니다:

```verum
fn institutional_shape() -> ModuleShape {
    let mut s = shape_default_for_unannotated();
    s.lifecycle = Lifecycle.Theorem("v1.0");
    s.foundation = Foundation.CustomFoundation("institutional_design", "governance-rfc");
    s.declarations = Maybe.None;    // FormalAnchoring 선언 없음
    s
}
```

여섯 가지 내장 CHL 기반(`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`, `Eff`)은
Curry-Howard-Lawvere 정박(논리 ↔ 타입 ↔ 범주)에 속합니다. `InstitutionalDesign`,
`ControlTheory`, `AutomataTheory`, `DistributedProtocols`와 같이 CHL 외부에 정박된
도메인은 서로 다른 형식 정박 경계를 가집니다.

**폐쇄 없이 작동할 수 있는 이유.**
[CVE 형식 정박 경계](./cve/overview.md#anchoring-disclosure)에 따르면, 도메인에서
형식 정박이 확립되기 전에는 방법론적 CVE가 적용되고 그 이후에는 정박된-형식적
CVE가 적용됩니다. 명시적인 `FormalAnchoring`이 없으면 사용자 정의 비-CHL `[T]`
산출물이 자신의 정박 전통을 식별하지 않은 채 정박된-형식적 의미론을 조용히
주장하게 됩니다.

**폐쇄.** [`AP-039 AnchoringOverextension`](./anti-patterns/articulation.md#ap-039)
(커널 이행 `kernel_arch_anchoring_overextension_check`,
`check_anchoring_overextension`으로 구현됨)은 기반이 여섯 가지 내장 CHL 배리언트
(`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`, `Eff`) 바깥 — 즉
`Foundation.CustomFoundation(...)` — 에 놓여 있고 `declarations.anchoring`이
`Maybe.None`인 모든 `Lifecycle.Theorem(...)` shape에 대해 발생합니다
(`strict: true`일 때는 `Severity.Error`, `strict: false`일 때는 `Severity.Warning`).
참고로 `verum_kernel::arch_parse::parse_foundation`은 현재 `@arch_module(...)`에서 여섯 가지
내장 CHL 배리언트만 파싱하며, `AP-039`는 `verum_kernel::arch::Foundation::Custom` shape가 커널
안티패턴 검사에 들어올 때마다 이 경계를 강제합니다.

## 새로운 벡터가 추가되는 방식 {#how-new-vectors-get-added}

`core.architecture.anti_patterns`의 표준 카탈로그는 자기 참조 폐쇄
(`AP-040 SelfReferenceWithoutOperator`)와 증명 정직성 대역(`AP-041..AP-046`)을
포함해 46개의 안티패턴(`AP-001..AP-046`)을 포괄합니다. 새로운 위협 벡터는
다음 과정을 거쳐 카탈로그에 추가됩니다:

1. 리뷰어나 연구자가 현재 검사들이 다루지 못하는 위조, 우회 또는 권한 상승
   경로를 입증합니다.
2. 회귀 테스트가 패치되지 않은 빌드에서 해당 실패를 재현합니다.
3. `core.architecture.anti_patterns`에 안정적인 이름(`kernel_arch_*_check`)을
   가진 폐쇄 공리가 추가되고 벡터 코드(`AT-N`)로 상호 참조됩니다.
4. 커널이 `verum_kernel::arch_anti_pattern`에 해당 검사를 구현하고 인트린식
   디스패치 브리지를 등록합니다.
5. 양측 고정 테스트(`crates/verum_kernel/tests/k_arch_v_alignment.rs`)가 새로운
   공리와 안티패턴 코드를 포함하도록 확장됩니다.

## 상호 참조 {#cross-reference}

- [안티패턴 카탈로그 개요](./anti-patterns/overview.md)
- [운영화 표면](./operationalisation.md)
- [Capability 온톨로지](./primitives/capability.md)
