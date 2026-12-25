---
sidebar_position: 9
title: "反射塔 —— 結構化診斷"
description: "檢視已宣告的宇宙足跡與有限反射樣本，而不將其誤認為經過檢查的數學證明。"
slug: "/zh-tw/docs/verification/reflection-tower"
locale: "zh-tw"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# 反射塔 {#reflection-tower}

`verum audit --reflection-tower` 會檢視已宣告的規則足跡與有限反射樣本。它不會重播一致性、元分類穩定化（meta-classification stabilisation）、基數上界（cardinal bound），或絕對層級為空的證明。即使所有觀測到的結構性條件皆成立，其證明狀態仍為 `structural_only`。

這項區別決定了該報告的用途。它可以揭露中繼資料與取樣計算中的漂移（drift）；但它無法從有限的索引集合建立普遍定理、將引用文獻轉化為證明，或是繞過哥德爾不完備定理（Gödel's incompleteness theorems）。

## 各階段所描述的內容 {#what-the-stages-describe}

該報告保留了反射模型中的四個具名階段：

| 建構子 | 檢視的資料 | 尚未建立的事項 |
|---|---|---|
| `Base` | 已宣告的逐規則公理與不可達基數足跡。 | 該規則可從那些假設推導出來。 |
| `StableUnderUniverseAscent` | 於選定宇宙索引處取樣的見證旗標。 | 在所有索引上的穩定化，或底層理論的等價性。 |
| `BoundedByOneInaccessible` | 已宣告基數索引與所組態上限的比較。 | 整座反射塔的相對一致性定理。 |
| `AbsoluteBoundaryEmpty` | 模型所記錄的邊界條件與引用文獻。 | 滿足原始陳述之數學物件的不存在性。 |

諸如 `ConstructiveMetaStabilisationWitness` 等名稱與包含 `discharge` 的舊有欄位屬於該模型的 API。它們的布林值代表的是觀測結果，而非模型所命名命題的居住者（inhabitant）。權威的證明狀態會明確附隨於旁。

## 執行診斷 {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

此指令會寫入 `target/audit-reports/reflection-tower.json`。由於報告包含未經驗證的證明義務，該指令會以非零狀態碼結束。正面的結構性觀測結果並不會讓該證明閘門通過。

報告採用 `schema_version: 4`，並區分以下欄位：

| 欄位 | 意義 |
|---|---|
| `proof_status` | `structural_only`：此稽核未重播任何數學證明。 |
| `load_bearing` | `false`：結構化診斷不會解除所陳述的驗證義務。 |
| `structurally_consistent` | 所檢視的結構性條件是否彼此一致。 |
| `structurally_positive_stage_count` | 具有正面診斷結果的階段數量。 |
| `structurally_positive_sample_count` | 具有正面診斷結果的取樣索引數量。 |
| `discharged_stage_count` | 零；並非正面階段數量的別名。 |
| `constructive_discharged_count` | 零；並非正面取樣數量的別名。 |
| `base_footprint.declared_footprint_within_ceiling` | 已宣告的足跡是否符合所組態的上限。 |

`stages` 中的每一個條目皆包含 `diagnostic_holds`、`proof_status: "structural_only"` 與 `discharges: false`。舊有的 `constructive_discharges_at_sampled_indices` 陣列中的條目亦具有相同的區隔。書目參考資料與原始碼路徑僅用來標示所指涉的數學內容；它們並不認證其轉譯或證明。

## 信任邊界 {#trust-boundary}

`VerificationVerdict::StructuralOnly` 可防止彙總流程將正面的診斷結果視為證明。針對其他陳述所接受的憑證，亦無法解除這些剩餘的驗證義務。

若要確立其中一項數學宣稱，必須提供其精確的形式陳述、所有假設，以及針對該陳述進行過檢查的證明項。原生證明路徑會使用 `verum_proof` 中的替換與正規化檢查器重播判斷。原始碼層級的認證還需要對所選原始碼宣告進行忠實繁飾。這兩條路徑都不會從反射模型的旗標推導出外部定理。

實作位於 `crates/verum_kernel/src/reflection_tower.rs`；CLI 序列化與結束行為位於 `crates/verum_cli/src/commands/audit.rs`。

## 相關文件 {#related-documentation}

- [證明誠實性稽核](./proof-honesty.md)：證明主體形狀與證據清冊。
- [證明匯出](./proof-export.md)：原始碼對應關係與憑證邊界。
- [核心模組對照表](./kernel-module-map.md)：各個驗證與稽核表層的區分。
- [稽核協定](../architecture-types/audit-protocol.md)：各閘門報告的解讀方式。
