---
sidebar_position: 18
title: "表述卫生性"
description: "Verum 文档：表述卫生性。"
locale: "zh"
canonicalId: "verification/articulation-hygiene"
canonicalSha256: "adb2182ea3755c0d"
slug: "/zh/docs/verification/articulation-hygiene"
---

# 表述卫生性 {#articulation-hygiene}

> Verum 中的每一个“自指（self-X）”表层结构均可分解为 `(Φ, Φ^κ, t)`，其中
> Φ 为显式自函子（endofunctor），Φ^κ 为其 κ 次迭代，t 为终对象或不动点对象。
> 这一深度见证（depth witness）在编译期阻断了 Yanofsky 悖论模式，
> 无需针对单个悖论设计特例技巧。

表述卫生性（Articulation Hygiene）是内核 [`K-Refine`](trusted-kernel.md) 深度检查的表层语法伴侣。`K-Refine` 在 CoreTerm 层强制执行严格的 M-迭代深度分层，而表述卫生性则将同一纪律提升至 Verum 的表层语法：每一个递归类型、余递归观测、HIT 路径胞腔（path-cell）、递归函数或携带 `self` 的协议体，都必须允许一个 `(Φ, κ, t)` 分解，其中 Φ 为显式自函子，κ 为深度见证。

本页对 [VVA](../architecture/verification-pipeline.md) §13 具有规范约束力。

---

## 快速开始 {#quick-start}

使用互异的名义包装类型保留概念边界，避免将独立的层级（strata）坍缩为原始整数：

```verum
/// Distinct domain types keep conceptual layers explicit instead of collapsing them to raw Ints.
type LayerRank is (Int);
type StratumRank is (Int);

fn describe_coordinate(layer: LayerRank, stratum: StratumRank) -> Text {
    f"L{layer.0}/S{stratum.0}"
}

fn main() {
    let coord = describe_coordinate(LayerRank(2), StratumRank(1));
    assert_eq(coord, "L2/S1");
    print(f"articulation-hygiene coordinate = {coord}");
}
```

## 1. 原则 (NO-19) {#1-principle-no-19}

该卫生性原则是一条单一的重写定律：

> **NO-19.** 每一个反身命名自身的 Verum 表层形式（`Self`、`This`、`Same`、`Own`、构造器参数中出现的类型自身名称、`@recursive` / `@corecursive` 标记、HIT 的路径胞腔变体、元编程内部的 quote 语法）都必须可归约为三元组 `(Φ, Φ^κ, t)`，其中：
>
> - **Φ** 是载体范畴上的*显式*自函子；
> - **Φ^κ** 是其 κ 次迭代，其中 κ 为确定的序数（1、ω、ω^op、…）；
> - **t** 是经该迭代到达的*具名*终对象或不动点对象。

该三元组是一个*深度见证*：`(Φ, κ, t)` 的存在意味着自指经过了确定步数的 M-迭代，内核从而可以拒绝任何会强迫 `dp(self) ≥ dp(carrier) + 1` 的反身用法。这正是 [Yanofsky 2003](https://arxiv.org/abs/math/0305282) 所证明的通用悖论模式所需的精确不等式；在表层将其阻断，即可一举消除 Russell、Curry、Cantor、Burali-Forti、Tarski、Lawvere、Girard、Gödel 式对角线、Löb、Grelling–Nelson 等所有悖论。

Verum 在此处于两个极端之间：

- **Coq / Lean / Agda**：通过对归纳构造器实施严格正性检查（strict positivity check）来禁止非直谓性（impredicativity），随后对剩余问题逐案打补丁（Coq 的 `Set` 非直谓 `Prop` 开关、Lean 的商公理可靠性证明、Agda 的 `--without-K`）。每个系统都内化了一套*各不相同*的悖论阻断机制。
- **Haskell / OCaml**：完全不阻断悖论（如果 `forall a. a` 有居民，System F 允许 Russell 类型；可靠性来自运行时）。

Verum 的立场是：用一条单一规则（`K-Refine` 及其表层提升“表述卫生性”）同时消除所有悖论模式，其实现成本以 §13.2 分解表的规模为上界——仅八行。

---

## 2. 卫生性表 (§13.2) {#2-the-hygiene-table-13-2}

| 表层形式 | 分解 `(Φ, κ, t)` |
|---|---|
| `Self`（协议体中） | `(Id, 1, receiver_object)` |
| `Self.Item` | `(AssocProj<Item>, 1, receiver_type)` |
| `@recursive fn f(... -> Self) ...` | `(unfold_f, ω, fix_f)` |
| 可变 `&mut self` | `(Id_via_write, 1, current)` |
| 归纳 `type T is Base \| Rec(T)` 中的 `Rec(...)` | `(T_succ, ω, least_fp)` |
| 余归纳 `type Stream<A> is coinductive { ... }` | `(T_prod_A, ω^op, greatest_fp)` |
| 带有 `Loop() = Base..Base` 的 HIT `S1` | `(loop_action, ω, base)` |
| Quote `quote { expr }`（元编程） | `(Meta_lift, 1, expr_ast)` |

**解读三元组。** 每个三元组均应读作：该表层形式表示将 Φ 迭代 κ 次作用于 t。

- `(Id, 1, receiver_object)` —— 平凡分解：协议体中的 `self` 即对恒等函子应用一次后的接收者。
- `(T_succ, ω, least_fp)` —— 归纳类型是*后继函子* `T_succ(X) = Base + Rec(X)` 的最小不动点，从 `Base` 出发经 ω 次迭代到达。
- `(T_prod_A, ω^op, greatest_fp)` —— 余归纳类型是 `T_prod_A(X) = A × X` 的*最大*不动点（ω^op = 逆极限构造）。
- `(loop_action, ω, base)` —— HIT 路径胞腔变体 `Loop() = Base..Base` 表示闭路 `Loop : base = base` 经过 ω 次迭代后的作用。
- `(Meta_lift, 1, expr_ast)` —— 在元系统中引用表达式是对语法到 AST 提升函子 `Meta_lift` 的一次应用。

这些分解在两处发挥作用：**作为文档**，它们让读者理解每个结构的范畴学本质；**作为编译器纪律**，它们为内核提供了明确的值 κ，以便代入 `K-Refine` 的 `dp` 计算中。

---

## 3. 编译器强制执行 {#3-compiler-enforcement}

卫生性跨两个层级分阶段实施——一个用于呈现语料库画像的*报告器（reporter）*，以及一个将不可分解的自指转化为编译期错误的约束性*内核遍（kernel pass）*。

### 3.1 审计报告器 {#3-1-the-audit-reporter}

```bash
verum audit --hygiene
verum audit --hygiene --format json   # CI 友好
```

报告器遍历当前项目清单目录下的所有 `.vr` 文件（不接受位置路径参数），检查类型与函数声明，并依据 §13.2 表格对每个自指表层形式进行分类。它是非约束性的——其目标是呈现语料库的卫生性画像，供作者审阅。

可识别的表层形式：

| 检测到的表层形式 | 卫生性类别 | 分解 |
|---|---|---|
| `type T is Base \| Rec(T)`（路径自指） | `inductive` | `(T_succ, ω, least_fp)` |
| `type Tree<A> is Branch(Tree<A>, Tree<A>)`（泛型自指） | `inductive` | 同上 |
| `type Stream<A> is coinductive { ... }` | `coinductive` | `(T_prod, ω^op, greatest_fp)` |
| `type S1 is Base \| Loop() = Base..Base`（路径胞腔变体） | `higher-inductive` | `(path_action, ω, base)` |
| `type X is (Y)`（新类型体） | `newtype` | `(Id, 1, base)` |
| `@recursive fn f(...) -> Self` | `recursive-fn` | `(unfold_f, ω, fix_f)` |
| `@corecursive fn g(...)` | `corecursive-fn` | `(corec_g, ω^op, fix_g)` |

递归遍历器在设计上是刻意保守的：它会下降穿透 `TypeKind::{Path, Generic, Tuple, Array, Slice, Function, Reference, DependentApp, PathType}`，从而能够检测到穿过任何嵌套类型位置的递归，但它不会跟踪类型别名。朝此方向的保守性（漏报）是可以接受的；反向的保守性（误报）则会阻断合法代码。

**输出示例：**

```text
Articulation Hygiene factorisations 
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 7 self-referential surface(s) across 5 hygiene class(es):

  ▸ coinductive  factorisation=(T_prod, ω^op, greatest_fp)
    · Stream  —  src/lib.vr

  ▸ corecursive-fn  factorisation=(corec_g, ω^op, fix_g)
    · naturals  —  src/lib.vr

  ▸ higher-inductive  factorisation=(path_action, ω, base)
    · S1  —  src/lib.vr

  ▸ inductive  factorisation=(T_succ, ω, least_fp)
    · Nat  —  src/lib.vr
    · IntList  —  src/lib.vr
    · Tree  —  src/lib.vr

  ▸ recursive-fn  factorisation=(unfold_f, ω, fix_f)
    · ackermann  —  src/lib.vr
```

JSON 输出以 `schema_version: 1` 镜像相同数据，用于确定性的 CI 消费。

### 3.2 严格卫生性门控 {#3-2-the-strict-hygiene-gate}

```bash
verum audit --hygiene-strict
verum audit --hygiene-strict --format json
```

严格门控将卫生性检查从建议性报告提升为约束性的 CI 失败门控。它会遍历项目清单目录下的所有 `.vr` 文件并检查函数体：

1. 带有 `self` 接收者参数的方法（其中 `self` 以及诸如 `Self.Item` 或 `&mut self` 等关联投影由外围声明合法绑定）予以放行。
2. 自由函数会跨其表达式树递归检查原始的、未分解的 `self` 出现位置。
3. 自由函数体内的任何原始 `self` 均会以错误码 `E_HYGIENE_UNFACTORED_SELF` 报告，使 `verum audit --hygiene-strict` 以非零退出码退出。

在 CI 中启用严格卫生性时，未分解的 `self` 引用会由机制阻断构建；`--hygiene` 则跨归纳、余归纳、HIT、新类型、递归和余递归表层提供配套的建议性画像。

---

## 4. 实战示例 {#4-worked-examples}

### 4.1 `Nat`——典范归纳类型 {#4-1-nat-the-canonical-inductive}

```verum
public type Nat is Zero | Succ(Nat);
```

报告器分类：`inductive`，分解为 `(T_succ, ω, least_fp)`。后继函子 `T_succ(X) = 1 + X` 从 `Zero` 出发在 ω 次迭代处取得最小不动点——这正是将 ℕ 构造为 maybe-单子始代数的经典方式。

用 `K-Refine` 术语表述：`dp(Nat) = 1`（超出其构造器所在宇宙一步 M-迭代），因此任何关于 `Nat` 的谓词都必须满足 `dp(P) < 2`——即 `P` 位于宇宙层级 ≤ 1。像 `Nat.eq` 这样的谓词位于宇宙 0，满足该不等式；而对角谓词 `λ n. ¬(P_n n)`（Russell 式）会将 `dp(P)` 推过阈值，从而遭到拒绝。

### 4.2 `Stream<A>`——典范余归纳类型 {#4-2-stream-the-canonical-coinductive}

```verum
public type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};
```

报告器分类：`coinductive`，分解为 `(T_prod, ω^op, greatest_fp)`。函子 `T_prod_A(X) = A × X` 的最大不动点是逆极限——归纳情况的范畴对偶。生产率（productivity，即每个观测步骤均终止）是 `K-Refine` 的余递归一侧。

### 4.3 `S1`——圆（HIT） {#4-3-s1-a-circle-hit}

```verum
public type S1 is Base | Loop() = Base..Base;
```

报告器分类：`higher-inductive`，分解为 `(path_action, ω, base)`。路径胞腔变体 `Loop() = Base..Base` 表示闭路在载体上的作用——这正是将高阶归纳类型（HIT）与普通归纳类型区分开来的同伦论内容。分解中的 κ = ω 表明允许闭路作用的任意有限次迭代（在同伦意义下 `Loop ∘ Loop ∘ Loop = Loop`）。

### 4.4 `@recursive` 与 `@corecursive` 函数 {#4-4-recursive-and-corecursive-functions}

```verum
@recursive
public fn ackermann(m: Int, n: Int) -> Int { ... }

@corecursive
public fn naturals() -> Stream<Int> { ... }
```

`@recursive` 分解为 `(unfold_f, ω, fix_f)`——函数向其不动点的显式展开。`@corecursive` 对偶地分解为 `(corec_g, ω^op, fix_g)`。该属性是供报告器分类的表层标记；内核遍会额外检查函数体内部的终止性 / 生产率。

---

## 5. 与其他系统的关系 {#5-relation-to-other-systems}

| 系统 | 阻断 Yanofsky 悖论模式的方式 |
|---|---|
| Coq | 对 `Inductive` 实施严格正性检查；非直谓 `Prop` 开关；逐公理可靠性审查（良基递归使用 `Acc`）。 |
| Lean 4 | 严格正性检查；商公理可靠性内建于内核；无非直谓 `Type`。 |
| Agda | `--without-K` 标志；正性检查器；无非直谓性；可选的带尺寸类型（sized types）。 |
| Idris 2 | 定量类型论（Quantitative Type Theory）；全函数检查器拒绝非生产性余递归。 |
| F* | 带 SMT 消除的精化子类型；无内建 HIT 支持。 |
| Verum（本文） | 单一内核规则 `K-Refine`（`dp(P) < dp(A) + 1`）+ 作为其表层提升的表述卫生性。§13.2 表格是自指表层形式的*完整*枚举；每种形式都映射到一个三元组，内核可将其代入深度检查中。 |

Verum 所做的权衡是*以统一性换取广度覆盖*：单条规则涵盖所有悖论形态，代价是要求每个自指结构都必须在 §13.2 表中拥有条目。新的自指结构必须先扩展卫生性表，才能成为合法的表层语法。

---

## 6. 代码库中的源码位置 {#6-where-to-look-in-the-codebase}

| 表层接口 | 源码位置 |
|---------|--------|
| 报告器——`verum audit --hygiene` | `crates/verum_cli/src/commands/audit.rs`（`audit_hygiene_with_format`） |
| 严格门控——`verum audit --hygiene-strict` | `crates/verum_cli/src/commands/audit.rs`（`audit_hygiene_strict_with_format`），通过 `crates/verum_cli/src/commands/audit_gate.rs` 门控 |
| `E_HYGIENE_UNFACTORED_SELF` 诊断 | `crates/verum_cli/src/commands/audit.rs` |
| 表层形式回归套件 | `vcs/specs/L1-core/hygiene/articulation_hygiene_classes.vr` |
| 内核侧原语 | `crates/verum_kernel/src/{factorisation,depth,truncation}.rs` |

---

## 7. 实现界面——内核侧原语 {#7-implementation-surface-the-kernel-side-primitives}

表述卫生性纪律位于三个内核模块中（完整编目见 [内核模块映射](./kernel-module-map.md)）：

| 模块 | 职责 |
|--------|------|
| `verum_kernel::factorisation` | `FactorisationSystem` + `Factorisation` 数据类型、`is_orthogonal` 可判定谓词、`factorise` 算法构造器、`build_epi_mono_factorisation`（HTT 5.2.8.4）、`build_n_truncation_factorisation`（HTT 5.2.8.16）、`build_localisation_factorisation`（HTT 5.2.7.5）、`factorisation_uniqueness`、`closure_under_composition` |
| `verum_kernel::depth` | 有限 M-迭代深度 `m_depth(term)`（Diakrisis T-2f*）；序数值模态深度 `m_depth_omega(term) -> OrdinalDepth`（定理 136.T 超限分层）；将精化类型形成门控在 `md^ω(P) < md^ω(A) + 1` 上的内核规则入口 `check_refine_omega` |
| `verum_kernel::truncation` | n-截断 `τ_{≤n}`（Lurie HTT 5.5.6），用于 `(loop_action, ω, base)` HIT 路径胞腔分解 |

§1 中的 `(Φ, κ, t)` 三元组直接对应于：
- `Φ` ↔ 一个 `FactorisationSystem.left_class_name` / `Factorisation.left_factor` 类生成元，
- `κ` ↔ 一个 `OrdinalDepth` Cantor 范式值，
- `t` ↔ 一个 `truncation::Truncation` 记录（携带 `level: Ordinal`）。

CLI 的 `verum audit --hygiene` 与 `--hygiene-strict` 遍是遍历项目声明的 AST 遍历器，它们会使用 `E_HYGIENE_UNFACTORED_SELF` 拒绝未分解的原始 `self` 引用（独立于内核内的 `verum_kernel::{factorisation, depth, truncation}` 原语）。

## 8. 延伸阅读 {#8-further-reading}

- [内核模块映射](./kernel-module-map.md) —— 本纪律所使用内核模块的完整清单。
- [可信内核](./trusted-kernel.md) —— `K-Refine` 规则及其元理论。
- [立方 / HoTT 入门](./cubical-hott.md) —— HIT 路径胞腔，即 `(loop_action, ω, base)` 分解的来源。
- [框架公理](./framework-axioms.md) —— 受公理约束的表层结构如何与卫生性检查交互。
- [反射塔](./reflection-tower.md) —— 卫生性纪律所依附的、基于 MSFS 的元可靠性层。
- Yanofsky N.S. 2003. *A Universal Approach to Self-Referential Paradoxes, Incompleteness and Fixed Points.* Bulletin of Symbolic Logic 9(3):362–386. <https://arxiv.org/abs/math/0305282>
