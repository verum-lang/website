---
sidebar_position: 30
title: "core.cli — marco declarativo de CLI"
description: "Construya herramientas de línea de comandos al estilo Verum: protocolos de argumentos tipados (FromArg / ValueEnum), constructor fluido AppBuilder, analizador de combinadores, diagnósticos estructurados, códigos de salida alineados con sysexits, completados de shell, páginas man, esquema JSON, resolución de configuración, seguimiento de contaminación, anfitrión REPL y verificación SAT/estructural de gramáticas."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en las suites de submódulos de core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types y verify). Las derivaciones @command sobre tipos de registro generan __cli_spec_for_<TypeName>, mientras que los subcomandos de tipos suma y la carga desde disco de ConfigSource.FileSource siguen sin implementarse; pasar punteros a función definidos por el usuario a App.register tropieza actualmente con la comprobación entre módulos de la restricción sync-callable (los manejadores definidos en el archivo, como core.cli.example.build_demo_app, se despachan con normalidad), y la paridad AOT nativa se rastrea por separado."
slug: "/es/docs/stdlib/cli"
locale: "es"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — marco declarativo de CLI {#core-cli-declarative-cli-framework}

**Capa:** Anillo 5 (`domain`) · **Importación:** `mount core.cli.*;` o `mount core.cli.prelude.*;`

`core.cli` es el conjunto de herramientas de la biblioteca estándar de Verum para construir interfaces de línea de comandos. Modela una CLI como un árbol `CommandSpec` tipado por valor —argumentos, banderas, subcomandos, grupos relacionales, refinamientos, alternativas de entorno y ejemplos— a partir del cual se derivan el análisis, el renderizado adaptativo de ayuda, los completados de shell, las páginas `man(1)`, la exportación a esquema JSON, el despacho REPL y la verificación estática de gramática desde una única definición.

Elija `core.cli` cuando construya herramientas con múltiples banderas o basadas en subcomandos que se beneficien de especificaciones tipadas, generación de ayuda/completados/páginas man y verificación de gramática. Para scripts ligeros de automatización en un solo archivo que solo inspeccionan `args()` posicionales o ejecutan procesos externos, prefiera [`core.shell.script`](./shell.md#script).

### Elegir un estilo de API {#choosing-an-api-style}

| Enfoque | Módulo / Característica | Ideal para |
|---|---|---|
| **`AppBuilder` fluido + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | CLIs de producción con múltiples subcomandos, ayuda completa, completados, páginas man y esquema JSON |
| **Derivación `@command` sobre tipos de registro** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Generar un `CommandSpec` directamente a partir de un registro tipado de banderas y argumentos |
| **Analizador de combinadores** | `core.cli.parser` | Gramáticas de argumentos personalizadas o incrustar el análisis de banderas sin despacho de `App` |
| **Script de shell ligero** | [`core.shell.script`](./shell.md#script) | Scripts DevOps y de automatización en un solo archivo que leen `args()` e invocan herramientas |

## Inicio rápido {#quick-start}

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

    // Opcional: exportar una descripción JSON legible por máquina de la especificación.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Analizar argv e inspeccionar los valores capturados mediante los accesores de ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // O despachar a través de App (use app.run_or_exit() en un binario independiente).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Organización del módulo {#module-layout}

`mount core.cli.*;` reexporta los símbolos principales de especificación, protocolo, error, analizador, ayuda, constructor y tiempo de ejecución (`CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` proporciona el mismo subconjunto cotidiano (excluyendo `DeprecationNote`, `ParseOutcome` y `parse_argv`) como preludio curado para scripts.

| Submódulo | Superficie principal |
| --- | --- |
| `core.cli.prelude` | Reexportaciones curadas de spec, types, error, builder, runtime y help |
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
| `core.cli.manpage` | `Section`, `render` (emisor groff/troff `man(1)`–`man(8)`) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (metadatos `//! ---` y `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, constructores, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Ejemplos ejecutables de especificación y despacho de CLI |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Modelo mental y argumentos del punto de entrada {#mental-model-and-entry-point-arguments}

Un programa CLI es un árbol de nodos `CommandSpec`. Cada comando declara argumentos posicionales (`ArgSpec`), opciones con nombre (`FlagSpec`), subcomandos hijos (`CommandSpec`), grupos relacionales de banderas (`ArgGroup`), ejemplos de uso (`Example`), configuración (`CommandSettings`) y una referencia a manejador (`HandlerRef`).

### Lectura de argumentos en `main` {#reading-arguments-in-main}

En el intérprete y en los ejecutables nativos de macOS, `fn main()` puede leer `core.base.env.args()`, cuyo primer elemento (`args[0]`) es el nombre del programa.

En ambos destinos, `fn main(args: List<Text>) -> Int` recibe una lista propia de los argumentos de usuario en orden donde el primer argumento de usuario es `args[0]`. No pasar argumentos produce una lista vacía; una cadena vacía sigue contando como un argumento; el `Int` devuelto fija el código de salida del proceso.

Un ejecutable nativo de macOS rechaza el UTF-8 inválido antes de invocar a `main(args)`. Las compilaciones nativas en Windows rechazan la firma `fn main(args: List<Text>) -> Int` porque el código de arranque no suministra la lista — use `fn main()` en Windows.

## Modelo de especificación (`core.cli.spec`) {#specification-model-core-cli-spec}

### Descriptores principales y aridad {#core-descriptors-and-arity}

| Tipo | Constructores / Variantes | Propósito |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Descriptor de comando raíz o subcomando tipado por valor |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Especificación de argumento posicional |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + modificadores `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Descriptor de opción con nombre `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; auxiliares `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Número de tokens de argv que consume un argumento o bandera |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Restricción relacional con nombre sobre un conjunto de nombres largos de banderas |
| `GroupKind` | `Exclusive` (como máximo uno), `Required` (exactamente uno), `RequiredAll` (todos obligatorios), `OptionalAll` (todos o ninguno) | Semántica de restricción relacional |
| `Example` | `Example.new(command, description)` | Ejemplo de uso renderizado en ayuda y páginas man |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Metadatos de obsolescencia para comandos |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Referencia simbólica a manejador resuelta por `HandlerRegistry` |
| `RefinementHandle` | Transporta una `expression` de predicado legible por humanos más pistas opcionales `lower` y `upper` | Conecta campos de especificación con la salida de ayuda y `core.cli.refinement` |

### Enumeraciones de configuración y políticas {#settings-and-policy-enums}

| Tipo | Variantes / Campos | Rol |
| --- | --- | --- |
| `CommandSettings` | Banderas privadas/internas del analizador y la ayuda (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, etc.; construir mediante `CommandSettings.default()`) | Comportamiento por comando del analizador y la ayuda (`Default` proporciona la configuración estándar; los tipos registro/enumeración de `spec.vr` derivan `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Política de estilo ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Formato de salida de diagnóstico |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Estilo de separador de subcomandos |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Convención del árbol de comandos de nivel superior |
| `InteractivePolicy` | `Never`, `OnTty` (predeterminado), `Always` | Política de reserva interactiva cuando falta una ranura obligatoria |
| `CompletionSource` | `NoCompletion` (predeterminado), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Fuente de sugerencias de valores para los generadores de completado de shell |

## API de constructores (`core.cli.builder`) y entorno de ejecución (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` y `FlagBuilder` construyen valores `CommandSpec`, `ArgSpec` y `FlagSpec` de manera fluida. `AppBuilder.new(name, about)` recibe juntos el nombre del comando y la descripción en una línea; `FlagBuilder.switch` frente a `FlagBuilder.value` selecciona la aridad de interruptor o con valor en el momento de la construcción.

| Constructor | Métodos encadenables | Finalizador |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Despacho con `App` y `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` envuelve un `CommandSpec` con un `HandlerRegistry` vacío y un `HelpStyle` predeterminado:

- `.register(name: Text, h: CliHandler) -> App` vincula un `CliHandler` (`fn(&HandlerContext) -> ExitCode`) a un `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` reemplaza el renderizado de ayuda (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` analiza `argv` (donde `argv[0]` es el nombre del binario), corta en `--help`/`-h` y `--version`/`-V`, aplica los valores `env_fallback` para banderas no proporcionadas a lo largo de la ruta de comando coincidente, ejecuta la validación y despacha el manejador coincidente sin salir del proceso.
- `.run_or_exit() -> !` lee `core.base.env.args()`, ejecuta `try_run`, renderiza errores a stderr y llama a `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` es una función auxiliar de nivel superior para scripts de un solo comando cuya especificación raíz vincula `HandlerRef.NamedHandler("root")`.

Dentro de un manejador, `HandlerContext` proporciona:

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Toma prestado el registro de bandera capturada (`CapturedFlag` expone `values(&self) -> &List<Text>` y `occurrences(&self) -> Int`; `CapturedArg` expone `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true` cuando `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Primer valor capturado para `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Primer valor capturado para el argumento posicional `name` |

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

// Modo de prueba: analizar un argv fabricado sin salir del proceso.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Exportación a esquema JSON sobre la especificación (`render` o `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` construye una bandera con aridad obligatoria (`Arity.Exact(1)`). Llame a `.arity(Arity.optional())` cuando una bandera con valor pueda omitirse de `argv`, incluidos los miembros opcionales de un grupo `ArgGroup.exclusive(...)`.

## API declarativa — derive `@command` {#declarative-api-command-derive}

:::caution{title="Estado del descenso del atributo declarativo"}
`@command` está conectado en la pasada `DeriveCommand` del compilador para **tipos registro**, generando una fábrica `__cli_spec_for_<TypeName>() -> CommandSpec`. Las enumeraciones de subcomandos de tipo suma y los parámetros `Args` personalizados directamente en `fn main` aún no están conectados; para árboles completos de subcomandos y despacho personalizado, construya especificaciones con `AppBuilder` y registre manejadores que reciban `&HandlerContext`.
:::

`core.cli.derive` define los auxiliares de descenso (`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`) orientados a la sintaxis de atributos demostrada en `core/cli/derive_example.vr`:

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

## Reglas de análisis y combinadores (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` consume `argv[0]` como nombre del binario y analiza opciones al estilo GNU getopt:

- Opciones largas: `--flag value`, `--flag=value` (solo el primer `=` separa nombre y valor, por lo que `--mode=λ=x` produce `λ=x` y `--mode=` produce `""`) y `--no-flag` para banderas marcadas con `.negatable()`.
- Opciones cortas: `-f value`, `-fvalue` (valor adjunto) e interruptores agrupados `-abc` (cada uno con aridad `Exactly(0)`).
- Cortocircuitos integrados: `--help` / `-h` (salvo que `disable_help_flag`) y `--version` / `-V` (salvo que `disable_version_flag`).
- Centinelas: `--` finaliza el análisis de opciones (los tokens posteriores se capturan en `ParseOutcome`, legibles mediante `trailing(&self) -> &List<Text>`, junto con `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` y `version_requested(&self) -> Bool`), `-` aislado se trata como posicional y `-1` se trata como posicional cuando `allow_negative_numbers` está habilitado.

### Superficie de combinadores {#combinator-surface}

`Parser<A>` opera sobre un slice prestado `tokens: &[Text]` a partir del índice `at` (`0` para `main(args)` o `1` para omitir `argv[0]` de `env.args()`):

| Variante de `ParseStep<A>` | Significado |
| --- | --- |
| `Matched { value, next }` | Éxito; continúe el análisis en el índice `next` (que puede ser igual a `tokens.len()`) |
| `Mismatch(error)` | Rechazó la entrada en `at`; otro combinador puede probar `at` |
| `Failed(error)` | Error de análisis confirmado (por ejemplo, una bandera larga coincidente sin su valor o un índice fuera de límites) |

Combinadores integrados: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>` y `many<A, P>(inner: P) -> ManyParser<A, P>`. Cada iteración de `many` debe avanzar `next > cursor`; las coincidencias sin avance devuelven `ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`) define la forma del descriptor de transformador.

## Protocolos de argumentos tipados (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protocolo / Tipo | Contrato |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` y `fn arg_kind() -> ArgKind` predeterminado. Implementaciones integradas: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Alfabeto fijo de cadenas: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Enumeración de marcador de posición y sugerencia de completado (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) con `placeholder(&self) -> Text` y `tag(&self) -> Text`. |

## Modelo de errores y códigos de salida (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (implementa `Display` y `Debug`) transporta un `ParseErrorKind`, `field` y `value` opcionales, un resumen legible mediante `message(&self) -> &Text`, pistas ordenadas `diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, implementando cada una `to_text()`) y `exit_code(&self) -> ExitCode`. Las banderas desconocidas y los subcomandos desconocidos adjuntan automáticamente sugerencias de Levenshtein «quizás quiso decir».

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

### `ExitCode` (alineación con `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (implementa `Display` y `Debug`) asigna cada variante a su estado de salida POSIX mediante `ExitCode.code(&self) -> Int`. Los auxiliares prácticos `ExitCode.ok()`, `ExitCode.usage()` y `ExitCode.fail()` también construyen `Ok`, `Usage` y `GenericError`; los estados arbitrarios usan `ExitCode.Custom(n)` o `core.base.env.exit(n)`.

| Variante | Código | Significado |
| --- | ---: | --- |
| `Ok` | 0 | Éxito |
| `GenericError` | 1 | Error genérico |
| `Usage` | 2 | `argv` erróneo o error de análisis |
| `DataErr` | 65 | Datos de entrada inválidos o refinamiento fallido |
| `NoInput` | 66 | Archivo de entrada ilegible |
| `NoUser` | 67 | Destinatario desconocido |
| `NoHost` | 68 | Anfitrión desconocido |
| `Unavailable` | 69 | Servicio no disponible |
| `Software` | 70 | Error interno de software |
| `OsErr` | 71 | Error a nivel de sistema operativo |
| `CantCreate` | 73 | No se puede crear la salida |
| `IoErr` | 74 | Fallo genérico de E/S |
| `TempFail` | 75 | Fallo temporal (reintentable) |
| `NoPerm` | 77 | Permiso denegado |
| `ConfigErr` | 78 | Error de configuración |
| `SigInt` | 130 | Interrumpido (`Ctrl-C`) |
| `SigTerm` | 143 | Terminado |
| `Custom(Int)` | *n* | Código de salida personalizado |

`ParseErrorKind` ofrece 13 variantes (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`) con `to_exit(&self) -> ExitCode` y `tag(&self) -> Text`.

## Contexto, banderas persistentes y ganchos de ciclo de vida (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Tipo | API | Propósito |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Metadatos de TTY, color e identidad en toda la aplicación |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Instantánea materializada de todas las banderas `persistent` capturadas a lo largo de la ruta de comando activa |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Decisión de control del gancho de ciclo de vida (`HookAbort` transporta el código de salida) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Tipo de función de gancho |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Cadenas ordenadas de ganchos de ciclo de vida (se detienen en el primer resultado distinto de `HookContinue`) |

## Entrada rastreada por contaminación (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` envuelve entradas CLI no confiables con una etiqueta de procedencia `origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). Como `Tainted<Text>` no implementa `core.shell.escape.ShellEscape`, pasarlo directamente a `sh#"..."` es un error de tipos hasta que se saneamiento:

| Método en `Tainted<Text>` | Tipo de retorno | Comportamiento |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Acepta solo bytes en `[A-Za-z0-9._/:=-]` (sin metacaracteres de shell ni espacios en blanco); devuelve `Result.Err` nombrando `origin` en caso contrario |
| `quote_shell(self)` | `Text` | Envuelve la cadena entre comillas simples POSIX, escapando `'` embebidas como `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Acepta solo bytes en `[A-Za-z0-9._/-]`; rechaza otros caracteres con `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Resolución de configuración (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` resuelve valores de banderas a través de capas de precedencia ordenadas con seguimiento de procedencia por clave:

| Tipo | API / Variantes | Propósito |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Capa de resolución (`EnvSource` usa `FlagSpec.env_fallback` o deriva `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Ruta de archivo de configuración estática o calculada de forma perezosa |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Etiqueta de procedencia para un valor resuelto |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Valor emparejado con su fuente ganadora |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Tabla de búsqueda resuelta indexada por `config_path` (o nombre largo de bandera) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Recorre las fuentes en orden de prioridad a lo largo de `outcome.command_path` |

:::note{title="Estado de FileSource"}
`ConfigSource.FileSource` se acepta en una cadena `ConfigResolver`, pero actualmente devuelve `Maybe.None` sin leer archivos del disco. `CliSource`, `EnvSource` y `DefaultSource` resuelven valores vivos.
:::

## Completados, páginas man y esquema JSON {#completions-man-pages-and-json-schema}

### Completados de shell (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` emite guiones de completado para seis shells de destino: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell` y `Shell.Elvish` (cada uno admite `shell.name() -> Text`).

### Páginas man (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` emite un documento groff/troff con secciones `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` y `AUTHOR`. `Section` cubre `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) y `SystemAdmin` (8), con `section.number() -> Int`.

### Esquema JSON (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` produce JSON formateado que incluye `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (con aridad, clase, indicadores persistent/counter/repeated/negatable, refinamientos y alternativas de entorno), `groups`, `subcommands` y `hidden`. `render_compact(&spec) -> Text` emite un objeto de resumen en una sola línea.

## Metadatos integrados de scripts (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` extrae bloques de metadatos tras un shebang `#!` opcional, admitiendo tanto bloques `//! ---` ... `//! ---` como `// /// script` ... `// ///`.

| Tipo | Campos / Variantes | Notas |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` o `verum`), `requires_cogs: List<Text>` (`requires-cogs` o `dependencies`), `extras: Map<Text, Text>`; constructor `Frontmatter.empty()` | Subconjunto plano de clave/valor y arreglos de cadenas (no es un analizador TOML general) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; método `to_text(&self) -> Text` | Implementa `Display`, `Debug`, `PartialEq` y `Eq`; se devuelve ante marcadores ausentes, líneas malformadas o claves duplicadas |

## Anfitrión REPL interactivo (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` convierte cualquier `App` en un shell interactivo en modo línea que reutiliza el `CommandSpec` y el registro de manejadores de la aplicación:

| Elemento | Firma / Variantes | Propósito |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, además de los getters `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Configuración de sesión (valores predeterminados: indicador `"<app_name>> "`, historial habilitado con límite `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Búfer de historial en sesión |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Clasificación de una línea de entrada sin procesar |
| `classify` | `fn(line: &Text) -> LineAction` | Reconoce `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h` o reenvía argv tokenizado |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Divide tokens por espacios respetando tramos entre comillas dobles `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Lee líneas de stdin, despacha mediante `app.try_run` y devuelve el último `ExitCode` del manejador |

## Validación de refinamientos (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` empareja metadatos `RefinementHandle` con validadores en tiempo de ejecución (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Elemento | Firma | Comportamiento |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Asocia nombres de campo/bandera a funciones predicado en tiempo de ejecución |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Busca `field_name` cuando hay un refinamiento presente y asigna los fallos a `ParseError.refinement_failed` (pasa si no hay ningún predicado registrado) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Comprueba el análisis entero y el intervalo cerrado `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Comprueba el análisis flotante y el intervalo cerrado `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Comprueba `v.len()` dentro de `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Comprueba la pertenencia exacta en `values` |

## Verificación estática de gramática (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` ofrece dos capas complementarias de verificación del árbol de comandos respaldadas por un solucionador SAT proposicional DPLL autónomo. Todas las comprobaciones devuelven un `VerificationReport` cuyo `is_clean(&self) -> Bool` indica si se registró algún hallazgo `Severity.Error` y cuyo `to_text(&self) -> Text` renderiza rutas como `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Verificación estructural (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` recorre la raíz y todos los subcomandos en orden de declaración, comprobando:

- Sin nombres de bandera largos duplicados dentro de un comando.
- Sin letras de bandera cortas duplicadas dentro de un comando.
- Cada miembro de `ArgGroup` nombra una bandera larga existente.
- Ninguna bandera obligatoria tiene `conflicts_with` directo sobre otra bandera obligatoria.

Tipos: `Severity` (`Error`, `Warning`, `Info`), `Finding` (getters `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Solucionador SAT proposicional (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

Un `BoolFormula` posee sus operandos (`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`). Los evaluadores toman prestado `&BoolFormula`, por lo que el mismo árbol de fórmulas puede consultarse repetidamente. Bajo una asignación parcial, `evaluate(&formula, &assignment) -> EvalResult` devuelve `EvalResult.Unknown` cuando un operando necesario para determinar el resultado no está asignado.

| Grupo | Funciones |
| --- | --- |
| Constructores | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Auxiliares de cardinalidad | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Resolución e inspección | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Coherencia de restricciones (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` codifica banderas obligatorias, restricciones `ArgGroup`, implicaciones `requires` y exclusiones `conflicts_with` en una fórmula proposicional y comprueba las variantes de `Property` seleccionadas en todo el árbol de comandos:

| Elemento | Significado |
| --- | --- |
| `Property.CoherentGrammar` | Al menos una invocación válida satisface todas las restricciones de banderas y grupos |
| `Property.MutexCoverage` | Todo grupo `GroupKind.Exclusive` prohíbe activar simultáneamente cualquier par de sus miembros |
| `Property.RequiredReachable` | Toda bandera obligatoria puede ser verdadera en al menos una invocación válida |
| `Property.RequiredNoConflict` | Ninguna cadena transitiva `requires` / `conflicts_with` vuelve conjuntamente insatisfacibles a las banderas obligatorias |
| `all_properties()` | Devuelve una `List<Property>` con las cuatro propiedades |
| `verify_smt(&cmd, &properties)` | Ejecuta las comprobaciones SAT solicitadas en todo el árbol de comandos |
| `verify_smt_all(&cmd)` | Ejecuta las cuatro propiedades |
| `verify_full(&cmd, &properties)` | Compone `verify(&cmd)` estructural seguido de `verify_smt(&cmd, &properties)` |

En macOS, la ejecución nativa de clientes de verificación profundamente anidados puede terminar antes de devolver un informe; ejecute las suites de verificación en el intérprete al validar árboles anidados grandes.

## Integración de permisos (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` define capacidades `Permission` de grano grueso (`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, cada una con `.name() -> Text`), un contenedor `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`) y `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` devuelve `Result.Err(ParseError)` nombrando el primer permiso faltante; las aplicaciones que mapean denegaciones directamente a un código de salida de proceso usan `ExitCode.NoPerm` (`77`). Para el aislamiento de scripts exigido por la CLI mediante `--allow=<scope>[=<targets>]` y `--deny-all`, consulte [Modo script y permisos](../getting-started/script-mode.md).

## Registro de plugins y subcomandos externos (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` proporciona dos mecanismos explícitos:

- **Manifiestos de plugins en proceso:** `PluginManifest.new(name, version)` contiene metadatos del plugin y subcomandos `CommandSpec` aportados; `PluginRegistry.new()`, `.install(manifest)`, `.count()` y `.attach_to(&mut root_spec)` fusionan esos subcomandos en una especificación raíz. No existe ningún `discover()` automático de cogs o del sistema de archivos.
- **Búsqueda de rutas de subcomandos externos:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` divide `$PATH` (por `:` en Unix, `;` en Windows) y formatea `<dir>/<app_name>-<subcmd>`. Actualmente devuelve la primera ruta candidata no vacía construida a partir de `$PATH` sin comprobar la existencia del archivo ni los permisos de ejecución en disco — quienes la invocan deben verificar la ruta devuelta con `core.io.fs` antes de lanzar el proceso.

## Auxiliares de pruebas (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` proporciona análisis de argv en proceso, fuzzing y comparación de instantáneas (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Use `snapshot_help(&spec, &expected)` o `snapshot_text(&actual, &expected, &label)` para comparar la salida renderizada de ayuda, completados o páginas man frente a una cadena esperada.

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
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

## Véase también {#see-also}

- [Modo script](../getting-started/script-mode.md) — scripts de un solo archivo compatibles con shebang y permisos en metadatos.
- [`core.shell`](./shell.md) — scripting de shell tipado, tuberías de comandos y auxiliares de `core.shell.script`.
- [`core.term`](./term.md) — estilizado de terminal, la base de la salida adaptativa de `core.cli.help`.
- [Guía práctica: construir una herramienta CLI](../cookbook/cli-tool.md) — ejemplo completo de extremo a extremo.
