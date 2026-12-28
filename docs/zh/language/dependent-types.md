---
sidebar_position: 5
title: 依赖类型
description: "Verum 文档：依赖类型。"
locale: "zh"
canonicalId: "language/dependent-types"
canonicalSha256: "da359e09c2b000bf"
slug: "/zh/docs/language/dependent-types"
---

# 依赖类型 {#dependent-types}

Verum 支持完整的依赖类型（dependent types）——即依赖于值的类型。其实际应用包括长度索引数组、携带证明的 API 以及立方高阶归纳类型（cubical higher-inductive types）。

:::note{title="路径类型的标准库拼写"}
标准库从 `core.math.hott` 中以 **`HottPath`** 为名导出立方路径类型（连同 `refl`、`sym`、`trans` 与 `transport`）。类型检查器会严格强制检查路径类型——将 `HottPath<Int>(7, 7)` 值赋给 `Int` 绑定会以 `error<E400>: Type mismatch` 报错失败：

```verum
mount core.math.hott.{HottPath, refl};

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p: HottPath<Int>(7, 7) = same_value(7);
}
```
:::

## Sigma 类型（依赖对） {#sigma-types-dependent-pairs}

```verum
// 一个长度作为 Sigma 对第一分量的向量。
type Vec is n: Int, data: [Int; n];

// 定长数组 `[Int; n]` 没有原地 `.push` 方法；
// 改变长度的操作需要返回一个由新数组支撑的新 Sigma 对，
// 或者使用带有长度精化的动态 `List<Int>`（`List<Int> { self.len() == n }`）。
type RefinedVec is n: Int, data: List<Int> { self.len() == n };

fn push(mut v: RefinedVec, x: Int) -> RefinedVec {
    v.data.push(x);
    (v.n + 1, v.data)
}
```

在 `type ... is` 位置使用 `name: Type` 语法会引入一个依赖绑定。第二个及后续分量可以引用前面出现的名称。

## Pi 类型（依赖函数） {#pi-types-dependent-functions}

```verum
// 返回类型依赖于编译期长度参数的函数。
fn replicate<T, N: meta USize>(x: T) -> [T; N] {
    [x; N]
}

// 调用方
fn main() {
    let xs: [Int; 10] = replicate(0);
    assert_eq(xs[0], 0);
}
```

定长数组类型 `[T; N]` 要求编译期 `meta N: USize` 长度参数，以便在静态阶段确定布局与边界；对于运行时决定的长度，请在动态尺寸集合上表达该不变量，例如 `List<T>{self.len() == n}`。

### Π 的两种表面语法形式 {#the-two-surface-forms-of-π}

Verum 允许你用两种等价的方式编写依赖函数。二者都会在内核中繁饰（elaborate）为同一个核心依赖函数（`Π`）类型。

**1. 值依赖的 `fn` 签名** —— 日常最常用的形式：

```verum
fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n] {
    [x; n]
}
```

**2. `requires` / `ensures` 契约子句** —— 当关系较复杂，或需要显式关联输入与输出时更为适用：

```verum
fn push<T: Clone>(v: &List<T>, x: T) -> List<T>
    ensures result.len() == v.len() + 1
{
    let mut out = v.clone();
    out.push(x);
    out
}
```

:::caution{title="不存在显式的 Pi 表面语法"}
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

type Matrix<R: meta Int, C: meta Int, T> is
    { data: [[T; C]; R] };

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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

标准库在 `core.math.hott` 中以 `HottPath` 为名提供这些定义——上方概念签名中为便于阅读而写作 `Path`。`@builtin_refl`、`@builtin_sym` 与 `@builtin_transport` 内建原语均会降级为 `CubicalExtended` VBC（Verum 字节码）操作码族，并会依据各自的路径相等性签名接受类型检查，因此在期望 `Int` 等无关类型的位置返回或绑定 `HottPath` 将被拒绝并报 `error<E400>`。

## 区间类型 {#interval-type}

内置立方区间在 `core.math.hott` 中声明为 `public type I is @builtin_interval;`（即路径的定义域，具有端点 `i0` 和 `i1` 以及连续的德摩根代数（De Morgan algebra）结构）。其区间操作位于 `core.math.cubical` 中：

```verum
mount core.math.hott.I;
type PathLike<A> is fn(i: I) -> A;
// 其中 p(i0) = a 且 p(i1) = b
```

原始操作（`core.math.hott` / `core.math.cubical`）：
- `i0, i1` —— 两个端点（`core.math.hott` / `core.math.cubical`）。
- `meet(i, j)` —— 最小值（`core.math.cubical`，封装了 `@builtin_interval_meet`）。
- `join(i, j)` —— 最大值（`core.math.cubical`，封装了 `@builtin_interval_join`）。
- `rev(i)` —— 反转 `1 - i`（`core.math.cubical`，封装了 `@builtin_interval_rev`）。

## 高阶归纳类型 {#higher-inductive-types}

高阶归纳类型（HIT）允许你声明**路径构造器**——不仅是值，还有值之间的等式。

`grammar/verum.ebnf` 规定了简洁的范围端点形式（`= a..b`），`core/math/hott.vr` 中的 `S1` 和 `Susp` 均采用此形式：

```verum
type S1 is
    | base
    | loop_path() = base..base;          // 从 base 到 base 的路径

type Susp<A> is
    | north
    | south
    | merid(a: A) = north..south;
```

实际运行的解析器（`verum_fast_parser`）还接受一种对应 `HottPath<C>(a, b)` 的**类型注解形式**（用于 `core/math/hott.vr` 中的 `Pushout`）：

```verum
type Pushout<A, B, C>(f: fn(C) -> A, g: fn(C) -> B) is
    | inl(a: A)
    | inr(b: B)
    | push(c: C): HottPath<Pushout<A, B, C>(f, g)>(inl(f(c)), inr(g(c)));
```

两种形式都会降级为变体上相同的 `PathConstructor` 元数据，并且二者均支持在构造器上携带单元、元组和记录载荷。变体名称可以取自 Verum 的关键字空间（如 `loop`、`merid` 等）——变体构造器生活在独立命名空间中，绝不会与保留标识符冲突。

对 HIT 进行模式匹配时，必须同时处理点构造器和路径构造器（由编译器检查其相干性）。

## 单价性（计算性） {#univalence-computational}

Verum 的立方正规化器（cubical normaliser）实现了**计算单价性（computational univalence）**——类型之间的等价会成为它们之间的路径，而沿该路径的传输（transport）在操作语义上直接可执行。

`ua` 被公理化为一条 Verum 公理（标准的单价性公设），位于 `core/math/hott.vr`：

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B);
```

由于它是公理而非元内建原语，任何对 `ua` 的使用对下游可信边界工具都是可见的。有了具体等价之后，便可以沿其传输：

```verum
// 现在我们可以沿等价传输一个值：
let p: HottPath<Type>(A, B) = ua(e);
let b: B = transport(p, a);
// 立方正规化器会直接计算 transport 的结果——
//   transport(ua(e), x)       ↦ e.forward(x)
//   transport(sym(ua(e)), x)  ↦ e.inverse(x)
//   transport(refl, x)        ↦ x
// ——因此不存在运行时代理；等价在计算过程中
// 由 verum_types::cubical 与 verum_smt::cubical_tactic 中的立方归约规则直接消去。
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
- **HoTT 风格推理**：商类型（quotient types）、局部化（localisations），以及在等价意义下表述的代数结构。

## 何时不使用 {#when-not-to}

- 普通的 CRUD 代码。精化类型通常已经足够。
- 初次阅读或上手 Verum。请先从精化类型开始，有明确需求时再升级到依赖类型。

## 张量——静态与运行时形状 {#tensors-shape-in-the-type}

Verum 将编译期形状追踪与运行时定形的 N 维张量计算划分到三个层面：

1. **语言级 CPU 张量字面量**（`tensor<D1, D2> Float32 { ... }`）——具体维度范围由编译器直接追踪，在执行前标记广播（broadcasting）不匹配（请参阅**[张量类型](/zh/docs/language/tensor-types)**）。
2. **编译期定形的数组与矩阵**（`[T; N]`，以及 `core.math.linalg` 中的 `StaticVector<T, N>` 和 `StaticMatrix<T, M, N>`）——维度是 `meta` 参数（`N: meta USize`），用户代码可以构建由 `Shape: meta [USize]` 参数化的静态定形包装器。
3. **运行时定形的 N 维张量**（`core.math.tensor`）——`public type Tensor<T> is DynTensor<T>;` 接收单个元素类型参数，并暴露自由函数操作（`matmul`、`transpose`、`permute`、`softmax`、`reshape`）在运行时动态校验形状。

基于 `core.math.tensor.Tensor<T>` 的缩放点积注意力内核使用这些运行时定形的自由函数：

```verum
mount core.math.tensor.{Tensor, matmul, permute, softmax};

fn attention(
    q: &Tensor<Float>,   // 形状 [B, H, L, D]
    k: &Tensor<Float>,   // 形状 [B, H, L, D]
    v: &Tensor<Float>,   // 形状 [B, H, L, D]
) -> Tensor<Float> {
    let kt = permute(k, &[0, 1, 3, 2]);          // [B, H, D, L]
    let scores = matmul(q, &kt);                 // [B, H, L, L]
    let probs = softmax(&scores, 3);             // 在最后一轴做 softmax
    matmul(&probs, v)                            // [B, H, L, D]
}
```

当希望跨自定义 N 阶包装器静态检查形状不变量时，可使用规范的 `name: meta Type` 语法对包装器类型进行参数化，并附加 `where meta` 约束：

```verum
meta fn shape_product(dims: &[USize]) -> USize {
    let mut acc: USize = 1;
    for d in dims { acc = acc * *d; }
    acc
}

type ShapedTensor<T: Numeric, Shape: meta [USize]> is {
    inner: Tensor<T>,
};

fn reshape_static<
    T: Numeric,
    OldShape: meta [USize],
    NewShape: meta [USize],
>(t: &ShapedTensor<T, OldShape>) -> ShapedTensor<T, NewShape>
    where meta shape_product(&OldShape) == shape_product(&NewShape)
{
    ShapedTensor { inner: reshape(&t.inner, &NewShape) }
}
```

## 综合示例——形状安全的矩阵 API {#worked-example-a-shape-safe-matrix-api}

```verum
type Matrix<R: meta Int, C: meta Int, T: Numeric> is
    { data: [[T; C]; R] };

fn zeros<R: meta Int, C: meta Int, T: Numeric>() -> Matrix<R, C, T> {
    Matrix { data: [[T.zero(); C]; R] }
}

fn identity<N: meta Int, T: Numeric>() -> Matrix<N, N, T> {
    let mut m = zeros<N, N, T>();
    for i in 0..N { m.data[i][i] = T.one(); }
    m
}

fn mul<A: meta Int, B: meta Int, C: meta Int, T: Numeric>(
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

形状错误会表现为类型不匹配，而不是运行时 `DimensionError`。关于 `core.math.linalg` 中的 `StaticMatrix<T, M, N>` 以及 `core.math.tensor` 中运行时定形的 `DynTensor<T>` / `Tensor<T>`，请参阅 **[实践指南 → 形状安全张量](/zh/docs/cookbook/shape-safe)**。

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