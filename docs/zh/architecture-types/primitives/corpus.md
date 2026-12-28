---
sidebar_position: 10
title: "Corpus——跨 cog 原语"
description: "ATS-V 的语料库（corpus）侧：CorpusInvariant 变体、@arch_corpus 声明、传递同级遍历器（AP-019 / AP-024）与跨基础理论桥接。位于单 cog Shape 之上一层的架构原语。"
slug: "/zh/docs/architecture-types/primitives/corpus"
locale: "zh"
canonicalId: "architecture-types/primitives/corpus"
canonicalSha256: "9cfd290d8d8a4f87"
---

# Corpus——跨 cog 原语 {#corpus-cross-cog-primitives}

八个单 cog 原语（[Capability](./capability.md)、[Boundary](./boundary.md)、[Composition](./composition.md)、[Lifecycle](./lifecycle.md)、[Foundation](./foundation.md)、[Tier](./tier.md)、[Stratum](./stratum.md)、[Shape](./shape.md)）描述的是*单个 cog 的*架构意图。然而，有些架构缺陷并非单 cog 层面所能察觉：它们仅在两个或更多 cog 组合时才会显现。**语料库原语（corpus primitives）**正是用于执行这些跨 cog 检查的机制。

本页补全了原语目录。单 cog 原语回答的是“*这个* cog 长什么样？”，而语料库原语回答的是“*整个 cog 图*合在一起是什么样？”

## 1. 为何需要单独的原语 {#1-why-a-separate-primitive}

单 cog 的 `@arch_module(...)` 检查会在该 cog 自身编译期间触发——检查能力规范、生命周期完整性以及涵盖 46 种架构缺陷的模式目录（`AP-001`..`AP-046`）。但单个 cog 靠自身无法得知以下信息：

- 其 `composes_with` 链是否形成了多跳环路。
- 其所声明的基础理论是否与它传递到达的每一个 cog *保持一致*。
- 它所 `requires` 的能力是否由语料库中其他位置的某个 cog *暴露*（或已注册为外部能力）。
- 两跳或更多跳之外的某个 cog 是否将生命周期退化到了低于本 cog 所声称的秩。

上述每一项都是整个组合图的涌现属性（emergent property）。ATS-V 通过 `@arch_corpus(...)` 属性模式与 `verum_kernel::arch_corpus::verify_corpus`（由内核测试以及 `verum audit --arch-discharges` 经由 `arch_probe` 调用）对它们进行建模，并与全语料库 CLI 遍历器 `verum audit --arch-corpus` 并行使用。（目前 `parse_arch_corpus` 尚无编译器/CLI 调用方，且 `verum audit --arch-corpus` 在带注解的模块上运行单 cog 反模式引擎，而非直接调用 `verify_corpus`。）Verum 侧的表面接口位于 [`core.architecture.corpus`](https://github.com/verum-lang/verum/blob/main/core/architecture/corpus.vr)；内核侧的实现位于 [`crates/verum_kernel/src/arch_corpus.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_corpus.rs)。

## 2. 四项规范语料库不变量 {#2-the-four-canonical-corpus-invariants}

```verum
public type CorpusInvariant is
    | NoCircularDependencies
    | FoundationConsistency
    | NoLAbsClaim
    | CapabilityClosure;
```

该名册的大小严格锚定为 **4**（由 Verum 侧的 `corpus_invariant_roster_size_invariant()` 与内核中的 `architectural_pin_4_invariants_in_canonical_list` 强制执行；参见[跨侧锚定测试](../cross-side-pin.md)）。

### 2.1 `NoCircularDependencies` {#2-1-nocirculardependencies}

`composes_with` 边的传递闭包是一个有向无环图（DAG）。该检查属于语料库级别而非单 cog 级别，因为环路检测需要完整的图信息：cog `A` 本地声明它与 `B` 组合，并不包含 `B`（或 `B` 的传递闭包）是否能到达 `A` 的信息。

内核从每个 cog 出发，在 `composes_with` 图上运行深度优先环路检测（`check_no_circular_dependencies`），并报告一条 `CorpusViolation`，在其 `affected_cogs` 中列出参与环路的每一个 cog（涵盖直接自环与多跳环）。

**注意**：单 cog 缺陷 [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) 依据所提供的 `composes_graph` 检查单个 cog 是否参与环路；`NoCircularDependencies` 则将整个语料库中所有成环的 cog 聚合为一条语料库级报告。

### 2.2 `FoundationConsistency` {#2-2-foundationconsistency}

语料库中每一对 cog `(A, B)` 都必须处于兼容的基础理论之下：

- 若 `A.foundation == B.foundation`，则该对平凡一致。
- 若在规范包含关系 `Mltt → Cic` 与 `Hott → Cubical` 下 `A.foundation` 直接蕴涵于 `B.foundation`（或反之），则该对无需桥接即保持一致。
- 否则，`check_foundation_consistency` 会报告一条 `CorpusViolation`（它在语料库 Shape 之间检查相等性与直接蕴涵关系，而不会查阅 `foundation_bridges` 或 `@framework(...)` 标记；显式桥接用于为人工审查与框架公理审计记录该边界）。

若缺少桥接，在 `A` 的基础理论下有效的精化在 `B` 的基础理论下可能出现不兼容的求值结果。直接对等不匹配会触发 [`AP-005 FoundationDrift`](../anti-patterns/classical.md#ap-005)；多跳链条则通过传递同级遍历器（§5）触发 [`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)。

### 2.3 `NoLAbsClaim` {#2-3-nolabsclaim}

语料库中没有任何 cog 可以声明 `stratum: MsfsStratum.LAbs`。`LAbs` 是由 AFN-T α（MSFS 定理 5.1）排除的空绝对边界——绝不可由生产性 cog 声明。单 cog 缺陷 [`AP-011 AbsoluteBoundaryAttempt`](../anti-patterns/articulation.md#ap-011) 捕获局部声明；`NoLAbsClaim` 则是其在语料库门禁处覆盖注册表中全部 cog 的兜底镜像。

### 2.4 `CapabilityClosure` {#2-4-capabilityclosure}

对于语料库中的每一个 cog `A`，`A.requires` 中的每一项都必须至少满足以下条件之一：

- 语料库中存在某个 cog `B` 暴露了匹配的能力（`B.exposes` 包含它）。
- 该能力是自定义能力，且其标签出现在基线规范能力本体 [`core.architecture.capability_ontology`](https://github.com/verum-lang/verum/blob/main/core/architecture/capability_ontology.vr) 中（`ATS_V_CANONICAL_CAPABILITIES`，7 个基线条目：`logger`、`metrics`、`tracing`、`config_read`、`config_admin`、`supervisor_spawn`、`kernel_intrinsic`，其中 `config_admin` 与 `kernel_intrinsic` 设置了 `transfers_privilege: true`）。

若不满足闭包性，语料库就会存在*未满足的需求*——某个 cog 请求了既无对等 cog 暴露、也未在基线本体中注册为外部的能力。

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

在 Rust 内核侧（`verum_kernel::arch_corpus::CorpusViolation`），第一个字段命名为 `invariant: CorpusInvariant`。`CorpusReport` 是聚合结果。空的 `violations` 列表表示语料库通过了全部四项不变量：

```verum
public fn corpus_report_is_load_bearing(r: CorpusReport) -> Bool {
    r.violations.len() == 0
}
```

`core.architecture.corpus` 中的配套纯数据辅助函数包括 `corpus_invariant_tag`、`corpus_invariant_name`、`corpus_invariant_full_list`、`corpus_invariant_roster_size_invariant` 与 `corpus_report_empty`。在命令行中，`verum audit --arch-corpus` 运行全语料库跨 cog 分析，并在发现违规时以非零状态码退出。

## 4. 注解——`@arch_corpus(...)` {#4-the-annotation-archcorpus}

`@arch_module(...)` 标注单个 cog，而 `@arch_corpus(...)` 则是多 cog 二进制文件或库的根级属性模式。内核解析器（`verum_kernel::arch_parse::parse_arch_corpus` —— 目前由内核单元测试覆盖，尚未接入编译器或 CLI 驱动）将两个可选具名字段解析为 `verum_kernel::arch::ArchCorpusAttr`：

- **`invariants`** —— `List<CorpusInvariant>`，用于选择要检查的不变量（省略该字段或传入 `[]` 将默认应用全部四项基线不变量）。
- **`foundation_bridges`** —— 二元组 `(peer_cog, framework_corpus_label)` 的列表，为所命名的对等方授权跨基础理论组合。

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("my_app.external_oidc", "zfc_to_cic_bridge"),
    ],
)
module my_app.root;
```

向 `@arch_corpus(...)` 传入未识别的字段名会产生 `ArchParseError.UnknownField`。省略 `invariants` 时，默认适用完整的规范四项不变量名册。

## 5. 传递同级遍历器（AP-019 / AP-024） {#5-transitive-peer-walker-ap-019-ap-024}

46 种模式目录中有两项反模式执行**多跳**语料库分析——当长度 `≥ 2` 的 `composes_with` 链到达违反谓词的 cog 时触发，与单跳检查 `AP-005` 和 `AP-009` 形成互补：

| 反模式 | 谓词（深度 ≥ 2） | 解析器（Resolver） |
|---|---|---|
| AP-019 `FoundationDowngrade` | `start.foundation ≠ peer.foundation` 且彼此均不直接蕴涵对方 | `resolve_transitive_foundation_downgrades` |
| AP-024 `TransitiveLifecycleRegression` | 沿链条满足 `peer.lifecycle.rank() < start.lifecycle.rank()` | `resolve_transitive_lifecycle_regressions` |

共享的图论原语位于 [`crates/verum_kernel/src/arch_transitive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/arch_transitive.rs)，是一个暴露了 `for_each_transitive_peer` 的深度优先遍历器：

| 参数 | 作用 |
|------|------|
| `start`    | 起始 cog 名称（`&str`）。 |
| `registry` | 按名称索引的 cog Shape 注册表（`&BTreeMap<String, Shape>`）。 |
| `visit`    | 对每个可达对等方调用一次的回调，返回 `ControlFlow<()>`。 |

对于深度 `≥ 1` 的每个可达 cog（`start` 本身不会发出），遍历器都会发出 `PeerVisit { path, shape }`，其中 `path` 记录从 `start` 到所访问 cog（含两端）的链条。各 AP 解析器按 `visit.depth() >= 2` 进行过滤（等价于 `path.len() >= 3`，因为深度 1 已由 `AP-005` 与 `AP-009` 覆盖）。

### 5.1 为何使用共享遍历器 {#5-1-why-a-shared-walker}

将 DFS 遍历、环路去重与深度限制整合到单一内核模块中，可避免多跳检查之间出现语义漂移：

- **一致的环路语义** —— 每个传递检查器共享相同的已访问集合去重逻辑。
- **共享的深度上界** —— 由单一 `MAX_TRANSITIVE_DEPTH` 常量约束所有传递遍历。
- **单一复用点** —— 其余多跳检查（例如多跳 `AP-022 CapabilityLaundering` 分析）直接构建于 `for_each_transitive_peer` 之上，而非重复编写 DFS 逻辑。

### 5.2 环路防护 {#5-2-cycle-prevention}

`composes_with` 图应当是无环的（`AP-003` 与 `NoCircularDependencies` 强制无环性）。但在 `AP-003` 尚未触发或注册表仅部分填充的情况下，遍历器仍需对环路做好防御：每个已访问的 cog 名称都会记录在 `BTreeSet<String>` 中，再次遇到已见过的 cog 时立即短路。

### 5.3 深度上界 {#5-3-depth-bound}

`MAX_TRANSITIVE_DEPTH = 32` 用于在对抗性或退化图上限制递归深度。当 `path.len() >= MAX_TRANSITIVE_DEPTH` 时，遍历器停止沿该分支继续深入，并继续剩余遍历而不再发出更深层的访问。

## 6. 跨基础理论桥接——`@framework(...)` {#6-cross-foundation-bridges-framework}

当语料库混用不处于规范包含关系中的基础理论（例如 `Foundation.ZfcTwoInacc` 与 `Foundation.Cic`）时，桥接引文通过 `@framework(bridge_corpus, "...")` 记录在桥接声明上，而跨层级转换则使用专用的 `@bridge_tier(from: ..., to: ...)` 属性：

```verum
@framework(bridge_corpus, "ZfcTwoInacc → Cic via Curry-Howard interpretation")
public axiom bridge_zfc_to_cic() -> Bool;

@framework(ats_v, "ATS-V kernel discharge citation for corpus verification")
@kernel_discharge("kernel_arch_corpus_verify")
public axiom kernel_arch_corpus_verify() -> Bool;

@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn inspect_in_interpreter() -> ();
```

| 属性 / 形式 | 解除 / 标记的内容 | 说明 |
|---|---|---|
| `@framework(bridge_corpus, "...")` | 基础理论桥接引文 | 由 `verum audit --framework-axioms` 枚举；命名所引用的解释函子而不在内核中重新证明它（不会抑制 `AP-005` / `FoundationConsistency`） |
| `@arch_corpus(foundation_bridges: [...])` | 语料库级 `(peer_cog, corpus_label)` 桥接列表 | 由 `verum_kernel::arch_parse::parse_arch_corpus` 解析（已在内核单元测试中验证；尚未接入编译器/CLI 检查） |
| `@bridge_tier(from: Tier.X, to: Tier.Y)` | 跨层级调用注解 | 由 `verum_kernel::arch_parse::parse_bridge_tier` 解析（`check_tier_mixing` 尚未查阅该注解） |
| `@framework(ats_v, "...")` | ATS-V 内核解除证明引文 | 记录内核侧的解除证明契约 |

`@framework(...)` 标记以透明方式记录可信边界，使审计员（或位于 [`verification/external/`](https://github.com/verum-lang/verum/blob/main/verification/external/) 下的外部证明制品）能够通过 `verum audit --framework-axioms` 与 `verum audit --foundation-profiles` 审查每一项跨基础理论承诺。

## 7. 闭合语料库的单 cog 规范 {#7-per-cog-discipline-that-closes-the-corpus}

多项单 cog ATS-V 注解尽管声明的是单 cog 事实，却对语料库级检查起着关键支撑作用：

| 单 cog 声明 | 消费它的语料库闭包检查 |
|---|---|
| `composes_with: [...]` | `NoCircularDependencies` 图边 + 传递同级遍历器 |
| `foundation: F` | `FoundationConsistency` 成对检查 + `AP-019` |
| `stratum: S` | `NoLAbsClaim` 过滤器（拒绝 `LAbs`） |
| `requires: [...]` / `exposes: [...]` | `CapabilityClosure` 生产方/消费方配对 |
| `lifecycle: L` | `AP-024` 传递生命周期退化链分析 |

这正是 ATS-V 的杠杆效应：每一项单 cog 声明都会直接汇入语料库级不变量。单个 cog 仅声明自身的局部 `ModuleShape`；语料库检查器从注册表中推导跨 cog 属性。

## 8. 与 `@arch_module` 的组合 {#8-composition-with-archmodule}

多 cog 语料库中的每个 cog 通过 `@arch_module(...)` 声明其单 cog 意图；语料库根则通过 `@arch_corpus(...)` 声明跨 cog 规范。两者通过*聚合*进行组合：

```verum
// 单 cog（语料库中的每个 cog 都有一个）
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LCls,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.Database("postgres"))],
    requires:   [],
)
module my_app.persistence.users;

// 语料库根（每个二进制文件/库一个）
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

在编译期间，ATS-V 阶段针对每个模块运行 `verum_kernel::arch_phase::run_arch_phase_one_with(...)`，生成携带稳定 `ATS-V-AP-NNN` 编码的 `AntiPatternViolation` 诊断信息。在内核语料库层面上，`verum_kernel::arch_corpus::verify_corpus(...)`（在 `verum audit --arch-discharges` 下由 `arch_probe` 及内核单元测试调用）在 Shape 注册表上评估全部四项 `CorpusInvariant` 检查，并输出携带不变量标签（`"no_circular_dependencies"`、`"foundation_consistency"`、`"no_l_abs_claim"` 或 `"capability_closure"`）的结构化 `CorpusViolation` 记录。

## 9. 审计包集成 {#9-audit-bundle-integration}

单 cog 与跨 cog 检查均通过 `verum audit` 呈现：

- **`verum audit --arch-corpus`** 遍历每个带注解的 `.vr` 文件，将已解析的 `mount` 边聚合至 `composes_graph`，结合已挂载对等方、对等方层级/基础理论/生命周期以及传递对等解析运行反模式检查器（它不调用 `verify_corpus`，也不填充尚未接入的源码体遍历字段），并写出 `target/audit-reports/arch-corpus.json`。
- **`verum audit --arch-discharges`** 派发 20 个 ATS-V 内核解除证明内建原语（包括通过 `arch_probe` 运行 `verify_corpus` 的 `kernel_arch_corpus_verify`），并写出 `target/audit-reports/arch-discharges.json`。
- **`verum audit --bundle`** 运行审计门禁套件，并将与运行绑定的诊断记录写入 `target/audit-reports/bundle.json`。

干净的 `CorpusReport`（`corpus_report_is_load_bearing(r) == true`）以及 `verum audit --arch-corpus` 零违规共同确立经过检查的跨 cog 架构性质。

## 10. 自应用——语料库对自身进行类型检查 {#10-self-application-the-corpus-types-itself}

`core.architecture.corpus` 这个 cog *本身*也声明了 `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)`。包含语料库检查器的语料库同样由语料库检查器检查。这就是[自应用（self-application）](../self-application.md)规范：ATS-V 使用提供给用户代码的同一套机制来为其自身实现定型。四项规范不变量对 `core.architecture.corpus` 的约束力与对任何用户 cog 完全相同：

- **`NoCircularDependencies`** —— `core.architecture.corpus` 不与任何会传递性重导入它的模块组合。
- **`FoundationConsistency`** —— `core.architecture.corpus` 的每一个传递对等方均使用 `ZfcTwoInacc`。
- **`NoLAbsClaim`** —— `core.architecture.corpus` 声明的是 `LFnd`，而非 `LAbs`。
- **`CapabilityClosure`** —— `core.architecture.corpus` 不要求任何无生产方的能力。

## 11. 交叉引用 {#11-cross-reference}

- [反模式目录概览](../anti-patterns/overview.md)
- [Capability 原语——AT-1 本体](./capability.md)
- [跨侧锚定测试](../cross-side-pin.md)
- [操作化表面](../operationalisation.md)
- [自应用](../self-application.md)
- [对抗性威胁建模](../red-team.md)
