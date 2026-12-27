---
sidebar_position: 11
title: 策略目录
description: "Verum 文档：策略目录。"
locale: "zh"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/zh/docs/tooling/tactic-catalogue"
---

# `verum tactic` — 工业级策略组合子目录 {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

本页是 Verum 策略系统的完整参考文档——专为此前从未证明过定理的开发者编写。我们从第一性原理出发（*什么是*策略？为什么需要它？），建立起目标栈（goal-stack）心智模型，然后再深入介绍 15 个规范组合子及其代数律。

读完本页后，您将掌握：

- 什么是证明目标，以及 Verum 如何表示它。
- 为什么证明需要通过策略一步步构建，并由内核检查每一步。
- 能够组合成任意 Verum 证明的 15 个规范组合子。
- 证明化简器（proof simplifier）用于规范化策略表达式的 12 条代数律。
- `verum tactic list / explain / laws` 如何以编程方式暴露该目录。

如果您已经熟悉 Coq / Lean / Isabelle，可以直接跳至 **[15 个规范组合子](#the-15-canonical-combinators)**。如果您从未写过形式化证明，请从这里开始。

---

## 快速开始 {#quick-start}

在与可运行 `fn main()` 相同的模块中，使用 `proof by auto` 卸除两条代数恒等式定理：

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## 什么是策略？ {#what-is-a-tactic}

**定理（theorem）**是一个命题断言：“对于任意整数 `x`，若 `x > 0`，则 `succ(x) > 0`”。**证明（proof）**则是支撑该断言成立的构造过程。

在不支持证明的编程语言中，这种断言只是一句注释。而在 Verum 中，您可以将定理与其证明写在一起，**内核（kernel）**——Verum 小型而可信的核心——仅在每一个推理步骤都合法时才会接受该证明。一旦内核接受，该定理就会永久成为语料库的一部分，后续任何编辑都无法动摇它。

但您该如何*构建*证明呢？您可以手写整个证明项——写出每一个变量绑定、每一次类型提升、每一次内核规则调用。对于单行定理这尚可应付，但对于真实语料库来说根本无法手写。一条典型的 Verum 定理在底层会产生数十次内核规则应用。

**策略（tactic）**是一条简短指令，意为“在当前目标上执行这一证明步骤”。例如：

- `intro` —— “若目标是 `forall x. P(x)`，则引入 `x` 并将目标归约为 `P(x)`。”
- `apply succ_pos` —— “引理 `succ_pos` 证明的结论与我的目标相匹配；使用它。”
- `auto` —— “尝试标准自动化手段：化简、自反性、判定过程等。”

您将证明编写为**策略序列**。内核逐一走查每条策略、校验其效果，要么接受（目标被解除），要么拒绝（通过错误提示告诉您哪里出了问题）。您永远无需直接构造内核项——策略会代您完成构造。

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // 引入 x 以及假设 x > 0
        apply add_pos_pos        // succ(x) = x + 1；两个加数均为正
        auto                     // 解除所有剩余的平凡目标
    };
```

三条策略 → 内核接受的定理。全程无需手写任何原始证明项。

---

## 目标栈模型 {#the-goal-stack-model}

当内核开始检查一条证明时，它会向您呈现一个**目标（goal）**：您正试图证明的定理（`ensures` 子句与局部上下文——作用域中的变量、假设和引理——的结合）。

每条策略都会执行以下三种操作之一：

1. **关闭目标** —— 内核标记该目标的证明已完成。没有新工作产生。
2. **用更小的目标替换当前目标** —— 例如对 `P -> Q` 执行 `intro` 会将目标归约为 `Q`（同时将 `P` 移入假设上下文）。
3. **将目标拆分为多个子目标** —— 例如对 `A ∧ B` 执行 `split` 会产生两个目标：`A` 与 `B`。每个目标都必须分别解除。

因此，在任意时刻，您的证明状态都是一个**未闭目标栈（stack of open goals）**。证明体结束时，该栈必须为空。如果一条策略关闭了三个目标中的一个，您还剩两个；下一条策略将作用于栈顶目标。

这正是下文**聚焦组合子**（`all_goals`、`index_focus`、`named_focus`、`per_goal_split`）的基础：它们让您能够将注意力引导至未闭目标栈中的特定目标，而不局限于栈顶。

---

## “由内核检查”意味着什么？ {#what-does-kernel-checked-mean}

Verum 遵循 **LCF 原则**：只有一小块核心代码（即证明内核）被信任用于构造证明项。无论策略多么精巧，它最终都必须发射一条内核规则应用供内核检查。如果内核拒绝，策略就会失败——绝无可能提交一个虚假证明。

这意味着：

- 有缺陷的用户自定义策略可能会大声报错，但绝不可能产生伪定理。
- LLM 生成的证明步骤（参见 **[LLM 策略协议](/zh/docs/tooling/llm-tactic)**）会经过内核重新检查；LLM 幻觉无法污染语料库。
- 配置错误的自动化策略（例如 `auto` 返回了错误的项）会在边界处被拦截，而不会在证明提交后才酿成大祸。

内核非常小巧（一套固定数量的推理规则——可移植原生 `proof_checker` 中有 17 条类型检查与转换规则，`verum audit --kernel-rules` 暴露 25 条经过审计的规则，`verum_kernel::proof_tree::KernelRule` 中共有 38 个类型化变体；请参阅 **[可信内核](/zh/docs/verification/trusted-kernel)**）。您在本页读到的一切都位于内核**之外**：策略、组合子、化简器、证明搜索。内核不关心是哪条策略生成了某个项；它只检查该项是否良构（well-formed）。正是这种分离使 Verum 的信任边界保持紧致。

---

## 为什么需要组合子？ {#why-combinators}

一小组策略可以处理单个目标，但您还需要组合它们：“先做这个，再做那个”；“尝试这个，若失败则回退到那个”；“重复执行直到目标不再变化”；“对每个剩余目标执行此操作”。这些组合方式就是**组合子（combinator）**。

Verum 恰好内置了 15 个规范组合子，因为它们无重叠且无遗漏地覆盖了每一种组合模式：

| 需求 | 组合子 |
|---|---|
| 按顺序运行两条策略 | `seq`（`a ; b`） |
| 尝试 `a`；若失败，尝试 `b` | `orelse`（`a \|\| b`） |
| 尝试多个备选，保留第一个成功的 | `first_of`（`first { … }`） |
| 重复运行一条策略直至不动点 | `repeat` |
| 同上，但限定最大次数 | `repeat_n` |
| 尝试一条策略；若失败则什么也不做 | `try` |
| 承诺彻底关闭目标 | `solve` |
| 总是成功且不做任何操作的策略 | `skip` |
| 总是失败的策略 | `fail` |
| 对每个未闭目标运行一条策略 | `all_goals` |
| 聚焦于第 i 个未闭目标 | `index_focus` |
| 按标签聚焦于某个目标 | `named_focus` |
| 将分支一对一分发到未闭目标 | `per_goal_split` |
| 引入一条前向推理风格的中间事实 | `have` |
| 使用显式参数应用引理 | `apply_with` |

它们共同构成了一个小巧而完备的代数系统。证明化简器会在内核看到策略表达式之前，使用下文的代数律将其规范化——`skip ; t` 变为 `t`，`(t || u) || v` 变为 `t || (u || v)`，依此类推。

---

## 端到端完整示例 {#end-to-end-worked-example}

让我们仅使用规范组合子从零证明一条定理。

命题：**对于任意整数 x，若 x 为正，则 x + 1 也为正**。

```verum
mount core.proof.tactics.*;          // 将标准策略引入作用域

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // 第 1 步：将假设 `x > 0` 引入局部上下文，
        // 命名为假设 `h`。
        intro h

        // 第 2 步：使用简单算术重写目标。
        // `linarith` 是整数线性算术的判定过程——
        // 它看到作用域中的 `h : x > 0`，从而证明 `x + 1 > 0`。
        linarith
    };
```

两条策略。内核按步走查：

- `intro h` —— 看到 `forall x. x > 0 -> x + 1 > 0`（繁饰后的目标）；引入 `x` 并将 `x > 0` 绑定为 `h`；新目标为 `x + 1 > 0`。
- `linarith` —— 看到目标 `x + 1 > 0` 以及作用域中的 `h : x > 0`；运行线性算术判定过程；生成闭合证明；目标栈此时为空。

证明完成。内核输出证明证书，记录闭包哈希（参见 **[增量缓存](/zh/docs/tooling/incremental-cache)**），该定理永久成为语料库的一部分。

如果您写错了策略——比如 `apply some_nonsense_lemma`——内核会生成一条结构化拒绝消息，告诉您哪一步失败以及原因。参见 **[证明修复](/zh/docs/tooling/proof-repair)**，了解将这些拒绝转化为可操作修复建议的结构化引擎。

---

## 15 个规范组合子 {#the-15-canonical-combinators}

该目录是 Verum 策略系统的**唯一权威来源（single source of truth）**。IDE 补全、文档生成器、证明化简器以及 CI 形态校验均从中读取。`verum tactic` 子命令以编程方式暴露该目录。

### 分类 {#categories}

15 个组合子按概念分为 5 类：

| 类别 | 成员 | 作用 |
|---|---|---|
| **identity（恒等）** | `skip`、`fail` | `seq` / `orelse` 的单位元（代数中性元）。 |
| **composition（组合）** | `seq`、`orelse`、`first_of` | 将多条策略组合成一条。 |
| **control（控制）** | `repeat`、`repeat_n`、`try`、`solve` | 控制求值流（循环、软失败、完全解除守卫）。 |
| **focus（聚焦）** | `all_goals`、`index_focus`、`named_focus`、`per_goal_split` | 在未闭目标栈上引导注意力。 |
| **forward（前向）** | `have`、`apply_with` | Lean / SSReflect 风格的前向链式推理。 |

`verum tactic list --category <C>` 按类别过滤；`verum tactic explain <name>` 输出单个组合子的完整文档。

### 恒等类（Identity） {#identity}

#### `skip` {#skip}

恒等策略。总是成功，且保持证明状态不变。`seq` 的单位元：`skip ; t ≡ t ≡ t ; skip`。

您通常不会单独写出 `skip`，但它在条件组合子中是不可或缺的承重构件：

```verum
if has_hypothesis(h) { intro } else { skip }
```

如果 `h` 在作用域中，则执行 `intro`；否则该条件分支折叠为空操作。

#### `fail` {#fail}

恒失败策略。`orelse` 的单位元：`fail || t ≡ t`。在绝不允许静默退化为“什么都不做”的链式调用中，强迫用户提供一条成功的分支：

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      必须关闭目标；不允许回退。
```

### 组合类（Composition） {#composition}

#### `seq`（`t1 ; t2`） {#seq-t1-t2}

顺序组合：运行 `t1`，然后对产生的所有子目标运行 `t2`。满足结合律；化简器会将其规范化为右结合形式。

```verum
intro ; split ; auto
```

这会先运行 `intro`，然后对每个未闭目标运行 `split`，再对每个生成的结果目标运行 `auto`。

#### `orelse`（`t1 || t2`） {#orelse-t1-t2}

二元选择：先尝试 `primary`；若失败，则尝试 `fallback`。首个成功者胜出。广泛用于分发链：

```verum
ring || nlinarith
```

`ring` 速度快但只能处理环恒等式；`nlinarith` 较慢但更通用。先尝试 `ring`；失败时再回退。

#### `first_of`（`first { t1; t2; … }`） {#firstof-first-t1-t2}

对列表执行首个成功选择。等价于嵌套的 `orelse`，但在三个及以上备选项时可读性更好。单元素形式会自动折叠：`first_of([t]) ≡ t`。

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// 也支持带逗号的列表形式：
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### 控制类（Control） {#control}

#### `repeat` {#repeat}

无界重复。在达到不动点、策略体失败或无进展时停止。终止性由证明状态管理器的“目标未变化”检测器保证——任何未能推进状态的策略都会中止循环。

```text
repeat { simp ; rewrite_with(assoc) }
```

这会持续执行化简与重写，直到项趋于稳定。

#### `repeat_n`（`repeat_n(count, body)`） {#repeatn-repeatn-count-body}

有界重复；最多运行 `body` `count` 次。化简器利用以下两条代数捷径：

- `repeat_n(0, t) ≡ skip` —— 零次迭代不可能执行任何工作，因此直接折叠。
- `repeat_n(1, t) ≡ t` —— 单次迭代就是策略体本身；循环开销仅在 `n ≥ 2` 时可观测。

#### `try`（`try { t }`） {#try-try-t}

软失败（soft-fail）。运行 `body`；若其失败，证明状态保持不变且 `try` 依然算作成功。脱糖（desugar）为 `t || skip`。

```verum
try { norm_num } ; auto
```

若 `norm_num` 适用则运行它；否则保持状态不变并继续执行。非常适合作为“有则更好”的前缀步骤。

#### `solve`（`solve { t }`） {#solve-solve-t}

**完全解除守卫（total-discharge guard）。** 运行 `body`；若仍有任何目标未关闭，则使整条策略**失败**。这是组合子所能声明的最强契约：它承诺彻底关闭当前聚焦的目标。

```verum
solve { intro ; auto }   // 承诺彻底关闭该目标
```

代数律：只要仍有未闭目标非空，就有 `solve { skip } ≡ fail`。请在预期完全解除的证明叶节点使用 `solve`——如果您的“自动化”不小心留下了一个未闭目标，`solve` 会立刻将其暴露出来，而不会让证明静默地半途而废。

### 聚焦类（Focus） {#focus}

#### `all_goals`（`all_goals { t }`） {#allgoals-allgoals-t}

将 `body` 独立地应用到每一个未闭目标。若 `body` 在任意一个目标上失败，则整体失败。常与分支策略配合使用：

```verum
split ; all_goals { auto }
```

在 `split` 生成两个目标（`A` 与 `B`）后，`all_goals { auto }` 会分别对它们运行 `auto`。

`all_goals { skip } ≡ skip` —— 对每个目标执行 `skip` 在操作上等价于空操作。

#### `index_focus`（`i: t`） {#indexfocus-i-t}

聚焦于第 `i` 个目标（从 1 开始计数）。仅在该目标上运行 `body`；其余目标保留供后续处理。

```text
split ; 1: { auto } ; 2: { ring }
```

在 `split` 生成两个目标后，对第一个运行 `auto`，对第二个运行 `ring`。

#### `named_focus`（`case label => t`） {#namedfocus-case-label-t}

聚焦于标签为 `label` 的目标。目标标签源自 `intro_as` / `case` 引入。

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

当 `destruct h` 生成两个具名目标（`left` 与 `right`）时，各个处理器仅在其对应标签的分支上运行。

#### `per_goal_split`（`[t1; t2; t3]`） {#pergoalsplit-t1-t2-t3}

将各个分支一对一地分发到未闭目标上。若目标数量与分支数量不等则立即失败——这种严格匹配是有意为之：当目标数量少于预期时静默丢弃分支会掩盖逻辑错误。

```verum
split ; [ auto ; ring ]
```

第一条分支处理第一个目标，第二条分支处理第二个目标。若 `split` 生成了三个目标而非两个，该策略会立即失败。

### 前向类（Forward） {#forward}

前向推理风格的组合子引入中间事实，供证明的其余部分按名称引用。这与从目标出发反向推导的后向链式推理（`intro` / `apply`）形成对比。

#### `have`（`have h : T := { proof }`） {#have-have-h-t-proof}

前向风格的假设引入。通过 `proof` 证明 `T`，将其绑定为 `h`，然后继续处理原目标。

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

在此之后，`h` 就成为可在证明后续步骤中引用的假设。若 `proof` 未能解除 `T` 则失败——绑定名称仅在成功后进入作用域。

#### `apply_with`（`apply X with [a, b, …]`） {#applywith-apply-x-with-a-b}

带显式实例化的引理应用。当类型推断无法自动选出正确见证（witness）时使用。参数按声明顺序代入引理的类型变量；参数个数不匹配时立即失败。

```text
apply add_comm with [a, b]
```

在语义上等价于 `apply add_comm; instantiate(a); instantiate(b)`，但只需一行即可完成。

---

## 12 条代数律 {#the-12-algebraic-laws}

证明化简器利用以下恒等式在求值前规范化策略表达式。阅读或调试证明项时理解这些定律很有帮助——化简器可能已经重写了您写下的表达式。

| 定律 | 表达式 |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

每条定律均在下述 JSON 模式中绑定到其所涉及的组合子。

:::note{title="这些定律中的“成立”意味着什么"}
这十二条定律中有八条拥有专用谓词（位于 `crates/verum_smt/src/tactic_laws.rs` 中的 `check_andthen_left_identity` 及其同类谓词），在组合子树的结构相等意义下判定它们；其余四条则通过 `normalize()` 进行检验。一套单元测试在基础策略上覆盖了这些定律，其中两个测试直接固定了目录清单本身——确保 `SIMPLIFIER_APPLIES` 恰好包含十二个条目，且目录中的每条定律都在其中出现——从而防止某条定律悄然退化为仅存在于文档中的说明。

它们作为**组合子代数上的重写规则恒等式**接受检查，这也正是化简器消费它们的抽象层级。目前它们尚未作为证明状态上的语义等价性接受机器检查：策略组合子当前在 Verum 侧没有证明语料库，`core/proof/tactics/` 中也不包含 `theorem`。
:::

---

## CLI 接口 {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

打印规范目录中的每一个组合子及其一行语义摘要。JSON 输出提供稳定模式：

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

不传 `--category` 时，`count` 始终为 15。传入 `--category <C>` 时，`count` 为该类别的基数。五个类别的总数为 15。

### `verum tactic explain <name>` {#verum-tactic-explain}

输出单个组合子的完整文档：签名、语义、示例、该组合子参与的代数律（附 `lhs ≡ rhs` 渲染与原因说明），以及供文档生成器使用的稳定 `doc_anchor`。

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

未知名称会以非零退出码退出：

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

以结构化列表形式输出 12 条规范代数律。组合子条目引用的每一条定律**必须**出现在该清单中——该目录同时是文档生成器与证明化简器的唯一权威来源。

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## 标准库挂载树 {#standard-library-mount-tree}

Verum 标准库在 `core.proof.tactics` 下提供了八个按主题划分的模块。每个模块导出 `tactic` 声明，将规范组合子封装为领域特定名称：

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

使用通配符挂载可将整个策略库引入作用域：

```verum
mount core.proof.tactics.*;
```

每条封装策略底层的组合子均已在本页给出文档；关于这些封装本身，请参阅 **[参考 → 策略](/zh/docs/reference/tactics)** 下的逐模块参考文档。

---

## 组合您自己的组合子 {#composing-your-own-combinators}

使用 `tactic` 声明的用户自定义策略是一等公民——它们可以接收其他策略作为参数，并调用目录中的任何组合子：

```verum
// 领域特定快捷方式：依次尝试 ring、linarith、auto。
tactic algebra_try() {
    first { ring; linarith; auto }
}

// auto 的“要么解出要么失败”变体。
tactic auto_solve() {
    solve { auto }
}

// 应用引理，最多自动推断两个参数。
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

化简器会在执行前将 12 条代数律应用于每一个策略表达式，因此 `algebra_try() ; skip` 会自动折叠为 `algebra_try()`。

---

## CI 用法 {#ci-usage}

固定目录形态是标准的 CI 门禁做法：

```bash
# 阻止未来任何在未同步更新其余工具链的情况下
# 擅自增删组合子的提交。
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

这能够捕获策略接口演进但化简器或文档管线未同步更新的这一类问题。

---

## 心智模型小结 {#mental-model-summary}

- **策略**是针对单个证明步骤的简短指令。
- **证明体**是将未闭目标栈推向空栈的一系列策略。
- **内核**校验每一步；内核之外的策略无法构造虚假定理。
- **组合子**用于组合策略：顺序、选择、迭代、聚焦、前向推理。
- Verum 内置 15 个规范组合子与 12 条代数律，全部通过 `verum tactic` 暴露。
- 该目录是唯一权威来源——IDE / 文档 / 化简器 / CI 均从中读取。

---

## 交叉引用 {#cross-references}

- **[验证 → 策略 DSL](/zh/docs/verification/tactic-dsl)** — *编写*自定义策略的表面语法与宏级语义。
- **[验证 → 证明](/zh/docs/verification/proofs)** — 证明体语法，以及策略如何与内核交互。
- **[参考 → 策略](/zh/docs/reference/tactics)** — `core.proof.tactics.*` 中每条 `tactic` 的完整逐条参考。
- **[自动论文生成器](/zh/docs/tooling/auto-paper)** — 使用 `doc_anchor` 字段生成稳定的跨格式超链接。
- **[证明草拟](/zh/docs/tooling/proof-drafting)** — 当在某个目标上卡住时，向建议引擎询问下一步应应用哪条策略。
- **[证明修复](/zh/docs/tooling/proof-repair)** — 当内核拒绝某条策略时，向修复引擎请求按排名排序的结构化修复方案。
- **[LLM 策略协议](/zh/docs/tooling/llm-tactic)** — 允许 LLM 提议策略而不破坏内核信任边界的 LCF 风格失败关闭循环。
- **[增量缓存](/zh/docs/tooling/incremental-cache)** — 一旦证明被接受，其闭包哈希即被缓存，以便后续运行跳过内核重检。
