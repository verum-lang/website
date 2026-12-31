---
sidebar_position: 30
title: "core.cli — deklaratives CLI-Framework"
description: "Kommandozeilenwerkzeuge auf Verum-Art bauen: typisierte Argument-Protokolle (FromArg / ValueEnum), fließender AppBuilder, Kombinator-Parser, strukturierte Diagnosen, sysexits-konforme Exit-Codes, Shell-Vervollständigungen, Manpages, JSON-Schema, Konfigurationsauflösung, Taint-Tracking, REPL-Host sowie SAT-/strukturelle Grammatikverifikation."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen über die Submodul-Suiten in core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types und verify). Record-Typ-@command-Derives erzeugen __cli_spec_for_<TypeName>, während Sum-Typ-Unterbefehle und das Laden von Datenträgern in ConfigSource.FileSource weiterhin unimplementiert sind; das Übergeben benutzerdefinierter Funktionszeiger an App.register stößt derzeit auf die modulübergreifende Sync-Callable-Schrankenprüfung (im Archiv definierte Handler wie core.cli.example.build_demo_app werden normal verteilt), und native AOT-Parität wird separat verfolgt."
slug: "/de/docs/stdlib/cli"
locale: "de"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — deklaratives CLI-Framework {#core-cli-declarative-cli-framework}

**Schicht:** Ring 5 (`domain`) · **Mount:** `mount core.cli.*;` oder `mount core.cli.prelude.*;`

`core.cli` ist Verums Standardbibliotheks-Toolkit für den Bau von
Kommandozeilenschnittstellen. Es modelliert eine CLI als werttypisierten
`CommandSpec`-Baum — Argumente, Flags, Unterkommandos, relationale Gruppen,
Verfeinerungen, Umgebungs-Fallbacks und Beispiele — aus dem Parsing, adaptive
Hilfeausgabe, Shell-Vervollständigungen, `man(1)`-Seiten, JSON-Schema-Export,
REPL-Dispatching und statische Grammatikverifikation aus einer einzigen
Definition abgeleitet werden.

Wählen Sie `core.cli` beim Bau mehrerer Flags oder unterkommandogesteuerter
Werkzeuge, die von typisierten Spezifikationen, generierter Hilfe/Vervollständigungen/Manpages
und Grammatikverifikation profitieren. Für schlanke Ein-Datei-Automatisierungsskripte,
die lediglich positionales `args()` prüfen oder externe Prozesse ausführen,
bevorzugen Sie [`core.shell.script`](./shell.md#script).

### Auswahl des API-Stils {#choosing-an-api-style}

| Ansatz | Modul / Feature | Am besten geeignet für |
|---|---|---|
| **Fließender `AppBuilder` + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | Produktive Multi-Unterbefehl-CLIs mit vollständiger Hilfe, Vervollständigungen, Manpages und JSON-Schema |
| **`@command`-Derive auf Record-Typen** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Direktes Erzeugen einer `CommandSpec` aus einem typisierten Flag-/Argument-Record |
| **Kombinator-Parser** | `core.cli.parser` | Eigene Argumentgrammatiken oder Einbetten von Flag-Parsing ohne `App`-Dispatch |
| **Schlankes Shell-Skript** | [`core.shell.script`](./shell.md#script) | Ein-Datei-DevOps-/Automatisierungsskripte, die `args()` lesen und Werkzeuge aufrufen |

## Schnellstart {#quick-start}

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

    // Optional: maschinenlesbare JSON-Beschreibung der Spezifikation exportieren.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // argv parsen und erfasste Werte über die ParseOutcome-Zugriffsfunktionen prüfen.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Oder über App dispatchen (verwenden Sie app.run_or_exit() in einem eigenständigen Programm).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Modulstruktur {#module-layout}

`mount core.cli.*;` re-exportiert die zentralen Spezifikations-, Protokoll-,
Fehler-, Parser-, Hilfe-, Builder- und Laufzeitsymbole (`CommandSpec`, `ArgSpec`,
`FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`,
`ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`,
`CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`,
`RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`,
`ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`,
`render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`,
`HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` stellt dieselbe Teilmenge für den Alltag (ohne
`DeprecationNote`, `ParseOutcome` und `parse_argv`) als kuratiertes
Skript-Prelude bereit.

| Submodul | Primäre Oberfläche |
| --- | --- |
| `core.cli.prelude` | Kuratierte Re-Exporte von Spezifikation, Typen, Fehlern, Buildern, Laufzeit und Hilfe |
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
| `core.cli.manpage` | `Section`, `render` (groff/troff `man(1)`–`man(8)`-Emitter) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (`//! ---` und `// /// script`-Metadaten) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, Konstruktoren, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Ausführbare CLI-Spezifikations- und Dispatch-Beispiele |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Mentales Modell und Einstiegspunkt-Argumente {#mental-model-and-entry-point-arguments}

Ein CLI-Programm ist ein Baum aus `CommandSpec`-Knoten. Jedes Kommando
deklariert positionale Argumente (`ArgSpec`), benannte Optionen (`FlagSpec`),
untergeordnete Unterkommandos (`CommandSpec`), relationale Flag-Gruppen
(`ArgGroup`), Anwendungsbeispiele (`Example`), Einstellungen (`CommandSettings`)
sowie eine Handler-Referenz (`HandlerRef`).

### Argumente in `main` lesen {#reading-arguments-in-main}

Im Interpreter und in nativen macOS-Executables kann `fn main()`
`core.base.env.args()` lesen, dessen erstes Element (`args[0]`) der Programmname
ist.

Auf beiden Zielen erhält `fn main(args: List<Text>) -> Int` eine eigene Liste von
Benutzerargumenten in Reihenfolge, wobei das erste Benutzerargument `args[0]`
ist. Ohne Argumente wird eine leere Liste übergeben; eine leere Zeichenkette
zählt weiterhin als ein Argument; das zurückgegebene `Int` setzt den
Prozess-Exit-Code.

Ein natives macOS-Executable weist ungültiges UTF-8 vor dem Aufruf von
`main(args)` zurück. Native Windows-Builds lehnen die Signatur
`fn main(args: List<Text>) -> Int` ab, da der Startcode die Liste nicht
bereitstellt — verwenden Sie unter Windows `fn main()`.

## Spezifikationsmodell (`core.cli.spec`) {#specification-model-core-cli-spec}

### Kerndeskriptoren und Stelligkeit {#core-descriptors-and-arity}

| Typ | Konstruktoren / Varianten | Zweck |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Werttypisierter Wurzel- oder Unterkommando-Deskriptor |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Spezifikation eines positionalen Arguments |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + Modifikatoren `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Deskriptor für benannte `--long`- / `-s`-Option |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited`; Helfer `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Anzahl der `argv`-Tokens, die ein Argument oder Flag konsumiert |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Benannte relationale Einschränkung über eine Menge langer Flag-Namen |
| `GroupKind` | `Exclusive` (höchstens eines), `Required` (genau eines), `RequiredAll` (alle erforderlich), `OptionalAll` (alle oder keines) | Semantik der relationalen Einschränkung |
| `Example` | `Example.new(command, description)` | Anwendungsbeispiel für Hilfeausgabe und Manpages |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Veraltungsmetadaten für Kommandos |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Symbolische Handler-Referenz, aufgelöst über `HandlerRegistry` |
| `RefinementHandle` | Trägt menschenlesbares Prädikat `expression` sowie optionale Hinweise `lower` und `upper` | Verknüpft Spezifikationsfelder mit der Hilfeausgabe und `core.cli.refinement` |

### Einstellungen und Richtlinien-Enums {#settings-and-policy-enums}

| Typ | Varianten / Felder | Rolle |
| --- | --- | --- |
| `CommandSettings` | Private/interne Parser- & Hilfeflags (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style` usw.; Konstruktion über `CommandSettings.default()`) | Parser- und Hilfeverhalten pro Kommando (`Default` liefert Standardeinstellungen; `spec.vr`-Record-/Enum-Typen leiten `Clone` ab) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Richtlinie für ANSI-Formatierung |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Ausgabeformat für Diagnosen |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Trennzeichenstil für Unterkommandos |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Konvention des Kommandobaums auf oberster Ebene |
| `InteractivePolicy` | `Never`, `OnTty` (Standard), `Always` | Interaktive Fallback-Richtlinie, wenn ein Pflicht-Slot fehlt |
| `CompletionSource` | `NoCompletion` (Standard), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Vorschlagsquelle für Shell-Vervollständigungsgeneratoren |

## Builder-API (`core.cli.builder`) und Laufzeit (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` und `FlagBuilder` konstruieren `CommandSpec`-,
`ArgSpec`- und `FlagSpec`-Werte fließend. `AppBuilder.new(name, about)` nimmt
sowohl den Kommandonamen als auch die einzeilige Beschreibung zusammen entgegen;
`FlagBuilder.switch` vs. `FlagBuilder.value` wählt die Schalter- bzw.
werttragende Stelligkeit bei der Konstruktion.

| Builder | Verkettbare Methoden | Abschluss |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Dispatching mit `App` und `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` umschließt eine `CommandSpec` mit einer leeren
`HandlerRegistry` und dem Standard-`HelpStyle`:

- `.register(name: Text, h: CliHandler) -> App` bindet einen `CliHandler`
  (`fn(&HandlerContext) -> ExitCode`) an ein `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` überschreibt das Hilfe-Rendering
  (`HelpStyle.default()`, `HelpStyle.plain()`,
  `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` parst `argv`
  (wobei `argv[0]` der Programmname ist), behandelt `--help`/`-h` und
  `--version`/`-V` direkt, wendet `env_fallback`-Werte für nicht angegebene
  Flags entlang des passenden Kommandopfades an, führt die Validierung aus und
  ruft den passenden Handler auf, ohne den Prozess zu beenden.
- `.run_or_exit() -> !` liest `core.base.env.args()`, führt `try_run` aus,
  gibt Fehler auf stderr aus und ruft `core.base.env.exit(...)` auf.
- `dispatch(spec, handler) -> !` ist ein Komfort-Helfer auf oberster Ebene
  für Einzelkommando-Skripte, deren Wurzelspezifikation
  `HandlerRef.NamedHandler("root")` bindet.

Innerhalb eines Handlers stellt `HandlerContext` Folgendes bereit:

| Methode | Signatur | Verhalten |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Leiht den erfassten Flag-Record aus (`CapturedFlag` stellt `values(&self) -> &List<Text>` und `occurrences(&self) -> Int` bereit; `CapturedArg` stellt `values(&self) -> &List<Text>` bereit) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true`, wenn `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Erster erfasster Wert für `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Erster erfasster Wert für das positionale Argument `name` |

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

// Testmodus: ein konstruiertes argv parsen, ohne zu beenden.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// JSON-Schema-Export der Spezifikation (`render` oder `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` konstruiert ein Flag mit erforderlicher Stelligkeit (`Arity.Exact(1)`). Rufen Sie `.arity(Arity.optional())` auf, wenn ein werttragendes Flag in `argv` weggelassen werden darf, einschließlich optionaler Mitglieder einer `ArgGroup.exclusive(...)`-Gruppe.

## Deklarative API — `@command`-Derive {#declarative-api-command-derive}

:::caution{title="Status des deklarativen Attribut-Lowerings"}
`@command` ist im `DeriveCommand`-Pass des Compilers für **Record-Typen** verdrahtet und generiert eine `__cli_spec_for_<TypeName>() -> CommandSpec`-Factory. Sum-Type-Unterkommando-Enums sowie benutzerdefinierte `Args`-Parameter direkt an `fn main` sind noch nicht verdrahtet; für vollständige Unterkommandobäume und benutzerdefiniertes Dispatching erstellen Sie Spezifikationen mit `AppBuilder` und registrieren Handler, die `&HandlerContext` entgegennehmen.
:::

`core.cli.derive` definiert die Lowering-Helfer (`FieldKindHint`,
`flag_from_meta`, `arg_from_meta`, `handler_ref`) für die Attributsyntax, die in
`core/cli/derive_example.vr` demonstriert wird:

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

## Parsing-Regeln und Kombinatoren (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>`
konsumiert `argv[0]` als Programmnamen und parst Optionen im GNU-`getopt`-Stil:

- Lange Optionen: `--flag value`, `--flag=value` (nur das erste `=` trennt Name
  und Wert, sodass `--mode=λ=x` zu `λ=x` und `--mode=` zu `""` führt) sowie
  `--no-flag` für mit `.negatable()` markierte Flags.
- Kurze Optionen: `-f value`, `-fvalue` (angehängter Wert) und gebündelte
  Schalter `-abc` (jeweils mit Stelligkeit `Exactly(0)`).
- Eingebaute Abkürzungen: `--help` / `-h` (sofern nicht `disable_help_flag`)
  und `--version` / `-V` (sofern nicht `disable_version_flag`).
- Sentinels: `--` beendet das Options-Parsing (nachfolgende Tokens werden
  in `ParseOutcome` erfasst und sind über `trailing(&self) -> &List<Text>`
  neben `command_path(&self) -> &List<Text>`,
  `help_requested(&self) -> Bool` und `version_requested(&self) -> Bool`
  abrufbar), alleinstehendes `-` wird als positional behandelt, und
  `-1` wird als positional behandelt, wenn `allow_negative_numbers` aktiviert ist.

### Kombinator-Oberfläche {#combinator-surface}

`Parser<A>` arbeitet auf einem ausgeliehenen Slice `tokens: &[Text]` ab Index
`at` (`0` für `main(args)` oder `1`, um `argv[0]` aus `env.args()` zu
überspringen):

| `ParseStep<A>`-Variante | Bedeutung |
| --- | --- |
| `Matched { value, next }` | Erfolgreich; Parsing bei Index `next` fortsetzen (kann gleich `tokens.len()` sein) |
| `Mismatch(error)` | Eingabe an `at` abgelehnt; ein anderer Kombinator kann es bei `at` versuchen |
| `Failed(error)` | Verbindlicher Parse-Fehler (z. B. ein passendes langes Flag ohne Wert oder ein Index außerhalb der Grenzen) |

Eingebaute Kombinatoren: `arg(ArgSpec) -> ArgParser`,
`flag(FlagSpec) -> FlagParser`,
`optional<A, P>(inner: P) -> OptionalParser<A, P>` und
`many<A, P>(inner: P) -> ManyParser<A, P>`. Jede Iteration von `many` muss
`next > cursor` vorrücken; Treffer ohne Fortschritt geben `ParseStep.Failed`
zurück. `ParserTransformer` (`ParserTransformer.new(name)`) definiert die
Deskriptorform für Transformer.

## Typisierte Argument-Protokolle (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protokoll / Typ | Vertrag |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` und Standard-`fn arg_kind() -> ArgKind`. Eingebaute Implementierungen: `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Festes Zeichenketten-Alphabet: `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Platzhalter- und Vervollständigungshinweis-Enum (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) mit `placeholder(&self) -> Text` und `tag(&self) -> Text`. |

## Fehlermodell und Exit-Codes (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (implementiert `Display` und `Debug`) trägt eine `ParseErrorKind`, optional `field` und `value`, eine
menschenlesbare Zusammenfassung über `message(&self) -> &Text`, geordnete
`diagnostics(&self) -> &[ParseDiagnostic]`-Hinweise (`DidYouMean`,
`ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, die jeweils `to_text()`
implementieren) sowie `exit_code(&self) -> ExitCode`. Unbekannte Flags und
unbekannte Unterkommandos fügen automatisch Levenshtein-„Meinten-Sie“-Hinweise
hinzu.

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

### `ExitCode` (`sysexits.h`-Ausrichtung) {#exitcode-sysexits-h-alignment}

`ExitCode` (implementiert `Display` und `Debug`) bildet jede Variante über
`ExitCode.code(&self) -> Int` auf ihren POSIX-Exit-Status ab. Die Komfort-Helfer `ExitCode.ok()`, `ExitCode.usage()` und
`ExitCode.fail()` konstruieren ebenfalls `Ok`, `Usage` und `GenericError`;
beliebige Statuscodes verwenden `ExitCode.Custom(n)` oder `core.base.env.exit(n)`.

| Variante | Code | Bedeutung |
| --- | ---: | --- |
| `Ok` | 0 | Erfolg |
| `GenericError` | 1 | Allgemeiner Fehler |
| `Usage` | 2 | Ungültiges `argv` oder Parse-Fehler |
| `DataErr` | 65 | Ungültige Eingabedaten oder fehlgeschlagene Verfeinerung |
| `NoInput` | 66 | Eingabedatei nicht lesbar |
| `NoUser` | 67 | Adressat unbekannt |
| `NoHost` | 68 | Host unbekannt |
| `Unavailable` | 69 | Dienst nicht verfügbar |
| `Software` | 70 | Interner Softwarefehler |
| `OsErr` | 71 | Fehler auf Betriebssystemebene |
| `CantCreate` | 73 | Ausgabe kann nicht erstellt werden |
| `IoErr` | 74 | Allgemeiner E/A-Fehler |
| `TempFail` | 75 | Vorübergehender Fehler (wiederholbar) |
| `NoPerm` | 77 | Berechtigung verweigert |
| `ConfigErr` | 78 | Konfigurationsfehler |
| `SigInt` | 130 | Unterbrochen (`Ctrl-C`) |
| `SigTerm` | 143 | Beendet |
| `Custom(Int)` | *n* | Benutzerdefinierter Exit-Code |

`ParseErrorKind` bietet 13 Varianten (`UnknownFlag`, `UnknownSubcommand`,
`MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`,
`TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`,
`RequiresMissing`, `NotATty`, `InternalError`) mit `to_exit(&self) -> ExitCode`
und `tag(&self) -> Text`.

## Kontext, persistente Flags und Lebenszyklus-Hooks (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Typ | API | Zweck |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Anwendungsweite TTY-, Farb- und Identitätsmetadaten |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Materialisierte Momentaufnahme aller entlang des aktiven Kommandopfads erfassten `persistent`-Flags |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Steuerentscheidung eines Lebenszyklus-Hooks (`HookAbort` trägt Exit-Code) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Funktionstyp eines Hooks |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Geordnete Lebenszyklus-Hook-Ketten (stoppt beim ersten Ergebnis ungleich `HookContinue`) |

## Taint-verfolgte Eingaben (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` versieht nicht vertrauenswürdige CLI-Eingaben mit einem
Herkunfts-Tag `origin: Text` (`Tainted.new(inner, origin)`,
`origin(&self) -> &Text`, `into_unchecked(self) -> T`). Da `Tainted<Text>`
nicht `core.shell.escape.ShellEscape` implementiert, ist die direkte Übergabe an
`sh#"..."` ein Typfehler, bis sie bereinigt wurde:

| Methode auf `Tainted<Text>` | Rückgabetyp | Verhalten |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | Akzeptiert nur Bytes in `[A-Za-z0-9._/:=-]` (keine Shell-Metazeichen oder Leerzeichen); gibt andernfalls `Result.Err` mit Nennung von `origin` zurück |
| `quote_shell(self)` | `Text` | Schließt die Zeichenkette in POSIX-einfache Anführungszeichen ein und maskiert eingebettete `'` als `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | Akzeptiert nur Bytes in `[A-Za-z0-9._/-]`; lehnt andere Zeichen mit `Result.Err` ab |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Konfigurationsauflösung (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` löst Flag-Werte über geordnete Prioritätsschichten hinweg mit
Herkunftsverfolgung pro Schlüssel auf:

| Typ | API / Varianten | Zweck |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Auflösungsschicht (`EnvSource` nutzt `FlagSpec.env_fallback` oder leitet `<prefix><UPPER_LONG>` ab) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Statischer oder träge berechneter Konfigurationsdateipfad |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault`; `to_text(&self)` | Herkunfts-Tag für einen aufgelösten Wert |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Wert gepaart mit seiner gewinnenden Quelle |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Aufgelöste Lookup-Tabelle, geschlüsselt nach `config_path` (oder langem Flag-Namen) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Durchläuft Quellen in Prioritätsreihenfolge entlang `outcome.command_path` |

:::note{title="Status von FileSource"}
`ConfigSource.FileSource` wird in einer `ConfigResolver`-Kette akzeptiert, gibt
derzeit jedoch `Maybe.None` zurück, ohne Dateien von der Festplatte zu lesen.
`CliSource`, `EnvSource` und `DefaultSource` lösen Live-Werte auf.
:::

## Vervollständigungen, Manpages und JSON-Schema {#completions-man-pages-and-json-schema}

### Shell-Vervollständigungen (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` erzeugt Vervollständigungsskripte
für sechs Ziel-Shells: `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`,
`Shell.Nushell` und `Shell.Elvish` (jeweils mit `shell.name() -> Text`).

### Manpages (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` erzeugt ein
groff/troff-Dokument mit den Abschnitten `NAME`, `SYNOPSIS`, `DESCRIPTION`,
`OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` und `AUTHOR`.
`Section` umfasst `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3),
`SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) und
`SystemAdmin` (8), mit `section.number() -> Int`.

### JSON-Schema (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` erzeugt hübsch formatiertes JSON einschließlich `name`,
`about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (mit
Stelligkeit, Typ, `persistent`/`counter`/`repeated`/`negatable`-Flags,
Verfeinerungen und Umgebungs-Fallbacks), `groups`, `subcommands` und `hidden`.
`render_compact(&spec) -> Text` gibt ein einzeiliges Zusammenfassungsobjekt aus.

## Inline-Skript-Frontmatter (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>`
extrahiert Metadatenblöcke nach einem optionalen `#!`-Shebang und unterstützt
sowohl `//! ---` ... `//! ---`-Blöcke als auch `// /// script` ... `// ///`-Blöcke.

| Typ | Felder / Varianten | Hinweise |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` oder `verum`), `requires_cogs: List<Text>` (`requires-cogs` oder `dependencies`), `extras: Map<Text, Text>`; Konstruktor `Frontmatter.empty()` | Flache Schlüssel/Wert- und String-Array-Teilmenge (kein allgemeiner TOML-Parser) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)`; Methode `to_text(&self) -> Text` | Implementiert `Display`, `Debug`, `PartialEq` und `Eq`; wird bei fehlenden Markern, fehlerhaften Zeilen oder doppelten Schlüsseln zurückgegeben |

## Interaktiver REPL-Host (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` verwandelt jede `App` in eine zeilenorientierte interaktive
Shell, die die `CommandSpec` und `HandlerRegistry` der Anwendung wiederverwendet:

| Element | Signatur / Varianten | Zweck |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)` sowie Getter `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Sitzungskonfiguration (Standards: Prompt `"<app_name>> "`, Verlauf aktiviert mit Limit `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Sitzungsinterner Verlaufspuffer |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Klassifikation einer rohen Eingabezeile |
| `classify` | `fn(line: &Text) -> LineAction` | Erkennt `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h` oder leitet tokenisiertes `argv` weiter |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Zerlegt an Leerzeichen unter Beachtung von `"..."`-Abschnitten in doppelten Anführungszeichen |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Liest Zeilen von stdin, dispatcht über `app.try_run` und gibt den letzten Handler-`ExitCode` zurück |

## Verfeinerungsvalidierung (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` koppelt `RefinementHandle`-Metadaten an
Laufzeitvalidatoren (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`):

| Element | Signatur | Verhalten |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Bildet Feld-/Flag-Namen auf Laufzeit-Prädikatsfunktionen ab |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Schlägt `field_name` nach, wenn eine Verfeinerung vorhanden ist, und bildet Fehler auf `ParseError.refinement_failed` ab (lässt durch, wenn kein Prädikat registriert ist) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Prüft Ganzzahl-Parsing und abgeschlossenes Intervall `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Prüft Gleitkomma-Parsing und abgeschlossenes Intervall `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Prüft `v.len()` innerhalb `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Prüft exakte Zugehörigkeit zu `values` |

## Statische Grammatikverifikation (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` bietet zwei komplementäre Schichten zur Kommandobaum-Verifikation,
gestützt durch einen eigenständigen aussagenlogischen DPLL-SAT-Solver. Alle
Prüfungen geben einen `VerificationReport` zurück, dessen
`is_clean(&self) -> Bool` meldet, ob ein `Severity.Error`-Befund erfasst wurde,
und dessen `to_text(&self) -> Text` Pfade wie
`error [tool > stage]: group 'one' references unknown flag '--missing'` rendert.

### Strukturelle Verifikation (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` durchläuft
Wurzel und alle Unterkommandos in Deklarationsreihenfolge und prüft:

- Keine doppelten langen Flag-Namen innerhalb eines Kommandos.
- Keine doppelten kurzen Flag-Buchstaben innerhalb eines Kommandos.
- Jedes `ArgGroup`-Mitglied benennt ein vorhandenes langes Flag.
- Kein Pflicht-Flag steht direkt über `conflicts_with` im Konflikt mit einem
  anderen Pflicht-Flag.

Typen: `Severity` (`Error`, `Warning`, `Info`), `Finding` (Getter `severity(&self) -> &Severity`,
`where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`,
`to_text()`).

### Aussagenlogischer SAT-Solver (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

Eine `BoolFormula` besitzt ihre Operanden (`True`, `False`, `Var(Text)`,
`Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`,
`Iff { left, right }`). Auswerter leihen `&BoolFormula` aus, sodass derselbe
Formelbaum wiederholt abgefragt werden kann. Unter einer partiellen Belegung
gibt `evaluate(&formula, &assignment) -> EvalResult` `EvalResult.Unknown` zurück,
wann immer ein zur Bestimmung des Ergebnisses benötigter Operand unbelegt ist.

| Gruppe | Funktionen |
| --- | --- |
| Konstruktoren | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Kardinalitätshelfer | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Lösen & Inspektion | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Constraint-Kohärenz (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` kodiert Pflicht-Flags, `ArgGroup`-Einschränkungen,
`requires`-Implikationen und `conflicts_with`-Ausschlüsse in eine
aussagenlogische Formel und prüft ausgewählte `Property`-Varianten über den
Kommandobaum hinweg:

| Element | Bedeutung |
| --- | --- |
| `Property.CoherentGrammar` | Mindestens ein gültiger Aufruf erfüllt alle Flag- und Gruppeneinschränkungen |
| `Property.MutexCoverage` | Jede `GroupKind.Exclusive`-Gruppe verbietet die gleichzeitige Aktivierung jedes Paares ihrer Mitglieder |
| `Property.RequiredReachable` | Jedes Pflicht-Flag kann in mindestens einem gültigen Aufruf wahr sein |
| `Property.RequiredNoConflict` | Keine transitive `requires`-/ `conflicts_with`-Kette macht Pflicht-Flags gemeinsam unerfüllbar |
| `all_properties()` | Gibt eine `List<Property>` mit allen vier Eigenschaften zurück |
| `verify_smt(&cmd, &properties)` | Führt die angeforderten SAT-Prüfungen über den Kommandobaum hinweg aus |
| `verify_smt_all(&cmd)` | Führt alle vier Eigenschaften aus |
| `verify_full(&cmd, &properties)` | Kombiniert strukturelles `verify(&cmd)` gefolgt von `verify_smt(&cmd, &properties)` |

Unter macOS kann die native Ausführung tief verschachtelter Verifikations-Clients
abbrechen, bevor ein Bericht zurückgegeben wird; führen Sie Verifikationssuiten
beim Validieren großer verschachtelter Bäume auf dem Interpreter aus.

## Berechtigungsintegration (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` definiert grobkörnige `Permission`-Fähigkeiten (`NoPerm`,
`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, jeweils mit
`.name() -> Text`), einen `PermissionPolicy`-Container (`unrestricted()`,
`empty()`, `grant(p)`, `allows(&p)`) und
`check_command(&spec, &required, &policy) -> Result<Unit, ParseError>`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` gibt `Result.Err(ParseError)` unter Nennung der ersten fehlenden
Berechtigung zurück; Anwendungen, die Ablehnungen direkt auf einen
Prozess-Exit-Code abbilden, verwenden `ExitCode.NoPerm` (`77`). Für
CLI-erzwungene `--allow=<scope>[=<targets>]`- und `--deny-all`-Skript-Sandboxen
siehe [Skript-Modus-Berechtigungen](../getting-started/script-mode.md).

## Plugin-Registry und externe Unterkommandos (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` bietet zwei explizite Mechanismen:

- **In-Prozess-Plugin-Manifeste:** `PluginManifest.new(name, version)` hält
  Plugin-Metadaten und beigesteuerte `CommandSpec`-Unterkommandos;
  `PluginRegistry.new()`, `.install(manifest)`, `.count()` und
  `.attach_to(&mut root_spec)` führen diese Unterkommandos in eine
  Wurzelspezifikation zusammen. Es gibt kein automatisches Cog- oder
  Dateisystem-`discover()`.
- **Pfadsuche nach externen Unterkommandos:**
  `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` zerlegt
  `$PATH` (an `:` unter Unix, `;` unter Windows) und formatiert
  `<dir>/<app_name>-<subcmd>`. Derzeit wird der erste nicht-leere aus `$PATH`
  konstruierte Kandidatenpfad zurückgegeben, ohne Dateiexistenz oder
  Ausführungsrechte auf der Festplatte zu prüfen — Aufrufer sollten den
  zurückgegebenen Pfad vor dem Spawnen mit `core.io.fs` prüfen.

## Test-Helfer (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` stellt In-Prozess-`argv`-Parsing, Fuzzing und
Snapshot-Vergleich bereit (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`,
`snapshot_text`, `SimResult`, `ArgvFuzzCallback`):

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

Verwenden Sie `snapshot_help(&spec, &expected)` oder
`snapshot_text(&actual, &expected, &label)`, um gerenderte Hilfe-,
Vervollständigungs- oder Manpage-Ausgaben mit einer erwarteten Zeichenkette zu
vergleichen.

## Status {#status}

| Submodul | Status | Konformitätssuite |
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
| `core.cli.runtime` (inkl. `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## Siehe auch {#see-also}

- [Skript-Modus](../getting-started/script-mode.md) — Shebang-taugliche Ein-Datei-Skripte mit Frontmatter-Berechtigungen.
- [`core.shell`](./shell.md) — typisiertes Shell-Scripting, Kommando-Pipelines und `core.shell.script`-Helfer.
- [`core.term`](./term.md) — Terminal-Styling, die Grundlage für die adaptive Ausgabe von `core.cli.help`.
- [Kochbuch: Ein CLI-Werkzeug bauen](../cookbook/cli-tool.md) — durchgängiges Praxisbeispiel.
