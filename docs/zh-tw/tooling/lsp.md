---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — 診斷、自動完成、懸停資訊、精化型別反例、CBGR 提示。
locale: "zh-tw"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/zh-tw/docs/tooling/lsp"
---

# 語言伺服器 {#language-server}

`verum lsp` 預設透過 stdin/stdout 執行 **Language Server Protocol 3.17** 伺服器，
同時支援 `--transport socket --port <PORT>`（`127.0.0.1` 上的 TCP）與
`--transport pipe`（Unix 網域通訊端 `/tmp/verum-lsp.sock` 或 Windows 具名管道
`\\.\pipe\verum-lsp`）。所有主流編輯器皆可連線。此伺服器與
[Studio](/zh-tw/docs/tooling/studio) 及 REPL 共用同一套索引基礎設施。

## 快速開始 {#quick-start}

在任何支援 LSP 的編輯器中開啟這個獨立檔案，即可檢視 `verum lsp` 提供的精化懸停簽章、CBGR 借用層級與即時診斷資訊：

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## 在 60 秒內驗證您的 LSP 設定 {#verify-lsp-in-60-seconds}

1. **確認伺服器二進位檔可啟動：** 執行 `verum lsp --help`，並確認您的編輯器指向 `PATH` 上的同一個 `verum` 執行檔（可使用 `verum doctor` 檢查標準程式庫中繼資料的可用性）。
2. **檢查傳輸模式：** 多數編輯器透過 stdio 啟動 `verum lsp`；若需遠端除錯或手動檢視，請傳入 `--transport socket --port 9257` 或 `--transport pipe`。
3. **檢視即時分析範圍：** 將游標懸停於前導（prelude）符號（`List`、`Maybe`）或 `mount core.*` 匯入項目上。若獨立宿主中的診斷回報缺少標準程式庫中繼資料，請確認發行版二進位檔內嵌的 `.core_metadata` 成品是否完整。
4. **比對指令碼與模組模式：** 不含 `#!` 或 `// /// script` 前置中繼資料的檔案預設採用模組語法；請使用 `languageId: "verum-script"` 開啟頂層暫存指令碼，或加上指令碼標頭。
5. **確認全專案檢查：** LSP 會檢查開啟的緩衝區與參照的相依性宣告以提供低延遲回饋；若需完整的全專案建置與契約驗收，請從 CLI 執行 `verum check` 或 `verum verify`。

## 功能 {#features}

### 診斷 {#diagnostics}

開啟的文件會依據擷取到的專案原始碼世代（source generation）進行剖析與型別檢查。
該服務與編譯器共用模組候選解析、匯出可見度、匯入解析與宣告準備。
因此，專案型別、函式、別名與重新匯出皆會從同一份原始碼登錄表提供給診斷、
匯入名稱自動完成、懸停資訊及定義導覽使用。

以 `#!`（容許 UTF-8 BOM）或內嵌 `// /// script` 前置中繼資料（frontmatter）區塊開頭的
原始碼檔案，會以指令碼形式進行分析。其頂層陳述式會使用編譯器的指令碼作用域，
且診斷會保留原始原始碼位置。當 `// /// script` ... `// ///` 前置中繼資料區塊宣告了
本機 `path` 相依性時 — 無論是表格陣列形式
（`dependencies = [{ name = "helper", path = "./helper" }]`）或表格形式
（`[dependencies]` / `helper = { path = "./helper" }`）— 語言伺服器都會自動擷取並解析
這些本機模組，無須 `verum.toml` 即可提供診斷、懸停資訊、自動完成與移至定義功能。
沒有指令碼標頭的檔案預設使用模組語法。用戶端可明確使用 `languageId: "verum-script"`
開啟項目以允許頂層陳述式，或使用 `"verum"` 以保留原始碼宣告。該模式屬於該文件本身，
會參與專案修訂版本計算並在增量編輯中保留，但不會授權已匯入的檔案使用指令碼語法。
若要變更模式，請關閉文件並以對應的語言 ID 重新開啟。Studio 也在其執行選項中暴露了這項共用原則。

`Verum.toml` 或 `verum.toml` 資訊清單會提供 cog 名稱與本機路徑相依性，
並在 `src/` 目錄存在時選擇其作為原始碼根目錄。若無資訊清單，工作區目錄則作為原始碼根目錄。
開啟的緩衝區內容會覆寫已擷取的磁碟內容。有效相依性內容的變更會重新檢查開啟的使用端（consumers），
即使該使用端的文件版本並未改變。開啟或關閉未修改的已儲存原始碼時，會重複使用其他文件的分析結果。
在原始碼配置中關閉已編輯的相依性會還原其磁碟內容，並在內容不同時使使用端失效。
關閉從未儲存的檔案會將其宣告自世代中移除。重複使用機制是依據檢查器實際讀取的模組資料
（包含失敗的查詢與別名）運作。無關的編輯可在推進專案世代憑證的同時保留已完成的檢查。
重新匯出、觀察到的宣告變更以及新近可解析的匯入會使該次重複使用失效；目錄掃描則保守地相依於完整目錄。
檔案監視器通知與分析請求同樣會偵測已變更的磁碟原始碼與資訊清單。

位於專案內部但不在其設定原始碼根目錄內的開啟項目，也會參與分析。它們相對於專案的模組所有權與
精確緩衝區位元組會進入同一份原始碼世代；服務無須先儲存它們或搜尋額外目錄。
這些項目在開啟期間均會參與分析。匯入、型別與導覽使用與一般專案原始碼相同的登錄表。
若兩個原始碼檔案宣告了相同的模組，將會因其模稜兩可而被拒絕；任一方都不會覆寫另一方。
明確的指令碼模式不會繞過此規則，也不允許項目取代已安裝的程式庫模組。
當專案命名空間已設定時，模組所有權會被保留。具有相同後綴的本機模組與相依模組會維持各自獨立的識別；
模稜兩可的相對請求必須加以限定，而非依註冊順序擇一。

每組發布的診斷都包含其文件版本；快照請求亦會傳回依據有效原始碼、專案組態與程式庫識別衍生出的
專案世代雜湊。文件版本與重新開啟的化身（reopen incarnations）維持各自獨立的發布守衛。
陳舊的診斷世代無法取代目前結果。`verum/getProfile` 會在 `compilationMetrics.projectChecks`
中回報已完成的專案檢查，使未變更文件的重複使用行為可被觀測。位置採用 LSP UTF-16 欄號，
包含非 BMP 字元與 CRLF 換行符號。若無工作區根目錄，分析會維持模組局部範圍。

發行的 CLI 會將其內嵌標準程式庫型別中繼資料提供給此服務。程式庫匯入使用編譯器的模組匯出投影與型別檢查器，
包含宣告所有權、公開可見度、常數與靜態值。快照包含 `library_metadata.sha256`；此成品識別亦會參與
專案世代雜湊的計算。沒有原始碼文字的程式庫符號僅提供型別資訊，而不會捏造導覽位置。

獨立宿主可提供相符的發行版 `.core_metadata` 成品。若無該成品，`analysis_scope` 會回報以內建項目
進行分析。編輯器服務不會載入從登錄檔安裝的二進位 cog。純原始碼的全面協定植入（blanket protocol seeding）
仍由編譯器負責。空的診斷清單涵蓋的是開啟中的模組主體與可用的相依性宣告，而非每個相依性主體或全專案契約。
建置驗收請使用 CLI 專案檢查器。選擇性的磁碟 lint 僅在已儲存的原始碼與緩衝區相符時執行；
游標精化型別驗證則是獨立的請求。

診斷範圍屬於產生它們的檔案與原始碼修訂版本。匯入相依性時發現的錯誤會發布給該相依性（包含已關閉的檔案）；
診斷拉取回應（diagnostic pull responses）會將它們列為關聯文件報告。文件快照會在 `dependency_diagnostics`
中連同來源 URI 與 SHA-256 揭露這些診斷，與目前緩衝區的診斷分開呈現。Unicode 欄號採用 LSP UTF-16 座標。

`verum/documentSnapshot` 與 `verum/projectSnapshot` 請求會向 Studio、VS Code 的架構檢視以及經過審查的
代理工具揭露這些相同的宣告、已解析繫結、原始碼雜湊、專案修訂版本與擷取問題。原始碼擷取上限為
4,096 個檔案、單檔 512 KiB 以及總計 64 MiB；超過任一上限會回報分析不可用，而非保留較舊的世代。
明確的原始碼程式庫目錄可透過啟動時的 `initializationOptions.libraryRoots` 對應（從 cog 名稱對應至絕對原始碼根目錄）提供。
自訂建置功能選擇、相對於檔案的掛載（file-relative mounts）與二進位封存檔載入仍屬於編譯器建置的職責。

### 無損 IDE 語法樹 {#lossless-ide-syntax-tree}

開啟的文件會透過無損增量語法樹管線（附帶 `AstSink` 的 `LosslessParser` / `EventBasedParser`）
進行剖析，在為診斷、導覽與重構提供語意 AST 的同時，完整保留來回無損的原始碼文字。

涵蓋所有表面拼寫形式的協定宣告 — `protocol`、`context protocol`、`context type ... is protocol`、
`type ... is protocol` 以及 `unsafe type ... is protocol` — 都會直接委派給標準編譯器文法，
而非獨立的精簡剖析器。無損具體語法樹與降階後的標準 `TypeDecl` 協定載體皆會保留精確的 `FileId` 識別、
位元組精確的跨距、相鄰的前導外部屬性（例如 `@cfg` 與 `@deprecated`）、可見度修飾符（包含受限的
`public(in ...)`）、泛型參數、`extends` 約束、`where` 與 `where meta` 子句、關聯型別與常數，
以及上下文方法簽章。當語法復原在格式錯誤的協定宣告內執行時，每項復原的剖析器診斷都會在其精確的
出錯符記（token）跨距處發出。

### 程式碼導覽 {#code-navigation}

- **移至定義 / 宣告 / 型別定義 / 實作。**
- **尋找參考** — 包含協定方法分派。對於透過 `mount` 引入的函式，伺服器會跨開啟檔案追蹤宣告，
  包含透過匯入別名進行的呼叫。相同名稱的區域繫結屬於不同的宣告。
- **文件符號** — 可折疊的頂層項目樹狀檢視。
- **工作區符號** — 跨 cog 模糊搜尋。
- **文件醒目提示與連結** — 相同符號醒目提示與可點擊的 `mount` 連結。
- **選取與折疊範圍** — 具語法感知的展開／縮小選取與程式碼折疊。
- **呼叫階層** — 誰呼叫了此函式，以及它呼叫了誰。
- **型別階層** — 誰實作了此協定，以及誰擴展了該協定。
- **Code lens 與內嵌除錯值** — 可執行的進入點與除錯器值檢視。

### 編輯功能 {#editing}

- **自動完成** — 具上下文感知、`.` 後方的協定方法、`match` 中的模式補全、`mount` 後方的模組項目。
  具有有限允許值集合的屬性引數會發出 LSP 選擇片段：輸入 `@inline(` 會在內嵌提供
  `always | never | hint | release`；`@repr(` 提供 `C | packed | transparent | cache_optimal`；
  `@optimize(` 提供 `none | size | speed | balanced`；`@device(` 提供 `cpu | gpu`。
- **簽章協助** — 輸入呼叫時的即時引數提示。
- **懸停資訊** — 完整型別、精化型別、契約、屬性、文件註解，以及計算出的**有效**屬性
  （例如「已提升為 `&checked`」）。
- **內嵌提示（Inlay hints）**：
  - `let` 繫結上的推論型別。
  - CBGR（基於權能與世代的參考）層級（提升後的 `&T` → `&checked T`）。
  - 權能位元（`Database with [Read]`）。
  - `using [...]` 上下文子句（當隱含存在時）。
  - 精化述詞（當推論得出時）。
- **重新命名** — 具符號感知並遵守可見度。對於已掛載（mounted）的函式，請先開啟匯入中的檔案
  再重新命名宣告。若專案圖識別出有已關閉的匯入端，伺服器會拒絕重新命名以避免部分編輯。
  它同時會拒絕模稜兩可的編輯，以及會覆寫區域匯入別名的變更。
- **程式碼動作（Code actions）**：
  - 自動匯入。
  - 衍生缺少的協定方法。
  - 新增 `@verify(...)` 標註。
  - 拆分／合併 `match` 分支。
  - 在證明成功處提升至 `&checked`。
  - 將 `if let` 轉換為 `match`。
  - 內嵌展開巨集。
  - 具備自動 `using [...]` 傳播的「擷取函式」。

### 格式化 {#formatting}

- 透過 `verum fmt` 提供**全檔案、範圍與輸入時格式化**（於 `}`、`;`、`\n` 以及 `|>` 管線的 `>` 時觸發）
  （當 `fmt.enabled` 為 `false` 時改用 LSP 內建備援格式化器）。
- 可透過 `verum.toml` 或 `.verum.toml` 中的 `[fmt]`（或 `[format]`）設定：

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### 重構 {#refactoring}

- **擷取函式 / 變數。**
- **內嵌函式 / 變數。**
- **轉換精化型別形式** — 內嵌 ↔ 型別層級 ↔ 裸 `requires` 子句。
- **提升 / 下沉（Lift / sink）** — 在區塊結構中上下移動繫結。
- **去糖化（Desugar）** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`。

### 語意符記 {#semantic-tokens}

基於靜態分析的細粒度語法醒目提示：

- 區分**未使用**／已變更／已移動的變數。
- 以不同顏色標示**攜帶權能的參考**。
- 指出**已驗證**與未驗證的程式碼路徑。
- 為**純函式**與使用上下文或具副作用的函式呈現不同色調。

## 組態設定 {#configuration}

伺服器會遵守用戶端透過 `initializationOptions`（於啟動時）**以及**透過
`workspace/didChangeConfiguration`（即時套用，無須重新啟動）傳送的每一項組態調整項。
透過 `workspace/didChangeConfiguration` 推送的巢狀
`{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
物件會被扁平化至下方所示的相同 `LspConfig` 鍵。

### `initializationOptions` 鍵 {#initializationoptions-keys}

| 鍵 | 型別 | 預設值 | 用途 |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | 精化型別診斷的總開關。 |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | 單次呼叫期限：100 ms、1 s，或設定的 `verificationTimeout`。 |
| `showCounterexamples` | bool | `true` | 在診斷中包含具體反例。 |
| `maxCounterexampleTraces` | int | `5` | 反例中執行追蹤步驟的上限。 |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | 游標精化型別驗證所採用的求解器無關驗證策略（`"disabled"` 會停用背景工作執行緒查詢並傳回 `unknown`）。 |
| `verificationTimeout` | int (ms) | `50` | 即時游標驗證的單次查詢驗證逾時（亦接受別名 `smtTimeout`）。 |
| `cacheValidationResults` | bool | `true` | 快取驗證查詢，使未變更的精化型別無須重複執行。 |
| `cacheTtlSeconds` | int | `300` | 快取項目存留時間（TTL）。 |
| `cacheMaxEntries` | int | `1000` | 快取容量。調降容量時會驅逐最舊的項目。 |
| `cbgrEnableProfiling` | bool | `false` | 開啟 CBGR 執行期剖析檢測。 |
| `cbgrShowOptimizationHints` | bool | `false` | 選擇性開啟的 CBGR 內嵌提示（`0ns` / `~1.5ns` 徽章）。 |
| `verificationShowCostWarnings` | bool | `true` | 當函式驗證速度過慢時發布診斷。 |
| `verificationSlowThresholdMs` | int | `5000` | 判定函式為「慢速」的閾值。 |
| `lint.enabled` | bool | `true` | 在發布診斷期間對已儲存文件執行 `verum lint`（扁平別名：`lintEnabled`）。 |
| `lint.profile` | string \| null | `null` | 轉發給 `verum lint` 的選擇性 `--profile NAME`（扁平別名：`lintProfile`）。 |
| `lint.binary` | string \| null | `null` | 用於 lint 的 `verum` 二進位檔明確路徑（`null` 則使用 `PATH`；扁平別名：`lintBinary`）。 |
| `fmt.enabled` | bool | `true` | 將 `textDocument/formatting` 路由至 `verum fmt`（`false` 則退回至 LSP 內建格式化器；扁平別名：`fmtEnabled`）。 |
| `fmt.binary` | string \| null | `null` | 用於格式化的 `verum` 二進位檔明確路徑（`null` 則使用 `PATH`；扁平別名：`fmtBinary`）。 |
| `libraryRoots` | Record\<string, string\> | `{}` | 選填的啟動時期對應，將 cog 名稱對應至原始碼程式庫的絕對原始碼根目錄。 |

伺服器會在 `initialize` 時套用這些鍵一次，並在每次收到
`workspace/didChangeConfiguration` 時重新套用。快取會就地進行 `resize` —
當新容量允許時，暖機項目會繼續保留。請注意 `verum_lsp` 是從 LSP 的
`initializationOptions` 與 `workspace/didChangeConfiguration` 讀取組態，
而非從 `verum.toml` 中的 `[lsp]` 區段讀取。

### 編輯器端覆寫（VS Code） {#editor-side-overrides-vs-code}

VS Code 擴充套件會在 `settings.json` 中提供這些 `verum.*` 設定，並於啟動與即時組態變更時轉發其伺服器端鍵：

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="VS Code 結構描述與完整 LSP 初始化選項"}

`verum.lsp.smtTimeout` 會作為 `smtTimeout` 轉發（`verum lsp` 同時接受該鍵與 `verificationTimeout`）。其餘伺服器端鍵 `verificationEngine`、`verificationTimeout`、`lint.*`、`fmt.*` 與 `libraryRoots` 則是透過 LSP 的 `initializationOptions` 直接由 `verum lsp` 接受（例如在 Neovim 或自訂 LSP 用戶端中），而非宣告於 VS Code 擴充套件資訊清單的設定之中。

:::

### 自訂 `verum/*` JSON-RPC 方法 — 架構 {#custom-verum-json-rpc-methods-architecture}

支援的 `verum/*` 方法列於[自訂 LSP 擴充功能](#custom-lsp-extensions)。其呼叫路徑如下：

1. 用戶端透過 stdio / TCP / pipe 傳輸層傳送 `verum/validateRefinement`（或類似請求）。
2. LSP 路由器分派至透過標準自訂方法鏈註冊的對應 `handle_*` 非同步方法。
3. 精化型別處理常式會擷取開啟中的文件並分析該精確原始碼。驗證作業會將 SMT 工作傳送至專用的
   `verum-smt-worker` 執行緒。若文件在分析期間遭到變更、關閉或重新開啟，回應將被拒絕。
4. 背景工作執行緒獨佔擁有求解器配接器上下文；它透過 `tokio.sync.oneshot` 傳回 `SmtCheckResult`。
   跨越 await 邊界的僅有 `Send` 型別。
5. `getEscapeAnalysis` 與 `getProfile` 不會觸及 SMT 層 — 它們直接在處理常式的非同步上下文中執行。

互補的用戶端介面：

- `verum.showEscapeAnalysis`（VS Code 命令）會重新定位游標並呼叫 `editor.action.showHover` —
  懸停氣泡中已包含伺服器傳回的完整 CBGR Markdown。
- 快速修正／提升至 checked 亦可透過標準 `textDocument/codeAction` 取得，LSP 本身已路由該請求。
- `verum profile` / `verum verify --profile` CLI 命令仍是非互動式的進入點。

## 編輯器整合 {#editor-integration}

### VS Code {#vs-code}

從 Marketplace 安裝 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)，
或在終端機中執行以下命令。此擴充套件需要 VS Code 1.150 或更新版本。

```bash
code --install-extension MaximSereda.verum-vscode
```

VS Code 擴充套件專屬功能：

- 內嵌反例探索器。
- 「在游標處執行測試」code lens。
- 具備明確未定（inconclusive）結果區分的顯式游標精化型別驗證。

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains IDEs {#jetbrains-ides}

從 Marketplace 安裝 **Verum** 外掛程式。它會註冊一個原生 LSP 用戶端，
並在 IntelliJ 意圖選單（intention menu）中提供 Verum 專屬的快速修正。

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / 任何支援 LSP 的編輯器 {#kate-sublime-any-lsp-capable-editor}

通用 LSP 設定：命令 `verum lsp`，根目錄標記 `verum.toml`，檔案類型 `.vr`。

## 自訂 LSP 擴充功能 {#custom-lsp-extensions}

除了標準 LSP 3.17 之外，Verum 伺服器還會路由以下 JSON-RPC 方法：

| 方法                         | 用途                                                                                                        |
|------------------------------|-------------------------------------------------------------------------------------------------------------|
| `verum/stdlibSource`         | 傳回 `core.*` 模組 URI 的內嵌標準程式庫原始碼文字（用於跳轉定義至標準程式庫）。                           |
| `verum/validateRefinement`   | 驗證游標位置處的精化型別；傳回包含反例與快速修正編輯的 `{ status, valid, diagnostics, performance_ms }`。 |
| `verum/promoteToChecked`     | 附帶證明註解將 `&T` → `&checked T` 升級；傳回要套用的 `TextEdit` 清單。                                     |
| `verum/inferRefinement`      | 從符號的使用處推論出最緊緻的精化型別；傳回 `{ inferred_type, confidence, usages, edits }`。                 |
| `verum/getEscapeAnalysis`    | 游標下參考符號的 CBGR 逃逸分析報告；傳回 `{ markdown, range, sigil, tier, derefCostNs, promotable }`。     |
| `verum/getProfile`           | 傳回儀表板 webview 所使用、已快取的逐文件編譯／CBGR 效能剖析摘要。                                       |
| `verum/documentSnapshot`     | 傳回開啟中文件的 `verum-document-analysis/1`（原始碼雜湊、版本、診斷、宣告、上下文、掛載、相依性診斷）。 |
| `verum/documentEvidence`     | 傳回開啟中文件快照的結構化驗證與分析證據。                                                                 |
| `verum/projectSnapshot`      | 跨開啟中文件與原始碼相依性傳回 `verum-project-analysis/1`（`coverage: "open-documents-and-source-dependencies"`），包含匯入拓撲與程式庫中繼資料。 |
| `verum/checkSnapshot`        | 檢查開啟中的文件（熱路徑）或暫時性替代草稿原始碼，並在返回時還原開啟中的緩衝區。                           |

這些方法皆透過 LSP 服務的自訂方法鏈註冊。驅動精化型別方法的 SMT 配接器工作階段
會在與非同步執行期隔離的專用 OS 執行緒（`verum-smt-worker`）上執行，
因此跨越 `Send` 邊界的 future 絕對不會擷取到非 `Send` 的配接器繫結型別。

## 分析修訂版本與驗證結果 {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot` 接受 `{ textDocument: { uri }, version }` 並傳回
`verum-document-analysis/1`：精確的原始碼雜湊、版本、編譯器診斷、宣告範圍、
上下文需求與掛載。版本不符時會以 `ContentModified` 拒絕。`verum/documentEvidence`
用於檢查開啟文件快照的結構化證據，而 `verum/checkSnapshot` 則檢查熱開啟緩衝區或暫時性草稿原始碼，
並在退出時還原開啟緩衝區。`verum/projectSnapshot` 會跨開啟文件與原始碼相依性傳回
`verum-project-analysis/1`，其覆蓋範圍為 `coverage: "open-documents-and-source-dependencies"`；
這並非全專案證明。[Studio](./studio.md) 與 [VS Code 擴充套件](./vscode-extension.md)
皆取用這些共用的投影結果。

精化型別方法使用 snake_case 欄位：`text_document`、`include_proof`、
`inferred_type` 與 `performance_ms`。文件必須在 LSP 工作階段中處於開啟狀態。
`verum/validateRefinement` 會回報下列其中一種狀態：

| 狀態 | 意義 |
|--------|---------|
| `valid` | 所選取的精化型別義務已消解。 |
| `invalid` | 已為該義務找到反例。 |
| `unknown` | 驗證已停用、所選背景工作執行緒不支援、逾時或無法判定。 |
| `not_applicable` | 在游標處未找到受支援的精化型別義務。 |

相容性欄位 `valid` 僅在狀態為 `valid` 時為 true。缺席的義務、遺失的結果或逾時絕不可
被呈現為證明通過。驗證快取會繫結至原始碼內容、游標位置、模式與組態設定。無法判定的結果不會被快取。
將 `verificationEngine` 設為 `"disabled"` 會產生 `unknown`，而非宣稱有效。此游標操作不會確立
全函式或全專案的正確性；針對該類義務請使用驗證命令。

## 效能 {#performance}

語言伺服器結合了三種增量機制，讓編輯操作在大型工作區中依然保持即時回應：

- **宣告與主體分離的介面指紋（Declaration-vs-body interface fingerprinting）**：
  每個模組會將其匯出宣告的跨距無關雜湊與函式主體分開計算。當相依模組僅修改函式主體時，
  未變更的使用端模組會重複使用已快取的型別檢查結果，並就地重新整理定義跨距而無須
  重新對相依模組進行型別檢查；簽章或匯出變更時則會重新檢查受影響的使用端。
- **延遲驗證背景工作執行緒（Lazy verification worker）**：專用的背景驗證執行緒會在
  第一次精化型別驗證請求時才延遲啟動，而非在伺服器啟動時建立，使一般編輯的冷啟動時間保持低延遲。
  精化型別查詢會遵守單次呼叫期限，並在原始碼與設定完全相同時重複使用快取結果；
  超過期限的逾時絕不會計為驗證成功。
- **分片的 `VRMETA2` `CoreMetadataIndex`**：標準程式庫型別中繼資料是從分片的
  `VRMETA2` 附屬檔案載入，在啟動時僅預先解碼模組目錄（對內嵌發行版中繼資料為零複製），
  並在匯入參考到各標準程式庫模組時按需解碼個別模組分片。

## 記錄與診斷 {#logging-and-diagnostics}

由於在 stdio 模式下 `stdout` 與 `stderr` 會承載 LSP JSON-RPC 串流，
`verum lsp` 會將伺服器追蹤記錄附加寫入 `/tmp/verum-lsp.log`：

```bash
tail -f /tmp/verum-lsp.log
```

您也可以將編輯器的 LSP 追蹤層級設為 `"verbose"`，直接在編輯器的輸出面板中
檢視 JSON-RPC 訊息、請求耗時、快取命中率與驗證背景工作執行緒的決策。

## 針對對抗性輸入的強韌性 {#robustness-against-adversarial-input}

LSP 會在編輯器的處理程序中執行，或是作為長期執行的伺服器子處理程序執行；
任何請求處理常式中的 panic 都會中斷語言伺服器連線並迫使手動重新啟動。
Verum 的 LSP 遵守嚴格的**任何輸入皆不 panic（no-panic-on-any-input）**契約：
每一個接收任意文件文字與游標位置的進入點，都必須在不當機的情況下終止，即使面對以下輸入亦然：

- **多位元組 UTF-8 游標** — 組合附加符號（`U+0301`）、4 位元組輔助平面碼點
  （`U+1F980`）、CJK 識別字（`测试`、`函数`）、位於識別字或註解位置的希臘文／西里爾文／
  希伯來文／阿拉伯文字母。透過 LSP 傳輸的游標位置可能會落在多位元組序列中間
  （UTF-16 ↔ UTF-8 欄號捨入）；伺服器會將其夾緊（clamp）至最接近的前一個字元邊界，
  而不會在切片上發生 panic。
- **未成對的分隔符號**（例如 `((((((`、`}}}}}}`、交錯的 `({[<({[<({[<`）。
- **截斷的符記** — 任何關鍵字與結構形式在字詞中間遭到截斷。
- **病態結構輸入** — 256 層深的巢狀泛型、1000 個分支的 `match`、1000 步的方法鏈、
  256 層堆疊的 `@inline` 屬性、64 KB 的單行文件、100K 個空白行的文件。
- **格式錯誤的跳脫序列** — 字串與字元常值中的錯誤跳脫，包含未終止的形式。
- **原始碼中間的 NUL 位元組**。

伺服器的 UTF-8 安全文字原語位於 `verum_common::text_utf8`，並在 LSP、REPL、
診斷系統與位元組碼反組譯器之間共用：

- `clamp_to_char_boundary(text, byte_offset)` — 將位元組偏移量**向下**捨入至
  最接近的前一個字元邊界。
- `safe_prefix(text, byte_offset)` — UTF-8 安全的 `&text[..n]` 替代品。
- `truncate_chars(text, max_chars)` — 依字元數截斷（用於診斷預覽片段）。
- `find_word_bounds(text, byte_offset, is_word_char)` — 傳回位於字元邊界處的
  字詞起始／結束位元組邊界；供 `prepare_rename`、`word_at_position`、`complete_at_position` 使用。

這些原語在熱路徑上為零配置、僅使用標準程式庫（`is_char_boundary` / `char_indices`），
且以 `O(prefix-length)` 執行 — 與它們所取代的有缺陷臨時程式碼具有相同的時間複雜度界限。

## 另請參閱 {#see-also}

- **[CLI](/zh-tw/docs/tooling/cli)** — `verum lsp` 子命令。
- **[Studio](/zh-tw/docs/tooling/studio)** — 使用相同語言服務的圖形化工作區。
- **[REPL](/zh-tw/docs/tooling/repl)** — 逐行互動模式。
- **[安裝](/zh-tw/docs/getting-started/installation)** — 編輯器設定。
