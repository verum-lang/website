---
title: Cómo construir una herramienta CLI
description: Argumentos, subcomandos, configuración e informe de errores.
locale: "es"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "d66cdc87da1e135e"
slug: "/es/docs/cookbook/cli-tool"
---

# Cómo construir una herramienta CLI {#building-a-cli-tool}

### Mínimo {#minimal}

:::note{title="`env` necesita su `mount`, y el fallo nombra otra cosa"}

`core.base.env` declara `args() -> List<Text>`, y las tres
escrituras compilan hoy:

| `mount` | sitio de llamada |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(ninguno necesario)* | `core.base.env.args()` |

Si omites el `mount`, el `env` desnudo **no** falla como un nombre desconocido.
Se resuelve al `fn env(key: Text) -> Maybe<Text>` de `core/meta/contexts.vr`,
que el preludio hace visible, por lo que el error es
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
un error de tipos sobre un `env` completamente distinto. Una versión anterior de
esta nota interpretaba eso como una resolución de nombres rota para el módulo. No lo
está; faltaba el `mount`.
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

### Con subcomandos {#with-subcommands}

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

### Lectura de archivos de configuración {#reading-config-files}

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

Notas:

- Verum no tiene macro `format!`: la interpolación de cadenas usa el
  literal `f"..."`.
- `Maybe<T>` (el equivalente de `Option`) se deconstruye mediante `match`,
  no con `.unwrap_or_else(closure)` al estilo Rust. Usa `.unwrap_or(default)`
  para un valor predeterminado inmediato.

### Salida de errores en color {#coloured-error-output}

:::caution{title="`Style` no se renderiza a sí mismo"}
`Style` describe un conjunto de atributos para el RENDERIZADOR de terminal
(`core.term.render.buffer.set_style` lo pinta en un búfer de celdas). No
tiene `paint`, ni `to_ansi`, ni nada que convierta un `Style` más un
`Text` en una cadena envuelta en escapes — comprobado frente a sus 25 métodos.

Escribir color directamente a un flujo significa emitir el escape tú mismo,
que es lo que hace `core/cli/help.vr`.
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

### Códigos de salida {#exit-codes}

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

### Barras de progreso e indicadores giratorios {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new().frames(&SpinnerFrames.Dots);
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Véase también {#see-also}

- **[base → env](/es/docs/stdlib/base)** — argumentos CLI, variables de entorno y rutas.
- **[io → process](/es/docs/stdlib/io)** — ejecución de comandos externos.
- **[term](/es/docs/stdlib/term)** — colores, indicadores giratorios y TUI completa.
