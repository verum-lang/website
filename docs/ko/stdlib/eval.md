---
sidebar_position: 3
title: eval
description: "Call-by-Push-Value 항 대수 — 계산 속성과 평가 전략을 위한 기반."
status: partial
status_detail: "core-tests/eval/cbpv의 인터프리터 적합성 테스트는 CbpvTerm 대수, 카인드 분류, 정규 값 술어, 포획 회피 치환, 작은 단계 축약, 예산 제한 정규화 및 알파 동치를 다룹니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/ko/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

**Call-by-Push-Value**(CBPV)를 위한 항 대수 및 작은 단계(small-step) 축약기입니다 — Levy가 제안한, 값에 의한 호출(call-by-value)과 이름에 의한 호출(call-by-name) 사이에 위치하는 통합 프레임워크입니다. 이 모듈은 [`verum_types::cbpv`](/ko/docs/architecture/crate-map)에 있는 CBPV 분석 코어의 사용자용 미러(mirror)로, 순수 Verum으로 작성된 구문 대수, 구문 범주 분류, 포획 회피 치환(capture-avoiding substitution), 작은 단계 축약, 예산 제한 정규화(budgeted normalisation), α-동치(α-equivalence)를 제공합니다.

이 모듈을 사용하여 다음을 수행할 수 있습니다.

- CBPV를 하나의 계산법(calculus)으로 학습합니다.
- CBV 프로그램과 CBN 프로그램 간에 상호 변환합니다.
- 성크(thunk)화되거나 강제(force)되는 계산을 원칙에 따라 다루어야 하는 IR을 구축합니다.
- 평가 전략 변환의 속성을 검증합니다.

## 왜 CBPV인가? {#why-cbpv}

CBPV는 구문을 **값(value)**과 **계산(computation)**으로 분리합니다.

- **값**은 순수하고, 복사 가능하며, 소거(erase)할 수 있습니다 — 변수, 람다, 성크(thunk).
- **계산**은 부수 효과를 동반할 수 있는 동작입니다. 값을 산출하려면 **반드시** 순차화(sequence)되어야 하며, 임의로 복제할 수 없습니다.

이러한 구분은 평가 전략에 깔끔한 기반을 제공합니다. 값에 의한 호출(CBV)과 이름에 의한 호출(CBN) 모두 CBPV로 인코딩할 수 있습니다.

- CBV = `SeqTo`를 통해 인자를 먼저 평가한 뒤 값을 전달합니다.
- CBN = 인자를 `thunk (return V)` 값으로 지연(suspend)시키고, 각 사용 지점에서 `force`합니다.

CBPV는 지연성(laziness)과 엄격성(strictness)을 함께 추론할 때 선택하는 중간 표현이며, Verum 컴파일러가 `pure` 함수를 분석하고, 단계별(staged) 메타 코드를 낮추며(lower), `Async` / `IO` 분리를 검사하는 데 이를 사용하는 이유이기도 합니다.

## 평가 모델 선택하기 {#choosing-an-evaluation-model}

| 모델 | `core.eval.cbpv`에서의 표현 | 대표적인 용도 |
|---|---|---|
| **값에 의한 호출 (CBV)** | `SeqTo`를 통해 인자를 순차화한 뒤 `CbpvKind.Value` 항 전달 | 즉시(eager) 평가 의미론 및 엄격한 IR 로워링 |
| **이름에 의한 호출 (CBN)** | `Thunk(Return(V))`로 인자를 지연시키고 각 사용 지점에서 `Force` 수행 | 지연 평가 의미론 및 비엄격 변환 증명 |
| **Call-by-push-value (CBPV)** | `CbpvKind.Value`와 `CbpvKind.Computation`의 명시적 분리 | 엄격/지연 혼합, 순수성 및 단계별 실행의 통합 분석 |
| **구분된 컨티뉴에이션** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | 이펙트 핸들러 및 고차 제어 흐름 계산법 모델링 |

## 모듈 구성 {#module-shape}

| 파일 | 포함된 내용 |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, 스마트 생성자, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## 빠른 시작 {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x))는 한 단계 만에 return x로 축약됩니다
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. 순차 바인딩(sequence-bind): (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## 카인드 {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

모든 CBPV 항은 고유한 구문 범주(`CbpvKind.Value` 또는 `CbpvKind.Computation`)를 가집니다. `CbpvKind`는 `PartialEq`, `Eq`, `Display`, `Debug`를 구현합니다.

## 항 {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

`core.eval.cbpv`의 통합 인코딩에서는 두 구문 범주가 `cbpv_kind_of`로 분류되는 단일 합 타입(ADT)을 공유합니다.

- `Var` — 변수 참조(**값**).
- `Lam` — 본문이 계산인 람다 **값**.
- `Thunk` — **값**으로 패키징된 지연된 계산.
- `Return` — 값을 자명한 **계산**으로 승격(lift).
- `SeqTo` — 순차화 **계산**: 프로듀서를 실행하고 반환된 값을 `binder`에 바인딩한 뒤 `body`로 이어갑니다.
- `Force` — 성크화된 계산을 실행하는 **계산**.
- `App` — 함수 항에 값 인자를 적용하는 **계산**.

`CbpvTerm`은 `PartialEq`, `Eq`, `Display`, `Debug`를 구현합니다. `PartialEq` / `Eq`는 구문적 동등성(syntactic equality)을 검사하며, α-동치에는 `cbpv_alpha_eq`를 사용하십시오.

## 스마트 생성자 {#smart-constructors}

원시 배리언트 생성자보다 이 생성자들을 사용하는 것이 좋습니다 — 자식 노드를 `Heap<T>`로 감싸 줍니다.

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## 술어 {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

`t`의 구문 범주를 반환합니다. 절대로 실패하지 않으며, 모든 정형(well-formed) 항은 고유한 카인드를 가집니다(`Var`, `Lam`, `Thunk` → `CbpvKind.Value`; `Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

`t`가 **정규 값(canonical value)** — 구체적으로 `Lam` 또는 `Thunk`(인스턴스화되지 않은 `Var`가 아니고, `Return`, `SeqTo`, `Force`, `App`과 같은 계산 노드도 아닌 경우)이면 `true`를 반환합니다.

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## 축약 규칙 {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

이 세 가지 규칙은 순수 CBPV에 대해 완전합니다. `cbpv_step`은 최상위 수준과 합동(congruence) 위치 아래(`Force` 아래, `SeqTo`의 프로듀서 아래, `App` 피연산자 아래, 그리고 `Return` 아래)에서 이 규칙들을 적용합니다.

## 치환 + 축약 API {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

`CbpvStep`은 `PartialEq`, `Eq`, `Display`, `Debug`를 구현합니다.

- `cbpv_occurs_free`는 `name`이 `t`에서 자유 변수로 출현하는지(둘러싼 `Lam.param`이나 `SeqTo.binder`에 바인딩되지 않았는지) 검사합니다.
- `cbpv_substitute`는 **포획 회피(capture-avoiding)** 방식으로 동작합니다. 치환될 항의 자유 변수를 포획하게 되는 바인더 아래로 내려갈 때, 해당 바인더의 이름을 새로운 이름으로 α-개명(α-rename)합니다.
- `cbpv_step`은 어느 분기(`Stepped` / `Normal`)에서든 항을 다시 돌려주므로 반복 시 복제가 필요하지 않습니다. 합 타입은 `Heap<CbpvTerm>` 자식 노드를 담고 있으며 루프를 통해 소유권이 이어집니다.
- `cbpv_normalise(t, gas)`는 엄격한 단계 예산(step budget) 내에서 작은 단계 축약기를 고정점까지 실행합니다. `(final_term, steps_used)`를 반환하며, `steps_used < gas`이면 정규형(normal form)에 도달했음을 뜻하고, `steps_used == gas`이면 종료하지 않는 축약(예: `ω = thunk (force x)`)으로 인해 예산이 소진되었음을 뜻합니다.
- `cbpv_alpha_eq`는 병렬 스코프 스택을 사용하여 바인딩된 변수의 일관된 이름 변경 범위 내에서 두 항을 비교합니다.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## 실전 예제 — CBV 대 CBN 인코딩 {#worked-example-cbv-vs-cbn-encoding}

함수 `f`를 인자 계산 `arg`에 적용하는 경우를 생각해 봅시다.

### CBV 인코딩(`SeqTo`를 통해 `arg`를 먼저 평가) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

인자 프로듀서가 **먼저** 실행되어 반환된 값을 `y`에 바인딩한 다음, `y`를 `fn_val`에 전달합니다.

### CBN 인코딩(`arg`를 `Thunk`로 지연) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

CBN에서는 인자가 성크로 지연되며, 함수 본문 내부에서 `x`에 대해 `cbpv_force`를 호출할 때마다 지연된 계산이 다시 실행됩니다.

CBPV는 두 형태를 구문적으로 명시적이게 만들어 분석기가 엄격한 평가와 지연 평가를 균일하게 검사하고 변환할 수 있도록 합니다.

## Verum 컴파일러에서의 활용 {#use-by-the-verum-compiler}

컴파일러는 평가 순서 분석을 위해 `verum_types::cbpv`에서 사용자 수준의 구문 요소를 CBPV로 매핑합니다.

- `pure fn` 본문 → 순수한 CBPV 계산.
- `async fn` 본문 → `IO`/`Async` 속성을 갖는 CBPV 계산.
- `@const` 표현식 → 컴파일 타임에 평가되는 CBPV 계산.
- `fn*` 제너레이터 `yield` → 재개 가능한 바인더를 갖는 CBPV `SeqTo`.

컴파일러의 내부 로워링(lowering)은 사용자 API로 노출되지 않으며, 이 모듈은 그에 상응하는 사용자 공간 항 대수 및 축약기를 제공합니다.

## 제약 사항 {#limitations}

이 모듈은 의도적으로 핵심 기능에 집중합니다.

- 정적 카인드/타입 판단 검사기가 없습니다 — `cbpv_kind_of`는 개별 노드를 분류하며, 전체 카인드 및 타입 검증은 `verum_types::cbpv`에 위치합니다.
- 대수적 이펙트(algebraic-effects) 계층이 없습니다 — Verum은 CBPV 이펙트 연산자나 대수적 이펙트 시스템이 아니라, 코드로부터 추론되는 **계산 속성(computational properties)**으로 부수 효과를 추적합니다.

## `core.control`과의 관계 {#relationship-to-core-control}

두 모듈 모두 제어 흐름과 평가 연구를 위한 항 대수와 작은 단계 축약기를 제공합니다.

| 모듈 | 계산법(Calculus) |
|---|---|
| `core.control` | 구분된 컨티뉴에이션(Delimited continuations, `shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

두 모듈은 **직교적(orthogonal)**이며, 각각 서로 다른 종류의 의미론적 연구에 적합합니다. CBPV는 모나드 의미론과 평가 순서 분석을 위한 표준 기반이며, shift/reset은 표현력이 풍부한 구분된 제어(코루틴, 백트래킹, 핸들러)를 위한 표준 기반입니다.

## 상태 {#status}

| 파일 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `mod.vr` | **partial** | — (통합 재내보내기) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## 참고 항목 {#see-also}

- **[`stdlib/control`](/ko/docs/stdlib/control)** — 구분된 컨티뉴에이션.
- **[함수 → 수정자](/ko/docs/language/functions#function-modifiers)** — `pure`는 CBPV 순수 단편(pure fragment)을 사용합니다.
- **[아키텍처 → 컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)** — 로워링 과정에서 CBPV가 차지하는 위치.
- 논문: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
