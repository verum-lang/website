---
sidebar_position: 4
title: "Composition — cog 組合代數"
description: "Composition 原語：cog 如何組合、守恆定律與 composes_with 的紀律。"
slug: "/zh-tw/docs/architecture-types/primitives/composition"
locale: "zh-tw"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — cog 組合代數 {#composition-cog-composition-algebra}

在 ATS-V 中，**組合（composition）** 是兩個 cog 之間的型別化關係，其中一個 cog 會與另一個 cog 組合（掛載／引用）。在宣告式的 `ModuleShape` 表面上，Composition 以單一串列欄位的形式呈現：

```verum
composes_with: List<Text>,    // 此 cog 所組合的同儕 cog 名稱
```

該欄位背後是一套實作於 `verum_kernel::arch_composition` 並鏡像於 `core.architecture.composition` 的型別化**組合代數** `A ⊗ B`：定義哪些 cog 可以合法地組合、權能與中繼資料如何跨邊界結合，以及產生的圖必須滿足哪些不變量。

## 1. composes_with 欄位 {#1-the-composeswith-field}

每個 cog 透過 `@arch_module(composes_with: [...])` 宣告它所組合的同儕 cog：

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

有兩種模式支配 `composes_with`：

- **`composes_with: ["a", "b", "c"]`** — 明確的同儕串列。ATS-V 階段與跨 cog 檢查器會在工作階段形狀登錄檔（session shape registry）中解析 `"a"`、`"b"` 與 `"c"`，以檢查直接與遞移的基礎相容性（`AP-005` / `AP-019`）、生命週期排序（`AP-009` / `AP-024`）、層級相容性（`AP-004`）與已撤回引用（`AP-033`）。無環性（`AP-003` / `CorpusInvariant.NoCircularDependencies`）位於 `verum_kernel::arch_anti_pattern` 與 `verum_kernel::arch_corpus` 中（尚未從 `composes_with` 接線至 `phase_ats_v`）。
- **`composes_with: []`（或省略）** — 未宣告任何對外組合的同儕（`shape_default_for_unannotated()` 會將 `composes_with` 初始化為 `[]`）。在語料庫稽核層級，`verum audit --arch-corpus` 會從跨 `.vr` 檔案的已解析 `mount` 邊建立供 `AP-003` 使用的 `composes_graph`（而非從 `composes_with` 宣告建立，且不會呼叫 `verify_corpus`）。

## 2. 組合圖 {#2-the-composition-graph}

在整個專案中，`composes_with` 宣告會驅動同儕檢查，而 `verum audit --arch-corpus` 則從跨 `.vr` 檔案的已解析 `mount` 邊建立 `AP-003` 循環圖。兩者共同模擬有向相依圖：從 cog `A` 指向 cog `B` 的邊記錄了 `A` 相依於或與 `B` 組合。

這張圖就是專案的*架構骨幹*。其中有三項性質至關重要：

1. **無環性（Acyclicity）。** 該圖必須是有向無環圖（DAG）。參與循環的 cog 會觸發 [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003)，而語料庫層級的檢查 [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies) 會捕捉跨整張圖的多跳（multi-hop）循環。
2. **權能交接紀律（Capability handoff discipline）。** 在成對組合 `A ⊗ B` 中，`B.requires` 中的每一項權能都必須由 `A.exposes` 滿足（`B.requires ⊆ A.exposes`）；任何缺少的權能皆會觸發 [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)。請參閱 [Capability 原語](./capability.md#3-capability-conservation-across-composition)。
3. **生命週期排序下的封閉性（Closure under lifecycle ordering）。** 若 `A` 引用 `B` 且 `A` 的 `Lifecycle` 等級為 `R`，則 `B` 的 `Lifecycle` 等級必須 `≥ R`（直接引用：`AP-009`；遞移引用：`AP-024`）。請參閱 [Lifecycle 原語](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline)。

這些檢查構成了*組合代數*的結構性紀律。

## 3. 四種標準組合變換 {#3-the-four-canonical-composition-moves}

[伴隨分析器（adjunction analyzer）](../adjunctions.md)（`core.architecture.adjunction`，鏡像 `verum_kernel::arch_adjunction`）將架構重構分類為四個標準伴隨對 `F ⊣ G`（外加 `CustomAdjunction(Text)`）：

| 伴隨對（`CanonicalAdjunction`） | 正向（`F`）／反向（`G`） | 形狀差異辨識器 |
|--------------------------------------|--------------------------------|------------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | 組合度減少／增加 |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | 在特化／泛化同時，基礎與階層保持穩定 |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | 當 cog 沿著接縫拆分或合併時，`composes_with` 增長／縮減 |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` 增長／縮減 |

每種變換都附帶一份由 `analyze_refactoring` 驗證並記錄於 [伴隨](../adjunctions.md) 中的保留／增益涵蓋率清單。

## 4. 跨 cog 權能流向 {#4-cross-cog-capability-flow}

當 `compose(A, B)`（`A ⊗ B`）在 `verum_kernel::arch_composition` 中評估兩個形狀時，它會強制執行權能交接，並確定性地計算組合後的 `ModuleShape` 欄位：

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

具體而言，`compose(A, B)` 會套用以下合併規則：

- **`exposes`**：`A.exposes` 與 `B.exposes` 的聯集，減去 `A.exposes` 中已被 `B.requires` 消耗的權能（這些權能會轉為內部交接，不再對外暴露）。
- **`requires`**：`A.requires` 與任何未被 `A.exposes` 滿足之 `B.requires` 的聯集（當規則 1 成功時，所有 `B.requires` 皆由 `A.exposes` 滿足，因此 `requires` 等於 `A.requires`）。
- **`preserves`**、**`consumes`**、**`composes_with`**：兩側近似集合的聯集（合併後的 `preserves` 項目仍屬於宣告，其本身並不證明行為上的保留）。
- **`foundation`**：在 `directly_subsumed_by` 偏序下較具體的基礎（`Mltt ⊑ Cic`、`Hott ⊑ Cubical`）。
- **`at_tier`**：層級交集（`compose_tiers`）；具體層級會限縮 `MultiTier` 集合，而兩個 `MultiTier` 集合則取交集。
- **`stratum`**：在 `LFnd < LCls < LClsTop` 上取下界（meet）（`LAbs` 會被拒絕）。
- **`lifecycle`**：較低等級的生命週期（`min(A.rank, B.rank)` — 組合的成熟度僅取決於其最弱的成員）。
- **`cve_closure`**：跨軸向取下界（僅當兩側皆封閉某軸向時，該軸向才算封閉；`verifiable_strategy` 取較低等級的策略）。
- **`strict`**：邏輯 AND（`A.strict && B.strict`）。
- **`capability_fields`**：`CapabilityFieldPresence { requires: false, exposes: false }`，因為組合是推導出值，而非撰寫新的宣告。

`B.requires` 中若有任何權能不存在於 `A.exposes`，將會以 [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) 拒絕 `A ⊗ B`。在 cog 主體與多跳層級上，[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) 與 [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) 會防範未宣告的主體使用與多跳權限提升。

## 5. 結合律 {#5-the-associativity-law}

對於成對相容的三元組，架構組合應滿足**結合律（associative）**：

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

對相容的三元組以不同方式加括號，在產生的形狀欄位（`foundation`、`stratum`、`tier`、`strict`、`lifecycle`）上必須一致。當巨集或多 cog 建置管線以機械化方式組裝組合時，這一點尤其重要。

在 Verum 端，`core.architecture.composition` 宣告了核心卸載橋接 `kernel_arch_composition_associative`；在核心端，針對 `verum_kernel::arch_composition` 的單元測試與性質測試直接演練了此中繼資料代數（性質測試驗證的是代數的中繼資料行為，而非證明已組合實作的行為精化）。此處失敗並不對應於標準 46 個模式目錄（`AP-001`..`AP-046`）中的獨立 `AP-NNN` 代碼 — 它會直接導致核心組合測試套件失敗。

## 6. 單位元素 {#6-the-identity-element}

顯然的單位形狀為 `shape_default_for_unannotated()`（`verum_kernel::arch::Shape::default_for_unannotated()`）：

- `exposes: []`、`requires: []`、`preserves: []`、`consumes: []`、`composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`、`declarations: Maybe.None`

組合兩個預設形狀會自然成功（`compose(u, u)` 回傳 `CompositionResult.Composed(...)`），而將未註記的 cog 與任何相容的 ZFC/LFnd 形狀組合時，不會新增任何權能需求或對外暴露。

## 7. Cog 套件組合與原始碼樹組合 {#7-cog-package-composition-vs-source-tree-composition}

`composes_with` 欄位是基於 *cog 名稱*，而非檔案路徑。無論被組合的 cog 位於何處，皆套用相同的組合規則：

- 同一原始碼樹（本機 cog）。
- 工作區相依性（同層 cog）。
- 從登錄檔抓取的 cog 套件（遠端 cog）。

架構檢查器會走訪 cog 名稱圖而忽略實體檔案配置，使組合宣告在檔案或儲存庫移動時保持不變。

## 8. 遞移組合紀律 {#8-the-transitive-composition-discipline}

一個微妙的問題：*如果 `A` 與 `B` 組合，且 `B` 與 `C` 組合，那麼 `C` 會如何影響 `A`？*

這適用兩種截然不同的機制：

- **權能表面**：在 `A ⊗ B` 中，`A.exposes` 裡被 `B.requires` 消耗的權能會轉為內部交接，並從組合後的 `exposes` 串列中移除；`B` 未再對外暴露的權能則維持封裝在 `B` 的 `Boundary`（`messages_in` / `messages_out`）之後。
- **遞移同儕紀律**：遞移同儕走訪器（`verum_kernel::arch_transitive::for_each_transitive_peer`，深度上限為 `32`）仍會沿著 `composes_with` 邊走訪 `A → B → C`，以捕捉多跳生命週期退步（[`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024)）以及多跳基礎降級（[`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019)）。

封裝會向更上層的呼叫端隱藏內部權能，但它永遠不會向遞移稽核走訪器隱藏較弱的基礎或未經證明的生命週期。

## 9. composes_with 與 CVE 生命週期 {#9-composeswith-and-cve-lifecycle}

在 `composes_with` 中宣告同儕，在 [CVE](../cve/overview.md) 的意義上即相當於一次引用（citation）。這會帶來三項直接與遞移的後果：

1. **生命週期排序** — 每個直接同儕 `B` 的 `Lifecycle` 等級必須 `≥ A` 的等級（否則為 `AP-009 LifecycleRegression`），且深度 `≥ 2` 的每個可遞移到達的同儕亦必須滿足 `rank ≥ A.rank`（否則為 `AP-024 TransitiveLifecycleRegression`）。從任何作用中的生命週期引用 `[✗]` `Retracted` cog 會觸發 `AP-033 RetractedCitationUse`。
2. **基礎相容性** — `B` 的 `Foundation` 必須等於 `A` 或與其構成直接包含關係（直接層級不符觸發 `AP-005 FoundationDrift`，遞移層級不符觸發 `AP-019 FoundationDowngrade`）。
3. **階層可採納性** — 任一側皆不可宣告 `MsfsStratum.LAbs`（`AP-011 AbsoluteBoundaryAttempt`）。

因此，組合代數*並非*自由幺半群（free monoid）— 它受到各軸向可採納性規則的約束。

## 10. 運作引擎 — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

上述討論涵蓋了*宣告式*表面 — `composes_with` 欄位、可採納性規則與守恆定律。ATS-V 亦將*運作式*表面以 Verum 端 cog `core.architecture.composition` 的形式暴露出來，該 cog 鏡像了核心端的 `verum_kernel::arch_composition` 模組。

該運作表面暴露如下：

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

在 `verum_kernel::arch_phase`（由 [`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase) 鏡像）中，`verify_composition_chain` 會跨多模組鏈呼叫核心引擎 `verum_kernel::arch_composition::compose`。針對鏈中的每一步 `(A, B)`，`compose(A, B)` 會評估四項成對的中繼資料規則：

1. 權能流向（`B.requires ⊆ A.exposes`，否則為 `AP-018 MissingHandoff`）。
2. 基礎相容性（`directly_subsumed_by`，否則為 `AP-005 FoundationDrift`）。
3. 層級相容性（`tier_compatible_with`，否則為 `AP-004 TierMixing`）。
4. 階層可採納性（兩側皆非 `LAbs`，否則為 `AP-011 AbsoluteBoundaryAttempt`）。

無環性（`AP-003 DependencyCycle` 與 `CorpusInvariant.NoCircularDependencies`）則在具備完整 `composes_with` 圖的圖層級與語料庫層級強制執行。成功時，`compose` 回傳 `CompositionResult.Composed(merged_shape)`；失敗時，回傳攜帶來自標準 46 個模式目錄（`AP-001`..`AP-046`）穩定代碼的 `CompositionResult.Rejected(violations)`。

`compose` 會檢查所提供的架構中繼資料；它不會檢視實作主體、證明行為精化，或建立執行時期所有權的對應關係。

## 11. 交叉參考 {#11-cross-references}

- [Capability 原語](./capability.md) — 透過組合流動的內容。
- [Lifecycle 原語](./lifecycle.md) — 組合必須遵守的等級紀律。
- [Foundation 原語](./foundation.md) — 組合必須遵守的後設理論設定檔。
- [Stratum 原語](./stratum.md) — 組合必須遵守的邏輯可採納性階層。
- [Boundary 原語](./boundary.md) — 邊界流量的紀律，即組合發生傳遞之處。
- [Shape](./shape.md) — 彙總承載者。
- [Corpus](./corpus.md) — 跨 cog 不變量與遞移同儕走訪器。
- [伴隨](../adjunctions.md) — 重構圖上的四個標準伴隨對。
- [運作化表面](../operationalisation.md) — 純資料輔助函式與健全性釘選的完整目錄。
- [跨端釘選測試](../cross-side-pin.md) — 對齊紀律。
- [反模式 AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003)。
- [反模式 AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008)。
- [反模式 AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009)。
- [反模式 AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018)。
