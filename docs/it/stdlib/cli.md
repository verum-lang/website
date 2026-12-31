---
sidebar_position: 30
title: "core.cli — framework CLI dichiarativo"
description: "Costruisci strumenti a riga di comando alla maniera di Verum: protocolli per argomenti tipizzati (FromArg / ValueEnum), AppBuilder fluido, parser a combinatori, diagnostica strutturata, codici di uscita allineati a sysexits, completamenti shell, pagine man, schema JSON, risoluzione della configurazione, tracciamento taint, host REPL e verifica statica/SAT della grammatica."
status: partial
status_detail: "I test di conformità dell'interprete passano sulle suite di sottomoduli in core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types e verify). I derive @command su tipi record generano __cli_spec_for_<TypeName>, mentre i sottocomandi su tipi somma e il caricamento da disco di ConfigSource.FileSource restano non implementati; il passaggio di puntatori a funzione definiti dall'utente ad App.register attualmente incontra il controllo del vincolo sync-callable tra moduli (gli handler definiti nell'archivio, come core.cli.example.build_demo_app, effettuano il dispatch normalmente), e la parità AOT nativa è tracciata separatamente."
slug: "/it/docs/stdlib/cli"
locale: "it"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — framework CLI dichiarativo {#core-cli-declarative-cli-framework}

**Livello:** Ring 5 (`domain`) · **Mount:** `mount core.cli.*;` oppure `mount core.cli.prelude.*;`

`core.cli` è il toolkit della libreria standard di Verum per costruire
interfacce a riga di comando. Modella una CLI come un albero `CommandSpec`
tipizzato — argomenti, flag, sottocomandi, gruppi relazionali, raffinamenti,
fallback d'ambiente ed esempi — da cui parsing, rendering adattivo della
guida, completamenti per shell, pagine `man(1)`, esportazione in schema JSON,
dispatch REPL e verifica statica della grammatica derivano tutti da un'unica
definizione.

Scegli `core.cli` quando realizzi strumenti con più flag o guidati da
sottocomandi che traggono vantaggio da specifiche tipizzate, generazione di
guida/completamenti/pagine man e verifica della grammatica. Per script di
automazione leggeri in un singolo file che ispezionano soltanto `args()`
posizionali o eseguono processi esterni, preferisci
[`core.shell.script`](./shell.md#script).

### Scegliere uno stile di API {#choosing-an-api-style}

| Approccio | Modulo / Funzionalità | Ideale per |
|---|---|---|
| **`AppBuilder` fluido + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | CLI di produzione con più sottocomandi con guida completa, completamenti, pagine man e schema JSON |
| **Derive `@command` su tipi record** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Generare un `CommandSpec` direttamente da un record tipizzato di flag/argomenti |
| **Parser a combinatori** | `core.cli.parser` | Grammatiche di argomenti personalizzate o integrazione del parsing dei flag senza dispatch `App` |
| **Script shell leggero** | [`core.shell.script`](./shell.md#script) | Script DevOps/di automazione in un singolo file che leggono `args()` ed eseguono strumenti |

## Avvio rapido {#quick-start}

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

    // Opzionale: esporta una descrizione JSON leggibile dalla macchina della specifica.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Esegui il parsing di argv e ispeziona i valori catturati tramite gli accessor di ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Oppure esegui il dispatch tramite App (usa app.run_or_exit() in un binario autonomo).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Struttura del modulo {#module-layout}

`mount core.cli.*;` riesporta i simboli principali di specifica, protocollo,
errore, parser, guida, builder e runtime (`CommandSpec`, `ArgSpec`, `FlagSpec`,
`ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`,
`ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`,
`CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`,
`RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`,
`ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`,
`render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`,
`HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` fornisce lo stesso sottoinsieme quotidiano
(esclusi `DeprecationNote`, `ParseOutcome` e `parse_argv`) come preludio curato
per script.

| Sottomodulo | Superficie principale |
| --- | --- |
| `core.cli.prelude` | Riesportazioni curate di specifica, tipi, errore, builder, runtime e guida |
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
| `core.cli.manpage` | `Section`, `render` (emettitore groff/troff `man(1)`–`man(8)`) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (metadati `//! ---` e `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, costruttori, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Esempi eseguibili di specifica CLI e dispatch |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Modello mentale e argomenti del punto d'ingresso {#mental-model-and-entry-point-arguments}

Un programma CLI è un albero di nodi `CommandSpec`. Ciascun comando dichiara
argomenti posizionali (`ArgSpec`), opzioni con nome (`FlagSpec`), sottocomandi
figli (`CommandSpec`), gruppi relazionali di flag (`ArgGroup`), esempi d'uso
(`Example`), impostazioni (`CommandSettings`) e un riferimento all'handler
(`HandlerRef`).

### Lettura degli argomenti in `main` {#reading-arguments-in-main}

Nell'interprete e negli eseguibili nativi macOS, `fn main()` può leggere
`core.base.env.args()`, il cui primo elemento (`args[0]`) è il nome del
programma.

Su entrambi i target, `fn main(args: List<Text>) -> Int` riceve una lista di
proprietà degli argomenti utente in ordine, in cui il primo argomento utente è
`args[0]`. Non passare alcun argomento produce una lista vuota; una stringa
vuota conta comunque come un argomento; l'`Int` restituito imposta il codice di
uscita del processo.

Un eseguibile nativo macOS rifiuta UTF-8 non valido prima di invocare
`main(args)`. Le build native Windows rifiutano la firma
`fn main(args: List<Text>) -> Int` perché il codice di avvio non fornisce la
lista — usa `fn main()` su Windows.

## Modello di specifica (`core.cli.spec`) {#specification-model-core-cli-spec}

### Descrittori fondamentali e arietà {#core-descriptors-and-arity}

| Tipo | Costruttori / Varianti | Scopo |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Descrittore tipizzato per valore della radice o di un sottocomando |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Specifica di argomento posizionale |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + modificatori `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Descrittore di opzione con nome `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; helper `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Numero di token argv consumati da un argomento o flag |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Vincolo relazionale con nome su un insieme di nomi lunghi di flag |
| `GroupKind` | `Exclusive` (al massimo uno), `Required` (esattamente uno), `RequiredAll` (tutti obbligatori), `OptionalAll` (tutti o nessuno) | Semantica del vincolo relazionale |
| `Example` | `Example.new(command, description)` | Esempio d'uso reso nella guida e nelle pagine man |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Metadati di deprecazione per i comandi |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Riferimento simbolico all'handler risolto da `HandlerRegistry` |
| `RefinementHandle` | Trasporta il predicato leggibile `expression` più gli hint opzionali `lower` e `upper` | Collega i campi della specifica all'output della guida e a `core.cli.refinement` |

### Impostazioni ed enum di politica {#settings-and-policy-enums}

| Tipo | Varianti / Campi | Ruolo |
| --- | --- | --- |
| `CommandSettings` | Flag privati/interni del parser e della guida (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, ecc.; costruire tramite `CommandSettings.default()`) | Comportamento di parser e guida per singolo comando (`Default` fornisce le impostazioni standard; i tipi record/enum di `spec.vr` derivano `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Politica di stilizzazione ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Formato di output diagnostico |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Stile del separatore tra sottocomandi |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Convenzione dell'albero dei comandi di primo livello |
| `InteractivePolicy` | `Never`, `OnTty` (predefinito), `Always` | Politica di fallback interattivo quando manca uno slot obbligatorio |
| `CompletionSource` | `NoCompletion` (predefinito), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Sorgente di suggerimenti di valore per i generatori di completamento shell |

## API Builder (`core.cli.builder`) e runtime (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` e `FlagBuilder` costruiscono in modo fluido valori
`CommandSpec`, `ArgSpec` e `FlagSpec`. `AppBuilder.new(name, about)` accetta
insieme sia il nome del comando sia la descrizione su una riga;
`FlagBuilder.switch` rispetto a `FlagBuilder.value` seleziona alla costruzione
l'arietà di interruttore oppure di portatore di valore.

| Builder | Metodi concatenabili | Finalizzatore |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Dispatching con `App` e `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` avvolge una `CommandSpec` con un `HandlerRegistry` vuoto e
lo `HelpStyle` predefinito:

- `.register(name: Text, h: CliHandler) -> App` associa un `CliHandler`
  (`fn(&HandlerContext) -> ExitCode`) a un `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` sovrascrive il rendering della
  guida (`HelpStyle.default()`, `HelpStyle.plain()`,
  `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` analizza `argv`
  (dove `argv[0]` è il nome del binario), cortocircuita `--help`/`-h` e
  `--version`/`-V`, applica i valori `env_fallback` per i flag non forniti
  lungo il percorso del comando abbinato, esegue la validazione ed effettua il
  dispatch dell'handler corrispondente senza terminare il processo.
- `.run_or_exit() -> !` legge `core.base.env.args()`, esegue `try_run`,
  renderizza gli errori su stderr e chiama `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` è un helper di comodo di primo livello per
  script a comando singolo la cui specifica radice associa
  `HandlerRef.NamedHandler("root")`.

All'interno di un handler, `HandlerContext` fornisce:

| Metodo | Firma | Comportamento |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Prende in prestito il record del flag catturato (`CapturedFlag` espone `values(&self) -> &List<Text>` e `occurrences(&self) -> Int`; `CapturedArg` espone `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true` quando `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Primo valore catturato per `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Primo valore catturato per l'argomento posizionale `name` |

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

// Modalità test: analizza un argv costruito manualmente senza terminare il processo.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Esportazione dello schema JSON sulla specifica (`render` o `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` costruisce un flag con arietà obbligatoria (`Arity.Exact(1)`). Chiama `.arity(Arity.optional())` quando un flag con valore può essere omesso da `argv`, inclusi i membri opzionali di un gruppo `ArgGroup.exclusive(...)`.

## API dichiarativa — derive `@command` {#declarative-api-command-derive}

:::caution{title="Stato del lowering dell'attributo dichiarativo"}
`@command` è collegato nel pass `DeriveCommand` del compilatore per i **tipi record**, generando una factory `__cli_spec_for_<TypeName>() -> CommandSpec`. Gli enum di sottocomandi su tipi somma e i parametri `Args` personalizzati direttamente su `fn main` non sono ancora collegati; per alberi completi di sottocomandi e dispatch personalizzato, costruisci le specifiche con `AppBuilder` e registra handler che ricevono `&HandlerContext`.
:::

`core.cli.derive` definisce gli helper di lowering (`FieldKindHint`,
`flag_from_meta`, `arg_from_meta`, `handler_ref`) destinati alla sintassi ad
attributi mostrata in `core/cli/derive_example.vr`:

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

## Regole di parsing e combinatori (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>`
consuma `argv[0]` come nome del binario e analizza le opzioni in stile GNU
getopt:

- Opzioni lunghe: `--flag value`, `--flag=value` (solo il primo `=` separa nome
  e valore, quindi `--mode=λ=x` produce `λ=x` e `--mode=` produce `""`) e
  `--no-flag` per i flag marcati `.negatable()`.
- Opzioni corte: `-f value`, `-fvalue` (valore attaccato) e interruttori
  raggruppati `-abc` (ciascuno con arietà `Exactly(0)`).
- Cortocircuiti integrati: `--help` / `-h` (a meno che `disable_help_flag`) e
  `--version` / `-V` (a meno che `disable_version_flag`).
- Sentinelle: `--` termina il parsing delle opzioni (i token successivi
  vengono catturati in `ParseOutcome`, leggibili tramite
  `trailing(&self) -> &List<Text>`, insieme a
  `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` e
  `version_requested(&self) -> Bool`), il `-` isolato viene trattato come
  posizionale e `-1` viene trattato come posizionale quando
  `allow_negative_numbers` è abilitato.

### Superficie dei combinatori {#combinator-surface}

`Parser<A>` opera su una slice in prestito `tokens: &[Text]` a partire
dall'indice `at` (`0` per `main(args)` oppure `1` per saltare `argv[0]` da
`env.args()`):

| Variante `ParseStep<A>` | Significato |
| --- | --- |
| `Matched { value, next }` | Riuscito; continua il parsing all'indice `next` (che può essere uguale a `tokens.len()`) |
| `Mismatch(error)` | Ha declinato l'input ad `at`; un altro combinatore può tentare `at` |
| `Failed(error)` | Errore di parsing confermato (ad esempio, un flag lungo corrispondente privo del proprio valore o un indice fuori limite) |

Combinatori integrati: `arg(ArgSpec) -> ArgParser`,
`flag(FlagSpec) -> FlagParser`,
`optional<A, P>(inner: P) -> OptionalParser<A, P>` e
`many<A, P>(inner: P) -> ManyParser<A, P>`. Ogni iterazione di `many` deve
avanzare `next > cursor`; corrispondenze senza avanzamento restituiscono
`ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`)
definisce la forma del descrittore del trasformatore.

## Protocolli per argomenti tipizzati (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protocollo / Tipo | Contratto |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` e `fn arg_kind() -> ArgKind` predefinito. Implementazioni integrate: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Alfabeto fisso di stringhe: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Enum per segnaposto e suggerimenti di completamento (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) con `placeholder(&self) -> Text` e `tag(&self) -> Text`. |

## Modello degli errori e codici di uscita (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (implementa `Display` e `Debug`) trasporta un `ParseErrorKind`, `field` e `value` opzionali, un
riepilogo leggibile tramite `message(&self) -> &Text`, suggerimenti ordinati
`diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`,
`ValidRange`, `SeeHelp`, `Note`, ciascuno con `to_text()`) ed
`exit_code(&self) -> ExitCode`. Flag sconosciuti e sottocomandi sconosciuti
allegano automaticamente suggerimenti Levenshtein did-you-mean.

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

### `ExitCode` (allineamento a `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (implementa `Display` e `Debug`) mappa ciascuna variante al proprio stato di uscita
POSIX tramite `ExitCode.code(&self) -> Int`. Gli helper di comodo `ExitCode.ok()`, `ExitCode.usage()` ed
`ExitCode.fail()` costruiscono inoltre `Ok`, `Usage` e `GenericError`; gli stati
arbitrari usano `ExitCode.Custom(n)` o `core.base.env.exit(n)`.

| Variante | Codice | Significato |
| --- | ---: | --- |
| `Ok` | 0 | Successo |
| `GenericError` | 1 | Errore generico |
| `Usage` | 2 | Argomenti errati o errore di parsing |
| `DataErr` | 65 | Dati di input non validi o raffinamento fallito |
| `NoInput` | 66 | File di input illeggibile |
| `NoUser` | 67 | Destinatario sconosciuto |
| `NoHost` | 68 | Host sconosciuto |
| `Unavailable` | 69 | Servizio non disponibile |
| `Software` | 70 | Errore software interno |
| `OsErr` | 71 | Errore a livello di sistema operativo |
| `CantCreate` | 73 | Impossibile creare l'output |
| `IoErr` | 74 | Errore I/O generico |
| `TempFail` | 75 | Errore temporaneo (riprovabile) |
| `NoPerm` | 77 | Permesso negato |
| `ConfigErr` | 78 | Errore di configurazione |
| `SigInt` | 130 | Interrotto (`Ctrl-C`) |
| `SigTerm` | 143 | Terminato |
| `Custom(Int)` | *n* | Codice di uscita personalizzato |

`ParseErrorKind` fornisce 13 varianti (`UnknownFlag`, `UnknownSubcommand`,
`MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`,
`TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`,
`RequiresMissing`, `NotATty`, `InternalError`) con `to_exit(&self) -> ExitCode`
e `tag(&self) -> Text`.

## Contesto, flag persistenti e hook del ciclo di vita (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Tipo | API | Scopo |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Metadati globali dell'applicazione per TTY, colori e identità |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Istantanea materializzata di tutti i flag `persistent` catturati lungo il percorso del comando attivo |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Decisione di controllo dell'hook del ciclo di vita (`HookAbort` trasporta il codice di uscita) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Tipo funzione per hook |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Catene ordinate di hook del ciclo di vita (si fermano al primo esito diverso da `HookContinue`) |

## Input tracciati come tainted (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` avvolge l'input CLI non fidato con un'etichetta di provenienza
`origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`,
`into_unchecked(self) -> T`). Poiché `Tainted<Text>` non implementa
`core.shell.escape.ShellEscape`, passarlo direttamente in `sh#"..."` costituisce
un errore di tipo finché non viene sanificato:

| Metodo su `Tainted<Text>` | Tipo di ritorno | Comportamento |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Accetta solo byte in `[A-Za-z0-9._/:=-]` (nessun metacarattere shell o spazio); restituisce altrimenti `Result.Err` indicando `origin` |
| `quote_shell(self)` | `Text` | Racchiude la stringa tra apici singoli POSIX, eseguendo l'escape di `'` incorporati come `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Accetta solo byte in `[A-Za-z0-9._/-]`; rifiuta gli altri caratteri con `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Risoluzione della configurazione (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` risolve i valori dei flag attraverso livelli di precedenza
ordinati con tracciamento della provenienza per ogni chiave:

| Tipo | API / Varianti | Scopo |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Livello di risoluzione (`EnvSource` usa `FlagSpec.env_fallback` oppure deriva `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Percorso statico o calcolato pigramente del file di configurazione |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Etichetta di provenienza per un valore risolto |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Valore abbinato alla propria sorgente vincente |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Tabella di lookup risolta indicizzata per `config_path` (o nome lungo del flag) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Attraversa le sorgenti in ordine di priorità lungo `outcome.command_path` |

:::note{title="Stato di FileSource"}
`ConfigSource.FileSource` è accettato in una catena `ConfigResolver`, ma
attualmente restituisce `Maybe.None` senza leggere file da disco. `CliSource`,
`EnvSource` e `DefaultSource` risolvono valori dal vivo.
:::

## Completamenti, pagine man e schema JSON {#completions-man-pages-and-json-schema}

### Completamenti shell (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` emette script di completamento
per sei shell target: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`,
`Shell.PowerShell`, `Shell.Nushell` e `Shell.Elvish` (ciascuna supporta
`shell.name() -> Text`).

### Pagine man (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` emette un documento
groff/troff con sezioni `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`,
`COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` e `AUTHOR`. `Section`
copre `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3),
`SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) e `SystemAdmin`
(8), con `section.number() -> Int`.

### Schema JSON (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` produce JSON formattato includendo `name`, `about`,
`version`, `author`, `long_about`, `aliases`, `args`, `flags` (con arietà, tipo,
flag persistent/counter/repeated/negatable, raffinamenti e fallback d'ambiente),
`groups`, `subcommands` e `hidden`. `render_compact(&spec) -> Text` emette un
oggetto riepilogativo su una sola riga.

## Frontmatter inline degli script (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>`
estrae blocchi di metadati dopo un eventuale shebang `#!`, supportando sia i
blocchi `//! ---` ... `//! ---` sia i blocchi `// /// script` ... `// ///`.

| Tipo | Campi / Varianti | Note |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` o `verum`), `requires_cogs: List<Text>` (`requires-cogs` o `dependencies`), `extras: Map<Text, Text>`; costruttore `Frontmatter.empty()` | Sottoinsieme piatto chiave/valore e array di stringhe (non è un parser TOML generico) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; metodo `to_text(&self) -> Text` | Implementa `Display`, `Debug`, `PartialEq` ed `Eq`; restituito in caso di marcatori mancanti, righe malformate o chiavi duplicate |

## Host REPL interattivo (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` trasforma qualsiasi `App` in una shell interattiva a riga che
riutilizza `CommandSpec` e il registro degli handler dell'applicazione:

| Elemento | Firma / Varianti | Scopo |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, più i getter `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Configurazione della sessione (valori predefiniti: prompt `"<app_name>> "`, cronologia abilitata con limite `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Buffer della cronologia in sessione |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Classificazione di una riga di input grezza |
| `classify` | `fn(line: &Text) -> LineAction` | Riconosce `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h`, oppure inoltra l'argv tokenizzato |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Suddivide i token separati da spazi rispettando gli intervalli tra doppi apici `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Legge righe da stdin, effettua il dispatch tramite `app.try_run` e restituisce l'ultimo `ExitCode` dell'handler |

## Validazione dei raffinamenti (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` abbina i metadati `RefinementHandle` ai validatori a
runtime (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Elemento | Firma | Comportamento |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Mappa nomi di campo/flag alle funzioni predicato a runtime |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Cerca `field_name` quando è presente un raffinamento e mappa i fallimenti a `ParseError.refinement_failed` (lascia passare se nessun predicato è registrato) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Verifica il parsing intero e l'intervallo chiuso `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Verifica il parsing float e l'intervallo chiuso `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Verifica `v.len()` entro `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Verifica l'appartenenza esatta a `values` |

## Verifica statica della grammatica (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` fornisce due livelli complementari di verifica dell'albero dei
comandi supportati da un risolutore SAT DPLL proposizionale autonomo. Tutti i
controlli restituiscono un `VerificationReport` il cui `is_clean(&self) -> Bool`
riporta se è stato registrato alcun rilievo `Severity.Error`, e il cui
`to_text(&self) -> Text` rende percorsi quali
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Verifica strutturale (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` attraversa la
radice e tutti i sottocomandi in ordine di dichiarazione, verificando:

- Nessun nome lungo di flag duplicato all'interno di un comando.
- Nessuna lettera corta di flag duplicata all'interno di un comando.
- Ogni membro di `ArgGroup` nomina un flag lungo esistente.
- Nessun flag obbligatorio è direttamente in `conflicts_with` con un altro
  flag obbligatorio.

Tipi: `Severity` (`Error`, `Warning`, `Info`), `Finding` (getter
`severity(&self) -> &Severity`, `where_(&self) -> &Text`,
`message(&self) -> &Text`), `VerificationReport` (`empty()`,
`findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Risolutore SAT proposizionale (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

Un `BoolFormula` possiede i propri operandi (`True`, `False`, `Var(Text)`,
`Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`,
`Iff { left, right }`). I valutatori prendono in prestito `&BoolFormula`, quindi
lo stesso albero di formula può essere interrogato ripetutamente. Sotto
un'assegnazione parziale, `evaluate(&formula, &assignment) -> EvalResult`
restituisce `EvalResult.Unknown` ogni volta che un operando necessario per
determinare il risultato non è assegnato.

| Gruppo | Funzioni |
| --- | --- |
| Costruttori | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Helper di cardinalità | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Risoluzione e ispezione | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Coerenza dei vincoli (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` codifica flag obbligatori, vincoli `ArgGroup`,
implicazioni `requires` ed esclusioni `conflicts_with` in una formula
proposizionale e verifica le varianti `Property` selezionate lungo l'albero dei
comandi:

| Elemento | Significato |
| --- | --- |
| `Property.CoherentGrammar` | Almeno un'invocazione valida soddisfa tutti i vincoli di flag e gruppi |
| `Property.MutexCoverage` | Ogni gruppo `GroupKind.Exclusive` vieta l'attivazione simultanea di qualsiasi coppia dei suoi membri |
| `Property.RequiredReachable` | Ogni flag obbligatorio può essere vero in almeno un'invocazione valida |
| `Property.RequiredNoConflict` | Nessuna catena transitiva `requires` / `conflicts_with` rende i flag obbligatori congiuntamente insoddisfacibili |
| `all_properties()` | Restituisce una `List<Property>` contenente tutte e quattro le proprietà |
| `verify_smt(&cmd, &properties)` | Esegue i controlli SAT richiesti sull'albero dei comandi |
| `verify_smt_all(&cmd)` | Esegue tutte e quattro le proprietà |
| `verify_full(&cmd, &properties)` | Compone la verifica strutturale `verify(&cmd)` seguita da `verify_smt(&cmd, &properties)` |

Su macOS, l'esecuzione nativa di client di verifica profondamente annidati può
terminare prima di restituire un report; esegui le suite di verifica
nell'interprete quando validi alberi annidati di grandi dimensioni.

## Integrazione dei permessi (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` definisce capability `Permission` a grana grossa
(`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`,
`NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`,
ciascuna con `.name() -> Text`), un contenitore `PermissionPolicy`
(`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`) e
`check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` restituisce `Result.Err(ParseError)` nominando il primo
permesso mancante; le applicazioni che mappano i rifiuti direttamente a un codice
di uscita del processo usano `ExitCode.NoPerm` (`77`). Per il sandboxing degli
script imposto da CLI tramite `--allow=<scope>[=<targets>]` e `--deny-all`, vedi
[Permessi in modalità script](../getting-started/script-mode.md).

## Registro dei plugin e sottocomandi esterni (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` fornisce due meccanismi espliciti:

- **Manifest di plugin in-process:** `PluginManifest.new(name, version)`
  contiene i metadati del plugin e i sottocomandi `CommandSpec` contribuiti;
  `PluginRegistry.new()`, `.install(manifest)`, `.count()` e
  `.attach_to(&mut root_spec)` fondono tali sottocomandi in una specifica
  radice. Non esiste alcuna `discover()` automatica su cog o filesystem.
- **Ricerca del percorso per sottocomandi esterni:**
  `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` suddivide
  `$PATH` (su `:` in Unix, `;` in Windows) e formatta
  `<dir>/<app_name>-<subcmd>`. Attualmente restituisce il primo percorso
  candidato non vuoto costruito da `$PATH` senza verificare l'esistenza del file
  o i permessi di esecuzione su disco — i chiamanti dovrebbero verificare il
  percorso restituito con `core.io.fs` prima di avviare il processo.

## Helper di testing (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` fornisce parsing in-process di argv, fuzzing e confronto di
snapshot (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`,
`SimResult`, `ArgvFuzzCallback`):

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

Usa `snapshot_help(&spec, &expected)` o
`snapshot_text(&actual, &expected, &label)` per confrontare l'output reso di
guida, completamento o pagina man con una stringa attesa.

## Stato {#status}

| Sottomodulo | Stato | Suite di conformità |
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

## Voci correlate {#see-also}

- [Modalità script](../getting-started/script-mode.md) — script a file singolo adatti a shebang con permessi nel frontmatter.
- [`core.shell`](./shell.md) — scripting shell tipizzato, pipeline di comandi ed helper `core.shell.script`.
- [`core.term`](./term.md) — stilizzazione del terminale, la base per l'output adattivo di `core.cli.help`.
- [Ricettario: costruire uno strumento CLI](../cookbook/cli-tool.md) — esempio pratico completo.
