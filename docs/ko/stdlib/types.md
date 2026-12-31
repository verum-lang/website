---
sidebar_position: 46
title: "core.types — 고급 타입 시스템 기본 요소"
description: "다형 카인드(polymorphic kinds), 양적 타입 이론(QTT), 2계층 타입 이론(2LTT) — 검증 계층과 고차 카인드 라이브러리가 기반으로 삼는 연구 수준의 어휘입니다."
status: partial
status_detail: "core-tests/types/poly_kinds는 인터프리터에서 complete 상태이며, core-tests/types/qtt 및 core-tests/types/two_level은 QTT 및 2LTT 데이터 표면에 대한 partial 인터프리터 커버리지를 갖추고 있습니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/ko/docs/stdlib/types"
---

# `core.types` — 고급 타입 시스템 기본 요소 {#core-types-advanced-type-system-primitives}

이 모듈은 컴파일러의 고급 타입 시스템 메커니즘을 사용자에게 노출하는
표면입니다. 세 가지 직교하는 어휘를 제공합니다:

| 하위 모듈 | 이론 | 주요 인용 문헌 |
|-----------|--------|------------------|
| `core.types.poly_kinds` | 다형 카인드 + 카인드 단일화 | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | 양적 타입 이론(자원 인식) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | 2계층 타입 이론(단계 분리) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types`는 또한 세 하위 모듈의 핵심 타입과 함수들을 최상위 수준에서
재내보내기하므로(`mount core.types.{Kind, Quantity, Layer};`가 바로 동작),
컴파일러가 주입하는 단축형 기본 타입 별칭(`U8`, `I32`, `F64`, …)과 함께
직접 사용할 수 있습니다.

대부분의 애플리케이션 코드는 이러한 모듈을 직접 다룰 일이 없습니다.
이 모듈들은 형식 검증 확장, 자원 인식 라이브러리, 단계별 평가 매크로
작성자가 사용하는 어휘입니다. 그 외의 경우에는 한 단계 위인 `core.base.*`에
머무르면 `Maybe`, `Result`, `List`, `Iterator`, `Heap`, `Shared`가 이미
인체공학적인 인터페이스를 제공합니다.

## 타입 이론 하위 모듈 선택하기 {#choosing-a-type-theory-submodule}

| 필요한 기능 | 사용할 항목 | 주요 표면 |
| --- | --- | --- |
| 고차 카인드 프로토콜 추론 및 카인드 단일화(`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| 컴파일 타임 자원 다중성, 선형 누수 및 에일리어싱 검사 | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| 입방(cubical)/HoTT Fibrant 타입과 엄격한 UIP / `@meta` 단계 간의 단계 분리 | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| 일반적인 애플리케이션 자료구조 및 소유권 | [`core.base`](/ko/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| 커널 검증 증명 인증서 및 입방 HoTT 구성 | [`core.proof`](/ko/docs/stdlib/proof), [`core.math`](/ko/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## 빠른 시작 {#quick-start}

`core.types.qtt`를 사용하여 자원 다중성(multiplicity) 규칙을 직접 확인해 보십시오:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## 컴파일러와의 관계 {#relationship-to-the-compiler}

`core.types.*`의 각 하위 모듈은 `verum_types` 내 대응하는 컴파일러
모듈의 **소스 수준 미러(mirror)**이며, 사용자 공간 도구(매크로 라이브러리,
타입 지정 DSL, 증명 스캐폴딩)가 컴파일러가 강제하는 것과 정확히 동일한
대수 구조로 추론할 수 있도록 API 병렬성을 유지합니다:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, 단일화기)     │─────▶│  ::poly_kinds            │
│                          │      │  (타입 검사 중             │
│                          │      │   카인드 추론)             │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, 흐름 규칙)     │      │  (단계 분리)              │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — 다형 카인드 {#core-types-polykinds-polymorphic-kinds}

카인드 수준의 Hindley-Milner 체계입니다: 카인드 변수, 세 가지 카인드
생성자(`Type`, `Constraint`, `→`), 그리고 발생 검사(occurs-check)를
포함한 Robinson 일차 카인드 단일화를 제공합니다. 사용자 선언 제네릭
타입, 프로토콜, 고차 카인드 매개변수의 카인드를 추론하는
`verum_types::poly_kinds`를 미러링합니다.

### 인터페이스 {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // 프로토콜 제약 조건 카인드
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, 양화 가능

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind`는 `Clone`, `PartialEq`, `Eq`, `Display`, `Debug`를 구현합니다.
`KindError`는 `PartialEq`, `Eq`, `Display`, `Debug`를 구현합니다.

### 단일화 {#unification}

이 모듈에는 완전한 Robinson 스타일의 일차 단일화기가 포함되어 있으며,
`Result<KindSubst, KindError>`를 반환합니다 — `a ≡ b`를 성립시키는
최일반 치환(most-general substitution)을 담은 `Result.Ok(subst)` 또는
구조화된 `KindError`(`Mismatch` 또는 `OccursCheck`)를 반환합니다:

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

발생 검사(occurs-check)는 무한 카인드로 확장될 수 있는 `α ~ * → α`와
같은 순환을 배제합니다. `kind_apply`는 카인드를 순회하며 `s`에 존재하는
모든 `KVar`를 치환하고(치환이 정규형이면 멱등적), `kind_compose(s1, s2)`는
`s2 ∘ s1`(`s1` 적용 후 `s2` 적용)을 계산합니다.

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### 편의 헬퍼 {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — 모든 리프가 `KType` / `KConstraint`이며 어디에도
  `KVar`가 없습니다. 추론이 완료된 후의 프로덕션 형태입니다.
- `kind_arity` — 오른쪽 척추(spine)에 있는 `KArrow` 단계의 수입니다.
  `Type`의 항수(arity)는 0이고, `Type → Type → Type`의 항수는 2입니다.
- `apply_args` — 화살표 척추를 따라 인자 카인드 목록을 연쇄 단일화하여
  `Result.Ok(KindApplication { result, bindings })` 또는
  `Result.Err(KindError.OverApplication { .. })` / 단일화 오류를 반환합니다.
- `free_vars` — `k`에 있는 모든 자유 `KVar` 이름의 중복 제거된
  `Set<Text>`를 수집합니다.

### 주요 소비자 {#typical-consumers}

- **고차 카인드 프로토콜**: `type Functor is protocol { type F<_>; … };`
  — `F<_>` 타입 매개변수는 카인드 `* → *`로 추론됩니다.
- **타입 생성자 기반의 프로토콜 계층**: 예를 들어 `Applicative<M<_>>`를
  확장하는 `Monad<M<_>>`는 `M`이 모두 카인드 `* → *`일 것을 요구합니다.
- **이종 컨테이너**: `HList` / `HMap`은 카인드 수준에서 원소 카인드
  목록을 인코딩하고, 컨테이너가 원소들을 매핑할 때 원소별 카인드를
  `* → *`와 단일화합니다.

## `core.types.qtt` — 양적 타입 이론 {#core-types-qtt-quantitative-type-theory}

모든 바인딩은 하나의 *양(quantity)*을 가집니다 — 이는 유계 아핀 횟수
`AtMost { n }`으로 확장된 자원 세미링(semiring) `{0, 1, ω}`의 원소입니다
(소거됨 / 선형 / 무제한 / 최대 `n`회). 타입 시스템은 컴파일 타임에 이러한
횟수를 강제하여 **자원 누수**(선형 바인딩을 0회 사용)와 **별칭 위반**
(선형 바인딩을 2회 이상 사용)을 방지합니다.

### 인터페이스 {#surface-1}

```verum
public type Quantity is
    | Zero                            // 소거됨 (컴파일 타임 전용)
    | One                             // 런타임에 정확히 한 번
    | Many                            // 무제한 재사용
    | AtMost { public n: Int{>= 0} }; // 아핀 (최대 n회 사용)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// 순차 합성 (`let` 순차 실행 전반에 걸친 사용 횟수의 합).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// 승법 합성 (λ-바인더 아래에서의 스케일링).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// 부분 양(subquantity) 순서: Zero ≤ One ≤ AtMost(n) ≤ Many (n >= 1일 때).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

대수 구조:

| 연산 | 항등원 | 흡수원 | 비고 |
|-----------|----------|-----------|------|
| `add_quantity` | `Zero` | `Many` | 순차 `let` 흐름(`QTT_SATURATION`에서 포화) |
| `mul_quantity` | `One` | `Zero` / `Many` | λ 아래에서의 스케일링(`Many × Zero == Zero`) |
| `is_sub` | 반사적, 반대칭적, 추이적 | — | 양(quantity) 강제 변환을 구동 |

`normalize_quantity`는 `AtMost { n: 0 }`을 `Zero`로, `m > QTT_SATURATION`인
`AtMost { n: m }`을 `Many`로 축약하는 반면, `AtMost { n: 1 }`은 `One`과
구분하여 유지합니다(`AtMost { n: 1 }`은 0회 사용을 허용하지만 `One`은
정확히 1회를 요구하기 때문입니다).

`add_quantity`는 순차 합성입니다: 바인딩이 두 개의 순차 단계를 거칠 때
관측된 사용 횟수가 합산됩니다. `mul_quantity`는 바인더 아래에서
스케일링합니다: 매개변수가 본문에서 `outer`회 사용되고 바인딩된 값이
`inner` 양을 가지면, 호출 지점당 유효 사용량은 `outer × inner`가 됩니다.
두 연산 모두 `AtMost.n`의 `Int{>= 0}` 정제가 오버플로되지 않도록
`QTT_SATURATION`(`1 << 30`)에서 `Many`로 포화됩니다.

### 사용량 추적 {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding`, `QttViolation`은
`PartialEq`, `Eq`, `Clone`, `Display`, `Debug`를 구현합니다
(`UsageCount`는 `Copy`도 구현). `UsageMap`은 맵 항목 순회에 정규
순서가 없기 때문에 의도적으로 `Eq`와 `Display`를 생략합니다 —
횟수는 `usage_of`를 통해 확인하십시오.

- `merge_sequential`은 순차 문장(`stmt1; stmt2`) 전반의 사용 횟수를
  점별(pointwise)로 합산합니다.
- `merge_branches_max`는 대안적 제어 흐름 분기(`if`/`else`, `match`
  갈래) 전반의 점별 최댓값을 취합니다.
- `check_binding`은 하나의 바인딩을 관측된 횟수와 대조하여 검사하고,
  `check_usage`는 전체 스코프의 `List<TrackedBinding>`을 `UsageMap`과
  대조하여 모든 위반을 선언 순서대로 반환합니다.

`check_binding`은 먼저 선언된 양을 정규화한 다음 다음을 적용합니다:

| 선언됨 | 관측됨 | 판정 |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — 소거된 바인딩이 런타임에 도달함 |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | 모든 값 | `None` |

`observed != 1`인 `One`은 두 가지 서로 다른 위반을 생성합니다: 0회
사용은 `UnderUse`를, 2회 이상 사용은 (관측된 횟수를 포함한)
`OverUse`를 반환합니다.

### 주요 소비자 {#typical-consumers-1}

- **파일 핸들, 소켓, 채널** — 선형 바인딩은 닫기 후 사용(use-after-close),
  이중 닫기(double-close), 닫기 없는 누수를 방지합니다.
- **단발성(one-shot) 채널** (`oneshot.Sender`) — `send` 연산은
  양 `One`으로 송신자를 소비합니다.
- **권한 토큰(capability tokens)** — 비밀값, 세션 스코프 인가, 암호화
  논스; `Zero` 양을 사용하면 증명 전용 토큰을 검증 후 소거할 수 있습니다.

QTT 위에 구축된 표면 문법(`affine` 및 `linear` 타입 수식자)에 대해서는
[`language/linearity`](/ko/docs/language/linearity)를 참조하십시오.

## `core.types.two_level` — 2LTT 단계 분리 {#core-types-twolevel-2ltt-phase-separation}

Voevodsky와 Annenkov–Capriotti–Kraus–Sattler 그룹은 우주(universe)를
두 계층으로 층화(stratify)합니다:

- **Fibrant** — HoTT / 큐비컬(cubical) 타입 이론을 지원합니다. UIP가
  성립하지 *않으며*, 경로(path)가 일급 객체입니다.
- **Strict** — 항등 증명 유일성 원리(UIP)를 만족합니다. 동등성이
  결정 가능(decidable)하며 경로 계산이 없습니다.

표준 라이브러리 인터페이스는 도구가 우주 계층을 모델링하고 단방향 강제
변환 규칙을 적용할 수 있도록 `verum_types::two_level`을 미러링합니다.

### 인터페이스 {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / 큐비컬 — UIP 불성립
    | Strict;                         // UIP 성립 — 결정 가능 동등성

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // 엄격성 전염
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // 항등원 Fibrant로 폴드

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse`, `LayerVerdict`는 `PartialEq`, `Eq`,
`Clone`, `Display`, `Debug`를 구현합니다. `Layer`는 `Copy`와 `Ord`도
구현합니다(`Layer.Fibrant < Layer.Strict`, `layer_flows_to`와 일치).

### 두 가지 불변식 {#the-two-invariants}

1. **계층 흐름(Layer flow)** — `Fibrant ≼ Strict`. Fibrant 우주는
   동일한 레벨의 Strict 우주로 *강제 변환*될 수 있지만 그 반대는
   불가능합니다. `universe_coerces_to`는 이를 동일 레벨 요구 사항과
   함께 강제합니다(계층 경계를 넘나드는 레벨 변경은 없음).
2. **엄격성 전염(Strictness contagion)** — 합/곱/Σ의 어느 한 구성
   요소라도 `Strict` 계층을 가지면 전체가 `Strict`를 가집니다. `layer_mix`는
   교환 법칙을 만족하며 `Strict > Fibrant` 격자에서의 상한(join)을
   계산하고, `layer_mix_all`은 항등원 `Layer.Fibrant`로 계층 목록을
   폴드합니다.

### 건전성 게이트 {#soundness-gate}

`check_layer_flow(actual, expected)`는 실제 우주가 `expected`가
요구되는 위치에 합법적으로 등장할 수 있을 때만 `LayerVerdict.LayerOk`를
반환합니다. 두 가지 실패 모드는 별도로 표면화되어 진단 메시지가
"잘못된 우주 레벨"(`LevelMismatch`)과 "Fibrant 타입이 필요한 곳에
Strict 타입을 사용하려 했음"(`StrictInFibrant`)을 구분할 수 있습니다.

### 주요 소비자 {#typical-consumers-2}

- **정제 타입(Refinement types)** — 정제 술어는 `Strict` 계층에서
  평가됩니다(인덱스 산술은 종료하며 UIP를 따름). Fibrant 값은
  `universe_coerces_to`를 통해 동일 레벨의 `Strict` 컨텍스트로 강제
  변환될 수 있는 반면, `check_layer_flow`는 Strict 전용 동등성이
  Fibrant 경로 계산으로 역류하는 것을 막습니다.
- **큐비컬 HoTT 표준 라이브러리** (`core.math.hott`, `core.math.cubical`) —
  경로 타입, `transport`, `hcomp`, `Glue`는 `Fibrant`에 위치하며,
  Fibrant 정의에 `Strict` 타입을 섞으면 `StrictInFibrant`로 포착됩니다.
- **메타프로그래밍 단계** — 단계적 `@meta` 축약은 `Strict`(결정 가능한
  컴파일 타임 동등성)에서 동작하여 Fibrant 런타임 또는 경로 다형
  코드와 깔끔하게 분리됩니다.

## 세 요소의 상호작용 방식 {#how-these-three-interact}

세 어휘는 의도적으로 직교하도록 설계되었습니다:

| | Kind | Quantity | Layer |
|-|------|----------|-------|
| 매개변수화 대상 | 타입 생성자 | 바인딩 | 우주 |
| 예시 | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| 검사 시점 | 타입 추론 | 사용량 순회 | 우주 흐름 검사 |

하나의 바인딩은 세 가지 애너테이션을 동시에 모두 가질 수 있습니다.
예를 들어, Fibrant 우주 내부의 정제 타입 함수에서 사용되는 선형 파일
핸들은 다음을 가집니다:

- 카인드 `*` (타입이 일반적인 값 수준 타입임).
- 양 `One` (핸들이 정확히 한 번 사용됨 — 기록 후 닫기).
- 계층 `Fibrant` (둘러싼 함수의 우주가 모듈의 호모토피 구조에 참여함).

세 검사는 독립적이며 가환적(commute)입니다 — 컴파일러는 먼저 카인드
추론(타입이 적격인지 결정)을 실행하고, 이어서 QTT 사용량 분석, 그 다음
계층 흐름 검사를 수행합니다. 어느 단계에서든 발생한 오류는 별도의
진단으로 보고됩니다.

## 이 모듈이 필요한 경우 {#when-to-reach-here}

애플리케이션 코드에서는 거의 필요하지 않습니다. 다음이 필요한
라이브러리들이 이 모듈을 가져다 씁니다:

- **`Type` 이외의 카인드에 대한 고차 카인드 프로토콜 디스패치** —
  예: 컨테이너 카인드에 대해 추상화된 제네릭 `Traversable`.
- **`affine` 타입을 넘어서는 선형 자원 추적** — 예: 상태당 정확히
  하나의 메시지를 전송해야 하는 세션 타입 프로토콜.
- **단계적 계산(Staged computation)** — 컴파일 타임 값이 Fibrant
  타입과 구별되는 우주 계층을 가지는 경우(예: 컴파일 타임 표현이
  `Strict`에 위치하고 런타임 인터페이스가 계층 흐름으로 분리되는
  컴파일된 정규 표현식).

그 외의 모든 코드는 한 계층 위인 `core.base.*`에 머무릅니다.

## 참고 자료 {#see-also}

- [`language/dependent-types`](/ko/docs/language/dependent-types) — Σ, Π,
  경로 타입이 이러한 기본 요소들과 어떻게 조합되는지 설명합니다.
- [`language/linearity`](/ko/docs/language/linearity) — `core.types.qtt`를
  소비하는 표면 문법입니다.
- [`verification/cubical-hott`](/ko/docs/verification/cubical-hott) —
  Fibrant 계층 증명 DSL입니다.
- [`language/meta/overview`](/ko/docs/language/meta/overview) — 단계적 /
  2계층 메타프로그래밍입니다.
