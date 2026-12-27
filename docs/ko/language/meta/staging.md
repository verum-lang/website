---
sidebar_position: 5
title: "다단계 인용(Multi-Stage Quoting)"
description: "Verum의 N단계 스테이징 메타프로그래밍 — meta(N), quote(M), 단계 간 lift, $(stage N){ ... }, 그리고 $$ 이스케이프."
locale: "ko"
canonicalId: "language/meta/staging"
canonicalSha256: "ae1a75c5dc560a1c"
slug: "/ko/docs/language/meta/staging"
---

# 다단계 인용(Multi-stage quoting) {#multi-stage-quoting}

단일 스테이지 메타프로그래밍에서 `meta fn`은 **스테이지 1**에서 실행되어 **스테이지 0**(런타임)용 코드를 생성합니다. Verum은 이를 **N단계 인용(N-stage quoting)**으로 일반화합니다. 스테이지 2 함수는 스테이지 1 메타 함수를 생성하고, 스테이지 3 함수는 스테이지 2 함수를 생성하는 식으로 동작합니다.

## 빠른 시작 {#quick-start}

컴파일 타임 스테이징(`const` 상수로 평가되는 `@const fn`)을 `fn main()`의 스테이지 0 런타임 실행과 분리합니다:

```verum
@const
fn bytes_for_pages(pages: Int, page_size: Int) -> Int {
    pages * page_size
}

const REGION_BYTES: Int = bytes_for_pages(4, 1024);
const ARENA_BYTES: Int = bytes_for_pages(16, 4096);

fn main() {
    assert_eq(REGION_BYTES, 4096);
    assert_eq(ARENA_BYTES, 65536);
    print(f"meta-staging ok: region={REGION_BYTES}, arena={ARENA_BYTES}");
}
```

## 스테이지와 스테이지 산술 {#stages-and-stage-arithmetic}

| 스테이지 | 문법 | 생성 대상 |
|:-----:|------|-----------|
| 0 | `fn` (런타임) | 런타임에 실행 |
| 1 | `meta fn` / `meta(1) fn` | `quote { ... }` 또는 `quote(0) { ... }` → 스테이지 0 코드 |
| 2 | `meta(2) fn` | `quote { ... }` 또는 `quote(1) { ... }` → 스테이지 1 `meta fn` 코드 |
| 3 | `meta(3) fn` | `quote { ... }` 또는 `quote(2) { ... }` → 스테이지 2 `meta(2) fn` 코드 |

근본적인 스테이지 일관성 불변식(`grammar/verum.ebnf`의 `meta_modifier` 및 `quote_expr`, 오류 코드 **`M405`**로 강제됨):

> 스테이지 `N`의 함수 내부에서 인자 없는 `quote { ... }`는 스테이지 `N - 1`을 대상으로 합니다.
> 명시적 `quote(M) { ... }`는 **반드시 `M < N`을 만족해야 합니다**.

`meta(2) fn` 내부에 직접 `quote(2) { ... }`를 작성하는 것은 스테이지 오류(`M405: Quote stage 2 >= current stage 2`)입니다. 스테이지 2 함수는 `quote(1) { ... }`(또는 인자 없는 `quote { ... }`)로 **스테이지 1** 코드를 인용하고, 그렇게 생성된 스테이지 1 `meta fn` 내부에서 `quote(0) { ... }`(또는 인자 없는 `quote { ... }`)로 **스테이지 0** 코드를 인용합니다.

## 다단계가 가치 있는 경우 {#when-multi-stage-is-worth-it}

대부분의 컴파일 타임 코드에는 스테이지 1만으로도 충분합니다. 진정한 2단계 생성 문제가 있을 때 `meta(2)`를 사용하십시오:

- **매크로 생성 라이브러리** — 사용자가 제공한 스키마나 프로토콜에 맞춘 특화된 스테이지 1 파생 또는 코덱을 라이브러리가 생성합니다.
- **스테이징 특수화(Staged specialisation)** — 스테이지 2가 고정된 차원이나 레이아웃에 특수화된 스테이지 1 생성기를 방출하고, 스테이지 1이 이를 런타임 커널로 확장합니다.
- **전술(Tactic) 생성기** — 스테이지 2가 재사용 가능한 스테이지 1 증명 전술을 생성합니다.

## 스테이지 2 함수 선언하기 {#declaring-a-stage-2-function}

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene};

meta(2) fn generator_for<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fn_ident = Token.ident(f"make_{TypeInfo.simple_name_of<T>().to_lower()}");
    let ty_ident = Token.ident(name);

    // 스테이지 2는 quote(1)(또는 기본 quote)로 스테이지 1 코드를 생성합니다:
    quote(1) {
        meta fn inner() -> TokenStream
            using [TypeInfo, Hygiene]
        {
            // 스테이지 1은 quote(0)(또는 기본 quote)로 스테이지 0 런타임 코드를 생성합니다:
            quote(0) {
                fn $$fn_ident() -> $$ty_ident {
                    $$ty_ident.default()
                }
            }
        }
    }
}
```

바깥쪽에서 안쪽으로 읽어보면 다음과 같습니다:

1. `meta(2) fn generator_for<T>`는 스테이지 2에서 실행됩니다.
2. `quote(1) { ... }`는 스테이지를 2에서 1로 낮추어 스테이지 1 `meta fn inner()`의 토큰을 생성합니다.
3. `inner()` 내부에서 `quote(0) { ... }`는 스테이지를 1에서 0으로 낮추어 런타임 함수를 생성합니다.

## 스테이지 간 참조 {#cross-stage-references}

스테이지 `N`에서 생성된 바인딩은 스테이지 `N - 1` 이하를 대상으로 하는 인용 블록 내부에 **암묵적으로 보이지 않으며**, 반드시 명시적으로 스테이지 경계를 넘어야 합니다. 세 가지 메커니즘이 이를 처리합니다:

### `lift(expr)` — 값을 토큰으로 리프팅 {#lift-expr-lift-a-value-into-tokens}

`lift(expr)`은 현재 스테이지에서 `expr`을 평가하고 그 값을 토큰 리터럴로서 인용된 출력에 내장합니다(`$(stage current){ expr }`의 문법적 설탕):

```verum
meta fn staged() -> TokenStream {
    let x: Int = 6 * 7;          // 스테이지 1 바인딩
    quote(0) {
        let y: Int = lift(x);    // 스테이지 0 코드에 리터럴 42로 구워짐
    }
}
```

### `$(stage N){ expr }` — 명시적 스테이지 탈출 {#stage-n-expr-explicit-stage-escape}

스테이지 `N`에서 `expr`을 평가하고 그 결과를 둘러싼 인용문 안으로 스플라이스합니다:

```verum
mount core.meta.token.{Token, TokenStream};

meta(2) fn outer(names: List<Text>) -> TokenStream {
    quote(1) {
        meta fn generated() -> TokenStream {
            let items: List<Text> = $(stage 2){ lift(names) };
            quote(0) {
                $[for item in items {
                    print(${lift(item)});
                }]
            }
        }
    }
}
```

### 다단계 스플라이스 깊이 (`$`, `$$`, `$$$`) {#multi-stage-splice-depth}

앞에 붙는 `$` 문자의 개수는 스플라이스가 몇 단계 위의 인용 레벨에서 값을 읽어올지 선택합니다:

- `$var` — 둘러싼 인용문의 생성자(스테이지 `N` 생성기 내부의 스테이지 `N - 1`, 또는 스테이지 0 인용 내부의 스테이지 1)로부터 스플라이스합니다.
- `$$var` — 한 단계 더 바깥쪽 인용 레벨로부터 스플라이스합니다(스테이지 1 인용 내부에 중첩된 스테이지 0 인용으로 스테이지 2 값을 전달).
- `$$$var` — 두 단계 더 바깥쪽 레벨로부터 스플라이스합니다(스테이지 3에서 스테이지 0으로).

동일한 규칙이 표현식 스플라이스(`${expr}`, `$${expr}`) 및 반복(`$[for ...]`, `$$[for ...]`)에도 적용됩니다.

```verum
mount core.meta.token.TokenStream;

meta(2) fn replicate(body: TokenStream) -> TokenStream {
    quote(1) {
        meta fn inner() -> TokenStream {
            quote(0) {
                $$body   // 스테이지 2에서 스테이지 0으로 그대로 스플라이스됨
            }
        }
    }
}
```

안쪽의 `quote(0)`에 `$body`라고 적으면 스테이지 2의 매개변수 대신 `body`라는 이름의 스테이지 1 바인딩을 찾게 됩니다.

## 스테이지 불일치 오류 {#stage-mismatch-errors}

컴파일러는 모든 함수, 인용, 바인딩의 스테이지를 추적하며 위반 시 구조화된 `M` 계열 오류와 `W10xx` 린트 경고를 발생시킵니다:

| 코드 | 원인 | 해결 방법 |
|------|------|-----------|
| `M006` | `meta(N)` 또는 `quote(M)`의 잘못된 스테이지 레벨 | 유효한 음이 아닌 정수 스테이지 레벨 사용 |
| `M007` | 스테이지 일관성 위반 | 스테이지 간 호출을 상위 스테이지에서 하위 스테이지 순서로 유지 |
| `M405` | `QuoteStageError`: `quote(target)`에서 `target >= current`임 | `target < current`가 되도록 수정 (예: `meta(2) fn` 내부에서 `quote(1)`) |
| `M406` | `LiftTypeMismatch`: 값을 토큰으로 리프팅할 수 없음 | `lift(...)` 호출 전에 리프팅 가능한 표현(원시 타입, `Text`, `TokenStream`, `List`) 추출 |
| `W1000` / `W1001` / `W1002` | 스테이지 린트: 인용 스테이지 불일치, 미사용 스테이지 또는 스테이지 다운그레이드 | 실제 인용 중첩에 맞게 스테이지 주석 정렬 |

## `lift` 제한 사항 {#lift-limits}

정규(canonical) 컴파일 타임 토큰 표현을 가진 값만 리프팅할 수 있습니다(`Int`, `Float`, `Bool`, `Char`, `Text`와 같은 원시 타입, `TokenStream`, `Token`, 및 리프팅 가능한 값의 `List`). 소스 표현이 없는 값은 리프팅할 수 없으며 **`M406`**으로 실패합니다:

- 함수 포인터 또는 클로저.
- 참조(`&T`, `&checked T`, `&unsafe T`).
- 불투명 런타임 핸들(소켓, 파일 디스크립터, 뮤텍스).

`lift(...)`를 호출하기 전에 직렬화 가능한 메타데이터(이름, 개수, 원시 상수)를 추출하십시오.

## 스테이징과 위생(Hygiene) {#staging-and-hygiene}

각 스테이지는 고유한 위생 스코프 집합을 유지합니다. 중첩된 스테이지 간에 구분되어야 하는 식별자를 생성할 때는 `Hygiene.stage_unique_ident(base)`(또는 `StageInfo.stage_unique_ident(base)`)를 사용하십시오:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.Hygiene;

meta(2) fn cross_hygiene() -> TokenStream using [Hygiene] {
    let outer_name = Token.ident(Hygiene.stage_unique_ident("outer"));

    quote(1) {
        meta fn inner() -> TokenStream using [Hygiene] {
            let inner_name = Token.ident(Hygiene.stage_unique_ident("inner"));
            quote(0) {
                let $$outer_name = 1;  // 고유한 스테이지 2 생성 바인딩
                let $inner_name = 2;   // 고유한 스테이지 1 생성 바인딩
                $$outer_name + $inner_name
            }
        }
    }
}
```

## 다단계 코드 디버깅 {#debugging-multi-stage-code}

1. **`StageInfo` 컨텍스트 (`core.meta.contexts.StageInfo`)** — `meta fn` 내부에서 스테이지 상태를 직접 조회하고 `CompileDiag.emit_note(...)`를 통해 기록합니다:
   - `StageInfo.current_stage() -> UInt32`
   - `StageInfo.quote_target_stage() -> UInt32`
   - `StageInfo.max_stage() -> UInt32`
   - `StageInfo.quote_depth() -> UInt32`
   - `StageInfo.is_valid_transition(from, to) -> Bool`
   - `StageInfo.can_generate(target) -> Bool`
   - `StageInfo.stage_unique_ident(base) -> Text`
   - `StageInfo.generation_chain() -> List<StageRecord>`
   - 스테이지별 제한: `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`.

2. **스테이지 불일치 진단** — 문제가 발생한 스팬과 함께 현재 스테이지, 대상 스테이지 및 수정 힌트를 진단 메시지로 보고합니다.

## 실용 예제 — 스테이징된 커널 특수화 {#practical-example-staged-kernel-specialisation}

스테이지 2 생성기가 컴파일 타임 텐서 차원을 받아 해당 형상(shape)에 맞춘 스테이지 1 메타 함수를 방출하고, 이 함수가 다시 계산된 타일 크기가 구워진 스테이지 0 런타임 함수를 방출합니다:

```verum
mount core.meta.token.{Token, TokenStream};
mount core.meta.contexts.{TypeInfo, AstAccess, Hygiene, StageInfo};

public meta(2) fn make_tiled_forward(
    kernel_name: Text,
    shape: List<Int>,
) -> TokenStream
    using [TypeInfo, AstAccess, Hygiene, StageInfo]
{
    let fn_ident = Token.ident(kernel_name);

    quote(1) {
        meta fn emit_for_shape() -> TokenStream
            using [Hygiene]
        {
            let dims: List<Int> = $(stage 2){ lift(shape) };
            let tile: Int = if dims.is_empty() { 16 } else { dims[0] };
            quote(0) {
                public fn $$fn_ident(input: &Tensor<Float32>) -> Tensor<Float32> {
                    tiled_forward_kernel(input, lift(tile))
                }
            }
        }
    }
}
```

## 참고 항목 {#see-also}

- **[컴파일 모델](./compilation-model)** — 다중 패스 파이프라인 및 샌드박스 보장.
- **[인용(Quote)과 위생(Hygiene)](./quote-and-hygiene)** — 단일 스테이지 인용 및 스코프 집합 위생.
- **[토큰 스트림 API](./token-api)** — `TokenStream`, `Token`, `MetaSpan`, `StageInfo`.
- **[진단(Diagnostics)](./error-codes)** — `M006`, `M007`, `M405`, `M406`, `W1000`–`W1002`.
