---
sidebar_position: 8
title: "SMT 集成"
description: "verum_smt 如何将验证义务翻译为 SMT-LIB、跨求解器适配器路由理论、运行组合求解、缓存结果，并强制执行从求解器到内核的信任边界。"
locale: "zh"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/zh/docs/architecture/smt-integration"
---

# SMT 集成 {#smt-integration}

`verum_smt` 是类型检查器与 SMT 子系统之间的桥梁。它运行于**第 3a 阶段**（契约验证）以及**第 4 阶段**（语义分析）中的精化类型 / 依赖验证子步骤——有关子系统内部各步骤的详情，请参阅**[验证流水线](/zh/docs/architecture/verification-pipeline)**（下文的 5.1–5.7 为 SMT 子系统自身的内部编号，而非公开编译阶段编号）。

:::note{title="关于求解器的选择"}
Verum 的验证层在语言层面是**后端无关的**。编译器通过 `SmtBackend` 适配器 trait，将验证义务分派给位于能力路由器之后的求解器适配器。真正承重的是适配器与编译器其余部分之间的契约，而非任何单一的外部求解器。
:::

## 快速开始 {#quick-start}

运行一个经由 Verum 的 SMT 翻译器路由并与可执行代码一同自动完成证明的算术定理：

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## 架构 {#architecture}

```mermaid
flowchart TD
    IN[["验证义务（带类型 IR）"]]
    ES["expr_to_smtlib<br/><i>带类型 IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>注入反射定义</i>"]
    CR["capability_router<br/><i>分类理论 → 选择适配器</i>"]
    A1[["适配器 A"]]
    A2[["适配器 B"]]
    PF["portfolio_executor"]
    CACHE[["缓存 + 遥测"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

位于 `CACHE` 上游的每一个方框均处于 `verum_smt` 中。与编译器其余部分的边界是 `SmtBackend` 适配器 trait（`backend_trait.rs` + `solver.rs`），其中 `PortfolioSolver` 位于 `solver_adapters.rs`，能力元数据位于 `solver_capability.rs`；具体适配器通过特性标志（feature flags）控制，因此同一套编译流水线无需修改验证器即可链接到不同的求解器集合。

## 翻译 {#translation}

`expr_to_smtlib.rs` 会遍历精化表达式 / 契约表达式，并生成 SMT-LIB：

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

数据类型、泛型与精化类型均通过抽象适配器 API 编码到求解器的原生数据类型 / 种类（sort）系统中——验证器绝不会在自身代码中嵌入特定于某个适配器的语法。

## 精化反射 {#refinement-reflection}

经过反射的函数会被翻译为一条声明外加一条定义公理：

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

这意味着反射定义在验证义务语言中是一等公民——精化谓词可以调用它们，且 SMT 适配器所看到的递归结构与验证器所看到的完全一致。

## 能力路由 {#capability-routing}

`capability_router.rs` 会根据每个验证义务所涉及的理论（线性 / 非线性算术、位向量、数组、字符串、有限模型、递归数据类型、量词交替等）对其进行分类。分类过程是机械化的：路由器遍历 SMT-LIB 语法树，为每个节点标注其理论贡献，向上归并得到该义务的理论签名，随后在能力表中查找该签名，从而确定哪些适配器能够证明对应义务。

路由器为每个验证义务输出的是一个按优先级排序的适配器列表，而非单一选择——下文介绍的执行器会决定是单独运行排名第一的适配器、让两个适配器竞速，还是运行组合求解。

## 后端切换器 {#backend-switcher}

`backend_switcher.rs` 在路由器的排序结果之上实现了四种执行器策略：

- **Manual**——固定使用指定适配器，忽略排序结果。
- **Auto**——使用排名第一的适配器；这是低成本义务的默认策略。
- **Fallback**——先尝试排名第一的适配器；若发生超时或返回 unknown，则按排序依次回退。
- **Portfolio**——并行竞速运行多个适配器。

## 组合求解 {#portfolio}

`portfolio_executor.rs` 的执行流程如下：

1. 针对同一个验证义务派生所有可用的适配器。
2. 等待第一个确定性结果，或等待超时。
3. 交叉验证：
   - 所有适配器均返回 `unsat` → 接受。
   - 所有适配器均返回 `sat`（反例）→ 拒绝，并向用户展示其中一个反例。
   - 适配器之间发生分歧（一个返回 `unsat`，另一个返回 `sat`）→ **分歧**会被标记为硬错误，绝不会静默处理。
   - 超时按策略处理（见下文*配置旋钮*）。

该模式用于 `@verify(thorough)` 和 `@verify(certified)`。一旦出现分歧，系统会将其视为 SMT 层的缺陷，而非有效的验证判定——该义务不会继续推进。

## 缓存 {#caching}

每个验证义务都拥有一个经 SMT-LIB 规范化后的指纹（SHA-256）。证明结果按项目缓存在 `.verum/verify-cache` 下。失效规则如下：

- **缓存命中**：将已保存的结果与当前义务的指纹重新校验；若匹配，则短路跳过求解并复用该结果。
- **适配器升级**：指纹中包含适配器版本号，因此升级某个适配器仅会使依赖该适配器的部分缓存条目失效，而保留适配器版本未发生变化的其余义务缓存。
- **编译器升级**：`config_hash` 会参与指纹计算，因此编译器版本升级会顺带清空缓存。

## 遥测与路由统计 {#telemetry-routing-statistics}

每次调用适配器的 `check()` 时，都会将路由选择、结果（SAT / UNSAT / unknown）、耗时以及理论类别记录到 `Session` 上共享的 `Arc<RoutingStats>` 中。CLI 提供了以下访问命令：

```bash
verum build --smt-stats      # 将统计信息持久化到 .verum/state/smt-stats.json
verum smt-stats              # 打印人类可读的报告
verum smt-stats --json       # 机器可读的 JSON 输出
verum smt-stats --reset      # 打印后清空统计信息
```

当通过 `context.with_routing_stats(arc)` 安装了路由统计收集器时，会话的 `Context`（`verum_smt/context.rs`）会在每次调用 `check()` 时自动进行记录。契约验证阶段与精化验证器都会自动接入会话的收集器。

## 证明搜索 {#proof-search}

`proof_search.rs` 实现了以下策略原语：

- `auto`——使用默认配置调用适配器。
- `omega`——线性整数片段（Presburger 算术）。
- `ring`——环公理重写。
- `simp [rules]`——化简重写。
- `induction`——结构归纳。
- `cases`——分情况讨论。

策略通过 `tactics.rs` 中的组合子语言进行组合；用户可以通过 `@verify` 属性以及**[验证 → 证明](/zh/docs/verification/proofs)**中记录的证明 DSL 来编写这些策略脚本。

## 证明提取与回放边界 {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` 会从 `unsat` 响应中请求求解器证明对象与不可满足核，将其解析为结构化的诊断证明日志，并支持导出这些结构以便检查和缓存。

:::caution{title="SMT 证书回放边界"}
将逐条规则的 SMT 证明项完整重构进可信内核的功能**尚未**实现。在 `verum_kernel` 中，`replay_smt_cert` 与 `replay_smt_cert_with_obligation` 会校验 `SmtCertificate` 信封（schema 版本、已识别的后端标签、非空轨迹、规则标签以及调用方提供的义务哈希），随后**明确以 `KernelError::UnsupportedSmtCertificate` 拒绝不透明的求解器轨迹**。

未经独立回放内核推导而仅进行诊断性或结构性检查，只会得出 `VerificationVerdict::StructuralOnly`——绝不等同于定理消解。因此，**对于由 SMT 消解的验证义务，SMT 求解器仍然位于可信边界之内**。将求解器移出可信计算基（TCB）仅适用于在 `verum_proof`（`verum-native/1`）下作为封闭原生证明项直接检查的证明；请参阅**[内核信任边界](/zh/docs/architecture/trusted-kernel)**。
:::

## 立方策略 {#cubical-tactic}

`cubical_tactic.rs` 负责处理普通 SMT 无法消解的立方类型 / HoTT 验证义务：

- 路径归约。
- HIT 一致性。
- 传输规范化。
- Glue / unglue 化简。
- 范畴论重写（结合律、单位律等）。

它将验证义务分解为更小的片段，把可判定的部分分派给 SMT 层，对其余部分则应用立方重写系统。

## 性能特征 {#performance-characteristics}

求解延迟主要取决于每个验证义务所涉及的理论以及配置的超时与组合求解预算：

| 理论片段 | 典型求解器特征 |
|---|---|
| 线性整数算术（`LIA`）与定宽位向量（`BV`） | 可判定片段，在默认的单适配器路径上可快速处理。 |
| 数组 + 量词 | 对触发器（trigger）实例化与反射定义深度敏感；受单次查询超时限制。 |
| 字符串与非线性算术（`NIA`） | 搜索代价显著更高；会被路由至专用适配器或组合竞速求解。 |
| 立方类型 / 路径重写 | 在将可判定子义务交给 SMT 之前，先由 `cubical_tactic.rs` 进行分解。 |

你可以使用 `verum build --smt-stats`、`verum smt-stats`，或 `verum.toml` 中的 `[verify].enable_telemetry` / `[verify].persist_stats` 测量项目中的实际验证义务构成与求解器耗时，并通过 `.verum/verify-cache` 在多次构建之间复用未变更义务的判定结果。

## 配置旋钮 {#configuration-knobs}

验证器通过带类型的配置结构体暴露其可调参数，每个结构体都提供与规范默认值一致的 `Default` 实现。下文描述的字段属于**语言级**旋钮——它们描述的是 Verum 项目作者可以合理配置的行为，而非适配器内部的求解器参数。特定于适配器的调优属于适配器自身的配置接口。

### `RefinementConfig` —— 精化类型验证 {#refinementconfig-refinement-type-verification}

由 `RefinementChecker::check_with_smt` 与 `verify_refinement_with_assumptions` 用于精化子类型查询（`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`）。

| 字段            | 默认值   | 作用 |
|------------------|---------:|--------|
| `enable_smt`     | `true`   | 控制是否启用 SMT 路径；为 `false` 时，回退为仅语法蕴含检查。 |
| `timeout_ms`     |   `100`  | 单次查询超时预算。 |
| `enable_cache`   | `true`   | 按 SHA-256 指纹缓存验证条件 (VC)。 |
| `max_cache_size` | `10 000` | 缓存映射表条目上限；溢出时淘汰最旧条目。 |

超时配置通过适配器 trait 的带类型超时设置方法传递到 SMT 层，而不是由验证器直接写入特定于求解器的参数键。

### `QEConfig` —— 量词消去 {#qeconfig-quantifier-elimination}

由 `QuantifierEliminator` 用于不变量合成、最弱前置条件计算以及精化投影。

| 字段                   | 默认值  | 作用 |
|------------------------|--------:|--------|
| `timeout_ms`           | `5 000` | 单次查询超时预算。 |
| `use_qe_lite`          | `true`  | 线性算术快速路径量词消去。 |
| `use_qe_sat`           | `true`  | 针对布尔密集公式的 SAT 预处理量词消去。 |
| `use_model_projection` | `true`  | 针对非线性情况的基于模型的投影。 |
| `use_skolemization`    | `true`  | Skolem 化回退策略。 |
| `simplify_level`       |     `2` | 逐级增强的化简链（`0` 跳过、`1` 化简、`2` 化简 + 传播、`3+` 额外上下文化简）。 |

### `InterpolationConfig` —— Craig 插值 {#interpolationconfig-craig-interpolation}

由 `InterpolationEngine` 用于组合验证与归纳不变量合成。

| 字段                     | 默认值       | 作用 |
|--------------------------|--------------|--------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`。 |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`。 |
| `simplify`               | `true`       | 对结果运行插值化简器。 |
| `timeout_ms`             | `5 000`      | 单次查询超时预算。 |
| `quantifier_elimination` | `true`       | 为 `false` 时，投影跳过量词消去——McMillan 的 `A ⇒ I` 一侧仍保持健全，但 `I ∧ B ⇒ ⊥` 一侧精度会下降。 |
| `max_projection_vars`    | `100`        | 当消去变量集合超过此值时拒绝 MBI 投影——对于某些理论而言其复杂度随变量数呈指数增长。 |

### `StaticVerificationConfig` —— 边界 / 安全验证 {#staticverificationconfig-bounds-safety-verification}

由 `StaticVerifier` 用于在编译期消除运行时检查。

| 字段                   | 默认值   | 作用 |
|------------------------|---------:|--------|
| `timeout_ms`           | `30 000` | 验证器的全局挂钟超时时间。 |
| `constraint_timeout_ms`|    `100` | 单个约束的超时预算。 |
| `enable_proofs`        |  `true`  | 请求生成证明。 |
| `enable_unsat_cores`   |  `true`  | 提取最小不可满足核。 |
| `minimize_cores`       |  `true`  | 迭代寻找最小核。 |
| `enable_caching`       |  `true`  | 启用证明缓存查询。 |
| `max_cache_size`       | `10 000` | 证明缓存条目上限。 |
| `auto_tactics`         |  `true`  | 使用适配器的自动策略选择。 |
| `memory_limit_mb`      |  `4096`  | 进程级内存上限。 |

### `SubsumptionConfig` —— 精化子类型判定 {#subsumptionconfig-refinement-subtyping}

由 `SubsumptionChecker` 内部使用。

| 字段             | 默认值   | 作用 |
|------------------|---------:|--------|
| `cache_size`     | `10 000` | 子类型包含关系结果缓存的 LRU 上限。 |
| 子类型包含查询超时 | `100` ms | `SubsumptionConfig` 上的单次查询预算；每当修改 `[verify].solver_timeout_ms` 或 `RefinementConfig.timeout_ms` 时都会动态更新并立即生效。 |

### `BisimulationConfig` —— 余归纳双模拟 {#bisimulationconfig-coinductive-bisimulation}

由 `BisimulationChecker` 用于有限观测检查。若触发展开限制或遇到未消解的递归闭包，则返回 `Unknown`。类型模式本身并不构成最大不动点证明或生产力证明。有关显式带类型模型，请参阅[基于带类型模型的余归纳](../verification/solver-tuning.md#coinduction-over-a-typed-model)。

| 字段                        | 默认值             | 作用 |
|-----------------------------|--------------------|--------|
| `max_depth`                 |        `100`       | 递归析构子展开的硬性上限。 |
| `timeout_ms`                |     `30 000`       | 单次查询超时预算。 |
| `generate_counterexamples`  |       `true`       | 为 `false` 时，将反例槽位留空以节省格式化开销。 |
| `infinite_strategy`         | `BoundedUnfolding` | `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid` 之一。 |

### `SepLogicConfig` —— 分离逻辑 {#seplogicconfig-separation-logic}

由 `SepLogicEncoder` 用于堆形状验证。

| 字段                      | 默认值  | 作用 |
|---------------------------|--------:|--------|
| `entailment_timeout_ms`   | `5 000` | 单次蕴含判定超时预算。 |
| `max_unfolding_depth`     |    `10` | 递归谓词展开深度上限。 |
| `enable_frame_inference`  | `true`  | 控制 `infer_frame`；为 `false` 时返回带类型失败，使仅需判断蕴含有效性的调用方跳过残余堆计算。 |

### `UnsatCoreConfig` —— 最小不可满足核提取 {#unsatcoreconfig-minimal-unsat-core-extraction}

由 `UnsatCoreExtractor` 使用。

| 字段               | 默认值    | 作用 |
|--------------------|----------:|--------|
| `minimize`         |    `true` | 迭代寻找最小核。 |
| `quick_extraction` |   `false` | 以最小性换取速度。 |
| `max_iterations`   |     `100` | 最小化迭代次数上限。 |
| `timeout_ms`       |  `10 000` | 单次提取超时预算。 |
| `proof_based`      |   `false` | 使用适配器的证明 API 替代假设跟踪。 |

### `ParallelConfig` —— 组合求解 + 分治求解 {#parallelconfig-portfolio-cube-and-conquer}

由 `ParallelSolver` 用于多策略 / 多线程求解。

| 字段                        | 默认值                 | 作用 |
|-----------------------------|------------------------|--------|
| `num_workers`               | `cpus()`               | 线程数。 |
| `strategies`                | `default_strategies()` | 每个工作线程的策略列表。 |
| `timeout_ms`                | `30 000`               | 全局超时时间。 |
| `enable_sharing`            | `true`                 | 跨工作线程任何信息交换的总开关。 |
| `enable_lemma_exchange`     | `true`                 | 单项特性开关；仅在 `enable_sharing` 同为 true 时生效。 |
| `race_mode`                 | `true`                 | 首个得出确定结果的工作线程会终止其余线程。 |
| `lemma_exchange_interval_ms`|       `500`            | 工作线程交换已学子句的频率。 |
| `max_lemmas_per_exchange`   |        `10`            | 每轮交换的负载大小上限。 |
| `enable_cube_and_conquer`   |     `false`            | 搜索空间划分（Cube-and-Conquer）。 |
| `cubes_per_worker`          |         `4`            | 划分目标数量。 |

### `OptimizerConfig` —— MaxSAT / 帕累托优化 {#optimizerconfig-maxsat-pareto-optimisation}

由 `SmtOptimizer` 用于软约束优化。

| 字段             | 默认值             | 作用 |
|------------------|--------------------|--------|
| `incremental`    | `true`             | 控制 `push` / `pop` 作用域操作。为 `false` 时，push / pop 为空操作（成对出现以保持栈平衡）。 |
| `max_solutions`  | `Some(100)`        | 帕累托前沿枚举上限——是有界枚举，而非无界枚举。 |
| `timeout_ms`     | `30 000`           | 单次查询超时预算。 |
| `enable_cores`   | `true`             | 提取用于软约束调试的不可满足核。 |
| `method`         | `Lexicographic`    | `Lexicographic` / `Pareto` / `Independent` / `Box` 之一。 |

### `CacheConfig` —— 验证结果缓存 {#cacheconfig-verification-result-cache}

由 `VerificationCache` 用于跨构建的 SMT 结果复用。

| 字段                    | 默认值        | 作用 |
|-------------------------|---------------|--------|
| `max_size`              | `2 000`       | LRU 条目数量上限。 |
| `max_size_bytes`        | `500 MB`      | 内存上限。 |
| `ttl`                   | `30 days`     | 结果过期时间。 |
| `statistics_driven`     | `true`        | 为 `false` 时缓存所有查询；为 `true` 时根据单次查询工作量统计（决策数 / 冲突数 / 耗时）控制写入，避免简单查询污染缓存。 |
| `min_decisions_to_cache`| `1 000`       | 统计驱动门控的决策数阈值。 |
| `min_conflicts_to_cache`| `100`         | 统计驱动门控的冲突数阈值。 |
| `min_solve_time_ms`     | `100`         | 统计驱动门控的耗时阈值。 |

## 分层连线 {#wiring-layers}

由于调用方可以在不同层级独立选择退出，同一概念上的设置可能需要穿过多个层级进行连线。验证器在逐层传递可调参数时遵循以下层次结构：

```text
调用方意图（CLI 标志 / verum.toml / @verify 属性）
    ↓
会话级选项（CompilerOptions）
    ↓
阶段配置（例如 VerificationPhaseConfig）
    ↓
子系统配置（例如 RefinementConfig）
    ↓
适配器 trait 设置方法（带类型；绝不使用原始求解器参数键）
```

当某个旋钮已有文档说明但此链条中缺少某一层时，该字段就处于**惰性**状态——它表面上看似可配置，但下层会忽略该变更。验证器的 CI 会使用成对的“不触发 / 触发”分支钉住每一个配置字段，从而使不完整的连线直接表现为硬性测试失败，而不是被静默忽略的选项。

## 另请参阅 {#see-also}

- **[验证 → SMT 路由](/zh/docs/verification/smt-routing)**——面向用户的路由策略。
- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)**——哪些函数会进行反射，以及它们会变成什么。
- **[验证 → 证明](/zh/docs/verification/proofs)**——策略 DSL。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)**——清单字段如何映射到上述配置。
