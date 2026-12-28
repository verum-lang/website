---
sidebar_position: 30
title: 证明校验中的可靠性门控
description: "Verum 文档：证明校验中的可靠性门控。"
locale: "zh"
canonicalId: "verification/soundness-gates"
canonicalSha256: "bfb88f99ed2ab752"
slug: "/zh/docs/verification/soundness-gates"
---

# 证明校验中的可靠性门控 {#soundness-gates-in-proof-validation}

证明校验器（`verum_verification::proof_validator`）位于用户提供的证明项与内核之间。它的职责是将每一条“信任用户”的路径转化为显式的验证门控（verification gate），要么基于充分理由接受证明，要么给出诊断信息拒绝证明。本页列举了守卫每条证明规则的可靠性门控、触发门控时的行为，以及在添加新规则时如何扩展门控集。

:::note{title="两层独立的门控"}
此处记录的门控是 **`proof_validator` 门控**——即高层的证明树检查器，负责将用户编写的策略和结构化证明精化（elaborate）为内核可检验的项。

在可信内核本身内部（`verum_kernel::proof_checker` + `verum_kernel::proof_checker_nbe` + `verum_kernel::kernel_registry::KernelV0Kernel`）还存在**第二层**可靠性门控：η-完备性、严格的宇宙层级溢出检查、燃料受限的 `whnf`、验证每个所声明类型本身是否良型为一个宇宙、`Neutral::NStuck` 拒绝非函数应用的检查，以及由[三内核差分检查](../architecture/three-kernel-differential.md)强制执行的一致同意契约。任一层中的缺陷都会被另一层独立捕获——两层共同实现了完整的可靠性流水线。
:::

贯穿每一个门控的架构规则是一致的：**除非证明项在结构上与其声称解除的目标相对应，否则校验器绝不会凭该证明项推进状态**。语法相似性不是数学性质的证明；错误运算符下的相同形状也不是相等。

## 快速开始 {#quick-start}

运行一个满足 Verum 可靠性与非空洞性门控的契约检查变体分类器：

```verum
/// Exhaustive variant check paired with a non-vacuous contract accepted by every soundness gate.
type GateOutcome is Pass(Int) | Reject(Text);

fn evaluate_score(score: Int) -> GateOutcome
    requires score >= 0 && score <= 100
{
    if score >= 80 {
        GateOutcome.Pass(score)
    } else {
        GateOutcome.Reject("below threshold")
    }
}

fn main() {
    let res = evaluate_score(92);
    assert(res is GateOutcome.Pass(92));
    print("soundness-gates passed with score 92");
}
```

## 门控目录 {#catalogue-of-gates}

### `apply` — 用户自定义推理规则 {#apply-user-defined-inference-rules}

路径：`validate_apply` → `apply_inference_rule` → 兜底分支（catch-all arm）。

兜底分支通过 `lookup_registered_rule` 进行路由，后者读取经由 `register_inference_rule(name, premises, conclusion)` 填充的 `self.inference_rules`。当规则名称未知时，**绝不回退**到“信任用户”：该门控会返回 `ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`，并附带指向 `register_inference_rule` 的修复提示。

元数（arity）检查在同一门控处执行：用户必须提供与规则模式声明完全一致的前提数量，否则报错 `"rule '<name>' expects N premises, got M"`。

### `forall_elim` / `exists_intro` — 量词规则 {#forallelim-existsintro-quantifier-rules}

路径：`apply_inference_rule` → `"forall_elim" | "univ_elim"` 与 `"exists_intro" | "exist_intro"` 分支。

`forall_elim` 门控要求 `premises[0]` 在语法上为 `ExprKind::Forall { .. }`。`exists_intro` 门控要求预期结论在语法上为 `ExprKind::Exists { .. }`。没有这些门控时，两条规则都会接受任意前提与任意预期结论，重现兜底分支的可靠性漏洞。

完整的高阶匹配（校验 `expected = body[x := t]` 对某个 `t` 成立）单独追踪；当前的结构形状门控能捕获将这些规则误用于非量词项的常见错误。

### `Hypothesis { id, formula }` — 引用假设 {#hypothesis-id-formula-referencing-a-hypothesis}

路径：`validate_hypothesis`。

触发三个门控：

1. **基本一致性（Sanity）**：`formula == expected`（用户提供的公式与目标声明一致）。
2. **引用有效性（Reference）**：`h{id}` 处于当前作用域中。
3. **内容匹配（Content）**：位于 `h{id}` 的假设确实以 `formula` 作为其命题。没有该门控时，只要 `Q == expected` 在语法上成立，用户就可以将假设 `h0 : P` 重新标记为证明 `Q`。

第 (3) 项不匹配时返回 `ValidationError::PropositionMismatch { expected, actual }`。

### `Rewrite { hypothesis, ... }` — 通过等式替换 {#rewrite-hypothesis-substitution-via-equality}

路径：`proof_search` 中的 `try_rewrite`（接收 `target: Option<&Text>` 以同时处理目标与假设重写）。

具名假设通过 `find_hypothesis_index` 解析。解析得到的假设在结构上必须是 `Binary { op: Eq, .. }`；否则门控返回 `"rewrite: hypothesis '<name>' is not an equality"`。这里不会忽略名称去扫描第一个等式——系统尊重用户的假设选择，包括当该选择错误时给出精确诊断。

递归遍历器 `try_rewrite_once` 覆盖完整的 ExprKind 形态——Call、MethodCall、Field、TupleIndex、Index、Tuple、Array、Cast、Pipeline、NullCoalesce、Try——因此子项匹配能够深入函数调用和结构化字面量，而不限于算术或布尔表达式树。

### `Exact { term }` — 通过直接展示解除目标 {#exact-term-discharging-by-exhibition}

路径：`apply_exact`（tactic_evaluation）。

仅当项满足以下条件之一时才解除目标：

1. 一个 `Path`，其名称解析为某个假设，且该假设的命题与目标在结构上相等——即标准的 `exact h` 形态。
2. 目标表达式本身，按结构相等匹配（覆盖字面量 `true ⊢ true`、自反等式以及对目标的逐字重述）。

其他任何情况均返回 `TacticError::Failed`，标明证明项形态及其未能解除的目标。

### `Commutativity { left, right }` — 代数交换律等式 {#commutativity-left-right-algebraic-equation}

路径：`validate_commutativity` → `is_commutative_pair`。

运算符必须位于数学上满足交换律的运算符白名单中：`Add`、`Mul`、`And`、`Or`、`Eq`、`Ne`、`BitAnd`、`BitOr`、`BitXor`。其他任何运算符（尤其是 `Sub`、`Div`、`Imply`、`Lt`、`Le`、`Gt`、`Ge`、`Concat`、`Shl`、`Shr`、`In`）即便操作数在语法上互换，结构匹配器也会返回 false。没有这个门控，诸如 `5 - 3 = 3 - 5` 的“交换律”证明曾会被接受。

`is_commutative_pair` 的 Call 分支无条件返回 false——校验器不会假定任意用户自定义函数满足交换律。注册特定满足交换律的函数是未来的扩展方向。

### `QuickExplain { unsat_core, explanation }` — 不可满足核心结论 {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

路径：`validate_quick_explain`。

QuickExplain 的语义是：`unsat_core` 的合取不可满足，因此规则得出结论 `false`。无论核心大小如何，结论都必须是字面量 `false`。该门控对空核心与非空核心统一检查 `expr_eq(make_false(), expected)`，拒绝任何试图从非空 `unsat_core` 列表宣称任意命题的尝试。不匹配时会返回包含核心大小及用户所宣称内容的诊断信息。

完整的不可满足核心可靠性——即使用 SMT 重新检查该合取以确认其确实不可满足——正在单独追踪。

### `ApplyDef { def_proof, original, name }` — 定义展开 {#applydef-defproof-original-name-definition-unfolding}

路径：`validate_apply_def`。

该规则的语义是“在 `original` 中展开定义 `name` 以得到 `expected`”。该门控要求 `def_proof.conclusion()` 必须是 `Binary { op: Eq, .. }`——即定义性等式 `name == body` 的形态——从而拒绝结论不是定义性等式的证明，无论其是否匹配 `expected`。

完整的 apply-def 可靠性——验证 `expected = original[name := body]`——需要替换机制，正在单独追踪。结构形状门控能捕获 `def_proof` 根本不以等式为结论的误用情况。

### `SkHack { formula, skolemized }` — Skolem 化前提形态 {#skhack-formula-skolemized-skolemization-premise-shape}

路径：`validate_sk_hack`。

Skolem 化是指变换 `∃x. P(x) → P(f(free_vars))`。该门控要求 `formula.kind` 为 `ExprKind::Exists { .. }`——即使 `skolemized == expected` 在语法上匹配，也会拒绝将字面量 `true` 或算术表达式等非存在量词公式进行 Skolem 化。

完整的 Skolem 化可靠性——验证对某个新函数符号 `f` 有 `skolemized = body[x := f(free_vars)]`——需要高阶替换，正在单独追踪。结构形状门控确保输入公式确实是存在量词公式。

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — 量词重写 {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

路径：`validate_pull_quantifier`、`validate_push_quantifier`、`validate_elim_unused_vars`。

除 `result == expected` 外，每条规则还会校验其输入公式的结构前置条件：

- **Pull**：`(∀x.P) ∧ Q → ∀x.(P ∧ Q)` 要求输入为 `Binary { left, right, .. }`，且至少有一个操作数是量词。否则无量词可向外提取。
- **Push**：`∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` 要求输入是一个主体为 `Binary { .. }` 的量词。否则没有可供量词推入的内部结构。
- **ElimUnusedVars**：`∀x.P → P`（当 x ∉ FV(P) 时）要求输入是一个量词。非量词公式没有可消除的变量。

每条规则都会拒绝形态不匹配的输入（例如字面量 `true` 或非量词项），并返回指出未通过形状检查的公式的诊断信息。完整的自由变量和新鲜性（freshness）检查正在单独追踪。

### `IffOEq { iff_proof, left, right }` — 双条件转定向等式 {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

路径：`validate_iff_oeq`。

在内部校验完 `iff_proof` 并检查声明形态 `(left = right) == expected` 之后，门控会验证 `iff_proof.conclusion()` 在结构上是否为 `Binary { op: Iff | Eq, left: l, right: r }`，且满足 `l == left` 与 `r == right`。这会拒绝将 `P <=> Q` 的合法双条件证明与不相关的等式声明 `A = B` 配对。

对称性**不会**被静默推断：尽管等式满足交换律，但 `B <=> A` 并不能满足对 `A = B` 的声明，因为门控检查的是结构形状而非语义等价——显式对称必须来自一个独立的证明步骤。

### `Distributivity { formula }` — 代数分配律等式 {#distributivity-formula-algebraic-equation}

路径：`validate_distributivity` → `is_distributivity_shape`。

公式必须在结构上匹配下列已识别 `(outer, inner)` 运算符对之一的标准分配律形态：

| Outer | Inner | 领域 |
|-------|-------|------|
| `Mul` | `Add` | 算术 |
| `And` | `Or` | 逻辑 |
| `Or` | `And` | 逻辑（对偶） |
| `BitAnd` | `BitOr` | 按位运算 |
| `BitOr` | `BitAnd` | 按位运算（对偶） |

双向都会检查：左分配律 `a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` 与右分配律 `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`。子表达式比较使用 `expr_eq`，因此任意子表达式均可工作——该规则是结构化的而非字面匹配。诸如 `BoolLit(true)` 的公式不匹配任何形态，会被拒绝。

### 重写规则条件 — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

路径：`validate_rewrite_rule_application` → 对每个 `rule.conditions[i]` 调用 `discharge_rewrite_condition`。

条件重写（例如需要 `b ≠ 0` 的 `safe_div(a, b) → a / b`）仅当每个实例化条件都成立时才是可靠的。该门控精确接受四种形态：

1. 字面量 `true`。
2. 自反等式 `x == x`。
3. 条件匹配一条已注册的公理。
4. 条件匹配当前作用域中的一个假设。

其他任何情况都会返回 `ValidationError::RewriteError { "unverified condition" }` 并标明该条件。不存在静默接受——若没有上述结构匹配之一，重写会被拒绝，并附带指向 `register_axiom` / `add_hypothesis` 的修复提示。

### `recheck_with_smt` — 翻译假设 {#recheckwithsmt-translating-hypotheses}

路径：`recheck_with_smt`。

作用域中的每个假设都会通过共享翻译器翻译为 SMT 表达式并断言（assert）到求解器上，保留假设所携带的实际命题内容，而不是断言一个不透明的占位符布尔变量。无法干净翻译的假设会被保守地跳过（在缺少该假设的情况下运行，而不是断言空洞真值）。

### `recheck_with_smt` — 自由变量的种类（sort）追踪 {#recheckwithsmt-sort-tracking-for-free-variables}

路径：`interpolation::quantifier_eliminate`。

通过 `collect_typed_variables_from_bool` 遍历公式 AST，以收集每个变量的实际种类（`Int`、`Bool`、`Real` 等）。绑定变量的构造使用 `Dynamic::fresh_const(name, &sort)`，从而使存在量词精确绑定主体中自由出现的同一组 SMT 常量（同时匹配名称和种类），避免跨不匹配种类的空洞量化。

## 假设上下文 {#hypothesis-context}

`HypothesisContext::iter_propositions` 遍历每个作用域中的每一条假设，为可靠性检查代码提供了一种 O(n) 的方式来识别目标命题当前是否已被假定，而无需关心它绑定的具体名称。它被 `discharge_rewrite_condition` 以及需要识别实例化条件是否已在上下文中的特定门控所使用。

## Bool 类型假设 {#bool-typed-hypotheses}

证明搜索引擎携带一个由外部填充的 `bool_typed_hypotheses: HashSet<Text>` 注册表。调用方通过 `register_bool_hypothesis(name)` 将某条假设注册为 Bool 类型。当 `cases_on h` 流程遇到名称位于该集合中的 Path 形态假设时，它会将目标拆分为两个子目标：一个携带 `hyp == true`，另一个携带 `hyp == false` 作为推导出的假设（而非裸布尔字面量——这些等式将所选分支关联回正在分析的变量）。

引擎初始附带的注册表为空：不存在硬编码的“这个名字看起来像 Bool”的启发式规则。布尔属性来自调用方的类型上下文。

## 变体类型元数据 {#variant-type-metadata}

单一注册表 `variant_map: HashMap<TypeName, Vec<CtorName>>`（通过 `register_variant_type(type_name, ctors)` 填充）驱动多个门控：

- **构造器分情况分析**（`try_cases_on`）：头部属于某个已注册变体的 `Call` 会为该变体的每个已注册构造器生成一个子目标。
- **变量类型推断**（`infer_variable_type`）：在目标/假设中遍历 `var == Ctor(...)` 形态，在 `variant_map` 中查找 Ctor 并返回父类型。没有名称启发式，也不会默认回退为 "Nat"。
- **归纳法的构造器查找**（`get_type_constructors`）：从注册表读取构造器名称；递归参数元数据来自通过 `register_variant_recursion` 填充的平行注册表 `variant_recursive_args`。

证明引擎不携带任何硬编码的标准库类型名称知识。每一项感知变体类型的决策都通过这些注册表进行。

## 解读可靠性诊断信息 {#reading-a-soundness-diagnostic}

当门控触发时，诊断信息会携带足够的信息以定位出错的证明步骤及修复方法。典型形态包括：

- `unknown inference rule '<name>'. Register it via ProofValidator::register_inference_rule before referencing it in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' — register it as an axiom or introduce it as a hypothesis before rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical distributivity shape`
- `induction: type '<name>' is not registered. Call ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the variant type via register_variant_type, or attach the type to a hypothesis like '<var> == SomeCtor(...)'.`

每条诊断信息都会指明失败的内容、原因以及修复所需的 API 调用。校验器绝不会发出笼统的“proof failed”——如果用户的策略有误，他们能明确知道是哪个门控被触发。

## 添加新规则 {#adding-a-new-rule}

在实现 `validate_<new_rule>` 时：

1. 确定该规则所依赖的**结构前提**（例如“公式必须是包含两部分的等式”、“前提必须带有量词”）。
2. 将该前提实现为一个独立的 `is_<shape>` 谓词，以便在测试中单独验证。
3. 校验器函数首先调用 `is_<shape>(args)`；不匹配时返回 `ValidationError::ValidationFailed`，并附带指明实际形态与预期形态的诊断信息。
4. **绝不要**在无操作直接放行后返回 `Ok(expected.clone())`。`apply_inference_rule` 的兜底分支正是多项可靠性漏洞的根源（参见 `inference_rule_soundness.rs` 和 `commutativity_soundness.rs` 回归测试套件），原因恰恰在于它走了那条捷径。

## 回归测试语料库 {#regression-test-corpus}

每个门控都由负向回归测试锁定：这些测试构造畸形或不匹配的证明项，并断言校验器会拒绝它们。该语料库位于 `crates/verum_verification/tests/` 下：

- `inference_rule_soundness.rs` — 未知规则 + 元数 + 量词形态门控。
- `hypothesis_content_check.rs` — 假设内容门控。
- `rewrite_condition_soundness.rs` — 条件重写门控。
- `recheck_smt_hypothesis_translation.rs` — SMT 重检上下文。
- `expr_eq_alpha_equivalence.rs` — `expr_eq_with_binding` 中的 α-等价性。
- `commutativity_soundness.rs` — 交换律运算符白名单。
- `exact_tactic_soundness.rs` — `exact` 结构化验证。
- `vcgen_errdefer_normal_path.rs` — 正常路径上 errdefer 的空操作语义。
- `iff_oeq_soundness.rs` — `IffOEq` 中 `iff_proof` 与所声明对之间的关联检查。
- `apply_def_soundness.rs` — `ApplyDef` 中 `def_proof` 必须以等式为结论的门控。

在整个语料库中，源码中记录的每一条“暂时先信任用户”的路径，都至少有一项负向测试来实际触发其可靠性门控。
