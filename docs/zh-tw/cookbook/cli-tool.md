---
title: "建置 CLI 工具"
description: "引數、使用 core.cli 建置子命令、設定檔、錯誤鏈、結束代碼與旋轉指示器。"
locale: "zh-tw"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/zh-tw/docs/cookbook/cli-tool"
---

# 建置 CLI 工具 {#building-a-cli-tool}

Verum 同時提供適合小型指令碼的低階處理程序原語（`core.base.env`、`core.io.stdio`），以及一套結構化的 CLI 框架（`core.cli`），支援子命令、持久旗標（persistent flag）、環境變數後備、自動產生的說明文字，以及對齊 `sysexits.h` 的結束代碼。

### 最簡範例（直接讀取 `env.args`） {#minimal-direct-env-args}

:::note{title="env 需要明確的 mount"}

`core.base.env` 宣告了 `args() -> List<Text>`，且以下三種寫法皆可正常運作：

| `mount` | 呼叫點 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(無需 mount)* | `core.base.env.args()` |

若未掛載 `core.base.env`，裸用的 `env` 會解析為來自 `core.meta.contexts` 的 prelude 中繼輔助函式 `fn env(key: Text) -> Maybe<Text>`，進而產生在 `fn(Text) -> Maybe<Text>` 上找不到方法的型別錯誤，而非找不到識別字的錯誤。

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

### 使用 `core.cli` 建置結構化 CLI {#structured-cli-with-core-cli}

針對包含子命令、旗標、環境變數後備、使用範例以及 `--help` / `--version` 渲染的工具，請使用 `core.cli`：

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

`parse_argv` 會依據 `CommandSpec` 驗證旗標、引數、環境變數後備與子命令，並回傳一個可直接分派至任意函式的 `ParseOutcome`。`App.from_spec(spec).try_run(argv)` 會在不結束處理程序的情況下處理 `--help`、`--version` 與結構化剖析診斷訊息（在獨立二進位檔中，`App.run_or_exit()` 會以產生的 `ExitCode` 結束；目前將使用者定義的函式指標傳遞給 `App.register` 會觸發跨模組同步可呼叫約束檢查，因此在應用程式碼中請直接依據 `ParseOutcome` 進行分派）。

### 手動解析子命令 {#hand-rolled-subcommand-parsing}

若希望達成零框架開銷，可直接將 `env.args()` 剖析為和型別（sum type）：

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

請注意，`List<T>.get(index)` 會以值（by value）傳回 `Maybe<T>`，而 `Text.strip_prefix(&prefix)` 會傳回 `Maybe<Text>`，無需手動進行位元組切片（當具備明確邊界時亦可使用 `Text.slice(start, end)`）。

### 讀取設定檔 {#reading-config-files}

`core.configuration.toml` 隨附了 TOML 剖析器（`parse` 與 `parse_table`），而 `core.encoding.json` 則為 JSON 設定檔提供了 `parse_strict`：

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

注意事項：

- Verum 使用 `f"..."` 字串插值，而非格式化巨集。
- `Maybe<T>` 同時支援用於及早預設值的 `.unwrap_or(default)`、用於惰性預設值的 `.unwrap_or_else(|| ...)`，以及 `match`。
- `StreamError`（`IoError`）透過 `.kind()` 方法揭露其錯誤種類。當需要回傳 `core.base.result.Error` 時，請以 `.map_err(...)` 明確轉換 `IoError` 與 `TomlError`。

### 彩色錯誤輸出與錯誤鏈 {#coloured-error-output-and-error-chains}

:::caution{title="Style 不會直接渲染 ANSI 字串"}

`core.term.style.Style` 描述的是給終端機字元格緩衝區使用的屬性（`core.term.render.buffer.set_style`）。它未提供將 `Text` 包裝為 ANSI 跳脫碼的方法。若要直接將顏色寫入 stderr，必須自行輸出跳脫序列。

:::

對於任何實作了 `ErrorSource` 的錯誤，皆可使用 `core.base.error.ErrorChain` 走訪其因果鏈（或使用 `format_error_chain(e)` 一次格式化整條錯誤鏈）：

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

### 結束代碼 {#exit-codes}

將領域錯誤變體乾淨地對應至 `core.cli.error.ExitCode`（對齊 `sysexits.h` 的數值，透過 `.code()` 轉換為 `Int`）：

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

### 進度條與旋轉指示器 {#progress-bars-spinners}

CLI 進度條與旋轉指示器位於 `core.shell.progress`（`Progress`、`ProgressStyle`、`Spinner`、`SpinnerStop`）。當 stdout 不是 TTY 時，兩者皆會優雅降級：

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

`Spinner.start(label)` 會在目前的非同步執行期上衍生一個動畫工作；`spin.stop(message)` 則會將其取消並傳回一個 `SpinnerStop` future，在動畫結束後清除該行並印出最終訊息。（針對全螢幕 TUI，`core.term.widget.Spinner` 是繪製進 `Buffer` 的 `StatefulWidget`。）

### 延伸閱讀 {#see-also}

- **[cli](/zh-tw/docs/stdlib/cli)** —— `AppBuilder`、`FlagBuilder`、`ArgBuilder`、`ExitCode` 與說明渲染。
- **[configuration](/zh-tw/docs/stdlib/configuration)** —— `core.configuration.toml` 與格式無關的設定載入。
- **[shell](/zh-tw/docs/stdlib/shell)** —— `Progress`、`Spinner` 與 shell 命令執行。
- **[base → env](/zh-tw/docs/stdlib/base)** —— CLI 引數、環境變數、結束代碼。
- **[io → process](/zh-tw/docs/stdlib/io)** —— 執行外部命令。
- **[term](/zh-tw/docs/stdlib/term)** —— 完整的 TUI 小工具與樣式。
