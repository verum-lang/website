---
sidebar_position: 15
title: "自应用——由 ATS-V 注解的 ATS-V"
description: "ATS-V 为自身定型。架构类型系统的每一个原语都声明在一个 Verum cog 中，而该 cog 自身的 Shape 正由同一个架构类型检查器负责检查。"
slug: "/zh/docs/architecture-types/self-application"
locale: "zh"
canonicalId: "architecture-types/self-application"
canonicalSha256: "12837c3db477460e"
---

# 自应用——由 ATS-V 注解的 ATS-V {#self-application-ats-v-annotated-by-ats-v}

一个对他者进行分类的系统，其可靠性（soundness）宣称唯有在*该系统自身经受住自身分类的检验*时才真正成立。无法为自身定型的类型系统、无法验证自身正确性的验证框架、无法注解自身原语的架构类型系统——按构造而言，它们都弱于其所宣称治理的制品。

ATS-V 具有**自应用能力（self-applicable）**。架构类型系统的每一个原语——`Capability`、`Boundary`、`Composition`、`Lifecycle`、`Foundation`、`Tier`、`Stratum`、`Shape`——都声明在一个 Verum cog 中，而该 cog 自身的 `Shape` 正由同一个架构类型检查器进行检查。

本页记录这一自应用过程：哪一个 cog 声明了 ATS-V 的类型、它的 Shape 声明了什么，以及为何自应用不只是美学追求——它是检验 ATS-V 原语完备性的*试金石*。

## 1. 声明 ATS-V 的 cog {#1-the-cog-that-declares-ats-v}

ATS-V 的原语位于 `core.architecture.types`。该 cog 自身的 `@arch_module(...)` 注解如下：

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v0.1"),
)
module core.architecture.types;

// `Bool`、`Int`、`Maybe`、`List` 和 `Text` 均为内建类型——不存在
// 可从中挂载它们的 `core.prelude`，也无需挂载。

// =====================================================================
// 八大架构原语——在此声明，并由 ATS-V 检查
// =====================================================================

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

public type Boundary is { ... };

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

// ... 其余原语 ...
```

该 cog 将自身声明为 `[T]` Theorem、ZFC + 2-inacc 基础、`LFnd` 分层。编译器会像检查其他任何带注解的 cog 一样，对照主体校验这些声明。

## 2. 核心原则——无特权逃逸通道 {#2-the-discipline-no-privileged-escape}

关键原则在于：**不存在任何特权逃逸通道**。用于校验应用代码的架构类型检查器*同样校验* `core.architecture.types`。如果架构类型系统拒绝某类 Shape，那么这一拒绝同样适用于属于其自身实现的 Shape。

这带来了三项具体后果：

1. **cog 的 `[T]` Lifecycle 要求每个公开函数都携带 `@verify(...)`。** 事实也正是如此——其中的类型定义属于 `Definition` 级声明，其解除证明是平凡的。
2. **cog 的 `Foundation.ZfcTwoInacc` 声明会对照其导入进行检查。** 它只挂载 `core.prelude`（其自身也奠基于 ZFC），因此基础一致性原则得以遵守。
3. **cog 的 `composes_with` 规范会接受检查。** 该 cog 被 `core.architecture.checks` 及许多其他 cog 挂载；跨 cog 图遵守生命周期序关系与能力守恒规范。

## 3. 为何自应用不止于美学考量 {#3-why-self-application-is-more-than-aesthetics}

如果 ATS-V 自身需要某个原语，却无法用自己的语法接口将其表达出来，那么按构造而言，该原语就不属于规范集合。自应用正是检验原语是否完备的*测试*。

以下给出三项示例测试：

### 3.1 测试：ATS-V 能否表达自身的基础特征？ {#3-1-test-can-ats-v-express-its-own-foundational-character}

该 cog 声明了 `Foundation.ZfcTwoInacc` 与 `MsfsStratum.LFnd`。这些原语足以胜任——无需为 Foundation 或 Stratum 变体添加任何扩展即可为该 cog 定型。✓

### 3.2 测试：ATS-V 能否表达自身的能力规范？ {#3-2-test-can-ats-v-express-its-own-capability-discipline}

该 cog 拥有空的 `exposes` 与空的 `requires`——它仅提供类型定义，不*执行*任何动作。Capability 原语的 `[]`（空列表）足以应对此情形。✓

### 3.3 测试：ATS-V 能否表达自身的组合规则？ {#3-3-test-can-ats-v-express-its-own-composition-rules}

该 cog 挂载 `core.prelude` 并被众多下游 cog 挂载。`composes_with` 原语（及其能力/生命周期守恒规则）足以对本 cog 的导入图定型。✓

若上述任何一项测试*失败*——即该 cog 无法由其自身原语定型——那就意味着存在缺失的原语。Verum 的原语集正是通过这类测试逐步演进的；如今的八大原语构成了*最小完备集*。

## 4. 由 Lifecycle.Theorem 奠基的递归 {#4-the-recursion-grounded-by-lifecycle-theorem}

一个潜在的反模式是无限回归：类型系统的正确性依赖于它自身的正确性。若无根基，自应用就会陷入循环——cog 的 `Lifecycle.Theorem` 声明依赖于架构类型系统的可靠性，而后者正是该 cog 所定义的对象。

这一递归由两个因素*奠定根基*：

1. **Lifecycle 为 `Theorem("v0.1")`**——指向一个*特定*版本。后续版本可以是 `Theorem("v0.2")` 等，但当前版本的可靠性并不依赖于未来版本。
2. **可信基（trusted base）彼此独立。** ATS-V 的原语以 Verum 定义，但*检查器*是用 Rust 在 `verum_kernel::arch` 中实现的。Rust 实现可以独立审计；Verum 侧的原语是一个*镜像*，其对齐关系由内核侧测试予以锁定。

因此，这种递归属于*声明性自证（attestation）*（cog 证明自身的 Shape），而非*自举循环（bootstrapping）*（检查器并不运行在它正在检查的同一份 Verum 代码之中）。

## 5. CVE 七层视角 {#5-the-cve-seven-layer-perspective}

自应用是一个 CVE-L6 问题：*当框架应用于自身时，它是否满足 C-V-E？* 有关 L6 语域禁用原则，请参阅 [CVE——表述规范](./cve/articulation-hygiene.md)。

ATS-V 的自应用对 L6 给出了肯定回答：

- **C：** 原语已具象化为 Verum 类型——✓。
- **V：** 该 cog 已通过架构类型系统的类型检查——✓。
- **E：** 类型定义可平凡提取——✓。

L6 三项全过。该框架经受住了自应用的考验。

## 6. 审计编年史中的记录 {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` 会将 `core.architecture.types` 纳入清单。该 cog 的条目如下：

```json
{
  "cog":         "core.architecture.types",
  "lifecycle":   { "variant": "Theorem", "since": "v0.1", "rank": 6 },
  "foundation":  "ZfcTwoInacc",
  "stratum":     "LFnd",
  "at_tier":     "Aot",
  "exposes":     [],
  "requires":    [],
  "composes_with": [],   // 宽松默认值
  "self_attesting": true
}
```

`self_attesting: true` 字段仅作信息标识——它标记那些参与构成 ATS-V 自身实现的 cog。审计人员会格外仔细地审查这些 cog，因为它们的 Shape 是其余所有审计工作的支撑基石。

## 7. 内核侧镜像 {#7-the-kernel-side-mirror}

Verum 侧的 `core.architecture.types` 在可信内核的 `arch` 模块中拥有一个内核侧镜像。两者通过内核测试套件保持同步——一侧新增的每一个变体，在另一侧都有对应的变体。

这一镜像本身也是一项架构制品。内核侧是*可信基*（执行检查的内核）；Verum 侧则是*自应用接口*（供内核审视的类型定义）。两者之间的任何漂移都会在内核测试套件中表现为测试失败。

这项原则在多个版本迭代中始终保持零漂移。当 ATS-V 从六个原语扩展到八个原语时，新增原语也是同步添加到两侧，并由测试套件强制保障对等性。

## 8. 最终闭环 {#8-the-final-closure}

自应用完成了整个框架的闭环。ATS-V 宣称：*每个 cog 都声明其 Shape；Shape 接受检查；缺陷以带 RFC 编号的诊断信息呈现*。该框架将自身也纳入了“每个 cog”之中——并且顺利通过了检查。

正是这种闭环使 ATS-V 成为真正的基础设施，而非一纸空文。一个将自身豁免于自身规范之外的框架，按构造而言必然弱于它自己的规范。ATS-V 不受豁免。

## 9. 交叉引用 {#9-cross-references}

- [架构即类型总览](./index.md)——应用于用户代码的框架。
- [八大架构原语](./primitives/overview.md)——自应用所检验的规范集合。
- [CVE——表述规范](./cve/articulation-hygiene.md)——自应用所满足的 L6 语域禁用原则。
- [审计协议](./audit-protocol.md)——记录自证结果的审计编年史。
