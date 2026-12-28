---
sidebar_position: 1
title: 渐进式验证
description: "Verum 文档：渐进式验证。"
locale: "zh"
canonicalId: "verification/gradual-verification"
canonicalSha256: "8dbc1463e5fae95b"
slug: "/zh/docs/verification/gradual-verification"
---

# 渐进式验证 {#gradual-verification}

> 单一程序可横跨整个验证光谱——原型阶段使用运行时检查，
> 普通代码使用静态分析，关键不变量使用形式化证明，
> 内核级代码使用经交叉验证的认证证明。

Verum 中的验证是**面向语义而非绑定特定后端的**。你选择自己希望证明多少内容（*意图*）；
编译器选择所使用的技术（*实现*）。这使得自研求解器可以持续演进而不必修改用户代码，
同时也让单一项目能够按文件粒度混合使用多种策略。

## 快速开始 {#quick-start}

将用于普通辅助函数的 `@verify(static)` 与需要通过 SMT 证明后置条件（`ensures result >= 0`）的 `@verify(formal)` 混合使用：

```verum
@verify(static)
fn double_fast(n: Int) -> Int {
    n * 2
}

@verify(formal)
fn clamped_step(x: Int) -> Int
    where ensures result >= 0
{
    if x < 0 { 0 } else { x }
}

fn main() {
    assert_eq(double_fast(21), 42);
    assert_eq(clamped_step(-5), 0);
    assert_eq(clamped_step(11), 11);
    print(f"gradual ok: {clamped_step(11)}");
}
```

## 选择起始策略 {#choosing-a-starting-strategy}

随着代码逐步成熟，大多数项目会沿着这四个阶梯逐级递进：

| 阶段 | 属性 | 获得的能力 | 典型用途 |
|---|---|---|---|
| 1. 原型阶段 | `@verify(runtime)` | 动态断言检查，零 SMT 编译开销 | 探索性脚本与技术验证分支 |
| 2. 日常代码 | `@verify(static)` | 类型检查、CBGR 分析与快速结构检查 | 应用程序逻辑的默认选项 |
| 3. 核心不变量 | `@verify(formal)` | 经由能力路由的 `requires`/`ensures` 与精化类型 SMT 证明 | 领域不变量、解析器、状态机 |
| 4. 关键保障 | `@verify(thorough)` / `reliable` / `certified` | 多求解器组合竞速、跨求解器一致校验以及内核重检证书 | 密码学原语、分配器、安全内核 |

## 双层架构 {#two-layer-architecture}

Verum 中的验证意图会经过**两个截然不同的层级**。
理解这两层，决定着你写出的标注究竟是“碰巧能通过编译”，还是能将证明义务准确路由到你期望的目标。

### 第一层——编译期梯度（`VerificationLevel`） {#layer-1-compile-time-gradient-verificationlevel}

这是一个粗粒度的三路开关 `Runtime | Static | Proof`，用于驱动*流水线*决策：
是否调用 SMT 层、是否发射运行时断言检查、是否生成证明证书。
该类型定义在 `verum_verification::level` 中。

### 第二层——运行策略（`VerifyStrategy`） {#layer-2-operational-strategy-verifystrategy}

这是一个面向单个义务的十三策略枚举
`Runtime | Static | Fast | ComplexityTyped | Formal | Proof | Thorough | Reliable | Certified | CoherentStatic | CoherentRuntime | Coherent | Synthesize`，
用于驱动*求解器与验证*决策：选择哪个后端、超时多激进、是否并发竞速多个求解器组合、
是否要求交叉验证、是否强制执行操作一致性，或是否将目标视为程序合成问题。该类型定义在
`verum_smt::verify_strategy` 中；策略感知切换器辅助函数位于
`verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy`。

你编写的每一个 `@verify(strategy)` 属性都会被投影到*这两个*层级上——
粗粒度梯度控制流水线，细粒度策略控制求解器。

## 十三种策略 {#the-thirteen-strategies}

语法产生式 `verify_strategy`（参见
[语法参考 — 函数](../reference/grammar-ebnf.md#2-5-functions)）
接受十三个规范关键字，涵盖九种核心策略、三种*一致性（coherence）*策略和一种
*复杂度类型化（complexity-typed）*策略。每一种都具有**截然不同**的运行行为
（不会通过别名将 `proof` 折叠到 `formal`，也不会将 `reliable` 折叠到 `thorough`）：

| 策略 | ν-序数 | 梯度 | 执行内容 | 适用场景 |
|---------------------|:--------------:|----------|--------------|-------------|
| `runtime`           | 0              | Runtime  | 仅做运行时断言检查；不调用 SMT | 原型开发、开发构建 |
| `static`            | 1              | Static   | 静态类型级验证；快速路径上不调用求解器 | 默认快速路径 |
| `fast`              | 2              | Proof    | 能力路由器，0.3× 超时；unknown 不阻塞构建 | 迭代开发 |
| `complexity_typed`  | 3              | Proof    | 有界算术验证（V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0）；多项式时间；CI 预算 ≤ 30 s | 密码学协议、实时系统、嵌入式 |
| `formal`            | ω              | Proof    | 完整 SMT 验证，由能力路由器选择后端 | 推荐的生产默认选项 |
| `proof`             | ω + 1          | Proof    | 用户提供的策略（tactic）块；内核重新检查。强于 SMT 且支持归纳法。 | 定理、基础引理 |
| `thorough`          | ω · 2          | Proof    | 2× 超时的组合竞速（portfolio race）——最先成功者胜出；强制要求 `decreases` / `invariant` / `frame` | 高难度义务 |
| `reliable`          | ω · 2 + 1      | Proof    | `thorough` + 两个求解器适配器必须均返回 UNSAT；任何分歧 → UNKNOWN | 关键代码、安全审计 |
| `certified`         | ω · 2 + 2      | Proof    | `reliable` + 交叉验证与内核构造检查（原生证书使用 `.vproof` / `verum-native/1`） | 安全关键代码、交叉验证审计 |
| `coherent_static`   | ω · 2 + 3      | Proof    | α 证书 + 符号 ε 断言；复杂度为 `\|P\|·\|φ\|` 的多项式级；CI ≤ 60 s | 弱一致性；生产回退方案 |
| `coherent_runtime`  | ω · 2 + 4      | Proof    | α 证书 + 运行时 ε 监控器；轨迹有界；CI ≤ 5 min | 混合一致性；运行时监控 |
| `coherent`          | ω · 2 + 5      | Proof    | 经由 108.T 桥的 α/ε 双向检查；单指数级；CI ≤ 30 min | 需要完整操作一致性的安全关键代码 |
| `synthesize`        | ≤ ω · 3 + 1    | Proof    | 将目标视为合成问题；能力路由器调度至支持合成的适配器（基于 SyGuS） | 程序合成、空洞填充、不变量生成 |

**严格单调性。** ν-序数经过固定设计，使该阶梯保持严格单调：

```text
ν-rank:   0 < 1 < 2 < 3 < ω < ω+1 < ω·2 < ω·2+1 < ω·2+2 < ω·2+3 < ω·2+4 < ω·2+5 < ω·3+1
strategy: runtime < static < fast < complexity_typed < formal < proof < thorough <
          reliable < certified < coherent_static < coherent_runtime < coherent < synthesize
```

**一致性三元组。** `coherent_*` 家族实现了定理
18.T1（操作一致性）：对于带有性质 `φ` 的程序 `P`，
严格的 `coherent` 策略会同时验证静态 α 证书**以及**针对对偶 `T_108(φ)` 的运行时 ε 监控器，
当且仅当任一侧失败或两者不一致时拒绝判定结果。
多项式级与轨迹有界变体提供了实用的回退方案。标准库载体类型与完整语义参见
[操作一致性](./coherence.md)。

**`complexity_typed` 策略。** 将目标路由至有界算术层
（依据 `core.math.frameworks.bounded_arithmetic` 中的 V_0 / V_1 / S^1_2 / V_NP / V_PH / IΔ_0）。
依据系统所处的复杂度类，验证为*多项式时间*，且 weak-AFN-T 结论（定理 137.T）保证
在该弱层内部无法实现任何 L_Abs——有界算术验证严格弱于全算术验证，
但具有可控的性能预算。

Diakrisis ν-不变量存在于可数序数层级；
Verum 的 `verum_smt::verify_strategy::NuOrdinal` 枚举精确编码了这十三个层级，
使 CI 检查能够断言每个策略具有互异的序阶。
关于定理级坐标使用的完整康托范式（Cantor-normal-form）编码，请参阅
[MSFS 坐标页面](msfs-coord.md#2-the-ordinal-type)。

**`synthesize` 的正交性。** `synthesize` 与线性阶梯呈*模态正交*：
它返回一个 `(GoalShape, WitnessShape)` 偶对而非 Bool 判定结果，
因此它的 ν 是一个**上界**，而不是固定值。
一次成功的合成会坍缩到见证策略的 ν（依据 MSFS 定理 4.4）。

`proof` 是在未传入 `--mode` 时 `verum verify` 所选择的策略；
不带参数的 `@verify` 默认为 `formal`（完整 SMT 消解）。

### 调度发生的位置 {#where-the-dispatch-lives}

当编译器在函数上看到 `@verify(thorough)` 时，调用链为：

1. `verum_verification::level::VerificationLevel::from_annotation("thorough") → Proof`
2. `verum_smt::verify_strategy::VerifyStrategy::from_attribute_value("thorough") → Thorough`
3. `verum_smt::backend_switcher::SmtBackendSwitcher::solve_with_strategy(&obligations, &Thorough)`
   （当提供结构化 `ast_assertions` 时由
   `verum_verification::ladder_dispatch::dispatch_via_smt_solver` 调用；
   生产编译器验证阶段目前尚未直接构造 `SmtBackendSwitcher`）
   会临时切换至 `BackendChoice::Portfolio`，并行运行所有具备能力的后端，
   采用最先返回的结果，然后恢复调用方的后端设置。

`certified` 还会将组合执行与
`verum_smt::portfolio_executor::solve_cross_validate` 配对使用，
后者会运行两种正交的验证技术，若二者结果不一致则报出硬错误——
从而捕获求解器或编码不匹配问题，而不会将其混入已接纳的定理中。

### 项目级映射 {#project-level-mapping}

关于对应的项目级配置以及按模块覆盖设置，请参阅下方的 `[verify]` / `[verify.modules."..."]` 模式。

## 请求特定策略 {#requesting-a-strategy}

```verum
@verify(runtime)    fn prototype()  { ... }
@verify(formal)     fn standard()   { ... }
@verify(proof)      fn critical()   { ... }
@verify(thorough)   fn invariant()  { ... }
@verify(certified)  fn audited()    { ... }
```

对应的 CLI 调用方式（包含 `compare`、`cubical` 和 `dependent` CLI 驱动模式）：

```bash
verum verify --mode runtime      # 仅运行时断言
verum verify --mode proof        # 完整 SMT（默认）
verum verify --mode thorough     # 组合竞速 + 强制终止性/不变量检查
verum verify --mode certified    # 交叉验证 + 内核复核证书
verum verify --mode compare      # 运行时与证明并排对比
verum verify --mode cubical      # 聚焦立方策略（cubical-tactic）的证明
verum verify --mode dependent    # 聚焦依赖类型的证明
```

在项目级别，可在 `verum.toml` 的 `[verify]` 节中设置默认值
（注意：按模块覆盖的 `[verify.modules."..."]` 键会被清单模式作为前瞻性配置项解析，但尚未接入验证调度）：

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 10000
enable_telemetry  = true        # 写入 .verum/state/smt-stats.json
persist_stats     = true

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

策略专属的超时倍率同样适用：`fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。

## 每种策略的实际行为 {#what-each-strategy-actually-does}

### `runtime` {#runtime}

精化约束会转换为 `assert` 调用。`ensures` 子句会转换为返回后检查。
失败会触发当前任务 panic。适用于快速迭代。

### `static` {#static}

- **数据流分析**：根据控制流收窄类型。`if x > 0 { ... }` 会在分支内部加强 `x` 的约束。
- **CBGR（基于能力与代际的引用）**：代际检查消除、逃逸分析、引用层级提升（详见
  **[CBGR 内部机制](/zh/docs/architecture/cbgr-internals#compile-time-analysis-suite)**）。
- **精化类型检查**：通过子类型规则检查谓词；快速路径上不调用求解器。

### `formal` {#formal}

当精化类型或契约无法通过语法消解时，编译器会将其翻译为 SMT-LIB，
并通过**能力路由器**分发（参见 **[SMT 路由](/zh/docs/verification/smt-routing)**）。
路由器会根据义务涉及的理论组合挑选合适的适配器。

结果会以 SMT-LIB 指纹为键进行缓存——在函数或其依赖发生变化之前，证明始终保持有效。
编译时间与*新增*义务的数量呈线性关系。

### `proof` {#proof}

使用由用户显式提供的 `proof { … }` / `proof by …` 策略块并交由证明内核校验，支持超越纯自动化 SMT 消解的归纳法与结构化证明步骤。

### `fast` {#fast}

与 `formal` 类似，但求解器超时时间缩减为基础值的 30%，并跳过非平凡策略（组合竞速、证明提取）。
需要超过几百毫秒的目标会返回为 "unknown"，而不会阻塞构建。

### `thorough` {#thorough}

并行竞速所有可用策略——直接 SMT、带量词提示的 SMT、证明搜索、同余闭包——并采纳最先成功的结果，同时强制要求 `decreases`、`invariant` 与 `frame` 规约。超时时间为基础值的 2×。

### `reliable` {#reliable}

运行 `thorough` 并要求独立的求解器适配器均就 `unsat` 达成一致。后端之间的任何分歧都会记为 `unknown`，而不会静默采纳其中一侧的结果。

### `certified` {#certified}

运行 `reliable`，并通过正交验证技术（`solve_cross_validate`）执行交叉验证以及内核构造检查。
两条流水线之间出现任何分歧都会导致硬构建错误。
闭合的原生证明项通过 `verum check-proof`（`.vproof`）与可移植的 `verum-native/1` 检查器进行校验。
请注意，`verum export` 支持 `typed-ir` 和 `owl2-fs`，并在写出任何输出前以退出码 `106` 拒绝外部证明助手格式（Lean、Coq、Agda、Dedukti、Metamath）——参见[证明导出](./proof-export.md)。

### `synthesize` {#synthesize}

将目标视为*合成问题*：给定一份规约，生成满足该规约的项（函数体、见证或策略）。
适用于填充证明义务，或依据契约生成代码桩。

## 证明义务 {#proof-obligations}

当编译器无法在语法层面消解某项义务时，会生成如下形式的义务：

```
obligation binary_search/postcond at src/search.vr:25:5
  context:
    xs: List<Int>
    key: Int
    result: Maybe<Int>
  goal:
    result is Some(i) => xs[i] == key
```

该义务随后通过能力路由器分发，并根据所选策略送往单一适配器、组合竞速执行器或策略求值器。

## 遥测与统计 {#telemetry-and-stats}

遥测功能默认开启，可通过 `[verify] enable_telemetry` 关闭。在一次触发过任何验证的构建之后：

```bash
$ verum smt-stats
  Strategy                      Goals   Median (ms)   p95     Hit rate
  formal                        14221   34           210     92.4 %
  thorough                         68  2840         9210      —
  certified                         4  7500        16400     100 %
```

```bash
$ verum smt-stats --json        # 机器可读输出
$ verum smt-stats --reset       # 打印后清空统计
```

当 `[verify] persist_stats = true`（默认值）时，统计数据会持久化保存在 `.verum/state/smt-stats.json` 中。

## 框架公理——让可信边界显式可见 {#framework-axioms-making-trusted-boundaries-visible}

并非每条定理都能——或者应该——从第一性原理重新证明。
有些结论源自数学的其他领域：Lurie 的高阶意象理论、Schreiber 的微分凝聚（Differential Cohesion）、
Connes 的重构定理、Petz 对单调量子度量的分类、Arnold–Mather 突变范式、
Baez–Dolan 三重范畴一致性等等。Verum 允许你将这些结论*假定*为公理，
同时保持边界绝对显式。

### 声明框架公理 {#declaring-a-framework-axiom}

```verum
@framework(lurie_htt, "HTT 6.2.2.7")
axiom sheafification_is_topos(c: Int) -> Bool
    ensures c >= 0;

@framework(connes_reconstruction, "Connes 2008 axiom (vii)")
axiom first_order_condition(m: Int) -> Bool
    ensures m >= 0;
```

`@framework(identifier, "citation-string")` 是一个带类型的属性。
`identifier` 是简短的机器可读框架名称（按约定与 `core/math/frameworks/<name>.vr` 下的文件对应）；
`citation` 是自由格式、人类可读的引用说明，指向所假定的具体结论。

### 枚举可信边界 {#enumerating-the-trusted-boundary}

在接收一个证明语料库之前，每位外部审阅者都希望看到它所依赖的精确可信结论集合。Verum 可按需输出该集合：

```bash
$ verum audit --framework-axioms

Framework-axiom trusted boundary
────────────────────────────────────────
  Parsed 42 .vr file(s), skipped 0 unparseable file(s).
  Found 12 marker(s) across 4 framework(s):

  ▸ connes_reconstruction (1 marker)
    · axiom first_order_condition  —  Connes 2008 axiom (vii)  (src/physics.vr)
  ▸ lurie_htt (5 markers)
    · axiom sheafification_is_topos  —  HTT 6.2.2.7      (src/category.vr)
    · axiom presentable_localization —  HTT 5.5.4.15     (src/category.vr)
    …
  ▸ petz_classification (2 markers)
    …
  ▸ schreiber_dcct (4 markers)
    …
```

格式错误的 `@framework(...)` 属性（参数形态不对）会使该命令以非零状态码退出，
从而使 CI 可以针对“无隐藏公理”设卡门禁。

### 分层定理标签 {#stratified-theorem-tags}

对于需要区分严格、框架条件性与分层定理的语料库
（Unitary Holonomic Monism 形式化语料库即为其典范），
约定是在 `@framework` 所在行标明每条公理的理由，并使用
`verum audit --framework-axioms` 的输出作为规范审计追踪——
每条定理的可信基只需一次简单的文件 grep 即可查明。

## 可信内核——`verum_kernel` {#the-trusted-kernel-verumkernel}

上述所有证明基础设施（`verum_types` 中的繁饰、`verum_verification` 中的策略、
`verum_smt` 中的 SMT 调度、立方 NbE、框架公理注册表）都会在一个**显式类型演算**中生成证明项。
一个独立的 crate——`verum_kernel`，严格控制在单名审阅者 / 单次会话即可完成审计的规模预算之内——
是**唯一的可信检查器**。如果内核接受某个项，该定理即被视为已证明；
如果内核拒绝某个项，任何下游 Pass 都无法挽救它。

内核暴露三个入口点：

| 入口点 | 职责 |
|---------------------|------|
| `infer`             | 给定一个 `CoreTerm` 和公理注册表，返回该项的推导类型或一个带类型的 `KernelError`。 |
| `verify_full`       | 给定一个 `CoreTerm` 和一个*期望*类型，确认 `infer` 的结果与期望类型一致。 |
| `replay_smt_cert`   | 校验 `SmtCertificate` 信封（模式版本、已知后端、非空轨迹、规则标签、义务哈希），随后返回 `Err(KernelError.UnsupportedSmtCertificate)`，因为不透明的求解器轨迹在内核中不会被独立重构或信任。（`replay_smt_cert_with_obligation` 在调用 `replay_smt_cert` 之前还会额外校验期望的义务哈希。） |

每个入口点都将类型上下文和公理注册表作为只读输入。

两条边界性质直接由此得出：

1. **SMT 证书不被内核信任。** 由于 `replay_smt_cert` 在完成信封校验后无条件以 `Err(KernelError.UnsupportedSmtCertificate)` 拒绝不透明的求解器轨迹，SMT 结果无法被静默转换为经内核检查的证明项。仅由 SMT 消解的义务（`fast`、`formal`、`thorough`、`reliable` 以及基于 SMT 的 `certified` 检查）仍须信任 SMT 求解器与翻译流水线；独立的内核准入需要经由 `infer` 和 `verify_full` 检查的闭合原生证明项（`.vproof` / `verum-native/1`）。

2. **策略（tactic）位于 TCB 之外。** 每条构造 `CoreTerm` 的策略都会将该项提交给内核进行类型检查。存在缺陷的策略可能会拒绝构造项，或构造出非良类型的项，但它绝无可能说服 `verum_kernel` 接受一个非良类型的推导。

因此，对于原生证明项验证，显式可信计算基为：

- 宿主编译器及其链接依赖（不可避免），
- `verum_kernel::{check, infer, verify_full}` 检查循环及其子例程（`substitute`、`structural_eq`、宇宙规则），以及
- 通过 `AxiomRegistry::register` 注册的公理（每条都携带其 `FrameworkId` 归属）。

对于由 SMT 而非原生 `CoreTerm` 消解的义务，SMT 求解器后端与 `verum_smt::translate` 翻译遍均属于这些义务的信任边界。完整的信任边界核算参见[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)。

## 沿阶梯向上迁移 {#moving-up-the-ladder}

不存在一刀切的切换日——各个函数可以独立升级：

1. 先在 `@verify(runtime)` 下编写代码。
2. 标注不变量；编译器会报告它在 `@verify(static)` 下证明了什么。
3. 为你关心的不变量补全 `ensures` / 精化类型，并添加 `@verify(formal)`。
4. 对于较难证明的不变量，升级至 `@verify(thorough)` 或 `@verify(reliable)`。
5. 对于最关键的 0.01% 代码，使用 `@verify(certified)` 执行交叉验证检查，使用 `verum check-proof` 重新校验闭合原生证明项，并使用 `verum audit` 审计前提假设。

## `core.verify` 标准库接口 {#the-core-verify-stdlib-surface}

需要在自身内部推演验证姿态的库代码，可以使用暴露在 `core.verify` 下的
用户侧镜像类型（对应内部策略类型）：

| 模块 | 接口 |
|-----------------------------|-------------------------------------------------------------------------------------------|
| `core.verify.level`         | [`VerificationLevel` 策略](../stdlib/verify.md#verification-levels) + `parse_level` / `to_annotation` / `requires_smt` / `allows_runtime_fallback` |
| `core.verify.attempt`       | `ProofAttempt { Proven \| Failed(Text) \| Unattempted }` + `VerificationOutcome { ElideCheck \| EmitRuntimeCheck \| FallbackWithWarning(Text) \| HardFail(Text) }` + `evaluate_attempt` 策略分发 |
| `core.verify.certificate`   | `CertificateSummary`（`verum_kernel::SmtCertificate` 信封字段的只读视图）+ `validate_schema` + `get_metadata` |
| `core.verify.coherence`     | `CoherenceCert` 协议、`CoherenceVerdict { Decidable \| SemiDecidable \| Undecidable }`、`RoundTripWitness`、`IdentityCoherenceCert` 与 `verify_alpha_epsilon_correspondence`（参见[操作一致性](./coherence.md)） |

`core.verify` 下的元理论验证模块（`kernel_soundness`、`kernel_v0`、`kernel_self_soundness`、`codegen_soundness`、`separation_soundness`）通过限定路径挂载，而非在 `core.verify.*` 伞形命名空间中重导出。

希望获得与编译器所强制相同的“证明或回退”语义的调用方，可调用
`evaluate_attempt(level, attempt) -> outcome`。结果映射表如下：

| 层级 | `Proven` | `Failed(r)` | `Unattempted` |
|---------|-------------|----------------------------|------------------------------|
| Runtime | `EmitRuntimeCheck` | `EmitRuntimeCheck`  | `EmitRuntimeCheck`           |
| Static  | `ElideCheck`       | `FallbackWithWarning(r)` | `FallbackWithWarning(…)` |
| 所有其他策略（包括 `Fast` 与一致性模式） | `ElideCheck` | `HardFail(r)` | `HardFail(…)` |

源码 API 与编译器对每种策略都采用此策略。
仅当层级为 `Runtime` 或 `Static` 时，`allows_runtime_fallback` 才为 true；
仅凭序数等级本身并不决定是否允许回退。`Failed(r)` 会保留失败原因，
而 `Unattempted` 会生成缺失尝试诊断。
调用 `evaluate_attempt` 仅将传入的结果映射为处理结果；
它不会运行求解器，也不会建立证明。

真实证书的构造仍保留在内核侧；`CertificateSummary` 是只读检视视图，
因此用户代码无法伪造轨迹字节。信封携带一个 `schema_version` 字段和一个自由格式的
`metadata` 键值列表以提供诊断上下文；`validate_schema` 会拒绝任何版本高于内核当前
`CERTIFICATE_SCHEMA_VERSION` 的证书。

## 另请参阅 {#see-also}

- **[精化反射](/zh/docs/verification/refinement-reflection)**
  ——让反射谓词对求解器可用。
- **[SMT 路由](/zh/docs/verification/smt-routing)**——能力路由器如何在可用 SMT 后端之间进行选择。
- **[契约](/zh/docs/verification/contracts)**——`requires`、`ensures`、`invariant`。
- **[证明](/zh/docs/verification/proofs)**——策略（tactic）DSL。
- **[立方与 HoTT](/zh/docs/verification/cubical-hott)**——高阶等式推理。
- **[参考 → verum.toml](/zh/docs/reference/verum-toml#verify-formal-verification)**
  ——完整的 `[verify]` 模式。
- **[架构 → 验证流水线](/zh/docs/architecture/verification-pipeline)**
  ——求解器侧内部实现。
- **[架构 → 可信内核](/zh/docs/architecture/verification-pipeline#trusted-kernel)**
  ——具名检查路径与可移植检查路径、各自的信任边界以及当前的覆盖限制。
