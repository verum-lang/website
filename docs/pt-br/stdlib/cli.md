---
sidebar_position: 30
title: "core.cli — framework declarativo de CLI"
description: "Construa ferramentas de linha de comando à maneira Verum: protocolos de argumentos tipados (FromArg / ValueEnum), construtor fluente AppBuilder.new, analisador baseado em combinadores, diagnósticos do tipo você-quis-dizer, códigos de saída alinhados ao sysexits e sintaxe declarativa @command."
status: regression-only
slug: "/pt-br/docs/stdlib/cli"
locale: "pt-br"
canonicalId: "stdlib/cli"
canonicalSha256: "73af86bb4a117376"
---

# `core.cli` — framework declarativo de CLI {#core-cli-declarative-cli-framework}

`core.cli` é o kit de ferramentas de primeira classe do Verum para construir ferramentas
de linha de comando. Ele trata a CLI como uma superfície tipada — cada flag, argumento
e subcomando é uma especificação declarativa que o runtime resolve em um
valor analisado com diagnósticos estruturados — e deixa a análise ad-hoc ao estilo
Rust com `args.next()` no canto de testes de compilador ao qual ela
pertence.

> **Ponto de entrada em uma linha.** `mount core.cli.*;` importa tudo
> de que um script precisa: tipos, construtor, runtime, modelo de erro, renderizador
> de ajuda. Sem segundo cog, sem dança de macros procedurais.

## 1. O modelo mental {#1-the-mental-model}

Um programa CLI é uma árvore de comandos. Cada comando carrega:

- **Flags** — opções longas (`--verbose`) e/ou curtas (`-v`)
  que podem aceitar valores (`--output FILE`).
- **Argumentos posicionais** — obrigatórios ou opcionais, com uma
  **aridade** opcional (único, repetido, todos os restantes).
- **Subcomandos** — comandos filhos nos quais o analisador entra recursivamente.
- **Um manipulador (handler)** — uma função Verum que recebe o registro
  de argumentos analisados e um contexto, e retorna um `ExitCode`.

Todo o restante (texto de ajuda, autocompletar, páginas man, descrição
em JSON-schema, modo dry-run) é derivado dessa especificação pelo
runtime.

### Ler argumentos em `main` {#read-arguments-in-main}

No interpretador e em executáveis nativos do macOS, `fn main()` pode ler
`core.base.env.args()`. Seu primeiro elemento é o nome do programa.

Em ambos, `fn main(args: List<Text>) -> Int` recebe uma lista própria de
argumentos do usuário em ordem. O primeiro argumento do usuário é `args[0]`. Não passar
argumentos gera uma lista vazia. Uma string vazia ainda conta como um
argumento. O inteiro retornado define o código de saída.

Um executável nativo do macOS rejeita UTF-8 inválido antes de chamar esse ponto de
entrada. Compilações nativas para Windows rejeitam essa assinatura porque o código
de inicialização não consegue fornecer a lista de argumentos. Use `fn main()` para esse alvo.

### Verificar uma árvore de comandos {#verify-a-command-tree}

`core.cli.verify.verify(&command)` verifica a raiz e cada subcomando em
ordem de declaração. `VerificationReport.is_clean()` informa se encontrou algum
erro. `to_text()` inclui o caminho completo do comando, como
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` visita a mesma
árvore. `Property.RequiredReachable` verifica se cada flag obrigatória pode
participar de uma invocação válida.

O diagnóstico para uma flag longa duplicada inclui o caminho do comando e o
nome da flag repetida. No macOS, a execução nativa de um cliente de verificação
aninhado pode parar antes de retornar um relatório.

### Consultar uma restrição booleana {#query-a-boolean-constraint}

Uma `BoolFormula` possui seus operandos. Use `iff` para equivalência e
`imply_` para implicação. O avaliador toma emprestada uma fórmula, de modo que você pode
fazer várias perguntas sobre a mesma árvore. Sob uma atribuição parcial,
`evaluate` retorna `EvalResult.Unknown` quando qualquer lado de uma
equivalência permanece indeterminado.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` retorna uma atribuição satisfatória quando existe uma.
`is_valid(&formula)` procura um contraexemplo e retorna verdadeiro
quando toda atribuição satisfaz a restrição.

## 2. API declarativa — derivação `@command` {#2-declarative-api-command-derive-phase-1}

:::caution{title="Sintaxe declarativa"}
O compilador não gera um analisador de comandos a partir de `@command`.
O exemplo abaixo ilustra a sintaxe. Um manipulador que recebe um registro
`Args` personalizado não pode servir como ponto de entrada do programa.

A declaração em `core/cli/derive_example.vr` usa `=` para argumentos de
atributo e um manipulador nomeado que recebe `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Quem cumprimentar.
    @arg(positional, required) name: Text,

    /// Repetir a saudação N vezes.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Suprimir a quebra de linha final.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

O atributo `@command` ilustra o design da superfície declarativa, que
espelha uma cadeia `AppBuilder` produzindo um `CommandSpec` e `App` para
`core.cli.runtime`.

## 3. API de construtor — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Quando você precisa de controle total — geração programática de especificação, registro
dinâmico de subcomandos, lógica personalizada de autocompletar — construa a árvore de comandos
diretamente com `AppBuilder`:

O construtor é `AppBuilder`, e ele recebe o nome E a descrição de uma linha
juntos — não há uma etapa `.about(…)`. A natureza de valor ou chave (switch)
de uma flag é escolhida por seu CONSTRUTOR (`FlagSpec.value` vs
`FlagSpec.switch`), não por um construtor `.takes_value()`, e todo construtor de
especificação recebe seu texto de ajuda como segundo argumento.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` retorna um **`CommandSpec`** — a descrição do
comando — e `App.from_spec` transforma isso no `App` executável.
`App` não é genérico: ele é `{ spec, registry, style }`, e os manipuladores
são anexados com `.register(name, handler)`.

Os construtores por argumento são `ArgBuilder` e `FlagBuilder`; cada um termina
em `.build()` e produz a especificação correspondente. Use os construtores `ArgSpec` /
`FlagSpec` diretamente quando não precisar de etapas extras:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Um `App` pode ser invocado de várias formas:

```verum
// Padrão: analisa argv de `env`, despacha e encerra o processo.
// `run_or_exit` retorna `!` — ele não retorna. Internamente,
// lê `env.args()`, chama `try_run` e passa `code.code()` para
// `env.exit`.
app.run_or_exit();

// Modo de teste: analisa um vetor argv fabricado e obtém o código de saída
// de volta em vez de encerrar. Usado em `@test` e ambientes de teste dourado.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Exportação de JSON-schema: uma especificação é serializada em um esquema estável para
// editores / shells / mecanismos de autocompletar. É uma função livre sobre
// a ESPECIFICAÇÃO, não um método no app —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Uma flag longa que aceita valor aceita tanto `--mode value` quanto `--mode=value`.
Apenas o primeiro sinal de igual separa o nome do valor. Por exemplo,
`--mode=λ=x` fornece `λ=x`, e `--mode=` fornece um valor vazio.
O analisador de comandos e o combinador de flags usam a mesma regra.

Um combinador de analisador lê uma fatia compartilhada de tokens argv. Chame
`parser.parse(tokens, at)` com posição 0 para a lista passada para
`main(args: List<Text>)` ou posição 1 para pular o nome do programa em
`env.args()`. O resultado é um
`core.cli.parser.ParseStep<A>` com três variantes.

| Resultado | Significado |
| --- | --- |
| `Matched { value, next }` | O analisador produziu um valor. Continue em `next`, que pode ser igual ao comprimento da fatia. Um valor pode tomar emprestado da entrada. |
| `Mismatch(error)` | O analisador recusou a entrada na posição inicial. Outro analisador pode tentar essa posição. |
| `Failed(error)` | O analisador relata um erro comprometido, como uma flag longa correspondente sem seu valor. |

Por exemplo, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
coleta valores consecutivos de `--mode` e para no primeiro token
diferente. Cada repetição bem-sucedida deve avançar dentro da fatia. Uma
posição inválida ou uma correspondência que não faz progresso produz `Failed`.

Use `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
para ler no máximo uma ocorrência. Quando a flag está ausente, o resultado
contém `Maybe.None` e a posição original. Uma flag presente com um
valor ausente relata seu erro através de ambos os combinadores.

## 4. O modelo de erro {#4-the-error-model}

`App.try_run` retorna um `ParseError` quando a análise de argumentos falha. Use
`message()` para tomar emprestado seu resumo e `diagnostics()` para tomar emprestada a fatia
ordenada de dicas. Cada dica pode ser renderizada com `to_text()`. O tipo de erro
determina o status de saída por meio de `exit_code()`. Por exemplo, uma flag
desconhecida mapeia para `ExitCode.Usage`, cujo código numérico é 2.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Módulos em camadas {#5-layered-modules}

Quando você quiser importar apenas o necessário, o framework expõe
cada componente como um submódulo de `core.cli`:

| Módulo | Finalidade |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | Protocolos `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | analisador de argv baseado em combinadores (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | renderizador de ajuda adaptativo (usa `core.term.style`) |
| `core.cli.builder`      | cadeia fluente `AppBuilder.new(…)` |
| `core.cli.runtime`      | runtime `App` + despachante `HandlerContext` |
| `core.cli.derive`       | suporte a metadados de derivação `@command` |
| `core.cli.completion`   | geração de scripts de autocompletar de shell (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | renderizador no formato `man(1)` |
| `core.cli.config`       | resolução de arquivos de configuração no estilo XDG |
| `core.cli.frontmatter`  | analisador de bloco de metadados do subconjunto TOML `//! ---` para CLIs de biblioteca |
| `core.cli.permissions`  | verificações de comando de granularidade grossa `Permission` / `PermissionPolicy` |
| `core.cli.repl`         | hospedeiro interativo de REPL |
| `core.cli.plugin`       | modelo explícito `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema`  | exportação de JSON-schema de qualquer `CommandSpec` |
| `core.cli.refinement`   | validadores de argumentos com tipos de refinamento (`Int { self > 0 }`, etc.) |
| `core.cli.testing`      | analisador em modo `@test`, fuzzing e auxiliares de snapshot |

## 6. Disciplina de códigos de saída {#6-exit-code-discipline}

CLIs em Verum seguem a família `sysexits.h` do BSD. `ExitCode` carrega
o elenco canônico:

| Variante | Código | Quando |
|---|---:|---|
| `Ok` | 0 | sucesso |
| `GenericError` | 1 | erro genérico |
| `Usage` | 2 | argv inválido / erro de análise |
| `DataErr` | 65 | dados de entrada inválidos |
| `NoInput` | 66 | arquivo de entrada ilegível |
| `NoUser` | 67 | destinatário desconhecido |
| `NoHost` | 68 | host desconhecido |
| `Unavailable` | 69 | serviço indisponível |
| `Software` | 70 | erro interno de software |
| `OsErr` | 71 | erro no nível do SO |
| `CantCreate` | 73 | não foi possível criar a saída |
| `IoErr` | 74 | falha genérica de E/S |
| `TempFail` | 75 | falha temporária (tente novamente) |
| `NoPerm` | 77 | permissão negada |
| `ConfigErr` | 78 | erro de configuração |
| `SigInt` | 130 | interrompido (Ctrl-C) |
| `SigTerm` | 143 | terminado |
| `Custom(Int)` | *n* | qualquer código que o elenco acima não nomeie |

`ExitCode` converte em apenas uma direção: `code(&self) -> Int` fornece
o número POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Não há
`from_raw`; para sair com um número que o enum não nomeie, chame
`env.exit(n)` diretamente.

## 7. Integração de permissões {#7-permissions-integration}

`core.cli.permissions` define capacidades `Permission` de granularidade grossa
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), um
contêiner `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`) e `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` retorna `Result.Err(ParseError)` nomeando a primeira permissão
ausente; aplicações que mapeiam negações diretamente para um código de saída de processo usam
`ExitCode.NoPerm` (`77`). Para isolamento de scripts via CLI com `--allow=<scope>[=<targets>]` e
`--deny-all`, consulte
[Permissões do modo de script](../getting-started/script-mode.md).

## 8. Testes {#8-testing}

`core.cli.testing` fornece análise de argv em processo, fuzzing e auxiliares
de snapshot (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`,
`SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Use `snapshot_help(&spec, &expected)` ou `snapshot_text(&actual, &expected, &label)`
para comparar a saída renderizada de ajuda, autocompletar ou página man com uma string esperada.

## 9. Descoberta de plugins {#9-plugin-discovery}

A biblioteca padrão fornece um registro explícito de plugins para aplicações
que montam sua própria superfície de comandos.

`core.cli.plugin` modela plugins em vez de encontrá-los:
`PluginManifest.new(name, version)` e um `PluginRegistry` no qual você
faz `install`, consulta `count` e `attach_to` um `CommandSpec`.
Enumerar o que está realmente no `PATH` não faz parte disso — não há
`discover()`, e o registro é populado pelo chamador.

## 10. Veja também {#10-see-also}

- [Modo de script](../getting-started/script-mode.md) — o modo de arquivo
  único amigável a shebang do Verum que usa `core.cli` por baixo dos
  panos.
- [`core.term`](./term.md) — estilização de terminal, a base para
  a renderização do `core.cli.help`.
- [Livro de receitas: construindo uma ferramenta de CLI](../cookbook/cli-tool.md) — um
  exemplo prático completo.
