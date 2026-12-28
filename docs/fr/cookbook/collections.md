---
title: "Collections"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — idiomes et recettes pour chaque opération."
locale: "fr"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/fr/docs/cookbook/collections"
---

# Collections {#collections}

Les collections standard de Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — partagent une convention de nommage cohérente
fondée sur l'honnêteté sémantique. Les collections implémentent `IntoIterator`,
`Clone`, `Debug`, `Eq` et `Default`, et exposent des itérateurs `.iter()` /
`.iter_mut()`.

Pour la surface d'API normative de chaque type, voir
[`stdlib/collections`](/fr/docs/stdlib/collections).

## Construction {#constructing}

```verum
// Vide
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Littéral et constructeur explicite
let xs = [1, 2, 3, 4, 5];                    // littéral de liste
let ys = [0; 10];                             // 10 copies de 0
let zs = List.from([1, 2, 3]);               // constructeur explicite depuis un tableau

// Depuis un itérateur
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Constructeur avec capacité
let big: List<Int> = List.with_capacity(1024);

// Depuis un intervalle
let r: List<Int> = (0..100).collect();
```

De même pour `Map`, `Set`, etc. :

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Accès {#access}

Les formes d'appel ci-dessous sont des extraits de référence d'API, pas des programmes autonomes.

```verum
xs[0]                                // panique hors limites
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // panique si absent
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Préférez `.get` à `[]` lorsque l'indice ou la clé peut être absent — `.get`
renvoie `Maybe` et court-circuite élégamment avec `?`.

### Valeurs de Map et accès mutable {#map-values-and-mutable-access}

`get` prend sa clé par valeur. Son résultat `Maybe<V>` n'est pas un emprunt du
stockage de la table, bien que des références à l'intérieur de `V` puissent encore aliaser d'autres
objets. `get_mut` prend une clé empruntée et renvoie une référence mutable
vers l'emplacement de la valeur existante. Gardez cet emprunt dans la durée de vie de la table
et terminez-le avant les insertions, suppressions, vidages, changements de capacité ou
autre reconstruction de la table. La syntaxe d'emprunt ne garantit pas que toute
référence invalidée soit détectée.

L'exemple complet ci-dessous met en contraste une valeur scalaire renvoyée par `get`
avec une écriture via `get_mut`. Il s'exécute sous l'interpréteur ; la compilation native AOT
et d'autres opérations sur Map ont des
[limites de prise en charge](/fr/docs/stdlib/collections#map-support) distinctes.

```verum
mount core.collections.map.Map;
mount core.base.maybe.Maybe;

fn main() {
    let mut counts: Map<Text, Int> = Map.new();
    counts.insert("apple", 3);
    let before = counts.get("apple").unwrap();
    assert(counts.get("pear") is Maybe.None);
    assert(counts.get_mut(&"pear") is Maybe.None);

    match counts.get_mut(&"apple") {
        Maybe.Some(value) => { *value = *value + 1; },
        Maybe.None => panic("missing key"),
    }

    assert_eq(before, 3);
    assert_eq(counts.get("apple").unwrap(), 4);
    print("map-access: ok");
}
```

```text
map-access: ok
```

## Mutation {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1) ; réordonne

map.insert(key, value) -> Maybe<V>  // renvoie l'ancienne valeur
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true si nouvellement inséré
set.remove(value) -> Bool           // true s'il était présent
```

## L'API entry {#the-entry-api}

L'**API entry** est la forme déclarée par la bibliothèque standard pour
« insérer ou mettre à jour » :

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Une seule recherche au lieu de la chorégraphie `.contains_key + .get + .insert`.

:::warning

**Limitation connue :** l'API entry de l'interpréteur est incomplète.
Elle peut échouer aussi bien sur des tables remplies que sur des tables vides. L'interpréteur
maintient une représentation d'entrée `Map` distincte que les méthodes source telles
que `entry`, `get_key_value` et `remove_entry` ne peuvent pas lire de manière fiable.
Les extraits `entry` ici décrivent l'API déclarée ; ce ne sont pas des recettes
prises en charge. Voir [Prise en charge de Map](/fr/docs/stdlib/collections#map-support) pour la
frontière actuelle des backends.

Les opérations de base de recherche et de mise à jour sont gérées par le chemin
d'exécution de l'interpréteur ; la réussite d'une recherche ne valide pas l'API entry.

Utilisez une recherche explicite suivie d'une insertion :

```verum
mount core.collections.{Map, List};

fn main() {
    let words: List<Text> = List.from([ "a", "b", "a" ]);
    let mut counts: Map<Text, Int> = Map.new();
    for word in words.iter() {
        let n = counts.get_or(word.clone(), 0);
        counts.insert(word.clone(), n + 1);
    }
    print(f"a={counts.get_or(\"a\", 0)} b={counts.get_or(\"b\", 0)}");
}
```

```text
a=2 b=1
```

Cela coûte une seconde recherche et évite l'API entry incomplète.

:::

```verum
// Or-insert, or-insert-with, or-default :
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify :
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Filtrage par motif sur l'entrée :
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Itération {#iteration}

Chaque collection est itérable :

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - T possédé (consomme xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // (K, V) possédés (consomme map)
```

Pour Map, `iter_mut` et `values_mut` produisent des valeurs empruntées, tandis que
`drain` supprime les entrées et produit des paires `(K, V)` possédées. Terminez les itérateurs
et les emprunts en cours avant de modifier la structure de la table. Voir
[Prise en charge de Map](/fr/docs/stdlib/collections#map-support) pour les limites des itérateurs.

### Pile de combinateurs {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Le regroupement est une méthode sur `List`, pas un adaptateur d'itérateur : il n'y a
// pas de `into_group_map`. `group_by` renvoie directement une `Map<K, List<T>>`,
// donc un comptage est `len()` sur chaque groupe.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Comptage {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Cela utilise l'API entry, et comporte donc la même limitation de l'interpréteur que
[L'API entry](#the-entry-api) ci-dessus ; utilisez plutôt `get_or` + `insert` à l'intérieur
du `fold`.

Ou avec une compréhension :

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Voir [language/comprehensions](/fr/docs/language/comprehensions).)

## Regroupement {#grouping}

```verum
// `List.group_by(&self, key_fn)` — sur la liste elle-même, et elle renvoie
// déjà la table. `into_group_map_by` n'existe pas.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` contient deux fonctions libres `group_by` en plus de la
méthode, et elles diffèrent par ce qu'elles renvoient : celle de `map.vr` prend
un itérateur et renvoie `Map<K, List<T>>`, tandis que celle de `list.vr` prend une
`&List` et renvoie `List<(K, List<T>)>` — une liste d'association, pas une
table. Choisissez selon le type de retour voulu.

Ou manuellement :

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Même limitation que [L'API entry](#the-entry-api). Lisez le groupe avec `get_or`, ajoutez avec `push`, puis réinsérez-le avec `insert`.

## Tri {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // stable, en place
xs.sort_unstable();                   // plus rapide, non stable
xs.sort_by(|a, b| a.cmp(b));          // comparateur personnalisé
xs.sort_by_key(|x| key(x));           // T → K

// Produire une nouvelle liste triée :
let ys = xs.sorted();                 // clone + tri

// BTreeMap/BTreeSet sont déjà ordonnés — itérez dans l'ordre des clés.
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

Pour les K plus grands éléments, `BinaryHeap` est en O(n log k), et non en O(n log n) :

```verum
// `BinaryHeap` fournit déjà `top_k` et `bottom_k` ; voici la forme
// qu'elles ont, conservée parce que l'écrire montre l'enveloppe `Reverse`.
// Utilisez `heap.top_k(k)` dans du code réel.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` transforme un tas max en un tas min. `BinaryHeap` (max par
défaut) + `Reverse` est l'idiome pour le top-K.

## Déduplication {#deduplication}

```verum
// Préserve l'ordre de première apparition :
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Éléments uniques non ordonnés (un Set par hachage ne préserve pas l'ordre) :
let unique: Set<Int> = xs.iter().cloned().collect();

// Ordre trié :
xs.sort();
xs.dedup();                           // supprime les doublons consécutifs

// Par clé :
xs.dedup_by_key(|x| x.id);
```

## Fenêtres glissantes et tronçons {#sliding-windows-and-chunks}

Sur `List<T>`, `windows` et `chunks` renvoient une `List<List<T>>` évaluée immédiatement
(exigeant `T: Clone`). Sur les tranches (`&[T]`), elles renvoient des itérateurs paresseux `Windows<T>`
et `Chunks<T>` produisant des `&[T]` :

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Opérations ensemblistes {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Toutes les quatre renvoient un `Set<T>` directement — construit immédiatement, pas une vue paresseuse.
// Il n'y a pas d'itérateur ici sur lequel appeler `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — tête et queue {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // rotation
d.rotate_right(3);
```

## BTreeMap — table ordonnée {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Tranche bornée via itération ordonnée (BTreeMap.range attend RangeBounds<K>,
// que les types Range intégrés n'implémentent pas encore) :
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 et 2
}
```

Utilisez `BTreeMap` lorsque vous avez besoin d'une **itération ordonnée** ou d'un
parcours trié par clé (`first_key_value`, `last_key_value`, `keys`, `values`).
`Map` (par hachage) est plus rapide pour une simple recherche par clé mais ne
maintient pas d'ordre.

## Capacité et réallocation {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // garantit de la place pour 500 de plus
xs.shrink_to_fit();                   // réduit l'excédent inutilisé
xs.shrink_to(100);                    // réduit jusqu'à au moins 100

let cap = xs.capacity();
let n = xs.len();
```

Pré-allouer évite le surcoût de rehachage ou de réagrandissement lorsque vous connaissez la
taille finale.

## Notes sur la disposition mémoire {#memory-layout-notes}

Conformément à l'[honnêteté sémantique](/fr/docs/foundations/semantic-honesty) :

- `List<T>` peut être un tampon contigu, un tampon circulaire ou une corde (rope) —
  choisi par optimisation guidée par profilage. Ne comptez pas sur une
  disposition particulière.
- `Map<K, V>` peut être une Swiss-table, un B-tree ou un hachage parfait.
- `Set<T>` est `Map<T, ()>` sous le capot.
- `Deque<T>` et `BinaryHeap<T>` s'engagent sur leur implémentation par
  leur nom.

La clause `with [...]` effectue une atténuation de **capacités** — elle restreint ce à quoi
une valeur peut servir (`Read`, `Write`, `Network`, `FileSystem`, ou une
capacité que vous nommez vous-même), et non la façon dont elle est disposée en mémoire :

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Pour une disposition **spécifique**, il n'existe aucun réglage sur les types sémantiques. Utilisez une
[construction de tampon d'octets compacté](../language/types.md#byte-buffers-and-ffi)
pour la FFI orientée octets : un type tel que `[Byte; 64]` seul n'établit pas
la disposition en stockage d'une valeur renvoyée arbitraire. `@repr(C)` fige l'ordre des
champs d'un enregistrement pour la FFI. La
[conversion de retour tableau vers liste](../language/types.md#returning-an-array-as-a-list)
prise en charge alloue le stockage de la liste et copie les éléments ; son résultat n'est pas une promesse
d'octets bruts contigus.

## Pièges courants {#pitfalls}

### `xs.remove(i)` est en O(n) {#xs-remove-i-is-o-n}

Décale tous les éléments suivants. Pour une suppression en O(1) qui ne préserve pas
l'ordre, utilisez `.swap_remove(i)`.

### `map[key]` panique si la clé est absente {#map-key-panics-on-missing}

Utilisez `.get(key)` et `match`/`?` plutôt que `map[key]` en code de
production.

### Invalidation d'itérateurs {#iterator-invalidation}

Muter une `List`/`Map` invalide les emprunts qui y pointent :

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // ERREUR DE COMPILATION : &xs actif
```

Sortez l'emprunt de la portée, ou restructurez.

### Ne faites pas `clone()` sur une collection pour la lire {#don-t-clone-a-collection-to-read}

```verum
// Incorrect — clone l'ensemble :
for x in xs.clone() { ... }

// Correct :
for x in &xs { ... }
```

## Voir aussi {#see-also}

- **[`stdlib/collections`](/fr/docs/stdlib/collections)** — référence d'API
  normative.
- **[`stdlib/base`](/fr/docs/stdlib/base)** — `Iterator`, adaptateurs.
- **[language/types](/fr/docs/language/types)** — types de collections dans
  la grammaire des types.
- **[Compréhensions](/fr/docs/language/comprehensions)** — compréhensions de
  liste/table/ensemble.
- **[Généricité](/fr/docs/language/generics)** — paramétrisation sur les
  types d'éléments des collections.
