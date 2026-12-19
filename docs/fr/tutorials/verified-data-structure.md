---
sidebar_position: 3
title: Une structure de données vérifiée
description: "Implémenter une liste triée — et prouver l'invariant de tri par SMT."
locale: "fr"
canonicalId: "tutorials/verified-data-structure"
canonicalSha256: "7f5ff687dc614634"
slug: "/fr/docs/tutorials/verified-data-structure"
---

# Une structure de données vérifiée {#a-verified-data-structure}

**Durée : 60 minutes. Prérequis : [Types de raffinement](/fr/docs/language/refinement-types),
[Vérification graduelle](/fr/docs/verification/gradual-verification).**

Nous allons construire `SortedList<T>` — une liste dont le système de types garantit
qu'elle est triée. Le compilateur prouve que chaque mutation préserve l'invariant.

## 1. Le type {#1-the-type}

`src/sorted_list.vr` :

```verum
mount core.collections.List;

/// Une liste triée typée par raffinement : chaque opération préserve
/// `xs[i] <= xs[i+1]`.
pub type SortedList<T: Ord> is List<T> { is_sorted(self) };

/// Le prédicat nommé — réflexible dans le solveur SMT.
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}
```

À ce stade, `SortedList<T>` est un raffinement de `List<T>` — le
compilateur exige que toute valeur de ce type satisfasse `is_sorted`.

## 2. Construction {#2-construction}

```verum
fn empty<T: Ord>() -> SortedList<T>
    where ensures is_sorted(result)
{
    // Vrai par vacuité : une liste vide n'a aucune paire adjacente.
    List.new()
}

fn singleton<T: Ord>(x: T) -> SortedList<T>
    where ensures is_sorted(result)
{
    [x]
}
```

Le compilateur vérifie les deux clauses `ensures`. Les quantificateurs vacueux
se déchargent immédiatement — la première preuve prend environ 8 ms au solveur.

## 3. Insertion {#3-insertion}

Le cas difficile. Nous devons prouver que l'insertion à la bonne
position préserve le tri.

```verum
@verify(formal)
fn insert<T: Ord>(xs: SortedList<T>, x: T) -> SortedList<T>
    where ensures is_sorted(result),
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
fn remove_at<T: Ord>(xs: SortedList<T>, index: Int { 0 <= self && self < xs.len() })
    -> (SortedList<T>, T)
    where ensures is_sorted(result.0),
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
fn merge<T: Ord>(a: SortedList<T>, b: SortedList<T>) -> SortedList<T>
    where ensures is_sorted(result),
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
        invariant is_sorted(&out)
        decreases a.len() - i
    {
        out.push(a[i]);
        i += 1;
    }
    while j < b.len()
        invariant is_sorted(&out)
        decreases b.len() - j
    {
        out.push(b[j]);
        j += 1;
    }
    out
}
```

Les invariants constituent le vrai travail. Chaque ligne encode :
1. Les indices de boucle sont dans les bornes.
2. La longueur de la sortie est la somme des indices consommés.
3. La sortie est triée jusqu'ici.
4. Chaque élément de la sortie est ≤ à chaque élément non encore consommé
   de `a`.
5. De même pour `b`.

Avec ces cinq invariants, le solveur peut décharger la postcondition.
Sans (4) et (5), il ne le peut pas — l'ajout du dernier élément laisserait
une adjacence non prouvée.

## 6. Tests {#6-tests}

```verum
@cfg(test)
module tests {
    mount .super.*;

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
    fn insert_preserves_sort_forall(xs: SortedList<Int>, x: Int) {
        let ys = insert(xs.clone(), x);
        assert(is_sorted(&ys));
        assert_eq(ys.len(), xs.len() + 1);
    }
}
```

Les tests par propriétés sont particulièrement précieux pour le code typé par raffinement —
ils valident les preuves du solveur face à des entrées aléatoires.

## 7. Exécution {#7-run}

```bash
$ verum test
   [verify] SortedList.insert      ✓ (formal/smt-backend,  14 ms)
   [verify] SortedList.remove_at   ✓ (formal/smt-backend,   9 ms)
   [verify] SortedList.merge       ✓ (formal/smt-backend, 210 ms)
   test tests.insert_preserves_sort          ... ok
   test tests.merge_produces_sorted          ... ok
   test tests.insert_preserves_sort_forall   ... ok (100 cases)
   all 3 tests passed
```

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
