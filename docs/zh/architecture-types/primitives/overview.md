---
sidebar_position: 1
title: "八大架构原语"
description: "Capability、Boundary、Composition、Lifecycle、Foundation、Tier、Stratum、Shape——构成 ATS-V 的八个 Verum 原生原语。"
slug: "/zh/docs/architecture-types/primitives"
locale: "zh"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# 架构原语 {#the-architectural-primitives}

Verum 架构类型系统（Architectural Type System for Verum，简称 ATS-V）不引入任何外来概念。每一项架构声明——能力（capability）、边界（boundary）、生命周期（lifecycle）、组合规范（composition discipline）——均使用*现有的 Verum 语法*表达：变体、记录、属性与协议。下文列出的原语即其规范词汇表。

前八个（单 cog 原语）描述单个 cog 的架构意图。第九个（CVE）用于 cog 自证其可构造（Constructive）/ 可验证（Verifiable）/ 可执行（Executable）解除证明（discharge）。第十个（Corpus）覆盖任何单个 cog 均无法独自证明的跨 cog 属性。

本页为导览。每个原语都在下表中链接了各自的深度文档；初次接触 ATS-V 的读者建议按顺序阅读本页，随后再依自身工作需要按顺序查阅各深度文档。

## 1. 原语一览 {#1-the-primitives-at-a-glance}

### 单 cog 原语 {#per-cog-primitives}

| # | 原语 | Verum 语法载体 | 它回答的问题 | 深度解析 |
|---|------|----------------|--------------|----------|
| 1 | **Capability** | `type Capability is …`（变体） | 该 cog 可以*做什么*？ | [详情](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }`（记录） | 什么跨越 cog 的边缘，以及如何跨越？ | [详情](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | 本 cog 与哪些对等 cog 组合？ | [详情](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …`（变体） | 该制品处于哪个 CVE 阶段？ | [详情](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …`（变体） | 哪个元理论画像承载证明语料库？ | [详情](./foundation.md) |
| 6 | **Tier** | `type Tier is …`（变体） | 这段代码在何处执行？ | [详情](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …`（变体） | 它位于哪个逻辑可容许分层？ | [详情](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }`（内核 `Shape`） | 聚合载体——`ModuleShape` *就是*架构指纹。 | [详情](./shape.md) |

### 解除证明认证原语 {#discharge-attestation-primitive}

| # | 原语 | Verum 语法载体 | 它回答的问题 | 深度解析 |
|---|------|----------------|--------------|----------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | cog 如何证明其可构造 / 可验证 / 可执行解除证明？ | [详情](./cve.md) |

### 跨 cog 原语 {#cross-cog-primitive}

| # | 原语 | Verum 语法载体 | 它回答的问题 | 深度解析 |
|---|------|----------------|--------------|----------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | 整个 *cog 依赖图*合在一起呈现何种面貌？ | [详情](./corpus.md) |

## 2. 聚合体——`Shape` {#2-the-aggregate-shape}

每个 cog 都通过 `@arch_module(...)` 属性声明其架构意图。编译器将该属性读取为内核载体 `verum_kernel::arch::Shape`，并在标准库中镜像为 `core.architecture.types.ModuleShape`——这是一个包含 13 个字段的记录类型，汇总了单 cog 原语、已编写能力字段的存在性标志、CVE 闭包三元组、可选的 CVE 声明以及严格模式标志：

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` 是 cog 的架构类型。两个具有兼容 Shape 的 cog 可在 `A ⊗ B` 下直接组合；基础理论或执行层级不一致的 cog 则需要显式桥接（参见 [composition](./composition.md)）。

## 3. `@arch_module` 如何映射为 `Shape` {#3-how-archmodule-reads-onto-shape}

该注解以任意顺序接受具名参数——在宽松模式下，每个字段均为可选，并默认回退到 `shape_default_for_unannotated()`。一个极简注解如下：

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

……它会生成一个省略 `exposes` / `requires` 约束（`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`）、`Tier.MultiTier([Tier.Interp, Tier.Aot])`、`Foundation.ZfcTwoInacc`（默认值）、`MsfsStratum.LFnd`、`strict: false` 且 `declarations: Maybe.None` 的 Shape。

完整的严格模式 `Theorem` 声明同时提供 CVE 闭包与 `ShapeDeclarations`：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

编译器在解析期间独立校验每个字段，随后对照 cog 主体与对等注册表检查该 Shape。在 `requires` 中声明主体未行使的能力属于保守做法（当调用图闭合时，会由 `verum arch query` 作为 `dead_rights` 呈现，或对相关能力通过 `AP-017 OrphanCapability` 发出警告）；反之——主体在显式编写的 `requires` 列表之外行使了已识别的能力——则构成 [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)。

## 4. “不引入新语法”的原则 {#4-the-discipline-of-no-new-grammar}

每个原语都使用三种既有的 Verum 语法形式之一：

- **变体类型**（`type X is A | B(T) | …`）承载枚举：
  `Capability`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、
  `BoundaryInvariant`、`WireEncoding` 等。
- **记录类型**（`type X is { … }`）承载聚合体：`Boundary`、
  `ModuleShape`、`CveClosure`、`ShapeDeclarations`、`Purpose`。
- **属性**（`@arch_module(...)`、`@arch_corpus(...)`、
  `@bridge_tier(...)`、`@deterministic`、`@mtac_decision(...)`、
  `@framework(...)`、`@verify(...)`）承载附加在声明上的注解。

语言中没有 `architecture` 关键字，没有 `capability` 关键字，也没有专为架构 cog 设计的特殊 `module …` 声明形式。这项原则是*严格的*：凡是需要新增语法产生式的扩展，恰恰证明该原语不属于规范集合。

这一原则在三个方面带来回报：

1. **工具链复用。** LSP、格式化工具、解析器、类型检查器与宏展开器均无需任何特例语法规则即可处理 ATS-V 代码。
2. **渐进式迁移体验。** 代码库可以逐个 cog 增量采用 ATS-V——无需全库切换日（flag day），无需分裂解析器版本，也无需升级语言服务器。
3. **自应用（Self-application）。** ATS-V 自身的 `core.architecture.types` cog 本身也带有 `@arch_module(...)` 注解。用于校验应用代码的类型检查器同样校验 ATS-V 自身的原语，不存在任何特权逃逸通道。

## 5. 无需前置上下文阅读原语 {#5-reading-primitives-without-context}

每个原语的深度页面都是自包含的。你可以在不先阅读 [boundary](./boundary.md) 的情况下直接阅读 [capability](./capability.md)。深度页面中的所有交叉引用均指向本分类中的其他文档以及相关的 `core/` 标准库类型——绝不指向内部规范文档。

此前未接触过架构类型系统的读者按以下顺序阅读可获得最大收益：

1. **[Lifecycle](./lifecycle.md)**——CVE 七符号分类体系。
   Lifecycle 是最简单的原语，也是代码审查中最常涉及的原语。
2. **[Capability](./capability.md)**——一等“权限”类型。
   Capability 是架构权限的基本单元，并在组合过程中保持守恒。
3. **[Shape](./shape.md)**——聚合体。一旦熟悉了 Lifecycle 与
   Capability，`ModuleShape` 的其余字段便一目了然。
4. **[Foundation](./foundation.md)**——元理论画像。
   对于混合多个证明语料库的团队尤为重要。
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)**——
   执行位置与逻辑可容许定位。多数 cog 使用默认值（`MultiTier([Interp, Aot])` 或 `Aot`、`LFnd`）；这两者主要在跨层级桥接与证明语料库分层时发挥作用。
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)**——
   跨 cog 通信的规范。多数 cog 采用合理的默认值；它们在多 cog 项目中起到关键支撑作用。

## 6. 示例解析原则 {#6-the-discipline-by-example}

下面通过一个小型完整示例展示各原语如何相互咬合。假设我们有一个支付结算 cog，其架构意图如下：

- *定理级（Theorem-class）*制品（关键支撑，具备完整 CVE 闭包以及已声明的 `Purpose` / `CognitiveSubstrate`）。
- 需要读取账本数据库、写入结算记录、通过出站 gRPC 与欺诈检测器通信，并读取日志与配置，同时向上游调用方提供结算持久化能力。
- 与 `payment.fraud` 和 `payment.audit` 组合。
- 在 ZFC + 2-inacc 基础、分层 `LFnd` 下运行于 AOT Tier 1。

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

ATS-V 阶段将其解析为八项相互咬合的义务：

1. **Lifecycle**——声明为 `[T]` Theorem；完整 CVE 闭包为必填项（`AP-010`），且在严格模式下必须声明 `Purpose`（`AP-037`）与 `CognitiveSubstrate`（`AP-038`）。
2. **Foundation**——证明语料库使用 `ZfcTwoInacc`；对 HoTT 或 Cubical 的跨基础引用需要函子桥接（`AP-005`、`AP-026`）。
3. **Stratum**——落位于 `LFnd`；声明 `LAbs` 会被无条件拒绝（`AP-011 AbsoluteBoundaryAttempt`）。
4. **Tier**——主体面向 AOT Tier 1；不兼容的对等层级会触发 `AP-004 TierMixing`（`@bridge_tier(...)` 解析器已存在于 `verum_kernel::arch_parse`，但 `check_tier_mixing` 目前尚未查阅 `@bridge_tier` 来抑制不匹配）。
5. **Capability `requires`**——锚定主体允许行使的能力（账本读取、结算写入、出站 gRPC、日志、配置）。主体在 `requires` 之外行使任何已识别的能力都将触发 `AP-001 CapabilityEscalation`。
6. **Capability `exposes`**——声明向参与组合的对等方提供的能力表面（`B.requires ⊆ A.exposes`，在 `verum_kernel::arch_composition` 与内核探针中由 `AP-018 MissingHandoff` 强制执行；目前尚未接入 `phase_ats_v`）；它不会放宽主体自身的权限。
7. **Boundary 不变量**——声明全有或全无（all-or-nothing）语义、认证优先处理以及背压遵守（`AP-012 InvariantViolation` 与 `AP-014 UnauthenticatedCrossing` 位于 `verum_kernel::arch_anti_pattern`，当前通过 `arch_probe` / 单元测试驱动，而非由 `phase_ats_v` 的函数体遍历填充）。
8. **Composition**——声明指向 `payment.fraud` 与 `payment.audit` 的出站对等边，以供对等生命周期序关系检查（`AP-009` / `AP-024`）与对等基础兼容性检查（`AP-005` / `AP-019`）；环检测（`AP-003`）在 `verum audit --arch-corpus` 中针对已解析的 `mount` 边运行（目前尚未从 `phase_ats_v` 中的 `composes_with` 接入）。

这些义务均位于类型系统之中。ATS-V 阶段会连同普通类型错误一起，为每一项违规发出稳定的 `ATS-V-AP-NNN` 诊断信息。

## 7. 各原语如何接入系统其余部分 {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| 原语 | 连接至…… |
|------|----------|
| **Capability** | 属性系统（`PropertySet`）、上下文系统（`using [...]`）、基于行的能力推断（`verum arch query`）以及[三条正交轴](../orthogonality.md)。 |
| **Boundary** | 线缆编码（`core.encoding`）、背压（`core.runtime`）与认证（`core.security`）。 |
| **Composition** | 模块系统（`mount`）、`core.architecture.composition` 以及 cog 包依赖（`verum package`）。 |
| **Lifecycle** | CVE（[七符号体系](../cve/seven-symbols.md)）、审计报告与证明语料库演进成熟。 |
| **Foundation** | 框架公理清单（`verum audit --framework-axioms`）、基础理论分类（`verum audit --foundation-profiles`）与证明导出。 |
| **Tier** | VBC 字节码 + LLVM AOT + GPU 流水线；`verum run --interp` 与 `--aot`。 |
| **Stratum** | 逻辑可容许性（`AP-011`）与 [MSFS 坐标](../../verification/msfs-coord.md)规范。 |
| **Shape** | 聚合载体——由 `verum arch check`、`verum arch query`、`verum inspect` 以及每一项 ATS-V 审计门禁消费。 |

每项连接都在对应的深度页面中详述。

## 8. ATS-V 注解*不是*什么 {#8-what-ats-v-annotation-is-not}

以下几点澄清有助于避免常见误读：

- **`@arch_module(...)` 不是运行时权限系统。** 它是一种*类型*——对照主体与对等图进行检查的静态架构规范。运行时依赖装配是[上下文系统](../../language/context-system.md)的职责。
- **`ModuleShape` 没有逐次调用的运行时表示。** 编译器在编译期静态检查 `Shape`，带来零运行时派发开销。为了支持无源码的供应链审计，AOT 二进制文件会嵌入一个只读的 `VERUM_SHAPE_MANIFEST_v1` JSON 清单，可通过 `verum inspect <binary> [--json]` 读取。
- **过度声明 `requires` 是保守做法，而非越权升级错误。** *声明不足*（主体在显式编写的 `requires` 列表之外使用了 X）才会触发 `AP-001`。当调用图闭合后，过度声明的未使用条目会在 `verum arch query` 中作为 `dead_rights` 呈现（并且相关的未使用能力会通过 `AP-017` 发出警告）。
- **`requires: []` 不等于省略 `requires`。** 显式空列表会将主体约束为零所需能力（`capability_fields.requires == true`）；省略 `requires` 则保持主体不受约束（`capability_fields.requires == false`）。相比之下，`composes_with: []` 仅表示不声明任何出站组合对等方。

## 9. 交叉引用 {#9-cross-references}

- [Capability——一等可能性](./capability.md)
- [Boundary——类型化的跨 cog 通信](./boundary.md)
- [Composition——cog 组合代数](./composition.md)
- [Lifecycle——CVE 七符号分类体系](./lifecycle.md)
- [Foundation——元理论画像](./foundation.md)
- [Tier——执行位置](./tier.md)
- [Stratum——逻辑可容许分层](./stratum.md)
- [Shape——聚合载体](./shape.md)
- [CVE——构造性 / 可验证 / 可执行原语](./cve.md)
- [Corpus——跨 cog 原语](./corpus.md)
- [三条正交轴](../orthogonality.md)——能力 vs 属性 vs 上下文。
- [反模式总览](../anti-patterns/overview.md)——ATS-V 跨五个谱带检测的四十六种规范缺陷（`AP-001`..`AP-046`）。
- [审计协议](../audit-protocol.md)——如何运行消费 Shape 的审计门禁。
