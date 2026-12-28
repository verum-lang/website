---
sidebar_position: 7
title: VS Code 擴充功能
description: "Verum for VS Code —— 語法突顯、LSP、內嵌提示、偵錯工具、效能剖析儀表板。"
locale: "zh-tw"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/zh-tw/docs/tooling/vscode-extension"
---

# VS Code 擴充功能 {#vs-code-extension}

**Verum for VS Code** 擴充功能是 Verum 的主要 IDE 整合套件。它是圍繞 `verum lsp` 與 `verum dap` 所建構的輕量級 VS Code 包裝層 —— 所有繁重的工作（解析、型別檢查、精化驗證、CBGR（基於權能與世代的參考）分析、由 SMT 支援的驗證）均在 `verum` 二進位檔內完成。擴充功能則負責編輯器介面層：語法突顯、程式碼片段、命令、內嵌提示（inlay hints）、程式碼動作（code actions）、效能剖析儀表板與偵錯整合。

## 快速開始 {#quick-start}

在您的 VS Code 工作區中建立單一 `.vr` 檔案，即可端對端確認語法突顯、懸停型別、內嵌提示以及 `verum run` / `verum dap` 除錯功能：

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## 安裝 {#install}

### 從 Marketplace 安裝 {#from-the-marketplace}

從 Marketplace 安裝 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)，或在終端機中執行以下指令。此擴充功能需要 VS Code 1.150 或更新版本。

```bash
code --install-extension MaximSereda.verum-vscode
```

### 從 `.vsix` 檔案安裝 {#from-a-vsix-file}

在「延伸模組（Extensions）」檢視中開啟 **…** 功能表，選擇 **Install from VSIX…**，並選取已下載的 `verum-vscode-<version>.vsix` 檔案。

此擴充功能要求 `verum` 二進位檔必須位於 `$PATH` 中（或將 `verum.lsp.serverPath` 設為絕對路徑）。請依照[安裝指南](/zh-tw/docs/getting-started/installation)安裝工具鏈。

## 內建功能與元件 {#what-ships-inside}

| 元件 | 功能說明 | 驅動來源 |
|------|----------|----------|
| **TextMate 語法** | 與 [EBNF 規格](../reference/grammar-ebnf.md) 語法完整對應的離線語法突顯 —— 涵蓋關鍵字、精化述詞、原始多行字串、標籤字面值（tagged literals）、`@attribute(args)`。 | `syntaxes/verum.tmLanguage.json` |
| **語意突顯** | 建立在 TextMate 之上的 LSP 驅動增強功能：區分精化型別與一般型別、CBGR 參考層級、證明識別符、上下文提供者／消費者。 | `verum lsp` → `textDocument/semanticTokens` |
| **程式碼片段** | 以前綴驅動的樣板：`type is`、`is protocol { }`、`implement for`、`mount`、`fn-verify-formal`、`nursery`、`select`、精化型態、標籤字面值、證明區塊。 | `snippets/verum.json` |
| **診斷資訊** | 針對已開啟緩衝區的版本化編譯器診斷；明確的游標精化結果具備獨立的證明狀態。 | `verum lsp` → `textDocument/publishDiagnostics` |
| **程式碼動作** | 將 `&T` 升級為 `&checked T`、插入執行時期檢查後備方案、弱化精化條件、轉換為 sigma 型別。 | `textDocument/codeAction` |
| **內嵌提示** | 推論出的精化型別、推論出的泛型參數、CBGR 層級提示。 | `textDocument/inlayHint` |
| **效能剖析儀表板** | 顯示驗證／CBGR／編譯指標與熱點導覽的 Webview。 | `verum/getProfile` 自訂請求 |
| **偵錯轉接器** | 透過 `verum dap` 以 stdio 進行 DAP 通訊，提供啟動／單步執行／中斷點功能。 | `verum dap --transport stdio` |
| **工作提供者** | 透過 `$verum` 問題比對器將 `build`／`run`／`test`／`check` 連結至 `verum`。 | VS Code task API |
| **終端機連結** | 任何終端機中的 `file.vr:42:10` 都會自動成為可點擊連結。 | VS Code terminal-link API |

## 啟用條件 {#activation}

擴充功能會在符合以下任一條件時啟用：

- 開啟 `.vr` 檔案（`onLanguage:verum`）。
- 啟動或解析 `type: verum` 的偵錯工作階段（`onDebugResolve:verum`）。
- 執行或解析 Verum 工作（`onTaskType:verum`）。

啟用時，擴充功能會衍生以下行程：

```
${verum.lsp.serverPath} lsp --transport stdio
```

並在整個視窗生命週期內保持用戶端連線存活。你開啟的第一個 `.vr` 檔案會作為單一模組進行分析；後續編輯會產生版本化的分析結果；而匯入的型別與全專案合約則需要執行專案檢查。

## 探索架構 {#explore-architecture}

開啟 **Verum: Show Architecture** 即可檢視作用中檔案的宣告、明確上下文需求、匯入與診斷資訊。該樹狀檢視使用與 [Studio](./studio.md) 相同的 `verum/documentSnapshot` 回應，擴充功能內沒有第二套解析器。選取任一項目即可導覽至其原始碼範圍。

快照（snapshot）必須與已開啟緩衝區的 URI、版本號及原始碼雜湊相符。編輯、關閉或切換文件都會清除過期項目；延遲抵達的回應無法將其還原。這是「架構即型別（Architecture as Type）」的原始碼層級檢視，並非執行時期行為的證明或完整的跨模組分析。請與擴充功能同步更新 `verum` 二進位檔以支援此通訊協定。

游標精化動作為明確觸發，且要求檔案已儲存。系統會在顯示或套用建議的編輯之前，比對結果與文件修訂版本。四種驗證結果分別為 **valid**、**invalid**、**unknown** 與 **not applicable**；空白的診斷清單絕不會被標記為已驗證。確切邊界請參閱[驗證結果](./lsp.md#analysis-revisions-and-verification-outcomes)。

## 命令 {#commands}

所有命令皆歸類於 **`Verum`** 類別之下（Ctrl/Cmd-Shift-P）：

| 命令 | 預設快捷鍵 | 效果 |
|------|------------|------|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | 以 VS Code 工作執行 `verum run <file>`（當 `verum.run.defaultArgs` 非空時會在後面附加 `-- <args>`）。 |
| `Verum: Run Test` | — | 當游標位於 `fn` 宣告上時執行 `verum test --filter <fn>`，否則在整個專案執行 `verum test`（`verum test` 會自動探索專案測試，不接受位置參數 `<file>`）。 |
| `Verum: Show Architecture` | — | 聚焦於由 `verum/documentSnapshot` 支援的 `Verum Architecture` 檔案總管檢視。 |
| `Verum: Show Escape Analysis` | — | 透過派發 `editor.action.showHover` 顯示游標處 `&` 符號的 CBGR 逃逸分析報告（懸停氣泡會轉譯層級、可變性、逃逸判定與可升級性）。由 LSP 程式碼動作「View escape analysis details」發出。 |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | 發出 `verum/promoteToChecked` 請求，將 `&T` 升級為 `&checked T` 並附上證明註解。 |
| `Verum: Show Quick Fixes` | — | 觸發編輯器快速修復動作（包含當逃逸分析無法升級時的執行時期檢查後備方案）。 |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | 針對游標處的符號發出 `verum/inferRefinement` 請求。 |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | 發出 `verum/validateRefinement` 請求，對游標處的精化條件執行明確的單次驗證。 |
| `Verum: Profile Current File` | — | 針對作用中檔案發出 `verum/getProfile` 請求並填入效能剖析儀表板。 |
| `Verum: Open Profile Dashboard` | — | 聚焦於 `Verum Profile` 檔案總管 Webview。 |
| `Verum: Show CBGR Performance Profile` | — | 顯示作用中檔案效能剖析結果中的 CBGR 明細。 |
| `Verum: Show Verification Timing Availability` | — | 回報作用中檔案是否具有逐函式的驗證計時資料。 |
| `Verum: Show Type Hierarchy` | — | 為游標處的符號開啟 LSP 型別階層檢視。 |
| `Verum: Find All References` | — | 為游標處的符號開啟 LSP 參考檢視。 |
| `Verum: Show Implementations` | — | 為游標處的符號開啟 LSP 實作檢視。 |
| `Verum: Restart Language Server` | — | 停止並重新啟動 `verum lsp`。 |
| `Verum: Show Language Server Status` | — | 將目前伺服器狀態記錄至 *Verum Language Server* 輸出頻道。 |
| `Verum: Format Document` | — | 透過 LSP 格式化工具委派給 `editor.action.formatDocument` 執行。 |

語言伺服器並未公開函式層級的合約驗證（`verum.verifyFunction`）；全函式的證明義務請透過 CLI 執行 `verum verify`。

支援語言檢視的 `verum/*` JSON-RPC 方法與 Studio 共用；伺服器透過 `LspService.build(...).custom_method(...)` 進行路由。SMT 層被隔離在專屬的 `verum-smt-worker` 作業系統執行緒之後，使處理常式（handler）的 future 保持為 `Send` —— 完整呼叫路徑請參閱 [LSP → 自訂 `verum/*` JSON-RPC 方法 —— 架構](/zh-tw/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)。

## 組態設定 {#configuration}

擴充功能會讀取 `verum.*` 底下的設定值。預設值與 [CLI](/zh-tw/docs/tooling/cli) 及 [LSP](/zh-tw/docs/tooling/lsp) 中的建議一致。

### LSP {#lsp}

| 設定項目 | 預設值 | 意義 |
|----------|--------|------|
| `verum.lsp.enable` | `true` | Verum 語言伺服器的總開關。 |
| `verum.lsp.serverPath` | `"verum"` | `verum` CLI 執行檔的路径（`verum lsp --transport stdio`）。 |
| `verum.lsp.validationMode` | `"quick"` | `quick`（< 100 ms 期限）／`thorough`（< 1 s）／`complete`（使用已組態的逾時）。 |
| `verum.lsp.enableRefinementValidation` | `true` | 啟用明確的游標精化驗證；標準編譯器診斷資訊仍維持獨立運作。 |
| `verum.lsp.showCounterexamples` | `true` | 在精化錯誤中附上具體的見證值（witness）。 |
| `verum.lsp.showInlayHints` | `true` | 內嵌顯示推論出的型別與標準 LSP 內嵌提示。 |
| `verum.lsp.diagnosticDelay` | `200` ms | 編輯後重新整理架構檢視的防彈跳（debounce）延遲（`0`–`2000` ms）。 |
| `verum.lsp.smtTimeout` | `50` ms | 即時游標驗證的單一驗證義務逾時（`10`–`1000` ms），會轉發給 `verum lsp`（建置期逾時為獨立設定；見 `verum.toml [verify] solver_timeout_ms`）。 |
| `verum.lsp.cacheValidationResults` | `true` | 依原始碼內容、位置、模式與組態快取游標驗證結果。 |
| `verum.lsp.cacheTtlSeconds` | `300` | 快取項目 TTL（`60`–`3600` s）。伺服器會在收到 `workspace/didChangeConfiguration` 時熱抽換容量／TTL —— 無需重啟。 |
| `verum.lsp.cacheMaxEntries` | `1000` | 快取容量上限（`100`–`10000`）。縮減容量時會驅逐最舊的項目。 |
| `verum.lsp.maxCounterexampleTraces` | `5` | 附帶於反例的最大執行追蹤步數（`1`–`20`）。 |
| `verum.lsp.showBreakingFixes` | `true` | 包含可能會破壞既有呼叫端的快速修復。 |
| `verum.lsp.trace.server` | `"off"` | `off`／`messages`／`verbose` 會將 LSP 通訊內容傾印至輸出頻道。 |

:::note{title="擴充功能設定與 LSP 伺服器初始化選項之比較"}
`verum lsp` 在 LSP `initializationOptions` 與 `workspace/didChangeConfiguration` 中接受額外的伺服器端鍵值 —— 包括 `verificationEngine`（`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`）、`verificationTimeout`（接受 `smtTimeout` 作為別名）、`lint.{enabled, profile, binary}` 與 `fmt.{enabled, binary}`（參閱 [LSP → 組態設定](/zh-tw/docs/tooling/lsp#configuration)）。目前的 VS Code 擴充功能結構描述宣告了上方的 `verum.lsp.smtTimeout`，但並未宣告 `verum.lsp.verificationEngine`、`verum.lsp.verificationTimeout`、`verum.lint.*` 或 `verum.fmt.*` 設定；在 VS Code 內部這些伺服器端旋鈕會保持在 `verum lsp` 的預設值（`verificationEngine: "auto"`、`lint.enabled: true`、`fmt.enabled: true`）。
:::

### CBGR {#cbgr}

| 設定項目 | 預設值 | 意義 |
|----------|--------|------|
| `verum.cbgr.enableProfiling` | `false` | 啟用來自語言伺服器的詳細 CBGR 估算（目標每次檢查 `< 15 ns`）。 |
| `verum.cbgr.showOptimizationHints` | `false` | 選擇性開啟所有 `&` 參考上的內嵌提示，建議升級至 `&checked T`。預設關閉；懸停氣泡已可依需求顯示此資訊。 |

### 驗證 {#verification}

| 設定項目 | 預設值 | 意義 |
|----------|--------|------|
| `verum.verification.showCostWarnings` | `true` | 當單一驗證義務超過慢速門檻時發出警告。 |
| `verum.verification.slowThresholdMs` | `5000` | 慢速驗證門檻（`100`–`60000` ms）。 |

### Code Lens、執行、格式化與偵錯 {#code-lens-run-formatting-and-debug}

| 設定項目 | 預設值 | 意義 |
|----------|--------|------|
| `verum.codeLens.enable` | `true` | 開啟／關閉所有 Code Lens。 |
| `verum.codeLens.showRunButton` | `true` | 在 `fn main` 上方顯示「▶ Run」。 |
| `verum.codeLens.showTestButton` | `true` | 在 `@test fn` 上方顯示「▶ Test」。 |
| `verum.codeLens.showReferences` | `true` | 在頂層符號上方顯示參考計數。 |
| `verum.run.defaultArgs` | `[]` | 由 `Verum: Run Current File` 接在 `--` 後方傳遞的預設命令列引數。 |
| `verum.formatting.enable` | `true` | 啟用透過 Verum 語言伺服器進行格式化（請使用 `editor.formatOnSave` 於儲存時自動格式化）。 |
| `verum.semanticHighlighting.enable` | `true` | 在 TextMate 之上疊加使用 LSP 語意權杖（semantic tokens）。 |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter`（VBC，完整單步／中斷點支援）或 `aot`（LLVM，支援度較精簡）。 |
| `verum.debug.dapServerPath` | `""` | 覆寫 DAP 伺服器路徑；留空則退回使用 `verum.lsp.serverPath`。 |

所有設定變更都會透過 `workspace/didChangeConfiguration` 即時轉發 —— 任何設定皆無需重啟伺服器。

## 語法突顯模型 {#syntax-highlighting-model}

語法定義採用**文法驅動（grammar-driven）**：[EBNF 規格](../reference/grammar-ebnf.md) 中的每一個關鍵字、字面值形式與屬性形態都有對應的 TextMate 模式。重點如下：

- **關鍵字**。所有四個層級 —— 保留字（`let`／`fn`／`is`）、主要關鍵字（`type`／`where`／`using`）、控制流程、非同步、證明，以及所有權修飾詞（`ref`／`move`）—— 皆被詳盡比對。Rust 風格的 `struct`／`enum`／`trait` 宣告與 `!` 巨集**並非** Verum 語法，因此不會被突顯為 Verum 關鍵字。
- **字串**。三引號 `"""..."""`（一律為原始且多行）、位元組字串 `b"..."`、插值字串 `f"..."`／`f"""..."""`（內部包含 `{expr:format}` 格式規範作用域）、字元字面值 `'x'`。
- **標籤字面值**。`sql#"""..."""` 及其約 40 種格式標籤夥伴（`json`、`json5`、`yaml`、`toml`、`xml`、`html`、`csv`、`rx`、`url`、`d`、`dur`、`ip`、`b64`、`hex`、`sh`、`css`、`lua`、`asm` 等），在適當時具備特定語言的內嵌作用域，並支援 `${expr}` 插值。
- **精化述詞**。位於型別參考之後的 `{ self > 0 && self <= 100 }` 形態會透過啟發式方式偵測並標記為 `meta.refinement.verum` 作用域，其中的 `self` 會被突顯為語言變數。
- **屬性**。`@derive(A, B)` 會突顯每一個衍生項目；`@verify(formal)` 會依據文法中的 13 種策略進行驗證；`@name(args)` 則會取得通用的參數／值作用域。
- **不使用 `#[...]`**。Verum 僅使用 `@`；不存在 Rust 風格的井號屬性。
- **不使用 `name!` 巨集**。Verum 沒有驚嘆號巨集語法 —— 編譯期建構一律使用 `@`（`@derive`、`@const`、`@cfg`、`@sql_query`、使用者自訂的 `@my_macro`）。

## 程式碼片段速查表 {#snippets-cheatsheet}

最常使用的前綴：

| 前綴 | 展開內容 |
|------|----------|
| `fn` | 函式定義 |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | 帶有具型別錯誤邊界的函式 |
| `fn-using` | 帶有 `using [Context]` 子句的函式 |
| `type` | 型別別名 |
| `type-refined` | 精化型別（`Int { self > 0 }`） |
| `type-record` / `type-variant` | 記錄型別／和型別 |
| `type-newtype` | 不透明包裝型別（`type X is (Int);`） |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | `implement [Proto] for Type` 各種形式 |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | 模組匯入 |
| `match-maybe` / `match-result` | 針對 `Maybe<T>`／`Result<T, E>` 的模式比對 |
| `try` / `try-finally` / `try-full` | 錯誤處理區塊 |
| `defer` / `errdefer` | 作用域清理 |
| `async-fn` / `spawn` / `nursery` / `select` | 非同步／結構化並行 |
| `ref-checked` / `ref-unsafe` | CBGR 層級符號 |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | 證明建構 |
| `sql` / `regex` / `json` / `html` / `url` / `date` | 標籤字面值樣板 |
| `fstring` / `fstring-multi` / `raw-string` | 字串字面值形態 |

## 偵錯 {#debugging}

擴充功能內建了名為 `verum` 的 VS Code 偵錯組態型別。在任何 `.vr` 檔案中按下 F5 即可啟動預設組態：

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` 會透過 VBC 直譯器執行程式，並提供完整的 DAP 支援（逐步執行、跳過、中斷點、變數檢視）。`tier: "aot"` 則會連結為原生程式，並提供較精簡的中斷點集合。初始組態選單提供三種範本：*Debug Current File*、*Debug with Arguments*、*Debug (Stop on Entry)*。

## 工作（Tasks） {#tasks}

擴充功能會註冊一個 `verum` 工作型別。在 `.vscode/tasks.json` 中設定如下：

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

`$verum` 問題比對器會比對形式為 `(error|warning|info)[A-Z\d+]: …` 後接 `--> file.vr:L:C` 的方括號診斷標頭。由於目前的 Verum CLI 會將診斷代碼格式化為角括號（例如 `error<E400>: …`），工作輸出比對只會擷取方括號行；請使用「問題（Problems）」面板中的即時 LSP 診斷資訊，或擴充功能提供的可點擊終端機連結（`file.vr:L:C`）來直接跳至 CLI 錯誤位置。

## 疑難排解 {#troubleshooting}

### 狀態列顯示 `Verum: Error` {#status-bar-shows-verum-error}

LSP 伺服器啟動失敗。請查看 *Verum Language Server* 輸出頻道以取得實際的 stderr 訊息。最常見的原因包括：

- `verum` 不在 `$PATH` 中 —— 請修正 `verum.lsp.serverPath`。
- `verum` 版本過舊，無法支援檔案中的語法 —— 請從 [GitHub Releases](https://github.com/verum-lang/verum/releases) 重新下載二進位檔，並替換 `/usr/local/bin/verum`。
- 企業 VPN 重寫憑證 —— 與此無關；LSP 使用 stdio 通訊。

### 游標精化驗證回傳 `unknown` 或略過複雜精化 {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

當即時游標驗證對複雜精化回傳 `unknown` 時，請將 `verum.lsp.validationMode` 從 `"quick"`（< 100 ms）調高至 `"thorough"`（< 1 s）或 `"complete"`，並增加 `verum.lsp.smtTimeout`（預設 `50` ms，最高 `1000` ms）。在直接組態 `verificationEngine` 的自訂 LSP 用戶端中，請注意 `"fast"` 會使用縮減預算，而 `"disabled"` 則會關閉背景工作查詢（一律回傳 `unknown`）。若需完整的求解器預算，請從 CLI 執行 `verum verify`。請參閱[驗證／SMT 路由](/zh-tw/docs/verification/smt-routing)。

### 輸入時 `@verify(formal)` 驗證義務逾時 {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` 預設為 `quick`（預算 ≤ 100 ms）。針對你正在積極進行證明的熱門檔案，可將其調高至 `thorough` —— 此模式可接受最高 1 秒的時間上限，並會嘗試使用不同的策略重試。若需完整的求解器預算，請透過 `verum check` 在建置期進行驗證，而非於輸入當下即時驗證。

### "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` 會請求編譯器將 CBGR 參考升級至零成本層級。若逃逸分析無法證明該參考僅限於堆疊區域（stack-local），該項升級便會遭到拒絕。此時請改用 `Verum: Show Quick Fixes`，在該參考有提供後備方案時插入執行時期檢查。

## 延伸閱讀 {#see-also}

- **[LSP](/zh-tw/docs/tooling/lsp)** —— 此擴充功能所呈現的通訊協定層級功能集合。
- **[CLI](/zh-tw/docs/tooling/cli)** —— 工作／執行／測試／偵錯動作背後所呼叫的命令列工具。
- **[安裝指南](/zh-tw/docs/getting-started/installation)** —— 安裝擴充功能所驅動的 `verum` 二進位檔。
- **[Studio](/zh-tw/docs/tooling/studio)** —— 共用同一套語言服務的圖形化工作區。
