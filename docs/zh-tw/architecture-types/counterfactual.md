---
sidebar_position: 11
title: "反事實推理引擎"
description: "針對架構 Shape 進行非破壞性的「假設（what if?）」推理 —— 橫跨 11 項基準指標與四種關聯式 InvariantStatus 判定，比較基準決策與替代決策。"
slug: "/zh-tw/docs/architecture-types/counterfactual"
locale: "zh-tw"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# 反事實推理引擎 {#counterfactual-reasoning-engine}

ATS-V 隨附一個**非破壞性反事實評估器**（non-destructive counterfactual evaluator）—— 一套能在不修改任何原始碼、不切換實作，也不干擾執行中建置的情況下，分別在基準決策與替代決策下評估 cog 架構形狀（shape）的推理引擎。

這兩項決策皆保持為純資料（核心端為 `Shape`，Verum 端為 `ModuleShape`）。此引擎實作於 `crates/verum_kernel/src/arch_counterfactual.rs`，並鏡像對應於 `core/architecture/counterfactual.vr`；稽核閘門 `verum audit --counterfactual` 會執行此引擎，並將結果寫入 `target/audit-reports/counterfactual.json`。

本頁記錄此引擎的四分支判定、標準命題與指標目錄、`CounterfactualReport` 結構定義（schema）、空不變量健全性契約，以及預設稽核測試組。

## 1. 動機與使用案例 {#1-the-motivating-use-cases}

此引擎能回答的三個具體架構問題。

### 1.1 *「這個不變量是否脆弱？」* {#1-1-is-this-invariant-fragile}

cog 會在 `CounterfactualPair` 中宣告穩定性不變量 —— 例如，當從一項後端決策（`use_pgsql`）切換至替代方案（`use_sqlite`）時，其基礎保持不變（`FoundationStable`），且其公開揭露的權能維持完整（`PublicApiUnchanged`）。

引擎會跨越 `(base_shape, alt_shape)` 評估每一個已宣告的 `ArchProposition`，將每個結果分類至四個 `InvariantStatus` 分支之一，並回報 `overall_stable` 是否成立。

### 1.2 *「在替代決策下，哪些指標會發生偏移？」* {#1-2-what-metrics-shift-under-an-alternative-decision}

在拍板定案儲存、網路或框架變更之前，工程師可建構替代形狀，並跨越 11 項基準指標目錄 `ArchMetric` 將其與基準形狀進行比較。引擎會對兩個形狀分別投影各項指標、標記所有 `diverges: true` 的項目，並計算 `diverging_metric_count`，而無須將任一實作具現化。

### 1.3 *「反事實評估器本身是否維持存活？」* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

抱持懷疑態度的審查者可能會問，反事實閘門是否會靜默地將不同的判定折疊成單一的通過分支。`verum audit --counterfactual` 閘門會執行一組包含五個項目的健全性測試組，涵蓋全部四個 `InvariantStatus` 分支（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`）。只要核心引擎中的分支路由發生偏移，至少會有一個項目無法通過其釘選（pin），閘門便會以非零狀態碼結束。

## 2. 四分支判定 {#2-the-four-arm-verdict}

針對跨越 `(base_shape, alt_shape)` 評估的每一個穩定性不變量，引擎會發出四種 `InvariantStatus` 變體之一：

| 判定 | 診斷標籤 | 含義 |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | 該命題在基準形狀與替代形狀下皆成立。這是滿足反事實穩定性（`is_stable() == true`）的**唯一**分支。 |
| **`HoldsBaseOnly`** | `holds_base_only` | 該命題僅在基準形狀下成立，在替代形狀下則不成立 —— 架構在此項替換下相當脆弱。 |
| **`HoldsAltOnly`** | `holds_alt_only` | 該命題僅在替代形狀下成立，在基準形狀下並不成立 —— 切換將會引入此性質，因此它相依於決策而非穩定。 |
| **`HoldsNeither`** | `holds_neither` | 該命題在兩個形狀下皆不成立，或關聯式不變量（`FoundationStable` / `PublicApiUnchanged`）在基準與替代方案之間發生分歧。 |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

穩定性是嚴格關聯式的：`overall_stable` 為 `true` 若且唯若 `invariant_evaluations` 非空且**每一個**項目的評估結果皆為 `HoldsBoth`。位於 `core/architecture/counterfactual.vr` 中的健全性釘選 `invariant_status_uniqueness_pin()`（鏡像對應於 `crates/verum_kernel/src/arch_counterfactual.rs` 中的 `architectural_pin_only_holds_both_is_stable`）強制確保 `HoldsBoth` 是唯一的穩定分支。

## 3. 基本型別 —— `ArchProposition` 與 `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

引擎運作於兩個標準列舉型別以及來自 `core.architecture.mtac`（`crates/verum_kernel/src/arch_mtac.rs`）的 `CounterfactualPair` 輸入記錄之上：

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` —— 符號不變量 {#3-1-archproposition-symbolic-invariants}

`ArchProposition`（宣告於 `core/architecture/mtac.vr` 與 `crates/verum_kernel/src/arch_mtac.rs`）具有四個標準變體：

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`**（標籤 `"has_capability"`，核心端為 `HasCapability { capability_tag }`）：檢查 `shape.exposes` 或 `shape.requires` 中的任一權能是否透過 `capability_tag(c)` / `c.tag()` 符合 `capability_tag`。此變體會在兩個形狀上獨立評估，因此可能產生全部四個 `InvariantStatus` 分支。
- **`FoundationStable`**（標籤 `"foundation_stable"`）：跨越成對形狀的關聯式檢查 —— 當 `base_shape.foundation == alt_shape.foundation` 時為 `HoldsBoth`，否則為 `HoldsNeither`。
- **`PublicApiUnchanged`**（標籤 `"public_api_unchanged"`）：跨越成對形狀的關聯式檢查 —— 當 `base_shape.exposes == alt_shape.exposes` 時為 `HoldsBoth`，否則為 `HoldsNeither`。
- **`CustomProposition(description)`**（標籤 `"custom"`，核心端為 `Custom { name }`）：無內建核心評估器的擴充性分支；`proposition_holds` 保守地回傳 `false`（`HoldsNeither`）。

### 3.2 `ArchMetric` —— 量化基準 {#3-2-archmetric-quantitative-baseline}

`ArchMetric` 會將數值或類別量測值從 `Shape` / `ModuleShape` 投影至 `MetricValue`（Verum 端為 `IntegerMetric(Int)` / `FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric`；核心端為 `Integer(i64)` / `Float(f64)` / `Categorical(String)` / `Unknown`）。

當呼叫端將空的指標切片（slice）傳遞給 `evaluate_counterfactual` 時，引擎會執行標準的 **11 項指標基準**（`ArchMetric::baseline_set()`）：

| 變體 | 診斷標籤 | 從 `Shape` / `ModuleShape` 投影的來源 |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | 橫跨 `exposes` + `requires` 的 `Capability.Read` 項目數 |
| `WriteCapabilityCount` | `write_capability_count` | 橫跨 `exposes` + `requires` 的 `Capability.Write` 項目數 |
| `NetworkCapabilityCount` | `network_capability_count` | 橫跨 `exposes` + `requires` 的 `Capability.Network` 項目數 |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`、`LCls = 1`、`LClsTop = 2`、`LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()`（`0..=3`） |
| `StrictModeFlag` | `strict_mode_flag` | 當 `shape.strict` 為 `true` 時為 `1`，否則為 `0` |

第十二個可擴充變體 `CustomMetric(Text)`（核心端為 `Custom { name }`，標籤 `"custom"`）會投影為 `UnknownMetric` / `MetricValue::Unknown`，作為自舉分析（self-hosted analysis）的擴充掛鉤。

每個 `MetricComparison` 會使用 `MetricValue::equivalent` 比較 `base` 與 `alt`，並設定 `diverges: !base.equivalent(&alt)`。

## 4. `CounterfactualReport` 結構定義 {#4-the-counterfactualreport-schema}

每次呼叫 `evaluate_counterfactual` 皆會回傳一個 `CounterfactualReport`（位於 `core/architecture/counterfactual.vr` 與 `crates/verum_kernel/src/arch_counterfactual.rs`）：

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

以 `schema_version: 1` 序列化時，`CounterfactualReport` 具備如下的 JSON 配置（此處比較一個未加註記的形狀與一個揭露了 `Capability.Read(ResourceTag.Logger)` 的形狀）：

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

CLI 指令 `verum audit --counterfactual` 會將外層報告封套寫入 `target/audit-reports/counterfactual.json`，其中包含 `schema_version: 1`、`kernel_version`、`discipline: "ats_v_counterfactual_reasoning"`、`load_bearing`、`baseline_metric_count: 11`、`battery_size: 5` 與 `entries`（測試組中每個案例對應一個物件，包含 `entry`、`pair_name`、`base_decision`、`alt_decision`、`expected_status`、`observed_statuses`、`diverging_metric_count`、`overall_stable`、`metric_comparisons`、`invariant_evaluations`、`pin_ok` 及 `schema_version`）。

## 5. 空不變量的處理方式 {#5-empty-invariant-handling}

當 `pair.stability_invariants` 為空時，引擎會將 **`overall_stable` 設為 `false`** 並回傳 `invariant_evaluations: []` —— 拒絕從缺乏證據的情況中合成出正面的穩定性判定。

兩端皆強制執行此契約：

- 核心端（`crates/verum_kernel/src/arch_counterfactual.rs`）：
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`，由 `report_no_invariants_is_unstable_by_default` 進行釘選。
- Verum 端（`core/architecture/counterfactual.vr`）：
  當 `r.invariant_evaluations.len() == 0` 時，`report_overall_stable_predicate(&report)` 回傳 `false`，由 `empty_invariants_unstable_pin()` 進行釘選。
- 反模式目錄：提交具有空 `stability_invariants` 列表的 `CounterfactualPair` 會觸發 [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028)。

## 6. 五項目預設測試組 {#6-the-five-entry-default-battery}

`verum audit --counterfactual`（`crates/verum_cli/src/commands/audit.rs`）會針對 11 項指標基準（`ArchMetric::baseline_set()`）執行一組包含五個項目的合成測試組，以釘選每一個 `InvariantStatus` 分支：

| # | 測試組項目 | `pair_name` | 不變量 | 預期狀態 |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`、`PublicApiUnchanged`（base == alt） | `holds_both`（`HoldsBoth`） |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable`（`ZfcTwoInacc` 對比 `Hott`） | `holds_neither`（`HoldsNeither`） |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged`（空 `exposes` 對比 `Read(Logger)`） | `holds_neither`（`HoldsNeither`） |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")`（空對比 `Read(Logger)`） | `holds_alt_only`（`HoldsAltOnly`） |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")`（`Read(Logger)` 對比空） | `holds_base_only`（`HoldsBaseOnly`） |

全部四個 `InvariantStatus` 分支皆會被執行到。每個項目都會驗證引擎觀測到的狀態是否符合 `expected_status`（`pin_ok: true`）；唯有測試組中的每一個項目都通過釘選時，`load_bearing` 才會為 `true`。

## 7. 解讀 `HoldsBaseOnly` 報告 {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly`（及其對稱的 `HoldsAltOnly`）表示某項架構性質相依於所選定的決策：

1. 檢視 `CounterfactualReport` 中的 `invariant_evaluations`，查看是哪一個 `ArchProposition` 回傳了 `HoldsBaseOnly` 或 `HoldsAltOnly`（進而導致 `overall_stable` 為 `false`）。
2. 檢視 `metric_comparisons` 中 `diverges: true` 的項目以及 `diverging_metric_count`，準確掌握在 `base_decision` 與 `alt_decision` 之間，哪些權能計數、邊界不變量、組合度（composition degree）、層級（stratum）、CVE 完備度或嚴格模式旗標發生了變化。
3. 判斷此相依性是否為刻意設計：
   - **刻意設計** —— 該權能或 API 介面確實僅屬於單一分支；請在架構記錄中明確保留該項決策。
   - **非刻意發生** —— 調整替代形狀（或縮減所揭露／所需的權能介面），並重新評估，直到所有已宣告的穩定性不變量皆回報 `HoldsBoth`。

## 8. 自訂反事實情境 {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` 會執行內建的五項目健全性測試組；它不會從 `verum.toml` 載入自訂情境表。自訂的反事實比較是透過程式設計方式對核心引擎建構，或以 Verum 端的資料鏡像來表示：

- **單一配對（核心端）：**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  —— 對 `metrics` 傳入 `&[]` 時，將自動評估全部 11 項基準指標。
- **多替代方案批次處理（核心端）：**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  —— 針對一組 `(alt_name, alt_shape)` 配對的切片評估單一基準形狀，為每個替代方案回傳一個 `CounterfactualReport`，其中 `pair_name` 的格式為 `"{pair_name}::{alt_name}"`。
- **Verum 端分析介面：** `core.architecture.counterfactual` 揭露了 `ArchMetric`、`MetricValue`、`InvariantStatus`、`MetricComparison`、`InvariantEvaluation`、`CounterfactualReport`、純資料述詞（`report_overall_stable_predicate`、`report_diverging_metric_count_predicate`），以及 `@kernel_discharge("kernel_arch_counterfactual_engine")` 橋接公理 `kernel_arch_counterfactual_engine`。

## 9. 分派表 —— 不變量述詞 {#9-the-dispatch-table-invariant-predicates}

`crates/verum_kernel/src/arch_counterfactual.rs` 中的不變量評估會在 `evaluate_invariant` 內對四個 `ArchProposition` 變體進行靜態分派（每個形狀的述詞由 `proposition_holds` 支援）：

| `ArchProposition` 變體 | `evaluate_invariant` 中的評估規則 | 可能的 `InvariantStatus` 結果 |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | 相等則為 `HoldsBoth`，不同則為 `HoldsNeither` |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | 相等則為 `HoldsBoth`，不同則為 `HoldsNeither` |
| `HasCapability(tag)` | `proposition_holds` 在每個形狀上檢查 `exposes ∪ requires` 中是否存在 `c.tag() == tag` | 全部四個分支（`HoldsBoth`、`HoldsBaseOnly`、`HoldsAltOnly`、`HoldsNeither`） |
| `CustomProposition(_)` | 無內建評估器（`proposition_holds` 在兩個形狀上皆回傳 `false`） | `HoldsNeither` |

在 Verum 端，`core/architecture/counterfactual.vr` 提供了對應的純資料標籤與健全性輔助函式；其中七個由 `crates/verum_kernel/tests/k_arch_v_alignment.rs` 中的 `pin_counterfactual_helpers_present` 直接釘選：

- `arch_metric_tag`、`metric_value_tag`、`invariant_status_tag`
- `invariant_status_is_stable`、`report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`、`empty_invariants_unstable_pin`

（`report_diverging_metric_count_predicate` 亦與那七個受釘選的輔助函式一同定義於 `core/architecture/counterfactual.vr` 中。）

## 10. 交叉參考 {#10-cross-references}

- [反模式概觀](./anti-patterns/overview.md) —— 完整的 46 種模式目錄，包含 `AP-028 CounterfactualBrittleness`。
- [伴隨函子](./adjunctions.md) —— 針對可逆架構重構（`F ⊣ G`）進行分類的搭配分析器。
- [MTAC](./mtac.md) —— 定義 `CounterfactualPair`、`Decision` 與 `ArchProposition` 的模態時序詞彙。
- [稽核協定](./audit-protocol.md) —— 閘門執行器與 `verum audit --counterfactual` 整合。
- [驗證 → 健全性閘門](../verification/soundness-gates.md) —— 橫跨各稽核閘門的述詞層級形式化規範。
