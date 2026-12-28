---
sidebar_position: 3
title: Une structure de données vérifiée
description: "Implémenter une liste triée — et prouver l'invariant de tri par SMT."
locale: "fr"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "94ef887a022cbe5e"
slug: "/fr/docs/tutorials/verified-data-structure"
---

# Une structure de données vérifiée {#a-verified-data-structure}

**Durée : 60 minutes. Prérequis : [Types de raffinement](/fr/docs/language/refinement-types),
[Vérification graduelle](/fr/docs/verification/gradual-verification).**

Nous allons construire `SortedList<T>` — une liste dont le système de types garantit
qu'elle est triée. Le compilateur prouve que chaque mutation préserve l'invariant.

## Démarrage rapide {#quick-start}

Exécutez l'invariant fondamental d'insertion triée directement dans `fn main()`
avant d'ajouter les preuves SMT formelles :

```verum
type SortedInts is { items: List<Int> };

implement SortedInts {
    fn new() -> SortedInts {
        SortedInts { items: List.new() }
    }

    fn insert(&mut self, value: Int) {
        let mut idx = 0;
        while idx < self.items.len() && self.items[idx] < value {
            idx += 1;
        }
        self.items.insert(idx, value);
    }

    fn is_sorted(&self) -> Bool {
        let mut i = 1;
        while i < self.items.len() {
            if self.items[i - 1] > self.items[i] {
                return false;
            }
            i += 1;
        }
        true
    }
}

fn main() {
    let mut s = SortedInts.new();
    s.insert(30);
    s.insert(10);
    s.insert(20);
    assert(s.is_sorted());
    assert_eq(s.items[0], 10);
    assert_eq(s.items[1], 20);
    assert_eq(s.items[2], 30);
    print(f"verified-ds ok: len={s.items.len()}");
}
```

## Configuration du projet {#project-setup}

```bash
verum new sorted-list --profile application
cd sorted-list
```

Créez `src/sorted_list.vr` comme indiqué ci-dessous, puis exécutez `verum verify` pour décharger les obligations `@verify(formal)` (remarque : `List<T>` fournit également une méthode intégrée `is_sorted(&self)` pour les vérifications à l'exécution ; ici nous définissons un prédicat libre pur afin que le solveur SMT puisse le réfléchir directement).

## 1. Le type {#1-the-type}

`src/sorted_list.vr` :

```verum
mount core.collections.List;

/// Une liste triée typée par raffinement : chaque opération préserve
/// `xs[i] <= xs[i+1]`.
public type SortedList<T: Ord> is List<T> { is_sorted(&self) };

/// Le prédicat nommé — réflexible dans le solveur SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

À ce stade, `SortedList<T>` est un raffinement de `List<T>` — le
compilateur exige que toute valeur de ce type satisfasse `is_sorted`.

## 2. Construction {#2-construction}

```verum
public fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(&result)
{
    // Vrai par vacuité : une liste vide n'a aucune paire adjacente.
    List.new()
}

public fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(&result)
{
    [x]
}
```

Le compilateur vérifie les deux clauses `ensures`. Les quantificateurs vacueux
se déchargent immédiatement.

## 3. Insertion {#3-insertion}

Le cas difficile. Nous devons prouver que l'insertion à la bonne
position préserve le tri.

```verum
@verify(formal)
public fn insert<T: Ord + Clone>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == xs.len() + 1
{
    let mut out: List<T> = xs.clone();
    // partition_point renvoie le premier indice i tel que out[i] >= x.
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

**Ce que le solveur doit prouver** :

> ∀ i ∈ 0..out.len() - 1. out[i] ≤ out[i+1]

Le backend SMT l'obtient grâce à :

1. `pos` satisfait `∀ j < pos. xs[j] < x` et `∀ j ≥ pos. xs[j] ≥ x`
   (la définition réfléchie de `partition_point`).
2. La liste `xs` d'origine est triée (d'après le type d'entrée).
3. Étude de cas sur `i` : les seuls cas intéressants sont `i = pos - 1`
   ou `i = pos`, là où le nouvel élément est adjacent.

## 4. Suppression {#4-removal}

```verum
@verify(formal)
public fn remove_at<T: Ord + Clone>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(&result.0),
          ensures result.0.len() == xs.len() - 1
{
    let mut out = xs.clone();
    let removed = out.remove(index);
    (out, removed)
}
```

La précondition `0 <= index < xs.len()` rend l'indexation sûre ;
le solveur prouve que supprimer un élément préserve le tri
(toute paire adjacente restante était déjà une paire dans l'entrée).

## 5. Fusion {#5-merge}

```verum
@verify(formal)
public fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(&result),
          ensures result.len() == a.len() + b.len()
{
    let mut out = List.with_capacity(a.len() + b.len());
    let mut i = 0;
    let mut j = 0;

    while i < a.len() && j < b.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() + b.len() - i - j
    {
        if a[i] <= b[j] {
            out.push(a[i]);
            i += 1;
        } else {
            out.push(b[j]);
            j += 1;
        }
    }
    while i < a.len()
        invariant 0 <= i && i <= a.len()
        invariant 0 <= j && j <= b.len()
        invariant i == a.len() || j == b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in i..a.len(). out[k] <= a[m]
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant i == a.len()
        invariant 0 <= j && j <= b.len()
        invariant out.len() == i + j
        invariant is_sorted(&out)
        invariant forall k in 0..out.len(). forall m in j..b.len(). out[k] <= b[m]
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Les invariants constituent le vrai travail. Chaque boucle porte les faits
inductifs nécessaires pour préserver à la fois `is_sorted(&out)` et
`out.len() == i + j` :
1. Les indices de boucle restent dans les bornes (`0 <= i <= a.len()`,
   `0 <= j <= b.len()`), et une fois la boucle principale terminée, au moins
   une entrée est épuisée (`i == a.len() || j == b.len()`).
2. La longueur de la sortie est égale à la somme des indices consommés
   (`out.len() == i + j`).
3. La sortie est triée jusqu'ici.
4. Chaque élément de la sortie est ≤ à chaque élément non encore consommé
   de `a` (et de `b` tant qu'il peut rester des éléments dans `b`).

Les deux boucles de queue doivent elles aussi préserver les invariants de
longueur et de borne supérieure — sans elles, le solveur ne peut ni décharger
`result.len() == a.len() + b.len()` ni prouver que chaque élément ajouté en
queue reste ≥ au maximum précédent de `out`.

## 6. Tests {#6-tests}

`verum test` découvre les fonctions de premier niveau `@test` et `@property`
dans les fichiers `.vr` situés sous `tests/`. Créez `tests/sorted_list_test.vr` :

```verum
// tests/sorted_list_test.vr
mount cog.sorted_list.{SortedList, is_sorted, empty, insert, merge};

@test
fn insert_preserves_sort() {
    let xs: SortedList<Int> = empty();
    let xs = insert(xs, 3);
    let xs = insert(xs, 1);
    let xs = insert(xs, 2);
    assert(is_sorted(&xs));
    assert_eq(xs, [1, 2, 3]);
}

@test
fn merge_produces_sorted() {
    let a: SortedList<Int> = [1, 3, 5];
    let b: SortedList<Int> = [2, 4, 6];
    let c = merge(a, b);
    assert_eq(c, [1, 2, 3, 4, 5, 6]);
}

@property
fn insert_preserves_sort_forall(raw: List<Int>, x: Int) {
    let xs: SortedList<Int> = raw.sorted();
    let ys = insert(xs.clone(), x);
    assert(is_sorted(&ys));
    assert_eq(ys.len(), xs.len() + 1);
}
```

Notez que `insert_preserves_sort_forall` génère une `List<Int>` ordinaire et
la trie avant d'appeler `insert`. L'exécuteur `@property` dérive
automatiquement des générateurs bornés pour les raffinements numériques `Int`
(tels que `Int{ it >= 0 && it <= 100 }`), tandis que les prédicats structurels
sur les collections comme `is_sorted(self)` se replient sur une génération sans
contrainte s'ils sont placés directement sur le paramètre — construire une
`SortedList<Int>` valide à partir d'une `List<Int>` générée garantit que chaque
cas échantillonné satisfait la précondition et se réduit proprement.

## 7. Exécution {#7-run}

Exécutez la vérification formelle avec `verum verify`, et exécutez les tests
unitaires et par propriétés avec `verum test` :

```bash
$ verum verify
Verification Report:
============================================================
  ✓ empty: Proved in 4.200ms
  ✓ singleton: Proved in 5.100ms
  ✓ insert: Proved in 42.800ms
  ✓ remove_at: Proved in 18.300ms
  ✓ merge: Proved in 115.600ms

Summary: 5 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations

$ verum test
running 3 tests (tier=aot, threads=2)
test sorted_list_test::insert_preserves_sort         ... ok
test sorted_list_test::merge_produces_sorted         ... ok
test sorted_list_test::insert_preserves_sort_forall  ... ok

test result: ok. 3 passed; 0 failed; 0 ignored; 3 total
```

Par défaut, `@property` exécute 256 cas générés (configurable via
`[test].proptest_cases` dans `verum.toml` ou `@property(runs = ...)`).

## Dépannage {#troubleshooting}

Si `merge` met plus de 5 s à vérifier, essayez :

- Passez à `@verify(thorough)` spécifiquement sur `merge` — cela met en
  concurrence les adaptateurs de solveur disponibles et la recherche de preuve par tactiques ; le raisonnement
  spécialisé par quantificateurs d'un adaptateur est souvent plus rapide sur les `forall` imbriqués.
- Séparez les invariants 4 et 5 en prédicats auxiliaires distincts qui
  nomment la propriété d'adjacence.
- Laissez le cache de preuves persister entre les exécutions (activé par défaut) pour que
  la première compilation lente ne se reproduise pas.

## Ce que vous avez appris {#what-you-learned}

- `SortedList<T>` comme raffinement de `List<T>`.
- Les prédicats réfléchis — les fonctions pures qui deviennent des définitions
  SMT.
- Les postconditions `where ensures`.
- Les invariants de boucle : **chaque** pas inductif doit être explicité.
- `decreases` pour la terminaison.
- Le solveur SMT prouve les invariants ; c'est vous qui les écrivez.

## Étape suivante {#next}

- **[Preuves](/fr/docs/verification/proofs)** — lorsque le SMT ne suffit pas,
  écrivez un terme de preuve.
- **[Routage SMT](/fr/docs/verification/smt-routing)** — comment les adaptateurs de solveur
  décident quoi acheminer.
- **[Motifs de raffinement](/fr/docs/cookbook/refinements)** — les idiomes
  courants.
