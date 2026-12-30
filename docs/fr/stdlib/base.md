---
sidebar_position: 1
title: base
description: "Le prélude Verum — Maybe, Result, Iterator, protocoles d'opérateurs, panic, env, cellules."
status: partial
status_detail: "Les suites de conformité dans l’interpréteur passent sur les sous-modules de core.base (avec base/env et base/coercion marqués complete et les types de base marqués partial dans INVENTORY.md) ; la parité AOT native et les cas limites résiduels d’iterator/data/display restent suivis par sous-module."
locale: "fr"
canonicalId: "stdlib/base"
canonicalSha256: "20eebb6f19d05e6e"
slug: "/fr/docs/stdlib/base"
---

# `core.base` — Types et protocoles fondamentaux {#core-base-foundational-types-and-protocols}

`core.base` fournit le vocabulaire fondamental, les protocoles d’opérateurs et de capacités, le modèle d’itération, les cellules de mutabilité interne, les pointeurs intelligents, les utilitaires de panique et d’assertion, l’accès à l’environnement, les données JSON dynamiques, les contrats de sérialisation, la journalisation, la gestion de versions, le filtrage par motifs, les combinateurs de nouvelle tentative et les algorithmes de distance entre chaînes.

### Choisir une primitive de base {#choosing-a-core-primitive}

| Besoin | Type / Sous-module | Pourquoi |
|---|---|---|
| Valeur optionnelle | `Maybe<T>` (`core.prelude`) | Présence (`Some(v)`) ou absence (`None`) explicite sans pointeurs nuls |
| Erreur récupérable | `Result<T, E>` (`core.prelude`) | Propagation d’erreurs typée avec `?` et `try { ... } recover` |
| Boîte sur le tas à propriétaire unique ou descripteur partagé | `Heap<T>`, `Shared<T>`, `Weak<T>` (`core.prelude`) | Possession déterministe sur le tas ou partage par comptage de références |
| Mutabilité interne mono-thread | `Cell<T>`, `RefCell<T>`, `OnceCell<T>`, `LazyCell<T>` (`core.prelude`) | Mutation contrôlée ou initialisation paresseuse unique |
| Arbre de valeurs JSON dynamique | `Data`, `parse_json`, `to_json` (`core.base.data`) | Analyse JSON sans schéma, construction et parcours par chemin |
| Nouvelles tentatives, journalisation, semver, motifs glob, recherche floue | `core.base.{retry, log, semver, glob, string_distance}` | Utilitaires de l’anneau 2 importés explicitement selon les besoins |

## Démarrage rapide {#quick-start}

```verum
mount core.base.semver.SemVer;

fn parse_port(raw: &Text) -> Result<Int, Text> {
    let n = raw.parse_int().map_err(|_| "invalid port".clone())?;
    if n > 0 && n <= 65535 { Result.Ok(n) } else { Result.Err("port out of range".clone()) }
}

fn main() {
    // Maybe, Result, Ordering, List et assert sont dans core.prelude ;
    // les sous-modules d'anneaux supérieurs tels que core.base.semver s'importent explicitement.
    let port: Maybe<Int> = parse_port(&"8080").ok();
    assert_eq(port.unwrap_or(80), 8080);

    let current = SemVer.parse(&"1.2.0").unwrap();
    let target  = SemVer.parse(&"1.3.0").unwrap();
    assert(current.cmp(&target) is Ordering.Less);
}
```

### Disposition multi-anneaux et `core.prelude` {#multi-ring-layout-and-core-prelude}

`core.base` s’étend sur quatre anneaux de dépendances dans `core/rings.toml` :

| Anneau | Couche | Membres de `core.base` |
|---|---|---|
| **0** | `primitive` | `maybe`, `result`, `ordering`, `ops`, `protocols`, `iterator`, `cell`, `memory`, `panic`, `error`, `primitives`, `coercion` |
| **0.5** | `contract` | `base.serde` (protocoles de sérialisation sans dépendances) |
| **1** | `platform` | `base.env` (arguments du processus, variables d’environnement, requêtes système) |
| **2** | `data` | `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` |

:::info{title="Ce que core.prelude importe automatiquement"}
`core.prelude` (défini en ligne dans `core/mod.vr`) est **strictement sélectionné** selon la loi d’inclusion du langage — il ne s’agit **pas** d’un import générique de `core.base.*`. Il place automatiquement dans la portée uniquement ce qu’exigent la grammaire, le vérificateur de types et `@derive(...)` : `maybe`, `result`, `ordering`, `protocols`, `ops`, `error`, les protocoles, plages et constructeurs de base d’`iterator` (pas tous les noms de structures d’adaptateurs), `panic`, `memory`, `cell`, `primitives`, `coercion`, ainsi que `Text`, `List`, `Map` et `Set` depuis leurs modules de définition de l’anneau 0. Les sous-modules hors de l’anneau 0 (`base.serde`, `base.env`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive`) s’importent explicitement via `mount` sur leur site d’utilisation.
:::

### Aide-mémoire des combinateurs `Result` et `Maybe` {#result-maybe-cheat-sheet}

| Opération | `Maybe<T>` | `Result<T, E>` | Rôle |
|---|---|---|---|
| Transformer la valeur interne | `m.map(f)` | `r.map(f)` | Appliquer `f` sur `Some`/`Ok`, laisser `None`/`Err` intact |
| Transformer la valeur d’erreur | — | `r.map_err(f)` | Convertir le type d’erreur `E` vers `E2` |
| Enchaîner une étape faillible | `m.and_then(f)` | `r.and_then(f)` | Application à plat (`flat-map`) renvoyant un autre `Maybe`/`Result` |
| Récupérer avec une solution de repli | `m.or_else(f)` | `r.or_else(f)` | Calculer un `Maybe`/`Result` de remplacement sur `None`/`Err` |
| Extraire avec une valeur par défaut | `m.unwrap_or(v)` / `m.unwrap_or_else(f)` | `r.unwrap_or(v)` / `r.unwrap_or_else(f)` | Produire `T` sans paniquer |
| Passerelle `Maybe` ↔ `Result` | `m.ok_or(err)` / `m.ok_or_else(f)` | `r.ok()` / `r.err()` | Convertir entre valeur absente et erreur typée |
| Propagation par retour anticipé | `m?` | `r?` | Propager `None` ou `Err(e)` vers la fonction englobante |
| Récupération bornée à une portée | `match m { ... }` | `try { ... } recover \|e\| { ... }` | Gérer les erreurs structurées à travers un bloc |

### Index des sous-modules {#submodule-index}

| Fichier | Anneau | Contenu |
|---|---|---|
| `maybe.vr` | 0 | `Maybe<T>`, `MaybeIter<T>`, `collect_maybe`, `flatten_maybe`, `flatten_maybe_iter` |
| `result.vr` | 0 | `Result<T, E>`, `ResultIter<T>`, `Error` |
| `ordering.vr` | 0 | `Ordering` (`Less`, `Equal`, `Greater`) |
| `ops.vr` | 0 | `ControlFlow<B, C>`, `Try`, `FromResidual`, `Never`, `Residual`, `Drop` |
| `protocols.vr` | 0 | Protocoles d’opérateurs, de comparaison, de formatage, numériques, atomiques et de capacités (`Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `Send`, `Sync`, `Add`..`Shr`, `From`/`Into`, `Deref`/`AsRef`, `Numeric`, `Atomic`, `Formatter`, …) |
| `iterator.vr` | 0 | `Iterator`, `DoubleEndedIterator`, `ExactSizeIterator`, `FusedIterator`, `IntoIterator`, `FromIterator`, `Extend`, adaptateurs paresseux, plages et transducteurs (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) |
| `cell.vr` | 0 | `Cell`, `RefCell`, `OnceCell`, `LazyCell`, `Ref`, `RefMut`, `BorrowError`, `BorrowMutError` |
| `memory.vr` | 0 | `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, `Pin<T>`, `ManuallyDrop<T>`, `MaybeUninit<T>`, utilitaires de pointeurs bruts et d’allocation |
| `panic.vr` | 0 | `panic`, `abort`, `exit`, `assert*`, `debug_assert*`, `unreachable`, `todo`, `catch_unwind`, `catch_unwind_async`, `PanicInfo`, `Location` |
| `error.vr` | 0 | `StackFrame`, `Backtrace`, `ErrorProtocol`, `ErrorChain`, `format_error_chain` |
| `primitives.vr` | 0 | Constantes et méthodes inhérentes sur `Int`, `Float`, `Bool`, `Char`, `Byte` et les primitives entières et flottantes dimensionnées |
| `coercion.vr` | 0 | Protocoles marqueurs de coercition de l’unificateur (`IntCoercible`, `TensorLike`, `Indexable`, `RangeLike`, `BytewiseFfi`, `SizedNumeric`, `ArrayCoercible`) |
| `serde.vr` | 0.5 | `Serialize`, `Deserialize`, `Serializer`, `Deserializer`, `SerdeError`, `SerdeResult<T>` |
| `env.vr` | 1 | Arguments du processus, variables d’environnement (`var`, `set_var`, `VarError`), code de sortie, requêtes de plateforme et emplacements standard |
| `data.vr` | 2 | Arbre de valeurs dynamiques de type JSON `Data`, `DataBuilder`, `DataError`, `parse_json`, `to_json` |
| `log.vr` | 2 | `LogLevel`, protocole contextuel `Logger`, `LogRecord`, `LogRecordBuilder`, `NullLogger`, `trace`/`debug`/`info`/`warn`/`error` |
| `retry.vr` | 2 | `RetryBackoff`, `RetryOptions<E>`, `retry_with_strategy`, `retry`, `retry_linear`, `retry_immediate`, `retry_jittered` |
| `semver.vr` | 2 | Analyseur `SemVer` et comparateur de précédence Semantic Versioning 2.0.0 |
| `semver_constraint.vr` | 2 | `SemVerConstraint`, `parse_cargo`, `parse_extended`, `parse`, filtrage de plages prenant en charge les pré-versions |
| `glob.vr` | 2 | Filtrage par motifs de type shell (`compile`, `compile_with`, `matches`, `GlobPattern`, `GlobError`) |
| `string_distance.vr` | 2 | `levenshtein`, `levenshtein_bounded`, `jaro`, `jaro_winkler`, `closest`, `closest_text`, `closest_n` |
| `coinductive.vr` | 2 | Analyse de productivité corécursive et de bisimulation (`CorecursiveCall`, `check_productivity`, `ObservationTrace`, `bisimilar_up_to`) |
| *(identifiants)* | 2 | Les générateurs d’identifiants uniques (`Uuid`, `Ulid`, `NanoId`, `Snowflake`) résident dans [`core.id`](/fr/docs/stdlib/id). |

## Statut des modules {#module-status}

Chaque module `core.base.*` porte un statut de conformité explicite indiquant ce qui est vérifié et ce qui reste partiel. Le statut constitue la table de vérité de la surface d'API publique du module telle qu'exercée par `core-tests/base/<module>/` sous `verum test --interp` (interpréteur VBC (Verum Bytecode) de Niveau 0) et `verum test --aot` (LLVM AOT de Niveau 1). Le même fichier source DOIT réussir les deux — toute divergence entre l'interpréteur et l'AOT constitue en soi un échec de test (voir [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests) pour le contrat de découverte).

| Statut | Signification |
|---|---|
| **complet** | Tout ce qu'exige **stable**, plus le seuil de couverture fixé par l'inventaire de conformité pour sa note maximale : lois algébriques figées par des tests basés sur les propriétés, intégration inter-stdlib vérifiée, et conclusions d'audit du module intégrées ou aiguillées. Un module **stable** passe à **complet** lorsque ces éléments aboutissent — les deux termes ne sont pas synonymes. |
| **stable** | Chaque méthode publique est testée en conformité sous `--interp` et `--aot`. Les lois algébriques sont vérifiées par des tests de propriétés exhaustifs ou sur de grands domaines. L'intégration inter-stdlib est vérifiée. Sûr pour une utilisation en production. |
| **partiel** | Un sous-ensemble de l'API publique est testé en conformité et stable. Le reste est exercé dans `regression_test.vr` via des tests marqués `@ignore` qui épinglent les défauts spécifiques bloquant la couverture. La surface d'API non ignorée est sûre ; tout le reste est documenté par module sous « Défauts ouverts ». |
| **régression uniquement** | Le module est bloqué par des défauts en amont de la bibliothèque standard ou du langage (remappage d'identifiants de fonctions, dispatch des méthodes par défaut piloté par l'archive, suivi de génération CBGR (références générationnelles à capacités) sur un `&Text` retourné, …). Les tests d'API publique ne passent pas — seules des régressions `@ignore` existent pour figer la forme des bogues. À éviter en production jusqu'à sa promotion. |
| **non documenté** | La documentation de cette référence fait autorité, mais le module n'a pas été intégré à la suite de conformité `core-tests/`. Cette page est un instantané au mieux du code source ; elle peut diverger du comportement à l'exécution. |
| **non vérifié** | La suite de conformité n'a pas été exécutée sur ce module, donc rien sur cette ligne n'est une mesure. Distinct de **non documenté** : le module EST intégré dans `core-tests/`, mais aucun résultat n'a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `maybe.vr`           | **partiel** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) — les suites unitaires, de propriétés et d'intégration passent sous `--interp`. `Maybe<T>` implémente `Deref`, et un `None` nu se résout par rapport au type attendu plutôt que par rapport au premier parent enregistré. |
| `result.vr`          | **partiel** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) — les suites unitaires, de propriétés, d'intégration, de blocs `try` et de protocole `Try` passent sous `--interp`. |
| `ordering.vr`        | **partiel** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) — le répartiteur intègre en ligne `Int.cmp`, `Float.cmp` (NaN se compare comme `Equal`), `Bool.cmp` (`false` &lt; `true`) et `Text.cmp`. Les comparaisons via une référence — `xs[0].cmp(&xs[1])`, `a.cmp(&record.f)` — empruntent le même chemin que les comparaisons sur valeurs. `f"{x}"` passe par une implémentation utilisateur `implement Display for T` lorsqu'il en existe une. |
| `ops.vr`             | **partiel** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop`. |
| `protocols.vr`       | **partiel** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) — les suites unitaires, de propriétés, d'intégration et agnostiques aux protocoles passent sous `--interp`, couvrant `Eq`, `Ord`, `Hash`, `Clone`, `Copy`, `Default`, `Debug`, `Display`, `From`, `Into` et `Add` jusqu'à `Shr`. |
| `iterator.vr`        | **partiel** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) — les suites de base, de propriétés, d'intégration, agnostiques aux protocoles et de régression passent sous `--interp` ; la suite unitaire conserve une liste documentée de cas différés. **Les transducteurs fonctionnent de bout en bout :** `Transducer.map`, `.filter`, `.filter_map`, `.take_while`, `.identity`, `.inspect` et `.compose2` passent par `.transduce(…)`, et `.take`, `.drop`, `.drop_while` et `.dedupe` par `.transduce_stateful(…)`. `Range.reduce_with` fonctionne directement ; **limitation :** `reduce_with` sur des récepteurs `Iterator` inter-modules (`xs.iter()`, `xs.into_iter()`, `Deque.iter()`, `"ab".chars()`) nécessite un adaptateur intermédiaire (tel que `.map`, `.take`, `.rev` ou `.filter`). |
| `cell.vr`            | **partiel** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) — `Cell`, `RefCell`, `OnceCell` et `LazyCell` passent sous `--interp`. Déréférencer une garde `RefCell` (`*rc.borrow()`) et un `LazyCell` (`*cell`) produit directement la valeur interne ; appeler des méthodes de la valeur interne à travers une garde `Ref` / `RefMut` nécessite un déréférencement explicite `*`. |
| `memory.vr`          | **partiel** | L'interpréteur et le backend natif exercent la construction de `Heap<T>`, les emprunts et mutations de la charge utile, les transferts de propriété bruts et la destruction. [Tests du cycle de vie de Heap](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [Suite de conformité mémoire](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partiel** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant `panic`, `abort`, `exit`, `unreachable`, `todo`, la famille `assert*`, `Location`, `PanicInfo`, `catch_unwind`, `CatchResult` et `PanicHook`. |
| `env.vr`             | **complete** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant les arguments de processus (`args`, `arg`, `args_count`), les variables d'environnement (`var`, `var_opt`, `set_var`, `remove_var`, `VarError`), les utilitaires de code de sortie et les accesseurs de répertoires standard (`home_dir`, `user`, `path`, `temp_dir`, `shell`, `locale`). |
| `data.vr`            | **partiel** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant le type somme `Data` à sept variantes (`Null`/`Bool`/`Int`/`Float`/`Text`/`Array`/`Object`), `DataBuilder`, `parse_json`, `to_json` et le parcours de chemins. La résolution de méthodes sur la valeur retournée par une chaîne `.new().set(...).build()` reste partielle ; liez la valeur `Data` construite à une variable locale typée si besoin. |
| `serde.vr`           | **partiel** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant les fabriques `SerdeError`, `SerdeResult<T>` et les protocoles `Serialize` / `Deserialize` / `Serializer` / `Deserializer`. Les allers-retours de formats filaires sont exercés sous `core-tests/encoding/`. |
| `error.vr`           | **partiel** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) — `StackFrame.new`, l'égalité et le formatage passent ; le formatage des charges utiles de variantes et le dispatch de formateur `Display`/`Debug` via `f"{...}"` restent partiels. |
| `log.vr`             | **partiel** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant `LogLevel` (`Trace`..`Error`), les constructeurs `level_*()`, `LogRecord`, `LogRecordBuilder` et `NullLogger`. L'accès direct aux champs sur la valeur de retour d'une chaîne `LogRecordBuilder.new()...build()` reste partiel ; liez d'abord l'enregistrement construit à une variable locale typée. |
| `coinductive.vr`     | **partiel** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant `CorecursiveCall`, `ProductivityResult`, `Observation` et `ObservationTrace`. L'accès direct à un champ imbriqué via `t.steps[i].payload` nécessite de lier d'abord `t.steps[i]` à une variable locale typée. |
| `primitives.vr`      | **partiel** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) — `Int.checked_add` / `checked_sub`, les familles `wrapping_*` et `saturating_*`, ainsi que les constantes numériques (`Int.MAX`, `Int.BITS`, `Float.BITS`, `Float.NAN`, `Float.INFINITY`, `Float.PI`, `Float.MAX`, `Float.MIN`, `Float.EPSILON`, `Float.NEG_INFINITY`) passent. Une méthode appelée sur un récepteur transtypé, `(n as Byte).count_ones()`, conserve la sémantique du type cible. **Limites :** la parité AOT des conversions d'endianness reste soumise aux [limites de conversion d'octets](/fr/docs/stdlib/intrinsics#byte-conversion-limitations) ; la propagation de largeur via `saturating_add` sur les entiers dimensionnés et le repliement des transtypages liés par `let` restent partiels. |
| `glob.vr`            | **partiel** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant `compile`, `compile_with` et `GlobPattern.matches_path` pour `*`, `**`, `?`, les classes de caractères (`[abc]`, `[a-z]`, `[!abc]`), les échappements et la sensibilité à la casse. |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) — les suites unitaires, de propriétés et d'intégration passent sous `--interp`, couvrant les protocoles marqueurs `IntCoercible`, `Indexable`, `RangeLike`, `TensorLike` et `BytewiseFfi`, ainsi que le treillis de coercition numérique et d'enveloppes. |
| `mod.vr`             | **partiel** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) — les suites unitaires, de propriétés, d'intégration, de prélude et de régression passent sous `--interp`, couvrant les réexports du prélude (`Maybe`, `Result`, `Ordering`, `List`, `Map`, `Set`, `Heap`), les alias de types (`Byte`, `Bytes`, `TextResult`), les constantes de version et l'accessibilité de `Eq`/`Ord`/`Clone`. Limites connues : `(1..=10).sum()` inclusif et la réinitialisation de `take(&mut x)` restent partiels. |
| `string_distance.vr` | **partiel** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) — les suites unitaires, de propriétés, d'intégration et de régression passent sous `--interp`, couvrant la distance de Levenshtein complète et bornée, la similarité de Jaro et Jaro-Winkler, ainsi que `closest_text` / `closest_n`. L'accès direct aux composantes d'un tuple via `List<(Text, Int)>[i].0` nécessite une déstructuration préalable via une variable locale typée. |
| `semver.vr`          | **partiel** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) — [Ordre de précédence des versions](#semver-semantic-versioning-2-0-0) et accès en lecture seule à leurs composants. |
| `semver_constraint.vr` | **partiel** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) — [Contraintes de version](#version-requirements) pour la publication et expressions étendues. Un `SemVerConstraint.Comparator` conserve l’information sur les composants omis. |
| `retry.vr`           | **partiel** | [Tests de conformité des nouvelles tentatives](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry). Les utilitaires de nouvelle tentative retournent le premier succès ou l'erreur de la tentative qui a arrêté l'opération. Les types d'erreur peuvent être utilisés sans implémentation de `Clone`. |

Le tableau de statut reflète la couverture de conformité à l'exécution, tandis que les métadonnées sources de chaque module (`lifecycle: Lifecycle.Definition`) enregistrent son cycle de vie de déclaration dans la bibliothèque standard. Consultez le tableau ci-dessus pour la couverture actuelle des backends.

## Nouvelle tentative avec temporisation (`core.base.retry`) {#retry-behavior}

Anneau 2 (`data`). À importer explicitement via `mount core.base.retry.{...};`.

### `RetryBackoff` {#retrybackoff}

```verum
public type RetryBackoff is
    | None
    | Linear { delay_ms: Int }
    | Exponential { initial_ms: Int, max_ms: Int, multiplier: Float }
    | ExponentialJitter { initial_ms: Int, max_ms: Int, multiplier: Float, jitter_factor: Float }
    | Immediate
    | Jittered { base_ms: Int, max_ms: Int };

implement RetryBackoff {
    public fn delay_for_attempt(&self, attempt: Int) -> Int;  // tentative indexée à partir de 0
}
```

| Variante | Formule du délai (millisecondes) |
|---|---|
| `None` / `Immediate` | `0` (aucune attente entre les tentatives) |
| `Linear { delay_ms }` | Constante `delay_ms` |
| `Exponential { initial_ms, max_ms, multiplier }` | `min(initial_ms * multiplier^attempt, max_ms)` |
| `ExponentialJitter { initial_ms, max_ms, multiplier, jitter_factor }` | `min(base + base * jitter_factor * random_float(), max_ms)` |
| `Jittered { base_ms, max_ms }` | Temporisation exponentielle `2.0^attempt` avec facteur de gigue `0.5`, plafonnée à `max_ms` |

### `RetryOptions<E>` et combinateurs {#retryoptions-and-combinators}

```verum
public type RetryOptions<E> is {
    max_attempts: Int,
    strategy: RetryBackoff,
    should_retry: fn(&E) -> Bool,
};

implement<E> RetryOptions<E> {
    public fn simple(max_attempts: Int) -> RetryOptions<E>;
    public fn exponential(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int) -> RetryOptions<E>;
    public fn linear(max_attempts: Int, delay_ms: Int) -> RetryOptions<E>;
    public fn with_should_retry(self, predicate: fn(&E) -> Bool) -> RetryOptions<E>;
}

public fn retry_with_strategy<T, E, F: fn() -> Result<T, E>>(operation: F, config: RetryOptions<E>) -> Result<T, E>;
public fn retry<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F, initial_delay_ms: Int = 100, max_delay_ms: Int = 5000) -> Result<T, E>;
public fn retry_linear<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, delay_ms: Int, operation: F) -> Result<T, E>;
public fn retry_immediate<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, operation: F) -> Result<T, E>;
public fn retry_jittered<T, E, F: fn() -> Result<T, E>>(max_attempts: Int, initial_delay_ms: Int, max_delay_ms: Int, operation: F) -> Result<T, E>;
```

```verum
mount core.base.retry.{RetryOptions, retry_with_strategy};

type RpcError is Transient | Fatal;

fn fetch_with_retry(mut remaining_failures: Int) -> Result<Int, RpcError> {
    let opts: RetryOptions<RpcError> = RetryOptions.linear(4, 10)
        .with_should_retry(|err: &RpcError| *err is RpcError.Transient);
    retry_with_strategy(|| {
        if remaining_failures > 0 {
            remaining_failures -= 1;
            Result.Err(RpcError.Transient)
        } else {
            Result.Ok(200)
        }
    }, opts)
}
```

L'argument `max_attempts` inclut le premier appel et doit valoir au moins un (vérifié par assertion à l’entrée). `retry_with_strategy` appelle `should_retry` avec une référence sur l'erreur courante lorsqu'une autre tentative est disponible. Un résultat faux retourne immédiatement cette erreur sans mise en veille. Un résultat vrai suspend l’exécution pendant `delay_for_attempt(attempt)` millisecondes (en commençant à l'indice de tentative `0`) et appelle de nouveau l'opération. Lors de la dernière tentative en échec, l'utilitaire retourne directement l'erreur de cette tentative ; `E` n’a pas besoin d’implémenter `Clone`.

La compilation native d'une opération avec nouvelle tentative peut échouer lorsque le compilateur perd la convention d'appel du rappel lors de la spécialisation.

## Traces d'observation {#observation-traces}

`ObservationTrace.prefix(n)` retourne une trace possédée contenant au plus les `n` premières observations. Chaque observation sélectionnée possède son propre libellé et son texte de charge utile. La trace source peut être relue ou quitter sa portée pendant que le préfixe reste utilisé. Un préfixe de longueur zéro ne contient aucune observation.

## Surface de dispatch des méthodes {#method-dispatch-surface}

Le flux de dispatch des méthodes de l'interpréteur combine plusieurs mécanismes — chacun contribue à une classe de comportements sur laquelle s'appuie le code utilisateur. Savoir quel mécanisme se déclenche pour un site d'appel donné aide à cerner les diagnostics « method not found » à l'exécution.

| Couche | Ce qu'elle dispatche | Exemple |
|---|---|---|
| **Corps numérique déclaré** | Une méthode numérique résolue exactement avec un corps source conserve le contrat de sa déclaration avant le dispatch par largeur primitive. | `USize` et `UInt64` peuvent déclarer des types de retour différents pour le même nom de méthode. |
| **En ligne Niveau 0** | Méthodes primitives intégrées (`Int.cmp`, `Bool.lt`, `Float.partial_cmp`, `Text.eq`, `List.len`, `Map.get`, ...) gérées par l'interpréteur lorsqu'aucun corps source numérique sélectionné n'a la priorité. | `42.cmp(&43) == Less` |
| **Recherche qualifiée par type du récepteur** | `<TypeName>.<method>` dans la table des fonctions ; utilise le `TypeId` de l'en-tête tas du récepteur pour retrouver le nom du type. | `MyError.message(&err)` |
| **Repli TypeId intégré → nom canonique** | Lorsque le récepteur porte un `TypeId` intégré codé en dur (`Range`/`List`/`Map`/`Set`/`Maybe`/`Result`/...) mais qu'aucun `TypeDescriptor` n'existe dans `self.types`, le répartiteur associe le `TypeId` au nom canonique (`Range` pour `TypeId(517)`, etc.) et relance la recherche. | `range.collect()` où `range` possède le `TypeId` de plage |
| **Substitution par le type du récepteur (discordance qualifiée)** | Lorsque la génération de code émet `T.method` mais que le récepteur à l'exécution est en réalité d'un autre type (dérive d'alias ou d'inférence), le répartiteur réessaie avec `<actual>.<bare>`. | `r.is_err()` généré comme `Text.is_err` sur un récepteur `Result` |
| **Repli sur méthode par défaut de protocole** | Parcourt `TypeDescriptor.protocols` du récepteur ; pour chaque implémentation, essaie le corps par défaut du protocole (`<ProtocolName>.<method>`). | `err.message()` sur un `MyError` utilisateur qui fait `implement ErrorProtocol` sans redéfinir `message` |
| **Auto-déréférencement par protocole `Deref`** | Lorsque le dispatch échoue sur un récepteur sur le tas, parcourt la chaîne `Deref` (profondeur bornée à 4) en appelant `deref()` pour extraire les valeurs internes, puis relance le dispatch par nom qualifié. | `refmut.push(item)` sur `RefMut<List<T>>` |
| **Réécriture `.into()` sensible au type cible** | Lors de la génération de code, `let x: T = expr.into()` se réécrit en `T.from(expr)` lorsque `T.from` existe dans la table des fonctions. | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **Correspondance unique par suffixe nu** | Dernier recours lorsque le nom nu de la méthode est unique dans toute la table des fonctions (une seule fonction se terminant par `.<name>`) ; ignoré en cas d'ambiguïté. | `it.next()` non qualifié se résolvant vers un unique `*.next` |

La largeur de stockage d'un type numérique ne choisit pas sa déclaration de méthode. Par exemple, `USize.to_be_bytes` déclare `List<Byte>`, tandis que `UInt64.to_be_bytes` déclare `[Byte; 8]`. Une déclaration anticipée sans corps source préserve le repli intégré existant. Ces règles de déclaration préservent le contrat de retour de chaque appel sélectionné. Les contrôles LLVM/JIT sur source et bytecode décodé couvrent à la fois les listes extensibles et les tableaux compacts de taille fixe ; la prise en charge AOT ordinaire reste soumise aux [limites de conversion d'octets](/fr/docs/stdlib/intrinsics#byte-conversion-limitations).

Le tableau résume les mécanismes de dispatch ; leur ordre dépend également du récepteur et de l'appel sélectionné par le compilateur. Les méthodes par défaut de protocole et la transmission par `Deref` prennent en charge les appels non résolus. Un diagnostic « method not found » peut indiquer qu'un module requis n'a pas été chargé, qu'une implémentation de protocole est manquante ou que le nom de l'appel diverge de la déclaration archivée.

---

## `Maybe<T>` — valeur optionnelle {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

L'équivalent Verum de `Option`. Utilisé partout où une valeur peut être absente.

### Construction {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed: Result<Int, ParseError> = "42".parse_int();  // Result<Int, ParseError>
let maybe_n: Maybe<Int> = "42".parse_int().ok();         // ou "42".try_to_int()
```

### Inspection {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // exige T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### Extraction {#unwrapping}

```verum
m.unwrap()                 // panique si None
m.expect("must exist")     // panique avec un message
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // exige T: Default
```

Si un `Maybe<&T>` contient une référence, `expect` retourne cette référence. Sa durée de vie provient de la valeur stockée ; `expect` marque son paramètre de message `@noescape msg: &Text`, de sorte qu'un message d'erreur `Text` local peut sortir de la portée avant que l'appelant n'utilise la référence renvoyée.

### Transformation {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` | liaison monadique (`flat_map` est fourni comme alias) |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`. L'une ou l'autre couche absente produit `None`. |

### Combinaison {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // exclusif : Some/None ou None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### Interopérabilité avec Result {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### Mutation {#mutating}

```verum
m.take()                       // -> Maybe<T>, laisse *self = None
m.replace(value)               // -> Maybe<T>, affecte *self = Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

Une référence stockée conserve son référent d'origine à travers `take()`. Si vous replacez une ressource affine dans l'emplacement, la destruction du `Maybe` exécute le destructeur de cette ressource une seule fois.

### Itération {#iteration}

```verum
for x in m.iter() { ... }       // 0 ou 1 élément
for x in m.iter_mut() { ... }
```

### Fonctions utilitaires du module {#module-level-helpers}

`collect_maybe` consomme un `ConsumingIterator<Item = Maybe<T>>`. Elle retourne `None` dès le premier élément absent. Un curseur vide produit `Some` avec une liste vide. `flatten_maybe_iter` consomme le même type de curseur jusqu'à épuisement, ignore les éléments absents et préserve l'ordre des valeurs présentes. Passez `items.into_iter()` pour transférer une liste à l'une ou l'autre fonction.

`flatten_maybe(&items)` emprunte une `List<Maybe<T>>` et clone chaque élément présent dans la liste de sortie. Elle exige `T: Clone`.

### Opérateur `?` {#operator}

En dehors d'un `try` local, `?` propage `None` depuis la fonction ou fermeture la plus proche retournant `Maybe` :

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // retourne None de manière anticipée
    Maybe.Some(text.slice(0, space))
}
```

### Piège — absorption accidentelle {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` écarte l'information selon laquelle la valeur était absente. Lorsque l'absence pourrait révéler un bogue, préférez `expect` (avec un message précis) afin que la panique conserve une valeur diagnostique.

---

## `Result<T, E>` — valeur faillible {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

Le type d'erreur canonique. Par convention, `E` est un type somme d'erreur dédié (`type ParseError is …`) ou, pour du code rapide, `Text`.

### Construction {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### Inspection {#inspecting-1}

```verum
type FetchError is NotFound | Timeout;

fn inspect(r: &Result<Int, FetchError>) {
    let _ok: Bool = r.is_ok();
    let _err: Bool = r.is_err();
    let _pos: Bool = r.is_ok_and(|v| *v > 0);
    let _timed_out: Bool = r.is_err_and(|e| *e is FetchError.Timeout);
}
```

### Conversion {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### Extraction {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug ; panique sur Err |
| `r.unwrap_err()` | T: Debug ; panique sur Ok |
| `r.expect("must succeed")` | `@noescape msg: &Text` ; ne lie pas les emprunts retournés à `msg` |
| `r.expect_err("must fail")` | `@noescape msg: &Text` ; ne lie pas les emprunts retournés à `msg` |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### Transformation {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // flatmap sur Ok (alias : r.flat_map(...))
r.or_else(|e| recover(e))              // flatmap sur Err
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

Les deux couches d'un `Result` imbriqué doivent utiliser le même type d'erreur pour appeler `flatten()`. Une erreur provenant de l'une ou l'autre couche passe au travers sans modification.

### Emprunt et inspection {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // passe-plat avec effet de bord sur Ok
r.inspect_err(|e| log(e))  // passe-plat avec effet de bord sur Err
```

### Itération {#iteration-1}

```verum
for v in r.iter() { ... }       // 0 élément sur Err, 1 sur Ok
for v in r.iter_mut() { ... }
```

### `Error` (erreur générique légère) {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

Implémente `Debug + Display + Describable + Eq + Clone`. Utile avant d'introduire une hiérarchie d'erreurs typée. Remplacez-le par un type somme d'erreur dédié (`type MyError is | NotFound | Timeout(Duration)`) une fois les modes d'échec stabilisés.

### Opérateur `?` {#operator-1}

Dans une fonction ou une fermeture retournant `Result<_, E>`, `?` extrait un `Ok` ou, en dehors d'un `try` local, retourne une erreur de manière anticipée. Un opérande ayant un type d'erreur `F` exige `E: From<F>` lorsqu'une conversion est nécessaire ; l'erreur retournée est `E.from(error)`. Les indications de type d'un champ d'enregistrement et d'autres expressions ne modifient pas le type de retour de l'appelable englobant.

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### Piège — `unwrap` dans les bibliothèques {#pitfall-unwrap-in-libraries}

`unwrap` convient très bien dans les tests et les prototypes. Dans du code de bibliothèque, préférez `?` et laissez l'appelant décider. `expect("invariant: …")` est acceptable lorsque vous pouvez expliquer pourquoi la panique est la seule réponse censée.

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

Le résultat de `cmp`. Primitives d'ordre total.

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // chaînage lexicographique
o.then_with(|| compute())   // chaînage paresseux
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // analyse depuis -1/0/1
```

Idiome de comparaison lexicographique :

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` et `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

Le protocole derrière `?`. Vous l'écrivez rarement directement, mais il alimente les types personnalisés à retour anticipé :

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` sépare une sortie réussie d'un résidu d'échec. Pour un retour anticipé, le type de retour de la fonction ou fermeture englobante la plus proche doit fournir la conversion `FromResidual` correspondante. Implémenter `Try` pour un opérande seul ne fournit pas cette conversion.

La bibliothèque standard déclare ces conversions d'échec dans [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) et [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr) :

| Opérande | Type de retour de l'appelable | Échec propagé | Contrainte requise |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None` ; l'erreur est ignorée | — |

Un bloc `try` dans le même appelable fournit une frontière de récupération locale. Les fermetures imbriquées conservent leur propre type de retour et leurs propres gestionnaires ; elles n'héritent pas de la portée de récupération de l'appelable englobant. Voir [appelables imbriqués et récupération](/fr/docs/language/error-handling#nested-callables-and-recovery).

`Never` (alias `!`) est le type plancher ; il peut être converti implicitement vers n'importe quel type. Retourné par `panic`, `exit`, les boucles infinies, etc.

---

## Protocoles d'opérateurs {#operator-protocols}

Implémenter ces protocoles permet à votre type de fonctionner avec la syntaxe correspondante. Depuis `protocols.vr` :

| Protocole | Syntaxe | Méthodes |
|---|---|---|
| `PartialEq` | `==`, `!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | (marqueur) | étend `PartialEq` |
| `PartialOrd` | `<`, `<=`, `>`, `>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | (triable) | `cmp(&self, other: &Self) -> Ordering` ; `min`, `max`, `clamp` |
| `Hash` | hachage | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(@noescape &self) -> Self` |
| `Copy` | copie implicite | étend `Clone` ; marqueur uniquement |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> Result<(), FormatError>` |
| `Drop` | sortie de portée | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`, `Mul`, `Div`, `Rem`, `Neg` | arithmétique | analogue |
| `BitAnd`, `BitOr`, `BitXor`, `Not`, `Shl`, `Shr` | bit à bit | analogue |
| `AddAssign`, `SubAssign`, `MulAssign`, `DivAssign`, `RemAssign`, `BitAndAssign`, `BitOrAssign`, `BitXorAssign`, `ShlAssign`, `ShrAssign` | `a += b`, `a -= b`, … | affectation composée en place |
| `Length` | `len(x)`, `is_empty(x)` | protocole de longueur de conteneur + utilitaires UFCS |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | auto-déréférencement | `deref(&self) -> &Self.Target` |
| `DerefMut` | auto-déréférencement mutable | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | variantes faillibles | avec type associé `Error` |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | emprunt de clé de hachage | `borrow(&self) -> &B` |

Une affectation telle que `target = source.clone()` vérifie si la valeur précédente peut être détruite. Pour conserver la propriété de cette valeur, appelez `core.base.memory.replace(&mut target, replacement)` et utilisez le résultat ; les appels directs `@intrinsic("replace", slot, replacement)` appliquent les mêmes vérifications de provenance d'écriture dans l'emplacement, d'emplacement mutable exclusif, de typage du remplacement, d'emprunts d'appel, de consommation affine et d'origine de l'ancienne valeur. Pour un tampon `Text` existant, `target.clone_from(&source)` réutilise son allocation lorsque la capacité est suffisante.

Cloner un `TypeId` préserve l'identifiant complet sur 64 bits. Il satisfait également la contrainte `Clone` sur les éléments de `List<TypeId>`.
Les tuples d'arité 2, 3 et 4 — `(A, B)`, `(A, B, C)` et `(A, B, C, D)` — implémentent `PartialEq`, `Eq` et `Clone` dès lors que tous leurs types composants les implémentent.

### Protocoles numériques {#numeric-protocols}

| Protocole | Parents | Signification |
|---|---|---|
| `Zero` | — | Élément neutre additif : `zero()` et `is_zero()` |
| `One` | — | Élément neutre multiplicatif : `one()` et `is_one()` |
| `Numeric` | `Copy + Sized` | Arithmétique entière et à virgule flottante primitive |
| `SignedNumeric` | `Numeric` | Arithmétique signée |
| `Integer` | `Numeric` | Arithmétique entière, y compris les entiers 128 bits |
| `SignedInteger` | `Integer` | Arithmétique entière signée |
| `Atomic` | `Copy + Sized` | Représentations admises par les opérations atomiques |

`Integer` n'implique pas `Atomic`. Les opérations atomiques génériques arithmétiques et bit à bit exigent les deux contraintes, `T: Atomic + Integer`. La prise en charge par la cible reste distincte : utilisez `target_has_atomic<T>()` pour la cible d'exécution sélectionnée.

### Protocoles de capacité {#capability-protocols}

| Protocole | Signification |
|---|---|
| `Sized` | Capacité explicite de disposition mémoire fixe |
| `Send` | Sûr à déplacer entre fils d'exécution |
| `Sync` | Sûr à partager par `&Self` entre fils d'exécution |
| `Unpin` | Non épinglé structurellement |
| `Any` | Identité de type à l'exécution via `type_id(&self) -> TypeId` |

`Send` et `Sync` sont dérivés automatiquement ; désactivez-les avec `!Send` / `!Sync` dans les contraintes génériques (`fn f<T: Send + !Sync>(x: T)`).

Les implémentations de `Sized` sont déclarées aux côtés des types primitifs. Un enregistrement n'acquiert pas ce protocole simplement parce que ses champs ont des tailles connues.

### Protocoles d'erreur {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol {
    type ParseError;
    fn from_str(s: &Text) -> Result<Self, Self.ParseError>;
}
type ToString is protocol { fn to_string(&self) -> Text; }
```

### Implémentations fournies par la bibliothèque standard {#implementations-the-stdlib-provides}

| Protocole | Pour |
|---|---|
| `Numeric` | chaque entier primitif + chaque `Float*` |
| `Integer` | chaque entier primitif |
| `SignedInteger` | `Int8..Int128`, `Int`, `ISize` |
| `Atomic` | entiers primitifs 8, 16, 32 et 64 bits, leurs alias et `Bool` ; exclut les entiers 128 bits |
| `Hasher` | `DefaultHasher` (basé sur FxHash, cœur `wrapping_mul`) |

Un `Hasher` personnalisé implémente `write_byte` pour mettre à jour son état et `finish` pour lire le hachage. La méthode par défaut `write` traite une tranche d'octets dans l'ordre. La méthode par défaut `write_int` fournit les huit octets en ordre petit-boutiste (little-endian). Une implémentation en bloc peut spécialiser `write` tout en préservant le résultat d'appels successifs à `write_byte`.

### Le triplet Display + Debug + Eq — contrat des types d'erreur {#the-display-debug-eq-triple-error-type-contract}

Chaque type public de la bibliothèque standard dont le nom se termine par `Error` (et chaque type de machine à états / statut / résultat dont les valeurs franchissent les frontières de modules) implémente **les trois** protocoles `Display`, `Debug` et `Eq`. Ce contrat est appliqué sur environ 280 types d'erreur de la bibliothèque standard couvrant `async`, `base`, `collections`, `compress`, `database/{common,sqlite,mysql,postgres}`, `encoding`, `intrinsics`, `io`, `mem`, `mesh/{k8s,xds}`, `meta`, `net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}`, `runtime`, `security`, `sys/{common,linux,darwin,windows,signal}`, `text` et `time`.

Pourquoi les trois :

  * **`Display`** — message destiné à l'utilisateur acheminé via `print(...)`, `panic(...)`, le moteur de rendu d'erreurs, les lignes de journal et les corps d'erreur des protocoles réseau. Message en minuscules / casse de phrase ; sans noms de symboles internes. Ex. `"connection refused: 127.0.0.1:5432"`.

  * **`Debug`** — charge utile de journalisation structurée acheminée via `core.base.log.{trace,debug,info,warn,error}`, `f"{:?}"`, les sérialiseurs d'instantanés et les vidages de type gdb. Représentation sous forme symbolique qui se réaligne sur le constructeur source littéral. Ex. `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`.

  * **`Eq`** — discipline de test par motif : `assert_eq(err, ExpectedKind)` dans les tests, `if err == NetworkError.Timeout { … }` dans la logique de nouvelle tentative, `Set<MyError>` dans les flux de déduplication.

Recette selon la forme du type d'erreur (les quatre motifs canoniques) :

```verum
// Motif 1 — Variantes toutes unitaires. Un utilitaire à étiquette entière évite
// la confusion chemin-type qui affecte le match par paire sur les types
// à variante unique.
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// Motif 2 — Mélange de variantes unitaires et à charge utile. Match direct par paire
// avec renommage des champs sur les branches à charge utile ; cas par défaut inter-variantes.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// Motif 3 — Type unitaire à variante unique. Eq trivial ; évite délibérément
// la forme `(SoleVariant, SoleVariant) => true` que le vérificateur de types
// interprète comme une recherche chemin-type sur le nom nu de la variante.
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// Motif 4 — Erreur sous forme d'enregistrement à plusieurs champs. Compare
// chaque champ ; égalité structurelle.
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

Quand **ne pas** ajouter `Eq` :

  * L'erreur encapsule un objet protocole (`Heap<dyn Error>`, `List<Heap<dyn Error>>`). Le protocole `Error` n'étend délibérément pas `Eq` — comparer deux objets protocole via le texte de `.message()` serait une fuite d'oracle déguisée en égalité structurelle. Différez `Eq` avec un commentaire de justification en ligne.

  * L'erreur transporte une charge utile de type `Span` (ou tout autre type dont l'implémentation de `Eq` est instable / dépendante de la position) et la comparaison structurelle des spans produirait de faux négatifs entre ré-analyses. Comparez uniquement les champs significatifs et documentez l'élision.

---

## `Iterator` et adaptateurs {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... plus de 60 méthodes par défaut
}
```

### Méthodes consommatrices (terminales) {#consuming-methods-terminal}

La méthode par défaut `collect<C>()` consomme le curseur et appelle l'implémentation `C.from_iter` sélectionnée. Une file double (`Deque`) préserve l'ordre dans lequel le curseur produit ses éléments. Par exemple, collecter 12, 40 et 21 dans `Deque<Int>` donne ces valeurs dans cet ordre. Une collection de références peut survivre à son curseur lorsque les référents d'origine restent en vie. Une fabrique qui conserve un élément ne peut pas retourner une référence vers un champ du curseur consommé. Une fabrique qui ignore le curseur peut retourner sa propre collection vide.

`last()` consomme son curseur. Un curseur vide retourne `Maybe.None`. Pour une liste telle que `[8, 13]`, `list.iter().last()` retourne une référence vers le dernier élément, 13. La liste doit rester en vie tant que cette référence est utilisée. Un curseur personnalisé peut de même retourner une référence qu'il a reçue de son appelant. Une référence pointant dans le stockage possédé par le curseur consommé ne peut pas survivre à l'appel. Une fonction générique peut transmettre cette opération à travers une frontière de module. L'appelant doit maintenir en vie le stockage qui a fourni le dernier élément.

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

La méthode par défaut `fold(initial, step)` retourne `initial` pour un curseur vide. Pour chaque élément, elle appelle `step` avec l'accumulateur courant et l'élément, puis transmet la valeur retournée à l'appel suivant. Un `fold` peut donc retourner une référence issue de l'accumulateur initial, d'un élément ou des valeurs capturées par la fonction de rappel. Le stockage fournissant cette référence doit rester en vie tant que le résultat est utilisé.

Pour un curseur de type `OneItem` qui produit une référence fournie par son appelant, ce `fold` sélectionne le dernier élément.

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

La méthode par défaut `reduce(step)` appelle `next()` une fois. Si le curseur est vide, le résultat est `Maybe.None`. Sinon, elle passe le premier élément et `step` à la méthode `fold` du curseur et retourne `Maybe.Some` du résultat. Un curseur qui implémente son propre `fold` contrôle la manière dont les éléments restants sont combinés.

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

La méthode par défaut `try_fold(initial, step)` retourne `Result.Ok(initial)` pour un curseur vide. Une étape réussie fournit l'accumulateur suivant. Dès le premier `Result.Err`, la méthode retourne immédiatement cette erreur, sans demander d'élément supplémentaire. Une erreur peut transporter une référence issue d'un élément lorsque son référent survit au résultat retourné.

La méthode par défaut `partition(predicate)` crée deux accumulateurs avec `Default.default()`. Le premier accumulateur reçoit les éléments qui satisfont le prédicat. Le second reçoit les éléments restants. Chaque élément accepté est ajouté avec `extend_one`.

La méthode par défaut `unzip()` démarre deux accumulateurs avec `Default.default()`. Pour chaque paire, elle appelle `extend_one` sur l'accumulateur de gauche avec la première valeur et sur l'accumulateur de droite avec la seconde. Les deux accumulateurs reçoivent leurs éléments dans l'ordre du curseur.

La fonction libre `unzip(cursor)` retourne deux listes. Elle interroge directement le curseur et déplace chaque composante dans sa liste selon l'ordre d'entrée. Un appel à `cursor.unzip()` utilise l'implémentation sélectionnée pour ce curseur. Pour un curseur propriétaire de liste sur des paires telles que `(Int, &Int)`, la première liste contient les entiers et la seconde contient les références d'origine. Leurs référents doivent rester en vie tant que ces références sont utilisées.

La méthode par défaut `try_collect()` appelle `extend_one` pour chaque élément `Result.Ok` et retourne l'accumulateur dans `Result.Ok` lorsque le curseur est épuisé. La collecte s'arrête à la première erreur. Sa valeur est retournée dans `Result.Err`.

La méthode par défaut `sum()` commence avec `Self.Item.zero()` et additionne chaque élément dans l'ordre. La méthode par défaut `product()` commence avec `Self.Item.one()` et multiplie chaque élément dans l'ordre. Un curseur vide retourne l'élément neutre correspondant. Les deux méthodes appellent directement `next()`, y compris sur les curseurs qui redéfinissent `fold`.

Les méthodes par défaut `sum_by(map)` et `product_by(map)` appellent `map` une fois avec une référence partagée vers chaque élément, dans l'ordre du curseur. Elles démarrent avec l'élément neutre additif ou multiplicatif du type résultat. Pour un curseur produisant 4, 3, 2, 1, la fonction de transformation ci-dessous donne une somme de 14 et un produit de 120. Un curseur d'entiers vide donne respectivement 0 et 1.

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

Une fonction de transformation peut transmettre une référence déjà stockée dans l'élément lorsque son référent survit au résultat. Une référence vers le propre champ d'un élément temporaire ne peut pas s'échapper de l'appel. Un enregistrement accumulateur personnalisé portant une référence partagée peut lever une erreur de destruction typée dans l'interpréteur pendant `sum_by`.

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> tout C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool (court-circuite sur false)
.any(|x| pred(x))        // -> Bool (court-circuite sur true)
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

Le prédicat passé à `try_find` emprunte chaque élément une fois, dans l'ordre d'entrée. Un résultat vrai retourne `Result.Ok(Maybe.Some(item))`. Lorsque le curseur est épuisé, le résultat est `Result.Ok(Maybe.None)`. La première erreur arrête la recherche. Une erreur peut transporter une référence déjà stockée dans l'élément tant que sa cible reste en vie. Le compilateur rejette une erreur qui emprunte un champ en ligne de l'élément temporaire, même si l'appelant lit l'erreur immédiatement.

Les méthodes d'extrema à résultat unique retournent le premier élément présentant la valeur ou clé gagnante. Un curseur vide retourne `Maybe.None`. Un singleton retourne son élément sans appeler le comparateur ni la fonction de clé. Pour chaque élément suivant, `min_by` et `max_by` passent le candidat en premier et le gagnant actuel en second. Les méthodes à clé calculent la clé de chacun de ces deux éléments pour la comparaison.

Par exemple, considérons cinq enregistrements avec les clés 2, 1, 4, 1, 4, dans cet ordre. Avec l'ordre usuel sur ces clés, `min()` retourne le deuxième enregistrement et `max()` retourne le troisième. Un comparateur qui classe les clés du plus grand au plus petit inverse ces résultats. Le comparateur s'exécute quatre fois sur ces cinq enregistrements.

Un curseur peut produire un enregistrement contenant une référence vers des données externes. Une méthode d'extrema peut retourner cet enregistrement lorsque le référent survit au résultat. Le vérificateur de types rejette le retour d'un élément qui emprunte un champ du curseur consommé lui-même.

`List<Int>.iter()` produit `&Int`, donc une fonction de clé pour ce curseur reçoit `&&Int`. Déréférencez deux fois pour comparer les entiers. Sur la liste ci-dessous, `low` vaut 1 et `high` vaut 3.

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

Un comparateur pour le même curseur prend deux arguments `&&Int`. Par exemple, `l.iter().min_by(|a, b| (*(*a)).cmp(*b))` compare les entiers sous-jacents et retourne une référence dans `l`. La liste doit survivre à cette référence.

Sur un itérateur bidirectionnel, `items.rev().fold(initial, combine)` appelle `items.rfold(initial, combine)`. Dans l'autre sens, `items.rev().rfold(initial, combine)` appelle `items.fold(initial, combine)`. L'itérateur inversé transmet la valeur initiale et la fonction de rappel à la méthode sélectionnée. Pour un itérateur sur les chiffres 1, 2, 3 avec les replis par défaut, replier l'itérateur inversé avec une valeur initiale de 0 et le rappel `|acc, digit| acc * 10 + digit` produit 321.

Les méthodes par défaut `is_sorted()`, `is_sorted_by(compare)` et `is_sorted_by_key(key)` s'arrêtent à la première paire mal ordonnée. Un itérateur vide est trié. Le comparateur reçoit d'abord l'élément antérieur. La fonction de clé s'exécute sur les deux éléments de chaque paire adjacente, si bien que pour l'entrée `1, 3, 2` elle voit `1, 3, 3, 2`. La méthode par défaut `is_partitioned(predicate)` s'arrête au premier élément correspondant qui suit un élément non correspondant.

La méthode par défaut `min_max_by_key(f)` compare les clés mises en cache via leur méthode `Ord.cmp`. En cas d'égalité de clés, le premier élément dans l'ordre d'entrée est conservé. Pour un curseur non vide, elle appelle `f` deux fois sur le premier élément et une fois sur chaque élément suivant. Un curseur vide n'effectue aucun appel à `f`. Toute référence dans une clé mise en cache doit rester valide pendant que le curseur avance. Pour un enregistrement doté des champs `score: &Int` et `serial: Int`, une clé contenant `reading.score` conserve la référence d'origine. La recherche rejette une clé contenant `&reading.serial` car elle pourrait conserver cette clé après la destruction de l'élément.

La méthode par défaut `min_max()` trouve les deux extrema en un seul parcours. Pour les entiers 7, 2, 6, 9, 1, 4, elle retourne `Maybe.Some((1, 9))`. Un curseur contenant uniquement 7 retourne `Maybe.Some((7, 7))`, et un curseur vide retourne `Maybe.None`.

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### Méthodes d'adaptation (paresseuses — retournent de nouveaux itérateurs) {#adapter-methods-lazy-return-new-iterators}

Construire un cycle appelle `clone()` sur le curseur et stocke le curseur d'origine aux côtés de la copie. Un curseur peut copier une référence vers des données externes. Si son `clone` prend l'adresse d'un champ en ligne du curseur d'origine, le compilateur rejette la construction. L'étape de redémarrage générique échoue à la vérification de types stricte lorsqu'elle remplace le curseur actif.

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — les éléments externes implémentent IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — produit (Int, Item)
.peekable()                   // PeekableIter — ajoute .peek()
.dedup()                      // DedupIter — supprime les égaux consécutifs
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — passe-plat avec effet de bord
.fuse()                       // FuseIter — None reste None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — groupes non chevauchants d'au plus n éléments
.windows(n)                   // WindowsIter — fenêtre glissante
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — produit (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — s'arrête sur None
.by_ref()                     // ByRef — itérer sans consommer
```

`take_while` détruit le premier élément qui échoue à son prédicat et s'arrête là. Il s'arrête également si sa source retourne `Maybe.None`. `skip_while` produit le premier élément qui échoue à son prédicat ainsi que chaque élément qui suit. Une fin temporaire pendant le saut laisse le prédicat actif.

`successors(first, f)` produit les éléments en commençant à `first`. À chaque étape, il appelle `f` une fois avec une référence partagée vers l'élément courant, sauvegarde le successeur et produit l'élément courant par valeur. Une graine vide ne produit aucun élément. Les appels ultérieurs sur un curseur épuisé n'appellent pas le rappel. La destruction d'un curseur partiellement consommé détruit son élément en attente. Un successeur peut transporter une référence déjà stockée dans son prédécesseur tant que la cible est en vie.

`dedup()` produit le premier élément de chaque suite d'éléments consécutifs égaux. Il sauvegarde un clone pour la comparaison et détruit chaque élément ignoré. Une fois qu'un élément a été produit, la borne inférieure de taille vaut zéro car chaque élément restant pourrait être égal à celui sauvegardé.

`pairwise()` interroge sa source une fois à la construction. Chaque paire contient l'élément précédent sauvegardé et l'élément suivant de la source. Le curseur sauvegarde un clone de cet élément suivant pour la paire suivante. Les sources vides ou à un seul élément ne produisent aucune paire.

`map_while(f)` s'arrête au premier résultat vide provenant de la source ou du rappel. Les appels ultérieurs restent vides et n'appellent plus jamais la source ni le rappel.

Lorsque `chain` atteint la fin de son premier curseur en avançant, il détruit ce curseur et continue avec le second. Depuis l'arrière, il interroge d'abord le second curseur. `fuse` détruit son curseur interne dès le premier appel vide depuis l'une ou l'autre extrémité. Les appels ultérieurs restent vides.

`peekable().peek()` emprunte l'élément suivant et `peek_mut()` permet à l'appelant de le modifier. Les consultations répétées réutilisent le même élément. L'appel suivant à `next()` prend l'élément mis en cache avec sa valeur actuelle. Un résultat vide est également mis en cache. Après que `next()` a délivré ce résultat vide, un appel ultérieur reprend le curseur sous-jacent. La destruction de l'adaptateur détruit tout élément encore présent dans son cache.

`chunks(n)` déplace des éléments consécutifs dans des listes d'au plus `n` éléments. Il produit le dernier groupe partiel une seule fois. Après que la source a retourné `Maybe.None` pour la première fois, le curseur reste épuisé. La taille doit être positive.

Utilisez `windows(n)` pour lire des groupes chevauchants de `n` éléments depuis un curseur dont le type d'élément implémente `Clone`. Chaque fenêtre complète clone ses éléments dans une nouvelle liste. Après la première fenêtre, chaque nouvel élément source fait avancer la fenêtre d'une position. Une source plus courte que la fenêtre retourne `Maybe.None`.

`zip_longest(other)` interroge les deux curseurs indépendamment. Une fois qu'un côté se termine, sa place dans chaque paire ultérieure est `Maybe.None`. Le curseur assemblé se termine lorsque les deux côtés ont fini.

`step_by(n)` produit le premier élément et détruit les éléments qu'il saute entre les productions. `inspect(f)` prête chaque élément produit au rappel une fois, dans l'ordre où l'appelant le lit. L'appelant reçoit le même élément après le retour du rappel.

`cloned()` appelle `Clone.clone` de l'élément une fois pour chaque référence produite depuis l'une ou l'autre extrémité. Un résultat vide évite le clonage. `cycle()` sauvegarde un clone de son curseur de départ. Lorsque le curseur courant se termine, il détruit ce curseur et interroge un clone neuf une fois. Si cet appel est vide, l'appel retourne `Maybe.None`.

`enumerate().next_back()` lit la longueur exacte du curseur interne avant d'interroger son extrémité arrière, y compris sur un curseur vide. Les lectures arrière conservent les mêmes indices de base zéro que les lectures avant.

`scan(state, f)` appelle `f` lorsque le curseur interne produit un élément. Le rappel peut modifier l'état stocké et retourner `Maybe.None`. Un appel ultérieur reprend à partir de l'état mis à jour.

`filter(predicate)` teste des éléments jusqu'à en trouver un à produire. Le prédicat reçoit une référence partagée vers chaque élément visité. Sur un curseur bidirectionnel, `next_back()` teste les éléments dans l'ordre inverse.

Lorsque le curseur interne est bidirectionnel et possède une taille exacte, `take(n).next_back()` produit le dernier élément restant parmi les `n` premiers éléments. Il détruit tous les éléments au-delà de ce préfixe avant de retourner. Si `skip(n)` rencontre `Maybe.None` pendant le saut, cet appel compte dans `n`. Un appel ultérieur continue avec le nombre de sauts restant.

`flat_map(f)` lit chaque curseur retourné par `f` dans l'ordre. Le rappel s'exécute une fois par élément externe atteint. Il lit l'élément externe suivant après que le curseur interne courant a retourné `Maybe.None` pour la première fois. Lorsque le curseur externe est fusionné (`fused`), le curseur résultant l'est également.

`flatten()` appelle `into_iter()` sur chaque élément externe et produit les éléments internes dans l'ordre. Le premier `Maybe.None` d'un curseur interne met fin à ce curseur. Un curseur externe fusionné rend le curseur aplati fusionné même lorsque ses curseurs internes peuvent reprendre après `Maybe.None`.

Le curseur retourné par `intersperse(separator)` clone son séparateur stocké une fois entre chaque paire d'éléments successifs. `intersperse_with(make_separator)` appelle la fabrique fournie aux mêmes positions. Les entrées vides ou à un seul élément n'utilisent aucun séparateur. Les deux adaptateurs lisent l'élément suivant avant de produire un séparateur et conservent cet élément pour l'appel suivant.

`interleave` lit depuis le premier curseur, puis depuis le second, en alternant tant que les deux produisent des éléments. Lorsqu'un curseur est épuisé, l'autre fournit les éléments restants. Deux curseurs fusionnés ayant le même type d'élément produisent un curseur fusionné. Par exemple, entrelacer `1, 2, 3` avec `7` donne `1, 7, 2, 3`.

### Chaînes idiomatiques {#idiomatic-chains}

```verum
// somme des carrés des nombres impairs dans 0..100
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// premier nombre premier > 1000
let p = count_from(1001).find(|n| is_prime(n));

// dédupliquer une liste triée et joindre avec des virgules
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// produire un Map<Int, List<Text>> groupé par longueur
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### Transducteurs (`Transducer`, `StatefulTransducer`, `Reducer`, `ReduceResult`) {#transducers-transducer-statefultransducer-reducer-reduceresult}

Les transducteurs composent des transformations de séquences indépendamment de la source ou de l’accumulateur sous-jacent, en s’exécutant en une seule passe à l’aide de fonctions d’étape polymorphes de rang 2 (`fn<R>(...)`). Les quatre types — ainsi que les constructeurs `Continue` et `Reduced` — sont réexportés depuis `core.base`.

```verum
public type Reducer<A, R> is fn(R, A) -> ReduceResult<R>;

public type ReduceResult<R> is Continue(R) | Reduced(R);
// Méthodes : unwrap(self) -> R, is_reduced(&self) -> Bool, map<S>(self, f: fn(R) -> S) -> ReduceResult<S>

public type Transducer<A, B> is { /* transformation d'étape polymorphe de rang 2 */ };
public type StatefulTransducer<A, B, S> is { /* état initial + transformation avec état de rang 2 */ };
```

#### Fabriques de transducteurs sans état et avec état (module `Transducer`) {#stateless-and-stateful-transducer-factories-transducer-module}

| Fabrique | Type de résultat | Comportement |
|---|---|---|
| `Transducer.new(transform)` | `Transducer<A, B>` | Encapsule une transformation d’étape de rang 2 personnalisée. |
| `Transducer.identity()` | `Transducer<A, A>` | Laisse passer tous les éléments inchangés. |
| `Transducer.map(f)` | `Transducer<A, B>` | Applique `f: fn(A) -> B` à chaque élément. |
| `Transducer.filter(pred)` | `Transducer<A, A>` | Conserve les éléments pour lesquels `pred(&item)` vaut `true`. |
| `Transducer.filter_map(f)` | `Transducer<A, B>` | Transforme avec `f: fn(A) -> Maybe<B>` et écarte les `Maybe.None`. |
| `Transducer.take_while(pred)` | `Transducer<A, A>` | Laisse passer les éléments tant que `pred(&item)` est vrai, puis signale `ReduceResult.Reduced`. |
| `Transducer.inspect(f)` | `Transducer<A, A>` | Invoque `f(&item)` sans altérer le flux. |
| `Transducer.compose2(first, second)` | `Transducer<A, C>` | Compose `first: Transducer<A, B>` puis `second: Transducer<B, C>`. |
| `Transducer.compose(transducers)` | `Transducer<A, A>` | Plie une `List<Transducer<A, A>>` de gauche à droite. |
| `Transducer.take(n)` | `StatefulTransducer<A, A, Int>` | Produit au plus `n` éléments puis s’arrête de manière anticipée. |
| `Transducer.drop(n)` | `StatefulTransducer<A, A, Int>` | Ignore les `n` premiers éléments. |
| `Transducer.drop_while(pred)` | `StatefulTransducer<A, A, Bool>` | Ignore les éléments initiaux satisfaisant `pred`. |
| `Transducer.dedupe()` | `StatefulTransducer<A, A, Maybe<A>>` | Supprime les doublons consécutifs (`A: Eq + Clone`). |
| `Transducer.enumerate()` | `StatefulTransducer<A, (Int, A), Int>` | Associe chaque élément à son indice base zéro. |

Des transducteurs personnalisés avec état peuvent être construits avec `StatefulTransducer.new(initial, transform)` et décomposés avec `into_parts()`. Pilotez les transducteurs via `Iterator` :

- `iter.transduce(xform: Transducer<Self.Item, B>) -> TransducedIter<Self, B>`
- `iter.transduce_stateful(xform: StatefulTransducer<Self.Item, B, S>) -> StatefulTransducedIter<Self, B, S>`
- `iter.reduce_with(init: R, reducer: fn(R, Self.Item) -> ReduceResult<R>) -> R` (court-circuite sur `ReduceResult.Reduced` ; notez que les récepteurs `Iterator` inter-modules nécessitent actuellement un adaptateur intermédiaire avant d’appeler `reduce_with`)

```verum
mount core.base.iterator.{Transducer, ReduceResult};

fn main() {
    let pipeline = Transducer.compose2(
        Transducer.filter(|x: &Int| *x % 2 == 0),
        Transducer.map(|x: Int| x * 10),
    );
    let out: List<Int> = (1..7).transduce(pipeline).collect();
    assert_eq(out, [20, 40, 60]);

    let first_two: List<Int> = (10..20).transduce_stateful(Transducer.take(2)).collect();
    assert_eq(first_two, [10, 11]);
}
```

### Piège — réutiliser un itérateur consommé {#pitfall-re-using-a-consumed-iterator}

Les itérateurs sont à usage unique sauf s'ils implémentent `Clone`. Utilisez `.by_ref()` lorsque vous voulez consommer seulement une partie d'un itérateur et continuer à itérer ensuite.

### Constructeurs d'itérateurs et adaptateur inverse {#iterator-constructors-and-reverse-adapter}

`core.base` réexporte les constructeurs d'itérateurs autonomes et les types de
`core.base.iterator` : `range`, `range_inclusive`, `empty`, `once`,
`once_with` (`OnceWith`), `repeat`, `repeat_n`, `repeat_with`
(`RepeatWith`), `count_from`, `from_fn`, `unfold`, `successors` et
l'adaptateur inverse à double extrémité `Rev`.

---

## Cellules (mutabilité interne) {#cells-interior-mutability}

### `Cell<T>` — par copie, `!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // exige T: Clone
c.replace(100);      // retourne l'ancienne valeur
c.take();            // retourne la valeur, laisse Default (T: Default)
c.update(|v| v + 1); // applique la fonction en place
```

### `RefCell<T>` — vérification d'emprunt à l'exécution, `!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // panique si un emprunt est actif
    w.push(1);
}
{
    let r = rc.borrow();           // panique si un emprunt mutable est actif
    print(f"{r.len()}");
}

// Variantes sans panique :
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — écriture unique {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — évaluation paresseuse {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // calcule au premier appel, met en cache
```

### Implémentations de protocoles {#protocol-implementations}

| Type | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | — (mutabilité interne) | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | — (mutabilité interne) | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | oui | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` et `RefCell` omettent délibérément **`Hash`** — la mutabilité interne permettrait à la valeur contenue (et donc au hachage) de changer entre les insertions et les recherches dans une `Map<Cell<T>, V>`, brisant ainsi l'invariant de la table. `OnceCell<T>` est à écriture unique : une fois que `set()` a réussi, `Eq` et `Hash` voient tous deux la même valeur pour toujours, de sorte que l'invariant Hash–Eq tient et que `Map<OnceCell<T>, V>` est sain.

`Display` pour `Cell` / `OnceCell` délègue de façon transparente au `Display` de la valeur interne ; l'enveloppe est invisible lors du rendu destiné à l'utilisateur. `Display` pour `RefCell` fait de même lorsqu'aucun emprunt mutable n'est actif et se rabat sinon sur la sentinelle `<borrowed>` (car délivrer un emprunt partagé pour `fmt` en même temps qu'un emprunt mutable violerait la vérification dynamique d'emprunt ; afficher la sentinelle est préférable à une panique au sein du mécanisme de formatage).

Pour les équivalents sûrs entre fils d'exécution, voir [`core.sync`](/fr/docs/stdlib/sync) (`AtomicInt`, `Mutex`, `RwLock`, `OnceLock`).

---

## Heap, Shared, Cow, Pin {#heap-shared-cow-pin}

| Type | Sémantique |
|---|---|
| `Heap<T>` | allocation unique sur le tas ; suivie par CBGR (références générationnelles à capacités) |
| `Shared<T>` | comptage de références atomique ; `Send + Sync` si `T: Send + Sync` |
| `Weak<T>` | référence non propriétaire vers un `Shared<T>` (casse les cycles) |
| `Cow<T>` | copie sur écriture (clone-on-write) — `&T` emprunté jusqu'à l'appel à `.to_mut()` |
| `Pin<T>` | encapsule une valeur et fournit un accès partagé à celle-ci |
| `ManuallyDrop<T>` | encapsule `T` pour empêcher la destruction automatique |
| `MaybeUninit<T>` | encapsule de la mémoire potentiellement non initialisée ; initialisation sûre |

### `Heap<T>` {#heap}

Un `Heap<T>` possède une allocation. Passer le propriétaire par valeur transfère la propriété. Pour emprunter la charge utile, `as_ref()` et `as_mut()` comparent la génération et l'époque stockées sur le propriétaire avec l'en-tête d'allocation. Une discordance déclenche une panique.

**Construction**

```verum
Heap.new(value: T) -> Heap<T>                          // panique en cas de manque de mémoire (OOM)
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // motif binaire 0
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // sans panique
```

`Heap.new_default()` et l'implémentation `Default` pour `Heap<T>` allouent la valeur retournée par `T.default()`. Un enregistrement peut fournir ses propres valeurs initiales de champs via son implémentation de `Default`.

**Déréférencement (vérifié par CBGR)**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // déréférencement implicite via le protocole Deref — même vérification CBGR
```

**Récupération ou transfert de la charge utile**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` déplace la valeur hors de l'enveloppe et libère l'allocation. `into_raw()` maintient l'allocation en vie et transfère sa responsabilité à l'appelant. Pour en reprendre la propriété, appelez `Heap.from_raw(p)` une fois dans un bloc `unsafe` avec le pointeur retourné par `into_raw()`. `leak()` consomme le propriétaire et retourne une référence mutable. L'allocation reste en vie après que le propriétaire a quitté la portée.

**Introspection CBGR**

Utilisez les méthodes suivantes pour inspecter un propriétaire et son en-tête d'allocation.

```verum
h.generation()         -> UInt32     // valeur mise en cache à la construction
h.epoch()              -> UInt16     // valeur mise en cache à la construction
h.is_valid()           -> Bool       // génération + époque concordent toutes deux avec l'en-tête
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // relit l'en-tête de manière atomique (Acquire)
h.current_epoch()      -> UInt16     // relit l'époque depuis l'en-tête
h.header_epoch()       -> UInt32     // alias de current_epoch (forme UInt32)
h.capabilities()       -> UInt16     // bits de capacité de l'en-tête
h.header_size()        -> Int        // taille en octets de l'en-tête CBGR (32)
```

`generation()` et `epoch()` lisent les valeurs stockées sur le propriétaire. `header_generation()` et `current_epoch()` lisent les valeurs correspondantes depuis l'en-tête d'allocation avec un ordonnancement `Acquire`.

**Implémentations de protocoles**

| Protocole | Contrainte | Comportement |
|---|---|---|
| `Deref` / `DerefMut` | toujours | `*h` appelle `as_ref` / `as_mut` (vérifié par CBGR) |
| `Drop` | toujours | Emprunte le chemin rapide vers la destruction de la charge utile et `cbgr_dealloc` lorsqu'aucun domaine de danger n'est actif ; sinon délègue à `core.mem.hazard.retire_cbgr_with_drop`, révoquant immédiatement la génération et différant la destruction et la désallocation tant qu'un `HazardGuard` / `ThinRefGuard<T>` épingle le bloc. |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` — allocation indépendante |
| `Debug` | `T: Debug` | encapsule sous la forme `Heap(<inner>)` |
| `Display` | `T: Display` | transparent — délègue à `T.fmt`, enveloppe invisible |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` et `Weak<T>` {#shared-and-weak}

```verum
// `new` est la seule fonction associée ici ; le reste sont des MÉTHODES.
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

Une copie par valeur d'un handle faible et un `clone()` explicite ajoutent chacun un observateur faible. Stocker le handle dans un enregistrement donne à cet enregistrement son propre observateur. Après la destruction du dernier propriétaire fort, les observateurs existants peuvent toujours être copiés et leurs appels à `upgrade()` retournent `Maybe.None`.

`Weak<T>` porte une égalité **`Eq`** et un hachage **`Hash`** fondés sur l'identité — deux `Weak<T>` sont égaux si et seulement s'ils ont été produits à partir de la même allocation `Shared<T>` (correspondance de `pointer + generation + epoch`). C'est la seule égalité saine pour des handles faibles : comparer les valeurs internes nécessiterait une mise à niveau puis un déréférencement, mais la mise à niveau peut échouer en cours de comparaison si un autre fil d'exécution détruit le dernier `Shared`, brisant la transitivité. L'égalité par identité permet à `Map<Weak<T>, V>` de fonctionner (caches brisant les cycles, registres d'observateurs indexés par clé faible). `Debug` sur `Weak<T>` affiche `Weak { gen: N, epoch: M, alive }` ou `… dropped }` pour les vidages post-mortem sans divulguer de pointeurs bruts.

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // clone si Borrowed
```

### `Pin<T>` {#pin}

`Pin<T>` (`public type affine Pin<T> is { storage: Heap<T> }`) possède sa charge utile dans une allocation `Heap<T>` à une adresse stable à travers les déplacements de l'enveloppe. L'accès partagé via `get_ref()` / `as_ref()` maintient la charge utile en place pour tout `T`.

`pin.set(value)` exige `T: Unpin`. Elle stocke le remplacement et retourne la valeur précédente. L'appelant prend possession de cette valeur et doit la consommer lorsque `T` est linéaire. Appeler `pin.into_inner()` extrait la charge utile (en exigeant également `T: Unpin`).

### Utilitaires pour pointeurs bruts et mémoire {#raw-pointer-and-memory-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // fuites mémoire
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
swap(&mut a, &mut b)                           // échange les valeurs en place
copy(dst, src, count)                          // copie sûre en cas de chevauchement
copy_nonoverlapping(dst, src, count)           // copie sans chevauchement
memcmp(a, b, count)                            // comparaison brute d'octets
slice_from_raw_parts(ptr, len)                 // &[T] non sûr
slice_from_raw_parts_mut(ptr, len)             // &mut [T] non sûr
try_alloc(layout)  try_alloc_zeroed(layout)    // allocation faillible
try_realloc(ptr, old_layout, new_size)
```

### Implémentations de protocoles — Display est transparent, Debug est encapsulé {#protocol-implementations-display-is-transparent-debug-is-wrapped}

Les types de pointeurs intelligents dans `core.base.memory` suivent une asymétrie délibérée entre **Display** et **Debug** :

| Type | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` — enveloppe invisible | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` — enveloppe invisible | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` — invisible | `Borrowed(<inner>)` / `Owned(<inner>)` |

**Justification** :

  * `Display` sert au **rendu destiné à l'utilisateur** — `print(x)`, `f"…{x}…"`, corps d'erreur des protocoles réseau, lignes de journal. Les pointeurs de type boîte sont conceptuellement invisibles à cette couche : `print(Heap.new(42))` doit produire `42`, et non `Heap(42)`.

  * `Debug` sert à la **charge utile de journalisation structurée** — `core.base.log.{trace,debug,info,warn,error}`, `f"…{x:?}…"`, vidages de type gdb, sérialiseurs d'instantanés. Ici, l'enveloppe EST une information : savoir `Heap("hello")` par opposition au brut `"hello"` distingue une valeur « possédée sur le tas » d'une valeur sur la pile lors de l'analyse d'un incident.

Cette séparation s'aligne sur le [contrat triplet Display + Debug + Eq](#the-display-debug-eq-triple-error-type-contract) ci-dessus — chaque type de pointeur public de la bibliothèque standard fournit `Display + Debug + Eq + Hash + Clone + Default + Ord` (sous réserve des contraintes du type interne).

Pour l'ensemble complet des primitives mémoire, voir [`mem`](/fr/docs/stdlib/mem).

---

## `panic` et assertions {#panic-and-assertions}

### Déclencher une panique {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // immédiat ; sans déroulement de pile
exit(code) -> !
```

### Assertions {#assertions}

Assertions de base — toujours actives, paniquent en cas d'échec :

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

Assertions étendues (ajoutées pour des tests de qualité de référence — voir **[Outillage → Tests](/fr/docs/tooling/testing)**) :

```verum
// Comparaison de flottants avec tolérance — utilisez ceci À LA PLACE de assert_eq
// sur toute valeur de type Float ; l'égalité IEEE-754 directe n'est presque jamais
// ce que vous souhaitez après des calculs arithmétiques.
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// Vérification d'intervalle inclusif : échoue si v < lo ou v > hi.
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// Vérification de tri croissant sur &List<T>. O(n).
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// Vérification d'appartenance. Parcours linéaire O(n).
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// Attend que la fermeture panique. Réussit ssi elle panique ; fait échouer
// l'assertion si la fermeture retourne normalement. Implémentée via
// catch_unwind.
assert_panics<T>(f: fn() -> T, msg: Text)
```

Variantes réservées au débogage — supprimées dans les compilations release :

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### Marqueurs {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("not implemented") -> !
todo("write me") -> !
```

### Interception des paniques {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

Utilisez `catch_unwind_async` lorsque le rappel effectue un `await`. Un retour normal produit `Result.Ok(value)`. Une panique qui se déroule à travers ce rappel produit le même message et le même emplacement source que l'opération synchrone.

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### Utilitaires à la compilation {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

Avec le déroulement de pile activé, `catch_unwind` retourne `Result.Err(PanicInfo)` lorsque le rappel panique. Pour une panique levée par `panic_at`, `info.location()` retourne le fichier, la ligne et la colonne enregistrés dans `Maybe.Some`. Pour `panic(message)`, elle retourne `Maybe.None`. `resume_unwind` préserve le message et l'emplacement d'origine.

La fonction `unsafe` [`core.sys.init.set_panic_handler`](./sys.md#initialization) installe un rappel qui s'exécute une fois lorsqu'une panique commence. Il reçoit le message, le fichier, la ligne et la colonne via `&SysInitPanicInfo`. Le compilateur doit pouvoir prouver que l'appel et le nettoyage de toutes les valeurs capturées se terminent sans suspension. Le gestionnaire par défaut écrit les détails de la panique sur la sortie d'erreur standard.

### `dbg` — affichage et propagation {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr : [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — environnement du processus {#env-process-environment}

### Arguments en ligne de commande {#cli-arguments}

`args()` retourne le nom du programme suivi de ses arguments sous forme de `List<Text>`. Dans l'interpréteur, l'indice zéro est le chemin d'entrée. Dans un exécutable natif, c'est le nom du programme fourni par le système d'exploitation. Les arguments vides et les valeurs littérales `--` passées au programme occupent chacun une position.

`args_count()` retourne le nombre d'entrées. `arg(i)` lit une entrée sous forme de `Maybe<Text>` et retourne `Maybe.None` pour un indice hors de la liste. `args_os()` retourne un itérateur `Args` sur les mêmes entrées sous forme de texte. À la frontière du système d'exploitation, l'UTF-8 mal formé est décodé avec le caractère de remplacement standard.

### Variables d'environnement {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // itérateur sur (Text, Text)
vars_list() -> List<(Text, Text)>
```

`VarError` est `NotPresent | NotUnicode(List<Byte>)`.

`vars()` prend un instantané de l'environnement du processus. Chaque paire contient le nom et sa valeur, y compris une valeur vide ou tout caractère `=` à l'intérieur de la valeur. Les modifications effectuées après l'appel sont visibles pour un nouvel itérateur.

### Emplacements standard {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME ou USERPROFILE
user() -> Maybe<Text>           // USER ou USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL ou COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP ou /tmp
```

### Informations de plateforme {#platform-info}

```verum
os_name() -> Text       // "macos", "linux", "windows"
arch() -> Text          // "aarch64", "x86_64", ...
os_family() -> Text     // "unix" ou "windows"
```

### Sortie du processus {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### Utilitaires de chemins {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // découpe une chaîne de style PATH
```

---

## `Data` — valeur typée dynamique {#data-dynamic-typed-value}

Lorsque vous ne connaissez véritablement pas le schéma (par exemple lors de la lecture d'une configuration JSON arbitraire), `Data` est la valeur dynamique de type JSON :

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### Construction et analyse {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### Prédicats de type et accesseurs {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### Accès aux objets et tableaux {#object-and-array-access}

Un objet utilise une clé `Text` et un tableau utilise un indice `Int`. Les crochets sélectionnent la valeur `Data` stockée, de sorte que des expressions telles que `root["items"][0]` peuvent parcourir des valeurs imbriquées. Une clé manquante, un indice hors limites ou un mauvais type de conteneur provoque une panique.

Sur macOS, le code natif peut interrompre l'exécution (abort) lors de la construction d'un objet `Data` contenant un tableau et un second champ, avant la première recherche. L'interpréteur peut construire et indexer ce même objet.

| Opération | Résultat |
|---|---|
| `value.get(key)`, `value.at(index)` | Une référence partagée dans `Maybe.Some` lorsque l'emplacement existe. |
| `value.get_mut(key)`, `value.at_mut(index)` | Une référence mutable dans `Maybe.Some`. Écrire à travers elle met à jour le conteneur. |
| `value.keys()`, `value.values()` | Une liste optionnelle de clés ou de valeurs provenant d'un objet. |

Les recherches optionnelles retournent `Maybe.None` pour une clé manquante, un indice négatif ou hors limites, ou un autre type de conteneur. Un emplacement contenant `Data.Null` produit toujours `Maybe.Some`.

### Fusion et sortie textuelle {#merging-and-text-output}

`value.merge(&other)` et `value.deep_merge(&other)` combinent des valeurs. `value.to_json()` génère du JSON et `value.to_json_pretty()` ajoute l'indentation. Les clés d'objet et les valeurs textuelles sont entourées de guillemets et échappées. `value.to_string()` retourne les caractères d'origine d'une valeur textuelle et utilise la forme JSON compacte pour les autres variantes.

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

Pour les schémas typés, préférez des types enregistrements dédiés avec `@derive(Serialize, Deserialize)` — voir [`serde.vr`](#serialisation-serialize-deserialize) ci-dessous.

---

## Sérialisation — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

Le format est fourni par une implémentation de la paire de protocoles `Serializer` / `Deserializer` (une par format : JSON, TOML, YAML, …). La plupart des types utilisateurs utilisent simplement `@derive(Serialize, Deserialize)` et laissent un pilote de format dans [`core.encoding`](/fr/docs/stdlib/encoding) ou [`core.configuration`](/fr/docs/stdlib/configuration) piloter la sérialisation.

Constructeurs utilitaires :

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | Un pilote de format emprunte son sérialiseur actif lorsqu'il commence un enregistrement. |
| `RecordSerializer.serialize_field(name, &value)` | Écrit le nom du champ, puis demande à la valeur de se sérialiser dans le même format. |
| `RecordSerializer.end()` | Consomme l'écrivain et retourne la sortie de `serialize_none()` du format. |

Une erreur sur le nom arrête l'écriture du champ avant que le format ne reçoive sa valeur. Une erreur sur la valeur est retournée à l'appelant après l'écriture du nom. Un format qui ne stocke que des compteurs scalaires peut terminer le même écrivain avec `end()` après une écriture de champ réussie ou après avoir géré une erreur de champ. Si le format conserve une référence vers une valeur de champ, cette valeur doit vivre aussi longtemps que le format l'utilise.

`SerdeError` est l'erreur commune : les constructeurs incluent `unexpected_type(expected, found)`, `missing_field(name)`, `unknown_field(name)`.

---

## `error` — traces d'appel et chaînes d'erreurs {#error-backtraces-and-chains}

Un `StackFrame` expose son nom de fonction, son nom de fichier, sa ligne et sa colonne. Lisez les cadres d'un `Backtrace` via `frames()` dans l'ordre du plus interne au plus externe.

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| Méthode | Résultat |
|---|---|
| `Backtrace.capture()` | Capture la pile d'appels VBC (Verum Bytecode) courante dans l'interpréteur. Le code natif retourne une trace vide. |
| `Backtrace.from_frames(frames)` | Conserve les cadres fournis dans l'ordre. |
| `bt.frames()` | Emprunte la liste des cadres. |
| `bt.is_empty()`, `bt.len()` | Indiquent si la liste est vide et combien de cadres elle contient. |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### Rendu de chaîne d'erreurs {#chain-rendering}

`format_error_chain(&error)` retourne la première description suivie d'une ligne commençant par `caused by: ` pour chaque source. `ErrorChain.new(&error)` implémente à la fois `Iterator` et `IntoIterator` et produit les mêmes descriptions dans l'ordre ; vous pouvez donc le consommer directement dans une boucle `for cause in ErrorChain.new(&error)` ou le piloter manuellement avec `next()`. Une fois que l'itérateur retourne `Maybe.None`, les appels ultérieurs continuent de retourner `Maybe.None`.

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — protocole de journalisation structurée {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### Constructeurs de niveaux (fonctions libres) {#level-constructors-free-functions}

Pour les sites d'importation `mount` qui préfèrent le style par fonction libre à `LogLevel.Trace` :

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` lui-même implémente `Eq`, `Ord`, `Clone`, `Copy`, `Hash`, `Display`, `Debug`, `Default` (par défaut `Info`) ; `severity()` → `0..4` et `name()` → `"TRACE".."ERROR"` sont les accesseurs principaux.

### Construction de `LogRecord` {#logrecord-construction}

*Méthodes de construction chaînables (chacune retourne un nouvel enregistrement) :*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | canonique à 3 arguments |
| `LogRecord.simple(level, message)` | raccourci, `fields = []` |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — constructeur impératif {#logrecordbuilder-imperative-builder}

Pour les endroits où un enregistrement est assemblé à travers des chemins de flot de contrôle (par exemple en attachant des champs conditionnellement avant la finalisation) :

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon.disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

Valeurs par défaut : `Info` / message vide / aucun champ / aucun emplacement source.

### Journaliser avec un fournisseur {#logging-with-a-provider}

`trace`, `debug`, `info`, `warn` et `error` transmettent leur niveau et leur message au journaliseur dans la portée courante. Déclarez `using [Logger]` sur les fonctions qui utilisent ces opérations et fournissez un backend avec `provide`.

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` écarte les messages. Pour fournir un backend applicatif, implémentez `Logger.log` et `Logger.is_enabled` sur son type. Un `provide Logger` imbriqué sélectionne le backend interne pour ce bloc et restaure le backend externe à la fin du bloc. [Fournisseurs de contextes](./context.md)

---

## `coinductive` — analyse de productivité et de bisimulation {#coinductive-productivity-bisimulation-analysis}

Utilisez `corec_call` pour enregistrer un appel récursif et sa profondeur de garde. `check_productivity` signale les noms des appels non gardés. Pour le comportement observé, construisez une trace à partir d'observations étiquetées avec `trace`.

`bisimilar_up_to(left, right, depth)` compare les étiquettes et les charges utiles dans l'ordre. `Distinct.divergence_at` est l'indice de base zéro de la première observation divergente, y compris une observation présente d'un seul côté. `Bisimilar.observed_depth` compte combien d'observations ont concordé dans la borne demandée. Une borne de zéro n'inspecte aucune des deux traces.

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## Protocoles marqueurs de coercition (`core.base.coercion`) {#coercion-marker-protocols-core-base-coercion}

Anneau 0 (`primitive`, réexporté par `core.prelude`). `core.base.coercion` remplace les listes de noms de types codées en dur dans le vérificateur de types par des protocoles marqueurs vides auxquels les types adhèrent via des blocs `implement`.

| Protocole | Règle de coercition de l’unificateur | Implémenteurs typiques |
|---|---|---|
| `IntCoercible` | Coercition bidirectionnelle `Self ↔ Int` dans les contextes arithmétiques, de comparaison et d’indexation (la conversion à l’exécution dépend toujours de `Cast` / `From<Int>`). | Descripteurs FFI, `FileDesc`, `Duration`, champs de bits |
| `TensorLike` | Coercition bidirectionnelle `Float ↔ Tensor<Float>` dans les expressions mathématiques. | `DynTensor<T>`, `Vector<T>`, `Tangent<T>`, `Cotangent<T>` |
| `Indexable` | **Marqueur déclaratif uniquement** — non lu par l’unificateur ; documente la prise en charge de l’indexation `[i: Int]` pour les lecteurs. | `List<T>`, tranches, `Range` |
| `RangeLike` | Accepte des valeurs d’intervalle là où une forme de plage de tranche `(Maybe<USize>, Maybe<USize>)` est attendue. | `Range`, `RangeInclusive`, `RangeFrom`, `RangeTo` |
| `BytewiseFfi` | Coercition bidirectionnelle `[Byte]` ↔ enregistrement FFI compact à travers les frontières OS/ABI. | `Sockaddr`, `SockaddrIn`, enregistrements `sockaddr` de plateforme |
| `SizedNumeric` | Coercition croisée entre types numériques dimensionnés et enveloppes scalaires ; **distinct de `Numeric`** (aucune méthode arithmétique requise). | `UInt8`..`Int128`, `Float32`/`Float64`, `Duration`, `Instant` |
| `ArrayCoercible` | Admet les littéraux de tableaux de taille fixe `[T; N]` là où un conteneur ordonné à un seul paramètre `C<T>` est attendu. | `List<T>` (à ne **pas** implémenter pour les ensembles ou tables non ordonnés) |

```verum
type Port is (UInt16);
implement IntCoercible for Port {}
```

---

## Méthodes primitives (`primitives.vr`) {#primitive-methods-primitives-vr}

Méthodes inhérentes sur les types numériques, booléens et caractères intégrés (`core/base/primitives.vr`). Sélection des éléments principaux — consultez le source pour la matrice complète des entiers dimensionnés (`Int8`..`Int128`, `UInt8`..`UInt128`, `ISize`, `USize`, `Float32`).

Pour les récepteurs entiers signés et non signés, `x.min(y)` et `x.max(y)` sélectionnent le plus petit ou le plus grand opérande selon l'ordre entier du récepteur. Avec `lo <= hi`, `x.clamp(lo, hi)` retourne `lo` en dessous de l'intervalle, `hi` au-dessus, et `x` à l'intérieur. Les trois méthodes préservent toute la largeur de l'entier, y compris pour `Int128` et `UInt128`.

La méthode numérique `value.format_width(width, fill)` formate le texte décimal par défaut et le complète à gauche. Le signe compte dans la largeur. Par exemple, une largeur de quatre avec `.` comme caractère de remplissage formate `-7` en `..-7`. Une largeur inférieure ou égale à la longueur du nombre préserve chaque chiffre.

Les méthodes numériques `to_ne_bytes` et `from_ne_bytes` utilisent l'ordre des octets de la cible de compilation. Chaque valeur occupe toute sa largeur de stockage. Par exemple, `Int` produit une `List<Byte>` de huit éléments et `UInt128` produit une `List<Byte>` de 16 éléments. Ces listes sont possédées indépendamment et mutables. `Int32`, `UInt32` et les types à virgule flottante utilisent des tableaux d'octets de taille fixe. `ISize` et `USize` utilisent une `List<Byte>` dont la longueur correspond à la largeur de pointeur de la cible en octets. Une liste passée à `from_ne_bytes` doit contenir exactement le nombre d'octets requis par le type du récepteur.

### `Int` (entier signé 64 bits) {#int-64-bit-signed}

```text
constantes :     Int.MIN  Int.MAX  Int.BITS
prédicats :      is_positive, is_negative, is_zero, is_power_of_two, in_range
arithmétique :   abs, unsigned_abs (-> UInt64), signum, pow(exp), min, max, clamp,
                 midpoint, abs_diff, ilog2, ilog10
avec contrôle :  checked_add, checked_sub, checked_mul, checked_div, checked_rem,
                 checked_neg, checked_shl, checked_shr, checked_pow
modulo :         wrapping_add, wrapping_sub, wrapping_mul, wrapping_div, wrapping_rem,
                 wrapping_neg, wrapping_shl, wrapping_shr
saturant :       saturating_add, saturating_sub, saturating_mul, saturating_pow
débordement :    overflowing_add, overflowing_sub, overflowing_mul,
                 overflowing_shl, overflowing_shr (-> (Int, Bool))
bits :           leading_zeros, trailing_zeros, count_ones, count_zeros,
                 swap_bytes, reverse_bits, rotate_left, rotate_right, to_bits
octets :         to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes ([Byte; 8]),
                 to_ne_bytes, from_ne_bytes (List<Byte>)
euclidien :      div_euclid, rem_euclid
conversion :     to_float, to_binary, to_hex, to_octal, to_text, format_width,
                 Int.from_str_radix(&Text, radix) -> Result<Int, ParseError>
```

Utilisez `n.unsigned_abs()` lorsque la grandeur doit tenir pour tout `Int`. Son résultat `UInt64` représente exactement la grandeur de `Int.MIN` sous la forme `9223372036854775808_u64`. Pour analyser du texte en base 10, utilisez `text.parse_int()` (dans `core.text`) ou `FromStr`.

### `Float` (flottant 64 bits IEEE 754) {#float-64-bit-ieee-754}

```text
constantes :     Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.EPSILON
                 Float.INFINITY  Float.NEG_INFINITY  Float.NAN  Float.BITS
                 Float.PI  Float.E
constructeurs :  Float.infinity(), Float.neg_infinity(), Float.nan()
classification : is_nan, is_infinite, is_finite, is_normal, is_subnormal,
                 is_positive, is_negative, is_sign_positive, is_sign_negative, is_zero
arithmétique :   abs, signum, recip, trunc, fract, round, ceil, floor,
                 sqrt, cbrt, pow(exp), powi(n), exp, exp_m1, exp2,
                 ln, ln_1p, log10, log2, log_base(base), div_euclid, rem_euclid
trigonométrie :  sin, cos, tan, asin, acos, atan, atan2, Float.from_atan2, sin_cos,
                 to_degrees, to_radians
hyperbolique :   sinh, cosh, tanh, asinh, acosh, atanh
opérations :     min, max, clamp, mul_add, copysign, hypot, midpoint, lerp, total_cmp
octets/bits :    to_bits, Float.from_bits, to_le_bytes, to_be_bytes, to_ne_bytes,
                 from_le_bytes, from_be_bytes, from_ne_bytes ([Byte; 8])
conversion :     to_int, to_text, to_precision(n), format_width
```

Pour analyser du texte décimal en `Float`, utilisez `text.parse_float()` (dans `core.text`) ou `FromStr`.

`Float32` utilise la précision IEEE 754 binary32. Un transtypage depuis `Float`, un littéral `_f32` et un littéral affecté à une liaison `Float32` s'arrondissent tous à cette précision. Par exemple, `16777217.0 as Float32` s'élargit de nouveau en `16777216.0`. `Float32.to_bits()` retourne un `UInt32`. L'encodage de `1.0_f32` est `0x3f800000`, et `1e-40` est dénormalisé (subnormal) en binary32.

### `Bool` {#bool}

```text
and_then(other: Bool) -> Bool
or_else(other: Bool) -> Bool
xor(other: Bool) -> Bool
to_int() -> Int                        // 0 ou 1
select<T>(if_true: T, if_false: T) -> T
```

`Bool` implémente `Display`, `Debug` et `ToString` (produisant `"true"` / `"false"`). Pour analyser un booléen depuis du texte, appelez `text.parse_bool()` (dans `core.text`).

### `Char` {#char}

```text
classification : is_ascii, is_alphabetic, is_numeric, is_alphanumeric, is_whitespace,
                 is_control, is_digit(radix), is_uppercase, is_lowercase
casse :          to_uppercase, to_lowercase
chiffres :       to_digit(radix) -> Maybe<Int>, Char.from_digit(digit, radix) -> Maybe<Char>
encodage :       len_utf8, len_utf16, encode_utf8(&mut [Byte]) -> Int, escape_debug, to_text
```

Les utilitaires Unicode supplémentaires (`general_category`, `GeneralCategory`, `is_valid_unicode`, `encode_utf16`, `escape_unicode`, `escape_default`, utilitaires ASCII et `CharPattern`) résident dans [`core.text`](/fr/docs/stdlib/text#char).

### `Byte` (alias de `UInt8`) {#byte-alias-for-uint8}

```text
ascii :       is_ascii_alphabetic, is_ascii_digit, is_ascii_alphanumeric,
              is_ascii_whitespace, to_ascii_uppercase, to_ascii_lowercase
arithmétique: checked_add, saturating_add, wrapping_add,
              checked_sub, saturating_sub, wrapping_sub
conversion :  to_int (-> Int)
```

Parce que `Byte` est un alias de type pour `UInt8`, toute constante de `UInt8` (`MIN = 0`, `MAX = 255`, `BITS = 8`) et toute méthode numérique ou bit à bit (`min`, `max`, `clamp`, `checked_*`, `wrapping_*`, `saturating_*`, `overflowing_*`, `count_ones`, `leading_zeros`, `to_hex`, `UInt8.from_str_radix`, etc.) est également disponible. Convertissez depuis `Int` à l’aide d’un transtypage explicite (`n as Byte`) ou d’un `TryFrom` vérifié.

---

## Gestion de versions, filtrage par motifs et distance entre chaînes {#ids-and-versioning}

:::info{title="Les identifiants uniques résident dans core.id"}
Les générateurs d’identifiants UUID (RFC 9562 v4/v7), ULID, NanoID et Snowflake appartiennent à l’anneau 2 [`core.id`](/fr/docs/stdlib/id) (`mount core.id.{uuid, ulid, nanoid, snowflake};`).
:::

### `semver` — Semantic Versioning 2.0.0 {#semver-semantic-versioning-2-0-0}

`SemVer` expose des champs publics (`major: UInt64`, `minor: UInt64`, `patch: UInt64`,
`pre_release: List<Text>`, `build_meta: List<Text>`) ainsi que les méthodes d'accès
`major()`, `minor()`, `patch()` (renvoyant `UInt64`) et `prerelease_identifiers()`
(renvoyant `&List<Text>`, vide pour une version finale). `SemVer.parse` lit une chaîne
de version complète. `SemVer` implémente `Display` (incluant les métadonnées de
compilation), `Debug` (`SemVer(...)`), `Eq`, `Ord`, `Clone` et `Hash`.

```verum
mount core.base.semver.SemVer;

fn main() {
    let a = SemVer.parse(&"1.2.3-beta.1+build.5").unwrap();
    let b = SemVer.parse(&"1.2.3").unwrap();
    assert(a.major() == 1_u64);
    assert(a.prerelease_identifiers().len() == 2);
    assert(a.cmp(&b) is Ordering.Less);
}
```

`cmp` compare les numéros majeur, mineur puis correctif. À numéros égaux, une
pré-version précède la version finale. Les identifiants de pré-version se comparent
dans l’ordre, les numériques avant les alphanumériques. À préfixe égal, la liste la
plus courte vient en premier. Les métadonnées de compilation ne modifient pas cet
ordre.

`compare_prerelease` compare uniquement la partie pré-version à une liste
`&List<Text>` déjà analysée et renvoie un `Ordering` sans valider les identifiants.
Les identifiants numériques de pré-version peuvent dépasser la capacité d’un
`UInt64`.

### Contraintes de version {#version-requirements}

Pour les [dépendances publiées](/fr/docs/reference/verum-toml#version-requirements),
utilisez `core.base.semver_constraint.parse_cargo`. `parse_extended` et son alias
`parse` acceptent aussi les alternatives avec `||` et les comparaisons séparées par
des espaces ou des tabulations. Chaque alternative accepte jusqu’à 32 comparaisons.
Les intervalles avec tiret et les parenthèses ne sont pas pris en charge.

Les deux analyseurs renvoient un `Result<SemVerConstraint, SemVerConstraintError>`.
Les composants numériques doivent tenir dans un `UInt64`. Les zéros initiaux sont
interdits pour ces composants et les identifiants numériques de pré-version. Les
suffixes de pré-version et de compilation exigent une version complète
`major.minor.patch`.

`matches_default` accepte une pré-version seulement si une alternative satisfaite
mentionne explicitement une pré-version avec les mêmes numéros majeur, mineur et
correctif. `matches_allow_prerelease` lève cette condition tout en conservant les
comparaisons. Les métadonnées de compilation n’influencent pas le résultat.

### `glob` — filtrage par motifs de type shell {#glob-shell-style-pattern-matching}

Anneau 2 (`data`). À importer via `mount core.base.glob;`.

```verum
mount core.base.glob;

fn main() {
    assert(glob.matches(&"src/**/*.vr", &"src/foo/bar.vr"));
    assert(!glob.matches(&"*.vr", &"src/lib.vr"));       // * ne traverse pas /

    let pat = glob.compile(&"target/**").unwrap();
    assert(pat.matches_path(&"target/debug/verum"));

    let ci = glob.compile_with(&"README.*", false).unwrap();
    assert(ci.matches_path(&"readme.md"));
}
```

| Fonction / Type | Signature / Variantes |
|---|---|
| `compile` | `fn(pattern: &Text) -> Result<GlobPattern, GlobError>` (sensible à la casse) |
| `compile_with` | `fn(pattern: &Text, case_sensitive: Bool) -> Result<GlobPattern, GlobError>` |
| `matches` | `fn(pattern: &Text, path: &Text) -> Bool` (compilation + correspondance en un appel ; retourne `false` sur motif invalide) |
| `GlobPattern.matches_path` | `fn(&self, path: &Text) -> Bool` |
| `GlobError` | `UnclosedClass \| EmptyClass \| TrailingEscape` (`Display`, `Debug`, `Eq`) |

| Forme | Correspondance |
| ---- | ------- |
| `*` | séquence de caractères hors séparateur |
| `**` | nombre quelconque de segments de chemin |
| `?` | un seul caractère hors séparateur |
| `[abc]` / `[a-z]` / `[!abc]` | classe / plage / négation (`^` également accepté) |
| `\c` | caractère littéral `c` |

`**` suit `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)` — la convention standard de `.gitignore` et des manifestes d’espaces de travail. La correspondance s’exécute de manière itérative sur une unique ligne booléenne en temps pire cas `O(|pattern| * |path|)` sans retour sur trace récursif.

### `string_distance` — Levenshtein et Jaro-Winkler (`core.base.string_distance`) {#stringdistance-levenshtein-jaro-winkler-core-base-stringdistance}

Anneau 2 (`data`). Utilitaires de distance d’édition et de similarité au niveau octet pour les suggestions typographiques, la recherche floue et le rapprochement d’enregistrements. À importer via `mount core.base.string_distance;`.

| Fonction | Signature | Notes |
|---|---|---|
| `levenshtein` | `fn(a: &[Byte], b: &[Byte]) -> Int` | Distance d’édition exacte (insertion/suppression/substitution) ; temps `O(m * n)`, espace `O(min(m, n))` par ligne glissante. |
| `levenshtein_bounded` | `fn(a: &[Byte], b: &[Byte], max: Int) -> Maybe<Int>` | Interrompt tôt avec `Maybe.None` dès que chaque cellule d’une ligne dépasse `max`. |
| `jaro` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Similarité de Jaro dans `[0.0, 1.0]`. |
| `jaro_winkler` | `fn(a: &[Byte], b: &[Byte]) -> Float` | Jaro avec bonus de préfixe commun jusqu’à 4 octets (`0.1 * prefix * (1 - jaro)`) lorsque la similarité de base vaut au moins `0.7`. |
| `closest` | `fn(query: &[Byte], candidates: &[&[Byte]], max_distance: Int = 3) -> Maybe<(Int, Int)>` | Retourne `(best_index, distance)` dans la limite de `max_distance`. |
| `levenshtein_text` | `fn(a: &Text, b: &Text) -> Int` | Enveloppe de commodité `Text` au-dessus de `levenshtein`. |
| `jaro_text` | `fn(a: &Text, b: &Text) -> Float` | Enveloppe de commodité `Text` au-dessus de `jaro`. |
| `jaro_winkler_text` | `fn(a: &Text, b: &Text) -> Float` | Enveloppe de commodité `Text` au-dessus de `jaro_winkler`. |
| `closest_text` | `fn(query: &Text, candidates: &List<Text>, max_distance: Int = 3) -> Maybe<Text>` | Retourne un clone du candidat le plus proche dans la limite de `max_distance`. |
| `closest_n` | `fn(query: &Text, candidates: &List<Text>, n: Int) -> List<(Text, Int)>` | Les `n` meilleures paires `(candidate, distance)` triées par distance croissante (égalités départagées par l’ordre d’entrée). |

```verum
mount core.base.string_distance.{levenshtein_text, jaro_winkler_text, closest_text};

fn main() {
    assert_eq(levenshtein_text(&"kitten", &"sitting"), 3);
    assert(jaro_winkler_text(&"martha", &"marhta") > 0.95);

    let cmds: List<Text> = ["commit".clone(), "branch".clone(), "checkout".clone()];
    assert_eq(closest_text(&"cmmit", &cmds, 2), Maybe.Some("commit".clone()));
}
```

---

## Alias de résultat à la racine et constantes de version {#root-result-aliases-and-version-constants}

`core.base` exporte également les alias de résultat pratiques `TextResult<T>`
(`Result<T, Text>`) et `StdResult<T>` (`Result<T, Error>`), ainsi que les
constantes de version de la bibliothèque standard `VERSION` (`&Text`),
`VERSION_MAJOR` / `MAJOR_VERSION`, `VERSION_MINOR` / `MINOR_VERSION` et
`VERSION_PATCH` / `PATCH_VERSION`.

---

## Voir aussi {#see-also}

- **[collections](/fr/docs/stdlib/collections)** — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet`.
- **[text](/fr/docs/stdlib/text)** — `Text` (chaîne UTF-8), `Char`, formateur, expressions régulières, littéraux étiquetés.
- **[mem](/fr/docs/stdlib/mem)** — allocateur CBGR (références générationnelles à capacités) et implémentation sous `Heap` / `Shared`.
- **[sync](/fr/docs/stdlib/sync)** — équivalents sûrs entre fils d'exécution de `Cell`, atomiques, `Mutex`, `RwLock`.
- **[Langage → motifs](/fr/docs/language/patterns)** — syntaxe des motifs utilisée avec `Maybe` / `Result`.
- **[Langage → gestion des erreurs](/fr/docs/language/error-handling)** — `Result`/`Maybe`/`?`/`throws`/`try`/`recover`.
