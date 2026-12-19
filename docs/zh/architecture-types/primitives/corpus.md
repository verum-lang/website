---
sidebar_position: 10
title: "Corpus — 跨 cog 原语"
description: "ATS-V 的语料库（corpus）侧：CorpusInvariant 变体、@arch_corpus / @framework 声明、传递同级遍历器（AP-019 / AP-024）、bridge_corpus + bridge_tier 框架引文。位于单 cog Shape 之上一层的架构原语。"
slug: "/zh/docs/architecture-types/primitives/corpus"
locale: "zh"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "b31e69b2e5a6a3b0"
---

# Corpus — 跨 cog 原语 {#corpus-cross-cog-primitives}

八个单 cog 原语（[Capability](./capability.md)、[Boundary](./boundary.md)、[Composition](./composition.md)、[Lifecycle](./lifecycle.md)、[Foundation](./foundation.md)、[Tier](./tier.md)、[Stratum](./stratum.md)、[Shape](./shape.md)）描述的是*单个 cog 的*架构意图。然而，有些架构缺陷并非单 cog 层面所能察觉：它们仅在两个或更多 cog 组合时才会显现。**语料库原语（corpus primitives）**正是用于执行这些跨 cog 检查的机制。

本页补全了原语目录。单 cog 原语回答的是“*这个* cog 长什么样？”，而语料库原语回答的是“*整个 cog 图*组合在一起时是什么样？”

## 1. 为何需要单独的原语 {#1-why-a-separate-primitive}

单 cog 的 `@arch_module(...)` 检查会在该 cog 自身编译期间触发——检查能力规范、生命周期完整性以及单 cog 缺陷的 40 模式目录。但单个 cog 靠自身无法得知以下信息：

- 其 `composes_with` 链是否形成了环路。
- 其所声明的基础理论是否与它传递到达的每一个 cog *保持一致*。
- 它所 `requires` 的权限是否可由语料库中其他位置的某个 cog *提供*。
- 三跳之外的某个 cog 是否将生命周期退化到了低于本 cog 所声称的秩。

上述每一项都是整个组合图的涌现属性（emergent property）。ATS-V 通过一个独立的注解 `@arch_corpus(...)` 来处理它们，该注解附着在顶层二进制文件或库的 cog 根 `mod.vr` 上。Verum 侧的表面接口位于 [`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr)；可信内核侧的实现位于 [`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs)。

## 2. 四项规范语料库不变量 {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

该列表的大小严格锚定为 **4**。若要添加第五项，需要提交 RFC ATS-V-008 + 更新可信内核侧枚举 + 更新锚定测试（参见[跨侧锚定（cross-side-pin）](../cross-side-pin.md)）。

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

`composes_with` 边的传递闭包是一个有向无环图（DAG）。该检查属于语料库级别而非单 cog 级别，因为环路检测需要完整的图信息：cog A 本地声明它与 B 组合，并不包含 B（或 B 的传递闭包）是否能到达 A 的信息。

可信内核计算组合图的强连通分量（SCC），并为每个大小 ≥ 2 的 SCC 报告一条 `CorpusViolation`。每条违规都会在 `affected_cogs` 中列出完整的环路。

**注意**：当单个 cog 的*直接*同级形成环路时（a → b → a，两条边在 a 的声明中均可见），会触发单 cog 缺陷 AP-003 `DependencyCycle`。而本语料库不变量则负责捕获多跳情况（a → b → c → a），在此情况下没有任何单个 cog 的声明能看到完整的环。

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

对于由 `composes_with` 边连接的每一对 cog `(A, B)`：

- 若 `A.foundation == B.foundation`，则该对平庸一致。
- 若 `A.foundation ≠ B.foundation`，则语料库中某处必须存在显式的 `@framework(bridge_corpus, "A → B", ...)` 声明，用以指定一个保持精化谓词真值的函子。

若缺少该桥接，语料库就*不是*一个一致的证明宇宙——在 `A` 的基础理论下成立的精化在 `B` 的基础理论下可能毫无意义。单 cog 的 AP-005 `FoundationDrift` 负责捕获直接边；本语料库不变量则通过同级遍历器（§5）捕获传递情况。

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

语料库中没有任何 cog 可以声明 `stratum = LAbs`。`LAbs` 是 Modular-Stratified Foundation 模空间（moduli space）的绝对边界——该层级专属于 AFN-T α 边界本身，绝不可由生产性 cog 声明。单 cog 缺陷 AP-011 `AbsoluteBoundaryAttempt` 负责捕获局部声明；本语料库不变量是其在语料库关卡处的兜底镜像，确保未来的任何重构都无法在未同时触发这两项警报的情况下引入 `LAbs`。

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

对于语料库中的每一个 cog `A`，`A.requires` 中的每一项都必须至少满足以下条件之一：

- 存在某个其他 cog `B` 暴露了匹配的能力（`B.exposes` 包含该能力）。
- 该能力在 [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr) 中注册为 `transfers_privilege: true`（即 AT-1 闭包注册表——目前包含 7 个规范条目：`logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic`）。

若不满足闭包性，语料库就会存在*未满足的 requires*——某个 cog 请求了没有任何提供方给予的能力，这意味着没有任何执行能在运行时真正满足 `A` 的前置条件。单 cog 的 AT-1 闭包检查仅能看到 A 自身的 requires；本语料库不变量则负责验证跨 cog 的提供方一侧。

## 3. 结构化诊断类型 {#3-the-structured-diagnostic-types}

```verum
public type CorpusViolation is {
    kind:           CorpusInvariant,
    summary:        Text,
    human_message:  Text,
    affected_cogs:  List<Text>,
};

public type CorpusReport is {
    total_cogs: Int,
    violations: List<CorpusViolation>,
};
```

`CorpusReport` 是聚合后的检查结果。`violations` 列表为空表示该语料库通过了全部不变量检查；审计关卡将 `corpus_report_is_load_bearing(r) == true` 视为允许发布版本晋级的绿灯信号。

下面这个辅助函数：

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

正是 `verum audit --gate` 在允许生产部署前所检查的依据。

## 4. 注解 —— `@arch_corpus(...)` {#4-the-annotation-archcorpus}

`@arch_module(...)` 用于标注单个 cog，而 `@arch_corpus(...)` 则用于标注多 cog 二进制文件或库的*根节点*。该注解写在 cog 根 `mod.vr` 顶部的入口 `module ...;` 声明上：

```verum
@arch_corpus(
    bridge_tier:   [],                   // BridgeTier 列表 —— 参见 §6
    bridge_corpus: ["app → external_oidc"],   // 基础理论桥接
    invariants:    [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

若省略该字段，可信内核会对语料库中的每一个 cog 应用全部 4 项规范不变量——这是推荐的默认行为。只有在语料库有意*选择退出*其中某一项时（例如尚未在基础理论一致性上收敛的早期探索性语料库），才需要显式列出不变量；审计包（audit-bundle）会记录该退出行为并将其呈现为一条显式警告。

## 5. 传递同级遍历器（AP-019 / AP-024） {#5-transitive-peer-walker-ap-019-ap-024}

40 种反模式中有两项需要**多跳**语料库分析——它们仅在长度 ≥ 2 的链条到达违反谓词的 cog 时才会触发，而不会在直接同级上触发（直接同级由单跳的 AP-005 / AP-009 覆盖）。

| 反模式 | 谓词（深度 ≥ 2） | 解析器（Resolver） |
|---|---|---|
| AP-019 `FoundationDowngrade` | 沿链条满足 `self.foundation > terminal.foundation` | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | 沿链条满足 `self.lifecycle.rank > terminal.lifecycle.rank` | `resolve_transitive_lifecycle_regressions` |

共享的图论原语以深度优先遍历器的形式位于 [`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)：

该遍历器暴露了单个入口点 `for_each_transitive_peer`。输入参数如下：

| 参数 | 作用 |
|------|------|
| `registry` | 按名称索引的完整 cog 注册表。 |
| `start`    | 起始 cog。 |
| `visit`    | 对每个可达同级调用一次的回调。 |

该遍历器使用固定最大传递深度 `32`，与本节其他部分记录的审计语料库深度上界相匹配。

对于深度 `≥ 1` 的每个可达 cog，遍历器都会发出 `PeerVisit { path, shape }`，其中 `path` 记录完整路径。各 AP 解析器消费该访问流并应用各自的谓词，通过 `path.len() ≥ 3` 进行过滤（因为路径包含起点和终点，故等价于起点与终点之间深度 ≥ 2）。

### 5.1 为何使用共享遍历器 {#5-1-why-a-shared-walker}

在引入共享遍历器之前，每个传递性 AP 都必须各自重新实现带环路防护和深度限制的 DFS。这带来了三个问题：

- **平方级开销** —— N 个传递性 AP 会将同一个图遍历 N 次。
- **漂移风险** —— 不同遍历器对环路语义或深度限制的理解可能产生分歧。
- **可靠性漏洞** —— 重复实现可能会遗漏规范遍历器已经处理的边界情况。

将这一原语统一下发一次，意味着未来每一个传递性 AP（例如计划中的深度 ≥ 2 的 AP-018 `CompositionPathDeception`）都可以直接基于 `for_each_transitive_peer` 进行组合，而不必各自造轮子。

### 5.2 环路防护 {#5-2-cycle-prevention}

`composes_with` 图应当是无环的（AP-003 强制无直接环路，语料库不变量 `NoCircularDependencies` 强制无传递环路）。但当 AP-003 尚未触发或注册表正处于填充过程中时，遍历器仍需对环路做好防御。每个已访问的 cog 名称都会加入一个 `BTreeSet<&str>`；再次访问时将直接短路返回。

### 5.3 深度上界 {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` —— 深度达到 32 跳的 cog 图要么是病态结构，要么正处于加载中途。该上界可防止恶意输入导致栈溢出；合法语料库的深度远小于 32（`≪ 32`，中等规模库通常为 4–8 层，应用程序通常为 1–3 层）。当遍历器在深度上界处截断时，该截断会被记录在访问流中，以便调用方将其标记出来（通常作为警告）。

## 6. 跨基础理论桥接 —— `@framework(...)` {#6-cross-foundation-bridges-framework}

当语料库确实需要混合使用多种基础理论时（例如基于 `Foundation.ZfcTwoInacc` 编写的应用程序将某个密码学原语委托给基于 `Foundation.Cic` 编写的 cog），可通过 `@framework(...)` 属性声明桥接。共有三种形式：

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard")
@framework(bridge_tier,   "Aot → Interp via thin-wrapper FFI")
@framework(ats_v,         "<descriptive citation for AT-discharge>")
```

| 形式 | 解除的义务 | 说明 |
|---|---|---|
| `bridge_corpus` | 所命名边的 `FoundationConsistency` | 命名该函子；可信内核不检验函子本身的正确性——仅检查该引文是否存在 |
| `bridge_tier`   | 跨 Tier 组合（Aot ↔ Interp ↔ Gpu） | 不同于 Foundation 桥接——同一基础理论、不同运行时 |
| `ats_v`         | cog 自身的 AT-N 内核卸载公理 | 不透明文本——供审计员阅读 |

可信内核记录该引文，但不会在数学上验证该桥接——该职责由审计员承担（或由位于 [`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/) 的专用证明产物承担）。该注解是一个*承诺标记*：语料库作者已承诺采用特定的桥接，而审计包会记录声明了哪些桥接以及由哪些函子解除其义务。

## 7. 闭合语料库的单 cog 规范 {#7-per-cog-discipline-that-closes-the-corpus}

多项单 cog ATS-V 注解尽管声明的是单 cog 事实，却对语料库级检查起着承重作用：

| 单 cog 声明 | 消费它的语料库闭包检查 |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` 图边 |
| `foundation: F` | `FoundationConsistency` 成对检查 |
| `stratum: S` | `NoLAbsClaim` 过滤器（必须拒绝 `LAbs`） |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` 生产方/消费方配对 |
| `lifecycle: L` | AP-024 传递退化链分析 |

这正是 ATS-V 的“杠杆效应”：每一项单 cog 声明都会直接汇入某项语料库级不变量。没有任何 cog 需要感知整个语料库——语料库检查器完全从单 cog `Shape` 注册表中推导出一切。

## 8. 与 @arch_module 的组合 {#8-composition-with-archmodule}

参与多 cog 语料库的 cog 通过 `@arch_module(...)` 声明单 cog 意图；语料库根则通过 `@arch_corpus(...)` 声明跨 cog 规范。两者通过*聚合*而非继承的方式组合：

```verum
// 单 cog（语料库中的每个 cog 都有一个）
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Theorem("v0.1"),
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// 语料库根（每个二进制文件/库恰好有一个）
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
)
module my_app.root;
```

当可信内核运行 `arch_phase_one_with(...)` 时，它会遍历所有 `@arch_module(...)` 以构建每个 cog 的 `Shape`，随后在整个注册表上运行语料库不变量检查。任一阶段失败都会产生一个带有稳定 RFC 编码的结构化 `ArchitecturalDefect`（单 cog：`ATS-V-AP-NNN`；语料库：`ATS-V-CORPUS-<name>`）。

## 9. 审计包集成 {#9-audit-bundle-integration}

单 cog 检查与语料库级检查都会汇入 `verum audit --bundle` 聚合器。生成的审计包 JSON 包含：

- 单 cog 级别：由 AP-001..AP-040 产生的每一条 `ArchitecturalDefect`
- 语料库级别：来自四项规范不变量的每一条 `CorpusViolation`
- 清单摘要：生命周期分布、AP 出现频率、框架引文图
- 卸载证明：每个 cog 及整体的每条 `kernel_arch_*` 公理的判定结果

审计关卡在晋级发布版本时检查的正是审计包中的语料库级部分。`CorpusReport.violations` 为空即为承重谓词——参见 §3 中的辅助函数。

## 10. 自应用 —— 语料库对自身进行类型检查 {#10-self-application-the-corpus-types-itself}

`core.architecture.corpus` 这个 cog *本身*也声明了 `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle: Theorem("v0.1"))`。包含语料库检查器的语料库同样接受语料库检查器的检查。这就是[自应用（self-application）](../self-application.md)规范：ATS-V 使用提供给用户代码的同一套机制来为其自身实现定型。四项规范不变量对 `core.architecture.corpus` 的约束力与对任何用户 cog 完全相同：

- **NoCircularDependencies** —— `core.architecture.corpus` 不与任何会传递性重导入它的模块组合。
- **FoundationConsistency** —— `core.architecture.corpus` 的每一个传递同级均为 `ZfcTwoInacc`。
- **NoLAbsClaim** —— `core.architecture.corpus` 声明的是 `LFnd`，而非 `LAbs`。
- **CapabilityClosure** —— `core.architecture.corpus` 不需要超出标准内核卸载内建原语（intrinsic）之外的任何权限。

这种闭合性正是 ATS-V 语料库侧值得信赖的原因：验证器的验证器与验证器本身是同一个体。

## 11. 交叉引用 {#11-cross-reference}

- [反模式目录概览](../anti-patterns/overview.md)
- [能力本体论 —— AT-1 闭包](../primitives/capability.md)
- [跨侧锚定测试](../cross-side-pin.md)
- [操作化表面](../operationalisation.md)
- [自应用](../self-application.md)
- [对抗性威胁建模](../red-team.md)
