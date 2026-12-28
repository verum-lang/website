---
title: Shell scripting
description: Production-quality shell scripts with type-safe escape, structured concurrency, typed command DSLs and verification.
---

# Shell scripting

Verum's shell-scripting framework (`core/shell/`) replaces ad-hoc `bash`
or `zx`-style scripts with a fully typed, verifiable runtime that scales
from one-shot one-liners to long-running daemons. Everything that follows
assumes a single import:

```verum
mount core.shell.*;
```

This brings the executor (`run`, `sh`, `Executor`), structured concurrency
helpers (`background`, `parallel`, `parallel_bounded`, `fail_fast`, `fanout`),
streaming (`stream_lines`), typed command DSLs (`git`, `docker`, `kubectl`),
built-ins (`cp`, `which`, `mkdir_p`), interactive prompts (`input`, `confirm`,
`password`), progress indicators (`Progress`, `Spinner`), and the
refinement-typed config helpers into scope.

For the full API reference see
[stdlib → shell](../stdlib/shell.md).

## Quick Start {#quick-start}

Escape untrusted arguments safely for POSIX shells with `Escaper.posix` and
validate command syntax with `validate_sh`:

```verum
mount core.shell.escape.{Escaper, validate_sh};

fn main() {
    assert(Escaper.posix_safe_unquoted(&"plain-arg"));
    assert(!Escaper.posix_safe_unquoted(&"hello world"));

    let escaped = Escaper.posix(&"'; rm -rf /");
    assert(escaped.starts_with(&"'"));
    assert(escaped.ends_with(&"'"));
    assert(validate_sh(&"echo hello"));
    print(f"shell ok: {escaped}");
}
```

## Choosing a shell-execution API {#choosing-a-shell-api}

| Need | API | Auto-escaped? | Notes |
|---|---|---|---|
| Quick command with interpolated variables | `sh#"cmd ${arg}".run_check().await?` | Yes (`ShellEscape`) | Default choice; fails on non-zero exit |
| Inspect exit code without failing on non-zero | `sh#"cmd ${arg}".run().await` | Yes (`ShellEscape`) | Returns `ShellResult` directly with `code()`, `success()`, `text()`, `stderr()` |
| Stream large stdout line by line | `stream_lines(cmd)` | Yes | Constant memory for log tailing or large pipes |
| Programmatic args, env vars, timeouts, retries | `Executor` / `Pipeline` | Yes (argv list) | Best for reusable libraries and structured pipelines |
| Typed subcommand builders | `core.shell.dsl.{git, docker, kubectl}` | Yes | Typed flags and structured outputs for common CLI tools |

## Tagged-literal dispatch with auto-escape

The fundamental primitive is the `sh#"..."` tagged literal. Every `${expr}`
inside the literal is automatically passed through the
`ShellEscape` protocol, so user data cannot break
out of its quoted form:

`sh#"..."` builds a `ShellCommand` value — auto-escaped, but not yet
run. Executing it is a separate, explicit step (`.run()` or
`.run_check()`, both `async`), reading the active thread-local
`ShellContext` (`core.shell.context.current_shell_context()`, or pass an
explicit context with `.run_in(&ctx)` / `.run_check_in(&ctx)`):

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // safe — even if user_input is "'; rm -rf /"
    Result.Ok(())
}
```

When you genuinely want to splice unescaped shell text (rare, dangerous),
use `$unsafe{...}` inside an `unsafe` block:

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## Quick recipes

### Run a command and capture output

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout, trimmed
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### Pipe through several commands

`Text` has no `parse` method — conversion is a `from_str` protocol called
**on the target type**, not chained off the source string:

```verum
async fn feature_commit_count() -> Result<Int, ShellError> {
    let result = sh#"git log --oneline | grep feat: | wc -l".run_check().await?;
    let count: Int = Int.from_str(&result.text()).map_err(|e| ShellError.ParseError {
        command: "git log --oneline | grep feat: | wc -l".to_text(),
        format:  "int".to_text(),
        cause:   e.message,
    })?;
    Result.Ok(count)
}
```

### Parse JSON output into a typed value

There is no general "parse JSON text as type `T`" facility. The only
typed-JSON-to-value protocol in the stdlib (`JsonDeserialize<T>`) belongs
to Weft's HTTP request-body extractor — it's wired to `Content-Type`
checks and HTTP status codes, not available for arbitrary text. What's
available generally is `core.encoding.json.parse`, which returns an
untyped `JsonValue` tree you walk by hand:

```verum
mount core.encoding.json.{parse, JsonValue, JsonError};

type Pod is { name: Text, ready: Bool };

async fn pod_count() -> Result<Int, ShellError> {
    let result = sh#"kubectl get pods -o json".run_check().await?;
    let value  = parse(&result.text()).map_err(|e| ShellError.ParseError {
        command: "kubectl get pods -o json".to_text(),
        format:  "json".to_text(),
        cause:   f"{e}",
    })?;
    let count = match &value {
        JsonValue.JsonObject(fields) => match fields.get("items") {
            Maybe.Some(JsonValue.JsonArray(items)) => items.len(),
            _ => 0,
        },
        _ => 0,
    };
    Result.Ok(count)
}
```

If your program needs full `Pod` records rather than a count, extend
the match arm above field-by-field (`JsonValue.JsonString` for `name`,
`JsonValue.JsonBool` for `ready`); there's no derive that does it for
you outside the Weft handler path today.

### Run commands in parallel

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### Stream long-running output

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

For very fast producers, use the bounded variant with explicit overflow policy:

```verum
let mut stream = stream_lines_bounded(
    &"vmstat 1",
    StreamConfig.lossy(16),
).await?;
stream.for_each(|line| {
    update_metrics(line);
    true
}).await?;
```

### Cancellation with grace period

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

The executor sends `SIGTERM` first, waits up to `5s` for graceful exit,
then escalates to `SIGKILL` — matching standard Unix shutdown conventions.

### Retry with exponential backoff

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## Typed command DSLs

For frequently invoked tools, prefer the algebraic command types over
free-form `sh#`. Each DSL provides refinement-typed argument atoms and a
`render()` method.

### Git

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

Invalid URLs and refspecs are rejected at construction:

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — refinement violated
```

### Docker

```verum
let image = DockerImage.parse("myorg/api:1.2.3")?;
docker(DockerCmd.Run {
    image, cmd: ["serve"],
    env: [("PORT", "8080")],
    volumes: [VolumeMount.rw(PathBuf.from("/data"), PathBuf.from("/app/data"))],
    ports: [PortMapping.tcp(8080, 8080)],
    rm: true, detach: true, name: Maybe.Some("api"),
}).await?;
```

### Kubectl

The kubectl DSL is parameterised over a `KubeResource` marker type (`Pod`,
`Deployment`, `K8sService`, `ConfigMap`, `Secret`, `Namespace`), which supplies
the resource noun and capability flags (`supports_logs()`, `supports_exec()`):

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

When rendering `KubectlCmd.Logs` or `KubectlCmd.Exec`, `render()` checks
`R.supports_logs()` and `R.supports_exec()` at runtime and panics if invoked on
a resource that does not support that operation (for example,
`KubectlCmd<ConfigMap>.Logs`).

## Built-ins (no spawning)

Pure-Verum implementations of common file operations. Faster than spawning
`cp`/`rm`/`which` per call, and identically portable across platforms:

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## Refinement-typed configurations

`core/shell/verify.vr` provides reusable refinement atoms. Constructors
return `Err` on invalid input. `NonEmpty.from_list` accepts an owned list
and reports `ShellError.SpawnFailed` for an empty input. For a nonempty
input, `first()` borrows its first element and `into_list()` returns the
elements in their original order.

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` also checks the service name, version, namespace,
manifest extension and timeout.

## Interactive prompts

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## Progress indicators

```verum
async fn build_and_release() -> Result<(), ShellError> {
    let mut progress = Progress.new("Building", 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released");
    Result.Ok(())
}
```

Start the spinner from a task on the active runtime. A download can keep the returned handle until its completion event. Return the stop future to the scheduler to print the final byte count after the animation has stopped. Dropping the handle cancels the animation and clears the line.

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## Permissions (frontmatter)

For standalone Verum scripts executed via `verum` or `verum run`, declare
enforced capability grants in a `// /// script` TOML metadata block (and
override or extend them with `--allow`, `--allow-all`, or `--deny-all`):

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

See [Script mode — Sandboxing scripts with permissions](../getting-started/script-mode.md#frontmatter)
for the full CLI permission grammar across Tier 0 and Tier 1 AOT.

At the library level, `core.shell.permissions.parse_frontmatter` and
`bootstrap_from_file` also parse `// !@permission(...)` directives into a
`PermissionSet` / `ShellContext` that you can inspect directly (`check_run`,
`check_fs_read`, `check_fs_write`, `check_net`, `check_env`):

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## Scoped `ShellContext` and testing with mocks

`core.shell.context` manages a thread-safe stack of `ShellContext` values
(working directory, additive environment overrides, shell flavour, permissions,
and `MockLayer`) read automatically by `sh`, `sh_check`, `run`,
`sh_with_cancel`, `run_with_cancel`, and `sh#"..."` literals:

- **Synchronous scope**: `with_shell_context(ctx, || { ... })` pushes `ctx`,
  runs the closure, and restores the previous context on return or unwind.
- **RAII guard (ideal for `async fn`)**: `let _guard = ShellContextGuard.enter(ctx);`
  pushes `ctx` and pops it automatically when `_guard` drops (or earlier via
  `guard.release()`). Read the active snapshot at any time with
  `current_shell_context()`.
- **Explicit per-call dispatchers**: `run_in(&ctx, program, args)`,
  `sh_in(&ctx, &cmd)`, `sh_check_in(&ctx, &cmd)`, `run_with_cancel_in`,
  `sh_with_cancel_in`, and `ShellCommand.{run_in, run_check_in}` execute under
  an explicit `&ShellContext` without touching the ambient stack — ideal for
  concurrent tasks in a `nursery`.
- **Bound `Executor`**: `Executor.new().with_context(ctx)` attaches a
  `ShellContext` directly to an executor's timeout, retry, and cancellation
  pipeline.

Construct canned `ShellContext.mock([...])` responses to test shell logic
hermetically without spawning real processes:

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. Scoped ambient context via RAII guard (intercepts sh#"..." / sh_check):
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. Explicit per-call dispatch (zero ambient mutation):
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. Executor bound to a mock context:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

Use `ShellContext.for_tests()` for a strict empty mock layer paired with
`PermissionSet.deny_all()`, and `cd(&path)` / `set_env(&key, &val)` to derive
modified contexts from `current_shell_context()`. See
[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)
for matching precedence (exact → substring → `"*"` wildcard) and
`recorded_calls()`.

## See also

- [stdlib → shell](../stdlib/shell.md) — full API reference
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — implementation
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — type-check coverage
