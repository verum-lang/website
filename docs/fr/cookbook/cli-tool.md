---
title: "Construire un outil en ligne de commande"
description: "Arguments, sous-commandes, configuration, signalement d'erreurs."
locale: "fr"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "d66cdc87da1e135e"
slug: "/fr/docs/cookbook/cli-tool"
---

# Construire un outil en ligne de commande {#building-a-cli-tool}

### Minimal {#minimal}

:::note{title="`env` nécessite son `mount`, et l'erreur désigne autre chose"}

`core.base.env` déclare `args() -> List<Text>`, et les trois
écritures compilent aujourd'hui :

| `mount` | site d'appel |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(aucun nécessaire)* | `core.base.env.args()` |

Omettez le `mount` et le `env` nu n'échoue **pas** comme nom inconnu.
Il se résout vers `fn env(key: Text) -> Maybe<Text>` de `core/meta/contexts.vr`,
que le prélude rend visible, de sorte que l'erreur est
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
une erreur de type concernant un tout autre `env`. Une version antérieure de
cette note interprétait cela comme une résolution de noms cassée pour le module. Il n'en est
rien ; c'est le `mount` qui manquait.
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

### Avec des sous-commandes {#with-subcommands}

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

### Lire des fichiers de configuration {#reading-config-files}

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

Notes :

- Verum n'a pas de macro `format!` — l'interpolation de chaînes utilise le
  littéral `f"..."`.
- `Maybe<T>` (l'équivalent d'`Option`) se déconstruit via `match`,
  et non avec `.unwrap_or_else(closure)` à la Rust. Utilisez `.unwrap_or(default)`
  pour une valeur par défaut immédiate.

### Sortie d'erreur en couleur {#coloured-error-output}

:::caution{title="`Style` ne se restitue pas lui-même"}
`Style` décrit un ensemble d'attributs pour le MOTEUR DE RENDU terminal
(`core.term.render.buffer.set_style` le peint dans un tampon de cellules). Il
n'a ni `paint`, ni `to_ansi`, ni rien qui transforme un `Style` et un
`Text` en une chaîne entourée de séquences d'échappement — vérifié sur ses 25 méthodes.

Écrire de la couleur directement vers un flux suppose d'émettre vous-même la séquence d'échappement,
ce que fait `core/cli/help.vr`.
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

### Codes de sortie {#exit-codes}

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

### Barres de progression et indicateurs d'activité {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new().frames(&SpinnerFrames.Dots);
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Voir aussi {#see-also}

- **[base → env](/fr/docs/stdlib/base)** — arguments CLI, variables d'environnement, chemins.
- **[io → process](/fr/docs/stdlib/io)** — exécution de commandes externes.
- **[term](/fr/docs/stdlib/term)** — couleurs, indicateurs d'activité, TUI complet.
