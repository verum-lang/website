---
sidebar_position: 3
title: Bonnes pratiques
description: Les schémas de conception vers lesquels convergent la bibliothèque standard et le code Verum en production.
locale: "fr"
canonicalId: "guides/best-practices"
canonicalSha256: "f44188e3f432defa"
slug: "/fr/docs/guides/best-practices"
---

# Bonnes pratiques {#best-practices}

Idiomes et principes d'organisation vers lesquels convergent les utilisateurs expérimentés.
Courts, assumés et justifiés.

## Démarrage rapide {#quick-start}

Modélisez les invariants aux frontières à l'aide d'un petit type de raffinement
(`PositiveLimit`), renvoyez un type somme d'erreur métier typé (`ParseFailure`)
et gérez les erreurs explicitement sans déclencher de panique :

```verum
type PositiveLimit is Int { self > 0 };

type ParseFailure is EmptyInput | TooLarge(Int);

fn parse_limit(raw: &Text, max_allowed: PositiveLimit) -> Result<Int, ParseFailure> {
    if raw.is_empty() {
        return Result.Err(ParseFailure.EmptyInput);
    }
    let n = raw.parse_int().unwrap_or(0);
    if n <= 0 {
        Result.Err(ParseFailure.EmptyInput)
    } else if n > max_allowed {
        Result.Err(ParseFailure.TooLarge(n))
    } else {
        Result.Ok(n)
    }
}

fn main() {
    let cap: PositiveLimit = 100;
    let limit = match parse_limit(&"64", cap) {
        Result.Ok(v) => v,
        Result.Err(_) => 1,
    };
    assert_eq(limit, 64);
    assert(parse_limit(&"250", cap) is Result.Err(ParseFailure.TooLarge(_)));
    print(f"best-practices ok: limit={limit}");
}
```

## Du problème à l'idiome Verum {#problem-to-idiom}

| Problème | Construction Verum idiomatique | Pour en savoir plus |
|---|---|---|
| Imposer les invariants métier aux frontières | Types de raffinement (`Int { self > 0 }`) + newtypes | [Recettes → Raffinements](/fr/docs/cookbook/refinements) |
| Propager proprement les erreurs typées | `Result<T, E>` + `?` + `throws(...)` | [Langage → Gestion des erreurs](/fr/docs/language/error-handling) |
| Injecter DB / Logger / Clock simulables | `context` + `using [...]` + `provide` | [Langage → Système de contextes](/fr/docs/language/context-system) |
| Exécuter des tâches concurrentes avec nettoyage garanti | `nursery { spawn ... }` + `join_all` | [Stdlib → `core.async`](/fr/docs/stdlib/async) |
| Garder un état partagé sûr sans durées de vie | `&T` (CBGR), `&checked T`, `Mutex<T>`, `Shared<T>` | [Recettes → Références](/fr/docs/cookbook/references) |
| Tester systématiquement lois et cas limites | `@test`, `@test_case`, `@property` sous `tests/` | [Outillage → Tests](/fr/docs/tooling/testing) |
| Prouver exhaustivement les invariants critiques | `requires` / `ensures` / `invariant` + `verum verify` | [Vérification → Contrats](/fr/docs/verification/contracts) |

## Modélisez votre domaine, puis vos données {#model-your-domain-then-your-data}

Verum met à votre disposition des types de raffinement, des types somme, des enregistrements et des newtypes.
Utilisez-les dans cet ordre pour structurer un nouveau domaine.

1. **Les types de raffinement** capturent les invariants :
   `type Port is Int { 1 <= self && self <= 65535 };`,
   `type NonEmpty<T> is List<T> { self.len() > 0 };`.
2. **Les types somme** capturent les alternatives qui doivent être traitées de manière exhaustive :
   `type Outcome is Success(Data) | Failure(Reason);`.
3. **Les enregistrements** regroupent des champs nommés :
   `type User is { id: UserId, name: Text, email: Text };`.
4. **Les newtypes** distinguent des primitives structurellement identiques :
   `type UserId is (Int) { self > 0 };`.

Ne vous contentez pas d'un simple `Int` / `Text` lorsqu'un newtype convient.

## Rendez les états invalides irreprésentables {#make-invalid-states-unrepresentable}

Le compilateur ne peut prévenir que les erreurs que vous avez exprimées par les types. Remplacez
les vérifications défensives à l'exécution par un encodage au niveau des types :

```verum
// Faible — chaque appelant doit penser à vérifier
fn process(user: User, is_authenticated: Bool) { ... }

// Fort — le type garantit que la vérification a eu lieu
fn process(user: AuthenticatedUser) { ... }
```

## Gardez les raffinements concis {#keep-refinements-small}

Un prédicat décidable court ne coûte que quelques millisecondes au solveur SMT ; un
prédicat complexe comportant des quantificateurs, des manipulations de chaînes et des références
croisées entre paramètres peut coûter plusieurs secondes. Si un raffinement prend de l'ampleur, extrayez
un prédicat auxiliaire pur et nommé : il réutilise les fragments de preuve et accélère le solveur.

## Commencez par `@verify(static)`, montez en gamme là où c'est rentable {#start-with-verify-static-upgrade-where-it-pays}

Les profils `application` et `systems` utilisent `@verify(runtime)` par défaut
(et `[verify].default_strategy` vaut `"formal"` par défaut lorsque vous invoquez
`verum verify`), activez donc `@verify(static)` là où vous souhaitez des
vérifications rapides de flux de données/CBGR à la compilation sans SMT. Utilisez
`@verify(formal)` sur les fonctions dont les contrats raisonnent véritablement
sur les valeurs, et réservez `@verify(thorough)` au code critique pour la sûreté :
cryptographie, invariants de protocole et noyaux.

## Privilégiez la concurrence structurée {#prefer-structured-concurrency}

Tout `spawn` devant se terminer avant le retour de l'appelant appartient
à un `nursery`. Les tâches de type « fire-and-forget » (publication de métriques,
boucles longue durée) relèvent d'un `Supervisor`. Le `spawn` nu est réservé aux
tâches très éphémères du type « lance ceci maintenant sans attendre ».

## Faites des contextes une partie de la signature de type {#make-contexts-part-of-the-type-signature}

Si votre fonction utilise `Database`, déclarez-le : `using [Database]`. Ne le
dissimulez pas derrière une « configuration globale ». Le compilateur propage la
déclaration à travers `spawn` et `.await` ; les tests peuvent `provide` un simulacre
sans aucun framework de mocking.

Regroupez les ensembles courants avec `using Name = [...]` :

```verum
using WebRequest = [Database, Logger, Cache, Clock, Metrics];

fn handle(req: Request) -> Response using [WebRequest] { ... }
```

## Préférez `&T` à `&checked T`, puis à `&unsafe T` {#prefer-t-to-checked-t-to-unsafe-t}

- **Utilisez `&T` par défaut.** L'analyse d'échappement promeut la plupart d'entre elles.
- **Demandez explicitement `&checked T`** lorsque même une vérification CBGR
  `< 15 ns` compte et que vous voulez que le compilateur prouve qu'il peut
  s'en passer.
- **Ne recourez à `&unsafe T`** que pour la FFI ou les primitives ; accompagnez-le
  d'un commentaire `// SAFETY: ...`.

## Retournez `Result<T, E>`, propagez avec `?` {#return-result-propagate-with}

Ne déclenchez pas de panique sur des erreurs récupérables. Une bibliothèque qui panique sur une entrée
invalide est plus difficile à composer qu'une bibliothèque qui retourne `Result`.

## Utilisez des types somme d'erreurs typés aux frontières de bibliothèque {#use-typed-error-enums-for-library-boundaries}

```verum
type ApiError is
    | NotFound
    | Unauthorized
    | RateLimited { retry_after: Duration }
    | Upstream(Error);
```

Les appelants peuvent effectuer un `match` précis ; les évolutions internes ne cassent pas
la gestion aux sites d'appel.

## Privilégiez `Maybe` aux valeurs sentinelles {#embrace-maybe-over-sentinel-values}

`Maybe.None` est plus clair que `-1`, `""` ou `List.new()` comme
valeurs de remplacement. Le compilateur impose le traitement ; les sentinelles vieillissent mal.

## Gardez les fonctions courtes ; extrayez sans hésiter {#keep-functions-short-extract-ruthlessly}

Les signatures de type explicites de Verum rendent les fonctions longues pénibles à maintenir. C'est
volontaire : cela vous incite à écrire de petites unités composables. Visez des
fonctions aux contrats évidents et laissez le système de types les documenter.

## Préférez les itérateurs aux boucles indexées {#prefer-iterators-to-index-based-loops}

```verum
// À éviter
let mut i = 0;
while i < xs.len() {
    process(&xs[i]);
    i += 1;
}

// À faire
for x in xs.iter() {
    process(x);
}
```

Les itérateurs se composent, garantissent la sûreté des bornes et permettent des variantes
parallèles ou paresseuses sans remaniement.

## Gardez les suites `@test` organisées sous `tests/` {#write-test-near-the-code-under-test}

`verum test` découvre les fonctions `@test`, `@test_case` et `@property` de
premier niveau dans les fichiers `.vr` de manière récursive sous `tests/` (les
modules `@cfg(test)` en ligne dans `src/` ne sont pas découverts par
`verum test`). Reflétez la structure de modules de `src/` dans `tests/` — par
exemple `src/date.vr` associé à `tests/date_test.vr` — afin que les tests
unitaires restent faciles à localiser sans mélanger les utilitaires réservés
aux tests avec les sources de production.

```verum
// tests/date_test.vr
mount my_cog.date.{parse_date};

@test
fn parses_iso_8601() { ... }

@test
fn rejects_invalid() { ... }
```

## Tests par propriétés pour tout ce qui est algébrique {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    let mut ys = xs.clone();
    ys.reverse();
    ys.reverse();
    assert_eq(ys, xs);
}
```

Le lanceur de tests de Verum intègre les tests par propriétés. Utilisez-le pour
les invariants de structures de données, les allers-retours de parseurs et tout ce
dont la spécification est une identité mathématique.

## Gardez les harnais `@bench` ciblés {#keep-bench-harnesses-focused}

`verum bench` découvre les fonctions `@bench` sans argument sous `benches/`,
`tests/` et `src/` (les placer dans `benches/` sépare la mise en place des
benchmarks du code de bibliothèque) :

```verum
// benches/fib_bench.vr
mount my_cog.fib.{fibonacci_iterative};

const ITERS: Int = 1_000;

@bench
fn bench_fibonacci_iter() {
    let mut i = 0;
    while i < ITERS {
        let _ = fibonacci_iterative(30);
        i += 1;
    }
}
```

Lancez-les avec `verum bench`. Veillez à ce que vos benchmarks restent pertinents : ne comparez pas
du code dominé par les constructeurs, sauf si c'est précisément ce que vous mesurez.

## La documentation est un livrable de premier rang {#documentation-is-a-first-class-deliverable}

Ajoutez `///` sur chaque élément `public`. Incluez un court exemple lorsque la signature
ne se suffit pas à elle-même. Le générateur de documentation (`verum doc`) les extrait dans
un site navigable.

## Organiser un cog {#organising-a-cog}

```
my-cog/
├── verum.toml
├── README.md
├── src/
│   ├── lib.vr             # réexportations de l'API publique
│   ├── types.vr           # types fondamentaux
│   ├── parser.vr          # un concept par fichier
│   ├── serde.vr
│   └── internal/          # utilitaires non publics
│       ├── mod.vr
│       └── util.vr
├── tests/
│   └── integration.vr
├── benches/
│   └── perf.vr
└── examples/
    └── quickstart.vr
```

## Surface de nommage — dans l'ordre {#naming-surface-in-order}

1. **Noms** — `User`, `Request`, `Connection`.
2. **Adjectifs** — `Sorted<T>`, `Validated`, `NonEmpty<T>`.
3. **Verbes** — `process`, `validate`, `connect`.
4. **Adverbes** (rares) — `eagerly_collect`, `lazily_map`. Uniquement lorsqu'il existe
   une variante économique et une variante coûteuse qui méritent toutes deux d'être conservées.

## Ne sur-paramétrez pas {#don-t-over-parameterise}

Une fonction qui prend `Collection<Display + Hash + Ord>` en fait probablement
trop. Privilégiez les types concrets tant que le polymorphisme ne se justifie pas
pleinement. N'ajoutez des génériques que lorsque vous avez deux appelants concrets.

## Optimisez après avoir profilé {#optimise-after-profiling}

`verum profile` et `verum bench` sont vos sources de vérité. N'optimisez pas
à la main avant de mesurer : l'analyse d'échappement CBGR est étonnamment
efficace, et LLVM encore plus. Leur combinaison surpasse souvent du code « rapide »
écrit à la main.

## Voir aussi {#see-also}

- **[Guide de style](/fr/docs/guides/style-guide)** — les règles de plus bas
  niveau.
- **[Modèles de raffinement](/fr/docs/cookbook/refinements)**.
- **[Nursery](/fr/docs/cookbook/nursery)**.
