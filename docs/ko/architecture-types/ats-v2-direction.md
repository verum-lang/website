---
sidebar_position: 90
title: "ATS-V-2 — 추론 우선 아키텍처"
description: "추론 우선 아키텍처 타이핑: 계산된 역량(capability) 행, 고정된 의도, 양방향 판정, 경계가 지정된 프로토콜 접합부, 그리고 verum arch query 계약."
locale: "ko"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/ko/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — 추론 우선 {#ats-v-2-inference-first}

이 섹션 전반에 걸쳐 문서화된 ATS-V-1은 *선언적(declarative)* 시스템입니다.
작성자가 `@arch_module(...)`을 작성하면, 컴파일러는 선언된 주장을
감사합니다. 선언적 어노테이션을 운영해 본 경험에 따르면, 이 방향은
실제 코드와 지속적으로 대조되지 않는 어노테이션 계층에 근거 없는
거짓 정보가 누적되는 실패 양상을 초래하기 쉽습니다
([타입으로서의 아키텍처 블로그 글](/ko/blog/architecture-as-types)의 업데이트 노트 참조).

ATS-V-2는 진실의 방향을 역전시킵니다. 컴파일러는 먼저 코드에서 직접
역량(capability) 사실을 추론한 뒤, 추론된 사실을 작성자가 지정한
`@arch_module(...)` 고정(pin)과 비교합니다.

## 2계층 법칙 {#the-two-layer-law}

1. **추론된 Shape(Inferred Shape).** 컴파일러는 인식된 연산에 대한 역량
   사실을 수집하고, 상호 재귀 헬퍼를 포함해 해석된 호출 전체로 이를
   전파합니다. 컴파일 세션은 이전에 컴파일된 모듈의 요약을 제공할 수
   있습니다. 단일 파일 질의는 해석할 수 없었던 마운트된 피호출자를
   나열합니다. 고차 함수 요약은 호출자가 인자를 제공할 때까지 콜백에 대한
   열린 행(open row)을 유지할 수 있습니다.
2. **고정된 Shape(Pinned Shape).** 모듈은 `requires`로 필요한 역량을
   제약할 수 있습니다. 비교 과정은 해당 제약을 벗어나는 추론된 역량(`escalations`)을
   식별합니다. 추적된 모든 에지와 행 변수가 해석되면, 추출된 사실에는
   존재하지 않는 선언된 권한(`dead_rights`)도 함께 식별합니다. `requires`를
   생략하면 이 표면은 제약되지 않으며, `requires: []`는 필요한 역량이 없음을
   명시적으로 허용합니다. `exposes`는 제공되는 표면을 독립적으로 선언하며,
   본문에서 해당 역량을 행사할 권한을 부여하지는 않습니다.

각 사실은 출처(provenance)를 수반합니다. `computed` 사실은 본문 분석에서
직접 도출됩니다. `cited` 사실은 선언된 상한(예: 프로토콜 `@max_shape` 또는
FFI 어노테이션)에 의존합니다. 재귀 호출 체인 어디에서든 발견된 인용은
이에 의존하는 호출자로 전파됩니다. 누락된 콜백 인자는 해당 행을 열린
상태로 유지하며, 콜백을 순수(pure)한 것으로 닫으려면 실제 인자가 빈 행을
제공해야 합니다.

## 경계가 지정된 접합부 {#bounded-seams}

- **프로토콜은 `@max_shape(...)`를 선언합니다** — 이는 구현체의 상한입니다(예:
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  프로토콜 타입 매개변수를 통한 호출은 해당 상한을 `cited` 사실로 기여하며
  호출자의 요약을 닫힌 상태로 유지합니다. 타입 소거(erasure)는 역량을
  세탁하지 않습니다. 프로토콜 타입 슬롯에 저장하는 작업도 동일한 상한으로
  판정됩니다.
- **Extern / FFI**는 외부 경계 너머로 추론되지 않습니다. 이는 필수 고정(pin)을
  수반하며, 작성자의 권위에 근거해 `cited`로 기록됩니다.

## 프로세스 수준 강제 경계 {#process-level-enforcement-boundary}

ATS-V-2의 추가 설계 목표는 선언된 역량 Shape를 OS 수준 강제로 컴파일하는
것입니다. 즉, Shape에서 파생된 프로세스 시스템 콜 필터와, 대상 도메인에서
허용되지 않는 권한을 담은 페이로드를 컴파일 타임에 거부하는 정적 도메인 간
값 흐름 검사를 결합하는 것입니다. OS 시스템 콜 필터는 좁히기만 할 수 있으므로,
권한을 넓히려면 기존 필터를 변경하는 대신 새로운 프로세스 경계가 필요합니다.

**현재 제한 사항:** 프로세스 수준 시스템 콜 필터 방출과 도메인 간 역량 흐름
강제는 설계 명세 단계이며 아직 컴파일러에서 방출되지 않습니다. 정적 추론,
프로토콜 `@max_shape` 접합부, 그리고 `verum arch query` 비교가 현재
구현된 표면입니다.

## 현재 질의 및 추론 표면 {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — 추론된 역량 표면, 작성된
  고정(pin), 원자별 출처(`computed` 또는 `cited: <source>`), 함수별 요약
  (`function`, `atoms`, `open_over`), 그리고 `unresolved_calls`를 보고합니다.
  JSON 출력 형식은 다음과 같습니다.
  - `comparison`은 `unpinned`, `partial`, `ground_match`,
    `ground_difference`를 구분합니다.
  - `partial` 결과는 알려진 `escalations`를 유지하고 `dead_rights`를
    `null`로 둡니다(열린 행이나 미해석 호출이 있으면 권한이 죽었다고
    단정할 수 없습니다).
  - `pinned`는 작성된 `requires` 제약을 보고하며, `pinned_exposes`는
    `exposes`를 별도로 보고합니다. 두 필드 모두에서 `null`은 생략을,
    `[]`는 명시적 공백을 의미합니다. 비역량 메타데이터만으로는 빈 제약이
    생성되지 않습니다.
  - 유효하지 않은 `@arch_module(...)` 선언은 질의를 실패시킵니다.
  - `ground_match`는 추출된 역량 사실을 `requires` 제약과 비교할 뿐이며,
    행위적 동등성을 입증하거나 `exposes` 표면을 검증하지는 않습니다.
- 컴파일러의 ATS-V 단계(`crates/verum_compiler/src/pipeline/ats_v_phase.rs`)에서의
  **전이적 모듈 간 추론** — 이 섹션 전반에 문서화된 동일한
  `ATS-V-AP-001` (`CapabilityEscalation`) 진단에 데이터를 공급합니다.
- **프로토콜 `@max_shape` 선언** — 모듈별로 컴파일러 세션에 수집되어
  프로토콜 타입 호출 접합부 전반에 걸쳐 강제됩니다.
