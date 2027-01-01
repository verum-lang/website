---
sidebar_position: 13
title: "regions — Tofte-Talpin 区域演算"
description: "用于对 Tofte-Talpin 区域、生命周期环境和区域集合进行建模的代数数据类型与逃逸检查函数。"
status: partial
status_detail: "Ring 5 (domain)。core-tests/security/regions 在解释器下通过；运行时分代 Arena 位于 core.mem.arena，原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/zh/docs/stdlib/security/regions"
---

# `core.security.regions` — 区域演算 {#core-security-regions-region-calculus}

**Ring 5（`domain`）— 代数化的 Tofte-Talpin 区域演算模型**

## 这个模块到底是什么？ {#what-is-this-module-really}

本模块**不是**一个运行时区域分配器，也**不是**一个自动执行的编译器遍（pass）。它是一个独立的**代数工具包**，由普通的 Verum 数据类型和纯函数组成，使您能够以编程方式对 Tofte-Talpin 生命周期、区域集合、生命周期环境以及逃逸可靠性检查进行*建模*。

实际的运行时指针碰撞分配器位于 **[`core.mem.arena`](/zh/docs/stdlib/mem)**（`GenerationalArena`）中，而 Weft 的每请求 Arena 池位于 [`core.net.weft.arena_pool`](/zh/docs/stdlib/net/weft/overview)（`ArenaPool`）中。`core.security.regions` 是与之相伴的代数模型 —— 适用于需要将区域集合作为显式值进行推理的分析器、测试、DSL 和自定义验证工具。

### 两个同样被称为“区域 (regions)”的事物 {#two-things-that-both-get-called-regions}

| 概念 | 位置 | 它是什么 |
|---|---|---|
| **运行时分代 Arena** | `core.mem.arena.GenerationalArena`、`core.net.weft.arena_pool.ArenaPool` | 借助代际递增实现 O(1) 批量失效的活跃指针碰撞分配器。在运行时使用。 |
| **区域演算模型** | `core.security.regions`（本模块） | 作为普通运行时数据类型的 Tofte-Talpin 代数：`Lifetime`、`LifetimeSet`、`LifetimeEnv`、`LifetimeType`、`EscapeVerdict` 和 `check_no_escape`。 |

如果您正在编写普通的应用程序代码并希望使用 Arena 分配的作用域，请使用 [`core.mem.arena`](/zh/docs/stdlib/mem) 或 [Weft 的 `arena_pool`](/zh/docs/stdlib/net/weft/overview) 中的运行时分配器。

如果您正在构建需要对区域类型化值进行建模并显式检查逃逸条件的静态分析器、DSL 或测试框架，本模块提供了所需的数据结构。

## 快速开始 {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // 调用方环境初始包含区域 ρ 和 σ，随后进入内层区域 τ。
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // 复合值同时依赖于 ρ 和 τ。
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // 在 inner_env 内安全（τ 仍存活），但作为返回到 outer_env 的值会被拒绝。
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Tofte-Talpin 演算 —— 30 秒速览 {#tofte-talpin-calculus-30-second-refresher}

在区域演算中，每次分配都会标记一个*区域（region）*名称，且引用绝不会比拥有其目标的区域存活得更久。该经典演算最初由 Tofte & Talpin（1997）为 ML 提出，围绕三个核心概念展开：

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // 区域 ρ 在此处被释放
```

1. **生命周期（Lifetimes）** —— 区域的符号名称（`ρ`、`σ`、…）。
2. **区域集合（Region sets）** —— 类型所依赖的区域集合。
3. **逃逸检查（Escape check）** —— 当且仅当调用方的环境包含区域 `ρ` 时，类型依赖于 `ρ` 的返回值才有效。

`core.security.regions` 将这些概念逐一表示为普通的 Verum 类型。Verum 本身**不**暴露 `letregion` 语法或由编译器强制执行的 `@lifetime` 区域遍；对 `check_no_escape` 的调用是由您的分析代码发起的显式库调用。

---

## API {#api}

全部四个记录类型（`Lifetime`、`LifetimeSet`、`LifetimeEnv` 和 `LifetimeType`）以及 `EscapeVerdict.Escape` 均将其字段公开为 `public`，同时下方还提供构造器与集合操作辅助函数。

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
public type Lifetime is { public name: Text };

/// 根据名称构造一个生命周期。
public fn region(name: Text) -> Lifetime;

/// 由 List<Lifetime> 支持的区域集合。
/// `region_set_union` 和 `region_env_push` 保留插入顺序并按名称去重。
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### 生命周期环境 —— “当前作用域中有哪些区域” {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// 将一个新区域压入作用域 —— 对进入区域作用域进行建模。
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### 生命周期类型化的值 {#lifetime-typed-values}

```verum
/// 与其所依赖的区域集合配对的类型。
/// `payload` 是可打印的表示形式（"List<Int>"、"Tree"），
/// 保持为 Text 以使模型与被分析的具体类型系统无关。
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### 逃逸检查 —— 可靠性门控 {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// 当且仅当类型所依赖的每个区域都在调用方的环境中时返回 Ok。
/// Escape 会报告违规的区域以及会将其带出作用域的类型。
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

将 `region_env_push` 与 `region_set_union` 结合使用（如[快速开始](#quick-start)所示），可以对进入和离开嵌套作用域进行建模，或者将积类型的区域集合计算为其各分量区域集合的并集。

---

## 我何时应直接使用它？ {#when-do-i-use-this-directly}

应用程序代码极少直接调用 `core.security.regions`。合理的直接使用场景包括：

- **编写分析或验证工具**以对区域逃逸进行建模 —— 计算 `LifetimeType` 值并查询 `check_no_escape`。
- **实现 DSL**，在用户空间追踪抽象的区域作用域。
- **教学或形式化方法工作** —— 在 Verum 中试验 Tofte-Talpin 逃逸谓词。

对于日常由 Arena 支持的作用域分配，请使用 [`core.mem.arena`](/zh/docs/stdlib/mem)（`GenerationalArena`）或 [`core.net.weft.arena_pool`](/zh/docs/stdlib/net/weft/overview)（`ArenaPool`）。

---

## 与 CBGR 和内存 Arena 的关系 {#relationship-to-cbgr-and-memory-arenas}

Verum 实际运行的内存安全规范是 CBGR 的三层引用模型加上运行时分代 Arena —— 独立于本代数模块：

| 机制 | 每次解引用开销 | 保障 |
|---|---|---|
| 默认 [CBGR](/zh/docs/language/cbgr)（`&T`） | < 15 ns 设计预算（通常为 1–2 ns） | 跨任意生命周期的运行时代际与纪元安全 |
| 提升后的 `&checked T` | 0 ns | 由逃逸分析在编译期证明的非逃逸安全 |
| 原始 `&unsafe T` | 0 ns | 调用方承诺安全；显式逃生舱口 |
| `core.mem.arena.GenerationalArena` | O(1) 批量重置 | 运行时带代际检查的指针碰撞 Arena |
| `core.security.regions`（本模块） | 显式调用 | 库级 Tofte-Talpin 数据模型；不由编译器隐式强制执行 |

诸如 `'a` 之类的生命周期标记可在函数签名中通过解析以服务于可读性或代码迁移，但会被编译器丢弃，并不会触发区域检查。请勿单靠生命周期语法或 `core.security.regions` 类型来防止悬垂引用 —— 应依赖 `&T`、`&checked T` 与分代 Arena。

---

## 安全视角 —— 为什么区域位于 `core.security` 中 {#security-angle-why-regions-live-in-core-security}

作用域化 Arena 与逃逸推理旨在应对一类反复出现的内存重用泄漏问题：

1. **作用域局部清理。** 重置每请求的 `GenerationalArena` 会推进其代际，从而使过期的句柄在代际检查时失败，而不会读取到其他请求的内存。
2. **显式逃逸建模。** 构建于 `core.security.regions` 之上的工具可以在允许某条数据流通过之前，检查标记为请求作用域区域的值是否会跨越进入更长生命周期的环境。
3. **清晰的关注点分离。** 运行时 Arena 负责分配与失效；`core.security.regions` 则与 [`core.security.labels`](/zh/docs/stdlib/security/labels) 并列提供抽象的逃逸谓词。

---

## 文件布局 {#file-layout}

| 文件 | 职责 |
|---|---|
| `core/security/regions.vr` | Tofte-Talpin 代数模型（`Lifetime`、`LifetimeSet`、`LifetimeEnv`、`LifetimeType`、`EscapeVerdict`、`check_no_escape`） |

## 相关模块 {#related-modules}

- [`core.mem.arena`](/zh/docs/stdlib/mem) —— 运行时指针碰撞分配器（`GenerationalArena`）。
- [`core.net.weft.arena_pool`](/zh/docs/stdlib/net/weft/overview) —— 构建于 `GenerationalArena` 之上的每请求 Arena 池。
- [`labels`](/zh/docs/stdlib/security/labels) —— 运行时分类标签与显式流比较，独立于内存区域。
- [`language/cbgr`](/zh/docs/language/cbgr) —— 三层引用安全模型。

## 参考文献 {#references}

- Tofte & Talpin, "Region-based memory management" (1997) —— 原始论文。
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based memory management in Cyclone" (2002) —— Cyclone 的区域系统。
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on region-based memory management" (2004)。
