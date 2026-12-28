---
sidebar_position: 31
title: 求解器調校
description: "Verum 形式化驗證引擎調校完整參考手冊——與求解器無關的預算、策略、設定檔、各模組覆寫、子系統參數與工作流程配方。"
locale: "zh-tw"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/zh-tw/docs/verification/solver-tuning"
---

# 求解器調校 {#solver-tuning}

本頁是 Verum 與求解器無關的驗證引擎之**操作手冊**：涵蓋預算、策略、設定檔、各模組覆寫，以及針對量詞消去、插值、靜態驗證、分離邏輯、不可滿足核心（unsat core）、平行組合與結果快取的子系統調校旋鈕。

如果你只想提高單一函式的預算，使用 `@verify(thorough)` 即可不必繼續閱讀。如果你需要在 CI 中限制記憶體用量、調校量詞消去或插值，或為卡住的證明除錯，請將本頁加入書籤。

底層求解器實作屬於編譯器內部細節；公開的清單檔（manifest）與 CLI 旗標暴露的是策略層級與子系統層級的控制項，而非特定廠商的後端設定表。

## 快速配方 —— 從症狀到調校旋鈕 {#symptom-to-knob}

| 症狀 | 首要調整的旋鈕 | 設定位置 |
|---|---|---|
| 單一困難函式驗證逾時 | `@verify(thorough)`（2× 逾時時間 + 投資組合競速） | 函式屬性 |
| 檢視產生的求解器查詢或逐子句耗時 | `verum verify --dump-smt <DIR>` / `--profile-obligation` | CLI 旗標 |
| CI 建置花費過多時間在驗證上 | `--timeout <SECS>` 或 `[verify] total_budget` | CLI / `verum.toml` |
| 量詞迴圈／`forall` 回傳 `Unknown` | 調校量詞消去／MBQI／E-matching 上限 | `[verify.solver.qe]` |
| 需要交叉檢查的稽核級證明 | `@verify(certified)` 或 `verum verify --mode certified` | 屬性／CLI |
| 原型開發期間的快速疊代 | `@verify(runtime)` 或 `verum verify --mode runtime` | 屬性／CLI |

---

## 快速開始 {#quick-start}

將證明目標保持在可判定的線性整數算術（`QF_LIA`）範圍內，使 SMT 求解器能在預設求解器預算下於毫秒內消解證明：

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## 如何閱讀本頁 {#how-to-read-this-page}

每個小節涵蓋驗證堆疊中的**一個設定結構（struct）**。針對每個結構，你會看到：

- **擁有者** — 哪個子系統擁有該結構。
- **設定位置** — 清單檔區段、CLI 旗標或 `@verify` 屬性。
- **預設值** — 從 `Default::default()` 取得的值。
- **效果** — 更改該值實際上會產生什麼作用。
- **接線作用域** — 該欄位觸及哪個求解器配接器（adapter）參數作用域（全域、Config 或 Solver）；其重要性請參閱[作用域規範](#parameter-scope-discipline)。

列出的每個欄位皆控制對應的求解器呼叫。

:::info{title="清單檔設定"}
`[verify.solver]` 及其子表採用 `deny_unknown_fields` 反序列化：拼錯的鍵名或表名會導致解析失敗並指出錯誤欄位。僅設定部分表內容完全沒問題——每個欄位都有預設值，因此只設定一個鍵會保留同層其他欄位與其他設定表的預設值。

子表名稱遵循驗證子系統命名：`[verify.solver.qe]`、`[verify.solver.interpolation]`、`[verify.solver.static]`、`[verify.solver.bisimulation]`、`[verify.solver.sep_logic]`、`[verify.solver.unsat_core]`、`[verify.solver.optimizer]`、`[verify.solver.parallel]` 與 `[verify.solver.cache]`。

頂層驗證預算（`solver_timeout_ms`、`default_strategy`、`total_budget`、`slow_threshold`）、具名 `[verify.profiles.<name>]` 設定檔，以及 `[verify.modules."<path>"]` 覆寫皆直接位於 `[verify]` 下方。本頁提及的兩個內部結構——`RefinementConfig` 與 `SubsumptionConfig`——是直接從 `[verify]` 繼承預算，而非暴露獨立的清單檔子表。
:::

---

## 三層調校架構 {#three-layers-of-tuning}

當你調校求解器時，設定值會依序流經三個巢狀層級：

```
verum.toml [verify.*]            ← 持久化的專案原則
   ↓
CLI flag (--solver, --timeout)   ← 單次呼叫覆寫
   ↓
@verify(strategy) attribute      ← 單一函式覆寫
```

**最具體**的層級優先勝出。規劃的優先順序（最高 → 最低；請注意 `[verify.modules."<path>"]` 與 `fail_on_divergence` 目前解析為前瞻性資訊清單鍵，尚未接入驗證分派）：

1. CLI 旗標（`verum verify --timeout 60`，以整數秒為單位）
2. 啟用中的清單檔設定檔（搭配 `--verify-profile <name>` 時的 `[verify.profiles.<name>]`）
3. 各模組清單檔覆寫（`[verify.modules."<path>"]`）
4. 頂層 `[verify]` / `[verify.solver]`
5. 函式上的 `@verify(strategy)` 屬性
6. 內建預設值

在第 4 層（清單檔）中，下列結構即為權威的綱要（schema）。

---

## 驗證預算、設定檔與模組覆寫 {#verification-budgets-profiles-and-module-overrides}

大多數專案只需要頂層 `[verify]` 設定、透過 `verum verify --verify-profile <name>` 選取的具名設定檔，以及各模組覆寫：

```toml
[verify]
default_strategy      = "formal"     # @verify default (`verum verify` CLI defaults to `--mode proof`)
solver_timeout_ms     = 10_000       # base budget; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # forward-looking manifest key

[verify.modules."crypto.signing"]    # forward-looking per-module override key
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — 精化型別子型別檢查 {#refinementconfig-refinement-type-subtyping}

**擁有者**：`verum_types::refinement::RefinementChecker`。

**設定位置**：頂層 `[verify]`（`solver_timeout_ms`）與各模組覆寫（`[verify.modules."<path>"]`）。

**使用時機**：每當型別檢查器證明精化子型別關係 `T{φ1} <: T{φ2}` 時——亦即任何出現精化的位置，包含函式引數、回傳型別與 `let` 繫結。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `enable_smt` | `true` | 當設為 `false` 時，退回僅語法層級的包含判斷（subsumption）——速度快但保守（會拒絕需要形式化求解才能通過的合法程式）。 |
| `timeout_ms` | `100` | 單次查詢的驗證預算。規格要求精化檢查應介於 10–500 ms；超出此範圍的值會在型別檢查階段觸發警告。 |
| `enable_cache` | `true` | 依 SHA-256 指紋記住驗證條件的結果。停用會使總驗證時間增加約 30%。 |
| `max_cache_size` | `10 000` | LRU 上限。每個項目約 512 B，因此 1 萬個項目約佔 5 MB。 |

**配方 — 快速 IDE 回饋**：

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # bigger cache = more reuse
```

**配方 — 嚴格 CI**：

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # generous; CI cares about correctness, not latency
```

---

## QEConfig — 量詞消去 {#qeconfig-quantifier-elimination}

**擁有者**：`verum_smt::quantifier_elim::QuantifierEliminator`。

**使用者**：不變量合成、最弱前置條件計算、精化投影。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | 單次 QE 呼叫的求解器預算。 |
| `max_iterations` | `10` | 保留給迭代式量詞消去（目前未使用）。 |
| `use_qe_lite` | `true` | 優先嘗試求解器的 `qe-light` 策略——對線性算術速度極快。 |
| `use_qe_sat` | `true` | 在執行 QE 前對布林密集公式進行 SAT 前處理。 |
| `use_model_projection` | `true` | 針對非線性情況採用基於模型的投影（model-based projection）。 |
| `use_skolemization` | `true` | 當 QE-lite 與投影都失敗時，退回使用 Skolem 函式。 |
| `simplify_level` | `2` | 請參閱下方的策略鏈對照表。 |

`simplify_level` 會對應到逐步增強的求解器策略鏈：

| 等級 | 策略鏈 |
|-------|-------|
| `0` | `skip`（恆等——不進行重寫） |
| `1` | `simplify` |
| `2`（預設） | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

較高的等級會產生更精簡且更易讀的不變量，但會耗費更多時間。當你想將 QE 結果直接送入具有自有化簡器的下游重寫器時，等級 `0` 會非常有用。

---

## InterpolationConfig — Craig 插值 {#interpolationconfig-craig-interpolation}

**擁有者**：`verum_smt::interpolation::InterpolationEngine`。

**使用者**：組合式驗證（將困難目標拆分為 A ⇒ I、I ∧ B ⇒ ⊥）、歸納不變量合成（將插值結果作為候選不變量）。

| 欄位 | 預設值 | 效果 |
|-------|---------|--------|
| `algorithm` | `MBI` | 可選：`McMillan`（基於證明，最強）、`Pudlak`（對偶，最弱）、`Dual`（結合兩者）、`Symmetric`（避免 McMillan/Pudlak 偏差）、`MBI`（基於模型，求解器原生支援）、`PingPong` / `Pogo`（特化演算法）。 |
| `strength` | `Balanced` | `Weakest`（Pudlák）/ `Strongest`（McMillan）/ `Balanced` / `ModelBased`。 |
| `simplify` | `true` | 回傳前對結果執行 `simplify`。 |
| `timeout_ms` | `Some(5 000)` | 單次插值的求解器預算；`None` = 無上限（僅適用於離線執行）。 |
| `proof_based` | `false` | 保留給基於證明的退回機制。 |
| `model_based` | `true` | 保留給 MBI 退回提示。 |
| `quantifier_elimination` | `true` | 當設為 `false` 時，MBI 的 `project_onto_shared` 會跳過 QE 並直接回傳原始公式。McMillan 正確性（`A ⇒ I`）仍獲保留；但 `I ∧ B ⇒ ⊥` 那一半會退化。 |
| `max_projection_vars` | `100` | 當消去變數集合大於此值時拒絕執行 MBI 投影——在某些理論下其複雜度為指數級。 |

**配方 — 大型堆積（heap）**：

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% encoder reduction
max_projection_vars  = 50         # bail earlier on blowup
```

---

## StaticVerificationConfig — 邊界與安全性 {#staticverificationconfig-bounds-safety}

**擁有者**：`verum_smt::static_verification::StaticVerifier`。

**使用者**：編譯期消除執行期檢查（透過 `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination` 於內部控制）。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | 整個驗證器階段的全域壁鐘時間（wall-clock）上限。 |
| `constraint_timeout_ms` | `100` | 單一約束的求解器預算——超時會觸發優雅降級（約束保留在執行期 CFG 中而不予消除）。 |
| `enable_proofs` | `true` | 要求求解器產生證明。 |
| `enable_unsat_cores` | `true` | 擷取最小不可滿足核心以供診斷。 |
| `minimize_cores` | `true` | 迭代尋找*最小*核心（開銷較高）。 |
| `enable_caching` | `true` | 跨次執行查詢證明快取。 |
| `max_cache_size` | `10 000` | 證明快取的 LRU 上限。 |
| `enable_parallel` | `false` | 保留欄位——目前的求解器配接器上下文不具備 `Send`/`Sync`。 |
| `num_workers` | `cpus().max(4)` | 保留欄位。下限為 4，因此雙核心機器仍會記錄為 4。 |
| `auto_tactics` | `true` | 建構求解器時使用其自動策略選擇功能。 |
| `memory_limit_mb` | `Some(4096)` | 處理程序層級的記憶體上限——為何此設定為全域而非單一求解器層級，請參閱[參數作用域規範](#parameter-scope-discipline)。 |

---

## 不動點引擎 — Horn 子句與遞迴關係 {#fixedpoint-engine-horn-clauses-and-recursive-relations}

Rust 整合 API `verum_smt::fixedpoint::FixedPointEngine` 透過編譯器內部的不動點求解器來求解受限 Horn 子句（CHC）與遞迴關係。註冊一個關係會將其宣告傳遞給引擎並回傳一個共享控制代碼。該宣告會保留確切的引數型別，包括位元向量寬度與具名分類（sort）。事實（fact）保留字面值；Horn 子句會對其宣告的變數進行全稱繫結並保留其約束。`RecursivePredicate.vars`、`DatalogRule.vars` 與 `CHC.vars` 明確宣告這些繫結變數；未宣告的符號常數會被拒絕。每個遞迴前提與防衛條件皆參與蘊含關係。遞迴定義在安裝其規則之前會經過完整驗證。僅註冊關係並不會新增任何事實；因此未播種（unseeded）的遞迴循環在最小不動點中不會推導出任何結果。

對於可推導性查詢，`Sat` 表示所查詢的原子公式可由已註冊的規則推出，`Unsat` 表示不能推出。`Unknown` 表示無法判定；它絕不可用來消解證明義務。引擎與資源限制應透過傳遞給 `set_params` 的求解器無關引擎參數來設定。求解器的回答並不等同於經過核心檢查的證明憑證。

`validate_solution` 會針對每條原始規則、背景斷言與提供的全域性質，檢查一份完整的候選解釋（interpretation）。每個關係依照其註冊的引數順序擁有明確且互異的符號參數。其主體必須是僅包含這些參數的無量詞理論公式；遞迴述詞參考、未繫結符號與隱藏函式定義皆會被拒絕。遺漏或未知的解釋以及不符的引數型別皆會產生錯誤。為 false 的背景斷言會被當作義務來檢查，而非直接假設為可讓所有證明空泛成立（vacuous）。

驗證會使用全新的求解器，且僅當每個取反後的義務皆不可滿足時才予接受。`validate_solution_with_config` 接受一個 `ContextConfig` 用於此檢查；若結果為未知，則保留其原因作為錯誤回傳。通過驗證代表建立了一個歸納過度近似（inductive overapproximation），而非最小不動點或原始碼程式的正確性。原始查詢答案會另外暴露，不會被轉換成空解。諸如 `x >= 0` 的述詞主體是該關係狀態的性質，而非無條件的全域不變量。

`RecursiveProgramVerifier.verify_recursive_program` 檢查一個明確的 `RecursiveProgram`：包含關係宣告、Horn 規則與全稱量化的 `VerificationCondition` 值。每個條件皆繫結其輸入、輸出與中間變數，指定可到達的關係假設與路徑約束，並陳述所需的斷言。所有關係都會在規則之前完成註冊，從而允許相互遞迴。缺少定義或安全性條件、未知關係、未繫結變數與型別不符皆會產生錯誤；刻意為空的關係需要一條明確的 false 防衛規則。

驗證器會將每個斷言的否定式降階為一個全新的違規關係（violation relation）。僅當所有違規皆不可到達時才回傳 `Verified`，否則回傳 `Refuted` 並附上失敗條件的索引及任何原始後端回答。結果為未知（包含資源耗盡）皆視為錯誤。每次呼叫都會使用全新的引擎，因此先前的模型與失敗的註冊不會影響後續檢查。`verify_recursive_program_with_params` 接受不動點引擎與資源參數；預設呼叫會使用 SPACER CHC 演算法與標準驗證逾時時間。

這驗證的是所提供模型的部分正確性（partial correctness）。呼叫端必須自行確認其規則涵蓋實際程式，且其條件表達了預期的合約。終止性則是針對明確的自我呼叫模型與秩函數進行的獨立檢查；這兩項結果都不建立與原始碼的對應關係，也不提供核心檢查的憑證。

這是一個 Rust 求解器整合 API，而非 Verum 原始碼註解。

---

## SubsumptionConfig — 精化子型別內部機制 {#subsumptionconfig-refinement-subtyping-internals}

**擁有者**：`verum_smt::subsumption::SubsumptionChecker`。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `cache_size` | `10 000` | 結果快取的 LRU 上限。 |
| 單次查詢逾時 | `100` ms | `SubsumptionConfig` 上的單次查詢驗證預算。每當 `RefinementConfig.timeout_ms` 或 `[verify].solver_timeout_ms` 變更時會**動態更新**，讓新預算立即生效。 |

這是內部結構；你通常不需要直接設定它——`[verify].solver_timeout_ms` 與 `RefinementConfig.timeout_ms` 會自動傳遞至此處。

---

## 受防衛轉移上的秩函數 {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` 接受明確的符號參數、定義域述詞、受防衛的後繼引數與一個 `ContextConfig`。它會證明該定義域蘊含非負整數秩以及候選秩函數的額外約束。對於每次轉移，定義域與路徑防衛條件必須蘊含同步的後繼引數仍留在定義域內且嚴格遞減該秩。該額外約束是被證明的，絕不會被直接假設來掩蓋反例。

唯有每個取反後的義務皆為 `Unsat` 才算成功。`false` 會反駁候選秩，但並不證明程式不終止。求解器回傳 `Unknown` 與格式錯誤的模型皆會回傳錯誤。參數必須是互異的符號常數，且每個後繼都必須具有對應的精確分類（sort）。資源設定適用於每個義務。

`RecursiveProgramVerifier::verify_termination` 使用相同的檢查器來處理函式的明確參數與受防衛自我呼叫。這些是 Rust 模型 API；它們不保證任意原始碼主體、遺漏的遞迴邊、相互遞迴、整數溢位語意或核心重播。原始碼配接器必須提供所有相關轉移並計入中間執行過程。


### 檢查結構化迴圈主體 {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` 檢查明確的進入述詞、不變量、主體、離開條件與後置條件。初始化必須由進入述詞與宣告的純量型別推導出來。保持性（preservation）會在實際後繼狀態中檢查不變量，而離開充分性（exit sufficiency）則檢查後置條件。`verify_termination_in_domain` 使用相同的主體降階機制與共用的秩驗證器，來證明非負性、定義域封閉性與嚴格遞減。呼叫端也必須建立進入所提供定義域的條件。

支援的主體包含 `Int` 與 `Bool` 運算式、循序賦值、純區域作用域繫結、區塊與條件分支。每次賦值皆讀取前一狀態。分支透過具型別的條件運算式進行合併，保留兩條路徑而不需列舉路徑組合；區塊尾端與被遮蔽（shadowed）的繫結皆保留其詞法意義。執行的加法、減法、乘法與取負運算在每個中間步驟都必須維持在有號 64 位元邊界之內。分支與布林短路條件會防衛這些安全性義務。規格項（specification terms）在有界原始碼狀態上採用數學整數算術。

未知的名稱、不相容的型別與不支援的副作用皆會回傳錯誤。函式呼叫、參考或聚合型別突變、巢狀迴圈、提早控制轉移、模式防衛（pattern guards）、除法、取餘數與位元運算皆需要額外語意，因此予以拒絕。舊版 `verify_loop_invariant` API 不提供型別以外的任何進入假設；`verify_termination` 既不提供定義域限制也不提供離開條件。兩者皆不會從候選不變量或秩反推遺漏的假設。這些 Rust API 僅驗證支援的 AST 片段；它們不認證任意編譯器輸出，也不產生核心憑證。


### 純量框架條件 {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` 使用相同的已檢查原始碼轉移，來證明 `modifies` 清單之外的每個狀態變數在回傳時都保有其原始值。它會檢查完整主體，包括巢狀區塊、分支、作用域區域變數與中間算術安全性。便捷 API `verify_frame_condition` 僅假設進入時宣告的型別。`modifies` 清單中的未知名稱會視為錯誤，且允許所有變數變更並不會繞過主體合法性驗證。唯有證明通過義務才算成功；反例與無法判定的求解器結果皆為錯誤。

這是針對受支援純量片段的後置狀態框架條件。先暫時寫入再恢復原值的做法仍可滿足它。它不是寫入足跡（write-footprint）、堆積別名（heap-aliasing）或並行干擾的保證；函式呼叫與記憶體副作用在這些 API 能接受它們之前，各自需要經過檢查的語意。

---

## BisimulationConfig — 共歸納等價性 {#bisimulationconfig-coinductive-equivalence}

**擁有者**：`verum_smt::coinductive::BisimulationChecker`。

**範圍**：Rust 運算式層級的觀察檢查器（observation checker）。僅靠原始碼型別綱要無法建立最大不動點或生產性（productivity）。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `max_depth` | `100` | 遞迴解構子展開的硬性上限。耗盡會回傳 `Unknown`。 |
| `timeout_ms` | `30 000` | 單次查詢的求解器預算。 |
| `generate_counterexamples` | `true` | 當設為 `false` 時，將反例欄位留為 `None` 以節省格式化工作——當你只需要布林答案時十分有用。 |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` 檢查有限觀察，耗盡即為無法判定。`CoinductiveHypothesis` 無法消解未解析的遞迴觀察。`GreatestFixpoint` 需要已解析的模型，在純運算式 API 中會回傳未知結果。`Hybrid` 保留這些限制。 |

### 具型別模型上的共歸納 {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` 針對成對的符號狀態檢查一個候選關係 `R`。左右兩側的狀態表示法可以具有不同的分類（sort）；每個初始狀態與後繼都必須保留其所屬側的分類。每個觀察對都必須具有相符的分類。

該模型提供初始狀態、觀察對與後繼對。`verify(ContextConfig)` 會消解下列義務：

1. 初始對屬於 `R`。
2. `R` 中的每一對對於**每一個**觀察對都具有相等的觀察值。
3. `R` 中每一對的每一個後繼對都屬於 `R`。

後兩項義務合起來即表示 `R ⊆ F(R)`，其中 `F` 將觀察相等性與所有後繼對皆屬於其關係引數的條件結合起來。該引數僅以正向（positively）出現，因此 `F` 具單調性。接著共歸納法便給出初始對屬於 `F` 的最大不動點。運算式可相依於兩個符號狀態：這是對兩者聯合行為的模型，而非假設兩者為獨立實作。

每項義務皆透過詢問其否定式是否可滿足來檢查。唯有 `Unsat` 能消解它。`CandidateRefuted` 會指出失敗的義務，並在可行時附上求解器反例；候選關係失敗並不證明初始狀態不等價。`Unknown` 仍為無法判定，且設定的資源原則適用於每次求解器查詢。

這建立了關於所提供模型的定理。將觀察與後繼連接到實際原始碼執行、證明生產性，以及在 Verum 證明核心中重播證據皆屬獨立的義務。純運算式檢查器不會自動建構該對應關係。

---

## SepLogicConfig — 分離邏輯 {#seplogicconfig-separation-logic}

**擁有者**：`verum_smt::separation_logic::SepLogicEncoder`。

**使用者**：堆積形狀驗證（鏈結串列、樹狀結構、圖形述詞）。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | 單次蘊含判斷（entailment）的求解器預算。 |
| `max_unfolding_depth` | `10` | 遞迴述詞展開（`ListSeg`、`TreePred`）的上限。 |
| `enable_frame_inference` | `true` | 控制 `infer_frame`；當設為 `false` 時回傳具型別的失敗，讓只需蘊含有效性的呼叫端跳過殘餘計算（在大型堆積上可減少約 30% 的編碼器工作量）。 |
| `enable_symbolic_execution` | `true` | 保留欄位——編碼器預設尚未啟用此功能。 |
| `enable_caching` | `true` | 保留欄位——編碼快取基礎設施已存在但尚未讀取使用。 |

---

## UnsatCoreConfig — 最小不可滿足核心擷取 {#unsatcoreconfig-minimal-core-extraction}

**擁有者**：`verum_smt::unsat_core::UnsatCoreExtractor`。

**使用者**：精化型別錯誤回報（哪些子句互相矛盾？）、證明搜尋除錯。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `minimize` | `true` | 迭代尋找*最小*核心。 |
| `quick_extraction` | `false` | 以最小性換取速度——直接回傳求解器找到的第一個不可滿足核心。 |
| `max_iterations` | `100` | 最小化迭代次數的上限。 |
| `timeout_ms` | `Some(10 000)` | 單次擷取的求解器預算——會與設定 `unsat_core: true` 合併至同一組 `Params` 中。 |
| `proof_based` | `false` | 使用求解器的證明 API 而非假設追蹤（assumption-tracking）——較慢但更精確。 |

---

## ParallelConfig — 投資組合與分治求解 {#parallelconfig-portfolio-cube-and-conquer}

**擁有者**：`verum_smt::parallel::ParallelSolver`。

**使用者**：`@verify(thorough)` 與 `@verify(certified)` 模式——多個求解器工作執行緒競速消解同一目標。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `num_workers` | `cpus()` | 工作執行緒數量。 |
| `strategies` | `default_strategies()` | 各工作執行緒的策略清單（邏輯、策略、隨機種子）。 |
| `timeout_ms` | `Some(30 000)` | 全域逾時時間。 |
| `enable_sharing` | `true` | **較寬的總閘門**——必須為 `true` 才能進行*任何*跨工作執行緒的資料交換。 |
| `enable_lemma_exchange` | `true` | 個別功能閘門；僅在 `enable_sharing` 同樣為 `true` 時有效。 |
| `race_mode` | `true` | 最先完成者終止其他工作執行緒。 |
| `lemma_exchange_interval_ms` | `500` | 工作執行緒之間交換已學習子句（learned clauses）的頻率。 |
| `max_lemmas_per_exchange` | `10` | 每輪交換的承載上限。 |
| `enable_cube_and_conquer` | `false` | 搜尋空間分割。 |
| `cubes_per_worker` | `4` | 分割目標數量。 |

**配方 — 決定性驗證（Deterministic verification）**：

```toml
[verify.solver.parallel]
enable_sharing  = false   # no cross-talk
race_mode       = false   # all workers finish; stable result
num_workers     = 1       # single-thread for full reproducibility
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**擁有者**：`verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer`（模理論最佳化子系統）。

**使用者**：模理論最佳化（盡力精化、加權軟約束求解）。

| 欄位 | 預設值 | 效果 |
|-------|---------|--------|
| `incremental` | `true` | 控制 `push` / `pop` 作用域操作。當設為 `false` 時，`push`/`pop` 為無操作（成對出現以保持堆疊平衡）。 |
| `max_solutions` | `Some(100)` | Pareto 前緣列舉的上限。並非無上限——寬度超過 100 的前緣會被截斷。 |
| `timeout_ms` | `Some(30 000)` | 單次查詢的求解器預算。 |
| `enable_cores` | `true` | 擷取不可滿足核心以進行軟約束除錯。 |
| `method` | `Lexicographic` | `Lexicographic`（優先序）/ `Pareto`（前緣）/ `Independent` / `Box`（包圍盒）。 |

---

## CacheConfig — 驗證結果快取 {#cacheconfig-verification-result-cache}

**擁有者**：`verum_smt::verification_cache::VerificationCache`。

**使用者**：跨建置的 SMT 結果重用（`.verum/verify-cache`）。

| 欄位 | 預設值 | 效果 |
|-------|--------:|--------|
| `max_size` | `2 000` | 項目數量上限。 |
| `max_size_bytes` | `524_288_000`（`500 MB`） | 記憶體上限（`u64` 位元組）。 |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }`（`30 days`） | 結果過期時間（`std::time::Duration` TOML 資料表）。 |
| `statistics_driven` | `true` | 當設為 `false` 時快取所有項目。當設為 `true` 時依據求解器統計資料決定是否寫入快取。 |
| `min_decisions_to_cache` | `1 000` | SMT 決策數 ≥ 此值 → 快取。 |
| `min_conflicts_to_cache` | `100` | 衝突數 ≥ 此值 → 快取。 |
| `min_solve_time_ms` | `100` | 耗時 ≥ 此值 → 快取。 |
| `distributed_cache` | `None` | 選擇性啟用的 `DistributedCacheConfig` 資料表（`{ s3_url, cache_dir, trust, verify_signatures }`）；若要使用單純的 URL 字串，請改用頂層的 `[verify].distributed_cache`。 |

統計資料驅動的快取僅對經由 `VerificationCache::insert_with_stats` 路由的呼叫端觸發。預設的 `get_or_verify` 路徑使用無條件的 `insert`，因此上述統計門檻僅在呼叫端明確提供統計資料時才適用。

---

## 參數作用域規範 {#parameter-scope-discipline}

SMT 層具有三個截然不同且**不可互換**的參數作用域——即使是相同的參數鍵亦然：

| 作用域 | 機制 | 持久性 |
|-------|-----------|-------------|
| Global（全域） | 處理程序全域執行期參數 | 跨整個處理程序；最後一次呼叫勝出。 |
| Context（上下文） | 驗證上下文建構選項 | 於初始化新上下文時套用。 |
| Query（查詢） | 單次查詢求解器參數 | 作用域限定於單一檢查呼叫。 |

各項驗證控制項經驗證的作用域配置如下：

| 控制項 | Global | Context | Query |
|---------|:------:|:-------:|:-----:|
| 記憶體上限（`memory_limit_mb`） | 支援 | 忽略 | 錯誤路由查詢 |
| 可重現性隨機種子 | 支援 | 部分支援 | 支援 |
| 自動策略選擇（`auto_tactics`） | 支援 | 支援 | 不支援 |
| 證明產生（`enable_proofs`） | 支援 | 支援 | 不支援 |
| 逾時時間（`timeout_ms`） | 部分支援 | 支援 | 支援 |
| 不可滿足核心擷取（`enable_unsat_cores`） | 不支援 | 支援 | 支援——必須與逾時時間合併於同一組參數批次中 |
| 量詞策略 | n/a | n/a | 支援（單次查詢選項） |

:::warning{title="不要相信直覺"}
看似可在任何作用域設定的參數，往往並非如此。配接器的靜默忽略行為會導致錯誤的設定產生「設定似乎有作用」的失敗模式，直到承受壓力測試時才會顯現（`memory_max_size` 就是典型例子：將其設在 `Config` 上可讓建置成功，但配接器會忽略該限制；將其設在 `Solver` 上則會導致配接器將簡單查詢錯誤路由）。

如果你正在為驗證器新增參數，請在提交前於每個作用域進行**實證驗證**。驗證器的一致性測試套件中針對每個以此方式接線的參數皆包含迴歸測試。
:::

### 求解器參數呼叫具有覆寫破壞性 {#solver-parameter-calls-are-destructive}

配接器邊界處有個微妙的陷阱：將一組參數套用至運作中的求解器實例會*覆蓋取代*其目前的參數狀態。驗證器會將單次查詢的所有單一求解器可調參數摺疊（fold）為單一批次套用，因此相鄰的兩次呼叫不會意外抹除彼此的設定。一致性測試套件中有一個迴歸測試專門鎖定此摺疊行為。

---

## 常見工作流程 {#common-workflows}

### 延遲敏感（IDE / 即時輸入） {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # cheaper

[verify.solver.cache]
max_size          = 100_000  # bigger reuse window
ttl               = { secs = 604_800, nanos = 0 }  # 7 days (std::time::Duration table; or set [verify].cache_ttl = "7d")
```

### CI / 正式環境建置 {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # remove heuristic non-determinism
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinism
race_mode         = false
num_workers       = 1
```

### 深度證明除錯 {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # slow but precise
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # no scope reuse — clean state per query
```

### 極度保守（發行版 / 認證產物） {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## 遙測與檢視 {#telemetry-inspection}

使用 `verum build --smt-stats` 進行建置或執行 `verum verify` 後，可檢視每項設定實際達成的效果：

```bash
verum smt-stats              # human-readable
verum smt-stats --json       # machine-readable
verum smt-stats --reset
```

輸出內容包含總目標數、平均與總求解時間、判定結果、策略分派計數、交叉驗證健康狀態，以及各理論的目標數、已求解百分比與平均毫秒數。在提交清單檔變更前，可用它來驗證調校更改是否產生了預期效果。

---

## 延伸閱讀 {#see-also}

- **[架構 → SMT 整合](/zh-tw/docs/architecture/smt-integration)** — 設定如何從工作階段流向求解器。
- **[參考 → verum.toml](/zh-tw/docs/reference/verum-toml)** — 完整的 `[verify]` 綱要。
- **[驗證 → SMT 路由](./smt-routing.md)** — 各理論後端選擇邏輯。
- **[驗證 → 效能](./performance.md)** — 跨策略的成本／完備性權衡。
- **[驗證 → CLI 工作流程](./cli-workflow.md)** — 單次呼叫覆寫與預算管理。
