---
sidebar_position: 7
title: Bonnes pratiques de test
description: "Documentation Verum : Bonnes pratiques de test."
locale: "fr"
canonicalId: "guides/testing-best-practices"
canonicalSha256: "adf314482f8984ee"
slug: "/fr/docs/guides/testing-best-practices"
---

# Bonnes pratiques de test {#testing-best-practices}

Un guide complet pour écrire des suites de tests maintenables, rapides et *fiables*
en Verum. Chaque recommandation ici correspond au lanceur de tests — tous les
attributs, assertions et options CLI présentés dans les exemples sont pris en
charge par `verum test` et `verum bench`.

:::tip{title="Ancré dans le lanceur de tests verum"}
Tous les appels d'assertion, attributs et options CLI présentés ci-dessous
correspondent à l'implémentation du lanceur dans `test.rs`, `property.rs` et
`bench.rs` ainsi que `core/base/panic.vr`. Les simulacres par contexte utilisent
des liaisons `provide` standard avec des implémentations factices définies par
l'utilisateur.
:::

Pour l'interface utilisateur (commandes, formats de sortie, base de régressions),
voir **[Outillage → Tests](/fr/docs/tooling/testing)** et **[Outillage →
Tests par propriétés](/fr/docs/tooling/property-testing)**. Cette page traite de
*comment bien les utiliser*.

## Démarrage rapide {#quick-start}

Gardez des vérifications unitaires déterministes et pilotées par table grâce
aux fonctions intégrées `assert_eq` et `assert_ne` de Verum :

```verum
fn normalize_tag(raw: &Text) -> Text {
    raw.trim().to_lowercase()
}

fn main() {
    // Table-driven cases verify boundary inputs deterministically
    let cases = List.from([
        ("  Alpha ", "alpha"),
        ("BETA", "beta"),
        ("v1.0", "v1.0"),
    ]);
    for pair in &cases {
        assert_eq(normalize_tag(&pair.0), pair.1);
    }
    assert_ne(normalize_tag(&"alpha"), "beta");
    print(f"testing-bp ok: cases={cases.len()}");
}
```

## En bref {#tl-dr}

1. Privilégiez `@property` par rapport à `@test` dès que la fonction prend des
   entrées typées — les générateurs pilotés par raffinement offrent une couverture gratuite.
2. Une assertion par chemin de test ; laissez le rapport par test du harnais
   vous indiquer quel chemin a échoué.
3. Marquez les tests lents avec `@ignore("…")` plutôt que de les
   commenter — `--include-ignored` permet de continuer à les exécuter.
4. Utilisez `@test_case` pour les tests pilotés par table ; résistez à une boucle `for`
   à l'intérieur d'un seul test — un suffixe `[N]` donne des adresses d'échec précises.
5. Encadrez les comparaisons de flottants avec `assert_approx_eq`. Toujours.
6. Versionnez `target/test/pbt-regressions.json` — cela pérennise les échecs
   intermittents et la CI vous en protège définitivement.
7. Le niveau par défaut est AOT pour une bonne raison ; `--interp` pour une itération
   rapide dans la boucle interne, `--aot` pour la compilation qu'exécutera l'utilisateur.
8. Préférez `--format junit` en CI ; pretty/terse pour les humains. JSON est fait pour
   construire un tableau de bord sur mesure.

## Nommage, organisation, portée {#naming-layout-scope}

### Où vivent les fichiers {#where-files-live}

```
my_cog/
├── src/
│   └── lib.vr           # code de production
├── tests/
│   ├── arith.vr         # un fichier .vr par domaine cohérent
│   ├── parser.vr
│   └── fixtures/        # fichiers de référence, instantanés, jeux de données JSON
└── verum.toml
```

`verum test` parcourt `tests/*.vr` récursivement. Chaque fichier est analysé et
compilé indépendamment. Le nom de base du fichier devient l'étiquette du module
dans la sortie des tests : `tests/arith.vr` → `arith::test_name`.

### Nommer les tests {#naming-tests}

Choisissez des noms qui se lisent comme des affirmations *sur le système*, pas comme des ordres
*donnés au lanceur de tests* :

```verum
// bon — se lit comme une affirmation
@test fn empty_list_has_length_zero() { … }
@test fn cache_invalidates_on_write() { … }

// à éviter — répète l'évidence
@test fn test_list() { … }
@test fn check_thing() { … }
```

Regroupez les affirmations liées dans un même fichier. Un nom de test isolé noyé dans un océan
de tests sans rapport est difficile à retrouver par la suite.

### Une préoccupation par fichier {#one-concern-per-file}

Si `tests/parser.vr` dépasse environ 20 tests couvrant des préoccupations disjointes
(par ex. analyseur lexical + analyseur syntaxique + diff d'AST), scindez-le. Le lanceur compile
à la granularité du fichier ; des fichiers plus petits itèrent plus vite lors des modifications.

## Assertions — choisir la bonne {#assertions-pick-the-right-one}

| Situation | Assertion |
|-----------|-----------|
| Prédicat booléen | `assert(cond, "msg")` |
| Égalité sur les types `Eq` | `assert_eq(left, right)` |
| Inégalité | `assert_ne(a, b)` |
| Comparaison de flottants | `assert_approx_eq(a, b, tol)` |
| Vérification d'intervalle | `assert_between(v, lo, hi)` |
| Liste en ordre croissant | `assert_is_sorted(&xs)` |
| Appartenance | `assert_contains(&xs, &needle)` |
| Attente d'une panique | `catch_unwind(\|\| risky())` (depuis `core.base.panic`) |
| Succès d'Optional/Result | `assert_some(opt)`, `assert_ok(res)` |
| Échec d'Optional/Result | `assert_none`, `assert_err` |

Un troisième littéral chaîne sur `assert_eq` ou `assert_ne` donne à l'échec un message propre au test.

### Comparaison de flottants — le bogue à ne jamais écrire {#float-comparison-the-one-bug-to-never-write}

```verum
// Faux. 0.1 + 0.2 != 0.3 en IEEE 754. Ce test échoue sur de vrais CPU.
@test fn add() { assert_eq(0.1 + 0.2, 0.3); }

// Juste.
@test fn add() { assert_approx_eq(0.1 + 0.2, 0.3, 1e-12); }
```

La tolérance par défaut est `1e-9` ; resserrez ou élargissez selon chaque test en fonction de
l'erreur attendue de l'opération.

### Messages personnalisés — dites ce qui ne va pas, pas ce qui a échoué {#custom-messages-say-what-s-wrong-not-what-failed}

```verum
// bruit — la macro d'assertion m'indique déjà que X != Y
assert_eq(a, b, "values not equal");

// signal — je sais maintenant pourquoi cela a pu arriver
assert_eq(a, b, f"after compaction we expected idempotent merge: {a} vs {b}");
```

## `@test` vs `@property` — arbre de décision {#test-vs-property-a-decision-tree}

```
La fonction prend-elle des paramètres typés correspondant à des générateurs PBT
(Bool, Int, Int raffiné, Float, Text, Maybe, Result, List, Ordering, tuples) ?
├── Oui
│   ├── La propriété est-elle « pour TOUTES les entrées du domaine X, P tient » ? →  @property
│   ├── Seulement quelques cas précis ?                                          →  @test_case (paramétrer)
│   └── Un seul cas choisi à la main ?                                           →  @test
└── Non (mutation d'état, lié aux E/S, asynchrone, type personnalisé non pris en charge par PBT)
    └── @test
```

**Exemples :**

```verum
// affirmation sur tous les entiers — @property
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}

// cas limites choisis à la main — @test_case accepte des littéraux scalaires (Int, Float, Bool, Text)
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(9223372036854775807, 1, -9223372036854775808)   // Int.MAX + 1 reboucle sur Int.MIN
fn wrapping_add_cases(a: Int, b: Int, expected: Int) {
    assert_eq(a.wrapping_add(b), expected);
}

// mutation d'état, sans paramètres — simple @test
@test
fn cache_grows_with_writes() {
    let mut c: LruCache<Text, Int> = LruCache.new(16);
    c.insert("a", 1);
    c.insert("b", 2);
    assert_eq(c.len(), 2);
}
```

## Tests par propriétés — concevoir pour la réduction (shrinking) {#property-tests-designing-for-shrinking}

Le harnais réduit chaque contre-exemple à un minimum. Pour obtenir des réductions
utiles, écrivez vos propriétés de sorte que **des entrées défaillantes plus petites restent
valides** :

```verum
// Bon — chaque Int est une entrée valide, se réduit librement.
@property fn double_is_even(x: Int) { assert((x * 2) % 2 == 0); }

// Mauvais — la propriété ne se déclenche que pour les listes non vides ; le réducteur ne peut pas
// réduire xs à [] à cause du return anticipé, donc les échecs tombent sur
// la longueur tirée par le RNG, pas sur la plus petite défaillante.
@property fn first_unique(xs: List<Int>) {
    if xs.is_empty() { return; }
    let head = xs[0];
    assert_eq(xs.iter().filter(|x| *x == head).count(), 1);
}

// Bon — construisez une liste non vide à partir d'un élément de tête et d'une queue séparés
// afin que chaque entrée générée soit valide et que `tail` se réduise librement vers [].
@property fn first_unique(head: Int, tail: List<Int>) {
    let mut xs = [head];
    for x in tail.iter() { xs.push(*x); }
    assert_eq(xs[0], head);
}
```

En cas de doute, lancez `verum test --filter your_prop` deux fois et examinez
les graines dans la base de régressions. Si des échecs répétés se réduisent vers la
même valeur minimale, votre propriété est bien formée.

### Choisir `runs` et `seed` {#picking-runs-and-seed}

```verum
// Par défaut — exécute `[test].proptest_cases` (256 par défaut).
@property fn fast(x: Int) { … }
```

Configurez le nombre de cas et la graine de rejeu déterministe dans `verum.toml`
(`[test].proptest_cases` et `[test].property_seed = "0x..."`) ou via
des surcharges CLI (`-Z test.proptest_cases=10000`, `-Z test.property_seed=0xDEADBEEFCAFEBABE`).
(Les arguments nommés par test tels que `@property(runs = ...)` ou
`@property(seed = ...)` ne sont actuellement pas analysés par le gestionnaire
d'arguments d'attributs et sont ignorés à l'exécution.)

## `@test_case` — tests pilotés par table dans les règles {#testcase-table-driven-tests-done-right}

Chaque invocation `@test_case` génère un test `name[N]`. Le lanceur
rapporte chacun indépendamment — les échecs pointent vers la ligne exacte.

```verum
@test
@test_case("",        0)
@test_case("a",       1)
@test_case("ab",      2)
@test_case("abc",     3)
@test_case("ąść",     3)        // unicode — compte les caractères, pas les octets
@test_case("a\u{0301}", 2)      // composé : a + accent combinant
fn char_count(s: Text, expected: Int) {
    assert_eq(s.chars().count(), expected);
}
```

Sortie :

```text
test text::char_count[0] ... ok
test text::char_count[1] ... ok
test text::char_count[2] ... ok
test text::char_count[3] ... ok
test text::char_count[4] ... ok
test text::char_count[5] ... FAILED  ← ligne à caractère composé
```

**Anti-modèle : une boucle `for` dans un seul test :**

```verum
@test
fn char_counts() {
    let cases = [("", 0), ("a", 1), ("ab", 2), ("ąść", 3)];
    for (s, expected) in &cases {
        assert_eq(s.chars().count(), *expected);
    }
}
```

Le premier échec interrompt la boucle ; vous n'apprenez rien sur les lignes
suivantes tant que vous n'avez pas corrigé la première. Avec `@test_case`, chaque ligne s'exécute
indépendamment et vous voyez toute la surface d'échec en une seule passe.

## Ignorer des tests — laisser une trace écrite {#ignoring-tests-leave-a-paper-trail}

```verum
@test
@ignore("requires external platform fixture")
fn deletes_directory_recursively() { … }
```

Exécuter tous les tests y compris ceux ignorés :
```bash
verum test --include-ignored
```

Exécuter *uniquement* ceux ignorés (par ex. lorsque vous triez la pile des tests instables) :
```bash
verum test --ignored
```

L'argument `reason` est une prose facultative ; renseignez-le systématiquement
afin que les tests ignorés restent autodocumentés.

## Filtrage, correspondance exacte et échappatoire `--skip` {#filtering-exact-match-and-the-skip-escape-hatch}

```bash
# correspondance par sous-chaîne — rapide et approximative
verum test --filter parser

# correspondance exacte — lorsque le filtre est trop large
verum test --filter "parser::handles_empty_input" --exact

# filtre négatif — exclure un élément qui correspond trop facilement
# par sous-chaîne. Répétable.
verum test --filter parser --skip slow_parse --skip wip_parser
```

Logique de filtrage :
1. `--filter` conserve tout nom contenant la chaîne (ou correspondant exactement avec `--exact`).
2. `--skip <PAT>` supprime tout nom restant contenant `PAT`.
3. `--ignored` / `--include-ignored` affinent ensuite l'ensemble actif.

## Choix du niveau — quand utiliser lequel {#tier-choice-when-to-use-which}

`verum test --interp` (Niveau 0) :

| À utiliser pour | À éviter pour |
|------------|------------------|
| Itération en boucle interne pendant le développement | Tests d'intégration qui lancent des sous-processus |
| Reproduire un échec `@property` avec diagnostics complets | Instrumentation de couverture (`--coverage` cible les compilations AOT) |
| Tests sollicitant fortement les primitives FFI | Vérification finale avant fusion |

`verum test --aot` (Niveau 1, par défaut) :

| À utiliser pour | À éviter pour |
|------------|------------------|
| Portes CI et validation du SDK autonome | Retour rapide en local (le temps de chauffe LLVM est réel) |
| Validation native équivalente à la release | Reproductions d'un seul test pendant le débogage |
| Assertions de performance en conditions réelles | Modifications interactives en boucle interne |

Lorsque AOT et interpréteur divergent, la divergence *est le bogue*. Ouvrez
un ticket.

## Parallélisme des tests {#test-parallelism}

Dans `verum.toml` :

```toml
[test]
parallel     = true        # par défaut : true (définissez false pour une exécution sérielle)
timeout_secs = 60          # par défaut : 60 ; 0 = aucun délai d'expiration par test
```

Surcharge CLI pour le nombre de threads lorsque `parallel = true` (par défaut,
`--aot` utilise 2 travailleurs pour limiter la mémoire LLVM concurrente tandis
que `--interp` utilise le nombre de CPU de l'hôte) :

```bash
verum test --test-threads 4    # plafonner à 4 travailleurs
verum test --test-threads 1    # sérialiser malgré [test].parallel
```

L'exécution parallèle est activée par défaut (`parallel = true`), donc les
tests ne doivent pas partager d'état global mutable. Si une suite dépend d'un
état externe partagé, définissez `parallel = false` dans `verum.toml` (ou passez
`--test-threads 1`) et documentez pourquoi afin d'écarter immédiatement la
concurrence lors du tri des échecs.

### Tests asynchrones {#async-tests}

Notez que l'enveloppe de harnais générée par `verum test` appelle chaque fonction
`@test` de façon synchrone (`public fn {runner}() -> Int { {name}(); 0 }`) :
pilotez donc la logique asynchrone explicitement via une enveloppe de test synchrone
ou un exécuteur d'exécution local plutôt que d'attendre que `@test` scrute
automatiquement une `async fn` nue, et vérifiez explicitement les valeurs
`Result` (un `@test` retournant `()` ne peut pas propager d'erreurs avec `?`) :

```verum
type ApiClient is protocol {
    fn get_profile(&self, id: Int) -> Result<Profile, Error>;
};

@test
fn fetches_user_profile() {
    let client = FakeApiClient.with_alice();
    let profile = assert_ok(client.get_profile(42));
    assert_eq(profile.name, "Alice");
}
```

Besoin d'une horloge factice ou d'un contexte réservé aux tests ? Voir **[Cookbook → Modèles de
résilience](/fr/docs/cookbook/resilience)** pour les schémas de test avec horloge factice.

## Intégration CI {#ci-integration}

### GitHub Actions {#github-actions}

```yaml
- name: Run tests
  run: verum test --aot --format junit > results.xml
- name: Publish results
  if: always()
  uses: dorny/test-reporter@v1
  with:
    name: Verum tests
    path: results.xml
    reporter: java-junit
```

Pour Code Scanning / SARIF :

```yaml
- run: verum test --aot --format sarif > results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: results.sarif
```

### GitLab {#gitlab}

```yaml
test:
  script:
    - verum test --aot --format junit > results.xml
  artifacts:
    reports:
      junit: results.xml
```

### CI classique / compatible TAP (Jenkins, BuildKite, etc.) {#classic-tap-aware-ci-jenkins-buildkite-etc}

```bash
verum test --aot --format tap | tee results.tap | prove -e cat -
```

### Tableaux de bord personnalisés (NDJSON) {#custom-dashboards-ndjson}

```bash
verum test --aot --format json \
  | jq -c 'select(.event == "test")' \
  > test-events.ndjson

verum bench --aot --format json > bench.json
```

Le schéma JSON est stable et suit `verum-pbt-regressions/v1` pour
la base de régressions ainsi qu'un schéma analogue pour les résultats de benchmarks. Comparez entre
exécutions en CI pour signaler les régressions avant qu'elles n'atterrissent.

## Couverture {#coverage}

```bash
verum test --aot --coverage
```

`--coverage` instrumente les binaires de test AOT avec un tableau de compteurs
d'entrée par fonction et indique combien de fonctions ont été instrumentées.
L'exportation de ces compteurs vers des formats de profil externes (tels que
`.profraw` / `llvm-cov`) n'est pas encore implémentée ; consultez
**[Outillage → Tests (Couverture)](/fr/docs/tooling/testing#coverage)** pour le
périmètre exact.

### Que suivre {#what-to-track}

Lors de l'évaluation de la rigueur des tests, privilégiez la **couverture de branches**
à la simple couverture de lignes : une branche de `match` contenant une seule
instruction peut être couverte par une entrée tout en masquant une branche non
testée. Pour les projets orientés vérification, combinez les tests de branches
avec les contrats de raffinement et les générateurs `@property`.

## Benchmarking — quand, quoi, comment {#benchmarking-when-what-how}

### Quand écrire un `@bench` {#when-to-write-a-bench}

- La fonction est chaude — elle figure sur un graphe de flamme `--profile` ou représente une
  part mesurable d'un benchmark qui vous importe.
- La fonction possède une alternative notoirement mauvaise que vous voulez montrer qu'elle
  surpasse (par ex. « la concaténation de chaînes est 5× plus lente qu'un Builder »).
- Vous protégez un chemin chaud particulier contre les régressions à l'aide d'une
  vérification de référence en CI.

### Quand NE PAS écrire un `@bench` {#when-not-to-write-a-bench}

- La fonction n'est pas un point chaud. L'effort de benchmark = du bruit.
- La variance est suffisamment élevée pour que l'intervalle ±CI95 affiché soit plus large que
  la régression à détecter. Réduisez d'abord la variance.
- La fonction effectue des E/S ou des appels système — ceux-ci noient tout ce que nous mesurons
  dans le corps de la fonction. Réservez les micro-benchmarks au calcul pur.

### Conventions {#conventions}

```verum
mount core.encoding.json;

const ITERS: Int = 10_000;       // amortir le surcoût par itération

@bench
fn parse_tiny_json() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = json.decode(&"42").unwrap();
        n = n + 1;
    }
}
```

Choisissez `ITERS` pour qu'une unique invocation `@bench` dure ~1–10 ms. Trop
courte, le bruit du minuteur domine ; trop longue, vous ne pouvez pas itérer rapidement
sur le cycle modification-benchmark.

Pour les benchmarks en mode interpréteur (`--interp`), le harnais désactive la
limite de 100M d'instructions VBC — voir **[Outillage → Tests par
propriétés](/fr/docs/tooling/property-testing#gotchas)**.

### Références de base (baselines) {#baselines}

```bash
# Versionner une référence de base que chacun peut comparer
verum bench --aot --save-baseline main

# Après votre modification, comparer à la référence enregistrée (diff lisible par
# l'humain ; notez que `--format json` supprime la sortie de comparaison avec la
# référence et que `BenchResult` n'inclut pas de champ `regressed`)
verum bench --aot --baseline main --noise-threshold 5.0
```

Test de significativité : une régression n'est signalée que lorsque (a) la médiane
a bougé de plus que le seuil de bruit ET (b) les intervalles de confiance à 95 % de l'exécution courante
et de la référence ne se chevauchent pas. Les deux conditions doivent être réunies.

## Flux avec base de régressions {#regression-db-workflow}

Versionnez `target/test/pbt-regressions.json` (c'est un petit JSON stable).
Une exécution CI sur un clone neuf relance **d'abord** toutes les graines historiques défaillantes
avant d'en tirer de nouvelles — votre suite de tests *se souvient* des
bogues passés.

Lorsqu'une graine de la base de régressions réussit (parce que le bogue est corrigé), l'entrée
est automatiquement purgée. Correction de bogue = une ligne de moins dans la base, sans maintenance manuelle.

Si la base est devenue encombrante après un remaniement :
```bash
rm target/test/pbt-regressions.json   # supprimer ; régénérer au prochain échec
```

## Simulacres et faux {#mocks-and-fakes}

Le système de contextes de Verum gère directement l'injection de dépendances.
Définissez une implémentation factice d'un contexte et liez-la pour la durée d'un
test avec `provide` :

```verum
mount core.base.result.Error;
mount core.context.standard.{Database, QueryRow};

type Profile is { name: Text, age: Int };

implement Profile {
    fn from_row(row: &QueryRow) -> Result<Profile, Error> {
        let name = row.get_index(0)
            .ok_or_else(|| Error.new("missing name column"))?;
        let raw_age = row.get_index(1)
            .ok_or_else(|| Error.new("missing age column"))?;
        let age = raw_age.parse_int()
            .map_err(|e| Error.new(f"invalid age: {e}"))?;
        Result.Ok(Profile { name: name.clone(), age })
    }
}

// production
fn fetch_profile(id: UserId) -> Result<Profile, Error> using [Database] {
    let result = Database.query(
        "select name, age from users where id = ?",
        [f"{id}"],
    ).map_err(Error.new)?;
    let row = result.rows.first()
        .ok_or_else(|| Error.new(f"user {id} not found"))?;
    Profile.from_row(&row)
}

// test
@test
fn parses_full_profile() {
    let fake = FakeDatabase.with_rows([("alice", 30)]);
    provide Database = fake {
        let p = fetch_profile(UserId(1)).unwrap();
        assert_eq(p.name, "alice");
    }
}
```

Un bloc à portée délimitée `provide Database = fake { ... }` lie le contexte
factice pour son corps et restaure le fournisseur englobant à la sortie. Utilisez
ce schéma pour des tests déterministes qui exercent `using [Logger]`,
`using [Clock]`, `using [Random]` et des contextes similaires.

## Anti-modèles courants {#common-anti-patterns}

### Test = code de production saupoudré d'`assert` {#test-production-code-with-assert-sprinkled-in}

```verum
// MAUVAIS — couplage : cette réécriture pas à pas du code de production ne détectera pas
// la classe même de bogues que contient la production.
@test
fn bigsum() {
    let mut total: Int = 0;
    for x in &xs { total = total + x; }
    assert_eq(total, big_sum(&xs));
}
```

Un test doit être *indépendant* de l'implémentation de production. Testez par rapport à un
**modèle** — une référence lente mais évidente, une valeur attendue calculée à la main
ou un invariant mathématique. Si vous vous surprenez à réimplémenter la logique
de production dans le test, vous ne testez pas.

### Dormir dans les tests {#sleeping-in-tests}

```verum
@test async fn flushes_eventually() {
    spawn_writer();
    sleep_ms(500);
    assert_eq(read_back(), expected);
}
```

Un `sleep` est une condition de course cachée calée sur ce que fait votre machine
à cet instant. Amenez le système dans un état connu (une primitive de
synchronisation, une boucle d'attente active avec délai d'expiration, une horloge factice) et vérifiez
l'état.

### Désactiver un test instable en le supprimant {#disabling-a-flaky-test-by-deletion}

Le test est la sentinelle. Ne le tuez pas. `@ignore("requires external
platform fixture")` garde l'échec visible dans `--list` et dans les exécutions
`--include-ignored` sans casser la CI. Ensuite, *corrigez le bogue.*

### Dissimuler de la logique dans un utilitaire de test {#hiding-logic-in-a-test-helper}

```verum
fn make_request(...) { /* 60 lignes de préparation */ }

@test fn handles_redirect() { let r = make_request(…); assert_eq(r.status, 301); }
@test fn handles_404()      { let r = make_request(…); assert_eq(r.status, 404); }
```

Les utilitaires sont bienvenus ; les utilitaires qui masquent une logique de branchement hors du corps
du test ne le sont pas. Si `make_request` possède son propre arbre de décision, les tests
ci-dessus testent l'utilitaire, pas votre système.

## Conseils de performance pour la suite de tests elle-même {#performance-tips-for-the-test-suite-itself}

- **Compilez chaque fichier de tests une seule fois.** Le lanceur le fait automatiquement ;
  ne faites pas de `mount` sur d'immenses arbres transitifs juste pour appeler un utilitaire.
- **Les assertions propres à `--release`** appartiennent à `@cfg(debug_assertions)`,
  pas aux tests. Gardez les tests rapides en mode dev.
- **Les gros jeux de données de test** vivent dans `tests/fixtures/`, chargés avec
  `fs.read_to_string`. Ne collez pas un littéral JSON de 10 000 lignes dans un
  fichier de test — l'analyseur syntaxique le paie à chaque recompilation.
- **Regroupez les tests liés** afin que le fichier ait peu d'importations.
  20 tests partageant un même module importé compilent plus vite que 20 fichiers
  montant chacun leur propre copie.
- **Ajustez `[test].proptest_cases` à la bonne taille.** La valeur par défaut de
  256 cas est rapide pour les boucles de développement ; augmentez-la pour la CI
  nocturne via `-Z test.proptest_cases=10000`.

## Voir aussi {#see-also}

- **[Outillage → Tests](/fr/docs/tooling/testing)** — référence au niveau des options.
- **[Outillage → Tests par propriétés](/fr/docs/tooling/property-testing)** — plongée approfondie dans le PBT.
- **[Référence → Commandes CLI](/fr/docs/reference/cli-commands#verum-test)** — chaque option.
- **[Référence → Registre d'attributs](/fr/docs/reference/attribute-registry#testing)** — chaque attribut.
- **[Référence → verum.toml](/fr/docs/reference/verum-toml)** — schéma `[test]`.
- **[Migrer depuis Rust → tests](/fr/docs/migrating/from-rust#testing)** — antisèche `cargo test` ↔ `verum test`.
