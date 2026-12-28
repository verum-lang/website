---
title: "OWL 2 추론 — 분류, 일관성, 포섭"
description: Verum으로 작성한 작은 피자 스타일 온톨로지입니다. 계층을 분류하고, 일관성을 검사하며, 포섭을 질의하는 모든 과정을 신뢰 커널이 재검사하는 동일한 소스에서 수행합니다.
locale: "ko"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/ko/docs/cookbook/owl2-reasoning"
---

# OWL 2 추론 — 피자 온톨로지 엔드투엔드 {#owl-2-reasoning-pizza-ontology-end-to-end}

이 레시피는 작은 구체적 온톨로지를 대상으로 전체 OWL 2 스택을 보여줍니다. 이는 Protégé / Pellet / HermiT 사용자가 학습 자료로 잘 알고 있는 Manchester Pizza Ontology의 Verum 버전입니다. 이 온톨로지는 한 파일에 담길 만큼 간결하며, `verum audit --owl2-classify`를 실행해 클래스 계층을 생성하고, 이후 추론을 위해 `@verify(formal)`에서 소비됩니다.

기반 프레임워크는 **[검증 → OWL 2 통합](/ko/docs/verification/owl2)**을, 전체 속성 계열은 **[stdlib → 이론 상호운용](/ko/docs/stdlib/theory-interop)**을 참고하십시오.

## 빠른 시작 {#quick-start}

OWL 2 어노테이션이 적용된 도메인 클래스(`@owl2_class`, `@owl2_subclass_of`)를 선언하고 `fn main()`에서 구체적인 인스턴스에 대해 도메인 술어를 실행합니다:

```verum
@owl2_class
type FoodItem is { name: Text };

@owl2_class
@owl2_subclass_of(FoodItem)
type PizzaItem is { base: Text, toppings: List<Text> };

@owl2_class
type ToppingItem is { name: Text };

fn has_topping(p: &PizzaItem, t: &ToppingItem) -> Bool {
    p.toppings.contains(&t.name)
}

fn main() {
    let margherita = PizzaItem {
        base: "thin",
        toppings: List.from(["tomato", "mozzarella", "basil"]),
    };
    let basil = ToppingItem { name: "basil" };
    let anchovy = ToppingItem { name: "anchovy" };
    assert(has_topping(&margherita, &basil));
    assert(!has_topping(&margherita, &anchovy));
    print(f"owl2 ok: base={margherita.base}");
}
```

## OWL 2 어트리뷰트 요약 {#owl2-attribute-summary}

| 어트리뷰트 | 대상 | 의미 |
|---|---|---|
| `@owl2_class` | `type` 선언 | 온톨로지에 OWL 2 명명 클래스를 선언합니다 |
| `@owl2_subclass_of(Parent)` | `type` 선언 | 클래스 포섭(`SubClassOf(Child, Parent)`)을 단언합니다 |
| `@owl2_disjoint_with([Other, ...])` | `type` 선언 | 상호 서로소성(`DisjointClasses`)을 단언합니다 |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | `fn` 선언 | 도메인, 치역 및 대수적 특성(`Functional`, `InverseFunctional`, `Transitive`, `Symmetric`, …)을 가진 객체/데이터 속성을 선언합니다 |
| `@owl2_has_key([...])` | `type` 선언 | 속성 값으로 인스턴스를 식별하는 OWL 2 키 공리를 선언합니다 |

## 1. 온톨로지 {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// 클래스 계층
// =================================================================

@owl2_class
public type Food is { name: Text };

@owl2_class
@owl2_subclass_of(Food)
public type Pizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type VegetarianPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(Pizza)
public type CheesyPizza is { base: Text, toppings: List<Text> };

@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_subclass_of(CheesyPizza)
public type Margherita is { base: Text, toppings: List<Text> };

// =================================================================
// 서로소성(Disjointness)
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// 속성(Properties)
// =================================================================

@owl2_property(domain = Pizza, range = Topping,
               characteristic = [InverseFunctional])
public fn has_topping(p: Pizza, t: Topping) -> Bool {
    p.toppings.contains(&t.name)
}

@owl2_class
public type Topping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
public type VegetarianTopping is { name: Text };

@owl2_class
@owl2_subclass_of(Topping)
@owl2_disjoint_with([VegetarianTopping])
public type MeatTopping is { name: Text };

// =================================================================
// 식별 키
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. 분류기 실행하기 {#2-run-the-classifier}

```bash
verum audit --owl2-classify
```

```text
OWL 2 classification hierarchy
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 10 class(es) and 1 property(ies).

  ▸ Classes (with full ancestor closure)
    · CheesyPizza  ⊑ Food, Pizza  — src/pizza.vr
    · Food  — src/pizza.vr
    · Margherita  ⊑ CheesyPizza, Food, Pizza, VegetarianPizza  — src/pizza.vr
    · MeatPizza  ⊑ Food, Pizza  — src/pizza.vr
    · MeatTopping  ⊑ Topping  — src/pizza.vr
    · NamedThing  HasKey=(name)  — src/pizza.vr
    · Pizza  ⊑ Food  — src/pizza.vr
    · Topping  — src/pizza.vr
    · VegetarianPizza  ⊑ Food, Pizza  — src/pizza.vr
    · VegetarianTopping  ⊑ Topping  — src/pizza.vr

  ▸ Properties
    · has_topping: Pizza → Topping  [InverseFunctional]  — src/pizza.vr
```

`VegetarianPizza`와 `CheesyPizza`가 모두 직접 부모로 선언되었으므로 `Margherita`의 조상 폐포(ancestor closure)에는 두 클래스가 모두 포함됩니다. 분류기는 CI 친화적인 diff를 위해 `BTreeMap` / `BTreeSet` 순서로 전이적 폐포(transitive closure)를 결정론적으로 순회합니다. 기계가 읽을 수 있는 출력을 원하면 `--format json`을 전달하십시오.

## 3. 일관성 검사 {#3-consistency-check}

서로소/하위클래스 위반이나 하위클래스 순환이 있으면 `verum audit --owl2-classify`가 즉시 실패합니다. 예를 들어 어떤 클래스가 스스로를 `VegetarianPizza`의 하위클래스이면서 동시에 서로소로 선언하면 다음과 같습니다:

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

그러면 분류기는 비일관성을 보고하고 0이 아닌 종료 코드로 종료합니다:

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

동일한 그래프 패스는 전이적 하위클래스 사슬(예: `A`가 `C`와 서로소인 상태에서 `A ⊑ B ⊑ C`)뿐만 아니라 하위클래스 순환(`A ⊑* A`)도 검사합니다. 런타임 검사는 생성되지 않습니다.

## 4. 포섭 질의 {#4-subsumption-query}

Verum에서 `x is Ident`는 패턴 매칭이므로(따라서 레코드 타입에 대한 수식 없는 식별자는 명목적 OWL 2 클래스 멤버십을 검사하는 대신 변수를 바인딩함), OWL 2 클래스 검사는 명시적 술어나 합 타입 배리언트로 표현하십시오:

```verum
pure fn has_only_veg_toppings(p: &Pizza) -> Bool {
    !p.toppings.iter().any(|t| *t == "pepperoni" || *t == "ham")
}

@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == has_only_veg_toppings(&p))
{
    has_only_veg_toppings(&p)
}
```

`@verify(formal)` 검증은 OWL 2 프레임워크 공리(`subClassOf` / `disjointClasses` SMT 인코딩)와 Verum의 값 수준 타입 검사기를 함께 참조합니다.

## 5. 유한 도메인에서의 count_o {#5-counto-on-a-finite-domain}

전체 영역이 작고 명시적일 때 `count_o`는 검증 시점에 실행됩니다:

```verum
mount core.math.frameworks.owl2_fs.count.{count_o};
mount core.math.frameworks.owl2_fs.types.{Individual};

implement Individual for Pizza {
    fn is_named(self) -> Bool { true }
}

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| has_only_veg_toppings(&p));
// → 2 (margherita + four_cheese)
```

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int`는 호출 지점에서 유한 도메인 증거(`pizzas`)를 요구합니다. W3C §5.6에 따라 OWL 2 직접 의미론(Direct Semantics)은 열린 세계(open-world)를 가정하므로, Verum은 기수 추론을 수행하기 위해 암묵적으로 전체 영역을 닫지 않습니다. 누락된 증거가 있을 때 `E_OWL2_UNBOUNDED_COUNT`로 명시적으로 실패하게 하려면 같은 모듈의 `assert_finite_domain`을 사용하십시오.

비유한 질의의 경우 `count_o_unbounded`는 진단으로 `E_OWL2_UNBOUNDED_COUNT`와 함께 `Maybe.None`을 반환합니다. *단*, 둘러싼 정제 타입에 명시적인 기수 상한(예: `{x : Int | x ≤ K ∧ x = count_o(_, P)}`)이 포함된 경우는 예외로, 이때 검증기는 SMT 유한 모델 탐색(Finite Model Finding)으로 디스패치하여 발견된 유한 모델에서 개수를 복구합니다. 디스패처 계약과 네 가지 결과 배리언트(`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`)에 대해서는 [검증 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)를 참고하십시오.

## 6. Protégé / HermiT / Pellet과의 왕복 변환 {#6-round-trip-with-protégé-hermit-pellet}

프로젝트의 `@owl2_*` 선언은 OWL 2 Functional-Style Syntax로 내보낼 수 있습니다(기본 출력 경로는 `certificates/owl2-fs/export.ofn`이며, `-o`로 파일 경로를 지정할 수 있습니다):

```bash
verum export --to owl2-fs -o pizza.ofn
```

생성된 `pizza.ofn`은 Protégé, HermiT, Pellet, ELK, FaCT++, Konclude 등 OWL 2 FS를 지원하는 모든 추론기에서 사용할 수 있습니다. 다시 가져오는 과정도 대칭적입니다(기본값 `<input>.vr`, 또는 `-o` 지정):

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

다시 가져온 뒤 `verum audit --owl2-classify`(필요시 `--format json` 옵션 포함)를 실행해 분류 계층과 일관성 검사가 일치하는지 확인하고, `verum audit --framework-axioms`를 실행해 프로젝트의 `@framework(owl2_fs, ...)` 의존성 범위를 열거하십시오.

## 7. 상호 참조 {#7-cross-references}

- **[검증 → OWL 2 통합](/ko/docs/verification/owl2)** — 전체 프레임워크 공리 패키지 및 DS2HOL-1 변환.
- **[검증 → 프레임워크 공리](/ko/docs/verification/framework-axioms)** — `owl2_fs`가 속한 `core/math/frameworks/` 아래의 표준 라이브러리 프레임워크 공리 목록.
- **[stdlib → 이론 상호운용](/ko/docs/stdlib/theory-interop)** — `bridges/owl2_to_htt.vr` 프레임워크 간 변환.
- **[쿡북 → CLI 도구](/ko/docs/cookbook/cli-tool)** — Verum 앱을 CLI 바이너리로 패키징하기.
