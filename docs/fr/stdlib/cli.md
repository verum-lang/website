---
sidebar_position: 30
title: "core.cli — framework CLI déclaratif"
description: "Construire des outils en ligne de commande à la manière de Verum : protocoles d’arguments typés (FromArg / ValueEnum), constructeur fluide AppBuilder.new, analyseur à base de combinateurs, diagnostics « vouliez-vous dire », codes de sortie alignés sur sysexits et syntaxe déclarative @command."
status: regression-only
slug: "/fr/docs/stdlib/cli"
locale: "fr"
canonicalId: "stdlib/cli"
canonicalSha256: "d8f296fb2ace661d"
---

# `core.cli` — framework CLI déclaratif {#core-cli-declarative-cli-framework}

`core.cli` est la boîte à outils de première classe de Verum pour construire des outils en ligne
de commande. Elle traite la CLI comme une surface typée — chaque drapeau, argument
et sous-commande est une spécification déclarative que l’environnement d’exécution résout en une
valeur analysée accompagnée de diagnostics structurés — et elle laisse l’analyse ad hoc
à la Rust via `args.next()` dans le coin des tests du compilateur, là où est sa
place.

> **Point d’entrée en une ligne.** `mount core.cli.*;` importe tout ce dont
> un script a besoin : types, constructeur, environnement d’exécution, modèle d’erreurs,
> moteur de rendu de l’aide. Pas de second cog, pas de valse de macro-procédures.

## 1. Le modèle mental {#1-the-mental-model}

Un programme CLI est un arbre de commandes. Chaque commande porte :

- **Des drapeaux** — options longues (`--verbose`) et/ou courtes (`-v`)
  qui peuvent prendre des valeurs (`--output FILE`).
- **Des arguments positionnels** — obligatoires ou facultatifs, avec une
  **arité** facultative (unique, répété, tout le reste).
- **Des sous-commandes** — commandes enfants dans lesquelles l’analyseur descend récursivement.
- **Un gestionnaire** — une fonction Verum qui reçoit l’enregistrement
  d’arguments analysé ainsi qu’un contexte, et renvoie un `ExitCode`.

Tout le reste (texte d’aide, complétions, pages man, description JSON-schema,
mode à blanc) est dérivé de cette spécification par l’environnement
d’exécution.

### Lire les arguments dans `main` {#read-arguments-in-main}

Dans l’interpréteur et les exécutables natifs macOS, `fn main()` peut lire
`core.base.env.args()`. Son premier élément est le nom du programme.

Sur les deux, `fn main(args: List<Text>) -> Int` reçoit une liste détenue des
arguments utilisateur dans l’ordre. Le premier argument utilisateur est `args[0]`. Ne passer
aucun argument donne une liste vide. Une chaîne vide compte tout de même pour un
argument. L’entier renvoyé fixe le code de sortie.

Un exécutable natif macOS rejette l’UTF-8 invalide avant d’appeler ce point
d’entrée. Les compilations natives Windows rejettent cette signature car le code de démarrage
ne peut pas fournir la liste d’arguments. Utilisez `fn main()` pour cette cible.

### Vérifier un arbre de commandes {#verify-a-command-tree}

`core.cli.verify.verify(&command)` vérifie la racine et chaque sous-commande dans
l’ordre de déclaration. `VerificationReport.is_clean()` indique s’il a trouvé une
erreur. `to_text()` inclut le chemin complet de la commande, tel que
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` parcourt le même
arbre. `Property.RequiredReachable` vérifie si chaque drapeau obligatoire peut
participer à une invocation valide.

Le diagnostic pour un drapeau long dupliqué inclut le chemin de la commande et le
nom du drapeau répété. Sur macOS, l’exécution native d’un client de vérification
imbriqué peut s’arrêter avant de renvoyer un rapport.

### Interroger une contrainte booléenne {#query-a-boolean-constraint}

Un `BoolFormula` possède ses opérandes. Utilisez `iff` pour l’équivalence et
`imply_` pour l’implication. L’évaluateur emprunte une formule, vous pouvez donc
poser plusieurs questions sur le même arbre. Sous une affectation partielle,
`evaluate` renvoie `EvalResult.Unknown` lorsque l’un ou l’autre côté d’une
équivalence reste indéterminé.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` renvoie une affectation satisfaisante lorsqu’il en existe une.
`is_valid(&formula)` recherche un contre-exemple et renvoie vrai
lorsque chaque affectation satisfait la contrainte.

## 2. API déclarative — dérivation `@command` (Phase 1) {#2-declarative-api-command-derive-phase-1}

:::caution{title="Syntaxe déclarative"}
Le compilateur ne génère pas d’analyseur de commande à partir de `@command`.
L’exemple ci-dessous illustre la syntaxe. Un gestionnaire prenant un enregistrement
`Args` personnalisé ne peut pas servir de point d’entrée du programme.

La déclaration dans `core/cli/derive_example.vr` utilise `=` pour les arguments
d’attribut et un gestionnaire nommé prenant `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// Qui saluer.
    @arg(positional, required) name: Text,

    /// Répéter la salutation N fois.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Supprimer le saut de ligne final.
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

L’attribut `@command` illustre la surface déclarative envisagée, qui reflète
une chaîne `AppBuilder` produisant un `CommandSpec` et une `App` pour
`core.cli.runtime`.

## 3. API constructeur — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Lorsque vous avez besoin d’un contrôle total — génération programmatique de
spécifications, enregistrement dynamique de sous-commandes, logique de
complétion personnalisée — construisez directement l’arbre de commandes avec
`AppBuilder` :

Le constructeur est `AppBuilder`, et il prend le nom ET la description en
une ligne ensemble — il n’y a pas d’étape `.about(…)`. Le caractère
valeur ou interrupteur d’un drapeau est choisi par son CONSTRUCTEUR (`FlagSpec.value` contre
`FlagSpec.switch`), et non par un constructeur `.takes_value()`, et chaque constructeur
de spécification prend son texte d’aide comme deuxième argument.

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

`AppBuilder.build()` renvoie une **`CommandSpec`** — la description de
la commande — et `App.from_spec` la transforme en un `App` exécutable.
`App` n’est pas générique : il vaut `{ spec, registry, style }`, et les gestionnaires
sont attachés via `.register(name, handler)`.

Les constructeurs par argument sont `ArgBuilder` et `FlagBuilder` ; chacun se termine
par `.build()` et produit la spécification correspondante. Utilisez directement les constructeurs
`ArgSpec` / `FlagSpec` lorsque vous n’avez besoin d’aucune étape supplémentaire :

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Un `App` peut être invoqué de plusieurs façons :

```verum
// Standard : analyser argv depuis `env`, répartir et quitter le processus.
// `run_or_exit` renvoie `!` — il ne revient pas. En interne il
// lit `env.args()`, appelle `try_run` et passe `code.code()` à
// `env.exit`.
app.run_or_exit();

// Mode test : analyser un vecteur argv fabriqué et récupérer le code de sortie
// au lieu de quitter. Utilisé dans `@test` et les harnais de tests de référence.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Export JSON-schema : une spécification se sérialise en un schéma stable pour
// les éditeurs / shells / moteurs de complétion. C’est une fonction libre sur
// la SPEC, et non une méthode sur l’app —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Un drapeau long prenant une valeur accepte aussi bien `--mode value` que `--mode=value`.
Seul le premier signe égal sépare le nom de la valeur. Par exemple,
`--mode=λ=x` fournit `λ=x`, et `--mode=` fournit une valeur vide.
L’analyseur de commandes et le combinateur de drapeaux utilisent la même règle.

Un combinateur d’analyse lit une tranche partagée de jetons argv. Appelez
`parser.parse(tokens, at)` avec la position 0 pour la liste passée à
`main(args: List<Text>)` ou la position 1 pour ignorer le nom du programme dans
`env.args()`. Le résultat est un
`core.cli.parser.ParseStep<A>` comportant trois variantes.

| Résultat | Signification |
| --- | --- |
| `Matched { value, next }` | L’analyseur a produit une valeur. Poursuivre à `next`, qui peut égaler la longueur de la tranche. Une valeur peut emprunter depuis l’entrée. |
| `Mismatch(error)` | L’analyseur a décliné l’entrée à la position de départ. Un autre analyseur peut essayer cette position. |
| `Failed(error)` | L’analyseur signale une erreur engagée, telle qu’un drapeau long reconnu auquel il manque sa valeur. |

Par exemple, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
collecte les valeurs `--mode` consécutives et s’arrête au premier jeton
différent. Chaque répétition réussie doit avancer dans la tranche. Une
position invalide ou une correspondance qui ne progresse pas produit `Failed`.

Utilisez `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
pour lire au plus une occurrence. Lorsque le drapeau est absent, le résultat
contient `Maybe.None` et la position d’origine. Un drapeau présent avec une
valeur manquante signale son erreur à travers les deux combinateurs.

## 4. Le modèle d’erreurs {#4-the-error-model}

`App.try_run` renvoie une `ParseError` lorsque l’analyse des arguments échoue. Utilisez
`message()` pour emprunter son résumé et `diagnostics()` pour emprunter la tranche
ordonnée des indices. Chaque indice peut se mettre en forme avec `to_text()`. Le type
d’erreur détermine le statut de sortie via `exit_code()`. Par exemple, un
drapeau inconnu correspond à `ExitCode.Usage`, dont le code numérique est 2.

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

## 5. Modules en couches {#5-layered-modules}

Lorsque vous souhaitez n’importer que ce dont vous avez besoin, le framework expose
chaque composant comme un sous-module de `core.cli` :

| Module | Rôle |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | protocoles `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | analyseur argv à base de combinateurs (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | moteur de rendu d’aide adaptatif (utilise `core.term.style`) |
| `core.cli.builder`      | chaîne fluide `AppBuilder.new(…)` |
| `core.cli.runtime`      | environnement d’exécution `App` + répartiteur `HandlerContext` |
| `core.cli.derive`       | prise en charge des métadonnées derive `@command` |
| `core.cli.completion`   | génération de scripts de complétion shell (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | moteur de rendu au format `man(1)` |
| `core.cli.config`       | résolution de fichiers de configuration de style XDG |
| `core.cli.frontmatter`  | analyseur de blocs de métadonnées `//! ---` (sous-ensemble TOML) pour CLI bibliothèque |
| `core.cli.permissions`  | contrôles de commandes à gros grain `Permission` / `PermissionPolicy` |
| `core.cli.repl`         | hôte REPL interactif |
| `core.cli.plugin`       | modèle explicite `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema`  | export JSON-schema de toute spécification `CommandSpec` |
| `core.cli.refinement`   | validateurs d’arguments à types de raffinement (`Int { self > 0 }`, etc.) |
| `core.cli.testing`      | assistants de parsing, de fuzzing et d’instantanés pour `@test` |

## 6. Discipline des codes de sortie {#6-exit-code-discipline}

Les CLI Verum suivent la famille BSD `sysexits.h`. `ExitCode` porte
le catalogue canonique :

| Variante | Code | Quand |
|---|---:|---|
| `Ok` | 0 | succès |
| `GenericError` | 1 | erreur générique |
| `Usage` | 2 | mauvais argv / erreur d’analyse |
| `DataErr` | 65 | données d’entrée invalides |
| `NoInput` | 66 | fichier d’entrée illisible |
| `NoUser` | 67 | destinataire inconnu |
| `NoHost` | 68 | hôte inconnu |
| `Unavailable` | 69 | service indisponible |
| `Software` | 70 | erreur logicielle interne |
| `OsErr` | 71 | erreur au niveau du SE |
| `CantCreate` | 73 | impossible de créer la sortie |
| `IoErr` | 74 | échec d’E/S générique |
| `TempFail` | 75 | échec temporaire (réessayer) |
| `NoPerm` | 77 | permission refusée |
| `ConfigErr` | 78 | erreur de configuration |
| `SigInt` | 130 | interrompu (Ctrl-C) |
| `SigTerm` | 143 | terminé |
| `Custom(Int)` | *n* | tout code que le catalogue ci-dessus ne nomme pas |

`ExitCode` ne se convertit que dans un sens : `code(&self) -> Int` donne
le numéro POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). Il n’existe pas de
`from_raw` ; pour quitter avec un numéro que l’énumération ne nomme pas, appelez
directement `env.exit(n)`.

## 7. Intégration des permissions {#7-permissions-integration}

`core.cli.permissions` définit des capacités `Permission` à gros grain
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), un
conteneur `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`) et `check_command(&spec, &required, &policy)` :

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` retourne `Result.Err(ParseError)` en nommant la première
permission manquante ; les applications qui traduisent directement un refus en
code de sortie utilisent `ExitCode.NoPerm` (`77`). Pour le bac à sable de
scripts appliqué par la CLI via `--allow=<scope>[=<targets>]` et `--deny-all`,
voir [Permissions en mode script](../getting-started/script-mode.md).

## 8. Tests {#8-testing}

`core.cli.testing` fournit des assistants en mémoire pour l’analyse d’argv, le
fuzzing et les instantanés (`try_parse`, `argv_of`, `fuzz_one`,
`snapshot_help`, `snapshot_text`, `SimResult`) :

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

Utilisez `snapshot_help(&spec, &expected)` ou
`snapshot_text(&actual, &expected, &label)` pour comparer l’aide, la complétion
ou la page de manuel générée avec une chaîne attendue.

## 9. Découverte de greffons {#9-plugin-discovery}

La bibliothèque standard fournit un registre explicite de greffons pour les applications
qui assemblent leur propre surface de commandes.

`core.cli.plugin` modélise les greffons plutôt que de les rechercher :
`PluginManifest.new(name, version)`, et un `PluginRegistry` dans lequel vous
appelez `install`, demandez `count`, et `attach_to` sur une `CommandSpec`.
Énumérer ce qui se trouve réellement sur `PATH` n’en fait pas partie — il n’existe pas de
`discover()`, et le registre est alimenté par l’appelant.

## 10. Voir aussi {#10-see-also}

- [Mode script](../getting-started/script-mode.md) — le mode
  mono-fichier compatible shebang de Verum qui utilise `core.cli` sous
  le capot.
- [`core.term`](./term.md) — mise en forme du terminal, base du
  rendu de `core.cli.help`.
- [Livre de recettes : construire un outil CLI](../cookbook/cli-tool.md) — un
  exemple complet commenté.
