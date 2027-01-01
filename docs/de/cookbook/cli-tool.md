---
title: Ein CLI-Werkzeug bauen
description: Argumente, Unterbefehle mit core.cli, Konfigurationsdateien, Fehlerketten, Exit-Codes und Spinner.
locale: "de"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/de/docs/cookbook/cli-tool"
---

# Ein CLI-Werkzeug bauen {#building-a-cli-tool}

Verum liefert sowohl systemnahe Prozessprimitive (`core.base.env`,
`core.io.stdio`) für kleine Skripte als auch ein strukturiertes CLI-Framework
(`core.cli`) mit Unterbefehlen, persistenten Flags, Umgebungs-Fallbacks,
automatisch generierter Hilfe und an `sysexits.h` ausgerichteten Exit-Codes.

### Minimalbeispiel (direktes `env.args`) {#minimal-direct-env-args}

:::note{title="env erfordert ein explizites mount"}
`core.base.env` deklariert `args() -> List<Text>`, und alle drei
Schreibweisen funktionieren:

| `mount` | Aufrufstelle |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(keines nötig)* | `core.base.env.args()` |

Ohne ein `mount core.base.env` wird ein bloßes `env` zum Prelude-Meta-Helfer
`fn env(key: Text) -> Maybe<Text>` aus `core.meta.contexts` aufgelöst, was
statt eines Unbekannter-Bezeichner-Fehlers einen Methode-nicht-gefunden-Typfehler
auf `fn(Text) -> Maybe<Text>` erzeugt.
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

### Strukturiertes CLI mit `core.cli` {#structured-cli-with-core-cli}

Für Werkzeuge mit Unterbefehlen, Flags, Umgebungsvariablen-Fallbacks,
Anwendungsbeispielen und `--help`- / `--version`-Ausgabe verwenden Sie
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

`parse_argv` validiert Flags, Argumente, Umgebungs-Fallbacks und
Unterbefehle gegen `CommandSpec` und liefert ein `ParseOutcome` zurück, das
Sie direkt an eine beliebige Funktion weiterleiten können.
`App.from_spec(spec).try_run(argv)` verarbeitet `--help`, `--version` und
strukturierte Parse-Diagnosen, ohne den Prozess zu beenden (und
`App.run_or_exit()` beendet eigenständige Binärprogramme mit dem
resultierenden `ExitCode`; die Übergabe benutzerdefinierter
Funktionszeiger an `App.register` stößt derzeit auf die modulübergreifende
Sync-Callable-Bound-Prüfung, sodass Sie im Anwendungscode direkt anhand von
`ParseOutcome` verzweigen sollten).

### Manuelles Parsen von Unterbefehlen {#hand-rolled-subcommand-parsing}

Wenn Sie keinerlei Framework-Overhead möchten, parsen Sie `env.args()` direkt
in einen Summentyp:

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

Beachten Sie, dass `List<T>.get(index)` `Maybe<T>` per Wert zurückgibt und
`Text.strip_prefix(&prefix)` `Maybe<Text>` ohne manuelles Byte-Slicing
liefert (`Text.slice(start, end)` steht ebenfalls zur Verfügung, wenn Sie
explizite Grenzen haben).

### Konfigurationsdateien lesen {#reading-config-files}

`core.configuration.toml` liefert einen TOML-Parser (`parse` und `parse_table`),
und `core.encoding.json` stellt `parse_strict` für JSON-Konfigurationen bereit:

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

Hinweise:

- Verum verwendet `f"..."`-String-Interpolation statt eines Format-Makros.
- `Maybe<T>` unterstützt sowohl `.unwrap_or(default)` für eagere Standardwerte
  als auch `.unwrap_or_else(|| ...)` für träge Standardwerte sowie `match`.
- `StreamError` (`IoError`) stellt seine Fehlerart über die Methode `.kind()`
  bereit. Konvertieren Sie `IoError` und `TomlError` explizit mit
  `.map_err(...)`, wenn Sie `core.base.result.Error` zurückgeben.

### Farbige Fehlerausgabe und Fehlerketten {#coloured-error-output-and-error-chains}

:::caution{title="Style rendert ANSI-Strings nicht direkt"}
`core.term.style.Style` beschreibt Attribute für den Terminal-Zellenpuffer
(`core.term.render.buffer.set_style`). Es stellt keine Methode bereit, um ein
`Text` in ANSI-Escape-Codes einzuschließen. Farbe direkt nach stderr zu
schreiben bedeutet, die Escape-Sequenzen unmittelbar auszugeben.
:::

Durchlaufen Sie kausale Ketten auf jedem Fehler, der `ErrorSource`
implementiert, mit `core.base.error.ErrorChain` (oder formatieren Sie die
vollständige Kette in einem Aufruf mit `format_error_chain(e)`):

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

### Exit-Codes {#exit-codes}

Bilden Sie Domänenfehlervarianten sauber auf `core.cli.error.ExitCode` ab
(an `sysexits.h` ausgerichtete Werte, über `.code()` in `Int` umgewandelt):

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

### Fortschrittsbalken & Spinner {#progress-bars-spinners}

CLI-Fortschrittsbalken und -Spinner liegen in `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Beide degradieren
sauber, wenn stdout kein TTY ist:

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

`Spinner.start(label)` startet einen Animations-Task auf der aktuellen
asynchronen Laufzeit; `spin.stop(message)` bricht ihn ab und liefert ein
`SpinnerStop`-Future zurück, das die Zeile löscht und die abschließende
Meldung ausgibt, sobald die Animation beendet ist. (Für Vollbild-TUIs ist
`core.term.widget.Spinner` ein `StatefulWidget`, das in einen `Buffer`
gerendert wird.)

### Siehe auch {#see-also}

- **[cli](/de/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` und Hilferendering.
- **[configuration](/de/docs/stdlib/configuration)** — `core.configuration.toml`
  und formatunabhängiges Laden von Konfigurationen.
- **[shell](/de/docs/stdlib/shell)** — `Progress`, `Spinner` und Ausführung
  von Shell-Befehlen.
- **[base → env](/de/docs/stdlib/base)** — CLI-Argumente, Umgebungsvariablen,
  Exit-Codes.
- **[io → process](/de/docs/stdlib/io)** — externe Befehle ausführen.
- **[term](/de/docs/stdlib/term)** — vollständige TUI-Widgets und -Stile.
