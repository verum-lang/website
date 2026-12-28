---
sidebar_position: 9
title: "Shape — 집계 캐리어"
description: "Shape 레코드: cog가 선언하는 모든 아키텍처 기본 요소의 집계입니다. @arch_module을 통해 Shape를 읽고 작성합니다."
slug: "/ko/docs/architecture-types/primitives/shape"
locale: "ko"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — 집계 캐리어 {#shape-aggregate-carrier}

ATS-V에서 **Shape**는 집계 캐리어입니다. 즉, cog가 선언하는 *모든*
아키텍처 기본 요소를 단일 타입 값으로 묶어 보관하는 13필드 레코드입니다.
Shape는 아키텍처 타입 검사기가 읽는 대상이자 감사 게이트가 소비하는 대상이며,
프로젝트의 합성 대수가 추론하는 대상입니다.

ATS-V 심층 문서 중 단 하나만 읽어야 한다면 다른 문서를 마무리하는 이 문서가
가장 적합합니다 — 모든 기본 요소를 하나로 연결하기 때문입니다.

## 1. Shape 레코드 {#1-the-shape-record}

표준 라이브러리 캐리어는 `core.architecture.types.ModuleShape`입니다.
컴파일러는 `verum_kernel::arch::Shape`를 사용합니다. 두 캐리어 모두 저장된
capability 목록과 별도로 capability 필드 존재 여부를 유지하며, 13개 필드
전체를 일관되게 동기화합니다:

| 필드 | 타입 | 담는 내용 |
|-------|------|-----------------|
| `exposes` | `List<Capability>` | 다른 컴포넌트에 제공하는 capability |
| `requires` | `List<Capability>` | 본문 사용 추론과 대조해 제약되는 필수 capability |
| `capability_fields` | `CapabilityFieldPresence` | 빈 목록을 포함해 `requires`와 `exposes`가 직접 작성되었는지 여부 |
| `preserves` | `List<BoundaryInvariant>` | cog가 준수한다고 선언한 경계 불변식 |
| `consumes` | `List<Text>` | 유계 자원 소비 항목 (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | 실행 배치 |
| `foundation` | `Foundation` | 메타이론적 프로파일 |
| `stratum` | `MsfsStratum` | 논리적 허용 계층 |
| `cve_closure` | `CveClosure` | C / V / E 이행 삼중쌍 |
| `lifecycle` | `Lifecycle` | CVE 7-기호 성숙도 상태 |
| `composes_with` | `List<Text>` | 나가는 합성 피어 cog 이름 |
| `strict` | `Bool` | 엄격 모드 파싱 및 안티패턴 규칙 적용 여부 |
| `declarations` | `Maybe<ShapeDeclarations>` | 선택적 CVE 선언 (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

여덟 번째 ATS-V 기본 요소인 *Boundary* (`core.architecture.types.Boundary`)는
`ModuleShape`의 `preserves`를 cog의 메시지 타입(`messages_in`, `messages_out`),
`capability_handoff`, `wire_encoding`, `physical_layer`와 짝짓습니다.

## 2. CveClosure 삼중쌍 {#2-the-cveclosure-triple}

`ModuleShape.cve_closure`는 cog의 CVE 축 이행 인용을 레코드로 요약합니다:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

세 필드는 각각 `Maybe` 타입을 가집니다:

- **`constructive`** — 구성적 증거(witness)를 생성하는 함수 또는 생성자를
  가리키는 `Maybe.Some(path)`. 없으면 `Maybe.None`.
- **`verifiable_strategy`** — [검증 사다리](../../verification/gradual-verification.md)의
  순서 있는 아홉 개 `VerifyStrategy` 단계(`Runtime`, `Static`, `Fast`,
  `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`) 중
  하나를 선택하는 `Maybe.Some(strategy)`. 없으면 `Maybe.None`.
- **`executable`** — 실행 가능한 진입점이나 빌드/감사 명령을 가리키는
  `Maybe.Some(entry_or_command)`. 없으면 `Maybe.None`.

`@arch_module(...)` 내부에서 `verum_kernel::arch_parse::parse_arch_module`은
레코드 표기법 `cve_closure: CveClosure { ... }`와 세 개의 평탄화된 필드
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`를 모두 허용합니다.
헬퍼 함수 `cve_closure_degree(cve) -> Int`(0..=3)와
`cve_closure_is_fully_closed(cve) -> Bool`은 이 삼중쌍을 직접 검사합니다.
`strict: true` 모드 또는 `Lifecycle.Theorem(...)` cog에서 어느 한 축이라도
누락되면 [`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010)가 발생합니다.

## 3. strict 플래그 {#3-the-strict-flag}

`ModuleShape.strict: Bool`은 엄격한 아키텍처 규칙 강제를 제어합니다.
기본값은 `false`입니다.

`strict: true` 모드에서는 다음이 적용됩니다:

- **파싱 시점 CVE 폐쇄**: `parse_arch_module`은 세 개의 CVE 폐쇄 필드
  (`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`, 또는 완전한
  `cve_closure: CveClosure { ... }`)를 모두 요구합니다. 하나라도 생략하면
  `ArchParseError.MissingRequired`가 발생합니다.
- **과도기적 상태 금지**: `Lifecycle.Interpretation`은
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)를
  통해 거부됩니다.
- **필수 CVE 선언**: `declarations.purpose`를 생략하면
  [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)가 발생하며,
  `Lifecycle.Theorem(...)`에서 `declarations.substrate`를 생략하면
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)가 발생합니다.
- **심각도 승격**: 소프트 모드에서 `Warning`을 발행하는 네 가지 검사 —
  `AP-001 CapabilityEscalation`, `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension`, `AP-040 SelfReferenceWithoutOperator` — 가
  `Error`로 승격됩니다.

`strict: true`는 성숙한 프로덕션 cog에 권장되는 설정입니다. 코드베이스는
한 번에 하나의 cog씩 점진적으로 이를 활성화할 수 있습니다.

## 4. `@arch_module(...)` 애트리뷰트 — 전체 표면 {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

소프트 모드에서는 모든 필드가 선택 사항이며
`shape_default_for_unannotated()`(커널 `verum_kernel::arch::Shape::default_for_unannotated()`)로 대체됩니다:

| 필드 | 기본값 |
|-------|---------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | 제약 생략 (`capability_fields.exposes == false`); 저장된 목록 `[]` |
| `requires` | 제약 생략 (`capability_fields.requires == false`); 저장된 목록 `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (나가는 합성 피어 선언 없음) |
| `cve_closure` | 모두 `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()`는 13개의 기본
애트리뷰트 필드 이름(`exposes`, `requires`, `preserves`, `consumes`,
`at_tier`, `foundation`, `stratum`, `lifecycle`, `cve_closure_C`,
`cve_closure_V_strategy`, `cve_closure_E`, `composes_with`, `strict`)을
고정하며, `parse_arch_module`은 추가로 레코드 필드 `cve_closure`와
`declarations`를 허용합니다. 필드 이름을 중복하거나 하나의 모듈 경계에
`@arch_module` 애트리뷰트를 두 번 부착하면 `parse_arch_module`에서
`ArchParseError.DuplicateDeclaration`(커널 측 파서 오류)으로 실패합니다.

파서는 각 capability 필드의 존재 여부를 유지합니다. 명시적인 `requires: []`는
필수 capability를 공집합으로 제약하는 반면, 필드를 생략하면 그러한 주장을 하지
않습니다. `exposes` 역시 자체적인 존재 플래그를 가집니다. Verum `ModuleShape`
캐리어는 두 플래그를 `capability_fields`에 보관하므로, 추론된 목록이 작성된
의도로 뒤바뀌지 않습니다.

`@arch_module(...)`이 없는 cog는 아키텍처 검사를 공허하게(vacuously) 통과하며,
`verum audit --arch-coverage`는 이를 애너테이션 커버리지 공백으로 보고합니다.

## 5. Shape 검증 방식 {#5-how-the-shape-is-checked}

ATS-V 단계(`verum_kernel::arch_phase::run_arch_phase_one_with`를 호출하는
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`)는 다섯 단계에 걸쳐
cog 본문 및 피어 레지스트리와 대조하여 Shape를 검증합니다:

1. **애트리뷰트 파싱.** `parse_arch_module`은 모든 필드 이름(철자 힌트가
   포함된 `UnknownField`), 값 형태(`InvalidValue`), 배리언트 철자
   (`UnknownVariant`), 유일성(`DuplicateDeclaration`), 엄격 모드 CVE 존재 여부
   (`MissingRequired`)를 검증합니다.
2. **본문 대 Shape 대조.** 행 기반(row-based) 전이적 capability 추론이
   추론된 본문 capability를 명시적으로 작성된 `requires` 제약과 비교합니다
   (`AP-001 CapabilityEscalation`). 생략된 `requires`는 제약되지 않은 상태로
   유지되며, `exposes`는 제공 표면을 기술할 뿐 본문 권한을 절대 확장하지 않습니다.
   해결되지 않은 호출은 추측으로 메우지 않고 가시적으로 남깁니다. AT-5는
   `consumes` 형식(`<resource>/<positive_int> <unit>`, `unit ∈ {bytes, ops, ms, ns}`)을
   검증하며, 위반 시 `AP-025 DeclarationDrift`가 발생합니다. 또한 증명 정직성
   수집기가 `AP-041`..`AP-046`을 검사합니다.
3. **cog 간 피어 및 전이적 검사.** 해결된 `composes_with` 피어와 세션 shape
   레지스트리는 `AP-004`(티어 혼합), `AP-005` / `AP-019`(직접 및 전이적 기반
   호환성), `AP-009` / `AP-024`(직접 및 전이적 수명 주기 순서),
   `AP-026`(`phase_ats_v`의 이종 기반 본문 구문), `AP-033`(철회된 인용)에
   공급됩니다. 순환 탐지(`AP-003`)는 해결된 `mount` 간선에 대해
   `verum audit --arch-corpus`에서 실행됩니다(아직 `phase_ats_v`에는
   연결되지 않음).
4. **CVE 폐쇄 및 명시적 진술(articulation) 위생.** `AP-010`은 CVE 폐쇄 완전성을
   검사합니다(`Lifecycle.Theorem`에는 무조건, 그 외 모든 `strict: true` cog에도
   적용). `phase_ats_v`에서는 `AP-034`(`@plan`이 연결되지 않아 현재 모든
   `Lifecycle.Hypothesis`에서 발생), `AP-035`(`strict: true`), `AP-037`
   (`Purpose`), `AP-038`(`CognitiveSubstrate`)이 직접 실행되는 반면,
   `AP-036`(`observer_role_register_mismatches`), `AP-039`(비-CHL 기반),
   `AP-040`(`self_module_path`)은 `verum_kernel::arch_anti_pattern`에
   위치하며 아직 `phase_ats_v`에서 채워지지 않습니다.
5. **계층 및 증명 정직성.** `AP-011`은 `MsfsStratum.LAbs`를 거부하며,
   `AP-041`..`AP-046`은 공허한 계약, 침묵하는 허용(silent admit), 단순 `Bool`
   증거, 비공허성(non-vacuity) 증거 누락, 미인증 공리, 부정 대조군 누락을
   거부합니다.

각 위반은 안정적인 `ATS-V-AP-NNN` RFC 코드, 사람이 읽을 수 있는 메시지,
그리고 수정 제안을 포함합니다.

## 6. 프로젝트의 Shape 읽기 {#6-reading-a-project-s-shapes}

네 가지 CLI 인터페이스가 개별 파일과 전체 코퍼스의 Shape를 검사합니다:

- **`verum arch query --at FILE [--json]`** — 추론된 capability 행, 작성된
  `requires` 고정 목록, `exposes`, 권한 상승(escalation), 사문화된 권한
  (`dead_rights`), 미해결 로컬 호출을 출력합니다.
- **`verum arch check FILE [--strict] [--format json]`** — `.vr` 파일에 대해
  ATS-V 단계를 실행합니다.
- **`verum audit --arch-coverage`** — `.vr` 파일 전반의 `@arch_module(...)`
  채택 밀도를 `target/audit-reports/arch-coverage.json`에 보고합니다.
- **`verum audit --arch-corpus [--format json]`** — 애너테이션된 모든 cog를
  순회하며 cog 간 분석을 실행하고 `target/audit-reports/arch-corpus.json`을
  작성합니다:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. 프로그래밍 방식 접근 {#7-programmatic-access}

양측 모두 정렬된 접근자를 제공합니다([`cross-side-pin`](../cross-side-pin.md)으로 고정됨):

**커널 측 (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — 애너테이션이 없는 기준 shape를 생성합니다.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `requires: []`가 명시적으로 작성된 경우 `Some(&[])`, 생략된 경우 `None`을
  반환합니다.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  작성된 `exposes` 제약입니다(본문 사용 권한을 부여하지는 않습니다).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — 수명 주기 투영입니다.

**Verum 측 (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

감사 보고서를 소비하는 도구는 태그 문자열이나 순위를 직접 다시 유도하지 말고
이 접근자들을 사용해야 합니다.

## 8. Shape 소거와 AOT 매니페스트 검사 {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape`는 컴파일 시점에 정적으로 검사되므로 **호출별 런타임 표현이 없으며**,
함수 호출에 런타임 디스패치 오버헤드가 전혀 발생하지 않습니다.

소스 파일 없는 공급망 감사를 위해 AOT 코드 생성기(`verum_codegen`)는 컴파일된
AOT 바이너리의 전용 섹션에 읽기 전용 `VERUM_SHAPE_MANIFEST_v1` JSON 매니페스트
(`schema_version`, `tool_version`, 고정된 모듈, 추론된 capability 표면)를
내장합니다. 컴파일된 모든 AOT 바이너리는 다음 명령으로 직접 검사할 수 있습니다:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

이를 통해 감사자는 원본 `.vr` 소스가 없어도 컴파일된 산출물이 무엇을 선언했고
그로부터 어떤 capability가 추론되었는지 검증할 수 있으며, 호출별 실행 오버헤드는
전혀 추가되지 않습니다.

## 9. 상호 참조 {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — Shape가 집계하는 일곱 가지 타입 지정 기본 요소.
- [CVE 기본 요소](./cve.md) — `ShapeDeclarations` 및 `CveClosure`.
- [Corpus 기본 요소](./corpus.md) — Shape들에 대한 cog 간 불변식.
- [CVE 개요](../cve/overview.md) — CveClosure 삼중쌍의 기저 프레임.
- [안티패턴 개요](../anti-patterns/overview.md) — Shape를 소비하는 46개 패턴
  (`AP-001`..`AP-046`).
- [감사 프로토콜](../audit-protocol.md) — 게이트 실행기.
- [세 가지 직교 축](../orthogonality.md) — capability vs 계산 속성 vs 컨텍스트.
