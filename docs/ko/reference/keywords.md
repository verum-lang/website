---
sidebar_position: 2
title: 키워드
description: Verum의 예약어, 바인딩 불가 키워드, 문맥적 키워드에 대한 전체 3계층 레퍼런스입니다.
locale: "ko"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/ko/docs/reference/keywords"
---

# 키워드 {#keywords}

Verum은 핵심 문법을 간결하게 유지하면서도 일상적인 식별자에 충분한 여지를 남깁니다. 어떤 단어를 변수 이름으로 사용할 수 있는지 이해하는 기준은 **세 가지 계층**으로 나뉩니다.

1. **핵심 예약어 (3개)** — `let`, `fn`, `is`. 어디서나 예약됩니다.
2. **바인딩 위치에서 거부되는 키워드 (추가 51개, 총 바인딩 불가 54개)** — `let <name> = ...`, 함수 매개변수 또는 패턴 바인딩에서 일반 변수로 바인딩할 수 없는 토큰들입니다(추가 `E071` 키워드 `45`개와 `mut`, `ref`, `true`, `false`, `self`, `Self`).
3. **문맥적 키워드** — 특정 문법 슬롯에서만 특별한 의미를 가지며, 그 외의 위치에서는 유효한 식별자로 사용할 수 있는 단어들입니다.

```verum
// Tier 1 및 Tier 2 — 바인딩 위치에서 거부됨
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Tier 3 — 일반 변수로 사용 가능한 문맥적 키워드
let protocol = 6;        // 정상 동작
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="전체 토큰 일치"}
키워드는 전체 토큰 단위로만 일치합니다. `fn_pointer`, `is_valid`, `view_id`, `match_count`처럼 키워드로 시작하더라도 더 긴 식별자는 어디서나 일반 식별자로 취급됩니다.
:::

---

## 빠른 시작 {#quick-start}

Verum의 세 가지 핵심 예약어(`let`, `fn`, `is`)와 합 타입 매칭, 문맥적 식별자(`status`, `ready`)를 함께 살펴봅니다:

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Tier 1 — 핵심 예약어 (3개) {#tier-1-core-reserved-keywords-3}

이 세 토큰은 Verum 구문의 구조적 뼈대를 이루며, 어떤 위치에서도 식별자로 **절대** 사용할 수 없습니다.

| 키워드 | 역할 |
|---|---|
| `let` | 변수 및 패턴 바인딩 (`let x = ...;`). |
| `fn` | 함수 및 제너레이터 정의 (`fn foo() { ... }`, `fn* gen() { ... }`). |
| `is` | 통합 타입 정의 구분자 (`type T is ...;`) 및 패턴 검사 연산자 (`x is Some(v)`). |

```verum
let fn_pointer = compute;   // 유효함 — 전체 토큰만 일치함
let is_ready = true;        // 유효함
```

---

## Tier 2 — 바인딩 위치에서 거부되는 키워드 (추가 51개, 총 바인딩 불가 54개) {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

`let`, `fn`, `is`와 함께 실제 파서(`crates/verum_fast_parser/src/pattern.rs`)는 변수 바인딩 위치(`let <name> = ...`, 함수 매개변수, 구조 분해 패턴 바인딩)에서 **추가 51개 토큰**을 거부하여 **총 54개의 바인딩 불가 식별자**를 구성합니다.

### 추가 `E071` 키워드 45개 {#45-additional-e071-keywords}

다음 45개 단어(또는 위의 Tier 1 키워드 3개 포함 — **총 48개 `E071` 단어**) 중 하나를 바인딩하려고 시도하면 `error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here` 오류로 실패합니다.

| 범주 | 키워드 |
|---|---|
| **제어 흐름 (9)** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **바인딩, 캐스트 및 패턴 (6)** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **선언 및 가시성 (8)** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **비동기, 오류 및 정리 (7)** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **안전성, FFI 및 주입 (4)** | `unsafe`, `ffi`, `extern`, `inject` |
| **타입, 선형성 및 재귀 (8)** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **검증 및 스테이징 (3)** | `decreases`, `quote`, `lift` |

:::warning{title="E071을 유발하는 일상 영어 단어"}
변수나 루프 바인딩 이름을 지을 때 위 표의 짧은 영어 명사와 형용사에 주의하십시오. `view`, `checked`, `match`, `in`, `as`, `async`, `move`, `type`, `where`, `with`, `try`, `mount`, `lift`, `quote`, `linear`, `unknown` 및 모든 제어 흐름 키워드(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`)는 바인딩 위치에서 `E071` 오류를 발생시킵니다. `view_slice`, `is_checked`, `entry`, `kind`처럼 설명적인 명사나 접미사를 붙여 이름을 변경하십시오.
:::

### 특수 바인딩, 리터럴 및 수신자 토큰 6개 {#6-special-binding-literal-and-receiver-tokens}

추가 6개의 렉서 토큰은 전용 패턴, 리터럴 또는 수신자 의미를 가지므로 일반 변수로 바인딩할 수 없습니다.

| 토큰 | 일반 변수로 바인딩할 수 없는 이유 |
|---|---|
| `mut` | 가변 바인딩 수식어(`let mut x = 1;`)로, 뒤에 식별자가 와야 합니다. |
| `ref` | 참조 바인딩 수식어(`let ref x = v;`)로, 뒤에 식별자가 와야 합니다. |
| `true` | 불리언 리터럴로, 변수 바인딩이 아닌 리터럴 패턴으로 파싱됩니다. |
| `false` | 불리언 리터럴로, 변수 바인딩이 아닌 리터럴 패턴으로 파싱됩니다. |
| `self` | 메서드 수신자 값 및 현재 모듈 경로 세그먼트로, `let` 바인딩 패턴이 아닙니다. |
| `Self` | `protocol` 및 `implement` 블록 내부의 구현 대상 타입으로, `let` 바인딩 패턴이 아닙니다. |

```verum
// 6개 모두 일반 `let` 바인딩 위치에서 실패함:
// let mut = 1;     // `mut` 뒤에 바인딩 이름이 와야 함
// let ref = 1;     // `ref` 뒤에 바인딩 이름이 와야 함
// let true = 1;    // 반증 가능한 리터럴 패턴 (E429)
// let self = 1;    // 패턴에 예상치 못한 `self`
// let Self = 1;    // 패턴에 예상치 못한 `Self`
```

---

## Tier 3 — 문맥적 키워드 {#tier-3-contextual-keywords}

문맥적 키워드는 이를 기대하는 문법 슬롯에서만 키워드 의미를 가집니다. 이는 두 그룹으로 나뉩니다. 패턴 파서가 바인딩 이름으로 허용하는 전용 렉서 토큰과, 렉서에게는 일반 `Ident` 토큰으로 보이는 파서 전용 문맥적 식별자입니다.

### 문맥적 렉서 키워드 (58개 토큰) {#contextual-lexer-keywords-58-tokens}

이 58개 토큰은 `crates/verum_lexer/src/token.rs`에 선언되어 있으며 `crates/verum_fast_parser/src/pattern.rs`에서 바인딩 위치로 허용됩니다.

| 그룹 | 키워드 |
|---|---|
| **가시성 (2)** | `internal`, `protected` |
| **모듈 및 선언 (12)** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **수식어 및 스테이징 (4)** | `pure`, `volatile`, `meta`, `stage` |
| **비동기, 스트림 및 컴프리헨션 (9)** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **계약 및 검증 (4)** | `requires`, `ensures`, `invariant`, `result` |
| **증명 DSL 및 한정사 (18)** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **내장 증명 전술 (9)** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="문장 및 절 시작어에 대한 표현식 위치 주의사항"}
위의 58개 토큰이 모두 `pattern.rs`의 패턴 파싱을 통과하기는 하지만, 선언 및 절 시작어의 일부인 `await`, `axiom`, `corollary`, `implement`, `lemma`, `module`, `provide`, `pure`, `theorem`, `using`은 단독 기본 표현식(bare primary expression)으로 파싱되지 **않으며**, `spawn`, `yield`, `forall`, `exists`는 표현식의 시작 위치에 나타날 때 각자의 표현식 형식을 개시합니다. 이 14개 단어는 지역 변수 이름으로 사용하지 마십시오. 반면 `protocol`, `context`, `meta`, `result`, `layer`, `pattern`, `field`, `stage`, `link`, `set`, `gen`, `stream`, `select`, `nursery`, `recover`, `internal`, `protected`, `volatile`, `cases`, `proof`, `ring`, `auto`, `requires`와 같은 일상적인 문맥적 이름은 바인딩과 표현식 모두에서 문제없이 동작합니다.
:::

주요 문맥적 토큰에 대한 참고 사항입니다.

- **`cog`**: 표준 루트 모듈 키워드입니다(`cog.math.Vector`, `public(cog)`). 렉서는 동일한 `TokenKind::Cog` 토큰을 생성하는 호환성 별칭으로 `crate`도 허용하지만, 표준 Verum 철자는 `cog`입니다.
- **`link`**: `mount_stmt`에서 `mount`의 동의어로 허용되지만, 새 코드에서는 `mount`를 사용하는 것이 좋습니다.
- **`layer`**: `provide` 문들을 조합 가능한 컨텍스트 계층으로 묶습니다(`layer AppLayer { provide Db = db; }`, `layer Full = DbLayer + LogLayer;`).
- **`volatile`**: 메모리 매핑 I/O를 위한 포인터 타입 수식어입니다(`*volatile UInt32`, `*volatile mut UInt32`).
- **`set`, `gen`, `stream`**: 컴프리헨션 및 스트림 접두사입니다(`set{x for x in xs}`, `gen{x for x in xs}`, `stream[0..100]`). 뒤에 `{` 또는 `[`가 오지 않으면 일반 식별자로 사용할 수 있습니다.
- **`select`, `nursery`, `calc`**: 뒤에 `{`(또는 옵션과 `{`)가 오면 표현식 형식이 되며, 그렇지 않으면 일반 식별자로 사용됩니다(예: `select(fd)`).
- **`result`**: `ensures` 사후 조건 내부에서 반환값을 가리키며, 그 외의 위치에서는 유효한 지역 변수 이름으로 남습니다.

### 파서 전용 문맥적 식별자 {#parser-only-contextual-identifiers}

이 단어들은 렉서에게 **일반 식별자**(`TokenKind::Ident`)입니다. 파서는 단 하나의 특정 구문 위치에서만 철자를 확인하므로, 그 외의 모든 곳에서는 변수, 매개변수, 함수 이름으로 아무런 제한 없이 사용할 수 있습니다.

| 단어 | 키워드로 동작하는 문법 슬롯 |
|---|---|
| `default` | `implement` 블록 내부의 재정의 가능 항목 수식어 (`default fn fmt(&self) -> Text`). |
| `codata` | 레코드 스타일 공귀납 타입 정의 (`type Str<A> is codata { head: A, tail: Str<A> };`). |
| `impl` | 정적 프로토콜 타입에서 `implement`의 문맥적 별칭 (`fn f(x: impl Display)`). |
| `biased` | 우선순위 기반 `select` 표현식 (`select biased { ... }`). |
| `on_cancel` | `nursery` 블록에 연결되는 취소 핸들러 (`nursery { ... } on_cancel { ... }`). |
| `tactic` | 사용자 정의 증명 전술 선언 (`tactic my_tactic(...) { ... }`). |
| `from` | `obtain`, `corollary` 및 정리 계약에서의 전제 또는 증인 출처. |
| `given` | `theorem` 및 `lemma` 선언의 가설 절. |
| `ghost` | `theorem` 및 `lemma` 선언의 증명 전용 소거 계약 절 접두사. |
| `some` | 존재 타입 접두사 (`some I: Iterator<Item = Int>`). |
| `dyn` | 동적 프로토콜 객체 타입 접두사 (`dyn Display`). |
| `universe` | 제네릭의 우주 수준 매개변수 (`fn retain_at<universe u>(value: Type(u)) -> Type(u)`). |
| `Type` | 타입 우주(`Type`, `Type(0)`, `Type(u)`) 및 카인드 주석 (`F: Type -> Type`). |
| `Prop` | 증명 무관(proof-irrelevant) 명제들의 우주 (`Prop : Type(1)`). |
| `Level` | 우주 수준 카인드 주석 (`u: Level`). |
| `max` | 우주 수준 최댓값 (`Type(max(u, v))`). |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // `implement` 밖에서는 일반 식별자
let tactic = "greedy";  // 전술 선언 밖에서는 일반 식별자
let from = 0;           // 증명 절 밖에서는 일반 식별자
```

---

## 내장 프렐류드 배리언트 토큰 (4개) {#built-in-prelude-variant-tokens-4}

네 개의 대문자 프렐류드 배리언트 이름 또한 `Maybe<T>`와 `Result<T, E>` 패턴 및 표현식이 모호함 없이 직접 파싱되도록 `crates/verum_lexer/src/token.rs`에서 전용 토큰으로 렉싱됩니다.

```
Some    None    Ok    Err
```

렉서의 `TokenKind` 열거형은 모두 합쳐 **116개**의 키워드 및 배리언트 토큰을 정의합니다: 핵심 예약어 **3개** + 추가 바인딩 불가 토큰 **51개** + 문맥적 렉서 키워드 **58개** + 프렐류드 배리언트 토큰 **4개**.

---

## 키워드가 아닌 토큰 {#tokens-that-are-not-keywords}

다른 언어에서 익숙한 여러 기호와 단어는 Verum에서 키워드가 **아닙니다**.

- **`!`**: 연산자 토큰(표현식에서의 논리 NOT)이며 타입 위치에서는 네버/바닥 타입(`fn diverge() -> !`)입니다. Verum에는 `!` 접미사 매크로가 없습니다.
- **`null`**: 키워드가 아닙니다. 안전한 코드에서는 `Maybe.None`을 사용하고, 원시 포인터에는 `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()`를 사용하십시오.
- **`Pi`**: 키워드가 아닙니다. 의존 함수는 일반 `fn` 선언으로 작성합니다(`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`).
- **`imax`**: 우주 수준 표현식에서 지원되지 않습니다(`max(u, v)`를 사용하십시오).
- **`struct`, `enum`, `trait`**: Verum 키워드가 아닙니다. Verum은 통합된 `type Name is ...;` 정의를 사용합니다(`type Point is { ... };`, `type Option<T> is None | Some(T);`, `type Display is protocol { ... };`).

---

## 문법 레퍼런스 {#grammar-reference}

공식 키워드 생성 규칙은 [문법(EBNF)](/ko/docs/reference/grammar-ebnf) 명세에 정의되어 있습니다.

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## 참고 항목 {#see-also}

- **[문법(EBNF)](/ko/docs/reference/grammar-ebnf)** — 전체 어휘 및 구문 생성 규칙.
- **[구문](/ko/docs/language/syntax)** — Verum 구문 안내.
- **[연산자](/ko/docs/reference/operators)** — 연산자 우선순위 및 결합성.
- **[내장 함수](/ko/docs/reference/builtins)** — `!` 없이 제공되는 컴파일러 내장 함수.
