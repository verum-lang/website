---
sidebar_position: 3
title: SMT 路由
description: "Verum 文档：SMT 路由。"
locale: "zh"
canonicalId: "verification/smt-routing"
canonicalSha256: "287184286f30d7a5"
slug: "/zh/docs/verification/smt-routing"
---

# SMT 路由 {#smt-routing}

Verum 的验证层通过**能力路由器（capability router）**分发每一项验证义务，该路由器按理论对义务进行分类并选择恰当的后端。本页记录其路由策略。

:::note{title="实现细节与语言契约"}
语言本身**不对任何特定验证后端做出承诺**。当前发行版在路由器背后捆绑了多个 SMT 后端，因为这一组合覆盖了 Verum 验证层所需的各种理论。下文提及任何具体后端配置文件时，请仅将其视为对当前实现的说明——真正具有支撑作用的是路由器的契约。未来版本可能会用 Verum 原生验证器完全替换底层求解器；但本页之上的语言契约不会改变。
:::

## 为什么需要多个后端 {#why-more-than-one-backend}

没有任何单一判定过程能在所有理论中都表现最佳。经验表明，理论会自然聚集成若干能力配置文件（capability profiles），路由器会在分发前先将验证义务归类到其中之一：

| 理论 | 能力配置文件 |
|-------------------------------------------|--------------------|
| 线性整数算术（LIA） | `arith-core` |
| 位向量（Bitvectors） | `bv` |
| 数组（Arrays） | `array` |
| 量词（通用、MBQI 风格） | `quantifier-mbqi` |
| 字符串（Strings） | `strings` |
| 非线性实数算术（NLRA） | `nlra` |
| 有限模型查找（Finite model finding） | `fmf` |
| 综合（SyGuS） | `synthesis` |
| 溯因推理（Abductive reasoning） | `abduction` |
| 优化（MaxSMT） | `optimisation` |
| 插值（Interpolation） | `interpolation` |

Verum 的**能力路由器**根据每项义务所使用的理论对其进行分类，并将其分发给配置文件能够覆盖这些理论的后端。

## 如何请求路由 {#how-you-request-routing}

你不需要直接选择后端。能力路由器会根据义务的理论组合自动挑选后端；你只需要选择*策略*（即投入多少验证算力）。触及 SMT 层的策略包括：

### `@verify(formal)` —— 通过路由器使用单一后端（默认） {#verify-formal-single-backend-via-the-router-default}

路由器会检查每一项义务。混合经典理论（LIA + 位向量 + 数组）的义务走 `arith-core` 路径；涉及字符串、非线性算术或有限模型查找的义务走 `strings`/`nlra`/`fmf` 路径。混合义务则路由到覆盖所有相关理论的配置文件。

### `@verify(fast)` —— 单一后端，紧凑超时 {#verify-fast-single-backend-tight-timeout}

路由决策相同，但后端仅获得基础超时的 30%，并且跳过开销较大的技术（组合并行、证明提取）。未能快速求解的义务会返回 `unknown`，并回退到运行时检查。

### `@verify(thorough)` / `@verify(reliable)` —— 组合并行（portfolio） {#verify-thorough-verify-reliable-portfolio}

每项义务会同时分发给**多个后端**以及基于策略的证明搜索，全部并行执行。最先返回 `unsat` 者胜出：

- 两者皆 `unsat`：接受。
- 两者皆 `sat` 且给出匹配反例：拒绝并报告反例。
- 一方返回 `unsat`、另一方返回 `sat`：**后端分歧（backend disagreement）**——该目标会被标记并需要人工审查（极少发生）。
- 超时：按 `[verify]` 策略配置处理。

超时倍率为基础值的 2×。推荐用于安全关键代码。

### `@verify(certified)` —— 组合并行加正交交叉验证 {#verify-certified-portfolio-plus-orthogonal-cross-validation}

运行 `thorough`，并额外使用一种正交技术对生成的证明进行复核。出现分歧将导致硬性构建错误。所得证明项会作为可导出证书（Coq / Lean / Dedukti / Metamath）嵌入 VBC（Verum 字节码）归档中。超时倍率为 3×。

### `@verify(synthesize)` —— 综合 {#verify-synthesize-synthesis}

将验证义务视为*综合问题*——给定规约，验证器应当生成一个满足规约的项，而不是检查已有的项。路由器会将其分发给配置文件覆盖综合接口的后端。该义务必须至少携带一个 `synth-fun` 声明（通过 `@synth_fun` 或显式构造 `SyGuSProblem`）；缺少目标函数签名的综合请求会被清晰报错拒绝，而不会静默转入可满足性求解。用于不变式生成、空洞填充与策略编写。超时倍率为 5×。

## 分类机制 {#classification}

能力路由器通过遍历义务的 AST 来进行分类：

1. 遍历义务的 AST。
2. 为每个节点标注其所属理论：
   - 算术（LIA / NIA）
   - 位向量
   - 数组
   - 字符串
   - 序列
   - 代数数据类型
   - 量词
3. 计算理论并集。
4. 在能力表中查找 `(theory-set, preference) → backend profile`。

最终路由决策的统计信息可通过 `--report smt` 输出：

```
profile                obligations   avg-ms   p95-ms   cache-hit
arith-core                   3,281      12       48     88.2%
strings + nlra                  502     34      120     76.1%
portfolio                        47     56      210     50.0%
```

## 回退机制 {#fallback}

Verum 并不把次选后端视为“退而求其次”，而是视其为**互补的判定过程组合**。不同后端各有擅长：当一个后端在某项义务上返回 `unknown` 时，另一个后端往往有相当大的概率能够判定它（在标准库验证套件上实测如此），反之亦然。回退是自动且透明的——用户从不需要手动指定后端。

### 两级路由 {#two-levels-of-routing}

**第 1 级 —— 顶层能力路由器。** 预先检查义务的理论组合，挑选*首选*后端配置文件。这正是 `@verify(formal)` 所使用的层级：按理论分类为每项义务选定一个后端（见上表）。

**第 2 级 —— 证明路径消解回退。** 在定理证明流水线内部触发（`proof by auto`、`proof by smt`、策略级 SMT 分发）。流水线首先把目标提交给主后端。遇到 `Unknown` 时，回退机制会将*同一项义务*重新提交给采用不同判定过程的互补后端。结果如下：

- 任意后端返回 `Unsat` → 目标有效；证明项记录是哪一个后端完成了判定。
- `Sat` → 发现反例，拒绝。
- 全部返回 `Unknown` → `SmtTimeout`，回落到下一条策略或报告为未证明。

证书消费方（`verum audit --framework-axioms`、LCF 回放、Coq/Lean 导出）都能在每个 `SmtProof` 项上看到后端标签，从而清楚自己依赖了哪一个判定过程的可靠性。

### 回退触发条件 {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

可通过 `verum.toml` 进行配置：

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## 缓存 {#caching}

每一项义务都有一个 SMT-LIB 指纹。证明结果（忽略溯源信息）会跨构建缓存。该缓存具备以下特性：

- 按项目隔离（`target/smt-cache/`）；
- 若义务的 SMT-LIB 文本完全相同，则跨后端升级依然有效；
- 当后端版本变更可能影响语义时（如修复理论缺陷、引入新判定过程），缓存会失效。

查看与管理缓存：

```bash
$ verum smt-stats
$ verum smt-stats --reset      # 强制全面重新验证
```

## 遥测 {#telemetry}

当设置 `VERUM_SMT_TELEMETRY=1` 时，编译器会将每次路由决策记录到 `.verum/telemetry/routing.jsonl`：

```json
{"obligation": "binary_search/invariant#3", "theories": ["lia"], "routed": "arith-core", "ms": 8}
{"obligation": "parse/postcond#1", "theories": ["lia","string"], "routed": "strings", "ms": 72}
```

该信息用于 Verum 团队调优路由器；在作为反馈提交时会进行匿名化处理。

## 编写对求解器友好的义务 {#writing-solver-friendly-obligations}

- **尽量避免无界量词**。`forall i: Int. P(i)` 应是最后手段；`forall i in 0..n. P(i)` 通常已经足够。
- **将非线性运算保持在局部**。`a * b * c` 没有问题；`(a * b * c) / (d * e * f)` 很容易导致求解缓慢。
- **优先使用具名谓词**（通过反射）而非内联展开的公式——验证器可以复用其中的证明片段。

## 局限性 {#limitations}

- 后端升级会针对完整的 VCS 一致性测试套件进行测试，但不同版本的后端行为并不保证逐比特可复现。
- 路由器是针对基准测试集调优的；非典型负载可能会出现次优路由。请升级策略（`@verify(thorough)`），而不要试图强行指定某个后端——只要时间充足，路由器总能做出正确选择。

## 路由器、内核与 TCB {#the-router-the-kernel-and-the-tcb}

能力路由器只决定分发给*哪个*后端；它并不决定*是否信任*该结果。每一次 SMT 成功都会产生一个 `SmtCertificate`——由证明提取层规范化后的后端无关证明轨迹。内核中的 `replay_smt_cert` 会从该证书重建一个 `CoreTerm` 见证项，且这一重建过程完全运行在可信内核内部。

正因如此，路由器分发到的每一个后端都位于 Verum 可信计算基（TCB）**之外**。即使被路由的后端存在缺陷而给出了虚假的 `unsat`，它也无法通过内核的证明回放，因而绝不会接纳错误定理。完整的结构性保证请参阅**[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**。

## `SolverChoice` 决策接口 {#the-solverchoice-decision-surface}

路由器的裁决是一个带类型的 `SolverChoice` 值。其变体覆盖所有分发结果：

| 变体 | 路由器何时选择它 |
|---------|--------------------------|
| `Primary { confidence, reason }` | 义务匹配某单一主后端即可高效处理的配置文件（例如 LIA、位向量、数组、MaxSMT、插值） |
| `Complementary { confidence, reason }` | 字符串、FMF、综合、溯因推理、带量词的非线性算术——更适合互补后端的配置文件 |
| `Portfolio { timeout_ms, tie_breaker }` | 并行启动两个后端，先返回 `unsat` 者胜出；`tie_breaker` 用于对同时返回的结果排序 |
| `CrossValidate { strictness, ... }` | `@verify(reliable)` 与 `@verify(certified)` —— 两个后端必须独立达成一致，`strictness` 控制严格程度 |

`confidence` 字段是一个位于 `[0.0, 1.0]` 区间的标量，会在 `verum smt-stats --explain` 中显示，方便用户了解路由器做出该决策的原因。`reason` 则是自由格式的自然语言解释，会写入审计纪要（audit chronicle）。

`TieBreaker` 与 `CrossValidationStrictness` 会在 `--explain` 输出中枚举；审计门控 `verum smt-stats --routing-protocol` 会按 `SolverChoice` 变体统计分发次数。

## 通用池之外的专用后端 {#specialised-backends-beyond-the-general-purpose-pool}

另外还注册了三个专用后端：

| 后端 | 用途 |
|---------|---------|
| `dependent_backend` | 通用 SMT 层无法直接消解的 Π/Σ 义务 |
| `exhaustiveness_backend` | 模式匹配穷尽性证明 |
| `refinement_backend` | 精化类型子类型（subsumption）检查 |

路由器会将每项义务归类到能够判定它的*最窄*后端；只有当专用后端拒绝时，才会回退到更宽泛的通用后端。这使快速的专用路径保持高效，而较慢的通用路径仅在必要时才被触发。

## 领域专用分发器 {#domain-specific-dispatchers}

除通用后端外，Verum 还提供专注的*分发器（dispatchers）*——对应每一个拥有验证级判定过程的 Verum 语言概念。每个分发器都复用现有的能力路由器基础设施（不引入新的 FFI 接口），并产生结构化结果，供验证器映射到相应诊断级别。

| 分发器 | 用途 |
|---|---|
| `count_o_dispatch` | 当外围精化类型带有基数上界时，将 OWL 2 的 `count_o_unbounded` 路由至有限模型查找。参见 [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity)。 |
| `count_o_recognizer` | 由 `RefinementVerifier::verify_refinement` 调用的 AST 遍历预遍。检测规范的合取式 `count_o_unbounded` 形态，构建 `CountOQuery`，并通过上述分发器路由——使扩展框架成为真正起支撑作用的组件而非孤立模块。 |

`count_o_dispatch` 示例直观展示了这一模式：

1. Verum 侧精化检查在类似 `{x : Int | x ≤ K ∧ x = count_o(_, P)}` 的上下文中遇到 `count_o_unbounded(None, P)`。
2. 分发器构造一个 `CountOQuery`（SMT-LIB 格式的谓词体、个体 sort 名称、基数上界）。
3. 能力路由器标志指示“需要有限模型查找”，从而将查询路由至配置文件覆盖 FMF 的后端。
4. 分发器发出一个作用于未解释 sort（基数 ≤ K）的 `FmfQuery`，调用 FMF 后端，并从找到的模型中提取计数。
5. 四变体的 `CountOResult`（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`）按诊断级别映射为升级为错误 / 静默回退 / 软失败。

在桩模式（stub mode，未链接 FMF 后端）下，分发器返回 `Unsupported`，调用方的 V1 `Maybe.None` 回退路径随即运行——从而在不强依赖特定外部求解器的前提下保持构建通路畅通。

## 另请参阅 {#see-also}

- **[渐进式验证](/zh/docs/verification/gradual-verification)**
  —— 13 种策略接口与双层分发架构。
- **[精化反射](/zh/docs/verification/refinement-reflection)**
  —— 反射谓词如何在不扩大 TCB 的前提下扩展验证器词汇表。
- **[框架公理](/zh/docs/verification/framework-axioms)** ——
  针对任何 SMT 后端都无法消解的结果所做的显式公设（Lurie HTT、Connes、Petz 等）。
- **[架构 → SMT 集成](/zh/docs/architecture/smt-integration)**
  —— 编译器内部对验证义务的处理方式。
- **[架构 → 可信内核](/zh/docs/architecture/trusted-kernel)**
  —— `SmtCertificate` 回放如何将每一个 SMT 后端都隔离在 TCB 之外。
