---
sidebar_position: 12
title: 性能调优
description: "Verum 文档：性能调优。"
locale: "zh"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/zh/docs/verification/performance"
---

# 验证性能 {#verification-performance}

> 验证时间是一种与编译时间或运行时间截然不同的资源。
> 本页是针对“我的证明太慢”的故障排查指南——涵盖理论分类开销、
> 反射展开开销、量词实例化触发器、缓存策略以及具体的修复模式。

如果你的 `verum verify` 运行在几秒内完成，那么现在还不需要阅读本页。
如果它需要几分钟、几小时，或者无法完成——请从这里开始。

:::note{title="本页上的 CLI 标志"}
本页引用的每一个标志——`--profile`、`--profile-obligation`、
`--show-cost`、`--dump-smt`、`--solver-protocol`、`--check-smt-formula`、
`verum smt-stats`——均属于已发布的 CLI 接口。
:::

---

## 快速开始 {#quick-start}

将验证关键检查拆分为小型的线性辅助函数，使求解器能够在不出现非线性爆炸的情况下快速证明不变式：

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. 验证时间消耗在哪里 {#1-where-verification-time-goes}

每条验证义务都会经过五个阶段：

1. **生成（Emission）** —— 在 `verum_types` 中构建 IR 级义务。开销低，复杂度为 O(函数体大小)。
2. **转换（Translation）** —— 通过 `verum_smt::translate` 将 IR 转换为 SMT-LIB。
   耗时与命题大小呈线性关系，外加命题所触及的每个被反射函数对应的一条定义公理。
3. **路由（Routing）** —— 能力分类。开销极低，对转换后公式的理论组合而言为 O(1)。
4. **求解（Solving）** —— 对大多数义务而言是主要耗时来源。
   与公式大小呈非线性关系；在最坏情况下呈指数级。
5. **交叉验证与内核检查（Cross-validation and kernel checks）** —— 在 `Certified` 策略下，
   运行正交的验证技术会增加求解器的挂钟时间；在 `verum_kernel` 中检查
   封闭原生证明项（`.vproof` / `verum-native/1`）耗时与项大小呈线性关系
   （注意 `replay_smt_cert` 仅校验信封字段，并返回
   `Err(KernelError.UnsupportedSmtCertificate)`，而不会回放不透明的求解器轨迹）。

使用 `verum verify FILE --profile-obligation` 列出最多十条最慢的验证义务，
并使用 `verum smt-stats` / `verum smt-stats --json` 查看聚合路由与按理论分类的统计信息。

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. 理论分类开销特征 {#2-theory-taxonomy-cost-profile}

在 `--solver auto` 下，路由器会为每个理论类别选择开销最低的后端。
各类理论的典型单条义务求解器预算如下：

| 理论 | 每条义务的典型耗时 | 后端 | 升级开销 |
|------|--------------------|------|----------|
| Bool / LIA | 1–10 ms | 主适配器 | 极少；若发生升级，请使用反射。 |
| LRA（线性实数） | 5–30 ms | 主适配器 | 非线性算术引发开销跃升。 |
| 位向量（< 64 位） | 5–20 ms | 主适配器 | 在 256+ 位时出现位宽爆炸。 |
| 数组 + LIA | 10–50 ms | 主适配器 | 外延性约 ~ 200 ms。 |
| 字符串（基础） | 20–200 ms | 支持字符串的适配器 | 带量词的字符串可能达到数秒。 |
| 非线性算术 | 50–5,000 ms | 支持 NLA 的适配器 | 高度依赖于多项式次数。 |
| FMF 量词 | 100–10,000 ms | 支持 FMF 的适配器 | 限定域范围或使用纯辅助函数；通常可提速 10×。 |
| 混合理论 + 量词 | 500+ ms | 组合求解（Portfolio） | 来自反射提示的收益最大。 |

如果你的义务处于前两行，它已经很快了。
如果它处于后两行，则适用 §5 中的修复模式。

---

## 3. 反射的开销 {#3-what-reflection-costs}

反射是自动的：一个纯的、单表达式的、参数化的函数，只要其函数体属于可转换片段，
就会生成一个 `declare-fun` 外加一条全称量化的定义公理。
这里没有可调节的展开旋钮，因为不存在递归编码——自调用函数根本不会被反射。

每个被反射函数的开销：

- **一条定义。** 一条由求解器按需实例化的量化等式。其本身开销可忽略不计。
- **它的声明。** 不透明参数种类（sort）以及函数体使用的任何字段或方法投影都会增加
  `declare-sort` / `declare-fun` 行，并在整个模块内去重。
- **它的调用方。** 复合谓词是一次调用而非复制粘贴：
  `a() && b()` 的开销是那两条定义再加上一条额外定义，而不是内联展开它们各自的函数体。

真正变得昂贵的是目标（goal）一侧——谓词函数体中的量词，以及位于其下的非线性算术。

**修复模式**：

1. 保持叶子节点小巧且不含量词。字段投影或比较操作是免费的；而函数体内的 `forall` 则不是。
2. 当谓词必须递归时，保持其不被反射，并将其保证写成显式的 `requires` / `ensures`。
   这样义务会变得显式可见，而不是悄无声息地处于无约束状态。
3. 如果某个目标无法闭合，在调优任何参数之前先使用 `VERUM_TRACE_PROOFS=1` 运行——
   由从未被反射的谓词导致的未证明目标，在表象上与真正困难的义务完全相同，
   而两者的解决手段截然相反。

有关可转换片段、种类及生成的 SMT-LIB，请参阅[精化反射](./refinement-reflection.md)。

---

## 4. 量词触发器开销 {#4-quantifier-trigger-costs}

全称量词（`forall x. P(x)`）是求解器失控的最大单一来源。
SMT 求解器通过*实例化（instantiation）*处理它们：每当求解器发现与某个触发器模式匹配的项时，
就会在该项上实例化该量词。

Verum 的转换器（`verum_smt::translate` 内部的 `PatternExtractor`，对外输出公开的 `TriggerDiagnostic` 记录）会自动从量词函数体中提取触发器——
表层语法中没有手动触发器属性。当量词函数体仅包含已解释运算符或嵌套的无界绑定器时，
自动触发器提取可能无法找到良好模式，或过度实例化从而引发证明搜索爆炸。

**诊断方法**：运行 `verum smt-stats`（或检查 `verum smt-stats --json` 中的 `per_theory`）
以查看按理论分类的目标数量与平均求解耗时。

**修复模式**：

```verum
// 尽量优先使用有界域，而非无界量词：
ensures forall i in 0..xs.len(). xs[i] >= 0

// 将已解释的算术表达式包装在纯被反射辅助函数中，使自动模式提取
// 拥有可供实例化的未解释函数头部：
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// 避免嵌套的无界量词（`forall x: Int. forall y: Int. ...`）；
// 请改为拆分为引理或显式归纳。
```

### 4.1 触发器诊断（W502 / W503 / W504） {#4-1-trigger-diagnostics-w502-w503-w504}

Verum 会对每一个提取出的量词触发器（`verum_smt::translate::TriggerDiagnostic`）执行结构化校验。
触发器会针对三类结构层面缺陷进行检查——这正是 SMT-LIB / Simplify 文献中标记为
“触发器将悄无声息地失效”的同一组清单：

| 代码 | 缺陷 | 修复方法 |
|------|------|----------|
| W502 | 无约束变量引用 | 触发器未提及任何量词变量——它永远不会触发。请重构量词函数体，使其子项引用约束变量。 |
| W503 | 缺少约束变量 | 覆盖不完整——部分约束变量未被提取出的模式覆盖。请引入覆盖所有约束变量的辅助谓词或拆分该量词。 |
| W504 | 已解释头部（Interpreted head） | 触发器的最外层头部是 `+` / `<=` / `=` / 布尔组合子。SMT 求解器绝不会在已解释头部上进行实例化——请将操作数包装在纯被反射辅助函数中或限定域范围。 |

该校验会对每一个提取出的触发器无条件运行——生成数千个触发器的项目
能立即看到任何结构性缺陷。W 编码的诊断信息携带 `tag()` + `summary()`，
供 CLI / LSP 渲染器使用。

`W504` 反模式示例：

```verum
// 已解释头部 `+`：对 `x + y` 进行自动模式提取会触发 W504，
// 因为 `+` 是已解释运算符。
ensures forall x: Int, y: Int. x + y == y + x
```

重写方式：

```verum
// 使用辅助的纯被反射函数，使提取出的模式拥有未解释函数头部（`sum(x, y)`）。
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. 具体修复方案 {#5-concrete-remediation-recipes}

### 5.1 “求解器返回 `unknown`” {#5-1-solver-returned-unknown}

从这里开始：

```bash
verum verify --solver portfolio --timeout 300 <target>
```

如果仍返回 `unknown`，可采取以下任一措施：

1. 限定量词域（`forall i in 0..n`）或将已解释头部包装在纯被反射辅助函数中，以便自动触发器提取生成干净的模式。
2. 为递归谓词提供非递归表述，或者保持其不被反射并将其保证声明为显式的 `requires` / `ensures`。
3. 在结构化证明块中通过 `have` 步骤将义务拆分为子目标。
4. 如果证明本身成立但单一求解器因启发式策略失败，可升级至 `--mode thorough`（或 `@verify(thorough)`），以执行组合求解竞速并伴随更长的超时。

### 5.2 “我的证明在 CI 中很慢” {#5-2-my-proof-is-slow-in-ci}

在两端检查 `verum version --verbose` 和 `verum smt-info`。工具链版本漂移或验证预算差异是“本地很快、CI 很慢”的最常见原因。请在 CI 中固定精确的 `verum` 工具链版本，并在 `Verum.toml` 中显式声明 `[verify.profiles.ci]` 预算：

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 “谓词似乎毫无意义” {#5-3-the-predicate-seems-to-mean-nothing}

针对从未被反射的谓词的目标并不是“难”——而是“无约束”，
并且它失败的方式与真正未闭合的义务完全相同。
请先运行 `VERUM_TRACE_PROOFS=1` 并检查反射警告：被跳过的条目会指出导致其失败的叶子节点。
为无约束的目标调优求解器是在错误的层面上浪费时间。

### 5.4 “组合求解结果不一致” {#5-4-portfolio-disagreement}

`Certified` 策略要求两个后端达成一致。如果它们意见不一：

```bash
verum verify --mode proof <target> --compare-modes
```

这会记录分歧而不会使构建失败，从而便于你排查是某个求解器存在缺陷还是编码存在歧义。
常见原因：各适配器对非线性算术的处理方式不同，或者存在某个未被反射的用户自定义函数，
各求解器按各自的方式将其符号保留为未解释符号。

### 5.5 “每条义务超时” {#5-5-timeout-per-obligation}

通过 `--timeout` 增加超时。但请先确认该义务确实是可证明的：

```bash
verum verify --solver portfolio --timeout 600
```

如果两个后端在 600 秒内都无法使其闭合，该义务很可能超出了可判定 SMT 的范围——
你需要引入结构（例如 `proof by induction(…)` 块）或框架公理。

### 5.6 “我只改了一行，现在有 100 条义务失败了” {#5-6-i-changed-one-line-and-now-100-obligations-fail}

你的修改使某条共享引理或不变量失效了。使用以下命令：

```bash
verum verify --diff HEAD~1
```

以显示相对于上一提交有哪些义务发生了回归。
单一职责原则意味着你恰好改动了一条不变量；输出结果会告诉你哪 99 条义务依赖于你修改的那一条。

### 5.7 “证明在本地通过，但升级标准库后失败了” {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

标准库自动注册的精化公理会在不同版本之间发生变化。
请固定标准库版本，并在每次发布时参阅迁移指南。

---

## 6. 缓存 {#6-caching}

Verum 在多个层级上缓存验证结果：

1. **会话内缓存**：每次 `verum verify` 运行都会记住 SMT-LIB 哈希值与先前查询相匹配的义务解答。
2. **跨会话缓存**：在 `verum.toml` 中通过 `[verify]`（`cache_dir`、`cache_max_size`、`cache_ttl`、`distributed_cache`）与 `[verify.solver.cache]`（`max_size`、`max_size_bytes`、`ttl`、`statistics_driven`）配置缓存存储与淘汰策略，并在命令行上向 `verum verify` 传入 `--cache`（或在项目模式下使用 `--closure-cache` / `--closure-cache-root PATH` 以启用逐定理闭包哈希缓存）。所有缓存旋钮请参阅 [求解器调优](./solver-tuning.md)。

如果缓存复用率低于预期：

- 检查 `obligation_hash` 是否稳定——它们依赖于 SMT-LIB 规范化。
  不稳定的标识符（例如用户代码中新生成的 `Skolem_<n>` 常量）会破坏缓存。
- 确认本次调用启用了 `--cache` 或 `--closure-cache`，且 `[verify.solver.static] enable_caching` 未被设为 `false`。

### 6.1 缓存失效 {#6-1-cache-invalidation}

缓存条目在以下情况失效：

- SMT 后端版本发生变更。
- 公式的义务哈希值不匹配。
- 内核版本升级（模式变更）。
- 通过删除 `.verum/verify-cache` 或运行 `verum clean --all` 手动失效
  （请注意，`verum smt-stats --reset` 仅清除 `smt-stats.json` 路由遥测数据，不会清除已缓存的 SMT 判定结果）。

---

## 7. 分析单条义务的性能 {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

如果单项检查很快，但整个命令耗时较长，请比较 `timings.analysis_secs`（加载和类型检查）、`timings.preparation_secs`（证明准备）和 `timings.verification_secs`（验证）。三项之和等于 `total_time_secs`。

验证时间已包含直接调用求解器检查契约（`contract_solver_secs`）和函数体（`body_solver_secs`）的耗时。这两个字段均位于 `timings` 下，再加到总耗时中会造成重复计算。

终端最多显示 10 条记录。`timings.obligations` 包含所有计时记录，包括失败的检查。`name` 表示检查名称，例如 `sort.ensures[0]` 或 `sort.body obligations`，`secs` 表示耗时，单位为秒。如果没有单项计时记录，终端会按函数显示总耗时。

### 7.2 SMT 调试侧通道 {#7-2-smt-debugging-side-channels}

三个环境变量开关控制诊断输出（可由 CLI 标志或用户导出）：

| 环境变量 | CLI 标志 | 效果 |
|----------|----------|------|
| `VERUM_DUMP_SMT_DIR` | `--dump-smt DIR` | 将每次求解器查询写入 `DIR/<prefix>-<NNNNN>.smt2`。 |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol` | 将 `[→]` 发送与 `[←]` 接收行流式输出到 stderr。 |
| `VERUM_LSP_MODE` | `--lsp-mode` | 将验证诊断以换行分隔的 JSON 输出到 stdout。 |

这三者均为**按需付费**：验证引擎会在环境变量检查处直接短路诊断调用，
因此 CI 默认配置（未设置环境变量）不会产生任何可观测开销。
所有内部引擎均经过同一套 `solver_diagnostics` 辅助函数——
单个 IDE 适配器即可统一消费诊断输出，无需特殊处理。

### 7.3 可往返复现的转储文件 {#7-3-round-trippable-dumps}

`--dump-smt` 的输出可直接重放：

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … 查询已转储为 /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefixes: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

当某条特定义务较慢、且你希望在不每次重新运行完整 Verum 流水线的情况下
迭代调整求解器标志时，请使用这一循环。

---

## 8. 当“慢”是合理结果时 {#8-when-slow-is-the-right-answer}

某些义务确实天生计算昂贵。例如：

- **跨层级证明**（物理层级的定理调用了来自另一层级的范畴论公理）
  在 Certified 策略下可能需要运行 10s–60s。这是交叉验证的代价。
- **并发数据结构中的大状态不变量** —— 理论组合非常复杂。
- **深度达到 5 层以上的精化链** —— 传递展开后的谓词会变得很庞大。

逃生阀是**策略降级（strategy demotion）**：在 CI 中以 `Formal` 策略运行该义务（快速构建），
仅在发布分支上以 `Certified` 策略运行。可在 `verum.toml` 的 `[verify.profiles.<name>]` 下配置具名配置文件
（通过 `verum verify --verify-profile <name>` 选用；请注意，按模块的
`[verify.modules."..."]` 表仅作为前瞻性清单条目解析，尚未接入验证分派流程）：

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. 实战示例：优化慢证明 {#9-worked-example-optimising-a-slow-proof}

假设 `verum verify src/sort.vr --profile-obligation` 报告：

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**第 1 步** —— 转储该义务：

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**第 2 步** —— 检查 `target/dump/` 下转储的 `.smt2` 文件。
重点排查：

- 无界量词嵌套深度。
- 被反射的定义 —— 目标触及的每个谓词对应一个 `(declare-fun …)` 及其 `(assert (forall …))`。
- 缺失结构分解或已解释量词头部（`W504`）。

**第 3 步** —— 用对 `xs` 的显式参数化归纳替换外层无界量词：

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**第 4 步** —— 重新验证单个函数：

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

检查更新后的计时行，确认该义务现在已在预算内完成消解。

---

## 10. 另请参阅 {#10-see-also}

- [SMT 路由](./smt-routing.md) —— 后端如何被选中及其原因。
- [精化反射](./refinement-reflection.md) —— 哪些函数会被反射、反射为何种形式，以及片段边界在哪里。
- [CLI 工作流](./cli-workflow.md) §6–7 —— `smt-stats` / `smt-info` 命令。
- [反例](./counterexamples.md) —— 当证明*失败*而非变慢时的处理方式。
