---
title: 座標一致性與框架健全性稽核
sidebar_position: 19
description: "Verum 文件：座標一致性與框架健全性稽核。"
locale: "zh-tw"
canonicalId: "verification/coord-consistency-audit"
canonicalSha256: "ca8fd70c6dd1c336"
slug: "/zh-tw/docs/verification/coord-consistency-audit"
---

# 座標一致性與框架健全性稽核 {#coord-consistency-framework-soundness-audits}

這些子命令會檢查宣告語法與框架中繼資料。它們不會證明命題、建立一致性，也不會取代證明檢查。

| 稽核命令 | 輸入 | 揭露內容 |
|---|---|---|
| `verum audit --framework-soundness` | 公理命題語法與合約誠實性 | 字面值 `true` 佔位項、`requires == ensures` 或矛盾前置條件回音（echo），以及剖析錯誤 |
| `verum audit --coord-consistency` | 框架引用與驗證註記 | 缺少已記錄框架譜系的驗證註記，以及座標分類 |

兩個命令皆支援在標準輸出上以純文字與 JSON 格式輸出。若需要報告檔案，請將 JSON 重新導向。座標稽核在出現缺少框架的資料列時會失敗；框架稽核在出現剖析錯誤時會失敗（無法剖析的 `.vr` 檔案絕不會被靜默略過），並回報公理分類結果，不會因佔位項而失敗。

## `verum audit --framework-soundness` {#verum-audit-framework-soundness}

走訪專案中的每一個 `axiom` 宣告，並透過 `check_axiom_honesty` 與 `expr_is_trivially_true` 分類其命題與合約子句：

| 分類 | JSON `totals` 鍵 | 定義 | 意義 |
|---|---|---|---|
| `sound` | `sound` | 非顯然命題，且不含假設回音或矛盾前置條件 | 屬於語法分類；並未確立真值與一致性 |
| `trivial-placeholder` | `trivial_placeholder` | 命題為 `true`（或由 `true` 字面值組成的 `&&` 鏈），或被標記為顯然合約 | 該命題未攜帶超出 `true` 以外的主張；請檢視其預期涵義 |
| `tautological-echo` | `tautological_echo` | `requires == ensures`（假設回音）或矛盾的 `requires` 子句 | 該公理因合約形狀而空真成立；請強化或重述之 |

實作位於 `crates/verum_cli/src/commands/audit.rs`（`audit_framework_soundness_with_format` 與 `expr_is_trivially_true`），並呼叫 `verum_verification::contract_honesty::check_axiom_honesty`。它不會呼叫核心的 `AxiomRegistry::register` 檢查。即使是字面值 `false` 也會獲得 `sound` 分類，因為它既不是顯然的 `true` 運算式，也不是假設回音；該標籤並非證明裁決。

### 輸出範例 {#framework-soundness-output}

```text
$ verum audit --framework-soundness
--> Framework-soundness audit (corpus-side K-FwAx light gate)
scanned 33 files (33 parsed, 0 parse errors), 85 axioms classified
  sound                   38
  trivial_placeholder     47
  tautological_echo       0

trivial-placeholder axioms (consider strengthening or promoting to theorem):
  msfs_definition_7_5_lawvere_scope                            [msfs] in theorems/msfs/07_five_axis/...
  msfs_theorem_5_1_proof_template                              [msfs] in theorems/msfs/05_afnt_alpha/...
  ... (etc.)
```

### JSON 結構描述 (v2) {#json-schema-v2}

```jsonc
{
  "schema_version": 2,
  "scanned_files": 33,
  "parsed_files": 33,
  "parse_errors": 0,
  "parse_error_details": [],
  "total_axioms": 85,
  "totals": {
    "sound": 38,
    "trivial_placeholder": 47,
    "tautological_echo": 0
  },
  "rows": [
    {
      "name": "msfs_theorem_5_1_proof_template",
      "kind": "trivial-placeholder",
      "framework_lineage": "msfs",
      "file": "theorems/msfs/05_afnt_alpha/theorem_5_1.vr"
    }
    // ...
  ]
}
```

### 解讀佔位列 {#interpreting-placeholder-rows}

佔位項可能用來標記定義、來源引用或預期的可信邊界。其名稱或引用本身並不能確立對應的數學定律。命題為 `true` 的標記僅證明 `true`。在宣稱該定律之前，請陳述其實際命題並提供經過檢查的證據或明確且經審查的假設。

## `verum audit --coord-consistency` {#verum-audit-coord-consistency}

使用 `invert_to_per_theorem` 從框架引用與驗證註記收集每個宣告的座標。它會將每個回報的座標與所引用框架的純粹座標（bare coordinate）比較，並分類缺少的引用：

| 分類 | 定義 | 意義 |
|---|---|---|
| `consistent` | `inferred_nu` 與最大引用框架的純粹 ν 相符 | 定理的 ν 完全來自框架引用 |
| `verify-lift` | `inferred_nu` 與推斷框架的純粹座標不同 | 回報由註記推導出的座標差異；不會檢查證明 |
| `missing-framework` | 定理具有 `@verify(...)` 但**沒有** `@framework(...)` 引用 | **違規**——該定理的主張沒有已記錄的框架譜系 |

中繼資料稽核仍與證明檢查分離。`crates/verum_kernel/src/infer.rs` 中的 `infer_with_full_context` 會透過遞迴型別檢驗義務傳遞定理座標，並在兩者座標皆可用時檢查每個公理參考。透明定義會保留其型別與主體中最強的引用需求，因此別名無法將其抹除。未註記的公理與沒有定理座標的呼叫端不會接受此座標政策檢查；單憑稽核分類無法確立證明有效性。

### 輸出範例 {#coord-consistency-output}

```text
$ verum audit --coord-consistency
--> Coord-consistency audit (corpus-side supremum-of-cited-coords gate)
scanned 33 files, 219 per-theorem-coord rows + 0 no-citation @verify items
  consistent           84
  verify_lift          135
  missing_framework    0
```

若發現任何 `missing_framework` 資料列，走訪器將以結束代碼 1 退出。

### 解讀分類結果 {#reading-the-classifications}

- `consistent` 表示回報的座標與所引用框架的純粹座標相符。這並非定理有效性的結果。
- `verify-lift` 記錄與驗證策略相關的座標差異。單靠註記本身並不能消除其證明義務。
- `missing-framework` 表示宣告帶有驗證註記卻缺乏框架引用。這是譜系政策違規，並不代表該命題為假。

## CI 閘道模式 {#ci-gate-pattern}

這兩項稽核皆可整合至語料庫側的 `Makefile`：

```makefile
.PHONY: audit-framework-soundness
audit-framework-soundness:
    $(VERUM) audit --framework-soundness --format json > audit-reports/framework-soundness.json
    @$(VERUM) audit --framework-soundness | head -5

.PHONY: audit-coord-consistency
audit-coord-consistency:
    $(VERUM) audit --coord-consistency --format json > audit-reports/coord-consistency.json
    @$(VERUM) audit --coord-consistency | head -10
```

`audit-coord-consistency` 在發現任何違規時會回傳非零結束代碼——`make audit-coord-consistency` 會使建置失敗。`audit-framework-soundness` 會輸出報告但不會失敗（在包含此類標記的語料庫中，預期 `trivial-placeholder` 集合為非零）。

## 相關介面 {#related-surfaces}

* **[證明誠實性稽核](./proof-honesty.md)** — 用於證明主體形狀分類的 `verum audit --proof-honesty` 走訪器。
* **[`verum audit --coord`](./msfs-coord.md)** — 每個定理的 `(Framework, ν, τ)` MSFS 座標（本稽核所驗證的基底資料）。
* **[`verum audit --coherent`](./coherence.md)** — 操作一致性（α-cert ⟺ ε-cert 對應關係）。
* **[可信核心](./trusted-kernel.md)** — LCF 核心與位於 `axiom` 模組的 `K-FwAx` 准入閘道。
