---
sidebar_position: 9
title: Diagnostics méta
description: Référence complète des codes d’erreur du méta-système (M0xx–M6xx), des erreurs de méta-fonctions en position d’expression (E0410, E0441–E0446), des avertissements d’attributs (W0400–W0403), des avertissements de phases (W1000–W1002) et des avis du méta-linter.
locale: "fr"
canonicalId: "language/meta/error-codes"
canonicalSha256: "612e7e3ea94f4c53"
slug: "/fr/docs/language/meta/error-codes"
---

# Diagnostics du sous-système méta {#meta-subsystem-diagnostics}

Le sous-système de métaprogrammation émet des diagnostics structurés via le
pipeline de diagnostics standard du compilateur (`verum build`, `verum check`
et le LSP).

Cette page documente chaque code émis par :

1. **La validation des méta-fonctions et des attributs** (`crates/verum_error/src/registry.rs`,
   `verum_fast_parser::attr_validation`, `verum_types::infer`) — `E0410`,
   `E0441`–`E0446`, `W0400`–`W0403`, `W0507`, `W1000`–`W1002`.
2. **Le méta-évaluateur, le bac à sable, la citation et l’hygiène**
   (`crates/verum_compiler/src/meta/error.rs::MetaError`) — `M001`–`M607`.
3. **Le méta-linter** (`crates/verum_compiler/src/meta/linter/`) — vérifications
   de sécurité et de sûreté sur les corps des `meta fn`.

## Démarrage rapide {#quick-start}

Appelez des méta-fonctions implémentées en position d’expression (`@file()`,
`@stringify(...)`) dont l’arité exacte est validée par le registre du
compilateur :

```verum
fn main() {
    let src_file = @file();
    let label = @stringify(meta_ok);
    assert(src_file.len() > 0);
    assert_eq(label, "meta_ok");
    print(f"meta-errors ok: {label} in {src_file}");
}
```

## Erreurs de méta-fonctions en position d’expression (`E0410`, `E0441`–`E0446`) {#expression-position-meta-function-errors-e0410-e0441-e0446}

Validées auprès de l’autorité unique `verum_ast::meta_fn::REGISTRY` avant
l’inférence de types :

| Code | Condition |
|------|-----------|
| `E0410` | Méta-fonction inconnue : `@name(...)` ne désigne ni une méta-fonction enregistrée du compilateur, ni `@builtin_*`, ni une déclaration `meta` dans la portée. |
| `E0441` | `@name(...)` désigne une macro `meta` déclarée dans la portée, mais l’expansion de macro au niveau des expressions n’est pas encore abaissée. |
| `E0442` | `@name(...)` est enregistrée avec `Status::Unimplemented` (réservée par le langage, aucun abaissement n’existe). |
| `E0443` | Méta-fonction appelée avec un nombre d’arguments incorrect (violation d’`Arity`). |
| `E0444` | Un argument de méta-fonction enfreint son `ArgKind` (`TextLiteral`, `Ident`, `Numeric`, `Float`, `Interval`), ou un marqueur de type cubique est utilisé en position de valeur. |
| `E0445` | Erreur à la compilation déclenchée par l’appel `@error("...")` du programme lui-même. |
| `E0446` | Méta-fonction d’arité non nulle nommée seule sans parenthèses (ne peut pas être passée comme valeur ; enveloppez-la dans une lambda). |
| `E0000` / `W0000` | Diagnostic émis à l’intérieur d’une `meta fn` via les primitives `compile_error` / `compile_warning` (`using [CompileDiag]`) ; en position d’expression, utilisez `@error("...")` (`E0445`) ou `@warning("...")`. |

## Avertissements d’attributs de déclaration, de dérivation et de phases {#declaration-attribute-derive-and-stage-warnings}

| Code | Catégorie | Signification |
|------|-----------|---------------|
| `W0400` | Attribut | Attribut inconnu (accepté comme avertissement sans effet dans le mode de validation par défaut). |
| `W0401` | Attribut | Attribut valide placé sur une cible non prise en charge (remarque : `@repr` sur une fonction est une erreur de compilation inconditionnelle). |
| `W0402` | Attribut | Attributs conflictuels sur un même élément (par exemple `@cold` + `@hot`), ou attribut inconnu rejeté en mode strict (`allow_unknown = false`). |
| `W0403` | Attribut | Attribut non répétable dupliqué sur un même élément (par exemple deux attributs `@verify` ou deux `@inline`). |
| `W0507` | Dérivation | `@derive(...)` a été accepté syntaxiquement mais ne génère aucune implémentation pour le protocole demandé sur ce type. |
| `W1000` | Phases | Incohérence de phase dans une expression `quote`. |
| `W1001` | Phases | Phase méta inutilisée. |
| `W1002` | Phases | Avertissement de rétrogradation de phase. |

## Codes d’erreur du méta-évaluateur (`M0xx`–`M6xx`) {#meta-evaluator-error-codes-m0xx-m6xx}

`MetaError` (`crates/verum_compiler/src/meta/error.rs`) regroupe les erreurs
d’évaluation à la compilation en sept familles numérotées. Certains codes portent
également un suffixe de code `E` standard équivalent (indiqué entre parenthèses)
pour la compatibilité avec les outils.

### `M0xx` — Erreurs méta fondamentales {#m0xx-core-meta-errors}

| Code | Variante | Signification |
|------|----------|---------------|
| `M001` | `MetaFunctionNotFound` (`E100`) | Méta-fonction introuvable dans la portée |
| `M002` | `MetaArityMismatch` | Nombre d’arguments incorrect pour une méta-fonction |
| `M003` | `TypeMismatch` (`E101`) | Incompatibilité de types dans une méta-expression |
| `M004` | `MetaEvaluationFailed` | Échec général d’évaluation à la compilation |
| `M005` | `CircularDependency` | Dépendance d’appel circulaire entre méta-fonctions |
| `M006` | `InvalidMetaStage` | Niveau de phase invalide dans `meta(N)` ou `quote(M)` |
| `M007` | `MetaStageMismatch` | Violation de cohérence de phase (`current` vs `target`) |
| `M008` | `MetaFunctionNotPure` | La méta-fonction comporte des effets de bord interdits à la compilation |

### `M1xx` — Erreurs des primitives méta {#m1xx-meta-builtin-errors}

| Code | Variante | Signification |
|------|----------|---------------|
| `M101` | `UnknownBuiltin` | Nom de primitive méta inconnu |
| `M102` | `ArityMismatch` | Nombre d’arguments incorrect pour une primitive méta |
| `M103` | `TypeMismatchBuiltin` (`E101`) | Le type de l’argument ne correspond pas à la signature de la primitive |
| `M104` | `BuiltinEvalError` | Échec de l’exécution de la primitive méta |
| `M105` | `BuiltinNotAvailable` | La primitive n’est pas disponible à la phase courante |
| `M106` | `AssertionFailed` | Échec d’une assertion lors de l’exécution à la compilation |

### `M2xx` — Erreurs de contexte méta {#m2xx-meta-context-errors}

| Code | Variante | Signification |
|------|----------|---------------|
| `M201` | `MissingContext` (`E100/E101`) | La primitive requiert un contexte non déclaré dans `using [...]` |
| `M202` | `UnknownContext` (`E100`) | Nom de contexte inconnu dans une clause `using` |
| `M203` | `ContextCapabilityDenied` | Opération refusée par les capacités du contexte actif |
| `M204` | `ContextScopeViolation` | Contexte méta utilisé hors de sa portée valide |
| `M205` | `DuplicateContext` | Même contexte listé plusieurs fois dans `using [...]` |

### `M3xx` — Erreurs de bac à sable et de limites de ressources {#m3xx-sandbox-and-resource-limit-errors}

| Code | Variante | Signification |
|------|----------|---------------|
| `M301` | `ForbiddenOperation` (`E103`) | Opération interdite dans le bac à sable méta (horloge, RNG, lancement de processus, FFI, variable globale mutable) |
| `M302` | `MemoryLimitExceeded` | Budget mémoire dépassé (valeur par défaut du bac à sable : `100 MB`) |
| `M303` | `RecursionLimitExceeded` | Profondeur de récursion dépassée (valeur par défaut du bac à sable : `1_000`) |
| `M304` | `IterationLimitExceeded` | Budget d’itérations de boucle dépassé (valeur par défaut du bac à sable : `1_000_000`) |
| `M305` | `TimeoutExceeded` | Budget de temps d’exécution dépassé (valeur par défaut du bac à sable : `30_000 ms`) |
| `M306` | `IONotAllowed` (`E103`) | Tentative d’E/S fichier ou réseau dans un contexte méta |
| `M307` | `UnsafeNotAllowed` (`E103`) | Tentative d’utilisation d’une construction `unsafe` dans un contexte méta |
| `M308` | `PathTraversalBlocked` | Chemin absolu, traversée `..` ou lien symbolique sortant bloqué dans `BuildAssets` |

Lorsque vous rencontrez `M301` ou `M306`, passez aux alternatives autorisées à la
compilation : `BuildAssets.load_text` / `BuildAssets.load` pour les fichiers en
lecture seule limités au projet, `ProjectInfo.package_version()` /
`ProjectInfo.target_triple()` pour les métadonnées de compilation déterministes,
et `Hygiene.gensym(...)` pour les identifiants uniques.

### `M4xx` — Erreurs de citation et d’hygiène {#m4xx-quote-and-hygiene-errors}

| Code | Variante | Signification |
|------|----------|---------------|
| `M400` | `InvalidQuoteSyntax` | Syntaxe malformée à l’intérieur d’un bloc `quote { ... }` |
| `M401` | `UnquoteOutsideQuote` | Épissure `$` utilisée hors de tout bloc `quote` englobant |
| `M402` | `HygieneViolation` | Capture accidentelle de nom détectée par la vérification d’hygiène |
| `M403` | `GensymCollision` | Collision interne de symbole généré |
| `M404` | `ScopeResolutionFailed` | Liaison impossible à résoudre dans le code généré |
| `M405` | `QuoteStageError` | Phase cible invalide (`quote(target)` avec `target >= current`) |
| `M406` | `LiftTypeMismatch` | `lift(...)` appelé sur un type sans représentation en jetons à la compilation |
| `M407` | `InvalidTokenTree` | Arbre de jetons malformé à l’intérieur d’une citation |
| `M408` | `CaptureNotDeclared` | Identifiant capturé sans liaison explicite ni épissure de paramètre |
| `M409` | `RepetitionMismatch` | Longueurs de séquences incompatibles dans une expansion `$[for ...]` |

### `M5xx` — Erreurs de calcul au niveau des types {#m5xx-type-level-computation-errors}

| Code | Variante | Signification |
|------|----------|---------------|
| `M501` | `TypeReductionFailed` | Échec de réduction d’un calcul au niveau des types |
| `M502` | `NormalizationDiverged` | La normalisation des types a dépassé la borne d’itérations |
| `M503` | `SMTVerificationFailed` | Le solveur SMT n’a pas pu vérifier une contrainte de type |
| `M504` | `ProofConstructionFailed` | Échec de construction du terme de preuve pour l’objectif |
| `M505` | `RefinementViolation` | Prédicat de raffinement violé à la compilation |
| `M506` | `MetaWhereUnsatisfied` | Contrainte `where meta` non satisfaite |

### `M6xx` — Erreurs d’évaluation constante {#m6xx-const-evaluation-errors}

| Code | Variante | Signification |
|------|----------|---------------|
| `M601` | `NonConstExpression` | L’expression ne peut pas être évaluée à la compilation |
| `M602` | `ConstOverflow` | Dépassement d’entier lors de l’évaluation constante |
| `M603` | `DivisionByZero` | Division par zéro lors de l’évaluation constante |
| `M604` | `ConstTypeMismatch` | Incompatibilité de types dans une expression constante |
| `M605` | `IndexOutOfBounds` | Indice de tableau ou de tranche hors limites lors de l’évaluation constante |
| `M606` | `PatternNotExhaustive` | Motifs non exhaustifs dans un `match` constant |
| `M607` | `NoMatchingArm` | Aucune branche correspondante dans un `match` constant |

## Émission de diagnostics depuis les méta-fonctions (`CompileDiag`) {#emitting-diagnostics-from-meta-functions-compilediag}

Les auteurs de code méta signalent des diagnostics à l’appelant via
`core.meta.contexts.CompileDiag` :

```verum
CompileDiag.emit_error(message, span);
CompileDiag.emit_warning(message, span);
CompileDiag.emit_note(message, span);
CompileDiag.emit_help(message, span);
CompileDiag.emit_error_with_code(code, message, span);
CompileDiag.emit_warning_with_code(code, message, span);
```

Il n’existe pas de méthode `abort` : émettez les diagnostics et retournez
`TokenStream.empty()` afin que la compilation signale toutes les anomalies en
une seule passe. `CompileDiag.has_errors()`, `.error_count()` et
`.warning_count()` inspectent les compteurs accumulés.

Pour des diagnostics multi-intervalles avec suggestions de correction, utilisez
`DiagnosticBuilder` :

```verum
CompileDiag.diagnostic()
    .error("unsupported variant")
    .primary_span(v.span, "this variant uses a tuple shape")
    .secondary_span(t.span, "this generator only handles records")
    .help("convert the variant to a record or write an explicit implement block")
    .emit();
```

## Avis du méta-linter (`MetaLinter`) {#meta-linter-advisories-metalinter}

`MetaLinter` (`crates/verum_compiler/src/meta/linter/patterns.rs`) vérifie les
corps des `meta fn` selon dix-huit motifs de sécurité et de sûreté :

- **Erreurs de sécurité (toujours `error`) :** injection SQL, injection de
  commandes, traversée de chemin, exécution dynamique de code, accès mémoire non
  sûr, E/S cachées, mutation globale et exposition de données sensibles.
- **Avertissements de sûreté et de performance (`warning` par défaut) :**
  concaténation de chaînes avec des entrées externes, interpolation de format
  non sûre, confusion de types, transtypages non vérifiés, paniques possibles à
  la compilation (`panic` / `unwrap`), récursion non bornée, boucles non
  bornées, accès à l’API d’exécution, opérations non déterministes, utilisation
  excessive de ressources et complexité cyclomatique au-dessus du seuil.
- **Application des annotations :** une fonction marquée `@safe` qui déclenche
  un motif non sûr échoue avec une erreur de lint ; une fonction non annotée
  contenant des motifs non sûrs reçoit un avertissement et est automatiquement
  marquée `@unsafe`.

## Lire un diagnostic {#reading-a-diagnostic}

Chaque diagnostic indique la sévérité, le code, le message, l’intervalle
principal, ainsi que des intervalles secondaires, des notes et des lignes d’aide
facultatifs :

```text
error[M402]: Hygiene violation for 'x': accidental capture of caller binding
  --> src/macros.vr:24:17
   |
24 |         let y = x + 1;
   |                 ^ resolves to caller's `x` without being spliced
   |
   = help: pass `x` as a parameter to the meta function and splice it with `$x`
```

`verum build` et `verum check` affichent les diagnostics sous forme lisible par
l’humain sur stderr (aucune des deux commandes n’accepte actuellement d’option
`--format json`). Les diagnostics JSON lisibles par machine sont disponibles
via le LSP et sur les commandes prenant en charge la sortie JSON, telles que
`verum lint --format json`, `verum test --format json`,
`verum bench --format json`, `verum audit --format json` et
`verum verify --lsp-mode`.

## Voir aussi {#see-also}

- **[Modèle de compilation](./compilation-model)** — règles du bac à sable et
  budgets de ressources.
- **[Citation et hygiène](./quote-and-hygiene)** — hygiène par ensembles de
  portées et codes `M400`–`M409`.
- **[Étagement et phases](./staging)** — arithmétique des phases et codes
  `M006` / `M007` / `M405` / `M406`.
- **[Référence → méta-fonctions](/fr/docs/reference/meta-functions)** — `E0410`
  et `E0441`–`E0446`.
- **[stdlib → meta](/fr/docs/stdlib/meta)** — référence de l’API `CompileDiag`.
