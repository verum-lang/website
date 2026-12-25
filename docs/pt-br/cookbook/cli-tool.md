---
title: "Construindo uma ferramenta de CLI"
description: "Argumentos, subcomandos, configuração, relato de erros."
locale: "pt-br"
canonicalId: "cookbook/cli-tool"
canonicalSha256: "e3b98b77082b299c"
slug: "/pt-br/docs/cookbook/cli-tool"
---

# Construindo uma ferramenta de CLI {#building-a-cli-tool}

### Mínimo {#minimal}

:::note{title="`env` precisa de seu `mount`, e a falha nomeia outra coisa"}

`core.base.env` declara `args() -> List<Text>`, e todas as três
grafias compilam hoje:

| `mount` | ponto de chamada |
|---|---|
| `mount core.base.env;` | `env.args()` |
| `mount core.base.env.{args};` | `args()` |
| *(nenhum necessário)* | `core.base.env.args()` |

Omita o `mount` e o `env` isolado **não** falha como um nome desconhecido.
Ele resolve para `fn env(key: Text) -> Maybe<Text>` de `core/meta/contexts.vr`,
que o prelúdio torna visível, de modo que o erro é
`no method named 'args' found for type 'fn(Text) -> Maybe<Text>'` —
um erro de tipo sobre um `env` completamente diferente. Uma versão anterior
desta nota interpretou isso como a resolução de nomes estando quebrada para
o módulo. Não está; o `mount` estava faltando.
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

### Com subcomandos {#with-subcommands}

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

### Lendo arquivos de configuração {#reading-config-files}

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

- Verum não possui macro `format!` — a interpolação de strings usa o
  literal `f"..."`.
- `Maybe<T>` (o equivalente a `Option`) desconstrói via `match`,
  e não com `.unwrap_or_else(closure)` ao estilo Rust. Use `.unwrap_or(default)`
  para um valor padrão ansioso.

### Saída de erro colorida {#coloured-error-output}

:::caution{title="`Style` não se renderiza sozinho"}
`Style` descreve um conjunto de atributos para o RENDERIZADOR de terminal
(`core.term.render.buffer.set_style` o pinta em um buffer de células). Ele
não possui `paint`, nem `to_ansi`, e nada que transforme um `Style` mais um
`Text` em uma string envolvida por sequências de escape — verificado em seus 25 métodos.

Escrever cores diretamente em um fluxo significa emitir o escape você mesmo,
que é o que `core/cli/help.vr` faz.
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

### Códigos de saída {#exit-codes}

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

### Barras de progresso e spinners {#progress-bars-spinners}

```verum
mount term.widget.{Spinner, SpinnerFrames};

async fn slow_task() {
    let mut spin = Spinner.new(SpinnerFrames.dots());
    spin.start(&"loading");
    let result = heavy_compute().await;
    spin.stop(&f"done in {result.elapsed:?}");
}
```

### Veja também {#see-also}

- **[base → env](/pt-br/docs/stdlib/base)** — argumentos de CLI, variáveis de ambiente, caminhos.
- **[io → process](/pt-br/docs/stdlib/io)** — executando comandos externos.
- **[term](/pt-br/docs/stdlib/term)** — cores, *spinners*, TUI completa.
