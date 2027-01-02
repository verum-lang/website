---
sidebar_position: 5
title: CLI 指令
description: "Verum 文件：CLI 指令。"
locale: "zh-tw"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/zh-tw/docs/reference/cli-commands"
---

# CLI 指令 {#cli-commands}

完整的 `verum` 指令參考。若需要以使用方式為主的概觀，請參閱
**[工具鏈 → CLI](/zh-tw/docs/tooling/cli)**。

## 專案 {#project}

### `verum new <name>` {#verum-new}

建立新的 Verum 專案。

旗標：
- `-p, --profile <application|systems|research>` — 控制可用語言特性的語言設定檔。
- `-t, --template <binary|library|web-api|cli-app>` — 要產生的專案範本（預設 `binary`）。
- `--lib` — 建立程式庫專案（`--template library` 的簡寫）。
- `--vcs <git|none>` — 要初始化的版本控制系統（預設 `git`）。
- `--path <DIR>` — 在自訂目錄而非 `./<name>` 建立專案。

### `verum init --profile <PROFILE>` {#verum-init-profile}

在目前目錄初始化 Verum 專案。

旗標：
- `-p, --profile <application|systems|research>`（必填）— 控制可用語言特性的語言設定檔。
- `-t, --template <binary|library|web-api|cli-app>` — 要產生的專案範本（預設 `binary`）。
- `--lib` — 建立程式庫專案（`--template library` 的簡寫）。
- `--force` — 覆寫現有的 `verum.toml`。
- `--name <NAME>` — 覆寫專案名稱（預設為目前目錄名稱）。

### `verum deps add <name>` {#verum-deps-add}

新增相依套件。旗標：
- `--version <version>` — 指定版本。
- `--dev` — 僅限開發時期的相依套件。
- `--build` — 僅限建置時期的相依套件。

### `verum deps remove <name>` {#verum-deps-remove}

移除相依套件。

旗標：`--dev`、`--build` — 從 dev/build 區段移除。

### `verum deps update [<package>]` {#verum-deps-update}

更新相依套件（全部或特定套件）。

### `verum deps list` {#verum-deps-list}

旗標：
- `--tree` — 以樹狀結構呈現。

## 建置與執行 {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` 編譯專案或單一 `.vr` 檔案。省略 `PATH` 時會建置目前的專案。

旗標：
- `--profile <NAME>` — 建置設定檔名稱。
- `--refs <managed|checked|mixed>` — 參考安全模式（`managed`、`checked` 或 `mixed`）。
- `--release` — 選擇與 `--profile release` 相同的設定檔。專案預設使用 `dev`。
- `--target <triple>` — 交叉編譯目標。
- `--target-cpu <CPU>` — 選擇目標 CPU 型號。若使用 AVR 開發板，請選擇與板上微控制器相符的型號，例如 `atmega328p`。
- `--target-features <FEATURES>` — 以逗號分隔各項功能，不加空格，加上 `+` 或 `-` 前置符號以啟用或停用。如果值以減號開頭，請使用 `=`。這兩個選項會分別覆寫 `[llvm].target_cpu` 和 `[llvm].target_features`，互不影響。
- `--features <list>` — 啟用功能特性。
- `--all-features`、`--no-default-features`。
- `-j <N>` / `--jobs <N>` — 並行工作數。
- `--timings` — 各階段耗時報告。
- `--verify <strategy>` — 覆寫驗證策略
  （`runtime | static | formal | fast | thorough | certified | synthesize`）。
- `--smt-stats` — 編譯後印出驗證路由遙測資訊。
- `--lto <thin|full>`、`--static-link`、`--strip`、`--strip-debug`。
- `--emit-obj` — 產生可重定位目的檔（`.o`），略過連結。不能與 `--emit-asm`、`--emit-llvm`、`--emit-bc` 或 `--emit-vbc` 同時使用。
- `--emit-asm` — 產生所選目標平台的組合語言程式碼（`.s`），略過連結。
- `-o <FILE>` / `--output <FILE>` — 僅在使用 `--emit-obj` 或 `--emit-asm` 時指定輸出檔。輸出路徑必須與輸入路徑不同。相對路徑以執行命令時的工作目錄為基準。
- `--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc`。
- `--windows-subsystem <console|gui>` — Windows PE 子系統（預設 `console` 或 `gui`；在非 Windows 目標上會忽略）。
- `--keep-temps` — 保留中間產物。
- `--deny-warnings`、`--strict-intrinsics`、`--strict-codegen`、`--lenient`。
- `-D <lint>`、`-W <lint>`、`-A <lint>`、`-F <lint>`。

若要強制要求公開 API 提供說明，並在產生程式碼前找出文件中不一致的內容，請使用下列選項建置專案或單一 `.vr` 檔案。

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| 代碼 | 建置規則 | 預設值 | 修正方式 |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | 在公開宣告前加上 `///` 說明。 |
| `DOC002` | `doc_integrity` | `-W` | `[Type](#Type)` 等連結必須指向同一模組中唯一可見的目標宣告。 |
| `DOC003` | `doc_integrity` | `-W` | 在 `@param` 後填入宣告中的參數名稱，並在同一行寫下說明。每個參數只寫一次。 |
| `DOC004` | `missing_param_docs` | `-A` | 為每個具名參數補上 `@param value 說明`，名稱須與簽章一致。 |
| `DOC005` | `doc_integrity` | `-W` | 修正 `verum,check` 程式碼區塊的語法。剖析器會略過一般的 `verum` 範例。 |
| `DOC006` | `doc_integrity` | `-W` | 為每個公開宣告指定唯一的文件錨點。 |

`-A` 停用規則，`-W` 發出警告，`-D` 和 `-F` 會在違反規則時讓建置失敗。最嚴格的設定優先。`-D warnings` 將警告提升為錯誤，以 `-A` 停用的規則仍維持停用。

### `verum run [FILE]` {#verum-run-file}

執行單一 `.vr` 檔案（預設使用直譯器）、專案目錄（依設定的
`[codegen].tier`，預設為 `aot`），或使用 `-` 從標準輸入執行指令碼。

旗標：
- `-e, --eval <EXPR>` — 直接在記憶體中求值行內 Verum 程式碼或運算式
  （純運算式會自動印出；多陳述式指令碼會按原樣執行）。
- `--interp` — 透過 Tier 0 VBC（Verum 位元組碼）直譯器執行（覆寫專案層級）。
- `--aot` — 透過 LLVM AOT 編譯為原生碼並執行；與 `--interp` 互斥。
- `--tier <interpret|aot>` — 明確的執行層級選擇器，覆寫 `[codegen].tier`。
- `-r, --release` — 套用 `release` 設定並保留選定的執行層級。指令碼中明確指定的 `[profile].opt-level` 優先。
- `--timings` — 將實際執行路徑與耗時寫入 `stderr`，包括命中快取的情況。使用 AOT 時，計時在原生程式啟動前結束。
  在專案根目錄再次執行 `verum run --interp --timings .`。`ProjectCachedVbc` 表示直譯器重用了快取中的位元組碼。`ProjectInterpreter` 表示 Verum 重新編譯了專案。
  在虛擬機器中執行時，即使命中位元組碼快取，`stderr` 也會輸出 `Baseline JIT` 及後續的 JSON。`policy` 表示執行權限，`code_bytes` 表示產生的位元組數，`returned` 統計邏輯上返回虛擬機器的次數，包括正常結束迴圈的情況。
- `--allow <SCOPE>`（可重複）— 新增指令碼權限授權（`<kind>[=<targets>]`，
  例如 `fs:read=./data`、`net=api.example.com:443`、`env=APP_MODE`）。
- `--allow-all` — 無條件授與所有指令碼權限類型；與 `--deny-all` 互斥。
- `--deny-all` — 移除所有指令碼權限，包含 frontmatter 中的授權；與 `--allow-all` 互斥。
- `--stdin-filepath PATH` — 將直譯的標準輸入（`-`）解析為此專案檔案而不寫入磁碟，包含其專案匯入。
- `--stdin-mode source|script` — 該標準輸入進入點的剖析原則。`source`
  會保留模組宣告與指令碼標頭；`script` 亦允許頂層裸陳述式。需要搭配 `--stdin-filepath`；省略模式時會保留 CLI 標準輸入指令碼的預設行為。匯入的檔案會保留其原始碼宣告的模式。
- `--` 之後的引數會轉傳給程式。
- `--runtime-report FILE` — 寫入有界的 CBGR（基於權能與世代的參考）錯誤、VBC（Verum 位元組碼）方法分派
  量測資料以及非同步任務結果；需要搭配 `--interp` 與來源檔案、
  標準輸入（`-`）或運算式（`-e`），不適用於專案執行。
  輸出必須為新檔案；會拒絕現有檔案與符號連結。
- `--runtime-run-id ID` — `--runtime-report` 的選用呼叫識別碼；
  若未指定則會產生 UUID。接受 1–128 個 ASCII 字母、數字、`-`、`_` 或 `.`。

執行期報告會分別識別提交的原始碼位元組與 CLI 準備的
原始碼。對於 `-e`，提交的原始碼為產生的 `print` 陳述式。
編譯器拒絕會導致無法取得觀測資料；終止處理程序則可能
留下不完整的報告。取用端在使用前必須檢查架構、執行識別碼與原始碼
雜湊。擷取限制與原始碼導覽請參閱
[Studio 執行期觀測](../tooling/studio.md#inspect-runtime-diagnostics)。執行期觀測無法建立
未執行路徑的記憶體安全性。

### `verum check [PATH]` {#verum-check-path}

僅進行型別檢查。

旗標：
- `--workspace` — 檢查所有工作區成員。
- `--parse-only` — 明確在語法檢查後停止。
- `--script` — 在所選進入檔案中允許頂層陳述式；不可用於專案或與 `--workspace` 併用。

一般檢查會執行型別分析。`@skip`、
`@test: parser` 或 `@expect` 等測試執行器註解不會改變編譯器檢查行為。

無錯誤的專案檢查（`0` 個錯誤）會快取於磁碟上的
`target/.verum-check-cache/v1.bin`（`CheckCache`），以 BLAKE3 專案指紋作為索引鍵，
該指紋涵蓋編譯器二進位檔身分、解析後的標準程式庫身分與
覆寫、目標／cfg／verify／語言選項、資訊清單位元組，以及跨專案與本機路徑相依
cog 的每個已排序 `(module_path, physical_path, content_blake3)`。
失敗的執行絕不會被快取；帶有警告的無錯誤執行在快取命中時會重播完全一致的
序列化診斷資訊。設定 `VERUM_NO_CHECK_CACHE=1` 可繞過快取。

### `verum test` {#verum-test}

在 `tests/` 和 `core-tests/` 中探索 `@test`、`@property` 與 `@test_case` 函式，
並針對二進位檔內嵌的預編譯標準程式庫封存檔（`runtime.vbca` 與 `runtime.core_metadata`）執行它們，
無需相鄰的 `core/` 原始碼目錄。層級由 `--interp` / `--aot` 控制（預設：
AOT；無論設定為何，屬性測試一律透過直譯器執行
— 請參閱 **[工具鏈 → 屬性測試](/zh-tw/docs/tooling/property-testing)**）。

僅當套件名稱為 `core` 且所在的 `core/` 目錄含有 `mod.vr` 時，才會額外搜尋 `../core-tests/`。

篩選：
- `--filter <STR>` — 測試名稱的子字串比對。
- `--exact` — 要求完全比對而非子字串比對。
- `--skip <PATTERN>` — 排除名稱包含 `PATTERN` 的測試；可重複指定。
- `--include-ignored` — 執行所有測試，包含標記為 `@ignore` 的測試。
- `--ignored` — 僅執行標記為 `@ignore` 的測試。
- `--list` — 印出探索到的測試並結束而不執行。

層級：
- `--interp` — Tier 0 直譯器。選取多個測試檔案時，Verum 通常會為每個檔案啟動獨立的行程。
- `--aot` — Tier 1 為每個測試產生原生二進位檔（預設）。
- `--tier interpret|aot` — 相同功能，長格式旗標。

執行期：
- `--release`。
- `--nocapture` — 不抑制 stdout/stderr 輸出。
- `--test-threads <N>` — 使用同一狀態目錄的 `--interp` 和 `--aot` 執行作業共用兩個工作名額。使用 `--test-threads 1` 可循序執行測試套件。
- `--coverage` — 在 AOT 測試二進位檔上啟用每個函式的進入計數器涵蓋率插樁（不含外部設定檔匯出）。

輸出：
- `--format pretty|terse|json|junit|tap|sarif`（預設 `pretty`）。
  `json` 為 NDJSON（每個測試一筆事件加上摘要）。`junit`、`tap`
  與 `sarif` 會省略前言，輸出單一可剖析的文件
  以供 CI 匯入。

### `verum bench` {#verum-bench}

探索 `@bench` 函式，並使用時間預算驅動的取樣（Criterion 慣例）
量測每個函式的耗時。

篩選：
- `--filter <STR>`。

層級：
- `--interp` / `--aot` / `--tier interpret|aot` — 預設為 AOT。
  直譯器為處理程序內執行（不需要 `fn main()`）；AOT 會為每個
  `@bench` 函式合成一個驅動程式二進位檔。

取樣：
- `--warm-up-time <SECS>`（預設 `3.0`）。
- `--measurement-time <SECS>`（預設 `5.0`）。
- `--min-samples <N>`（預設 `10`）。
- `--max-samples <N>`（預設 `100`）。
- `--sample-size <N>` — 固定反覆次數（覆寫時間預算）。

輸出：
- `--format table|json|csv|markdown`（預設 `table`）。
  報告的統計資料：中位數、平均數、標準差（stddev）、絕對中位差（MAD）、拔靴法 95% 信賴區間（bootstrap 95 % CI）、
  Tukey 1.5×IQR 離群值計數。

基準線：
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`。
- `--baseline <NAME>` — 將目前執行結果與已儲存的基準線比對差異。
- `--noise-threshold <PCT>`（預設 `2.0`）— 低於此百分比的
  效能退化會被歸類為雜訊。

### `verum fmt` {#verum-fmt}

旗標：
- `--check` — 若未格式化則回傳錯誤（CI 模式）。
- `--stdin` — 從標準輸入讀取原始碼並將格式化後的輸出寫至標準輸出。
- `--stdin-filename <PATH>` — 從 `--stdin` 讀取時用於診斷訊息的檔案名稱。
- `--threads <N>` — 多檔案格式化時使用的工作執行緒數。
- `--on-parse-error <MODE>` — 檔案剖析失敗時的行為（`fallback`、`skip` 或 `error`；預設為 `fallback`）。
- `--verbose`。

### `verum lint` {#verum-lint}

Verum 的靜態分析套件。可透過 `verum.toml` 中的 `[lint]` 區塊進行設定；
完整結構定義請參閱 **[參考 → Lint 設定](/zh-tw/docs/reference/lint-configuration)**
（包含每條規則的嚴重性、設定檔、個別檔案覆寫、
架構分層、命名慣例，以及 Verum 特有的精化／
權能／上下文／CBGR（基於權能與世代的參考）層級／驗證原則區塊）。

旗標（擴充現有的 `--fix` / `--deny-warnings`）：

- `--fix` — 在可用處套用自動修正。
- `--deny-warnings` — 將所有警告視為錯誤（CI 閘門）。
- `--profile <NAME>` — 套用 `[lint.profiles.<NAME>]`。亦可透過
  `VERUM_LINT_PROFILE` 環境變數選擇。
- `--explain <RULE>` — 印出該規則的文件、違規範例
  以及建議的修正方式。
- `--open` — 在系統瀏覽器中開啟該規則的線上文件頁面
  （需搭配 `--explain <RULE>`）。
- `--inspect` — 檢查已儲存的工作區原始碼，並輸出帶有審查修訂的
  修訂版繫結 JSON 報告（與標準 lint 旗標互斥）。
- `--list-rules` — 列出所有已知規則及其類別與預設
  嚴重性。
- `--validate-config` — 僅執行設定載入器的驗證器；
  結束代碼為 0 或非零。適用於 pre-commit 掛鉤。
- `--since <GIT_REF>` — 僅檢查自該參照以來變更的檔案
  （`HEAD~1`、`origin/main`、`abc123` 等）。
- `--severity <LEVEL>` — 報告此等級或更高的問題
  （`error | warn | info | hint`）。
- `--format <FMT>` — `pretty`（預設）| `human` | `json` | `sarif` |
  `github-actions`（`gha`）| `tap`。
- `--watch` — 在檔案變更時重新執行 lint。先執行初始掃描，接著
  監看器會對檔案系統事件進行防彈跳處理（300 ms）並重新執行
  管線。橫幅行（`Watching for changes`、`change detected`）
  會輸出至 stderr。
- `--watch-clear` — 與 `--watch` 相同，但在每次重新執行前清除螢幕
  （ANSI `2J` + 游標歸位）。
- `--threads <N>` — 逐檔階段的 rayon 工作執行緒數。
  `0` = 循序執行（除錯輔助）。預設為邏輯 CPU 核心數。
- `--no-cache` — 本次執行繞過逐檔摘要快取
  （亦可設定 `VERUM_LINT_NO_CACHE=1`）。
- `--clean-cache` — 清除 `target/lint-cache/` 並結束。具冪等性。
- `--baseline <FILE>` — 讀取預先記錄的抑制集合；符合項目的即時
  問題會被靜音（並附帶計數行）。
- `--write-baseline` — 將目前執行結果的問題集合快照至
  `.verum/lint-baseline.json`（或透過 `--baseline` 傳入的路徑）
  並無論問題數量為何皆以 0 結束。
- `--no-baseline` — 即使預設路徑檔案存在，仍停用基準線讀取路徑。
- `--max-warnings <N>` — 若警告數超過 `N` 則執行失敗
  （當同時設定時會取代 `--deny-warnings`；`N=0` 等同於
  `--deny-warnings`）。
- `--new-only-since <GIT_REF>` — 與 `--since` 類似，但額外
  過濾掉在 `<GIT_REF>` 時即已存在的問題 —
  僅浮現由目前分支引入的問題（與 `--since` 互斥）。
- `--list-groups` — 列出所有 lint 群組（`verum::correctness`、
  `verum::strict`、`verum::pedantic`、`verum::nursery`、
  `verum::deprecated`）以及各群組包含的規則。

`verum lint` 的單一規則嚴重性覆寫係於 `verum.toml` 的 `[lint.severity]` 中設定，
或透過原始碼內的 `@allow` / `@warn` / `@deny` 屬性設定；
`-D` / `-W` / `-A` / `-F` 旗標適用於 `verum build` 編譯器 lint，而非 `verum lint`。

#### 使用 `--format json` 時的輸出順序 {#output-ordering-with-format-json}

當 `--format json` 生效且未設定 `--baseline` /
`--write-baseline` / `--fix` 時，`verum lint` 會以**串流模式**執行：
每個檔案的逐檔階段一完成，其診斷資訊便會立即排清至 stdout。
輸出順序為非決定性（依工作執行緒完成順序）。架構穩定的
識別鍵為 `(rule, file, line, column)`；需要已排序清單的取用端
可於事後依這些鍵排序。其他格式（pretty / human / sarif / tap / gha）
以及基準線／修正路徑會緩衝為單一區塊並依現有的已排序順序輸出。

### `verum doc` {#verum-doc}

請在專案根目錄執行。產生器從 `src/**/*.vr` 中的 `//!` 讀取模組概述，從 `///` 或 `@doc` 讀取說明。獨立的 `.md` 檔案不在處理範圍內。

- `--format <html|markdown|md|json>` — 公開 API 的索引與模組頁面會寫入 `target/doc`。索引預設為 `index.html`，兩種 Markdown 寫法皆會產生 `index.md`，JSON 則產生 `index.json`。
- `--document-private-items` — 納入私有宣告並另外輸出至 `target/doc-private`。請僅發布公開 API 的目錄。
- `--open` — 產生成功後開啟索引。
- `--no-deps` — 僅匯出目前的專案。這也是預設行為。

文件問題會產生診斷訊息。若原始碼剖析失敗，系統會保留不完整的頁面（JSON 中標為 `"partial": true`），命令會傳回非零的結束代碼。產生器不會檢查範例的型別，也不會執行範例。驗證註記會記錄要求的驗證方式，證明結果須另行取得。

### `verum doc-render` {#verum-doc-render}

自動論文文件產生器 — 將互相參照的 `.vr` 文件語料庫（定理、引用）
渲染為單一可發表的產物。子指令：

- `render` — 將語料庫渲染為單一文件。
- `graph` — 匯出引用圖（引用方 → 被引用方）。
- `check-refs` — 稽核損壞的交叉參照，並在發現任何懸空引用時
  **以非零代碼結束**（利於 CI 整合）。

共用旗標：`--verbose` / `--quiet`、`--color <auto|always|never>`。

### `verum clean` {#verum-clean}

旗標：
- `--all` — 一併清除快取，而不僅是 `target/`。

### `verum watch [COMMAND]` {#verum-watch-command}

監看原始碼變更並重新建置專案（`build`、`test`、`run`）或
重新執行獨立的 `.vr` 指令碼。`COMMAND` 預設為 `build`。
`--` 之後的引數會轉傳給受監看的指令碼。

旗標：
- `--clear` — 每次執行前清除終端機畫面。
- `--aot` — 使用 Tier 1 AOT 而非直譯器編譯並執行受監看的指令碼。

## 驗證 {#verification}

### `verum verify [FILE]` {#verum-verify-file}

對指定的檔案（若省略 `FILE` 則對整個專案）執行形式驗證管線。
另請參閱 **[驗證 → CLI 工作流程](/zh-tw/docs/verification/cli-workflow)**。

**策略**：
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`。**預設為 `proof`**。
  （`runtime` 僅執行執行期檢查；`thorough` 強制驗證迴圈不變量與終止量測；
  `certified` 會在 SMT 之前重新檢查證明核心形成規則；`compare` 對比執行期與證明成本；
  `cubical` 與 `dependent` 則啟用專用的策略管線。）
- `--solver <auto|portfolio|capability>` — 預設為 `auto`。
  選擇驗證分派模式（`auto`、平行 `portfolio` 或 `capability` 路由）。
  未知的值會回傳錯誤並列出可接受的值清單。
- `--timeout <SECONDS>` — 基礎求解器逾時秒數（預設 `120`）。
  會套用各策略的倍率：`fast 0.3×`、`thorough 2×`、
  `certified 3×`、`synthesize 5×`。
- `--smt-proof-preference <FORMAT>` — 當 `Certified` 策略匯出證明追蹤時偏好的
  證明憑證格式（`verum-native | canonical | alethe`）。預設為 `verum-native`。
  僅影響憑證匯出；不會改變內部哪一個引擎解除驗證義務。

**範圍**：
- `--function <NAME>` — 驗證單一函式。
- `--diff <GIT_REF>` — 僅驗證自指定參照以來原始碼有變更的函式
  （`HEAD~1`、`main`、`origin/main`、`abc123` 等）。
  非常適合 CI：`verum verify --diff origin/main`。
- `--verify-profile <NAME>` — 套用來自 `verum.toml` 的具名
  `[verify.profiles.<NAME>]` 設定檔。CLI 旗標仍優先於設定檔；
  設定檔優先於頂層的 `[verify]` 區塊。

**預算與快取**：
- `--budget <DURATION>` — 設定專案時間預算（`120s`、`2m`、`1h` 或秒數）。搭配 `FILE` 使用時，CLI 會發出警告並忽略該預算。
- `--cache` — 寫入並讀取磁碟上的證明快取（預設位於
  `.verum/verify-cache`）。
- `--closure-cache` — 啟用逐定理閉包雜湊增量驗證快取
  （預設根目錄為 `target/.verum_cache/closure-hashes/`）。
- `--closure-cache-root <PATH>` — 覆寫閉包快取根目錄
  （隱含啟用 `--closure-cache`）。
- `--distributed-cache <URL>` — 宣告共用的快取位址，例如
  `s3://bucket/path` 或 `redis://host/`。已貫通管線以供跨執行重用 CI 證明。
- `--ladder` — 透過具型別的驗證階梯分派器路由 `@verify(strategy)` 義務，
  並輸出逐定理裁決（`Closed`、`Open`、`DispatchPending`、`Timeout`）。
  若宣告的策略包含 `thorough` 或 `certified`，每個待處理的定理只計入 `pending_strict` 一次。在 `totals` 中，`dispatch_pending` 包含 `pending_strict`。`hard_failures` 為正時結束代碼為 `105`。`hard_failures = open + timeout + pending_strict`。
- `--ladder-format <plain|json>` — `--ladder` 的輸出格式（預設 `plain`）。

**效能剖析**：
- `--profile` — 顯示分析、證明準備與驗證各自花費的時間。
- `--profile-obligation` — 啟用 `--profile` 並列出最多十個最慢的檢查，包含失敗的嘗試。
- `--export <PATH>` — 啟用 `--profile` 並儲存 JSON 報告。對於單一檔案，請使用 `verum verify src/main.vr --export report.json`。
  專案報告以 `files[].status` 記錄各檔案的結果。證明策略通常記錄於 `mode`。若 `mode` 為 `compare`，則證明策略記錄於 `comparison_strategy`。驗證專案時若只使用 `--mode runtime` 且未進行比較，CLI 會輸出純文字並忽略 `--budget` 和 `--export`。
  對於定理，在使用 `counterexample` 之前請先讀取 `status`。`timeout` 表示時間預算已耗盡，`interrupted` 表示求解器已停止，而 `inconclusive` 表示檢查無法判定目標。若 `failed` 沒有反例，請讀取 `diagnostic` 以了解為何證明仍未關閉。只有已報告的模型會提供可供檢查的輸入。

**除錯**：
- `--dump-smt <DIR>` — 傾印每筆產生的 SMT-LIB 查詢，每個義務一個檔案
  （`<function>-<idx>.smt2`）。驗證器仍會繼續執行；傾印僅為副作用。
  可使用 `--check-smt-formula` 重播傾印的查詢。
- `--check-smt-formula <SMT_FILE>` — 繞過驗證器，將原始
  SMT-LIB 2 檔案直接分派至已設定的求解器，並印出
  `sat | unsat | unknown`。與位置引數 `FILE` 不相容。
- `--solver-protocol` — 在 stderr 記錄每次與求解器的傳送／接收內容（前綴為
  `[→]` / `[←]`）。有助於診斷跨求解器的異常行為。
- `--show-cost` — 印出 SMT 義務成本模型。
- 對專案而言，`--compare-modes` 會比較證明驗證與僅執行檢查的結果。

**互動與整合**：
- `--interactive` — 一次單步執行一個義務。
- `--interactive-tactic` — Ltac2 風格的策略 REPL，印出目標並一次接受一行策略。
- `--lsp-mode` — 在 stdout 上以換行分隔的 JSON LSP `Diagnostic` 形式輸出診斷資訊
  （抑制人類可讀報告）。供透過 JSON-RPC 管線呼叫 `verum verify` 的 IDE 整合使用。

### `verum analyze` {#verum-analyze}

執行靜態分析套件。

旗標：
- `--escape` — CBGR（基於權能與世代的參考）逃逸分析。
- `--context` — 權能上下文分析。
- `--refinement` — 精化型別分析。
- `--all` — 執行全部檢查。

### `verum audit` {#verum-audit}

多模態信任邊界稽核器 — 單一指令，多個由明確旗標閘控的正交稽核。
預設模式（無旗標）會執行**相依性安全公告** + **逐定理座標稽核**。

旗標（特定稽核模式；擇一指定）：
- `--framework-axioms` — 列舉所有 `@framework(name, "citation")`
  標記並依框架分組。若出現格式錯誤的標記則以非零代碼結束。
- `--kernel-rules` — 印出由 `verum_kernel` 實作的 38 條核心推論規則
  （面向稽核人員的可信運算基（TCB）列舉：9 條結構規則、
  6 條立方規則、4 條精化規則、3 條商類型規則、3 條歸納規則、2 條 SMT／公理規則、
  11 條 Diakrisis 規則）。
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  重新檢查證明產物、檢視核心健全性涵蓋範圍，以及報告已註冊的信任擴充。
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — 針對
  已設定的外部證明器重播匯出的產物。
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  跨獨立檢查器實作比較憑證裁決。
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  檢視程式碼產生階段證明（attestation）、反射塔層級、ATS-V 架構解除、
  跨框架橋接解除，或輸出組合稽核套件。
- `--dependent-theorems <AXIOM>` — 列出所有其遞移證明相依於 `<AXIOM>` 的定理。
- `--epsilon` — 所有 `@enact(epsilon = …)` 標記，依 ε 基元分組
  （與 `--framework-axioms` 對偶）。
- `--coord` — 逐定理的 `(Framework, ν, τ)` MSFS 座標
  （預設開啟；`--no-coord` 可退出單純執行 `audit` 時的預設座標檢查）。
- `--accessibility` — 缺少 `@accessibility(λ)` 註記的 `@enact` / `EpsilonOf` 標記
  （Diakrisis Axi-4 閉包檢查）。
- `--hygiene` — 建議性檢查，浮現所有已識別的自我參照表面形式。
- `--hygiene-strict` — 嚴格強制檢查，走訪每個頂層自由函式主體以尋找原始的 `self`；
  非方法函式在語法上無法合法繫結 `self`。違反 `E_HYGIENE_UNFACTORED_SELF` 時以非零代碼結束。
- `--owl2-classify` — OWL 2 分類稽核（子類別閉包 + 循環／互斥違規）。
- `--framework-conflicts` — 已知不相容的框架配對
  （`uip ⊥ univalence` 等）— 若有任何衝突則以非零代碼結束。
- `--round-trip` — 逐定理的 108.T 往返狀態
  （`Decidable` / `SemiDecidable` / `Undecidable`）。
- `--coherent` — 逐定理的 `@verify(coherent*)` α-cert ⟺ ε-cert
  對應狀態。
- `--proof-honesty` — [證明主體清單](../verification/proof-honesty.md)。
  報告宣告形狀、單一應用目標與檔案診斷。
  使用 `--format json` 可取得機器可讀報告。若剖析或原始碼檢查拒絕某個檔案，
  該指令會回傳錯誤並結束。
- `--framework-soundness` — 逐公理的 K-FwAx 分類
  （`sound` / `trivial-placeholder`）。在稽核時鏡像核心端的
  `SubsingletonRegime.ClosedPropositionOnly` 閘門。
- `--coord-consistency` — 逐定理的 `(Fw, ν, τ)` 上確界不變量
  （`consistent` / `verify-lift` / `missing-framework`）。
  在稽核時鏡像核心端的 `check_coord_cite` 檢查，並於發現任何
  `missing-framework` 違規時以非零代碼結束。

共用旗標：
- `--details` — 逐筆公告的完整詳細資訊。
- `--direct-only` — 略過遞移相依套件。
- `--no-coord` — 退出預設開啟的逐定理座標稽核。
- `--format <plain|json>` — 預設 `plain`。`json` 為結構定義穩定的輸出，
  可供 CI 強制執行（例如若 PR 新增了框架公理相依性則建置失敗）。

當以 `--format json` 呼叫時，每種稽核模式會輸出下列檔案之一：
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`。

個別稽核的詳細資訊請參閱：
- [證明誠實性稽核](/zh-tw/docs/verification/proof-honesty)
- [座標一致性 + 框架健全性](/zh-tw/docs/verification/coord-consistency-audit)
- [MSFS 座標](/zh-tw/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

診斷驗證工具鏈 — 已連結的後端、進階功能矩陣（插值、合成、歸因）
以及建議啟用的功能特性。不會觸及使用者程式碼。

旗標：`--json`。

### `verum smt-stats` {#verum-smt-stats}

讀取最近一次驗證工作階段的路由統計資訊。

旗標：
- `--json`。
- `--reset` — 印出後清除統計資訊。

## 證明工具 {#proof-tooling}

證明通道指令操作可由核心檢查的憑證（`.vproof`）、策略指令碼與驗證快取。
所有指令皆接受全域的 `--verbose` / `--quiet` / `--color <auto|always|never>` 旗標，
下方個別指令清單中予以省略。

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

將 `.vr` 原始檔中的定理精化（elaborate）為可由核心檢查的 `.vproof` 憑證。

旗標：
- `--output-dir <DIR>` — 輸出 `.vproof` 檔案的目錄
  （預設：`<source-dir>/elaborated/`）。
- `--allow-empty` — 即使產生的憑證數量為零（所有定理皆被略過），
  仍以 0 結束。若未指定此旗標，全部略過的執行會視為錯誤：
  空白的成功與未接線的閘門無法區分，且在 CI 中會被誤判為通過。

### `verum check-proof <FILE>` {#verum-check-proof}

透過可信核心重新驗證 `.vproof` 證明憑證。

旗標：
- `--meta-mode` — 宇宙提升（universe-lift）重新檢查：在將每個 `Universe(n)`
  解譯為 `Universe(n + 1)` 的情況下重新執行核心，亦即在嚴格更強的宇宙中重播該證明。
  封閉憑證必須在提升 0 時接受且僅在任何更高提升時接受（宇宙累積性）；
  任何不一致表示位移實作錯誤，或是證明結構中存在不健全的宇宙身分相依。
  適合在發佈前作為健全性檢查。
- `--meta-lift <LIFT>` — 明確的提升層級（`--meta-mode` 即為
  `--meta-lift 1`；`--meta-lift 0` 等同於預設執行）。

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

為聚焦的目標草擬證明義務建議。

旗標：
- `--theorem <THEOREM>` — 定理名稱（用於診斷標記與歷史歸因）。
- `--goal <GOAL>` — 聚焦目標的命題呈現；對於多行目標可使用 `--goal -`
  透過標準輸入管線傳入。
- `--lemma <NAME:::SIGNATURE>` — 作用域內的引理（可重複指定）。
- `--max <MAX>` — 最大建議數量（預設 5）。
- `--format <plain|json>`。

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

針對失敗的證明提出修復建議，依失敗類型鍵入。

旗標：
- `--kind <KIND>` — 失敗類型標籤。
- `--field <KEY=VALUE>` — 依類型的結構化欄位（可重複指定）；
  必要鍵依類型而異，缺少必要鍵時會回報指明該鍵的 `InvalidArgument` 錯誤。
- `--max <MAX>`（預設 5）、`--format <plain|json>`。

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

具備逐步策略回饋的即時證明 REPL。子指令：

- `batch` — 以非互動方式執行 REPL 指令，來源可為檔案
  （`--commands`）及／或重複的 `--cmd` 旗標，依 CLI 順序串接執行。
- `tree` — 套用一系列策略並將產生的證明樹輸出為 Graphviz DOT
  （適合搭配 `dot -Tsvg`）；任何核心拒絕皆會以非零代碼結束。

### `verum tactic <COMMAND>` {#verum-tactic}

策略組合子目錄介面。子指令：

- `list` — 列出標準目錄中的每個組合子及其單行語意摘要。
- `explain` — 顯示單一組合子的完整結構化文件。
- `laws` — 列出標準代數定律清單。

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

LCF 風格的失敗關閉（fail-closed）LLM 策略提議器 — 提議僅會透過
核心檢查才被採納，絕不直接信任。子指令：
`propose`、`audit-trail`、`models`。

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

SMT 憑證檢視與配接器報告。結構檢視並不等同於邏輯證明重播；
請參閱[支援的行為](/zh-tw/docs/tooling/cert-replay)。
子指令：`replay`、`cross-check`、`formats`、`backends`。

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

閉包雜湊增量驗證快取。子指令：

- `stat` — 摘要統計：項目數、大小、命中率。
- `list` — 列出所有已快取的定理名稱。
- `get` — 取得單一記錄（指紋 + 裁決）。
- `clear` — 移除所有快取項目（具冪等性）。
- `decide` — 探測快取：針對指定指紋回報 `Skip` / `Recheck`。

### `verum cubical <COMMAND>` {#verum-cubical}

立方型別論（Cubical）／同倫型別論（HoTT）基元目錄。子指令：

- `primitives` — 列出每個基元與單行語意摘要；
  `--category` 可篩選為 `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe` 之一。
- `explain` — 顯示單一基元的完整結構化文件。
- `rules` — 列出所有計算／規約規則。
- `face` — 剖析並驗證面公式（例如 `i = 0 ∧ j = 1`）。

## 效能剖析 {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

檢查原始碼檔案或目前 cog，並報告編譯器所執行的工作量。
若未指定區段旗標，該指令會包含所有可用區段。

| 選項 | 報告中的證據 |
| --- | --- |
| `--cpu`、`--compilation` | 檢查的總計壁鐘時間，以及有記錄耗時的個別編譯器階段。 |
| `--memory` | 編譯器記錄的參考層級，以及從原始碼估算的逐函式 CBGR（基於權能與世代的參考）成本。JSON 報告會包含模型假設。 |
| `--cache` | 保留在編譯器 CBGR 分析快取中的項目數量。 |
| `--all` | 單次檢查產生的全部三個區段。 |
| `--functions a,b` | 依精確的裸名稱或限定名稱篩選函式估算。編譯器耗時與層級計數仍涵蓋完整檢查。 |
| `--hot-threshold PCT`、`--suggest` | 標記模型化 CBGR 額外負荷達到該門檻的函式。預設為百分之五。 |
| `--precision us`、`--precision ns` | 以微秒或奈秒顯示經過時間。 |
| `--json`、`-o PATH` | 在 stdout 輸出單一 JSON 文件，或將報告寫入指定檔案。選項可組合使用。 |

專案模式會在一般專案檢查中一併檢查匯入與已安裝的相依套件。檢查發生錯誤時會以失敗狀態結束。若要量測程式的實際執行效能，請使用基準測試（benchmark）。

## 文件與診斷 {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

印出錯誤代碼的延伸說明（例如 `E0312`，或省略前綴的 `0312`）。

旗標：`--no-color`。

### `verum info` {#verum-info}

編譯器資訊。

旗標：
- `--features` — 已啟用的建置功能特性。
- `--llvm` — LLVM 版本／功能特性。
- `--all`。

### `verum diagnose` {#verum-diagnose}

檢視並匯出由 `verum` 當機報告器擷取的當機報告
（panic 與致命訊號，保存於 `~/.verum/crashes/` 下）。完整格式、
敏感資訊遮罩原則與保留規則，請參閱
**[工具鏈 → 當機診斷](/zh-tw/docs/tooling/diagnostics)**。

除非透過 `VERUM_HOME` 覆寫，否則所有子指令皆從 `~/.verum/crashes/` 讀取。

#### `verum diagnose list` {#verum-diagnose-list}

列出最近的報告，最新的排在最前面。

旗標：
- `--limit <N>`（預設 20）— 限制顯示的項目數量。

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

將單一報告印出至 stdout。預設為最近的一筆。

旗標：
- `REPORT` — `.log` 或 `.json` 檔案的路徑。
- `--json` — 印出結構化格式而非人類可讀記錄。
- `--scrub-paths` — 在印出的輸出中將 `$HOME` 替換為 `~`，並將目前使用者名稱替換為 `<user>`。磁碟上的原始報告不會被修改。

#### `verum diagnose bundle` {#verum-diagnose-bundle}

將最近的報告（成對的 `.log` + `.json`）打包為單一 `.tar.gz`，
方便附加至問題回報。

旗標：
- `-o, --output <path>`（預設 `./verum-crash-bundle-<ts>.tar.gz`）。
- `--recent <N>`（預設 5）。
- `--scrub-paths` — 清理放入封存檔的每個檔案。`~/.verum/crashes/` 中的原始檔案不受影響。

#### `verum diagnose submit` {#verum-diagnose-submit}

透過 `gh` CLI 以最近的報告開啟新的 GitHub Issue。
上傳前一律會清理路徑；同時會印出封存包路徑，方便使用者手動附加
（`gh` CLI 在建立 issue 時不支援附件）。

旗標：
- `--repo <owner/name>`（預設 `verum-lang/verum`）。
- `--recent <N>`（預設 3）。
- `--dry-run` — 印出 `gh` 指令而不實際執行。

需要先執行 `gh auth login`。若未安裝 `gh`，則會以明確的錯誤訊息結束。

#### `verum diagnose env` {#verum-diagnose-env}

印出報告器在安裝時擷取的建置／主機環境快照 —
`verum` 版本、git SHA、建置設定檔、目標三元組（target triple）、
`rustc --version`、作業系統、架構、CPU 核心數。

旗標：`--json`。

#### `verum diagnose clean` {#verum-diagnose-clean}

刪除當機目錄中的所有報告。

旗標：
- `--yes` — 略過確認提示。

## 服務 {#services}

### `verum lsp` {#verum-lsp}

語言伺服器。

旗標：
- `--transport <stdio|socket>`（預設 `stdio`）。
- `--port <N>`（使用 `socket` 時必填）。
- 語言功能特性覆寫。

用戶端可將 `initializationOptions.verumStdlibSource` 設為 `true`。若 SDK 包含相符的原始碼且伺服器宣告支援 `capabilities.experimental.verumStdlibSource`，前往定義與 Peek 預覽即可開啟唯讀的 `verum-stdlib://<id>/core/…` 文件。要取得內容，請將伺服器傳回的原始 URI 傳給 `verum/stdlibSource`。

### `verum dap` {#verum-dap}

除錯配接器。

旗標：與 `lsp` 相同形式。

## 互動模式 {#interactive}

### `verum repl` {#verum-repl}

旗標：
- `--preload <file>`。
- `--skip-verify`。

### `verum studio [WORKSPACE]`（別名 `verum playground`） {#verum-studio-workspace-alias-verum-playground}

在本機或遠端開發、建置或 GPU 節點上開啟圖形化工作區。
`WORKSPACE` 預設為目前目錄（`.`）。

旗標：
- `--host <IP_OR_HOST>` — 要繫結的介面 IP 或主機名稱（預設 `127.0.0.1`；
  亦可設定 `VERUM_STUDIO_HOST`）。若用於遠端節點託管，請使用 `0.0.0.0`、
  `::` 或特定的區域網路／WireGuard／Tailscale IP。
- `--port <PORT>` — TCP 監聽連接埠（`0` 會選擇可用的暫時性連接埠）。
- `--public-origin <ORIGIN>`（可重複）— 反向代理託管的明確公開來源
  （例如 `https://studio.node1.example.com`；亦可透過逗號分隔的
  `VERUM_STUDIO_PUBLIC_ORIGIN` 指定）。會固定允許的 `Host` 與 `Origin` 標頭。
- `--token <TOKEN>` — 選用的預先共用 Bearer 工作階段權杖（`>= 24` 個
  可列印的非空白字元；亦可設定 `VERUM_STUDIO_TOKEN`）。省略時，
  Studio 會在啟動時產生一組全新的 256 位元 CSPRNG 權杖。
- `--codex <PATH>` / `--agy <PATH>` — 選擇本機 Codex 或 Antigravity CLI 執行檔。
- `--proof <PATH>` — 選擇 `verum-source-replay` 原始碼證明工作程序。

當未指定 `--public-origin` 而繫結至萬用位址（`0.0.0.0` 或 `::`）時，
Studio 會要求瀏覽器的 `Origin` 主機與連接埠必須符合 `Host`。
Studio 在其繫結的監聽器上提供純 HTTP 服務；當將 Studio 公開至本機迴路之外時，
請透過 HTTPS 反向代理、WireGuard／Tailscale 或 SSH 連接埠轉發來終止 TLS。

請參閱 **[Verum Studio](/zh-tw/studio)** 與 **[Studio 參考手冊](../tooling/studio.md#local-and-remote-node-hosting)**。

### `verum cache <COMMAND>` {#verum-cache}

檢視並管理儲存在磁碟上的 VBC 快取。指令碼和本機專案共用同一個目錄，各自儲存獨立的快取項目。預設目錄為 `$HOME/.verum/script-cache`。所有子指令都可以透過 `--root <DIR>` 指定其他目錄。

如果本機專案沒有外部相依性，也沒有透過環境變數覆寫設定，且上次檢查沒有出現錯誤或警告，直譯器就可以重用位元組碼。重用前，Verum 會確認專案資訊清單、原始碼檔案清單和各檔案的內容都沒有變更。

子指令：
- `path` — 印出解析後的快取根目錄。
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — 顯示已快取的項目（`--limit 0` 表示無上限；`--json` 會輸出 NDJSON）。
- `clear [-y|--yes]` — 刪除快取中的所有項目（`--yes` 會略過確認提示）。
- `gc [--max-size BYTES] [--dry-run]` — 逐出最近最少存取的項目，直到總大小不超過 `--max-size`（支援 `K`/`M`/`G` 二進位後綴；預設 `256M`）。
- `show <KEY>` — 透過 64 字元 BLAKE3 十六進位金鑰或任何唯一前綴（至少 4 個十六進位字元）顯示單一項目的中繼資料。

### `verum serve --agent` {#verum-serve-agent}

透過 stdio 使用搭配 `Content-Length` 訊框的 JSON-RPC 提供面向機器的
Agent Protocol 服務（`stdout` 僅輸出協定訊框）。

### `verum hooks <COMMAND>` {#verum-hooks}

管理目前存放庫中由 Verum 擁有的 Git 掛鉤。

子指令：
- `install` — 安裝執行 `verum lint --since HEAD --severity error` 與 `verum fmt --check` 的 `.git/hooks/pre-commit`。
- `uninstall` — 移除由 Verum 管理的 pre-commit 掛鉤（拒絕刪除未受管理的掛鉤）。
- `status` — 回報掛鉤是否已安裝且由 Verum 管理。

## 診斷、對等性與架構 {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

執行工具鏈安裝健康檢查。

旗標：
- `--json` — 為每項檢查輸出一個 NDJSON 物件，而非人類可讀輸出。
- `--strict` — 出現警告與失敗時皆以非零代碼結束。

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

先用 VBC 直譯器執行 `.vr` 檔案，再用 LLVM AOT 執行。若執行失敗、無法確認執行路徑或 `stdout` 有任何位元組不同，則傳回結束碼 `3`。

旗標：
- `--json` — 輸出機器可讀的對等性報告。

### `verum inspect <BINARY>` {#verum-inspect}

讀取內嵌於已編譯 Verum AOT 二進位檔中的 ATS-V `Shape` 資訊清單，
無需原始碼檔案。

旗標：
- `--json` — 印出原始資訊清單 JSON。

### `verum arch <COMMAND>` {#verum-arch}

ATS-V 架構型別系統（Architectural Type System）操作。

子指令：
- `query` — 檢視推斷出的遞移權能介面、`@arch_module` 釘選以及雙向判斷（`--json` 會輸出機器合約）。
- `explain` — 輸出 cog 的結構化 `Shape` 資料、反模式發現項目與建議。
- `catalog` — 列出標準反模式代碼（`ATS-V-AP-NNN`）。
- `check` — 剖析 `.vr` 檔案、擷取 `@arch_module(...)` 屬性、執行反模式目錄檢查並報告違規項目。

### `verum benchmark <COMMAND>` {#verum-benchmark}

跨證明系統執行並比較形式驗證基準測試套件。

子指令：
- `run` — 針對單一系統執行套件並輸出原始結果。
- `compare` — 跨多個系統執行（使用 `--system` 篩選目標）並輸出比較矩陣。
- `metrics` — 列出支援的指標及其 `higher_is_better` 方向。

## 套件管理 {#packaging}

### `verum package publish` {#verum-package-publish}

發佈至套件登錄檔（registry）。

旗標：
- `--dry-run`。
- `--allow-dirty` — 允許在有未提交變更的情況下發佈。

### `verum package search <query>` {#verum-package-search}

旗標：`--limit <N>`（預設 10）。

### `verum package install <name>` {#verum-package-install}

旗標：`--version <version>`。

### `verum cog precompile` {#verum-cog-precompile}

將本機 cog 預編譯為 `.vbca` 封存檔 — 將烘焙標準程式庫本身所用的
相同全域註冊管線套用至你的 cog。讀取 `Verum.toml` 以取得 cog 名稱與版本，
走訪原始碼樹，並將封存檔寫入標準登錄檔路徑
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`。散佈預編譯的 cog
可在其格式與宣告中繼資料與取用端工具鏈相容時，讓取用方略過重新編譯其原始碼。

若編譯器回報未知的已封存欄位可見性、模糊的字串身分，
或缺少可呼叫宣告授權，請使用目前工具鏈執行
`verum cog precompile --cog-dir <DIR>` 重新建置宣告該項目的 cog。
原始碼目錄必須包含 `Verum.toml`。重新建置同時也會為目前架構
重新產生編譯器中繼資料快取。編輯版本標頭無法復原遺失的欄位原則、
原始型別等式或擷取所有權。請參閱[封存檔相容性](/zh-tw/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility)。

旗標：
- `--cog-dir <DIR>` — 包含 `Verum.toml` 的 cog 目錄（預設：目前目錄）。
- `--out <FILE>` — 覆寫輸出的 `.vbca` 路徑。
- `--target <TRIPLE>` — 要編譯的目標三元組（預設：主機）。
- `--verbose` / `--quiet`、`--color <auto|always|never>`。

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

驗證由登錄檔散佈的 `.vbca` 是否與從其原始碼重新進行本機預編譯的結果
**逐位元組完全一致** — 一種可重現性／防竄改檢查。三種模式：

- **本機模式**：`--source-dir <DIR> --reference-vbca <FILE>`。
- **Tarball 模式**：`--source-tar <PATH> --reference-vbca <FILE>`。
- **遠端模式**：`<name>@<version> [--registry <URL>]` — 從登錄檔
  擷取原始碼 tarball 與參考封存檔，於本機預編譯並進行逐位元組比對。

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Cog 散佈登錄檔操作。

子指令：`publish`、`lookup`、`search`、`verify`、`consensus`、`seed-demo`。

### `verum stdlib <COMMAND>` {#verum-stdlib}

標準程式庫 `.vbca` 封存檔與本機 SDK 原始碼管理。一般的
`verum build`、`verum run` 與 `verum test` 指令會直接使用二進位檔
內嵌的預編譯封存檔，無需相鄰的 `core/` 原始碼樹；
只有在執行走訪原始碼的工具（`verum audit`、LSP 移至定義、除錯器單步執行）時才需要本機 SDK 原始碼樹。

子指令：
- `check` — 針對所選目標的宣告，對指定的標準程式庫模組執行型別檢查。
- `precompile` — 將 `core/` 預編譯為 `.vbca` 封存檔（預設 `target/precompiled-stdlib/runtime.vbca`；可使用 `--stdlib-path` 覆寫原始碼路徑）。
- `install` — 將相符的標準程式庫 SDK 原始碼樹安裝至 `~/.verum/sdk-<blake3-prefix>/core/`，以供走訪原始碼的工具（`verum audit`、LSP、除錯器）使用。
- `verify` — 重新計算磁碟上 SDK 的 blake3 摘要並與執行中編譯器的內嵌封存檔前綴比對，若不相符則以非零代碼結束。
- `list` — 列出 `~/.verum/` 下已安裝的 Verum SDK 樹，並標記與執行中二進位檔相符的項目。

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

檢視 `.vbc` / `.vbca` 封存檔標頭或位元組碼承載。

旗標：
- `--raw` — 輸出單行 `key=value` 格式以利指令碼處理。
- `--dump-fn <SUBSTRING>` — 傾印名稱包含 `<SUBSTRING>` 的每個函式的位元組碼。
- `--string <ID>` — 將字串表識別碼（例如 `CallM` 方法選擇器）解析為其名稱。

### `verum tree` {#verum-tree}

相依性樹狀圖。

旗標：
- `--duplicates`。
- `--depth <N>`。

## 工作區 {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

在每個工作區成員中執行指令。

## 組態設定 {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` 套用命令列選項後驗證 `verum.toml`。如果明確設定了 `debug_info`，指令會顯示套用 `-Z codegen.debug_info=<MODE>` 覆寫後的值。未指定時，指令會讀取 `[profile.dev].debug`，值為 `true` 時顯示 `line`，為 `false` 時顯示 `none`。對應的 JSON 欄位為 `features.codegen.debug_info`。

旗標：
- `--json` — 機器可讀輸出（跨版本維持穩定的結構定義）。
- `-Z key=val` — 覆寫支援的語言功能設定。
- `--tier interpret|aot` — 預覽覆寫執行層級的效果。
- 所有其他語言功能特性覆寫（`--cbgr MODE`、`--scheduler`、
  `--no-cubical`、`--no-refinement` 等）皆會生效。

### `verum config validate` {#verum-config-validate}

在不進行建置的情況下驗證 `verum.toml`。成功時以 0 結束，遇到無效值時以非零代碼結束並輸出診斷資訊（包含針對列舉拼字錯誤的「did you mean」建議）。

旗標：
- `-Z key=val` 與語言功能特性覆寫 — 驗證會針對合併後的有效組態執行，因此來自 CLI 旗標的不支援組合也會被捕捉。

## 證明匯出 {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

為單一原始碼檔案匯出版本化的具型別 IR（`typed-ir`），或為專案匯出 OWL 2
函式語法本體論（`owl2-fs`）。外部證明輔助工具目標
（`dedukti`、`coq`、`lean`、`agda`、`metamath`）在建立或取代輸出檔案前即會被識別並拒絕，
因為目前尚不支援精確保留陳述式的證明轉譯。

`verum export-proofs` 是 `verum export` 的別名，具有相同的格式限制與證明目標拒絕行為 — 請參閱
[證明匯出](../verification/proof-export.md)與
[驗證 CLI 工作流程](../verification/cli-workflow.md)。

旗標：
- `--to <FORMAT>` — `typed-ir`（版本化具型別 AST）或 `owl2-fs`（本體論）。
- `[FILE]` — `typed-ir` 必填的原始碼檔案；`owl2-fs` 不使用此引數。
- `-o <PATH>` / `--output <PATH>` — 輸出檔案路徑（預設：`typed-ir` 為 `<source>.vtir`，
  `owl2-fs` 為 `certificates/owl2-fs/export.ofn`）。
- `--with-provenance` — 在 `<output>.provenance.json` 輸出本體論來源追蹤附屬檔
  （記錄來源歸屬，並非已檢查的定理；`typed-ir` 不使用此旗標）。

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

`verum export` 的匯入端對應指令 — 將定理陳述式*從*另一個證明系統拉入 Verum。
剖析來自 `coq` / `rocq`、`lean4` / `lean` / `mathlib`、`mizar`、`isabelle` 或
`hol` 的原始碼檔案，並渲染它所找到的宣告。

旗標：
- `--from <SYSTEM>` — 來源系統（見上方清單）。
- `--out <PATH>` — 將渲染的輸出寫入檔案而非 stdout。
- `--format <FORMAT>` — `skeleton`（預設 — 輸出 `.vr` 原始碼）、
  `json`（供工具使用的結構化承載），或 `summary`（人類可讀清單）。

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

將知識庫格式匯入為 Verum 型別。支援的來源格式為 **OWL 2** 函式語法
（`--from owl2-fs`，亦可寫為 `ofn`）；匯入器會輸出一個 `.vr` 檔案
（預設為 `<input>.vr`，可使用 `-o/--output` 覆寫），將本體論的類別與關聯建模為
Verum 宣告。

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

走訪專案中的 `@extract` / `@extract_witness` / `@extract_contract` 標記，
並在 `<DIR>/<decl>.<ext>`（預設 `extracted/`）輸出各目標程式檔案（Verum、OCaml、
Lean 或 Coq）。

此為*程式*萃取（Curry-Howard 計算內容），不同於為外部證明器輸出
*證明憑證*的 `verum export`。

旗標：
- `[FILE]` — 選用的明確 `.vr` 輸入。若省略，則會掃描資訊清單目錄下的所有 `.vr` 檔案。
- `--output <DIR>` — 輸出目錄（預設 `extracted/`）。

行為：
- 每個標記會為每個目標輸出一個檔案。帶有複數個 `@extract(<target>)` 屬性的宣告
  會為每個目標各產生一個檔案。
- 任何 `@extract*` 屬性上的 `realize="<fn_name>"` 關鍵字會短路主體合成，
  並輸出一個委派給具名原生函式的薄包裝器 — 適合將已驗證介面繫結至執行期內建函式（intrinsic）。

完整指南請參閱 **[驗證 → 程式萃取](/zh-tw/docs/verification/program-extraction)**。

### `verum completions <SHELL>` {#verum-completions}

產生 Shell 自動補全指令碼。

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

支援的 Shell：`bash`、`zsh`、`fish`、`powershell`、`elvish`。

## 版本 {#version}

### `verum version` {#verum-version}

旗標：`--verbose`。

詳細輸出包含內嵌的 Git 修訂版本與髒污（dirty）狀態、以 Unix 秒數表示的建置時間戳記、
實際的 Rust 編譯器版本與目標三元組。這些也是當機報告中所使用的應用程式自有數值。
無 Git 的原始碼建置在修訂版本與髒污狀態欄位會回報 `unknown`。

## 語言功能特性覆寫 {#language-feature-overrides}

所有會編譯或檢查程式碼的指令（`build`、`run`、`check`、
`test`、`bench`、`fmt`、`lint`、`doc`、`repl`、`dap`、`lsp`、
`config show`、`config validate`）皆接受同一組語言功能特性覆寫：

:::caution{title="verum verify 不在此列"}
`verum verify` 不接受編譯功能特性覆寫旗標 —
`verum verify --tier interpret file.vr` 會以 `error: unexpected
argument '--tier' found` 結束。它有自己專屬的驗證軸線（`--mode`、
`--solver`、`--timeout`、`--budget`）；請參閱
[驗證 → CLI 工作流程](../verification/cli-workflow.md)。
:::

**高階旗標：**

| 旗標 | `verum.toml` 對應設定 |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**通用逃生口（escape hatch）：**

```
-Z <section>.<field>=<value>
```

資訊清單中的任意點分隔路徑（例如 `-Z types.cubical=false`、
`-Z test.timeout_secs=120`、`-Z safety.mls_level=secret`）。

**優先順序**（低 → 高）：預設值 < `verum.toml` < 高階旗標 < `-Z` 覆寫。

無效的 `-Z` 鍵會產生列出所有有效前綴的描述性錯誤。拼字錯誤會觸發「did you mean」建議。

## 環境變數 {#environment-variables}

```
VERUM_HOME                  # 工具鏈根目錄（預設 ~/.verum）
VERUM_LOG                   # 記錄層級（trace|debug|info|warn|error）
VERUM_REGISTRY_TOKEN        # 套件發佈用的 Bearer 權杖
VERUM_NO_CHECK_CACHE        # 設為 1 可繞過 verum check 的持久化 CheckCache
VERUM_STUDIO_HOST           # verum studio / verum-studio 的預設 --host
VERUM_STUDIO_PUBLIC_ORIGIN  # 供 Studio 反向代理使用、以逗號分隔的 --public-origin 清單
VERUM_STUDIO_TOKEN          # 預先共用的 Studio 工作階段權杖（>= 24 個字元）
```

SMT 路由遙測是透過 `verum build --smt-stats` 或 `verum.toml` 中的 `[verify].enable_telemetry` / `[verify].persist_stats` 來組態，而非透過環境變數。

`verum package publish` 會優先讀取 `VERUM_REGISTRY_TOKEN`，其次才讀取憑證檔案。
認證與發佈需求請參閱 [Cog 套件](/zh-tw/docs/tooling/cog-packages#publishing)。

## 另請參閱 {#see-also}

- **[工具鏈 → CLI](/zh-tw/docs/tooling/cli)** — 以使用方式為主的概觀。
- **[驗證 → 漸進式驗證](/zh-tw/docs/verification/gradual-verification)** — verify `--mode` 策略。
- **[架構 → SMT 整合](/zh-tw/docs/architecture/smt-integration)** — `smt-info` / `smt-stats` 內部機制。
