---
sidebar_position: 31
title: 求解器调优
description: "SMT 求解器调优完整参考——涵盖每个配置字段、默认值和参数作用域，以及常见工作流的可直接复制配置方案。"
locale: "zh"
canonicalId: "verification/solver-tuning"
canonicalSha256: "42f7d102f436a138"
slug: "/zh/docs/verification/solver-tuning"
---

# 求解器调优 {#solver-tuning}

本页是验证求解器的**操作手册**：介绍每一个可配置旋钮、它的实际作用，以及在特定工作流目标下应当选用的参数组合。

如果你只想设置单函数的超时时间，使用 `@verify(thorough)` 即可，无需继续阅读。如果你需要在 CI 中限制内存、配置 SMT 层的量词策略，或调试卡住的证明，本页正是值得收藏的参考指南。

---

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

子表名称与结构体对应：`[verify.solver.qe]`、`[verify.solver.sep_logic]`、`[verify.solver.z3]`、`[verify.solver.cvc5]`、`[verify.solver.static]` 等。

本页有两个小节因不同原因位于该配置表面之外，且都在各自位置进行了说明：`RefinementConfig` 标注 `[verify.solver.refinement]` 为 **计划在 v0.4 提供**，而 `SubsumptionConfig` 完全没有清单配置路径——它通过 `RefinementConfig` 间接到达，不直接设置。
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

**最具体**的层级生效。完整优先级顺序（从高到低）：

1. CLI 标志（`verum verify --timeout 60s`）
2. 激活的清单配置文件（指定 `--verify-profile <name>` 时的 `[verify.profiles.<name>]`）
3. 按模块的清单覆盖（`[verify.modules."<path>"]`）
4. 顶层 `[verify]` / `[verify.solver]`
5. 函数上的 `@verify(strategy)` 属性
6. 内置默认值

在第 4 层（清单）中，下述结构体是权威的配置模式（schema）。

---

## RefinementConfig —— 精化类型子类型化 {#refinementconfig-refinement-type-subtyping}

**所属组件**：`verum_types::refinement::RefinementChecker`。

**配置位置**：`[verify]` / `[verify.solver]`（顶层超时旋钮）；结构化配置位于 `[verify.solver.refinement]`（计划在 v0.4 提供）。

**使用时机**：每当类型检查器证明精化子类型关系 `T{φ1} <: T{φ2}` 时触发——涵盖所有出现精化类型的地方，包括函数参数、返回类型和 `let` 绑定。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `enable_smt` | `true` | 为 `false` 时，回退到仅基于语法的包含检查（subsumption）——速度快但保守（会拒绝需要 SMT 的有效程序）。 |
| `timeout_ms` | `100` | 单次查询的 SMT 求解器预算。规范要求精化检查在 10–500 ms 之间；超出该范围的值会在类型检查时触发警告。 |
| `enable_cache` | `true` | 按 SHA-256 指纹对验证条件 (VC) 进行记忆化缓存。禁用会使总验证时间增加约 30%。 |
| `max_cache_size` | `10 000` | LRU 上限。每个条目约 512 B，因此 1 万条目约为 5 MB。 |

**方案 — 快速 IDE 反馈**：

```toml
[verify.solver.refinement]
timeout_ms       = 50    # 100 ms 对键入时反馈来说太慢
enable_cache     = true
max_cache_size   = 50_000  # 更大的缓存 = 更高的复用率
```

**方案 — 严格 CI**：

```toml
[verify.solver.refinement]
timeout_ms       = 5_000   # 充裕预算；CI 关注正确性而非延迟
```

---

## QEConfig —— 量词消去 {#qeconfig-quantifier-elimination}

**所属组件**：`verum_smt::quantifier_elim::QuantifierEliminator`。

**使用方**：不变式综合、最弱前置条件计算、精化投影。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `timeout_ms` | `5 000` | 每次 QE 调用的求解器预算。 |
| `max_iterations` | `10` | 为迭代式 QE 预留（计划中）。 |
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

**使用方**：编译期消除运行时检查（在启用 `enable_bounds_elimination = true` 时运行 `verum build`）。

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

## Z3Config —— Z3 上下文调优 {#z3config-z3-context-tuning}

**所属组件**：`verum_smt::z3_backend::Z3ContextManager`（结构体为 `verum_smt::z3_backend::Z3Config`）。

**配置位置**：`[verify.solver.z3]`。

:::note{title="两个结构体共享此名称"}
`Z3Config` 声明了两份：清单模式副本位于 `verum_smt::config`（8 个字段），实现侧副本位于 `verum_smt::z3_backend`（10 个字段——新增了 `enable_interpolation` 和 `global_timeout_ms`）。`SmtConfig::to_switcher_config` 会将前者转换为后者。下表展示的是实现侧副本，因为这是求解器实际读取的结构。
:::

| 字段 | 默认值 | 效果 | 作用域连线 |
|------|--------|------|------------|
| `enable_proofs` | `true` | 证明日志生成。 | Config |
| `minimize_cores` | `true` | 传递给 `unsat_core` 提取过程。 | Solver Params |
| `enable_interpolation` | `false` | 在进行插值时启用求解器的 MBI 策略。 | tactic dispatch |
| `global_timeout_ms` | `Some(30 000)` | 上下文级超时。 | Config (`set_timeout_msec`) |
| `memory_limit_mb` | `Some(8192)` | 进程级内存上限。 | **Global** (`memory_max_size`) |
| `enable_mbqi` | `true` | 基于模型的量词实例化。 | Solver Params（按查询） |
| `enable_patterns` | `true` | 基于模式的量词实例化。 | Solver Params（按查询） |
| `random_seed` | `None` | 可复现性随机种子。 | **Global** (`smt.random_seed`) |
| `num_workers` | `cpus().max(4)` | （转发至 `ParallelConfig`。） | — |
| `auto_tactics` | `true` | 自动策略选择。 | Config (`auto_config`) |

**方案 — 可复现的 CI**：

```toml
[verify.solver.smt-backend]
random_seed   = 42
auto_tactics  = false   # 移除启发式不确定性
```

---

## Fixedpoint 引擎 —— Horn 子句与递归关系 {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Rust 集成 API `verum_smt::fixedpoint::FixedPointEngine` 使用 Z3 的不动点引擎处理 Horn 子句。注册一个关系会将其声明传送至引擎并返回一个共享句柄。该声明会保留精确的参数类型，包括位向量位宽和命名种类（named sorts）。事实会保留字面值；Horn 子句对其声明的变量进行全称绑定并保留其约束。`RecursivePredicate.vars`、`DatalogRule.vars` 和 `CHC.vars` 显式声明这些绑定变量；未声明的符号常量会被拒绝。每一个递归前提与守卫条件都会参与蕴含式。递归定义在安装其规则之前会经过完整校验。仅注册一个关系不会添加任何事实。因此，未提供种子事实的递归环在最小不动点下推导不出任何结果。

对于可推导性查询，`Sat` 表示所查询的原子可由已注册规则推导出，`Unsat` 表示不可推导出。`Unknown` 表示不确定；它不得用于解除证明义务。请通过传递给 `set_params` 的 Z3 参数设置引擎和资源限制。求解器的回答并非经过内核检验的证明证书。

`validate_solution` 会依据每一条原始规则、背景断言以及提供的全局属性来检查一个完整的候选解释。每个关系都按其注册时的参数顺序具有显式且互不相同的符号参数。其主体必须是这些参数上的无量词理论公式；递归谓词引用、未绑定符号和隐藏函数定义均会被拒绝。缺失或未知的解释以及不匹配的参数类型都会报错。一个为假的背景断言会被作为义务来检查，而不会假定它使所有证明空洞成立（vacuous）。

校验过程使用一个全新的求解器，仅当所有取反后的义务均为不可满足时才予以接受。`validate_solution_with_config` 接受一个用于该检查的 `ContextConfig`；若结果为 unknown，则会保留其原因作为错误返回。通过校验建立的是一个归纳过近似（inductive overapproximation），而非最小不动点或源程序正确性。原始查询回答会单独暴露，不会转换为空解。诸如 `x >= 0` 的谓词主体是该关系状态的属性，而非无条件的全局不变式。

`RecursiveProgramVerifier.verify_recursive_program` 检查一个显式的 `RecursiveProgram`：包含关系声明、Horn 规则和全称量化的 `VerificationCondition` 值。每个条件绑定其输入、输出和中间变量，指定可达关系假设与路径约束，并陈述所需断言。所有关系都在规则之前注册，从而允许互递归。缺失的定义或安全条件、未知关系、未绑定变量及不匹配类型均属于错误；一个有意为空的关系需要一条显式的假守卫规则。

验证器将每个断言的否定形式降低（lower）为一个新的违例关系（violation relation）。仅当所有违例均不可达时返回 `Verified`，否则返回 `Refuted` 并附带失败条件的索引及任何原始后端回答。Unknown 结果属于错误，包括资源耗尽。每次调用都使用全新的引擎，因此之前的模型和失败的注册不会影响后续检查。`verify_recursive_program_with_params` 接受不动点引擎和资源参数；默认调用使用 SPACER 和标准求解器超时。

这验证的是所提供模型的部分正确性。调用方必须自行确立其规则覆盖实际程序，且其条件表达了预期契约。终止性是在显式自调用模型和秩函数上进行的独立检查；这两种结果均不确立源码对应关系，也不提供经内核检验的证书。

这是一个 Rust 求解器集成 API，而非 Verum 源码注解。

---

## Cvc5Config —— cvc5 适配器调优 {#cvc5config-cvc5-adapter-tuning}

**所属组件**：`verum_smt::cvc5_backend::Cvc5Backend`（结构体为 `verum_smt::cvc5_backend::Cvc5Config`）。

**配置位置**：`[verify.solver.cvc5]`。

默认构建不提供原生 CVC5 后端：`Cvc5Backend::new` 会报告 `NotAvailable`。原生 CVC5 集成尚不完整；配置这些字段不会建立可用的后端或独立的求解器验证。请使用 Z3 后端以获得受支持的求解器执行。

| 字段 | 默认值 | 适配器选项 | 效果 |
|------|--------|------------|------|
| `logic` | `ALL` | `:logic` | SMT-LIB 逻辑名称，来自一个**封闭集合**——`ALL`、`QF_LIA`、`QF_LRA`、`QF_BV`、`QF_NIA`、`QF_NRA`、`QF_AX`、`QF_UFLIA`、`QF_AUFLIA`。无法识别的名称会在配置转换阶段被拒绝，而不会静默忽略。 |
| `timeout_ms` | `Some(30 000)` | `tlimit-per` | 单次查询超时。 |
| `incremental` | `true` | `incremental` | 支持 Push/pop。 |
| `produce_models` | `true` | `produce-models` | SAT 结果 + 模型。 |
| `produce_proofs` | `true` | `produce-proofs` | UNSAT 结果 + 证明日志。 |
| `produce_unsat_cores` | `true` | `produce-unsat-cores` | UNSAT + 核心。 |
| `preprocessing` | `true` | `preprocess-only=false` | 为 `false` 时，适配器在预处理后即停止——适用于插桩测试，绝不可用于生产。 |
| `quantifier_mode` | `Auto` | `quant-mode` | `None` / `EMatching` / `CEGQI` / `MBQI` / `Auto`。 |
| `random_seed` | `None` | `seed` | 可复现性。 |
| `verbosity` | `0` | `verbosity` | 0–5；上限饱和于 5。 |

**量词模式调优**：适配器的 `Auto` 启发式会按目标自动选择。当你确知目标形态的实际情况时，请固定指定一个模式：

| 模式 | 最适用于 |
|------|----------|
| `EMatching` | 基项实例证明（绝大多数精化义务）。 |
| `CEGQI` | 反例引导的综合。 |
| `MBQI` | 基于模型；适用于触发模式（patterns）稀疏的场景。 |
| `None` | 仅无量词片段——速度最快。 |

---

## SubsumptionConfig —— 精化子类型化内部机制 {#subsumptionconfig-refinement-subtyping-internals}

**所属组件**：`verum_smt::subsumption::SubsumptionChecker`。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `cache_size` | `10 000` | 结果缓存的 LRU 上限。 |
| `smt_timeout_ms` | `100` | 单次查询求解器预算。由 `RefinementSmtBackend::set_timeout_ms` **动态更新**，因此每次 `RefinementConfig.timeout_ms` 的变更都会立即生效。 |

这是一个内部结构体；通常不需要直接配置它——`RefinementConfig.timeout_ms` 会自动传播至此。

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
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` 检查有限步观测；耗尽则不确定。`CoinductiveHypothesis` 无法解除未解析的递归观测。`GreatestFixpoint` 需要已解析的模型，在纯表达式 API 中返回 `Unknown`。`Hybrid` 保留这些限制。 |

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

**所属组件**：`verum_smt::optimizer::Z3Optimizer`。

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

**使用方**：跨构建的 SMT 结果复用（`target/smt-cache/`）。

| 字段 | 默认值 | 效果 |
|------|-------:|------|
| `max_size` | `2 000` | 条目数上限。 |
| `max_size_bytes` | `500 MB` | 内存上限。 |
| `ttl` | `30 days` | 结果过期时间。 |
| `statistics_driven` | `true` | 为 `false` 时缓存所有结果。为 `true` 时，根据求解器统计信息门控写入。 |
| `min_decisions_to_cache` | `1 000` | SMT 决策数 ≥ 该值 → 缓存。 |
| `min_conflicts_to_cache` | `100` | 冲突数 ≥ 该值 → 缓存。 |
| `min_solve_time_ms` | `100` | 耗时 ≥ 该值 → 缓存。 |
| `distributed_cache` | `None` | 通过 S3/Redis URL 可选开启的分布式缓存。 |

由统计信息驱动的缓存仅对通过 `VerificationCache::insert_with_stats` 路由的调用方生效。默认的 `get_or_verify` 路径使用无条件的 `insert`，因此上述统计阈值仅在调用方显式提供统计数据时适用。

---

## 参数作用域规范 {#parameter-scope-discipline}

SMT 层具有三个不同的参数作用域，它们**不可互换**——即使对于相同的参数键也是如此：

| 作用域 | API | 持久性 |
|--------|-----|--------|
| Global | `smt-backend::set_global_param(k, v)` | 进程级；最后一次调用生效。 |
| Config | `Config::set_param_value(k, v)` | 在构造上下文时应用。 |
| Solver | `Params::set_u32 / set_bool` + `Solver::set_params(&p)` | 单求解器级。 |

经实证验证的各键规则如下：

| 键 | Global | Config | Solver |
|----|:------:|:------:|:------:|
| `memory_max_size` | ✅ | ❌ 静默忽略 + 转储帮助信息 | ❌ 错路由查询 |
| `smt.random_seed` | ✅ | 部分生效 | ✅ |
| `auto_config` | ✅ | ✅ | ❌ |
| `proof` | ✅ | ✅ (`set_proof_generation`) | ❌ |
| `timeout` | 部分生效 | ✅ (`set_timeout_msec`) | ✅ (`set_u32`) |
| `unsat_core` | ❌ | ✅ | ✅ — 必须与 timeout 折叠进同一个 `Params` 值中 |
| `quant-mode`（适配器） | 不适用 | 不适用 | ✅ 通过 `smt_solver_set_option` |

:::warning{title="不要轻信直觉"}
一个看起来在任意作用域都可设置的参数往往并非如此。适配器的静默忽略行为意味着错误的选择会产生一种“配置看似生效”的故障模式，直到高压场景才暴露出来（`memory_max_size` 就是典型例子：将其设在 `Config` 上会让构建成功但适配器忽略该限制；设在 `Solver` 上则会使适配器错误路由简单查询）。

如果你要向验证器添加新参数，请在提交前在每个作用域下**进行实证验证**。验证器的审计套件包含针对每一个以此方式接入的参数的回归测试。
:::

### 求解器参数调用具有破坏性覆盖语义 {#solver-parameter-calls-are-destructive}

适配器边界处的一个微妙陷阱：向运行中的求解器实例应用一组参数会*替换*其当前的参数状态。验证器会将所有单求解器可调参数折叠成每次查询的单一批量应用，从而使相邻的两次调用不会意外擦除彼此的设置。审计套件中有一项回归测试专门锁定了这一折叠行为。

---

## 常见工作流 {#common-workflows}

### 延迟敏感型（IDE / 键入时检查） {#latency-sensitive-ide-on-type}

```toml
[verify.solver.refinement]
timeout_ms       = 50

[verify.solver.qe]
timeout_ms       = 500
simplify_level   = 1   # 开销更低

[verify.solver.cache]
max_size         = 100_000   # 更大的复用窗口
ttl              = "7d"
```

### CI / 生产构建 {#ci-production-builds}

```toml
[verify.solver.refinement]
timeout_ms       = 5_000

[verify.solver.smt-backend]
random_seed      = 42        # 可复现的失败
auto_tactics     = false
memory_limit_mb  = 16_384

[verify.solver.parallel]
enable_sharing   = false      # 确定性
race_mode        = false
num_workers      = 1
```

### 深度证明调试 {#deep-proof-debugging}

```toml
[verify.solver.smt-backend]
verbosity        = 3          # 求解器跟踪输出

[verify.solver.unsat_core]
minimize         = true
proof_based      = true        # 较慢但精确
timeout_ms       = 60_000

[verify.solver.optimizer]
incremental      = false       # 不复用作用域——每次查询使用干净状态
```

### 极度保守型（研究 / 论文制品） {#ultra-conservative-research-paper-artefacts}

```toml
[verify]
default_strategy = "certified"
fail_on_divergence = true

[verify.solver.refinement]
timeout_ms       = 30_000

[verify.solver.smt-backend]
enable_proofs    = true
random_seed      = 42

[verify.solver.parallel]
enable_sharing   = false
race_mode        = false

[verify.solver.unsat_core]
proof_based      = true
```

---

## 遥测与检查 {#telemetry-inspection}

使用 `--smt-stats` 完成构建后，检查各项设置实际产生的效果：

```bash
verum smt-stats              # 人类可读格式
verum smt-stats --json       # 机器可读格式
verum smt-stats --reset
```

输出内容包括按理论分类的路由计数、p50/p95 延迟、缓存命中率以及按策略分类的明细。在提交清单前，用它来验证调优更改是否达到了预期效果。

---

## 另请参阅 {#see-also}

- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)** — 配置如何从会话流向求解器。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)** — 完整的 `[verify]` 模式定义。
- **[验证 → SMT 路由](./smt-routing.md)** — 按理论选择后端的路由逻辑。
- **[验证 → 性能](./performance.md)** — 各策略之间的开销 / 完备性权衡。
- **[验证 → CLI 工作流](./cli-workflow.md)** — 单次调用覆盖与预算管理。
