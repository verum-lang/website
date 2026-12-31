---
sidebar_position: 3
title: "理論互通"
description: "理論登錄表、Kan 擴展轉譯、下降同調性稽核、JSON-RPC 交換協定、MSFS 座標、Nieuwenhuis-Oliveras 同餘閉包，以及跨框架 Morita 橋接。"
status: partial
status_detail: "直譯器一致性測試已於 core-tests/theory_interop 中的全部 5 個子模組通過：bridges 為 complete（其中 oc_dc_bridge 具備自身的 partial 測試套件），而 core、protocol、congruence_closure、coord 與 coord_ordinal 具備 partial 涵蓋範圍；原生 AOT 對等性與 MsfsCoord/MsfsTheoremCoord 測試套件則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/theory-interop"
canonicalSha256: "106d56406d514ec7"
slug: "/zh-tw/docs/stdlib/theory-interop"
---

# `core.theory_interop` — 理論交換原語 {#core-theoryinterop-theory-interchange-primitives}

`core.theory_interop` 將**形式化表示的理論（formally represented theories）**組織、轉譯並稽核為 ∞-拓樸斯（∞-topos）中的物件。專為需要跨系統交換或比較形式理論的證明基礎設施與外部工具鏈（定理證明器橋接器、IDE 外掛程式與 LLM 輔助轉譯器）所設計。

- **環層：** 位於 `core/rings.toml` 的 Ring 5（`domain`）；相依性較輕量的 `core.theory_interop.coord` 子模組則位於較低的 **Ring 3（`runtime`）**，使 `core.math.frameworks.registry` 與稽核工具得以解析座標，而無需引入完整的 ∞-拓樸斯或 JSON-RPC 層。
- **掛載路徑：** `core.theory_interop`（子模組包含 `core`、`protocol`、`coord`、`congruence_closure` 與 `bridges`）。

:::caution{title="適用對象"}
若您正在撰寫一般應用程式碼，並不需要此模組。若您正基於 Verum 建置驗證工具、證明輔助器橋接器或自動化理論比較服務，請繼續閱讀。
:::

## 模組配置 {#module-layout}

| 子模組 | 環層 | 操作 |
| --- | --- | --- |
| `core.theory_interop.core` | Ring 5 | 載入理論、轉譯主張（手動或預言機輔助）、檢查下降同調性、稽核相依圖與分類判定結果 |
| `core.theory_interop.protocol` | Ring 5 | JSON-RPC 2.0 線路型別、具型別參數剖析器、有狀態伺服器與方法分派器 |
| `core.theory_interop.coord` | Ring 3 | 阻礙判定分類（`TranslationVerdict`）、可數序數 `Ordinal` 代數，以及 MSFS `(framework, ν, τ)` 座標 |
| `core.theory_interop.congruence_closure` | Ring 5 | 有限基項（ground-term）DAG 上的 Nieuwenhuis–Oliveras 同餘閉包 |
| `core.theory_interop.bridges` | Ring 5 | 跨框架 Morita 橋接登錄表（`MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT`）與雙向轉譯標記 |

## 架構堆疊 {#architecture-stack}

`core.theory_interop` 是位於 [`core.math`](/zh-tw/docs/stdlib/math) 數學基礎之上的**應用層**。`core.math` 的其他使用者——驗證、核心健全性後設定理與分離邏輯——無須承擔 JSON-RPC 伺服器或橋接登錄表的匯入成本。

```text
理論互通應用層 (core.theory_interop)
 ├── core.vr               — load_theory, translate, translate_with_oracle, check_coherence, audit
 ├── protocol.vr           — JSON-RPC 伺服器 (theory/list, theory/load, claim/translate, …)
 ├── coord.vr              — TranslationVerdict, Ordinal, MsfsCoord, MsfsTheoremCoord (Ring 3)
 ├── congruence_closure.vr — Nieuwenhuis-Oliveras 基項同餘閉包
 └── bridges/              — owl2_to_htt, htt_to_owl2, oc_dc_bridge, MoritaBridgePair 登錄表
        │
        ▼
數學基礎 (core.math)
 ├── epistemic.vr       — EpistemicStatus, Theory, Claim, 狀態傳播
 ├── infinity_topos.vr  — ∞-拓樸斯、下降（descent）、同調性違規
 ├── kan_extension.vr   — Lan/Ran、逗號範疇、阻礙
 ├── quantum_logic.vr   — 量子知識狀態、密度矩陣
 ├── giry.vr            — Giry 單子、LlmOracle, sample_above
 ├── cohesive.vr        — 內聚模態 (Π ⊣ Disc ⊣ Γ ⊣ coDisc)
 ├── day_convolution.vr — Day ⊗, 認知擴展
 └── hott.vr            — 立方同倫型別論（HoTT）、路徑型別、等價
```

## 選擇理論互通子模組 {#choosing-a-theory-interop-submodule}

| 需求 | 使用項目 | 主要介面 |
| --- | --- | --- |
| 載入主張圖、執行手動或預言機輔助轉譯、檢查下降同調性，並稽核循環與懸置參考 | `core.theory_interop.core` | `TheoryRegistry`、`load_theory`、`translate`、`translate_with_oracle`、`check_coherence`、`audit_theory` |
| 透過嚴格的 JSON-RPC 2.0 邊界公開理論登錄表、轉譯、稽核與同調性檢查 | `core.theory_interop.protocol` | `TheoryInteropServer`、`JsonRpcRequest`、`handle_request`、`serve_request` |
| 在 Ring 3 解析 MSFS `(framework, ν, τ)` 座標、比較可數序數，或分類阻礙判定 | `core.theory_interop.coord` | `Ordinal`、`MsfsCoord`、`MsfsTheoremCoord`、`TranslationVerdict`、`verdict_of` |
| 在保證終止的前提下判定有限 DAG 上的基項相等性 | `core.theory_interop.congruence_closure` | `Term`、`EquationSet`、`congruence_close`、`closure_merged`、`closure_representative` |
| 檢視雙向 Morita 橋接登錄表（`OC ↔ DC`、`OWL 2 ↔ HTT`）或執行建構性規範（gauge）判定 | `core.theory_interop.bridges` | `MoritaBridgePair`、`registered_morita_pairs`、`owl2_to_htt`、`htt_to_owl2`、`oc_dc_bridge` |
| 直接使用底層數學原語或獨立的核心證明解除，無須引入 JSON-RPC 或橋接層 | [`core.math`](/zh-tw/docs/stdlib/math)、[`core.proof`](/zh-tw/docs/stdlib/proof) | `epistemic`、`infinity_topos`、`kan_extension`、`ProofCertificate` |

## 快速入門 {#quick-start}

```verum
mount core.math.epistemic.{Theory, Claim, ClaimType, EpistemicStatus};
mount core.theory_interop.core.{new_registry, load_theory};

fn main() {
    let mut registry = new_registry();
    let mut theory = Theory.new("Geometry");
    assert(theory.add_claim(Claim.new(
        "point",
        ClaimType.Concept,
        "An object in the plane",
        EpistemicStatus.Definition,
    )));
    let loaded = load_theory(&mut registry, theory).unwrap();
    assert_eq(loaded.claim_count(), 1);
    assert_eq(loaded.handle(), 1);
}
```

## 核心操作（`core.theory_interop.core`） {#core-operations-core-theoryinterop-core}

### 登錄表與理論載入 {#registry-and-theory-loading}

`new_registry()` 回傳一個空的 `TheoryRegistry`。`list_theories(&registry)` 依載入順序回傳已登錄的名稱。`find_theory(&registry, &name)` 回傳 `Maybe<&LoadedTheory>`。對於空名稱或重複名稱，`load_theory(&mut registry, theory)` 會回傳 `Maybe.None` 且不消耗控制代碼；每個通過的理論會依序取得從 `1` 開始遞增的整數控制代碼。

`Theory.new(name)` 建立一個空的具名主張圖。`add_claim(claim)` 依插入順序（這定義了主張對應中使用的整數索引）將每個非空的主張識別碼接受一次。`add_dependency(source, target)` 記錄來自已知主張的前置邊，拒絕空目標與重複邊，同時保留遺失的目標以便稽核器將其回報為懸置參考。

| 型別 / 函式 | 簽章 | 語意 |
| --- | --- | --- |
| `TheoryRegistry` | `{ theories: List<LoadedTheory>, translations: List<TranslationRecord>, next_handle: Int }` | 已載入理論與已記錄轉譯的記憶體內登錄表 |
| `new_registry` | `fn() -> TheoryRegistry` | 建立空登錄表（`next_handle: 1`） |
| `LoadedTheory` | `{ theory: Theory, registry_handle: Int, claim_count: Int, dependency_count: Int }` | 方法：`handle(&self) -> Int`、`claim_count(&self) -> Int`、`dependency_count(&self) -> Int`、`snapshot(&self) -> Theory` |
| `load_theory` | `fn(registry: &mut TheoryRegistry, theory: Theory) -> Maybe<LoadedTheory>` | 登錄唯一且非空的理論名稱 |
| `find_theory` | `fn(registry: &TheoryRegistry, name: &Text) -> Maybe<&LoadedTheory>` | 依名稱借用已登錄的理論項目 |
| `list_theories` | `fn(registry: &TheoryRegistry) -> List<Text>` | 依准入順序傳回已登錄的名稱 |
| `TheoryRegistry.has_translation` | `fn(&self, source: &Text, target: &Text) -> Bool` | 當且僅當 `(source, target)` 存在轉譯記錄時為 `true` |
| `TheoryRegistry.translate_claims` | `fn(&mut self, source: &Text, target: &Text, mapping: &List<(Int, Int)>) -> Maybe<TranslationResult>` | 驗證並記錄（或原子性替換）主張對應；無效對應會保留先前的記錄 |

### 轉譯與預言機輔助對應 {#translation-and-oracle-assisted-mapping}

每個目標主張在 `TranslationResult` 中皆配有一個槽位。`optimistic_rank(index)` 回傳對應至該目標的最強來源狀態等級，而 `conservative_rank(index)` 則回傳最弱者（對於未對應的目標或超出範圍的索引，兩者皆回傳 `Maybe.None`）。`target_count()` 計算所有目標主張，包括未對應者。

對於每個已對應的目標，局部阻礙（local obstruction）為 `min(|conservative - original| / max(original, 1), 1.0)`。每個未對應的目標貢獻 `1.0`。`quality()` 等於 `1.0 - average_obstruction()`，而空目標理論的品質為 `1.0`。

| 型別 / 函式 | 簽章 | 語意 |
| --- | --- | --- |
| `TranslationRecord` | `{ source_name: Text, target_name: Text, mapping: List<(Text, Text)>, deviation: Float }` | 兩個具名理論之間儲存的對應關係 |
| `TranslationResult` | 方法：`target_count(&self) -> Int`、`optimistic_rank(&self, index: Int) -> Maybe<Int>`、`conservative_rank(&self, index: Int) -> Maybe<Int>`、`average_obstruction(&self) -> Float`、`maximum_obstruction(&self) -> Float`、`quality(&self) -> Float` | 每目標狀態界限與彙總阻礙統計資料 |
| `translate` | `fn(source: &LoadedTheory, target: &LoadedTheory, partial_map: &List<(Int, Int)>) -> Maybe<TranslationResult>` | 評估 `(source_idx, target_idx)` 配對的部分函式；遇到重複的來源索引或超出範圍的索引時回傳 `Maybe.None` |
| `translate_with_oracle` | `fn<C: InfinityCategory, D: InfinityCategory>(source: &LoadedTheory, target: &LoadedTheory, oracle: &LlmOracle<C, D>, confidence: Float{> 0.0 && <= 1.0}) -> Maybe<TranslationResult>` | 使用衍生自主張 ID 的 `ContextEmbedding` 對每個來源主張查詢 `sample_above(oracle, &ctx, confidence)`，解析相符的目標主張 ID、略過詞彙外或低信度項目，並委派給 `translate` |
| `translation_verdict` | `fn(result: &TranslationResult) -> TranslationVerdict` | 透過 `verdict_of` 分類 `result.average_obstruction()` |
| `translation_admits` | `fn(result: &TranslationResult) -> Bool` | 對於除 `TranslationVerdict.Untranslatable` 之外的每個判定結果皆為 `true` |

### 同調性檢查 {#coherence-checking}

`check_coherence(&registry, &pairs)` 會檢視所提供有序理論名稱配對的已記錄轉譯。遺漏記錄會產生違規；對於可組合的配對，它會檢查已對應的主張是否延續至下一個理論，並比較直接轉譯與組合轉譯及其偏差。

`CoherenceResult` 實作 `Display` 與 `Debug`（刻意省略 `Eq`，因為 `Obstruction` 攜帶了 `List<CoherenceViolation>`）。

| 型別 / 函式 | 簽章 | 語意 |
| --- | --- | --- |
| `CoherenceResult` | `Coherent { global_quality: Float } \| Obstruction { violations: List<CoherenceViolation>, severity: Float }` | 方法：`violation_count(&self) -> Int`、`obstruction_severity(&self) -> Maybe<Float>` |
| `check_coherence` | `fn(registry: &TheoryRegistry, translation_pairs: &List<(Text, Text)>) -> CoherenceResult` | 針對已記錄轉譯的下降同調性檢查 |
| `is_coherent` | `fn(result: &CoherenceResult) -> Bool` | `Coherent` 時為 `true`，`Obstruction` 時為 `false`（即使 `severity == 0.0` 亦然） |
| `coherence_quality` | `fn(result: &CoherenceResult) -> Float` | 當為 `Coherent` 時回傳 `global_quality`，當為 `Obstruction` 時回傳 `max(0.0, 1.0 - severity)` |

### 相依性稽核（`AuditResult`） {#dependency-auditing-auditresult}

`audit_theory(&mut theory)` 會在整個主張圖中傳播狀態（降級其前置條件具有較弱狀態的主張），並以疊代方式走訪圖形以偵測循環與懸置參考。健康度計算方式為 `1.0 - min(total_issues / claim_count, 1.0)`（當 `claim_count == 0` 時為 `1.0`）。`audit_meta()` 則會稽核內建的三主張後設理論 `T_meta`。

```verum
public type AuditResult is {
    theory_name:           Text,
    claim_count:           Int,
    dependency_count:      Int,
    status_changes:        List<StatusChange>,
    circular_dependencies: List<List<Text>>,
    dangling_references:   List<(Text, Text)>,
    health:                Float,
};
```

`AuditResult`（其欄位為模組私有）上的存取子方法：`name(&self) -> Text`、`claim_count(&self) -> Int`、`dependency_count(&self) -> Int`、`status_change_count(&self) -> Int`、`cycle_count(&self) -> Int`、`dangling_count(&self) -> Int` 與 `health(&self) -> Float`。

內部已證明的形式定理（`@verify(formal)`、`proof by auto`，於 `core.theory_interop.core` 中為模組私有）：`yoneda_fully_faithful`、`translation_quality_bounded`、`coherent_translations_compose`、`meta_audit_succeeds` 與 `zero_obstruction_exact`。

## JSON-RPC 線路協定（`core.theory_interop.protocol`） {#json-rpc-wire-protocol-core-theoryinterop-protocol}

### 封包型別與回應輔助函式 {#envelope-types-and-response-helpers}

| 型別 / 函式 | 簽章 / 欄位 | 語意 |
| --- | --- | --- |
| `JsonRpcRequest` | `{ id: Int, method: Text, params: Text }` *（私有欄位）* | 建構子 `JsonRpcRequest.new(id, method, params)`；`id = -1` 標記為通知 |
| `JsonRpcResponse` | `{ id: Int, result: Maybe<Text>, error: Maybe<JsonRpcError> }` *（私有欄位）* | 存取子 `id(&self) -> Int`、`result(&self) -> Maybe<Text>`；`result` 與 `error` 恰好其中之一會填入 |
| `JsonRpcError` | `{ code: Int, message: Text }` *（私有欄位）* | 實作 `Display`、`Debug`、`PartialEq`、`Eq` |
| `make_request` | `fn(method: Text, params: Text) -> JsonRpcRequest` | 指派 `id = 1` 的便利建構子 |
| `is_ok` | `fn(resp: &JsonRpcResponse) -> Bool` | 當且僅當 `resp.result` 為 `Maybe.Some(_)` 時為 `true` |
| `is_err` | `fn(resp: &JsonRpcResponse) -> Bool` | 當且僅當 `resp.error` 為 `Maybe.Some(_)` 時為 `true` |
| `error_code` | `fn(resp: &JsonRpcResponse) -> Int` | 回傳數值錯誤碼；當不存在錯誤時回傳 `0` |

### 具型別參數記錄與剖析器 {#typed-parameter-records-and-parsers}

參數解碼器透過嚴格 JSON 剖析（`core.encoding.json.parse_strict`）剖析單一完整 JSON 文件，並拒絕重複的物件鍵、理論主體內的未知欄位或空識別碼。載入 `body` 或配對陣列（`map` / `pairs`）可直接以 JSON 傳入，亦可巢狀作為 JSON 編碼字串傳入。

| 記錄 | 欄位 | 剖析器函式 |
| --- | --- | --- |
| `LoadParams` | `{ theory: Theory }` *（私有欄位）* | `parse_load_params(params: &Text) -> Maybe<LoadParams>` — 預期 `name` 與 `body`（`claims` 與／或 `dependencies`） |
| `TranslateParams` | `{ source: Text, target: Text, mapping: List<(Int, Int)> }` *（私有欄位）* | `parse_translate_params(params: &Text) -> Maybe<TranslateParams>` — 預期 `source`、`target` 與選用的 `map` |
| `AuditParams` | `{ theory_name: Text }` *（私有欄位）* | `parse_audit_params(params: &Text) -> Maybe<AuditParams>` — 預期 `theory` |
| `CoherenceParams` | `{ pairs: List<(Text, Text)> }` *（私有欄位）* | `parse_coherence_params(params: &Text) -> Maybe<CoherenceParams>` — 預期 `pairs` |

`body.claims` 中的每個主張物件必須恰好攜帶四個欄位：`id`、`claim_type`（`ClaimType` 變體名稱）、`content` 與 `status`（`EpistemicStatus` 變體名稱）。

### 伺服器與方法目錄 {#server-and-method-catalogue}

`new_server()` 回傳一個空的 `TheoryInteropServer`。`handle_request(&mut server, req)`（由重新匯出於傘狀根層級 `core.theory_interop` 的 `serve_request` 封裝）分派單一請求並回傳其回應。

| 方法 | 參數 | 成功 JSON 結果 |
| --- | --- | --- |
| `theory/list` | JSON 物件（`{}`） | 依載入順序排列的已登錄理論名稱陣列 |
| `theory/load` | `name`、`body` | `{ "loaded": true, "name": "...", "handle": <Int> }` |
| `theory/audit` | `theory` | `theory`、計數（`claims`、`dependencies`、`status_changes`、`circular_dependencies`、`dangling_references`）與 `health`（稽核擁有的快照） |
| `claim/translate` | `source`、`target`、選用的 `map` | `optimistic_count`、`conservative_count`、`obstruction_avg`、`obstruction_max`、`quality` |
| `theory/coherence` | `pairs` | `{ "coherent": true, "global_quality": ..., "violations": [] }` 或 `{ "coherent": false, "severity": ..., "violation_count": ... }` |
| `meta/audit` | JSON 物件（`{}`） | 內建 `T_meta` 稽核結果 |

**分派器回傳的錯誤碼：**

| 代碼 | 意義 |
| --- | --- |
| `-32601` | 未知方法 |
| `-32602` | 無效或畸形參數、重複理論名稱或超出範圍的主張對應 |
| `1001` | 登錄表中找不到具名理論 |
| `1002` | 在 `theory/coherence` 期間，請求的理論配對沒有已記錄的轉譯 |

`theory/load` 參數酬載範例：

```json
{"name":"Geometry","body":{"claims":[{"id":"point","claim_type":"Concept","content":"An object in the plane","status":"Definition"}],"dependencies":[]}}
```

## 跨框架橋接（`core.theory_interop.bridges`） {#cross-framework-bridges-core-theoryinterop-bridges}

`core.theory_interop.bridges` 將有向轉譯標記套件登錄為統一的 `MoritaBridgePair` 項目，並由 `verum audit --bridge-discharge` 進行稽核。

| 項目 | 簽章 / 值 | 語意 |
| --- | --- | --- |
| `MoritaBridgePair` | `{ public forward_framework, public inverse_framework, public verdict: TranslationVerdict, public forward_markers: Int, public inverse_markers: Int }` | 雙向橋接配對的中繼資料記錄 |
| `is_morita_equivalent` | `fn(pair: MoritaBridgePair) -> Bool` | 當且僅當 `pair.verdict` 為 `TranslationVerdict.Morita` 時為 `true` |
| `bridge_admits_round_trip` | `fn(pair: MoritaBridgePair) -> Bool` | 委派給 `verdict_admits(pair.verdict)` |
| `marker_pairing_balanced` | `fn(pair: MoritaBridgePair) -> Bool` | 當且僅當 `pair.forward_markers == pair.inverse_markers` 時為 `true` |
| `bridge_round_trip_property` | `@framework(diakrisis, ...)` `axiom` | 斷言平衡配對與可接受往返的一般健全性主張 |
| `MORITA_PAIR_OC_DC` | `forward: "oc_articulation"`、`inverse: "dc_enactment"`、`1` / `1` 標記 | 已登錄的 AC/OC Morita 配對 |
| `MORITA_PAIR_OWL2_HTT` | `forward: "owl2_fs"`、`inverse: "lurie_htt"`、`31` / `31` 標記 | 針對 DL 可判定片段的已登錄 OWL 2 ↔ HTT Morita 配對 |
| `registered_morita_pairs` | `fn() -> List<MoritaBridgePair>` | 回傳 `[MORITA_PAIR_OC_DC, MORITA_PAIR_OWL2_HTT]` |

### `bridges.owl2_to_htt` 與 `bridges.htt_to_owl2` {#bridges-owl2tohtt-and-bridges-htttoowl2}

正向橋接（`owl2_to_htt.vr`）將 OWL 2 Direct Semantics 運算子（`core.math.frameworks.owl2_fs`）對應至 Lurie HTT 範疇映像（預層、單態射、伴隨對、極限／餘極限與豐富函子），而反向橋接（`htt_to_owl2.vr`）則將這些 HTT 映像對應回 DL 可判定片段的 OWL 2 原像。兩個橋接皆跨六個層級宣告了 **31 個配對的公開轉譯公理**，與 `MORITA_PAIR_OWL2_HTT`（`forward_markers: 31`、`inverse_markers: 31`）一致：5 個類別層級公理、6 個物件屬性公理、8 個特徵旗標公理、7 個類別運算式公理、2 個個體公理，以及 3 個資料屬性公理（`DataProperty`、`DataSomeValuesFrom` 與 `DataAllValuesFrom`）。

`owl2_to_htt.vr` 與 `htt_to_owl2.vr` 中的每一條公理皆以 OWL 2 `Interpretation` 協定與來源運算式進行見證參數化（witness-parameterised），並具備受 `Interpretation` 防護的非空洞 `ensures` 子句。

:::note{title="OWL 2 ↔ HTT 片段範圍"}
此 Morita 等價性對於 OWL 2 DL Direct Semantics 片段為忠實對應，且未注入封閉世界假設；DL 可判定片段之外的高階 HTT 物件僅作近似處理。
:::

### `bridges.oc_dc_bridge` {#bridges-ocdcbridge}

操作於來自 `core.action` 的 `Articulation` 與 `Enactment`：

| 項目 | 種類 / 簽章 | 語意 |
| --- | --- | --- |
| `translate` | `fn(alpha: Articulation) -> Enactment` | 左伴隨函子 `epsilon(alpha)` |
| `inverse` | `fn(e: Enactment) -> Articulation` | 右伴隨函子 `alpha_of(e)` |
| `canonicalize` | `fn(alpha: Articulation) -> Articulation` | 目前片段上的恆等正規代表元 |
| `GaugeDecision` | `Equivalent { canonical_rep } \| Distinct { left_normal, right_normal }` | 構造性等價／分離見證 |
| `decide_gauge_on_fragment` | `fn(alpha_1: Articulation, alpha_2: Articulation) -> GaugeDecision` | 構造性地比較正規化後的 articulation |
| `GaugeVerdict` | `Decidable \| SemiDecidable \| Undecidable` | 操作性可判定性分類 |
| `gauge_verdict_for` | `fn(_alpha_1: &Articulation, _alpha_2: &Articulation) -> GaugeVerdict` | 目前對每個配對保守地回傳 `GaugeVerdict.SemiDecidable` |
| `RoundTripCertificate`、`Sigma1Certificate`、`UndecidabilityReduction` | 見證記錄 | 供 Diakrisis 第 16 章公理（`round_trip_property`、`gauge_decidability_finite`、`gauge_semi_decidability_recursive`、`gauge_undecidable_general`）使用的結構化見證 |

## MSFS 座標與序數代數（`core.theory_interop.coord`） {#msfs-coordinates-and-ordinal-algebra-core-theoryinterop-coord}

### `Ordinal` {#ordinal}

`Ordinal` 使用 `{ public omega_coefficient: Int, public finite_offset: Int }` 編碼低於 `ε_0` 且形式為 `ω · n + k` 的可數序數，並採字典序排序。兩個分量皆須為非負數；建構子會保留原始 `Int` 輸入以供診斷之用，而無效的負數配對則不具有序數順序或有效標籤。

| 函式 | 簽章 | 語意 |
| --- | --- | --- |
| `ord_zero` | `fn() -> Ordinal` | `0`（`omega_coefficient: 0, finite_offset: 0`） |
| `ord_finite` | `fn(n: Int) -> Ordinal` | 有限序數 `n` |
| `ord_omega` | `fn() -> Ordinal` | `ω`（`omega_coefficient: 1, finite_offset: 0`） |
| `ord_omega_plus` | `fn(k: Int) -> Ordinal` | `ω + k` |
| `ord_omega_times` | `fn(n: Int) -> Ordinal` | `ω · n` |
| `ord_omega_times_plus` | `fn(n: Int, k: Int) -> Ordinal` | `ω · n + k` |
| `ord_lt` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 字典序嚴格順序（先比 `omega_coefficient`，再比 `finite_offset`）；若任一運算元包含負數分量則回傳 `false` |
| `ord_eq` | `fn(a: Ordinal, b: Ordinal) -> Bool` | 結構性逐分量等價性（包含無效配對） |
| `ord_max` | `fn(a: Ordinal, b: Ordinal) -> Ordinal` | 字典序最大值；若其中一側為無效運算元則傳遞該無效運算元 |
| `ord_is_finite` | `fn(o: Ordinal) -> Bool` | 當且僅當 `o` 有效且 `o.omega_coefficient == 0` 時為 `true` |
| `ord_is_transfinite` | `fn(o: Ordinal) -> Bool` | 當且僅當 `o` 有效且 `o.omega_coefficient > 0` 時為 `true` |
| `ord_as_text` | `fn(o: Ordinal) -> Text` | 呈現為 `"0"`、`"2"`、`"12"`、`"ω"`、`"ω+1"`、`"ω·2+1"` 等，若任一分量為負數則呈現為 `"invalid"` |

### `MsfsLabel`、`MsfsCoordOrigin`、`MsfsCoord` 與 `MsfsTheoremCoord` {#msfslabel-msfscoordorigin-msfscoord-and-msfstheoremcoord}

座標宣告會區分框架 `(ν, τ)` 標籤的來源出處（`tau == true` 表示內涵性，`false` 表示外延性），而不會為未知框架捏造後備標籤：

- `MsfsLabel { public ordinal: Ordinal, public tau: Bool }` — 有效的 `(ν, τ)` 座標標籤。
- `MsfsCoordOrigin` — `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`。
- `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }` — 將框架名稱與其來源出處配對（`msfs_coord(framework, ordinal, tau)` 建構一個 `MsfsCoordOrigin.Supplied` 項目；`coord_of(articulation)` 則於內建目錄中查詢該 articulation 的框架）。
- 存取子：`coord_framework(c) -> Text`、`coord_origin(c) -> MsfsCoordOrigin`、`coord_label(c) -> Maybe<MsfsLabel>`（對於 `Unregistered`、`MetaClassifier` 或所提供之無效負序數會回傳 `Maybe.None`）、`coord_as_text(c) -> Text` 與 `coord_eq(a, b) -> Bool`。
- `auto_induced_epsilon_coord(c)` 會保留相同的 `MsfsCoord`（由 `auto_induced_epsilon_coord_preserves(c)` 驗證）。

| 框架 | 來源出處 / ν | τ |
| --- | --- | --- |
| `diakrisis` | `MetaClassifier`（標籤不適用） | — |
| `actic.raw`, `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, `diakrisis_*`, `msfs_*` | `Catalogue(0)` | 外延性（`false`） |
| `bounded_arithmetic_v_0` .. `bounded_arithmetic_i_delta_0` | `Catalogue(0)` .. `Catalogue(5)` | 外延性（`false`） |
| `owl2_fs` | `Catalogue(1)` | 內涵性（`true`） |
| `petz_classification` | `Catalogue(2)` | 外延性（`false`） |
| `arnold_catastrophe` | `Catalogue(2)` | 內涵性（`true`） |
| `lurie_htt` | `Catalogue(ω)` | 內涵性（`true`） |
| `connes_reconstruction` | `Catalogue(ω)` | 外延性（`false`） |
| `baez_dolan` | `Catalogue(ω + 1)` | 內涵性（`true`） |
| `schreiber_dcct` | `Catalogue(ω + 2)` | 內涵性（`true`） |
| 任何其他框架名稱 | `Unregistered`（`coord_label` 回傳 `Maybe.None`） | — |

`MsfsTheoremCoord { dependencies: List<MsfsCoord>, dependency_max: Maybe<MsfsLabel> }` 透過 `theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord` 彙總一個定理的多框架相依性，並透過 `theorem_coord_as_text(t)` 呈現：

- `dependency_coords(t) -> List<MsfsCoord>` 依序回傳輸入座標（包含重複項目與來源出處）。
- `dependency_label(t) -> Maybe<MsfsLabel>` 當 `coords` 非空且每個相依項目皆具備有效的 `coord_label` 時，回傳帶有所有輸入之序數最大值（`ord_max`）與 `tau` 邏輯合取（conjunction）的 `Maybe.Some`；空輸入或任何未標記／無效的相依項目則產生 `Maybe.None`。此折疊計算的是相依性上界，絕不會確立判斷下界（`minimum_status=unproven`）。

### `TranslationVerdict` {#translationverdict}

`TranslationVerdict`（`Morita`、`Strong`、`Moderate`、`Weak`、`Untranslatable`；實作 `PartialEq`、`Eq`、`Clone`、`Copy`、`Display`、`Debug`）透過 `verdict_of(obstruction: Float)` 分類阻礙分數。`verdict_as_text` 輸出小寫標籤（`"morita"`、`"strong"`、`"moderate"`、`"weak"`、`"untranslatable"`），而 `verdict_admits` 對除 `Untranslatable` 外的每個變體皆回傳 `true`。

| 阻礙分數 | `TranslationVerdict` | `verdict_admits` |
| --- | --- | --- |
| `<= 0.0` | `TranslationVerdict.Morita` | `true` |
| `(0.0, 0.05]` | `TranslationVerdict.Strong` | `true` |
| `(0.05, 0.20]` | `TranslationVerdict.Moderate` | `true` |
| `(0.20, 0.50]` | `TranslationVerdict.Weak` | `true` |
| `> 0.50` | `TranslationVerdict.Untranslatable` | `false` |

## 同餘閉包（`core.theory_interop.congruence_closure`） {#congruence-closure-core-theoryinterop-congruenceclosure}

`core.theory_interop.congruence_closure` 在 `core.collections.union_find.UnionFindInt` 之上實作 **Nieuwenhuis–Oliveras** 基項同餘閉包程序。刻意避免採用 Knuth–Bendix 完備化，因為它可能會發散；有限基項 DAG 上的簽章表同餘閉包一律在至多 `O(|terms|)` 輪內終止（每輪以 `O(|terms| · α(|terms|) · arity_avg · log|terms|)` 雜湊非常數項簽章 `"symbol|c0,c1,..."`）。

### API 參考 {#api-reference}

| 型別 / 函式 | 簽章 / 欄位 | 語意 |
| --- | --- | --- |
| `Term` | `{ id: Int, symbol: Text, args: List<Int>, arity: Int }` *（私有欄位）* | 整數索引基項 DAG（`0..n`）中的節點 |
| `term_new` | `fn(id: Int, symbol: Text, args: List<Int>) -> Term` | 建構項並快取 `arity` |
| `term_is_constant` | `fn(t: Term) -> Bool` | 當且僅當 `t.arity == 0` 時為 `true` |
| `term_syntactic_eq` | `fn(a: Term, b: Term) -> Bool` | 閉包前針對 `symbol`、`arity` 與 `args` 的語法等價性 |
| `Equation` | `{ lhs: Int, rhs: Int }` *（私有欄位）* | 針對項 ID 的輸入等式 `lhs ≡ rhs` |
| `equation_new` | `fn(lhs: Int, rhs: Int) -> Equation` | 建構等式 |
| `EquationSet` | `{ terms: List<Term>, equations: List<Equation> }` *（私有欄位）* | 完整的有限項宇集與待閉包等式 |
| `equation_set_new` | `fn(terms: List<Term>, equations: List<Equation>) -> EquationSet` | 建構等式集合 |
| `CongruenceClosure` | `{ uf: UnionFindInt, iterations_to_fixpoint: Int }` *（私有欄位）* | 最終等價類別與收斂疊代次數 |
| `congruence_close` | `fn(eqs: EquationSet) -> CongruenceClosure` | 以 `eqs.equations` 初始化 `UnionFindInt`，並疊代簽章表合併直至不動點 |
| `closure_representative` | `fn(c: &CongruenceClosure, t_id: Int) -> Int` | `t_id` 所屬等價類別的標準代表元 ID |
| `closure_merged` | `fn(c: &CongruenceClosure, t1_id: Int, t2_id: Int) -> Bool` | 當且僅當 `t1_id` 與 `t2_id` 共用代表元時為 `true` |

`congruence_closure.vr` 中受信任邊界（trusted-boundary）的 `@framework(diakrisis, ...)` 公理：`congruence_close_terminates`、`congruence_close_sound`、`congruence_close_complete` 與 `gauge_decidability_via_congruence_closure`。

### 範例：從 `a ≡ b` 推導 `f(a) ≡ f(b)` {#example-deriving-f-a-f-b-from-a-b}

```verum
mount core.theory_interop.congruence_closure.{
    closure_merged,
    congruence_close,
    equation_new,
    equation_set_new,
    term_new,
};

fn main() {
    let t_a  = term_new(0, "a", []);
    let t_b  = term_new(1, "b", []);
    let t_fa = term_new(2, "f", [0]);
    let t_fb = term_new(3, "f", [1]);

    let eqs = equation_set_new([t_a, t_b, t_fa, t_fb], [equation_new(0, 1)]);
    let closure = congruence_close(eqs);
    assert(closure_merged(&closure, 2, 3));
}
```

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `core.vr` | **partial** | [core-tests/theory_interop/core](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/core) 涵蓋 `TheoryRegistry`、`load_theory`、`translate`、`check_coherence`、`audit_theory`、`audit_meta` 與判定輔助函式 |
| `protocol.vr` | **partial** | [core-tests/theory_interop/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/protocol) 涵蓋 JSON-RPC 2.0 參數剖析器、全部六個伺服器方法，以及 `-32601`/`-32602`/`1001`/`1002` 錯誤路徑 |
| `congruence_closure.vr` | **partial** | [core-tests/theory_interop/congruence_closure](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/congruence_closure) 涵蓋 `Term` 建構子、語法等價性、Nieuwenhuis–Oliveras 同餘傳播與不動點收斂 |
| `coord.vr` | **partial** | `TranslationVerdict`（[core-tests/theory_interop/coord](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord)）與 `Ordinal`（[core-tests/theory_interop/coord_ordinal](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/coord_ordinal)）在直譯器下通過；`MsfsCoord` / `MsfsTheoremCoord` 測試套件另行追蹤 |
| `bridges/` | **complete** | [core-tests/theory_interop/bridges](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges) 涵蓋 `MORITA_PAIR_OC_DC`、`MORITA_PAIR_OWL2_HTT` 與 `registered_morita_pairs()`，且 [core-tests/theory_interop/bridges/oc_dc_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/theory_interop/bridges/oc_dc_bridge) 涵蓋 `translate`、`inverse`、`canonicalize` 與 `decide_gauge_on_fragment`；`htt_to_owl2` 在 DL 可判定片段上為忠實對應，具備與 `owl2_to_htt` 1 對 1 配對的 31 個見證參數化反向標記 |

## 另請參閱 {#see-also}

- **[標準程式庫 → math](/zh-tw/docs/stdlib/math)** — 底層的 ∞-拓樸斯、Kan 擴展、知識與 Giry 建構。
- **[標準程式庫 → action](/zh-tw/docs/stdlib/action)** — 由 `oc_dc_bridge` 與 `coord` 使用的 `Articulation` 與 `Enactment` 型別。
- **[標準程式庫 → proof](/zh-tw/docs/stdlib/proof)** — 已轉譯定理的證明憑證。
- **[驗證 → proofs](/zh-tw/docs/verification/proofs)** — 已轉譯定理如何呈現為 Verum `theorem` 宣告。
- **[驗證 → MSFS coord](/zh-tw/docs/verification/msfs-coord)** — 操作性座標一致性稽核。
- **[驗證 → OWL 2](/zh-tw/docs/verification/owl2)** — `owl2_to_htt` 橋接的 OWL 2 端。
- **[驗證 → framework axioms](/zh-tw/docs/verification/framework-axioms)** — 稽核 `@framework` 與 `@framework_translate` 邊界。
- **[驗證 → actic-dual](/zh-tw/docs/verification/actic-dual)** — 由 `oc_dc_bridge` 實現的 AC/OC 對偶。
- **[實戰手冊 → OWL 2 reasoning](/zh-tw/docs/cookbook/owl2-reasoning)** — 端對端本體推理範例。
