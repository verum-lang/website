---
title: "シェルスクリプト"
description: "型安全なエスケープ、構造化並行性、型付きコマンド DSL、および検証を備えたプロダクション品質のシェルスクリプト。"
locale: "ja"
canonicalId: "cookbook/shell-scripting"
canonicalSha256: "369df744df8dbdee"
slug: "/ja/docs/cookbook/shell-scripting"
---

# シェルスクリプト {#shell-scripting}

Verum のシェルスクリプトフレームワーク（`core/shell/`）は、その場しのぎの `bash` や `zx` 風スクリプトを、単発のワンライナーから長時間稼働するデーモンまで対応できる完全に型付け・検証可能なランタイムへと置き換えます。以下はすべて次の単一インポートを前提としています。

```verum
mount core.shell.*;
```

これにより、エグゼキュータ（`run`、`sh`、`Executor`）、構造化並行性ヘルパー（`background`、`parallel`、`parallel_bounded`、`fail_fast`、`fanout`）、ストリーミング（`stream_lines`）、型付きコマンド DSL（`git`、`docker`、`kubectl`）、組み込み関数（`cp`、`which`、`mkdir_p`）、対話プロンプト（`input`、`confirm`、`password`）、進捗インジケータ（`Progress`、`Spinner`）、および篩型付き設定ヘルパーがスコープに導入されます。

完全な API リファレンスについては [stdlib → shell](../stdlib/shell.md) を参照してください。

## クイックスタート {#quick-start}

信頼できない引数を `Escaper.posix` で POSIX シェル向けに安全にエスケープし、`validate_sh` でコマンド構文を検証します：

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

## シェル実行 API の選び方 {#choosing-a-shell-api}

| 用途 | API | 自動エスケープ | 備考 |
|---|---|---|---|
| 変数を埋め込んだ簡単なコマンド実行 | `sh#"cmd ${arg}".run_check().await?` | あり（`ShellEscape`） | デフォルトの選択肢。終了コードが非ゼロの場合は失敗 |
| 非ゼロ終了でも失敗させずに終了コードを検査 | `sh#"cmd ${arg}".run().await` | あり（`ShellEscape`） | `code()`、`success()`、`text()`、`stderr()` を持つ `ShellResult` を直接返す |
| 大きな標準出力を 1 行ずつストリーミング | `stream_lines(cmd)` | あり | ログの末尾監視や大きなパイプでも定数メモリで動作 |
| プログラム的な引数、環境変数、タイムアウト、リトライ | `Executor` / `Pipeline` | あり（argv リスト） | 再利用可能なライブラリや構造化されたパイプラインに最適 |
| 型付きサブコマンドビルダー | `core.shell.dsl.{git, docker, kubectl}` | あり | 一般的な CLI ツール向けの型付きフラグと構造化出力 |

## 自動エスケープ付きタグ付きリテラルによるディスパッチ {#tagged-literal-dispatch-with-auto-escape}

基本プリミティブは `sh#"..."` タグ付きリテラルです。リテラル内のすべての `${expr}` は自動的に `ShellEscape` プロトコルを通過するため、ユーザーデータがクォートされた形式から抜け出すことはできません。

`sh#"..."` は自動エスケープ済みの `ShellCommand` 値を構築しますが、この時点ではまだ実行されません。実行は後続のすべての例と同様に、明示的な別ステップ（`.run()` または `.run_check()`、いずれも `async`）として行われ、アクティブなスレッドローカル `ShellContext`（`core.shell.context.current_shell_context()`、または `.run_in(&ctx)` / `.run_check_in(&ctx)` で明示的にコンテキストを指定）を読み取ります：

```verum
async fn greet(user_input: &Text) -> Result<(), ShellError> {
    sh#"echo ${user_input}".run_check().await?;     // user_input が "'; rm -rf /" であっても安全
    Result.Ok(())
}
```

エスケープされていない生のシェルテキストを本当に埋め込みたい場合（稀で危険なケース）は、`unsafe` ブロック内で `$unsafe{...}` を使用します。

```verum
async fn tail_service_errors() -> Result<(), ShellError> {
    let raw_pipeline: Text = "grep error | head -10";
    unsafe {
        sh#"journalctl -u myservice | $unsafe{raw_pipeline}".run_check().await?;
    }
    Result.Ok(())
}
```

## クイックレシピ {#quick-recipes}

### コマンドを実行して出力を取得する {#run-a-command-and-capture-output}

```verum
async fn show_current_commit() -> Result<(), ShellError> {
    let result = sh#"git rev-parse --short HEAD".run_check().await?;
    let hash: Text = result.text();      // stdout（前後の空白を除去済み）
    print(f"current commit: {hash}");
    Result.Ok(())
}
```

### 複数のコマンドをパイプでつなぐ {#pipe-through-several-commands}

`Text` には `parse` メソッドがありません。変換は元の文字列からメソッドチェーンするのではなく、**変換先の型に対して** `from_str` プロトコルを呼び出して行います。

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

### JSON 出力を型付きの値へパースする {#parse-json-output-into-a-typed-value}

汎用の「JSON テキストを型 `T` としてパースする」機能は存在しません。標準ライブラリにある型付き JSON から値へのプロトコル（`JsonDeserialize<T>`）は Weft の HTTP リクエストボディ抽出器に属するものであり、`Content-Type` チェックや HTTP ステータスコードと結び付いているため、任意のテキストには使用できません。汎用的に利用できるのは `core.encoding.json.parse` であり、これは手作業で走査する型なし `JsonValue` ツリーを返します。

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

カウントだけでなく完全な `Pod` レコードが必要な場合は、上記の `match` アームをフィールドごとに拡張してください（`name` には `JsonValue.JsonString`、`ready` には `JsonValue.JsonBool`）。現時点では、Weft ハンドラ経路以外でこれを自動生成する derive はありません。

### コマンドを並列実行する {#run-commands-in-parallel}

```verum
async fn ci() {
    nursery(on_error: fail_fast) {
        spawn sh#"cargo test".run_check();
        spawn sh#"cargo clippy -- -D warnings".run_check();
        spawn sh#"verum check core/".run_check();
    };
}
```

### 長時間実行される出力をストリーミングする {#stream-long-running-output}

```verum
async fn tail_logs() -> Result<(), ShellError> {
    for await line in stream_lines(&"journalctl -u myservice -f") {
        let line = line?;
        if line.contains("FATAL") { alert(&line).await; }
    }
    Result.Ok(())
}
```

非常に高速なプロデューサに対しては、明示的なオーバーフローポリシーを指定できる有界バリアントを使用します。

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

### 猶予期間付きキャンセル {#cancellation-with-grace-period}

```verum
let token = CancellationToken.with_timeout(dur#"30s");
match sh_with_cancel(&"./long-task.sh", &token, dur#"5s").await {
    Result.Ok(r)  => print(r.text()),
    Result.Err(ShellError.Cancelled { reason, .. }) => print(f"stopped: {reason}"),
    Result.Err(e) => die(&f"{e}", 1),
}
```

エグゼキュータは最初に `SIGTERM` を送信し、優雅な終了を最大 `5s` 待機したあと、`SIGKILL` にエスカレーションします。これは標準的な Unix のシャットダウン規約に従った動作です。

### 指数バックオフ付きリトライ {#retry-with-exponential-backoff}

```verum
let exec = Executor.new()
    .with_retry(ShellRetryPolicy.simple(5))
    .with_timeout(dur#"30s");
let result = exec.run_idempotent(&"./flaky-deploy.sh", []).await?;
```

## 型付きコマンド DSL {#typed-command-dsls}

頻繁に呼び出すツールには、自由形式の `sh#` よりも代数的コマンド型を優先して使用してください。各 DSL は篩型付きの引数アトムと `render()` メソッドを提供します。

### Git {#git}

```verum
let url = GitUrl.parse("https://github.com/user/repo.git")?;
git(GitCmd.Clone {
    url, dest: Maybe.Some(PathBuf.from("/tmp/work")),
    depth: Maybe.Some(1), branch: Maybe.Some(GitBranch.parse("main")?),
    recurse_submodules: false,
}).await?;
```

不正な URL や refspec は構築時点で拒否されます。

```verum
GitUrl.parse("'; rm -rf /")?;     // Err — 篩に違反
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

kubectl DSL は `KubeResource` マーカー型（`Pod`、`Deployment`、`K8sService`、`ConfigMap`、`Secret`、`Namespace`）でパラメータ化されており、これがリソース名詞とケイパビリティフラグ（`supports_logs()`、`supports_exec()`）を提供します：

```verum
let cmd: KubectlCmd<Pod> = KubectlCmd.Logs {
    pod: KubeName.parse("api-7d9f-xyz")?,
    namespace: Maybe.Some(KubeNamespace.parse("default")?),
    container: Maybe.None, follow: true, tail: Maybe.Some(100), since: Maybe.None,
};
kubectl(cmd).await?;
```

`KubectlCmd.Logs` または `KubectlCmd.Exec` をレンダリングする際、`render()` は実行時に `R.supports_logs()` と `R.supports_exec()` を検査し、その操作をサポートしないリソース（たとえば `KubectlCmd<ConfigMap>.Logs`）に対して呼び出された場合はパニックします。

## 組み込み関数（プロセス生成なし） {#built-ins-no-spawning}

一般的なファイル操作を純粋な Verum で実装したものです。呼び出しごとに `cp`/`rm`/`which` を起動するより高速であり、プラットフォーム間でも同じように移植性があります。

```verum
mkdir_p(&PathBuf.from("/tmp/out").as_path())?;
write_str(&PathBuf.from("/tmp/out/data.json").as_path(), &payload)?;
let exists = command_exists(&"git");
let path   = which(&"git");
```

## 篩型付きの設定 {#refinement-typed-configurations}

`core/shell/verify.vr` は再利用可能な篩アトムを提供します。不正な入力に対してコンストラクタは `Err` を返します。`NonEmpty.from_list` は所有されたリストを受け取り、空の入力に対しては `ShellError.SpawnFailed` を報告します。空でない入力に対しては、`first()` が先頭要素を借用し、`into_list()` が元の順序のまま要素リストを返します。

```verum
let services: List<Text> = ["api", "worker"];
let targets = NonEmpty.from_list(services)?;
let first = targets.first();
assert_eq(*first, "api");
let ordered = targets.into_list();
assert_eq(ordered[1], "worker");
```

`DeployConfig.parse` はさらにサービス名、バージョン、名前空間、マニフェスト拡張子、およびタイムアウトも検証します。

## 対話プロンプト {#interactive-prompts}

```verum
let name = input_required(&"Project name: ");
let template = select(&"Template:", &[
    ("CLI App", "cli"),
    ("Web Service", "web"),
]);
if !confirm(&f"Create {name} ({template})?") { exit(0); }
let token = password(&"GitHub token: ");
```

## 進捗インジケータ {#progress-indicators}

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

アクティブなランタイム上のタスクからスピナーを開始します。ダウンロード処理では完了イベントまで返されたハンドルを保持できます。アニメーション停止後に最終的なバイト数を出力するには、停止用の future をスケジューラに返します。ハンドルをドロップするとアニメーションがキャンセルされ、行がクリアされます。

```verum
mount core.shell.progress.{Spinner, SpinnerStop};

fn download_started() -> Spinner {
    Spinner.start("Downloading")
}

fn download_finished(spinner: Spinner, bytes: Int) -> SpinnerStop {
    spinner.stop(f"Received {bytes} bytes")
}
```

## パーミッション（フロントマター） {#permissions-frontmatter}

`verum` または `verum run` で実行する単体 Verum スクリプトでは、`// /// script` TOML メタデータブロックに強制適用される権限を宣言します（`--allow`、`--allow-all`、`--deny-all` で追加または上書きできます）。

```verum
#!/usr/bin/env verum
// /// script
// permissions = ["run=git,kubectl", "fs:read=/etc/kube", "net=api.github.com:443"]
// ///

mount core.shell.*;

let status = sh#"git status".run_check().await?;
print(status.text());
```

Tier 0 と Tier 1 AOT にまたがる CLI 権限の完全な文法は [スクリプトモード — 権限によるサンドボックス](../getting-started/script-mode.md#frontmatter) を参照してください。

ライブラリレベルでは、`core.shell.permissions.parse_frontmatter` と `bootstrap_from_file` を使って `// !@permission(...)` ディレクティブを `PermissionSet` / `ShellContext` として解析し、直接検査することもできます（`check_run`、`check_fs_read`、`check_fs_write`、`check_net`、`check_env`）。

```verum
// !@permission(run: ["git", "kubectl"])
// !@permission(fs_read: ["/etc/kube/*"])
// !@permission(net: ["api.github.com:443"])

mount core.shell.*;

fn load_shell_policy() -> Result<ShellContext, ShellError> {
    bootstrap_from_file(&PathBuf.from("script.vr").as_path())
}
```

## スコープ付き `ShellContext` とモックによるテスト {#scoped-shellcontext-and-testing-with-mocks}

`core.shell.context` は、`sh`、`sh_check`、`run`、`sh_with_cancel`、`run_with_cancel`、および `sh#"..."` リテラルによって自動的に読み取られる `ShellContext` 値（作業ディレクトリ、追加的環境変数上書き、シェル方言、パーミッション、および `MockLayer`）のスレッドセーフなスタックを管理します：

- **同期スコープ**: `with_shell_context(ctx, || { ... })` は `ctx` をプッシュし、クロージャを実行して、リターンまたはアンワインド時に以前のコンテキストを復元します。
- **RAII ガード（`async fn` に最適）**: `let _guard = ShellContextGuard.enter(ctx);` は `ctx` をプッシュし、`_guard` がドロップされたとき（または `guard.release()` によって早期に）自動的にポップします。アクティブなスナップショットはいつでも `current_shell_context()` で読み取れます。
- **明示的な呼び出し単位ディスパッチャ**: `run_in(&ctx, program, args)`、`sh_in(&ctx, &cmd)`、`sh_check_in(&ctx, &cmd)`、`run_with_cancel_in`、`sh_with_cancel_in`、および `ShellCommand.{run_in, run_check_in}` は、環境スタックに触れることなく明示的な `&ShellContext` の下で実行されるため、`nursery` 内の並行タスクに最適です。
- **バインドされた `Executor`**: `Executor.new().with_context(ctx)` は `ShellContext` をエグゼキュータのタイムアウト、リトライ、およびキャンセルパイプラインに直接アタッチします。

実際のプロセスを起動せずにシェルロジックを独立してテストするには、固定応答 `ShellContext.mock([...])` を構築します：

```verum
@test
async fn mock_context_intercepts_commands() {
    let ctx = ShellContext.mock([
        MockResponse.success("kubectl apply -f deploy.yaml", "created"),
        MockResponse.success("kubectl rollout status", "rolled out"),
    ]);

    // 1. RAII ガードによるスコープ付き環境コンテキスト（sh#"..." / sh_check をインターセプト）:
    {
        let _guard = ShellContextGuard.enter(ctx.clone());
        let out = sh#"kubectl apply -f deploy.yaml".run_check().await.unwrap();
        assert_eq(out.text(), "created");
    }

    // 2. 明示的な呼び出し単位ディスパッチ（環境変更なし）:
    let direct = sh_check_in(&ctx, &"kubectl rollout status").await.unwrap();
    assert_eq(direct.text(), "rolled out");

    // 3. モックコンテキストにバインドされた Executor:
    let exec = Executor.new().with_context(ctx);
    let via_exec = exec.sh(&"kubectl apply -f deploy.yaml").await.unwrap();
    assert_eq(via_exec.text(), "created");
}
```

`PermissionSet.deny_all()` と組み合わされた厳格な空モックレイヤーには `ShellContext.for_tests()` を使用し、`current_shell_context()` から変更済みコンテキストを派生させるには `cd(&path)` / `set_env(&key, &val)` を使用してください。マッチングの優先順位（完全一致 → 部分文字列 → `"*"` ワイルドカード）および `recorded_calls()` については、[stdlib → shell（`MockLayer`）](../stdlib/shell.md#8-mocklayer-testable-shell-scripts) を参照してください。

## 関連項目 {#see-also}

- [stdlib → shell](../stdlib/shell.md) — 完全な API リファレンス
- [`core/shell/`](https://github.com/verum-lang/verum/tree/main/core/shell) — 実装
- [`vcs/specs/L2-standard/shell/`](https://github.com/verum-lang/verum/tree/main/vcs/specs/L2-standard/shell) — 型チェックのカバレッジ
