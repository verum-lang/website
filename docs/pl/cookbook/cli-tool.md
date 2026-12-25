---
title: "Tworzenie narzędzia CLI"
description: "Argumenty, podpolecenia, konfiguracja, raportowanie błędów."
locale: "pl"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/pl/docs/cookbook/cli-tool"
---

# Tworzenie narzędzia CLI {#building-a-cli-tool}

### Wersja minimalna {#minimal}

:::note{title="`env` wymaga swojego `mount`, a błąd wskazuje na coś innego"}

`core.base.env` deklaruje `args() -> List<Text>` i wszystkie trzy zapisy kompilują się obecnie bez problemu:

| `mount` | miejsce wywołania |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(niepotrzebne)* | `core.base.env.args()` |

Pomiń `mount`, a samo `env` **nie** zgłosi błędu nieznanej nazwy. Rozwiąże się do `fn env(key: Text) -> Maybe<Text>` z `core/meta/contexts.vr`, które preludium czyni widocznym, więc błędem będzie `no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` — błąd typu dotyczący zupełnie innego `env`. Wcześniejsza wersja tej uwagi interpretowała to jako uszkodzone rozwiązywanie nazw dla modułu. Tak nie jest; brakowało `mount`.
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

### Z podpoleceniami {#with-subcommands}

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

### Czytanie plików konfiguracyjnych {#reading-config-files}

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

Uwagi:

- Verum nie ma makra `format!` — interpolacja napisów używa literału `f"..."`.
- `Maybe<T>` (odpowiednik `Option`) dekonstruuje się przez `match`, a nie rustowe `.unwrap_or_else(closure)`. Dla gorliwej wartości domyślnej użyj `.unwrap_or(default)`.

### Kolorowe wyjście błędów {#coloured-error-output}

:::caution{title="`Style` nie renderuje się samo"}
`Style` opisuje zestaw atrybutów dla RENDERERA terminala (`core.term.render.buffer.set_style` nanosi go do bufora komórek). Nie ma `paint`, nie ma `to_ansi` ani niczego, co zamieniałoby `Style` i `Text` w napis otoczony sekwencjami ucieczki — sprawdzone na wszystkich jego 25 metodach.

Wypisywanie koloru bezpośrednio do strumienia oznacza samodzielne emitowanie sekwencji ucieczki, dokładnie tak jak robi to `core/cli/help.vr`.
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

### Kody wyjścia {#exit-codes}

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

### Paski postępu i wskaźniki kręcące {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Zobacz też {#see-also}

- **[base → env](/pl/docs/stdlib/base)** — argumenty CLI, zmienne środowiskowe, ścieżki.
- **[io → process](/pl/docs/stdlib/io)** — uruchamianie zewnętrznych poleceń.
- **[term](/pl/docs/stdlib/term)** — kolory, spinnery, pełne TUI.
