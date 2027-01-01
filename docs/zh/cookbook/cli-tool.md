---
title: 构建 CLI 工具
description: 参数、配合 core.cli 使用子命令、配置文件、错误链、退出码与加载指示器。
locale: "zh"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/zh/docs/cookbook/cli-tool"
---

# 构建 CLI 工具 {#building-a-cli-tool}

Verum 既为小型脚本提供了底层进程原语（`core.base.env`、`core.io.stdio`），也提供了一套结构化的 CLI 框架（`core.cli`），支持子命令、持久标志、环境变量回退、自动生成帮助以及与 `sysexits.h` 对齐的退出码。

### 最小示例（直接使用 `env.args`） {#minimal-direct-env-args}

:::note{title="env 需要显式 mount"}
`core.base.env` 声明了 `args() -> List<Text>`，以下三种写法均有效：

| `mount` | 调用点 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *（无需导入）* | `core.base.env.args()` |

如果不显式挂载 `core.base.env`，裸写的 `env` 会解析为 `core.meta.contexts` 中的 prelude 元辅助函数 `fn env(key: Text) -> Maybe<Text>`，从而产生指向 `fn(Text) -> Maybe<Text>` 的方法未找到类型错误，而非未知标识符错误。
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

### 使用 `core.cli` 构建结构化 CLI {#structured-cli-with-core-cli}

对于需要子命令、标志、环境变量回退、使用示例以及 `--help` / `--version` 渲染的工具，请使用 `core.cli`：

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

`parse_argv` 会对照 `CommandSpec` 校验标志、参数、环境变量回退与子命令，并返回一个可直接分派给任意函数的 `ParseOutcome`。`App.from_spec(spec).try_run(argv)` 负责处理 `--help`、`--version` 以及结构化的解析诊断信息，而不会退出进程（在独立可执行文件中，`App.run_or_exit()` 会以返回的 `ExitCode` 退出；目前向 `App.register` 传入用户定义的函数指针会触发跨模块同步可调用约束检查，因此在应用代码中请直接基于 `ParseOutcome` 进行分派）。

### 手动解析子命令 {#hand-rolled-subcommand-parsing}

当你希望实现零框架开销时，可以直接将 `env.args()` 解析为一个和类型：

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

注意：`List<T>.get(index)` 按值返回 `Maybe<T>`，而 `Text.strip_prefix(&prefix)` 直接返回 `Maybe<Text>`，无需手动字节切片（当你拥有显式边界时，也可以使用 `Text.slice(start, end)`）。

### 读取配置文件 {#reading-config-files}

`core.configuration.toml` 提供了 TOML 解析器（`parse` 与 `parse_table`），而 `core.encoding.json` 则为 JSON 配置提供了 `parse_strict`：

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

注意事项：

- Verum 使用 `f"..."` 字符串插值语法，而不是格式化宏。
- `Maybe<T>` 同时支持用于及早求值默认值的 `.unwrap_or(default)` 和用于惰性默认值的 `.unwrap_or_else(|| ...)`，以及 `match`。
- `StreamError`（`IoError`）通过 `.kind()` 方法暴露其错误类别。当返回 `core.base.result.Error` 时，请使用 `.map_err(...)` 显式转换 `IoError` 和 `TomlError`。

### 彩色错误输出与错误链 {#coloured-error-output-and-error-chains}

:::caution{title="Style 不直接渲染 ANSI 字符串"}
`core.term.style.Style` 用于描述终端单元格缓冲区（`core.term.render.buffer.set_style`）的样式属性。它并未暴露将 `Text` 包裹在 ANSI 转义序列中的方法。若要直接向 stderr 输出彩色文本，需要直接输出转义序列。
:::

使用 `core.base.error.ErrorChain` 遍历实现了 `ErrorSource` 的任意错误的因果链（或使用 `format_error_chain(e)` 一次性格式化整条错误链）：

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

### 退出码 {#exit-codes}

将领域错误变体清晰地映射到 `core.cli.error.ExitCode`（与 `sysexits.h` 对齐的值，可通过 `.code()` 转换为 `Int`）：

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

### 进度条与加载指示器 {#progress-bars-spinners}

CLI 进度条和加载指示器位于 `core.shell.progress` 中（`Progress`、`ProgressStyle`、`Spinner`、`SpinnerStop`）。当标准输出不是 TTY 时，二者都会自动优雅降级：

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

`Spinner.start(label)` 会在当前异步运行时上派生一个动画任务；`spin.stop(message)` 会取消该任务并返回一个 `SpinnerStop` future，在动画结束时清除当前行并打印最终消息。（对于全屏 TUI 界面，`core.term.widget.Spinner` 是渲染到 `Buffer` 中的 `StatefulWidget`。）

### 另请参阅 {#see-also}

- **[cli](/zh/docs/stdlib/cli)** —— `AppBuilder`、`FlagBuilder`、`ArgBuilder`、`ExitCode` 与帮助渲染。
- **[configuration](/zh/docs/stdlib/configuration)** —— `core.configuration.toml` 与格式无关的配置加载。
- **[shell](/zh/docs/stdlib/shell)** —— `Progress`、`Spinner` 与 Shell 命令执行。
- **[base → env](/zh/docs/stdlib/base)** —— CLI 参数、环境变量、退出码。
- **[io → process](/zh/docs/stdlib/io)** —— 运行外部命令。
- **[term](/zh/docs/stdlib/term)** —— 完整的 TUI 组件与样式。
