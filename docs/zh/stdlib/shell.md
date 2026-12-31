---
sidebar_position: 26
title: "core.shell — 类型化 Shell 脚本编程"
description: "Verum 的类型化 Shell 脚本框架 —— sh#\"...\" ShellCommand 字面量、支持重试/超时/取消的 Executor、Pipeline 与 Transducer 组合、GitCmd/DockerCmd/KubectlCmd DSL、CBGR 管理的 FD 与锁、纯内置工具、文本工具、交互提示、进度条、信号与脚本辅助函数。"
status: partial
status_detail: "core.shell.escape（complete）及 core-tests/shell 中的 partial 测试套件（command、context、permissions、result、signal、builtins、glob、pipeline、progress、resources、script、text_utils、transducer、verify、watch、dsl.git、dsl.docker 与 dsl.kubectl）均已通过解释器一致性测试。executor、jobs、stream 及剩余运行时/交互式子模块仍保持未验证状态；作用域化的 ShellContext 依赖注入分发已接入 core.shell.exec、ShellCommand 与 Executor。"
slug: "/zh/docs/stdlib/shell"
locale: "zh"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — 类型化 Shell 脚本编程 {#core-shell-typed-shell-scripting}

**层级：** Ring 5（`domain`） · **挂载：** `mount core.shell.*;`

`core.shell` 是 Verum 的 Shell 脚本框架。它将 Shell 的工程人体工学（`sh#"..."` 标记字面量、管道、通配符匹配、文件监听、交互提示、信号处理以及进程内文件/文本内置命令）与系统级语言的保证结合在一起：自动转义的命令插值、强类型的 `ShellResult` / `ShellError` 值、受 CBGR 管理的仿射操作系统资源（`ShellFd`、`TempFile`、`FileLock`）、能力策略（`PermissionSet`），以及面向 `git`、`docker` 和 `kubectl` 的类型化命令 DSL。

在编写用于编排进程和文件的自动化、构建、部署及运维脚本时，请选用 `core.shell`。在设计复杂的标志/子命令命令行参数接口时，请选用 [`core.cli`](/zh/docs/stdlib/cli)；在 Verum 宿主应用内嵌运行时脚本解释器时，请选用 [`core.script`](/zh/docs/stdlib/script)。

### 选择 Shell 接口 {#choosing-a-shell-interface}

| 接口 | 示例 | 最适用场景 |
|---|---|---|
| **`sh#"..."` 标记字面量** | `sh#"rg ${pat} src".run_check().await?` | 自动防 Shell 注入转义的简洁命令 |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | 带显式取消与退出状态检查的直接进程执行 |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | 需要重试、退避与超时的不稳定网络/CI 步骤 |
| **`Pipeline` + 变换器（transducers）** | `pipeline(...).pipe(...).run()` | 多阶段命令与进程内行变换的交替流水线 |
| **类型化 DSL（`git`、`docker`、`kubectl`）** | `core.shell.dsl.*` | 使用精化输入（`GitUrl`、`DockerImage`、`KubeName`）提前拒绝畸形参数 |
| **纯内置工具** | `core.shell.builtins`（`cp`、`mkdir_p`、`cat`、`which`） | 无需派生外部二进制文件的跨平台文件/路径步骤 |

## 快速开始 {#quick-start}

### 纯命令转义与文本工具（无需派生进程即可运行） {#pure-shell-helpers}

完全在进程内构造安全加引号的命令并过滤/去重文本行，零外部进程派生：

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

### 运行外部命令与通配符匹配（`async`） {#async-shell-commands}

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

## 模块布局 {#module-layout}

`mount core.shell.*;` 重导出所有子模块的主要 API 接口：

| 子模块 | 主要导出项 |
| --- | --- |
| `core.shell.command` | `ShellCommand`（`sh#"..."` 字面量的值类型） |
| `core.shell.exec` | `sh`、`sh_check`、`sh_with_cancel`, `run`、`run_with_cancel`、`sh_in`、`sh_check_in`、`sh_with_cancel_in`、`run_in`、`run_with_cancel_in` |
| `core.shell.executor` | `Executor`、`ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`、`ShellError`（由 `core.shell.*` 重导出）；`ExitStatus` 与 `ShellLinesIter` 需直接从 `core.shell.result` 挂载 |
| `core.shell.escape` | `ShellFlavour`、`ShellEscape`、`ShellRaw`、`Escaper`、`default_flavour`、`shell_join`、`shell_join_for`、`validate_sh` |
| `core.shell.context` | `ShellContext`、`ShellContextGuard`、`MockLayer`、`MockResponse`、`current_shell_context`、`push_shell_context`、`pop_shell_context`、`set_shell_context`、`reset_shell_context`、`with_shell_context`、`cd`、`set_env`、`cwd` |
| `core.shell.permissions` | `PermissionSet`、`PermissionKind`、`parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`、`PipelineStage`、`pipeline` |
| `core.shell.transducer` | `mapping`、`filtering`、`taking`、`dropping`、`taking_while`、`dropping_while`、`dedup_consecutive`、`flat_mapping`、`tap`、`compose`、`compose3`、`identity`、`list_appender`、`counter`、`drain`、`transduce_list`、`transduce_into`、`transduce_stateful`（以及来自 `core.base.iterator` 的 `Reducer`、`ReduceResult`、`Transducer`、`StatefulTransducer`） |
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

## 命令执行（`core.shell.exec`、`core.shell.command`、`core.shell.executor`） {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### 核心执行函数 {#core-executor-functions}

标准分发函数从作用域上下文栈（`current_shell_context()`）解析活动的 `ShellContext`；对应的 `*_in` 版本则接收显式的 `&ShellContext`，不会修改环境状态：

| 函数 | 返回类型 | 行为 |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | 通过 `<shell> -c` 运行命令文本；捕获标准输出、标准错误输出及退出状态。分发错误会生成退出码为 `255` 的合成结果。 |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | 通过 `<shell> -c` 运行命令文本；将分发错误暴露为 `Result.Err`。正常退出的子进程保留其退出状态（调用 `.ok()?` 可将非零退出转为错误）。 |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | 直接执行程序，传递 `args: List<Text>`，不经过 Shell 解释器。 |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | 可取消的 Shell 执行；发送 `SIGTERM`，并在 `grace: Duration` 宽限期（`Duration.zero()` 表示使用 5 s 默认值）后发送 `SIGKILL`。 |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | 可取消的直接执行，具有相同的宽限期终止语义。 |

### `ShellResult` 与 `ShellError`（`core.shell.result`） {#shellresult-and-shellerror-core-shell-result}

`ShellResult` 保留原始 stdout 和 stderr 字节（UTF-8 解码需显式触发）：`.stdout()`、`.text()`（去除首尾空白）、`.lines()`、`.stderr()`、`.bytes()`、`.code()`、`.success()`、`.is_empty()`、`.elapsed()`、`.command_text()`、`.ok()`（将非零退出转换为 `ShellError.NonZeroExit`），以及通过 `ShellLinesIter`（其自身同时实现了 `Iterator` 和 `IntoIterator`）针对 stdout 行的 `IntoIterator`。

每个 `ShellError` 变体都暴露公开的 `command: Text` 字段（也可通过 `.command(&self) -> &Text` 读取），并实现了 `Display`、`Debug`、`Clone`、`PartialEq`、`Eq` 和 `Send`（`NonZeroExit` 比较 `command`、`status.code()` 与 `stderr`）：

| `ShellError` 变体 | 额外公开字段 |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`、`stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`、`cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` 与 `sh#"..."` 标记字面量（`core.shell.command`） {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` 构造一个具有值语义的 `ShellCommand`，并不会立即执行。每个 `${expr}` 插值都会通过 `ShellEscape` 自动转义，使插值数据成为单个安全的 Shell 标记；原始非引号拼接必须在 `unsafe` 块中使用 `$unsafe{expr}`。

| `ShellCommand` 方法 | 签名 | 行为 |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | 包装已转义的命令文本 |
| `as_text` | `fn(&self) -> &Text` | 借用捕获的命令文本用于诊断 |
| `run` | `async fn(&self) -> ShellResult` | 在活动的 `ShellContext` 下通过 `sh` 执行 |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | 在显式 `ShellContext` 下通过 `sh_in` 执行 |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | 在活动的 `ShellContext` 下通过 `sh_check` 执行 |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | 在显式 `ShellContext` 下通过 `sh_check_in` 执行 |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | 通过 `sh_with_cancel` 执行 |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | 在 `after` 后以 5 s 宽限期取消 |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | 产出 stdout 行的异步生成器 |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | 感知背压的 `LineStream` |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | 在单次 Shell 调用中拼接为 `self \| other` |
| `merge_stderr` | `fn(self) -> ShellCommand` | 追加 `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | 追加 `> path`（调用方需负责转义 `path`） |

### `Executor` 与重试（`core.shell.executor`） {#executor-and-retries-core-shell-executor}

`Executor` 是一个不可变构建器（`new`、`with_timeout`、`with_retry`、`with_cancel`、`with_context`、`with_grace`、`sh`、`run`、`run_idempotent`）。调用 `with_context(ctx: ShellContext)` 会绑定一个显式的 `ShellContext` 覆盖值，使 `Executor.sh` 和 `Executor.run` 通过 `sh_with_cancel_in` / `run_with_cancel_in` 分发，而不读取或修改环境栈；省略时，`Executor` 会读取活动的 `ShellContext` 栈。未设置重试策略时，`Executor.sh` 和 `Executor.run` 返回已完成子进程的状态（包括非零退出）。配置 `with_retry(policy)` 后，非零退出会转换为 `ShellError.NonZeroExit`，并在仍有剩余次数（`max_attempts` 包含初始尝试）时交给 `policy.retry_on` 判断。

`ShellRetryPolicy` 构造函数：`simple(max)`（1 s–30 s 全抖动指数退避，重试除 `PermissionDenied` 之外的所有错误）、`on_exit_codes(max, codes)`（500 ms–15 s 抖动），以及 `custom(max, backoff, retry_on)`。

`with_timeout(duration)` 在所有重试与退避延迟之间强制执行单一总截止时间；`with_cancel(token)` 将外部取消与该截止时间组合。任一触发均会中断重试休眠并以 `ShellError.Cancelled` 终止活动子进程。

## Shell 转义（`core.shell.escape`） {#shell-escaping-core-shell-escape}

`core.shell.escape` 在四种 Shell 方言中防止命令注入：

| 类型 / 函数 | 接口 | 职责 |
| --- | --- | --- |
| `ShellFlavour` | `Posix`、`Fish`、`Cmd`、`PowerShell`（`Clone`、`PartialEq`、`Eq`、`Debug`）；`default_flavour()`（Linux/macOS 为 `Posix`，Windows 为 `Cmd`） | 选择目标 Shell 的引号规则 |
| `ShellEscape` | 包含 `fn shell_quote(&self, flavour: ShellFlavour) -> Text` 的协议。内置实现：`Text`、`Int`、`Bool`、`&T`、`List<T>`（空格连接）、`Maybe<T>`（`None` 时为 `""`）、`ShellRaw`。 | `sh#"..."` 中 `${expr}` 所需的约束 |
| `ShellRaw` | `ShellRaw.new(s: Text)`（`@unsafe_required`） | 支撑 `$unsafe{...}` 的原样非引号显式选择 |
| `Escaper` | `quote_for(&s, flavour)`、`posix(&s)`、`posix_safe_unquoted(&s)`、`single_quote(&s)`、`fish(&s)`、`powershell(&s)`、`cmd_exe(&s)` | 按方言进行单遍纯函数引号转义 |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | 用空格连接转义后的标记 |
| `validate_sh` | `fn(s: &Text) -> Bool` | 检查单/双引号是否成对以及末尾反斜杠 |

## 类型化管道与变换器（`core.shell.pipeline`、`core.shell.transducer`） {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` 返回 `Pipeline<Text, Text>`（`len(&self) -> Int` 报告阶段数），严格按声明顺序执行交错的 `Command` 阶段与行处理阶段（`with_map`、`with_filter`、`with_take`、`with_drop`、`with_transducer`）。相邻的 `Command` 阶段通过 Shell 管道连接；行处理阶段在其声明位置运行，并通过非阻塞背压处理、提前退出（断管）处理及取消支持，将变换后的输出流式传入后续命令的 stdin。纯命令管道直接执行，并原样保留退出状态、stderr 与原始字节。

使用 `run()`、`run_in(&ctx)`、`run_with_cancel(&token, grace)` 或 `run_with_cancel_in(&ctx, &token, grace)` 执行管道——在所有阶段中保留当前活跃或显式传入的 `ShellContext` 权限与环境边界。

`core.shell.transducer` 基于 `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}` 提供面向 Shell 的工厂函数：

| 类别 | 导出项 |
| --- | --- |
| 无状态算子 | `mapping(f)`、`filtering(pred)`、`flat_mapping(f)`、`tap(f)`、`identity()` |
| 有状态算子 | `taking(n)`、`dropping(n)`、`taking_while(pred)`、`dropping_while(pred)`、`dedup_consecutive()` |
| 组合 | `compose(t1, t2)`、`compose3(t1, t2, t3)` |
| 归约汇（Sink） | `list_appender()`、`counter(acc, item)`、`drain(acc, item)` |
| 驱动函数 | `transduce_list(xs, t)`、`transduce_into(xs, t, initial, sink)`、`transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` 按顺序消费 `xs`，一旦某阶段或 sink 返回 `ReduceResult.Reduced(acc)` 便立即提前终止。对于有状态折叠，可将 `StatefulTransducer.new(initial_state, operation)` 与 `let (mut state, operation) = stage.into_parts();` 配合，然后将 `operation` 和 `&mut state` 传给 `transduce_stateful`。

## 类型化命令 DSL（`git`、`docker`、`kubectl`） {#typed-command-dsls-git-docker-kubectl}

三个 DSL 均将命令建模为代数和类型，并带有经过校验的精化原子类型（`parse(Text) -> Result<T, ShellError>`）、带引号渲染器 `.render() -> Text` / `.render_for(ShellFlavour) -> Text`，以及通过 `sh_check` 渲染并分发命令的一等异步执行器（`git`、`docker`、`kubectl`）。

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **校验原子与枚举：** `GitUrl.parse`、`GitRefspec.parse`、`GitBranch.parse`、`ForceMode`（`Force`、`ForceWithLease`）、`GitLogFormat`（`Oneline`、`Short`、`Medium`、`Full`、`Custom(Text)`）。
- **`GitCmd` 变体：** `Clone`、`Commit`、`Log`、`Push`、`Pull`、`Checkout`、`Status`、`Add`、`Diff`。
- **执行器：** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`。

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

- **校验原子与辅助函数：** `DockerImage.parse`、`DockerTag.parse`、`PortMapping.tcp(host, container)` / `udp(...)`、`VolumeMount.rw(host, container)` / `ro(...)`。
- **`DockerCmd` 变体：** `Build`、`Run`、`Push`、`Pull`、`Stop`、`Logs`。
- **执行器：** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`。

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

`KubectlCmd<R: KubeResource>` 通过实现 `KubeResource` 的标记类型对命令进行参数化：

| 标记类型 | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **校验原子与枚举：** `KubeName.parse`（DNS-1123 标签，≤ 63 字符）、`KubeNamespace.parse`、`KubeOutput`（`Wide`、`Json`、`Yaml`、`Name`、`Custom(Text)`）。
- **`KubectlCmd<R>` 变体：** `Apply`、`Get`、`Describe`、`Delete`、`Logs`、`Exec`、`RolloutStatus`、`PortForward`。在 `supports_logs()` / `supports_exec()` 为 `false` 的资源标记上对 `Logs` 或 `Exec` 调用 `render` 会触发 panic。
- **执行器：** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`。

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## 纯内置工具与文件系统工具（`builtins`、`glob`、`watch`） {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### 内置文件与 PATH 操作（`core.shell.builtins`） {#built-in-file-and-path-operations-core-shell-builtins}

基于 `core.io.fs` 与 `core.base.env` 的纯 Verum 实现，避免派生子进程，并统一返回 `Result<..., ShellError>`：

| 分组 | 函数 |
| --- | --- |
| 复制 / 移动 / 删除 | `cp(from, to) -> Result<Int, ShellError>`、`mv(from, to)`（跨卷时回退到复制+删除）、`rm(path)`、`rm_rf(path)`（路径已不存在时也成功） |
| 目录 | `mkdir(path)`、`mkdir_p(path)` |
| 读写 | `cat(path) -> Result<Text, ShellError>`、`cat_bytes(path) -> Result<List<Byte>, ShellError>`、`write(path, &[Byte])`、`write_str(path, &Text)`、`append(path, &[Byte])` |
| 查询与 PATH | `path_exists(path)`、`is_file(path)`、`is_dir(path)`、`which(&program) -> Maybe<PathBuf>`（在 Windows 上会检查 `.exe`/`.cmd`/`.bat`）、`command_exists(&program)` |
| 临时文件辅助 | `temp_dir() -> PathBuf`、`temp_file() -> Result<TempFile, ShellError>` |

### 文件系统通配符匹配（`core.shell.glob`） {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` 返回给定基准目录下按字典序排列的 `PathBuf` 列表。`glob`、`glob_files`、`glob_dirs` 和 `glob_with_hidden` 从当前进程工作目录出发。`*` 匹配单个路径组件内字符，`**` 跨分隔符匹配，`?` 匹配单个非分隔符字节，`[abc]`/`[!abc]` 匹配字符类。遍历会进入真实目录并跳过符号链接下降；无效模式会返回 `ShellError.SpawnFailed`。

### 监听路径变化（`core.shell.watch`） {#watching-paths-core-shell-watch}

`watch(pattern)` 每 200 ms 轮询一次当前目录；`watch_with(pattern, interval, filter)` 可配置轮询间隔与 `WatchFilter`（`default()` 跳过初始匹配并设置 100 ms 防抖；支持 `with_initial`、`with_debounce`、`with_pattern`）。`WatchEvent` 包含四个变体：`Created { path }`、`Modified { path, prev_mtime, new_mtime }`、`Deleted { path }`、`Renamed { path }`（均提供 `.path()`）。

请在活跃的 `AsyncRuntime` 中启动监听器，通过 `handle.receiver.recv_fut().await` 或 `handle.for_each(f).await` 读取事件，并通过 `handle.job.kill().await` 停止监听。在 macOS 上，`watch_native(pattern)` 使用 `kqueue`（订阅初始匹配的路径；`Modified` 携带 `Maybe.None` 时间戳）。在 Linux 上，原生 inotify 编译目前会失败；在 Windows 上，`watch_native` 会回退到轮询模式。

## 纯文本工具（`core.shell.text_utils`） {#pure-text-utilities-core-shell-textutils}

在进程内替代派生 `grep`、`sed`、`awk`、`sort`、`uniq` 和 `wc` 的纯 Verum 实现：

| 函数 / 类型 | 签名 | 行为 |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | 精确子串、不区分大小写或反向行过滤 |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | 正则行过滤 / 提取每条匹配行的首个匹配 |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | 字面量或正则替换（支持 `$1`、`$2` 反向引用） |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | 逐行字面量替换 |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | 按空白或显式分隔符提取从 0 开始的第 `n` 个字段（缺失时返回 `""`） |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | 字典序排序与相邻去重 |
| `wc` / `Counts` | `(&Text) -> Counts`（`public lines`、`public words`、`public bytes`；实现了 `Clone`、`PartialEq`、`Eq`、`Debug`） | 行数、单词数与字节数统计 |
| `column_format` | `(&List<List<Text>>) -> Text` | 自动计算列宽并填充空格的表格格式化器 |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | 兼容管道的变换器包装器 |

## CBGR 管理的资源（`core.shell.resources`） {#cbgr-managed-resources-core-shell-resources}

`ShellFd`、`TempFile` 和 `FileLock` 均为 `affine` 类型，在丢弃（drop）时会自动释放操作系统句柄；`SharedFd` 提供跨异步任务的引用计数共享。

| 类型 | 核心 API | 丢弃（Drop）行为 |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`、`unsafe from_raw(Int)`、`as_raw()`、`close()`、`is_closed()` | 关闭底层 `File` 描述符 |
| `TempFile` | `new()`、`new_in(&PathBuf)`、`path()`、`file()`、`persist() -> PathBuf` | 关闭句柄并删除文件（除非已调用 `persist`） |
| `FileLock` | `lock_exclusive(&Path)`、`lock_shared(&Path)`、`try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`、`release()`；`LockKind`（`Shared`、`Exclusive`） | 释放劝告性全文件锁并关闭文件 |
| `SharedFd` | `new(ShellFd)`、固有方法 `clone(&self) -> SharedFd`（非 `Clone` 协议）、`as_raw()`、`is_unique()` | 最后一个克隆丢弃时关闭描述符 |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // 此处自动释放劝告锁
```

## 上下文、权限与 `MockLayer`（`context`、`permissions`） {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`、作用域 DI 栈与自由辅助函数（`core.shell.context`） {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` 封装了工作目录、增量环境变量覆盖、Shell 方言、Shell 可执行文件、`PermissionSet`、可选的 `MockLayer`、`verbose` 与 `dry_run`：

- **构造函数：** `ShellContext.default()`、`ShellContext.for_tests()`（严格的空 mock + `PermissionSet.deny_all()`）、`ShellContext.at(path)`、`ShellContext.mock(responses)`、`ShellContext.lenient_mock(responses)`。
- **链式构建器：** `with_cwd`、`with_env`、`with_flavour`、`with_shell`、`with_permissions`、`with_verbose`、`with_dry_run`。
- **解析辅助函数：** `effective_cwd() -> Maybe<Text>`、`configure_command(&mut Command)`、`resolve_shell() -> Text`、`shell_command_flag() -> Text`。
- **自由辅助函数：** `cwd() -> Maybe<Text>`、`cd(path: &Text) -> ShellContext`、`set_env(key: &Text, value: &Text) -> ShellContext` — 各自通过 `current_shell_context()` 读取活动的 `ShellContext`，并派生更新后的副本，而不会修改进程全局状态。

`core.shell.context` 维护一个线程安全的、受 `Mutex` 保护的作用域化 `ShellContext` 栈，供 `sh`、`sh_check`、`run`、`sh_with_cancel`、`run_with_cancel`、`ShellCommand.{run, run_check}`、`Executor`（未设置 `.with_context(...)` 时）以及 `cwd` / `cd` / `set_env` 读取：

| 函数 / 类型 | 签名 | 行为 |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | 返回栈顶 `ShellContext` 的快照克隆；当栈为空时回退为 `ShellContext.default()` |
| `push_shell_context` | `fn(ctx: ShellContext)` | 将 `ctx` 压入作为当前活动的 `ShellContext` |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | 弹出并返回最近压入的 `ShellContext`（如有） |
| `set_shell_context` | `fn(ctx: ShellContext)` | 替换栈顶活动的 `ShellContext`（若栈为空则压入） |
| `reset_shell_context` | `fn()` | 清除所有已安装的帧，恢复为 `ShellContext.default()` |
| `ShellContextGuard` | `affine`；`enter(ctx) -> ShellContextGuard`, `release(mut self)` | RAII 守卫，进入时压入 `ctx`，在 `Drop` 时自动弹出（或通过 `release()` 提前释放） |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | 在 `ShellContextGuard.enter(ctx)` 内运行 `body`，并在返回或展开时恢复先前的上下文 |

对于需要按任务隔离、且不想触动进程级环境栈的并发异步任务，请使用 `sh_in`、`sh_check_in`、`run_in`、`sh_with_cancel_in`、`run_with_cancel_in`、`ShellCommand.{run_in, run_check_in}` 或 `Executor.new().with_context(ctx)` 显式传递 `&ctx`。

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // 在活动的 ShellContext 栈上安装作用域 RAII 守卫：
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // 此处恢复先前的 ShellContext

    // 显式按调用上下文（任务隔离，不修改环境栈）：
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // 同步作用域辅助函数：
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Shell 权限（`core.shell.permissions`） {#shell-permissions-core-shell-permissions}

`PermissionSet` 携带相互独立的可选白名单（`run`、`fs_read`、`fs_write`、`net`、`env`）以及和类型 `PermissionKind`（`Run`、`FsRead`、`FsWrite`、`Net`、`Env`）。建议从 `PermissionSet.deny_all()` 出发，通过 `with_run`、`with_fs_read`、`with_fs_write`、`with_net` 和 `with_env` 授予能力，或使用 `PermissionSet.unrestricted()`。

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` 匹配精确的程序路径或其基名（basename）。
- `check_fs_read` / `check_fs_write` 将经过词法规范化的绝对路径与字面目录（涵盖子路径）或通配模式进行比较。
- `check_net(host, port)` 匹配精确主机名、通配域名（`*.example.invalid:443`）以及 IPv4/IPv6 CIDR（`[::1]:22`）；端口 `0` 表示仅检查主机。
- `check_env` 匹配完整环境变量名称。
- `parse_frontmatter(source)` 将 `// !@permission(...)` 指令解析到 `deny_all()` 基线之上（若不存在指令则返回 `unrestricted()`）。

### `MockLayer` — 可测试的 Shell 脚本 {#8-mocklayer-testable-shell-scripts}

使用 `MockResponse.success(pattern, stdout)` 和 `MockResponse.failure(pattern, stderr, code)` 从 `MockResponse` 列表构造 mock 上下文：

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

    // 显式上下文分发（不会派生子进程）：
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // 或安装到作用域环境栈上，使嵌套辅助函数继承该 mock：
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` 为严格模式（`strict_no_match = true`，未匹配命令时返回 `ShellError.SpawnFailed`）；`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` 在未命中时透传放行。匹配依次检查精确命令匹配、子串包含，以及 `"*"` 通配符。当在单元测试中直接通过 `mock.dispatch(&cmd)` 驱动 `MockLayer` 时，`mock.recorded_calls()` 会返回已分发命令的记录。

## 后台作业与流式读取（`jobs`、`stream`） {#background-jobs-and-streaming-jobs-stream}

### 后台作业（`core.shell.jobs`） {#background-jobs-core-shell-jobs}

在活跃的异步任务内调用 `background(command)` 或 `background_with_grace(command, grace)` 可获得 `JobHandle`（`command()`、`is_finished()`、`wait() -> JobWait`、`kill() -> JobWait`）。`wait()` 和 `kill()` 均会消耗该句柄；等待 `JobWait` 返回 `Result<ShellResult, ShellError>`。

| 编排器 | 签名 | 语义 |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | 按输入顺序等待所有句柄完成 |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | 并发运行全部命令；单个错误不会中止兄弟任务 |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | 当 `max_in_flight > 0` 时限制最大并发命令数 |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | 遇到首个错误或非零退出时取消其余任务；等待清理完成后返回首个错误 |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | 结构化 nursery 执行；非零退出映射为逐项 `NonZeroExit` |

### 有界行流式读取（`core.shell.stream`） {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` 返回 `LineStream`（`receiver: Receiver<Result<Text, ShellError>>`、`job: JobHandle`，方法 `collect()` 与 `for_each(f)`）。`StreamConfig` 将其字段保持为私有；`StreamConfig.default()` 设置 `buffer = 256`、`on_overflow = OverflowPolicy.Block`、`read_chunk = 8192`、`max_memory = 16 MiB`；预设 `StreamConfig.lossy(cap)`（`DropOldest`）和 `StreamConfig.sampled(cap, interval)`（`Sample(interval)`）以及 `OverflowPolicy.DropNewest` 与 `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` 用于控制背压。`stream_lines(&command)` 将其包装为 `max_memory = 0` 的异步生成器。

## 交互提示、进度指示与信号（`interactive`、`progress`、`signal`） {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### 交互提示（`core.shell.interactive`） {#interactive-prompts-core-shell-interactive}

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | 打印提示并读取一行（`input_opt` 在 EOF 时返回 `Maybe.None`） |
| `input_default` | `(&Text, &Text) -> Text` | 空输入时返回 `default` |
| `input_required` | `(&Text) -> Text` | 重复提示直至输入非空 |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | 重复提示并打印 `× <msg>` 直至校验器返回 `Result.Ok` |
| `password` | `(&Text) -> Text` | 读取密码行（由于平台禁用回显的垫片目前为空操作，在终端回显内建函数接入前输入仍会回显） |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]`（默认 `false`）或 `[Y/n]`（默认 `true`） |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | 带编号菜单选择（显示从 1 开始；`multi_select` 返回从 0 开始的索引） |

### 进度条与旋转指示器（`core.shell.progress`） {#progress-bars-and-spinners-core-shell-progress}

- `Progress`（`@must_consume`，实现 `Drop`）：`Progress.new(label, total)`、`.with_style(ProgressStyle)`（`Bar`、`Bar2`、`Counter`、`Percent`）、`.advance()`、`.set(current)`、`.done(message)`。通过回车符刷新已用时间与预计剩余时间（ETA）。
- `Spinner`（`@must_consume`，实现 `Drop`）：`Spinner.start(label)` 使用 `SpinnerFrames.dots()` 在当前运行时上派生异步动画；`.stop(message) -> SpinnerStop` 返回一个 `Future`，取消任务、清除行并打印最终消息。

### 信号捕获（`core.shell.signal`） {#signal-traps-core-shell-signal}

| 条目 | 签名 | 行为 |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 安装无环境捕获的进程信号处理器 |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | 为 `Signal.Int` / `Signal.Term` 安装处理器 |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | 在 `Int`、`Term` 和 `Hup` 上注册 `handler` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | 作用域内安装并在退出时通过 `SignalGuard` 自动恢复（RAII） |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | 在 `body` 执行期间忽略 `sig`，之后重置处理方式 |
| `SignalGuard` | `affine`、`@must_consume`；`install(sig, handler) -> Result<SignalGuard, SignalError>`、`release(self)` | 在 `release()` 或 `Drop` 时恢复先前的操作系统信号处理方式 |

向 `trap` 或 `SignalGuard.install` 传入不可捕获的信号（`Signal.Kill` 或 `Signal.Stop`）会返回 `Result.Err(SignalError.Uncatchable(sig))`，而不会修改进程信号处理方式。

## 精化类型化的脚本配置（`core.shell.verify`） {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` 提供经过解析的配置原子类型，无效输入会以 `ShellError.SpawnFailed` 拒绝：

| 类型 | 校验契约 | 访问器 |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` —— 至少包含一个元素 | `len()`、`first()`、`into_list()` |
| `BoundedText` | `parse(value, min, max)` —— 检查 `min <= len <= max`；实现 `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` —— 匹配 `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` —— 拒绝嵌入的 NUL（`\0`）字节 | `as_text()` |
| `SemVerRef` | `parse(s)` —— 语义化版本字符串 | `as_text()` |
| `PortNumber` | `parse(n)` —— 范围在 `1..=65535` 的整数 | `as_int()` |
| `HostName` | `parse(s)` —— RFC-1123 主机名，≤ 253 字符 | `as_text()` |
| `S3Bucket` | `parse(s)` —— 3–63 个小写字母/数字/点/连字符，不含 `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` —— 组合 `KubeName`、`SemVerRef`、`KubeNamespace`、`.yaml`/`.yml` 路径与 `timeout: PortNumber` | 公开字段（`service_name`、`version`、`namespace`、`manifest_path`、`timeout`） |

## 脚本辅助函数（`core.shell.script`） {#script}

面向 `#!/usr/bin/env verum` 独立 Shell 脚本的一站式工具：

| 函数 | 签名 | 行为 |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | 返回用户传入的 CLI 参数（不含 `argv[0]`） |
| `arg` | `fn(n: Int) -> Maybe<Text>` | 返回第 `n` 个用户参数（从 0 开始索引） |
| `args_count` | `fn() -> Int` | 用户参数数量 |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | 立即以 `code`、`0` 或 `1` 退出 |
| `die` | `fn(msg: &Text, code: Int) -> !` | 将 `msg` 打印到 stderr 并以 `code` 退出 |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | 将 `// !@permission(...)` 前置指令解析为 `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | 读取 `path` 并调用 `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | `Result.Ok(())` 时以 `0` 退出；`Result.Err` 时将 `error: ...` 打印到 stderr 并以 `1` 退出 |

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

## 状态 {#status}

| 子模块 | 状态 | 一致性套件 |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape)（已覆盖 `ShellFlavour` 与 `default_flavour`；`Escaper` 字符迭代方法在语言层面进行测试） |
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
| `exec`、`interactive` | **unverified** | 尚无独立测试套件目录 |

## 另请参阅 {#see-also}

- [实战指南：Shell 脚本编程](/zh/docs/cookbook/shell-scripting) — 实用的 `core.shell` 配方。
- [实战指南：构建 CLI 工具](/zh/docs/cookbook/cli-tool) — 结合使用 `core.cli` 与 `core.shell`。
- [脚本模式](/zh/docs/getting-started/script-mode) — 独立脚本、shebang 与 CLI `--allow` 沙箱隔离。
- [`core.cli`](/zh/docs/stdlib/cli) — 声明式 CLI 参数解析与校验。
- [`core.script`](/zh/docs/stdlib/script) — 在 Verum 宿主程序中嵌入 Verum 脚本。
- [`core.io`](/zh/docs/stdlib/io) — 底层文件与进程原语。
- [`core.context`](/zh/docs/stdlib/context) — `ShellContext` 的依赖注入基底。
