---
sidebar_position: 3
title: 渐进式验证
description: "从运行时断言到交叉验证的证明证书与一致性检查，构成十三级验证策略阶梯。"
locale: "zh"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/zh/docs/foundations/gradual-verification"
---

# 渐进式验证 {#gradual-verification}

在 Verum 中，验证是一个**连续谱系**，而非非此即彼的模式开关。单个程序通常会横跨这十三种策略——在原型代码上使用 `runtime`，在业务逻辑上使用 `formal`，而在那几页“必须正确否则火箭就会坠毁”的关键代码上使用 `certified`。

本页说明这条策略阶梯、每种策略的语义与成本，以及何时应当攀登更高一级台阶。

## 快速开始 {#quick-start}

在单个可执行模块中结合精化类型、受检函数后置条件以及由 SMT 消解的定理：

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## 核心原则：声明意图，而非绑定后端 {#principle-intent-not-backend}

`@verify(...)` 接收的是**策略**，而非求解器名称。编译器会通过其能力路由器（capability router），根据验证目标的形态将其分派给单个适配器、组合求解器（portfolio）、综合引擎（synthesis）或纯策略搜索（pure tactic search）。当未来版本引入更强大的后端时，你的注解无需任何修改。

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

`@verify(formal)` 属性表达的是“使用一切可行的手段证明它”。路由器会检查验证义务所属的理论——线性整数算术、无量词数组理论、位向量理论——并据此挑选合适的适配器。

有关分派规则，请参阅 [verification/smt-routing](/zh/docs/verification/smt-routing)。

## 十三种验证策略 {#the-thirteen-strategies}

语法规范本身的枚举定义（`grammar/verum.ebnf`）：

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**意图**：“在运行时检查”。

- `assert`、`requires`、`ensures` 以及精化谓词都会转化为**运行时 panic 检查**。
- 不运行 SMT，不进行静态证明。
- 开销：每次调用纳秒至微秒级；若使用 `debug_assert` 且为 release 构建，检查会被消除。
- 适用场景：原型开发、探索性代码、不变量尚未完全明晰的热点路径。

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires 与 ensures 均在运行时检查
}
```

### `static` {#static}

**意图**：“用类型系统能查的都查一遍”。

- 数据流分析：未使用的可变状态、未初始化读取、遗漏的模式匹配分支。
- CBGR（基于能力与代际的引用）：引用分层（请参阅 [language/cbgr](/zh/docs/language/cbgr)）。
- 当精化谓词属于 SMT 原生且可判定的片段时进行精化类型检查。
- 不会为非平凡验证义务启动求解器——这些义务会退化为运行时检查。
- 开销：仅存在于编译期；可通过 `@verify(static)`、`[verify].default_strategy = "static"` 或构建配置文件中的 `verification = "static"` 显式启用。
- 适用场景：编译器静态检查已足以满足需求的绝大多数代码。

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // 无需除零运行时检查
}
```

### `formal` {#formal}

**意图**：“使用 SMT 引擎证明每一项验证义务”。

- 所有可由 SMT 消解的目标都会发送给求解器。
- 求解器按配置的超时运行（`verum.toml` 中的 `[verify].solver_timeout_ms` 默认为 10 000 ms；CLI 上的 `verum verify --timeout` 默认为 120 s）。
- 不可满足的目标会直接变为编译错误，并附带反例。
- 开销：每项义务 10 ms – 10 s。
- 适用场景：业务逻辑、领域不变量、常规服务中的关键函数。
- 这是**推荐的起步台阶**。它能捕获绝大多数高价值的验证收益，同时不会拖垮编译时间。

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**意图**：“这是我写的策略证明——请重新校验它”。

历史上曾是 `formal` 的别名；如今是一个**独立**策略：

- 用户提供一个 `proof { … }` 策略块；可信内核对其进行重新校验。
- 允许无上限的用户编写投入，产出经过机械化检查的结果；支持归纳法以及纯 SMT 无法触及的一切证明（ν = ω + 1 —— 首个在能力上支配纯 SMT 的台阶）。
- 适用场景：定理（相对于代码契约而言），以及任何需要归纳或引理分解的证明。

### `fast` {#fast}

**意图**：“尽可能快地证明；其余降级为运行时检查”。

- 使用较短超时的 SMT（基础 `[verify].solver_timeout_ms` 的 `0.3×`）。
- 超时的验证义务会静默降级为运行时检查。
- 编译器会记录验证耗时与开销明细（请参阅 `verum verify --profile --show-cost`）。
- 开销：编译速度比 `formal` 快 3 倍；已证明的义务无额外运行时开销，降级的义务带有小额检查开销。
- 适用场景：快速迭代开发循环、特性分支 CI、编译时间痛点高于一切的非核心代码。

权衡：你可能会合入一个在更严格策略下会被拒绝的实现。发布前请在主分支运行 `@verify(formal)`。

### `complexity_typed` {#complexitytyped}

**意图**：“在有界算术理论内部消解多项式时间验证义务”。

- 有界算术验证：验证义务通过编译指示（pragma）选定的 `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` 层次进行路由。
- 在阶梯上严格位于 `fast` 与 `formal` 之间（ν = 3）。
- CI 预算 ≤ 30 s；遇到 UNKNOWN 时与 `fast` 类似，保守降级为接受。
- 适用场景：复杂度敏感代码，其中*资源上界本身*就是契约的一部分（多项式时间保证、可行性证明）。

### `thorough` {#thorough}

**意图**：“并行投入一切可用手段”。

- 并行竞速运行所有可用的求解器适配器与策略搜索方案。
- 最先成功关闭目标者胜出。
- 失败的策略会换用不同的 tactics、引理集和启发式规则重试。
- 要求完整的规约纪律：必须显式提供 `decreases`、`invariant`、`frame` 子句（ν = ω · 2）。
- 开销：编译时间约为 `formal` 的 2 倍；运行时零额外开销。
- 适用场景：`formal` 无法关闭的困难目标；重度验证模块；发布前的收紧检查。

### `reliable` {#reliable}

**意图**：“必须有两个独立的求解器达成一致”。

历史上曾是 `thorough` 的别名；如今是一个**独立**策略：

- 先运行 `thorough`，随后要求**多个独立验证引擎**一致返回 UNSAT；任何分歧都会降级为 UNKNOWN（ν = ω · 2 + 1）。
- 开销：约为 `thorough` 的 2 倍。
- 适用场景：其可靠性将被正式引用的结果——评审门禁、防范求解器自身缺陷、`certified` 之前的交叉核验。

### `certified` {#certified}

**意图**：为精确陈述要求可独立核验的证据。

仅靠策略名称本身并不提供该证据。必须核查验证报告中的实际证据种类与检查器结果。求解器之间的一致性、结构化证书信封或源码溯源记录都不是原生证明项。`verum check --export-proofs` 也不会产出通用的外部证书归档。

[原生证明回放配置文件](/zh/docs/tooling/native-proof-replay)为其所接纳的判断提供了一条具体的检查路径。其精确源码配置文件将依值逻辑定理与有限函数体契约区分开来。成功完成回放要求实际陈述与证书在所选基础体系和资源限制下同时通过两套原生算法检查。不受支持的陈述与资源耗尽均明确计为未成功。

在完整的带类型源码陈述与证明能够无损通过翻译之前，[外部项目证明导出](/zh/docs/verification/proof-export)仍不可用。一个验证标签并不能确立合规认证，也不等同于已证明源码与可执行行为之间的对应关系。

### `coherent_static`、`coherent_runtime`、`coherent` {#coherentstatic-coherentruntime-coherent}

**意图**：“不仅验证声明（α），还要验证它与运行时语义（ε）之间的一致性”。

一致性策略族会对两份产物进行交叉核验——静态的 α-证书与 ε-侧（即附着在 `@enact(epsilon = ...)` 上的运行时行为声明）：

- **`coherent_static`** —— α-侧采用 `certified` 风格验证，ε-侧则通过**符号化** ε-声明加以消解；无需运行时监控器。多项式复杂度；CI 预算 ≤ 60 s（ν = ω·2 + 3）。
- **`coherent_runtime`** —— α-侧为 `certified`，ε-侧在运行时通过运行时 ε-监控层进行检查（注意，在完整的一致性规则内核验证完成之前，`verum audit --coherent` 当前会报告待定状态）。轨迹有界；CI 预算 ≤ 5 min（ν = ω·2 + 4）。
- **`coherent`** —— 最严格的形式：α-表达与 ε-坐标**双方**均在编译期消解，并由内核对两份证书重新检查。最坏情况单指数复杂度；CI 预算 ≤ 30 min（ν = ω·2 + 5）。

该策略族由 `verum_kernel::eps_mu` 一致性机制提供支持（请参阅[行动对偶](../verification/actic-dual.md)与[验证章节中的渐进式验证](../verification/gradual-verification.md)）。适用场景：证明语料库与内核代码，要求静态证明的论断必须可证地与可执行语义保持一致，而非仅仅彼此并存。

### `synthesize` {#synthesize}

**意图**：“不要检查我的实现；请直接根据规约生成实现”。

- 将规约视为程序综合问题。
- 生成一个能够可证明地满足给定 `requires` / `ensures` 与类型签名的函数体。
- 适用于手写过于繁琐的简单代数代码、查找表、状态机。
- 开销：受搜索深度限制——实际场景中约为 `formal` 的 5 倍。
- 适用场景：样板代码生成、“我知道要什么结果，但不想手写实现过程”的问题。

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // 函数体由编译器综合生成
}
```

综合引擎的搜索能力是有界的；复杂的综合目标（包含存在量词或递归）目前会失败。除非函数确实属于机械性生成范畴，否则建议自行编写代码并配合 `formal` 使用。

## 未标注 `@verify` 时的默认策略 {#default-without-a-verify-annotation}

未加注解的函数遵循当前活动的项目配置（profile）和清单默认值：`application` 与 `systems` 配置文件在 `dev` 和 `release` 下均默认为 **`runtime`**，而 `research` 配置文件在 `dev` / `test` 下默认为 **`formal`**，在 `release` 下默认为 **`certified`**。另外，`verum.toml` 中的 `[verify].default_strategy` 默认为 **`"formal"`**（同时 `solver_timeout_ms = 10000`）。

如需显式配置项目级验证默认值：

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## 贴近实战的混合使用示例 {#a-realistic-mixture}

```verum
// 热点路径，施以高强度证明
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// 领域逻辑；充分发挥 SMT 威力
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// 普通代码 —— 遵循当前活动配置文件的默认值
public fn format_duration(d: Duration) -> Text { ... }

// 原型代码；留待后续细化
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

每一项注解都是显式的。在代码评审时，你可以直接扫描策略标签并追问：“为什么这里还停留在 `runtime`？”或者“这段代码是否配得上 `certified`？”。

## 沿阶梯向上迁移 {#moving-up-the-ladder}

向上升级是**机械化的过程**：

1. 从 `runtime` 起步。编写断言，运行测试。
2. 查看 `verum verify --profile --show-cost`（或 `verum verify --ladder`）——它会报告逐函数的耗时、开销明细以及策略判定结果。
3. 使用精化类型或 `ensures` 子句为热点不变量添加类型标注。
4. 升级至 `@verify(formal)`；编译器随即生成 SMT 验证义务。
5. 对于最关键的切片，进一步提升至 `@verify(thorough)` 或 `@verify(certified)`。

在每一步中，**业务代码本身都不必修改**——变化的只有保证强度。

## 开销汇总 {#costs-summary}

| 策略       | 相对基线的编译时间 | 运行时开销       |
|----------------|---------------------------|--------------------|
| `runtime`      | 相同                      | 每次调用执行 panic 检查 |
| `static`       | 相同（基线）           | 零               |
| `fast`         | 每个函数 +5–15%       | 存在少量 panic 检查  |
| `complexity_typed` | 有界（≤ 30 s CI 预算） | 零（UNKNOWN 按 `fast` 降级） |
| `formal`       | 每个函数 +20–50%      | 零               |
| `proof`        | 取决于用户策略编写时间；内核复检很快 | 零 |
| `thorough`     | 每个函数 +50–150%     | 零               |
| `reliable`     | ≈2× `thorough`（双求解器） | 零            |
| `certified`    | 每个函数 +200–500%    | 零               |
| `coherent_static` | 多项式时间（≤ 60 s CI 预算） | 零        |
| `coherent_runtime` | ≤ 5 min CI 预算        | 在跟踪路径上运行 ε-监控器 |
| `coherent`     | 最坏情况单指数时间 | 零           |
| `synthesize`   | 每个函数 +500%+       | 零               |

以上数据均以完全未验证的基线作为参照。实际数值取决于验证目标的复杂度；在调优良好的项目中，编译开销通常更接近 10 倍，在极少数病态目标上则可能达到 100 倍。

## 渐进式验证*并不*意味着什么 {#what-gradual-does-not-mean}

渐进式验证并不是“运行时花更多钱换取更多保证”。SMT 消解在**运行时完全免费**——已证明的验证义务会被彻底擦除。

你真正付出的是编译时间以及撰写不变量的认知成本。当更多性质被证明后，最终**产物**——二进制文件——往往反而**更小**，因为冗余的运行时检查已被移除。

渐进式也并不意味着信任的**连续过渡**：一个 `runtime` 函数不会被 `formal` 调用方“部分信任”。调用方的 `formal` 注解意味着“证明你自身的验证义务”；如果其中某些前提来自 `runtime` 被调用方，求解器会将其视为公理——这一点会在证明输出以及任何经过繁饰（elaborated）的 `.vproof` 证书（可通过 `verum check-proof` 重新检查）中清晰标明。

## 跨调用边界的 `@verify` 策略交互 {#interaction-with-verify-strategies-across-call-boundaries}

当一个 `@verify(formal)` 函数调用一个 `@verify(runtime)` 函数时：

- 被调用方的 `ensures` 在调用方的上下文中成为一条**编译期假设**。
- 被调用方的 `requires` 仍必须在调用点处（按调用方的策略）完成消解。

这是验证策略唯一不满足严格可加性的地方——但也是最合理的默认行为。它使得“形式化核心 + 运行时外壳”的架构得以顺畅运转：外壳函数使用 `runtime`，不承担证明义务，但其签名契约能够支撑核心层的证明。

## 工具链支持 {#tooling}

- **`verum check`** —— 在当前活动配置下运行类型检查和静态检查。
- **`verum check -Z verify.default_strategy=formal`**（或 **`verum build --verify formal`**）—— 从 CLI 临时覆盖默认验证策略。
- **`verum verify --profile` / `--show-cost` / `--ladder`** —— 报告逐函数的验证耗时、开销明细以及 13 级策略阶梯判定结果（传入 `--export <PATH>` 可保存为 JSON）。
- **[原生证明回放](/zh/docs/tooling/native-proof-replay)** —— 在显式配置文件下检查精确的原生判断或受支持的源码声明。

完整命令集请参阅 [tooling/cli](/zh/docs/tooling/cli)。

## 延伸阅读 {#see-also}

- **[工程原则](/zh/docs/foundations/principles)** —— 原则 4。
- **[verification/gradual-verification](/zh/docs/verification/gradual-verification)** —— 各类策略如何组合的底层机制。
- **[verification/smt-routing](/zh/docs/verification/smt-routing)** —— 路由器如何选择求解器后端。
- **[verification/proofs](/zh/docs/verification/proofs)** —— 将函数沿验证阶梯逐步升级的完整示例。
- **[language/proof-dsl](/zh/docs/language/proof-dsl)** —— 支撑 `formal` / `certified` 策略的定理级证明语言。
