---
sidebar_position: 8
title: "SMT 整合"
description: "說明 verum_smt 如何將驗證義務轉譯為 SMT-LIB、跨求解器配接器路由理論、執行投資組合（portfolio）策略、快取結果，並強制執行求解器至核心之間的信任邊界。"
locale: "zh-tw"
canonicalId: "architecture/smt-integration"
canonicalSha256: "357fe33febb3c9a9"
slug: "/zh-tw/docs/architecture/smt-integration"
---

# SMT 整合 {#smt-integration}

`verum_smt` 是型別檢查器與 SMT 子系統之間的橋樑。它運行於 **階段 3a**（契約驗證）以及 **階段 4**（語意分析）中的精化與相依型別驗證器子步驟 —— 子系統內部階段請參閱 **[驗證管線](/zh-tw/docs/architecture/verification-pipeline)**（下方 5.1–5.7 為 SMT 子系統自身的編號，而非公開的編譯階段）。

:::note{title="關於求解器的選擇"}
Verum 的驗證層在語言層級上是 **後端無關（backend-agnostic）** 的。編譯器透過 `SmtBackend` 配接器特質（trait），將驗證義務分派給能力路由器背後的求解器配接器。真正承載核心保證的是此配接器與編譯器其餘部分之間的契約，而非任何單一外部求解器。
:::

## 快速開始 {#quick-start}

執行一個經由 Verum 的 SMT 轉譯器路由、並連同可執行程式碼自動證明（discharge）的算術定理：

```verum
/// Arithmetic obligation routed through Verum's SMT translator and verified automatically.
theorem max_ge_both(a: Int, b: Int)
    ensures (if a >= b { a } else { b }) >= a && (if a >= b { a } else { b }) >= b
{
    proof by auto
}

fn max_int(a: Int, b: Int) -> Int {
    if a >= b { a } else { b }
}

fn main() {
    let m = max_int(17, 42);
    assert_eq(m, 42);
    print(f"smt-integration max_int(17, 42) = {m}");
}
```

## 架構 {#architecture}

```mermaid
flowchart TD
    IN[["驗證義務 (具型別 IR)"]]
    ES["expr_to_smtlib<br/><i>具型別 IR → SMT-LIB</i>"]
    RR["refinement_reflection<br/><i>注入反射定義</i>"]
    CR["capability_router<br/><i>分類理論 → 挑選配接器</i>"]
    A1[["配接器 A"]]
    A2[["配接器 B"]]
    PF["portfolio_executor"]
    CACHE[["快取 + 遙測"]]

    IN --> ES --> RR --> CR
    CR --> A1
    CR --> A2
    CR --> PF
    A1 --> CACHE
    A2 --> CACHE
    PF --> CACHE
```

`CACHE` 上游的每個方塊皆位於 `verum_smt` 之中。與編譯器其餘部分的邊界是 `SmtBackend` 配接器特質（`backend_trait.rs` + `solver.rs`），其中 `PortfolioSolver` 位於 `solver_adapters.rs`，而能力中繼資料位於 `solver_capability.rs`；具體的配接器置於功能旗標（feature flags）之後，使同一條編譯管線無須更動驗證器即可連結不同的求解器集合。

## 轉譯 {#translation}

`expr_to_smtlib.rs` 會走訪精化或契約運算式並輸出 SMT-LIB：

```text
Verum: x > 0 && x < 100
SMT:   (and (> x 0) (< x 100))

Verum: forall i in 0..xs.len(). xs[i] < key
SMT:   (forall ((i Int))
         (=> (and (>= i 0) (< i (List.len xs)))
             (< (List.get xs i) key)))
```

資料型別、泛型與精化型別皆透過抽象配接器 API 編碼為求解器的原生資料型別 / 種類（sort）系統 —— 驗證器絕不會在自身程式碼中嵌入特定於配接器的語法。

## 精化反射 {#refinement-reflection}

經反射（reflected）的函式會轉換為一項宣告加上一條定義公理：

```text
(define-fun-rec is_sorted ((xs (List Int))) Bool
  (match xs
    ((nil) true)
    ((cons x rest)
      (match rest
        ((nil) true)
        ((cons y _) (and (<= x y) (is_sorted rest)))))))
```

這意味著反射定義在驗證義務語言中是一等公民 —— 精化述詞可以呼叫它們，且 SMT 配接器所見的遞迴結構與驗證器所見完全一致。

## 能力路由 {#capability-routing}

`capability_router.rs` 依據每個驗證義務所觸及的理論（線性 / 非線性算術、位元向量、陣列、字串、有限模型、遞迴資料型別、量詞交替等）進行分類。分類過程是機械式的：路由器走訪 SMT-LIB 樹，為每個節點標記其理論貢獻，將標籤聯集起來形成該義務的簽章，並在能力表中查詢哪些配接器能證明哪些理論。

路由器為每個義務輸出的是排序後的配接器清單，而非單一選擇 —— 執行器（見下文）接著決定要單獨執行排首位的配接器、讓兩個配接器競速，或是執行投資組合（portfolio）。

## 後端切換器 {#backend-switcher}

`backend_switcher.rs` 在路由器的排序結果之上實作了四種執行器策略：

- **Manual** —— 固定使用某個配接器，忽略排序結果。
- **Auto** —— 使用排名第一的配接器；低成本義務的預設策略。
- **Fallback** —— 嘗試排名第一的配接器；若逾時或回傳 unknown，則依排序順位往後降級嘗試。
- **Portfolio** —— 平行競速執行多個配接器。

## 投資組合策略 {#portfolio}

`portfolio_executor.rs`：

1. 針對同一項驗證義務啟動每個可用的配接器。
2. 等待第一個得出確定性的結果，或等待逾時。
3. 進行交叉驗證：
   - 所有配接器皆回傳 `unsat` → 接受。
   - 所有配接器皆回傳 `sat`（反例）→ 拒絕，並向使用者顯示其中一個反例。
   - 配接器意見分歧（一個回傳 `unsat`，另一個回傳 `sat`）→ **意見分歧（disagreement）** 會被標記為硬性錯誤，絕不會靜默解決。
   - 逾時依據策略處理（見下方 *組態參數旋鈕*）。

此策略用於 `@verify(thorough)` 與 `@verify(certified)`。意見分歧會被視為 SMT 層的程式錯誤，而非一項驗證判決 —— 該義務不會繼續推進。

## 快取機制 {#caching}

每項驗證義務都具備一個經過 SMT-LIB 正規化後的指紋（SHA-256）。證明結果會依專案快取於 `.verum/verify-cache` 底下。失效規則如下：

- **快取命中**：將儲存的結果對照目前的義務指紋重新驗證；若相符，則直接短路該義務並重複使用結果。
- **配接器升級**：指紋中包含配接器版本，因此升級配接器僅會使部分項目失效，同時保留配接器未更動的義務快取。
- **編譯器升級**：`config_hash` 會參與指紋計算，因此編譯器版本提升會連帶清空快取。

## 遙測與路由統計 {#telemetry-routing-statistics}

每次呼叫配接器的 `check()` 都會將路由選擇、結果（SAT / UNSAT / unknown）、耗時與理論類別記錄到 `Session` 上共用的 `Arc<RoutingStats>` 中。CLI 公開了這些資料：

```bash
verum build --smt-stats      # 將統計資料持久化至 .verum/state/smt-stats.json
verum smt-stats              # 列印人類可讀的報告
verum smt-stats --json       # 機器可讀的 JSON 格式
verum smt-stats --reset      # 列印後清除
```

當透過 `context.with_routing_stats(arc)` 安裝路由統計收集器時，工作階段的 `Context`（`verum_smt/context.rs`）會在每次呼叫 `check()` 時自動記錄。契約驗證階段與精化驗證器兩者皆會自動接上工作階段的收集器。

## 證明搜尋 {#proof-search}

`proof_search.rs` 實作了戰術原語（tactic primitives）：

- `auto` —— 使用預設組態呼叫配接器。
- `omega` —— 線性整數片段（Presburger 算術）。
- `ring` —— 環公理重寫（ring-axiom rewriting）。
- `simp [rules]` —— 簡化重寫。
- `induction` —— 結構歸納。
- `cases` —— 情況分拆（case split）。

戰術透過 `tactics.rs` 組合子語言進行組合；使用者可透過記錄於 **[驗證 → 證明](/zh-tw/docs/verification/proofs)** 的 `@verify` 屬性與證明 DSL 介面來編寫戰術指令碼。

## 證明擷取與重播邊界 {#proof-extraction-and-replay-boundary}

`verum_smt::proof_extraction` 會從 `unsat` 回應中向求解器請求證明物件與不可滿足核心（unsat cores），將其剖析為結構化的診斷證明記錄，並支援匯出這些結構以供檢視與快取。

:::caution{title="SMT 憑證重播邊界"}
將 SMT 證明項逐條規則重建進入可信核心的完整機制目前 **尚未** 實作。在 `verum_kernel` 中，`replay_smt_cert` 與 `replay_smt_cert_with_obligation` 會驗證 `SmtCertificate` 封套（架構版本、已辨識的後端標籤、非空追蹤記錄、規則標籤與呼叫端提供的義務雜湊），接著 **明確以 `KernelError::UnsupportedSmtCertificate` 拒絕不透明的求解器追蹤記錄**。

未經獨立核心推導重播的診斷或結構性檢視只會產生 `VerificationVerdict::StructuralOnly` —— 絕不會構成定理卸載（theorem discharge）。因此，**對於透過 SMT 卸載的驗證義務而言，SMT 求解器仍留在信任邊界之內**。將求解器從可信計算基（TCB）移除僅適用於在 `verum_proof`（`verum-native/1`）下作為封閉原生證明項直接檢查的證明；請參閱 **[核心信任邊界](/zh-tw/docs/architecture/trusted-kernel)**。
:::

## 立方戰術 {#cubical-tactic}

`cubical_tactic.rs` 處理一般 SMT 無法卸載的立方（cubical）/ HoTT 驗證義務：

- 路徑歸約（Path reduction）。
- HIT 連貫性（HIT coherence）。
- 傳輸正規化（Transport normalisation）。
- Glue / unglue 簡化。
- 範疇論重寫（結合律、單位律等）。

它將義務拆解為較小的片段，將其中可判定的部分分派給 SMT 層，並對其餘部分套用立方重寫系統。

## 效能特性 {#performance-characteristics}

求解延遲主要取決於每項義務所觸及的理論，以及所組態的逾時與投資組合預算：

| 理論片段 | 典型求解器特性 |
|---|---|
| 線性整數算術 (`LIA`) 與固定寬度位元向量 (`BV`) | 可判定片段，在預設的單一配接器路徑上可快速處理。 |
| 陣列 + 量詞 | 對觸發器（trigger）實例化與反射定義深度敏感；受限於單次查詢逾時。 |
| 字串與非線性算術 (`NIA`) | 搜尋成本顯著較高；路由至專用配接器或投資組合競速。 |
| 立方 / 路徑重寫 | 先由 `cubical_tactic.rs` 拆解，再將可判定的子義務交給 SMT。 |

請使用 `verum build --smt-stats`、`verum smt-stats`，或透過 `verum.toml` 中的 `[verify].enable_telemetry` / `[verify].persist_stats` 量測您專案上的實際義務分佈與求解器耗時，並透過 `.verum/verify-cache` 在不同建置之間重複使用未變更義務的判決結果。

## 組態參數旋鈕 {#configuration-knobs}

驗證器透過具型別的組態結構公開其可調參數，每個結構皆具備符合規格預設值的 `Default` 實作。以下說明的欄位屬於 **語言層級** 旋鈕 —— 它們描述 Verum 專案作者可合理組態的行為，而非配接器內部的求解器參數。針對特定配接器的調校屬於該配接器自身的組態介面。

### `RefinementConfig` —— 精化型別驗證 {#refinementconfig-refinement-type-verification}

由 `RefinementChecker::check_with_smt` 與 `verify_refinement_with_assumptions` 用於精化子型別查詢（`T{φ1} <: T{φ2} iff φ1 ⇒ φ2`）。

| 欄位             | 預設值   | 效果 |
|------------------|---------:|------|
| `enable_smt`     | `true`   | 控制是否啟用 SMT 路徑；設為 `false` 時，退回僅依賴語法蘊涵（syntactic-only subsumption）。 |
| `timeout_ms`     |   `100`  | 單次查詢的時間預算。 |
| `enable_cache`   | `true`   | 依據 SHA-256 指紋快取驗證條件。 |
| `max_cache_size` | `10 000` | 快取映射表大小上限；溢位時逐出最舊項目。 |

逾時設定是透過配接器特質的具型別逾時設定器傳遞給 SMT 層，而非由驗證器直接寫入求解器專用的參數鍵。

### `QEConfig` —— 量詞消去 {#qeconfig-quantifier-elimination}

由 `QuantifierEliminator` 用於不變量合成、最弱前置條件（weakest-precondition）計算與精化投影。

| 欄位                   | 預設值  | 效果 |
|------------------------|--------:|------|
| `timeout_ms`           | `5 000` | 單次查詢的時間預算。 |
| `use_qe_lite`          | `true`  | 快速路徑線性算術量詞消去。 |
| `use_qe_sat`           | `true`  | 針對大量布林公式的 SAT 預處理量詞消去。 |
| `use_model_projection` | `true`  | 用於非線性情況的模型式投影（model-based projection）。 |
| `use_skolemization`    | `true`  | Skolem 化後備方案。 |
| `simplify_level`       |     `2` | 漸進式簡化鏈（`0` 跳過、`1` 簡化、`2` 簡化 + 傳播、`3+` 再加上上下文簡化）。 |

### `InterpolationConfig` —— Craig 插值 {#interpolationconfig-craig-interpolation}

由 `InterpolationEngine` 用於組合式驗證與歸納不變量合成。

| 欄位                     | 預設值       | 效果 |
|--------------------------|--------------|------|
| `algorithm`              | `MBI`        | `McMillan` / `Pudlak` / `Dual` / `Symmetric` / `MBI` / `PingPong` / `Pogo`。 |
| `strength`               | `Balanced`   | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`。 |
| `simplify`               | `true`       | 對結果執行插值式簡化器。 |
| `timeout_ms`             | `5 000`      | 單次查詢的時間預算。 |
| `quantifier_elimination` | `true`       | 設為 `false` 時投影會跳過量詞消去 —— McMillan 的 `A ⇒ I` 那一半仍維持可靠性（sound）；`I ∧ B ⇒ ⊥` 那一半則會降低精確度。 |
| `max_projection_vars`    | `100`        | 當待消去變數集合超過此上限時拒絕 MBI 投影 —— 對部分理論而言，其複雜度隨變數數量呈指數成長。 |

### `StaticVerificationConfig` —— 邊界與安全性驗證 {#staticverificationconfig-bounds-safety-verification}

由 `StaticVerifier` 用於編譯期消除執行期檢查。

| 欄位                   | 預設值   | 效果 |
|------------------------|---------:|------|
| `timeout_ms`           | `30 000` | 驗證器的全域真實時鐘（wall-clock）時限。 |
| `constraint_timeout_ms`|    `100` | 單一約束條件的時間預算。 |
| `enable_proofs`        |  `true`  | 請求產生證明。 |
| `enable_unsat_cores`   |  `true`  | 擷取最小不可滿足核心。 |
| `minimize_cores`       |  `true`  | 迭代尋找最小核心。 |
| `enable_caching`       |  `true`  | 啟用證明快取查詢。 |
| `max_cache_size`       | `10 000` | 證明快取項目上限。 |
| `auto_tactics`         |  `true`  | 使用配接器的自動戰術選擇。 |
| `memory_limit_mb`      |  `4096`  | 整個行程的記憶體上限。 |

### `SubsumptionConfig` —— 精化子型別判定 {#subsumptionconfig-refinement-subtyping}

供 `SubsumptionChecker` 內部使用。

| 欄位             | 預設值   | 效果 |
|------------------|---------:|------|
| `cache_size`     | `10 000` | 子型別蘊涵結果快取的 LRU 上限。 |
| 包含查詢逾時 | `100` ms | `SubsumptionConfig` 上的單次查詢時間預算；每當 `[verify].solver_timeout_ms` 或 `RefinementConfig.timeout_ms` 變更時動態更新。 |

### `BisimulationConfig` —— 餘歸納互模擬 {#bisimulationconfig-coinductive-bisimulation}

由 `BisimulationChecker` 用於有限觀測檢查。到達展開上限或出現未解析的遞迴閉包時會回傳 `Unknown`。型別結構描述（type schemas）並不會建立最大不動點或生產力證明。關於顯式具型別模型，請參閱 [基於具型別模型的餘歸納](../verification/solver-tuning.md#coinduction-over-a-typed-model)。

| 欄位                        | 預設值             | 效果 |
|-----------------------------|--------------------|------|
| `max_depth`                 |              `100` | 遞迴解構子（destructor）展開的硬性上限。 |
| `timeout_ms`                |           `30 000` | 單次查詢的時間預算。 |
| `generate_counterexamples`  |             `true` | 設為 `false` 時保留反例槽位為空，以節省格式化工作。 |
| `infinite_strategy`         | `BoundedUnfolding` | `BoundedUnfolding` / `CoinductiveHypothesis` / `GreatestFixpoint` / `Hybrid` 之一。 |

### `SepLogicConfig` —— 分離邏輯 {#seplogicconfig-separation-logic}

由 `SepLogicEncoder` 用於堆積形狀（heap-shape）驗證。

| 欄位                      | 預設值  | 效果 |
|---------------------------|--------:|------|
| `entailment_timeout_ms`   | `5 000` | 單次蘊涵（entailment）判斷的時間預算。 |
| `max_unfolding_depth`     |    `10` | 遞迴述詞展開的深度上限。 |
| `enable_frame_inference`  | `true`  | 控制 `infer_frame`；設為 `false` 時回傳具型別失敗，讓僅需確認蘊涵有效性的呼叫端跳過剩餘框架（residual）計算。 |

### `UnsatCoreConfig` —— 最小不可滿足核心擷取 {#unsatcoreconfig-minimal-unsat-core-extraction}

由 `UnsatCoreExtractor` 使用。

| 欄位               | 預設值    | 效果 |
|--------------------|----------:|------|
| `minimize`         |    `true` | 迭代尋找最小核心。 |
| `quick_extraction` |   `false` | 以最小性換取速度。 |
| `max_iterations`   |     `100` | 最小化迭代次數上限。 |
| `timeout_ms`       |  `10 000` | 單次擷取的時間預算。 |
| `proof_based`      |   `false` | 使用配接器的證明 API 而非假設追蹤（assumption-tracking）。 |

### `ParallelConfig` —— 投資組合與切分求解 {#parallelconfig-portfolio-cube-and-conquer}

由 `ParallelSolver` 用於多策略 / 多執行緒求解。

| 欄位                        | 預設值                 | 效果 |
|-----------------------------|------------------------|------|
| `num_workers`               | `cpus()`               | 執行緒數量。 |
| `strategies`                | `default_strategies()` | 每個工作執行緒的策略清單。 |
| `timeout_ms`                | `30 000`               | 全域逾時。 |
| `enable_sharing`            | `true`                 | 任何跨工作執行緒交換的總開關。 |
| `enable_lemma_exchange`     | `true`                 | 個別功能開關；僅在 `enable_sharing` 亦為 true 時生效。 |
| `race_mode`                 | `true`                 | 第一個得出確定結果的工作執行緒會終止其餘執行緒。 |
| `lemma_exchange_interval_ms`|       `500`            | 工作執行緒交換已學得子句（learned clauses）的頻率。 |
| `max_lemmas_per_exchange`   |        `10`            | 每次交換回合的酬載大小上限。 |
| `enable_cube_and_conquer`   |     `false`            | 搜尋空間切分（partitioning）。 |
| `cubes_per_worker`          |         `4`            | 切分目標數量。 |

### `OptimizerConfig` —— MaxSAT / Pareto 最佳化 {#optimizerconfig-maxsat-pareto-optimisation}

由 `SmtOptimizer` 用於軟約束最佳化。

| 欄位             | 預設值             | 效果 |
|------------------|--------------------|------|
| `incremental`    | `true`             | 控制 `push` / `pop` 作用域操作。設為 `false` 時，push / pop 為空操作（成對執行以維持堆疊平衡）。 |
| `max_solutions`  | `Some(100)`        | Pareto 前緣列舉的數量上限 —— 為受限列舉，而非無界。 |
| `timeout_ms`     | `30 000`           | 單次查詢的時間預算。 |
| `enable_cores`   | `true`             | 為軟約束除錯擷取不可滿足核心。 |
| `method`         | `Lexicographic`    | `Lexicographic` / `Pareto` / `Independent` / `Box` 之一。 |

### `CacheConfig` —— 驗證結果快取 {#cacheconfig-verification-result-cache}

由 `VerificationCache` 用於跨建置重複使用 SMT 結果。

| 欄位                    | 預設值        | 效果 |
|-------------------------|---------------|------|
| `max_size`              | `2 000`       | LRU 項目上限。 |
| `max_size_bytes`        | `500 MB`      | 記憶體上限。 |
| `ttl`                   | `30 days`     | 結果過期時間。 |
| `statistics_driven`     | `true`        | 設為 `false` 時快取所有結果；設為 `true` 時依據單次查詢的工作統計（決策數 / 衝突數 / 耗時）把關寫入，避免微不足道的查詢污染快取。 |
| `min_decisions_to_cache`| `1 000`       | 統計驅動閘門的門檻。 |
| `min_conflicts_to_cache`| `100`         | 統計驅動閘門的門檻。 |
| `min_solve_time_ms`     | `100`         | 統計驅動閘門的門檻。 |

## 接線層級 {#wiring-layers}

同一個概念上的設定可能需要串接於多個層級之間，因為呼叫端可以獨立選擇退出。驗證器在傳遞可調參數時遵循以下階層：

```text
呼叫端意圖 (CLI 旗標 / verum.toml / @verify 屬性)
    ↓
工作階段層級選項 (CompilerOptions)
    ↓
階段組態 (例如 VerificationPhaseConfig)
    ↓
子系統組態 (例如 RefinementConfig)
    ↓
配接器特質設定器 (具型別；絕不使用原始求解器參數鍵)
```

當某個參數旋鈕已寫入文件，但此鏈條中缺少某一層時，該欄位即處於 **無效（inert）** 狀態 —— 表面上看似可組態，但下層卻忽略了變更。驗證器的 CI 會以成對的未觸發 / 觸發分支（no-fire / fire branches）釘住每個組態欄位，使不完整的接線直接構成明確的測試失敗，而非被悄悄忽略的選項。

## 延伸閱讀 {#see-also}

- **[驗證 → SMT 路由](/zh-tw/docs/verification/smt-routing)** —— 面向使用者的路由策略。
- **[驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection)** —— 哪些函式會進行反射，以及它們會轉換成什麼。
- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** —— 戰術 DSL。
- **[參考手冊 → verum.toml](/zh-tw/docs/reference/verum-toml)** —— 清單欄位如何對應至這些組態。
