---
sidebar_position: 0
title: 검증
slug: "/ko/docs/category/verification"
description: "Verum 문서: 검증."
locale: "ko"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verum의 검증 {#verification-in-verum}

Verum은 실행 가능한 프로그램, 계약(contract), 그리고 명시적 증명을 하나로
연결합니다. 검증 인터페이스는 검사된 명제, 그 가정, 판정 메커니즘, 그리고
남아 있는 미완성 작업을 모두 조사 가능하게 만들어야 합니다. 경로마다
제공하는 증거의 종류가 다릅니다. 결과가 다른 시스템의 결정을 승인하는 용도로
쓰일 때는 먼저 [커널 신뢰 경계](../architecture/trusted-kernel.md)부터
살펴보십시오.

이 페이지는 **심층 아키텍처 진입점**입니다. *Verum에서 검증이 어떤 문제를
해결하는지*, *컴파일러가 그 문제를 어떻게 인코딩하는지*, *각 기능이 파이프라인의
어디에 위치하는지*를 설명합니다. 이어지는 하위 절들은 각각 하나의 계층을
집중적으로 다룹니다. 이 페이지를 먼저 읽은 뒤 필요한 계층으로 이동하십시오.

:::note{title="이 페이지를 읽어야 하는 대상"}
증명을 설계하거나, 솔버를 확장하거나, 프레임워크 공리를 작성하거나,
신뢰 컴퓨팅 기반(TCB)을 감사하는 모든 사용자를 위한 문서입니다. 단순히
`requires`/`ensures` 절만 추가하고 넘어가고 싶다면 [계약](./contracts.md)부터
시작하십시오.
:::

---

## 빠른 시작 {#quick-start}

정제 타입, 함수 계약, SMT가 증명하는 정리, 실행 가능한 `main`을 하나로 묶은 단일 Verum 모듈을 실행해 보십시오:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. 핵심 명제 {#1-the-core-thesis}

설계 목표는 프로그램의 계약, 구현, 그리고 증명 의무가 컴파일 과정을 거치면서도
서로 연결된 상태를 유지하는 언어입니다. 정제(refinement)는 허용 가능한 값을
표현하고, 정리(theorem) 선언은 형식적 주장을 표현하며, 검증 전략은 그러한
주장을 어떻게 조사할지 선택합니다.

이 연결에는 여러 독립적인 의무가 따릅니다. 원시 문장을 충실하게 번역하는 일,
유효한 유도를 얻는 일, 그 가정을 검사하는 일, 그리고 컴파일 도중 런타임
동작을 보존하는 일입니다. AST나 의무 해시를 공유하는 것은 이러한 의무를
추적하는 데 도움이 되지만, 그 모든 것을 증명해 주지는 않습니다.

Verum은 이 작업을 위해 최소 증명 항 검사기, 솔버 통합, 프레임워크 인용 목록,
비교 검사기, 컴파일러 증명(attestation) 기록이라는 구체적 메커니즘을
제공합니다. 이들의 증거는 서로 혼동되지 않고 조합될 수 있어야 합니다.
[지식 시스템 프로필](./knowledge-systems.md)은 Noesis 및 기타 이론 관리
시스템을 위해 이 규율을 명시적으로 다룹니다.

---

## 2. 2계층 디스패치 모델 {#2-the-two-layer-dispatch-model}

모든 증명 의무는 **서로 독립적인 두 계층**을 거쳐 흐릅니다. 첫 번째 계층은
*어떤 종류의 보장을 원하는지*를 고르고, 두 번째 계층은 *어떤 엔진이 이를
제공할지*를 고릅니다. 이 두 계층을 혼동하는 것은 잘못된 버그 리포트의 가장
흔한 원인입니다. "내 증명이 느리다"거나 "내 증명이 실행되지 않는다"는 문제의
대부분은 의도와 엔진 사이의 불일치에서 비롯됩니다.

### 계층 1 — `VerificationLevel` {#layer-1-verificationlevel}

`verum_verification::level`에 정의된 3값 열거형입니다.

| 수준      | 의도                                                  | 파이프라인 효과                                                                 |
|-----------|-------------------------------------------------------|---------------------------------------------------------------------------------|
| `Runtime` | 실행 시 검사; 증명 불필요.                            | 정제 검사를 바이트코드 가드로 컴파일합니다. SMT 호출 없음.                      |
| `Static`  | 컴파일 타임에 증명; 증명 실패 시 빌드 실패.           | SMT를 호출하고 진단 파이프라인을 통해 실패를 보고합니다.                        |
| `Proof`   | 컴파일 타임에 증명하고 인증서도 방출.                 | SMT 또는 전술 증명을 호출합니다. 닫힌 네이티브 증명 항(`.vproof` / `verum-native/1`)은 커널이 검사하며, 불투명한 SMT 솔버 추적은 `replay_smt_cert`가 `KernelError::UnsupportedSmtCertificate`로 거부합니다. |

수준 선택은 선언 단위, 파일 단위 또는 프로젝트 단위로 이루어집니다.
컴파일러는 정제가 있는 코드에는 기본적으로 `Static`을, 그 외에는 `Runtime`을
사용합니다. 재정의는 `verum.toml`(프로젝트), `@verify(<strategy>)`(선언), 또는 `--mode`(CLI)에서 지정합니다.

### 계층 2 — `VerifyStrategy` {#layer-2-verifystrategy}

`verum_smt::verify_strategy`에 정의된 13가지 전략 열거형이며, 단조 사다리를
따라 정렬되어 있습니다(`Synthesize`는 직교).

| 전략              | 운영 의미                                                                                        |
|-------------------|--------------------------------------------------------------------------------------------------|
| `Runtime`         | 런타임 단언 방출; 컴파일 타임 솔버 해소 없음.                                                    |
| `Static`          | 보수적 정적 분석(CBGR(권한 기반 세대 참조), 데이터플로우, 상수 폴딩, 범위 단순화); SMT 없음.  |
| `Fast`            | 짧은 유계 타임아웃(기본 100 ms)을 사용하는 단일 솔버 SMT.                                        |
| `ComplexityTyped` | 다항 시간 계층에 대한 유계 산술 검증.                                                            |
| `Formal`          | 균형 잡힌 기본 타임아웃(기본 5초)을 사용하는 포트폴리오 SMT.                                     |
| `Proof`           | 커널이 재검사하는 명시적 `proof { … }` 전술 블록(귀납법 지원).                                   |
| `Thorough`        | `Formal` + 필수 `decreases`, `invariant`, `frame` 절.                                            |
| `Reliable`        | `Thorough` + `unsat` 합의를 요구하는 이중 솔버 교차 검증.                                        |
| `Certified`       | `Reliable` + 교차 검증 및 커널 검사(네이티브 증명 항은 `.vproof` / `verum-native/1`을 사용하며, `verum export`는 `typed-ir`과 `owl2-fs`를 지원하고 외부 증명 보조기 형식은 종료 코드 `106`으로 거부합니다). |
| `CoherentStatic`  | 기호적 행위-일관성(action-coherence) 주장과 결합된 인증된 분절(articulation) 검사.               |
| `CoherentRuntime` | 런타임 일관성 모니터와 결합된 인증된 분절 검사.                                                  |
| `Coherent`        | 컴파일 타임 양방향 분절 및 행위-일관성 검증.                                                     |
| `Synthesize`      | `ensures` 명세로부터 역탐색 / SyGuS 합성(사다리에 직교).                                         |

### `VerificationLevel`로의 투영 {#projection-to-verificationlevel}

거친 파이프라인 계층(`VerificationLevel::from_annotation`)에서는 `runtime`이
`Runtime`에, `static`이 `Static`에 매핑되며, 모든 증명 및 SMT 전략(`fast`,
`complexity_typed`, `formal`, `proof`, `thorough`, `reliable`, `certified`,
`coherent_static`, `coherent_runtime`, `coherent`, `synthesize`)은 `Proof`로
투영됩니다. 반면 세밀한 라우팅과 타임아웃/교차 검증 정책은 `VerifyStrategy`가
디스패치합니다. 다운스트림 타입 변환기(`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`)와
CLI `--mode` / `--ladder` / `--coord` 플래그는 알 수 없는 전략 이름을
조용히 무시하지 않고 거부합니다(표면 파서와 원시 `Manifest::validate()`는
임의의 어트리뷰트/문자열 형식을 허용합니다).

---

## 3. 종단 간 검증 파이프라인 {#3-the-verification-pipeline-end-to-end}

컴파일러 대면 SMT 경로는 아래 단계에 따라 IR 의무를 구성합니다. 이는 최소
`.vproof` 소스 브리지와는 별개입니다. 공통 목표 데이터 타입이 존재한다고
해서 모든 소스 형식이 충실하게 번역되는 것은 아닙니다.
[소스-목표 경계](./knowledge-systems.md#source-to-goal-boundary)를 참조하십시오.

```mermaid
flowchart LR
    A["타입 지정 AST"] --> B["의무 생성"]
    B --> C["번역"]
    C --> D["전략 디스패치"]
    D --> E["풀이 / 증명"]
    E --> F["증거 검사<br/>선택된 경로"]
    F --> G["인증서"]
    B -.-> H["가설<br/>공리<br/>보조정리"]
    H -.-> C
    D -.-> I["캐시"]
    I -.-> D
```

### 3.1 의무 생성 {#3-1-obligation-generation}

`verum_types`의 타입 지정 AST 패스는 각 선언을 검사하면서 **IR 수준 증명
의무**를 방출합니다. 출처는 다음과 같습니다.

- **정제 타입.** 모든 `Int { p }`, `List<T> { p }` 또는 이름 붙은 정제 별칭은
  각 바인딩 위치에서 의무로 하강합니다. `p`는 모든 입력, 모든 대입, 모든
  반환 지점에서 성립해야 합니다.
- **함수 계약.** `requires p`는 본문 진입 시점의 가설이 되고, `ensures q`는
  본문 종료 시점의 목표가 됩니다. 한정된 절(`forall i in 0..len(xs)`)은
  전칭 한정 공식으로 확장됩니다.
- **루프 명세.** `invariant p`는 루프 본문의 모든 진입과 종료에서 성립해야 하며,
  `decreases m`은 매 반복마다 감소해야 합니다(정초성(well-foundedness) 검사).
- **정리 선언.** IR 경로는 명시된 명제와 그 전제를 의무로 표현합니다. 이것이
  최소 소스 브리지에서의 지원을 의미하지는 않습니다. `from_theorem_decl`은
  형식 목표를 변경하는 대신 제네릭/값 매개변수와 `requires` 절을 거부합니다.
- **대수적 데이터 타입 인코딩.** 0항 및 배리언트 타입은 구조적 공리(서로소성,
  완전성)를 방출합니다 — [ADT 인코딩](./adt-encoding.md)을 참조하십시오.

각 의무는 **소스 스팬(source span)**, **출처(provenance)**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`), 그리고
**가설 컨텍스트**를 다음 단계로 전달합니다. 실제 스팬 없이 방출되는 의무는
없으므로 진단은 항상 사용자가 작성한 위치를 가리킵니다.

### 3.2 번역 {#3-2-translation}

`verum_smt::translate` 모듈은 IR 의무를 SMT-LIB 공식으로 변환합니다. 주요
책임은 다음과 같습니다.

- **이론 선택.** Int / Real / Bool / Bitvector / Array / String / Sequence —
  각 항은 네이티브 SMT 정렬(sort)을 선택합니다.
- **미해석 기호(Uninterpreted symbols).** 반영(reflection) 자격을 갖추지 못한
  사용자 정의 함수는 미해석 함수 기호가 됩니다. 인자의 형태는 보존되지만 본문은
  솔버에게 숨겨집니다.
- **정제 반영.** 본문이 번역 가능한 단편 내에 있는 순수 단일 표현식 매개변수화
  함수는 기호를 제약하는 정의 공리를 얻으므로 솔버가 그 동작을 추론할 수
  있습니다. [정제 반영](./refinement-reflection.md)을 참조하십시오.
- **배리언트 인코딩.** ADT는 [ADT 인코딩](./adt-encoding.md)에 설명된
  서로소성/완전성 스킴을 사용합니다. 번역기는 타입별 배리언트 태그 레지스트리를
  유지하여 `x is Cons(_, _)` 같은 패턴이 건전한 공리가 되도록 합니다.
- **한정자 트리거 선택.** `forall` / `exists` 절은
  `verum_smt::translate::PatternExtractor`가 항 형태에서 자동으로
  추출하고 `W502` / `W503` / `W504` 진단에 대해 구조적으로 검증한
  트리거를 얻습니다(트리거는 자동으로 추론되며 수동 트리거 어트리뷰트는
  없습니다).
- **대기 공리 채널(Pending-axiom channel).** 연결(concat)에 대한 길이 가법성,
  빈 컬렉션에 대한 항등원, 배열 통과 읽기(`arr.update(i, v).at(i) == v`) 및
  유사한 일반 대수 법칙들은 의무가 이를 참조할 때만 지연(lazy) 방출됩니다.

### 3.3 전략 디스패치 {#3-3-strategy-dispatch}

`verum_smt::capability_router`의 역량 라우터는 SMT 공식을 **접촉하는 이론과
한정자 패턴**에 따라 분류한 다음, `VerifyStrategy`를 참조하여 백엔드를
선택합니다.

```text
분류                    → 기본 어댑터          → 폴백
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

전체 표는 [SMT 라우팅](./smt-routing.md)을 참조하십시오. 라우터는 **사용자에게
투명합니다** — 사용자는 솔버가 아니라 전략을 요청합니다. 솔버 백엔드를
교체하거나 확장하더라도 사용자 코드를 변경할 필요가 없습니다.

### 3.4 풀이 / 증명 {#3-4-solve-prove}

각 전략은 구체적인 솔버 호출로 변환됩니다.

- `Static` / `Formal`: 타임아웃이 있는 단일 `(check-sat)` 호출.
- `Thorough`: **포트폴리오 경쟁** — 여러 솔버 워커를 병렬로 실행하여 가장
  먼저 `unsat`을 반환하는 쪽이 승리하며, 불일치 시 결과는 `Split`으로
  기록되고 에스컬레이션됩니다.
- `Certified`: 교차 검증된 포트폴리오 검증 + 지원되는 증명 의무에 대한
  커널 형성(formation) 검사.
- `Synthesize`: `ensures` 절로부터 SyGuS 스타일 함수 합성; 후보 본문과 그
  정확성 인증서를 반환합니다.

모든 호출은 텔레메트리(이론 분류, 백엔드, 결과, 소요 시간)를 세션 통계
캐시에 기록합니다. `verum smt-stats`를 참조하십시오.

### 3.5 커널 검사 및 SMT 인증서 {#3-5-kernel-checking-and-smt-certificates}

서로 다른 두 가지 검증 아티팩트 경로가 존재합니다.

- 닫힌 `.vproof` 인증서(또는 이식 가능한 `verum-native/1` 판단)는
  최소 Π/Σ/항등 타입 검사기를 위한 명시적 증명 항과 주장된 타입을
  담고 있습니다. `verum check-proof`가 `verum_kernel` 내부에서 직접
  해당 판단을 재검사합니다.
- `SmtCertificate`는 불투명한 솔버 추적(trace), 백엔드 이름, 규칙 태그 및
  의무 해시를 담고 있습니다. `replay_smt_cert`는 스키마 버전, 알려진 백엔드,
  비어 있지 않은 추적, 규칙 태그 및 의무 해시를 검증한 다음
  `Err(KernelError.UnsupportedSmtCertificate)`를 반환합니다 — SMT
  인증서는 커널 유도로 **신뢰되거나 리플레이되지 않습니다**.
  `replay_smt_cert_with_obligation` 래퍼는 `replay_smt_cert`에 위임하기
  전에 인증서의 의무 해시가 호출자의 기대 해시와 일치하는지 추가로
  검증합니다.

해시 연결은 이름 붙은 의무들 사이에서 아티팩트가 뒤바뀌는 것을 방지하지만,
솔버 트레이스의 건전성을 증명해 주지는 않습니다. SMT로 해소된 의무에서는
솔버 추론 단계가 `verum_kernel`에서 독립적으로 재구성 및 검사되지 않으므로
솔버와 번역 계층에 대한 신뢰가 남아 있습니다. 전략 이름이 `Certified`이거나
감사가 성공했다고 해서 불투명한 SMT 결과가 최소 증명 항 유도로 바뀌는 것은
아닙니다.

구현된 검사는 [커널 신뢰 경계](../architecture/trusted-kernel.md)에서,
별도의 최소 계산은 [증명 항 규칙](./trusted-kernel.md)에서 확인하십시오.

---

## 4. 스택 내 각 기능의 위치 {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User["사용자 코드<br/>계약 + 증명"] --> Types["verum_types<br/>의무 방출"]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router["capability_router<br/>이론 분류"]
    Router --> Adapter1["primary adapter"]
    Router --> Adapter2["fallback adapter"]
    Router --> Portfolio["포트폴리오 경쟁"]
    Adapter1 --> Certificate["SmtCertificate"]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>엔벨로프 검증 후 Err(UnsupportedSmtCertificate) 반환"]

    TacticDSL["전술 DSL<br/>verum_smt::proof_search"] --> NativeProof["네이티브 증명 항<br/>verum_kernel::verify_full"]
    NativeProof --> Module["검사된 판단"]
    Logic["순수 술어<br/>정제 반영"] --> Translate
    Framework["프레임워크 공리"] --> Registry["확장 CoreTerm 레지스트리"]
    Cubical["큐비컬/HoTT 항"] --> Registry
```

- **정제 타입 및 반영된 술어** → 번역기에서 공리로 인코딩됨; 커널에는 보이지
  않음(핵심 항이 아니라 미해석 기호를 제약함).
- **`theorem`/`lemma` 선언** → 정교화 및 의무 생성. 지원되는 네이티브
  증명 항은 형식적으로 주장된 타입에 대해 검사되며, 미지원 내보내기와
  소스-목표 대응 관계는 명시적으로 유지됩니다. 최소 AST 변환기는 매개변수화되었거나
  전제를 갖는 정리, 함수 계약, 정제 타입을 거부합니다. 명시적 형식 목표와
  컴파일러의 SMT 의무는 서로 다른 인터페이스로 유지됩니다.
- **`@framework(id, "citation")`** → 확장 레지스트리에서의 프레임워크 출처
  표시. 프레임워크 감사는 이러한 선언들을 나열할 뿐, 실행 또는 번역 신뢰
  경계의 모든 구성 요소를 나열하는 것은 아닙니다.
- **큐비컬 / HoTT** → 확장 `CoreTerm` 인프라의 생성자와 검사 규칙. 이들은
  최소 `.vproof` 계산의 외부에 있으며, 코드 생성 보존은 별도의 의무입니다.
- **SMT 인증서** → `SmtCertificate` 엔벨로프는 `replay_smt_cert`에 의해
  스키마, 백엔드, 규칙 태그 및 의무 해시 무결성이 검증된 뒤, 검사되지 않은
  솔버 추적을 커널에 허용하지 않고
  `Err(KernelError.UnsupportedSmtCertificate)`를 반환합니다.

---

## 5. 의무의 종류, 증명의 종류 {#5-kinds-of-obligation-kinds-of-proof}

모든 보장이 같은 모습을 띠는 것은 아닙니다. Verum은 **네 가지 구별되는 의무
계열**을 지원하며, 각각 고유한 자연스러운 증명 기법을 가집니다.

### 5.1 1차 명제 논리 {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. 순수 불리언 / LIA / 산술입니다.
모든 솔버가 이를 처리하며, 보통 1밀리초 미만으로 완료됩니다.

### 5.2 정제 + 반영 {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. 술어가 사용자 함수(예: `len`)를
참조합니다. 함수가 반영되면 솔버가 기호적으로 추론하고, 그렇지 않으면 불투명한
미해석 함수(UF)가 됩니다.

### 5.3 귀납적 / 구조적 {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. `xs`에 대한 귀납법이
필요합니다. Verum은 세 가지 메커니즘을 제공합니다.
- `proof by induction(xs)` — 전술이 경우(case)와 기저(base)를 생성합니다.
- 반영된 술어로부터의 한정자 공리 — 솔버의 한정자 처리가 협조적인 단순 법칙에
  동작합니다. 정제 반영은 비재귀적이므로 자기 호출 술어는 공리가 되지 않습니다.
- 솔버가 직접 닫지 못하는 경우를 위한 수동 구조화 증명(`have` 체인 + `ind` 전술).

### 5.4 등식적 / 큐비컬 {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. HoTT 경로,
단가성(univalence), Glue 타입입니다. SMT로는 해소되지 않으며, 커널이 네이티브
규칙(`Refl`, `HComp`, `Transp`, `Glue`)을 가집니다.
[큐비컬 및 HoTT](./cubical-hott.md)를 참조하십시오.

### 5.5 프레임워크 공리 조건부 {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`.
이 공리는 검사되지 않으며, 인용과 함께 **명시적으로 신뢰**됩니다.
`verum audit`은 의존성 원뿔(dependency cone) 내의 모든 프레임워크 공리를
나열하므로, 신뢰 경계를 열거하고 감사할 수 있습니다.

---

## 6. 전술 DSL {#6-the-tactic-dsl}

`proof { … }` 블록은 커널 항을 점진적으로 생성하는 작은 프로그램입니다.
`grammar/verum.ebnf` 및 `verum_fast_parser`가 인식하는 내장 전술 형태는
다음과 같습니다(전체 레퍼런스는 [증명](./proofs.md) 참조).

**결정 절차**: `auto`, `smt`, `omega`, `ring`, `field`, `simp`, `blast`,
`trivial`, `contradiction`, `unfold`, `exact`.

**구조적 전술**: `assumption`, `intro` / `intros`, `split`, `left`, `right`,
`exists`, `witness`, `cases`, `induction`.

**큐비컬 / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check`(반사성(reflexivity)을 위한 `refl` 포함).

**조합기**: `try` / `try ... else`, `first`, `repeat`, `all_goals`, `focus`,
`fail`, `;`, `|`.

**비계(Scaffolding)**: `have`, `show`, `suffices`, `let`, `obtain`, `calc`,
`apply`, `rewrite`(증명 전술에서는 `using` 수정자가 거부됩니다).

**탈출구(Escape hatches)**: `admit`(목표 가정, 인증서에 표시됨), `sorry`
(목표 가정). 허용된(admitted) 의무와 신뢰된 프레임워크 의존성을 나열하려면
`verum audit --proof-honesty` 및 `verum audit --framework-axioms`를
사용하십시오.

전술 DSL은 확장 가능합니다 — 커스텀 전술은 `tactic` 키워드(`tactic
name(...) { ... }`)로 선언하고 대수적 콤비네이터를 통해 내장 전술 및
라이브러리 전술을 합성하며, 생성된 증명 항이 재검사되므로 신뢰 커널 밖에
위치합니다. 사용자 정의 전술 작성법은 [전술 DSL](./tactic-dsl.md)을
참조하십시오.

---

## 7. 프레임워크 공리 계층화 {#7-framework-axiom-stratification}

실제 정리는 외부 수학 프레임워크에 의존합니다. 양자장론 증명은 측도론에
기초하고, 통계적 증명은 콜모고로프 공리에 기초하며, 범주론 결과는 Lurie의
HTT를 인용할 수 있습니다. Verum은 이러한 의존성을 **명시적이고 열거
가능하게** 만듭니다.

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

`verum audit --framework-axioms`를 실행하면 모듈의 공개 API에서 도달
가능한 모든 프레임워크 공리를 인용과 함께 나열합니다. `--format json` 출력은
CI 강제 적용(예: "새 프레임워크 의존성을 추가하는 PR 금지")을 위해 기계가
파싱할 수 있습니다.

표준 라이브러리에는 `core/math/frameworks/` 아래에 `lurie_htt`,
`schreiber_dcct`, `connes_reconstruction`, `petz_classification`,
`arnold_catastrophe`, `baez_dolan`, `owl2_fs`, `diakrisis`,
`diakrisis_acts`, `diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic`, `msfs` 등을 포함한
프레임워크 공리 모듈들이 기본 제공됩니다. 전체 목록과 새 공리 작성
방법은 [프레임워크 공리](./framework-axioms.md)를 참조하십시오.

---

## 8. 점진적 마이그레이션 전략 {#8-gradual-migration-strategy}

현실적인 프로젝트는 처음부터 완전히 검증된 상태로 시작하지 않습니다.
Verum의 기울기를 따라 단계적으로 올라갈 수 있습니다.

1. **프로토타입** — 애노테이션 없음. 모든 것이 `Runtime` 수준이며, `check`와
   `run`은 SMT 호출 없이 동작합니다.
2. **정제 추가** — 핵심 매개변수에 `Int { > 0 }`을 추가합니다. 기본값이
   `Formal` 전략을 사용하는 `Static` 수준으로 승격되며, 실패하는 증명은
   빌드 오류로 나타납니다. 개별 선언에 `@verify(runtime)`을 표시하면
   반복 개발 중 실패를 보류할 수 있습니다.
3. **계약 추가** — 함수 시그니처에 `requires` / `ensures`를 추가합니다.
   증명 의무가 확장되며, 순수 단일 표현식 보조 술어는 자동으로 반영됩니다.
   반영은 비용이 저렴합니다.
4. **정리 작성** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`. 이제 단순한
   애노테이션이 아니라 증명을 작성하는 단계입니다.
5. **인증** — 교차 검증된 검사 및 커널 형성 검증이 필요한 정리와 함수에
   `@verify(certified)`를 붙입니다.
6. **리플레이 및 감사** — `verum check-proof <file.vproof>`로 신뢰 커널을
   통해 네이티브 인증서를 재검증하고, 외부 증명기에서 지원되는 스키마 검사를
   위해 `verum audit --external-prover-replay`를 실행합니다. 참고로
   `verum export`는 `typed-ir`과 `owl2-fs`를 지원하며, 외부 증명 보조기
   형식(`lean`, `coq`, `agda`, `dedukti`, `metamath`)은 파일을 작성하기 전에
   종료 코드 `106`으로 거부합니다.

전체 명령어 집합은 [CLI 워크플로](./cli-workflow.md)를, 대규모 코퍼스가
Verum 위에서 어떻게 구조화되는지는 [증명 코퍼스](./proof-corpora.md)를
참조하십시오.

---

## 9. 검증이 수행하지 않는 것 {#9-what-verification-does-not-do}

정직함은 설계의 일부입니다. 컴파일러는 다음을 **수행하지 않습니다**.

- **모든 버그 제거.** 검증은 *사용자가 작성한 속성*만 증명합니다. 명세
  자체의 정확성은 시스템 범위 밖입니다.
- **SMT 의무에 대해 TCB에서 솔버 제거.** `Fast`, `Formal`, `Thorough`,
  `Reliable` 및 `Certified`는 `replay_smt_cert`가 불투명한 솔버 추적을
  커널 유도로 수락하지 않고 `Err(KernelError.UnsupportedSmtCertificate)`를
  반환하므로 SMT로 해소된 의무에 대해 SMT 솔버와 번역 계층에 의존합니다.
  독립적인 커널 검사는 닫힌 네이티브 증명 항(`.vproof` / `verum-native/1`)에
  적용됩니다.
- **비유계 동시적 비결정성 처리.** 비동기 추론은 순차적(happens-before +
  정초 스케줄링)입니다. 임의의 선점(preemption)은 일급 검증 대상이
  아닙니다. 교착 상태 부재를 위해 잠금 획득 순서를 검사하려면
  `@lock_level(level: N)` 및 `@lock_order`를 사용하십시오.
- **테스트 대체.** 증명은 추상 기계를 다루고, 테스트는 구체적 기계(부동소수점
  정밀도, OS 특이사항, ABI 경계)를 다룹니다. 둘 다 실행하십시오.
- **검토 대체.** `@framework` 공리는 그 인용만큼만 신뢰할 수 있습니다.
  인용이 잘못되면 증명도 공허합니다. 프레임워크 공리는 반드시 유지관리자가
  검토해야 합니다.

---

## 10. 읽기 순서 {#10-reading-sequence}

Verum 검증을 처음 접하며 전체 그림을 파악하고 싶다면 다음 순서대로 하위
절들을 읽으십시오.

1. [계약](./contracts.md) — 애노테이션 언어.
2. [정제 반영](./refinement-reflection.md) — 정제 타입이 사용자 정의 논리로
   확장되는 방식.
3. [ADT 인코딩](./adt-encoding.md) — 합 타입이 공리화되는 방식.
4. [SMT 라우팅](./smt-routing.md) — 의무가 솔버에 도달하는 방식.
5. [솔버 튜닝](./solver-tuning.md) — 솔버 하위 시스템이 노출하는 모든 설정
   노브와 일반적인 워크플로(지연 시간 민감, CI, 디버깅, 연구)를 위한
   복사-붙여넣기 레시피.
6. [증명](./proofs.md) — 전술 DSL.
7. [전술 DSL](./tactic-dsl.md) — 사용자 정의 전술 작성.
8. [신뢰 커널](./trusted-kernel.md) — LCF 코어.
9. [반례](./counterexamples.md) — 증명 실패 시 솔버가 반환하는 내용.
10. [증명 내보내기](./proof-export.md) — 엔벨로프 형식, 도구 간 가져오기.
11. [큐비컬 및 HoTT](./cubical-hott.md) — SMT를 넘어선 등식 추론.
12. [프레임워크 공리](./framework-axioms.md) — 계층화된 신뢰.
13. [점진적 검증](./gradual-verification.md) — 전략 스펙트럼(전체 레퍼런스).
14. [CLI 워크플로](./cli-workflow.md) — 종단 간 명령어 사용법.
15. [증명 코퍼스](./proof-corpora.md) — 대규모 증명 코퍼스가 Verum 위에서
    구조화되는 방식.
16. [증명 정직성 감사](./proof-honesty.md) — 증명 본문 분류, 소스 진단,
    `verum audit --proof-honesty`의 JSON 출력.
17. [좌표 일관성 + 프레임워크 건전성 감사](./coord-consistency-audit.md) —
    커널 타임 건전성 검사와 감사 타임 건전성 검사를 연결하는
    `verum audit --coord-consistency`(인용된 좌표들의 상한 게이트) 및
    `verum audit --framework-soundness`(코퍼스 측 K-FwAx 분류기).
18. [운영 일관성](./coherence.md) — `core/verify/coherence.vr`:
    `CoherenceCert` 운반체 프로토콜, 3방향 `CoherenceVerdict` 합 타입,
    구체적 `IdentityCoherenceCert` 인스턴스, 그리고 `coherent_static` /
    `coherent_runtime` / `coherent` `VerifyStrategy` 단계(ν = ω·2+3 / ω·2+4 / ω·2+5).

10분밖에 시간이 없다면 [점진적 검증](./gradual-verification.md)과
[신뢰 커널](./trusted-kernel.md)을 읽으십시오. 두 문서만으로도 설계의
80%를 다룹니다.

---

## 11. 다중 커널 규율 {#11-the-multi-kernel-discipline}

Verum은 직접 증명 항 검사를 평가에 의한 정규화(Normalisation-by-Evaluation,
NbE) 구현과 비교합니다. 두 구현은 동일한 인증서 언어를 소비하며 구문 및
우주 수준(universe-level) 표현을 공유합니다. 세 번째 레지스트리 슬롯인
`KernelV0Kernel`은 부트스트랩 매니페스트 정책을 검사하기 전에 직접 검사기를
호출하며, 독립적인 세 번째 항 검사 알고리즘은 아닙니다.

프로세스 내 차등 감사(differential audit), 변이 감사(mutation audit), Lean
참조 검사기 감사는 상호 보완적인 실패 모드를 점검합니다. 긍정 대조군은
지원되는 사례를 확립하고, 거부 대조군과 항상 수락(always-accept) 테스트
더블은 실패가 관측 가능함을 확인합니다. 이러한 입력들에 대한 일치는 회귀
증거이지, 일반적인 건전성 증명이나 고유 기술에 대한 주장이 아닙니다.

메커니즘은 [차등 검증](./two-kernel-architecture.md)에서, 별도의 결과를
기록하는 방법은 [Noesis 프로필](./knowledge-systems.md)에서 확인하십시오.

---

## 12. 커널 너머 — 메타 건전성 계층 {#12-beyond-the-kernel-meta-soundness-layers}

추가 모듈은 반영(reflection), 이론 의존성, 분리 논리(separation logic) 및
컴파일러 보존 의무를 설명합니다. 이들의 기여는 구현된 수준에 맞추어 읽어야
합니다.

- **반영 및 기초 목록**은 선언된 메타이론 요구사항을 기록합니다. 우주 승격이나
  요구사항 레이블에 대한 집합 포함 검사가 이론 자체의 일관성 증명은
  아닙니다.
- **분리 추론**은 명시적 힙 단언과 브리지 충실도(bridge-fidelity) 분류를
  갖습니다. 선택된 브리지를 통한 보존은 주장의 일부이지, 그 이름에서
  자동으로 도출되는 귀결이 아닙니다.
- **코드 생성 증명(attestation)**은 제안된 시뮬레이션 불변식과 그 증거
  상태를 기록합니다. 인용된 컴파일러 정리가 Verum의 하강(lowering) 패스를
  자동으로 검증해 주지는 않습니다.
- **`kernel_v0` 코퍼스**는 부트스트랩 판단과 매니페스트를 설명합니다.
  레지스트리의 Rust 래퍼가 이 선언들을 검사하며, 자체 호스팅(self-hosted)
  Verum 검사기를 실행하는 것은 아닙니다.

이러한 표면은 기초에서 프로그램과 운영 동작에 이르는 조사 가능한 의존성이라는
야심 찬 목표를 지원합니다. 추가되는 각 메커니즘은 후속 결과가 이에 의존하기
전에 자체적인 실행 가능 계약과 증거를 갖추어야 합니다.

---

## 13. 전체 감사 게이트 카탈로그 {#13-the-full-audit-gate-catalog}

모든 검증 주장은 기계적으로 조사 가능합니다. `verum audit`은 여덟 개
검사 밴드와 `--bundle` 집계기에 걸친 **51개의 개별 감사 게이트**(총 52개
게이트 플래그) 및 일곱 개의 명령별 출력/선택 수정자(`--backend`,
`--details`, `--direct-only`, `--docker`(`--cross-format-roundtrip`용
컨테이너 백엔드 수정자), `--format`, `--no-coord`(기본 `verum audit`
실행 시 기본 활성화되는 정리별 좌표 감사를 건너뜀), `--strict`)를
노출합니다.

**커널 건전성 밴드**(12개 게이트): `--kernel-rules` · `--kernel-recheck` ·
`--kernel-soundness` · `--external-prover-replay` ·
`--differential-lean-checker` · `--kernel-v0-roster` ·
`--kernel-intrinsics` · `--kernel-discharged-axioms` ·
`--differential-kernel` · `--differential-kernel-fuzz` ·
`--reflection-tower` · `--codegen-attestation`.

**ATS-V 밴드**(6개 게이트): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` · `--yoneda`.

**프레임워크 + 인용 밴드**(10개 게이트): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**위생 + 일관성 밴드**(7개 게이트): `--hygiene` · `--hygiene-strict` ·
`--coord` · `--coord-consistency` · `--coherent` · `--epsilon` ·
`--proof-honesty`.

**교차 형식 + 내보내기 밴드**(3개 게이트): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**기계화 + 커버리지 밴드**(6개 게이트): `--htt-roadmap` · `--ar-roadmap` ·
`--manifest-coverage` · `--mls-coverage` · `--verify-ladder` ·
`--ladder-monotonicity`.

**도구 밴드**(2개 게이트): `--proof-term-library` · `--signatures`.

**사전 컴파일된 표준 라이브러리 + 레지스트리 밴드**(5개 게이트):
`--stdlib-layers`(내장 아카이브에 대한 계층 분류) · `--proof-archive`
(아카이브의 `theorems` 테이블을 디코딩하고 각각을 재해석) ·
`--cross-format-roundtrip`(모든 `theorem` / `lemma` / `corollary`에
대한 정리별 왕복 검증) · `--trust-extension-report`(규칙별 증명됨/허용됨
스냅샷) · `--attribute-registry`(컴파일러가 아는 모든 애트리뷰트를 대상 및
항수(arity)와 함께 내보냄).

**집계기(Aggregator)**: `--bundle`은 구성된 감사 게이트를 실행하고 새 실행 ID
및 실행 파일 해시와 함께 현재 실행 영수증을 `target/audit-reports/bundle.json`에
게시합니다. `checks_passed`는 실행 상태를 기록하며, `l4_load_bearing`은
false입니다. 번들은 이전의 게이트별 보고서를 증거로 불러오지 않으며 모든
정리나 검증 계층을 인증하지도 않습니다. 정확한 실행의 인증서 승인을 위해서는
[네이티브 증명 리플레이](../tooling/native-proof-replay.md)를 사용하십시오.

술어 수준 형식화는 [건전성 게이트](./soundness-gates.md)를, 밴드별 세부
정보와 JSON 스키마는 [ATS-V → 감사 프로토콜](../architecture-types/audit-protocol.md)을
참조하십시오.

---

## 기능 목록 {#feature-inventory}

이 섹션 전반에 걸친 검증 구성 요소 요약입니다.

**검증 코어**

- **2계층 디스패치** — 기계 검사된 정책 테이블(`evaluate_attempt`)을 갖춘
  `VerificationLevel` × `VerifyStrategy`. 점진적 사다리 상의 13가지 전략.
- **정제 타입 + 반영** — 레코드 필드 및 프로토콜 메서드에 대한 투영을 포함하여
  솔버 공리로 승격된 순수 사용자 술어.
- **ADT 인코딩** — 캐시된 정렬 재사용을 갖춘 배리언트별 네이티브 SMT
  데이터 타입.
- **큐비컬 / HoTT 기본 요소** — 하위 항 검증을 갖춘 일급 커널 규칙으로서의
  `PathTy`, `HComp`, `Transp`, `Glue`.
- **전술 DSL** — 블록 형식 조합기, Quote/Unquote/GoalIntro 메타 프로그래밍,
  cog 수준 전술 패키지 레지스트리(Project &gt; ImportedCog &gt; Stdlib 섀도잉),
  표준 라이브러리 전술 모듈.
- **반례 생명주기** — 추출 → 구문적 최소화(순수, 항상 활성) → 의미적
  최소화(델타 디버깅, Thorough/Certified) → 수정 제안.
- **트리거 진단** — 모든 한정자 트리거에 대한 W502 / W503 / W504 구조 검증.

**신뢰 경계**

- **최소 인증서 검사기** — 닫힌 Π/Σ/항등 타입 항; 그 권한은 확장
  `CoreTerm` 메커니즘과 분리됨.
- **NbE 비교** — 공유 구문 및 우주 수준 도우미를 사용하는 대안 알고리즘.
- **SMT 인증서 엔벨로프** — `replay_smt_cert`는 `Err(KernelError.UnsupportedSmtCertificate)`를
  반환하기 전에 엔벨로프 스키마, 백엔드, 규칙 태그 및 의무 해시를 검증합니다.
  솔버 추적은 커널 증명 유도로 리플레이되거나 신뢰되지 않습니다.
- **기초 및 반영 목록** — 일관성 증명과는 구별되는 선언된 요구사항 및
  정책 검사.
- **분리 논리 및 컴파일러 증명** — 개별 증거 상태를 갖춘 명시적 브리지 및
  보존 의무.
- **`kernel_v0` 부트스트랩 코퍼스** — Verum 측 규칙 설명 및 직접 검사기를
  감싸는 매니페스트 기반 래퍼.

**출력**

- **내보내기 (`verum export`)** — `typed-ir`(단일 파일 버전 관리 타입 지정 AST)과
  `owl2-fs`(OWL 2 온톨로지)를 지원하며, 외부 증명 보조기 형식(`lean`, `coq`,
  `agda`, `dedukti`, `metamath`)은 어떠한 출력도 작성하기 전에 종료 코드
  `106`으로 거부합니다. [증명 내보내기](./proof-export.md) 참조.
- **프로그램 추출** — `@extract` / `@extract_witness` / `@extract_contract`
  및 네이티브 바인딩 래퍼용 `realize="<fn>"` 지시자를 통한 구성적
  증명의 실행 가능 코드(Verum / OCaml / Lean / Coq)로의 Curry-Howard 승격.

**관측 가능성**

- **의무 수준 프로파일링** — 의무별 타이밍을 포함한 `--profile-obligation`
  세부 내역.
- **솔버 진단 사이드 채널** — 모든 솔버 어댑터를 관통하는 `--dump-smt` /
  `--solver-protocol` / `--lsp-mode`.
- **`core.verify` 표준 라이브러리** — 컴파일러의 `VerificationLevel` /
  `ProofAttempt` / `VerificationOutcome` / `CoherenceCert` / 인증서 엔벨로프 타입을 반영하는
  사용자 대면 표면.
- **SmtCertificate 엔벨로프(스키마 v1)** — `schema_version` 게이트,
  `verum_version` + `created_at` + 자유 형식 `metadata`, 리플레이 시
  `UnsupportedSmtCertificate` 거부 이전에 수행되는 기계 검사 스키마 검증.
- **감사 게이트 카탈로그** — 8개 검사 밴드에 걸친 51개 개별 게이트와
  실행별 영수증(`l4_load_bearing: false`)을 기록하는 `--bundle` 집계기 및
  7개의 명령별 수정자.

## 참고 항목 {#see-also}

- [아키텍처 → 신뢰 커널](../architecture/trusted-kernel.md)
  (동일 커널에 대한 하드웨어/ABI 관점)
- [아키텍처 → SMT 통합](../architecture/smt-integration.md)
  (백엔드 교체를 위한 통합 지점)
- [언어 → 정제 타입](../language/refinement-types.md)
  (표면 문법)
- [도구 → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
