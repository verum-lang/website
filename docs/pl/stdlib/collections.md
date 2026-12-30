---
sidebar_position: 2
title: "Kolekcje"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — wszystkie semantycznie uczciwe kolekcje."
status: partial
status_detail: "Zestawy testów zgodności w interpreterze obejmują wszystkie 21 podmodułów core.collections: LruCache (complete) oraz List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind i Graph (partial); parytet natywnego AOT jest śledzony osobno."
locale: "pl"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/pl/docs/stdlib/collections"
---

# `core.collections` — listy, mapy, zbiory, kolejki dwukierunkowe {#core-collections-lists-maps-sets-deques}

Semantycznie uczciwe struktury danych rozłożone na dwa pierścienie zależności w `core/rings.toml`:
`collections.{list, map, set, slice}` znajdują się w **Ring 0 (`primitive`)** (przy czym `List`, `Map` oraz `Set` są automatycznie reeksportowane przez `core.prelude`), natomiast parasol `core.collections` oraz wszystkie pozostałe struktury (kolejki dwukierunkowe, wielozbiory, kopce, B-drzewa, pamięci podręczne, szkice probabilistyczne, drzewa trie, grafy, lasy zbiorów rozłącznych i ważone losowanie) znajdują się w **Ring 2 (`data`)**.

### Wybór kontenera {#choosing-a-container}

| Kontener | Kolejność | Wyszukiwanie | Wstawianie / Push | Najlepsze zastosowanie |
|---|---|---|---|---|
| `List<T>` | Kolejność wstawiania / indeks | `O(1)` po indeksie | `O(1)` zamortyzowane push | Domyślna sekwencja dynamiczna (`core.prelude`) |
| `Deque<T>` | Kolejność wstawiania / bufor kołowy | `O(1)` po indeksie | `O(1)` z obu końców | Kolejki FIFO, okna przesuwne, listy zadań |
| `Map<K, V>` | Nieuporządkowana (hash) | `O(1)` śr. | `O(1)` śr. | Szybkie wyszukiwanie klucz-wartość (`core.prelude`) |
| `BTreeMap<K, V>` | Posortowana po `K: Ord` | `O(log n)` | `O(log n)` | Skanowanie zakresów, deterministyczna iteracja posortowana |
| `Set<T>` | Nieuporządkowany (hash) | `O(1)` śr. | `O(1)` śr. | Deduplikacja i sprawdzanie przynależności (`core.prelude`) |
| `BTreeSet<T>` | Posortowany po `T: Ord` | `O(log n)` | `O(log n)` | Uporządkowane zbiory unikalnych elementów i zapytania min/max |
| `BinaryHeap<T>` | Kopiec max (`Reverse<T>` dla min) | `O(1)` podgląd (`peek`) | `O(log n)` | Kolejki priorytetowe, harmonogramy, algorytm Dijkstry |
| `LruCache<K, V>` | Kolejność ostatniego użycia | `O(1)` | `O(1)` z eksmisją | Ograniczone rozmiarem pamięci podręczne o stałej pojemności |

## Szybki start {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map i Set są dostępne przez core.prelude; pozostałe struktury należy montować jawnie.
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

### Ściągawka importów — reeksporty główne a importy podmodułów {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` reeksportuje podstawowe kontenery oraz część szkiców bezpośrednio w głównym module `core.collections`, natomiast wyspecjalizowane struktury muszą być montowane z definiujących je podmodułów:

| Powierzchnia importu | Dostępne elementy |
|---|---|
| `core.prelude` *(automatycznie)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(reeksporty główne)* | `List` (+ iteratory, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, iteratory, `map`), `Set` (+ iteratory, `set`), `Multiset` (+ iteratory), `Deque` (+ iteratory, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ wpisy, iteratory, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, stałe `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Wymagany import z podmodułu** *(brak reeksportu głównego)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Status modułów {#module-status}

Każdy moduł `core.collections.*` ma jawny status zgodności, dzięki czemu
wiesz, co dany moduł obejmuje w ramach pakietu testów zgodności.
Status stanowi tabelę prawdy dla publicznego API modułu sprawdzanego przez
`core-tests/collections/<module>/` zarówno pod `verum test --interp`
(interpreter VBC (kodu bajtowego Verum) Poziomu 0), jak i `verum test --aot` (kompilacja natywna LLVM AOT Poziomu 1).

:::note{title="Zakres pokrycia backendów"}

Statusy modułów rejestrują pokrycie testami zgodności, a nie gwarancję,
że wszystkie operacje na kolekcjach zachowują się identycznie między
interpreterem a wykonaniem natywnym. Audyty poszczególnych modułów
obejmują różne podzbiory; wybierając tryb wykonania, kieruj się
ograniczeniami backendu właściwymi dla danego API.

**Znane ograniczenie:** natywna alokacja `List<Byte>` może zwrócić
nieprawidłowy uchwyt na ścieżce zmniejszania i ponownego powiększania
(shrink-and-regrow). Nie polegaj na natywnej zmianie rozmiaru list
bajtów w środowisku produkcyjnym, dopóki ta ścieżka nie zostanie
zweryfikowana. Testy zmniejszania, wstawiania (`push`), rezerwacji
(`reserve`) i zachowania wartości dla pustych i niepustych `List<Byte>`
oraz `List<Int>` przechodzą w interpreterze. Wyniki te dotyczą tych
konkretnych operacji, a nie każdej metody `List` ani innej kolekcji.

:::

| Status | Znaczenie |
|---|---|
| **complete** | Wszystko, czego wymaga **stable**, a ponadto próg pokrycia wyznaczony przez inwentarz zgodności dla najwyższej oceny: prawa algebraiczne przypięte testami własnościowymi, zweryfikowana integracja między modułami biblioteki standardowej oraz wdrożone lub przekierowane ustalenia audytu modułu. Ukończenie wymaga również testów end-to-end zarówno w interpreterze, jak i w natywnym backendzie AOT; samo **stable** tego nie implikuje. |
| **stable** | Pokryty zestaw testów przechodzi w interpreterze. Pokrycie natywne musi być określone osobno; ten status nie ustanawia parytetu backendów. Zobacz [wspólną konwencję statusów](./status-convention.md#status-keywords). |
| **partial** | Jedynie podzbiór API ma pokrycie testami zgodności. Przed użyciem zapoznaj się z ograniczeniami dotyczącymi poszczególnych backendów; sam przechodzący lub nieignorowany test nie gwarantuje bezpieczeństwa produkcyjnego. |
| **regression-only** | Moduł jest zablokowany przez błędy nadrzędne w bibliotece standardowej lub na poziomie języka. Testy publicznego API pozostają wyłączone; jedynie testy regresyjne oznaczone `@ignore` utrwalają kształty defektów. Nie używać produkcyjnie. |
| **undocumented** | Dokumentacja w tym podręczniku jest autorytatywna, a moduł nie jest kierowany przez pakiet zgodności `core-tests/`. Bieżąca strona jest możliwie najwierniejszym zrzutem kodu źródłowego i może odbiegać od zachowania w czasie wykonania. |
| **unverified** | Pakiet zgodności nie został uruchomiony dla tego modułu, więc żadna pozycja w jego wierszu nie stanowi pomiaru. W odróżnieniu od **undocumented**, moduł JEST kierowany do `core-tests/`, ale nie odnotowano żadnego wyniku od czasu wprowadzenia kontroli żywotności wymagającej takiego zapisu. |

| Moduł | Status | Pakiet zgodności |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — testy zmniejszania/ponownego powiększania oraz rezerwacji w interpreterze zachowują wartości `Byte` i `Int`. Natywna alokacja list bajtów pozostaje na tej ścieżce niebezpieczna; zobacz ograniczenie backendu powyżej. Pokrycie pozostałych metod jest częściowe. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — pokrycie w interpreterze obejmuje wyszukiwanie, wstawianie, usuwanie oraz mutację przez `get_mut`. Operacje Entry, helpery iteratorów i kopiowanie map pozostają niekompletne. Zobacz [Wsparcie dla Map](#map-support). Wyniki interpretera nie potwierdzają pokrycia natywnego. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — pokrycie testami jednostkowymi, własnościowymi, integracyjnymi i przypiętymi testami regresji. `Set.insert` zwraca `Bool`; `Set.union` i `Set.intersection` automatycznie dereferencjonują szukane elementy będące referencjami CBGR (referencjami generacyjnymi opartymi na uprawnieniach). |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — konstruktory, pożyczone zapytania, algebra krotności oraz przerwane `retain` przechodzą w interpreterze. Natywne wstawienie duplikatu z kluczem afinicznym może zgłosić błędną krotność. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — pokrycie w interpreterze obejmuje `get`, `get_mut` przy zawijaniu bufora, `contains`, `clear` + ponowne wypełnienie, `with_capacity`, przypadki brzegowe dla jednoelementowych kolejek, wielokrotne `push_front`, opróżnianie do zera i ponowne wypełnianie oraz naprzemienne `push`/`pop`. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — tworzenie, `push_pop` i `replace` w każdym wariancie, `try_push`, zbiory jednoelementowe, wstawianie w obu kierunkach, duplikaty, konwersje list, `clear` oraz zbiorczy `drain` są pokryte z użyciem bezpiecznych akcesorów indeksowanych. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — interpreter obsługuje wstawianie, mutowalne wyszukiwanie, usuwanie, podziały korzenia, łączenie węzłów oraz porządkowanie kluczy zdefiniowanych przez użytkownika w zestawach jednostkowych, własnościowych, integracyjnych i regresyjnych. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — pożyczony dostęp, wyszukiwanie według klucza, stabilne porządkowanie elementów afinicznych, kolejne porcje (`chunks`) oraz pierwszy wynik iteratorów `windows` i `split` są pokryte w interpreterze. [Narzędzia dla wycinków](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą pod `--interp`, obejmując ograniczanie pojemności, aktualizacje aktualności użycia (recency), eksmisję, kolizje, statystyki oraz posiadane na własność wartości zastępujące. [Pamięci podręczne](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — pożyczanie aktualnych wartości, wygasanie terminów, czyszczenie wygasłych wpisów i usuwanie z powodu pojemności przechodzą w interpreterze w zestawach jednostkowych, własnościowych, integracyjnych i regresyjnych. [Pamięci podręczne](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — konstruktory, przynależność, liczniki, reset, `BloomFilter.try_new` oraz warianty błędów są pokryte. |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — konstruktory, stałe precyzji, wariant błędu oraz przypadek niezgodności precyzji w `merge` są w całości pokryte. |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — tworzenie i algebra błędów są pokryte. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) opisuje wypełnianie, równomierne zastępowanie, własność, resetowanie oraz limit licznika strumienia w interpreterze. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — interfejs pustego pierścienia (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) jest pokryty; integracja `add_node` nie jest pokryta w pakiecie zgodności. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — izolowane wierzchołki, krawędzie równoległe, pętle własne i pożyczone listy krawędzi są pokryte w interpreterze. [Kolekcje grafowe](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — tworzenie skierowanej krawędzi `Edge<V, L>`, dostęp do pól, `Clone` oraz nieetykietowany alias `UEdge<V>` są pokryte w interpreterze. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą w interpreterze, pokrywając warianty `AliasError` oraz metadane samplera. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Kolekcje grafowe](#graph-collections) opisuje kolejność zależności, kolizje, zduplikowane krawędzie, cykle oraz konsumujące przechodzenie pokryte w interpreterze. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — dokładne wyszukiwanie, wyliczanie prefiksów, puste klucze i afiniczna własność wartości są pokryte w interpreterze. [Drzewo trie na bajtach](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — gęste (`UnionFindInt`) i generyczne (`UnionFind<T>`) lasy zbiorów rozłącznych z kompresją ścieżek i obsługą kolizji są pokryte w interpreterze. [Zbiory rozłączne](#unionfindint-and-unionfind-disjoint-set-union) |

### Drzewo trie na bajtach {#byte-trie}

`Trie<V>` przyjmuje dowolne wycinki bajtów, w tym klucz pusty. `insert`
zwraca poprzednią wartość w razie dokładnego dopasowania. `remove` przekazuje
tę wartość wywołującemu i zachowuje osiągalność dłuższych kluczy. Obie
operacje akceptują wartości nieimplementujące `Clone`. `contains` sprawdza
wyłącznie dokładny klucz.

`get`, `longest_prefix` i `entries_with_prefix` zwracają kopie posiadane na
własność i wymagają `V: Clone`. Wyszukiwanie najdłuższego prefiksu może
zwrócić klucz pusty jako wartość awaryjną. Wyliczanie prefiksów zwraca
pełne klucze w nieokreślonej kolejności i przechodzi głębokie gałęzie
iteracyjnie.

Na systemie macOS arm64 wstawianie, wyliczanie i usuwanie 2048-bajtowego
klucza opartego na liście działa w kodzie natywnym. Wyszukiwanie
najdłuższego prefiksu po wypełnieniu kilkoma powiązanymi kluczami może
spowodować błąd pamięci. Kompilator natywny może również odrzucić klucze
będące tablicami o stałym rozmiarze podczas konwersji do wycinków bajtów.

### Kolekcje grafowe {#graph-collections}

#### Słownictwo krawędzi (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` definiuje współdzielone typy krawędzi skierowanych używane zarówno przez `core.collections.adjacency_list`, jak i `core.math.graph`. Montuj bezpośrednio przez `mount core.collections.graph.{Edge, UEdge};` (brak reeksportu w `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // nieetykietowana krawędź skierowana
```

`Edge<V, L>` implementuje `Clone`, gdy `V: Clone` i `L: Clone`.

#### `AdjacencyList<V, L>` i `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` zachowuje kolejność wstawiania wierzchołków. `add_edge`
rejestruje oba końce, zachowuje krawędzie równoległe w kolejności ich
wstawiania oraz przenosi etykietę do krawędzi. Dla izolowanego wierzchołka
`out_edges_ref(&v)` zwraca `Some` z pustą listą. Nieznany wierzchołek daje
`None`. Listy krawędzi pozostają pożyczone z grafu.

`TopoGraph<N>` przechowuje każdy odrębny węzeł raz. Węzły implementują
`Hash + Eq`. Gdy skróty (hashe) są równe, graf porównuje klucze pod kątem
równości. Powtórzone krawędzie liczą się jako jeden warunek wstępny. Każda
fala gotowych węzłów zachowuje kolejność wstawiania wierzchołków. Cykl
zwraca `TopoError.Cycle` z etykietami takimi jak `"node 0"` dla
indeksowanych od zera pozycji wstawienia nierozwiązanych węzłów, włączając
węzły, których warunki wstępne zależą od cyklu.

`toposort()` zwraca kopie posiadane na własność i wymaga `N: Clone`.
`append_sorted(&mut output)` konsumuje graf i przenosi oryginalne wartości
za istniejący prefiks wyjścia. Cykl pozostawia całe wyjście bez zmian.

Na macOS natywny program sprawdzający etykiety krawędzi równoległych oraz
inny program sortujący klucze rekordowe o równych skrótach mogą zwracać
inne wyniki niż interpreter.

### Podstawowe struktury danych {#core-data-structures}

| Plik | Zawartość |
|---|---|
| `list.vr` | `List<T>` + adaptery (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (wielozbiór haszujący o ściśle dodatnich krotnościach) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, iteratory zakresów |
| `slice.vr` | narzędzia wycinków — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | słownik krawędzi grafów — `Edge<V, L>`, `UEdge<V>` |

### Pamięci podręczne i szkice probabilistyczne {#caches-probabilistic-sketches}

| Plik | Zawartość |
|---|---|
| `lru.vr` | `LruCache<K,V>` — czysty LRU ograniczony pojemnością |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + czas życia (TTL) na wpis |
| `bloom.vr` | `BloomFilter` — zbiór probabilistyczny „czy X jest obecne?” |
| `hyperloglog.vr` | `HyperLogLog` — liczność „ile unikalnych?” |
| `count_min.vr` | `CountMinSketch` — częstość „jak często widziano X?” |
| `reservoir.vr` | `Reservoir<T>` — równomierna próbka strumieniowa (Algorytm R) |
| `consistent_hash.vr` | `ConsistentHashRing` — rozkład zgodny z Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — metoda aliasowa Walkera do losowania ważonego w czasie O(1) |

Każda kolekcja deklaruje protokoły dostępne dla swoich typów elementów.
Przykładowo `List<T>` implementuje `IntoIterator`, a `list.iter()` zwraca
`ListIter<T>`, który implementuje zarówno `Iterator`, jak i `IntoIterator`.
Każdy iterator kolekcji w `core.collections` — w tym `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>` oraz `MultisetDistinctIter<T>` — implementuje `IntoIterator`,
dzięki czemu dowolny iterator zwrócony przez `.iter()`, `.into_iter()` lub `.values_mut()`
działa bezpośrednio w pętlach `for`. `Set<T>` wymaga `T: Hash + Eq`
do iteracji. Sekcje poszczególnych kolekcji podają ograniczenia dla
klonowania, porównywania i haszowania. Równe kolekcje muszą dawać ten sam
skrót nawet przy różnej kolejności wstawiania, jeśli ich równość ignoruje
kolejność wstawiania.

---

## `List<T>` — tablica dynamiczna {#list-dynamic-array}

### Pamięć własnościowa a pożyczone elementy {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` oraz `Deque<T>` są właścicielami swojej
pamięci zaplecza. Ich wskaźniki alokacji same w sobie nie powodują, by
zwracany wynik posiadany na własność pożyczał zmienne lokalne wywołującego.
Kompilator odróżnia tę pamięć od referencji niesionych przez rzeczywiste
typy elementów, kluczy czy wartości: zwrócenie `List<Int>` różni się od
zwrócenia `List<&Int>`, której elementy nadal pożyczają inne wartości.
Zagnieżdżone rekordy i aliasy typów zachowują to rozróżnienie.

Posiadanie alokacji na własność nie wydłuża czasu życia widoku w jej głąb.
Wywołanie zwrotne zwracające referencję do kolekcji musi zachować czas
życia kolekcji, a kolekcja referencji nie może przeżyć swoich obiektów
docelowych. Te same reguły obowiązują, gdy deklaracje pochodzą ze
skompilowanego `cog`. Typ użytkownika o tej samej krótkiej nazwie nie
dziedziczy kontraktu pamięci standardowej kolekcji.

### Operacje {#operations}

Dodawanie lub zdejmowanie z końca zajmuje zamortyzowany czas O(1).
Indeksowanie zajmuje O(1). Wstawianie w środku zajmuje O(n), ponieważ
późniejsze elementy muszą zostać przesunięte.

| Operacja | Wymagania dla elementów | Wynik |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formatuje każdy element i wstawia separator pomiędzy sąsiednie elementy. Pusta lista daje pusty tekst. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Sumuje klonowane elementy od lewej do prawej, zaczynając od `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Mnoży klonowane elementy od lewej do prawej, zaczynając od `T.one()`. |
| `rows.flatten()` | `List<List<T>>` z `T: Clone` | Zwraca nową `List<T>` zawierającą sklonowane elementy każdego wiersza w kolejności. Puste wiersze nie dodają żadnych elementów. |

### Tworzenie {#construction}

| Operacja | Wynik |
| --- | --- |
| `List.new()` | Pusta lista. Otaczająca adnotacja `List<T>` może dostarczyć typ elementu. |
| `List.with_capacity(n)` | Pusta lista z miejscem na żądaną liczbę elementów. Błąd alokacji wywołuje panikę. |
| `List<T>.try_with_capacity(n)` | `Result<List<T>, AllocError>`. Ujemna pojemność daje `AllocError.CapacityOverflow`. |
| `List.from(array)` | Przenosi elementy tablicy posiadanej na własność do listy w kolejności źródłowej. |
| `List.from_slice(slice)` | Klonuje elementy pożyczonego wycinka do listy. |

Tablica zawierająca wartości afiniczne jest konsumowana przez `List.from`.
Użyj `List.from_slice(&values[..])`, aby sklonować elementy i zachować
oryginalną tablicę. Lista może także przechowywać niezależne wyłączne
referencje do ich oryginalnych wartości.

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

Udana rezerwacja pozostawia długość bez zmian. Jeśli lista przechowuje
referencje, powiększanie jej bufora zachowuje ich obiekty docelowe.
Pożyczenie slotu elementu musi się zakończyć przed operacją mogącą
przemieścić bufor. Wyspecjalizowany konstruktor może wystąpić bezpośrednio
w wyrażeniu `match`, także wtedy, gdy typem elementu jest referencja.

`[1, 2, 3]` tworzy literał tablicowy. `[0; 10]` powtarza element dziesięć
razy. Tworzenie z literału tablicowego korzysta z kanonicznej deklaracji
kolekcji i jej wspieranej operacji konstrukcyjnej. Typ użytkownika o nazwie
`List`, argumenty typów generycznych ani sam znacznik `ArrayCoercible`
nie nadają tej operacji.

Funkcja lub domknięcie zwracające `List<T>` może skopiować bezpośrednio
wytworzoną upakowaną tablicę liczbową do nowej listy obsługującej wzrost.
Ta konwersja ma [określone granice na granicy zwrotu](../language/types.md#returning-an-array-as-a-list);
nie dotyczy każdego wyrażenia o typie tablicowym ani argumentu funkcji.

### Pojemność i rozmiar {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` i `Deque.len()` można wywołać z `pure fn`, w tym gdy
kontener przechowuje elementy afiniczne. Obie funkcje pożyczają kontener
i pozostawiają jego elementy żywe.

### Dostęp {#access}

| Operacja | Wynik | Poza zakresem lub pusta |
|---|---|---|
| `xs[i]` | Element pod indeksem `i` | Panikuje |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Użyj mutowalnego akcesora, aby edytować element w miejscu. Udane
wyszukiwanie daje wywołującemu wyłączny dostęp do tego slotu. Lista może
ponownie rosnąć lub zostać przeniesiona po ostatnim użyciu pożyczenia.
Ujemne indeksy również zwracają `None`.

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

### Surowe wskaźniki {#raw-pointers}

`xs.as_ptr()` zwraca `*const T`. Przy wyłącznym dostępie `xs.as_mut_ptr()`
zwraca `*mut T`. Utrzymuj właściciela przy życiu, a alokację stabilną
podczas korzystania ze wskaźnika. Zainicjalizowany zakres zawiera
`xs.len()` elementów. Lista o zerowej pojemności może zwrócić wskaźnik pusty.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` oraz literały z
zadeklarowanym celem `List<Byte>` przechowują kolejne bajty ciągle. Kod
generyczny otrzymuje ten sam układ, gdy jego typ elementu rozwiązuje się do
`Byte`. Takie listy mogą dostarczyć surowy obszar bajtów funkcji obcej (FFI).

Lista dostarczona przez hosta lub załadowana z kodu bajtowego może
przechowywać każdy bajt w szerszym slocie `Value`. Obie metody
wskaźnikowe sprawdzają krok (stride) przed wydaniem wieloelementowego
zakresu. Indeksowanie, iteracja i pożyczone wycinki działają również z
tymi szerszymi slotami. Aby uzyskać kolejne bajty z takiej listy, utwórz
upakowanego właściciela i skopiuj elementy.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Dla alokacji `List<Int>` i `Deque<Int>` opartych na slotach `Value`,
8-bajtowe surowe odczyty i zapisy (`ptr_read`, `ptr_write`) przez
`as_ptr()` i `as_mut_ptr()` śledzą wyeksportowaną pamięć sterty między
Poziomem 0 a Poziomem 1, dzięki czemu reprezentacja slotów `Value` w Verum
jest dekodowana i kodowana spójnie oraz unieważniana przed zwolnieniem
pamięci zaplecza. Surowe alokacje, upakowane `List<Byte>` i obce bufory
zachowują zwykłą semantykę słowa maszynowego; obce API nadal wymagają
własnego jawnego układu skalarnego lub rekordowego.

### Modyfikacja {#mutation}

| | |
|---|---|
| `xs.push(value)` | Dopisuje jeden element. |
| `xs.try_push(value) -> Result<(), AllocError>` | W razie błędu powiększania zwraca błąd alokatora i zachowuje istniejące elementy oraz pojemność. Odrzucona wartość jest zwalniana (dropped). |
| `xs.pop() -> Maybe<T>` | Przenosi na zewnątrz ostatni element. |
| `xs.pop_front() -> Maybe<T>` | Przenosi na zewnątrz pierwszy element. Pusta lista zwraca `None`. |
| `xs.append(&mut other)` | Przenosi wszystkie elementy na koniec w kolejności. Opróżniona lista zachowuje swoją pojemność. |
| `xs.split_off(at) -> List<T>` | Przenosi sufiks zaczynający się od `at` do nowej listy. |
| `xs.extract_if(predicate) -> List<T>` | Przenosi pasujące elementy do nowej listy. Obie listy zachowują swoją pierwotną kolejność. Jeśli predykat panikuje, lista źródłowa zachowuje wszystkie swoje elementy. |
| `xs.insert(index, value)` | Przenosi wartość do listy i przesuwa następne elementy o jedną pozycję w prawo. |
| `xs.remove(index) -> T` | Przenosi przechowywany element na zewnątrz i przesuwa następne elementy w lewo. Referencje niesione przez zwracaną wartość nadal pożyczają swoje oryginalne obiekty docelowe. |
| `xs.swap_remove(index) -> T` | Przenosi element spod `index` na zewnątrz i wypełnia lukę ostatnim elementem w czasie O(1). |
| `xs.swap(i, j)` | Zamienia dwa elementy w miejscu. Równe indeksy pozostawiają listę bez zmian. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | rozszerza elementami z iteratora |
| `xs.retain(\|x\| pred(x))` | zachowuje tylko pasujące elementy |
| `xs.dedup()` | usuwa kolejne duplikaty (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord, szybsze, niestabilne |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Pożycza wartość (`&T`) i klonuje ją raz dla każdego elementu. Wymaga `T: Clone`. |
| `xs.fill_with(\|\| make())` | Wywołuje generator raz dla każdego elementu. Pusta lista nie wykonuje żadnych wywołań. |
| `xs.resize(new_len, value)` | T: Clone |

Zarówno `swap`, jak i `swap_remove` panikują przy indeksie poza granicami.
Ich odbiorca `@noescape &mut self` ogranicza wyłączne pożyczenie listy do
czasu trwania wywołania. Jeśli usuniesz element z `List<&Int>`, zwrócona
referencja nadal pożycza oryginalną liczbę całkowitą.

### Wycinki {#slicing}

```verum
xs[a..b]              // panikuje dla zakresu poza granicami
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Dla `T: Clone`, `xs.take(n)`, `xs.skip(n)` oraz `xs.slice(start, end)`
zwracają niezależnie posiadaną na własność `List<T>`. Wywołują one
`clone()` elementu raz na wybraną pozycję w kolejności źródłowej. Pusty
wynik nie wywołuje żadnej metody elementu. Obie granice `slice` są
przycinane do długości listy, a koniec jest wyłączny.

### Iteracja {#iteration}

```verum
xs.iter()                 // ListIter<T>      leniwy, Item = &T
xs.iter_mut()             // ListIterMut<T>   leniwy, Item = &mut T
xs.into_iter()            // IntoList<T>      leniwy, Item = T; konsumuje xs
xs.drain(start, end)      // Drain<T> jest właścicielem usuniętego zakresu, Item = T

xs.chunks(n)              // List<List<T>>    ZMATERIALIZOWANE
xs.chunks_exact(n)        // List<List<T>>    ZMATERIALIZOWANE, reszta ODRZUCANA
xs.chunks_exact_remainder(n)  // List<T>      część odrzucana przez chunks_exact
xs.windows(n)             // List<List<T>>    ZMATERIALIZOWANE
xs.enumerate()            // List<(Int, T)>   ZMATERIALIZOWANE
```

Własnościowy iterator listy przenosi swoje elementy. Dla `List<(Int, &Int)>`
każda para zachowuje swoją referencję do oryginalnej liczby całkowitej.
Zebranie tych par zachowuje obie referencje w ich pierwotnej kolejności.

:::caution{title="Niektóre z nich zwracają adresy ze sterty zamiast elementów"}
Sprawdzone na Poziomie 0 dla `[1, 2, 3, 4]`, a podział nie przebiega tam,
gdzie można by się spodziewać:

| Odpowiada poprawnie | Odpowiada wskaźnikami lub gorzej |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` odczytuje ze sterty niepowiązany napis. Długości i separatory
zgadzają się na całej linii, przez co problem bywa niewidoczny w prostych
testach dymnych (smoke test): błędne są tylko ELEMENTY.

**Dlaczego podział przebiega właśnie tak.** Chociaż `List<T>` deklaruje `{ len: Int, cap: Int, ptr: *mut T }`, ciała biblioteki standardowej na Poziomie 0 VBC, które indeksują bezpośrednio względem surowego pola wskaźnika, nadal mogą błędnie rozwiązywać elementy, podczas gdy metody odpowiadające poprawnie są przechwytywane natywnie przez interpreter, dzięki czemu ich ciała nigdy się nie uruchamiają. Istnieje 41 takich przechwyceń wobec 96 metod dotykających wskaźnika.

Dopóki nie zostanie to naprawione, wybieraj przechwycone formy powyżej
i sprawdzaj przez jednorazowe wypisanie każdą metodę zwracającą listę,
na której polegasz.
:::

`xs.drain(start, end)` usuwa przedział półotwarty natychmiast. Listy można
używać, podczas gdy jej usunięte elementy są konsumowane z dowolnego końca.
Zwolnienie (drop) iteratora zwalnia każdy pozostały element dokładnie raz.
Obie granice muszą spełniać `0 <= start <= end <= xs.len()`. Pusty zakres
pozostawia listę nienaruszoną.

**Dolna grupa alokuje.** `List` nie implementuje `Iterator` — `chunks`,
`windows` oraz `enumerate` są metodami samej `List` i każda z nich
buduje cały wynik przed jego zwróceniem, więc `xs.chunks(n)` na liście
milionoelementowej zaalokuje porcje o łącznym rozmiarze miliona elementów
niezależnie od tego, czy skonsumujesz je wszystkie. Istnieją formy leniwe
i są one dostępne poprzez `iter()`, które implementuje `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — leniwy
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — leniwy
xs.iter().enumerate()     // leniwy
```

### Wyszukiwanie {#searching}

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

### Konwersja {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // klonuje do nowej List
```

### Przykład {#example}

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

### Pułapka — `swap_remove` niszczy kolejność {#pitfall-swapremove-destroys-order}

`swap_remove(i)` działa w czasie O(1), ponieważ zamienia element z ostatnim.
Jeśli kolejność ma znaczenie, użyj `remove(i)` (O(n)).

---

## `Map<K, V>` — mapa haszująca {#map-hash-map}

Mapa haszująca z `K: Hash + Eq`.
[Implementacja źródłowa](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
wykorzystuje próbkowanie Robina Hooda; interpreter stosuje osobną
reprezentację w czasie wykonania. Zobacz [Wsparcie dla Map](#map-support),
aby poznać wynikające z tego ograniczenia API.

Dwie mapy są równe, gdy zawierają te same klucze, a każda odpowiadająca
wartość jest równa, niezależnie od kolejności wstawiania. `V: PartialEq`
obsługuje porównywanie. `V: Eq` daje mapie dodatkowo równość zwrotną.
Klucze i wartości mogą uczestniczyć bez implementowania `Debug`.

Sygnatury i formy wywołań w tej sekcji to fragmenty referencyjne,
a nie samodzielne programy. Pełny przykład wyszukiwania znajduje się w
[książce kucharskiej kolekcji](/pl/docs/cookbook/collections#map-values-and-mutable-access).

### Tworzenie {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Rozmiar {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Dostęp {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // panikuje przy braku klucza
```

`get` przyjmuje klucz przez wartość i zwraca `V` wewnątrz `Maybe`; nie
zwraca referencji do slotu wartości w mapie. Nie jest to obietnica
głębokiej kopii: wartości zawierające referencje nadal mogą tworzyć aliasy
do innych obiektów. `get_mut` pożycza klucz i — jeśli istnieje — zwraca
mutowalną referencję do przechowywanej wartości. Zastąpienie `*value`
poprzez tę referencję aktualizuje oryginalną mapę.

Utrzymuj mapę przy życiu i zakończ zwrócone pożyczenie przed wstawianiem,
usuwaniem lub czyszczeniem wpisów, rezerwowaniem pojemności, zmniejszaniem
lub inną przebudową jej tablicy. Operacje te mogą usuwać lub przemieszczać
sloty. Zmiana przechowywanej wartości przez `&mut V` nie dopuszcza
równoczesnej zmiany struktury mapy. Jest to wymóg poprawności; nie oznacza
on twierdzenia, że każde użycie nieaktualnej referencji zostanie wykryte.

### Modyfikacja {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // zwraca poprzednią wartość, jeśli istniała
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter zwraca (K, V)
```

W `m.insert_if_absent(key, value)` wolny klucz zwraca `Result.Ok` z mutowalną
referencją do nowo zapisanej wartości. Zduplikowany klucz zachowuje zapisany
klucz i wartość. W takim przypadku `Result.Err` zwraca dostarczoną wartość
wywołującemu. Zakończ mutowalne pożyczenie przed usuwaniem wpisów lub
rezerwowaniem pojemności.

### Wsparcie dla Map {#map-support}

Ukierunkowane testy w interpreterze obejmują obecne i brakujące klucze,
zastępowanie skalarów przez `get_mut` oraz mutację wewnątrz zagnieżdżonych
wartości wariantowych. Kolejne wywołanie `get` obserwuje zmieniony wpis.
Nie stanowi to dowodu na kompletne wsparcie dla `Map`.

Metody źródłowe i reprezentacja w czasie wykonania nie dzielą jednego
układu wpisów: źródło używa slotów zawierających klucz, wartość, skrót
i odległość próbkowania, podczas gdy interpreter przechowuje pary
klucz/wartość.

Entry API oraz inne metody odwołujące się do układu źródłowego, w tym
`get_key_value` i `remove_entry`, pozostają niekompletne. Błędy nie
ograniczają się do pustych map. Udane `get` nie dowodzi, że te metody
potrafią poprawnie odczytać tę samą tablicę. Helpery iteratorów i kopiowanie
map mają również osobne ograniczenia wymienione w sekcji
[otwartych defektów](#open-defects-in-collections).

W kodzie wstawiania-lub-aktualizacji używaj `get` lub `get_or`, po których
następuje `insert`; ten wzorzec pokazuje
[książka kucharska](../cookbook/collections.md#the-entry-api).
Te wyniki interpretera nie ustanawiają wsparcia dla natywnego AOT, ogólnego
wsparcia Entry API ani egzekwowania każdej reguły unieważniania pożyczeń.

### Entry API — wstawianie lub aktualizacja bez podwójnego wyszukiwania {#entry-api-insert-or-update-without-double-lookup}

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

// Tylko dla Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // zwraca starą
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Iteracja {#iteration-1}

| Metoda | Iterator | Element |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; konsumuje mapę |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; konsumuje wpisy |

Każde wywołanie `next()` na `drain` mapy przenosi jeden zajęty klucz i wartość
do wywołującego. Wczesne zwolnienie iteratora `drain` zwalnia pozostałe
wpisy. Pusta mapa zachowuje swoją pojemność dla późniejszych wstawień.

`keys()` i `values()` zwracają iteratory. Wywołaj `next()`, aby przejść
dalej; wyczerpanie zwraca `Maybe.None`. `keys_list()` i `values_list()`
zbierają posiadane na własność wartości do list i wymagają `Clone` dla
odpowiedniego typu elementu. Dla iteratora kluczy lub wartości `len()`
liczy nadal dostępne wpisy. Udane `next()` zmniejsza tę liczbę o jeden.
Iterator po pustej mapie ma długość zero. Operacje te mają pokrycie w
interpreterze dla map wypełnionych i pustych.

Interpreter odczytuje oba pola w miejscu i w tym przykładzie oblicza 76.
Na systemie macOS program natywny kończy działanie błędem naruszenia
ochrony pamięci (segmentation fault).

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

**Kolejność iteracji jest NIEOKREŚLONA.** `Map` używa adresowania otwartego z
znacznikami usunięcia (tombstones), a `resize` przenosi wpisy, więc kolejność
zależy od skrótów i historii wstawień — na przykład wstawienie
`zebra, apple, mango, kiwi` i iteracja po kluczach może dać
`mango kiwi apple zebra`. Nic w `core/collections/map.vr` nie obiecuje
inaczej, a poniższa implementacja `Hash` jest z tego samego powodu
celowo niezależna od kolejności. Posortuj klucze, gdy potrzebujesz
określonego porządku, i nigdy w teście nie porównuj iteracji po `Map`
z literałem.

Iteracja współdzielona pozostawia własność w mapie. Klucze i wartości
afiniczne można przeglądać poprzez zwracane referencje, także wtedy, gdy
kilka kluczy ma ten sam skrót. `into_iter()` przenosi własność każdego
klucza i wartości do wywołującego.

`iter_mut()` pożycza mapę na wyłączność i zwraca współdzielony klucz oraz
mutowalną wartość. Zapis poprzez zwróconą wartość zmienia wpis widziany
przez `get()`. `values_mut()` zwraca wyłącznie mutowalną wartość.
Utrzymuj mapę przy życiu do czasu zakończenia pracy z iteratorem i jego
pożyczonymi wpisami. `drain()` usuwa wpisy i zwraca pary posiadane na
własność.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Szkice Entry API {#entry-api-sketches}

Poniższe szkice referencyjne opisują zadeklarowane Entry API i zachowują
powyższe [ograniczenie interpretera](#map-support).

```verum
// zliczanie słów
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// grupowanie po kluczu
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// wstawienie lub aktualizacja
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Pułapka — modyfikacja podczas iteracji {#pitfall-mutating-while-iterating}

Nie wstawiaj, nie usuwaj, nie czyść ani nie zmieniaj rozmiaru mapy, gdy
jej iterator jest w użyciu. Zbierz zmiany i zastosuj je po zakończeniu
iteracji albo użyj `retain`.

---

## `Set<T>` — zbiór haszujący {#set-hash-set}

`T: Hash + Eq`.

### Tworzenie {#construction-2}

| Konstruktor | Wynik |
|---|---|
| `Set.new()` | Pusty zbiór |
| `Set.with_capacity(cap)` | Pusty zbiór z miejscem na co najmniej `cap` elementów |
| `Set.from(values)` | Zbiór zawierający różne wartości z tablicy |

### Rozmiar i dostęp {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // zwraca przechowywaną wartość
```

`s.iter()` pożycza zbiór i ma typ elementu `&T`. Zarówno `s.into_iter()`,
jak i `s.drain()` zwracają elementy posiadane na własność. Wstawienie
duplikatu zwraca `false` i zachowuje przechowywany klucz. Klonowanie
zbioru, którego elementy implementują `Clone`, tworzy niezależny zbiór.
Na systemie macOS programy natywne tworzące i kopiujące `Set<Text>` lub
przechowujące klucze z własnym destruktorem mogą zakończyć działanie w
trakcie wykonania.

`drain` zbioru pomija usunięte klucze. Po wyczerpaniu kolejne wywołania
`next()` zwracają `Maybe.None`.

`find(predicate)` zwraca `Maybe.Some` z pierwszym pasującym kluczem w
kolejności przechodzenia lub `Maybe.None`, gdy predykat nie pasuje do
żadnego klucza. Zwrócona referencja pożycza przechowywany klucz ze zbioru.

### Modyfikacja {#mutation-2}

```verum
s.insert(value) -> Bool        // true, jeśli był nowy
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // usuwa i zwraca przechowywaną wartość
s.replace(value) -> Maybe<T>   // zastępuje, jeśli obecny
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` wstawia brakujący klucz i zwraca `Maybe.None`. Dla
klucza równego istniejącemu zbiór zapisuje przychodzący klucz i zwraca
poprzedni w `Maybe.Some`. `into_list()` konsumuje zbiór i zwraca jego
klucze w nieokreślonej kolejności. Lista zachowuje własność każdego
przechowywanego klucza. Obie operacje akceptują klucze afiniczne
implementujące `Hash` i `Eq`.

### Algebra zbiorów {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — NOWY zbiór, nie iterator
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Wszystkie cztery zwracają `Set<T>` od razu**, budowany zachłannie —
`union` klonuje `self` i wstawia elementy drugiej strony. Nie są to
leniwe widoki, nie ma czego zbierać przez `.collect()`, a `Set<T>` nie
ma metody `.copied()`. Każda z nich wymaga więc `T: Clone`.

`a.extend_from_set(&b)` dodaje klucze i zachowuje reprezentanta w `a`,
gdy zbiory zawierają równe klucze. `a.remove_from_set(&b)` usuwa ich
wspólne klucze. `a.symmetric_difference_update(&b)` usuwa wspólne klucze
i dodaje klucze obecne tylko w `b`. Każda aktualizacja pożycza zbiór
źródłowy na czas trwania wywołania.

Przecięcie w miejscu `a.retain_from_set(&b)` usuwa każdy klucz z `a`, który
nie ma równego klucza w `b`. Każdy ocalały klucz zachowuje swoją pierwotną
wartość w zbiorze docelowym. Ta operacja również akceptuje klucze afiniczne.

### Przykład {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Implementacje protokołów {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // niezależny od kolejności
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Plus operatory zbiorów na &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// oraz przypisania w miejscu BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Implementacje `Eq` i `Hash` są niezależne od kolejności — dwa zbiory
o tych samych elementach, lecz różnej kolejności wstawiania, są sobie
równe i dają ten sam skrót. Implementacja deleguje do leżącej pod spodem
struktury `Map<T, ()>`, dzięki czemu semantyka zbioru wynika wprost z
niezależnych od kolejności niezmienników mapy.

---

## `Multiset<T>` — wielozbiór haszujący z krotnościami {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Uogólnienie `Set<T>`: każdy element niesie całkowitoliczbową
**krotność** ≥ 1. Wstawienie wartości już obecnej → zwiększa krotność;
usunięcie → zmniejsza ją; osiągnięcie zera usuwa wpis.

Oparty na `Map<T, Int>` dokładnie tak samo, jak `Set<T>` opiera się na
`Map<T, ()>` — to samo haszowanie Robina Hooda, ten sam zamortyzowany
czas O(1) dla operacji na pojedynczym elemencie.

### Dwa różne rozmiary {#two-distinct-sizes}

Wielozbiory mają dwa naturalne pojęcia „rozmiaru”, oba są udostępnione:

| Metoda | Zwraca | Koszt |
|---|---|---|
| `distinct_len()` | liczba unikalnych elementów (= \|nośnik\|) | O(1) |
| `cardinality()` | suma krotności (Σ krotności) | O(1) — buforowana |

Przestarzała metoda `len()` **nie** jest udostępniana, aby wymusić wybór —
`Set.len()` ma jedną odpowiedź, `Multiset.len()` miałoby dwie; zmuszenie
wywołującego do wyboru zapobiega cichym błędom niewłaściwego rozmiaru.

### Tworzenie {#construction-3}

| Konstruktor | Zachowanie |
|---|---|
| `Multiset.new()` | Tworzy pusty wielozbiór. |
| `Multiset.with_capacity(cap)` | Wstępnie alokuje kubełki dla różnych kluczy. |
| `Multiset.try_with_capacity(cap)` | Zwraca wielozbiór lub `AllocError`. Przepełnienie pojemności zachowuje żądany rozmiar. |
| `Multiset.from(values)` | Przyjmuje tablicę kluczy i zlicza każde wystąpienie. |
| `Multiset.from_counts(pairs)` | Przyjmuje tablicę par klucz i krotność. Dodatnie krotności sumują się. Zerowe i ujemne krotności nic nie wnoszą. |

Oba konstruktory tablicowe przejmują własność swoich kluczy. Klucze
wymagają `Hash + Eq`. Pożyczone wyszukiwania i usuwania działają również
dla kluczy bez implementacji `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Dostęp {#access-2}

```verum
m.distinct_len() -> Int        // |nośnik|
m.cardinality()  -> Int        // Σ krotności
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // krotność v (0, jeśli nieobecny)
m.contains(&v) -> Bool         // count(v) > 0
```

### Modyfikacja {#mutation-3}

```verum
m.insert(value)            -> Int      // zwraca nową krotność
m.insert_n(value, n)       -> Int      // zwiększa o n; n ≤ 0 jest operacją pustą
m.remove(&value)           -> Int      // zmniejsza o 1; nasyca się przy 0
m.remove_n(&value, n)      -> Int      // zmniejsza o n; nasyca się
m.remove_all(&value)       -> Int      // usuwa całkowicie; zwraca usuniętą krotność
m.clear()
m.retain(|v, count| pred(v, count))    // utrzymuje spójność `cardinality`
```

Zawodne odpowiedniki (`try_insert`, `try_insert_n`, `try_reserve`)
zwracają `Result<_, AllocError>` zamiast panikować podczas wzrostu.

### Operacje algebraiczne {#algebraic-operations}

Standardowa algebra wielozbiorów (Knuth TAOCP §4.6.3) nad (ℕ, +, max, min):

| Operacja | Semantyka dla pojedynczego elementu | Notacja |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (suma rozłączna wielozbiorów) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` stosują definicje wielozbiorowe
(odpowiednio krotność każdego elementu ≤, ≥, brak wspólnego nośnika).

### Iteracja {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — unikalne + krotność
m.distinct_iter()              // Iterator<&T>                  — tylko unikalne
m.to_list()       -> List<T>   // rozwija według krotności (liczba wpisów = cardinality)
m.to_count_list() -> List<(T, Int)>   // (element, krotność) bez rozwijania
```

Oba kursory użyczają przechowywanych kluczy. Tworzenie kolejnego
wielozbioru posiadanego na własność metodami algebraicznymi lub
rozwijanie jego zawartości za pomocą `to_list` albo `to_count_list`
wymaga `T: Clone`.

Jeśli predykat `retain` rzuci wyjątek, już odrzucone wpisy pozostają
usunięte. Wielozbiór zachowuje poprawną łączną krotność ocalałych kluczy.

Na systemie macOS dodanie trzech wystąpień klucza afinicznego obecnego już
dwukrotnie może zwrócić błędną krotność w natywnym pliku wykonywalnym.
Interpreter zwraca pięć.

### Statystyki {#statistics}

```verum
m.mode() -> Maybe<&T>          // element o największej krotności (remisy rozstrzygane dowolnie)
```

### Kiedy wybrać Multiset zamiast Set {#when-to-choose-multiset-vs-set}

* **Set** — wyłącznie tożsamość / przynależność; „czy x jest obecne?”.
* **Multiset** — zliczanie częstości; „ile razy wystąpiło x?”. Agregacje statystyczne, deduplikacja z licznikami, semantyka worków MVCC, struktury symplicjalno-wielozbiorowe, wielozbiory podholonów fraktalnych.

### Implementacje protokołów {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // każdy element o tej samej krotności
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

Równość wielozbiorów jest strukturalna — ten sam nośnik, ta sama
krotność każdego elementu. Dwa wielozbiory o tych samych elementach, lecz
różnej kolejności wstawiania, porównują się jako równe.

---

## `Deque<T>` — kolejka dwukierunkowa {#deque-double-ended-queue}

Bufor cykliczny. Wstawianie i zdejmowanie O(1) na obu końcach.

| Konstruktor | Zachowanie |
|---|---|
| `Deque.new()` | Tworzy pustą kolejkę dwukierunkową. |
| `Deque.with_capacity(cap)` | Wstępnie alokuje miejsce na co najmniej `cap` elementów (panikuje w razie błędu alokacji). |
| `Deque.try_with_capacity(cap)` | Zawodna alokacja wstępna zwracająca `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Przenosi elementy z posiadanej na własność `List<T>` (`From<List<T>>`). |
| `Deque.from_list(&list)` | Klonuje elementy z pożyczonej `List<T>` (`T: Clone`). |
| `Deque.from_iter(iter)` | Buduje kolejkę dwukierunkową przez konsumpcję dowolnego `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Wygodny helper (reeksportowany w `core.collections`) klonujący z wycinka (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = przód
q[i]                      // panikuje dla OOB
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` implementuje `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` oraz `Length`.

Używaj jako FIFO (`push_back` + `pop_front`) albo LIFO (`push_back` + `pop_back`).

Usunięcie elementu z przodu `Deque<&Int>` zwraca przechowywaną
referencję. Taka referencja może przeżyć kolejkę, gdy jej obiekt docelowy
również ją przeżywa. Zwrócenie referencji do lokalnej liczby całkowitej,
która trafiła do kolejki, jest odrzucane.

`Deque.from_iter(cursor)` konsumuje kursor i dopisuje każdy element w
kolejności zwracanej przez `next()`. Kolejka może zachować referencje,
które kursor utrzymywał do zewnętrznych wartości. Referencja do
konsumowanego kursora przeżyłaby swoją pamięć i zostaje odrzucona.

`q.split_off(at)` przenosi sufiks do nowej kolejki w jego pierwotnej
kolejności. Pierwsze `at` elementów pozostaje w `q`. Podział obsługuje
elementy afiniczne i panikuje, jeśli `at` jest ujemne lub przekracza `q.len()`.

`q.truncate(n)` zwalnia nadmiarowe elementy z końca i zachowuje
zaalokowaną pojemność. Ujemna długość opróżnia kolejkę.

`q.resize(n, &value)` wywołuje `value.clone()` raz dla każdego dodanego
elementu. Zmniejszanie zwalnia elementy z końca. `q.intersperse(&separator)`
klonuje elementy do nowej kolejki i wstawia jeden klon separatora między
każdą parę. Klon może zachowywać referencję do swojego źródła, więc
pożyczony wzorzec musi przeżyć każdą taką referencję w wyniku.

`q.fold(seed, step)` odwiedza elementy od przodu do tyłu. Każde
wywołanie `step` przyjmuje poprzedni akumulator przez wartość i pożycza
bieżący element. Pusta kolejka zwraca `seed`. Referencje niesione przez
`seed`, pożyczone z elementu lub przechwycone przez wywołanie zwrotne
zachowują swoje oryginalne czasy życia.

`q.is_sorted()` porównuje sąsiednie elementy w kolejności logicznej.
Funkcja porównująca przekazana do `is_sorted_by` i funkcja klucza
przekazana do `is_sorted_by_key` pożyczają oryginalne elementy. Operacje
te działają także z elementami afinicznymi.

`q.extract_if(predicate)` odwiedza każdy element od przodu do tyłu.
Przenosi pasujące elementy do listy, a pozostałe zatrzymuje w kolejce.
Oba zbiory zachowują swoją pierwotną kolejność. Jeśli predykat rzuci
wyjątek, każdy element pozostaje w swoim pierwotnym slocie.

`q.dedup()` zachowuje pierwszy element w każdej serii równych wartości i
zwraca liczbę usuniętych. `dedup_by` dostarcza test równości, a
`dedup_by_key` porównuje klucze ostatniego zachowanego elementu i
bieżącego elementu. Jeśli funkcja porównująca lub funkcja klucza rzuci
wyjątek, kolejka zachowuje wszystkie swoje pierwotne elementy w kolejności.

---

## `BinaryHeap<T>` / `MinHeap<T>` — kolejka priorytetowa {#binaryheap-minheap-priority-queue}

Kopiec maksimum: `BinaryHeap<T>`. Kopiec minimum: `MinHeap<T>`. `T: Ord`.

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
BinaryHeap.from_list(list)   // buduje kopiec w O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // nieuporządkowane opróżnianie; HeapDrain
h.drain_sorted()          // zwraca w porządku kopca; HeapDrainSorted
h.into_sorted_list() -> List<T>   // rosnąco; `to_list` zachowuje porządek kopca
h.iter()                  // nieuporządkowany
```

`push_pop(value)` zwraca wartość wejściową, gdy kopiec jest pusty lub
wartość wejściowa jest co najmniej tak wysoka w porządku jak bieżące
maksimum. W przeciwnym razie zwraca stare maksimum i zatrzymuje wartość
wejściową. `replace(value)` zawsze zatrzymuje wartość wejściową i zwraca
poprzednie maksimum jako `Maybe<T>`. Na niepustym kopcu `PeekMut.replace(value)`
konsumuje strażnika i zwraca stare maksimum bezpośrednio. Wszystkie trzy
operacje przekazują własność zwracanego elementu i akceptują wartości
afiniczne implementujące `Ord`.

`BinaryHeap.from_list(items)` konsumuje listę i buduje kopiec w jej
istniejącej alokacji w czasie liniowym. `into_sorted_list()` zwraca
elementy w kolejności rosnącej w tej samej alokacji. Operacje te oraz
`heap.extract_if(predicate)` przenoszą elementy, w tym wartości afiniczne.
Ekstrakcja przywraca porządek kopca dla zachowanych elementów. Jeśli
predykat panikuje, kopiec zachowuje wszystkie swoje elementy.

`BinaryHeap.from_iter(cursor)` zbiera elementy i buduje kopiec w czasie
liniowym. `extend` i `try_extend` wstawiają elementy do istniejącego
kopca. Równe elementy zachowują swoją krotność przy zdejmowaniu.

`heap.iter()` odwiedza elementy w porządku kopca. Pierwsze wywołanie
`next()` na niepustym kopcu maksimum zwraca referencję do jego
największego elementu. Referencja pożycza kopiec i może przeżyć lokalny
kursor, który ją wytworzył.

`heap.top_k(k)` klonuje największe elementy w kolejności malejącej.
`heap.bottom_k(k)` klonuje najmniejsze w kolejności rosnącej. Obie metody
zwracają pustą listę dla `k <= 0` i uwzględniają duplikaty.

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

### Kopiec minimum przez opakowanie {#min-heap-via-wrapping}

Aby uzyskać „minimum według własnego klucza”, opakuj wartości w `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Implementacje protokołów {#protocol-implementations-2}

| ograniczenia | protokół | typ | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | porównuje elementy w kolejności priorytetu |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | haszuje elementy w kolejności rosnącej |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Równość i haszowanie porządkują pozycje elementów i pozostawiają kopce
nienaruszone. Kopce o tych samych elementach i krotnościach porównują się
jako równe i dają ten sam skrót niezależnie od kolejności wstawiania.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — kolekcje uporządkowane {#btreemap-btreeset-ordered}

B-drzewo utrzymuje klucze w porządku zdefiniowanym przez `K: Ord`. Każdy
węzeł mieści do jedenastu kluczy. Gdy węzeł się zapełni, wstawienie dzieli
go i przenosi klucz środkowy wraz z jego wartością do rodzica.

Wstawianie i usuwanie przenoszą klucze i wartości. Klucz afiniczny wymaga
implementacji `Ord`, a wartość również może być afiniczna. Równy klucz
zastępuje przechowywaną wartość. `insert` zwraca poprzednią wartość w
`Maybe.Some` i zachowuje liczbę wpisów. Wstawienie nowego klucza zwraca
`Maybe.None`. `get(&key)` używa tego samego porządku i zwraca `Maybe.None`,
gdy klucz jest nieobecny.

`get_mut(&key)` zwraca mutowalną referencję do wartości dla istniejącego
klucza. Modyfikacja pożyczonej wartości aktualizuje wpis w miejscu.
`remove_entry(&key)` usuwa wpis, którego klucz jest równy argumentowi.
Zwrócona para zawiera przechowywany klucz i jego wartość. Obie operacje
zwracają `Maybe.None`, gdy klucz jest nieobecny. `pop_first()` usuwa
najmniejszy wpis, a `pop_last()` usuwa największy.

`iter_mut()` odwiedza wpisy w kolejności kluczy. Każda para pożycza
swój współdzielony klucz i mutowalną wartość z tego samego węzła drzewa.
Aktualizacja wartości jest widoczna w późniejszym wywołaniu `get`, również
wtedy, gdy klucz porządkuje tylko według jednego ze swoich pól.

`keys_list()` klonuje klucze, `values_list()` klonuje wartości, a
`to_entries()` klonuje oba pola każdej pary. Wszystkie trzy listy
zachowują kolejność kluczy. Klon może pożyczać pole przechowywanego wpisu.
Drzewo musi pozostać przy życiu podczas korzystania z tej referencji.

`filter` i `partition` wywołują predykat raz dla każdego wpisu w kolejności
kluczy. Filtrowanie klonuje tylko wpisy przechodzące predykat. `fold`
odwiedza wpisy w tej samej kolejności. Zmapowana wartość może pożyczać
pole oryginalnego wpisu. Utrzymuj drzewo przy życiu podczas korzystania z
tego pola.

`into_iter()` konsumuje drzewo i zwraca przechowywane wpisy w kolejności
kluczy. Mapa zwraca `(K, V)`, a zbiór zwraca `T`. Zwolnienie (drop)
iteratora zwalnia jego pozostałe wpisy. Przechowywana referencja pozostaje
używalna, dopóki jej obiekt docelowy żyje. Użyj `iter()`, aby pożyczyć
wpisy i zachować drzewo do późniejszych operacji.

`drain()` opróżnia mapę i zwraca przechowywane pary klucz-wartość w
kolejności kluczy. Mapa może przyjmować nowe wpisy, gdy iterator `drain`
jest nadal w użyciu. `into_keys()` i `into_values()` konsumują mapę i
zwracają przechowywane klucze lub wartości w tej samej kolejności.
`destination.append(&mut source)` przenosi wpisy do celu i opróżnia
źródło. Dla równych kluczy cel zachowuje swój przechowywany klucz i
przejmuje wartość ze źródła.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Tutaj `previous` ma wartość `Maybe.Some(34)`, `current` ma wartość
`Maybe.Some(73)`, a `prices.len()` wynosi `1`.

### Wspólne operacje (zarówno BTreeMap, jak i BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` wymaga `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` udostępnia również `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | posortowane rosnąco |
| `.keys() / .values() / .values_mut()` | tylko dla mapy |
| `.into_iter()` | konsumuje drzewo i zwraca posiadane na własność wpisy |
| `.drain()` | opróżnia wszystkie wpisy (`K: Clone, V: Clone` dla mapy; `T: Clone` dla zbioru) |
| `.retain(\|k, v\| pred) / \|v\| pred` | wymaga `Clone` dla zachowanych kluczy/wartości |
| `.clear()` |  |

### Operacje uporządkowane {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // najmniejszy
m.last_key_value()  -> Maybe<(&K, &V)>    // największy
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // iterator po zakresie (referencje współdzielone)
m.iter_mut()  m.values_mut()     // mutowalna iteracja obejmuje całą mapę
m.split_off(&key) -> BTreeMap<K,V>   // dzieli na dwie połowy (K: Clone, V: Clone)
```

### Entry API {#entry-api}

Taki sam kształt jak Entry API w `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), z ograniczeniami `where K: Clone, V: Clone` dla
metod mutujących `BTreeEntry`.

### Przykład — metryki okienkowe {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … wypełnienie …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Przewodnik wyboru {#choice-guide}

| Potrzeba | Użyj |
|---|---|
| wyszukiwanie po kluczu, dowolna kolejność | `Map<K,V>` (haszowana) |
| wyszukiwanie po kluczu **+** uporządkowana iteracja | `BTreeMap<K,V>` |
| przynależność do zbioru, dowolna kolejność | `Set<T>` |
| przynależność do zbioru **+** uporządkowana iteracja / zapytania o zakresy | `BTreeSet<T>` |
| kolejka FIFO/LIFO | `Deque<T>` |
| kolejka priorytetowa | `BinaryHeap<T>` (lub opakuj w `Reverse` dla kopca minimum) |
| „po prostu lista” | `List<T>` |

---

## Narzędzia dla wycinków (`slice.vr`) {#slice-utilities-slice-vr}

> **Status: partial**.
> `&[T]` jest typem na poziomie kodu źródłowego oznaczającym pożyczony
> widok ciągłego fragmentu wartości `T`, jednak w czasie wykonania VBC
> odbiorcy wycinków współdzielą rodzaj wykonawczy `List`, więc metody
> zadeklarowane w `implement<T> [T] { ... }`, które nie są obecne także
> w `List<T>`, są wywoływane przez `CallM` i mogą zakończyć się błędem
> `method 'List.<name>' not found`. Działająca część interfejsu — metody
> mające równoległą implementację w `List<T>` — jest objęta testami
> zgodności pod `--interp`:
>
> | Metoda | Zgodność |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | obsługiwane |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | obsługiwane |
> | `min`, `max`, `contains` | obsługiwane |
> | `iter()` → `SliceIter.next()` | obsługiwane |
>
> Metody wyłącznie dla wycinków — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` — pozostają ograniczone,
> ponieważ `&[T]` współdzieli rodzaj dyspozycji wykonawczej `List` w tych
> miejscach wywołań.

`&[T]` to współdzielony typ oznaczający „pożyczony widok ciągłego
fragmentu `T`”. Metoda `.iter()` oraz indeksowanie wszystkich kolekcji
zwracają wycinki tam, gdzie ma to sens.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // przesuwne, o rozmiarze n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iterator po podwycinkach
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // pomost unsafe (brak as_mut_ptr dla [T])
```

`List<T>.as_slice()` i `List<T>.as_mut_slice()` dają `&[T]` / `&mut [T]`
do współpracy z funkcjami przyjmującymi wycinki.

### Zamiana elementów między częściami podziału {#exchanging-elements-across-a-split}

Dla mutowalnego wycinka `split_at_mut(middle)` zwraca część przed
`middle` oraz część zaczynającą się w tym miejscu. Obie części pożyczają
od tego samego właściciela. Element z każdej części można przekazać do
`swap` w tym samym wywołaniu. Podział w punkcie zero pozostawia pierwszą
część pustą. Podział na długości pozostawia pustą drugą część.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Wycinek ma także metodę `swap(a, b)`. Oba indeksy są względne wobec tego
wycinka. Równe indeksy pozostawiają element na miejscu, a dowolny indeks
spoza wycinka wywołuje asercję granic.

### Wyszukiwanie i porządkowanie pożyczonych wycinków {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` przyjmuje pożyczone zapytanie oraz funkcję
wyodrębniającą uporządkowany klucz z każdego elementu. Wycinek musi być
już posortowany według tego klucza. Trafienie zwraca `Result.Ok(index)`
na jednym z pasujących elementów. Chybienie zwraca `Result.Err(index)`
na pozycji wstawienia, włączając oba końce.

`sort_by` i `sort_by_key` zachowują pierwotną kolejność równych elementów.
Porównują pożyczone elementy i przemieszczają je przez zamianę, więc
mogą w nich uczestniczyć elementy i klucze afiniczne. Ich pamięć
tymczasowa jest proporcjonalna do długości wycinka i przechowuje
całkowitoliczbowe pozycje.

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

`fill` pożycza swojego dawcę i klonuje go do każdego elementu. Liczba
całkowita, taka jak `fill(42)`, jest pożyczana automatycznie. `copy_from`
i `copy_from_slice` wymagają równych długości wycinków i elementów `Copy`.

`rows.as_slice().chunks(2)` pożycza z `rows`. Dla `[11, 13, 17]` kolejne
wywołania `next()` dają `[11, 13]`, następnie `[17]`, a potem `Maybe.None`.
Po uzyskaniu drugiej porcji nadal można odczytać pierwszą, dopóki `rows`
pozostaje przy życiu. Interpreter zwraca także pierwszą dokładną porcję
(`chunks_exact`), okno przesuwne (`windows`) lub fragment oddzielony
predykatem (`split`).
Na systemie macOS kompilacja natywna może również odrzucić cel metody
wycinka dla `binary_search_by_key` lub wywołanie komparatora w `sort_by`.


---

## Podsumowanie implementacji {#implementation-summary}

| Kolekcja | Domyślna implementacja | Uwagi |
|---|---|---|
| `List<T>` | rozszerzalny bufor ciągły, współczynnik = 2 | możliwość nadpisania przez `@repr(contiguous, growth = N)` |
| `Map<K,V>` | próbkowanie Robina Hooda w źródle; osobna pamięć interpretera | Zobacz [Wsparcie dla Map](#map-support); kod źródłowy i interpreter używają odrębnych reprezentacji wpisów. |
| `Set<T>` | `Map<T, ()>` Robina Hooda | cienkie opakowanie na `Map<T, ()>`; dziedziczy niezależne od kolejności `Eq` i `Hash` |
| `Multiset<T>` | `Map<T, Int>` Robina Hooda | buforowana suma `cardinality()` i liczba różnych elementów `distinct_len()` |
| `BTreeMap<K,V>` | B-drzewo o minimalnym stopniu 6 | do jedenastu kluczy na węzeł |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | uporządkowany według `T: Ord` |
| `BinaryHeap<T>` | kopiec binarny oparty na tablicy | układ binarny |
| `Deque<T>` | bufor cykliczny | rotacja polega wyłącznie na aktualizacji wskaźników |

## Porównanie złożoności {#complexity-comparison}

| Kolekcja | Wyszukiwanie / dostęp | Wstawianie | Usuwanie | Wstawianie / zdejmowanie na końcach | Uporządkowana iteracja |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` po indeksie; `O(n)` szukanie | `O(1)`* na końcu, `O(n)` w środku | `O(1)` na końcu / `swap_remove`, `O(n)` z zachowaniem kolejności | `O(1)`* na końcu, `O(n)` z przodu | Kolejność indeksów |
| `Deque<T>` | `O(1)` po indeksie | `O(1)`* przód/tył, `O(n)` w środku | `O(1)` przód/tył, `O(n)` w środku | `O(1)`* oba końce | Kolejność wstawiania / kolejki |
| `Map<K, V>` | `O(1)` śr. | `O(1)`* śr. | `O(1)` śr. | — | Nieokreślona |
| `Set<T>` | `O(1)` śr. | `O(1)`* śr. | `O(1)` śr. | — | Nieokreślona |
| `Multiset<T>` | `O(1)` śr. | `O(1)`* śr. | `O(1)` śr. | — | Nieokreślona |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` min/maks (`pop_first`/`pop_last`) | Rosnąca kolejność `Ord` |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` podgląd maks/min | `O(log n)` | `O(log n)` zdjęcie maks/min | `O(log n)` | Przez `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` śr. | `O(1)` śr. | `O(1)` śr. | `O(1)` usuwanie LRU | Kolejność aktualności użycia |
| `Trie<V>` | `O(\|key\|)` bajtów | `O(\|key\|)` bajtów | `O(\|key\|)` bajtów | — | Przechodzenie po prefiksach |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` na ważone losowanie | `O(n)` budowa (`from_weights`) | — | — | — |

*\* Złożoność zamortyzowana w trakcie zmian rozmiaru lub kroków kompresji ścieżek.*

---

## Pamięci podręczne {#caches}

### `LruCache<K, V>` {#lrucache}

Wstawienie równego klucza zastępuje jego wartość i zwraca poprzednią.
`get(&mut self, key: &K) -> Maybe<V>` przenosi pasujący wpis na pozycję
ostatnio używaną i zwraca kopię posiadaną na własność (wymaga `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` podobnie oznacza
obecny klucz jako ostatnio używany i aktualizuje `hits()` / `misses()`, lecz
pożycza przechowywaną wartość mutowalnie w miejscu bez wymagania `V: Clone` —
jest to odpowiednie do aktualizacji w miejscu lub dla wartości stanowych
nieimplementujących `Clone` (ograniczenie `@noescape` dla klucza utrzymuje
zwrócone `&mut V` powiązane wyłącznie z `&mut self`; zakończ pożyczenie przed
mutacją pamięci podręcznej przez `insert`, `remove` lub `clear`).
`peek` pozostawia pozycję wpisu bez zmian i zwraca kopię posiadaną na własność
(`V: Clone`). Klucze wymagają `Hash + Eq`. `remove` przekazuje przechowywaną
wartość wywołującemu, włącznie z wartościami afinicznymi.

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

`stats()` udostępnia liczniki tylko do odczytu: `size()`, `hits()`,
`misses()` oraz `evicted()`. Obie pamięci podręczne przycinają pojemności
mniejsze od jedynki do jedynki i zachowują swoje liczniki po wywołaniu
`clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` ustawia pojemność oraz
domyślny czas życia. `insert_with_ttl` ustawia czas życia pojedynczego
wpisu. `get` sprawdza monotoniczny termin wygaśnięcia i zwraca referencję
do przechowywanej wartości, dopóki wpis jest aktualny. Zwiąż zapytanie
przed zachowaniem jawnie otypowanego `Maybe<&V>` i zakończ używanie
referencji przed mutacją pamięci podręcznej.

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

`purge_expired()` zwraca liczbę usuniętych wpisów. Wyszukiwanie lub
czyszczenie usuwające wygasły wpis zwiększa `expired()`. Usunięcie z powodu
pojemności zwiększa `evicted()`. Pozostałe statystyki używają tych samych
akcesorów co `LruCache`.

W natywnych kompilacjach na macOS pierwsze `insert(5, 19)` kończy się
powodzeniem w obu pamięciach podręcznych, a LRU raportuje rozmiar jeden.
Kolejne `get(&5)` może zwrócić błędny wynik w dowolnej z tych pamięci
podręcznych. Interpreter odczytuje 19 z obu.

---

## Szkice probabilistyczne {#probabilistic-sketches}

Trio Bloom / HLL / Count-Min — odpowiedzi w ograniczonej pamięci na pytania
„czy X tam jest?”, „ile unikalnych?” oraz „jak często?”. Każdy szkic używa
haszowania z kluczem HMAC-SHA256 inicjowanego indywidualnymi kluczami
CSPRNG dla każdego filtra przez `core.random.secure.fill_secure`, dzięki
czemu złośliwe dane wejściowe nie mogą przekroczyć teoretycznego ograniczenia
błędu.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // oczekiwana liczba elementów
    1000,      // docelowy współczynnik FP × 1 000 000 (0,1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // atomowe sprawdzenie i ustawienie
bf.clear();                                 // generuje nowy klucz HMAC
```

Podwójne haszowanie Kirscha-Mitzenmachera: jedno wywołanie HMAC → dwie
64-bitowe połówki → k przesunięć próbkowania przez `h1 + i × h2 mod m`.
Typowa operacja: ~150 ns end-to-end.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, błąd 0,81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Szkice możliwe do scalania między procesami dzielą 32-bajtowy klucz.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet i in. 2007 z korekcją zliczania liniowego dla małych zakresów.
Precyzja `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) kontroluje pamięć
i dokładność; `DEFAULT_PRECISION` (`14`) odpowiada wartości domyślnej Redis
`PFCOUNT`.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// błąd ≤ 0,1% (ε) przy poziomie ufności 99,9% (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // może zawyżać, ale nigdy nie zaniża
```

Cormode i Muthukrishnan 2005. Szerokość w = ⌈e / ε⌉, głębokość d =
⌈ln(1/δ)⌉. Nasycające komórki `UInt32` — brak zawijania licznika nawet dla
gorących elementów powyżej 4 miliardów obserwacji.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` przycina pojemność do co najmniej jednego elementu.
`offer(item)` zatrzymuje pierwsze `capacity()` elementów. Po zapełnieniu
losuje nieobciążoną pozycję ze źródła losowości systemu operacyjnego.
Gdy pozycja jest mniejsza niż pojemność, nowy element zastępuje ten slot.
Wartość zwracana informuje, czy ta oferta zatrzymała element. Po
zaobserwowaniu `n` elementów każdy ma prawdopodobieństwo zatrzymania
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

`len()` zlicza zatrzymane próbki, a `seen()` zlicza zaakceptowane
wywołania `offer`, włączając wywołania, które odrzuciły swoje wejście.
Licznik obsługuje pełny zakres `UInt64`. Zaproponowanie kolejnego elementu
po `UInt64.MAX` obserwacjach wywołuje panikę przed zmianą próbki.

`reset()` zwalnia zatrzymane elementy, zachowuje pojemność i zeruje
licznik. `take()` konsumuje rezerwuar i przenosi jego próbki, w tym
rekordy afiniczne, do posiadanej na własność `List<T>`. Elementy próbki
nie muszą implementować `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // domyślnie 160 węzłów wirtualnych (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Wyznaczanie pozycji zgodne z Ketama — pozycje węzłów wirtualnych to
`sha256(node_name + "-" + decimal(vnode_idx))[..8]` jako `UInt64`
little-endian. Zgodne na poziomie formatu przesyłowego z memcached Ketama, Redis ring_hash
oraz balancerem obciążenia Envoy `ring_hash`.

Dodanie lub usunięcie jednego węzła przenosi tylko `key_count / node_count`
wpisów (własność spójnego haszowania). `nodes_for_key(key, N)` zwraca N
różnych węzłów w kolejności preferencji — najpierw główny, potem repliki.

---

## `AliasSampler` — ważone losowanie O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Metoda aliasowa Walkera (zbudowana za pomocą dwukolejkowego algorytmu Vose'a w czasie `O(n)`) losuje dyskretne indeksy z dowolnych skończonych, nieujemnych wag w czasie `O(1)` na jedno losowanie, używając entropii CSPRNG (`random_u64` z losowaniem odrzucającym w celu wyeliminowania obciążenia modulo). Montuj jawnie z `core.collections.alias_sampler` (brak reeksportu w `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* tablice prawdopodobieństw + aliasów */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // indeks w 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // klon wylosowanego elementu
    public fn len(&self) -> Int;
}
```

`AliasError` implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`. Wagi mogą być nieznormalizowane; waga zerowa nigdy nie jest losowana, natomiast pusty wycinek lub wektor samych zerowych wag zwraca `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Bieżący status zgodności"}
`core.collections.alias_sampler` ma status **partial** w inwentarzu zgodności: jego zestawy jednostkowe, własnościowe, integracyjne i regresyjne przechodzą w interpreterze (warianty `AliasError` oraz metadane samplera), natomiast szerszy parytet natywnego AOT pozostaje śledzony osobno.
:::

---

## `UnionFindInt` i `UnionFind<T>` — struktura zbiorów rozłącznych (DSU) {#unionfindint-and-unionfind-disjoint-set-union}

Użyj lasu zbiorów rozłącznych, aby śledzić składowe w miarę pojawiania się
krawędzi. Udane `union` łączy dwie składowe. Powtórzenie `union` zwraca
`false`. Zapytania mogą ustalać przynależność, rozmiar składowej lub
reprezentanta wspólnego dla każdego członka.

### Gęste klucze całkowitoliczbowe {#dense-integer-keys}

`UnionFindInt.new(n)` tworzy po jednej składowej dla każdej liczby całkowitej
z zakresu `0..n`. Współdzielone pożyczenie pozwala badać las metodą
`representative`. Przy wyłącznym pożyczeniu `find` wykonuje również
kompresję ścieżki, co przyspiesza kolejne zapytania.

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

### Klucze generyczne {#generic-keys}

`UnionFind<T>` przyjmuje klucze implementujące `Hash` i `Eq`. Przechowuje
każdy odrębny klucz raz i rozwiązuje kolizje skrótów za pomocą równości.
Składowe śledzi gęsty las całkowitoliczbowy. Tylko `find`, które zwraca
klucz posiadany na własność, wymaga `T: Clone`.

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

`make` rejestruje klucz, a `union` rejestruje oba końce. Zapytania
traktują niezarejestrowany klucz jako osobny zbiór jednoelementowy i
pozostawiają liczbę zarejestrowanych kluczy bez zmian. Reprezentant
może się zmienić po operacji `union`. Do sprawdzania przynależności użyj
`same_set`.

### Koszty operacji {#operation-costs}

| Operacja | Las gęsty |
| --- | --- |
| `representative` przez współdzielone pożyczenie | `O(log n)` w najgorszym przypadku dzięki łączeniu według rangi |
| `find`, `union`, `same_set`, `component_size` | Zamortyzowane `O(α(n))` z kompresją ścieżki |
| `len`, `component_count` | `O(1)` |
| `clear` w `UnionFindInt` | `O(n)` |

Operacje generyczne dodatkowo haszują każdy odpytywany klucz i porównują
klucze mające ten sam skrót. Gdy każdy klucz ma ten sam skrót,
wyszukiwanie może przejrzeć wszystkie zarejestrowane klucze.

---

## Otwarte defekty w kolekcjach {#open-defects-in-collections}

Zarejestrowane testy kontrolne dla wypełnionych map identyfikują trzy
rodziny błędów. Wyniki te dotyczą przetestowanej powierzchni interpretera;
nie stanowią dowodu kompletnego pokrycia natywnego.

| Defekt | Gdzie się objawia | Dowód |
|---|---|---|
| Dostęp do układu źródłowego może zawodzić: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | obejmuje wypełnione mapy; metoda i ścieżka mają znaczenie | błędy dostępu do pól; zobacz [Wsparcie dla Map](#map-support) |
| `clone` i `partition` mogą powodować pułapkę (trap) | kopiowanie i partycjonowanie mapy | dereferencja wskaźnika pustego w `Map.clone` i `Map.partition` |
| `extend` w ogóle nie znajduje `next` na swoim odbiorcy | łączenie jednej mapy z drugą | mapa trafia tam, gdzie oczekiwano iteratora |

`entry` ma również nieprzechodzący test kontrolny dla wypełnionej mapy.
Pusta mapa nie jest wystarczającym wyjaśnieniem tej awarii.

Podstawowe operacje wyszukiwania i aktualizacji mają pokrycie w
interpreterze. Nie dowodzi to poprawności każdej operacji Entry,
helpera iteratora, zmiany pojemności ani ścieżki wykonania natywnego;
zapoznaj się z sekcją [Wsparcie dla Map](#map-support).

Iteratory kluczy i wartości, w tym `keys_list()` oraz `values_list()`,
mają pokrycie wykonania w interpreterze. Kopiowanie map pozostaje osobnym
ograniczeniem: `Data.merge` w `core.base.data` wywołuje `Map.clone` i może
natrafić na jego błąd.

### Obejścia {#workarounds}

`to_entries()` odpowiada prawidłowo, więc wyszukiwanie zwracające pary
można zastąpić filtrowaniem po jego wyniku. Dla kodu w stylu `entry`
użyj `get`, a następnie `insert`, gdy osobne wyszukiwanie i aktualizacja
pasują do operacji.

### Działające testy kontrolne {#focused-working-controls}

Następujące zachowania mają indywidualne testy kontrolne wykonania:

* **`Map.get` przy chybieniu** zwraca `Maybe.None`.
* **`Map.get_mut`** zwraca `Maybe.None` przy chybieniu oraz mutowalną
  referencję przy trafieniu. Zastąpienie skalarów i mutacja zagnieżdżonych
  wariantów są widoczne przy kolejnym wyszukiwaniu w interpreterze.
* **`Map.contains_key`** odpowiada `true` dla obecnego klucza i `false`
  dla nieobecnego.
* **Równość `Text`** na identycznych bajtowo literałach daje `true`,
  a na różnych `false`.
* **`Text.from_utf8_unchecked`** buduje `Text`, którego `as_bytes().len()`
  zgadza się z `len()` — dwa bajty na wejściu, dwa bajty na wyjściu.
* **`Reservoir.offer`** używa entropii systemu operacyjnego dostarczanej
  przez `random_u64`.

Korzystaj z uruchamialnych testów kontrolnych oraz podlinkowanych audytów
poszczególnych modułów przy ocenie odpowiedniego API i backendu wykonania.

## Architektura kolekcji {#collection-architecture}

Pokrycie różni się między modułami kolekcji w interpreterze; tabela
podsumowuje obsługiwane powierzchnie i znane ograniczenia.

| Moduł | Stan | Znane ograniczenia |
|---|---|---|
| `lru` | stabilny | — |
| `deque` | stabilny | — |
| `reservoir` | używalny | [Reservoir](#reservoir) opisuje zastępowanie, przenoszenie i przepełnienie licznika. |
| `toposort` | częściowy | [Kolekcje grafowe](#graph-collections) opisuje kolejność i pokrycie natywne na macOS. |
| `heap` | używalny | `Heap.into_inner` nie wywołuje się poprawnie na odbiorcy generycznym |
| `set` | używalny | `into_list` i `extract_if` |
| `map` | częściowy | [Wsparcie dla Map](#map-support) opisuje ograniczenia wyszukiwania, mutacji, Entry i iteratorów. |
| `list` | używalny | `List.of`, `from_elem`, `fill` oraz helpery tasujące (`shuffle`) |
| `slice` | używalny | `position` kieruje wywołanie do niewłaściwej metody |
| `multiset` | ograniczony | `iter()` nie przechodzi przez dyspozycję opakowania |
| `trie` | częściowy | Interpreter obsługuje operacje dokładne i prefiksowe. Wykonanie natywne na macOS ma ograniczenia dla kluczy w tablicach o stałym rozmiarze oraz wyszukiwania najdłuższego prefiksu. [Drzewo trie na bajtach](#byte-trie) |
| `btree` | częściowy | Interpreter obsługuje wstawianie, mutowalne wyszukiwanie, usuwanie przechowywanych wpisów oraz zdejmowanie z obu końców poprzez podziały i scalania węzłów. Wykonanie natywne na macOS może spowodować błąd pamięci w programie powiększającym mapę przez wiele podziałów węzłów. |
| `bloom` / `hyperloglog` / `count_min` | ograniczony | współdzielony helper haszujący nie rozwiązuje się ponad granicami modułów |
| `alias_sampler` | ograniczony | tworzenie jest zablokowane przez ten sam błąd rozwiązywania wywołań |

Trzy struktury probabilistyczne oraz `alias_sampler` dzielą jedną przyczynę:
wywołanie przekraczające granicę modułu jest rozwiązywane według numerycznego
identyfikatora w obrębie modułu produkującego, więc ciało z biblioteki
standardowej osiągnięte przechodnio — takie, którego modułu macierzystego
program nigdy bezpośrednio nie zamontował (`mount`) — może trafić w
niepowiązaną funkcję. Wszystkie cztery dzielą to ograniczenie rozwiązywania
wywołań między modułami.

---

## Zobacz też {#see-also}

- **[base](/pl/docs/stdlib/base)** — protokół `Iterator` oraz adaptery.
- **[text](/pl/docs/stdlib/text)** — `Text` (semantyczna „kolekcja skalarów Unicode”).
- **[math](/pl/docs/stdlib/math)** — wektory bitowe o stałej szerokości (`core.math.bitvec.BitVec`) i kolekcje matematyczne.
- **[sync](/pl/docs/stdlib/sync)** — opakowania blokujące (`Mutex<List<T>>` itd.).
- **[Język → wzorce](/pl/docs/language/patterns)** — wzorce wycinków, rekordów i reszty (rest) dla tych typów.
