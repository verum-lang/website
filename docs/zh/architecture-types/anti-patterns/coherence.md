---
sidebar_position: 4
title: "反模式目录 — 完整模式索引"
description: "ATS-V 反模式目录中覆盖全部五个分组（core、ontology、MTAC、CVE 表述卫生与证明诚实性）的完整 AP-001..AP-046 模式到页面索引。"
slug: "/zh/docs/architecture-types/anti-patterns/coherence"
locale: "zh"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# 反模式目录 — 完整模式索引 {#anti-pattern-catalog-full-pattern-index}

ATS-V 反模式目录定义了 **46 项规范模式**，划分为五个分组，与 `verum_kernel::arch_anti_pattern::AntiPatternBand` 以及 `core.architecture.anti_patterns.AntiPatternCode` 一一对应：

1. **能力 / 组合核心**（`AP-001` .. `AP-010`）—— 见 [classical](./classical.md)。
2. **边界 / 生命周期 / 能力本体论**（`AP-011` .. `AP-026`）—— 见 [articulation](./articulation.md)。
3. **模态时序架构演算**（`AP-027` .. `AP-032`）—— 见 [mtac](./mtac.md)。
4. **CVE 表述卫生**（`AP-033` .. `AP-040`）—— 见 [articulation（CVE-AH 分组）](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)。
5. **证明诚实性与防奖励投机**（`AP-041` .. `AP-046`）—— 见 [overview（证明诚实性分组）](./overview.md#proof-honesty-band-ap-041--ap-046)。

本页提供单一的模式到锚点索引，覆盖规范目录中的每一个 `ATS-V-AP-NNN` 编号。

## 1. 完整目录索引 {#1-full-catalog-index}

下方的每一个 `AP-NNN` 编号均直接链接到其规范条目。

### 1.1 能力 / 组合核心（AP-001..AP-010） {#1-1-capability-composition-core-ap-001-ap-010}

所在页面：[classical.md](./classical.md)

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-001 | CapabilityEscalation          | [#ap-001](./classical.md#ap-001) |
| AP-002 | CapabilityLeak                | [#ap-002](./classical.md#ap-002) |
| AP-003 | DependencyCycle               | [#ap-003](./classical.md#ap-003) |
| AP-004 | TierMixing                    | [#ap-004](./classical.md#ap-004) |
| AP-005 | FoundationDrift               | [#ap-005](./classical.md#ap-005) |
| AP-006 | RegisterMixing                | [#ap-006](./classical.md#ap-006) |
| AP-007 | TxStraddling                  | [#ap-007](./classical.md#ap-007) |
| AP-008 | ResourceStraddling            | [#ap-008](./classical.md#ap-008) |
| AP-009 | LifecycleRegression           | [#ap-009](./classical.md#ap-009) |
| AP-010 | CveIncomplete                 | [#ap-010](./classical.md#ap-010) |

### 1.2 边界 / 生命周期 / 能力本体论（AP-011..AP-026） {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

所在页面：[articulation.md](./articulation.md)

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-011 | AbsoluteBoundaryAttempt       | [#ap-011](./articulation.md#ap-011) |
| AP-012 | InvariantViolation            | [#ap-012](./articulation.md#ap-012) |
| AP-013 | DanglingMessageType           | [#ap-013](./articulation.md#ap-013) |
| AP-014 | UnauthenticatedCrossing       | [#ap-014](./articulation.md#ap-014) |
| AP-015 | DeterministicViolation        | [#ap-015](./articulation.md#ap-015) |
| AP-016 | CapabilityDuplication         | [#ap-016](./articulation.md#ap-016) |
| AP-017 | OrphanCapability              | [#ap-017](./articulation.md#ap-017) |
| AP-018 | MissingHandoff                | [#ap-018](./articulation.md#ap-018) |
| AP-019 | FoundationDowngrade           | [#ap-019](./articulation.md#ap-019) |
| AP-020 | TimeBoundLeakage              | [#ap-020](./articulation.md#ap-020) |
| AP-021 | PersistenceMismatch           | [#ap-021](./articulation.md#ap-021) |
| AP-022 | CapabilityLaundering          | [#ap-022](./articulation.md#ap-022) |
| AP-023 | FoundationForgery             | [#ap-023](./articulation.md#ap-023) |
| AP-024 | TransitiveLifecycleRegression | [#ap-024](./articulation.md#ap-024) |
| AP-025 | DeclarationDrift              | [#ap-025](./articulation.md#ap-025) |
| AP-026 | FoundationContentMismatch     | [#ap-026](./articulation.md#ap-026) |

### 1.3 模态时序架构演算（AP-027..AP-032） {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

所在页面：[mtac.md](./mtac.md)

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE 表述卫生（AP-033..AP-040） {#1-4-cve-articulation-hygiene-ap-033-ap-040}

所在页面：[articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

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

### 1.5 证明诚实性与防奖励投机（AP-041..AP-046） {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

所在页面：[overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| 编号 | 模式 | 锚点 |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. 分组归类说明 {#2-band-history-note}

内核的 `AntiPatternBand` 枚举将 46 个规范编号划分为五个分组（`Core`、`Base`、`Mtac`、`CveAh`、`ProofHonesty`），映射到文档页面如下：

- `Core`（`AP-001..AP-010`）位于 [classical.md](./classical.md)。
- `Base`（`AP-011..AP-026`）与 `CveAh`（`AP-033..AP-040`）共同位于 [articulation.md](./articulation.md)，将边界/生命周期本体论与 CVE 表述卫生规范归为一处。
- `Mtac`（`AP-027..AP-032`）位于 [mtac.md](./mtac.md)。
- `ProofHonesty`（`AP-041..AP-046`）在 [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046) 中建立索引并详细说明，并与[证明诚实性审计](../../verification/proof-honesty.md)配套。

## 3. 交叉引用 {#3-cross-reference}

- [反模式目录概览](./overview.md) —— 规范目录摘要、严重级别表以及 `AP-041..AP-046` 定义
- [跨侧锁定测试](../cross-side-pin.md) —— 内核与 Verum 之间的变体集合对齐
- [CVE 表述卫生深度解析](../cve/articulation-hygiene.md)
- [审计协议接口](../audit-protocol.md)
- [证明诚实性审计](../../verification/proof-honesty.md)
