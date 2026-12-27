---
sidebar_position: 11
title: Configuration du linter
description: "Documentation Verum : Configuration du linter."
locale: "fr"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/fr/docs/reference/lint-configuration"
---

# Configuration `[lint]` {#lint-configuration}

`verum lint` lit sa politique depuis le bloc `[lint]` dans `verum.toml`,
ou — si vous préférez garder le manifeste épuré — depuis un fichier dédié
`.verum/lint.toml`. Le schéma suit celui du reste du manifeste
(`[verify]`, `[linker]`, `[codegen]`), de sorte que sa prise en main est
immédiate dès que vous avez configuré quoi que ce soit d'autre en Verum.

Ce qui le distingue des linters que vous avez déjà utilisés, c'est que ses
règles **comprennent le langage** d'une manière inaccessible à un visiteur AST
générique :

- **Sensibles aux raffinements** — les règles peuvent lire la forme des
  prédicats (`Int{ x > 0 }`) et réagir aux contraintes redondantes ou
  manquantes.
- **Sensibles aux capacités** — les règles `[lint.capability_policy]` sont
  configurées pour des annotations explicites de capacité (note : `@cap(...)`
  n'est actuellement pas enregistré dans le validateur d'attributs et émet
  `W0400` ; voir le [registre d'attributs](/fr/docs/reference/attribute-registry)).
- **Sensibles aux contextes** — la clause `using [Database, Logger]` est une
  entrée de règle de premier ordre.
- **Sensibles aux niveaux CBGR** — les références gérées `&` (~15 ns), `&checked`
  (0 ns) et `&unsafe` apparaissent dans les diagnostics, avec des règles de
  budget imposant des plafonds de coût par module.

La référence ci-dessous documente le schéma complet de configuration de `verum lint`.

## Démarrage rapide {#quick-start}

Les valeurs par défaut sont saines — un projet sans bloc `[lint]` utilise le
préréglage `recommended`. Pour personnaliser :

```toml
# verum.toml
[lint]
extends = "recommended"           # ou "minimal" | "strict" | "relaxed"

# ajuster la sévérité par règle
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# paramètres spécifiques à une règle
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# surcharges par fichier
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

C'est tout. Les sections suivantes présentent chaque paramètre disponible.

### Exemple exécutable sans avertissement du linter {#runnable-lint-clean-example}

Enregistrez le fichier suivant et exécutez `verum lint` avec `verum run` pour confirmer que les types raffinés, les paramètres empruntés et les assertions explicites passent sans erreur avec les préréglages `recommended` et `strict` :

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## Bloc `[lint]` de premier niveau {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # préréglage de base (§ Préréglages)
disabled = []                     # règles à désactiver (synonyme : severity = "off")
denied   = ["deprecated-syntax"]  # règles forcées à la sévérité error
allowed  = []                     # règles ignorées (verbes de classe « allow »)
warned   = []                     # règles forcées à warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Clé | Type | Défaut | Signification |
|-----|------|--------|---------------|
| `extends` | chaîne | `"recommended"` | Préréglage intégré dont hériter. Voir [§ Préréglages](#presets). |
| `disabled` | liste de chaînes | `[]` | Règles à désactiver entièrement. Même effet que `severity.<rule> = "off"`. |
| `denied` | liste de chaînes | `[]` | Force la sévérité à `error`. |
| `warned` | liste de chaînes | `[]` | Force la sévérité à `warn`. |
| `allowed` | liste de chaînes | `[]` | Passe sous silence (synonyme de `disabled` ; convention libtest). |
| `include` | liste de globs | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Fichiers parcourus par le linter. |
| `exclude` | liste de globs | `["target/**", "vendor/**"]` | Soustraits de `include`. |

## Sévérité par règle {#per-rule-severity}

Remplacez le niveau par défaut d'une règle sans la désactiver :

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # équivalent à disabled = ["todo-in-code"]
```

Valeurs acceptées : `error | warn | info | hint | off`.

La liste des noms de règles est validée au chargement — les fautes de frappe
sont signalées par
`error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Configuration par règle {#per-rule-configuration}

Les règles paramétrables se placent sous `[lint.rules.<rule_name>]` :

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # impose le format TODO

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` ne correspondant à rien

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Chaque règle documente ses options via `verum lint --explain <rule>`. Les clés
inconnues à l'intérieur de la section d'une règle connue provoquent des erreurs.

## Surcharges par fichier {#per-file-overrides}

Correspondance par glob (ou sous-chaîne) sur le chemin relatif :

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Chaque surcharge accepte les mêmes clés que le niveau racine : `allow`,
`deny`, `warn`, `disable`, `include` (remplace le parent), `exclude`.

## Profils {#profiles}

Les profils nommés se sélectionnent avec `verum lint --profile <name>` (ou
la variable d'environnement `VERUM_LINT_PROFILE`). Les profils héritent par
défaut et peuvent surcharger n'importe quelle clé de premier niveau :

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Ce mécanisme reflète `[verify.profiles.<name>]`.

## Architecture et couches {#architecture-layering}

La gestion des couches et les listes d'interdiction transforment les
contraintes d'importation de modules en règles appliquées mécaniquement :

```toml
[lint.architecture]
strict_layering = true                 # erreur sur tout import interdit
report_metrics  = true                 # affiche des indications fan-in / fan-out

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# sensible à la direction : « X ne peut pas importer depuis Y »
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Résolution : chaque `mount X.Y.Z` est confronté aux règles de la couche du
fichier importateur ainsi qu'à toute interdiction explicite. Les violations
apparaissent en tant que diagnostics `architecture-violation`.

## Conventions de nommage {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # les types FFI suivent la convention étrangère
```

Valeurs reconnues : `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Les valeurs non reconnues provoquent des erreurs de chargement de configuration.

## Blocs de politique propres à Verum {#verum-unique-policy-blocks}

Ces blocs constituent l'atout majeur du linter — aucun autre langage n'en
propose, car aucun autre langage n'expose les types de raffinement, un système
de contextes, des capacités et un modèle mémoire à niveaux au sein même du
système de types.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # fn publiques : Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # paramètres raffinés ⇒ @verify
disallow_redundant_refinements    = true   # `Int{ true }`, etc.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Statut prospectif de l'attribut @cap(...)"}
Les clés de schéma `[lint.capability_policy]` ci-dessous sont analysées dans
`verum.toml`, mais `@cap(...)` n'est pas encore enregistré dans le validateur
d'attributs du compilateur (l'utilisation de `@cap(...)` émet actuellement
`W0400` ; voir [Référence → Registre d'attributs](/fr/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ déclaration @cap
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Les clés `forbid`, `allow` et `forbid_all` reproduisent des listes explicites
de type VPN. La résolution suit la précédence de glob des sections de manifeste
(le chemin le plus spécifique l'emporte).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe requis
```

Lu par `cbgr-budget-exceeded`. Lorsqu'un fichier de profilage valide est
configuré via `measurements`, le linter compare la valeur `deref_ns_p99`
enregistrée au budget ; sinon il se rabat sur l'estimation statique de 15 ns
par déréférencement.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # fn publique ⇒ @verify(...) requis
default_strategy_for_lint     = "fast"     # mode utilisé par la suggestion automatique
```

## Politique de documentation {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # contraignant — activation volontaire
example_must_compile      = true           # les blocs /// @example doivent passer `verum check`
```

## Politique de style au-delà du nommage {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Politique de sévérité, de sortie et de correction {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # protection contre les fautes de frappe

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

Niveaux de `auto_fix` :

- `off` — ne jamais appliquer, suggérer uniquement dans la sortie.
- `safe-only` (défaut) — applique les règles formellement prouvées comme ne
  modifiant pas la sémantique (espaces blancs, clones redondants, conversion
  d'imports glob en imports explicites).
- `all` — applique chaque règle dotée d'un champ `suggestion`. Peut reformater
  pour la lisibilité ; relisez le diff.
- `manual` — émet un diff unifié dans `target/lint/fixes.diff` à appliquer par
  l'utilisateur.

## Schémas de sortie {#output-schemas}

Chaque option `--format` produit un flux stable et documenté — les scripts CI
et les tableaux de bord peuvent compter sur la stabilité de sa structure d'une
version corrective à l'autre.

### `--format human` — diagnostics soulignés sur l'empan {#format-human-span-underlined-diagnostics}

Le format familier à tout développeur Rust / Python / JS : code de règle entre
crochets, chemin du fichier précédé de `--> `, ligne source incriminée,
soulignement par chevrons à la colonne signalée, et ligne d'aide lorsque la
règle fournit une suggestion. Pour `Box::new(5)`, le diagnostic d'allocation
apparaît à la colonne 13. Un second diagnostic pointe sur le séparateur `::` à
la colonne 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

La longueur du soulignement suit le jeton de type identifiant à partir de la
colonne, plafonnée à 80 caractères afin qu'une ligne démesurée n'envahisse jamais
l'écran. La coloration ANSI passe par le chemin existant sensible à `--color` ;
définir `NO_COLOR=1` produit le même diagnostic en monochrome — utile pour les
journaux CI qui suppriment les codes ANSI.

Ce format est la valeur par défaut recommandée pour les lecteurs humains. Le
format `pretty` reste disponible (et est la valeur par défaut) pour
la compatibilité avec les scripts existants qui analysent sa sortie.

### `--format json` — JSON délimité par saut de ligne {#format-json-newline-delimited-json}

Un problème par ligne. Chaque ligne comporte `schema_version` afin qu'un
consommateur puisse vérifier qu'il comprend le format avant d'analyser les champs.
L'ajout de nouveaux champs est rétrocompatible ; renommer ou supprimer des champs
incrémente la version. Le diagnostic d'allocation ci-dessous est développé pour
la lisibilité.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Champ | Type | Notes |
|-------|------|-------|
| `event` | chaîne | Toujours `"lint"` pour les lignes de diagnostic |
| `schema_version` | entier | `1` |
| `rule` | chaîne | Nom de la règle en kebab-case |
| `level` | chaîne | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | chaîne | Chemin relatif au répertoire d'invocation |
| `line` | entier | Indexé à partir de 1 |
| `column` | entier | Indexé à partir de 1 |
| `message` | chaîne | Résumé lisible par l'humain |
| `fixable` | booléen | `true` lorsque `--fix` sait corriger ce problème |
| `suggestion` | chaîne | Texte de remplacement / indication. Présent lorsque `fixable` vaut `true` ; peut aussi figurer sur des problèmes non corrigibles automatiquement comme indication d'action manuelle |
| `fix.edits` | tableau | Modifications structurées de style LSP lorsqu'une correction automatique est disponible. Présent uniquement sur les problèmes `fixable` disposant d'un remplacement précis. Chaque élément : `{start_line, start_column, end_line, end_column, new_text}`, tous indexés à partir de 1. L'ajout de ce champ est rétrocompatible — `schema_version` reste à 1 ; les consommateurs qui ne comprennent pas `fix` l'ignorent |

#### Flux continu et ordre {#streaming-ordering}

`--format json` s'exécute en **mode flux continu** (*streaming*) lorsque
l'invocation n'utilise ni `--baseline` (en lecture ou `--write-baseline`) ni
`--fix`. Les diagnostics sont envoyés sur stdout au fur et à mesure que la
phase par fichier de chaque fichier s'achève, les résultats inter-fichiers étant
émis à la fin de la phase inter-fichiers. Le temps jusqu'au premier octet passe
d'une « latence sur tout le corpus » à une « latence d'un seul fichier » —
utile pour les consommateurs IDE / CI qui souhaitent afficher les premiers
problèmes pendant que les fichiers suivants sont encore en cours d'analyse.

Conséquence : **l'ordre n'est pas trié par fichier**. L'ordre de flux continu
suit l'achèvement des fils d'exécution travailleurs, qui est non déterministe
sous parallélisme rayon. L'identité stable selon le schéma d'un diagnostic est
`(rule, file, line, column)` — les consommateurs ayant besoin d'une liste triée
doivent trier a posteriori selon ces clés.

Lorsque l'une des options `--baseline` / `--write-baseline` / `--fix` est
active, l'exécuteur revient au chemin non continu : chaque diagnostic est mis
en mémoire tampon, trié, filtré et émis en un seul bloc. Le schéma et l'ensemble
des champs sont identiques ; seul l'ordre change.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Un document JSON par exécution, conforme au schéma OASIS SARIF 2.1.0. Utilisé
par GitHub Code Scanning, Azure DevOps et la plupart des agrégateurs d'analyse
statique. Le vocabulaire des niveaux est mis en correspondance comme suit :

| Niveau Verum | Niveau SARIF |
|--------------|--------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | (omis) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` suivi d'un plan `1..N` et d'une ligne `ok` / `not ok` par
problème. Les erreurs et avertissements émettent `not ok` ; info et hint
émettent `ok ... # SKIP info` afin que les consommateurs TAP stricts n'échouent
pas sur les problèmes non bloquants. Chaque `not ok` comporte un bloc de
diagnostic YAML avec la règle, le niveau, le fichier, la ligne et la colonne.

### `--format github-actions` {#format-github-actions}

Une ligne d'annotation de workflow par problème :
`::error file=path,line=N,col=M,title=<rule><message>`. Les sauts de ligne
dans le message sont encodés en `%0A` afin que les messages multilignes
traversent intact l'analyseur d'annotations orienté ligne de GitHub.

## Attributs dans le code source {#in-source-attributes}

Surchargez pour un élément sans toucher à `verum.toml`. Les noms de règles
en kebab-case doivent être mis entre guillemets comme littéraux de chaîne
(sans guillemets, `unused-import` est analysé comme la soustraction
`unused - import`) :

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` est requis lorsque `require_allow_reason = true` (par défaut
dans le préréglage `strict`). La raison figure dans la sortie `--format json`
afin que les relecteurs voient *pourquoi* un lint a été désactivé.

Portée de l'attribut :

- sur un `fn` → couvre l'empan source de la fonction
- sur un `type` → couvre l'empan source de la déclaration de type
- sur un `theorem`, `lemma`, `corollary` ou `axiom` → couvre l'empan source de cette déclaration
- au niveau du module (fichier) → couvre chaque ligne du fichier

## Dépréciation des règles et migration {#rule-deprecations-migration}

Lorsqu'une règle est renommée (ou prévue pour suppression), elle ne disparaît
pas immédiatement — cela casserait chaque configuration qui la référence. À la
place, la règle passe au statut *Deprecated* : elle n'émet plus ses propres
diagnostics, mais les références à son nom (`[lint.severity]`,
`@allow / @deny / @warn`, options CLI) continuent de fonctionner pendant une
version mineure et émettent une indication pointant vers le remplacement.

Le cycle de dépréciation :

1. **Marquage comme dépréciée.** La règle rejoint la table auxiliaire
   `DEPRECATED_RULES` avec `since: "<version>"` et `replacement: Some(...)`.
   `--list-rules` l'annote : `[DEPRECATED — use new-name]`.
2. **Période de grâce d'une version.** Durant cette fenêtre, les deux noms
   fonctionnent ; les suppressions de l'ancien s'appliquent toujours aux
   déclenchements du nouveau.
3. **Suppression.** La version mineure suivante retire l'entrée tant du catalogue
   que de la table des règles dépréciées. Les configurations qui référencent
   encore l'ancien nom échouent à `--validate-config`.

La liste des règles dépréciées reste vide tant qu'aucune règle n'est
renommée ou retirée via ce processus de dépréciation.

## Groupes de règles de lint {#lint-groups}

`extends` accepte les quatre préréglages intégrés *ainsi que* des identifiants
`verum::<group>` pour des familles de règles activables sur demande. Utilisez un
groupe lorsque vous souhaitez activer un ensemble nommé de règles sans
énumérer chaque nom dans `[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Groupes disponibles :

| Groupe | Membres |
|--------|---------|
| `verum::correctness` | chaque règle de niveau erreur. Le garde-fou minimal qui intercepte les vrais bogues. |
| `verum::strict` | chaque règle de sûreté + vérification, plus chaque règle de niveau erreur. Niveau CI. |
| `verum::pedantic` | chaque règle de niveau hint. Mode refactorisation de base de code. |
| `verum::nursery` | règles expérimentales (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Désactivé par défaut dans tous les autres préréglages. |
| `verum::deprecated` | règles prévues pour suppression ; vide lorsqu'aucune règle n'est dépréciée. |

Exécutez `verum lint --list-groups` pour afficher chaque groupe avec ses
règles membres actuelles — le registre fait autorité, si bien que cette
commande concorde toujours avec ce que le binaire applique réellement.

## Règles personnalisées {#custom-rules}

Deux variantes : les règles par **expression régulière** (analyse textuelle —
rapide, approximative, utile pour repérer des conventions de chaînes comme les
formats de TODO) et les règles par **motif AST** (sensibles à l'AST, strictement
plus précises — elles parcourent le module analysé et ne peuvent donc pas se
déclencher sur des sous-chaînes dans des littéraux de chaîne ou des commentaires).
Une règle fournit exactement l'un de `pattern` ou `[lint.custom.ast_match]`.

### Règles par expression régulière {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # remplacement pour correction automatique (optionnel)
```

### Règles par motif AST {#ast-pattern-rules}

```toml
# 1. Correspondance sur appel de méthode : tout appel `.method(...)`.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Correspondance sur appel libre : cible par chemin pointé.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Correspondance sur attribut : tout élément portant cet @attribut.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Correspondance sur bloc unsafe : tout bloc `unsafe { ... }`.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Les quatre valeurs de `kind` couvrent de façon exhaustive les formes d'AST dont
la plupart des équipes ont besoin — appels de méthodes, appels libres,
vérifications d'attributs et blocs `unsafe`. Chaque règle parcourt le module
analysé via `verum_ast.Visitor` et émet des diagnostics sous son `name`, si bien
que le même mécanisme `[lint.severity]`, les surcharges par fichier, les
attributs `@allow(...)` et le filtre `--severity` utilisés par les règles
intégrées s'appliquent uniformément aux règles utilisateur.

| Champ | Requis | Signification |
|-------|--------|---------------|
| `name` | oui | nom de règle (kebab-case, sans conflit avec les règles intégrées) |
| `pattern` | l'un de pattern / ast_match | expression régulière de style PCRE |
| `ast_match.kind` | l'un de pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | pour `method_call` | le nom de méthode (par ex. `"unwrap"`) ; vide correspond à toute méthode |
| `ast_match.path` | pour `call` | chemin pointé de l'appelé (par ex. `"core.unsafe.from_raw"`) ; vide correspond à tout appel libre |
| `ast_match.name` | pour `attribute` | nom d'attribut sans `@` (par ex. `"deprecated"`) |
| `message` / `description` | oui | texte à afficher |
| `level` / `severity` | non | `error \| warn \| info \| hint` ; défaut `warn` |
| `paths` | non | globs d'inclusion |
| `exclude` | non | globs d'exclusion |
| `suggestion` | non | texte de remplacement pour `--fix` (règles regex uniquement) |

## Préréglages {#presets}

Valeurs intégrées pour `extends`. Chaque préréglage remplit la table de
sévérité selon le tableau ci-dessous ; les entrées explicites de
`[lint.severity]` l'emportent toujours sur les choix du préréglage, de sorte que
`extends = "strict"` et `severity.deprecated-syntax = "warn"` conservent le mode
strict partout sauf pour cette règle précise.

| Préréglage | Comportement |
|------------|--------------|
| `minimal` | Seules les règles de niveau `Error` restent en erreur ; tout le reste est à `Off`. Utile pour porter du code existant vers Verum sans flot d'avertissements. |
| `recommended` *(défaut)* | Chaque règle conserve son niveau intégré. Comportement par défaut lorsqu'aucun préréglage n'est défini. |
| `strict` | Chaque erreur reste une erreur ; les avertissements de **Sûreté** et de **Vérification** sont *promus en erreurs* ; tout le reste conserve son niveau. Niveau CI. |
| `relaxed` | Les erreurs restent des erreurs ; les avertissements → info ; les info → hint. Utile comme « mode suggestion » uniquement pour l'IDE sans faire échouer la compilation. |

Le tableau indique l'effet des préréglages sur les règles courantes. Utilisez
`verum lint --list-rules` pour le catalogue complet.

| Règle | catégorie | défaut | minimal | recommended | strict | relaxed |
|-------|-----------|--------|---------|-------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Implémentation : voir `LintPreset.level_for` dans le module `lint`.

## Pile de priorité {#precedence-stack}

Lorsque `verum lint` résout la sévérité effective pour `(rule, file, item)`, il
applique les règles dans cet ordre — priorité la plus élevée en premier :

1. **Attributs dans le source** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` sur l'élément ou le fichier englobant (le plus petit empan
   de lignes correspondant l'emporte). `@allow` supprime les diagnostics
   correspondants avant l'évaluation de la sévérité issue de la configuration ;
   `@deny` et `@warn` fixent le niveau du diagnostic de l'élément sauf
   surcharge par une entrée de configuration par fichier ou par règle.
2. **Profil actif** — sélectionné via `--profile <name>` ou
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), fusionné par-dessus la
   configuration de base.
3. **Surcharge par fichier** — `[lint.per_file_overrides]` (le motif glob
   correspondant le plus long l'emporte).
4. **Sévérité par règle** — `[lint.severity]`.
5. **Listes allow / deny / warn / disable** — `[lint]` de premier niveau
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Préréglage ou groupe étendu** — `recommended` / `strict` / `minimal` /
   `relaxed` ou `verum::<group>`.
7. **Valeur par défaut intégrée** — le niveau intrinsèque de la règle.

Les entrées vides ou non définies laissent passer au niveau suivant. Un `off`
(ou `allow` / `disable`) explicite supprime la règle à cette couche. Une fois
la sévérité par règle résolue, les options d'exécution CLI s'appliquent :
`--severity <level>` filtre la sortie aux diagnostics de ce seuil ou
au-dessus, `--baseline` passe sous silence les problèmes figurant dans la
base de référence, et `--deny-warnings` / `--max-warnings <N>` contrôlent le
code de sortie.

## Interface en ligne de commande {#cli-surface}

Au-delà de `--fix` et `--deny-warnings` :

```bash
verum lint --profile ci                  # profil actif
verum lint --explain unused-import       # doc + exemples pour une règle
verum lint --list-rules                  # toutes les règles connues + catégorie
verum lint --list-groups                 # chaque groupe de lint + règles membres
verum lint --validate-config             # validation de config seule, code 0/non-0
verum lint --since origin/main           # uniquement les fichiers modifiés vs réf
verum lint --new-only-since origin/main  # uniquement les nouveaux problèmes introduits vs réf
verum lint --severity error              # signale à ce niveau ou au-dessus
verum lint --format human                # sortie humaine soulignée sur l'empan
verum lint --format sarif > x.sarif      # lisible par machine
verum lint --format github-actions       # annotations ::warning file=…::msg
verum lint --max-warnings 50             # échoue si les avertissements dépassent le budget
verum lint --no-cache                    # ignore le cache de condensats par fichier
verum lint --clean-cache                 # vide target/lint-cache/ et quitte
verum lint --watch                       # surveille les changements, relance à l'enregistrement
verum lint --threads 4                   # nombre de travailleurs (0 = séquentiel)
```

`verum lint` n'accepte **pas** les options `-D`, `-W`, `-A` ou `-F` — ces
options appartiennent à `verum build` pour les lints de compilation du
compilateur (tels que `missing_intrinsic`, `missing_docs`,
`missing_param_docs` et `doc_integrity`). Pour ajuster des règles
individuelles de `verum lint`, utilisez `[lint.severity]`,
`[lint.per_file_overrides]`, `[lint.profiles.*]` ou les attributs dans le
code source `@allow` / `@deny` / `@warn`.

### Budget `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Fait échouer l'exécution lorsque plus de N avertissements sont émis (après
chaque filtre — `severity_map`, surcharges par fichier, `--severity`, base de
référence, `@allow`). Les erreurs échouent toujours quel que soit N — le budget
ne concerne que le compteur d'avertissements.

| Invocation | Effet |
|------------|-------|
| `--max-warnings 0` | Tout avertissement échoue. Équivalent à `--deny-warnings`. |
| `--max-warnings 50` | Réussit tant que les avertissements ≤ 50, échoue au-delà de 50. |
| (omis) | Aucun plafond. La sémantique de `--deny-warnings` s'applique si définie. |

Un garde-fou CI typique durant un nettoyage progressif :

```bash
verum lint --severity warn --max-warnings 50
```

À mesure que l'équipe corrige des avertissements, abaissez le budget. La
compilation échoue dès que quelqu'un ajoute un 51e avertissement, de sorte que
le seuil ne recule jamais.

## Validation {#validation}

Les erreurs de configuration doivent être utiles. Le chargeur valide, dans
l'ordre :

1. **Schéma** — chaque clé est reconnue ; les clés inconnues émettent
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Nom de règle** — chaque règle référencée doit être une règle connue. Les
   fautes de frappe incluent des suggestions.
3. **Plages de seuils** — les valeurs négatives ou hors plage sont rejetées.
4. **Cycles de profils** — les cycles `extends` entre profils sont interceptés
   avec une trace du cycle.
5. **Références de couches** — les interdictions référençant des couches non
   déclarées émettent un avertissement.

`verum lint --validate-config` n'exécute que le validateur. Le code de sortie
vaut 0 / non nul — utilisable dans les crochets pre-commit et la CI.

## Exemples de configuration {#sample-configs}

### Une petite bibliothèque — cérémonial minimal {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Une application en production — stricte {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # les chemins critiques doivent être promus de niveau

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Une base de code de recherche — suggestions IDE uniquement {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Voir aussi {#see-also}

- **[Référence → Commandes CLI → verum lint](/fr/docs/reference/cli-commands#verum-lint)** — chaque option.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml)** — schéma complet du manifeste.
- **[Référence → Registre des attributs](/fr/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Outillage → CLI](/fr/docs/tooling/cli)** — l'aide-mémoire rapide.
