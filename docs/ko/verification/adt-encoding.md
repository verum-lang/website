---
sidebar_position: 8
title: 대수적 데이터 타입
description: "Verum 문서: 대수적 데이터 타입."
locale: "ko"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/ko/docs/verification/adt-encoding"
---

# 대수적 데이터 타입 {#algebraic-data-types}

Verum의 검증 계층은 선언된 배리언트 타입(`type T is A | B | C;`)을
상호 보완적인 두 계열의 SMT 공리, 즉 **쌍별 서로소(pairwise disjointness)**와
**완전성(exhaustiveness)**으로 인코딩합니다. 두 공리는 솔버 컨텍스트에 전용
ADT 데이터 타입을 도입하지 않고도 배리언트 정렬(sort)의 원소(inhabitant)에
대한 완전한 정보를 SMT 계층에 제공합니다. 이 인코딩은 전적으로 미해석 정수
상수(uninterpreted integer constants)에 기반하므로, 모든 SMT 질의가
백엔드가 잘 처리하는 이론 조합 안에 머무르게 됩니다.

이 페이지에서는 인코딩 방식, 인코딩이 지원하는 명제, 그리고 검증기가
사용자를 대신해 생성하는 공리를 설명합니다.

## 빠른 시작 {#quick-start}

생성자와 투영(projection)이 SMT 대수적 데이터 타입으로 깔끔하게 변환되는 합 타입(`Shape`)과
순수 완전 매처(`shape_weight`)를 정의합니다:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## 인코딩 계약 {#the-encoding-contract}

모든 모듈 범위 배리언트 선언

```verum
public type Color is Red | Green | Blue;
```

에 대해 검증기는 모듈 내 어떤 정리를 검사하기 전에 두 계열의 사실(fact)을
생성합니다.

### 1. 쌍별 서로소(Pairwise disjointness) {#1-pairwise-disjointness}

서로 다른 생성자 쌍마다 하나의 공리가 생성됩니다.

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N*개의 생성자는 *N·(N−1)/2*개의 공리를 산출합니다. 이러한 공리는
`ProofSearchEngine::try_smt_discharge`에서 사용자 수준의 `requires` 및
표준 라이브러리 불변식과 함께 솔버에 단언(assert)됩니다.

### 2. 완전성(Exhaustiveness) {#2-exhaustiveness}

모든 정리 매개변수 `p: Color`에 대해 다음 가설이 목표(goal)를 솔버로
보내기 전 의무(obligation)의 가설 집합에 추가됩니다.

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

쌍별 서로소 공리와 결합하면 솔버는 다음을 알게 됩니다.

* `p`는 선언된 생성자 값 중 정확히 하나를 취하며,
* 해당 값들은 서로 구별됩니다.

완전성은 매개변수별로 생성되므로, 비배리언트 타입으로 지정된 매개변수에는
추가 공리가 부여되지 않습니다.

## 증명할 수 있는 명제 {#what-you-can-prove}

이 인코딩은 인자가 없는 배리언트(열거형) 위에서 표현할 수 있는 모든
명제를 지원합니다.

### 반사성과 항등성 {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### 구별성(Distinctness) {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

쌍별 서로소 공리를 사용합니다.

### 완전성 {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

`c`에 대한 완전성 가설을 사용합니다.

### 부정 기반 경우 소거 {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

완전성 공리와 `requires` 조건으로부터 도출됩니다.

### 배리언트 패턴 매칭 {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

매치 변환기(match translator)는 쌍별 서로소 공리를 사용해 각 분기를
통과하는 생성자 동일성을 전파하면서 `ite`-연쇄로 하향 변환합니다.

## 적용 범위와 한계 {#scope-and-limits}

**적용 범위** (완전 자동화):

* 페이로드가 없는 배리언트 — `type T is A | B | C;`.
* 쌍별 동등성 / 구별성 명제.
* 선언된 생성자들에 대한 완전성 명제.
* 리터럴 또는 생성자 참조 판별자(discriminator)를 사용하는 `match` 표현식.
* 위의 조합 — `requires`/`ensures` 연쇄, 논리곱(conjunction),
  논리합(disjunction), 함의(implication).

**현재 한계** (인자 없는 생성자 인코딩으로 처리되지 않는 항목):

* 페이로드 인자를 갖는 배리언트 — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  현재 인코딩은 생성자 참조가 서로 다른 SMT 심볼이므로 `Maybe.None != Maybe.Some`임을
  진술할 수는 있지만, `Maybe.Some(v)` 항을 분해하여 `v`에 대해 추론할 수는
  없습니다.
* 생성자 인자에 대한 구조적 동등성 — 두 `Cons(1, [2,3])` 항의 구성 요소가
  같으므로 두 항이 같다는 사실.
* 귀납적 재귀 원리 — `∀c: T. P(c)`를 경우별 추론으로 환원하는 것.

이러한 명제에는 `@verify(certified)` 전략이나 명시적인 경우 본문(case body)을
갖는 `proof by induction` 본문을 사용하십시오. 기반 솔버 계층은 네이티브 ADT
데이터 타입을 지원합니다(`@verify(synthesize)`의 SyGuS 경로를 통해 활성화됨).
Verum은 또한 타입 변환기를 통해 `Type::Variant`에 대해 실제 SMT 데이터 타입을
생성합니다. 각 배리언트는 페이로드 타입의 필드를 가진 생성자가 되며, 구조적으로
동일한 배리언트 타입은 동일한 정렬(sort)로 캐싱됩니다.

## 레지스트리 구성 방식 {#how-the-registry-is-populated}

각 증명 검증 패스가 시작될 때
`proof_verification::variants::ProofVariants::collect`는
`TypeDeclBody::Variant` 본문을 가진 로컬 및 공개 마운트(publicly mounted)
`ItemKind::Type` 선언을 순회하고, 이어서
`ProofVariants::register_theorems`가 `ProofSearchEngine`을 채웁니다.

1. **로컬 유한 영항(nullary) 배리언트**(`constructors.len() > 1`인
   `FiniteVariant::from_declaration`)는 `engine.register_local_variant(finite)`를
   통해 등록되어, 모든 `try_smt_discharge` 솔버 컨텍스트에 쌍별 생성자
   서로소성과 닫힌 완전성을 제공합니다.
2. **그 외 배리언트 타입**은 `engine.register_variant_type(name, constructors)`를
   통해 등록되며, 정리 매개변수가 배리언트 타입일 때 가설 정교화 패스에서
   참조됩니다.

표준 라이브러리 하드코딩은 전혀 없으며, 사용자 정의 타입, 표준 라이브러리
타입(`Maybe`, `Result`), 외부 말뭉치 타입 모두에 동일한 장치가 구별 없이
적용됩니다.

## 건전성(Soundness) {#soundness}

인코딩은 구성상(by construction) 보수적입니다.

* 쌍별 서로소 공리는 `T.A != T.B`를 진술하며, 이는 구문적으로 다른 생성자에
  서로 다른 값을 부여하는 모든 해석에서 건전합니다. 이는 언어의 선언된
  의미론입니다.
* 완전성 공리는 선언된 생성자들에 대한 논리합을 진술하며, 모든 닫힌 배리언트
  타입에 대해 건전합니다. Verum은 이 계층에서 열린/확장 가능한 배리언트를
  갖지 않습니다.
* 거짓 명제는 실패합니다:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (`Color.Blue` 누락)는 반례 `c = Color.Blue`를 정확히 보고합니다.

거짓 정리 건전성 회귀 테스트는 선언된 생성자 중 하나라도 생략하면 누락된
배리언트를 반례로 제시하며 검증 의무가 거부됨을 확인합니다.

## 구현 포인터 {#implementation-pointers}

* `proof_verification::variants` 모듈(`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — 로컬 및 마운트된 배리언트 선언을 수집합니다.
  * `ProofVariants::register_theorems(engine)` — 유한 로컬 배리언트와 배리언트 타입을 증명 탐색 엔진에 등록합니다.
  * `ProofVariants::register_reflection(registry)` — 정제 반영(refinement reflection)을 위해 배리언트 타입 이름을 등록합니다.
* `proof_search` 모듈:
  * `ProofSearchEngine::register_local_variant` — 유한 배리언트 서로소성 및 완전성 등록.
  * `ProofSearchEngine::register_variant_type` — 배리언트 레지스트리.
  * `try_smt_discharge` — 단언 지점.
* `translate` 모듈:
  * 필드 접근 분기(arm)가 `Type.Variant`(대문자 수신자)와 레코드 필드 접근을
    구분하여 `c == Color.Red`의 양변이 동일한 SMT 심볼을 가리키도록 합니다.

## 더 읽을거리 {#further-reading}

* [SMT 라우팅](smt-routing.md) — 솔버 어댑터가 디스패치되는 방식.
* [정제 반영(Refinement reflection)](refinement-reflection.md) — 솔버
  수준에서의 사용자 함수 전개.
* [증명](proofs.md) — 전술 표면 및 증명 본문 형태.
