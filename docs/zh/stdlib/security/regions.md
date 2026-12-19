---
sidebar_position: 13
title: "regions — Tofte-Talpin 区域演算"
description: "Verum 区域演算分析面向用户的接口 —— 对区域类型化的值、生命周期环境和逃逸检查进行建模与推理。"
locale: "zh"
canonicalId: "stdlib/security/regions"
canonicalSha256: "0bb3e12e80012899"
slug: "/zh/docs/stdlib/security/regions"
---

# `core.security.regions` — 区域演算 {#core-security-regions-region-calculus}

## 这个模块到底是什么？ {#what-is-this-module-really}

本模块**不是**一个运行时区域分配器。它是 **Verum 区域演算分析面向用户的接口** —— 一个小巧的类型与函数工具包，让您能够对编译器在底层使用的生命周期、区域集合以及逃逸可靠性门控进行*建模*。

实际的运行时分配器（指针碰撞分配器、分代 Arena）位于 **[`core.mem.arena`](/zh/docs/stdlib/mem)** 中，而 Weft 的每请求 Arena 池位于 [`core.net.weft.arena_pool`](/zh/docs/stdlib/net/weft/overview)。本文件是与它们并行的区域理论形式化表达 —— 以便分析器、测试和自定义验证遍（pass）能够以编程方式探讨区域。

### 两个同样被称为“区域 (regions)”的事物 {#two-things-that-both-get-called-regions}

| 概念 | 位置 | 它是什么 |
|---|---|---|
| **区域类型化的 Arena** | `core.mem.arena.GenerationalArena`、`core.net.weft.arena_pool` | 具有 O(1) 批量失效能力的活跃指针碰撞分配器。在运行时使用。 |
| **区域演算** | `core.security.regions`（本文件） | Tofte-Talpin 代数：`Lifetime`、`LifetimeSet`、`LifetimeEnv`、逃逸检查。由类型系统、验证遍和元编程使用。 |

如果您正在编写普通的应用程序代码并希望使用 Arena 分配的作用域，您需要的是前者 —— 请阅读 [`mem`](/zh/docs/stdlib/mem) 和 [Weft arena_pool](/zh/docs/stdlib/net/weft/overview) 文档。

如果您正在构建需要推理区域类型化值的编译器扩展、静态分析器或验证遍，本模块就是您的工具箱。

## Tofte-Talpin 演算 —— 30 秒速览 {#tofte-talpin-calculus-30-second-refresher}

区域演算为每次分配赋予一个*名称* —— 即区域（region）—— 并确保引用绝不会比其所属区域存活得更久。该理论最初由 Tofte & Talpin（1997）为 ML 提出，它是 Verum 生命周期追踪背后的理论基础。

```
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...使用 x...
end   // 区域 ρ 在此处被释放
```

类型系统需要三个概念：

1. **生命周期（Lifetimes）** —— 区域的符号名称（`ρ`、`σ`、…）。
2. **区域集合（Region sets）** —— 类型所依赖的区域集合。
3. **逃逸检查（Escape check）** —— 返回带有区域 `ρ` 的值的函数，必须由作用域包含 `ρ` 的调用方调用。

本模块将这些概念分别作为 Verum 数据类型提供给您。

---

## API {#api}

### 生命周期与区域集合 {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// 抽象区域 —— 一个具名生命周期。
public type Lifetime is { name: Text };

/// 根据名称构造一个生命周期。
public fn region(name: Text) -> Lifetime;

/// 区域集合 —— 确定性排序使哈希和比较具有可预测性。
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### 生命周期环境 —— “当前作用域中有哪些区域” {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// 将一个新区域压入作用域 —— 对进入 `letregion` 进行建模。
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### 生命周期类型化的值 {#lifetime-typed-values}

```verum
/// 与其所依赖的区域集合配对的类型。
/// `payload` 是可打印的表示形式（"List<Int>"、"Tree"），
/// 保持为 Text 是因为本模块与正在被分析的具体类型系统无关。
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### 逃逸检查 —— 可靠性门控 {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// 当且仅当类型所依赖的每个区域都在调用方的环境中时返回 Ok。
/// Escape 会报告违规的区域以及会将其带出作用域的类型。
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## 快速示例 —— 对 `letregion` 逃逸检查进行建模 {#quick-example-modelling-a-letregion-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

// 调用方的环境包含区域 ρ 和 σ。
let env = region_env([
    region("ρ".into()),
    region("σ".into()),
]);

// 正在返回的值依赖于区域 τ —— 它不在调用方的环境中。
let returned = region_type(
    "List<Int>".into(),
    region_set([region("τ".into())]),
);

match check_no_escape(returned, env) {
    EscapeVerdict.Ok =>
        print("safe: no escape"),
    EscapeVerdict.Escape { region: r, returned_type: t } =>
        print(f"ERROR: {t} would carry region {r.name} out of scope"),
}
// → ERROR: List<Int> would carry region τ out of scope
```

将 `region_env_push` 与 `region_set_union` 结合使用，可以对进入和离开 `letregion` 作用域、积类型的区域集合（各分量区域的并集）等进行建模。

---

## 我何时应直接使用它？ {#when-do-i-use-this-directly}

**极少。** 应用程序代码不会直接接触此模块 —— 您是通过语言级的 `letregion` / `@lifetime` 构造来使用区域的，编译器会在底层调用 `check_no_escape`。

合理的直接使用场景包括：

- **编写推理区域逃逸的验证遍** —— 您的验证遍计算 `LifetimeType` 并询问 `check_no_escape`。
- **实现将区域追踪嵌入自定义类型构造器的 DSL**。
- **学术研究** —— 在 Verum 中复现 Tofte-Talpin 可靠性证明。

对于日常由 Arena 支持的作用域分配，请使用 [`core.mem.arena`](/zh/docs/stdlib/mem)（实际的指针碰撞分配器）或 [`core.net.weft.arena_pool`](/zh/docs/stdlib/net/weft/overview)（每请求 Arena 池）。

---

## 与 CBGR 和 `@lifetime` 的关系 {#relationship-to-cbgr-and-lifetime}

Verum 拥有三种互补的内存规范：

| 规范 | 每次解引用开销 | 保障 |
|---|---|---|
| 默认 [CBGR（基于能力与代际的引用）](/zh/docs/language/cbgr) | 1.2–1.7 ns（≤ 15 ns 设计目标） | 代际引用安全；处理异构生命周期 |
| `@lifetime('r)` + 区域（本演算） | 0 ns | 编译期非逃逸保证；同构生命周期 |
| 原始 `&unsafe T` | 0 ns | 调用方承诺安全；逃生舱口 |

运行时永远看不到区域 —— 代码生成在逃逸检查运行完毕后会擦除该演算。只要您的数据生命周期适合单一作用域，区域就能为您提供**兼具**编译期安全性的原生指针性能。

在实践中，Weft 的每请求路径使用区域；长生命周期的业务对象使用 CBGR。两者可以互操作。

---

## 安全视角 —— 为什么区域位于 `core.security` 中 {#security-angle-why-regions-live-in-core-security}

该演算支撑了敏感数据不会*通过内存重用*发生泄漏的编译期保证：

1. **作用域局部清理。** Weft 的请求 Arena 在请求完成时重置；区域演算证明没有任何指向该 Arena 的引用能够存活到请求之外。
2. **隔离性。** 区域类型化的引用在*类型层面不可转移* —— 处理程序无法将 `&'req Token` 传递给后台任务。
3. **可审计性。** 函数签名中的每一个区域类型化参数，都是关于该函数遵守何种内存边界的编译期契约。

可以将区域演算视为“请求作用域的类型化体现” —— 运行时 Arena *实现*作用域，而演算*描述*它们。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin 演算接口 |

## 相关模块 {#related-modules}

- [`core.mem.arena`](/zh/docs/stdlib/mem) —— 在内存中实现区域的运行时指针碰撞分配器。
- [`core.net.weft.arena_pool`](/zh/docs/stdlib/net/weft/overview) —— 构建于 `GenerationalArena` 之上的每请求 Arena 池。
- [`labels`](/zh/docs/stdlib/security/labels) —— 运行时分类标签与显式流比较，独立于内存区域。
- [`language/cbgr`](/zh/docs/language/cbgr) —— 区域所补充的默认内存模型。

## 参考文献 {#references}

- Tofte & Talpin, "Region-based memory management" (1997) —— 原始论文。
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) —— 深刻影响了 Verum 设计的 Cyclone 区域系统。
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004) —— 30 年经验回顾。
