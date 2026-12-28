---
sidebar_position: 1
title: "여덟 가지 아키텍처 기본 요소"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — ATS-V를 구성하는 여덟 가지 Verum 네이티브 기본 요소입니다."
slug: "/ko/docs/architecture-types/primitives"
locale: "ko"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# 아키텍처 기본 요소 {#the-architectural-primitives}

Verum 아키텍처 타입 시스템(ATS-V)은 외부 개념을 들여오지 않습니다.
모든 아키텍처적 주장 — 권한(capability), 경계(boundary), 수명 주기(lifecycle),
합성 규율(composition discipline) — 은 *기존 Verum 문법*인 배리언트(variant),
레코드(record), 애트리뷰트(attribute), 프로토콜(protocol)로 표현됩니다.
아래에 나열된 기본 요소들이 표준 어휘입니다.

처음 여덟 개(cog별 기본 요소)는 단일 cog의 아키텍처적 의도를 설명합니다.
아홉 번째(CVE)는 cog가 자신의 구성적(Constructive) / 검증 가능(Verifiable) / 실행 가능(Executable)
이행(discharge)을 증명하는 방식입니다. 열 번째(Corpus)는 단일 cog가 단독으로
증명할 수 없는 cog 간(cross-cog) 속성을 다룹니다.

이 페이지는 전체 안내서입니다. 각 기본 요소에는 표에서 연결된 자체 심층 문서가
마련되어 있습니다. ATS-V를 처음 접하는 독자는 이 페이지를 순서대로 읽은 뒤,
자신의 작업에 등장하는 순서에 따라 심층 문서를 따라가는 것이 좋습니다.

## 1. 기본 요소 한눈에 보기 {#1-the-primitives-at-a-glance}

### cog별 기본 요소 {#per-cog-primitives}

| # | 기본 요소 | Verum 표면 문법 | 답하는 질문 | 심층 문서 |
|---|-----------|---------------|---------------------|-----------|
| 1 | **Capability** | `type Capability is …` (배리언트) | 이 cog가 무엇을 *할 수 있는가*? | [상세](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (레코드) | cog의 경계를 무엇이, 어떻게 통과하는가? | [상세](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | 이 cog는 어떤 피어 cog와 합성되는가? | [상세](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (배리언트) | 이 산출물은 어느 CVE 단계에 있는가? | [상세](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (배리언트) | 어떤 메타이론적 프로파일이 증명 코퍼스를 지탱하는가? | [상세](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (배리언트) | 이 코드는 어디에서 실행되는가? | [상세](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (배리언트) | 어느 논리적 허용 계층을 차지하는가? | [상세](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (커널 `Shape`) | 집계 캐리어 — `ModuleShape` 그 자체가 아키텍처 지문입니다. | [상세](./shape.md) |

### 이행 증명 기본 요소 {#discharge-attestation-primitive}

| # | 기본 요소 | Verum 표면 문법 | 답하는 질문 | 심층 문서 |
|---|-----------|---------------|---------------------|-----------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | cog가 자신의 Constructive / Verifiable / Executable 이행을 어떻게 증명하는가? | [상세](./cve.md) |

### cog 간 기본 요소 {#cross-cog-primitive}

| # | 기본 요소 | Verum 표면 문법 | 답하는 질문 | 심층 문서 |
|---|-----------|---------------|---------------------|-----------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | *cog 전체 그래프*는 함께 어떤 모습을 이루는가? | [상세](./corpus.md) |

## 2. 집계 캐리어 — `Shape` {#2-the-aggregate-shape}

모든 cog는 `@arch_module(...)` 애트리뷰트를 통해 아키텍처적 의도를 선언합니다.
컴파일러는 이 애트리뷰트를 커널 캐리어인 `verum_kernel::arch::Shape`로 읽어들이며,
이는 표준 라이브러리에서 `core.architecture.types.ModuleShape`로 미러링됩니다.
`ModuleShape`는 cog별 기본 요소, 작성된 capability 존재 플래그, CVE 폐쇄(closure) 삼중쌍,
선택적 CVE 선언, 그리고 엄격 모드 플래그를 결합한 13필드 레코드입니다:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape`는 cog의 아키텍처 타입입니다. 호환되는 shape를 가진 두 cog는
`A ⊗ B` 아래에서 직접 합성되며, 기반(foundation)이나 실행 티어(execution tier)가
일치하지 않는 cog에는 명시적 브리지(bridge)가 필요합니다([composition](./composition.md) 참조).

## 3. `@arch_module`이 `Shape`로 읽히는 방식 {#3-how-archmodule-reads-onto-shape}

이 애너테이션은 임의의 순서로 명명된 인수를 받습니다. 소프트 모드에서는
모든 필드가 선택 사항이며 `shape_default_for_unannotated()`를 기본값으로 사용합니다.
최소 애너테이션의 예시는 다음과 같습니다:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…이는 `exposes` / `requires` 제약이 생략된 상태
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc`(기본값),
`MsfsStratum.LFnd`, `strict: false`, 그리고 `declarations: Maybe.None`을 갖는 shape를 생성합니다.

전체 엄격 모드 `Theorem` 선언은 CVE 폐쇄와 `ShapeDeclarations`를 함께 제공합니다:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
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
module my_app.fetcher;
```

컴파일러는 파싱 단계에서 각 필드를 개별적으로 검증한 다음, cog 본문 및
피어 레지스트리와 대조하여 shape를 검사합니다. 본문이 사용하지 않는 capability를
`requires`에 선언하는 것은 보수적인 허용입니다(호출 그래프가 닫히면
`verum arch query`가 이를 `dead_rights`로 표면화하거나, 관련 capability에 대해
`AP-017 OrphanCapability` 경고를 발생시킵니다). 반대로 본문이 작성된
`requires` 목록 바깥의 인식된 capability를 사용하는 경우는
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)입니다.

## 4. "새 문법 없음" 원칙 {#4-the-discipline-of-no-new-grammar}

모든 기본 요소는 기존 Verum 문법의 세 가지 형태 중 하나를 사용합니다:

- **배리언트 타입** (`type X is A | B(T) | …`)은 열거형을 담습니다:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding` 등.
- **레코드 타입** (`type X is { … }`)은 집계를 담습니다: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **애트리뷰트** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`)는 선언에 부착되는 애너테이션을 담습니다.

`architecture` 키워드는 없습니다. `capability` 키워드도 없습니다.
아키텍처 cog를 위한 특별한 `module …` 선언 형식도 없습니다.
이 원칙은 *엄격합니다*. 새로운 문법 생성 규칙을 요구하는 확장이라면,
그 자체로 해당 기본 요소가 표준 집합에 속하지 않는다는 증거가 됩니다.

이 원칙은 세 가지 측면에서 이점을 제공합니다:

1. **도구 재사용.** LSP, 포매터, 파서, 타입 검사기, 매크로 확장기 모두
   특별 사례 문법 규칙 없이 ATS-V 코드에서 그대로 동작합니다.
2. **점진적 마이그레이션 편의성.** 코드베이스는 플래그 데이(flag day),
   파서 버전 분리, 언어 서버 업그레이드 없이 한 번에 하나의 cog씩
   점진적으로 ATS-V를 도입할 수 있습니다.
3. **자기 적용.** ATS-V 자신의 `core.architecture.types` cog 역시
   `@arch_module(...)`로 애너테이션되어 있습니다. 애플리케이션 코드를
   검증하는 타입 검사기가 ATS-V 자체의 기본 요소도 동일하게 검증합니다.
   특권적인 우회 경로는 존재하지 않습니다.

## 5. 사전 맥락 없이 기본 요소 읽기 {#5-reading-primitives-without-context}

각 기본 요소의 심층 페이지는 독립적으로 완결되어 있습니다.
[boundary](./boundary.md)를 먼저 읽지 않고도 [capability](./capability.md)를
읽을 수 있습니다. 심층 문서 내부의 상호 참조는 모두 이 카테고리의 다른 문서와
관련 `core/` 표준 라이브러리 타입을 가리키며, 내부 명세는 절대 참조하지 않습니다.

아키텍처 타이핑에 대한 사전 경험 없이 시스템에 진입하는 독자는 다음 순서로
읽을 때 가장 큰 효과를 얻을 수 있습니다:

1. **[Lifecycle](./lifecycle.md)** — CVE 7-기호 분류체계입니다.
   Lifecycle은 가장 단순한 기본 요소이자 코드 리뷰에서 가장 자주 드러나는 요소입니다.
2. **[Capability](./capability.md)** — 일급 "권한(permission)" 타입입니다.
   Capability는 아키텍처 권한의 단위이며 합성에 걸쳐 보존됩니다.
3. **[Shape](./shape.md)** — 집계 캐리어입니다. Lifecycle과 Capability에
   익숙해지면 `ModuleShape`의 나머지 필드들도 쉽게 읽힙니다.
4. **[Foundation](./foundation.md)** — 메타이론적 프로파일입니다.
   여러 증명 코퍼스를 혼합해 사용하는 팀에게 특히 중요합니다.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** —
   실행 배치 및 논리적 허용 위치 지정입니다. 대부분의 cog는 기본값
   (`MultiTier([Interp, Aot])` 또는 `Aot`, `LFnd`)을 사용하며,
   이들은 주로 티어 간 브리지와 증명 코퍼스 계층화에서 중요해집니다.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   cog 간 트래픽 규율입니다. 대부분의 cog는 합리적인 기본값을 사용하며,
   다중 cog 프로젝트에서 핵심적인 역할을 합니다.

## 6. 예제로 보는 규율 {#6-the-discipline-by-example}

간단한 실전 예제를 통해 기본 요소들이 어떻게 맞물려 동작하는지 확인할 수 있습니다.
다음과 같은 아키텍처 의도를 가진 결제 정산(payment-settlement) cog가 있다고 가정합니다:

- *Theorem 등급* 산출물(전체 CVE 폐쇄와 선언된 `Purpose` / `CognitiveSubstrate`를
  갖춘 핵심 기반).
- 원장 데이터베이스 읽기, 정산 쓰기, 사기 탐지기로의 아웃바운드 gRPC, 로거/설정 읽기를
  요구하며, 상위 호출자에게는 정산 영속화(settlement persistence)를 제공합니다.
- `payment.fraud` 및 `payment.audit`과 합성됩니다.
- ZFC + 2-inacc 기반, `LFnd` 계층에서 AOT Tier 1로 실행됩니다.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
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

ATS-V 단계는 이를 서로 맞물리는 여덟 가지 의무로 해석합니다:

1. **Lifecycle** — `[T]` Theorem을 선언합니다. 완전한 CVE 폐쇄가 필수이며
   (`AP-010`), 엄격 모드에서는 `Purpose`(`AP-037`)와
   `CognitiveSubstrate`(`AP-038`)가 요구됩니다.
2. **Foundation** — 증명 코퍼스는 `ZfcTwoInacc`를 사용합니다. HoTT나
   Cubical에 대한 외부 인용에는 펑터 브리지(`AP-005`, `AP-026`)가 필요합니다.
3. **Stratum** — `LFnd`에 자리 잡습니다. `LAbs` 선언은 무조건 거부됩니다
   (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — 본문은 AOT Tier 1을 대상으로 합니다. 호환되지 않는 피어
   티어는 `AP-004 TierMixing`을 유발합니다(`verum_kernel::arch_parse`에
   `@bridge_tier(...)` 파서가 존재하지만, `check_tier_mixing`은 아직
   불일치를 억제하기 위해 `@bridge_tier`를 참조하지는 않습니다).
5. **Capability `requires`** — 본문이 행사할 수 있는 권한(원장 읽기, 정산 쓰기,
   아웃바운드 gRPC, 로거, 설정)을 고정합니다. `requires` 밖의 인식된 본문
   capability는 `AP-001 CapabilityEscalation`을 유발합니다.
6. **Capability `exposes`** — 합성 피어에게 제공되는 표면을 선언합니다
   (`B.requires ⊆ A.exposes`, `verum_kernel::arch_composition` 및 커널
   프로브에서 `AP-018 MissingHandoff`로 강제됨; `phase_ats_v`에는 아직
   연결되지 않음). 이는 본문 자체의 권한을 확장하지 않습니다.
7. **Boundary 불변식** — all-or-nothing 의미론, 인증 우선 처리,
   백프레셔 준수를 선언합니다(`AP-012 InvariantViolation`과
   `AP-014 UnauthenticatedCrossing`은 `verum_kernel::arch_anti_pattern`에
   있으며, 현재는 `phase_ats_v`의 본문 순회에서 채워지기보다 `arch_probe`
   / 단위 테스트를 통해 실행됩니다).
8. **Composition** — 피어 수명 주기 순서(`AP-009` / `AP-024`) 및 피어
   기반 호환성(`AP-005` / `AP-019`)을 위해 `payment.fraud`와
   `payment.audit`으로 나가는 피어 간선을 선언합니다. 순환 탐지(`AP-003`)는
   해석된 `mount` 간선에 대해 `verum audit --arch-corpus`에서 실행됩니다
   (`phase_ats_v`의 `composes_with`에서는 아직 연결되지 않음).

이러한 의무는 타입 시스템 내부에 자리합니다. ATS-V 단계는 일반 타입 오류와 함께
각 위반에 대해 안정적인 `ATS-V-AP-NNN` 진단을 발행합니다.

## 7. 각 기본 요소가 시스템의 나머지와 연결되는 지점 {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| 기본 요소 | 연결 대상 … |
|-----------|---------------|
| **Capability** | 속성 시스템(`PropertySet`), 컨텍스트 시스템(`using [...]`), 행 기반(row-based) capability 추론(`verum arch query`), 그리고 [세 가지 직교 축](../orthogonality.md). |
| **Boundary** | 와이어 인코딩(`core.encoding`), 백프레셔(`core.runtime`), 인증(`core.security`). |
| **Composition** | 모듈 시스템(`mount`), `core.architecture.composition`, cog 패키지 의존성(`verum package`). |
| **Lifecycle** | CVE([일곱 가지 기호](../cve/seven-symbols.md)), 감사 보고서, 증명 코퍼스 성숙화. |
| **Foundation** | 프레임워크 공리 인벤토리(`verum audit --framework-axioms`), 기반 분류(`verum audit --foundation-profiles`), 증명 내보내기. |
| **Tier** | VBC(Verum 바이트코드) + LLVM AOT + GPU 파이프라인; `verum run --interp` vs `--aot`. |
| **Stratum** | 논리적 허용 가능성(`AP-011`) 및 [MSFS 좌표](../../verification/msfs-coord.md) 규율. |
| **Shape** | 집계 캐리어 — `verum arch check`, `verum arch query`, `verum inspect`, 그리고 모든 ATS-V 감사 게이트에서 소비됩니다. |

각 연결 지점은 해당하는 심층 문서 내부에 자세히 문서화되어 있습니다.

## 8. ATS-V 애너테이션이 *아닌* 것 {#8-what-ats-v-annotation-is-not}

흔한 오해를 방지하기 위한 몇 가지 명확한 설명입니다.

- **`@arch_module(...)`은 런타임 권한 시스템이 아닙니다.** 이는 본문과 피어
  그래프에 대해 정적으로 검사되는 *타입*, 즉 정적 아키텍처 명세입니다.
  런타임 의존성 연결은 [컨텍스트 시스템](../../language/context-system.md)의 역할입니다.
- **`ModuleShape`는 호출별 런타임 표현을 갖지 않습니다.** 컴파일러는 컴파일 시점에
  `Shape`를 정적으로 검사하며 런타임 디스패치 오버헤드는 전혀 없습니다. 소스 코드 없는
  공급망 감사를 위해, AOT 바이너리는 `verum inspect <binary> [--json]`으로 읽을 수
  있는 읽기 전용 `VERUM_SHAPE_MANIFEST_v1` JSON 매니페스트를 내장합니다.
- **`requires`를 과잉 선언하는 것은 보수적 허용이지, 권한 상승 오류가 아닙니다.**
  *과소 선언*(본문이 작성된 `requires` 목록 밖의 X를 사용하는 경우)이
  `AP-001`을 유발합니다. 과잉 선언된 미사용 항목은 호출 그래프가 닫히면
  `verum arch query`에서 `dead_rights`로 표시됩니다(관련 미사용 capability는
  `AP-017` 경고를 발행합니다).
- **`requires: []`는 `requires`를 생략한 것과 같지 않습니다.** 명시적인 빈 목록은
  본문이 요구하는 capability를 0개로 제약합니다(`capability_fields.requires == true`).
  반면 `requires`를 생략하면 본문이 제약되지 않은 상태로 남습니다
  (`capability_fields.requires == false`). 이와 대조적으로 `composes_with: []`는
  단순히 나가는 합성 피어가 없음을 선언할 뿐입니다.

## 9. 상호 참조 {#9-cross-references}

- [Capability — 일급 가능성](./capability.md)
- [Boundary — 타입이 지정된 cog 간 트래픽](./boundary.md)
- [Composition — cog 합성 대수](./composition.md)
- [Lifecycle — CVE 7-기호 분류체계](./lifecycle.md)
- [Foundation — 메타이론적 프로파일](./foundation.md)
- [Tier — 실행 배치](./tier.md)
- [Stratum — 논리적 허용 계층](./stratum.md)
- [Shape — 집계 캐리어](./shape.md)
- [CVE — Constructive / Verifiable / Executable 기본 요소](./cve.md)
- [Corpus — cog 간 기본 요소](./corpus.md)
- [세 가지 직교 축](../orthogonality.md) — capability vs 계산 속성 vs 컨텍스트.
- [안티패턴 개요](../anti-patterns/overview.md) — ATS-V가 다섯 개 대역(`AP-001`..`AP-046`)에서
  탐지하는 마흔여섯 가지 표준 결함.
- [감사 프로토콜](../audit-protocol.md) — Shape를 소비하는 감사 게이트 실행 방법.
