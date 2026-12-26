---
sidebar_position: 5
title: "模态时序反模式（AP-027 .. AP-032）"
description: "MTAC 分组：时序不一致、反事实脆弱性、缺失伴随、泛性质违背、幻影演进、Yoneda 不等价重构。"
slug: "/zh/docs/architecture-types/anti-patterns/mtac"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# 模态时序反模式（AP-027 .. AP-032） {#modal-temporal-anti-patterns-ap-027-ap-032}

第 3 分组涵盖**模态时序架构演算（modal-temporal architectural calculus）**中的架构缺陷（依据规范 §20–§23）。该分组中的模式除了 cog 的 `Shape` 之外，还需要额外的输入——具体而言，即 [`DiagnosticContext`](../../reference/glossary) 中的以下字段：`temporal_samples`、`counterfactual_pairs`、`refactorings_without_adjoint`、`claimed_universal_property` / `uniqueness_witness`、`declared_evolutions` 以及 `yoneda_observer_diff`。

因此，这些模式在 **bundle** 阶段触发，此时审计门禁能够访问整个项目以及审计测试框架所提供的模态时序样本。

本页转述了 `crates/verum_kernel/src/arch_anti_pattern.rs` 中每个条目的谓词。关于目录的整体结构，请参阅[反模式概览](./overview.md)。关于 MTAC 原语本身，请参阅[MTAC 架构页面](../mtac.md)。

---

## AP-027 — TemporalInconsistency {#ap-027}

**严重级别：** error · **阶段：** bundle · **分组：** mtac

**谓词。** `forall (t1, shape1), (t2, shape2) ∈ DiagnosticContext.temporal_samples. shape1.foundation == shape2.foundation`。在任意一对采样时间点之间（当提供至少两个样本时），cog 的基础体系必须保持稳定。

**为何重要。** MTAC 的 `Always(Φ)` 不变量要求 `Φ` 在每一个未来时间点均成立。基础体系的稳定性正是这一要求在架构上的规范实例：一个在 `t₀` 时刻属于 HoTT 而在 `t₁` 时刻变为 Cubical 的 cog 具有两个截然不同的元理论基础体系，任何跨越该时序边界引用的定理都会丧失其元理论强度。

**诊断信息。**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**修复方案。** 要么沿演进轨迹对齐基础体系（在所有时间样本中保持单一基础体系），要么通过 `@arch_corpus(foundation_bridges: [...])` 或 `@framework(bridge_corpus, ...)` 声明显式的基础体系桥接。

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**严重级别：** warning · **阶段：** bundle · **分组：** mtac

**谓词。** `forall pair ∈ DiagnosticContext.counterfactual_pairs. !pair.stability_invariants.is_empty()`。每一个声明的反事实决策对都必须指定至少一条在基准决策与替代决策之间进行评估的稳定性不变量。

**为何重要。** 反事实脆弱性在架构上相当于凭借缺乏证据而宣称稳定性：若一次决策替换的 `stability_invariants` 列表为空，就等于未对选择替代决策后哪些性质能够保持做出任何断言。

**修复方案。** 为每个 `CounterfactualPair` 填充 `stability_invariants`（例如 `[ArchProposition.PublicApiUnchanged, ArchProposition.FoundationStable]`），并通过反事实评估器验证所列出的每一条不变量在两种决策下均成立。

---

## AP-029 — MissedAdjoint {#ap-029}

**严重级别：** warning · **阶段：** bundle · **分组：** mtac

**谓词。** `DiagnosticContext.refactorings_without_adjoint.is_empty()`。每一个声明的重构都必须声明其逆向伴随对（通过 [`core.architecture.mtac`](../mtac.md) 中的 `AdjunctionWitness`）。

**为何重要。** 重构是函子 `F: Old → New`。缺少右伴随 `G: New → Old` 的重构无法被撤销——架构由此丧失了可逆选择空间。每一种规范重构（`Inline ⊣ Extract`、`Specialise ⊣ Generalise`、`Decompose ⊣ Compose`、`Strengthen ⊣ Weaken`）都是一对伴随；只声明其中一半违背了可逆性规范。

**修复方案。** 在 [`AdjunctionWitness`](../adjunctions)（包含 `forward_name`、`backward_name`、`preserved` 和 `gained`）中为每项重构配对相应的逆向伴随，或者将该演进显式标记为不可逆（`Reversibility.Irreversible`）。

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**严重级别：** error · **阶段：** bundle · **分组：** mtac

**谓词。** `DiagnosticContext.claimed_universal_property.is_some() ⇒ DiagnosticContext.uniqueness_witness.is_some()`。每一项对泛性质唯一性（universal-property uniqueness）的声明都必须附带一个见证。

**为何重要。** 泛性质声明（“这是满足 X 的唯一 cog”）比存在性声明更强；若没有唯一性见证，该 cog 便无法作为 Yoneda 规范模型。

**修复方案。** 在泛性质声明旁提供 `uniqueness_witness`，或将该声明弱化为存在性声明。

---

## AP-031 — PhantomEvolution {#ap-031}

**严重级别：** warning · **阶段：** bundle · **分组：** mtac

**谓词。** `forall e : ArchEvolution ∈ DiagnosticContext.declared_evolutions. !e.trigger.is_empty() ∧ e.trigger != "never"`。每条已声明的演进路径都必须具备具体的、可满足的触发条件，而不能是空字符串或 `"never"`。

**为何重要。** 幻影演进（phantom evolution）是指架构*声明了*一个永远不可能触发的演进路径。这会误导人工审查者与自动化工具，令其误以为存在升级路径，而实际上系统永远无法触达该触发条件。

**修复方案。** 为 `ArchEvolution` 条目提供具体的触发条件，或移除该演进声明。

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**严重级别：** error · **阶段：** bundle · **分组：** mtac

**谓词。** `forall (observer, equivalent) ∈ DiagnosticContext.yoneda_observer_diff. equivalent == true`，且（依据 AT-3 闭合检查 `check_yoneda_canonical_roster_complete_v`）`yoneda_verdicts_claimed` 中每一条声称 `equivalent: true` 的裁决都必须覆盖全部五个规范观察者（`EndUser`、`PeerCog`、`Stakeholder`、`Auditor`、`Adversary`）。

**为何重要。** 根据架构 Yoneda 原理，两个架构是 Yoneda 等价的，当且仅当每一个规范观察者的投影一致（见 [`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)）。如果某项重构声称 Yoneda 等价却改变了任一观察者的投影——或在检查中遗漏了规范观察者——则属于不可靠的等价声明。

**修复方案。** 更新重构使全部五个规范观察者（`observer_full_canonical_roster()`）达成一致，或者将该声明降级为更弱的结构关系并通知受影响的观察者。

---

## 另请参阅 {#see-also}

- [反模式目录概览](./overview.md) —— 包含完整 46 条目表格与证明诚实性分组（AP-041..AP-046）的索引页面。
- [能力 / 组合核心（AP-001..AP-010）](./classical.md)
- [边界 / 生命周期 / 能力本体论 + CVE 表述卫生（AP-011..AP-026 + AP-033..AP-040）](./articulation.md)
- [MTAC 架构页面](../mtac.md) —— 本分组所扩展的模态时序原语。
- [伴随](../adjunctions.md) —— AP-029 `MissedAdjoint` 的形式化支撑。
- [反事实推理](../counterfactual.md) —— AP-028 `CounterfactualBrittleness` 的形式化支撑。
