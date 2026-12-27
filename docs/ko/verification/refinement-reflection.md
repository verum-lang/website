---
sidebar_position: 2
title: "정제 리플렉션"
description: "순수 함수가 SMT 정의로 변환되어 정제 타입과 정리가 프로그램에서 이미 사용하는 어휘를 그대로 다룰 수 있게 합니다."
locale: "ko"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/ko/docs/verification/refinement-reflection"
---

# 정제 리플렉션 {#refinement-reflection}

정제 술어와 정리 목표는 사용자가 직접 작성한 함수를 호출할 수 있습니다. 하지만 검증 엔진이 호출의 *의미*를 이해하려면 해당 함수가 SMT 논리로 **리플렉션(reflection)**되어야 합니다. 리플렉션은 Verum이 프로그램에 이미 정의된 술어로 정제 어휘를 확장하는 방식입니다.

이 페이지에서는 무엇이 리플렉션되는지, 리플렉션된 함수가 무엇으로 변환되는지, 그리고 리플렉션의 경계가 어디에 놓여 있는지 설명합니다.

## 빠른 시작 {#quick-start}

순수하고 컨텍스트에 의존하지 않는 술어(`is_even`)를 정의하고, 이를 `@verify(formal)`
사후 조건(`where ensures is_even(result)`) 내부에서 직접 사용합니다:

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## 해결하려는 문제 {#the-problem}

정제 언어는 의도적으로 결정 가능(decidable)하도록 설계되어 있습니다(산술, 불리언, 비교). 덕분에 `self.len() > 0`에는 추가 애노테이션이 필요하지 않습니다.

하지만 현실적인 불변식에는 도메인 술어가 필요합니다. 증인(witness)이 완전한가? 트리가 균형을 이루고 있는가? 설정이 계층 조건을 만족하는가? 이러한 개념은 사용자 코드에 정의되어 있으며, 검증 엔진에 알려 주지 않는 한 엔진은 이를 알지 못합니다.

*어떻게* 알려 주는지가 중요합니다. 리플렉션되지 않은 `p(w)`는 정의 공리 없는 불투명한 적용(opaque application)으로 검증 엔진에 전달됩니다. 이를 언급하는 목표는 참도 거짓도 아니며 제약을 받지 않으므로, 사실이 가설에 그대로 존재하더라도 미증명 목표로 남게 됩니다.

## 리플렉션 대상 {#what-gets-reflected}

리플렉션은 자동으로 수행되므로 별도의 어트리뷰트를 작성할 필요가 없습니다. 모듈 내 모든 함수가 리플렉터(reflector)에 전달되며, 다음 조건을 만족하면 정의 공리(definitional axiom)를 부여받습니다.

- **컨텍스트 비의존성** — 컨텍스트를 선언하지 않아야 합니다(`using [...]`가 있으면 주입된 상태에 결과가 의존할 수 있으므로 대상에서 제외됩니다).
- **본문을 가진 매개변수화 함수** — 인수가 없는(nullary) 함수는 전개된 정의가 아닌 상수로 취급되며, 본문이 없는 선언에는 전개할 내용이 없습니다.
- **단일 표현식으로 폴딩 가능** — 본문이 하나의 표현식이거나, `let` 바인딩, 지역 변수에 대한 단순 `=` 재할당, 조기 반환 가드(`if c { return e; }`), 그리고 상수 반복 횟수의 `while` 루프(폴드의 256개 문장 제한 및 기본값이 200,000노드인 `VERUM_FOLD_TERM_BUDGET` 노드 수 예산 내에서 언롤링됨)로 구성된 문장 뒤에 꼬리 표현식이 오는 블록이어야 합니다.
- **표현 가능성** — 폴딩된 본문이 아래의 SMT-LIB 단편(fragment)으로 변환될 수 있어야 합니다.

`pure`로 선언된 함수(단, `async`, 제너레이터, `extern`, `throws`가 아님)의 본문이 동적 경계를 가진 루프나 지원되지 않는 연산자 때문에 폴딩 또는 변환될 수 없는 경우, 리플렉션은 정의 공리 없이 **불투명 선언(opaque declaration)** `(declare-fun f (S…) R)`을 생성합니다. 이는 합동성(`f(x) == f(x)`)을 보존하고 `f`를 언급하는 목표가 건전하지 않은 공리의 위험 없이 적형(well-formed) 상태를 유지하도록 합니다. `pure`가 아니거나, 인수가 없거나, 본문이 없거나, 컨텍스트를 지닌 함수는 완전히 거부됩니다. 근사화 대신 변환기가 거부하거나 불투명 상태를 유지하므로 잘못된 공리는 결코 생성되지 않습니다.

```verum
// 리플렉션됨: 순수 함수, 단일 표현식, 매개변수화됨.
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// 리플렉션됨: `let` 바인딩이 꼬리 표현식으로 폴딩됨.
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// 리플렉션됨: 조기 반환 가드가 중첩된 `if … else`로 변환됨(사전순 비교 작성 방식).
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// 리플렉션됨: 레코드 증인(witness)에 대한 필드 접근.
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// 리플렉션됨: 다른 리플렉션된 함수들을 조합한 집계 함수.
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## 변환기가 표현하는 범위 {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib`가 지원하는 범위는 다음과 같습니다.

| Verum | SMT-LIB |
|---|---|
| 정수 / 불리언 / 부동소수점 리터럴 | `42`, `true`, `3.5` |
| 매개변수 및 변수 | 단순 심볼(bare symbol) |
| `+ - * / %` | `+ - * div mod` |
| 정수에 대한 `& \| ^` | 64비트 부호 있는 `int2bv` / `bv2nat` 왕복 변환 |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| 인자 없는 배리언트에 대한 `match k { K.A => …, K.B => … }` | `(= k path_K.A)`로 가드된 오른쪽에서 왼쪽으로의 `ite` 연쇄 |
| 페이로드를 바인딩하는 `match r { K.A(x) => … }` | `(Verum!is!K!A r)`로 가드되며 `x`는 `(Verum!payload!K!A!0 r)`에 바인딩됨 |
| `let x = e; …` 및 단순 지역 변수 재할당 `x = e;` | 뒤따르는 식에 치환됨 |
| `if c { return t; } rest` | `(ite c t rest)` |
| 상수 반복 횟수 `while` 루프 | 현재 바인딩에 대해 조건을 상수 폴딩하여 언롤링됨 |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0` (튜플 또는 뉴타입 위치 접근) | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]` (인덱싱) | `(Verum!index!<Sort> xs i)` |
| 체이닝을 포함한 `p.method(args)` | `(Verum!method!P!method p args…)` |
| `e as T` (확장 캐스트) | `e`를 직접 변환 |

페이로드를 담고 있는 생성자는 상수가 아니므로 해당 분기(arm)는 상수와의 동등성을 검사할 수 없습니다. 대신 검사 대상에 대한 술어인 **판별자(discriminant)**와 각 페이로드 위치에 대한 **사영(projection)**을 얻으며, 다음 세 가지 사실이 함께 부여됩니다. 즉, 어떤 생성자 하나는 반드시 성립하고, 두 생성자가 동시에 성립할 수 없으며, 인자 없는 생성자의 판별자는 정확히 그 상수와의 동등성과 같다는 사실입니다. 마지막 사실 덕분에 두 종류의 분기가 섞인 `match`도 일관되게 동작합니다.

레코드, 위치, 인덱스, 메서드 행은 **레코드 증인**, **뉴타입**, 또는 **프로토콜 수신자(receiver)**에 대한 술어가 리플렉션될 수 있도록 합니다. 이들은 수신자의 정렬(sort)에 대한 미해석(uninterpreted) 사영 심볼로 로어링됩니다. 검증 엔진은 필드의 *값*에 대해서는 아무것도 알지 못하지만, 하나의 수신자는 항상 하나의 값으로 사영된다는 사실만을 학습합니다. 이는 필드 논리곱(conjunction) 본문과 동일한 수신자에 대한 가설이 서로 만나 증명을 이루는 데 정확히 필요한 정보입니다.

이 단편을 벗어나는 모든 요소(상수 횟수가 아닌 `while` 루프, 복합 대입 `+=`, 필드나 인덱스에 대한 쓰기, 구조 분해 `let` 패턴, 가드된 `match` 분기, 단일 값 반환 이상의 작업을 하는 `if` 블록, 또는 폴드 예산을 초과하는 본문)는 잘못 변환하는 대신 (`pure` 함수의 경우) 불투명 선언으로 폴백하거나 리플렉션을 거부합니다. 함수가 어느 게이트에 걸렸는지 확인하려면 `VERUM_LOG=debug`로 실행하십시오.

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

`let`, 지역 재할당, 가드 행은 검증 엔진이 신뢰하게 되는 본문으로의 치환이므로 그 **순서**가 계약의 일부입니다. 가드는 그 이전에 작성된 바인딩만 사용하여 폴딩되고 그 이후의 바인딩은 전혀 포함하지 않습니다. 가드 뒤에 오는 바인딩은 가드가 발동하지 않았을 때만 도달하므로, 이는 가드가 변환되는 `else` 분기와 정확히 일치합니다.

## 정렬(Sort) {#sorts}

리플렉션된 시그니처는 목표 측이 사용하는 것과 동일한 정렬(sort) 이름을 사용해야 합니다. 그렇지 않으면 양쪽이 서로 충돌하는 심볼을 방출하여 검증 엔진이 이를 무관한 것으로 취급하게 됩니다. 따라서 두 변환기는 하나의 권위 있는 매핑을 따릅니다.

| Verum 타입 | 정렬(Sort) |
|---|---|
| `Int` 및 정수 계열 | `Int` |
| `Float` 계열 | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`, `&checked T`, `&unsafe T` | `T`의 정렬 — 세 가지 참조 티어 모두 피참조 대상의 사실을 전달합니다 |
| 정제 타입 `T{ ... }` | `T`의 정렬 |
| 레코드, 배리언트, 뉴타입 또는 제네릭 인스턴스화(`Witness`, `Hash<32>`, `List<T>`) | `Verum!<Name>`, 미해석(uninterpreted) |
| 배리언트 상수 `K.A` | `Verum!K` — 해당 매개변수가 지니는 것과 동일한 정렬 |
| `fn f<T>(x: T)`에서 함수 자신의 단독 타입 매개변수 `T` | `Int` |
| 그 외 이름 없는 구조적 타입 | `Verum!<Tag>` — 목표 변환기와 공유하는 형태 태그 |

프로그램이 선언한 타입은 스칼라가 아니라 **자체 이름 아래에서 불투명(opaque)**합니다. 이 구분은 매우 중요합니다. 레코드를 `Int`로 대체하면 사영이 무의미한 산술 연산으로 바뀌어 해소 엔진이 그에 대해 무관한 사실을 "증명"해 버릴 수 있기 때문입니다. `Hash<32>`나 `List<Authority>` 같은 제네릭 인스턴스화는 기본 생성자의 불투명 정렬(`Verum!Hash`, `Verum!List`)을 공유하므로 필드와 메서드 사영이 인스턴스화를 넘어 일관되게 해석됩니다.

반면 함수 자신의 단독 타입 매개변수(`fn ident<T>(x: T) -> T`의 `T`)는 모듈에 선언된 명목 타입(nominal type)이 아니라 호출자의 타입을 대신합니다. 따라서 리플렉션된 시그니처와 목표 측 모두 이를 `Int`로 매핑하여 모든 호출 지점에서 양쪽이 일치하도록 합니다.

모듈이 `mount`하는 타입도 선언된 것으로 간주됩니다. 즉, 형태 정보는 검증 중인 파일뿐 아니라 검사가 로드한 모든 모듈에서 가져옵니다.

## 리플렉션된 함수의 변환 결과 {#what-a-reflected-function-becomes}

함수당 두 줄과 본문에 필요한 선언들이 생성됩니다.

```smt2
; 본문이 의존하는 선언들
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; 함수 자체의 정의
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

정렬 선언은 이를 사용하는 함수보다 먼저 방출되며, 여러 함수에서 나오는 동일한 선언은 한 번만 방출됩니다. 불투명 `pure` 함수는 `(assert (forall …))` 공리 없이 `(declare-fun …)` 줄과 필요한 `(declare-sort …)` 줄만 방출합니다.

## 폐포 게이트 {#the-closure-gate}

블록 내에 선언되지 않은 심볼을 본문이 참조하면 검증 엔진은 해당 함수만이 아니라 모듈 내 **모든** 리플렉션을 포함한 블록 **전체**를 거부합니다. 따라서 레지스트리는 호출 그래프에 대해 스스로 폐포(closure)를 취합니다. 본문이 선언되지도 리플렉션되지도 않은 대상을 참조하는 항목은 제외되며, 한 항목을 제외하면 그 호출자들이 영향을 받을 수 있으므로 고정점에 도달할 때까지 반복합니다.

제외된 항목은 침묵하지 않고 모두 보고됩니다.

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

이 경고를 "집계 함수 자체를 리플렉션할 수 없다"로 해석하는 것은 잘못입니다. 이 경고는 실패한 *리프(leaf)*를 지목하는 것입니다. 리프 함수를 리플렉션 가능하게 만들거나(또는 불투명 선언을 받도록 `pure`로 표시하면) 집계 함수도 뒤따라 리플렉션됩니다.

## 동작 내역 확인하기 {#seeing-what-happened}

목표가 닫히지 않을 때 증명기(prover)는 자신의 동작을 다음과 같이 설명합니다.

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

추적 로그는 사용된 전술, 마주한 목표, 보조정리가 인스턴스화된 방식, 그리고 단일화(unification) 실패 시 실패의 양측을 모두 보여 줍니다. 이 기능이 속한 더 넓은 규율은 **[증명 정직성](/ko/docs/verification/proof-honesty)**을 참조하십시오.

## 리플렉션 경계 {#current-boundary}

리플렉션은 **비재귀적(non-recursive)**입니다. 본문에서 자기 자신을 호출하는 함수는 전개되지 않으며, `decreases`로 검사되는 재귀 인코딩도 존재하지 않습니다. 따라서 재귀 데이터에 대한 구조적 술어(트리의 균형, 콘스 리스트(cons-list)의 정렬 여부 등)는 전개하는 대신 프로토콜 메서드나 레코드 필드로 표현하고 그 사영을 통해 추론합니다.

상수 횟수가 아닌 루프, 가드된 `match` 분기, 복합 대입, 필드나 인덱스에 대한 쓰기, 축소(narrowing) 정수 캐스트 역시 전개되는 단편의 범위를 벗어납니다. 술어에 이러한 기능이 필요하다면 함수를 리플렉션되지 않은 상태(또는 `pure` 아래의 불투명 상태)로 두고, 해당 함수가 보장하는 사실을 이를 사용하는 함수나 정리의 명시적 `requires` / `ensures` 계약으로 기술하십시오.

## 관련 문서 {#related}

- **[점진적 검증](/ko/docs/verification/gradual-verification)** — 13가지 전략과 사다리(ladder)에서 SMT 계층이 차지하는 위치입니다.
- **[SMT 라우팅](/ko/docs/verification/smt-routing)** — 검증 라우팅이 검증 의무를 디스패치하는 방식과 그 이유입니다.
- **[증명 정직성](/ko/docs/verification/proof-honesty)** — 판정이 주장할 수 있는 범위와 출처를 명시해야 하는 방식입니다.
