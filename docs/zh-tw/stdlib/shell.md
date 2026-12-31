---
sidebar_position: 26
title: "core.shell — 型別化 Shell 指令碼"
description: "Verum 的型別化 Shell 指令碼框架 — sh#\"...\" ShellCommand 字面值、具備重試／逾時／取消的 Executor、Pipeline 與 Transducer 組合、GitCmd/DockerCmd/KubectlCmd DSL、受 CBGR 管理的檔案描述子與鎖定、純內建操作、文字工具、互動提示、進度顯示、訊號與指令碼輔助函式。"
status: partial
status_detail: "core.shell.escape（complete）與 core-tests/shell 中的 partial 測試套件（command、context、permissions、result、signal、builtins、glob、pipeline、progress、resources、script、text_utils、transducer、verify、watch、dsl.git、dsl.docker 與 dsl.kubectl）皆已通過直譯器一致性測試。executor、jobs、stream 與其餘執行期／互動式子模組仍維持未驗證狀態；作用域 ShellContext DI 分派已接線至 core.shell.exec、ShellCommand 與 Executor。"
slug: "/zh-tw/docs/stdlib/shell"
locale: "zh-tw"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — 型別化 Shell 指令碼 {#core-shell-typed-shell-scripting}

**層級：** Ring 5（`domain`）· **掛載：** `mount core.shell.*;`

`core.shell` 是 Verum 的 Shell 指令碼框架。它結合了 Shell 的人體工學（`sh#"..."` 標籤字面值、管線、glob 匹配、檔案監視器、互動提示、訊號以及行程內檔案／文字內建操作）與系統語言的保證：自動跳脫的指令插值、具型別的 `ShellResult` / `ShellError` 值、受 CBGR（基於權能與世代的參考）管理的仿射 OS 資源（`ShellFd`、`TempFile`、`FileLock`）、權能原則（`PermissionSet`），以及針對 `git`、`docker` 與 `kubectl` 的型別化指令 DSL。

針對編排程序與檔案的自動化、建置、部署及 DevOps 指令碼，請選擇 `core.shell`。設計複雜的旗標／子命令引數介面時請選擇 [`core.cli`](./cli.md)，而要在 Verum 宿主應用程式中內嵌執行期指令碼直譯器時則請選擇 [`core.script`](./script.md)。

### 選擇 Shell 介面 {#choosing-a-shell-interface}

| 介面 | 範例 | 最適合用於 |
|---|---|---|
| **`sh#"..."` 標籤字面值** | `sh#"rg ${pat} src".run_check().await?` | 具備自動 Shell 注入跳脫的簡潔指令 |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | 具備明確取消與結束狀態檢查的直接程序執行 |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | 需要重試、退避與逾時控制的不穩定網路／CI 步驟 |
| **`Pipeline` + 轉導器** | `pipeline(...).pipe(...).run()` | 交錯執行多階段指令與行程內逐行轉換 |
| **型別化 DSL（`git`、`docker`、`kubectl`）** | `core.shell.dsl.*` | 透過精化輸入（`GitUrl`、`DockerImage`、`KubeName`）提早拒絕格式錯誤的引數 |
| **純內建操作** | `core.shell.builtins`（`cp`、`mkdir_p`、`cat`、`which`） | 無須衍生外部二進位檔的跨平台檔案／路徑步驟 |

## 快速入門 {#quick-start}

### 純指令跳脫與文字工具（無須衍生子程序即可執行） {#pure-shell-helpers}

完全在行程內建構安全加引號的指令並篩選／去重複文字行，零外部程序衍生：

```verum
mount core.shell.command.ShellCommand;
mount core.shell.escape.{ShellFlavour, shell_join_for};
mount core.shell.text_utils.{grep, sort_unique};

fn main() {
    let args: List<Text> = ["rg".clone(), "--fixed-strings".clone(), "hello world".clone()];
    let joined = shell_join_for(&args, ShellFlavour.Posix);
    assert_eq(joined, "rg --fixed-strings 'hello world'");

    let cmd = ShellCommand.new("echo ok".clone());
    assert_eq(*cmd.as_text(), "echo ok");

    let lines: List<Text> = ["ok:2".clone(), "skip".clone(), "ok:1".clone(), "ok:2".clone()];
    let matched = grep(&"ok:", &lines);
    let sorted = sort_unique(&matched);
    assert_eq(sorted.len(), 2);
    assert_eq(sorted[0], "ok:1");
    assert_eq(sorted[1], "ok:2");
}
```

### 執行外部指令與 glob 匹配（`async`） {#async-shell-commands}

```verum
mount core.shell.*;

async fn main() -> Result<(), ShellError> {
    let status: ShellResult = git(GitCmd.Status { short: true, porcelain: true }).await?;
    let branch: ShellResult = status.ok()?;
    if !branch.is_empty() {
        print(f"Working tree changes:\n{branch.stdout()}");
    }

    let files = glob_files(&"src/**/*.vr")?;
    let count = f"{files.len()}";
    let cmd_res: ShellResult = sh#"echo Found ${count} Verum sources".run_check().await?;
    let summary: ShellResult = cmd_res.ok()?;
    print(f"{summary.text()}\n");
    Result.Ok(())
}
```

## 模組配置 {#module-layout}

`mount core.shell.*;` 會從所有子模組重新匯出主要 API 介面：

| 子模組 | 主要匯出項目 |
| --- | --- |
| `core.shell.command` | `ShellCommand`（`sh#"..."` 字面值的型別） |
| `core.shell.exec` | `sh`、`sh_check`、`sh_with_cancel`、`run`、`run_with_cancel`、`sh_in`、`sh_check_in`、`sh_with_cancel_in`、`run_in`、`run_with_cancel_in` |
| `core.shell.executor` | `Executor`、`ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`、`ShellError`（由 `core.shell.*` 重新匯出）；`ExitStatus` 與 `ShellLinesIter` 請直接從 `core.shell.result` 掛載 |
| `core.shell.escape` | `ShellFlavour`、`ShellEscape`、`ShellRaw`、`Escaper`、`default_flavour`、`shell_join`、`shell_join_for`、`validate_sh` |
| `core.shell.context` | `ShellContext`、`ShellContextGuard`、`MockLayer`、`MockResponse`、`current_shell_context`、`push_shell_context`、`pop_shell_context`、`set_shell_context`、`reset_shell_context`、`with_shell_context`、`cd`、`set_env`、`cwd` |
| `core.shell.permissions` | `PermissionSet`、`PermissionKind`、`parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`、`PipelineStage`、`pipeline` |
| `core.shell.transducer` | `mapping`、`filtering`、`taking`、`dropping`、`taking_while`、`dropping_while`、`dedup_consecutive`、`flat_mapping`、`tap`、`compose`、`compose3`、`identity`、`list_appender`、`counter`、`drain`、`transduce_list`、`transduce_into`、`transduce_stateful`（以及來自 `core.base.iterator` 的 `Reducer`、`ReduceResult`、`Transducer`、`StatefulTransducer`） |
| `core.shell.jobs` | `JobHandle`、`JobWait`、`background`、`background_with_grace`、`wait_all`、`parallel`、`parallel_bounded`、`fail_fast`、`fanout` |
| `core.shell.stream` | `OverflowPolicy`、`StreamConfig`、`LineStream`、`stream_lines`、`stream_lines_bounded` |
| `core.shell.resources` | `ShellFd`、`TempFile`、`FileLock`、`LockKind`、`SharedFd` |
| `core.shell.builtins` | `cp`、`mv`、`rm`、`rm_rf`、`mkdir`、`mkdir_p`、`cat`、`cat_bytes`、`write`、`write_str`、`append`、`path_exists`、`is_file`、`is_dir`、`which`、`command_exists`、`temp_dir`、`temp_file` |
| `core.shell.glob` | `glob`、`glob_with_hidden`、`glob_in`、`glob_files`、`glob_dirs` |
| `core.shell.watch` | `WatchEvent`、`WatchFilter`、`WatchHandle`、`watch`、`watch_with`、`watch_native` |
| `core.shell.interactive` | `input`、`input_opt`、`input_default`、`input_required`、`input_validated`、`password`、`confirm`、`confirm_default_yes`、`select`、`multi_select` |
| `core.shell.progress` | `Progress`、`ProgressStyle`、`Spinner`、`SpinnerStop` |
| `core.shell.signal` | `SignalGuard`、`trap`、`on_interrupt`、`on_terminate`、`cleanup_on_exit`、`with_trap`、`with_interrupt_trap`、`with_signal_ignored` |
| `core.shell.text_utils` | `grep`、`grep_i`、`grep_v`、`grep_re`、`grep_capture`、`sed_replace`、`sed_replace_re`、`sed_each_line`、`awk_field`、`awk_field_sep`、`sort`、`uniq`、`sort_unique`、`Counts`、`wc`、`column_format`、`t_grep`、`t_sed` |
| `core.shell.verify` | `NonEmpty<T>`、`BoundedText`、`EnvName`、`EnvValue`、`SemVerRef`、`PortNumber`、`HostName`、`DeployConfig`、`S3Bucket` |
| `core.shell.script` | `args`、`arg`、`args_count`、`exit`、`exit_success`、`exit_failure`、`die`、`bootstrap`、`bootstrap_from_file`、`script_main` |
| `core.shell.dsl.git` | `GitCmd`、`GitUrl`、`GitRefspec`、`GitBranch`、`ForceMode`、`GitLogFormat`、`git` |
| `core.shell.dsl.docker` | `DockerCmd`、`DockerImage`、`DockerTag`、`PortMapping`、`VolumeMount`、`docker` |
| `core.shell.dsl.kubectl` | `KubectlCmd<R>`、`KubeResource`、`Pod`、`Deployment`、`K8sService`、`ConfigMap`、`Secret`、`Namespace`、`KubeName`、`KubeNamespace`、`KubeOutput`、`kubectl` |

## 指令執行（`core.shell.exec`、`core.shell.command`、`core.shell.executor`） {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### 核心執行器函式 {#core-executor-functions}

標準派發器會從作用域上下文堆疊（`current_shell_context()`）解析作用中的 `ShellContext`；其對應的 `*_in` 函式則接收明確的 `&ShellContext`，而不更動環境狀態：

| 函式 | 回傳型別 | 行為 |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | 透過 `<shell> -c` 執行指令文字；擷取 stdout、stderr 與結束狀態。分派錯誤會產生結束碼為 `255` 的合成結果。 |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | 透過 `<shell> -c` 執行指令文字；將分派錯誤呈現為 `Result.Err`。已完成的子程序會保留其結束狀態（呼叫 `.ok()?` 可拒絕非零結束碼）。 |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | 直接執行，傳入 `args: List<Text>` 而不經過 Shell 解譯。 |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | 可取消的 Shell 執行；送出 `SIGTERM`，並於 `grace: Duration`（`Duration.zero()` 使用預設 5 秒）後送出 `SIGKILL`。 |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | 具備相同寬限視窗終止行為的可取消直接執行。 |

### `ShellResult` 與 `ShellError`（`core.shell.result`） {#shellresult-and-shellerror-core-shell-result}

`ShellResult` 會保留原始 stdout 與 stderr 位元組（UTF-8 解碼為選用）：`.stdout()`、`.text()`（去除前後空白）、`.lines()`、`.stderr()`、`.bytes()`、`.code()`、`.success()`、`.is_empty()`、`.elapsed()`、`.command_text()`、`.ok()`（將非零結束轉換為 `ShellError.NonZeroExit`），以及透過 `ShellLinesIter`（其本身同時實作了 `Iterator` 與 `IntoIterator`）針對 stdout 行的 `IntoIterator`。

每個 `ShellError` 變體皆公開 `command: Text` 欄位（亦可透過 `.command(&self) -> &Text` 讀取），並實作 `Display`、`Debug`、`Clone`、`PartialEq`、`Eq` 與 `Send`（`NonZeroExit` 會比較 `command`、`status.code()` 與 `stderr`）：

| `ShellError` 變體 | 額外公開欄位 |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`、`stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`、`cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` 與 `sh#"..."` 標籤字面值（`core.shell.command`） {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` 會建構具值語意的 `ShellCommand` 而不會立即執行。每個 `${expr}` 插值皆會透過 `ShellEscape` 自動跳脫，使插值資料成為單一安全的 Shell 權杖（token）；原始未加引號的拼接則需要在 `unsafe` 區塊內使用 `$unsafe{expr}`。

| `ShellCommand` 上的方法 | 簽章 | 行為 |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | 包裝已跳脫的指令文字 |
| `as_text` | `fn(&self) -> &Text` | 借用所擷取的指令文字以供診斷 |
| `run` | `async fn(&self) -> ShellResult` | 在作用中的 `ShellContext` 下透過 `sh` 執行 |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | 在明確的 `ShellContext` 下透過 `sh_in` 執行 |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | 在作用中的 `ShellContext` 下透過 `sh_check` 執行 |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | 在明確的 `ShellContext` 下透過 `sh_check_in` 執行 |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | 透過 `sh_with_cancel` 執行 |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | 於 `after` 後以 5 秒寬限期取消 |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | 產出 stdout 行的非同步產生器 |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | 具備背壓感知的 `LineStream` |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | 在單一 Shell 呼叫中串接為 `self \| other` |
| `merge_stderr` | `fn(self) -> ShellCommand` | 附加 `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | 附加 `> path`（呼叫端須自行跳脫 `path`） |

### `Executor` 與重試機制（`core.shell.executor`） {#executor-and-retries-core-shell-executor}

`Executor` 是不可變建構器（`new`、`with_timeout`、`with_retry`、`with_cancel`、`with_context`、`with_grace`、`sh`、`run`、`run_idempotent`）。呼叫 `with_context(ctx: ShellContext)` 會繫結明確的 `ShellContext` 覆寫，使 `Executor.sh` 與 `Executor.run` 透過 `sh_with_cancel_in` / `run_with_cancel_in` 進行派發，而不讀取或更動環境堆疊；未指定時，`Executor` 會讀取作用中的 `ShellContext` 堆疊。未設定重試原則時，`Executor.sh` 與 `Executor.run` 會回傳已完成子程序的狀態（包含非零結束碼）。設定 `with_retry(policy)` 時，非零結束碼會轉換為 `ShellError.NonZeroExit`，並在尚有剩餘嘗試次數時（`max_attempts` 包含首次嘗試）傳遞給 `policy.retry_on`。

`ShellRetryPolicy` 建構子：`simple(max)`（指數全抖動 1 s–30 s，重試除 `PermissionDenied` 外的所有錯誤）、`on_exit_codes(max, codes)`（500 ms–15 s 抖動），以及 `custom(max, backoff, retry_on)`。

`with_timeout(duration)` 會在所有嘗試與退避延遲之間強制執行單一總期限；`with_cancel(token)` 則將外部取消與該期限組合。任一者觸發時都會中斷重試休眠，並以 `ShellError.Cancelled` 終止活躍的子程序。

## Shell 跳脫（`core.shell.escape`） {#shell-escaping-core-shell-escape}

`core.shell.escape` 可跨四種 Shell 方言防止 Shell 注入攻擊：

| 型別 / 函式 | 介面 | 角色 |
| --- | --- | --- |
| `ShellFlavour` | `Posix`、`Fish`、`Cmd`、`PowerShell`（`Clone`、`PartialEq`、`Eq`、`Debug`）；`default_flavour()`（Linux/macOS 上為 `Posix`，Windows 上為 `Cmd`） | 選擇目標 Shell 的引號規則 |
| `ShellEscape` | 具備 `fn shell_quote(&self, flavour: ShellFlavour) -> Text` 的協定。內建實作：`Text`、`Int`、`Bool`、`&T`、`List<T>`（以空白串接）、`Maybe<T>`（`None` 時為 `""`）、`ShellRaw`。 | `sh#"..."` 中 `${expr}` 的必要約束 |
| `ShellRaw` | `ShellRaw.new(s: Text)`（`@unsafe_required`） | 支撐 `$unsafe{...}` 的原樣未加引號選擇退出機制 |
| `Escaper` | `quote_for(&s, flavour)`、`posix(&s)`、`posix_safe_unquoted(&s)`、`single_quote(&s)`、`fish(&s)`、`powershell(&s)`、`cmd_exe(&s)` | 依方言進行單趟純引號跳脫 |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | 以空白串接已加引號的權杖 |
| `validate_sh` | `fn(s: &Text) -> Bool` | 檢查單引號／雙引號是否平衡及尾端反斜線 |

## 型別化管線與轉換器（`core.shell.pipeline`、`core.shell.transducer`） {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` 回傳一個 `Pipeline<Text, Text>`（`len(&self) -> Int` 會回報階段數），能以確切的宣告順序執行交錯排列的 `Command` 階段與行階段（`with_map`、`with_filter`、`with_take`、`with_drop`、`with_transducer`）。相鄰的 `Command` 階段會以 Shell 管線串接；行階段則會在其宣告位置執行，並透過非阻塞背壓處理、提早退出（broken-pipe）處理與取消支援，將變換後的輸出串流至後續任何指令的 stdin。純指令管線會直接執行，並原封不動地保留結束狀態、stderr 與原始位元組。

請使用 `run()`、`run_in(&ctx)`、`run_with_cancel(&token, grace)` 或 `run_with_cancel_in(&ctx, &token, grace)` 執行管線——並在每個階段間保留作用中或明確指定的 `ShellContext` 權限與環境邊界。

`core.shell.transducer` 針對 `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}` 提供面向 Shell 的工廠函式：

| 類別 | 匯出項目 |
| --- | --- |
| 無狀態運算子 | `mapping(f)`、`filtering(pred)`、`flat_mapping(f)`、`tap(f)`、`identity()` |
| 具狀態運算子 | `taking(n)`、`dropping(n)`、`taking_while(pred)`、`dropping_while(pred)`、`dedup_consecutive()` |
| 組合 | `compose(t1, t2)`、`compose3(t1, t2, t3)` |
| 接收槽（Sinks） | `list_appender()`、`counter(acc, item)`、`drain(acc, item)` |
| 驅動器 | `transduce_list(xs, t)`、`transduce_into(xs, t, initial, sink)`、`transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` 會依序消耗 `xs`，並在任何階段或接收槽回傳 `ReduceResult.Reduced(acc)` 時立即停止。對於具狀態的摺疊，請將 `StatefulTransducer.new(initial_state, operation)` 與 `let (mut state, operation) = stage.into_parts();` 配對使用，並將 `operation` 與 `&mut state` 傳遞給 `transduce_stateful`。

## 型別化指令 DSL（`git`、`docker`、`kubectl`） {#typed-command-dsls-git-docker-kubectl}

這三個 DSL 皆將指令建模為代數和型別，搭配經驗證的精化原子（`parse(Text) -> Result<T, ShellError>`）、`.render() -> Text` / `.render_for(ShellFlavour) -> Text` 引號轉譯器，以及透過 `sh_check` 轉譯並分派的第一級非同步執行器（`git`、`docker`、`kubectl`）。

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **經驗證的原子與列舉：** `GitUrl.parse`、`GitRefspec.parse`、`GitBranch.parse`、`ForceMode`（`Force`、`ForceWithLease`）、`GitLogFormat`（`Oneline`、`Short`、`Medium`、`Full`、`Custom(Text)`）。
- **`GitCmd` 變體：** `Clone`、`Commit`、`Log`、`Push`、`Pull`、`Checkout`、`Status`、`Add`、`Diff`。
- **執行器：** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`。

```verum
mount core.shell.{GitCmd, GitLogFormat, git};

let log = git(GitCmd.Log {
    format:    GitLogFormat.Oneline,
    max_count: Maybe.Some(20),
    author:    Maybe.Some("alice"),
    since:     Maybe.Some("1 week ago"),
    until:     Maybe.None,
    path:      Maybe.None,
}).await?.ok()?;
```

### `core.shell.dsl.docker` {#core-shell-dsl-docker}

- **經驗證的原子與輔助函式：** `DockerImage.parse`、`DockerTag.parse`、`PortMapping.tcp(host, container)` / `udp(...)`、`VolumeMount.rw(host, container)` / `ro(...)`。
- **`DockerCmd` 變體：** `Build`、`Run`、`Push`、`Pull`、`Stop`、`Logs`。
- **執行器：** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`。

```verum
mount core.shell.{DockerCmd, DockerImage, docker};
mount core.io.path.PathBuf;

let img = docker(DockerCmd.Build {
    context:    PathBuf.from("."),
    tag:        DockerImage.parse("myapp:latest")?,
    file:       Maybe.Some(PathBuf.from("./Dockerfile")),
    target:     Maybe.None,
    no_cache:   false,
    build_args: [("VERSION", "1.2.3")],
}).await?.ok()?;
```

### `core.shell.dsl.kubectl` {#core-shell-dsl-kubectl}

`KubectlCmd<R: KubeResource>` 以實作 `KubeResource` 的標記型別參數化指令：

| 標記型別 | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **經驗證的原子與列舉：** `KubeName.parse`（DNS-1123 標籤，≤ 63 字元）、`KubeNamespace.parse`、`KubeOutput`（`Wide`、`Json`、`Yaml`、`Name`、`Custom(Text)`）。
- **`KubectlCmd<R>` 變體：** `Apply`、`Get`、`Describe`、`Delete`、`Logs`、`Exec`、`RolloutStatus`、`PortForward`。針對 `supports_logs()` / `supports_exec()` 為 `false` 的資源標記對 `Logs` 或 `Exec` 呼叫 `render` 會觸發 panic。
- **執行器：** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`。

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## 純內建操作與檔案系統公用工具（`builtins`、`glob`、`watch`） {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### 內建檔案與 PATH 操作（`core.shell.builtins`） {#built-in-file-and-path-operations-core-shell-builtins}

建構於 `core.io.fs` 與 `core.base.env` 之上的純 Verum 實作，避免產生子程序，並呈現一致的 `Result<..., ShellError>` 錯誤：

| 群組 | 函式 |
| --- | --- |
| 複製 / 移動 / 刪除 | `cp(from, to) -> Result<Int, ShellError>`、`mv(from, to)`（跨磁碟區時退回至複製加刪除）、`rm(path)`、`rm_rf(path)`（路徑已不存在時亦成功） |
| 目錄 | `mkdir(path)`、`mkdir_p(path)` |
| 讀取 / 寫入 | `cat(path) -> Result<Text, ShellError>`、`cat_bytes(path) -> Result<List<Byte>, ShellError>`、`write(path, &[Byte])`、`write_str(path, &Text)`、`append(path, &[Byte])` |
| 查詢與 PATH | `path_exists(path)`、`is_file(path)`、`is_dir(path)`、`which(&program) -> Maybe<PathBuf>`（在 Windows 上檢查 `.exe`/`.cmd`/`.bat`）、`command_exists(&program)` |
| 暫存輔助函式 | `temp_dir() -> PathBuf`、`temp_file() -> Result<TempFile, ShellError>` |

### 檔案系統 glob 匹配（`core.shell.glob`） {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` 會在指定的基底目錄下回傳依字典序排序的 `PathBuf` 值。`glob`、`glob_files`、`glob_dirs` 與 `glob_with_hidden` 則從程序工作目錄運作。`*` 停留於單一路徑元件內，`**` 可跨越多個分隔符號，`?` 比對一個非分隔符號位元組，而 `[abc]`/`[!abc]` 則比對字元類別。走訪會進入真實目錄並跳過沿著符號連結的向下走訪；無效模式會回傳 `ShellError.SpawnFailed`。

### 監視路徑（`core.shell.watch`） {#watching-paths-core-shell-watch}

`watch(pattern)` 每 200 ms 輪詢一次目前目錄；`watch_with(pattern, interval, filter)` 可設定輪詢間隔與 `WatchFilter`（`default()` 跳過初始比對並採用 100 ms 去彈跳；另有 `with_initial`、`with_debounce`、`with_pattern`）。`WatchEvent` 具四個變體：`Created { path }`、`Modified { path, prev_mtime, new_mtime }`、`Deleted { path }`、`Renamed { path }`（全部皆公開 `.path()`）。

請在作用中的 `AsyncRuntime` 內啟動監視器，透過 `handle.receiver.recv_fut().await` 或 `handle.for_each(f).await` 讀取事件，並透過 `handle.job.kill().await` 停止。在 macOS 上，`watch_native(pattern)` 使用 `kqueue`（訂閱初始符合的路徑；`Modified` 攜帶 `Maybe.None` 時間戳記）。在 Linux 上，原生 inotify 編譯目前會失敗；在 Windows 上，`watch_native` 會退回至輪詢模式。

## 純文字公用工具（`core.shell.text_utils`） {#pure-text-utilities-core-shell-textutils}

在行程內取代產生 `grep`、`sed`、`awk`、`sort`、`uniq` 與 `wc` 的純函式替代方案：

| 函式 / 型別 | 簽章 | 行為 |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | 精確子字串、不分大小寫或反向行篩選 |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | 正規表示式行篩選 / 從每個符合行擷取第一個符合項 |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | 字面或正規表示式取代（支援 `$1`、`$2` 反向參考） |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | 逐行字面取代 |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | 依空白或顯式分隔符號進行從 0 起算的欄位擷取（缺少時為 `""`） |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | 字典序排序與連續去重複 |
| `wc` / `Counts` | `(&Text) -> Counts`（`public lines`、`public words`、`public bytes`；實作 `Clone`、`PartialEq`、`Eq`、`Debug`） | 行數、字數與位元組數統計 |
| `column_format` | `(&List<List<Text>>) -> Text` | 自動計算寬度並以空白填補的表格格式化器 |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | 相容於管線的轉換器包裝 |

## 受 CBGR 管理的資源（`core.shell.resources`） {#cbgr-managed-resources-core-shell-resources}

`ShellFd`、`TempFile` 與 `FileLock` 是 `affine` 型別，在卸除（drop）時會自動釋放 OS 控制代碼；`SharedFd` 則提供跨非同步任務的參考計數共享。

| 型別 | 關鍵 API | 卸除行為 |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`、`unsafe from_raw(Int)`、`as_raw()`、`close()`、`is_closed()` | 關閉底層的 `File` 描述子 |
| `TempFile` | `new()`、`new_in(&PathBuf)`、`path()`、`file()`、`persist() -> PathBuf` | 關閉控制代碼並解除檔案連結，除非已呼叫 `persist` |
| `FileLock` | `lock_exclusive(&Path)`、`lock_shared(&Path)`、`try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`、`release()`；`LockKind`（`Shared`、`Exclusive`） | 釋放勸告性整檔鎖定並關閉檔案 |
| `SharedFd` | `new(ShellFd)`、固有 `clone(&self) -> SharedFd`（非 `Clone` 協定）、`as_raw()`、`is_unique()` | 當最後一個複本卸除時關閉描述子 |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // 勸告性鎖定會在此處自動釋放
```

## 上下文、權限與 `MockLayer`（`context`、`permissions`） {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`、作用域 DI 堆疊與自由輔助函式（`core.shell.context`） {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` 封裝了工作目錄、附加環境覆寫、Shell 方言、Shell 執行檔、`PermissionSet`、可選的 `MockLayer`、`verbose` 與 `dry_run`：

- **建構子：** `ShellContext.default()`、`ShellContext.for_tests()`（嚴格空模擬 + `PermissionSet.deny_all()`）、`ShellContext.at(path)`、`ShellContext.mock(responses)`、`ShellContext.lenient_mock(responses)`。
- **可鏈接建構器：** `with_cwd`、`with_env`、`with_flavour`、`with_shell`、`with_permissions`、`with_verbose`、`with_dry_run`。
- **解析輔助函式：** `effective_cwd() -> Maybe<Text>`、`configure_command(&mut Command)`、`resolve_shell() -> Text`、`shell_command_flag() -> Text`。
- **自由輔助函式：** `cwd() -> Maybe<Text>`、`cd(path: &Text) -> ShellContext`、`set_env(key: &Text, value: &Text) -> ShellContext` — 各自透過 `current_shell_context()` 讀取作用中的 `ShellContext` 並衍生出更新後的複本，而不更動程序全域狀態。

`core.shell.context` 維護了一個執行緒安全、受 `Mutex` 保護的作用域 `ShellContext` 堆疊，供 `sh`、`sh_check`、`run`、`sh_with_cancel`、`run_with_cancel`、`ShellCommand.{run, run_check}`、`Executor`（未設定 `.with_context(...)` 時）以及 `cwd` / `cd` / `set_env` 查詢使用：

| 函式 / 型別 | 簽章 | 行為 |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | 回傳頂端 `ShellContext` 的快照複本，當堆疊為空時退回至 `ShellContext.default()` |
| `push_shell_context` | `fn(ctx: ShellContext)` | 將 `ctx` 推入作為作用中的 `ShellContext` |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | 彈出並回傳最近推入的 `ShellContext`（若有） |
| `set_shell_context` | `fn(ctx: ShellContext)` | 取代作用中堆疊頂端的 `ShellContext`（若堆疊為空則推入） |
| `reset_shell_context` | `fn()` | 清除所有已安裝的框架，還原為 `ShellContext.default()` |
| `ShellContextGuard` | `affine`；`enter(ctx) -> ShellContextGuard`、`release(mut self)` | RAII 守衛，於進入時推入 `ctx`，並於 `Drop` 時自動彈出（或透過 `release()` 提前釋放） |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | 在 `ShellContextGuard.enter(ctx)` 內執行 `body`，於回傳或展開時還原先前的上下文 |

對於需要逐任務隔離而不觸及整個程序環境堆疊的並行非同步任務，請使用 `sh_in`、`sh_check_in`、`run_in`、`sh_with_cancel_in`、`run_with_cancel_in`、`ShellCommand.{run_in, run_check_in}` 或 `Executor.new().with_context(ctx)` 明確傳遞 `&ctx`。

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // 在作用中的 ShellContext 堆疊上進行作用域 RAII 安裝：
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // 此處還原先前的 ShellContext

    // 明確的逐次呼叫上下文（任務隔離，不更動環境堆疊）：
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // 同步作用域輔助函式：
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Shell 權限（`core.shell.permissions`） {#shell-permissions-core-shell-permissions}

`PermissionSet` 攜帶各自獨立的可選允許清單（`run`、`fs_read`、`fs_write`、`net`、`env`）以及 `PermissionKind` 和型別（`Run`、`FsRead`、`FsWrite`、`Net`、`Env`）。請從 `PermissionSet.deny_all()` 開始，再透過 `with_run`、`with_fs_read`、`with_fs_write`、`with_net` 與 `with_env` 啟用權能，或使用 `PermissionSet.unrestricted()`。

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` 比對精確程式路徑或其基底名稱（basename）。
- `check_fs_read` / `check_fs_write` 將詞法正規化後的絕對路徑與字面目錄（涵蓋子代）或 glob 模式進行比較。
- `check_net(host, port)` 比對精確主機、萬用字元網域（`*.example.invalid:443`）以及 IPv4/IPv6 CIDR（`[::1]:22`）；連接埠 `0` 表示請求僅檢查主機。
- `check_env` 比對完整的變數名稱。
- `parse_frontmatter(source)` 會將 `// !@permission(...)` 指示詞解析至 `deny_all()` 基線上（若無指示詞則回傳 `unrestricted()`）。

### `MockLayer` — 可測試的 Shell 指令碼 {#8-mocklayer-testable-shell-scripts}

使用 `MockResponse.success(pattern, stdout)` 與 `MockResponse.failure(pattern, stderr, code)` 從 `MockResponse` 值列表建構模擬上下文：

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, MockResponse,
    sh_check, sh_check_in, ShellError,
};

async fn test_deploy_commands() -> Result<(), ShellError> {
    let ctx = ShellContext.mock([
        MockResponse.success("git status", "On branch main\nnothing to commit\n"),
        MockResponse.success("docker ps", ""),
    ]);

    // 明確上下文派發（不產生子程序）：
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // 或安裝於作用域環境堆疊上，讓巢狀輔助函式繼承模擬環境：
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` 採用嚴格模式（`strict_no_match = true`，遇未比對指令時引發 `ShellError.SpawnFailed`）；`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` 在未命中時會放行。比對會先檢查精確指令、再檢查子字串包含，最後檢查 `"*"` 萬用字元。在單元測試中透過 `mock.dispatch(&cmd)` 直接驅動 `MockLayer` 時，`mock.recorded_calls()` 會回傳已分派指令的紀錄。

## 背景工作與串流（`jobs`、`stream`） {#background-jobs-and-streaming-jobs-stream}

### 背景工作（`core.shell.jobs`） {#background-jobs-core-shell-jobs}

在活躍的非同步任務內呼叫 `background(command)` 或 `background_with_grace(command, grace)` 以取得 `JobHandle`（`command()`、`is_finished()`、`wait() -> JobWait`、`kill() -> JobWait`）。`wait()` 與 `kill()` 皆會消耗該控制代碼；對 `JobWait` 進行 await 會回傳 `Result<ShellResult, ShellError>`。

| 編排器 | 簽章 | 語意 |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | 依輸入順序 await 所有控制代碼 |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | 並行執行所有指令；單一錯誤不會中止同儕 |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | 當 `max_in_flight > 0` 時限制同時執行中的指令數量 |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | 於第一個錯誤或非零結束碼時取消同儕；等待清理完成後回傳第一個錯誤 |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | 結構化 nursery 執行；非零結束碼映射為逐項 `NonZeroExit` |

### 有界行串流（`core.shell.stream`） {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` 回傳 `LineStream`（`receiver: Receiver<Result<Text, ShellError>>`、`job: JobHandle`，方法 `collect()` 與 `for_each(f)`）。`StreamConfig` 保持其欄位為私有；`StreamConfig.default()` 設定 `buffer = 256`、`on_overflow = OverflowPolicy.Block`、`read_chunk = 8192`、`max_memory = 16 MiB`；預設組態 `StreamConfig.lossy(cap)`（`DropOldest`）與 `StreamConfig.sampled(cap, interval)`（`Sample(interval)`）加上 `OverflowPolicy.DropNewest` 及 `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` 可控制背壓。`stream_lines(&command)` 將此包裝為 `max_memory = 0` 的非同步產生器。

## 互動提示、進度與訊號（`interactive`、`progress`、`signal`） {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### 互動提示（`core.shell.interactive`） {#interactive-prompts-core-shell-interactive}

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | 顯示提示並讀取一行（遇 EOF 時 `input_opt` 回傳 `Maybe.None`） |
| `input_default` | `(&Text, &Text) -> Text` | 空白輸入時回傳 `default` |
| `input_required` | `(&Text) -> Text` | 重複提示直到輸入非空值 |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | 重複提示並印出 `× <msg>` 直到驗證器回傳 `Result.Ok` |
| `password` | `(&Text) -> Text` | 讀取密碼行（平台的關閉回顯墊片目前為空操作，因此終端機回顯內建指令接線前輸入仍會顯示） |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]`（預設 `false`）或 `[Y/n]`（預設 `true`） |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | 編號選單選擇（以 1 起算顯示；`multi_select` 回傳以 0 起算的索引） |

### 進度條與旋轉指示器（`core.shell.progress`） {#progress-bars-and-spinners-core-shell-progress}

- `Progress`（`@must_consume`，實作 `Drop`）：`Progress.new(label, total)`、`.with_style(ProgressStyle)`（`Bar`、`Bar2`、`Counter`、`Percent`）、`.advance()`、`.set(current)`、`.done(message)`。透過歸位字元（carriage return）繪製經過時間與預估剩餘時間。
- `Spinner`（`@must_consume`，實作 `Drop`）：`Spinner.start(label)` 使用 `SpinnerFrames.dots()` 在目前執行器上產生非同步動畫；`.stop(message) -> SpinnerStop` 回傳一個 `Future`，該 Future 會取消任務、清除該行並印出最終訊息。

### 訊號攔截（`core.shell.signal`） {#signal-traps-core-shell-signal}

| 項目 | 簽章 | 行為 |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 安裝無環境捕捉的程序訊號處理常式 |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | 為 `Signal.Int` / `Signal.Term` 安裝處理常式 |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | 在 `Int`、`Term` 與 `Hup` 上註冊 `handler` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | 透過 `SignalGuard` 進行作用域安裝並具 RAII 還原 |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | 在 `body` 執行期間忽略 `sig`，結束後重設處置方式 |
| `SignalGuard` | `affine`、`@must_consume`；`install(sig, handler) -> Result<SignalGuard, SignalError>`、`release(self)` | 於 `release()` 或 `Drop` 時還原先前的 OS 訊號處置方式 |

將不可攔截的訊號（`Signal.Kill` 或 `Signal.Stop`）傳遞給 `trap` 或 `SignalGuard.install` 會回傳 `Result.Err(SignalError.Uncatchable(sig))`，而不會修改程序訊號處置方式。

## 精化型別化的指令碼組態（`core.shell.verify`） {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` 提供經解析的組態原子，若輸入無效則以 `ShellError.SpawnFailed` 拒絕：

| 型別 | 驗證合約 | 存取子 |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — 至少需要一個元素 | `len()`、`first()`、`into_list()` |
| `BoundedText` | `parse(value, min, max)` — 檢查 `min <= len <= max`；實作 `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — 符合 `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — 拒絕內嵌的 NUL（`\0`）位元組 | `as_text()` |
| `SemVerRef` | `parse(s)` — 語意化版本字串 | `as_text()` |
| `PortNumber` | `parse(n)` — 落於 `1..=65535` 之間的整數 | `as_int()` |
| `HostName` | `parse(s)` — RFC-1123 主機名稱，≤ 253 字元 | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 個小寫字母／數字／點／連字號字元，不含 `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — 結合 `KubeName`、`SemVerRef`、`KubeNamespace`、`.yaml`/`.yml` 路徑與 `timeout: PortNumber` | 公開欄位（`service_name`、`version`、`namespace`、`manifest_path`、`timeout`） |

## 指令碼輔助函式（`core.shell.script`） {#script}

為 `#!/usr/bin/env verum` 獨立 Shell 指令碼提供一站式公用工具：

| 函式 | 簽章 | 行為 |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | 回傳使用者提供的 CLI 引數（不含 `argv[0]`） |
| `arg` | `fn(n: Int) -> Maybe<Text>` | 回傳第 `n` 個使用者引數（從 0 起算） |
| `args_count` | `fn() -> Int` | 使用者引數數量 |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | 立即以 `code`、`0` 或 `1` 結束程式 |
| `die` | `fn(msg: &Text, code: Int) -> !` | 將 `msg` 印至 stderr 並以 `code` 結束程式 |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | 將 `// !@permission(...)` 前置中繼資料解析為 `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | 讀取 `path` 並呼叫 `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | `Result.Ok(())` 時以 `0` 結束，或於 `Result.Err` 時將 `error: ...` 印至 stderr 並以 `1` 結束 |

```verum
mount core.shell.script.{arg, die, script_main};
mount core.shell.{sh_check, ShellError};

async fn run_task() -> Result<(), ShellError> {
    let target = match arg(0) {
        Maybe.Some(t) => t,
        Maybe.None => die(&"usage: deploy.vr <environment>", 2),
    };
    let out = sh_check(&f"echo Deploying to {target}").await?;
    print(f"{out.stdout()}");
    Result.Ok(())
}

async fn main() {
    script_main(run_task().await).await;
}
```

## 狀態 {#status}

| 子模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape)（已涵蓋 `ShellFlavour` 與 `default_flavour`；`Escaper` 字元迭代方法已於語言層級完成測試） |
| `core.shell.command` | **partial** | [core-tests/shell/command](https://github.com/verum-lang/verum/tree/main/core-tests/shell/command) |
| `core.shell.context` | **partial** | [core-tests/shell/context](https://github.com/verum-lang/verum/tree/main/core-tests/shell/context) |
| `core.shell.permissions` | **partial** | [core-tests/shell/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/shell/permissions) |
| `core.shell.result` | **partial** | [core-tests/shell/result](https://github.com/verum-lang/verum/tree/main/core-tests/shell/result) |
| `core.shell.builtins` | **partial** | [core-tests/shell/builtins](https://github.com/verum-lang/verum/tree/main/core-tests/shell/builtins) |
| `core.shell.executor` | **unverified** | [core-tests/shell/executor](https://github.com/verum-lang/verum/tree/main/core-tests/shell/executor) |
| `core.shell.jobs` | **unverified** | [core-tests/shell/jobs](https://github.com/verum-lang/verum/tree/main/core-tests/shell/jobs) |
| `core.shell.pipeline` | **partial** | [core-tests/shell/pipeline](https://github.com/verum-lang/verum/tree/main/core-tests/shell/pipeline) |
| `core.shell.stream` | **unverified** | [core-tests/shell/stream](https://github.com/verum-lang/verum/tree/main/core-tests/shell/stream) |
| `core.shell.text_utils` | **partial** | [core-tests/shell/text_utils](https://github.com/verum-lang/verum/tree/main/core-tests/shell/text_utils) |
| `core.shell.verify` | **partial** | [core-tests/shell/verify](https://github.com/verum-lang/verum/tree/main/core-tests/shell/verify) |
| `core.shell.dsl.git` | **partial** | [core-tests/shell/dsl/git](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/git) |
| `core.shell.dsl.docker` | **partial** | [core-tests/shell/dsl/docker](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/docker) |
| `core.shell.dsl.kubectl` | **partial** | [core-tests/shell/dsl/kubectl](https://github.com/verum-lang/verum/tree/main/core-tests/shell/dsl/kubectl) |
| `core.shell.glob` | **partial** | [core-tests/shell/glob](https://github.com/verum-lang/verum/tree/main/core-tests/shell/glob) |
| `core.shell.progress` | **partial** | [core-tests/shell/progress](https://github.com/verum-lang/verum/tree/main/core-tests/shell/progress) |
| `core.shell.resources` | **partial** | [core-tests/shell/resources](https://github.com/verum-lang/verum/tree/main/core-tests/shell/resources) |
| `core.shell.script` | **partial** | [core-tests/shell/script](https://github.com/verum-lang/verum/tree/main/core-tests/shell/script) |
| `core.shell.signal` | **partial** | [core-tests/shell/signal](https://github.com/verum-lang/verum/tree/main/core-tests/shell/signal) |
| `core.shell.transducer` | **partial** | [core-tests/shell/transducer](https://github.com/verum-lang/verum/tree/main/core-tests/shell/transducer) |
| `core.shell.watch` | **partial** | [core-tests/shell/watch](https://github.com/verum-lang/verum/tree/main/core-tests/shell/watch) |
| `exec`、`interactive` | **unverified** | 尚無獨立的測試套件目錄 |

## 另請參閱 {#see-also}

- [實戰指南：Shell 指令碼](../cookbook/shell-scripting.md) — 實用的 `core.shell` 食譜。
- [實戰指南：建置 CLI 工具](../cookbook/cli-tool.md) — 結合使用 `core.cli` 與 `core.shell`。
- [指令碼模式](../getting-started/script-mode.md) — 獨立指令碼、shebang 與 CLI `--allow` 沙盒隔離。
- [`core.cli`](./cli.md) — 宣告式 CLI 引數剖析與驗證。
- [`core.script`](./script.md) — 在 Verum 宿主程式中內嵌 Verum 指令碼。
- [`core.io`](./io.md) — 底層檔案與程序原語。
- [`core.context`](./context.md) — `ShellContext` 的依賴注入底層。
