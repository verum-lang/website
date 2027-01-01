---
title: Building a CLI tool
description: Arguments, subcommands with core.cli, config files, error chains, exit codes, and spinners.
---

# Building a CLI tool

Verum ships both low-level process primitives (`core.base.env`,
`core.io.stdio`) for tiny scripts and a structured CLI framework
(`core.cli`) with subcommands, persistent flags, environment fallbacks,
auto-generated help, and `sysexits.h`-aligned exit codes.

### Minimal (direct `env.args`)

:::note{title="env requires an explicit mount"}
`core.base.env` declares `args() -> List<Text>`, and all three
spellings work:

| `mount` | call site |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(none needed)* | `core.base.env.args()` |

Without mounting `core.base.env`, a bare `env` resolves to the prelude
meta helper `fn env(key: Text) -> Maybe<Text>` from `core.meta.contexts`,
producing a method-not-found type error on `fn(Text) -> Maybe<Text>`
rather than an unknown-identifier error.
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

### Structured CLI with `core.cli`

For tools with subcommands, flags, environment variable fallbacks,
usage examples, and `--help` / `--version` rendering, use `core.cli`:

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

`parse_argv` validates flags, arguments, environment fallbacks, and
subcommands against `CommandSpec`, returning a `ParseOutcome` you can
dispatch directly to any function. `App.from_spec(spec).try_run(argv)`
handles `--help`, `--version`, and structured parse diagnostics without
exiting the process (and `App.run_or_exit()` exits with the resulting
`ExitCode` in standalone binaries; passing user-defined function pointers
to `App.register` currently hits the cross-module sync-callable bound
check, so dispatch directly on `ParseOutcome` in application code).

### Hand-rolled subcommand parsing

When you want zero framework overhead, parse `env.args()` directly
into a sum type:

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

Note that `List<T>.get(index)` returns `Maybe<T>` by value, and
`Text.strip_prefix(&prefix)` returns `Maybe<Text>` without manual
byte slicing (`Text.slice(start, end)` is also available when you have
explicit bounds).

### Reading config files

`core.configuration.toml` ships a TOML parser (`parse` and
`parse_table`), and `core.encoding.json` provides `parse_strict` for
JSON configs:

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

Notes:

- Verum uses `f"..."` string interpolation rather than a format macro.
- `Maybe<T>` supports both `.unwrap_or(default)` for eager defaults
  and `.unwrap_or_else(|| ...)` for lazy defaults, as well as `match`.
- `StreamError` (`IoError`) exposes its kind via the `.kind()` method.
  Convert `IoError` and `TomlError` explicitly with `.map_err(...)`
  when returning `core.base.result.Error`.

### Coloured error output and error chains

:::caution{title="Style does not render ANSI strings directly"}
`core.term.style.Style` describes attributes for the terminal cell
buffer (`core.term.render.buffer.set_style`). It does not expose a
method to wrap a `Text` in ANSI escape codes. Writing colour straight
to stderr means emitting the escape sequences directly.
:::

Traverse causal chains on any error implementing `ErrorSource` with
`core.base.error.ErrorChain` (or format the full chain in one call
with `format_error_chain(e)`):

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

### Exit codes

Map domain error variants cleanly to `core.cli.error.ExitCode`
(`sysexits.h`-aligned values converted to `Int` via `.code()`):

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

### Progress bars & spinners

CLI progress bars and spinners live in `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Both degrade
cleanly when stdout is not a TTY:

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

`Spinner.start(label)` spawns an animation task on the current async
runtime; `spin.stop(message)` cancels it and returns a `SpinnerStop`
future that clears the line and prints the final message once the
animation retires. (For full-screen TUIs, `core.term.widget.Spinner` is
a `StatefulWidget` rendered into a `Buffer`.)

### See also

- **[cli](/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode`, and help rendering.
- **[configuration](/docs/stdlib/configuration)** — `core.configuration.toml`
  and format-independent config loading.
- **[shell](/docs/stdlib/shell)** — `Progress`, `Spinner`, and shell
  command execution.
- **[base → env](/docs/stdlib/base)** — CLI args, env vars, exit codes.
- **[io → process](/docs/stdlib/io)** — running external commands.
- **[term](/docs/stdlib/term)** — full TUI widgets and styles.
