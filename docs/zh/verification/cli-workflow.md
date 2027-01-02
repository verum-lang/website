---
sidebar_position: 13
title: "CLI 工作流"
description: "验证 Verum 契约，分析证明失败的原因，并在 CI 中可靠地使用 JSON 报告。"
locale: "zh"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/zh/docs/verification/cli-workflow"
---

# CLI 工作流 {#cli-workflow}

先用 `verum check` 查找语法和类型错误，再用 `verum verify` 验证契约。[示例](#4-typical-invocations)展示了满足后置条件、违反后置条件和除零这三种情况。

## 快速开始 {#quick-start}

保存这个自包含模块，依次测试 `verum check`、`verum verify` 和 `verum run --interp`：

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. 命令概览 {#1-command-overview}

编辑代码时使用 `check` 和 `verify`。用 `analyze` 分析项目，用 `audit` 审查所依赖的假设。`smt-info` 显示可用的求解器，`smt-stats` 读取遥测数据。其他命令见 [CLI 参考](../tooling/cli.md)。

## 2. `verum check` — 检查文件或项目 {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### 标志 {#flags}

指定文件时，`--parse-only` 在语法分析后停止。对采用脚本语法的文件使用 `--script`，对工作区使用 `--workspace`。后两个选项不能同时使用。

### 退出码 {#exit-codes}

检查成功时返回 `0`。对文件进行语法分析或类型检查时发生编译错误会返回 `101`。遇到其他非零退出码，请查看诊断信息。

## 3. `verum verify` — 验证契约和定理 {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

指定 `FILE` 时，验证器分析单个文件。可以用 `--function NAME` 选择声明。省略路径时，请在项目根目录运行命令。需要单独的报告时，请逐个验证文件，并为每个文件指定不同的输出路径。

### 验证模式 {#mode-flags-layer-1-verificationlevel}

默认为 `--mode proof`。`thorough` 和 `certified` 分别选择对应的策略。验证单个文件时，`cubical` 和 `dependent` 也走证明流程。项目的 `runtime` 模式只做检查，不证明契约。

### 选择策略 {#strategy-flags-layer-2-verifystrategy}

`verum verify` 拒绝 `--mode static`，也不提供 `--strategy` 选项。要了解每个声明的 `@verify(...)` 请求如何处理，请参阅[策略调度](#ladder-dispatch-ladder)。

### 求解器选择 {#solver-selection}

默认为 `--solver auto`。使用 `--solver capability` 按求解器能力选择，或用 `--solver portfolio` 请求多种策略。比较多次运行时，请记录所选策略。

### 超时与预算 {#timeout-and-budget}

`--timeout 60` 以秒为单位设置求解器超时。`--budget 5m` 限制整个项目的验证时间。已经发出的查询可能稍后才完成。指定 `FILE` 时，CLI 会发出警告并忽略 `--budget`。

### 反例 {#counterexamples}

`failed` 结果可能在 `counterexample` 中包含文本形式的模型。请对照违反的条件检查模型中的值。没有模型或出现 `timeout` 都不能证明找到了[反例](./counterexamples.md)。

### 性能剖析 {#profiling}

`--profile` 分别显示分析、证明准备和验证的耗时。`--profile-obligation` 还会列出最多十项最慢的检查。`--profile-obligation` 和 `--export PATH` 都会启用性能分析。添加 `--show-cost` 可查看建议。

### 导出 {#export}

`verum verify FILE --export report.json` 写出验证报告。每次运行都应选择新的输出路径，并与源文件路径区分开。如果早期发生错误，旧报告可能仍保留在原处。

项目报告用 `files[].status` 记录每个文件的结果。证明策略通常记录在 `mode` 中。若 `mode` 为 `compare`，则证明策略记录在 `comparison_strategy` 中。 若因时间限制而跳过文件或比较步骤（`runtime_check`），相应状态为 `skipped_budget`，`budget_status` 为 `exhausted`。若没有跳过任何步骤但完成时已超时，则该字段为 `exceeded`。两种情况的退出码均为 `105`。

`verum export` 及其别名 `verum export-proofs` 支持 `typed-ir` 和 `owl2-fs`。请求 Lean、Coq、Agda、Dedukti 或 Metamath 证明证书时，命令会在写文件前返回 `106`。详见[证明导出](./proof-export.md)。

### 对比与交互模式 {#comparison-and-interactive-modes}

对于项目，`--compare-modes` 比较证明验证和普通检查。`--interactive` 和 `--interactive-tactic` 打开相同的交互会话。使用这些选项时请省略 `FILE`。

### 阶梯分派 (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` 单独运行项目的策略调度器。查看 `theorems[].verdict`。`open` 和 `timeout` 表示失败。`dispatch_pending` 在 `thorough` 和 `certified` 下表示失败，对其他策略只作提示。只有 `closed` 表示调度器完成了该证明义务。

如果声明的策略包含 `thorough` 或 `certified`，每条待处理的定理只计入 `pending_strict` 一次。在 `totals` 中，`dispatch_pending` 包含 `pending_strict`。`hard_failures` 为正时退出码为 `105`。`hard_failures = open + timeout + pending_strict`。

### 闭包缓存增量验证 (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

在项目中，`--closure-cache` 请求缓存定理的验证结果。`--closure-cache-root PATH` 还指定缓存目录。请使用相同的[输入](../tooling/incremental-cache.md)进行比较，并在确认缓存命中后再判断是否由缓存带来提速。

### 调试标志 {#debug-flags}

使用 `--dump-smt DIR` 和 `--solver-protocol` 检查求解器查询。`--check-smt-formula FILE` 单独检查一条 SMT 公式。仅指定 `--smt-proof-preference` 不会生成证书。

`--diff` 列出的变更文件不保证是唯一的验证对象。需要单独验证一个文件时，请指定其路径。

### 退出码 {#exit-codes-1}

正常执行 `verum verify FILE` 时，成功返回 `0`。验证错误（包括义务未满足和超时）返回 `105`。CLI 可能在返回 `105` 之前就写出了 JSON。参数无效等其他错误可能有不同的退出码。

## 4. 解读三种验证结果 {#4-typical-invocations}

在新目录中将以下代码保存为 `sample.vr`。三个函数都能通过类型检查，只有第一个满足全部证明义务。

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 检查输入 {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

这一步可以在运行验证器之前发现源代码错误。

### 4.2 验证返回值保持不变 {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

预期退出码为 `0`，并且只有一条结果，其 `function` 为 `unchanged`，`status` 为 `proved`。函数体返回的正是契约承诺的值。

### 4.3 验证后置条件被违反 {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

对于 `broken`，预期结果是 `105` 和 `failed`。函数体依然返回 `x`。任何满足 `result = x` 的模型都会违反严格不等式。请检查这一关系，无需依赖某个特定整数。

### 4.4 定位函数体中的错误 {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

对于 `quotient`，预期结果是 `105` 和 `failed`。即使没有显式的后置条件，也必须保证除法安全。模型给出 `b = 0`。可以通过前置条件要求除数非零，也可以在函数体中处理零值。

以下字段取自 `quotient.json` 的 `results[0]`。模型以文本形式提供，格式可能变化。

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 在 CI 中检查变更 {#4-5-migration-audit}

分别验证原始代码和只改动一个条件的副本。原始代码应成功，改动的声明应按预期失败，其余结果应保持一致。语法错误、超时或其他无关故障都会使这个测试失效。

## 5. `verum analyze` — 静态分析套件 {#5-verum-analyze-static-analysis-suite}

使用 `--escape` 检查引用逃逸，`--context` 检查上下文使用情况，`--refinement` 检查精化类型的覆盖情况。`--all` 请求全部三项分析。

## 6. `verum smt-stats` — 求解器统计 {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` 读取已记录的求解器统计数据。在使用 `--reset` 之前请保存数据。会话汇总可能包含多个文件。

## 7. `verum smt-info` — 后端诊断 {#7-verum-smt-info-backend-diagnostics}

如果相同的输入在本地和 CI 中产生不同结果，请比较两个环境中 `verum smt-info --json` 的输出。

## 8. `verum audit` — 可信边界枚举 {#8-verum-audit-trusted-boundary-enumeration}

使用 `verum audit --proof-honesty` 检查证明质量，用 `--framework-axioms` 审查假设。选择 `--format json` 获取机器可读的审计输出。

## 9. 配置文件参考 {#9-configuration-file-reference}

在项目的 `verum.toml` 中设置默认时间预算，必要时在命名配置中覆盖该值。

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

用 `verum verify --verify-profile release` 选择此项目配置。显式指定的 `--budget` 优先。

## 10. 互操作性 {#10-interoperability}

### 10.1 退出码契约 {#10-1-exit-code-contract}

在 CI 中先检查进程退出码，再通过 `results[].function` 查找每条预期声明。检查 `status`，若存在 `diagnostic` 则一并查看。拒绝缺失或重复的结果。

分别统计 `proved` 和 `tactic_checked`。`no_obligations` 表示没有需要证明的义务。`assumed`、`admitted`、`skipped` 和 `timeout` 都不能表明证明已完成。

对于定理，`function` 的值可能是 `theorem workspace_window_fits`。匹配名称时请保留前缀。对于反向测试，还应检查 `counterexample` 是否包含预期的值。

汇总字段 `failed` 包含三种结果。请逐项查看每个声明的 `results[].status`。状态为 `failed` 的记录可能附有反例。`interrupted` 表示验证中断，`inconclusive` 表示验证未能得出结论。后两种情况都无法判定命题的真假。

### 10.2 读取对应的 JSON 格式 {#10-2-json-schema-stability}

`verify FILE --export PATH` 输出 `results` 和汇总计数。`verify --ladder --ladder-format json` 输出 `theorems` 和 `totals`。`audit --format json` 有自己的格式。`verum verify` 没有通用的 `--json` 选项。

### 10.3 LSP 与 Studio {#10-3-lsp}

`--lsp-mode` 或 `VERUM_LSP_MODE` 以每行一条 JSON 的形式输出诊断。`--export` 和常规退出码仍然有效。项目验证单独使用 `--mode runtime` 且不进行比较时，CLI 输出纯文本，忽略 `--budget` 和 `--export`。

[Studio](../tooling/studio.md) 使用 `verum-source-replay` 检查单个证明。请将选中的声明和配置与单独生成的 CLI 报告一起记录。

## 11. 故障排查速查表 {#11-troubleshooting-quick-table}

| 现象 | 措施 |
| --- | --- |
| 没有报告 | 检查目标目录、源代码诊断和 LSP 模式。 |
| 意外成功 | 检查声明名称、`no_obligations` 以及结果集是否为空。 |
| 验证缓慢 | 用 `--profile-obligation` 区分求解器耗时与分析、准备耗时。 |
| 缺少证书 | 查看请求的格式和 `106` 对应的诊断。 |

## 12. 延伸阅读 {#12-see-also}

- [渐进式验证](./gradual-verification.md)
- [可信内核](./trusted-kernel.md)
- [SMT 路由](./smt-routing.md)
- [反例](./counterexamples.md)
- [工具链 → CLI](../tooling/cli.md)
