---
sidebar_position: 9
title: "反射塔 —— 結構化診斷"
description: "使用 verum audit --reflection-tower 檢視已宣告的宇宙足跡與有限反射樣本，而不將其誤認為經過檢查的數學證明。"
slug: "/zh-tw/docs/verification/reflection-tower"
locale: "zh-tw"
canonicalId: "verification/reflection-tower"
canonicalSha256: "24117f73cd4c686f"
---

# 反射塔 {#reflection-tower}

`verum audit --reflection-tower` 會檢視已宣告的核心規則足跡、四個具名反射階段描述符（descriptor），以及在宇宙索引上的有限純量樣本。它**不會**重播一致性、元分類穩定化（meta-classification stabilisation）、基數上界（cardinal bound），或絕對層級為空的證明。即使所有觀測到的結構性診斷皆成立，其 `proof_status` 永遠為 `structural_only`，且 `load_bearing` 永遠為 `false`。

:::caution{title="作為證明閘門時永遠以非零狀態碼結束"}
由於此稽核並未重播任何數學定理，`verum audit --reflection-tower` 在寫入 `target/audit-reports/reflection-tower.json` 後會以狀態碼 `1` 結束。正面的結構性診斷結果無法將 `structural_only` 報告轉變為通過的證明閘門。
:::

這項區別決定了該報告的用途。它可以揭露中繼資料漂移（drift）、足跡上限違規，以及取樣純量計算中的迴歸。但它無法從有限的索引集合建立普遍定理、將引用文獻轉化為證明，或是繞過哥德爾不完備定理（Gödel's incompleteness theorems）。

## 快速開始 {#quick-start}

對反射塔各階段所追蹤的有界不動點穩定性遍歷（stability walk）進行建模：

```verum
/// Fixed-point iteration modeling the bounded stability walk reported by the reflection tower.
fn step_toward_cap(level: Int, cap: Int) -> Int {
    if level < cap { level + 1 } else { cap }
}

fn main() {
    let mut stage = 0;
    let mut steps = 0;
    while stage < 4 {
        stage = step_toward_cap(stage, 4);
        steps = steps + 1;
    }
    assert_eq(stage, 4);
    assert_eq(steps, 4);
    print(f"reflection-tower stabilized at stage {stage} in {steps} steps");
}
```

## 指令呼叫 {#command-invocation}

```bash
# 人類可讀的診斷表格（同時寫入 JSON 報告）
verum audit --reflection-tower

# 輸出至標準輸出的機器可讀 schema v4 JSON（同時寫入 JSON 報告）
verum audit --reflection-tower --format json
```

兩種模式皆會將完整的 `schema_version: 4` JSON 酬載寫入相對於專案資訊清單目錄的 `target/audit-reports/reflection-tower.json`，在標準輸出印出格式化後的報告，接著以非零狀態碼結束，並附帶指向該報告路徑的診斷訊息。

## 四個階段所描述的內容 {#what-the-four-stages-describe}

`verum_kernel::reflection_tower::ReflectionStage` 依規範順序保留四個具名階段描述符，每個階段皆配對一個歷史 `MsfsCitation` 標籤與語料庫路徑：

| 建構子 | 階段名稱 | 階段標籤 | 引用標籤 | 檢視的結構資料 | 尚未建立的事項 |
|---|---|---|---|---|---|
| `Base` | `REF^0` | `ref_0_base` | `base_footprint` | 已宣告的逐規則 ZFC 公理與不可達基數足跡（`kernel_meta_soundness_holds()`）。 | 核心規則可從那些假設推導出來或語意上健全。 |
| `StableUnderUniverseAscent` | `REF^≥1` | `ref_geq_1_stable` | `msfs_theorem_9_6_meta_stabilisation` | 重用基礎足跡旗標，並搭配取樣索引描述符（`k ∈ {0, 1, 2, 3, 7, 42}`）與有限穩定性遍歷（`k ∈ 0..=10`）。 | 在所有宇宙索引上的穩定化，或底層理論的範疇等價性。 |
| `BoundedByOneInaccessible` | `REF^ω` | `ref_omega_bounded` | `msfs_theorem_8_2_reflective_tower_boundedness` | 將 7 條規則登錄表中的 `max_inaccessible_required()` 與所組態的上限（`<= 3`）比較。 | 整座反射塔的相對一致性定理。 |
| `AbsoluteBoundaryEmpty` | `REF^Abs` | `ref_abs_empty` | `msfs_theorem_5_1_afnt_alpha` | 記錄模型的常數邊界旗標（`true`）與歷史引用路徑。 | 滿足原始陳述之數學物件的不存在性。 |

諸如 `ConstructiveMetaStabilisationWitness`、`ConstructiveDischarge` 等歷史 API 名稱以及包含 `discharge` 的欄位，為了取用端相容性而予以保留。它們的布林值是純量觀測結果，並非模型所命名命題的居住者（inhabitant）。權威的 `proof_status: "structural_only"` 與 `discharges: false` 欄位會明確附隨於每個階段與樣本條目中。

## 取樣索引與有限穩定性遍歷 {#sampled-indices-and-finite-stability-walk}

當 `build_tower_report()` 建構 `ReflectionTowerReport` 時，它會在六個可重現的宇宙索引上評估 `discharge_at_universe_index(k)`：`k ∈ {0, 1, 2, 3, 7, 42}`。

針對每個取樣索引 `k`：

1. `synthesize_witness(k)` 會建立一個 `ConstructiveMetaStabilisationWitness`，其欄位為 `a_m_cls_is_meta_cls_holds = base_discharges()`、`b_pi_inf_inf_plus_1_equivalent = (k >= 1)`，以及 `b_universe_ascent_with_theory_idempotence = (k >= 1)`。
2. `dispatch_intrinsic` 會評估兩個純量診斷：`kernel_truncate_to_level(k, 0)` 與 `kernel_straightening_equivalence(k)`。
3. 當 `k = 0` 時，`diagnostic_holds` 等於 `base_discharges()`。當 `k >= 1` 時，`diagnostic_holds` 要求見證旗標與兩項內建函式判定皆成立。

與此同時，`walk_stability_up_to(10)` 會將索引 `k = 1..=10` 與 `k = 1` 描述符比較，以檢查純量旗標在該有限區間內是否保持不變。

## 內嵌 `base_footprint` 子區塊 {#embedded-basefootprint-sub-block}

JSON 報告會在 `base_footprint` 底下內嵌來自 `verum_kernel::zfc_self_recognition` 的已宣告 7 條規則 `KernelRuleId` 足跡：

| 規則（`KernelRuleId`） | 已宣告的 ZFC 公理 | 已宣告的不可達基數 |
|---|---|---|
| `K-Refine` | Separation, Replacement, Foundation | — |
| `K-Univ` | Replacement, Pairing, Union, PowerSet | `κ_1`, `κ_2` |
| `K-Pos` | Foundation, Separation | — |
| `K-Norm` | Foundation, Replacement, Separation | `κ_1` |
| `K-FwAx` | Pairing, Union, Separation | — |
| `K-Adj-Unit` | Replacement, Pairing, Union | `κ_1` |
| `K-Adj-Counit` | Replacement, Pairing, Union | `κ_1` |

跨所有七條規則的聯集涵蓋九條 ZFC 公理中的六條（`Pairing`、`Union`、`Separation`、`Replacement`、`Foundation`、`PowerSet`）與兩個不可達層級（`κ_1`、`κ_2`），使得 `max_inaccessible_required: 2`（位於上限 `3` 之內）。

## 純文字輸出範例 {#sample-plain-text-output}

執行 `verum audit --reflection-tower` 會印出階段表格、取樣數值觀測結果、摘要計數與報告路徑：

```text
Reflection tower — structural diagnostics (no proof replay)
───────────────────────────────────────────────
  Legacy reflection claims and cited references; these observations are not certificates:

  Stage       Diagnostic  Reference                                         Corpus path
  ──────────  ─────────  ────────────────────────────────────────────────  ────────────────────────────────────────────────────────────
  REF^0       ✓ yes      base_footprint                                    kernel/zfc_self_recognition.rs
  REF^≥1      ✓ yes      msfs_theorem_9_6_meta_stabilisation               theorems/msfs/09_meta_classification/theorems_9_3_9_4_9_6.vr
  REF^ω       ✓ yes      msfs_theorem_8_2_reflective_tower_boundedness     theorems/msfs/08_bypass_paths/theorems_8_1_to_8_8.vr
  REF^Abs     ✓ yes      msfs_theorem_5_1_afnt_alpha                       theorems/msfs/05_afnt_alpha/theorem_5_1.vr

  Numeric observations (sampled at k = 0, 1, 2, 3, 7, 42):
  k       holds    a_m_cls         b_pi_∞,∞+1      b_univ_ascent   intrinsics
  ────────────────────────────────────────────────────────────────────────────────
  0       ✓ yes    true            false           false           trunc=true straight=true
  1       ✓ yes    true            true            true            trunc=true straight=true
  2       ✓ yes    true            true            true            trunc=true straight=true
  3       ✓ yes    true            true            true            trunc=true straight=true
  7       ✓ yes    true            true            true            trunc=true straight=true
  42      ✓ yes    true            true            true            trunc=true straight=true

  Max inaccessible-index required by current kernel: 2
  Stages discharged: 0/4; Constructive discharges held: 0/6

✗ Structural-only report: no reflection theorem has a statement-bound proof replay.

Report: target/audit-reports/reflection-tower.json
```

請注意摘要行中刻意的區隔：所有四個階段與六個樣本的結構性診斷皆回報 `✓ yes`，而 `Stages discharged: 0/4` 與 `Constructive discharges held: 0/6` 則確認已重播的證明數量為零。

## JSON 結構描述（`schema_version: 4`） {#json-schema-schemaversion-4}

`verum audit --reflection-tower --format json` 會將下列結構描述同時寫入標準輸出與 `target/audit-reports/reflection-tower.json`：

```json
{
  "schema_version": 4,
  "kernel_version": "0.1.0",
  "discipline": "reflection_structure_inspection",
  "proof_status": "structural_only",
  "structurally_consistent": true,
  "structurally_positive_stage_count": 4,
  "structurally_positive_sample_count": 6,
  "msfs_paper": "Sereda 2026 — The Moduli Space of Formal Systems",
  "load_bearing": false,
  "max_inaccessible_required": 2,
  "stages": [
    {
      "stage_name": "REF^0",
      "stage_tag": "ref_0_base",
      "msfs_citation": "base_footprint",
      "verum_corpus_path": "kernel/zfc_self_recognition.rs",
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "constructive_discharges_at_sampled_indices": [
    {
      "universe_index": 0,
      "witness": {
        "a_m_cls_is_meta_cls": true,
        "b_pi_inf_inf_plus_1_equivalent": false,
        "b_universe_ascent_with_theory_idempotence": false
      },
      "kernel_truncate_to_level_holds": true,
      "kernel_straightening_equivalence_holds": true,
      "diagnostic_holds": true,
      "proof_status": "structural_only",
      "discharges": false
    }
  ],
  "discharged_stage_count": 0,
  "constructive_discharged_count": 0,
  "base_footprint": {
    "declared_footprint_within_ceiling": true,
    "zfc_axioms_required": [
      "Pairing",
      "Union",
      "Separation",
      "Replacement",
      "Foundation",
      "PowerSet"
    ],
    "inaccessibles_required": ["Kappa1", "Kappa2"],
    "rules": [
      {
        "rule": "K-Refine",
        "zfc_axioms": ["Separation", "Replacement", "Foundation"],
        "inaccessibles": [],
        "citation": "K-Refine = Separation + Replacement + Foundation; depth-stratification over comprehension (Yanofsky 2003)",
        "declared_footprint_within_ceiling": true
      }
    ]
  }
}
```

### 結構描述欄位參考 {#schema-field-reference}

| 欄位 | 值 / 型別 | 意義 |
|---|---|---|
| `schema_version` | `4` | 目前報告的結構描述版本。 |
| `discipline` | `"reflection_structure_inspection"` | 識別稽核學門類型。 |
| `proof_status` | `"structural_only"` | 此稽核未重播任何數學證明。 |
| `load_bearing` | `false` | 結構化診斷不會解除所陳述的證明義務。 |
| `structurally_consistent` | `bool` | 若且唯若所有四個階段診斷成立、所有六個取樣索引成立，且 `walk_stability_up_to(10)` 未回報分歧時為 `true`。 |
| `structurally_positive_stage_count` | `0..=4` | `diagnostic_holds == true` 的階段數量。 |
| `structurally_positive_sample_count` | `0..=6` | `diagnostic_holds == true` 的取樣索引數量。 |
| `discharged_stage_count` | `0` | 已解除證明的階段數量；絕非 `structurally_positive_stage_count` 的別名。 |
| `constructive_discharged_count` | `0` | 已解除證明的樣本數量；絕非 `structurally_positive_sample_count` 的別名。 |
| `max_inaccessible_required` | `u32` | 跨 `KernelRuleId::full_list()` 所宣告的最大不可達基數索引。 |
| `stages[]` | 由 4 個物件組成的陣列 | 各自帶有 `stage_name`、`stage_tag`、`msfs_citation`、`verum_corpus_path`、`diagnostic_holds`、`proof_status: "structural_only"` 與 `discharges: false`。 |
| `constructive_discharges_at_sampled_indices[]` | 由 6 個物件組成的陣列 | 逐索引（`0, 1, 2, 3, 7, 42`）的見證旗標、內建函式布林值、`diagnostic_holds`、`proof_status: "structural_only"` 與 `discharges: false`。 |
| `base_footprint.declared_footprint_within_ceiling` | `bool` | 所有 7 條已宣告規則的足跡聯集是否維持在 ZFC + 2 個不可達基數之內。 |
| `base_footprint.rules[]` | 由 7 個物件組成的陣列 | 逐規則的 ZFC 公理列表、不可達基數列表、引用說明與上限檢查。 |

## 實務解讀範例 {#worked-interpretation-examples}

### 1. 在 CI 中區分結構一致性與證明解除 {#1-distinguishing-structural-consistency-from-proof-discharge-in-ci}

檢視 `target/audit-reports/reflection-tower.json` 的 CI 管線應從分開的欄位讀取結構健康度與證明權威性：

- `structurally_consistent == true` 與 `base_footprint.declared_footprint_within_ceiling == true` 確認已宣告的 7 條規則足跡維持在 `ZFC + 2·κ` 之內、上限比較 `max_inaccessible_required <= 3` 成立，且六個取樣索引加上 `0..=10` 穩定性遍歷保持內部一致。
- `proof_status == "structural_only"`、`load_bearing == false` 與 `discharged_stage_count == 0` 確認作為證明准入閘門時，結束碼 `1` 屬於預期行為：執行此指令並未證明任何反射定理。

### 2. 診斷足跡上限違規或內建函式迴歸 {#2-diagnosing-a-footprint-ceiling-or-intrinsic-regression}

如果 `structurally_consistent` 降為 `false`，請由上而下檢視報告：

1. 檢查 `base_footprint.declared_footprint_within_ceiling` 與 `base_footprint.rules[]` 中的每個規則條目。新加入且超過 `ZFC + 2·κ` 上限的規則會將 `REF^0`（`base_discharges()`）與 `REF^≥1` 反轉為 `diagnostic_holds: false`。
2. 檢查 `max_inaccessible_required`。超過 `3` 會將 `REF^ω`（`omega_bounded_discharges()`）反轉為 `diagnostic_holds: false`。
3. 檢查 `constructive_discharges_at_sampled_indices[]` 中是否出現 `kernel_truncate_to_level_holds: false` 或 `kernel_straightening_equivalence_holds: false`，這代表變動來自 `verum_kernel::intrinsic_dispatch`，而非足跡違規。

### 3. 為何 `k = 0` 的 `b_* = false` 而 `diagnostic_holds = true` {#3-why-k-0-has-b-false-while-diagnosticholds-true}

在 `k = 0` 時，見證旗標 `b_pi_inf_inf_plus_1_equivalent` 與 `b_universe_ascent_with_theory_idempotence` 依建構即為 `false`，因為描述符慣例僅針對 `k >= 1` 啟用正索引分支。當 `base_discharges()` 成立時，`k = 0` 列仍會回報 `diagnostic_holds: true`。

## 信任邊界 {#trust-boundary}

`VerificationVerdict::StructuralOnly` 可防止稽核彙總流程（例如 `verum audit --bundle`）將正面的結構性診斷結果提升為已解除的證明。針對其他無關陳述所接受的原生憑證，亦無法解除這些剩餘的反射證明義務。

若要確立任何具名數學宣稱，必須提供其精確的形式陳述、所有假設，以及針對該陳述進行過檢查的證明項。原生證明路徑會使用 `verum_proof` 中的替換與正規化檢查器重播封閉判斷。原始碼層級的認證還需要對所選原始碼宣告進行忠實繁飾。這兩條路徑都不會從反射模型的旗標推導出外部元定理。

診斷模型位於 `crates/verum_kernel/src/reflection_tower.rs`（取用 `crates/verum_kernel/src/zfc_self_recognition.rs`）；CLI 序列化、報告輸出與結束行為位於 `crates/verum_cli/src/commands/audit.rs`。

## 相關文件 {#related-documentation}

- [證明誠實性稽核](./proof-honesty.md)：證明主體形狀與證據清冊。
- [證明匯出](./proof-export.md)：原始碼對應關係與憑證邊界。
- [可信核心](./trusted-kernel.md)：Layer C 的 7 條規則足跡登錄表與後設健全性述詞。
- [核心模組對照表](./kernel-module-map.md)：各個驗證與稽核表層的區分。
- [稽核協定](../architecture-types/audit-protocol.md)：各閘門報告的解讀方式。
