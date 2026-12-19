---
title: Создание CLI-утилиты
description: Аргументы, подкоманды, конфигурация, вывод ошибок.
locale: "ru"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "d66cdc87da1e135e"
slug: "/ru/docs/cookbook/cli-tool"
---

# Создание CLI-утилиты {#building-a-cli-tool}

### Минимальный пример {#minimal}

:::note{title="`env` требует `mount`, а ошибка указывает на другое"}

`core.base.env` объявляет `args() -> List<Text>`, и все три
варианта записи компилируются:

| `mount` | место вызова |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(не требуется)* | `core.base.env.args()` |

Если опустить `mount`, голое имя `env` **не** вызовет ошибку неизвестного имени.
Оно разрешится в `fn env(key: Text) -> Maybe<Text>` из `core/meta/contexts.vr`,
которую делает видимой прелюдия, поэтому ошибка будет
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
ошибка типизации совершенно другого `env`. Предыдущая версия
этой заметки трактовала это как поломку разрешения имён для модуля. Это
не так; просто не хватало `mount`.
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

### С подкомандами {#with-subcommands}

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

### Чтение файлов конфигурации {#reading-config-files}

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

Примечания:

- В Verum нет макроса `format!` — для интерполяции строк используется
  литерал `f"..."`.
- `Maybe<T>` (аналог `Option`) деконструируется через `match`,
  а не в стиле Rust через `.unwrap_or_else(closure)`. Для энергичного значения
  по умолчанию используйте `.unwrap_or(default)`.

### Цветной вывод ошибок {#coloured-error-output}

:::caution{title="`Style` не рендерит сам себя"}
`Style` описывает набор атрибутов для терминального РЕНДЕРЕРА
(`core.term.render.buffer.set_style` отрисовывает его в буфер ячеек). У него
нет ни `paint`, ни `to_ansi`, ни чего-либо ещё, превращающего пару `Style` и
`Text` в строку с escape-последовательностями — проверено по всем 25 его методам.

Вывод цвета напрямую в поток означает самостоятельную запись escape-кода,
именно так делает `core/cli/help.vr`.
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

### Коды завершения {#exit-codes}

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

### Индикаторы прогресса и спиннеры {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new().frames(&SpinnerFrames.Dots);
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### См. также {#see-also}

- **[base → env](/ru/docs/stdlib/base)** — аргументы CLI, переменные окружения, пути.
- **[io → process](/ru/docs/stdlib/io)** — запуск внешних команд.
- **[term](/ru/docs/stdlib/term)** — цвета, спиннеры, полноценный TUI.
