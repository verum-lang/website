---
sidebar_position: 9
title: "CVE — 构造性 / 可验证 / 可执行原语"
description: "ATS-V 的 CVE 侧：带有 K/V/E 阈值的 Purpose 声明、ShapeDeclarations 载体、CognitiveSubstrate / FormalAnchoring / ExecutabilitySense 分类器、带有 FixpointClass 的 SelfReferenceWitness。cog 可放入 declarations: ShapeDeclarations { ... } 中的全部值。"
slug: "/zh/docs/architecture-types/primitives/cve"
locale: "zh"
canonicalId: "architecture-types/primitives/cve"
canonicalSha256: "df0aba5500f1e070"
---

# CVE — 构造性 / 可验证 / 可执行原语 {#cve-constructive-verifiable-executable-primitives}

ATS-V 的八个单 cog 原语（[Capability](./capability.md) … [Shape](./shape.md)）描述的是**一个 cog 做什么**。本页介绍的 **CVE 原语**描述的则是**该 cog 如何证明自身已履行承诺**——即它声称什么是构造性地*存在*的、声称什么是可验证地*已检查*的，以及声称什么是可执行地*可演示*的。

CVE 机制将架构意图转化为可审计的义务。一个声明 `lifecycle: Theorem("v1.0")` 的 cog 正在做出一项断言；它的 `Purpose` 加上它的 `ShapeDeclarations` 精确记录了支撑这一断言的 K / V / E 卸载（discharge）阈值。

本页是 CVE 的**原语入口点**——涵盖每一个变体、每一个智能构造器以及每一级阈值阶梯。如需了解更深层的理念（七符号 Lifecycle 分类体系、七层审计协议、三轴 CVE 闭包），请参阅 [`cve/`](../cve/overview.md) 子目录。

## 1. 载体 —— `ShapeDeclarations` {#1-the-carrier-shapedeclarations}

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

全部五个字段的类型均为 `Maybe<...>` —— 每一项 CVE 声明都是**可选的**。处于早期 Lifecycle 阶段（Hypothesis、Postulate）的 cog 可以一项都不声明；处于 Theorem 阶段的 cog 通常至少声明 `purpose` 和 `substrate`。审计关卡将缺失的声明视为 K 轴上的降级信号（若无 `purpose`，K 轴默认降至 ReferenceImplBounded）。

五个字段对应五项彼此独立的关注点：

| 字段 | 它回答的问题 |
|---|---|
| `purpose`        | 该 cog 的职责是什么，它承诺达到的最低 K/V/E 阈值是多少？ |
| `substrate`      | 该 cog 采用哪种解释认知风格——分析分解式 / 整体关系式 / 行动中心式 / 传统传递式？ |
| `anchoring`      | 支撑其证明的形式化数学工具是什么——Curry-Howard？自动机？控制论？分布式协议？ |
| `e_sense`        | 适用哪种意义上的“可执行”——结构就绪、正在执行，还是事后纪年记录？ |
| `self_reference` | 若该 cog 具有自指性，由哪个不动点算子命名该闭包，并由哪个规范不动点定理（Banach / Tarski / Adámek）解除其义务？ |

## 2. `Purpose` —— 职责与 K/V/E 阈值 {#2-purpose-role-k-v-e-thresholds}

```verum
public type Purpose is {
    role:   Text,
    k_min:  CveThresholdK,
    v_min:  CveThresholdV,
    e_min:  CveThresholdE,
};
```

`Purpose` 是 cog 与审计关卡之间的**声明式契约**。`role` 字段采用自然语言描述（例如“OCSP 客户端端到端流程：请求编码 + HTTP 获取 + 签名验证 + 新鲜度检查”），而三个阈值字段则表明：“审计关卡可以认为本 cog 至少满足这些 K/V/E 级别。”

### 2.1 K 轴 —— 构造性（Constructive） {#2-1-the-k-axis-constructive}

```verum
public type CveThresholdK is
    | FullWitness            // 显式构造性证明产物
    | TypedSchema            // 表面已定型但证明外置
    | ReferenceImplBounded;  // 以参考实现作为见证
```

解读：该产物的*构造性呈现*程度如何？

| K 阈值 | 解读 | 典型用途 |
|---|---|---|
| `FullWitness`            | 完整的构造性证明或可执行见证随 cog 一同交付。 | 带有形式化证明的 Theorem 级 cog |
| `TypedSchema`            | 接口已完全定型，但构造性证明位于 cog 外部（例如在配套的 `verification/` 产物中）。 | 大多数生产级标准库 cog |
| `ReferenceImplBounded`   | 以一个参考实现（可能不完整）作为见证；可能存在偏离该参考的其他实现。 | 早期阶段 cog、探索性工作 |

### 2.2 V 轴 —— 可验证（Verifiable） {#2-2-the-v-axis-verifiable}

```verum
public type CveThresholdV is
    | FullFormalProof
    | TypecheckPlusTests
    | NamedCertification;
```

解读：该 cog 通过何种手段*可验证*？

| V 阈值 | 解读 | 典型用途 |
|---|---|---|
| `FullFormalProof`     | 由机器检查的证明产物（Lean / Coq / Isabelle）解除 cog 的断言义务。 | 密码学原语、内核可靠性 |
| `TypecheckPlusTests`  | Verum 的类型检查器加上测试套件构成验证权威。 | 大多数标准库 cog |
| `NamedCertification`  | 外部认证机构已对该 cog 完成审计（FIPS、Common Criteria）。 | 合规级原语 |

### 2.3 E 轴 —— 可执行（Executable） {#2-3-the-e-axis-executable}

```verum
public type CveThresholdE is
    | StructurallyReady
    | DeployedInOneEnv
    | FunctorialOnly;
```

解读：该 cog 在何种意义上*可执行*？

| E 阈值 | 解读 | 典型用途 |
|---|---|---|
| `StructurallyReady`  | 该 cog 可干净编译且所有类型均可解析，但尚未部署到生产环境。 | 新建 cog、库代码 |
| `DeployedInOneEnv`   | 该 cog 至少已在一种生产环境中完成部署。 | 经过实战检验的生产代码 |
| `FunctorialOnly`     | 该 cog 仅作为范畴论函子存在；不声称具备执行语义。 | `verification/` 中的纯理论 cog |

### 2.4 组合三个阈值 {#2-4-composing-the-three-thresholds}

三个阈值共同构成一个 **(K, V, E) 三元组**，审计关卡会将其与 cog 的实际卸载状态进行比对。声明了 `Purpose { k_min: FullWitness, v_min: FullFormalProof, e_min: DeployedInOneEnv }` 的 cog 承诺了最强的卸载级别——只要实际卸载在任一阈值上低于承诺，审计关卡就会将其标记出来。

常见组合如下：

| cog 类别 | 典型 (K, V, E) |
|---|---|
| 标准库生产 cog | `(TypedSchema, TypecheckPlusTests, StructurallyReady)` |
| 标准库实战检验 cog | `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` |
| 密码学原语 | `(FullWitness, FullFormalProof, DeployedInOneEnv)` |
| 纯理论 cog | `(FullWitness, FullFormalProof, FunctorialOnly)` |
| 探索性 cog | `(ReferenceImplBounded, TypecheckPlusTests, StructurallyReady)` |

## 3. `CognitiveSubstrate` —— 解释风格 {#3-cognitivesubstrate-explanation-style}

```verum
public type CognitiveSubstrate is
    | AnalyticDecompositional
    | HolisticRelational
    | ActionCentric
    | TraditionTransmitting;
```

四种规范基底（substrate）。这并非主观哲学——它是提供给审计包与 IDE 的*消费提示*：声明 `substrate: ActionCentric` 的 cog 是在请求审计员关注其可观测行为而非内部本体结构；声明 `substrate: AnalyticDecompositional` 的 cog 则是在请求对其组成部分进行结构化审查。

| 基底 | 解读 | 审计焦点 |
|---|---|---|
| `AnalyticDecompositional` | “通过将其拆解为部件来理解它。” | 类型结构、分解规范 |
| `HolisticRelational`      | “通过阅读元素之间的关系来理解它。” | 跨 cog 组合、观察者一致性 |
| `ActionCentric`           | “通过它做什么来理解它。” | 能力规范、运行时行为 |
| `TraditionTransmitting`   | “通过阅读它所引用的内容来理解它。” | 引用规范、框架对齐 |

默认辅助函数：

```verum
public fn cognitive_substrate_default() -> CognitiveSubstrate {
    AnalyticDecompositional
}
```

……体现了 Verum 倾向于从分解出发阅读已定型表面的风格偏好。

## 4. `FormalAnchoring` —— 证明论基础 {#4-formalanchoring-proof-theoretic-foundation}

```verum
public type FormalAnchoring is
    | CurryHowardLawvere
    | AutomataTheory
    | ControlTheory
    | DistributedProtocols
    | FunctionalSystems
    | ProcessAlgebra
    | CustomAnchoring(Text);
```

七种规范锚定（anchoring）。每一种都指明了 cog 的验证声明所依托的形式化工具。审计员据此选择恰当的证明检查规范。

| 锚定 | 形式化工具 |
|---|---|
| `CurryHowardLawvere`  | Curry-Howard 同构 + Lawvere 泛性质——Verum 的规范基底 |
| `AutomataTheory`      | 有限状态机 / 下推自动机 / 图灵机 |
| `ControlTheory`       | 稳定性、可控性、可观性 |
| `DistributedProtocols` | 法定人数（Quorum）、共识、全序、拜占庭容错 |
| `FunctionalSystems`   | λ 演算、类型论、单子论 |
| `ProcessAlgebra`      | π-演算、CSP、CCS —— 并发优先 |
| `CustomAnchoring(...)` | 附带引文的自定义出口 |

默认值：

```verum
public fn formal_anchoring_default() -> FormalAnchoring {
    CurryHowardLawvere
}
```

## 5. `ExecutabilitySense` —— “可执行”的含义 {#5-executabilitysense-what-executable-means}

```verum
public type ExecutabilitySense is
    | StructuralReadiness
    | CurrentExecution
    | PostFactumChronicle;
```

三种语义（sense）。这是 `Purpose` 中 E 阈值的更细粒度搭档：阈值表达的是“至少达到 DeployedInOneEnv”，而 `ExecutabilitySense` 表达的则是“该 cog 所*指代的*可执行方式是……”。

| 语义 | 解读 |
|---|---|
| `StructuralReadiness`  | 该 cog 在*结构上*已做好执行准备——类型可解析、依赖已满足。规范默认值。 |
| `CurrentExecution`     | 该 cog 在声明之时*正在*生产环境中执行。 |
| `PostFactumChronicle`  | 该 cog 在过去*曾被执行过*；当前声明是对此前那次运行的纪年记录。 |

辅助函数 `executability_sense_is_canonical_e(s) -> Bool` 仅对 `StructuralReadiness` 返回 `true` —— 可信内核将规范的 E 轴视为*结构就绪性*而非运行时在场性。`CurrentExecution` 声明仅具有弱可检查性（只是某个时间点上 `verum run` 的快照），而 `PostFactumChronicle` 则纯属描述性记录。

## 6. `SelfReferenceWitness` —— 不动点卸载 {#6-selfreferencewitness-fixed-point-discharge}

当一个 cog 在其功能承诺中*指涉自身*时（例如发布注册表的注册表自身、审计审计包的审计包自身），该 cog 必须声明用于解除该递归义务的不动点算子与规范定理。见证类型定义为：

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

三个子分类器——构成任意不动点定理的泛性质三元组：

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

### 6.1 三大规范定理 {#6-1-the-three-canonical-theorems}

| 范畴 | 自同态 | 定理 | 适用场景 |
|---|---|---|---|
| `CompleteMetricSpace` | `Contracting`        | `Banach`  | 递归在某种度量下是压缩映射（大多数工程递归：每次迭代均收敛） |
| `CompleteLattice`     | `Monotone`           | `Tarski`  | 递归在格序中是单调的（逻辑风格递归：最小 / 最大不动点） |
| `CocompleteCategory`  | `ContinuousFunctor`  | `Adamek`  | 递归是余完备范畴上的连续函子（作为初始代数的代数数据类型） |

当一个 cog 附带 `self_reference: Some(witness)` 时，审计关卡会验证所命名的定理是否确实适用于所命名的算子。例如，注册表的自发布闭包（“`registry.publish(registry-cog)` 重建 `registry-cog`”）应当声明 `FixpointClass { CompleteMetricSpace, Contracting, Banach }`，因为语义化版本（semver）的单调性使得每一次重新发布都成为一次压缩——版本号只会向前递增。

### 6.2 非自指 cog {#6-2-non-self-referential-cogs}

非自指 cog 将该字段留空为 `self_reference: None`。这是最常见的情况。当一个 cog *隐式地*形成自指（`composes_with` 传递到达自身或捕获其自身的发布表面）却未提供见证时，就会触发反模式 AP-040 `SelfReferenceWithoutOperator`。

## 7. `CveAxisMode` —— 按轴的存在性标记 {#7-cveaxismode-per-axis-presence-flag}

```verum
public type CveAxisMode is
    | Positive
    | Partial
    | Absent;
```

用于在审计包输出中汇总每个 cog 的卸载状态：K / V / E 三轴分别报告为完全卸载（`Positive`）、部分卸载（`Partial`）或缺失（`Absent`）。审计关卡读取每个 cog 的三个 `CveAxisMode` 值，并应用该 cog 所声明 `Purpose` 中的阈值阶梯。

## 8. `CveClosure` —— 对偶形式记录 {#8-cveclosure-the-dual-form-record}

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

三条 CVE 轴的卸载形式。每个字段均携带支撑对应轴的引文：

| 字段 | 携带内容 |
|---|---|
| `constructive`          | 构造性见证的引文（例如证明产物路径） |
| `verifiable_strategy`   | 指向用于解除 V 轴义务的 `VerifyStrategy` 分支的指针（九种之一：`BasicTypecheck`、`RefinementTypecheck`、`SmtBacked`、`KernelDischarge`、`MetaProgrammatic`、`RuntimeContract`、`ExternalProver`、`ManualReview`、`NoProof`） |
| `executable`            | 运行时产物的引文（部署 URL、二进制哈希、回放日志） |

`verifiable_strategy: Maybe<VerifyStrategy>` 是通往 Verum 现有九策略验证阶梯的桥梁——参见[审计协议](../audit-protocol.md) §3。

## 9. 读写 CVE —— 完整示例 {#9-reading-and-writing-cve-full-example}

一个用于发布包的注册表处理器 cog：

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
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
    exposes:       [...],
    requires:      [...],
)
module verum_registry.http.handlers.publish;
```

解读该声明：

- 该 cog 的职责是“发布流处理器”；它承诺达到 `(TypedSchema, TypecheckPlusTests, DeployedInOneEnv)` 阈值。
- 其基底为 `ActionCentric` —— 审查重点在于它做什么，而非其内部类型。
- 其锚定为 `DistributedProtocols` —— 证明依托于 Sigstore / OIDC 协议保证，而非 Curry-Howard。
- 其 E 语义为 `CurrentExecution` —— 该 cog 在声明之时正在生产环境运行。
- 其自指见证是“注册表发布注册表”的闭包，由 Banach 定理卸载，因为语义化版本单调性使该算子成为压缩映射。

## 10. 稳定诊断标签 {#10-stable-diagnostic-tags}

每个 CVE 原语都附带一个用于审计包输出的 `_tag` 辅助函数：

```verum
public fn executability_sense_tag(s: ExecutabilitySense) -> Text;
public fn cognitive_substrate_tag(s: CognitiveSubstrate)   -> Text;
public fn formal_anchoring_tag(a: FormalAnchoring)         -> Text;
public fn cve_threshold_k_tag(t: CveThresholdK)            -> Text;
public fn cve_threshold_v_tag(t: CveThresholdV)            -> Text;
public fn cve_threshold_e_tag(t: CveThresholdE)            -> Text;
public fn cve_axis_mode_tag(m: CveAxisMode)                -> Text;
public fn fixpoint_category_tag(f: FixpointCategory)       -> Text;
public fn endomorphism_class_tag(e: EndomorphismClass)     -> Text;
public fn fixpoint_theorem_tag(t: FixpointTheorem)         -> Text;
public fn fixpoint_class_tag(f: FixpointClass)             -> Text;
```

每个标签在 Verum 各版本之间均保持稳定，并通过 [`cross-side-pin`](../cross-side-pin.md) 进行锚定测试。审计包 JSON 直接使用这些标签——添加新变体时必须同步更新对应的标签函数。

## 11. 默认值 —— 省略 CVE 时的行为 {#11-defaults-what-happens-when-cve-is-omitted}

一个声明了 `@arch_module(...)` 但完全省略 `declarations:` 字段的 cog 将获得如下默认值：

| 字段 | 默认值 |
|---|---|
| `purpose`        | `None`（审计关卡：K 轴按 ReferenceImplBounded 下限处理） |
| `substrate`      | `None`（审计时按默认 AnalyticDecompositional 呈现） |
| `anchoring`      | `None`（审计时按默认 CurryHowardLawvere 呈现） |
| `e_sense`        | `None`（审计时按默认 StructuralReadiness 呈现） |
| `self_reference` | `None`（审计关卡：仅当检测到隐式自指时才触发 AP-040） |

这意味着一个极简的 `@arch_module(lifecycle: Theorem("v0.1"))` 声明虽然可审计但结果偏保守——每一条 CVE 轴都会回落到其最弱默认值。希望获得更强卸载等级的 cog 必须显式声明这些字段来选择加入。

## 12. 自应用 —— CVE 机制对自身进行类型检查 {#12-self-application-the-cve-machinery-types-itself}

正如每一个 ATS-V 原语一样，CVE 机制也会对自身进行类型检查：[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr) 声明了 `@arch_module(foundation: ZfcTwoInacc, stratum: LFnd, lifecycle: Theorem("v0.1"))` —— 定义 `Purpose` 的 cog 自身*拥有*一个 `Purpose`，定义 `CognitiveSubstrate` 的 cog 也声明了其自身的基底。见证规范与用于验证它的机制本身是同一套系统。

有关允许验证器验证其自身的递归算子框架，请参阅[自应用（self-application）](../self-application.md)。

## 13. 交叉引用 {#13-cross-reference}

- [CVE 七符号生命周期分类体系](../cve/seven-symbols.md)
- [CVE 七层审计协议](../cve/seven-layers.md)
- [CVE 七种配置](../cve/seven-configurations.md)
- [CVE 三轴闭包](../cve/three-axes.md)
- [表述卫生 —— `FixpointClass` 深入解析](../cve/articulation-hygiene.md)
- [架构修订编年史](../cve/architectural-revisions.md)
- [审计协议 —— V 轴验证阶梯](../audit-protocol.md)
- [自应用](../self-application.md)
- [跨侧锚定测试](../cross-side-pin.md)
