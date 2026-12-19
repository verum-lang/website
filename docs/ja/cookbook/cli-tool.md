---
title: CLI ツールの構築
description: 引数、サブコマンド、設定ファイル、エラー報告。
locale: "ja"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "d66cdc87da1e135e"
slug: "/ja/docs/cookbook/cli-tool"
---

# CLI ツールの構築 {#building-a-cli-tool}

### 最小構成 {#minimal}

:::note{title="`env` には `mount` が必要で、未指定時のエラーは別のシンボルを指します"}

`core.base.env` は `args() -> List<Text>` を宣言しており、現在次の 3 通りの書き方がすべてコンパイルできます。

| `mount` | 呼び出し箇所 |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *（不要）* | `core.base.env.args()` |

mount を省略しても、単なる `env` は未定義の名前として失敗するわけでは**ありません**。プレリュードによって可視になっている `core/meta/contexts.vr` の `fn env(key: Text) -> Maybe<Text>` に解決されるため、エラーは `no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` — すなわちまったく別の `env` に対する型エラーになります。この注記の以前の版では、これをモジュールに対する名前解決の不具合と解釈していましたが、そうではなく単に mount が不足していただけです。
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

### サブコマンド付き {#with-subcommands}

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

### 設定ファイルの読み込み {#reading-config-files}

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

補足：

- Verum には `format!` マクロはありません — 文字列補間には `f"..."` リテラルを使います。
- `Maybe<T>`（`Option` に相当する型）は、Rust 風の `.unwrap_or_else(closure)` ではなく `match` で分解します。先行評価のデフォルト値を使う場合は `.unwrap_or(default)` を使用してください。

### カラー付きエラー出力 {#coloured-error-output}

:::caution{title="`Style` はそれ自体でレンダリングされません"}
`Style` は端末レンダラー用の属性セットを記述する型です（`core.term.render.buffer.set_style` がセルバッファへ描画します）。`paint` も `to_ansi` も持たず、`Style` と `Text` からエスケープシーケンス付きの文字列を生成する機能はありません（25 個のメソッドすべてで確認済みです）。

ストリームへ直接色を出力するには、エスケープシーケンスを自分で出力する必要があります。`core/cli/help.vr` もそのように実装されています。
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

### 終了コード {#exit-codes}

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

### プログレスバーとスピナー {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new().frames(&SpinnerFrames.Dots);
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### 関連項目 {#see-also}

- **[base → env](/ja/docs/stdlib/base)** — CLI 引数、環境変数、パス。
- **[io → process](/ja/docs/stdlib/io)** — 外部コマンドの実行。
- **[term](/ja/docs/stdlib/term)** — カラー出力、スピナー、フル TUI。
