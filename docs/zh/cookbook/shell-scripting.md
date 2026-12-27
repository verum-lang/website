---
title: Shell 脚本编程
description: 具备类型安全转义、结构化并发、类型化命令 DSL 与形式化验证的生产级 Shell 脚本。
locale: "zh"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "c7bcb31bab22e9c7"
slug: "/zh/docs/cookbook/shell-scripting"
---

# Shell 脚本编程 {#shell-scripting}

Verum 的 Shell 脚本框架（`core/shell/`）用完全类型化、可验证的运行时取代了临时拼凑的 `bash` 或 `zx` 风格脚本，既适用于单行一次性命令，也可扩展到长期运行的守护进程。以下所有示例均假设导入了这一模块：

```verum
mount core.shell.*;
```

该语句会将执行器（`run`、`sh`、`Executor`）、结构化并发辅助函数（`background`、`parallel`、`parallel_bounded`、`fail_fast`、`fanout`）、流式读取（`stream_lines`）、类型化命令 DSL（`git`、`docker`、`kubectl`）、内置命令（`cp`、`which`、`mkdir_p`）、交互式提示（`input`、`confirm`、`password`）、进度指示器（`Progress`、`Spinner`）以及基于精化类型的配置辅助工具引入作用域。

完整 API 参考请见 [stdlib → shell](../stdlib/shell.md)。

## 快速开始 {#quick-start}

使用 `Escaper.posix` 为 POSIX Shell 安全转义不受信任的参数，并使用 `validate_sh` 校验命令语法：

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

## 选择 Shell 执行 API {#choosing-a-shell-api}

| 需求 | API | 是否自动转义 | 说明 |
|---|---|---|---|
| 带插值变量的快捷命令 | `sh#"cmd ${arg}".run_check().await?` | 是（`ShellEscape`） | 默认首选；非零退出码时返回错误 |
| 检查退出码而不因非零状态失败 | `sh#"cmd ${arg}".run().await?` | 是（`ShellEscape`） | 返回包含 `status`、`text()`、`stderr_text()` 的 `CommandOutput` |
| 按行流式读取大型标准输出 | `stream_lines(cmd)` | 是 | 恒定内存占用，适合日志跟踪或大型管道 |
| 编程式参数、环境变量、超时与重试 | `Executor` / `Pipeline` | 是（argv 列表） | 最适合可复用库与结构化流水线 |
| 类型化子命令构建器 | `core.shell.dsl.{git, docker, kubectl}` | 是 | 为常见 CLI 工具提供类型化标志与结构化输出 |

## 带自动转义的标签字面量分发 {#tagged-literal-dispatch-with-auto-escape}

最核心的原语是 `sh#"..."` 标签字面量。字面量中的每个 `${expr}` 都会自动经过 `ShellEscape` 协议处理，因此用户数据无法逃逸出引号边界：

`sh#"..."` 会构造一个经过自动转义但尚未执行的 `ShellCommand` 值。执行它是单独的显式步骤（`.run()` 或 `.run_check()`，两者均为 `async`），下方所有示例均遵循此模式：

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> using [ShellContext] {
    sh#"echo ${user_input}".run_check().await?;     // 安全——即使 user_input 为 "'; rm -rf /"
    Result.Ok(())
}
```

当你确实需要拼接未转义的 Shell 文本时（极少数且危险的场景），请在 `unsafe` 块中使用 `$unsafe{...}`：

```verum
async fn tail_service_errors() -> Result<(), ShellError> using [ShellContext] {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## 常用实战配方 {#quick-recipes}

### 运行命令并捕获输出 {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> using [ShellContext] {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // 标准输出，已去除首尾空白
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### 通过多个命令管道传输 {#pipe-through-several-commands}

`Text` 没有 `parse` 方法——转换是通过在**目标类型上**调用 `from_str` 协议完成的，而不是链式调用源字符串的方法：

```verum
async fn feature_commit_count() -> Result<Int, ShellError> using [ShellContext] {
    let result = sh#"git log --oneline | grep feat: | wc -l".run_check().await?;
    let count: Int = Int.from_str(&result.text()).map_err(|e| ShellError.ParseError {
        command: "git log --oneline | grep feat: | wc -l".to_text(),
        format:  "int".to_text(),
        cause:   e.message,
    })?;
    Result.Ok(count)
}
```

### 将 JSON 输出解析为类型化值 {#parse-json-output-into-a-typed-value}

标准库目前没有通用的“将 JSON 文本解析为类型 `T`”的机制。标准库中唯一将类型化 JSON 转为值的协议（`JsonDeserialize<T>`）属于 Weft 的 HTTP 请求体提取器——它绑定了 `Content-Type` 检查与 HTTP 状态码，无法用于任意文本。通用场景下可用的是 `core.encoding.json.parse`，它会返回一棵无类型的 `JsonValue` 树供你手动遍历：

```verum
mount core.encoding.json.{parse, JsonValue, JsonError};

type Pod is { name: Text, ready: Bool };

async fn pod_count() -> Result<Int, ShellError> using [ShellContext] {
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

如果你的程序需要完整的 `Pod` 记录而非仅获取计数，可按字段逐一扩展上方的 `match` 分支（`name` 对应 `JsonValue.JsonString`，`ready` 对应 `JsonValue.JsonBool`）；目前在 Weft 处理器路径之外还没有自动派生支持。

### 并行运行命令 {#run-commands-in-parallel}

```verum
async fn ci() using [ShellContext] {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### 流式读取长期运行命令的输出 {#stream-long-running-output}

```verum
async fn tail_logs() using [ShellContext] {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
}
```

对于生产速率极快的输出源，请使用带有显式溢出策略的有界版本：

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

### 带宽限期的取消 {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

执行器会先发送 `SIGTERM`，等待最多 `5s` 以便优雅退出，然后再升级为 `SIGKILL`——符合标准的 Unix 进程关闭惯例。

### 指数退避重试 {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## 类型化命令 DSL {#typed-command-dsls}

对于频繁调用的工具，优先使用代数命令类型而非自由拼接的 `sh#`。每种 DSL 都提供了带精化类型的参数原子类型与 `render()` 方法。

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

无效的 URL 与 refspec 会在构造阶段被拒绝：

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — 违反精化约束
```

### Docker {#docker}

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

### Kubectl {#kubectl}

kubectl DSL 基于 `KubeResource` 标记类型（`Pod`、`Deployment`、`K8sService`、`ConfigMap`、`Secret`、`Namespace`）进行参数化，该标记类型提供资源名词以及能力标志（`supports_logs()`、`supports_exec()`）：

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

在渲染 `KubectlCmd.Logs` 或 `KubectlCmd.Exec` 时，`render()` 会在运行时检查 `R.supports_logs()` 与 `R.supports_exec()`，并在对不支持该操作的资源（例如 `KubectlCmd<ConfigMap>.Logs`）调用时触发 panic。

## 内置命令（无需派生进程） {#built-ins-no-spawning}

常用文件操作的纯 Verum 实现。比每次调用都派生 `cp`/`rm`/`which` 更快，且跨平台可移植性完全一致：

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## 精化类型化配置 {#refinement-typed-configurations}

`core/shell/verify.vr` 提供了可复用的精化原子类型。构造器在输入无效时会返回 `Err`。`NonEmpty.from_list` 接收一个拥有所有权的列表，若输入为空则报告 `ShellError.SpawnFailed`。对于非空输入，`first()` 会借用其第一个元素，`into_list()` 会按原顺序返回所有元素。

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` 还会校验服务名称、版本、命名空间、清单文件扩展名和超时时间。

## 交互式提示 {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## 进度指示器 {#progress-indicators}

```verum
async fn build_and_release() -> Result<(), ShellError> using [ShellContext] {
    let mut progress = Progress.new("Building", 3);
    sh#"cargo build --release".run_check().await?;        progress.advance();
    sh#"docker build -t app:latest .".run_check().await?; progress.advance();
    sh#"docker push app:latest".run_check().await?;       progress.advance();
    progress.done("✓ released");
    Result.Ok(())
}
```

在活动运行时上的任务中启动加载指示器（spinner）。下载任务可以持有返回的句柄，直到完成事件到达。将停止 Future 返回给调度器，以在动画停止后打印最终的字节数。丢弃该句柄会取消动画并清除当前行。

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## 权限（Frontmatter） {#permissions-frontmatter}

对于通过 `verum` 或 `verum run` 执行的独立 Verum 脚本，请在 `// /// script` TOML 元数据块中声明运行时强制执行的能力授权（并可通过 `--allow`、`--allow-all` 或 `--deny-all` 扩展或覆盖）：

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

跨 Tier 0 与 Tier 1 AOT 的完整 CLI 权限语法见 [脚本模式 — 使用权限沙箱隔离脚本](../getting-started/script-mode.md#frontmatter)。

在库层级上，`core.shell.permissions.parse_frontmatter` 与 `bootstrap_from_file` 也会将 `// !@permission(...)` 指令解析为可直接检查的 `PermissionSet` / `ShellContext`（`check_run`、`check_fs_read`、`check_fs_write`、`check_net`、`check_env`）：

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## 作用域 `ShellContext` 与使用 Mock 进行测试 {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` 维护一个线程安全的 `ShellContext` 栈（包含工作目录、增量环境变量覆盖、Shell 方言、权限与 `MockLayer`），`sh`、`sh_check`、`run`、`sh_with_cancel`、`run_with_cancel` 以及 `sh#"..."` 字面量会自动读取该栈：

- **同步作用域**：`with_shell_context(ctx, || { ... })` 压入 `ctx`，运行闭包，并在返回或展开时恢复先前的上下文。
- **RAII 守卫（非常适合 `async fn`）**：`let _guard = ShellContextGuard.enter(ctx);` 压入 `ctx`，并在 `_guard` 丢弃时自动弹出（或通过 `guard.release()` 提前释放）。随时可通过 `current_shell_context()` 读取活动快照。
- **显式按调用分发器**：`run_in(&ctx, program, args)`、`sh_in(&ctx, &cmd)`、`sh_check_in(&ctx, &cmd)`、`run_with_cancel_in`、`sh_with_cancel_in` 以及 `ShellCommand.{run_in, run_check_in}` 在显式的 `&ShellContext` 下执行，不会触动环境栈——非常适合 `nursery` 中的并发任务。
- **绑定 `Executor`**：`Executor.new().with_context(ctx)` 将一个 `ShellContext` 直接附加到执行器的超时、重试与取消流水线上。

构造预设响应 `ShellContext.mock([...])`，以便在不派生真实进程的情况下对 Shell 逻辑进行密封测试：

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. 通过 RAII 守卫使用作用域环境上下文（拦截 sh#"..." / sh_check）：
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. 显式按调用分发（零环境状态修改）：
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. 绑定到 mock 上下文的 Executor：
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

使用 `ShellContext.for_tests()` 可获得搭配 `PermissionSet.deny_all()` 的严格空 mock 层，使用 `cd(&path)` / `set_env(&key, &val)` 则可从 `current_shell_context()` 派生修改后的上下文。匹配优先级（精确匹配 → 子串 → `"*"` 通配符）以及 `recorded_calls()` 详见 [stdlib → shell（`MockLayer`）](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)。

## 延伸阅读 {#see-also}

- [stdlib → shell](../stdlib/shell.md) — 完整 API 参考
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — 实现源码
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — 类型检查覆盖范围
