---
title: "建置 CLI 工具"
description: "引數、子命令、設定檔、錯誤回報。"
locale: "zh-tw"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/zh-tw/docs/cookbook/cli-tool"
---

# 建置 CLI 工具 {#building-a-cli-tool}

### 最簡範例 {#minimal}

:::note{title="`env` 需要搭配 `mount`，否則錯誤訊息會指向其他東西"}

`core.base.env` 宣告了 `args() -> List<Text>`，且以下三種寫法目前都能通過編譯：

| `mount` | 呼叫點 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(無需 mount)* | `core.base.env.args()` |

若省略 `mount`，裸用的 `env` **不會**因找不到名稱而失敗。它會解析為已經由 prelude 匯入可見的 `core/meta/contexts.vr` 中的 `fn env(key: Text) -> Maybe<Text>`，因此產生的錯誤會是 `no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —— 一個完全指向另一個 `env` 的型別錯誤。本說明的早期版本曾誤以為該模組的名稱解析出了問題；其實不然，只是缺少了 `mount` 而已。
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

### 搭配子命令 {#with-subcommands}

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

### 讀取設定檔 {#reading-config-files}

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

注意事項：

- Verum 沒有 `format!` 巨集 —— 字串插值使用的是 `f"..."` 常值語法。
- `Maybe<T>`（對應 `Option`）透過 `match` 進行解構，而不是 Rust 風格的 `.unwrap_or_else(closure)`。若要立即提供預設值，請使用 `.unwrap_or(default)`。

### 彩色錯誤輸出 {#coloured-error-output}

:::caution{title="`Style` 不會自行渲染"}
`Style` 描述的是給終端機渲染器使用的一組屬性（`core.term.render.buffer.set_style` 會將它繪製進字元格緩衝區）。它沒有 `paint`、沒有 `to_ansi`，也沒有任何能將 `Style` 與 `Text` 轉換成包覆跳脫字元字串的方法 —— 已對照其全部 25 個方法確認無誤。

若要直接將顏色寫入串流，代表你必須自行輸出 ANSI 跳脫序列，這正是 `core/cli/help.vr` 的做法。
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

### 結束代碼 {#exit-codes}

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

### 進度條與旋轉指示器 {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### 延伸閱讀 {#see-also}

- **[base → env](/zh-tw/docs/stdlib/base)** —— CLI 引數、環境變數、路徑。
- **[io → process](/zh-tw/docs/stdlib/io)** —— 執行外部指令。
- **[term](/zh-tw/docs/stdlib/term)** —— 色彩、旋轉指示器、完整 TUI。
