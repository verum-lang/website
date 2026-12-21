---
sidebar_position: 26
title: "core.shell — 型付きシェルスクリプト"
description: "Verum のシェルスクリプトフレームワーク — sh#\"...\" タグ付きリテラル、型付き Pipeline / Transducer、GitCmd / DockerCmd DSL、CBGR 管理 FD、権限型付きシェルコンテキスト。"
status: regression-only
slug: "/ja/docs/stdlib/shell"
locale: "ja"
canonicalId: "stdlib/shell"
canonicalSha256: "fe06e76bc5e63d33"
---

# `core.shell` — 型付きシェルスクリプト {#core-shell-typed-shell-scripting}

`core.shell` は Verum のシェルスクリプトフレームワークです。`bash` / `zsh` / `fish` の実用的な同等機能に加え、Verum がシステムタスクにもたらす型付き規律を備えています。すべてのコマンドは型付きの `ShellResult` であり、すべてのファイル記述子は CBGR（ケイパビリティ付き世代参照）で管理されるリソースであり、すべての権限は型付きケイパビリティであり、すべての外部コマンドはテスト用の `MockLayer` を受け入れます。

このフレームワークは、システム言語として Verum を特徴づける検証保証を損なうことなく、シェル級のスクリプト（`bash` 代替作業）を対象としています。20 行の `core.shell` スクリプトでも、通常のシェルらしい書き心地と並行して、篩型、ケイパビリティ規律、および形式検証のオプトインを利用できます。

## 1. 単一インポートサーフェス {#1-single-import-surface}

```verum
mount core.shell.*;
```

この 1 行のマウントにより、呼び出し元は次の機能へアクセスできます：

- `sh#"..."` — タグ付きリテラルによるシェルディスパッチ（パーサーレベル）
- `sh()` / `sh_check()` / `run()` — 関数レベルの実行器
- `Executor` — タイムアウト / リトライ / キャンセル対応のコマンドランナー
- `background()` / `parallel()` / `fanout()` / `fail_fast()` — 並行実行
- `stream_lines()` / `stream_lines_bounded()` / `LineStream` — ストリーミング
- `Pipeline<A,B>` — 流暢なパイプライン用の型付きビルダー
- `Transducer<A,B>` — 合成可能なストリーム演算子
- `GitCmd` / `DockerCmd` — 型付きコマンド DSL
- `cp` / `mv` / `rm` / `mkdir_p` / `cat` / `write` / `which` — 組み込み操作
- `ShellFd` / `TempFile` / `FileLock` / `SharedFd` — CBGR 管理リソース
- `ShellContext` / `PermissionSet` / `MockLayer` — DI プリミティブ
- `Escaper` / `ShellEscape` / `ShellRaw` — エスケーププロトコル
- `ShellResult` / `ShellError` — 戻り値型 / エラー型

## 2. 3 つの実行関数 {#2-the-three-executor-functions}

| 関数 | 戻り値 | 動作 |
| --- | --- | --- |
| `sh(&command).await` | `ShellResult` | シェルテキストを実行し、stdout、stderr、および終了ステータスを捕捉します。ディスパッチエラーは終了コード 255 の結果を生成します。 |
| `sh_check(&command).await` | `Result<ShellResult, ShellError>` | シェルテキストを実行し、ディスパッチエラーを呼び出し元に返します。正常に終了した子プロセスはその終了ステータスを保持します。 |
| `run(&program, args).await` | `Result<ShellResult, ShellError>` | 引数の `List<Text>` をプログラムに直接渡し、その出力を捕捉します。 |

完了したプロセスを検査するには `result.code()`、`result.stdout()`、および `result.stderr()` を使用します。`result.ok()` を呼び出すと、非ゼロの終了がコマンド、ステータス、および stderr を伴う `ShellError.NonZeroExit` に変換されます。

### コマンドのリトライ {#retrying-a-command}

`Executor.new().sh(&command).await` および `Executor.new().run(&program, args).await` は、非ゼロ終了を含め完了した子プロセスのステータスを返します。`with_retry(policy)` を設定すると、その終了を `ShellError.NonZeroExit` として扱います。まだ試行回数が残っている間は述語がそのエラーを受け取ります。最初のディスパッチも試行回数上限に数えられます。後の試行が成功すればその出力が返されます。リトライが拒否されたか上限に達した場合は最後のエラーが返されます。

`with_timeout(duration)` は試行とバックオフ全体にまたがる単一の期限を適用します。`with_cancel(token)` は呼び出し元からのキャンセルも受け付けます。いずれもリトライ待機中に割り込むことができます。実行中のコマンドがキャンセルされると、実行器は子プロセスを停止し、`ShellError.Cancelled` を返します。

別モジュールの呼び出し元は `ShellError` のバリアントを構築したり、`match` でその名前付きフィールドを束縛したりできます。すべてのバリアントは公開フィールド `command: Text` で関連コマンドを識別します。

| バリアント | その他の公開フィールド |
| --- | --- |
| `NonZeroExit` | `status: ExitStatus`, `stderr: Text` |
| `SpawnFailed` | `reason: Text` |
| `Timeout` | `after_ms: Int` |
| `PermissionDenied` | `kind: Text` |
| `ParseError` | `format: Text`, `cause: Text` |
| `Cancelled` | `reason: Text` |

### ファイルシステムのグロブ展開 {#filesystem-globbing}

`core.shell.glob.glob_in(base, pattern, include_hidden)` は、明示的なベースディレクトリ配下の一致する `PathBuf` 値をソート済みで返します。`glob`、`glob_files`、および `glob_dirs` はプロセスの作業ディレクトリを使用し、ドットで始まる名前を除外します。`glob_with_hidden` を使うとそれらを含めることができます。`glob_files` は通常ファイルを選択し、`glob_dirs` はディレクトリを選択します。リンクはそのターゲットの種別に一致できます。走査は実ディレクトリには入りますが、祖先へのリンクを含め、リンクを通じた下降はスキップします。無効なパターンは `ShellError.SpawnFailed` を返します。

`*` は 1 つのパスコンポーネント内に留まります。末尾の `**` は区切り文字を含めて残りのパス全体を消費できます。`**/file` では、プレフィックスが 0 個以上の完全なディレクトリコンポーネントに一致します。このパターンは `file` と `src/file` に一致し、`profile` は除外します。`?` ワイルドカードは 1 バイトに一致します。

## 3. タグ付きリテラルによるシェルディスパッチ {#3-tagged-literal-shell-dispatch}

```verum
let passwd = sh#"awk -F: '{print $1}' /etc/passwd".run_check().await?;
let users = passwd.lines();
let count_str = f"{users.len()}";
let summary = sh#"echo ${count_str} users".run_check().await?;
```

`sh#"..."` は即座に実行せず `ShellCommand` 値を構築します。実行するには `.run().await` または `.run_check().await?` を呼び出します。すべての `${expr}` 展開は `Escaper` / `ShellEscape` を通じて自動エスケープされ、埋め込まれた値は安全な単一シェルトークンとして保たれます。信頼済みシェル構文を意図的に展開する場合のみ、`unsafe` ブロック内で `$unsafe{expr}` を使用してください。

## 4. 型付きパイプライン + トランスデューサ {#4-typed-pipelines-transducers}

```verum
let pipe = pipeline()
    .with_command("cat metrics.txt")
    .with_filter(|line| !line.starts_with("#"))
    .with_map(|line| line.trim().to_text())
    .with_take(10);

let result = pipe.run().await?;
```

`pipeline()` は `Pipeline<Text, Text>` を返します。コマンドステージはシェルパイプ（`|`）で連結され、行ステージ（`with_filter`、`with_map`、`with_take`、`with_drop`、`with_transducer`）は捕捉した標準出力に対して宣言順で実行されます。`core.base.iterator.Transducer<A, B>` は `B` 上のリデューサを `A` 上のリデューサに変換します。各呼び出しでアキュムレータ型を選択できます。

`core.shell.transducer.transduce_into(xs, transform, initial, sink)` はリストを入力順に消費します。恒等変換は各要素をシンクへ渡します。`ReduceResult.Reduced(acc)` を返すと次の要素の前に停止します。空リストはシンクを呼び出さずに初期アキュムレータを返します。

初期整数から要素数を数えるには、シンクとして `counter` を渡します。

```verum
let inputs: List<Int> = [4, 8, 3];
let step: Reducer<Int, Int> = counter;
let count = transduce_into(inputs, identity<Int>(), 70, step);  // 73
```

`drain((), item)` は要素を解放して `ReduceResult.Continue(())` を返します。同期リデューサでは、その入力型に対して同期的なクリーンアップが必要です。

状態を持つ畳み込みを行う場合は、操作と呼び出し元の状態を個別に `transduce_stateful(inputs, operation, &mut state, initial, sink)` へ渡します。操作は最初の要素の前に一度だけシンクと可変状態を受け取ります。返されたリデューサは要素を順番に処理し、`Reduced` で停止します。`StatefulTransducer.new(initial_state, operation)` は格納用にこれらをペアにします。`let (mut state, operation) = stage.into_parts();` を使うと両方を値として取り出し、畳み込み後に状態を検査できます。アキュムレータが参照を保持している場合、結果が使用されている間はその参照先が生存している必要があります。

## 5. 型付きコマンド DSL — `GitCmd`、`DockerCmd` {#5-typed-command-dsls-gitcmd-dockercmd}

`GitCmd` と `DockerCmd` は、流暢なビルダーではなく、レコードバリアントを持つ **直和型** です。サブコマンドを指定し、そのフィールドを埋めます。また、これらは実行を行いません — `render()` がクォート済みのコマンドテキストを生成し、`sh` がそれを実行します。どちらの型にも `.run()` はなく、`GitCmd.log()` や `DockerCmd.build(..)` のようなコンストラクタもありません。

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
    build_args: [("VERSION", "1.2.3")],   // `.build_arg` ステップではなくフィールド
};
let img = sh(&build.render()).await.ok()?;
```

この DSL の価値は **レンダリング** にあります。すべてのフィールドはホストのクォートルールを通るため（`render_for(flav)` で別の `ShellFlavour` を選択可能）、スペースやクォートを含むブランチ名やタグが引数から脱出することはありません。各バリアントのフィールドは型付きのフラグまたはオペランドに対応しており、スペルミスの名前はコンパイルエラーとして検出されます。

## 6. CBGR 管理リソース {#6-cbgr-managed-resources}

`ShellFd`、`TempFile`、`FileLock`、`SharedFd` はそれぞれの OS ハンドルを所有し、スコープ終了時のドロップで自動的に解放（`close`、`unlink`、アドバイザリロック解除）するため、`defer` の定型句は不要です。

```verum
{
    let lock: FileLock = FileLock.lock_exclusive(&Path.from_str("/var/lock/myapp"))?;
    // `lock` の生存期間中は排他ロックを保持
    do_critical_work();
}  // ここでロックは自動的に解放されます
```

## 7. シェル権限 {#7-shell-permissions}

`PermissionSet` は、プログラムの起動、パスの読み書き、ホストへの接続、および環境変数へのアクセスに対する個別のルールを保持します。`PermissionSet.deny_all()` でポリシーを構築し、必要な各ケイパビリティを有効にします。各 `with_*` メソッドはそのケイパビリティの許可リストを置き換えます。空のリストはそのケイパビリティに対するすべての要求を拒否します。

```verum
mount core.shell.context.PermissionSet;

fn main() {
    let policy = PermissionSet.deny_all().with_env(["REGION"]).with_run(["build"]);
    assert(policy.check_env("REGION").is_ok());
    assert(policy.check_env("MODE").is_err());
    assert(policy.check_run("/tools/build").is_ok());
}
```

ポリシーは `ShellContext.with_permissions` に渡します。コマンドランナーはプロセスを生成する前にプログラムを検査し、検査に失敗すると `ShellError.PermissionDenied` を返します。プログラムルールは完全一致のコマンドまたはベース名を受け入れます。環境変数ルールは変数名の完全一致で照合します。

パスルールには `with_fs_read` と `with_fs_write` を使用します。この 2 つの検査は字句的正規化後の絶対パスを比較します。リテラルディレクトリはその配下を包含します。`/project/out/*.log` のようなグロブパターンは一致するパスを選択します。呼び出し元がそのパスを使用する際、シンボリックリンクはファイルシステムによって解決されます。

`with_net` は完全一致ホスト、ワイルドカードドメイン、および IPv4 または IPv6 ネットワークに使用します。`*.example.invalid:443` や `[::1]:22` のようにポートを付加してルールを制限できます。ポート 0 を渡した呼び出し元はホストのみの検査を要求します。

`core.shell.permissions.parse_frontmatter` は `// !@permission(...)` ディレクティブを読み取り、deny-all ポリシーから始めて列挙された許可を収集します。ディレクティブのないスクリプトには `PermissionSet.unrestricted()` が与えられます。Tier 0 と Tier 1 AOT にわたり CLI が強制するスクリプト権限には、`// /// script` TOML の `permissions = [...]` フロントマターと `verum run --allow` / `--deny-all` を使用してください（[スクリプトモード](../getting-started/script-mode.md#frontmatter) を参照）。

## 8. MockLayer — テスト可能なシェルスクリプト {#8-mocklayer-testable-shell-scripts}

モックレイヤーは `MockResponse` のリストから構築され、静的コンストラクタによって `ShellContext` へ渡されます — チェーン可能な `.mock(pattern, output)` ビルダーはありません。

```verum
mount core.shell.context.{ShellContext, MockResponse};

let ctx = ShellContext.mock([
    MockResponse.success("git status".into(),
                         "On branch main\nnothing to commit\n".into()),
    MockResponse.success("docker ps".into(), "".into()),
]);
```

コンストラクタは `MockResponse.success(pattern, stdout)` と `MockResponse.failure(pattern, stderr, code)` の 2 つです。パターンは最初に完全一致で照合され、次に部分文字列で照合されます。`"*"` はキャッチオールです。`ShellContext.lenient_mock([..])` は `strict_no_match` をオフにした同じ構成であり、一致しないコマンドは例外を送出せずに実際のシェルへフォールスルーします。

:::caution{title="コンテキストシステムにはまだ接続されていません"}
`provide ShellContext = ctx;` はまだ `sh()` / `sh_check()` に到達しません。どちらも内部的に `ShellContext.default()` を呼び出してコンテキストを解決しているため（`core/shell/exec.vr`）、provide されたモックコンテキストは構築された後で無視され、コマンドは実際にスポーンされます。

`vcs/specs/L2-standard/shell/mock_context_integration.vr` も自身のコメントで同じことを述べており、まさにその理由から `typecheck-pass` 仕様となっています。つまり、出荷済みの構築サーフェスを固定するものであり、未出荷のディスパッチを主張するものではありません。

その接続が実装されるまでは、明示的に渡す `ShellContext` を通じてモックレイヤーを使用し、`ShellResult` から `.stdout()`、`.text()`、`.lines()`、`.code()`、`.success()` で結果を読み取ってください。
:::

## 9. バックグラウンドジョブ {#9-background-jobs}

実行中の非同期タスク内で `background(command)` または `background_with_grace(command, grace)` を呼び出します。ジョブはコマンドテキストの所有権を取得し、即座に `JobHandle` を返します。送信されたコマンドを検査するには `command()` を、状態を確認するには `is_finished()` を使用します。

```verum
mount core.shell.jobs.{JobWait, background_with_grace};
mount core.time.duration.Duration;

fn start_background(command: Text, grace: Duration, cancel: Bool) -> JobWait {
    let job = background_with_grace(command, grace);
    if cancel { job.kill() } else { job.wait() }
}
```

`wait()` と `kill()` はどちらもハンドルを消費し、`JobWait` フューチャーを返します。これを await すると `Result<ShellResult, ShellError>` が得られます。通常終了では非ゼロコードを含めプロセスの終了コードが stdout および stderr とともに保持されます。キャンセルは要求時に効力を発します。実行中のプロセスには、ランタイムが強制終了して回収する前に終了するための指定された猶予期間が与えられます。

`parallel(commands).await` は各コマンドの結果を入力順で返します。`parallel_bounded(commands, limit).await` は、制限が正の値である場合に最大 `limit` 個のコマンドを同時実行します。どちらも完了した各プロセスの終了ステータスを保持します。

`fail_fast(commands).await` は成功結果を入力順で返します。あるコマンドが失敗した時点で先行コマンドがまだ実行中である場合、グループはピアをキャンセルし、クリーンアップを待ってから最初に観測されたエラーを返します。非ゼロ終了は元のステータスと stderr を伴う `ShellError.NonZeroExit` を返します。

`fanout(commands, NurseryErrorBehavior.WaitAll).await` は nursery 内でコマンドを実行し、入力ごとに 1 つの結果を返します。失敗終了したコマンドはその位置に `ShellError.NonZeroExit` を格納します。nursery 自身のタスク失敗は外側の `Result` を通じて報告されます。

## 10. ストリーミング — 境界付き行リーダー {#10-streaming-bounded-line-readers}

アクティブな `AsyncRuntime` から `core.shell.stream.stream_lines_bounded(&command, config).await` を呼び出します。これはシェルコマンドを起動し、`Result<LineStream, ShellError>` を返します。レシーバは stdout の行を UTF-8 として生成します。行末記号は除去され、最終行は EOF で終端できます。不正な UTF-8 はコマンドを伴う `ShellError.SpawnFailed` を生成します。

`StreamConfig.default()` は最大 256 行をバッファリングし、1 回に最大 8192 バイトを読み取り、行末記号を含め合計 stdout を 16 MiB に制限します。バッファが満杯になるとプロデューサは待機します。`StreamConfig.lossy(capacity)` は満杯時に最も古いバッファリング済み行を破棄します。`StreamConfig.sampled(capacity, interval)` は最初の行とその後 `interval` 位置ごとの 1 行を保持します。容量と間隔は正の値でなければなりません。

`stream.collect().await` は `LineStream` を `Result<List<Text>, ShellError>` にドレインします。コマンドの終了ステータスを得るには `stream.job.wait()` を await します。`stream_lines(&command)` 非同期ジェネレータは境界付きプリフェッチを使用し、合計バイト数の制限はありません。

### パスの監視 {#watching-paths}

`core.shell.watch.watch(pattern)` はカレントディレクトリを 200 ms ごとにポーリングします。間隔を変更したり `WatchFilter` を設定したりするには `watch_with(pattern, interval, filter)` を使用します。プライマリグロブおよび任意のフィルターパターンは監視対象ディレクトリからの相対パスに一致します。グロブ内のコンポーネント区切りには `/` を使用します。

`WatchFilter.default()` は既存パスをスキップし、100 ms のデバウンスウィンドウを使用します。`with_initial(true)` は既存の一致を `Created` として報告します。`with_pattern(pattern)` は一致をさらに絞り込みます。`with_debounce(window)` はウィンドウの期限切れ時点またはその直後の最初のスキャンで正味の変化を公開します。そのスキャンより前に元に戻った変更はイベントを生成しません。ウィンドウ 0 は変更を観測したスキャン時に公開します。ポーリングは更新時刻を 1 秒精度で比較します。

ウォッチャーはアクティブな `AsyncRuntime` 内で開始します。macOS では `watch_native(pattern)` が kqueue を使用して起動時に一致したパスを購読します。ネイティブのリネームは OS が報告したパスを保持します。ネイティブの変更は両方のタイムスタンプに `Maybe.None` を保持します。ポーリングの変更は前回と現在の Unix タイムスタンプを持つ `Maybe.Some` を保持します。

イベントの読み取りには `handle.receiver.recv_fut().await` を使用します。`handle.job.kill()` を await するとキャンセルが要求され、ワーカーの停止後に `ShellError.Cancelled` が返されます。ワーカーが終了するとイベントレシーバは閉じます。登録エラーまたはファイルシステムエラーを観測するには `handle.job.wait()` を await します。

Linux ネイティブバックエンドは inotify を選択しますが、現在コンパイルに失敗します。Windows では `watch_native` はポーリングウォッチャーにフォールバックし、ネイティブの Windows ディレクトリ検索ハンドルとファイル情報クエリに基づく `core.io.fs.read_dir` および `core.io.fs.metadata` を使用します。

## 11. 相互参照 {#11-cross-references}

- [Cookbook → CLI ツール](../cookbook/cli-tool.md) — `core.shell` を用いた完全な CLI アプリの構築。
- [Cookbook → シェルスクリプト](../cookbook/shell-scripting.md) — `core.shell` レシピ集。
- [Tutorials → CLI ツール](../tutorials/cli-tool.md) — ガイド付きウォークスルー。
- [Stdlib → io](./io.md) — ファイル I/O の基盤。
- [Stdlib → context](./context.md) — `ShellContext` 用の DI 機構。
- [Language → コンテキストシステム](../language/context-system.md) — 基盤となる言語サーフェス。
- [Architecture-types → Capability](../architecture-types/primitives/capability.md) — `PermissionSet` に対応するアーキテクチャ概念。
