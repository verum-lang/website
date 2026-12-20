---
sidebar_position: 9
title: 模式
description: "Verum 文档：模式。"
locale: "zh"
canonicalId: "language/patterns"
canonicalSha256: "f7fd6bc2353aa29c"
slug: "/zh/docs/language/patterns"
---

# 模式 {#patterns}

模式出现在 `match` 分支、`let` 绑定、函数参数、`if let`、`while let` 以及 `for` 中。

## 简单模式 {#simple-patterns}

| 模式 | 匹配目标 |
|------|----------|
| `42`、`"str"`、`true`、`'c'` | 精确字面量 |
| `x`、`name` | 绑定该值 |
| `_` | 任意值，不绑定 |
| `..` | 其余部分（用于元组 / 数组 / 记录） |
| `mut x` | 绑定并标记为可变 |
| `ref x` | 不可变借用所匹配的值 |
| `ref mut x` | 可变借用所匹配的值 |

## 借用变体载荷 {#borrowing-variant-payloads}

根据你需要检视还是修改原始值来选择 match 的输入。对 `&value` 进行匹配会不可变地借用其载荷；对 `&mut value` 进行匹配会可变地借用它们。在可变的载荷绑定上调用方法会更新原始载荷，包括当该变体作为记录字段存在时。

载荷引用也可以作为 `match` 的结果返回。它在模式作用域结束后仍会继续借用其来源：在该引用仍然存活期间，原变体不能被替换。每个能够到达后续延续路径的分支都会贡献其可能的来源；从函数返回的分支不会在那里贡献结果。返回对局部存储的引用并不会延长该存储的生命周期。

部分借用会被保守地保留至其外围块结束。当后续代码需要在检视原值后对其进行修改时，请使用一个返回拥有所有权结果的块。

```verum
fn main() {
    let mut description: Maybe<Text> = Maybe.Some("A cog");
    match &mut description {
        Maybe.Some(text) => text.push_str(&" for image processing"),
        Maybe.None => {},
    }
    match description {
        Maybe.Some(text) => assert_eq(text, "A cog for image processing"),
        Maybe.None => panic("expected a description"),
    }
}
```

显式的 `ref mut` 模式会借用单个载荷字段。这同时适用于元组变体与具名字段变体。通过该引用赋值时使用 `*binding = value`：

```verum
type Counter is Value { amount: Int, untouched: Int } | Empty;

fn main() {
    let mut counter = Counter.Value { amount: 1, untouched: 7 };
    match counter {
        Counter.Value { amount: ref mut value, .. } => { *value = *value + 2; },
        Counter.Empty => {},
    }
    match counter {
        Counter.Value { amount, untouched } => {
            assert_eq(amount, 3);
            assert_eq(untouched, 7);
        },
        Counter.Empty => panic("expected a counter"),
    }
}
```

`mut binding` 使局部绑定可重新赋值；它并不请求对原始字段的可变借用。当修改必须触及原始值时，请使用 `ref mut` 或可变的 match 输入。不可变借用不允许修改。以上示例均可通过解释器执行。

## 元组与数组 {#tuples-and-arrays}

```verum
match point {
    (0, 0)       => "origin",
    (0, _)       => "on y-axis",
    (_, 0)       => "on x-axis",
    (x, y) if x == y => "diagonal",
    _            => "elsewhere",
}

match items {
    []             => "empty",
    [only]         => f"one: {only}",
    [first, ..]    => f"first is {first}",
    [first, .., last] => f"{first}..{last}",
}
```

## 记录 {#records}

```verum
match user {
    User { age: 0..18, .. }           => "minor",
    User { email, age: 18..=120, .. } => f"adult: {email}",
    User { .. }                       => "other",
}

// 同样支持字段简写形式
let User { id, email, .. } = user;
```

## 变体 {#variants}

```verum
match shape {
    Shape.Circle   { radius }       => 3.14 * radius * radius,
    Shape.Square   { side }         => side * side,
    Shape.Triangle (a, b, c)        => heron(a, b, c),
}
```

## 范围 {#ranges}

```verum
match code {
    0..100     => "low",
    100..=999  => "mid",
    _          => "high",
}
```

`..` 为左闭右开（不含右端点）；`..=` 为闭区间（包含右端点）。

## 或模式 {#or-patterns}

```verum
match event {
    Key.Up | Key.W     => move_up(),
    Key.Down | Key.S   => move_down(),
    Key.Q | Key.Escape => quit(),
    _ => (),
}
```

## 与模式 {#and-patterns}

`&` 要求每一个组成模式都必须匹配。添加绑定并不会消除另一个组成模式上的限制：

```verum
fn small_positive(value: Int) -> Int {
    match value {
        (n & 1..100) => n,
        _ => 0,
    }
}
```

## 守卫 {#guards}

守卫是在其模式匹配成功后才求值的布尔条件：

```verum
fn sign(value: Int) -> Int {
    match value {
        n if n < 0 => -1,
        0 => 0,
        _ => 1,
    }
}
```

带条件的分支并不提供无条件覆盖。常规源码检查器不会自动证明任意守卫表达式：即使是数学上互补的条件，除非其覆盖性已由受支持的证明路径独立确立，否则仍需要一个无条件覆盖分支。

## 覆盖检查 {#coverage-checking}

编译器会在显式标注与类型推断的表达式中检查布尔型、和类型、`Int` 与 `Float` 的覆盖情况。`Int` 范围会在完整的有符号 64 位整数域上检查，并精确区分包含与不包含端点的边界。例如，下面的划分不需要通配分支：

```verum
fn side(value: Int) -> Int {
    match value {
        ..0 => -1,
        0.. => 1,
    }
}
```

整数精化可以收窄必须覆盖的值域。源码检查器能够识别所声明主语与整数字面量之间通过 `&&`、`||` 和 `!` 组合而成的比较（包括嵌套精化）：

```verum
fn bounded(value: Int{it >= 0 && it <= 100}) -> Int {
    match value {
        0..=100 => value + 1,
    }
}
```

不受支持的谓词既不会确立更窄的值域，也不足以作为反例的依据。例如，当覆盖检查器无法确立取模约束的可容许值集合时，该约束仍需要无条件覆盖。仅检查某一段范围中的少数几个值，永远无法确立对整个范围的覆盖。

`Float` 字面量模式采用 IEEE 相等性。请包含一个兜底分支：`NaN` 不等于任何浮点数字面量。或模式会合并覆盖范围；与模式会取覆盖范围的交集。

已确立的缺失情况会产生 `E0601`。当带条件分支阻碍了覆盖性的确立时，诊断信息会说明**覆盖性尚未确立（coverage is not established）**；它不会将未获证明的候选值当作反例呈现。Verum Studio 与 LSP 均保留这一区分。

覆盖分析对于所有复合模式并非完全完备。当部分嵌套记录、数组、类型测试和视图模式无法确立覆盖性时，会产生 `W0601`。该警告并不保证匹配是全覆盖的。如果在运行时没有任何分支匹配，解释器会报告非穷尽匹配错误，而不会无条件执行最后一个分支。

## 类型测试 {#type-tests}

```verum
match value {
    x is Int   => process_int(x),
    x is Text  => process_text(x),
    _          => reject(),
}
```

`x is T` 是一个匹配编译期类型 `T` 的值并收窄该绑定的模式。它也可以作为布尔谓词表达式使用：

```verum
if value is Maybe.Some(x) && x > 0 { ... }
```

## 引用模式 {#reference-patterns}

```verum
match &pair {
    &(a, b)      => ...,     // 先解引用，再解构
    &(ref a, _)  => ...,     // 将 `a` 保留为引用
}
```


## 主动模式 {#active-patterns}

主动模式是具名的、用户自定义的模式匹配器。它们有两种形式：

### 全匹配（返回布尔值） {#total-boolean-return}

```verum
fn is_even(n: Int) -> Bool { n % 2 == 0 }
pattern Even(n: Int) -> Bool = is_even(n);

match n {
    Even()  => "even",
    _       => "odd",
}
```

### 部分匹配（返回 `Maybe` — 提取一个值） {#partial-maybe-return-extracts-a-value}

```verum
fn parse_int(s: Text) -> Maybe<Int> { ... }
pattern ParseInt(n: Int)(s: Text) = parse_int(s);

match input {
    ParseInt(n) => f"got {n}",
    _           => "not a number",
}
```

## 其余部分 {#rest}

`..` 用于跳过字段或元素：

```verum
let Point { x, .. } = p;              // 忽略其他字段
let [first, .., last] = xs;           // 取首尾元素，忽略中间部分
match tuple { (a, _, _, d) => ..., }  // 基于位置（用于元组）
```

## 穷尽性 {#exhaustiveness}

默认情况下，`match` 是穷尽的——这是其设计意图。**本节的示例记录已被移除而非直接修改，因为该断言背后的实际表现目前仍是一个开放问题，今天已通过两种独立方式得以确认：**对一个 5 变体的和类型执行 `match` 时省略其中一个变体的分支且不写通配符，分别使用 `verum check` 与 `verum verify` 检查，均在无任何诊断信息的情况下干净通过编译与验证——两个入口均未报出缺失分支错误。在该问题解决之前，请勿依赖本页关于“省略分支会被捕获”的具体断言。

### 穷尽性如何判定 {#how-exhaustiveness-is-decided}

每个分支成为覆盖矩阵中的一行；每一列对应被匹配对象（scrutinee）的一个组成部分。算法回答两个问题：

1. **每个值是否都可达？** — 对于被匹配类型的每一个构造器，检查是否存在某一行将其覆盖。缺失的构造器产生 `E0601`。
2. **每个分支是否都有用？** — 较后的行仅当其能匹配到前面各行都未能匹配的值时才算*有用*。冗余的行产生 `W0602 unreachable pattern`。

各类模式的覆盖处理方式：

| 模式种类 | 处理方式 |
|----------|----------|
| 通配符 / 标识符 | 覆盖所有情况（终止分析） |
| 字面量 | 仅覆盖单个值 |
| 变体 / 记录 / 元组 | 递归处理：乘积或和类型分解 |
| 范围 | 区间算术——检测空隙与重叠 |
| 或（Or） | 备选项的并集 |
| 与（And） | 保守交集（比任一单独模式更严格） |
| 守卫（Guard） | **保守处理**——视为*可能失败* |
| 主动模式（`Bool`） | 保守处理，类似守卫 |
| 主动模式（`Maybe<T>`） | 构造器匹配，类似 `Some/None` |
| 主动模式（返回变体） | 对返回变体执行完整穷尽性检查 |
| 类型测试（`x is T`） | 覆盖被测试类型的各个变体 |
| 流（Stream） | 空 / 单元素 / 两元素及以上情况 |

### 守卫默认从不证明穷尽性 {#guards-never-prove-exhaustiveness-by-default}

由于守卫可能求值为 false，所有分支都带有守卫的 match **不是**穷尽的：

```verum
match n {
    x if x > 0 => positive(),
    x if x < 0 => negative(),
    // E0601：`0` 未被覆盖 — 当 x == 0 时两个守卫均为 false
}
```

请添加一个无守卫分支（`0 => zero()` 或 `_ => other()`）来闭合该 match。

### 使用 SMT 验证守卫 {#guard-verification-with-smt}

使用 `@verify(exhaustiveness)` 启用对布尔/算术守卫的 SMT 验证：

```verum
@verify(exhaustiveness)
fn classify(n: Int) -> Text {
    match n {
        x if x > 0   => "pos",
        x if x < 0   => "neg",
        x if x == 0  => "zero",   // SMT 证明这三个守卫划分了 Int
    }
}
```

求解器会证明（或反驳）守卫的析取覆盖了被匹配对象的类型。无法证明的情况会降级为 `W0603 match with all guarded patterns (may fail)`，而非静默通过。

### 返回变体的主动模式 {#variant-returning-active-patterns}

返回*和类型*的自定义主动模式允许编译器证明穷尽性，即便该匹配看似是用户自定义的：

```verum
type Parity is Even | Odd;
pattern Parity(n: Int) -> Parity =
    if n % 2 == 0 { Parity.Even } else { Parity.Odd };

match Parity(x) {
    Parity.Even => "even",
    Parity.Odd  => "odd",   // 已证明穷尽 —— 无需通配符
}
```

### 范围重叠检测 {#range-overlap-detection}

重叠的范围会触发 `W0606`，编译器会建议一个不重叠的划分方案：

```
warning[W0606]: range patterns `1..=10` and `5..=15` overlap in `5..=10`
  --> src/main.vr:12:9
   |
11 |         1..=10  => "low",
12 |         5..=15  => "medium",
   |         ^^^^^^^
   |
   = help: consider non-overlapping ranges: 1..=4, 5..=10, 11..=15
```

### 错误与警告码 {#error-and-warning-codes}

| 代码 | 严重级别 | 含义 |
|------|----------|------|
| E0601 | error | 非穷尽模式匹配 |
| W0602 | warning | 不可达模式 |
| W0603 | warning | 所有分支均带有守卫——匹配可能失败 |
| E0604 | error | 对被匹配对象类型无效的模式 |
| W0605 | warning | 对具体类型使用 `is T`（冗余） |
| W0606 | warning | 范围模式存在重叠 |
| W0607 | warning | 范围已被先前的分支完全覆盖 |

### 配置选项 {#configuration-knobs}

穷尽性检查器公开了四个配置接口；每个接口上的所有有文档字段都会被消费方遵守（不存在无效的防御性开关）。面向用户的契约是“设置该字段，即可观察到相应差异”。主路径的 `ExhaustivenessConfig` 与依赖模式变体共享相同的诊断发射语义——无论编排器经由哪一个检查器路由，切换 `warn_all_guarded` 或 `max_witnesses` 都会产生完全一致的可观测效果。

#### `ExhaustivenessConfig`（主路径） {#exhaustivenessconfig-main-path}

| 字段 | 默认值 | 控制行为 |
|------|--------|----------|
| `max_witnesses` | `3` | 在标准检查或精化感知检查填充列表后，截断未覆盖情况的枚举数量。`0` 表示“不限”；任何正数都会限制枚举上限，以避免基数爆炸的被匹配对象导致诊断体积过大。 |
| `check_redundancy` | `true` | 控制是否在覆盖矩阵上运行冗余检查遍。 |
| `warn_all_guarded` | `true` | 当非空 match 中的每个模式都带有守卫时，向结果的 `warnings` 列表发射 W0603 `AllGuarded` 警告。 |
| `use_refinement` | `true` | 将精化类型（`Int{x: x > 0}` 等）路由至精化感知分析，以消除不可能的情况。 |
| `use_smt_guards` | `false` | 基于 SMT 的守卫验证路径总开关。该路径还要求 `guard_verifier` 为 `Some`（调用方从 `verum_smt::exhaustiveness_backend::SmtGuardVerifier` 注入）。 |
| `solver_timeout_ms` | `100` | 在运行形式化守卫验证时转发给 `SmtGuardConfig.timeout_ms`。 |
| `guard_verifier` | `None` | 可选注入的 `&dyn GuardVerifier`。该 trait 位于 `verum_types`；具体适配器实现位于 `verum_smt`。 |

#### `CacheConfig` {#cacheconfig}

| 字段 | 默认值 | 控制行为 |
|------|--------|----------|
| `max_entries` | `10_000` | LRU 风格的淘汰触发阈值。 |
| `max_age` | `5 min` | 重新计算前的单条缓存过期时间。 |
| `enable_structural_cache` | `true` | 总开关。当为 `false` 时，`get` 始终未命中且 `put` 为空操作——适用于正确性固定测试或调试缓存不变量。 |
| `track_type_definitions` | `true` | 将类型定义哈希进缓存键，以便在重新定义类型时使依赖条目失效。 |

#### `DependentExhaustivenessConfig` {#dependentexhaustivenessconfig}

| 字段 | 默认值 | 控制行为 |
|------|--------|----------|
| `max_witnesses` | `3` | 限制枚举的未覆盖情况数量上限。 |
| `check_redundancy` | `true` | 控制是否在覆盖矩阵上运行冗余检查遍。 |
| `warn_all_guarded` | `true` | 当所有模式均带有守卫时发射 W0603 `AllGuarded` 诊断。通过 `warn_all_guarded_enabled()` 暴露。 |
| `use_smt_for_guards` | `false` | 通过 `use_smt_for_guards_enabled()` 暴露。使用 `SmtGuardVerifier`（来自 `verum_smt`）包装检查器的下游编排器会查询此字段，以决定在判定 match 为穷尽之前是否将带守卫模式送入 SMT。 |
| `track_index_refinements` | `true` | 第 4 阶段（计算逐模式索引精化）。 |

#### `SmtGuardConfig`（`verum_types` 接口，`verum_smt` 实现） {#smtguardconfig-verumtypes-interface-verumsmt-implementation}

| 字段 | 默认值 | 控制行为 |
|------|--------|----------|
| `timeout_ms` | `100` | 转发给活动求解器适配器的单次查询超时时间。 |
| `max_guards` | `10` | 当守卫数量超过此值时跳过 SMT 分析——回退到仅基于语法的判定，并标记 `skipped: true`。 |
| `extract_witnesses` | `true` | 是否将可满足（SAT）反例作为 `SmtWitness` 条目暴露出来。 |
| `detect_redundancy` | `true` | 是否与覆盖检查同时运行冗余检测遍。 |

## 反例见证生成 {#witness-generation}

对于每一个非穷尽的 match，编译器在设计上都会生成一个未覆盖值的*具体*示例——而不仅仅是笼统提示“不完整”。如前所述，今天在直接测试中穷尽性检查本身并未触发，因此本节的反例格式示例也随同另一处示例一并移除，以免展示当前实际并未运行的检查输出。

IDE 会通过 LSP 实时展示该反例见证。

## 性能 {#performance}

有用性（usefulness）算法在典型情况下为 O(n²)，并通过 LRU 缓存在各 match 表达式间进行记忆化。目标预算：典型 match 低于 10 ms，包含数十个或模式的深度嵌套 match 低于 100 ms。

## 不可反驳模式 {#irrefutable-patterns}

在 `let` 与函数参数中，模式必须匹配该类型的每一个值（即不可反驳）。`Point { x, y }` 是不可反驳的（记录只有一种形态）；而 `Shape.Circle { .. }` 不是（它是多个变体之一）。

## 另请参阅 {#see-also}

- **[函数](/zh/docs/language/functions)** — 穷尽性如何与 `ensures` 及全函数性（totality）交互。
- **[精化类型](/zh/docs/language/refinement-types)** — 通过守卫模式收窄绑定类型。
- **[依赖类型](/zh/docs/language/dependent-types)** — 长度与形状索引的模式匹配。
- **[实践指南 → 精化模式](/zh/docs/cookbook/refinements)**。
