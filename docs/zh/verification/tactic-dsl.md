---
sidebar_position: 6
title: 策略 DSL
description: "Verum 文档：策略 DSL。"
locale: "zh"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/zh/docs/verification/tactic-dsl"
---

# 策略 DSL {#tactic-dsl}

> 策略（tactic）是一段接收证明目标并生成一个内核项——或者零个及更多更小子目标——的小型程序。Verum 的策略 DSL 是一等且具反射性的：策略使用 Verum 本身编写（即 `@tactic meta fn`），它们将目标视为可自省的数据，并产出由内核校验的 `CoreTerm` 值。

[证明](./proofs.md)中介绍的内置策略只是这套 DSL 的核心部分；任何用户能编写的策略，标准库也同样如此编写。本页面向自定义策略的作者——库开发者、框架集成者，以及任何需要标准集合之外证明模式的用户。

:::note
策略 DSL 支持在多个粒度上组合：表层策略表达式（`auto; simp`）、用于可复用具名策略的 `@tactic` 声明，以及用于检查与操作目标形状的元编程策略 `@tactic meta fn`。命题项与一阶项的引用/反引用（quote/unquote）往返在结构上得到强制保证；面向依值项（Π/Σ/Path）的更丰富引用是其自然扩展。
:::

---

## 1. 执行模型 {#1-the-execution-model}

策略运行在 **stage 1**——元编程阶段。它在 `verum verify` 的证明搜索阶段执行，即类型检查器完成定理陈述的精化（elaboration）之后、内核校验证明项之前。

```mermaid
flowchart LR
    A["定理陈述<br/>精化 AST"] --> B["证明搜索编排器"]
    B --> C["策略 DSL 运行时"]
    C --> D{"策略输出"}
    D -->|单个子目标| B
    D -->|多个子目标| B
    D -->|已闭合| E["CoreTerm 值"]
    E --> F["内核校验"]
    F --> G["定理采纳"]
```

策略运行时向每个策略提供：

- **Goal（目标）**：当前的证明义务——一个 `Proposition` 以及一组 `Hypothesis` 假设列表。
- **Context（上下文）**：作用域信息——作用域中的类型参数、可用的反射谓词、可枚举的框架公理。
- **Cache（缓存）**：针对已证明子目标的记忆化表（作用域限定在本次证明搜索内）。

策略返回以下四种结果之一：

| 结果 | 语义 |
|------|------|
| `Closed(ct)` | 策略找到了一个证明。`ct` 是将由内核校验的 `CoreTerm`。 |
| `Subgoals(g)` | 策略将目标分解为零个或多个子目标。 |
| `Unknown` | 该策略不适用于此目标，尝试下一个策略。 |
| `Failed(r)` | 该策略适用但无法继续推进。`r` 为诊断信息。 |

---

## 2. 编写策略 {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // 自省；产出 Subgoals 或 Closed
}
```

`meta fn` 将该函数标记为 stage-1 元程序。`@tactic` 会将其注册到证明搜索编排器中，使其可通过名称在 `proof by my_tactic` 中被引用。

### 2.1 目标自省 {#2-1-goal-introspection}

一个 `Goal` 具有三个访问字段：

```verum
// 源码：`core/math/tactics.vr`。
public type Goal is {
    /// 待证明的命题。
    proposition: TacticProp,
    /// 作用域中的局部假设，按名称索引。
    hypotheses:  List<Hypothesis>,
    /// 交互模式使用的可选显示提示。
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="该代码块与库中的每个字段均不匹配"}
它原本写的是 `prop: Proposition`、`hyps: List<Hypothesis>` 和 `scope: ScopeInfo`。实际声明的字段名是 `proposition`、`hypotheses` 和 `label`；声明的类型是 `TacticProp`（基于 `Int` 的新类型，而非下文描述的丰富 `Proposition` 和类型）；并且 **`ScopeInfo` 在任何地方都未声明**——无论在 `core/` 还是在本页中都没有——因此复制该代码块的读者会遇到引用不存在类型的字段。同样，`Hypothesis` 有两个字段（`name`、`hyp`），而不是三个，且不存在 `HypSource`。

下一段代码展示的 `Proposition` 和类型是更丰富命题视图的**设计草图**，并非 `Goal` 当前携带的类型。请将其理解为 DSL 演进的目标形态；`TacticProp` 才是策略如今实际接收的类型。
:::

`Proposition` 是 `CoreTerm` 之上的可判别视图：

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // 命题相等
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // 逃生通道
```

`@quote` 将 Verum 表达式提升为 `CoreTerm`：

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` 构造一个表示 `expr` 的 `CoreTerm`，并将 `?{…}` 插值替换为对应值。`prop_eq` 是用于 Proposition 结构相等的标准库辅助函数。

### 2.2 产出子目标 {#2-2-subgoal-emission}

结构化策略对目标进行分解：

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

子目标列表由编排器消费；随后每个子目标由后续策略脚本完成证明。

### 2.3 组合 {#2-3-composition}

策略通过组合子（combinator）进行组合：

```verum
// 依次尝试每个策略；第一个成功者胜出。
proof by first(refl_if_identical, split_conjunction, smt)

// 先应用第一个策略，然后对产生的每个子目标应用第二个策略。
proof by split_conjunction; auto

// 重复应用直到无法继续推进。
proof by repeat(split_conjunction)

// 最多应用 N 次。
proof by repeat(n: 5, simp)
```

组合子本身也是策略。内置组合子集合（见[证明](./proofs.md) §"Combinators"）可以进行扩展。

### 2.4 重写 {#2-4-rewriting}

重写策略将引理作为从左到右的重写规则应用：

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // 查找引理的陈述。
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // 期望其为等式 l == r。
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // 在目标中查找 lhs 的出现位置；替换为 rhs。
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // 无可重写内容
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Verum 内置的 `rewrite` 是该模式的特化版本；用户自定义变体（单向重写、有限深度重写、条件重写）遵循同样的写法。

---

## 3. 策略组合子：代数结构 {#3-tactic-combinators-the-algebra}

编排器将策略视为具有小型代数结构的 `Tactic` 类型值：

```text
Tactic ::= atomic        -- 任意 @tactic meta fn
        |  Tactic ; Tactic     -- 顺序组合
        |  Tactic | Tactic     -- 选择（首个成功者胜出）
        |  repeat(Tactic)
        |  try(Tactic)         -- 永不失败；遇到 Failed 返回 Unknown
        |  all(Tactic)         -- 应用于所有子目标
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → 尝试第二个
        |  fail(msg: Text)     -- 永不成功
```

共有十二条语义定律成立。它们统一列于[策略目录](/zh/docs/tooling/tactic-catalogue#the-12-algebraic-laws)，该目录由 `crates/verum_smt/src/tactic_laws.rs` 生成——这是化简器、`verum tactic laws` CLI 以及 `verum_verification::tactic_combinator` 共同读取的唯一权威来源。

阅读此处的策略时有两点需要注意：

- 单位元是 **`skip`**，而非 `ok`。`skip` 是恒等化简的 0 次迭代重复。
- 顺序组合与 `orelse` 各自构成一个幺半群（monoid）：`;` 的单位元为 `skip`，`||` 的单位元为 `fail`。正是这一性质使得编排器可以提取公共前缀并展平备选分支链。

`tactic_laws::normalize()` 是一个应用 `SIMPLIFIER_APPLIES` 中所有定律的不动点重写器，每个用户策略在编译期都会经过它的规范化处理——因此实际运行的是规范形式，而非你原始编写的形式。

---

## 4. 标准库策略 {#4-stdlib-tactics}

标准库提供了多个策略族，全部位于 `core.proof.tactics` 中：

| 策略族 | 文件 | 用途 |
|--------|------|------|
| `basic` | `basic.vr` | refl, assumption, intro, split, left, right. |
| `decision` | `decision.vr` | auto, smt, omega, ring, field, simp, blast. |
| `structural` | `structural.vr` | exists, witness, case, induction. |
| `cubical` | `cubical.vr` | transport, path, glue, hcomp. |
| `combinators` | `combinators.vr` | first, repeat, try, all, fail, orelse. |
| `scaffolding` | `scaffolding.vr` | have, show, suffices, let, obtain, calc. |
| `unfolding` | `unfolding.vr` | rewrite, unfold, reduce. |

每个文件均可独立审查。用户编写的策略放在用户 cog 中；值得成为“标准”的策略则通过 stdlib RFC 流程纳入。

---

## 5. 感知框架公理的策略 {#5-framework-axiom-aware-tactics}

策略可以引用一条 `@framework` 公理作为其闭合步骤：

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // 产出 Baez-Dolan 定理作为一条断言公理。
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

策略上的 `@framework` 属性会被每一个由该策略闭合的定理**继承**——也就是说，任何以 `proof by g2_symmetry` 结尾的定理都会在其证书中携带 `baez_dolan` 框架依赖。`verum audit --framework-axioms --cone <mod>` 会自动检出该依赖。

信任模型参见[框架公理](./framework-axioms.md)。

---

## 6. 诊断信息 {#6-diagnostics}

### 6.1 策略失败诊断 {#6-1-tactic-failure-diagnostic}

当 `Failed(reason)` 传播到顶层时，构建错误会包含失败的策略以及其残余目标：

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ 该策略在子目标 2 上失败
20 | }

Tactic stack:
    1. split               (产生了 3 个子目标)
    2. all                 (对每个子目标应用 induction_on_length)
    3. induction_on_length (在子目标 2 上失败)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (来自 forall)
    * x: Int                (来自 forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (手动拆分基例 + 归纳步)
    - proof by smt                           (暴力求解；可能超时)
    - proof by rewrite(insert_sorted_length); auto
```

“suggested next tactics（建议的后续策略）”是来自 `tactic_heuristics.rs` 的启发式建议；它们不保证一定能闭合目标——只是为人工介入提供起点。

### 6.2 遥测数据 {#6-2-telemetry}

`verum smt-stats --tactics` 按单个策略细分使用统计：

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

这有助于决定哪些策略值得投入优化工作，或发觉某个新策略的使用量何时表明它已被广泛采用。

---

## 7. 扩展编排器 {#7-extending-the-orchestrator}

对于单个 `@tactic meta fn` 不足以胜任的极少数场景（例如需要回溯的协同多步搜索），你可以注册一个**策略提供器（tactic provider）**——一个在编译期注册多个策略的 stage-1 元函数：

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

提供器在证明搜索初始化阶段运行，其注册的策略对后续策略脚本可见。关于阶段语义，参见[元编程 → 分阶段执行](../language/meta/staging.md)。

---

## 8. 测试策略 {#8-testing-tactics}

策略可以像任何其他 Verum 代码一样进行测试：

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

策略测试通过 `verum test --meta` 在 stage 1（元执行阶段）运行；它们不会生成运行时二进制文件。

---

## 9. 反模式 {#9-anti-patterns}

编写策略时应避免以下五种反模式。

:::caution{title="目前尚无静态检查器标记这些问题"}
`verum_smt` 和 `verum_verification` 中目前没有任何检查会针对这些形态审查策略树，且 `W501` 也不在任何错误码注册表中。编译器中该字符串的每一处出现都只是同一个文件中的文档注释，它指代的是软失败回退警告——一个完全不同的诊断：

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — 三处全都是 ///
```
请将此列表视为编写指南，而非编译器会为你自动捕获的规则。
:::

1. **没有进展检查的无界 `repeat`** — `repeat(smt)` 在未知目标上可能会无限循环。始终使用 `repeat(n: 10, smt)` 设定上限，或使用 `try(repeat(smt))`。
2. **依赖绝对假设名称的策略** — 用户会重命名假设；策略就会静默失效。请改用 `hyps.find(|h| h.ty == expected_ty)`。
3. **`@tactic meta fn` 中包含副作用** — 元函数按定义必须是纯函数；任何 I/O 或可变状态变更都会违反分阶段规则。阶段检查器会拒绝非纯的策略体。
4. **`Failed` 时不提供诊断信息的策略** — 务必附带原因字符串；仅返回“failed”毫无帮助。
5. **没有引用出处的 `@framework` 属性** — 空引用意味着信任边界无法枚举；`verum audit` 会将其标记为回归问题。

---

## 10. 元编程原语 {#10-meta-programming-primitives}

三种元编程策略表达式变体构成了 Ltac2 风格证明脚本生成的编译期基础：

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

不存在反引号简写形式：`` `(auto; simp) `` 不是词法分析器认识的词元，而 `quote { … }` 才是文法所定义且 `core/` 在 105 个文件中实际使用的形式。

`Quote(t)` 返回一个表示 `t` 的一等值，而*不*执行它。该句柄可以作为参数传递给用户自定义策略、与其他句柄组合，或稍后通过 `Unquote` 调用。在编译时，Quote 节点会编译为 `skip_strategy()` 组合子——内部策略的副作用直到匹配的 Unquote 运行时才会触发。

语义契约：`Quote(t)` 对 `t` 是惰性的（`t`-inert）。在 Unquote 之前，求解器不会观测到 `t` 的任何效应。

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` 将内部策略拼接进当前证明上下文并执行它。往返不变式 `Unquote(Quote(t)) ≡ t` 在结构上得到强制保证——`compile_tactic` 会对 `Unquote(Quote(_))` 进行模式匹配并剥离中间包装，生成与直接编译 `t` 完全一致的组合子层输出。

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` 捕获当前目标表达式的快照，并返回一个可供元策略解构、检查或传递给另一元策略的句柄。后续修改目标的策略不会追溯更新该快照——它是一个值，而非实时视图。

---

## 11. 代数定律与规范化 {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` 提供了每个组合子都遵循的代数定律，以及一个在热路径上通过 `compile_tactic` 调用的 `normalize()` 不动点化简器。每个编译后的策略在到达执行器时都已处于规范形式。

### 11.1 定律列表 {#11-1-the-laws}

| 定律 | 陈述 |
|------|------|
| L1 AndThen 左单位元 | `skip ; t ≡ t` |
| L2 AndThen 右单位元 | `t ; skip ≡ t` |
| L3 AndThen 结合律 | `(a;b);c ≡ a;(b;c)`（规范形式：右结合） |
| L4 OrElse 左单位元 | `fail \| t ≡ t` |
| L5 OrElse 右单位元 | `t \| fail ≡ t` |
| L7 Repeat 零次展开 | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 一次展开 | `Repeat(t, 1) ≡ t` |
| L9 OrElse 幂等律（Single） | `Single(k) \| Single(k) ≡ Single(k)` |

**不**应用的规则：`t ; t ≡ t`。每次调用的求解器轨迹副作用可能不同，因此 AndThen 幂等律是不安全的。L9 仅适用于叶节点 `Single`，因为实际上第二次调用永远不会运行（OrElse 在成功时会短路）。

### 11.2 为何规范化很重要 {#11-2-why-normalization-matters}

用户编写的策略 `Seq(GoalIntro, body)` 在打补丁前会编译为 `AndThen(skip, body)`，执行器会在 `body` 之前分派一个空操作 skip 步骤。接入 normalize 后，每次编译输出都会是右结合形式，并移除了 skip/fail 单位元——执行器看到的形态就是用户编写的形态。

### 11.3 单位元 {#11-3-identity-elements}

  * `skip()` — Simplify 的零次迭代 Repeat（直接成功，无效果）
  * `fail()` — `Single(Custom("fail"))`（总是失败）

`skip` 和 `fail` 特意采用不同形态，因为它们分别是*不同*幺半群（分别为 AndThen 与 OrElse）的吸收/单位元素。

---

## 12. 标准库策略库布局 {#12-stdlib-tactic-library-layout}

标准策略库按主题组织在 `core.proof.tactics` 下的七个文件中：

| 文件 | 策略 | 数量 |
|------|------|------|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic` | 10 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

总计：51 个已声明策略。`mount core.proof.tactics.*` 会引入整个策略库；当你只需要其中一部分时，地道写法是按主题引入 `mount core.proof.tactics.arithmetic.*`。

---

## 13. 策略包注册表 {#13-tactic-package-registry}

cog 级的策略包注册表在依赖层而非内建原语层绑定策略名称。共有四类消费方：

  1. **stdlib**（`Stdlib` 作用域）— `core.proof.tactics.*`
  2. **用户项目**（`Project` 作用域）— 局部 `@tactic` 声明
  3. **导入的 cog**（`ImportedCog` 作用域）— 第三方策略包
  4. **verify CLI** — 为每处 DSL 引用执行名称查找

### 13.1 遮蔽（Shadowing） {#13-1-shadowing}

查找顺序：

```
Project > ImportedCog (注册顺序) > Stdlib
```

首个匹配项胜出。项目局部策略总是会遮蔽标准库或导入 cog 中的同名策略。遮蔽是显式而非偶然的——两个都定义了 `auto` 的导入 cog 不会冲突；先注册的 cog 会确定性地胜出。

### 13.2 重复注册 {#13-2-duplicate-registration}

将相同的 `(package, name)` 注册两次会失败并报错 `E701 duplicate_tactic_registration`。将同一个包注册在两个不同作用域下（例如一次作为 `Project`，一次作为 `Stdlib`）会失败并报错 `E702 package_scope_conflict`——这通常是清单合并错误所致。

---

## 14. 扩展点 {#14-extension-points}

- **通过 cog 清单引入策略包**：`cog add @math/ring-proofs` 会自动将导入的策略包接入 `ImportedCog` 作用域。
- **SyGuS 驱动的策略综合**：`synthesize` 策略从函数体综合扩展到提出完整的策略组合方案。
- **依值类型的 Quote/unquote**：当前引用支持命题与一阶项；面向 Π / Σ / Path 项的更丰富引用是其自然扩展。
- **策略性能剖析**：从单次证明运行生成逐策略火焰图，识别哪些策略主导了证明搜索时间。

---

## 11. 另请参阅 {#11-see-also}

- [证明](./proofs.md) — 内置策略参考。
- [可信内核](./trusted-kernel.md) — 每个策略最终产出的目标。
- [框架公理](./framework-axioms.md) — 策略继承的信任标签系统。
- [元编程](../language/meta/overview.md) — 运行策略的 stage-1 执行模型。
- [参考 → 策略](../reference/tactics.md) — `proof by …` 代码块的语法参考。
