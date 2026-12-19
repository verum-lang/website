---
sidebar_position: 2
title: collections
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — toutes les collections sémantiquement honnêtes."
status: partial
locale: "fr"
canonicalId: "stdlib/collections"
canonicalSha256: "4e8fb8f10ed4c0e1"
slug: "/fr/docs/stdlib/collections"
---

# `core.collections` — Listes, tables associatives, ensembles, files doubles {#core-collections-lists-maps-sets-deques}

Structures de données sémantiquement honnêtes. Vous dialoguez avec le protocole ; le compilateur choisit l'implémentation.

## Statut des modules {#module-status}

Chaque module `core.collections.*` porte un statut de conformité explicite afin que vous sachiez sur quoi vous pouvez compter aujourd'hui par rapport à ce qui est encore en cours de développement. Ce statut constitue la table de vérité de la surface d'API du module telle qu'exercée par `core-tests/collections/<module>/` sous `verum test --interp` (interpréteur VBC de Niveau 0) et `verum test --aot` (LLVM AOT de Niveau 1).

:::note{title="Couverture des backends"}

Les statuts des modules enregistrent la couverture de conformité, et non la garantie que toutes les opérations sur les collections concordent entre l'interpréteur et l'exécution native. Les audits par module couvrent des sous-ensembles différents ; utilisez les limitations spécifiques à chaque API et à chaque backend lors du choix d'un mode d'exécution.

**Limitation connue :** l'allocation native de `List<Byte>` peut renvoyer un handle invalide sur le chemin de réduction puis ré-agrandissement (*shrink-and-regrow*). Ne vous fiez pas au redimensionnement natif des listes d'octets en production tant que ce chemin n'est pas vérifié. Les vérifications de réduction, d'ajout (`push`), de réservation et de préservation des valeurs pour `List<Byte>` et `List<Int>` vides et non vides réussissent sous l'interpréteur. Ces résultats couvrent ces opérations, et non chaque méthode de `List` ou une autre collection.

:::

| Statut | Signification |
|---|---|
| **complete** | Tout ce qu'exige **stable**, plus le niveau de couverture fixé par l'inventaire de conformité pour sa note maximale : lois algébriques vérifiées par des tests de propriétés, intégration inter-stdlib vérifiée et conclusions d'audit du module corrigées ou assignées. L'achèvement exige également des vérifications de bout en bout tant dans l'interpréteur que dans le backend natif AOT ; **stable** seul n'implique pas cela. |
| **stable** | La suite couverte réussit sous l'interpréteur. La couverture native doit être indiquée séparément ; ce statut n'établit pas de parité entre backends. Voir la [convention de statut partagée](./status-convention.md#status-keywords). |
| **partial** | Seul un sous-ensemble de l'API dispose d'une couverture mesurée. Consultez les limitations propres à chaque backend avant utilisation ; un test réussi ou non ignoré ne constitue pas à lui seul une garantie de sûreté en production. |
| **regression-only** | Le module est bloqué par des défauts en amont dans la stdlib ou le langage. Les tests d'API publique ne réussissent pas encore — seules des régressions marquées `@ignore` existent pour figer les formes de bogues. À éviter en production jusqu'à promotion. |
| **undocumented** | La documentation de cette référence fait autorité, mais le module n'a pas encore été acheminé dans la suite de conformité `core-tests/`. La page actuelle constitue un instantané au mieux du code source ; elle peut diverger du comportement à l'exécution. |
| **unverified** | La suite de conformité n'a pas été exécutée sur ce module, donc rien sur sa ligne ne constitue une mesure. Distinct d'**undocumented** : le module EST acheminé dans `core-tests/`, mais aucun résultat n'a été enregistré depuis la vérification de vivacité qui a commencé à en exiger un. |

| Module | Statut | Suite de conformité |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — les vérifications de réduction/ré-agrandissement et de réservation dans l'interpréteur préservent les valeurs `Byte` et `Int`. L'allocation native des listes d'octets reste peu sûre sur ce chemin ; voir la limitation du backend ci-dessus. La couverture des autres méthodes reste partielle. |
| `map.vr` | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — la couverture dans l'interpréteur inclut la recherche, l'insertion, la suppression et la mutation via `get_mut`. Les opérations d'entrée (`entry`), les assistants d'itération et la copie de table restent incomplets. Voir [Prise en charge de Map](#map-support). La couverture native n'est pas établie par les résultats de l'interpréteur. |
| `set.vr` | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — 23 tests unitaires + 10 tests de propriétés + 5 tests d'intégration + 4 régressions épinglées. `Set.insert` renvoie `Bool` (auparavant `Unit`) ; `Set.union` / `Set.intersection` déréférencent automatiquement l'élément recherché par référence CBGR. |
| `multiset.vr` | **partial** | Les constructeurs, les requêtes par emprunt, l'algèbre des comptes et la rétention interrompue réussissent dans l'interpréteur. L'insertion native de doublons avec une clé affine peut signaler un compte erroné. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr` | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — la suite de conformité active est verte sous l'interpréteur. Sections 8 à 14 ajoutées (`get` / `get_mut` après bouclage circulaire / `contains` / vidage+remplissage / `with_capacity` / cas limites de singleton / `push_front` répétés / vidage complet puis remplissage / alternance ajout-retrait). L'ordre des champs de la déclaration de type stdlib correspond à l'allocation d'interception à l'exécution. |
| `heap.vr` | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — la construction, `push_pop` et `replace` dans chaque variante, `try_push`, les singletons, l'insertion dans les deux ordres, les doublons, les conversions de liste, `clear` et le drainage en masse sont tous couverts. L'implémentation interne a abandonné les lectures par pointeur brut au profit des accesseurs indexés sûrs. |
| `btree.vr` | partial | L'interpréteur prend en charge l'insertion, la recherche mutable et la suppression sur des tables peuplées. Les tests exercent les divisions de racine, les fusions et l'ordonnancement de clés définies par l'utilisateur. [Tests B-tree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) |
| `slice.vr` | **partial** | L'accès par emprunt, la recherche par clé, le tri stable d'éléments affines, les blocs successifs (`chunks`) et le premier résultat des itérateurs de fenêtre et de découpage sont couverts dans l'interpréteur. [Utilitaires de tranches](#slice-utilities-slice-vr) |
| `lru.vr` | **partial** | La récence, les collisions et les valeurs de remplacement possédées sont couvertes dans l'interpréteur. [Caches](#caches) |
| `ttl_cache.vr` | **partial** | L'emprunt de valeurs actives, l'expiration à l'échéance, la purge et l'éviction par capacité sont couverts dans l'interpréteur. [Caches](#caches) |
| `bloom.vr` | **regression-only** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — `BloomFilter.try_new` et les variantes d'erreur sont couverts. |
| `hyperloglog.vr` | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — les constructeurs, les constantes de précision, la variante d'erreur et le cas de discordance de précision de `merge` sont tous couverts. |
| `count_min.vr` | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — la construction et l'algèbre d'erreurs sont couvertes. |
| `reservoir.vr` | **partial** | [Réservoir](#reservoir) couvre le remplissage, le remplacement uniforme, la propriété, la réinitialisation et la limite du compteur de flux. |
| `consistent_hash.vr` | **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — 5 tests unitaires + 5 tests de propriétés + 2 tests d'intégration + 4 PASS-GUARD + 1 test épinglé `@ignore` sur anneau peuplé. La surface sur anneau vide (`new` / `with_virtual_nodes` / `node_count` / `position_count` / `node_for_key` sur vide / `nodes_for_key` sur vide / `DEFAULT_VIRTUAL_NODES`) est verte ; l'intégration de `add_node` est différée en attente de l'accessibilité de `Text.from`. |
| `adjacency_list.vr` | **partial** | Les sommets isolés, les arêtes parallèles, les boucles sur soi-même et les listes d'arêtes empruntées sont couverts dans l'interpréteur. [Collections de graphes](#graph-collections) |
| `alias_sampler.vr` | **regression-only** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — 1 test unitaire + 1 test de propriété + 1 test d'intégration + 4 régressions. La construction d'`AliasSampler` est bloquée par le RNG + la disposition d'enregistrement enveloppe. Surface fonctionnelle : variante `AliasError`. |
| `toposort.vr` | **partial** | L'interpréteur couvre l'ordre de dépendance stable, les collisions, les arêtes dupliquées, les cycles et le parcours consommant des clés possédées. [Collections de graphes](#graph-collections) |
| `trie.vr` | **partial** | La recherche exacte, l'énumération de préfixes, les clés vides et la propriété de valeurs affines sont couvertes dans l'interpréteur. [Trie d'octets](#byte-trie) |
| `union_find.vr` | Forêts denses et génériques | [Requêtes partagées, compression et collisions de clés](#unionfindint-and-unionfind-disjoint-set-union) |

### Trie d'octets {#byte-trie}

`Trie<V>` accepte des tranches d'octets arbitraires, y compris la clé vide. `insert` renvoie la valeur précédente pour une correspondance exacte. `remove` transfère cette valeur à l'appelant et laisse les clés plus longues accessibles. L'une comme l'autre opération acceptent des valeurs qui ne sont pas `Clone`. `contains` ne teste qu'une clé exacte.

`get`, `longest_prefix` et `entries_with_prefix` renvoient des copies possédées et exigent `V: Clone`. La recherche du plus long préfixe peut renvoyer la clé vide en dernier recours. L'énumération de préfixes renvoie des clés complètes dans un ordre non spécifié et parcourt les branches profondes de manière itérative.

Sur macOS arm64, l'insertion, l'énumération et la suppression d'une clé de 2048 octets adossée à une liste fonctionnent en code natif. Une recherche du plus long préfixe après le peuplement de plusieurs clés apparentées peut provoquer une faute d'accès mémoire. Le compilateur natif peut également rejeter les clés en tableau fixe lors de leur conversion en tranches d'octets.

### Collections de graphes {#graph-collections}

`AdjacencyList<V, L>` préserve l'ordre d'insertion des sommets. `add_edge` enregistre les deux extrémités, préserve les arêtes parallèles dans leur ordre d'insertion et déplace l'étiquette dans l'arête. Pour un sommet isolé, `out_edges_ref(&v)` renvoie `Some` avec une liste vide. Un sommet inconnu produit `None`. Les listes d'arêtes restent empruntées au graphe.

`TopoGraph<N>` stocke chaque nœud distinct une seule fois. Les nœuds implémentent `Hash + Eq`. Lorsque les condensats correspondent, le graphe compare les clés par égalité. Les arêtes répétées comptent pour un seul prérequis. Chaque vague de nœuds prêts suit l'ordre d'insertion des sommets. Un cycle renvoie `TopoError.Cycle` avec des étiquettes telles que `"node 0"` correspondant aux positions d'insertion en base zéro des nœuds non résolus, y compris les nœuds dont les prérequis dépendent d'un cycle.

`toposort()` renvoie des copies possédées et exige `N: Clone`. `append_sorted(&mut output)` consomme le graphe et déplace les valeurs d'origine après le préfixe de sortie existant. Un cycle laisse l'ensemble de la sortie inchangé.

Sur macOS, un client natif qui vérifie les étiquettes d'arêtes parallèles et un autre qui trie des clés d'enregistrement ayant des condensats égaux peuvent renvoyer des résultats différents de ceux de l'interpréteur.

### Structures de données principales {#core-data-structures}

| Fichier | Contenu |
|---|---|
| `list.vr` | `List<T>` + adaptateurs (`ListIter`, `Drain`, `Chunks`, `Windows`, …) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `Keys`, `Values`, `Drain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (sac à hachage avec multiplicités strictement positives) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, itérateurs d'intervalle |
| `slice.vr` | utilitaires de tranches — `slice_iter`, `chunks`, `windows`, `split_at` |

### Caches et esquisses probabilistes {#caches-probabilistic-sketches}

| Fichier | Contenu |
|---|---|
| `lru.vr` | `LruCache<K,V>` — LRU pur borné en capacité |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL par entrée |
| `bloom.vr` | `BloomFilter` — ensemble probabiliste « X est-il présent ? » |
| `hyperloglog.vr` | `HyperLogLog` — cardinalité « combien d'éléments distincts ? » |
| `count_min.vr` | `CountMinSketch` — fréquence « combien de fois X a-t-il été vu ? » |
| `reservoir.vr` | `Reservoir<T>` — échantillon en flux uniforme par l'algorithme R |
| `consistent_hash.vr` | `ConsistentHashRing` — distribution compatible Ketama |

Chaque collection déclare les protocoles disponibles pour ses types d'éléments. Par exemple, `List<T>` implémente `IntoIterator`, et `list.iter()` renvoie un `ListIter<T>` qui implémente `Iterator`. Un `Set<T>` exige `T: Hash + Eq` pour l'itération. Les sections de chaque collection précisent les bornes requises pour le clonage, la comparaison et le hachage. Des collections égales doivent produire le même condensat même lorsque leurs ordres d'insertion diffèrent, si leur égalité ignore l'ordre d'insertion.

---

## `List<T>` — tableau dynamique {#list-dynamic-array}

### Stockage possédé et éléments empruntés {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` et `Deque<T>` possèdent leur stockage sous-jacent. Leurs pointeurs d'allocation ne font pas à eux seuls qu'un résultat possédé emprunte les variables locales de son appelant. Le compilateur distingue ce stockage des références portées par les types réels des éléments, des clés ou des valeurs : renvoyer `List<Int>` diffère de renvoyer `List<&Int>` dont les éléments empruntent encore d'autres valeurs. Les enregistrements imbriqués et les alias de type préservent cette distinction.

Posséder l'allocation ne prolonge pas la durée de vie d'une vue sur celle-ci. Une fonction de rappel renvoyant une référence dans une collection doit conserver la durée de vie de la collection, et une collection de références ne peut pas survivre à ses référents. Les mêmes règles s'appliquent lorsque les déclarations proviennent d'un `cog` compilé. Un type utilisateur portant le même nom court n'hérite pas du contrat de stockage d'une collection standard.

### Opérations {#operations}

Ajouter ou retirer à la fin s'effectue en temps O(1) amorti. L'indexation s'effectue en O(1). L'insertion au milieu s'effectue en O(n) car les éléments suivants sont déplacés.

| Opération | Exigences sur les éléments | Résultat |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formate chaque élément et insère le séparateur entre éléments adjacents. Une liste vide produit un texte vide. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Additionne les éléments clonés de gauche à droite, en commençant par `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Multiplie les éléments clonés de gauche à droite, en commençant par `T.one()`. |
| `rows.flatten()` | `List<List<T>>` avec `T: Clone` | Renvoie une nouvelle `List<T>` contenant les éléments clonés de chaque ligne dans l'ordre. Les lignes vides ne contribuent aucun élément. |

### Construction {#construction}

| Opération | Résultat |
| --- | --- |
| `List.new()` | Une liste vide. Une annotation `List<T>` englobante peut fournir le type d'élément. |
| `List.with_capacity(n)` | Une liste vide disposant d'espace pour les éléments demandés. Un échec d'allocation déclenche une panique. |
| `List<T>.try_with_capacity(n)` | Un `Result<List<T>, AllocError>`. Une capacité négative produit `AllocError.CapacityOverflow`. |
| `List.from(array)` | Transfère les éléments d'un tableau possédé dans une liste selon l'ordre source. |
| `List.from_slice(slice)` | Clone les éléments d'une tranche empruntée dans une liste. |

Un tableau contenant des valeurs affines est consommé par `List.from`. Utilisez `List.from_slice(&values[..])` pour cloner les éléments tout en conservant le tableau d'origine. Une liste peut également contenir des références exclusives indépendantes vers leurs valeurs d'origine.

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

Une réservation réussie laisse la longueur inchangée. Si une liste stocke des références, l'agrandissement de son tampon préserve leurs référents. Un emprunt d'un emplacement d'élément doit se terminer avant toute opération susceptible de déplacer le tampon. Le constructeur spécialisé peut apparaître directement dans une expression `match`, y compris lorsque le type d'élément est une référence.

`[1, 2, 3]` construit un littéral de tableau. `[0; 10]` répète son élément dix fois. La construction par littéral de tableau utilise la déclaration canonique de la collection et son opération de construction prise en charge. Un type utilisateur nommé `List`, des arguments de type génériques ou un marqueur `ArrayCoercible` ne suffisent pas à eux seuls à accorder cette opération.

Une fonction ou une fermeture renvoyant `List<T>` peut copier un tableau numérique compact produit directement dans une nouvelle liste prenant en charge l'agrandissement. Cette conversion comporte des [limites spécifiques aux frontières de retour](../language/types.md#returning-an-array-as-a-list) ; elle ne s'applique pas à toute expression de type tableau ni aux arguments de fonction.

### Capacité et taille {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` et `Deque.len()` peuvent être appelés depuis une `pure fn`, y compris lorsque le conteneur détient des éléments affines. Tous deux empruntent le conteneur et laissent ses éléments vivants.

### Accès {#access}

| Opération | Résultat | Hors limites ou vide |
|---|---|---|
| `xs[i]` | Élément à l'indice `i` | Panique |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Utilisez un accesseur mutable pour modifier un élément sur place. Une recherche réussie donne à l'appelant un accès exclusif à cet emplacement. La liste peut croître ou être déplacée à nouveau après la dernière utilisation de l'emprunt. Les indices négatifs renvoient également `None`.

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

`xs.as_ptr()` renvoie `*const T`. Avec un accès exclusif, `xs.as_mut_ptr()` renvoie `*mut T`. Gardez le propriétaire en vie et l'allocation stable pendant l'utilisation d'un pointeur. La plage initialisée contient `xs.len()` éléments. Une liste de capacité nulle peut renvoyer un pointeur nul.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` et les littéraux ayant une destination déclarée `List<Byte>` stockent des octets consécutifs. Le code générique obtient la même disposition lorsque son type d'élément se résout en `Byte`. Ces listes peuvent fournir une plage d'octets brute à une fonction étrangère.

Une liste fournie par un hôte ou chargée depuis du bytecode peut stocker chaque octet dans un emplacement de valeur plus large. Les deux méthodes de pointeur vérifient le pas (*stride*) avant de délivrer une plage multi-éléments. L'indexation, l'itération et les tranches empruntées fonctionnent également avec ces emplacements plus larges. Pour obtenir des octets consécutifs à partir d'une telle liste, créez un propriétaire compact et copiez les éléments.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Pour d'autres types d'éléments, une API étrangère exige également son propre encodage scalaire ou d'enregistrement. Un pointeur vers une allocation d'emplacements de valeur Verum expose la représentation de cette allocation.

### Mutation {#mutation}

| | |
|---|---|
| `xs.push(value)` | Ajoute un élément à la fin. |
| `xs.try_push(value) -> Result<(), AllocError>` | En cas d'échec d'agrandissement, renvoie l'erreur d'allocateur et conserve les éléments et la capacité existants. La valeur rejetée est libérée. |
| `xs.pop() -> Maybe<T>` | Extrait par déplacement le dernier élément. |
| `xs.pop_front() -> Maybe<T>` | Extrait par déplacement le premier élément. Une liste vide renvoie `None`. |
| `xs.append(&mut other)` | Déplace tous les éléments à la fin dans l'ordre. La liste vidée conserve sa capacité. |
| `xs.split_off(at) -> List<T>` | Déplace le suffixe commençant à `at` dans une nouvelle liste. |
| `xs.extract_if(predicate) -> List<T>` | Déplace les éléments correspondants dans une nouvelle liste. Les deux listes préservent leur ordre d'origine. Si le prédicat panique, la liste source conserve tous ses éléments. |
| `xs.insert(index, value)` | Déplace la valeur dans la liste et décale les éléments suivants d'une position vers la droite. |
| `xs.remove(index) -> T` | Extrait par déplacement l'élément stocké et décale les éléments suivants vers la gauche. Les références portées par la valeur renvoyée empruntent toujours leurs référents d'origine. |
| `xs.swap_remove(index) -> T` | Extrait par déplacement l'élément à `index` et comble le vide avec le dernier élément en temps O(1). |
| `xs.swap(i, j)` | Échange deux éléments sur place. Des indices égaux laissent la liste inchangée. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | étend à partir d'un itérateur |
| `xs.retain(\|x\| pred(x))` | ne conserve que les éléments correspondants |
| `xs.dedup()` | supprime les doublons consécutifs (`T: PartialEq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`, plus rapide, non stable |
| `xs.reverse()` |  |
| `xs.fill(value)` | Emprunte la valeur et la clone une fois par élément. Exige `T: Clone`. |
| `xs.fill_with(\|\| make())` | Appelle le générateur une fois par élément. Une liste vide n'effectue aucun appel. |
| `xs.resize(new_len, value)` | `T: Clone` |

`swap` et `swap_remove` paniquent tous deux sur un indice hors limites. Leur récepteur `@noescape &mut self` limite l'emprunt exclusif de la liste à l'appel. Si vous supprimez un élément d'une `List<&Int>`, la référence renvoyée emprunte toujours l'entier d'origine.

### Découpage en tranches {#slicing}

```verum
xs[a..b]              // panique sur une plage hors limites
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Pour `T: Clone`, `xs.take(n)`, `xs.skip(n)` et `xs.slice(start, end)` renvoient chacun une `List<T>` possédée indépendamment. Ils appellent `clone()` de l'élément une fois par position sélectionnée, dans l'ordre source. Un résultat vide n'appelle aucune méthode sur les éléments. Les deux bornes de `slice` sont bornées à la liste et la fin est exclusive.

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

Un itérateur possédant une liste déplace ses éléments. Pour une `List<(Int, &Int)>`, chaque paire conserve sa référence vers l'entier d'origine. La collecte de ces paires préserve les deux références dans leur ordre d'origine.

:::caution{title="Certaines de ces méthodes renvoient des adresses du tas au lieu d'éléments"}
Vérifié au Niveau 0 sur `[1, 2, 3, 4]`, et la séparation ne se trouve pas là où on pourrait l'imaginer :

| Répond correctement | Répond avec des pointeurs ou pire |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` lit une chaîne sans rapport dans le tas. Les longueurs et les séparateurs sont justes d'un bout à l'autre, ce qui permet à cela de passer inaperçu dans un test de fumée : seuls les ÉLÉMENTS sont faux.

**Pourquoi la séparation tombe-t-elle ainsi.** L'enregistrement déclaré de `List` et sa disposition à l'exécution divergent — le runtime conserve `len` à l'emplacement 0, et un corps de la stdlib qui indexe depuis le champ pointeur de l'enregistrement résout un `Int` comme un pointeur. Les méthodes qui répondent correctement le font parce que l'interpréteur les INTERCEPTE avec une implémentation native, de sorte que leurs corps ne s'exécutent jamais. On dénombre 41 interceptions de ce type contre 96 méthodes qui touchent le pointeur.

En attendant que cela soit corrigé, préférez les formes interceptées ci-dessus et vérifiez toute méthode renvoyant une liste sur laquelle vous comptez en affichant son résultat une fois.
:::

`xs.drain(start, end)` retire immédiatement l'intervalle semi-ouvert. La liste reste utilisable pendant que ses éléments retirés sont consommés depuis l'une ou l'autre extrémité. La libération de l'itérateur libère chaque élément restant une seule fois. Les deux bornes doivent satisfaire `0 <= start <= end <= xs.len()`. Une plage vide laisse la liste intacte.

**Le groupe inférieur alloue.** `List` n'implémente pas `Iterator` — `chunks`, `windows` et `enumerate` sont des méthodes de `List` elle-même et chacune construit l'intégralité du résultat avant de le renvoyer, si bien que `xs.chunks(n)` sur une liste d'un million d'éléments alloue l'équivalent d'un million d'éléments en blocs, que vous les consommiez tous ou non. Les formes paresseuses existent et sont accessibles via `iter()`, qui implémente `Iterator` :

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — paresseux
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — paresseux
xs.iter().enumerate()     // paresseux
```

### Recherche {#searching}

```verum
xs.contains(&value) -> Bool                 // T: PartialEq
xs.position(|x| pred(x)) -> Maybe<Int>
xs.rposition(|x| pred(x)) -> Maybe<Int>
xs.binary_search(&value) -> Result<Int, Int>   // T: Ord
xs.binary_search_by(|probe| cmp)
xs.binary_search_by_key(&target, |x| key(x))
xs.partition_point(|x| pred(x)) -> Int
```

### Conversion {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // clone dans une nouvelle List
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

### Piège — `swap_remove` détruit l'ordre {#pitfall-swapremove-destroys-order}

`swap_remove(i)` s'exécute en O(1) car il échange avec le dernier élément. Si l'ordre compte, utilisez `remove(i)` (O(n)).

---

## `Map<K, V>` — table de hachage {#map-hash-map}

Table de hachage avec `K: Hash + Eq`. L'[implémentation source](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr) utilise le sondage de Robin Hood ; l'interpréteur utilise une représentation d'exécution distincte. Voir [Prise en charge de Map](#map-support) pour les limitations d'API qui en découlent.

Deux tables sont considérées égales lorsqu'elles contiennent les mêmes clés et que chaque valeur correspondante est égale, quel que soit l'ordre d'insertion. `V: PartialEq` prend en charge la comparaison. `V: Eq` dote en outre la table d'une égalité réflexive. Les clés et les valeurs peuvent participer sans implémenter `Debug`.

Les signatures et formes d'appel de cette section sont des extraits de référence, pas des programmes autonomes. Pour un exemple complet de recherche, consultez le [livre de recettes des collections](/fr/docs/cookbook/collections#map-values-and-mutable-access).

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
m.get_mut(&key) -> Maybe<&mut V>       // exige K: Clone
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panique si absent
```

`get` prend sa clé par valeur et renvoie `V` dans `Maybe` ; il ne renvoie pas une référence vers l'emplacement de valeur de la table. Ce n'est pas la promesse d'une copie profonde : des valeurs contenant des références peuvent toujours aliaser d'autres objets. `get_mut` emprunte la clé et, lorsqu'elle est présente, renvoie une référence mutable vers la valeur stockée. Remplacer `*value` via cette référence met à jour la table d'origine.

Gardez la table en vie et terminez l'emprunt renvoyé avant d'insérer, de supprimer ou de vider des entrées, de réserver de la capacité, de réduire ou de reconstruire autrement sa table. Ces opérations peuvent supprimer ou déplacer des emplacements. Modifier la valeur stockée via `&mut V` n'autorise pas une modification concurrente de la structure de la table. Il s'agit d'une exigence de validité ; cela ne signifie pas que toute utilisation d'une référence périmée est actuellement détectée.

### Mutation {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // renvoie l'ancienne valeur s'il y en a une
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter produit (K, V)
```

Avec `m.insert_if_absent(key, value)`, une clé absente renvoie `Result.Ok` avec une référence mutable vers la valeur nouvellement stockée. Une clé déjà présente préserve la clé et la valeur stockées. Dans ce cas, `Result.Err` renvoie à l'appelant la valeur fournie. Terminez l'emprunt mutable avant de supprimer des entrées ou de réserver de la capacité.

### Prise en charge de Map {#map-support}

Des vérifications ciblées dans l'interpréteur couvrent les clés présentes et absentes, le remplacement scalaire via `get_mut` et la mutation à l'intérieur de valeurs de variantes imbriquées. Un `get` ultérieur observe l'entrée modifiée. Cela n'établit pas une prise en charge complète de `Map`.

Les méthodes source et la représentation d'exécution ne partagent pas encore une même disposition d'entrée : la source utilise des emplacements contenant clé, valeur, condensat et distance de sondage, tandis que l'interpréteur stocke des paires clé/valeur.

L'API `entry` et d'autres méthodes qui accèdent à la disposition source, notamment `get_key_value` et `remove_entry`, restent incomplètes. Les échecs ne se limitent pas aux tables vides. Un `get` réussi n'établit pas que ces méthodes puissent lire correctement la même table. Les assistants d'itération et la copie de table présentent également des limitations distinctes listées sous [défauts ouverts](#open-defects-in-collections).

Utilisez `get` ou `get_or` suivi de `insert` pour le code d'insertion ou mise à jour ; le [livre de recettes](../cookbook/collections.md#the-entry-api) montre ce motif. Ces résultats de l'interpréteur n'établissent ni la prise en charge native AOT, ni la prise en charge générale de l'API `entry`, ni l'application de chaque règle d'invalidation d'emprunt.

### API Entry — insertion ou mise à jour sans double recherche {#entry-api-insert-or-update-without-double-lookup}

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
occ.insert(value) -> V             // renvoie l'ancienne valeur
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

Chaque appel à `next()` sur un drain de table déplace une clé et une valeur occupées vers l'appelant. Libérer le drain prématurément libère les entrées restantes. La table vide conserve sa capacité pour des insertions ultérieures.

`keys()` et `values()` renvoient des itérateurs. Appelez `next()` pour les faire avancer ; l'épuisement renvoie `Maybe.None`. `keys_list()` et `values_list()` collectent les valeurs possédées dans des listes et exigent `Clone` pour le type d'élément correspondant. Pour un itérateur de clés ou de valeurs, `len()` compte les entrées encore disponibles. Un appel réussi à `next()` réduit ce compte d'une unité. Un itérateur sur une table vide a une longueur nulle. Ces opérations disposent d'une couverture dans l'interpréteur pour les tables peuplées et vides.

L'interpréteur lit les deux champs sur place et calcule 76 dans cet exemple. Sur macOS, le programme natif se termine par une erreur de segmentation.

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

**L'ordre d'itération est NON SPÉCIFIÉ.** `Map` utilise l'adressage ouvert avec des pierres tombales (*tombstones*) et `resize` déplace les entrées, de sorte que l'ordre dépend des condensats et de l'historique des insertions — mesuré : insérer `zebra, apple, mango, kiwi` et itérer sur les clés donne `mango kiwi apple zebra`. Rien dans `core/collections/map.vr` ne promet le contraire, et l'implémentation de `Hash` ci-dessous est délibérément indépendante de l'ordre pour la même raison. Triez les clés lorsque vous avez besoin d'un ordre, et ne comparez jamais l'itération d'une `Map` à un littéral dans un test.

L'itération partagée conserve la propriété dans la table. Les clés et valeurs affines peuvent être inspectées via les références renvoyées, y compris lorsque plusieurs clés partagent un condensat. `into_iter()` transfère la propriété de chaque clé et valeur à l'appelant.

`iter_mut()` emprunte la table de manière exclusive et produit une clé partagée et une valeur mutable. Une écriture via la valeur renvoyée modifie l'entrée vue par `get()`. `values_mut()` produit la valeur mutable seule. Gardez la table en vie jusqu'à ce que son itérateur et ses entrées empruntées soient terminés. `drain()` supprime les entrées et produit des paires possédées.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Esquisses de l'API Entry {#entry-api-sketches}

Ces esquisses de référence décrivent l'API `entry` déclarée et conservent la [limitation de l'interpréteur](#map-support) ci-dessus.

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

### Piège — muter pendant l'itération {#pitfall-mutating-while-iterating}

N'insérez, ne supprimez, ne videz ni ne redimensionnez la table tant que son itérateur est en cours d'utilisation. Collectez les modifications et appliquez-les après l'itération, ou utilisez `retain`.

---

## `Set<T>` — ensemble par hachage {#set-hash-set}

`T: Hash + Eq`.

### Construction {#construction-2}

| Constructeur | Résultat |
|---|---|
| `Set.new()` | Un ensemble vide |
| `Set.with_capacity(cap)` | Un ensemble vide pouvant accueillir au moins `cap` éléments |
| `Set.from(values)` | Un ensemble contenant les valeurs distinctes du tableau |

### Taille et accès {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // renvoie la valeur stockée
```

`s.iter()` emprunte l'ensemble et a pour type d'élément `&T`. `s.into_iter()` et `s.drain()` produisent tous deux des éléments possédés. L'insertion d'un doublon renvoie `false` et préserve la clé stockée. Cloner un ensemble dont les éléments implémentent `Clone` produit un ensemble indépendant. Sur macOS, les programmes natifs qui créent et copient un `Set<Text>` ou stockent des clés dotées d'un destructeur personnalisé peuvent se terminer brutalement pendant l'exécution.

Un drain d'ensemble saute les clés supprimées. Après épuisement, les appels ultérieurs à `next()` renvoient `Maybe.None`.

`find(predicate)` renvoie `Maybe.Some` avec la première clé correspondante dans l'ordre de parcours, ou `Maybe.None` lorsque le prédicat ne correspond à aucune clé. La référence renvoyée emprunte la clé stockée à l'ensemble.

### Mutation {#mutation-2}

```verum
s.insert(value) -> Bool        // true si elle était nouvelle
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // supprime + renvoie la valeur stockée
s.replace(value) -> Maybe<T>   // remplace si présente
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` insère une clé absente et renvoie `Maybe.None`. Pour une clé égale, l'ensemble stocke la clé entrante et renvoie la clé précédente dans `Maybe.Some`. `into_list()` consomme l'ensemble et renvoie ses clés dans un ordre non spécifié. La liste conserve la propriété de chaque clé stockée. Les deux opérations acceptent des clés affines qui implémentent `Hash` et `Eq`.

### Algèbre ensembliste {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — un NOUVEL ensemble, pas un itérateur
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Toutes quatre renvoient directement un `Set<T>`**, construit de manière gloutonne — `union` clone `self` et insère les éléments de l'autre ensemble. Ce ne sont pas des vues paresseuses, il n'y a rien à `.collect()`, et `Set<T>` ne possède pas de `.copied()`. Chacune exige donc `T: Clone`.

`a.extend_from_set(&b)` ajoute des clés et préserve le représentant dans `a` lorsque les ensembles contiennent des clés égales. `a.remove_from_set(&b)` supprime leurs clés communes. `a.symmetric_difference_update(&b)` supprime les clés communes et ajoute les clés présentes uniquement dans `b`. Chaque mise à jour emprunte l'ensemble source pendant la durée de l'appel.

L'intersection sur place `a.retain_from_set(&b)` supprime toute clé de `a` n'ayant aucune clé égale dans `b`. Chaque clé survivante conserve sa valeur d'origine dans l'ensemble récepteur. Cette opération accepte également des clés affines.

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
implement<T: Hash + Eq + Clone>     Clone   for Set<T>;
implement<T: Hash + Eq>             Default for Set<T>;
implement<T: Hash + Eq>             Eq      for Set<T>;
implement<T: Hash + Eq>             Hash    for Set<T>;  // indépendant de l'ordre
implement<T: Hash + Eq + Debug>     Debug   for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display for Set<T>;  // {a, b, c}
```

Les implémentations de `Eq` et `Hash` sont indépendantes de l'ordre — deux ensembles ayant les mêmes éléments mais un ordre d'insertion différent sont égaux et produisent le même condensat. L'implémentation délègue au `Map<T, ()>` sous-jacent afin que la sémantique d'ensemble découle naturellement des invariants indépendants de l'ordre de la table.

---

## `Multiset<T>` — sac par hachage avec multiplicités {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Généralisation de `Set<T>` : chaque élément porte une **multiplicité** entière ≥ 1. Insérer une valeur déjà présente → la multiplicité augmente ; supprimer → décrémente ; atteindre zéro évince l'entrée.

Adossé à `Map<T, Int>` exactement comme `Set<T>` est adossé à `Map<T, ()>` — même hachage Robin-Hood, mêmes opérations en O(1) amorti par élément.

### Deux tailles distinctes {#two-distinct-sizes}

Les multi-ensembles ont deux notions naturelles de « taille », toutes deux exposées :

| Méthode | Renvoie | Coût |
|---|---|---|
| `distinct_len()` | nombre d'éléments uniques (= \|support\|) | O(1) |
| `cardinality()` | somme des multiplicités (Σ comptes) | O(1) — mis en cache |

La méthode dépréciée `len()` n'est **pas** fournie afin d'imposer le choix — `Set.len()` n'a qu'une réponse, `Multiset.len()` en aurait deux ; forcer l'appelant à choisir évite des bogues silencieux de taille erronée.

### Construction {#construction-3}

| Constructeur | Comportement |
|---|---|
| `Multiset.new()` | Crée un sac vide. |
| `Multiset.with_capacity(cap)` | Préalloue des compartiments pour des clés distinctes. |
| `Multiset.try_with_capacity(cap)` | Renvoie le sac ou une `AllocError`. Un dépassement de capacité conserve la taille demandée. |
| `Multiset.from(values)` | Prend un tableau de clés et compte chaque occurrence. |
| `Multiset.from_counts(pairs)` | Prend un tableau de paires clé et compte. Les comptes positifs s'additionnent. Les comptes nuls ou négatifs ne contribuent rien. |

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

Les équivalents faillibles (`try_insert`, `try_insert_n`, `try_reserve`) renvoient `Result<_, AllocError>` au lieu de paniquer lors de l'agrandissement.

### Opérations algébriques {#algebraic-operations}

Algèbre standard des multi-ensembles (Knuth TAOCP §4.6.3) sur (ℕ, +, max, min) :

| Op | Sémantique par élément | Notation |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (somme disjointe de multi-ensembles) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` suivent les définitions des multi-ensembles (respectivement multiplicité ≤ pour chaque élément, ≥ pour chaque élément, aucun support partagé).

### Itération {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distincts + multiplicité
m.distinct_iter()              // Iterator<&T>                  — distincts uniquement
m.to_list()       -> List<T>   // déploie selon la multiplicité (cardinality entrées)
m.to_count_list() -> List<(T, Int)>   // (élément, compte) sans déploiement
```

Les deux curseurs prêtent les clés stockées. Créer un autre sac possédé avec les méthodes algébriques ou déployer son contenu avec `to_list` ou `to_count_list` exige `T: Clone`.

Si un prédicat de `retain` lève une exception, les entrées déjà rejetées restent supprimées. Le sac conserve la multiplicité totale correcte des clés survivantes.

Sur macOS, l'ajout de trois occurrences d'une clé affine déjà présente deux fois peut renvoyer une multiplicité erronée dans un exécutable natif. L'interpréteur renvoie cinq.

### Statistiques {#statistics}

```verum
m.mode() -> Maybe<&T>          // élément de plus grande multiplicité (égalités départagées arbitrairement)
```

### Quand choisir Multiset plutôt que Set {#when-to-choose-multiset-vs-set}

* **Set** — identité / appartenance uniquement ; « x est-il présent ? ».
* **Multiset** — comptage de fréquences ; « combien de fois x s'est-il produit ? ». Agrégations statistiques, déduplication avec comptes, sémantique de sac MVCC, structures de multi-ensembles simpliciaux, multi-ensembles de sous-holons fractals.

### Implémentations de protocoles {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone for Multiset<T>;
implement<T: Hash + Eq>         Eq    for Multiset<T>;   // même multiplicité pour chaque élément
implement<T: Hash + Eq + Debug> Debug for Multiset<T>;   // Multiset {a×2, b×3}
```

L'égalité de `Multiset` est structurelle — même support, même multiplicité par élément. Deux multi-ensembles ayant les mêmes éléments mais un ordre d'insertion différent sont égaux.

---

## `Deque<T>` — file à double extrémité {#deque-double-ended-queue}

Tampon circulaire. Ajout et retrait en O(1) aux deux extrémités.

| | |
|---|---|
| `Deque.new()` |  |
| `Deque.with_capacity(cap)` |  |
| `let q = [1, 2, 3]` |  |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = avant
q[i]                      // panique si hors limites
q.iter() / q.iter_mut() / q.into_iter() / q.drain(range)
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

À utiliser en FIFO (`push_back` + `pop_front`) ou en LIFO (`push_back` + `pop_back`).

Retirer un élément à l'avant d'une `Deque<&Int>` renvoie la référence stockée. Cette référence peut survivre à la file lorsque son référent lui survit. Renvoyer une référence vers un entier local qui a été placé dans la file est rejeté.

`Deque.from_iter(cursor)` consomme le curseur et ajoute chaque élément dans l'ordre renvoyé par `next()`. Une file peut conserver des références que le curseur détenait vers des valeurs externes. Une référence vers le curseur consommé survivrait à son stockage et est rejetée.

`q.split_off(at)` déplace le suffixe dans une nouvelle file dans son ordre d'origine. Les `at` premiers éléments restent dans `q`. Le découpage prend en charge les éléments affines et panique si `at` est négatif ou dépasse `q.len()`.

`q.truncate(n)` libère les éléments excédentaires à l'arrière et conserve la capacité allouée. Une longueur négative vide la file.

`q.resize(n, &value)` appelle `value.clone()` une fois par élément ajouté. Réduire la taille libère les éléments depuis l'arrière. `q.intersperse(&separator)` clone les éléments dans une nouvelle file et insère un clone du séparateur entre chaque paire. Un clone peut conserver une référence vers sa source, de sorte que l'exemplaire emprunté doit survivre à toute référence de ce type dans le résultat.

`q.fold(seed, step)` visite les éléments de l'avant vers l'arrière. Chaque appel à `step` prend l'accumulateur précédent par valeur et emprunte l'élément courant. Une file vide renvoie la valeur initiale (`seed`). Les références portées par cette valeur initiale, empruntées à un élément ou capturées par la fonction de rappel conservent leurs durées de vie d'origine.

`q.is_sorted()` compare des éléments adjacents dans l'ordre logique. La fonction de comparaison passée à `is_sorted_by` et la fonction de clé passée à `is_sorted_by_key` empruntent les éléments d'origine. Ces opérations fonctionnent également avec des éléments affines.

`q.extract_if(predicate)` visite chaque élément de l'avant vers l'arrière. Elle déplace les éléments correspondants dans une liste et conserve les autres dans la file. Les deux conservent leur ordre d'origine. Si le prédicat lève une exception, chaque élément reste à son emplacement d'origine.

`q.dedup()` conserve le premier élément de chaque séquence de valeurs égales et renvoie le nombre d'éléments supprimés. `dedup_by` fournit le test d'égalité, et `dedup_by_key` compare les clés du dernier élément conservé et de l'élément courant. Si une fonction de comparaison ou de clé lève une exception, la file conserve tous ses éléments d'origine dans l'ordre.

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
h.drain()                 // drain non ordonné ; HeapDrain
h.drain_sorted()          // produit dans l'ordre du tas ; HeapDrainSorted
h.into_sorted_list() -> List<T>   // croissant ; `to_list` conserve l'ordre du tas
h.iter()                  // non ordonné
```

`push_pop(value)` renvoie l'entrée lorsque le tas est vide ou que l'entrée est au moins aussi élevée que son maximum courant. Sinon, il renvoie l'ancien maximum et conserve l'entrée. `replace(value)` conserve toujours l'entrée et renvoie le maximum précédent sous forme de `Maybe<T>`. Sur un tas non vide, `PeekMut.replace(value)` consomme la garde et renvoie directement l'ancien maximum. Les trois opérations transfèrent la propriété de l'élément renvoyé et acceptent des valeurs affines qui implémentent `Ord`.

`BinaryHeap.from_list(items)` consomme la liste et construit le tas dans son allocation existante en temps linéaire. `into_sorted_list()` renvoie les éléments en ordre croissant dans cette allocation. Ces opérations ainsi que `heap.extract_if(predicate)` déplacent des éléments, y compris des valeurs affines. L'extraction rétablit l'ordre du tas pour les éléments conservés. Si le prédicat panique, le tas conserve tous ses éléments.

`BinaryHeap.from_iter(cursor)` collecte les éléments et construit un tas en temps linéaire. `extend` et `try_extend` insèrent des éléments dans le tas existant. Des éléments égaux conservent leur multiplicité lors du dépilement.

`heap.iter()` visite les éléments dans l'ordre du tas. Le premier appel à `next()` sur un tas max non vide produit une référence vers son plus grand élément. La référence emprunte le tas et peut survivre au curseur local qui l'a produite.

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

Pour un « min selon une clé personnalisée », enveloppez les valeurs dans `Reverse<T>` :

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse((3, "three".to_string())));
h.push(Reverse((1, "one".to_string())));
let Reverse((k, v)) = h.pop().unwrap();  // (1, "one")
```

### Implémentations de protocoles {#protocol-implementations-2}

| bornes | protocole | type | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `Eq` | `BinaryHeap<T>` | compare les éléments dans l'ordre de priorité |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | hache les éléments par ordre croissant |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |

L'égalité et le hachage classent les positions des éléments et laissent les tas intacts. Des tas ayant les mêmes éléments et multiplicités sont égaux et produisent le même condensat quel que soit leur ordre d'insertion.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — ordonnés {#btreemap-btreeset-ordered}

Un B-arbre maintient les clés dans l'ordre défini par `K: Ord`. Chaque nœud contient jusqu'à onze clés. Lorsqu'un nœud est plein, l'insertion le scinde et déplace la clé médiane et sa valeur dans le parent.

L'insertion et la suppression déplacent clés et valeurs. Une clé affine requiert une implémentation d'`Ord` et la valeur peut également être affine. Une clé égale remplace la valeur stockée. `insert` renvoie la valeur précédente dans `Maybe.Some` et préserve le nombre d'entrées. Insérer une nouvelle clé renvoie `Maybe.None`. `get(&key)` utilise le même ordonnancement et renvoie `Maybe.None` lorsque la clé est absente.

`get_mut(&key)` renvoie une référence mutable vers la valeur pour une clé existante. Muter la valeur empruntée met à jour l'entrée sur place. `remove_entry(&key)` supprime l'entrée dont la clé est égale à l'argument. La paire renvoyée contient la clé stockée et sa valeur. Les deux opérations renvoient `Maybe.None` lorsque la clé est absente. `pop_first()` supprime la plus petite entrée et `pop_last()` supprime la plus grande.

`iter_mut()` visite les entrées dans l'ordre des clés. Chaque paire emprunte sa clé partagée et sa valeur mutable au même nœud de l'arbre. La mise à jour de la valeur est visible via un `get` ultérieur, y compris lorsque la clé s'ordonne selon un seul de ses champs.

`keys_list()` clone les clés, `values_list()` clone les valeurs et `to_entries()` clone les deux champs de chaque paire. Les trois listes suivent l'ordre des clés. Un clone peut emprunter un champ de l'entrée stockée. L'arbre doit rester en vie tant que cette référence est utilisée.

`filter` et `partition` appellent le prédicat une fois par entrée dans l'ordre des clés. Le filtrage ne clone que les entrées qui satisfont le prédicat. `fold` visite les entrées dans le même ordre. Une valeur transformée peut emprunter un champ de l'entrée d'origine. Gardez l'arbre en vie pendant l'utilisation de ce champ.

`into_iter()` consomme l'arbre et produit ses entrées stockées dans l'ordre des clés. Une table produit `(K, V)` et un ensemble produit `T`. Libérer l'itérateur libère ses entrées restantes. Une référence stockée reste utilisable tant que son référent est en vie. Utilisez `iter()` pour emprunter les entrées et conserver l'arbre pour des opérations ultérieures.

`drain()` vide la table et produit ses paires clé-valeur stockées dans l'ordre des clés. La table peut accepter de nouvelles entrées pendant que l'itérateur drain est encore utilisé. `into_keys()` et `into_values()` consomment la table et renvoient les clés ou valeurs stockées dans le même ordre. `destination.append(&mut source)` déplace les entrées dans la destination et vide la source. Pour des clés égales, la destination conserve sa clé stockée et prend la valeur de la source.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Ici `previous` vaut `Maybe.Some(34)`, `current` vaut `Maybe.Some(73)` et `prices.len()` vaut `1`.

### Opérations communes (`BTreeMap` et `BTreeSet`) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` |  |
| `.get(&k) / .get_mut(&k)` |  |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | trié croissant |
| `.keys() / .values() / .values_mut()` | table uniquement |
| `.into_iter()` | consomme l'arbre et produit des entrées possédées |
| `.drain()` | draine toutes les entrées |
| `.retain(\|k, v\| pred) / \|v\| pred` |  |
| `.clear()` |  |

### Opérations ordonnées {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // plus petite
m.last_key_value()  -> Maybe<(&K, &V)>    // plus grande
m.pop_first() -> Maybe<(K, V)>
m.pop_last()  -> Maybe<(K, V)>

m.range(lo..hi)                  // itérateur sur l'intervalle (réfs partagées)
m.iter_mut()  m.values_mut()     // l'itération mutable porte sur toute la table
m.split_off(&key) -> BTreeMap<K,V>   // scinde en deux moitiés
```

### API Entry {#entry-api}

Même forme que l'API `entry` de `Map` (`or_insert`, `or_insert_with`, `and_modify`, `or_default`).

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
| recherche par clé, ordre quelconque | `Map<K,V>` (hachage) |
| recherche par clé **+** itération ordonnée | `BTreeMap<K,V>` |
| appartenance à un ensemble, ordre quelconque | `Set<T>` |
| appartenance à un ensemble **+** itération ordonnée / requêtes d'intervalle | `BTreeSet<T>` |
| file FIFO/LIFO | `Deque<T>` |
| file de priorité | `BinaryHeap<T>` (ou envelopper dans `Reverse` pour un tas min) |
| « juste une liste » | `List<T>` |

---

## Utilitaires de tranches (`slice.vr`) {#slice-utilities-slice-vr}

> **Statut : regression-only**.
> `&[T]` est le type au niveau source pour « vue empruntée sur une suite contiguë de `T` », mais dans le runtime VBC, les récepteurs de tranches portent un type d'exécution `List`, de sorte que les méthodes déclarées dans `implement<T> [T] { ... }` qui ne sont PAS AUSSI présentes sur `List<T>` sont acheminées via `CallM` et paniquent avec `method 'List.<name>' not found`. La surface fonctionnelle — les méthodes disposant d'une implémentation parallèle sur `List<T>` — est testée pour sa conformité sous `--interp` :
>
> | Méthode | Conformité |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | vert |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | vert |
> | `min`, `max`, `contains` | vert |
> | `iter()` → `SliceIter.next()` | vert |
>
> La surface réservée aux tranches — `eq_slice`, `cmp_slice`, `to_list`, `binary_search`, `partition_point`, `position` / `rposition`, `is_sorted`, `starts_with` / `ends_with` — est bloquée dans l'attente de la correction architecturale donnant à `&[T]` un type d'exécution distinct (ou apprenant à la génération de code à émettre `Call(Slice.<m>_fid)` plutôt que `CallM` lorsque le type statique du récepteur est `&[T]`). Défauts épinglés dans `core-tests/collections/slice/regression_test.vr` §A–§E.

`&[T]` est le type partagé pour « vue empruntée sur une suite contiguë de `T` ». Les méthodes `.iter()` et l'indexation de toutes les collections produisent des tranches là où cela a du sens.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // glissant, taille n, WindowsIter
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // itérateur de sous-tranches
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: PartialEq
s.starts_with(&prefix) / s.ends_with(&suffix)
s.as_ptr() / s.as_mut_ptr() -> *const/mut T    // pont unsafe
```

`List<T>.as_slice()` et `List<T>.as_mut_slice()` vous fournissent `&[T]` / `&mut [T]` pour interagir avec des fonctions acceptant des tranches.

### Échanger des éléments de part et d'autre d'une coupure {#exchanging-elements-across-a-split}

Pour une tranche mutable, `split_at_mut(middle)` renvoie la partie avant `middle` et la partie commençant à cette position. Les deux parties empruntent le même propriétaire. Un élément de chaque partie peut être passé à `swap` dans le même appel. Couper à zéro laisse la première partie vide. Couper à la longueur laisse la seconde vide.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Une tranche dispose également d'une méthode `swap(a, b)`. Les deux indices sont relatifs à cette tranche. Des indices égaux laissent l'élément en place, et tout indice hors de la tranche déclenche une assertion de bornes.

### Recherche et tri de tranches empruntées {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` prend une requête empruntée et une fonction qui extrait une clé ordonnée de chaque élément. La tranche doit déjà être triée selon cette clé. Une correspondance renvoie `Result.Ok(index)` sur un élément correspondant. Une absence renvoie `Result.Err(index)` à la position d'insertion, y compris à l'une ou l'autre extrémité.

`sort_by` et `sort_by_key` préservent l'ordre d'origine des éléments égaux. Ils comparent des éléments empruntés et les déplacent par échange, de sorte que des éléments et des clés affines peuvent participer. Leur stockage temporaire est proportionnel à la longueur de la tranche et contient des positions entières.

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

`rows.as_slice().chunks(2)` emprunte à `rows`. Avec `[11, 13, 17]`, les appels successifs à `next()` produisent `[11, 13]`, puis `[17]`, puis `Maybe.None`. Vous pouvez encore lire le premier bloc après avoir obtenu le second tant que `rows` reste en vie. L'interpréteur renvoie également le premier bloc exact, la première fenêtre glissante ou le premier morceau délimité par un prédicat. Sur macOS, la compilation native peut également rejeter la cible de méthode de tranche pour `binary_search_by_key` ou l'appel au comparateur dans `sort_by`.

---

## Synthèse des implémentations {#implementation-summary}

| Collection | Implémentation par défaut | Notes |
|---|---|---|
| `List<T>` | tampon contigu extensible, facteur = 2 | `@repr(contiguous, growth = N)` surchargeable |
| `Map<K,V>` | sondage de Robin Hood dans le source ; stockage distinct dans l'interpréteur | Voir [Prise en charge de Map](#map-support) ; une représentation d'entrée partagée n'est pas encore établie. |
| `Set<T>` | Swiss-set | identique à `Map` |
| `BTreeMap<K,V>` | B-arbre de degré minimum 6 | jusqu'à onze clés par nœud |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | ordonné selon `T: Ord` |
| `BinaryHeap<T>` | tas binaire sur tableau | 4-aire en cours d'évaluation |
| `Deque<T>` | tampon circulaire | la rotation n'effectue qu'une mise à jour de pointeur |

---

## Voir aussi {#see-also}

- **[base](/fr/docs/stdlib/base)** — protocole `Iterator` et adaptateurs.
- **[text](/fr/docs/stdlib/text)** — `Text` (sémantiquement « collection de scalaires Unicode »).
- **[sync](/fr/docs/stdlib/sync)** — enveloppes de verrouillage (`Mutex<List<T>>`, etc.).
- **[Langage → motifs](/fr/docs/language/patterns)** — motifs de tranche, d'enregistrement et de reste sur ces types.

---

## Caches {#caches}

### `LruCache<K, V>` {#lrucache}

L'insertion d'une clé égale remplace sa valeur et renvoie la valeur précédente. `get` déplace l'entrée correspondante à la position utilisée le plus récemment. `peek` laisse sa position inchangée. Les deux renvoient une copie possédée et exigent `V: Clone`. Les clés exigent `Hash + Eq`. `remove` transfère la valeur stockée à l'appelant, y compris pour les valeurs affines.

```verum
mount core.collections.lru.LruCache;

fn main() -> Int {
    let mut cache: LruCache<Int, Int> = LruCache.new(2);
    cache.insert(10, 100);
    cache.insert(20, 200);
    let value = cache.get(&10).unwrap_or(-1);
    cache.insert(30, 300);
    if value == 100 && !cache.contains(&20) && cache.stats().evicted() == 1_u64 {
        0
    } else { 1 }
}
```

`stats()` fournit des compteurs en lecture seule `size()`, `hits()`, `misses()` et `evicted()`. Les deux caches ramènent toute capacité inférieure à un à un et préservent leurs compteurs à travers `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` définit la capacité et la durée de vie par défaut. `insert_with_ttl` définit la durée de vie d'une entrée individuelle. `get` vérifie l'échéance monotone et renvoie une référence vers la valeur stockée tant que l'entrée est active. Liez la requête avant de conserver un `Maybe<&V>` explicitement typé, et terminez d'utiliser la référence avant de muter le cache.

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

`purge_expired()` renvoie le nombre d'entrées supprimées. Une recherche ou une purge qui supprime une entrée expirée incrémente `expired()`. L'éviction par capacité incrémente `evicted()`. Les autres statistiques utilisent les mêmes accesseurs que `LruCache`.

Sur les compilations natives macOS, le premier `insert(5, 19)` réussit dans les deux caches et le LRU signale une taille de un. Le `get(&5)` suivant peut donner un résultat incorrect dans l'un ou l'autre cache. L'interpréteur récupère 19 dans les deux.

---

## Esquisses probabilistes {#probabilistic-sketches}

Le trio Bloom / HLL / Count-Min — réponses à mémoire bornée aux questions « X est-il là ? », « combien de distincts ? », « à quelle fréquence ? ». Hachage à clé HMAC-SHA256 avec des clés issues d'un CSPRNG par filtre ; des entrées malveillantes ne peuvent pas faire dévier au-delà de la borne d'erreur théorique.

:::caution{title="Aucun des trois ne se construit au Niveau 0"}
Vérifié. `BloomFilter.new(...)`, `HyperLogLog.new(12)` et `CountMinSketch.with_target(...)` s'arrêtent tous au constructeur :

```text
Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

Il s'agit de la clé CSPRNG décrite au paragraphe précédent : tous trois s'amorcent à partir de `random.secure.fill_secure`, et cet appel ne se résout pas depuis l'intérieur de la bibliothèque standard. La même fonction appelée directement depuis votre propre programme fonctionne — `fill_secure(&mut buf)` remplit une `List<Byte>` de quatre octets, 4 sur 4 non nuls — donc le générateur aléatoire fonctionne et le câblage non. Rien de ce que vous pouvez passer à ces constructeurs ne permet de l'éviter.

Tout ce qui suit décrit la surface prévue, et la couverture des variantes d'erreur citée par le tableau de conformité est réelle ; le chemin actif ne l'est pas.
:::

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // éléments attendus
    1000,      // taux de faux positifs cible × 1 000 000 (0,1 %)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // vérification et positionnement atomiques
bf.clear();                                 // nouvelle clé HMAC générée
```

Double hachage de Kirsch-Mitzenmacher : un appel HMAC → deux moitiés de 64 bits → k décalages de sondage via `h1 + i × h2 mod m`. Opération typique : ~150 ns de bout en bout.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 Kio, 0,81 % d'erreur
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Les esquisses fusionnables entre processus partagent une clé de 32 octets.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 avec correction de comptage linéaire pour les faibles cardinalités. La précision `p ∈ [4, 16]` contrôle le compromis mémoire/précision : p=14 est la valeur par défaut de Redis PFCOUNT.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0,1 % d'erreur (ε) avec 99,9 % de confiance (1 - δ) — 76 Kio.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // peut surestimer mais jamais sous-estimer
```

Cormode & Muthukrishnan 2005. Largeur w = ⌈e / ε⌉, profondeur d = ⌈ln(1/δ)⌉. Cellules u32 saturantes — aucun dépassement cyclique même pour des éléments très fréquents au-delà de 4 milliards d'observations.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` borne la capacité à au moins un. `offer(item)` conserve les `capacity()` premiers éléments. Une fois plein, il tire un rang sans biais depuis la source aléatoire du système d'exploitation. Lorsque le rang est inférieur à la capacité, le nouvel élément remplace cet emplacement. La valeur de retour indique si cette offre a retenu l'élément. Après avoir observé `n` éléments, chacun a une probabilité de rétention de `min(1, capacity / n)`.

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

`len()` compte les échantillons retenus et `seen()` compte les appels acceptés à `offer`, y compris les appels qui ont écarté leurs entrées. Le compteur prend en charge toute la plage `UInt64`. Proposer un élément de plus après `UInt64.MAX` observations déclenche une panique avant que l'échantillon ne change.

`reset()` libère les éléments retenus, préserve la capacité et remet le compteur à zéro. `take()` consomme le réservoir et transfère ses échantillons, y compris les enregistrements affines, dans une `List<T>` possédée. Les éléments de l'échantillon n'ont pas besoin de `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 160 vnodes par défaut (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Dérivation de positions compatible Ketama — les positions des nœuds virtuels sont `sha256(node_name + "-" + decimal(vnode_idx))[..8]` en u64 petit-boutiste (LE). Compatible au niveau binaire avec memcached Ketama, Redis ring_hash et l'équilibreur de charge Envoy `ring_hash`.

L'ajout ou la suppression d'un nœud ne déplace que `key_count / node_count` entrées (la propriété du hachage cohérent). `nodes_for_key(key, N)` renvoie N nœuds distincts par ordre de préférence — le primaire d'abord, puis les réplicas.

---

## `UnionFindInt` et `UnionFind<T>` — Structure d'ensembles disjoints {#unionfindint-and-unionfind-disjoint-set-union}

Utilisez une forêt d'ensembles disjoints pour suivre les composantes à mesure que les arêtes arrivent. Une union réussie fusionne deux composantes. Répéter l'union renvoie `false`. Les requêtes permettent de déterminer l'appartenance, la taille de la composante ou le représentant partagé par chaque membre.

### Clés entières denses {#dense-integer-keys}

`UnionFindInt.new(n)` crée une composante pour chaque entier dans `0..n`. Un emprunt partagé permet d'inspecter la forêt avec `representative`. Avec un emprunt exclusif, `find` compresse également le chemin, rendant les requêtes suivantes moins coûteuses.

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

`UnionFind<T>` accepte les clés implémentant `Hash` et `Eq`. Il stocke chaque clé distincte une seule fois et résout les collisions de hachage par égalité. Une forêt d'entiers dense suit les composantes. Seul `find`, qui renvoie une clé possédée, exige `T: Clone`.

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

`make` enregistre une clé et `union` enregistre les deux extrémités. Les requêtes traitent une clé non enregistrée comme son propre singleton et laissent inchangé le nombre de clés enregistrées. Le représentant peut changer après une union. Utilisez `same_set` pour tester l'appartenance.

### Coûts des opérations {#operation-costs}

| Opération | Forêt dense |
| --- | --- |
| `representative` via un emprunt partagé | `O(log n)` au pire cas grâce à l'union par rang |
| `find`, `union`, `same_set`, `component_size` | `O(α(n))` amorti avec compression de chemin |
| `len`, `component_count` | `O(1)` |
| `clear` sur `UnionFindInt` | `O(n)` |

Les opérations génériques hachent également chaque clé interrogée et comparent les clés qui partagent son condensat. Lorsque toutes les clés ont le même condensat, une recherche peut examiner toutes les clés enregistrées.

---

## Défauts ouverts dans les collections {#open-defects-in-collections}

Les contrôles enregistrés sur tables peuplées identifient trois familles de défaillances. Ces résultats s'appliquent à la surface testée dans l'interpréteur ; ils n'établissent pas une couverture native complète.

| Défaut | Où il apparaît | Preuve |
|---|---|---|
| L'accès à la disposition source peut échouer : `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | inclut les tables peuplées ; la méthode et le chemin comptent | échecs d'accès aux champs ; voir [Prise en charge de Map](#map-support) |
| `clone` et `partition` peuvent provoquer une trappe | copie et partitionnement d'une table | un déréférencement nul à `Map.clone` et `Map.partition` |
| `extend` ne trouve pas du tout `next` sur son récepteur | fusion d'une table dans une autre | la table arrive là où un itérateur était attendu |

`entry` possède également un contrôle en échec sur table peuplée. Une table vide ne suffit pas à expliquer la défaillance.

Les opérations de base de recherche et de mise à jour disposent d'une couverture dans l'interpréteur. Cela n'établit pas l'exactitude pour chaque opération d'entrée, assistant d'itération, changement de capacité ou chemin d'exécution natif ; consultez [Prise en charge de Map](#map-support).

Les itérateurs de clés et de valeurs, y compris `keys_list()` et `values_list()`, disposent d'une couverture d'exécution dans l'interpréteur. La copie de table reste une limitation distincte : `Data.merge` dans `core.base.data` appelle `Map.clone` et peut rencontrer sa défaillance.

### Solutions de contournement {#workarounds}

`to_entries()` répond correctement, de sorte qu'une recherche produisant des paires s'écrit comme un filtre dessus. Pour du code de forme `entry`, utilisez `get` suivi de `insert` lorsqu'une recherche et une mise à jour séparées conviennent à l'opération.

### Contrôles ciblés fonctionnels {#focused-working-controls}

Ces comportements disposent de contrôles d'exécution individuels :

* **`Map.get` sur un échec** produit `Maybe.None`.
* **`Map.get_mut`** produit `Maybe.None` sur un échec et une référence mutable sur un succès. Le remplacement scalaire et la mutation de variantes imbriquées sont visibles lors d'une recherche ultérieure sous l'interpréteur.
* **`Map.contains_key`** répond `true` pour une clé présente et `false` pour une clé absente.
* **L'égalité de `Text`** sur des littéraux identiques octet pour octet vaut `true`, et `false` sur des littéraux différents.
* **`Text.from_utf8_unchecked`** construit un `Text` dont `as_bytes().len()` correspond à `len()` — deux octets en entrée, deux octets en sortie.
* **`Reservoir.offer`** utilise l'entropie du système d'exploitation fournie par `random_u64`.

Utilisez les contrôles exécutables et les audits liés par module pour évaluer l'API et le backend d'exécution concernés.

## Architecture des collections {#collection-architecture}

Toutes les collections ne sont pas prêtes au même niveau. Voici ce qui fonctionne aujourd'hui sous l'interpréteur, et ce vers quoi se tourner à la place lorsque ce n'est pas le cas.

| Module | État | Ce qui ne fonctionne pas encore |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Réservoir](#reservoir) décrit le remplacement, le transfert et le dépassement du compteur. |
| `toposort` | partial | [Collections de graphes](#graph-collections) décrit l'ordonnancement et la couverture native macOS. |
| `heap` | usable | `Heap.into_inner` ne dispatche pas sur un récepteur générique |
| `set` | usable | `into_list` et `extract_if` |
| `map` | partial | [Prise en charge de Map](#map-support) décrit les limitations de recherche, mutation, entrées et itérateurs. |
| `list` | usable | `List.of`, `from_elem`, `fill` et les assistants de mélange |
| `slice` | usable | `position` dispatche vers la mauvaise méthode |
| `multiset` | limited | `iter()` ne dispatche pas à travers l'enveloppe |
| `trie` | partial | L'interpréteur prend en charge les opérations exactes et par préfixe. L'exécution native macOS comporte des limites pour les clés en tableau fixe et la recherche du plus long préfixe. [Trie d'octets](#byte-trie) |
| `btree` | partial | L'interpréteur prend en charge l'insertion, la recherche mutable, la suppression d'entrées stockées et l'extraction aux deux extrémités à travers les divisions et fusions de nœuds. L'exécution native sur macOS peut provoquer une faute d'accès mémoire lors d'un programme qui fait croître la table sur plusieurs divisions de nœuds. |
| `bloom` / `hyperloglog` / `count_min` | limited | l'assistant de hachage qu'ils partagent ne se résout pas au-delà des frontières de modules |
| `alias_sampler` | limited | la construction est bloquée par le même défaut de résolution |

Les trois structures probabilistes et `alias_sampler` partagent UNE SEULE cause, et non quatre : un appel qui franchit une frontière de module est résolu par identifiant numérique au sein du module producteur, de sorte qu'un corps de la stdlib atteint transitivement — dont le programme n'a jamais monté directement le module d'origine — peut atterrir sur une fonction sans rapport. Il s'agit d'un correctif unique, dont la résolution débloque les quatre d'un coup.
