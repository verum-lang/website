---
sidebar_position: 22
title: 立方类型论 / HoTT 原语目录
description: "Verum 文档：立方类型论 / HoTT 原语目录。"
locale: "zh"
canonicalId: "tooling/cubical"
canonicalSha256: "cd155daaf509088e"
slug: "/zh/docs/tooling/cubical"
---

# `verum cubical` — 立方类型论 + HoTT 原语目录 {#verum-cubical-cubical-type-theory-hott-primitive-catalogue}

Verum 是基础逻辑中立的：经典逻辑、立方类型论（cubical type theory）与同伦类型论（HoTT）均可按语料库开关共存。本页介绍立方 / HoTT 层的**带类型原语清单**——即内核负责检查、且证明在需要路径归纳、传输（transport）、粘合（glue）或单价性（univalence）时所引用的基础构造块。

## 快速开始 {#quick-start}

在可运行模块中使用 `core.math.hott` 构造类型为 `HottPath<T>(x, x)` 的自反见证 `refl(x)`：

```verum
mount core.math.hott.{HottPath, refl};

fn self_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = self_path("cubical");
    assert_eq(1 + 1, 2);
    print("tooling-cubical ok");
}
```

## 心智模型 {#mental-model}

立方类型论用**带类型路径**取代了命题相等。`A` 中从 `x` 到 `y` 的路径是一个类型为 `Path A x y` 的对象。函数以函子方式作用于路径（`ap`），路径可以求逆（`sym`）和复合（`trans`），而通用消去子（`J` / 路径归纳）则允许你将路径上的任意动机（motive）归约为自反情形。

在路径之上，立方层还增加了：

- **传输（Transport）**（`transp` / `coe` / `subst`）—— 沿一族类型线移动项。基础计算原语。
- **复合（Composition）**（`hcomp` / `comp`）—— 填充立方体；使路径在计算上表现良好的 Kan-fibrancy 结构。
- **粘合（Glue）**（`Glue` / `unglue`）—— 沿着某个面粘贴偏类型（partial types）。正是这一原语使**单价性具有构造性**。
- **单价性（Univalence）**（`ua : Equiv A B → Path U A B`）—— 等价的类型在宇宙 `U` 中相等。可从 `Glue` 构造性推导得到。

Verum 将这些作为单一的带类型目录提供；IDE / 文档 / CI 均消费同一份数据。

## 子命令参考 {#subcommand-reference}

```bash
verum cubical primitives [--category <C>] [--output plain|json|markdown]
verum cubical explain    <name>           [--output plain|json|markdown]
verum cubical rules                       [--output plain|json|markdown]
verum cubical face       <formula>        [--output plain|json|markdown]
```

### `primitives` {#primitives}

列出目录中的每个条目及一行语义摘要。`--category` 按概念分组过滤；有效值包括 `identity`、`path_ops`、`induction`、`transport`、`composition`、`glue`、`universe`。

```bash
$ verum cubical primitives
Cubical primitive catalogue (17):

  Name           Category       Semantics
  ────────────── ────────────── ────────────────────────────────────────────────────────────
  path           identity       Typed equality.  `Path A x y` is the type of paths from `x` to `y` in `A`.  ...
  path_over      identity       Heterogeneous path: equality between terms in fibres over a path.
  refl           identity       Reflexivity.  Identity path on `x`.
  sym            path_ops       Path symmetry; reverse direction.
  trans          path_ops       Path transitivity / composition.  ...
  ap             path_ops       Functorial action of a function on paths (congruence).
  apd            path_ops       Dependent functorial action — produces a `PathOver` rather than a flat `Path`.
  j_rule         induction      Path induction.  Eliminator for `Path` types — ...
  transp         transport      Transport along a line of types.  ...
  coe            transport      Coerce a term across a path of types.  ...
  subst          transport      Substitute `x` for `y` along `p`.  ...
  hcomp          composition    Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: ...
  comp           composition    Heterogeneous composition.  Dependent generalisation of `hcomp` — ...
  glue           glue           Glue at face φ.  The univalence-enabling primitive: ...
  unglue         glue           Destructor for glue terms — extract the underlying A-term.
  equiv          universe       Type of typed equivalences.  ...
  univalence     universe       Univalence.  Constructively derivable from `Glue`: ...

Total: 17 primitive(s).  Inspect a single entry with `verum cubical explain <name>`.
```

### `explain` {#explain}

输出单个原语的完整结构化文档：签名、语义、标准示例、其参与的计算规则，以及稳定的文档锚点。

```bash
$ verum cubical explain hcomp
hcomp — composition category
────────────────────────────────────────

Signature : hcomp {A: U} {φ: 𝔽} (u: I → Partial φ A) (a: A[φ ↦ u i0]) : A
Semantics : Homogeneous composition.  CCHM primitive that drives Kan-fibrancy: glue partial compositions across the cube to a fresh face.

Example:
    hcomp (λ i [(j = 0) → p i, (j = 1) → q i]) (refl A x i)

Computation rules:
  • hcomp-id-when-empty-system
      hcomp {φ = ⊥} u a ↪ a
  • hcomp-id-when-φ-equals-1
      hcomp {φ = ⊤} u a ↪ u i1 1=1

Doc anchor: #cubical-hcomp
```

别名映射：`transport` → `transp`、`ua` → `univalence`、`J` / `path_induction` → `j_rule`、`coercion` → `coe` 等。未知名称会返回非零退出码。

### `rules` {#rules}

完整的计算规则清单——目录中所记录的每一条归约规则。目录共收录了 **32 条标准规则**，涵盖同一性（`path-refl`、`path-J`、`path-J-refl-elim`）、路径运算（`sym-sym-id`、`sym-refl`、`trans-assoc`、`ap-trans`、`apd-refl`）、传输（`transp-const`、`transp-fill`、`coe-uncurry`、`subst-refl`）、复合（`hcomp-id-when-empty-system`、`comp-collapses-to-hcomp`）、粘合（`glue-on-true-face`、`glue-on-false-face`、`glue-equiv`、`unglue-glue`）、等价（`equiv-id`、`equiv-trans`、`equiv-sym`）以及单价性（`ua-id`、`ua-trans`、`ua-sym`、`ua-unique`）。

```bash
$ verum cubical rules --output markdown
# Cubical computation rules

| Name | LHS ↪ RHS | Rationale |
|---|---|---|
| `path-refl` | `refl A x` ↪ `λ i → x` | Reflexivity is the constant path … |
| `path-J` | `J A C base p` ↪ `case p of refl ⇒ base x` | Path induction reduces … |
…
```

### `face` {#face}

解析并校验 CCHM 面公式——即驱动 `hcomp` / `comp` / `Glue` 的边界条件。

```bash
$ verum cubical face "i = 0 ∧ (j = 1 ∨ k = 0)"
Face formula
  input         : i = 0 ∧ (j = 1 ∨ k = 0)
  canonical     : (i = 0 ∧ (j = 1 ∨ k = 0))
  free vars     : i, j, k
```

解析器同时接受标准 Unicode 语法（`∧` / `∨` / `⊤` / `⊥`）和 ASCII 替代写法（`/\` / `\/` / `top` / `bot` / `and` / `or`）。优先级：`∧` 绑定紧于 `∨`；括号可覆盖优先级。常量支持 `0` / `1` / `⊤` / `⊥` / `top` / `bot`。

JSON 输出会附带解析后的 AST、规范化表示和自由变量列表——便于需要以编程方式检查立方体边界结构的 IDE 集成使用。

## 17 个标准原语 {#the-17-canonical-primitives}

### 同一性 (3) {#identity-3}

- **`path`** —— 带类型相等。`Path A x y` 是 `A` 中从 `x` 到 `y` 的路径类型。
- **`path_over`** —— 基底路径上的异质路径。用于依赖函子性。
- **`refl`** —— 自反性。`refl A x : Path A x x`。

### 路径运算 (4) {#path-operations-4}

- **`sym`** —— 路径对称。对合性：`sym (sym p) ≡ p`。
- **`trans`** —— 路径拼接。满足结合律；左右单位元均为 `refl`。
- **`ap`** —— 路径上的函子作用。
- **`apd`** —— 依赖函子作用。

### 归纳 (1) {#induction-1}

- **`j_rule`**（别名：`j`、`path_induction`）—— J 规则。路径归纳；将 `refl` 上的消去子归约为基底情形。

### 传输 (3) {#transport-3}

- **`transp`**（别名：`transport`）—— 沿类型线传输。HoTT 原语。
- **`coe`**（别名：`coercion`）—— 沿类型路径强制转换。可定义为 `transp`。
- **`subst`** —— 沿路径替换。

### 复合 (2) {#composition-2}

- **`hcomp`** —— 齐次复合。驱动 Kan-fibrancy 的 CCHM 原语。
- **`comp`** —— 异质复合。`hcomp` 在变化类型线上的推广。

### 粘合 (2) {#glue-2}

- **`glue`** —— 沿面粘合偏类型。实现单价性的核心原语。
- **`unglue`** —— 粘合项的析构器。

### 宇宙 (2) {#universe-2}

- **`equiv`** —— 带类型等价的类型。
- **`univalence`**（别名：`ua`）—— `Equiv A B → Path U A B`。可从 `Glue` 构造性推导得到。`ua-unique` 强制在标准路径意义下保持唯一性。

## 实现边界 {#implementation-boundaries}

CLI 公开了原语目录、具名计算规则，以及支持 Unicode 和 ASCII 语法、优先级、括号和自由变量追踪的面公式解析器。解析与渲染面公式本身并不构成对立方证明的认证。

库调用方可使用 `verum_verification::cubical` 中的 `FaceFormula::lower_scoped` 检查显式维度作用域并降级到内核的规范面代数中。未知维度会在化简前被拒绝。规范化会保留两个端点面与整个区间之间的区分。

所述内核支持普通路径传输与依赖路径构造。在完整的边界与相干性（coherence）判断尚未实现之前，`verum_kernel::infer` 会拒绝一般形式的 `CoreTerm::HComp`、任意 `CoreTerm::Glue` 以及高阶归纳消去；同时，`verum_kernel::total_glue` 为全面（total faces）和有限偏覆盖（finite partial covers）提供了派生的严格同构粘合规则（`TotalGlue`、`PartialGlue`、`GlueCover`）。目录中的数学规则描述的是完整的立方运算，而非“所有运算在一般情形下均已实现”的证明。请参阅[立方证明边界](/zh/docs/verification/cubical-hott#computational-univalence)。

## CI 用法 {#ci-usage}

固定目录形状，使未来任何增删原语却未更新下游消费方的提交直接失败：

```bash
verum cubical primitives --output json | jq '.count' | grep -q '^17$'
verum cubical rules      --output json | jq '.count' | grep -q '^32$'
```

## 交叉参考 {#cross-references}

- **[策略目录](/zh/docs/tooling/tactic-catalogue)** —— 驱动证明体的组合子接口；立方原语是策略所操纵的内核级操作。
- **[验证 → cubical-hott](/zh/docs/verification/cubical-hott)** —— 验证侧集成：立方原语如何参与 `@verify(formal)`。
- **[自动论文生成器](/zh/docs/tooling/auto-paper)** —— 每个原语的 `doc_anchor` 都会在渲染论文时用于生成跨格式稳定的超链接。
