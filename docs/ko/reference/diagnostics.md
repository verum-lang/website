---
sidebar_position: 13
title: "진단 코드"
description: "가장 자주 마주치게 되는 진단 코드의 의미와 주요 원인입니다."
locale: "ko"
canonicalId: "reference/diagnostics"
canonicalSha256: "38fe76912fe3afb8"
slug: "/ko/docs/reference/diagnostics"
---

# 진단 코드 {#diagnostic-codes}

모든 컴파일러 진단에는 고유하고 안정적인 코드가 부여됩니다.

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

이 페이지는 모든 코드를 다루지 않고 가장 자주 접하게 되는 코드들을 설명합니다.
컴파일러 자체 레지스트리에는 훨씬 더 많은 코드가 있으며, 여기에 나열되어 있든
없든 `verum explain <code>`를 실행하면 모든 코드에 대한 설명이 출력됩니다.

코드는 범주별로 묶여 있으며, 번호 대역을 보면 어느 단계에서 프로그램이 거부되었는지
알 수 있습니다. 대개 그것만으로도 어디를 살펴봐야 할지 알 수 있습니다. `E1xx`는
컴파일러가 이름을 찾지 못했다는 뜻이므로 `mount`나 철자 문제이고, `E4xx`는 모든
이름을 찾았으나 타입이 서로 맞지 않는다는 뜻입니다.

| 대역 | 범주 | 단계 |
|-------|----------|-------|
| `E0xx` | 파싱 | 렉싱(lexing) 및 파싱 |
| `E1xx` | 이름 해석 | 이름을 선언에 바인딩 |
| `E2xx` | 모듈 | `mount` 해석 및 가시성 |
| `E3xx` | 메모리 | CBGR(권한 기반 세대 참조): 이동, 대여, 수명 |
| `E4xx` | 타입 | 추론, 단일화(unification), 프로토콜 |
| `E5xx` | 검증 | 계약, 정제(refinement), SMT |
| `E6xx` | 컨텍스트 | `using [...]` 의존성 시스템 |
| `E7xx` | 비동기 | Future, 태스크, 취소 |
| `E8xx` | FFI | 외부 경계 및 ABI |
| `E9xx` | 내부 | 컴파일러 버그 — 제보해 주십시오 |

## 빠른 시작 {#quick-start}

실행 가능하고 진단 오류가 없는 예제에서 철저한 합 타입 매치(`E0601` 방지)와 한정된 `let ... else` 구조 분해(`E429` 회피)를 작성해 보겠습니다:

```verum
type ParseCode is Ok(Int) | BadToken(Text);

fn render_code(c: &ParseCode) -> Text {
    match c {
        ParseCode.Ok(n) => f"ok:{n}",
        ParseCode.BadToken(tok) => f"err:{tok}",
    }
}

fn main() {
    // Exhaustive match prevents E0601; qualified variant binding avoids E429
    let res = ParseCode.Ok(200);
    assert_eq(render_code(&res), "ok:200");
    let Maybe.Some(v) = Maybe.Some(7) else { panic("missing") };
    assert_eq(v, 7);
    print(f"ref-diagnostics ok: {render_code(&res)}");
}
```

## 4자리 코드는 다른 체계를 따릅니다 {#four-digit-codes-are-a-different-scheme}

`E` 뒤에 4자리 숫자가 붙은 코드는 위의 표를 따르지 않으므로, 3자리 코드처럼 읽으면
엉뚱한 단계를 찾게 됩니다. 예를 들어 `E0101`은 파싱 오류가 아니라 **메모리** 오류입니다.

    error<E0101>: use-after-free detected          ← E0xx 파싱이 아니라 메모리 오류
    error<E0900>: denied lint: unstable intrinsic  ← 린트(3자리 표에는 해당 대역 자체가 없음)

| 대역 | 범주 | 코드 수 | 예시 |
|-------|----------|-------|---------|
| `E00xx` | 파싱 / 내부 | 11 | `E0001` expected function body or semicolon |
| `E01xx` | 메모리 | 3 | `E0101` use-after-free detected |
| `E02xx` | 타입 | 5 | `E0203` `?` operand error type does not convert |
| `E03xx` | 타입 / 컨텍스트 / 검증 | 19 | `E0307` advanced protocol constraint unsatisfied |
| `E04xx` | 모듈 / 이름 / 파싱 / 타입 | 15 | `E0401` stdlib bootstrap could not resolve a module surface |
| `E05xx` | 린트 / 검증 | 2 | `E0500` denied lint (general) |
| `E06xx` | 타입 | 2 | `E0601` non-exhaustive patterns |
| `E07xx` | 컨텍스트 / 내부 | 3 | `E0700` VBC codegen received the wrong input form |
| `E08xx` | 컨텍스트 / 내부 | 4 | `E0800` VBC monomorphization received the wrong input form |
| `E09xx` | 린트 | 7 | `E0900` denied lint: unstable intrinsic |
| `E10xx` | 린트 | 6 | `E1000` denied lint: unused stage |

## 파싱 계열은 16진수입니다 {#the-parse-family-is-hexadecimal}

48개의 코드는 숫자가 있을 법한 자리에 알파벳을 포함하고 있습니다(`E0A0`부터 `E0E2`까지).
이는 오타가 아닙니다. 파싱 계열은 처음부터 **16진수**로 번호가 매겨져 있었기 때문에,
`E010`은 10번이 아니라 16번 파싱 오류이고 `E0E2`는 226번 파싱 오류입니다. `E0A0`
아래의 모든 코드는 숫자로만 표기되므로 페이지상에서는 진법이 드러나지 않으며, 그 결과
문자를 만나기 전까지는 10진수처럼 읽히게 됩니다.

이 48개 코드는 모두 파싱 오류이므로, 첫 번째 표의 `E0xx` 행을 참조하면 됩니다.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| 대역 | 개수 | 시작 | 끝 |
|-------|-------|-------|------|
| `E0Axx` | 13 | `E0A0` throw without expression | `E0AC` invalid yield |
| `E0Bxx` | 16 | `E0B0` generic type args unclosed angle | `E0BF` invalid unary op |
| `E0Cxx` | 10 | `E0C0` tagged literal missing string | `E0C9` invalid let pattern |
| `E0Dxx` | 6 | `E0D0` trailing separator | `E0D5` empty shape params |
| `E0Exx` | 3 | `E0E0` rust keyword used | `E0E2` rust macro syntax |

`E0Exx` 대역은 Rust 마이그레이션 대역으로 정확히 3개 코드로 이루어져 있습니다.
Rust 키워드(`E0E0`), Rust 타입 이름(`E0E1`), `name!(...)` 매크로 호출(`E0E2`)입니다.
전체 레지스트리에서 설명에 Rust가 언급되는 코드는 이 세 개뿐입니다.

레지스트리는 경고 코드(`W…`)와 함께 네 가지 오류 코드 체계 — 3자리(`Exxx`),
4자리(`E0xxx`), 16진수 파싱 코드(`E0Axx`–`E0Exx`), 그리고 70개의 컴파일 타임
메타 오류 코드(`M000`–`M607`) — 를 포괄합니다. 아래 섹션들은 일반 프로그램이
주로 마주치는 3자리 계열을 다룹니다. 어느 체계의 코드든 `verum explain <code>`를
실행하면 해당 항목을 출력하며, `E0E2`의 경우 Rust-Verum 전체 매핑 표를
출력합니다.

## 파싱 — `E0xx` {#parse-e0xx}

| 코드 | 의미 | 발생 여부 |
|------|---------|----------|
| `E001` | 닫히지 않은 문자 리터럴 | 예 |
| `E002` | 잘못된 이스케이프 시퀀스 | 예 |
| `E003` | 잘못된 숫자 리터럴 | 예 |
| `E004` | 빈 문자 리터럴 | 예 |
| `E005` | 잘못된 보간 구문 | 예 |
| `E006` | 알 수 없는 토큰/문자 | 예 |
| `E007` | 잘못된 부동소수점 리터럴 | **아니오** |

`E007`은 발생 지점(emit site)이 없는 레지스트리 항목입니다. 잘못된 부동소수점 리터럴은
정수 리터럴 코드나 그 뒤를 잇는 토큰에 대한 `E001`로 보고됩니다. 이 코드가 실제로
존재하기 때문에, 이를 검색한 독자가 왜 전혀 나타나지 않는지 의아해하지 않도록 여기에
인용해 두었습니다.

처음 보면 다소 낯설게 읽히기 때문에 별도로 짚고 넘어갈 만한 파싱 오류가 있습니다.
`match` 검사 대상(scrutinee) 자리에 레코드 리터럴을 직접 넣으면 파서가 리터럴의 `{`를
`match` 본문의 시작으로 해석합니다.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // 먼저 바인딩
match s { ... }
```

## 이름 해석 — `E1xx` {#name-resolution-e1xx}

| 코드 | 의미 | 발생 여부 |
|------|---------|----------|
| `E100` | 정의되지 않은 변수 | 예 |
| `E101` | 타입을 찾을 수 없음 — 스코프에 해당 이름의 선언이 없음 | 예 |
| `E102` | 함수 또는 메서드의 인자 개수가 올바르지 않음 | 예 |
| `E103` | 타입에서 필드를 찾을 수 없음 | 예 |
| `E104` | 중복 정의 | **아니오** |
| `E105` | 모호한 이름 — 여러 프로토콜을 가리키거나 둘 이상의 모듈에서 가져왔을 수 있음 | 예 |
| `E106` | 해석되지 않은 타입 자리표시자 | 예 |

`E104`에는 발생 지점이 없으며, 재선언은 타입 코드 아래에서 보고됩니다.
`E106`은 사용 지점의 미정의 타입 이름인 `E101`과 달리, 타입이 *참조되었지만
전혀 정의되지 않았을 때* 발생합니다.

`E102`는 너무 적은 인자로 함수를 호출한 경우도 포함하며, 메시지에서 인자 수(arity)를
명시합니다.

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103`은 필드 이름이 *그럴듯해 보일 때* 주의 깊게 읽어야 하는 오류입니다. 해당 타입에
그런 필드가 없다는 뜻이며, 대개 호출 지점이 이름 변경을 따라가지 못했을 때(`pre_release` vs `prerelease`,
`peer_addr` vs `peer`) 발생합니다.

## 모듈 — `E2xx` {#module-e2xx}

| 코드 | 의미 | 발생 여부 |
|------|---------|----------|
| `E200` | 임포트 대상 없음 | **아니오** — 아래 참조 |
| `E201` | 순환 임포트 | 예 |
| `E202` | 가시성 오류 — 지정된 항목이 이 모듈에서 보이지 않음 | 예 |
| `E203` | 모듈을 찾을 수 없음 | **아니오** — 아래 참조 |
| `E204` | 순환 상수 의존성 | 예 |

:::note{title="누락된 임포트와 모듈은 E401 및 E402로 보고됩니다"}
`E201`(순환 임포트), `E202`(모듈 및 필드 비공개를 강제하는 가시성 오류),
`E204`(순환 상수 의존성)는 타입 검사기에서 활발하게 발생합니다.

`E200`과 `E203`은 발생 지점이 없는 레지스트리 항목입니다. 누락된 모듈과 누락된
임포트 심볼은 대신 `E4xx` 타입 코드로 보고됩니다.

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

`mount` 문에서 누락된 모듈 때문에 `E402`를 보거나 누락된 심볼 때문에 `E401`을
보았다면 아래의 `E4xx` 표를 참조하십시오. 해당 코드들은 모듈 조회 실패 외에도 여러
의미를 함께 지닙니다.
:::

[레코드 필드](/ko/docs/language/types#field-visibility)에서 `E202`가 발생하면 해당 타입의
공개 팩토리나 접근자를 사용하십시오. 컴파일러가
[가시성 메타데이터](/ko/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility) 누락을
보고하는 경우 선언 cog를 소스에서 다시 빌드하십시오.

## 메모리 — `E3xx` {#memory-e3xx}

| 코드 | 의미 |
|------|---------|
| `E310` | 대여 충돌; 이동 후 사용(use after move), 잘못된 인덱스, 이스케이프할 수 있는 `&checked` 참조도 포함 |
| `E311` | 필드가 이미 대여됨 — 그 필드가 대여 중인 동안에는 대여할 수 없음 |
| `E312` | 수명(lifetime) 오류 |
| `E313` | 대여 중인 동안에는 값을 이동할 수 없음 |
| `E314` | 대여 충돌 |
| `E302` | 루프 내에서 아핀(affine) 값이 사용됨 |
| `E303` | 선형(linear) 값이 정확히 한 번 소비되지 않음 |
| `E304` | 아핀 값이 두 번 이상 사용됨 |
| `E305` | 초기화되지 않았거나 부분적으로만 초기화된 값 사용 |
| `E306` | 권한(capability) 위반 |
| `E320` | 스택 할당이 안전 한도를 초과함 |
| `E321` | 무한 재귀가 감지됨 |
| `E370` | 재귀 타입에서의 양수성(positivity) 위반 |

이러한 진단이 강제하는 3계층 참조 모델에 대해서는 [CBGR(권한 기반 세대 참조)](../language/cbgr.md)을
참조하십시오.

## 타입 — `E4xx` {#type-e4xx}

이 중 네 가지는 둘 이상의 의미를 가집니다. 대개 두 번째 의미를 더 자주 만나게 되므로,
아래 표에는 레지스트리 자체의 문구를 그대로 실었습니다.

| 코드 | 의미 |
|------|---------|
| `E400` | 타입 불일치 |
| `E401` | 지정된 모듈에서 이름을 찾을 수 없음; 또한 잘못된 대입이나 캐스트 |
| `E402` | **모듈을 찾을 수 없음**; 또한 `Send` 미구현, 그리고 `Int`/`Float` 혼합 산술 연산 |
| `E403` | 무한(자기 참조) 타입; 또한 `Sync` 미구현, 그리고 정의되지 않은 함수 |
| `E404` | 추론된 타입이 완전히 결정되지 않음 — 타입 어노테이션을 추가하십시오; 또한 프로토콜 구현 누락, 알 수 없는 필드 또는 메서드 |
| `E405` | 프로토콜 메서드가 구현되지 않음 |
| `E406` | 타입 추론 실패 |
| `E407` | 간접 참조(indirection) 없는 재귀 타입 |
| `E408` | 의존 값 인자 개수(arity) 불일치 |
| `E412` | 값이 함수가 아님 |
| `E413` | const 제네릭 매개변수 불일치 |
| `E414` | 모호한 타입: 추가 컨텍스트 없이는 추론할 수 없음 |
| `E415` | 이름이 타입이 아님 |
| `E416` | 함수 외부에서 `?`가 사용됨 |
| `E417` | 타입 정의 간의 순환 |
| `E418` | 존재(existential) 타입이 스코프를 벗어남 |
| `E419` | 존재 바운드가 충족되지 않음 |
| `E420` | 카인드(kind) 불일치 |
| `E421` | 타입 생성자 인자 개수 불일치 |
| `E422` | 연관 타입(associated type)을 해석할 수 없음 |
| `E423` | 모호한 연관 타입 |
| `E424` | 부정 바운드(negative bound) 위반 |
| `E425` | 특수화(specialization) 중첩 |
| `E426` | 고계(higher-kinded) 바운드가 충족되지 않음 |
| `E429` | 항상 매칭되어야 하는 위치에 반박 가능한(refutable) 패턴이 사용됨 |
| `E434` | 이 런타임에서 명시적으로 사용할 수 없는 연산이거나 유효하지 않은 `@stub_runtime` 선언 |

`E400`은 값, 참조 권한, 호출 가능 객체 속성(callable-property) 타입 불일치뿐만 아니라
메서드 타입 검사 중 발생하는 메서드 누락 및 수신자(receiver) 미해석 오류도 다룹니다.

### `E429` — 패턴이 반드시 매칭되어야 합니다 {#e429-the-pattern-has-to-match}

세 가지 위치에서는 단 하나의 값에 대해 정확히 한 번 바인딩이 일어나므로, 여기에 사용되는
패턴은 매번 반드시 매칭되어야 합니다. 즉 함수 매개변수(호출자가 전달하는 값에 매칭),
일반 `let`, 그리고 컴프리헨션(comprehension)의 `let` 절(행마다 한 번 바인딩)입니다.

```verum
let n = 5;
let 7 = n;                       // E429: 리터럴은 여러 값 중 하나만 매칭
let 1..=9 = n;                   // E429: 범위 패턴, 동일한 이유
let 1 | 2 = n;                   // E429: or-패턴, 한쪽 대안이 실패할 수 있음

set{ y for x in xs let 7 = x }   // E429: 이 절은 행마다 한 번씩 바인딩함
```

반박 가능한 경우에는 전용 형식인 `let … else { … }`를 사용하며, 컴프리헨션에서는
바인딩 **전에** `if` 절로 걸러냅니다.

```verum
let Maybe.Some(x) = v else { return; };            // 정상

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // 먼저 필터링
     let pair = email.split_once(&"@").unwrap() }  // 그다음 바인딩
```

:::caution{title="일반 let 바인딩의 배리언트 패턴"}
`else` 분기가 없는 `let Maybe.Some(x) = v;`와 같은 수식된 배리언트 패턴은
세 가지 반박 불가능 위치(`let`, 함수 매개변수, 컴프리헨션 `let` 절) 모두에서
`error<E429>`로 거부됩니다. `let Some(x) = v;`와 같은 비수식 단독 배리언트
패턴은 수식자 없이 반박 가능성을 판별하려면 해석된 타입 정보가 필요하므로
아직 구문 수준에서 검사되지 않습니다. 매칭되는 타입에 배리언트가 둘 이상 있을 때는
항상 `let … else`를 작성하십시오.
:::

`E401`과 `E402`는 타입 오류와 함께 모듈 조회 실패도 전달하므로 코드뿐만 아니라
진단 메시지도 함께 읽으십시오. `E200`과 `E203`은 발생 지점이 없는 예약된
레지스트리 항목으로 남아 있습니다.

`E400`의 경우 메시지를 읽어 어떤 타입 정보가 사용 가능한지 확인하십시오.

**컴파일러가 수신자(receiver) 타입을 추론할 수 없는 경우.** `item.consume()`에서
수신자는 `item`입니다. 이전 오류가 있는지 정의 부분을 확인하십시오. 초기화식의 호출이
실패했다면 그 호출을 먼저 고친 뒤 다시 확인하십시오. 수신자가 제약 없는 클로저
매개변수라면 타입을 명시하십시오. 메시지가 구체적인 타입과 누락된 메서드를 지적한다면
메서드 철자와 스코프 내의 프로토콜을 확인하십시오.

**타입 불일치**는 기대한 타입(expected)과 표현식이 생성한 타입(found)을 나란히
보여 줍니다. 흔한 사례는 다음과 같습니다.

**컨테이너는 그 요소가 아닙니다.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

인덱싱을 하면 요소(`let y: Int = xs[0];`)를 얻고 `xs.len()`은 개수를 반환합니다.
컬렉션이 정수를 대신할 수는 없습니다. 어떤 타입이 어떤 타입을 대신할 수 있는지, 그리고
컨테이너가 왜 제외되는지는 [강제 변환 마커](../language/coercion-markers.md)를 참조하십시오.

**합 타입은 그 페이로드가 아닙니다.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

값이 없는 경우에 대한 처리가 포함되도록 `match`, `unwrap_or`, `?` 등으로 명시적으로
언래핑하십시오.

**`Maybe`가 두 번 감싸진 경우.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first()는 이미 Maybe<Int>입니다
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

해결 방법은 `xs.first()`를 직접 반환하는 것입니다.

**간접 호출에는 해석된 시그니처가 필요합니다.**

컴파일러가 저장된 함수의 타입을 결정할 수 없을 때, 진단은 1 기반(one-based) 위치로
매개변수를 지목하거나 반환 타입을 가리킵니다. 함수를 생성하거나 호출할 때 전달한
타입 인자를 확인하십시오. 해석되지 않은 연관 타입의 경우에는 어느 프로토콜 구현이
이를 제공하는지 확인하십시오. 타입 중첩이나 크기 한도 오류는 컴파일러가 시그니처
검사를 마칠 수 없었음을 의미합니다.

**네이티브 배열 접근에는 알려진 저장소 레이아웃이 필요합니다.**

고정 배열은 패킹된 저장소나 리스트 표현을 사용할 수 있습니다. 길이를 읽거나 요소에
접근하려면 네이티브 컴파일러가 해당 연산에 어떤 레이아웃이 도달하는지 알아야 합니다.
각 분기의 반환값과 진단에 이름이 나온 함수에 전달된 인자들을 확인하십시오.

함수 내부의 오류에서 VBC(Verum 바이트코드) 명령어 번호는 함수 바이트코드 내에서의
0 기반(zero-based) 위치입니다. 대신 매개변수 검사를 언급하는 메시지는 들어오는 인자
레이아웃을 가리킵니다. 실패를 제보할 때는 함수 이름과 전체 진단 메시지를 함께 포함하십시오.

**호출 가능(callable) 바운드는 관측된 속성과 별개입니다.**

호출 가능 속성 바운드가 일치하지 않을 때, 진단은 요구되는 바운드와 사용 가능한 본문
정보를 모두 보여 줍니다. 예를 들어 `bound: excludes {Async}`는 동기 실행을 약속하는 반면,
`bound: unrestricted`는 그러한 약속을 제공하지 않습니다.
`observed: unknown`은 유한한 본문 속성 집합이 확립되지 않았음을 뜻할 뿐, 해당 함수가
비동기인지 동기인지가 알려져 있다는 뜻은 아닙니다.
`bound: at most {Async}`와 같은 상한은 해당 속성이 관측되었다고 주장하지 않으면서
그 속성을 허용합니다. 알려진 `observed: {Async}`는 `async fn` 접두사와 함께 표시되며,
알려진 `observed: Pure`에는 비동기 속성이 없습니다.

대괄호로 묶인 이러한 표기는 소스 구문이 아니라 진단 증거입니다. 속성을 알 수 없는
콜백은 여전히 `Async`를 배제하는 바운드를 충족할 수 없습니다. 호출 가능 어노테이션에
대해서는 [함수](../language/functions.md)를 참조하십시오.

`E407`은 타입이 간접 참조 없이 자기 자신을 포함하고 있음을 의미합니다. 이 경우
값 하나에 무한한 크기가 필요하게 됩니다. 재귀 발생 지점을 할당 뒤로 옮기는 `Heap<T>`를
삽입하십시오.

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

참고로 이러한 트리 위를 재귀적으로 *순회*할 때는 자식을 넘기기 전에 `Heap`을 열어야
합니다. `&Tree`가 기대되는 곳에 `left`를 그대로 전달하면 `E407`이 아니라 `E400`이
발생합니다.


## 검증 — `E5xx` {#verification-e5xx}

| 코드 | 의미 |
|------|---------|
| `E500` | 계약 위반 |
| `E501` | 잘못된 정제 술어; 또는 순수(pure)로 선언된 메타 함수에 부수 효과가 있음 |
| `E502` | 메타 함수가 컴파일 타임에 사용할 수 없는 런타임 컨텍스트를 사용함 |
| `E503` | 순수 함수에 부수 효과가 있음 |
| `E504` | 비동기 컨텍스트 외부에서 `.await`가 사용됨 |
| `E505` | 공재귀(corecursive) 함수가 비생산적(non-productive)임 |
| `E506` | 메타 인자가 정제(refinement)를 위반함 |

`E501`은 정제 술어가 잘못 형성되었거나(`invalid refinement predicate`)
`meta fn`이 부수 효과를 수행할 때(`must be pure but has side effects`)
프로그램을 거부합니다. [정제 타입](../language/refinement-types.md)을 참조하십시오.

`E504`는 `.await`가 비동기 컨텍스트(`async fn`, `async` 블록 또는 `async`
클로저) 외부에 나타날 때 타입 검사기에서 발생합니다.

## 컨텍스트 — `E6xx` {#context-e6xx}

| 코드 | 의미 | 발생 여부 |
|------|---------|----------|
| `E600` | 컨텍스트가 제공되지 않음 | 예 |
| `E601` | 컨텍스트 충돌 | **아니오** |
| `E602` | 컨텍스트 순환 | **아니오** |
| `E603` | 컨텍스트 불일치 | 예 |
| `E604` | 이곳에서는 컨텍스트가 허용되지 않음 | 예 |
| `E605` | 정의되지 않은 컨텍스트 | 예 |
| `E606` | 컨텍스트에 해당 메서드가 없음 | 예 |
| `E607` | 잘못된 하위 컨텍스트 | 예 |
| `E608` | 제외된 컨텍스트가 사용됨 | 예 |
| `E609` | 전이적 부정 컨텍스트(negative-context) 위반 | 예 |
| `E610` | `using` 절에 컨텍스트가 아닌 프로토콜이 사용됨 | 예 |
| `E611` | 직접 부정 컨텍스트 위반 | 예 |
| `E612` | 컨텍스트 별칭 충돌 | 예 |
| `E613` | 컨텍스트가 사용되었으나 함수 시그니처에 선언되지 않음 | 예 |

`E600`은 `using [Database]`로 선언된 함수가 해당 컨텍스트에 대한 `provide`가 없는
스코프에서 호출되었음을 뜻합니다. [컨텍스트 시스템](../language/context-system.md)을
참조하십시오.

`E601`과 `E602`는 활성 발생 지점이 없는 예약된 레지스트리 항목입니다.
가시성 오류는 [`E202`](#module-e2xx)로, 모호한 이름은
[`E105`](#name-resolution-e1xx)로 보고됩니다.

## 비동기 — `E7xx`, FFI — `E8xx`, 내부 — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="이 대역의 코드 대부분은 예약되어 있습니다"}
이 표에서 컴파일러가 실제로 발생시키는 코드는 네 개(`E707`, `E803`, `E804`, `E808`)뿐입니다.
나머지 열 개(`E700`–`E702`, `E800`–`E802`, `E900`–`E902`)는 발생 지점이 없는
예약된 레지스트리 항목입니다.

| 코드 | 의미 | 발생 여부 |
|------|---------|----------|
| `E700` | Future가 예기치 않게 취소됨 | 아니오 |
| `E701` | 비동기 경계 위반 | 아니오 |
| `E702` | 태스크 조인(join) 오류 | 아니오 |
| `E707` | 안전하지 않은 함수 호출 또는 안전하지 않은 프로토콜 구현에는 `unsafe` 블록이나 `unsafe implement`가 필요함 | 예 |
| `E800` | 안전하지 않은 FFI 위반 | 아니오 |
| `E801` | ABI 불일치 | 아니오 |
| `E802` | FFI에서 널 포인터 역참조 | 아니오 |
| `E803` | 인라인 어셈블리 const 피연산자의 잘못된 타입 | 예 |
| `E804` | 인라인 어셈블리 출력 피연산자가 lvalue가 아님 | 예 |
| `E808` | 하나의 컨텍스트에 대한 중복 `provide` | 예 |
| `E900` | 내부 컴파일러 오류 | 아니오 |
| `E901` | 컴파일러 단언 실패 | 아니오 |
| `E902` | 예기치 않은 컴파일러 상태 | 아니오 |

예약된 코드들이 나열된 이유는 진단 레지스트리에 존재하며 `verum explain <code>`가
이를 문서화하기 때문입니다. `E707`, `E803`, `E804`, `E808` 외의 비동기 및 FFI 오류는
`E4xx` 타입 오류나 `E504`(비동기 컨텍스트 외부의 `.await`)로 나타나며,
내부 컴파일러 실패는 코드화된 진단 대신 백트레이스(backtrace)와 함께 중단됩니다.
:::

만약 `E9xx`가 실제로 나타난다면 이는 여러분의 프로그램 문제가 아니라 컴파일러
버그입니다. 이를 재현하는 가장 작은 입력과 함께 제보해 주십시오.

## 진단 읽기 {#reading-a-diagnostic}

세 가지 습관이 도움이 됩니다.

1. **가장 먼저 실패한 표현식부터 시작하십시오.** 타입 불일치의 경우 `expected`와
   `found`를 비교하십시오. 어노테이션과 표현식 중 하나를 수정해야 할 수 있습니다.
   뒤쪽 메서드 호출에 추론된 수신자 타입이 없다면 앞선 표현식을 고친 뒤 다시 확인하십시오.
2. **줄 번호보다 캐럿(`^^^^`)을 신뢰하십시오.** 주변 줄은 위치 파악을 위해 보여 줄
   뿐이며, 실제로 실패한 하위 표현식을 가리키는 것은 `^^^^`입니다.
3. **`E4xx` 앞의 `E1xx`가 보통 그 원인을 설명해 줍니다.** 컴파일러가 해석하지 못한
   이름은 그 뒤의 모든 추론을 저하시킵니다. 나머지를 읽기 전에 첫 번째 진단을 먼저
   고치고 다시 실행하십시오.
