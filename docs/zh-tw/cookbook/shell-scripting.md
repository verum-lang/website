---
title: Shell 指令碼撰寫
description: "具備型別安全跳脫、結構化並行、具型別命令 DSL 與驗證機制的生產級 Shell 指令碼。"
locale: "zh-tw"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/zh-tw/docs/cookbook/shell-scripting"
---

# Shell 指令碼撰寫 {#shell-scripting}

Verum 的 Shell 指令碼框架（`core/shell/`）以完整具型別且可驗證的執行期，取代臨時拼湊的 `bash` 或 `zx` 風格指令碼，能從單行一次性任務一路擴展至長時間執行的背景服務（daemon）。以下所有範例皆假設已匯入單一模組：

```verum
mount core.shell.*;
```

這會將執行器（`run`、`sh`、`Executor`）、結構化並行輔助函式（`background`、`parallel`、`parallel_bounded`、`fail_fast`、`fanout`）、串流處理（`stream_lines`）、具型別命令 DSL（`git`、`docker`、`kubectl`）、內建函式（`cp`、`which`、`mkdir_p`）、互動式提示（`input`、`confirm`、`password`）、進度指示器（`Progress`、`Spinner`），以及精化型別組態輔助函式帶入作用域。

完整 API 參考請參閱
[stdlib → shell](../stdlib/shell.md)。

## 快速入門 {#quick-start}

使用 `Escaper.posix` 安全地針對 POSIX Shell 跳脫不受信任的引數，並透過 `validate_sh` 驗證命令語法：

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

## 選擇 Shell 執行 API {#choosing-a-shell-api}

| 需求 | API | 是否自動跳脫？ | 備註 |
|---|---|---|---|
| 帶插值變數的快速命令 | `sh#"cmd ${arg}".run_check().await?` | 是（`ShellEscape`） | 預設首選；結束碼非零時失敗 |
| 檢視結束碼且不在非零時失敗 | `sh#"cmd ${arg}".run().await` | 是（`ShellEscape`） | 直接回傳包含 `code()`、`success()`、`text()`、`stderr()` 的 `ShellResult` |
| 逐行串流處理大型標準輸出 | `stream_lines(cmd)` | 是 | 適用於日誌追蹤或大型管線的常數記憶體串流 |
| 以程式控制引數、環境變數、逾時與重試 | `Executor` / `Pipeline` | 是（argv 串列） | 最適合可重複使用的程式庫與結構化管線 |
| 具型別子命令建構器 | `core.shell.dsl.{git, docker, kubectl}` | 是 | 針對常見 CLI 工具提供具型別旗標與結構化輸出 |

## 具自動跳脫的標籤字面值派發 {#tagged-literal-dispatch-with-auto-escape}

最基礎的原語是 `sh#"..."` 標籤字面值。字面值內的每一個 `${expr}` 都會自動通過 `ShellEscape` 協定處理，因此使用者資料無法逃逸出其引號包圍的形式：

`sh#"..."` 會建構一個 `ShellCommand` 值 — 已自動跳脫，但尚未執行。實際執行它是一個獨立且明確的步驟（`.run()` 或 `.run_check()`，兩者皆為 `async`），會讀取目前作用中的執行緒區域 `ShellContext`（`core.shell.context.current_shell_context()`，或透過 `.run_in(&ctx)` / `.run_check_in(&ctx)` 傳入明確的上下文）：

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // 安全 — 即使 user_input 是 "'; rm -rf /" 亦然
    Result.Ok(())
}
```

當你確實需要拼接未經跳脫的 Shell 文字時（極為罕見且危險），請在 `unsafe` 區塊內使用 `$unsafe{...}`：

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## 快速範例 {#quick-recipes}

### 執行命令並擷取輸出 {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // 標準輸出，已去除前後空白
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### 透過多個命令管線串接 {#pipe-through-several-commands}

`Text` 沒有 `parse` 方法 — 型別轉換是呼叫**在目標型別上**的 `from_str` 協定，而非從來源字串鏈式呼叫：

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

### 將 JSON 輸出剖析為具型別的值 {#parse-json-output-into-a-typed-value}

標準程式庫中沒有通用的「將 JSON 文字剖析為型別 `T`」機制。標準程式庫中唯一將 JSON 轉為具型別值的協定（`JsonDeserialize<T>`）屬於 Weft 的 HTTP 請求主體提取器 — 它與 `Content-Type` 檢查及 HTTP 狀態碼綁定，無法用於任意文字。一般情況下可用的是 `core.encoding.json.parse`，它會回傳一個未具型別的 `JsonValue` 樹狀結構，供你手動走訪：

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

如果你的程式需要完整的 `Pod` 記錄而非僅僅計數，請逐欄位擴展上述 match 分支（`name` 使用 `JsonValue.JsonString`，`ready` 使用 `JsonValue.JsonBool`）；目前在 Weft 處理常式路徑之外，尚未提供自動衍生功能。

### 平行執行命令 {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### 串流處理長時間執行的輸出 {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

對於產生速度極快的來源，請使用具明確溢位原則的有界變體：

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

### 含寬限期的取消機制 {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

執行器會先發送 `SIGTERM`，最多等待 `5s` 讓程序優雅結束，接著再升級為 `SIGKILL` — 符合標準 Unix 終止慣例。

### 指數退避重試 {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## 具型別的命令 DSL {#typed-command-dsls}

對於頻繁呼叫的工具，建議優先使用代數命令型別，而非自由格式的 `sh#`。每個 DSL 都提供經精化型別約束的引數原子與 `render()` 方法。

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

無效的 URL 與 refspec 會在建構時即遭拒絕：

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — 違反精化條件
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

kubectl DSL 以 `KubeResource` 標記型別（`Pod`、`Deployment`、`K8sService`、`ConfigMap`、`Secret`、`Namespace`）進行參數化，由該標記型別提供資源名詞與權能旗標（`supports_logs()`、`supports_exec()`）：

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

轉譯 `KubectlCmd.Logs` 或 `KubectlCmd.Exec` 時，`render()` 會在執行期檢查 `R.supports_logs()` 與 `R.supports_exec()`，若針對不支援該操作的資源呼叫（例如 `KubectlCmd<ConfigMap>.Logs`），將會觸發 panic。

## 內建函式（無須產生子程序） {#built-ins-no-spawning}

常見檔案操作的純 Verum 實作。比每次呼叫都產生 `cp`/`rm`/`which` 子程序更快，且在各平台間具備完全一致的可攜性：

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## 精化型別組態設定 {#refinement-typed-configurations}

`core/shell/verify.vr` 提供可重複使用的精化原子。建構函式在遇到無效輸入時會回傳 `Err`。`NonEmpty.from_list` 接收一個擁有所有權的清單，若輸入為空則回報 `ShellError.SpawnFailed`。對於非空輸入，`first()` 會借用其第一個元素，而 `into_list()` 則依原始順序回傳所有元素。

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` 也會檢查服務名稱、版本、命名空間、manifest 副檔名與逾時設定。

## 互動式提示 {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## 進度指示器 {#progress-indicators}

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

從作用中執行期上的任務啟動旋轉指示器（spinner）。下載任務可保留回傳的控制代碼，直到完成事件發生為止。將停止用的 future 回傳給排程器，即可在動畫停止後印出最終位元組數。捨棄（drop）該控制代碼會取消動畫並清除該行。

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## 權限（Frontmatter） {#permissions-frontmatter}

對於透過 `verum` 或 `verum run` 執行的獨立 Verum 指令碼，可在 `// /// script` TOML 中繼資料區塊中宣告強制執行的權能授權（並使用 `--allow`、`--allow-all` 或 `--deny-all` 覆寫或擴充）：

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

關於 Tier 0 與 Tier 1 AOT 下完整的 CLI 權限語法，請參閱[指令碼模式 — 使用權限沙箱化指令碼](../getting-started/script-mode.md#frontmatter)。

在程式庫層級，`core.shell.permissions.parse_frontmatter` 與 `bootstrap_from_file` 也會將 `// !@permission(...)` 指示詞剖析為 `PermissionSet` / `ShellContext`，供你直接檢查（`check_run`、`check_fs_read`、`check_fs_write`、`check_net`、`check_env`）：

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## 作用域 `ShellContext` 與使用模擬進行測試 {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` 維護了一個執行緒安全的 `ShellContext` 堆疊（工作目錄、附加環境覆寫、Shell 方言、權限與 `MockLayer`），由 `sh`、`sh_check`、`run`、`sh_with_cancel`、`run_with_cancel` 與 `sh#"..."` 字面值自動讀取：

- **同步作用域**：`with_shell_context(ctx, || { ... })` 會推入 `ctx`、執行閉包，並在回傳或展開時還原先前的上下文。
- **RAII 守衛（最適合 `async fn`）**：`let _guard = ShellContextGuard.enter(ctx);` 會推入 `ctx`，並在 `_guard` 卸除時自動彈出（或透過 `guard.release()` 提前釋放）。可隨時透過 `current_shell_context()` 讀取目前的作用中快照。
- **明確的逐次呼叫派發器**：`run_in(&ctx, program, args)`、`sh_in(&ctx, &cmd)`、`sh_check_in(&ctx, &cmd)`、`run_with_cancel_in`、`sh_with_cancel_in` 與 `ShellCommand.{run_in, run_check_in}` 會在明確的 `&ShellContext` 下執行，而不觸及環境堆疊 — 非常適合 `nursery` 中的並行任務。
- **繫結的 `Executor`**：`Executor.new().with_context(ctx)` 會將 `ShellContext` 直接附加至執行器的逾時、重試與取消管線。

建構預設好的 `ShellContext.mock([...])` 回應，即可在不產生真實子程序的情況下以隔離方式測試 Shell 邏輯：

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. 透過 RAII 守衛設定作用域環境上下文（攔截 sh#"..." / sh_check）：
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. 明確逐次呼叫派發（完全不更動環境堆疊）：
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. 繫結至模擬上下文的 Executor：
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

使用 `ShellContext.for_tests()` 可取得搭配 `PermissionSet.deny_all()` 的嚴格空模擬層，並使用 `cd(&path)` / `set_env(&key, &val)` 從 `current_shell_context()` 衍生修改後的上下文。關於比對優先順序（精確 → 子字串 → `"*"` 萬用字元）與 `recorded_calls()`，請參閱[stdlib → shell (`MockLayer`)](../stdlib/shell.md#8-mocklayer-testable-shell-scripts)。

## 延伸閱讀 {#see-also}

- [stdlib → shell](../stdlib/shell.md) — 完整 API 參考
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — 實作原始碼
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — 型別檢查涵蓋範圍
