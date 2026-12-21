---
sidebar_position: 30
title: "core.cli — 宣言的 CLI フレームワーク"
description: "Verum 流のコマンドラインツール構築：型付き引数プロトコル（FromArg / ValueEnum）、流暢な AppBuilder.new ビルダー、コンビネータベースのパーサー、もしかして（did-you-mean）診断、sysexits 準拠の終了コード、および宣言的 @command 構文。"
status: regression-only
slug: "/ja/docs/stdlib/cli"
locale: "ja"
canonicalId: "stdlib/cli"
canonicalSha256: "d8f296fb2ace661d"
---

# `core.cli` — 宣言的 CLI フレームワーク {#core-cli-declarative-cli-framework}

`core.cli` はコマンドラインツールを構築するための Verum の第一級ツールキットです。CLI を型付きサーフェスとして扱い（すべてのフラグ、引数、サブコマンドは、ランタイムが構造化された診断付きのパース済み値へと解決する宣言的仕様です）、Rust スタイルのアドホックな `args.next()` パースを本来の場所であるコンパイラテストの片隅に追いやります。

> **1 行のエントリーポイント。** `mount core.cli.*;` はスクリプトが必要とするすべて（型、ビルダー、ランタイム、エラーモデル、ヘルプレンダラ）をインポートします。2 つ目の cog も、手続きマクロの煩雑さも不要です。

## 1. メンタルモデル {#1-the-mental-model}

CLI プログラムはコマンドのツリーです。各コマンドは以下を持ちます。

- **フラグ** — 値を取ることができるロング（`--verbose`）および／またはショート（`-v`）オプション（`--output FILE`）。
- **位置引数** — 必須または任意で、任意の**アリティ**（単一、繰り返し、残りすべて）を持ちます。
- **サブコマンド** — パーサーが再帰的に進入する子コマンド。
- **ハンドラ** — パースされた引数レコードとコンテキストを受け取り、`ExitCode` を返す Verum 関数。

その他のすべて（ヘルプテキスト、補完スクリプト、man ページ、JSON スキーマ記述、dry-run モード）は、ランタイムによってこの仕様から導出されます。

### `main` で引数を読み取る {#read-arguments-in-main}

インタプリタおよびネイティブ macOS 実行可能ファイルでは、`fn main()` は `core.base.env.args()` を読み取ることができます。その最初の要素はプログラム名です。

どちらの環境でも、`fn main(args: List<Text>) -> Int` はユーザー引数の所有リストを順番通りに受け取ります。最初のユーザー引数は `args[0]` です。引数を渡さない場合は空リストになります。空文字列であっても 1 つの引数として数えられます。返された整数が終了コードを設定します。

ネイティブ macOS 実行可能ファイルは、このエントリーポイントを呼び出す前に不正な UTF-8 を拒否します。ネイティブ Windows ビルドではスタートアップコードが引数リストを供給できないため、このシグネチャを拒否します。そのターゲットでは `fn main()` を使用してください。

### コマンドツリーを検証する {#verify-a-command-tree}

`core.cli.verify.verify(&command)` はルートおよび各サブコマンドを宣言順に検査します。`VerificationReport.is_clean()` はエラーが見つかったかどうかを報告します。`to_text()` には、`error [tool > stage]: group 'one' references unknown flag '--missing'` のような完全なコマンドパスが含まれます。

`core.cli.smt_verify.verify_smt(&command, &properties)` は同じツリーを走査します。`Property.RequiredReachable` は、各必須フラグが有効な呼び出しに参加できるかどうかを検査します。

重複するロングフラグに対する診断には、コマンドパスと重複したフラグ名が含まれます。macOS では、ネストされた検証クライアントのネイティブ実行がレポートを返す前に停止する場合があります。

### ブール制約にクエリを実行する {#query-a-boolean-constraint}

`BoolFormula` は自身のオペランドを所有します。同値には `iff`、含意には `imply_` を使用します。評価器は論理式を借用するため、同じツリーに対して複数の質問を行うことができます。部分割り当ての下で、同値のいずれかの側が未確定のままの場合、`evaluate` は `EvalResult.Unknown` を返します。

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` は充足割り当てが存在する場合にそれを返します。`is_valid(&formula)` は反例を探索し、すべての割り当てが制約を満たす場合に true を返します。

## 2. 宣言的 API — `@command` derive（Phase 1） {#2-declarative-api-command-derive-phase-1}

:::caution{title="宣言的構文"}
コンパイラは `@command` からコマンドパーサーを生成しません。
以下の例は構文を示すものです。カスタムの `Args` レコードを受け取るハンドラをプログラムのエントリーポイントとして使うことはできません。

`core/cli/derive_example.vr` の宣言では、属性引数に `=` を使用し、`&HandlerContext` を受け取る名前付きハンドラを使用しています。
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// 挨拶する相手。
    @arg(positional, required) name: Text,

    /// 挨拶を N 回繰り返す。
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// 末尾の改行を抑制する。
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

`@command` 属性は計画されている宣言的サーフェスを示すものであり、`core.cli.runtime` 向けに `CommandSpec` と `App` を生成する `AppBuilder` チェーンに対応します。

## 3. ビルダー API — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

プログラムによる仕様生成、動的なサブコマンド登録、カスタム補完ロジックなど、完全な制御が必要な場合は `AppBuilder` を使ってコマンドツリーを直接構築します。

ビルダーは `AppBuilder` であり、コマンド名と 1 行の説明を一緒に受け取ります — `.about(…)` ステップはありません。フラグが値を取るかスイッチかは `.takes_value()` ビルダーではなくコンストラクタ（`FlagSpec.value` 対 `FlagSpec.switch`）によって選択され、すべての仕様コンストラクタは第 2 引数としてヘルプテキストを受け取ります。

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` はコマンドの記述である **`CommandSpec`** を返し、`App.from_spec` がそれを実行可能な `App` に変換します。`App` はジェネリックではなく `{ spec, registry, style }` であり、ハンドラは `.register(name, handler)` で登録します。

引数ごとのビルダーは `ArgBuilder` と `FlagBuilder` であり、それぞれ `.build()` で終わり、対応する仕様を返します。追加ステップが不要な場合は `ArgSpec` / `FlagSpec` コンストラクタを直接使用してください。

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

`App` はいくつかの方法で呼び出すことができます。

```verum
// 標準：`env` から argv をパースし、ディスパッチしてプロセスを終了します。
// `run_or_exit` は `!` を返します — 呼び出し元には戻りません。内部的には
// `env.args()` を読み取り、`try_run` を呼び出し、`code.code()` を `env.exit` に渡します。
app.run_or_exit();

// テストモード：作成した argv ベクタをパースし、終了する代わりに終了コードを受け取ります。
// `@test` およびゴールデンテストハーネスで使用されます。
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON スキーマエクスポート：エディタ / シェル / 補完エンジン向けに仕様を安定した
// スキーマへシリアライズします。これは app のメソッドではなく「仕様」に対する
// フリー関数です — `core.cli.json_schema.{render, render_compact}`。
let schema = json_schema.render(&spec);
```

値を取るロングフラグは `--mode value` と `--mode=value` の両方を受け付けます。最初のイコール記号のみが名前と値を区切ります。たとえば `--mode=λ=x` は `λ=x` を供給し、`--mode=` は空の値を供給します。コマンドパーサーとフラグコンビネータは同じ規則を使用します。

パーサーコンビネータは argv トークンの共有スライスを読み取ります。`main(args: List<Text>)` に渡されたリストには位置 0 で、`env.args()` のプログラム名をスキップするには位置 1 で `parser.parse(tokens, at)` を呼び出してください。結果は 3 つのバリアントを持つ `core.cli.parser.ParseStep<A>` です。

| 結果 | 意味 |
| --- | --- |
| `Matched { value, next }` | パーサーが値を生成しました。`next`（スライスの長さと等しい場合もあります）から続行します。値は入力から借用できます。 |
| `Mismatch(error)` | パーサーが開始位置で入力を辞退しました。別のパーサーがその位置を試すことができます。 |
| `Failed(error)` | パーサーが、値が欠落している一致ロングフラグなどの確定済みエラーを報告します。 |

たとえば `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))` は連続する `--mode` の値を収集し、最初の異なるトークンで停止します。成功した各繰り返しはスライス内で前進する必要があります。不正な位置、または前進しない一致は `Failed` を生成します。

最大 1 回の出現を読み取るには `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))` を使用します。フラグが存在しない場合、結果には `Maybe.None` と元の位置が含まれます。フラグが存在し値が欠落している場合、どちらのコンビネータもエラーを報告します。

## 4. エラーモデル {#4-the-error-model}

引数パースが失敗すると、`App.try_run` は `ParseError` を返します。サマリーを借用するには `message()` を、ヒントの順序付きスライスを借用するには `diagnostics()` を使用します。各ヒントは `to_text()` で自身をレンダリングできます。エラー種別は `exit_code()` を通じて終了ステータスを決定します。たとえば、未知のフラグは数値コード 2 の `ExitCode.Usage` にマッピングされます。

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. レイヤー化されたモジュール {#5-layered-modules}

必要なものだけをインポートしたい場合、フレームワークは各コンポーネントを `core.cli` のサブモジュールとして公開しています。

| モジュール | 目的 |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | `FromArg`, `ValueEnum`, `ArgKind` プロトコル |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | コンビネータベースの argv パーサー（`Parser<A>`, `parse_argv`） |
| `core.cli.help`         | 適応型ヘルプレンダラ（`core.term.style` を使用） |
| `core.cli.builder`      | 流暢な `AppBuilder.new(…)` チェーン |
| `core.cli.runtime`      | `App` ランタイム + `HandlerContext` ディスパッチャ |
| `core.cli.derive`       | `@command` derive メタデータサポート |
| `core.cli.completion`   | シェル補完スクリプト生成（bash, zsh, fish, powershell） |
| `core.cli.manpage`      | `man(1)` 形式レンダラ |
| `core.cli.config`       | XDG スタイルの設定ファイル解決 |
| `core.cli.frontmatter`  | ライブラリ CLI 向け `//! ---` TOML サブセットメタデータパーサー |
| `core.cli.permissions`  | 粗粒度 `Permission` / `PermissionPolicy` コマンド検査 |
| `core.cli.repl`         | インタラクティブ REPL ホスト |
| `core.cli.plugin`       | 明示的な `PluginManifest` / `PluginRegistry` モデル |
| `core.cli.json_schema`  | 任意の `CommandSpec` の JSON スキーマエクスポート |
| `core.cli.refinement`   | 篩型付き引数バリデータ（`Int { self > 0 }` など） |
| `core.cli.testing`      | `@test` 用パーサー・ファズ・スナップショットヘルパー |

## 6. 終了コード規律 {#6-exit-code-discipline}

Verum の CLI は BSD の `sysexits.h` ファミリに従います。`ExitCode` は規範的な一覧を持ちます。

| バリアント | コード | 条件 |
|---|---:|---|
| `Ok` | 0 | 成功 |
| `GenericError` | 1 | 一般的なエラー |
| `Usage` | 2 | 不正な argv / パースエラー |
| `DataErr` | 65 | 不正な入力データ |
| `NoInput` | 66 | 入力ファイルが読み取り不能 |
| `NoUser` | 67 | 宛先ユーザー不明 |
| `NoHost` | 68 | ホスト不明 |
| `Unavailable` | 69 | サービス利用不可 |
| `Software` | 70 | 内部ソフトウェアエラー |
| `OsErr` | 71 | OS レベルのエラー |
| `CantCreate` | 73 | 出力を作成できない |
| `IoErr` | 74 | 一般的な I/O 失敗 |
| `TempFail` | 75 | 一時的な失敗（再試行してください） |
| `NoPerm` | 77 | 権限拒否 |
| `ConfigErr` | 78 | 設定エラー |
| `SigInt` | 130 | 中断（Ctrl-C） |
| `SigTerm` | 143 | 終了（Terminated） |
| `Custom(Int)` | *n* | 上記の一覧に含まれない任意のコード |

`ExitCode` は一方向にのみ変換します：`code(&self) -> Int` が POSIX 番号（`Ok` → 0、`Usage` → 2、`DataErr` → 65、…）を返します。`from_raw` はありません。列挙型にない番号で終了するには、`env.exit(n)` を直接呼び出してください。

## 7. パーミッション統合 {#7-permissions-integration}

`core.cli.permissions` は粗粒度の `Permission` ケイパビリティ（`FilesystemRead`、`FilesystemWrite`、`NetworkOutbound`、`NetworkInbound`、`ProcessSpawn`、`EnvRead`、`EnvWrite`、`RawSyscall(Text)`、`NoPerm`）、`PermissionPolicy` コンテナ（`unrestricted()`、`empty()`、`grant(...)`、`allows(...)`）、および `check_command(&spec, &required, &policy)` を定義します。

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` は不足している最初の権限名を記した `Result.Err(ParseError)` を返します。拒否をプロセス終了コードへ直接対応付けるアプリケーションでは `ExitCode.NoPerm`（`77`）を使用します。CLI が強制する `--allow=<scope>[=<targets>]` および `--deny-all` によるスクリプトサンドボックスについては [スクリプトモードのパーミッション](../getting-started/script-mode.md) を参照してください。

## 8. テスト {#8-testing}

`core.cli.testing` はインプロセスの argv 解析、ファジング、スナップショット比較ヘルパー（`try_parse`、`argv_of`、`fuzz_one`、`snapshot_help`、`snapshot_text`、`SimResult`）を提供します。

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

レンダリングされたヘルプ・補完・man ページ出力を期待文字列と差分比較するには `snapshot_help(&spec, &expected)` または `snapshot_text(&actual, &expected, &label)` を使用します。

## 9. プラグイン検出 {#9-plugin-discovery}

標準ライブラリは、独自のコマンドサーフェスを組み立てるアプリケーション向けに明示的なプラグインレジストリを提供します。

`core.cli.plugin` はプラグインを検索するのではなくモデル化します。`PluginManifest.new(name, version)`、および `install`、`count` の問い合わせ、`CommandSpec` への `attach_to` ができる `PluginRegistry` があります。`PATH` 上に実際に何があるかを列挙することはその一部ではありません — `discover()` はなく、レジストリは呼び出し元が投入します。

## 10. 関連項目 {#10-see-also}

- [スクリプトモード](../getting-started/script-mode.md) — 内部で `core.cli` を使用している、shebang 対応の Verum 単一ファイルモード。
- [`core.term`](./term.md) — ターミナルスタイリング。`core.cli.help` のレンダリングの基盤。
- [クックブック：CLI ツールの構築](../cookbook/cli-tool.md) — 完全な実践例。
