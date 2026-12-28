---
sidebar_position: 15
title: "自应用——由 ATS-V 注解的 ATS-V"
description: "ATS-V 为自身定型。架构类型系统的每一个原语都声明在一个 Verum cog 中，而该 cog 自身的 ModuleShape 正由同一个架构类型检查器负责检查。"
slug: "/zh/docs/architecture-types/self-application"
locale: "zh"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# 自应用——由 ATS-V 注解的 ATS-V {#self-application-ats-v-annotated-by-ats-v}

一个对他者进行分类的系统，当*该系统自身经受住自身分类的检验*时，其可靠性（soundness）宣称才更有说服力。无法注解自身原语的架构类型系统，弱于其所宣称治理的制品。

ATS-V 具有**自应用能力（self-applicable）**。架构类型系统的每一个原语——`Capability`、`Boundary`、`Composition`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum` 与 `CveClosure`，聚合为 `ModuleShape`（镜像内核侧的 `verum_kernel::arch::Shape`）——都声明在 Verum 模块中，而这些模块自身的 `@arch_module(...)` Shape 正由同一个架构类型检查器负责检查。

本页记录这一自应用过程：哪一个 cog 声明了 ATS-V 的类型、它的 Shape 声明了什么、如何在不陷入循环的前提下为递归奠基，以及 `verum audit --arch-corpus` 会记录哪些信息。

## 1. 声明 ATS-V 的 cog {#1-the-cog-that-declares-ats-v}

ATS-V 的原语位于 `core.architecture.types`。其在 `core/architecture/types.vr` 中实际的 `@arch_module(...)` 声明与挂载如下：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

`core.architecture.types` 与 `core/architecture/` 下的同级模块（`mod`、`types`、`capability_ontology`、`mtac`、`counterfactual`、`adjunction`、`yoneda`、`composition`、`corpus`、`phase`、`parse`）一样，将自身声明为 `Lifecycle.Definition`、`Foundation.ZfcTwoInacc` 与 `MsfsStratum.LFnd`（`anti_patterns` 显式编写了 `@arch_module(lifecycle = Lifecycle.Definition)`，并从 `Shape::default_for_unannotated()` 继承默认的 `Foundation.ZfcTwoInacc` 与 `MsfsStratum.LFnd`）。这种自证规范延伸至整个标准库：`core/` 下 **100%** 承载模块的 `.vr` 文件都带有 `@arch_module(...)` 声明，并在结构上由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_universal_arch_module_coverage_in_core` 强制检查。编译器会像检查其他任何带注解的 cog 一样，对照各个模块主体校验这些声明。

## 2. 核心原则——无特权逃逸通道 {#2-the-discipline-no-privileged-escape}

这里**不存在任何特权逃逸通道**。校验应用代码的架构类型检查器同样校验 `core.architecture.types` 及其同级 `core.architecture.*` 模块。标准库 ATS-V 模块中的任何 Shape 违例，都会通过与用户代码完全相同的诊断流水线暴露出来。

这带来了三项具体后果：

1. **定义级生命周期诚实性。** 由于 `core.architecture.types` 定义的是类型与纯数据辅助函数，而非针对外部证明体宣称独立定理，因此它声明为 `Lifecycle.Definition`（`[D]`）——契合 CVE 分类体系中定义具备可构造性、可执行性及平凡可验证性的特征。
2. **与挂载模块的基础一致性。** 其 `Foundation.ZfcTwoInacc` 声明会对照其挂载的对端模块（`core.io`）进行检查，而后者同样位于 `ZfcTwoInacc`。
3. **跨 cog 图规范。** `core.architecture` 下的下游模块——包括 `anti_patterns`、`composition`、`corpus`、`phase`、`mtac`、`counterfactual`、`adjunction` 与 `yoneda`——均干净地挂载 `core.architecture.types`，不存在循环依赖（`AP-003`）或生命周期回退（`AP-009`）。

## 3. 为何自应用不止于美学考量 {#3-why-self-application-is-more-than-aesthetics}

如果 ATS-V 自身需要某个原语，却无法用自己的语法接口将其表达出来，那就意味着其词汇表并不完备。自应用检验了规范原语集足以描述 ATS-V 自身的模块。

以下给出三项具体检查：

### 3.1 测试：ATS-V 能否表达自身的基础特征？ {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` 声明了 `Foundation.ZfcTwoInacc` 与 `MsfsStratum.LFnd`。为 ATS-V 自身的模块定型无需引入任何特例 Foundation 或 Stratum 变体。

### 3.2 测试：ATS-V 能否表达自身的能力规范？ {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` 定义的是纯数据类型与全辅助函数（`tier_tag`、`tier_compatible_with`、`lifecycle_rank`、`stratum_is_admissible`、`foundation_directly_subsumed_by` 以及可靠性锁定函数），既不暴露也不要求环境能力。省略 `exposes` 与 `requires`（在 `CapabilityFieldPresence` 中默认为空列表且标记为未显式撰写）即可直接表达这一点。

### 3.3 测试：ATS-V 能否表达自身的组合规则？ {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` 挂载了 `core.io`，并被其余 `core.architecture.*` 子模块挂载。标准的无环组合图、基础兼容性与生命周期序关系规则无需任何豁免即可对这些关系定型。

## 4. 不陷入循环的递归奠基 {#4-the-recursion-grounded-by-lifecycle-theorem}

如果检查器的可靠性依赖于执行正在被检查的那些 Verum 定义本身，自应用就会陷入循环。这一递归由两条结构性边界奠定根基：

1. **`Lifecycle.Definition` 避免了循环的证明宣称。** `core.architecture.types` 声明为 `[D]` Definition，而非缺乏根基的自指 `[T]` Theorem。它的纯数据可靠性锁定函数（`lifecycle_rank_strict_order_holds`、`stratum_l_abs_unique_inadmissible`、`foundation_canonical_inclusions_hold`、`tier_check_runs_nothing`）都是构建在这些定义之上的可判定全函数。
2. **可信检查基彼此独立。** ATS-V 的接口类型位于 Verum 中（`core/architecture/*.vr`），而架构解析器、组合代数与反模式检查器则用 Rust 实现于 `crates/verum_kernel/src/arch*.rs`。Rust 内核可以独立审计，Verum 模块则是其类型的镜像。

因此，这种递归属于*自我描述（self-description）*（ATS-V 的接口模块携带经编译器检查的有效 ATS-V 注解），而非循环*自举（bootstrapping）*（内核并不依赖 Verum 镜像来校验自身）。

## 5. CVE 七层视角 {#5-the-cve-seven-layer-perspective}

自应用是一个 CVE-L6 问题：*当框架应用于自身时，它是否满足 C-V-E 规范？* 有关 L6 语域禁用原则，请参阅 [CVE——表述规范](./cve/articulation-hygiene.md)。

对于处于 `[D]` Definition 的 `core.architecture.types`：

- **C（可构造性）：** 原语与纯数据辅助函数直接具象化为 Verum 类型与函数。
- **V（可验证性）：** 该模块在编译期间由 ATS-V 检查，并通过对齐测试与 Rust 内核锁定一致。
- **E（可执行性）：** 这些类型与纯数据辅助函数作为标准 Verum 标准库代码进行编译与执行。

## 6. 审计编年史中的记录 {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` 会遍历整个项目与 `core/` 下每一个带注解的 `.vr` 文件，构建全局跨 cog 挂载图，对每个 cog 运行 `check_all_anti_patterns`，并输出 `target/audit-reports/arch-corpus.json`。`cogs` 中每个 cog 条目都采用 `audit_arch_corpus_with_format` 生成的模式：

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

外层报告记录了 `schema_version`、`kernel_version`、`discipline`（`"ats_v_arch_corpus"`）、`load_bearing`（当且仅当 `total_violation_count == 0` 时为 `true`）、`annotated_cog_count`、`total_violation_count`、`violations_by_code` 以及 `cogs`。语料库报告以与其他所有带注解 cog 完全相同的模式和违例检查规则对待 `core.architecture.types`——不存在任何特殊豁免标志。

## 7. 内核侧镜像 {#7-the-kernel-side-mirror}

Verum 侧的 `core.architecture.*` 模块镜像了 `crates/verum_kernel/src/arch*.rs` 下的 Rust 模块（`arch`、`arch_parse`、`arch_anti_pattern`、`arch_composition`、`arch_corpus`、`arch_phase`、`arch_mtac`、`arch_counterfactual`、`arch_adjunction`、`arch_yoneda`）。位于 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 的跨侧对齐测试套件会校验两侧的变体名录、辅助函数、能力本体条目以及内核消解公理名称。

内核侧是执行架构检查的*可信基*；Verum 侧则是面向 Verum 库与审计工具提供的*自应用接口*。两者之间的任何偏差都会在 `k_arch_v_alignment` 中表现为失败。

## 8. 最终闭环 {#8-the-final-closure}

自应用完成了整个框架的规范闭环：每个带注解的 cog 声明其 `ModuleShape`，内核对照反模式目录检查该 Shape，违例以带 RFC 编号的诊断信息（`ATS-V-AP-NNN`）呈现。ATS-V 将自身的标准库模块同样纳入这一检查，而非予以豁免。

## 9. 交叉引用 {#9-cross-references}

- [架构即类型总览](./index.md)——应用于用户代码的框架。
- [八大架构原语](./primitives/overview.md)——自应用所检验的规范集合。
- [CVE——表述规范](./cve/articulation-hygiene.md)——自应用所满足的 L6 语域禁用原则。
- [审计协议](./audit-protocol.md)——审计工作流与语料库报告。
