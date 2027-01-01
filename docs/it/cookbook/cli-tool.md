---
title: "Costruire uno strumento CLI"
description: "Argomenti, sottocomandi con core.cli, file di configurazione, catene di errori, codici di uscita e spinner."
locale: "it"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/it/docs/cookbook/cli-tool"
---

# Costruire uno strumento CLI {#building-a-cli-tool}

Verum fornisce sia primitive di processo a basso livello (`core.base.env`,
`core.io.stdio`) per piccoli script, sia un framework CLI strutturato
(`core.cli`) con sottocomandi, flag persistenti, fallback da variabili
d'ambiente, guida generata automaticamente e codici di uscita allineati a
`sysexits.h`.

### Minimale (`env.args` diretto) {#minimal-direct-env-args}

:::note{title="env richiede un mount esplicito"}
`core.base.env` dichiara `args() -> List<Text>`, e tutte e tre le forme
funzionano:

| `mount` | punto di chiamata |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(nessuno necessario)* | `core.base.env.args()` |

Senza montare `core.base.env`, un semplice `env` si risolve nel meta
helper del preludio `fn env(key: Text) -> Maybe<Text>` proveniente da
`core.meta.contexts`, producendo un errore di tipo «metodo non trovato» su
`fn(Text) -> Maybe<Text>` anziché un errore di identificatore
sconosciuto.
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

### CLI strutturata con `core.cli` {#structured-cli-with-core-cli}

Per strumenti con sottocomandi, flag, fallback da variabili d'ambiente,
esempi d'uso e rendering di `--help` / `--version`, usa `core.cli`:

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

`parse_argv` valida flag, argomenti, fallback da variabili d'ambiente e
sottocomandi rispetto a `CommandSpec`, restituendo un `ParseOutcome` su cui
puoi effettuare il dispatch direttamente verso qualsiasi funzione.
`App.from_spec(spec).try_run(argv)` gestisce `--help`, `--version` e la
diagnostica di parsing strutturata senza terminare il processo (e
`App.run_or_exit()` esce con l'`ExitCode` risultante nei binari autonomi;
passare puntatori a funzione definiti dall'utente ad `App.register` incontra
attualmente il controllo cross-module del vincolo sync-callable, quindi
effettua il dispatch direttamente su `ParseOutcome` nel codice applicativo).

### Parsing manuale dei sottocomandi {#hand-rolled-subcommand-parsing}

Quando vuoi zero overhead di framework, analizza direttamente
`env.args()` in un tipo somma:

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

Nota che `List<T>.get(index)` restituisce `Maybe<T>` per valore, e
`Text.strip_prefix(&prefix)` restituisce `Maybe<Text>` senza slicing
manuale dei byte (`Text.slice(start, end)` è comunque disponibile quando
si hanno limiti espliciti).

### Leggere file di configurazione {#reading-config-files}

`core.configuration.toml` fornisce un parser TOML (`parse` e
`parse_table`), e `core.encoding.json` fornisce `parse_strict` per
configurazioni JSON:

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

Note:

- Verum usa l'interpolazione di stringhe `f"..."` anziché una macro di
  formattazione.
- `Maybe<T>` supporta sia `.unwrap_or(default)` per valori predefiniti
  eager sia `.unwrap_or_else(|| ...)` per valori predefiniti lazy, oltre a
  `match`.
- `StreamError` (`IoError`) espone il proprio tipo tramite il metodo
  `.kind()`. Converti esplicitamente `IoError` e `TomlError` con
  `.map_err(...)` quando restituisci `core.base.result.Error`.

### Output degli errori a colori e catene di errori {#coloured-error-output-and-error-chains}

:::caution{title="Style non esegue il rendering diretto di stringhe ANSI"}
`core.term.style.Style` descrive gli attributi per il buffer di celle
del terminale (`core.term.render.buffer.set_style`). Non espone un
metodo per avvolgere un `Text` in codici di escape ANSI. Scrivere colori
direttamente su stderr significa emettere le sequenze di escape
autonomamente.
:::

Attraversa le catene causali su qualsiasi errore che implementi
`ErrorSource` con `core.base.error.ErrorChain` (oppure formatta
l'intera catena in una sola chiamata con `format_error_chain(e)`):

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

### Codici di uscita {#exit-codes}

Mappa in modo pulito le varianti di errore di dominio su
`core.cli.error.ExitCode` (valori allineati a `sysexits.h` convertiti
in `Int` tramite `.code()`):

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

### Barre di avanzamento e spinner {#progress-bars-spinners}

Le barre di avanzamento e gli spinner CLI risiedono in
`core.shell.progress` (`Progress`, `ProgressStyle`, `Spinner`,
`SpinnerStop`). Entrambi degradano in modo pulito quando stdout non è un
TTY:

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

`Spinner.start(label)` avvia un task di animazione sul runtime asincrono
corrente; `spin.stop(message)` lo cancella e restituisce un future
`SpinnerStop` che ripulisce la riga e stampa il messaggio finale una
volta terminata l'animazione. (Per TUI a schermo intero,
`core.term.widget.Spinner` è uno `StatefulWidget` renderizzato in un
`Buffer`.)

### Vedi anche {#see-also}

- **[cli](/it/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` e rendering della guida.
- **[configuration](/it/docs/stdlib/configuration)** — `core.configuration.toml`
  e caricamento della configurazione indipendente dal formato.
- **[shell](/it/docs/stdlib/shell)** — `Progress`, `Spinner` ed esecuzione
  di comandi shell.
- **[base → env](/it/docs/stdlib/base)** — argomenti CLI, variabili d'ambiente,
  codici di uscita.
- **[io → process](/it/docs/stdlib/io)** — esecuzione di comandi esterni.
- **[term](/it/docs/stdlib/term)** — widget TUI completi e stili.
