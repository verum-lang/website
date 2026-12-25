---
sidebar_position: 4
title: "反模式目錄 — 完整模式索引"
description: "ATS-V 反模式目錄涵蓋所有五個區段的完整 AP-001..AP-046 模式對應頁索引：核心、本體論、MTAC、CVE 表達衛生與證明誠實。"
slug: "/zh-tw/docs/architecture-types/anti-patterns/coherence"
locale: "zh-tw"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "0ce74bebfcaec4fb"
---

# 反模式目錄 — 完整模式索引 {#anti-pattern-catalog-full-pattern-index}

ATS-V 反模式目錄定義了 **46 個典型模式**，分為五個區段，對應 `verum_kernel::arch_anti_pattern::AntiPatternBand` 與 `core.architecture.anti_patterns.AntiPatternCode`：

1. **權能 / 組合核心**（`AP-001` .. `AP-010`）— 參閱 [classical](./classical.md)。
2. **邊界 / 生命週期 / 權能本體論**（`AP-011` .. `AP-026`）— 參閱 [articulation](./articulation.md)。
3. **模態時序架構演算**（`AP-027` .. `AP-032`）— 參閱 [mtac](./mtac.md)。
4. **CVE 表達衛生**（`AP-033` .. `AP-040`）— 參閱 [articulation（CVE-AH 區段）](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)。
5. **證明誠實與防範獎勵駭客**（`AP-041` .. `AP-046`）— 參閱 [overview（證明誠實區段）](./overview.md#proof-honesty-band-ap-041--ap-046)。

本頁提供單一的模式對錨點索引，涵蓋典型目錄中的每一個 `ATS-V-AP-NNN` 代碼。

## 1. 完整目錄索引 {#1-full-catalog-index}

下表中的每一個 `AP-NNN` 代碼皆直接連結至其規格條目。

### 1.1 權能 / 組合核心 (AP-001..AP-010) {#1-1-capability-composition-core-ap-001-ap-010}

頁面：[classical.md](./classical.md)

| 代碼 | 模式 | 錨點 |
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

### 1.2 邊界 / 生命週期 / 權能本體論 (AP-011..AP-026) {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

頁面：[articulation.md](./articulation.md)

| 代碼 | 模式 | 錨點 |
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

### 1.3 模態時序架構演算 (AP-027..AP-032) {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

頁面：[mtac.md](./mtac.md)

| 代碼 | 模式 | 錨點 |
|---|---|---|
| AP-027 | TemporalInconsistency         | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness     | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                 | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation    | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution              | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor    | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE 表達衛生 (AP-033..AP-040) {#1-4-cve-articulation-hygiene-ap-033-ap-040}

頁面：[articulation.md](./articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)

| 代碼 | 模式 | 錨點 |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

### 1.5 證明誠實與防範獎勵駭客 (AP-041..AP-046) {#1-5-proof-honesty-anti-reward-hacking-ap-041-ap-046}

頁面：[overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)

| 代碼 | 模式 | 錨點 |
|---|---|---|
| AP-041 | VacuousContract               | [#ap-041](./overview.md#ap-041) |
| AP-042 | SilentAdmitLeak               | [#ap-042](./overview.md#ap-042) |
| AP-043 | BareBoolWitnessField          | [#ap-043](./overview.md#ap-043) |
| AP-044 | MissingNonVacuityWitness      | [#ap-044](./overview.md#ap-044) |
| AP-045 | UncertifiedBuiltinOrAxiom     | [#ap-045](./overview.md#ap-045) |
| AP-046 | MissingNegativeControl        | [#ap-046](./overview.md#ap-046) |

## 2. 區段分組說明 {#2-band-history-note}

核心的 `AntiPatternBand` 列舉將 46 個典型代碼劃分為五個區段（`Core`、`Base`、`Mtac`、`CveAh`、`ProofHonesty`），並依下列方式對應至文件頁面：

- `Core`（`AP-001..AP-010`）位於 [classical.md](./classical.md)。
- `Base`（`AP-011..AP-026`）與 `CveAh`（`AP-033..AP-040`）共同位於 [articulation.md](./articulation.md)，彙整邊界 / 生命週期本體論與 CVE 表達衛生紀律。
- `Mtac`（`AP-027..AP-032`）位於 [mtac.md](./mtac.md)。
- `ProofHonesty`（`AP-041..AP-046`）連同[證明誠實稽核](../../verification/proof-honesty.md)索引並詳述於 [overview.md](./overview.md#proof-honesty-band-ap-041--ap-046)。

## 3. 交叉參考 {#3-cross-reference}

- [反模式目錄總覽](./overview.md) — 典型目錄摘要、嚴重性表格與 `AP-041..AP-046` 定義
- [跨端釘選測試](../cross-side-pin.md) — 核心與 Verum 之間的變體集合對齊
- [CVE 表達衛生深入探討](../cve/articulation-hygiene.md)
- [稽核協定介面](../audit-protocol.md)
- [證明誠實稽核](../../verification/proof-honesty.md)
