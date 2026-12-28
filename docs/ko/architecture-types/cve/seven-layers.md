---
sidebar_position: 5
title: "CVE — 일곱 개 계층 (L0 .. L6)"
description: "동일한 세 가지 CVE 질문도 객체, 증명, 방법, 기초, 형상, 의사소통, 프레임 계층에 따라 서로 다른 답을 냅니다. 7계층 구조는 Verum의 감사 게이트를 체계화합니다."
slug: "/ko/docs/architecture-types/cve/seven-layers"
locale: "ko"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — 일곱 개 계층 (L0 .. L6) {#cve-seven-layers-l0-l6}

## 문서 CVE 자기 적용 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` 7계층 계층화의 정의(계층들은 여기서 정의되며, 개정은
[아키텍처 개정 연대기](./architectural-revisions.md)를 거칩니다).

CVE 프레임은 세 가지 질문을 던집니다. *구성적인가? 검증 가능한가?
실행 가능한가?* *동일한 산출물*에 대해 추상화 계층을 달리하여 이
질문을 던지면 서로 다른 답이 나오며, 범주 오류를 피하려면 이 계층들을
명확히 구분해 두어야 합니다.

계층화에는 운용상의 의미가 있습니다. 한 계층에서의 CVE-폐쇄 검사는
한 도구 집합을 사용하고, 다른 계층에서는 다른 도구 집합을 사용합니다.
**계층을 뒤섞는 것**은 단언이 *어느 수준*에 속하는지가 불분명한 틈에
숨어 있는, 찾기 어려운 결함들의 전형적인 원인입니다. 7계층 집합은 각
운용 도구가 다루는 산출물 유형들 사이를 깔끔하게 분리해 주는 **작업용
집합(working set)**입니다. 더 거친 계층화는 한 계층 안에 서로 다른
도구 부류를 뒤섞고, 더 세밀한 계층화는 계층 간 중복을 낳습니다. 이
선택은 교조적인 것이 아니라 운용적인 것이며, 체계적인 관찰 결과 현재의
계층화가 계층 간 누수나 도구 중복을 일으킨다는 점이 드러나면
[아키텍처 개정 연대기](./architectural-revisions.md)를 통해 계층 수의
개정이 등록됩니다.

Verum은 CVE의 적용을 L0부터 L6까지 **일곱 개 계층**으로 나눕니다. 각
감사 게이트는 특정 계층을 겨냥하며, `verum audit --bundle`은 계층별
의무를 혼동하지 않으면서 구성된 게이트들을 오케스트레이션하고 게이트별
실행 진단을 기록합니다(아래 §9 참조).

이 페이지는 일곱 개 계층, 각 계층이 묻는 바, 그리고 각 계층에서 작동하는
감사 게이트를 설명합니다.

## 1. 일곱 개 계층 한눈에 보기 {#1-the-seven-layers-at-a-glance}

| 계층 | CVE 질문의 대상 | 질문 예시 |
|---|---|---|
| **L0** | 객체 자체 — 코드, 값, 정리 진술 | "`add(2, 3) = 5`는 C-V-E인가?" |
| **L1** | 증명 — 증명 항 또는 인증서 | "`add(2, 3) = 5`의 *증명*은 C-V-E인가?" |
| **L2** | 증명 방법 — 전술(tactic) / 검증 전략 | "사용된 *전술*은 C-V-E인가?" |
| **L3** | 증명 방법의 기초 — 메타이론 | "ZFC + 2-inacc는 C-V-E인가?" |
| **L4** | 증명을 담는 아키텍처 형상 | "cog의 `Shape`는 C-V-E인가?" |
| **L5** | 독자에게 증명을 전달하는 의사소통 | "감사 보고서는 C-V-E인가?" |
| **L6** | 프레임 자체 — CVE에 적용된 CVE | "CVE는 C-V-E인가?" |

모든 감사 게이트에는 계층이 있습니다. 정규화 없이 서로 다른 계층에 있는
게이트들의 판정을 결합하는 것은 범주 오류입니다.

## 2. L0 — 객체 {#2-l0-the-object}

**대상:** 정확성이 문제 되는 산출물 — 함수 본문, 값, 정리 진술,
설정 상수입니다.

**C 질문:** 산출물에 생성자가 있는가 — 이를 생산하는 절차가 존재하는가?

**V 질문:** 산출물에 검사가 있는가 — 이를 검증하는 절차가 존재하는가?

**E 질문:** 산출물이 실행 가능한 코드로 축약되는가?

**이 계층의 감사 게이트:** `verum check`와 `verum verify`가 L0에서
작동합니다. 타입 검사기가 C를 확인하고, 형식 검증 엔진이 V를 검사하며,
AOT 컴파일러가 E를 확인합니다.

**예시:** 결제 처리 cog에 있는 `@verify(formal)` 함수. L0은 *이 함수가
구성적으로 정의되었는지, 형식적으로 검사 가능한지, 그리고 AOT 컴파일
가능한지*를 묻습니다. 컴파일러가 이 세 가지 모두에 답합니다.

## 3. L1 — 증명 {#3-l1-the-proof}

**대상:** 산출물 자체가 아니라 그 증명 — 증명 항, 증명 인증서, 커널
해소 증인(discharge witness)입니다.

**C 질문:** 증명에 구성적 증명 항이 있는가?

**V 질문:** 증명 항을 재검사(re-check)할 수 있는가?

**E 질문:** 증명 항이 (일반적으로 무연산(no-op)인) 계산 산출물로
축약되는가?

**이 계층의 감사 게이트:** `verum audit --kernel-recheck`는 프로젝트
모듈 집합 내의 커널 재검사 가능 항목을 모두 순회하며 신뢰 기반에 대조해
증명 항을 재검사합니다.

**이 계층이 L0과 구별되는 이유:** 함수는 명시적 증명이 배포되지 않은
상태(L1)에서도 올바를(L0) 수 있습니다. 또한 함수는 커널이 재검사하지
않는(L1 V-부재) 증명(L1 C-긍정)을 가질 수도 있습니다.

## 4. L2 — 증명 방법 {#4-l2-the-proof-method}

**대상:** 증명이 *어떻게* 생성되었는가 — 전술(tactic), 검증 백엔드,
또는 합성 탐색입니다.

**C 질문:** 전술이 구성적인가?

**V 질문:** 전술의 출력이 특정 탐색 엔진과 무관하게 재검사 가능한가?

**E 질문:** 전술이 실행되는가?

**이 계층의 감사 게이트:** `verum audit --kernel-soundness`는 규칙 목록
드리프트(rule-list drift)를 검사하고 `target/audit-reports/kernel-soundness/`
아래에 **Coq**(`kernel_soundness.v`) 및 **Lean 4**(`KernelSoundness.lean`)용
추상 규칙 모델 파일을 생성합니다(별도의 `--external-prover-replay`가
외부 증명기를 구동합니다). `verum smt-stats`는 `verum build`가 영구
저장한(`check` 및 `verify` 하위 명령은 현재 `smt_stats::persist_stats`를
호출하지 않습니다) 세션 라우팅 원격 측정 데이터(`smt-stats.json`)를
읽어 목표(goal) 수, 결과, 익명화된 전략 디스패치
(`Single-engine routing`, `Parallel (thorough)`, `Cross-validated`),
그리고 이론별 세부 내역을 보고합니다.

**이 계층이 L1과 구별되는 이유:** 증명 인증서(L1)는 원래의 검증
백엔드(L2 E-긍정)를 여전히 사용할 수 있는지와 무관하게 재검사 가능할
수 있습니다(L1 V-긍정). 탐색 백엔드가 변경되면 L1 판정은 영향을 받지
않지만 L2 판정은 바뀝니다.

## 5. L3 — 메타이론 {#5-l3-the-meta-theory}

**대상:** 증명 방법이 건전성을 확보하는 토대인 메타이론적 기반 — ZFC,
ZFC + N 도달 불가능 기수(inaccessibles), HoTT 등입니다.

**C 질문:** 메타이론 자체가 구성적(예: CIC)인가 고전적(예: ZFC + LEM)인가?

**V 질문:** 메타이론의 일관성이 더 강한 체계에서 증명 가능한가?

**E 질문:** 메타이론이 프로그램 추출(program extraction)을 허용하는가?

**이 계층의 감사 게이트:** `verum audit --reflection-tower`는 네 개의
명명된 반영 단계(`Base`, `StableUnderUniverseAscent`,
`BoundedByOneInaccessible`, `AbsoluteBoundaryEmpty`)를 점검하고 구조적
진단을 출력합니다(`proof_status: "structural_only"`, `load_bearing: false`,
증명 해소(proof discharge) 0건 — 정리 증명은 문장 구속 리플레이(statement-bound replay)를
요구합니다). `verum audit --framework-axioms`는 외부 코퍼스를 인용하는
모든 `@framework(...)` 항목을 나열합니다.

**이 계층이 L2와 구별되는 이유:** 전술(L2)은 내부적으로 배중률(LEM)을
사용할 수 있습니다. LEM의 건전성은 L2의 질문(전술이 실행되는가?)이 아니라
L3의 질문(메타이론이 이를 허용하는가?)입니다.

## 6. L4 — 아키텍처 형상 {#6-l4-the-architectural-shape}

**대상:** cog의 `@arch_module(...)` Shape — 기능 권한(capabilities),
생명주기, 기초, 계층(tier), 층위(stratum) 및 CVE 선언입니다.

**C 질문:** Shape가 구성적으로 실현되었는가?

**V 질문:** 아키텍처 타입 검사기가 본문에 대해 Shape를 허용하는가?

**E 질문:** Shape가 런타임 산출물 없이 컴파일 타임에 깔끔하게 소거되는가?

**이 계층의 감사 게이트:**

- `verum audit --arch-discharges`는 `audit.rs`에 있는 20개의 ATS-V
  커널 내장 함수를 디스패치합니다(28개 항목의 `ARCH_CLAIMS` 목록 및
  46개 패턴 카탈로그 `AP-001`..`AP-046`에 대응).
- `verum audit --arch-corpus`와 컴파일러의 `phase_ats_v`는 프로젝트
  전역의 어노테이션이 달린 cog들을 46개 패턴 카탈로그 중 연결된 하위
  집합에 대조해 검사합니다(cog별 선언, 추론된 기능 권한, mount-edge
  순환, 동료 기반/생명주기 검사 및 증명 정직성 규칙. 연결되지 않은
  커널 술어는 `arch_probe`와 커널 테스트를 통해 계속 검증됩니다).
- `verum audit --counterfactual`은 11개 메트릭 기준선에 대해 5개 항목의
  반사실적 건전성 배터리(counterfactual soundness battery)를 실행합니다.
- `verum audit --adjunctions`는 네 개의 표준 리팩토링 수반(adjunction)
  인식기를 검증합니다.

**L4가 구별되는 이유:** L4는 아키텍처 약속이 cog 본문과 만나는 지점입니다.
L4 구조 검사를 통과한다는 것은 선언된 형상과 안티패턴 술어가 일치함을
확인할 뿐, L0/L1 정리 증명 의무를 해소하지는 않으며, `verum audit --bundle`은
명시적으로 `l4_load_bearing: false`로 설정합니다(아래 §9 참조).

## 7. L5 — 의사소통 {#7-l5-the-communication}

**대상:** 판정이 독자에게 전달되는 방식 — 감사 JSON 출력, LSP 호버
텍스트, 진단 메시지입니다.

**C 질문:** 보고서를 구성적으로 생성할 수 있는가?

**V 질문:** 보고서가 자기 일관적인가(스키마 유효성, 필드 간 상호 참조)?

**E 질문:** 다운스트림 도구로 파싱할 수 있다는 의미에서 보고서가 실행되는가?

**이 계층의 감사 게이트:** 각 감사 하위 명령은 `target/audit-reports/`
아래에 버전이 지정된 JSON 보고서를 생성하며, 다운스트림 소비자는 각
보고서의 명시적 `schema_version` 및 증명 권한(proof-authority) 필드를
기준으로 분기합니다.

**이 계층이 중요한 이유:** 프로젝트가 L4 검사를 통과하더라도 일관성 없는
감사 JSON(누락된 필드, 소실된 범위 한정자)을 생성할 수 있습니다. L5는
객체 수준의 오류가 아니라 보고 및 스키마 오류를 잡아냅니다.

## 8. L6 — 프레임 자체 {#9-l6--the-frame-itself}

**대상:** CVE에 적용된 CVE. *CVE 프레임워크는 C-V-E인가?*

**C 질문:** 프레임워크를 코드로 실현할 수 있는가? (예 — Verum의
`Lifecycle` 열거형, 감사 디스패처, 게이트 실행기.)

**V 질문:** 프레임워크가 재검사를 허용하는가? (예 — 교차 측 고정
테스트가 `core/architecture/*.vr`과 `crates/verum_kernel/src/arch*.rs`
사이의 배리언트, 기호, 헬퍼 정렬을 검사합니다.)

**E 질문:** 프레임워크가 실행되는가? (예 — 모든 감사 게이트는 실행
가능한 하위 명령입니다.)

**이 계층의 거버넌스:** L6 레지스터 금지 사항은 감사 주장과 연대기에
대한 발화 검토 기준으로 작동하며, 타입 시스템 수준에서는 CVE 발화 위생
대역(`AP-033`..`AP-040`)에 의해 보완됩니다. `verum audit --bundle`은
구성된 실행 진단을 수행하며(`l4_load_bearing: false`) 자동화된 보편적
L6 자기 적용 증명을 구현하지는 않습니다([발화 위생 §3](./articulation-hygiene.md#3-the-l6-audit-gate) 참조).

## 9. L4 실질 효력(load-bearing) 주장 {#9-the-l4-load-bearing-claim}

일곱 개 계층은 서로 다른 의무를 기술하며, 프로세스가 정상 종료되었다고
해서 그 의무들이 해소되는 것은 아닙니다. `verum audit --bundle`은 실행에
구속된(run-bound) 실행 진단을 출력하고 `l4_load_bearing`을 false로
설정합니다. 이 명령은 레거시 산출물을 현재의 증거로 가져오지도 않으며
모든 코퍼스 계층에 관한 보편적 주장을 증명하지도 않습니다. 증명이
수용되려면 각 의무에 대한 정확한 문장, 가정, 그리고 검사된 증인이
필요합니다. [네이티브 리플레이](../../tooling/native-proof-replay.md)를
참조하십시오.

## 10. 왜 계층화가 필요한가? {#10-why-a-stratification-at-all}

자연스러운 반론이 있을 수 있습니다. *"모든 계층이 똑같은 세 가지 질문을
묻는다면 그냥 평탄화(flatten)하면 되지 않는가?"* 그 이유는 다음과 같습니다.

1. **계층마다 다른 판정.** 함수는 본문이 올바르기 때문에 L0에서는 건전할 수
   있지만, L1에서는 재검사된 증명 인증서가 결여될 수 있습니다. 평탄화하면
   이 구분이 사라집니다.
2. **계층마다 다른 게이트.** 각 게이트의 입력과 출력은 계층 특화적입니다.
   평탄화된 프레임은 `--kernel-recheck`(L1)와 `--arch-discharges`(L4)를
   어떻게 결합해야 할지 알지 못할 것입니다.
3. **계층마다 다른 책임.** L0은 개발자의 책임이고, L1은 검증기의 책임이며,
   L3은 메타이론의 책임이고, L6은 프레임워크 설계자의 책임입니다. 평탄화하면
   책임 소재가 뒤섞입니다.

서론에서 언급되었고
[아키텍처 개정 연대기의 결함 6](./architectural-revisions.md#first-entry)에
기록된 바와 같이, 7계층 계층화는 교리가 아니라 운용상의 **작업용 집합**입니다.
이는 도구 부류와 책임을 깔끔하게 분리해 두며, 체계적인 계층 간 누수나
도구 중복이 관찰되면 연대기를 통해 계층 수를 개정할 수 있습니다.

## 11. 보편적 CVE-아키텍처 계층화로의 사상 {#11-mapping-to-the-universal-cve-architecture-stratification}

> **섹션 선언.** `FormalAnchoring`: `CurryHowardLawvere` — 보편적
> 계층화는 CHL-범주론적 용어로 구성됩니다. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` 정의(사상을 정의하며,
> 정리가 아님).

위에서 설명한 Verum의 일곱 개 계층은 보편적인 7계층 CVE-아키텍처
계층화의 **운용적 정교화(operational refinement)**입니다. 모든 지식
시스템(수학 이론, 과학 코퍼스, 법률 체계, 신경망 아키텍처)에 적용 가능한
보편적 계층화는 추상화 수준에 따라 일곱 가지 객체 부류를 구분합니다.

| 보편적 CVE 계층 | 객체 부류 | 여기에 속하는 것 |
|---|---|---|
| **CVE-L0 — 객체** | 대상 내용을 지닌 구체적 주장 | 정리, 정의, 검사된 명세를 갖춘 실행 가능 프로그램, 예측이 명시된 물리 모델, 작동하는 법률, 고정된 가중치를 지닌 학습된 모델 |
| **CVE-L1 — 메타언어** | L0 객체에 관한 주장 | 메타정리(괴델, 타르스키, 로비어), 형식 체계의 분류, 불가능성 정리(no-go theorems), 알고리즘적 학습의 한계에 관한 정리 |
| **CVE-L2 — 방법론적** | L0/L1을 생성하는 프로토콜 | [일곱 가지 기호 상태 분류학](./seven-symbols.md), 발화 위생, 선언된 목적 규율, 코드 리뷰 프로토콜, 동료 심사 기준 |
| **CVE-L3 — 메타-방법론적** | L2를 구축하는 규율 | 아키텍처 개정 절차, 개정 연대기, 아직 존재하지 않는 분야를 위한 선행 명세 |
| **CVE-L4 — 아키텍처** | CVE 자체의 형식적 정초 | [커리–하워드–로비어](./overview.md#anchoring-disclosure), 요네다 불변성, 병렬 도메인 정초(오토마타 이론, 제어 이론, 분산 프로토콜, 함수형 시스템, 제도 설계) |
| **CVE-L5 — 구조적** | 코퍼스 수준의 불변식 | 재생성 가능성, 안티프래질리티, 최소성, 계층화된 접근, 코퍼스 속성으로서의 감사 연대기 |
| **CVE-L6 — 반철학적** | 구조적 레지스터 금지 | 존재론적 선언, 정당화로서의 전통 호소, 현상학적 호소, 권위 호소, 해석학적 제스처([발화 위생](./articulation-hygiene.md) 참조) |

두 계층화는 동일한 아키텍처 법칙의 **호환 가능한 정교화**입니다.

| Verum 계층 | 내부에서 작동하는 보편적 CVE 계층 | 관계 |
|---|---|---|
| Verum L0 (객체 — 코드, 값, 정리 진술) | CVE-L0 | 구체적 주장의 정교화 |
| Verum L1 (증명 항 / 인증서) | CVE-L0 | 구체적 주장의 정교화(증명 역시 하나의 객체임) |
| Verum L2 (증명 방법 — 전술 / 검증 전략) | CVE-L2 (방법론적) | Verum의 전술 자체가 하나의 방법론적 프로토콜임 |
| Verum L3 (메타이론) | CVE-L4 (아키텍처) | 메타이론은 형식적 정초의 일부임 |
| Verum L4 (아키텍처 형상) | CVE-L4 (아키텍처) | 이름 일치: Verum의 형상은 아키텍처 법칙이 운용화된 것임 |
| Verum L5 (감사 보고서) | CVE-L5 (구조적) | 보고서 자체가 코퍼스 수준의 구조적 산출물임 |
| Verum L6 (프레임 자체) | CVE-L6 (반철학적) | 이름 일치: CVE의 자기 자신에 대한 적용 |

두 계층화는 *아키텍처 형상* 계층인 L4에서 정렬됩니다. 게이트별 아키텍처
진단은 L4 형상 검사를 L0/L1 증명 리플레이와 분리하여 보고하며,
`verum audit --bundle`은 진단 요약이 형식 증명과 혼동되지 않도록
`l4_load_bearing: false`를 유지합니다. 그 밖의 차이는 아키텍처적 불일치가
아니라 표현 관례의 차이입니다.

대부분의 Verum 엔지니어링 작업에서는 지역 계층화가 운용 어휘로 쓰이며,
도메인 간 CVE-아키텍처 작업(예: Verum이 아닌 지식 시스템에 CVE를 적용하는
경우)에서는 보편적 사상이 표준이 됩니다.

## 12. ATS-V 고유의 L0..L7 하위 계층 — 명확화 {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V는 자체 구현을 조직하기 위해 *내부 하위 계층* L0..L7(예: L0
아키텍처 기본 요소, L1 cog 수준 어노테이션, L2 교차 cog 검사, L3
카탈로그 패턴 등)을 사용합니다. 이 하위 계층들은 *전적으로* CVE-L4
내부에 존재합니다. 즉, 아키텍처 형상 계층의 구현 수준 세분화입니다.

명칭 충돌은 접두사로 명확히 구분합니다.

- 보편적 CVE 프레임을 논할 때는 `CVE-Ln` 접두사를 붙입니다:
  CVE-L0, CVE-L4, CVE-L6.
- Verum의 검증 스택(이 페이지의 기본 계층화)을 논할 때는 `Verum-Ln`
  접두사를 붙입니다: Verum-L0, Verum-L4(이름상 CVE-L4와 일치).
- ATS-V의 내부 구성(Verum-L4 = CVE-L4 내부의 하위 계층)을 논할 때는
  `ATS-V-Ln` 접두사를 붙입니다: ATS-V-L0, ATS-V-L4.

접두사 없이 이 관례들을 뒤섞는 문서는 CVE 발화 위생(`CveAh`) 대역의
L6 발화 위생 검사 대상인
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)의
후보가 됩니다.

## 13. 교차 참조 {#13-cross-references}

[세 축 §5](./three-axes.md#5-cross-references)에서 도입된 관례에 따른
관계 표지입니다.

- *프레임:* [CVE 개요](./overview.md) — 보편적 CVE 아키텍처 법칙.
- *프레임:* [세 축](./three-axes.md) — 이 계층화가 체계화하는 C/V/E 축.
- *정교화:* [일곱 가지 구성](./seven-configurations.md) — 동일한 축을 구체화한 진리표.
- *정교화:* [일곱 가지 표준 기호](./seven-symbols.md) — 동일한 축을 구체화한 기호 분류학.
- *구체화:* [발화 위생](./articulation-hygiene.md) — 최상위 계층에서의 CVE-L6 레지스터 금지 규율.
- *운용화:* [감사 프로토콜](../audit-protocol.md) — 계층 전반의 진단을 결합하는 게이트 실행기.
