---
sidebar_position: 6
title: 策略 DSL
description: "Verum 文档：策略 DSL。"
locale: "zh"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/zh/docs/verification/tactic-dsl"
---

# 策略 DSL {#tactic-dsl}

> 策略（tactic）是一种结构化的证明策略，用于变换或闭合证明目标。Verum 的策略 DSL 通过 `tactic` 关键字直接内置于语法之中，经由代数化的组合子层进行组合，并在 `core.proof.tactics` 下分八个主题模块随附了 56 个标准库策略。

[证明](./proofs.md)中介绍的内置策略构成了该 DSL 的原语；用户库与标准库均基于完全相同的表层语法构建更高层级的策略。本页涵盖自定义 `tactic` 声明、证明状态类型、组合子代数、元编程原语以及标准库布局。

:::note{title="表层形式与信任边界"}
自定义策略使用 `tactic` 关键字（`tactic name(...) { ... }`）声明，而非使用属性标注。所有策略——无论是内置策略、标准库策略还是用户编写的策略——均位于 Verum 可信计算基（TCB）之外：策略构造的任何证明项都会由 `verum_kernel` 重新检验，而基于 SMT 的策略仍受求解器信任边界的约束（`replay_smt_cert` 返回 `Err(KernelError.UnsupportedSmtCertificate)`，而不会将不透明的求解器轨迹采纳为内核推导）。
:::

---

## 快速开始——自定义策略与已验证定理 {#quick-start}

使用 `tactic` 关键字声明可复用的策略组合子，并配合由内置策略（`auto`、`omega`、`cases`、`refl`、`apply`）消解的 `@verify(formal)` 定理：

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

运行 `verum verify` 以对策略声明进行类型检查，并通过求解器与证明内核消解该定理：

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="当前策略展开边界"}
用户自定义的 `tactic` 声明会经由 `compile_tactic` / `tactic_laws::normalize()` 完成解析、类型检查与编译。从 `proof by custom_tactic()` 直接向自定义命名策略分派证明搜索的功能仍在接入 `verum verify` 中；目前请使用内置策略（`auto`、`omega`、`cases`、`refl`、`apply`）端到端消解验证义务。
:::

---

### 可运行的策略示例 {#runnable-tactic-example}

运行一个包含由内置 `auto` 策略闭合的定理与可执行 `main` 函数的自包含文件：

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. 执行模型 {#1-the-execution-model}

策略在 `verum verify` 的证明搜索阶段执行，即类型检查器完成定理陈述的精化（elaboration）之后、证明项验证之前。

```mermaid
flowchart LR
    A["定理陈述<br/>精化 AST"] --> B["策略解析器<br/>TacticExpr"]
    B --> C["compile_tactic +<br/>tactic_laws::normalize"]
    C --> D["TacticCombinator<br/>执行器"]
    D -->|子目标| D
    D -->|证明项| E["内核校验"]
    E --> F["定理已检验"]
```

表层策略表达式（`grammar/verum.ebnf` 中的 `tactic_expr`）解析为 `verum_ast::decl::TacticExpr`（区别于内部的 `verum_smt::user_tactic::TacticExpr` 表示），经由 `compile_tactic` 编译为 `TacticCombinator` 树，并在执行前通过 `verum_smt::tactic_laws::normalize()` 进行规范化。

在 Verum 标准库层面（`core.math.tactics`），策略执行通过 `ProofState` 与 `TacticResult` 进行建模：

| 变体 | 语义 |
|---|---|
| `TacticResult.Success { remaining_goals }` | 策略执行成功；`remaining_goals` 列表为空表示闭合了证明，非空条目则表示尚待解决的子目标。 |
| `TacticResult.Failure { reason }` | 策略无法闭合或推进该目标；`reason` 携带诊断文本。 |

---

## 2. 编写策略 {#2-writing-a-tactic}

### 2.1 声明语法 {#2-1-declaration-grammar}

自定义策略使用 `tactic` 关键字声明（`grammar/verum.ebnf` 中的 `tactic_decl`）：

```verum
tactic name<T: Bound>(param: Type = default) {
    // let 绑定、if/else、match、fail(...) 以及策略表达式
}
```

参数既支持策略 DSL 种类（`Expr`、`Type`、`Tactic`、`Hypothesis`、`Int`、`Prop`），也支持任意具体的 Verum 类型（如 `Float`、`Text`、`List<Expr>`、`Maybe<TacticProp>`），并可附带可选默认值。

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

带参数的多态策略可以约束类型参数并组合其他具名策略：

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

在定理的证明块内部，按名称调用自定义策略（可带可选的类型参数与圆括号）：

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 证明状态与目标类型（`core.math.tactics`） {#2-2-proof-state-and-goal-types-core-math-tactics}

标准库在 `core/math/tactics.vr` 中暴露了证明状态数据模型：

```verum
// 源码：`core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

`core.math.tactics` 中的辅助函数直接操作 `ProofState`：

- `new_proof_state(goals: List<TacticProp>) -> ProofState` —— 根据顶层命题构造初始证明状态。
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult` —— 应用一个状态变换策略函数。
- `all_solved(state: ProofState) -> Bool` —— 当 `state.goals` 为空时返回 `true`。
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState` —— 向当前聚焦的目标前插一条局部假设。
- `close_goal(state: ProofState) -> ProofState` —— 消解当前聚焦目标后将其移除。

### 2.3 策略块内的控制流 {#2-3-control-flow-inside-tactic-blocks}

策略块体（`grammar/verum.ebnf` 中的 `tactic_stmt`）支持局部 `let` 绑定、`if`/`else` 分支链、`match` 分派以及显式的 `fail(expr)` 退出：

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle 并非已注册的元函数"}
`@llm_oracle` 未在 `verum_ast::meta_fn::REGISTRY` 中注册。在普通表达式位置调用未知的 `@name(...)` 会被拒绝，并报错 `error<E0410>: unknown meta-function`。而在 `tactic` 块体内部，块体解析时不执行表达式位置的元函数检查；请将上述代码块视为神谕策略的预期形态，而非可执行的运行时神谕。
:::

### 2.4 组合与组合子 {#2-4-composition-and-combinators}

策略使用 `grammar/verum.ebnf`（`tactic_expr`）定义的块形式与列表形式组合子进行组合：

```verum
// 按顺序尝试备选策略；首个成功者胜出（块形式使用 `;`）。
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// 列表形式在方括号内使用 `,`。
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// 顺序组合：先应用前者，再将后者应用于产生的子目标。
tactic split_and_close() {
    split; auto
}

// 带显式回退的尝试。
tactic ring_or_smt() {
    try { ring } else { smt }
}

// 重复执行直至不动点（`repeat(n)` 已在 grammar/verum.ebnf 中保留，
// 尚未被 verum_fast_parser 接受）。
tactic simplify_loop() {
    repeat { simp }
}

// 应用于所有剩余未决目标，或聚焦于当前活跃目标（`focus(n)` 已在
// grammar/verum.ebnf 中保留，尚未被 verum_fast_parser 接受）。
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. 策略组合子：代数结构 {#3-tactic-combinators-the-algebra}

在内部，`compile_tactic` 将表层策略表达式降低为 `TacticCombinator` 树（`Single`、`AndThen`、`OrElse`、`Repeat`、`TryFor`、`WithParams`、`IfThenElse`、`ParOr`）。

共有十二条语义定律支配这些组合子。完整列表参见[策略目录](/zh/docs/tooling/tactic-catalogue#the-12-algebraic-laws)，其由 `crates/verum_smt/src/tactic_laws.rs` 作为唯一真值来源提供支撑——该文件同时由化简器、`verum tactic laws` CLI 以及 `verum_verification::tactic_combinator` 读取。

其中两条代数恒等律尤为关键：

- 顺序组合（`;`）的单位元是 **`skip`**（零次迭代的 `Simplify` 重复：直接成功且无副作用）。
- 备选组合（`|`）的单位元是 **`fail`**（`Single(Custom("fail"))`：总是失败）。

顺序组合 `(; , skip)` 与备选组合 `(| , fail)` 各自构成一个幺半群（monoid），从而在不改变证明语义的前提下实现规范化化简。

---

## 4. 代数定律与规范化 {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` 是一个不动点化简器，会在 `compile_tactic` 的每一个 `Ok` 输出上运行。当编译后的策略抵达执行器时，右结合化与单位元消除已经完成。

### 4.1 核心重写定律 {#4-1-core-rewrite-laws}

| 定律 | 陈述 |
|---|---|
| L1 AndThen 左单位元 | `skip ; t ≡ t` |
| L2 AndThen 右单位元 | `t ; skip ≡ t` |
| L3 AndThen 结合律 | `(a ; b) ; c ≡ a ; (b ; c)`（右结合规范形式） |
| L4 OrElse 左单位元 | `fail \| t ≡ t` |
| L5 OrElse 右单位元 | `t \| fail ≡ t` |
| L6 OrElse 结合律 | `(a \| b) \| c ≡ a \| (b \| c)`（右结合规范形式） |
| L7 Repeat 零次展开 | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 一次展开 | `Repeat(t, 1) ≡ t` |
| L9 OrElse 幂等律（Single） | `Single(k) \| Single(k) ≡ Single(k)` |

**不予**化简的情况：`t ; t ≡ t`。多次调用之间的求解器轨迹副作用与统计计数器可能不同，因此刻意省略了 AndThen 幂等律。L9 仅适用于叶子节点 `Single` 策略——此时短路求值保证了若第一分支成功，第二分支绝不会执行。

### 4.2 为何规范化至关重要 {#4-2-why-normalization-matters}

诸如 `Quote` 与 `GoalIntro` 之类的元编程节点在组合子层会编译为 `skip` 步骤。在 `compile_tactic` 内部运行 `normalize()` 可消除冗余的 `AndThen(skip, body)` 包装，并生成确定性的规范组合子树，从而使结构等价的策略在不同包之间能够判定相等。

---

## 5. 元编程原语 {#5-meta-programming-primitives}

四个标准库元策略位于 `core/proof/tactics/meta.vr` 中，分别映射到 `verum_smt::user_tactic::TacticExpr` 的 `Quote`、`Unquote` 与 `GoalIntro` 变体：

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` 将一段策略表达式捕获为一等值而暂不执行。（词法分析器中没有反引号简写；`quote { ... }` 即是语法形式。）编译时，`Quote(t)` 会降低为 `skip()`——在匹配的 `unquote` 执行它之前，内部策略的效果不会触发。

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` 将被引用（quoted）的策略拼接到当前证明上下文中并执行。往返不变量 `Unquote(Quote(t)) ≡ t` 由 `compile_tactic` 在结构上直接强制实施，剔除多余的引用/反引用包装。

### 5.3 `goal_intro` 与 `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` 将当前证明目标拍摄快照并存入局部句柄，供检查或传递给辅助策略；`hypotheses_intro` 对局部假设列表拍摄快照。后续改变证明状态的策略不会追溯修改先前的快照。

---

## 6. 感知框架公理的证明与策略 {#6-framework-axiom-aware-tactics}

请将 `@framework(id, "citation")` 属性放置在 `axiom`、`theorem`、`lemma` 或 `corollary` 声明上（`verum_fast_parser` 当前会丢弃 `tactic` 项上的外部属性，且 `verum audit --framework-axioms` 检查的是 `Theorem`、`Lemma`、`Corollary` 和 `Axiom` 声明）：

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

`@framework(id, "citation")` 中的框架标识符是不带引号的标识符（而非字符串字面量）。要检查项目中的所有框架引文并追踪哪些定理依赖于特定公理，请运行：

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

有关信任模型与引文规则，请参阅[框架公理](./framework-axioms.md)。

---

## 7. 诊断与性能剖析 {#7-diagnostics-and-profiling}

### 7.1 策略失败诊断 {#7-1-tactic-failure-diagnostics}

当策略无法闭合目标时，验证器会报告失败的策略步骤，连同剩余目标及作用域内的假设：

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 验证耗时剖析 {#7-2-profiling-verification-time}

使用 `--profile-obligation` 检查每条证明义务的验证耗时（包括定理证明与契约检查），并使用 `verum smt-stats` 查看聚合的求解器与分理论统计信息：

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. 模块化策略打包 {#8-modular-tactic-packaging}

要在模块或 cog 之间共享一组特定领域的策略，可以在专用模块中声明带参数的 `tactic` 项，并使用 `public mount` 重新导出：

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

下游模块可通过 `mount my_cog.ring_tactics.*;` 引入整个策略族，正如 `core.proof.tactics` 重新导出其八个子模块一样。

---

## 9. 测试策略 {#9-testing-tactics}

使用标准的 `@test` 函数测试证明状态辅助函数，并在代表性的 `theorem` 声明上验证自定义 `tactic` 声明：

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

使用 `verum test` 运行单元测试（可通过 `--filter` 过滤），并使用 `verum verify` 验证由策略消解的定理：

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. 编写准则 {#10-authoring-guidelines}

遵循以下五条实用准则，可使自定义策略保持可预测且易于维护：

1. **防护 `repeat` 循环。** 无界的 `repeat { smt }` 可能在不可判定目标上无限空转；优先使用可终止的化简步骤，或将可能失败的步骤包裹在 `try { ... } else { ... }` 中（注意有界的 `repeat(n)` 在 EBNF 中已保留，尚未被解析）。
2. **避免依赖脆弱的假设名称。** 用户会重命名局部绑定；优先使用按命题形态搜索的策略（`assumption`、`contradiction`、`rewrite`），而非硬编码局部变量名。
3. **保持策略纯洁性。** 策略在证明繁饰与搜索阶段运行；切勿依赖外部 I/O 或隐藏的可变状态。
4. **提供清晰的失败原因。** 调用 `fail(...)` 时，请指明缺失的前提条件或不受支持的目标形态，以便调用方根据诊断信息采取行动。
5. **始终引用框架公理。** 每个 `@framework(id, "citation")` 标记都必须携带非空的引文字符串；格式错误的标记无法通过 `verum audit --framework-axioms`。

---

## 11. 标准库策略库布局 {#11-stdlib-tactic-library-layout}

标准策略库（`core/proof/tactics/`）按**八个**主题专用文件组织，共声明了 **56** 个策略（全部由 `core/proof/tactics/mod.vr` 公开重导出）：

| 文件 | 策略 | 数量 |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

总计：跨 **8 个文件**共 **56 个已声明策略**。
`mount core.proof.tactics.*;` 会将整个策略库引入作用域；当仅需单一策略族时，使用主题限定导入（如 `mount core.proof.tactics.arithmetic.*;`）更为地道。

此外，特定领域的代数、范畴论与 HoTT 策略（`ring_law`、`field_law`、`group_law`、`lattice_law`、`category_law`、`category_simp`、`functor_law`、`cubical`、`descent_check`、`topos_simp`、`homotopy`、`oracle`、`norm_num`、`decide`、`assumption`、`contradiction`）位于 `core.math.tactics`。

---

## 12. 策略包注册表 {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` 在 cog 依赖层绑定策略名称，而非将其硬编码为编译器内建原语。它服务于四个消费作用域：

1. **标准库（`Stdlib` 作用域）** —— `core.proof.tactics.*`。
2. **用户项目（`Project` 作用域）** —— 当前项目 `.vr` 文件中的局部 `tactic` 声明。
3. **导入的 cog（`ImportedCog` 作用域）** —— 添加到项目清单中的第三方策略包（例如通过 `verum deps add <package>`）。
4. **验证器 CLI** —— 对证明脚本中策略引用的名称解析。

### 12.1 遮蔽规则 {#12-1-shadowing}

查找按确定性的优先级顺序搜索各作用域：

```text
Project > ImportedCog (registration order) > Stdlib
```

首个匹配项胜出。项目局部策略会遮蔽同名的导入 cog 或标准库策略；而在多个导入 cog 之间，较早注册的包将确定性地胜出。

### 12.2 重复注册与作用域冲突 {#12-2-duplicate-registration-and-scope-conflicts}

对相同的 `(package, name)` 二元组注册两次会返回 `E701 duplicate_tactic_registration`。将同一个包注册到两个不同作用域下（例如既作为 `Project` 又作为 `Stdlib`）会返回 `E702 package_scope_conflict`。

---

## 13. 另请参阅 {#13-see-also}

- [证明](./proofs.md) —— 内置策略与结构化证明语法。
- [工具链 → 策略目录](../tooling/tactic-catalogue.md) —— 12 条代数组合子定律与 `verum tactic` CLI 子命令。
- [可信内核](./trusted-kernel.md) —— 校验原生证明项的内核规则。
- [框架公理](./framework-axioms.md) —— 跨语料库审计的显式信任引文。
- [参考 → 策略](../reference/tactics.md) —— `proof by …` 块的语法参考。
