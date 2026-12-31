---
sidebar_position: 26
title: "core.shell — 型付きシェルスクリプト"
description: "Verum の型付きシェルスクリプトフレームワーク — sh#\"...\" ShellCommand リテラル、リトライ・タイムアウト・キャンセル対応の Executor、Pipeline と Transducer の合成、GitCmd/DockerCmd/KubectlCmd DSL、CBGR 管理 FD とロック、純粋組み込み関数、テキストユーティリティ、プロンプト、プログレス、シグナル、およびスクリプトヘルパー。"
status: partial
status_detail: "インタプリタ適合性テストは core.shell.escape（complete）および core-tests/shell の部分的スイート（command、context、permissions、result、signal、builtins、glob、pipeline、progress、resources、script、text_utils、transducer、verify、watch、dsl.git、dsl.docker、および dsl.kubectl）で合格しています。executor、jobs、stream、および残りのランタイム／対話型サブモジュールは未検証のままです。スコープ付き ShellContext DI ディスパッチは core.shell.exec、ShellCommand、および Executor に配線されています。"
slug: "/ja/docs/stdlib/shell"
locale: "ja"
canonicalId: "stdlib/shell"
canonicalSha256: "792269478821e78a"
---

# `core.shell` — 型付きシェルスクリプト {#core-shell-typed-shell-scripting}

**レイヤー:** Ring 5（`domain`） · **マウント:** `mount core.shell.*;`

`core.shell` は Verum のシェルスクリプトフレームワークです。シェルの使い勝手（`sh#"..."` タグ付きリテラル、パイプライン、glob、ファイルウォッチャ、プロンプト、シグナル、およびプロセス内ファイル／テキスト組み込み関数）とシステム言語としての保証（自動エスケープされるコマンド補間、型付き `ShellResult` / `ShellError` 値、CBGR で管理されるアフィン OS リソース（`ShellFd`、`TempFile`、`FileLock`）、ケイパビリティポリシー（`PermissionSet`）、および `git`、`docker`、`kubectl` 向けの型付きコマンド DSL）を組み合わせています。

プロセスやファイルをオーケストレーションする自動化・ビルド・デプロイ・DevOps スクリプトには `core.shell` を選択してください。複雑なフラグ・サブコマンド引数インターフェースを設計する場合は [`core.cli`](./cli.md) を、Verum ホストアプリケーション内に実行時スクリプトインタプリタを組み込む場合は [`core.script`](./script.md) を選択してください。

### シェルインターフェースの選択 {#choosing-a-shell-interface}

| インターフェース | 例 | 最適な用途 |
|---|---|---|
| **`sh#"..."` タグ付きリテラル** | `sh#"rg ${pat} src".run_check().await?` | 自動シェルインジェクションエスケープを備えた簡潔なコマンド実行 |
| **`run` / `run_check` / `sh_with_cancel`** | `core.shell.exec` | 明示的なキャンセルと終了ステータスチェックを伴う直接的なプロセス実行 |
| **`Executor` + `ShellRetryPolicy`** | `Executor.new().with_retry(...).with_timeout(dur#"30s")` | リトライ、バックオフ、タイムアウトが必要な不安定なネットワーク / CI ステップ |
| **`Pipeline` + トランスデューサ** | `pipeline(...).pipe(...).run()` | 多段コマンドとインプロセス行変換のインターリーブ処理 |
| **型付き DSL（`git`、`docker`、`kubectl`）** | `core.shell.dsl.*` | 不正な引数を早期に弾く篩付き入力（`GitUrl`、`DockerImage`、`KubeName`） |
| **純粋組み込み関数** | `core.shell.builtins`（`cp`、`mkdir_p`、`cat`、`which`） | 外部バイナリを起動しないクロスプラットフォームなファイル / パス操作 |

## クイックスタート {#quick-start}

### 純粋なコマンドエスケープとテキストユーティリティ（プロセス起動なしで実行可能） {#pure-shell-helpers}

外部プロセスを一切起動せず、安全にクォートされたコマンドの構築や行のフィルタリング・重複排除をすべてプロセス内で完結させます。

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

### 外部コマンドと glob の実行（`async`） {#async-shell-commands}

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

## モジュール構成 {#module-layout}

`mount core.shell.*;` はすべてのサブモジュールから主要な API サーフェスを再エクスポートします：

| サブモジュール | 主なエクスポート |
| --- | --- |
| `core.shell.command` | `ShellCommand`（`sh#"..."` リテラルの値型） |
| `core.shell.exec` | `sh`、`sh_check`、`sh_with_cancel`、`run`、`run_with_cancel`、`sh_in`、`sh_check_in`、`sh_with_cancel_in`、`run_in`、`run_with_cancel_in` |
| `core.shell.executor` | `Executor`、`ShellRetryPolicy` |
| `core.shell.result` | `ShellResult`、`ShellError`（`core.shell.*` により再エクスポート）；`ExitStatus` と `ShellLinesIter` は `core.shell.result` から直接マウント |
| `core.shell.escape` | `ShellFlavour`、`ShellEscape`、`ShellRaw`、`Escaper`、`default_flavour`、`shell_join`、`shell_join_for`、`validate_sh` |
| `core.shell.context` | `ShellContext`、`ShellContextGuard`、`MockLayer`、`MockResponse`、`current_shell_context`、`push_shell_context`、`pop_shell_context`、`set_shell_context`、`reset_shell_context`、`with_shell_context`、`cd`、`set_env`、`cwd` |
| `core.shell.permissions` | `PermissionSet`、`PermissionKind`、`parse_frontmatter` |
| `core.shell.pipeline` | `Pipeline<A, B>`、`PipelineStage`、`pipeline` |
| `core.shell.transducer` | `mapping`、`filtering`、`taking`、`dropping`、`taking_while`、`dropping_while`、`dedup_consecutive`、`flat_mapping`、`tap`、`compose`、`compose3`、`identity`、`list_appender`、`counter`、`drain`、`transduce_list`、`transduce_into`、`transduce_stateful`（加えて `core.base.iterator` からの `Reducer`、`ReduceResult`、`Transducer`、`StatefulTransducer`） |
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

## コマンド実行（`core.shell.exec`、`core.shell.command`、`core.shell.executor`） {#command-execution-core-shell-exec-core-shell-command-core-shell-executor}

### コア実行関数 {#core-executor-functions}

標準のディスパッチャはスコープ付きコンテキストスタック（`current_shell_context()`）からアクティブな `ShellContext` を解決します。対応する `*_in` 関数は環境状態を変更せずに明示的な `&ShellContext` を受け取ります：

| 関数 | 戻り値型 | 振る舞い |
| --- | --- | --- |
| `sh(&command).await` / `sh_in(&ctx, &command).await` | `ShellResult` | `<shell> -c` 経由でコマンドテキストを実行し、stdout、stderr、終了ステータスを捕捉します。ディスパッチエラー時は終了コード `255` の合成結果を生成します。 |
| `sh_check(&command).await` / `sh_check_in(&ctx, &command).await` | `Result<ShellResult, ShellError>` | `<shell> -c` 経由でコマンドテキストを実行し、ディスパッチエラーを `Result.Err` として返します。終了した子プロセスは終了ステータスを保持します（非ゼロ終了を拒否するには `.ok()?` を呼び出します）。 |
| `run(&program, args).await` / `run_in(&ctx, &program, args).await` | `Result<ShellResult, ShellError>` | シェル解釈を行わずに `args: List<Text>` を渡して直接 exec します。 |
| `sh_with_cancel(&command, &token, grace).await` / `sh_with_cancel_in(&ctx, &command, &token, grace).await` | `Result<ShellResult, ShellError>` | キャンセル可能なシェル実行。`SIGTERM` を送信し、`grace: Duration`（`Duration.zero()` はデフォルト 5 秒）経過後に `SIGKILL` を送信します。 |
| `run_with_cancel(&program, args, &token, grace).await` / `run_with_cancel_in(&ctx, &program, args, &token, grace).await` | `Result<ShellResult, ShellError>` | 同一の猶予時間終了処理を伴うキャンセル可能な直接 exec。 |

### `ShellResult` と `ShellError`（`core.shell.result`） {#shellresult-and-shellerror-core-shell-result}

`ShellResult` は生の stdout および stderr バイト列を保持します（UTF-8 デコードはオプトインです）：`.stdout()`、`.text()`（トリム済み）、`.lines()`、`.stderr()`、`.bytes()`、`.code()`、`.success()`、`.is_empty()`、`.elapsed()`、`.command_text()`、`.ok()`（非ゼロ終了を `ShellError.NonZeroExit` に変換）、および `ShellLinesIter`（これ自体も `Iterator` と `IntoIterator` の両方を実装）を介した stdout 行に対する `IntoIterator`。

すべての `ShellError` バリアントは公開 `command: Text` フィールド（`.command(&self) -> &Text` でも読み取り可能）を公開し、`Display`、`Debug`、`Clone`、`PartialEq`、`Eq`、および `Send` を実装しています（`NonZeroExit` は `command`、`status.code()`、および `stderr` を比較します）：

| `ShellError` バリアント | 追加の公開フィールド |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### `ShellCommand` と `sh#"..."` タグ付きリテラル（`core.shell.command`） {#shellcommand-and-sh-tagged-literals-core-shell-command}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` は即座に実行することなく値セマンティクスを持つ `ShellCommand` を構築します。すべての `${expr}` 補間は `ShellEscape` を通じて自動的にエスケープされ、補間されたデータは単一の安全なシェルトークンになります。クォートなしの生の展開には `unsafe` ブロック内の `$unsafe{expr}` が必要です。

| `ShellCommand` のメソッド | シグネチャ | 振る舞い |
| --- | --- | --- |
| `new` | `fn(text: Text) -> ShellCommand` | すでにエスケープ済みのコマンドテキストをラップします |
| `as_text` | `fn(&self) -> &Text` | 診断用に捕捉されたコマンドテキストを借用します |
| `run` | `async fn(&self) -> ShellResult` | アクティブな `ShellContext` の下で `sh` 経由で実行します |
| `run_in` | `async fn(&self, ctx: &ShellContext) -> ShellResult` | 明示的な `ShellContext` の下で `sh_in` 経由で実行します |
| `run_check` | `async fn(&self) -> Result<ShellResult, ShellError>` | アクティブな `ShellContext` の下で `sh_check` 経由で実行します |
| `run_check_in` | `async fn(&self, ctx: &ShellContext) -> Result<ShellResult, ShellError>` | 明示的な `ShellContext` の下で `sh_check_in` 経由で実行します |
| `run_with_cancel` | `async fn(&self, token: &CancellationToken, grace: Duration) -> Result<ShellResult, ShellError>` | `sh_with_cancel` 経由で実行します |
| `run_with_timeout` | `async fn(&self, after: Duration) -> Result<ShellResult, ShellError>` | `after` 経過後に 5 秒の猶予でキャンセルします |
| `stream_lines` | `async fn*(&self) -> Result<Text, ShellError>` | stdout 行を順次生成する非同期ジェネレータ |
| `stream_lines_bounded` | `async fn(&self, config: StreamConfig) -> Result<LineStream, ShellError>` | バックプレッシャー対応の `LineStream` |
| `pipe_to` | `fn(self, other: ShellCommand) -> ShellCommand` | 単一シェル呼び出し内で `self \| other` として結合します |
| `merge_stderr` | `fn(self) -> ShellCommand` | `2>&1` を付加します |
| `redirect_stdout` | `fn(self, path: Text) -> ShellCommand` | `> path` を付加します（`path` のエスケープは呼び出し側の責任） |

### `Executor` とリトライ（`core.shell.executor`） {#executor-and-retries-core-shell-executor}

`Executor` はイミュータブルなビルダーです（`new`、`with_timeout`、`with_retry`、`with_cancel`、`with_context`、`with_grace`、`sh`、`run`、`run_idempotent`）。`with_context(ctx: ShellContext)` を呼び出すと明示的な `ShellContext` 上書きがバインドされ、`Executor.sh` および `Executor.run` は環境スタックを参照したり変更したりせずに `sh_with_cancel_in` / `run_with_cancel_in` を通じてディスパッチされます。省略された場合、`Executor` はアクティブな `ShellContext` スタックを読み取ります。リトライポリシーがない場合、`Executor.sh` および `Executor.run` は非ゼロ終了を含む完了した子プロセスのステータスを返します。`with_retry(policy)` を指定すると、試行回数が残っている間（`max_attempts` には初回試行が含まれます）、非ゼロ終了は `ShellError.NonZeroExit` に変換されて `policy.retry_on` に渡されます。

`ShellRetryPolicy` コンストラクタ：`simple(max)`（1 秒〜30 秒の指数フルジッター、および `PermissionDenied` 以外のすべてをリトライ）、`on_exit_codes(max, codes)`（500 ms〜15 秒ジッター）、および `custom(max, backoff, retry_on)`。

`with_timeout(duration)` は全試行とバックオフ待機を通じた 1 つの総デッドラインを強制し、`with_cancel(token)` は外部キャンセルをデッドラインと合成します。いずれかが発火するとリトライ待機に割り込み、アクティブな子プロセスを `ShellError.Cancelled` で終了させます。

## シェルエスケープ（`core.shell.escape`） {#shell-escaping-core-shell-escape}

`core.shell.escape` は 4 つのシェル方言にわたってシェルインジェクションを防止します：

| 型 / 関数 | サーフェス | 役割 |
| --- | --- | --- |
| `ShellFlavour` | `Posix`、`Fish`、`Cmd`、`PowerShell`（`Clone`、`PartialEq`、`Eq`、`Debug`）；`default_flavour()`（Linux/macOS では `Posix`、Windows では `Cmd`） | ターゲットシェルのクォート規則を選択 |
| `ShellEscape` | `fn shell_quote(&self, flavour: ShellFlavour) -> Text` を持つプロトコル。組み込み実装：`Text`、`Int`、`Bool`、`&T`、`List<T>`（スペース結合）、`Maybe<T>`（`None` では `""`）、`ShellRaw`。 | `sh#"..."` 内の `${expr}` に要求される境界 |
| `ShellRaw` | `ShellRaw.new(s: Text)`（`@unsafe_required`） | `$unsafe{...}` を支える逐語的・非クォートのオプトアウト |
| `Escaper` | `quote_for(&s, flavour)`、`posix(&s)`、`posix_safe_unquoted(&s)`、`single_quote(&s)`、`fish(&s)`、`powershell(&s)`、`cmd_exe(&s)` | 方言ごとのシングルパス純粋クォート処理 |
| `shell_join` / `shell_join_for` | `fn<T: ShellEscape>(&[T]) -> Text` / `(items, flavour)` | クォートされたトークンをスペースで結合 |
| `validate_sh` | `fn(s: &Text) -> Bool` | シングルクォート・ダブルクォートの対応と末尾バックスラッシュを検査 |

## 型付きパイプラインとトランスデューサ（`core.shell.pipeline`、`core.shell.transducer`） {#typed-pipelines-and-transducers-core-shell-pipeline-core-shell-transducer}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with(&"#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` は、交互に配置された `Command` ステージと行ステージ（`with_map`、`with_filter`、`with_take`、`with_drop`、`with_transducer`）を正確な宣言順で実行する `Pipeline<Text, Text>`（`len(&self) -> Int` がステージ数を報告）を返します。連続する `Command` ステージはシェルパイプで結合され、行ステージは宣言された位置で実行されて、ノンブロッキングのバックプレッシャ制御、早期終了（broken-pipe）処理、およびキャンセルサポートを伴いながら、変換された出力を後続コマンドの stdin へストリーミングします。コマンドのみのパイプラインは直接実行され、終了ステータス、stderr、および生のバイト列をそのまま保持します。

パイプラインは `run()`、`run_in(&ctx)`、`run_with_cancel(&token, grace)`、または `run_with_cancel_in(&ctx, &token, grace)` で実行します。アクティブまたは明示的な `ShellContext` の権限および環境境界がすべてのステージにわたって保持されます。

`core.shell.transducer` は `core.base.iterator.{Reducer, ReduceResult, Transducer, StatefulTransducer}` 上のシェル向けファクトリを提供します：

| カテゴリ | エクスポート |
| --- | --- |
| ステートレス演算子 | `mapping(f)`、`filtering(pred)`、`flat_mapping(f)`、`tap(f)`、`identity()` |
| ステートフル演算子 | `taking(n)`、`dropping(n)`、`taking_while(pred)`、`dropping_while(pred)`、`dedup_consecutive()` |
| 合成 | `compose(t1, t2)`、`compose3(t1, t2, t3)` |
| シンク | `list_appender()`、`counter(acc, item)`、`drain(acc, item)` |
| ドライバ | `transduce_list(xs, t)`、`transduce_into(xs, t, initial, sink)`、`transduce_stateful(xs, operation, &mut state, initial, sink)` |

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`transduce_into` は `xs` を順に消費し、ステージまたはシンクが `ReduceResult.Reduced(acc)` を返した時点で即座に停止します。ステートフルな畳み込みには、`StatefulTransducer.new(initial_state, operation)` と `let (mut state, operation) = stage.into_parts();` を組み合わせ、`operation` と `&mut state` を `transduce_stateful` に渡してください。

## 型付きコマンド DSL（`git`、`docker`、`kubectl`） {#typed-command-dsls-git-docker-kubectl}

3 つの DSL はすべて、検証済み篩アトム（`parse(Text) -> Result<T, ShellError>`）、`.render() -> Text` / `.render_for(ShellFlavour) -> Text` クォートレンダラ、および `sh_check` 経由でレンダリングとディスパッチを行うファーストクラスの非同期実行器（`git`、`docker`、`kubectl`）を備えた代数的直和型としてコマンドをモデル化しています。

### `core.shell.dsl.git` {#core-shell-dsl-git}

- **検証済みアトムと列挙型:** `GitUrl.parse`、`GitRefspec.parse`、`GitBranch.parse`、`ForceMode`（`Force`、`ForceWithLease`）、`GitLogFormat`（`Oneline`、`Short`、`Medium`、`Full`、`Custom(Text)`）。
- **`GitCmd` バリアント:** `Clone`、`Commit`、`Log`、`Push`、`Pull`、`Checkout`、`Status`、`Add`、`Diff`。
- **実行器:** `public async fn git(cmd: GitCmd) -> Result<ShellResult, ShellError>`。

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

- **検証済みアトムとヘルパー:** `DockerImage.parse`、`DockerTag.parse`、`PortMapping.tcp(host, container)` / `udp(...)`、`VolumeMount.rw(host, container)` / `ro(...)`。
- **`DockerCmd` バリアント:** `Build`、`Run`、`Push`、`Pull`、`Stop`、`Logs`。
- **実行器:** `public async fn docker(cmd: DockerCmd) -> Result<ShellResult, ShellError>`。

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

`KubectlCmd<R: KubeResource>` は `KubeResource` を実装するマーカー型によってコマンドをパラメータ化します：

| マーカー型 | `resource_name()` | `supports_logs()` | `supports_exec()` |
| --- | --- | --- | --- |
| `Pod` | `"pods"` | `true` | `true` |
| `Deployment` | `"deployments"` | `true` | `false` |
| `K8sService` | `"services"` | `false` | `false` |
| `ConfigMap` | `"configmaps"` | `false` | `false` |
| `Secret` | `"secrets"` | `false` | `false` |
| `Namespace` | `"namespaces"` | `false` | `false` |

- **検証済みアトムと列挙型:** `KubeName.parse`（DNS-1123 ラベル、63 文字以下）、`KubeNamespace.parse`、`KubeOutput`（`Wide`、`Json`、`Yaml`、`Name`、`Custom(Text)`）。
- **`KubectlCmd<R>` バリアント:** `Apply`、`Get`、`Describe`、`Delete`、`Logs`、`Exec`、`RolloutStatus`、`PortForward`。`supports_logs()` / `supports_exec()` が `false` であるリソースマーカーに対して `Logs` または `Exec` 上で `render` を呼び出すとパニックします。
- **実行器:** `public async fn kubectl<R: KubeResource>(cmd: KubectlCmd<R>) -> Result<ShellResult, ShellError>`。

```verum
mount core.shell.{KubectlCmd, KubeNamespace, KubeOutput, Pod, kubectl};

let pods = kubectl<Pod>(KubectlCmd.Get {
    name:           Maybe.None,
    namespace:      Maybe.Some(KubeNamespace.parse("prod")?),
    output:         KubeOutput.Wide,
    all_namespaces: false,
}).await?.ok()?;
```

## 純粋組み込み関数とファイルシステムユーティリティ（`builtins`、`glob`、`watch`） {#pure-built-ins-and-filesystem-utilities-builtins-glob-watch}

### 組み込みファイルおよび PATH 操作（`core.shell.builtins`） {#built-in-file-and-path-operations-core-shell-builtins}

`core.io.fs` と `core.base.env` 上の純粋 Verum 実装により、サブプロセスを生成することなく統一された `Result<..., ShellError>` エラーを返します：

| グループ | 関数 |
| --- | --- |
| コピー / 移動 / 削除 | `cp(from, to) -> Result<Int, ShellError>`、`mv(from, to)`（ボリューム跨ぎ時はコピー＋削除へフォールバック）、`rm(path)`、`rm_rf(path)`（パスがすでに存在しない場合も成功） |
| ディレクトリ | `mkdir(path)`、`mkdir_p(path)` |
| 読み取り / 書き込み | `cat(path) -> Result<Text, ShellError>`、`cat_bytes(path) -> Result<List<Byte>, ShellError>`、`write(path, &[Byte])`、`write_str(path, &Text)`、`append(path, &[Byte])` |
| クエリと PATH | `path_exists(path)`、`is_file(path)`、`is_dir(path)`、`which(&program) -> Maybe<PathBuf>`（Windows では `.exe`/`.cmd`/`.bat` も検査）、`command_exists(&program)` |
| 一時ヘルパー | `temp_dir() -> PathBuf`、`temp_file() -> Result<TempFile, ShellError>` |

### ファイルシステム glob（`core.shell.glob`） {#filesystem-globbing-core-shell-glob}

`glob_in(base, pattern, include_hidden)` は明示的なベースディレクトリ配下で辞書式順にソートされた `PathBuf` 値を返します。`glob`、`glob_files`、`glob_dirs`、および `glob_with_hidden` はプロセスの作業ディレクトリから動作します。`*` は単一のパスコンポーネント内に留まり、`**` はセパレータを跨ぎ、`?` は非セパレータ 1 バイトに一致し、`[abc]`/`[!abc]` は文字クラスに一致します。走査は実ディレクトリには入りますがシンボリックリンク経由の降下はスキップします。不正なパターンは `ShellError.SpawnFailed` を返します。

### パスの監視（`core.shell.watch`） {#watching-paths-core-shell-watch}

`watch(pattern)` は現在のディレクトリを 200 ms ごとにポーリングします。`watch_with(pattern, interval, filter)` は間隔と `WatchFilter`（`default()` は 100 ms デバウンス付きで初期一致をスキップ；`with_initial`、`with_debounce`、`with_pattern`）を設定します。`WatchEvent` には 4 つのバリアントがあります：`Created { path }`、`Modified { path, prev_mtime, new_mtime }`、`Deleted { path }`、`Renamed { path }`（すべて `.path()` を公開）。

アクティブな `AsyncRuntime` 内でウォッチャを開始し、`handle.receiver.recv_fut().await` または `handle.for_each(f).await` 経由でイベントを読み取り、`handle.job.kill().await` 経由で停止します。macOS では、`watch_native(pattern)` は `kqueue` を使用します（初期一致パスを購読し、`Modified` は `Maybe.None` タイムスタンプを運びます）。Linux ではネイティブ inotify のコンパイルは現在失敗し、Windows では `watch_native` はポーリングにフォールバックします。

## 純粋テキストユーティリティ（`core.shell.text_utils`） {#pure-text-utilities-core-shell-textutils}

`grep`、`sed`、`awk`、`sort`、`uniq`、および `wc` をサブプロセス生成なしで置き換えるプロセス内純粋代替群：

| 関数 / 型 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `grep` / `grep_i` / `grep_v` | `(&Text, &List<Text>) -> List<Text>` | 完全部分文字列、大文字・小文字無視、または反転行フィルタ |
| `grep_re` / `grep_capture` | `(&Regex, &List<Text>) -> List<Text>` | 正規表現行フィルタ / 一致行ごとの最初の一致抽出 |
| `sed_replace` / `sed_replace_re` | `(&Text, pattern/rx, &Text) -> Text` | リテラルまたは正規表現置換（`$1`、`$2` 後方参照をサポート） |
| `sed_each_line` | `(&List<Text>, &Text, &Text) -> List<Text>` | 行ごとのリテラル置換 |
| `awk_field` / `awk_field_sep` | `(&List<Text>, [sep,] n: Int) -> List<Text>` | 空白または明示的セパレータによる 0 始まりフィールド抽出（欠落時は `""`） |
| `sort` / `uniq` / `sort_unique` | `(&List<Text>) -> List<Text>` | 辞書式ソートおよび連続重複除去 |
| `wc` / `Counts` | `(&Text) -> Counts`（`public lines`、`public words`、`public bytes`；`Clone`、`PartialEq`、`Eq`、`Debug` を実装） | 行数、単語数、バイト数のカウント |
| `column_format` | `(&List<List<Text>>) -> Text` | 自動幅スペースパディング表形式フォーマッタ |
| `t_grep` / `t_sed` | `(Text [, Text]) -> Transducer<Text, Text>` | パイプライン互換のトランスデューサラッパー |

## CBGR 管理リソース（`core.shell.resources`） {#cbgr-managed-resources-core-shell-resources}

`ShellFd`、`TempFile`、および `FileLock` はドロップ時に OS ハンドルを自動的に解放する `affine` 型です。`SharedFd` は非同期タスク間での参照カウント共有を提供します。

| 型 | 主な API | ドロップ時の振る舞い |
| --- | --- | --- |
| `ShellFd` | `from_file(File)`、`unsafe from_raw(Int)`、`as_raw()`、`close()`、`is_closed()` | 基盤となる `File` 記述子を閉じます |
| `TempFile` | `new()`、`new_in(&PathBuf)`、`path()`、`file()`、`persist() -> PathBuf` | 永続化されていない限りハンドルを閉じてファイルを unlink します |
| `FileLock` | `lock_exclusive(&Path)`、`lock_shared(&Path)`、`try_lock_exclusive(&Path) -> Result<Maybe<FileLock>, ShellError>`、`release()`、`LockKind`（`Shared`、`Exclusive`） | アドバイザリファイル全体ロックを解放してファイルを閉じます |
| `SharedFd` | `new(ShellFd)`、固有メソッド `clone(&self) -> SharedFd`（`Clone` プロトコルではない）、`as_raw()`、`is_unique()` | 最後のクローンがドロップされたときに記述子を閉じます |

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    do_critical_work();
}  // ここでアドバイザリロックが自動的に解放される
```

## コンテキスト、権限、および `MockLayer`（`context`、`permissions`） {#context-permissions-and-mocklayer-context-permissions}

### `ShellContext`、スコープ付き DI スタック、および自由ヘルパー（`core.shell.context`） {#shellcontext-scoped-di-stack-and-free-helpers-core-shell-context}

`ShellContext` は作業ディレクトリ、追加的環境変数上書き、シェル方言、シェルバイナリ、`PermissionSet`、任意の `MockLayer`、`verbose`、および `dry_run` をカプセル化します：

- **コンストラクタ:** `ShellContext.default()`、`ShellContext.for_tests()`（厳格な空モック + `PermissionSet.deny_all()`）、`ShellContext.at(path)`、`ShellContext.mock(responses)`、`ShellContext.lenient_mock(responses)`。
- **チェーン可能なビルダー:** `with_cwd`、`with_env`、`with_flavour`、`with_shell`、`with_permissions`、`with_verbose`、`with_dry_run`。
- **解決ヘルパー:** `effective_cwd() -> Maybe<Text>`、`configure_command(&mut Command)`、`resolve_shell() -> Text`、`shell_command_flag() -> Text`。
- **自由ヘルパー:** `cwd() -> Maybe<Text>`、`cd(path: &Text) -> ShellContext`、`set_env(key: &Text, value: &Text) -> ShellContext` — それぞれ `current_shell_context()` を通じてアクティブな `ShellContext` を読み取り、プロセスグローバルな状態を変更することなく更新されたコピーを導出します。

`core.shell.context` は、`sh`、`sh_check`、`run`、`sh_with_cancel`、`run_with_cancel`、`ShellCommand.{run, run_check}`、`Executor`（`.with_context(...)` が設定されていない場合）、および `cwd` / `cd` / `set_env` によって参照されるスレッドセーフで `Mutex` 保護されたスコープ付き `ShellContext` スタックを維持します：

| 関数 / 型 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `current_shell_context` | `fn() -> ShellContext` | 先頭 `ShellContext` のスナップショットクローンを返します（スタックが空の場合は `ShellContext.default()` にフォールバックします） |
| `push_shell_context` | `fn(ctx: ShellContext)` | `ctx` をアクティブな `ShellContext` としてプッシュします |
| `pop_shell_context` | `fn() -> Maybe<ShellContext>` | 最も最近プッシュされた `ShellContext` があればポップして返します |
| `set_shell_context` | `fn(ctx: ShellContext)` | スタック先頭のアクティブな `ShellContext` を置き換えます（スタックが空の場合はプッシュします） |
| `reset_shell_context` | `fn()` | インストールされているすべてのフレームをクリアし、`ShellContext.default()` を復元します |
| `ShellContextGuard` | `affine`; `enter(ctx) -> ShellContextGuard`, `release(mut self)` | エントリ時に `ctx` をプッシュし、`Drop` 時（または `release()` により早期）に自動的にポップする RAII ガード |
| `with_shell_context<R>` | `fn(ctx: ShellContext, body: fn() -> R) -> R` | `ShellContextGuard.enter(ctx)` 内で `body` を実行し、リターンまたはアンワインド時に以前のコンテキストを復元します |

プロセス全体の環境スタックに触れることなくタスクごとの分離を必要とする並行非同期タスクでは、`sh_in`、`sh_check_in`、`run_in`、`sh_with_cancel_in`、`run_with_cancel_in`、`ShellCommand.{run_in, run_check_in}`、または `Executor.new().with_context(ctx)` を使用して `&ctx` を明示的に渡してください。

```verum
mount core.shell.{
    ShellContext, ShellContextGuard, with_shell_context,
    cd, cwd, sh_check, sh_check_in, Executor, ShellError,
};

async fn run_in_subdir() -> Result<(), ShellError> {
    // アクティブな ShellContext スタックへのスコープ付き RAII インストール:
    {
        let _guard = ShellContextGuard.enter(cd(&"/tmp").with_env("APP_ENV", "ci"));
        let _dir = cwd();
        let _out = sh_check(&"pwd").await?.ok()?;
    } // 以前の ShellContext がここで復元される

    // 明示的な呼び出しごとのコンテキスト（タスク分離、環境スタックの変更なし）:
    let ctx = ShellContext.at("/tmp").with_dry_run(true);
    let _dry = sh_check_in(&ctx, &"rm -rf build").await?;
    let _exec = Executor.new().with_context(ctx).sh(&"echo ok").await?;

    // 同期スコープ付きヘルパー:
    let _synced_cwd = with_shell_context(ShellContext.at("/tmp"), || cwd());
    Result.Ok(())
}
```

### シェル権限（`core.shell.permissions`） {#shell-permissions-core-shell-permissions}

`PermissionSet` は `PermissionKind` 直和型（`Run`、`FsRead`、`FsWrite`、`Net`、`Env`）と並んで独立した任意の許可リスト（`run`、`fs_read`、`fs_write`、`net`、`env`）を保持します。`PermissionSet.deny_all()` から始めて `with_run`、`with_fs_read`、`with_fs_write`、`with_net`、および `with_env` でケイパビリティを有効にするか、`PermissionSet.unrestricted()` を使用してください。

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env(&"REGION").is_ok());
    assert(policy.check_env(&"MODE").is_err());
    assert(policy.check_run(&"/tools/build").is_ok());
}
```

- `check_run` はプログラムの完全パスまたはそのベース名に一致します。
- `check_fs_read` / `check_fs_write` は字句的に正規化された絶対パスをリテラルディレクトリ（子孫を含む）または glob パターンと比較します。
- `check_net(host, port)` は完全ホスト名、ワイルドカードドメイン（`*.example.invalid:443`）、および IPv4/IPv6 CIDR（`[::1]:22`）に一致します。ポート `0` はホストのみの検査を要求します。
- `check_env` は完全な変数名に一致します。
- `parse_frontmatter(source)` は `// !@permission(...)` ディレクティブを `deny_all()` ベースライン上にパースします（ディレクティブが存在しない場合は `unrestricted()` を返します）。

### `MockLayer` — テスト可能なシェルスクリプト {#8-mocklayer-testable-shell-scripts}

`MockResponse.success(pattern, stdout)` および `MockResponse.failure(pattern, stderr, code)` を用いて、`MockResponse` 値のリストからモックコンテキストを構築します：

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

    // 明示的なコンテキストディスパッチ（サブプロセスは起動されない）:
    let status = sh_check_in(&ctx, &"git status").await?.ok()?;
    assert(status.stdout().contains(&"On branch main"));

    // または、ネストしたヘルパーがモックを継承するようスコープ付き環境スタックにインストール:
    let _guard = ShellContextGuard.enter(ctx);
    let ps = sh_check(&"docker ps").await?.ok()?;
    assert(ps.is_empty());
    Result.Ok(())
}
```

`MockLayer.new(responses)` は厳格です（`strict_no_match = true` であり、一致しないコマンドで `ShellError.SpawnFailed` を発生させます）。`MockLayer.lenient(responses)` / `ShellContext.lenient_mock(...)` はミス時にフォールスルーします。マッチングでは最初に完全一致コマンド、次に部分文字列包含、最後に `"*"` ワイルドカードを確認します。ユニットテストで `mock.dispatch(&cmd)` を通じて `MockLayer` を直接駆動する場合、`mock.recorded_calls()` はディスパッチされたコマンドのログを返します。

## バックグラウンドジョブとストリーミング（`jobs`、`stream`） {#background-jobs-and-streaming-jobs-stream}

### バックグラウンドジョブ（`core.shell.jobs`） {#background-jobs-core-shell-jobs}

アクティブな非同期タスク内で `background(command)` または `background_with_grace(command, grace)` を呼び出し、`JobHandle`（`command()`、`is_finished()`、`wait() -> JobWait`、`kill() -> JobWait`）を取得します。`wait()` と `kill()` はどちらもハンドルを消費します。`JobWait` を await すると `Result<ShellResult, ShellError>` が返されます。

| オーケストレータ | シグネチャ | セマンティクス |
| --- | --- | --- |
| `wait_all` | `async fn(List<JobHandle>) -> List<Result<ShellResult, ShellError>>` | 入力順ですべてのハンドルを await |
| `parallel` | `async fn(List<Text>) -> List<Result<ShellResult, ShellError>>` | すべてのコマンドを並行実行；エラーは兄弟を中断しない |
| `parallel_bounded` | `async fn(List<Text>, max_in_flight: Int) -> List<Result<ShellResult, ShellError>>` | `max_in_flight > 0` のとき同時実行コマンド数を制限 |
| `fail_fast` | `async fn(List<Text>) -> Result<List<ShellResult>, ShellError>` | 最初のエラーまたは非ゼロ終了時にピアをキャンセル；最初のエラーを返す前にクリーンアップを待機 |
| `fanout` | `async fn(List<Text>, NurseryErrorBehavior) -> Result<List<Result<ShellResult, ShellError>>, ShellError>` | 構造化されたナーサリー実行；非ゼロ終了は項目ごとの `NonZeroExit` へマッピング |

### 有界行ストリーミング（`core.shell.stream`） {#bounded-line-streaming-core-shell-stream}

`stream_lines_bounded(&command, config).await` は `LineStream`（`receiver: Receiver<Result<Text, ShellError>>`、`job: JobHandle`、メソッド `collect()` と `for_each(f)`）を返します。`StreamConfig` はフィールドを非公開のまま保持します。`StreamConfig.default()` は `buffer = 256`、`on_overflow = OverflowPolicy.Block`、`read_chunk = 8192`、`max_memory = 16 MiB` を設定します。プリセット `StreamConfig.lossy(cap)`（`DropOldest`）および `StreamConfig.sampled(cap, interval)`（`Sample(interval)`）、さらに `OverflowPolicy.DropNewest` と `OverflowPolicy.Coalesce(fn(Text, Text) -> Text)` がバックプレッシャーを制御します。`stream_lines(&command)` はこれを `max_memory = 0` の非同期ジェネレータとしてラップします。

## 対話プロンプト、プログレス、およびシグナル（`interactive`、`progress`、`signal`） {#interactive-prompts-progress-and-signals-interactive-progress-signal}

### 対話プロンプト（`core.shell.interactive`） {#interactive-prompts-core-shell-interactive}

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `input` / `input_opt` | `(&Text) -> Text` / `(&Text) -> Maybe<Text>` | プロンプトを表示して 1 行読み取ります（`input_opt` は EOF 時に `Maybe.None` を返します） |
| `input_default` | `(&Text, &Text) -> Text` | 空入力時に `default` を返します |
| `input_required` | `(&Text) -> Text` | 非空になるまで再プロンプトします |
| `input_validated<T>` | `(&Text, fn(Text) -> Result<T, Text>) -> T` | バリデータが `Result.Ok` を返すまで `× <msg>` を出力して再プロンプトします |
| `password` | `(&Text) -> Text` | パスワード行を読み取ります（プラットフォームのエコー無効化シムは現在ノーオペレーションであるため、端末エコー組み込み関数が接続されるまで入力はエコー表示されます） |
| `confirm` / `confirm_default_yes` | `(&Text) -> Bool` | `[y/N]`（デフォルト `false`）または `[Y/n]`（デフォルト `true`） |
| `select<T: Clone>` / `multi_select` | `(&Text, &[(Text, T)]) -> T` / `(&Text, &[Text]) -> List<Int>` | 番号付きメニュー選択（表示は 1 始まり；`multi_select` は 0 始まりのインデックスを返します） |

### プログレスバーとスピナー（`core.shell.progress`） {#progress-bars-and-spinners-core-shell-progress}

- `Progress`（`@must_consume`、`Drop` を実装）：`Progress.new(label, total)`、`.with_style(ProgressStyle)`（`Bar`、`Bar2`、`Counter`、`Percent`）、`.advance()`、`.set(current)`、`.done(message)`。キャリッジリターン経由で経過時間と ETA を描画します。
- `Spinner`（`@must_consume`、`Drop` を実装）：`Spinner.start(label)` は `SpinnerFrames.dots()` を用いて現在のランタイム上で非同期アニメーションをスポーンします。`.stop(message) -> SpinnerStop` はタスクをキャンセルし、行をクリアして最終メッセージを出力する `Future` を返します。

### シグナルトラップ（`core.shell.signal`） {#signal-traps-core-shell-signal}

| 項目 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `trap` | `fn(sig: Signal, handler: fn()) -> Result<(), SignalError>` | 環境捕捉のないプロセスシグナルハンドラを設定します |
| `on_interrupt` / `on_terminate` | `fn(handler: fn()) -> Result<(), SignalError>` | `Signal.Int` / `Signal.Term` に対するハンドラを設定します |
| `cleanup_on_exit` | `fn(handler: fn()) -> Result<(), SignalError>` | `Int`、`Term`、および `Hup` に `handler` を登録します |
| `with_trap<T>` / `with_interrupt_trap<T>` | `fn([sig,] handler: fn(), body: fn() -> T) -> T` | `SignalGuard` による RAII 復元を伴うスコープ付きインストール |
| `with_signal_ignored<T>` | `fn(sig: Signal, body: fn() -> T) -> T` | `body` の実行中 `sig` を無視し、その後設定を元に戻します |
| `SignalGuard` | `affine`、`@must_consume`；`install(sig, handler) -> Result<SignalGuard, SignalError>`、`release(self)` | `release()` または `Drop` 時に以前の OS シグナル設定を復元します |

捕捉不可能なシグナル（`Signal.Kill` または `Signal.Stop`）を `trap` または `SignalGuard.install` に渡すと、プロセスのシグナル設定を変更せずに `Result.Err(SignalError.Uncatchable(sig))` を返します。

## 篩型付きスクリプト設定（`core.shell.verify`） {#refinement-typed-script-configuration-core-shell-verify}

`core.shell.verify` は不正な入力を `ShellError.SpawnFailed` で拒否するパース済み設定アトムを提供します：

| 型 | 検証契約 | アクセサ |
| --- | --- | --- |
| `NonEmpty<T>` | `new(head)` / `from_list(xs)` — 少なくとも 1 要素を要求 | `len()`、`first()`、`into_list()` |
| `BoundedText` | `parse(value, min, max)` — `min <= len <= max` を検査；`ShellEscape` を実装 | `as_text()` |
| `EnvName` | `parse(s)` — `^[A-Za-z_][A-Za-z0-9_]*$` に一致 | `as_text()` |
| `EnvValue` | `parse(s)` — 埋め込まれた NUL（`\0`）バイトを拒否 | `as_text()` |
| `SemVerRef` | `parse(s)` — セマンティックバージョン文字列 | `as_text()` |
| `PortNumber` | `parse(n)` — `1..=65535` の整数 | `as_int()` |
| `HostName` | `parse(s)` — RFC-1123 ホスト名、253 文字以下 | `as_text()` |
| `S3Bucket` | `parse(s)` — 3〜63 文字の小文字・数字・ドット・ハイフン、`..` なし | `as_text()` |
| `DeployConfig` | `parse(service_name, version, namespace, manifest, timeout_sec)` — `KubeName`、`SemVerRef`、`KubeNamespace`、`.yaml`/`.yml` パス、および `timeout: PortNumber` を結合 | 公開フィールド（`service_name`、`version`、`namespace`、`manifest_path`、`timeout`） |

## スクリプトヘルパー（`core.shell.script`） {#script}

`#!/usr/bin/env verum` スタンドアロンシェルスクリプト向けのワンストップユーティリティ群：

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `args` | `fn() -> List<Text>` | ユーザー指定の CLI 引数（`argv[0]` を除く）を返します |
| `arg` | `fn(n: Int) -> Maybe<Text>` | `n` 番目のユーザー引数（0 始まり）を返します |
| `args_count` | `fn() -> Int` | ユーザー引数の個数 |
| `exit` / `exit_success` / `exit_failure` | `fn(code: Int) -> !` / `fn() -> !` | `code`、`0`、または `1` で即座に終了します |
| `die` | `fn(msg: &Text, code: Int) -> !` | `msg` を stderr に出力し、`code` で終了します |
| `bootstrap` | `fn(source: &Text) -> Result<ShellContext, ShellError>` | `// !@permission(...)` フロントマターを `ShellContext` へパースします |
| `bootstrap_from_file` | `fn(path: &Path) -> Result<ShellContext, ShellError>` | `path` を読み取り `bootstrap` を呼び出します |
| `script_main` | `async fn(body_outcome: Result<(), ShellError>) -> !` | `Result.Ok(())` で `0` 終了、`Result.Err` で stderr に `error: ...` を出力し `1` 終了します |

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

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.shell.escape` | **complete** | [core-tests/shell/escape](https://github.com/verum-lang/verum/tree/main/core-tests/shell/escape)（`ShellFlavour` と `default_flavour` をカバー；`Escaper` 文字イテレーションメソッドは言語レベルでテスト） |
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
| `exec`, `interactive` | **unverified** | 独立したスイートディレクトリはまだありません |

## 関連項目 {#see-also}

- [クックブック: シェルスクリプティング](../cookbook/shell-scripting.md) — 実践的な `core.shell` レシピ集。
- [クックブック: CLI ツールの構築](../cookbook/cli-tool.md) — `core.cli` と `core.shell` の組み合わせ。
- [スクリプトモード](../getting-started/script-mode.md) — スタンドアロンスクリプト、シバン、および CLI `--allow` サンドボックス化。
- [`core.cli`](./cli.md) — 宣言的 CLI 引数パースと検証。
- [`core.script`](./script.md) — ホスト Verum プログラム内への Verum スクリプトの埋め込み。
- [`core.io`](./io.md) — 基盤となるファイルおよびプロセスプリミティブ。
- [`core.context`](./context.md) — `ShellContext` 向けの依存性注入基盤。
