---
sidebar_position: 9
title: "CVE — 구성 가능 / 검증 가능 / 실행 가능(Constructive / Verifiable / Executable) 프리미티브"
description: "ATS-V의 CVE 측면: K/V/E 임계값을 포함한 Purpose 선언, ShapeDeclarations 전달체, CognitiveSubstrate / FormalAnchoring / ExecutabilitySense 분류기, FixpointClass를 갖춘 SelfReferenceWitness. cog가 declarations: ShapeDeclarations { ... } 아래에 배치할 수 있는 모든 값을 다룹니다."
slug: "/ko/docs/architecture-types/primitives/cve"
locale: "ko"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE — 구성 가능 / 검증 가능 / 실행 가능(Constructive / Verifiable / Executable) 프리미티브 {#cve-constructive-verifiable-executable-primitives}

ATS-V의 여덟 가지 cog별 프리미티브([Capability](./capability.md) …
[Shape](./shape.md))는 **cog가 무엇을 하는지**를 기술합니다. 이 페이지에서
설명하는 **CVE 프리미티브**는 **cog가 자신의 의무 이행(discharge)을 어떻게
증언하는지** — 무엇이 구성적으로(constructively) *존재한다*고 주장하는지,
무엇이 검증 가능하게(verifiably) *검사되었다*고 주장하는지, 그리고 무엇이
실행 가능하게(executably) *준비되었다*고 주장하는지를 기술합니다.

CVE 메커니즘은 아키텍처 의도를 감사 가능한 의무로 전환합니다.
`lifecycle: Lifecycle.Theorem("v1.0")`을 선언하는 cog는 하나의 주장을 하는
것이며, 해당 cog의 `CveClosure`와 `ShapeDeclarations`는 그 주장의 감사를
경계 짓는 의무 이행 인용과 K / V / E 임계값을 기록합니다.

이 페이지는 CVE의 **프리미티브 진입점**으로, `core.architecture.types`
(`verum_kernel::arch`에 미러링됨)에 정의된 모든 배리언트, 모든 스마트
생성자, 모든 임계값 사다리를 다룹니다. 개념적 프레임워크(7-기호 Lifecycle
분류 체계, 7-계층 감사 프로토콜, 3-축 CVE 폐포)에 대해서는
[`cve/`](../cve/overview.md) 하위 디렉터리를 참조하시기 바랍니다.

## 1. 전달체 — `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

모든 `@arch_module(...)` 선언에는 최상위
`declarations: ShapeDeclarations { ... }` 필드를 포함할 수 있습니다.
전달체 레코드는 다음과 같습니다.

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

다섯 개의 필드는 모두 `Maybe<...>` 타입입니다. 소프트 모드에서는 모든
CVE 선언이 **선택 사항**입니다(`shape_declarations_empty()`는 모든 슬롯을
`Maybe.None`으로 채웁니다). 초기 Lifecycle 단계(`Hypothesis`, `Postulate`)의
cog는 `declarations`를 생략할 수 있습니다. `strict: true` 모드에서 `purpose`를
생략하면 [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)가
발생하며, 엄격한 `[T]` `Theorem` cog에서 `substrate`를 생략하면
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)가
발생합니다.

다섯 개의 필드와 다섯 가지 고유한 관심사는 다음과 같습니다.

| 필드 | 답하는 질문 |
|---|---|
| `purpose`        | 이 cog의 역할은 무엇이며, 감사를 종료하는 최소 K/V/E 임계값은 무엇입니까? |
| `substrate`      | cog가 채택하는 인지적 명세화 양식은 무엇입니까 — 분석-분해적(analytic-decompositional), 전체론적-관계적(holistic-relational), 행위 중심(action-centric), 또는 전통 전승형(tradition-transmitting)? |
| `anchoring`      | 삼축 폐포(tri-axis closure)를 보증하는 형식 전통은 무엇입니까 — Curry-Howard-Lawvere, 오토마타 이론, 제어 이론, 분산 프로토콜, 기능적 시스템, 또는 제도 설계? |
| `e_sense`        | 어떤 의미의 "실행 가능(executable)"이 적용됩니까 — 구조적 준비 상태(CVE-E의 정규 의미), 현재 실행 중, 또는 사후 연대기? |
| `self_reference` | cog가 자기참조적 형태를 보일 때, 어떤 연산자 `T_X`, 고정점 `Fix(T_X)`, 그리고 고정점 정리(`Banach` / `Tarski` / `Adamek` / `Custom`)가 이를 이행합니까? |

## 2. `Purpose` — 역할 + K/V/E 임계값 {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose`는 cog의 **감사 종료 계약(audit-termination contract)**입니다.
`role` 필드는 cog의 역할을 나타내는 간결한 사람이 읽을 수 있는 레이블이며,
세 임계값 필드는 해당 역할에 대한 감사를 종결하기에 충분한 최소 K / V / E
수준을 명시합니다. 소프트 모드에서 생략되면 `purpose_default()`가
`role: "unspecified"`와 임계값
`(FullWitness, TypecheckPlusTests, StructurallyReady)`를 제공합니다.

### 2.1 K-축 — 구성 가능(Constructive) {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // explicit, computable, first-class witness
    | TypedSchema            // typed schema with parameters is sufficient
    | ReferenceImplBounded;  // bounded reference implementation is sufficient
```

해석: 해당 아티팩트가 그 역할에 대해 얼마나 *구성적으로 존재*해야 합니까?

| K-임계값 | 해석 | 일반적 용도 |
|---|---|---|
| `FullWitness`            | 구멍(hole)이 없는 명시적이고 계산 가능한 일급 구성적 증인(witness). | 형식적 증인을 갖춘 Theorem 등급 cog |
| `TypedSchema`            | 타입 매개변수를 갖춘 스키마로 충분함(예: 타입 제약 하의 제네릭 인터페이스). | 대부분의 프로덕션 표준 라이브러리 cog |
| `ReferenceImplBounded`   | 명시된 도메인으로 경계 지어진 참조 구현으로 충분함. | 초기 단계 또는 경계 도메인 cog |

### 2.2 V-축 — 검증 가능(Verifiable) {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

해석: 어떤 검증 임계값으로 V 축의 감사를 종결합니까?

| V-임계값 | 해석 | 일반적 용도 |
|---|---|---|
| `FullFormalProof`     | 선택한 메타이론에서 커널이 검사한 기계 증명이 cog의 주장을 이행합니다. | 암호화 프리미티브, 커널 건전성 |
| `TypecheckPlusTests`  | Verum 타입 검사기와 선언된 커버리지를 갖춘 명명된 테스트 모음. | 대부분의 표준 라이브러리 cog |
| `NamedCertification`  | 명명된 외부 감사 또는 적합성 모음(예: FIPS 또는 Common Criteria) 통과. | 규정 준수 등급 프리미티브 |

### 2.3 E-축 — 실행 가능(Executable) {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

해석: (정규 `StructuralReadiness` 프레임 내에서) 어떤 의미의 실행 가능성으로
cog가 E 축을 종결해야 합니까?

| E-임계값 | 해석 | 일반적 용도 |
|---|---|---|
| `StructurallyReady`  | 선언된 클래스의 모든 환경에 배포 가능함. | 이식 가능한 라이브러리 및 프로덕션 cog |
| `DeployedInOneEnv`   | 하나의 특정 대상 환경에서의 배포 가능성으로 충분함. | 환경에 종속된 서비스 및 통합 |
| `FunctorialOnly`     | 범주 내의 함자(functor)로 충분함. 독립 실행형 런타임 배포는 불필요함. | 순수 수학적 또는 메타이론적 cog |

### 2.4 세 임계값의 합성 {#2-4-composing-the-three-thresholds}

세 임계값은 함께 감사를 경계 짓는 하나의 **(K, V, E) 삼중쌍**을 이룹니다.
`Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }`를
선언하는 cog는 가장 강력한 이식 가능 의무 이행을 약정합니다.

관용적인 조합은 다음과 같습니다.

| cog 종류 | 일반적 (K, V, E) |
|---|---|
| 표준 라이브러리 프로덕션 cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| 환경 종속 서비스 | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| 암호화 프리미티브 | `(FullWitness, FullFormalProof, StructurallyReady)` |
| 순수 이론 cog       | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| 탐색용 cog       | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` — 설명 스타일 {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

네 가지 정규 기질(substrate)이 있습니다. CVE 자체는
`AnalyticDecompositional` 아래에서 동작합니다. 대안 기질들은 각자의 유효한
도메인에서 동등한 지위를 가지며, 기질을 스스로 공개하는 것은 CVE 운영
위생(operational hygiene)의 일부입니다.

| 기질 | 해석 | 감사 초점 |
|---|---|---|
| `AnalyticDecompositional` | 아티팩트를 별개의 K / V / E 투영으로 분해하여 판정을 조립함. | 타입 구조, 분해 규율(CVE 기본값) |
| `HolisticRelational`      | 아티팩트를 관계망 속의 분해 불가능한 노드로 평가함. | cog 간 합성, 관찰자 합의 |
| `ActionCentric`           | 행위 자체가 일차적 대상임(숙련된 기예, 수행). | Capability 규율, 관찰 가능한 런타임 동작 |
| `TraditionTransmitting`   | 계보 전반에 걸친 다세대 재생산을 통해 정체성을 보존함. | 인용 규율, 계보 정렬 |

기본 헬퍼는 다음과 같습니다.

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

엄격 모드에서 `substrate`를 선언하지 않은 `[T]` `Lifecycle.Theorem` cog는
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)를
발생시킵니다.

## 4. `FormalAnchoring` — 증명 이론적 토대 {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

일곱 가지 배리언트(여섯 개의 명명된 전통과 하나의 열린 탈출구)가 있습니다.
각각은 cog의 K / V / E 폐포를 정박시키는 형식적 삼중 레지스터(tri-register)를
지정합니다.

| 정박(Anchoring) | 삼중 레지스터 장치 |
|---|---|
| `CurryHowardLawvere`   | 논리 ↔ 타입 ↔ 범주 — 수학 및 소프트웨어 공학 아티팩트의 정규 정박 |
| `AutomataTheory`       | 문법 ↔ 오토마타 ↔ 언어 — 형식 언어 및 파서 |
| `ControlTheory`        | 상태 방정식 ↔ 전달 함수 ↔ 실현(realisation) — 동역학 시스템 |
| `DistributedProtocols` | 명세 ↔ 실행 모델 ↔ 관찰 가능한 트레이스 — 분산 시스템 |
| `FunctionalSystems`    | 구심성 합성(afferent synthesis) ↔ 행동 프로그램 ↔ 결과 수용기(result acceptor) — 행동 및 인지 생리학 시스템 |
| `InstitutionalDesign`  | 규범 구조 ↔ 의사결정 절차 ↔ 안정화된 관행 — 사회 및 거버넌스 제도 |
| `CustomAnchoring(name)`| 여섯 개의 명명된 전통 외에 사용자가 등록한 정박 |

기본값:

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

`[T]` `Lifecycle.Theorem` cog가 `anchoring`을 선언하지 않은 채 여섯 개의
CHL 도메인 프로파일(`ZfcTwoInacc`, `Cic`, `Mltt`, `Hott`, `Cubical`, `Eff`)
외부의 `Foundation`을 사용하면
[`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)이
발생합니다(엄격 모드에서는 `Error`, 소프트 모드에서는 `Warning`).
참고로 `@arch_module(declarations: ShapeDeclarations { anchoring: ... })`는
serde 이름 해석을 통해 여섯 개의 단위 배리언트를 직접 파싱합니다.

## 5. `ExecutabilitySense` — "실행 가능"의 의미 {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

CVE-E 축의 모호성을 해소하는 세 가지 의미입니다([CVE 3-축 §3.0](../cve/three-axes.md#three-senses) 참조).

| 의미 | 해석 |
|---|---|
| `StructuralReadiness`  | 아티팩트가 적합한 환경에 배포 가능한 동작 표현을 허용합니다. CVE-E의 **유일한 정규 의미**입니다. |
| `CurrentExecution`     | 아티팩트가 선언 시점에 프로덕션에서 현재 실행 중입니다. E보다 강하지만 구조적 재배포 가능성과 동치는 아닙니다. |
| `PostFactumChronicle`  | 과거 실행의 누적된 이력입니다(반취약성 연대기의 자료이지 CVE-E의 증거가 아닙니다). |

헬퍼 `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`
(`executability_sense_canonical_unique()`로 고정됨)은 오직
`StructuralReadiness`에 대해서만 `true`를 반환합니다.

## 6. `SelfReferenceWitness` — 고정점 의무 이행 {#6-selfreferencewitness-fixed-point-discharge}

cog의 `ModuleShape`가 자기참조적 패턴 — 즉 `composes_with`에 자기 자신의
모듈 경로가 나타나거나 `exposes` 또는 `requires`의 capability 대상에 자기
자신의 경로가 나타나는 경우 — 을 보일 때, cog는 재귀를 이행하는 연산자
`T_X`, 고정점 `Fix(T_X)`, 그리고 고정점 정리 클래스를 명시하는
`SelfReferenceWitness`를 선언해야 합니다.

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

세 가지 하위 분류기는 보편 성질 삼중쌍
`(category, endomorphism_class, theorem)`을 부호화합니다.

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types`는 `verum_kernel::arch::FixpointClass`를
미러링하는 네 가지 스마트 생성자를 제공합니다.

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

`@arch_module(declarations: ShapeDeclarations { self_reference: ... })`
내부에서 `verum_kernel::arch_parse::parse_fixpoint_class`는 이 네 가지
스마트 생성자 호출(예: `fixpoint_class: fixpoint_class_banach()`)을
허용합니다.

### 6.1 세 가지 정규 정리 {#6-1-the-three-canonical-theorems}

| 범주 | 자기준동형사상(Endomorphism) | 정리 | 스마트 생성자 | 사용 시점 |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | 거리 공간에서의 축약 자기준동형사상(유일하게 수렴하는 고정점) |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | 완비 격자 위의 단조 연산자(최소 / 최대 고정점) |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | 여완비 범주 위의 연속 자기함자(초기 대수 고정점) |

사용자 정의 고정점 정리(`fixpoint_class_custom_fixpoint("...")`)의 경우,
`verum audit --framework-axioms`가 인용된 근거를 열거할 수 있도록 해당 인용을
`@framework(...)`와 짝지어 두십시오. (단, `check_self_reference_without_operator`
자체는 `ctx.self_module_path`가 비어 있지 않을 때 `d.self_reference.is_some()`만
검사하며, 연산자 cog의 Lifecycle을 점검하거나 `@framework(...)`를 자동으로
교차 검사하지는 않습니다.)

### 6.2 비자기참조 cog {#6-2-non-self-referential-cogs}

자기참조적이지 않은 cog는 `self_reference: Maybe.None`을 유지합니다.
`verum_kernel::arch_anti_pattern`에서 `ctx.self_module_path`가 비어 있지 않고
`composes_with`나 `exposes` / `requires` capability 대상에 나타나는데도
`self_reference`가 `Maybe.None`이면
[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)이
발생합니다(엄격 모드에서는 `Error`, 소프트 모드에서는 `Warning`).
(`ctx.self_module_path`는 커널 테스트와 `arch_probe`에서 실행되며,
`phase_ats_v`, `verum arch check`, 또는 `verum audit --arch-corpus`에서는
아직 채워지지 않습니다.)

## 7. `CveAxisMode` — 축별 존재 플래그 {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode`는 $3^3 = 27$셀 구성 공간 `CveAxisMode³` 전반에 걸친 세 가지
축별 평가값을 모델링합니다. 27개 분기의 전수 헬퍼
`seven_configurations_closure_witness(c, v, e) -> Text`
(`seven_configurations_closure_exhaustive()`로 고정됨)는 모든 셀을 해당 정규
생산적 CVE 글리프(`"[T]"`, `"[D]"`, `"[C]"`, `"[P]"`, `"[H]"`, 또는 `"[I]"`;
`"[✗]"` Retracted는 `CveAxisMode³` 바깥의 철회 메타 상태입니다)로 사상합니다.

## 8. `CveClosure` — 이중 형식 레코드 {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

세 CVE 축에 대한 의무 이행 삼중쌍입니다.

| 필드 | 담는 내용 |
|---|---|
| `constructive`          | 구성적 증인을 생성하는 함수 또는 생성자 경로 |
| `verifiable_strategy`   | 엄격하게 순서화된 9단계 `VerifyStrategy` 사다리에서 선택한 전략: `Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | 증인을 실증하는 실행 가능 진입점 또는 빌드/감사 명령 |

`@arch_module(...)` 내부에서 `verum_kernel::arch_parse::parse_arch_module`은
레코드 표기 `cve_closure: CveClosure { ... }`와 세 개의 평면 필드
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`를 모두 허용합니다.
헬퍼 `cve_closure_degree(cve) -> Int` (0..=3)와
`cve_closure_is_fully_closed(cve) -> Bool`은 폐포 완전성을 직접 검사합니다.
검증 사다리 의미론에 대해서는
[점진적 검증](../../verification/gradual-verification.md)을 참조하시기 바랍니다.

## 9. CVE 읽기와 쓰기 — 전체 예제 {#9-reading-and-writing-cve-full-example}

`cve_closure`와 완전한 `ShapeDeclarations`를 모두 선언하는 레지스트리 핸들러
cog입니다.

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

선언 해석:

- 이 cog는 완전한 `cve_closure`(`constructive`, `verifiable_strategy`,
  `executable`)를 갖추고 있어 `AP-010`과 엄격 파싱 요구 사항을 충족합니다.
- `purpose`는 `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` 임계값을
  약정하여 `AP-037`을 충족합니다.
- `substrate`는 `ActionCentric`이므로 `AP-038`을 충족합니다.
- `anchoring`은 `DistributedProtocols`로, 프로토콜 트레이스 검증 규율을
  명시합니다.
- `e_sense`는 정규 `StructuralReadiness`입니다.
- `self_reference` 증인은 연산자 cog, 고정점 cog, 그리고
  `fixpoint_class_banach()`를 지정하여 `AP-040`(`d.self_reference.is_some()`)을
  충족합니다.

## 10. 안정적인 진단 태그 및 헬퍼 {#10-stable-diagnostic-tags-and-helpers}

모든 CVE 프리미티브는 `core.architecture.types`(커널 측에서는
`verum_kernel::arch`에 미러링됨)에 순수 데이터 태그 및 생성자 헬퍼를
제공합니다.

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

모든 태그 문자열은 [`cross-side-pin`](../cross-side-pin.md)을 통해 양측 정렬
여부가 핀 테스트(pin-test)로 검증됩니다.

## 11. 기본값 — CVE가 생략될 때의 동작 {#11-defaults-what-happens-when-cve-is-omitted}

`declarations:` 필드 없이 `@arch_module(...)`을 선언하는 cog는
`declarations: Maybe.None`을 얻습니다. 감사 시점의 기본값 및 엄격 모드 규칙은
다음과 같습니다.

| 필드 | 생략 시 기본값 | 엄격 모드 / 검사 동작 |
|---|---|---|
| `purpose`        | `Maybe.None` (폴백 `purpose_default()`: `FullWitness` / `TypecheckPlusTests` / `StructurallyReady`) | `purpose` 없이 `strict: true`이면 `AP-037 BoundlessAudit` (`Error`) 발생 |
| `substrate`      | `Maybe.None` (기본값 `AnalyticDecompositional`) | `substrate` 없이 `strict: true` + `Lifecycle.Theorem`이면 `AP-038 ImplicitSubstrate` (`Error`) 발생 |
| `anchoring`      | `Maybe.None` (기본값 `CurryHowardLawvere`) | `anchoring` 없이 비-CHL 기초론 아래 `Lifecycle.Theorem`이면 `AP-039 AnchoringOverextension` (엄격 모드 `Error`, 소프트 모드 `Warning`) 발생; 참고로 현재 `parse_foundation`은 6개의 CHL 기초론만 허용하므로 `AP-039`는 프로그래밍 방식으로 실행됨 |
| `e_sense`        | `Maybe.None` (정규 기본값 `StructuralReadiness`) | 비정규 의미는 `executability_sense_is_canonical_e`로 CVE-E와 구분됨 |
| `self_reference` | `Maybe.None` (비자기참조) | `ctx.self_module_path`가 제공될 때 증인 없이 자기참조 형태를 가지면 `AP-040 SelfReferenceWithoutOperator` (엄격 모드 `Error`, 소프트 모드 `Warning`) 발생 (컴파일러/CLI에는 아직 연결되지 않음) |

## 12. 자기 적용 — CVE 메커니즘의 자기 타입 지정 {#12-self-application-the-cve-machinery-types-itself}

모든 ATS-V 프리미티브와 마찬가지로 CVE 메커니즘은 자기 자신에게 타입을
지정합니다.
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)는
`@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd,
lifecycle: Lifecycle.Definition)`을 선언합니다. 즉 `Purpose`,
`CognitiveSubstrate`, `FormalAnchoring`, `ExecutabilitySense`,
`SelfReferenceWitness`, 그리고 `ShapeDeclarations`를 정의하는 cog 자체가
동일한 아키텍처 타입 검사기에 의해 검사됩니다.

ATS-V가 자신의 구현에 어떻게 주석을 다는지에 대해서는
[자기 적용(self-application)](../self-application.md)을 참조하시기 바랍니다.

## 13. 상호 참조 {#13-cross-reference}

- [CVE 7-기호 Lifecycle 분류 체계](../cve/seven-symbols.md)
- [CVE 7-계층 감사 프로토콜](../cve/seven-layers.md)
- [CVE 7가지 구성](../cve/seven-configurations.md)
- [CVE 3-축 폐포](../cve/three-axes.md)
- [명세화 위생 — `FixpointClass` 심층 분석](../cve/articulation-hygiene.md)
- [아키텍처 개정 연대기](../cve/architectural-revisions.md)
- [감사 프로토콜 — 종료와 게이트](../audit-protocol.md)
- [자기 적용](../self-application.md)
- [양측 고정(cross-side pin) 테스트](../cross-side-pin.md)
