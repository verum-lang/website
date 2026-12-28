---
sidebar_position: 8
title: "代数数据类型"
description: "Verum 文档：代数数据类型。"
locale: "zh"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/zh/docs/verification/adt-encoding"
---

# 代数数据类型 {#algebraic-data-types}

Verum 的验证层使用两组互补的 SMT 公理对已声明的变体类型（`type T is A | B | C;`）进行编码：**成对不相交性（pairwise disjointness）**和**穷尽性（exhaustiveness）**。两者结合，无需向求解器上下文引入专用的 ADT 数据类型，即可为 SMT 层提供关于变体类（sort）居民的完整信息——该编码完全基于未解释整型常量，从而将每条 SMT 查询保持在求解器后端能够高效处理的理论组合之中。

本页介绍该编码方式、它所支持的断言以及验证器代您发出的公理。

## 快速开始 {#quick-start}

定义一个和类型（`Shape`）和一个纯穷尽匹配函数（`shape_weight`），其构造器与投影可直接翻译为 SMT 代数数据类型：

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

## 编码契约 {#the-encoding-contract}

对于每一个模块作用域的变体声明：

```verum
public type Color is Red | Green | Blue;
```

验证器会在检查模块中的任何定理之前，发出两组事实：

### 1. 成对不相交性 {#1-pairwise-disjointness}

每对不同的构造器对应一条公理：

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* 个构造器生成 *N·(N−1)/2* 条公理。这些公理会在 `ProofSearchEngine::try_smt_discharge` 中与用户级 `requires` 以及标准库不变量一同断言到求解器中。

### 2. 穷尽性 {#2-exhaustiveness}

对于每一个定理参数 `p: Color`，假设

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

会在目标发送给求解器之前被添加到验证义务的假设集合中。结合成对不相交性，这意味着求解器确切知道：

* `p` 恰好取自所声明构造器值之一，并且
* 这些值彼此互异。

穷尽性按参数逐一发出——类型为非变体类型的参数不会收到任何额外假设。

## 可证明的内容 {#what-you-can-prove}

该编码支持在零元变体（枚举）上可表达的所有断言：

### 自反性与同一性 {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### 相异性 {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

使用了不相交性公理。

### 穷尽性 {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

使用了针对 `c` 的穷尽性假设。

### 基于否定的情况消除 {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

由穷尽性与 `requires` 共同推导得出。

### 变体上的模式匹配 {#pattern-matching-over-variants}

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

匹配翻译器将其降级为一条 `ite` 链，利用不相交性公理将构造器身份信息沿各个分支向下传播。

## 适用范围与局限 {#scope-and-limits}

**适用范围**（完全自动化）：

* 零元变体——无负载的 `type T is A | B | C;`。
* 成对相等 / 相异断言。
* 基于已声明构造器的穷尽性断言。
* 带有字面量或构造器引用判别式的 `match` 表达式。
* 上述各项的组合——`requires`/`ensures` 链、合取、析取、蕴涵。

**当前限制**（不由零元构造器编码处理）：

* 带负载参数的变体——`Maybe.Some(T)`、`Cons(T, List<T>)`。当前编码可以陈述 `Maybe.None != Maybe.Some`，因为构造器引用是不同的 SMT 符号，但它无法解构 `Maybe.Some(v)` 项并对 `v` 进行推理。
* 模构造器参数的结构相等——两个 `Cons(1, [2,3])` 项因各自成员相等而相等。
* 归纳递归原理——将 `∀c: T. P(c)` 归约为逐情况推理。

对于上述断言，请使用 `@verify(certified)` 策略或带有显式分支体（case bodies）的 `proof by induction` 证明体；底层求解器层具备原生 ADT 数据类型支持（可在 `@verify(synthesize)` 下通过 SyGuS 路径激活）。Verum 还会通过类型翻译器为 `Type::Variant` 发出真正的 SMT 数据类型——每个变体成为一个带有负载类型字段的构造器，且结构相同的变体类型会缓存为同一个类（sort）。

## 注册表如何填充 {#how-the-registry-is-populated}

在每次证明验证遍（proof-verification pass）开始时，`proof_verification::variants::ProofVariants::collect` 会遍历本地及公开挂载（mounted）的、带有 `TypeDeclBody::Variant` 主体的 `ItemKind::Type` 声明，随后由 `ProofVariants::register_theorems` 填充 `ProofSearchEngine`：

1. **本地有限零元变体**（满足 `constructors.len() > 1` 的 `FiniteVariant::from_declaration`）通过 `engine.register_local_variant(finite)` 进行注册，在每次 `try_smt_discharge` 求解器上下文中提供成对构造器不相交性与封闭穷尽性。
2. **其他变体类型**通过 `engine.register_variant_type(name, constructors)` 注册；当定理参数类型为变体时，由假设细化遍查询使用。

不存在任何标准库硬编码——同一套机制毫无区别地适用于用户自定义类型、标准库类型（`Maybe`、`Result`）以及外部语料库类型。

## 可靠性 {#soundness}

该编码在构造上就是保守的：

* 不相交性公理陈述 `T.A != T.B`——对于任何将不同语法构造器映射为不同值的解释而言这都是可靠的，而这正是语言的既定语义。
* 穷尽性公理陈述在已声明构造器上的析取——对于任何封闭变体类型而言都是可靠的。Verum 在这一层不存在开放/可扩展变体。
* 假命题必然失败：
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  （遗漏 `Color.Blue`）会正确地报告反例 `c = Color.Blue`。

假定理可靠性回归测试会验证遗漏任何已声明的构造器都会导致该证明义务被拒绝，并以缺失的变体作为反例。

## 实现指引 {#implementation-pointers}

* `proof_verification::variants` 模块（`crates/verum_compiler/src/phases/proof_verification/variants.rs`）：
  * `ProofVariants::collect(module, mounted)`——收集本地及挂载的变体声明。
  * `ProofVariants::register_theorems(engine)`——在证明搜索引擎上注册有限本地变体与变体类型。
  * `ProofVariants::register_reflection(registry)`——为精化反射注册变体类型名称。
* `proof_search` 模块：
  * `ProofSearchEngine::register_local_variant`——有限变体不相交性与穷尽性注册。
  * `ProofSearchEngine::register_variant_type`——变体注册表。
  * `try_smt_discharge`——断言位置。
* `translate` 模块：
  * 字段访问分支用于区分 `Type.Variant`（大写接收者）与记录字段访问，从而确保 `c == Color.Red` 两侧指代同一个 SMT 符号。

## 延伸阅读 {#further-reading}

* [SMT 路由](smt-routing.md) —— 求解器适配器如何分派。
* [精化反射](refinement-reflection.md) —— 求解器层面的用户函数展开。
* [证明](proofs.md) —— 策略接口与证明体形式。
