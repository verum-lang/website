---
title: CLI ツールの構築
description: 引数、core.cli を使ったサブコマンド、設定ファイル、エラーチェーン、終了コード、およびスピナー。
locale: "ja"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/ja/docs/cookbook/cli-tool"
---

# CLI ツールの構築 {#building-a-cli-tool}

Verum は、小さなスクリプト向けの低レベルプロセスプリミティブ（`core.base.env`、`core.io.stdio`）と、サブコマンド、永続フラグ、環境変数フォールバック、自動生成ヘルプ、`sysexits.h` 準拠の終了コードを備えた構造化 CLI フレームワーク（`core.cli`）の双方を提供しています。

### 最小構成（直接 `env.args` を使用） {#minimal-direct-env-args}

:::note{title="env には明示的な mount が必要です"}
`core.base.env` は `args() -> List<Text>` を宣言しており、次の 3 通りの書き方がすべて機能します。

| `mount` | 呼び出し箇所 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *（不要）* | `core.base.env.args()` |

`core.base.env` を mount しないまま単なる `env` を使うと、プレリュードの `core.meta.contexts` 由来のメタヘルパー `fn env(key: Text) -> Maybe<Text>` に解決されるため、未定義識別子エラーではなく `fn(Text) -> Maybe<Text>` に対するメソッド未検出の型エラーが発生します。
:::

```verum
mount core.base.env;

fn main() {
    let argv = env.args();
    match argv.get(1) {
        Maybe.Some(first) => {
            if first == "--help" || first == "-h" {
                print_help();
            } else {
                greet(&first);
            }
        }
        Maybe.None => print_help(),
    }
}

fn greet(name: &Text) {
    print(f"Hello, {name}!");
}

fn print_help() {
    print("usage: greet <name>");
}
```

### `core.cli` による構造化 CLI {#structured-cli-with-core-cli}

サブコマンド、フラグ、環境変数フォールバック、使用例、および `--help` / `--version` 描画を備えたツールには、`core.cli` を使用します。

```verum
mount core.cli.prelude.*;
mount core.cli.parser.{ParseOutcome, parse_argv};
mount core.io.stdio;

fn build_spec() -> CommandSpec {
    let verbose = FlagBuilder.switch("verbose", "Enable verbose output")
        .short('v')
        .persistent()
        .build();

    let build_cmd = AppBuilder.new("build", "Build the project")
        .arg(ArgBuilder.new("target", "Build target name").build())
        .flag(FlagBuilder.switch("release", "Build with optimisations").build())
        .build();

    let test_cmd = AppBuilder.new("test", "Run tests")
        .flag(
            FlagBuilder.value("filter", "Only run matching tests")
                .env("MYTOOL_TEST_FILTER")
                .build(),
        )
        .build();

    AppBuilder.new("mytool", "Project automation CLI")
        .version("1.0.0")
        .flag(verbose)
        .subcommand(build_cmd)
        .subcommand(test_cmd)
        .require_subcommand()
        .build()
}

fn dispatch(outcome: &ParseOutcome) -> ExitCode {
    let path = outcome.command_path();
    let sub = if path.len() >= 2 { path[1].clone() } else { "".clone() };
    if sub == "build" {
        let args = outcome.args();
        let target = if args.len() > 0 && args[0].values().len() > 0 {
            args[0].values()[0].clone()
        } else {
            "default".clone()
        };
        stdio.println(&f"Built {target}");
        return ExitCode.ok();
    }
    if sub == "test" {
        stdio.println(&"Running tests");
        return ExitCode.ok();
    }
    ExitCode.usage()
}

fn main() {
    let spec = build_spec();

    // Parse argv and dispatch directly on the matched subcommand.
    let argv: List<Text> = ["mytool", "-v", "build", "app", "--release"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let code = dispatch(&outcome);
    assert_eq(code.code(), 0);

    // `App.try_run` handles `--help` and `--version` without exiting the process.
    let ver_argv: List<Text> = ["mytool", "--version"];
    let ver_code = App.from_spec(spec).try_run(ver_argv).unwrap();
    assert_eq(ver_code.code(), 0);
}
```

`parse_argv` は `CommandSpec` に対してフラグ、引数、環境変数フォールバック、およびサブコマンドを検証し、任意の関数へ直接ディスパッチできる `ParseOutcome` を返します。`App.from_spec(spec).try_run(argv)` はプロセスを終了させることなく `--help`、`--version`、および構造化されたパース診断を処理します（また、スタンドアロンバイナリでは `App.run_or_exit()` が結果の `ExitCode` で終了します。ユーザー定義の関数ポインタを `App.register` に渡すと現在モジュール間の同期呼び出し可能（sync-callable）境界チェックに抵触するため、アプリケーションコードでは `ParseOutcome` 上で直接ディスパッチしてください）。

### 手書きのサブコマンドパース {#hand-rolled-subcommand-parsing}

フレームワークのオーバーヘッドをゼロにしたい場合は、`env.args()` を直和型へと直接パースします。

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.io.stdio.{eprintln};

type Command is
    | Build { release: Bool, target: Maybe<Text> }
    | Test  { filter: Maybe<Text> }
    | Version;

fn parse_args(args: &List<Text>) -> Result<Command, Error> {
    match args.get(1) {
        Maybe.Some(cmd) if cmd == "build" => {
            let mut release = false;
            let mut target: Maybe<Text> = Maybe.None;
            for a in args.iter().skip(2) {
                if a == "--release" {
                    release = true;
                } else if let Maybe.Some(val) = a.strip_prefix(&"--target=") {
                    target = Maybe.Some(val);
                } else {
                    return Result.Err(Error.new(f"unknown flag: {a}"));
                }
            }
            Result.Ok(Command.Build { release, target })
        }
        Maybe.Some(cmd) if cmd == "test" => {
            let filter = args.get(2);
            Result.Ok(Command.Test { filter })
        }
        Maybe.Some(cmd) if cmd == "version" => Result.Ok(Command.Version),
        Maybe.Some(c) => Result.Err(Error.new(f"unknown command: {c}")),
        Maybe.None    => Result.Err(Error.new("no command given")),
    }
}

fn dispatch(cmd: Command) -> Result<(), Error> {
    match cmd {
        Command.Build { release, target } => {
            let name = target.unwrap_or("default");
            print(f"build {name} (release={release})");
            Result.Ok(())
        }
        Command.Test { filter } => {
            let pat = filter.unwrap_or("all");
            print(f"test {pat}");
            Result.Ok(())
        }
        Command.Version => {
            print("1.0.0");
            Result.Ok(())
        }
    }
}

fn main() {
    let outcome = match parse_args(&env.args()) {
        Result.Ok(cmd) => dispatch(cmd),
        Result.Err(e) => Result.Err(e),
    };
    match outcome {
        Result.Ok(()) => (),
        Result.Err(e) => {
            eprintln(&f"error: {e}");
            env.exit(1);
        }
    }
}
```

`List<T>.get(index)` は値で `Maybe<T>` を返し、`Text.strip_prefix(&prefix)` は手動のバイトスライスなしで `Maybe<Text>` を返す点に注目してください（明示的な境界がある場合は `Text.slice(start, end)` も利用可能です）。

### 設定ファイルの読み込み {#reading-config-files}

`core.configuration.toml` は TOML パーサー（`parse` および `parse_table`）を提供し、`core.encoding.json` は JSON 設定向けの `parse_strict` を提供します。

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.configuration.toml;
mount core.io.fs;
mount core.io.path.Path;
mount core.io.protocols.IoErrorKind;

type AppConfig is {
    color: Bool,
    jobs:  Int,
};

implement AppConfig {
    fn defaults() -> AppConfig {
        AppConfig { color: true, jobs: 4 }
    }
}

fn decode_app_config(table: &Map<Text, toml.TomlValue>) -> Result<AppConfig, Error> {
    let mut cfg = AppConfig.defaults();
    if let Maybe.Some(toml.TomlValue.TomlBool(b)) = table.get("color") {
        cfg.color = b;
    }
    if let Maybe.Some(toml.TomlValue.TomlInt(n)) = table.get("jobs") {
        cfg.jobs = n;
    }
    Result.Ok(cfg)
}

fn load_config() -> Result<AppConfig, Error> {
    let home = env.home_dir().unwrap_or(".");
    let path = env.var_opt(&"MYTOOL_CONFIG")
        .unwrap_or_else(|| f"{home}/.mytool/config.toml");

    match fs.read_to_string(&Path.new(&path)) {
        Result.Ok(text) => {
            let table = toml.parse_table(&text)
                .map_err(|e| Error.new(f"invalid config at {path}: {e}"))?;
            decode_app_config(&table)
        }
        Result.Err(e) if e.kind() == IoErrorKind.NotFound => Result.Ok(AppConfig.defaults()),
        Result.Err(e) => Result.Err(Error.new(f"cannot read {path}: {e}")),
    }
}
```

補足：

- Verum はフォーマットマクロではなく `f"..."` 文字列補間を使用します。
- `Maybe<T>` は、`match` に加えて、先行評価のデフォルト値向けの `.unwrap_or(default)` と遅延評価のデフォルト値向けの `.unwrap_or_else(|| ...)` の双方をサポートしています。
- `StreamError`（`IoError`）は `.kind()` メソッドで種別を公開します。`core.base.result.Error` を返す際は `.map_err(...)` で `IoError` および `TomlError` を明示的に変換してください。

### カラー付きエラー出力とエラーチェーン {#coloured-error-output-and-error-chains}

:::caution{title="Style は ANSI 文字列を直接レンダリングしません"}
`core.term.style.Style` はターミナルのセルバッファ（`core.term.render.buffer.set_style`）用の属性を記述する型であり、`Text` を ANSI エスケープコードでラップするメソッドは公開していません。stderr へ直接色を出力するには、エスケープシーケンスをそのまま出力する必要があります。
:::

`ErrorSource` を実装する任意のエラーに対して `core.base.error.ErrorChain` で因果チェーンを走査します（または `format_error_chain(e)` を 1 回呼び出してチェーン全体をフォーマットします）。

```verum
mount core.base.error.ErrorChain;
mount core.base.protocols.ErrorSource;
mount core.io.stdio.{eprint, eprintln};

const RED_BOLD: Text = "\x1b[1;31m";
const RESET:    Text = "\x1b[0m";

fn report_error(e: &dyn ErrorSource) {
    let mut chain = ErrorChain.new(e);
    if let Maybe.Some(top) = chain.next() {
        eprint(&f"{RED_BOLD}error: {RESET}");
        eprintln(&top);
    }
    for cause in chain {
        eprintln(&f"  caused by: {cause}");
    }
}
```

### 終了コード {#exit-codes}

ドメインエラーのバリアントを `core.cli.error.ExitCode`（`.code()` で `Int` に変換される `sysexits.h` 準拠の値）へきれいにマッピングします。

```verum
mount core.base.env;
mount core.base.result.Error;
mount core.cli.error.ExitCode;
mount core.io.stdio.eprintln;

type AppError is
    | Usage(Text)
    | Config(Text)
    | Runtime(Error);

fn run() -> Result<(), AppError> {
    Result.Ok(())
}

fn main() {
    match run() {
        Result.Ok(()) => env.exit_success(),
        Result.Err(AppError.Usage(msg)) => {
            eprintln(&f"usage error: {msg}");
            env.exit(ExitCode.Usage.code());      // 2
        }
        Result.Err(AppError.Config(msg)) => {
            eprintln(&f"config error: {msg}");
            env.exit(ExitCode.ConfigErr.code());  // 78 (EX_CONFIG)
        }
        Result.Err(AppError.Runtime(e)) => {
            eprintln(&f"runtime error: {e}");
            env.exit(ExitCode.GenericError.code()); // 1
        }
    }
}
```

### プログレスバーとスピナー {#progress-bars-spinners}

CLI のプログレスバーとスピナーは `core.shell.progress`（`Progress`、`ProgressStyle`、`Spinner`、`SpinnerStop`）に置かれています。どちらも stdout が TTY でない場合はクリーンに縮退します。

```verum
mount core.shell.progress.{Progress, ProgressStyle, Spinner};
mount core.time.Instant;

async fn run_with_spinner() {
    let started = Instant.now();
    let spin = Spinner.start("loading index");
    let _result = heavy_compute().await;
    spin.stop(f"done in {started.elapsed().as_millis()}ms").await;
}

fn run_with_progress(items: &List<Item>) {
    let mut bar = Progress.new("uploading", items.len())
        .with_style(ProgressStyle.Bar2);
    for item in items {
        upload(item);
        bar.advance();
    }
    bar.done("upload complete");
}
```

`Spinner.start(label)` は現在の非同期ランタイム上でアニメーションタスクをスポーンし、`spin.stop(message)` はそれをキャンセルして、アニメーション終了時に行をクリアして最終メッセージを出力する `SpinnerStop` Future を返します。（フルスクリーン TUI 向けには、`core.term.widget.Spinner` が `Buffer` に描画される `StatefulWidget` として提供されています。）

### 関連項目 {#see-also}

- **[cli](/ja/docs/stdlib/cli)** — `AppBuilder`、`FlagBuilder`、`ArgBuilder`、`ExitCode`、およびヘルプ描画。
- **[configuration](/ja/docs/stdlib/configuration)** — `core.configuration.toml` およびフォーマット非依存の設定読み込み。
- **[shell](/ja/docs/stdlib/shell)** — `Progress`、`Spinner`、およびシェルコマンド実行。
- **[base → env](/ja/docs/stdlib/base)** — CLI 引数、環境変数、終了コード。
- **[io → process](/ja/docs/stdlib/io)** — 外部コマンドの実行。
- **[term](/ja/docs/stdlib/term)** — フル TUI ウィジェットおよびスタイル。
