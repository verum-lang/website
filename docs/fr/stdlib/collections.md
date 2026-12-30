---
sidebar_position: 2
title: collections
description: List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — toutes les collections sémantiquement honnêtes.
status: partial
status_detail: "Les suites de conformité dans l’interpréteur couvrent les 21 sous-modules de core.collections : LruCache (complete) et List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind et Graph (partial) ; la parité AOT native est suivie séparément."
locale: "fr"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/fr/docs/stdlib/collections"
---

# `core.collections` — Listes, tables, ensembles, files doubles {#core-collections-lists-maps-sets-deques}

Des structures de données sémantiquement honnêtes réparties sur deux anneaux de dépendances dans `core/rings.toml` :
`collections.{list, map, set, slice}` résident dans l’**Anneau 0 (`primitive`)** (`List`, `Map` et `Set` étant réexportés automatiquement par `core.prelude`), tandis que le module chapeau `core.collections` et toutes les structures restantes (files doubles, multi-ensembles, tas, arbres B, caches, esquisses probabilistes, tries, graphes, forêts d’ensembles disjoints et échantillonnage pondéré) résident dans l’**Anneau 2 (`data`)**.

### Choisir un conteneur {#choosing-a-container}

| Conteneur | Ordre | Recherche | Insertion / Empilement | Cas d’usage idéal |
|---|---|---|---|---|
| `List<T>` | Insertion / index | `O(1)` par index | `O(1)` amorti en fin | Séquence dynamique par défaut (`core.prelude`) |
| `Deque<T>` | Insertion / anneau | `O(1)` par index | `O(1)` aux deux extrémités | Files FIFO, fenêtres glissantes, listes de travail |
| `Map<K, V>` | Non ordonné (hachage) | `O(1)` moy. | `O(1)` moy. | Recherche clé-valeur rapide (`core.prelude`) |
| `BTreeMap<K, V>` | Trié par `K: Ord` | `O(log n)` | `O(log n)` | Parcours par intervalles, itération triée déterministe |
| `Set<T>` | Non ordonné (hachage) | `O(1)` moy. | `O(1)` moy. | Déduplication et tests d’appartenance (`core.prelude`) |
| `BTreeSet<T>` | Trié par `T: Ord` | `O(log n)` | `O(log n)` | Ensembles uniques ordonnés et requêtes min/max |
| `BinaryHeap<T>` | Tas max (`Reverse<T>` pour min) | `O(1)` sommet | `O(log n)` | Files de priorité, ordonnanceurs, Dijkstra |
| `LruCache<K, V>` | Ordre de récence | `O(1)` | `O(1)` avec éviction | Caches bornés à capacité fixe |

## Démarrage rapide {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map et Set sont disponibles via core.prelude ; importez explicitement les autres structures.
    let mut scores: Map<Text, Int> = Map.new();
    scores.insert("alice".clone(), 95);
    assert_eq(scores.get(&"alice".clone()), Maybe.Some(95));

    let mut queue: Deque<Int> = Deque.new();
    queue.push_back(10);
    queue.push_back(20);
    assert_eq(queue.pop_front(), Maybe.Some(10));

    let mut heap: BinaryHeap<Int> = BinaryHeap.from_list([3, 9, 1]);
    assert_eq(heap.pop(), Maybe.Some(9));
}
```

### Aide-mémoire des imports — réexportations à la racine vs sous-modules {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` réexporte les conteneurs principaux et plusieurs esquisses à la racine `core.collections`, tandis que les structures spécialisées doivent être importées depuis leur sous-module de définition :

| Surface d’importation | Éléments disponibles |
|---|---|
| `core.prelude` *(automatique)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(réexportations à la racine)* | `List` (+ itérateurs, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, itérateurs, `map`), `Set` (+ itérateurs, `set`), `Multiset` (+ itérateurs), `Deque` (+ itérateurs, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ entrées, itérateurs, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, constantes `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Importation de sous-module requise** *(non réexportés à la racine)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Statut des modules {#module-status}

Chaque module `core.collections.*` porte un statut de conformité explicite afin que vous sachiez ce que chaque module couvre dans la suite de conformité. Le statut correspond à la table de vérité sur la surface d’API du module telle qu’elle est exercée par `core-tests/collections/<module>/` sous `verum test --interp` (interpréteur VBC (Verum Bytecode) de Niveau 0) et `verum test --aot` (LLVM AOT de Niveau 1).

:::note{title="Couverture des backends"}

Les statuts des modules enregistrent la couverture de conformité, et non une garantie que toutes les opérations de collection concordent entre l’interpréteur et l’exécution native. Les audits par module couvrent des sous-ensembles différents ; référez-vous aux limitations propres à chaque API et à chaque backend pour choisir un mode d’exécution.

**Limitation connue :** l’allocation native de `List<Byte>` peut renvoyer un descripteur invalide sur le chemin de rétrécissement puis de ré-agrandissement. Ne comptez pas sur le redimensionnement natif de listes d’octets en production tant que ce chemin n’est pas vérifié. Les vérifications de rétrécissement, d’ajout (`push`), de réservation (`reserve`) et de préservation des valeurs pour les `List<Byte>` et `List<Int>` vides et non vides réussissent sous l’interpréteur. Ces résultats couvrent ces opérations, pas l’ensemble des méthodes de `List` ni d’une autre collection.

:::

| Statut | Signification |
|---|---|
| **complete** | Tout ce que **stable** exige, plus le niveau de couverture fixé par l’inventaire de conformité pour sa note maximale : lois algébriques vérifiées par des tests basés sur les propriétés, intégration inter-bibliothèque standard vérifiée, et constats d’audit du module intégrés ou orientés. L’achèvement requiert également des vérifications de bout en bout dans l’interpréteur et le backend AOT natif ; **stable** seul n’implique pas cela. |
| **stable** | La suite couverte réussit sous l’interpréteur. La couverture native doit être indiquée séparément ; ce statut n’établit pas de parité entre backends. Voir la [convention de statut partagée](./status-convention.md#status-keywords). |
| **partial** | Seul un sous-ensemble de l’API dispose d’une couverture de conformité. Consultez les limitations propres au backend avant de l’utiliser ; un test qui réussit ou qui n’est pas ignoré ne constitue pas à lui seul une garantie de sûreté en production. |
| **regression-only** | Le module est bloqué par des défauts en amont dans la bibliothèque standard ou au niveau du langage. Les tests d’API publique restent désactivés ; seules des régressions marquées `@ignore` figent les formes de défauts. Ne pas utiliser en production. |
| **undocumented** | La documentation de cette référence fait autorité, et le module n’est pas intégré dans la suite de conformité `core-tests/`. La page actuelle est un instantané au mieux du code source ; elle peut diverger du comportement à l’exécution. |
| **unverified** | La suite de conformité n’a pas été exécutée sur ce module, donc rien sur sa ligne ne constitue une mesure. Distinct de **undocumented** : le module EST intégré dans `core-tests/`, mais aucun résultat n’a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — les vérifications de rétrécissement/ré-agrandissement et de réservation dans l’interpréteur préservent les valeurs `Byte` et `Int`. L’allocation native de listes d’octets reste non sûre sur ce chemin ; voir la limitation de backend ci-dessus. La couverture des autres méthodes reste partielle. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — la couverture sous l’interpréteur inclut la recherche, l’insertion, la suppression et la mutation via `get_mut`. Les opérations d’entrée, les assistants d’itérateurs et la copie de tables restent incomplets. Voir [Prise en charge de Map](#map-support). La couverture native n’est pas établie par les résultats de l’interpréteur. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — couverture unitaire, par propriétés, d’intégration et de régressions figées. `Set.insert` renvoie `Bool` ; `Set.union` et `Set.intersection` déréférencent automatiquement les valeurs recherchées passées par référence CBGR. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — les constructeurs, les requêtes par emprunt, l’algèbre des compteurs et la rétention interrompue réussissent dans l’interpréteur. L’insertion native de doublons avec une clé affine peut signaler une multiplicité erronée. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — la couverture sous l’interpréteur inclut `get`, `get_mut` lors du rebouclage, `contains`, `clear` + remplissage, `with_capacity`, les cas limites de singleton, `push_front` répétés, vidage complet suivi de remplissage et alternance `push`/`pop`. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — la construction, `push_pop` et `replace` dans chaque variante, `try_push`, les singletons, l’insertion dans les deux ordres, les doublons, les conversions de listes, `clear` et le vidage en masse sont couverts à l’aide d’accesseurs indexés sûrs. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — l’interpréteur exerce l’insertion, la recherche mutable, la suppression, les scissions de racine, les fusions et l’ordonnancement de clés définies par l’utilisateur à travers les suites unitaires, par propriétés, d’intégration et de régression. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — l’accès par emprunt, la recherche par clé, le tri stable d’éléments affines, les blocs successifs et le premier résultat des itérateurs par fenêtres et par découpage sont couverts dans l’interpréteur. [Utilitaires de tranches](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — les suites unitaires, par propriétés, d’intégration et de régression passent sous `--interp`, couvrant le bornage de capacité, les mises à jour de récence, l’éviction, les collisions, les statistiques et les valeurs de remplacement possédées. [Caches](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — l’emprunt de valeurs actives, l’expiration par échéance, la purge et l’éviction par capacité passent sous l’interpréteur à travers les suites unitaires, par propriétés, d’intégration et de régression. [Caches](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — les constructeurs, l’appartenance, les compteurs, la réinitialisation, `BloomFilter.try_new` et les variantes d’erreur sont couverts. |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — les constructeurs, les constantes de précision, la variante d’erreur et le cas de discordance de précision de `merge` sont tous couverts. |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — la construction et l’algèbre des erreurs sont couvertes. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) couvre le remplissage, le remplacement uniforme, la possession, la réinitialisation et la limite du compteur de flux sous l’interpréteur. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — la surface d’anneau vide (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) est couverte ; l’intégration de `add_node` n’est pas couverte dans la suite de conformité. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — les sommets isolés, les arêtes parallèles, les boucles sur soi-même et les listes d’arêtes empruntées sont couverts dans l’interpréteur. [Collections de graphes](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — la construction d’arêtes orientées `Edge<V, L>`, l’accès aux champs, `Clone` et l’alias non étiqueté `UEdge<V>` sont couverts sous l’interpréteur. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — les suites unitaires, par propriétés, d’intégration et de régression passent sous l’interpréteur, couvrant les variantes de `AliasError` et les métadonnées de l’échantillonneur. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Collections de graphes](#graph-collections) décrit l’ordre de dépendance, les collisions, les arêtes dupliquées, les cycles et le parcours consommant le graphe couverts sous l’interpréteur. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — la recherche exacte, l’énumération par préfixe, les clés vides et la possession de valeurs affines sont couvertes dans l’interpréteur. [Trie d’octets](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — les forêts d’ensembles disjoints denses (`UnionFindInt`) et génériques (`UnionFind<T>`) avec compression de chemin et gestion des collisions sont couvertes sous l’interpréteur. [Union-Find (ensembles disjoints)](#unionfindint-and-unionfind-disjoint-set-union) |

### Trie d’octets {#byte-trie}

`Trie<V>` accepte des tranches d’octets arbitraires, y compris la clé vide. `insert` renvoie la valeur précédente en cas de correspondance exacte. `remove` transfère cette valeur à l’appelant et garde les clés plus longues accessibles. Chacune de ces opérations accepte des valeurs qui n’implémentent pas `Clone`. `contains` teste uniquement l’existence d’une clé exacte.

`get`, `longest_prefix` et `entries_with_prefix` renvoient des copies possédées et exigent `V: Clone`. La recherche du plus long préfixe peut renvoyer la clé vide en repli. L’énumération par préfixe renvoie les clés complètes dans un ordre non spécifié et parcourt les branches profondes de manière itérative.

Sur macOS arm64, l’insertion, l’énumération et la suppression d’une clé de 2048 octets stockée dans une liste fonctionnent en code natif. Une recherche du plus long préfixe après avoir peuplé plusieurs clés apparentées peut provoquer une faute. Le compilateur natif peut également rejeter les clés sous forme de tableau fixe lors de leur conversion en tranches d’octets.

### Collections de graphes {#graph-collections}

#### Vocabulaire des arêtes (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` définit les types partagés d’arêtes orientées utilisés à la fois par `core.collections.adjacency_list` et `core.math.graph`. Importez-les directement via `mount core.collections.graph.{Edge, UEdge};` (non réexportés dans `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // arête orientée sans étiquette
```

`Edge<V, L>` implémente `Clone` lorsque `V: Clone` et `L: Clone`.

#### `AdjacencyList<V, L>` et `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` préserve l’ordre d’insertion des sommets. `add_edge` enregistre les deux extrémités, préserve les arêtes parallèles dans leur ordre d’insertion et déplace l’étiquette dans l’arête. Pour un sommet isolé, `out_edges_ref(&v)` renvoie `Some` contenant une liste vide. Un sommet inconnu produit `None`. Les listes d’arêtes restent empruntées auprès du graphe.

`TopoGraph<N>` stocke chaque nœud distinct une seule fois. Les nœuds implémentent `Hash + Eq`. Lorsque les hachages coïncident, le graphe compare les clés par égalité. Les arêtes répétées comptent comme un seul prérequis. Chaque vague de nœuds prêts suit l’ordre d’insertion des sommets. Un cycle renvoie `TopoError.Cycle` avec des étiquettes telles que `"node 0"` correspondant aux positions d’insertion indexées à zéro des nœuds non résolus, y compris les nœuds dont les prérequis dépendent d’un cycle.

`toposort()` renvoie des copies possédées et exige `N: Clone`. `append_sorted(&mut output)` consomme le graphe et déplace les valeurs d’origine à la suite du préfixe de sortie existant. Un cycle laisse l’ensemble de la sortie inchangé.

Sur macOS, un client natif qui vérifie les étiquettes d’arêtes parallèles et un autre qui trie des clés d’enregistrement ayant des hachages égaux peuvent renvoyer des résultats différents de ceux de l’interpréteur.

### Structures de données principales {#core-data-structures}

| Fichier | Contenu |
|---|---|
| `list.vr` | `List<T>` + adaptateurs (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (sac de hachage à multiplicités strictement positives) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, itérateurs de plage |
| `slice.vr` | utilitaires de tranches — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | vocabulaire d’arêtes de graphe — `Edge<V, L>`, `UEdge<V>` |

### Caches et esquisses probabilistes {#caches-probabilistic-sketches}

| Fichier | Contenu |
|---|---|
| `lru.vr` | `LruCache<K,V>` — LRU pur borné en capacité |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL par entrée |
| `bloom.vr` | `BloomFilter` — ensemble probabiliste « X est-il présent ? » |
| `hyperloglog.vr` | `HyperLogLog` — cardinalité « combien d’éléments distincts ? » |
| `count_min.vr` | `CountMinSketch` — fréquence « combien de fois X a-t-il été vu ? » |
| `reservoir.vr` | `Reservoir<T>` — échantillon uniforme en flux par l’algorithme R |
| `consistent_hash.vr` | `ConsistentHashRing` — distribution compatible Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — méthode d’alias de Walker pour un échantillonnage pondéré en O(1) |

Chaque collection déclare les protocoles disponibles pour ses types d’éléments. Par exemple, `List<T>` implémente `IntoIterator`, et `list.iter()` renvoie un `ListIter<T>` qui implémente à la fois `Iterator` et `IntoIterator`. Chaque itérateur de collection dans `core.collections` — y compris `DequeIter<T>`, `DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`, `MultisetIter<T>` et `MultisetDistinctIter<T>` — implémente `IntoIterator`, si bien que tout itérateur renvoyé par `.iter()`, `.into_iter()` ou `.values_mut()` fonctionne directement dans les boucles `for`. Un `Set<T>` exige `T: Hash + Eq` pour l’itération. Les sections dédiées aux collections indiquent les contraintes pour le clonage, la comparaison et le hachage. Des collections égales doivent produire le même hachage même lorsque leurs ordres d’insertion diffèrent, si leur égalité ignore l’ordre d’insertion.

---

## `List<T>` — tableau dynamique {#list-dynamic-array}

### Stockage possédé et éléments empruntés {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` et `Deque<T>` possèdent leur stockage sous-jacent. Leurs pointeurs d’allocation ne font pas à eux seuls qu’un résultat possédé emprunte les variables locales de son appelant. Le compilateur distingue ce stockage des références portées par les types réels des éléments, des clés ou des valeurs : renvoyer `List<Int>` diffère de renvoyer `List<&Int>` dont les éléments empruntent encore d’autres valeurs. Les enregistrements imbriqués et les alias de types préservent cette distinction.

Posséder l’allocation ne prolonge pas la durée de vie d’une vue sur celle-ci. Une fonction de rappel renvoyant une référence dans une collection doit conserver la durée de vie de la collection, et une collection de références ne peut pas survivre à ses référents. Les mêmes règles s’appliquent lorsque les déclarations proviennent d’un `cog` compilé. Un type utilisateur portant le même nom court n’hérite pas du contrat de stockage d’une collection standard.

### Opérations {#operations}

L’ajout ou le retrait en fin de liste s’effectue en temps O(1) amorti. L’indexation s’effectue en O(1). L’insertion au milieu prend un temps O(n) car les éléments suivants sont déplacés.

| Opération | Exigences sur les éléments | Résultat |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formate chaque élément et insère le séparateur entre les éléments adjacents. Une liste vide produit un texte vide. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Additionne les éléments clonés de gauche à droite, en commençant par `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Multiplie les éléments clonés de gauche à droite, en commençant par `T.one()`. |
| `rows.flatten()` | `List<List<T>>` avec `T: Clone` | Renvoie une nouvelle `List<T>` contenant les éléments clonés de chaque ligne dans l’ordre. Les lignes vides ne contribuent aucun élément. |

### Construction {#construction}

| Opération | Résultat |
| --- | --- |
| `List.new()` | Une liste vide. Une annotation `List<T>` environnante peut fournir le type d’élément. |
| `List.with_capacity(n)` | Une liste vide dotée d’espace pour les éléments demandés. Un échec d’allocation déclenche une panique. |
| `List<T>.try_with_capacity(n)` | Un `Result<List<T>, AllocError>`. Une capacité négative produit `AllocError.CapacityOverflow`. |
| `List.from(array)` | Transfère les éléments d’un tableau possédé dans une liste en conservant l’ordre source. |
| `List.from_slice(slice)` | Clone les éléments d’une tranche empruntée dans une liste. |

Un tableau contenant des valeurs affines est consommé par `List.from`. Utilisez `List.from_slice(&values[..])` pour cloner les éléments tout en conservant le tableau d’origine. Une liste peut également contenir des références exclusives indépendantes vers leurs valeurs d’origine.

```verum
fn update(first: &mut Int, second: &mut Int) {
    let loans: List<&mut Int> = List.from([first, second]);
    let mut increment: Int = 5;
    for target in loans {
        *target += increment;
        increment += 3;
    }
}
```

Une réservation réussie laisse la longueur inchangée. Si une liste stocke des références, l’agrandissement de son tampon préserve leurs référents. L’emprunt d’un emplacement d’élément doit se terminer avant toute opération susceptible de déplacer le tampon. Le constructeur spécialisé peut apparaître directement dans une expression `match`, y compris lorsque le type d’élément est une référence.

`[1, 2, 3]` construit un littéral de tableau. `[0; 10]` répète son élément dix fois. La construction par littéral de tableau utilise la déclaration canonique de collection et son opération de construction prise en charge. Un type utilisateur nommé `List`, des arguments de type génériques ou un marqueur `ArrayCoercible` seuls ne confèrent pas cette opération.

Une fonction ou fermeture renvoyant `List<T>` peut copier un tableau numérique compact directement produit dans une nouvelle liste qui prend en charge la croissance. Cette conversion comporte des [limites spécifiques aux frontières de retour](../language/types.md#returning-an-array-as-a-list) ; elle ne s’applique pas à toute expression de type tableau ni à tout argument de fonction.

### Capacité et taille {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` et `Deque.len()` peuvent être appelés depuis une `pure fn`, y compris lorsque le conteneur détient des éléments affines. Les deux empruntent le conteneur et laissent ses éléments actifs.

### Accès {#access}

| Opération | Résultat | Hors bornes ou vide |
|---|---|---|
| `xs[i]` | Élément à l’indice `i` | Panique |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Utilisez un accesseur mutable pour modifier un élément en place. Une recherche réussie donne à l’appelant un accès exclusif à cet emplacement. La liste peut croître ou se déplacer de nouveau après la dernière utilisation de l’emprunt. Les indices négatifs renvoient également `None`.

```verum
mount core.collections.list.List;
mount core.base.maybe.Maybe;

fn main() {
    let mut xs: List<Int> = [10, 20, 30];
    match xs.get_mut(1) {
        Maybe.Some(item) => *item = *item + 3,
        Maybe.None => panic("missing middle element"),
    };
    assert(xs[1] == 23);
}
```

### Pointeurs bruts {#raw-pointers}

`xs.as_ptr()` renvoie `*const T`. Avec un accès exclusif, `xs.as_mut_ptr()` renvoie `*mut T`. Gardez le propriétaire vivant et l’allocation stable pendant l’utilisation d’un pointeur. La plage initialisée contient `xs.len()` éléments. Une liste de capacité nulle peut renvoyer un pointeur nul.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` et les littéraux ayant une destination déclarée `List<Byte>` stockent des octets consécutifs. Le code générique obtient la même disposition lorsque son type d’élément se résout en `Byte`. Ces listes peuvent fournir une plage d’octets brute à une fonction étrangère.

Une liste fournie par un hôte ou chargée depuis du bytecode peut contenir chaque octet dans un emplacement de valeur plus large. Les deux méthodes de pointeur vérifient le pas (`stride`) avant d’émettre une plage multi-éléments. L’indexation, l’itération et les tranches empruntées fonctionnent également avec ces emplacements plus larges. Pour obtenir des octets consécutifs à partir d’une telle liste, créez un propriétaire compact et copiez les éléments.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Pour les allocations `List<Int>` et `Deque<Int>` adossées à des emplacements de valeur (Value-slot), les lectures et écritures brutes de 8 octets (`ptr_read`, `ptr_write`) via `as_ptr()` et `as_mut_ptr()` suivent le stockage sur le tas exporté aux Niveaux 0 et 1 afin que la représentation d’emplacements de valeur de Verum soit décodée et encodée de manière cohérente puis révoquée avant la libération du stockage. Les allocations brutes, les `List<Byte>` compacts et les tampons étrangers conservent la sémantique de mots machine simples ; les API étrangères exigent toujours leur propre disposition explicite de scalaires ou d’enregistrements.

### Mutation {#mutation}

| | |
|---|---|
| `xs.push(value)` | Ajoute un élément à la fin. |
| `xs.try_push(value) -> Result<(), AllocError>` | En cas d’échec d’agrandissement, renvoie l’erreur d’allocateur et conserve les éléments et la capacité existants. La valeur rejetée est détruite. |
| `xs.pop() -> Maybe<T>` | Extrait et transfère le dernier élément. |
| `xs.pop_front() -> Maybe<T>` | Extrait et transfère le premier élément. Une liste vide renvoie `None`. |
| `xs.append(&mut other)` | Déplace tous les éléments à la fin dans l’ordre. La liste vidée conserve sa capacité. |
| `xs.split_off(at) -> List<T>` | Déplace le suffixe commençant à `at` dans une nouvelle liste. |
| `xs.extract_if(predicate) -> List<T>` | Déplace les éléments correspondants dans une nouvelle liste. Les deux listes préservent leur ordre d’origine. Si le prédicat panique, la liste source conserve tous ses éléments. |
| `xs.insert(index, value)` | Déplace la valeur dans la liste et décale les éléments suivants d’une position vers la droite. |
| `xs.remove(index) -> T` | Extrait et transfère l’élément stocké et décale les éléments suivants vers la gauche. Les références portées par la valeur renvoyée empruntent toujours leurs référents d’origine. |
| `xs.swap_remove(index) -> T` | Extrait l’élément à `index` et comble le vide avec le dernier élément en temps O(1). |
| `xs.swap(i, j)` | Échange deux éléments en place. Des indices égaux laissent la liste inchangée. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | étendre à partir d’un itérateur |
| `xs.retain(\|x\| pred(x))` | ne conserver que les éléments correspondants |
| `xs.dedup()` | supprimer les doublons consécutifs (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord, plus rapide, non stable |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Emprunte la valeur (`&T`) et la clone une fois par élément. Exige `T: Clone`. |
| `xs.fill_with(\|\| make())` | Appelle le générateur une fois par élément. Une liste vide n’effectue aucun appel. |
| `xs.resize(new_len, value)` | T: Clone |

`swap` et `swap_remove` paniquent tous deux sur un indice hors bornes. Leur récepteur `@noescape &mut self` limite l’emprunt exclusif de la liste à la durée de l’appel. Si vous supprimez un élément d’une `List<&Int>`, la référence renvoyée emprunte toujours l’entier d’origine.

### Tranches et découpage {#slicing}

```verum
xs[a..b]              // panique sur une plage hors bornes
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Pour `T: Clone`, `xs.take(n)`, `xs.skip(n)` et `xs.slice(start, end)` renvoient chacun une `List<T>` possédée de manière indépendante. Ils appellent le `clone()` de l’élément une fois par position sélectionnée, dans l’ordre source. Un résultat vide n’appelle aucune méthode sur les éléments. Les deux bornes de `slice` sont bornées à la liste et la fin est exclusive.

### Itération {#iteration}

```verum
xs.iter()                 // ListIter<T>      paresseux, Item = &T
xs.iter_mut()             // ListIterMut<T>   paresseux, Item = &mut T
xs.into_iter()            // IntoList<T>      paresseux, Item = T ; consomme xs
xs.drain(start, end)      // Drain<T> possède la plage retirée, Item = T

xs.chunks(n)              // List<List<T>>    MATÉRIALISÉ
xs.chunks_exact(n)        // List<List<T>>    MATÉRIALISÉ, reste IGNORÉ
xs.chunks_exact_remainder(n)  // List<T>      la partie ignorée par chunks_exact
xs.windows(n)             // List<List<T>>    MATÉRIALISÉ
xs.enumerate()            // List<(Int, T)>   MATÉRIALISÉ
```

Un itérateur possédant sur une liste déplace ses éléments. Pour une `List<(Int, &Int)>`, chaque paire conserve sa référence vers l’entier d’origine. La collecte de ces paires préserve les deux références dans leur ordre d’origine.

:::caution{title="Certaines de ces méthodes renvoient des adresses du tas au lieu des éléments"}
Vérifié au Niveau 0 sur `[1, 2, 3, 4]`, et la frontière ne se situe pas là où on l’attendrait :

| Répondent correctement | Répondent par des pointeurs ou pire |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` lit une chaîne sans rapport depuis le tas. Les longueurs et les séparateurs sont justes d’un bout à l’autre, ce qui rend la chose invisible dans un test rapide : seuls les ÉLÉMENTS sont faux.

**Pourquoi la coupure tombe-t-elle là ?** Bien que `List<T>` déclare `{ len: Int, cap: Int, ptr: *mut T }`, les corps de bibliothèque standard VBC de Niveau 0 qui indexent directement à partir du champ pointeur brut peuvent encore mal résoudre les éléments, tandis que les méthodes qui répondent correctement sont interceptées nativement par l’interpréteur de sorte que leurs corps ne s’exécutent jamais. Il existe 41 interceptions de ce type contre 96 méthodes qui touchent le pointeur.

En attendant que cela soit corrigé, privilégiez les formes interceptées ci-dessus et vérifiez toute méthode renvoyant une liste dont vous dépendez en l’affichant une fois.
:::

`xs.drain(start, end)` retire immédiatement la plage semi-ouverte. La liste peut être utilisée pendant que les éléments retirés sont consommés par l’une ou l’autre extrémité. La destruction de l’itérateur libère chaque élément restant une seule fois. Les deux bornes doivent satisfaire `0 <= start <= end <= xs.len()`. Une plage vide laisse la liste intacte.

**Le groupe inférieur alloue.** `List` n’implémente pas `Iterator` — `chunks`, `windows` et `enumerate` sont des méthodes sur `List` elle-même et chacune construit l’intégralité du résultat avant de le renvoyer, de sorte que `xs.chunks(n)` sur une liste d’un million d’éléments alloue l’équivalent d’un million d’éléments de blocs, que vous les consommiez tous ou non. Les formes paresseuses existent et sont accessibles via `iter()`, qui implémente effectivement `Iterator` :

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — paresseux
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — paresseux
xs.iter().enumerate()     // paresseux
```

### Recherche {#searching}

```verum
xs.contains(&value) -> Bool                    // T: Eq
xs.position(&value) -> Maybe<Int>              // T: Eq
xs.rposition(&value) -> Maybe<Int>             // T: Eq
xs.position_by(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### Conversion {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // cloner dans une nouvelle List
```

### Exemple {#example}

```verum
let mut words = ["hello", "world", "verum"];
words.sort();
words.dedup();
for (i, w) in words.iter().enumerate() {
    print(f"{i}: {w}");
}

let counts: Map<Int, Int> = words.iter()
    .map(|w| w.len())
    .fold(Map.new(), |mut m, len| {
        *m.entry(len).or_insert(0) += 1;
        m
    });
```

### Piège — `swap_remove` détruit l’ordre {#pitfall-swapremove-destroys-order}

`swap_remove(i)` est en O(1) car il échange avec le dernier élément. Si l’ordre importe, utilisez `remove(i)` (en O(n)).

---

## `Map<K, V>` — table de hachage {#map-hash-map}

Table de hachage avec `K: Hash + Eq`. L’[implémentation source](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr) utilise le sondage de Robin Hood ; l’interpréteur utilise une représentation d’exécution distincte. Voir [Prise en charge de Map](#map-support) pour les limitations d’API qui en découlent.

Deux tables sont égales lorsqu’elles contiennent les mêmes clés et que chaque valeur correspondante est égale, quel que soit l’ordre d’insertion. `V: PartialEq` permet la comparaison. `V: Eq` confère en plus à la table l’égalité réflexive. Les clés et les valeurs peuvent participer sans implémenter `Debug`.

Les signatures et formes d’appel de cette section sont des extraits de référence, et non des programmes autonomes. Pour un exemple complet de recherche, voir le [livre de recettes des collections](/fr/docs/cookbook/collections#map-values-and-mutable-access).

### Construction {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Taille {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Accès {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panique si absent
```

`get` prend sa clé par valeur et renvoie `V` dans `Maybe` ; il ne renvoie pas une référence vers l’emplacement de la valeur dans la table. Cela ne promet pas une copie profonde : des valeurs contenant des références peuvent toujours aliaser d’autres objets. `get_mut` emprunte la clé et, si elle est présente, renvoie une référence mutable vers la valeur stockée. Remplacer `*value` via cette référence met à jour la table d’origine.

Gardez la table vivante et terminez l’emprunt renvoyé avant d’insérer, de supprimer ou de vider des entrées, de réserver de la capacité, de réduire ou de reconstruire autrement sa table. Ces opérations peuvent supprimer ou déplacer des emplacements. Modifier la valeur stockée via `&mut V` n’autorise pas une modification concurrente de la structure de la table. Il s’agit d’une exigence de validité ; cela ne prétend pas que toute utilisation d’une référence périmée est détectée.

### Mutation {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // renvoie l’ancienne valeur le cas échéant
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter produit (K, V)
```

Avec `m.insert_if_absent(key, value)`, une clé vacante renvoie `Result.Ok` avec une référence mutable vers la valeur nouvellement stockée. Une clé en double préserve la clé et la valeur stockées. Dans ce cas, `Result.Err` renvoie à l’appelant la valeur fournie. Terminez l’emprunt mutable avant de supprimer des entrées ou de réserver de la capacité.

### Prise en charge de Map {#map-support}

Des vérifications ciblées sous l’interpréteur couvrent les clés présentes et absentes, le remplacement scalaire via `get_mut`, ainsi que la mutation à l’intérieur de valeurs de variantes imbriquées. Un `get` ultérieur observe l’entrée modifiée. Cela n’établit pas une prise en charge complète de `Map`.

Les méthodes source et la représentation d’exécution ne partagent pas une même disposition d’entrée : le source utilise des emplacements contenant clé, valeur, hachage et distance de sondage, tandis que l’interpréteur stocke des paires clé/valeur.

L’API d’entrée et d’autres méthodes qui accèdent à la disposition source, notamment `get_key_value` et `remove_entry`, restent incomplètes. Les échecs ne sont pas limités aux tables vides. Un `get` réussi n’établit pas que ces méthodes peuvent lire correctement la même table. Les assistants d’itérateurs et la copie de tables ont également des limitations distinctes répertoriées sous [défauts ouverts dans les collections](#open-defects-in-collections).

Utilisez `get` ou `get_or` suivi de `insert` pour le code d’insertion-ou-mise-à-jour ; le [livre de recettes](../cookbook/collections.md#the-entry-api) montre ce motif. Ces résultats de l’interpréteur n’établissent pas la prise en charge native AOT, la prise en charge générale de l’API d’entrée ni l’application de chaque règle d’invalidation d’emprunt.

### API d’entrée — insertion ou mise à jour sans double recherche {#entry-api-insert-or-update-without-double-lookup}

```verum
type MapEntry<K: Hash + Eq, V> is
    | Occupied(OccupiedEntry<K, V>)
    | Vacant(VacantEntry<K, V>);

m.entry(key) -> MapEntry<K, V>

entry.or_insert(default) -> &mut V
entry.or_insert_with(|| compute()) -> &mut V
entry.or_insert_with_key(|k| compute(k)) -> &mut V
entry.or_default() -> &mut V           // V: Default
entry.and_modify(|v| mutate(v)) -> MapEntry<K, V>
entry.key() -> &K

// Sur Occupied uniquement :
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // renvoie l’ancienne
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Itération {#iteration-1}

| Méthode | Itérateur | Élément |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)` ; consomme la table |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)` ; consomme les entrées |

Chaque appel à `next()` sur un drain de table déplace une clé et une valeur occupées vers l’appelant. Détruire le drain prématurément détruit les entrées restantes. La table vide conserve sa capacité pour des insertions ultérieures.

`keys()` et `values()` renvoient des itérateurs. Appelez `next()` pour les faire avancer ; l’épuisement renvoie `Maybe.None`. `keys_list()` et `values_list()` collectent les valeurs possédées dans des listes et exigent `Clone` pour le type d’élément correspondant. Pour un itérateur de clés ou de valeurs, `len()` compte les entrées encore disponibles. Un `next()` réussi diminue ce compteur de un. Un itérateur sur une table vide a une longueur nulle. Ces opérations disposent d’une couverture dans l’interpréteur pour les tables peuplées et vides.

L’interpréteur lit les deux champs en place et calcule 76 dans cet exemple. Sur macOS, le programme natif se termine par une erreur de segmentation.

```verum
fn main() {
    let mut scores: Map<Int, Int> = Map.new();
    scores.insert(3, 7);
    scores.insert(5, 11);

    let mut entries = scores.iter();
    let mut total = 0;
    while let Maybe.Some((key, score)) = entries.next() {
        total += *key * *score;
    }
    assert(total == 76);
}
```

**L’ordre d’itération est NON SPÉCIFIÉ.** `Map` est à adressage ouvert avec pierres tombales (`tombstones`) et `resize` déplace les entrées, de sorte que l’ordre dépend des hachages et de l’historique d’insertion — par exemple, insérer `zebra, apple, mango, kiwi` et itérer sur les clés peut donner `mango kiwi apple zebra`. Rien dans `core/collections/map.vr` ne promet le contraire, et l’implémentation de `Hash` ci-dessous est délibérément indépendante de l’ordre pour la même raison. Triez les clés lorsque vous avez besoin d’un ordre, et ne comparez jamais l’itération d’une `Map` à un littéral dans un test.

L’itération partagée conserve la possession dans la table. Les clés et valeurs affines peuvent être inspectées via les références renvoyées, y compris lorsque plusieurs clés partagent un hachage. `into_iter()` transfère la possession de chaque clé et valeur à l’appelant.

`iter_mut()` emprunte la table exclusivement et produit une clé partagée et une valeur mutable. Une écriture via la valeur renvoyée modifie l’entrée vue par `get()`. `values_mut()` produit uniquement la valeur mutable. Gardez la table vivante jusqu’à ce que son itérateur et ses entrées empruntées soient terminés. `drain()` supprime les entrées et produit des paires possédées.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Esquisses de l’API d’entrée {#entry-api-sketches}

Ces esquisses de référence décrivent l’API d’entrée déclarée et conservent la [limitation d’interpréteur](#map-support) ci-dessus.

```verum
// compter les mots
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// grouper par clé
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// insérer ou mettre à jour
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Piège — muter pendant l’itération {#pitfall-mutating-while-iterating}

N’insérez pas, ne supprimez pas, ne videz pas et ne redimensionnez pas la table pendant que son itérateur est utilisé. Collectez les modifications et appliquez-les après l’itération, ou utilisez `retain`.

---

## `Set<T>` — ensemble de hachage {#set-hash-set}

`T: Hash + Eq`.

### Construction {#construction-2}

| Constructeur | Résultat |
|---|---|
| `Set.new()` | Un ensemble vide |
| `Set.with_capacity(cap)` | Un ensemble vide pouvant contenir au moins `cap` éléments |
| `Set.from(values)` | Un ensemble contenant les valeurs distinctes du tableau |

### Taille et accès {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // renvoie la valeur stockée
```

`s.iter()` emprunte l’ensemble et a pour type d’élément `&T`. `s.into_iter()` et `s.drain()` produisent tous deux des éléments possédés. Insérer un doublon renvoie `false` et préserve la clé stockée. Cloner un ensemble dont les éléments implémentent `Clone` produit un ensemble indépendant. Sur macOS, les programmes natifs qui créent et copient un `Set<Text>` ou stockent des clés dotées d’un destructeur personnalisé peuvent s’interrompre pendant l’exécution.

Un drain d’ensemble ignore les clés supprimées. Après épuisement, les appels ultérieurs à `next()` renvoient `Maybe.None`.

`find(predicate)` renvoie `Maybe.Some` avec la première clé correspondante dans l’ordre de parcours, ou `Maybe.None` lorsque le prédicat ne correspond à aucune clé. La référence renvoyée emprunte la clé stockée à l’ensemble.

### Mutation {#mutation-2}

```verum
s.insert(value) -> Bool        // true si elle était nouvelle
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // supprime + renvoie la valeur stockée
s.replace(value) -> Maybe<T>   // remplace si présente
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` insère une clé absente et renvoie `Maybe.None`. Pour une clé égale, l’ensemble stocke la clé entrante et renvoie la clé précédente dans `Maybe.Some`.
`into_list()` consomme l’ensemble et renvoie ses clés dans un ordre non spécifié. La liste conserve la possession de chaque clé stockée.
Les deux opérations acceptent des clés affines qui implémentent `Hash` et `Eq`.

### Algèbre des ensembles {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — un NOUVEL ensemble, pas un itérateur
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Toutes quatre renvoient directement un `Set<T>`**, construit de manière stricte — `union` clone `self` et insère les éléments de l’autre ensemble. Ce ne sont pas des vues paresseuses, il n’y a rien à `.collect()`, et `Set<T>` n’a pas de `.copied()`. Chacune exige donc `T: Clone`.

`a.extend_from_set(&b)` ajoute des clés et préserve le représentant dans `a` lorsque les ensembles contiennent des clés égales. `a.remove_from_set(&b)` supprime leurs clés communes. `a.symmetric_difference_update(&b)` supprime les clés communes et ajoute les clés présentes uniquement dans `b`. Chaque mise à jour emprunte l’ensemble source pour la durée de l’appel.

L’intersection en place `a.retain_from_set(&b)` supprime toute clé de `a` qui n’a pas de clé égale dans `b`. Chaque clé survivante conserve sa valeur d’origine dans l’ensemble récepteur. Cette opération accepte également des clés affines.

### Exemple {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Implémentations de protocoles {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // indépendant de l’ordre
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Plus les opérateurs ensemblistes sur &Set<T> : BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// et les affectations en place BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Les implémentations de `Eq` et `Hash` sont indépendantes de l’ordre — deux ensembles contenant les mêmes éléments mais insérés dans un ordre différent sont égaux et produisent le même hachage. L’implémentation délègue à la table `Map<T, ()>` sous-jacente, de sorte que la sémantique ensembliste découle gratuitement des invariants indépendants de l’ordre de la table.

---

## `Multiset<T>` — multi-ensemble de hachage avec multiplicités {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Généralisation de `Set<T>` : chaque élément porte une **multiplicité** entière ≥ 1. Insérer une valeur déjà présente → la multiplicité augmente ; supprimer → décrémente ; atteindre zéro évince l’entrée.

Adossé à `Map<T, Int>` exactement comme `Set<T>` est adossé à `Map<T, ()>` — même hachage de Robin Hood, mêmes opérations en O(1) amorti par élément.

### Deux tailles distinctes {#two-distinct-sizes}

Les multi-ensembles ont deux notions naturelles de « taille », toutes deux exposées :

| Méthode | Renvoie | Coût |
|---|---|---|
| `distinct_len()` | nombre d’éléments uniques (= \|support\|) | O(1) |
| `cardinality()` | somme des multiplicités (Σ compteurs) | O(1) — mis en cache |

La méthode obsolète `len()` n’est **pas** fournie afin d’imposer le choix — `Set.len()` n’a qu’une seule réponse, `Multiset.len()` en aurait deux ; forcer l’appelant à choisir évite les bogues silencieux d’erreur de taille.

### Construction {#construction-3}

| Constructeur | Comportement |
|---|---|
| `Multiset.new()` | Crée un sac vide. |
| `Multiset.with_capacity(cap)` | Préalloue des seaux pour les clés distinctes. |
| `Multiset.try_with_capacity(cap)` | Renvoie le sac ou une `AllocError`. Un dépassement de capacité conserve la taille demandée. |
| `Multiset.from(values)` | Prend un tableau de clés et compte chaque occurrence. |
| `Multiset.from_counts(pairs)` | Prend un tableau de paires clé et compteur. Les compteurs positifs s’additionnent. Les compteurs nuls et négatifs ne contribuent rien. |

Les deux constructeurs par tableau prennent possession de leurs clés. Les clés exigent `Hash + Eq`. Les recherches et suppressions par emprunt fonctionnent également pour des clés sans implémentation de `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Accès {#access-2}

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ multiplicités
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // multiplicité de v (0 si absent)
m.contains(&v) -> Bool         // count(v) > 0
```

### Mutation {#mutation-3}

```verum
m.insert(value)            -> Int      // renvoie la nouvelle multiplicité
m.insert_n(value, n)       -> Int      // incrémente de n ; n ≤ 0 est sans effet
m.remove(&value)           -> Int      // décrémente de 1 ; sature à 0
m.remove_n(&value, n)      -> Int      // décrémente de n ; sature
m.remove_all(&value)       -> Int      // évince entièrement ; renvoie le compte évincé
m.clear()
m.retain(|v, count| pred(v, count))    // maintient `cardinality` cohérent
```

Les équivalents faillibles (`try_insert`, `try_insert_n`, `try_reserve`) renvoient `Result<_, AllocError>` au lieu de paniquer lors de l’agrandissement.

### Opérations algébriques {#algebraic-operations}

Algèbre standard des multi-ensembles (Knuth TAOCP §4.6.3) sur (ℕ, +, max, min) :

| Op | Sémantique par élément | Notation |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (somme disjointe de multi-ensembles) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` suivent les définitions des multi-ensembles (multiplicité élément par élément ≤, ≥, support disjoint respectivement).

### Itération {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distincts + multiplicité
m.distinct_iter()              // Iterator<&T>                  — distincts uniquement
m.to_list()       -> List<T>   // déploie selon la multiplicité (cardinality entrées)
m.to_count_list() -> List<(T, Int)>   // (élément, compteur) sans déploiement
```

Les deux curseurs prêtent les clés stockées. Créer un autre sac possédé avec les méthodes algébriques ou déployer son contenu avec `to_list` ou `to_count_list` exige `T: Clone`.

Si un prédicat de `retain` lève une exception, les entrées déjà rejetées restent supprimées. Le sac conserve la multiplicité totale exacte des clés survivantes.

Sur macOS, l’ajout de trois occurrences d’une clé affine déjà présente deux fois peut renvoyer une multiplicité erronée dans un exécutable natif. L’interpréteur renvoie cinq.

### Statistiques {#statistics}

```verum
m.mode() -> Maybe<&T>          // élément de plus grande multiplicité (égalités départagées arbitrairement)
```

### Quand choisir Multiset plutôt que Set {#when-to-choose-multiset-vs-set}

* **Set** — identité / appartenance uniquement ; « x est-il présent ? ».
* **Multiset** — comptage de fréquences ; « combien de fois x est-il apparu ? ». Agrégations statistiques, déduplication avec compteurs, sémantique de sac MVCC, structures simpliciales multi-ensembles, multi-ensembles de sous-holons fractals.

### Implémentations de protocoles {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // chaque élément a la même multiplicité
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

L’égalité de multi-ensembles est structurelle — même support, même multiplicité par élément. Deux multi-ensembles ayant les mêmes éléments mais un ordre d’insertion différent sont égaux.

---

## `Deque<T>` — file double {#deque-double-ended-queue}

Tampon circulaire. Ajout/retrait en O(1) aux deux extrémités.

| Constructeur | Comportement |
|---|---|
| `Deque.new()` | Crée une file double vide. |
| `Deque.with_capacity(cap)` | Préalloue de l’espace pour au moins `cap` éléments (panique en cas d’échec d’allocation). |
| `Deque.try_with_capacity(cap)` | Préallocation faillible renvoyant `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Déplace les éléments depuis une `List<T>` possédée (`From<List<T>>`). |
| `Deque.from_list(&list)` | Clone les éléments depuis une `List<T>` empruntée (`T: Clone`). |
| `Deque.from_iter(iter)` | Construit une file double en consommant n’importe quel `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Assistant pratique (réexporté dans `core.collections`) qui clone depuis une tranche (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = avant
q[i]                      // panique si hors bornes
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` implémente `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` et `Length`.

À utiliser en FIFO (`push_back` + `pop_front`) ou en LIFO (`push_back` + `pop_back`).

Retirer un élément à l’avant d’une `Deque<&Int>` renvoie la référence stockée. Cette référence peut survivre à la file double si son référent lui survit. Renvoyer une référence vers un entier local qui a été placé dans la file est rejeté.

`Deque.from_iter(cursor)` consomme le curseur et ajoute chaque élément à la fin dans l’ordre renvoyé par `next()`. Une file double peut conserver des références que le curseur détenait vers des valeurs externes. Une référence dans le curseur consommé survivrait à son stockage et est rejetée.

`q.split_off(at)` déplace le suffixe dans une nouvelle file double dans son ordre d’origine. Les `at` premiers éléments restent dans `q`. La scission prend en charge les éléments affines et panique si `at` est négatif ou dépasse `q.len()`.

`q.truncate(n)` détruit les éléments excédentaires à l’arrière et conserve la capacité allouée. Une longueur négative vide la file double.

`q.resize(n, &value)` appelle `value.clone()` une fois par élément ajouté. Le rétrécissement détruit les éléments à l’arrière. `q.intersperse(&separator)` clone les éléments dans une nouvelle file double et insère un clone du séparateur entre chaque paire. Un clone pouvant conserver une référence vers sa source, l’exemplaire emprunté doit survivre à toute référence de ce type dans le résultat.

`q.fold(seed, step)` visite les éléments de l’avant vers l’arrière. Chaque appel à `step` prend l’accumulateur précédent par valeur et emprunte l’élément courant. Une file double vide renvoie la graine (`seed`). Les références portées par la graine, empruntées à un élément ou capturées par le rappel conservent leurs durées de vie d’origine.

`q.is_sorted()` compare les éléments adjacents dans l’ordre logique. La fonction de comparaison passée à `is_sorted_by` et la fonction de clé passée à `is_sorted_by_key` empruntent les éléments d’origine. Ces opérations fonctionnent également avec des éléments affines.

`q.extract_if(predicate)` visite chaque élément de l’avant vers l’arrière. Elle déplace les éléments correspondants dans une liste et conserve les autres dans la file double. Les deux conservent leur ordre d’origine. Si le prédicat lève une exception, chaque élément reste à son emplacement d’origine.

`q.dedup()` conserve le premier élément de chaque séquence de valeurs égales et renvoie le nombre d’éléments supprimés. `dedup_by` fournit le test d’égalité, et `dedup_by_key` compare les clés du dernier élément conservé et de l’élément courant. Si une fonction de comparaison ou de clé lève une exception, la file double conserve tous ses éléments d’origine dans l’ordre.

---

## `BinaryHeap<T>` / `MinHeap<T>` — file de priorité {#binaryheap-minheap-priority-queue}

Tas max : `BinaryHeap<T>`. Tas min : `MinHeap<T>`. `T: Ord`.

```verum
let mut heap: BinaryHeap<Int> = BinaryHeap.new();
heap.push(8);
heap.push(5);
assert_eq(heap.push_pop(4), 8);
assert_eq(heap.replace(6).unwrap(), 5);
assert_eq(heap.pop().unwrap(), 6);
assert_eq(heap.pop().unwrap(), 4);
```

```verum
BinaryHeap.new()  BinaryHeap.with_capacity(cap)
BinaryHeap.from_list(list)   // mise en tas en O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // vidage non ordonné ; HeapDrain
h.drain_sorted()          // produit dans l’ordre du tas ; HeapDrainSorted
h.into_sorted_list() -> List<T>   // croissant ; `to_list` conserve l’ordre du tas
h.iter()                  // non ordonné
```

`push_pop(value)` renvoie l’entrée lorsque le tas est vide ou que l’entrée a un rang au moins égal à son maximum actuel. Sinon, il renvoie l’ancien maximum et conserve l’entrée. `replace(value)` conserve toujours l’entrée et renvoie l’ancien maximum sous forme de `Maybe<T>`. Sur un tas non vide, `PeekMut.replace(value)` consomme le garde et renvoie directement l’ancien maximum. Ces trois opérations transfèrent la possession de l’élément renvoyé et acceptent des valeurs affines qui implémentent `Ord`.

`BinaryHeap.from_list(items)` consomme la liste et construit le tas dans son allocation existante en temps linéaire. `into_sorted_list()` renvoie les éléments par ordre croissant dans cette allocation. Ces opérations ainsi que `heap.extract_if(predicate)` déplacent les éléments, y compris des valeurs affines. L’extraction restaure l’ordre du tas pour les éléments conservés. Si le prédicat panique, le tas conserve tous ses éléments.

`BinaryHeap.from_iter(cursor)` collecte les éléments et construit un tas en temps linéaire. `extend` et `try_extend` insèrent des éléments dans le tas existant. Les éléments égaux conservent leur multiplicité lorsqu’ils sont dépilés.

`heap.iter()` visite les éléments dans l’ordre du tas. Le premier appel à `next()` sur un tas max non vide produit une référence vers son plus grand élément. La référence emprunte le tas et peut survivre au curseur local qui l’a produite.

`heap.top_k(k)` clone les plus grands éléments par ordre décroissant. `heap.bottom_k(k)` clone les plus petits par ordre croissant. Les deux renvoient une liste vide lorsque `k <= 0` et incluent les doublons.

```verum
let items: List<Int> = [4, 1, 5, 2, 5, 3];
let mut heap = BinaryHeap.from_list(items);
let high = heap.top_k(3);
assert_eq(high[0], 5);
assert_eq(high[2], 4);
let removed = heap.extract_if(|item: &Int| *item % 2 == 0);
assert_eq(removed.len(), 2);
assert_eq(heap.pop().unwrap(), 5);
```

### Tas min par encapsulation {#min-heap-via-wrapping}

Pour un « min selon une clé personnalisée », encapsulez les valeurs dans `Reverse<T>` :

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Implémentations de protocoles {#protocol-implementations-2}

| contraintes | protocole | type | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | compare les éléments par ordre de priorité |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | hache les éléments par ordre croissant |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

L’égalité et le hachage classent les positions des éléments et laissent les tas intacts. Des tas ayant les mêmes éléments et les mêmes multiplicités sont égaux et produisent le même hachage quel que soit l’ordre d’insertion.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — ordonnés {#btreemap-btreeset-ordered}

Un arbre B conserve les clés dans l’ordre défini par `K: Ord`. Chaque nœud contient jusqu’à onze clés. Lorsqu’un nœud est plein, l’insertion le scinde et déplace la clé médiane et sa valeur dans le parent.

L’insertion et la suppression déplacent les clés et les valeurs. Une clé affine requiert une implémentation de `Ord`, et la valeur peut également être affine. Une clé égale remplace la valeur stockée. `insert` renvoie la valeur précédente dans `Maybe.Some` et préserve le nombre d’entrées. L’insertion d’une nouvelle clé renvoie `Maybe.None`. `get(&key)` utilise le même ordre et renvoie `Maybe.None` lorsque la clé est absente.

`get_mut(&key)` renvoie une référence mutable vers la valeur pour une clé existante. Muter la valeur empruntée met à jour l’entrée en place. `remove_entry(&key)` supprime l’entrée dont la clé est égale à l’argument. La paire renvoyée contient la clé stockée et sa valeur. Les deux opérations renvoient `Maybe.None` lorsque la clé est absente. `pop_first()` supprime la plus petite entrée et `pop_last()` supprime la plus grande.

`iter_mut()` visite les entrées dans l’ordre des clés. Chaque paire emprunte sa clé partagée et sa valeur mutable au même nœud de l’arbre. La mise à jour de la valeur est visible lors d’un `get` ultérieur, y compris lorsque la clé n’ordonne que selon un seul de ses champs.

`keys_list()` clone les clés, `values_list()` clone les valeurs et `to_entries()` clone les deux champs de chaque paire. Toutes trois suivent l’ordre des clés. Un clone peut emprunter un champ de l’entrée stockée. L’arbre doit rester vivant tant que cette référence est utilisée.

`filter` et `partition` appellent le prédicat une fois par entrée dans l’ordre des clés. Le filtrage ne clone que les entrées qui satisfont le prédicat. `fold` visite les entrées dans le même ordre. Une valeur transformée peut emprunter un champ de l’entrée d’origine. Gardez l’arbre vivant tant que vous utilisez ce champ.

`into_iter()` consomme l’arbre et produit ses entrées stockées dans l’ordre des clés. Une table produit `(K, V)` et un ensemble produit `T`. Détruire l’itérateur détruit ses entrées restantes. Une référence stockée reste utilisable tant que son référent est vivant. Utilisez `iter()` pour emprunter les entrées tout en conservant l’arbre pour des opérations ultérieures.

`drain()` vide la table et produit ses paires clé-valeur stockées dans l’ordre des clés. La table peut accepter de nouvelles entrées pendant que l’itérateur de drain est encore utilisé. `into_keys()` et `into_values()` consomment la table et renvoient les clés ou valeurs stockées dans le même ordre. `destination.append(&mut source)` déplace les entrées dans la destination et vide la source. Pour les clés égales, la destination conserve sa clé stockée et prend la valeur de la source.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Ici `previous` vaut `Maybe.Some(34)`, `current` vaut `Maybe.Some(73)`, et `prices.len()` vaut `1`.

### Opérations communes (BTreeMap et BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` exige `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` fournit également `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | trié par ordre croissant |
| `.keys() / .values() / .values_mut()` | table uniquement |
| `.into_iter()` | consomme l’arbre et produit les entrées possédées |
| `.drain()` | vide toutes les entrées (`K: Clone, V: Clone` sur la table ; `T: Clone` sur l’ensemble) |
| `.retain(\|k, v\| pred) / \|v\| pred` | exige `Clone` sur les clés/valeurs conservées |
| `.clear()` |  |

### Opérations ordonnées {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // plus petite
m.last_key_value()  -> Maybe<(&K, &V)>    // plus grande
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // itérateur sur la plage (références partagées)
m.iter_mut()  m.values_mut()     // l’itération mutable porte sur toute la table
m.split_off(&key) -> BTreeMap<K,V>   // scinde en deux moitiés (K: Clone, V: Clone)
```

### API d’entrée {#entry-api}

Même forme que l’API d’entrée de `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), avec `where K: Clone, V: Clone` sur les
méthodes de mutation de `BTreeEntry`.

### Exemple — métriques par fenêtre {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … peupler …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Guide de choix {#choice-guide}

| Besoin | Utiliser |
|---|---|
| recherche par clé, ordre indifférent | `Map<K,V>` (hachage) |
| recherche par clé **+** itération ordonnée | `BTreeMap<K,V>` |
| appartenance à un ensemble, ordre indifférent | `Set<T>` |
| appartenance à un ensemble **+** itération ordonnée / requêtes par plage | `BTreeSet<T>` |
| file FIFO/LIFO | `Deque<T>` |
| file de priorité | `BinaryHeap<T>` (ou encapsuler dans `Reverse` pour un tas min) |
| « juste une liste » | `List<T>` |

---

## Utilitaires de tranches (`slice.vr`) {#slice-utilities-slice-vr}

> **Statut : partial**.
> `&[T]` est le type au niveau source pour une vue empruntée d’une suite contiguë de `T`, mais dans l’environnement d’exécution VBC, les récepteurs de tranches partagent le genre d’exécution `List`, de sorte que les méthodes déclarées dans `implement<T> [T] { ... }` qui ne sont pas aussi présentes sur `List<T>` sont distribuées via `CallM` et peuvent échouer avec `method 'List.<name>' not found`. La surface fonctionnelle — les méthodes disposant d’une implémentation parallèle sur `List<T>` — est testée en conformité sous `--interp` :
>
> | Méthode | Conformité |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | pris en charge |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | pris en charge |
> | `min`, `max`, `contains` | pris en charge |
> | `iter()` → `SliceIter.next()` | pris en charge |
>
> Les méthodes propres aux tranches — `eq_slice`, `cmp_slice`, `to_list`, `binary_search`, `partition_point`, `position` / `rposition`, `is_sorted`, `starts_with` / `ends_with` — restent limitées car `&[T]` partage le genre de répartition d’exécution `List` sur ces sites d’appel.

`&[T]` est le type partagé pour une « vue empruntée d’une suite contiguë de `T` ». Les appels à `.iter()` et l’indexation des collections produisent des tranches partout où cela a un sens.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // glissante, taille n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // itérateur de sous-tranches
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // pont non sûr (pas de as_mut_ptr sur [T])
```

`List<T>.as_slice()` et `List<T>.as_mut_slice()` vous fournissent `&[T]` / `&mut [T]` pour l’interopérabilité avec les fonctions acceptant des tranches.

### Échanger des éléments de part et d’autre d’une coupure {#exchanging-elements-across-a-split}

Pour une tranche mutable, `split_at_mut(middle)` renvoie la partie avant `middle` et la partie commençant à cet indice. Les deux parties empruntent le même propriétaire. Un élément de chaque partie peut être passé à `swap` dans le même appel. Couper à zéro laisse la première partie vide. Couper à la longueur laisse la seconde vide.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Une tranche dispose également d’une méthode `swap(a, b)`. Les deux indices sont relatifs à cette tranche. Des indices égaux laissent l’élément en place, et tout indice en dehors de la tranche déclenche une assertion de bornes.

### Recherche et tri de tranches empruntées {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` prend une requête empruntée et une fonction qui extrait une clé ordonnée de chaque élément. La tranche doit déjà être triée selon cette clé. Une correspondance renvoie `Result.Ok(index)` sur un élément correspondant. Une absence renvoie `Result.Err(index)` à la position d’insertion, y compris à l’une ou l’autre extrémité.

`sort_by` et `sort_by_key` préservent l’ordre d’origine des éléments égaux. Ils comparent des éléments empruntés et les déplacent par échange, de sorte que les éléments et clés affines peuvent participer. Leur stockage temporaire est proportionnel à la longueur de la tranche et contient des positions entières.

```verum
mount core.collections.slice.*;

fn decade(element: &Int) -> Int { *element / 10 }

fn main() -> Int {
    let mut rows: List<Int> = [31, 9, 30, 51];
    rows.as_mut_slice().sort_by_key(decade);
    let values = rows.as_slice();
    let target = 3;
    match values.binary_search_by_key(&target, decade) {
        Result.Ok(index) => {
            if (index == 1 || index == 2) && values[1] == 31 && values[2] == 30 {
                0
            } else { 1 }
        },
        Result.Err(_) => 1,
    }
}
```

`fill` emprunte son donneur et le clone dans chaque élément. Un entier tel que `fill(42)` est emprunté automatiquement. `copy_from` et `copy_from_slice` exigent des longueurs de tranches égales et des éléments `Copy`.

`rows.as_slice().chunks(2)` emprunte à `rows`. Avec `[11, 13, 17]`, des appels successifs à `next()` produisent `[11, 13]`, puis `[17]`, puis `Maybe.None`. Vous pouvez toujours lire le premier bloc après avoir obtenu le deuxième tant que `rows` reste vivant. L’interpréteur renvoie également le premier bloc exact, la première fenêtre glissante ou le premier morceau délimité par un prédicat.
Sur macOS, la compilation native peut également rejeter la cible de méthode de tranche pour `binary_search_by_key` ou l’appel du comparateur dans `sort_by`.

---

## Résumé des implémentations {#implementation-summary}

| Collection | Implémentation par défaut | Notes |
|---|---|---|
| `List<T>` | tampon contigu extensible, facteur = 2 | `@repr(contiguous, growth = N)` surchargeable |
| `Map<K,V>` | sondage de Robin Hood dans le source ; stockage d’interpréteur distinct | Voir [Prise en charge de Map](#map-support) ; le source et l’interpréteur utilisent des représentations d’entrée distinctes. |
| `Set<T>` | `Map<T, ()>` Robin Hood | enveloppe légère sur `Map<T, ()>` ; hérite de `Eq` et `Hash` indépendants de l’ordre |
| `Multiset<T>` | `Map<T, Int>` Robin Hood | total mis en cache `cardinality()` et nombre d’éléments distincts `distinct_len()` |
| `BTreeMap<K,V>` | arbre B de degré minimal 6 | jusqu’à onze clés par nœud |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | ordonné par `T: Ord` |
| `BinaryHeap<T>` | tas binaire adossé à un tableau | disposition binaire |
| `Deque<T>` | tampon circulaire | la rotation n’est qu’une mise à jour de pointeurs |

## Comparaison de complexité {#complexity-comparison}

| Collection | Recherche / Accès | Insertion | Suppression | Ajout / Retrait aux extrémités | Itération ordonnée |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` par indice ; `O(n)` recherche | `O(1)`* fin, `O(n)` milieu | `O(1)` fin / `swap_remove`, `O(n)` ordonnée | `O(1)`* fin, `O(n)` début | Ordre des indices |
| `Deque<T>` | `O(1)` par indice | `O(1)`* début/fin, `O(n)` milieu | `O(1)` début/fin, `O(n)` milieu | `O(1)`* aux deux extrémités | Ordre d’insertion / de file |
| `Map<K, V>` | `O(1)` moy. | `O(1)`* moy. | `O(1)` moy. | — | Non spécifié |
| `Set<T>` | `O(1)` moy. | `O(1)`* moy. | `O(1)` moy. | — | Non spécifié |
| `Multiset<T>` | `O(1)` moy. | `O(1)`* moy. | `O(1)` moy. | — | Non spécifié |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` min/max (`pop_first`/`pop_last`) | Ordre `Ord` croissant |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` consultation max/min | `O(log n)` | `O(log n)` extraction max/min | `O(log n)` | Via `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` moy. | `O(1)` moy. | `O(1)` moy. | `O(1)` éviction LRU | Ordre de récence |
| `Trie<V>` | `O(\|key\|)` octets | `O(\|key\|)` octets | `O(\|key\|)` octets | — | Parcours par préfixe |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` par tirage pondéré | `O(n)` construction (`from_weights`) | — | — | — |

*\* Complexité amortie sur les redimensionnements ou les étapes de compression de chemin.*

---

## Caches {#caches}

### `LruCache<K, V>` {#lrucache}

Insérer une clé égale remplace sa valeur et renvoie la valeur précédente.
`get(&mut self, key: &K) -> Maybe<V>` déplace l’entrée correspondante à la
position la plus récemment utilisée et renvoie une copie possédée (exigeant
`V: Clone`). `get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` marque
également une clé présente comme la plus récemment utilisée et met à jour
`hits()` / `misses()`, mais emprunte la valeur stockée de manière mutable sur
place sans exiger `V: Clone` — adapté aux mises à jour en place ou aux valeurs
à état qui n’implémentent pas `Clone` (la borne `@noescape` sur la clé garde le
`&mut V` renvoyé uniquement lié à `&mut self` ; terminez l’emprunt avant de
muter le cache via `insert`, `remove` ou `clear`). `peek` laisse la position de
l’entrée inchangée et renvoie une copie possédée (`V: Clone`). Les clés exigent
`Hash + Eq`. `remove` transfère la valeur stockée à l’appelant, y compris les
valeurs affines.

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    if let Maybe.Some(slot) = cache.get_mut(&10) {
        *slot += 5;
    }
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 105 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` fournit des compteurs en lecture seule `size()`, `hits()`, `misses()` et `evicted()`. Les deux caches ramènent toute capacité inférieure à un à un et préservent leurs compteurs après `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` définit la capacité et la durée de vie par défaut. `insert_with_ttl` définit la durée de vie d’une entrée individuelle. `get` vérifie l’échéance monotone et renvoie une référence vers la valeur stockée tant que l’entrée est active. Liez la requête avant de conserver un `Maybe<&V>` explicitement typé, et terminez d’utiliser la référence avant de muter le cache.

```verum
mount core.collections.ttl_cache.{TtlCache, TtlCacheConfig};
mount core.time.duration.Duration;

fn main() -> Int {
    let config = TtlCacheConfig.new(2, Duration.from_secs(300));
    let mut cache: TtlCache<Int, Int> = TtlCache.new(config);
    cache.insert(10, 100);
    cache.insert_with_ttl(20, 200, Duration.zero());
    let removed = cache.purge_expired();
    let query = 10;
    let found = match cache.get(&query) {
        Maybe.Some(value) => *value,
        Maybe.None => -1,
    };
    if removed == 1 && found == 100 { 0 } else { 1 }
}
```

`purge_expired()` renvoie le nombre d’entrées supprimées. Une recherche ou une purge qui supprime une entrée expirée incrémente `expired()`. L’éviction par capacité incrémente `evicted()`. Les autres statistiques utilisent les mêmes accesseurs que `LruCache`.

Sur les compilations natives macOS, le premier `insert(5, 19)` s’achève dans les deux caches et le LRU signale une taille de un. Le `get(&5)` suivant peut donner un résultat erroné dans l’un ou l’autre cache. L’interpréteur récupère 19 depuis les deux.

---

## Esquisses probabilistes {#probabilistic-sketches}

Le trio Bloom / HLL / Count-Min — des réponses en mémoire bornée à « X est-il là ? », « combien d’éléments distincts ? », « à quelle fréquence ? ». Chaque esquisse utilise un hachage à clé HMAC-SHA256 amorcé avec des clés CSPRNG par filtre via `core.random.secure.fill_secure`, de sorte que des entrées adverses ne peuvent pas dévier au-delà de la borne d’erreur théorique.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // éléments attendus
    1000,      // taux de faux positifs cible × 1 000 000 (0,1 %)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // vérification et insertion atomiques
bf.clear();                                 // nouvelle clé HMAC générée
```

Double hachage de Kirsch-Mitzenmacher : un appel HMAC → deux moitiés de 64 bits → k décalages de sondage via `h1 + i × h2 mod m`. Opération typique : ~150 ns de bout en bout.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 Kio, 0,81 % d’erreur
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Les esquisses fusionnables entre processus partagent une clé de 32 octets.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 avec correction par comptage linéaire sur les petites plages. La précision `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) contrôle le compromis mémoire et précision ; `DEFAULT_PRECISION` (`14`) correspond à la valeur par défaut de `PFCOUNT` dans Redis.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0,1 % d’erreur (ε) avec 99,9 % de confiance (1 - δ) — 76 Kio.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // peut surestimer mais jamais sous-estimer
```

Cormode & Muthukrishnan 2005. Largeur w = ⌈e / ε⌉, profondeur d = ⌈ln(1/δ)⌉. Cellules `UInt32` saturantes — aucun dépassement cyclique même sur des éléments très fréquents au-delà de 4 milliards d’observations.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` borne la capacité à au moins un. `offer(item)` conserve les `capacity()` premiers éléments. Une fois plein, il tire un rang non biaisé depuis la source aléatoire du système d’exploitation. Lorsque le rang est inférieur à la capacité, le nouvel élément remplace cet emplacement. La valeur de retour indique si cette proposition a conservé l’élément. Après avoir observé `n` éléments, chacun a une probabilité de rétention de `min(1, capacity / n)`.

```verum
mount core.collections.reservoir.Reservoir;

fn main() -> Int {
    let mut sample: Reservoir<Int> = Reservoir.new(1);
    if !sample.offer(17) { return 1; }
    let retained = sample.offer(33);
    let rows = sample.take();
    if (retained && rows[0] == 33) || (!retained && rows[0] == 17) { 0 } else { 1 }
}
```

`len()` compte les échantillons conservés et `seen()` compte les appels acceptés à `offer`, y compris les appels qui ont écarté leur entrée. Le compteur prend en charge toute la plage `UInt64`. Proposer un élément supplémentaire après `UInt64.MAX` observations déclenche une panique avant que l’échantillon ne change.

`reset()` détruit les éléments conservés, préserve la capacité et remet le compteur à zéro. `take()` consomme le réservoir et transfère ses échantillons, y compris des enregistrements affines, dans une `List<T>` possédée. Les éléments de l’échantillon n’ont pas besoin d’implémenter `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 160 nœuds virtuels par défaut (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Dérivation de position compatible Ketama — les positions des nœuds virtuels sont `sha256(node_name + "-" + decimal(vnode_idx))[..8]` en `UInt64` petit-boutiste. Compatible au niveau filaire avec Ketama de memcached, `ring_hash` de Redis et l’équilibreur de charge `ring_hash` d’Envoy.

L’ajout ou la suppression d’un nœud ne déplace que `key_count / node_count` entrées (la propriété de hachage cohérent). `nodes_for_key(key, N)` renvoie N nœuds distincts par ordre de préférence — le primaire en premier, puis les répliques.

---

## `AliasSampler` — échantillonnage pondéré en O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

La méthode d’alias de Walker (construite via l’algorithme à deux files en `O(n)` de Vose) tire des indices discrets selon des poids finis non négatifs arbitraires en temps `O(1)` par tirage en utilisant l’entropie CSPRNG (`random_u64` avec échantillonnage par rejet pour éliminer le biais modulo). Importez-la explicitement depuis `core.collections.alias_sampler` (non réexportée dans `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* tables de probabilité + d’alias */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // indice dans 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // clone de l’élément tiré
    public fn len(&self) -> Int;
}
```

`AliasError` implémente `Display`, `Debug`, `PartialEq` et `Eq`. Les poids peuvent ne pas être normalisés ; un poids nul n’est jamais tiré, tandis qu’une tranche vide ou un vecteur de poids tous nuls renvoie `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Statut de conformité actuel"}
`core.collections.alias_sampler` porte le statut **partial** dans l’inventaire de conformité : ses suites unitaires, par propriétés, d’intégration et de régression passent sous l’interpréteur (variantes de `AliasError` et métadonnées de l’échantillonneur), tandis que la parité AOT native plus large reste suivie séparément.
:::

---

## `UnionFindInt` et `UnionFind<T>` — Union-Find (ensembles disjoints) {#unionfindint-and-unionfind-disjoint-set-union}

Utilisez une forêt d’ensembles disjoints pour suivre les composantes connexes au fil de l’arrivée des arêtes. Une union réussie fusionne deux composantes. Répéter l’union renvoie `false`. Les requêtes permettent de déterminer l’appartenance, la taille d’une composante ou le représentant partagé par chaque membre.

### Clés entières denses {#dense-integer-keys}

`UnionFindInt.new(n)` crée une composante pour chaque entier dans `0..n`. Un emprunt partagé peut inspecter la forêt avec `representative`. Avec un emprunt exclusif, `find` compresse également le chemin, rendant les requêtes ultérieures plus rapides.

```verum
mount core.collections.union_find.UnionFindInt;

fn connected(forest: &UnionFindInt, left: Int, right: Int) -> Bool {
    forest.representative(left) == forest.representative(right)
}

fn main() -> Int {
    let mut forest = UnionFindInt.new(4);
    assert(forest.union(0, 1));
    assert(forest.union(2, 3));
    assert(!connected(&forest, 0, 3));
    assert(forest.union(1, 2));
    assert(connected(&forest, 0, 3));
    assert(forest.component_size(3) == 4);
    forest.clear();
    assert(forest.component_count() == 4);
    0
}
```

### Clés génériques {#generic-keys}

`UnionFind<T>` accepte des clés implémentant `Hash` et `Eq`. Il stocke chaque clé distincte une seule fois et résout les collisions de hachage par égalité. Une forêt d’entiers dense suit les composantes. Seul `find`, qui renvoie une clé possédée, exige `T: Clone`.

```verum
mount core.collections.union_find.UnionFind;

fn main() -> Int {
    let mut forest: UnionFind<Int> = UnionFind.new();
    forest.make(41);
    forest.make(41);
    assert(forest.len() == 1);
    assert(forest.union(41, 93));
    assert(forest.same_set(&41, &93));
    assert(forest.component_count() == 1);
    assert(forest.find(&41) == forest.find(&93));
    assert(forest.component_size(&500) == 1);
    assert(forest.len() == 2);
    0
}
```

`make` enregistre une clé et `union` enregistre les deux extrémités. Les requêtes traitent une clé non enregistrée comme son propre singleton et laissent inchangé le nombre de clés enregistrées. Le représentant peut changer après une union. Utilisez `same_set` pour tester l’appartenance.

### Coûts des opérations {#operation-costs}

| Opération | Forêt dense |
| --- | --- |
| `representative` via un emprunt partagé | `O(log n)` dans le pire cas par union par rang |
| `find`, `union`, `same_set`, `component_size` | `O(α(n))` amorti avec compression de chemin |
| `len`, `component_count` | `O(1)` |
| `clear` sur `UnionFindInt` | `O(n)` |

Les opérations génériques hachent également chaque clé interrogée et comparent les clés qui partagent son hachage. Lorsque chaque clé a le même hachage, une recherche peut examiner toutes les clés enregistrées.

---

## Défauts ouverts dans les collections {#open-defects-in-collections}

Les contrôles enregistrés sur tables peuplées identifient trois familles de défaillances. Ces résultats s’appliquent à la surface testée de l’interpréteur ; ils n’établissent pas une couverture native complète.

| Défaut | Où il apparaît | Preuve |
|---|---|---|
| L’accès à la disposition source peut échouer : `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | inclut les tables peuplées ; la méthode et le chemin comptent | échecs d’accès aux champs ; voir [Prise en charge de Map](#map-support) |
| `clone` et `partition` peuvent déclencher un piège | copie et partitionnement d’une table | déréférencement nul dans `Map.clone` et `Map.partition` |
| `extend` ne trouve pas du tout `next` sur son récepteur | fusion d’une table dans une autre | la table arrive là où un itérateur était attendu |

`entry` possède également un contrôle en échec sur table peuplée. Une table vide ne suffit pas à expliquer la défaillance.

Les opérations de base de recherche et de mise à jour disposent d’une couverture dans l’interpréteur. Cela n’établit pas l’exactitude pour chaque opération d’entrée, assistant d’itérateur, changement de capacité ou chemin d’exécution natif ; consultez [Prise en charge de Map](#map-support).

Les itérateurs de clés et de valeurs, y compris `keys_list()` et `values_list()`, disposent d’une couverture d’exécution dans l’interpréteur. La copie de table reste une limitation distincte : `Data.merge` dans `core.base.data` appelle `Map.clone` et peut rencontrer sa défaillance.

### Contournements {#workarounds}

`to_entries()` répond correctement, de sorte qu’une recherche produisant des paires revient à un filtrage sur son résultat. Pour du code de la forme `entry`, utilisez `get` suivi de `insert` lorsqu’une recherche et une mise à jour séparées conviennent à l’opération.

### Contrôles fonctionnels ciblés {#focused-working-controls}

Ces comportements disposent de contrôles d’exécution individuels :

* **`Map.get` en cas d’absence** produit `Maybe.None`.
* **`Map.get_mut`** produit `Maybe.None` en cas d’absence et une référence mutable en cas de correspondance. Le remplacement scalaire et la mutation de variantes imbriquées sont visibles lors d’une recherche ultérieure sous l’interpréteur.
* **`Map.contains_key`** répond `true` pour une clé présente et `false` pour une clé absente.
* **L’égalité sur `Text`** pour des littéraux identiques octet pour octet vaut `true`, et `false` pour des littéraux différents.
* **`Text.from_utf8_unchecked`** construit un `Text` dont `as_bytes().len()` correspond à `len()` — deux octets en entrée, deux octets en sortie.
* **`Reservoir.offer`** utilise l’entropie du système d’exploitation fournie par `random_u64`.

Utilisez les contrôles exécutables et les audits par module liés pour évaluer l’API et le backend d’exécution pertinents.

## Architecture des collections {#collection-architecture}

La couverture varie selon les modules de collections sous l’interpréteur ; le tableau résume les surfaces prises en charge et les limitations connues.

| Module | État | Limitations connues |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | utilisable | [Reservoir](#reservoir) décrit le remplacement, le transfert et le dépassement de compteur. |
| `toposort` | partiel | [Collections de graphes](#graph-collections) décrit l’ordonnancement et la couverture native macOS. |
| `heap` | utilisable | `Heap.into_inner` ne distribue pas sur un récepteur générique |
| `set` | utilisable | `into_list` et `extract_if` |
| `map` | partiel | [Prise en charge de Map](#map-support) décrit les limitations de recherche, mutation, entrées et itérateurs. |
| `list` | utilisable | `List.of`, `from_elem`, `fill` et les assistants de mélange |
| `slice` | utilisable | `position` distribue vers la mauvaise méthode |
| `multiset` | limité | `iter()` ne distribue pas à travers l’enveloppe |
| `trie` | partiel | L’interpréteur prend en charge les opérations exactes et par préfixe. L’exécution native macOS a des limites pour les clés de tableau fixe et la recherche du plus long préfixe. [Trie d’octets](#byte-trie) |
| `btree` | partiel | L’interpréteur prend en charge l’insertion, la recherche mutable, la suppression d’entrées stockées et l’extraction aux deux extrémités lors des scissions et fusions de nœuds. L’exécution native sur macOS peut provoquer une faute lors d’un programme qui fait croître la table sur plusieurs scissions de nœuds. |
| `bloom` / `hyperloglog` / `count_min` | limité | l’assistant de hachage qu’ils partagent ne se résout pas entre frontières de modules |
| `alias_sampler` | limité | la construction est bloquée par le même défaut de résolution |

Les trois structures probabilistes et `alias_sampler` partagent une même cause : un appel qui traverse une frontière de module est résolu par identifiant numérique au sein du module producteur, de sorte qu’un corps de bibliothèque standard atteint transitivement — dont le programme n’a jamais monté directement le module d’origine — peut atterrir sur une fonction sans rapport. Tous quatre partagent cette limitation de résolution d’appels inter-modules.

---

## Voir aussi {#see-also}

- **[base](/fr/docs/stdlib/base)** — protocole `Iterator` et adaptateurs.
- **[text](/fr/docs/stdlib/text)** — `Text` (« collection de scalaires Unicode » sémantique).
- **[math](/fr/docs/stdlib/math)** — vecteurs de bits de largeur fixe (`core.math.bitvec.BitVec`) et collections mathématiques.
- **[sync](/fr/docs/stdlib/sync)** — enveloppes de verrouillage (`Mutex<List<T>>`, etc.).
- **[Langage → motifs](/fr/docs/language/patterns)** — motifs de tranche, d’enregistrement et de reste sur ces types.