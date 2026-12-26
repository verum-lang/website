---
sidebar_position: 1
title: 언어 개요
description: "Verum 언어 표면의 전체 지도 — 어휘 구조, 타입, 메모리, 컨텍스트, 계산 속성, 메타프로그래밍 및 증명."
locale: "ko"
canonicalId: "language/overview"
canonicalSha256: "3a5cc3262e843e16"
slug: "/ko/docs/language/overview"
---

# 언어 참조 — 개요 {#language-reference-overview}

이 섹션은 Verum 언어 표면에 대한 **규범적 명세(normative description)**입니다.
이 섹션의 내용과 [문법 참조](/ko/docs/reference/grammar-ebnf)가 일치하지 않을 경우
문법 참조가 우선하며, 여기에 문서화된 모든 내용은 문법의 생성 규칙(production)에 대응합니다.

Verum이 처음이라면 먼저
**[멘탈 모델 및 로제타 스톤](/ko/docs/getting-started/mental-model)**을 읽어
핵심 패러다임 전환을 5분 만에 나란히 비교해 보거나, 실습 중심의
**[시작하기 → 둘러보기](/ko/docs/getting-started/tour)**를 진행해 보십시오.
특정 기능의 정확한 규칙이 필요할 때마다 언제든 이 페이지로 돌아오시기 바랍니다.

## 언어의 7개 동심 계층 {#the-seven-concentric-layers-of-the-language}

Verum의 구체 문법은 **7개**의 개념 계층(계층 0부터 계층 6까지)으로 쌓여 있습니다.
모든 계층은 서로 직교하며, 각 계층은 정밀한 종류의 의미를 추가합니다.

| 계층 | 이름 | 대표 구문 |
|------|------|-----------|
| **6** | 증명 DSL | `theorem`, `lemma`, `tactic`, `calc`, `forall`, `exists` |
| **5** | 메타 | `meta fn`, `quote { … }`, `@`-매크로, `@cfg`, 스플라이스 |
| **4** | 컨텍스트, 속성 및 역량 | `using [...]`, `provide`, `with [...]`, `throws(...)`, `pure fn`, `@verify` |
| **3** | 메모리 | 값 복사 기본값, `affine` / `linear`, `&T`, `&checked T`, `&unsafe T`, CBGR(권한 기반 세대 참조) |
| **2** | 타입 | 정제 타입, 의존 타입, 프로토콜, HKT, 제네릭 |
| **1** | 표현식 | 제어 흐름, 패턴 매칭, 클로저, 컴프리헨션 |
| **0** | 어휘 | 리터럴, 식별자, 연산자, 핵심 예약어 3개 |

```mermaid
flowchart BT
    L0["계층 0 — 어휘<br/><i>리터럴 · 식별자 · 핵심 예약어 3개</i>"]
    L1["계층 1 — 표현식<br/><i>제어 흐름 · 패턴 매칭 · 클로저</i>"]
    L2["계층 2 — 타입<br/><i>정제 타입 · 의존 타입 · 프로토콜 · HKT</i>"]
    L3["계층 3 — 메모리<br/><i>값 복사 기본값 · &T · &checked T · &unsafe T · CBGR</i>"]
    L4["계층 4 — 컨텍스트, 속성 및 역량<br/><i>using · provide · with · throws · pure · @verify</i>"]
    L5["계층 5 — 메타<br/><i>meta fn · quote · @-매크로 · @cfg</i>"]
    L6["계층 6 — 증명 DSL<br/><i>theorem · lemma · tactic · calc</i>"]
    L0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

어느 계층에서든 생산적인 Verum 코드를 작성할 수 있습니다. 계층 0–1만으로도
값 복사 기본값을 갖추고 첫날부터 차용 검사기(borrow checker)와 씨름할 필요가 없는
깔끔한 표현식 중심 시스템 언어를 사용할 수 있습니다. 더 강한 불변식이 필요하면 계층 2를,
제로 코스트 참조 제어와 `affine`/`linear` 리소스가 필요하면 계층 3을, 명시적인 런타임
의존성 주입(`using [...]`)과 역량 축소(`with [...]`)가 필요하면 계층 4를 추가하십시오.
계층 5–6은 선택 사항이므로 사용하는 기능에 대해서만 비용을 치르게 됩니다.

## 올바른 추상화 선택하기 {#choosing-the-right-abstraction}

| 요구 사항 | 구문 요소 | 문법 예시 |
|---|---|---|
| 이름 있는 데이터 필드 (구조체) | 레코드 타입 | `type User is { id: Int, name: Text };` |
| 닫힌 대안 집합 (열거형 / ADT) | 합 타입 | `type State is Idle \| Running(Int);` |
| 비용 없는 도메인별 구별 래퍼 | 뉴타입(Newtype) | `type UserId is (Int);` |
| 술어로 제약된 값 | 정제 타입 | `type Port is Int { self >= 1 && self <= 65535 };` |
| 암묵적으로 복제되거나 드롭될 수 없는 리소스 | `affine` / `linear` 타입 | `type affine FileHandle is { fd: Int };` |
| 다형적 동작 계약 | 프로토콜 | `type Hash is protocol { fn hash(&self) -> Int; };` |
| 런타임 의존성 주입 (모의 객체 대체 가능, 스코프 지정) | 컨텍스트 + `using` / `provide` | `fn load() using [Database, Logger]` |
| 컴파일 타임 메서드/권한 축소 | 역량 제한(Capability restriction) | `conn: Connection with [Read]` |

:::info{title="컨텍스트 vs 계산 속성 (대수적 이펙트 아님)"}
Verum은 **런타임 의존성 주입**과 **컴파일 타임 부수 효과 추적**을 의도적으로
분리하며, 대수적 이펙트(algebraic effects)를 **사용하지 않습니다**:

| 메커니즘 | 문법 | 모델링 대상 | 단계 |
|----------|------|-------------|------|
| **컨텍스트 시스템** | `context`, `provide`, `using [...]` | 교체 가능한 런타임 의존성 (`Database`, `Logger`, `FileSystem`, `Clock`) | 런타임 (명시적 DI) |
| **계산 속성** | 자동 추론 (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, …); `pure fn`으로 검사 | 함수 본문과 피호출자에서 관찰되는 부수 효과 | 컴파일 타임 (`0 ns`) |

두 가지를 절대 혼동하지 마십시오. `using [...]`은 *런타임에 어떤 서비스가
제공되어야 하는지*를 나열하고, 계산 속성은 *컴파일러가 함수가 수행한다고 추론하는
연산이 무엇인지*를 설명합니다.
:::

## 이 섹션의 페이지 목록 {#pages-in-this-section}

### 어휘 및 구문 구조 {#lexical-syntactic-structure}

- **[문법](/ko/docs/language/syntax)** — Verum 프로그램의 어휘 및 구문 형태:
  키워드, 리터럴, 연산자, 경로, 계약 및 최상위 항목.
- **[태그된 리터럴](/ko/docs/language/tagged-literals)** — `sql#`,
  `json#`, `rx#` 및 컴파일 타임 문법 검증이 적용되는 기타 태그 리터럴.

### 타입 시스템 {#the-type-system}

- **[타입](/ko/docs/language/types)** — 통합 `type ... is` 문법:
  원시 타입, 레코드, 배리언트, 튜플, 배열, 슬라이스, 함수,
  제네릭 및 역량 타입.
- **[정제 타입](/ko/docs/language/refinement-types)** — 컴파일 타임에
  SMT로 검사되는 술어 기반 서브타이핑.
- **[의존 타입](/ko/docs/language/dependent-types)** — Σ-타입,
  의존 함수 매개변수, 큐비컬 경로 타입(cubical path types) 및 값으로 인덱싱된
  타입 패밀리.
- **[선형성](/ko/docs/language/linearity)** — 런타임 비용 0으로 컴파일 타임에
  강제되는 정확히 한 번(exactly-once) 및 최대 한 번(at-most-once) 리소스를 위한
  `linear` 및 `affine` 타입.
- **[유니버스](/ko/docs/language/universes)** — `Type(n)` / `Prop` 계층,
  증명 무관성(proof irrelevance), 유니버스 다형성 및 레벨 산술(`max`).
- **[행 다형성](/ko/docs/language/row-polymorphism)** — 열린 레코드 타입
  `{ x: Int | r }` 및 현재 구현 경계.
- **[텐서 타입](/ko/docs/language/tensor-types)** — 컴파일 타임 형상 및
  브로드캐스트 검사를 갖춘 형상 지정 CPU 텐서(`tensor<3, 224, 224> Float32`)와
  `core.math.tensor`의 동적 런타임 형상 `Tensor<Float32>`.
- **[프로토콜](/ko/docs/language/protocols)** — Verum의 인터페이스:
  메서드, 연관 타입, GAT, 특수화 및 부정 바운드.
- **[제네릭](/ko/docs/language/generics)** — 타입 매개변수, 바운드,
  카인드 주석, Rank-2 함수, HKT 및 유니버스 다형성.
- **[타입 속성](/ko/docs/language/type-properties)** — 컴파일 타임 타입 메타데이터:
  `T.size`, `T.alignment`, `T.stride`, `T.name`.
- **[역량 타입](/ko/docs/language/capability-types)** —
  `Database with [Read]`, 타입 수준의 접근 제어 축소(attenuation).

### 코드 구성 {#code-organisation}

- **[함수](/ko/docs/language/functions)** — 정의, 수정자(`pure`, `meta`,
  `async`, `cofix`, `unsafe`), 계산 속성, 제너레이터(`fn*`),
  `throws(...)`, `using [...]` 및 계약 절(`requires`, `ensures`, `where ensures`).
- **[패턴](/ko/docs/language/patterns)** — 전체 패턴 문법:
  리터럴, 와일드카드, 배리언트, 레코드, 슬라이스, 범위, `is` 타입 테스트,
  or/and 패턴 및 가드 패턴.
- **[액티브 패턴](/ko/docs/language/active-patterns)** — 사용자 정의 패턴 매처:
  전체 패턴 `Even()`, 매개변수화 패턴 `InRange(0, 100)()`,
  부분 패턴 `ParseInt()(n)`.
- **[구조 분해](/ko/docs/language/destructuring)** — `let`의 좌변, 대입 및
  매개변수에 쓰이는 패턴; `let else`와 `if let` 체인.
- **[컴프리헨션](/ko/docs/language/comprehensions)** — 통합 절 문법을 사용하는
  리스트, 스트림, 맵, 집합 및 제너레이터 컴프리헨션.
- **[한정사](/ko/docs/language/quantifiers)** — 명세와 증명을 위한
  `forall` 및 `exists` 표현식.
- **[코패턴 및 공귀납](/ko/docs/language/copatterns)** — `cofix` 함수,
  관찰을 통한 무한 데이터 및 생산성(productivity).

### 메모리 {#memory}

- **[메모리 모델](/ko/docs/language/memory-model)** — 값 복사 기본값,
  `Heap<T>` / `Shared<T>`, `affine` / `linear` 소유권,
  값 복사 깊이 및 할당자 아키텍처.
- **[참조](/ko/docs/language/references)** — 3단계 참조 시스템
  `&T`, `&checked T`, `&unsafe T`.
- **[CBGR](/ko/docs/language/cbgr)** — CBGR(권한 기반 세대 참조):
  Tier 0을 뒷받침하는 런타임 메커니즘.

### 모듈 및 컨텍스트 {#modules-contexts}

- **[모듈](/ko/docs/language/modules)** — `mount`, 가시성 수준,
  일관성(coherence) 및 cog.
- **[컨텍스트 시스템](/ko/docs/language/context-system)** — `context`,
  `provide`, `layer` 및 `using [...]` 의존성 주입: 부정, 조건부,
  변환 및 별칭 컨텍스트, 컨텍스트 그룹.

### 계산 {#computation}

- **[비동기 및 동시성](/ko/docs/language/async-concurrency)** —
  `async` / `.await`, `select`, `nursery`, `spawn`, `yield`,
  `for await`, 스트림 콤비네이터 및 구조적 동시성.
- **[오류 처리](/ko/docs/language/error-handling)** — `Result<T, E>`,
  타입 지정 `throws(...)`, `try` / `recover` / `finally`, `defer` /
  `errdefer` 및 `let else`.
- **[메타프로그래밍](/ko/docs/language/meta/overview)** — `meta fn`,
  `quote { ... }`, N-단계 스플라이싱, 토큰 트리 및 `@`-접두사 기반
  사용자 정의 매크로.
- **[증명 DSL](/ko/docs/language/proof-dsl)** — 정리(theorem), 보조 정리(lemma),
  전술(tactic), 계산적 증명(calculational proof) 및 `by auto` / `by smt`.

### 경계 {#boundaries}

- **[속성](/ko/docs/language/attributes)** — `@derive`, `@verify`,
  `@repr`, `@cfg`, `@specialize` 및 전체 속성 어휘.
- **[FFI](/ko/docs/language/ffi)** — 메모리 접근 계약(`memory_effects`),
  스레드 안전성, 오류 프로토콜 및 소유권을 포함하는 `extern "C"` 블록과
  `ffi { ... }` 경계.

## 문법과 페이지의 대응 관계 {#relating-pages-to-grammar}

이 섹션의 모든 페이지는 [문법 참조](/ko/docs/reference/grammar-ebnf)의
생성 규칙에 대응합니다:

| 기능 | 페이지 | 문법 섹션 및 생성 규칙 |
|------|--------|------------------------|
| 어휘 계층 | 문법, 태그된 리터럴 | §1 (어휘 문법) |
| 핵심 타입 | 타입 | §2.3 (`type_def`), §2.8 (`type_expr`) |
| 정제 술어 | 정제 타입 | §2.3 (`type_refinement`) |
| Σ-타입, 의존 매개변수, 경로 | 의존 타입 | §2.3 (`sigma_bindings`), §2.8 (`callable_input`, `path_type_expr`, `dependent_app_type`) |
| 선형성 (`linear`, `affine`) | 선형성 | §2.3 (`linearity_qualifier`) |
| 유니버스 계층 | 유니버스 | §2.4.1 (`universe_type`, `universe_level_expr`) |
| 행 다형성 | 행 다형성 | §2.8 (`record_type`) |
| 텐서 타입 및 리터럴 | 텐서 타입 | §2.8 (`generic_type`), §2.12 (`tensor_literal_expr`) |
| 프로토콜 | 프로토콜 | §2.3 (`protocol_def`), §2.5, §2.18 |
| 제네릭, 바운드 | 제네릭 | §2.4, §2.4.1–2.4.8 |
| `T with [Read]` | 역량 타입 | §2.8 (`capability_type`) |
| 함수 | 함수 | §2.4 (`function_def`, `throws_clause`, `function_contract_clause`) |
| 패턴 문법 | 패턴 | §2.14 |
| 액티브 패턴 | 액티브 패턴 | §2.14 (`active_pattern`), §2.14.1 (`pattern_def`) |
| `forall` / `exists` | 한정사 | §2.19.9 |
| 컴프리헨션 및 스트림 | 컴프리헨션 | §2.11 (`stream_expr`), §2.12 (`comprehension_expr`) |
| 코패턴 | 코패턴 및 공귀납 | §2.4 (`copattern_body`) |
| 3단계 참조 | 참조, CBGR | §2.8 (`managed_reference_type`, `checked_reference_type`, `unsafe_reference_type`) |
| 모듈 및 가시성 | 모듈 | §2.1, §2.2 |
| 컨텍스트 시스템 | 컨텍스트 시스템 | §2.1 (`layer_def`), §2.4 (`context_clause`), §2.6 |
| 비동기, nursery, select | 비동기 및 동시성 | §2.12.1.1, §2.12.2, §2.12.3 |
| `try` / `recover` / `finally` | 오류 처리 | §2.12.1, §2.13 |
| `meta fn`, `quote`, 스플라이스 | 메타프로그래밍 | §2.4, §2.12.0.1, §2.16 |
| 정리, 전술, calc | 증명 DSL | §2.19 |
| `@derive`, `@verify` 등 | 속성 | §2.1 (`attribute_item`) |
| FFI | FFI | §2.7 (`ffi_declaration`, `extern_block`) |

## 핵심 용어 {#core-vocabulary}

| 용어 | 의미 |
|------|------|
| **항목(Item)** | 최상위 선언: 함수, 타입, `implement`, `const`, `static`, `module`, `context`, `layer`, `ffi`, `pattern`, `theorem`, `axiom` 또는 속성이 부여된 항목. |
| **정제(Refinement)** | 타입에 부착되는 술어(`Int { self >= 0 }`). 해당 타입의 모든 값은 이를 만족해야 하며, 검증 시 SMT로 정적 검증됩니다. |
| **프로토콜(Protocol)** | 인터페이스: 메서드, 연관 타입, 상수 및 공리 시그니처의 집합. `implement ... for ...`로 구현합니다. |
| **컨텍스트(Context)** | `context`로 선언하고 `provide` / `using [...]`을 통해 주입하는 타입 지정 런타임 의존성. 명시적이며 숨겨진 전역 상태가 없습니다. |
| **계산 속성(Computational property)** | `0 ns` 런타임 비용으로 추적되는, 컴파일 타임에 추론된 부수 효과 분류(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`, …). 컨텍스트 시스템과 구별됩니다. |
| **역량(Capability)** | 단조 축소(monotonic attenuation)를 통해 값에서 호출 가능한 메서드를 좁히는 타입 수준 권한(`Database with [Read, Write]`). |
| **Cog** | 패키지 — `verum.toml` 매니페스트를 가진 배포 가능한 Verum 코드 단위. |
| **티어(Tier)** | 3단계 참조 모델의 수준: `&T` (Tier 0), `&checked T` (Tier 1), `&unsafe T` (Tier 2). |
| **CBGR** | CBGR(권한 기반 세대 참조) — Verum의 기본 메모리 안전성 메커니즘(`< 15 ns` 목표 검사 예산; 이스케이프 분석이 `&checked T`로 승격하면 `0 ns`로 생략됨). |
| **VBC** | VBC(Verum 바이트코드) — 언어의 통합 IR로, 직접 인터프리터로 실행되거나 LLVM을 통해 네이티브 기계어로 하강(lowering)됩니다. |
| **스테이지(Stage)** | 메타프로그래밍 계층: `0` = 런타임, `1` = `meta fn`, `N` = `meta(N) fn`. 각 `quote`는 `N − 1` 스테이지를 대상으로 합니다. |
| **프레임워크 공리(Framework axiom)** | `@framework(identifier, "citation")`으로 가정된 외부 결과. 모든 사용 내역은 `verum audit --framework-axioms`에 드러나며 숨겨진 공리는 없습니다. |
| **커널(Kernel)** | `verum_kernel` — LCF 스타일의 신뢰 증명 검사기(신뢰 커널). 모든 전술, SMT 백엔드 및 정교화(elaboration) 단계는 커널이 재검사하는 증명 항을 생성합니다. 호스트 도구 모음과 등록된 프레임워크 공리를 제외하면 **Verum 신뢰 컴퓨팅 기반(TCB)의 유일한 검증기**입니다. |
| **TCB** | 신뢰 컴퓨팅 기반(Trusted Computing Base) — 버그가 있을 경우 거짓 정리를 허용할 수 있는 구성 요소 집합: 호스트 도구 모음 + `verum_kernel` + 등록된 프레임워크 공리(`verum audit --framework-axioms`로 열거 가능). |

## 표기 규칙 {#reading-conventions}

- `verum` 코드 블록은 설명을 위한 예시이므로 간결성을 위해 주변 선언이나
  컨텍스트 절을 일부 생략할 수 있습니다. 완전한 예제는 `// complete`로 표시됩니다.
- (EBNF 형식의) 문법 스니펫은 [문법 참조](/ko/docs/reference/grammar-ebnf)의 일부입니다.
- `→`는 컴파일 또는 평가 방향을 나타냅니다.
- `⊢`는 타입 검사 판단(judgement)을 나타냅니다.
- 계층 표기 `(layer 2)`는 해당 기능이 7계층 스택 중 어디에 위치하는지를 나타냅니다.

## 이 섹션을 읽는 세 가지 방법 {#three-ways-to-enter-the-section}

- **시스템 프로그래밍 중심 독자**:
  **[멘탈 모델 및 로제타 스톤](/ko/docs/getting-started/mental-model)**
  → **[문법](/ko/docs/language/syntax)** → **[타입](/ko/docs/language/types)**
  → **[메모리 모델](/ko/docs/language/memory-model)** → **[참조](/ko/docs/language/references)** 순으로 읽으십시오.
- **타입 이론 중심 독자**:
  **[타입](/ko/docs/language/types)** → **[정제 타입](/ko/docs/language/refinement-types)**
  → **[의존 타입](/ko/docs/language/dependent-types)** → **[증명 DSL](/ko/docs/language/proof-dsl)** 순으로 읽으십시오.
- **동시성 중심 독자**:
  **[비동기 및 동시성](/ko/docs/language/async-concurrency)** →
  **[컨텍스트 시스템](/ko/docs/language/context-system)** →
  **[코패턴 및 공귀납](/ko/docs/language/copatterns)** 순으로 읽으십시오.

각 페이지는 상호 참조되어 있으므로 엄격한 선형 순서는 없습니다.

## 계층별 최소 정형 프로그램 {#a-smallest-well-formed-program-per-layer}

### 계층 0–1 — 표현식과 내장 기능 {#layers-0-1-expressions-and-built-ins}

```verum
fn main() {
    print("hello, world");
}
```

`print`는 컨텍스트를 요구하지 않는 내장 함수입니다. 런타임 의존성
(`Database`, `Logger`, `Clock`, …)은 `using [...]` 절에 명시적으로 선언합니다 —
아래 계층 4를 참조하십시오.

### 계층 2 추가 — 정제 타입 {#add-layer-2-refined-types}

```verum
type NonNegative is Int { self >= 0 };

fn double(n: NonNegative) -> NonNegative { n * 2 }
```

### 계층 3 추가 — 참조 {#add-layer-3-references}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut acc = 0;
    for x in xs { acc += x; }
    acc
}
```

### 계층 4 추가 — 컨텍스트와 역량 {#add-layer-4-contexts-and-capabilities}

```verum
fn read_config(path: &Path) throws(IoError) -> Config
    using [FileSystem]
{
    let text = FileSystem.read_to_string(path)?;
    Config.parse(&text)
}
```

여기서 `using [FileSystem]`은 런타임 의존성(컨텍스트 시스템)을 선언하고,
`throws(IoError)`는 타입이 지정된 오류 경계를 선언하며, 컴파일러는 별도로
런타임 오버헤드 없이 컴파일 타임 계산 속성(`IO`, `Fallible`)을 추론합니다.

### 계층 5 추가 — 메타 {#add-layer-5-meta}

```verum
meta fn derive_serialize<T>() -> TokenStream using TypeInfo {
    let type_ident = Token.ident(TypeInfo.simple_name_of<T>());
    let fields = TypeInfo.fields_of<T>();
    quote {
        implement Serialize for $type_ident {
            fn write(&self, out: &mut Writer) {
                $[for f in fields {
                    let fname = Token.ident(f.name.clone());
                    out.write(self.$fname);
                }]
            }
        }
    }
}
```

### 계층 6 추가 — 증명 {#add-layer-6-proof}

```verum
theorem double_monotone(a: Int, b: Int)
    requires a <= b
    ensures  2 * a <= 2 * b
{
    proof by omega
}
```

`print("hi")`부터 정형 검증된 시스템까지 모든 프로그램은 이 일곱 계층의
부분집합을 합성한 결과물입니다. 프로젝트에 필요한 순서대로 각 계층을
익혀 나가시기 바랍니다.

## 준비되셨나요? {#ready}

**[멘탈 모델 및 로제타 스톤](/ko/docs/getting-started/mental-model)**에서
빠른 문법 지도를 복습하거나, 곧바로 **[문법](/ko/docs/language/syntax)**으로
들어가 보십시오.
