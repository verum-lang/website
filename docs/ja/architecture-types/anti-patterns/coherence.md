---
sidebar_position: 4
title: "一貫性アンチパターン — 存在論バンドへ統合"
description: "リダイレクト通知および AP-001..AP-040 カタログ完全索引。一貫性（coherence）バンドは分節（articulation）バンドと統合され、単一の存在論ページになりました。CVE 分節衛生バンド（AP-033..AP-040）も同ページに配置されています。本ページは正準的なパターン → ページ対応表です。"
slug: "/ja/docs/architecture-types/anti-patterns/coherence"
locale: "ja"
canonicalId: "architecture-types/anti-patterns/coherence"
canonicalSha256: "487980167869696f"
---

# 一貫性アンチパターン — 統合済み {#coherence-anti-patterns-merged}

従来の 4 バンド構成のカタログ（classical / articulation / coherence / MTAC）は、3 つのバンドを使用する正準アンチパターンカタログに合わせて統合されました。

1. **ケイパビリティ / 合成コア**（AP-001 .. AP-010）— [classical](./classical.md) を参照。
2. **境界 / ライフサイクル / ケイパビリティ存在論 + CVE 分節衛生**（AP-011 .. AP-026 + AP-033 .. AP-040）— [articulation](./articulation.md) を参照。このページは従来の「articulation」+「coherence」+「CVE articulation-hygiene」バンドを統合したものです。
3. **様相・時相アーキテクチャ計算**（AP-027 .. AP-032）— [mtac](./mtac.md) を参照。

この名称変更はアーキテクチャの変更では*ありません* — ドキュメントのサーフェスをカーネルの信頼できる唯一の情報源（source of truth）に合わせるためのものです。特定の AP-NNN コードを参照していたツールへの影響はなく、コード自体は安定しています。本ページは、外部リンクや grep ベースのツールが引き続き名前解決できるよう、完全なパターン → ページ対応表を備えた恒久的なリダイレクトとして存在します。

## 1. 完全カタログ索引 {#1-full-catalog-index}

全 40 パターンのカタログは 3 つのページにわたって配置されています。以下の各 `AP-NNN` コードは、バンド統合時にリダイレクトされた旧 `coherence.md#ap-XXX` アンカーを含め、定義へ直接リンクしています。

### 1.1 ケイパビリティ / 合成コア（AP-001..AP-010） {#1-1-capability-composition-core-ap-001-ap-010}

ページ: [classical.md](./classical.md)

| コード | パターン | アンカー |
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

### 1.2 境界 / ライフサイクル / ケイパビリティ存在論（AP-011..AP-026） {#1-2-boundary-lifecycle-capability-ontology-ap-011-ap-026}

ページ: [articulation.md](./articulation.md)

| コード | パターン | アンカー |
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

### 1.3 様相・時相アーキテクチャ計算（AP-027..AP-032） {#1-3-modal-temporal-architectural-calculus-ap-027-ap-032}

ページ: [mtac.md](./mtac.md)

| コード | パターン | アンカー |
|---|---|---|
| AP-027 | TemporalInconsistency        | [#ap-027](./mtac.md#ap-027) |
| AP-028 | CounterfactualBrittleness    | [#ap-028](./mtac.md#ap-028) |
| AP-029 | MissedAdjoint                | [#ap-029](./mtac.md#ap-029) |
| AP-030 | UniversalPropertyViolation   | [#ap-030](./mtac.md#ap-030) |
| AP-031 | PhantomEvolution             | [#ap-031](./mtac.md#ap-031) |
| AP-032 | YonedaInequivalentRefactor   | [#ap-032](./mtac.md#ap-032) |

### 1.4 CVE 分節衛生（AP-033..AP-040） {#1-4-cve-articulation-hygiene-ap-033-ap-040}

ページ: [articulation.md](./articulation.md)（統合済み）

| コード | パターン | アンカー |
|---|---|---|
| AP-033 | RetractedCitationUse              | [#ap-033](./articulation.md#ap-033) |
| AP-034 | HypothesisWithoutMaturationPlan   | [#ap-034](./articulation.md#ap-034) |
| AP-035 | InterpretationInMatureCorpus      | [#ap-035](./articulation.md#ap-035) |
| AP-036 | ObserverImpersonation             | [#ap-036](./articulation.md#ap-036) |
| AP-037 | BoundlessAudit                    | [#ap-037](./articulation.md#ap-037) |
| AP-038 | ImplicitSubstrate                 | [#ap-038](./articulation.md#ap-038) |
| AP-039 | AnchoringOverextension            | [#ap-039](./articulation.md#ap-039) |
| AP-040 | SelfReferenceWithoutOperator      | [#ap-040](./articulation.md#ap-040) |

## 2. バンド履歴ノート {#2-band-history-note}

統合は 2 つの段階で行われました。

1. カーネル側の `AntiPatternCode` 列挙型が再編された際、当初の 4 バンド分割（classical / articulation / coherence / MTAC）が 3 つに削減されました。それまで「coherence」とラベル付けされていた AP-018 以降のパターンが境界/ライフサイクル存在論のバリアントへと再分類され、ページヘッダが「AP-019..AP-026」から「AP-011..AP-026」に変更されて coherence の内容が articulation に統合されました。

2. CVE 分節衛生バンド（AP-033..AP-040）は articulation ページに属します — これらのパターンは cog がその CVE 解消をどのように分節化（articulate）するかを記述しており、既存の分節規律と構造的に近接しています。

カーネルの `AntiPatternCode` 列挙型はその 40 バリアントの正準サーフェスを維持しており、本ページは両方の移行を通じてドキュメント側のアンカーを安定に保つために存在します。

## 3. 相互参照 {#3-cross-reference}

- [アンチパターンカタログ概要](./overview.md) — 正準的な高レベル要約
- [クロスサイド・ピンテスト](../cross-side-pin.md) — カーネルと Verum 間のバリアント集合の整合
- [CVE 分節衛生ディープダイブ](../cve/articulation-hygiene.md)
- [監査プロトコル・サーフェス](../audit-protocol.md)
