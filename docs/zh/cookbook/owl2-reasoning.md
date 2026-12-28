---
title: OWL 2 推理 —— 分类、一致性与包含关系
description: Verum 中的小型 Pizza 风格本体。对层次结构进行分类、检查一致性、查询包含关系——全部来自可信内核重新校验的同一份源码。
locale: "zh"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "0278f80774409dc2"
slug: "/zh/docs/cookbook/owl2-reasoning"
---

# OWL 2 推理 —— Pizza 本体端到端示例 {#owl-2-reasoning-pizza-ontology-end-to-end}

本配方展示针对一个小型具体本体的完整 OWL 2 技术栈——即 Protégé / Pellet / HermiT 用户在培训资料中熟悉的 Manchester Pizza Ontology 的 Verum 版本。整个本体可放入单个文件中，通过 `verum audit --owl2-classify` 运行生成类层次结构，并可由 `@verify(formal)` 用于下游推理。

关于底层框架，请参阅
**[验证 → OWL 2 集成](/zh/docs/verification/owl2)**；
关于完整的属性族，请参阅
**[stdlib → 理论互操作](/zh/docs/stdlib/theory-interop)**。

## 快速开始 {#quick-start}

声明带有 OWL 2 注解的领域类（`@owl2_class`、`@owl2_subclass_of`），并在 `fn main()` 中对具体实例运行领域谓词：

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

## OWL 2 属性摘要 {#owl2-attribute-summary}

| 属性 | 目标 | 含义 |
|---|---|---|
| `@owl2_class` | `type` 声明 | 在本体中声明一个 OWL 2 具名类 |
| `@owl2_subclass_of(Parent)` | `type` 声明 | 断言类包含关系（`SubClassOf(Child, Parent)`） |
| `@owl2_disjoint_with([Other, ...])` | `type` 声明 | 断言相互不相交（`DisjointClasses`） |
| `@owl2_property(domain = D, range = R, characteristic = [...])` | `fn` 声明 | 声明具有定义域、值域及代数特征（`Functional`、`InverseFunctional`、`Transitive`、`Symmetric` 等）的对象/数据属性 |
| `@owl2_has_key([...])` | `type` 声明 | 声明一条通过属性值标识实例的 OWL 2 键公理 |

## 1. 本体定义 {#1-the-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// =================================================================
// 类层次结构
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
// 不相交性（Disjointness）
// =================================================================

@owl2_class
@owl2_subclass_of(Pizza)
@owl2_disjoint_with([VegetarianPizza])
public type MeatPizza is { base: Text, toppings: List<Text> };

// =================================================================
// 属性（Properties）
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
// 标识键（Identification key）
// =================================================================

@owl2_class
@owl2_has_key(name)
public type NamedThing is { name: Text };
```

## 2. 运行分类器 {#2-run-the-classifier}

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

`Margherita` 的祖先闭包同时包含 `VegetarianPizza` *和* `CheesyPizza`，因为两者都被声明为直接父类——分类器会以确定性方式遍历传递闭包（采用 `BTreeMap` / `BTreeSet` 排序，以便在 CI 中产生稳定的 diff）。传入 `--format json` 可获取机器可读输出。

## 3. 一致性检查 {#3-consistency-check}

不相交/子类冲突或子类环会直接导致 `verum audit --owl2-classify` 失败。例如，如果某个类同时声明自己是 `VegetarianPizza` 的子类并与之不相交：

```verum
@owl2_class
@owl2_subclass_of(VegetarianPizza)
@owl2_disjoint_with([VegetarianPizza])
public type ContradictoryPizza is { base: Text, toppings: List<Text> };
```

……分类器会报告不一致并以非零状态退出：

```text
warning: 1 disjoint/subclass violation(s) — the ontology is inconsistent:
    · ContradictoryPizza disjoint from VegetarianPizza but ContradictoryPizza ⊑* VegetarianPizza

error: OWL 2 classification graph is inconsistent — 0 cycle(s), 1 disjoint/subclass violation(s).
```

同一趟图遍历也会检查传递子类链（例如 `A` 与 `C` 不相交时的 `A ⊑ B ⊑ C`）以及子类环（`A ⊑* A`）。不会生成任何运行时检查。

## 4. 包含关系查询 {#4-subsumption-query}

由于 Verum 中的 `x is Ident` 是模式匹配（因此记录类型上的非限定标识符会绑定变量，而非测试名义上的 OWL 2 类成员关系），请通过显式谓词或和类型（sum-type）变体来表达 OWL 2 类检查：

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

`@verify(formal)` 的证明消解会参考 OWL 2 框架公理（即 `subClassOf` / `disjointClasses` 的 SMT 编码）以及 Verum 的值级类型检查器。

## 5. 有限域上的 count_o {#5-counto-on-a-finite-domain}

当论域较小且显式给出时，`count_o` 会在验证期运行：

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

`count_o<I: Individual>(domain: List<I>, pred: fn(I) -> Bool) -> Int` 要求在调用点提供有限论域见证（`pizzas`）——根据 W3C §5.6，OWL 2 直接语义（Direct Semantics）采用开放世界假设（open-world），因此 Verum 不会为了进行基数推理而隐式封闭论域。如果希望缺少见证时显式以 `E_OWL2_UNBOUNDED_COUNT` 报错，请使用同一模块中的 `assert_finite_domain`。

对于无界查询，`count_o_unbounded` 会返回 `Maybe.None` 并附带 `E_OWL2_UNBOUNDED_COUNT` 诊断——*除非*外围精化类型携带显式的基数上界（例如 `{x : Int | x ≤ K ∧ x = count_o(_, P)}`），此时验证器会将其分派给 SMT 有限模型查找（Finite Model Finding），并从找到的有限模型中恢复计数结果。关于分派器契约及四种结果变体（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`），请参阅 [验证 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)。

## 6. 与 Protégé / HermiT / Pellet 的往返互操作 {#6-round-trip-with-protégé-hermit-pellet}

项目中的 `@owl2_*` 声明可以导出为 OWL 2 函数式语法（Functional-Style Syntax；默认输出路径为 `certificates/owl2-fs/export.ofn`，传入 `-o` 可指定输出文件）：

```bash
verum export --to owl2-fs -o pizza.ofn
```

生成的 `pizza.ofn` 可直接被 Protégé、HermiT、Pellet、ELK、FaCT++、Konclude——即所有支持 OWL 2 FS 的推理机消费。反向导入也是对称的（默认输出为 `<input>.vr`，也可传入 `-o`）：

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

重新导入后，可运行 `verum audit --owl2-classify`（可选 `--format json`）校验类层次结构与一致性检查是否吻合，并运行 `verum audit --framework-axioms` 枚举项目的 `@framework(owl2_fs, ...)` 依赖范围。

## 7. 交叉引用 {#7-cross-references}

- **[验证 → OWL 2 集成](/zh/docs/verification/owl2)** ——
  完整的框架公理包 + DS2HOL-1 转换。
- **[验证 → 框架公理](/zh/docs/verification/framework-axioms)** ——
  `owl2_fs` 所参与的标准库 `core/math/frameworks/` 框架公理清单。
- **[stdlib → 理论互操作](/zh/docs/stdlib/theory-interop)** ——
  `bridges/owl2_to_htt.vr` 跨框架转换。
- **[实用指南 → CLI 工具](/zh/docs/cookbook/cli-tool)** —— 将 Verum 应用包装为 CLI 二进制文件。
