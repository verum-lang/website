---
sidebar_position: 26
title: "core.shell — 型別化 Shell 指令碼"
description: "Verum 的 Shell 指令碼框架 — sh#\"...\" 標籤字面值、型別化 Pipeline / Transducer、GitCmd / DockerCmd DSL、CBGR 管理的檔案描述符，以及具權限型別的 Shell 上下文。"
status: regression-only
slug: "/zh-tw/docs/stdlib/shell"
locale: "zh-tw"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — 型別化 Shell 指令碼 {#core-shell-typed-shell-scripting}

`core.shell` 是 Verum 的 Shell 指令碼框架。它是 `bash` / `zsh` / `fish` 的實用對等方案，並結合了 Verum 帶給系統任務的型別化紀律：每個指令都是具備型別的 `ShellResult`，每個檔案描述符都是受 CBGR（基於權能與世代的參考）管理的資源，每項權限都是具型別的權能，且每個外部指令皆可接入 `MockLayer` 進行測試。

此框架鎖定 Shell 等級的指令碼（取代 `bash` 的日常工作），同時不妥協 Verum 作為系統語言的驗證保證。一段 20 行的 `core.shell` 指令碼在擁有常見 Shell 便利性的同時，亦具備精化型別、權能紀律與可選的形式化驗證。

## 1. 單一匯入介面 {#1-single-import-surface}

```verum
mount core.shell.*;
```

透過這一行匯入，呼叫端即可存取：

- `sh#"..."` — 標籤字面值 Shell 分派（剖析器層級）
- `sh()` / `sh_check()` / `run()` — 函式層級的執行器
- `Executor` — 支援逾時／重試／取消感知的指令執行器
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — 並行執行
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — 串流處理
- `Pipeline<A,B>` — 用於流暢管線的型別化建構器
- `Transducer<A,B>` — 可組合的串流運算子
- `GitCmd` / `DockerCmd` — 型別化指令 DSL
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — 內建操作
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — CBGR 管理的資源
- `ShellContext` / `PermissionSet` / `MockLayer` — 依賴注入（DI）原語
- `Escaper` / `ShellEscape` / `ShellRaw` — 跳脫協定
- `ShellResult` / `ShellError` — 回傳／錯誤型別

## 2. 三個執行器函式 {#2-the-three-executor-functions}

| 函式 | 回傳型別 | 行為 |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | 執行 Shell 文字並擷取 stdout、stderr 與結束狀態。若分派發生錯誤，會產生結束代碼為 255 的結果。 |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | 執行 Shell 文字並將分派錯誤回傳給呼叫端。已完成的子程序會保留其結束狀態。 |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | 直接將 `List<Text>` 引數傳遞給目標程式並擷取其輸出。 |

使用 `result.code()`、`result.stdout()` 與 `result.stderr()` 來檢視已完成的程序。呼叫 `result.ok()` 會將非成功結束轉換為包含指令、狀態與 stderr 的 `ShellError.NonZeroExit`。

### 重試指令 {#retrying-a-command}

`Executor.new().sh(&command).await` 與 `Executor.new().run(&program, args).await` 會傳回已完成子程序的狀態（包含非零結束狀態）。設定 `with_retry(policy)` 可將該非零結束視為 `ShellError.NonZeroExit`。只要仍有可用的重試次數，述詞便會收到該錯誤；第一次分派亦計入次數上限。後續成功的嘗試會傳回其自身的輸出；若重試被拒絕或次數耗盡，則傳回最後一次錯誤。

`with_timeout(duration)` 會將單一期限套用至所有嘗試與退避（backoff）時間。`with_cancel(token)` 亦接受來自呼叫端的取消請求，兩者皆可中斷重試延遲。當正在執行的指令被取消時，執行器會停止子程序並傳回 `ShellError.Cancelled`。

位於其他模組的呼叫端可以建構 `ShellError` 變體，或在 `match` 中繫結其具名欄位。每個變體皆會在公開的 `command: Text` 欄位中標明相關聯的指令。

| 變體 | 其他公開欄位 |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### 檔案系統 Glob 匹配 {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` 會傳回明確基準目錄下符合條件且已排序的 `PathBuf` 值。`glob`、`glob_files` 與 `glob_dirs` 使用程序目前的工作目錄，並排除以點號開頭的名稱。`glob_with_hidden` 則允許呼叫端納入隱藏檔。`glob_files` 選擇一般檔案，`glob_dirs` 選擇目錄。符號連結可依其目標的種類進行匹配。走訪會進入真實目錄，並略過經由符號連結的向下走訪（包含指向祖先目錄的連結）。無效的模式會傳回 `ShellError.SpawnFailed`。

`*` 僅限於單一路徑元件內匹配。結尾的 `**` 可消耗整個剩餘路徑，包含分隔符號。在 `**/file` 中，前綴會匹配零個或多個完整的目錄元件；此模式可匹配 `file` 與 `src/file`，並排除 `profile`。`?` 萬用字元則匹配單一位元組。

## 3. 標籤字面值 Shell 分派 {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` 會建構一個 `ShellCommand` 值而不會立即執行；請呼叫 `.run().await` 或 `.run_check().await?` 來執行。每個 `${expr}` 內插運算式皆會自動透過 `Escaper` / `ShellEscape` 進行跳脫，使嵌入的值維持為單一安全的 Shell 權杖（token）。僅在刻意拼接受信任的 Shell 語法時，才於 `unsafe` 區塊內使用 `$unsafe{expr}`。

## 4. 型別化管線與轉換器（Transducer） {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` 傳回一個 `Pipeline<Text, Text>`，其指令階段會以 Shell 管線（`|`）串接，而行處理階段（`with_filter`、`with_map`、`with_take`、`with_drop`、`with_transducer`）則依宣告順序對擷取到的 stdout 執行。`core.base.iterator.Transducer<A, B>` 會將針對 `B` 的化簡器（reducer）轉換為針對 `A` 的化簡器，每次呼叫可自行選擇其累加器型別。

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` 會依輸入順序消耗清單。恆等轉換（identity transformation）會將每個項目傳遞給 `sink`。傳回 `ReduceResult.Reduced(acc)` 會在下一個項目之前提早停止。空清單則會直接傳回初始累加器而不呼叫 `sink`。

傳入 `counter` 作為 `sink` 即可從初始整數開始計數項目。

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` 會釋放該項目並傳回 `ReduceResult.Continue(())`。同步化簡器要求其輸入型別具備同步清理能力。

若需有狀態的折疊（fold），請將操作與呼叫端的狀態分別傳遞給 `transduce_stateful(inputs, operation, &mut state, initial, sink)`。該操作會在第一個項目之前接收一次 `sink` 與可變狀態；傳回的化簡器會依序處理項目，並在遇到 `Reduced` 時停止。`StatefulTransducer.new(initial_state, operation)` 會將兩者配對以供儲存。使用 `let (mut state, operation) = stage.into_parts();` 可依值取回兩者並在折疊結束後檢視狀態。若累加器持有參考，其被參考對象在結果使用期間必須保持存活。

## 5. 型別化指令 DSL — `GitCmd`、`DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` 與 `DockerCmd` 是帶有記錄型變體的**和型別**，而非流暢建構器（fluent builder）：你指定子指令並填入其欄位即可。它們本身也不會執行指令——`render()` 會產生經過引號跳脫的指令文字，再由 `sh` 執行。兩個型別上都沒有 `.run()` 方法，也不存在 `GitCmd.log()` / `DockerCmd.build(..)` 建構函式。

```verum
mount core.shell.{GitCmd, GitLogFormat, DockerCmd, DockerImage, sh};

let cmd = GitCmd.Log {
    format:    GitLogFormat.Oneline,   // Oneline | Short | Medium | Full | Custom(Text)
    max_count: Maybe.None,
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
};
let log = sh(&cmd.render()).await.ok()?;

let build = DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],   // 這是一個欄位，而非 `.build_arg` 步驟
};
let img = sh(&build.render()).await.ok()?;
```

此 DSL 的核心價值在於**轉譯（RENDERING）**：每個欄位都會經過主機的引號跳脫規則（`render_for(flav)` 可選擇不同的 `ShellFlavour`），因此包含空白或引號的分支名稱或標籤絕不會突破其引數邊界。
每個變體欄位皆對應一個具型別的旗標或運算元，拼寫錯誤的名稱會在編譯期直接報錯。

## 6. CBGR 管理的資源 {#6-cbgr-managed-resources}

`ShellFd`、`TempFile`、`FileLock` 與 `SharedFd` 擁有各自的作業系統控制代碼（handle），並在釋放（drop）時自動清理（`close`、`unlink`、建議性解鎖），無需繁瑣的 `defer` 樣板程式碼。

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // 在 `lock` 的生命週期內持有獨占鎖定
    do_critical_work();
}  // 鎖定於此處自動釋放
```

## 7. Shell 權限 {#7-shell-permissions}

`PermissionSet` 針對啟動程式、讀寫路徑、連線主機與存取環境變數分別持有獨立規則。請先以 `PermissionSet.deny_all()` 建立策略，再依需求啟用各項權能。每個 `with_*` 方法會取代該權能的允許清單；空清單則拒絕該權能的所有請求。

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

將該策略傳遞給 `ShellContext.with_permissions`。指令執行器在產生子程序之前會先檢查程式權限，若檢查失敗則傳回 `ShellError.PermissionDenied`。程式規則接受確切指令或其基底檔名（basename）；環境變數規則則比對完整的變數名稱。

使用 `with_fs_read` 與 `with_fs_write` 設定路徑規則。這兩項檢查會在經過詞法正規化後比對絕對路徑。字面目錄規則涵蓋其所有子孫路徑；如 `/project/out/*.log` 的 Glob 模式則選取符合的路徑。當呼叫端實際使用該路徑時，符號連結會由檔案系統解析。

使用 `with_net` 設定確切主機、萬用字元網域，以及 IPv4 或 IPv6 網路。附加連接埠可進一步限制規則，例如 `*.example.invalid:443` 或 `[::1]:22`。傳入連接埠零的呼叫端表示請求僅檢查主機。

`core.shell.permissions.parse_frontmatter` 會讀取 `// !@permission(...)` 指示，從全部拒絕策略開始並收集列出的授權；未包含指示的指令碼則會取得 `PermissionSet.unrestricted()`。若需在 Tier 0 與 Tier 1 AOT 之間取得 CLI 強制執行的指令碼權限，請使用 `// /// script` TOML 的 `permissions = [...]` frontmatter 以及 `verum run --allow` / `--deny-all`（詳見[指令碼模式](../getting-started/script-mode.md#frontmatter)）。

## 8. MockLayer — 可測試的 Shell 指令碼 {#8-mocklayer-testable-shell-scripts}

模擬層是透過一組 `MockResponse` 清單建立，並以靜態建構函式交給 `ShellContext`——不存在可串接的 `.mock(pattern, output)` 建構器：

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` 與 `MockResponse.failure(pattern, stderr, code)` 是兩個可用的建構函式。模式會先進行精確比對，其次為子字串比對；`"*"` 則是萬用匹配。`ShellContext.lenient_mock([..])` 行為相同，但關閉了 `strict_no_match`，因此未匹配的指令會落回真實 Shell 執行，而非拋出錯誤。

:::caution{title="尚未接線至上下文系統"}
`provide ShellContext = ctx;` 目前尚未傳遞至 `sh()` / `sh_check()`。
兩者在內部（`core/shell/exec.vr`）皆透過呼叫 `ShellContext.default()` 來解析其上下文，因此透過 `provide` 提供的模擬上下文在建構後會被忽略——指令仍會實際啟動執行。

`vcs/specs/L2-standard/shell/mock_context_integration.vr` 在其註解中也說明了相同情況，且出於同一原因它是一個 `typecheck-pass` 規格測試：它固定了已實作的建構介面，並未宣稱分派機制已接線完成。

在該接線完成之前，請透過明確傳遞的 `ShellContext` 來使用模擬層，並從 `ShellResult` 讀取結果——`.stdout()`、`.text()`、`.lines()`、`.code()`、`.success()`。
:::

## 9. 背景工作 {#9-background-jobs}

在執行中的非同步任務內呼叫 `background(command)` 或 `background_with_grace(command, grace)`。該工作會取得指令文字的所有權並立即傳回 `JobHandle`。使用 `command()` 檢視已提交的指令，並使用 `is_finished()` 檢查其狀態。

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

`wait()` 與 `kill()` 皆會消耗該控制代碼並傳回一個 `JobWait` future。等待它（await）即可取得 `Result<ShellResult, ShellError>`。正常結束會保留程序的結束代碼（包含非零代碼）以及 stdout 與 stderr。請求取消時會立即生效；執行中的程序會獲得指定的寬限期（grace period）以優雅終止，逾期後執行期會強制終止並回收該程序。

`parallel(commands).await` 會依輸入順序傳回每個指令的結果。當上限為正數時，`parallel_bounded(commands, limit).await` 最多同時維持 `limit` 個指令執行中。兩者皆會保留每個已完成程序的結束狀態。

`fail_fast(commands).await` 依輸入順序傳回成功結果。若某個指令在較早的指令仍在執行時失敗，群組會取消其同儕指令並等待其清理完成，再傳回最先觀察到的錯誤。非零結束會產生帶有原始狀態與 stderr 的 `ShellError.NonZeroExit`。

`fanout(commands, NurseryErrorBehavior.WaitAll).await` 會在 nursery 中執行指令，並為每個輸入傳回一個結果。非成功結束的指令會在其對應位置產生 `ShellError.NonZeroExit`。nursery 本身的任務失敗則透過外層 `Result` 回報。

## 10. 串流 — 具邊界的行讀取器 {#10-streaming-bounded-line-readers}

在作用中的 `AsyncRuntime` 內呼叫 `core.shell.stream.stream_lines_bounded(&command, config).await`。它會啟動 Shell 指令並傳回 `Result<LineStream, ShellError>`。接收端以 UTF-8 產生 stdout 的每一行；換行符號會被移除，最後一行亦可在 EOF 處結束。無效的 UTF-8 會產生帶有該指令的 `ShellError.SpawnFailed`。

`StreamConfig.default()` 最多緩衝 256 行、每次讀取最多 8192 位元組，並將總 stdout（含換行符號）限制為 16 MiB。緩衝區滿時會使生產端等待。`StreamConfig.lossy(capacity)` 在緩衝區滿時會捨棄最舊的緩衝行。`StreamConfig.sampled(capacity, interval)` 會保留第一行，之後每間隔 `interval` 個位置保留一行。容量與間隔皆必須為正數。

`stream.collect().await` 會將 `LineStream` 排空為 `Result<List<Text>, ShellError>`。等待 `stream.job.wait()` 可取得指令的結束狀態。`stream_lines(&command)` 非同步產生器使用有界預取（bounded prefetch），且沒有總位元組上限。

### 監看路徑 {#watching-paths}

`core.shell.watch.watch(pattern)` 每 200 ms 輪詢一次目前目錄。使用 `watch_with(pattern, interval, filter)` 可變更間隔或設定 `WatchFilter`。主 glob 與任何篩選模式皆比對相對於受監看目錄的路徑。在 glob 中請使用 `/` 分隔路徑元件。

`WatchFilter.default()` 會略過既有的路徑並使用 100 ms 的防抖（debounce）視窗。`with_initial(true)` 會將既有符合項目回報為 `Created`。`with_pattern(pattern)` 會進一步限縮匹配項目。`with_debounce(window)` 會在視窗期滿時或之後的第一次掃描發布淨變更；若某變更在該次掃描前即已復原，則不會產生事件。零長度視窗會在觀察到變更的當次掃描立即發布事件。輪詢模式以一秒解析度比較修改時間。

請在作用中的 `AsyncRuntime` 內啟動監看器。在 macOS 上，`watch_native(pattern)` 使用 kqueue 訂閱啟動時符合的路徑。原生重新命名事件攜帶作業系統回報的路徑；原生修改事件在兩個時間戳記欄位均攜帶 `Maybe.None`；輪詢修改事件則攜帶包含前一個與目前 Unix 時間戳記的 `Maybe.Some`。

使用 `handle.receiver.recv_fut().await` 讀取事件。等待 `handle.job.kill()` 會請求取消，並在背景工作者停止後傳回 `ShellError.Cancelled`。當工作者結束時，事件接收端即會關閉。等待 `handle.job.wait()` 可觀察註冊或檔案系統錯誤。

Linux 原生後端選擇 inotify 且目前無法編譯。在 Windows 上，`watch_native` 會退回使用輪詢監看器，其底層使用由原生 Windows 目錄搜尋控制代碼與檔案資訊查詢所支援的 `core.io.fs.read_dir` 與 `core.io.fs.metadata`。

## 11. 交叉參考 {#11-cross-references}

- [實戰手冊 → CLI 工具](../cookbook/cli-tool.md) — 使用 `core.shell` 建構完整的 CLI 應用程式。
- [實戰手冊 → Shell 指令碼](../cookbook/shell-scripting.md) — `core.shell` 實用配方。
- [教學 → CLI 工具](../tutorials/cli-tool.md) — 引導式步驟教學。
- [標準程式庫 → io](./io.md) — 檔案 I/O 基礎。
- [標準程式庫 → context](./context.md) — `ShellContext` 的依賴注入機制。
- [語言 → 上下文系統](../language/context-system.md) — 底層語言介面。
- [架構型別 → Capability](../architecture-types/primitives/capability.md) — 與 `PermissionSet` 相對應的架構設計。
