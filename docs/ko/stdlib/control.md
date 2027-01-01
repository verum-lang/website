---
sidebar_position: 4
title: "제어 흐름 (control)"
description: "구획된 연속(delimited continuations) — shift / reset 항 대수."
status: partial
status_detail: "core-tests/control/continuation의 인터프리터 적합성 테스트는 CcTerm 생성, 자유 변수 분석, 포획 회피 치환, 소단계 축약, 예산 제한 정규화 및 알파 동치를 다룹니다. 일반 평가 컨텍스트의 shift 끌어올리기와 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/ko/docs/stdlib/control"
---

# `core.control` — 구획된 연속 {#core-control-delimited-continuations}

`shift`와 `reset`을 통한 **구획된 연속(delimited continuations)**의 항 대수와 소단계 축약기(small-step reducer)입니다.

이 모듈은 자유 변수 분석, 포획 회피 치환, 소단계 축약, 예산 제한 정규화 및 α-동치와 함께 연속 계산(continuation calculus)을 데이터 구조로 제공합니다.
Verum 자체의 동시성 프리미티브인 `async fn`, 제너레이터 함수(`fn*`), 그리고 `Result` 오류 사다리는 일급 연속(first-class continuations)을 사용하지 않으며 직접 컴파일됩니다. 이 모듈이 제공하는 것은 OCaml 이펙트 핸들러, Scheme의 구획된 `call/cc`, Racket의 구획된 프롬프트, F\#의 계산식(computation expressions) 및 대수적 이펙트 시스템처럼 shift/reset을 사용하는 언어의 코드를 **모델링**하거나, **속성을 증명**하거나, **변환**할 수 있는 수단입니다.

이 모듈은 다음과 같은 경우에 사용하시기 바랍니다.

- 구획된 연속 계산을 연산적으로(operationally) 학습하려는 경우
- 런타임 shift/reset 없이 이펙트 핸들러 프로그램을 Verum 코드로 변환하려는 경우
- 고차 제어 흐름 프로그램의 속성을 검증하려는 경우

## 제어 흐름 메커니즘 선택하기 {#choosing-a-control-flow-mechanism}

| 요구 사항 | 사용 대상 | 이유 |
|---|---|---|
| 복구 가능한 오류 및 조기 반환 | `Result<T, E>` + `?` ([`core.base`](./base.md)) | 연속(continuation) 할당 없이 직접 컴파일 |
| 협력적 동시성 및 구조화된 취소 | `async fn` + `Nursery` ([`core.async`](./async.md)) | 실행기(executor)와 통합된 상태 머신 로어링 |
| 지연 풀(pull) 스트림 및 코루틴 | 제너레이터 함수(`fn*`) + `Iterator` | 힙 포획 없는 직접 상태 머신 로어링 |
| `shift` / `reset` 계산의 모델링, 증명 또는 변환 | `core.control.continuation` | 순수 Verum `CcTerm` AST, 포획 회피 치환 및 예산 제한 소단계 축약기 |

## 모듈 형태 {#module-shape}

| 파일 | 내용 |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, 스마트 생성자, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation`은 컴파일러의 `verum_types::continuation_calculus` 분석 코어를 소스 수준에서 미러링한 것으로, 항 대수와 실행 가능한 소단계 축약기를 모두 순수 Verum으로 제공합니다.

## 빠른 시작 {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. reset 내부의 β-redex 축약: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. 원샷 shift 포획: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## 항 {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // 원자적 값
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — 원자적 값 페이로드입니다. `Text` 필드는 자유 형식 레이블이며, 이 계산은 값 도메인에 대해 다형적입니다.
- `Var`, `Lam`, `App` — 일반적인 람다 계산(lambda-calculus) 코어입니다.
- `Reset` — **구획자(delimiter)**입니다. `reset M`을 평가하면 `M`을 완전히 평가하며, `M` 내부의 모든 `shift`는 이 경계까지를 포획합니다.
- `Shift` — **연속 포획(continuation capture)**입니다. `reset` 내부에서 `shift k. M`은 주변 계산을 `k`(연속 값)로 포획하고 `k`가 바인딩된 상태에서 `M`을 평가합니다.

`CcTerm`은 `PartialEq`, `Eq`, `Display` 및 `Debug`를 구현합니다.
`PartialEq` / `Eq`는 구문적 동등성(`λx. x`와 `λy. y`는 같지 않은 것으로 비교됨)을 검사하며, α-동치 비교에는 `cc_alpha_eq`를 사용하시기 바랍니다.

### 필드 구조 {#field-shape}

`CcTerm`은 재귀적이므로 `Lam`, `App`, `Reset` 및 `Shift`의 자식은 `Heap<T>`에 보관됩니다. 힙 간접 참조는 크기가 제한되지 않은 구문 트리에 대해 고정 크기 표현을 제공합니다.

## 스마트 생성자 {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // 원자적 상수
public fn cc_var(name: Text) -> CcTerm;                      // 자유 변수
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-추상화
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // 적용
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

원시 배리언트 리터럴 대신 스마트 생성자를 사용하십시오. `CcTerm` 배리언트의 모든 필드는 `core.control.continuation`에서 모듈 비공개이며, 스마트 생성자가 `Heap<T>` 래핑을 처리해 줍니다.

## 술어 {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

항이 스스로 더 이상 축약될 수 없다면 **값(value)**입니다. 이 계산에서는 `Const`와 `Lam`만이 값입니다. 변수, 적용, `reset` 및 `shift`는 값이 아닙니다.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

`name`이 `t`에서 자유롭게 나타나면, 즉 같은 이름을 가진 둘러싼 `Lam`이나 `Shift`에 의해 바인딩되지 않았으면 `true`를 반환합니다. 포획 회피 치환이 α-이름 변경이 필요한 시점을 결정할 때 내부적으로 사용합니다.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## 포획 회피 치환 {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

`t`에서 `from`이라는 이름의 변수의 모든 **자유** 출현을 `to`로 치환합니다. 바인더의 스코프를 준수하여 `from`을 다시 바인딩하는 `Lam`이나 `Shift` 아래의 가려진(shadowed) 하위 항은 건너뛰며, `to`의 자유 변수를 포획하게 될 바인더는 α-이름 변경합니다.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## 축약 규칙 {#reduction-rules}

shift/reset의 세 가지 연산적 의미론(operational semantics) 규칙은 다음과 같습니다.

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (V가 값일 때)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-축약**은 일반적인 함수 적용입니다.

**reset-value**는 구획된 하위 계산이 값에 도달하면 구획자가 제거됨을 나타냅니다.

**shift-capture**는 이를 구분 짓는 규칙입니다. `E`는 `shift`의 엄밀히 바깥쪽이면서 `reset`의 안쪽에 있는 모든 계산인 평가 컨텍스트(evaluation context)입니다. 포획된 연속은 `λx. reset E[x]`입니다. 즉, `x`와 함께 호출되면 `x`를 `E`의 빈자리에 다시 끼워 넣고 결과 계산을 재설정(reset)하여, `E[x]` 내부의 추가 `shift`가 바깥쪽이 아닌 *이* `reset`에 바인딩되도록 하는 함수입니다. `cc_step`에서는 즉시 프롬프트(immediate-prompt) 규칙이 `reset (shift k. M) ↦ reset (M[k := λx. reset x])`로 실행됩니다.

### `shift`/`reset`의 강력한 점 {#what-makes-shift-reset-powerful}

포획된 연속은 **일급 값(first-class value)**입니다.

- **0번 호출**될 수 있습니다(연속을 중단함).
- **1번 호출**될 수 있습니다(일반적인 경우 — `yield` 스타일 동작).
- **여러 번 호출**될 수 있습니다(비결정적 탐색, 백트래킹, 코루틴).

거의 모든 고차 제어 구문은 이러한 패턴 중 하나로 환원됩니다.

## 제어 연산자 인코딩 {#encoding-control-operators}

아래 세 가지 패턴은 항 대수에서의 표준 shift/reset 인코딩을 보여 줍니다. 단, `cc_step`의 소단계 축약기는 임의의 둘러싼 평가 컨텍스트 `E[...]`를 가로질러 `shift`를 끌어올리는 대신, `App(Lam, arg)`에 대한 이름 호출(call-by-name) β-축약과 함께 `Reset` 바로 아래에서만 shift 포획(`reset (shift k. M) ↦ reset (M[k := λx. reset x])`)을 발동시킵니다.

### `yield`(원샷 포획) {#yield-one-shot-capture}

`reset` 바로 아래에서 `shift`를 사용하는 항은 산출된 값으로 재개하기 위해 `k`를 한 번 호출합니다.

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

`cc_normalise(producer, 100)` 하에서 `k`는 `λx. reset x`에 바인딩되며 이 항은 `cc_const("yield-value")`로 깔끔하게 축약됩니다.

### 예외 처리(제로샷 포획) {#exception-handling-zero-shot-capture}

중단(abort)하는 `shift`는 포획된 연속 `k`를 무시합니다.

```verum
// reset (shift k. "error!")   (본문이 k를 무시합니다)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

`k`가 사용되지 않으므로 포획된 연속은 버려지고 `cc_normalise(with_exception, 100)`은 `cc_const("error!")`로 바로 축약됩니다.

### 비결정적 선택(멀티샷 포획) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

연속 `k`가 `shift` 본문 내부에서 두 번 호출되어 두 분기(`k "left"`와 `k "right"`) 모두 `pair`의 인수로 축약됩니다.

## Verum이 이를 언어 기능이 아닌 라이브러리로 제공하는 이유 {#why-verum-ships-this-as-a-library-not-a-language-feature}

Verum 설계는 **작고 특화된** 제어 메커니즘 집합을 선택합니다.

- 일시 중단을 위한 `async fn`(연속 없이 상태 머신으로 디슈거링됨).
- 제너레이터를 위한 `fn*` / `async fn*`(연속 없이 이터레이터 프로토콜 사용).
- 복구 가능한 오류를 위한 `Result<T, E>` + `?`(스택 풀기 없이 합 타입 사용).
- 스택 풀기를 위한 `panic` + `recover`(태스크별 적용, 연속 포획 없음).

이 스택은 **제로 코스트**이며, **C와 상호운용 가능**하고, **검증 가능**합니다. 일급 구획된 연속은 포획 시 콜 스택 복사라는 런타임 비용과 검증 부담을 추가하게 됩니다. Verum은 이 계산을 순수 항 대수와 축약기로 노출함으로써 언어의 런타임을 예측 가능하게 유지하면서도 연속 기반 프로그램에 대해 추론할 수 있게 해 줍니다.

## 축약 엔진 {#reduction-engine}

세 가지 축약 규칙은 자유 변수 분석, 치환 및 α-동치와 함께 소단계 축약기로 제공됩니다.

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` 역시 `PartialEq`, `Eq`, `Display` 및 `Debug`를 구현합니다.

- `cc_step`은 `App`의 최상단에서 β를 실행하고, `Reset` 내부에서 값 규칙 및 즉시 `Shift` 규칙을 실행하며, 합동(congruences) 아래에서(`App`의 헤드와 인수 아래, 그리고 `Reset`의 본문 아래) 축약을 수행합니다. `Reset` 바깥에 있는 `Shift`는 막힌(stuck) 상태가 되며, 이는 구획된 제어의 연산적 의미론과 일치합니다.
- 즉시 shift 규칙에서 포획된 연속은 신선한 `x`(`body` 내부의 자유 변수를 가리지 않도록 선택됨)를 사용하여 `λx. reset x`로 구체화(reified)됩니다.
- `cc_normalise(t, gas)`는 고정 단계 예산 내에서 고정점에 도달할 때까지 축약을 실행하여 `(final, steps_used)`를 반환합니다. `steps_used < gas`이면 정규형(normal form)에 도달했음이 보장됩니다(정확히 `gas`번째 단계에서 정규형에 도달하면 `steps_used == gas`를 반환합니다).
- `cc_alpha_eq`는 [`cbpv_alpha_eq`](/ko/docs/stdlib/eval)와 같은 스코프 추적 병렬 순회를 통해 `Lam` / `Shift` 바인더의 일관된 이름 변경을 기준으로 항을 비교합니다.

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## 상태 {#status}

| 파일 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `mod.vr` | **partial** | — (통합 재내보내기) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## 참고 항목 {#see-also}

- **[비동기 및 동시성](/ko/docs/language/async-concurrency)** — Verum이 선택한 일시 중단 모델
- **[`stdlib/eval`](/ko/docs/stdlib/eval)** — Call-by-Push-Value 항 대수와 소단계 축약기
- **[`stdlib/logic`](/ko/docs/stdlib/logic)** — 이 제어 대수와 직교하는 타입 수준 논리
- 논문: *A Monadic Framework for Delimited Continuations* (Dybvig, Peyton Jones, Sabry)
