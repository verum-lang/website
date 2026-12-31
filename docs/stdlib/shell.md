---
sidebar_position: 26
title: "core.shell — typed shell scripting"
description: "Verum's typed shell-scripting framework — sh#\"...\" ShellCommand literals, Executor with retry/timeout/cancel, Pipeline and Transducer composition, GitCmd/DockerCmd/KubectlCmd DSLs, CBGR-managed FDs and locks, pure built-ins, text utilities, prompts, progress, signals, and script helpers."
status: partial
status_detail: "Interpreter conformance tests pass for core.shell.escape (complete) and partial suites in core-tests/shell (command, context, permissions, result, signal, builtins, glob, pipeline, progress, resources, script, text_utils, transducer, verify, watch, dsl.git, dsl.docker, and dsl.kubectl). Executor, jobs, stream, and remaining runtime/interactive submodules stay unverified; scoped ShellContext DI dispatch is wired into core.shell.exec, ShellCommand, and Executor."
slug: /docs/stdlib/shell
---

# `core.shell` — typed shell scripting

**Layer:** Ring 5 (`domain`) · **Mount:** `mount core.shell.*;`

`core.shell` is Verum's shell-scripting framework. It pairs shell ergonomics (`sh#"..."` tagged literals, pipelines, globs, file watchers, prompts, signals, and in-process file/text built-ins) with systems-language guarantees: auto-escaped command interpolation, typed `ShellResult` / `ShellError` values, affine CBGR-managed OS resources (`ShellFd`, `TempFile`, `FileLock`), capability policies (`PermissionSet`), and typed command DSLs for `git`, `docker`, and `kubectl`.

Choose `core.shell` for automation, build, deployment, and DevOps scripts that orchestrate processes and files. Choose [`core.cli`](./cli.md) when designing complex flag/subcommand argument interfaces, and [`core.script`](./script.md) when embedding a runtime script interpreter inside a Verum host application.

### Choosing a shell interface {#choosing-a-shell-interface}

| Interface | Example | Best used for |
|---|---|---|
| **`sh#"..."` tagged literal** | `sh#"rg ${pat} src".run_check().await?` | Concise commands with automatic shell-injection escaping |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | Direct process execution with explicit cancellation and exit-status checks |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | Flaky network/CI steps needing retries, backoff, and timeouts |
| **`Pipeline` + transducers** | `pipeline(...).pipe(...).run()` | Interleaved multi-stage command and in-process line transformations |
| **Typed DSLs (`git`, `docker`, `kubectl`)** | `core.shell.dsl.*` | Refined inputs (`GitUrl`, `DockerImage`, `KubeName`) rejecting malformed args early |
| **Pure built-ins** | `core.shell.builtins` (`cp`, `mkdir_p`, `cat`, `which`) | Cross-platform file/path steps without spawning external binaries |

## Quick start {#quick-start}

### Pure command escaping and text utilities (runnable without spawning) {#pure-shell-helpers}

Build safely quoted commands and filter/deduplicate lines entirely in-process with zero external process spawning:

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

### Running external commands and globs (`async`) {#async-shell-commands}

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

## Module layout

`mount core.shell.*;` re-exports the primary API surface from all submodules:

| Submodule | Primary exports |
| --- | --- |
| `core.shell.command` | `ShellCommand` (the value type of `sh#"..."` literals) |
| `core.shell.exec` | `sh`, `sh_check`, `sh_with_cancel`, `run`, `run_with_cancel`, `sh_in`, `sh_check_in`, `sh_with_cancel_in`, `run_in`, `run_with_cancel_in` |
| `core.shell.executor` | `Executor`, `ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`, `ShellError` (re-exported by `core.shell.*`); mount `ExitStatus` and `ShellLinesIter` directly from `core.shell.result` |
| `core.shell.escape` | `ShellFlavour`, `ShellEscape`, `ShellRaw`, `Escaper`, `default_flavour`, `shell_join`, `shell_join_for`, `validate_sh` |
| `core.shell.context` | `ShellContext`, `ShellContextGuard`, `MockLayer`, `MockResponse`, `current_shell_context`, `push_shell_context`, `pop_shell_context`, `set_shell_context`, `reset_shell_context`, `with_shell_context`, `cd`, `set_env`, `cwd` |
| `core.shell.permissions` | `PermissionSet`, `PermissionKind`, `parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`, `PipelineStage`, `pipeline` |
| `core.shell.transducer` | `mapping`, `filtering`, `taking`, `dropping`, `taking_while`, `dropping_while`, `dedup_consecutive`, `flat_mapping`, `tap`, `compose`, `compose3`, `identity`, `list_appender`, `counter`, `drain`, `transduce_list`, `transduce_into`, `transduce_stateful` (plus `Reducer`, `ReduceResult`, `Transducer`, `StatefulTransducer` from `core.base.iterator`) |
| `core.shell.jobs` | `JobHandle`, `JobWait`, `background`, `background_with_grace`, `wait_all`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout` |
| `core.shell.stream` | `OverflowPolicy`, `StreamConfig`, `LineStream`, `stream_lines`, `stream_lines_bounded` |
| `core.shell.resources` | `ShellFd`, `TempFile`, `FileLock`, `LockKind`, `SharedFd` |
| `core.shell.builtins` | `cp`, `mv`, `rm`, `rm_rf`, `mkdir`, `mkdir_p`, `cat`, `cat_bytes`, `write`, `write_str`, `append`, `path_exists`, `is_file`, `is_dir`, `which`, `command_exists`, `temp_dir`, `temp_file` |
| `core.shell.glob` | `glob`, `glob_with_hidden`, `glob_in`, `glob_files`, `glob_dirs` |
| `core.shell.watch` | `WatchEvent`, `WatchFilter`, `WatchHandle`, `watch`, `watch_with`, `watch_native` |
| `core.shell.interactive` | `input`, `input_opt`, `input_default`, `input_required`, `input_validated`, `password`, `confirm`, `confirm_default_yes`, `select`, `multi_select` |
| `core.shell.progress` | `Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop` |
| `core.shell.signal` | `SignalGuard`, `trap`, `on_interrupt`, `on_terminate`, `cleanup_on_exit`, `with_trap`, `with_interrupt_trap`, `with_signal_ignored` |
| `core.shell.text_utils` | `grep`, `grep_i`, `grep_v`, `grep_re`, `grep_capture`, `sed_replace`, `sed_replace_re`, `sed_each_line`, `awk_field`, `awk_field_sep`, `sort`, `uniq`, `sort_unique`, `Counts`, `wc`, `column_format`, `t_grep`, `t_sed` |
| `core.shell.verify` | `NonEmpty<T>`, `BoundedText`, `EnvName`, `EnvValue`, `SemVerRef`, `PortNumber`, `HostName`, `DeployConfig`, `S3Bucket` |
| `core.shell.script` | `args`, `arg`, `args_count`, `exit`, `exit_success`, `exit_failure`, `die`, `bootstrap`, `bootstrap_from_file`, `script_main` |
| `core.shell.dsl.git` | `GitCmd`, `GitUrl`, `GitRefspec`, `GitBranch`, `ForceMode`, `GitLogFormat`, `git` |
| `core.shell.dsl.docker` | `DockerCmd`, `DockerImage`, `DockerTag`, `PortMapping`, `VolumeMount`, `docker` |
| `core.shell.dsl.kubectl` | `KubectlCmd<R>`, `KubeResource`, `Pod`, `Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`, `KubeName`, `KubeNamespace`, `KubeOutput`, `kubectl` |

## Command execution (`core.shell.exec`, `core.shell.command`, `core.shell.executor`)

### Core executor functions

The standard dispatchers resolve the active `ShellContext` from the scoped context stack (`current_shell_context()`); their `*_in` counterparts accept an explicit `&ShellContext` without modifying ambient state:

| Function | Return type | Behavior |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | Runs command text via `<shell> -c`; captures stdout, stderr, and exit status. Dispatch errors yield a synthesized result with exit code `255`. |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | Runs command text via `<shell> -c`; surfaces dispatch errors as `Result.Err`. A completed child retains its exit status (call `.ok()?` to reject nonzero exits). |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | Direct exec passing `args: List<Text>` without shell interpretation. |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | Cancellable shell execution; sends `SIGTERM` and after `grace: Duration` (`Duration.zero()` uses 5 s default) sends `SIGKILL`. |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | Cancellable direct exec with identical grace-window termination. |

### `ShellResult` and `ShellError` (`core.shell.result`)

`ShellResult` preserves raw stdout and stderr bytes (UTF-8 decoding is opt-in): `.stdout()`, `.text()` (trimmed), `.lines()`, `.stderr()`, `.bytes()`, `.code()`, `.success()`, `.is_empty()`, `.elapsed()`, `.command_text()`, `.ok()` (converts nonzero exit to `ShellError.NonZeroExit`), and `IntoIterator` over stdout lines via `ShellLinesIter` (which itself implements both `Iterator` and `IntoIterator`).

Every `ShellError` variant exposes a public `command: Text` field (also readable via `.command(&self) -> &Text`) and implements `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`, and `Send` (`NonZeroExit` compares `command`, `status.code()`, and `stderr`):

| `ShellError` variant | Additional public fields |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` and `sh#"..."` tagged literals (`core.shell.command`)

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` constructs a value-semantic `ShellCommand` without executing it immediately. Every `${expr}` interpolation is automatically escaped through `ShellEscape` so interpolated data becomes a single safe shell token; raw unquoted splicing requires `$unsafe{expr}` inside an `unsafe` block.

| Method on `ShellCommand` | Signature | Behavior |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | Wraps already-escaped command text |
| `as_text` | `fn(&self) -> &Text` | Borrows captured command text for diagnostics |
| `run` | `async fn(&self) -> ShellResult` | Executes via `sh` under the active `ShellContext` |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | Executes via `sh_in` under an explicit `ShellContext` |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | Executes via `sh_check` under the active `ShellContext` |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | Executes via `sh_check_in` under an explicit `ShellContext` |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | Executes via `sh_with_cancel` |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | Cancels after `after` with 5 s grace |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | Async generator yielding stdout lines |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | Backpressure-aware `LineStream` |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | Joins as `self \| other` in one shell invocation |
| `merge_stderr` | `fn(self) -> ShellCommand` | Appends `2>&1` |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | Appends `> path` (caller must escape `path`) |

### `Executor` and retries (`core.shell.executor`)

`Executor` is an immutable builder (`new`, `with_timeout`, `with_retry`, `with_cancel`, `with_context`, `with_grace`, `sh`, `run`, `run_idempotent`). Calling `with_context(ctx: ShellContext)` binds an explicit `ShellContext` override so `Executor.sh` and `Executor.run` dispatch through `sh_with_cancel_in` / `run_with_cancel_in` without consulting or mutating the ambient stack; when omitted, `Executor` reads the active `ShellContext` stack. Without a retry policy, `Executor.sh` and `Executor.run` return the completed child's status including nonzero exits. With `with_retry(policy)`, nonzero exits are converted to `ShellError.NonZeroExit` and passed to `policy.retry_on` while attempts remain (`max_attempts` includes the initial attempt).

`ShellRetryPolicy` constructors: `simple(max)` (exponential full-jitter 1 s–30 s, retries everything except `PermissionDenied`), `on_exit_codes(max, codes)` (500 ms–15 s jitter), and `custom(max, backoff, retry_on)`.

`with_timeout(duration)` enforces one total deadline across attempts and backoff delays; `with_cancel(token)` composes external cancellation with the deadline. Either interrupts retry sleep and terminates an active child with `ShellError.Cancelled`.

## Shell escaping (`core.shell.escape`)

`core.shell.escape` prevents shell injection across four shell dialects:

| Type / Function | Surface | Role |
| --- | --- | --- |
| `ShellFlavour` | `Posix`, `Fish`, `Cmd`, `PowerShell` (`Clone`, `PartialEq`, `Eq`, `Debug`); `default_flavour()` (`Posix` on Linux/macOS, `Cmd` on Windows) | Selects target shell quoting rules |
| `ShellEscape` | Protocol with `fn shell_quote(&self, flavour: ShellFlavour) -> Text`. Built-in impls: `Text`, `Int`, `Bool`, `&T`, `List<T>` (space-joined), `Maybe<T>` (`""` on `None`), `ShellRaw`. | Required bound for `${expr}` in `sh#"..."` |
| `ShellRaw` | `ShellRaw.new(s: Text)` (`@unsafe_required`) | Verbatim unquoted opt-out backing `$unsafe{...}` |
| `Escaper` | `quote_for(&s, flavour)`, `posix(&s)`, `posix_safe_unquoted(&s)`, `single_quote(&s)`, `fish(&s)`, `powershell(&s)`, `cmd_exe(&s)` | Single-pass pure quoting per dialect |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | Joins quoted tokens with spaces |
| `validate_sh` | `fn(s: &Text) -> Bool` | Checks balanced single/double quotes and trailing backslash |

## Typed pipelines and transducers (`core.shell.pipeline`, `core.shell.transducer`)

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` returns a `Pipeline<Text, Text>` (`len(&self) -> Int` reports stage count) that executes interleaved `Command` stages and line stages (`with_map`, `with_filter`, `with_take`, `with_drop`, `with_transducer`) in exact declaration order. Contiguous `Command` stages join with shell pipes; line stages run at their declared position and stream their transformed output into any subsequent command's stdin with non-blocking backpressure handling, early-exit (broken-pipe) handling, and cancellation support. Command-only pipelines execute directly and preserve exit status, stderr, and raw bytes verbatim.

Execute pipelines with `run()`, `run_in(&ctx)`, `run_with_cancel(&token, grace)`, or `run_with_cancel_in(&ctx, &token, grace)`—preserving the active or explicit `ShellContext` permission and environment boundaries across every stage.

`core.shell.transducer` provides shell-oriented factories over `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}`:

| Category | Exports |
| --- | --- |
| Stateless operators | `mapping(f)`, `filtering(pred)`, `flat_mapping(f)`, `tap(f)`, `identity()` |
| Stateful operators | `taking(n)`, `dropping(n)`, `taking_while(pred)`, `dropping_while(pred)`, `dedup_consecutive()` |
| Composition | `compose(t1, t2)`, `compose3(t1, t2, t3)` |
| Sinks | `list_appender()`, `counter(acc, item)`, `drain(acc, item)` |
| Drivers | `transduce_list(xs, t)`, `transduce_into(xs, t, initial, sink)`, `transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` consumes `xs` in order and stops immediately when a stage or sink returns `ReduceResult.Reduced(acc)`. For stateful folds, pair `StatefulTransducer.new(initial_state, operation)` with `let (mut state, operation) = stage.into_parts();` and pass `operation` and `&mut state` to `transduce_stateful`.

## Typed command DSLs (`git`, `docker`, `kubectl`)

All three DSLs model commands as algebraic sum types with validated refinement atoms (`parse(Text) -> Result<T, ShellError>`), a `.render() -> Text` / `.render_for(ShellFlavour) -> Text` quoting renderer, and a first-class async executor (`git`, `docker`, `kubectl`) that renders and dispatches via `sh_check`.

### `core.shell.dsl.git`

- **Validated atoms & enums:** `GitUrl.parse`, `GitRefspec.parse`, `GitBranch.parse`, `ForceMode` (`Force`, `ForceWithLease`), `GitLogFormat` (`Oneline`, `Short`, `Medium`, `Full`, `Custom(Text)`).
- **`GitCmd` variants:** `Clone`, `Commit`, `Log`, `Push`, `Pull`, `Checkout`, `Status`, `Add`, `Diff`.
- **Executor:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`.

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

### `core.shell.dsl.docker`

- **Validated atoms & helpers:** `DockerImage.parse`, `DockerTag.parse`, `PortMapping.tcp(host, container)` / `udp(...)`, `VolumeMount.rw(host, container)` / `ro(...)`.
- **`DockerCmd` variants:** `Build`, `Run`, `Push`, `Pull`, `Stop`, `Logs`.
- **Executor:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`.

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

### `core.shell.dsl.kubectl`

`KubectlCmd<R: KubeResource>` parameterizes commands by a marker type implementing `KubeResource`:

| Marker type | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **Validated atoms & enums:** `KubeName.parse` (DNS-1123 label, ≤ 63 chars), `KubeNamespace.parse`, `KubeOutput` (`Wide`, `Json`, `Yaml`, `Name`, `Custom(Text)`).
- **`KubectlCmd<R>` variants:** `Apply`, `Get`, `Describe`, `Delete`, `Logs`, `Exec`, `RolloutStatus`, `PortForward`. Calling `render` on `Logs` or `Exec` for a resource marker where `supports_logs()` / `supports_exec()` is `false` panics.
- **Executor:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`.

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## Pure built-ins and filesystem utilities (`builtins`, `glob`, `watch`)

### Built-in file and PATH operations (`core.shell.builtins`)

Pure-Verum implementations over `core.io.fs` and `core.base.env` avoid spawning subprocesses and surface uniform `Result<..., ShellError>` errors:

| Group | Functions |
| --- | --- |
| Copy / move / delete | `cp(from, to) -> Result<Int, ShellError>`, `mv(from, to)` (falls back to copy+delete across volumes), `rm(path)`, `rm_rf(path)` (succeeds if path is already absent) |
| Directories | `mkdir(path)`, `mkdir_p(path)` |
| Read / write | `cat(path) -> Result<Text, ShellError>`, `cat_bytes(path) -> Result<List<Byte>, ShellError>`, `write(path, &[Byte])`, `write_str(path, &Text)`, `append(path, &[Byte])` |
| Queries & PATH | `path_exists(path)`, `is_file(path)`, `is_dir(path)`, `which(&program) -> Maybe<PathBuf>` (checks `.exe`/`.cmd`/`.bat` on Windows), `command_exists(&program)` |
| Temp helpers | `temp_dir() -> PathBuf`, `temp_file() -> Result<TempFile, ShellError>` |

### Filesystem globbing (`core.shell.glob`)

`glob_in(base, pattern, include_hidden)` returns lexicographically sorted `PathBuf` values under an explicit base directory. `glob`, `glob_files`, `glob_dirs`, and `glob_with_hidden` operate from the process working directory. `*` stays within one path component, `**` crosses separators, `?` matches one non-separator byte, and `[abc]`/`[!abc]` match character classes. Traversal enters real directories and skips descent through symbolic links; invalid patterns return `ShellError.SpawnFailed`.

### Watching paths (`core.shell.watch`)

`watch(pattern)` polls the current directory every 200 ms; `watch_with(pattern, interval, filter)` configures interval and `WatchFilter` (`default()` skips initial matches with 100 ms debounce; `with_initial`, `with_debounce`, `with_pattern`). `WatchEvent` has four variants: `Created { path }`, `Modified { path, prev_mtime, new_mtime }`, `Deleted { path }`, `Renamed { path }` (all expose `.path()`).

Start watchers inside an active `AsyncRuntime`, read events via `handle.receiver.recv_fut().await` or `handle.for_each(f).await`, and stop via `handle.job.kill().await`. On macOS, `watch_native(pattern)` uses `kqueue` (subscribing to initially matching paths; `Modified` carries `Maybe.None` timestamps). On Linux, native inotify compilation currently fails; on Windows, `watch_native` falls back to polling.

## Pure text utilities (`core.shell.text_utils`)

In-process, pure alternatives to spawning `grep`, `sed`, `awk`, `sort`, `uniq`, and `wc`:

| Function / Type | Signature | Behavior |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | Exact substring, case-insensitive, or inverted line filter |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | Regex line filter / first match extraction per matching line |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | Literal or regex replacement (supports `$1`, `$2` back-references) |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | Per-line literal replacement |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | 0-indexed field extraction by whitespace or explicit separator (`""` if missing) |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | Lexicographic sort and consecutive deduplication |
| `wc` / `Counts` | `(&Text) -> Counts` (`public lines`, `public words`, `public bytes`; implements `Clone`, `PartialEq`, `Eq`, `Debug`) | Line, word, and byte count |
| `column_format` | `(&List<List<Text>>) -> Text` | Auto-width space-padded tabular formatter |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | Pipeline-compatible transducer wrappers |

## CBGR-managed resources (`core.shell.resources`)

`ShellFd`, `TempFile`, and `FileLock` are `affine` types that release OS handles automatically on drop; `SharedFd` provides reference-counted sharing across async tasks.

| Type | Key API | Drop behavior |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`, `unsafe from_raw(Int)`, `as_raw()`, `close()`, `is_closed()` | Closes underlying `File` descriptor |
| `TempFile` | `new()`, `new_in(&PathBuf)`, `path()`, `file()`, `persist() -> PathBuf` | Closes handle and unlinks file unless persisted |
| `FileLock` | `lock_exclusive(&Path)`, `lock_shared(&Path)`, `try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`, `release()`; `LockKind` (`Shared`, `Exclusive`) | Releases advisory whole-file lock and closes file |
| `SharedFd` | `new(ShellFd)`, inherent `clone(&self) -> SharedFd` (not the `Clone` protocol), `as_raw()`, `is_unique()` | Closes descriptor when last clone drops |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // advisory lock released automatically here
```

## Context, permissions, and `MockLayer` (`context`, `permissions`)

### `ShellContext`, scoped DI stack, and free helpers (`core.shell.context`)

`ShellContext` encapsulates working directory, additive environment overrides, shell flavour, shell binary, `PermissionSet`, optional `MockLayer`, `verbose`, and `dry_run`:

- **Constructors:** `ShellContext.default()`, `ShellContext.for_tests()` (strict empty mock + `PermissionSet.deny_all()`), `ShellContext.at(path)`, `ShellContext.mock(responses)`, `ShellContext.lenient_mock(responses)`.
- **Chainable builders:** `with_cwd`, `with_env`, `with_flavour`, `with_shell`, `with_permissions`, `with_verbose`, `with_dry_run`.
- **Resolution helpers:** `effective_cwd() -> Maybe<Text>`, `configure_command(&mut Command)`, `resolve_shell() -> Text`, `shell_command_flag() -> Text`.
- **Free helpers:** `cwd() -> Maybe<Text>`, `cd(path: &Text) -> ShellContext`, `set_env(key: &Text, value: &Text) -> ShellContext` — each reads the active `ShellContext` via `current_shell_context()` and derives an updated copy without mutating process-global state.

`core.shell.context` maintains a thread-safe, `Mutex`-protected scoped `ShellContext` stack consulted by `sh`, `sh_check`, `run`, `sh_with_cancel`, `run_with_cancel`, `ShellCommand.{run, run_check}`, `Executor` (when `.with_context(...)` is not set), and `cwd` / `cd` / `set_env`:

| Function / Type | Signature | Behavior |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | Returns a snapshot clone of the top `ShellContext`, falling back to `ShellContext.default()` when the stack is empty |
| `push_shell_context` | `fn(ctx: ShellContext)` | Pushes `ctx` as the active `ShellContext` |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | Pops and returns the most recently pushed `ShellContext`, if any |
| `set_shell_context` | `fn(ctx: ShellContext)` | Replaces the active top-of-stack `ShellContext` (or pushes it when the stack is empty) |
| `reset_shell_context` | `fn()` | Clears all installed frames, restoring `ShellContext.default()` |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | RAII guard pushing `ctx` on entry and popping it automatically on `Drop` (or early via `release()`) |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | Runs `body` inside `ShellContextGuard.enter(ctx)`, restoring the prior context on return or unwind |

For concurrent async tasks that require per-task isolation without touching the process-wide ambient stack, pass `&ctx` explicitly using `sh_in`, `sh_check_in`, `run_in`, `sh_with_cancel_in`, `run_with_cancel_in`, `ShellCommand.{run_in, run_check_in}`, or `Executor.new().with_context(ctx)`.

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // Scoped RAII installation on the active ShellContext stack:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // previous ShellContext restored here

    // Explicit per-call context (task-isolated, no ambient stack mutation):
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // Synchronous scoped helper:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### Shell permissions (`core.shell.permissions`)

`PermissionSet` carries independent optional allowlists (`run`, `fs_read`, `fs_write`, `net`, `env`) alongside the `PermissionKind` sum type (`Run`, `FsRead`, `FsWrite`, `Net`, `Env`). Start from `PermissionSet.deny_all()` and enable capabilities via `with_run`, `with_fs_read`, `with_fs_write`, `with_net`, and `with_env`, or use `PermissionSet.unrestricted()`.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` matches an exact program path or its basename.
- `check_fs_read` / `check_fs_write` compare lexically normalized absolute paths against literal directories (covering descendants) or glob patterns.
- `check_net(host, port)` matches exact hosts, wildcard domains (`*.example.invalid:443`), and IPv4/IPv6 CIDRs (`[::1]:22`); port `0` requests a host-only check.
- `check_env` matches complete variable names.
- `parse_frontmatter(source)` parses `// !@permission(...)` directives onto a `deny_all()` baseline (or returns `unrestricted()` when no directive is present).

### `MockLayer` — testable shell scripts {#8-mocklayer-testable-shell-scripts}

Build a mock context from a list of `MockResponse` values using `MockResponse.success(pattern, stdout)` and `MockResponse.failure(pattern, stderr, code)`:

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

    // Explicit context dispatch (no subprocess spawned):
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // Or install on the scoped ambient stack so nested helpers inherit the mock:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` is strict (`strict_no_match = true`, raising `ShellError.SpawnFailed` on unmatched commands); `MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` falls through on miss. Matching checks exact command first, then substring containment, then `"*"` wildcard. When driving a `MockLayer` directly in unit tests via `mock.dispatch(&cmd)`, `mock.recorded_calls()` returns the log of dispatched commands.

## Background jobs and streaming (`jobs`, `stream`)

### Background jobs (`core.shell.jobs`)

Call `background(command)` or `background_with_grace(command, grace)` inside an active async task to obtain a `JobHandle` (`command()`, `is_finished()`, `wait() -> JobWait`, `kill() -> JobWait`). Both `wait()` and `kill()` consume the handle; awaiting `JobWait` returns `Result<ShellResult, ShellError>`.

| Orchestrator | Signature | Semantics |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | Awaits all handles in input order |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | Runs all commands concurrently; errors do not abort siblings |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | Caps concurrent commands when `max_in_flight > 0` |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | Cancels peers on first error or nonzero exit; waits for cleanup before returning first error |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | Structured nursery execution; nonzero exits map to per-item `NonZeroExit` |

### Bounded line streaming (`core.shell.stream`)

`stream_lines_bounded(&command, config).await` returns a `LineStream` (`receiver: Receiver<Result<Text, ShellError>>`, `job: JobHandle`, methods `collect()` and `for_each(f)`). `StreamConfig` keeps its fields private; `StreamConfig.default()` sets `buffer = 256`, `on_overflow = OverflowPolicy.Block`, `read_chunk = 8192`, `max_memory = 16 MiB`; presets `StreamConfig.lossy(cap)` (`DropOldest`) and `StreamConfig.sampled(cap, interval)` (`Sample(interval)`) plus `OverflowPolicy.DropNewest` and `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` control backpressure. `stream_lines(&command)` wraps this as an async generator with `max_memory = 0`.

## Interactive prompts, progress, and signals (`interactive`, `progress`, `signal`)

### Interactive prompts (`core.shell.interactive`)

| Function | Signature | Behavior |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | Prompt and read one line (`input_opt` returns `Maybe.None` on EOF) |
| `input_default` | `(&Text, &Text) -> Text` | Returns `default` on empty input |
| `input_required` | `(&Text) -> Text` | Re-prompts until non-empty |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | Re-prompts printing `× <msg>` until validator returns `Result.Ok` |
| `password` | `(&Text) -> Text` | Reads a password line (platform echo-disable shims are currently no-ops, so input still echoes until terminal echo intrinsics wire up) |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]` (default `false`) or `[Y/n]` (default `true`) |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | Numbered menu selection (1-based display; `multi_select` returns 0-based indices) |

### Progress bars and spinners (`core.shell.progress`)

- `Progress` (`@must_consume`, implements `Drop`): `Progress.new(label, total)`, `.with_style(ProgressStyle)` (`Bar`, `Bar2`, `Counter`, `Percent`), `.advance()`, `.set(current)`, `.done(message)`. Renders elapsed time and ETA via carriage return.
- `Spinner` (`@must_consume`, implements `Drop`): `Spinner.start(label)` spawns an async animation on the current runtime using `SpinnerFrames.dots()`; `.stop(message) -> SpinnerStop` returns a `Future` that cancels the task, clears the line, and prints the final message.

### Signal traps (`core.shell.signal`)

| Item | Signature | Behavior |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | Installs an environment-free process signal handler |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | Installs handler for `Signal.Int` / `Signal.Term` |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | Registers `handler` on `Int`, `Term`, and `Hup` |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | Scoped installation with RAII restoration via `SignalGuard` |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | Ignores `sig` during `body`, then resets disposition |
| `SignalGuard` | `affine`, `@must_consume`; `install(sig, handler) -> Result<SignalGuard, SignalError>`, `release(self)` | Restores prior OS disposition on `release()` or `Drop` |

Passing an uncatchable signal (`Signal.Kill` or `Signal.Stop`) to `trap` or `SignalGuard.install` returns `Result.Err(SignalError.Uncatchable(sig))` without modifying process signal dispositions.

## Refinement-typed script configuration (`core.shell.verify`)

`core.shell.verify` provides parsed configuration atoms that reject invalid inputs with `ShellError.SpawnFailed`:

| Type | Validation contract | Accessors |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — requires at least one element | `len()`, `first()`, `into_list()` |
| `BoundedText` | `parse(value, min, max)` — checks `min <= len <= max`; implements `ShellEscape` | `as_text()` |
| `EnvName` | `parse(s)` — matches `^[A-Za-z_][A-Za-z0-9_]*$` | `as_text()` |
| `EnvValue` | `parse(s)` — rejects embedded NUL (`\0`) bytes | `as_text()` |
| `SemVerRef` | `parse(s)` — semantic version string | `as_text()` |
| `PortNumber` | `parse(n)` — integer in `1..=65535` | `as_int()` |
| `HostName` | `parse(s)` — RFC-1123 hostname, ≤ 253 chars | `as_text()` |
| `S3Bucket` | `parse(s)` — 3–63 lowercase/digit/dot/dash chars, no `..` | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — combines `KubeName`, `SemVerRef`, `KubeNamespace`, `.yaml`/`.yml` path, and `timeout: PortNumber` | Public fields (`service_name`, `version`, `namespace`, `manifest_path`, `timeout`) |

## Script helpers (`core.shell.script`) {#script}

One-stop utilities for `#!/usr/bin/env verum` standalone shell scripts:

| Function | Signature | Behavior |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | Returns user-supplied CLI arguments (excluding `argv[0]`) |
| `arg` | `fn(n: Int) -> Maybe<Text>` | Returns the `n`-th user argument (0-indexed) |
| `args_count` | `fn() -> Int` | Count of user arguments |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | Exits immediately with `code`, `0`, or `1` |
| `die` | `fn(msg: &Text, code: Int) -> !` | Prints `msg` to stderr and exits with `code` |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | Parses `// !@permission(...)` frontmatter into a `ShellContext` |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | Reads `path` and calls `bootstrap` |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | Exits `0` on `Result.Ok(())`, or prints `error: ...` to stderr and exits `1` on `Result.Err` |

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

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape) (`ShellFlavour` & `default_flavour` covered; `Escaper` char-iteration methods tested at the language level) |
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
| `exec`, `interactive` | **unverified** | No standalone suite directory yet |

## See also

- [Cookbook: shell scripting](../cookbook/shell-scripting.md) — practical `core.shell` recipes.
- [Cookbook: building a CLI tool](../cookbook/cli-tool.md) — combining `core.cli` and `core.shell`.
- [Script mode](../getting-started/script-mode.md) — standalone scripts, shebangs, and CLI `--allow` sandboxing.
- [`core.cli`](./cli.md) — declarative CLI argument parsing and verification.
- [`core.script`](./script.md) — embedding Verum scripts inside a host Verum program.
- [`core.io`](./io.md) — underlying file and process primitives.
- [`core.context`](./context.md) — dependency-injection substrate for `ShellContext`.
