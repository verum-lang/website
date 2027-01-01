---
title: "Construindo uma ferramenta de CLI"
description: Argumentos, subcomandos com core.cli, arquivos de configuração, cadeias de erro, códigos de saída e spinners.
locale: "pt-br"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "2233fc31fa4f037a"
slug: "/pt-br/docs/cookbook/cli-tool"
---

# Construindo uma ferramenta de CLI {#building-a-cli-tool}

O Verum oferece tanto primitivas de processo de baixo nível (`core.base.env`,
`core.io.stdio`) para scripts pequenos quanto um framework estruturado de CLI
(`core.cli`) com subcomandos, flags persistentes, fallbacks de ambiente, ajuda
gerada automaticamente e códigos de saída alinhados a `sysexits.h`.

### Mínimo (`env.args` direto) {#minimal-direct-env-args}

:::note{title="env exige um mount explícito"}
`core.base.env` declara `args() -> List<Text>`, e todas as três
grafias funcionam:

| `mount` | ponto de chamada |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(nenhum necessário)* | `core.base.env.args()` |

Sem montar `core.base.env`, um `env` isolado resolve para o auxiliar meta
do prelúdio `fn env(key: Text) -> Maybe<Text>` de `core.meta.contexts`,
produzindo um erro de tipo de método não encontrado em
`fn(Text) -> Maybe<Text>` em vez de um erro de identificador desconhecido.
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

### CLI estruturada com `core.cli` {#structured-cli-with-core-cli}

Para ferramentas com subcomandos, flags, fallbacks de variáveis de ambiente,
exemplos de uso e renderização de `--help` / `--version`, use `core.cli`:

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

`parse_argv` valida flags, argumentos, fallbacks de ambiente e subcomandos
em relação a `CommandSpec`, retornando um `ParseOutcome` que você pode
despachar diretamente para qualquer função. `App.from_spec(spec).try_run(argv)`
trata `--help`, `--version` e diagnósticos estruturados de análise sem
encerrar o processo (e `App.run_or_exit()` encerra com o `ExitCode` resultante
em binários autônomos; passar ponteiros de função definidos pelo usuário para
`App.register` atualmente esbarra na verificação entre módulos da restrição
sync-callable, portanto despache diretamente sobre `ParseOutcome` em código
de aplicação).

### Análise manual de subcomandos {#hand-rolled-subcommand-parsing}

Quando você quiser zero sobrecarga de framework, analise `env.args()`
diretamente em um tipo soma:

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

Observe que `List<T>.get(index)` retorna `Maybe<T>` por valor, e
`Text.strip_prefix(&prefix)` retorna `Maybe<Text>` sem fatiamento manual de
bytes (`Text.slice(start, end)` também está disponível quando você tem
limites explícitos).

### Lendo arquivos de configuração {#reading-config-files}

`core.configuration.toml` fornece um analisador TOML (`parse` e
`parse_table`), e `core.encoding.json` fornece `parse_strict` para
configurações JSON:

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

- O Verum usa interpolação de strings `f"..."` em vez de uma macro de formatação.
- `Maybe<T>` suporta tanto `.unwrap_or(default)` para padrões ansiosos
  quanto `.unwrap_or_else(|| ...)` para padrões preguiçosos, além de `match`.
- `StreamError` (`IoError`) expõe seu tipo via o método `.kind()`.
  Converta `IoError` e `TomlError` explicitamente com `.map_err(...)`
  ao retornar `core.base.result.Error`.

### Saída de erro colorida e cadeias de erro {#coloured-error-output-and-error-chains}

:::caution{title="Style não renderiza strings ANSI diretamente"}
`core.term.style.Style` descreve atributos para o buffer de células do
terminal (`core.term.render.buffer.set_style`). Ele não expõe um método
para envolver um `Text` em códigos de escape ANSI. Escrever cores
diretamente em stderr significa emitir as sequências de escape diretamente.
:::

Percorra cadeias causais em qualquer erro que implemente `ErrorSource` com
`core.base.error.ErrorChain` (ou formate a cadeia completa em uma chamada
com `format_error_chain(e)`):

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

### Códigos de saída {#exit-codes}

Mapeie variantes de erro de domínio de forma limpa para
`core.cli.error.ExitCode` (valores alinhados a `sysexits.h` convertidos
para `Int` via `.code()`):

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

### Barras de progresso e spinners {#progress-bars-spinners}

Barras de progresso e spinners de CLI residem em `core.shell.progress`
(`Progress`, `ProgressStyle`, `Spinner`, `SpinnerStop`). Ambos degradam
limpamente quando stdout não é um TTY:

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

`Spinner.start(label)` inicia uma tarefa de animação no runtime assíncrono
atual; `spin.stop(message)` a cancela e retorna um future `SpinnerStop` que
limpa a linha e imprime a mensagem final assim que a animação é encerrada.
(Para TUIs em tela cheia, `core.term.widget.Spinner` é um `StatefulWidget`
renderizado em um `Buffer`.)

### Veja também {#see-also}

- **[cli](/pt-br/docs/stdlib/cli)** — `AppBuilder`, `FlagBuilder`,
  `ArgBuilder`, `ExitCode` e renderização de ajuda.
- **[configuration](/pt-br/docs/stdlib/configuration)** —
  `core.configuration.toml` e carregamento de configuração independente de
  formato.
- **[shell](/pt-br/docs/stdlib/shell)** — `Progress`, `Spinner` e
  execução de comandos de shell.
- **[base → env](/pt-br/docs/stdlib/base)** — argumentos de CLI, variáveis
  de ambiente, códigos de saída.
- **[io → process](/pt-br/docs/stdlib/io)** — executando comandos externos.
- **[term](/pt-br/docs/stdlib/term)** — widgets e estilos de TUI completa.
