---
title: 构建 CLI 工具
description: 参数、子命令、配置与错误报告。
locale: "zh"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "d66cdc87da1e135e"
slug: "/zh/docs/cookbook/cli-tool"
---

# 构建 CLI 工具 {#building-a-cli-tool}

### 最小示例 {#minimal}

:::note{title="`env` 需要显式 `mount`，且缺失时的报错指向另一个实体"}

`core.base.env` 声明了 `args() -> List<Text>`，以下三种写法在当前均可通过编译：

| `mount` | 调用点 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *（无需导入）* | `core.base.env.args()` |

如果省去 `mount`，裸写的 `env` **并不会**被报成未知名称。它会解析为 `core/meta/contexts.vr` 中通过 prelude 默认可见的 `fn env(key: Text) -> Maybe<Text>`，因此产生的错误信息会是 `no method named 'args' found for type 'fn(Text) -> Maybe<Text>'`——这是一个完全指向另一个 `env` 的类型错误。本说明早先的版本曾误以为这是该模块的名称解析坏掉了；其实并非如此，只是缺少了 `mount` 语句。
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

### 带子命令 {#with-subcommands}

```verum
mount core.base.env;

type Command is
    | Build { release: Bool, target: Maybe<Text> }
    | Test  { filter: Maybe<Text> }
    | Version;

fn parse_args(args: &List<Text>) -> Result<Command, Error> {
    match args.get(1).map(|s| s.as_str()) {
        Maybe.Some("build") => {
            let mut release = false;
            let mut target = Maybe.None;
            for a in args.iter().skip(2) {
                match a.as_str() {
                    "--release"              => release = true,
                    s if s.starts_with("--target=")
                        => target = Maybe.Some(s[9..].to_string()),
                    _ => return Result.Err(Error.new(&f"unknown flag {a}")),
                }
            }
            Result.Ok(Command.Build { release, target })
        }
        Maybe.Some("test") => {
            let filter = args.get(2).cloned();
            Result.Ok(Command.Test { filter })
        }
        Maybe.Some("version") => Result.Ok(Command.Version),
        Maybe.Some(c) => Result.Err(Error.new(&f"unknown command: {c}")),
        Maybe.None    => Result.Err(Error.new(&"no command given")),
    }
}

fn main() {
    match parse_args(&env.args()).and_then(dispatch) {
        Result.Ok(()) => (),
        Result.Err(e) => { eprintln(&f"error: {e}"); env.exit(1); }
    }
}
```

### 读取配置文件 {#reading-config-files}

```verum
fn load_config() -> Result<Config, Error> {
    let home = env.home_dir().unwrap_or(Text.from("."));
    let path = match env.var_opt(&Text.from("MYTOOL_CONFIG")) {
        Some(p) => p,
        None    => f"{home}/.mytool/config.toml",
    };

    match fs.read_to_string(&Path.from(&path)) {
        Result.Ok(text) => toml_parse(&text).map_err(Error.from),
        Result.Err(e) if e.kind == IoErrorKind.NotFound => Result.Ok(Config.default()),
        Result.Err(e) => Result.Err(Error.from(e)),
    }
}
```

说明：

- Verum 没有 `format!` 宏——字符串插值统一使用 `f"..."` 字面量。
- `Maybe<T>`（等价于 `Option`）通过 `match` 解构，而不是 Rust 风格的 `.unwrap_or_else(closure)`。对于及早求值的默认值，请使用 `.unwrap_or(default)`。

### 带颜色的错误输出 {#coloured-error-output}

:::caution{title="`Style` 不会自行渲染"}
`Style` 描述的是供终端渲染器使用的属性集（`core.term.render.buffer.set_style` 会将其绘制进单元格缓冲区）。经核查其全部 25 个方法，它没有 `paint`、没有 `to_ansi`，也没有任何能把 `Style` 与 `Text` 组合成带 ANSI 转义序列字符串的方法。

要直接向输出流写入颜色，就需要自己输出转义序列——`core/cli/help.vr` 正是这样做的。
:::

```verum
const RED_BOLD: Text = "\x1b[1;31m";
const RESET:    Text = "\x1b[0m";

fn report_error(e: &Error) {
    eprint(&f"{RED_BOLD}error: {RESET}");
    eprintln(&e.to_string());
    for src in e.chain().skip(1) {
        eprintln(&f"  caused by: {src}");
    }
}
```

### 退出码 {#exit-codes}

```verum
fn main() {
    match run() {
        Result.Ok(())                                  => env.exit_success(),
        Result.Err(e) if e.is_user_error()             => { report_error(&e); env.exit(1); }
        Result.Err(e) if e.is_config_error()           => { report_error(&e); env.exit(78); }  // sysexits EX_CONFIG
        Result.Err(e)                                  => { report_error(&e); env.exit(1); }
    }
}
```

### 进度条与加载指示器 {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new().frames(&SpinnerFrames.Dots);
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### 另见 {#see-also}

- **[base → env](/zh/docs/stdlib/base)** — CLI 参数、环境变量、路径。
- **[io → process](/zh/docs/stdlib/io)** — 运行外部命令。
- **[term](/zh/docs/stdlib/term)** — 颜色、加载指示器、完整 TUI。
