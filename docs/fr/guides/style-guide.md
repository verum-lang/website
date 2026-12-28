---
sidebar_position: 2
title: Guide de style
description: Nommage, formatage, importations, idiomes — les conventions suivies par la bibliothèque standard.
locale: "fr"
canonicalId: "guides/style-guide"
canonicalSha256: "ad008d407bb423d9"
slug: "/fr/docs/guides/style-guide"
---

# Guide de style {#style-guide}

Conventions utilisées par `core/` et le compilateur lui-même. Appliquées par
`verum fmt` ; imposées (avec surcharges possibles) par `verum lint`.

## Démarrage rapide {#quick-start}

Extrait de référence respectant chaque règle de nommage et de formatage de ce
guide (constantes en `SCREAMING_SNAKE_CASE`, types et variantes en
`UpperCamelCase`, fonctions en `snake_case` et filtrage qualifié sur les
variantes) :

```verum
const MAX_RETRIES: Int = 3;

type JobId is (Int);

type JobStatus is Queued | Running | Completed(Int);

fn format_job(id: JobId, status: &JobStatus) -> Text {
    match status {
        JobStatus.Queued => f"job#{id.0}:queued",
        JobStatus.Running => f"job#{id.0}:running",
        JobStatus.Completed(ms) => f"job#{id.0}:done({ms}ms)",
    }
}

fn main() {
    let id = JobId(42);
    let summary = format_job(id, &JobStatus.Completed(18));
    assert_eq(MAX_RETRIES, 3);
    assert_eq(summary, "job#42:done(18ms)");
    print(f"style-guide ok: {summary}");
}
```

## Aide-mémoire synthétique {#style-cheat-sheet}

| Élément | Convention | Exemple |
|---|---|---|
| Types, enregistrements, variantes somme, protocoles | `UpperCamelCase` | `type UserId is (Int);`, `Maybe.Some(v)` |
| Fonctions, méthodes, variables locales, champs, modules | `snake_case` | `fn parse_header(&self)`, `core.net.http` |
| Constantes et variables statiques | `SCREAMING_SNAKE_CASE` | `const MAX_RETRIES: Int = 5;` |
| Visibilité | `public`, `public(cog)`, `public(super)`, privé par défaut | `public fn open(...)` |
| Formatage (`verum.toml` `[fmt]`) | 4 espaces, `max_width = 100`, virgules finales, `mount` triés | `verum fmt --check` |
| Tests | `@test` / `@property` de premier niveau sous `tests/*.vr` | `verum test` |

## Nommage {#naming}

### Types {#types}

`UpperCamelCase`. Les constructeurs de types (variantes) utilisent la même casse.

```verum
type User is { id: UserId, name: Text };
type Shape is Circle | Square | Triangle;
type HttpError is Timeout | ConnectionReset | InvalidStatus(Int);
```

### Protocoles {#protocols}

`UpperCamelCase`, généralement un verbe ou un adjectif.

```verum
type Serializable is protocol { ... };
type Ord          is protocol { ... };
type IntoIterator is protocol { ... };
```

### Fonctions, méthodes, variables {#functions-methods-variables}

`snake_case`.

```verum
fn build_query(filter: &Filter) -> Query { ... }
let request_count = 0;
```

### Constantes et variables statiques {#constants-statics}

`UPPER_SNAKE_CASE`.

```verum
const MAX_RETRIES: Int = 3;
const DEFAULT_BUF_CAPACITY: Int = 8192;
static mut COUNTER: AtomicU64 = AtomicU64.new(0);
```

### Modules {#modules}

`lower_snake_case`, au singulier pour les concepts, au pluriel lorsque le module
rassemble des instances.

```
core.net.tcp           // concept
core.collections       // collection de types
core.math.linalg       // sous-domaine
```

### Paramètres génériques {#generic-parameters}

Une seule lettre, en majuscule, parlante lorsque c'est possible. Utilisez `T` pour un unique
paramètre de type, `K`/`V` pour les clés/valeurs, `E` pour les erreurs, `F` pour les
fonctions, `S` pour l'état, `I` pour les itérateurs.

```verum
fn fold<I, T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Durées de vie {#lifetimes}

Verum n'exige pas d'annotations de durée de vie dans les signatures — CBGR et
l'analyse d'échappement assurent la sûreté des références. Les jetons de durée de vie (`'a`, `'b`)
sont acceptés par l'analyseur syntaxique pour la lisibilité ou la migration depuis d'autres
langages, mais ils sont ignorés et n'imposent aucune contrainte d'emprunt.
Omettez-les dans du code Verum idiomatique.

## Formatage {#formatting}

`verum fmt` fait autorité. Règles principales qu'il applique :

- **Indentation de 4 espaces.** Pas de tabulations.
- **Largeur de ligne de 100 caractères.** Exceptions pour les URL et les longs
  littéraux.
- **Virgules finales** dans les listes / tuples / enregistrements multi-lignes.
- **Une instruction par ligne.** Exception : contrôle de flux sur une ligne
  (`if x { foo() } else { bar() }`) jusqu'à 80 caractères.
- **Les annotations de type accompagnent le liant** : `let x: Int = 42;`, pas
  `let x = 42 : Int;`.

### Accolades {#braces}

Accolade ouvrante sur la même ligne que la déclaration :

```verum
fn foo(x: Int) -> Int {
    x + 1
}
```

Jamais :

```verum
fn foo(x: Int) -> Int
{
    x + 1
}
```

### Initialisateurs de champs {#field-initialisers}

```verum
let u = User {
    id: UserId(42),
    name: "Alice",
    email: "alice@example.com",
};
```

`..other` pour la mise à jour d'enregistrement va en dernier, sans virgule finale :

```verum
let v2 = User { name: "Bob", ..user };
```

## Importations {#imports}

### Ordre {#ordering}

1. Bibliothèque standard (`mount core.*`).
2. Cogs externes.
3. Cog courant (`mount self.*`, `mount super.*`, `mount cog.*`, ou relatif à un enfant `mount .submod.*`).

Une ligne vide entre chaque groupe. À l'intérieur d'un groupe, ordre alphabétique.

```verum
mount core.collections.{List, Map};
mount core.io.*;
mount core.time.Duration;

// Cogs externes illustratifs
mount http.{Request, Response};
mount serde.Deserialize;

mount self.config.Config;
mount self.util.*;
```

### Importations globales (glob) {#glob-imports}

Autorisées pour les modules de type prélude (`mount core.*`). À éviter ailleurs ;
soyez explicite sur ce que vous importez.

## Visibilité {#visibility}

- Privée par défaut. Utilisez `public` (`pub` est un synonyme accepté) pour
  l'API exportée.
- Utilisez `public(cog)` (ou `pub(cog)`) pour exprimer un accès limité au cog.
  `internal` est un modificateur distinct et reste limité au module de
  définition dans le vérificateur d'accès.
- Consultez les [limitations de visibilité d'importation](/fr/docs/language/modules#visibility)
  avant de compter sur un accès restreint : les importations depuis les sources peuvent refuser ces éléments,
  et certains chemins de chargement de projet ne préservent pas leurs restrictions.
- Les éléments publics documentés reçoivent des commentaires de documentation `///`.

## Documentation {#documentation}

- Les commentaires de documentation `///` s'attachent à l'élément suivant.
- Les commentaires de documentation internes `//!` s'attachent au module englobant.
- Privilégiez les commentaires riches en exemples ; la bibliothèque standard y recourt abondamment.

```verum
/// Double la valeur, avec saturation à `Int.MAX`.
///
/// # Exemples
///
/// ```verum
/// assert_eq(double_sat(5), 10);
/// assert_eq(double_sat(Int.MAX), Int.MAX);
/// ```
fn double_sat(x: Int) -> Int { x.saturating_add(x) }
```

## Erreurs {#errors}

- Préférez un type somme d'erreurs typé aux erreurs sous forme de texte pour les fonctions non triviales :

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Réservez `core.base.Error` (le type générique basé sur du texte) aux scripts
  rapides et à l'enveloppe la plus interne.
- Implémentez `Display` (et `Debug` lorsque c'est utile) explicitement pour vos types
  d'erreur afin que les chaînes d'erreurs s'affichent clairement, et utilisez `@derive(Clone, Eq)`
  pour l'égalité structurelle et le clonage (évitez `@derive(Debug, Display, Error)` sur
  le chemin source ordinaire, ce qui émet `W0507`).

## Conventions de raffinement {#refinement-conventions}

- Gardez les raffinements courts et décidables. Les plus longs ont leur place dans des fonctions
  auxiliaires pures munies d'un prédicat nommé.

  ```verum
  // Bon
  type Positive is Int { self > 0 };

  // Refactoriser
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(&self) };
  ```

- Ne raffinez pas par simple décoration. Si ni l'appelant ni l'appelé n'en tirent parti, retirez
  le raffinement.

## Références {#references}

- Utilisez `&T` par défaut. Laissez l'analyse d'échappement promouvoir.
- Utilisez `&checked T` lorsque vous voulez une garantie à la compilation que la
  vérification a été élidée (chemins chauds critiques).
- N'utilisez `&unsafe T` qu'avec un commentaire `// SAFETY: ...` expliquant
  l'obligation.

## Clauses de contexte {#context-clauses}

- Listez les dépendances injectées dans l'ordre logique : les ressources de
  données d'abord, les contextes de journalisation ou de notification ensuite,
  l'instrumentation/métriques en dernier. (Les contextes déclarent l'injection
  de dépendances à l'exécution via `using [...]` ; les propriétés
  computationnelles inférées par le compilateur telles que `Pure`, `IO`,
  `Async` ou `Mutates` sont suivies séparément et n'apparaissent jamais dans
  `using`.)

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Déclarez exactement ce que vous utilisez — n'ajoutez pas de contexte « au cas où ».
  L'analyseur statique signale les contextes inutilisés.

## Asynchrone {#async}

- Nommez les futures asynchrones d'après la tâche, pas l'état : `fetch_user`, et non
  `user_future`.
- Préférez des chaînes `.await` courtes à un `match` profondément imbriqué sur `Poll`.
- Préférez `nursery { }` à un `spawn` isolé pour les tâches concurrentes
  qui doivent se terminer avant le retour de l'appelant.

## Tests {#tests}

- Conservez les tests sous `tests/`, séparés de `src/` — `verum test`
  découvre les fichiers `.vr` récursivement sous `tests/`.
- Utilisez `@test` pour les cas unitaires et d'intégration, `@test_case(...)` pour
  les cas paramétrés et `@property` pour les tests basés sur les propriétés.
- Nommez les tests `fn test_<quoi>_<circonstance>()` ou `fn <quoi>_should_<résultat>()`.

```verum
@test
fn test_divide_rejects_zero_denominator() {
    assert(divide(10, 0).is_err());
}
```

## Messages de commit (convention à l'échelle du cog) {#commit-messages-cog-wide-convention}

```
feat(area): ...       - nouvelle fonctionnalité
fix(area): ...        - correction de bogue
perf(area): ...       - amélioration de performance
refactor(area): ...   - aucun changement fonctionnel
docs(area): ...       - documentation uniquement
test(area): ...       - tests uniquement
build(area): ...      - système de compilation
```

## Configuration du formateur {#formatter-configuration}

Configurez `verum fmt` dans `verum.toml` (ou `.verum.toml`) :

```toml
[fmt]
max_width = 100
indent_size = 4
use_spaces = true
trailing_comma = true
sort_imports = true

[fmt.policy]
on_parse_error = "error"     # fallback | skip | error
```

Utilisez `verum fmt --check` en CI et `verum fmt --stdin` pour les intégrations
de formatage à l'enregistrement dans les éditeurs. Les marqueurs en commentaire en ligne
tels que `fmt: off` ne sont pas reconnus par `verum fmt` ; surchargez la gestion des
erreurs d'analyse syntaxique par exécution avec `--on-parse-error fallback|skip|error`.

## Voir aussi {#see-also}

- **[Bonnes pratiques](/fr/docs/guides/best-practices)** — schémas de plus grande
  envergure.
- **[FAQ](/fr/docs/guides/faq)** — réponses rapides aux questions fréquentes.
