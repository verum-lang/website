---
sidebar_position: 4
title: 비교
description: "Verum이 Rust, OCaml, Swift, Idris, Dafny, F*와 비교해 어떤 위치에 있는지 설명합니다."
locale: "ko"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/ko/docs/foundations/comparisons"
---

# Verum과 다른 언어의 비교 {#how-verum-compares}

Verum이 아이디어를 차용했거나 사용자를 끌어들일 가능성이 가장 높은 언어들과의 포지셔닝을 비교합니다. 각 비교는 솔직하게 서술합니다. 특정 작업에 경쟁 언어가 더 적합한 선택이라면 이 문서에서 그 사실을 분명히 밝힙니다.

## 빠른 시작 {#quick-start}

의미론적 타입, 정제 제약 조건, 명시적인 `using [...]` 의존성 주입이라는 Verum만의 고유한 조합이 하나의 짧은 프로그램에서 동작하는 모습을 확인해 보십시오:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## 빠른 선택 가이드: 작업 유형별 적합한 언어 {#which-language-for-which-workload}

| 작업 유형 | 가장 적합한 언어 | 이유 |
|---|---|---|
| 라이프타임 어노테이션 없는 검증된 시스템 서비스, API, 파서, DB/암호화 엔진 | **Verum** | 네이티브 LLVM AOT + CBGR 안전성 + 일급 정제 타입, 컨텍스트, 점진적 SMT 검증 |
| 성숙한 대여 검사기(borrow-checker) 생태계가 당장 필요한 하드 리얼타임 / 커널 코드 | **Rust** | 성숙한 `crates.io` 생태계와 실전에서 검증된 대여 검사 도구 체인 |
| Apple 플랫폼 앱 및 UI 프레임워크 | **Swift** | 네이티브 Cocoa/SwiftUI 통합과 Apple SDK 도구 |
| 기계 검증 순수 수학 및 대화형 정리 증명 중심 작업 | **Lean 4 / Idris 2 / F\*** | 전용 증명 보조기 생태계와 택틱(tactic) 라이브러리 |
| 네이티브 시스템 I/O 없는 교육용 또는 독립형 알고리즘 검증 | **Dafny** | 관리형 런타임을 대상으로 하는 경량 검증 우선 언어 |

## 요약 비교표 {#tl-dr-table}

| 기능 / 관심사 | Verum | Rust | Swift | OCaml | Haskell | Idris 2 | Dafny | F\* |
|---|---|---|---|---|---|---|---|---|
| 정제 타입 | 일급 지원 | 미지원 | 미지원 | 미지원 | TH/LH 경유 | 미지원 | 지원 | 지원 |
| 의존 타입 | Σ/Π; 경로† | const generics | 미지원 | GADT | promoted kinds / type families | 지원 | 제한적 | 지원 |
| SMT 기반 검증 | 지원 (라우팅) | kani 경유 | 미지원 | 미지원 | LH (외부 도구) | 미지원 | 지원 | 지원 |
| 소유권 / 대여 | 3계층 + CBGR | borrow-ck | ARC | 미지원 | 미지원 | 선형 옵션 | GC | F\*→C |
| 시그니처의 라이프타임 | 없음 | 있음 | 없음 | 없음 | 없음 | 없음 | 없음 | 없음 |
| 시그니처의 부수 효과 / 의존성 | 컨텍스트(`using`) + `throws` + 추론된 계산 속성(대수적 이펙트 없음) | 없음\* | throws | 이펙트 (OCaml 5) | IO / 이펙트 타입 | 이펙트 | 명세(specs) | 이펙트 |
| 일급 비동기(async) | 지원 | 지원 | 지원 | 지원 (OCaml 5) | IO | 미지원 | 미지원 | 미지원 |
| 구조적 동시성 (nursery) | 내장 | tokio 크레이트 | task groups | lwt / eio | stm | 미지원 | 미지원 | 미지원 |
| 역량 기반 감쇠(attenuation) | 내장 | 미지원 | 미지원 | 미지원 | 미지원 | 미지원 | 미지원 | 미지원 |
| 의미론적으로 정직한 stdlib 이름 | 지원 | `Vec` 등 | `Array` 등 | `list` / `array` | `[]` | `List` | `seq` 등 | `list` |
| 예약 키워드 수 | 핵심 3개 (바인딩 위치에서 바인딩 불가 54개)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| 태그 리터럴 (`sql#`, `rx#`) | 40+ 내장§ | 미지원 | 미지원 | 미지원 | TH | 미지원 | 미지원 | 미지원 |
| 안전성을 위한 제로 코스트 기본값 | Tier 1 자동 | debug_assert | ARC 생략 | — | — | 선형 옵션 | — | — |
| LLVM 기반 네이티브 바이너리 | 지원 | 지원 | 지원 | 지원 (flambda) | GHC→LLVM | LLVM 백엔드 | — | extract→C |
| 증명 인증서 | 지원 (cert 전략) | 미지원 | 미지원 | 미지원 | LH (외부 도구) | 지원 | 미지원 | 지원 |
| 큐비컬 HoTT / 경로 | CoreTerm 단편† | 미지원 | 미지원 | 미지원 | 미지원 | 미지원 | 미지원 | 미지원 |

\* Rust는 `async fn`으로 비동기를, `const fn`으로 순수성을 나타내지만 IO, 상태 등을 포괄하는 일급 *이펙트* 어노테이션은 없습니다.

† Verum의 더 넓은 `CoreTerm`은 큐비컬/경로 연산을 표현합니다. 최소 `.vproof` 계산체계는 Π/Σ 및 그 항등 타입 단편을 지원하지만 임의의 큐비컬 도출을 검사하지는 않습니다. 소스 정교화(elaboration), 증명 내보내기, 실행 커버리지는 별도로 평가해야 합니다. [커널 경계 레퍼런스](../architecture/trusted-kernel.md)를 참고하시기 바랍니다.

‡ 오직 3개의 키워드(`let`, `fn`, `is`)만 모든 곳에서 핵심 예약어이지만, 파서는 변수 바인딩 위치에서 54개의 키워드 토큰을 거부합니다. [키워드 레퍼런스](/ko/docs/reference/keywords)를 참고하시기 바랍니다.

§ 실제 복합 리터럴 테이블(`LiteralKind::Composite`)은 70개의 태그 철자를 43개의 고유한 대상 타입에 매핑하며, 그중 16개는 현재 `core/`에 선언이 있습니다. [Verum vs Rust](#verum-vs-rust) 아래의 경고를 참고하시기 바랍니다.

---

## Verum vs Rust {#verum-vs-rust}

**공유하는 DNA**: 시스템 지향, 강한 타입, GC 일시 정지 없음, 소유권, 제로 코스트 추상화, LLVM 코드 생성.

### Verum이 다른 점 {#where-verum-differs}

**정제 타입이 일급 기능입니다.** `Int { self > 0 }`는 런타임에 검사하는 뉴타입(newtype)이 아니라 타입 그 자체입니다. Rust에서 이에 가장 가까운 것은 `typed-builder`, 런타임 `assert!`, 또는 [`kani`](https://model-checking.github.io/kani/)나 [`creusot`](https://github.com/creusot-rs/creusot) 같은 외부 도구입니다.

**의존 타입.** `type SizedVec is n: Int, data: [Int; n];`는 "길이 `n`, 정확히 `n`개의 `Int`로 이루어진 페이로드"를 표현하며, 컴파일러는 인덱스 접근이 안전함을 증명할 수 있습니다. Rust에는 const generics가 있지만 상당한 제약이 있습니다(의존 반환 타입 불가, 정제 타입과의 상호작용 없음).

**컴파일러 단계로서의 SMT 기반 검증.** Verum은 SMT 백엔드를 일급 컴파일 단계로 통합합니다. `@verify(formal)`은 외부 도구 훅이 아니라 문법 자체입니다. (구현체는 역량 라우터 뒤의 솔버 어댑터로 의무(obligation)를 전달합니다.) Rust에서는 SMT 기반 검증이 소스를 다시 파싱하는 외부 도구에 존재합니다.

**3계층 참조.** Verum에는 `&T`(관리됨, CBGR(권한 기반 세대 참조) 검사, `< 15 ns` 설계 예산), `&checked T`(컴파일러가 증명함, 0 ns), `&unsafe T`(프로그래머가 증명함, 0 ns)가 있습니다. Rust에는 `&T`(대여 검사됨, 0 ns)와 `unsafe`(프로그래머가 증명함)가 있습니다. Rust의 단일 계층은 소스 수준에서 더 제한적이므로 CBGR은 Rust의 대여 검사기(borrow checker)가 거부하는 패턴도 허용합니다. 반면 Rust의 단일 계층은 더 단순하다는 장점도 있습니다.

**시그니처에 라이프타임이 없습니다.** CBGR의 세대 카운터가 라이프타임이 인코딩하는 대부분의 역할을 흡수합니다. `fn head<T>(xs: &List<T>) -> &T`처럼 `'a`가 필요하지 않습니다. 이는 시그니처를 단순화하고 고차 제네릭 코드를 훨씬 작성하기 쉽게 만듭니다. 대신 Tier 0에서는 CBGR 런타임 검사 비용이 발생합니다.

**의미론적으로 정직한 표준 라이브러리 이름.** `Vec`, `String`, `HashMap`이 아니라 `List`, `Text`, `Map`을 사용합니다. [의미론적 정직성](/ko/docs/foundations/semantic-honesty)을 참고하시기 바랍니다.

**`!`-접미사 없는 `@`-접두사 매크로.** `@derive(Clone)`이 `#[derive(Clone)]`을 대체합니다. `print("x")`는 일반 함수입니다. `f"{x}"`는 매크로가 아니라 리터럴입니다. [메타프로그래밍](/ko/docs/language/meta/overview)을 참고하시기 바랍니다.

**명시적 컨텍스트.** `using [Database, Logger]`가 주변 상태(ambient state), 스레드 로컬, `once_cell` 전역을 대체합니다. [컨텍스트 시스템](/ko/docs/language/context-system)을 참고하시기 바랍니다.

**역량 타입.** `Database with [Read]`는 `Database`의 서브타입이므로, 읽기 접근만 필요한 함수는 쓰기를 수행할 수 없다는 점이 타입 수준에서 증명됩니다. Rust에는 이에 상응하는 기능이 없습니다.

**언어에 덧붙인 것이 아니라 내장된 태그 리터럴.** `sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`는 컴파일러 자체가 렉싱하고 타입을 검사합니다. Rust에서 이에 가장 가까운 것은 크레이트별 외부 매크로와 `proc-macro` 기반 검증입니다.

:::warning{title="대부분은 아직 사용 가능한 값을 생성하지 않습니다"}

실제 `LiteralKind::Composite` 경로에서 컴파일러는 43개의 고유한 타입에 매핑되는 70개의 태그 철자를 인식하지만, **그중 16개 타입만 `core/`에 존재하고 27개는 존재하지 않습니다**. `d#"2026-04-17"`의 타입은 `DateTime`이고 `url#"..."`의 타입은 `Uri`이지만 둘 다 `core/`에 선언되어 있지 않아 아무 메서드도 호출할 수 없으며, `sql#"..."`의 타입인 `SqlQuery` 역시 마찬가지입니다. 지원 타입이 있는 태그 중 `sh#"..."`(`sh`/`shell`/`bash`)는 인자 이스케이핑과 함께 `ShellCommand.new(...)`로 직접 로워링(lower)되지만, 다른 대부분의 태그는 여전히 런타임에 일반 텍스트를 저장합니다 — 그 문서화된 결과는 [cookbook/regex](/ko/docs/cookbook/regex)에서 확인할 수 있습니다.

이 문단에서 언급한 다섯 가지 형태 중 세 가지가 이 타입 미선언 그룹에 속합니다. 어느 것이든 동일한 방식으로 확인해 볼 수 있으며, 그 결과가 곧 전체 테스트입니다:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

첫 번째 명령은 아무것도 출력하지 않고 두 번째 명령은 선언을 출력합니다. 위의 수치는 실제이며 렉싱 역시 실제이지만, 그 끝에 만들어지는 타입이 지정된 값은 대부분 아직 구현되지 않았습니다.
:::

### Rust가 적합한 경우 {#when-rust-is-the-right-call}

- 지금 당장 crates.io 생태계가 필요한 경우.
- Rust가 성숙한 지원을 제공하는 `no_std` 임베디드 작업을 하는 경우.
- 팀이 이미 Rust에 깊이 숙달되어 있고 프로젝트가 정제 타입으로부터 큰 이점을 얻지 않는 경우.
- 여전히 소유권 버그는 잡아내면서도 더 단순한 타입 시스템을 원하는 경우.

---

## Verum vs Swift {#verum-vs-swift}

**공유하는 DNA**: ARC 방식의 참조 카운팅 선택 가능(`Shared<T>`), 함수의 `throws` 절, 패턴 매칭, 프로토콜.

### Verum이 다른 점 {#where-verum-differs-1}

- **3계층 참조 vs 일괄 ARC.** Verum의 Tier 0는 (ARC가 아닌) CBGR이며, `Shared<T>`는 존재하지만 선택 사항(opt-in)입니다.
- **정제 타입.** Swift에는 없습니다.
- **타입 추상화와 의존성.** Swift의 `some P`는 구체 타입의 정체성을 유지하면서 숨기며, `any P`는 기저 타입이 달라질 수 있는 존재적 컨테이너입니다. 둘 다 Verum의 값 인덱스(value-indexed) Π/Σ 구조와 동일시해서는 안 됩니다. 이는 강도의 서열이 아니라 서로 다른 메커니즘입니다. [Swift의 opaque 및 boxed 프로토콜 타입](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/)을 참고하시기 바랍니다.
- **SMT 검증.** Swift에는 없습니다.
- **의미론적으로 정직한 stdlib.** Swift의 `Array`, `String`, `Dictionary`는 구현 방식 중심(operational-honest)에 더 가깝습니다.
- **3개의 핵심 예약 키워드.** Swift는 70개 이상인 반면, Verum은 3개의 핵심 키워드(`let`, `fn`, `is`)를 예약하며 변수 바인딩 위치에서는 54개의 키워드 토큰을 바인딩할 수 없습니다([키워드 레퍼런스](/ko/docs/reference/keywords) 참고).

### Swift가 적합한 경우 {#when-swift-is-the-right-call}

- iOS / macOS 개발.
- ARC의 예측 가능성과 Apple 생태계를 원하는 경우.

---

## Verum vs OCaml {#verum-vs-ocaml}

**공유하는 DNA**: ML 계열의 문법 골격, 패턴 매칭을 갖춘 배리언트, 타입 추론, 빠른 컴파일, 함수형 우선 표현력.

### Verum이 다른 점 {#where-verum-differs-2}

- **소유권과 참조.** OCaml은 일괄 GC를 사용하지만, Verum은 GC 없이 3계층 참조를 사용합니다.
- **정제 타입.** OCaml에는 없습니다.
- **의존 타입.** OCaml에는 GADT가 있지만 Σ/Π/경로 타입은 없습니다.
- **대수적 이펙트 vs 컨텍스트.** OCaml 5에는 재개 가능한 핸들러와 파이버 기반 스택 스위칭을 갖춘 대수적 이펙트가 있습니다. Verum에는 **역량 기반 컨텍스트**(`using [...]`)와 명시적 `throws`가 있으며, 이는 의도적으로 더 가벼운 대안입니다. 컨텍스트는 태스크 로컬 저장소 기반의 vtable 디스패치(~5–30 ns)이며 `resume`을 지원하지 않지만, 모든 호출마다 이펙트 연산 비용을 지불하지도 않습니다. 이 트레이드오프에 대한 자세한 설명은 [언어 → 컨텍스트 시스템 → 컨텍스트가 *아닌* 것](/ko/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects)에 나와 있습니다.
- **동시성.** Verum은 구조적 동시성(`nursery`)과 `select`를 기본 제공하며, OCaml은 `eio` / `lwt` 라이브러리에 의존합니다.
- **증명 DSL.** OCaml에는 없으며, Verum은 정리와 전술(tactic)을 통합합니다.

### OCaml이 적합한 경우 {#when-ocaml-is-the-right-call}

- OCaml이 유명한 빠르고 촘촘한 네이티브 코드 컴파일 루프가 필요한 경우.
- 라이브러리 프리미티브로서 대수적 이펙트를 원하는 경우.
- 문제가 GC 위에서 깔끔하게 분해되며 세밀한 메모리 제어가 필요하지 않은 경우.

---

## Verum vs Haskell {#verum-vs-haskell}

**공유하는 DNA**: 강하고 표현력이 풍부한 타입 시스템, 기본적으로 순수성을 지향하는 성향, 타입 클래스(Verum에서는 *프로토콜*).

### Verum이 다른 점 {#where-verum-differs-3}

- **이펙트와 의존성.** Haskell의 `IO`는 명시적 순서를 가진 액션을 표현하고, Verum의 `using [...]`은 필요한 컨텍스트 역량을 드러냅니다. 의존성 접근과 이펙트 합성은 서로 다른 계약입니다. 동등한 표현력을 주장하려면 동작, 이펙트, 핸들러를 보존하는 정의된 변환이 필요하지만, 여기서는 그러한 변환을 수립하지 않습니다. [Haskell I/O 의미론](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)과 [Verum 컨텍스트 시스템](/ko/docs/language/context-system)을 참고하시기 바랍니다.
- **지연 평가(Laziness).** Haskell은 기본적으로 지연 평가입니다. Verum은 엄격(strict) 평가이며 지연 자료구조는 선택 사항입니다.
- **메모리 모델.** Haskell에는 GC가 있고, Verum에는 3계층 참조가 있습니다.
- **SMT / 검증.** Haskell은 (애드온인) LiquidHaskell에 의존하지만, Verum은 SMT를 일급 단계로 통합합니다.
- **증명 DSL.** Haskell에는 통합된 증명 언어가 없으며, Verum에는 정리와 전술이 있습니다.
- **타입 수준 프로그래밍.** GHC의 `DataKinds`는 적합한 데이터 타입을 카인드(kind)로 승격시키고, 타입 패밀리는 타입 수준 함수를 지원합니다. Verum은 의존 함수와 의존 쌍 구문을 노출하며, 더 넓은 큐비컬 표현에는 위에서 설명한 단편 경계가 있습니다. 이러한 사실만으로는 두 전체 언어 간의 포함 관계가 성립하지 않습니다. [GHC 데이터 타입 승격](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html)을 참고하시기 바랍니다.

### Haskell이 적합한 경우 {#when-haskell-is-the-right-call}

- 팀이 지연 함수형(lazy-functional) 패러다임에 능숙한 경우.
- 기존의 Hackage 생태계를 활용하려는 경우.

---

## Verum vs Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

이 시스템들은 모두 의존 타입과 증명 구성에서 증명 검사를 분리하는 접근을 공유합니다. 하지만 계산체계, 런타임 모델, 지원 라이브러리가 서로 다르므로 기능 체크리스트만으로 수학적 강도의 순위를 매길 수는 없습니다.

### Lean의 실제 기준선 {#lean-s-actual-baseline}

Lean은 프로그래밍 언어와 형식 추론을 결합합니다. Lean의 커널은 명시적 항(term)을 검사하며, Rust와 Lean으로 작성된 독립적인 검사기 구현체도 존재합니다. 따라서 다중 검사기는 Verum만의 독점적 이점이 아니라 공유된 엔지니어링 기법입니다. [Lean 커널 레퍼런스](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/)를 참고하시기 바랍니다.

Lean은 또한 증명에서의 사용에 명시적 제약을 둔 채 실행 가능한 `partial` 및 `unsafe` 정의를 지원합니다. 애플리케이션 코드의 일반 재귀가 모든 프로그램의 전체성(totality) 증명을 요구하는 것은 아닙니다. [Lean 재귀 레퍼런스](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/)를 참고하시기 바랍니다.

어느 시스템에서든 증명을 수락하는 것과 그 명제가 작성자가 의도한 바를 의미하는지 입증하는 것은 별개의 검사입니다. 임포트된 공리와 네이티브 평가에 대한 신뢰 역시 선택한 프로파일에 속합니다. [Lean 증명 검증하기](https://lean-lang.org/doc/reference/latest/ValidatingProofs/)를 참고하시기 바랍니다.

### Verum의 구체적 방향 {#verum-s-concrete-direction}

Verum은 시스템 프로그래밍, 메모리/참조 규율, 계약, 증명 아티팩트를 하나의 언어 플랫폼에 연결하는 것을 목표로 합니다. 유용한 확장 지점은 구체적입니다:

| 메커니즘 | 현재 표면 | 필요한 경계 |
|---|---|---|
| 증명 항 리플레이 | 닫힌 Π/Σ/항등 타입 인증서 | 정확한 계산체계, 검사된 명제, 지원되는 소스 브리지 명시 |
| 다중 검사 전략 | 직접 검사 및 NbE 검사, 그리고 매니페스트 정책 | 공유 의존성과 미완료 결과 보존 |
| 기초론 인벤토리 | 인용 분류 및 알려진 충돌 검사 | 분류는 해석을 구성하거나 일관성을 증명하지 않음 |
| 이론 상호운용성 | 내보내기 및 프레임워크 귀속 | 명제 스캐폴드와 번역된 도출 분리 |
| 애플리케이션 검증 | 계약, 솔버 라우팅 및 실행 도구 | 솔버 신뢰 및 런타임 보존 의무 식별 |

[커널 경계 레퍼런스](../architecture/trusted-kernel.md)는 이러한 인터페이스들이 무엇을 입증하는지 명시합니다. [소스 브리지](../verification/knowledge-systems.md#source-to-goal-boundary)는 타입과 스코프를 충실히 번역할 수 없는 AST 형태를 명시적으로 거부하며, 이는 수동으로 제공된 형식 항을 수락하는 것과는 별개입니다. 이 둘의 조합은 [지식 시스템 통합](../verification/knowledge-systems.md)에 유용합니다. 가정, 증거, 실행 가능한 동작을 함께 가시적으로 유지할 수 있기 때문입니다. 그렇다고 해서 다른 증명기보다 더 높은 건전성, 더 강한 기초론, 우월한 성능, 또는 완전한 기능 동등성을 입증하는 것은 아닙니다.

### 도구 선택 {#choosing-a-tool}

프로젝트가 의존하는 수학을 이미 형식화해 둔 증명기와 라이브러리를 사용하시기 바랍니다. 애플리케이션 언어 통합과 명시적 검증 인터페이스가 구체적인 엔지니어링 문제를 해결할 때 Verum을 평가해 보고, 실제 워크로드에서 관련 백엔드와 증명 단편을 확인하시기 바랍니다. 어느 쪽을 선택하든 다른 시스템을 이론적 한계로 취급할 필요는 없습니다.

---

## Verum vs F\* {#verum-vs-f}

**공유하는 DNA**: 정제 타입, SMT 기반 검증, 실용적 검증에 대한 집중.

### Verum이 다른 점 {#where-verum-differs-4}

- **자동화 인터페이스.** Verum은 솔버 라우팅과 검증 모드를 제공합니다. F\*는 SMT 자동화와 프로그래밍 가능한 Meta-F\* 전술을 결합하며, 솔버 선택만으로 증명력의 우열을 가릴 수는 없습니다. 지원되는 목표, 보존되는 증거, 신뢰 경계를 비교해야 합니다. [F\* 전술](https://fstar-lang.org/tutorial/book/part5/part5_meta.html)을 참고하시기 바랍니다.
- **시스템 통합.** Verum은 언어 플랫폼 내부에서 3계층 참조 모델을 발전시키고 있습니다. F\*는 여러 추출 경로와 동시성 코드를 위한 Pulse를 포함한 검증된 명령형 프로그래밍 기능을 갖추고 있습니다. 메모리 및 동시성 보장은 단순히 출력 언어가 아니라 선택된 소스 단편과 추출 경로에 따라 달라집니다.
- **큐비컬 표현.** Verum의 더 넓은 `CoreTerm`은 큐비컬 연산을 포함합니다. 이는 구체적인 확장 표면일 뿐, 임의의 큐비컬 HoTT 증명이 최소 검사기에서 수락되거나 모든 백엔드를 통해 번역된다는 주장이 아닙니다.
- **도구.** Verum은 LSP와 대화형 도구를 제공합니다. F\*는 점진적 대화형 개발을 포함해 Emacs와 VS Code를 모두 지원합니다. 관련 에디터와 워크플로를 직접 평가해 보시기 바랍니다. [공식 F\* 개요](https://github.com/FStarLang/FStar/blob/master/README.md)에 에디터 지원, 추출, Pulse가 설명되어 있습니다.

### F\*가 적합한 경우 {#when-f-is-the-right-call}

- Low\*를 타깃으로 하는 시스템 코드(암호학, 네트워크 스택)를 작성 중이며 기존 F\* 표준 라이브러리와 증명이 핵심 기반인 경우.
- 이미 F\* 생태계에 깊이 자리 잡고 있는 경우.

---

## Verum vs Dafny {#verum-vs-dafny}

**공유하는 DNA**: 정제 타입, SMT 기반 검증, 개발자 지향 검증.

### Verum이 다른 점 {#where-verum-differs-5}

- **런타임 통합.** Dafny는 선택된 컴파일 백엔드를 사용하며, Verum은 3계층 참조를 갖춘 런타임을 개발합니다. 대상 워크로드에 대해 구체적인 할당과 검증 계약을 비교하시기 바랍니다.
- **컬렉션.** Dafny의 시퀀스, 집합, 맵은 언어가 정의한 의미론을 가진 수학적 값 타입입니다. 컴파일된 표현이 호스트 컬렉션을 얇게 감싼 래퍼로 축소되지 않습니다. Verum의 명명 선택은 API 선호이지 더 강한 수학적 보장이 아닙니다.
- **공귀납(Coinduction).** Dafny는 공귀납 데이터 타입과 greatest lemma를 지원합니다. 이러한 메커니즘은 Verum의 더 넓은 표현에 있는 큐비컬/경로 생성자와는 별개이며, 어느 쪽도 다른 쪽을 대체하지 않습니다.
- **증명 개발.** Dafny는 SMT 해결(discharge)과 명시적 보조정리(lemma), 귀납법, 단언문(assertion), `assert ... by` 블록, `calc` 증명을 결합합니다. Verum의 검증 모드는 검사 정책과 자동화를 구성하며, 모드 이름의 개수를 세는 것으로 증명 표현력을 측정할 수는 없습니다. 유용한 비교는 동일한 의무에 대한 증명 구조, 가정, 재현 가능한 증거를 추적하는 것입니다.

이러한 Dafny 메커니즘은 [Dafny 레퍼런스 매뉴얼](https://dafny.org/dafny/DafnyRef/DafnyRef)에 명시되어 있습니다.

### Dafny가 적합한 경우 {#when-dafny-is-the-right-call}

- .NET 또는 JVM과의 긴밀한 통합이 필요한 경우.
- 검증 입문에 뛰어난 온라인 플레이그라운드 등, 검증된 교육용 툴킷을 원하는 경우.

---

## Verum vs Zig {#verum-vs-zig}

**공유하는 DNA**: 시스템 지향, 명시적 제어, 컴타임(Verum의 `meta`), 숨겨진 할당 없음.

### Verum이 다른 점 {#where-verum-differs-6}

- **타입.** Verum에는 정제 타입과 의존 타입이 있지만 Zig에는 없습니다.
- **검증.** Verum에는 컴파일러 단계로서의 SMT 검증이 있지만 Zig는 런타임 테스트와 `unreachable`에 의존합니다.
- **소유권.** Zig에는 소유권 모델이 없어 프로그래머가 할당자를 명시적으로 관리합니다. Verum에는 CBGR + 3계층 참조가 있습니다.
- **비동기.** Zig는 0.11에서 비동기를 제거했습니다. Verum의 비동기는 구조적 동시성을 우선합니다.
- **예약 키워드.** Verum은 핵심 키워드 3개를 예약하며(바인딩 위치에서 바인딩 불가 54개; [키워드 레퍼런스](/ko/docs/reference/keywords) 참고), Zig는 약 40개입니다.

### Zig가 적합한 경우 {#when-zig-is-the-right-call}

- 모든 경계에서 수동 할당자 제어를 원하는 경우.
- Verum보다 더 작은 언어를 원하는 경우.
- Zig의 C 호환성 기능이 필요한 경우.

---

## Verum vs Go / Java / Kotlin / 서버용 Swift / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum은 이들과 직접 경쟁하지 않습니다. 이러한 언어들은 빠른 반복, 관리형 런타임, 광범위한 생태계, 산업용 도구 등 다른 우선순위를 겨냥합니다. Verum은 초기 학습이 더 어렵고 작성 속도도 느립니다.

핵심 질문은 함께 배포하는 불변식(invariant)이 그 학습 비용을 감수할 가치가 있는지 여부입니다. 검증되지 않은 CRUD 서비스가 검증된 CRUD 서비스보다 치명적으로 나쁜 것은 아닙니다. 반면 검증되지 않은 합의(consensus) 알고리즘은 *치명적일 수 있습니다*. 상황에 맞게 선택하시기 바랍니다.

---

## Verum이 적합한 경우 {#when-verum-is-the-right-call}

- **안전 필수 시스템**: 커널, 하이퍼바이저, 암호, 합의 알고리즘, 트랜잭션 처리기.
- **하나의 off-by-one 오류가 CVE로 이어지는 프로토콜 구현**.
- **출시 속도보다 정확성이 우선인 금융 시스템**.
- **실제 컴파일 성능과 실제 증명이 *모두* 필요한 연구 프로젝트**.
- **형태 불변식(shape invariant)이 핵심 기반인 데이터 파이프라인과 ETL**([cookbook/shape-safe](/ko/docs/cookbook/shape-safe) 참고).
- **현재 `// SAFETY: ...`를 작성하면서 솔버가 이를 검사해 주기를 바라는 모든 곳.**

## Verum이 적합하지 않은 경우 {#when-verum-is-the-wrong-call}

- Verum 생태계에 아직 존재하지 않는 크레이트/패키지가 필요하며 포팅 비용이 지나치게 큰 경우.
- 팀이 정제 타입을 기반으로 추론할 준비가 되어 있지 않은 경우(건너뛸 수는 있지만 가치의 절반이 사라집니다).
- 도메인의 정확성 예산이 학습 투자를 정당화하지 않는 경우(빠른 프로토타입, 스크립트, 일회성 도구).
- .NET / JVM / JS 플랫폼에 특화된 관리형 런타임 기능이 필요한 경우.

---

## 함께 보기 {#see-also}

- **[엔지니어링 원칙](/ko/docs/foundations/principles)** — Verum이 강제하는 열 가지 엔지니어링 원칙.
- **[의미론적 정직성](/ko/docs/foundations/semantic-honesty)** — 표준 라이브러리를 형성하는 명명 철학.
- **[점진적 검증](/ko/docs/foundations/gradual-verification)** — Verum을 Rust 및 Coq 모두와 구분 짓는 13가지 전략 사다리.
- **[Rust / TypeScript / Go에서 마이그레이션하기](/ko/docs/migrating/from-rust)** — 구체적인 변환 가이드.
