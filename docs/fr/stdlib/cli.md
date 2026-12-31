---
sidebar_position: 30
title: "core.cli — framework CLI déclaratif"
description: "Construire des outils en ligne de commande à la manière de Verum : protocoles d’arguments typés (FromArg / ValueEnum), constructeur fluide AppBuilder, analyseur à base de combinateurs, diagnostics structurés, codes de sortie alignés sur sysexits, complétions shell, pages man, schéma JSON, résolution de configuration, suivi de souillure, hôte REPL et vérification de grammaire SAT/structurelle."
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur les suites de sous-modules dans core-tests/cli (builder, completion, config, context, derive, error, example, frontmatter, help, json_schema, manpage, parser, permissions, plugin, prelude, refinement, repl, runtime, sat, smt_verify, spec, tainted, testing, types et verify). Les dérivations @command sur les types enregistrement génèrent __cli_spec_for_<TypeName>, tandis que les sous-commandes sur les types somme et le chargement sur disque de ConfigSource.FileSource restent non implémentés ; passer des pointeurs de fonction définis par l'utilisateur à App.register se heurte actuellement au contrôle de borne d'appelable synchrone inter-modules (les gestionnaires définis dans l'archive tels que core.cli.example.build_demo_app sont répartis normalement), et la parité AOT native est suivie séparément."
slug: "/fr/docs/stdlib/cli"
locale: "fr"
canonicalId: "stdlib/cli"
canonicalSha256: "5c8abfd3a2ca09d3"
---

# `core.cli` — framework CLI déclaratif {#core-cli-declarative-cli-framework}

**Couche :** Anneau 5 (`domain`) · **Import :** `mount core.cli.*;` ou `mount core.cli.prelude.*;`

`core.cli` est la boîte à outils de la bibliothèque standard de Verum pour construire des interfaces en ligne de commande. Elle modélise une CLI sous la forme d’un arbre `CommandSpec` typé par valeur — arguments, drapeaux, sous-commandes, groupes relationnels, raffinements, valeurs de repli d’environnement et exemples — à partir duquel l’analyse, le rendu adaptatif de l’aide, les complétions shell, les pages `man(1)`, l’export de schéma JSON, la répartition REPL et la vérification statique de grammaire sont tous dérivés d’une définition unique.

Choisissez `core.cli` lorsque vous construisez des outils à drapeaux multiples ou pilotés par sous-commandes qui tirent parti de spécifications typées, de la génération d’aide/complétions/pages man et de la vérification de grammaire. Pour des scripts d’automatisation légers en fichier unique qui se contentent d’inspecter des `args()` positionnels ou de lancer des processus externes, préférez [`core.shell.script`](./shell.md#script).

### Choisir un style d’API {#choosing-an-api-style}

| Approche | Module / Fonctionnalité | Cas d’usage idéal |
|---|---|---|
| **`AppBuilder` fluide + `HandlerContext`** | `core.cli.builder` + `core.cli.runtime` | CLI de production à sous-commandes multiples avec aide complète, complétions, pages man et schéma JSON |
| **Dérivation `@command` sur les types enregistrement** | `core.cli.derive` (`__cli_spec_for_<Type>`) | Générer une `CommandSpec` directement à partir d’un enregistrement typé de drapeaux/arguments |
| **Analyseur à base de combinateurs** | `core.cli.parser` | Grammaires d’arguments personnalisées ou intégration de l’analyse de drapeaux sans répartition `App` |
| **Script shell léger** | [`core.shell.script`](./shell.md#script) | Scripts DevOps/d’automatisation en fichier unique lisant `args()` et invoquant des outils |

## Démarrage rapide {#quick-start}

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

    // Facultatif : exporter une description JSON exploitable par machine de la spécification.
    let schema = json_schema.render(&spec);
    assert(schema.len() > 0);

    // Analyser argv et inspecter les valeurs capturées via les accesseurs de ParseOutcome.
    let argv: List<Text> = ["wave", "Alice", "-n", "2"];
    let outcome = parse_argv(&spec, argv.clone()).unwrap();
    let name = outcome.args()[0].values()[0].clone();
    assert_eq(name, "Alice");

    // Ou répartir via App (utilisez app.run_or_exit() dans un binaire autonome).
    let app = App.from_spec(spec);
    let code = app.try_run(argv).unwrap();
    assert_eq(code.code(), 0);
    print(f"wave -> {name} (exit={code.code()})\n");
}
```

## Organisation du module {#module-layout}

`mount core.cli.*;` réexporte les symboles principaux de spécification, protocole, erreur, analyseur, aide, constructeur et environnement d’exécution (`CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `GroupKind`, `Arity`, `CommandSettings`, `ColorChoice`, `ErrorFormat`, `TopicSeparator`, `InvocationStyle`, `InteractivePolicy`, `CompletionSource`, `Example`, `DeprecationNote`, `HandlerRef`, `RefinementHandle`, `FromArg`, `ValueEnum`, `ArgKind`, `ParseError`, `ParseErrorKind`, `ParseDiagnostic`, `ExitCode`, `ParseOutcome`, `parse_argv`, `render_help`, `HelpStyle`, `AppBuilder`, `ArgBuilder`, `FlagBuilder`, `App`, `HandlerContext`, `dispatch`).

`mount core.cli.prelude.*;` fournit le même sous-ensemble quotidien (à l’exclusion de `DeprecationNote`, `ParseOutcome` et `parse_argv`) en tant que prélude sélectionné pour les scripts.

| Sous-module | Surface principale |
| --- | --- |
| `core.cli.prelude` | Réexportations sélectionnées de spec, types, error, builder, runtime et help |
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
| `core.cli.manpage` | `Section`, `render` (émetteur groff/troff `man(1)`–`man(8)`) |
| `core.cli.json_schema` | `render`, `render_compact` |
| `core.cli.frontmatter` | `Frontmatter`, `FrontmatterError`, `parse` (métadonnées `//! ---` et `// /// script`) |
| `core.cli.permissions` | `Permission`, `PermissionPolicy`, `check_command` |
| `core.cli.repl` | `ReplConfig`, `ReplState`, `LineAction`, `classify`, `tokenise`, `run` |
| `core.cli.plugin` | `PluginManifest`, `PluginRegistry`, `resolve_external` |
| `core.cli.refinement` | `TextPredicate`, `PredicateRegistry`, `validate_value`, `validate_int_range`, `validate_float_range`, `validate_text_length`, `validate_one_of` |
| `core.cli.verify` | `Severity`, `Finding`, `VerificationReport`, `verify` |
| `core.cli.sat` | `BoolFormula`, `EvalResult`, `SatResult`, constructeurs, `collect_vars`, `evaluate`, `solve`, `is_sat`, `is_unsat`, `find_model`, `is_valid`, `render_assignment` |
| `core.cli.smt_verify` | `Property`, `all_properties`, `verify_smt`, `verify_smt_all`, `verify_full` |
| `core.cli.derive` | `FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref` |
| `core.cli.example` | Exemples exécutables de spécification et de répartition CLI |
| `core.cli.testing` | `SimResult`, `try_parse`, `argv_of`, `snapshot_help`, `snapshot_text`, `ArgvFuzzCallback`, `fuzz_one` |

## Modèle mental et arguments du point d’entrée {#mental-model-and-entry-point-arguments}

Un programme CLI est un arbre de nœuds `CommandSpec`. Chaque commande déclare des arguments positionnels (`ArgSpec`), des options nommées (`FlagSpec`), des sous-commandes enfants (`CommandSpec`), des groupes de drapeaux relationnels (`ArgGroup`), des exemples d’utilisation (`Example`), des réglages (`CommandSettings`) et une référence de gestionnaire (`HandlerRef`).

### Lire les arguments dans `main` {#reading-arguments-in-main}

Dans l’interpréteur et les exécutables natifs macOS, `fn main()` peut lire `core.base.env.args()`, dont le premier élément (`args[0]`) est le nom du programme.

Sur les deux cibles, `fn main(args: List<Text>) -> Int` reçoit une liste possédée d’arguments utilisateur dans l’ordre où le premier argument utilisateur est `args[0]`. Ne passer aucun argument produit une liste vide ; une chaîne vide compte tout de même comme un argument ; l’`Int` renvoyé fixe le code de sortie du processus.

Un exécutable natif macOS rejette l’UTF-8 invalide avant d’invoquer `main(args)`. Les compilations natives Windows rejettent la signature `fn main(args: List<Text>) -> Int` parce que le code de démarrage ne fournit pas la liste — utilisez `fn main()` sous Windows.

## Modèle de spécification (`core.cli.spec`) {#specification-model-core-cli-spec}

### Descripteurs principaux et arité {#core-descriptors-and-arity}

| Type | Constructeurs / Variantes | Rôle |
| --- | --- | --- |
| `CommandSpec` | `new(name, about)`, `with_version`, `add_arg`, `add_flag`, `add_subcommand`, `add_group`, `add_example`, `find_subcommand`, `find_flag_long`, `find_flag_short`, `long_names`, `subcommand_names` | Descripteur typé par valeur de commande racine ou de sous-commande |
| `ArgSpec` | `required(name, help)`, `optional(name, help)`, `variadic(name, help)` | Spécification d’argument positionnel |
| `FlagSpec` | `switch(long, help)`, `value(long, help)` + modificateurs `.short(ch)`, `.persistent()`, `.counter()`, `.repeated()`, `.negatable()`, `.env(name)` | Descripteur d’option nommée `--long` / `-s` |
| `Arity` | `Exactly(Int)`, `AtMost(Int)`, `AtLeast(Int)`, `Range(Int, Int)`, `Unlimited` ; assistants `one()`, `optional()`, `is_switch()`, `lower_bound()`, `upper_bound()`, `is_required()` | Nombre de jetons argv consommés par un argument ou un drapeau |
| `ArgGroup` | `exclusive(name, members)`, `one_required(name, members)`, `with_help(help)` | Contrainte relationnelle nommée sur un ensemble de noms longs de drapeaux |
| `GroupKind` | `Exclusive` (au plus un), `Required` (exactement un), `RequiredAll` (tous requis), `OptionalAll` (tous ou aucun) | Sémantique de contrainte relationnelle |
| `Example` | `Example.new(command, description)` | Exemple d’utilisation affiché dans l’aide et les pages man |
| `DeprecationNote` | `{ since: Text, removed_in: Maybe<Text>, replacement: Maybe<Text>, note: Maybe<Text> }` | Métadonnées d’obsolescence pour les commandes |
| `HandlerRef` | `NoHandler`, `NamedHandler(Text)` | Référence symbolique de gestionnaire résolue par `HandlerRegistry` |
| `RefinementHandle` | Porte un prédicat lisible `expression` ainsi que des indications optionnelles `lower` et `upper` | Relie les champs de spécification à la sortie d’aide et à `core.cli.refinement` |

### Énumérations de réglages et de politiques {#settings-and-policy-enums}

| Type | Variantes / Champs | Rôle |
| --- | --- | --- |
| `CommandSettings` | Drapeaux privés/internes d’analyseur et d’aide (`disable_help_flag`, `disable_version_flag`, `subcommand_required`, `allow_negative_numbers`, `color`, `error_format`, `topic_separator`, `invocation_style`, etc. ; construire via `CommandSettings.default()`) | Comportement de l’analyseur et de l’aide par commande (`Default` fournit les réglages standard ; les types enregistrement/énumération de `spec.vr` dérivent `Clone`) |
| `ColorChoice` | `AutoColor`, `AlwaysColor`, `NeverColor` | Politique de stylisation ANSI |
| `ErrorFormat` | `HumanError`, `JsonError`, `RawError` | Format de sortie des diagnostics |
| `TopicSeparator` | `SpaceSep`, `ColonSep`, `SlashSep` | Style de séparateur de sous-commandes |
| `InvocationStyle` | `GitStyle`, `DockerStyle`, `OclifStyle`, `KubectlStyle` | Convention de haut niveau de l’arbre de commandes |
| `InteractivePolicy` | `Never`, `OnTty` (défaut), `Always` | Politique de repli interactif lorsqu’un emplacement requis est absent |
| `CompletionSource` | `NoCompletion` (défaut), `Static(List<Text>)`, `FilePath`, `DirectoryPath`, `Hostname`, `ProcessName`, `EnumValues(List<Text>)`, `Dynamic(Text)` | Source de suggestions de valeurs pour les générateurs de complétions shell |

## API de construction (`core.cli.builder`) et exécution (`core.cli.runtime`) {#builder-api-core-cli-builder-and-runtime-core-cli-runtime}

`AppBuilder`, `ArgBuilder` et `FlagBuilder` construisent de manière fluide des valeurs `CommandSpec`, `ArgSpec` et `FlagSpec`. `AppBuilder.new(name, about)` prend ensemble le nom de la commande et la description en une ligne ; `FlagBuilder.switch` vs `FlagBuilder.value` choisit à la construction entre un interrupteur et une arité portant une valeur.

| Constructeur | Méthodes chaînables | Finaliseur |
| --- | --- | --- |
| `AppBuilder` | `new(name, about)`, `version`, `long_about`, `author`, `alias`, `arg`, `flag`, `subcommand`, `group`, `example`, `hidden`, `after_help`, `settings`, `require_subcommand`, `handler` | `.build() -> CommandSpec` |
| `ArgBuilder` | `new(name, help)`, `optional`, `variadic`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `hidden`, `kind` | `.build() -> ArgSpec` |
| `FlagBuilder` | `switch(long, help)`, `value(long, help)`, `short`, `arity`, `placeholder`, `long_help`, `default`, `env`, `config`, `refinement`, `completion`, `interactive`, `persistent`, `repeated`, `counter`, `negatable`, `requires`, `conflicts_with`, `hidden`, `kind` | `.build() -> FlagSpec` |

### Répartition avec `App` et `HandlerContext` {#dispatching-with-app-and-handlercontext}

`App.from_spec(spec)` encapsule un `CommandSpec` avec un `HandlerRegistry` vide et le `HelpStyle` par défaut :

- `.register(name: Text, h: CliHandler) -> App` associe un `CliHandler` (`fn(&HandlerContext) -> ExitCode`) à un `HandlerRef.NamedHandler(name)`.
- `.with_help_style(style: HelpStyle) -> App` remplace le rendu de l’aide (`HelpStyle.default()`, `HelpStyle.plain()`, `HelpStyle.resolve_color(&choice, stdout_is_tty)`).
- `.try_run(argv: List<Text>) -> Result<ExitCode, ParseError>` analyse `argv` (où `argv[0]` est le nom du binaire), court-circuite `--help`/`-h` et `--version`/`-V`, applique les valeurs `env_fallback` pour les drapeaux non fournis le long du chemin de commande correspondant, exécute la validation et répartit vers le gestionnaire correspondant sans quitter le processus.
- `.run_or_exit() -> !` lit `core.base.env.args()`, exécute `try_run`, affiche les erreurs sur stderr et appelle `core.base.env.exit(...)`.
- `dispatch(spec, handler) -> !` est un assistant de haut niveau pour les scripts à commande unique dont la spécification racine lie `HandlerRef.NamedHandler("root")`.

À l’intérieur d’un gestionnaire, `HandlerContext` fournit :

| Méthode | Signature | Comportement |
| --- | --- | --- |
| `flag` | `fn(&self, long: &Text) -> Maybe<&CapturedFlag>` | Emprunte l’enregistrement du drapeau capturé (`CapturedFlag` expose `values(&self) -> &List<Text>` et `occurrences(&self) -> Int` ; `CapturedArg` expose `values(&self) -> &List<Text>`) |
| `switch_set` | `fn(&self, long: &Text) -> Bool` | `true` lorsque `occurrences > 0` |
| `flag_value` | `fn(&self, long: &Text) -> Maybe<Text>` | Première valeur capturée pour `long` |
| `arg_value` | `fn(&self, name: &Text) -> Maybe<Text>` | Première valeur capturée pour l’argument positionnel `name` |

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};
mount core.cli.json_schema;

let spec: CommandSpec = AppBuilder.new("wave", "Saluer une valeur, à la manière de Verum.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Qui saluer."))
    .flag(FlagBuilder.value("count", "Répéter la salutation N fois.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Supprimer le retour à la ligne final."))
    .build();

let app = App.from_spec(spec.clone());

// Mode test : analyser un argv fabriqué sans quitter.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Export JSON-schema sur la spécification (`render` ou `render_compact`).
let schema: Text = json_schema.render(&spec);
let compact: Text = json_schema.render_compact(&spec);
```

`FlagBuilder.value(...)` construit un drapeau doté d’une arité requise (`Arity.Exact(1)`). Appelez `.arity(Arity.optional())` lorsqu’un drapeau portant une valeur peut être omis d’`argv`, y compris pour les membres optionnels d’un groupe `ArgGroup.exclusive(...)`.

## API déclarative — dérivation `@command` {#declarative-api-command-derive}

:::caution{title="Statut de l’abaissement de l’attribut déclaratif"}
`@command` est câblé dans la passe `DeriveCommand` du compilateur pour les **types enregistrement**, générant une fabrique `__cli_spec_for_<TypeName>() -> CommandSpec`. Les énumérations de sous-commandes à type somme et les paramètres `Args` personnalisés directement sur `fn main` ne sont pas encore câblés ; pour des arbres complets de sous-commandes et une répartition personnalisée, construisez des spécifications avec `AppBuilder` et enregistrez des gestionnaires prenant `&HandlerContext`.
:::

`core.cli.derive` définit les assistants d’abaissement (`FieldKindHint`, `flag_from_meta`, `arg_from_meta`, `handler_ref`) ciblant la syntaxe d’attributs illustrée dans `core/cli/derive_example.vr` :

```verum
mount core.cli.runtime.HandlerContext;
mount core.cli.error.ExitCode;

@command(
    name = "demo",
    version = "1.0.0",
    about = "CLI de démonstration construite via la dérivation @command",
)
public type DemoCli is {
    @flag(short = 'v', long = "verbose", help = "Activer la sortie détaillée")
    verbose: Bool,

    @flag(long = "config", env = "DEMO_CONFIG", help = "Fichier de configuration")
    config: Maybe<Text>,

    @flag(long = "tag", help = "Étiquette répétable")
    tags: List<Text>,

    @arg(help = "Cible de compilation")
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

## Règles d’analyse et combinateurs (`core.cli.parser`) {#parsing-rules-and-combinators-core-cli-parser}

`parse_argv(root: &CommandSpec, argv: List<Text>) -> Result<ParseOutcome, ParseError>` consomme `argv[0]` comme nom du binaire et analyse les options de style GNU `getopt` :

- Options longues : `--flag value`, `--flag=value` (seul le premier `=` sépare le nom et la valeur, de sorte que `--mode=λ=x` produit `λ=x` et `--mode=` produit `""`), et `--no-flag` pour les drapeaux marqués `.negatable()`.
- Options courtes : `-f value`, `-fvalue` (valeur accolée) et interrupteurs regroupés `-abc` (chacun avec arité `Exactly(0)`).
- Courts-circuits intégrés : `--help` / `-h` (sauf `disable_help_flag`) et `--version` / `-V` (sauf `disable_version_flag`).
- Sentinelles : `--` met fin à l’analyse des options (les jetons suivants sont capturés dans `ParseOutcome`, lisibles via `trailing(&self) -> &List<Text>`, aux côtés de `command_path(&self) -> &List<Text>`, `help_requested(&self) -> Bool` et `version_requested(&self) -> Bool`), `-` isolé est traité comme positionnel, et `-1` est traité comme positionnel lorsque `allow_negative_numbers` est activé.

### Surface des combinateurs {#combinator-surface}

`Parser<A>` opère sur une tranche empruntée `tokens: &[Text]` à partir de l’indice `at` (`0` pour `main(args)` ou `1` pour sauter `argv[0]` depuis `env.args()`) :

| Variante `ParseStep<A>` | Signification |
| --- | --- |
| `Matched { value, next }` | Succès ; poursuivre l’analyse à l’indice `next` (qui peut égaler `tokens.len()`) |
| `Mismatch(error)` | Entrée refusée à `at` ; un autre combinateur peut essayer `at` |
| `Failed(error)` | Erreur d’analyse engagée (par exemple, un drapeau long correspondant sans sa valeur ou un indice hors bornes) |

Combinateurs intégrés : `arg(ArgSpec) -> ArgParser`, `flag(FlagSpec) -> FlagParser`, `optional<A, P>(inner: P) -> OptionalParser<A, P>` et `many<A, P>(inner: P) -> ManyParser<A, P>`. Chaque itération de `many` doit faire avancer `next > cursor` ; les correspondances sans progression renvoient `ParseStep.Failed`. `ParserTransformer` (`ParserTransformer.new(name)`) définit la forme de descripteur de transformateur.

## Protocoles d’arguments typés (`core.cli.types`) {#typed-argument-protocols-core-cli-types}

| Protocole / Type | Contrat |
| --- | --- |
| `FromArg` | `fn from_arg(s: &Text) -> Result<Self, ParseError>` et par défaut `fn arg_kind() -> ArgKind`. Implémentations intégrées : `Text`, `Int`, `Float`, `Bool` (`true`/`1`/`yes`/`y`/`on`, `false`/`0`/`no`/`n`/`off`), `Char`, `Maybe<T: FromArg>`, `List<Byte>`. |
| `ValueEnum` | Alphabet fixe de chaînes : `variants() -> List<Text>`, `from_variant(s: &Text) -> Result<Self, ParseError>`, `to_variant(&self) -> Text`. |
| `ArgKind` | Énumération de paramètre substitutif et d’indice de complétion (`Generic`, `TextKind`, `IntKind`, `FloatKind`, `BoolKind`, `PathKind`, `DirectoryKind`, `FileKind`, `HostnameKind`, `UrlKind`, `EmailKind`, `PortKind`, `DurationKind`, `DateTimeKind`, `EnumKind(List<Text>)`) avec `placeholder(&self) -> Text` et `tag(&self) -> Text`. |

## Modèle d’erreurs et codes de sortie (`core.cli.error`) {#error-model-and-exit-codes-core-cli-error}

`ParseError` (implémente `Display` et `Debug`) porte un `ParseErrorKind`, des champs optionnels `field` et `value`, un résumé lisible via `message(&self) -> &Text`, des indications ordonnées `diagnostics(&self) -> &[ParseDiagnostic]` (`DidYouMean`, `ExpectedOneOf`, `ValidRange`, `SeeHelp`, `Note`, chacune implémentant `to_text()`), et `exit_code(&self) -> ExitCode`. Les drapeaux inconnus et les sous-commandes inconnues joignent automatiquement des suggestions de distance de Levenshtein « vouliez-vous dire ».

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

### `ExitCode` (alignement sur `sysexits.h`) {#exitcode-sysexits-h-alignment}

`ExitCode` (implémente `Display` et `Debug`) associe chaque variante à son statut de sortie POSIX via `ExitCode.code(&self) -> Int`. Les assistants pratiques `ExitCode.ok()`, `ExitCode.usage()` et `ExitCode.fail()` construisent également `Ok`, `Usage` et `GenericError` ; les statuts arbitraires utilisent `ExitCode.Custom(n)` ou `core.base.env.exit(n)`.

| Variante | Code | Signification |
| --- | ---: | --- |
| `Ok` | 0 | Succès |
| `GenericError` | 1 | Erreur générique |
| `Usage` | 2 | Mauvais argv ou erreur d’analyse |
| `DataErr` | 65 | Données d’entrée invalides ou échec de raffinement |
| `NoInput` | 66 | Fichier d’entrée illisible |
| `NoUser` | 67 | Destinataire inconnu |
| `NoHost` | 68 | Hôte inconnu |
| `Unavailable` | 69 | Service indisponible |
| `Software` | 70 | Erreur logicielle interne |
| `OsErr` | 71 | Erreur au niveau du système d’exploitation |
| `CantCreate` | 73 | Impossible de créer la sortie |
| `IoErr` | 74 | Échec d’E/S générique |
| `TempFail` | 75 | Échec temporaire (réessayable) |
| `NoPerm` | 77 | Permission refusée |
| `ConfigErr` | 78 | Erreur de configuration |
| `SigInt` | 130 | Interrompu (`Ctrl-C`) |
| `SigTerm` | 143 | Terminé |
| `Custom(Int)` | *n* | Code de sortie personnalisé |

`ParseErrorKind` fournit 13 variantes (`UnknownFlag`, `UnknownSubcommand`, `MissingRequired`, `MissingValue`, `InvalidValue`, `DuplicateFlag`, `TooFewValues`, `TooManyValues`, `RefinementFailed`, `MutexConflict`, `RequiresMissing`, `NotATty`, `InternalError`) avec `to_exit(&self) -> ExitCode` et `tag(&self) -> Text`.

## Contexte, drapeaux persistants et crochets de cycle de vie (`core.cli.context`) {#context-persistent-flags-and-lifecycle-hooks-core-cli-context}

| Type | API | Rôle |
| --- | --- | --- |
| `CliContext` | `new(app_name)`, `with_version(v)`, `with_tty(stdout, stderr, stdin)`, `with_color(color)` | Métadonnées globales d’application pour TTY, couleur et identité |
| `GlobalFlags` | `empty()`, `from_outcome(cmd, path, outcome)`, `switch_set(&long)`, `value(&long)` | Instantané matérialisé de tous les drapeaux `persistent` capturés le long du chemin de commande actif |
| `HookOutcome` | `HookContinue`, `HookSkip`, `HookAbort(Int)` | Décision de contrôle d’un crochet de cycle de vie (`HookAbort` porte le code de sortie) |
| `Hook` | `fn(&CliContext) -> HookOutcome` | Type de fonction crochet |
| `LifecycleHooks` | `new()`, `add_before_args_parse`, `add_before_run`, `add_after_run`, `add_on_error`, `run_chain(&hooks, &ctx)` | Chaînes ordonnées de crochets de cycle de vie (s’arrêtent au premier résultat différent de `HookContinue`) |

## Entrées suivies par souillure (`core.cli.tainted`) {#taint-tracked-input-core-cli-tainted}

`Tainted<T>` enveloppe une entrée CLI non fiable avec une étiquette de provenance `origin: Text` (`Tainted.new(inner, origin)`, `origin(&self) -> &Text`, `into_unchecked(self) -> T`). Parce que `Tainted<Text>` n’implémente pas `core.shell.escape.ShellEscape`, le passer directement dans `sh#"..."` provoque une erreur de typage tant qu’il n’est pas assaini :

| Méthode sur `Tainted<Text>` | Type de retour | Comportement |
| --- | --- | --- |
| `sanitize_shell(self)` | `Result<Text, Text>` | N’accepte que les octets dans `[A-Za-z0-9._/:=-]` (aucun métacaractère shell ni espace) ; renvoie `Result.Err` nommant `origin` sinon |
| `quote_shell(self)` | `Text` | Enveloppe la chaîne entre guillemets simples POSIX, en échappant les `'` internes par `'\''` |
| `sanitize_filename(self)` | `Result<Text, Text>` | N’accepte que les octets dans `[A-Za-z0-9._/-]` ; rejette tout autre caractère avec `Result.Err` |

```verum
mount core.cli.tainted.Tainted;

let untrusted = Tainted.new("report-2025.log", "arg:file");
let safe_name = untrusted.sanitize_filename()?;
let quoted = Tainted.new("it's a file", "flag:--note").quote_shell();
assert_eq(quoted, "'it'\\''s a file'");
```

## Résolution de configuration (`core.cli.config`) {#configuration-resolution-core-cli-config}

`core.cli.config` résout les valeurs des drapeaux à travers des couches de priorité ordonnées avec suivi de provenance par clé :

| Type | API / Variantes | Rôle |
| --- | --- | --- |
| `ConfigSource` | `CliSource`, `EnvSource(prefix: Text)`, `FileSource(FilePathOrPath)`, `DefaultSource` | Couche de résolution (`EnvSource` utilise `FlagSpec.env_fallback` ou dérive `<prefix><UPPER_LONG>`) |
| `FilePathOrPath` | `FileText(Text)`, `FileLazy(fn() -> Maybe<Text>)` | Chemin de fichier de configuration statique ou calculé paresseusement |
| `SourceTag` | `FromCli`, `FromEnv(Text)`, `FromFile(Text)`, `FromDefault` ; `to_text(&self)` | Étiquette de provenance pour une valeur résolue |
| `ResolvedValue` | `{ value: Text, source: SourceTag }` | Valeur appariée à sa source gagnante |
| `ResolvedConfig` | `get(&key) -> Maybe<&ResolvedValue>`, `get_text(&key) -> Maybe<Text>`, `debug_render(&self) -> Text` | Table de consultation résolue indexée par `config_path` (ou nom long du drapeau) |
| `ConfigResolver` | `new()`, `add_source(src)`, `default_chain()`, `resolve(&cmd, &outcome) -> Result<ResolvedConfig, ParseError>` | Parcourt les sources par ordre de priorité le long de `outcome.command_path` |

:::note{title="Statut de FileSource"}
`ConfigSource.FileSource` est accepté dans une chaîne `ConfigResolver`, mais renvoie actuellement `Maybe.None` sans lire les fichiers sur disque. `CliSource`, `EnvSource` et `DefaultSource` résolvent des valeurs réelles.
:::

## Complétions, pages man et schéma JSON {#completions-man-pages-and-json-schema}

### Complétions shell (`core.cli.completion`) {#shell-completions-core-cli-completion}

`render(cmd: &CommandSpec, shell: Shell) -> Text` émet des scripts de complétion pour six shells cibles : `Shell.Bash`, `Shell.Zsh`, `Shell.Fish`, `Shell.PowerShell`, `Shell.Nushell` et `Shell.Elvish` (chacun prenant en charge `shell.name() -> Text`).

### Pages man (`core.cli.manpage`) {#man-pages-core-cli-manpage}

`render(cmd: &CommandSpec, section: Section) -> Text` émet un document groff/troff comportant les sections `NAME`, `SYNOPSIS`, `DESCRIPTION`, `OPTIONS`, `COMMANDS`, `EXAMPLES`, `ENVIRONMENT`, `EXIT STATUS` et `AUTHOR`. `Section` couvre `UserCommands` (1), `SystemCalls` (2), `LibraryCalls` (3), `SpecialFiles` (4), `FileFormats` (5), `Games` (6), `Misc` (7) et `SystemAdmin` (8), avec `section.number() -> Int`.

### Schéma JSON (`core.cli.json_schema`) {#json-schema-core-cli-jsonschema}

`render(&spec) -> Text` produit du JSON indenté incluant `name`, `about`, `version`, `author`, `long_about`, `aliases`, `args`, `flags` (avec arité, genre, indicateurs persistent/counter/repeated/negatable, raffinements et valeurs de repli d’environnement), `groups`, `subcommands` et `hidden`. `render_compact(&spec) -> Text` émet un objet résumé sur une seule ligne.

## En-tête de script en ligne (`core.cli.frontmatter`) {#inline-script-frontmatter-core-cli-frontmatter}

`core.cli.frontmatter.parse(source: &Text) -> Result<Frontmatter, FrontmatterError>` extrait les blocs de métadonnées après un shebang `#!` optionnel, prenant en charge à la fois les blocs `//! ---` ... `//! ---` et `// /// script` ... `// ///`.

| Type | Champs / Variantes | Notes |
| --- | --- | --- |
| `Frontmatter` | `name: Maybe<Text>`, `version: Maybe<Text>`, `description: Maybe<Text>`, `requires_verum: Maybe<Text>` (`requires-verum` ou `verum`), `requires_cogs: List<Text>` (`requires-cogs` ou `dependencies`), `extras: Map<Text, Text>` ; constructeur `Frontmatter.empty()` | Sous-ensemble plat clé/valeur et tableaux de chaînes (pas un analyseur TOML général) |
| `FrontmatterError` | `NoFrontmatter`, `MissingClosing`, `InvalidLine(Int, Text)`, `DuplicateKey(Text)` ; méthode `to_text(&self) -> Text` | Implémente `Display`, `Debug`, `PartialEq` et `Eq` ; renvoyé en cas de marqueurs manquants, lignes mal formées ou clés dupliquées |

## Hôte REPL interactif (`core.cli.repl`) {#interactive-repl-host-core-cli-repl}

`core.cli.repl` transforme n’importe quelle `App` en un shell interactif en mode ligne qui réutilise le `CommandSpec` et le registre de gestionnaires de l’application :

| Élément | Signature / Variantes | Rôle |
| --- | --- | --- |
| `ReplConfig` | `new(app_name: Text)`, `with_prompt(p: Text)`, `with_history(Bool)`, `with_history_max(Int)`, `with_verbose_errors(Bool)`, ainsi que les accesseurs `prompt()`, `enable_history()`, `history_max()`, `verbose_errors()` | Configuration de session (par défaut : invite `"<app_name>> "`, historique activé avec plafond `1000`, `verbose_errors = false`) |
| `ReplState` | `new(cfg: ReplConfig)`, `push_history(&mut self, line: Text)`, `history(&self) -> &List<Text>` | Tampon d’historique en session |
| `LineAction` | `Quit`, `Skip`, `ShowHelp`, `ShowHistory`, `Forward(List<Text>)` | Classification d’une ligne d’entrée brute |
| `classify` | `fn(line: &Text) -> LineAction` | Reconnaît `:exit`/`:quit`/`:q`, `:help`/`?`, `:history`/`:h`, ou transmet les jetons argv |
| `tokenise` | `fn(line: &Text) -> List<Text>` | Découpe les jetons séparés par des espaces tout en respectant les segments entre guillemets doubles `"..."` |
| `run` | `fn(app: &App, cfg: ReplConfig) -> ExitCode` | Lit les lignes de stdin, répartit via `app.try_run` et renvoie le `ExitCode` du dernier gestionnaire |

## Validation des raffinements (`core.cli.refinement`) {#refinement-validation-core-cli-refinement}

`core.cli.refinement` associe les métadonnées `RefinementHandle` à des validateurs à l’exécution (`TextPredicate` = `fn(&Text) -> Result<Unit, Text>`) :

| Élément | Signature | Comportement |
| --- | --- | --- |
| `PredicateRegistry` | `new()`, `register(name: Text, p: TextPredicate) -> PredicateRegistry`, `lookup(&self, name: &Text) -> Maybe<TextPredicate>` | Associe les noms de champs/drapeaux à des fonctions de prédicat à l’exécution |
| `validate_value` | `fn(field_name: &Text, value: &Text, refinement: &Maybe<RefinementHandle>, registry: &PredicateRegistry) -> Result<Unit, ParseError>` | Recherche `field_name` lorsqu’un raffinement est présent et traduit les échecs en `ParseError.refinement_failed` (laisse passer si aucun prédicat n’est enregistré) |
| `validate_int_range` | `fn(v: &Text, lo: Int, hi: Int) -> Result<Unit, Text>` | Vérifie l’analyse entière et l’intervalle fermé `[lo, hi]` |
| `validate_float_range` | `fn(v: &Text, lo: Float, hi: Float) -> Result<Unit, Text>` | Vérifie l’analyse flottante et l’intervalle fermé `[lo, hi]` |
| `validate_text_length` | `fn(v: &Text, min_len: Int, max_len: Int) -> Result<Unit, Text>` | Vérifie que `v.len()` appartient à `[min_len, max_len]` |
| `validate_one_of` | `fn(v: &Text, values: &List<Text>) -> Result<Unit, Text>` | Vérifie l’appartenance exacte à `values` |

## Vérification statique de grammaire (`verify`, `sat`, `smt_verify`) {#static-grammar-verification-verify-sat-smtverify}

`core.cli` fournit deux couches complémentaires de vérification de l’arbre de commandes adossées à un solveur SAT propositionnel DPLL autonome. Toutes les vérifications renvoient un `VerificationReport` dont `is_clean(&self) -> Bool` indique si un constat `Severity.Error` a été enregistré, et dont `to_text(&self) -> Text` affiche des chemins tels que `error [tool > stage]: group 'one' references unknown flag '--missing'`.

### Vérification structurelle (`core.cli.verify`) {#structural-verification-core-cli-verify}

`core.cli.verify.verify(cmd: &CommandSpec) -> VerificationReport` parcourt la racine et toutes les sous-commandes dans l’ordre de déclaration, en vérifiant :

- Aucun nom long de drapeau en double au sein d’une commande.
- Aucune lettre courte de drapeau en double au sein d’une commande.
- Chaque membre d’`ArgGroup` nomme un drapeau long existant.
- Aucun drapeau requis n’est directement en `conflicts_with` avec un autre drapeau requis.

Types : `Severity` (`Error`, `Warning`, `Info`), `Finding` (accesseurs `severity(&self) -> &Severity`, `where_(&self) -> &Text`, `message(&self) -> &Text`), `VerificationReport` (`empty()`, `findings(&self) -> &List<Finding>`, `is_clean()`, `to_text()`).

### Solveur SAT propositionnel (`core.cli.sat`) {#propositional-sat-solver-core-cli-sat}

Une `BoolFormula` possède ses opérandes (`True`, `False`, `Var(Text)`, `Not(Heap<BoolFormula>)`, `And(List<BoolFormula>)`, `Or(List<BoolFormula>)`, `Iff { left, right }`). Les évaluateurs empruntent `&BoolFormula`, si bien que le même arbre de formule peut être interrogé à répétition. Sous une affectation partielle, `evaluate(&formula, &assignment) -> EvalResult` renvoie `EvalResult.Unknown` chaque fois qu’un opérande nécessaire pour déterminer le résultat n’est pas affecté.

| Groupe | Fonctions |
| --- | --- |
| Constructeurs | `lit_true()`, `lit_false()`, `var(name)`, `not_(f)`, `and_(fs)`, `or_(fs)`, `imply_(a, b)`, `iff(a, b)` |
| Assistants de cardinalité | `at_most_one(&vars)`, `at_least_one(&vars)`, `exactly_one(&vars)` |
| Résolution et inspection | `collect_vars(&f)`, `evaluate(&f, &assignment) -> EvalResult`, `solve(&f) -> SatResult`, `is_sat(&f)`, `is_unsat(&f)`, `find_model(&f) -> Maybe<Map<Text, Bool>>`, `is_valid(&f)`, `render_assignment(&assignment) -> Text` |

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

### Cohérence des contraintes (`core.cli.smt_verify`) {#constraint-coherence-core-cli-smtverify}

`core.cli.smt_verify` encode les drapeaux requis, les contraintes `ArgGroup`, les implications `requires` et les exclusions `conflicts_with` dans une formule propositionnelle et vérifie les variantes `Property` sélectionnées sur l’arbre de commandes :

| Élément | Signification |
| --- | --- |
| `Property.CoherentGrammar` | Au moins une invocation valide satisfait toutes les contraintes de drapeaux et de groupes |
| `Property.MutexCoverage` | Chaque groupe `GroupKind.Exclusive` interdit d’activer simultanément n’importe quelle paire de ses membres |
| `Property.RequiredReachable` | Chaque drapeau requis peut être vrai dans au moins une invocation valide |
| `Property.RequiredNoConflict` | Aucune chaîne transitive `requires` / `conflicts_with` ne rend les drapeaux requis conjointement insatisfiables |
| `all_properties()` | Renvoie une `List<Property>` contenant les quatre propriétés |
| `verify_smt(&cmd, &properties)` | Exécute les vérifications SAT demandées sur l’arbre de commandes |
| `verify_smt_all(&cmd)` | Exécute les quatre propriétés |
| `verify_full(&cmd, &properties)` | Compose la vérification structurelle `verify(&cmd)` suivie de `verify_smt(&cmd, &properties)` |

Sous macOS, l’exécution native de clients de vérification profondément imbriqués peut se terminer avant de renvoyer un rapport ; exécutez les suites de vérification dans l’interpréteur lors de la validation de grands arbres imbriqués.

## Intégration des permissions (`core.cli.permissions`) {#permissions-integration-core-cli-permissions}

`core.cli.permissions` définit des capacités `Permission` à gros grain (`NoPerm`, `FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`, `ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, chacune avec `.name() -> Text`), un conteneur `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(p)`, `allows(&p)`), et `check_command(&spec, &required, &policy) -> Result<Unit, ParseError>` :

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Récupérer des données distantes");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` renvoie `Result.Err(ParseError)` en nommant la première permission manquante ; les applications traduisant directement les refus en code de sortie de processus utilisent `ExitCode.NoPerm` (`77`). Pour le bac à sable de script `--allow=<scope>[=<targets>]` et `--deny-all` imposé par la CLI, voir [Mode script et permissions](../getting-started/script-mode.md).

## Registre de greffons et sous-commandes externes (`core.cli.plugin`) {#plugin-registry-and-external-subcommands-core-cli-plugin}

`core.cli.plugin` fournit deux mécanismes explicites :

- **Manifestes de greffons en processus :** `PluginManifest.new(name, version)` détient les métadonnées du greffon et les sous-commandes `CommandSpec` fournies ; `PluginRegistry.new()`, `.install(manifest)`, `.count()` et `.attach_to(&mut root_spec)` fusionnent ces sous-commandes dans une spécification racine. Il n’existe pas de `discover()` automatique sur les cogs ou le système de fichiers.
- **Recherche de chemin de sous-commande externe :** `resolve_external(app_name: &Text, subcmd: &Text) -> Maybe<Text>` découpe `$PATH` (sur `:` sous Unix, `;` sous Windows) et formate `<dir>/<app_name>-<subcmd>`. Actuellement, elle renvoie le premier chemin candidat non vide construit à partir de `$PATH` sans vérifier l’existence du fichier ni les droits d’exécution sur disque — les appelants doivent vérifier le chemin renvoyé avec `core.io.fs` avant de lancer le processus.

## Assistants de test (`core.cli.testing`) {#testing-helpers-core-cli-testing}

`core.cli.testing` fournit l’analyse d’argv en processus, le fuzzing et la comparaison par instantanés (`try_parse`, `argv_of`, `fuzz_one`, `snapshot_help`, `snapshot_text`, `SimResult`, `ArgvFuzzCallback`) :

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.error.{ExitCode, ParseError};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Saluer")
        .arg(ArgSpec.required("name", "Qui saluer"))
        .flag(FlagBuilder.value("count", "Nombre de répétitions").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Utilisez `snapshot_help(&spec, &expected)` ou `snapshot_text(&actual, &expected, &label)` pour comparer l’aide, les complétions ou la page man générées à une chaîne attendue.

## Statut {#status}

| Sous-module | Statut | Suite de conformité |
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
| `core.cli.runtime` (y compris `prelude`, `example`) | **partial** | [core-tests/cli/runtime](https://github.com/verum-lang/verum/tree/main/core-tests/cli/runtime) |
| `core.cli.tainted` | **partial** | [core-tests/cli/tainted](https://github.com/verum-lang/verum/tree/main/core-tests/cli/tainted) |
| `core.cli.refinement` | **partial** | [core-tests/cli/refinement](https://github.com/verum-lang/verum/tree/main/core-tests/cli/refinement) |
| `core.cli.verify` | **partial** | [core-tests/cli/verify](https://github.com/verum-lang/verum/tree/main/core-tests/cli/verify) |
| `core.cli.json_schema` | **partial** | [core-tests/cli/json_schema](https://github.com/verum-lang/verum/tree/main/core-tests/cli/json_schema) |
| `core.cli.types` | **partial** | [core-tests/cli/types](https://github.com/verum-lang/verum/tree/main/core-tests/cli/types) |
| `core.cli.testing` | **partial** | [core-tests/cli/testing](https://github.com/verum-lang/verum/tree/main/core-tests/cli/testing) |

## Voir aussi {#see-also}

- [Mode script](../getting-started/script-mode.md) — scripts en fichier unique compatibles shebang avec permissions d’en-tête.
- [`core.shell`](./shell.md) — scripts shell typés, pipelines de commandes et assistants `core.shell.script`.
- [`core.term`](./term.md) — stylisation du terminal, base de la sortie adaptative de `core.cli.help`.
- [Livre de recettes : construire un outil CLI](../cookbook/cli-tool.md) — exemple complet de bout en bout.
