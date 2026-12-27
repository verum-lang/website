---
sidebar_position: 8
title: クラッシュ診断
description: Verum ツールチェーンがパニックや致命的シグナルを捕捉する仕組みと、生成される構造化クラッシュレポートの確認方法。
locale: "ja"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/ja/docs/tooling/diagnostics"
---

# クラッシュ診断 {#crash-diagnostics}

`verum` バイナリはプロセス起動時にクラッシュレポーターをインストールします。すべてのパニックおよびすべての致命的シグナル（Unix では `SIGSEGV`、`SIGBUS`、`SIGILL`、`SIGFPE`、`SIGABRT`、Windows では `SetUnhandledExceptionFilter`）は、以下の内容を含む構造化レポートをディスクに出力します。

- ユーザーが実行したコマンド、そのカレントワーキングディレクトリ（cwd）、およびフィルタリングされたプロセス環境変数（機密情報に見えるキーはマスクされます）。
- 固定されたビルド識別情報 — `verum` のバージョン、Git SHA、ビルドプロファイル、ターゲットトリプル、`rustc --version`。
- パイプラインが RAII によって維持する **パンくずトレイル（breadcrumb trail）** を介して記録された、障害発生時のコンパイラフェーズ。
- Rust のバックトレース（バイナリに DWARF 行テーブルが含まれている場合は `file:line` に解決されます。[プロファイル](#debug-info-profile)を参照してください）。

ビルドメタデータは、レポーターをインストールした実行ファイルから取得されます。`verum` CLI とその `lsp` コマンドは同じ埋め込み識別情報を使用し、これには Git リビジョンと dirty 状態、ターゲットおよびビルドホストのトリプル、コンパイラバージョン、ビルドプロファイル、タイムスタンプが含まれます。Git メタデータを持たないソースアーカイブでは、リビジョンと dirty 状態が `unknown` として報告されます。

レポートは `~/.verum/crashes/` 配下に、対になる `.log`（人間が読める形式）と `.json`（スキーマバージョン付き）のペアとして保存されます。レポーターはデフォルトで最新 50 件を保持し、古いものからローテーションして削除します。

`verum diagnose` サブコマンドは、レポートストアに対するユーザー向けインターフェースであり、一覧表示（list）、表示（show）、サニタイズ（sanitise）、バンドル（bundle）、送信（submit）を行えます。

## クイックスタート {#quick-start}

`core.diagnostics` の `Location` とスレッドメタデータを用いて構造化 `PanicReport` を組み立て、フォーマット済みの `file:line:column` コンテキストを確認します:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## レポートのレイアウト {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← 人間が読める形式
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← 構造化形式（スキーマ v1）
```

ファイル名は時系列順にソートされます（ファイルシステム間の可搬性のため、ISO-8601 日時の `:` を `-` に置き換えています）。

### `.log` の例 {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### `.json` の例 {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## パンくずトレイル（Breadcrumbs） {#breadcrumbs}

パイプラインは主要なフェーズを RAII パンくずで計測しています。これはクラッシュに至るまでのフェーズ名とフェーズごとの詳細情報の記録です。代表的なフェーズは次のとおりです。

| フェーズ | 実行タイミング |
|-------|------|
| `compiler.run_native_compilation` | AOT ビルドドライバ |
| `compiler.phase.stdlib_loading` | 組み込み標準ライブラリ |
| `compiler.phase.project_modules` | 兄弟モジュール |
| `compiler.phase.load_source` / `.parse` | フロントエンド |
| `compiler.phase.type_check` | 型推論 |
| `compiler.phase.verify` | 篩型 / SMT |
| `compiler.phase.cbgr_analysis` | CBGR（ケイパビリティ付き世代参照）ティア解析 |
| `compiler.phase.ffi_validation` | FFI 境界チェック |
| `compiler.phase.rayon_fence` | LLVM 前の rayon ワーカー待機 |
| `compiler.phase.generate_native` | LLVM コード生成 |
| `compiler.codegen.vbc_to_llvm` | 内部 VBC（Verum バイトコード）→ LLVM ローワリング |
| `compiler.phase.interpret` | Tier 0（VBC インタプリタ） |

`verum_compiler` / `verum_vbc` を組み込むサードパーティコードは、`verum_error::breadcrumb::enter("mytool.stage", file_path)`（Rust コンパイラクレート API）からスコープガードを取得することで独自のパンくずをプッシュできます。ガードはスコープ終了時に自動的にポップされるため、パンくずがそれを囲む処理の寿命を超えて残ることはありません。

トレイルは上限付き（64 エントリ）であり、スレッド間スナップショットにミラーリングされているため、障害を起こしたスレッドの TLS に到達できない場合でもシグナルハンドラがトレイルを含めることができます。

## 機密データ {#sensitive-data}

レポーターが記録する情報には保守的な方針が採られています。

- `argv`、`cwd`、およびパンくずの詳細は、ディスク上のレポートに**そのまま（verbatim）保存**されます。これらはビルドを実行した開発者自身のためのものであり、レポートはローカルに保存されアップロードされません。
- 環境変数はフィルタリングされます。`VERUM_*`、`RUST*`、`CARGO*`、および厳選されたホワイトリスト（`HOME`、`USER`、`LANG`、`TERM`、`TMPDIR`、`LLVM_*` など）のみが残ります。名前に `PASSWORD`、`SECRET`、`TOKEN`、`APIKEY`、`PRIVATE`、`SESSION`、`COOKIE`、`CREDENTIAL`、`AUTH`、または `PASSPHRASE` を含むものは、たとえ名前自体がホワイトリストに含まれていても `<redacted>` に置き換えられます。

レポートを外部に共有する場合は、`--scrub-paths` を指定して出力内の `$HOME` を `~` に、現在のユーザー名を `<user>` に置換してください。ディスク上の元ファイルは変更されません。

## `verum diagnose` コマンド {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

`~/.verum/crashes/` 内の最近のレポートを新しい順に一覧表示し、各レポートの 1 行サマリー（種別、メッセージ、ビルド、最後に確認されたフェーズ）を表示します。

```bash
verum diagnose list                # 最新 20 件
verum diagnose list --limit 50     # 表示件数を広げる
```

### `show` {#show}

レポートの全文を標準出力に出力します。デフォルトでは最新のレポートが対象です。

```bash
verum diagnose show                                # 最新の .log
verum diagnose show path/to/report.log
verum diagnose show --json                         # 構造化形式
verum diagnose show --scrub-paths                  # 共有向けに安全な出力
```

### `bundle` {#bundle}

最近のレポート（`.log` と `.json` の両方）を、Issue への添付に適した単一の `.tar.gz` にまとめます。アーカイブ内の README にアップロード先が説明されています。

```bash
verum diagnose bundle                              # 最新 5 件 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # アーカイブ内の全ファイルをサニタイズ
```

`--scrub-paths` はバンドルされた各ファイルを書き換えます。`~/.verum/crashes` 配下の元ファイルには一切手を加えません。

### `submit` {#submit}

`gh` CLI 経由で新しい GitHub Issue を開きます。アップロード前にパスは常にサニタイズされます。ユーザーが手動で添付できるよう、`.tar.gz` のパスが出力されます（`gh` CLI は Issue 作成時のファイル添付に対応していないためです）。

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # gh の呼び出しコマンドを表示
```

`gh auth login` が必要です。

### `env` {#env}

インストール時にレポーターが取得したビルド／ホスト環境のスナップショットを出力します。クラッシュが起きていなくても「どの `verum` を実行しているか」を診断したいときに便利です。

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

`~/.verum/crashes/` 内のすべてのレポートを削除します。

```bash
verum diagnose clean          # 確認プロンプトを表示
verum diagnose clean --yes    # 確認なしで実行
```

## デバッグ情報プロファイル {#debug-info-profile}

主要な `[profile.release]` は、バイナリサイズと実行時の安定性のためにストリップされた状態を維持します（リリースビルドに DWARF を残すと macOS で LLVM のパス登録競合が再発します — 下の注記を参照してください）。クラッシュレポートのバックトレースを `file:line` に解決できるよう、行テーブルを保持する専用プロファイルが用意されています。

```bash
cargo build --profile release-debug-tables --bin verum
```

これにより `target/release-debug-tables/verum` と、バイナリの横に配置される外部の `.dSYM`（macOS）または `.dwp`（Linux）バンドルが生成されます。メインバイナリのサイズは変わりません。追加データはバンドルに格納され、フレーム解決時に `backtrace` クレートが自動的に参照します。

報告されたバグのトリアージを行うユーザーには `debug-tables` ビルドを配布し、本番パスでは主要な `release` ビルドを維持してください。`[profile.release]` に `debug = "line-tables-only"` を統合して**はいけません**。追加の DWARF 出力パスによって rayon ワーカーの起床パスと競合する遅延初期化（lazy-init）の範囲が広がり、`phase_generate_native` コード生成ステップで 約 70% の SIGSEGV 発生率が再発します。

## 独自のパニックフックのチェーン {#chaining-your-own-panic-hook}

`crash.install` は、その前に設定されていたフックにチェーンします。クラッシュレポートに加えて独自のパニックメトリクスが必要な場合は、まず独自のフックをインストールしてから `verum_error.crash.install(...)` を呼び出してください。クラッシュレポーターは自身の処理を行う前に、以前インストールされていたフックへ処理を委譲します。

Verum CLI 自体は、デフォルトでは `verum_error.panic_handler` の標準 `PanicLogger` をインストール**しません**。ベンチマークにより、追加のフックがコード生成の競合パス上でリリースビルドを顕著に不安定化させることが判明しているためです。クラッシュレポーターが生成する構造化レポートには、`PanicLogger` が記録するすべての情報に加えて、パンくずトレイルと環境スナップショットがすでに含まれています。

## シグナルセーフティに関する注意点 {#signal-safety-caveats}

レポーターはベストエフォートで非同期シグナルセーフ（async-signal-safe）であり、厳密な意味での保証ではありません。動作は次のとおりです。

- スタックオーバーフローが発生してもハンドラに到達できるよう、代替シグナルスタック（`sigaltstack`）上にインストールされます。
- インストール時にレポートディレクトリを事前作成します。
- シグナルパスからフレームを捕捉するために `backtrace` クレートを使用します（厳密にはシグナルセーフではありませんが、開発ツールとしては実用上機能する現実的な選択です）。
- `ulimit -c` が許可している場合にカーネルが引き続きコアダンプを生成できるよう、レポート書き込み後に元のシグナルを再送出（re-raise）します。

重大なフォールトによってグローバルアロケータがポイズン状態になる場合があります。その場合、JSON の書き込みに失敗し、標準エラー出力への短い通知のみが残ることがあります。その通知にもレポート ID が含まれているため、後続の実行で 2 つのイベントを関連付けることができます。

## 設定 {#configuration}

上記の動作はすべて `verum_error.crash.CrashReporterConfig` によって制御されます。

| フィールド | デフォルト | 制御対象 |
|-------|---------|------------------|
| `app_name` | `"verum"` | 5 か所にそのまま表示されるブランド文字列：ログヘッダの `=== {Titlecased} crash report ===`（先頭文字が自動的にタイトルケース化されます）、人間向けレポートの `Build: {app_name} {ver} (...)` 行、JSON エンベロープの `environment` ブロック内の `app_name` フィールド、標準エラー出力のプレフィックス `{app_name}: internal compiler error...`、およびクラッシュ後に表示される `` run `{app_name} diagnose bundle` `` ヒント。組み込み側はこれを上書きすることで、すべての表示面を一括でリブランドできます。 |
| `app_version` | `env!("CARGO_PKG_VERSION")` | `EnvSnapshot.verum_version`（スキーマ安定性のためこの名前で維持）にミラーリングされ、人間向けレポートの Build 行に出力されます。 |
| `build` | `BuildIdentity::default()` | 組み込み先実行ファイルのプロファイル、ターゲット、ビルドホスト、コンパイラバージョン、Git リビジョン、dirty 状態、タイムスタンプ。未指定のフィールドは `not supplied` となり、CLI は自身の埋め込み識別情報を渡します。 |
| `report_dir` | `None` | 未設定の場合は `default_report_dir()` が使われます。`HOME`（または `USERPROFILE`）が解決できる場合は `~/.verum/crashes/`、解決できない場合（ヘッドレス CI コンテナなどが該当）は `$TMPDIR/verum-crashes` になります。シグナルハンドラが作成せずに済むよう、インストール時に作成されます。 |
| `retention` | `50` | 書き込み成功のたびに古いレポートがローテーション削除されます。ローテータは mtime が最も古いものから削除します。 |
| `capture_backtrace` | `true` | ユーザーが環境変数を設定していない場合でもシンボライザがフレームを捕捉できるよう、`RUST_BACKTRACE=1` を強制設定します。 |
| `install_signal_handlers` | `true` | Unix：`sigaltstack` 経由の代替シグナルスタック上で `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` を捕捉。Windows：`SetUnhandledExceptionFilter` を使用。ホストプロセスが独自のハンドラを所有している場合は `false` に設定します。 |
| `redact_sensitive_env` | `true` | `true` の場合、名前に `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE`（大文字小文字を区別しない部分文字列）が一致する環境変数は、ホワイトリストを通過しても `<redacted>` として出力されます。生の環境変数が必要な開発環境でのみ `false` に設定してください。 |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | クラッシュ時の「Please file an issue at:」行の下にそのまま出力されます。組み込み側は自身のトラッカーを指すように設定します。 |

コンパイラを組み込むダウンストリームツールは、クラッシュ表示が適切なバグトラッカーを指すよう、自身に適した `app_name` と `issue_tracker_url` を指定してインストールする必要があります。`app_name` はユーザー向けのすべてのレンダリング面（ログヘッダ、ビルド行、JSON エンベロープ、標準エラー出力のブランディング、`diagnose bundle` ヒント）に伝播するため、1 か所を上書きするだけでレンダリングコードに一切触れることなくレポーター全体をリブランドできます。

実際には、組み込み側は `CrashReporterConfig` を構築し、`app_name` と `issue_tracker_url` に自身の識別子を設定し、`build` を通じて埋め込みの `BuildIdentity` を供給したうえで、`verum_error.crash.install(cfg)` を呼び出します。エラー処理ライブラリは、アプリケーションの識別情報を自身のコンパイル情報や実行時環境変数から導出することはありません。

ヘッダは先頭文字をタイトルケース化するため、`myapp` は `Myapp` として出力されます。小文字の `app_name` は、小文字のツール名というシェルの慣例に合わせて、標準エラー出力のプレフィックスと `diagnose bundle` ヒントでそのまま使用されます。

## レンダリング設定ノブ {#render-configuration-knobs}

`verum_diagnostics::Renderer` を直接駆動する組み込み側は、`RenderConfig` を通じて出力形式を制御します。ドキュメント化されたすべてのフィールドはコンシューマによって尊重されます（機能しないダミー設定はありません）。

| フィールド | デフォルト | 制御対象 |
|---|---|---|
| `colors` | `true` | 重大度やスパンの周囲の ANSI エスケープコード。 |
| `context_lines` | `2` | ラベル付けされた各行の上下に表示されるコンテキスト行数。 |
| `show_line_numbers` | `true` | `false` の場合、下流のパーサのためにパイプ文字（`\|`）の配置が揃うよう、ガターは同じ幅のスペースでパディングされます。 |
| `max_line_width` | `120` | ソース行のレンダリング幅の上限。上限を超える行は省略記号サフィックス付きで出力されます（UTF-8 セーフな文字数単位のスライス）。`0` で切り詰めを無効にします。ミニファイされたソースの処理時に診断情報のサイズを制限します。 |
| `show_source` | `true` | ファイルスニペットブロックのマスタースイッチ。 |
| `show_suggestions` | `true` | インラインの修正提案（fix-it）の表示を切り替えます。 |
| `show_doc_urls` | `true` | `verum-lang.org/errors/<code>` URL フッターの表示を切り替えます。 |
| `unicode_output` | `true` | 罫線および矢印グリフと ASCII フォールバックの切り替え。 |
| `terminal_width` | `80` | `Renderer::terminal_width()` 経由の読み取り用ミラー。レンダラ自体は自動折り返し（soft-wrap）を行いません（端末が自動的に行うため）。この値は外部のコンポーザ（JSON-RPC にフレーミングする LSP サーバーや CI のプリティプリンタ）が設定された幅を参照できるよう公開されています。 |
| `relative_paths` | `false` | `true` の場合、ファイルスニペットヘッダは絶対パスから CWD プレフィックスを取り除きます。何らかの失敗時（CWD の取得エラー、異なるファイルシステムマウント、パスが CWD 配下でない場合）は元のパスにフォールバックします。 |

## 関連項目 {#see-also}

- **[リファレンス → CLI コマンド — `verum diagnose`](/ja/docs/reference/cli-commands#verum-diagnose)** — 完全なフラグリファレンス。
- **[ガイド → トラブルシューティング](/ja/docs/guides/troubleshooting)** — よくあるエラーの対処法。
- **[コミュニティ → コントリビュート](/ja/docs/community/contributing)** — コンパイラのバグ報告方法。
