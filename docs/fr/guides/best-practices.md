---
sidebar_position: 3
title: Bonnes pratiques
description: Les schémas de conception vers lesquels convergent la bibliothèque standard et le code Verum en production.
locale: "fr"
canonicalId: "guides/best-practices"
canonicalSha256: "d214b10ea179bef4"
slug: "/fr/docs/guides/best-practices"
---

# Bonnes pratiques {#best-practices}

Idiomes et principes d'organisation vers lesquels convergent les utilisateurs expérimentés.
Courts, assumés et justifiés.

## Modélisez votre domaine, puis vos données {#model-your-domain-then-your-data}

Verum met à votre disposition des types de raffinement, des types somme, des enregistrements et des newtypes.
Utilisez-les dans cet ordre pour structurer un nouveau domaine.

1. **Les types de raffinement** capturent les invariants : `Port is Int { 1..=65535 }`,
   `NonEmpty<T> is List<T> { self.len() > 0 }`.
2. **Les types somme** capturent les alternatives qui doivent être traitées de manière exhaustive :
   `type Outcome is Success(Data) | Failure(Reason)`.
3. **Les enregistrements** regroupent des champs nommés : `type User is { id, name, email }`.
4. **Les newtypes** distinguent des primitives structurellement identiques :
   `type UserId is (Int) { self > 0 }`.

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

Chaque fonction bénéficie gratuitement de la vérification statique. Utilisez
`@verify(formal)` sur les fonctions dont les contrats raisonnent véritablement
sur les valeurs. Réservez `@verify(thorough)` au code critique pour la sûreté : cryptographie,
invariants de protocole, noyaux.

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
- **Demandez explicitement `&checked T`** lorsque même 1,2–1,7 ns compte et que
  vous voulez que le compilateur prouve qu'il peut s'en passer.
- **Ne recourez à `&unsafe T`** que pour la FFI ou les primitives ; accompagnez-le
  d'un commentaire `// SAFETY: ...`.

## Retournez `Result<T, E>`, propagez avec `?` {#return-result-propagate-with}

Ne déclenchez pas de panique sur des erreurs récupérables. Une bibliothèque qui panique sur une entrée
invalide est plus difficile à composer qu'une bibliothèque qui retourne `Result`.

## Utilisez des énumérations d'erreurs typées aux frontières de bibliothèque {#use-typed-error-enums-for-library-boundaries}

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

## Écrivez `@test` à proximité du code testé {#write-test-near-the-code-under-test}

Les tests unitaires annotés `@test` vivent dans le même fichier que le code testé (ou
dans un fichier `_test.vr` colocalisé). Les tests d'intégration vont dans `tests/`. N'accumulez pas
de code réservé aux tests dans la source principale sans directive conditionnelle `@cfg(test)`.

```verum
public fn parse_date(s: &Text) -> Result<Date, ParseError> { ... }

@cfg(test)
module tests {
    @test fn parses_iso_8601() { ... }
    @test fn rejects_invalid() { ... }
}
```

## Tests par propriétés pour tout ce qui est algébrique {#property-tests-for-anything-algebraic}

```verum
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

@property
fn reverse_reverse_is_identity(xs: List<Int>) {
    assert_eq(xs.reversed().reversed(), xs);
}
```

La suite VCS de Verum intègre un framework de tests par propriétés. Utilisez-le pour
les invariants de structures de données, les allers-retours de parseurs et tout ce
dont la spécification est une identité mathématique.

## Les benchmarks ont leur place à côté du code qu'ils mesurent {#benchmarks-belong-next-to-the-code-they-measure}

```verum
@bench
fn bench_fibonacci_iter(b: &mut Bencher) {
    b.iter(|| fibonacci_iterative(30));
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
