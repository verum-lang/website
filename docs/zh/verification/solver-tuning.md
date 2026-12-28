---
sidebar_position: 31
title: 求解器调优
description: "Verum 形式化验证引擎调优完整参考——涵盖求解器无关的预算、策略、配置档、按模块覆盖、子系统参数以及常见工作流配置方案。"
locale: "zh"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/zh/docs/verification/solver-tuning"
---

# 求解器调优 {#solver-tuning}

本页是 Verum 求解器无关验证引擎的**操作手册**：介绍预算、策略、配置档、按模块覆盖，以及面向量词消去、插值、静态验证、分离逻辑、不可满足核心、并行组合求解与结果缓存的子系统调优旋钮。

如果你只想提高单函数的验证预算，使用 `@verify(thorough)` 即可，无需继续阅读。如果你需要在 CI 中限制内存、调优量词消去或插值，或调试卡住的证明，本页正是值得收藏的参考指南。

底层求解器实现属于编译器内部细节；公开的清单与 CLI 标志暴露的是策略级与子系统级控制项，而非特定于厂商的后端配置表。

## 快速配方——从症状到旋钮 {#symptom-to-knob}

| 症状 | 首选调整旋钮 | 配置位置 |
|---|---|---|
| 单个复杂函数超时 | `@verify(thorough)`（2 倍超时 + 组合求解竞速） | 函数属性 |
| 检查生成的求解器查询或各子句耗时 | `verum verify --dump-smt <DIR>` / `--profile-obligation` | CLI 标志 |
| CI 构建验证耗时过长 | `--timeout <SECS>` 或 `[verify] total_budget` | CLI / `verum.toml` |
| 量词循环 / `forall` 返回 `Unknown` | 调优量词消去 / MBQI / E-matching 限制 | `[verify.solver.qe]` |
| 需要交叉检验的审计级证明 | `@verify(certified)` 或 `verum verify --mode certified` | 属性 / CLI |
| 原型开发期间快速迭代 | `@verify(runtime)` 或 `verum verify --mode runtime` | 属性 / CLI |

---

## 快速开始 {#quick-start}

将证明目标保持在可判定的线性整数算术（`QF_LIA`）范围内，使 SMT 求解器能够在默认求解器预算下于数毫秒内完成消解：

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## 如何阅读本页 {#how-to-read-this-page}

每个小节对应验证栈中的**一个配置结构体**。针对每一项，你将看到：

- **所属组件（Owner）** — 哪一个子系统拥有该结构体。
- **配置位置（Where it's set）** — 清单（manifest）节、CLI 标志或 `@verify` 属性。
- **默认值（Default）** — 通过 `Default::default()` 获得的初始值。
- **效果（Effect）** — 更改该值实际产生的影响。
- **作用域连线（Wiring scope）** — 该字段实际触达的求解器适配器参数作用域（全局、Config 或 Solver）；其重要性参见[作用域规范](#parameter-scope-discipline)。

列出的每个字段均用于控制对应的求解器调用。

:::info{title="清单配置说明"}
`[verify.solver]` 及其子表在反序列化时启用了 `deny_unknown_fields`：拼写错误的键或表会导致解析失败并指出错误字段。只填写部分表字段是完全合法的——每个字段都有默认值，因此设置一个键不会影响同级键或其他表。

子表名称与验证子系统对应：`[verify.solver.qe]`、`[verify.solver.interpolation]`、`[verify.solver.static]`、`[verify.solver.bisimulation]`、`[verify.solver.sep_logic]`、`[verify.solver.unsat_core]`、`[verify.solver.optimizer]`、`[verify.solver.parallel]` 以及 `[verify.solver.cache]`。

顶层验证预算（`solver_timeout_ms`、`default_strategy`、`total_budget`、`slow_threshold`）、命名配置档 `[verify.profiles.<name>]` 以及按模块覆盖 `[verify.modules."<path>"]` 直接位于 `[verify]` 下。本页涉及的两个内部结构体——`RefinementConfig` 与 `SubsumptionConfig`——直接从 `[verify]` 继承预算，而不暴露独立的清单配置表。
:::

---

## 三层调优体系 {#three-layers-of-tuning}

当你对求解器进行调优时，配置值会依次流经三个嵌套层级：

```
verum.toml [verify.*]            ← 持久化项目策略
   ↓
CLI 标志（--solver, --timeout）  ← 单次调用覆盖
   ↓
@verify(strategy) 属性           ← 单函数覆盖
```

**最具体**的层级生效。规划中的优先级顺序（从高到低；注意 `[verify.modules."<path>"]` 与 `fail_on_divergence` 目前作为前瞻性清单键进行解析，尚未接入验证分派）：

1. CLI 标志（`verum verify --timeout 60`，单位为整数秒）
2. 激活的清单配置文件（指定 `--verify-profile <name>` 时的 `[verify.profiles.<name>]`）
3. 按模块的清单覆盖（`[verify.modules."<path>"]`）
4. 顶层 `[verify]` / `[verify.solver]`
5. 函数上的 `@verify(strategy)` 属性
6. 内置默认值

在第 4 层（清单）中，下述结构体是权威的配置模式（schema）。

---

## 验证预算、配置档与按模块覆盖 {#verification-budgets-profiles-and-module-overrides}

大多数项目只需配置顶层 `[verify]` 选项、通过 `verum verify --verify-profile <name>` 选择的命名配置档，以及按模块覆盖：

```toml
[verify]
default_strategy      = "formal"     # @verify 默认值（`verum verify` CLI 默认为 `--mode proof`）
solver_timeout_ms     = 10_000       # 基础预算；fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # 前瞻性清单键

[verify.modules."crypto.signing"]    # 前瞻性的按模块覆盖键
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig —— 精化类型子类型化 {#refinementconfig-refinement-type-subtyping}

**所属组件**：`verum_types::refinement::RefinementChecker`。

**配置位置**：顶层 `[verify]`（`solver_timeout_ms`）以及按模块覆盖（`[verify.modules."<path>"]`）。

**使用时机**：每当类型检查器证明精化子类型关系 `T{φ1} <: T{φ2}` 时触发——涵盖所有出现精化类型的地方，包括函数参数、返回类型和 `let` 绑定。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `enable_smt` | `true` | 为 `false` 时，回退到仅基于语法的包含检查（subsumption）——速度快但保守（会拒绝需要形式化求解的有效程序）。 |
| `timeout_ms` | `100` | 单次查询的验证预算。规范要求精化检查在 10–500 ms 之间；超出该范围的值会在类型检查时触发警告。 |
| `enable_cache` | `true` | 按 SHA-256 指纹对验证条件 (VC) 进行记忆化缓存。禁用会使总验证时间增加约 30%。 |
| `max_cache_size` | `10 000` | LRU 上限。每个条目约 512 B，因此 1 万条目约为 5 MB。 |

**方案 — 快速 IDE 反馈**：

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # 更大的缓存 = 更高的复用率
```

**方案 — 严格 CI**：

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # 充裕预算；CI 关注正确性而非延迟
```

---

## QEConfig —— 量词消去 {#qeconfig-quantifier-elimination}

**所属组件**：`verum_smt::quantifier_elim::QuantifierEliminator`。

**使用方**：不变式综合、最弱前置条件计算、精化投影。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `timeout_ms` | `5 000` | 每次 QE 调用的求解器预算。 |
| `max_iterations` | `10` | 为迭代式量词消去预留（当前未使用）。 |
| `use_qe_lite` | `true` | 首先尝试求解器的 `qe-light` 策略——在线性算术上速度很快。 |
| `use_qe_sat` | `true` | 在执行 QE 前对布尔密集型公式进行 SAT 预处理。 |
| `use_model_projection` | `true` | 针对非线性情况的基于模型的投影。 |
| `use_skolemization` | `true` | 当 QE-lite 与投影失败时，回退到 Skolem 函数。 |
| `simplify_level` | `2` | 见下方的策略链对照表。 |

`simplify_level` 映射到逐步增强的求解器策略链：

| 级别 | 策略链 |
|------|--------|
| `0` | `skip`（恒等变换——不进行重写） |
| `1` | `simplify` |
| `2`（默认） | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

较高级别会生成更小、更易读的不变式，但耗时更多。当你希望将 QE 结果直接送入自带化简器的下游重写器时，`0` 会很有用。

---

## InterpolationConfig —— Craig 插值 {#interpolationconfig-craig-interpolation}

**所属组件**：`verum_smt::interpolation::InterpolationEngine`。

**使用方**：组合式验证（将困难目标拆分为 A ⇒ I, I ∧ B ⇒ ⊥）、归纳不变式综合（将插值作为候选不变式）。

| 字段 | 默认值 | 效果 |
|------|--------|------|
| `algorithm` | `MBI` | 可选：`McMillan`（基于证明，最强）、`Pudlak`（对偶，最弱）、`Dual`（组合）、`Symmetric`（避免 McMillan/Pudlak 偏向）、`MBI`（基于模型，求解器原生）、`PingPong` / `Pogo`（专用算法）。 |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`。 |
| `simplify` | `true` | 返回前对结果运行 `simplify`。 |
| `timeout_ms` | `Some(5 000)` | 每次插值的求解器预算；`None` = 无界（仅适用于离线运行）。 |
| `proof_based` | `false` | 为基于证明的回退策略预留。 |
| `model_based` | `true` | 为 MBI 回退提示预留。 |
| `quantifier_elimination` | `true` | 为 `false` 时，MBI 的 `project_onto_shared` 会跳过 QE 并返回原始公式。McMillan 正确性（`A ⇒ I`）得以保留；但 `I ∧ B ⇒ ⊥` 这一半会退化。 |
| `max_projection_vars` | `100` | 当消去变量集合大于该值时拒绝 MBI 投影——在某些理论中该操作呈指数级开销。 |

**方案 — 大型堆结构**：

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # 编码器开销降低约 30%
max_projection_vars  = 50         # 在规模爆炸前更早退出
```

---

## StaticVerificationConfig —— 边界 / 安全性 {#staticverificationconfig-bounds-safety}

**所属组件**：`verum_smt::static_verification::StaticVerifier`。

**使用方**：编译期消除运行时检查（内部通过 `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination` 控制）。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `timeout_ms` | `30 000` | 整个验证器遍历过程的全局挂钟时间上限。 |
| `constraint_timeout_ms` | `100` | 单个约束的求解器预算——超时会触发优雅降级（约束保留在运行时 CFG 中，而不被消除）。 |
| `enable_proofs` | `true` | 请求求解器生成证明。 |
| `enable_unsat_cores` | `true` | 提取最小不可满足核心用于诊断。 |
| `minimize_cores` | `true` | 迭代查找*最小*核心（开销更大）。 |
| `enable_caching` | `true` | 跨运行查询证明缓存。 |
| `max_cache_size` | `10 000` | 证明缓存的 LRU 上限。 |
| `enable_parallel` | `false` | 预留——当前的求解器适配器上下文不是 Send/Sync。 |
| `num_workers` | `cpus().max(4)` | 预留。下限为 4，因此双核机器仍会记录为 4。 |
| `auto_tactics` | `true` | 构造求解器时使用求解器的策略自动选择。 |
| `memory_limit_mb` | `Some(4096)` | 进程级内存上限——关于为何这是全局设置而非单求解器设置，参见[参数作用域规范](#parameter-scope-discipline)。 |

---

## Fixedpoint 引擎 —— Horn 子句与递归关系 {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Rust 集成 API `verum_smt::fixedpoint::FixedPointEngine` 在编译器内部的不动点求解器上求解受约束 Horn 子句（CHC）与递归关系。注册一个关系会将其声明传送至引擎并返回一个共享句柄。该声明会保留精确的参数类型，包括位向量位宽和命名种类（named sorts）。事实会保留字面值；Horn 子句对其声明的变量进行全称绑定并保留其约束。`RecursivePredicate.vars`、`DatalogRule.vars` 和 `CHC.vars` 显式声明这些绑定变量；未声明的符号常量会被拒绝。每一个递归前提与守卫条件都会参与蕴含式。递归定义在安装其规则之前会经过完整校验。仅注册一个关系不会添加任何事实。因此，未提供种子事实的递归环在最小不动点下推导不出任何结果。

对于可推导性查询，`Sat` 表示所查询的原子可由已注册规则推导出，`Unsat` 表示不可推导出。`Unknown` 表示不确定；它不得用于解除证明义务。请通过传递给 `set_params` 的求解器无关引擎参数设置引擎和资源限制。求解器的回答并非经过内核检验的证明证书。

`validate_solution` 会依据每一条原始规则、背景断言以及提供的全局属性来检查一个完整的候选解释。每个关系都按其注册时的参数顺序具有显式且互不相同的符号参数。其主体必须是这些参数上的无量词理论公式；递归谓词引用、未绑定符号和隐藏函数定义均会被拒绝。缺失或未知的解释以及不匹配的参数类型都会报错。一个为假的背景断言会被作为义务来检查，而不会假定它使所有证明空洞成立（vacuous）。

校验过程使用一个全新的求解器，仅当所有取反后的义务均为不可满足时才予以接受。`validate_solution_with_config` 接受一个用于该检查的 `ContextConfig`；若结果为 unknown，则会保留其原因作为错误返回。通过校验建立的是一个归纳过近似（inductive overapproximation），而非最小不动点或源程序正确性。原始查询回答会单独暴露，不会转换为空解。诸如 `x >= 0` 的谓词主体是该关系状态的属性，而非无条件的全局不变式。

`RecursiveProgramVerifier.verify_recursive_program` 检查一个显式的 `RecursiveProgram`：包含关系声明、Horn 规则和全称量化的 `VerificationCondition` 值。每个条件绑定其输入、输出和中间变量，指定可达关系假设与路径约束，并陈述所需断言。所有关系都在规则之前注册，从而允许互递归。缺失的定义或安全条件、未知关系、未绑定变量及不匹配类型均属于错误；一个有意为空的关系需要一条显式的假守卫规则。

验证器将每个断言的否定形式降低（lower）为一个新的违例关系（violation relation）。仅当所有违例均不可达时返回 `Verified`，否则返回 `Refuted` 并附带失败条件的索引及任何原始后端回答。Unknown 结果属于错误，包括资源耗尽。每次调用都使用全新的引擎，因此之前的模型和失败的注册不会影响后续检查。`verify_recursive_program_with_params` 接受不动点引擎和资源参数；默认调用使用 SPACER CHC 算法和标准验证超时。

这验证的是所提供模型的部分正确性。调用方必须自行确立其规则覆盖实际程序，且其条件表达了预期契约。终止性是在显式自调用模型和秩函数上进行的独立检查；这两种结果均不确立源码对应关系，也不提供经内核检验的证书。

这是一个 Rust 求解器集成 API，而非 Verum 源码注解。

---

## SubsumptionConfig —— 精化子类型化内部机制 {#subsumptionconfig-refinement-subtyping-internals}

**所属组件**：`verum_smt::subsumption::SubsumptionChecker`。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `cache_size` | `10 000` | 结果缓存的 LRU 上限。 |
| 单次查询超时 | `100` ms | `SubsumptionConfig` 上的单次查询验证预算。每当 `RefinementConfig.timeout_ms` 或 `[verify].solver_timeout_ms` 变更时**动态更新**，使新预算立即生效。 |

这是一个内部结构体；通常不需要直接配置它——`[verify].solver_timeout_ms` 与 `RefinementConfig.timeout_ms` 会自动传播至此。

---

## 受保护迁移上的秩函数 {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` 接受显式符号参数、域谓词（domain predicate）、受保护后继参数（guarded successor arguments）以及一个 `ContextConfig`。它证明该域蕴含一个非负整数秩以及候选秩函数的附加约束。对于每一次迁移，域与路径守卫必须蕴含：同步更新的后继参数仍留在域内，且秩严格递减。该附加约束是被证明而非被假设的，绝不会借此隐藏反例。

只有当所有取反后的义务均为 `Unsat` 时才算成功。`false` 会反驳候选秩函数；它并不证明程序不终止。求解器返回 `Unknown` 或格式错误的模型会报错。参数必须是互不相同的符号常量，且每个后继必须具有对应的精确种类（sort）。资源设置会应用于每一项义务。

`RecursiveProgramVerifier::verify_termination` 对函数的显式参数和受保护自调用使用同一个检查器。这些都是 Rust 模型 API；它们并不认证任意源码主体、遗漏的递归边、互递归、整数溢出语义或内核回放。源码适配器必须提供所有相关迁移并计入其间的执行过程。

### 检查结构化循环体 {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` 检查显式的入口谓词、不变式、循环体、退出条件和后置条件。初始化必须能从入口谓词及声明的标量类型推导出来。保持性（Preservation）在实际的后继状态中检查不变式，而退出充分性检查后置条件。`verify_termination_in_domain` 使用相同的循环体降低（lowering）流程和共享的秩验证器，以证明非负性、域封闭性与严格递减。调用方还必须确立进入所提供域的前提。

受支持的循环体由 `Int` 和 `Bool` 表达式、顺序赋值、普通局部作用域绑定、代码块和条件分支组成。每次赋值读取前一状态。分支通过带类型的条件表达式合并，在不枚举路径组合的前提下保留两条路径；块尾表达式和遮蔽绑定保留其词法语义。已执行的加法、减法、乘法和取负操作在每一步中间过程都必须保持在有符号 64 位边界之内。分支和布尔短路条件为这些安全性义务提供守卫。规范项使用有界源状态上的数学整数算术。

未知名称、不兼容类型和不支持的副作用会报错。函数调用、引用或聚合体变更、嵌套循环、提前控制流转移、模式守卫、除法、取余和位运算需要额外的语义支持，因此会被拒绝。旧版 `verify_loop_invariant` API 不提供除类型之外的入口假设；`verify_termination` 既不提供域限制也不提供退出条件。两者都不会从候选不变式或秩函数中反推缺失的假设。这些 Rust API 验证的是受支持的 AST 片段；它们不认证任意编译器输出或生成内核证书。

### 标量框架条件 {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` 使用相同的受检源迁移来证明 `modifies` 列表之外的每个状态变量在返回时都保留其原始值。它会检查完整的主体，包括嵌套代码块、分支、局部作用域变量以及中间算术安全性。`verify_frame_condition` 便捷 API 仅假设入口处声明的类型。`modifies` 列表中的未知名称属于错误，且允许所有变量变更并不能绕过主体校验。只有被证明的义务才能成功；反例和不确定的求解器结果都会报错。

这是针对受支持标量片段的后置状态框架条件（post-state frame）。先临时写入随后恢复原有值也可以满足该条件。它不是写足迹（write-footprint）、堆别名或并发干扰保证；函数调用和内存效应需要先具备各自受检的语义，这些 API 才能接受它们。

---

## BisimulationConfig —— 余归纳等价 {#bisimulationconfig-coinductive-equivalence}

**所属组件**：`verum_smt::coinductive::BisimulationChecker`。

**作用域**：Rust 表达式级观测检查器。仅靠源类型模式（type schema）无法确立最大不动点或生产率（productivity）。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `max_depth` | `100` | 递归析构函数展开的硬上限。耗尽时返回 `Unknown`。 |
| `timeout_ms` | `30 000` | 单次查询求解器预算。 |
| `generate_counterexamples` | `true` | 为 `false` 时，将反例槽位留为 `None` 以节省格式化开销——仅需要布尔结果时很有用。 |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` 检查有限步观测；耗尽则不确定。`CoinductiveHypothesis` 无法解除未解析的递归观测。`GreatestFixpoint` 需要已解析的模型，在纯表达式 API 中返回不确定结果。`Hybrid` 保留这些限制。 |

### 类型化模型上的余归纳 {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` 在成对的符号状态上检查候选关系 `R`。左右两侧的状态表示可以拥有不同的种类（sort）；每个初始状态和后继都必须保持其所在侧的种类。每个观测对必须具有匹配的种类。

该模型提供初始状态、观测对以及后继对。`verify(ContextConfig)` 负责解除以下义务：

1. 初始状态对属于 `R`。
2. 对于**每一个**观测对，`R` 中的每一对都具有相等的观测值。
3. `R` 中每一对的所有后继对均属于 `R`。

后两条义务合起来表述了 `R ⊆ F(R)`，其中 `F` 将观测相等性与所有后继对在其关系参数中的成员资格进行合取。该参数仅以正位置出现，因此 `F` 是单调的。余归纳随后给出初始状态对属于 `F` 的最大不动点。表达式可以同时依赖两侧的符号状态：这是对二者联合行为的建模，而非对独立实现的假设。

每项义务都通过询问其否定式是否可满足来检查。只有 `Unsat` 才能解除该义务。`CandidateRefuted` 会指出失败的义务，并在可用时附带求解器反例；候选关系失败并不证明初始状态不等价。`Unknown` 仍为不确定，且所配置的资源策略适用于每次求解器查询。

这确立了关于所提供模型的一个定理。将观测和后继连接到实际源码执行、证明生产率，以及在 Verum 证明内核中回放证据均属于独立义务。纯表达式检查器不会自动构造该对应关系。

---

## SepLogicConfig —— 分离逻辑 {#seplogicconfig-separation-logic}

**所属组件**：`verum_smt::separation_logic::SepLogicEncoder`。

**使用方**：堆形状验证（链表、树、图谓词）。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `entailment_timeout_ms` | `5 000` | 单次蕴含（entailment）检查的求解器预算。 |
| `max_unfolding_depth` | `10` | 递归谓词展开（`ListSeg`、`TreePred`）的深度上限。 |
| `enable_frame_inference` | `true` | 控制 `infer_frame`；为 `false` 时返回类型化失败，使仅需判断蕴含有效性的调用方跳过残余堆计算（在大型堆上编码器开销降低约 30%）。 |
| `enable_symbolic_execution` | `true` | 预留——编码器中尚未默认启用该特性。 |
| `enable_caching` | `true` | 预留——编码缓存基础设施已存在但尚未读取。 |

---

## UnsatCoreConfig —— 最小核心提取 {#unsatcoreconfig-minimal-core-extraction}

**所属组件**：`verum_smt::unsat_core::UnsatCoreExtractor`。

**使用方**：精化类型错误报告（哪些子句相互矛盾？）、证明搜索调试。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `minimize` | `true` | 迭代查找*最小*核心。 |
| `quick_extraction` | `false` | 以最小性换取速度——直接返回求解器找到的第一个不可满足核心。 |
| `max_iterations` | `100` | 最小化迭代次数的上限。 |
| `timeout_ms` | `Some(10 000)` | 单次提取的求解器预算——折叠进设置了 `unsat_core: true` 的同一个 `Params` 中。 |
| `proof_based` | `false` | 使用求解器的证明 API 而非假设追踪——速度较慢但更精确。 |

---

## ParallelConfig —— 组合求解 + 分治（Cube-and-Conquer） {#parallelconfig-portfolio-cube-and-conquer}

**所属组件**：`verum_smt::parallel::ParallelSolver`。

**使用方**：`@verify(thorough)` 和 `@verify(certified)` 模式——多个求解器工作线程竞速以解除同一目标。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `num_workers` | `cpus()` | 工作线程数量。 |
| `strategies` | `default_strategies()` | 每个工作线程的策略列表（逻辑、策略、随机种子）。 |
| `timeout_ms` | `Some(30 000)` | 全局超时。 |
| `enable_sharing` | `true` | **总开关**——必须为 true 才会进行*任何*跨工作线程交换。 |
| `enable_lemma_exchange` | `true` | 单项功能开关；仅当 `enable_sharing` 也为 true 时生效。 |
| `race_mode` | `true` | 第一个完成的线程终止其他线程。 |
| `lemma_exchange_interval_ms` | `500` | 工作线程交换已学子句的频率。 |
| `max_lemmas_per_exchange` | `10` | 每轮交换的载荷大小上限。 |
| `enable_cube_and_conquer` | `false` | 搜索空间划分。 |
| `cubes_per_worker` | `4` | 划分目标数。 |

**方案 — 确定性验证**：

```toml
[verify.solver.parallel]
enable_sharing  = false   # 禁止交叉通信
race_mode       = false   # 所有工作线程均完成；结果稳定
num_workers     = 1       # 单线程以获得完全可复现性
```

---

## OptimizerConfig —— MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**所属组件**：`verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer`（模理论优化子系统）。

**使用方**：模理论优化（尽力而为精化、加权软约束求解）。

| 字段 | 默认值 | 效果 |
|------|--------|------|
| `incremental` | `true` | 控制 `push` / `pop` 作用域操作。为 `false` 时，push/pop 为空操作（成对出现以保持栈平衡）。 |
| `max_solutions` | `Some(100)` | Pareto 前沿枚举上限。并非无界——宽度超过 100 的前沿会被截断。 |
| `timeout_ms` | `Some(30 000)` | 单次查询求解器预算。 |
| `enable_cores` | `true` | 提取不可满足核心用于软约束调试。 |
| `method` | `Lexicographic` | `Lexicographic`（按优先级） / `Pareto`（前沿） / `Independent` / `Box`（包围盒）。 |

---

## CacheConfig —— 验证结果缓存 {#cacheconfig-verification-result-cache}

**所属组件**：`verum_smt::verification_cache::VerificationCache`。

**使用方**：跨构建的 SMT 结果复用（`.verum/verify-cache`）。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `max_size` | `2 000` | 条目数上限。 |
| `max_size_bytes` | `524_288_000`（`500 MB`） | 内存上限（`u64` 字节）。 |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }`（`30 days`） | 结果过期时间（`std::time::Duration` TOML 表）。 |
| `statistics_driven` | `true` | 为 `false` 时缓存所有结果。为 `true` 时，根据求解器统计信息门控写入。 |
| `min_decisions_to_cache` | `1 000` | SMT 决策数 ≥ 该值 → 缓存。 |
| `min_conflicts_to_cache` | `100` | 冲突数 ≥ 该值 → 缓存。 |
| `min_solve_time_ms` | `100` | 耗时 ≥ 该值 → 缓存。 |
| `distributed_cache` | `None` | 可选开启的 `DistributedCacheConfig` 表（`{ s3_url, cache_dir, trust, verify_signatures }`）；若使用裸 URL 字符串，请设置顶层 `[verify].distributed_cache`。 |

由统计信息驱动的缓存仅对通过 `VerificationCache::insert_with_stats` 路由的调用方生效。默认的 `get_or_verify` 路径使用无条件的 `insert`，因此上述统计阈值仅在调用方显式提供统计数据时适用。

---

## 参数作用域规范 {#parameter-scope-discipline}

SMT 层具有三个不同的参数作用域，它们**不可互换**——即使对于相同的参数键也是如此：

| 作用域 | 机制 | 持久性 |
|--------|------|--------|
| Global | 进程全局运行时参数 | 进程级；最后一次调用生效。 |
| Context | 验证上下文构造选项 | 在初始化新上下文时应用。 |
| Query | 单次查询求解器参数 | 作用域限定于单次检查调用。 |

经验证的各验证控制项作用域归属如下：

| 控制项 | Global | Context | Query |
|--------|:------:|:-------:|:-----:|
| 内存上限（`memory_limit_mb`） | 支持 | 被忽略 | 错路由查询 |
| 可复现性随机种子 | 支持 | 部分生效 | 支持 |
| 自动策略选择（`auto_tactics`） | 支持 | 支持 | 不支持 |
| 证明生成（`enable_proofs`） | 支持 | 支持 | 不支持 |
| 超时（`timeout_ms`） | 部分生效 | 支持 | 支持 |
| 不可满足核提取（`enable_unsat_cores`） | 不支持 | 支持 | 支持 — 必须与 timeout 折叠进同一参数批次 |
| 量词策略 | 不适用 | 不适用 | 支持（单次查询选项） |

:::warning{title="不要轻信直觉"}
一个看起来在任意作用域都可设置的参数往往并非如此。适配器的静默忽略行为意味着错误的选择会产生一种“配置看似生效”的故障模式，直到高压场景才暴露出来（`memory_max_size` 就是典型例子：将其设在 `Config` 上会让构建成功但适配器忽略该限制；设在 `Solver` 上则会使适配器错误路由简单查询）。

如果你要向验证器添加新参数，请在提交前在每个作用域下**进行实证验证**。验证器的一致性套件包含针对每一个以此方式接入的参数的回归测试。
:::

### 求解器参数调用具有破坏性覆盖语义 {#solver-parameter-calls-are-destructive}

适配器边界处的一个微妙陷阱：向运行中的求解器实例应用一组参数会*替换*其当前的参数状态。验证器会将所有单求解器可调参数折叠成每次查询的单一批量应用，从而使相邻的两次调用不会意外擦除彼此的设置。一致性套件中有一项回归测试专门锁定了这一折叠行为。

---

## 常见工作流 {#common-workflows}

### 延迟敏感型（IDE / 键入时检查） {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # 开销更低

[verify.solver.cache]
max_size          = 100_000  # 更大的复用窗口
ttl               = { secs = 604_800, nanos = 0 }  # 7 天（std::time::Duration 表；或设置 [verify].cache_ttl = "7d"）
```

### CI / 生产构建 {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # 移除启发式不确定性
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # 确定性
race_mode         = false
num_workers       = 1
```

### 深度证明调试 {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # 较慢但精确
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # 不复用作用域——每次查询使用干净状态
```

### 极度保守型（发布 / 认证制品） {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## 遥测与检查 {#telemetry-inspection}

使用 `verum build --smt-stats` 完成构建或运行 `verum verify` 后，检查各项设置实际产生的效果：

```bash
verum smt-stats              # 人类可读格式
verum smt-stats --json       # 机器可读格式
verum smt-stats --reset
```

输出内容包括目标总数、平均与总求解时间、判定结果、策略分发计数、交叉验证健康状态，以及按理论分类的目标数量、已求解百分比与平均毫秒耗时。在提交清单前，用它来验证调优更改是否达到了预期效果。

---

## 另请参阅 {#see-also}

- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)** — 配置如何从会话流向求解器。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)** — 完整的 `[verify]` 模式定义。
- **[验证 → SMT 路由](./smt-routing.md)** — 按理论选择后端的路由逻辑。
- **[验证 → 性能](./performance.md)** — 各策略之间的开销 / 完备性权衡。
- **[验证 → CLI 工作流](./cli-workflow.md)** — 单次调用覆盖与预算管理。
