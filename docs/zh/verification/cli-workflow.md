---
sidebar_position: 13
title: "CLI 工作流"
description: "Verum 文档：CLI 工作流。"
locale: "zh"
canonicalId: "verification/cli-workflow"
canonicalSha256: "5563cf698f8b6da8"
slug: "/zh/docs/verification/cli-workflow"
---

# CLI 工作流 {#cli-workflow}

> 本节所记录的每一项验证能力均可从命令行访问。
> 本页是唯一的参考手册：涵盖每个标志、每个子命令以及它们之间的所有交互。

如果您是 Verum CLI 的新用户，请先阅读 [工具链 → CLI](../tooling/cli.md) 以了解整体命令集。本页假设您已经知道如何运行 `verum`，并将重点放在**验证子集**上。

---

## 1. 命令概览 {#1-command-overview}

涉及验证的 CLI 入口点：

| 命令              | 用途                                                           | 本页涵盖？ |
|-------------------|----------------------------------------------------------------|---------------|
| `verum check`     | 仅执行类型检查（无代码生成，可选精化检查）。                   | §2            |
| `verum verify`    | 完整验证；核心旗舰命令。                                       | §3, §4        |
| `verum analyze`   | 静态分析套件（逃逸分析、上下文、精化覆盖率）。                 | §5            |
| `verum smt-stats` | 从会话统计缓存转储遥测数据。                                   | §6            |
| `verum smt-info`  | SMT 后端链接 / 版本 / 能力报告。                               | §7            |
| `verum audit`     | 可信边界枚举（框架公理、admit、内核规则）。                    | §8            |
| `verum extract`   | 从构造性证明进行 Curry-Howard 程序提取至 Verum/OCaml/Lean/Coq。| [程序提取](./program-extraction.md) |
| `verum export`    | 向外部证明器导出证明证书（Lean / Coq / Dedukti / Metamath）。  | [证明导出](./proof-export.md) |

本文档所述的每一个标志、子命令及输出格式均属于已发布的 CLI 接口。

---

## 2. `verum check` — 带可选精化检查的类型检查 {#2-verum-check-type-check-with-optional-refinement}

```bash
verum check [FILE] [OPTIONS]
```

### 标志 {#flags}

| 标志            | 默认值 | 效果                                                       |
|-----------------|---------|-------------------------------------------------------------|
| `--strict`      | —       | **不被接受。** `verum check` 会拒绝该标志。                 |
| `--verbose`     | off     | 打印每个模块的耗时与缓存命中情况。                         |
| `--no-stdlib`   | —       | **不被接受。** `verum check` 会拒绝该标志。                 |

### 退出码 {#exit-codes}

| 退出码 | 含义                                                                  |
|------|---------------------------------------------------------------------------|
| 0    | 类型检查通过；若指定 `--strict`，则所有精化义务均已消除。                 |
| 1    | 类型错误。                                                               |
| 2    | `--strict` 精化证明失败。                                                |

`check` 比 `verify` 快约 10–100×，因为它跳过了完整验证流水线（仅在指定 `--strict` 时为精化类型调用 SMT）。适合用于 CI 快速循环。

---

## 3. `verum verify` — 旗舰验证命令 {#3-verum-verify-flagship-verification}

```bash
verum verify [TARGET] [OPTIONS]
```

`TARGET` 可以是单个文件、目录（递归验证）或项目根目录。

### 模式标志（第 1 层：`VerificationLevel`） {#mode-flags-layer-1-verificationlevel}

| 标志                  | 映射到                 | 含义                                                          |
|-----------------------|------------------------|---------------------------------------------------------------|
| `--mode runtime`      | `Runtime`              | 不使用 SMT；编译运行时断言。（通常 `check` 更合适。）         |
| `--mode static`       | `Static`（默认）       | 使用 SMT；若存在不可证明的义务则构建失败。                    |
| `--mode proof`        | `Proof`                | SMT + 内核回放；向 `target/proofs/` 发出证书。                |
| `--mode cubical`      | 立方内核规则           | 启用 HComp / Transp / Glue / PathTy 内核规则用于路径类型推理。 |
| `--mode dependent`    | Π/Σ 策略               | 启用基于 Π / Σ / 归纳类型的依赖类型策略。                     |

### 策略标志（第 2 层：`VerifyStrategy`） {#strategy-flags-layer-2-verifystrategy}

:::caution{title="`--strategy` 不被接受"}
运行 `verum verify --strategy fast file.vr` 会以
`error: unexpected argument '--strategy' found` 退出。下表整体描述的是已发布 CLI 并未暴露的一层——保留此表是因为这些策略名称是验证引擎内部使用的名称，而非因为您可以从命令行选择其中之一。

如今 `verum verify` 在该维度上实际接受的是 `--mode`（`runtime` / `static` / `proof` / `cubical` / `dependent`）、`--solver`、`--timeout` 与 `--budget`。
:::

| 标志                          | 映射到                 | 超时    | 附加行为                            |
|-------------------------------|------------------------|---------|-------------------------------------|
| `--strategy fast`             | `Fast`                 | 3 s     | 仅静态编码。                        |
| `--strategy static`（默认）   | `Static`               | 30 s    | 单次求解器调用。                    |
| `--strategy formal`           | `Formal`               | 60 s    | 完整策略库。                        |
| `--strategy thorough`         | `Thorough`             | 300 s   | 跨求解器适配器的组合竞速（portfolio race）。 |
| `--strategy certified`        | `Certified`            | 300 s   | 组合竞速 + 证明回放（内核回放） + 交叉验证。 |
| `--strategy synthesize`       | `Synthesize`           | 600 s   | SyGuS 函数体综合（要求义务中包含 `synth-fun`）。 |

### 求解器选择 {#solver-selection}

| 标志                | 含义                                                        |
|---------------------|-------------------------------------------------------------|
| `--solver auto`     | 由能力路由器决定（默认）。                                  |
| `--solver smt-backend`| 强制所有义务使用已配置的 SMT 适配器。                      |
| `--solver portfolio`| 并行竞速，首个返回 `unsat` 者胜出。                         |
| `--solver capability`| 显式调用能力路由器（诊断用途）。                           |

### 超时与预算 {#timeout-and-budget}

| 标志                     | 含义                                                         |
|--------------------------|---------------------------------------------------------------|
| `--timeout 60`           | 单个义务的超时时间（秒）。覆盖策略默认值。                    |
| `--budget 5m`            | 整次 `verify` 运行的总时间预算。                              |
| `--budget-policy {fail,skip}` | **不被接受。** `--budget` 可用；该策略切换开关不被接受。  |

### 反例 {#counterexamples}

另见 [反例](./counterexamples.md)。

| 标志                               | 含义                                                        |
|------------------------------------|-------------------------------------------------------------|
| `--counterexample {none,minimal,standard,full,json}` | **不被接受。** 每次失败的反例详略程度。     |
| `--minimize-timeout 30`            | **不被接受。** 每个反例的 delta-debugging 预算。            |

### 性能剖析 {#profiling}

| 标志                  | 含义                                                                           |
|-----------------------|--------------------------------------------------------------------------------|
| `--profile`           | 向 stderr 输出按函数粒度的耗时。                                               |
| `--show-cost`         | 输出每个义务的理论分类开销。（单数形式——`--show-costs` 会被拒绝。）          |
| `--profile-obligation` | 按义务分解的明细表（最慢的 10 个义务，耗时 ms + 占比 %）。隐含启用 `--profile`。|

### 导出 {#export}

| 标志                              | 含义                                                     |
|-----------------------------------|----------------------------------------------------------|
| `verum export --to lean -o PATH`  | Lean 4 仅语句证书（`axiom` / `theorem … := sorry`）。     |
| `verum export --to coq -o PATH`   | Coq 仅语句证书（`Axiom` / `Theorem … Admitted.`）。      |
| `verum export --to dedukti -o PATH` | 中立交换格式 `name : type.` 语句。                     |
| `verum export --to metamath -o PATH` | Metamath `$a` / `$p … $= ? $.` 脚手架。               |
| `verum export-proofs --to FMT`    | `verum export --to FMT` 的别名。                         |

跨工具复核每周通过 `cert-interop.yml` GitHub Actions 工作流运行——导出全部四种格式，分别通过 `lean4` / `coqc` / `dkcheck` / `mmverify.py` 管道检查，并发布 Markdown 矩阵摘要。

### 对比与交互模式 {#comparison-and-interactive-modes}

| 标志                | 含义                                                        |
|---------------------|-------------------------------------------------------------|
| `--compare-modes`   | 并排运行 Fast/Static/Formal/Thorough；报告差异。            |
| `--interactive`     | 在首次失败后进入 REPL；使用 `help` 查看可用命令。           |

### 阶梯分派 (`--ladder`) {#ladder-dispatch-ladder}

将项目中的每一个 `@verify(strategy)` 注解路由至类型化的 13 策略阶梯分派器（`verum_verification::ladder_dispatch::DefaultLadderDispatcher`）。

| 标志 | 含义 |
|---|---|
| `--ladder` | 短路标准验证并输出逐定理的阶梯判定结果。 |
| `--ladder-format plain\|json` | 输出格式（默认 `plain`）。 |

逐定理判定结果（verdict）：

- **Closed** —— 内核在所请求的策略下接受。
- **Open** —— 内核拒绝；附带具体失败原因。
- **DispatchPending** —— 策略已注解，但 V0 分派器尚无后端（建议性结果；非致命退出）。
- **Timeout** —— 策略在其预算内超时（硬性失败）。

仅在出现 Open / Timeout 时退出码才为非零——对于仍在当前框架爬坡阶段的 11 个策略（Fast、Formal、Proof、Thorough、Reliable、Certified、CoherentStatic、CoherentRuntime、Coherent、ComplexityTyped、Synthesize），返回 DispatchPending 属于预期行为。V0 目前仅端到端实现了 Runtime + Static；阶梯分派今天为您提供的正是这一类型化确认契约。

纯文本输出：

```
Ladder dispatch — per-theorem @verify(strategy) verdicts

  Theorem / lemma / corollary       Strategy            Verdict             Detail
  ─────────────────────────────────  ──────────────────  ──────────────────  ────────────────────
  ring_add_comm                      formal              dispatch_pending    V1: portfolio SMT
  cbgr_check_runtime                 runtime             closed              runtime-assertion: cbgr_check_runtime (CBGR check fires at call site) (0ms)

  Verdict totals:
    closed              2
    open                0
    dispatch_pending    8
    timeout             0
    total              10

  Files: 14 scanned, 14 parsed, 0 skipped
```

JSON 结构：

```json
{
  "schema_version": 1,
  "theorem_count": 10,
  "totals": { "closed": 2, "open": 0, "dispatch_pending": 8, "timeout": 0 },
  "files": { "scanned": 14, "parsed": 14, "skipped": 0 },
  "theorems": [
    { "kind": "theorem", "name": "ring_add_comm",
      "file": "src/algebra.vr", "strategy": "formal",
      "verdict": "dispatch_pending",
      "detail": "V1: portfolio SMT via verum_smt::backend_switcher" }
  ]
}
```

ν-单调性不变量（沿着单调骨干，`Implemented` 策略构成一个向下封闭的初始段）在审计时通过 `verum_verification::ladder_dispatch::verify_monotonicity` 强制执行。

### 闭包缓存增量验证 (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

按定理粒度的判定结果缓存。对于闭包哈希 + Ok 判定结果已缓存的定理证明，将直接跳过而不调用 SMT/内核复核。

| 标志 | 含义 |
|---|---|
| `--closure-cache` | 启用缓存（默认关闭）。 |
| `--closure-cache-root PATH` | 覆盖默认路径 `<input.parent>/target/.verum_cache/closure-hashes/`。隐含启用 `--closure-cache`。 |

验证运行的摘要行包含命中/未命中遥测信息：

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

缓存键包含 `verum_kernel::VVA_VERSION`——任何对内核规则的编辑都会无条件使所有缓存条目失效。完整参考（存储布局、JSON 模式、分布式 CI 模式、trait 接口）请参见 **[工具链 → 增量缓存](/zh/docs/tooling/incremental-cache)**。

### 调试标志 {#debug-flags}

| 标志                       | 含义                                                              |
|----------------------------|-------------------------------------------------------------------|
| `--dump-smt DIR`           | 将每条求解器查询转储为 `DIR/<prefix>-<NNNNN>.smt2`。              |
| `--check-smt-formula FILE` | 通过当前求解器重新检查原始 SMT-LIB 2 文件——短路 Verum 流水线。    |
| `--solver-protocol`        | 将带 `[→]`-/`[←]`- 前缀的求解器命令 + 判定结果流式输出到 stderr。 |
| `--lsp-mode`               | 在 stdout 上每行输出一条 JSON 诊断信息（供 LSP 消费）。           |
| `--profile-obligation`     | 在主性能剖析报告下输出按义务粒度的耗时明细。                      |
| `--diff GIT_REF`           | 将验证范围限定为自 `GIT_REF` 以来发生变更的 `.vr` 文件。          |
| `--interactive-tactic`     | 进入按目标粒度的策略控制台，而非全程序 REPL。                     |
| `--verify-profile NAME`    | 应用 `verum.toml` 中的 `[verify.profiles.<name>]` 配置块。        |
| `--smt-proof-preference`   | `smt-backend` —— 证明导出优先使用的后端。                         |

上述三个 SMT 调试标志通过环境变量侧信道（`VERUM_DUMP_SMT_DIR`、`VERUM_SOLVER_PROTOCOL`）传递，求解器后端会在其 `assert` / `check_sat` 边界处消费这些变量。`VERUM_LSP_MODE=1` 是面向非 CLI 调用方、等价于 `--lsp-mode` 的环境变量。

### 退出码 {#exit-codes-1}

| 退出码 | 含义                                                                     |
|------|---------------------------------------------------------------------------|
| 0    | 所有义务均已消除（或按配置所有失败均已软回退到运行时检查）。              |
| 1    | 类型错误。                                                               |
| 2    | 至少有一个义务失败（错误级别策略）。                                      |
| 3    | 超出时间预算。                                                            |
| 4    | 求解器崩溃 / 后端不可用。                                                 |

---

## 4. 典型调用方式 {#4-typical-invocations}

### 4.1 CI 快速循环 {#4-1-ci-fast-loop}

```bash
verum check
```

仅执行类型检查，仅对精化类型调用 SMT，每次超时 3 秒。

### 4.2 提交前完整证明 {#4-2-pre-commit-full-proof}

```bash
verum verify --mode static --timeout 60 \
             --export target/verify-ci.json
```

验证每一个精化与 ensures 子句；失败时给出简短反例；导出 JSON 供看板使用。

### 4.3 发布级认证 {#4-3-release-grade-certification}

```bash
verum verify --mode proof \
             --budget 30m \
             --profile --show-cost
verum export-proofs --to lean --output target/lean/export.lean
```

执行完整内核回放、组合竞速与交叉验证，并将证书写入归档路径。受预算上限约束。

### 4.4 定向调试 {#4-4-targeted-debug}

```bash
verum verify --mode static \
             core/math/arith.vr::safe_div \
             --interactive
```

针对单个义务输出最大细节，并在失败时进入交互式探索器。

### 4.5 迁移审计 {#4-5-migration-audit}

```bash
verum verify --compare-modes core/
```

对 `core/` 中的每一个义务运行 Fast / Static / Formal / Thorough 并报告耗时差异——有助于决定将指定文件固定在哪个验证级别。

---

## 5. `verum analyze` — 静态分析套件 {#5-verum-analyze-static-analysis-suite}

```bash
verum analyze [OPTIONS]
```

独立于 SMT 验证路径；这些检查运行在类型化 AST 与 CBGR（基于能力与代际的引用）可达性图之上。

| 标志              | 默认值 | 效果                                                       |
|-------------------|---------|-------------------------------------------------------------|
| `--escape`        | on      | CBGR 层级提升逃逸分析。                                    |
| `--context`       | on      | 上下文系统使用情况（缺失 `using [...]`、未使用的上下文）。  |
| `--refinement`    | on      | 精化覆盖率（“哪些函数有精化、哪些没有”）。                  |
| `--lifetime`      | —       | **不被接受。** `verum analyze` 会拒绝该标志。               |
| `--all`           | off     | 启用所有子分析。                                            |
| `--json`          | —       | **不被接受。** `verum analyze` 会拒绝该标志。               |

`analyze` 与 `verify` 互为补充。`verify` 证明您已经写下的约束；`analyze` 报告您还可以补写哪些约束以获得更强的保证。

---

## 6. `verum smt-stats` — 遥测 {#6-verum-smt-stats-telemetry}

```bash
verum smt-stats [OPTIONS]
```

从位于 `target/smt_stats.json` 的会话统计缓存中读取数据。适合在 CI 运行结束后查看时间消耗分布。

| 标志       | 效果                                               |
|------------|----------------------------------------------------|
| `--json`   | JSON 输出。                                        |
| `--reset`  | 清除缓存。                                         |
| `--top N`  | **不被接受。** `verum smt-stats` 会拒绝该标志。    |
| `--by-theory` | **不被接受。** `verum smt-stats` 会拒绝该标志。 |

输出示例：

```text
SMT statistics — session 2026-04-24 11:32:17
Total obligations: 4,821
Total time:        18m 42s
Cache hits:        2,314  (48%)

By theory:
    LIA                   1,822   avg 11 ms
    nonlinear arith         412   avg 187 ms
    strings                  83   avg 402 ms
    bitvector               301   avg 9 ms
    arrays + LIA            645   avg 24 ms
    quantifiers (FMF)        89   avg 1,201 ms
    mixed theories          152   avg 88 ms

By backend:
    smt-backend         3,945  (82%)   avg 18 ms
    smt-backend         612  (13%)   avg 142 ms
    portfolio    264   (5%)   avg 98 ms

Top 5 slowest:
    1. core/math/real.vr::integral_convergence     12,400 ms
    2. core/math/linalg.vr::eigen_decomp             8,920 ms
    3. ...
```

---

## 7. `verum smt-info` — 后端诊断 {#7-verum-smt-info-backend-diagnostics}

```bash
verum smt-info [OPTIONS]
```

打印已链接的求解器版本、可用理论、策略及构建配置。

| 标志      | 效果            |
|-----------|-----------------|
| `--json`  | JSON 输出。     |

提交缺陷报告时请使用此命令——求解器版本是最重要的上下文信息。

---

## 8. `verum audit` — 可信边界枚举 {#8-verum-audit-trusted-boundary-enumeration}

```bash
verum audit [OPTIONS]
```

| 标志                        | 效果                                                      |
|-----------------------------|-----------------------------------------------------------|
| `--framework-axioms`        | 列出从公共 API 可达的所有带 `@framework` 标记的公理。     |
| `--admits`                  | **不被接受。** `verum audit` 会拒绝该标志。               |
| `--kernel-rules`            | 列出 38 条内核推理规则（用于审计）。TCB 片段（Var/Univ/Pi/Lam/App/Sigma/Pair/Fst/Snd）是结构化子名册；立方、精化、商、归纳、SMT/公理与 Diakrisis 规则叠加其上。参见内核的证明树规则 `KernelRule`。 |
| `--cone MODULE`             | **不被接受。** 限制到某模块的传递依赖锥（dependency cone）。 |
| `--format {plain,json}`     | 输出格式。                                                |
| `--since GIT_REF`           | **不被接受。** 针对某个 git ref 的差异对比模式。          |

示例：

```bash
verum audit --framework-axioms --format json | jq .
```

输出 JSON，列出 `core.math` 中传递使用的每一条框架公理及其引文和框架 ID。适合用于供应链审查。

---

## 9. 配置文件参考 {#9-configuration-file-reference}

项目根目录下的 `verum.toml` 用于设置默认值。任何 CLI 标志都可以在文件级通过文件顶部的 `@verify(attr = value)` 覆盖，或在声明级通过声明上的 `@verify(...)` 覆盖。

```toml
[verify]
mode       = "static"
strategy   = "formal"
timeout    = 60
counterexample = "standard"
budget     = "10m"

[verify.profiles.release]
mode       = "proof"
strategy   = "certified"
timeout    = 300
counterexample = "full"
budget     = "30m"
export-proofs = "target/release/proofs/"

[verify.exclude]
paths = [ "tests/fixtures/**" ]
```

`verum verify --profile release` 会选用 `release` 覆盖配置块；在此之上传递的 CLI 标志则会覆盖各个单独设置。

---

## 10. 互操作性 {#10-interoperability}

### 10.1 退出码契约 {#10-1-exit-code-contract}

所有 `verum verify` / `verum check` 运行均遵循 §3 中的退出码契约。CI 脚本应当区分退出码 1（用户类型错误，无法继续）、退出码 2（证明失败，可能属于已知不稳定项）以及退出码 3（预算耗尽，可增加预算后重试）。

### 10.2 JSON 模式稳定性 {#10-2-json-schema-stability}

`--format json` 输出包含模式版本号（`"schema_version": 1`）。`verum audit` 接受 `--format {plain,json}`；单独的 `--json` 会被拒绝。该模式保持稳定；您可以通过在小型项目上运行 `verum audit --format json` 来查看发出的结构——`verum verify` 本身不提供 `--json`。与其他工具链模式并列的汇总参考文档位于 `docs/architecture/` 下。

### 10.3 LSP {#10-3-lsp}

[LSP 服务器](../tooling/lsp.md) 在后台驱动验证，以提供编辑器内诊断信息。`verum verify` 专门为此调用方提供了 `--lsp-mode` 标志。用户无需修改 `verum.toml`，即可在编辑器设置中调整 LSP 验证模式。

:::caution{title="本页早期版本曾将 LSP 的调用写作"}
`verify --mode static --strategy fast --counterexample=minimal --json`。
这四个标志中有三个在已发布的 `verum verify` 中并不存在；仅 `--mode` 存在。
:::

---

## 11. 故障排查速查表 {#11-troubleshooting-quick-table}

| 症状                                         | 首要尝试方案                                          |
|----------------------------------------------|--------------------------------------------------------|
此表中的标志均被 CLI 接受。

| 症状                                         | 首要尝试方案                                          |
|----------------------------------------------|--------------------------------------------------------|
| “Solver timeout”（求解器超时）               | `--timeout 120`，或提高整次运行的 `--budget`           |
| “Solver returned unknown”（求解器返回 unknown） | `--solver portfolio`（跨求解器适配器竞速）           |
| “Counterexample not minimal”（反例未最小化）| 没有标志可调优此项；使用 `--interactive` 手动检查     |
| “Verification is slow”（验证速度慢）         | 用 `--profile-obligation` 查看最慢的十个，再运行 `verum smt-stats` |
| “Proof works locally, fails in CI”（本地通过但 CI 失败） | 两端运行 `verum smt-info`；检查求解器版本漂移 |
| “Failure diagnostic is cryptic”（失败诊断晦涩） | `--interactive`（或 `--interactive-tactic`）         |
| “Framework-axiom count rising”（框架公理数量上升） | `verum audit --framework-axioms`                   |
| “Certificates absent after `--mode proof`”（`--mode proof` 后缺失证书） | 确保 `target/proofs/` 目录存在     |

---

## 12. 延伸阅读 {#12-see-also}

- [渐进式验证](./gradual-verification.md) —— `--mode` 与 `--strategy` 背后的两个层次。
- [可信内核](./trusted-kernel.md) —— `Certified` 策略在底层的工作机制。
- [SMT 路由](./smt-routing.md) —— `--solver auto` 如何选择后端。
- [反例](./counterexamples.md) —— 解读 `--counterexample` 输出。
- [工具链 → CLI](../tooling/cli.md) —— Verum CLI 的其余命令界面。
