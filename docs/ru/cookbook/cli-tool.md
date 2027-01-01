---
title: Создание CLI-утилиты
description: Аргументы, подкоманды с core.cli, файлы конфигурации, цепочки ошибок, коды завершения и индикаторы выполнения.
locale: "ru"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/ru/docs/cookbook/cli-tool"
---

# Создание CLI-утилиты {#building-a-cli-tool}

Verum поставляет как низкоуровневые примитивы процесса (`core.base.env`,
`core.io.stdio`) для небольших скриптов, так и структурированный CLI-фреймворк
(`core.cli`) с подкомандами, постоянными флагами, резервными переменными
окружения, автогенерацией справки и кодами завершения, согласованными с
`sysexits.h`.

### Минимальный пример (прямой `env.args`) {#minimal-direct-env-args}

:::note{title="env требует явного mount"}
`core.base.env` объявляет `args() -> List<Text>`, и все три варианта записи
работают:

| `mount` | место вызова |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(не требуется)* | `core.base.env.args()` |

Без подключения `core.base.env` голое имя `env` разрешится в мета-помощник
прелюдии `fn env(key: Text) -> Maybe<Text>` из `core.meta.contexts`, что даст
ошибку отсутствующего метода у типа `fn(Text) -> Maybe<Text>`, а не ошибку
неизвестного идентификатора.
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

### Структурированный CLI с `core.cli` {#structured-cli-with-core-cli}

Для утилит с подкомандами, флагами, резервными переменными окружения,
примерами использования и выводом `--help` / `--version` используйте `core.cli`:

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

`parse_argv` проверяет флаги, аргументы, резервные переменные окружения и
подкоманды на соответствие `CommandSpec`, возвращая `ParseOutcome`, который
можно напрямую передать для диспетчеризации в любую функцию.
`App.from_spec(spec).try_run(argv)` обрабатывает `--help`, `--version` и
структурированную диагностику разбора без завершения процесса (а
`App.run_or_exit()` завершает процесс с итоговым `ExitCode` в автономных
бинарных файлах; передача пользовательских указателей на функции в
`App.register` в настоящее время наталкивается на межмодульную проверку
ограничения синхронной вызываемости, поэтому в прикладном коде выполняйте
диспетчеризацию напрямую по `ParseOutcome`).

### Ручной разбор подкоманд {#hand-rolled-subcommand-parsing}

Если накладные расходы фреймворка нежелательны, разбирайте `env.args()`
непосредственно в тип-сумму:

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

Обратите внимание, что `List<T>.get(index)` возвращает `Maybe<T>` по значению, а
`Text.strip_prefix(&prefix)` возвращает `Maybe<Text>` без ручного взятия
байтовых срезов (`Text.slice(start, end)` также доступен при явных границах).

### Чтение файлов конфигурации {#reading-config-files}

`core.configuration.toml` предоставляет парсер TOML (`parse` и `parse_table`),
а `core.encoding.json` предоставляет `parse_strict` для JSON-конфигураций:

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

Примечания:

- Verum использует строковую интерполяцию `f"..."`, а не макрос форматирования.
- `Maybe<T>` поддерживает как `.unwrap_or(default)` для энергичных значений по
  умолчанию, так и `.unwrap_or_else(|| ...)` для ленивых, а также `match`.
- `StreamError` (`IoError`) предоставляет свой вид через метод `.kind()`.
  При возврате `core.base.result.Error` явно преобразуйте `IoError` и
  `TomlError` через `.map_err(...)`.

### Цветной вывод ошибок и цепочки ошибок {#coloured-error-output-and-error-chains}

:::caution{title="Style не формирует ANSI-строки напрямую"}
`core.term.style.Style` описывает атрибуты для ячеек буфера терминала
(`core.term.render.buffer.set_style`). У него нет метода, оборачивающего `Text`
в escape-последовательности ANSI. Для цветного вывода напрямую в stderr
последовательности нужно выводить явно.
:::

Обходите причинные цепочки у любой ошибки, реализующей `ErrorSource`, с помощью
`core.base.error.ErrorChain` (либо форматируйте всю цепочку одним вызовом
`format_error_chain(e)`):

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

### Коды завершения {#exit-codes}

Чётко сопоставляйте варианты доменных ошибок со значениями
`core.cli.error.ExitCode` (согласованными с `sysexits.h` и приводимыми к `Int`
через `.code()`):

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

### Индикаторы прогресса и спиннеры {#progress-bars-spinners}

Индикаторы прогресса и спиннеры для CLI находятся в `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Оба корректно
деградируют, если stdout не является TTY:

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

`Spinner.start(label)` запускает задачу анимации в текущем асинхронном
рантайме; `spin.stop(message)` отменяет её и возвращает футуру `SpinnerStop`,
которая очищает строку и печатает итоговое сообщение после завершения
анимации. (Для полноэкранных TUI в `core.term.widget.Spinner` есть
`StatefulWidget`, отрисовываемый в `Buffer`.)

### Смотрите также {#see-also}

- **[cli](/ru/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` и отрисовка справки.
- **[configuration](/ru/docs/stdlib/configuration)** — `core.configuration.toml`
  и загрузка конфигураций независимо от формата.
- **[shell](/ru/docs/stdlib/shell)** — `Progress`, `Spinner` и выполнение
  команд оболочки.
- **[base → env](/ru/docs/stdlib/base)** — аргументы CLI, переменные
  окружения, коды завершения.
- **[io → process](/ru/docs/stdlib/io)** — запуск внешних команд.
- **[term](/ru/docs/stdlib/term)** — полноэкранные TUI-виджеты и стили.
