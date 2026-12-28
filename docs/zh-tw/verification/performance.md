---
sidebar_position: 12
title: "效能調校"
description: "Verum 文件：效能調校。"
locale: "zh-tw"
canonicalId: "verification/performance"
canonicalSha256: "09508d6e998ca0de"
slug: "/zh-tw/docs/verification/performance"
---

# 驗證效能 {#verification-performance}

> 驗證時間是與編譯時間或執行時間截然不同的資源。本頁是針對「我的證明很慢」的疑難排解指南——涵蓋理論分類成本、反射展開成本、量詞實例化觸發器、快取原則，以及具體的補救模式。

如果你的 `verum verify` 執行能在幾秒內完成，暫時還不需要這份指南。如果它需要數分鐘、數小時，甚至無法完成——請從這裡開始。

:::note{title="本頁使用的 CLI 旗標"}
本頁提到的每個旗標——`--profile`、`--profile-obligation`、`--show-cost`、`--dump-smt`、`--solver-protocol`、`--check-smt-formula`、`verum smt-stats`——皆屬於正式發布的 CLI 介面。
:::

---

## 快速開始 {#quick-start}

將關鍵驗證檢查拆分為小型的線性輔助函式，讓求解器能快速證明不變量，避免非線性膨脹：

```verum
/// Splitting a complex check into a small linear helper keeps SMT verification fast and predictable.
fn remaining_capacity(used: Int, limit: Int) -> Int
    requires used >= 0 && limit >= used && limit <= 1_000_000
    ensures result >= 0 && result + used == limit
{
    limit - used
}

fn main() {
    let rem = remaining_capacity(320, 1024);
    assert_eq(rem, 704);
    print(f"verification-perf remaining capacity = {rem}");
}
```

## 1. 驗證時間都花在哪裡 {#1-where-verification-time-goes}

每項驗證義務都會經過五個階段：

1. **發出（Emission）** — 在 `verum_types` 中建構 IR 層級的義務。成本極低，為 O(函式主體大小)。
2. **轉譯（Translation）** — 透過 `verum_smt::translate` 將 IR 轉為 SMT-LIB。與命題大小呈線性關係，外加每個被命題觸及的反射函式對應一條定義公理。
3. **路由（Routing）** — 能力分類。成本極低，對轉譯後公式的理論組合為 O(1)。
4. **求解（Solving）** — 對多數義務而言是主要成本所在。隨公式大小呈非線性成長；最壞情況下為指數級。
5. **交叉驗證與核心檢查（Cross-validation and kernel checks）** — 在 `Certified` 策略下，執行正交驗證技術會增加求解器的實際執行時間；在 `verum_kernel` 中檢查封閉的原生證明項（`.vproof` / `verum-native/1`）則與項大小呈線性關係（請注意 `replay_smt_cert` 會驗證封套欄位並回傳 `Err(KernelError.UnsupportedSmtCertificate)`，而非重播不透明的求解器軌跡）。

使用 `verum verify FILE --profile-obligation` 可列出最多十項最慢的義務，並可使用 `verum smt-stats` / `verum smt-stats --json` 查看彙總路由與逐理論統計。

```bash
verum verify src/main.vr --profile-obligation
verum smt-stats --json
```

---

## 2. 理論分類成本概況 {#2-theory-taxonomy-cost-profile}

在 `--solver auto` 下，路由器會為每個理論類別挑選成本最低的後端。以下為跨理論類別的每項義務典型求解器預算：

| 理論類別                   | 每項義務的典型耗時           | 後端                | 升級成本                             |
|----------------------------|------------------------------|---------------------|--------------------------------------|
| Bool / LIA                 | 1–10 ms                      | 主要配接器          | 罕見；若發生，請改用反射。           |
| LRA（線性實數）            | 5–30 ms                      | 主要配接器          | 非線性升級躍升。                     |
| 位元向量（< 64 位元）      | 5–20 ms                      | 主要配接器          | 256 位元以上寬度會急劇膨脹。         |
| 陣列 + LIA                 | 10–50 ms                     | 主要配接器          | 外延性（Extensionality）約 200 ms。  |
| 字串（基礎）               | 20–200 ms                    | 支援字串的配接器    | 帶量詞的字串可能達數秒。             |
| 非線性算術                 | 50–5,000 ms                  | 支援 NLA 的配接器   | 高度取決於次方數。                   |
| FMF 量詞                   | 100–10,000 ms                | 支援 FMF 的配接器   | 限制領域範圍或改用純粹輔助函式；通常可縮短 10 倍。 |
| 混合理論 + 量詞            | 500+ ms                      | Portfolio           | 來自反射提示的收益最大。             |

如果你的義務落在前兩列，它本身就已經很快了。若落在最後兩列，則適用第 5 節的補救模式。

---

## 3. 反射的成本 {#3-what-reflection-costs}

反射是自動進行的：只要是純粹、單一運算式、有參數且函式主體位於可轉譯片段內的函式，就會成為一條 `declare-fun` 外加一條全稱量化的定義公理。這裡沒有展開次數旋鈕可調，因為它不會進行遞迴編碼——呼叫自身的函式單純不會被反射。

每個反射函式的成本如下：

- **一條定義。** 一條求解器按需實例化的量化等式。單獨來看成本微不足道。
- **其相關宣告。** 函式主體所使用的不透明參數分類（sort）以及欄位或方法投影會新增 `declare-sort` / `declare-fun` 行，並在整個模組內進行去重。
- **其呼叫端。** 複合述詞是一次呼叫，而非複製貼上：`a() && b()` 的成本是那兩條定義外加另外一條，而非把兩者主體內聯進去。

真正造成高昂成本的是目標端——述詞主體中的量詞，以及量詞底下的非線性算術。

**修正模式**：

1. 讓葉節點保持精簡且不帶量詞。欄位投影或比較幾乎沒有成本；主體中的 `forall` 則不然。
2. 當述詞必須具備遞迴性時，請保留其為未反射狀態，並將其所保證的性質明確寫成 `requires` / `ensures`。這樣該義務會變得顯性可見，而非靜默地處於無約束狀態。
3. 若某個目標始終無法收斂完成，請在調校任何參數前先加上 `VERUM_TRACE_PROOFS=1` 執行——因述詞從未被反射而導致的未證明目標，外觀上與困難義務造成的未證明目標完全相同，但兩者的處方恰好相反。

關於語言片段、分類（sort）以及發出的 SMT-LIB，請參閱[精化反射](./refinement-reflection.md)。

---

## 4. 量詞觸發器成本 {#4-quantifier-trigger-costs}

全稱量詞（`forall x. P(x)`）是導致求解器失控的最大單一來源。SMT 求解器透過**實例化（instantiation）**來處理它們：每當求解器找到符合某個觸發器模式的項（term）時，就會在該項上實例化量詞。

Verum 的轉譯器（`verum_smt::translate` 中的內部 `PatternExtractor`，對外輸出公開的 `TriggerDiagnostic` 記錄）會自動從量詞主體中擷取觸發器 —— 表面語法中並沒有手動的觸發器屬性。當量詞主體僅包含直譯運算子或巢狀無界繫結子時，自動觸發器擷取可能會無法找到良好的模式，或是過度實例化進而引發證明搜尋爆炸。

**診斷方式**：執行 `verum smt-stats`（或檢視 `verum smt-stats --json` 中的 `per_theory`）以檢查逐理論的目標計數與平均求解時間。

**修正模式**：

```verum
// 儘可能優先使用有界領域而非無界量詞：
ensures forall i in 0..xs.len(). xs[i] >= 0

// 將直譯算術運算式包裹在純粹的反射輔助函式中，使自動模式擷取
// 能取得一個未直譯函式標頭來進行實例化：
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)

// 避免巢狀無界量詞（`forall x: Int. forall y: Int. ...`）；
// 請改為拆解成引理或顯式歸納法。
```

### 4.1 觸發器診斷訊息（W502 / W503 / W504） {#4-1-trigger-diagnostics-w502-w503-w504}

Verum 會對每一個擷取出的量詞觸發器（`verum_smt::translate::TriggerDiagnostic`）進行結構驗證。觸發器會針對三種形狀層級的缺陷進行檢查——這與 SMT-LIB / Simplify 文獻中標記為「觸發器將靜默失效」的項目清單一致：

| 代碼  | 缺陷                                          | 修正方式                                                 |
|-------|-----------------------------------------------|----------------------------------------------------------|
| W502  | 未參考任何繫結變數                            | 觸發器未提及任何量詞變數——它永遠不會觸發。請重構量詞主體，使其子項參考到繫結變數。 |
| W503  | 缺少繫結變數                                  | 涵蓋不完整——部分繫結變數未被擷取出的模式所涵蓋。請引入一個涵蓋所有繫結變數的輔助述詞，或拆分該量詞。 |
| W504  | 直譯運算子作為標頭（Interpreted head）        | 觸發器的最外層標頭為 `+` / `<=` / `=` / 布林組合子。SMT 求解器絕不會在直譯運算子標頭上進行實例化——請將運算元包裹在純粹的反射輔助函式中，或為領域加上界限。 |

此驗證會無條件地對每個擷取出的觸發器執行——發射數千個觸發器的專案都能立即看到任何結構性缺陷。帶有 W 代碼的診斷訊息具備 `tag()` + `summary()`，可供 CLI / LSP 轉譯器使用。

`W504` 反模式範例：

```verum
// 直譯運算子標頭 `+`：對 `x + y` 進行自動模式擷取會觸發 W504，
// 因為 `+` 屬於直譯運算子。
ensures forall x: Int, y: Int. x + y == y + x
```

改寫方式：

```verum
// 使用輔助的純粹反射函式，使擷取出的模式具備未直譯函式標頭（`sum(x, y)`）。
public pure fn sum(x: Int, y: Int) -> Int { x + y }

ensures forall x: Int, y: Int. sum(x, y) == sum(y, x)
```

---

## 5. 具體補救方案 {#5-concrete-remediation-recipes}

### 5.1 「求解器傳回 `unknown`」 {#5-1-solver-returned-unknown}

請從這裡開始：

```bash
verum verify --solver portfolio --timeout 300 <target>
```

若結果仍為 unknown，請嘗試以下其中一項：

1. 限制量詞領域範圍（`forall i in 0..n`），或將直譯運算子標頭包裹在純粹的反射輔助函式中，使自動觸發器擷取能產生乾淨的模式。
2. 為遞迴述詞提供非遞迴的等價形式，或保留其為未反射狀態並將其保證明確寫為 `requires` / `ensures`。
3. 在結構化證明區塊中透過 `have` 步驟將義務拆分為子目標。
4. 若該證明確實成立但單一求解器在啟發式搜尋上失敗，請升級使用 `--mode thorough`（或 `@verify(thorough)`）進行附帶較長逾時時間的投資組合競速。

### 5.2 「我的證明在 CI 中執行很慢」 {#5-2-my-proof-is-slow-in-ci}

請在兩端環境檢查 `verum version --verbose` 與 `verum smt-info`。「本機很快、CI 很慢」最常見的原因是工具鏈版本飄移或驗證預算設定不一致。請在 CI 中釘選確切的 `verum` 工具鏈發布版本，並在 `Verum.toml` 中明確宣告 `[verify.profiles.ci]` 預算：

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000
total_budget      = "120s"
```

### 5.3 「述詞看起來毫無意義」 {#5-3-the-predicate-seems-to-mean-nothing}

建立在從未被反射之述詞上的目標並不是「困難」——而是「無約束」，且它的失敗表現與真正未解決的開放義務一模一樣。請先以 `VERUM_TRACE_PROOFS=1` 執行並檢查反射警告：遭略過的項目會列出導致其失敗的葉節點名稱。針對無約束目標去調校求解器，只是把時間花在錯誤的層級上。

### 5.4 「投資組合求解器（Portfolio）結果不一致」 {#5-4-portfolio-disagreement}

`Certified` 策略要求兩個後端達成一致。若兩者結果不一致：

```bash
verum verify --mode proof <target> --compare-modes
```

此指令會記錄不一致情形而不讓建置失敗，方便你檢查究竟是求解器有臭蟲還是編碼具有歧義。常見原因包括：各配接器對非線性算術的處理方式不同，或是某個未反射的使用者定義函式之符號被各求解器各自以未直譯方式處理。

### 5.5 「單一義務逾時」 {#5-5-timeout-per-obligation}

透過 `--timeout` 增加逾時時間。但首先請驗證該義務確實可證：

```bash
verum verify --solver portfolio --timeout 600
```

若兩個後端在 600 秒內都無法將其關閉，該義務很可能會超出可判定 SMT 的範圍——你需要提供結構（例如 `proof by induction(…)` 區塊）或框架公理。

### 5.6 「我只改了一行，結果現在有 100 項義務失敗」 {#5-6-i-changed-one-line-and-now-100-obligations-fail}

你的變更使某個共用的引理或不變量失效了。請使用：

```bash
verum verify --diff HEAD~1
```

以顯示相較於前一次提交有哪些義務發生退化。單一職責原則表示你只新增了一項不變量變更；該輸出會告訴你究竟是哪 99 項義務相依於你修改的那一項。

### 5.7 「證明在本機可通過，但在標準程式庫升級後失敗」 {#5-7-proof-works-locally-but-fails-after-a-stdlib-upgrade}

由標準程式庫自動註冊的精化公理會在不同發布版本之間有所變動。請釘選標準程式庫版本，並遵循每個版本的遷移指南。

---

## 6. 快取機制 {#6-caching}

Verum 會在多個層級快取驗證結果：

1. **工作階段內快取（Intra-session）**：每次 `verum verify` 執行都會記住 SMT-LIB 雜湊值符合先前查詢的義務解答。
2. **跨工作階段快取（Cross-session）**：在 `verum.toml` 中透過 `[verify]`（`cache_dir`、`cache_max_size`、`cache_ttl`、`distributed_cache`）與 `[verify.solver.cache]`（`max_size`、`max_size_bytes`、`ttl`、`statistics_driven`）組態快取儲存與驅逐原則，並在執行 `verum verify` 時傳入 `--cache`（或在專案模式下針對逐定理閉包雜湊快取傳入 `--closure-cache` / `--closure-cache-root PATH`）。所有快取旋鈕請參閱[求解器調校](./solver-tuning.md)。

若快取重用率低於預期：

- 請檢查 `obligation_hash` 是否穩定——它們取決於 SMT-LIB 正規化。不穩定的識別字（例如使用者程式碼中每次重新產生的 `Skolem_<n>` 常數）會破壞快取。
- 請確認該次呼叫已啟用 `--cache` 或 `--closure-cache`，且 `[verify.solver.static] enable_caching` 未設為 `false`。

### 6.1 快取失效條件 {#6-1-cache-invalidation}

快取項目會在以下情況失效：

- SMT 後端版本變更。
- 公式的義務雜湊不符。
- 核心版本升級（結構描述變更）。
- 手動移除 `.verum/verify-cache` 或執行 `verum clean --all`（請注意 `verum smt-stats --reset` 僅會清除 `smt-stats.json` 路由遙測資料，而不會清除快取的 SMT 判定結果）。

---

## 7. 分析單一義務的效能 {#7-profiling-a-single-obligation}

### 7.1 `--profile-obligation` {#7-1-profile-obligation}

```bash
verum verify src/main.vr --profile-obligation --export report.json
```

如果個別檢查都很快，但整體指令執行緩慢，請比較 `timings.analysis_secs`（載入與型別檢查）、`timings.preparation_secs`（證明準備）與 `timings.verification_secs`（檢查）。這三者加起來就是 `total_time_secs`。

驗證階段包含針對合約（`contract_solver_secs`）與函式主體（`body_solver_secs`）的直接求解器呼叫。這兩個欄位都位於 `timings` 下方。若將它們加進總時間中會導致該段時間被重複計算兩次。

終端機最多會顯示十列。`timings.obligations` 則包含所有記錄到的嘗試，包括失敗項目。每個 `name` 會識別單一檢查，例如 `sort.ensures[0]` 或 `sort.body obligations`，而 `secs` 則提供其耗時。若未記錄任何個別檢查，終端機會退回顯示函式總計時間。

### 7.2 SMT 除錯側通道 {#7-2-smt-debugging-side-channels}

有三個環境變數開關可控制診斷輸出（由 CLI 旗標匯出或由使用者自行設定）：

| 環境變數               | CLI 旗標                | 效果                                                    |
|------------------------|-------------------------|---------------------------------------------------------|
| `VERUM_DUMP_SMT_DIR`   | `--dump-smt DIR`        | 將每個求解器查詢寫入為 `DIR/<prefix>-<NNNNN>.smt2`。    |
| `VERUM_SOLVER_PROTOCOL` | `--solver-protocol`    | 將 `[→]` 傳送與 `[←]` 接收行串流輸出至 stderr。         |
| `VERUM_LSP_MODE`       | `--lsp-mode`            | 將驗證診斷訊息以換行分隔的 JSON 格式輸出至 stdout。     |

這三者皆採**按需付費（pay-for-only-what-you-use）**設計：驗證引擎會在檢查環境變數時直接短路略過診斷呼叫，因此預設的 CI 設定（未設定任何環境變數）不會產生任何可觀測的額外開銷。所有內部引擎都透過相同的 `solver_diagnostics` 輔助函式運作——單一 IDE 配接器即可一致地消費診斷輸出，無需針對特定案例編寫例外處理。

### 7.3 可往復重播的傾印檔案 {#7-3-round-trippable-dumps}

`--dump-smt` 的輸出可直接重播：

```bash
verum verify --dump-smt /tmp/queries src/main.vr
# … queries dumped as /tmp/queries/<prefix>-<NNNNN>.smt2
#   (prefixes: z3-query, cvc5-query, ast-goal, smtlib-check, source-words) …

verum verify --check-smt-formula /tmp/queries/z3-query-00042.smt2
# sat
```

當某個特定義務執行緩慢，而你希望在不每次重跑完整 Verum 管線的情況下反覆測試求解器旗標時，請使用此循環流程。

---

## 8. 何時「慢」才是正確答案 {#8-when-slow-is-the-right-answer}

有些義務確實本質上就非常昂貴。範例包括：

- **跨層級證明**（物理層級的定理呼叫來自不同層級的範疇論公理）在 `Certified` 策略下可能需要執行 10 秒至 60 秒。這是交叉驗證的成本。
- 並行資料結構中的**大狀態不變量**——其理論組合本身即非平凡問題。
- **深度 5 層以上的精化鏈**——遞移展開後的述詞會變得相當龐大。

對應的逃生閥是**策略降級（strategy demotion）**：在 CI 中以 `Formal` 策略執行該義務（快速建置），並僅在發布分支上以 `Certified` 策略執行。請在 `verum.toml` 中於 `[verify.profiles.<name>]` 底下組態具名設定檔（透過 `verum verify --verify-profile <name>` 選取；請注意逐模組的 `[verify.modules."..."]` 表格目前僅作為前瞻性清單項目剖析，尚未接線至驗證分派中）：

```toml
[verify.profiles.ci]
default_strategy  = "formal"
solver_timeout_ms = 10_000

[verify.profiles.release]
default_strategy  = "certified"
solver_timeout_ms = 600_000
```

---

## 9. 實戰範例：最佳化緩慢的證明 {#9-worked-example-optimising-a-slow-proof}

假設 `verum verify src/sort.vr --profile-obligation` 回報：

```text
Slowest obligation: sort_preserves_length (8,421 ms)
```

**步驟 1** — 傾印該義務：

```bash
verum verify src/sort.vr --dump-smt target/dump --function sort_preserves_length
```

**步驟 2** — 檢視 `target/dump/` 底下的傾印 `.smt2` 檔案。請留意以下項目：

- 無界（unbounded）的量詞深度。
- 反射後的定義——每個目標觸及的述詞都會對應一條 `(declare-fun …)` 外加其 `(assert (forall …))`。
- 缺少結構化拆解或存在直譯運算子量詞標頭（`W504`）。

**步驟 3** — 將外層的無界量詞替換為針對 `xs` 的顯式參數化歸納法：

```verum
theorem sort_preserves_length(xs: List<Int>):
    length(sort(xs)) == length(xs)
{
    proof by induction xs
}
```

**步驟 4** — 重新驗證單一函式：

```bash
verum verify src/sort.vr --function sort_preserves_length --profile-obligation
```

檢視更新後的計時列，確認該義務現在已在預算內解除。

---

## 10. 延伸閱讀 {#10-see-also}

- [SMT 路由](./smt-routing.md) — 如何挑選後端以及背後的理由。
- [精化反射](./refinement-reflection.md) — 哪些函式會被反射、反射成什麼形式，以及語言片段的邊界何在。
- [CLI 工作流程](./cli-workflow.md) 第 6–7 節 — `smt-stats` / `smt-info` 指令。
- [反例](./counterexamples.md) — 當證明*失敗*而非變慢時如何處理。
