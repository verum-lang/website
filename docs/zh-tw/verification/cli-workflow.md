---
sidebar_position: 13
title: "CLI 工作流程"
description: "在 CI 中安全地檢查 Verum 契約、診斷失敗的證明並使用 JSON 報告。"
locale: "zh-tw"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/zh-tw/docs/verification/cli-workflow"
---

# CLI 工作流程 {#cli-workflow}

先從 `verum check` 開始，以捕捉語法與型別錯誤。接著使用 `verum verify` 測試契約本身。[完整範例](#4-typical-invocations)透過同一個 CLI 依序追蹤一個有效的後置條件、一個失效的後置條件，以及一個除以零的錯誤。

## 快速開始 {#quick-start}

儲存這個獨立模組，即可依序測試 `verum check`、`verum verify` 與 `verum run --interp`：

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. 指令總覽 {#1-command-overview}

編輯期間可使用 `check` 與 `verify`。若要進行更廣泛的審查，請對專案執行 `analyze`，並對信任假設執行 `audit`。`smt-info` 描述可用的求解器，`smt-stats` 則讀取遙測統計資訊。完整工具集請參閱 [CLI 指令](../tooling/cli.md)。

## 2. `verum check` — 檔案與專案 {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### 旗標 {#flags}

對單一檔案而言，`--parse-only` 會在解析後即停止。對需要使用指令碼語法的檔案請加上 `--script`，對工作區則使用 `--workspace`。這兩個旗標不可合併使用。

### 結束代碼 {#exit-codes}

檢查成功時回傳 `0`。檔案在解析或型別檢查期間發生編譯錯誤時回傳 `101`。任何其他非零結束代碼應視為獨立錯誤並閱讀診斷訊息。

## 3. `verum verify` — 契約與定理 {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

指定 `FILE` 時，驗證器僅分析單一檔案。使用 `--function NAME` 可選取特定宣告。未指定路徑時，請從專案根目錄執行該指令。若需要各自獨立的報告，請為每個檔案使用個別的呼叫與輸出路徑。

### 驗證模式 {#mode-flags-layer-1-verificationlevel}

預設為 `--mode proof`。使用 `thorough` 或 `certified` 可選取對應策略。對單一檔案而言，`cubical` 與 `dependent` 亦會選取證明路徑。專案的 `runtime` 模式會執行檢查但不證明契約。

### 選擇策略 {#strategy-flags-layer-2-verifystrategy}

`verum verify` 不接受 `--mode static`，且沒有 `--strategy` 選項。若要檢視逐宣告的 `@verify(...)` 請求，請使用[階梯分派](#ladder-dispatch-ladder)。

### 求解器選擇 {#solver-selection}

預設為 `--solver auto`。使用 `--solver capability` 可啟用基於能力的路由，或使用 `--solver portfolio` 請求多種策略。比較不同次執行結果時，請記錄所選用的設定。

### 逾時與預算 {#timeout-and-budget}

`--timeout 60` 以秒為單位設定求解器逾時。`--budget 5m` 會限制專案執行的時間預算，已進行中的查詢仍可能稍後完成。指定 `FILE` 時，CLI 會發出警告並忽略 `--budget`。

### 反例 {#counterexamples}

`failed` 結果可能會在 `counterexample` 欄位中附帶文字模型。請將這些值對照失敗的條件進行檢驗。缺少模型或 `timeout` 並不足以構成[反例](./counterexamples.md)。

### 效能分析 {#profiling}

`--profile` 會分別呈現分析、證明設置與驗證所耗費的時間。`--profile-obligation` 還會列出最多十個最慢的檢查項目。`--profile-obligation` 與 `--export PATH` 兩者皆會啟用效能分析。加上 `--show-cost` 可獲得最佳化建議。

### 匯出 {#export}

`verum verify FILE --export report.json` 會寫出一份驗證報告。每次執行請使用與原始碼檔案分離的新路徑。早期發生的錯誤可能會讓先前的報告維持原狀未被覆寫。

專案報告以 `files[].status` 記錄各檔案的結果。證明策略通常記錄於 `mode`。若 `mode` 為 `compare`，則證明策略記錄於 `comparison_strategy`。 若因時間限制而略過檔案或比較步驟（`runtime_check`），相應狀態為 `skipped_budget`，`budget_status` 為 `exhausted`。若未略過任何步驟但完成時已逾時，則此欄位為 `exceeded`。兩者的結束代碼均為 `105`。

`verum export` 及其別名 `verum export-proofs` 支援 `typed-ir` 與 `owl2-fs`。請求 Lean、Coq、Agda、Dedukti 或 Metamath 證明憑證會在寫出輸出前即回傳 `106`。請參閱[證明匯出](./proof-export.md)。

### 比較與互動模式 {#comparison-and-interactive-modes}

對專案而言，`--compare-modes` 會比較證明驗證與僅執行檢查的結果。`--interactive` 與 `--interactive-tactic` 會開啟相同的互動式工作階段。使用這些選項時請省略 `FILE`。

### 階梯分派（`--ladder`） {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` 會單獨執行專案分派器。請讀取 `theorems[].verdict`。`open` 與 `timeout` 會導致執行失敗。`dispatch_pending` 在 `thorough` 與 `certified` 模式下視為失敗，在其他模式下僅供參考。唯有 `closed` 代表分派器已關閉該證明義務。

若宣告的策略包含 `thorough` 或 `certified`，每個待處理的定理只計入 `pending_strict` 一次。在 `totals` 中，`dispatch_pending` 包含 `pending_strict`。`hard_failures` 為正時結束代碼為 `105`。`hard_failures = open + timeout + pending_strict`。

### 閉包快取增量驗證（`--closure-cache`） {#closure-cache-incremental-verification-closure-cache}

在專案模式下，`--closure-cache` 會請求啟用定理快取。`--closure-cache-root PATH` 用於指定目錄並同時請求啟用快取。比較執行效能時應使用相同的[輸入](../tooling/incremental-cache.md)，並在確認實際快取命中後，再將加速歸因於重複使用。

### 除錯旗標 {#debug-flags}

`--dump-smt DIR` 與 `--solver-protocol` 有助於檢視求解器查詢。`--check-smt-formula FILE` 會單獨檢查原始 SMT 公式。單獨使用 `--smt-proof-preference` 不會產生憑證。

透過 `--diff` 傳入變更檔案清單並不保證只會驗證那些檔案。當需要嚴格隔離時，請直接為指令指定明確的檔案路徑。

### 結束代碼 {#exit-codes-1}

正常的 `verum verify FILE` 執行在成功時回傳 `0`。驗證錯誤（包含未通過的證明義務與逾時）會回傳 `105`。CLI 可能在回傳 `105` 之前先寫出 JSON。其他錯誤（例如無效引數）可能有不同的結束代碼。

## 4. 解讀三筆驗證結果 {#4-typical-invocations}

在全新目錄中將以下內容存為 `sample.vr`。三個函式皆能通過型別檢查，但只有第一個滿足所有證明義務。

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 檢查輸入 {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

此步驟會在執行驗證器之前先捕捉原始碼錯誤。

### 4.2 驗證未變更的值 {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

預期結束代碼為 `0`，且有一筆結果其 `function` 為 `unchanged`、`status` 為 `proved`。函式主體回傳的正是所承諾的值。

### 4.3 挑戰後置條件 {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

預期結束代碼為 `105`，且 `broken` 的狀態為 `failed`。主體仍然回傳 `x`。任何滿足 `result = x` 的模型都會與嚴格不等式相矛盾。無論求解器選出哪個整數，皆可驗證此關係。

### 4.4 找出主體中的失敗 {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

預期結束代碼為 `105`，且 `quotient` 的狀態為 `failed`。即使沒有顯式後置條件，除法運算也必須是安全的。模型會給出 `b = 0`。請決定要以 `requires` 要求非零除數，或在主體中處理為零的情況。

以下欄位來自 `quotient.json` 中的 `results[0]`。模型內容為文字格式，其排版可能略有不同。

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 在 CI 中檢查變更 {#4-5-migration-audit}

請同時執行原始版本與僅變更單一條件的複本。要求基線版本通過、變更後的宣告出現預期的失敗，且其餘宣告的結果維持不變。若發生解析器錯誤、逾時或無關的失敗，則該測試無效。

## 5. `verum analyze` — 靜態分析套件 {#5-verum-analyze-static-analysis-suite}

使用 `--escape`、`--context` 或 `--refinement` 來檢視參考逃逸、上下文使用與精化覆蓋率。使用 `--all` 可一次請求這三項分析。

## 6. `verum smt-stats` — 求解器統計資訊 {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` 會讀取已記錄的求解器統計資訊。在執行 `--reset` 之前請先將其儲存。工作階段摘要中可能包含您正在調查之檔案以外的資料。

## 7. `verum smt-info` — 後端診斷 {#7-verum-smt-info-backend-diagnostics}

當相同輸入在本機與 CI 產生不同結果時，請比較兩邊的 `verum smt-info --json` 輸出。

## 8. `verum audit` — 可信邊界列舉 {#8-verum-audit-trusted-boundary-enumeration}

使用 `verum audit --proof-honesty` 檢視證明品質，並使用 `--framework-axioms` 審查假設。選取 `--format json` 可取得機器可讀的稽核輸出。

## 9. 設定檔參考 {#9-configuration-file-reference}

在專案的 `verum.toml` 中設定預設預算，並可選擇在具名設定檔（profile）中覆寫它。

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

使用 `verum verify --verify-profile release` 選取此專案設定檔。顯式傳入的 `--budget` 具有較高優先權。

## 10. 互通性 {#10-interoperability}

### 10.1 結束代碼契約 {#10-1-exit-code-contract}

在 CI 中，請先檢查程序結束代碼，再依 `results[].function` 比對每個預期的宣告。檢查 `status`，並在出現 `diagnostic` 時檢視其內容。若缺少結果或出現重複結果應視為失敗。

請將 `proved` 與 `tactic_checked` 分開計數。`no_obligations` 代表沒有需要證明的項目。`assumed`、`admitted`、`skipped` 與 `timeout` 都無法作為完成證明的憑據。

定理在 `function` 欄位中可能以 `theorem workspace_window_fits` 的形式出現。比對名稱時請保留該前綴。針對負向測試，也請檢查 `counterexample` 是否包含預期的見證。

`failed` 總數涵蓋三種結果。請針對每個宣告檢查 `results[].status`。`failed` 列可能附帶反例；`interrupted` 表示檢查提前中止；`inconclusive` 表示無法判定該斷言。後兩者皆使該證明義務維持開放狀態。

### 10.2 讀取對應的 JSON 格式 {#10-2-json-schema-stability}

`verify FILE --export PATH` 產生 `results` 與彙總計數。`verify --ladder --ladder-format json` 產生 `theorems` 與 `totals`。`audit --format json` 則有其專用格式。`verum verify` 沒有通用的 `--json` 旗標。

### 10.3 LSP 與 Studio {#10-3-lsp}

`--lsp-mode` 或 `VERUM_LSP_MODE` 會以每行一筆 JSON 的形式輸出診斷資訊。`--export` 和一般結束代碼仍然有效。驗證專案時若只使用 `--mode runtime` 且未進行比較，CLI 會輸出純文字並忽略 `--budget` 和 `--export`。

[Studio](../tooling/studio.md) 使用 `verum-source-replay` 進行個別證明檢查。請將其選定的宣告與設定檔連同任何獨立的 CLI 報告一併記錄。

## 11. 疑難排解速查表 {#11-troubleshooting-quick-table}

| 徵狀 | 處置方式 |
| --- | --- |
| 沒有產生報告 | 檢查目標目錄、原始碼診斷訊息與 LSP 模式設定。 |
| 意外的成功 | 檢查宣告名稱，並查看是否為 `no_obligations` 或空的結果集。 |
| 驗證緩慢 | 使用 `--profile-obligation` 將求解器耗時與分析、設置時間區分開來。 |
| 缺少憑證 | 檢查所請求的格式以及結束代碼 `106` 相關的診斷訊息。 |

## 12. 另見 {#12-see-also}

- [漸進式驗證](./gradual-verification.md)
- [可信核心](./trusted-kernel.md)
- [SMT 路由](./smt-routing.md)
- [反例](./counterexamples.md)
- [工具鏈 → CLI](../tooling/cli.md)
