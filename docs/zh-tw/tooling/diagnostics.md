---
sidebar_position: 8
title: 崩潰診斷
description: Verum 工具鏈如何擷取 panic 與致命訊號，以及如何檢查產生的結構化崩潰報告。
locale: "zh-tw"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/zh-tw/docs/tooling/diagnostics"
---

# 崩潰診斷 {#crash-diagnostics}

`verum` 二進位檔會在處理程序啟動時安裝崩潰報告器。每一次
panic 與每一個致命訊號（Unix 上的 `SIGSEGV`、`SIGBUS`、`SIGILL`、`SIGFPE`、
`SIGABRT`；Windows 上的 `SetUnhandledExceptionFilter`）都會在磁碟上
產生一份結構化報告，內容包含：

- 使用者執行的命令、其工作目錄（cwd），以及經過篩選的
  處理程序環境變數檢視（看起來像密鑰的鍵會被遮罩）；
- 凍結的建置識別資訊 — `verum` 版本、Git SHA、
  建置設定檔（build profile）、目標三元組（target triple）、`rustc --version`；
- 透過管線所維護的 RAII **麵包屑追蹤（breadcrumb trail）**，
  記錄發生錯誤的編譯器階段；
- Rust 回溯（backtrace）；當二進位檔附帶 DWARF 行號表時，
  可解析至 `file:line`（請參閱[設定檔](#debug-info-profile)）。

建置中繼資料來自安裝報告器的可執行檔。`verum` CLI
及其 `lsp` 命令使用相同的內嵌識別資訊，包含 Git 修訂版本與
dirty 狀態、目標與建置主機三元組、編譯器版本、
建置設定檔及時間戳記。不含 Git 中繼資料的原始碼封存檔，
其修訂版本與 dirty 狀態會回報為 `unknown`。

報告儲存在 `~/.verum/crashes/` 下，成對包含 `.log`（人類可讀）
與 `.json`（具結構描述版本控制）檔案。報告器預設保留最近 50 份，
並輪替刪除較舊的報告。

`verum diagnose` 子命令是報告存放區的使用者介面，
提供列出、顯示、淨化、打包與提交功能。

## 快速開始 {#quick-start}

使用來自 `core.diagnostics` 的 `Location` 與執行緒中繼資料組裝結構化的 `PanicReport`，並檢查其格式化的 `file:line:column` 上下文：

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## 報告配置 {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← 人類可讀
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← 結構化（schema v1）
```

檔案名稱依時間順序排列（採用 ISO-8601 日期，並以 `-` 取代
`:` 以維持檔案系統可攜性）。

### `.log` 範例 {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### `.json` 範例 {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## 麵包屑追蹤 {#breadcrumbs}

管線以 RAII 麵包屑檢測其主要階段 — 也就是導致崩潰前的
階段名稱與各階段詳細資訊軌跡。典型階段包括：

| 階段 | 時機 |
|-------|------|
| `compiler.run_native_compilation` | AOT 建置驅動程式 |
| `compiler.phase.stdlib_loading` | 內嵌標準程式庫 |
| `compiler.phase.project_modules` | 同層模組 |
| `compiler.phase.load_source` / `.parse` | 前端 |
| `compiler.phase.type_check` | 型別推論 |
| `compiler.phase.verify` | 精化型別 / SMT |
| `compiler.phase.cbgr_analysis` | CBGR 層級分析 |
| `compiler.phase.ffi_validation` | FFI 邊界檢查 |
| `compiler.phase.rayon_fence` | 在 LLVM 之前等待 rayon 背景工作執行緒 |
| `compiler.phase.generate_native` | LLVM 程式碼產生 |
| `compiler.codegen.vbc_to_llvm` | 內部 VBC → LLVM 降階 |
| `compiler.phase.interpret` | Tier 0（VBC 直譯器） |

內嵌 `verum_compiler` / `verum_vbc` 的第三方程式碼，可透過
`verum_error::breadcrumb::enter("mytool.stage", file_path)`（Rust 編譯器 crate API） 取得
作用域守衛（scoped guard）來推送自己的麵包屑。該守衛會在離開
作用域時自動彈出，因此麵包屑不會超出其所屬工作的生命週期。

追蹤軌跡有數量上限（64 筆），並會鏡像至跨執行緒快照，
即使在出錯執行緒的 TLS 無法存取時，訊號處理常式仍可將其納入報告。

## 敏感資料 {#sensitive-data}

報告器對擷取的資料採取保守策略：

- `argv`、`cwd` 與麵包屑詳細資訊會在磁碟報告中**原封不動保留**。
  這些資訊是供執行建置的開發者使用的 — 報告僅存於本機，不會上傳。
- 環境變數會經過篩選。僅保留 `VERUM_*`、`RUST*`、`CARGO*` 以及
  經過挑選的白名單（`HOME`、`USER`、`LANG`、`TERM`、`TMPDIR`、
  `LLVM_*` 等）。任何名稱包含 `PASSWORD`、`SECRET`、`TOKEN`、
  `APIKEY`、`PRIVATE`、`SESSION`、`COOKIE`、`CREDENTIAL`、`AUTH`
  或 `PASSPHRASE` 的變數，即使名稱本身在白名單內，也會被替換為 `<redacted>`。

對外分享報告時，請使用 `--scrub-paths`，在輸出中將 `$HOME`
替換為 `~`，並將目前使用者名稱替換為 `<user>`。磁碟上的原始檔案不會被修改。

## `verum diagnose` 命令 {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

列出 `~/.verum/crashes/` 中最近的報告（最新優先），每份附帶
一行摘要（類型、訊息、建置資訊、最後已知階段）。

```bash
verum diagnose list                # 最近 20 筆
verum diagnose list --limit 50     # 擴大查詢數量上限
```

### `show` {#show}

將完整報告印出至 stdout。預設顯示最新的一份。

```bash
verum diagnose show                                # 最新的 .log
verum diagnose show path/to/report.log
verum diagnose show --json                         # 結構化格式
verum diagnose show --scrub-paths                  # 可安全分享的輸出
```

### `bundle` {#bundle}

將最近的報告（同時包含 `.log` 與 `.json`）打包為單一 `.tar.gz`，
方便附加到 issue 上。封存檔內附有 README 說明上傳位置。

```bash
verum diagnose bundle                              # 最近 5 筆 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # 淨化封存檔內的每個檔案
```

`--scrub-paths` 會重寫打包後的每個檔案 — `~/.verum/crashes` 下的原始檔案不受影響。

### `submit` {#submit}

透過 `gh` CLI 開啟新的 GitHub issue。上傳前必定會淨化路徑；
並會印出 `.tar.gz` 路徑供使用者手動附加（`gh` CLI 在建立 issue 時
不支援直接附加檔案）。

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # 印出 gh 呼叫命令
```

需要先執行 `gh auth login`。

### `env` {#env}

印出報告器在安裝時擷取的建置／主機環境快照 — 不需發生崩潰，
即可用來診斷「我正在執行哪個 `verum`」這類問題。

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

刪除 `~/.verum/crashes/` 中的所有報告。

```bash
verum diagnose clean          # 提示確認
verum diagnose clean --yes    # 無須確認直接執行
```

## 除錯資訊設定檔 {#debug-info-profile}

主要的 `[profile.release]` 會維持 stripped 狀態以確保二進位檔大小與
執行期穩定性（在 release 中保留 DWARF 會重新引入 macOS 上的 LLVM
pass 註冊競爭問題 — 請見下方說明）。另有一個專屬設定檔會保留
行號表，讓崩潰報告的回溯能解析至 `file:line`：

```bash
cargo build --profile release-debug-tables --bin verum
```

這會產生 `target/release-debug-tables/verum`，以及位在二進位檔旁的
外部 `.dSYM`（macOS）或 `.dwp`（Linux）套件。主二進位檔大小不變；
額外資料存於套件中，`backtrace` crate 在解析堆疊框架時會自動查詢該套件。

協助分類回報臭蟲的使用者可採用 debug-tables 建置版本；正式環境路徑則
繼續使用主要的 `release` 建置版本。**切勿**將 `debug = "line-tables-only"`
併入 `[profile.release]` — 額外的 DWARF 發射器 pass 會擴大延遲初始化
接觸面，進而與 rayon 背景工作執行緒喚醒路徑產生競爭，使 `phase_generate_native`
程式碼產生步驟重新出現約 70 % 的 SIGSEGV 發生率。

## 串接自訂的 panic 攔截函式 {#chaining-your-own-panic-hook}

`crash.install` 會串接至先前已設定的任何攔截函式。如果您除了
崩潰報告之外還需要自訂 panic 指標，請先安裝您自己的攔截函式，
再呼叫 `verum_error.crash.install(...)` — 崩潰報告器在執行自身工作前，
會先委派給先前安裝的攔截函式。

Verum CLI 本身預設**不會**安裝來自 `verum_error.panic_handler` 的
標準 `PanicLogger`。基準測試顯示額外的攔截函式會在程式碼產生競爭路徑上
明顯降低 release 建置的穩定性；而崩潰報告器產生的結構化報告已包含
`PanicLogger` 所記錄的一切資訊，並額外附帶麵包屑追蹤與環境快照。

## 訊號安全注意事項 {#signal-safety-caveats}

報告器盡可能做到非同步訊號安全（async-signal-safe），但非嚴格保證。其機制如下：

- 安裝在替代訊號堆疊（`sigaltstack`）上，使堆疊溢位仍能觸達處理常式；
- 在安裝時預先建立報告目錄；
- 在訊號路徑中使用 `backtrace` crate 擷取堆疊框架
  （務實的選擇 — 非嚴格訊號安全，但在開發工具實務上可行）；
- 寫入報告後重新引發原始訊號，使核心在 `ulimit -c` 允許時仍能產生 core dump。

嚴重錯誤可能會使全域配置器處於中毒狀態；此時 JSON 寫入可能會失敗，
僅存簡短的 stderr 通知。該通知仍會包含報告 ID，讓後續執行能將兩個事件關聯起來。

## 組態設定 {#configuration}

以上所有行為皆由 `verum_error.crash.CrashReporterConfig` 控制：

| 欄位 | 預設值 | 控制項目 |
|-------|---------|------------------|
| `app_name` | `"verum"` | 原封不動顯示於五個位置的品牌字串：`=== {Titlecased} crash report ===` 記錄檔標頭（首字母自動轉大寫）、人類可讀報告中的 `Build: {app_name} {ver} (...)` 行、JSON 信封中 `environment` 區塊的 `app_name` 欄位、`{app_name}: internal compiler error...` stderr 前綴，以及崩潰後顯示的 `` run `{app_name} diagnose bundle` `` 提示。嵌入者可覆寫此欄位，一次重新命名所有介面。 |
| `app_version` | `env!("CARGO_PKG_VERSION")` | 鏡像至 `EnvSnapshot.verum_version`（為維持架構穩定性而保留該名稱），並呈現在人類可讀報告的 Build 行中。 |
| `build` | `BuildIdentity::default()` | 嵌入可執行檔的設定檔、目標、建置主機、編譯器版本、Git 修訂版本、dirty 狀態與時間戳記。未指定的欄位顯示 `not supplied`；CLI 會傳入自身內嵌的識別資訊。 |
| `report_dir` | `None` | 未設定時採用 `default_report_dir()`：當 `HOME`（或 `USERPROFILE`）可解析時為 `~/.verum/crashes/`，否則為 `$TMPDIR/verum-crashes` — 無頭（headless）CI 容器會走後者路徑。於安裝時建立目錄，訊號處理常式無須自行建立。 |
| `retention` | `50` | 每次成功寫入後輪替移除較舊報告 — 輪替器依 mtime 由最舊開始刪除。 |
| `capture_backtrace` | `true` | 同時強制設定 `RUST_BACKTRACE=1`，即使使用者未設定該環境變數，符號化工具也能擷取堆疊框架。 |
| `install_signal_handlers` | `true` | Unix：透過 `sigaltstack` 在替代訊號堆疊上處理 `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT`。Windows：`SetUnhandledExceptionFilter`。若宿主處理程序擁有自己的處理常式，請設為 `false`。 |
| `redact_sensitive_env` | `true` | 為 true 時，名稱符合 `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE`（不分大小寫的子字串）的環境變數，即使通過保留清單也會轉譯為 `<redacted>`。僅在需要原始環境變數的開發環境中設為 `false`。 |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | 在崩潰時的「Please file an issue at:」行下原封不動輸出。嵌入者可將此指向自己的臭蟲追蹤系統。 |

內嵌編譯器的下游工具應使用適合自身的 `app_name` + `issue_tracker_url`
進行安裝，使其崩潰介面能引導使用者前往正確的臭蟲追蹤系統。`app_name`
會流經每一個面向使用者的呈現介面 — 記錄檔標頭、建置行、JSON 信封、
stderr 品牌標識、diagnose-bundle 提示 — 因此只需覆寫單一設定，
無須修改任何轉譯程式碼即可完成整個報告器的品牌替換：

實務上，嵌入者會建構一個 `CrashReporterConfig`，將 `app_name` 與
`issue_tracker_url` 設為自身識別資訊，透過 `build` 提供其內嵌的
`BuildIdentity`，並呼叫 `verum_error.crash.install(cfg)`。錯誤處理程式庫
不會從自身編譯或執行期環境變數推導應用程式識別資訊。

標頭會將首字母轉為大寫，因此 `myapp` 會呈現為 `Myapp`。小寫的
`app_name` 則會原樣用於 stderr 前綴與 `diagnose bundle` 提示，
符合 shell 工具名稱採用小寫的慣例。

## 轉譯組態調整項 {#render-configuration-knobs}

直接驅動 `verum_diagnostics::Renderer` 的嵌入者可透過 `RenderConfig`
控制輸出形態。每一個有文件記載的欄位皆會被取用端確實遵守（無閒置無效的防禦性選項）：

| 欄位                | 預設值 | 控制項目                                               |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | 嚴重性／跨距（span）周圍的 ANSI 跳脫碼。 |
| `context_lines`      | `2`     | 每個標註行上方／下方顯示的上下文行數。 |
| `show_line_numbers`  | `true`  | 當設為 `false` 時，邊欄會以等寬空白填補，使垂直線對齊對下游剖析器保持一致。 |
| `max_line_width`     | `120`   | 限制原始碼行的轉譯寬度。超過上限的行會在結尾加上省略符號（採 UTF-8 安全的字元計數切片）。`0` 表示停用截斷。可限制極簡壓縮原始碼工作負載下的診斷訊息大小。 |
| `show_source`        | `true`  | 檔案片段區塊的總開關。 |
| `show_suggestions`   | `true`  | 切換內嵌修正建議的顯示。 |
| `show_doc_urls`      | `true`  | 切換 `verum-lang.org/errors/<code>` 頁尾 URL 的顯示。 |
| `unicode_output`     | `true`  | 方框繪製字元與箭頭符號，或改用 ASCII 備援顯示。 |
| `terminal_width`     | `80`    | 透過 `Renderer::terminal_width()` 讀取的鏡像值。轉譯器本身不會進行軟換行（終端機會自動處理）；暴露此值是為了讓外部組合器（封裝至 JSON-RPC 的 LSP 伺服器、CI 美化印表器）能查詢所設定的寬度立場。 |
| `relative_paths`     | `false` | 當設為 `true` 時，檔案片段標頭會從絕對路徑剝除 CWD 前綴。遇任何失敗（CWD 查詢錯誤、不同檔案系統掛載、路徑非 CWD 的子路徑）時退回原始路徑。 |

## 另請參閱 {#see-also}

- **[參考 → CLI 命令 — `verum diagnose`](/zh-tw/docs/reference/cli-commands#verum-diagnose)** — 完整旗標參考。
- **[指南 → 疑難排解](/zh-tw/docs/guides/troubleshooting)** — 常見錯誤處理配方。
- **[社群 → 貢獻指南](/zh-tw/docs/community/contributing)** — 如何回報編譯器臭蟲。
