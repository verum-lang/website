---
sidebar_position: 1
title: "八大架构原语"
description: "Capability、Boundary、Composition、Lifecycle、Foundation、Tier、Stratum、Shape——构成 ATS-V 的八个 Verum 原生原语。"
slug: "/zh/docs/architecture-types/primitives"
locale: "zh"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "c24da45f2987ce5d"
---

# 架构原语 {#the-architectural-primitives}

Verum 架构类型系统（Architectural Type System for Verum，简称 ATS-V）不引入任何外来概念。每一项架构声明——能力（capability）、边界（boundary）、生命周期（lifecycle）、组合约束（composition discipline）——均使用*现有的 Verum 语法*表达：变体、记录、属性与协议。下文列出的原语即其规范词汇表。

前八个（单 cog 原语）描述单个 cog 的架构意图。第九个（CVE）用于 cog 自证其可构造（Constructive）/ 可验证（Verifiable）/ 可执行（Executable）解除证明（discharge）。第十个（Corpus）覆盖任何单个 cog 均无法独自证明的跨 cog 属性。

本页为导览。每个原语都在下表中链接了各自的深度文档；初次接触 ATS-V 的读者建议按顺序阅读本页，随后再依自身工作需要按顺序查阅各深度文档。

## 1. 原语一览 {#1-the-primitives-at-a-glance}

### 单 cog 原语 {#per-cog-primitives}

| # | 原语 | Verum 语法载体 | 它回答的问题 | 深度解析 |
|---|------|----------------|--------------|----------|
| 1 | **Capability** | `type Capability is …`（变体） | 该 cog 可以*做什么*？ | [详情](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }`（记录） | 什么跨越 cog 边界，以及如何跨越？ | [详情](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | 还有哪些其他 cog 可以合法地与本 cog 组合？ | [详情](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …`（变体） | 该制品处于哪个 CVE 阶段？ | [详情](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …`（变体） | 哪个元理论画像承载证明语料库？ | [详情](./foundation.md) |
| 6 | **Tier** | `type Tier is …`（变体） | 这段代码在何处执行？ | [详情](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …`（变体） | 属于哪个模块化分层基础（MSFS）层级？ | [详情](./stratum.md) |
| 8 | **Shape** | `type Shape is { … }`（记录） | 聚合载体——`Shape` *就是*架构指纹。 | [详情](./shape.md) |

### 解除证明认证原语 {#discharge-attestation-primitive}

| # | 原语 | Verum 语法载体 | 它回答的问题 | 深度解析 |
|---|------|----------------|--------------|----------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | cog 如何证明其可构造 / 可验证 / 可执行解除证明？ | [详情](./cve.md) |

### 跨 cog 原语 {#cross-cog-primitive}

| # | 原语 | Verum 语法载体 | 它回答的问题 | 深度解析 |
|---|------|----------------|--------------|----------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | 整个 *cog 依赖图*合在一起呈现何种面貌？ | [详情](./corpus.md) |

## 2. 聚合体——`Shape` {#2-the-aggregate-shape}

每个 cog 都通过 `@arch_module(...)` 属性声明其架构意图。编译器将该属性读取为一个 `Shape` 值——这是一个记录类型，其字段包含八大原语中的七个，外加一个严格模式标志与一个 CVE 闭包三元组：

```verum
public type Shape is {
    exposes:        List<Capability>,
    requires:       List<Capability>,
    preserves:      List<BoundaryInvariant>,
    consumes:       List<Text>,                  // 资源标签列表
    at_tier:        Tier,
    foundation:     Foundation,
    stratum:        MsfsStratum,
    cve_closure:    CveClosure,
    lifecycle:      Lifecycle,
    composes_with:  List<Text>,
    strict:         Bool,
};
```

`Shape` 是 cog 的架构类型。具有相同 `Shape` 的两个 cog 在架构上可互换；具有不同 `Shape` 的两个 cog 则需要显式函子桥接（functor-bridge）才能组合（参见 [composition](./composition.md)）。

## 3. `@arch_module` 如何映射为 `Shape` {#3-how-archmodule-reads-onto-shape}

该注解支持灵活的字段顺序——每个字段均为可选，并会回退到合理的无操作（no-op）默认值。一个极简注解如下：

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

……它会展开为一个 `exposes` / `requires` 为空、`Tier.Aot`、`Foundation.ZfcTwoInacc`（默认值）、`MsfsStratum.LFnd` 且 `strict: false` 的 `Shape`。完整形式如下：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Some("explicit_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module my_app.fetcher;
```

编译器先独立校验每个字段，随后再结合 cog 主体校验其*组合*。声明了 `Capability.Network(Tcp, Outbound)` 但主体并未实际使用它是被允许的（过度声明是保守做法）；反之——主体发起了网络调用但显式 `requires` 列表遗漏了它——则构成 [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)。

## 4. “不引入新语法”的原则 {#4-the-discipline-of-no-new-grammar}

每个原语都使用三种既有的 Verum 语法形式之一：

- **变体类型**（`type X is A | B(T) | …`）承载枚举：
  `Capability`、`Lifecycle`、`Foundation`、`Tier`、`MsfsStratum`、
  `BoundaryInvariant`、`WireEncoding` 等。
- **记录类型**（`type X is { … }`）承载聚合体：`Boundary`、
  `Shape`、`CveClosure`。
- **属性**（`@arch_module(...)`、`@framework(...)`、`@verify(...)`）
  承载附加在声明上的注解。

语言中没有 `architecture` 关键字，没有 `capability` 关键字，也没有专为架构 cog 设计的特殊 `module …` 声明形式。这项原则是*严格的*：凡是需要新增语法产生式的扩展，恰恰证明该原语不属于规范集合。

这一原则在三个方面带来回报：

1. **工具链复用。** LSP、格式化工具、解析器、类型检查器与宏展开器均无需任何特例逻辑即可处理 ATS-V 代码。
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
   Capability，`Shape` 的其余字段便一目了然。
4. **[Foundation](./foundation.md)**——元理论画像。
   对于混合多个证明语料库的团队尤为重要。
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)**——
   执行位置与 MSFS 定位。多数 cog 使用默认值（`Aot`、`LFnd`）；这两者主要在跨层级 FFI 与证明语料库迁移时发挥作用。
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)**——
   跨 cog 通信的规范。多数 cog 采用合理的默认值；它们在多 cog 项目中起到关键支撑作用。

## 6. 示例解析原则 {#6-the-discipline-by-example}

下面通过一个小型完整示例展示八大原语如何相互咬合。假设我们有一个支付处理 cog，其架构意图如下：

- *定理级（Theorem-class）*制品（关键支撑、经过完整证明）。
- 读取账本状态，写入结算记录。
- 通过出站 gRPC 与欺诈检测器通信。
- 仅与同一安全边界内的 cog 组合。
- 在 ZFC + 2-inacc 基础、MSFS 分层 `LFnd` 下运行于 AOT Tier 1。

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    strict:        true,
)
module payment.settlement;
```

ATS-V 阶段将其解析为八项义务：

1. **Lifecycle**——主体已完整证明；每个公开函数都应标注 `@verify(certified)`。
2. **Foundation**——证明语料库使用 ZFC + 2-inacc；跨引用至 HoTT 或 Cubical 需要函子桥接。
3. **Stratum**——落位于 `LFnd`；未经过分层可容许性检查，该 cog *不得*提及 `LAbs` 类型的对象。
4. **Tier**——主体生成适配 AOT 的代码；混合执行层级的调用点会被标记。
5. **Capability exposes**——读取账本、写入结算、发起出站 gRPC。主体执行的*任何其他操作*都将构成 AP-001 违规。
6. **Capability requires**——在运行时上下文中需要 Logger 与 Clock 提供方。
7. **Boundary 不变量**——每个公开函数都必须保持全有或全无（all-or-nothing）语义，必须在首字节前完成认证，并且必须遵守背压信号。
8. **Composition**——仅允许 `payment.fraud` 与 `payment.audit` 导入本 cog。来自其他 cog 的导入*即便值类型完全匹配*也属于架构错误。

这八项义务均内建于类型系统之中。类型检查器针对每项违规输出稳定的 RFC 编号诊断信息，不存在单独的“架构评审”步骤。

## 7. 各原语如何接入系统其余部分 {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| 原语 | 连接至…… |
|------|----------|
| **Capability** | 属性系统（`PropertySet`）、上下文系统（`using [...]`）以及[正交性](../orthogonality.md)文档。 |
| **Boundary** | 线缆编码（`stdlib/encoding`）、背压（`stdlib/runtime`）、认证（`stdlib/security`）。 |
| **Composition** | 模块系统（挂载）、cog 包注册表（`tooling/cog-packages`）。 |
| **Lifecycle** | CVE（[七符号体系](../cve/seven-symbols.md)）、审计报告、证明语料库迁移。 |
| **Foundation** | 框架公理清单（`verum audit --framework-axioms`）、证明导出。 |
| **Tier** | VBC（Verum 字节码）+ LLVM AOT 流水线；`verum run --interp` 与 `--aot`。 |
| **Stratum** | [MSFS 坐标](../../verification/msfs-coord.md)规范。 |
| **Shape** | 聚合载体——被每一项审计门禁引用。 |

每项连接都在对应的深度页面中详述。

## 8. ATS-V 注解*不是*什么 {#8-what-ats-v-annotation-is-not}

以下几点澄清有助于避免常见误读：

- **`@arch_module(...)` 不是权限系统。** 它是一种*类型*——关于 cog 自身能力的静态描述。运行时权限强制执行是[上下文系统](../../language/context-system.md)的职责。
- **`Shape` 不是运行时对象。** 编译器在架构类型检查完成后会擦除 `Shape`。除非显式通过 `@embed_shape(...)` 启用，否则生产二进制文件不会携带任何架构元数据。
- **过度声明能力并非错误。** 保守声明始终被允许；*声明不足*（主体执行了 X 但 Shape 未列出 X）才是错误。这种不对称性与 `unsafe` 及 Tier 0 引用中的所有权规则如出一辙。
- **`composes_with: []` 不等于省略 `composes_with`。** 显式空列表是最严格的组合声明：*任何其他 cog 都不得导入本 cog*。省略组合字段则是*宽松*默认值：在满足能力/边界检查的前提下允许导入。

## 9. 交叉引用 {#9-cross-references}

- [Capability——一等可能性](./capability.md)
- [Boundary——类型化跨 cog 通信](./boundary.md)
- [Composition——cog 组合代数](./composition.md)
- [Lifecycle——CVE 七符号分类体系](./lifecycle.md)
- [Foundation——元理论画像](./foundation.md)
- [Tier——执行位置](./tier.md)
- [Stratum——MSFS 模空间分层](./stratum.md)
- [Shape——聚合载体](./shape.md)
- [三条正交轴](../orthogonality.md)——能力 vs 计算属性 vs 上下文。
- [反模式总览](../anti-patterns/overview.md)——ATS-V 检测的四十种规范缺陷（32 种基础反模式 + 8 种 CVE 表述规范带）。
- [审计协议](../audit-protocol.md)——如何运行消费 Shape 的审计门禁。
