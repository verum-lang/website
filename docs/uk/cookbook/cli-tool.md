---
title: "Створення CLI-інструмента"
description: "Аргументи, підкоманди, конфігурація, повідомлення про помилки."
locale: "uk"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "d66cdc87da1e135e"
slug: "/uk/docs/cookbook/cli-tool"
---

# Створення CLI-інструмента {#building-a-cli-tool}

### Мінімальний варіант {#minimal}

:::note{title="`env` потребує власного `mount`, а помилка називає інше"}

`core.base.env` оголошує `args() -> List<Text>`, і сьогодні компілюються
всі три варіанти запису:

| `mount` | місце виклику |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(не потрібен)* | `core.base.env.args()` |

Якщо пропустити `mount`, то голий `env` **не** зазнає невдачі як невідоме
ім'я. Він розв'яжеться до `fn env(key: Text) -> Maybe<Text>` із
`core/meta/contexts.vr`, яку робить видимою прелюдія, тож помилка буде
такою: `no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
помилка типізації зовсім щодо іншого `env`. Попередня версія цієї примітки
трактувала це як зламане розв'язання імен для модуля. Це не так; просто
бракувало `mount`.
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

### Із підкомандами {#with-subcommands}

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

### Читання файлів конфігурації {#reading-config-files}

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

Примітки:

- У Verum немає макросу `format!` — інтерполяція рядків використовує
  літерал `f"..."`.
- `Maybe<T>` (відповідник `Option`) деконструюється через `match`, а не
  через `.unwrap_or_else(closure)` у стилі Rust. Для жадібного типового
  значення використовуйте `.unwrap_or(default)`.

### Кольоровий вивід помилок {#coloured-error-output}

:::caution{title="`Style` не відмальовує себе сам"}
`Style` описує набір атрибутів для термінального ВІДМАЛЬОВУВАЧА
(`core.term.render.buffer.set_style` вписує його в буфер комірок). Він не
має ні `paint`, ні `to_ansi`, ні чогось, що перетворює `Style` плюс `Text`
на рядок, обгорнутий escape-послідовностями — перевірено за всіма його
25 методами.

Пряме виведення кольору в потік означає самостійну емісію
escape-послідовностей — саме так робить `core/cli/help.vr`.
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

### Коди виходу {#exit-codes}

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

### Індикатори прогресу та спінери {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new().frames(&SpinnerFrames.Dots);
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Дивіться також {#see-also}

- **[base → env](/uk/docs/stdlib/base)** — аргументи CLI, змінні середовища, шляхи.
- **[io → process](/uk/docs/stdlib/io)** — запуск зовнішніх команд.
- **[term](/uk/docs/stdlib/term)** — кольори, спінери, повноцінний TUI.
