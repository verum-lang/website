---
title: Itérateurs
description: Le protocole Iterator, les adaptateurs paresseux, les terminateurs et les règles de références qui déterminent le nombre d’étoiles dont un paramètre de fermeture a besoin.
locale: "fr"
canonicalId: "language/iterators"
canonicalSha256: "25e2ddc420b9b2d3"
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

Tout le reste de cette page — une trentaine d’adaptateurs, une vingtaine de
terminateurs, les boucles `for`, les compréhensions — repose sur cette unique
méthode. Un type qui l’implémente obtient toute la surface gratuitement grâce
aux méthodes par défaut du protocole.

## En obtenir un {#getting-one}

`iter()` sur une collection produit un itérateur qui **emprunte** :

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // produit &Int — xs reste intacte
```

Cela importe plus qu’il n’y paraît au premier abord, et la section sur les
[références](#references-and-how-many-stars) ci-dessous est celle à lire si une
fermeture refuse un jour de passer le contrôle de types.

## Adaptateurs paresseux vs méthodes gloutonnes {#lazy-adapters-vs-eager-methods}

Verum vous offre les deux, et la différence est visible dans le type :

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — rien n’est encore calculé
let b = xs.map(|x| x + 1);          // List<Int>   — calculée, allouée
```

`xs.iter().map(f)` construit un petit enregistrement contenant l’itérateur
source et la fermeture. Aucun élément n’a été touché. `xs.map(f)` parcourt
la liste immédiatement et en renvoie une nouvelle.

Optez pour la forme paresseuse lorsque vous allez chaîner — elle fusionne
toute la chaîne en un seul passage et n’alloue rien entre-temps :

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // un seul passage, aucune List intermédiaire
```

Optez pour la forme gloutonne lorsque vous voulez le conteneur lui-même et
qu’il n’y a aucune chaîne à fusionner. `xs.map(f)` l’exprime clairement et
évite l’adaptateur.

Une chaîne ne fait rien tant qu’un **terminateur** ne demande pas une valeur.
`count`, `sum`, `fold`, `collect`, `any`, `for` — voilà ce qui l’entraîne.
Sans l’un d’eux, la chaîne n’est qu’une valeur posée dans une variable.

## Les références, et combien d’étoiles {#references-and-how-many-stars}

`iter()` produit `&T`, donc `Self.Item` vaut `&Int` pour une `List<Int>`. Deux
règles en découlent, et ensemble elles expliquent chaque `*` que vous écrirez :

**L’arithmétique voit à travers une référence.** Une fermeture prenant
`Self.Item` reçoit `&Int`, et l’arithmétique lit la valeur :

```verum
xs.iter().map(|x| x + 1)      // x est &Int ; x + 1 vaut 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Les prédicats prennent une référence vers l’élément**, un niveau plus
profond. `filter`, `any`, `all`, `find` et `position` sont déclarés
`fn(&Self.Item) -> Bool`, donc leur paramètre est `&&Int` et une comparaison
a besoin des deux étoiles :

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | pas *n, pas n |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

La règle à retenir : **les fermetures de transformation prennent l’élément, les
fermetures de prédicat prennent une référence vers celui-ci.** Si une
comparaison se plaint, ajoutez une étoile ; si elle se plaint encore, vous êtes
du côté transformation et vous devez en retirer une.

Un `*` explicite est toujours autorisé là où la valeur est attendue, et vaut
la peine d’être écrit lorsque l’expression est dense :

```verum
xs.iter().map(|x| *x * *x)    // identique à |x| x * x, plus facile à lire
```

**L’affichage voit également à travers une référence.** Extraire l’élément
d’un `match` lie un `&Int`, et tant la chaîne f-string qu’un `*` explicite
lisent la valeur plutôt que l’adresse derrière elle :

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

Il en va de même pour un élément de type enregistrement : `p.x` sur un
`&Point` lié lit le champ, aucune étoile requise.

## Adaptateurs {#adapters}

Chacun renvoie un nouvel itérateur paresseux. Tous se composent entre eux et
avec n’importe quel terminateur.

| Adaptateur | Produit |
|---|---|
| `map(f)` | `f` appliquée à chaque élément |
| `filter(p)` | les éléments où `p` est vrai — `p` prend `&Item` |
| `filter_map(f)` | les éléments où `f` a renvoyé `Some` |
| `take(n)` | les `n` premiers |
| `skip(n)` | tout après les `n` premiers |
| `take_while(p)` | les éléments jusqu’au premier échec de `p` |
| `skip_while(p)` | les éléments à partir du premier échec de `p` |
| `step_by(n)` | un élément sur `n` |
| `enumerate()` | des paires `(index, item)` |
| `zip(other)` | des paires, en s’arrêtant sur le plus court |
| `chain(other)` | cet itérateur, puis l’autre |
| `rev()` | à rebours — requiert `DoubleEndedIterator` |
| `peekable()` | ajoute `peek()`, qui consulte sans consommer |
| `inspect(f)` | les éléments inchangés, en appelant `f` sur chacun |
| `dedup()` | les éléments avec doublons consécutifs supprimés |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // min des deux longueurs
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminateurs {#terminators}

Chacun consomme l’itérateur et produit une valeur.

| Terminateur | Renvoie |
|---|---|
| `count()` | le nombre d’éléments |
| `sum()` / `product()` | le total |
| `fold(init, f)` | `f` repliée à gauche sur les éléments |
| `reduce(f)` | comme `fold`, amorcée avec le premier élément — `Maybe` |
| `collect()` | un conteneur ; annotez la liaison ou écrivez `collect<List<Int>>()` |
| `any(p)` / `all(p)` | `Bool`, avec évaluation paresseuse (court-circuit) |
| `find(p)` / `position(p)` | la première correspondance / son indice — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | deux conteneurs — les éléments où `p` est vrai, puis le reste |
| `for_each(f)` | rien ; appelle `f` sur chaque élément |

`collect` a besoin de savoir quoi construire. Soit vous annotez la liaison,
soit vous le précisez à l’appel :

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

`partition` suit la même règle — ses deux conteneurs résultats sont nommés
par l’annotation de la liaison :

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Boucles for {#for-loops}

Une boucle `for` lie chaque élément avec son type `Item` déclaré. Pour une
collection, `IntoIterator.IntoIter` nomme l’itérateur qui produit ces
éléments. Dans du code générique, l’appelant doit établir les bornes sur
l’implémentation sélectionnée. Par exemple, itérer sur un `BTreeMapIter<K, V>`
requiert `K: Ord` et produit `(&K, &V)`.

Une boucle sur une tranche partagée `&[T]` produit `&T` pointant dans le
stockage d’origine. Une boucle sur `&mut [T]` donne un accès en écriture à
chaque emplacement via `&mut T`. Quitter la boucle prématurément conserve
chaque élément dans son propriétaire. Si un emplacement contient lui-même une
référence, une boucle partagée emprunte cet emplacement comme `&&T`.

Pour une liste d’entiers, l’itérateur prend en charge l’arithmétique sur les
éléments.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Écrire le vôtre {#writing-your-own}

Implémentez `next` et le reste de la surface suit :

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

Un type qui peut également être parcouru à rebours implémente
`DoubleEndedIterator`, qui `extends Iterator` et ajoute `next_back`. C’est ce
que requiert `rev()`.

## Limitation actuelle {#current-limitation}

`rev()` appliqué **après** un adaptateur ne conserve pas actuellement la
transformation de l’adaptateur :

```verum
xs.iter().map(|x| x + 1).rev()   // produit 17, 15, 10 — le map est perdu
```

`rev()` sur un itérateur non adapté est correct :

```verum
xs.iter().rev().collect<List<Int>>()          // [17, 15, 10]
```

La même forme affecte tout `DoubleEndedIterator` écrit par l’utilisateur dont
`next_back` chaîne une méthode sur le `next_back()` de l’itérateur interne.
Lier le résultat intermédiaire à une variable locale annotée constitue un
contournement fiable :

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```
