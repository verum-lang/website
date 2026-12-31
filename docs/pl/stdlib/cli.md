---
sidebar_position: 30
title: "core.cli — deklaratywny framework CLI"
description: "Twórz narzędzia wiersza poleceń na sposób Verum: typowane protokoły argumentów (FromArg / ValueEnum), płynny budowniczy AppBuilder, parser kombinatorowy, ustrukturyzowana diagnostyka, kody wyjścia zgodne z sysexits, uzupełnienia powłoki, strony podręcznika man, schemat JSON, rozwiązywanie konfiguracji, śledzenie skażenia danych (taint tracking), host REPL oraz weryfikacja gramatyki metodami SAT i strukturalnymi."
status: partial
status_detail: "Testy zgodności w interpreterze przechodzą w zestawach podmodułów w core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types i verify). Derywacje @command na typach rekordowych generują __cli_spec_for_<TypeName>, natomiast podpolecenia na typach sumacyjnych oraz wczytywanie z dysku dla ConfigSource.FileSource pozostają niezaimplementowane; przekazywanie zdefiniowanych przez użytkownika wskaźników funkcji do App.register napotyka obecnie międzymodułowe sprawdzenie ograniczenia sync-callable (handlery zdefiniowane w archiwum, takie jak core.cli.example.build_demo_app, są rozsyłane normalnie), a parytet natywnego AOT jest śledzony osobno."
slug: "/pl/docs/stdlib/cli"
locale: "pl"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — deklaratywny framework CLI {#core-cli-declarative-cli-framework}

**Warstwa:** Ring 5 (`domain`) · **Import:** `mount core.cli.*;` lub `mount core.cli.prelude.*;`

`core.cli` to zestaw narzędzi biblioteki standardowej Verum do budowania interfejsów wiersza poleceń. Modeluje CLI jako drzewo `CommandSpec` o typowanych wartościach — argumenty, flagi, podpolecenia, grupy relacyjne, uściślenia, wartości zapasowe ze zmiennych środowiskowych oraz przykłady — z którego z jednej definicji wyprowadza się parsowanie, adaptacyjne renderowanie pomocy, uzupełnienia powłoki, strony `man(1)`, eksport schematu JSON, rozsyłanie w REPL oraz statyczną weryfikację gramatyki.

Wybierz `core.cli`, gdy budujesz narzędzia z wieloma flagami lub podpoleceniami, które korzystają z typowanych specyfikacji, generowanej pomocy/uzupełnień/stron man i weryfikacji gramatyki. W przypadku lekkich jednoplikowych skryptów automatyzacji, które badają tylko pozycyjne `args()` lub uruchamiają procesy zewnętrzne, preferuj [`core.shell.script`](./shell.md#script).

### Wybór stylu API {#choosing-an-api-style}

| Podejście | Moduł / Funkcja | Najlepsze zastosowanie |
|---|---|---|
| **Płynny `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | Produkcyjne narzędzia CLI z wieloma podpoleceniami, pełną pomocą, uzupełnieniami, stronami man i schematem JSON |
| **Derywacja `@command` na typach rekordowych** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Generowanie `CommandSpec` bezpośrednio z typowanego rekordu flag/argumentów |
| **Parser kombinatorowy** | `core.cli.parser` | Własne gramatyki argumentów lub osadzanie parsowania flag bez dyspozycji `App` |
| **Lekki skrypt powłoki** | [`core.shell.script`](./shell.md#script) | Jednoplikowe skrypty DevOps/automatyzacji odczytujące `args()` i wywołujące narzędzia |

## Szybki start {#quick-start}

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

    // Opcjonalnie: wyeksportuj czytelny maszynowo opis JSON specyfikacji.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Sparsuj argv i sprawdź przechwycone wartości za pomocą akcesorów ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Lub rozsyłaj przez App (w samodzielnym pliku wykonywalnym użyj app.run_or_exit()).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Układ modułów {#module-layout}

`mount core.cli.*;` reeksportuje podstawowe symbole specyfikacji, protokołów, błędów, parsera, pomocy, budowniczego oraz środowiska uruchomieniowego (`CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` udostępnia ten sam zestaw do codziennej pracy (z wyłączeniem `DeprecationNote`, `ParseOutcome` oraz `parse_argv`) jako wyselekcjonowane preludium skryptowe.

| Podmoduł | Główna powierzchnia |
| --- | --- |
| `core.cli.prelude` | Wyselekcjonowane reeksporty specyfikacji, typów, błędów, budowniczego, środowiska uruchomieniowego i pomocy |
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
| `core.cli.manpage` | `Section`, `render` (emiter groff/troff `man(1)`–`man(8)`) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (metadane `//! ---` oraz `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, konstruktory, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Uruchamialne przykłady specyfikacji i rozsyłania CLI |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Model mentalny i argumenty punktu wejścia {#mental-model-and-entry-point-arguments}

Program CLI to drzewo węzłów `CommandSpec`. Każde polecenie deklaruje argumenty pozycyjne (`ArgSpec`), opcje nazwane (`FlagSpec`), podpolecenia podrzędne (`CommandSpec`), relacyjne grupy flag (`ArgGroup`), przykłady użycia (`Example`), ustawienia (`CommandSettings`) oraz odwołanie do procedury obsługi (`HandlerRef`).

### Odczytywanie argumentów w `main` {#reading-arguments-in-main}

W interpreterze oraz natywnych plikach wykonywalnych na macOS `fn main()` może odczytać `core.base.env.args()`, którego pierwszym elementem (`args[0]`) jest nazwa programu.

Na obu celach `fn main(args: List<Text>) -> Int` otrzymuje posiadaną na własność listę argumentów użytkownika w kolejności, w której pierwszym argumentem użytkownika jest `args[0]`. Nieprzekazanie żadnych argumentów daje pustą listę; pusty ciąg znaków nadal liczy się jako jeden argument; zwrócony `Int` ustawia kod wyjścia procesu.

Natywny plik wykonywalny na macOS odrzuca niepoprawny UTF-8 przed wywołaniem `main(args)`. Natywne kompilacje dla Windows odrzucają sygnaturę `fn main(args: List<Text>) -> Int`, ponieważ kod startowy nie dostarcza tej listy — na Windows użyj `fn main()`.

## Model specyfikacji (`core.cli.spec`) {#specification-model-core-cli-spec}

### Podstawowe deskryptory i arność {#core-descriptors-and-arity}

| Typ | Konstruktory / Warianty | Przeznaczenie |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Deskryptor polecenia głównego lub podpolecenia o semantyce wartościowej |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Specyfikacja argumentu pozycyjnego |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + modyfikatory `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Deskryptor nazwanej opcji `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; funkcje pomocnicze `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Liczba tokenów argv pochłanianych przez argument lub flagę |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Nazwane ograniczenie relacyjne nad zbiorem długich nazw flag |
| `GroupKind` | `Exclusive` (co najwyżej jedna), `Required` (dokładnie jedna), `RequiredAll` (wszystkie wymagane), `OptionalAll` (wszystkie albo żadna) | Semantyka ograniczenia relacyjnego |
| `Example` | `Example.new(command, description)` | Przykład użycia renderowany w pomocy i na stronach man |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Metadane wycofania dla poleceń |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Symboliczne odwołanie do handlera rozwiązywane przez `HandlerRegistry` |
| `RefinementHandle` | Niesie czytelny dla człowieka predykat `expression` oraz opcjonalne wskazówki `lower` i `upper` | Łączy pola specyfikacji z wyjściem pomocy i modułem `core.cli.refinement` |

### Wyliczenia ustawień i polityk {#settings-and-policy-enums}

| Typ | Warianty / Pola | Rola |
| --- | --- | --- |
| `CommandSettings` | Prywatne/wewnętrzne flagi parsera i pomocy (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style` itd.; utwórz przez `CommandSettings.default()`) | Zachowanie parsera i pomocy na poziomie polecenia (`Default` zapewnia standardowe ustawienia; typy rekordowe i wyliczeniowe z `spec.vr` wyprowadzają `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Polityka stylowania ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Format wyjścia diagnostycznego |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Styl separatora podpoleceń |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Konwencja drzewa poleceń najwyższego poziomu |
| `InteractivePolicy` | `Never`, `OnTty` (domyślnie), `Always` | Polityka interaktywnego pytania, gdy brakuje wymaganego gniazda |
| `CompletionSource` | `NoCompletion` (domyślnie), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Źródło podpowiedzi wartości dla generatorów uzupełnień powłoki |

## API budowniczego (`core.cli.builder`) i środowisko uruchomieniowe (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` oraz `FlagBuilder` budują płynnie wartości `CommandSpec`, `ArgSpec` i `FlagSpec`. `AppBuilder.new(name, about)` przyjmuje łącznie nazwę polecenia i jednowierszowy opis; `FlagBuilder.switch` vs `FlagBuilder.value` wybiera arność przełącznika lub opcji z wartością w chwili konstrukcji.

| Budowniczy | Metody łańcuchowe | Finalizator |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Rozsyłanie za pomocą `App` i `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` opakowuje `CommandSpec` z pustym `HandlerRegistry` i domyślnym `HelpStyle`:

- `.register(name: Text, h: CliHandler) -> App` wiąże `CliHandler` (`fn(&HandlerContext) -> ExitCode`) z `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` nadpisuje renderowanie pomocy (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` parsuje `argv` (gdzie `argv[0]` to nazwa pliku binarnego), obsługuje skróty `--help`/`-h` oraz `--version`/`-V`, stosuje wartości `env_fallback` dla niepodanych flag wzdłuż dopasowanej ścieżki polecenia, przeprowadza walidację i wywołuje dopasowany handler bez zamykania procesu.
- `.run_or_exit() -> !` odczytuje `core.base.env.args()`, uruchamia `try_run`, wypisuje błędy na stderr i wywołuje `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` to funkcja pomocnicza najwyższego poziomu dla skryptów jednopoleceniowych, których specyfikacja główna wiąże `HandlerRef.NamedHandler("root")`.

Wewnątrz handlera `HandlerContext` udostępnia:

| Metoda | Sygnatura | Zachowanie |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Pożycza przechwycony rekord flagi (`CapturedFlag` udostępnia `values(&self) -> &List<Text>` oraz `occurrences(&self) -> Int`; `CapturedArg` udostępnia `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true`, gdy `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Pierwsza przechwycona wartość dla `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Pierwsza przechwycona wartość dla argumentu pozycyjnego `name` |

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

// Tryb testowy: parsuje przygotowane argv bez kończenia procesu.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Eksport schematu JSON ze specyfikacji (`render` lub `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` konstruuje flagę o wymaganej arności (`Arity.Exact(1)`). Wywołaj `.arity(Arity.optional())`, gdy flaga przyjmująca wartość może zostać pominięta w `argv`, w tym w przypadku opcjonalnych członków grupy `ArgGroup.exclusive(...)`.

## API deklaratywne — makro `@command` {#declarative-api-command-derive}

:::caution{title="Status obniżania atrybutu deklaratywnego"}
`@command` jest podpięte w przebiegu `DeriveCommand` kompilatora dla **typów rekordowych** i generuje fabrykę `__cli_spec_for_<TypeName>() -> CommandSpec`. Warianty podpoleceń w typach sumarycznych oraz własne parametry `Args` bezpośrednio w `fn main` nie są jeszcze podpięte; dla pełnych drzew podpoleceń i własnego rozsyłania buduj specyfikacje za pomocą `AppBuilder` i rejestruj handlery przyjmujące `&HandlerContext`.
:::

`core.cli.derive` definiuje helpery obniżania (`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`) przeznaczone dla składni atrybutów pokazanej w `core/cli/derive_example.vr`:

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

## Reguły parsowania i kombinatory (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` pobiera `argv[0]` jako nazwę pliku wykonywalnego i parsuje opcje w stylu GNU getopt:

- Opcje długie: `--flag value`, `--flag=value` (tylko pierwszy znak `=` rozdziela nazwę i wartość, więc `--mode=λ=x` daje `λ=x`, a `--mode=` daje `""`) oraz `--no-flag` dla flag oznaczonych `.negatable()`.
- Opcje krótkie: `-f value`, `-fvalue` (wartość doklejona) oraz łączone przełączniki `-abc` (każdy o arności `Exactly(0)`).
- Wbudowane krótkie ścieżki: `--help` / `-h` (o ile nie ustawiono `disable_help_flag`) oraz `--version` / `-V` (o ile nie ustawiono `disable_version_flag`).
- Znaczniki specjalne: `--` kończy parsowanie opcji (kolejne tokeny są przechwytywane w `ParseOutcome`, możliwe do odczytania przez `trailing(&self) -> &List<Text>`, obok `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` oraz `version_requested(&self) -> Bool`), goły `-` jest traktowany jako argument pozycyjny, a `-1` jest traktowany jako argument pozycyjny, gdy włączone jest `allow_negative_numbers`.

### Powierzchnia kombinatorowa {#combinator-surface}

`Parser<A>` działa na pożyczonym wycinku `tokens: &[Text]`, zaczynając od indeksu `at` (`0` dla `main(args)` lub `1`, aby pominąć `argv[0]` z `env.args()`):

| Wariant `ParseStep<A>` | Znaczenie |
| --- | --- |
| `Matched { value, next }` | Sukces; kontynuuj parsowanie od indeksu `next` (który może być równy `tokens.len()`) |
| `Mismatch(error)` | Odrzucono wejście na pozycji `at`; inny kombinator może spróbować od `at` |
| `Failed(error)` | Zatwierdzony błąd parsowania (np. pasująca długa flaga bez wartości lub indeks poza zakresem) |

Wbudowane kombinatory: `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>` oraz `many<A, P>(inner: P) -> ManyParser<A, P>`. Każda iteracja `many` musi przesunąć kursor `next > cursor`; dopasowanie o zerowym postępie zwraca `ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`) definiuje kształt deskryptora transformatora.

## Typowane protokoły argumentów (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protokół / Typ | Kontrakt |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` oraz domyślne `fn arg_kind() -> ArgKind`. Wbudowane implementacje: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Stały alfabet tekstowy: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Wyliczenie symboli zastępczych i wskazówek uzupełniania (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) z metodami `placeholder(&self) -> Text` i `tag(&self) -> Text`. |

## Model błędów i kody wyjścia (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (implementuje `Display` i `Debug`) niesie `ParseErrorKind`, opcjonalne `field` i `value`, podsumowanie dla człowieka przez `message(&self) -> &Text`, uporządkowane wskazówki `diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, z których każda implementuje `to_text()`) oraz `exit_code(&self) -> ExitCode`. Nieznane flagi i nieznane podpolecenia automatycznie dołączają sugestie „czy chodziło o” oparte na odległości Levenshteina.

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

### `ExitCode` (zgodność z `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (implementuje `Display` i `Debug`) mapuje każdy wariant na jego kod wyjścia POSIX poprzez `ExitCode.code(&self) -> Int`. Wygodne konstruktory pomocnicze `ExitCode.ok()`, `ExitCode.usage()` i `ExitCode.fail()` tworzą odpowiednio `Ok`, `Usage` oraz `GenericError`; dowolne kody używają `ExitCode.Custom(n)` lub `core.base.env.exit(n)`.

| Wariant | Kod | Znaczenie |
| --- | ---: | --- |
| `Ok` | 0 | Sukces |
| `GenericError` | 1 | Błąd ogólny |
| `Usage` | 2 | Błędne `argv` lub błąd parsowania |
| `DataErr` | 65 | Nieprawidłowe dane wejściowe lub niespełnione uściślenie |
| `NoInput` | 66 | Nie można odczytać pliku wejściowego |
| `NoUser` | 67 | Nieznany adresat |
| `NoHost` | 68 | Nieznany host |
| `Unavailable` | 69 | Usługa niedostępna |
| `Software` | 70 | Wewnętrzny błąd oprogramowania |
| `OsErr` | 71 | Błąd na poziomie systemu operacyjnego |
| `CantCreate` | 73 | Nie można utworzyć pliku wyjściowego |
| `IoErr` | 74 | Ogólny błąd I/O |
| `TempFail` | 75 | Błąd tymczasowy (można ponowić) |
| `NoPerm` | 77 | Odmowa dostępu |
| `ConfigErr` | 78 | Błąd konfiguracji |
| `SigInt` | 130 | Przerwano (`Ctrl-C`) |
| `SigTerm` | 143 | Zakończono sygnałem |
| `Custom(Int)` | *n* | Niestandardowy kod wyjścia |

`ParseErrorKind` udostępnia 13 wariantów (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`) wraz z `to_exit(&self) -> ExitCode` oraz `tag(&self) -> Text`.

## Kontekst, flagi trwałe i punkty zaczepienia cyklu życia (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Typ | API | Przeznaczenie |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Ogólnoaplikacyjne metadane TTY, kolorów i tożsamości |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Zmaterializowana migawka wszystkich flag `persistent` przechwyconych wzdłuż aktywnej ścieżki polecenia |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Decyzja sterująca punktu zaczepienia cyklu życia (`HookAbort` niesie kod wyjścia) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Typ funkcji punktu zaczepienia |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Uporządkowane łańcuchy punktów zaczepienia cyklu życia (zatrzymują się na pierwszym wyniku innym niż `HookContinue`) |

## Śledzenie skażenia danych wejściowych (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` opakowuje niezaufane wejście CLI znacznikiem pochodzenia `origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). Ponieważ `Tainted<Text>` nie implementuje `core.shell.escape.ShellEscape`, przekazanie go bezpośrednio do `sh#"..."` stanowi błąd typów aż do czasu oczyszczenia:

| Metoda na `Tainted<Text>` | Typ zwracany | Zachowanie |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Akceptuje wyłącznie bajty z `[A-Za-z0-9._/:=-]` (bez metaznaków powłoki ani białych znaków); w przeciwnym razie zwraca `Result.Err` wskazujący `origin` |
| `quote_shell(self)` | `Text` | Otacza napis pojedynczymi cudzysłowami POSIX, eskapując osadzone `'` jako `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Akceptuje wyłącznie bajty z `[A-Za-z0-9._/-]`; pozostałe znaki odrzuca przez `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Rozwiązywanie konfiguracji (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` rozwiązuje wartości flag w uporządkowanych warstwach pierwszeństwa ze śledzeniem pochodzenia dla każdego klucza:

| Typ | API / Warianty | Przeznaczenie |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Warstwa rozwiązywania (`EnvSource` używa `FlagSpec.env_fallback` lub wyprowadza `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Statyczna lub leniwie obliczana ścieżka pliku konfiguracyjnego |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Znacznik pochodzenia rozwiązanej wartości |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Wartość połączona ze zwycięskim źródłem |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Rozwiązana tablica wyszukiwania indeksowana przez `config_path` (lub długą nazwę flagi) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Przechodzi źródła w kolejności priorytetów wzdłuż `outcome.command_path` |

:::note{title="Status FileSource"}
`ConfigSource.FileSource` jest akceptowane w łańcuchu `ConfigResolver`, lecz obecnie zwraca `Maybe.None` bez odczytu plików z dysku. `CliSource`, `EnvSource` oraz `DefaultSource` rozwiązują bieżące wartości.
:::

## Uzupełnienia, strony podręcznika man i schemat JSON {#completions-man-pages-and-json-schema}

### Uzupełnienia powłoki (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` emituje skrypty uzupełnień dla sześciu docelowych powłok: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell` oraz `Shell.Elvish` (każdy wariant udostępnia `shell.name() -> Text`).

### Strony podręcznika man (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` emituje dokument groff/troff z sekcjami `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` i `AUTHOR`. `Section` obejmuje `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) oraz `SystemAdmin` (8), z metodą `section.number() -> Int`.

### Schemat JSON (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` generuje sformatowany JSON zawierający `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (z arnością, rodzajem, flagami persistent/counter/repeated/negatable, uściśleniami oraz wartościami zapasowymi ze środowiska), `groups`, `subcommands` i `hidden`. `render_compact(&spec) -> Text` emituje jednowierszowy obiekt podsumowujący.

## Metadane wbudowanych skryptów (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` wyodrębnia bloki metadanych po opcjonalnym nagłówku `#!`, obsługując zarówno bloki `//! ---` ... `//! ---`, jak i `// /// script` ... `// ///`.

| Typ | Pola / Warianty | Uwagi |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` lub `verum`), `requires_cogs: List<Text>` (`requires-cogs` lub `dependencies`), `extras: Map<Text, Text>`; konstruktor `Frontmatter.empty()` | Płaski podzbiór klucz/wartość oraz tablic tekstowych (nie jest ogólnym parserem TOML) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; metoda `to_text(&self) -> Text` | Implementuje `Display`, `Debug`, `PartialEq` i `Eq`; zwracany przy braku znaczników, błędnych wierszach lub zduplikowanych kluczach |

## Interaktywny host REPL (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` zamienia dowolne `App` w wierszową powłokę interaktywną, która ponownie wykorzystuje `CommandSpec` oraz rejestr handlerów aplikacji:

| Element | Sygnatura / Warianty | Przeznaczenie |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, plus gettery `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Konfiguracja sesji (domyślnie: znak zachęty `"<app_name>> "`, historia włączona z limitem `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Bufor historii w ramach sesji |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Klasyfikacja surowego wiersza wejściowego |
| `classify` | `fn(line: &Text) -> LineAction` | Rozpoznaje `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h` lub przekazuje stokenizowane `argv` |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Dzieli tokeny po białych znakach z poszanowaniem fragmentów w cudzysłowach `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Czyta wiersze ze stdin, wywołuje przez `app.try_run` i zwraca ostatni `ExitCode` handlera |

## Walidacja uściśleń (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` łączy metadane `RefinementHandle` z walidatorami czasu wykonania (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Element | Sygnatura | Zachowanie |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Mapuje nazwy pól/flag na funkcje predykatów czasu wykonania |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Wyszukuje `field_name`, gdy obecne jest uściślenie, i mapuje błędy na `ParseError.refinement_failed` (przepuszcza, jeśli żaden predykat nie jest zarejestrowany) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Sprawdza parsowanie liczby całkowitej i przedział domknięty `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Sprawdza parsowanie liczby zmiennoprzecinkowej i przedział domknięty `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Sprawdza `v.len()` w przedziale `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Sprawdza dokładną przynależność do `values` |

## Statyczna weryfikacja gramatyki (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` udostępnia dwie uzupełniające się warstwy weryfikacji drzewa poleceń oparte na samodzielnym solwerze SAT DPLL dla logiki zdań. Wszystkie sprawdzenia zwracają `VerificationReport`, którego `is_clean(&self) -> Bool` informuje, czy odnotowano jakiekolwiek odkrycie o ważności `Severity.Error`, a `to_text(&self) -> Text` renderuje ścieżki takie jak `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Weryfikacja strukturalna (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` przechodzi korzeń i wszystkie podpolecenia w kolejności deklaracji, sprawdzając:

- Brak zduplikowanych długich nazw flag w obrębie polecenia.
- Brak zduplikowanych krótkich liter flag w obrębie polecenia.
- Każdego członka `ArgGroup` pod kątem istnienia długiej flagi o tej nazwie.
- Brak wymaganej flagi bezpośrednio w `conflicts_with` z inną wymaganą flagą.

Typy: `Severity` (`Error`, `Warning`, `Info`), `Finding` (gettery `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Solwer SAT dla rachunku zdań (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

`BoolFormula` posiada swoje operandy na własność (`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`). Ewaluatory pożyczają `&BoolFormula`, dzięki czemu to samo drzewo formuły można odpytywać wielokrotnie. Przy częściowym przypisaniu `evaluate(&formula, &assignment) -> EvalResult` zwraca `EvalResult.Unknown`, gdy dowolny operand potrzebny do rozstrzygnięcia wyniku pozostaje nieprzypisany.

| Grupa | Funkcje |
| --- | --- |
| Konstruktory | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Pomocniki liczności | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Rozwiązywanie i inspekcja | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Spójność ograniczeń (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` koduje wymagane flagi, ograniczenia `ArgGroup`, implikacje `requires` oraz wykluczenia `conflicts_with` do formuły zdaniowej i sprawdza wybrane warianty `Property` w całym drzewie poleceń:

| Element | Znaczenie |
| --- | --- |
| `Property.CoherentGrammar` | Co najmniej jedno poprawne wywołanie spełnia wszystkie ograniczenia flag i grup |
| `Property.MutexCoverage` | Każda grupa `GroupKind.Exclusive` zabrania jednoczesnej aktywacji dowolnej pary swoich członków |
| `Property.RequiredReachable` | Każda wymagana flaga może przyjąć wartość `true` w co najmniej jednym poprawnym wywołaniu |
| `Property.RequiredNoConflict` | Żaden przechodni łańcuch `requires` / `conflicts_with` nie czyni wymaganych flag łącznie niespełnialnymi |
| `all_properties()` | Zwraca `List<Property>` zawierającą wszystkie cztery własności |
| `verify_smt(&cmd, &properties)` | Uruchamia żądane sprawdzenia SAT w całym drzewie poleceń |
| `verify_smt_all(&cmd)` | Uruchamia wszystkie cztery własności |
| `verify_full(&cmd, &properties)` | Łączy strukturalne `verify(&cmd)` z następującym po nim `verify_smt(&cmd, &properties)` |

W systemie macOS natywne wykonanie głęboko zagnieżdżonych klientów weryfikacji może zakończyć się przed zwróceniem raportu; przy walidacji dużych zagnieżdżonych drzew uruchamiaj zestawy weryfikacyjne w interpreterze.

## Integracja uprawnień (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` definiuje gruboziarniste uprawnienia `Permission` (`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, każde z metodą `.name() -> Text`), kontener `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`) oraz `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` zwraca `Result.Err(ParseError)` wskazujący pierwsze brakujące uprawnienie; aplikacje mapujące odmowy bezpośrednio na kod wyjścia procesu używają `ExitCode.NoPerm` (`77`). Informacje o piaskownicy skryptów wymuszanej przez CLI przez `--allow=<scope>[=<targets>]` i `--deny-all` znajdują się w [Trybie skryptowym](../getting-started/script-mode.md).

## Rejestr wtyczek i zewnętrzne podpolecenia (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` udostępnia dwa jawne mechanizmy:

- **Wewnątrzprocesowe manifesty wtyczek:** `PluginManifest.new(name, version)` przechowuje metadane wtyczki i wnoszone podpolecenia `CommandSpec`; `PluginRegistry.new()`, `.install(manifest)`, `.count()` oraz `.attach_to(&mut root_spec)` scalają te podpolecenia ze specyfikacją główną. Nie ma automatycznego odkrywania cogów ani systemu plików `discover()`.
- **Wyszukiwanie ścieżek zewnętrznych podpoleceń:** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` dzieli `$PATH` (po `:` w systemach Unix, `;` w Windows) i formatuje `<dir>/<app_name>-<subcmd>`. Obecnie zwraca pierwszą niepustą ścieżkę kandydacką skonstruowaną ze zmiennej `$PATH` bez sprawdzania istnienia pliku ani uprawnień wykonywania na dysku — przed uruchomieniem wywołujący powinni zweryfikować zwróconą ścieżkę przez `core.io.fs`.

## Pomocniki testowe (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` dostarcza parsowanie `argv` wewnątrz procesu, fuzzing oraz porównywanie migawek (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Użyj `snapshot_help(&spec, &expected)` lub `snapshot_text(&actual, &expected, &label)`, aby porównać wyrenderowaną pomoc, uzupełnienia lub stronę podręcznika man z oczekiwanym ciągiem znaków.

## Status {#status}

| Podmoduł | Status | Pakiet zgodności |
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
| `core.cli.runtime` (w tym `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## Zobacz też {#see-also}

- [Tryb skryptowy](../getting-started/script-mode.md) — jednoplikowe skrypty przyjazne dla shebang z uprawnieniami w metadanych frontmatter.
- [`core.shell`](./shell.md) — typowane skryptowanie powłoki, potoki poleceń oraz pomocniki `core.shell.script`.
- [`core.term`](./term.md) — stylowanie terminala będące podstawą adaptacyjnego wyjścia `core.cli.help`.
- [Książka kucharska: budowanie narzędzia CLI](../cookbook/cli-tool.md) — kompletny przykład od początku do końca.
