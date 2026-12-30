---
sidebar_position: 2
title: Колекції
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — усі семантично чесні колекції."
status: partial
status_detail: "Набори тестів відповідності в інтерпретаторі охоплюють кожен із 21 підмодуля core.collections: LruCache (complete), а також List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind і Graph (partial); нативний паритет AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/uk/docs/stdlib/collections"
---

# `core.collections` — Списки, відображення, множини, двобічні черги {#core-collections-lists-maps-sets-deques}

Семантично чесні структури даних у двох кільцях залежностей у `core/rings.toml`:
`collections.{list, map, set, slice}` розміщуються в **Кільці 0 (`primitive`)** (із автоматичним реекспортом `List`, `Map` і `Set` через `core.prelude`), тоді як парасольковий модуль `core.collections` і решта структур (двобічні черги, мультимножини, купи, B-дерева, кеші, ймовірнісні скетчі, префіксні дерева, графи, ліси неперетинних множин і зважене семплювання) розміщуються в **Кільці 2 (`data`)**.

### Вибір контейнера {#choosing-a-container}

| Контейнер | Упорядкування | Пошук | Вставка / додавання | Для чого найкраще підходить |
|---|---|---|---|---|
| `List<T>` | За вставкою / індексом | `O(1)` за індексом | `O(1)` амортизовано в кінець | Типова динамічна послідовність (`core.prelude`) |
| `Deque<T>` | За вставкою / кільцеве | `O(1)` за індексом | `O(1)` з обох кінців | Черги FIFO, ковзні вікна, робочі черги |
| `Map<K, V>` | Неупорядковане (геш) | `O(1)` у середньому | `O(1)` у середньому | Швидкий пошук «ключ–значення» (`core.prelude`) |
| `BTreeMap<K, V>` | Відсортоване за `K: Ord` | `O(log n)` | `O(log n)` | Діапазонні запити, детерміністична відсортована ітерація |
| `Set<T>` | Неупорядкована (геш) | `O(1)` у середньому | `O(1)` у середньому | Дедуплікація та перевірки належності (`core.prelude`) |
| `BTreeSet<T>` | Відсортована за `T: Ord` | `O(log n)` | `O(log n)` | Упорядковані унікальні множини та запити min/max |
| `BinaryHeap<T>` | Макс-купа (`Reverse<T>` для мін) | `O(1)` перегляд вершини | `O(log n)` | Черги з пріоритетами, планувальники, алгоритм Дейкстри |
| `LruCache<K, V>` | За давністю використання | `O(1)` | `O(1)` із витісненням | Обмежені кеші фіксованої місткості |

## Швидкий старт {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map і Set доступні через core.prelude; інші структури монтуйте явно.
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

### Шпаргалка з монтування — кореневі реекспорти та підмодулі {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` реекспортує основні контейнери та кілька скетчів на корені `core.collections`, тоді як спеціалізовані структури потрібно монтувати з їхнього визначального підмодуля:

| Поверхня імпорту | Доступні елементи |
|---|---|
| `core.prelude` *(автоматично)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(кореневі реекспорти)* | `List` (+ ітератори, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, ітератори, `map`), `Set` (+ ітератори, `set`), `Multiset` (+ ітератори), `Deque` (+ ітератори, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ записи, ітератори, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, константи `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Потрібне монтування підмодуля** *(не реекспортується на корені)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Статус модулів {#module-status}

Кожен модуль `core.collections.*` має явний статус відповідності,
щоб ви знали, що саме кожен модуль покриває в межах набору тестів відповідності.
Статус — це таблиця істинності для публічного API модуля, перевіреного
набором `core-tests/collections/<module>/` як під `verum test --interp`
(інтерпретатор VBC (байткоду Verum) Рівня 0), так і під `verum test --aot` (нативний LLVM AOT Рівня 1).

:::note{title="Покриття бекендів"}

Статуси модулів фіксують покриття тестами відповідності, а не гарантію того, що
всі операції над колекціями поводяться однаково в інтерпретаторі та при нативному
виконанні. Аудити окремих модулів охоплюють різні підмножини; обираючи режим
виконання, враховуйте обмеження бекенду для конкретних API.

**Відоме обмеження:** нативне виділення пам'яті для `List<Byte>`
може повернути недійсний дескриптор на шляху стиснення та повторного розширення (shrink-and-regrow). Не покладайтеся
на нативну зміну розміру байтового списку в продакшені, доки цей шлях не буде верифіковано.
Перевірки стиснення, додавання (`push`), резервування (`reserve`) та збереження значень
для порожніх і непорожніх `List<Byte>` і `List<Int>` проходять в інтерпретаторі. Ці результати
стосуються лише зазначених операцій, а не кожного методу `List` чи іншої колекції.

:::

| Статус | Значення |
|---|---|
| **complete** | Усе, що вимагає **stable**, плюс рівень покриття, заданий реєстром відповідності як найвища оцінка: алгебраїчні закони зафіксовані тестами властивостей, перевірена міжмодульна інтеграція зі стандартною бібліотекою, а зауваження аудиту модуля усунуті або маршрутизовані. Завершення також вимагає наскрізних перевірок як в інтерпретаторі, так і в нативному бекенді AOT; сам статус **stable** цього не гарантує. |
| **stable** | Покритий набір тестів проходить в інтерпретаторі. Нативне покриття має зазначатися окремо; цей статус не встановлює паритету між бекендами. Див. [спільну конвенцію статусів](./status-convention.md#status-keywords). |
| **partial** | Лише підмножина API має покриття тестами відповідності. Перед використанням ознайомтеся з обмеженнями конкретного бекенду; сам факт проходження або активного тесту не гарантує придатності для продакшену. |
| **regression-only** | Модуль заблокований вищими дефектами стандартної бібліотеки або рівня мови. Тести публічного API залишаються вимкненими; лише регресійні тести з `@ignore` фіксують прояви дефектів. Не використовуйте в продакшені. |
| **undocumented** | Документація в цьому довіднику є авторитетною, і модуль не підключений до набору тестів відповідності `core-tests/`. Поточна сторінка є максимально точним знімком вихідного коду; вона може розходитися з поведінкою під час виконання. |
| **unverified** | Набір тестів відповідності не запускався для цього модуля, тому жоден запис у його рядку не є вимірюванням. На відміну від **undocumented**, модуль підключений до `core-tests/`, але результатів не зафіксовано з моменту впровадження перевірки актуальності, яка стала їх вимагати. |

| Модуль | Статус | Набір тестів відповідності |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — перевірки стиснення/повторного розширення та резервування в інтерпретаторі зберігають значення `Byte` та `Int`. Нативне виділення пам'яті для байтових списків на цьому шляху залишається небезпечним; див. обмеження бекенду вище. Покриття інших методів залишається частковим. |
| `map.vr` | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — покриття інтерпретатора охоплює пошук, вставку, видалення та мутацію через `get_mut`. Операції з записами (entry), допоміжні ітератори та копіювання відображень залишаються неповними. Див. [Підтримка Map](#map-support). Результати інтерпретатора не підтверджують нативного покриття. |
| `set.vr` | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — модульні, інтеграційні тести, тести властивостей і зафіксовані регресійні тести. `Set.insert` повертає `Bool`; `Set.union` та `Set.intersection` автоматично розіменовують шукані елементи за CBGR-посиланнями (посиланнями з поколіннями та повноваженнями). |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — конструктори, запити за запозиченням, алгебра кратностей і перерване утримання (`retain`) проходять в інтерпретаторі. Нативна повторна вставка з афінним ключем може повернути хибну кратність. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr` | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — покриття інтерпретатором включає `get`, `get_mut` із циклічним переходом кільцевого буфера, `contains`, `clear` + повторне заповнення, `with_capacity`, крайові випадки одноелементної черги, багаторазовий `push_front`, спорожнення через `drain` із повторним заповненням та чергування `push`/`pop`. |
| `heap.vr` | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — конструювання, `push_pop` та `replace` у всіх варіантах, `try_push`, одноелементні купи, вставка в будь-якому порядку, дублікати, перетворення у список, `clear` і масове вивантаження (`drain`) покрито поверх безпечних індексованих методів доступу. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — інтерпретатор виконує вставку, мутабельний пошук, видалення, розщеплення кореня, злиття та впорядкування визначених користувачем ключів у модульних тестах, тестах властивостей, інтеграційних і регресійних наборах. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — запозичений доступ, пошук за ключем, стабільне впорядкування афінних елементів, послідовні чанки та перший результат ітераторів вікон і розбиття покриті в інтерпретаторі. [Утиліти для зрізів](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — модульні тести, тести властивостей, інтеграційні та регресійні тести проходять під `--interp`, охоплюючи обмеження місткості, оновлення давності використання, витіснення, колізії, статистику та заміну значень із передачею власності. [Кеші](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — запозичення живих значень, закінчення терміну дії, очищення прострочених записів і витіснення за місткістю проходять в інтерпретаторі в модульних тестах, тестах властивостей, інтеграційних і регресійних наборах. [Кеші](#caches) |
| `bloom.vr` | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — конструктори, перевірка належності, лічильники, скидання, `BloomFilter.try_new` та варіанти помилок покриті. |
| `hyperloglog.vr` | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — конструктори, константи точності, варіант помилки та випадок невідповідності точності при `merge` повністю покриті. |
| `count_min.vr` | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — конструювання та алгебра помилок покриті. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) охоплює заповнення, рівномірну заміну, володіння, скидання та ліміт кількості елементів потоку в інтерпретаторі. |
| `consistent_hash.vr` | **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — поверхня порожнього кільця (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) покрита; інтеграція `add_node` не покрита в наборі тестів відповідності. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — ізольовані вершини, паралельні ребра, петлі та запозичені списки ребер покриті в інтерпретаторі. [Графові колекції](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — конструювання орієнтованого ребра `Edge<V, L>`, доступ до полів, `Clone` та немічений псевдонім `UEdge<V>` покриті в інтерпретаторі. |
| `alias_sampler.vr` | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — модульні тести, тести властивостей, інтеграційні та регресійні набори проходять в інтерпретаторі, охоплюючи варіанти `AliasError` і метадані семплера. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Графові колекції](#graph-collections) описує порядок залежностей, колізії, дублікати ребер, цикли та споживний обхід, покриті в інтерпретаторі. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — точний пошук, перелік за префіксом, порожні ключі та володіння афінними значеннями покриті в інтерпретаторі. [Байтове префіксне дерево](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — щільні (`UnionFindInt`) та узагальнені (`UnionFind<T>`) ліси неперетинних множин зі стисненням шляхів і обробкою колізій покриті в інтерпретаторі. [Система неперетинних множин](#unionfindint-and-unionfind-disjoint-set-union) |

### Байтове префіксне дерево {#byte-trie}

`Trie<V>` приймає довільні зрізи байтів, включно з порожнім ключем. `insert`
повертає попереднє значення у разі точного збігу. `remove` передає це значення
викликачу та зберігає досяжність довших ключів. Обидві операції приймають
значення без `Clone`. `contains` перевіряє лише точний ключ.

`get`, `longest_prefix` та `entries_with_prefix` повертають копії у власності та
вимагають `V: Clone`. Пошук найдовшого префікса може повернути порожній ключ як
резервний варіант. Перелік за префіксом повертає повні ключі в невизначеному порядку та
обходить глибокі гілки ітеративно.

На macOS arm64 вставка, перелік і видалення 2048-байтового ключа на основі списку
працюють у нативному коді. Пошук найдовшого префікса після заповнення кількох
пов'язаних ключів може призвести до збою пам'яті. Нативний компілятор також може відхиляти ключі-фіксовані масиви
під час їх перетворення на зрізи байтів.

### Графові колекції {#graph-collections}

#### Словник ребер (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` визначає спільні типи орієнтованих ребер, які використовують як `core.collections.adjacency_list`, так і `core.math.graph`. Монтуйте напряму через `mount core.collections.graph.{Edge, UEdge};` (не реекспортується на рівні `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // немічене орієнтоване ребро
```

`Edge<V, L>` реалізує `Clone`, коли `V: Clone` і `L: Clone`.

#### `AdjacencyList<V, L>` та `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` зберігає порядок вставки вершин. `add_edge` реєструє
обидві кінцеві вершини, зберігає паралельні ребра в порядку їхньої вставки та переміщує
мітку в ребро. Для ізольованої вершини `out_edges_ref(&v)` повертає
`Some` з порожнім списком. Невідома вершина дає `None`. Списки ребер залишаються
запозиченими з графа.

`TopoGraph<N>` зберігає кожен унікальний вузол один раз. Вузли реалізують `Hash + Eq`.
Коли хеші збігаються, граф порівнює ключі на рівність. Повторні ребра
вважаються однією передумовою. Кожна хвиля готових вузлів дотримується порядку вставки
вершин. Цикл повертає `TopoError.Cycle` з мітками на кшталт `"node 0"` для
нумерованих з нуля позицій вставки нерозв'язаних вузлів, включно з вузлами,
чиї передумови залежать від циклу.

`toposort()` повертає копії у власності та вимагає `N: Clone`.
`append_sorted(&mut output)` споживає граф і переміщує вихідні значення
після наявного префікса `output`. За наявності циклу весь `output` залишається незмінним.

На macOS нативний клієнт, який перевіряє мітки паралельних ребер, та інший, що
сортує ключі-записи з однаковими хешами, можуть повертати інші результати, ніж
інтерпретатор.

### Основні структури даних {#core-data-structures}

| Файл | Що всередині |
|---|---|
| `list.vr` | `List<T>` + адаптери (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (хеш-мультимножина зі строго додатними кратностями) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, діапазонні ітератори |
| `slice.vr` | утиліти для зрізів — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | словник ребер графа — `Edge<V, L>`, `UEdge<V>` |

### Кеші та ймовірнісні скетчі {#caches-probabilistic-sketches}

| Файл | Що всередині |
|---|---|
| `lru.vr` | `LruCache<K,V>` — чистий LRU-кеш з обмеженою місткістю |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + індивідуальний TTL для кожного запису |
| `bloom.vr` | `BloomFilter` — ймовірнісна множина «чи є X?» |
| `hyperloglog.vr` | `HyperLogLog` — оцінка потужності «скільки унікальних?» |
| `count_min.vr` | `CountMinSketch` — оцінка частоти «як часто зустрічався X?» |
| `reservoir.vr` | `Reservoir<T>` — рівномірна потокова вибірка за Алгоритмом R |
| `consistent_hash.vr` | `ConsistentHashRing` — розподіл, сумісний із Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — метод псевдонімів Вокера для зваженого семплювання за O(1) |

Кожна колекція оголошує протоколи, доступні для типів її елементів.
Наприклад, `List<T>` реалізує `IntoIterator`, а `list.iter()` повертає
`ListIter<T>`, що реалізує одночасно `Iterator` та `IntoIterator`. Кожен
ітератор колекцій у `core.collections` — зокрема `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>` та `MultisetDistinctIter<T>` — реалізує `IntoIterator`,
тож будь-який ітератор, повернутий через `.iter()`, `.into_iter()` або `.values_mut()`,
працює безпосередньо в циклах `for`. `Set<T>` вимагає
`T: Hash + Eq` для ітерації. У розділах про колекції наведені обмеження для
клонування, порівняння та хешування. Рівні колекції мають давати однаковий
хеш навіть за різного порядку вставки, якщо їхня рівність ігнорує
порядок вставки.

---

## `List<T>` — динамічний масив {#list-dynamic-array}

### Власне сховище та запозичені елементи {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` та `Deque<T>` володіють своїм базовим сховищем.
Їхні вказівники на виділену пам'ять самі по собі не змушують результат у власності
запозичувати локальні змінні викликача. Компілятор розрізняє таке
сховище та посилання, що переносяться безпосередньо типами елементів, ключів або значень:
повернення `List<Int>` відрізняється від повернення `List<&Int>`, елементи якого
все ще запозичують інші значення. Вкладені типи-записи та псевдоніми типів зберігають це
розрізнення.

Володіння виділеною пам'яттю не продовжує час життя представлення (view) всередині неї.
Функція зворотного виклику, що повертає посилання на елемент колекції, має зберігати
час життя колекції, а колекція посилань не може пережити об'єкти, на які посилається.
Ті самі правила діють, коли оголошення надходять зі скомпільованого
пакета (`cog`). Користувацький тип із такою самою короткою назвою не успадковує
контракт сховища стандартної колекції.

### Операції {#operations}

Додавання (`push`) або вилучення (`pop`) у кінці займає амортизований час O(1). Індексування —
O(1). Вставка всередину займає O(n), оскільки наступні елементи зсуваються.

| Операція | Вимоги до елементів | Результат |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Форматує кожен елемент і вставляє роздільник між сусідніми елементами. Порожній список дає порожній текст. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Додає клоновані елементи зліва направо, починаючи з `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Перемножує клоновані елементи зліва направо, починаючи з `T.one()`. |
| `rows.flatten()` | `List<List<T>>` із `T: Clone` | Повертає новий `List<T>`, що містить клоновані елементи кожного рядка по порядку. Порожні рядки не додають жодного елемента. |

### Конструювання {#construction}

| Операція | Результат |
| --- | --- |
| `List.new()` | Порожній список. Тип елемента може бути визначений з навколишньої анотації `List<T>`. |
| `List.with_capacity(n)` | Порожній список із місцем для заданої кількості елементів. Помилка виділення пам'яті викликає паніку. |
| `List<T>.try_with_capacity(n)` | `Result<List<T>, AllocError>`. Від'ємна місткість повертає `AllocError.CapacityOverflow`. |
| `List.from(array)` | Переносить елементи масиву у власності до списку в початковому порядку. |
| `List.from_slice(slice)` | Клонує елементи запозиченого зрізу в список. |

Масив, що містить афінні значення, споживається викликом `List.from`. Використовуйте
`List.from_slice(&values[..])`, щоб клонувати елементи й зберегти початковий масив.
Список також може містити незалежні виключні посилання на вихідні значення.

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

Успішне резервування залишає довжину незмінною. Якщо список зберігає
посилання, розширення його буфера зберігає їхні об'єкти-адресати. Запозичення
комірки елемента має завершитися до операції, що може перемістити буфер.
Спеціалізований конструктор може з'являтися безпосередньо у виразі `match`,
зокрема коли типом елемента є посилання.

`[1, 2, 3]` створює літерал масиву. `[0; 10]` повторює свій елемент десять разів.
Конструювання з літерала масиву використовує канонічне оголошення колекції та
її підтримувану операцію конструювання. Сама лише назва користувацького типу `List`,
узагальнені аргументи типу або маркер `ArrayCoercible` не надають такої
операції.

Функція або замикання, що повертає `List<T>`, може скопіювати безпосередньо створений
упакований числовий масив у новий список, який підтримує зростання. Це перетворення
має [окремі обмеження на межі повернення](../language/types.md#returning-an-array-as-a-list);
воно застосовується не до кожного виразу зі значенням масиву чи аргументу функції.

### Місткість і розмір {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` та `Deque.len()` можна викликати з `pure fn`, навіть коли контейнер містить афінні елементи. Обидва методи запозичують контейнер і залишають його елементи живими.

### Доступ {#access}

| Операція | Результат | За межами або порожній |
|---|---|---|
| `xs[i]` | Елемент за індексом `i` | Паніка |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Використовуйте мутабельний метод доступу для редагування елемента на місці. Успішний пошук надає
викликачу виключний доступ до цієї комірки. Список знову може зростати або переміщуватися
після останнього використання запозичення. Від'ємні індекси також повертають `None`.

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

### Сирі вказівники {#raw-pointers}

`xs.as_ptr()` повертає `*const T`. За наявності виключного доступу `xs.as_mut_ptr()` повертає `*mut T`. Тримайте власника живим, а виділену пам'ять незмінною під час використання вказівника. Ініціалізований діапазон містить `xs.len()` елементів. Список із нульовою місткістю може повернути нульовий вказівник.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` і літерали з оголошеним типом призначення `List<Byte>` зберігають байти послідовно. Узагальнений код отримує таке саме розміщення в пам'яті, коли тип його елемента зводиться до `Byte`. Такі списки можуть передавати сирий діапазон байтів до зовнішньої функції.

Список, переданий хостом або завантажений із байткоду, може зберігати кожен байт у ширшій комірці значення. Обидва методи отримання вказівника перевіряють крок (`stride`) перед видачею багатоелементного діапазону. Індексування, ітерація та запозичені зрізи також працюють із такими ширшими комірками. Щоб отримати послідовно упаковані байти з такого списку, створіть новий упакований список у власності та скопіюйте елементи.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Для виділень `List<Int>` і `Deque<Int>`, що зберігаються в комірках значень (Value-slot), 8-байтові сирі читання й записи (`ptr_read`, `ptr_write`) через `as_ptr()` та `as_mut_ptr()` відстежують експортований буфер купи на Рівні 0 і Рівні 1, забезпечуючи узгоджене декодування/кодування комірок значень і відкликання проєкцій перед звільненням буфера. Сирі виділення пам’яті, упаковані `List<Byte>` та зовнішні буфери зберігають звичайну семантику машинних слів; зовнішні API й надалі потребують власного явного компонування скалярів чи записів.

### Мутація {#mutation}

| | |
|---|---|
| `xs.push(value)` | Додає один елемент у кінець. |
| `xs.try_push(value) -> Result<(), AllocError>` | У разі помилки розширення повертає помилку алокатора та зберігає наявні елементи й місткість. Відхилене значення знищується. |
| `xs.pop() -> Maybe<T>` | Вилучає й переміщує останній елемент. |
| `xs.pop_front() -> Maybe<T>` | Вилучає й переміщує перший елемент. Порожній список повертає `None`. |
| `xs.append(&mut other)` | Переміщує всі елементи в кінець по порядку. Спорожнений список зберігає свою місткість. |
| `xs.split_off(at) -> List<T>` | Переміщує суфікс, починаючи з `at`, до нового списку. |
| `xs.extract_if(predicate) -> List<T>` | Переміщує елементи, що відповідають предикату, до нового списку. Обидва списки зберігають початковий порядок. Якщо предикат панікує, вихідний список зберігає всі свої елементи. |
| `xs.insert(index, value)` | Переміщує значення в список і зсуває наступні елементи на одну позицію праворуч. |
| `xs.remove(index) -> T` | Вилучає збережений елемент і зсуває наступні елементи ліворуч. Посилання, що містяться в поверненому значенні, продовжують запозичувати свої вихідні адресати. |
| `xs.swap_remove(index) -> T` | Вилучає елемент за індексом `index` і заповнює прогалину останнім елементом за час O(1). |
| `xs.swap(i, j)` | Обмінює два елементи на місці. Однакові індекси залишають список без змін. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | розширення з ітератора |
| `xs.retain(\|x\| pred(x))` | залишити лише елементи, що задовольняють умову |
| `xs.dedup()` | видалити послідовні дублікати (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`, швидше, нестабільне |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Запозичує значення (`&T`) та клонує його по разу для кожного елемента. Вимагає `T: Clone`. |
| `xs.fill_with(\|\| make())` | Викликає генератор по разу для кожного елемента. На порожньому списку робить нуль викликів. |
| `xs.resize(new_len, value)` | `T: Clone` |

Обидва методи `swap` і `swap_remove` панікують при виході індексу за межі. Їхній
отримувач `@noescape &mut self` обмежує виключне запозичення списку тривалістю
виклику. Якщо ви видаляєте елемент із `List<&Int>`, повернене
посилання все одно запозичує вихідне ціле число.

### Зрізання {#slicing}

```verum
xs[a..b]              // панікує при виході діапазону за межі
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Для `T: Clone` кожен із методів `xs.take(n)`, `xs.skip(n)` та `xs.slice(start, end)`
повертає незалежний `List<T>` у власності. Вони викликають `clone()` елемента
один раз для кожної вибраної позиції в початковому порядку. Порожній результат не викликає жодного
методу елемента. Обидві межі `slice` обмежуються розміром списку, а
кінцева межа не включається.

### Ітерація {#iteration}

```verum
xs.iter()                 // ListIter<T>      лінивий, Item = &T
xs.iter_mut()             // ListIterMut<T>   лінивий, Item = &mut T
xs.into_iter()            // IntoList<T>      лінивий, Item = T; споживає xs
xs.drain(start, end)      // Drain<T> володіє видаленим діапазоном, Item = T

xs.chunks(n)              // List<List<T>>    МАТЕРІАЛІЗОВАНИЙ
xs.chunks_exact(n)        // List<List<T>>    МАТЕРІАЛІЗОВАНИЙ, залишок ВІДКИДАЄТЬСЯ
xs.chunks_exact_remainder(n)  // List<T>      частина, яку відкидає chunks_exact
xs.windows(n)             // List<List<T>>    МАТЕРІАЛІЗОВАНИЙ
xs.enumerate()            // List<(Int, T)>   МАТЕРІАЛІЗОВАНИЙ
```

Ітератор списку з передачею власності переміщує його елементи. Для `List<(Int, &Int)>` кожна пара зберігає посилання на вихідне ціле число. Збирання таких пар зберігає обидва посилання в початковому порядку.

:::caution{title="Деякі з цих методів повертають адреси в купі замість елементів"}
Перевірено на Рівні 0 на `[1, 2, 3, 4]`, і межа проходить не там,
де можна було б очікувати:

| Відповідають правильно | Повертають вказівники або гірше |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` зчитує сторонній рядок із купи.
Довжини та роздільники скрізь правильні, що й дозволяє цьому
пережити простий димовий тест: хибними є лише самi ЕЛЕМЕНТИ.

**Чому поділ проходить саме так.** Хоча `List<T>` оголошує `{ len: Int, cap: Int, ptr: *mut T }`, тіла стандартної бібліотеки на VBC Рівня 0, які індексують безпосередньо через поле сирого вказівника, усе ще можуть хибно розв’язувати елементи, тоді як методи, що відповідають правильно, перехоплюються інтерпретатором нативно, тож їхні тіла взагалі не виконуються. Є 41 такий перехоплювач проти 96 методів, що звертаються до вказівника.

Доки це не виправлено, надавайте перевагу перехопленим формам вище та перевіряйте
будь-який метод, що повертає список, одноразовим друком результату.
:::

`xs.drain(start, end)` негайно видаляє напіввідкритий діапазон. Списком
можна користуватися, поки його видалені елементи споживаються з будь-якого кінця.
Знищення ітератора звільняє кожен решту елементів по одному разу. Обидві межі
мають задовольняти `0 <= start <= end <= xs.len()`. Порожній діапазон залишає
список неушкодженим.

**Нижня група виділяє пам'ять.** `List` не реалізує `Iterator` —
`chunks`, `windows` та `enumerate` є методами самого `List`, і кожен
із них будує весь результат перед поверненням, тож `xs.chunks(n)` на
мільйонноелементному списку виділяє пам'ять під чанки на мільйон елементів,
незалежно від того, чи споживете ви їх усі. Ліниві форми існують і доступні
через `iter()`, який реалізує `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — лінивий
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — лінивий
xs.iter().enumerate()     // лінивий
```

### Пошук {#searching}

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

### Перетворення {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // клонувати в новий List
```

### Приклад {#example}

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

### Підводний камінь — `swap_remove` руйнує порядок {#pitfall-swapremove-destroys-order}

`swap_remove(i)` працює за O(1), оскільки міняє елемент місцями з останнім. Якщо
порядок важливий, використовуйте `remove(i)` (O(n)).

---

## `Map<K, V>` — хеш-відображення {#map-hash-map}

Хеш-відображення з `K: Hash + Eq`.
[Вихідна реалізація](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
використовує зондування Робін Гуда (Robin Hood probing); інтерпретатор використовує окреме представлення середовища виконання. Див.
[Підтримка Map](#map-support), щоб дізнатися про пов'язані обмеження API.

Два відображення вважаються рівними, якщо вони містять однакові ключі, а кожне відповідне
значення є рівним, незалежно від порядку вставки. `V: PartialEq` підтримує
порівняння. `V: Eq` додатково надає відображенню рефлексивну рівність. Ключі та
значення можуть брати участь без реалізації `Debug`.

Сигнатури та форми викликів у цьому розділі є довідковими фрагментами,
а не окремими програмами. Повний приклад пошуку див. у
[книзі рецептів для колекцій](/uk/docs/cookbook/collections#map-values-and-mutable-access).

### Конструювання {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Розмір {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Доступ {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // панікує за відсутності
```

`get` приймає ключ за значенням і повертає `V` всередині `Maybe`; він не
повертає посилання на комірку значення у відображенні. Це не є гарантією
глибокого копіювання: значення, що містять посилання, все одно можуть мати спільні псевдоніми з іншими об'єктами.
`get_mut` запозичує ключ і, за наявності, повертає мутабельне посилання
на збережене значення. Заміна `*value` через це посилання оновлює
вихідне відображення.

Тримайте відображення живим і завершіть повернуте запозичення перед вставкою,
видаленням чи очищенням записів, резервуванням місткості, стисканням або іншою
перебудовою його таблиці. Ці операції можуть видаляти або переміщувати комірки.
Зміна збереженого значення через `&mut V` не допускає одночасної
зміни структури відображення. Це вимога коректності; вона не є
ствердженням, що кожне використання застарілого посилання виявляється.

### Мутація {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // повертає старе значення, якщо було
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter видає (K, V)
```

У `m.insert_if_absent(key, value)` відсутній ключ повертає `Result.Ok` із мутабельним посиланням на щойно збережене значення. Повторний ключ зберігає наявні ключ і значення. У цьому разі `Result.Err` повертає передане значення викликачу. Завершіть мутабельне запозичення перед видаленням записів або резервуванням місткості.

### Підтримка Map {#map-support}

Спрямовані перевірки в інтерпретаторі охоплюють наявні та відсутні ключі, скалярну заміну
через `get_mut` і мутацію всередині вкладених значень варіантів. Наступний
`get` бачить змінений запис. Це не підтверджує повної підтримки `Map`.

Методи вихідного коду та представлення середовища виконання не використовують спільне
компонування записів: вихідний код використовує комірки, що містять ключ, значення, хеш і відстань
зондування, тоді як інтерпретатор зберігає пари ключ/значення.

API записів (`entry`) та інші методи, що звертаються до компонування вихідного коду, зокрема
`get_key_value` та `remove_entry`, залишаються неповними. Помилки не
обмежуються лише порожніми відображеннями. Успішний `get` не доводить, що ці
методи зможуть правильно прочитати ту саму таблицю. Допоміжні ітератори та копіювання відображень
також мають окремі обмеження, перелічені в розділі [Відкриті дефекти в колекціях](#open-defects-in-collections).

Для коду вставки-або-оновлення використовуйте `get` або `get_or` з подальшим `insert`;
у [книзі рецептів](../cookbook/collections.md#the-entry-api) показано цей шаблон.
Ці результати інтерпретатора не підтверджують нативної підтримки AOT, загальної
підтримки API записів або контролю кожного правила анулювання запозичень.

### Entry API — вставка або оновлення без подвійного пошуку {#entry-api-insert-or-update-without-double-lookup}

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

// Лише для Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // повертає старе
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Ітерація {#iteration-1}

| Метод | Ітератор | Елемент |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; споживає відображення |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; споживає записи |

Кожен виклик `next()` на `drain()` відображення переміщує один зайнятий ключ і значення викликачу. Передчасне знищення `drain` знищує решту записів. Спорожнене відображення зберігає свою місткість для подальших вставок.

`keys()` та `values()` повертають ітератори. Викликайте `next()` для їх просування;
вичерпання повертає `Maybe.None`. `keys_list()` та `values_list()` збирають
значення у власності в списки та вимагають `Clone` для відповідного типу елементів.
Для ітератора ключів або значень `len()` підраховує кількість записів, що ще залишилися.
Успішний виклик `next()` зменшує це число на одиницю. Ітератор над порожнім відображенням
має довжину нуль.
Ці операції мають покриття в інтерпретаторі для заповнених і порожніх відображень.

Інтерпретатор читає обидва поля на місці й обчислює 76 у цьому прикладі.
На macOS нативна програма аварійно завершується з помилкою сегментації.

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

**Порядок ітерації НЕ ВИЗНАЧЕНИЙ.** `Map` використовує відкриту адресацію з
надгробками (tombstones), а `resize` переміщує записи, тому порядок залежить від
хешів та історії вставок — наприклад, вставка
`zebra, apple, mango, kiwi` й ітерація ключів може дати
`mango kiwi apple zebra`. Ніщо в `core/collections/map.vr` не обіцяє
іншого, і реалізація `Hash` нижче навмисно не залежить від порядку
з тієї ж причини. Сортуйте ключі, коли потрібен порядок, і ніколи не
порівнюйте ітерацію `Map` із літералом у тесті.

Спільна ітерація зберігає володіння у відображенні. Афінні ключі та значення можна
інспектувати через повернуті посилання, зокрема коли кілька ключів мають однаковий
хеш. `into_iter()` передає володіння кожним ключем і значенням викликачу.

`iter_mut()` виключно запозичує відображення й видає спільний ключ і мутабельне
значення. Запис через повернуте значення змінює запис, який бачить `get()`.
`values_mut()` видає лише мутабельне значення. Тримайте відображення живим, доки не завершите роботу з його
ітератором і запозиченими записами. `drain()` видаляє записи
та видає пари у власності.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Начерки Entry API {#entry-api-sketches}

Ці довідкові начерки описують оголошений Entry API та зберігають наведене вище
[обмеження інтерпретатора](#map-support).

```verum
// підрахунок слів
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// групування за ключем
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// вставка або оновлення
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Підводний камінь — мутація під час ітерації {#pitfall-mutating-while-iterating}

Не вставляйте, не видаляйте, не очищуйте й не змінюйте розмір відображення, поки використовується його
ітератор. Зберіть зміни та застосуйте їх після ітерації, або скористайтеся `retain`.

---

## `Set<T>` — хеш-множина {#set-hash-set}

`T: Hash + Eq`.

### Конструювання {#construction-2}

| Конструктор | Результат |
|---|---|
| `Set.new()` | Порожня множина |
| `Set.with_capacity(cap)` | Порожня множина з місцем щонайменше для `cap` елементів |
| `Set.from(values)` | Множина, що містить унікальні значення з масиву |

### Розмір і доступ {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // повертає збережене значення
```

`s.iter()` запозичує множину і має тип елемента `&T`. Обидва методи `s.into_iter()`
та `s.drain()` видають елементи у власності. Вставка дубліката повертає `false`
і зберігає наявний ключ. Клонування множини, елементи якої реалізують `Clone`,
створює незалежну множину. На macOS нативні програми, що створюють і
копіюють `Set<Text>` або зберігають ключі з користувацьким деструктором, можуть аварійно завершуватися
під час виконання.

`drain()` множини пропускає видалені ключі. Після вичерпання подальші виклики `next()` повертають `Maybe.None`.

`find(predicate)` повертає `Maybe.Some` із першим відповідним ключем у порядку обходу або `Maybe.None`, якщо предикат не збігається з жодним ключем. Повернуте посилання запозичує збережений ключ із множини.

### Мутація {#mutation-2}

```verum
s.insert(value) -> Bool        // true, якщо значення нове
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // видалити + повернути збережене значення
s.replace(value) -> Maybe<T>   // замінити, якщо присутнє
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` вставляє відсутній ключ і повертає `Maybe.None`. Для рівного ключа множина зберігає новий ключ і повертає попередній у `Maybe.Some`.
`into_list()` споживає множину та повертає її ключі в невизначеному порядку. Список зберігає володіння кожним збереженим ключем.
Обидві операції приймають афінні ключі, які реалізують `Hash` та `Eq`.

### Алгебра множин {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — НОВА множина, не ітератор
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Усі чотири методи одразу повертають `Set<T>`**, побудовану енергійно — `union` клонує
`self` і вставляє елементи іншої множини. Це не ліниві представлення,
тут нічого не потрібно збирати через `.collect()`, і `Set<T>` не має `.copied()`. Тому кожен
метод вимагає `T: Clone`.

`a.extend_from_set(&b)` додає ключі та зберігає представника в `a`, коли множини містять рівні ключі. `a.remove_from_set(&b)` видаляє їхні спільні ключі. `a.symmetric_difference_update(&b)` видаляє спільні ключі та додає ключі, наявні лише в `b`. Кожне оновлення запозичує вихідну множину на час виклику.

Перетин на місці `a.retain_from_set(&b)` видаляє кожен ключ із `a`, що не має рівного ключа в `b`. Кожен уцілілий ключ зберігає своє початкове значення в множині-отримувачі. Ця операція також приймає афінні ключі.

### Приклад {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Реалізації протоколів {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // не залежить від порядку
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Плюс операції над множинами для &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// та присвоєння на місці BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Реалізації `Eq` і `Hash` не залежать від порядку — дві множини з
тими самими елементами, але різним порядком вставки порівнюються як рівні та дають
однаковий хеш. Реалізація делегує роботу базовому
`Map<T, ()>`, тож семантика множини автоматично випливає з
інваріантів відображення, незалежних від порядку.

---

## `Multiset<T>` — хеш-мультимножина з кратностями {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Узагальнення `Set<T>`: кожен елемент має
цілочисельну **кратність** ≥ 1. Вставка вже наявного значення →
кратність збільшується; видалення → зменшується; досягнення нуля витісняє
запис.

Побудована на основі `Map<T, Int>` точно так само, як `Set<T>` побудована на
`Map<T, ()>` — те саме хешування Робін Гуда, ті самі амортизовані операції O(1) на
елемент.

### Два різні розміри {#two-distinct-sizes}

Мультимножини мають два природні поняття «розміру», і обидва надаються:

| Метод | Повертає | Вартість |
|---|---|---|
| `distinct_len()` | кількість унікальних елементів (= \|носій\|) | O(1) |
| `cardinality()` | сума кратностей (Σ лічильників) | O(1) — кешується |

Застарілий `len()` **не** надається, щоб змусити обрати явно —
`Set.len()` має одну відповідь, а `Multiset.len()` мав би дві; вимога
до викликача обрати метод запобігає непомітним помилкам із неправильним розміром.

### Конструювання {#construction-3}

| Конструктор | Поведінка |
|---|---|
| `Multiset.new()` | Створює порожню мультимножину. |
| `Multiset.with_capacity(cap)` | Попередньо виділяє комірки для унікальних ключів. |
| `Multiset.try_with_capacity(cap)` | Повертає мультимножину або `AllocError`. Переповнення місткості зберігає запитаний розмір. |
| `Multiset.from(values)` | Приймає масив ключів і підраховує кожне входження. |
| `Multiset.from_counts(pairs)` | Приймає масив пар ключ і кратність. Додатні кратності додаються. Нульові та від'ємні кратності не вносять нічого. |

Обидва конструктори з масивів беруть володіння ключами. Ключі потребують `Hash + Eq`. Запозичені пошуки та видалення також працюють для ключів без реалізації `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Доступ {#access-2}

```verum
m.distinct_len() -> Int        // |носій|
m.cardinality()  -> Int        // Σ кратностей
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // кратність v (0, якщо відсутній)
m.contains(&v) -> Bool         // count(v) > 0
```

### Мутація {#mutation-3}

```verum
m.insert(value)            -> Int      // повертає нову кратність
m.insert_n(value, n)       -> Int      // збільшити на n; n ≤ 0 нічого не робить
m.remove(&value)           -> Int      // зменшити на 1; насичення на 0
m.remove_n(&value, n)      -> Int      // зменшити на n; з насиченням
m.remove_all(&value)       -> Int      // повністю вилучити; повертає вилучену кількість
m.clear()
m.retain(|v, count| pred(v, count))    // підтримує узгодженість `cardinality`
```

Варіанти з обробкою помилок (`try_insert`, `try_insert_n`, `try_reserve`)
повертають `Result<_, AllocError>` замість паніки при розширенні.

### Алгебраїчні операції {#algebraic-operations}

Стандартна алгебра мультимножин (Кнут, TAOCP §4.6.3) над (ℕ, +, max, min):

| Операція | Поелементна семантика | Позначення |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (диз'юнктна сума мультимножин) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` дотримуються визначень для мультимножин
(кратність кожного елемента ≤, ≥, не мають спільного носія відповідно).

### Ітерація {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — унікальні + кратність
m.distinct_iter()              // Iterator<&T>                  — лише унікальні
m.to_list()       -> List<T>   // розгорнути за кратністю (cardinality записів)
m.to_count_list() -> List<(T, Int)>   // (елемент, кількість) без розгортання
```

Обидва курсори позичають збережені ключі. Створення іншої мультимножини у власності за допомогою методів алгебри або розгортання її вмісту через `to_list` чи `to_count_list` вимагає `T: Clone`.

Якщо предикат у `retain` кидає виняток, уже відхилені записи залишаються видаленими. Мультимножина зберігає коректну загальну кратність уцілілих ключів.

На macOS додавання трьох входжень афінного ключа, що вже присутній двічі, може повернути неправильну кратність у нативному виконуваному файлі. Інтерпретатор повертає п'ять.

### Статистика {#statistics}

```verum
m.mode() -> Maybe<&T>          // елемент із найбільшою кратністю (нічиї розв'язуються довільно)
```

### Коли обирати Multiset замість Set {#when-to-choose-multiset-vs-set}

* **Set** — лише ідентичність / належність; «чи присутній x?».
* **Multiset** — підрахунок частот; «скільки разів зустрічався x?». Статистичні агрегації, дедуплікація з підрахунком, семантика мультимножин MVCC, симпліціально-мультимножинні структури, фрактально-холонні мультимножини під-холонів.

### Реалізації протоколів {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // однакова кратність кожного елемента
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

Рівність мультимножин є структурною — той самий носій, ті самі поелементні
кратності. Дві мультимножини з однаковими елементами, але різним
порядком вставки порівнюються як рівні.

---

## `Deque<T>` — двобічна черга {#deque-double-ended-queue}

Кільцевий буфер. O(1) для вставки/вилучення з обох кінців.

| Конструктор | Поведінка |
|---|---|
| `Deque.new()` | Створює порожню двобічну чергу. |
| `Deque.with_capacity(cap)` | Попередньо виділяє місце щонайменше під `cap` елементів (панікує за помилки виділення пам'яті). |
| `Deque.try_with_capacity(cap)` | Попереднє виділення пам'яті з обробкою помилок, що повертає `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Переміщує елементи з `List<T>` у власності (`From<List<T>>`). |
| `Deque.from_list(&list)` | Клонує елементи із запозиченого `List<T>` (`T: Clone`). |
| `Deque.from_iter(iter)` | Будує двобічну чергу, споживаючи довільний `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Зручний допоміжний конструктор (реекспортований у `core.collections`), що клонує елементи зі зрізу (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = початок
q[i]                      // панікує при виході за межі
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` реалізує `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` та `Length`.

Використовуйте як FIFO (`push_back` + `pop_front`) або LIFO (`push_back` + `pop_back`).

Видалення елемента з початку `Deque<&Int>` повертає збережене
посилання. Це посилання може пережити двобічну чергу, якщо її адресат досі живий.
Повернення посилання на локальне ціле число, яке потрапило в чергу, відхиляється.

`Deque.from_iter(cursor)` споживає курсор і додає кожен елемент у порядку,
поверненому `next()`. Двобічна черга може зберігати посилання, які курсор тримав на зовнішні
значення. Посилання на спожитий курсор пережило б своє сховище, тому воно
відхиляється.

`q.split_off(at)` переміщує суфікс до нової двобічної черги в початковому порядку.
Перші `at` елементів залишаються в `q`. Розщеплення підтримує афінні елементи й
панікує, якщо `at` від'ємне або перевищує `q.len()`.

`q.truncate(n)` знищує зайві елементи з кінця та зберігає виділену
місткість. Від'ємна довжина спорожнює двобічну чергу.

`q.resize(n, &value)` викликає `value.clone()` один раз для кожного доданого елемента. Стискання
знищує елементи з кінця. `q.intersperse(&separator)` клонує елементи
до нової двобічної черги та вставляє по одній копії роздільника між кожною парою.
Клон може зберігати посилання на своє джерело, тому запозичений зразок має
пережити будь-яке таке посилання в результаті.

`q.fold(seed, step)` обходить елементи від початку до кінця. Кожен виклик `step`
приймає попередній акумулятор за значенням і запозичує поточний елемент.
Порожня двобічна черга повертає `seed`. Посилання, що переносяться через `seed`, запозичені
з елемента або захоплені замиканням, зберігають свої початкові часи життя.

`q.is_sorted()` порівнює сусідні елементи в логічному порядку. Функція порівняння,
передана в `is_sorted_by`, і функція ключа, передана в
`is_sorted_by_key`, запозичують вихідні елементи. Ці операції також працюють
із афінними елементами.

`q.extract_if(predicate)` обходить кожен елемент від початку до кінця. Вона переміщує
елементи, що відповідають предикату, до списку, а інші залишає в черзі. Обидві колекції зберігають
початковий порядок. Якщо предикат кидає виняток, кожен елемент залишається у своїй
початковій комірці.

`q.dedup()` залишає перший елемент у кожній серії рівних значень і повертає
кількість видалених. `dedup_by` задає перевірку рівності, а `dedup_by_key`
порівнює ключі останнього збереженого елемента й поточного елемента.
Якщо функція порівняння або ключа кидає виняток, двобічна черга зберігає всі свої вихідні
елементи в початковому порядку.

---

## `BinaryHeap<T>` / `MinHeap<T>` — черга з пріоритетами {#binaryheap-minheap-priority-queue}

Максимальна купа: `BinaryHeap<T>`. Мінімальна купа: `MinHeap<T>`. `T: Ord`.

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
BinaryHeap.from_list(list)   // побудова купи за O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // невпорядковане вивантаження; HeapDrain
h.drain_sorted()          // видає в порядку купи; HeapDrainSorted
h.into_sorted_list() -> List<T>   // за зростанням; `to_list` зберігає порядок купи
h.iter()                  // невпорядкований
```

`push_pop(value)` повертає вхідне значення, коли купа порожня або воно за рангом не менше
за поточний максимум. Інакше метод повертає старий максимум і
залишає вхідне значення. `replace(value)` завжди зберігає вхідне значення й повертає попередній
максимум як `Maybe<T>`. На непорожній купі `PeekMut.replace(value)` споживає
захисну обгортку (guard) та повертає старий максимум напряму. Усі три операції передають
володіння поверненим елементом і приймають афінні значення, що реалізують `Ord`.

`BinaryHeap.from_list(items)` споживає список і будує купу в його
наявній пам'яті за лінійний час. `into_sorted_list()` повертає елементи
у порядку зростання в тій самій пам'яті. Ці операції та
`heap.extract_if(predicate)` переміщують елементи, включно з афінними значеннями.
Вилучення відновлює властивість купи для залишених елементів. Якщо предикат
панікує, купа зберігає всі свої елементи.

`BinaryHeap.from_iter(cursor)` збирає елементи та будує купу за лінійний
час. `extend` і `try_extend` вставляють елементи в наявну купу. Рівні
елементи зберігають свою кратність під час вилучення через `pop`.

`heap.iter()` обходить елементи в порядку купи. Перший виклик `next()` на
непорожній максимальній купі видає посилання на її найбільший елемент. Посилання
запозичує купу та може пережити локальний курсор, який його породив.

`heap.top_k(k)` клонує найбільші елементи в порядку спадання.
`heap.bottom_k(k)` клонує найменші в порядку зростання. Обидва повертають
порожній список, коли `k <= 0`, і включають дублікати.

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

### Мінімальна купа через обгортання {#min-heap-via-wrapping}

Для «мінімуму за довільним ключем» обгортайте значення в `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Реалізації протоколів {#protocol-implementations-2}

| обмеження | протокол | тип | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | порівнює елементи в порядку пріоритету |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | хешує елементи в порядку зростання |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Рівність і хешування ранжують позиції елементів та залишають купи
незмінними. Купи з однаковими елементами та кратностями порівнюються як рівні й
дають однаковий хеш за різних порядків вставки.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — впорядковані колекції {#btreemap-btreeset-ordered}

B-дерево зберігає ключі в порядку, визначеному через `K: Ord`. Кожен вузол уміщує до одинадцяти ключів. Коли вузол заповнюється, вставка розщеплює його та переносить медіанний ключ і його значення до батьківського вузла.

Вставка та видалення переміщують ключі й значення. Афінний ключ потребує реалізації `Ord`, а значення також може бути афінним. Рівний ключ замінює збережене значення. `insert` повертає попереднє значення в `Maybe.Some` і зберігає кількість записів. Вставка нового ключа повертає `Maybe.None`. `get(&key)` використовує те саме впорядкування та повертає `Maybe.None`, якщо ключ відсутній.

`get_mut(&key)` повертає мутабельне посилання на значення для наявного ключа. Мутація запозиченого значення оновлює запис на місці. `remove_entry(&key)` видаляє запис, ключ якого порівнюється як рівний із переданим аргументом. Повернута пара містить збережений ключ і його значення. Обидві операції повертають `Maybe.None`, коли ключ відсутній. `pop_first()` видаляє найменший запис, а `pop_last()` видаляє найбільший.

`iter_mut()` обходить записи в порядку ключів. Кожна пара запозичує свій спільний ключ і мутабельне значення з того самого вузла дерева. Оновлення значення стає видимим при наступному виклику `get`, зокрема коли ключ упорядковується лише за одним зі своїх полів.

`keys_list()` клонує ключі, `values_list()` клонує значення, а `to_entries()` клонує обидва поля кожної пари. Усі три списки дотримуються порядку ключів. Клон може запозичувати поле збереженого запису. Дерево має залишатися живим, доки використовується це посилання.

`filter` і `partition` викликають предикат по одному разу для кожного запису в порядку ключів. Фільтрація клонує лише ті записи, що проходять предикат. `fold` обходить записи в тому самому порядку. Відображене значення може запозичувати поле вихідного запису. Тримайте дерево живим під час використання цього поля.

`into_iter()` споживає дерево та видає збережені записи в порядку ключів. Відображення видає `(K, V)`, а множина видає `T`. Знищення ітератора знищує решту записів. Збережене посилання залишається придатним до використання, доки живий його адресат. Використовуйте `iter()`, щоб запозичувати записи та зберігати дерево для подальших операцій.

`drain()` спорожнює відображення та видає збережені пари ключ-значення в порядку ключів. Відображення може приймати нові записи, поки ітератор `drain` ще використовується. `into_keys()` та `into_values()` споживають відображення та повертають збережені ключі або значення в тому самому порядку. `destination.append(&mut source)` переміщує записи до призначення та спорожнює джерело. Для рівних ключів призначення зберігає свій початковий ключ і бере значення з джерела.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Тут `previous` дорівнює `Maybe.Some(34)`, `current` — `Maybe.Some(73)`, а `prices.len()` — `1`.

### Спільні операції (для обох BTreeMap/BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` вимагає `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` також надає `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | відсортований за зростанням |
| `.keys() / .values() / .values_mut()` | лише для відображення |
| `.into_iter()` | споживає дерево й видає записи у власності |
| `.drain()` | вивантажити всі записи (`K: Clone, V: Clone` для відображення; `T: Clone` для множини) |
| `.retain(\|k, v\| pred) / \|v\| pred` | вимагає `Clone` для збережених ключів/значень |
| `.clear()` |  |

### Впорядковані операції {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // найменший
m.last_key_value()  -> Maybe<(&K, &V)>    // найбільший
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // ітератор у діапазоні (спільні посилання)
m.iter_mut()  m.values_mut()     // мутабельна ітерація лише по всьому відображенню
m.split_off(&key) -> BTreeMap<K,V>   // розбити на дві половини (K: Clone, V: Clone)
```

### Entry API {#entry-api}

Така сама форма, як у Entry API для `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), із `where K: Clone, V: Clone` у методах
мутації `BTreeEntry`.

### Приклад — віконні метрики {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … заповнення …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Довідник із вибору {#choice-guide}

| Потреба | Використовуйте |
|---|---|
| пошук за ключем, довільний порядок | `Map<K,V>` (хеш) |
| пошук за ключем **+** впорядкована ітерація | `BTreeMap<K,V>` |
| належність множині, довільний порядок | `Set<T>` |
| належність множині **+** впорядкована ітерація / діапазонні запити | `BTreeSet<T>` |
| черга FIFO/LIFO | `Deque<T>` |
| черга з пріоритетами | `BinaryHeap<T>` (або обгорніть у `Reverse` для мінімальної купи) |
| «просто список» | `List<T>` |

---

## Утиліти для зрізів (`slice.vr`) {#slice-utilities-slice-vr}

> **Статус: partial**.
> `&[T]` — це тип рівня вихідного коду для запозиченого представлення
> неперервного відрізка `T`, але у середовищі виконання VBC отримувачі-зрізи
> поділяють вид `List`, тому методи, оголошені в `implement<T> [T] { ... }`, яких
> немає також на `List<T>`, диспетчеризуються через `CallM` і можуть завершуватися
> помилкою `method 'List.<name>' not found`. Робоча поверхня — методи
> з паралельною реалізацією на `List<T>` — протестована на відповідність
> під `--interp`:
>
> | Метод | Відповідність |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | підтримується |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | підтримується |
> | `min`, `max`, `contains` | підтримується |
> | `iter()` → `SliceIter.next()` | підтримується |
>
> Методи, притаманні лише зрізам (`eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`, `is_sorted`,
> `starts_with` / `ends_with`), залишаються обмеженими, оскільки `&[T]`
> використовує спільний тип диспетчеризації середовища виконання `List` у цих точках виклику.

`&[T]` — це спільний тип для «запозиченого представлення неперервного відрізка
`T`». Усі методи `.iter()` колекцій та індексування повертають зрізи там, де це
доречно.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // ковзне вікно розміру n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // ітератор підзрізів
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // небезпечний місток (у [T] немає as_mut_ptr)
```

`List<T>.as_slice()` та `List<T>.as_mut_slice()` дають вам `&[T]` /
`&mut [T]` для взаємодії з функціями, що приймають зрізи.

### Обмін елементами через поділ {#exchanging-elements-across-a-split}

Для мутабельного зрізу `split_at_mut(middle)` повертає частину до `middle`
та частину, що починається з цієї позиції. Обидві частини запозичують того самого власника. По одному елементу
з кожної частини можна передати в `swap` у межах одного виклику. Поділ за нулем
залишає першу частину порожньою. Поділ за довжиною залишає порожньою другу частину.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Зріз також має метод `swap(a, b)`. Обидва індекси є відносними до цього
зрізу. Однакові індекси залишають елемент на місці, а вихід будь-якого індексу за межі
зрізу спричиняє спрацювання перевірки меж (bounds assertion).

### Пошук та впорядкування запозичених зрізів {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` приймає запозичений запит і функцію, яка витягує
впорядкований ключ із кожного елемента. Зріз уже має бути відсортований за цим
ключем. Збіг повертає `Result.Ok(index)` одного з відповідних елементів. Промах
повертає `Result.Err(index)` у позицію вставки, включно з обома кінцями.

`sort_by` і `sort_by_key` зберігають вихідний порядок рівних елементів.
Вони порівнюють запозичені елементи та переміщують їх через обмін, тож афінні елементи
й ключі також можуть брати участь. Їхнє тимчасове сховище пропорційне
довжині зрізу та зберігає цілочисельні позиції.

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

`fill` запозичує свого донора та клонує його в кожен елемент. Ціле число на кшталт
`fill(42)` запозичується автоматично. `copy_from` і `copy_from_slice`
вимагають однакової довжини зрізів та елементів із `Copy`.

`rows.as_slice().chunks(2)` запозичує з `rows`. Для `[11, 13, 17]`
послідовні виклики `next()` видають `[11, 13]`, потім `[17]`, потім `Maybe.None`.
Ви все ще можете читати перший чанк після отримання другого, доки `rows`
залишається живим. Інтерпретатор також повертає перший точний чанк, ковзне
вікно або фрагмент, розділений предикатом.
На macOS нативна компіляція також може відхилити ціль методу зрізу для
`binary_search_by_key` або виклик компаратора в `sort_by`.


---

## Зведення реалізацій {#implementation-summary}

| Колекція | Типова реалізація | Примітки |
|---|---|---|
| `List<T>` | неперервний буфер із можливістю зростання, коефіцієнт = 2 | `@repr(contiguous, growth = N)` можна перевизначити |
| `Map<K,V>` | зондування Робін Гуда у вихідному коді; окреме сховище в інтерпретаторі | Див. [Підтримка Map](#map-support); вихідний код та інтерпретатор використовують різні представлення записів. |
| `Set<T>` | `Map<T, ()>` із зондуванням Робін Гуда | тонка обгортка над `Map<T, ()>`; успадковує нечутливі до порядку `Eq` і `Hash` |
| `Multiset<T>` | `Map<T, Int>` із зондуванням Робін Гуда | кешована загальна кратність `cardinality()` і кількість унікальних елементів `distinct_len()` |
| `BTreeMap<K,V>` | B-дерево мінімального степеня 6 | до одинадцяти ключів у вузлі |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | впорядкована за `T: Ord` |
| `BinaryHeap<T>` | бінарна купа на основі масиву | бінарне компонування |
| `Deque<T>` | кільцевий буфер | обертання — лише оновлення вказівників |

## Порівняння складності {#complexity-comparison}

| Колекція | Пошук / Доступ | Вставка | Видалення | Додавання / вилучення з кінців | Впорядкована ітерація |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` за індексом; `O(n)` пошук | `O(1)`* у кінець, `O(n)` у середину | `O(1)` з кінця / `swap_remove`, `O(n)` впорядковано | `O(1)`* у кінець, `O(n)` у початок | За індексами |
| `Deque<T>` | `O(1)` за індексом | `O(1)`* на початку/в кінці, `O(n)` у середину | `O(1)` з початку/кінця, `O(n)` із середини | `O(1)`* з обох кінців | Порядок вставки / черги |
| `Map<K, V>` | `O(1)` у середньому | `O(1)`* у середньому | `O(1)` у середньому | — | Не визначено |
| `Set<T>` | `O(1)` у середньому | `O(1)`* у середньому | `O(1)` у середньому | — | Не визначено |
| `Multiset<T>` | `O(1)` у середньому | `O(1)`* у середньому | `O(1)` у середньому | — | Не визначено |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` мін/макс (`pop_first`/`pop_last`) | За зростанням `Ord` |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` перегляд макс/мін | `O(log n)` | `O(log n)` вилучення макс/мін | `O(log n)` | Через `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` у середньому | `O(1)` у середньому | `O(1)` у середньому | `O(1)` витіснення LRU | Порядок давності |
| `Trie<V>` | `O(\|key\|)` байтів | `O(\|key\|)` байтів | `O(\|key\|)` байтів | — | Префіксний обхід |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` на зважене вибирання | `O(n)` побудова (`from_weights`) | — | — | — |

*\* Амортизована складність із урахуванням перевиділення буфера або стиснення шляхів.*

---

## Кеші {#caches}

### `LruCache<K, V>` {#lrucache}

Вставка рівного ключа замінює його значення та повертає попереднє.
`get(&mut self, key: &K) -> Maybe<V>` переміщує відповідний запис на
позицію найбільш недавно використаного та повертає копію у власності
(вимагаючи `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` так само позначає
присутній ключ як найбільш недавно використаний і оновлює `hits()` /
`misses()`, але запозичує збережене значення мутабельно на місці без
вимоги `V: Clone` — це зручно для оновлень на місці або значень зі станом
без `Clone` (зв’язування `@noescape` для ключа прив’язує повернене
`&mut V` виключно до `&mut self`; завершіть запозичення перед мутацією
кешу через `insert`, `remove` або `clear`).
`peek` залишає позицію запису незмінною і повертає копію у власності
(`V: Clone`). Ключі вимагають `Hash + Eq`. `remove` передає збережене
значення викликачу, включно з афінними значеннями.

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

`stats()` надає лічильники лише для читання: `size()`, `hits()`, `misses()` та
`evicted()`. Обидва кеші обмежують місткість, меншу за одиницю, до одиниці
та зберігають свої лічильники після `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` задає місткість і
типовий час життя. `insert_with_ttl` задає час життя окремого запису.
`get` перевіряє монотонний термін дії та повертає посилання на збережене
значення, доки запис живий. Зв'яжіть запит у змінну перед збереженням явно
типізованого `Maybe<&V>` і завершіть використання посилання перед мутацією кешу.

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

`purge_expired()` повертає кількість видалених записів. Пошук або
очищення, яке видаляє прострочений запис, збільшує `expired()`. Витіснення за місткістю
збільшує `evicted()`. Решта статистики використовує ті самі
методи доступу, що й `LruCache`.

На macOS у нативних збірках перший `insert(5, 19)` завершується в обох
кешах, і LRU повідомляє розмір одиниця. Наступний `get(&5)` може
дати неправильний результат у будь-якому з кешів. Інтерпретатор отримує 19
з обох.

---

## Ймовірнісні скетчі {#probabilistic-sketches}

Тріо Bloom / HLL / Count-Min — відповіді в обмеженій пам'яті на запитання
«чи є X?», «скільки унікальних?», «як часто?». Кожен скетч використовує
ключоване хешування HMAC-SHA256 із ключами від CSPRNG для кожного фільтра
через `core.random.secure.fill_secure`, тому змагальні вхідні дані не можуть
вийти за теоретичну межу похибки.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // очікувана кількість елементів
    1000,      // цільова частка хибних спрацьовувань × 1 000 000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // атомарна перевірка і встановлення
bf.clear();                                 // генерується новий ключ HMAC
```

Подвійне хешування Кірша–Мітценмахера: один виклик HMAC → дві 64-бітні
половини → k зміщень зондування через `h1 + i × h2 mod m`. Типова
операція: ~150 нс наскрізно.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 КіБ, похибка 0.81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Зливані скетчі між процесами використовують спільний 32-байтовий ключ.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Флажоле та ін. (2007) із корекцією лінійного підрахунку для малого діапазону.
Точність `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) керує співвідношенням
пам'яті й точності; `DEFAULT_PRECISION` (`14`) відповідає типовому значенню
для Redis `PFCOUNT`.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// похибка ≤ 0.1% (ε) за довірчої ймовірності 99.9% (1 - δ) — 76 КіБ.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // може завищувати, але ніколи не занижує
```

Кормод і Мутхукрішнан (2005). Ширина w = ⌈e / ε⌉, глибина d =
⌈ln(1/δ)⌉. Насичувані комірки `UInt32` — без переповнення із зацикленням навіть на гарячих
елементах після 4 мільярдів спостережень.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` обмежує місткість щонайменше одиницею. `offer(item)` залишає
перші `capacity()` елементів. Після заповнення він витягує неупереджений ранг із
джерела випадковості операційної системи. Коли ранг менший за місткість, новий
елемент замінює цю комірку. Повернене значення показує, чи зберегла ця пропозиція
елемент. Після спостереження `n` елементів кожен має ймовірність збереження
`min(1, capacity / n)`.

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

`len()` підраховує збережені зразки, а `seen()` — прийняті виклики
`offer`, включно з тими, що відкинули свої вхідні дані. Лічильник підтримує
повний діапазон `UInt64`. Пропозиція ще одного елемента після `UInt64.MAX` спостережень
панікує до зміни вибірки.

`reset()` знищує збережені елементи, зберігає місткість і скидає лічильник
на нуль. `take()` споживає резервуар і переносить його зразки, включно з
афінними записами, до власного `List<T>`. Елементи вибірки не потребують `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // типово 160 віртуальних вузлів (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Виведення позицій, сумісне з Ketama — позиції віртуальних вузлів
обчислюються як `sha256(node_name + "-" + decimal(vnode_idx))[..8]` у вигляді little-endian
`UInt64`. Сумісне на рівні дроту з memcached Ketama, Redis ring_hash та
балансувальником навантаження Envoy `ring_hash`.

Додавання або видалення одного вузла переміщує лише `key_count / node_count`
записів (властивість узгодженого хешування). `nodes_for_key(key, N)`
повертає N унікальних вузлів у порядку пріоритету — спочатку основний,
потім репліки.

---

## `AliasSampler` — зважене семплювання за O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Метод псевдонімів Вокера (побудований за алгоритмом Возе з двома чергами за час `O(n)`) вибирає дискретні індекси відповідно до довільних скінченних невід'ємних ваг за час `O(1)` на кожне вибирання, використовуючи ентропію CSPRNG (`random_u64` із відхиленням вибірки для усунення зміщення за модулем). Монтуйте явно з `core.collections.alias_sampler` (не реекспортується в `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* таблиці ймовірностей і псевдонімів */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // індекс у 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // копія вибраного елемента
    public fn len(&self) -> Int;
}
```

`AliasError` реалізує `Display`, `Debug`, `PartialEq` та `Eq`. Ваги можуть бути ненормованими; нульова вага ніколи не вибирається, а порожній зріз або вектор з усіх нульових ваг повертає `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Поточний статус відповідності"}
`core.collections.alias_sampler` має статус **partial** у реєстрі відповідності: його модульні тести, тести властивостей, інтеграційні та регресійні набори проходять в інтерпретаторі (варіанти `AliasError` і метадані семплера), тоді як ширший нативний паритет AOT залишається на окремому відстеженні.
:::

---

## `UnionFindInt` і `UnionFind<T>` — система неперетинних множин {#unionfindint-and-unionfind-disjoint-set-union}

Використовуйте ліс неперетинних множин, щоб відстежувати компоненти в міру надходження ребер. Успішне об'єднання (`union`) зливає дві компоненти. Повторне об'єднання повертає `false`. Запити можуть визначати належність, розмір компоненти або спільного представника для кожного учасника.

### Щільні цілочисельні ключі {#dense-integer-keys}

`UnionFindInt.new(n)` створює по одній компоненті для кожного цілого числа в `0..n`. Спільне запозичення може інспектувати ліс за допомогою `representative`. За виключного запозичення `find` також стискає шлях, здешевлюючи подальші запити.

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

### Узагальнені ключі {#generic-keys}

`UnionFind<T>` приймає ключі, що реалізують `Hash` та `Eq`. Він зберігає кожен унікальний ключ один раз і розв'язує колізії хешів за допомогою рівності. Щільний цілочисельний ліс відстежує компоненти. Лише `find`, який повертає ключ у власності, вимагає `T: Clone`.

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

`make` реєструє ключ, а `union` реєструє обидві кінцеві точки. Запити розглядають незареєстрований ключ як власний синглтон і залишають кількість зареєстрованих ключів незмінною. Представник може змінитися після об'єднання. Використовуйте `same_set`, щоб перевірити належність.

### Вартість операцій {#operation-costs}

| Операція | Щільний ліс |
| --- | --- |
| `representative` через спільне запозичення | `O(log n)` у найгіршому разі завдяки об'єднанню за рангом |
| `find`, `union`, `same_set`, `component_size` | Амортизовано `O(α(n))` зі стисненням шляхів |
| `len`, `component_count` | `O(1)` |
| `clear` у `UnionFindInt` | `O(n)` |

Узагальнені операції також хешують кожен запитуваний ключ і порівнюють ключі, що мають однаковий хеш. Коли всі ключі мають однаковий хеш, пошук може перевірити всі зареєстровані ключі.

---

## Відкриті дефекти в колекціях {#open-defects-in-collections}

Зафіксовані контрольні приклади для заповнених відображень виявляють три сімейства збоїв.
Ці результати стосуються перевіреної поверхні інтерпретатора; вони не
підтверджують повного нативного покриття.

| Дефект | Де проявляється | Докази |
|---|---|---|
| Доступ до компонування вихідного коду може зазнавати невдачі: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | включно із заповненими відображеннями; метод і шлях мають значення | збої доступу до полів; див. [Підтримка Map](#map-support) |
| `clone` і `partition` можуть викликати пастку (trap) | копіювання та розбиття відображення | розіменування нульового вказівника в `Map.clone` та `Map.partition` |
| `extend` узагалі не може знайти `next` на своєму отримувачі | злиття одного відображення в інше | відображення потрапляє туди, де очікувався ітератор |

`entry` також має контрольний приклад із заповненим відображенням, що зазнає невдачі. Порожнє відображення не є
достатнім поясненням цього збою.

Базові операції пошуку та оновлення мають покриття в інтерпретаторі. Це не
підтверджує коректність для кожної операції з записами, допоміжного ітератора,
зміни місткості чи шляху нативного виконання; звертайтеся до розділу [Підтримка Map](#map-support).

Ітератори ключів і значень, включно з `keys_list()` та `values_list()`,
мають покриття виконання в інтерпретаторі. Копіювання відображень залишається окремим
обмеженням: `Data.merge` у `core.base.data` викликає `Map.clone` і може
зіткнутися з його збоєм.

### Обхідні шляхи {#workarounds}

`to_entries()` працює, тож пошук із видачею пар зводиться до фільтра над ним.
Для коду в стилі `entry` використовуйте `get` із подальшим `insert`, коли окремий
пошук та оновлення підходять для операції.

### Спрямовані робочі контрольні приклади {#focused-working-controls}

Наведені нижче сценарії мають окремі контрольні тести виконання:

* **`Map.get` при промаху** повертає `Maybe.None`.
* **`Map.get_mut`** повертає `Maybe.None` при промаху та мутабельне посилання
  при збігу. Скалярна заміна та мутація вкладеного варіанта видимі
  під час наступного пошуку в інтерпретаторі.
* **`Map.contains_key`** відповідає `true` для наявного ключа та `false` для
  відсутнього.
* **Рівність `Text`** для побайтово ідентичних літералів дає `true`, а `false`
  для різних.
* **`Text.from_utf8_unchecked`** будує `Text`, у якого `as_bytes().len()`
  збігається з `len()` — два байти на вхід, два байти на вихід.
* **`Reservoir.offer`** використовує ентропію операційної системи, надану через `random_u64`.

Використовуйте виконувані контрольні приклади та пов'язані аудити окремих модулів для оцінювання
відповідного API й бекенду виконання.

## Архітектура колекцій {#collection-architecture}

Покриття різних модулів колекцій в інтерпретаторі відрізняється; таблиця
підсумовує підтримувані інтерфейси та відомі обмеження.

| Модуль | Стан | Відомі обмеження |
|---|---|---|
| `lru` | стабільний | — |
| `deque` | стабільний | — |
| `reservoir` | придатний | [Reservoir](#reservoir) описує заміну, перенесення та переповнення лічильника. |
| `toposort` | частковий | [Графові колекції](#graph-collections) описує впорядкування та нативне покриття на macOS. |
| `heap` | придатний | `Heap.into_inner` не диспетчеризується на узагальненому отримувачі |
| `set` | придатний | `into_list` та `extract_if` |
| `map` | частковий | [Підтримка Map](#map-support) описує обмеження пошуку, мутації, записів та ітераторів. |
| `list` | придатний | `List.of`, `from_elem`, `fill` та допоміжні функції перемішування |
| `slice` | придатний | `position` диспетчеризується до хибного методу |
| `multiset` | обмежений | `iter()` не диспетчеризується через обгортку |
| `trie` | частковий | Інтерпретатор підтримує точні та префіксні операції. Нативне виконання на macOS має обмеження для ключів-фіксованих масивів і пошуку найдовшого префікса. [Байтове префіксне дерево](#byte-trie) |
| `btree` | частковий | Інтерпретатор підтримує вставку, мутабельний пошук, видалення збережених записів і вилучення з обох кінців через розщеплення та злиття вузлів. Нативне виконання на macOS може призвести до збою пам'яті під час програми, що розширює відображення через кілька розщеплень вузлів. |
| `bloom` / `hyperloglog` / `count_min` | обмежений | спільний допоміжний засіб хешування не розв'язується між межами модулів |
| `alias_sampler` | обмежений | конструювання заблоковане тим самим дефектом розв'язання |

Три ймовірнісні структури та `alias_sampler` мають одну спільну причину:
виклик, що перетинає межу модуля, розв'язується за числовим ідентифікатором у
модулі-виробнику, тож тіло зі стандартної бібліотеки, досягнуте транзитивно —
чиїм домашнім модулем програма напряму не користувалася через `mount` — може
потрапити на сторонню функцію. Усі чотири модулі мають це обмеження
міжмодульного розв'язання викликів.

---

## Див. також {#see-also}

- **[base](/uk/docs/stdlib/base)** — протокол `Iterator` та адаптери.
- **[text](/uk/docs/stdlib/text)** — `Text` (семантична «колекція скалярів Unicode»).
- **[math](/uk/docs/stdlib/math)** — бітові вектори фіксованої ширини (`core.math.bitvec.BitVec`) та математичні колекції.
- **[sync](/uk/docs/stdlib/sync)** — обгортки з блокуванням (`Mutex<List<T>>` тощо).
- **[Мова → шаблони](/uk/docs/language/patterns)** — шаблони зрізів, записів, залишку над цими типами.
