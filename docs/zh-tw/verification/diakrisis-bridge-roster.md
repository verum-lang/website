---
sidebar_position: 7
title: Diakrisis 橋接清冊
description: "可信邊界介面——以具名、明確的 admit 將受預印本阻擋的型別論結果引介至 Verum 核心。"
locale: "zh-tw"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/zh-tw/docs/verification/diakrisis-bridge-roster"
---

# Diakrisis 橋接清冊 {#diakrisis-bridge-roster}

**Diakrisis 橋接（Diakrisis bridge）** 機制使 Verum 核心中的預印本（preprint）相依性**在核心介面上保持明確**，而非隱晦地藏於證明主體中。每一個橋接 admit 都具名指出特定的 Diakrisis 結果（段落與定理編號），並透過 [`BridgeAudit`](#bridgeaudit-api) 稽核軌跡呈現。

## 快速開始 {#quick-start}

模擬將每個橋接識別碼與其消解裁決配對的橋接清冊記錄：

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## 為何需要橋接？ {#why-bridges}

當證明核心遇到超出其可判定片段的型別論義務時，僅在**拒絕**（證明失敗）與**靜默承認**（由隱式假設消除目標）之間二選一，對於一個可稽核的證明輔助工具而言並不理想。

具名橋接 admit 提供了第三種選擇：核心會記錄被承認的是**哪一項** Diakrisis 結果、分類其演算法可判定性體制（decidability regime）、產出結構化的稽核軌跡，並透過 `verum audit --bridge-admits` 向後續稽核員揭露此相依性。

## 清冊 {#roster}

`verum_kernel::diakrisis_bridge::BridgeId` 中完整的橋接 admit 清單遵循 Diakrisis §16 的可判定性三分法（`DecidableOnDConv`、`UndecidableRequiresWitness` 與 `ConditionalAxiom`）：

| `BridgeId` | 稽核字串 | 可判定性體制 | Diakrisis 結果 | 核心使用端 |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | 定理 16.5 與 16.10（`D_conv` 上的模態重寫匯流性） | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | 定理 16.5 與 16.10（閘控限定於 `D_conv` 的商型別正規代表元） | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | 定理 16.7（一般 `~_gauge` 不可判定性）+ 定理 16.6（`Σ₁` 見證檢查） | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | 定理 14.3（凝聚三重伴隨 `(∫ ⊣ ♭ ⊣ ♯)`） | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | 命題 5.1 [C] / MSFS `(O-AC2)` / 公理 A-3（`σ_α / π_α` `τ`-見證） | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | 引理 131.L4（超越 `κ_2` 的擴展 Drake 反射） | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — 模態重寫的匯流性 {#diakrisis-16-10-confluence-of-modal-rewrite}

**陳述**（改寫自預印本）：在收斂片段 `D_conv` 上，針對模態運算子 `Box`、`Diamond`、`Shape`、`Flat`、`Sharp`（凝聚模態）的重寫系統具有匯流性（confluent）且可正規化（定義 16.3a，定理 16.5 與 16.10）。在 `D_conv` 中帶有模態之項的兩條不同規約路徑會匯合至一個共同的進一步規約項。

**為何受預印本阻擋**：該證明依賴凝聚三重伴隨 `(∫ ⊣ ♭ ⊣ ♯)` 與 `Box`/`Diamond` 必然性（necessitation）之間的交互作用，目前缺乏核心內的結構化共同規約項（common-reduct）演算法。Diakrisis 預印本包含該證明；在結構演算法仍位於外部期間，核心會記錄一筆明確的橋接 admit。

**呼叫位置**：`verum_kernel::round_trip::canonical_form` —— 當疊代預算（`CANONICALIZE_ITERATION_BUDGET = 64`）耗盡時，`admit_confluence_of_modal_rewrite` 會記錄 `BridgeId::ConfluenceOfModalRewrite`（`diakrisis-16.10`）。

**升級路徑**：將 `admit_confluence_of_modal_rewrite` 的主體替換為結構化共同規約項計算後，先前帶有 admit 的呼叫點將從 `audit = {diakrisis-16.10}` 轉換為 `audit = {}`，使可信邊界單調縮減。

### Diakrisis 16.10 (`D_conv`) — 商型別正規代表元 {#diakrisis-16-10-dconv-quotient-canonical-representative}

**陳述**：**嚴格閘控限定於收斂片段 `D_conv`** 上針對 `Quotient(base, equiv)` 的可判定正規代表元選取（定義 16.3a，定理 16.5 與 16.10）。

**重要邊界**：此橋接**絕不可**引用定理 16.7。定理 16.7 證明了相反的結論——即使對於有限公理化理論，一般的 `~_gauge` 等價在演算法上也是不可判定的（透過 Novikov–Boone / Adian–Rabin）。一般有限公理化與遞迴可枚舉（recursively enumerable）的呈現方式皆會被 `QuotientSelectionError::UndecidableOutsideDConv` 拒絕，且不會變更 `BridgeAudit`。

**前置條件 (`ConvergentFragmentCert`)**：`check_d_conv_membership` 與 `admit_quotient_canonical_representative` 在記錄 `diakrisis-16.10-dconv` 之前，會先驗證定義 16.3a 的全部三項要求：

1. `presentation` 必須是 `EquationalPresentation::GroundCongruenceClosure` 或經過認證的 `EquationalPresentation::ConvergentTrs`（具定向規則、非空匯流性憑證及良基終止度量）——絕不能是 `GeneralFinitelyAxiomatized` 或 `RecursivelyEnumerable`。
2. `finite_skeleton_objects` 是 `Syn_fin(α)` 的非空有限物件骨架。
3. `gauge_orbit_bound` 是 `|Orb_D(α)|` 的正有限上界。

**呼叫位置**：`admit_quotient_canonical_representative`，以及處於 `QuotientSelectionGate::ConvergentDConv` 下的統一入口點 `select_quotient_representative`。

### Diakrisis 16.7 / 16.6 — 一般規範等價見證 {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**陳述**：在 `D_conv` 之外，一般的 `~_gauge` 等價在演算法上不可判定（定理 16.7），且至多能透過驗證明確的有限等價憑證達到 `Σ₁` 半可判定（定理 16.6）。

**驗證 (`GaugeEquivalenceWitness`)**：位於 `D_conv` 之外的呼叫端須提供 `GaugeEquivalenceWitness`，其攜帶端點 `(lhs, rhs)`、非空的 `forward_morphism` / `inverse_morphism`，以及可逆的 2-細胞見證 `left_round_trip_cell` / `right_round_trip_cell`（並透過 `QuotientSelectionError::InvalidGaugeWitness` 拒絕未經證明的 `CoreTerm::PathTy` 構成式以及端點不符的 `Refl(_)`，且不變更 `BridgeAudit`）。

**呼叫位置**：`admit_general_gauge_equivalence_with_witness`，以及處於 `QuotientSelectionGate::ExplicitGaugeWitness` 下的 `select_quotient_representative`，記錄 `BridgeId::GeneralGaugeEquivalenceWitness`（`diakrisis-16.7-witness`）。

### Diakrisis 14.3 — 凝聚伴隨單位/餘單位 {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**陳述**：`(∫ ⊣ ♭ ⊣ ♯)` 凝聚伴隨三元組的單位／餘單位自然性（unit/counit naturality）。

**為何受預印本阻擋**：在適當的伴隨側上消去 `Flat(Sharp(x))` 與 `Sharp(Flat(x))` 時需要此性質。Diakrisis 14.3 包含該證明。

**呼叫位置**：`admit_cohesive_adjunction_unit_counit`（尚未接線至 `canonical_form`；保留給凝聚伴隨重寫使用）。

### Diakrisis A-3 — K-Eps-Mu τ-見證 {#diakrisis-a-3-k-eps-mu-τ-witness}

**陳述**：針對 `K-Eps-Mu` 自然性規則的 `σ_α / π_α` `τ`-見證建構（命題 5.1 [C] / MSFS `(O-AC2)` / 公理 A-3）。具體而言：給定一個 2-函子 `M` 與一個銜接（articulation）`α`，建構自然等價 `τ : ε ∘ M ≃ A ∘ ε`。

**為何受預印本阻擋**：該見證是 `Code_S` 態射與透過公理 A-3 之 `Perform_{ε_math}` 自然性的組合。預印本包含完整建構；核心內的機械化尚待完成。

**呼叫位置**：`verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` 在可判定結構閘道通過後，針對非恆等標準自然性方塊記錄 `EpsMuTauWitness`（`diakrisis-A-3`）。

**可判定閘道涵蓋範圍**：深度保留、自由變數保留與 β-正規化不變性閘道皆為可判定且不會呼叫橋接——它們涵蓋了核心可判定片段加上 `K-Adj-Unit/Counit` 恆等子案例。

### Diakrisis 131.L4 — 擴展 Drake 反射 {#diakrisis-131-l4-extended-drake-reflection}

**陳述**：在任意不可達層級 `n ≥ 3` 上的 `κ_n → κ_n` Drake 反射，超越定理 134.T 緊緻的 `κ_2` 上界。

**為何受預印本阻擋**：定理 134.T 確立了 `κ_2` 宇宙對 `(∞,2)`-堆疊模型已足夠；引理 131.L4 透過多步驟上升論證將 Drake 反射閉包擴展至更高的 `κ`-塔層級，該論證目前在核心中尚未機械化。

**呼叫位置**：`verum_kernel::universe_ascent::check_universe_ascent_v2` 對任何涉及 `KappaN(n)`（其中 `n ≥ 3`）或跨多步跳躍 `κ_s → κ_t`（其中 `t > s + 1`）的上升皆會承認此橋接。

## BridgeAudit API {#bridgeaudit-api}

稽核軌跡為 `verum_kernel::diakrisis_bridge::BridgeAudit`。其介面如下：

`BridgeAudit` 是一個不透明的稽核收集器，提供以下操作：

| 操作 | 效果 |
|-----------------|--------|
| `new()`         | 建構空的稽核收集器。 |
| `record(bridge, context)` | 記錄 `bridge` 在 `context` 被承認。對 `(bridge, context)` 配對具冪等性。 |
| `admits()`      | 依插入順序回傳已記錄的 `BridgeAdmit` 項目。 |
| `is_decidable()`| 僅當稽核軌跡為空（未記錄任何橋接 admit）時回傳 `true`。 |
| `bridges()`     | 回傳此稽核軌跡中已記錄、經排序且去重複的 `as_audit_str()` 識別字。 |

**冪等性不變量**：`record(bridge, ctx)` 對 `(bridge, context)` 配對具冪等性。從同一呼叫點呼叫同一橋接僅會記錄一次。

**可判定性不變量**：`audit.is_decidable() == audit.admits().is_empty()`。在可判定片段內完成的執行會使稽核維持為空。

## 嚴格較強不變量 {#strict-stronger-invariant}

每一個橋接擴展檢查器都**嚴格強於**核心可判定片段：

> ∀ 被核心可判定檢查器接受的配對 `p`，`p` 亦會被橋接擴展檢查器接受，且產生空的稽核軌跡（`audit.is_decidable() == true`）。

需要橋接 admit 的配對則會產出**非空的稽核軌跡**。隨著橋接逐步被核心內結構演算法取代，可信邊界會單調縮減。

## 稽核員工作流程 {#auditor-workflow}

外部稽核員使用 `verum audit --bridge-admits`（結構描述版本 1 JSON）列舉語料庫中每一個依賴橋接 admit 的定理。完全潔淨的執行會回報：

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

非空的相依足跡（footprint）：

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## 外部證明匯出邊界 {#foreign-proof-export-boundary}

由於精確保留陳述的專案轉譯尚未啟用，`verum export` 目前會在建立或修改輸出檔案前**拒絕**外部證明目標（`lean`、`coq`、`agda`、`dedukti` 與 `metamath`，結束代碼 `106`）。請參閱[證明匯出](proof-export.md)以了解准入需求與目前已啟用的目標（`typed-ir` 與 `owl2-fs`）。

在內部 `verum_codegen::proof_export` 算繪元件中，橋接 admit 會被表示為明確的目標層級假設，而非隱藏推導：

| 目標算繪器 | 橋接 admit 的表示方式 |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...`（無主體的符號宣告） |
| Metamath | 位於對應標籤的 `$a` 公理陳述 |

在外部證明匯出滿足完整的陳述保留與目標檢查器重播之前，`verum audit --bridge-admits` 是橋接假設的權威稽核軌跡。

## 將橋接升級為結構演算法 {#v3-promotion-roadmap}

當某項 Diakrisis 橋接變得可機械化時，將其升級為核心內演算法是一項局部變更：

1. 將 `admit_<bridge>` 的主體替換為結構演算法。
2. `BridgeAudit` 機制維持不變——先前會記錄 admit 的每個呼叫點現在無須呼叫 `audit.record` 即可完成。
3. `verum audit --bridge-admits` 走訪器針對該已消除的橋接會回報 `0`。
4. 下游稽核軌跡以及任何未來的外部證明匯出器，將不再為該規則攜帶橋接假設。

可信邊界隨之單調縮減。

## 稽核報告 {#audit-reports}

當以 `--format json` 呼叫時，橋接 admit 稽核會在標準輸出產出機器可剖析的 JSON（`schema_version: 1`）（可重新導向至例如 `audit-reports/bridge-admits.json` 等檔案）。範例：

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

在 CI 中使用：

```yaml
- name: Bridge-admit footprint must not grow
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Compare against baseline; fail if any bridge count increased.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## 延伸閱讀 {#see-also}

- [可信核心](trusted-kernel.md) — 核心 K-規則參考
- [證明誠實性](proof-honesty.md) — 跨語料庫的定理主體稽核
- [證明匯出](proof-export.md) — 已啟用的匯出目標、外部證明目標拒絕與憑證邊界
- [框架公理](framework-axioms.md) — `@framework(name, "citation")` 歸屬標註
