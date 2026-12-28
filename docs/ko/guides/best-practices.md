---
sidebar_position: 3
title: 모범 사례
description: 표준 라이브러리와 프로덕션 Verum 코드가 수렴하는 패턴입니다.
locale: "ko"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/ko/docs/guides/best-practices"
---

# 모범 사례 {#best-practices}

숙련된 사용자들이 자연스럽게 수렴하는 관용구와 구성 원칙입니다.
간결하고 명확한 이유와 함께 정리했습니다.

## 빠른 시작 {#quick-start}

작은 정제 타입(`PositiveLimit`)으로 경계 불변식을 모델링하고, 타입이 지정된
도메인 오류 합 타입(`ParseFailure`)을 반환하여 패닉 없이 오류를 명시적으로 처리합니다:

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## 문제별 Verum 관용구 {#problem-to-idiom}

| 문제 | 관용적인 Verum 구문 | 더 알아보기 |
|---|---|---|
| 경계에서 도메인 불변식 강제 | 정제 타입 (`Int { self > 0 }`) + 뉴타입 | [쿡북 → 정제 타입](/ko/docs/cookbook/refinements) |
| 타입이 지정된 오류를 깔끔하게 전파 | `Result<T, E>` + `?` + `throws(...)` | [언어 → 오류 처리](/ko/docs/language/error-handling) |
| 모킹 가능한 DB / Logger / Clock 주입 | `context` + `using [...]` + `provide` | [언어 → 컨텍스트 시스템](/ko/docs/language/context-system) |
| 정리가 보장되는 동시성 태스크 실행 | `nursery { spawn ... }` + `join_all` | [표준 라이브러리 → `core.async`](/ko/docs/stdlib/async) |
| 수명 주석 없이 공유 상태 안전하게 유지 | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [쿡북 → 참조](/ko/docs/cookbook/references) |
| 법칙 및 경계 사례를 체계적으로 테스트 | `tests/` 아래의 `@test`, `@test_case`, `@property` | [도구 → 테스팅](/ko/docs/tooling/testing) |
| 핵심 불변식을 철저하게 증명 | `requires` / `ensures` / `invariant` + `verum verify` | [검증 → 계약](/ko/docs/verification/contracts) |

## 도메인을 먼저 모델링한 뒤 데이터를 모델링합니다 {#model-your-domain-then-your-data}

Verum은 정제 타입, 합 타입, 레코드, 뉴타입(newtype)을 제공합니다.
새 도메인을 설계할 때는 이 순서대로 사용합니다.

1. **정제 타입**은 불변식을 포착합니다:
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **합 타입**은 빠짐없이 처리해야 하는 대안을 포착합니다:
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **레코드**는 이름 있는 필드를 묶습니다:
   `type User is { id: UserId, name: Text, email: Text };`.
4. **뉴타입**은 구조적으로 동일한 원시 타입을 구분합니다:
   `type UserId is (Int) { self > 0 };`.

뉴타입으로 해결할 수 있는 자리에 일반 `Int` / `Text`를 그대로 쓰지 않습니다.

## 유효하지 않은 상태를 표현 불가능하게 만듭니다 {#make-invalid-states-unrepresentable}

컴파일러는 타입으로 표현된 실수만 막아낼 수 있습니다. 방어적인
런타임 검사를 타입 수준의 인코딩으로 바꿉니다:

```verum
// 약한 설계 — 모든 호출자가 검사를 기억해야 함
fn process(user: User, is_authenticated: Bool) { ... }

// 강한 설계 — 타입 자체가 검사가 완료되었음을 표현함
fn process(user: AuthenticatedUser) { ... }
```

## 정제 조건을 작게 유지합니다 {#keep-refinements-small}

짧고 결정 가능한 술어는 SMT 솔버에서 밀리초 단위로 처리되지만,
한정사(quantifier), 문자열 조작, 매개변수 간 참조가 뒤섞인 복잡한 술어는
수 초가 걸릴 수 있습니다. 정제 조건이 커지면 이름 있는 순수(pure) 보조 술어로
추출합니다 — 증명 조각을 재사용하고 솔버 속도를 높일 수 있습니다.

## `@verify(static)`으로 시작하고 효과가 있는 곳에 수준을 높입니다 {#start-with-verify-static-upgrade-where-it-pays}

`application`과 `systems` 프로파일은 기본적으로 `@verify(runtime)`을 사용하며
(`verum verify`를 호출할 때 `[verify].default_strategy`의 기본값은 `"formal"`입니다),
SMT 없이 빠른 컴파일 타임 데이터플로우/CBGR 검사를 원한다면 `@verify(static)`을
선택적으로 적용합니다. 계약이 실제로 값에 대해 추론해야 하는 함수에는 `@verify(formal)`을
사용하고, 암호화, 프로토콜 불변식, 커널처럼 안전성이 중요한 코드에는
`@verify(thorough)`를 사용합니다.

## 구조화된 동시성을 우선합니다 {#prefer-structured-concurrency}

호출자가 반환하기 전에 완료되어야 하는 `spawn`은 모두 `nursery` 안에
둡니다. 메트릭 발행기나 장기 실행 루프 같은 fire-and-forget 태스크는
`Supervisor` 아래에 둡니다. 단독 `spawn`은 아주 짧게 실행되고 완료 여부에
관심이 없는 작업에만 사용합니다.

## 컨텍스트를 타입 시그니처의 일부로 만듭니다 {#make-contexts-part-of-the-type-signature}

함수가 `Database`를 사용한다면 `using [Database]`로 명시합니다.
"전역 설정" 뒤에 숨기지 않습니다. 컴파일러는 이 선언을 `spawn`과 `.await`
전반에 전파하며, 테스트에서는 별도의 모킹 프레임워크 없이도 모의 객체를
`provide`할 수 있습니다.

자주 쓰는 컨텍스트 묶음은 `using Name = [...]`로 그룹화합니다:

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## `&T`, `&checked T`, `&unsafe T` 순으로 선호합니다 {#prefer-t-to-checked-t-to-unsafe-t}

- **기본값은 `&T`입니다.** 이스케이프 분석이 대부분의 참조를 자동으로 승격합니다.
- **`< 15 ns`의 CBGR 검사조차** 중요하고 검사를 생략할 수 있음을 컴파일러가
  증명해 주길 원할 때는 **명시적으로 `&checked T`를 요청합니다.**
- FFI나 원시 연산이 필요할 때만 **`&unsafe T`를 사용하며**, 반드시
  `// SAFETY: ...` 주석을 함께 작성합니다.

## `Result<T, E>`를 반환하고 `?`로 전파합니다 {#return-result-propagate-with}

복구 가능한 오류에서 패닉을 일으키지 않습니다. 잘못된 입력에 패닉을
발생시키는 라이브러리는 `Result`를 반환하는 라이브러리보다 조합하기 어렵습니다.

## 라이브러리 경계에는 타입이 지정된 오류 합 타입을 사용합니다 {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

호출자가 `match`로 정확하게 분기할 수 있으며, 하위 구현이 변경되어도
호출 지점의 오류 처리가 깨지지 않습니다.

## 센티널 값 대신 `Maybe`를 적극 활용합니다 {#embrace-maybe-over-sentinel-values}

자리 표시자 값으로 `-1`, `""`, 또는 `List.new()`를 쓰는 것보다 `Maybe.None`이
훨씬 명확합니다. 컴파일러가 처리를 강제하는 반면 센티널 값은 쉽게 망가집니다.

## 함수를 짧게 유지하고 과감히 분리합니다 {#keep-functions-short-extract-ruthlessly}

Verum의 상세한 타입 시그니처는 긴 함수를 다루기 버겁게 만듭니다. 이는
의도된 설계로, 조합 가능한 작은 단위로 쪼개도록 유도합니다. 계약이
명확히 드러나는 함수를 목표로 하고, 타입 시스템이 스스로 문서 역할을 하도록 합니다.

## 인덱스 기반 루프보다 이터레이터를 선호합니다 {#prefer-iterators-to-index-based-loops}

```verum
// 피해야 할 방식
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// 권장하는 방식
for x in xs.iter() {
    process(x);
}
```

이터레이터는 조합 가능하고 경계 안전성이 보장되며, 리팩터링 없이도
병렬 및 지연 평가 변형으로 전환할 수 있습니다.

## `@test` 스위트는 `tests/` 아래에 정리하여 작성합니다 {#write-test-near-the-code-under-test}

`verum test`는 `tests/` 아래의 `.vr` 파일에서 최상위 `@test`, `@test_case`,
`@property` 함수를 재귀적으로 탐색합니다(`src/` 내부의 인라인 `@cfg(test)`
모듈은 `verum test`가 탐색하지 않습니다). `tests/` 내부에 `src/` 모듈 구조를
그대로 반영하여(예: `src/date.vr`에 대응하는 `tests/date_test.vr`)
프로덕션 소스에 테스트 전용 헬퍼를 섞지 않고도 단위 테스트를 쉽게 찾을 수
있도록 유지합니다.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## 대수적 성질이 있는 모든 코드에는 속성 테스트를 작성합니다 {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Verum의 테스트 러너에는 속성 기반 테스트가 내장되어 있습니다. 자료구조 불변식,
파서 왕복(round-trip) 변환 등 수학적 항등식이 명세인 모든 곳에 활용합니다.

## `@bench` 하네스는 측정 대상에 집중하여 작성합니다 {#keep-bench-harnesses-focused}

`verum bench`는 `benches/`, `tests/`, `src/` 아래에서 인수 없는 `@bench`
함수를 탐색합니다(`benches/`에 두면 벤치마크 설정을 라이브러리 코드와
분리할 수 있습니다):

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

`verum bench`로 실행합니다. 벤치마크는 의미 있게 유지합니다: 생성자 비용을
측정하려는 경우가 아니라면 생성자 호출이 과도한 코드를 비교하지 않습니다.

## 문서는 일급 산출물입니다 {#documentation-is-a-first-class-deliverable}

모든 `public` 항목에 `///` 문서를 작성합니다. 시그니처만으로 자명하지
않은 경우 짧은 예제를 포함합니다. 문서 생성기(`verum doc`)가 이를
추출하여 탐색 가능한 사이트로 만듭니다.

## cog 구성하기 {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # 공개 API 재내보내기
│   ├── types.vr           # 핵심 타입
│   ├── parser.vr          # 파일당 하나의 개념
│   ├── serde.vr
│   └── internal/          # 비공개 헬퍼
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## 명명 원칙 — 우선순위 순 {#naming-surface-in-order}

1. **명사** — `User`, `Request`, `Connection`.
2. **형용사** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **동사** — `process`, `validate`, `connect`.
4. **부사** (드물게 사용) — `eagerly_collect`, `lazily_map`. 비용이 적은
   변형과 큰 변형을 모두 유지할 가치가 있을 때만 사용합니다.

## 과도하게 매개변수화하지 않습니다 {#don-t-over-parameterise}

`Collection<Display + Hash + Ord>`를 받는 함수는 아마 너무 많은 일을
하고 있을 가능성이 높습니다. 다형성이 실제로 값을 하기 전까지는 구체 타입을
우선합니다. 구체적인 호출자가 두 곳 이상 생겼을 때 제네릭을 추가합니다.

## 프로파일링 후에 최적화합니다 {#optimise-after-profiling}

`verum profile`과 `verum bench`가 기준이 됩니다. 측정하기 전에 수동으로
최적화하지 마세요 — CBGR(권한 기반 세대 참조) 이스케이프 분석은 놀라울 정도로
뛰어나고 LLVM은 그보다 더 뛰어납니다. 이 조합은 흔히 사람이 직접 작성한
"빠른" 코드를 능가합니다.

## 함께 보기 {#see-also}

- **[스타일 가이드](/ko/docs/guides/style-guide)** — 더 세부적인
  규칙.
- **[정제 패턴](/ko/docs/cookbook/refinements)**.
- **[Nursery](/ko/docs/cookbook/nursery)**.
