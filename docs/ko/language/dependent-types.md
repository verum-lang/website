---
sidebar_position: 5
title: 의존 타입
description: "Verum 문서: 의존 타입."
locale: "ko"
canonicalId: "language/dependent-types"
canonicalSha256: "093fa3fb48e8283a"
slug: "/ko/docs/language/dependent-types"
---

# 의존 타입 {#dependent-types}

Verum은 값에 의존하는 타입인 완전한 의존 타입(dependent types)을 지원합니다. 실용적인 활용 사례로는 길이 인덱스 배열(length-indexed arrays), 증명을 수반하는 API(proof-carrying APIs), 큐비컬 고차 귀납적 타입(cubical higher-inductive types) 등이 있습니다.

:::caution{title="경로 타입 절은 의도된 표면 문법이며 현재 동작하는 구현이 아닙니다"}

이 페이지에 있는 Σ-타입, Π-타입 및 길이 인덱스 예제는 동작합니다. 하지만 아래쪽의 **경로(path) / HoTT** 블록에는 독자가 즉시 부딪히게 되는 두 가지 문제가 있습니다.

**제공된 라이브러리를 가져오면 타입 검사기에서 멈춥니다.**
`core/math/hott.vr`에서는 이 타입을 `Path`가 아니라 `HottPath`라고 부릅니다.

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**선언을 직접 작성하면 컴파일되고 실행되지만 아무것도 검사하지 않습니다.** `@builtin_*` 호출은 실제로 `CubicalExtended` 바이트코드에 도달하므로 이런 식으로 만든 프로그램은 값을 생성합니다. 그러나 이 방식이 만들어 내는 타입은 어떤 타입과도 단일화됩니다.

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

이 파일은 검사에 통과하고 실행되며 `x=nil`을 출력합니다. `Int`가 요구된 자리에 경로 타입이 허용되고 아무 값도 돌려주지 않는 것입니다. 검사기가 이러한 형태를 보지 못해서가 아닙니다. 같은 위치에 일반 타입이 오면 거부됩니다.

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — 이 블록은 반례입니다. 거부되는 것 자체가 핵심입니다.
```

거부가 누락되는 현상은 특히 `@builtin_path`를 통해 선언된 타입에서만 발생하며, 그 원인은 코드 생성기가 아니라 타입 검사기에 있습니다. `@builtin_*`는 의미가 표준 라이브러리 선언 위치에 존재하는 열린 네임스페이스이므로, 추론기는 그 아래의 모든 이름에 *새로운 타입 변수(fresh type variable)*를 부여합니다. 이 타입 변수는 `Int`, `Wrapped`, 그 밖에 주변 시그니처가 선언하는 어떤 타입과도 단일화됩니다.

`@builtin_refl(x)`는 `E0410`을 발생시키지 않고 자신의 `CubicalExtended` 바이트코드 분기로 컴파일되지만, 추론기는 여전히 `@builtin_*` 호출에 그 새로운 타입 변수를 할당하므로 `let x: Int = myrefl(7);`처럼 시그니처가 일치하지 않아도 타입 검사 단계에서 거부되지 않습니다. `@builtin_*`의 타입 추론이 표준 라이브러리 선언에 연결될 때까지는 아래 HoTT 예제의 타입 수준 보장을 설계 의도로 읽으시기 바랍니다.
:::

## 시그마 타입 (의존 쌍) {#sigma-types-dependent-pairs}

```verum
// 길이가 타입의 일부인 벡터.
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

`type ... is` 위치의 `name: Type` 문법은 의존 바인딩을 도입합니다. 두 번째 이후의 구성 요소는 앞선 이름을 참조할 수 있습니다.

## 파이 타입 (의존 함수) {#pi-types-dependent-functions}

```verum
// 반환 타입이 인자에 의존하는 함수.
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// 사용 측
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Π-타입은 정제 타입에서 자연스럽게 발생합니다. 반환 타입 `[T; n]`은 타입 수준 숫자가 아니라 *값* `n`에 의존합니다.

### Π의 두 가지 표면 형태 {#the-two-surface-forms-of-π}

Verum에서는 의존 함수를 두 가지 동등한 방식으로 작성할 수 있습니다. 둘 다 커널 내부의 동일한 핵심 의존 함수(`Π`) 타입으로 정교화(elaborate)됩니다.

**1. 값 의존 `fn` 시그니처** — 일상적인 형태:

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `requires` / `ensures` 계약 절** — 관계가 복잡하거나 입력과 출력을 명시적으로 연관 짓고 싶을 때 선호되는 형태:

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="명시적 `Pi` 표면 문법은 없습니다"}
`Π`는 의존 함수 타입을 가리키는 커널의 이름이지 사용자가 직접 작성하는 키워드가 아닙니다. `type ReplicateOf<T> is Pi (n: Int) . [T; n];`는 파싱 오류이며, 파서는 `.`에서 멈춥니다. 위의 두 형태 중 하나로 의존 함수 자체를 작성하여 정교화되도록 하십시오.

아래에 설명한 암묵적 바인더 표기법에도 똑같이 적용됩니다.
`Pi { k: K } (m: Map<K, V>) . Maybe<V>` 역시 파싱되지 않습니다.
암묵적 매개변수는 함수 자체의 제네릭에 작성합니다. `verum-source-pi-id/1` 하에서 정교화되는 정리 시그니처에서는 고차 의존 법칙 가설을 메타 전용 rank-2 함수 타입 `fn<i: meta X>() -> E(...)`로 작성할 수도 있으며, 명시적 항 적용 `law(j)`를 통해 인스턴스화되어 네이티브 리플레이 하의 `forall i: X. ...`와 대응됩니다.
:::

### 암묵적 매개변수 {#implicit-parameters}

중괄호로 작성된 Π-바인더는 **암묵적(implicit)**입니다. Agda나 Lean에서 처리하는 방식처럼 호출 위치의 추론을 통해 채워집니다.

Verum에서 그 바인더는 함수 자체의 제네릭 매개변수 목록이며, 이를 따로 작성하는 별도의 `Pi` 철자는 없습니다.

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

호출자는 `lookup(my_map)`만 작성하면 되고 컴파일러가 인자에서 `K`와 `V`를 합성합니다. 호출 부를 어지럽히지 않아야 하는 증명 관련 인덱스에는 암묵적 매개변수를 사용하십시오.

### Π의 우주(Universe) {#universe-of-a-π}

Π-타입은 기본적으로 `max(u_domain, u_codomain)` 우주에 속하며, 여기서 각 우주는 바인더와 본문의 우주입니다. 본문이 `Prop`에 놓이면 Π 역시 `Prop`에 놓이는데, 이것이 명제를 비서술적(impredicative)으로 만드는 `imax` 규칙입니다. 전체 내용은 [우주(Universes)](./universes.md)를 참조하십시오.

### 정제 타입과의 관계 {#relationship-to-refinement-types}

정제 타입 `T { P(self) }`는 `P(x) : Prop`인 Σ(의존 쌍) `Σ (x: T) . P(x)`와 정확히 같습니다. 그 쌍대인 함수 *출력*에 대한 정제 타입은 정확히 Π인 `Π (x: A) . { y: B | Q(x, y) }`입니다. 두 표기 모두 여기서는 Verum 문법이 아니라 수학적 표기법으로 적었습니다. 정제 타입과 의존 타입은 **하나의 메커니즘을 표현하는 두 가지 문법**입니다.

## 타입 수준 계산 {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // 형상(shape)은 타입 수준에서 검사됩니다
    ...
}
```

호환되지 않는 형상으로 `mul`을 호출하면 런타임 패닉이 아니라 컴파일 오류가 됩니다.

## 경로 타입 (큐비컬) {#path-types-cubical}

`Path<A>(a, b)`는 `a`와 `b`가 `A`의 원소로서 같다는 증명입니다. Verum에서 경로 타입은 계산적 의미를 지니며, 동치성 증명은 이를 따라 수송(transport)할 수 있는 *데이터*입니다.

```verum
// 반사성(Reflexivity): 모든 값은 자기 자신과 경로 동치입니다.
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// 대칭성(Symmetry): 경로를 뒤집습니다.
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// 경로를 따른 수송(Transport): 동치인 한 타입에서 다른 타입으로 값을 옮깁니다.
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

위의 `@builtin_refl`과 마찬가지로 `@builtin_sym` 및 `@builtin_transport`도 `warning<E0410>` 없이 자신의 `CubicalExtended` 바이트코드 분기에 도달하지만, 현재 타입 추론이 `@builtin_*` 호출에 새로운 타입 변수를 할당하므로 이 블록은 타입으로 강제된 경로 동치성이 아니라 의도된 표면 문법으로 보시기 바랍니다.

표준 라이브러리는 이를 `core/math/hott.vr`에 `HottPath`라는 이름으로 제공합니다. 여기서는 가독성을 위해 `Path`로 표기했으므로 실제 사용 시에는 이 블록이 아니라 라이브러리에서 이름을 복사하십시오. 오른쪽의 `@builtin_*` 내장 함수(intrinsic)들은 실제로 컴파일러에 의해 `CubicalExtended` VBC(Verum 바이트코드) 옵코드 패밀리에 바인딩되어 있으며, `verum_vbc::codegen::expressions::try_compile_builtin`에 각각 하나의 분기를 갖습니다.

아직 마련되지 *않은* 것은 이들의 타입(TYPE)이며, 그 이유는 단순히 "분기가 없다"는 것보다 더 구체적입니다. 추론기에는 전체 `builtin_` 접두사를 처리하는 전용 분기가 있고, 그 분기가 반환하는 것은 *새로운 타입 변수*입니다. 해당 이름의 실제 타입은 컴파일러 내부 테이블이 아니라 표준 라이브러리 선언 위치에 존재하므로, 양방향 타입 검사(bidirectional checking)는 이 변수를 주변 시그니처가 선언하는 타입과 단일화하도록 설계되어 있습니다. 새로운 타입 변수는 무엇과도 단일화되므로 본문이 시그니처와 모순되지 않는 한 그대로 수락됩니다. 그로 인한 대가는 이 페이지 맨 위의 경고 상자를 참조하십시오.

## 구간 타입 {#interval-type}

내장 원시 타입 `Interval`(`core.math.hott`에서는 `I`로 별칭 지정)은 경로의 정의역으로, 두 끝점 `i0`과 `i1` 및 연속적인 드 모르간(De Morgan) 대수 구조를 갖습니다.

```verum
type PathLike<A> is fn(i: Interval) -> A;
// 여기서 p(i0) = a 이고 p(i1) = b
```

기본 연산:
- `i0, i1` — 두 끝점.
- `meet(i, j)` — 최솟값.
- `join(i, j)` — 최댓값.
- `rev(i)` — 반전 (`1 - i`).

## 고차 귀납적 타입 {#higher-inductive-types}

HIT(고차 귀납적 타입)를 사용하면 값뿐만 아니라 값들 사이의 동치성인 **경로 생성자(path constructors)**를 선언할 수 있습니다.

Verum은 경로 생성자의 끝점 메타데이터에 대해 두 가지 동등한 표기법을 허용합니다. 범위 형태는 간결합니다.

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // Base에서 Base로 가는 경로

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

**타입 주석 형태**는 수학적인 `Path<C>(a, b)` 표현을 그대로 반영합니다(`Pushout`에서처럼 `core/math/hott.vr`에서는 `HottPath<...>`를 사용합니다).

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

두 형태 모두 배리언트의 동일한 `PathConstructor` 메타데이터로 로우어링되며, 둘 다 생성자에서 유닛, 튜플, 레코드 페이로드를 지원합니다. 배리언트 이름은 Verum의 키워드 공간(`loop`, `merid` 등)에서 가져올 수 있으며, 배리언트 생성자는 자체 네임스페이스에 존재하므로 예약된 식별자와 충돌하지 않습니다.

HIT에 대한 패턴 매칭은 점 생성자와 경로 생성자를 모두 처리해야 합니다(컴파일러가 정합성을 검사합니다).

## 단가성 (계산적 단가성) {#univalence-computational}

Verum의 큐비컬 정규화기(normaliser)는 **계산적 단가성(computational univalence)**을 구현합니다. 타입 간의 동치(equivalence)는 두 타입 사이의 경로가 되며, 그 경로를 따른 수송(transport)은 연산적으로 동작합니다.

`ua`는 Verum 공리(표준 단가성 공준)로 가정되며 `core/math/hott.vr`에 정의되어 있습니다.

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

이는 메타 내장 함수(meta-intrinsic)가 아니라 공리이므로 `ua`의 모든 사용은 하위 신뢰 경계 도구(trusted-boundary tooling)에 드러납니다. 이제 구체적인 동치가 주어지면 다음과 같이 수송할 수 있습니다.

```verum
// 이제 동치를 따라 값을 수송할 수 있습니다:
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// 그리고 큐비컬 정규화기가 수송의 동작을 계산합니다 —
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// — 따라서 런타임 프록시가 없으며, 동치는
// verum_types::cubical 및 verum_smt::cubical_tactic의 큐비컬 축약 규칙에 의해 계산적으로 소거됩니다.
```

## 증명 소거 {#proof-erasure}

의존 타입 메커니즘은 VBC 코드 생성 단계에서 **소거**됩니다. 경로 값, 단가성 적용, 수송은 바이트코드에서 무연산(no-op)이나 항등 연산이 됩니다. 비용 모델은 다음과 같습니다.

- 타입 수준 계산: 컴파일 타임에만 수행됩니다.
- 증명 항: 최적화기가 제거하는 항등 함수로 컴파일됩니다.
- 의존 패턴 매칭: 일반 매칭과 동일한 코드가 생성됩니다.

## 의존 타입을 사용해야 할 때 {#when-to-reach-for-dependent-types}

- **형상(shape)이 중요한 배열 연산**: 행렬 곱셈, 텐서 형상 변환(reshape), 정적 브로드캐스팅.
- **프로토콜 불변식**: "이 상태 머신은 다른 요청을 수락하기 전에 `Idle`로 돌아간다".
- **비용 없는 유효성 검사**: 타입에 길이가 포함된 `Vec`은 경계 검사가 전혀 필요하지 않습니다.
- **HoTT 스타일 추론**: 몫 타입(quotient types), 국소화(localisations), 그리고 동치로 표현되는 대수적 구조.

## 사용하지 않아야 할 때 {#when-not-to}

- 단순 CRUD 코드. 보통은 정제 타입만으로 충분합니다.
- Verum을 처음 접하는 단계. 정제 타입으로 시작하고, 필요가 생겼을 때 넘어가십시오.

## 텐서 — 정적 형상과 런타임 형상 {#tensors-shape-in-the-type}

Verum은 컴파일 타임 형상 추적과 런타임 형상의 N차원 텐서 계산을 세 가지 표면으로 분리합니다.

1. **언어 수준 CPU 텐서 리터럴** (`tensor<D1, D2> Float32 { ... }`) — 컴파일러가 구체적인 크기를 직접 추적하여 실행 전에 브로드캐스팅 불일치를 잡아냅니다(**[텐서 타입](/ko/docs/language/tensor-types)** 참조).
2. **컴파일 타임 형상 배열 및 행렬** (`[T; N]`, 그리고 `core.math.linalg`의 `StaticVector<T, N>`과 `StaticMatrix<T, M, N>`) — 차원이 `meta` 매개변수(`N: meta USize`)이며, 사용자 코드는 `Shape: meta [USize]`로 매개변수화된 정적 형상 래퍼를 구성할 수 있습니다.
3. **런타임 형상 N차원 텐서** (`core.math.tensor`) — `public type Tensor<T> is DynTensor<T>;`는 단일 원소 타입 매개변수를 취하며, 실행 시점에 형상을 검증하는 자유 함수(`matmul`, `transpose`, `permute`, `softmax`, `reshape`)를 제공합니다.

`core.math.tensor.Tensor<T>`를 사용하는 스케일드 내적 어텐션(scaled dot-product attention) 커널은 이러한 런타임 형상 자유 함수를 사용합니다.

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // shape [B, H, L, D]
    k: &Tensor<Float>,   // shape [B, H, L, D]
    v: &Tensor<Float>,   // shape [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // softmax on last axis
    matmul(&probs, v)                            // [B, H, L, D]
}
```

사용자 정의 rank-N 래퍼 전반에서 형상 불변식을 정적으로 검사하려면 표준 `name: meta Type` 문법으로 래퍼 타입을 매개변수화하고 `where meta` 제약을 부착하십시오.

```verum
type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta OldShape.product() == NewShape.product()
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## 실전 예제 — 형상 안전한 행렬 API {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // 정상
    // let d = mul(&a, &a);                     // 컴파일 오류: 4 != 3
}
```

형상 오류는 런타임 `DimensionError`가 아니라 타입 불일치입니다. `core.math.tensor`의 런타임 형상 `DynTensor<T>` / `Tensor<T>`와 함께 `core.math.linalg`에 있는 `StaticMatrix<T, M, N>`에 대해서는 **[쿡북 → 형상 안전한 텐서](/ko/docs/cookbook/shape-safe)**를 참조하십시오.

## 신뢰 커널과의 관계 {#relation-to-the-trusted-kernel}

Π, Σ, Path, 반사적 `Transport`, 귀납적 제거(inductive elimination)는 각각 `verum_kernel`에 전용 타이핑 규칙을 가지고 있으며(반면 이름 지정된 `HComp`와 `Glue`는 현재 `UnsupportedCubical`로 거부됩니다), 이식 가능한 `verum-native/1` 인증서 리플레이는 `verum_proof`에 위치합니다. 의존 타입 증명은 정확한 정의역 / 공역 구조가 보존된 `CoreTerm` 값으로 커널에 도달하므로, 커널의 App 규칙은 포획 회피(capture-avoiding) 방식으로 공역에 인자를 대입하고 Path 규칙은 운반자(carrier)에 대해 끝점 타입을 검사합니다.

커널은 **유일한** 신뢰 검사기입니다. 큐비컬 NbE 평가기, 의존 타입 정교화기, 또는 전술에 버그가 있더라도 거짓 정리를 수락할 수 없으며, 단지 유효한 증명 항을 구성하는 데 실패하거나 커널 관문에서 거부될 뿐입니다.

전체 타이핑 규칙 표는 **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)**을 참조하십시오.

## 관련 문서 {#see-also}

- **[큐비컬 & HoTT](/ko/docs/verification/cubical-hott)** — 큐비컬 기능에 대한 심화 설명.
- **[증명](/ko/docs/verification/proofs)** — theorem/lemma/proof DSL.
- **[프레임워크 공리](/ko/docs/verification/framework-axioms)** — 계층화된 코퍼스를 감사 가능하게 유지하면서 외부 수학(Lurie HTT ∞-토포스 결과, Connes 재구성 등)의 의존 결과를 공준으로 두는 방법.
- **[아키텍처 → 신뢰 커널](/ko/docs/architecture/trusted-kernel)** — LCF 스타일 검사 루프, 이식 가능한 `verum-native/1` 리플레이, 커널 규칙 경계.
- **[쿡북 → 형상 안전한 텐서](/ko/docs/cookbook/shape-safe)**
- **[쿡북 → calc 증명](/ko/docs/cookbook/calc-proofs)** — `Path`와 증명 DSL로 등식 증명 작성하기.
- **[검증된 자료구조 튜토리얼](/ko/docs/tutorials/verified-data-structure)** — 의존 타입과 SMT로 검증된 불변식의 결합.
