---
title: "Costruire uno strumento CLI"
description: "Argomenti, sottocomandi, configurazione, segnalazione degli errori."
locale: "it"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/it/docs/cookbook/cli-tool"
---

# Costruire uno strumento CLI {#building-a-cli-tool}

### Minimale {#minimal}

:::note{title="`env` richiede il suo `mount`, e l'errore nomina qualcos'altro"}

`core.base.env` dichiara `args() -> List<Text>`, e tutte e tre le forme
compilano oggi:

| `mount` | punto di chiamata |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(nessuno necessario)* | `core.base.env.args()` |

Se ometti il mount, il semplice `env` **non** fallisce come nome
sconosciuto. Si risolve in `fn env(key: Text) -> Maybe<Text>` di
`core/meta/contexts.vr`, reso visibile dal prelude, quindi l'errore è
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` — un
errore di tipo relativo a un `env` completamente diverso. Una versione
precedente di questa nota interpretava ciò come un difetto della risoluzione
dei nomi per il modulo. Non lo è; mancava semplicemente il mount.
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

### Con sottocomandi {#with-subcommands}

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

### Leggere file di configurazione {#reading-config-files}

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

Note:

- Verum non ha la macro `format!` — l'interpolazione delle stringhe usa il
  letterale `f"..."`.
- `Maybe<T>` (l'equivalente di `Option`) si decostruisce tramite `match`,
  non con `.unwrap_or_else(closure)` in stile Rust. Usa `.unwrap_or(default)`
  per un valore predefinito eager.

### Output degli errori a colori {#coloured-error-output}

:::caution{title="`Style` non esegue il rendering da solo"}
`Style` descrive un insieme di attributi per il RENDERER del terminale
(`core.term.render.buffer.set_style` lo dipinge in un buffer di celle). Non
ha `paint`, non ha `to_ansi` e non ha nulla che trasformi uno `Style` e un
`Text` in una stringa avvolta da sequenze di escape — verificato sui suoi
25 metodi.

Scrivere colori direttamente su uno stream significa emettere la sequenza di
escape autonomamente, come fa `core/cli/help.vr`.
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

### Codici di uscita {#exit-codes}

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

### Barre di avanzamento e spinner {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Vedi anche {#see-also}

- **[base → env](/it/docs/stdlib/base)** — argomenti CLI, variabili d'ambiente, percorsi.
- **[io → process](/it/docs/stdlib/io)** — eseguire comandi esterni.
- **[term](/it/docs/stdlib/term)** — colori, spinner, TUI completa.
