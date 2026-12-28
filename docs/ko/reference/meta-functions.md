---
sidebar_position: 9
title: 메타 함수
description: "@ 접두사 컴파일 타임 함수 및 표현식 위치 컴파일러 기본 연산의 전체 레지스트리."
locale: "ko"
canonicalId: "reference/meta-functions"
canonicalSha256: "406e611dce96666a"
slug: "/ko/docs/reference/meta-functions"
---

# 메타 함수 {#meta-functions}

Verum은 선언 속성(`@derive(Clone)`), 사용자 정의 매크로(`@sql_query("...")`), 그리고 이 문서에서 다루는 표현식 위치의 **메타 함수(meta functions)** 등 컴파일 타임 및 컴파일러 내장 구문에 일관되게 `@` 접두사를 사용합니다. 언어 어디에도 Rust 스타일의 `!` 접미사는 존재하지 않습니다.

컴파일러는 표현식 위치의 모든 `@name(...)` 호출을 파서(`verum_fast_parser`), 타입 검사기(`verum_types`), 그리고 VBC(Verum 바이트코드) 코드 생성기(`verum_vbc`)가 공유하는 단일 권위 있는 레지스트리(`crates/verum_ast/src/meta_fn.rs::REGISTRY`)를 기준으로 검증합니다.

## 멘탈 모델과 문법 {#mental-model-and-grammar}

문법은 `meta_function_name` 아래에 21개의 핵심 메타 함수 이름을 직접 열거하며, 나머지 등록된 표현식 위치 형식들은 `meta_call`을 통해 표현식 위치에 도달합니다:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

컴파일 타임 구성, 토큰 문자열화, 다형성 수치 연산을 결합한 최소 예시입니다:

```verum
fn main() {
    let label = @stringify(x + 2 * y);          // "x + 2 * y"
    let greeting = @concat("Hello, ", "Verum"); // "Hello, Verum"
    let best = @max(12, 42);                    // 42 (Int)
    let is_64 = @cfg(target_pointer_width = "64");

    print(f"{greeting} ({label}, max={best}, 64-bit={is_64})");
}
```

### 레지스트리 강제 및 진단 {#registry-enforcement-and-diagnostics}

표현식 위치의 모든 `@name(...)`은 타입 추론이 결과 타입을 할당하기 전에 `verum_ast::meta_fn::REGISTRY`(및 열린 `@builtin_*` 네임스페이스)를 기준으로 검사됩니다. 어떤 것도 조용히 `Unit`이나 `nil`로 통과되지 않습니다.

| 코드 | 조건 | 예시 |
|------|-----------|---------|
| `E0410` | 알 수 없는 메타 함수(치명적 컴파일 오류): `@name`이 `verum_ast::meta_fn::REGISTRY`에도, `@builtin_*`에도, 스코프 내의 `meta` 선언에도 존재하지 않습니다. 편집 거리 3 이내인 경우 "did you mean" 제안을 포함합니다. | `@zzznotathing(1)` |
| `E0441` | `@name`이 모듈에 선언된 `meta` 매크로와 일치하지만, 표현식 수준의 매크로 확장이 아직 로워링(lowering)되지 않았습니다. | `@my_macro(1)` |
| `E0442` | `@name`이 `Status::Unimplemented`로 등록되어 있습니다(언어에 예약되어 있으나 로워링이 존재하지 않음). `nil`을 반환하는 대신 이름으로 거부됩니다. | `@type_name(Int)` |
| `E0443` | 인자 개수가 등록된 `Arity` 계약(`Exact`, `Range`, 또는 `AtLeast`)을 위반합니다. | `@abs(1, 2, 3)` 또는 `@abs()` |
| `E0444` | 인자 종류가 등록된 `ArgKind` 계약(`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`)을 위반하거나, 큐비컬 타입 마커가 값 위치에 사용되었습니다. | `@sqrt("text")` 또는 `@intrinsic(foo)` |
| `E0445` | 프로그램 자체의 `@error("...")` 호출로 인해 발생한 컴파일 타임 진단입니다. | `@error("unsupported target")` |
| `E0446` | 항수(arity)가 0이 아닌 메타 함수를 괄호 없이 단독 이름으로 지정했습니다(일급 값으로 전달할 수 없으며, 람다로 감싸야 합니다). | `integrate(@sin, 0.0, 3.14, 1000)` |

:::info{title="단독 @name vs @name()"}

항수가 0인 메타 함수(`@file`, `@line`, `@column`, `@module`, `@function`, `@builtin_i0`, `@builtin_i1`)는 괄호를 쓰거나 생략해서 작성할 수 있습니다. `@file`과 `@file()`은 동일합니다.

0이 아닌 고정 항수를 가진 메타 함수는 함수 값으로 단독 전달할 수 없습니다. 람다로 감싸서 전달하십시오:

```verum
// E0446으로 거부됨:
// integrate(@sin, 0.0, 3.14159265, 100000)

// 유효함:
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

:::

## 컴파일 타임 평가와 큐비컬 구간 {#compile-time-evaluation-and-cubical-intervals}

### `@const(expr, ...)` {#const-expr}

- **항수:** `AtLeast(1)` (`[Any]`) · **문법 목록:** 예 · **상태:** 구현됨

배열 크기나 상수 선언처럼 상수 평가가 요구되는 컨텍스트에서 표현식의 컴파일 타임 평가를 강제합니다. `@const`는 컴파일 타임 값 로워링을 요구하며, VBC 코드 생성 이전에 구체화할 수 없는 표현식은 거부됩니다.

```verum
const MAX_WINDOW: Int = @const(128 * 16);
type Buffer is [Byte; @const(64 * 4)];
```

### 큐비컬 구간 기본 연산 {#cubical-interval-primitives}

등록된 6개의 구간 연산은 검사된 `Interval` 피연산자를 받아 큐비컬 타입 커널에서 실행됩니다:

| 함수 | 항수 | 인자 | 반환 | 상태 |
|----------|-------|-----------|---------|--------|
| `@builtin_i0()` | `Exact(0)` | — | `Interval` | 구현됨 |
| `@builtin_i1()` | `Exact(0)` | — | `Interval` | 구현됨 |
| `@builtin_interval_rev(i)` | `Exact(1)` | `[Interval]` | `Interval` | 구현됨 |
| `@builtin_interval_meet(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 구현됨 |
| `@builtin_interval_join(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Interval` | 구현됨 |
| `@builtin_interval_eq(i, j)` | `Exact(2)` | `[Interval, Interval]` | `Bool` | 구현됨 |

- `@builtin_i0`과 `@builtin_i1`은 구간의 끝점 `0`과 `1`을 생성합니다.
- `@builtin_interval_rev(i)`는 끝점 반전(`1 - i`)을 계산합니다.
- `@builtin_interval_meet(i, j)`와 `@builtin_interval_join(i, j)`는 드 모르간(De Morgan) 격자 하한(`i ∧ j`)과 상한(`i ∨ j`)을 계산합니다.
- `@builtin_interval_eq(i, j)`는 두 구간 항의 동등성을 비교합니다.

### 빈 면 위의 `Glue` {#empty-face-glue}

`@builtin_glue_empty(@builtin_i0, family, evidence, base)`는 `Glue<A>(@builtin_i0, family, evidence)` 타입의 값을 생성합니다. 기본 끝점을 직접 전달하십시오. `i0`라는 이름의 변수로는 해당 면이 비어 있음을 확립할 수 없습니다. 컴파일러는 `family: pure fn(Interval) -> Type`, `evidence: fn(i: Interval) -> Equiv<family(i), A>`(여기서 `core.math.hott.I`는 `Interval`의 표준 라이브러리 별칭), 그리고 `base: A`를 검사합니다. 이 면 위에는 벽(wall)이 없으므로 동치 사상(equivalence map)은 실행되지 않습니다.

반복된 투영(projection)은 동일한 base를 반환할 수 있습니다. 소유권을 보존하기 위해 `@builtin_glue_empty`는 아핀(affine) base나 배타적 대여(exclusive borrow)를 `E405`로 거부합니다.

`@builtin_unglue(g)`는 검사된 값 `g`에 저장된 타입 `A`의 전역 base를 반환합니다. `Glue`가 아닌 값을 전달하면 `E0444`가 발생합니다. 이 런타임 규칙은 비어 있지 않은 면 위에 그래프를 구성하거나 커널에 검사되지 않은 `Glue` 항을 허용하지 않습니다.

### 열린 `@builtin_*` 네임스페이스 {#the-open-builtin-namespace}

`@builtin_*` 네임스페이스는 위의 등록된 구간 및 `Glue` 연산을 포함합니다. `REGISTRY`에 항목이 없는 이름의 경우, 컴파일러는 표준 라이브러리 선언과 전용 타이핑 규칙을 사용합니다. 다음 큐비컬 연산들은 자체 규칙을 가집니다.

- `@builtin_hcomp(phi, walls, base)` — 구간 범위 `phi: Interval`, 벽 패밀리 `Interval -> A`, 그리고 기본 증인 `base: A`에 대한 동질 합성(homogeneous composition, 인자 3개).
- `@builtin_path_app(p, i)` — 큐비컬 `Path` `p`를 `i: Interval`에 적용합니다(인자 2개).
- `@builtin_transport(p, x)` — 타입 경로 `p`를 따라 `x`를 수송(transport)합니다(인자 2개).

큐비컬 **타입** 마커(예: 타입 수준 `@builtin_*` 별칭 대상)를 값 위치에 사용하면 `E0444`로 거부됩니다.

## 컴파일 타임 진단 {#compile-time-diagnostics}

### `@error("msg")` {#error-msg}

- **항수:** `Exact(1)` (`[TextLiteral]`) · **문법 목록:** 예 · **상태:** 구현됨

리터럴 메시지를 포함한 컴파일 타임 오류(`E0445`)를 발생시키고 컴파일을 중단합니다. 인자는 반드시 텍스트 리터럴이어야 합니다(그렇지 않으면 `E0444`).

```verum
@cfg(target_endian = "big")
@error("this cog requires a little-endian target");
```

### `@warning("msg")` {#warning-msg}

- **항수:** `Exact(1)` (`[TextLiteral]`) · **문법 목록:** 예 · **상태:** 구현됨

리터럴 메시지를 포함한 컴파일 타임 경고를 출력하고 컴파일을 계속 진행하며, 값은 `()`로 평가됩니다. 인자는 반드시 텍스트 리터럴이어야 합니다.

```verum
@warning("deprecated configuration flag enabled");
```

## 토큰 조작 {#token-manipulation}

### `@stringify(expr)` {#stringify-expr}

- **항수:** `Exact(1)` (`[Any]`) · **문법 목록:** 예 · **상태:** 구현됨

`expr`을 평가하지 않고 `expr`의 포맷된 소스 텍스트를 컴파일 타임 `Text` 상수로 반환합니다.

```verum
let lhs: Text = @stringify(x + 2 * y);  // "x + 2 * y"
```

### `@concat(a, b, ...)` {#concat-a-b}

- **항수:** `AtLeast(0)` (`[Any]`) · **문법 목록:** 예 · **상태:** 구현됨

0개 이상의 리터럴 인자를 컴파일 타임에 단일 `Text` 상수로 접습니다(fold). 인자가 0개인 `@concat()`도 유효하며 빈 문자열 `""`로 평가됩니다. 리터럴이 아닌 인자는 로워링 시점에 거부됩니다.

```verum
const EMPTY: Text = @concat();
const GREETING: Text = @concat("Hello, ", "world!");
```

## 빌드 구성 {#build-configuration}

### `@cfg(predicate)` {#cfg-predicate}

- **항수:** `Exact(1)` (`[CfgPredicate]`) · **문법 목록:** 예 · **상태:** 구현됨

`CfgEvaluator`를 통해 컴파일 타임 구성 술어(predicate)를 평가하고 `Bool` 상수를 생성합니다. 지원되는 술어 형식은 다음과 같습니다:

- 기능 플래그: `@cfg(feature = "async")`
- 대상 OS / 아키텍처 / 포인터 너비 / 엔디안: `@cfg(target_os = "linux")`, `@cfg(target_arch = "aarch64")`, `@cfg(target_pointer_width = "64")`
- 플랫폼 패밀리 / 모드: `@cfg(unix)`, `@cfg(windows)`, `@cfg(debug)`, `@cfg(test)`
- 조합기: `@cfg(all(unix, feature = "tls"))`, `@cfg(any(debug, test))`, `@cfg(not(windows))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

선언 또는 블록 속성으로 사용될 때, `@cfg`는 비활성 항목, 메서드, 배리언트 케이스, 페이로드 필드, 그리고 문장 블록을 타입 검사 전에 제외합니다. [속성](/ko/docs/language/attributes#conditional-compilation-cfg) 및 [속성 레지스트리](/ko/docs/reference/attribute-registry#conditional-compilation)를 참조하십시오.

## 소스 위치 {#source-location}

다섯 개의 소스 위치 메타 함수는 모두 인자를 받지 않으며(`Exact(0)`), `meta_function_name`에 나열되어 있고, 단독 형태(`@file`)나 호출 형태(`@file()`) 모두로 작성할 수 있습니다.

:::caution{title="@file, @line, @column의 현재 코드 생성 출력"}

`@module()`과 `@function()`은 감싸고 있는 모듈 경로와 함수 이름을 생성합니다. `@line()`과 `@column()`은 현재 `0`으로 평가되며, 호출별 소스 위치가 아직 VBC 코드 생성으로 전달되지 않아 `@file()`은 감싸고 있는 모듈 접두사를 반환합니다.

:::

### `@file()` {#file}

현재 소스 위치 파일 식별자를 `Text`로 반환합니다.

```verum
print(f"logged from {@file()}");
```

### `@line()` {#line}

소스 줄 번호를 `Int`로 반환합니다.

```verum
print(f"at line {@line()}");
```

### `@column()` {#column}

1부터 시작하는 소스 열 번호를 `Int`로 반환합니다.

### `@module()` {#module}

현재 모듈의 점(.)으로 구분된 경로를 `Text`로 반환합니다(예: `"cog.net.server"`).

```verum
let here: Text = @module();  // "cog.net.server"
```

### `@function()` {#function}

감싸고 있는 함수의 단순 이름을 `Text`로 반환합니다.

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);  // "handle"
    process(req)
}
```

## 수치 연산 {#numeric}

14개의 수치 메타 함수는 단일 VBC 명령어로 직접 로워링됩니다. 이들은 `meta_call`을 통해 표현식 위치에 들어가며, 모두 고정 항수와 수치 인자 검사를 갖추고 구현되어 있습니다.

5개는 **`Numeric`에 대해 다형적**(`Int` 또는 `Float`)입니다. 모든 인자가 `Int`이면 결과는 `Int`이고, 어느 하나라도 `Float`이면 결과는 `Float`로 확장됩니다:

| 함수 | 항수 | 인자 | 반환 | 상태 |
|----------|-------|-----------|---------|--------|
| `@abs(x)` | `Exact(1)` | `[Numeric]` | `Int` 또는 `Float` | 구현됨 |
| `@min(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 또는 `Float` | 구현됨 |
| `@max(a, b)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 또는 `Float` | 구현됨 |
| `@clamp(v, lo, hi)` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | `Int` 또는 `Float` | 구현됨 |
| `@pow(base, exp)` | `Exact(2)` | `[Numeric, Numeric]` | `Int` 또는 `Float` | 구현됨 |

9개는 **`Float` 입력, `Float` 출력**입니다(정수 인자는 강제 변환됩니다):

| 함수 | 항수 | 인자 | 반환 | 상태 |
|----------|-------|-----------|---------|--------|
| `@sqrt(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@sin(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@cos(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@tan(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@log(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@exp(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@floor(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@ceil(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |
| `@round(x)` | `Exact(1)` | `[Float]` | `Float` | 구현됨 |

```verum
let a = @abs(0 - 5);         // 5 (Int)
let b = @min(3, 7);          // 3 (Int)
let c = @max(3, 7);          // 7 (Int)
let d = @clamp(9, 1, 5);     // 5 (Int)
let e = @pow(2, 3);          // 8 (Int)

let r = @sqrt(4.0);          // 2.0 (Float)
let f = @floor(1.7);         // 1.0 (Float)
let g = @ceil(1.2);          // 2.0 (Float)
let h = @round(1.5);         // 2.0 (Float)

// 다형성 Int 점화식:
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

## 백엔드 탈출구 {#backend-escape-hatches}

이 저수준 형식들은 VBC, 인라인 어셈블리, LLVM, 또는 MLIR을 직접 대상으로 합니다. 애플리케이션 코드는 일반 표준 라이브러리 함수를 우선 사용해야 하며, 이 이름들은 주로 `core/` 및 저수준 시스템 코드를 위해 존재합니다.

| 함수 | 항수 | 인자 | 반환 | 상태 | 비고 |
|----------|-------|-----------|---------|--------|-------|
| `@intrinsic(name, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 내장 함수에서 추론 | 구현됨 | 명명된 VBC 내장 함수를 디스패치합니다. 첫 번째 인자는 반드시 텍스트 리터럴이어야 합니다(단독 식별자 시 `E0444`). |
| `@vbc(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | 컨텍스트에서 추론 | 구현됨 | 단독 opcode 식별자로 VBC 내장 함수를 방출합니다(`core/math/`에서 사용). 첫 번째 인자는 반드시 식별자여야 합니다. |
| `@asm(template, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | `()` | 구현됨 | 인라인 어셈블리 / 배리어 문장(예: `@asm("lfence")`). 순차 실행 Tier 0 인터프리터에서는 아무 작업도 하지 않고 `()`로 평가되며, 네이티브 방출은 Tier 1을 대상으로 합니다. |
| `@llvm(ir, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 컨텍스트에서 추론 / `()` | 구현됨 | 표현식 위치의 LLVM 백엔드 탈출구로, Tier 0에서는 `()`로 평가됩니다. |
| `@llvm_only(reason, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | 컨텍스트에서 추론 / `()` | 구현됨 | 보통 선언 속성(`@llvm_only(reason = "...")`)으로 작성되지만, `@llvm`과 동일한 로워링으로 표현식 위치에서도 허용됩니다. |
| `@vbc_raw(OPCODE, ...)` | `AtLeast(1)` | `[Ident, Any]` | — | **미구현** (`E0442`) | 예약됨; 호출 시 거부됩니다. |
| `@mlir(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **미구현** (`E0442`) | 예약됨; 호출 시 거부됩니다. |
| `@mlir_typed(op, ...)` | `AtLeast(1)` | `[TextLiteral, Any]` | — | **미구현** (`E0442`) | 예약됨; 호출 시 거부됩니다. |
| `@with_params(...)` | `AtLeast(1)` | `[Any]` | — | **미구현** (`E0442`) | 예약됨; 호출 시 거부됩니다. |

## 런타임 인트로스펙션 {#runtime-introspection}

| 함수 | 항수 | 인자 | 반환 | 상태 | 비고 |
|----------|-------|-----------|---------|--------|-------|
| `@get_tag(variant)` | `Exact(1)` | `[Any]` | `Int` | 구현됨 | VBC `GetTag`를 통해 합 타입 값의 판별자 태그 인덱스를 추출합니다. |
| `@has_gpu()` | `Exact(0)` | — | — | **미구현** (`E0442`) | 예약됨; 호출 시 거부됩니다. |

## 오류 처리와 비동기 {#error-handling-and-async}

| 함수 | 항수 | 인자 | 반환 | 상태 | 비고 |
|----------|-------|-----------|---------|--------|-------|
| `@catch(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 구현됨 | VBC `TryBegin`/`TryEnd` 경계 안에서 `expr`을 평가하여(인자 없는 클로저가 주어지면 호출), `Result.Ok(v)` 또는 `Result.Err(exc)`를 반환합니다. |
| `@catch_cbgr_violation(expr)` | `Exact(1)` | `[Any]` | `Result<T, E>` | 구현됨 | `expr` 또는 인자 없는 클로저에서 발생한 CBGR 메모리 안전성 위반을 `Result.Err(...)`로 포착합니다. |
| `@block_on(expr)` | `Exact(1)` | `[Any]` | `T` | 구현됨 | Tier 0에서 비동기 표현식을 동기적으로 실행하고 결과를 생성합니다. |
| `@timeout(expr [, dur])` | `Range(1, 2)` | `[Any, Any]` | `T` | 구현됨 | 1개 또는 2개의 인자를 받습니다(`nursery @timeout(100.ms) { ... }`와 같은 1인자 너서리 수정자 및 2인자 호출 형식 모두로 사용); 평가된 첫 번째 인자를 반환합니다. |

## 메모리와 CBGR(권한 기반 세대 참조) {#memory-and-cbgr}

| 함수 | 항수 | 인자 | 반환 | 상태 | 비고 |
|----------|-------|-----------|---------|--------|-------|
| `@forget(val)` | `Exact(1)` | `[Any]` | `()` | 구현됨 | `val`의 소유권을 이전하고 소멸자 실행을 억제합니다. |
| `@ref_eq(a, b)` | `Exact(2)` | `[Any, Any]` | `Bool` | 구현됨 | 참조/포인터 동일성(`CmpI::Eq`)을 검사합니다. |
| `@get_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 구현됨 | 참조가 보유한 CBGR 세대 값을 읽습니다. |
| `@get_stored_generation(r)` | `Exact(1)` | `[Any]` | `Int` | 구현됨 | 할당 헤더에 저장된 CBGR 세대 값을 읽습니다. |

## 컬렉션과 언래핑 {#collections-and-unwrapping}

| 함수 | 항수 | 인자 | 반환 | 상태 | 비고 |
|----------|-------|-----------|---------|--------|-------|
| `@unwrap(expr)` | `Exact(1)` | `[Any]` | `T` | 구현됨 | `Maybe<T>` 또는 데이터를 담은 배리언트의 페이로드 필드 0을 추출하며, 값이 없으면 패닉합니다. |
| `@list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<T>` | 구현됨 | 선택적 용량 힌트를 사용하여 빈 `List<T>`를 할당합니다. |
| `@byte_list_with_capacity([n])` | `Range(0, 1)` | `[Numeric]` | `List<Byte>` | 구현됨 | 빈 패킹 바이트 `List<Byte>`를 할당합니다(요소당 1바이트; 생략 시 기본 용량은 16). |

## 타입 인트로스펙션 {#type-introspection}

:::caution{title="예약됨 및 거부됨 (E0442)"}

아래의 표현식 위치 타입 인트로스펙션 메타 함수 13개는 모두 `verum_ast::meta_fn::REGISTRY`에 `Status::Unimplemented`로 등록되어 있습니다. 표현식 위치에서 이 중 하나라도 호출하면 `nil`을 반환하는 대신 메타 함수 이름을 명시한 `E0442` 오류로 거부됩니다:

```verum
let name = @type_name(Int);
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

크기, 정렬, 스트라이드, 타입 이름, 타입 ID를 얻으려면 [타입 속성](/ko/docs/language/type-properties)(`T.size`, `T.alignment`, `T.stride`, `T.name`, `T.id`)을 사용하십시오. `meta fn` 선언 내부에서는 `TypeInfo` 메타 컨텍스트(`core.meta.contexts.TypeInfo`)를 사용하십시오.

:::

타입을 받는 모든 형식은 제네릭 타입 인자가 아니라 괄호 안의 **위치 인자(positional argument)**로 타입을 전달합니다(`@type_name(T)`, `@fields_of(T)`, `@size_of(T)`).

| 함수 | 항수 | 인자 | 문법 목록 | 의도된 반환 타입 | 상태 |
|----------|-------|-----------|--------------|-----------------|--------|
| `@type_name(T)` | `Exact(1)` | `[TypeName]` | 예 | `Text` (`T.name` 권장) | **미구현** (`E0442`) |
| `@type_fields(T)` | `Exact(1)` | `[TypeName]` | 예 | `List<(Text, Type)>` | **미구현** (`E0442`) |
| `@type_of(expr)` | `Exact(1)` | `[Any]` | 예 | `Type` | **미구현** (`E0442`) |
| `@fields_of(T)` | `Exact(1)` | `[TypeName]` | 예 | `List<(Text, Type)>` | **미구현** (`E0442`) |
| `@variants_of(T)` | `Exact(1)` | `[TypeName]` | 예 | `List<(Text, Type)>` | **미구현** (`E0442`) |
| `@field_access(val, "name")` | `Exact(2)` | `[Any, TextLiteral]` | 예 | 필드 표현식 | **미구현** (`E0442`) |
| `@is_struct(T)` | `Exact(1)` | `[TypeName]` | 예 | `Bool` | **미구현** (`E0442`) |
| `@is_enum(T)` | `Exact(1)` | `[TypeName]` | 예 | `Bool` | **미구현** (`E0442`) |
| `@is_tuple(T)` | `Exact(1)` | `[TypeName]` | 예 | `Bool` | **미구현** (`E0442`) |
| `@implements(T, Protocol)` | `Exact(2)` | `[TypeName, TypeName]` | 예 | `Bool` | **미구현** (`E0442`) |
| `@size_of(T)` | `Exact(1)` | `[TypeName]` | 아니오 | `Int` (`T.size` 사용) | **미구현** (`E0442`) |
| `@align_of(T)` | `Exact(1)` | `[TypeName]` | 아니오 | `Int` (`T.alignment` 사용) | **미구현** (`E0442`) |
| `@type_id(T)` | `Exact(1)` | `[TypeName]` | 아니오 | `Int` (`T.id` 사용) | **미구현** (`E0442`) |

### 의도된 표면 시그니처 {#intended-surface-signatures}

- **`@type_name(T)`** — `Text`로 표현된 `T`의 정규 이름(예: `"cog.models.User"`). `T.name`과 동등합니다.
- **`@type_of(expr)`** — `expr`의 컴파일 타임 타입 값.
- **`@type_fields(T)` / `@fields_of(T)`** — 선언 순서대로 정렬된 레코드 타입의 필드 기술자.
- **`@variants_of(T)`** — 합 타입의 배리언트 기술자.
- **`@field_access(instance, "field")`** — 리터럴 필드 이름으로 수행하는 컴파일 타임 필드 접근.
- **`@is_struct(T)` / `@is_enum(T)` / `@is_tuple(T)`** — `Bool` 분류 술어.
- **`@implements(T, P)`** — `Bool` 프로토콜 적합성 검사.
- **`@size_of(T)` / `@align_of(T)` / `@type_id(T)`** — 타입 속성 `T.size`, `T.alignment`, `T.id`로 대체되었습니다.

```verum
// meta fn 내부에서 의도된 리플렉션 형태 (TypeInfo 메서드 사용):
meta fn describe<T>() using [TypeInfo] {
    for field in TypeInfo.fields_of<T>() {
        print(f"  {field.name}: {field.type_name}");
    }
}
```

## 빌드 애셋 및 프로젝트 정보 메타 내장 함수 {#build-asset-and-project-info-meta-builtins}

:::caution{title="@-표현식 레지스트리에 없음 (@로 호출 시 E0410)"}

아래의 애셋 로딩 및 버전 스탬핑 도우미들은 `verum_ast::meta_fn::REGISTRY`가 **아니라**, `BuildAssets` 및 `ProjectInfo` 아래의 메타 인터프리터 내장 함수(`crates/verum_compiler/src/meta/builtins/build_assets.rs` 및 `project_info.rs`)로 등록되어 있습니다. 일반 표현식 위치에 `@embed(...)`, `@embed_glob(...)`, `@codegen(...)`, `@version_stamp()`, `@project_git_revision()`, 또는 `@project_build_time_ms()`를 작성하면 치명적 컴파일 오류 `E0410`으로 실패합니다.

`meta fn` 내부에서는 `BuildAssets` 및 `ProjectInfo` 컨텍스트(`core.meta.contexts`)를 통해 빌드 애셋과 프로젝트 메타데이터에 접근하십시오.

:::

### 빌드 애셋 샌드박스 내장 함수 (`BuildAssets`) {#build-asset-sandbox-builtins-buildassets}

모든 경로는 프로젝트 루트와 구성된 애셋 디렉터리를 기준으로 상대 경로로 해석됩니다:

- 절대 경로(예: `/etc/passwd`)는 파일시스템 호출 전에 거부됩니다.
- 경로 순회(`..`)는 샌드박스 오류로 실패합니다.
- 프로젝트 루트를 벗어나는 심볼릭 링크는 경로 해석 검사에서 실패합니다.
- 경로는 환경 변수 확장이 없는 리터럴 프로젝트 상대 경로입니다.

| 내장 함수 | 시그니처 | 설명 | `@`-표현식 상태 |
|---------|-----------|-------------|-----------------|
| `include_bytes(path)` / `embed(path)` | `(Text) -> Bytes` | 프로젝트 루트 기준 파일 바이트 로드 | `@embed`로는 `E0410` (메타 내장 함수 전용) |
| `embed_glob(pattern)` | `(Text) -> List<(Text, Bytes)>` | 사전순으로 프로젝트 파일 재귀 매칭(최대 탐색 깊이 64; `*`, `?`, 단독 `**` 지원) | `@embed_glob`으로는 `E0410` (메타 내장 함수 전용) |
| `load_text(path)` / `include_str(path)` | `(Text) -> Text` | 프로젝트 루트 기준 UTF-8 텍스트 읽기 | 메타 내장 함수 전용 |
| `load_toml(path)` | `(Text) -> Map<Text, Any>` | 루트 테이블 TOML 파일을 컴파일 타임 `Map`으로 파싱 | 메타 내장 함수 전용 |
| `codegen(path [, fn_name])` | `(Text [, Text]) -> Any` | TOML 파일 파싱(인자 `1`개일 때는 `Map<Text, Any>` 반환); `fn_name`이 있을 때(인자 `2`개)는 해당 맵에 대해 사용자 `meta fn` `fn_name`을 호출하고 `Any`(일반적으로 `List<Item>`) 반환 | `@codegen`으로는 `E0410` (메타 내장 함수 전용) |
| `asset_exists(path)` | `(Text) -> Bool` | 애셋 경로 존재 여부 확인 | 메타 내장 함수 전용 |
| `asset_list_dir(path)` | `(Text) -> List<Text>` | 프로젝트 루트 아래의 디렉터리 항목 나열 | 메타 내장 함수 전용 |
| `asset_metadata(path)` | `(Text) -> (UInt, UInt, Bool, Bool, Bool)` | `(size, mtime_ns, is_dir, is_file, is_symlink)` 반환 | 메타 내장 함수 전용 |

### 버전 스탬핑 내장 함수 (`ProjectInfo`) {#version-stamping-builtins-projectinfo}

파이프라인은 프로젝트 메타데이터(`Verum.toml` 버전, git 리비전, 빌드 타임스탬프)를 메타 컨텍스트에 채웁니다. git 리비전이나 시스템 시계 캡처를 사용할 수 없거나(또는 메타 컨텍스트에 채워지지 않은 경우), `project_git_revision()`은 `""`로, `project_build_time_ms()`는 `0`으로 폴백됩니다:

| 내장 함수 | 시그니처 | 폴백 | `@`-표현식 상태 |
|---------|-----------|----------|-----------------|
| `version_stamp()` | `() -> (Text, Text, UInt)` | `(cog version, "", 0)` | `@version_stamp`로는 `E0410` (메타 내장 함수 전용) |
| `project_git_revision()` | `() -> Text` | `""` | `@project_git_revision`으로는 `E0410` (메타 내장 함수 전용) |
| `project_build_time_ms()` | `() -> UInt` | `0` | `@project_build_time_ms`로는 `E0410` (메타 내장 함수 전용) |

## 전체 레지스트리 요약 {#complete-registry-summary-all-66-rows-builtin}

아래에 등록된 모든 68개 항목은 `crates/verum_ast/src/meta_fn.rs::REGISTRY`(및 열린 `@builtin_*` 네임스페이스)와 글자 그대로 일치합니다. **미구현**으로 표시된 행은 호출 시 `E0442`로 거부됩니다.

| 메타 함수 | 항수 | 인자 종류 | 문법 목록 | 반환 | 상태 |
|---------------|-------|-----------|--------------|---------|--------|
| `@const` | `AtLeast(1)` | `[Any]` | 예 | expr의 값 | 구현됨 |
| `@builtin_i0` | `Exact(0)` | `[]` | 아니오 | `Interval` | 구현됨 |
| `@builtin_i1` | `Exact(0)` | `[]` | 아니오 | `Interval` | 구현됨 |
| `@builtin_interval_rev` | `Exact(1)` | `[Interval]` | 아니오 | `Interval` | 구현됨 |
| `@builtin_interval_meet` | `Exact(2)` | `[Interval, Interval]` | 아니오 | `Interval` | 구현됨 |
| `@builtin_interval_join` | `Exact(2)` | `[Interval, Interval]` | 아니오 | `Interval` | 구현됨 |
| `@builtin_interval_eq` | `Exact(2)` | `[Interval, Interval]` | 아니오 | `Bool` | 구현됨 |
| `@builtin_glue_empty` | `Exact(4)` | `[Interval, Any, Any, Any]` | 아니오 | `Glue<A>(@builtin_i0, family, evidence)` | 구현됨 |
| `@builtin_unglue` | `Exact(1)` | `[Any]` | 아니오 | `A` | 구현됨 |
| `@builtin_*` (열린 네임스페이스) | 선언 정의 | 선언 정의 | 아니오 | 선언 정의 | 선언 정의 |
| `@error` | `Exact(1)` | `[TextLiteral]` | 예 | `!` (`E0445`) | 구현됨 |
| `@warning` | `Exact(1)` | `[TextLiteral]` | 예 | `()` | 구현됨 |
| `@stringify` | `Exact(1)` | `[Any]` | 예 | `Text` | 구현됨 |
| `@concat` | `AtLeast(0)` | `[Any]` | 예 | `Text` | 구현됨 |
| `@cfg` | `Exact(1)` | `[CfgPredicate]` | 예 | `Bool` | 구현됨 |
| `@file` | `Exact(0)` | `[]` | 예 | `Text` | 구현됨 (모듈 접두사) |
| `@line` | `Exact(0)` | `[]` | 예 | `Int` | 구현됨 (`0` 반환) |
| `@column` | `Exact(0)` | `[]` | 예 | `Int` | 구현됨 (`0` 반환) |
| `@module` | `Exact(0)` | `[]` | 예 | `Text` | 구현됨 |
| `@function` | `Exact(0)` | `[]` | 예 | `Text` | 구현됨 |
| `@type_name` | `Exact(1)` | `[TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@type_fields` | `Exact(1)` | `[TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@type_of` | `Exact(1)` | `[Any]` | 예 | — | 미구현 (`E0442`) |
| `@fields_of` | `Exact(1)` | `[TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@variants_of` | `Exact(1)` | `[TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@field_access` | `Exact(2)` | `[Any, TextLiteral]` | 예 | — | 미구현 (`E0442`) |
| `@is_struct` | `Exact(1)` | `[TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@is_enum` | `Exact(1)` | `[TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@is_tuple` | `Exact(1)` | `[TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@implements` | `Exact(2)` | `[TypeName, TypeName]` | 예 | — | 미구현 (`E0442`) |
| `@size_of` | `Exact(1)` | `[TypeName]` | 아니오 | — (`T.size` 사용) | 미구현 (`E0442`) |
| `@align_of` | `Exact(1)` | `[TypeName]` | 아니오 | — (`T.alignment` 사용) | 미구현 (`E0442`) |
| `@type_id` | `Exact(1)` | `[TypeName]` | 아니오 | — (`T.id` 사용) | 미구현 (`E0442`) |
| `@intrinsic` | `AtLeast(1)` | `[TextLiteral, Any]` | 아니오 | 내장 함수 정의 | 구현됨 |
| `@vbc` | `AtLeast(1)` | `[Ident, Any]` | 아니오 | 컨텍스트에서 추론 | 구현됨 |
| `@vbc_raw` | `AtLeast(1)` | `[Ident, Any]` | 아니오 | — | 미구현 (`E0442`) |
| `@mlir` | `AtLeast(1)` | `[TextLiteral, Any]` | 아니오 | — | 미구현 (`E0442`) |
| `@mlir_typed` | `AtLeast(1)` | `[TextLiteral, Any]` | 아니오 | — | 미구현 (`E0442`) |
| `@asm` | `AtLeast(1)` | `[TextLiteral, Any]` | 아니오 | `()` | 구현됨 |
| `@llvm` | `AtLeast(1)` | `[TextLiteral, Any]` | 아니오 | 컨텍스트에서 추론 | 구현됨 |
| `@llvm_only` | `AtLeast(1)` | `[TextLiteral, Any]` | 아니오 | 컨텍스트에서 추론 | 구현됨 |
| `@with_params` | `AtLeast(1)` | `[Any]` | 아니오 | — | 미구현 (`E0442`) |
| `@get_tag` | `Exact(1)` | `[Any]` | 아니오 | `Int` | 구현됨 |
| `@has_gpu` | `Exact(0)` | `[]` | 아니오 | — | 미구현 (`E0442`) |
| `@abs` | `Exact(1)` | `[Numeric]` | 아니오 | `Int` 또는 `Float` | 구현됨 |
| `@sqrt` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@sin` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@cos` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@tan` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@log` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@exp` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@floor` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@ceil` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@round` | `Exact(1)` | `[Float]` | 아니오 | `Float` | 구현됨 |
| `@min` | `Exact(2)` | `[Numeric, Numeric]` | 아니오 | `Int` 또는 `Float` | 구현됨 |
| `@max` | `Exact(2)` | `[Numeric, Numeric]` | 아니오 | `Int` 또는 `Float` | 구현됨 |
| `@clamp` | `Exact(3)` | `[Numeric, Numeric, Numeric]` | 아니오 | `Int` 또는 `Float` | 구현됨 |
| `@pow` | `Exact(2)` | `[Numeric, Numeric]` | 아니오 | `Int` 또는 `Float` | 구현됨 |
| `@catch` | `Exact(1)` | `[Any]` | 아니오 | `Result<T, E>` | 구현됨 |
| `@catch_cbgr_violation` | `Exact(1)` | `[Any]` | 아니오 | `Result<T, E>` | 구현됨 |
| `@block_on` | `Exact(1)` | `[Any]` | 아니오 | `T` | 구현됨 |
| `@timeout` | `Range(1, 2)` | `[Any, Any]` | 아니오 | `T` | 구현됨 |
| `@forget` | `Exact(1)` | `[Any]` | 아니오 | `()` | 구현됨 |
| `@ref_eq` | `Exact(2)` | `[Any, Any]` | 아니오 | `Bool` | 구현됨 |
| `@get_generation` | `Exact(1)` | `[Any]` | 아니오 | `Int` | 구현됨 |
| `@get_stored_generation` | `Exact(1)` | `[Any]` | 아니오 | `Int` | 구현됨 |
| `@unwrap` | `Exact(1)` | `[Any]` | 아니오 | `T` | 구현됨 |
| `@list_with_capacity` | `Range(0, 1)` | `[Numeric]` | 아니오 | `List<T>` | 구현됨 |
| `@byte_list_with_capacity` | `Range(0, 1)` | `[Numeric]` | 아니오 | `List<Byte>` | 구현됨 |

## 참고 항목 {#see-also}

- **[속성](/ko/docs/language/attributes)** — `@derive`, `@verify`, `@repr`, `@cfg`, 및 선언 속성 규칙.
- **[속성 레지스트리](/ko/docs/reference/attribute-registry)** — 대상과 의미론이 포함된 모든 등록된 선언 속성.
- **[메타프로그래밍](/ko/docs/language/meta/overview)** — `meta fn`, `quote`, 및 다단계(staged) 매크로.
- **[내장 함수](/ko/docs/reference/builtins)** — 런타임 대응 함수(`print`, `assert`, `panic`).
- **[타입 속성](/ko/docs/language/type-properties)** — `T.name`, `T.size`, `T.alignment`, `T.stride`, 및 `T.id`.
