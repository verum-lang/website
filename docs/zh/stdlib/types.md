---
title: "core.types — 高级类型系统原语"
description: "多态种类（polymorphic kinds）、定量类型理论（QTT）与双层类型理论（2LTT）—— 验证层与高阶类型库所依托的研究级词汇表。"
status: regression-only
locale: "zh"
canonicalId: "stdlib/types"
canonicalSha256: "24f98905f7122aca"
slug: "/zh/docs/stdlib/types"
---

# `core.types` —— 高级类型系统原语 {#core-types-advanced-type-system-primitives}

本模块是编译器研究级基础设施面向用户暴露的接口层。它暴露了三个正交的词汇表：

| 子模块 | 理论基础 | 主要文献引用 |
|--------|----------|--------------|
| `core.types.poly_kinds` | 多态种类（Polymorphic kinds）+ 种类合一（kind unification） | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | 定量类型理论（资源感知） | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | 双层类型理论（阶段分离） | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

绝大多数应用代码从不直接接触这些模块——它们是形式化验证扩展、资源感知库以及分阶段求值宏作者使用的词汇表。其他开发者只需停留在上一层的 `core.base.*` 中，那里由 `Maybe`、`Result`、`List`、`Iterator`、`Heap` 与 `Shared` 提供了符合人体工程学的接口。

## 与编译器的关系 {#relationship-to-the-compiler}

`core.types.*` **就是**这些词汇表的权威定义；编译器 crate `verum_types` 直接消费这些标准库声明。在 `verum_types` 中并不存在另一套平行的硬编码种类 / 用量标签 / 层级列表——在此处扩展标准库类型，便会直接扩展编译器的推理能力。

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (kind inference         │
│                          │      │   during type checking)  │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, add,         │─────▶│  ::qtt_usage             │
│   UsageCount, violation) │      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (staging separation)    │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` —— 多态种类 {#core-types-polykinds-polymorphic-kinds}

种类层面的 Hindley-Milner 系统：种类变量、三种种类构造子（`Type`、`Constraint`、`→`），以及带出现检查（occurs-check）的种类合一。类型检查器在推断用户声明的类型构造器（泛型类型、协议以及高阶类型参数）的种类时会消费该模块。

### 接口表面 {#surface}

```verum
public type Kind is
    | KType                                                    // *
    | KConstraint                                              // 类型类约束箭头
    | KArrow { domain: Heap<Kind>, codomain: Heap<Kind> }      // K₁ → K₂
    | KVar { name: Text };                                     // κ，可被量化

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;
```

### 合一 {#unification}

完整的 Robinson 风格一阶合一器（unifier）内置于本模块中。返回值为 `KindUnifyResult`，区分为 `KindOk { bindings: List<KindBinding> }`（使 `a ≡ b` 成立的最一般代换）或 `KindError { reason: Text }`（结构不匹配 / 出现检查失败）。

```verum
public fn kind_unify(a: Kind, b: Kind) -> KindUnifyResult;
public fn kind_apply(bindings: List<KindBinding>, k: Kind) -> Kind;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

出现检查会排除诸如 `α ~ * → α` 之类否则将展开为无穷种类的循环。`kind_apply` 遍历一个种类并将所有在绑定表中有映射的 `KVar` 替换掉——一旦代换处于范式，该操作便是幂等的。

```verum
mount core.types.poly_kinds.{k_type, k_arrow, k_var, kind_unify};
```

| | |
|---|---|
| `// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *` |  |
| `let lhs = k_arrow(k_var("α"), k_type())` |  |
| `let rhs = k_arrow(k_type(), k_var("β"))` |  |
| `match kind_unify(lhs, rhs) {` |  |
| `KindUnifyResult.KindOk { bindings } => /* α ↦ *, β ↦ * */ ,` |  |
| `KindUnifyResult.KindError { reason } => panic(reason),` |  |
| `}` |  |

### 便捷辅助函数 {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> KindUnifyResult;
public fn free_vars(k: Kind) -> List<Text>;
```

- `is_concrete` —— 每个叶子节点都是 `KType` / `KConstraint`；任何位置都不含 `KVar`。这是类型推断完成后的生产态形态。
- `kind_arity` —— 右主脊上 `KArrow` 的层数。`Type` 的元数为 0；`Type → Type → Type` 的元数为 2。
- `apply_args` —— 沿主脊链式合一一组实参种类，返回在合一代换下的结果种类。若过度应用或任意逐对不匹配则报错。
- `free_vars` —— 收集所有 `KVar` 名称（保留重复项；需要去重集合的调用方自行遍历列表一次）。

### 典型使用方 {#typical-consumers}

- **高阶协议**：`protocol Functor { type F<_>; … }` —— 类型参数 `F<_>` 会被推断为种类 `* → *`。
- **类型构造器上的类型类一致性**：例如 `Monad<M<_>> extends Applicative<M<_>>` 要求 `M` 在两处均具有种类 `* → *`。
- **异构容器**：`HList` / `HMap` 在种类层面对其元素种类列表进行编码，并在容器对其元素进行映射时将各元素种类与 `* → *` 合一。

## `core.types.qtt` —— 定量类型理论 {#core-types-qtt-quantitative-type-theory}

每个绑定都携带一个*数量（quantity）*——即半环 `{0, 1, ω}`（擦除 / 线性 / 无限制）中的一个元素。类型系统在编译期强制校验这些计数，从而防止*资源泄漏*（线性绑定被使用零次）与*别名违规*（线性绑定被使用两次）。

### 接口表面 {#surface-1}

```verum
public type Quantity is
    | Zero                            // 擦除（仅在编译期存在）
    | One                             // 运行时恰好使用一次
    | Many                            // 无限制复用
    | AtMost { n: Int{>= 0} };        // 仿射（至多使用 n 次）

public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// 顺序组合（跨 `let` 顺序流的使用次数之和）。
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// 乘法组合（在 λ 绑定子下的缩放）。
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// 子数量偏序：Zero ≤ One ≤ AtMost(n) ≤ Many。
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

代数性质：

| 运算 | 单位元 | 吸收元 | 说明 |
|------|--------|--------|------|
| `add_quantity` | `Zero` | `Many` | 顺序 `let` 数据流 |
| `mul_quantity` | `One`  | `Zero`/`Many` | 在 λ 下的缩放 |
| `is_sub`       | 自反、反对称、传递 | — | 驱动数量协变/强制转换 |

`add_quantity` 是顺序组合运算：当一个绑定同时流经顺序求值的两个分支时，观察到的使用次数会相加。`mul_quantity` 用于在绑定子下进行缩放——如果一个形参在函数体中被使用了 `outer` 次，而被绑定的对象声明为 `inner`，那么每次调用点上该对象的有效使用次数就是 `outer × inner`。

该实现是全函数（total）的，并且 `AtMost` 阶梯会保留精确的次数上界，而不是过早坍缩为 `Many`，从而保留更有价值的精化反馈信息。

### 用量追踪 {#usage-tracking}

```verum
public type UsageCount is { runtime: Int{>= 0} };
public type TrackedBinding is { name: Text, declared: Quantity };

// 注意大小写拼写 —— OverUse / UnderUse —— 且仅 OverUse 携带
// 实测使用次数：使用不足即“少于声明次数”，
// 声明本身已足以说明全部情况。
public type QttViolation is
    | OverUse  { binding: Text, observed: Int, declared: Quantity }
    | UnderUse { binding: Text, declared: Quantity }
    | ErasedUsedAtRuntime { binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;
```

`check_binding` 是编译器对每个函数体执行的原子级单绑定查询。它会先将声明的数量规范化，然后判定：

| 声明数量 | 实测次数 | 判定结果 |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` —— 已擦除的绑定流入了运行时 |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | 任意值 | `None` |

因此，当声明为 `One` 且 `observed != 1` 时，对应的是两种**不同**的违规而非同一种：零次使用属于使用不足，两次使用属于过度使用，并且只有过度使用分支携带实测计数——使用不足除了声明本身之外没有其他需要报告的计数信息。

### 典型使用方 {#typical-consumers-1}

- **文件句柄、套接字、通道** —— 线性绑定可防止关闭后使用、重复关闭以及未关闭泄漏。
- **一次性 Future**（`oneshot.Sender`）—— `send` 操作以数量 `One` 消费发送端。
- **能力令牌** —— 密钥、会话作用域授权、密码学随机数（nonce）；数量 `Zero` 使该令牌在完成验证后即可被擦除。

关于构建在 QTT 之上的表层语法（`affine` 修饰符与 `linear` 协议约束），请参阅 [`language/linearity`](/zh/docs/language/linearity)。

## `core.types.two_level` —— 2LTT 阶段分离 {#core-types-twolevel-2ltt-phase-separation}

Voevodsky 与 Annenkov–Capriotti–Kraus–Sattler 学派将宇宙（universe）划分为两个层级：

- **Fibrant** —— 支持同伦类型论（HoTT）/ 立方类型论（cubical type theory）；UIP（同一性证明唯一性）**不**成立；路径是一等对象。
- **Strict** —— 满足同一性证明唯一性原则（UIP）；相等性可判定；不进行路径计算。

该标准库接口使编译器能够判定每个宇宙所属的层级，并强制执行单向强制转换规则。

### 接口表面 {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / 立方类型论 —— UIP 不成立
    | Strict;                         // UIP 成立 —— 相等性可判定

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;   // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;         // 严格性传染

public type StratifiedUniverse is {
    layer: Layer,
    level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { universe: StratifiedUniverse }
    | LevelMismatch { from_level: Int, to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

### 两条不变量 {#the-two-invariants}

1. **层级流动（Layer flow）** —— `Fibrant ≼ Strict`。在同一宇宙层级下，Fibrant 宇宙可以强制转换*进入* Strict 宇宙，但反向不允许。`universe_coerces_to` 通过等层级约束强制执行此规则（各层级处于按阶分离的序列中；跨越层级边界时不允许改变宇宙阶数）。

2. **严格性传染（Strictness contagion）** —— 如果和类型 / 积类型 / Σ 类型的任意组成部分处于 Strict 层级，则整个复合类型均处于 Strict 层级。`layer_mix` 满足交换律，并计算 `Strict > Fibrant` 格中的上确界（join）。

### 健全性闸门 {#soundness-gate}

仅当实际宇宙能够合法出现在期望 `expected` 的位置时，`check_layer_flow(actual, expected)` 才返回 `LayerVerdict.LayerOk`。两种失败模式被明确区分，以便编译器诊断信息能够区分“宇宙层级阶数错误”与“试图在要求 Fibrant 的位置使用 Strict 类型”。

### 典型使用方 {#typical-consumers-2}

- **精化类型** —— 精化谓词在 Strict 层级中求值（其索引算术必须停机且遵守 UIP）。编译器通过 `core.types.two_level` 将经精化规范化的索引隔离在路径多态层级之外。
- **立方 HoTT 标准库**（`core.math.hott.*`）—— 路径类型、`transport`、`hcomp`、`Glue` 完全处于 Fibrant 层级中；从可判定相等性库（例如有限集引理）导入的证明属于 Strict 层级，通过 `universe_coerces_to` 强制转换进入。
- **元编程阶段** —— 分阶段 `@meta` 表达式处于 Strict 层级（编译期归约遵守 UIP）；而承载展开后代码的运行时宇宙则属于 Fibrant 层级。

## 三者如何协同工作 {#how-these-three-interact}

这三个词汇表在设计上是彼此正交的：

| | 种类（Kind） | 数量（Quantity） | 层级（Layer） |
|-|--------------|------------------|---------------|
| 所参数化的对象 | 类型构造器 | 绑定 | 宇宙 |
| 示例 | `*`、`* → *`、`Constraint` | `0`、`1`、`ω`、`AtMost n` | `Fibrant`、`Strict` |
| 检查阶段 | 类型推断 | 用量遍历 | 宇宙流向检查 |

同一个绑定可以同时携带全部三种注解。例如，在 Fibrant 宇宙中某个精化类型函数里使用的线性文件句柄同时具有：

- 种类 `*`（该类型是普通的值级类型）。
- 数量 `One`（该句柄被恰好使用一次——写入后关闭）。
- 层级 `Fibrant`（外围函数的宇宙参与模块的同伦结构）。

这三项检查彼此独立且可交换——编译器先运行种类推断（它决定类型本身是否良构），随后运行 QTT 用量分析，再运行层级流向检查。任意阶段中的错误都会作为独立的诊断信息报告。

## 何时使用本模块 {#when-to-reach-here}

在普通应用代码中几乎从不需要直接使用它。唯有需要以下能力的库：

- **针对非 `Type` 种类的类型类分派** —— 例如按容器种类抽象的通用 `Traversable`。
- **超出 `affine` 类型能力的线性资源追踪** —— 例如要求每个状态恰好发送一条消息的会话类型（session-typed）协议。
- **分阶段计算**，其中编译期值与运行时值具有不同的类型——例如其编译形式处于 Strict 层级而匹配器处于 Fibrant 层级的已编译正则表达式。

……才会引入这些模块。其他开发者请停留在上一层的 `core.base.*`。

## 另见 {#see-also}

- [`language/dependent-types`](/zh/docs/language/dependent-types) —— Σ、Π 与路径类型如何与这些原语组合。
- [`language/linearity`](/zh/docs/language/linearity) —— 消费 `core.types.qtt` 的表层语法。
- [`verification/cubical-hott`](/zh/docs/verification/cubical-hott) —— Fibrant 层级证明 DSL。
- [`language/meta/overview`](/zh/docs/language/meta/overview) —— 分阶段 / 双层元编程。
