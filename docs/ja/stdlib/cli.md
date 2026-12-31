---
sidebar_position: 30
title: "core.cli — 宣言的 CLI フレームワーク"
description: "Verum 流のコマンドラインツール構築：型付き引数プロトコル（FromArg / ValueEnum）、流暢な AppBuilder、コンビネータパーサー、構造化診断、sysexits 準拠の終了コード、シェル補完、man ページ、JSON スキーマ、設定解決、テイント追跡、REPL ホスト、および SAT/構造的文法検証。"
status: partial
status_detail: "core-tests/cli のサブモジュールスイート（builder、completion、config、context、derive、error、example、frontmatter、help、json_schema、manpage、parser、permissions、plugin、prelude、refinement、repl、runtime、sat、smt_verify、spec、tainted、testing、types、および verify）にわたってインタプリタ適合性テストが合格しています。レコード型の @command 導出は __cli_spec_for_<TypeName> を生成しますが、直和型サブコマンドおよび ConfigSource.FileSource のディスク読み込みは未実装のままです。また、ユーザー定義の関数ポインタを App.register に渡すと現在モジュール横断の同期呼び出し可能オブジェクト境界チェックに抵触します（core.cli.example.build_demo_app などアーカイブ定義のハンドラは通常どおりディスパッチされます）。ネイティブ AOT パリティは別途追跡されています。"
slug: "/ja/docs/stdlib/cli"
locale: "ja"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — 宣言的 CLI フレームワーク {#core-cli-declarative-cli-framework}

**レイヤー：** Ring 5（`domain`） · **マウント：** `mount core.cli.*;` または `mount core.cli.prelude.*;`

`core.cli` はコマンドラインインターフェースを構築するための Verum の標準ライブラリツールキットです。CLI を値型付きの `CommandSpec` ツリー（引数、フラグ、サブコマンド、関係グループ、篩型制約、環境変数フォールバック、使用例）としてモデル化し、単一の定義からパース、適応的ヘルプ出力、シェル補完、`man(1)` ページ、JSON スキーマ出力、REPL ディスパッチ、静的文法検証をすべて導出します。

型付き仕様、生成されるヘルプ/補完/man ページ、および文法検証の恩恵を受けられるマルチフラグやサブコマンド駆動のツールを構築する際は `core.cli` を選択してください。位置指定の `args()` を調べるだけ、あるいは外部プロセスを実行するだけの軽量な単一ファイル自動化スクリプトには [`core.shell.script`](./shell.md#script) を優先してください。

### API スタイルの選択 {#choosing-an-api-style}

| アプローチ | モジュール / 機能 | 最適な用途 |
|---|---|---|
| **流暢な `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | ヘルプ、補完、man ページ、JSON スキーマを備えた本番向けマルチサブコマンド CLI |
| **レコード型上の `@command` 導出** | `core.cli.derive`（`__cli_spec_for_<Type>`） | 型付きフラグ / 引数レコードから直接 `CommandSpec` を生成する場合 |
| **コンビネータパーサー** | `core.cli.parser` | カスタム引数文法、または `App` ディスパッチを使わずにフラグ解析を組み込む場合 |
| **軽量シェルスクリプト** | [`core.shell.script`](./shell.md#script) | `args()` を読み取り外部ツールを呼び出す単一ファイルの DevOps / 自動化スクリプト |

## クイックスタート {#quick-start}

```verum
mount core.cli.prelude.*;
mount core.cli.parser.parse_argv;
mount core.cli.json_schema;

fn main() {
    let spec: CommandSpec = AppBuilder.new("wave", "Greet a target from the command line.")
        .version("0.1.0")
        .arg(ArgSpec.required("name", "Who to greet."))
        .flag(
            FlagBuilder.value("count", "Repeat the greeting N times.")
                .short('n')
                .default("1")
                .build()
        )
        .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
        .build();

    // オプション：仕様の機械可読な JSON 記述をエクスポートします。
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // argv をパースし、ParseOutcome のアクセサ経由でキャプチャされた値を確認します。
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // または App 経由でディスパッチします（スタンドアロンバイナリでは app.run_or_exit() を使用）。
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## モジュール構成 {#module-layout}

`mount core.cli.*;` は中核となる仕様、プロトコル、エラー、パーサー、ヘルプ、ビルダー、およびランタイムシンボル（`CommandSpec`、`ArgSpec`、`FlagSpec`、`ArgGroup`、`GroupKind`、`Arity`、`CommandSettings`、`ColorChoice`、`ErrorFormat`、`TopicSeparator`、`InvocationStyle`、`InteractivePolicy`、`CompletionSource`、`Example`、`DeprecationNote`、`HandlerRef`、`RefinementHandle`、`FromArg`、`ValueEnum`、`ArgKind`、`ParseError`、`ParseErrorKind`、`ParseDiagnostic`、`ExitCode`、`ParseOutcome`、`parse_argv`、`render_help`、`HelpStyle`、`AppBuilder`、`ArgBuilder`、`FlagBuilder`、`App`、`HandlerContext`、`dispatch`）を再エクスポートします。

`mount core.cli.prelude.*;` は日常的な同じサブセット（`DeprecationNote`、`ParseOutcome`、`parse_argv` を除く）を厳選スクリプトプレリュードとして提供します。

| サブモジュール | 主なサーフェス |
| --- | --- |
| `core.cli.prelude` | spec、types、error、builder、runtime、help の厳選再エクスポート |
| `core.cli.spec` | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle` |
| `core.cli.types` | `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error` | `ExitCode`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic` |
| `core.cli.builder` | `AppBuilder`, `ArgBuilder`, `FlagBuilder` |
| `core.cli.parser` | `parse_argv`, `ParseOutcome`, `CapturedArg`, `CapturedFlag`, `Parser<A>`, `ParseStep<A>`, `ParserDescription`, `ArgParser`, `FlagParser`, `OptionalParser`, `ManyParser`, `ParserTransformer`, `arg`, `flag`, `optional`, `many` |
| `core.cli.help` | `HelpStyle`, `render_help`, `render_usage_line` |
| `core.cli.runtime` | `App`, `HandlerContext`, `CliHandler`, `HandlerRegistry`, `dispatch` |
| `core.cli.context` | `CliContext`, `GlobalFlags`, `HookOutcome`, `Hook`, `LifecycleHooks` |
| `core.cli.tainted` | `Tainted<T>`, `sanitize_shell`, `quote_shell`, `sanitize_filename` |
| `core.cli.config` | `ConfigResolver`, `ResolvedConfig`, `ResolvedValue`, `SourceTag`, `ConfigSource`, `FilePathOrPath` |
| `core.cli.completion` | `Shell`, `render`（Bash, Zsh, Fish, PowerShell, Nushell, Elvish） |
| `core.cli.manpage` | `Section`, `render`（groff/troff `man(1)`–`man(8)` 出力器） |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse`（`//! ---` および `// /// script` メタデータ） |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, コンストラクタ, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | 実行可能な CLI 仕様およびディスパッチの例 |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## メンタルモデルとエントリーポイント引数 {#mental-model-and-entry-point-arguments}

CLI プログラムは `CommandSpec` ノードのツリーです。各コマンドは位置引数（`ArgSpec`）、名前付きオプション（`FlagSpec`）、子サブコマンド（`CommandSpec`）、関係フラググループ（`ArgGroup`）、使用例（`Example`）、設定（`CommandSettings`）、およびハンドラ参照（`HandlerRef`）を宣言します。

### `main` で引数を読み取る {#reading-arguments-in-main}

インタプリタおよびネイティブ macOS 実行ファイルでは、`fn main()` から `core.base.env.args()` を読み取ることができ、その最初の要素（`args[0]`）がプログラム名になります。

どちらのターゲットでも、`fn main(args: List<Text>) -> Int` はユーザー引数の所有されたリストを順番に受け取り、最初のユーザー引数が `args[0]` になります。引数を渡さない場合は空のリストになり、空文字列も 1 つの引数として数えられます。返された `Int` がプロセスの終了コードを設定します。

ネイティブ macOS 実行ファイルは `main(args)` を呼び出す前に無効な UTF-8 を拒否します。ネイティブ Windows ビルドはスタートアップコードがリストを供給しないため `fn main(args: List<Text>) -> Int` シグネチャを拒否します — Windows では `fn main()` を使用してください。

## 仕様モデル（`core.cli.spec`） {#specification-model-core-cli-spec}

### コア記述子とアリティ {#core-descriptors-and-arity}

| 型 | コンストラクタ / バリアント | 目的 |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | 値型付きのルートまたはサブコマンド記述子 |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | 位置引数の仕様 |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + 修飾子 `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | 名前付き `--long` / `-s` オプション記述子 |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; ヘルパー `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | 引数またはフラグが消費する argv トークンの数 |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | フラグのロング名の集合に対する名前付き関係制約 |
| `GroupKind` | `Exclusive`（最大 1 つ）, `Required`（ちょうど 1 つ）, `RequiredAll`（すべて必須）, `OptionalAll`（すべてまたは 0 個） | 関係制約のセマンティクス |
| `Example` | `Example.new(command, description)` | ヘルプや man ページに描画される使用例 |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | コマンドの非推奨メタデータ |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | `HandlerRegistry` によって解決される記号的ハンドラ参照 |
| `RefinementHandle` | 人間可読な述語 `expression` とオプションの `lower`・`upper` ヒントを保持 | 仕様フィールドをヘルプ出力と `core.cli.refinement` に接続 |

### 設定とポリシー列挙型 {#settings-and-policy-enums}

| 型 | バリアント / フィールド | 役割 |
| --- | --- | --- |
| `CommandSettings` | 非公開／内部のパーサーおよびヘルプフラグ（`disable_help_flag`、`disable_version_flag`、`subcommand_required`、`allow_negative_numbers`、`color`、`error_format`、`topic_separator`、`invocation_style` など；`CommandSettings.default()` で構築） | コマンドごとのパーサーおよびヘルプの挙動（`Default` が標準設定を提供；`spec.vr` のレコード／列挙型は `Clone` を導出） |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | ANSI スタイリングポリシー |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | 診断出力形式 |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | サブコマンド区切り文字スタイル |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | トップレベルコマンドツリーの規約 |
| `InteractivePolicy` | `Never`, `OnTty`（デフォルト）, `Always` | 必須スロットが欠落している場合の対話的フォールバックポリシー |
| `CompletionSource` | `NoCompletion`（デフォルト）, `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | シェル補完生成器の値候補ソース |

## ビルダー API（`core.cli.builder`）とランタイム（`core.cli.runtime`） {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`、`ArgBuilder`、および `FlagBuilder` は `CommandSpec`、`ArgSpec`、`FlagSpec` の値を流暢に構築します。`AppBuilder.new(name, about)` はコマンド名と 1 行説明をまとめて受け取り、`FlagBuilder.switch` と `FlagBuilder.value` は構築時にスイッチか値付きアリティかを選択します。

| ビルダー | チェーン可能メソッド | ファイナライザ |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### `App` と `HandlerContext` によるディスパッチ {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` は `CommandSpec` を空の `HandlerRegistry` とデフォルトの `HelpStyle` でラップします。

- `.register(name: Text, h: CliHandler) -> App` は `CliHandler`（`fn(&HandlerContext) -> ExitCode`）を `HandlerRef.NamedHandler(name)` に紐付けます。
- `.with_help_style(style: HelpStyle) -> App` はヘルプ描画を上書きします（`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`）。
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` は `argv`（`argv[0]` はバイナリ名）をパースし、`--help`/`-h` および `--version`/`-V` をショートサーキット処理し、一致したコマンドパス上の未指定フラグに `env_fallback` 値を適用し、検証を実行して、プロセスを終了せずに一致したハンドラをディスパッチします。
- `.run_or_exit() -> !` は `core.base.env.args()` を読み取り、`try_run` を実行して、エラーを stderr に描画し、`core.base.env.exit(...)` を呼び出します。
- `dispatch(spec, handler) -> !` はルート仕様が `HandlerRef.NamedHandler("root")` を束縛している単一コマンドスクリプト向けのトップレベル便利ヘルパーです。

ハンドラ内部では、`HandlerContext` が以下を提供します。

| メソッド | シグネチャ | 挙動 |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | キャプチャされたフラグレコードを借用します（`CapturedFlag` は `values(&self) -> &List<Text>` および `occurrences(&self) -> Int` を公開します；`CapturedArg` は `values(&self) -> &List<Text>` を公開します） |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `occurrences > 0` のとき `true` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | `long` に対して最初にキャプチャされた値 |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | 位置引数 `name` に対して最初にキャプチャされた値 |

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};
mount core.cli.json_schema;

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec.clone());

// テストモード：終了せずに組み立てた argv をパースする。
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// 仕様に対する JSON スキーマ出力（`render` または `render_compact`）。
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` は必須アリティ（`Arity.Exact(1)`）を持つフラグを構築します。`ArgGroup.exclusive(...)` グループのオプショナルなメンバーを含め、値付きフラグが `argv` から省略され得る場合は `.arity(Arity.optional())` を呼び出してください。

## 宣言的 API — `@command` 導出 {#declarative-api-command-derive}

:::caution{title="宣言的属性ローワリングの状況"}
`@command` はコンパイラの `DeriveCommand` パスにおいて**レコード型**向けに組み込まれており、`__cli_spec_for_<TypeName>() -> CommandSpec` ファクトリを生成します。直和型のサブコマンド列挙型や `fn main` への直接のカスタム `Args` パラメータはまだ組み込まれていません。完全なサブコマンドツリーやカスタムディスパッチを行う場合は、`AppBuilder` で仕様を構築し、`&HandlerContext` を受け取るハンドラを登録してください。
:::

`core.cli.derive` は `core/cli/derive_example.vr` に示されている属性構文を対象とするローワリングヘルパー（`FieldKindHint`、`flag_from_meta`、`arg_from_meta`、`handler_ref`）を定義しています。

```verum
mount core.cli.runtime.HandlerContext;
mount core.cli.error.ExitCode;

@command(
    name = "demo",
    version = "1.0.0",
    about = "Demo CLI built via the @command derive",
)
public type DemoCli is {
    @flag(short = 'v', long = "verbose", help = "Enable verbose output")
    verbose: Bool,

    @flag(long = "config", env = "DEMO_CONFIG", help = "Config file")
    config: Maybe<Text>,

    @flag(long = "tag", help = "Repeatable tag")
    tags: List<Text>,

    @arg(help = "Build target")
    target: Text,
};

public fn demo_handler(ctx: &HandlerContext) -> ExitCode {
    let target = ctx.arg_value(&"target").unwrap_or("unspecified");
    if ctx.switch_set(&"verbose") {
        let cfg = ctx.flag_value(&"config").unwrap_or("(none)");
        print(f"[demo] target={target} verbose=true config={cfg}\n");
    } else {
        print(f"target={target}\n");
    }
    ExitCode.Ok
}
```

## パース規則とコンビネータ（`core.cli.parser`） {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` は `argv[0]` をバイナリ名として消費し、GNU getopt スタイルのオプションをパースします。

- ロングオプション：`--flag value`、`--flag=value`（最初の `=` のみが名前と値を区切るため、`--mode=λ=x` は `λ=x` を、`--mode=` は `""` を生成します）、および `.negatable()` が付いたフラグに対する `--no-flag`。
- ショートオプション：`-f value`、`-fvalue`（連結値）、およびまとめられたスイッチ `-abc`（それぞれアリティ `Exactly(0)`）。
- 組み込みショートサーキット：`--help` / `-h`（`disable_help_flag` でない限り）および `--version` / `-V`（`disable_version_flag` でない限り）。
- センチネル：`--` はオプションパースを終了し（後続トークンは `ParseOutcome` にキャプチャされ、`command_path(&self) -> &List<Text>`、`help_requested(&self) -> Bool`、および `version_requested(&self) -> Bool` とともに `trailing(&self) -> &List<Text>` 経由で読み取ることができます）、単独の `-` は位置引数として扱われ、`allow_negative_numbers` が有効な場合は `-1` も位置引数として扱われます。

### コンビネータサーフェス {#combinator-surface}

`Parser<A>` はインデックス `at`（`main(args)` では `0`、`env.args()` の `argv[0]` をスキップする場合は `1`）から開始して借用スライス `tokens: &[Text]` 上で動作します。

| `ParseStep<A>` バリアント | 意味 |
| --- | --- |
| `Matched { value, next }` | 成功。インデックス `next`（`tokens.len()` と等しい場合あり）からパースを続行します |
| `Mismatch(error)` | `at` で入力を辞退しました。別のコンビネータが `at` を試すことができます |
| `Failed(error)` | 確定したパースエラー（例：一致したロングフラグに値がない、または範囲外インデックス） |

組み込みコンビネータ：`arg(ArgSpec) -> ArgParser`、`flag(FlagSpec) -> FlagParser`、`optional<A, P>(inner: P) -> OptionalParser<A, P>`、および `many<A, P>(inner: P) -> ManyParser<A, P>`。`many` の各反復は `next > cursor` だけ進む必要があり、進行ゼロの一致は `ParseStep.Failed` を返します。`ParserTransformer`（`ParserTransformer.new(name)`）は変換記述子の形状を定義します。

## 型付き引数プロトコル（`core.cli.types`） {#typed-argument-protocols-core-cli-types}

| プロトコル / 型 | 契約 |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` およびデフォルトの `fn arg_kind() -> ArgKind`。組み込み実装：`Text`、`Int`、`Float`、`Bool`（`true`/`1`/`yes`/`y`/`on`、`false`/`0`/`no`/`n`/`off`）、`Char`、`Maybe<T: FromArg>`、`List<Byte>`。 |
| `ValueEnum` | 固定文字列アルファベット：`variants() -> List<Text>`、`from_variant(s: &Text) -> Result<Self, ParseError>`、`to_variant(&self) -> Text`。 |
| `ArgKind` | プレースホルダおよび補完ヒント列挙型（`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`）、`placeholder(&self) -> Text` および `tag(&self) -> Text` を備える。 |

## エラーモデルと終了コード（`core.cli.error`） {#error-model-and-exit-codes-core-cli-error}

`ParseError`（`Display` および `Debug` を実装）は、`ParseErrorKind`、オプションの `field` と `value`、`message(&self) -> &Text` による人間向けサマリー、順序付きの `diagnostics(&self) -> &[ParseDiagnostic]` ヒント（`DidYouMean`、`ExpectedOneOf`、`ValidRange`、`SeeHelp`、`Note`、それぞれ `to_text()` を実装）、および `exit_code(&self) -> ExitCode` を保持します。未知のフラグと未知のサブコマンドにはレーベンシュタイン距離による「もしかして」ヒントが自動的に付与されます。

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(f"{error.message()}\n");
    for hint in error.diagnostics() {
        print(f"{hint.to_text()}\n");
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

### `ExitCode`（`sysexits.h` 準拠） {#exitcode-sysexits-h-alignment}

`ExitCode`（`Display` および `Debug` を実装）は、`ExitCode.code(&self) -> Int` を介して各バリアントを POSIX 終了ステータスへマップします。便利ヘルパー `ExitCode.ok()`、`ExitCode.usage()`、および `ExitCode.fail()` もそれぞれ `Ok`、`Usage`、`GenericError` を構築します。任意のステータスには `ExitCode.Custom(n)` または `core.base.env.exit(n)` を使用します。

| バリアント | コード | 意味 |
| --- | ---: | --- |
| `Ok` | 0 | 成功 |
| `GenericError` | 1 | 汎用エラー |
| `Usage` | 2 | 不正な argv またはパースエラー |
| `DataErr` | 65 | 無効な入力データまたは篩型チェック失敗 |
| `NoInput` | 66 | 入力ファイルを読み取れない |
| `NoUser` | 67 | 宛先ユーザー不明 |
| `NoHost` | 68 | ホスト不明 |
| `Unavailable` | 69 | サービス利用不可 |
| `Software` | 70 | 内部ソフトウェアエラー |
| `OsErr` | 71 | OS レベルのエラー |
| `CantCreate` | 73 | 出力を作成できない |
| `IoErr` | 74 | 汎用 I/O 失敗 |
| `TempFail` | 75 | 一時的失敗（リトライ可能） |
| `NoPerm` | 77 | 権限拒否 |
| `ConfigErr` | 78 | 設定エラー |
| `SigInt` | 130 | 中断（`Ctrl-C`） |
| `SigTerm` | 143 | 終了シグナル受信 |
| `Custom(Int)` | *n* | カスタム終了コード |

`ParseErrorKind` は 13 個のバリアント（`UnknownFlag`、`UnknownSubcommand`、`MissingRequired`、`MissingValue`、`InvalidValue`、`DuplicateFlag`、`TooFewValues`、`TooManyValues`、`RefinementFailed`、`MutexConflict`、`RequiresMissing`、`NotATty`、`InternalError`）を持ち、`to_exit(&self) -> ExitCode` と `tag(&self) -> Text` を提供します。

## コンテキスト、永続フラグ、ライフサイクルフック（`core.cli.context`） {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| 型 | API | 目的 |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | アプリケーション全体の TTY、カラー、および識別メタデータ |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | アクティブなコマンドパスに沿ってキャプチャされたすべての `persistent` フラグの実体化スナップショット |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | ライフサイクルフックの制御決定（`HookAbort` は終了コードを保持） |
| `Hook` | `fn(&CliContext) -> HookOutcome` | フック関数型 |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | 順序付きライフサイクルフックチェーン（最初の非 `HookContinue` 結果で停止） |

## テイント追跡入力（`core.cli.tainted`） {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` は信頼できない CLI 入力を `origin: Text` 来歴タグでラップします（`Tainted.new(inner, origin)`、`origin(&self) -> &Text`、`into_unchecked(self) -> T`）。`Tainted<Text>` は `core.shell.escape.ShellEscape` を実装しないため、サニタイズせずに `sh#"..."` へ直接渡すと型エラーになります。

| `Tainted<Text>` のメソッド | 戻り値型 | 挙動 |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | `[A-Za-z0-9._/:=-]` 内のバイトのみを受理（シェルメタ文字や空白不可）。それ以外は `origin` を名指しした `Result.Err` を返す |
| `quote_shell(self)` | `Text` | 文字列を POSIX シングルクォートで囲み、埋め込まれた `'` を `'\''` としてエスケープする |
| `sanitize_filename(self)` | `Result<Text, Text>` | `[A-Za-z0-9._/-]` 内のバイトのみを受理。その他の文字は `Result.Err` で拒否する |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## 設定解決（`core.cli.config`） {#configuration-resolution-core-cli-config}

`core.cli.config` は、キーごとの来歴追跡を伴って優先順位付きのレイヤー間でフラグ値を解決します。

| 型 | API / バリアント | 目的 |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | 解決レイヤー（`EnvSource` は `FlagSpec.env_fallback` を使用するか `<prefix><UPPER_LONG>` を導出） |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | 静的または遅延計算される設定ファイルパス |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | 解決された値の来歴タグ |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | 採用されたソースとペアになった値 |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | `config_path`（またはフラグのロング名）でキー付けされた解決済みルックアップテーブル |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | `outcome.command_path` に沿って優先順にソースを走査 |

:::note{title="FileSource の状況"}
`ConfigSource.FileSource` は `ConfigResolver` チェーン内で受け付けられますが、現在はディスク上のファイルを読み取らずに `Maybe.None` を返します。`CliSource`、`EnvSource`、および `DefaultSource` は実際の値を解決します。
:::

## 補完、man ページ、JSON スキーマ {#completions-man-pages-and-json-schema}

### シェル補完（`core.cli.completion`） {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` は 6 つのターゲットシェル（`Shell.Bash`、`Shell.Zsh`、`Shell.Fish`、`Shell.PowerShell`、`Shell.Nushell`、`Shell.Elvish`、それぞれ `shell.name() -> Text` をサポート）向けの補完スクリプトを出力します。

### man ページ（`core.cli.manpage`） {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` は `NAME`、`SYNOPSIS`、`DESCRIPTION`、`OPTIONS`、`COMMANDS`、`EXAMPLES`、`ENVIRONMENT`、`EXIT STATUS`、および `AUTHOR` セクションを持つ groff/troff ドキュメントを出力します。`Section` は `UserCommands` (1)、`SystemCalls` (2)、`LibraryCalls` (3)、`SpecialFiles` (4)、`FileFormats` (5)、`Games` (6)、`Misc` (7)、および `SystemAdmin` (8) をカバーし、`section.number() -> Int` を備えています。

### JSON スキーマ（`core.cli.json_schema`） {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` は `name`、`about`、`version`、`author`、`long_about`、`aliases`、`args`、`flags`（アリティ、種類、persistent/counter/repeated/negatable フラグ、篩型制約、環境変数フォールバックを含む）、`groups`、`subcommands`、および `hidden` を含む整形済み JSON を生成します。`render_compact(&spec) -> Text` は 1 行のサマリーオブジェクトを出力します。

## インラインスクリプトフロントマター（`core.cli.frontmatter`） {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` は、任意の `#!` シバンの後にあるメタデータブロックを抽出し、`//! ---` ... `//! ---` ブロックと `// /// script` ... `// ///` ブロックの両方をサポートします。

| 型 | フィールド / バリアント | 備考 |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` または `verum`), `requires_cogs: List<Text>` (`requires-cogs` または `dependencies`), `extras: Map<Text, Text>`; コンストラクタ `Frontmatter.empty()` | フラットなキー/値および文字列配列のサブセット（汎用 TOML パーサーではない） |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; メソッド `to_text(&self) -> Text` | `Display`、`Debug`、`PartialEq`、および `Eq` を実装。マーカー欠落、不正な行、または重複キーで返される |

## 対話型 REPL ホスト（`core.cli.repl`） {#interactive-repl-host-core-cli-repl}

`core.cli.repl` は、アプリケーションの `CommandSpec` とハンドラレジストリを再利用して、任意の `App` をラインモードの対話型シェルに変換します。

| 項目 | シグネチャ / バリアント | 目的 |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`、およびゲッター `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | セッション設定（デフォルト：プロンプト `"<app_name>> "`、履歴は上限 `1000` で有効、`verbose_errors = false`） |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | セッション内履歴バッファ |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | 生の入力行の分類 |
| `classify` | `fn(line: &Text) -> LineAction` | `:exit`/`:quit`/`:q`、`:help`/`?`、`:history`/`:h` を認識するか、トークン化された argv を転送 |
| `tokenise` | `fn(line: &Text) -> List<Text>` | `"..."` 二重引用符範囲を尊重しつつ空白区切りトークンに分割 |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | stdin から行を読み取り、`app.try_run` 経由でディスパッチし、最後のハンドラの `ExitCode` を返す |

## 篩型検証（`core.cli.refinement`） {#refinement-validation-core-cli-refinement}

`core.cli.refinement` は `RefinementHandle` メタデータをランタイムバリデータ（`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`）と組み合わせます。

| 項目 | シグネチャ | 挙動 |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | フィールド/フラグ名をランタイム述語関数にマップ |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | 篩型制約が存在する場合に `field_name` を検索し、失敗を `ParseError.refinement_failed` にマップ（述語未登録なら通過） |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | 整数パースと閉区間 `[lo, hi]` を検査 |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | 浮動小数点数パースと閉区間 `[lo, hi]` を検査 |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | `v.len()` が `[min_len, max_len]` 内にあるかを検査 |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | `values` への厳密な所属を検査 |

## 静的文法検証（`verify`、`sat`、`smt_verify`） {#static-grammar-verification-verify-sat-smtverify}

`core.cli` は、自己完結した命題 DPLL SAT ソルバに裏打ちされた 2 つの相補的なコマンドツリー検証層を提供します。すべての検査は `VerificationReport` を返し、その `is_clean(&self) -> Bool` は `Severity.Error` の所見が記録されなかったかを報告し、`to_text(&self) -> Text` は `error [tool > stage]: group 'one' references unknown flag '--missing'` のようなパスを描画します。

### 構造的検証（`core.cli.verify`） {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` はルートとすべてのサブコマンドを宣言順に走査し、以下を検査します。

- 1 つのコマンド内に重複したロングフラグ名がないこと。
- 1 つのコマンド内に重複したショートフラグ文字がないこと。
- すべての `ArgGroup` メンバーが既存のロングフラグを指していること。
- 必須フラグが別の必須フラグと直接 `conflicts_with` していないこと。

型：`Severity`（`Error`、`Warning`、`Info`）、`Finding`（ゲッター `severity(&self) -> &Severity`、`where_(&self) -> &Text`、`message(&self) -> &Text`）、`VerificationReport`（`empty()`、`findings(&self) -> &List<Finding>`、`is_clean()`、`to_text()`）。

### 命題 SAT ソルバ（`core.cli.sat`） {#propositional-sat-solver-core-cli-sat}

`BoolFormula` はオペランドを所有します（`True`、`False`、`Var(Text)`、`Not(Heap<BoolFormula>)`、`And(List<BoolFormula>)`、`Or(List<BoolFormula>)`、`Iff { left, right }`）。評価器は `&BoolFormula` を借用するため、同じ論理式ツリーを繰り返し問い合わせることができます。部分割り当ての下で、`evaluate(&formula, &assignment) -> EvalResult` は結果の決定に必要なオペランドが未割り当ての場合に `EvalResult.Unknown` を返します。

| グループ | 関数 |
| --- | --- |
| コンストラクタ | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| カーディナリティヘルパー | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| 求解および検査 | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### 制約整合性（`core.cli.smt_verify`） {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` は必須フラグ、`ArgGroup` 制約、`requires` 含意、および `conflicts_with` 排他を命題論理式にエンコードし、コマンドツリー全体で選択された `Property` バリアントを検査します。

| 項目 | 意味 |
| --- | --- |
| `Property.CoherentGrammar` | すべてのフラグおよびグループ制約を満たす有効な呼び出しが少なくとも 1 つ存在する |
| `Property.MutexCoverage` | すべての `GroupKind.Exclusive` グループが、そのメンバーの任意のペアの同時有効化を禁止している |
| `Property.RequiredReachable` | すべての必須フラグが少なくとも 1 つの有効な呼び出しで true になり得る |
| `Property.RequiredNoConflict` | 推移的な `requires` / `conflicts_with` 連鎖によって必須フラグが同時に充足不能にならない |
| `all_properties()` | 4 つすべてのプロパティを含む `List<Property>` を返す |
| `verify_smt(&cmd, &properties)` | コマンドツリー全体で要求された SAT 検査を実行する |
| `verify_smt_all(&cmd)` | 4 つすべてのプロパティを実行する |
| `verify_full(&cmd, &properties)` | 構造的 `verify(&cmd)` に続いて `verify_smt(&cmd, &properties)` を合成実行する |

macOS では、深くネストされた検証クライアントのネイティブ実行はレポートを返す前に終了することがあります。大きなネストされたツリーを検証する際はインタプリタ上で検証スイートを実行してください。

## 権限統合（`core.cli.permissions`） {#permissions-integration-core-cli-permissions}

`core.cli.permissions` は粗粒度の `Permission` ケイパビリティ（`NoPerm`、`FilesystemRead`、`FilesystemWrite`、`NetworkOutbound`、`NetworkInbound`、`ProcessSpawn`、`EnvRead`、`EnvWrite`、`RawSyscall(Text)`、それぞれ `.name() -> Text` を持つ）、`PermissionPolicy` コンテナ（`unrestricted()`、`empty()`、`grant(p)`、`allows(&p)`）、および `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>` を定義しています。

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` は最初に欠落している権限を名指しした `Result.Err(ParseError)` を返します。拒否をプロセスの終了コードに直接マップするアプリケーションでは `ExitCode.NoPerm` (`77`) を使用します。CLI が強制する `--allow=<scope>[=<targets>]` および `--deny-all` スクリプトサンドボックスについては[スクリプトモードの権限](../getting-started/script-mode.md)を参照してください。

## プラグインレジストリと外部サブコマンド（`core.cli.plugin`） {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` は 2 つの明示的な機構を提供します。

- **インプロセスプラグインマニフェスト：** `PluginManifest.new(name, version)` はプラグインメタデータと提供される `CommandSpec` サブコマンドを保持し、`PluginRegistry.new()`、`.install(manifest)`、`.count()`、および `.attach_to(&mut root_spec)` はそれらのサブコマンドをルート仕様にマージします。自動的な cog やファイルシステムの `discover()` は存在しません。
- **外部サブコマンドパス検索：** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` は `$PATH`（Unix では `:`、Windows では `;`）を分割し、`<dir>/<app_name>-<subcmd>` を整形します。現在、ディスク上のファイル存在や実行権限を確認せずに `$PATH` から構築された最初の非空候補パスを返すため、呼び出し側はスポーン前に `core.io.fs` で返されたパスを検証すべきです。

## テストヘルパー（`core.cli.testing`） {#testing-helpers-core-cli-testing}

`core.cli.testing` はインプロセスでの argv パース、ファジング、およびスナップショット比較（`try_parse`、`argv_of`、`fuzz_one`、`snapshot_help`、`snapshot_text`、`SimResult`、`ArgvFuzzCallback`）を提供します。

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

描画されたヘルプ、補完、または man ページの出力を期待文字列と比較するには、`snapshot_help(&spec, &expected)` または `snapshot_text(&actual, &expected, &label)` を使用してください。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.cli.error` | **partial** | [core-tests/cli/error](https://github.com/verum-lang/verum/tree/main/core-tests/cli/error) |
| `core.cli.spec` | **partial** | [core-tests/cli/spec](https://github.com/verum-lang/verum/tree/main/core-tests/cli/spec) |
| `core.cli.help` | **partial** | [core-tests/cli/help](https://github.com/verum-lang/verum/tree/main/core-tests/cli/help) |
| `core.cli.context` | **partial** | [core-tests/cli/context](https://github.com/verum-lang/verum/tree/main/core-tests/cli/context) |
| `core.cli.config` | **partial** | [core-tests/cli/config](https://github.com/verum-lang/verum/tree/main/core-tests/cli/config) |
| `core.cli.completion` | **partial** | [core-tests/cli/completion](https://github.com/verum-lang/verum/tree/main/core-tests/cli/completion) |
| `core.cli.manpage` | **partial** | [core-tests/cli/manpage](https://github.com/verum-lang/verum/tree/main/core-tests/cli/manpage) |
| `core.cli.frontmatter` | **partial** | [core-tests/cli/frontmatter](https://github.com/verum-lang/verum/tree/main/core-tests/cli/frontmatter) |
| `core.cli.permissions` | **partial** | [core-tests/cli/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/cli/permissions) |
| `core.cli.plugin` | **partial** | [core-tests/cli/plugin](https://github.com/verum-lang/verum/tree/main/core-tests/cli/plugin) |
| `core.cli.repl` | **partial** | [core-tests/cli/repl](https://github.com/verum-lang/verum/tree/main/core-tests/cli/repl) |
| `core.cli.derive` | **partial** | [core-tests/cli/derive](https://github.com/verum-lang/verum/tree/main/core-tests/cli/derive) |
| `core.cli.sat` | **partial** | [core-tests/cli/sat](https://github.com/verum-lang/verum/tree/main/core-tests/cli/sat) |
| `core.cli.smt_verify` | **partial** | [core-tests/cli/smt_verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/smt_verify) |
| `core.cli.builder` | **partial** | [core-tests/cli/builder](https://github.com/verum-lang/verum/tree/main/core-tests/cli/builder) |
| `core.cli.parser` | **partial** | [core-tests/cli/parser](https://github.com/verum-lang/verum/tree/main/core-tests/cli/parser) |
| `core.cli.runtime`（`prelude`、`example` を含む） | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## 関連項目 {#see-also}

- [スクリプトモード](../getting-started/script-mode.md) — フロントマター権限を持つシバン対応の単一ファイルスクリプト。
- [`core.shell`](./shell.md) — 型付きシェルスクリプト、コマンドパイプライン、および `core.shell.script` ヘルパー。
- [`core.term`](./term.md) — `core.cli.help` の適応的出力の基盤となるターミナルスタイリング。
- [クックブック：CLI ツールの構築](../cookbook/cli-tool.md) — エンドツーエンドの実装例。
