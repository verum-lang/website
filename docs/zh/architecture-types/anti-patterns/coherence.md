---
sidebar_position: 4
title: "一致性反模式 — 已合并至本体论分组"
description: "重定向说明与完整的 AP-001..AP-040 目录索引。一致性（coherence）分组已与表述（articulation）分组合并为统一的本体论页面；CVE 表述卫生分组（AP-033..AP-040）也位于该页面。本页提供规范的模式 → 页面映射关系。"
slug: "/zh/docs/architecture-types/anti-patterns/coherence"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "487980167869696f"
---

# 一致性反模式 — 已合并 {#coherence-anti-patterns-merged}

此前的四分组目录（classical / articulation / coherence / MTAC）已整合为与规范反模式目录一致的三分组结构：

1. **能力 / 组合核心**（AP-001 .. AP-010）—— 见 [classical](./classical.md)。
2. **边界 / 生命周期 / 能力本体论 + CVE 表述卫生**（AP-011 .. AP-026 + AP-033 .. AP-040）—— 见 [articulation](./articulation.md)。该页面合并了原有的“articulation”、“coherence”以及“CVE 表述卫生”三个分组。
3. **模态时序架构演算**（AP-027 .. AP-032）—— 见 [mtac](./mtac.md)。

此次重命名*并非*架构变更——它旨在使文档界面与内核的权威数据源保持一致。引用特定 `AP-NNN` 编号的工具链不受影响，这些编号本身保持稳定。本页作为永久重定向索引保留，并提供完整的模式 → 页面映射，确保外部链接与基于 grep 的检索工具能够继续正常解析。

## 1. 完整目录索引 {#1-full-catalog-index}

包含 40 个模式的目录分布在以下三个页面中。下方的每一个 `AP-NNN` 编号均直接链接到其定义位置，包括在分组合并时重定向的旧版 `coherence.md#ap-XXX` 锚点。

### 1.1 能力 / 组合核心（AP-001..AP-010） {#1-1-capability-composition-core-ap-001-ap-010}

所在页面：[classical.md](./classical.md)

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-001 | CapabilityEscalation         | [#ap-001](./classical.md#ap-001) |
| AP-002 | CapabilityLeak               | [#ap-002](./classical.md#ap-002) |
| AP-003 | DependencyCycle              | [#ap-003](./classical.md#ap-003) |
| AP-004 | TierMixing                   | [#ap-004](./classical.md#ap-004) |
| AP-005 | FoundationDrift              | [#ap-005](./classical.md#ap-005) |
| AP-006 | RegisterMixing               | [#ap-006](./classical.md#ap-006) |
| AP-007 | TxStraddling                 | [#ap-007](./classical.md#ap-007) |
| AP-008 | ResourceStraddling           | [#ap-008](./classical.md#ap-008) |
| AP-009 | LifecycleRegression          | [#ap-009](./classical.md#ap-009) |
| AP-010 | CveIncomplete                | [#ap-010](./classical.md#ap-010) |

### 1.2 边界 / 生命周期 / 能力本体论（AP-011..AP-026） {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

所在页面：[articulation.md](./articulation.md)

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-011 | AbsoluteBoundaryAttempt      | [#ap-011](./articulation.md#ap-011) |
| AP-012 | InvariantViolation           | [#ap-012](./articulation.md#ap-012) |
| AP-013 | DanglingMessageType          | [#ap-013](./articulation.md#ap-013) |
| AP-014 | UnauthenticatedCrossing      | [#ap-014](./articulation.md#ap-014) |
| AP-015 | DeterministicViolation       | [#ap-015](./articulation.md#ap-015) |
| AP-016 | CapabilityDuplication        | [#ap-016](./articulation.md#ap-016) |
| AP-017 | OrphanCapability             | [#ap-017](./articulation.md#ap-017) |
| AP-018 | MissingHandoff               | [#ap-018](./articulation.md#ap-018) |
| AP-019 | FoundationDowngrade          | [#ap-019](./articulation.md#ap-019) |
| AP-020 | TimeBoundLeakage             | [#ap-020](./articulation.md#ap-020) |
| AP-021 | PersistenceMismatch          | [#ap-021](./articulation.md#ap-021) |
| AP-022 | CapabilityLaundering         | [#ap-022](./articulation.md#ap-022) |
| AP-023 | FoundationForgery            | [#ap-023](./articulation.md#ap-023) |
| AP-024 | TransitiveLifecycleRegression| [#ap-024](./articulation.md#ap-024) |
| AP-025 | DeclarationDrift             | [#ap-025](./articulation.md#ap-025) |
| AP-026 | FoundationContentMismatch    | [#ap-026](./articulation.md#ap-026) |

### 1.3 模态时序架构演算（AP-027..AP-032） {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

所在页面：[mtac.md](./mtac.md)

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-027 | TemporalInconsistency        | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness    | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation   | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution             | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor   | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE 表述卫生（AP-033..AP-040） {#1-4-cve-articulation-hygiene-ap-033-ap-040}

所在页面：[articulation.md](./articulation.md)（已合并）

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

## 2. 分组历史说明 {#2-band-history-note}

此次合并分两步完成：

1. 随着内核侧 `AntiPatternCode` 枚举的重组，最初的四分组划分（classical / articulation / coherence / MTAC）精简为三组：原先标为“coherence”的 AP-018 之后的模式被重新归类为边界/生命周期本体论变体，页面标题也由“AP-019..AP-026”更改为“AP-011..AP-026”，将 coherence 内容并入 articulation 页面。
2. CVE 表述卫生分组（AP-033..AP-040）归属 articulation 页面——这些模式描述了 cog 如何表述其 CVE 义务消除（CVE discharge），在结构上与现有的表述规范密切相关。

内核的 `AntiPatternCode` 枚举依然保持其 40 个变体的规范接口；本页面的作用是在这两次调整后维持文档侧锚点的稳定性。

## 3. 交叉引用 {#3-cross-reference}

- [反模式目录概览](./overview.md) —— 规范的高层概览
- [跨侧锁定测试](../cross-side-pin.md) —— 内核/Verum 之间的变体集合对齐
- [CVE 表述卫生深度解析](../cve/articulation-hygiene.md)
- [审计协议接口](../audit-protocol.md)
