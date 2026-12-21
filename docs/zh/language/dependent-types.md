---
sidebar_position: 5
title: 依赖类型
description: "Verum 文档：依赖类型。"
locale: "zh"
canonicalId: "language/dependent-types"
canonicalSha256: "d140ff99a80e2c05"
slug: "/zh/docs/language/dependent-types"
---

# 依赖类型 {#dependent-types}

Verum 支持完整的依赖类型（dependent types）——即依赖于值的类型。其实际应用包括长度索引数组、携带证明的 API 以及立方高阶归纳类型（cubical higher-inductive types）。

:::caution{title="路径类型部分展示的是设计界面，目前尚未完全可用"}

本页中的 Σ-类型、Π-类型以及长度索引示例均可正常工作。再往下的 **路径 / HoTT** 部分存在两个读者会立即遇到的问题。

**直接引入随附的标准库会在类型检查阶段停下。**
`core/math/hott.vr` 将该类型命名为 `HottPath`，而非 `Path`：

```
mount core.math.hott.{ HottPath, refl };
fn same_value<T>(x: T) -> HottPath<T>(x, x) { refl(x) }

error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
```

**自行写出声明可以编译并运行——但实际上什么也不检查。** `@builtin_*` 调用确实能到达真实的 `CubicalExtended` 字节码，因此以这种方式构建的程序会生成一个值。然而，它产出的类型可以与任何类型合一（unify）：

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }

fn main() { let x: Int = myrefl(7); }
```

该文件可以干净地通过检查、运行并打印 `x=nil`——一个路径类型在需要 `Int` 的地方被接受了，并且什么也没有交付。这并不是因为检查器看不见这种形式；在同一位置使用普通类型是会被拒绝的：

```verum
public type Wrapped is { v: Int };
public fn wrap(x: Int) -> Wrapped { Wrapped { v: x } }

fn main() { let x: Int = wrap(7); }
// error<E400>: Type mismatch: expected 'Int', found 'Wrapped'
//   — 此代码块为反例；被拒绝正是其演示重点。
```

这种拒绝恰恰在通过 `@builtin_path` 声明的类型上失效了，原因出在类型检查器而不是代码生成阶段。`@builtin_*` 是一个开放命名空间，其含义位于标准库声明处，因此类型推断会为该命名空间下的任何名称分配一个*全新类型变量（fresh type variable）*——该变量会与 `Int`、与 `Wrapped`、与外围签名恰巧声明的任何类型合一。

过去伴随这些调用出现的 `warning<E0410>: unknown meta-function` 如今已经消失，而且它原本也从来不是正确的诊断：解析器缺少了类型检查器和属性验证器都具备的前缀规则，因此误报了编译器刻意接受的名称。取而代之的诊断仅在没有任何实现匹配某个名称时发出，并且是在知道这一点的代码生成阶段发出。

因此，现在的**值**是真实存在的——`@builtin_refl(x)` 会到达它的 `CubicalExtended` 分支，而不是编译为 `nil`。但**类型**仍然是上述的新鲜类型变量，这也是为什么下面示例能通过本不该通过的类型检查。请将其提供的保证——而非编译器的放行——视为设计意图。
:::

## Sigma 类型（依赖对） {#sigma-types-dependent-pairs}

```verum
// 一个长度作为类型一部分的向量。
type Vec is n: Int, data: [Int; n];

fn push(v: Vec, x: Int) -> Vec {
    (v.n + 1, v.data.push(x))
}
```

在 `type ... is` 位置使用 `name: Type` 语法会引入一个依赖绑定。第二个及后续分量可以引用前面出现的名称。

## Pi 类型（依赖函数） {#pi-types-dependent-functions}

```verum
// 一个返回类型依赖于其参数的函数。
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}

// 调用方
fn main() {
    let xs: [Int; 10] = replicate(10, 0);
}
```

Π-类型自然地源自精化类型：返回类型 `[T; n]` 依赖于*值* `n`，而不是类型级别的数值。

### Π 的两种表面语法形式 {#the-two-surface-forms-of-π}

Verum 允许你用两种等价的方式编写依赖函数。二者都会在内核中繁饰（elaborate）为同一个核心依赖函数（`Π`）类型，且在写入本文档前均已实际编译通过。

**1. 值依赖的 `fn` 签名** —— 日常最常用的形式：

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `where` / `ensures` 子句** —— 当关系较复杂，或需要为证明单独命名时更为适用：

```verum
fn push<T>(v: List<T, n>, x: T) -> List<T, n + 1>
    where n: Nat
    ensures |result| == |v| + 1
{ ... }
```

:::caution{title="不存在显式的 `Pi` 表面语法"}
`Π` 是内核对依赖函数类型的命名，而不是你在代码里写出的关键字。`type ReplicateOf<T> is Pi (n: Int) . [T; n];` 会导致解析错误——解析器会在 `.` 处停下。请按上述两种形式之一直接编写依赖函数本身，并让编译器将其繁饰为 Π-类型。

下文描述的隐式绑定写法同理：`Pi { k: K } (m: Map<K, V>) . Maybe<V>` 同样无法通过解析。隐式参数直接写在函数自身的泛型列表中。在 `verum-source-pi-id/1` 下繁饰的定理签名中，高阶依值定律假设也可以写作纯元参数的二阶函数类型 `fn<i: meta X>() -> E(...)`，并通过显式项应用 `law(j)` 实例化，在原生重放下与 `forall i: X. ...` 一致。
:::

### 隐式参数 {#implicit-parameters}

用花括号书写的 Π-绑定是**隐式的**——在调用点由类型推断自动填充，处理方式与 Agda 和 Lean 相同：

在 Verum 中，这一绑定就是函数自身的泛型参数列表——不存在独立的 `Pi` 语法来书写它：

```verum
fn lookup<K, V>(m: Map<K, V>) -> Maybe<V> { Maybe.None }
```

调用方只需写 `lookup(my_map)`，编译器便会从参数中合成出 `K` 和 `V`。对于不应干扰调用点清晰度的证明相关索引，可使用隐式参数。

### Π 的宇宙层级 {#universe-of-a-π}

默认情况下，Π-类型所在的宇宙层级为 `max(u_domain, u_codomain)`，其中分别为绑定域与函数体的宇宙层级。如果函数体落入 `Prop`，那么整个 Π 也落入 `Prop`——这就是使命题具备非直谓性（impredicative）的 `imax` 规则。完整说明请参阅[宇宙（Universes）](./universes.md)。

### 与精化类型的关系 {#relationship-to-refinement-types}

精化类型 `T { P(self) }` 恰好就是一个 Σ（依赖对）`Σ (x: T) . P(x)`，其中 `P(x) : Prop`。其对偶形式——函数*输出*上的精化——则恰好是一个 Π：`Π (x: A) . { y: B | Q(x, y) }`。此处均以数学记号而非 Verum 语法书写。精化类型与依赖类型是**同一套底层机制的两种表面语法**。

## 类型级计算 {#type-level-computation}

```verum
type Apply<F<_>, A> is F<A>;

type Matrix<const R: Int, const C: Int, T> is
    { data: [[T; C]; R] };

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    m1: &Matrix<A, B, T>,
    m2: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    // 形状在类型级别受到检查
    ...
}
```

使用不兼容形状调用 `mul` 会触发编译错误，而不是运行时 panic。

## 路径类型（立方类型论） {#path-types-cubical}

`Path<A>(a, b)` 是一个证明，表明 `a` 和 `b` 作为 `A` 的元素彼此相等。在 Verum 中，路径类型具有计算意义——等式证明是可以沿着它进行传输（transport）的*数据*。

```verum
// 自反性：每个值都与自身路径相等。
fn refl<A>(x: A) -> Path<A>(x, x) {
    @builtin_refl(x)
}

// 对称性：翻转一条路径。
fn sym<A>(a: A, b: A, p: Path<A>(a, b)) -> Path<A>(b, a) {
    @builtin_sym(p)
}

// 沿路径传输：将值从一个类型移动到另一个相等的类型。
fn transport<A, B>(p: Path<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

与上方的 `@builtin_refl` 一样，`@builtin_sym` 和 `@builtin_transport` 均不会触发 `warning<E0410>` 且能到达对应的 `CubicalExtended` 字节码分支，但类型推断目前仍为 `@builtin_*` 调用分配新鲜类型变量——因此请将该代码块视为预期表层形态，而非受类型强制约束的路径相等性。

标准库在 `core/math/hott.vr` 中以 `HottPath` 为名提供这些定义——此处为便于阅读写作 `Path`，因此请从标准库而非本代码块中复制名称。右侧的 `@builtin_*` 内建原语确实被编译器绑定到了 `CubicalExtended` VBC（Verum 字节码）操作码族，在 `verum_vbc::codegen::expressions::try_compile_builtin` 中各占一个分支。

尚未到位的是它们的**类型**——而且原因比“缺少分支”更具体。类型推断为整个 `builtin_` 前缀设有一个专门分支，该分支返回的是一个*全新类型变量*：该名称的真实类型位于标准库声明处，而不是编译器内部的某张表中，因此双向类型检查本应将该变量与外围签名声明的类型合一。全新类型变量可以与任何类型合一，这正是签名能通过而函数体从不与之冲突的原因——这一缺陷的代价详见本页顶部的提示框。

## 区间类型 {#interval-type}

区间 `I` 是路径的定义域：`I` 具有两个端点 `i0, i1` 以及连续结构。

```verum
type PathLike<A> is fn(i: I) -> A;
// 其中 p(i0) = a 且 p(i1) = b
```

原始操作：
- `i0, i1` —— 两个端点。
- `meet(i, j)` —— 最小值。
- `join(i, j)` —— 最大值。
- `rev(i)` —— 反转（`1 - i`）。

## 高阶归纳类型 {#higher-inductive-types}

高阶归纳类型（HIT）允许你声明**路径构造器**——不仅是值，还有值之间的等式。

Verum 为路径构造器上的端点元数据接受两种等价写法。区间范围形式简洁直观：

```verum
type Circle is
    | Base
    | Loop() = Base..Base;   // 从 Base 到 Base 的路径

type Interval is
    | Zero
    | One
    | Seg()  = Zero..One;
```

**类型注解形式**则与数学上的 `Path<C>(a, b)` 记法一致，也是整个 `core/math/hott.vr` 所采用的写法：

```verum
type S1 is
    | base
    | loop: Path<S1>(base, base);

type Susp<A> is
    | north
    | south
    | merid(a: A): Path<Susp<A>>(north, south);

type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): Path<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

两种形式都会降级为变体上相同的 `PathConstructor` 元数据，并且二者均支持在构造器上携带单元、元组和记录载荷。变体名称可以取自 Verum 的关键字空间（如 `loop`、`merid` 等）——变体构造器生活在独立命名空间中，绝不会与保留标识符冲突。

对 HIT 进行模式匹配时，必须同时处理点构造器和路径构造器（由编译器检查其相干性）。

## 单价性（计算性） {#univalence-computational}

Verum 的立方正规化器（cubical normaliser）实现了**计算单价性（computational univalence）**——类型之间的等价会成为它们之间的路径，而沿该路径的传输（transport）在操作语义上直接可执行。

`ua` 被公理化为一条 Verum 公理（标准的单价性公设），位于 `core/math/hott.vr`：

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> Path<Type>(A, B);
```

由于它是公理而非元内建原语，任何对 `ua` 的使用对下游可信边界工具都是可见的。有了具体等价之后，便可以沿其传输：

```verum
// 现在我们可以沿等价传输一个值：
let p: Path<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// 立方正规化器会直接计算 transport 的结果——
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// ——因此不存在运行时代理；等价在计算过程中
// 由 verum_smt.cubical_tactic 中的立方归约规则直接消去。
```

## 证明擦除 {#proof-erasure}

依赖类型机制会在 VBC（Verum 字节码）代码生成阶段被**擦除**。路径值、单价性应用以及传输都会在字节码中变成空操作或恒等操作。成本模型如下：

- 类型级计算：仅在编译期执行。
- 证明项：编译为恒等函数，并由优化器消除。
- 依赖模式匹配：与普通模式匹配生成相同的代码。

## 何时使用依赖类型 {#when-to-reach-for-dependent-types}

- **形状至关重要的数组运算**：矩阵乘法、张量重塑（reshape）、静态广播（broadcasting）。
- **协议不变量**：“此状态机必须先回到 `Idle`，才能接受下一个请求”。
- **零开销校验**：将长度编码在类型中的 `Vec` 意味着完全不需要运行时越界检查。
- **HoTT 风格推理**：商类型（quotient types）、局部化（localisations），以及表示为等价的效应处理程序。

## 何时不使用 {#when-not-to}

- 普通的 CRUD 代码。精化类型通常已经足够。
- 初次阅读或上手 Verum。请先从精化类型开始，有明确需求时再升级到依赖类型。

## 张量——类型中的形状 {#tensors-shape-in-the-type}

标准库中的 `Tensor<T: Numeric, meta Shape: [USize]>` 是依赖类型的生产级应用。形状是一个编译期的维度列表；编译器会针对它检查每一次运算。

```verum
mount core.math.tensor.{Tensor, matmul, softmax, reshape};

fn attention<
    T: Numeric,
    const B: USize,          // batch（批大小）
    const H: USize,          // heads（注意力头数）
    const L: USize,          // sequence length（序列长度）
    const D: USize,          // per-head dimension（每头维度）
>(
    q: &Tensor<T, [B, H, L, D]>,
    k: &Tensor<T, [B, H, L, D]>,
    v: &Tensor<T, [B, H, L, D]>,
) -> Tensor<T, [B, H, L, D]> {
    let kt = k.transpose<[0, 1, 3, 2]>();              // [B, H, D, L]
    let scores: Tensor<T, [B, H, L, L]> = matmul(q, &kt);
    let probs = softmax<_, _, 3>(&scores);             // 在最后一维做 softmax
    matmul(&probs, v)
}
```

所有关键约束都在*类型检查阶段*完成验证：

- `matmul(a: [M, K], b: [K, N]) -> [M, N]` —— 维度不匹配会在编译期报错，而不是在运行时抛出 `DimensionError`。
- `transpose<Perm>` 带有约束 `where meta Perm.is_permutation_of(0..ndim)`。
- `softmax<_, _, Dim>` 带有约束 `where meta Dim < ndim`。
- `reshape<NewShape>` 带有约束 `where meta Shape.product() == NewShape.product()`。

同一个 `Tensor` 类型同时也是 CPU SIMD、GPU（MLIR）以及自动微分（`@differentiable`）的统一代码路径。降级到运行时形状是显式的——在边界处使用 `DynTensor<T>` 及其 `try_static<Shape>() -> Maybe<Tensor<T, Shape>>` 转换。

## 综合示例——形状安全的矩阵 API {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<const R: Int, const C: Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<const R: Int, const C: Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<const N: Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<const A: Int, const B: Int, const C: Int, T: Numeric>(
    x: &Matrix<A, B, T>,
    y: &Matrix<B, C, T>,
) -> Matrix<A, C, T> {
    let mut out = zeros<A, C, T>();
    for i in 0..A {
        for j in 0..C {
            let mut acc = T.zero();
            for k in 0..B { acc = acc + x.data[i][k] * y.data[k][j]; }
            out.data[i][j] = acc;
        }
    }
    out
}

fn caller() {
    let a: Matrix<3, 4, Float> = zeros();
    let b: Matrix<4, 2, Float> = zeros();
    let c: Matrix<3, 2, Float> = mul(&a, &b);   // 合法
    // let d = mul(&a, &a);                     // 编译错误：4 != 3
}
```

形状错误会表现为类型不匹配，而不是运行时 `DimensionError`。关于将该模式泛化的标准库 `Tensor<Dims, T>`，请参阅 **[实践指南 → 形状安全张量](/zh/docs/cookbook/shape-safe)**。

## 与可信内核的关系 {#relation-to-the-trusted-kernel}

Π、Σ、Path、自反 `Transport` 以及归纳消去在 `verum_kernel` 中各自拥有专属的类型规则（而具名 `HComp` 与 `Glue` 目前会以 `UnsupportedCubical` 拒绝），可移植的 `verum-native/1` 证书重放则位于 `verum_proof`。依赖类型证明以保留精确域/陪域结构的 `CoreTerm` 值传入内核，因此内核的 App 规则会以避开变量捕获的方式将实参代入陪域，Path 规则则会对照载体类型检查端点类型。

内核是**唯一的**可信检查器——立方 NbE 求值器、依赖繁饰器或策略中的缺陷永远不可能接受一条错误定理；它最多只能导致无法构造出有效证明项，或在内核关卡处被拒绝。

完整的类型规则表请参阅 **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**。

## 延伸阅读 {#see-also}

- **[立方类型论与 HoTT](/zh/docs/verification/cubical-hott)** —— 深入介绍立方类型论特性。
- **[证明](/zh/docs/verification/proofs)** —— theorem/lemma/proof DSL。
- **[框架公理](/zh/docs/verification/framework-axioms)** —— 公理化引入来自外部数学的依赖结果（如 Lurie HTT ∞-topos 结果、Connes 重构定理等），使分层语料库保持可审计性。
- **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)** —— LCF 风格的检查循环、可移植 `verum-native/1` 重放及内核规则边界。
- **[实践指南 → 形状安全张量](/zh/docs/cookbook/shape-safe)**
- **[实践指南 → 等式推演证明](/zh/docs/cookbook/calc-proofs)** —— 使用 `Path` 与证明 DSL 编写等式证明。
- **[经验证的数据结构教程](/zh/docs/tutorials/verified-data-structure)** —— 依赖类型与经 SMT 验证的不变量相结合。