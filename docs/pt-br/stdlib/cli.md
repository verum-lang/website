---
sidebar_position: 30
title: "core.cli — framework declarativo de CLI"
description: "Construa ferramentas de linha de comando à maneira Verum: protocolos de argumentos tipados (FromArg / ValueEnum), construtor fluente AppBuilder, analisador baseado em combinadores, diagnósticos estruturados, códigos de saída alinhados ao sysexits, autocompletar de shell, páginas man, JSON schema, resolução de configuração, rastreamento de taint, host REPL e verificação de gramática SAT/estrutural."
status: partial
status_detail: "Os testes de conformidade no interpretador passam nas suítes de submódulos em core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types e verify). Derives @command em tipos de registro geram __cli_spec_for_<TypeName>, enquanto subcomandos em tipos soma e o carregamento de disco de ConfigSource.FileSource permanecem não implementados; passar ponteiros de função definidos pelo usuário para App.register atualmente esbarra na verificação de limite sync-callable entre módulos (manipuladores definidos no arquivo, como core.cli.example.build_demo_app, despacham normalmente), e a paridade AOT nativa é acompanhada separadamente."
slug: "/pt-br/docs/stdlib/cli"
locale: "pt-br"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — framework declarativo de CLI {#core-cli-declarative-cli-framework}

**Camada:** Ring 5 (`domain`) · **Importação:** `mount core.cli.*;` ou `mount core.cli.prelude.*;`

`core.cli` é o kit de ferramentas da biblioteca padrão do Verum para construir interfaces de linha de comando. Ele modela uma CLI como uma árvore `CommandSpec` com tipos de valor — argumentos, flags, subcomandos, grupos relacionais, refinamentos, fallbacks de ambiente e exemplos — a partir da qual análise sintática, renderização adaptativa de ajuda, autocompletar de shell, páginas `man(1)`, exportação de JSON schema, despacho REPL e verificação estática de gramática são todos derivados de uma única definição.

Escolha `core.cli` ao construir ferramentas com múltiplas flags ou orientadas a subcomandos que se beneficiem de especificações tipadas, ajuda/autocompletar/páginas man geradas e verificação de gramática. Para scripts leves de automação em arquivo único que apenas inspecionam `args()` posicional ou executam processos externos, prefira [`core.shell.script`](./shell.md#script).

### Escolhendo um estilo de API {#choosing-an-api-style}

| Abordagem | Módulo / Recurso | Melhor uso |
|---|---|---|
| **`AppBuilder` fluente + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | CLIs de produção com múltiplos subcomandos, ajuda completa, autocompletar, páginas man e JSON schema |
| **Derive `@command` em tipos de registro** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Gerar um `CommandSpec` diretamente a partir de um registro tipado de flags/argumentos |
| **Analisador por combinadores** | `core.cli.parser` | Gramáticas de argumentos personalizadas ou incorporação de análise de flags sem despacho de `App` |
| **Script de shell leve** | [`core.shell.script`](./shell.md#script) | Scripts DevOps/automação em arquivo único que leem `args()` e invocam ferramentas |

## Início rápido {#quick-start}

```verum
mount core.cli.prelude.*;
mount core.cli.parser.parse_argv;
mount core.cli.json_schema;

fn main() {
    let spec: CommandSpec = AppBuilder.new("wave", "Greet a target from the command line.")
        .version("0.1.0")
        .arg(ArgSpec.required("name", "Who to greet."))
        .flag(
            FlagBuilder.value("count", "Repeat the greeting N times.")
                .short('n')
                .default("1")
                .build()
        )
        .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
        .build();

    // Opcional: exportar uma descrição JSON legível por máquina da especificação.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Analisar argv e inspecionar os valores capturados por meio dos acessores de ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Ou despachar por meio de App (use app.run_or_exit() em um binário autônomo).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Organização do módulo {#module-layout}

`mount core.cli.*;` reexporta os símbolos centrais de especificação, protocolo, erro, analisador, ajuda, construtor e runtime (`CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` fornece o mesmo subconjunto de uso diário (excluindo `DeprecationNote`, `ParseOutcome` e `parse_argv`) como um prelúdio curado para scripts.

| Submódulo | Superfície principal |
| --- | --- |
| `core.cli.prelude` | Reexportações curadas de spec, types, error, builder, runtime e help |
| `core.cli.spec` | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle` |
| `core.cli.types` | `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error` | `ExitCode`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic` |
| `core.cli.builder` | `AppBuilder`, `ArgBuilder`, `FlagBuilder` |
| `core.cli.parser` | `parse_argv`, `ParseOutcome`, `CapturedArg`, `CapturedFlag`, `Parser<A>`, `ParseStep<A>`, `ParserDescription`, `ArgParser`, `FlagParser`, `OptionalParser`, `ManyParser`, `ParserTransformer`, `arg`, `flag`, `optional`, `many` |
| `core.cli.help` | `HelpStyle`, `render_help`, `render_usage_line` |
| `core.cli.runtime` | `App`, `HandlerContext`, `CliHandler`, `HandlerRegistry`, `dispatch` |
| `core.cli.context` | `CliContext`, `GlobalFlags`, `HookOutcome`, `Hook`, `LifecycleHooks` |
| `core.cli.tainted` | `Tainted<T>`, `sanitize_shell`, `quote_shell`, `sanitize_filename` |
| `core.cli.config` | `ConfigResolver`, `ResolvedConfig`, `ResolvedValue`, `SourceTag`, `ConfigSource`, `FilePathOrPath` |
| `core.cli.completion` | `Shell`, `render` (Bash, Zsh, Fish, PowerShell, Nushell, Elvish) |
| `core.cli.manpage` | `Section`, `render` (emissor groff/troff `man(1)`–`man(8)`) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (metadados `//! ---` e `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, construtores, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Especificação de CLI executável e exemplos de despacho |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Modelo mental e argumentos de ponto de entrada {#mental-model-and-entry-point-arguments}

Um programa CLI é uma árvore de nós `CommandSpec`. Cada comando declara argumentos posicionais (`ArgSpec`), opções nomeadas (`FlagSpec`), subcomandos filhos (`CommandSpec`), grupos relacionais de flags (`ArgGroup`), exemplos de uso (`Example`), configurações (`CommandSettings`) e uma referência de manipulador (`HandlerRef`).

### Lendo argumentos em `main` {#reading-arguments-in-main}

No interpretador e em executáveis nativos do macOS, `fn main()` pode ler `core.base.env.args()`, cujo primeiro elemento (`args[0]`) é o nome do programa.

Em ambos os alvos, `fn main(args: List<Text>) -> Int` recebe uma lista própria dos argumentos do usuário em ordem, onde o primeiro argumento do usuário é `args[0]`. Não passar argumentos produz uma lista vazia; uma string vazia ainda conta como um argumento; o `Int` retornado define o código de saída do processo.

Um executável nativo do macOS rejeita UTF-8 inválido antes de invocar `main(args)`. Compilações nativas para Windows rejeitam a assinatura `fn main(args: List<Text>) -> Int` porque o código de inicialização não fornece a lista — use `fn main()` no Windows.

## Modelo de especificação (`core.cli.spec`) {#specification-model-core-cli-spec}

### Descritores centrais e aridade {#core-descriptors-and-arity}

| Tipo | Construtores / Variantes | Finalidade |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Descritor de raiz ou subcomando com tipo de valor |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Especificação de argumento posicional |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + modificadores `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Descritor de opção nomeada `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; auxiliares `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Número de tokens de argv que um argumento ou flag consome |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Restrição relacional nomeada sobre um conjunto de nomes longos de flags |
| `GroupKind` | `Exclusive` (no máximo um), `Required` (exatamente um), `RequiredAll` (todos obrigatórios), `OptionalAll` (todos ou nenhum) | Semântica da restrição relacional |
| `Example` | `Example.new(command, description)` | Exemplo de uso renderizado na ajuda e nas páginas man |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Metadados de obsolescência para comandos |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Referência simbólica de manipulador resolvida por `HandlerRegistry` |
| `RefinementHandle` | Carrega `expression` legível por humanos além de dicas opcionais `lower` e `upper` | Conecta campos da especificação à saída de ajuda e a `core.cli.refinement` |

### Configurações e enums de política {#settings-and-policy-enums}

| Tipo | Variantes / Campos | Papel |
| --- | --- | --- |
| `CommandSettings` | Flags privadas/internas do analisador e da ajuda (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, etc.; construa via `CommandSettings.default()`) | Comportamento do analisador e da ajuda por comando (`Default` fornece configurações padrão; tipos de registro/enum de `spec.vr` derivam `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Política de estilização ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Formato de saída de diagnósticos |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Estilo de separador de subcomandos |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Convenção de árvore de comandos de nível superior |
| `InteractivePolicy` | `Never`, `OnTty` (padrão), `Always` | Política de fallback interativo quando um slot obrigatório está ausente |
| `CompletionSource` | `NoCompletion` (padrão), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Fonte de sugestão de valores para geradores de autocompletar de shell |

## API Builder (`core.cli.builder`) e runtime (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` e `FlagBuilder` constroem valores `CommandSpec`, `ArgSpec` e `FlagSpec` de forma fluente. `AppBuilder.new(name, about)` recebe juntos o nome do comando e a descrição em uma linha; `FlagBuilder.switch` vs. `FlagBuilder.value` seleciona aridade de interruptor vs. portadora de valor na construção.

| Construtor | Métodos encadeáveis | Finalizador |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Despacho com `App` e `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` encapsula um `CommandSpec` com um `HandlerRegistry` vazio e `HelpStyle` padrão:

- `.register(name: Text, h: CliHandler) -> App` vincula um `CliHandler` (`fn(&HandlerContext) -> ExitCode`) a um `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` sobrescreve a renderização de ajuda (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` analisa `argv` (onde `argv[0]` é o nome do binário), trata antecipadamente `--help`/`-h` e `--version`/`-V`, aplica valores `env_fallback` para flags não fornecidas ao longo do caminho de comando correspondente, executa validação e despacha o manipulador correspondente sem encerrar o processo.
- `.run_or_exit() -> !` lê `core.base.env.args()`, executa `try_run`, renderiza erros em stderr e chama `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` é um auxiliar de conveniência de nível superior para scripts de comando único cuja especificação raiz vincula `HandlerRef.NamedHandler("root")`.

Dentro de um manipulador, `HandlerContext` fornece:

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Empresta o registro da flag capturada (`CapturedFlag` expõe `values(&self) -> &List<Text>` e `occurrences(&self) -> Int`; `CapturedArg` expõe `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true` quando `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Primeiro valor capturado para `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Primeiro valor capturado para o argumento posicional `name` |

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};
mount core.cli.json_schema;

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec.clone());

// Modo de teste: analisa um argv fabricado sem encerrar.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Exportação de JSON-schema sobre a especificação (`render` ou `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` constrói uma flag com aridade obrigatória (`Arity.Exact(1)`). Chame `.arity(Arity.optional())` quando uma flag portadora de valor puder ser omitida de `argv`, incluindo membros opcionais de um grupo `ArgGroup.exclusive(...)`.

## API declarativa — derive `@command` {#declarative-api-command-derive}

:::caution{title="Status do rebaixamento de atributos declarativos"}
`@command` está conectado no passo `DeriveCommand` do compilador para **tipos de registro**, gerando uma fábrica `__cli_spec_for_<TypeName>() -> CommandSpec`. Enums de subcomandos com tipos soma e parâmetros `Args` personalizados diretamente em `fn main` ainda não estão conectados; para árvores completas de subcomandos e despacho personalizado, construa especificações com `AppBuilder` e registre manipuladores que recebam `&HandlerContext`.
:::

`core.cli.derive` define os auxiliares de rebaixamento (`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`) visando a sintaxe de atributos demonstrada em `core/cli/derive_example.vr`:

```verum
mount core.cli.runtime.HandlerContext;
mount core.cli.error.ExitCode;

@command(
    name = "demo",
    version = "1.0.0",
    about = "Demo CLI built via the @command derive",
)
public type DemoCli is {
    @flag(short = 'v', long = "verbose", help = "Enable verbose output")
    verbose: Bool,

    @flag(long = "config", env = "DEMO_CONFIG", help = "Config file")
    config: Maybe<Text>,

    @flag(long = "tag", help = "Repeatable tag")
    tags: List<Text>,

    @arg(help = "Build target")
    target: Text,
};

public fn demo_handler(ctx: &HandlerContext) -> ExitCode {
    let target = ctx.arg_value(&"target").unwrap_or("unspecified");
    if ctx.switch_set(&"verbose") {
        let cfg = ctx.flag_value(&"config").unwrap_or("(none)");
        print(f"[demo] target={target} verbose=true config={cfg}\n");
    } else {
        print(f"target={target}\n");
    }
    ExitCode.Ok
}
```

## Regras de análise e combinadores (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` consome `argv[0]` como o nome do binário e analisa opções no estilo GNU getopt:

- Opções longas: `--flag value`, `--flag=value` (apenas o primeiro `=` separa nome e valor, de modo que `--mode=λ=x` produz `λ=x` e `--mode=` produz `""`) e `--no-flag` para flags marcadas com `.negatable()`.
- Opções curtas: `-f value`, `-fvalue` (valor anexado) e interruptores agrupados `-abc` (cada um com aridade `Exactly(0)`).
- Atalhos integrados: `--help` / `-h` (salvo `disable_help_flag`) e `--version` / `-V` (salvo `disable_version_flag`).
- Sentinelas: `--` encerra a análise de opções (os tokens subsequentes são capturados em `ParseOutcome`, legíveis via `trailing(&self) -> &List<Text>`, juntamente com `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` e `version_requested(&self) -> Bool`), `-` isolado é tratado como posicional e `-1` é tratado como posicional quando `allow_negative_numbers` está habilitado.

### Superfície de combinadores {#combinator-surface}

`Parser<A>` opera sobre uma fatia emprestada `tokens: &[Text]` começando no índice `at` (`0` para `main(args)` ou `1` para pular `argv[0]` de `env.args()`):

| Variante de `ParseStep<A>` | Significado |
| --- | --- |
| `Matched { value, next }` | Sucesso; continuar a análise no índice `next` (que pode ser igual a `tokens.len()`) |
| `Mismatch(error)` | Recusou a entrada em `at`; outro combinador pode tentar `at` |
| `Failed(error)` | Erro de análise confirmado (por exemplo, uma flag longa correspondente sem seu valor ou um índice fora dos limites) |

Combinadores integrados: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>` e `many<A, P>(inner: P) -> ManyParser<A, P>`. Cada iteração de `many` deve avançar `next > cursor`; correspondências com progresso zero retornam `ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`) define o formato do descritor de transformador.

## Protocolos de argumentos tipados (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protocolo / Tipo | Contrato |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` e padrão `fn arg_kind() -> ArgKind`. Implementações integradas: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Alfabeto fixo de strings: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Enum de placeholder e dica de autocompletar (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) com `placeholder(&self) -> Text` e `tag(&self) -> Text`. |

## Modelo de erro e códigos de saída (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (implementa `Display` e `Debug`) carrega um `ParseErrorKind`, `field` e `value` opcionais, um resumo legível por humanos via `message(&self) -> &Text`, dicas ordenadas `diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, cada uma implementando `to_text()`) e `exit_code(&self) -> ExitCode`. Flags desconhecidas e subcomandos desconhecidos anexam automaticamente dicas de Levenshtein "você quis dizer".

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(f"{error.message()}\n");
    for hint in error.diagnostics() {
        print(f"{hint.to_text()}\n");
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

### `ExitCode` (alinhamento a `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (implementa `Display` e `Debug`) mapeia cada variante ao seu status de saída POSIX via `ExitCode.code(&self) -> Int`. Os auxiliares de conveniência `ExitCode.ok()`, `ExitCode.usage()` e `ExitCode.fail()` também constroem `Ok`, `Usage` e `GenericError`; status arbitrários usam `ExitCode.Custom(n)` ou `core.base.env.exit(n)`.

| Variante | Código | Significado |
| --- | ---: | --- |
| `Ok` | 0 | Sucesso |
| `GenericError` | 1 | Erro genérico |
| `Usage` | 2 | Argv inválido ou erro de análise |
| `DataErr` | 65 | Dados de entrada inválidos ou refinamento falhou |
| `NoInput` | 66 | Arquivo de entrada ilegível |
| `NoUser` | 67 | Destinatário desconhecido |
| `NoHost` | 68 | Host desconhecido |
| `Unavailable` | 69 | Serviço indisponível |
| `Software` | 70 | Erro interno de software |
| `OsErr` | 71 | Erro em nível de SO |
| `CantCreate` | 73 | Não foi possível criar saída |
| `IoErr` | 74 | Falha genérica de E/S |
| `TempFail` | 75 | Falha temporária (passível de nova tentativa) |
| `NoPerm` | 77 | Permissão negada |
| `ConfigErr` | 78 | Erro de configuração |
| `SigInt` | 130 | Interrompido (`Ctrl-C`) |
| `SigTerm` | 143 | Encerrado |
| `Custom(Int)` | *n* | Código de saída personalizado |

`ParseErrorKind` fornece 13 variantes (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`) com `to_exit(&self) -> ExitCode` e `tag(&self) -> Text`.

## Contexto, flags persistentes e ganchos de ciclo de vida (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Tipo | API | Finalidade |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Metadados de TTY, cor e identidade em toda a aplicação |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Instantâneo materializado de todas as flags `persistent` capturadas ao longo do caminho de comando ativo |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Decisão de controle de gancho de ciclo de vida (`HookAbort` carrega código de saída) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Tipo da função de gancho |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Cadeias ordenadas de ganchos de ciclo de vida (para no primeiro resultado diferente de `HookContinue`) |

## Entrada com rastreamento de taint (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` encapsula entrada de CLI não confiável com uma tag de proveniência `origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). Como `Tainted<Text>` não implementa `core.shell.escape.ShellEscape`, passá-lo diretamente para `sh#"..."` é um erro de tipo até que seja sanitizado:

| Método em `Tainted<Text>` | Tipo de retorno | Comportamento |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Aceita apenas bytes em `[A-Za-z0-9._/:=-]` (sem metacaracteres de shell ou espaços em branco); retorna `Result.Err` nomeando `origin` caso contrário |
| `quote_shell(self)` | `Text` | Envolve a string em aspas simples POSIX, escapando `'` embutido como `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Aceita apenas bytes em `[A-Za-z0-9._/-]`; rejeita outros caracteres com `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Resolução de configuração (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` resolve valores de flags através de camadas de precedência ordenadas com rastreamento de proveniência por chave:

| Tipo | API / Variantes | Finalidade |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Camada de resolução (`EnvSource` usa `FlagSpec.env_fallback` ou deriva `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Caminho de arquivo de configuração estático ou computado preguiçosamente |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Tag de proveniência para um valor resolvido |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Valor pareado com sua fonte vencedora |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Tabela de consulta resolvida indexada por `config_path` (ou nome longo da flag) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Percorre as fontes em ordem de prioridade ao longo de `outcome.command_path` |

:::note{title="Status de FileSource"}
`ConfigSource.FileSource` é aceito em uma cadeia `ConfigResolver`, mas atualmente retorna `Maybe.None` sem ler arquivos do disco. `CliSource`, `EnvSource` e `DefaultSource` resolvem valores reais.
:::

## Autocompletar, páginas man e JSON schema {#completions-man-pages-and-json-schema}

### Autocompletar de shell (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` emite scripts de autocompletar para seis shells alvo: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell` e `Shell.Elvish` (cada um suportando `shell.name() -> Text`).

### Páginas man (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` emite um documento groff/troff com as seções `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` e `AUTHOR`. `Section` cobre `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) e `SystemAdmin` (8), com `section.number() -> Int`.

### JSON schema (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` produz JSON formatado incluindo `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (com aridade, tipo, flags persistent/counter/repeated/negatable, refinamentos e fallbacks de ambiente), `groups`, `subcommands` e `hidden`. `render_compact(&spec) -> Text` emite um objeto de resumo em linha única.

## Frontmatter de scripts em linha (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` extrai blocos de metadados após um shebang `#!` opcional, suportando tanto blocos `//! ---` ... `//! ---` quanto blocos `// /// script` ... `// ///`.

| Tipo | Campos / Variantes | Notas |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` ou `verum`), `requires_cogs: List<Text>` (`requires-cogs` ou `dependencies`), `extras: Map<Text, Text>`; construtor `Frontmatter.empty()` | Subconjunto plano de chave/valor e array de strings (não é um analisador TOML genérico) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; método `to_text(&self) -> Text` | Implementa `Display`, `Debug`, `PartialEq` e `Eq`; retornado em marcadores ausentes, linhas malformadas ou chaves duplicadas |

## Host REPL interativo (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` transforma qualquer `App` em um shell interativo em modo de linha que reutiliza o `CommandSpec` e o registro de manipuladores da aplicação:

| Item | Assinatura / Variantes | Finalidade |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, além dos getters `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Configuração de sessão (padrões: prompt `"<app_name>> "`, histórico habilitado com limite `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Buffer de histórico na sessão |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Classificação de uma linha de entrada bruta |
| `classify` | `fn(line: &Text) -> LineAction` | Reconhece `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h` ou encaminha argv tokenizado |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Divide tokens por espaço em branco respeitando trechos entre aspas duplas `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Lê linhas de stdin, despacha via `app.try_run` e retorna o último `ExitCode` do manipulador |

## Validação de refinamentos (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` pareia metadados `RefinementHandle` com validadores em tempo de execução (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Item | Assinatura | Comportamento |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Mapeia nomes de campos/flags para funções de predicado em tempo de execução |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Busca `field_name` quando há um refinamento presente e mapeia falhas para `ParseError.refinement_failed` (passa adiante se nenhum predicado estiver registrado) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Verifica análise inteira e intervalo fechado `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Verifica análise de ponto flutuante e intervalo fechado `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Verifica `v.len()` dentro de `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Verifica pertinência exata em `values` |

## Verificação estática de gramática (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` fornece duas camadas complementares de verificação de árvores de comandos respaldadas por um solucionador SAT proposicional DPLL autocontido. Todas as verificações retornam um `VerificationReport` cujo `is_clean(&self) -> Bool` relata se alguma ocorrência `Severity.Error` foi registrada, e cujo `to_text(&self) -> Text` renderiza caminhos como `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Verificação estrutural (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` percorre a raiz e todos os subcomandos em ordem de declaração, verificando:

- Nenhum nome longo de flag duplicado dentro de um comando.
- Nenhuma letra curta de flag duplicada dentro de um comando.
- Todo membro de `ArgGroup` nomeia uma flag longa existente.
- Nenhuma flag obrigatória entra diretamente em `conflicts_with` com outra flag obrigatória.

Tipos: `Severity` (`Error`, `Warning`, `Info`), `Finding` (getters `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Solucionador SAT proposicional (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

Uma `BoolFormula` possui seus operandos (`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`). Avaliadores emprestam `&BoolFormula`, permitindo consultar a mesma árvore de fórmula repetidamente. Sob uma atribuição parcial, `evaluate(&formula, &assignment) -> EvalResult` retorna `EvalResult.Unknown` sempre que um operando necessário para determinar o resultado não está atribuído.

| Grupo | Funções |
| --- | --- |
| Construtores | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Auxiliares de cardinalidade | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Resolução e inspeção | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Coerência de restrições (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` codifica flags obrigatórias, restrições de `ArgGroup`, implicações `requires` e exclusões `conflicts_with` em uma fórmula proposicional e verifica variantes selecionadas de `Property` em toda a árvore de comandos:

| Item | Significado |
| --- | --- |
| `Property.CoherentGrammar` | Pelo menos uma invocação válida satisfaz todas as restrições de flags e grupos |
| `Property.MutexCoverage` | Todo grupo `GroupKind.Exclusive` proíbe ativar qualquer par de seus membros simultaneamente |
| `Property.RequiredReachable` | Toda flag obrigatória pode ser verdadeira em pelo menos uma invocação válida |
| `Property.RequiredNoConflict` | Nenhuma cadeia transitiva de `requires` / `conflicts_with` torna flags obrigatórias conjuntamente insatisfatíveis |
| `all_properties()` | Retorna uma `List<Property>` contendo todas as quatro propriedades |
| `verify_smt(&cmd, &properties)` | Executa as verificações SAT solicitadas em toda a árvore de comandos |
| `verify_smt_all(&cmd)` | Executa todas as quatro propriedades |
| `verify_full(&cmd, &properties)` | Compõe `verify(&cmd)` estrutural seguido por `verify_smt(&cmd, &properties)` |

No macOS, a execução nativa de clientes de verificação profundamente aninhados pode encerrar antes de retornar um relatório; execute suítes de verificação no interpretador ao validar grandes árvores aninhadas.

## Integração de permissões (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` define capacidades de granularidade grossa `Permission` (`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, cada uma com `.name() -> Text`), um contêiner `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`) e `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` retorna `Result.Err(ParseError)` nomeando a primeira permissão ausente; aplicações que mapeiam negações diretamente para um código de saída de processo usam `ExitCode.NoPerm` (`77`). Para sandboxing de scripts em CLI com `--allow=<escopo>[=<alvos>]` e `--deny-all`, consulte [Modo script](../getting-started/script-mode.md).

## Registro de plugins e subcomandos externos (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` fornece dois mecanismos explícitos:

- **Manifestos de plugins em processo:** `PluginManifest.new(name, version)` armazena metadados de plugin e subcomandos `CommandSpec` contribuídos; `PluginRegistry.new()`, `.install(manifest)`, `.count()` e `.attach_to(&mut root_spec)` mesclam esses subcomandos em uma especificação raiz. Não há `discover()` automático de cogs ou sistema de arquivos.
- **Busca de caminho de subcomando externo:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` divide `$PATH` (em `:` no Unix, `;` no Windows) e formata `<dir>/<app_name>-<subcmd>`. Atualmente retorna o primeiro caminho candidato não vazio construído a partir de `$PATH` sem verificar existência do arquivo ou permissões de execução no disco — os chamadores devem verificar o caminho retornado com `core.io.fs` antes de gerar o processo.

## Auxiliares de teste (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` fornece análise de argv em processo, fuzzing e comparação de snapshots (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Use `snapshot_help(&spec, &expected)` ou `snapshot_text(&actual, &expected, &label)` para comparar a saída renderizada de ajuda, autocompletar ou página man contra uma string esperada.

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.cli.error` | **partial** | [core-tests/cli/error](https://github.com/verum-lang/verum/tree/main/core-tests/cli/error) |
| `core.cli.spec` | **partial** | [core-tests/cli/spec](https://github.com/verum-lang/verum/tree/main/core-tests/cli/spec) |
| `core.cli.help` | **partial** | [core-tests/cli/help](https://github.com/verum-lang/verum/tree/main/core-tests/cli/help) |
| `core.cli.context` | **partial** | [core-tests/cli/context](https://github.com/verum-lang/verum/tree/main/core-tests/cli/context) |
| `core.cli.config` | **partial** | [core-tests/cli/config](https://github.com/verum-lang/verum/tree/main/core-tests/cli/config) |
| `core.cli.completion` | **partial** | [core-tests/cli/completion](https://github.com/verum-lang/verum/tree/main/core-tests/cli/completion) |
| `core.cli.manpage` | **partial** | [core-tests/cli/manpage](https://github.com/verum-lang/verum/tree/main/core-tests/cli/manpage) |
| `core.cli.frontmatter` | **partial** | [core-tests/cli/frontmatter](https://github.com/verum-lang/verum/tree/main/core-tests/cli/frontmatter) |
| `core.cli.permissions` | **partial** | [core-tests/cli/permissions](https://github.com/verum-lang/verum/tree/main/core-tests/cli/permissions) |
| `core.cli.plugin` | **partial** | [core-tests/cli/plugin](https://github.com/verum-lang/verum/tree/main/core-tests/cli/plugin) |
| `core.cli.repl` | **partial** | [core-tests/cli/repl](https://github.com/verum-lang/verum/tree/main/core-tests/cli/repl) |
| `core.cli.derive` | **partial** | [core-tests/cli/derive](https://github.com/verum-lang/verum/tree/main/core-tests/cli/derive) |
| `core.cli.sat` | **partial** | [core-tests/cli/sat](https://github.com/verum-lang/verum/tree/main/core-tests/cli/sat) |
| `core.cli.smt_verify` | **partial** | [core-tests/cli/smt_verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/smt_verify) |
| `core.cli.builder` | **partial** | [core-tests/cli/builder](https://github.com/verum-lang/verum/tree/main/core-tests/cli/builder) |
| `core.cli.parser` | **partial** | [core-tests/cli/parser](https://github.com/verum-lang/verum/tree/main/core-tests/cli/parser) |
| `core.cli.runtime` (incl. `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## Veja também {#see-also}

- [Modo script](../getting-started/script-mode.md) — scripts em arquivo único compatíveis com shebang e permissões em frontmatter.
- [`core.shell`](./shell.md) — scripting tipado de shell, pipelines de comandos e auxiliares de `core.shell.script`.
- [`core.term`](./term.md) — estilização de terminal, a base para a saída adaptativa de `core.cli.help`.
- [Cookbook: construindo uma ferramenta CLI](../cookbook/cli-tool.md) — exemplo completo passo a passo.
