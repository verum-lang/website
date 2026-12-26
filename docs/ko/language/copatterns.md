---
sidebar_position: 29
title: 코패턴과 공귀납
description: "관찰을 통한 무한 자료구조 — `cofix`, 코패턴 본문, 그리고 생산성(productivity)."
locale: "ko"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/ko/docs/language/copatterns"
---

# 코패턴과 공귀납 {#copatterns-coinduction}

Verum에서 대부분의 데이터는 **귀납적(inductive)**입니다. 생성자(constructor)로 구성하고 패턴 매칭으로 소비합니다. 리스트는 `Nil | Cons(head, tail)`이며, 상향식(bottom-up)으로 만들고 하향식(top-down)으로 구조 분해합니다.

공귀납적(coinductive) 데이터는 그 반대입니다. **관찰(observation)로 정의되고, 한 단계씩 소비되며, 잠재적으로 무한합니다.** `Stream<Int>`는 유한한 정수 리스트가 아니라, 모든 자연수 *n*에 대해 "n번째 요소는 무엇인가?"에 답할 수 있다는 약속입니다.

이를 위한 Verum의 문법이 **코패턴 본문(copattern body)**을 갖춘 `cofix` 함수 한정자(modifier)입니다.

## 기본 형태 {#the-basic-shape}

대조를 위해 먼저 귀납적 정의를 보겠습니다.

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

공귀납적 정의는 다음과 같습니다. `.head`와 `.tail`이라는 관찰로 정의되는 `Stream<T>`입니다.

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

각 분기(arm)는 하나의 관찰에 답합니다. 전체 값은 *관찰 함수(observation function)*입니다. `.head`를 물으면 `n`을 얻고, `.tail`을 물으면 연속(continuation)을 얻습니다.

결과 스트림은 지연 평가되며, 관찰이 실제로 발생하기 전까지는 아무 작업도 수행되지 않습니다. `nats_from(0).tail().tail().head()`는 무한 리스트를 실제로 생성하지 않고도 `2`로 평가됩니다.

## 문법 {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

이 본문은 *오직* `cofix`가 붙은 함수에서만 유효합니다. 각 분기는 프로토콜 메서드를 가리키는 `.name`이라는 **관찰**과, 해당 관찰이 호출되었을 때 반환할 표현식을 짝짓습니다.

## 생산성 {#productivity}

`cofix fn`이 올바르게 정의(well-defined)되려면 모든 관찰이 **진전(progress)**을 만들어야 합니다. 즉, 재귀하기 전에 반드시 *무언가*를 산출해야 합니다. 생산성 검사는 구조적으로 이루어집니다.

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // 진전: 1을 전달함
    .tail => ones(),            // 자기 자신으로의 꼬리 호출이지만 .head가 이미 제공됨
}
```

보호하는(guarding) 생성자 없이 `.head` 안에서 재귀하는 정의는 거부되도록 설계되어 있습니다.

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // 진전 없음
    .tail => bad(),
}
```

이는 귀납의 종료성 검사(termination check)와 쌍대(dual)입니다. 귀납은 입력이 줄어들기를 요구하고, 공귀납은 출력이 자라나기를 요구합니다.

:::warning{title="코패턴 타입 추론 제한 사항"}
파서는 코패턴 본문을 가진 `cofix` 함수를 허용하고 컴파일러도 구조적 생산성 검사(`check_cofix_productivity`)를 연결하고 있으나, `copattern body` 표현식에 대한 타입 추론이 아직 불완전하여 생산적인 정의와 비생산적인 정의 모두에 대해 생산성 검사가 실행되기 전에 `Type inference for expression kind 'copattern body' requires additional context`를 보고합니다.
:::

## 공귀납적 프로토콜 및 타입 {#coinductive-protocols}

`cofix` 함수가 응답하는 대상 프로토콜은 일반 프로토콜로 선언할 수 있습니다.

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

또한 문법은 메서드 소멸자(destructor)나 레코드 필드로 관찰을 직접 지정하여 타입을 선언할 수 있도록 전용 `coinductive` 및 `codata` 타입 정의(`coinductive_def`)를 제공합니다.

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// 레코드 형태 표기 (`codata`는 문맥적 식별자입니다):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

관찰이 동일한 타입(또는 다른 공귀납적 타입)을 반환하는 프로토콜이나 공귀납적 타입이라면 어떤 것이든 `cofix`의 대상으로 허용됩니다.

## 실전 예제: 해밍 수 {#worked-example-hamming-numbers}

해밍 수열(2^i · 3^j · 5^k 꼴의 수)은 교과서적인 공귀납적 정의입니다.

:::caution{title="설명용 공귀납적 정의"}
`merge3`과 `map_stream`은 `core/`에서 내보내는 항목이 아닌 사용자 정의 스트림 콤비네이터입니다(`map_stream`과 `take`는 다음 절에 나와 있으며, `core.async.stream`은 이와 무관한 비동기 `Stream`을 제공합니다). 또한 코패턴 본문은 위에서 언급한 타입 추론 제한 사항의 영향을 받으므로, 이 정의는 실행 가능한 코드 조각이 아니라 코패턴의 형태를 보여 주는 예시로 보시기 바랍니다.
:::

```verum
// 설명용 코패턴 형태 (사용자 정의 `merge3`과 `map_stream`에 의존하며,
// 위에서 설명한 코패턴 타입 추론 제한 사항의 영향을 받습니다).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## 콤비네이터: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

공귀납적 라이브러리는 익숙한 형태를 띱니다.

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

`take`는 일반(귀납적) 함수로, 스트림에서 유한한 접두사를 벗겨 냅니다. 공귀납적 값은 귀납적 재귀로 소비하고 공귀납적 재귀로 생성하며, 이 둘은 정의의 같은 쪽에서 절대 섞이지 않습니다.

## 쌍모방 증명 {#bisimulation-proofs}

두 스트림이 같음을 증명하려면 쌍모방(bisimulation)이 필요합니다. 즉, `.head`에서의 일치와 두 `.tail` 관찰 사이의 쌍모방 관계가 있어야 합니다. 검증 하위 시스템에는 내부 공귀납적 쌍모방 검사(`CoinductiveChecker`)가 포함되어 있지만, `bisimulation`은 `grammar/verum.ebnf`의 표면 전술(surface tactic)이 아니므로 Verum 소스에서 `proof by bisimulation`을 작성하면 증명 단계 파서에 의해 거부됩니다.

경로 동치성(path equalities)과 `cubical` 전술에 대해서는 [verification/cubical-hott](/ko/docs/verification/cubical-hott)를 참조하십시오.

## `cofix`와 `async` {#cofix-and-async}

`cofix`는 `async`와 합성됩니다. 비동기 공귀납적 함수는 관찰할 때마다 I/O를 수행하는 `Stream`을 생성합니다.

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

각 관찰은 버스 읽기를 수행하며, 기저 버스가 실패하기 전까지 스트림은 무한합니다.

## 제너레이터(`fn*`)와의 관계 {#relationship-with-generators-fn}

제너레이터(`fn*`)는 명령형(imperative) 대응물입니다. 제너레이터는 `yield`를 사용하여 단계별로 값을 생성하지만, 그 형태는 각 yield 지점에서 호출자에게 제어권을 반환하는 **함수**입니다. 반면 `cofix` 정의는 요청에 따라 관찰에 응답하는 **데이터**입니다.

| 기능 | `fn* generator` | `cofix` 스트림 |
|---|---|---|
| 형태 | `yield`를 사용하는 명령형 | 관찰 기반(observational) |
| 필수 프로토콜 | `Iterator` | 사용자 정의 |
| 자연스러운 결과 | `Iterator<T>` | 공귀납적 타입 |
| 쌍모방 증명 | 간접적 | `cofix`를 통한 직접 증명 |
| `async`와의 합성 | 가능 | 가능 |

제어 흐름이 복잡한 생산자에는 제너레이터를 사용하고, 데이터 흐름이 중심인 무한 값에는 `cofix`를 사용하십시오.

## 관련 문서 {#see-also}

- **[패턴](/ko/docs/language/patterns)** — **귀납적** 구조 분해.
- **[함수 → 제너레이터](/ko/docs/language/functions#generator-functions)**.
- **[증명 DSL](/ko/docs/language/proof-dsl)** — 구조화된 증명과 표면 전술.
- **[verification/cubical-hott](/ko/docs/verification/cubical-hott)**.
