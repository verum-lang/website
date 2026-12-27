---
sidebar_position: 2
title: 구문
description: "Verum의 전체 어휘 및 구문 표면 사양."
locale: "ko"
canonicalId: "language/syntax"
canonicalSha256: "4a486258e0f74b73"
slug: "/ko/docs/language/syntax"
---

# 구문 {#syntax}

Verum의 구체 문법은 [문법 참조](/ko/docs/reference/grammar-ebnf)에 정의되어 있습니다. 이 페이지는 EBNF 문법의 바로 아래 계층이자 개별 기능 참조 페이지의 바로 위 계층에서 전체 구문을 이해하기 쉽게 안내하는 투어입니다.

Rust, TypeScript, Go 또는 C++에서 오셨다면 주요 표면 관례를 나란히 비교해 볼 수 있는 **[멘탈 모델 및 로제타 스톤](/ko/docs/getting-started/mental-model)**부터 시작하십시오:

- **단일 타입 형식**: `type Name is ...;`로 레코드, 합 타입, 뉴타입, 별칭, 정제 및 프로토콜을 정의합니다.
- **모든 곳에 점(`.`) 사용**: 모듈, 타입, 배리언트 및 연관 항목을 `.`으로 구분합니다 — Verum은 `::`를 절대 사용하지 않습니다.
- **컴파일 타임에는 `!`가 아닌 `@`**: 어트리뷰트(`@derive(...)`), 메타 함수(`@cfg(...)`), 매크로(`@sql_query(...)`)는 `@`를 사용하며, 내장 함수(`print(...)`, `assert(...)`, `panic(...)`)는 일반 함수 호출입니다.
- **표현식 중심 블록**: `if`, `match`, `loop` 및 `{ ... }`은 값을 생성하며, 끝에 `;`를 붙이면 블록의 값을 버리고 `()`가 됩니다.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## 구문 빠른 참조 표 {#syntax-quick-reference}

| 구문 요소 | Verum 구문 | 비고 |
|---|---|---|
| 레코드 (struct) | `type Point is { x: Float, y: Float };` | 세미콜론으로 `type` 선언을 종료 |
| 합 타입 (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | `.`으로 한정 (`Result.Ok(v)`) |
| 프로토콜 (trait) | `type Show is protocol { fn show(&self) -> Text; };` | `implement Show for T { ... }`로 구현 |
| 뉴타입 및 정제 | `type Port is Int { 1 <= self && self <= 65535 };` | 정적 검사 또는 SMT로 검증 |
| 임포트 | `mount core.collections.{List, Map};` | 어디서나 점(`.`) 사용 — `::` 사용 안 함 |
| 포맷 문자열 | `f"x={x}, y={y:.2}"` | `format!` 매크로 없음 |
| 내장 함수 및 매크로 | `print("hi")`, `assert(ok)`, `@derive(Clone)` | 컴파일 타임에는 `@` 사용; `!` 사용 안 함 |
| 패턴 검사 | `val is Maybe.Some(x)` | `matches!` 대체 |

## 어휘 구조 {#lexical-structure}

### 키워드 {#keywords}

Verum은 핵심 예약 어휘를 작게 유지합니다. 전체 문법에서 무조건 예약된 **핵심 키워드는 단 3개**뿐입니다:

```
let   fn   is
```

이에 더해 **51개의 추가 키워드**가 바인딩 위치(`let <name> = ...`, 함수 매개변수, 패턴 바인딩)에서 거부됩니다. 여기에는 제어 흐름 단어(`if`, `else`, `match`, `for`, `while`, `loop`, `return`, `break`, `continue`), 선언 및 수정자 단어(`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`, `public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`) 및 불리언 리터럴(`true`, `false`)이 포함됩니다.

나머지 키워드는 **문맥적(contextual)**입니다 — 즉 문법이 해당 키워드를 기대하는 위치에서만 키워드로 동작하고 다른 곳에서는 일반 식별자로 동작합니다. 예를 들어 `protocol`은 `type Show is protocol { ... };`에서는 프로토콜을 도입하지만 `let protocol = "https";`에서는 일반 변수 이름입니다.

키워드 범주(3개의 핵심 예약 키워드, 바인딩 위치에서 거부되는 51개의 키워드 및 모든 문맥적 키워드에 대한 전체 규범적 분류는 **[키워드](/ko/docs/reference/keywords)**를 참고하십시오):

| 범주                | 대표 구성원                                                                          |
|---------------------|--------------------------------------------------------------------------------------|
| **핵심 예약**       | `let`, `fn`, `is`                                                                    |
| **기본**            | `type`, `where`, `using`                                                             |
| **제어 흐름**       | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in`   |
| **비동기 및 오류**  | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **수정자**          | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **가시성**          | `public`, `pub`, `internal`, `protected`, `private`                                  |
| **모듈 및 컨텍스트**| `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **계약**            | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`                    |
| **증명**            | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **타입**            | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **값**              | `true`, `false`                                                      |

Verum에는 `null` 키워드나 리터럴이 없으며, 값의 부재는 `Maybe.None`으로 표현됩니다.
전체 목록은 규범적이며 **[키워드](/ko/docs/reference/keywords)**에 정의되어 있습니다.

### 식별자 {#identifiers}

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

식별자는 문자 또는 밑줄(`_`)로 시작하는 유니코드 문자, 숫자 및 밑줄의 시퀀스입니다. 관례적으로 타입 이름과 생성자는 `UpperCamelCase`, 함수와 변수는 `snake_case`, 상수는 `SCREAMING_SNAKE_CASE`를 사용합니다. 컴파일러가 이러한 관례를 강제하지는 않습니다.

### 수치 리터럴 {#numeric-literals}

정수 및 부동소수점 리터럴에는 자릿수 구분자로 밑줄을 포함할 수 있으며 선택적으로 타입 접미사를 붙일 수 있습니다.

```verum
42             // Int (default, 64-bit signed)
42i32          // Int32
42u64          // UInt64
1_000_000      // underscore separator
0xFF           // hex
0o77           // octal
0b1010         // binary
0xDEAD_BEEF    // hex with separator
0xFF_u8        // hex with suffix (underscore separates hex digits from suffix)

3.14           // Float (default, Float64)
3.14f32        // Float32
2.7e-3         // scientific notation
1.5e10f64      // explicit Float64
```

10진수, 2진수 및 8진수 정수 리터럴은 직접 접미사(`42u64`, `0b1010u8`) 또는 밑줄로 구분된 접미사(`42_u64`)를 허용합니다. 16진수 리터럴은 16진수 숫자 `a–f`와 모호하지 않도록 접미사 앞에 밑줄이 필요합니다(`0xFF_u8`).

정수 접미사:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

부동소수점 접미사:

```
f32  f64
```

### 문자열 리터럴 {#string-literals}

네 가지 형태가 있습니다:

```verum
"hello"                           // plain string, escapes processed
"""raw
multiline
no \n escapes"""                  // raw multiline string

b"bytes only, ASCII"              // byte string — produces &[Byte]
f"interpolated {expr}"            // format literal — produces Text
```

바이트 문자열 리터럴은 불변 `&[Byte]` 값을 생성합니다. 길이에는 내부의 0 바이트도 포함됩니다. `\xNN` 이스케이프는 1바이트를 인코딩합니다. 바인딩을 가변(`mut`)으로 만들면 리터럴의 읽기 전용 저장소는 유지한 채 참조를 교체할 수 있습니다.

### `format(fmt, …args)` {#format-fmt-args}

`format("…", args…)`는 보간된 문자열 리터럴로 변환되는 **컴파일 타임 디슈거(compile-time desugar)**이며 `f"…"`와 동일한 로어링 파이프라인을 공유합니다. 두 형태 모두 `Text` 값을 생성합니다.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (spec is stripped)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

`format`에서 지원하는 자리표시자 형태:

| 형태         | 의미                                       |
|--------------|--------------------------------------------|
| `{}`         | 익명 위치 삽입(anonymous positional splice)|
| `{:spec}`    | 지정자가 있는 익명 자리표시자(지정자 제거) |
| `{{` / `}}`  | 이스케이프된 리터럴 `{` / `}`              |

위치 기반(`{0}`) 및 이름 기반(`{x}`) 자리표시자는 `format(...)` 디슈거에서 지원되지 **않습니다**. 이름 기반 삽입에는 `f"{x}"`를 직접 사용하십시오.

인자 개수 규칙: `{…}` 자리표시자의 개수는 `fmt` 뒤에 제공된 인자의 개수와 같아야 합니다. 개수가 일치하지 않으면 호출이 변환되지 않은 채 남게 되며, 타입 검사에서 `undefined function: format`이 보고됩니다.

### `f"…"`의 포맷 지정자 {#format-specifiers-in-f}

지정자를 버리는 위의 `format(...)` 디슈거와 달리, **f-문자열 리터럴은 지정자를 실제로 렌더링합니다**. 보간된 값에는 다음 형태들이 적용됩니다:

| 지정자           | 효과                           | 예제 → 출력                   |
|------------------|--------------------------------|-------------------------------|
| `{:?}`           | 디버그 표현                    | `f"{Some(5):?}"` → `Some(5)`  |
| `{:x}` / `{:X}`  | 16진수, 소문자 / 대문자        | `f"{255:x}"` → `ff`           |
| `{:b}`           | 2진수                          | `f"{5:b}"` → `101`            |
| `{:o}`           | 8진수                          | `f"{8:o}"` → `10`             |
| `{:N}`           | 최소 너비 `N`                  | `f"[{42:6}]"` → `[    42]`    |
| `{:0N}`          | 0으로 채워진 너비              | `f"{42:06}"` → `000042`       |
| `{:<N}` / `{:>N}`| 왼쪽 / 오른쪽 정렬             | `f"[{42:<6}]"` → `[42    ]`   |
| `{:^N}`          | 가운데 정렬                    | `f"[{42:^6}]"` → `[  42  ]`   |
| `{:.N}`          | 부동소수점 정밀도(소수점 이하 `N`자리) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}`           | 명시적 부호                    | `f"{42:+}"` → `+42`           |

숫자는 기본적으로 오른쪽 정렬되며 `<`, `>`, `^`로 정렬 방식을 재정의할 수 있습니다. 정밀도와 너비는 함께 조합할 수 있습니다(`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}`는 허용되지만 무시됩니다"}
`f"{31415.9:e}"`는 `3.14159e4`가 아니라 `31415.9`를 출력합니다 — 해당 지정자는 거부되는 대신 파싱 후 버려지므로 지수 표기법을 요청한 프로그램이 진단 메시지 없이 일반 10진수 출력을 받게 됩니다. `core/text/format.vr`에 `LowerExp` 및 `UpperExp` 프로토콜이 존재하지만 포맷 지정자 로어링이 아직 이들로 디스패치하지 않습니다.
:::

원시 여러 줄 문자열(`"""..."""`)은 이스케이프 시퀀스를 처리하지 않으며 보간도 수행하지 않습니다. 본문 내부의 `"`와 `""`는 이스케이프가 필요 없으며, 세 개 이상 연속된 `"`가 리터럴을 닫고 닫는 `"""`를 초과하는 따옴표는 리터럴의 끝 따옴표로 유지됩니다.

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 closing quotes -> 1 literal " + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 closing quotes -> 2 literal "" + """)
```

보간이 포함된 여러 줄 문자열에는 `f"""..."""`(`{expr}` 삽입 및 원시 리터럴 세그먼트 포함) 또는 `sql#"""..."""` 같은 태그 여러 줄 리터럴(`${expr}` 보간 지원)을 사용하십시오.

### 태그 리터럴 {#tagged-literals}

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

태그 리터럴은 단순 `Text`가 아니라 도메인 태그를 통해 명목 타입(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`, `ShellCommand`, …)을 할당합니다. 기본 CLI 파이프라인에서는 `json#`과 `sh#`에 대해 파싱 시점 구조 검사가 수행되고 `sh#`은 `ShellCommand`로 직접 로어링되며, `LiteralRegistry`를 통한 전체 컴파일 타임 콘텐츠 파싱은 `MacroExpansionPhase`(`verum_compiler::api::compile_with_config`)에서 실행됩니다. 전체 레지스트리와 현재 검증 경계는 **[태그 리터럴](/ko/docs/language/tagged-literals)**을 참고하십시오.

### 문자 리터럴 {#character-literals}

```verum
'a'          // simple Unicode scalar
'\n'         // escape
'\\'         // backslash
'\''         // apostrophe
'\x7F'       // hex byte
'\u{1F600}'  // Unicode scalar by hex code point
```

단일 바이트 문자 리터럴은 `b` 접두사(`b'a'`, `b'\n'`, `b'\x41'`)를 사용하며 타입은 `Byte`입니다.

### 이스케이프 시퀀스 {#escape-sequences}

| 이스케이프    | 의미                  |
|---------------|-----------------------|
| `\n`          | 줄 바꿈(newline)      |
| `\r`          | 캐리지 리턴           |
| `\t`          | 탭                    |
| `\0`          | 널 바이트             |
| `\a`          | 벨(bell)              |
| `\b`          | 백스페이스            |
| `\f`          | 폼 피드               |
| `\v`          | 수직 탭               |
| `\\`          | 백슬래시              |
| `\'`          | 작은따옴표            |
| `\"`          | 큰따옴표              |
| `\xNN`        | 16진수 바이트         |
| `\u{NN..NN}`  | 유니코드 코드 포인트  |

이스케이프는 `"..."`와 `f"..."`에서는 처리되지만 `"""..."""`, `f"""..."""` 또는 원시 태그 리터럴(`tag#"""..."""`)에서는 처리되지 **않습니다**.

### 불리언 리터럴 {#boolean-literals}

```verum
true   false
```

### 문맥 적응형 리터럴 {#context-adaptive-literals}

16진수 색상 리터럴은 전용 단독 리터럴 구문을 가집니다:

```verum
#FF0000             // hex colour (RGB — 6 hex digits)
#FF0000FF           // hex colour (RGBA — 8 hex digits)
```

16진수 색상 리터럴은 타입 접미사 없이 6자리(RGB) 또는 8자리(RGBA) 16진수 숫자를 취합니다. 다른 시질(sigil) 형태는 단독 리터럴이 아니라 특정 구문 문맥에 속합니다. `@name(...)`은 컴파일 타임 메타 함수를 호출하며(알 수 없는 이름은 `E0410`을 발생시킴), `$ident` / `${expr}`은 `quote { ... }` / `meta` 본문 내부에서만 유효한 스테이징 스플라이스(staging splice)입니다(외부에서는 `M401`).

### 주석 {#comments}

```verum
// line comment
/* block comment /* nested block comments are supported */ */
/// doc comment — attaches to the following item
//! inner doc comment — attaches to the enclosing item
```

블록 주석(`/* ... */`)은 임의의 깊이까지 **깔끔하게 중첩**되므로 이미 블록 주석이 포함된 영역도 주석 처리할 수 있습니다.

### 연산자 {#operators}

전체 우선순위 및 프로토콜 오버로딩 표는 **[연산자](/ko/docs/reference/operators)**에 있습니다. 상위 수준 연산자 계열은 다음과 같습니다:

| 계열                | 연산자                                           |
|---------------------|--------------------------------------------------|
| 산술                | `+` `-` `*` `/` `%` `**`                         |
| 비교                | `==` `!=` `<` `>` `<=` `>=`                      |
| 논리                | `&&` `\|\|` `!`                                  |
| 비트                | `&` `\|` `^` `<<` `>>` `~`                       |
| 대입                | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| 범위                | `..` `..=`                                       |
| 파이프              | `\|>`                                            |
| 화살표              | `->` `=>`                                        |
| 명세                | `implies` `<->`                                  |
| 옵셔널              | `?.` `??` `?`                                    |
| 경로 / 멤버         | `.`                                              |

Verum은 모듈 경로, 연관 항목, 배리언트 생성자, 필드 접근 및 메서드 호출에 일관되게 `.`을 사용하며 `::`는 절대 사용하지 않습니다.

키워드와 유사하게 동작하는 특수 연산자:

- `is` — 패턴 및 타입 검사(`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — 타입 변환 / 캐스트(`x as Int`, `x as &T`).
- `in` — 멤버십 검사(`k in keys`) 및 루프/한정자(quantifier) 반복.
- `.await` — 퓨처(future) 대기(`fut.await`).


## 최상위 항목 {#top-level-items}

파일(모듈)은 항목(item)들의 시퀀스입니다. **항목**은 다음 중 하나입니다:

```verum
mount core.io;                                           // import (stdlib module)
public type Color is Red | Green | Blue;                 // type definition
public const MAX: Int = 1024;                            // constant
public static mut LOG_LEVEL: Int = 0;                    // mutable static
module net { /* nested module */ }                       // submodule
fn main() { /* … */ }                                    // function
implement Display for Color { /* … */ }                  // protocol implementation
context Database { /* … */ }                             // context definition
layer AppLayer { provide Database = Pool.new(); }        // context layer
type Serializable is protocol { /* … */ };               // protocol (as a type kind)
extern "C" { fn c_fn(x: Int) -> Int; }                   // extern FFI block
ffi OpenSSL extends Crypto { /* … */ }                   // FFI boundary
pattern Even(n: Int) -> Bool = n % 2 == 0;               // active pattern
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // meta function
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // theorem
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // framework axiom
@verify(formal) fn critical() { /* … */ }                // attributed item
```

### 가시성 {#visibility}

`public`이 정규 가시성 수정자입니다(`pub`도 동등한 축약형으로 허용됩니다). 모듈 접근 검사기는 선언이 검사기에 도달할 때 다음 형태들을 구분합니다:

- `public` — 모든 모듈에서 접근 가능.
- `public(cog)` — 동일한 cog 내에서 접근 가능.
- `public(super)` — 바로 위 부모 모듈에서만 접근 가능.
- `public(in path)` — 지정된 모듈 및 그 하위 트리 내에서 접근 가능.
- *(없음)* 또는 `private` — 정의한 모듈 내부 전용.
- `internal` 및 `protected` — 현재 검사기에서는 정의한 모듈로 제한됩니다. `internal`은 `public(cog)`의 별칭이 아니며, `protected`는 구현 타입이나 하위 모듈에 접근 권한을 부여하지 않습니다.

소스 임포트(source import)는 이러한 규칙이 적용되기 전에 제한된 선언을 거부할 수 있으며, 일부 프로젝트 로딩 경로는 이러한 제한을 보존하지 않습니다. 임포트 및 한정된 접근의 제약 사항은 **[모듈 → 가시성](/ko/docs/language/modules#visibility)**을 참고하십시오.

### 항목의 어트리뷰트 {#attributes-on-items}

항목 앞에는 하나 이상의 `@`-어트리뷰트를 붙일 수 있습니다:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

**[어트리뷰트](/ko/docs/language/attributes)** 및 **[어트리뷰트 레지스트리](/ko/docs/reference/attribute-registry)**를 참고하십시오.

## 표현식 중심 {#expression-oriented}

거의 모든 것이 표현식입니다. `if`, `match`, `{}`, `loop` 및 제어 흐름 구문은 모두 값을 생성합니다.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

블록 `{ s1; s2; expr }`는 `expr`을 반환합니다. 끝에 `;`를 붙이면 `expr`이 값이 `()`인 문(statement)으로 변환됩니다.

```verum
fn two() -> Int { 1 + 1 }       // returns 2
fn unit() -> ()  { 1 + 1; }     // returns ()
```

### 발산 표현식 {#divergent-expressions}

절대 반환하지 않는 표현식은 `!` (never) 타입을 가집니다. 컴파일러는 그 뒤에 오는 모든 표현식을 도달 불가능한 코드로 취급합니다.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`, `continue` 및 `throw`는 발산 표현식입니다.

## 문 {#statements}

```verum
let x = 42;                        // binding
let (a, b) = pair;                 // destructuring binding
let mut counter = 0;               // mutable binding
let Some(user) = find(id) else {   // `let else` — diverge on pattern fail
    return not_found();
};
counter += 1;                      // assignment
(a, b) = (b, a);                   // destructuring assignment
defer cleanup();                   // always runs at scope exit
errdefer log_error();              // runs only on error exit
provide Clock = SystemClock.new(); // context provision
foo();                             // expression statement
```

문은 `;`로 끝나며, 문 위치에 있는 블록형 표현식(`if`, `match`, `loop`, `{}`)은 자동으로 종료됩니다.

### 패턴 위치 {#pattern-positions}

패턴은 다음 위치에 나타납니다:

- `match` 분기(arm)
- `let` 바인딩
- 함수 매개변수
- `if let` / `while let` 가드
- `for` 루프 바인딩
- `let else` (반박 가능, refutable)
- 구조 분해 대입 대상

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

전체 문법은 **[패턴](/ko/docs/language/patterns)**을 참고하십시오.

## 줄 바꿈과 세미콜론 {#line-endings-and-semicolons}

세미콜론은 문을 구분합니다. 블록의 마지막 표현식은 그 블록의 값이며 뒤에 `;`가 붙지 **않습니다**. `;`를 추가하면 `()`로 평가되는 문이 됩니다.

```verum
fn two() -> Int { 1 + 1 }          // returns 2
fn unit() -> ()  { 1 + 1; }        // returns ()
```

줄 바꿈은 문법적으로 중요하지 않습니다 — Verum 프로그램은 문이 한 줄에 작성되든 여러 줄에 걸쳐 작성되든 동일하게 처리됩니다.

## 경로 {#paths}

**경로(path)**는 항목을 가리키는 점(`.`)으로 구분된 식별자 시퀀스입니다:

| 경로 | 역할 |
|------|------|
| `core.io.print` | 표준 라이브러리 함수 |
| `core.collections.Map` | 표준 라이브러리 타입 |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | 프레임워크 공리 |
| `self.field` | 현재 인스턴스 또는 현재 모듈 |
| `super.function` | 부모 모듈 항목 |
| `cog.types.User` | 현재 cog 루트 항목 |

루트:

- `core` — 모든 Verum 설치에 번들된 표준 라이브러리 루트(`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`, `core.security`, …).
- `cog` — 현재 cog(패키지)의 루트.
- `self` — 현재 모듈.
- `super` — 부모 모듈.

## 제네릭과 타입 인자 {#generics-and-type-arguments}

타입 매개변수는 항목 이름 뒤의 꺾쇠 괄호 안에 작성합니다:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

명시적 타입을 지정한 호출에서도 타입 위치와 호출 지점 타입 인자 모두 동일한 꺾쇠 괄호를 사용합니다:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum에는 **Rust 스타일의 터보피시(turbofish)가 없습니다**. `::<T>`는 [문법 참조](/ko/docs/reference/grammar-ebnf)에서 유효한 Verum 구문이 아닙니다. 파서는 전방 탐색(lookahead)만으로 `foo<T>(args)`와 `foo < T`를 구분합니다.

## `using` 컨텍스트 절 {#using-context-clauses}

`using [...]` 절은 런타임 의존성(컨텍스트)을 선언하며, 일반적으로 함수 또는 함수 타입의 반환 타입 뒤에 위치합니다:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

단일 컨텍스트인 경우 대괄호를 생략할 수 있습니다:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

전체 구문은 **부정(negative)**, **조건부(conditional)**, **변환(transformed)** 및 **별칭(aliased)** 컨텍스트 명세를 지원합니다:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // negative — must not use
fn maybe_track() using [Analytics if cfg.prod]       // conditional
fn tx() using [Database.transactional()]             // transformed
fn dual() using [Database as primary,                // aliased
                 Database as replica]
```

:::note{title="컨텍스트 변환 문법과 실제 제공 변환기"}
변환된 컨텍스트 형태는 문법에서 `transformed_context = context_path, context_transform, { ... }` 및 `context_transform = '.', identifier, ['(', [transform_args], ')']`를 통해 파싱됩니다. 변환 위치에는 임의의 식별자가 올 수 있으며, `transactional()` 및 `scoped()` 같은 이름은 문법적 형태를 예시하기 위한 것이지 `core/`에 기본 포함된 내장 변환기가 아닙니다.
:::

자세한 내용은 **[컨텍스트 시스템](/ko/docs/language/context-system)**을 참고하십시오.

## `where` 절과 계약 {#where-clauses-and-contracts}

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

시그니처 제약 조건과 계약 절은 네 가지 구별된 형태를 따릅니다:

- **`where T: Bound`** / **`where type U.Item: Bound`** — 제네릭 및 연관 타입 제약 조건.
- **`where meta ...`** — 제네릭 메타 매개변수에 대한 컴파일 타임 불변식.
- **단독 `requires` / `ensures` / `decreases`** — 함수 및 정리 시그니처의 계약 절. 쉼표로 연결된 표현식(`requires a > 0, b > 0` / `ensures result >= a, result >= b`)과 여러 줄에 걸친 반복 절 모두 파싱되어 술어가 논리곱(conjunction)으로 결합됩니다. `decreases m, n`은 사전순(lexicographic) 종료 측도를 선언합니다.
- **`where ensures ...`** — 한 줄 시그니처에 편리한 간결한 사후 조건 축약형(`where ensures result >= 0`, 또는 쉼표로 연결된 `where ensures p1, ensures p2`). 사전 조건은 항상 단독 `requires`를 사용합니다(`where requires`는 파싱되지 않습니다).

모든 계약 절 앞에는 런타임에 소거되는 증명 전용 명세를 위해 `@ghost`를 붙일 수 있으며, `contract#"..."` / `contract#"""..."""` 계약 리터럴도 허용됩니다. 전체 계약 의미론은 **[검증 → 계약](/ko/docs/verification/contracts)**을 참고하십시오.

## 주석 및 정제 {#annotations-and-refinements}

타입과 함수는 정제(반드시 성립해야 하는 술어)를 가질 수 있습니다:

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

**[정제 타입](/ko/docs/language/refinement-types)**을 참고하십시오.

## 대입 {#assignments}

구조 분해 대입은 패턴 문법을 재사용합니다. 전체 형태 매트릭스는 **[구조 분해](/ko/docs/language/destructuring)**를 참고하십시오.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## 이 페이지에서 생략된 내용 {#what-this-page-omits}

많은 기능에는 각각 전용 페이지가 있습니다. 이 페이지는 **구조적** 표면 — 문법의 형태와 터미널 규칙 — 을 다룹니다. 세부 사항 및 의미론:

- 타입: **[타입](/ko/docs/language/types)**
- 함수: **[함수](/ko/docs/language/functions)**
- 패턴: **[패턴](/ko/docs/language/patterns)**
- 메모리: **[메모리 모델](/ko/docs/language/memory-model)** 및 **[참조](/ko/docs/language/references)**
- 비동기: **[비동기 및 동시성](/ko/docs/language/async-concurrency)**
- 컨텍스트: **[컨텍스트 시스템](/ko/docs/language/context-system)**
- 증명: **[증명 DSL](/ko/docs/language/proof-dsl)**

## 참고 {#see-also}

- **[멘탈 모델 및 로제타 스톤](/ko/docs/getting-started/mental-model)** — Rust, TypeScript, Go, C++ 기준의 빠른 구문 비교표.
- **[문법 (EBNF)](/ko/docs/reference/grammar-ebnf)** — 규범적 문법.
- **[키워드](/ko/docs/reference/keywords)** — 전체 키워드 목록.
- **[연산자](/ko/docs/reference/operators)** — 우선순위 표.
- **[태그 리터럴](/ko/docs/language/tagged-literals)** — 태그 레지스트리.
