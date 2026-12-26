---
sidebar_position: 2
title: "CVE — 세 축 (C / V / E)"
description: "구성적(Constructive) / 검증 가능(Verifiable) / 실행 가능(Executable): 그 조합이 CVE 7기호 분류학을 만들어 내는 세 가지 독립 차원입니다."
slug: "/ko/docs/architecture-types/cve/three-axes"
locale: "ko"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — 세 축 (C / V / E) {#cve-three-axes-c-v-e}

## 문서 CVE 자기 적용 {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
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

`Lifecycle`: `[D]` 정의(세 축을 정의하며, 증명해야 할 정리가 아님).
§4의 독립성 입증은 `[T]` 정리(진리표의 모든 셀에 대해 증인이 존재함)입니다.

구성적(Constructive) / 검증 가능(Verifiable) / 실행 가능(Executable)
프레임의 성패는 세 축의 **독립성(independence)**에 달려 있습니다. 만약
어느 한 축이라도 다른 축으로부터 유도될 수 있다면, 이 프레임워크는 2차원
격자로 붕괴할 것이고 일곱 가지 표준 상태 역시 이에 따라 네 가지로 축소될
것입니다. 따라서 독립성은 미학적인 문제가 아니라 프레임워크를 실질적으로
지탱하는(load-bearing) 구조적 성질입니다.

이 페이지는 각 축을 정밀하게 문서화하고, 존재/부분적/부재 범위 전반에
걸친 예시를 제시하며, 의미 있는 모든 조합마다 산출물을 제시함으로써
독립성을 입증합니다.

## 1. 축 1 — 구성적 (C) {#1-axis-1-constructive-c}

언어가 일급 엔티티로 다룰 수 있는 증인(witness) — 값, 증명 항, 계산
객체 — 을 생성하는 절차가 존재할 때, 그 주장은 **구성적(constructive)**입니다.

### 1.1 구성성의 범위 {#1-1-range-of-constructiveness}

| 모드 | 의미 | Verum 표면 |
|------|------|------------|
| **존재(Present)** | 생성자가 실현됨; 증인을 계산할 수 있음. | `fn id<T>(x: T) -> T { x }` — 다형성 항등 함수 자체가 생성자입니다. |
| **부분적(Partial)** | 생성자가 정식화됨; 증인 타입은 존재하지만 거주자(inhabitant)가 제시되지 않음. | `type Halts is (Program);` (생성자 없음) |
| **부재(Absent)** | 부분적인 생성자조차 없음; 주장이 순전히 기술적(descriptive)임. | "이 문제는 어렵다." |

### 1.2 왜 구성성이 중요한가 {#1-2-why-constructiveness-matters}

증인을 제시하지 않고 고전적 귀류법(classical reductio)으로 증명된 정리는
*참*이지만 *구성적이지는 않습니다*. 검증 맥락에서 이 구분은 실질적인
결과를 낳습니다.

- `∃ x. P(x)`에 대한 구성적 증명은 프로그램이 그 증인을 *사용*할 수
  있게 해 줍니다. 즉, 추출하고, 배포하고, 실행할 수 있습니다.
- 비구성적 증명은 증인이 존재한다는 사실만 알려 줄 뿐, 그것을 얻는
  방법은 제공하지 않습니다.

Verum의 `verum extract` + 프로그램 추출 설계는 구성성에 의존합니다(`verum extract`는 현재 완전히 정교화된 증명 항 추출을 수행하기보다는 `@extract` / `@extract_witness` / `@extract_contract` 어트리뷰트로부터 대상별 소스 스캐폴드(`.vr`, `.ml`, `.lean`, `.v`)를 생성합니다). 고전적 증명 내용만을 지닌 `[T]` 정리는 실행 가능한 코드로 축약되기보다는 메타이론 영역에 머무릅니다.

### 1.3 구성성 대 증명 관련성 {#1-3-constructiveness-vs-proof-relevance}

구성성은 증명 관련성(proof-relevance)에 관한 명제-타입(propositions-as-types)
규율과 *동일하지 않습니다*. 명제적으로 관련성 있는(relevant) 증명이라도
여전히 고전적(내부적으로 배중률 LEM 사용)일 수 있고, 구성적인 증명이라도
명제적으로 무관(`Set`/`Type`이 아닌 `Prop` 안에서 구축)할 수 있습니다.

Verum은 두 구분을 독립적으로 유지합니다.

- 구성성은 C 축에 위치합니다.
- 증명 관련성은 우주 계층 규율(`Type` 대 `Prop`)에 위치합니다.

두 축은 추출 시점에 상호 작용합니다. 구성적 + 관련성 있는 증명은
깔끔하게 추출되는 반면, 비구성적 + 무관한 증명은 전혀 추출되지 않습니다.
전체 추출 행렬은 [검증 → 프로그램 추출](../../verification/program-extraction.md)을
참조하십시오.

## 2. 축 2 — 검증 가능 (V) {#2-axis-2-verifiable-v}

후보 증인이 주어졌을 때 그것이 주장을 만족하는지 판별하는 유효한 절차
— 타입 검사기, 커널, 증명 인증서 리플레이, 결정 절차 — 가 존재할 때,
그 주장은 **검증 가능(verifiable)**입니다.

### 2.1 검증 가능성의 범위 {#2-1-range-of-verifiability}

| 모드 | 의미 | Verum 표면 |
|------|------|------------|
| **존재(Present)** | 알고리즘적 검사, 유계 시간. | `Int { self > 0 }` — 자동 검증 엔진이 인스턴스를 판별합니다. |
| **조건부(Conditional)** | 명시된 가정 하에서만 유효함. | "종료하는 입력에서의 정지" — 조건부 검사. |
| **외부(External)** | 신뢰할 수 있는 외부 기반에 검사를 위임함. | 출판된 정리를 인용하는 `[P]` 공준(Postulate). |
| **부재(Absent)** | 부분적인 검사조차 없음. | 절차 없이 단언된 주장. |

### 2.2 검증 가능성은 감사 기반이다 {#2-2-verifiability-is-the-audit-substrate}

주장의 *감사*가 검증기를 다시 실행하는 데 달려 있기 때문에 검증 가능성은
중요합니다. 구성적이지만 검증 가능하지 않은 주장은 *유용*하지만(증인이
존재함) *감사 불가능(unauditable)*합니다. 즉, 제3자가 증인을 다시 유도해
보지 않고는 이를 확인할 수 없습니다.

이것이 Verum의 `[T]` 정리 상태가 C와 V를 모두 요구하는 이유입니다. 정리는
구성적으로 증명 가능해야 *할 뿐만 아니라*, 증명이 절차 — 전형적으로
증명 인증서를 리플레이하는 신뢰 커널 — 에 의해 재검사 가능해야 합니다.

### 2.3 검증기 계층 {#2-3-the-verifier-hierarchy}

`core.architecture.types`에 있는 Verum의 `VerifyStrategy` 사다리(엄격하게
순서화된 아홉 가지 전략; 전체 `@verify(...)` 문법 사다리는
[검증 → 점진적 검증](../../verification/gradual-verification.md) 참조)는
정확히 V의 계층입니다.

- `runtime` — 검증 가능성이 "단언이 런타임에 실행된다"인 수준; 가장
  약한 V.
- `static` — 데이터플로 수준 검사; 타입 수준에 한함.
- `fast` — 유계 자동 해소(bounded automated discharge).
- `formal` — 완전 자동 해소; 배포되는 코드의 전형적인 V.
- `proof` — 커널로 검사된 전술(tactic) 증명.
- `thorough` / `reliable` / `certified` / `synthesize` — 점진적으로
  더 강한 V(`certified`는 인증서 구체화 및 커널 재검사를 추가함).

주장의 *가장 강한 V*는 그것을 허용하는 가장 강한 전략입니다. Verum은
각 산출물에 대해 기록된 가장 강한 전략을 보고합니다. `formal`을 허용하는
주장은 그대로 기록되며 조용히 `runtime`으로 강등되지 않습니다.

## 3. 축 3 — 실행 가능 (E) {#3-axis-3-executable-e}

생성자가 주장이 단언하는 성질을 잃지 않으면서 실행 가능한 기계어 코드
— 바이트코드, 네이티브, GPU 커널 — 로 축약될 때, 그 주장은
**실행 가능(executable)**입니다.

### 3.0 실행 가능성의 세 가지 의미 {#three-senses}

일상적인 용법에서 "실행 가능(executable)"이라는 용어는 운용상 서로 다른
여러 의미를 지닙니다. 이들을 혼동하는 것은 산출물의 실제 상태를 가리는
불명확한 판단의 전형적인 원인입니다. CVE-E 축은 이 의미들 중 **하나**에
기초하며 이를 이웃한 의미들과 구별해야 합니다. Verum의 `ExecutabilitySense`
열거형(`core.architecture.types.ExecutabilitySense`)은 세 가지를
모두 노출하며, 건전성 고정 검사 `executability_sense_canonical_unique`
(`core/architecture/types.vr`)는 그중 정확히 하나(`StructuralReadiness`)만이
CVE-E를 정초하도록 강제합니다.

| 의미 | 운용적 뜻 | CVE-E의 표준인가? |
|------|----------|------------------|
| **`StructuralReadiness`** | 산출물이 선언된 클래스의 임의의 환경에 배포 가능한 작동 표현을 허용함. 현재 실행 사실이 아니라 **산출물의 속성**으로서의 준비 상태. | 예 — 이것이 바로 E 축의 내용입니다. |
| **`CurrentExecution`** | 산출물이 바로 이 순간 프로덕션에서 실행 중임: 프로그램이 프로덕션에서 돌고 있고, 법이 법정에서 적용되고 있으며, 모델이 요청을 처리 중임. | 더 강함; 완전한 L0 성숙도([일곱 가지 기호](./seven-symbols.md) 의미의 `[T]` 정리)를 특징짓지만, E 축 자체는 아닙니다. |
| **`PostFactumChronicle`** | 과거 실행의 누적 이력: 실행 로그, 산출물의 역사적 궤적. | 안티프래질리티 연대기([개요 §1.2 침식](./overview.md#three-erosions) 및 [아키텍처 개정 연대기](./architectural-revisions.md) 참조)의 재료이며, E 축이 아닙니다. |

**전형적인 혼동들.** *"예전에 실행된 적이 있으므로 실행 가능하다"*
(세 번째 의미가 첫 번째 의미를 찬탈함); *"지금 당장 돌아가고 있으므로
실행 가능하다"*(현재 작동 중이라는 사실이 새로운 배포를 위한 구조적 준비
상태를 함축하지 않음에도 두 번째 의미가 첫 번째 의미를 찬탈함); *"원리상
실행될 수 있으므로 실행 가능하다"* — 구조적 준비 상태에 대한 확인 없이는
내용 없는 수사(rhetoric)에 불과합니다.

E 축의 CVE 감사는 언제나 **첫 번째** 의미를 검사합니다. 즉, 산출물의
기술(description)에 의해 검증 불가능한 외부 자원에 의존하지 않고도
적절한 환경에서 작동 표현을 구축하거나 배포할 수 있는지 검사합니다. 이것이
표준 정식화에서 말하는 "작동 표현(working representation)"입니다.

이 표준성은 실질적인 효력을 가집니다. `[T]` 정리는 "현재 실행 중"이거나
"과거에 실행됨"이 아니라 **구조적 준비 상태**를 요구합니다. 과거 실행을
E의 증거로 인용하는 것은
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
레지스터 충돌의 전형적인 진입점입니다. 즉, 산출물이 재배포 가능하지
않은데도 감사에서는 "실행 가능"으로 읽히는 것입니다.

Verum 헬퍼 `executability_sense_is_canonical_e`(커널 메서드
`verum_kernel::arch::ExecutabilitySense::is_canonical_e`를 미러링함)는 세 생성자 중 오직
`StructuralReadiness`만이 표준-E임을 확인합니다.

| 생성자 | `is_canonical_e()` |
|--------|:------------------:|
| `StructuralReadiness` | `true` |
| `CurrentExecution` | `false` |
| `PostFactumChronicle` | `false` |

```verum
// Verum side — declare the sense explicitly when it matters
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 실행 가능성의 범위 {#3-1-range-of-executability}

| 모드 | 의미 | Verum 표면 |
|------|------|------------|
| **존재(Present)** | 생성자가 네이티브 속도(동등성 기준선)로 실행되는 구동 가능 산출물로 추출됨. | `@extract(verum)`을 갖춘 `@verify(formal)` 함수. |
| **자명(Trivial)** | 실행 가능성이 문제 되지 않음; 주장이 정의이거나 경계임. | `type X is …;` 선언. |
| **부재(Absent)** | 생성자가 메타이론에는 존재하지만 실행 가능한 코드로 축약되지 않음. | 증명이 선택 공리(AC)를 사용하는 다수의 고전 수학 정리. |

### 3.2 실행 가능성은 검증을 프로덕션에 안착시킨다 {#3-2-executability-lands-verification}

실행 가능성은 검증이 *프로덕션에 안착*하도록 만드는 요소입니다. 실행
가능한 코드로 축약되지 않는 증명 인증서는 증명 코퍼스 안에 영원히 머물
뿐 실행 중인 프로그램에는 결코 영향을 미치지 못합니다. Verum은 C, V, E가
모두 긍정적인 증명을 적극적으로 선호하는데, 바로 그러한 증명만이 실제로
배포되기 때문입니다.

이것이 또한 Verum의 [프로그램 추출 파이프라인](../../verification/program-extraction.md)이
부가 기능이 아니라 일급 하위 시스템인 이유입니다. 추출은 E 축을 운용화하도록
설계되어 있습니다(현재 `verum extract`는 `@extract` 어트리뷰트로부터 대상별
`.vr`, `.ml`, `.lean`, `.v` 소스 스캐폴드를 방출하며, 완전한 정교화 증명 항
로어링은 별도로 유지됩니다).

### 3.3 실행 가능성 대 효율성 {#3-3-executability-vs-efficiency}

실행 가능성은 이진적입니다(프로그램이 실행되는가? 예/아니오). 효율성은
이와 직교합니다. 느린 프로그램도 여전히 E-긍정입니다. Verum은
[검증 → 성능](../../verification/performance.md) 게이트를 통해 성능을
별도의 관심사로 추적합니다.

## 4. 독립성 입증 {#4-demonstrating-the-independence}

세 축의 독립성은 흥미로운 모든 조합에 대해 산출물을 제시함으로써 입증할
수 있습니다.

| C | V | E | 기호 | 실제 사례 |
|---|---|---|---|---|
| 존재 | 존재 | 존재 | `[T]` 정리(Theorem) | 추출을 갖춘 `@verify(certified)` 함수. |
| 존재 | 자명 | 존재 | `[D]` 정의(Definition) | `type DatabaseUrl is Text { … };`. |
| 조건부 | 조건부 | 조건부 | `[C]` 조건부(Conditional) | POSIX 호스트에서만 성립하는 커널 결과. |
| 존재 | 외부 | 존재 | `[P]` 공준(Postulate) | 인용되었으나 내부화되지는 않은 Joux 2009 하한. |
| 부분적 | 부재 | 부재 | `[H]` 가설(Hypothesis) | `@plan(...)` 어트리뷰트를 갖춘 미증명 설계 아이디어. |
| 부재 | 부재 | 부재 | `[I]` 해석(Interpretation) | 실현을 기다리는 순수 산문 스텁. |
| 존재 | 존재 | 부재 | (드묾) | 추출 없이 코퍼스에 노출된 종이와 연필 수준의 증명. |
| 부재 | 존재 | 존재 | (드묾) | 증인 없이 계산 가능한 검사 — 예: 런타임 단언(assertion). |
| 존재 | 부재 | 존재 | (드묾) | 실행은 되지만 명세가 없는 코드 — 전형적인 "TODO: 나중에 증명". |

"드묾" 행들은 실제로 존재하지만 흔하지는 않습니다. 일곱 가지 표준 기호는
*일반적인* 생산적 조합을 다룹니다. 드문 조합들도 현업에 존재하지만,
대개 프로젝트의 수명 주기 내에서 일곱 가지 표준 기호 중 하나로
마이그레이션됩니다.

독립성을 확인하는 간단한 테스트는 다음과 같습니다. *두 축에서는 일치하고
세 번째 축에서는 불일치하는 두 산출물을 제시하라.* 세 축 모두 이를
허용하므로 세 축은 모두 독립적입니다.

## 5. 교차 참조 {#5-cross-references}

각 교차 참조에는 이탤릭체 **관계 표지(relation marker)**가 붙습니다.
*프레임(frame)* (이 페이지가 구체화하는 표준 진술),
*구체화(specialisation)* (이 페이지 내용의 더 구체적인 사례),
*정교화(refinement)* (범위를 바꾸지 않고 세부 사항을 추가),
*인스턴스화(instantiation)* (이 페이지 내용의 구체적 적용),
*운용화(operationalisation)* (이 페이지 내용을 기계화), 또는
*고정 검사(pin)* (교차 측 불변식 테스트).

- *프레임:* [CVE 개요](./overview.md) — [인지적 기질 공개](./overview.md#substrate-disclosure) 및 [형식적 정초 경계](./overview.md#anchoring-disclosure)를 포함한 보편적 CVE 아키텍처 법칙.
- *구체화:* [일곱 가지 구성](./seven-configurations.md) — 일곱 개의 생산적 셀을 산출하는 C/V/E 진리표.
- *구체화:* [일곱 가지 표준 기호](./seven-symbols.md) — C/V/E 축에서 도출된 기호 분류학.
- *정교화:* [일곱 개 계층](./seven-layers.md) — 동일한 세 축의 계층별 적용.
- *정교화:* [발화 위생](./articulation-hygiene.md) — CVE-L6 자기 적용 + CVE-AH 대역 안티패턴.
- *프레임:* [아키텍처 개정 연대기](./architectural-revisions.md) — 축 자체의 진화를 관장하는 L4 연대기.
- *운용화:* [생명주기 기본 요소](../primitives/lifecycle.md) — 일곱 기호를 담는 ATS-V 기본 요소.
- *운용화:* [감사 프로토콜](../audit-protocol.md) — 선언된 `Purpose`를 통한 종료([개요 §4.3](./overview.md#purpose-disclosure) 참조).
