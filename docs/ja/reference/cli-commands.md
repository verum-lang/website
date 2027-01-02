---
sidebar_position: 5
title: CLI コマンド
description: "Verum ドキュメント: CLI コマンド。"
locale: "ja"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/ja/docs/reference/cli-commands"
---

# CLI コマンド {#cli-commands}

`verum` コマンドの完全なリファレンスです。使い方を重視した概要については、**[ツール → CLI](/ja/docs/tooling/cli)** を参照してください。

## プロジェクト {#project}

### `verum new <name>` {#verum-new}

新しい Verum プロジェクトを作成します。

フラグ:
- `-p, --profile <application|systems|research>` — 利用可能な機能を制御する言語プロファイル。
- `-t, --template <binary|library|web-api|cli-app>` — スキャフォールドするプロジェクトテンプレート（デフォルト `binary`）。
- `--lib` — ライブラリプロジェクトを作成します（`--template library` の短縮形）。
- `--vcs <git|none>` — 初期化するバージョン管理システム（デフォルト `git`）。
- `--path <DIR>` — `./<name>` の代わりにカスタムディレクトリにプロジェクトを作成します。

### `verum init --profile <PROFILE>` {#verum-init-profile}

現在のディレクトリで Verum プロジェクトを初期化します。

フラグ:
- `-p, --profile <application|systems|research>`（必須） — 利用可能な機能を制御する言語プロファイル。
- `-t, --template <binary|library|web-api|cli-app>` — スキャフォールドするプロジェクトテンプレート（デフォルト `binary`）。
- `--lib` — ライブラリプロジェクトを作成します（`--template library` の短縮形）。
- `--force` — 既存の `verum.toml` を上書きします。
- `--name <NAME>` — プロジェクト名を上書きします（デフォルト: カレントディレクトリ名）。

### `verum deps add <name>` {#verum-deps-add}

依存関係を追加します。フラグ:
- `--version <version>` — バージョンを固定します。
- `--dev` — 開発時のみの依存関係として追加します。
- `--build` — ビルド時のみの依存関係として追加します。

### `verum deps remove <name>` {#verum-deps-remove}

依存関係を削除します。

フラグ: `--dev`、`--build` — dev / build セクションから削除します。

### `verum deps update [<package>]` {#verum-deps-update}

依存関係を更新します（すべて、または指定した 1 つ）。

### `verum deps list` {#verum-deps-list}

フラグ:
- `--tree` — ツリー形式で表示します。

## ビルドと実行 {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` はプロジェクトまたは単一の `.vr` ファイルをコンパイルします。`PATH` を省略すると、現在のプロジェクトをビルドします。

フラグ:
- `--profile <NAME>` — ビルドプロファイル名を指定します。
- `--refs <managed|checked|mixed>` — 参照安全モード（`managed`、`checked`、または `mixed`）を指定します。
- `--release` — `--profile release` と同じプロファイルを選択します。プロジェクトの既定値は `dev` です。
- `--target <triple>` — クロスコンパイルを行います。
- `--target-cpu <CPU>` — ターゲットの CPU モデルを選びます。AVR ボードでは搭載されているマイクロコントローラーに合わせて `atmega328p` などのモデルを選びます。
- `--target-features <FEATURES>` — 機能を空白を入れずにカンマで区切り、`+` または `-` を付けて有効化または無効化します。値がマイナスで始まる場合は `=` を使います。これらのオプションは `[llvm].target_cpu` と `[llvm].target_features` を個別に上書きします。
- `--features <list>` — 機能フラグを有効化します。
- `--all-features`、`--no-default-features`。
- `-j <N>` / `--jobs <N>` — 並列ジョブ数を指定します。
- `--timings` — フェーズごとの所要時間レポートを出力します。
- `--verify <strategy>` — 検証戦略を上書きします
  （`runtime | static | formal | fast | thorough | certified | synthesize`）。
- `--smt-stats` — コンパイル後に検証ルーティングのテレメトリを出力します。
- `--lto <thin|full>`、`--static-link`、`--strip`、`--strip-debug`。
- `--emit-obj` — リンクせずに再配置可能なオブジェクトファイル（`.o`）を生成します。`--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-vbc` とは併用できません。
- `--emit-asm` — リンクせずに指定したターゲットのアセンブリコード（`.s`）を出力します。
- `-o <FILE>` / `--output <FILE>` — `--emit-obj` または `--emit-asm` 使用時のみ出力ファイルを指定できます。入力と異なるパスを選んでください。相対パスはコマンド実行時の作業ディレクトリを基準にします。
- `--emit-llvm`、`--emit-bc`、`--emit-types`、`--emit-vbc`。
- `--windows-subsystem <console|gui>` — Windows PE サブシステム（デフォルトは `console`、または `gui`。Windows 以外のターゲットでは無視されます）。
- `--keep-temps` — 中間生成物を保持します。
- `--deny-warnings`、`--strict-intrinsics`、`--strict-codegen`、`--lenient`。
- `-D <lint>`、`-W <lint>`、`-A <lint>`、`-F <lint>`。

プロジェクトまたは単一の `.vr` ファイルで公開 API の説明を必須にし、コード生成前に記述の不整合を検出するには、次のオプションを指定します。

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| コード | ビルド時の規則 | 既定値 | 修正方法 |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | 公開宣言の直前に `///` で説明を追加します。 |
| `DOC002` | `doc_integrity` | `-W` | `[Type](#Type)` のようなリンクは、同じモジュール内の参照可能な宣言を一意に指定します。 |
| `DOC003` | `doc_integrity` | `-W` | `@param` の後に宣言どおりの引数名と説明を同じ行に記述します。各引数の記述は 1 回に限ります。 |
| `DOC004` | `missing_param_docs` | `-A` | 名前付きの各引数に、シグネチャ上の名前を使って `@param value 説明` を追加します。 |
| `DOC005` | `doc_integrity` | `-W` | `verum,check` コードブロックの構文を修正します。通常の `verum` の例は構文解析の対象外です。 |
| `DOC006` | `doc_integrity` | `-W` | 各公開宣言に一意のアンカーを割り当てます。 |

`-A` で規則を無効化し、`-W` で警告を出します。`-D` と `-F` は違反時にビルドを失敗させます。最も厳しい設定が優先されます。`-D warnings` は警告をエラーに変えますが、`-A` の規則は無効のままです。

### `verum run [FILE]` {#verum-run-file}

単一の `.vr` ファイル（デフォルトはインタープリタ）、プロジェクトディレクトリ（設定された `[codegen].tier`、デフォルトは `aot`）、または標準入力からスクリプトを実行する `-` を実行します。

フラグ:
- `-e, --eval <EXPR>` — インラインの Verum コードまたは式をメモリ上で直接評価します（純粋な式は自動出力され、複数文のスクリプトはそのまま実行されます）。
- `--interp` — Tier 0 VBC インタープリタで実行します（プロジェクトの実行ティアを上書きします）。
- `--aot` — LLVM AOT でネイティブコンパイルして実行します（`--interp` と排他的です）。
- `--tier <interpret|aot>` — `[codegen].tier` を上書きする明示的な実行ティア指定。
- `-r, --release` — 選択した実行ティアを維持して `release` の設定を適用します。スクリプトで `[profile].opt-level` を明示すると、その値が優先されます。
- `--timings` — キャッシュを使った場合も含め、実際の実行経路と所要時間を `stderr` に出力します。AOT ではネイティブプログラムの起動直前に計測を終了します。
  プロジェクトのルートで `verum run --interp --timings .` を再実行します。`ProjectCachedVbc` はインタープリタがキャッシュ内のバイトコードを再利用したことを、`ProjectInterpreter` は Verum がプロジェクトを再コンパイルしたことを示します。
  VM 実行時はバイトコードのキャッシュがヒットした場合も、`stderr` に `Baseline JIT` とそれに続く JSON が出力されます。`policy` は実行許可、`code_bytes` は生成バイト数を示し、`returned` はループの正常終了を含む VM への論理的な復帰回数を表します。
- `--allow <SCOPE>`（複数回指定可能） — スクリプトの権限を追加付与します（`<kind>[=<targets>]` 形式、例: `fs:read=./data`、`net=api.example.com:443`、`env=APP_MODE`）。
- `--allow-all` — すべてのスクリプト権限種別を無条件で付与します（`--deny-all` と排他的）。
- `--deny-all` — フロントマター宣言を含むすべてのスクリプト権限を無効化します（`--allow-all` と排他的）。
- `--stdin-filepath PATH` — 標準入力（`-`）から読み込んだコードを、ファイルに書き出すことなくこのプロジェクトファイルとして解決します（プロジェクト内のインポートも含みます）。
- `--stdin-mode source|script` — その標準入力エントリに対する構文解析ポリシーを指定します。`source` はモジュール宣言とスクリプトヘッダーを保持します。`script` はトップレベルの裸の文も許可します。`--stdin-filepath` が必須です。省略した場合、CLI の標準入力スクリプト用デフォルト動作が維持されます。インポートされたファイルは、それぞれのソースで宣言されたモードを保持します。
- `--` より後の引数はプログラムにそのまま渡されます。
- `--runtime-report FILE` — 有界の CBGR（ケイパビリティ付き世代参照）エラー、VBC（Verum バイトコード）メソッドディスパッチ計測結果、および非同期タスクの結果を書き出します。`--interp` とソースファイル、標準入力（`-`）、または式（`-e`）の指定が必須であり、プロジェクト実行では使用できません。出力先は新規ファイルでなければならず、既存ファイルやシンボリックリンクは拒否されます。
- `--runtime-run-id ID` — `--runtime-report` 用の任意の実行識別子です。省略時は UUID が生成されます。1〜128 文字の ASCII 英数字、`-`、`_`、`.` を指定できます。

ランタイムレポートは、提出されたソースバイト列と CLI が準備したソースを別個に識別します。`-e` の場合、提出されたソースは生成された `print` 文になります。コンパイラが拒否した場合は観測結果が得られず、プロセスを強制終了すると不完全なレポートが残ることがあります。コンシューマは利用前にスキーマ、実行識別子、ソースハッシュを確認する必要があります。キャプチャ制限およびソースナビゲーションについては、[Studio のランタイム観測](../tooling/studio.md#inspect-runtime-diagnostics)を参照してください。ランタイム観測は、未実行パスのメモリ安全性を確立するものではありません。

### `verum check [PATH]` {#verum-check-path}

型チェックのみを実行します。

フラグ:
- `--workspace` — すべてのワークスペースメンバーをチェックします。
- `--parse-only` — 構文チェックの直後に明示的に終了します。
- `--script` — 選択したエントリファイルでトップレベル文を許可します。プロジェクトや `--workspace` とは併用できません。

通常のチェックでは型解析が実行されます。`@skip`、`@test: parser`、`@expect` といったテストランナー用コメントはコンパイラのチェック動作を変更しません。

エラー `0` 件のプロジェクトチェック結果は、`target/.verum-check-cache/v1.bin`（`CheckCache`）にディスクキャッシュされます。キーとなる BLAKE3 プロジェクトフィンガープリントは、コンパイラバイナリの同一性、解決済み標準ライブラリの同一性と上書き設定、ターゲット／cfg／検証／言語オプション、マニフェストバイト列、およびプロジェクトとローカルのパス依存 cog にわたるソート済みのすべての `(module_path, physical_path, content_blake3)` をカバーします。失敗した実行はキャッシュされず、警告を含む正常終了はウォームヒット時にシリアライズ済みの診断をそのまま再生します。キャッシュをバイパスするには `VERUM_NO_CHECK_CACHE=1` を設定してください。

### `verum test` {#verum-test}

`tests/` と `core-tests/` 内の `@test`、`@property`、`@test_case` 関数を検出し、バイナリに組み込まれた事前コンパイル済み標準ライブラリアーカイブ（`runtime.vbca` および `runtime.core_metadata`）に対して実行します。隣接する `core/` ソースディレクトリは不要です。実行ティアは `--interp` / `--aot` で制御されます（デフォルトは AOT ですが、プロパティテストは設定にかかわらず常にインタープリタ経由で実行されます — 詳細は **[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** を参照してください）。

`mod.vr` を含む `core/` ディレクトリ内のパッケージ名が `core` の場合に限り、`../core-tests/` も検索します。

フィルタリング:
- `--filter <STR>` — テスト名の部分文字列一致で絞り込みます。
- `--exact` — 部分文字列ではなく完全一致を要求します。
- `--skip <PATTERN>` — テスト名に `PATTERN` を含むテストを除外します（複数回指定可能）。
- `--include-ignored` — `@ignore` 指定されたテストを含め、すべて実行します。
- `--ignored` — `@ignore` 指定されたテストのみを実行します。
- `--list` — 検出されたテストを表示し、実行せずに終了します。

ティア:
- `--interp` — Tier 0 インタープリタ。複数のテストファイルを選んだ場合、通常はファイルごとに個別のプロセスを起動します。
- `--aot` — テストごとに Tier 1 ネイティブバイナリを生成（デフォルト）。
- `--tier interpret|aot` — 同上（ロング形式）。

ランタイム:
- `--release`。
- `--nocapture` — stdout/stderr を抑制しません。
- `--test-threads <N>` — 状態ディレクトリが同じ実行では、`--interp` と `--aot` で合計 2 枠を共有します。テストスイートを逐次実行するには `--test-threads 1` を指定します。
- `--coverage` — AOT テストバイナリで関数ごとのエントリカウンタによるカバレッジ計測を有効にします（外部プロファイルエクスポートなし）。

出力:
- `--format pretty|terse|json|junit|tap|sarif`（デフォルト `pretty`）。`json` は NDJSON（テストごとに 1 イベントとサマリー）です。`junit`、`tap`、`sarif` はプリアンブルを抑制し、CI 取り込み用に単一のパース可能なドキュメントを出力します。

### `verum bench` {#verum-bench}

`@bench` 関数を検出し、時間予算駆動型サンプリング（Criterion 規約）を用いて関数ごとの実行時間を計測します。

フィルタリング:
- `--filter <STR>`。

ティア:
- `--interp` / `--aot` / `--tier interpret|aot` — デフォルトは AOT です。インタープリタはインプロセスで動作します（`fn main()` は不要）。AOT は `@bench` 関数ごとに 1 つのドライバーバイナリを合成します。

サンプリング:
- `--warm-up-time <SECS>`（デフォルト `3.0`）。
- `--measurement-time <SECS>`（デフォルト `5.0`）。
- `--min-samples <N>`（デフォルト `10`）。
- `--max-samples <N>`（デフォルト `100`）。
- `--sample-size <N>` — 固定の反復回数（時間予算を上書きします）。

出力:
- `--format table|json|csv|markdown`（デフォルト `table`）。報告される統計値は、中央値、平均、標準偏差、MAD、ブートストラップ 95 % 信頼区間、Tukey 1.5×IQR 外れ値数です。

ベースライン:
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`。
- `--baseline <NAME>` — 現在の実行結果と保存済みベースラインの差分を比較します。
- `--noise-threshold <PCT>`（デフォルト `2.0`） — これ未満の割合の性能劣化をノイズとして分類します。

### `verum fmt` {#verum-fmt}

フラグ:
- `--check` — 未フォーマットの場合にエラー終了します（CI モード）。
- `--stdin` — 標準入力からソースを読み込み、フォーマット済み出力を標準出力へ書き出します。
- `--stdin-filename <PATH>` — `--stdin` から読み込む際の診断表示に使用するファイル名です。
- `--threads <N>` — 複数ファイルフォーマット時のワーカースレッド数です。
- `--on-parse-error <MODE>` — ファイルの構文解析が失敗した際の挙動（`fallback`、`skip`、または `error`。デフォルトは `fallback`）です。
- `--verbose`。

### `verum lint` {#verum-lint}

Verum の静的解析スイートです。`verum.toml` の `[lint]` ブロックで設定できます。完全なスキーマ（ルールごとの重大度、プロファイル、ファイルごとの上書き、アーキテクチャ階層化、命名規約、さらに Verum 固有の篩型 / ケイパビリティ / コンテキスト / CBGR ティア / 検証ポリシーブロック）については、**[リファレンス → Lint 設定](/ja/docs/reference/lint-configuration)** を参照してください。

フラグ（既存の `--fix` / `--deny-warnings` を拡張）:

- `--fix` — 利用可能な自動修正を適用します。
- `--deny-warnings` — すべての警告をエラー扱いにします（CI ゲート）。
- `--profile <NAME>` — `[lint.profiles.<NAME>]` を適用します。環境変数 `VERUM_LINT_PROFILE` でも選択できます。
- `--explain <RULE>` — ルールのドキュメント、違反例、推奨される修正方法を出力します。
- `--open` — ルールのオンラインドキュメントページをシステムブラウザで開きます（`--explain <RULE>` が必須）。
- `--inspect` — 保存済みワークスペースソースを検査し、レビュー済み編集内容を含むリビジョン紐付き JSON レポートを出力します（標準 lint フラグとは排他的）。
- `--list-rules` — 既知のすべてのルールとそのカテゴリ、デフォルトの重大度を一覧表示します。
- `--validate-config` — 設定ローダーのバリデータのみを実行し、0 または非 0 で終了します。pre-commit フックで使用します。
- `--since <GIT_REF>` — 指定した ref（`HEAD~1`、`origin/main`、`abc123` など）以降に変更されたファイルのみを lint します。
- `--severity <LEVEL>` — 指定レベル以上のみを報告します（`error | warn | info | hint`）。
- `--format <FMT>` — `pretty`（デフォルト） | `human` | `json` | `sarif` | `github-actions`（`gha`） | `tap`。
- `--watch` — ファイル変更時に再 lint します。初回スキャンを実行した後、ウォッチャーが FS イベントをデバウンス（300 ms）してパイプラインを再実行します。バナー行（`Watching for changes`、`change detected`）は stderr に出力されます。
- `--watch-clear` — `--watch` と同様ですが、各再実行の前に画面をクリアします（ANSI `2J` + カーソルホーム）。
- `--threads <N>` — ファイル単位フェーズの rayon ワーカー数。`0` で逐次実行（デバッグ補助）。デフォルトは論理 CPU 数です。
- `--no-cache` — 今回の実行ではファイルごとのダイジェストキャッシュをバイパスします（`VERUM_LINT_NO_CACHE=1` でも同様）。
- `--clean-cache` — `target/lint-cache/` を消去して終了します。冪等です。
- `--baseline <FILE>` — 事前に記録された抑制セットを読み込み、エントリに一致する現在の問題をサイレント化します（件数行を出力します）。
- `--write-baseline` — 現在の実行で検出された問題セットを `.verum/lint-baseline.json`（または `--baseline` で渡されたパス）にスナップショット保存し、問題件数にかかわらず終了コード 0 で終了します。
- `--no-baseline` — デフォルトパスのファイルが存在する場合でも、ベースライン読み込み経路を無効化します。
- `--max-warnings <N>` — 警告数が `N` を超えた場合に実行を失敗させます（両方指定時は `--deny-warnings` に優先し、`N=0` は `--deny-warnings` と同等です）。
- `--new-only-since <GIT_REF>` — `--since` と同様ですが、さらに `<GIT_REF>` 時点でも存在していた問題を除外し、現在のブランチで新たに導入された問題のみを表示します（`--since` とは排他的）。
- `--list-groups` — すべての lint グループ（`verum::correctness`、`verum::strict`、`verum::pedantic`、`verum::nursery`、`verum::deprecated`）と各グループに含まれるルールを一覧表示します。

`verum lint` のルールごとの重大度上書きは、`verum.toml` の `[lint.severity]` またはソース内の `@allow` / `@warn` / `@deny` 属性で設定します。`-D` / `-W` / `-A` / `-F` フラグは、`verum lint` ではなく `verum build` のコンパイラ lint に適用されます。

#### `--format json` での出力順序 {#output-ordering-with-format-json}

`--format json` が有効であり、かつ `--baseline` / `--write-baseline` / `--fix` のいずれも指定されていない場合、`verum lint` は**ストリーミングモード**で動作し、各ファイルのファイル単位フェーズが完了した直後にその診断結果を stdout へフラッシュします。出力順序は非決定的（ワーカースレッドの完了順）です。スキーマ上で安定した識別子は `(rule, file, line, column)` であるため、ソート済みリストが必要なコンシューマはこれらのキーで事後ソートしてください。その他のフォーマット（pretty / human / sarif / tap / gha）および baseline / fix 経路では、従来通りのソート順で単一ブロックにバッファリングされます。

### `verum doc` {#verum-doc}

プロジェクトのルートで実行します。生成ツールは `src/**/*.vr` の `//!` からモジュールの概要を、`///` または `@doc` から説明を読み取ります。独立した `.md` ファイルは対象外です。

- `--format <html|markdown|md|json>` — 公開 API の索引とモジュールごとのページを `target/doc` に出力します。索引は既定で `index.html`、Markdown のどちらの指定でも `index.md`、JSON では `index.json` です。
- `--document-private-items` — 非公開宣言も含めて別の `target/doc-private` に出力します。公開するのは公開 API のディレクトリだけにしてください。
- `--open` — 生成に成功すると索引を開きます。
- `--no-deps` — 現在のプロジェクトだけを対象にします。既定の動作と同じです。

文書の不備は診断として報告されます。ソースの構文解析に失敗すると、不完全なページが残り（JSON では `"partial": true`）、終了コードは 0 以外になります。生成ツールは例の型検査や実行を行いません。検証アノテーションは要求された検証を表します。証明結果は別途確認してください。

### `verum doc-render` {#verum-doc-render}

自動論文ドキュメントジェネレータ — 相互参照を含む `.vr` ドキュメント群（定理、引用）を単一の公開可能な成果物としてレンダリングします。サブコマンド:

- `render` — コーパスを単一のドキュメントとしてレンダリングします。
- `graph` — 引用グラフ（引用元 → 引用先）をエクスポートします。
- `check-refs` — 壊れた相互参照を監査し、未解決の引用があれば**非 0 で終了**します（CI 向け）。

共通フラグ: `--verbose` / `--quiet`、`--color <auto|always|never>`。

### `verum clean` {#verum-clean}

フラグ:
- `--all` — `target/` だけでなくキャッシュもすべて消去します。

### `verum watch [COMMAND]` {#verum-watch-command}

ソース変更を監視し、プロジェクト（`build`、`test`、`run`）を再ビルドするか、単体の `.vr` スクリプトを再実行します。`COMMAND` のデフォルトは `build` です。`--` 以降の引数は監視対象スクリプトへ転送されます。

フラグ:
- `--clear` — 各実行の前にターミナルをクリアします。
- `--aot` — 監視対象スクリプトをインタープリタではなく Tier 1 AOT でコンパイル・実行します。

## 検証 {#verification}

### `verum verify [FILE]` {#verum-verify-file}

指定したファイル（`FILE` を省略した場合はプロジェクト全体）に対して形式検証パイプラインを実行します。**[検証 → CLI ワークフロー](/ja/docs/verification/cli-workflow)** も参照してください。

**戦略**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough | certified | compare | cubical | dependent`。**デフォルトは `proof`** です。（`runtime` は実行時チェックのみを実行、`thorough` はループ不変条件と停止性測度を強制、`certified` は SMT 前に証明カーネル構成を再チェック、`compare` は実行時コストと証明コストを比較、`cubical` および `dependent` は専用のタクティクパイプラインを有効にします。）
- `--solver <auto|portfolio|capability>` — デフォルト `auto`。検証ディスパッチモード（`auto`、並列 `portfolio`、または `capability` ルーティング）を選択します。未知の値を指定すると、受け入れ可能な値一覧を添えてエラーになります。
- `--timeout <SECONDS>` — 基本ソルバータイムアウト（デフォルト `120`）。戦略ごとの倍率が適用されます: `fast 0.3×`、`thorough 2×`、`certified 3×`、`synthesize 5×`。
- `--smt-proof-preference <FORMAT>` — `Certified` 戦略で証明トレースをエクスポートする際の優先証明証明書形式（`verum-native | canonical | alethe`）。デフォルトは `verum-native` です。証明書のエクスポートのみに影響し、どの内部エンジンが検証義務を解消するかは変更しません。

**スコープ**:
- `--function <NAME>` — 単一の関数のみを検証します。
- `--diff <GIT_REF>` — 指定した ref（`HEAD~1`、`main`、`origin/main`、`abc123` など）以降にソースが変更された関数のみを検証します。CI に最適です: `verum verify --diff origin/main`。
- `--verify-profile <NAME>` — `verum.toml` の名前付きプロファイル `[verify.profiles.<NAME>]` を適用します。CLI フラグは依然としてプロファイルに優先し、プロファイルはトップレベルの `[verify]` ブロックに優先します。

**予算とキャッシュ**:
- `--budget <DURATION>` — プロジェクトの時間枠を `120s`、`2m`、`1h`、または秒数で指定します。`FILE` を指定した場合は警告が表示され、時間枠は適用されません。
- `--cache` — ディスク上の証明キャッシュ（デフォルトは `.verum/verify-cache`）への書き込みと読み込みを行います。
- `--closure-cache` — 定理ごとの閉包ハッシュに基づく増分検証キャッシュを有効にします（デフォルトのルートは `target/.verum_cache/closure-hashes/`）。
- `--closure-cache-root <PATH>` — 閉包キャッシュのルートディレクトリを上書きします（`--closure-cache` を暗黙的に有効にします）。
- `--distributed-cache <URL>` — `s3://bucket/path` や `redis://host/` などの共有キャッシュを指定します。CI の実行をまたいだ証明再利用のために接続されます。
- `--ladder` — `@verify(strategy)` 検証義務を型付き検証ラダーディスパッチャ経由でルーティングし、定理ごとの判定（`Closed`、`Open`、`DispatchPending`、`Timeout`）を出力します。
  宣言された戦略に `thorough` または `certified` があれば、保留中の定理は `pending_strict` に 1 件だけ加算されます。`totals` の `dispatch_pending` には `pending_strict` が含まれます。`hard_failures` が正なら終了コードは `105` です。`hard_failures = open + timeout + pending_strict`。
- `--ladder-format <plain|json>` — `--ladder` の出力形式（デフォルトは `plain`）。

**プロファイリング**:
- `--profile` — 解析、証明の準備、検証にかかった時間をそれぞれ表示します。
- `--profile-obligation` — `--profile` を有効にし、失敗した検査も含めて所要時間の長い順に最大 10 件を表示します。
- `--export <PATH>` — `--profile` を有効にし、レポートを JSON で保存します。単一ファイルの例は `verum verify src/main.vr --export report.json` です。
  プロジェクトのレポートでは、ファイルごとの結果を `files[].status` に記録します。証明戦略は通常 `mode` に記録されますが、`mode` が `compare` の場合は `comparison_strategy` に記録されます。プロジェクトを `--mode runtime` で比較なしに検査すると、通常のテキストが出力され、`--budget` と `--export` は無視されます。
  定理の結果では最初に `status` を確認します。`timeout` は制限時間の超過、`interrupted` はソルバーの中断、`inconclusive` は検証で結論を出せなかったことを示します。`failed` で `counterexample` が空の場合は、`diagnostic` で証明が完了しなかった理由を確認できます。反例の再現にはモデルが示す値を使います。

**デバッグ**:
- `--dump-smt <DIR>` — 生成されたすべての SMT-LIB クエリを、検証義務ごとに 1 ファイル（`<function>-<idx>.smt2`）としてダンプします。検証器自体は引き続き実行され、ダンプは副作用として行われます。ダンプしたクエリは `--check-smt-formula` で再生できます。
- `--check-smt-formula <SMT_FILE>` — 検証器をバイパスし、生の SMT-LIB 2 ファイルを設定済みソルバーに直接渡して `sat | unsat | unknown` を出力します。位置引数 `FILE` とは併用できません。
- `--solver-protocol` — ソルバーとのすべての送受信を stderr にログ出力します（`[→]` / `[←]` プレフィックス付き）。ソルバー間の挙動差の診断に有用です。
- `--show-cost` — SMT 検証義務のコストモデルを出力します。
- プロジェクトで `--compare-modes` を指定すると、証明の検証と通常のチェックを比較します。

**対話型 / 連携**:
- `--interactive` — 検証義務を 1 つずつステップ実行します。
- `--interactive-tactic` — Ltac2 スタイルのタクティク REPL。ゴールを表示し、タクティクを 1 行ずつ受け付けます。
- `--lsp-mode` — 診断結果を改行区切りの JSON LSP `Diagnostic` として stdout に出力します（人間向けレポートは抑制されます）。JSON-RPC 経由で `verum verify` をパイプ接続する IDE 連携向けです。

### `verum analyze` {#verum-analyze}

静的解析スイートを実行します。

フラグ:
- `--escape` — CBGR エスケープ解析を実行します。
- `--context` — ケイパビリティコンテキスト解析を実行します。
- `--refinement` — 篩型解析を実行します。
- `--all` — すべて実行します。

### `verum audit` {#verum-audit}

マルチモーダルな信頼境界監査ツール — 1 つのコマンドで、明示的フラグによって切り替えられる多くの直交した監査を実行します。デフォルトモード（フラグなし）では **依存関係アドバイザリ** + **定理ごとの coord 監査** を実行します。

フラグ（特定の監査モード。1 つ選択）:
- `--framework-axioms` — すべての `@framework(name, "citation")` マーカーをフレームワーク別にグループ化して列挙します。不正な形式のマーカーがある場合は非 0 で終了します。
- `--kernel-rules` — `verum_kernel` が実装する 38 個のカーネル推論規則を出力します（監査者向けの TCB 列挙: Structural 9、Cubical 6、Refinement 4、Quotient 3、Inductive 3、SMT/Axiom 2、Diakrisis 11）。
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` — 証明アーティファクトの再チェック、カーネル健全性カバレッジの検査、および登録済み信頼拡張のレポート出力を行います。
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — エクスポートされたアーティファクトを設定済みの外部証明器に対してリプレイします。
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` — 独立したチェッカ実装間で証明書の判定結果を比較します。
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` — コード生成パスのアテステーション、リフレクションタワーのレベル、ATS-V アーキテクチャ放電、フレームワーク間ブリッジ放電を検査するか、統合監査バンドルを出力します。
- `--dependent-theorems <AXIOM>` — 推移的な証明が `<AXIOM>` に依存するすべての定理を一覧表示します。
- `--epsilon` — すべての `@enact(epsilon = …)` マーカーを ε プリミティブ別にグループ化して出力します（`--framework-axioms` の双対）。
- `--coord` — 定理ごとの `(Framework, ν, τ)` MSFS 座標（デフォルトで有効。`--no-coord` で引数なし `audit` のデフォルト coord パスを無効化できます）。
- `--accessibility` — `@accessibility(λ)` 注釈を持たない `@enact` / `EpsilonOf` マーカーを検出します（Diakrisis Axi-4 閉包チェック）。
- `--hygiene` — 認識されたすべての自己参照表面形式を提示するアドバイザリチェックを実行します。
- `--hygiene-strict` — すべてのトップレベル自由関数本体を走査して生の `self` を検出する厳格な強制チェックを実行します。メソッド以外の関数は `self` を束縛できません。`E_HYGIENE_UNFACTORED_SELF` 違反があれば非 0 で終了します。
- `--owl2-classify` — OWL 2 分類監査（サブクラス閉包 + 循環 / 非交性違反）。
- `--framework-conflicts` — 既知の非互換フレームワークペア（uip ⊥ univalence など）を検出します。競合があれば非 0 で終了します。
- `--round-trip` — 定理ごとの 108.T ラウンドトリップステータス（Decidable / SemiDecidable / Undecidable）。
- `--coherent` — 定理ごとの `@verify(coherent*)` α-cert ⟺ ε-cert 対応ステータス。
- `--proof-honesty` — [証明本体インベントリ](../verification/proof-honesty.md)。宣言形状、単一適用ターゲット、ファイル診断を報告します。機械可読レポートには `--format json` を使用してください。構文解析やソースチェックがファイルを拒否した場合、コマンドはエラー終了します。
- `--framework-soundness` — 公理ごとの K-FwAx 分類（`sound` / `trivial-placeholder`）。監査時におけるカーネル側 `SubsingletonRegime.ClosedPropositionOnly` ゲートを反映します。
- `--coord-consistency` — 定理ごとの (Fw, ν, τ) 上限不変条件（`consistent` / `verify-lift` / `missing-framework`）。監査時におけるカーネル側 `check_coord_cite` チェックを反映し、`missing-framework` 違反があれば非 0 で終了します。

共通フラグ:
- `--details` — アドバイザリごとの完全な詳細を表示します。
- `--direct-only` — 推移的依存をスキップします。
- `--no-coord` — デフォルト有効の定理ごとの coord 監査を無効化します。
- `--format <plain|json>` — デフォルト `plain`。`json` は CI での強制適用（例: PR が新しいフレームワーク公理依存を追加した場合にビルドを失敗させる）向けの安定したスキーマ出力です。

各監査モードは `--format json` 付きで起動された際、次のいずれかを出力します:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`。

各監査の詳細については次を参照してください:
- [証明の誠実性監査](/ja/docs/verification/proof-honesty)
- [Coord 一貫性 + フレームワーク健全性](/ja/docs/verification/coord-consistency-audit)
- [MSFS 座標](/ja/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

検証ツールチェーンを診断します — リンク済みバックエンド、高度な機能マトリクス（補間、合成、アブダクション）、推奨される機能有効化を表示します。ユーザーコードには触れません。

フラグ: `--json`。

### `verum smt-stats` {#verum-smt-stats}

直近の検証セッションのルーティング統計を読み取ります。

フラグ:
- `--json`。
- `--reset` — 出力後に統計をクリアします。

## 証明ツール {#proof-tooling}

証明レーンのコマンドは、カーネルで検証可能な証明書（`.vproof`）、タクティクスクリプト、および検証キャッシュに対して動作します。これらすべてがグローバルフラグ `--verbose` / `--quiet` / `--color <auto|always|never>` を受け付けます（以下の各コマンド一覧では省略しています）。

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

`.vr` ソースファイルから定理をエラボレートし、カーネルで検証可能な `.vproof` 証明書を生成します。

フラグ:
- `--output-dir <DIR>` — 出力される `.vproof` ファイルのディレクトリ（デフォルト: `<source-dir>/elaborated/`）。
- `--allow-empty` — 証明書が 1 つも生成されなかった場合（すべての定理がスキップされた場合）でも終了コード 0 で終了します。このフラグがない場合、全スキップの実行はエラーになります。空の成功は未接続のゲートと区別がつかず、CI 上で通過と誤認されるためです。

### `verum check-proof <FILE>` {#verum-check-proof}

カーネルを通じて `.vproof` 証明証明書を再検証します。

フラグ:
- `--meta-mode` — 宇宙リフト再チェック: すべての `Universe(n)` を `Universe(n + 1)` として解釈し直し、すなわち厳密により強い宇宙で証明をリプレイしてカーネルを再実行します。閉じた証明書は、任意のより高いリフトで受理されるとき、かつそのときに限りリフト 0 で受理されなければなりません（宇宙累積性）。不一致は、シフト実装のバグか、証明構造内の非健全な宇宙識別子依存のいずれかを示します。公開前の健全性チェックとして有用です。
- `--meta-lift <LIFT>` — 明示的なリフトレベル（`--meta-mode` は `--meta-lift 1`、デフォルト実行は `--meta-lift 0` と同等です）。

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

フォーカスされたゴールに対する証明義務の候補を下書き生成します。

フラグ:
- `--theorem <THEOREM>` — 定理名（診断ラベリングおよび履歴帰属に使用）。
- `--goal <GOAL>` — フォーカスされたゴールの命題表現。複数行のゴールの場合は `--goal -` で標準入力からパイプ入力します。
- `--lemma <NAME:::SIGNATURE>` — スコープ内の補題（複数回指定可能）。
- `--max <MAX>` — 提案の最大数（デフォルト 5）。
- `--format <plain|json>`。

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

失敗した証明に対して、失敗種別に応じた修復案を提示します。

フラグ:
- `--kind <KIND>` — 失敗種別タグ。
- `--field <KEY=VALUE>` — 種別ごとの構造化フィールド（複数回指定可能）。必須キーは種別ごとに異なり、必須キーが欠落している場合はキー名を示した `InvalidArgument` エラーになります。
- `--max <MAX>`（デフォルト 5）、`--format <plain|json>`。

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

ステップごとのタクティクフィードバックを備えたライブ証明 REPL です。サブコマンド:

- `batch` — ファイル（`--commands`）および/または繰り返しの `--cmd` フラグから REPL コマンドを非対話的に実行します（CLI 順に連結されます）。
- `tree` — 一連のタクティクを適用し、得られた証明木を Graphviz DOT 形式で出力します（`dot -Tsvg` に適しています）。カーネルによる拒否があれば非 0 で終了します。

### `verum tactic <COMMAND>` {#verum-tactic}

タクティクコンビネータカタログの操作インターフェースです。サブコマンド:

- `list` — 正規カタログ内のすべてのコンビネータを 1 行の意味論サマリー付きで表示します。
- `explain` — 単一コンビネータの完全な構造化ドキュメントを表示します。
- `laws` — 正規の代数的法則インベントリを表示します。

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

LCF スタイルのフェイルクローズド LLM タクティク提案ツール — 提案はカーネルチェックを通過した場合にのみ受理され、直接信頼されることは決してありません。サブコマンド: `propose`、`audit-trail`、`models`。

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

SMT 証明書の検査およびアダプターレポートです。構造的検査は論理的な証明リプレイではありません。[サポートされる動作](/ja/docs/tooling/cert-replay)を参照してください。サブコマンド: `replay`、`cross-check`、`formats`、`backends`。

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

閉包ハッシュに基づく増分検証キャッシュです。サブコマンド:

- `stat` — サマリー統計: エントリ数、サイズ、ヒット率。
- `list` — キャッシュされているすべての定理名。
- `get` — 単一レコード（フィンガープリント + 判定結果）。
- `clear` — すべてのキャッシュエントリを削除します（冪等）。
- `decide` — キャッシュを照会し、指定したフィンガープリントに対して Skip / Recheck を報告します。

### `verum cubical <COMMAND>` {#verum-cubical}

Cubical / HoTT プリミティブカタログです。サブコマンド:

- `primitives` — すべてのプリミティブを 1 行の意味論サマリー付きで表示します。`--category` で `identity` / `path_ops` / `induction` / `transport` / `composition` / `glue` / `universe` のいずれかに絞り込めます。
- `explain` — 単一プリミティブの完全な構造化ドキュメントを表示します。
- `rules` — すべての計算 / 簡約規則を表示します。
- `face` — 面論理式（例: `i = 0 ∧ j = 1`）を構文解析し検証します。

## プロファイリング {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

ソースファイルまたは現在の cog をチェックし、コンパイラが実行した作業を報告します。セクションフラグを指定しない場合、コマンドは利用可能なすべてのセクションを含めます。

| オプション | レポート内の根拠情報 |
| --- | --- |
| `--cpu`、`--compilation` | チェック全体の経過ウォールクロック時間と、タイミングが記録された個別コンパイラフェーズの経過時間。 |
| `--memory` | コンパイラが記録した参照ティアと、ソースから算出された関数ごとの CBGR コスト見積もり。JSON レポートにはモデルの前提条件が含まれます。 |
| `--cache` | コンパイラの CBGR 解析キャッシュに保持されているエントリ数。 |
| `--all` | 1 回のチェックから得られる 3 つのセクションすべて。 |
| `--functions a,b` | 関数見積もりを完全一致の裸名または修飾名でフィルタリングします。コンパイラのタイミングとティア数はチェック全体を対象とします。 |
| `--hot-threshold PCT`、`--suggest` | モデル化された CBGR オーバーヘッドがしきい値に達した関数をフラグ付けします。デフォルトは 5 パーセントです。 |
| `--precision us`、`--precision ns` | 経過時間をマイクロ秒またはナノ秒単位で表示します。 |
| `--json`、`-o PATH` | 単一の JSON ドキュメントを stdout に出力するか、指定ファイルへレポートを書き込みます。これらのオプションは併用できます。 |

プロジェクトモードでは、通常のプロジェクトチェックの一部としてインポートおよびインストール済み依存関係もチェックされます。チェックエラーがあると異常終了します。プログラムの実行時間を計測するにはベンチマークを使用してください。

## ドキュメントと診断 {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

エラーコード（例: `E0312`、またはプレフィックスなしの `0312`）の詳細な説明を出力します。

フラグ: `--no-color`。

### `verum info` {#verum-info}

コンパイラ情報を表示します。

フラグ:
- `--features` — 有効化されているビルド機能。
- `--llvm` — LLVM バージョン / 機能。
- `--all`。

### `verum diagnose` {#verum-diagnose}

`verum` クラッシュレポーターによって捕捉されたクラッシュレポート（パニックおよび致命的シグナル、`~/.verum/crashes/` 配下に永続化）を検査およびエクスポートします。完全なフォーマット、墨消し（リダクション）ポリシー、および保持ルールについては、**[ツール → クラッシュ診断](/ja/docs/tooling/diagnostics)** を参照してください。

すべてのサブコマンドは、`VERUM_HOME` で上書きされていない限り `~/.verum/crashes/` から読み込みます。

#### `verum diagnose list` {#verum-diagnose-list}

最近のレポートを新しい順に一覧表示します。

フラグ:
- `--limit <N>`（デフォルト 20） — 表示するエントリ数の上限を指定します。

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

単一のレポートを stdout に出力します。デフォルトでは最新のレポートが出力されます。

フラグ:
- `REPORT` — `.log` または `.json` ファイルへのパス。
- `--json` — 人間向けログの代わりに構造化形式で出力します。
- `--scrub-paths` — 出力文字列内の `$HOME` を `~` に、現在のユーザー名を `<user>` に置換します。ディスク上のレポートは変更されません。

#### `verum diagnose bundle` {#verum-diagnose-bundle}

最近のレポート（対になる `.log` + `.json`）を、Issue に添付するのに適した単一の `.tar.gz` にパッケージ化します。

フラグ:
- `-o, --output <path>`（デフォルト `./verum-crash-bundle-<ts>.tar.gz`）。
- `--recent <N>`（デフォルト 5）。
- `--scrub-paths` — アーカイブに格納されるすべてのファイルをサニタイズします。`~/.verum/crashes/` 内の元ファイルには手を加えません。

#### `verum diagnose submit` {#verum-diagnose-submit}

`gh` CLI 経由で最新のレポートを含む新しい GitHub Issue を開きます。パスはアップロード前に必ずスクラブされます。ユーザーが手動で添付できるよう、バンドルパスが出力されます（`gh` CLI は Issue 作成時の添付ファイルを受け付けないため）。

フラグ:
- `--repo <owner/name>`（デフォルト `verum-lang/verum`）。
- `--recent <N>`（デフォルト 3）。
- `--dry-run` — `gh` コマンドを実行せずに出力だけを行います。

`gh auth login` が必要です。`gh` がインストールされていない場合は明確なエラーで終了します。

#### `verum diagnose env` {#verum-diagnose-env}

インストール時にレポーターが捕捉したビルド/ホスト環境のスナップショット（`verum` バージョン、git SHA、ビルドプロファイル、ターゲットトリプル、`rustc --version`、OS、アーキテクチャ、CPU コア数）を出力します。

フラグ: `--json`。

#### `verum diagnose clean` {#verum-diagnose-clean}

クラッシュディレクトリ内のすべてのレポートを削除します。

フラグ:
- `--yes` — 確認プロンプトをスキップします。

## サービス {#services}

### `verum lsp` {#verum-lsp}

ランゲージサーバーです。

フラグ:
- `--transport <stdio|socket>`（デフォルト `stdio`）。
- `--port <N>`（`socket` 時に必須）。
- 言語機能の上書きフラグ。

クライアントは `initializationOptions.verumStdlibSource` を `true` に設定できます。SDK に対応するソースが含まれ、サーバーが `capabilities.experimental.verumStdlibSource` を通知すると、定義への移動や Peek で読み取り専用の `verum-stdlib://<id>/core/…` 文書を開けます。本文の取得には、サーバーから返された URI をそのまま `verum/stdlibSource` に渡します。

### `verum dap` {#verum-dap}

デバッグアダプターです。

フラグ: `lsp` と同じ形式です。

## 対話型ツール {#interactive}

### `verum repl` {#verum-repl}

フラグ:
- `--preload <file>`。
- `--skip-verify`。

### `verum studio [WORKSPACE]`（エイリアス `verum playground`） {#verum-studio-workspace-alias-verum-playground}

ローカル環境、あるいはリモートの開発・ビルド・GPU ノード上でグラフィカルワークスペースを開きます。`WORKSPACE` のデフォルトは現在のディレクトリ（`.`）です。

フラグ:
- `--host <IP_OR_HOST>` — バインドするインターフェース IP またはホスト名（デフォルト `127.0.0.1`、`VERUM_STUDIO_HOST` でも指定可能）。リモートノードホスティングには `0.0.0.0`、`::`、または特定の LAN / WireGuard / Tailscale IP を使用します。
- `--port <PORT>` — TCP 待受ポート（`0` を指定すると空いているエフェメラルポートを選択します）。
- `--public-origin <ORIGIN>`（複数回指定可能） — リバースプロキシ経由で公開する際の明示的なパブリックオリジン（例: `https://studio.node1.example.com`、カンマ区切りの `VERUM_STUDIO_PUBLIC_ORIGIN` でも指定可能）。許可される `Host` および `Origin` ヘッダーを固定します。
- `--token <TOKEN>` — 任意の事前共有 Bearer セッショントークン（空白を含まない印字可能文字 24 文字以上、`VERUM_STUDIO_TOKEN` でも指定可能）。省略した場合、Studio は起動時に新しい 256 ビット CSPRNG トークンを生成します。
- `--codex <PATH>` / `--agy <PATH>` — ローカルの Codex または Antigravity CLI 実行ファイルを指定します。
- `--proof <PATH>` — `verum-source-replay` ソース証明ワーカーを指定します。

`--public-origin` なしでワイルドカードアドレス（`0.0.0.0` または `::`）にバインドした場合、Studio はブラウザーの `Origin` のホスト・ポートが `Host` と一致することを要求します。Studio はバインド先リスナーで平文 HTTP を提供するため、ループバック外に公開する際は HTTPS リバースプロキシ、WireGuard/Tailscale、または SSH ポートフォワーディングで TLS を終端してください。

**[Verum Studio](/ja/studio)** および **[Studio リファレンスマニュアル](../tooling/studio.md#local-and-remote-node-hosting)** を参照してください。

### `verum cache <COMMAND>` {#verum-cache}

ディスク上の VBC キャッシュを確認・管理します。スクリプトとローカルプロジェクトは同じディレクトリに別々のエントリを保存します。既定のディレクトリは `$HOME/.verum/script-cache` です。どのサブコマンドでも `--root <DIR>` で別のディレクトリを指定できます。

外部依存関係や環境変数による設定の上書きがないローカルプロジェクトでは、前回の検査でエラーも警告も出なかった場合に、インタープリタがバイトコードを再利用することがあります。再利用の前に、Verum はマニフェスト、ソースファイルの一覧、各ファイルの内容に変更がないことを確認します。

サブコマンド:
- `path` — 解決されたキャッシュルートディレクトリを出力します。
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — キャッシュ済みエントリを表示します（`--limit 0` で無制限、`--json` は NDJSON を出力）。
- `clear [-y|--yes]` — キャッシュ内の全エントリを削除します（`--yes` で確認プロンプトをスキップ）。
- `gc [--max-size BYTES] [--dry-run]` — 合計サイズが `--max-size` 以下になるまで最も古いアクセス時刻のエントリから削除します（`K`/`M`/`G` バイナリ接尾辞に対応、デフォルト `256M`）。
- `show <KEY>` — 64 文字の BLAKE3 16 進キーまたは一意なプレフィックス（4 桁以上の 16 進文字）で 1 件のエントリのメタデータを表示します。

### `verum serve --agent` {#verum-serve-agent}

`Content-Length` フレーミングを用いた JSON-RPC により、stdio 上で機械向け Agent プロトコルを提供します（`stdout` にはプロトコルフレームのみを出力します）。

### `verum hooks <COMMAND>` {#verum-hooks}

現在のリポジトリにおける Verum 管理の git フックを管理します。

サブコマンド:
- `install` — `verum lint --since HEAD --severity error` と `verum fmt --check` を実行する `.git/hooks/pre-commit` をインストールします。
- `uninstall` — Verum 管理の pre-commit フックを削除します（Verum 管理外のフックの削除は拒否します）。
- `status` — フックがインストールされており Verum によって管理されているかを報告します。

## 診断、パリティ、およびアーキテクチャ {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

ツールチェーンのインストール状態ヘルスチェックを実行します。

フラグ:
- `--json` — 人間向け出力の代わりに、チェックごとに 1 つの NDJSON オブジェクトを出力します。
- `--strict` — 失敗時だけでなく警告時にも非 0 で終了します。

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

`.vr` ファイルを VBC インタープリタと LLVM AOT で 1 回ずつ実行します。実行に失敗した場合、実行経路を確認できない場合、または `stdout` が 1 バイトでも異なる場合は終了コード `3` を返します。

フラグ:
- `--json` — 機械可読なパリティレポートを出力します。

### `verum inspect <BINARY>` {#verum-inspect}

ソースファイルを必要とせず、コンパイル済み Verum AOT バイナリに埋め込まれた ATS-V `Shape` マニフェストを読み取ります。

フラグ:
- `--json` — 生のマニフェスト JSON を出力します。

### `verum arch <COMMAND>` {#verum-arch}

ATS-V アーキテクチャ型システム（Architectural Type System）の操作を行います。

サブコマンド:
- `query` — 推論された推移的ケイパビリティサーフェス、`@arch_module` ピン、および双方向判定を検査します（`--json` で機械契約を出力します）。
- `explain` — cog に対する構造化 `Shape` データ、アンチパターン検出結果、および提案を出力します。
- `catalog` — 正規のアンチパターンコード（`ATS-V-AP-NNN`）を一覧表示します。
- `check` — `.vr` ファイルを構文解析し、`@arch_module(...)` 属性を抽出してアンチパターンカタログを実行し、違反を報告します。

### `verum benchmark <COMMAND>` {#verum-benchmark}

複数の証明システムを横断して形式検証ベンチマークスイートを実行および比較します。

サブコマンド:
- `run` — 単一システムに対してスイートを実行し、生の結果を出力します。
- `compare` — 複数システムに対して実行し（`--system` で対象を絞り込み可能）、比較マトリクスを出力します。
- `metrics` — サポートされているメトリクスとその `higher_is_better` の向きを一覧表示します。

## パッケージング {#packaging}

### `verum package publish` {#verum-package-publish}

レジストリに公開します。

フラグ:
- `--dry-run`。
- `--allow-dirty` — 未コミットの変更があっても公開を許可します。

### `verum package search <query>` {#verum-package-search}

フラグ: `--limit <N>`（デフォルト 10）。

### `verum package install <name>` {#verum-package-install}

フラグ: `--version <version>`。

### `verum cog precompile` {#verum-cog-precompile}

ローカルの cog を `.vbca` アーカイブへ事前コンパイルします — 標準ライブラリ自体のベイク処理と同じグローバル登録パイプラインをあなたの cog に適用します。`Verum.toml` から cog 名とバージョンを読み取り、ソースツリーを走査して、正規レジストリパス `target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` にアーカイブを書き出します。事前コンパイル済み cog を配布することで、そのフォーマットと宣言メタデータが利用側ツールチェーンと互換性がある場合に、利用側はソースの再コンパイルをスキップできます。

コンパイラが未知のアーカイブ済みフィールド可視性、曖昧な文字列識別子、または呼び出し可能宣言権限の欠落を報告した場合は、現在のツールチェーンを用いて `verum cog precompile --cog-dir <DIR>` で宣言元の cog を再ビルドしてください。ソースディレクトリには `Verum.toml` が含まれている必要があります。再ビルドにより、現在のスキーマ向けのコンパイラメタデータキャッシュも再生成されます。バージョンヘッダーを編集しても、欠落したフィールドポリシー、ソース型等式、またはキャプチャ所有権は復元できません。[アーカイブ互換性](/ja/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility)を参照してください。

フラグ:
- `--cog-dir <DIR>` — `Verum.toml` を含む cog ディレクトリ（デフォルト: 現在のディレクトリ）。
- `--out <FILE>` — 出力先の `.vbca` パスを上書きします。
- `--target <TRIPLE>` — コンパイル対象のターゲットトリプル（デフォルト: ホスト）。
- `--verbose` / `--quiet`、`--color <auto|always|never>`。

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

レジストリ配布の `.vbca` が、そのソースをローカルで新たに事前コンパイルした結果と**バイト単位で同一**であることを検証します — 再現性 / 改ざんチェックです。3 つのモードがあります:

- **ローカル:** `--source-dir <DIR> --reference-vbca <FILE>`。
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`。
- **リモート:** `<name>@<version> [--registry <URL>]` — レジストリからソース tarball とリファレンスアーカイブの両方を取得し、ローカルで事前コンパイルしてバイト比較します。

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

cog 配布レジストリの操作を行います。

サブコマンド: `publish`、`lookup`、`search`、`verify`、`consensus`、`seed-demo`。

### `verum stdlib <COMMAND>` {#verum-stdlib}

標準ライブラリ `.vbca` アーカイブおよびローカル SDK ソースの管理を行います。通常の `verum build`、`verum run`、`verum test` コマンドは、バイナリに組み込まれた事前コンパイル済みアーカイブを直接利用するため隣接する `core/` ソースツリーを必要としません。ローカル SDK ソースツリーはソース走査ツール（`verum audit`、LSP の定義ジャンプ、デバッガのステップ実行）のみが必要とします。

サブコマンド:
- `check` — 指定した標準ライブラリモジュールを選択済みターゲットの宣言に対して型チェックします。
- `precompile` — `core/` を `.vbca` アーカイブへ事前コンパイルします（デフォルト `target/precompiled-stdlib/runtime.vbca`、`--stdlib-path` でソースを上書き可能）。
- `install` — ソース走査ツール（`verum audit`、LSP、デバッガ）向けに、一致する標準ライブラリ SDK ソースツリーを `~/.verum/sdk-<blake3-prefix>/core/` にインストールします。
- `verify` — ディスク上の SDK の blake3 ダイジェストを実行中コンパイラの埋め込みアーカイブプレフィックスと再計算比較し、不一致なら非 0 で終了します。
- `list` — `~/.verum/` 配下にインストールされている Verum SDK ツリーを一覧表示し、実行中バイナリと一致するものに印を付けます。

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

`.vbc` / `.vbca` アーカイブのヘッダーまたはバイトコードペイロードを検査します。

フラグ:
- `--raw` — スクリプト向けに 1 行形式の `key=value` 出力を行います。
- `--dump-fn <SUBSTRING>` — 関数名に `<SUBSTRING>` を含むすべての関数のバイトコードをダンプします。
- `--string <ID>` — 文字列テーブル識別子（`CallM` メソッドセレクタなど）をその名前へ解決します。

### `verum tree` {#verum-tree}

依存関係ツリーを表示します。

フラグ:
- `--duplicates`。
- `--depth <N>`。

## ワークスペース {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

すべてのワークスペースメンバーでコマンドを実行します。

## 設定 {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` はコマンドラインオプションを適用してから `verum.toml` を検証します。`debug_info` が明示されている場合は、`-Z codegen.debug_info=<MODE>` による上書きも反映した値を表示します。指定がなければ `[profile.dev].debug` を参照し、`true` なら `line`、`false` なら `none` を表示します。JSON のフィールドは `features.codegen.debug_info` です。

フラグ:
- `--json` — 機械可読な出力（リリース間で安定したスキーマ）。
- `-Z key=val` — サポートされている言語機能の設定を上書きします。
- `--tier interpret|aot` — ティアを上書きした場合の影響をプレビューします。
- その他すべての言語機能上書きフラグ（`--cbgr MODE`、`--scheduler`、`--no-cubical`、`--no-refinement` など）が尊重されます。

### `verum config validate` {#verum-config-validate}

ビルドせずに `verum.toml` を検証します。成功時は終了コード 0、不正な値がある場合は診断情報付き（列挙値のタイプミスに対する "did you mean" 提案を含む）で非 0 終了します。

フラグ:
- `-Z key=val` および言語機能の上書き — 検証はマージ後の実効設定に対して実行されるため、CLI フラグによる非対応の組み合わせも捕捉されます。

## 証明のエクスポート {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

単一ソースファイル向けのバージョン付き型付き IR（`typed-ir`）、またはプロジェクト向けの OWL 2 関数構文オントロジー（`owl2-fs`）をエクスポートします。外部証明支援系ターゲット（`dedukti`、`coq`、`lean`、`agda`、`metamath`）は認識された上で、厳密にステートメントを保存する証明翻訳が利用できないため、出力ファイルの作成や置換を行う前に拒否されます。

`verum export-proofs` は同じ形式制限および証明ターゲット拒否を持つ `verum export` のエイリアスです。[証明エクスポート](../verification/proof-export.md)および[検証 CLI ワークフロー](../verification/cli-workflow.md)を参照してください。

フラグ:
- `--to <FORMAT>` — `typed-ir`（バージョン付き型付き AST）または `owl2-fs`（オントロジー）。
- `[FILE]` — `typed-ir` では必須のソースファイル、`owl2-fs` では未使用。
- `-o <PATH>` / `--output <PATH>` — 出力ファイルパス（デフォルト: `typed-ir` では `<source>.vtir`、`owl2-fs` では `certificates/owl2-fs/export.ofn`）。
- `--with-provenance` — `<output>.provenance.json` にオントロジーの来歴（provenance）サイドカーを出力します（チェック済み定理ではなくソースの帰属を記録します。`typed-ir` では未使用）。

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

`verum export` のインバウンド版 — 他の証明システム*から* Verum へ定理ステートメントを取り込みます。`coq` / `rocq`、`lean4` / `lean` / `mathlib`、`mizar`、`isabelle`、または `hol` のソースファイルを構文解析し、見つかった宣言をレンダリングします。

フラグ:
- `--from <SYSTEM>` — ソースシステム（上記一覧を参照）。
- `--out <PATH>` — stdout の代わりにファイルへレンダリング結果を書き込みます。
- `--format <FORMAT>` — `skeleton`（デフォルト — `.vr` ソースを出力）、`json`（ツール向けの構造化ペイロード）、または `summary`（人間が読める一覧）。

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

知識ベース形式を Verum の型としてインポートします。サポートされているソース形式は **OWL 2** 関数構文（`--from owl2-fs`、`ofn` とも表記可能）です。インポータは、オントロジーのクラスと関係を Verum 宣言としてモデル化した `.vr` ファイル（デフォルト `<input>.vr`、`-o/--output` で上書き可能）を出力します。

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

プロジェクト全体で `@extract` / `@extract_witness` / `@extract_contract` マーカーを走査し、ターゲットごとのプログラムファイル（Verum、OCaml、Lean、または Coq）を `<DIR>/<decl>.<ext>`（デフォルト `extracted/`）に出力します。

これは（カリー＝ハワード対応に基づく計算内容としての）*プログラム*抽出であり、外部証明器向けに*証明証明書*を出力する `verum export` とは異なります。

フラグ:
- `[FILE]` — 任意の明示的 `.vr` 入力。省略すると、マニフェストディレクトリ配下のすべての `.vr` ファイルがスキャンされます。
- `--output <DIR>` — 出力ディレクトリ（デフォルト `extracted/`）。

動作:
- 各マーカーはターゲットごとに 1 ファイルを出力します。複数の `@extract(<target>)` 属性を持つ宣言は、ターゲットごとに 1 ファイルずつ生成します。
- 任意の `@extract*` 属性に `realize="<fn_name>"` キーワードを指定すると、本体の合成を短絡し、指定されたネイティブ関数へ委譲する薄いラッパーを出力します — 検証済みインターフェースをランタイム組み込み関数（intrinsic）にバインドするのに便利です。

完全なガイドについては **[検証 → プログラム抽出](/ja/docs/verification/program-extraction)** を参照してください。

### `verum completions <SHELL>` {#verum-completions}

シェル補完スクリプトを生成します。

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

対応シェル: `bash`、`zsh`、`fish`、`powershell`、`elvish`。

## バージョン {#version}

### `verum version` {#verum-version}

フラグ: `--verbose`。

詳細出力には、埋め込まれた Git リビジョンと dirty 状態、Unix 秒でのビルドタイムスタンプ、実際の Rust コンパイラバージョンおよびターゲットトリプルが含まれます。これらはクラッシュレポートで使用されるのと同じアプリケーション所有の値です。Git なしのソースビルドでは、リビジョンと dirty 状態は `unknown` と報告されます。

## 言語機能の上書き {#language-feature-overrides}

コードをコンパイルまたはチェックするすべてのコマンド（`build`、`run`、`check`、`test`、`bench`、`fmt`、`lint`、`doc`、`repl`、`dap`、`lsp`、`config show`、`config validate`）は、同じ言語機能上書きセットを受け付けます:

:::caution{title="verum verify は対象外です"}
`verum verify` はコンパイル用の言語機能上書きフラグを受け付けません —
`verum verify --tier interpret file.vr` は `error: unexpected
argument '--tier' found` で終了します。代わりに独自の検証軸（`--mode`、
`--solver`、`--timeout`、`--budget`）を持ちます。[検証 → CLI ワークフロー](../verification/cli-workflow.md)を参照してください。
:::

**高レベルフラグ:**

| フラグ | verum.toml での対応設定 |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**汎用エスケープハッチ:**

```
-Z <section>.<field>=<value>
```

マニフェスト内の任意のドット区切りパスを指定できます（例: `-Z types.cubical=false`、`-Z test.timeout_secs=120`、`-Z safety.mls_level=secret`）。

**優先順位**（低 → 高）: デフォルト値 < `verum.toml` < 高レベルフラグ < `-Z` 上書き。

無効な `-Z` キーを指定すると、有効なすべてのプレフィックスを一覧表示する説明的なエラーが発生します。タイプミスに対しては "did you mean" の提案が表示されます。

## 環境変数 {#environment-variables}

```
VERUM_HOME                  # ツールチェーンルート（デフォルト ~/.verum）
VERUM_LOG                   # ログレベル（trace|debug|info|warn|error）
VERUM_REGISTRY_TOKEN        # パッケージ公開用のベアラートークン
VERUM_NO_CHECK_CACHE        # 1 を設定すると verum check の永続 CheckCache をバイパス
VERUM_STUDIO_HOST           # verum studio / verum-studio のデフォルト --host
VERUM_STUDIO_PUBLIC_ORIGIN  # Studio リバースプロキシ向けのカンマ区切り --public-origin 一覧
VERUM_STUDIO_TOKEN          # 事前共有 Studio セッショントークン（24 文字以上）
```

SMT ルーティングテレメトリは、環境変数ではなく `verum build --smt-stats` または `verum.toml` の `[verify].enable_telemetry` / `[verify].persist_stats` で設定します。

`verum package publish` は認証情報ファイルより先に `VERUM_REGISTRY_TOKEN` を読み込みます。認証および公開要件については [Cog パッケージ](/ja/docs/tooling/cog-packages#publishing)を参照してください。

## 関連項目 {#see-also}

- **[ツール → CLI](/ja/docs/tooling/cli)** — 使い方を重視した概要。
- **[検証 → 段階的検証](/ja/docs/verification/gradual-verification)** — verify の `--mode` 戦略。
- **[アーキテクチャ → SMT 統合](/ja/docs/architecture/smt-integration)** — `smt-info` / `smt-stats` の内部動作。
