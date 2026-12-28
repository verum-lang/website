---
sidebar_position: 1
title: "타입으로서의 아키텍처 (ATS-V)"
description: "Verum의 아키텍처 타입 시스템 — 아키텍처 자체를 컴파일러가 검사하는 타입 지정 산출물로 만듭니다. 여덟 가지 프리미티브, 마흔여섯 가지 안티패턴, 이중 대상 표면을 다룹니다."
slug: "/ko/docs/architecture-types"
locale: "ko"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# 타입으로서의 아키텍처 (ATS-V) {#architecture-as-types-ats-v}

**Verum 아키텍처 타입 시스템(ATS-V, Architectural Type System for Verum)**은 아키텍처적 의도 — *누가, 어떤 경계를 넘어, 어떤 규율 아래에서 무엇을 할 수 있는가* — 를 산문 형태에서 타입 시스템으로 끌어올리는 프레임워크입니다. 다이어그램은 특정 시점의 스크린샷에 불과하지만, ATS-V의 `Shape`는 코드와 함께 이동하며 컴파일러가 검사하는 의무(obligation)입니다.

이 페이지는 개념적 입문서입니다. 여덟 가지 프리미티브, 이들의 합성 규율, 정규 46개 패턴 안티패턴 카탈로그, 그리고 ATS-V가 노출하는 이중 대상 표면(개발자용 인체공학 + 감사자용 엄밀함)을 소개합니다.

## 빠른 시작 {#quick-start}

모듈에 `@arch_module(...)` 어트리뷰트를 붙인 다음 CLI에서 아키텍처 형태(shape)를 조회하고 검사합니다:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # inferred capabilities vs @arch_module pin
verum arch check src/config_loader.vr              # run the anti-pattern catalog against @arch_module
verum arch explain [COG]                           # human-readable Shape summary (currently default-Shape stub)
verum arch catalog                                 # list canonical ATS-V-AP-NNN codes
```

## 1. 괴리(drift) 문제 {#1-the-drift-problem}

오래 유지되는 모든 시스템에는 두 가지 아키텍처 산출물이 존재합니다:

- **지도(map)** — 다이어그램(C4 / UML / ArchiMate), 산문 형식의 README, 화이트보드 그림.
- **영토(territory)** — 실제로 실행되는 코드: 함수 시그니처, 모듈 경계, 런타임 capability, 배포된 바이너리.

팀이 제품을 출시하는 순간 이 둘은 서로 어긋나기 시작합니다. 지도는 리팩터링을 따라가지 못하고, 리팩터링은 지도가 성문화한 불변식을 깨뜨립니다. 결국 코드베이스만이 유일한 권위 있는 출처가 되지만, 코드베이스는 자신이 *왜* 그런 형태를 띠고 있는지는 설명해 주지 않습니다. 리뷰어는 grep, blame, 그리고 구전 지식으로부터 의도를 재구성해야 합니다.

ATS-V는 **지도를 영토 안으로 통합**함으로써 이러한 괴리를 제거합니다. 아키텍처적 의도는 일반 타입과 동일한 표면 문법 — 배리언트, 레코드, 프로토콜, 어트리뷰트 — 으로 표현되며, `Int + Int : Int`를 검사하는 것과 동일한 컴파일러가 이를 검사합니다. 진실의 출처는 오직 하나뿐이며, 그것은 바로 코드입니다.

## 2. 여덟 가지 아키텍처 프리미티브 {#2-the-eight-architectural-primitives}

모든 ATS-V 주석은 cog별 여덟 가지 핵심 프리미티브(CVE 증명 및 코퍼스 수준 표면과 짝을 이룸)로 구성되며, 각 프리미티브는 기존의 Verum 문법을 통해 표현됩니다. 어느 것도 새로운 문법 생성 규칙을 도입하지 않으며, 언어에 이미 존재하는 배리언트, 레코드, 어트리뷰트, 프로토콜이 모든 역할을 수행합니다.

| 프리미티브 | 전달체(Carrier) | 답하는 질문 |
|-----------|---------|---------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (배리언트) | 이 cog가 *무엇을 할* 수 있는가? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (레코드) | cog의 경계를 넘어 무엇이 오가며, 어떤 규율을 따르는가? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | 어떤 다른 cog들이 이 cog와 적법하게 합성될 수 있는가? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (배리언트) | 이 산출물은 성숙도의 어느 단계에 있는가? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (배리언트) | 증명 코퍼스가 어떤 메타 이론적 프로파일 위에 놓여 있는가? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (배리언트) | 이 코드는 어디에서 실행되는가? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (배리언트) | 어떤 논리적 허용 계층(구성적 → 고전적 → +반영 → 절대적)을 차지하는가? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (커널 `Shape`) | 집합적 전달체 — `Shape`는 그 자체로 *타입이 지정된 아키텍처 지문*입니다. |

cog(컴파일 단위)는 자신의 `module …;` 문에 붙는 `@arch_module(...)` 어트리뷰트를 통해 `Shape`를 선언합니다.

### 최소 형태 {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

컴파일러는 이를 하나의 의무(obligation)로 읽습니다. 작성된 모든 명제 — *나는 이러한 capability를 요구하고, 합성을 위해 저러한 capability를 노출하며, 이러한 경계 불변식을 보존하고, 이 계층에서 실행되며, 내 증명 코퍼스는 이 foundation 위에 놓인다* — 는 실제 코드 본문 및 주변 cog 그래프와 대조하여 검사됩니다.

### 프로덕션 수준 엄격(strict) 형태 {#production-grade-strict-form}

엄격 모드의 프로덕션 cog는 `@arch_module(...)` 어트리뷰트에서 정규 `Capability.<Variant>(...)` 생성자를 사용하여 `declarations:` 아래의 [CVE 프리미티브](./primitives/cve.md)와 함께 완전한 CVE 폐포를 제공합니다:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**주요 필드 요약** (자세한 내용은 [primitives/overview](./primitives/overview.md) 참조):

| 필드 | 타입 | 참고 문서 |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | cog별 프리미티브 | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | capability 목록 + 경계 불변식 | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | 합성 그래프 간선 | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | CVE 증명 표면 | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (또는 레코드 `cve_closure`) | 축별 해소(discharge) 인용(엄격 모드 필수) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | cog가 완전한 CVE 폐포 및 CVE-AH 존재 여부를 강제할지 결정 | [audit-protocol](./audit-protocol.md) |

## 3. 아키텍처 타입 검사 — 컴파일러가 수행하는 작업 {#3-architectural-type-checking-what-the-compiler-does}

일반 타입 검사기는 *이 슬롯으로 흘러들어가는 값이 올바른 타입을 가지는가?*를 묻습니다. 아키텍처 타입 검사기는 한 단계 위에서 같은 질문을 던집니다: *이 합성 슬롯으로 흘러들어가는 cog가 올바른 Shape를 가지는가, 그리고 cog 본문이 선언된 capability 제약 내에 머무르는가?*

이 검사는 명목적(nominal)이 아니라 구조적(structural)으로 이루어집니다:

- **본문 vs `requires`** — 행(row) 기반 전이적 capability 추론은 cog 본문 내의 인식된 호출들이 행사하는 capability를 추출하여, 명시적으로 작성된 `requires` 목록과 대조 검사합니다(`AP-001 CapabilityEscalation`). `requires`를 생략하면 제약을 부과하지 않으며, `requires: []`는 본문이 요구하는 capability를 0개로 고정합니다.
- **합성 (`B.requires ⊆ A.exposes`)** — cog A의 `Shape.exposes`에 `Capability.Read(ResourceTag.Database("ledger"))`가 포함되어 있고 cog B의 `Shape.requires`가 이를 나열하면, 구조적 합성 검사는 이 전달(handoff)을 허용합니다. 그렇지 않으면 합성은 두 cog의 이름을 모두 가리키며 안정적인 RFC 코드(`AP-018 MissingHandoff`, `AP-005 FoundationDrift`, …)와 함께 거부됩니다.

`verum arch query --at FILE [--json]`으로 추론된 표면과 고정된 표면을 직접 확인하거나, `verum arch check FILE [--strict]`로 파일을 검사할 수 있습니다([ATS-V-2 추론 우선 아키텍처](./ats-v2-direction.md) 참조).

아키텍처 진단은 일반 타입 오류와 동일한 진단 인프라 아래에서 보고됩니다 — 동일한 span 포인터, 동일한 LSP 통합, 동일한 `verum check` 워크플로가 적용됩니다. 아키텍처는 더 이상 별도의 리뷰 패스가 아니라 컴파일러의 일부입니다.

ATS-V 단계(`phase_ats_v`)는 모듈의 선언이 존재하는 즉시 `verum check`, `verum build`, `verum run`, 단일 파일 또는 프로젝트 모드 등 **모듈을 파싱하는 모든 경로**에서 실행됩니다. 잘못 구성된 `@arch_module(...)`은 결코 묵인되지 않고 그 자체로 컴파일 오류가 됩니다. 알 수 없는 필드(`UnknownField`, 철자 제안 포함), 알 수 없는 열거형 값(`UnknownVariant` — 예: `{LFnd, LCls, LClsTop, LAbs}` 밖의 계층), 또는 누락된 필수 인자는 각각 파서가 받아들일 수 없었던 대상을 정확히 지목합니다. `@arch_module(...)`가 전혀 없는 모듈은 공허하게(vacuously) 통과합니다 — 주석 부착은 선택 사항(opt-in)이지만, 주석이 붙은 내용에 대한 판정은 예외 없이 적용됩니다.

## 4. 마흔여섯 가지 안티패턴 카탈로그 {#4-the-forty-six-anti-pattern-catalog}

위의 검사는 기반이며, 그 위에 ATS-V는 **마흔여섯 가지** 아키텍처 결함으로 이루어진 정규 카탈로그를 계층화합니다. 각 결함은 `verum_kernel::arch_anti_pattern`에 술어(predicate)로 등록되어 있으며 `core.architecture.anti_patterns`에 미러링되어 있습니다. 카탈로그는 다섯 개의 대역(band)으로 나뉩니다:

- **Capability / 합성 핵심 (`AP-001` .. `AP-010`)** — capability 상승, capability 누출, 의존성 순환, tier 혼합, foundation 이탈, 레지스터 혼합, 트랜잭션/리소스 걸쳐 쓰기, 수명 주기 퇴행, CVE 폐포 완전성. [고전적 안티패턴](./anti-patterns/classical.md)을 참조하십시오.

- **경계 / 수명 주기 / capability 존재론 (`AP-011` .. `AP-026`)** — 계층 허용성, 경계 불변식, 댕글링 메시지 타입, 비인증 네트워크 경계 통과, `@deterministic` 규율, 선형(linear) / 관련(relevant) capability 성질, 누락된 전달(handoff), foundation 하향 조정, 영속성 및 시간 제한 계약, capability 세탁, 전이적 수명 주기, 선언과 본문 간의 괴리, foundation-내용 정합성. [경계 / 수명 주기 / capability 존재론 안티패턴](./anti-patterns/articulation.md)을 참조하십시오.

- **양상-시간 (`AP-027` .. `AP-032`)** — 시간적 비일관성, 반사실적 취약성, 누락된 수반(missed adjoint), 보편 성질 위반, 유령 진화(phantom evolution), Yoneda 비동치 리팩터링. [양상-시간 안티패턴](./anti-patterns/mtac.md) 및 [MTAC 프리미티브 집합](./mtac.md)을 참조하십시오.

- **CVE 명료화 위생 (`AP-033` .. `AP-040`)** — [CVE-아키텍처](./cve/overview.md)의 핵심 개념들을 작동화합니다: 철회된 인용 사용, 성숙 계획 없는 가설, 성숙 코퍼스 내의 해석, 관찰자 사칭, 무경계 감사, 암묵적 기저, 정박 과잉 확장, 연산자+고정점이 없는 자기 참조. [CVE 명료화 위생 대역](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)을 참조하십시오.

- **증명 정직성 및 보상 해킹 방지 (`AP-041` .. `AP-046`)** — 공허한 계약(`ensures true`, `requires == ensures`, 충족 불가능한 전제), 무음 `admit`/`sorry` 누출, 단순 `Bool` 증거 필드, 비공허성(non-vacuity) 증거 누락, 미인증 내장 함수 또는 공리, 의미적 음성 대조군(negative control) 누락. [증명 정직성 대역](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046)을 참조하십시오.

각 안티패턴은 다음을 공개합니다:

1. **안정적인 RFC 코드** (`ATS-V-AP-NNN`) — 설명 문구가 다시 작성되더라도 코드는 절대 바뀌지 않습니다.
2. **검사 술어** — 패턴이 발동되는 형식적 조건.
3. **실행 가능한 프로브(probe)** — `verum_kernel::arch_probe`의 정상 기준선과 짝을 이루는 최소한의 합성 `Shape` + `DiagnosticContext` 반례.
4. **해결 레시피** — 결함을 해결하는 구체적인 코드 변환 방법.

전체 카탈로그는 `verum audit --arch-discharges`와 `verum arch catalog`를 통해 열거할 수 있으므로, 컴파일러 내부의 비공개 사항이 아니라 코퍼스의 외부 인터페이스에 속합니다.

## 5. CVE 정합성 — 구성 가능(Constructive) / 검증 가능(Verifiable) / 실행 가능(Executable) {#5-the-cve-alignment-constructive-verifiable-executable}

ATS-V의 `Lifecycle` 프리미티브는 **CVE 7-기호 정규 분류 체계**를 담고 있습니다:

| 기호 | 배리언트 | 구성 가능(C) | 검증 가능(V) | 실행 가능(E) |
|-------|---------|--------------|------------|------------|
| `[T]` | `Theorem(since)` | 예 | 예 | 예 |
| `[D]` | `Definition` | 예 | 자명함 | 예 |
| `[C]` | `Conditional(conds)` | 조건부 | 조건부 | 조건부 |
| `[P]` | `Postulate(citation)` | 예 | 외부 | 예 |
| `[H]` | `Hypothesis(confidence)` | 부분적 | 부재 | 부재 |
| `[I]` | `Interpretation(reason)` | 부재 | 부재 | 부재 |
| `[✗]` | `Retracted(reason, repl)` | 해당 없음 (철회됨) | — | — |

CVE는 Verum이 아키텍처뿐만 아니라 모든 명제에 적용하는 *보편적 정확성 틀*입니다. 함수 본문은 CVE-타입을 가집니다: *생성자(C)를 갖는가, 검사(V)를 허용하는가, 실행 가능한 코드(E)로 축약되는가?* 정리(theorem) 명제도 CVE-타입을 가집니다. 아키텍처 Shape 역시 CVE-타입을 가집니다. 이 일곱 가지 기호는 감사자가 기호별로 어떤 슬롯이 성숙했는지(`[T]`/`[D]`) 그리고 어떤 슬롯이 여전히 해소(discharge)를 빚지고 있는지(`[H]`/`[I]`) 정확히 열거할 수 있게 해 주는 횡단 분류 체계입니다.

전체 CVE 프레임워크(세 축, 일곱 가지 구성, 일곱 개 계층 L0..L6)는 다음 문서에 설명되어 있습니다:

- [CVE — 세 축](./cve/three-axes.md) — 직교 차원으로서의 구성 가능(C), 검증 가능(V), 실행 가능(E).
- [CVE — 일곱 가지 구성](./cve/seven-configurations.md) — 세 축에 대한 진리표와 각 셀의 의미.
- [CVE — 일곱 가지 기호](./cve/seven-symbols.md) — Lifecycle, 감사 보고서, 이중 대상 표면에서 사용되는 정규 기호 분류 체계.
- [CVE — 일곱 개 계층](./cve/seven-layers.md) — L0(객체)부터 L6(반철학적)까지, 그리고 ATS-V의 내부 하위 계층 L0..L7이 왜 CVE-L4에만 속하는지 설명.
- [명료화 위생](./cve/articulation-hygiene.md) — CVE-L6 층위 금지 규율.

## 6. 세 가지 직교 축 — Capability, Property, Context {#6-three-orthogonal-axes-capability-property-context}

Verum은 흔히 혼동되는 세 가지 독립적인 차원을 가집니다. ATS-V는 이 직교성을 명시적이고 검사 가능하게 만듭니다.

| 축 | 전달체(Carrier) | 단계(Phase) | 비용 | 추적 대상 |
|------|---------|-------|------|----------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, `Capability` 열거형 | 컴파일 타임 아키텍처 | 0 ns | cog가 무엇을 하도록 *허용*되었는가 |
| **Property** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | 함수 타입에 대한 컴파일 타임 | 0 ns | 함수의 *본문*이 실제로 무엇을 하는가 |
| **Context** | `using [Database, Logger, Clock]` | 런타임 DI | ~5–30 ns 조회 | 함수가 *지금* 어떤 제공자(provider)를 필요로 하는가 |

이 세 가지는 자유롭게 결합됩니다. 하나의 함수가 동시에 다음을 모두 만족할 수 있습니다:

- `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`로 제약된 cog에 속하며(아키텍처적으로 아웃바운드 TCP 연결을 열도록 허용됨),
- 계산 속성 `{Async, Fallible, IO}`를 지니고(본문이 실제로 실패할 수 있는 비동기 I/O를 수행함),
- 런타임 컨텍스트 `using [Logger, MetricsSink]`를 요구합니다(호출자가 이러한 의존성을 `provide`해야 함).

각 실패는 고유의 계층에 속합니다:

- 본문이 cog에 작성된 `requires` 목록 밖의 인식된 capability를 행사하면 [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001)이 발생합니다.
- `pure fn`이 `{IO}` 또는 `{Mutates}` 연산을 호출하면 계산 속성 검사(`E503`)에 실패합니다.
- 호출 지점이 둘러싸는 `provide` 없이 `using [...]` 함수를 호출하면 컨텍스트 검사(`E600`)에 실패합니다.

전체 논의는 [세 가지 직교 축](./orthogonality.md)을 참조하십시오.

## 7. 이중 대상 표면 {#7-the-dual-audience-surface}

ATS-V에는 두 개의 동시 대상이 있으며, ATS-V가 생성하는 모든 산출물은 두 대상 모두를 위해 렌더링됩니다:

**개발자 표면** — 간결하고, 인체공학적이며, 선택적입니다.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

주석은 몇 초 만에 읽힙니다. 본문이 일치하면 컴파일러는 진단을 하나도 내보내지 않으며, 개발자에게 코드에서 이미 추론 가능한 정보를 반복 입력하도록 요구하지 않습니다.

**감사자 표면** — 포괄적이고, 기계 판독 가능하며, 필수적입니다.

```bash
$ verum arch query --at src/checkout.vr --json # 추론된 capability 행 vs 고정된 capability 행
$ verum audit --arch-discharges                # 46개 안티패턴 + 커널 아키텍처 내장 연산
$ verum audit --counterfactual                 # 결정을 바꾸면 무엇이 변하는가?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3-슬롯 검사: 대입(substitution) + NbE + kernel_v0 정책 래퍼
$ verum audit --reflection-tower               # 구조적 반영(reflection) 진단 (structural_only; 정리 리플레이 없음)
$ verum audit --bundle                         # 현재 게이트 실행 진단; 총합 증명 주장은 없음
```

감사자는 안정적인 RFC 코드, 인용, 전이적 증명 그래프 의존성, 프레임워크 공리 목록을 확인하며, 이 중 어느 것도 개발자가 수동으로 관리할 필요가 없습니다. 동일한 소스가 두 뷰를 모두 생성합니다.

세부 레이아웃은 [이중 대상 표면](./dual-audience.md)에 있으며, 감사 게이트 목록은 [감사 프로토콜](./audit-protocol.md)에 정리되어 있습니다.

## 8. 정적 검사를 넘어서 — 양상 및 반사실 추론 {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V는 단순한 정적 형상(static-shape) 검사기가 아닙니다. 아키텍처 그래프 위에서 작동하는 세 가지 추론 엔진을 갖추고 있습니다:

- **[양상-시간 아키텍처 미적분 (MTAC)](./mtac.md)** — 아키텍처 결정이 *언제* 내려졌는지(`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`), *누가* 이를 관찰하는지, 그리고 *어떤 양상 아래에서* 성립하는지를 다루기 위한 프리미티브입니다. 여섯 가지 양상 아키텍처 논리(MAL) 연산자(`Necessity` □, `Possibility` ◇, `Eventually` ◇F, `Always` □G, `Until` U, `CounterfactualImpl` ⇨)가 다섯 가지 정규 Yoneda 관찰자(`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`)와 합성됩니다.

- **[반사실 추론 엔진](./counterfactual.md)** — 아키텍처 그래프에 대해 *만약 ~라면?*이라는 질문에 답하는 비파괴적 평가기입니다. 결정을 교체하거나, Foundation을 바꾸거나, capability 집합을 변경하면, 엔진은 어떤 불변식이 두 시나리오 모두에서 성립하는지(`HoldsBoth` — 안정), 기본 시나리오에서만 성립하는지(`HoldsBaseOnly` — 퇴행), 대안 시나리오에서만 성립하는지(`HoldsAltOnly` — 개선), 또는 둘 다에서 성립하지 않는지(`HoldsNeither` — 불안정) 보고합니다. 반사실 보고서는 일급 산출물이며, 스키마 버전이 지정된 JSON 형식을 갖추고 감사 기록에 장기 보관하기에 적합합니다.

- **[수반(Adjunction) 분석기](./adjunctions.md)** — 설계 그래프에서 네 가지 정규 수반(`Inline ⊣ Extract`, `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`, 그리고 `CustomAdjunction`)을 인식합니다. 각 인스턴스는 변환 과정에서 어떤 불변식이 보존되고 어떤 의무가 추가되는지 기술하는 보존/획득 매니페스트와 함께 제공됩니다.

## 9. 자기 적용 — ATS-V는 자기 자신을 타입으로 검사합니다 {#9-self-application-ats-v-types-itself}

*외부 개념 배제(no-foreign-concepts)* 원칙에 따라, ATS-V 자체도 하나의 Verum cog입니다: `core.architecture.types`는 자체 `@arch_module(...)` 주석을 선언합니다. `Capability`, `Boundary`, `Lifecycle`, `ModuleShape` 등에 대한 타입 정의는 바로 그 동일한 타입 검사기가 검증하는 `.vr` 파일 안에 존재합니다. 특권적인 탈출구(escape hatch)는 없습니다. ATS-V 타입 시스템이 어떤 Shape를 거부한다면, 그 대상에는 자기 자신의 구현에 속한 Shape도 포함됩니다.

이는 단순한 미학적 선택 이상입니다. 자기 적용은 ATS-V의 프리미티브들이 충분한지를 검증하는 *시험대*입니다. ATS-V 자신이 필요로 하면서도 자신의 표면 문법으로 표현할 수 없는 프리미티브가 있다면, 그것은 구성상 정규 집합에 속하지 않는 프리미티브입니다.

형식적 자기 증명에 대해서는 [자기 적용](./self-application.md)을 참조하십시오.

## 10. 이 섹션의 구성 {#10-what-this-section-contains}

이 카테고리는 본 개요에서 출발하여 다음과 같은 구체적인 문서들로 뻗어 나갑니다. 각 문서는 독립적으로 완결되어 있으므로, 어느 문서에서 시작해 내부 상호 참조를 따라 다른 문서로 이동해도 무방합니다.

```text
architecture-types/
├── index.md                         (현재 페이지)
│
├── primitives/
│   ├── overview.md                  · 프리미티브 요약
│   ├── capability.md                · 일급 가능성(possibility)
│   ├── boundary.md                  · cog 간 타입 지정 트래픽 규율
│   ├── composition.md               · cog 합성 대수
│   ├── lifecycle.md                 · CVE 7-기호 분류 체계
│   ├── foundation.md                · 메타 이론적 프로파일
│   ├── tier.md                      · 실행 배치
│   ├── stratum.md                   · 논리적 허용 계층
│   ├── shape.md                     · 집합적 전달체
│   ├── cve.md                       · CVE 증명 선언
│   └── corpus.md                    · cog 간 코퍼스 불변식
│
├── cve/
│   ├── overview.md                  · 보편적 정확성 틀
│   ├── three-axes.md                · C / V / E 차원
│   ├── seven-configurations.md      · 진리표 의미론
│   ├── seven-symbols.md             · 정규 기호 분류 체계
│   ├── seven-layers.md              · L0 .. L6 계층화
│   ├── articulation-hygiene.md      · CVE-L6 자기 적용 규율
│   └── architectural-revisions.md   · L4 리비전 연대기
│
├── anti-patterns/
│   ├── overview.md                  · 46개 패턴 카탈로그 + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · 전체 패턴 색인 AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — 세 축
├── mtac.md                          · 양상-시간 아키텍처 미적분
├── counterfactual.md                · 반사실 추론 엔진
├── adjunctions.md                   · 정규 아키텍처 수반
├── audit-protocol.md                · 코퍼스 감사 워크플로
├── dual-audience.md                 · 개발자 표면 vs 감사자 표면
├── self-application.md              · ATS-V로 주석 처리된 ATS-V
├── operationalisation.md            · 순수 데이터 도우미 및 건전성 핀
├── ats-v2-direction.md              · 추론 우선 아키텍처 및 verum arch query
├── red-team.md                      · 적대적 위협 모델링 — 공격 벡터 및 폐포
└── cross-side-pin.md                · 커널 ↔ Verum 정합성 규율
```

Verum 측 `core/architecture/` 라이브러리에는 작동적 ATS-V 계층을 제공하는 열한 개의 하위 모듈 파일이 `mod.vr`에 의해 다시 내보내집니다: `types.vr`, `capability_ontology.vr`, `anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`, `yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr`. 각각은 `crates/verum_kernel/src/arch*.rs`의 커널 측 대응물에 대한 타입, 도우미 함수, 그리고 `@kernel_discharge(...)` 공리 브리지를 제공합니다. 전체 카탈로그는 [작동화(operationalisation)](./operationalisation.md)를, 양쪽을 보조를 맞추어 유지하는 정합성 보장은 [교차 측면 핀(cross-side-pin)](./cross-side-pin.md)을 참조하십시오.

아키텍처 타이핑을 처음 접하는 독자라면 **[primitives/overview](./primitives/overview.md) → [lifecycle](./primitives/lifecycle.md) → [anti-patterns/overview](./anti-patterns/overview.md) → [orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)** 순서로 읽는 것을 권장합니다. 검증 엔지니어링 배경을 가진 독자라면 **[CVE/overview](./cve/overview.md) → [primitives/foundation](./primitives/foundation.md) → [mtac](./mtac.md) → [counterfactual](./counterfactual.md)** 경로를 선호할 수 있습니다.

## 11. Verum 전체 그림에서 ATS-V의 위치 {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V는 Verum이 지닌 세 가지 교차 타입 시스템 차원 중 하나입니다:

- **값 타입 시스템** — 정제 타입, 의존 타입, 선형성(linearity), 행 다형성을 갖춘 Hindley-Milner 타입 시스템. [언어 → 타입](/ko/docs/language/types)에 문서화되어 있습니다.
- **검증 사다리(verification ladder)** — `runtime`부터 `certified` 및 `synthesize`까지 정렬된 의미적 전략(`core.architecture.types`의 정렬된 아홉 개 `VerifyStrategy` 수준과 열세 개 `@verify(...)` 문법 키워드 포함). [검증](/ko/docs/category/verification)에 문서화되어 있습니다.
- **아키텍처 타입 시스템** — *이* 카테고리가 다루는 영역.

세 차원은 동일한 컴파일러, 동일한 진단 인프라, 동일한 신뢰 경계를 공유합니다. 검증 메커니즘의 버그가 ATS-V를 불건전하게 만들 수 없으며, 아키텍처 검사기의 버그가 증명 코퍼스에 거짓 정리를 주입할 수도 없습니다. 이 직교성은 단순한 스타일이 아니라 구조적 특성입니다.

세 차원을 하나로 묶는 상위 비전에 대해서는 [철학 → 원칙](/ko/docs/foundations/principles)을 참조하십시오.
