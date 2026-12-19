---
title: Ein CLI-Werkzeug bauen
description: Argumente, Unterbefehle, Konfiguration, Fehlerberichterstattung.
locale: "de"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "d66cdc87da1e135e"
slug: "/de/docs/cookbook/cli-tool"
---

# Ein CLI-Werkzeug bauen {#building-a-cli-tool}

### Minimalbeispiel {#minimal}

:::note{title="`env` braucht sein `mount`, und der Fehler nennt etwas anderes"}

`core.base.env` deklariert `args() -> List<Text>`, und alle drei
Schreibweisen kompilieren heute:

| `mount` | Aufrufstelle |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(keines nötig)* | `core.base.env.args()` |

Lässt man das `mount` weg, schlägt das bloße `env` **nicht** als unbekannter Name fehl.
Es wird zu `fn env(key: Text) -> Maybe<Text>` aus `core/meta/contexts.vr`
aufgelöst, das über das Prelude sichtbar ist; daher lautet der Fehler
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
ein Typfehler zu einem ganz anderen `env`. Eine frühere Version dieser
Notiz deutete das als defekte Namensauflösung für das Modul. Das ist nicht
der Fall; es fehlte lediglich das `mount`.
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

### Mit Unterbefehlen {#with-subcommands}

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

### Konfigurationsdateien lesen {#reading-config-files}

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

Hinweise:

- Verum hat kein `format!`-Makro — String-Interpolation verwendet das
  `f"..."`-Literal.
- `Maybe<T>` (das Gegenstück zu `Option`) wird über `match` zerlegt,
  nicht über Rust-artiges `.unwrap_or_else(closure)`. Verwenden Sie
  `.unwrap_or(default)` für einen eageren Standardwert.

### Farbige Fehlerausgabe {#coloured-error-output}

:::caution{title="`Style` rendert sich nicht selbst"}
`Style` beschreibt einen Attributsatz für den Terminal-RENDERER
(`core.term.render.buffer.set_style` malt ihn in einen Zellenpuffer). Es
hat kein `paint`, kein `to_ansi` und nichts, das ein `Style` plus ein
`Text` in einen Escape-umhüllten String verwandelt — geprüft anhand seiner 25 Methoden.

Farbe direkt in einen Stream zu schreiben bedeutet, die Escape-Sequenz selbst
auszugeben, genau wie es `core/cli/help.vr` tut.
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

### Exit-Codes {#exit-codes}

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

### Fortschrittsbalken & Spinner {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new().frames(&SpinnerFrames.Dots);
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Siehe auch {#see-also}

- **[base → env](/de/docs/stdlib/base)** — CLI-Argumente, Umgebungsvariablen, Pfade.
- **[io → process](/de/docs/stdlib/io)** — externe Befehle ausführen.
- **[term](/de/docs/stdlib/term)** — Farben, Spinner, vollständige TUI.
