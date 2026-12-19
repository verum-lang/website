---
sidebar_position: 1
title: "架构即类型（ATS-V）"
description: "Verum 的架构类型系统——将架构本身打造为带类型的、由编译器检查的制品。八大原语、四十种反模式、双受众表层。"
slug: "/zh/docs/architecture-types"
locale: "zh"
canonicalId: "architecture-types/index"
canonicalSha256: "93ecbf401ea0b9e9"
---

# 架构即类型（ATS-V） {#architecture-as-types-ats-v}

**Verum 架构类型系统（ATS-V，Architectural Type System for Verum）**是将架构意图——*谁可以做什么、跨越哪条边界、遵循何种纪律*——从散文文档提升至类型系统中的框架。架构图只是某个时间点上的静态截图；而 ATS-V `Shape` 则是随代码一同流转、由编译器检查的契约义务。

本页面是整个专题的概念入口。它介绍了八大原语、它们的组合纪律、规范的反模式目录，以及 ATS-V 所提供的双受众表层（面向开发者的人体工程学体验 + 面向审计员的严谨规范）。

## 1. 漂移问题 {#1-the-drift-problem}

每一个长期演进的系统都携带着两份架构制品：

- **地图（map）** —— 架构图（C4 / UML / ArchiMate）、散文式的 README、白板草图。
- **疆域（territory）** —— 实际运行的代码：函数签名、模块边界、运行时能力、已部署的二进制文件。

一旦团队交付上线，两者便立刻开始发生漂移。地图总是滞后于重构；重构会破坏地图所固化的不变量；代码库最终成为唯一的权威来源，但代码库本身并不讲述它*为何*被塑造成这副模样。评审者不得不借助 grep、blame 和口耳相传的部落记忆来拼凑设计意图。

ATS-V 通过**将地图坍缩进疆域**来彻底消除漂移。架构意图使用与普通类型完全相同的表层语法来表达——变体、记录、协议、属性——并由检查 `Int + Int : Int` 的同一个编译器负责检查。真实来源有且仅有一个，那就是代码本身。

## 2. 八大架构原语 {#2-the-eight-architectural-primitives}

每一个 ATS-V 注解都由八大原语构建而成，且全部通过既有的 Verum 语法表达。它们没有引入任何新的文法产生式：语言中已有的变体、记录、协议与属性承载了全部表达力。

| 原语 | 载体 | 回答的问题 |
|------|------|------------|
| **[Capability（能力）](./primitives/capability.md)** | `type Capability is …`（变体） | 该 cog *允许做什么*？ |
| **[Boundary（边界）](./primitives/boundary.md)** | `type Boundary is { … }`（记录） | 什么数据跨越该 cog 的边界，以及在何种纪律下跨越？ |
| **[Composition（组合）](./primitives/composition.md)** | `composes_with: List<Text>` | 哪些其他 cog 可以合法地与当前 cog 组合？ |
| **[Lifecycle（生命周期）](./primitives/lifecycle.md)** | `type Lifecycle is …`（变体） | 该制品处于哪个成熟度阶段？ |
| **[Foundation（基础公理集）](./primitives/foundation.md)** | `type Foundation is …`（变体） | 证明语料库驻留在哪种元理论配置中？ |
| **[Tier（执行层级）](./primitives/tier.md)** | `type Tier is …`（变体） | 该代码在何处执行？ |
| **[Stratum（逻辑层阶）](./primitives/stratum.md)** | `type MsfsStratum is …`（变体） | 它占据哪一个逻辑可采纳层阶（构造性 → 经典 → +反射 → 绝对）？ |
| **[Shape（形态）](./primitives/shape.md)** | `type Shape is { … }`（记录） | 聚合载体 —— 一个 `Shape` *就是*一个带类型的架构指纹。 |

cog（编译单元）通过在其 `module …;` 语句上标注 `@arch_module(...)` 属性来声明自己的 `Shape`。

### 极简形式 {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
    strict:     true,
)
module my_app.fetcher;
```

编译器将其视为一项义务。每一条声明——*我对外暴露此项能力、我依赖那项能力、我保持这些边界不变量、我运行于该层级、我的证明语料库立足于此基础公理集*——都会针对实际的代码主体以及周围的 cog 图进行校验。

### 生产级形式 {#production-grade-form}

生产环境中的 cog 通常还会在 `declarations:` 字段下包含 [CVE 原语](./primitives/cve.md)，并为高频出现的形态配备符合人体工程学的能力构造辅助函数：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types".to_text(),
        "core.architecture.anti_patterns".to_text(),
    ],
    declarations:  ShapeDeclarations {
        purpose: Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway".to_text(),
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Some(ExecutabilitySense.CurrentExecution),
        self_reference: Some(SelfReferenceWitness {
            operator:    "registry.publish(registry-cog)".to_text(),
            fixed_point: "the registry republishing itself".to_text(),
            fixpoint_class: FixpointClass {
                category:           FixpointCategory.CompleteMetricSpace,
                endomorphism_class: EndomorphismClass.Contracting,
                theorem:            FixpointTheorem.Banach,
            },
        }),
    },
)
module verum_registry.http.handlers.publish;
```

**关键字段摘要**（深入解析请参阅[原语概览](./primitives/overview.md)）：

| 字段 | 类型 | 查阅位置 |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | 单 cog 原语 | [foundation](./primitives/foundation.md)、[stratum](./primitives/stratum.md)、[lifecycle](./primitives/lifecycle.md)、[tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | 能力列表 + 边界不变量 | [capability](./primitives/capability.md)、[boundary](./primitives/boundary.md) |
| `composes_with` | 组合图边 | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | CVE 认证表层 | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` | 逐维度核销引用（strict 模式必填） | [cve](./primitives/cve.md)、[audit-protocol](./audit-protocol.md) |
| `strict: Bool` | 该 cog 是否强制要求完整的 CVE 闭包存在性 | [audit-protocol](./audit-protocol.md) §3 |

## 3. 架构类型检查 —— 编译器的工作方式 {#3-architectural-type-checking-what-the-compiler-does}

常规类型检查器问的是：*流入这个槽位的值是否具有正确的类型？* 架构类型检查器在更高一个层级提出同样的问题：*流入这个组合槽位的 cog 是否具有正确的 Shape？*

这项检查是结构性的，而非名义性的。如果 cog A 的 `Shape.exposes` 包含 `Read(ResourceTag.Database("ledger"))`，而 cog B 的 `Shape.requires` 列出了 `Read(ResourceTag.Database("ledger"))`，那么 B 就可以从 A 导入。如果 A 仅暴露了 `Read(ResourceTag.Database("audit"))`，该导入会在编译期被拒绝——*并非*在值类型层面拒绝（只要值类型匹配，B 在语法上仍可调用 A 的函数），而是在架构 Shape 层面拒绝。诊断信息会携带稳定的 RFC 编码（`ATS-V-AP-001`、`ATS-V-AP-005` 等），并按名称指向这两个 cog。

架构不匹配会通过与普通类型错误完全相同的基础设施呈现——相同的源码跨度指针、相同的 LSP 集成、相同的 `verum check` 工作流。架构不再是一个独立的评审步骤；它已成为编译器的一部分。

该阶段会在**每一条解析模块的路径上**运行——`verum check`、`verum build`、`verum run`，无论是单文件模式还是工程模式——只要模块声明一经存在就会触发。格式错误的 `@arch_module(...)` 本身就是一项编译错误，绝不会静默放过：未知字段（`UnknownField`，附带拼写建议）、未知枚举值（`UnknownVariant` —— 例如 `{LFnd, LCls, LClsTop, LAbs}` 之外的层阶），或缺失的必填参数，都会准确指出解析器无法接受的具体内容。完全没有 `@arch_module(...)` 的模块会空真通过——标注是自愿启用的，但对你所标注内容的裁决绝不妥协。

## 4. 四十种反模式目录 {#4-the-forty-anti-pattern-catalog}

上述检查只是地基；在此之上，ATS-V 叠加了一套规范的架构缺陷目录，每一项都以精化级谓词的形式注册。截至当前版本，该目录包含四十个条目，划分为四个谱带：

- **能力 / 组合核心（AP-001 .. AP-010）** —— 能力越权升级、能力泄漏、依赖环、层级混用、基础公理漂移、语域混杂、事务/资源跨界、生命周期回退、CVE 闭包完整性。参见[经典反模式](./anti-patterns/classical.md)。

- **边界 / 生命周期 / 能力本体论（AP-011 .. AP-026）** —— 层阶可采纳性、边界不变量、线协议编码、身份认证、确定性测试纪律、线性/仿射/相关能力风味、持久化与时间边界契约、传递性生命周期、声明与实现体漂移、基础公理与内容对齐。参见[边界 / 生命周期 / 能力本体论反模式](./anti-patterns/articulation.md)。

- **模态-时序（AP-027 .. AP-032）** —— 时序不一致、反事实脆弱性、遗漏伴随、泛性质违背、幻象演化、Yoneda 不等价重构。参见[模态-时序反模式](./anti-patterns/mtac.md)以及完整的 [MTAC 原语集](../verification/msfs-coord.md)。

- **CVE 表达卫生（AP-033 .. AP-040）** —— 将 [CVE 架构](./cve/overview.md)中的承重概念操作化：使用已撤回引用、无成熟计划的假设、成熟语料库中的解释占位、观察者冒充、无界审计、隐式基底、锚定过度延伸、缺乏算子+不动点的自指。参见 [CVE 表达卫生谱带](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)。

每一种反模式均公开以下四项要素：

1. **稳定的 RFC 编码**（`ATS-V-AP-NNN`）—— 即使散文解释经过重写，该编码也永不改变。
2. **精化谓词** —— 触发该模式的形式化条件。
3. **规范示例** —— 复现该缺陷的最小合成 Shape，用作回归锚点。
4. **修复方案** —— 消除该缺陷的具体代码转换方法。

完整目录可通过 `verum audit --arch-discharges` 枚举，因此它属于语料库外部接口的一部分，而非编译器内部私有实现细节。

## 5. CVE 对齐 —— 可构造性 / 可验证性 / 可执行性 {#5-the-cve-alignment-constructive-verifiable-executable}

ATS-V 的 `Lifecycle` 原语承载着 **CVE 七符号规范分类法**：

| 符号 | 变体 | 可构造性 | 可验证性 | 可执行性 |
|------|------|----------|----------|----------|
| `[T]` | `Theorem(since)` | 是 | 是 | 是 |
| `[D]` | `Definition` | 是 | 平凡 | 是 |
| `[C]` | `Conditional(conds)` | 有条件 | 有条件 | 有条件 |
| `[P]` | `Postulate(citation)` | 是 | 外部 | 是 |
| `[H]` | `Hypothesis(confidence)` | 部分 | 缺失 | 缺失 |
| `[I]` | `Interpretation(reason)` | 缺失 | 缺失 | 缺失 |
| `[✗]` | `Retracted(reason, repl)` | 不适用（已撤回） | — | — |

CVE 是 Verum 应用于每一个命题的*通用正确性框架*，而不仅仅用于架构。函数体具有 CVE 类型：*它是否携带构造器（C）、是否允许检验（V）、是否归约为可执行代码（E）？* 定理陈述具有 CVE 类型。架构 Shape 同样具有 CVE 类型。这七个符号构成了横切全系统的分类体系，使审计员能够按符号准确枚举出哪些槽位已经成熟（`[T]`/`[D]`），哪些仍欠缺核销（`[H]`/`[I]`）。

完整的 CVE 框架——三个维度、七种配置、七个层级 L0..L6——分别记录在以下文档中：

- [CVE —— 三个维度](./cve/three-axes.md) —— 作为正交维度的可构造性、可验证性与可执行性。
- [CVE —— 七种配置](./cve/seven-configurations.md) —— 基于这三个维度的真值表及每个单元格的含义。
- [CVE —— 七个规范符号](./cve/seven-symbols.md) —— Lifecycle、审计报告及双受众表层中使用的规范符号分类法。
- [CVE —— 七个层级](./cve/seven-layers.md) —— 从 L0（对象）到 L6（反哲学），以及为何 ATS-V 的内部子层 L0..L7 仅居留于 CVE-L4。
- [表达卫生](./cve/articulation-hygiene.md) —— CVE-L6 语域禁止纪律。

## 6. 三个正交维度 —— Capability、Property、Context {#6-three-orthogonal-axes-capability-property-context}

Verum 承载着三个极易被混淆的独立维度。ATS-V 将这种正交性显式化并使其可检查。

| 维度 | 载体 | 阶段 | 开销 | 追踪内容 |
|------|------|------|------|----------|
| **Capability（能力）** | `@arch_module(requires: …, exposes: …)`、`Capability` 枚举 | 编译期架构检查 | 0 ns | 该 cog *被允许*做什么 |
| **Property（计算属性）** | `PropertySet`（Pure / IO / Async / Fallible / Mutates / …） | 编译期函数类型检查 | 0 ns | 函数*主体*实际上做了什么 |
| **Context（上下文系统）** | `using [Database, Logger, Clock]` | 运行时依赖注入 | ~5–30 ns 查找 | 函数*此刻*需要哪些提供者 |

这三者可以自由组合。一个函数可以同时：

- 带有能力类型 `[Capability.Network(Tcp, Outbound)]`（在架构上*允许*打开 TCP 连接）。
- 带有计算属性 `{Async, Fallible, IO}`（其函数体实际上执行了可能失败的异步 I/O）。
- 要求上下文 `using [Logger, MetricsSink]`（运行时必须注入这些提供者）。

拥有能力却*没有*对应的计算属性，会构成 [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001)。拥有计算属性却*没有*对应的上下文，说明函数规范欠缺，类型检查器会在调用点拒绝它。拥有上下文却*没有*对应的能力，则是架构边界处的 [`AP-005 FoundationDrift`](./anti-patterns/classical.md#ap-005) 候选缺陷。

完整讨论请参阅[三个正交维度](./orthogonality.md)。

## 7. 双受众表层 {#7-the-dual-audience-surface}

ATS-V 同时面向两类受众，且它生成的每一个制品都会同时面向两者呈现：

**开发者表层** —— 精炼、符合人体工程学、可选标注。

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

该注解在数秒内即可读完。当代码主体匹配时，编译器不会发出任何诊断；开发者无需重复填写任何已经能够从导入和导出中推断出的信息。

**审计员表层** —— 详尽、机器可读、强制产出。

```bash
$ verum audit --arch-discharges     # 40 种反模式 × 所有已标注 cog
$ verum audit --counterfactual      # 若移除某个原语会发生什么变化？
$ verum audit --adjunctions         # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel # 两个独立内核意见一致
$ verum audit --reflection-tower    # 序数索引的元可靠性
$ verum audit --bundle              # 当前门禁执行诊断；不作汇总证明断言
```

审计员看到的是稳定的 RFC 编码、引用文献、传递性证明图依赖以及框架公理清单——而开发者无需手工维护其中任何一项。同一份源码生成这两种视图。

详细布局载于[双受众表层](./dual-audience.md)；所有审计门禁编目于[审计协议](./audit-protocol.md)。

## 8. 超越静态检查 —— 模态与反事实推理 {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V 不仅是一个静态形态检查器。它还搭载了多个作用于架构图的推理引擎：

- **[模态-时序架构演算（MTAC）](./mtac.md)** —— 用于探讨架构决策*何时*做出、由*谁*观察以及在*何种模态*下成立的原语。六种模态算子（□ / ◇ / before / after / counterfactually / intentionally）与五种规范观察者角色（Architect、Auditor、Developer、Operator、Adversary）组合，用以表达诸如“此能力*仅*在引导阶段可用，且*仅*对 Operator 角色开放”之类的契约义务。

- **[反事实推理引擎](./counterfactual.md)** —— 一个非破坏性求值器，用于回答关于架构图的*“如果……会怎样？”*问题。移除某个原语、更改一个 Foundation、将一个 `[H]` 提升为 `[T]` —— 该引擎会报告哪些不变量在两种情景下均成立（`HoldsBoth` —— 稳定）、仅在基准情景成立（`HoldsBaseOnly` —— 回退）、仅在变体情景成立（`HoldsVarOnly` —— 改进），或两者均不成立（`HoldsNeither` —— 根本不稳定）。反事实报告是一等制品；它拥有带 Schema 版本号的 JSON 形式，适合在审计编年史中长期存档。

- **[伴随分析器](./adjunctions.md)** —— 识别设计图中的四种规范伴随（Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken）。每个实例都附带一份保持/增益清单，说明在此次迁移中有哪些不变量得以守恒、哪些义务被解除。

## 9. 自应用 —— ATS-V 为自身定型 {#9-self-application-ats-v-types-itself}

按照*无外部概念（no-foreign-concepts）*纪律，ATS-V 本身就是一个 Verum cog：`core.architecture.types` 声明了自己的 `@arch_module(...)` 注解。`Capability`、`Boundary`、`Lifecycle`、`Shape` 等类型定义均写在 `.vr` 文件中，并由同一个类型检查器加以验证。这里没有任何特权逃生通道。如果 ATS-V 类型系统拒绝某个 Shape，那么属于其自身实现的 Shape 同样在受检之列。

这不仅仅是美学追求。自应用正是检验 ATS-V 原语是否完备的*试金石*。一个连 ATS-V 自身都需要、却无法用其自身表层语法表达的原语，按构造就不属于规范原语集合。

关于形式化自证明，请参阅[自应用](./self-application.md)。

## 10. 本章内容导览 {#10-what-this-section-contains}

本栏目从这篇概览出发，展开为以下若干篇详实的文档。每一篇都自成体系——你可以从其中任意一篇开始阅读，并沿着内部交叉引用回到其他篇章。

```text
architecture-types/
├── index.md                         (本页)
│
├── primitives/
│   ├── overview.md                  · 八大原语综述
│   ├── capability.md                · 一等可能性
│   ├── boundary.md                  · 跨 cog 的类型化通信纪律
│   ├── composition.md               · cog 组合代数
│   ├── lifecycle.md                 · CVE 七符号分类法
│   ├── foundation.md                · 元理论配置
│   ├── tier.md                      · 执行位置部署
│   ├── stratum.md                   · 逻辑可采纳层阶
│   └── shape.md                     · 聚合载体
│
├── cve/
│   ├── overview.md                  · 通用正确性框架
│   ├── three-axes.md                · C / V / E 维度
│   ├── seven-configurations.md      · 真值表语义
│   ├── seven-symbols.md             · 规范符号分类法
│   ├── seven-layers.md              · L0 .. L6 分层体系
│   └── articulation-hygiene.md      · CVE-L6 自应用纪律
│
├── anti-patterns/
│   ├── overview.md                  · 目录一览
│   ├── classical.md                 · AP-001 .. AP-009
│   ├── articulation.md              · AP-010 .. AP-018
│   ├── coherence.md                 · AP-019 .. AP-026
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context —— 三个维度
├── mtac.md                          · 模态-时序架构演算
├── counterfactual.md                · 反事实推理引擎
├── adjunctions.md                   · 规范架构伴随
├── audit-protocol.md                · 语料库审计工作流
├── dual-audience.md                 · 开发者表层 vs 审计员表层
├── self-application.md              · 由 ATS-V 自身标注的 ATS-V
├── operationalisation.md            · 纯数据辅助函数与可靠性锚定检验
├── red-team.md                      · 对抗性威胁建模 —— 十种攻击向量及其封堵
└── cross-side-pin.md                · 内核 ↔ Verum 对齐纪律
```

Verum 侧的 `core/architecture/` 库包含十一个 cog 文件，用于向用户暴露可操作的 ATS-V 层：`types.vr`、`capability_ontology.vr`、`anti_patterns.vr`、`mtac.vr`、`counterfactual.vr`、`adjunction.vr`、`yoneda.vr`、`composition.vr`、`corpus.vr`、`phase.vr` 和 `parse.vr`。每个文件都提供其类型定义、辅助函数以及通往 `crates/verum_kernel/src/arch*.rs` 中内核侧对应实现的 `@kernel_discharge(...)` 公理桥接。完整目录请参阅[操作化](./operationalisation.md)，保持两侧步调一致的对齐保证请参阅[跨侧锚定](./cross-side-pin.md)。

初涉架构类型的读者可以沿着这条路径阅读：**[primitives/overview](./primitives/overview.md) → [lifecycle](./primitives/lifecycle.md) → [anti-patterns/overview](./anti-patterns/overview.md) → [orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**。具备验证工程背景的读者则可能更倾向于：**[CVE/overview](./cve/overview.md) → [primitives/foundation](./primitives/foundation.md) → [mtac](./mtac.md) → [counterfactual](./counterfactual.md)**。

## 11. ATS-V 在 Verum 整体蓝图中的位置 {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V 是 Verum 所承载的三个相互交汇的类型系统维度之一：

- **值类型系统** —— 带有精化类型、依赖类型、线性类型与行多态的 Hindley-Milner 系统。记录于[语言 → 类型系统](/zh/docs/architecture-types)。
- **验证阶梯** —— 从 `runtime` 直至 `certified` 的九种语义策略，以及按策略划分的证明义务生成器。记录于[验证](/zh/docs/category/verification)。
- **架构类型系统** —— *本栏目*所涵盖的内容。

这三个维度共享同一个编译器、同一套诊断基础设施以及同一条可信边界。验证机制中的缺陷不会使 ATS-V 失去可靠性；架构检查器中的缺陷也不会将伪定理注入证明语料库。这种正交性是结构性的，而不仅仅是风格上的。

关于将三者串联在一起的宏观愿景，请参阅[哲学 → 核心原则](/zh/docs/foundations/principles)。
