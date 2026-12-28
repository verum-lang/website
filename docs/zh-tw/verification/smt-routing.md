---
sidebar_position: 3
title: "SMT 路由"
description: "Verum 文件：SMT 路由。"
locale: "zh-tw"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/zh-tw/docs/verification/smt-routing"
---

# SMT 路由 {#smt-routing}

Verum 的驗證層會透過**能力路由器（capability router）**分派每一項驗證義務，依據理論對其分類並挑選合適的後端。本頁說明此路由策略。

:::note{title="實作細節與語言契約的區別"}
語言本身**不對特定驗證後端做出承諾**。目前發行版本在路由器背後捆綁了多個 SMT 後端，因為該組合能涵蓋 Verum 驗證層所需的理論。下文任何提及特定後端設定檔（profile）之處，請將其視為對當前實作的說明——真正具備契約效力的是路由器本身的契約。未來修訂版可能會將底層求解器完全替換為 Verum 原生驗證器；高於本頁層級的契約不會因此改變。
:::

## 快速開始 {#quick-start}

在 `@verify(formal)` 下證明一個防止溢位的中點計算函式（`bounded_mid`），其線性整數算術會自動路由至 SMT 後端：

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## 為何需要多個後端 {#why-more-than-one-backend}

沒有單一決策程序能在每一種理論上都表現最佳。根據經驗，各種理論會聚類成不同的能力設定檔，而路由器在分派前會先將驗證義務歸類至其中之一：

| 理論                                      | 能力設定檔 |
|-------------------------------------------|--------------------|
| 線性整數算術（LIA）                       | `arith-core` |
| 位元向量（Bitvectors）                    | `bv` |
| 陣列                                      | `array` |
| 量詞（通用、MBQI 風格）                   | `quantifier-mbqi` |
| 字串                                      | `strings` |
| 非線性實數算術                            | `nlra` |
| 有限模型搜尋                              | `fmf` |
| 合成（SyGuS）                             | `synthesis` |
| 溯因推理（Abductive reasoning）           | `abduction` |
| 最佳化（MaxSMT）                          | `optimisation` |
| 插值（Interpolation）                     | `interpolation` |

Verum 的**能力路由器**會依據每項驗證義務所使用的理論進行分類，並分派給設定檔涵蓋該組理論的後端。

## 如何請求路由 {#how-you-request-routing}

你無須直接挑選後端。能力路由器會根據驗證義務的理論組合來選擇後端；你只需選擇*策略*（要投入多少運算資源）。會觸及 SMT 層的策略如下：

### `@verify(formal)` —— 透過路由器指派單一後端（預設） {#verify-formal-single-backend-via-the-router-default}

路由器會檢視每一項驗證義務。混合經典理論（LIA＋位元向量＋陣列）的義務會走 `arith-core` 路徑；涉及字串、非線性算術或有限模型搜尋的義務則會走 `strings`/`nlra`/`fmf` 路徑。混合型義務則交由涵蓋所有涉及理論的設定檔處理。

### `@verify(fast)` —— 單一後端、嚴格逾時 {#verify-fast-single-backend-tight-timeout}

採用相同的路由決策，但後端只獲得基準逾時時間的 30%，且會略過高成本技術（組合投資、證明萃取）。無法快速解決的驗證義務會回傳 `unknown`，並退回執行期檢查。

### `@verify(thorough)` / `@verify(reliable)` —— 組合投資（Portfolio） {#verify-thorough-verify-reliable-portfolio}

每一項驗證義務會同時並行分派給**多個後端**加上基於策略的證明搜尋。最先得出 `unsat` 者勝出：

- 皆為 `unsat`：接受。
- 皆為 `sat` 且反例相符：拒絕並回報反例。
- 一方為 `unsat`、另一方為 `sat`：**後端不一致（backend disagreement）**——該目標會被標記並要求人工檢視（極為罕見）。
- 逾時：依據 `[verify]` 原則處理。

逾時倍率：基準的 2×。建議用於安全關鍵（safety-critical）程式碼。

### `@verify(certified)` —— 組合投資加上正交交叉驗證 {#verify-certified-portfolio-plus-orthogonal-cross-validation}

執行 `thorough`，並額外使用正交技術重新檢查所產生的義務（`solve_cross_validate`）。若出現不一致將直接造成編譯錯誤。封閉的原生證明項透過 `verum check-proof`（`.vproof` / `verum-native/1`）進行檢查。請注意，`verum export` 支援 `typed-ir` 與 `owl2-fs`，並會在寫入任何輸出前以結束碼 `106` 拒絕外部證明輔助工具格式（Lean、Coq、Agda、Dedukti、Metamath）——請參閱[證明匯出](./proof-export.md)。逾時倍率：3×。

### `@verify(synthesize)` —— 合成 {#verify-synthesize-synthesis}

將驗證義務視為*合成問題*——給定規格後，驗證器應產生滿足該規格的項，而非檢查既有的項。路由器會分派至能力設定檔涵蓋合成表層的後端。該驗證義務必須帶有明確的 `SyGuSProblem` 合成目標規格；未指定目標函式簽章的合成請求會被明確的錯誤訊息拒絕，而不會靜默地改走可滿足性檢查。用於不變量生成、填補空缺（hole filling）與策略搜尋。
逾時倍率：5×。

## 分類 {#classification}

能力路由器透過走訪 AST 來為每項驗證義務分類：

1. 走訪該驗證義務的 AST。
2. 為每個節點標記其所屬理論：
   - 算術（LIA / NIA）
   - 位元向量
   - 陣列
   - 字串
   - 序列
   - 資料型別
   - 量詞
3. 計算理論的聯集。
4. 在能力表中查詢 `(theory-set, preference) → backend profile`。

使用 `verum smt-stats`（或 `verum smt-stats --json`）檢視彙總路由決策與逐理論統計資訊：

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## 回退機制 {#fallback}

Verum 並非將次要後端視為「退而求其次的選擇」，而是視為**互補決策程序組合（complementary decision-procedure portfolio）**。不同後端各有互補的強項：當某個後端對一項驗證義務回傳 `unknown` 時，另一個後端往往就能將其判定，反之亦然。回退機制是自動且透明的——使用者絕無須手動選擇後端。

### 兩層路由架構 {#two-levels-of-routing}

**第 1 層 —— 頂層能力路由器。** 檢視驗證義務的理論組合，並預先挑選*首選的*後端設定檔。這正是 `@verify(formal)` 所採用的方式：依理論分類（見上表）為每項義務指派單一後端。

**第 2 層 —— 證明路徑解除回退。** 在定理證明管線（`proof by auto`、`proof by smt`、策略層級 SMT 分派）內部觸發。管線會先將目標提交給主要後端；當回傳 `Unknown` 時，回退機制會將*同一項驗證義務*重新提交給採用不同決策程序的互補後端。可能結果如下：

- 任一後端回傳 `Unsat` → 目標成立；證明紀錄會記錄是由哪個後端設定檔判定的。
- `Sat` → 取得反例並拒絕。
- 全部回傳 `Unknown` → `SmtTimeout`，繼續傳遞給下一個策略或回報為未得證。

遙測與封套中繼資料會保留判定後端標籤，使稽核人員得知是由哪種決策程序解除了該項義務。

### 回退觸發條件 {#fallback-triggers}

```
primary Unknown    →  complementary backend (same obligation, new context)
complementary Tmo  →  primary (symmetric — less common in practice)
```

可透過 `verum.toml` 進行組態（`[verify.modules."..."]` 在資訊清單結構描述中解析為前瞻性的各模組覆寫鍵）：

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## 快取 {#caching}

每項驗證義務都有一個 SMT-LIB 指紋（fingerprint）。證明結果（忽略來源出處）會在多次建置之間快取。該快取具有以下特性：

- 屬於逐專案（per-project）範圍（`.verum/verify-cache`，可透過 `[verify].cache_dir` 組態）；
- 若驗證義務的 SMT-LIB 內容完全相同，即使升級後端仍可繼續沿用；
- 當後端版本發生可能改變語意（修補後的理論、新的決策程序）的變更時，快取會失效。

檢視路由統計資訊或清除已快取的判定結果：

```bash
$ verum smt-stats              # 印出彙總路由統計資訊
$ verum smt-stats --reset      # 清除 .verum/state/smt-stats.json 遙測資料
$ rm -rf .verum/verify-cache   # 清除已快取的 SMT 判定結果以強制重新驗證
```

## 遙測 {#telemetry}

可使用 `verum build --smt-stats` 或在 `verum.toml` 中設定 `[verify].enable_telemetry = true` / `[verify].persist_stats = true` 來啟用持久化路由統計資訊。彙總計數與耗時會寫入 `.verum/state/smt-stats.json`（或 `$VERUM_STATE_DIR/smt-stats.json`），並透過 `verum smt-stats [--json] [--reset]` 進行檢視。

## 撰寫對求解器友善的驗證義務 {#writing-solver-friendly-obligations}

- **盡可能避免無界量詞。** `forall i: Int. P(i)` 是最後手段；通常 `forall i in 0..n. P(i)` 就已足夠。
- **將非線性運算局部化。** `a * b * c` 問題不大；`(a * b * c) / (d * e * f)` 則容易拖慢求解速度。
- **優先使用具名述詞**（透過反射）而非內聯展開（inlined）的公式——驗證器藉此能夠重複利用證明片段。

## 限制 {#limitations}

- 後端升級都會針對完整的 VCS 一致性套件進行測試，但跨版本的後端行為不保證位元級可重現性（bit-reproducible）。
- 路由器是針對基準測試集調校的；非常規的工作負載可能會遇到次佳的路由決策。請升級策略等級（`@verify(thorough)`），而非強行指定後端——只要給予足夠時間，路由器總能做出正確選擇。

## 路由器、核心與可信計算基（TCB） {#the-router-the-kernel-and-the-tcb}

能力路由器挑選要分派給*哪一個*後端；它並不將求解器結果納入最小證明核心之中。`SmtCertificate` 封套攜帶不透明的求解器追蹤位元組、後端標籤、規則標籤與義務雜湊。在 `verum_kernel` 內部，`replay_smt_cert` 會驗證這些封套欄位（結構描述版本、已知後端、非空追蹤、規則標籤與義務雜湊），接著無條件回傳 `Err(KernelError.UnsupportedSmtCertificate)` —— SMT 求解器追蹤並**不會**由證明核心獨立重建或信任。

因此，透過 SMT 解除的義務仍須信任被路由的求解器後端與 `verum_smt::translate` 轉譯層（`@verify(reliable)` / `@verify(certified)` 底下的交叉驗證是藉由要求獨立一致來降低單一求解器缺陷的風險，而非在核心內重播求解器步驟）。獨立核心准入適用於由 `verum check-proof` 與 `verum_proof` 檢查的封閉原生證明項（`.vproof` / `verum-native/1`）。完整的信任邊界核算請參閱**[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)**。

## `SolverChoice` 決策介面 {#the-solverchoice-decision-surface}

在內部，`verum_smt::capability_router::SolverChoice` 會將每一項分派結果分類為四種路由類別：

| 類別 | 路由器挑選它的時機 |
|---|---|
| 單一主要後端（`confidence`、`reason`） | 驗證義務符合主要後端即可高效處理的設定檔（LIA、位元向量、陣列、MaxSMT、插值）。 |
| 單一互補後端（`confidence`、`reason`） | 偏好使用互補後端的字串、序列、有限模型搜尋、合成、溯因推理，或含括量詞的非線性算術。 |
| `Portfolio { timeout_ms, tie_breaker }` | 兩個後端並行執行並由最先得出確定答案者勝出；`tie_breaker`（`TieBreaker`）用於排序同時回傳的結果。 |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` 與 `@verify(certified)` —— 兩個後端必須依據 `CrossValidationStrictness`（`ResultOnly`、`WithModel` 或 `WithProof`）獨立達成一致。 |

`confidence`（`[0.0, 1.0]`）與 `reason` 欄位記錄於內部 `SolverChoice` 結構中，用於路由診斷與日誌記錄。在 CLI 上，可使用 `verum smt-stats` 與 `verum smt-stats --json` 檢視彙總路由計數（單引擎、並行組合、交叉驗證）與逐理論統計資訊（並以 `verum smt-stats --reset` 清除）。

## 通用後端池之外的專用後端 {#specialised-backends-beyond-the-general-purpose-pool}

另外還註冊了三個專用後端：

| 後端 | 用途 |
|---------|---------|
| `dependent_backend` | 通用 SMT 層無法直接解除的 Π/Σ 驗證義務 |
| `exhaustiveness_backend` | 模式匹配窮盡性證明 |
| `refinement_backend` | 精化型別包含關係（subsumption）檢查 |

路由器會將每項驗證義務歸類至能夠判定它的*最窄*後端；當專用後端拒絕時，才會退回較廣泛的通用後端。這讓快速的專用路徑維持高速，僅在真正需要時才進入較慢的通用路徑。

## 領域專用分派器 {#domain-specific-dispatchers}

除了通用後端之外，Verum 還內建了聚焦型的*分派器（dispatcher）*——對應於具備驗證層級決策程序的每一項 Verum 語言概念。每個分派器都重複利用既有的能力路由器基礎設施（無需新增 FFI 表層），並產出由驗證器映射至診斷層級的結構化結果。

| 分派器 | 用途 |
|---|---|
| `count_o_dispatch` | 當周圍的精化型別帶有基數上界（cardinality bound）時，將 OWL 2 的 `count_o_unbounded` 轉往有限模型搜尋（Finite Model Finding）。見 [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity)。 |
| `count_o_recognizer` | 由 `RefinementVerifier::verify_refinement` 呼叫的 AST 走訪前置階段（pre-pass）。偵測標準合取形式的 `count_o_unbounded` 形狀、建構 `CountOQuery`，並透過上方分派器進行路由——使擴充框架成為承重組件而非獨立掛件。 |

`count_o_dispatch` 範例清楚展現了這套模式：

1. Verum 端的精化檢查在類似 `{x : Int | x ≤ K ∧ x = count_o(_, P)}` 的上下文中遇到 `count_o_unbounded(None, P)`。
2. 分派器建構一個 `CountOQuery`（SMT-LIB 格式的述詞主體、個體類別名稱、基數上界）。
3. 能力路由器旗標指明「需要有限模型搜尋」，將查詢路由至設定檔涵蓋 FMF 的後端。
4. 分派器針對基數 ≤ K 的未解釋類別發出一項 `FmfQuery`，呼叫 FMF 後端，並從找到的模型中萃取出計數結果。
5. 四變體的 `CountOResult`（`Decided` / `BoundExceeded` / `Unsupported` / `Timeout`）會依據診斷層級映射為升級為錯誤（promote-to-error）／靜默回退（silent-fallback）／軟性失敗（fail-soft）。

在 stub 模式下（未連結 FMF 後端），分派器會回傳 `Unsupported` 並執行呼叫端的 V1 `Maybe.None` 回退路徑——讓建置路徑保持暢通，而不必強相依於特定的外部求解器。

## 延伸閱讀 {#see-also}

- **[漸進式驗證](/zh-tw/docs/verification/gradual-verification)** —— 13 種策略表層與雙層分派架構。
- **[精化反射](/zh-tw/docs/verification/refinement-reflection)** —— 已反射的述詞如何在不擴張 TCB 的前提下擴展驗證器詞彙。
- **[框架公理](/zh-tw/docs/verification/framework-axioms)** —— 針對任何 SMT 後端都無法解除的結果，進行明確的公理假設（Lurie HTT、Connes、Petz……）。
- **[架構 → SMT 整合](/zh-tw/docs/architecture/smt-integration)** —— 編譯器對驗證義務的內部處理方式。
- **[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)** —— 將原生證明項檢查與 SMT 封套驗證（`Err(KernelError.UnsupportedSmtCertificate)`）區隔開來的信任邊界。
