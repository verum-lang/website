---
sidebar_position: 4
title: "疑難排解"
description: "常見錯誤與解決方法。"
locale: "zh-tw"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/zh-tw/docs/guides/troubleshooting"
---

# 疑難排解 {#troubleshooting}

常見失敗情境的簡明排除指引。若要查詢特定診斷代碼的詳細說明，請執行 `verum explain E####`（例如 `verum explain E310` 或 `verum explain E0601`）。

## 快速開始 {#quick-start}

讓 `match` 運算式窮舉和型別的每一個變體，使編譯器絕不會觸發 `E0601` 錯誤：

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## 快速分流 —— 從症狀到指令 {#symptom-to-command}

| 症狀 | 首要執行的指令 | 能提供什麼資訊 |
|---|---|---|
| 語法、`mount` 或型別錯誤 | `verum check` | 不需程式碼產生或連結即可快速取得前端診斷訊息 |
| 不熟悉的錯誤代碼（`E####` / `W####`） | `verum explain E####` | 規則說明、最小重現範例與修正模式 |
| 精化／`requires`／`ensures` 驗證失敗 | `verum verify`（或 `verum verify --dump-smt <DIR>`） | 印出具體的求解器反例，並可選擇傾印 `.smt2` 查詢檔 |
| `&checked T` 逃逸錯誤（`E310`）或非預期的 CBGR 檢查 | `verum analyze --escape` | 逃逸分析報告，說明為何參考停留在 Tier 0 |
| 編譯器當機或內部錯誤報告 | `verum diagnose show` | 檢視擷取到的本機當機診斷套件與追蹤線索 |
| 工具鏈、連結器或目標環境問題 | `verum doctor` | 檢查工具鏈健康狀態、目標平台與環境路徑 |

## 建置錯誤 {#build-errors}

### 精化或合約違反 {#refinement-or-contract-violation}

當 `verum verify` 偵測到違反後置條件（Postcondition）或精化義務（Refinement obligation）時，它會印出包含失敗義務與反例的逐函式驗證報告，而非類似 rustc 風格的編譯錯誤區塊。請參閱 [工具鏈 → LSP](/zh-tw/docs/tooling/lsp#diagnostics) 以查看診斷輸出的實際擷取範例。

若要在呼叫端滿足前置條件（Precondition）或精化義務：
1. 在呼叫前先以防衛條件縮窄數值範圍（`if input != 0 { divide(10, input) }`），*或者*
2. 將精化條件攜帶於呼叫端自身的參數型別上（`input: Int { self != 0 }`）。

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

逃逸分析無法證明 `&checked T` 參考始終停留在其目標的生命週期之內（或偵測到衝突的借用或移動後使用）。解決方式為二擇一：
1. 改用受管理的 `&T` 參考並接受 CBGR（基於權能與世代的參考）檢查（警告 `W1009` 表示保留在 Tier 0 的參考）；*或者*
2. 重構呼叫方式，使參考的目標可被證明為區域性且不會逃逸。

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

補齊缺少的 match 分支。編譯器會回報哪些模式尚未被 `match` 運算式涵蓋。

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

`mount` 路徑拼寫錯誤，或是相依性未宣告於 `verum.toml` 中。請執行 `verum check`——它會在程式碼產生之前驗證匯入項目與模組解析。

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

你的平台缺少連結器。在 Debian/Ubuntu 上執行 `apt install build-essential`；在 Arch 上執行 `pacman -S base-devel`；在 macOS 上執行 `xcode-select --install`。

## 驗證問題 {#verification-issues}

### 「驗證引擎逾時（The verification engine timed out）」 {#the-verification-engine-timed-out}

在 `verum.toml` 中，`[verify].solver_timeout_ms` 預設為 `10_000` 毫秒（10 秒），並套用策略倍率（`fast` 0.3×、`thorough` 2×、`certified` 3×、`synthesize` 5×）。在 CLI 中，`verum verify --timeout` 預設為 `120` 秒。造成逾時的常見原因包括：

- 無界量詞：`forall x: Int. P(x)` → 請加上邊界限制：`forall x in 0..n. P(x)`。
- 高度非線性運算：升級至 `@verify(thorough)` 或執行 `verum verify --solver portfolio` 以嘗試多種驗證策略。
- 過時的快取結果：執行 `verum clean` 後重試。

可在 `verum.toml` 中針對單一專案調高逾時上限：

```toml
[verify]
solver_timeout_ms = 30_000
```

### 「驗證後端對義務意見不一致（Verification backends disagreed on obligation）」 {#verification-backends-disagreed-on-obligation}

雙引擎交叉驗證（`@verify(reliable)` 或 `@verify(certified)`）發現兩個獨立後端得出不同結論。請擷取失敗的原始碼連同驗證追蹤紀錄與傾印出的查詢，以便進一步調查問題：

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### 「我看得出驗證義務為真，但自動驗證卻無法證明」 {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

有三種調整手段：
1. **新增純輔助述詞**來命名關鍵屬性，讓驗證器能夠重用該片段而非重新推導。
2. **在證明區塊內透過 `have` 提供提示**：`have h: x < y by auto;`。
3. **升級至 `@verify(proof)`**（若同時需要可匯出的證明憑證，則使用 `@verify(certified)`）並明確撰寫策略證明（Tactic proof）。

### 「無法反射已反射的函式 — NotReflectable」 {#cannot-reflect-a-reflected-function-notreflectable}

該函式違反了健全性閘道（純淨性 + 全體性 + 封閉性）。請檢查：
- 純淨（Pure）：無 I/O、無狀態變更、無上下文相依。
- 全體（Total）：涵蓋每一種輸入。對遞迴函式使用 `decreases` 度量。
- 封閉（Closed）：未從環境中擷取自由變數。

請參閱 [精化反射 → 限制](/zh-tw/docs/verification/refinement-reflection)。

## 執行期問題 {#runtime-issues}

### 「UseAfterFreeError」 {#useafterfreeerror}

CBGR 偵測到懸空參考（Dangling reference）或無效的世代／紀元標頭。`UseAfterFreeError` 包含以下資訊：
- 目標型別名稱（`type_name`）。
- 預期的世代與紀元（`expected_gen`、`expected_epoch`）相較於實際觀測到的 `(actual_gen, actual_epoch)` 配對（`actual`）。
- 診斷用的 `description`。

這通常表示某個 `&unsafe T` 在其目標生命週期結束後仍被持有、在控制代碼（Handle）仍存活時重設了 Arena，或是某個參考的生命週期超出了其記憶體配置範圍。請檢查每一個 `&unsafe` 區塊的 `SAFETY` 註解，並確認所宣稱的不變量確實成立。

### 「stack overflow」（堆疊溢位） {#stack-overflow}

深層遞迴所致。可選擇以下做法之一：
- 使用明確的工作佇列（Worklist）改寫為迭代形式。
- 在 `verum.toml` 中調大衍生任務（Spawned task）的堆疊大小：`[runtime] task_stack_size = 4_194_304`（設為 0 表示使用作業系統預設值）。
- 針對相互遞迴的呼叫鏈，改用彈跳床（Trampoline）或延續傳遞風格（CPS）。

### 「attempt to panic during panic」（panic 期間試圖再次 panic） {#attempt-to-panic-during-panic}

解構函式（`fn drop`）在程序已處於堆疊展開（Unwinding）過程中再度發生 panic。請確保 `drop` 不會失敗：在函式內部消化或記錄錯誤，切勿向外傳播。

### 「nursery task panicked」（nursery 任務發生 panic） {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

當設定為 `on_error: cancel_all` 時，同層（Sibling）任務會被取消，且 nursery 會回傳 `NurseryError.Panic(msg)`。如果該 panic 屬於可復原的狀況，請使用 `recover { NurseryError.Panic(msg) => ... }` 捕捉；否則讓它繼續向上傳播即可。

## 效能問題 {#performance-issues}

### 「我的熱迴圈執行緩慢」 {#my-hot-loop-is-slow}

執行 `verum analyze --escape` 以檢查 CBGR 升級率（Promotion rate），並了解為何個別參考仍停留在 Tier 0：

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

升級率偏低代表多數 `&T` 參考都在執行執行期檢查。可考慮以下選項：
1. 重構程式碼使參考不會逃逸——例如改為在區域集合或切片（Slice）上進行迭代。
2. 明確要求使用 `&checked T`；編譯器會回報無法證明其安全性的具體原因。
3. 針對已驗證為效能熱點的內部迴圈，在附上 `// SAFETY: ...` 正當性說明的前提下使用 `&unsafe T`。

### 「建置速度緩慢」 {#build-is-slow}

```bash
verum build --timings
```

會印出各編譯階段的耗時。常見主因包括：
- 對包含大量 `@verify(formal)` 函式的大型檔案進行合約與精化驗證：請將形式驗證的範圍限定在關鍵函式上，或在 `verum.toml` 中定義具名的 `[verify.profiles.<name>]` 設定檔，並透過 `verum verify --verify-profile <name>` 選用。
- 大型 cog 上的 AOT LLVM 程式碼產生：在 `[profile.release]` 中調高 `codegen_units`（提高並行度，代價是跨單元內聯略為減少）。

### 「Release 二進位檔過大」 {#release-binary-too-large}

在 `verum.toml` 中調整 Release 最佳化與 LTO 設定：

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

在建置時透過 CLI 旗標剝除符號（Strip symbols）：

```bash
verum build --release --lto full --strip
```

可使用 `verum build --emit-vbc` 傾印 VBC（Verum 位元組碼），並檢查產生的 `.vbc.txt` 反組譯內容以找出體積異常龐大的函式（大範圍巨集展開是常見原因）。

## 工具鏈問題 {#toolchain-issues}

### 安裝後出現「verum: command not found」 {#verum-command-not-found-after-install}

安裝程式會將二進位檔放置於 `~/.verum/bin`。請將其加入 `PATH`：

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### 「verum.toml not found」（找不到 verum.toml） {#verum-toml-not-found}

你目前是在專案目錄之外執行 `verum build`。請先 `cd` 進入專案目錄，或是以位置引數傳入專案路徑（或 `.vr` 檔案）：`verum build path/to/project`。

### 「LSP 沒有回應」 {#lsp-not-responding}

在你的編輯器中檢查 Verum Language Server 輸出頻道（例如在 VS Code 中查看 Output → Verum Language Server，或在 Neovim 中執行 `:LspLog`）。常見原因：
- `PATH` 上指向了錯誤的 `verum` 二進位檔；請執行 `verum --version` 確認。
- 工作區內沒有 `verum.toml`；LSP 需要專案根目錄。
- 首次開啟大型專案；初次建立索引可能需要數十秒。

### 「`@verify(proof)` 或 `@verify(certified)` 需要證明項」 {#verify-proof-or-verify-certified-needs-a-proof-term}

要求由核心檢查證明項（Proof term）的策略，會拒絕任何缺少證明主體即無法清償義務的宣告。請先在定理或引理上使用 `proof by auto;`，再運用策略（`have`、`induction`、`rewrite`、`smt`）逐步精化證明。請參閱 [驗證 → 證明](/zh-tw/docs/verification/proofs)。

## 套件與封裝問題 {#packaging-issues}

### 「發行封存檔總和檢查碼不符」 {#publication-archive-checksum-mismatch}

用戶端會在送出 HTTP 請求前，對原始碼封存檔（Archive）的精確位元組計算雜湊值，並與發行中繼資料中的總和檢查碼比對。請將封存檔與其中繼資料一併重新產生，並確保封存檔在計算摘要與上傳之間未遭變更。

登錄檔版本衝突則是來自伺服器的另一種回應。關於用戶端檢查與登錄檔整合限制的細節，請參閱 [發行套件](/zh-tw/docs/tooling/cog-packages#publishing)。

### 「相依性版本衝突」 {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

請在各個 cog 之間對齊 `[dependencies]` 中的版本約束（例如將 `cog-a` 升級至相容 `2.0` 的發行版本，或選用相容的 `cog-b` 版本），接著執行 `verum deps update` 更新 `Verum.lock`。

## 編譯器當機（panic、SIGSEGV 等） {#compiler-crashes-panics-sigsegv}

如果 `verum` 發生當機——出現 panic 或以 `[1] … segmentation fault` 終止——工具鏈早已自動擷取詳細資訊。請勿自行加上額外記錄參數重新執行；直接讀取診斷報告器剛寫下的報告即可。

### 尋找報告 {#locate-the-report}

```bash
verum diagnose list
```

每一列都會顯示報告路徑、類型（`panic` 或致命訊號）、錯誤訊息、建置識別資訊，以及編譯管線的*最後已知階段*。單憑該階段通常就足以歸類當機原因。

### 讀取最新報告 {#read-the-most-recent-report}

```bash
verum diagnose show                       # 完整的人類可讀格式
verum diagnose show --json                # 結構化格式
verum diagnose show --scrub-paths         # 可安全公開張貼（已清除敏感路徑）
```

報告包含：

- 確切的 `verum …` 指令、目前工作目錄（cwd）與經過過濾的環境變數；
- 建置識別資訊（`verum` 版本、git SHA、組態檔、目標平台、`rustc` 版本）——足以讓任何人重現該次建置；
- 一路追蹤至失敗階段的麵包屑軌跡（例如 `compiler.phase.generate_native`、`compiler.phase.verify`）；
- 一份 Rust 回溯追蹤（Backtrace）。

如果回溯追蹤僅顯示經名稱修飾（Mangled）的 LLVM 符號，請使用 `release-debug-tables` 組態檔重新建置並重試——行號對照表會存放在外部 `.dSYM` / `.dwp` 套件中，且報告器會自動讀取它們：

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # 重現當機
verum diagnose show                              # 現在已可解析 file:line
```

### 提交問題回報 {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # 產生供附加的 tar.gz 壓縮檔
verum diagnose submit --dry-run                  # 或交由 gh CLI 自動建立
```

`submit` 會透過 `gh` CLI 撰寫一則 GitHub Issue，並預先填入最新報告的摘要（已清除本機路徑）。完整工作流程請參閱 **[工具鏈 → 當機診斷](/zh-tw/docs/tooling/diagnostics)**。

## 取得更多協助 {#getting-more-help}

- `verum explain E####` — 特定診斷代碼的詳細說明。
- [當機診斷](/zh-tw/docs/tooling/diagnostics) — 報告、麵包屑追蹤與訊號處理。
- [詞彙表](/zh-tw/docs/reference/glossary) — 完整術語定義。
- [常見問題](/zh-tw/docs/guides/faq) — 常見概念性問題。
- 專案儲存庫上的 GitHub Discussions
- IRC / Matrix：libera.chat 上的 #verum
