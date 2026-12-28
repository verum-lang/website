---
sidebar_position: 6
title: "CVE — 발화 위생 (L6)"
description: "반철학적 함정으로부터 CVE 프레임워크를 보호하는 규율: 레지스터 금지, 자기 적용 감사, 그리고 프레임워크가 스스로를 검증하는 L6 계층을 다룹니다."
slug: "/ko/docs/architecture-types/cve/articulation-hygiene"
locale: "ko"
canonicalId: "architecture-types/cve/articulation-hygiene"
canonicalSha256: "98d532ff264ec4eb"
---

# CVE — 발화 위생 (L6) {#cve-articulation-hygiene-l6}

## 문서 CVE 자기 적용 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "CVE-L6 articulation-hygiene discipline — register prohibitions + self-reference operator",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "the CVE-L6 hygiene check applied to this very page",
        fixed_point:    "this page surviving its own three register prohibitions",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §6.10 self-application — the framework survives its own articulation hygiene"
        ),
    }),
}
```

`Lifecycle`: L6 자기 생존(self-survival)의 `[T]` 정리(Theorem) (자기 자신에게 적용된 프레임워크는 세 가지 레지스터 금지를 충족합니다 — 아래 §4 참조). 이 페이지가 바로 자신을 감사하는 그 검사를 문서화하므로 `self_reference` 필드는 `None`이 아닙니다.

CVE 프레임워크는 재귀적으로 자기 적용이 가능합니다. 즉, 다른 모든 산출물에 던지는 것과 동일한 세 가지 질문을 *자기 자신*에게도 던집니다. 이 재귀적 적용이야말로 프레임워크에 하중 지지 지위(load-bearing status)를 부여합니다. 자기 자신의 어휘로 스스로를 발화할 수 없는 프레임은 구성상 자신이 분류한다고 주장하는 산출물보다 약하기 때문입니다.

**발화 위생(Articulation hygiene)**은 잘 알려진 소수의 철학적 함정으로부터 이러한 자기 적용을 보호하는 규율입니다. 이 위생은 CVE 계층 **L6**, 즉 프레임워크가 자기 자신에 대해 검증되는 계층에서 작동합니다.

이 페이지는 레지스터 금지, 자기 적용 감사, 그리고 Verum이 위반 사항을 드러내는 방식을 문서화합니다.

## 1. 왜 발화 규율이 필요한가? {#1-why-an-articulation-discipline}

CVE 프레임은 메타 규율입니다. 이는 다음에 적용됩니다.

- 일반 코드 (L0),
- 증명 항 (L1),
- 증명 방법 (L2),
- 메타 이론 (L3),
- 아키텍처 형태(Shape) (L4),
- 감사 보고서 (L5),
- 프레임 자체 (L6).

L6에서는 프레임이 프레임 *자체*에 적용됩니다. 이 재귀는 언어철학에서 유래한 잘 알려진 안티패턴들을 허용할 위험이 있습니다.

- **연산자 없는 자기 참조.** 진술이 속한 *레지스터(register)*를 지정하지 않은 채 "이 문장은 구성적이다"라고 주장하는 경우입니다.
- **레지스터 충돌.** 단일 진술 안에서 객체 수준 어휘와 메타 수준 어휘를 혼합하는 경우입니다.
- **근거 없는 보편화.** 보편성이 적용되는 계층을 지정하지 않은 채 "모든 주장은 C-타입을 갖는다"라고 주장하는 경우입니다.

이러한 함정은 미묘합니다. 개발 중에는 명백한 오류로 드러나지 않고, *감사 연대기 속 논리적 불일치*로 드러납니다. 발화 위생은 그전에 이를 포착합니다.

## 2. 레지스터 금지 규율 {#2-the-register-prohibition-discipline}

Verum의 발화 위생은 L6에서 세 가지 레지스터 금지를 강제합니다.

### 2.1 금지 1 — 연산자 없는 자기 참조 금지 {#2-1-prohibition-1-no-self-reference-without-operator}

감사 연대기의 모든 CVE 진술은 자신이 적용되는 계층을 반드시 지정해야 합니다. "이 산출물은 C-V-E이다"라는 형식의 진술은 계층이 명시된 경우에만 허용됩니다.

- 유효함: "CVE-L0에서 `add(2, 3) = 5`는 C-V-E이다."
- 유효함: "CVE-L4에서 `payment.checkout`의 Shape은 C-V-E이다."
- 무효함: "X는 C-V-E이다." (어느 계층인가? 객체? 증명? 프레임?)

레지스터 혼합과 관찰자/레지스터 불일치는 타입 시스템 수준에서 [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 및 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)에 의해 포착되며, 명시적인 연산자 증인(operator witness)이 없는 자기 참조적 형태는 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)를 유발합니다.

### 2.2 금지 2 — 객체 수준과 메타 수준의 혼합 금지 {#2-2-prohibition-2-no-mixing-object-level-and-meta-level}

단일 진술 안의 모든 항은 동일한 계층에 속해야 합니다. L0 어휘와 L4 어휘를 결합한 문장은 레지스터 충돌입니다.

- 유효함: "함수 `f` (L0)는 정제 타입 `Int { self > 0 }`을 갖는다."
- 유효함: "cog `payment.checkout` (L4)은 Lifecycle `Theorem`을 갖는다."
- 무효함: "함수 `f`는 Lifecycle `Theorem`을 갖는다." — `f`는 L0이고 `Lifecycle`은 L4입니다. 이 진술은 레지스터 충돌입니다.

### 2.3 금지 3 — 근거 없는 보편화 금지 {#2-3-prohibition-3-no-ungrounded-universality}

보편 양화(∀, "모든", "항상")는 자신이 다루는 계층의 범위를 반드시 지정해야 합니다.

- 유효함: "주석이 달린 모든 cog (L4)는 Lifecycle을 갖는다."
- 유효함: "모든 커널 규칙 (L1/L2)은 MSFS 반사 탑(reflection-tower)의 BoundedByOneInaccessible 단계 (L3)에서 허용된다."
- 무효함: "모든 주장은 C-타입을 갖는다." (어느 계층에 대해서인가? L0만인가? 모든 계층인가?)

근거 없는 보편화는 세 가지 중 가장 미묘합니다. 근거가 명시되지 않은 진술이 모든 계층에서 참일 *수도* 있지만, 양화 범위가 정의되지 않았기 때문에 감사가 이를 기계적으로 검증할 수 없습니다.

## 3. L6 감사 게이트 {#3-the-l6-audit-gate}

이는 감사 주장에 대한 검토 기준입니다. 현재의 `verum audit --bundle`은 모든 진단, 인용, 보고서 필드에 걸친 보편적 L6 자기 적용 검사를 구현하지 않습니다. 이 명령은 `l4_load_bearing: false`인 실행 진단을 출력하며, 이것이 모든 발화 규칙이 검사되었다는 증명으로 제시되어서는 안 됩니다. [감사 프로토콜](../audit-protocol.md)을 참조하십시오.

CVE 발화 위생 대역(`AP-033`..`AP-040`)의 구조화된 타입 수준 술어는 `crates/verum_kernel/src/arch_anti_pattern.rs`에 구현되어 있습니다. 컴파일러의 ATS-V 단계(`phase_ats_v`) 동안 `AP-033`, `AP-035`(`strict: true`를 통해), `AP-037`, 그리고 `AP-038`은 파싱된 `@arch_module` 형상에 직접 연결됩니다. `has_plan_attribute`(`AP-034`), `in_mature_corpus`(`AP-035` 코퍼스 플래그), `observer_role_register_mismatches`(`AP-036`), 그리고 `self_module_path`(`AP-040`)는 아직 `phase_ats_v`에 의해 채워지지 않습니다(또한 `parse_foundation`은 여섯 개의 CHL 기반만 허용하므로, `AP-039`는 현재 프로그래밍 방식의 커널 컨텍스트와 단위/프로브 테스트를 통해 검증됩니다).

## 4. 자기 적용 — 프레임워크는 살아남는가? {#4-self-application-does-the-frame-survive}

발화 위생의 결정적 시험은 CVE 프레임을 자기 자신에게 적용했을 때 세 가지 레지스터 금지를 *충족하는가*입니다. 답은 **예**입니다 — 설계상 그렇습니다.

프레임워크의 자기 적용은 다음과 같습니다.

- *"CVE 프레임워크는 구성적인가?"* — CVE-L6에서 예입니다. 프레임워크는 Verum 타입과 감사 디스패처로 실현됩니다.
- *"CVE 프레임워크는 검증 가능한가?"* — CVE-L6에서 예입니다. CVE 글리프-규칙 매니페스트는 열거 가능하며 감사를 받습니다.
- *"CVE 프레임워크는 실행 가능한가?"* — CVE-L6에서 예입니다. 모든 감사 게이트는 실행 가능한 하위 명령입니다.

각 답변은 자신의 계층(CVE-L6)을 명시합니다. 각 답변의 어휘는 L6 안에 머뭅니다. 보편성은 특정 계층에 근거를 둡니다.

따라서 프레임워크는 자신의 발화 위생에서 *살아남습니다*. 이것이 바로 CVE를 관습이 아니라 기초로 삼기에 적합하게 만드는 속성입니다.

## 5. 왜 이 금지들이 필요한가 {#5-why-the-prohibitions-are-necessary}

자연스러운 회의론이 들 수 있습니다. *"프레임워크가 신중한 적용으로 살아남는다면, 왜 굳이 금지 사항을 명시적으로 드러내는가?"*

답은 다음과 같습니다. 이 금지들은 프레임워크의 *의도된* 사용을 보호하는 것이 아니라 *의도치 않은* 사용을 보호합니다. CVE를 채택한 코드베이스가 위생 규율을 위반하는 산문 형태의 감사 보고서를 생성할 수 있기 때문입니다. L6 검토 기준이 없다면 레지스터 위반은 감사 연대기 속으로 조용히 전파됩니다.

따라서 이 금지들은 *감사 연대기에 대한 품질 기준*입니다. 타입 검사기가 소스 코드에 대한 품질 게이트인 것과 유사합니다. 둘 다 조용히 잘못된 산출물이 프로덕션에 도달하는 것을 방지합니다.

## 6. 흔한 L6 레지스터 금지 유발 요인 {#6-common-l6-register-prohibition-triggers}

L6 검토 기준을 가장 흔히 위반하는 패턴은 다음 세 가지입니다.

**유발 요인 1.** 아키텍처 개념을 설명하면서 객체 수준 어휘를 사용하는 진단 메시지:

- 무효함: "이 *함수*는 Lifecycle Theorem을 갖는다."
- 유효함: "이 *cog*는 Lifecycle Theorem을 갖는다."

**유발 요인 2.** 계층을 명시하지 않고 여러 계층을 합산하는 감사 요약:

- 무효함: "전체 구성적 산출물: 1024."
- 유효함: "전체 CVE-L0 구성적 산출물: 1024. 전체 CVE-L4 구성적 산출물: 64."

**유발 요인 3.** 계층 전이(layer transit)를 문서화하지 않고 결과를 끌어다 쓰는 프레임워크 인용:

- 무효함: "`@framework(joux_2009, "Theorem 4.2")` 아래에서 인용됨."
- 유효함: "`@framework(joux_2009, "Theorem 4.2 — generic group lower bound")` 아래에서 인용됨." (인용이 *어떤 종류*의 정리이며 *어느 계층*인지 명시함)

각 유발 요인의 수정은 연대기 검토 및 진단 작성 과정에서 기계적으로 수행할 수 있습니다.

## 7. L6 ↔ CVE-AH 연결 {#7-the-l6-cve-ah-connection}

L6의 발화 위생은 네 가지 핵심 안티패턴을 통해 CVE 발화 위생 대역과 연결됩니다.

- [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) — 관찰자 역할이 진술 내용의 레지스터와 불일치하는 경우입니다. MTAC의 [`AP-029 MissedAdjoint`](../anti-patterns/mtac.md#ap-029)와는 구분됩니다. `AP-029`는 아키텍처 결정(역수반(inverse adjoint) 없이 주장된 리팩터링)에 대해 발생하고, `AP-036`은 관찰자 레지스터와 진술 내용이 일치하지 않는 감사 연대기 산문에 대해 발생합니다.
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) — 선언된 `CognitiveSubstrate`가 없는 엄격 모드 `[T]` cog입니다. 기질의 자기 공개는 L6 위생의 일부입니다. [개요 §4.1 기질 공개](./overview.md#substrate-disclosure)를 참조하십시오.
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) — 선언된 `FormalAnchoring` 없이 비-CHL 기반(`CustomFoundation`) 하에 있는 `[T]` cog입니다. 아키텍처 법칙은 병렬 정초가 명시적으로 명명될 때만 여러 도메인으로 확장됩니다. [개요 §4.2 형식적 정초 경계](./overview.md#anchoring-disclosure)를 참조하십시오.
- [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) — 선언된 `SelfReferenceWitness`가 없는 자기 참조적 `Shape` 패턴입니다. 아래의 [자기 참조 규율](#self-reference-spec)("절대로 self-X가 아니라, 항상 연산자 + 고정점")을 운용화합니다. 아키텍처 개정 열린 불변량 **R4**를 닫습니다.

요컨대 L6 연대기 검토 규칙은 산문 수준의 레지스터 충돌을 다루며, `AP-036`, `AP-038`, `AP-039`, `AP-040`은 타입 시스템 수준의 레지스터 충돌과 증인 없는 자기 참조적 구성을 포착합니다.

## 8. 자기 참조: 타입 수준 규율로서의 연산자 + 고정점 {#self-reference-spec}

> **절 선언.**
> `FormalAnchoring`: `CurryHowardLawvere` — Banach / Tarski / Adamek은 모두 CHL 정초(범주론적 고정점 정리) 내에 위치합니다. `Substrate`: `AnalyticDecompositional`. `Lifecycle`: 아키텍처 법칙의 `[T]` 정리([`AP-040`](../anti-patterns/articulation.md#ap-040)을 통해 운용화됨).

발화 위생 원칙은 CVE 폐쇄를 **자기 참조적 구성물(self-referential constructs)**에 특수화한 것으로, CVE-L4(아키텍처 법칙)에서 진술되고 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)를 통해 CVE-L0에서 운용화됩니다.

> **원칙 (CVE-L4).** CVE-L0에서 허용되는 모든 자기 참조적 구성물 $X$에 대해, 그 구성물의 정체성은 "$X$는 $X$이다"라는 단순 주장이 아니라, CVE-L4에서 인용된 고정점 정리 아래 명시적으로 명명된 연산자 $\mathcal{T}_X$의 고정점 $\mathrm{Fix}(\mathcal{T}_X)$입니다.

CVE 분해는 다음과 같습니다.

| 축 | 실현 |
|---|---|
| **C** | 연산자 $\mathcal{T}_X$가 **구성적으로(constructively)** 주어집니다 — 인수에 대한 명시적 변환 규칙입니다 |
| **V** | 고정점의 존재가 고정점 정리를 통해 **증명됩니다**: 축소 연산자에는 Banach, 단조 연산자에는 Tarski–Knaster, 쌍완비 범주(cocomplete category) 위의 연속 함자에는 Adamek |
| **E** | 고정점이 **계산됩니다** — 반복 $x_{n+1} = \mathcal{T}_X(x_n)$, $x = \lim x_n$이 하나의 프로그램입니다 |

이 원칙은 자기 참조가 발생하는 모든 도메인에 적용됩니다.

| 도메인 | self-X 형태 | 발화 위생 |
|---|---|---|
| 수학 | "자기 자신을 원소로 포함하지 않는 모든 집합의 집합" | 그러한 점이 존재하고 유일한 범주에서의 연산자 + 고정점 |
| 소프트웨어 공학 | 자기 수정 코드 | 타입 안전한 메타프로그래밍 환경; 먼저 변환 연산자를 구성한 다음 안정점을 찾음 |
| 법체계 | 자기 자신의 개정을 규율하는 헌법 | 형식적 개정 절차(연산자) + 개정의 반복을 거치며 살아남는 안정적 헌법으로서의 고정점 |
| AI 아키텍처 | 자기 수정 학습 과정 | 메타 학습 연산자 + 메타 학습을 거치며 살아남는 안정적 아키텍처로서의 고정점 |
| 조직 구조 | 자기 자신을 재구조화하는 조직 | 형식적 재구조화 절차(연산자) + 안정적 구조로서의 고정점 |

발화 위생 기법은 불가능 정리(no-go theorem) 계열(러셀, 괴델, 타르스키, 로비어 및 그 일반화들)에 대한 **구성적 우회로(constructive bypass)**입니다. 이 정리들은 완전한 체계에서는 어떤 "self-X" 정식화도 역설로 이어짐을 보여줍니다. 이 위생은 역설에 빠지지 **않고** 자기 참조적 구성물을 다루는 운용적 방법을 제공합니다. 즉, "self-X" 대신 적절한 범주 안에서의 연산자와 그 고정점을 사용하는 것입니다. 이는 수학뿐만 아니라 이러한 불가능 정리들의 유비(예: 계산 가능성 이론을 통한 소프트웨어 시스템, 전체 자기 검증에 대한 불가능 정리를 통한 법체계 등)가 작동하는 모든 도메인에 적용 가능합니다.

운용적 해석은 다음과 같습니다. **CVE-L0(객체 수준)에서 자기 참조적 주장은 CVE-L4 고정점 부류 정리 하에 명시적으로 명명된 연산자의 고정점으로 재발화될 때만 허용됩니다.** 명시적인 `SelfReferenceWitness`가 없는 모든 CVE-L0 자기 참조적 `Shape` 선언은 운용상 러셀 역설 구성과 구별할 수 없습니다. "X는 X이다"라는 단순 주장(또는 그 CVE-L0 유비 — `composes_with`에서 자기 자신을 인용하는 cog, cog 자신의 홀론(holon)을 대상으로 하는 기능(capability), 자기 자신의 개정 절차를 비준하는 헌법)은 [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040)를 유발합니다(엄격 모드에서는 `Error`, 그 외에는 `Warning`).

Verum은 이 규율을 두 가지 일급 타입과 하나의 전용 안티패턴을 통해 운용화합니다.

### 8.1 두 가지 일급 타입 {#8-1-the-two-new-types}

#### 보편 성질 분류기 {#fixpoint-class-universal}

범주론적으로 고정점 정리는 선택된 범주 $\mathcal{C}$와 선택된 자기사상(endomorphism) 부류 $\mathcal{E} \subseteq \mathrm{End}(\mathcal{C})$에 대해, 모든 $\mathcal{T} \in \mathcal{E}$가 고정점 $\mathrm{Fix}(\mathcal{T})$를 가지며(그리고 해당되는 경우 그 고정점이 유일하다)라는 주장입니다. 따라서 고정점 증인의 타입은 세 쌍 $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$으로 인덱싱됩니다.

$$
\mathrm{FixpointClass} \;\cong\;
  \sum_{\mathcal{C} : \mathrm{Cat}}
    \sum_{\mathcal{E} : \mathrm{Sub}(\mathrm{End}(\mathcal{C}))}
      \mathrm{Theorem}\bigl(\forall\, \mathcal{T} \in \mathcal{E}.\;
        \exists\, \mathrm{Fix}(\mathcal{T})\bigr).
$$

Verum 측 `FixpointClass`(`core.architecture.types.FixpointClass`, 대응 타입 `verum_kernel::arch::FixpointClass`)는 이 보편 분류기에 직접 속합니다. 즉, 각 구성 요소가 별도의 열거형인 레코드 타입 $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$입니다.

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

public type FixpointClass is {
    category: FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem: FixpointTheorem,
};
```

세 가지 명명된 정리 — Banach, Tarski–Knaster, Adamek — 는 표준 $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ 세 쌍을 고정하는 **스마트 생성자(smart constructors)**에 의해 생성됩니다.

| 스마트 생성자 | $(\mathcal{C}, \mathcal{E}, \mathrm{Theorem})$ | 유일성 |
|---|---|---|
| `fixpoint_class_banach()` | (`CompleteMetricSpace`, `Contracting`, `Banach`) | 유일함 |
| `fixpoint_class_tarski()` | (`CompleteLattice`, `Monotone`, `Tarski`) | 존재성 보장; 유일성은 조건부 |
| `fixpoint_class_adamek()` | (`CocompleteCategory`, `ContinuousFunctor`, `Adamek`) | 표준 동형 사상까지 유일함(초기 대수) |
| `fixpoint_class_custom_fixpoint(citation)` | (`CustomCategory(citation)`, `CustomEndomorphismClass(citation)`, `Custom(citation)`) | 인용된 바에 따름 |

증인은 `fixpoint_class_banach()`를 호출하여 인체공학적으로 구성할 수 있으며(커널 측의 `verum_kernel::arch::FixpointClass::banach()`와 대응), 범주와 자기사상 부류를 평면 태그 안에 숨기지 않고 질의 가능한 일급 필드로 노출합니다.

이 세 쌍은 **열려 있습니다(open)**. 다른 명명된 정리들(Knaster–Tarski 격자 변형, dcpo 위의 Kleene 고정점, 콤팩트 볼록 집합의 연속 자기사상에 대한 Brouwer, 대수위상적 사상에 대한 Lefschetz 등)은 `verum audit --framework-axioms`를 통해 열거 가능한 `@framework(...)` 인용을 지닌 `fixpoint_class_custom_fixpoint(citation)`을 통해 허용됩니다. 프로젝트의 프레임워크 레지스트리에 새로운 고정점 정리가 추가될 때 어떤 열거형도 수정하지 않고 보편 분류기가 확장됩니다.

교차 측 동등성: 모든 스마트 생성자와 모든 구성 요소 열거형 배리언트는 `crates/verum_kernel/tests/k_arch_v_alignment.rs`의 `pin_fixpoint_class_four_canonical`에 의해 핀 테스트됩니다.

**`SelfReferenceWitness`**(`core.architecture.types.SelfReferenceWitness`)는 연산자 + 고정점 쌍과 인용된 고정점 부류를 함께 묶습니다.

```verum
public type SelfReferenceWitness is {
    operator: Text,        // T_X를 구현하는 cog의 경로
    fixed_point: Text,     // Fix(T_X)를 구현하는 cog의 경로
    fixpoint_class: FixpointClass,
};
```

증인은 `purpose`, `substrate`, `anchoring`, `e_sense`와 함께 `ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`(`core.architecture.types.ShapeDeclarations`)에 위치합니다. `crates/verum_kernel/src/arch_anti_pattern.rs`에 있는 `AP-040`의 술어 `check_self_reference_without_operator`는 `Shape`가 self-X 패턴을 보이는 모든 cog가 `None`이 아닌 증인을 지니도록 강제합니다.

### 8.2 탐지 규칙 (AP-040) {#8-2-the-detection-rule-ap-040}

`verum_kernel::arch_anti_pattern::check_self_reference_without_operator`에서(커널 단위 테스트 및 `arch_probe`에 의해 검증되며, `ctx.self_module_path`는 아직 `phase_ats_v`나 `verum audit --arch-corpus`에 의해 채워지지 않습니다), cog의 `Shape`는 `self_path`가 비어 있지 않고 다음 중 적어도 하나가 성립할 때 **self-X 패턴**을 보입니다.

1. cog 자신의 모듈 경로(`self_path`)가 `composes_with`에 나타나는 경우(가장 흔한 배리언트).
2. `exposes` 또는 `requires`의 `Capability.Read` 또는 `Capability.Write` 항목이 `self_path`를 포함하는 태그 문자열을 가진 리소스를 대상으로 하는 경우(예: `synarc.governance.constitution` cog의 `Capability.Read(ResourceTag.Database("synarc.governance.constitution"))`).
3. `exposes` 또는 `requires`의 `Capability.CustomCapability(tag)`에서 `tag`가 `self_path`를 포함하는 경우(예: `synarc:holon/<self>`).

self-X가 존재할 때 `Shape.declarations.self_reference`에 명시적인 증인이 없으면 `AP-040`이 발생합니다(엄격 모드에서는 `Error`, 그 외에는 `Warning`).

### 8.3 상세 예제 — 헌법 개정 cog {#8-3-worked-example-a-constitution-amendment-cog}

**증인 없음 (`self_module_path`가 제공될 때 AP-040 유발):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    // declarations 생략: 엄격 모드에서는 AP-037/AP-038이 발생하며,
    // self_module_path가 검사될 때 AP-040이 증인 없는 자기 참조를 거부함
)
module synarc.governance.constitution;
```

cog가 `composes_with`에서 자기 자신을 인용하고 있습니다(러셀 역설 형태: "헌법은 헌법으로 구성된다"). `check_self_reference_without_operator` 하에서 엄격 모드는 이 선언을 `Error` 심각도로 거부합니다.

**증인 있음 (AP-037, AP-038, AP-040에 의해 허용됨):**

```verum
@arch_module(
    foundation:             Foundation.ZfcTwoInacc,
    stratum:                MsfsStratum.LFnd,
    lifecycle:              Lifecycle.Theorem("v1.0"),
    composes_with:          ["synarc.governance.constitution"],  // SELF, 증인 포함
    strict:                 true,
    cve_closure_C:          "synarc.governance.constitution.ratify",
    cve_closure_V_strategy: VerifyStrategy.Certified,
    cve_closure_E:          "verum audit --arch-discharges",
    declarations: ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Constitutional amendment ratification fixed point",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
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

이 증인은 단순한 self-X를 다음과 같이 재발화합니다. *헌법은 바나흐 정리 하에서 개정 연산자의 유일한 고정점이다.* `self_reference`가 존재하므로 `AP-040`은 이 cog를 허용하며, `fixpoint_class_custom_fixpoint(citation)`을 통해 제공된 모든 사용자 정의 고정점 정리는 `@framework(...)` 마커와 짝을 이루어 `verum audit --framework-axioms`가 인용된 기반을 열거할 수 있도록 합니다.

### 8.4 기존 체인 기능에 적용된 규율 {#8-4-the-discipline-applied-to-existing-chain-features}

자기 참조처럼 보이는 여러 체인 수준 개념들이 연산자 + 고정점으로 발화됩니다. 아래 경로들은 Verum 컴파일러/표준 라이브러리 트리가 아니라 **체인(chain)** 프로젝트의 모듈을 가리키며, 그 어느 것도 `core/` 또는 `crates/` 아래에서 해석되지 않는 설명용 외부 예시입니다.

| 개념 | 연산자 | 고정점 | 부류 |
|---|---|---|---|
| 검증자 집합 순환 (§A2.6) | `synarc.consensus.rotation_operator` | 활성 검증자 집합 | `fixpoint_class_tarski()` (지분 가중 격자 위의 단조 연산자) |
| 홀론 공귀납적 가드 성질 (§L6) | `synarc.cognition.holon_operator` | 깊이 N의 자기유사 홀론 | `fixpoint_class_adamek()` (쌍대수 위의 연속 함자) |
| Diakrisis 표준 발화 (§A1.1) | `core.math.diakrisis.canonicalize` | 유일한 표준 형식 | `fixpoint_class_banach()` (Bures 계량에서의 축소 연산자) |
| 감사 번들 자기 적용 (§L4) | `chain.audit.self_audit` | `[T]`-상태 감사 cog | `fixpoint_class_custom_fixpoint("CVE chronicle self-application")` |

각 cog가 연산자와 고정점을 명시적으로 선언하므로 이들은 모두 정당한 자기 참조입니다. `AP-040`은 증인을 선언하지 않고 자기 참조를 보이는 cog를 포착합니다.

## 9. 규율의 적용 — 연대기 검토 예제 {#8-the-discipline-applied-a-real-example}

연대기 산문에 대한 L6 검토의 짧은 상세 예제입니다. 감사 연대기 메모에 다음 내용이 포함되어 있다고 가정해 봅시다.

```text
gate: counterfactual
verdict: "every counterfactual scenario is HoldsBoth"
```

금지 3에 비추어 검토하면 *근거 없는 보편화*가 지적됩니다. 어떤 시나리오들에 대해서인가? 가능한 모든 시나리오인가, 5개 항목으로 구성된 기본 배터리인가, 아니면 사용자 정의 쌍인가?

명시적인 범위를 지정하여 고쳐 쓰면 다음과 같습니다.

```text
gate: counterfactual
verdict: "the identity_holds_both entry in the five-entry default battery reports HoldsBoth"
```

범위가 한정된 진술은 정확한 항목과 판정 분기를 명시하므로 감사자가 `target/audit-reports/counterfactual.json`에 대조하여 주장을 직접 검증할 수 있습니다.

## 10. 상호 참조 {#9-cross-references}

[세 축 §5](./three-axes.md#5-cross-references)에서 도입된 관례에 따른 관계 표지입니다.

- *frame:* [CVE 개요](./overview.md) — 보편 CVE 아키텍처 법칙 (이 페이지는 L6을 운용화합니다).
- *frame:* [세 축](./three-axes.md) — 이 페이지가 L6 자기 적용을 감사하는 C/V/E 축.
- *frame:* [7개 계층](./seven-layers.md) — 계층화에서 L6가 차지하는 위치.
- *operationalisation:* [`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006) 및 [`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036) — 레지스터 충돌에 대한 타입 시스템 대응 항목.
- *operationalisation:* [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) — 기질 자기 공개 ([개요 §4.1](./overview.md#substrate-disclosure) 참조).
- *operationalisation:* [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039) — 형식적 정초 경계 ([개요 §4.2](./overview.md#anchoring-disclosure) 참조).
- *operationalisation:* [`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) — 자기 참조 연산자+고정점 규율 (위의 [§8](#self-reference-spec) 참조).
- *operationalisation:* [감사 프로토콜](../audit-protocol.md) — 게이트 실행기 및 `--bundle` 진단의 범위.
