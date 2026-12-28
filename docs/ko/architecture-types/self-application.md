---
sidebar_position: 15
title: "자기 적용 — ATS-V로 주석된 ATS-V"
description: "ATS-V는 자기 자신의 타입을 검사합니다. 아키텍처 타입 시스템의 모든 기본 요소는 동일한 아키텍처 타입 검사기가 자체 ModuleShape를 검증하는 Verum cog 안에 선언되어 있습니다."
slug: "/ko/docs/architecture-types/self-application"
locale: "ko"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# 자기 적용 — ATS-V로 주석된 ATS-V {#self-application-ats-v-annotated-by-ats-v}

다른 대상을 분류하는 시스템에서 건전성(soundness)에 대한 주장은 *그 시스템 자신이 스스로의 분류를 통과할 때* 더욱 강력해집니다. 자기 자신의 기본 요소를 주석으로 표현할 수 없는 아키텍처 타입 시스템은 자신이 규율한다고 주장하는 아티팩트보다 약합니다.

ATS-V는 **자기 적용 가능(self-applicable)**합니다. 아키텍처 타입 시스템의 모든 기본 요소 — 커널 `verum_kernel::arch::Shape`를 미러링하는 `ModuleShape`로 집계되는 `Capability`, `Boundary`, `Composition`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `CveClosure` — 는 동일한 아키텍처 타입 검사기에 의해 자체 `@arch_module(...)` 형태가 검증되는 Verum 모듈에 선언되어 있습니다.

이 페이지에서는 이러한 자기 적용을 다룹니다. 어떤 cog가 ATS-V의 타입을 선언하는지, 그 형태(shape)가 무엇을 주장하는지, 순환성 없이 재귀가 어떻게 근거를 갖추는지, 그리고 `verum audit --arch-corpus`가 무엇을 기록하는지 설명합니다.

## 1. ATS-V를 선언하는 cog {#1-the-cog-that-declares-ats-v}

ATS-V의 기본 요소는 `core.architecture.types`에 위치합니다. `core/architecture/types.vr`에 있는 실제 `@arch_module(...)` 선언과 마운트는 다음과 같습니다:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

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

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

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

`core.architecture.types`는 `core/architecture/` 아래의 형제 모듈들(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`, `adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`)과 마찬가지로 자신을 `Lifecycle.Definition`, `Foundation.ZfcTwoInacc`, `MsfsStratum.LFnd`로 선언합니다(`anti_patterns`는 `@arch_module(lifecycle = Lifecycle.Definition)`을 작성하고 기본값인 `Foundation.ZfcTwoInacc`와 `MsfsStratum.LFnd`를 `Shape::default_for_unannotated()`로부터 상속합니다). 이러한 자기 증명(self-attestation) 규율은 표준 라이브러리 전체로 확장됩니다. `core/` 아래의 모듈을 포함하는 `.vr` 파일의 **100%**가 `@arch_module(...)` 선언을 지니며, 이는 `crates/verum_kernel/tests/k_arch_v_alignment.rs`의 `pin_universal_arch_module_coverage_in_core`에 의해 구조적으로 강제됩니다. 컴파일러는 다른 모든 주석된 cog를 검사하는 것과 동일한 방식으로 각 모듈에 대해 이러한 주장을 검증합니다.

## 2. 규율 — 특권적 우회 경로 없음 {#2-the-discipline-no-privileged-escape}

**특권적 우회 경로(privileged escape hatch)는 없습니다.** 애플리케이션 코드를 검증하는 아키텍처 타입 검사기가 `core.architecture.types` 및 형제 `core.architecture.*` 모듈도 똑같이 검증합니다. 표준 라이브러리의 ATS-V 모듈에서 발생하는 모든 형태(shape) 위반은 사용자 코드와 동일한 진단 파이프라인을 통해 드러납니다.

이에 따른 세 가지 구체적인 결과는 다음과 같습니다:

1. **정의 수준의 생명주기 정직성.** `core.architecture.types`는 외부 증명 본문에 대한 독립적인 정리를 주장하는 대신 타입과 순수 데이터 헬퍼 함수를 정의하므로 `Lifecycle.Definition`(`[D]`)을 선언합니다. 이는 정의가 구성적이며 자명한 검증을 거쳐 실행 가능하다고 보는 CVE 분류 체계와 일치합니다.
2. **마운트 대상과의 기반(Foundation) 일관성.** `Foundation.ZfcTwoInacc` 선언은 자신이 마운트하는 피어 모듈(`core.io`)과 대조해 검증되며, `core.io` 역시 `ZfcTwoInacc`에 속합니다.
3. **교차 cog 그래프 규율.** `anti_patterns`, `composition`, `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction`, `yoneda`를 포함한 `core.architecture`의 하위 모듈들은 순환(`AP-003`)이나 생명주기 역행(`AP-009`) 없이 `core.architecture.types`를 깔끔하게 마운트합니다.

## 3. 자기 적용이 단순한 미학 이상인 이유 {#3-why-self-application-is-more-than-aesthetics}

ATS-V 자신이 필요로 하면서도 자체 표면 문법으로 표현할 수 없는 기본 요소가 있다면 이는 어휘가 불완전하다는 신호일 것입니다. 자기 적용은 표준 기본 요소들만으로 ATS-V 자체 모듈을 기술하기에 충분한지 검증합니다.

세 가지 구체적인 검증 항목은 다음과 같습니다:

### 3.1 테스트: ATS-V는 자신의 기반적 성격을 표현할 수 있는가? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types`는 `Foundation.ZfcTwoInacc`와 `MsfsStratum.LFnd`를 선언합니다. ATS-V 자체 모듈의 타입을 지정하기 위해 특수한 예외 기반(foundation)이나 계층(stratum) 배리언트가 필요하지 않습니다.

### 3.2 테스트: ATS-V는 자신의 권한 규율을 표현할 수 있는가? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types`는 주변 권한(ambient capability)을 노출하거나 요구하지 않고 순수 데이터 타입과 전함수(total function) 헬퍼(`tier_tag`, `tier_compatible_with`, `lifecycle_rank`, `stratum_is_admissible`, `foundation_directly_subsumed_by` 및 건전성 핀)를 정의합니다. `exposes`와 `requires`를 생략하면(`CapabilityFieldPresence`에서 작성되지 않은 존재 플래그와 함께 빈 리스트로 기본 설정됨) 이를 직접적으로 표현할 수 있습니다.

### 3.3 테스트: ATS-V는 자신의 합성 규칙을 표현할 수 있는가? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types`는 `core.io`를 마운트하고 다른 `core.architecture.*` 하위 모듈들에 의해 마운트됩니다. 표준 비순환 합성 그래프, 기반 호환성, 생명주기 순서 규칙이 아무런 예외 없이 이러한 관계의 타입을 검사합니다.

## 4. 순환성 없이 재귀에 근거 부여하기 {#4-the-recursion-grounded-by-lifecycle-theorem}

검사기의 건전성이 검사 대상인 Verum 정의 자체를 실행하는 데 의존한다면 자기 적용은 순환 논리가 될 것입니다. 이 재귀는 두 가지 구조적 경계에 의해 근거가 확보됩니다:

1. **`Lifecycle.Definition`은 순환적 증명 주장을 피합니다.**
   `core.architecture.types`는 근거 없는 자기 참조 `[T]` Theorem 대신 `[D]` Definition을 선언합니다. 이 모듈의 순수 데이터 건전성 핀(`lifecycle_rank_strict_order_holds`, `stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`)은 해당 정의들에 대한 결정 가능한 전함수입니다.
2. **신뢰할 수 있는 검사기 기반은 독립적입니다.** ATS-V의 표면 타입은 Verum(`core/architecture/*.vr`)에 존재하지만, 아키텍처 파서, 합성 대수, 안티패턴 검사기는 `crates/verum_kernel/src/arch*.rs`의 Rust 코드로 구현되어 있습니다. Rust 커널은 독립적으로 감사 가능하며, Verum 모듈은 그 타입을 미러링합니다.

따라서 이 재귀는 순환적인 *부트스트래핑*(커널이 자기 자신을 검증하기 위해 Verum 미러에 의존하는 것)이 아니라 *자기 기술(self-description)*(ATS-V의 표면 모듈이 컴파일러가 검사하는 유효한 ATS-V 주석을 지니는 것)에 해당합니다.

## 5. CVE 7계층 관점 {#5-the-cve-seven-layer-perspective}

자기 적용은 CVE-L6 질문입니다. 즉, *프레임워크를 자기 자신에게 적용했을 때도 C-V-E 규율을 충족하는가?*라는 물음입니다. L6 레지스터 금지 규칙에 대해서는 [CVE — 서술 위생](./cve/articulation-hygiene.md)을 참조하십시오.

`[D]` Definition 수준에 있는 `core.architecture.types`의 경우:

- **C (Constructive, 구성적):** 기본 요소와 순수 데이터 헬퍼가 Verum 타입 및 함수로 직접 구현됩니다.
- **V (Verifiable, 검증 가능):** 모듈은 컴파일 시 ATS-V에 의해 검사되며 정렬(alignment) 테스트를 통해 Rust 커널과 일치하도록 고정됩니다.
- **E (Executable, 실행 가능):** 타입과 순수 데이터 헬퍼 함수가 표준 Verum stdlib 코드로 컴파일되어 실행됩니다.

## 6. 감사 연대기의 기록 {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus`는 프로젝트와 `core/` 전반에 있는 모든 주석된 `.vr` 파일을 순회하여 전역 교차 cog 마운트 그래프를 구축하고, cog별로 `check_all_anti_patterns`를 실행한 뒤 `target/audit-reports/arch-corpus.json`을 작성합니다. `cogs` 안의 각 cog 항목은 `audit_arch_corpus_with_format`이 출력하는 스키마를 따릅니다:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

전체 리포트는 `schema_version`, `kernel_version`, `discipline`(`"ats_v_arch_corpus"`), `load_bearing`(`total_violation_count == 0`일 때만 `true`), `annotated_cog_count`, `total_violation_count`, `violations_by_code`, `cogs`를 기록합니다. 코퍼스 리포트는 `core.architecture.types`를 다른 모든 주석된 cog와 정확히 동일한 스키마 및 위반 검사로 취급하며, 별도의 면제 플래그는 존재하지 않습니다.

## 7. 커널 측 미러 {#7-the-kernel-side-mirror}

Verum 측의 `core.architecture.*` 모듈은 `crates/verum_kernel/src/arch*.rs` 아래의 Rust 모듈(`arch`, `arch_parse`, `arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`, `arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`)을 미러링합니다. `crates/verum_kernel/tests/k_arch_v_alignment.rs`의 양측 정렬 스위트는 양쪽 모두에 걸쳐 배리언트 목록, 헬퍼 함수, 권한 온톨로지 항목, 커널 방출 공리 이름을 검증합니다.

커널 측은 아키텍처 검사를 수행하는 *신뢰 기반(trusted base)*이고, Verum 측은 Verum 라이브러리와 감사 도구에서 사용할 수 있는 *자기 적용 표면(self-application surface)*입니다. 양측 간의 불일치는 모두 `k_arch_v_alignment`에서 실패로 드러납니다.

## 8. 최종 폐포 {#8-the-final-closure}

자기 적용은 프레임워크의 규율을 완결합니다. 모든 주석된 cog는 자신의 `ModuleShape`를 선언하고, 커널은 그 형태를 안티패턴 카탈로그와 대조해 검사하며, 위반 사항은 RFC 코드가 부여된 진단(`ATS-V-AP-NNN`)으로 보고됩니다. ATS-V는 자체 표준 라이브러리 모듈을 예외로 두지 않고 이 검사 대상에 포함합니다.

## 9. 상호 참조 {#9-cross-references}

- [Architecture-as-Types 개요](./index.md) — 사용자 코드에 적용되는 프레임워크.
- [여덟 가지 아키텍처 기본 요소](./primitives/overview.md) — 자기 적용이 실제로 활용하는 표준 집합.
- [CVE — 서술 위생](./cve/articulation-hygiene.md) — 자기 적용이 충족하는 L6 레지스터 금지 규율.
- [감사 프로토콜](./audit-protocol.md) — 감사 워크플로우와 코퍼스 리포트.
