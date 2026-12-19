---
title: OWL 2 推理 —— 分类、一致性与包含关系
description: Verum 中的小型 Pizza 风格本体。对层次结构进行分类、检查一致性、查询包含关系——全部来自可信内核重新校验的同一份源码。
locale: "zh"
canonicalId: "cookbook/owl2-reasoning"
canonicalSha256: "257f3de6b609f8f5"
slug: "/zh/docs/cookbook/owl2-reasoning"
---

# OWL 2 推理 —— Pizza 本体端到端示例 {#owl-2-reasoning-pizza-ontology-end-to-end}

本配方展示针对一个小型具体本体的完整 OWL 2 技术栈——即 Protégé / Pellet / HermiT 用户在培训资料中熟悉的 Manchester Pizza Ontology 的 Verum 版本。整个本体可放入单个文件中，通过 `verum audit --owl2-classify` 运行生成类层次结构，并可由 `@verify(formal)` 用于下游推理。

关于底层框架，请参阅
**[验证 → OWL 2 集成](/zh/docs/verification/owl2)**；
关于完整的属性族，请参阅
**[stdlib → 理论互操作](/zh/docs/stdlib/theory-interop)**。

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
public fn has_topping(p: Pizza, t: Topping) -> Bool { ... }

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
$ verum audit --owl2-classify
        --> Computing OWL 2 classification hierarchy

  ▸ Classes (with full ancestor closure)
    · Food
    · Pizza            ⊑ Food
    · VegetarianPizza  ⊑ Pizza, Food
    · CheesyPizza      ⊑ Pizza, Food
    · Margherita       ⊑ VegetarianPizza, CheesyPizza, Pizza, Food
    · MeatPizza        ⊑ Pizza, Food
    · Topping
    · VegetarianTopping ⊑ Topping
    · MeatTopping      ⊑ Topping
    · NamedThing       (key: [name])

  ▸ Disjointness pairs
    · MeatPizza        ⊥ VegetarianPizza
    · MeatTopping      ⊥ VegetarianTopping

  ▸ Object properties
    · has_topping  Pizza → Topping  [InverseFunctional]

  10 classes  ·  1 property  ·  2 disjointness pairs
  graph audit: load-bearing
```

`Margherita` 的祖先闭包同时包含 `VegetarianPizza` *和* `CheesyPizza`，因为两者都被声明为直接父类——分类器会以确定性方式遍历传递闭包（采用 BTreeSet 排序，以便在 CI 中产生稳定的 diff）。

## 3. 一致性检查 {#3-consistency-check}

一致性违背会在编译期暴露出来。如果我们添加：

```verum
@owl2_class
@owl2_subclass_of(MeatPizza)
@owl2_subclass_of(VegetarianPizza)
public type Paradox is { ... };
```

……审计器会报告：

```text
error[ATS-V-AP-023]: framework-axiom collision
  --> Paradox.vr:1
   |
   | Paradox is declared as subclass of both MeatPizza and
   | VegetarianPizza, which are explicitly Disjoint.
   | The class extension would be empty under any model that
   | satisfies the disjointness assertion, contradicting the
   | implicit non-emptiness of any declared class.
   |
help: drop one of the parent declarations or remove the
      DisjointClasses assertion if both pizza kinds are
      meant to overlap.
```

该违背由 [`AP-023 FoundationForgery`](/zh/docs/architecture-types/anti-patterns/articulation#ap-023) 捕获；不会生成任何运行时检查。

## 4. 包含关系查询 {#4-subsumption-query}

```verum
@verify(formal)
public fn is_vegetarian(p: Pizza) -> Bool
    where ensures (result == true => p is VegetarianPizza)
{
    p is VegetarianPizza
}
```

`@verify(formal)` 的证明消解会参考 OWL 2 框架公理（即 `subClassOf` / `disjointClasses` 的 SMT 编码）以及 Verum 的值级类型检查器。后置条件 `result == true => p is VegetarianPizza` 会被 SMT 层通过，因为 `VegetarianPizza ⊏ Pizza` 位于框架公理包中——该证明只是两行类层次结构查找。

## 5. 有限域上的 count_o {#5-counto-on-a-finite-domain}

当论域较小且显式给出时，`count_o` 会在验证期运行：

```verum
mount core.math.frameworks.owl2_fs.count;

let pizzas: List<Pizza> = [margherita, four_cheese, pepperoni];

let veg_count: Int = count_o(pizzas, |p| p is VegetarianPizza);
// → 2 (margherita + four_cheese)
```

见证列表（`pizzas`）必须在调用点提供——根据 W3C §5.6，OWL 2 直接语义（Direct Semantics）采用开放世界假设（open-world），因此 Verum 不会为了进行基数推理而隐式封闭论域。

对于无界查询，`count_o_unbounded` 会返回 `Maybe.None` 并附带 `E_OWL2_UNBOUNDED_COUNT` 诊断——*除非*外围精化类型携带显式的基数上界（例如 `{x : Int | x ≤ K ∧ x = count_o(_, P)}`），此时验证器会将其分派给 SMT 有限模型查找（Finite Model Finding），并从找到的有限模型中恢复计数结果。关于分派器契约及四种结果变体（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`），请参阅 [验证 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)。

## 6. 与 Protégé / HermiT / Pellet 的往返互操作 {#6-round-trip-with-protégé-hermit-pellet}

同一份源码可以导出为 OWL 2 函数式语法（Functional-Style Syntax）：

```bash
$ verum export --to owl2-fs pizza.vr
exported → pizza.ofn
```

生成的 `pizza.ofn` 可直接被 Protégé、HermiT、Pellet、ELK、FaCT++、Konclude——即所有支持 OWL 2 FS 的推理机消费。反向导入也是对称的：

```bash
$ verum import --from owl2-fs pizza.ofn
imported → pizza.vr
```

往返一致性（round-trip identity）会在审计阶段通过 `verum audit --round-trip --by-lineage owl2_fs` 进行验证。忠实的往返转换是跨工具推理结果一致的健全性前提；审计记录会按本体保存对应的判定结果。

## 7. 交叉引用 {#7-cross-references}

- **[验证 → OWL 2 集成](/zh/docs/verification/owl2)** ——
  完整的框架公理包 + DS2HOL-1 转换。
- **[验证 → 框架公理](/zh/docs/verification/framework-axioms)** ——
  `owl2_fs` 所参与的 11 个公理包 / 71 条公理清单。
- **[stdlib → 理论互操作](/zh/docs/stdlib/theory-interop)** ——
  `bridges/owl2_to_htt.vr` 跨框架转换。
- **[ATS-V → AP-023 FoundationForgery](/zh/docs/architecture-types/anti-patterns/articulation#ap-023)** ——
  本配方演示的一致性违背。
- **[实用指南 → CLI 工具](/zh/docs/cookbook/cli-tool)** —— 将 Verum 应用包装为 CLI 二进制文件。
