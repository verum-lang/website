---
sidebar_position: 12
title: "架構伴隨 (Architectural adjunctions)"
description: "分析器在架構重構中辨識的四組典型伴隨：Inline ⊣ Extract、Specialise ⊣ Generalise、Decompose ⊣ Compose、Strengthen ⊣ Weaken。"
slug: "/zh-tw/docs/architecture-types/adjunctions"
locale: "zh-tw"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# 架構伴隨 {#architectural-adjunctions}

架構意義上的**伴隨（adjunction）**是一對重構函子 `(F, G)`，滿足 `F: Old → New` ⊣ `G: New → Old`——即正向轉換與其逆向對應操作配對，並附帶一份明確的見證（witness），說明哪些命題獲得保留、哪些命題得以新增。ATS-V 伴隨分析器會從變更前後的模組形狀（module shape）中辨識四組典型配對（外加使用者宣告的自訂伴隨），並針對變更前後的形狀檢查保留宣告與新增宣告。

此分析器在核心端實作於 `crates/verum_kernel/src/arch_adjunction.rs`，在 Verum 端則於 `core/architecture/adjunction.vr` 設有資料鏡像，並透過稽核閘道 `verum audit --adjunctions` 執行驗證。

## 1. 四組典型伴隨 {#1-the-four-canonical-adjunctions}

| 左伴隨（`Forward`） | 右伴隨（`Backward`） | 形狀差異辨識器（沿 `Forward` 方向） |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` 且 `foundation` 與 `stratum` 維持不變 |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

當 `direction` 為 `RefactoringDirection.Backward` 時，分類器會在執行辨識器之前交換 `(before_shape, after_shape)`，使伴隨對的兩端都映射到同一個 `CanonicalAdjunction` 變體。辨識器依優先順序測試：`StrengthenWeaken`、`DecomposeCompose`、`InlineExtract`、`SpecialiseGeneralise`，若四種典型差異皆不符合，最後則為 `CustomAdjunction(name)`。

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. 保留與新增涵蓋度 {#2-preservation-and-gain-coverage}

每個 `Refactoring` 都將變更前後的 `ModuleShape` 值與一個 `AdjunctionWitness`（來自 `core.architecture.mtac`）配對：

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

針對每次重構，`analyze_refactoring` 會執行四項檢查：

1. **分類（Classification）** — 檢視變更前後的形狀差異，以選定一個 `CanonicalAdjunction`（或自訂標籤）。
2. **伴隨對驗證（Adjoint-pair verification）** — 在 `is_adjoint_of` 下檢查 `(forward_name, backward_name)` 的結構鏡像相等性（`a.forward_name == b.backward_name && a.backward_name == b.forward_name`）。失敗會產生 `AdjunctionVerdict.BrokenAdjointPair`。
3. **保留涵蓋度（`PreservedCoverage`）** — 針對 `before_shape` 與 `after_shape` 檢查 `witness.preserved` 中的每一個 `ArchProposition`：
   - `FoundationStable` 要求 `before.foundation == after.foundation`。
   - `PublicApiUnchanged` 要求 `before.exposes == after.exposes`。
   - `HasCapability` 與自訂命題要求該命題在兩種形狀中皆成立（`held_before && held_after`）。
   若任何宣告為保留的命題失敗，判定結果即為 `AdjunctionVerdict.PreservationFailure`。
4. **新增涵蓋度（`GainedCoverage`）** — 檢查 `witness.gained` 中的每一個 `ArchProposition`，要求 `!held_before && held_after`。若任何宣告新增的命題在變更前即已為真，或在變更後未能成立，判定結果即為 `AdjunctionVerdict.GainClaimFailure`。

當所有檢查皆通過時，判定結果為 `AdjunctionVerdict.Accepted`，且 `diagnostics` 清單為空。

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Inline / Extract 伴隨追蹤組合度（composition-degree）的縮減：

- **Inline**（`Forward`）— 將輔助 cog 吸收進呼叫端，使 `after.composes_with` 縮減（`after.composes_with.len() < before.composes_with.len()`）。
- **Extract**（`Backward`）— 將邏輯拆分至輔助 cog，使 `composes_with` 重新增長回提取出的協作夥伴清單。

**典型見證**：`forward_name: "inline"`、`backward_name: "extract"`，搭配 `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`。

**實作範例**：

```verum
// 變更前 — 呼叫端與 my_app.format.user 組合
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// 變更後 — 輔助模組已內聯至 my_app.dashboard
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

由於 `composes_with` 從一個協作夥伴縮減為零，而 `foundation` 與 `exposes` 保持完全相同，分析器將此操作分類為 `InlineExtract`（`inline_extract`）並回傳 `Accepted`：

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Specialise / Generalise 伴隨追蹤在基礎與階層維持穩定下的介面收斂：

- **Specialise**（`Forward`）— 在 `foundation` 與 `stratum` 保持不變（且 `preserves` / `composes_with` 的數量未觸發更高優先順序的辨識器）的情況下，維持或縮窄 `exposes`（`after.exposes.len() <= before.exposes.len()`）。
- **Generalise**（`Backward`）— 在相同的 `foundation` 與 `stratum` 下，將 `exposes` 重新放寬至更通用的權能介面。

由於 `SpecialiseGeneralise` 在分類器優先順序中位於 `StrengthenWeaken`、`DecomposeCompose` 與 `InlineExtract` 之後，若某項變更同時修改了 `preserves` 或 `composes_with`，便會歸類於更具體的結構差異之下。

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Decompose / Compose 伴隨追蹤模組的拆分與合併：

- **Decompose**（`Forward`）— 將一個 cog 拆分為多個子 cog，使 `after.composes_with.len() > before.composes_with.len()`。
- **Compose**（`Backward`）— 將子 cog 重新合併，反轉組合度的增加。

執行 `Backward` 分支（Compose）時，分類器會在測試形狀差異之前交換 `(before_shape, after_shape)`，因此拆分與其逆向合併皆會歸類為 `DecomposeCompose`（`decompose_compose`）。

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Strengthen / Weaken 伴隨追蹤 `ModuleShape.preserves` 中宣告的邊界不變量：

- **Strengthen**（`Forward`）— 在 `preserves` 中加入一或多個 `BoundaryInvariant` 項目（`after.preserves.len() > before.preserves.len()`，例如加入 `BoundaryInvariant.AllOrNothing` 或 `BoundaryInvariant.AuthenticatedFirst`）。
- **Weaken**（`Backward`）— 從 `preserves` 移除已宣告的不變量。

`StrengthenWeaken` 在 `classify_refactoring` 中擁有最高優先順序。與其他三組典型配對相同，它也是透過相同的四分支 `AdjunctionVerdict`（`Accepted`、`BrokenAdjointPair`、`PreservationFailure`、`GainClaimFailure`）進行評估：若在弱化形狀的同時於 `witness.preserved` 中宣稱未獲保留的命題，將會產生 `PreservationFailure`。

## 7. 稽核閘道輸出 {#7-the-audit-gate-output}

`verum audit --adjunctions` 會執行一套包含六個項目的驗證測試組，涵蓋四個典型辨識器（`inline_extract`、`specialise_generalise`、`decompose_compose`、`strengthen_weaken`）、一組負向對照（`preservation_failure_pin`，其中 `foundation` 在 `FoundationStable` 條件下從 `ZfcTwoInacc` 偏移至 `Hott`，必須產生 `preservation_failure`），以及一組兩步驟鏈式組合釘選測試（`chain_composition`）。結果會寫入 `target/audit-reports/adjunctions.json`：

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

當且僅當測試組中的每個釘選項目皆符合其預期的典型分類或判定結果（包含負向對照 `preservation_failure_pin`）時，指令才會成功（`load_bearing: true`）。若任一釘選項目失敗，指令將以非零狀態碼結束。

## 8. 伴隨鏈 {#8-adjunction-chains}

伴隨可循序組合：若 `F ⊣ G` 且 `F' ⊣ G'`，則 `(F ∘ F') ⊣ (G' ∘ G)`。多步驟序列由 `RefactoringChain` 表示，並透過 `analyze_chain` 進行分析：

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

當且僅當 `step_analyses` **非空**且每一個步驟的判定結果皆為 `AdjunctionVerdict.Accepted` 時，`chain_accepted` 才為 `true`。空鏈會被拒絕（`empty_chain_rejected_pin`），以防缺少步驟的情況被誤判為有效鏈。

## 9. 重要性 {#9-why-this-matters}

將重構轉化為明確的具型別轉換，能使架構變更成為可檢查的產物：

1. **保留宣告會針對形狀進行測試。** 若某項重構宣稱 `FoundationStable` 或 `PublicApiUnchanged`，卻讓模組的 `foundation` 或 `exposes` 介面發生偏移，就會以 `PreservationFailure` 失敗。
2. **新增宣告不能空洞無實。** 若重構宣稱新增某項權能（`HasCapability`），僅在該權能變更前不存在且變更後存在時才會通過；否則將以 `GainClaimFailure` 失敗。
3. **單向變更會被標記。** 宣告重構時若缺少對應的伴隨對偶，將會被標記為 [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029)。

## 10. 交叉參考 {#10-cross-references}

- [反事實推理](./counterfactual.md) — 跨替代形狀對架構命題進行非破壞性評估。
- [MTAC](./mtac.md) — 與伴隨分析器共用的 `AdjunctionWitness`、`ArchProposition` 及模態時序原語。
- [稽核協定](./audit-protocol.md) — `--adjunctions` 閘道執行器。
- [反模式總覽](./anti-patterns/overview.md) — 包含 `AP-029 MissedAdjoint` 的 46 項模式目錄。
