---
sidebar_position: 12
title: Guide pratique des tests
description: "Documentation Verum : Guide pratique des tests."
locale: "fr"
canonicalId: "tutorials/testing-walkthrough"
canonicalSha256: "25751323b195cc18"
slug: "/fr/docs/tutorials/testing-walkthrough"
---

# Guide pratique des tests — de zéro à une suite mature {#testing-walkthrough-from-zero-to-a-mature-suite}

Un tutoriel pratique : nous allons construire un petit cog d'utilitaires textuels et faire grandir
sa suite de tests d'une simple assertion triviale jusqu'aux tests fondés sur les
propriétés, aux cas paramétrés, au verrouillage des régressions, aux benchmarks et à la sortie
CI. Chaque extrait compile avec le binaire `verum` livré —
aucune syntaxe hypothétique.

Si vous souhaitez la référence plutôt que le parcours, rendez-vous sur **[Outillage
→ Tests](/fr/docs/tooling/testing)**.

## Démarrage rapide {#quick-start}

Exécutez une vérification autonome d'utilitaire textuel illustrant à la fois des
assertions concrètes et une propriété d'idempotence avant d'initialiser un
projet `verum test` complet :

```verum
fn slugify(input: &Text) -> Text {
    input.trim().to_lowercase().replace(" ", "-")
}

fn main() {
    assert_eq(slugify(&"  Hello Verum  "), "hello-verum");
    assert_eq(slugify(&"Quick Start"), "quick-start");
    // Idempotence property: slugify(slugify(s)) == slugify(s)
    let once = slugify(&"Refinement Types");
    assert_eq(slugify(&once), once);
    print(f"testing-walkthrough ok: {once}");
}
```

## Configuration {#setup}

```bash
verum new tx --lib --profile application
cd tx
```

Nous allons construire une minuscule bibliothèque de manipulation de texte : `reverse`, `is_palindrome`,
`title_case`. Remplacez `src/lib.vr` par :

```verum
// src/lib.vr
public fn reverse(s: &Text) -> Text {
    let mut chars: List<Char> = [];
    for c in s.chars() {
        chars.push(c);
    }
    chars.reverse();
    let mut out = Text.with_capacity(s.len());
    for c in chars.iter() {
        out.push(*c);
    }
    out
}

public fn is_palindrome(s: &Text) -> Bool {
    let r = reverse(s);
    *s == r
}

public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word && !c.is_uppercase() {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
            start_of_word = false;
        }
    }
    out
}
```

Remarquez le bogue subtil glissé dans `title_case` : nous avons tenté d'éviter
de passer en majuscule les caractères qui le sont déjà, ce qui les envoie
dans la branche `else` et les passe au contraire en minuscule. À l'étape 4,
les tests par propriétés vont le trouver et le réduire automatiquement.

Supprimez le fichier `tests/lib_test.vr` généré par le modèle avant d'ajouter nos fichiers de test.

## Étape 1 — le premier `@test` {#step-1-the-first-test}

Créez `tests/reverse.vr` :

```verum
// tests/reverse.vr
mount tx.lib.{reverse};

@test
fn reverse_hello() {
    assert_eq(reverse(&"hello"), "olleh");
}
```

Exécutez-le :

```bash
$ verum test
     Testing tx v0.1.0 (aot)

running 1 test (tier=aot, threads=2)
test reverse::reverse_hello ... ok

test result: ok. 1 passed; 0 failed; 0 ignored; 1 total
```

Deux choses à savoir :

- Le lanceur a trouvé `reverse_hello` grâce à l'attribut `@test`
  et l'a nommé `reverse::reverse_hello` (`fichier::fn`).
- Le niveau AOT par défaut compile un binaire natif par fichier de test. Pour
  itérer rapidement dans votre boucle de développement, utilisez `--interp` :

```bash
$ verum test --interp
test reverse::reverse_hello ... ok
```

## Étape 2 — plusieurs cas avec `@test_case` {#step-2-many-cases-with-testcase}

Nous pourrions écrire `reverse_world`, `reverse_empty`, … comme des fonctions
séparées. Mieux : empilez `@test_case` sur une seule fonction et laissez le
lanceur les déployer.

```verum
@test
@test_case("",        "")
@test_case("a",       "a")
@test_case("ab",      "ba")
@test_case("hello",   "olleh")
@test_case("racecar", "racecar")
fn reverse_table(input: Text, expected: Text) {
    assert_eq(reverse(&input), expected);
}
```

Chaque cas devient son propre nom de test :

```text
test reverse::reverse_table[0] ... ok
test reverse::reverse_table[1] ... ok
test reverse::reverse_table[2] ... ok
test reverse::reverse_table[3] ... ok
test reverse::reverse_table[4] ... ok
```

Si la ligne 3 échoue, vous voyez `reverse::reverse_table[3] ... FAILED` — vous n'avez pas
besoin de lire l'échec pour savoir quelle ligne est cassée. Comparez avec
l'antipattern d'une grande boucle `for` : le premier échec interrompt la
boucle et masque toutes les lignes suivantes.

Filtrer une seule ligne fonctionne par égalité exacte de chaîne :

```bash
verum test --filter "reverse::reverse_table[3]" --exact
```

## Étape 3 — le premier test par propriétés {#step-3-the-first-property-test}

Nous remarquons que `reverse(reverse(x)) == x` *pour tout Text*. C'est une
propriété — laissez le harnais injecter des entrées aléatoires (256 par défaut,
configurées via `[test].proptest_cases` dans `verum.toml`) :

```verum
mount tx.lib.{reverse};

@property
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

```bash
$ verum test --interp --filter reverse_is_involutive
test reverse::reverse_is_involutive ... ok
```

Le harnais génère des chaînes aléatoires depuis le générateur de `Text`
(caractères ASCII imprimables ainsi que points de code Unicode multi-octets).

Si vous voulez une exploration plus poussée :

```verum
@property(runs = 10_000)
fn reverse_is_involutive(s: Text) {
    assert_eq(reverse(&reverse(&s)), s);
}
```

## Étape 4 — trouver un bogue avec le PBT {#step-4-find-a-bug-with-pbt}

Testons maintenant `is_palindrome` et `title_case`. Créez `tests/props.vr` :

```verum
// tests/props.vr
mount tx.lib.{reverse, is_palindrome, title_case};

@property
fn palindrome_after_reverse(s: Text) {
    if is_palindrome(&s) {
        assert_eq(reverse(&s), s);
    }
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Exécutez :

```bash
$ verum test --interp
     Testing tx v0.1.0 (interpret)

running 9 tests (tier=interpret, threads=16)
test reverse::reverse_hello                   ... ok
test reverse::reverse_table[0]                ... ok
test reverse::reverse_table[1]                ... ok
test reverse::reverse_table[2]                ... ok
test reverse::reverse_table[3]                ... ok
test reverse::reverse_table[4]                ... ok
test reverse::reverse_is_involutive           ... ok
test props::palindrome_after_reverse          ... ok
test props::title_case_idempotent             ... FAILED

failures:

  --- props::title_case_idempotent ---
  property failed after 4 iterations
  seed: 0x81940c8c2cace531
  original: ("c6 2A1.l`G(QmXVI")
  shrunk: ("c") [9 shrink steps]
  error: AssertionFailed { message: "assertion failed: left != right\n  left:  C6 2a1.l`g(qmxvi\n  right: c6 2a1.l`g(qmxvi", ... }
  replay: verum test --exact --filter 'props::title_case_idempotent' -Z test.property_seed=0x81940c8c2cace531

test result: FAILED. 8 passed; 1 failed; 0 ignored; 9 total
```

Le harnais a :

1. Tiré des chaînes aléatoires jusqu'à ce que l'une enfreigne la propriété (itération 4).
2. Réduit l'entrée défaillante de 16 caractères à un seul caractère `("c")`.
3. Enregistré la graine dans `target/test/pbt-regressions.json`.
4. Affiché une commande de rejeu sur une ligne.

Inspectez la graine enregistrée :

```bash
$ cat target/test/pbt-regressions.json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "props::title_case_idempotent",
      "seed": "0x81940c8c2cace531",
      "first_seen": "2026-01-15T08:11:33+00:00",
      "shrunk_input": "(\"c\")"
    }
  ]
}
```

Commitez ce fichier. Désormais, chaque exécution CI **rejoue cette graine en premier** ;
si le bogue revient un jour, votre suite l'attrape immédiatement.

## Étape 5 — corriger le bogue, voir la base se purger {#step-5-fix-the-bug-watch-the-db-prune}

L'entrée réduite `("c")` expose immédiatement le défaut : la première passe
transforme `"c"` en `"C"`, et à la deuxième passe `start_of_word && !c.is_uppercase()`
vaut `false`, si bien que la branche `else` repasse `"C"` en minuscule `"c"`.
Corrigez `title_case` dans `src/lib.vr` :

```verum
public fn title_case(s: &Text) -> Text {
    let mut out = Text.new();
    let mut start_of_word = true;
    for c in s.chars() {
        if c.is_whitespace() {
            out.push(c);
            start_of_word = true;
        } else if start_of_word {
            out.push(c.to_uppercase());
            start_of_word = false;
        } else {
            out.push(c.to_lowercase());
        }
    }
    out
}
```

Relancez :

```bash
$ verum test --interp --filter title_case
test props::title_case_idempotent ... ok
```

La graine de la base de régression a été rejouée en premier (toujours épinglée sur la graine
défaillante), le correctif l'a passée, et l'entrée est **purgée automatiquement** :

```bash
$ cat target/test/pbt-regressions.json
{ "schema": "verum-pbt-regressions/v1", "entries": [] }
```

La base ne conserve que les graines *actuellement en échec*. Les corrections de bogues ne
demandent aucune maintenance manuelle.

## Étape 6 — générateurs bornés pilotés par raffinement {#step-6-bounded-refinement-driven-generators}

Ajoutez un test préservant la longueur :

```verum
@property
fn reverse_preserves_length(s: Text) {
    assert_eq(reverse(&s).len(), s.len());
}
```

C'est déjà concis. Mais supposons que vous vouliez tester une fonction qui
*exige* de petites entrées. Les types de raffinement alimentent le générateur :

```verum
fn fast_path_only(n: Int{ it >= 1 && it <= 64 }) -> Int {
    // Optimisé à la main pour les petits n ; bornes vérifiées par le type.
    n * n
}

@property
fn small_squares_in_bound(n: Int{ it >= 1 && it <= 64 }) {
    let y = fast_path_only(n);
    assert_between(y, 1, 4096);
}
```

Le générateur lit `Int{ it >= 1 && it <= 64 }` et émet des valeurs dans
cette borne ; le réducteur (*shrinker*) reste lui aussi dans la borne. Zéro code superflu.

## Étape 7 — verrouiller une régression avec `seed` {#step-7-locking-down-a-regression-with-seed}

Supposons que le bogue de `title_case` soit revenu lors d'une refactorisation. Après correction, vous
voulez figer pour toujours la graine historique *exacte* dans la suite :

```verum
// Test de régression — majuscules en début de mot dans title_case
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_regression(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Avec `seed` défini, le harnais exécute *exactement une itération* sur cette
graine. C'est en pratique un `@test` doté d'une entrée historique documentée.

## Étape 8 — choisir un niveau d'exécution à dessein {#step-8-pick-a-tier-on-purpose}

Le niveau par défaut est AOT. Utilisez `--interp` pour un retour rapide pendant le développement,
`--aot` pour la compilation exécutée en CI :

```bash
verum test --interp                       # cycle de développement
verum test --interp --filter title_case   # cibler un domaine précis
verum test --aot                          # vérification avant fusion
verum test --aot --coverage               # instrumenter des compteurs d'entrée par fonction
```

`--coverage` instrumente les binaires de test AOT avec des compteurs d'entrée
par fonction et indique combien de fonctions ont été instrumentées (l'exportation
vers des formats externes tels que `.profraw` / `llvm-cov` n'est pas encore
implémentée). Les tests par propriétés s'exécutent **toujours** via
l'interpréteur quel que soit `--tier` — voir
**[Outillage → Tests par propriétés](/fr/docs/tooling/property-testing#how-a-property-is-run)**.

## Étape 9 — l'intégrer dans la CI {#step-9-wire-it-into-ci}

```yaml
# .github/workflows/test.yml
name: tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: verum-lang/setup-verum@v1
      - run: verum test --aot --format junit > target/test/results.xml
      - uses: dorny/test-reporter@v1
        if: always()
        with:
          name: Verum tests
          path: target/test/results.xml
          reporter: java-junit
```

Pour Code Scanning (les échecs apparaissent en ligne sur les diffs des PR) :

```yaml
      - run: verum test --aot --format sarif > results.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
```

Pour une infrastructure compatible TAP :

```bash
verum test --aot --format tap | prove -e cat -
```

N'oubliez pas de commiter `target/test/pbt-regressions.json` —
c'est un petit fichier JSON qui verrouille à jamais chaque échec PBT historique dans
la suite.

## Étape 10 — écrire un benchmark {#step-10-write-a-benchmark}

Pour mesurer le coût de `reverse`, exécutez-le de manière répétée sur la même entrée
et comparez les résultats entre les modifications. `verum bench` invoque chaque
fonction `@bench` sans argument de façon répétée au cours des phases de chauffe
et de mesure :

```verum
// benches/reverse_bench.vr
mount tx.lib.{reverse};

const ITERS: Int = 10_000;

@bench
fn reverse_short() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"hello");
        n = n + 1;
    }
}

@bench
fn reverse_long() {
    let mut n: Int = 0;
    while n < ITERS {
        let _ = reverse(&"a long enough string that the inner loop dominates");
        n = n + 1;
    }
}
```

```bash
$ verum bench --aot --warm-up-time 0.5 --measurement-time 1.5
```

Enregistrez une référence avant l'optimisation :

```bash
verum bench --aot --save-baseline pre-opt
```

Après la modification, comparez avec elle :

```bash
verum bench --aot --baseline pre-opt --noise-threshold 5.0
```

Le harnais ne signale une régression que lorsque l'écart dépasse 5 % ET
que les IC à 95 % de la mesure actuelle et de la référence ne se chevauchent pas — les deux conditions
doivent être réunies, afin que des exécutions isolées bruitées ne déclenchent pas de fausses alertes.

## Étape 11 — déboguer un échec spécifique {#step-11-debugging-a-specific-failure}

La graine affichée à chaque échec fait du débogage une simple ligne de commande :

```bash
verum test --exact --filter 'props::title_case_idempotent' \
  -Z test.property_seed=0x81940c8c2cace531
```

Allez plus loin avec l'interpréteur interactif — affichez des valeurs
intermédiaires, isolez le problème :

```verum
@property(seed = 0x81940c8c2cace531)
fn title_case_idempotent_repro(s: Text) {
    let t1 = title_case(&s);
    print(f"first pass: {t1:?}");          // une seule itération -> affichage sans risque
    let t2 = title_case(&t1);
    print(f"second pass: {t2:?}");
    assert_eq(t1, t2);
}
```

```bash
verum test --interp --filter repro --nocapture
```

`--nocapture` permet aux affichages d'atteindre votre terminal.

## Étape 12 — résumé des réflexes quotidiens {#step-12-summary-of-muscle-memory}

| Tâche | Commande |
|-------|----------|
| Retour local rapide | `verum test --interp` |
| Un seul test | `verum test --interp --filter foo` |
| Rejeu d'un seul échec de propriété | `verum test --exact --filter 'suite::test' -Z test.property_seed=0x…` |
| Avant fusion | `verum test --aot` |
| Lister les tests découverts | `verum test --list` |
| Exécuter uniquement les ignorés | `verum test --ignored` |
| Tous, y compris les ignorés | `verum test --include-ignored` |
| CI : JUnit | `verum test --aot --format junit > results.xml` |
| CI : SARIF | `verum test --aot --format sarif > results.sarif` |
| Couverture | `verum test --aot --coverage` |
| Enregistrer une référence de bench | `verum bench --aot --save-baseline main` |
| Comparer à la référence | `verum bench --aot --baseline main` |

## Et ensuite {#what-next}

- **[Outillage → Tests](/fr/docs/tooling/testing)** — référence complète.
- **[Outillage → Tests par propriétés](/fr/docs/tooling/property-testing)** — plongée dans le générateur et le réducteur.
- **[Guides → Bonnes pratiques de test](/fr/docs/guides/testing-best-practices)** — conventions de conception, antipatterns.
- **[Référence → Commandes CLI](/fr/docs/reference/cli-commands#verum-test)** — chaque option.
- **[Référence → Registre des attributs](/fr/docs/reference/attribute-registry#testing)** — chaque attribut.
