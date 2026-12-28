---
sidebar_position: 6
title: 立方类型论与 HoTT
description: "Verum 文档：立方类型论与 HoTT。"
locale: "zh"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/zh/docs/verification/cubical-hott"
---

# 立方类型论与 HoTT {#cubical-type-theory-and-hott}

Verum 的类型系统包含一个**立方（cubical）**片段——路径类型、高阶归纳类型与计算性单值性（computational univalence）。这使其能够进行普通 SMT 无法表达的等式推理。

:::caution{title="运行路径操作"}

字节码解释器可以在区间的任一端点处对自反路径求值。对于整数点，下面这个函数返回 `54`。

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

如果该点本身是一个函数，在解释器中调用路径应用的结果会引发错误：`callable ownership requires a declared function carrier`。在原生 AOT 降级（`crates/verum_codegen/src/llvm/instruction.rs`）中，`CubicalSubOpcode::PathRefl` 直接降级为原生 IR（`lower_value_identity`），而 `CubicalSubOpcode::PathApp` 则在 LLVM 降级期间通过 `LlvmLoweringError::unsupported` 显式失败，而不是发射未解析的链接符号。

源码检查器会审查 `@builtin_*` 表达式的操作数（包括闭包体内部）。它会追踪结果可能带出调用方的借用。例如，将 `@builtin_refl(&x)` 作为指向局部变量 `x` 的引用返回会被拒绝。

源码检查器仍可能接受将 `HottPath<Int>(2, 5)` 类型的输入作为 `HottPath<Int>(5, 2)` 类型的结果。对称性证明需要反转该路径。
:::

函数 `core.math.hott.happly<A: Copy, B>(f, g, p, x)` 接收两条函数之间的路径并在类型为 `A` 的点 `x` 处对其进行应用。对路径求值可能会反复使用该点。`Copy` 约束防止独占引用通过结果被复制。

`core.math.cubical.Square<A>` 的参数以四个角点 `a00, a01, a10, a11` 起始。顶边从 `a00` 到 `a01`，底边从 `a10` 到 `a11`，左边从 `a00` 到 `a10`，右边从 `a01` 到 `a11`。源码检查器在此边界上会接受反向边。

## 快速开始 {#quick-start}

使用来自 `core.math.hott` 的自反路径构造器（`refl(x)`）构造见证 `HottPath<T>(x, x)` 的路径：

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## 为何采用立方类型论 {#why-cubical}

传统的相等关系通常分为两类：
- **命题相等（Propositional）**：`a == b` 是一个命题；证明生活在独立的宇宙层级中。
- **定义相等（Definitional）**：当 `a ≡ b` 归约到同一范式时成立；粒度过粗。

**路径相等（Path equality）**则更胜一筹：`HottPath<A>(a, b)` 是类型 `A` 中从 `a` 到 `b` 的一条*连续路径*。路径可以复合、求逆并传输（transport）值——而且它们具有计算性，意味着 `transport refl x` 确实会直接归约到 `x`。

## 路径类型 {#path-types}

标准库中的 `core/math/hott.vr` 声明了该类型及其引入/消去形式。以下是规范签名——编译器通过 `verum_vbc::codegen::expressions::try_compile_builtin` 中的 `@builtin_refl` / `@builtin_transport` / `@builtin_sym` / `@builtin_trans` 分支，将每个 `@builtin_*` 绑定到相应的 `CubicalExtended` VBC（Verum 字节码）子操作：

```verum
// 类型 A 中从 a 到 b 的路径。概念上是从区间 [0, 1] 到 A 的函数，
// 满足 p(i0) = a 且 p(i1) = b。
public type HottPath<A>(a: A, b: A) is @builtin_path;

// 自反性
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// 逆路径（对称性）
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// 路径拼接（传递性）
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

`@builtin_path` 声明绑定一个载体类型与两个端点。两个端点类型在声明模块中都必须解析为该载体类型。透明类型别名可用于命名该载体。

这两种形式都会到达各自的代码生成分支，并发射对应的 `CubicalExtended` 子操作。类型检查器接受 `builtin_` 命名空间；降级（lowering）过程必须保留所选定的操作。

## 区间 `I` {#the-interval-i}

`core.math.hott` 提供了两个闭端点 `i0` 与 `i1`。反转操作交换二者。交（meet）选取较小端点，并（join）选取较大端点。上述所有操作均接收类型为 `I` 的坐标。

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` 比较两个端点并返回 `Bool`。

## 传输（Transport） {#transport}

传输操作沿着一条类型级别的路径移动值：

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

关键性质：`transport(refl(A), x) ≡ x` 在定义上直接归约。沿着非 `refl` 路径的传输会执行该路径所编码的计算——对于单值性路径而言，这就是等价函数本身。

## 高阶归纳类型 {#higher-inductive-types}

高阶归纳类型（HIT）允许定义路径构造子：

```verum
// 圆周：一个基点与一条非平凡回路。
type Circle is
    | Base
    | Loop() = Base..Base;

// 区间：两个端点与一条连接它们的路径。
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// 命题截断：任意两个元素之间均路径相等。
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

对 HIT 进行模式匹配时必须同时处理值构造子与路径构造子；编译器会检查一致性。

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## 计算性单值性 {#computational-univalence}

单值性公理指出：*类型等价蕴含类型相等*。Verum 的立方范式化器（cubical normaliser）以计算的方式实现了这一点。`ua` 在 `core/math/hott.vr` 中被声明为一条 Verum 公理：

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

由于 `ua` 在 `core/math/hott.vr` 中声明时未附带 `@framework(...)` 属性，因此不会被 `verum audit --framework-axioms`（该工具枚举带有 `@framework` 注解的声明）报告。给定一个具体等价 `e`，沿着 `ua(e)` 的传输会按立方范式化器的规则进行归约（实现于 `verum_smt/src/cubical_tactic.rs`）：

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

具名内核在 `crates/verum_kernel/src/support.rs::normalize_core` 中实现了基于自反性的普通 `Transport` 与自反性 `PathOver` 归约。这些规则不确立完整的 Kan-纤维化（Kan-fibrancy）义务。

原始具名 `CoreTerm::HComp` 与 `CoreTerm::Glue` 会被拒绝，并触发 `UnsupportedCubical` 错误。它们的语法仅为诊断信息而保留，但无论定型还是范式化都不会将变量名解释为面证据（face evidence），也不会为任意 `CoreTerm::HComp` 或 `CoreTerm::Glue` 项赋予通用规则。仅靠抽象导出的规则模式或目录条目并不能确立具名内核对它们的接纳。

`crates/verum_kernel/src/cofibration.rs` 中的面代数（face algebra）提供了典范的有限并、交、蕴含与端点限制。其不可变范式会消除矛盾、重复子句以及被吸收的子句。验证解析器仅在依据显式作用域检查完所有提及的维度（包括在化简过程中消去的维度）之后，才会降级到该共享代数中。这仅检查面公式本身；并不会消解立方项的其余义务。特别是，`(i = 0) ∨ (i = 1)` 并不等同于整个区间。

`crates/verum_kernel/src/interval.rs` 提供了一个独立的 De Morgan 区间代数：端点、维度、交、并、对合（involution）与代换。其典范表达式保留了 `i ∧ ~i ≠ 0` 与 `i ∨ ~i ≠ 1`；将区间视为布尔值会破坏立方推理的合法性。端点投影将区间表达式映射至共享面代数。`Context::extend_dimension` 与 `Context::check_interval` 在 `crates/verum_kernel/src/ctx.rs` 中检查一个独立的维度命名空间。`Context::assume_face` 添加作用域面假设；`entails_face` 检查覆盖度，而 `intervals_equal` 在假设的每个析取支下检查区间相等性。自由维度保留其完整的 De Morgan 结构：仅在端点处一致是不够的。即便在矛盾假设下，作用域错误仍会被拒绝。面上的通用区间代换与端点投影可交换。

独立于原始 `CoreTerm::Glue`，`crates/verum_kernel/src/total_glue.rs` 针对有界 `Pi`/`Sigma`/`Path` 片段（每个输入至多 256 个 AST 节点、嵌套深度至多 16、空公理注册表且封闭宇宙层级匹配）提供了**派生的严格粘合规则（derived strict-Glue rules）**：

- **全覆盖面（`GlueIndex` / `TotalGlue`）：** `GlueIndex::introduce` 在非矛盾的 `Context` 中检查蕴含面上的严格同构（`f : T → A`、`g : A → T`，以及定义性的截面、收缩与三角一致性），返回经检查的 `Sigma`-图见证，其 `TotalGlue::unglue` 与 `GlueIndex::unglue_function` 通过常规 `Pi`/`Sigma`/`Path` 判定回放。`GlueIndex::unglue_from_equivalence` 在推导 `T → A` 之前，对照严格定义路径校验特化 `GlueEquivalence` 的每个字段（`forward`、`backward`、`fwd`、`bwd` 以及嵌套的 `GlueHalfAdjoint` `proof`）。
- **有限偏覆盖（`GlueCover` / `PartialGlue`）：** `GlueCover::introduce` 检查全局载体、基空间以及覆盖作用域面的有限面墙系统（总计至多 8 条子句、每条子句至多 16 个文字），验证精确的面墙覆盖性以及在每个非空面墙交集上纤维、双向映射与点的两两重叠一致，并支持全局投影（`project`）、单墙限制（`restrict`）、区间重索引（`reindex`）、参数抽象（`unglue_function`）以及带有可回放 `GlueAgreement` 路径的项实例化（`instantiate`）。

区间表达式并非纤维化宇宙（fibrant universe）中的普通项。这些派生的严格粘合规则仅覆盖有界 `Pi`/`Sigma`/`Path` 片段中的严格同构；它们不提供通用的立方路径绑定器、通用的 `HComp` Kan 复合、任意依赖等价，也不为原始 `CoreTerm::Glue` 或 VBC 运行时值提供定型与归约规则。

具名项 `Transport(p, x)` 要求 `p : Path(Type(u), A, B)` 与 `x : A`，并返回 `B` 类型的项。仅当 `p` 范式化为 `Refl(A)` 时，它才归约到 `x`。中性路径（neutral paths）保持显式状态。诸如 `i1`、`true` 或 `1` 等局部名称不具有计算权威性。序列化的具名项使用带有 `path` 与 `value` 字段的 `Transport` 标签；带有正则性（regularity）参数的旧版 `Transp` 载荷会被拒绝。

此操作并不实现广义的立方 `transp`。广义 `transp` 需要带类型的区间以及在指定面上的常值性判断，详见 [Cubical Agda transport 规则](https://agda.readthedocs.io/en/latest/language/cubical.html#transport)。具名内核不提供该判断。其自反性规则属于普通恒等消去规则，不可将其表述为 Cubical Agda 中的定义相等。

对于 `PathOver(M, p, x, y)`，具名内核需要证据 `p : Path(B, a, b)`、类型族 `M : B → U` 以及端点 `x : M(a)` 与 `y : M(b)`。路径类型注解不能替代路径证据。`PathOver(M, Refl(a), x, y)` 归约为齐次路径 `Path(M(a), x, y)`。非自反中性环路两端点重合不足以授权此归约。这是 [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf) 中描述的依赖路径的自反特例。在路径一致性证据得到检查之前，高阶归纳消去仍然处于拒绝状态；请参阅[当前限制](/zh/docs/architecture/verification-pipeline#current-limitations)。

## Cubical Agda 清单 {#cubical-agda-inventory}

导出的 `verification/external/agda/KernelSoundness.agda` 描述了语法并列出了受支持的规则名称及省略项。Agda 的立方模式可以检查这些声明。该产物不包含针对 Verum 检查器的传输、复合或粘合推导。在需要边界证据的地方，原生检查器会拒绝 `HComp` 与 `Glue`。CLI 回放支持运行 Lean、Coq 与 Isabelle。[外部证明器验证](/zh/docs/architecture/external-prover-verification)

应用场景：
- **商类型（Quotient types）**：将 `Q = A / R` 表达为 HIT，证明其泛性质，并在计算中直接使用它。
- **效应编码（Effect encodings）**：将自由单子（free monads）与效应处理器表达为程序片段之间的等价。
- **数学形式化**：在群、环、范畴等“等价”与“相等”不应分道扬镳的领域中进行形式化。

## 证明擦除 {#proof-erasure}

立方机制会在 VBC 代码生成阶段被**擦除**（`verum_compiler::phases::proof_erasure`）。路径、传输以及 HIT 路径分支都会被编译为恒等操作或透传操作。你的代码以全速运行；类型体系仅作为编译期工具存在。

## `Equiv<A, B>` {#equiv}

等价是指一个函数 `A → B` 配上双边逆以及完整的 HoTT 一致性包。标准库的 `core/math/hott.vr` 将该类型声明为：

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

该记录类型存储了四个独立的纯函数值。在 `core.math.hott` 内部，`(e.forward)(a)` 将存储在 `e.forward` 中的函数应用于 `a`。外部导入模块无法读取这些私有字段。`proof` 字段携带拟逆（quasi-inverse）见证 `IsEquiv<A, B>`。

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT 一致性 —— 证明 f(g(f(a))) = f(a) 的两种方式一致 */
};
```

在 `core.math.hott` 内部构造时需要提供全部四个函数以及证明记录。字段类型允许这四个函数独立提供。

## 立方策略 {#tactics-for-cubical}

文法在其 `tactic_name` 产生式中公开了三个立方专用策略：`cubical`、`category_simp` 与 `category_law`，外加下降验证器（descent verifier）`descent_check`。

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` 会调度至立方范式化器（`verum_smt::cubical_tactic`），它对 `CubicalNorm` 上的 `lhs == rhs` 等式进行范式化——涵盖路径归约（上述八条规则）以及沿着 `refl` / `ua(e)` / `sym(ua(e))` 的传输范式化。通用的 HIT 路径分支一致性检查与 `Glue` / `Unglue` 归约尚未在 `verum_smt::cubical_tactic` 中实现（派生的严格 Glue 规则另行位于 `verum_kernel::total_glue` 中）。

具体路由逻辑参见 `verum_smt/src/cubical_tactic.rs`。

## 局限性 {#limitations}

- 立方片段中的**可判定相等性**并非普遍成立；某些路径目标需要显式编写证明项，而不能使用 `by auto`。
- **HIT 模式匹配**要求为路径构造子的分支提供一致性证明——当义务属于语法层面时编译器会自动消解，否则会要求用户提供证明。
- **性能**：对于大量使用商类型的代码，编译期的立方归约可能会很耗时。缓存机制有助于缓解此问题。
- **随附标准库接口报告 `Unit`。** 上述声明在你自己手写时均可正常工作——局部定义的 `type MyPath<A>(a, b) is @builtin_path;` 及其 `@builtin_refl` 构造子能够编译并运行。但调用**已归档（ARCHIVED）**的声明则不行：`mount core.math.hott.{refl}; let x: Int = refl(7);` 会报错 `expected 'Int', found 'Unit'`，表明归档产物未能保留 `refl` 所声明的返回类型。本页所述及的其他一切——公理、范式化器、子操作——均真实存在并经过检查。

## 适用场景 {#when-to-use}

- 形式化代数结构（群、幺半群、环）。
- 需要真正参与计算的商类型。
- 希望将其用作重写规则的效应或程序等价关系。
- 研究工作 —— 你所在领域中的 HoTT 应用。

对于绝大多数 Verum 代码——CRUD、协议、系统逻辑——精化类型与依赖类型已足够胜任。立方类型论随时待命，供你在需要时选用。

## 另请参阅 {#see-also}

- **[依赖类型](/zh/docs/language/dependent-types)** —— 表层的 Σ、Π 与路径；它们如何与语言的其他部分交织。
- **[证明](/zh/docs/verification/proofs)** —— 策略 DSL 以及可信内核在重新检查每个立方证明项中所起的作用。
- **[框架公理](/zh/docs/verification/framework-axioms)** —— 公设化那些机械化超出当前范围的外部 HoTT 相关结果（Lurie HTT ∞-意象、Baez–Dolan 一致性、Schreiber DCCT 超凝聚）。
- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)** —— 立方策略调度。
- **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)** —— 受支持的路径规则以及原生证明接纳的边界。
