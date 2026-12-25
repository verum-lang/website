---
sidebar_position: 3
title: 理論互通
description: 理論登錄表、轉譯、一致性稽核與 JSON-RPC 交換協定。
status: partial
locale: "zh-tw"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "dcfb0928aae1bc68"
slug: "/zh-tw/docs/stdlib/theory-interop"
---

# `core.theory_interop` — 理論交換原語 {#core-theoryinterop-theory-interchange-primitives}

一個研究導向的標準程式庫模組，將**形式化表示的理論（formally represented theories）**組織、轉譯並稽核為 ∞-拓樸斯（∞-topos）中的物件。專為需要跨工具交換或比較理論的證明基礎設施與外部工具鏈所設計（例如定理證明器橋接器、IDE 外掛程式、LLM 驅動的轉譯器）。

:::note{title="標準模組路徑"}
請從 `core.theory_interop`（或其子模組 `core.theory_interop.core`、`protocol`、`coord`、`congruence_closure` 與 `bridges`）匯入理論互通 API。
:::

:::caution{title="適用對象"}
若您正在撰寫一般應用程式碼，並不需要此模組。若您正基於 Verum 建置定理證明器或整合外部自動推理器，請繼續閱讀。
:::

## 模組配置 {#module-layout}

| 模組 | 操作 |
|---|---|
| `core` | 載入理論、轉譯主張、檢查一致性與稽核相依性 |
| `protocol` | 分派請求並編碼 JSON 結果 |
| `coord` | 將已發表的框架解析為座標 |
| `congruence_closure` | 判定帶有未解釋函式符號之項（term）之間的相等性 |
| `bridges` | 在支援的理論表示之間進行轉譯 |

## 架構堆疊 {#architecture-stack}

`core.theory_interop` 是 [`math`](/zh-tw/docs/stdlib/math) 底下更龐大數學堆疊的**應用層**。呼叫端僅需使用單行 API；範疇論的細節則留在呼叫點之外。

此分層刻意為之。`core/math/` 是數學原語的標準歸屬，可在任何位置重複使用；本模組則是專為理論互通設計的精簡使用者面向介面。建構於 `core/math/` 之上的其他元件——例如驗證、核心健全性元定理（kernel-soundness meta-theorems）、分離邏輯——無需承擔匯入 JSON-RPC 伺服器或橋接登錄表的成本。

```
理論互通應用層（本模組）
 ├── core.vr      — load_theory、translate、check_coherence、audit
 └── protocol.vr  — JSON-RPC 伺服器（theory/list、claim/translate、…）
        │
        ▼
數學基礎（core/math/）
 ├── epistemic.vr       — EpistemicStatus、Theory 與有限主張涵蓋範圍
 ├── infinity_topos.vr  — ∞-拓樸斯、下降（descent）、一致性違規
 ├── kan_extension.vr   — Lan/Ran、逗號範疇、阻礙
 ├── quantum_logic.vr   — 量子認知狀態、密度矩陣
 ├── giry.vr            — Giry 單子、LLM 預言機
 ├── cohesive.vr        — 凝聚模態（Π ⊣ Disc ⊣ Γ ⊣ coDisc）
 ├── day_convolution.vr — Day ⊗、認知擴展
 └── hott.vr            — 立方同倫型別論（cubical HoTT）、路徑型別、等價關係
```

## 快速開始 {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new("point", ClaimType.Concept,
        "An object in the plane", EpistemicStatus.Definition)));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## 核心型別 {#core-types}

### 登錄表 {#registry}

`new_registry()` 會回傳一個空的登錄表。`list_theories(&registry)` 會依載入順序回傳理論名稱。若該名稱存在，`find_theory(&registry, &name)` 會回傳借用的項目。對於空名稱或已註冊的名稱，`load_theory` 會回傳 `None`。下一次成功載入時會取得下一個控制代碼（handle）。

### `LoadedTheory` {#loadedtheory}

`handle()` 用於識別該項目。`claim_count()` 計算陳述數量，而 `dependency_count()` 計算個別的有向邊數量。`snapshot()` 則回傳一個擁有所有權的圖結構，用於狀態傳播等操作。

### 載入 {#loading}

`Theory.new(name)` 會建立一個空的具名主張圖。`add_claim(claim)` 對每個非空主張識別碼僅接受一次。識別碼會保留其插入順序，並以此定義主張對應（claim mapping）中所使用的索引。`add_dependency(source, target)` 會記錄一條從已知主張指向前提條件的邊。它會拒絕空目標與重複邊，但會為稽核器保留指向缺失目標的邊。

## 轉譯 {#translation}

### `TranslationResult` {#translationresult}

每個目標在結果中都有其對應位置。`optimistic_rank(index)` 會回傳對應至該處之主張當中最強的狀態。`conservative_rank(index)` 則回傳最弱的狀態。若目標沒有任何貢獻或索引超出範圍，兩者皆回傳 `None`。`target_count()` 包含未對應的目標。

對於已對應的目標，阻礙（obstruction）為保守狀態階級與原始狀態階級之間的絕對距離，除以 `1` 與原始階級之較大值，並以 `1` 為上限。未對應的目標會貢獻 `1`。`quality()` 等於 `1` 減去平均阻礙。空目標的品質為 `1`。

### 操作 {#operations}

對於有效的部分函式（partial function），`translate(&source, &target, &mapping)` 會回傳 `Some(result)`。每個配對將一個來源索引連接至一個目標索引。多個來源可以對應至同一個目標。重複的來源或超出範圍的索引則會回傳 `None`。

`registry.translate_claims(&source_name, &target_name, &mapping)` 亦會記錄該對應關係以供一致性檢查使用。成功的呼叫會取代該有序配對先前對應的紀錄。無效的對應則會保留先前的紀錄。

## 一致性 {#coherence}

### `CoherenceResult` {#coherenceresult}

`is_coherent(&result)` 會回報判定結果。`coherence_quality(&result)` 會回報整體品質。遇到阻礙的結果亦會公開 `violation_count()` 與 `obstruction_severity()`。

### 操作 {#operations-1}

`check_coherence(&registry, &pairs)` 會檢視所提供之有序理論名稱配對的已記錄轉譯。缺少紀錄會產生違規。對於可組合的配對，它會檢查已對應的主張是否能繼續延伸至下一個理論。當直接轉譯存在時，它會比較實際的主張目標，以及直接轉譯與複合轉譯之間的偏差。

## 稽核 {#auditing}

`audit_theory(&mut theory)` 會透過主張圖傳播狀態。擁有較弱前提條件的主張可能會被降級。結果會回報狀態變更次數、偵測到的相依性循環與懸空參考（dangling references）數量，以及主張與邊的總數。RPC 操作會稽核擁有所有權的快照。`audit_meta()` 則稽核內建的三主張圖。

## JSON-RPC 協定（`protocol.vr`） {#json-rpc-protocol-protocol-vr}

### 封裝型別 {#envelope-types}

使用 `JsonRpcRequest.new(id, method, params)` 建構請求。ID 為整數，參數為 JSON 物件文字。回應會保留該 ID。成功的回應會在 `result()` 中攜帶 JSON 文字。失敗時，`error_code(&response)` 會回傳數字錯誤碼。

### 具型別參數記錄 {#typed-parameter-records}

解碼器會讀取完整的 JSON 文件，並拒絕重複的已解碼物件鍵值。載入主體（load body）包含選用的 `claims` 與 `dependencies` 陣列。每個主張提供其唯一的 `id`、`claim_type`、文字 `content` 以及使用 `core.math.epistemic` 變體名稱的 `status`。每個相依性為一對主張識別碼。轉譯對應包含成對的整數索引。一致性請求包含成對的理論名稱。主體或配對陣列亦可以 JSON 編碼字串的形式提供。

### 伺服器 {#server}

`new_server()` 會回傳一個空伺服器。`handle_request(&mut server, request)`（在傘狀模組根部亦重新匯出為 `serve_request`）會消耗請求並回傳其回應。格式錯誤的主張、對應或相依性會在伺服器發佈新狀態之前產生錯誤碼 `-32602`。載入已存在的名稱同樣會產生錯誤。未知的理論會產生錯誤碼 `1001`。沒有已記錄轉譯的一致性請求會產生 `1002`。未知的方法則會產生 `-32601`。

### 方法目錄 {#method-catalogue}

| 方法 | 參數 | 結果 |
|---|---|---|
| `theory/list` | 物件 | 依載入順序排列的已註冊理論名稱 |
| `theory/load` | `name`、`body` | 已註冊名稱與控制代碼 |
| `theory/audit` | `theory` | 計數、狀態變更、循環與懸空參考計數、健康狀態 |
| `claim/translate` | `source`、`target`、選用 `map` | 擴展計數、平均與最大阻礙、品質 |
| `theory/coherence` | `pairs` | 一致性判定結果與整體品質或嚴重程度 |
| `meta/audit` | 物件 | 內建稽核結果 |

## 範例 {#example}

載入請求可以攜帶一般的 JSON 物件作為其主體。

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## 跨框架橋接（`bridges/`） {#cross-framework-bridges-bridges}

在具名外部框架之間的具體轉譯。每個橋接皆為承載核心邏輯的產物，以 `@framework(...)` 標記註冊，並由 `verum audit --bridge-discharge` 進行稽核。

### `bridges/owl2_to_htt.vr` + `bridges/htt_to_owl2.vr` — Morita 配對 {#bridges-owl2tohtt-vr-bridges-htttoowl2-vr-morita-pair}

OWL 2 Direct Semantics ↔ Higher Topos Theory 的 **Morita 等價配對（Morita equivalent pair）**。正向橋接（`owl2_to_htt.vr`）將每個 OWL 2 運算子對應至其在 HTT 中的範疇論映像（預層 / 單態射 / 伴隨對 / 函子範疇）；反向橋接（`htt_to_owl2.vr`）則將每個 HTT 映像對應回其 OWL 2 原像。**雙向各 31 個標記**，採一對一配對。

**單一登錄表項目。** 此配對在 `bridges/mod.vr` 中註冊為 `MORITA_PAIR_OWL2_HTT`，使用涵蓋 Verum 所提供之每個橋接配對的統一 `MoritaBridgePair` 記錄。此處沒有個別橋接專屬的 `Fidelity` 分類器或個別橋接的往返模組：來自 `core.theory_interop.coord` 的標準 `TranslationVerdict` 列舉會統一分類所有配對，並由單一的 `bridge_round_trip_property` 公理為每個配對的健全性主張提供背書。

**健全性主張。** 依據 W3C OWL 2 Direct Semantics §5.6 進行忠實轉譯——不會靜默注入封閉世界假設（closed-world assumption）。Morita 等價性透過統一的標記配對與為每個已註冊配對提供背書的單一 `bridge_round_trip_property` 公理，在結構上獲得保證。

**交互參考：**

- [驗證 → OWL 2 整合](/zh-tw/docs/verification/owl2)
  — 完整的 OWL 2 堆疊。
- [實戰手冊 → OWL 2 推理](/zh-tw/docs/cookbook/owl2-reasoning)
  — Pizza 風格的端對端示範。
- [`owl2_fs` 框架套件](/zh-tw/docs/verification/framework-axioms)
  — 框架公理清單。

### `bridges/oc_dc_bridge.vr` {#bridges-ocdcbridge-vr}

此橋接對來自 `core.action` 的 `Articulation` 與 `Enactment` 記錄進行操作。`translate(articulation)` 會建立包含所提供表述（articulation）的實施（enactment）。`inverse(enactment)` 則會回傳該儲存的表述，並保留其框架、引文與譜系（lineage）。

`canonicalize(articulation)` 會回傳其輸入。`decide_gauge_on_fragment` 會比較正規化後的表述，並回傳建構式的 `GaugeDecision`（`Equivalent { canonical_rep }` 或 `Distinct { left_normal, right_normal }`）。規範謂詞 `gauge_verdict_for(&left, &right)` 接受兩個表述，並對每一組配對皆回傳 `GaugeVerdict.SemiDecidable`。此模組亦定義了見證記錄 `RoundTripCertificate`、`Sigma1Certificate` 與 `UndecidabilityReduction`，以及基於這些型別的 Diakrisis 框架公理。`bridges/mod.vr` 在 `registered_morita_pairs()` 中同時註冊了 `MORITA_PAIR_OC_DC` 與 `MORITA_PAIR_OWL2_HTT`。

---

## MSFS 座標（`coord.vr`） {#msfs-coordinate-coord-vr}

`coord_of(articulation)` 會回傳包含其框架名稱、序數 ν 與布林值 τ 的 `MsfsCoord`。τ 為 true 時呈現為內涵的（intensional），為 false 時則呈現為外延的（extensional）。框架名稱決定該座標。兩個具有相同框架但不同引文的表述具有相同的座標。

| 框架 | ν | τ |
| --- | --- | --- |
| `actic.raw` | 0 | extensional |
| `petz_classification` | 2 | extensional |
| `arnold_catastrophe` | 2 | intensional |
| `owl2_fs` | 1 | intensional |
| `lurie_htt` | ω | intensional |
| `connes_reconstruction` | ω | extensional |
| `baez_dolan` | ω + 1 | intensional |
| `schreiber_dcct` | ω + 2 | intensional |
| 其他任意框架名稱 | 0 | intensional |

`Ordinal` 儲存 ω 的整數係數與一個有限偏移量。`ord_omega_times_plus(n, k)` 用於建構 ω·n + k。`ord_lt` 會先比較係數，再比較偏移量。`theorem_coord` 依輸入順序保留框架名稱，並取最大的序數。當每個輸入皆為內涵的（intensional）時，其 τ 即為內涵的。空輸入具有零序數與內涵的 τ。

`verdict_of(obstruction)` 依阻礙分數將轉譯結果分類。`verdict_admits` 會接受表格中的前四種判定結果。

| 阻礙分數 | `TranslationVerdict` |
| --- | --- |
| ≤ 0 | `Morita` |
| 大於 0 至 0.05 | `Strong` |
| 大於 0.05 至 0.20 | `Moderate` |
| 大於 0.20 至 0.50 | `Weak` |
| 大於 0.50 | `Untranslatable` |

---

## 同餘閉包（`congruence_closure.vr`） {#congruence-closure-congruenceclosure-vr}

一種基於並查集（union-find）的同餘閉包（congruence-closure）機制，用於處理匯入理論的等式片段。當可信核心需要辨識從外部證明器的證明物件中提升出來的結構相等性時，會由 SMT 重播路徑使用此機制。其實作採用標準的 Nelson-Oppen 風格 E-graph 加上商代表元（quotient representatives）。

---

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
|---|---|---|
| `core.vr` | **undocumented** | 完整的 load / translate / check_coherence / audit — `core-tests/` 中尚無一致性測試套件 |
| `protocol.vr` | **undocumented** | 六個 JSON-RPC 方法（`theory/list`、`theory/load`、`theory/audit`、`claim/translate`、`theory/coherence`、`meta/audit`）— `core-tests/` 中尚無一致性測試套件 |
| `congruence_closure.vr` | **undocumented** | 並查集 + 同餘規則 + 飽和運算 — `core-tests/` 中尚無一致性測試套件 |
| `coord.vr` | **unverified** | 完整的登錄表 + 序數座標解析器 — [core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord) |
| `bridges/` | **complete** / mixed | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) 涵蓋 `MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT` 與 `registered_morita_pairs()`；`htt_to_owl2` 涵蓋不含 ∞-群胚（∞-groupoids）的 DL 可判定片段 |

## 延伸閱讀 {#see-also}

- **[math → infinity_topos](/zh-tw/docs/stdlib/math)** — 底層的 ∞-拓樸斯建構。
- **[math → kan_extension](/zh-tw/docs/stdlib/math)** — 保定理函子轉譯（theorem-preserving functorial translation）。
- **[proof](/zh-tw/docs/stdlib/proof)** — 已轉譯定理的證明憑證。
- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** — 互通轉譯後的定理如何成為 Verum 的 `theorem` 宣告。
- **[驗證 → MSFS 座標](/zh-tw/docs/verification/msfs-coord)** — 運作中的座標一致性機制。
- **[驗證 → OWL 2](/zh-tw/docs/verification/owl2)** — `owl2_to_htt` 橋接的 OWL 2 端。
- **[驗證 → actic-dual](/zh-tw/docs/verification/actic-dual)** — `oc_dc_bridge` 所實現的 AC/OC 對偶性。
