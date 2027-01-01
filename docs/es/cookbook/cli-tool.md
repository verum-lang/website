---
title: Cómo construir una herramienta CLI
description: Argumentos, subcomandos con core.cli, archivos de configuración, cadenas de errores, códigos de salida e indicadores de progreso.
locale: "es"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/es/docs/cookbook/cli-tool"
---

# Cómo construir una herramienta CLI {#building-a-cli-tool}

Verum incluye tanto primitivas de proceso de bajo nivel (`core.base.env`,
`core.io.stdio`) para scripts pequeños como un marco CLI estructurado
(`core.cli`) con subcomandos, banderas persistentes, alternativas de entorno,
ayuda autogenerada y códigos de salida alineados con `sysexits.h`.

### Mínimo (`env.args` directo) {#minimal-direct-env-args}

:::note{title="env requiere un mount explícito"}
`core.base.env` declara `args() -> List<Text>`, y las tres
escrituras funcionan:

| `mount` | sitio de llamada |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(ninguno necesario)* | `core.base.env.args()` |

Sin montar `core.base.env`, un `env` desnudo se resuelve al auxiliar meta del
preludio `fn env(key: Text) -> Maybe<Text>` de `core.meta.contexts`, lo que
produce un error de tipos de método no encontrado sobre `fn(Text) -> Maybe<Text>`
en lugar de un error de identificador desconocido.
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

### CLI estructurada con `core.cli` {#structured-cli-with-core-cli}

Para herramientas con subcomandos, banderas, alternativas en variables de entorno,
ejemplos de uso y renderizado de `--help` / `--version`, usa `core.cli`:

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

`parse_argv` valida banderas, argumentos, alternativas de entorno y
subcomandos frente a `CommandSpec`, devolviendo un `ParseOutcome` que puedes
despachar directamente a cualquier función. `App.from_spec(spec).try_run(argv)`
gestiona `--help`, `--version` y diagnósticos estructurados de análisis sin
salir del proceso (y `App.run_or_exit()` sale con el `ExitCode` resultante en
binarios independientes; pasar punteros a funciones definidas por el usuario a
`App.register` tropieza actualmente con la comprobación entre módulos de la
restricción de invocabilidad síncrona, así que despacha directamente sobre
`ParseOutcome` en el código de aplicación).

### Análisis manual de subcomandos {#hand-rolled-subcommand-parsing}

Cuando quieras cero sobrecarga de marco, analiza `env.args()` directamente
en un tipo suma:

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

Ten en cuenta que `List<T>.get(index)` devuelve `Maybe<T>` por valor, y
`Text.strip_prefix(&prefix)` devuelve `Maybe<Text>` sin rebanado manual de
bytes (`Text.slice(start, end)` también está disponible cuando tienes límites
explícitos).

### Lectura de archivos de configuración {#reading-config-files}

`core.configuration.toml` incluye un analizador TOML (`parse` y
`parse_table`), y `core.encoding.json` proporciona `parse_strict` para
configuraciones JSON:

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

Notas:

- Verum usa interpolación de cadenas `f"..."` en lugar de una macro de formato.
- `Maybe<T>` admite tanto `.unwrap_or(default)` para valores por defecto inmediatos
  como `.unwrap_or_else(|| ...)` para valores por defecto diferidos, además de `match`.
- `StreamError` (`IoError`) expone su tipo mediante el método `.kind()`.
  Convierte `IoError` y `TomlError` explícitamente con `.map_err(...)`
  al devolver `core.base.result.Error`.

### Salida de errores en color y cadenas de errores {#coloured-error-output-and-error-chains}

:::caution{title="Style no renderiza cadenas ANSI directamente"}
`core.term.style.Style` describe atributos para el búfer de celdas de la
terminal (`core.term.render.buffer.set_style`). No expone un método para
envolver un `Text` en códigos de escape ANSI. Escribir color directamente a
stderr implica emitir las secuencias de escape directamente.
:::

Recorre cadenas causales sobre cualquier error que implemente `ErrorSource` con
`core.base.error.ErrorChain` (o formatea la cadena completa en una sola llamada
con `format_error_chain(e)`):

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

### Códigos de salida {#exit-codes}

Asigna variantes de error de dominio limpiamente a `core.cli.error.ExitCode`
(valores alineados con `sysexits.h` convertidos a `Int` mediante `.code()`):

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

### Barras de progreso e indicadores giratorios {#progress-bars-spinners}

Las barras de progreso e indicadores giratorios (*spinners*) para CLI viven en
`core.shell.progress` (`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`).
Ambos degradan limpiamente cuando stdout no es un TTY:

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

`Spinner.start(label)` lanza una tarea de animación en el entorno de ejecución
asíncrono actual; `spin.stop(message)` la cancela y devuelve un futuro `SpinnerStop`
que limpia la línea e imprime el mensaje final una vez que la animación concluye.
(Para TUIs a pantalla completa, `core.term.widget.Spinner` es un `StatefulWidget`
renderizado dentro de un `Buffer`.)

### Véase también {#see-also}

- **[cli](/es/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` y renderizado de ayuda.
- **[configuration](/es/docs/stdlib/configuration)** — `core.configuration.toml`
  y carga de configuración independiente del formato.
- **[shell](/es/docs/stdlib/shell)** — `Progress`, `Spinner` y ejecución de
  comandos de shell.
- **[base → env](/es/docs/stdlib/base)** — argumentos CLI, variables de entorno y códigos de salida.
- **[io → process](/es/docs/stdlib/io)** — ejecución de comandos externos.
- **[term](/es/docs/stdlib/term)** — estilos y widgets TUI completos.
