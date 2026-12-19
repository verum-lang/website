---
sidebar_position: 7
title: SMT 集成
description: "Verum 文档：SMT 集成。"
locale: "zh"
canonicalId: "architecture/smt-integration"
canonicalSha256: "e5c5aba492cc8732"
slug: "/zh/docs/architecture/smt-integration"
---

# SMT 集成 {#smt-integration}

`verum_smt` 是类型检查器与 SMT 子系统之间的桥梁。它运行于**阶段 3a**（契约验证）以及**阶段 4**（语义分析）中的精化 / 依赖类型验证子步骤——有关子系统内部各阶段，请参阅**[验证流水线](/zh/docs/architecture/verification-pipeline)**（下文中的 5.1–5.7 是 SMT 子系统自身的内部编号，而非公开编译阶段）。

:::note{title="关于求解器的选择"}
Verum 的验证层在语言级上是**与后端无关**的。当前版本在能力路由器之后随附了一组求解器适配器组合；树内自研的 Verum 原生 SMT 求解器已列入路线图，届时将接入同一个适配器 trait。下文任何提及特定外部求解器的地方，均应理解为*当前实现*——真正起核心支撑作用的是该子系统与编译器其余部分之间的契约，而非某个特定的求解器。
:::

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

`CACHE` 上游的每一个方框都位于 `verum_smt` 中。与编译器其余部分的边界是 `SmtBackend` 适配器 trait（`solver_adapters.rs` + `solver_capability.rs`）；具体适配器置于特性标志（feature flags）之后，因此同一套编译流水线无需触碰验证器即可链接到不同的求解器集合。

## 转译 {#translation}

`expr_to_smtlib.rs` 遍历精化 / 契约表达式并发射 SMT-LIB：

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

数据类型、泛型与精化类型通过抽象适配器 API 编码为求解器的原生数据类型 / 类别（sort）系统——验证器自身代码中从不嵌入特定于某个适配器的语法。

## 精化反射 {#refinement-reflection}

被反射的函数会成为一条声明外加一条定义公理：

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

这意味着被反射的定义在验证义务语言中是一等公民——精化谓词可以调用它们，且 SMT 适配器看到的是与验证器相同的递归结构。

## 能力路由 {#capability-routing}

`capability_router.rs` 根据每条验证义务触及的理论对其进行分类（线性 / 非线性算术、位向量、数组、字符串、有限模型、递归数据类型、量词交替等）。分类过程是机械化的：路由器遍历 SMT-LIB 树，为每个节点标注其理论贡献，向上合并标记得到该义务的理论签名，并在记录了各适配器擅长证明内容的能力表中查找该签名。

路由器的输出是针对每条义务的适配器优先级列表，而非单一选择——由下文的执行器决定是单独运行排名第一的适配器、在两个适配器之间竞速，还是运行整个组合。

## 后端切换器 {#backend-switcher}

`backend_switcher.rs` 在路由器排序的基础上实现了四种执行器策略：

- **Manual（手动）** —— 固定使用某一个适配器，忽略排序。
- **Auto（自动）** —— 选用排名首位的适配器；廉价验证义务的默认策略。
- **Fallback（回退）** —— 尝试排名首位的适配器；遇到超时 / unknown 时，沿排序依次回退。
- **Portfolio（组合）** —— 并行竞速运行多个适配器。

## 组合求解（Portfolio） {#portfolio}

`portfolio_executor.rs`：

1. 在同一条验证义务上同时启动所有可用适配器。
2. 等待第一个确定性结果，或等待超时。
3. 交叉验证：
   - 所有适配器返回 `unsat` → 接受。
   - 所有适配器返回 `sat`（反例）→ 拒绝，向用户展示其中一条反例。
   - 适配器之间存在分歧（一个 `unsat`，另一个 `sat`）→ **分歧**被标记为硬错误，绝不静默消解。
   - 超时则按策略处理（参见下文的*配置旋钮*）。

用于 `@verify(thorough)` 与 `@verify(certified)`。适配器分歧会被视为 SMT 层缺陷，而非验证结论——该验证义务不会继续向下流转。

## 缓存 {#caching}

每条验证义务都有一个经过 SMT-LIB 规范化的指纹（SHA-256）。证明结果按项目缓存在 `target/smt-cache/` 下。失效规则如下：

- **缓存命中**：对照当前义务指纹重新校验保存的结果；如果匹配，则跳过求解直接复用该结果。
- **适配器升级**：指纹中包含适配器版本，因此适配器升级只会使相关条目失效，而保留适配器版本未变的任何义务缓存。
- **编译器升级**：`config_hash` 参与指纹计算，因此编译器版本升级会顺带清空缓存。

## 遥测与路由统计 {#telemetry-routing-statistics}

每次适配器 `check()` 调用都会将路由选择、结果（SAT / UNSAT / unknown）、耗时与理论类别记录到 `Session` 上共享的 `Arc<RoutingStats>` 中。CLI 暴露了这些数据：

```bash
verum build --smt-stats      # 将统计信息持久化至 .verum/state/smt-stats.json
verum smt-stats              # 打印人类可读报告
verum smt-stats --json       # 机器可读的 JSON
verum smt-stats --reset      # 打印后重置统计信息
```

当通过 `context.with_routing_stats(arc)` 安装了路由统计收集器时，会话的 `Context`（`verum_smt/context.rs`）会在每次 `check()` 调用时自动记录。契约验证阶段与精化验证器都会自动接入会话的收集器。

## 证明搜索 {#proof-search}

`proof_search.rs` 实现了策略原语：

- `auto` —— 使用默认配置的适配器调用。
- `omega` —— 线性整数片段（Presburger 算术）。
- `ring` —— 环公理重写。
- `simp [rules]` —— 化简重写。
- `induction` —— 结构归纳。
- `cases` —— 分情况讨论。

各个策略通过 `tactics.rs` 组合子语言进行组合；用户可通过 **[验证 → 证明](/zh/docs/verification/proofs)** 中记录的 `@verify` 属性与证明 DSL 表面对其进行脚本化编排。

## 证明提取 {#proof-extraction}

`proof_extraction.rs` 从 `unsat` 响应中提取证明项。每个适配器会发射一条证明日志；转换器将适配器原生日志规范化为 Verum 的证明项表示，随后**[可信内核](/zh/docs/architecture/trusted-kernel)**即可对其进行独立复核。这正是将 SMT 求解器移出可信计算基（TCB）的关键所在。

## 立方策略 {#cubical-tactic}

`cubical_tactic.rs` 处理普通 SMT 无法消解的立方 / HoTT 验证义务：

- 路径归约。
- HIT 一致性。
- 传输（Transport）正规化。
- Glue / unglue 化简。
- 范畴论重写（结合律、单位律等）。

它将验证义务分解为更小的片段，把可判定的片段分派给 SMT 层，对其余部分则应用立方重写系统。

## 性能 {#performance}

在一个 50 KLOC 的 Verum 项目上测得的典型验证义务构成：

| 理论 | 数量 | 平均耗时 (ms) |  p95 |
|-----------------|------:|--------------:|-----:|
| 仅 LIA | 2 100 | 8 | 35 |
| LIA + 位向量 | 940 | 14 | 60 |
| LIA + 字符串 | 110 | 45 | 180 |
| 非线性 | 42 | 320 | 1800 |
| 立方类型 | 18 | 120 | 400 |

总体而言：大约 **92%** 的验证义务可在 50 ms 内完成消解。

## 配置旋钮 {#configuration-knobs}

验证器通过带类型的配置结构体暴露其可调参数，每个结构体都带有一个与规范默认值相匹配的 `Default` 实现。下文描述的字段是**语言级**旋钮——它们描述的是 Verum 项目作者可以合理配置的行为，而非适配器内部的求解器参数。特定于适配器的调优归属于适配器自身的配置表面。

### `RefinementConfig` —— 精化类型验证 {#refinementconfig-refinement-type-verification}

由 `RefinementChecker::check_with_smt` 与 `verify_refinement_with_assumptions` 用于精化子类型查询（`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`）。

| 字段 | 默认值 | 效果 |
|------------------|---------:|--------|
| `enable_smt`     | `true`   | 控制是否启用 SMT 路径；为 `false` 时回退到仅语法包含检查。 |
| `timeout_ms`     | `100`    | 单次查询的时间预算。 |
| `enable_cache`   | `true`   | 按 SHA-256 指纹缓存验证条件 (VC)。 |
| `max_cache_size` | `10 000` | 缓存映射表条数上限；溢出时淘汰最旧条目。 |

超时时间通过适配器 trait 的强类型超时设置器传递到 SMT 层，而不是由验证器直接写入特定于求解器的参数键。

### `QEConfig` —— 量词消去 {#qeconfig-quantifier-elimination}

由 `QuantifierEliminator` 用于不变量合成、最弱前置条件计算以及精化投影。

| 字段 | 默认值 | 效果 |
|------------------------|--------:|--------|
| `timeout_ms`           | `5 000` | 单次查询的时间预算。 |
| `use_qe_lite`          | `true`  | 线性算术快速路径 QE。 |
| `use_qe_sat`           | `true`  | 面向布尔密集公式的 SAT 预处理 QE。 |
| `use_model_projection` | `true`  | 面向非线性情况的基于模型的投影。 |
| `use_skolemization`    | `true`  | Skolem 化回退策略。 |
| `simplify_level`       | `2`     | 逐级递增的化简链（`0` 跳过，`1` 化简，`2` 化简 + 传播，`3+` 外加上下文相关化简）。 |

### `InterpolationConfig` —— Craig 插值 {#interpolationconfig-craig-interpolation}

由 `InterpolationEngine` 用于组合式验证与归纳不变量合成。

| 字段 | 默认值 | 效果 |
|--------------------------|--------------|--------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`。 |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`。 |
| `simplify`               | `true`       | 对结果运行插值化简器。 |
| `timeout_ms`             | `5 000`      | 单次查询的时间预算。 |
| `quantifier_elimination` | `true`       | 为 `false` 时，投影跳过 QE —— McMillan 的 `A ⇒ I` 半边仍保持可靠性；`I ∧ B ⇒ ⊥` 半边精度会退化。 |
| `max_projection_vars`    | `100`        | 当待消去变量集合超过此值时拒绝 MBI 投影——对某些理论而言其复杂度随变量数呈指数级增长。 |

### `StaticVerificationConfig` —— 边界 / 安全性验证 {#staticverificationconfig-bounds-safety-verification}

由 `StaticVerifier` 用于编译期消除运行时检查。

| 字段 | 默认值 | 效果 |
|------------------------|---------:|--------|
| `timeout_ms`           | `30 000` | 验证器的全局挂钟时间预算。 |
| `constraint_timeout_ms`| `100`    | 单个约束的时间预算。 |
| `enable_proofs`        | `true`   | 请求生成证明。 |
| `enable_unsat_cores`   | `true`   | 提取极小不可满足核。 |
| `minimize_cores`       | `true`   | 迭代查找极小核。 |
| `enable_caching`       | `true`   | 启用证明缓存查找。 |
| `max_cache_size`       | `10 000` | 证明缓存条目数上限。 |
| `auto_tactics`         | `true`   | 使用适配器的自动策略选择。 |
| `memory_limit_mb`      | `4096`   | 进程级内存上限。 |

### `SubsumptionConfig` —— 精化子类型判定 {#subsumptionconfig-refinement-subtyping}

由 `SubsumptionChecker` 内部使用。

| 字段 | 默认值 | 效果 |
|------------------|---------:|--------|
| `cache_size`     | `10 000` | 包含（subsumption）结果缓存的 LRU 上限。 |
| `smt_timeout_ms` | `100`    | 单次查询的时间预算；会动态更新，使得每次 `RefinementConfig.timeout_ms` 变更都能立即生效。 |

### `BisimulationConfig` —— 余归纳互模拟 {#bisimulationconfig-coinductive-bisimulation}

由 `BisimulationChecker` 用于有限观测检查。达到展开上限或遇到未消解的递归闭包时会返回 `Unknown`。类型模式本身并不确立最大不动点或生产率证明。关于显式带类型模型，请参见[基于带类型模型的余归纳](../verification/solver-tuning.md#coinduction-over-a-typed-model)。

| 字段 | 默认值 | 效果 |
|-----------------------------|--------------|--------|
| `max_depth`                 | `100`        | 递归析构函数展开的硬上限。 |
| `timeout_ms`                | `30 000`     | 单次查询的时间预算。 |
| `generate_counterexamples`  | `true`       | 为 `false` 时将反例槽位留空，以节省格式化开销。 |
| `infinite_strategy`         | `BoundedUnfolding` | `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid` 之一。 |

### `SepLogicConfig` —— 分离逻辑 {#seplogicconfig-separation-logic}

由 `SepLogicEncoder` 用于堆形状验证。

| 字段 | 默认值 | 效果 |
|---------------------------|--------:|--------|
| `entailment_timeout_ms`   | `5 000` | 单次蕴涵（entailment）查询的时间预算。 |
| `max_unfolding_depth`     | `10`    | 递归谓词展开深度上限。 |
| `enable_frame_inference`  | `true`  | 控制 `infer_frame`；为 `false` 时返回带类型失败，从而使仅需要蕴涵有效性的调用方跳过残余计算。 |

### `UnsatCoreConfig` —— 极小不可满足核提取 {#unsatcoreconfig-minimal-unsat-core-extraction}

由 `UnsatCoreExtractor` 使用。

| 字段 | 默认值 | 效果 |
|--------------------|----------:|--------|
| `minimize`         | `true`    | 迭代查找极小核。 |
| `quick_extraction` | `false`   | 以极小性换取提取速度。 |
| `max_iterations`   | `100`     | 极小化迭代次数上限。 |
| `timeout_ms`       | `10 000`  | 单次提取的时间预算。 |
| `proof_based`      | `false`   | 使用适配器的证明 API，而非假设追踪（assumption-tracking）。 |

### `ParallelConfig` —— 组合求解 + 立方体分治（Cube-and-Conquer） {#parallelconfig-portfolio-cube-and-conquer}

由 `ParallelSolver` 用于多策略 / 多线程求解。

| 字段 | 默认值 | 效果 |
|-----------------------------|-------------|--------|
| `num_workers`               | `cpus()`    | 线程数。 |
| `strategies`                | `default_strategies()` | 每个工作线程的策略列表。 |
| `timeout_ms`                | `30 000`    | 全局超时时间。 |
| `enable_sharing`            | `true`      | 任何跨工作线程交换的总开关。 |
| `enable_lemma_exchange`     | `true`      | 按特性开关；仅在 `enable_sharing` 同为 `true` 时生效。 |
| `race_mode`                 | `true`      | 首个得出确定结果的工作线程立即终止其他线程。 |
| `lemma_exchange_interval_ms`| `500`       | 工作线程交换已学子句的时间间隔。 |
| `max_lemmas_per_exchange`   | `10`        | 每轮交换的负载大小上限。 |
| `enable_cube_and_conquer`   | `false`     | 搜索空间划分。 |
| `cubes_per_worker`          | `4`         | 划分目标数量。 |

### `OptimizerConfig` —— MaxSAT / Pareto 优化 {#optimizerconfig-maxsat-pareto-optimisation}

由 `SmtOptimizer` 用于软约束优化。

| 字段 | 默认值 | 效果 |
|------------------|--------------------|--------|
| `incremental`    | `true`             | 控制 `push` / `pop` 作用域操作。为 `false` 时，`push` / `pop` 为空操作（成对出现以保持栈平衡）。 |
| `max_solutions`  | `Some(100)`        | Pareto 前沿枚举的数量上限——有界而非无界。 |
| `timeout_ms`     | `30 000`           | 单次查询的时间预算。 |
| `enable_cores`   | `true`             | 提取不可满足核以用于软约束调试。 |
| `method`         | `Lexicographic`    | `Lexicographic` / `Pareto` / `Independent` / `Box` 之一。 |

### `CacheConfig` —— 验证结果缓存 {#cacheconfig-verification-result-cache}

由 `VerificationCache` 用于跨构建的 SMT 结果复用。

| 字段 | 默认值 | 效果 |
|-------------------------|---------------|--------|
| `max_size`              | `2 000`       | LRU 条目数量上限。 |
| `max_size_bytes`        | `500 MB`      | 内存上限。 |
| `ttl`                   | `30 days`     | 结果过期时间。 |
| `statistics_driven`     | `true`        | 为 `false` 时缓存所有结果；为 `true` 时依据每次查询的工作统计（决策数 / 冲突数 / 耗时）进行门控插入，以免平凡查询污染缓存。 |
| `min_decisions_to_cache`| `1 000`       | 统计驱动门控的阈值。 |
| `min_conflicts_to_cache`| `100`         | 统计驱动门控的阈值。 |
| `min_solve_time_ms`     | `100`         | 统计驱动门控的阈值。 |

## 接线层次 {#wiring-layers}

同一个概念层面的设置可能需要在多个层次上接线，因为调用方可以独立选择退出。验证器在向下透传可调参数时遵循如下层次结构：

```text
调用方意图（CLI 标志 / verum.toml / @verify 属性）
    ↓
会话级选项（CompilerOptions）
    ↓
阶段配置（例如 VerificationPhaseConfig）
    ↓
子系统配置（例如 RefinementConfig）
    ↓
适配器 trait 设置器（强类型；绝不使用原始求解器参数键）
```

当某个旋钮已被文档化但这条链中缺少某一层时，该字段就是**惰性的（inert）**——表面上似乎可配置，但下层却忽略了更改。验证器的 CI 会通过成对的不触发 / 触发分支测试来锁定每一个配置字段，从而使不完整的接线直接导致测试失败，而不是被静默忽略的选项。

## 另请参阅 {#see-also}

- **[验证 → SMT 路由](/zh/docs/verification/smt-routing)** —— 面向用户的路由策略。
- **[验证 → 精化反射](/zh/docs/verification/refinement-reflection)** —— 哪些函数会被反射，以及它们会变成什么。
- **[验证 → 证明](/zh/docs/verification/proofs)** —— 策略 DSL。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml)** —— 清单字段如何映射到这些配置上。
