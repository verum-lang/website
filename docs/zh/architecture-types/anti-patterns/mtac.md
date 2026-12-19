---
sidebar_position: 5
title: "模态时序反模式（AP-027 .. AP-032）"
description: "MTAC 分组：时序不一致、反事实脆弱性、缺失伴随、泛性质违背、幻影演进、Yoneda 不等价重构。"
slug: "/zh/docs/architecture-types/anti-patterns/mtac"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "17c16c0fdacbb116"
---

# 模态时序反模式（AP-027 .. AP-032） {#modal-temporal-anti-patterns-ap-027-ap-032}

第 3 分组涵盖**模态时序架构演算（modal-temporal architectural calculus，MTAC）**中的架构缺陷（依据规范 §20–§23）。该分组中的模式除了
cog 的 `Shape` 之外，还需要额外的输入——具体而言，即
[`DiagnosticContext`](../../reference/glossary) 中的以下字段：`temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property` /
`uniqueness_witness`、`declared_evolutions` 以及
`yoneda_observer_diff`。

因此，这些模式在 **bundle** 阶段触发，此时审计门禁能够访问整个项目以及开发者或审计测试框架所提供的模态时序样本。

本页从规范反模式目录及其逐模式谓词中转述了每个条目的谓词。关于目录的整体结构，请参阅[反模式概览](./overview.md)。关于 MTAC 原语本身，请参阅
[MTAC 架构页面](../mtac.md)。

---

## AP-027 — TemporalInconsistency {#ap-027}

**严重级别：** error · **阶段：** bundle · **稳定版本：** v0.2

**谓词。** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`。在任意一对采样时间点之间，cog 的基础体系必须保持稳定。

**为何重要。** MTAC 的 `Always(Φ)` 不变量要求 `Φ`
在每一个未来时间点均成立。基础体系的稳定性正是这一要求在架构上的规范实例：一个在 t₀ 时刻属于 HoTT 而在 t₁ 时刻变为 Cubical 的
cog 实质上构成了两个截然不同的架构，任何跨越该时序边界引用的定理都会丧失其元理论强度。

**诊断信息。**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at Future(1735689600))
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**修复方案。** 要么沿演进轨迹对齐基础体系（选定单一基础体系并保持不变），要么添加显式的
`@arch_corpus(foundation_bridge, ...)` 以证明基础体系变更具有保意性（meaning-preserving）。

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**严重级别：** error · **阶段：** bundle · **稳定版本：** v0.2

**谓词。** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
forall inv ∈ pair.stability_invariants. holds(inv, pair.base) ∧
holds(inv, pair.alternative)`。每一个反事实对的稳定性不变量必须在基准决策（base）与替代决策（alternative）下同时成立。

**为何重要。** 反事实脆弱性在架构上相当于“这之所以能行，仅仅是因为我们当初选了 X”——系统之所以能通过测试，依赖的是某个武断的决策，而换成另一种决策（不同的框架选择、不同的拓扑结构）便会静默破坏审计所认定为结构性的不变量。

**修复方案。** 要么将
cog 泛化，使不变量在两种决策下均成立（架构级修复）；要么从反事实对的契约中移除该不变量（声明级修复——如实承认这种脆弱性）。

---

## AP-029 — MissedAdjoint {#ap-029}

**严重级别：** error · **阶段：** bundle · **稳定版本：** v0.2

**谓词。** `forall refactor ∈
DiagnosticContext.refactorings_without_adjoint.
exists adjoint(refactor)`。每一个声称的重构都必须声明其逆向伴随对（依据 [`arch_mtac`](../mtac.md) 中的 `AdjunctionWitness`）。

**为何重要。** 重构是函子 `F: Old → New`。缺少右伴随 `G: New → Old` 的重构无法被撤销——架构由此丧失了可逆选择空间。每一种规范重构（Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken）都是一对伴随；只声明其中一半属于疏漏。

**修复方案。** 为重构声明补全逆向函子。[`AdjunctionWitness`](../adjunctions) 携带 `forward_name`、`backward_name`，以及 `preserved` /
`gained` 属性列表。

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**严重级别：** hint · **阶段：** bundle · **稳定版本：** v0.2

**谓词。** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`。每一项对泛性质唯一性（universal-property uniqueness）的声明都必须附带一个见证。

**为何重要。** 泛性质声明（“这是满足 X 的**唯一**
cog”）比存在性声明更强；若没有唯一性见证，该声明便构成范畴错误（category error）。

**修复方案。** 要么提供唯一性见证（一个证明项或结构性论证），要么将该声明弱化为存在性声明。

---

## AP-031 — PhantomEvolution {#ap-031}

**严重级别：** error · **阶段：** bundle · **稳定版本：** v0.2

**谓词。** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
satisfiable(e.trigger)`。每条已声明的演进路径都必须具备可满足的触发条件。

**为何重要。** 幻影演进（phantom evolution）是指架构*承诺了*但无法触发的演进路径。审计编年史会将该演进视为项目路线图中的承载性要素；但实际上系统永远不会到达该触发条件，因此该演进只是死代码。

**修复方案。** 要么从声明中移除该幻影演进，要么修改触发条件使其在某种真实状态下可被满足。

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**严重级别：** hint · **阶段：** bundle · **稳定版本：** v0.2

**谓词。** `forall refactor.
yoneda_equivalent(refactor.before, refactor.after) ∨
declared_observer_change(refactor)`。声称为“Yoneda 等价”的重构必须实际保持所有观察者投影（observer projection，依据
[`yoneda_equivalent`](../../verification/proofs)）——或者，如果观察者函子确实发生了变化，重构必须显式声明该变更。

**为何重要。** Yoneda 不等价是最强形式的可观测架构变更：该
cog 在至少一个下游消费方眼中*看起来不一样了*。一个声称“安全”实则 Yoneda 不等价的重构属于隐蔽的破坏性变更。

**修复方案。** 要么恢复 Yoneda 等价性（通常通过保持所有五个规范观察者——`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`），要么将该重构标注为“改变观察者（observer-changing）”并通知下游消费方。

---

## 另请参阅 {#see-also}

- [反模式目录概览](./overview.md) —— 包含完整 32 条目表格的索引页面。
- [能力 / 组合核心（AP-001..AP-010）](./classical.md)
- [边界 / 生命周期 / 能力本体论（AP-011..AP-026）](./articulation.md)
- [MTAC 架构页面](../mtac.md) —— 本分组所扩展的模态时序原语。
- [伴随](../adjunctions.md) —— AP-029 `MissedAdjoint` 的形式化支撑。
- [反事实推理](../counterfactual.md) —— AP-028 `CounterfactualBrittleness` 的形式化支撑。
