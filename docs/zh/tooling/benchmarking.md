---
sidebar_position: 19
title: 持续基准测试
description: "Verum 文档：持续基准测试。"
locale: "zh"
canonicalId: "tooling/benchmarking"
canonicalSha256: "6ee12cfdfb54042e"
slug: "/zh/docs/tooling/benchmarking"
---

# `verum benchmark` — 与 Coq / Lean4 / Isabelle / Agda 的横向对比 {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` 是用于评估证明辅助器生态格局的横向对比工具。对一个或多个系统运行固定的参考测试套件，并在性能、信任与能力等标准维度上输出带类型的对比矩阵。

其核心目标是**可复现性**：任何人都可以重新运行套件并验证这些数字。不做空洞宣传——只看可验证的实测结果。

## 心智模型 {#mental-model}

Verum 对五种证明辅助器进行基准测试：

- **Verum** —— 与其他系统进行对比的主体。
- **Coq**（也可通过别名 `rocq` 指定）—— `coqc`。
- **Lean 4** / **Mathlib**（别名：`lean`、`mathlib`、`mathlib4`）—— `lean`。
- **Isabelle/HOL**（别名：`isabelle/hol`、`hol`）—— `isabelle`。
- **Agda** —— `agda`。

针对每个 (system, theorem) 组合，运行器会输出一条 **BenchmarkResult**，其中包含系统标签、套件与定理标识符、测量指标、数值、Unix 时间戳，以及可选的可复现性信封（输入语料库的哈希）。各定理的指标通过 `ComparisonMatrix` 汇总为按套件划分的排行榜。

## 9 项标准指标 {#the-9-canonical-metrics}

| 指标 | 方向 | 测量内容 |
|---|---|---|
| `kernel_loc` | 越小越好 | 可信计算基（TCB）规模：内核代码行数 + 传递信任依赖。 |
| `lines_per_second` | 越大越好 | 编译 / 验证速度（LOC/s）。 |
| `theorems_per_second` | 越大越好 | 每秒验证的定理数。 |
| `peak_rss_bytes` | 越小越好 | 单条定理的峰值常驻内存集大小（字节）。 |
| `elapsed_ms` | 越小越好 | 单条定理的挂钟耗时（毫秒）。 |
| `cross_format_exports` | 越大越好 | 可重新检查该证明的独立内核格式数量。Verum 目标为 4（Coq + Lean + Isabelle + Dedukti）；外部系统仅能自我复查 ⇒ 1。 |
| `tactic_coverage_percent` | 越大越好 | 策略库通过单行调用即可闭合的标准验证义务比例（`[0, 100]`）。 |
| `trust_diversification_count` | 越大越好 | 信任圈内对每条定理达成一致的不同内核数量。 |
| `llm_acceptance_percent` | 越大越好 | LLM 提议的证明中通过内核检查的比例（`[0, 100]`）。目前仅 Verum 通过 LCF 风格的失效关闭（fail-closed）闭环支持此项（见 **[LLM 策略协议](/zh/docs/tooling/llm-tactic)**）；同类对比系统的基线为 0%。 |

`verum benchmark metrics` 会打印该列表及其 `higher_is_better` 方向。

## 子命令参考 {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

针对单个系统运行基准套件。对于按定理统计的指标，为每个 (theorem, metric) 输出一条 `BenchmarkResult`；对于套件级指标（如 `kernel_loc`），则按指标各输出一条。

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

针对所有请求的（若省略 `--system` 则为全部五个）系统运行基准套件并输出对比矩阵。

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC ⭐ | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s ⭐ | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 ⭐ | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% ⭐ | 0.0% | 0.0% | 0.0% | 0.0% |
```

`⭐` 标记用于标出每项指标的领先单元格。Markdown 输出可直接粘贴到发布公告或对比页面中。JSON 输出会附带完整的结构化矩阵以及适用于 CI 门禁的 `leaders` 摘要。

### `metrics` {#metrics}

打印所有受支持的指标及其 `higher_is_better` 方向——便于 CI 脚本确定某项指标的“更优”方向。

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## V0 与 V1 生产运行器 {#v0-vs-v1-production-runners}

V0 阶段提供**模拟运行器（mock runners）**，输出反映文档中生态主张的预设数值：

- Verum 内核 TCB：控制在单名审阅者 / 单次会话即可审计的预算内——即产出判决的信任边界子集。外围内核基础设施（apply-graph、ATS-V 调度、bridge-audit）虽然位于同一 crate 中，但消费而非产出内核判决，因此处于所声称的 TCB 之外。相比之下，主流证明辅助器的可信基大约高出两个数量级：Coq 内核约为十万行级 OCaml 代码，Lean 4 内核为数万行级，Isabelle 为一万行出头，Agda 体量相近。Verum 更小的 TCB 正是 LCF 风格设计的意义所在——而本基准测试的其余部分则旨在衡量：这样更精简的受信任面是否仍能捕获大型内核所能捕获的问题。
- 编译速度：Verum 目标 ≥ 50 KLOC/s；对比集中主流预先编译器通常在 15–30 KLOC/s 区间。
- LLM 接受率：Verum 的 LCF 风格失效关闭闭环将推测性策略转化为“接受或拒绝”的明确判决；主流对比集中尚无等价特性。

这些预设值只是**用于确定协议形态的占位数据**，而非真实测量值。V1+ 将换用生产运行器，在磁盘上实际调用 `coqc` / `lean` / `isabelle` / `agda` 并测量真实耗时。trait 接口保持不变，因此 CLI / 文档 / CI 脚本可以无缝继续工作。

如今发布 V0 的意义在于：先锁定 schema、矩阵形态、领先者判定契约以及 JSON / markdown / csv 输出格式。一旦生产运行器就位，所有已经消费 `verum benchmark compare --format json` 的 CI 工作流都会自动升级。

## 可复现性信封 {#reproducibility-envelope}

每条结果都带有一个可选的 `repro_envelope` 字段——即输入语料库与工具版本的哈希。设置该字段后，相同哈希加上相同工具版本在相同硬件上应当能够复现出相同的数值。该信封即是一份可审计的声明：

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

审阅者可以拿着该信封哈希拉取对应的语料库快照、安装对应版本的工具并重新运行——从而得到（在硬件噪声范围内的）相同结果。数值漂移会在 CI 中以相对基线的差异形式显现。

## CI 用法 {#ci-usage}

固定跨系统排行榜，使任何系统出现退化都能立即暴露：

```bash
# .github/workflows/bench.yml — 每周运行
verum benchmark compare --suite-name mathcomp-basics \
    --format json > today.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' today.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

标准的发布公告生成工作流：

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## 输出 Schema {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

一个透视表，其中领先单元格用 `⭐` 标出（见上方实况示例），可直接粘贴到发布公告中。

## 交叉参考 {#cross-references}

- **[策略目录](/zh/docs/tooling/tactic-catalogue)** —— 驱动 `tactic_coverage_percent` 的组合子接口。
- **[LLM 策略协议](/zh/docs/tooling/llm-tactic)** —— 驱动 `llm_acceptance_percent` 的 LCF 风格失效关闭闭环。
- **[自动论文生成器](/zh/docs/tooling/auto-paper)** —— 每份导出的论文草稿都可通过管道将 `verum benchmark compare --format markdown` 嵌入论文模板，从而包含最新的对比矩阵。
- **[外部系统导入](/zh/docs/tooling/foreign-import)** —— 与 `cross_format_exports` 互逆：将外部定理导入 Verum。
- **[增量缓存](/zh/docs/tooling/incremental-cache)** —— 基准测试一旦完成验证，闭包缓存就会让后续运行变得极低开销。
