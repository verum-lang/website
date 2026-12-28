---
sidebar_position: 3
title: 연산자
description: 전체 연산자 표 — 우선순위, 결합 방향, 오버로드 프로토콜.
locale: "ko"
canonicalId: "reference/operators"
canonicalSha256: "aee6969a32f2a1a2"
slug: "/ko/docs/reference/operators"
---

# 연산자 {#operators}

Verum의 모든 연산자를 범주별로 정리하여 우선순위, 결합 방향, 그리고 동작을 재정의할 때 구현해야 하는 프로토콜을 함께 제시합니다.

## 빠른 시작 {#quick-start}

하나의 실행 가능한 예제에서 산술 우선순위, 비트 마스크, 널 병합(`??`), 그리고 포함 범위(`..=`)를 확인합니다:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## 우선순위 표 {#precedence-table}

**가장 높은 우선순위**(먼저 평가됨)에서 **가장 낮은 우선순위** 순입니다.

| 우선순위 | 연산자                                                        | 결합 방향 | 오버로드 프로토콜         |
|-----:|------------------------------------------------------------------|---------------|---------------------------|
| 1    | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | 왼쪽          | `Index`, `IndexMut`       |
| 2    | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | 전위 | `Neg`, `Not`, `Deref` |
| 3    | `as` (형 변환)                                                      | 왼쪽          | — (컴파일러 검사 형 변환) |
| 4    | `**` (거듭제곱)                                                  | 오른쪽         | — (내장 수치 연산)        |
| 5    | `*`, `/`, `%`                                                    | 왼쪽          | `Mul`, `Div`, `Rem`       |
| 6    | `+`, `-`                                                         | 왼쪽          | `Add`, `Sub`              |
| 7    | `<<`, `>>`                                                       | 왼쪽          | `Shl`, `Shr`              |
| 8    | `&` (비트 AND)                                                     | 왼쪽          | `BitAnd`                  |
| 9    | `^` (비트 XOR)                                                     | 왼쪽          | `BitXor`                  |
| 10   | `\|` (비트 OR)                                                     | 왼쪽          | `BitOr`                   |
| 11   | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | 왼쪽          | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12   | `&&` (논리 AND)                                                | 왼쪽          | 단락 평가             |
| 13   | `\|\|` (논리 OR)                                               | 왼쪽          | 단락 평가             |
| 14   | `..`, `..=` (범위)                                               | 왼쪽          | —                         |
| 15   | `??` (널 병합), `->` / `implies`, `=>`, `<->` (함의 / 쌍조건)    | 오른쪽        | —                         |
| 16   | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | 오른쪽        | `AddAssign`, `SubAssign`, … |
| 17   | `\|>` (파이프)                                                   | 왼쪽          | —                         |

**숫자가 작을수록 결합력이 강합니다.** `*`(5)는 `+`(6)보다 우선순위가 높으므로 `a + b * c`는 `a + (b * c)`로 파싱됩니다.

**범위는 `??`와 함의보다 강하게 결합하며, `??`와 함의 연산자는 모두 수준 15를 공유합니다.** `..` / `..=`는 수준 14에서 왼쪽 결합이고, `??`, `->` / `implies`, `=>`, `<->`는 모두 오른쪽 결합 수준 15를 공유합니다(`a ?? b implies c`는 `a ?? (b implies c)`로, `a ?? b ?? c`는 `a ?? (b ?? c)`로, `P implies Q implies R`은 `P implies (Q implies R)`로 묶입니다). `iff` 키워드는 일반 표현식 연산자가 아니라 `calc { ... }` 증명 체인 내부의 단계 관계(step relation)로만 허용됩니다.

**세 비트 연산자는 하나의 수준이 아니라 세 개의 수준으로 나뉩니다** — C 언어와 마찬가지로 `&`가 `^`보다, `^`가 `|`보다 강하게 결합합니다. 따라서 `a | b & c`는 `a | (b & c)`이며, `diff | a ^ b`는 `diff | a`에 XOR을 수행하는 대신 `a ^ b`를 `diff`와 비트 OR합니다.

**비교 연산은 단일 왼쪽 결합 수준이므로**, `a == b < c`는 `(a == b) < c`로 묶입니다. 연쇄 비교는 파싱은 되지만 타입 검사기에서 거부됩니다(`Bool`과 숫자의 비교). 대신 `a < b && b < c`로 작성하십시오. `is`와 `in`도 이 수준에 속합니다.

**대입 연산자는 우변 전체를 취합니다.** `x = a ?? b`는 `x = (a ?? b)`입니다. 파이프라인 `|>`(수준 17)만 대입보다 우선순위가 낮으므로, `x = a |> f`는 `(x = a) |> f`로 묶입니다. 값을 파이프에 전달하려면 `x = (a |> f)`처럼 괄호로 감싸십시오.

**전위 연산자는 `as`보다 강하게 결합합니다.** `-a as Int`는 `(-a) as Int`이며, `-2 ** 2`는 `(-2) ** 2`입니다.

## 오버로드 가능한 연산자 {#overloadable-operators}

사용자 정의 타입에서 연산자가 동작하게 하려면 표에 나열된 프로토콜을 구현하십시오.

| 연산자       | 프로토콜                 | 메서드 시그니처                                      |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (`*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`도 동일) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

`T: Neg<Output = Int>`인 경우, `value`가 타입 `T`의 레코드이더라도 `-value`는 `Int`를 반환합니다. 상속된 `Neg` 바운드도 동일한 결과 타입을 제공합니다. `T`의 별도 프로토콜은 자체 `Output`을 선언할 수 있습니다.

가져온 명목 이진 연산자(`==`, `!=`, `<`, `<=`, `>`, `>=`, `-`, 그리고 `Device.CPU == Device.CPU`, `GPUBackend.Metal` 및 제네릭 배리언트 래퍼 같은 인자 없는 합 생성자와 인자가 적용된 합 생성자를 포함한 `Ord.cmp`)는 Tier 0과 Tier 1 AOT 모두에서 피연산자의 정규 선언 명목 소유자(canonical declaring nominal owner)를 통해 해석됩니다. 다른 모듈에 있는 동일한 이름의 타입이 형제 모듈의 연산자 구현을 가로챌 수 없습니다.

## 호출 가능 바운드 {#closure-protocols}

Verum은 Rust 스타일의 `Fn` / `FnMut` / `FnOnce` 프로토콜을 정의하지 **않습니다**.
대신 고차 함수는 함수 타입 문법으로 호출 가능 대상을 직접 제약합니다:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

함수 타입은 `async fn(...) -> ...`, `using [...]` 컨텍스트 절, 그리고 랭크-2 다형성 바인더(`fn<R>(...) -> ...`)와도 조합됩니다.

## 오버로드할 수 없는 연산자 {#non-overloadable-operators}

다음 연산자들은 고정된 의미론을 가집니다:

| 연산자  | 의미                                                 |
|-----------|---------------------------------------------------------|
| `&&`      | 논리 AND, 단락 평가(좌변이 거짓이면 우변을 건너뜁니다). |
| `\|\|`    | 논리 OR, 단락 평가.                              |
| `**`      | 거듭제곱(내장 수치 연산; 오른쪽 결합). |
| `=`       | 대입.                                             |
| `..`      | 배타적 범위(끝값 미포함).                                        |
| `..=`     | 포괄적 범위(끝값 포함).                                        |
| `?`       | `Result.Err` / `Maybe.None` 전파.                  |
| `.await`  | 퓨처 일시 중단(suspension).                                      |
| `is`      | 패턴 검사(`value is Pattern`, `x is Type`).         |
| `as`      | 형 변환(`x as Int`, `&x as *mut T`).          |
| `\|>`     | 파이프 — `a \|> f(args)`는 `f(a, args)`로 디슈거링됩니다.        |
| `??`      | 널 병합 — `a ?? b` = `a.unwrap_or(b)`.            |
| `.`       | 필드 / 메서드 접근.                                  |
| `?.`      | 선택적 체이닝 — `a?.b` = `a.and_then(\|x\| x.b)`.   |
| `..`      | 나머지(rest) / 레코드 갱신(패턴 및 레코드 표현식에서 사용).    |
| `@`       | 패턴 별칭 바인딩; `x @ Pattern`은 `x`를 바인딩하는 *동시에* 검사합니다. |
| `->`      | 함수 타입 / 반환 타입 화살표.                      |
| `=>`      | 매치 분기 화살표 / 클로저 / 람다.                     |

## 범위 연산자 {#range-operators}

두 경계 범위 연산자는 모두 `core.base.iterator.Range<T>`를 생성합니다. 이 값은 반복이 상한을 포함하는지 여부를 기록합니다. `Range<Int>`를 받는 함수는 두 표기법 중 어느 것이든 전달받을 수 있습니다.

| 표현식 | 생성되는 값 |
|------------|----------------|
| `1..4`     | 1, 2, 3        |
| `1..=4`    | 1, 2, 3, 4     |
| `2..2`     | 비어 있음          |

슬라이스 인덱스에서는 양쪽 경계 중 하나를 생략할 수 있습니다. 예를 들어 `&bytes[1..]`은 오프셋 1부터 시작하는 접미사를 빌리고, `&bytes[0..=1]`은 처음 두 바이트를 빌립니다. 범위를 순회하려면 요소 타입에 대한 이터레이터 구현이 필요합니다.

## 단항 참조 연산자 {#unary-reference-operators}

```verum
&x              // Tier 0 관리 참조 (CBGR(권한 기반 세대 참조) < 15 ns 목표)
&checked x      // Tier 1 컴파일러 증명 참조 (0 ns)
&unsafe x       // Tier 2 프로그래머 증명 참조 (0 ns), `unsafe` 블록 필요
&mut x          // 가변 참조
&checked mut x
&unsafe mut x
*x              // 역참조 — &T/&checked T에서는 안전; &unsafe T와 원시 포인터에서는 unsafe
```

[language/references](/ko/docs/language/references)를 참조하십시오.

## 복합 대입 {#compound-assignment}

`a += b`는 `a = a + b`의 문법적 설탕(syntactic sugar)이지만, `AddAssign` 프로토콜이 구현되어 있으면 컴파일러가 이를 호출하여 임시 복사를 방지합니다:

```verum
let mut total = 10;
total += 4;                     // total.add_assign(4)로 디슈거링됨

let mut label = "hello";
label += " world";              // Text는 AddAssign<Text>를 구현함
```

모든 이진 산술/비트 연산자에는 대응하는 `*Assign` 프로토콜이 있습니다.

## `is` 연산자 {#the-is-operator}

```verum
if value is Maybe.Some(x)    { ... }                 // 패턴 검사, x를 바인딩
while result is Pending()    { poll(); }             // 루프 조건
if x is not None             { use(x); }             // 부정
```

`is`는 `==`/`<`/`>`와 같은 우선순위(수준 11)를 가집니다. 이는 패턴 **검사**이며, 패턴이 도입한 바인딩은 접근 가능한 검사 표현식 바깥쪽 스코프에서 유효합니다.

:::note{title="is는 가드를 받지 않으며, 타입 검사는 패턴입니다"}

**패턴 뒤에 가드를 붙이면 파싱 오류가 발생합니다.** `is P if cond` 형태는 존재하지 않으며, 가드된 패턴 검사는 가드 분기가 포함된 `match`로 작성해야 합니다.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**타입 검사는 표현식이 아니라 패턴입니다.** 문법상 `x is Type`이 패턴 위치에 속하므로 `let flag = value is Int;`는 `"Pattern 'Int' is not a defined constant"` 오류와 함께 거부됩니다. 패턴 위치에서는 정상 동작합니다:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

타입 검사는 값의 런타임 타입을 선언된 타입과 비교합니다. 타입 이름 문자열 인덱스를 배리언트 태그와 비교하는 것이 아닙니다.

[language/patterns](/ko/docs/language/patterns) 및 [language/active-patterns](/ko/docs/language/active-patterns)를 참조하십시오.

:::

## `as` 연산자 {#the-as-operator}

`as`는 호환되는 원시 타입, 수치 타입, 문자, 불리언, 포인터, 참조 및 프로토콜 객체 타입 간에 **컴파일러가 검사하는 변환**을 수행합니다:

```verum
let n: Int = 3.7 as Int;        // 0을 향해 3으로 절사 (절사 경고 발생)
let code: Int = 'A' as Int;     // 유니코드 스칼라 값 (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as`는 `From` / `Into` 프로토콜로 디스패치하지 **않으며** `Text`를 파싱할 수도 없습니다(`"42" as Int`는 타입 오류입니다). 텍스트 파싱에는 `Text.parse_int()` 또는 `FromStr.from_str`(예: `"42".parse_int()` 또는 `Int.from_str(&"42")`)을 사용하십시오. 사용자 정의 타입 변환에는 `From.from(...)`, `.into()`, `TryFrom.try_from(...)` 또는 `.try_into()`를 호출하십시오.

## 파이프 `|>`와 메서드 파이프 `|> .method()` {#pipe-and-method-pipe-method}

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// 다음과 동등함:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

일반 함수의 경우:

```verum
value |> transform(extra_arg)
// 다음으로 디슈거링됨:
transform(value, extra_arg)
```

메서드 파이프 형태(`|> .method(args)`)는 체이닝 가능한 파이프라인을 위한 문법 수준의 설탕입니다. [language/syntax](/ko/docs/language/syntax)를 참조하십시오.

## 선택적 체이닝 `?.` {#optional-chaining}

*다음과 동등합니다:*

| | |
|---|---|
| `user?.address?.city?.name` | 어느 단계든 None이면 `Maybe.None`을 반환 |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

각 `?.method()`는 `Maybe.None`에서 단락 평가를 수행하며, 결과 타입은 `Maybe<Final>`입니다.

## 널 병합 `??` {#null-coalesce}

```verum
let name = preferred ?? default ?? "anonymous";
// preferred와 default는 Maybe<Text>; "anonymous"는 최종 대체값
```

`a ?? b`는 `a.is_some()`이면 `a.unwrap()`을, 그렇지 않으면 `b`를 반환합니다. 오른쪽 결합으로 연쇄됩니다(`a ?? b ?? c`는 `a ?? (b ?? c)`로 묶입니다).

## 오류 전파 `?` {#error-propagation}

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // IoError → Error 전파
    let cfg  = parse(&text)?;                        // ParseError → Error 전파
    Result.Ok(cfg)
}
```

`?`는 후위 연산자입니다. `Result.Ok(v)`이면 `v`로 평가되고, `Result.Err(e)`이면 `From`을 통해 내부 오류 타입을 변환한 `Result.Err(From.from(e))`를 조기 반환합니다.

`Maybe`에서도 동작합니다:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None 전파
    Maybe.Some(*head * 2)
}
```

## 우선순위 예시 {#precedence-examples}

```verum
a + b * c == b * c + a          // 파싱 결과:  ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // 파싱 결과:  let v = (x ?? y) |> .foo();
a && b || c                     // 파싱 결과:  ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // 파싱 결과: match (x is Some(v) && v > 0)
-x.y                             // 파싱 결과:  -(x.y)
```

모호해 보이는 코드에는 괄호를 사용하십시오.

## 참고 항목 {#see-also}

- **[문법](/ko/docs/language/syntax)** — 연산자가 문법에 어떻게 통합되는지 설명합니다.
- **[프로토콜](/ko/docs/language/protocols)** — `Add`, `Ord`, `Display`, …
- **[패턴](/ko/docs/language/patterns)** — `is` 패턴 검사.
- **[오류 처리](/ko/docs/language/error-handling)** — 문맥 속에서의 `?` 사용법.
- **[참조](/ko/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
