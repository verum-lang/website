---
title: "Tworzenie narzędzia CLI"
description: "Argumenty, podpolecenia za pomocą core.cli, pliki konfiguracyjne, łańcuchy błędów, kody wyjścia oraz wskaźniki postępu."
locale: "pl"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/pl/docs/cookbook/cli-tool"
---

# Tworzenie narzędzia CLI {#building-a-cli-tool}

Verum dostarcza zarówno niskopoziomowe prymitywy procesowe (`core.base.env`,
`core.io.stdio`) dla drobnych skryptów, jak i ustrukturyzowany framework CLI
(`core.cli`) z podpoleceniami, trwałymi flagami, wartościami zapasowymi ze
zmiennych środowiskowych, automatycznie generowaną pomocą oraz kodami wyjścia
zgodnymi z `sysexits.h`.

### Wersja minimalna (bezpośrednie `env.args`) {#minimal-direct-env-args}

:::note{title="env wymaga jawnego mount"}
`core.base.env` deklaruje `args() -> List<Text>`, a wszystkie trzy zapisy
działają poprawnie:

| `mount` | miejsce wywołania |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(niepotrzebne)* | `core.base.env.args()` |

Bez zamontowania `core.base.env` samo `env` rozwiązuje się do funkcji
pomocniczej meta w preludium `fn env(key: Text) -> Maybe<Text>` z
`core.meta.contexts`, dając błąd typu o nieznalezionej metodzie dla
`fn(Text) -> Maybe<Text>` zamiast błędu nieznanego identyfikatora.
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

### Ustrukturyzowane CLI z `core.cli` {#structured-cli-with-core-cli}

Dla narzędzi z podpoleceniami, flagami, wartościami zapasowymi ze zmiennych
środowiskowych, przykładami użycia oraz renderowaniem `--help` / `--version`
użyj `core.cli`:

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

`parse_argv` waliduje flagi, argumenty, wartości zapasowe ze zmiennych
środowiskowych oraz podpolecenia względem `CommandSpec`, zwracając
`ParseOutcome`, na podstawie którego można bezpośrednio kierować wywołania do
dowolnej funkcji. `App.from_spec(spec).try_run(argv)` obsługuje `--help`,
`--version` oraz ustrukturyzowaną diagnostykę parsowania bez kończenia procesu
(natomiast `App.run_or_exit()` kończy proces wynikowym `ExitCode` w
samodzielnych plikach binarnych; przekazywanie zdefiniowanych przez użytkownika
wskaźników do funkcji do `App.register` napotyka obecnie międzymodułowe
sprawdzanie ograniczenia sync-callable, dlatego w kodzie aplikacji należy
kierować wywołania bezpośrednio na podstawie `ParseOutcome`).

### Ręczne parsowanie podpoleceń {#hand-rolled-subcommand-parsing}

Gdy nie chcesz narzutu frameworka, sparsuj `env.args()` bezpośrednio do typu
sumy:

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

Zauważ, że `List<T>.get(index)` zwraca `Maybe<T>` przez wartość, a
`Text.strip_prefix(&prefix)` zwraca `Maybe<Text>` bez ręcznego wycinania
bajtów (gdy masz jawne granice, dostępna jest też metoda
`Text.slice(start, end)`).

### Odczytywanie plików konfiguracyjnych {#reading-config-files}

`core.configuration.toml` dostarcza parser TOML (`parse` oraz `parse_table`),
a `core.encoding.json` zapewnia `parse_strict` dla konfiguracji w JSON:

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

Uwagi:

- Verum używa interpolacji napisów `f"..."` zamiast makra formatującego.
- `Maybe<T>` obsługuje zarówno `.unwrap_or(default)` dla wartości domyślnych
  obliczanych zachłannie, jak i `.unwrap_or_else(|| ...)` dla leniwych, a
  także `match`.
- `StreamError` (`IoError`) udostępnia swój rodzaj przez metodę `.kind()`.
  Konwertuj `IoError` i `TomlError` jawnie za pomocą `.map_err(...)`, gdy
  zwracasz `core.base.result.Error`.

### Kolorowe wyjście błędów i łańcuchy błędów {#coloured-error-output-and-error-chains}

:::caution{title="Style nie renderuje bezpośrednio napisów ANSI"}
`core.term.style.Style` opisuje atrybuty dla bufora komórek terminala
(`core.term.render.buffer.set_style`). Nie udostępnia metody owijającej `Text`
w kody ucieczki ANSI. Zapisywanie koloru bezpośrednio na stderr oznacza
bezpośrednią emisję sekwencji ucieczki.
:::

Przechodź po łańcuchach przyczynowych na dowolnym błędzie implementującym
`ErrorSource` za pomocą `core.base.error.ErrorChain` (albo sformatuj cały
łańcuch jednym wywołaniem poprzez `format_error_chain(e)`):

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

### Kody wyjścia {#exit-codes}

Odwzorowuj warianty błędów domenowych czysto na `core.cli.error.ExitCode`
(wartości zgodne z `sysexits.h` konwertowane do `Int` przez `.code()`):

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

### Paski postępu i wskaźniki aktywności (spinnery) {#progress-bars-spinners}

Paski postępu i spinnery CLI znajdują się w `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Oba mechanizmy
degradują się czysto, gdy stdout nie jest terminalem TTY:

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

`Spinner.start(label)` uruchamia zadanie animacji na bieżącym asynchronicznym
środowisku uruchomieniowym; `spin.stop(message)` anuluje je i zwraca obiekt
future `SpinnerStop`, który czyści wiersz i wypisuje końcowy komunikat po
zakończeniu animacji. (Dla pełnoekranowych interfejsów TUI typ
`core.term.widget.Spinner` jest widżetem `StatefulWidget` renderowanym do
`Buffer`.)

### Zobacz także {#see-also}

- **[cli](/pl/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` i renderowanie pomocy.
- **[configuration](/pl/docs/stdlib/configuration)** — `core.configuration.toml`
  i ładowanie konfiguracji niezależne od formatu.
- **[shell](/pl/docs/stdlib/shell)** — `Progress`, `Spinner` i wykonywanie
  poleceń powłoki.
- **[base → env](/pl/docs/stdlib/base)** — argumenty CLI, zmienne
  środowiskowe, kody wyjścia.
- **[io → process](/pl/docs/stdlib/io)** — uruchamianie zewnętrznych poleceń.
- **[term](/pl/docs/stdlib/term)** — pełne widżety i style TUI.
