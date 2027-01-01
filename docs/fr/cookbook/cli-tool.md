---
title: "Construire un outil en ligne de commande"
description: "Arguments, sous-commandes avec core.cli, fichiers de configuration, chaînes d'erreurs, codes de sortie et indicateurs d'activité."
locale: "fr"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/fr/docs/cookbook/cli-tool"
---

# Construire un outil en ligne de commande {#building-a-cli-tool}

Verum fournit à la fois des primitives processus bas niveau (`core.base.env`,
`core.io.stdio`) pour les petits scripts et un framework CLI structuré
(`core.cli`) avec sous-commandes, drapeaux persistants, valeurs de repli
d’environnement, génération automatique de l’aide et codes de sortie alignés
sur `sysexits.h`.

### Minimal (`env.args` direct) {#minimal-direct-env-args}

:::note{title="env nécessite un mount explicite"}
`core.base.env` déclare `args() -> List<Text>`, et les trois écritures
fonctionnent :

| `mount` | site d’appel |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(aucun nécessaire)* | `core.base.env.args()` |

Sans monter `core.base.env`, un `env` nu se résout vers l’assistant méta du
prélude `fn env(key: Text) -> Maybe<Text>` issu de `core.meta.contexts`,
produisant une erreur de type « méthode introuvable » sur
`fn(Text) -> Maybe<Text>` plutôt qu’une erreur d’identifiant inconnu.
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

### CLI structurée avec `core.cli` {#structured-cli-with-core-cli}

Pour les outils comportant des sous-commandes, des drapeaux, des valeurs de
repli par variables d’environnement, des exemples d’usage et le rendu de
`--help` / `--version`, utilisez `core.cli` :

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

`parse_argv` valide les drapeaux, les arguments, les valeurs de repli par
variables d’environnement et les sous-commandes par rapport à `CommandSpec`,
en renvoyant un `ParseOutcome` que vous pouvez répartir directement vers
n’importe quelle fonction. `App.from_spec(spec).try_run(argv)` gère
`--help`, `--version` et les diagnostics d’analyse structurés sans terminer
le processus (et `App.run_or_exit()` quitte avec l’`ExitCode` résultant dans
les binaires autonomes ; le passage de pointeurs de fonction définis par
l’utilisateur à `App.register` se heurte actuellement à la vérification
inter-modules de la borne d’appelable synchrone, aussi répartissez
directement sur `ParseOutcome` dans le code applicatif).

### Analyse manuelle des sous-commandes {#hand-rolled-subcommand-parsing}

Lorsque vous souhaitez zéro surcoût de framework, analysez directement
`env.args()` vers un type somme :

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

Notez que `List<T>.get(index)` renvoie `Maybe<T>` par valeur, et que
`Text.strip_prefix(&prefix)` renvoie `Maybe<Text>` sans découpage manuel
d’octets (`Text.slice(start, end)` est également disponible lorsque vous
disposez de bornes explicites).

### Lire des fichiers de configuration {#reading-config-files}

`core.configuration.toml` fournit un analyseur TOML (`parse` et
`parse_table`), et `core.encoding.json` fournit `parse_strict` pour les
configurations JSON :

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

Notes :

- Verum utilise l’interpolation de chaînes `f"..."` plutôt qu’une macro de
  formatage.
- `Maybe<T>` prend en charge à la fois `.unwrap_or(default)` pour les valeurs
  par défaut immédiates et `.unwrap_or_else(|| ...)` pour les valeurs par
  défaut paresseuses, ainsi que `match`.
- `StreamError` (`IoError`) expose son genre via la méthode `.kind()`.
  Convertissez explicitement `IoError` et `TomlError` avec `.map_err(...)`
  lorsque vous renvoyez `core.base.result.Error`.

### Sortie d’erreur en couleur et chaînes d’erreurs {#coloured-error-output-and-error-chains}

:::caution{title="Style ne restitue pas directement des chaînes ANSI"}
`core.term.style.Style` décrit des attributs pour le tampon de cellules du
terminal (`core.term.render.buffer.set_style`). Il n’expose pas de méthode pour
envelopper un `Text` dans des codes d’échappement ANSI. Écrire de la couleur
directement sur stderr suppose d’émettre les séquences d’échappement vous-même.
:::

Parcourez les chaînes causales de toute erreur implémentant `ErrorSource` avec
`core.base.error.ErrorChain` (ou mettez en forme la chaîne complète en un seul
appel avec `format_error_chain(e)`) :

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

### Codes de sortie {#exit-codes}

Associez proprement les variantes d’erreur métier à `core.cli.error.ExitCode`
(valeurs alignées sur `sysexits.h`, converties en `Int` via `.code()`) :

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

### Barres de progression et indicateurs d’activité {#progress-bars-spinners}

Les barres de progression et indicateurs d’activité CLI résident dans
`core.shell.progress` (`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`).
Les deux se dégradent proprement lorsque stdout n’est pas un TTY :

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

`Spinner.start(label)` engendre une tâche d’animation sur le runtime
asynchrone courant ; `spin.stop(message)` l’annule et renvoie un futur
`SpinnerStop` qui efface la ligne et affiche le message final une fois
l’animation terminée. (Pour les interfaces TUI plein écran,
`core.term.widget.Spinner` est un `StatefulWidget` rendu dans un `Buffer`.)

### Voir aussi {#see-also}

- **[cli](/fr/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`, `ArgBuilder`,
  `ExitCode` et rendu de l’aide.
- **[configuration](/fr/docs/stdlib/configuration)** — `core.configuration.toml`
  et chargement de configuration indépendant du format.
- **[shell](/fr/docs/stdlib/shell)** — `Progress`, `Spinner` et exécution de
  commandes shell.
- **[base → env](/fr/docs/stdlib/base)** — arguments CLI, variables
  d’environnement, codes de sortie.
- **[io → process](/fr/docs/stdlib/io)** — exécution de commandes externes.
- **[term](/fr/docs/stdlib/term)** — widgets et styles TUI complets.
