---
sidebar_position: 46
title: "core.types — 高级类型系统原语"
description: "多态种类（polymorphic kinds）、定量类型理论（QTT）与双层类型理论（2LTT）—— 验证层与高阶类型库所依托的研究级词汇表。"
status: partial
status_detail: "core-tests/types/poly_kinds 在解释器下已达到 complete；core-tests/types/qtt 与 core-tests/types/two_level 针对 QTT 与 2LTT 数据接口具备 partial 解释器覆盖；原生 AOT 对等性另行跟踪。"
locale: "zh"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/zh/docs/stdlib/types"
---

# `core.types` —— 高级类型系统原语 {#core-types-advanced-type-system-primitives}

本模块是编译器高级类型系统机制面向用户暴露的接口层。它暴露了三个正交的词汇表：

| 子模块 | 理论基础 | 主要文献引用 |
|--------|----------|--------------|
| `core.types.poly_kinds` | 多态种类（Polymorphic kinds）+ 种类合一（kind unification） | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | 定量类型理论（资源感知） | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | 双层类型理论（阶段分离） | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` 还在顶层重新导出了三个子模块中的精选核心类型与函数（因此 `mount core.types.{Kind, Quantity, Layer};` 可直接使用），同时包含编译器注入的简短基础类型别名（`U8`、`I32`、`F64` 等）。

绝大多数应用代码从不直接接触这些模块——它们是形式化验证扩展、资源感知库以及分阶段求值宏作者使用的词汇表。其他开发者只需停留在上一层的 `core.base.*` 中，那里由 `Maybe`、`Result`、`List`、`Iterator`、`Heap` 与 `Shared` 提供了符合人体工程学的接口。

## 选择类型理论子模块 {#choosing-a-type-theory-submodule}

| 需求 | 使用 | 主要接口 |
| --- | --- | --- |
| 高阶种类协议推断与种类合一（`*`、`* → *`、`Constraint`） | `core.types.poly_kinds` | `Kind`、`KindSubst`、`kind_unify`、`apply_args`、`free_vars` |
| 编译期资源多重性、线性泄漏与别名检查 | `core.types.qtt` | `Quantity`、`UsageMap`、`merge_sequential`、`check_binding`、`check_usage` |
| 立方/HoTT Fibrant 类型与严格 UIP / `@meta` 阶段之间的阶段分离 | `core.types.two_level` | `Layer`、`StratifiedUniverse`、`layer_mix`、`universe_coerces_to`、`check_layer_flow` |
| 日常应用数据结构与所有权 | [`core.base`](/zh/docs/stdlib/base) | `Maybe`、`Result`、`Heap`、`Shared`、`Iterator` |
| 经内核验证的证明证书与立方 HoTT 构造 | [`core.proof`](/zh/docs/stdlib/proof)、[`core.math`](/zh/docs/stdlib/math) | `ProofCertificate`、`core.math.hott`、`core.math.cubical` |

## 快速开始 {#quick-start}

使用 `core.types.qtt` 直接检查资源多重性规则：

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

## 与编译器的关系 {#relationship-to-the-compiler}

`core.types.*` 中的每个子模块都是 `verum_types` 中对应编译器模块的**源码级镜像**，保持 API 平行一致，使用户空间工具（宏库、强类型 DSL、证明脚手架）能够使用与编译器所强制执行完全相同的代数进行推理：

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (kind inference         │
│                          │      │   during type checking)  │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (staging separation)    │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` —— 多态种类 {#core-types-polykinds-polymorphic-kinds}

种类层面的 Hindley-Milner 系统：种类变量、三种种类构造子（`Type`、`Constraint`、`→`），以及带出现检查（occurs-check）的 Robinson 一阶种类合一。它镜像了 `verum_types::poly_kinds`，后者负责为用户声明的泛型类型、协议及高阶类型参数推断种类。

### 接口表面 {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // 协议约束种类
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ，可被量化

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

`Kind` 实现了 `Clone`、`PartialEq`、`Eq`、`Display` 和 `Debug`。`KindError` 实现了 `PartialEq`、`Eq`、`Display` 和 `Debug`。

### 合一 {#unification}

完整的 Robinson 风格一阶合一器（unifier）内置于本模块中，返回 `Result<KindSubst, KindError>`——`Result.Ok(subst)` 携带使 `a ≡ b` 成立的最一般代换，否则返回结构化的 `KindError`（`Mismatch` 或 `OccursCheck`）：

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

出现检查会排除诸如 `α ~ * → α` 之类否则将展开为无穷种类的循环。`kind_apply` 遍历一个种类并将所有在 `s` 中有映射的 `KVar` 替换掉（一旦代换处于范式，该操作便是幂等的），而 `kind_compose(s1, s2)` 计算 `s2 ∘ s1`（先应用 `s1`，再应用 `s2`）。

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

### 便捷辅助函数 {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` —— 每个叶子节点都是 `KType` / `KConstraint`；任何位置都不含 `KVar`。这是推断完成后的生产态形态。
- `kind_arity` —— 右主脊上 `KArrow` 的层数。`Type` 的元数为 0；`Type → Type → Type` 的元数为 2。
- `apply_args` —— 沿箭头主脊链式合一一组实参种类，返回 `Result.Ok(KindApplication { result, bindings })` 或 `Result.Err(KindError.OverApplication { .. })` / 合一错误。
- `free_vars` —— 收集 `k` 中所有自由 `KVar` 名称并去重为 `Set<Text>`。

### 典型使用方 {#typical-consumers}

- **高阶协议**：`type Functor is protocol { type F<_>; … };` —— 类型参数 `F<_>` 会被推断为种类 `* → *`。
- **类型构造器上的协议层次结构**：例如 `Monad<M<_>>` 扩展 `Applicative<M<_>>` 要求 `M` 在两处均具有种类 `* → *`。
- **异构容器**：`HList` / `HMap` 在种类层面对其元素种类列表进行编码，并在容器对其元素进行映射时将各元素种类与 `* → *` 合一。

## `core.types.qtt` —— 定量类型理论 {#core-types-qtt-quantitative-type-theory}

每个绑定都携带一个*数量（quantity）*——即以有界仿射计数 `AtMost { n }` 扩展的资源半环 `{0, 1, ω}`（擦除 / 线性 / 无限制 / 至多 `n` 次）中的一个元素。类型系统在编译期强制校验这些计数，从而防止*资源泄漏*（线性绑定被使用零次）与*别名违规*（线性绑定被使用两次）。

### 接口表面 {#surface-1}

```verum
public type Quantity is
    | Zero                            // 擦除（仅在编译期存在）
    | One                             // 运行时恰好使用一次
    | Many                            // 无限制复用
    | AtMost { public n: Int{>= 0} }; // 仿射（至多使用 n 次）

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// 顺序组合（跨 `let` 顺序流的使用次数之和）。
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// 乘法组合（在 λ 绑定子下的缩放）。
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// 子数量偏序：Zero ≤ One ≤ AtMost(n) ≤ Many（对 n >= 1）。
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

代数性质：

| 运算 | 单位元 | 吸收元 | 说明 |
|------|--------|--------|------|
| `add_quantity` | `Zero` | `Many` | 顺序 `let` 数据流（在 `QTT_SATURATION` 处饱和） |
| `mul_quantity` | `One` | `Zero` / `Many` | 在 λ 下的缩放（`Many × Zero == Zero`） |
| `is_sub` | 自反、反对称、传递 | — | 驱动数量强制转换 |

`normalize_quantity` 会将 `AtMost { n: 0 }` 折叠为 `Zero`，将 `m > QTT_SATURATION` 的 `AtMost { n: m }` 折叠为 `Many`，同时保持 `AtMost { n: 1 }` 与 `One` 的区分（因为 `AtMost { n: 1 }` 允许零次使用，而 `One` 要求恰好使用一次）。

`add_quantity` 是顺序组合运算：当一个绑定流经两个顺序步骤时，观察到的使用次数会相加。`mul_quantity` 用于在绑定子下进行缩放：如果一个形参在函数体中被使用了 `outer` 次，而被绑定的值携带数量 `inner`，那么每次调用点上该值的有效使用次数就是 `outer × inner`。两种运算都在 `QTT_SATURATION`（`1 << 30`）处饱和为 `Many`，以确保 `AtMost.n` 上的 `Int{>= 0}` 精化永不溢出。

### 用量追踪 {#usage-tracking}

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

`Quantity`、`UsageCount`、`TrackedBinding` 和 `QttViolation` 实现了 `PartialEq`、`Eq`、`Clone`、`Display` 和 `Debug`（`UsageCount` 还实现了 `Copy`）。`UsageMap` 刻意省略了 `Eq` 和 `Display`，因为映射条目的遍历没有规范顺序——请通过 `usage_of` 检查计数。

- `merge_sequential` 跨顺序语句（`stmt1; stmt2`）逐点累加使用计数。
- `merge_branches_max` 跨互斥控制流分支（`if`/`else`、`match` 分支）逐点取最大值。
- `check_binding` 将单个绑定与实测计数进行核对；`check_usage` 将整个作用域的 `List<TrackedBinding>` 与 `UsageMap` 进行核对，并按声明顺序返回全部违规。

`check_binding` 会先将声明的数量规范化，然后判定：

| 声明数量 | 实测次数 | 判定结果 |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` —— 已擦除的绑定流入了运行时 |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | 任意值 | `None` |

声明为 `One` 且 `observed != 1` 会产生两种不同的违规：零次使用产生 `UnderUse`，两次及以上产生 `OverUse`（携带实测计数）。

### 典型使用方 {#typical-consumers-1}

- **文件句柄、套接字、通道** —— 线性绑定可防止关闭后使用、重复关闭以及未关闭泄漏。
- **一次性通道**（`oneshot.Sender`）—— `send` 操作以数量 `One` 消费发送端。
- **能力令牌** —— 密钥、会话作用域授权、密码学随机数（nonce）；数量 `Zero` 使仅用于证明的令牌在完成验证后即可被擦除。

关于构建在 QTT 之上的表层语法（`affine` 与 `linear` 类型修饰符），请参阅 [`language/linearity`](/zh/docs/language/linearity)。

## `core.types.two_level` —— 2LTT 阶段分离 {#core-types-twolevel-2ltt-phase-separation}

Voevodsky 与 Annenkov–Capriotti–Kraus–Sattler 学派将宇宙（universe）划分为两个层级：

- **Fibrant** —— 支持同伦类型论（HoTT）/ 立方类型论（cubical type theory）；UIP（同一性证明唯一性）*不*成立；路径是一等对象。
- **Strict** —— 满足同一性证明唯一性原则（UIP）；相等性可判定；不进行路径计算。

该标准库接口镜像了 `verum_types::two_level`，使工具链能够建模宇宙层级并强制执行单向强制转换规则。

### 接口表面 {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / 立方类型论 —— UIP 不成立
    | Strict;                         // UIP 成立 —— 相等性可判定

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // 严格性传染
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // 以 Fibrant 为单位元折叠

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

`Layer`、`StratifiedUniverse` 和 `LayerVerdict` 实现了 `PartialEq`、`Eq`、`Clone`、`Display` 和 `Debug`。`Layer` 还实现了 `Copy` 和 `Ord`（`Layer.Fibrant < Layer.Strict`，与 `layer_flows_to` 一致）。

### 两条不变量 {#the-two-invariants}

1. **层级流动（Layer flow）** —— `Fibrant ≼ Strict`。在同一宇宙层级下，Fibrant 宇宙可以强制转换*进入* Strict 宇宙，但反向不允许。`universe_coerces_to` 通过等层级约束强制执行此规则（跨越层级边界时不允许改变宇宙阶数）。
2. **严格性传染（Strictness contagion）** —— 如果和类型 / 积类型 / Σ 类型的任意组成部分处于 `Strict` 层级，则整个复合类型均处于 `Strict` 层级。`layer_mix` 满足交换律，并计算 `Strict > Fibrant` 格中的上确界（join）；`layer_mix_all` 以 `Layer.Fibrant` 为单位元折叠层级列表。

### 健全性闸门 {#soundness-gate}

仅当实际宇宙能够合法出现在期望 `expected` 的位置时，`check_layer_flow(actual, expected)` 才返回 `LayerVerdict.LayerOk`。两种失败模式被明确区分，以便诊断信息能够区分“宇宙层级阶数错误”（`LevelMismatch`）与“试图在要求 Fibrant 的位置使用 Strict 类型”（`StrictInFibrant`）。

### 典型使用方 {#typical-consumers-2}

- **精化类型** —— 精化谓词在 `Strict` 层级中求值（索引算术停机且遵守 UIP）。Fibrant 值可以通过 `universe_coerces_to` 在同一层级下强制转换进入 `Strict` 上下文，同时 `check_layer_flow` 防止仅在 Strict 层级成立的相等性反向泄漏回 Fibrant 路径计算中。
- **立方 HoTT 标准库**（`core.math.hott`、`core.math.cubical`）—— 路径类型、`transport`、`hcomp` 与 `Glue` 处于 `Fibrant` 层级；将 `Strict` 类型混入 Fibrant 定义会被捕获为 `StrictInFibrant`。
- **元编程阶段** —— 分阶段 `@meta` 归约在 `Strict` 层级运行（可判定的编译期相等性），与 Fibrant 运行时或路径多态代码清晰分离。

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

- **针对非 `Type` 种类的协议高阶分派** —— 例如按容器种类抽象的通用 `Traversable`。
- **超出 `affine` 类型能力的线性资源追踪** —— 例如要求每个状态恰好发送一条消息的会话类型（session-typed）协议。
- **分阶段计算**，其中编译期值具有与 Fibrant 类型不同的宇宙层级——例如其编译期表示处于 `Strict` 层级、运行时接口通过层级流动加以隔离的已编译正则表达式。

……才会引入这些模块。其他开发者请停留在上一层的 `core.base.*`。

## 另见 {#see-also}

- [`language/dependent-types`](/zh/docs/language/dependent-types) —— Σ、Π 与路径类型如何与这些原语组合。
- [`language/linearity`](/zh/docs/language/linearity) —— 消费 `core.types.qtt` 的表层语法。
- [`verification/cubical-hott`](/zh/docs/verification/cubical-hott) —— Fibrant 层级证明 DSL。
- [`language/meta/overview`](/zh/docs/language/meta/overview) —— 分阶段 / 双层元编程。
