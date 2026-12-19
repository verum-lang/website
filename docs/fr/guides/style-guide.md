---
sidebar_position: 2
title: Guide de style
description: Nommage, formatage, importations, idiomes — les conventions suivies par la bibliothèque standard.
locale: "fr"
canonicalId: "guides/style-guide"
canonicalSha256: "5e9602da16567d21"
slug: "/fr/docs/guides/style-guide"
---

# Guide de style {#style-guide}

Conventions utilisées par `core/` et le compilateur lui-même. Appliquées par
`verum fmt` ; imposées (avec surcharges possibles) par `verum lint`.

## Nommage {#naming}

### Types {#types}

`UpperCamelCase`. Constructeurs de types (variantes) dans la même casse.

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
fn fold<T, B, F>(iter: I, init: B, f: F) -> B
    where I: Iterator<Item = T>, F: fn(B, T) -> B
```

### Durées de vie {#lifetimes}

Une seule lettre, en minuscule. Apparaissent rarement en Verum ; le cas échéant, utilisez
`'a`, `'b`, ou des noms descriptifs pour les portées longues (`'arena`,
`'world`).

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
    name: "Alice".to_string(),
    email: "alice@example.com".to_string(),
};
```

`..other` pour la mise à jour d'enregistrement va en dernier, sans virgule finale :

```verum
let v2 = User { name: "Bob".to_string(), ..user };
```

## Importations {#imports}

### Ordre {#ordering}

1. Bibliothèque standard (`mount core.*`).
2. Cogs externes.
3. Cog courant (`mount .self.*`, `mount .super.*`, `mount .crate.*`).

Une ligne vide entre chaque groupe. À l'intérieur d'un groupe, ordre alphabétique.

```verum
mount core.io.*;
mount core.collections.{List, Map};
mount core.time.Duration;

mount http.{Request, Response};
mount serde.Deserialize;

mount .self.config.Config;
mount .self.util.*;
```

### Importations globales (glob) {#glob-imports}

Autorisées pour les modules de type prélude (`mount core.*`). À éviter ailleurs ;
soyez explicite sur ce que vous importez.

## Visibilité {#visibility}

- Privée par défaut. Utilisez `pub` pour l'API exportée.
- Utilisez la graphie `pub(cog)` pour exprimer un accès limité au cog. `internal` est un
  modificateur distinct et reste limité au module de définition dans le vérificateur
  d'accès actuel.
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

- Préférez une énumération d'erreurs typée aux erreurs sous forme de chaînes pour les fonctions non triviales :

  ```verum
  type ParseError is
      | UnexpectedEof
      | InvalidToken(Text, Int)
      | UnclosedDelimiter(Char);
  ```

- Réservez `core.base.Error` (le type générique basé sur chaîne) aux scripts
  rapides et à l'enveloppe la plus interne.
- En code asynchrone, attachez une source via `@derive(Error)` afin que les chaînes
  d'erreurs s'affichent correctement.

## Conventions de raffinement {#refinement-conventions}

- Gardez les raffinements courts et décidables. Les plus longs ont leur place dans des fonctions
  auxiliaires de réflexion munies d'un prédicat nommé.

  ```verum
  // Bon
  type Positive is Int { self > 0 };

  // Refactoriser
  public pure fn is_valid_checksum(xs: &List<Byte>) -> Bool { ... }
  type Validated is List<Byte> { is_valid_checksum(self) };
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

- Listez dans l'ordre logique : les ressources d'abord, les effets de bord ensuite,
  la mesure en dernier.

  ```verum
  fn handle(req: Request) using [Database, Logger, Metrics] { ... }
  ```

- Déclarez exactement ce que vous utilisez — n'ajoutez pas de contexte « au cas où ».
  L'analyseur statique signalera ceux qui sont inutilisés.

## Asynchrone {#async}

- Nommez les futures asynchrones d'après la tâche, pas l'état : `fetch_user`, et non
  `user_future`.
- Préférez des chaînes `.await` courtes à un `match` profondément imbriqué sur `Poll`.
- Préférez `nursery { }` à un `spawn` isolé pour les tâches concurrentes
  qui doivent se terminer avant le retour de l'appelant.

## Tests {#tests}

- Tests à proximité du code : annotations `@test` dans le même fichier pour les tests
  unitaires.
- Répertoire `tests/` pour les tests d'intégration.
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

## Directives de formatage {#formatting-directives}

Outrepassez `verum fmt` avec parcimonie à l'aide de marqueurs en commentaire :

```verum
// fmt: off
let M = [
    [1.0, 0.0, 0.0],
    [0.0, 1.0, 0.0],
    [0.0, 0.0, 1.0],
];
// fmt: on
```

## Voir aussi {#see-also}

- **[Bonnes pratiques](/fr/docs/guides/best-practices)** — schémas de plus grande
  envergure.
- **[FAQ](/fr/docs/guides/faq)** — réponses rapides aux questions fréquentes.
