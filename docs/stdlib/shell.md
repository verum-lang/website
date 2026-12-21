---
sidebar_position: 26
title: "core.shell — typed shell scripting"
description: "Verum's shell-scripting framework — sh#\"...\" tagged literals, typed Pipeline / Transducer, GitCmd / DockerCmd DSLs, CBGR-managed FDs, permission-typed shell context."
status: regression-only
slug: /docs/stdlib/shell
---

# `core.shell` — typed shell scripting

`core.shell` is Verum's shell-scripting framework. It is the
practical equivalent of `bash` / `zsh` / `fish` plus the typed
discipline Verum brings to system tasks: every command is a
typed `ShellResult`, every file descriptor is a CBGR-managed
resource, every permission is a typed capability, every
external command admits a `MockLayer` for tests.

The framework targets shell-grade scripts (`bash`-replacement
work) without compromising the verification guarantees that
distinguish Verum as a systems language. A 20-line `core.shell`
script gets refinement types, capability discipline, and
formal-verification opt-in alongside the usual shell ergonomics.

## 1. Single-import surface

```verum
mount core.shell.*;
```

After this one mount line, the caller has access to:

- `sh#"..."` — tagged-literal shell dispatch (parser-level)
- `sh()` / `sh_check()` / `run()` — function-level executors
- `Executor` — timeout / retry / cancel-aware command runner
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — concurrency
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — streaming
- `Pipeline<A,B>` — typed builder for fluent pipelines
- `Transducer<A,B>` — composable stream operators
- `GitCmd` / `DockerCmd` — typed command DSLs
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — built-ins
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — CBGR-managed resources
- `ShellContext` / `PermissionSet` / `MockLayer` — DI primitives
- `Escaper` / `ShellEscape` / `ShellRaw` — escape protocol
- `ShellResult` / `ShellError` — return / error types

## 2. The three executor functions

| Function | Returns | Behavior |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | Runs shell text and captures stdout, stderr and the exit status. A dispatch error produces a result with exit code 255. |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | Runs shell text and returns dispatch errors to the caller. A completed child retains its exit status. |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | Passes a `List<Text>` of arguments directly to the program and captures its output. |

Use `result.code()`, `result.stdout()` and `result.stderr()` to inspect a completed process. Calling `result.ok()` converts an unsuccessful exit into `ShellError.NonZeroExit` with the command, status and stderr.

### Retrying a command

`Executor.new().sh(&command).await` and `Executor.new().run(&program, args).await` return the completed child’s status, including a nonzero exit. Configure `with_retry(policy)` to treat that exit as a `ShellError.NonZeroExit`. The predicate receives the error while another attempt is available. The first dispatch counts toward the limit. A later successful attempt returns its own output. A rejected or exhausted retry returns the last error.

`with_timeout(duration)` applies one deadline across attempts and backoff. `with_cancel(token)` also accepts cancellation from the caller. Either can interrupt the retry delay. When a running command is cancelled, the executor stops the child and returns `ShellError.Cancelled`.

A caller in another module can construct a `ShellError` variant or bind its
named fields in a `match`. Every variant identifies the associated command
in a public `command: Text` field.

| Variant | Other public fields |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### Filesystem globbing

`core.shell.glob.glob_in(base, pattern, include_hidden)` returns sorted
`PathBuf` values for matches below an explicit base directory. `glob`,
`glob_files` and `glob_dirs` use the process working directory and
exclude names beginning with a dot. `glob_with_hidden` lets the caller
include them. `glob_files` selects regular files and `glob_dirs` selects
directories. A link can match its target's kind. The traversal enters real
directories and skips descent through links, including links to ancestors.
An invalid pattern returns `ShellError.SpawnFailed`.

`*` stays within one path component. A trailing `**` can consume the whole
remaining path, including separators. In `**/file`, the prefix matches zero
or more complete directory components. The pattern matches `file` and
`src/file` and excludes `profile`. The `?` wildcard matches one byte.

## 3. Tagged-literal shell dispatch

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` constructs a `ShellCommand` value without running it immediately;
call `.run().await` or `.run_check().await?` to execute. Every `${expr}`
interpolation is automatically escaped through `Escaper` / `ShellEscape` so
embedded values stay single safe shell tokens. Use `$unsafe{expr}` inside an
`unsafe` block only when splicing trusted shell syntax deliberately.

## 4. Typed pipelines + transducers

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` returns a `Pipeline<Text, Text>` whose command stages join with
shell pipes (`|`) and whose line stages (`with_filter`, `with_map`,
`with_take`, `with_drop`, `with_transducer`) run in declared order over
captured stdout. A `core.base.iterator.Transducer<A, B>` transforms a reducer
over `B` into a reducer over `A`. Each call chooses its accumulator type.

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` consumes
the list in input order. The identity transformation passes each item to the
sink. Returning `ReduceResult.Reduced(acc)` stops before the next item.
An empty list returns the initial accumulator without calling the sink.

Pass `counter` as the sink to count items from an initial integer.

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` releases the item and returns `ReduceResult.Continue(())`.
A synchronous reducer requires synchronous cleanup for its input type.

For a stateful fold, pass the operation and the caller's state separately to
`transduce_stateful(inputs, operation, &mut state, initial, sink)`.
The operation receives the sink and the mutable state once, before the first
item. The returned reducer processes items in order and stops on `Reduced`.
`StatefulTransducer.new(initial_state, operation)` pairs them for storage.
Use `let (mut state, operation) = stage.into_parts();` to recover both by
value and inspect the state after the fold. If the accumulator holds a
reference, its referent must remain alive while the result is in use.

## 5. Typed command DSLs — `GitCmd`, `DockerCmd`

`GitCmd` and `DockerCmd` are SUM TYPES with record variants, not fluent
builders: you name the subcommand and fill its fields. They also do not
execute — `render()` produces the quoted command text, and `sh` runs it.
There is no `.run()` on either type, and no `GitCmd.log()` /
`DockerCmd.build(..)` constructor.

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
    build_args: [("VERSION", "1.2.3")],   // a FIELD, not a `.build_arg` step
};
let img = sh(&build.render()).await.ok()?;
```

The value of the DSL is the RENDERING: every field goes through the
host's quoting rules (`render_for(flav)` picks a different
`ShellFlavour`), so a branch name or a tag containing a space or a quote
cannot break out of its argument.
Each variant field maps to a typed flag or operand, so misspelled names
surface as compile-time errors.

## 6. CBGR-managed resources

`ShellFd`, `TempFile`, `FileLock`, and `SharedFd` own their OS handles and
release them automatically on drop (`close`, `unlink`, advisory unlock)
without `defer` ceremony.

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // exclusive lock held for the lifetime of `lock`
    do_critical_work();
}  // lock released here, automatically
```

## 7. Shell permissions

A `PermissionSet` holds separate rules for launching programs, reading and writing paths, contacting hosts and accessing environment variables. Build a policy with `PermissionSet.deny_all()` and enable each capability it needs. Each `with_*` method replaces that capability’s allowlist. An empty list denies all requests for that capability.

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

Pass the policy to `ShellContext.with_permissions`. The command runner checks the program before spawning it and returns `ShellError.PermissionDenied` when the check fails. Program rules accept an exact command or its basename. Environment rules match the complete variable name.

Use `with_fs_read` and `with_fs_write` for path rules. The two checks compare an absolute path after lexical normalization. A literal directory covers its descendants. Glob patterns such as `/project/out/*.log` select matching paths. Symbolic links are resolved by the filesystem when the caller uses the path.

Use `with_net` for exact hosts, wildcard domains and IPv4 or IPv6 networks. Append a port to restrict a rule, for example `*.example.invalid:443` or `[::1]:22`. A caller that passes port zero requests a host-only check.

`core.shell.permissions.parse_frontmatter` reads `// !@permission(...)` directives, starting with a deny-all policy and collecting the listed grants. A script without a directive receives `PermissionSet.unrestricted()`. For CLI-enforced script permissions across Tier 0 and Tier 1 AOT, use `// /// script` TOML `permissions = [...]` frontmatter and `verum run --allow` / `--deny-all` (see [Script mode](../getting-started/script-mode.md#frontmatter)).

## 8. MockLayer — testable shell scripts

The mock layer is built from a list of `MockResponse`s and handed to a
`ShellContext` by a static constructor — there is no chainable
`.mock(pattern, output)` builder:

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

`MockResponse.success(pattern, stdout)` and
`MockResponse.failure(pattern, stderr, code)` are the two constructors.
A pattern matches exactly first, then by substring; `"*"` is a
catch-all. `ShellContext.lenient_mock([..])` is the same thing with
`strict_no_match` off, so an unmatched command falls through to a real
shell instead of raising.

:::caution{title="Not wired to the context system yet"}
`provide ShellContext = ctx;` does not yet reach `sh()` / `sh_check()`.
Both resolve their context by calling `ShellContext.default()`
INTERNALLY (`core/shell/exec.vr`), so a provided mock context is
constructed and then ignored — the command still spawns for real.

`vcs/specs/L2-standard/shell/mock_context_integration.vr` says the same
thing in its own comment and is a `typecheck-pass` spec for exactly
that reason: it pins the construction surface, which IS shipped, and
does not claim the dispatch, which is not.

Until that wiring lands, use the mock layer through a `ShellContext`
you pass explicitly, and read results off `ShellResult` —
`.stdout()`, `.text()`, `.lines()`, `.code()`, `.success()`.
:::

## 9. Background jobs

Call `background(command)` or `background_with_grace(command, grace)` inside a running async task. The job takes ownership of the command text and returns a `JobHandle` immediately. Use `command()` to inspect the submitted command and `is_finished()` to check its state.

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

Both `wait()` and `kill()` consume the handle and return a `JobWait` future. Await it to receive `Result<ShellResult, ShellError>`. A normal exit preserves the process exit code, including a nonzero code, together with stdout and stderr. Cancellation takes effect when requested. A running process has the specified grace period to terminate before the runtime forces termination and reaps it.

`parallel(commands).await` returns the outcome of each command in input order. `parallel_bounded(commands, limit).await` keeps up to `limit` commands in flight when the limit is positive. Both preserve the exit status of each completed process.

`fail_fast(commands).await` returns the successful results in input order. If a command fails while an earlier one is still running, the group cancels its peers and waits for their cleanup before returning the first observed error. A nonzero exit yields `ShellError.NonZeroExit` with the original status and stderr.

`fanout(commands, NurseryErrorBehavior.WaitAll).await` runs the commands in a nursery and returns one outcome per input. A command that exits unsuccessfully contributes a `ShellError.NonZeroExit` at its position. The nursery reports its own task failures through the outer `Result`.

## 10. Streaming — bounded line readers

Call `core.shell.stream.stream_lines_bounded(&command, config).await` from an active `AsyncRuntime`. It starts the shell command and returns `Result<LineStream, ShellError>`. The receiver yields stdout lines as UTF-8. Line endings are removed, and a final line can end at EOF. Invalid UTF-8 produces a `ShellError.SpawnFailed` carrying the command.

`StreamConfig.default()` buffers up to 256 lines, reads up to 8192 bytes at a time, and limits total stdout to 16 MiB including line endings. A full buffer makes the producer wait. `StreamConfig.lossy(capacity)` discards the oldest buffered line when full. `StreamConfig.sampled(capacity, interval)` keeps the first line and then one line every `interval` positions. Capacity and interval must be positive.

`stream.collect().await` drains a `LineStream` into `Result<List<Text>, ShellError>`. Await `stream.job.wait()` for the command's exit status. The `stream_lines(&command)` async generator uses bounded prefetch and has no total byte limit.

### Watching paths

`core.shell.watch.watch(pattern)` polls the current directory every 200 ms. Use
`watch_with(pattern, interval, filter)` to change the interval or configure a
`WatchFilter`. The primary glob and any filter pattern match paths relative to
the watched directory. Use `/` between components in a glob.

`WatchFilter.default()` skips existing paths and uses a 100 ms debounce
window. `with_initial(true)` reports existing matches as `Created`.
`with_pattern(pattern)` restricts the matches further. `with_debounce(window)`
publishes the net changes at the first scan at or after the window expires.
A change that reverts before that scan produces no event. A zero window
publishes changes on the scan that observes them. Polling compares
modification times at one-second resolution.

Start a watcher inside an active `AsyncRuntime`. On macOS, `watch_native(pattern)` uses kqueue to subscribe to the paths that match at startup. A native rename carries the path reported by the OS. Native modifications carry `Maybe.None` for both timestamps. Polling modifications carry `Maybe.Some` with the previous and current Unix timestamps.

Read an event with `handle.receiver.recv_fut().await`. Awaiting `handle.job.kill()` requests cancellation and returns `ShellError.Cancelled` after the worker stops. The event receiver closes when the worker exits. Await `handle.job.wait()` to observe a registration or filesystem error.

The Linux native backend selects inotify and currently fails to compile. On Windows, `watch_native` falls back to the polling watcher, which uses `core.io.fs.read_dir` and `core.io.fs.metadata` backed by native Windows directory search handles and file-information queries.

## 11. Cross-references

- [Cookbook → CLI tool](../cookbook/cli-tool.md) — building
  a complete CLI app with `core.shell`.
- [Cookbook → Shell scripting](../cookbook/shell-scripting.md) —
  `core.shell` recipes.
- [Tutorials → CLI tool](../tutorials/cli-tool.md) — guided
  walkthrough.
- [Stdlib → io](./io.md) — the file-I/O foundation.
- [Stdlib → context](./context.md) — the DI mechanism for
  `ShellContext`.
- [Language → context system](../language/context-system.md) —
  the underlying language surface.
- [Architecture-types → Capability](../architecture-types/primitives/capability.md)
  — the architectural counterpart to `PermissionSet`.
