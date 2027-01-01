---
title: "Створення CLI-інструмента"
description: "Аргументи, підкоманди з core.cli, файли конфігурації, ланцюжки помилок, коди виходу та спінери."
locale: "uk"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/uk/docs/cookbook/cli-tool"
---

# Створення CLI-інструмента {#building-a-cli-tool}

Verum постачає як низькорівневі примітиви процесів (`core.base.env`,
`core.io.stdio`) для крихітних скриптів, так і структурований фреймворк CLI
(`core.cli`) із підкомандами, наскрізними прапорцями, резервними змінними
оточення, автоматично згенерованою довідкою та кодами виходу за `sysexits.h`.

### Мінімальний варіант (прямий `env.args`) {#minimal-direct-env-args}

:::note{title="env потребує явного mount"}
`core.base.env` оголошує `args() -> List<Text>`, і працюють усі три
варіанти запису:

| `mount` | місце виклику |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(не потрібен)* | `core.base.env.args()` |

Без підключення `core.base.env` голий `env` розв'язується до допоміжної
мета-функції з прелюдії `fn env(key: Text) -> Maybe<Text>` із `core.meta.contexts`,
що породжує помилку типізації про відсутність методу для `fn(Text) -> Maybe<Text>`,
а не помилку невідомого ідентифікатора.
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

### Структурований CLI за допомогою `core.cli` {#structured-cli-with-core-cli}

Для утиліт із підкомандами, прапорцями, резервними змінними оточення,
прикладами використання та виведенням `--help` / `--version` використовуйте
`core.cli`:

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

`parse_argv` перевіряє прапорці, аргументи, резервні змінні оточення та
підкоманди на відповідність `CommandSpec`, повертаючи `ParseOutcome`, який
можна напряму передати для диспетчеризації до будь-якої функції.
`App.from_spec(spec).try_run(argv)` обробляє `--help`, `--version` і
структуровану діагностику розбору без завершення процесу (а `App.run_or_exit()`
завершує процес із підсумковим `ExitCode` в автономних виконуваних файлах;
передавання користувацьких вказівників на функції в `App.register` наразі
натрапляє на міжмодульну перевірку обмеження синхронного виклику, тому в
прикладному коді виконуйте диспетчеризацію безпосередньо за `ParseOutcome`).

### Ручний розбір підкоманд {#hand-rolled-subcommand-parsing}

Коли потрібні нульові накладні витрати фреймворку, розбирайте `env.args()`
безпосередньо в тип-суму:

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

Зверніть увагу, що `List<T>.get(index)` повертає `Maybe<T>` за значенням, а
`Text.strip_prefix(&prefix)` повертає `Maybe<Text>` без ручного зрізання байтів
(`Text.slice(start, end)` також доступний, коли у вас є явні межі).

### Читання файлів конфігурації {#reading-config-files}

`core.configuration.toml` постачає парсер TOML (`parse` і `parse_table`),
а `core.encoding.json` надає `parse_strict` для конфігурацій у JSON:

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

Примітки:

- Verum використовує рядкову інтерполяцію `f"..."` замість макросу форматування.
- `Maybe<T>` підтримує як `.unwrap_or(default)` для жадібних типових значень,
  так і `.unwrap_or_else(|| ...)` для лінивих типових значень, а також `match`.
- `StreamError` (`IoError`) відкриває свій тип через метод `.kind()`.
  Перетворюйте `IoError` і `TomlError` явно за допомогою `.map_err(...)`,
  коли повертаєте `core.base.result.Error`.

### Кольоровий вивід помилок і ланцюжки помилок {#coloured-error-output-and-error-chains}

:::caution{title="Style не відмальовує ANSI-рядки безпосередньо"}
`core.term.style.Style` описує атрибути для термінального буфера комірок
(`core.term.render.buffer.set_style`). Він не надає методу для обгортання
`Text` в ANSI escape-послідовності. Пряме виведення кольору в stderr
означає самостійну емісію escape-послідовностей.
:::

Обходьте причинно-наслідкові ланцюжки на будь-якій помилці, що реалізує
`ErrorSource`, за допомогою `core.base.error.ErrorChain` (або відформатуйте
увесь ланцюжок одним викликом через `format_error_chain(e)`):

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

### Коди виходу {#exit-codes}

Чітко відображайте доменні варіанти помилок на `core.cli.error.ExitCode`
(значення, узгоджені із `sysexits.h`, перетворюються на `Int` через `.code()`):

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

### Індикатори прогресу та спінери {#progress-bars-spinners}

Індикатори прогресу та спінери CLI містяться в `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Обидва коректно
деградують, коли stdout не є TTY:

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

`Spinner.start(label)` запускає задачу анімації в поточному асинхронному
середовищі виконання; `spin.stop(message)` скасовує її й повертає футуру
`SpinnerStop`, яка очищає рядок і друкує підсумкове повідомлення після
завершення анімації. (Для повноекранних TUI `core.term.widget.Spinner` є
`StatefulWidget`, що відмальовується в `Buffer`.)

### Дивіться також {#see-also}

- **[cli](/uk/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` та рендеринг довідки.
- **[configuration](/uk/docs/stdlib/configuration)** — `core.configuration.toml`
  і незалежне від формату завантаження конфігурації.
- **[shell](/uk/docs/stdlib/shell)** — `Progress`, `Spinner` і виконання
  команд оболонки.
- **[base → env](/uk/docs/stdlib/base)** — аргументи CLI, змінні оточення, коди виходу.
- **[io → process](/uk/docs/stdlib/io)** — запуск зовнішніх команд.
- **[term](/uk/docs/stdlib/term)** — повноцінні віджети та стилі TUI.
