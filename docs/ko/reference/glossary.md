---
sidebar_position: 7
title: 용어집
description: "Verum 문서: 용어집."
locale: "ko"
canonicalId: "reference/glossary"
canonicalSha256: "5308b8cb49b0c233"
slug: "/ko/docs/reference/glossary"
---

# 용어집 {#glossary}

Verum 문서 전반에 걸쳐 사용되는 용어와 그 정확한 의미입니다.

## 빠른 시작 {#quick-start}

실행 가능한 하나의 코드 조각에서 네 가지 기본 Verum 용어인 정제 타입(`Score`), 합 타입(`Outcome`), 패턴 검사(`is`), 순수 평가 함수를 함께 살펴보겠습니다:

```verum
type Score is Int { 0 <= self && self <= 100 };

type Outcome is Pass(Score) | Retry;

fn evaluate(raw: Score) -> Outcome {
    if raw >= 60 { Outcome.Pass(raw) } else { Outcome.Retry }
}

fn main() {
    let s: Score = 88;
    assert(evaluate(s) is Outcome.Pass(_));
    let low: Score = 40;
    assert(evaluate(low) is Outcome.Retry);
    print(f"glossary ok: score={s}");
}
```

## A {#a}

**Affine type(아핀 타입)** — 값을 최대 한 번만 사용할 수 있는 타입입니다. 컴파일러는 값의 복제를 금지하지만, 사용하지 않고 버리는 것은 허용합니다. `type affine T is ...`로 선언합니다.

**AOT(사전 컴파일, Ahead-of-Time compilation)** — 네이티브 바이너리를 생성하는 Verum의 LLVM 백엔드입니다. 2단계 실행 모델의 Tier 1에 해당합니다.

**Aliasing(에일리어싱)** — 동일한 값에 대한 여러 참조를 말합니다. Verum의 규칙에 따라 불변 참조(`&T`)는 임의의 개수만큼, 가변 참조(`&mut T`)는 정확히 하나만 허용됩니다.

**Attribute(속성)** — `@derive(Clone)` 또는 `@verify(formal)`과 같이 `@` 접두사로 작성하는 컴파일 타임 어노테이션입니다.

## C {#c}

**Capability(역량/권한)** — (1) 컨텍스트 시스템에서 `provide`를 통해 제공하고 `using [...]`을 통해 요청하는 선언된 런타임 의존성 또는 권한(`Database` 또는 `Database with [Read]` 등)을 의미합니다. (2) CBGR(권한 기반 세대 참조)에서 참조에 허용된 연산(`READ`, `WRITE`, `EXECUTE`, `DELEGATE`, `REVOKE`, `BORROWED`, `MUTABLE`, `NO_ESCAPE`)을 나타내는 8개 비트 중 하나이며, 단조 감쇠(monotonic attenuation)의 적용을 받습니다.

**CBGR(권한 기반 세대 참조, Capability-Based Generational References)** — Verum의 기본 메모리 안전성 메커니즘으로, 역참조당 `< 15 ns`의 런타임 검사 오버헤드를 목표로 합니다.

**Cog(코그)** — Verum 패키지입니다. VBC(Verum 바이트코드), 메타데이터, 그리고 선택적 증명 인증서를 포함하는 배포 가능한 아카이브입니다.

**Computational property(계산 속성)** — 런타임 오버헤드 없이 타입 검사기가 추론하는 컴파일 타임 부수 효과 분류(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`, `Divergent`)입니다. 런타임 컨텍스트(`using [...]`)와는 구별되며, Verum에는 대수적 효과(algebraic effects)가 없습니다.

**Context(컨텍스트)** — `using [...]`을 통해 요청하고 `provide`를 통해 제공하는 선언된 런타임 의존성 인터페이스입니다. 전역 변수와 스레드 로컬 변수를 대체합니다.

**Contract(계약)** — `requires`, `ensures`(또는 `where ensures`), 루프 `invariant`, `decreases`로 구성되는 함수 또는 루프 명세입니다.

**Cubical(큐비컬 타입 이론)** — 경로 타입(path type)과 계산적 단일가치 공리(computational univalence)를 갖춘 고차 귀납 타입을 위한 Verum의 이론적 기반입니다.

## D {#d}

**Dependent type(의존 타입)** — 값에 의존하는 타입입니다. Π-타입(반환 타입이 인자 값에 의존하는 함수 타입), Σ-타입(두 번째 요소가 첫 번째 요소의 값에 의존하는 쌍), 경로 타입이 이에 해당합니다.

**Derive(파생)** — `@derive(P)`를 통해 프로토콜 구현을 자동으로 생성하는 기능입니다.

## E {#e}

**Epoch(에포크)** — CBGR(권한 기반 세대 참조) 스냅샷의 할당 메타데이터와 대조하여 검사되는 추가 버전 정보입니다. 에포크는 주기적인 클록이 아니라 명시적 연산을 통해 증가합니다. 할당 세대(generation)의 고갈은 별도로 처리됩니다. 자세한 내용은 [메모리 관리](/ko/docs/stdlib/mem)를 참고하십시오.

**Escape analysis(이스케이프 분석)** — 참조가 자신이 생성된 스코프를 벗어나 생존할 수 있는지 컴파일 타임에 추론하는 분석입니다. `&T`를 `&checked T`로 승격하는 데 사용됩니다.

**Execution mode(실행 모드)** — 인터프리터(직접 VBC(Verum 바이트코드) 해석, 즉시 시작) 또는 AOT(CPU용 LLVM 또는 `@device(gpu)` 코드용 MLIR을 통해 VBC를 하강 컴파일)를 의미합니다. Verum에는 JIT 계층이 없습니다. 자세한 내용은 **[런타임 계층](/ko/docs/architecture/runtime-tiers)**을 참고하십시오.

**Execution tier(실행 계층)** — Verum의 두 가지 컴파일 및 실행 계층 중 하나를 말합니다: **Tier 0**(직접 VBC(Verum 바이트코드) 인터프리터)과 **Tier 1**(LLVM AOT 네이티브 바이너리 컴파일). 참조 계층과는 독립적입니다. 자세한 내용은 **[런타임 계층](/ko/docs/architecture/runtime-tiers)**을 참고하십시오.

## F {#f}

**FatRef** — 크기가 정해지지 않은 타입(슬라이스, `dyn`)을 위한 32바이트 참조입니다.

**FFI(외부 함수 인터페이스, Foreign Function Interface)** — `"C"`, `"stdcall"`, `"fastcall"`, `"sysv64"`, `"system"`, `"interrupt"`, `"naked"` 호출 규약을 지원하는 계약 기반 `ffi Name { ... }` 블록 및 `@extern(...)` 선언입니다. **[언어 → FFI](/ko/docs/language/ffi)**를 참고하십시오.

## G {#g}

**Generation(세대)** — 할당의 CBGR(권한 기반 세대 참조) 헤더에 저장되는 32비트 카운터로, 메모리 해제 시 증가합니다. 유효하지 않은 세대 값을 가진 참조는 거부됩니다.

**Generic(제네릭)** — 타입, 상수 값, 수명(lifetime), 카인드(kind) 또는 컨텍스트에 의해 매개변수화된 타입이나 함수를 말합니다.

## H {#h}

**HIT(고차 귀납 타입, Higher-Inductive Type)** — 경로 생성자(path constructor), 즉 단순한 값뿐만 아니라 등식(equality)을 생성하는 생성자를 가진 합 타입입니다.

**HoTT(호모토피 타입 이론, Homotopy Type Theory)** — 경로 타입과 단일가치 공리가 일급 시민으로 다뤄지는 타입 이론 계열입니다. Verum은 큐비컬(cubical) 단편을 구현합니다.

## I {#i}

**Incremental compilation(증분 컴파일)** — 소스나 의존성이 변경된 함수만 다시 컴파일하는 방식입니다. Verum의 기본 컴파일 모드입니다.

**Invariant(불변식)** — 루프의 모든 반복에서 성립하는 속성으로, `invariant` 절로 명시합니다.

**`is`** — 예약어입니다. `type T is ...` 선언과 패턴/타입 검사 연산자로 사용됩니다.

## L {#l}

**Linear type(선형 타입)** — 값을 정확히 한 번 사용해야 하는 타입입니다. 아핀 타입보다 더 엄격합니다.

**LSP(언어 서버 프로토콜, Language Server Protocol)** — `verum lsp`는 LSP 3.17을 구현합니다.

## M {#m}

**Meta function(메타 함수)** — `meta fn`으로 선언하며 컴파일 타임에 실행되는 함수입니다.

**Module(모듈)** — `.vr` 파일 또는 `mod.vr`을 포함한 디렉터리입니다. `mount`로 가져옵니다.

## N {#n}

**Nursery(너서리)** — 구조화된 동시성(structured concurrency) 스코프입니다. 태스크 집합을 소유하며, 모든 태스크가 조인(join)되거나 취소될 때까지 반환하지 않습니다.

## O {#o}

**Obligation(검증 의무)** — 검증기가 생성하는 증명 요구사항으로, 예를 들어 "`xs[i]`가 범위 내에 있음을 증명하라" 또는 "사후 조건이 성립함을 증명하라"와 같습니다.

**Orphan rule(고아 규칙)** — 코그 간 프로토콜 구현 정합성 규칙입니다. `implement P for T`는 `P` 또는 `T` 중 하나가 해당 구현을 정의하는 코그에 속할 때만 유효합니다.

## P {#p}

**Path type(경로 타입)** — `Path<A>(a, b)` — 타입 `A`에서 `a`와 `b`가 같다는 증명으로, 수송(transport) 가능한 데이터로 취급됩니다.

**Portfolio (verification)(포트폴리오 검증)** — 동일한 검증 의무에 대해 여러 솔버 어댑터를 병렬로 실행하고 교차 검증하는 방식입니다.

**Protocol(프로토콜)** — 다른 언어에서 트레이트(trait)나 인터페이스(interface)라고 부르는 기능에 대한 Verum의 명칭입니다. `type P is protocol { ... };`로 선언합니다.

## R {#r}

**Reference tier(참조 계층)** — Verum의 세 가지 CBGR(권한 기반 세대 참조) 참조 안전성 계층 중 하나를 말합니다: **Tier 0**(`&T` / `&mut T`, `< 15 ns` 검증 목표를 가진 기본 관리형 CBGR 참조), **Tier 1**(`&checked T` / `&checked mut T`, 컴파일러가 이스케이프 안전성을 증명한 `0 ns` 런타임 검사 참조), 그리고 **Tier 2**(`&unsafe T` / `&unsafe mut T`, 수동 안전성 증명이 필요한 `0 ns` 오버헤드의 비검사 참조). 실행 계층과는 독립적입니다.

**Refinement type(정제 타입)** — 모든 값이 만족해야 하는 술어(predicate)가 결합된 타입입니다: `Int { self > 0 }`.

**Refinement reflection(정제 반영)** — 순수 사용자 술어를 SMT 정의로 노출하여 정제 어휘를 확장하는 기법입니다.

## S {#s}

**Semantic honesty(의미적 정직성)** — 타입 이름이 구현 세부 사항이 아니라 의미를 설명해야 한다는 Verum의 원칙입니다: `List`(`Vec`이 아님), `Text`(`String`이 아님).

**SMT(만족 가능성 모듈로 이론, Satisfiability Modulo Theories)** — Verum의 검증 백엔드가 검증 의무를 전달하는 솔버 계열입니다. 언어 수준의 Verum은 특정 SMT 솔버에 종속되지 않으며, 구현체는 역량 라우터(capability router) 뒤의 솔버 어댑터로 검증 의무를 디스패치합니다.

**SSA(정적 단일 할당, Static Single Assignment)** — CBGR(권한 기반 세대 참조) 분석에서 사용되는 중간 표현 형식입니다.

**Structured concurrency(구조화된 동시성)** — 태스크의 수명을 소유하는 어휘적 스코프(너서리)로 동시성을 구성하는 모델입니다.

## T {#t}

**Task(태스크)** — 비동기 실행의 단위입니다. `spawn`으로 생성하고 `JoinHandle`을 통해 조인합니다.

**Theorem(정리)** — `theorem` 키워드로 선언된 증명된 명제입니다.

**Theory interop(이론 상호운용)** — 형식적으로 표현된 이론들을 ∞-토포스(∞-topos)의 객체로 구성하고, 칸 확장(Kan extension)을 통해 이론 간 번역을 수행하며, 강하 조건(descent condition)으로 정합성을 검증하는 연구용 표준 라이브러리 모듈 `core.theory_interop`입니다.

**ThinRef** — 크기가 정해진(sized) 타입을 위한 16바이트 참조입니다.

**Tier(계층)** — "Execution tier(실행 계층)"와 "Reference tier(참조 계층)"를 참고하십시오.

**Transport(수송)** — 타입 수준의 경로(path)를 따라 값을 이동시키는 연산입니다. 큐비컬 타입 이론의 핵심 연산입니다.

## U {#u}

**Univalence(단일가치 공리)** — "타입 동치는 타입 등식이다"라는 공리입니다. Verum은 큐비컬 단편에서 이를 계산적으로 구현합니다.

## V {#v}

**V-LLSI(Verum 저수준 시스템 인터페이스, Verum Low-Level System Interface)** — FFI를 사용하지 않는(zero-FFI) 커널 계층입니다.

**VBC(Verum 바이트코드, Verum ByteCode)** — 컴파일러의 통합 중간 표현입니다. 모든 계층은 VBC 위에서 실행됩니다.

**VCS(Verum 적합성 스위트, Verum Conformance Suite)** — `vcs/`에 위치한 종합 언어 테스트 스위트입니다.
