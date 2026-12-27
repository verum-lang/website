---
sidebar_position: 24
title: Itérateurs
description: "Le protocole Iterator, les adaptateurs paresseux, les terminateurs et les règles de références qui déterminent le nombre d'étoiles requis par un paramètre de fermeture."
locale: "fr"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/fr/docs/language/iterators"
---

# Itérateurs {#iterators}

Un itérateur est tout type qui répond à `next` :

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Tout le reste de cette page — adaptateurs, terminateurs, boucles `for`, compréhensions — repose sur cette unique méthode. Un type qui l’implémente hérite gratuitement de toute cette surface grâce aux méthodes par défaut du protocole.

## Démarrage rapide {#quick-start}

Pilotez un pas-à-pas à état produisant des `Maybe` avec `while let`, ainsi
qu’une boucle `for` par emprunt sur `&List<Int>` :

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## En obtenir un {#getting-one}

`iter()` sur une collection produit un itérateur qui **emprunte** :

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // yields &Int — xs is untouched
```

Cela compte plus qu’il n’y paraît au premier abord, et la section sur les [références](#references-and-how-many-stars) ci-dessous est celle à consulter en priorité si une fermeture échoue à la vérification de types.

## Adaptateurs paresseux vs méthodes immédiates {#lazy-adapters-vs-eager-methods}

Verum propose les deux, et la différence se voit dans le type :

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nothing computed yet
let b = xs.map(|x| x + 1);          // List<Int>   — computed, allocated
```

`xs.iter().map(f)` construit un petit enregistrement contenant l’itérateur source et la fermeture. Aucun élément n’a encore été parcouru. `xs.map(f)` parcourt immédiatement la liste et en renvoie une nouvelle.

Choisissez la forme paresseuse lorsque vous chaînez des opérations — elle fusionne toute la chaîne en une seule passe sans allocation intermédiaire :

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // one pass, no intermediate List
```

Choisissez la forme immédiate lorsque vous voulez le conteneur lui-même sans chaîne à fusionner. `xs.map(f)` l’exprime clairement et évite l’adaptateur.

Une chaîne ne fait rien tant qu’un **terminateur** ne demande pas de valeur. `count`, `sum`, `fold`, `collect`, `any`, `for` — ce sont eux qui l’exécutent. Sans terminateur, la chaîne reste simplement une valeur stockée dans une variable.

## Références et nombre d’étoiles {#references-and-how-many-stars}

`iter()` produit `&T`, donc `Self.Item` est `&Int` pour un `List<Int>`. Deux règles en découlent et expliquent ensemble chaque `*` que vous écrirez :

**L’arithmétique traverse les références.** Une fermeture qui reçoit `Self.Item` obtient `&Int`, et les opérateurs arithmétiques lisent la valeur :

```verum
xs.iter().map(|x| x + 1)      // x is &Int; x + 1 is 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Les prédicats reçoivent une référence vers l’élément**, un niveau plus profond. `filter`, `any`, `all`, `find` et `position` sont déclarés `fn(&Self.Item) -> Bool`. Appelés directement sur `xs.iter()`, `Self.Item` vaut `&Int`, donc leur paramètre est `&&Int` et une comparaison demande les deux étoiles (en revanche, après `.map(|x| x + 1)`, `Self.Item` est un `Int` possédé, donc `.filter(|x| *x > 12)` n’a besoin que d’une seule étoile) :

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | pas `*n`, pas `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

La règle à retenir : **les fermetures de transformation prennent l’élément, les fermetures de prédicat prennent une référence dessus.** Si une comparaison échoue, ajoutez une étoile ; si elle échoue encore, vous êtes côté transformation et devez en retirer une.

Un `*` explicite est toujours autorisé lorsqu’on veut la valeur, et améliore la lisibilité dans les expressions denses :

```verum
xs.iter().map(|x| *x * *x)    // same as |x| x * x, easier to read
```

**L’affichage traverse également les références.** Extraire l’élément dans un `match` lie un `&Int`, et la chaîne formatée comme un `*` explicite lisent la valeur plutôt que son adresse :

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Il en va de même pour un enregistrement : `p.x` sur un `&Point` lit le champ sans aucune étoile.

## Adaptateurs {#adapters}

Chacun renvoie un nouvel itérateur paresseux. Tous se composent entre eux et avec n’importe quel terminateur.

| Adaptateur | Produit |
|---|---|
| `map(f)` | `f` appliqué à chaque élément |
| `filter(p)` | éléments où `p` est vrai — `p` prend `&Item` |
| `filter_map(f)` | éléments où `f` a renvoyé `Maybe.Some` |
| `flat_map(f)` / `flatten()` | chaque élément transformé en itérateur puis aplati |
| `take(n)` | les `n` premiers éléments |
| `skip(n)` | tout ce qui suit les `n` premiers |
| `take_while(p)` | éléments jusqu’au premier échec de `p` |
| `skip_while(p)` | éléments à partir du premier échec de `p` |
| `step_by(n)` | un élément sur `n` |
| `enumerate()` | paires `(index, item)` |
| `zip(other)` | paires, s’arrêtant au plus court |
| `chain(other)` | cet itérateur, puis l’autre |
| `rev()` | à rebours — nécessite `DoubleEndedIterator` |
| `peekable()` | ajoute `peek()` / `peek_mut()` pour consulter sans consommer |
| `inspect(f)` | éléments inchangés, en appelant `f` sur chacun |
| `dedup()` | éléments avec doublons consécutifs fusionnés |
| `copied()` / `cloned()` | valeurs possédées depuis un itérateur sur `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min of the two lengths
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminateurs {#terminators}

Chacun consomme l’itérateur et produit une valeur.

| Terminateur | Renvoie |
|---|---|
| `count()` | le nombre d’éléments (`Int`) |
| `sum()` / `product()` | le total (`Self.Item`, sans argument de type ; également `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | `f` replié à gauche sur les éléments |
| `reduce(f)` | comme `fold`, amorcé avec le premier élément — `Maybe<Self.Item>` |
| `collect()` | un conteneur implémentant `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, avec court-circuit |
| `find(p)` / `position(p)` | la première correspondance / son indice — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | deux conteneurs — éléments vérifiant `p`, puis le reste |
| `for_each(f)` | rien ; appelle `f` sur chaque élément |

`collect` doit savoir quel conteneur construire. Annotez la liaison (`let doubled: List<Int> = ...collect();`) ou indiquez le type du conteneur à l’appel dans une expression telle que `print(...)` :

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` suit la même règle — ses deux conteneurs de résultat sont nommés par l’annotation de la liaison :

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Boucles `for` {#for-loops}

Une boucle `for` lie chaque élément selon son type `Item` déclaré. Pour une collection, `IntoIterator.IntoIter` désigne l’itérateur qui produit ces éléments. En code générique, l’appelant doit satisfaire les bornes de l’implémentation choisie. Par exemple, itérer sur `BTreeMapIter<K, V>` exige `K: Ord` et produit `(&K, &V)`.

Une boucle sur une tranche partagée `&[T]` produit des `&T` pointant vers le stockage d’origine. Une boucle sur `&mut [T]` donne un accès en écriture à chaque emplacement via `&mut T`. Quitter la boucle prématurément conserve tous les éléments chez leur propriétaire. Si un emplacement contient lui-même une référence, une boucle partagée l’emprunte comme `&&T`.

Pour une liste d’entiers, l’itérateur autorise l’arithmétique directement sur les éléments.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Écrire son propre itérateur {#writing-your-own}

Implémentez `next`, et toute la surface suit automatiquement :

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Un type pouvant également être parcouru par la fin implémente `DoubleEndedIterator`, qui étend `Iterator` (`extends Iterator`) et ajoute `next_back`. C’est ce qu’exige `rev()`.

## Limitation actuelle {#current-limitation}

`rev()` appliqué **après** un adaptateur ne propage actuellement pas la transformation de cet adaptateur :

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — map is lost
```

`rev()` sur un itérateur non adapté (ou appliqué **avant** `map`) fonctionne comme attendu :

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

La même forme touche tout `DoubleEndedIterator` écrit par l’utilisateur dont `next_back` chaîne une méthode directement sur `self.iter.next_back()`. Lier le résultat intermédiaire à une variable locale annotée constitue un contournement fiable :

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Voir aussi {#see-also}

- **[Compréhensions](/fr/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` et `gen{...}`.
- **[Fonctions génératrices](/fr/docs/language/functions#generator-functions)** — `fn*` et `async fn*` avec `yield`.
- **[`core.collections`](/fr/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` et méthodes d’itérateurs des collections.
