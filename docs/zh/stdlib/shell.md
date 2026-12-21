---
sidebar_position: 26
title: "core.shell — 类型化 Shell 脚本编程"
description: "Verum 的 Shell 脚本框架 —— sh#\"...\" 标记字面量、类型化 Pipeline / Transducer、GitCmd / DockerCmd DSL、CBGR 管理的文件描述符与基于权限类型的 Shell 上下文。"
status: regression-only
slug: "/zh/docs/stdlib/shell"
locale: "zh"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — 类型化 Shell 脚本编程 {#core-shell-typed-shell-scripting}

`core.shell` 是 Verum 的 Shell 脚本框架。它在实用层面上等价于 `bash` / `zsh` / `fish`，同时融入了 Verum 为系统级任务带来的强类型约束：每条命令都返回类型化的 `ShellResult`，每个文件描述符都是受 CBGR（基于能力与代际的引用）管理的资源，每项权限都是类型化的能力（capability），每条外部命令都支持通过 `MockLayer` 进行测试。

该框架面向 Shell 级别的脚本（替代 `bash` 的日常任务），同时毫不妥协地保留 Verum 作为系统语言所特有的验证保证。只需 20 行的 `core.shell` 脚本，即可在拥有常规 Shell 工程人体工学的同时，获得精化类型、能力纪律以及按需启用的形式化验证能力。

## 1. 单一导入表面 {#1-single-import-surface}

```verum
mount core.shell.*;
```

仅需这一行导入语句，调用方即可访问以下全部能力：

- `sh#"..."` —— 标记字面量 Shell 调度（解析器层面）
- `sh()` / `sh_check()` / `run()` —— 函数级执行器
- `Executor` —— 支持超时、重试与取消感知的命令运行器
- `background()` / `parallel()` / `fanout()` / `fail_fast()` —— 并发控制
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` —— 流式读取
- `Pipeline<A,B>` —— 用于流畅管道组合的类型化构建器
- `Transducer<A,B>` —— 可组合的流操作符
- `GitCmd` / `DockerCmd` —— 类型化命令 DSL
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` —— 内建命令
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` —— 受 CBGR 管理的资源
- `ShellContext` / `PermissionSet` / `MockLayer` —— 依赖注入（DI）原语
- `Escaper` / `ShellEscape` / `ShellRaw` —— 转义协议
- `ShellResult` / `ShellError` —— 返回与错误类型

## 2. 三个执行器函数 {#2-the-three-executor-functions}

| 函数 | 返回值 | 行为 |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | 运行 Shell 文本并捕获 stdout、stderr 与退出状态码。调度错误会生成退出码为 255 的结果。 |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | 运行 Shell 文本并将调度错误返回给调用方。已完成的子进程保留其退出状态码。 |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | 将 `List<Text>` 参数列表直接传递给程序并捕获其输出。 |

使用 `result.code()`、`result.stdout()` 和 `result.stderr()` 检查已完成的进程。调用 `result.ok()` 可将非成功退出转换为包含命令、状态与 stderr 的 `ShellError.NonZeroExit`。

### 重试命令 {#retrying-a-command}

`Executor.new().sh(&command).await` 与 `Executor.new().run(&program, args).await` 会返回已完成子进程的状态，包括非零退出。配置 `with_retry(policy)` 可将该退出视为 `ShellError.NonZeroExit`。只要仍有剩余重试次数，断言函数就会收到该错误。首次调度计入尝试次数上限。后续成功的尝试会返回其自身输出。被拒绝或耗尽重试次数的调用将返回最后一次错误。

`with_timeout(duration)` 为所有尝试与退避延迟施加统一的总截止时间。`with_cancel(token)` 允许调用方主动发起取消。两者均可中断重试等待延迟。当正在运行的命令被取消时，执行器会终止子进程并返回 `ShellError.Cancelled`。

其他模块中的调用方可以构造 `ShellError` 变体或在 `match` 中绑定其具名字段。每个变体都通过公共字段 `command: Text` 标识关联的命令。

| 变体 | 其他公共字段 |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### 文件系统通配符匹配（Globbing） {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` 返回显式基目录下已排序的 `PathBuf` 匹配结果。`glob`、`glob_files` 与 `glob_dirs` 使用进程当前工作目录并排除以点号开头的名称。`glob_with_hidden` 允许调用方包含隐藏条目。`glob_files` 仅选择常规文件，`glob_dirs` 仅选择目录。符号链接可匹配其目标的类型。遍历会进入真实目录，但会跳过经由符号链接向下递归（包括指向祖先目录的链接）。无效模式将返回 `ShellError.SpawnFailed`。

`*` 仅匹配单个路径分量内部。末尾的 `**` 可消耗全部剩余路径，包括路径分隔符。在 `**/file` 中，前缀匹配零个或多个完整目录分量。该模式匹配 `file` 和 `src/file`，并排除 `profile`。`?` 通配符匹配单个字节。

## 3. 标记字面量 Shell 调度 {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` 会构造一个 `ShellCommand` 值而不会立即执行；调用 `.run().await` 或 `.run_check().await?` 即可运行。每个 `${expr}` 插值都会通过 `Escaper` / `ShellEscape` 自动转义，确保嵌入值始终作为单个安全的 Shell 词元传递。仅当有意拼接受信任的 Shell 语法时，才在 `unsafe` 块中使用 `$unsafe{expr}`。

## 4. 类型化管道与转换器 {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` 返回 `Pipeline<Text, Text>`：其中的命令阶段通过 Shell 管道（`|`）串联，行处理阶段（`with_filter`、`with_map`、`with_take`、`with_drop`、`with_transducer`）则按声明顺序作用于捕获的标准输出。`core.base.iterator.Transducer<A, B>` 将针对 `B` 的归约器（reducer）转换为针对 `A` 的归约器。每次调用均可选择其自身的累加器类型。

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` 按输入顺序消费列表。恒等变换（identity）将每一项直接传递给接收器（sink）。返回 `ReduceResult.Reduced(acc)` 会在处理下一项之前提前停止。空列表则不调用接收器并直接返回初始累加器。

将 `counter` 作为接收器传入，即可从初始整数开始计数。

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` 会释放该项并返回 `ReduceResult.Continue(())`。同步归约器要求其输入类型具备同步清理能力。

若需带状态的折叠操作，请将操作函数与调用方的状态分别传入 `transduce_stateful(inputs, operation, &mut state, initial, sink)`。在首项到达之前，操作函数会一次性收到接收器与可变状态。返回的归约器按顺序处理各项并在遇到 `Reduced` 时停止。`StatefulTransducer.new(initial_state, operation)` 将两者配对以便存储。使用 `let (mut state, operation) = stage.into_parts();` 可按值取回两者并在折叠完成后检查状态。如果累加器持有引用，则其所指对象必须在结果使用期间保持存活。

## 5. 类型化命令 DSL — `GitCmd`、`DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` 与 `DockerCmd` 是包含记录变体的**和类型**，而非流式构建器（fluent builders）：你只需指明子命令并填充其字段。它们本身也不直接执行——`render()` 会生成带引号的命令文本，再由 `sh` 负责运行。这两种类型上都没有 `.run()` 方法，也不存在 `GitCmd.log()` / `DockerCmd.build(..)` 构造函数。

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
    build_args: [("VERSION", "1.2.3")],   // 这是一个字段，而非 `.build_arg` 链式步骤
};
let img = sh(&build.render()).await.ok()?;
```

DSL 的核心价值在于**渲染（RENDERING）**：每个字段都会经过宿主的引号转义规则（`render_for(flav)` 可选择不同的 `ShellFlavour`），因此包含空格或引号的分支名或标签绝对无法逃逸出其参数边界。
每个变体字段都对应类型化的标志或操作数，因此拼写错误的名称会在编译期直接报错。

## 6. 受 CBGR 管理的资源 {#6-cbgr-managed-resources}

`ShellFd`、`TempFile`、`FileLock` 与 `SharedFd` 拥有各自的操作系统句柄，在离开作用域析构时自动释放（`close`、`unlink`、释放建议性文件锁），无需繁琐的 `defer` 仪式。

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // 在 `lock` 的生命周期内持有排他锁
    do_critical_work();
}  // 锁在此处自动释放
```

## 7. Shell 权限 {#7-shell-permissions}

`PermissionSet` 保存针对启动程序、读写路径、访问主机以及读取环境变量的独立规则。使用 `PermissionSet.deny_all()` 构建最小权限策略，再逐项启用所需能力。每个 `with_*` 方法都会替换对应能力的允许列表。空列表则拒绝该能力的全部请求。

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

通过 `ShellContext.with_permissions` 传入策略。命令运行器会在派生子进程前检查程序权限，校验失败时返回 `ShellError.PermissionDenied`。程序规则接受精确命令路径或其基本名称（basename）。环境变量规则精确匹配完整的变量名。

使用 `with_fs_read` 与 `with_fs_write` 配置路径规则。这两项检查会在词法规范化之后比较绝对路径。字面目录覆盖其全部后代路径。诸如 `/project/out/*.log` 的通配模式会选出匹配路径。当调用方访问路径时，文件系统会解析符号链接。

使用 `with_net` 配置精确主机、通配域名以及 IPv4 或 IPv6 网段。在末尾附加端口即可限制端口规则，例如 `*.example.invalid:443` 或 `[::1]:22`。传入端口零的调用方表示仅请求主机检查。

`core.shell.permissions.parse_frontmatter` 会读取 `// !@permission(...)` 指令，从全拒绝（deny-all）策略起步并收集列出的授权。未包含任何指令的脚本默认获得 `PermissionSet.unrestricted()`。若需在 Tier 0 与 Tier 1 AOT 上由 CLI 强制执行脚本权限，请使用 `// /// script` TOML 中的 `permissions = [...]` 与 `verum run --allow` / `--deny-all`（参见[脚本模式](../getting-started/script-mode.md#frontmatter)）。

## 8. MockLayer — 可测试的 Shell 脚本 {#8-mocklayer-testable-shell-scripts}

模拟层通过一组 `MockResponse` 构建，并由静态构造函数交给 `ShellContext`——不存在可链式调用的 `.mock(pattern, output)` 构建器：

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` 与 `MockResponse.failure(pattern, stderr, code)` 是唯二的构造函数。模式匹配首先尝试精确匹配，其次尝试子串匹配；`"*"` 用作兜底通配符。`ShellContext.lenient_mock([..])` 行为相同，但关闭了 `strict_no_match`，从而让未匹配的命令回退到真实 Shell 执行，而不是报错。

:::caution{title="尚未接入上下文系统"}
`provide ShellContext = ctx;` 目前还无法触达 `sh()` / `sh_check()`。两者均在内部直接调用 `ShellContext.default()` 来解析上下文（位于 `core/shell/exec.vr`），因此通过上下文系统提供的 mock 上下文在构造后会被忽略——命令仍会真实派生子进程执行。

`vcs/specs/L2-standard/shell/mock_context_integration.vr` 在其自身注释中也说明了这一点，并且正因如此才是一条 `typecheck-pass` 规范：它锁定了已经交付的构造接口表面，但并未宣称已完成实际调度接入。

在该接线完成之前，请通过显式传递 `ShellContext` 来使用模拟层，并从 `ShellResult` 读取结果——`.stdout()`、`.text()`、`.lines()`、`.code()`、`.success()`。
:::

## 9. 后台作业 {#9-background-jobs}

在运行中的异步任务内调用 `background(command)` 或 `background_with_grace(command, grace)`。作业会接管命令文本的所有权并立即返回 `JobHandle`。使用 `command()` 查看已提交的命令，使用 `is_finished()` 检查其状态。

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

`wait()` 与 `kill()` 都会消费该句柄并返回 `JobWait` future。等待它即可获得 `Result<ShellResult, ShellError>`。正常退出会保留进程退出码（包括非零退出码）以及 stdout 和 stderr。请求取消时会立即触发取消流程。正在运行的进程拥有指定的宽限期（grace period）来主动终止，超时后运行时将强制终止并回收该进程。

`parallel(commands).await` 按输入顺序返回每条命令的执行结果。当 `limit` 为正数时，`parallel_bounded(commands, limit).await` 最多保持 `limit` 条命令同时运行。两者均保留每个已完成进程的退出状态码。

`fail_fast(commands).await` 按输入顺序返回成功结果。如果某条命令失败而较早的命令仍在运行，该组任务会取消其余同伴并等待它们清理完毕，然后返回最先观测到的错误。非零退出会产生带有原始状态与 stderr 的 `ShellError.NonZeroExit`。

`fanout(commands, NurseryErrorBehavior.WaitAll).await` 在一个 nursery 中运行全部命令，并为每条输入返回一个结果。非正常退出的命令会在其对应位置贡献一个 `ShellError.NonZeroExit`。nursery 自身的任务失败则通过外层 `Result` 报告。

## 10. 流式处理 —— 有界行读取器 {#10-streaming-bounded-line-readers}

在活跃的 `AsyncRuntime` 中调用 `core.shell.stream.stream_lines_bounded(&command, config).await`。它会启动 Shell 命令并返回 `Result<LineStream, ShellError>`。接收端以 UTF-8 文本形式产出 stdout 行。行尾换行符会被去除，且最后一行允许在 EOF 处结束。无效的 UTF-8 序列会生成携带该命令的 `ShellError.SpawnFailed`。

`StreamConfig.default()` 最多缓冲 256 行，每次最多读取 8192 字节，并将总 stdout 容量限制为 16 MiB（含行尾换行符）。缓冲区满时会使生产者等待。`StreamConfig.lossy(capacity)` 在缓冲区满时丢弃最早缓冲的行。`StreamConfig.sampled(capacity, interval)` 保留首行，随后每隔 `interval` 个位置保留一行。容量与采样间隔均必须为正数。

`stream.collect().await` 将 `LineStream` 排空并收集为 `Result<List<Text>, ShellError>`。等待 `stream.job.wait()` 可获取命令的退出状态。`stream_lines(&command)` 异步生成器使用有界预取，且没有总字节数限制。

### 监听路径变更 {#watching-paths}

`core.shell.watch.watch(pattern)` 每 200 ms 轮询一次当前目录。使用 `watch_with(pattern, interval, filter)` 可修改轮询间隔或配置 `WatchFilter`。主通配模式以及任意过滤模式均相对于受监听目录进行路径匹配。请在通配符中使用 `/` 分隔路径分量。

`WatchFilter.default()` 跳过已存在路径并使用 100 ms 的防抖（debounce）窗口。`with_initial(true)` 将现有匹配项报告为 `Created`。`with_pattern(pattern)` 进一步收窄匹配范围。`with_debounce(window)` 会在窗口期满时或之后的首次扫描时发布净变更。若某项变更在这次扫描前被还原，则不会产生事件。零窗口则会在观测到变更的当次扫描立即发布。轮询以一秒分辨率比较修改时间。

请在活跃的 `AsyncRuntime` 中启动监听器。在 macOS 上，`watch_native(pattern)` 使用 kqueue 订阅启动时匹配的路径。原生重命名事件携带操作系统报告的路径。原生修改事件的两个时间戳字段均携带 `Maybe.None`。轮询修改事件则携带包含前一次与当前 Unix 时间戳的 `Maybe.Some`。

通过 `handle.receiver.recv_fut().await` 读取事件。等待 `handle.job.kill()` 会发起取消，并在工作线程停止后返回 `ShellError.Cancelled`。工作线程退出时事件接收端会关闭。等待 `handle.job.wait()` 可观测注册错误或文件系统错误。

Linux 原生后端选用 inotify，当前存在编译失败问题。在 Windows 上，`watch_native` 会回退到轮询监视器，使用基于原生 Windows 目录搜索句柄与文件信息查询实现的 `core.io.fs.read_dir` 和 `core.io.fs.metadata`。

## 11. 交叉引用 {#11-cross-references}

- [实用指南 → CLI 工具](../cookbook/cli-tool.md) —— 使用 `core.shell` 构建完整的 CLI 应用。
- [实用指南 → Shell 脚本编程](../cookbook/shell-scripting.md) —— `core.shell` 常用食谱。
- [教程 → CLI 工具](../tutorials/cli-tool.md) —— 分步实战导览。
- [标准库 → io](./io.md) —— 文件 I/O 基础。
- [标准库 → context](./context.md) —— `ShellContext` 的依赖注入机制。
- [语言特性 → 上下文系统](../language/context-system.md) —— 底层语言表面。
- [架构类型 → Capability](../architecture-types/primitives/capability.md) —— `PermissionSet` 在架构类型中的对应概念。