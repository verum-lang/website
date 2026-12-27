---
sidebar_position: 9
title: Tests par propriétés
description: "Documentation Verum : Tests par propriétés."
locale: "fr"
canonicalId: "tooling/property-testing"
canonicalSha256: "2f7b9043da9ce408"
slug: "/fr/docs/tooling/property-testing"
---

# Tests fondés sur les propriétés {#property-based-testing}

Verum intègre nativement les tests fondés sur les propriétés (*property-based testing*).
Marquez une fonction avec `@property`, donnez-lui des paramètres typés, et le
harnais lui fournit des entrées aléatoires — 256 par défaut (`[test].proptest_cases = 256`) — tout en effectuant
une réduction (*shrinking*) intégrée en cas d’échec. Aucune dépendance externe.
Aucun code passe-partout `Arbitrary`. Les types de raffinement servent directement
de spécifications de générateurs : `Int{ it > 0 && it <= 100 }` est produit dans
les bornes sans effort supplémentaire.

:::tip{title="Tous les extraits de cette page passent verum check"}
Les exemples de cette page utilisent des attributs, générateurs et
assertions pris en charge par `verum check` et `verum test` (`@property`,
`@property(runs = N, seed = 0x…)`, générateurs intégrés, bornes `Int{…}`
pilotées par raffinement et assertions issues de `core.base.panic`). Copiez
n’importe lequel dans `tests/*.vr` pour l’exécuter directement.
:::

```verum
@property
fn addition_is_commutative(x: Int, y: Int) {
    assert_eq(x + y, y + x);
}
```

## Démarrage rapide {#quick-start}

Vérifiez une propriété d’involution (`reverse(reverse(xs)) == xs`) directement dans
`fn main()` avant de la promouvoir en test aléatoire `@property` avec
`verum test` :

```verum
fn reverse_list(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i -= 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    // Involution property: reverse(reverse(xs)) == xs
    let xs = List.from([1, 2, 3, 4, 5]);
    let twice = reverse_list(&reverse_list(&xs));
    assert_eq(twice.len(), xs.len());
    for i in 0..xs.len() {
        assert_eq(twice[i], xs[i]);
    }
    print(f"property-testing ok: len={twice.len()}");
}
```

## Un exemple fonctionnel {#a-working-example}

```verum
// tests/arith.vr

@property
fn sign_is_preserved_on_doubling(x: Int{ it != 0 }) {
    let doubled = x * 2;
    assert((x < 0) == (doubled < 0));
}

@property(runs = 10_000)
fn bytes_round_trip(b: Int{ 0 <= it && it <= 255 }) {
    assert_eq(decode_byte(encode_byte(b)), b);
}

@property
fn title_case_idempotent(s: Text) {
    let t1 = title_case(&s);
    let t2 = title_case(&t1);
    assert_eq(t1, t2);
}
```

Exécution :

```text
$ verum test --interp
running 3 tests (tier=interpret, parallel=false)
test arith.sign_is_preserved_on_doubling ... ok (0.24ms)
test arith.bytes_round_trip              ... ok (1.83ms)
test arith.title_case_idempotent         ... ok (0.52ms)
test result: ok. 3 passed; 0 failed; 0 ignored
```

La durée `ok (N.NNms)` correspond au temps réel cumulé sur l’ensemble des N
itérations (et non par itération), à l’image de ce que vous obtiendriez avec un
`@test` classique.

## Comment une propriété est exécutée {#how-a-property-is-run}

Le harnais inspecte les types AST des paramètres de la fonction, choisit un
générateur par paramètre et pilote l’interpréteur VBC (Verum Bytecode) dans le
même processus :

```
@property détecté      →   lecture des types de paramètres depuis l’AST
                       →   sélection d’un Generator par paramètre
                       →   boucle N fois (256 par défaut) :
                             ├─  nouvelle graine SplitMix64 à chaque itération
                             ├─  échantillonnage indépendant de chaque paramètre
                             ├─  encodage → VBC Value, appel de la fonction
                             └─  capture de Panic / AssertionFailed
                       →   en cas d’échec :
                             ├─  réduction (gloutonne, respectant les bornes)
                             ├─  affichage de la graine de rejeu + arguments minimaux
                             └─  enregistrement de la graine dans target/test/pbt-regressions.json
```

Les tests par propriétés passent toujours par l’interpréteur de Niveau 0, même
avec `--aot`. L’injection d’arguments par itération requiert la construction
de `Value` en mémoire dans le processus, ce que les binaires natifs ne peuvent
pas offrir sans relancer tout le processus à chaque itération — un surcoût qui
écraserait les performances attendues des tests par propriétés.

## Types pris en charge (registre de générateurs) {#supported-types-generator-registry}

| Type | Générateur | Biais aux cas limites |
|------|------------|-----------------------|
| `Bool` | tirage équiprobable | — |
| `Int`, `Int64`, `ISize` | biaisé vers les petites valeurs, croissance exponentielle vers l’extérieur | `{0, 1, -1, MIN, MAX, 2, -2, 100, -100}` 15 % du temps |
| `Int8`, `Int16`, `Int32` (et `I8`, `I16`, `I32`) | uniforme sur la plage exacte de la largeur signée | — |
| `UInt8`/`Byte`, `UInt16`, `UInt32` (et `U8`, `U16`, `U32`) | uniforme sur la plage exacte de la largeur non signée | — |
| `UInt64`, `U64`, `USize`, `Nat` | plage entière signée 64 bits non négative `[0, 2^63 - 1]` | — |
| `Int{ lo <= it && it <= hi }` (ou `> 0`, `< N`, etc.) | uniforme dans les bornes | — |
| `Float`, `F32`, `F64` | IEEE 754 f64 | `{±0, ±1, ±∞, NaN, MIN_POSITIVE, EPSILON, MAX, MIN}` 15 % du temps |
| `Text` | longueur ∈ `[0..32]`, 80 % ASCII imprimable, 20 % exotique (NUL, DEL, marques combinantes, CJK, emoji, plan supplémentaire) | la chaîne vide est une cible de réduction peu coûteuse |
| `Ordering` | uniforme sur `Less`, `Equal`, `Greater` | réduit vers `Equal` |
| `Unit` / `()` | valeur unité `()` | — |
| `Maybe<T>` | `None` ou `Some(gen(T))` | réduit `Some(v)` vers `None` et réduit la valeur interne |
| `Result<T, E>` | `Ok(gen(T))` ou `Err(gen(E))` | réduit la charge utile interne |
| `List<T>` | longueur ∈ `[0..8]` avec des éléments issus de `gen(T)` | supprime des éléments, divise la longueur par deux, réduit les éléments |
| `(T1, T2, …)` | tuple élément par élément issu du générateur de chaque composante | réduit chaque position indépendamment |
| `&T`, `&mut T`, `&checked T`, `&unsafe T`, `Heap<T>`, `Shared<T>` | enveloppe transparente au-dessus de `gen(T)` | hérite du comportement de réduction interne |

Les types absents de ce registre (tels que les enregistrements définis par
l’utilisateur ou les types sommes personnalisés) journalisent un avertissement
et se rabattent sur la valeur unité `()` plutôt que de synthétiser des champs
structurels.

## Générateurs guidés par le raffinement {#refinement-driven-generators}

Les types de raffinement de Verum décrivent les domaines valides au niveau du
type. Le harnais PBT lit ces prédicats et génère exclusivement dans les bornes —
aucune stratégie supplémentaire n’est nécessaire :

```verum
@property
fn tiny_positive(x: Int{ it > 0 && it <= 100 }) {
    // Chaque appel reçoit 1 ≤ x ≤ 100. Sans exception.
    assert(x * x >= 1);
}
```

En interne, `extract_bounds` parcourt l’AST du prédicat et collecte toute
comparaison entière simple portant sur le lieur implicite `it`. Les formes
reconnues sont :

| Forme | Interprétation |
|-------|----------------|
| `it == N` | égalité exacte — le générateur émet `N` à chaque fois |
| `it < N`, `it <= N` | borne supérieure |
| `it > N`, `it >= N` | borne inférieure |
| `N < it`, `N <= it`, `N > it`, `N >= it` | identique, inversée |
| `P1 && P2 && …` | intersection des contraintes ci-dessus |

Tout prédicat plus exotique (liaisons autres que `it`, appels, types sigma)
revient au générateur non borné de ce type de base. C’est délibéré : la surface
de raffinement de Verum est un sur-ensemble de ce que le harnais PBT peut
utilement discrétiser, et ce repli garantit un comportement prévisible.

## Réduction intégrée (style Hedgehog) {#integrated-shrinking-hedgehog-style}

Lorsqu’une propriété échoue, le harnais effectue une réduction gloutonne pour
trouver un contre-exemple minimal. Chaque valeur générée transporte sa propre
recette de réduction, **y compris** les bornes sous lesquelles elle a été
générée — ainsi les réductions ne sortent jamais du domaine de raffinement :

- `Int { value, lo, hi }` réduit vers 0 par dichotomie et valeurs voisines, en
  ignorant tout candidat hors de `[lo, hi]`.
- `Text { value, max_len }` réduit en supprimant des caractères et en divisant
  la longueur par deux, dans le respect de `max_len`.
- `Float(x)` réduit vers 0, puis `trunc(x)`, puis `x/2`.
- `Bool(true)` réduit vers `false` ; `false` est minimal.
- `Ordering` réduit `Less` et `Greater` vers `Equal`.
- `Maybe<T>`, `Result<T, E>`, `List<T>` et les tuples se réduisent
  structurellement (en privilégiant `None` ou des listes plus courtes) et
  réduisent récursivement les valeurs internes.

Le réducteur parcourt chaque position d’entrée indépendamment, essaie chaque
candidat et accepte le premier qui continue d’échouer. Lorsqu’une position ne
peut plus être réduite, il passe à la suivante, jusqu’à un budget fixe de 500
tentatives de réduction par propriété en échec.

Un exemple pathologique — une identité volontairement fausse :

```verum
@property
fn bogus(x: Int) {
    assert_eq(x + 1, x);    // toujours faux pour x != ∞
}
```

La première exécution produit :

```text
test bogus ... FAILED (4ms)

failures:

  --- bogus ---
  property failed after 1 iterations
    seed: 0x22e0bfe6f2e1b043
    original: (-6305485829015946)
    shrunk: (0) [1 shrink steps]
    error: AssertionFailed { message: "assertion failed", pc: 15 }
    replay: verum test --filter 'bogus' -Z test.property_seed=0x22e0bfe6f2e1b043
```

Le harnais a ramené un immense entier arbitraire à `0` — la valeur minimale qui
enfreint encore la propriété — en une seule étape de réduction.

## Rejeu déterministe et base de régressions {#deterministic-replay-the-regression-db}

Chaque graine ayant provoqué un échec est enregistrée dans `target/test/pbt-regressions.json` :

```json
{
  "schema": "verum-pbt-regressions/v1",
  "entries": [
    {
      "test": "arith::bogus",
      "seed": "0x22e0bfe6f2e1b043",
      "first_seen": "2026-04-24T20:46:01.466413Z",
      "shrunk_input": "(0)"
    }
  ]
}
```

Lors de chaque exécution ultérieure de `verum test`, ces graines sont **rejouées
en premier** avec `pinned_seed = true, runs = 1`. Trois conséquences :

1. **Les échecs à une chance sur un million deviennent permanents.** La première
   fois que l’exécuteur tombe sur une mauvaise graine, elle est gravée pour
   toujours — ou jusqu’à ce que vous corrigiez le bogue.
2. **Les corrections s’élaguent automatiquement.** Lorsqu’une graine rejouée
   passe désormais, le bogue qu’elle capturait a disparu. L’entrée est supprimée
   sur-le-champ de la base.
3. **La base peut être versionnée sans risque.** Le fichier est léger, lisible
   par un humain et stable d’une version à l’autre (`schema: verum-pbt-regressions/v1`).

Versionnez cette base. Sur un clone tout neuf, votre CI réexécute chaque graine
d’échec historique avant de tirer aléatoirement — la suite de tests *connaît*
les bogues passés.

## L’attribut `@property` {#the-property-attribute}

L’attribut accepte des arguments nommés :

```verum
@property(runs = 10_000, seed = 0x0123456789abcdef)
fn thorough(x: Int) { ... }
```

| Clé | Type | Défaut | Signification |
|-----|------|--------|---------------|
| `runs` | `Int` | `256` | Nombre positif d’itérations. Surcharge par propriété appliquée uniquement à celle-ci (par défaut `[test].proptest_cases`). |
| `seed` | `Int` | aléatoire | Fige l’exécution sur une unique graine. Lorsqu’il est défini, le harnais effectue exactement une itération, transformant de fait la propriété en un `@test` avec une entrée codée en dur. Utilisé pour verrouiller les régressions en CI. |

Placez `@ignore` sur une propriété pour l’ignorer exactement comme un `@test`
ordinaire :

```verum
@ignore(reason = "slow on CI")
@property(runs = 1_000_000)
fn exhaustive(x: Int) { ... }
```

## Recettes {#recipes}

### Aller-retour encodeur-décodeur {#encoder-decoder-round-trip}

```verum
@property
fn json_round_trip(v: Int) {
    let text = json.encode(v);
    let decoded = json.decode<Int>(&text).unwrap();
    assert_eq(decoded, v);
}
```

### Commutativité, associativité, éléments neutres {#commutativity-associativity-identities}

```verum
@property fn add_commutative(a: Int, b: Int) { assert_eq(a + b, b + a); }
@property fn add_associative(a: Int, b: Int, c: Int) { assert_eq((a + b) + c, a + (b + c)); }
@property fn add_identity(a: Int)                     { assert_eq(a + 0, a); }
```

### Par rapport à un modèle de référence {#against-a-reference-model}

```verum
@property
fn my_sort_matches_stdlib(xs: List<Int>) {
    let mine = my_sort(&xs);
    let ref_ = xs.clone().sort();     // stdlib — de confiance
    assert_eq(mine, ref_);
}
```

Le style *« tester mon code par rapport à un modèle »* détecte des bogues que
les tests unitaires manquent — le modèle couvre la spécification, le générateur
couvre l’espace d’entrée, et la divergence est le bogue.

### Données bornées {#bounded-data}

```verum
@property
fn buffer_fits(len: Int{ 0 <= it && it <= 8192 }) {
    let buf = alloc_buffer(len);
    assert_eq(buf.len(), len);
}
```

Le générateur borné par raffinement garantit que nous n’exerçons que la plage de
tailles valide — aucun assistant sur mesure `gen_len_in_range(0, 8192)` n’est requis.

## Justification de conception {#design-rationale}

L’implémentation PBT de Verum s’appuie sur des décennies d’état de l’art :

| Framework | Ce que nous en avons repris |
|-----------|-----------------------------|
| **QuickCheck** (Haskell, 2000) | L’idée centrale : propriétés + entrées aléatoires + réduction. |
| **Hypothesis** (Python) | Base de régressions, sémantique de rejeu en premier, biais aux cas limites, élagage automatique après correction. |
| **Hedgehog** (Haskell/F#) | Réduction intégrée — les réductions font partie de la valeur générée, et non d’une classe de types `Shrink` séparée. Élimine la classe de bogues de dérive entre réducteur et générateur. |
| **PropTest** (Rust) | Conventions de base de régressions sur fichier, détection de régressions par seuil de bruit. |
| **FastCheck** (JS) | Rejeu via chaîne courte — notre option de rejeu `-Z test.property_seed=0x…`. |

Chaque ligne correspond à un acquis dont l’utilisateur Verum hérite *gratuitement* :
le sous-système de générateurs, la base de régressions et l’ergonomie de rejeu
d’échecs ne sont pas des bibliothèques ajoutées après coup — ils sont intégrés à
`verum test`.

## Pièges courants {#gotchas}

- **Le plafond de 100 M d’opérations de l’interpréteur est désactivé dans l’exécuteur PBT.**
  Un benchmark ou une propriété exécutant une boucle interne serrée atteindrait
  sinon la limite de sûreté du Niveau 0. L’exécuteur CLI la lève à la fois pour
  `verum bench` et pour l’exécution des `@property`.
- **`@property` utilise toujours l’interpréteur.** `--aot` en ligne de commande
  n’y change rien : les binaires natifs ne peuvent pas recevoir d’injection
  d’arguments par itération sans relancer le processus. Mélanger `@property` et
  `@test` dans un même fichier fonctionne très bien — `@test` respecte `--tier`
  normalement.
- **Bornes visibles dans l’AST uniquement.** `Int{ it > 0 && it <= N }` avec
  une constante nommée `N` fonctionne si la constante est inlinée lors de
  l’analyse syntaxique ; sinon, le harnais se rabat sur le générateur non borné.
  Privilégiez des littéraux en ligne pour les raffinements utilisés par `@property`.
- **Les réductions sont gloutonnes, pas optimales.** Pour de très grands arbres
  d’entrée, le parcours glouton peut s’arrêter à un minimum local encore distant
  de deux réductions du cas véritablement minimal. Le budget de réduction est fixé
  à 500 tentatives par propriété en échec, et `verum test` n’accepte pas d’option
  CLI pour le modifier.

## Voir aussi {#related}

- **[Outillage → Tests](/fr/docs/tooling/testing)** — guide général des tests.
- **[Langage → Types de raffinement](/fr/docs/language/refinement-types)** — les types que lit le générateur.
- **[Référence → Registre des attributs](/fr/docs/reference/attribute-registry)** — sémantique complète des attributs dont `@property`.
- **[Référence → Commandes CLI](/fr/docs/reference/cli-commands)** — toutes les options de `verum test`.
