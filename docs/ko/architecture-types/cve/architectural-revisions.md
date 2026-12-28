---
sidebar_position: 7
title: "CVE — 아키텍처 개정 연대기"
description: "§20.4 자기 적용 연대기 — CVE 아키텍처 명세가 비평을 거쳐 어떻게 진화하고, 결함이 어떻게 등록되며, 범위에 따라 개정이 L4 또는 L2에 어떻게 반영되는지 설명합니다."
slug: "/ko/docs/architecture-types/cve/architectural-revisions"
locale: "ko"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — 아키텍처 개정 연대기 {#cve-architectural-revisions-chronicle}

## 문서 CVE 자기 적용 {#document-cve-declarations}

이 페이지는 구성상 L4 자기 적용적(L4-self-applicative)입니다.
즉, CVE-L4 아키텍처 법칙이 진화하는 절차를 문서화하며,
그 절차 자체가 바로 이 문서에 대해 작동합니다.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // 모든 결함 레코드는 §3 스키마를 포함
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` 정리(Theorem) (연대기 자체의 §1이 연대기 산출물의
CVE 폐쇄성을 증명합니다 — 아래 §1 참조). 이 문서가 자기 자신에 대한
연산자의 고정점**이기 때문에** `self_reference` 선언은 `Maybe.None`이 아닙니다.

명시적인 개정 메커니즘이 없는 CVE-L4 아키텍처 법칙은, 호스트 지식
체계가 진화하는 속도에 비례해 교조화됩니다. 경직을 방지하기 위해
CVE 아키텍처는 CVE-L5의 감사 연대기([7개 계층](./seven-layers.md)
참조)와 대칭을 이루되 아키텍처 법칙 자체에 작동하는 **명시적 개정
절차**를 CVE-L4에 구비합니다.
아키텍처에 대해 결함이 등록되면 종류별로 분류된 뒤 적절한 계층에서
해결됩니다.

- **L4 개정(L4-revision)** — 아키텍처 법칙 자체를 수정합니다
  (절을 고쳐 쓰거나, 명확화를 위한 기본 요소를 추가하거나,
  축을 재진술합니다).
- **L2 정제(L2-refinement)** — 아키텍처 법칙을 건드리지 않고
  적용 방법론 계층을 정제합니다(안티패턴 검사, 커널 해제(kernel
  discharge), 교차 측 핀(cross-side pin)을 추가하거나,
  특정 축의 도메인별 기준을 정제합니다).

이 페이지는 연대기의 구조, 이를 운용 가능하게 만드는 Verum 측
`ArchitecturalDefect` 레코드, 첫 번째 개정에서의 자기 적용(이전
아키텍처의 일곱 가지 결함, 모두 L4에서 해결됨 — 아래 §4 참조),
그리고 두 번째 개정(§16 발화 위생을 타입이 부여된 선언 속성으로
운용화하여 [열린 불변량 4](#open-invariant-4)를 닫음 — 아래 §7
참조)을 문서화합니다.

## 1. CVE 폐쇄 산출물로서의 연대기 {#1-the-chronicle-as-a-cve-closed-artefact}

아키텍처 개정 연대기 자체도 CVE 폐쇄의 대상입니다.

- **K (구성적, Constructive)** — 레코드 형식이 완전히 명세되어
  있으며(아래 §3 참조) Verum 측 `ArchitecturalDefect` 레코드에
  그대로 반영되어 있습니다.
- **V (검증 가능, Verifiable)** — 등록된 모든 개정은 아키텍처
  법칙 자기 감사의 세 가지 핵심 기준에 대해 검증됩니다.
  1. **생산성(Productivity).** 이 원칙을 적용하면 CVE 감사를
     통과하는 산출물이 나오는가? CVE에 따라 구축된 코퍼스가
     체계적으로 `[T]`-성숙 산출물을 산출한다면, 이 원칙은 생산성을
     입증합니다. 반면 CVE 충실성을 표방하는 시스템들이 `[I]`
     위반자로 가득 찬다면, 이 원칙은 실제로 적용되지 않고 있거나
     부실하게 명세된 것입니다.
  2. **비평 하의 반취약성(Antifragility under critique).** 이
     연대기에 기록되는 일련의 독립적 감사와 반증 시도는, 핵심
     골격을 파괴하지 않은 채 아키텍처를 변경 없이 유지하거나 더
     정교하게 다듬는 결과로 이어져야 합니다. 비평할 때마다 실질적
     부분이 무너진다면 그 원칙은 불안정합니다.
  3. **계층화의 최소성(Minimality of stratification).** 7개
     계층과 3개 축은 계층 간 누수 없이 산출물을 깔끔하게 분리해야
     합니다. 결함이 체계적으로 단일 계층에 국한되지 않는다면,
     이 원칙에는 중복되거나 누락된 범주가 있는 것입니다.
- **E (실행 가능, Executable)** — 해결 절차는 L3 메타방법론적
  디스패치를 통해 실행 가능합니다. L4 개정으로 분류된 결함은
  아키텍처 법칙을 수정하고, L2 정제로 분류된 결함은 L4를 건드리지
  않고 방법론 계층을 수정합니다. Verum 측
  [`AntiPatternCode` 목록](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  (`core.architecture.anti_patterns.AntiPatternCode`)과
  [`ArchitecturalDefect` 레코드](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`)는 이
  절차를 기계가 다룰 수 있게 만듭니다.

이로써 아키텍처 법칙의 재귀가 닫힙니다. 즉, 법칙의 진화는 외부
권위에 호소하지 않고 법칙 자체에 의해 규율됩니다.

아키텍처 법칙의 검증은 객체 수준 정리(object-level theorem)의
검증과는 다른 계층에 속합니다. 객체 수준 주장(정리, 프로그램,
법령)은 완전한 CVE⁺ 폐쇄의 대상입니다. 다른 산출물의 폐쇄성을
**측정하는 기준**이 되는 법칙인 아키텍처 법칙은 형식 검증이
아니라 **운용 검증(operational verification)**, 즉 위의 기준
1~3의 대상입니다. 이는 면제나 허점이 아니라, 아키텍처가 자신의
계층(L4)에 올바르게 **자기 국소화(self-localisation)**된 것입니다.
L4 내부에서는 운용적 생산성, 도구 불변성, 성숙한 시스템 생성
능력이라는 다른 성숙도 기준이 적용됩니다. CVE 아키텍처는 이
기준들을 충족합니다.

이러한 운용 검증은 아키텍처 법칙에서 전형적입니다(예를 들어
ISO/IEC/IEEE 15288은 정리가 아니라 산업 실무를 통해 검증됩니다).
향후 충분히 풍부한 메타 범주 안에서 CVE를 L0 정리로 형식화하는
것도 가능합니다(지식 산출물 범주들 사이의 사상(morphism)에 관한
범주론적 진술). 이러한 형식화는 원래 시스템에서의 L4 역할을
철회하지 않으면서도 더 풍부한 시스템에서 CVE를 L4에서 L0으로
끌어올릴 것입니다. 한 시스템의 메타 주장이 더 풍부한 시스템의
객체가 되는 것은 전형적인 패턴입니다.

## 2. 결함 종류 분류 {#defect-kinds}

등록된 모든 결함은 네 가지 표준 종류(`core.architecture.types.DefectKind`
/ `verum_kernel::arch::DefectKind`) 중 하나를 갖습니다.

| 종류 | 배리언트 | 의미론 |
|---|---|---|
| **거짓 거부(False rejection)** | `DefectKind.FalseRejection` | 실무에서 성숙하고 견고함이 입증된 산출물을 원칙이 체계적으로 거부합니다. 원칙의 술어가 지나치게 엄격하다는 증거입니다. |
| **거짓 수용(False acceptance)** | `DefectKind.FalseAcceptance` | 이후 불안정함이 드러난 산출물을 원칙이 체계적으로 성숙 상태로 승인합니다. 원칙의 술어가 지나치게 느슨하다는 증거입니다. |
| **계층 간 누수(Inter-layer leak)** | `DefectKind.InterLayerLeak` | 7개 계층화 중 단일 계층에 국한할 수 없는 결함입니다. 현재 계층화가 지나치게 성기거나, 지나치게 세밀하거나, 잘못 분할되었다는 증거입니다. |
| **기타(Other)** | `DefectKind.OtherDefect(reason)` | 세 가지 표준 종류 밖의 결함으로, 분류(triage)를 위한 자유 형식 설명을 포함합니다. |

종류에 따라 해결 경로가 결정됩니다. 거짓 거부와 거짓 수용 결함은
대개 L4에서 해결되며(술어가 잘못된 경우), 계층 간 누수 결함은
대개 L2에서 해결되지만(방법론 계층이 계층 경계를 잘못 해석한 경우)
계층화 자체를 개정해야 한다면 L4로 격상될 수 있습니다.

## 3. `ArchitecturalDefect` 레코드 {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // 간략한 식별자
    arch_version: Text,          // 결함이 제기된 아키텍처 버전
    submitted_on: Text,          // 절대 날짜 (ISO 형식)
    submitter: Text,             // 제출자 식별자
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // 결함을 입증하는 구체적 산출물 포인터
    application_context: Text,   // 결함이 발현된 도메인 및 작업
    observed_result: Text,       // 실제로 일어난 결과
    expected_result: Text,       // 올바랐어야 할 결과
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Rust 측 대응 타입은 `verum_kernel::arch::ArchitecturalDefect`이며,
`crates/verum_kernel/tests/k_arch_v_alignment.rs`의
`pin_architectural_defect_format`에 의해 고정됩니다.

## 4. 첫 번째 연대기 기록 — 자기 적용 {#first-entry}

아키텍처 자체의 개정 절차는 먼저 아키텍처 그 자체에 적용되었습니다.
이전 개정판(v0.3)에 대해 일곱 가지 결함이 등록되었고 이 연대기를
통해 해결되어 v0.4가 산출되었습니다. 규율을 보여주기 위해 첫 번째
결함은 전체 레코드 형식으로 제시하며, 나머지 여섯 가지는 축약
형식으로 제시합니다(각 경우 위의 §3에 따른 전체 레코드 필드는
축약된 서술로부터 복원할 수 있습니다).

### 결함 1 — E 축의 의미적 모호성 {#defect-1-semantic-blur-on-the-e-axis}

**레코드 (CVE-L4).**

| 필드 | 값 |
|---|---|
| **단축 이름(Short name)** | E 축의 의미적 모호성 |
| **아키텍처 버전(Architecture version)** | v0.3 |
| **종류(Kind)** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **증거 산출물(Witness artefact)** | 이전 개정판의 §2.3; 세 가지 의미를 구분하지 않은 단순 문구 "working representation" |
| **적용 맥락(Application context)** | 과거 실행 이력은 있으나 재배포를 위한 현재의 구조적 준비 상태가 결여된 프로그램에 대한 CVE 감사 |
| **관찰 결과(Observed result)** | 산출물이 과거 실행 덕분에 "E-폐쇄" 지위를 얻었으나 현재 형태로는 배포 불가능하여, 형식적 E 축이 실제 운용 상태를 반영하지 못함 |
| **기대 결과(Expected result)** | E 축은 현재 실행 사실 및 과거 사용 연대기와 구분되는 **배포를 위한 구조적 준비 상태(structural readiness for deployment)**를 요구함 |
| **제안된 해결책(Proposed resolution)** | `Resolution.L4Revision` — 명시적인 세 가지 의미 구분을 도입하고 `StructuralReadiness`를 E의 표준 해석으로 고정 |
| **반영된 해결책(Resolution landed)** | `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`을 구분하는 새 절 추가; 원칙 진술, 결정 규칙, 감사 레코드 형식, 주요 결과 전반에 반영; 양측에 새 타입 `ExecutabilitySense` 추가; 건전성 핀 `executability_sense_canonical_unique`가 단일 표준 해석을 강제하여 감사 시 세 가지 의미가 암묵적으로 혼동되지 않도록 보장 |

**운용화 (CVE-L0).**

- `core/architecture/types.vr`에 세 배리언트를 가진
  [`ExecutabilitySense`](./three-axes.md#three-senses) 열거형 정의;
- `core/architecture/types.vr`의 건전성 핀
  `executability_sense_canonical_unique`;
- `core/architecture/types.vr`의
  `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` 필드;
- 감사 레코드 형식이 `e_sense`를 명시적으로 포함함.

### 결함 2 — 감사 종료 기준 누락 {#defect-2-audit-termination-missing}

**레코드 (CVE-L4).**

**종류(Kind).** `DefectKind.OtherDefect("no halting criterion for the audit procedure")` — 운용 요소 누락.

**증거(Witness).** 이전 개정판 §3.3의 결정 규칙은 결함 있는 산출물에
대해 취할 조치(보충, 강등, 삭제)는 고정했으나, 감사 절차 자체를
닫는 기준은 규정하지 않았습니다.

**관찰(Observed).** CVE 감사가 종료 지점 없이 끊임없는 다듬기로
표류했습니다 — *무한 감사(boundless audit)* 안티패턴입니다.

**해결(Resolution).** `Resolution.L4Revision` —
[선언된 목적을 통한 명시적 감사 종료 기준](./overview.md#purpose-disclosure)을
도입했습니다. 즉, 산출물의 구성이 `Purpose`에 선언된 임계치를
충족하면 감사가 종료됩니다. 감사 레코드 형식에는 `Purpose`와
`audit_complete?` 필드가 추가되었으며, 결정 규칙은 목적이 충족되면
세 가지 조치 중 어느 것도 적용되지 않음([네 번째 해결책](./seven-configurations.md#deciding-rule):
변경 없는 보존)을 명확히 합니다.

**운용화 (CVE-L0).**

- `core/architecture/types.vr` 및 `crates/verum_kernel/src/arch.rs`에
  새 타입 `Purpose`, `CveThresholdK`, `CveThresholdV`,
  `CveThresholdE` 추가;
- `core/architecture/types.vr`의
  `ShapeDeclarations.purpose: Maybe<Purpose>` 필드;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)이
  `Purpose`가 선언되지 않은 모든 `strict: true` cog에 대해 `Error`
  심각도로 발생 — `crates/verum_kernel/src/arch_anti_pattern.rs`의
  술어 `check_boundless_audit` (현재 `d.purpose.is_some()`을 검사하며,
  `k_min`/`v_min`/`e_min`은 다운스트림 감사 소비자를 위해 파싱되어
  `ShapeDeclarations`에 저장됩니다).

### 결함 3 — 암묵적 인지·방법론적 보편주의 {#defect-3-implicit-cognitive-methodological-universalism}

**레코드 (CVE-L4).**

**종류(Kind).** `DefectKind.FalseRejection` — 분석적 분절
가능성(analytical articulability) 너머 영역(장인의 체화된 경험,
특유한 문체, 전체론적·관계적 실천)에 있는 성숙한 산출물을 원칙이
체계적으로 거부했습니다.

**증거(Witness).** 이전 개정판의 §1은 자신의 기질(substrate)을
선언하지 않은 채, 제한된 영역이 없는 보편적·중립적 장치처럼
서술했습니다.

**관찰(Observed).** 발화 불가능한 숙련 영역의 산출물들이 고유의
기질(CVE의 분석적-분해적 판단 방식과는 다른 성숙도 판단 방식)에서는
성숙함에도 불구하고 형식적으로 `[I]` 위반자로 분류되었습니다.

**해결(Resolution).** `Resolution.L4Revision` —
[분석적-분해적 기질](./overview.md#substrate-disclosure)을 명시적으로
선언하고, 대안적 기질들의 동등성을 확인하며, CVE 영역을 모든
산출물의 *발화 가능한 윤곽(articulable contour)*으로 한정하고,
[CVE 영역 대 CVE 외 영역](./overview.md#cve-zone) 경계를 명시했습니다.

**운용화 (CVE-L0).**

- `core/architecture/types.vr` 및 `crates/verum_kernel/src/arch.rs`에
  네 배리언트(`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`)를 가진 새 타입
  `CognitiveSubstrate` 추가;
- `core/architecture/types.vr`의
  `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` 필드;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)이
  기질이 선언되지 않은 엄격 모드(strict-mode) `[T]` cog에 대해
  `Error` 심각도로 발생 —
  `crates/verum_kernel/src/arch_anti_pattern.rs`의 술어
  `check_implicit_substrate`.

### 결함 4 — Curry-Howard-Lawvere 과잉 외삽 {#defect-4-curry-howard-lawvere-over-extrapolation}

**레코드 (CVE-L4).**

**종류(Kind).** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**증거(Witness).** 이전 개정판의 §4는 제목이 ("정초(anchoring)"가
아니라) "Formal base"였으며, CHL을 여러 병렬 정초 중 가장 발전한
것이 아니라 CVE의 보편적 정초인 것처럼 암시했습니다.

**관찰(Observed).** CHL 형식화가 없는 도메인(제어 이론, 분산
프로토콜, 제도 설계)이 자신이 충족하지 않는 CHL 의미론을 암묵적으로
상속받았고, 그 도메인 고유의 정초들은 인식되지 못한 채 남았습니다.

**해결(Resolution).** `Resolution.L4Revision` — §4의 제목을
"Formal anchoring(형식적 정초)"으로 변경하고, 병렬 도메인 정초(오토마타
이론, 제어 이론, 분산 프로토콜, 함수형 시스템, 제도 설계)를 담은
§4.5를 추가했으며, (형식적 정초 이전의) *방법론적 CVE*와 (정초
이후의) *정초된 형식 CVE(anchored-formal CVE)*를 구분했습니다.

**운용화 (CVE-L0).**

- `core/architecture/types.vr` 및 `crates/verum_kernel/src/arch.rs`에
  일곱 배리언트를 가진 새 타입 `FormalAnchoring` 추가;
- `core/architecture/types.vr`의
  `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` 필드;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)이
  비-CHL 기반(`CustomFoundation`) 하에 정초 선언이 없는 모든 `[T]`
  cog에 대해 발생(엄격 모드에서는 `Error`, 그 외에는 `Warning`) —
  `crates/verum_kernel/src/arch_anti_pattern.rs`의 술어
  `check_anchoring_overextension`.

### 결함 5 — 문화적으로 편중된 계보 {#defect-5-culturally-particular-lineage}

**레코드 (CVE-L4).**

**종류(Kind).** `DefectKind.FalseRejection` — 엄밀한 지식 작업의
성숙한 병렬 전통들을 인용하지 않음.

**증거(Witness).** 이전 개정판의 §19는 자신의 문화적 국소화를
선언하지 않은 채 다섯 가지 서구 기초 계보만을 나열했습니다.

**관찰(Observed).** 병렬 전통들(고전 인도의 Nyāya, 중세 이슬람의
kalām/uṣūl al-fiqh, 중국의 법전 편찬, Mādhyamika /
Dignāga–Dharmakīrti를 통한 불교 개념 분석, 헬레니즘 삼단논법)이
마치 존재하지 않거나 열등한 것처럼 계보에서 암묵적으로
누락되었습니다.

**해결(Resolution).** `Resolution.L4Revision` — 이 선택을 선호가
아니라 *현재의 형식적 준비 상태*(CHL이 결정화된 서구 수리-공학 계보)에
대한 사실 확인(constatation)으로 고정하고,
[병렬 전통들](./overview.md#lineage-boundary)을 열린 연구 방향으로
등록하며, 서구의 유일성을 주장하지 **않고**, 형식화가 성숙함에 따라
병렬 정초들을 수용하기로 했습니다.

**운용화 (CVE-L0).**

- [계보 경계 절](./overview.md#lineage-boundary)이 해당 선택과
  열린 방향을 문서화함;
- `FormalAnchoring.CustomAnchoring(name)` 배리언트
  (`core/architecture/types.vr`, 대응 타입
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`)가
  어떤 전통에서 온 사용자 등록 정초도 지원함.

### 결함 6 — 계층화 교조주의 {#defect-6-stratification-dogma}

**레코드 (CVE-L4).**

**종류(Kind).** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**증거(Witness).** 이전 개정판의 §6은 7개 계층을 "최소 집합(the
minimal set)"이라 부르며 이것이 유일하게 올바른 계층화인 것처럼
시사했습니다.

**관찰(Observed).** 더 성기거나 더 세밀한 계층화가 검토 없이
거부되었으며, 계층 수를 개정하는 일은 허용 가능한 것으로 간주되지
않았습니다.

**해결(Resolution).** `Resolution.L4Revision` — 체계적인 관찰 결과
계층 간 누수나 도구 중복이 드러날 경우 바로 이 연대기를 통해 개정할
수 있는 명시적 가능성과 함께, 7개 계층을 **작업 집합(working set)**으로
재정식화했습니다. 이 선택이 교조적 선택이 아니라 운용적 선택임을
명시했습니다.

**운용화 (CVE-L0).**

- [7개 계층 소개](./seven-layers.md)가 계층화를 작업 집합으로
  서술함;
- 연대기는 타당한 근거가 있을 때 계층 수를 개정하는 표준
  메커니즘임.

### 결함 7 — 미래 실무 명세에 대한 예측적 과잉 투자 {#defect-7-predictive-over-investment-in-future-practices-specification}

**레코드 (CVE-L4).**

**종류(Kind).** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**증거(Witness).** 이전 개정판의 §21은 직설법("AGI X는 CVE 폐쇄 Y를
요구할 것이다")을 사용하여 CVE의 타당성을 특정 시나리오의 실현
여부에 결부시켰습니다.

**관찰(Observed).** 미래 실무에 대한 논의가 예측처럼 읽혔으며,
특정 시나리오가 실현되지 않으면 CVE의 적용 가능성 자체가 훼손되는
것처럼 보였습니다.

**해결(Resolution).** `Resolution.L4Revision` — §21을 **조건법(conditional
mood)**으로 고쳐 썼습니다("도메인 X가 출현한다면, 그 CVE 폐쇄는 Y를
요구한다"). 이 명세는 아직 존재하지 않는 분과가 존재할 것이라는
예측이 아니라, 그 분과에 *무엇이 요구될 것인가*에 관한 방법론적
L3 진술로 자리합니다.

**운용화 (CVE-L0).** 타입 시스템 수준에는 해당 사항이 없습니다.
조건법 규율은 사용자 코드에 대해 검사 가능한 술어가 아니라 명세
작성 관례이기 때문입니다. 아래 §7의 [열린 불변량 6](#finding-r6)으로
추적됩니다.

### 첫 번째 개정의 종합 판정 {#summary-verdict-of-the-first-revision}

일곱 가지 결함 모두 **L4(아키텍처 개정)**에서 해결되었습니다.
이들은 특정 도메인에 아키텍처를 적용하는 방법론이 아니라 아키텍처
법칙 자체에 관한 것이었기 때문입니다. **핵심 골격(load-bearing
core)** — K/V/E 삼중 폐쇄, 7개 계층화, 감사 프로토콜, 상태
분류체계 — 은 변경 없이 보존되었습니다. 이번 개정은 문서의
**명시적 자기 인식(explicit self-awareness)**을 다음과 같이
확장했습니다.

- 고유의 인지 기질(분석적-분해적);
- 형식적 정초의 경계(CHL을 대표로 하되 병렬 정초를 인정함);
- 계보의 문화적 국소화(선호가 아닌 사실 확인으로서의 서구
  수리-공학 계보);
- 계층화의 운용성(작업 집합으로서의 7개 계층);
- 감사의 종료 기준(선언된 목적);
- 예측적 명세의 조건법적 지위.

핵심 골격은 재조립되지 않았습니다. 이는 아키텍처 자신의 자료 위에서
작동한 아키텍처 개정 연대기의 **첫 번째 공개 실증**이자, 서술로서의
L4 자기 적용에서 관찰 가능한 행위로서의 L4 자기 적용으로의
전환입니다.

이 일곱 가지 결함 수정의 Verum 측 운용화는 두 계층에 걸쳐
구현됩니다.

- **타입 시스템 계층** — `core/architecture/types.vr`에 정의된
  타입들(`crates/verum_kernel/src/arch.rs`에 대응):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **안티패턴 계층** — 목적, 기질, 정초 공개를 다루는 표준 46개
  패턴 목록 중 `AP-037`, `AP-038`, `AP-039` 항목(`AP-033`..`AP-036`은
  인용, 가설, 해석, 관찰자 사칭 위생을 다루며, `AP-040`은 아래
  §7의 열린 불변량 4를 닫습니다).

## 5. 새로운 결함이 등록되는 절차 {#5-how-a-new-defect-gets-registered}

절차는 명세 §20.4를 반영합니다.

1. **관찰(Observe).** 검토자나 외부 연구자가 아키텍처의 원칙이
   (a) 실무에서 성숙함이 입증된 산출물을 체계적으로 거부하거나,
   (b) 이후 불안정함이 드러난 산출물을 성숙 상태로 승인하거나,
   (c) 현재의 계층화로 해소되지 않는 계층 간 누수를 발생시키는
   사례를 입증합니다.
2. **문서화(Document).** 증거 산출물, 적용 맥락, 관찰 결과 및
   기대 결과를 포함하여 `ArchitecturalDefect` 레코드를 작성합니다.
3. **분류(Triage).** L3 메타방법론적 검토가 결함의 성격을
   분류합니다. 결함이 아키텍처 법칙 자체에 있는가(L4 개정 필요),
   아니면 적용 방법론에 있는가(L2 정제로 충분함)?
   `proposed_resolution` 필드에 판정이 기록됩니다.
4. **해결(Resolve).** L4 개정은 아키텍처 문서의 새 공개 버전에
   반영됩니다. L2 정제는 명세 본문을 건드리지 않고 방법론 계층(이
   사이트의 `architecture-types/*.md` 문서, `verum_kernel`의
   `check_*` 술어 등)에 반영됩니다.
5. **고정(Pin).** 각 해결책은 아키텍처 본문과 운용 구현 사이의
   암묵적 괴리(silent drift)를 방지하는 교차 측 핀 테스트(커널 ↔
   Verum)로 고정됩니다.

## 6. 자기 적용 — 연대기의 연대기 {#6-self-application-the-chronicle-s-chronicle}

아키텍처 개정 연대기 자체도 진화의 대상이 되는 아키텍처
산출물입니다. 교차 측 테스트
[`pin_architectural_defect_format`](../cross-side-pin.md)는 표준
형식이 여러 버전에 걸쳐 안정적으로 유지되는지 검증합니다. 형식
자체도 L4 개정이 가능하지만, 오직 문서화된 연대기 기록을
통해서만 가능합니다.

이로써 재귀가 닫힙니다. 아키텍처의 진화 메커니즘은 외부 권위
없이, 문서화된 절차를 통해 자기 자신을 거쳐 진화합니다. 여기서
창발하는 속성은 **비평 하의 반취약성(antifragility under
critique)**입니다. 공개된 모든 감사, 모든 적대적 공격 분석, 모든
외부 검토는 연대기로 되먹임되어 아키텍처를 대체하는 대신 더욱
강화합니다.

## 7. 열린 불변량과 인정된 한계 {#7-open-invariants}

아키텍처 개정 절차는 추적되는 **열린 불변량(open invariants)**
집합, 즉 현재 정식화와 함께 기록된 명시적 한계 및 해결된 발견
사항 위에서 작동하며, 각각에는 구체적인 처리 결과가 부여됩니다.

### 열린 불변량 1 — `[P]` 공준(Postulate) V 축 문구 {#open-invariant-1}

명세 §3.5는 `[P]`를 "C 수용됨, V 부재, E 수용됨"으로 서술하는
반면, 운용적 해석(`Lifecycle.Postulate(citation)` /
`verum_kernel::arch::Lifecycle::Postulate`에 반영되고
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation)에
표현됨)은 V 축을 부재한 것이 아니라 **외부 신뢰 기반에 위임된
것**으로 다룹니다. 두 해석은 운용적으로 일치하지만(인용 자체가
외부 V임), 문구상 "내부적으로 부재"와 "외부적" 사이에 차이가
있습니다. **해결:** 문서는 일관되게 "외부 V(external V)"를
사용하며, 운용 의미론에는 모호함이 없습니다.

### 열린 불변량 2 — 정의(Definition)의 E 축 "자명하게 실행 가능" {#open-invariant-2}

명세 §3.5는 `[D]`를 "E 존재"로 서술하며, `seven-symbols.md`는
이를 "자명한 의미에서 실행 가능 — 정의는 자기 자신으로
축약된다"로 풀어 씁니다. 두 표현은 동치입니다. 정의의 E 증인은
타입 그 자체이기 때문입니다. **해결:** 명세와 구현 전반에서
일관되며 결함이 아닙니다.

### 열린 불변량 3 — 보편 주장 문구 대 기질 제한 영역 {#open-invariant-3}

명세 §22는 CVE를 "지식 공학의 보편적 아키텍처 법칙"이라 선언하고,
명세 §1.5는 CVE 영역을 분석적-분해적 기질로 한정합니다. **해결:**
명세 §22의 "보편적"은 "명시적 발화가 가능한 모든 산출물에 적용
가능함"으로 해석되며, 발화 불가능한 숙련은 구성상 CVE 영역 밖에
놓입니다. 이 경계는 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)에
의해 운용화되며 [기질 공개](./overview.md#substrate-disclosure)를
통해 드러납니다. 결함이 아니며 경계 설정은 명시적입니다.

### 열린 불변량 4 — 발화 위생 자기 참조 규율(해결됨) {#open-invariant-4}

**배경:** 명세 §16은 "절대로 self-X가 아니라, 항상 연산자 + 고정점"을
발화 위생 규칙으로 형식화합니다. 원래 `AP-006 RegisterMixing`과
`AP-036 ObserverImpersonation`이 레지스터 충돌을 다루었으나, 연산자
증인을 생략한 자기 참조적 `Shape`에 대해 작동하는 전용 검사는
없었습니다.

**해결:** 열린 불변량 4는 양측에 걸친 일급 타입과 전용 안티패턴을
통해 닫혔습니다.

1. **`FixpointClass`** — 고정점 정리의 보편 성질 분류기로, 세
   가지 구성 열거형(`FixpointCategory`, `EndomorphismClass`,
   `FixpointTheorem`)과 네 가지 스마트 생성자
   (`fixpoint_class_banach`, `fixpoint_class_tarski`,
   `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`)를
   갖춘 레코드 $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$입니다.
   [발화 위생 §8.1](./articulation-hygiene.md#fixpoint-class-universal)을
   참조하십시오.
2. **`SelfReferenceWitness`** — 연산자 + 고정점 쌍을 일급 선언
   속성으로 묶는 레코드 `{ operator, fixed_point, fixpoint_class }`입니다.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — `purpose`, `substrate`, `anchoring`, `e_sense`와 함께 증인을
   패키징합니다.
4. **`AP-040 SelfReferenceWithoutOperator`** —
   `ctx.self_module_path`가 제공되고 `declarations.self_reference`가
   `Maybe.None`인 상태에서 cog의 `Shape`가 self-X 패턴(`composes_with`
   내의 `self_path`, 또는 `exposes`/`requires` 내의 `Read`/`Write`
   리소스 태그나 `CustomCapability` 태그)을 보일 때 발생하는(엄격 모드에서는
   `Error`, 그 외에는 `Warning`) 커널 술어(`check_self_reference_without_operator`)입니다.
   (`ctx.self_module_path`가 비어 있으면 이 술어는 `None`을 반환합니다.
   `phase_ats_v`, `verum arch check`, 및 `verum audit --arch-corpus`에서
   `self_module_path`를 연결하는 작업은 커널 술어 및 프로브와는 별도로
   추적됩니다.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   `core/architecture/anti_patterns.vr`의 커널 해제 브리지입니다.

이로써 §16은 비공식 검토 프로토콜에서 커널 카탈로그 및 프로브 스위트의
타입이 부여된 L4 아키텍처 속성으로 승격되었습니다. 다음을 참조하십시오.

- 술어, 탐지 범위, 해결 방법은
  [`AP-040` 항목](../anti-patterns/articulation.md#ap-040)을
  참조하십시오.
- 연산자+고정점 규율과 상세 예제는
  [발화 위생 §8](./articulation-hygiene.md#self-reference-spec)을
  참조하십시오.
- 커널 측: `verum_kernel::arch::{FixpointClass, SelfReferenceWitness}` 및
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- 교차 측 핀: `crates/verum_kernel/tests/k_arch_v_alignment.rs`의
  `pin_fixpoint_class_four_canonical` 및
  `pin_self_reference_witness_format`.

### 열린 불변량 5 — 명시적 술어가 없는 L5 재생성 가능성 {#open-invariant-5}

명세 §6.6은 "재생성 가능성(regenerability)"(기본 요소 + 추론
규칙으로부터 코퍼스를 복원할 수 있음)을 핵심 L5 속성으로
열거합니다. `verum audit --bundle`은 실행 진단(`l4_load_bearing: false`)을
출력하며 **전체 코퍼스 재생성 가능성**에 대한 술어를 평가하지는
않습니다. **해결:** 보류됨. 재생성 가능성을 실행 가능한 술어로
변환하려면 기본 요소 집합과 추론 규칙을 모호함 없이 명세해야 하며,
이는 `kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
및 `proposed_resolution: Resolution.L2Refinement`인
`ArchitecturalDefect`로 계속 추적됩니다.

### 열린 불변량 6 — 조건법 서술 시나리오 관례 {#finding-r6}

명세 §21은 위의 결함 7에 따라 조건법("도메인 X가 출현한다면, 그
CVE 폐쇄는 Y를 요구한다")을 사용합니다. 컴파일러는 산문 문서의
문법적 서법을 강제하지 않으므로, 직설법 예측을 작성하는 저자는
안티패턴을 유발하지 않고도 명세 작성 관례를 위반할 수 있습니다.
**해결:** 의도된 설계임. §21의 조건법 규율은 사용자 코드에 대해
검사 가능한 아키텍처 술어가 아니라 명세서를 위한 편집 관례입니다.

이 여섯 가지 항목은 아키텍처의 **열린 불변량 표면(open invariant
surface)**을 형성합니다. 성숙한 지식 시스템은 공격, 결함, 대응에
관한 명시적 연대기를 유지하며, 이는 일관되게 단 하나의 원칙의
사례입니다. 즉, **산출물에 대한 비평의 역사와 그에 대한 대응을
기록으로 고정하라**는 것입니다.

## 8. 상호 참조 {#8-cross-references}

[세 축 §5](./three-axes.md#5-cross-references)에서 도입된 관례에
따른 관계 표지입니다.

- *프레임:* [CVE 개요](./overview.md) — 보편 CVE 아키텍처 법칙
  (이 페이지는 그 진화를 기록합니다).
- *정교화:* [발화 위생](./articulation-hygiene.md) — CVE-AH 대역이
  운용화하는 L6 레지스터 금지 규율.
- *운용화:* [안티패턴 카탈로그 — CVE 발화 위생 대역](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — 아키텍처의 핵심 기본 요소를 구현하는 8가지 구체적 안티패턴(인용
  위생, 가설 성숙, 성숙 코퍼스 내 해석, 관찰자 사칭, 무한 감사,
  암묵적 기질, 정초 과잉 확장, 연산자+고정점 없는 자기 참조).
- *운용화:* [적대적 위협 모델링 — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — CVE-AH 기본 요소에 대한 공격 벡터 차단.
- *고정 검사:* [교차 측 핀 규율](../cross-side-pin.md) — 명세, Verum
  표면, 커널 구현 간의 일치를 유지하는 불변량.
