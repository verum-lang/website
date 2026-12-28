---
sidebar_position: 9
title: "CVE——构造性 / 可验证 / 可执行原语"
description: "ATS-V 的 CVE 侧：带有 K/V/E 阈值的 Purpose 声明、ShapeDeclarations 载体、CognitiveSubstrate / FormalAnchoring / ExecutabilitySense 分类器，以及带有 FixpointClass 的 SelfReferenceWitness。cog 可放入 declarations: ShapeDeclarations { ... } 中的全部值。"
slug: "/zh/docs/architecture-types/primitives/cve"
locale: "zh"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "8369a7fe0fb48889"
---

# CVE——构造性 / 可验证 / 可执行原语 {#cve-constructive-verifiable-executable-primitives}

ATS-V 的八个单 cog 原语（[Capability](./capability.md) … [Shape](./shape.md)）描述的是**一个 cog 做什么**。本页介绍的 **CVE 原语**描述的则是**该 cog 如何自证其解除证明（discharge）**——即它声称什么是构造性地*存在*的、声称什么是可验证地*已检查*的，以及声称什么是可执行地*已就绪*的。

CVE 机制将架构意图转化为可审计的义务。一个声明 `lifecycle: Lifecycle.Theorem("v1.0")` 的 cog 正在做出一项断言；其 `CveClosure` 加上其 `ShapeDeclarations` 记录了解除证明引文以及界定该断言审计边界的 K / V / E 阈值。

本页是 CVE 的**原语入口点**——涵盖 `core.architecture.types`（镜像于 `verum_kernel::arch`）中的每一个变体、每一个智能构造器以及每一级阈值阶梯。如需了解概念框架（七符号 Lifecycle 分类体系、七层审计协议以及三轴 CVE 闭包），请参阅 [`cve/`](../cve/overview.md) 子目录。

## 1. 载体——`ShapeDeclarations` {#1-the-carrier-shapedeclarations}

每个 `@arch_module(...)` 声明都可以包含一个顶层字段 `declarations: ShapeDeclarations { ... }`。该载体记录类型为：

```verum
public type ShapeDeclarations is {
    purpose:        Maybe<Purpose>,
    substrate:      Maybe<CognitiveSubstrate>,
    anchoring:      Maybe<FormalAnchoring>,
    e_sense:        Maybe<ExecutabilitySense>,
    self_reference: Maybe<SelfReferenceWitness>,
};
```

全部五个字段的类型均为 `Maybe<...>` —— 在宽松模式下，每一项 CVE 声明都是**可选的**（`shape_declarations_empty()` 会用 `Maybe.None` 填充每个槽位）。处于早期 Lifecycle 阶段（`Hypothesis`、`Postulate`）的 cog 可以省略 `declarations`；在 `strict: true` 模式下，省略 `purpose` 会触发 [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)，而对于严格模式下的 `[T]` `Theorem` cog，省略 `substrate` 会触发 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)。

五个字段对应五项彼此独立的关注点：

| 字段 | 它回答的问题 |
|---|---|
| `purpose`        | 该 cog 的职责是什么，以及哪些最低 K/V/E 阈值能终止其审计？ |
| `substrate`      | 该 cog 采用哪种表述认知模式——分析分解式、整体关系式、行动中心式还是传统传递式？ |
| `anchoring`      | 哪一形式化传统支撑其三轴闭包——Curry-Howard-Lawvere、自动机理论、控制论、分布式协议、功能系统还是制度设计？ |
| `e_sense`        | 适用哪种意义上的“可执行”——结构就绪（CVE-E 的规范语义）、当前执行，还是事后纪年记录？ |
| `self_reference` | 若该 cog 呈现自指形态，由哪个算子 `T_X`、不动点 `Fix(T_X)` 以及不动点定理（`Banach` / `Tarski` / `Adamek` / `Custom`）解除其义务？ |

## 2. `Purpose`——职责与 K/V/E 阈值 {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` 是 cog 的**审计终止契约**。`role` 字段是简洁的人类可读职责标签，三个阈值字段则声明足以闭合该职责审计的最低 K / V / E 级别。在宽松模式下省略该字段时，`purpose_default()` 提供 `role: "unspecified"` 及阈值 `(FullWitness, TypecheckPlusTests, StructurallyReady)`。

### 2.1 K 轴——构造性 {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // 显式、可计算的一等见证
    | TypedSchema            // 带参数的类型化模式即已足够
    | ReferenceImplBounded;  // 有界参考实现即已足够
```

解读：针对其职责，该制品必须达到何种程度的*构造性呈现*？

| K 阈值 | 解读 | 典型用途 |
|---|---|---|
| `FullWitness`            | 无空洞的显式、可计算的一等构造性见证。 | 带有形式见证的 Theorem 级 cog |
| `TypedSchema`            | 带类型参数的模式即已足够（例如受类型约束的泛型接口）。 | 大多数生产级标准库 cog |
| `ReferenceImplBounded`   | 限定在已声明域上的参考实现即已足够。 | 早期阶段或有界域 cog |

### 2.2 V 轴——可验证 {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

解读：审计在 V 轴上凭借何种验证阈值闭合？

| V 阈值 | 解读 | 典型用途 |
|---|---|---|
| `FullFormalProof`     | 所选元理论中经内核检查的机器证明解除该 cog 的声明义务。 | 密码学原语、内核可靠性 |
| `TypecheckPlusTests`  | Verum 的类型检查器加上具备已声明覆盖率的具名测试套件。 | 大多数标准库 cog |
| `NamedCertification`  | 通过具名外部审计或一致性套件（例如 FIPS 或 Common Criteria）。 | 合规级原语 |

### 2.3 E 轴——可执行 {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

解读：（在规范的 `StructuralReadiness` 框架内）该 cog 必须在何种可执行性意义上闭合 E 轴？

| E 阈值 | 解读 | 典型用途 |
|---|---|---|
| `StructurallyReady`  | 可部署于所声明类别的任意环境中。 | 可移植库与生产级 cog |
| `DeployedInOneEnv`   | 在某一个特定目标环境中可部署即已足够。 | 绑定特定环境的服务与集成 |
| `FunctorialOnly`     | 范畴中的一个函子即已足够；不要求独立的运行时部署。 | 纯数学或元理论 cog |

### 2.4 组合三个阈值 {#2-4-composing-the-three-thresholds}

三个阈值共同构成一个界定审计边界的 **(K, V, E) 三元组**。声明 `Purpose { role: "...", k_min: FullWitness, v_min: FullFormalProof, e_min: StructurallyReady }` 的 cog 承诺了最强的可移植解除证明级别。

常见组合如下：

| cog 类别 | 典型 (K, V, E) |
|---|---|
| 标准库生产 cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| 环境绑定服务 | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| 密码学原语 | `(FullWitness, FullFormalProof, StructurallyReady)` |
| 纯理论 cog | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| 探索性 cog | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate`——解释风格 {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

四种规范认知基底（substrate）。CVE 本身运行于 `AnalyticDecompositional` 之下；其他基底在其各自的有效域内具有同等地位，而自我披露认知基底本身就是 CVE 操作卫生的一部分：

| 基底 | 解读 | 审计焦点 |
|---|---|---|
| `AnalyticDecompositional` | 将制品分解为独立的 K / V / E 投影，再汇总其判定结论。 | 类型结构、分解规范（CVE 默认值） |
| `HolisticRelational`      | 将制品作为关系网络中的不可分解节点加以评估。 | 跨 cog 组合、观察者一致性 |
| `ActionCentric`           | 行动本身即为主要对象（技艺精通、实践表现）。 | 能力规范、可观测运行时行为 |
| `TraditionTransmitting`   | 身份通过跨谱系的多代复现得以保持。 | 引用规范、谱系对齐 |

默认辅助函数：

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

在严格模式下，未声明 `substrate` 的 `[T]` `Lifecycle.Theorem` cog 会触发 [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)。

## 4. `FormalAnchoring`——证明论基础 {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | InstitutionalDesign
    | CustomAnchoring(Text);
```

七种变体（六大具名传统外加一个开放逃逸出口）。每一种都指明了锚定该 cog 的 K / V / E 闭包的形式化三语域装置：

| 锚定 | 三语域装置 |
|---|---|
| `CurryHowardLawvere`   | 逻辑 ↔ 类型 ↔ 范畴——数学与软件工程制品的规范锚定 |
| `AutomataTheory`       | 文法 ↔ 自动机 ↔ 语言——形式语言与解析器 |
| `ControlTheory`        | 状态方程 ↔ 传递函数 ↔ 物理实现——动力系统 |
| `DistributedProtocols` | 规范 ↔ 执行模型 ↔ 可观测轨迹——分布式系统 |
| `FunctionalSystems`    | 传入综合 ↔ 行动程序 ↔ 结果接收器——行为与认知生理学系统 |
| `InstitutionalDesign`  | 规范结构 ↔ 决策程序 ↔ 稳定实践——社会与治理制度 |
| `CustomAnchoring(name)`| 六大具名传统之外由用户注册的锚定 |

默认值：

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

当一个 `[T]` `Lifecycle.Theorem` cog 使用的 `Foundation` 位于六大 CHL 域画像（`ZfcTwoInacc`、`Cic`、`Mltt`、`Hott`、`Cubical`、`Eff`）之外却未声明 `anchoring` 时，会触发 [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)（严格模式下为 `Error`，宽松模式下为 `Warning`）。注意 `@arch_module(declarations: ShapeDeclarations { anchoring: ... })` 会通过 serde 名称解析直接解析六个单元变体。

## 5. `ExecutabilitySense`——“可执行”的含义 {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

三种语义用于消除 CVE-E 轴的歧义（参见 [CVE 三轴 §3.0](../cve/three-axes.md#three-senses)）：

| 语义 | 解读 |
|---|---|
| `StructuralReadiness`  | 该制品容许一种可部署于合适环境中的可运行表示。它是 CVE-E 的**唯一规范语义**。 |
| `CurrentExecution`     | 该制品在声明之时当前正在生产环境中运行。强于 E，但并不等价于结构上的可重新部署性。 |
| `PostFactumChronicle`  | 过往执行的累积历史（反脆弱编年史的素材，而非 CVE-E 的证据）。 |

辅助函数 `executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool`（由 `executability_sense_canonical_unique()` 锚定）仅对 `StructuralReadiness` 返回 `true`。

## 6. `SelfReferenceWitness`——不动点解除证明 {#6-selfreferencewitness-fixed-point-discharge}

当一个 cog 的 `ModuleShape` 呈现自指模式——即其自身的模块路径出现在 `composes_with` 中，或其自身路径出现在 `exposes` / `requires` 的某个能力目标中——该 cog 必须声明一个 `SelfReferenceWitness`，指明用于解除该递归义务的算子 `T_X`、不动点 `Fix(T_X)` 以及不动点定理类：

```verum
public type SelfReferenceWitness is {
    operator:       Text,
    fixed_point:    Text,
    fixpoint_class: FixpointClass,
};

public type FixpointClass is {
    category:           FixpointCategory,
    endomorphism_class: EndomorphismClass,
    theorem:            FixpointTheorem,
};
```

三个子分类器编码了泛性质三元组 `(category, endomorphism_class, theorem)`：

```verum
public type FixpointCategory is
    | CompleteMetricSpace
    | CompleteLattice
    | CocompleteCategory
    | CustomCategory(Text);

public type EndomorphismClass is
    | Contracting
    | Monotone
    | ContinuousFunctor
    | CustomEndomorphismClass(Text);

public type FixpointTheorem is
    | Banach
    | Tarski
    | Adamek
    | Custom(Text);
```

`core.architecture.types` 提供了四个镜像 `verum_kernel::arch::FixpointClass` 的智能构造器：

- `fixpoint_class_banach()` → `(CompleteMetricSpace, Contracting, Banach)`
- `fixpoint_class_tarski()` → `(CompleteLattice, Monotone, Tarski)`
- `fixpoint_class_adamek()` → `(CocompleteCategory, ContinuousFunctor, Adamek)`
- `fixpoint_class_custom_fixpoint(citation: Text)` → `(CustomCategory, CustomEndomorphismClass, Custom)`

在 `@arch_module(declarations: ShapeDeclarations { self_reference: ... })` 内部，`verum_kernel::arch_parse::parse_fixpoint_class` 接受这四种智能构造器调用（例如 `fixpoint_class: fixpoint_class_banach()`）。

### 6.1 三大规范定理 {#6-1-the-three-canonical-theorems}

| 范畴 | 自同态 | 定理 | 智能构造器 | 适用场景 |
|---|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | `fixpoint_class_banach()` | 度量空间中的压缩自同态（唯一收敛不动点） |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | `fixpoint_class_tarski()` | 完备格上的单调算子（最小 / 最大不动点） |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | `fixpoint_class_adamek()` | 余完备范畴上的连续自函子（初始代数不动点） |

对于自定义不动点定理（`fixpoint_class_custom_fixpoint("...")`），请将该引文与 `@framework(...)` 配对使用，以便 `verum audit --framework-axioms` 枚举所引用的基础。（注意 `check_self_reference_without_operator` 本身仅在 `ctx.self_module_path` 非空时检查 `d.self_reference.is_some()` —— 它不会自动检查算子 cog 的生命周期，也不会自动交叉核对 `@framework(...)`。）

### 6.2 非自指 cog {#6-2-non-self-referential-cogs}

非自指 cog 将该字段留空为 `self_reference: Maybe.None`。在 `verum_kernel::arch_anti_pattern` 中，每当 `ctx.self_module_path` 非空且出现在 `composes_with` 或 `exposes` / `requires` 能力目标中，而 `self_reference` 为 `Maybe.None` 时，[`AP-040 SelfReferenceWithoutOperator`](../anti-patterns/articulation.md#ap-040) 就会触发（严格模式下为 `Error`，宽松模式下为 `Warning`）。（`ctx.self_module_path` 由内核测试与 `arch_probe` 覆盖；尚未由 `phase_ats_v`、`verum arch check` 或 `verum audit --arch-corpus` 填充。）

## 7. `CveAxisMode`——按轴的存在性标记 {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

`CveAxisMode` 对 3³ = 27 个单元的配置空间 `CveAxisMode³` 中的三种按轴赋值进行建模。全覆盖的 27 分支辅助函数 `seven_configurations_closure_witness(c, v, e) -> Text`（由 `seven_configurations_closure_exhaustive()` 锚定）将每个单元映射到其规范生产性 CVE 符号（`"[T]"`、`"[D]"`、`"[C]"`、`"[P]"`、`"[H]"` 或 `"[I]"`；`"[✗]"` Retracted 是位于 `CveAxisMode³` 之外的撤回元状态）。

## 8. `CveClosure`——对偶形式记录 {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

三条 CVE 轴的解除证明三元组：

| 字段 | 携带内容 |
|---|---|
| `constructive`          | 产生构造性见证的函数或构造器路径 |
| `verifiable_strategy`   | 来自严格有序的九级 `VerifyStrategy` 阶梯的策略：`Runtime` (0) < `Static` (1) < `Fast` (2) < `Formal` (3) < `Proof` (4) < `Thorough` (5) < `Reliable` (6) < `Certified` (7) < `Synthesize` (8) |
| `executable`            | 演示该见证的可执行入口点或构建/审计命令 |

在 `@arch_module(...)` 内部，`verum_kernel::arch_parse::parse_arch_module` 同时接受记录写法 `cve_closure: CveClosure { ... }` 以及三个扁平字段 `cve_closure_C`、`cve_closure_V_strategy` 与 `cve_closure_E`。辅助函数 `cve_closure_degree(cve) -> Int`（0..=3）与 `cve_closure_is_fully_closed(cve) -> Bool` 可直接检查闭包完整性。验证阶梯的语义请参阅[渐进式验证](../../verification/gradual-verification.md)。

## 9. 读写 CVE——完整示例 {#9-reading-and-writing-cve-full-example}

一个同时声明 `cve_closure` 与完整 `ShapeDeclarations` 的注册表处理器 cog：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("verum_registry.http.handlers.publish.handle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Formal),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "verum_registry.publish_operator",
            fixed_point:    "verum_registry.http.handlers.publish",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    requires: [
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("registry")),
    ],
    strict: true,
)
module verum_registry.http.handlers.publish;
```

解读该声明：

- 该 cog 携带完整的 `cve_closure`（`constructive`、`verifiable_strategy`、`executable`），满足 `AP-010` 与严格解析要求。
- 其 `purpose` 承诺 `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` 阈值，满足 `AP-037`。
- 其 `substrate` 为 `ActionCentric`，满足 `AP-038`。
- 其 `anchoring` 为 `DistributedProtocols`，指明协议轨迹验证规范。
- 其 `e_sense` 为规范的 `StructuralReadiness`。
- 其 `self_reference` 见证指明了算子 cog、不动点 cog 以及 `fixpoint_class_banach()`，满足 `AP-040`（`d.self_reference.is_some()`）。

## 10. 稳定诊断标签与辅助函数 {#10-stable-diagnostic-tags-and-helpers}

每个 CVE 原语都在 `core.architecture.types`（镜像于内核侧的 `verum_kernel::arch`）中附带纯数据标签与构造器辅助函数：

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn executability_sense_is_canonical_e(s: ExecutabilitySense) -> Bool;
public fn cognitive_substrate_tag(s: CognitiveSubstrate) -> Text;
public fn cognitive_substrate_default() -> CognitiveSubstrate;
public fn formal_anchoring_tag(a: FormalAnchoring) -> Text;
public fn formal_anchoring_default() -> FormalAnchoring;
public fn cve_threshold_k_tag(t: CveThresholdK) -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV) -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE) -> Text;
public fn purpose_default() -> Purpose;
public fn cve_axis_mode_tag(m: CveAxisMode) -> Text;
public fn seven_configurations_closure_witness(c: CveAxisMode, v: CveAxisMode, e: CveAxisMode) -> Text;
public fn fixpoint_class_banach() -> FixpointClass;
public fn fixpoint_class_tarski() -> FixpointClass;
public fn fixpoint_class_adamek() -> FixpointClass;
public fn fixpoint_class_custom_fixpoint(citation: Text) -> FixpointClass;
public fn fixpoint_class_tag(f: FixpointClass) -> Text;
public fn fixpoint_class_is_canonical(f: FixpointClass) -> Bool;
public fn self_reference_witness_unspecified() -> SelfReferenceWitness;
public fn shape_declarations_empty() -> ShapeDeclarations;
public fn cve_closure_degree(cve: CveClosure) -> Int;
public fn cve_closure_is_fully_closed(cve: CveClosure) -> Bool;
public fn verify_strategy_tag(s: VerifyStrategy) -> Text;
public fn verify_strategy_rank(s: VerifyStrategy) -> Int;
public fn defect_kind_tag(k: DefectKind) -> Text;
public fn resolution_tag(r: Resolution) -> Text;
```

每一个标签字符串都通过 [`cross-side-pin`](../cross-side-pin.md) 接受跨侧对齐锚定测试。

## 11. 默认值——省略 CVE 时的行为 {#11-defaults-what-happens-when-cve-is-omitted}

声明了 `@arch_module(...)` 但未提供 `declarations:` 字段的 cog 会获得 `declarations: Maybe.None`。在审计时，其默认值与严格模式规则如下：

| 字段 | 省略时的默认值 | 严格模式 / 检查行为 |
|---|---|---|
| `purpose`        | `Maybe.None`（回退为 `purpose_default()`：`FullWitness` / `TypecheckPlusTests` / `StructurallyReady`） | `strict: true` 且缺少 `purpose` 时触发 `AP-037 BoundlessAudit`（`Error`） |
| `substrate`      | `Maybe.None`（默认 `AnalyticDecompositional`） | `strict: true` + `Lifecycle.Theorem` 且缺少 `substrate` 时触发 `AP-038 ImplicitSubstrate`（`Error`） |
| `anchoring`      | `Maybe.None`（默认 `CurryHowardLawvere`） | 非 CHL 基础下的 `Lifecycle.Theorem` 缺少 `anchoring` 时触发 `AP-039 AnchoringOverextension`（严格模式下为 `Error`，宽松模式下为 `Warning`）；注意 `parse_foundation` 目前仅接受 6 种 CHL 基础，因此 `AP-039` 通过编程方式触发 |
| `e_sense`        | `Maybe.None`（规范默认 `StructuralReadiness`） | 非规范语义由 `executability_sense_is_canonical_e` 与 CVE-E 区分开 |
| `self_reference` | `Maybe.None`（非自指） | 在提供 `ctx.self_module_path` 时，呈现自指形态却缺少见证会触发 `AP-040 SelfReferenceWithoutOperator`（严格模式下为 `Error`，宽松模式下为 `Warning`；尚未在编译器/CLI 中接入） |

## 12. 自应用——CVE 机制对自身进行类型检查 {#12-self-application-the-cve-machinery-types-itself}

与每一个 ATS-V 原语一样，CVE 机制也会对自身进行类型检查：[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) 声明了 `@arch_module(foundation: Foundation.ZfcTwoInacc, stratum: MsfsStratum.LFnd, lifecycle: Lifecycle.Definition)` —— 定义 `Purpose`、`CognitiveSubstrate`、`FormalAnchoring`、`ExecutabilitySense`、`SelfReferenceWitness` 与 `ShapeDeclarations` 的 cog 本身也受同一套架构类型检查器校验。

关于 ATS-V 如何标注自身实现，请参阅[自应用（self-application）](../self-application.md)。

## 13. 交叉引用 {#13-cross-reference}

- [CVE 七符号生命周期分类体系](../cve/seven-symbols.md)
- [CVE 七层审计协议](../cve/seven-layers.md)
- [CVE 七种配置](../cve/seven-configurations.md)
- [CVE 三轴闭包](../cve/three-axes.md)
- [表述卫生——`FixpointClass` 深入解析](../cve/articulation-hygiene.md)
- [架构修订编年史](../cve/architectural-revisions.md)
- [审计协议——终止与门禁](../audit-protocol.md)
- [自应用](../self-application.md)
- [跨侧锚定测试](../cross-side-pin.md)
