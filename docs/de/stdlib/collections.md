---
sidebar_position: 2
title: Sammlungen
description: List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — jede semantisch ehrliche Sammlung.
status: partial
status_detail: "Interpreter-Konformitätssuiten decken alle 21 Submodule von core.collections ab: LruCache (complete) sowie List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind und Graph (partial); native AOT-Parität wird separat verfolgt."
locale: "de"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/de/docs/stdlib/collections"
---

# `core.collections` — Listen, Maps, Sets, Deques {#core-collections-lists-maps-sets-deques}

Semantisch ehrliche Datenstrukturen über zwei Abhängigkeitsringe in `core/rings.toml`:
`collections.{list, map, set, slice}` liegen in **Ring 0 (`primitive`)** (wobei `List`, `Map` und `Set` automatisch über `core.prelude` re-exportiert werden), während das Dachmodul `core.collections` und alle übrigen Strukturen (Deques, Multimengen, Heaps, B-Bäume, Caches, probabilistische Skizzen, Tries, Graphen, Disjoint-Set-Wälder und gewichtetes Sampling) in **Ring 2 (`data`)** liegen.

### Auswahl eines Containers {#choosing-a-container}

| Container | Ordnung | Suche | Einfügen / Push | Am besten geeignet für |
|---|---|---|---|---|
| `List<T>` | Einfügereihenfolge / Index | `O(1)` per Index | `O(1)` amortisiertes Push | Standard-Sequenz mit dynamischer Größe (`core.prelude`) |
| `Deque<T>` | Einfügereihenfolge / Ring | `O(1)` per Index | `O(1)` an beiden Enden | FIFO-Warteschlangen, Sliding Windows, Worklists |
| `Map<K, V>` | Ungeordnet (Hash) | `O(1)` im Mittel | `O(1)` im Mittel | Schneller Schlüssel-Wert-Lookup (`core.prelude`) |
| `BTreeMap<K, V>` | Sortiert nach `K: Ord` | `O(log n)` | `O(log n)` | Bereichssuchen, deterministische sortierte Iteration |
| `Set<T>` | Ungeordnet (Hash) | `O(1)` im Mittel | `O(1)` im Mittel | Deduplizierung und Mitgliedschaftstests (`core.prelude`) |
| `BTreeSet<T>` | Sortiert nach `T: Ord` | `O(log n)` | `O(log n)` | Geordnete eindeutige Mengen und Min-/Max-Abfragen |
| `BinaryHeap<T>` | Max-Heap (`Reverse<T>` für Min) | `O(1)` Peek | `O(log n)` | Prioritätswarteschlangen, Scheduler, Dijkstra |
| `LruCache<K, V>` | Zugriffsreihenfolge | `O(1)` | `O(1)` mit Verdrängung | Begrenzte Caches mit fester Kapazität |

## Schnellstart {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map und Set sind über core.prelude verfügbar; weitere Strukturen explizit einbinden.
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

### Mount-Spickzettel — Re-Exporte an der Wurzel vs. Submodul-Mounts {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` re-exportiert die Kerncontainer und mehrere Skizzen direkt an der Wurzel von `core.collections`, während spezialisierte Strukturen aus ihrem jeweiligen Submodul eingebunden werden müssen:

| Import-Oberfläche | Verfügbare Elemente |
|---|---|
| `core.prelude` *(automatisch)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(Wurzel-Re-Exporte)* | `List` (+ Iteratoren, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, Iteratoren, `map`), `Set` (+ Iteratoren, `set`), `Multiset` (+ Iteratoren), `Deque` (+ Iteratoren, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ Entries, Iteratoren, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, Konstanten `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Submodul-Mount erforderlich** *(nicht an der Wurzel re-exportiert)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Modulstatus {#module-status}

Jedes `core.collections.*`-Modul trägt einen expliziten Konformitätsstatus,
sodass Sie wissen, was jedes Modul unter der Konformitätssuite abdeckt.
Der Status bildet die Wahrheitstabelle über die API-Oberfläche des Moduls ab, wie sie
durch `core-tests/collections/<module>/` sowohl unter `verum test --interp`
(Stufe-0-VBC-Interpreter) als auch unter `verum test --aot` (Stufe-1-LLVM-AOT) geprüft wird.

:::note{title="Backend-Abdeckung"}

Die Modulstatus erfassen die Konformitätsabdeckung, sind jedoch keine Garantie dafür,
dass alle Sammlungsoperationen zwischen Interpreter und nativer Ausführung
übereinstimmen. Modulbezogene Audits decken unterschiedliche Teilmengen ab; ziehen Sie
API-spezifische Backend-Einschränkungen bei der Wahl eines Ausführungsmodus heran.

**Bekannte Einschränkung:** Die native Allokation von `List<Byte>`
kann auf dem Pfad des Verkleinerns und erneuten Wachsens ein ungültiges Handle zurückgeben.
Verlassen Sie sich in der Produktion nicht auf natives Resizing von Byte-Listen, bis dieser
Pfad verifiziert ist. Prüfungen zum Verkleinern, Hinzufügen (`push`), Reservieren (`reserve`)
und zur Werterhaltung bei leeren und nicht-leeren `List<Byte>`- und `List<Int>`-Instanzen
bestehen unter dem Interpreter. Diese Ergebnisse decken diese Operationen ab, nicht jedoch
jede `List`-Methode oder eine andere Sammlung.

:::

| Status | Bedeutung |
|---|---|
| **complete** | Alles, was **stable** erfordert, plus die Abdeckungsschwelle, die das Konformitätsinventar für seine Höchstnote festlegt: durch Property-Tests abgesicherte algebraische Gesetze, verifizierte modulübergreifende Stdlib-Integration sowie umgesetzte oder eingeordnete Audit-Befunde des Moduls. Die Vollständigkeit erfordert außerdem End-to-End-Prüfungen sowohl im Interpreter als auch im nativen AOT-Backend; **stable** allein impliziert dies nicht. |
| **stable** | Die abgedeckte Suite besteht unter dem Interpreter. Die native Abdeckung muss gesondert angegeben werden; dieser Status begründet keine Backend-Parität. Siehe die [gemeinsame Statuskonvention](./status-convention.md#status-keywords). |
| **partial** | Nur eine Teilmenge der API verfügt über eine Konformitätsabdeckung. Prüfen Sie vor der Verwendung die backend-spezifischen Einschränkungen; ein bestandener oder nicht ignorierter Test allein ist keine Garantie für Produktionsreife. |
| **regression-only** | Das Modul wird durch vorgelagerte Defekte auf Stdlib- oder Sprachebene blockiert. Tests der öffentlichen API bleiben deaktiviert; lediglich mit `@ignore` markierte Regressionen halten die Fehlerformen fest. Nicht in der Produktion verwenden. |
| **undocumented** | Die Dokumentation in dieser Referenz ist maßgeblich, und das Modul ist nicht durch die `core-tests/`-Konformitätssuite geleitet. Die aktuelle Seite ist eine bestmögliche Momentaufnahme des Quellcodes; sie kann vom Laufzeitverhalten abweichen. |
| **unverified** | Die Konformitätssuite wurde für dieses Modul noch nicht ausgeführt, sodass kein Eintrag in seiner Zeile eine Messung darstellt. Unterschied zu **undocumented**: Das Modul IST in `core-tests/` eingebunden, aber seit der Liveness-Prüfung, die ein solches verlangt, wurde kein Ergebnis erfasst. |

| Modul | Status | Konformitätssuite |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — Prüfungen zu Verkleinern/Wachsen und `reserve` im Interpreter bewahren `Byte`- und `Int`-Werte. Die native Byte-Listen-Allokation bleibt auf diesem Pfad unsicher; siehe die Backend-Einschränkung oben. Die Abdeckung weiterer Methoden bleibt partiell. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — Die Interpreter-Abdeckung umfasst Lookup, Einfügen, Entfernen und Mutation über `get_mut`. Entry-Operationen, Iterator-Helfer und das Kopieren von Maps sind weiterhin unvollständig. Siehe [Map-Unterstützung](#map-support). Die native Abdeckung ist durch Interpreter-Ergebnisse nicht belegt. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — Unit-, Property-, Integrations- und festgehaltene Regressionsabdeckung. `Set.insert` gibt `Bool` zurück; `Set.union` und `Set.intersection` dereferenzieren CBGR-Referenz-Suchwerte automatisch. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — Konstruktoren, ausgeliehene Abfragen, Zählalgebra und unterbrochene Aufbewahrung (`retain`) bestehen im Interpreter. Das native Einfügen von Duplikaten mit einem affinen Schlüssel kann eine falsche Anzahl melden. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — Die Interpreter-Abdeckung umfasst `get`, `get_mut` über Wrap-around hinweg, `contains`, `clear` + Wiederbefüllen, `with_capacity`, Singleton-Randfälle, wiederholtes `push_front`, vollständiges Leeren mit Wiederbefüllen sowie abwechselndes `push`/`pop`. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — Konstruktion, `push_pop` und `replace` in jeder Variante, `try_push`, Singletons, Einfügen in beliebiger Reihenfolge, Duplikate, Listenkonvertierungen, `clear` und vollständiges Leeren (`drain`) sind über sichere indizierte Zugriffsfunktionen abgedeckt. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — der Interpreter testet Einfügen, veränderliches Nachschlagen, Entfernen, Wurzel-Splits, Merges und die Sortierung benutzerdefinierter Schlüssel über Unit-, Property-, Integrations- und Regressionssuiten hinweg. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — Ausgeliehener Zugriff, Suche nach Schlüssel, stabile Sortierung affiner Elemente, aufeinanderfolgende Chunks sowie das erste Ergebnis von Window- und Split-Iteratoren sind im Interpreter abgedeckt. [Slice-Hilfsfunktionen](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — Unit-, Property-, Integrations- und Regressionssuiten bestehen unter `--interp` und decken Kapazitätsbegrenzung, Aktualisierungen der Aktualitätsreihenfolge, Verdrängung, Kollisionen, Statistiken sowie eigene Ersatzwerte ab. [Caches](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — Ausleihe gültiger Werte, Ablauf von Fristen, Bereinigung und kapazitätsbedingte Verdrängung bestehen im Interpreter über Unit-, Property-, Integrations- und Regressionssuiten hinweg. [Caches](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — Konstruktoren, Mitgliedschaft, Zähler, Zurücksetzen, `BloomFilter.try_new` und die Fehlervarianten sind abgedeckt. |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — Die Konstruktoren, die Präzisionskonstanten, die Fehlervariante und der Fall abweichender Präzision bei `merge` sind abgedeckt. |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — Konstruktion und die Fehleralgebra sind abgedeckt. |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) deckt Füllen, gleichverteilte Ersetzung, Eigentümerschaft, Zurücksetzen und das Stream-Zähllimit im Interpreter ab. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — Die Oberfläche des leeren Rings (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) ist abgedeckt; die `add_node`-Integration ist in der Konformitätssuite nicht abgedeckt. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — Isolierte Knoten, parallele Kanten, Selbstschleifen und ausgeliehene Kantenlisten sind im Interpreter abgedeckt. [Graph-Sammlungen](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — die Konstruktion gerichteter Kanten `Edge<V, L>`, Feldzugriff, `Clone` und der unbeschriftete Alias `UEdge<V>` sind im Interpreter abgedeckt. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — Unit-, Property-, Integrations- und Regressionssuiten bestehen im Interpreter und decken die `AliasError`-Varianten sowie Sampler-Metadaten ab. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Graph-Sammlungen](#graph-collections) beschreibt Abhängigkeitsreihenfolge, Kollisionen, doppelte Kanten, Zyklen und verbrauchende Traversierung, die im Interpreter abgedeckt sind. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — Exaktes Nachschlagen, Präfixaufzählung, leere Schlüssel und affine Werteigentümerschaft sind im Interpreter abgedeckt. [Byte-Trie](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — dichte (`UnionFindInt`) und generische (`UnionFind<T>`) Disjoint-Set-Wälder mit Pfadkompression und Kollisionsbehandlung sind im Interpreter abgedeckt. [Disjoint-Set Union](#unionfindint-and-unionfind-disjoint-set-union) |

### Byte-Trie {#byte-trie}

`Trie<V>` akzeptiert beliebige Byte-Slices, einschließlich des leeren Schlüssels. `insert`
gibt bei einem exakten Treffer den vorherigen Wert zurück. `remove` überträgt diesen Wert
an den Aufrufer und hält längere Schlüssel erreichbar. Beide Operationen akzeptieren
Werte ohne `Clone`. `contains` prüft nur auf einen exakten Schlüssel.

`get`, `longest_prefix` und `entries_with_prefix` geben eigene Kopien zurück und
erfordern `V: Clone`. Die Suche nach dem längsten Präfix kann als Fallback den leeren
Schlüssel zurückgeben. Die Präfixaufzählung liefert vollständige Schlüssel in nicht
spezifizierter Reihenfolge und durchläuft tiefe Zweige iterativ.

Unter macOS arm64 funktioniert das Einfügen, Aufzählen und Entfernen eines 2048 Byte großen
listenbasierten Schlüssels im nativen Code. Eine Suche nach dem längsten Präfix nach dem
Einfügen mehrerer verwandter Schlüssel kann zu einem Speicherfehler führen. Der native Compiler
kann außerdem Schlüssel aus Arrays fester Länge bei der Konvertierung in Byte-Slices abweisen.

### Graph-Sammlungen {#graph-collections}

#### Kantenvokabular (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` definiert die gemeinsamen Typen für gerichtete Kanten, die sowohl von `core.collections.adjacency_list` als auch von `core.math.graph` verwendet werden. Binden Sie diese direkt über `mount core.collections.graph.{Edge, UEdge};` ein (nicht an `core.collections` re-exportiert).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // unmarkierte gerichtete Kante
```

`Edge<V, L>` implementiert `Clone`, wenn `V: Clone` und `L: Clone` gelten.

#### `AdjacencyList<V, L>` und `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` bewahrt die Einfügereihenfolge der Knoten. `add_edge` registriert
beide Endpunkte, bewahrt parallele Kanten in ihrer Einfügereihenfolge und verschiebt das
Label in die Kante. Für einen isolierten Knoten gibt `out_edges_ref(&v)` `Some` mit einer
leeren Liste zurück. Ein unbekannter Knoten liefert `None`. Kantenlisten bleiben vom
Graphen ausgeliehen.

`TopoGraph<N>` speichert jeden unterschiedlichen Knoten einmal. Knoten implementieren `Hash + Eq`.
Bei übereinstimmenden Hashes vergleicht der Graph die Schlüssel auf Gleichheit. Wiederholte Kanten
zählen als eine einzige Voraussetzung. Jede Welle bereiter Knoten folgt der Einfügereihenfolge
der Knoten. Ein Zyklus gibt `TopoError.Cycle` mit Bezeichnern wie `"node 0"` für die
nullbasierten Einfügepositionen ungelöster Knoten zurück, einschließlich Knoten, deren
Voraussetzungen von einem Zyklus abhängen.

`toposort()` gibt eigene Kopien zurück und erfordert `N: Clone`.
`append_sorted(&mut output)` verbraucht den Graphen und verschiebt die ursprünglichen Werte
hinter das bestehende Präfix von `output`. Ein Zyklus lässt die gesamte Ausgabe unverändert.

Unter macOS können ein nativer Client, der parallele Kantenlabels prüft, und ein weiterer,
der Record-Schlüssel mit gleichen Hashes sortiert, andere Ergebnisse liefern als der
Interpreter.

### Kerndatenstrukturen {#core-data-structures}

| Datei | Inhalt |
|---|---|
| `list.vr` | `List<T>` + Adapter (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (Hash-Multimenge mit strikt positiven Vielfachheiten) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, Bereichsiteratoren |
| `slice.vr` | Slice-Hilfsfunktionen — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | Graph-Kantenvokabular — `Edge<V, L>`, `UEdge<V>` |

### Caches + probabilistische Skizzen {#caches-probabilistic-sketches}

| Datei | Inhalt |
|---|---|
| `lru.vr` | `LruCache<K,V>` — rein kapazitätsbegrenzter LRU-Cache |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL pro Eintrag |
| `bloom.vr` | `BloomFilter` — probabilistische Menge für „Ist X vorhanden?“ |
| `hyperloglog.vr` | `HyperLogLog` — Kardinalität für „Wie viele verschiedene?“ |
| `count_min.vr` | `CountMinSketch` — Häufigkeit für „Wie oft wurde X gesehen?“ |
| `reservoir.vr` | `Reservoir<T>` — Algorithmus-R-gleichverteilte Streaming-Stichprobe |
| `consistent_hash.vr` | `ConsistentHashRing` — Ketama-kompatible Verteilung |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — Walkers Alias-Methode für gewichtetes Sampling in O(1) |

Jede Sammlung deklariert die für ihre Elementtypen verfügbaren Protokolle.
Beispielsweise implementiert `List<T>` `IntoIterator`, und `list.iter()` gibt einen
`ListIter<T>` zurück, der sowohl `Iterator` als auch `IntoIterator` implementiert.
Jeder Sammlungs-Iterator in `core.collections` — einschließlich `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>` und `MultisetDistinctIter<T>` — implementiert `IntoIterator`,
sodass jeder von `.iter()`, `.into_iter()` oder `.values_mut()` zurückgegebene
Iterator direkt in `for`-Schleifen funktioniert. Ein `Set<T>` erfordert
`T: Hash + Eq` für die Iteration. Die Abschnitte zu den jeweiligen Sammlungen nennen die
Schranken für Klonen, Vergleichen und Hashing. Gleiche Sammlungen müssen denselben Hash
erzeugen, selbst wenn sich ihre Einfügereihenfolgen unterscheiden, sofern ihre Gleichheit die
Einfügereihenfolge ignoriert.

---

## `List<T>` — Dynamisches Array {#list-dynamic-array}

### Eigener Speicher und ausgeliehene Elemente {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` und `Deque<T>` besitzen ihren zugrunde liegenden Speicher.
Ihre Allokationszeiger machen ein eigenes Ergebnis für sich genommen noch nicht zu einer
Ausleihe der lokalen Variablen des Aufrufers. Der Compiler unterscheidet diesen Speicher
von Referenzen, die durch die tatsächlichen Element-, Schlüssel- oder Werttypen getragen
werden: Die Rückgabe von `List<Int>` unterscheidet sich von der Rückgabe von `List<&Int>`,
deren Elemente weiterhin andere Werte ausleihen. Verschachtelte Records und Typaliase
bewahren diese Unterscheidung.

Das Eigentum an der Allokation verlängert nicht die Lebensdauer einer Sicht darauf.
Ein Callback, der eine Referenz in eine Sammlung zurückgibt, muss die Lebensdauer der
Sammlung beibehalten, und eine Sammlung von Referenzen kann ihre Referenten nicht überleben.
Dieselben Regeln gelten, wenn Deklarationen aus einem kompilierten Cog stammen. Ein
Benutzertyp mit demselben Kurznamen erbt nicht den Speichervertrag einer Standardsammlung.

### Operationen {#operations}

Das Anfügen oder Entfernen am Ende benötigt amortisiert O(1) Zeit. Indizierung benötigt
O(1). Das Einfügen in der Mitte benötigt O(n), da nachfolgende Elemente verschoben werden.

| Operation | Elementanforderungen | Ergebnis |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formatiert jedes Element und fügt das Trennzeichen zwischen benachbarten Elementen ein. Eine leere Liste ergibt einen leeren Text. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Addiert geklonte Elemente von links nach rechts, beginnend mit `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Multipliziert geklonte Elemente von links nach rechts, beginnend mit `T.one()`. |
| `rows.flatten()` | `List<List<T>>` mit `T: Clone` | Gibt eine neue `List<T>` mit den geklonten Elementen jeder Zeile in Reihenfolge zurück. Leere Zeilen tragen keine Elemente bei. |

### Konstruktion {#construction}

| Operation | Ergebnis |
| --- | --- |
| `List.new()` | Eine leere Liste. Eine umgebende `List<T>`-Annotation kann den Elementtyp liefern. |
| `List.with_capacity(n)` | Eine leere Liste mit Platz für die angeforderte Anzahl Elemente. Ein Allokationsfehler löst eine Panic aus. |
| `List<T>.try_with_capacity(n)` | Ein `Result<List<T>, AllocError>`. Eine negative Kapazität liefert `AllocError.CapacityOverflow`. |
| `List.from(array)` | Überträgt die Elemente eines eigenen Arrays in Quellreihenfolge in eine Liste. |
| `List.from_slice(slice)` | Klont die Elemente eines ausgeliehenen Slices in eine Liste. |

Ein Array mit affinen Werten wird durch `List.from` verbraucht. Verwenden Sie
`List.from_slice(&values[..])`, um Elemente zu klonen und das ursprüngliche Array zu behalten.
Eine Liste kann auch unabhängige exklusive Referenzen auf deren ursprüngliche Werte tragen.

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

Eine erfolgreiche Reservierung lässt die Länge unverändert. Speichert eine Liste
Referenzen, bewahrt das Vergrößern ihres Puffers deren Referenten. Eine Ausleihe eines
Element-Slots muss vor einer Operation enden, die den Puffer verschieben kann.
Der spezialisierte Konstruktor kann direkt in einem `match`-Ausdruck erscheinen,
auch wenn der Elementtyp eine Referenz ist.

`[1, 2, 3]` konstruiert ein Array-Literal. `[0; 10]` wiederholt sein Element zehnmal.
Die Konstruktion per Array-Literal verwendet die kanonische Sammlungsdeklaration und
ihre unterstützte Konstruktionsoperation. Ein Benutzertyp namens `List`, generische
Typargumente oder ein `ArrayCoercible`-Marker allein gewähren diese Operation nicht.

Eine Funktion oder Closure, die `List<T>` zurückgibt, kann ein direkt erzeugtes
gepacktes numerisches Array in eine neue Liste kopieren, die Wachstum unterstützt. Diese
Konvertierung unterliegt [spezifischen Rückgabegrenzen](../language/types.md#returning-an-array-as-a-list);
sie gilt nicht für jeden arraywertigen Ausdruck oder jedes Funktionsargument.

### Kapazität & Größe {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` und `Deque.len()` können aus einer `pure fn` heraus aufgerufen werden, auch wenn der Container affine Elemente enthält. Beide leihen den Container aus und lassen seine Elemente am Leben.

### Zugriff {#access}

| Operation | Ergebnis | Außerhalb der Grenzen oder leer |
|---|---|---|
| `xs[i]` | Element am Index `i` | Panic |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Verwenden Sie eine veränderliche Zugriffsfunktion, um ein Element direkt an Ort und Stelle zu
bearbeiten. Ein erfolgreiches Nachschlagen gewährt dem Aufrufer exklusiven Zugriff auf diesen
Slot. Nach der letzten Verwendung der Ausleihe kann die Liste wieder wachsen oder verschoben
werden. Negative Indizes geben ebenfalls `None` zurück.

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

### Rohe Zeiger {#raw-pointers}

`xs.as_ptr()` gibt `*const T` zurück. Bei exklusivem Zugriff gibt `xs.as_mut_ptr()` `*mut T` zurück. Halten Sie den Eigentümer am Leben und die Allokation stabil, solange Sie einen Zeiger verwenden. Der initialisierte Bereich enthält `xs.len()` Elemente. Eine Liste mit Kapazität null kann einen Nullzeiger zurückgeben.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` und Literale mit einem deklarierten Zieltyp `List<Byte>` speichern aufeinanderfolgende Bytes. Generischer Code erhält dasselbe Layout, wenn sein Elementtyp zu `Byte` aufgelöst wird. Diese Listen können einer fremden Funktion einen rohen Byte-Bereich liefern.

Eine von einem Host gelieferte oder aus Bytecode geladene Liste kann jedes Byte in einem breiteren Wert-Slot halten. Beide Zeigermethoden prüfen den Stride, bevor sie einen Mehrelement-Bereich ausgeben. Indizierung, Iteration und ausgeliehene Slices funktionieren auch mit diesen breiteren Slots. Um aufeinanderfolgende Bytes aus einer solchen Liste zu erhalten, erstellen Sie einen gepackten Eigentümer und kopieren die Elemente.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Bei Value-Slot-basierten `List<Int>`- und `Deque<Int>`-Allokationen verfolgen 8-Byte-Rohlese- und -schreibzugriffe (`ptr_read`, `ptr_write`) über `as_ptr()` und `as_mut_ptr()` den exportierten Heap-Speicher über Tier 0 und Tier 1 hinweg, sodass die Value-Slot-Repräsentation von Verum konsistent dekodiert und kodiert sowie vor der Freigabe widerrufen wird. Rohallokationen, gepackte `List<Byte>`-Instanzen und fremde Puffer behalten die gewöhnliche Maschinenwort-Semantik; fremde APIs erfordern weiterhin ihr eigenes explizites Skalar- oder Record-Layout.

### Mutation {#mutation}

| | |
|---|---|
| `xs.push(value)` | Hängt ein Element an. |
| `xs.try_push(value) -> Result<(), AllocError>` | Bei einem Wachstumsfehler wird der Allokatorfehler zurückgegeben; bestehende Elemente und Kapazität bleiben erhalten. Der abgewiesene Wert wird verworfen. |
| `xs.pop() -> Maybe<T>` | Verschiebt das letzte Element heraus. |
| `xs.pop_front() -> Maybe<T>` | Verschiebt das erste Element heraus. Eine leere Liste gibt `None` zurück. |
| `xs.append(&mut other)` | Verschiebt alle Elemente in Reihenfolge ans Ende. Die geleerte Liste behält ihre Kapazität. |
| `xs.split_off(at) -> List<T>` | Verschiebt das Suffix ab `at` in eine neue Liste. |
| `xs.extract_if(predicate) -> List<T>` | Verschiebt passende Elemente in eine neue Liste. Beide Listen bewahren ihre ursprüngliche Reihenfolge. Wenn das Prädikat eine Panic auslöst, behält die Quellliste alle ihre Elemente. |
| `xs.insert(index, value)` | Verschiebt den Wert in die Liste und rückt die nachfolgenden Elemente um eine Position nach rechts. |
| `xs.remove(index) -> T` | Verschiebt das gespeicherte Element heraus und rückt die nachfolgenden Elemente nach links. Vom zurückgegebenen Wert getragene Referenzen leihen weiterhin ihre ursprünglichen Referenten aus. |
| `xs.swap_remove(index) -> T` | Verschiebt das Element an `index` heraus und füllt die Lücke in O(1) Zeit mit dem letzten Element. |
| `xs.swap(i, j)` | Tauscht zwei Elemente an Ort und Stelle. Gleiche Indizes lassen die Liste unverändert. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | aus einem Iterator erweitern |
| `xs.retain(\|x\| pred(x))` | nur passende Elemente behalten |
| `xs.dedup()` | aufeinanderfolgende Duplikate entfernen (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`, schneller, nicht stabil |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Leiht den Wert (`&T`) aus und klont ihn einmal pro Element. Erfordert `T: Clone`. |
| `xs.fill_with(\|\| make())` | Ruft den Generator einmal pro Element auf. Eine leere Liste führt null Aufrufe aus. |
| `xs.resize(new_len, value)` | `T: Clone` |

Sowohl `swap` als auch `swap_remove` lösen bei einem Index außerhalb der Grenzen eine Panic aus. Ihr
`@noescape &mut self`-Empfänger beschränkt die exklusive Ausleihe der Liste auf den
Aufruf. Wenn Sie ein Element aus einer `List<&Int>` entfernen, leiht die zurückgegebene
Referenz weiterhin die ursprüngliche Ganzzahl aus.

### Slicing {#slicing}

```verum
xs[a..b]              // Panic bei Bereich außerhalb der Grenzen
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Für `T: Clone` geben `xs.take(n)`, `xs.skip(n)` und `xs.slice(start, end)` jeweils eine
unabhängige eigene `List<T>` zurück. Sie rufen das `clone()` des Elements einmal pro
ausgewählter Position in Quellreihenfolge auf. Ein leeres Ergebnis ruft keine Elementmethode
auf. Die beiden Grenzen von `slice` werden auf die Liste geklammert und das Ende ist exklusiv.

### Iteration {#iteration}

```verum
xs.iter()                 // ListIter<T>      träge, Item = &T
xs.iter_mut()             // ListIterMut<T>   träge, Item = &mut T
xs.into_iter()            // IntoList<T>      träge, Item = T; verbraucht xs
xs.drain(start, end)      // Drain<T> besitzt den entfernten Bereich, Item = T

xs.chunks(n)              // List<List<T>>    MATERIALISIERT
xs.chunks_exact(n)        // List<List<T>>    MATERIALISIERT, Rest VERWORFEN
xs.chunks_exact_remainder(n)  // List<T>      der Teil, den chunks_exact verwirft
xs.windows(n)             // List<List<T>>    MATERIALISIERT
xs.enumerate()            // List<(Int, T)>   MATERIALISIERT
```

Ein besitzender Listeniterator verschiebt seine Elemente. Bei einer `List<(Int, &Int)>` behält jedes Paar seine Referenz auf die ursprüngliche Ganzzahl. Das Einsammeln dieser Paare bewahrt beide Referenzen in ihrer ursprünglichen Reihenfolge.

:::caution{title="Einige dieser Methoden geben Heap-Adressen statt Elementen zurück"}
Auf Stufe 0 an `[1, 2, 3, 4]` geprüft, und die Trennlinie verläuft nicht dort,
wo man sie vermuten würde:

| Antwortet korrekt | Antwortet mit Zeigern oder Schlimmerem |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` liest eine völlig unzusammenhängende Zeichenkette aus dem Heap. Die
Längen und Trennzeichen stimmen durchgehend, weshalb dies einen Smoke-Test überlebt:
Nur die ELEMENTE sind falsch.

**Warum die Trennlinie genau dort verläuft.** Obwohl `List<T>` `{ len: Int, cap: Int, ptr: *mut T }` deklariert, können Tier-0-VBC-Stdlib-Rümpfe, die direkt über das rohe Zeigerfeld indizieren, Elemente weiterhin falsch auflösen, während Methoden, die korrekt antworten, vom Interpreter nativ abgefangen werden, sodass ihre Rümpfe nie ausgeführt werden. Es gibt 41 solcher Intercepts gegenüber 96 Methoden, die auf den Zeiger zugreifen.

Bis dies behoben ist, bevorzugen Sie die oben genannten abgefangenen Aufrufweisen und
überprüfen Sie jede listenliefernde Methode, auf die Sie sich verlassen, einmal per Ausgabe.
:::

`xs.drain(start, end)` entfernt den halboffenen Bereich sofort. Die Liste kann weiterverwendet
werden, während ihre entfernten Elemente von beiden Enden aus konsumiert werden. Das Verwerfen
des Iterators gibt jedes verbleibende Element einmal frei. Beide Grenzen müssen
`0 <= start <= end <= xs.len()` erfüllen. Ein leerer Bereich lässt die Liste intakt.

**Die untere Gruppe allokiert.** `List` implementiert `Iterator` nicht —
`chunks`, `windows` und `enumerate` sind Methoden auf `List` selbst, und jede baut das
gesamte Ergebnis vor der Rückgabe auf; `xs.chunks(n)` auf einer Liste mit einer Million
Elementen allokiert daher Chunks im Umfang einer Million Elemente, unabhängig davon, ob Sie
alle konsumieren. Die trägen Formen existieren und werden über `iter()` erreicht, das
`Iterator` implementiert:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — träge
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — träge
xs.iter().enumerate()     // träge
```

### Suche {#searching}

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

### Konvertierung {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // in eine neue List klonen
```

### Beispiel {#example}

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

### Fallstrick — `swap_remove` zerstört die Reihenfolge {#pitfall-swapremove-destroys-order}

`swap_remove(i)` läuft in O(1), weil es mit dem letzten Element tauscht. Wenn die
Reihenfolge wichtig ist, verwenden Sie `remove(i)` (O(n)).

---

## `Map<K, V>` — Hash-Map {#map-hash-map}

Hash-Map mit `K: Hash + Eq`. Die
[Quellimplementierung](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
verwendet Robin-Hood-Probing; der Interpreter verwendet eine separate Laufzeitrepräsentation. Siehe
[Map-Unterstützung](#map-support) für die daraus resultierenden API-Einschränkungen.

Zwei Maps gelten als gleich, wenn sie dieselben Schlüssel enthalten und jeder zugehörige
Wert gleich ist, unabhängig von der Einfügereihenfolge. `V: PartialEq` unterstützt den
Vergleich. `V: Eq` verleiht der Map zusätzlich reflexive Gleichheit. Schlüssel und Werte
können teilnehmen, ohne `Debug` zu implementieren.

Die Signaturen und Aufrufformen in diesem Abschnitt sind Referenzauszüge,
keine eigenständigen Programme. Ein vollständiges Lookup-Beispiel finden Sie im
[Sammlungs-Kochbuch](/de/docs/cookbook/collections#map-values-and-mutable-access).

### Konstruktion {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Größe {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Zugriff {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // Panic bei fehlendem Schlüssel
```

`get` nimmt seinen Schlüssel per Wert entgegen und gibt `V` in `Maybe` zurück; es gibt
keine Referenz auf den Wert-Slot der Map zurück. Dies ist kein Versprechen einer tiefen
Kopie: Werte, die Referenzen enthalten, können weiterhin andere Objekte aliasieren.
`get_mut` leiht den Schlüssel aus und gibt, falls vorhanden, eine veränderliche Referenz
auf den gespeicherten Wert zurück. Das Ersetzen von `*value` über diese Referenz aktualisiert
die ursprüngliche Map.

Halten Sie die Map am Leben und beenden Sie die zurückgegebene Ausleihe, bevor Sie Einträge
einfügen, entfernen oder löschen, Kapazität reservieren, verkleinern oder die Tabelle
anderweitig neu aufbauen. Diese Operationen können Slots entfernen oder verschieben.
Das Ändern des gespeicherten Werts über `&mut V` erlaubt keine gleichzeitige Änderung der
Struktur der Map. Dies ist eine Gültigkeitsanforderung; es ist keine Behauptung, dass jede
Verwendung veralteter Referenzen erkannt wird.

### Mutation {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // gibt alten Wert zurück, falls vorhanden
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter liefert (K, V)
```

Bei `m.insert_if_absent(key, value)` gibt ein freier Schlüssel `Result.Ok` mit einer veränderlichen Referenz auf den neu gespeicherten Wert zurück. Ein doppelter Schlüssel bewahrt den gespeicherten Schlüssel und Wert. In diesem Fall gibt `Result.Err` den übergebenen Wert an den Aufrufer zurück. Beenden Sie die veränderliche Ausleihe, bevor Sie Einträge entfernen oder Kapazität reservieren.

### Map-Unterstützung {#map-support}

Fokussierte Interpreter-Prüfungen decken vorhandene und fehlende Schlüssel, skalare Ersetzung
über `get_mut` sowie Mutation innerhalb verschachtelter Variantenwerte ab. Ein nachfolgendes
`get` beobachtet den geänderten Eintrag. Dies begründet keine vollständige Map-Unterstützung.

Die Quellmethoden und die Laufzeitrepräsentation teilen sich kein gemeinsames
Eintragslayout: Der Quellcode verwendet Slots mit Schlüssel, Wert, Hash und Sondierungsdistanz,
während der Interpreter Schlüssel-Wert-Paare speichert.

Die Entry-API und weitere Methoden, die auf das Quelllayout zugreifen, darunter
`get_key_value` und `remove_entry`, bleiben unvollständig. Fehler sind nicht auf leere
Maps beschränkt. Ein erfolgreiches `get` belegt nicht, dass diese Methoden dieselbe Tabelle
korrekt lesen können. Iterator-Helfer und das Kopieren von Maps weisen ebenfalls eigene
Einschränkungen auf, die unter [Offene Defekte bei Sammlungen](#open-defects-in-collections) aufgeführt sind.

Verwenden Sie `get` oder `get_or` gefolgt von `insert` für Insert-or-Update-Code;
das [Kochbuch](../cookbook/collections.md#the-entry-api) zeigt dieses Muster.
Diese Interpreter-Ergebnisse belegen weder native AOT-Unterstützung noch allgemeine
Entry-API-Unterstützung noch die Durchsetzung jeder Ausleihe-Ungültigkeitsregel.

### Entry-API — Einfügen oder Aktualisieren ohne doppeltes Nachschlagen {#entry-api-insert-or-update-without-double-lookup}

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

// Nur auf Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // gibt alten Wert zurück
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Iteration {#iteration-1}

| Methode | Iterator | Element |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; verbraucht die Map |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; verbraucht Einträge |

Jeder Aufruf von `next()` auf einem Map-Drain verschiebt einen belegten Schlüssel samt Wert an den Aufrufer. Wird der Drain vorzeitig verworfen, werden die verbleibenden Einträge verworfen. Die leere Map behält ihre Kapazität für spätere Einfügungen.

`keys()` und `values()` geben Iteratoren zurück. Rufen Sie `next()` auf, um sie vorzurücken;
bei Erschöpfung wird `Maybe.None` zurückgegeben. `keys_list()` und `values_list()` sammeln
eigene Werte in Listen und erfordern `Clone` für den jeweiligen Elementtyp.
Bei einem Schlüssel- oder Wert-Iterator zählt `len()` die noch verfügbaren Einträge.
Ein erfolgreiches `next()` verringert diese Anzahl um eins. Ein Iterator über eine leere Map
hat die Länge null.
Diese Operationen verfügen über Interpreter-Abdeckung für gefüllte und leere Maps.

Der Interpreter liest beide Felder direkt vor Ort und berechnet in diesem Beispiel 76.
Unter macOS bricht das native Programm mit einem Speicherzugriffsfehler ab.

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

**Die Iterationsreihenfolge ist UNSPEZIFIZIERT.** `Map` ist offen adressiert mit
Tombstones, und `resize` verschiebt Einträge; daher ist die Reihenfolge eine Funktion der
Hashes und der Einfügehistorie — beispielsweise kann das Einfügen von
`zebra, apple, mango, kiwi` und anschließendes Iterieren über die Schlüssel
`mango kiwi apple zebra` liefern. Nichts in `core/collections/map.vr` verspricht etwas anderes,
und die untenstehende `Hash`-Implementierung ist aus demselben Grund bewusst
reihenfolgeunabhängig. Sortieren Sie die Schlüssel, wenn Sie eine Reihenfolge benötigen, und
vergleichen Sie in einem Test niemals die Iteration einer `Map` mit einem Literal.

Geteilte Iteration belässt die Eigentümerschaft in der Map. Affine Schlüssel und Werte können
über die zurückgegebenen Referenzen inspiziert werden, auch wenn mehrere Schlüssel denselben
Hash teilen. `into_iter()` überträgt die Eigentümerschaft jedes Schlüssels und Werts an den
Aufrufer.

`iter_mut()` leiht die Map exklusiv aus und liefert einen geteilten Schlüssel sowie einen
veränderlichen Wert. Ein Schreibvorgang über den zurückgegebenen Wert ändert den von `get()`
gesehenen Eintrag. `values_mut()` liefert allein den veränderlichen Wert. Halten Sie die
Map am Leben, bis ihr Iterator und ihre ausgeliehenen Einträge abgeschlossen sind. `drain()`
entfernt Einträge und liefert eigene Paare.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Skizzen zur Entry-API {#entry-api-sketches}

Diese Referenzskizzen beschreiben die deklarierte Entry-API und unterliegen weiterhin der
obigen [Interpreter-Einschränkung](#map-support).

```verum
// Wörter zählen
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// Nach Schlüssel gruppieren
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// Einfügen oder aktualisieren
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Fallstrick — Mutieren während der Iteration {#pitfall-mutating-while-iterating}

Fügen Sie keine Elemente in die Map ein, entfernen Sie keine, leeren Sie sie nicht und ändern
Sie ihre Größe nicht, während ihr Iterator verwendet wird. Sammeln Sie Änderungen und wenden
Sie diese nach der Iteration an, oder verwenden Sie `retain`.

---

## `Set<T>` — Hash-Set {#set-hash-set}

`T: Hash + Eq`.

### Konstruktion {#construction-2}

| Konstruktor | Ergebnis |
|---|---|
| `Set.new()` | Ein leeres Set |
| `Set.with_capacity(cap)` | Ein leeres Set mit Platz für mindestens `cap` Elemente |
| `Set.from(values)` | Ein Set, das die unterschiedlichen Werte aus dem Array enthält |

### Größe & Zugriff {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // gibt den gespeicherten Wert zurück
```

`s.iter()` leiht das Set aus und hat den Elementtyp `&T`. Sowohl `s.into_iter()`
als auch `s.drain()` liefern eigene Elemente. Das Einfügen eines Duplikats gibt `false`
zurück und bewahrt den gespeicherten Schlüssel. Das Klonen eines Sets, dessen Elemente
`Clone` implementieren, erzeugt ein unabhängiges Set. Unter macOS können native Programme,
die ein `Set<Text>` erstellen und kopieren oder Schlüssel mit einem benutzerdefinierten
Destruktor speichern, während der Ausführung abbrechen.

Ein Set-Drain überspringt entfernte Schlüssel. Nach Erschöpfung geben weitere Aufrufe von `next()` `Maybe.None` zurück.

`find(predicate)` gibt `Maybe.Some` mit dem ersten passenden Schlüssel in Traversierungsreihenfolge zurück, oder `Maybe.None`, wenn das Prädikat auf keinen Schlüssel zutrifft. Die zurückgegebene Referenz leiht den gespeicherten Schlüssel aus dem Set aus.

### Mutation {#mutation-2}

```verum
s.insert(value) -> Bool        // true, wenn er neu war
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // entfernen + gespeicherten Wert zurückgeben
s.replace(value) -> Maybe<T>   // ersetzen, falls vorhanden
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` fügt einen fehlenden Schlüssel ein und gibt `Maybe.None` zurück. Bei einem gleichen Schlüssel speichert das Set den eingehenden Schlüssel und gibt den vorherigen Schlüssel in `Maybe.Some` zurück.
`into_list()` verbraucht das Set und gibt seine Schlüssel in nicht spezifizierter Reihenfolge zurück. Die Liste behält die Eigentümerschaft jedes gespeicherten Schlüssels.
Beide Operationen akzeptieren affine Schlüssel, die `Hash` und `Eq` implementieren.

### Mengenalgebra {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — ein NEUES Set, kein Iterator
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Alle vier geben direkt ein `Set<T>` zurück**, das eager aufgebaut wird — `union` klont
`self` und fügt die Elemente der anderen Seite ein. Sie sind keine trägen Sichten,
es gibt nichts per `.collect()` einzusammeln, und `Set<T>` besitzt kein `.copied()`. Jede
dieser Operationen erfordert daher `T: Clone`.

`a.extend_from_set(&b)` fügt Schlüssel hinzu und bewahrt den Repräsentanten in `a`, wenn die Sets gleiche Schlüssel enthalten. `a.remove_from_set(&b)` entfernt ihre gemeinsamen Schlüssel. `a.symmetric_difference_update(&b)` entfernt gemeinsame Schlüssel und fügt Schlüssel hinzu, die nur in `b` vorkommen. Jede Aktualisierung leiht das Quell-Set für die Dauer des Aufrufs aus.

Der In-Place-Schnitt `a.retain_from_set(&b)` entfernt jeden Schlüssel aus `a`, der keinen gleichen Schlüssel in `b` hat. Jeder verbleibende Schlüssel behält seinen ursprünglichen Wert im empfangenden Set. Diese Operation akzeptiert ebenfalls affine Schlüssel.

### Beispiel {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Protokollimplementierungen {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // reihenfolgeunabhängig
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Plus Mengenoperatoren auf &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// sowie In-Place BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Die `Eq`- und `Hash`-Implementierungen sind reihenfolgeunabhängig — zwei Sets mit
denselben Elementen, aber unterschiedlicher Einfügereihenfolge gelten als gleich und erzeugen
denselben Hash. Die Implementierung delegiert an die zugrunde liegende `Map<T, ()>`,
sodass sich die Set-Semantik unmittelbar aus den reihenfolgeunabhängigen Invarianten der Map ergibt.

---

## `Multiset<T>` — Hash-Multimenge mit Vielfachheiten {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Verallgemeinerung von `Set<T>`: Jedes Element trägt eine
ganzzahlige **Vielfachheit** ≥ 1. Wird ein bereits vorhandener Wert eingefügt →
Vielfachheit wird erhöht; entfernen → verringert; das Erreichen von null entfernt
den Eintrag.

Hinterlegt durch `Map<T, Int>`, genau wie `Set<T>` durch `Map<T, ()>` hinterlegt ist —
dasselbe Robin-Hood-Hashing, dieselben amortisierten O(1)-Operationen pro Element.

### Zwei unterschiedliche Größen {#two-distinct-sizes}

Multimengen besitzen zwei natürliche „Größen“-Begriffe, die beide bereitgestellt werden:

| Methode | Rückgabe | Kosten |
|---|---|---|
| `distinct_len()` | Anzahl eindeutiger Elemente (= \|support\|) | O(1) |
| `cardinality()` | Summe der Vielfachheiten (Σ counts) | O(1) — zwischengespeichert |

Das veraltete `len()` wird **nicht** bereitgestellt, um die Entscheidung zu erzwingen —
`Set.len()` hat eine eindeutige Antwort, `Multiset.len()` hätte zwei; indem der
Aufrufer wählen muss, werden stille Fehler durch falsche Größenangaben verhindert.

### Konstruktion {#construction-3}

| Konstruktor | Verhalten |
|---|---|
| `Multiset.new()` | Erstellt eine leere Multimenge. |
| `Multiset.with_capacity(cap)` | Allokiert Buckets für eindeutige Schlüssel vorab. |
| `Multiset.try_with_capacity(cap)` | Gibt die Multimenge oder einen `AllocError` zurück. Ein Kapazitätsüberlauf behält die angeforderte Größe bei. |
| `Multiset.from(values)` | Nimmt ein Array von Schlüsseln entgegen und zählt jedes Vorkommen. |
| `Multiset.from_counts(pairs)` | Nimmt ein Array von Schlüssel-und-Anzahl-Paaren entgegen. Positive Anzahlen addieren sich. Null und negative Anzahlen tragen nichts bei. |

Beide Array-Konstruktoren übernehmen die Eigentümerschaft ihrer Schlüssel. Schlüssel benötigen `Hash + Eq`. Ausgeliehene Abfragen und Entfernungen funktionieren auch für Schlüssel ohne `Clone`-Implementierung.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Zugriff {#access-2}

```verum
m.distinct_len() -> Int        // |support|
m.cardinality()  -> Int        // Σ Vielfachheiten
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // Vielfachheit von v (0 falls abwesend)
m.contains(&v) -> Bool         // count(v) > 0
```

### Mutation {#mutation-3}

```verum
m.insert(value)            -> Int      // gibt neue Vielfachheit zurück
m.insert_n(value, n)       -> Int      // um n erhöhen; n ≤ 0 ist ein No-op
m.remove(&value)           -> Int      // um 1 verringern; sättigt bei 0
m.remove_n(&value, n)      -> Int      // um n verringern; sättigt bei 0
m.remove_all(&value)       -> Int      // vollständig entfernen; gibt entfernte Anzahl zurück
m.clear()
m.retain(|v, count| pred(v, count))    // hält `cardinality` konsistent
```

Fehlschlagfähige Gegenstücke (`try_insert`, `try_insert_n`, `try_reserve`)
geben `Result<_, AllocError>` zurück, statt bei Wachstum eine Panic auszulösen.

### Algebraische Operationen {#algebraic-operations}

Standard-Multimengenalgebra (Knuth TAOCP §4.6.3) über (ℕ, +, max, min):

| Operation | Elementweise Semantik | Notation |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (disjunkte Multimengensumme) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` folgen den Multimengendefinitionen
(elementweise Vielfachheit ≤, ≥ bzw. kein gemeinsamer Träger).

### Iteration {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — eindeutig + Vielfachheit
m.distinct_iter()              // Iterator<&T>                  — nur eindeutig
m.to_list()       -> List<T>   // nach Vielfachheit expandieren (cardinality Einträge)
m.to_count_list() -> List<(T, Int)>   // (Element, Anzahl) ohne Expansion
```

Beide Cursor leihen die gespeicherten Schlüssel aus. Das Erstellen einer weiteren eigenen Multimenge mit den Algebra-Methoden oder das Expandieren ihres Inhalts mit `to_list` oder `to_count_list` erfordert `T: Clone`.

Wenn ein `retain`-Prädikat eine Ausnahme auslöst, bleiben bereits abgewiesene Einträge entfernt. Die Multimenge behält die korrekte Gesamtvielfachheit der überlebenden Schlüssel.

Unter macOS kann das Hinzufügen von drei Vorkommen eines bereits zweimal vorhandenen affinen Schlüssels in einer nativen ausführbaren Datei eine falsche Vielfachheit zurückgeben. Der Interpreter gibt fünf zurück.

### Statistik {#statistics}

```verum
m.mode() -> Maybe<&T>          // Element mit größter Vielfachheit (bei Gleichstand beliebig)
```

### Wann Multiset statt Set wählen {#when-to-choose-multiset-vs-set}

* **Set** — nur Identität / Zugehörigkeit; „Ist x vorhanden?“.
* **Multiset** — Häufigkeitszählung; „Wie oft ist x aufgetreten?“. Statistische Aggregationen, Deduplizierung mit Anzahlen, MVCC-Bag-Semantik, simpliziale Multimengenstrukturen, fraktale Holon-Subholon-Multimengen.

### Protokollimplementierungen {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // jedes Element gleiche Vielfachheit
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

Multimengengleichheit ist strukturell — gleicher Träger, gleiche elementweise
Vielfachheit. Zwei Multimengen mit denselben Elementen, aber unterschiedlicher
Einfügereihenfolge gelten als gleich.

---

## `Deque<T>` — Beidseitige Warteschlange {#deque-double-ended-queue}

Ringpuffer. O(1)-Push/Pop an beiden Enden.

| Konstruktor | Verhalten |
|---|---|
| `Deque.new()` | Erstellt eine leere Deque. |
| `Deque.with_capacity(cap)` | Allokiert vorab Platz für mindestens `cap` Elemente (löst bei Allokationsfehler eine Panic aus). |
| `Deque.try_with_capacity(cap)` | Fehlschlagfähige Vorallokation mit Rückgabe von `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Verschiebt Elemente aus einer eigenen `List<T>` (`From<List<T>>`). |
| `Deque.from_list(&list)` | Klont Elemente aus einer ausgeliehenen `List<T>` (`T: Clone`). |
| `Deque.from_iter(iter)` | Erstellt eine Deque durch Konsumieren eines beliebigen `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Komfort-Hilfsfunktion (re-exportiert an `core.collections`), die aus einem Slice klont (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = vorne
q[i]                      // Panic bei Bereichsüberschreitung
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` implementiert `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` und `Length`.

Verwendbar als FIFO (`push_back` + `pop_front`) oder LIFO (`push_back` + `pop_back`).

Das Entfernen eines Elements am Anfang einer `Deque<&Int>` gibt die gespeicherte
Referenz zurück. Diese Referenz kann die Deque überleben, wenn ihr Referent dies tut.
Die Rückgabe einer Referenz auf eine lokale Ganzzahl, die in die Warteschlange gelegt wurde, wird abgelehnt.

`Deque.from_iter(cursor)` verbraucht den Cursor und hängt jedes Element in der von `next()`
zurückgegebenen Reihenfolge an. Eine Deque kann Referenzen behalten, die der Cursor auf
externe Werte hielt. Eine Referenz in den verbrauchten Cursor hinein würde ihren Speicher
überleben und wird abgelehnt.

`q.split_off(at)` verschiebt das Suffix in seiner ursprünglichen Reihenfolge in eine neue Deque.
Die ersten `at` Elemente verbleiben in `q`. Das Teilen unterstützt affine Elemente und löst
eine Panic aus, wenn `at` negativ ist oder `q.len()` überschreitet.

`q.truncate(n)` verwirft überschüssige Elemente vom Ende und behält die allokierte
Kapazität. Eine negative Länge leert die Deque.

`q.resize(n, &value)` ruft `value.clone()` einmal pro hinzugefügtem Element auf. Beim
Verkleinern werden Elemente vom Ende verworfen. `q.intersperse(&separator)` klont die Elemente
in eine neue Deque und fügt zwischen jedem Paar einen Klon des Trennzeichens ein.
Ein Klon kann eine Referenz auf seine Quelle behalten, sodass das ausgeliehene Vorbild jede
solche Referenz im Ergebnis überleben muss.

`q.fold(seed, step)` besucht die Elemente von vorne nach hinten. Jeder Aufruf von `step`
übernimmt den vorherigen Akkumulator per Wert und leiht das aktuelle Element aus.
Eine leere Deque gibt den Startwert (`seed`) zurück. Referenzen, die vom Startwert getragen,
von einem Element ausgeliehen oder vom Callback erfasst wurden, behalten ihre ursprünglichen
Lebensdauern.

`q.is_sorted()` vergleicht benachbarte Elemente in logischer Reihenfolge. Die an `is_sorted_by`
übergebene Vergleichsfunktion und die an `is_sorted_by_key` übergebene Schlüsselfunktion
leihen die ursprünglichen Elemente aus. Diese Operationen funktionieren auch mit affinen
Elementen.

`q.extract_if(predicate)` besucht jedes Element von vorne nach hinten. Es verschiebt
passende Elemente in eine Liste und behält die anderen in der Deque. Beide bewahren ihre
ursprüngliche Reihenfolge. Wenn das Prädikat eine Ausnahme auslöst, bleibt jedes Element an
seinem ursprünglichen Platz.

`q.dedup()` behält das erste Element in jeder Folge gleicher Werte und gibt die Anzahl der
entfernten Elemente zurück. `dedup_by` liefert den Gleichheitstest, und `dedup_by_key`
vergleicht die Schlüssel des zuletzt behaltenen und des aktuellen Elements.
Wenn eine Vergleichs- oder Schlüsselfunktion eine Ausnahme auslöst, behält die Deque alle
ihre ursprünglichen Elemente in der richtigen Reihenfolge.

---

## `BinaryHeap<T>` / `MinHeap<T>` — Prioritätswarteschlange {#binaryheap-minheap-priority-queue}

Max-Heap: `BinaryHeap<T>`. Min-Heap: `MinHeap<T>`. `T: Ord`.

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
BinaryHeap.from_list(list)   // Heapify in O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // ungeordnetes Leeren; HeapDrain
h.drain_sorted()          // liefert in Heap-Reihenfolge; HeapDrainSorted
h.into_sorted_list() -> List<T>   // aufsteigend; `to_list` behält Heap-Reihenfolge
h.iter()                  // ungeordnet
```

`push_pop(value)` gibt die Eingabe zurück, wenn der Heap leer ist oder die Eingabe mindestens
so hoch wie sein aktuelles Maximum eingestuft wird. Andernfalls gibt es das alte Maximum zurück
und behält die Eingabe. `replace(value)` behält immer die Eingabe und gibt das vorherige Maximum
als `Maybe<T>` zurück. Auf einem nicht-leeren Heap verbraucht `PeekMut.replace(value)` den
Guard und gibt das alte Maximum direkt zurück. Alle drei Operationen übertragen die Eigentümerschaft
des zurückgegebenen Elements und akzeptieren affine Werte, die `Ord` implementieren.

`BinaryHeap.from_list(items)` verbraucht die Liste und baut den Heap in seiner bestehenden
Allokation in linearer Zeit auf. `into_sorted_list()` gibt die Elemente in aufsteigender
Reihenfolge in dieser Allokation zurück. Diese Operationen sowie `heap.extract_if(predicate)`
verschieben Elemente, einschließlich affiner Werte. Die Extraktion stellt die Heap-Ordnung für
die verbleibenden Elemente wieder her. Wenn das Prädikat eine Panic auslöst, behält der Heap
alle seine Elemente.

`BinaryHeap.from_iter(cursor)` sammelt die Elemente ein und baut einen Heap in linearer
Zeit auf. `extend` und `try_extend` fügen Elemente in den bestehenden Heap ein. Gleiche
Elemente behalten beim Entnehmen ihre Vielfachheit.

`heap.iter()` besucht Elemente in Heap-Reihenfolge. Der erste Aufruf von `next()` auf einem
nicht-leeren Max-Heap liefert eine Referenz auf sein größtes Element. Die Referenz leiht den
Heap aus und kann den lokalen Cursor überleben, der sie erzeugt hat.

`heap.top_k(k)` klont die größten Elemente in absteigender Reihenfolge.
`heap.bottom_k(k)` klont die kleinsten in aufsteigender Reihenfolge. Beide geben eine leere
Liste zurück, wenn `k <= 0`, und schließen Duplikate mit ein.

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

### Min-Heap durch Einwickeln {#min-heap-via-wrapping}

Für „Minimum nach benutzerdefiniertem Schlüssel“ wickeln Sie Werte in `Reverse<T>` ein:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Protokollimplementierungen {#protocol-implementations-2}

| Schranken | Protokoll | Typ | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | vergleicht Elemente in Prioritätsreihenfolge |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | hasht Elemente in aufsteigender Reihenfolge |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Gleichheit und Hashing ordnen die Positionen der Elemente nach Rang und lassen die Heaps
intakt. Heaps mit denselben Elementen und Vielfachheiten gelten als gleich und erzeugen
über verschiedene Einfügereihenfolgen hinweg denselben Hash.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — geordnet {#btreemap-btreeset-ordered}

Ein B-Baum hält Schlüssel in der durch `K: Ord` definierten Reihenfolge. Jeder Knoten fasst bis zu elf Schlüssel. Wenn ein Knoten voll ist, teilt das Einfügen ihn auf und verschiebt den mittleren Schlüssel samt seinem Wert in den Elternknoten.

Einfügen und Entfernen verschieben Schlüssel und Werte. Ein affiner Schlüssel benötigt eine `Ord`-Implementierung, und der Wert kann ebenfalls affin sein. Ein gleicher Schlüssel ersetzt den gespeicherten Wert. `insert` gibt den vorherigen Wert in `Maybe.Some` zurück und bewahrt die Eintragsanzahl. Das Einfügen eines neuen Schlüssels gibt `Maybe.None` zurück. `get(&key)` verwendet dieselbe Ordnung und gibt `Maybe.None` zurück, wenn der Schlüssel fehlt.

`get_mut(&key)` gibt eine veränderliche Referenz auf den Wert für einen vorhandenen Schlüssel zurück. Das Mutieren des ausgeliehenen Werts aktualisiert den Eintrag direkt an Ort und Stelle. `remove_entry(&key)` entfernt den Eintrag, dessen Schlüssel gleich dem Argument ist. Das zurückgegebene Paar enthält den gespeicherten Schlüssel und seinen Wert. Beide Operationen geben `Maybe.None` zurück, wenn der Schlüssel fehlt. `pop_first()` entfernt den kleinsten Eintrag und `pop_last()` entfernt den größten.

`iter_mut()` besucht Einträge in Schlüsselreihenfolge. Jedes Paar leiht seinen geteilten Schlüssel und veränderlichen Wert aus demselben Baumknoten aus. Das Aktualisieren des Werts ist über ein späteres `get` sichtbar, auch wenn der Schlüssel nur nach einem seiner Felder ordnet.

`keys_list()` klont Schlüssel, `values_list()` klont Werte und `to_entries()` klont beide Felder jedes Paares. Alle drei Listen folgen der Ordnung der Schlüssel. Ein Klon kann ein Feld des gespeicherten Eintrags ausleihen. Der Baum muss am Leben bleiben, solange diese Referenz verwendet wird.

`filter` und `partition` rufen das Prädikat einmal pro Eintrag in Schlüsselreihenfolge auf. Das Filtern klont nur die Einträge, die das Prädikat bestehen. `fold` besucht Einträge in derselben Reihenfolge. Ein abgebildeter Wert kann ein Feld des ursprünglichen Eintrags ausleihen. Halten Sie den Baum am Leben, während Sie dieses Feld verwenden.

`into_iter()` verbraucht den Baum und liefert seine gespeicherten Einträge in Schlüsselreihenfolge. Eine Map liefert `(K, V)` und ein Set liefert `T`. Das Verwerfen des Iterators verwirft seine verbleibenden Einträge. Eine gespeicherte Referenz bleibt nutzbar, solange ihr Referent lebt. Verwenden Sie `iter()`, um Einträge auszuleihen und den Baum für spätere Operationen zu behalten.

`drain()` leert die Map und liefert ihre gespeicherten Schlüssel-Wert-Paare in Schlüsselreihenfolge. Die Map kann neue Einträge aufnehmen, während der Drain-Iterator noch verwendet wird. `into_keys()` und `into_values()` verbrauchen die Map und geben die gespeicherten Schlüssel bzw. Werte in derselben Reihenfolge zurück. `destination.append(&mut source)` verschiebt die Einträge in das Ziel und leert die Quelle. Bei gleichen Schlüsseln behält das Ziel seinen gespeicherten Schlüssel und übernimmt den Wert aus der Quelle.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Hier ist `previous` gleich `Maybe.Some(34)`, `current` gleich `Maybe.Some(73)` und `prices.len()` gleich `1`.

### Gemeinsame Operationen (sowohl BTreeMap als auch BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` erfordert `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` bietet außerdem `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | aufsteigend sortiert |
| `.keys() / .values() / .values_mut()` | nur Map |
| `.into_iter()` | verbraucht den Baum und liefert eigene Einträge |
| `.drain()` | alle Einträge entleeren (`K: Clone, V: Clone` bei Map; `T: Clone` bei Set) |
| `.retain(\|k, v\| pred) / \|v\| pred` | erfordert `Clone` für behaltene Schlüssel/Werte |
| `.clear()` |  |

### Geordnete Operationen {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // kleinstes
m.last_key_value()  -> Maybe<(&K, &V)>    // größtes
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // Iterator im Bereich (geteilte Referenzen)
m.iter_mut()  m.values_mut()     // veränderliche Iteration betrifft die gesamte Map
m.split_off(&key) -> BTreeMap<K,V>   // in zwei Hälften teilen (K: Clone, V: Clone)
```

### Entry-API {#entry-api}

Gleiche Form wie bei der Entry-API von `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), mit `where K: Clone, V: Clone` auf den
Mutationsmethoden von `BTreeEntry`.

### Beispiel — Metriken im Zeitfenster {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … befüllen …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Auswahlhilfe {#choice-guide}

| Bedarf | Verwenden |
|---|---|
| Schlüsselsuche, beliebige Reihenfolge | `Map<K,V>` (Hash) |
| Schlüsselsuche **+** geordnete Iteration | `BTreeMap<K,V>` |
| Mengenzugehörigkeit, beliebige Reihenfolge | `Set<T>` |
| Mengenzugehörigkeit **+** geordnete Iteration / Bereichsabfragen | `BTreeSet<T>` |
| FIFO/LIFO-Warteschlange | `Deque<T>` |
| Prioritätswarteschlange | `BinaryHeap<T>` (oder für Min-Heap in `Reverse` einwickeln) |
| „einfach eine Liste“ | `List<T>` |

---

## Slice-Hilfsfunktionen (`slice.vr`) {#slice-utilities-slice-vr}

> **Status: partial**.
> `&[T]` ist der Quellcode-Typ für eine ausgeliehene Sicht auf eine zusammenhängende
> Folge von `T`, aber zur VBC-Laufzeit teilen Slice-Empfänger die Laufzeitart `List`,
> sodass Methoden, die in `implement<T> [T] { ... }` deklariert sind, jedoch nicht auch
> auf `List<T>` vorhanden sind, über `CallM` dispatchen und mit
> `method 'List.<name>' not found` fehlschlagen können. Die funktionierende Oberfläche —
> Methoden mit einer parallelen `List<T>`-Implementierung — ist unter `--interp`
> konformitätsgetestet:
>
> | Methode | Konformität |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | unterstützt |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | unterstützt |
> | `min`, `max`, `contains` | unterstützt |
> | `iter()` → `SliceIter.next()` | unterstützt |
>
> Reine Slice-Methoden — `eq_slice`, `cmp_slice`, `to_list`, `binary_search`,
> `partition_point`, `position` / `rposition`, `is_sorted`, `starts_with` /
> `ends_with` — bleiben eingeschränkt, weil `&[T]` an diesen Aufrufstellen
> die Laufzeit-Dispatch-Art `List` teilt.

`&[T]` ist der geteilte Typ für „ausgeliehene Sicht auf eine zusammenhängende Folge von
`T`“. `.iter()` und Indizierung aller Sammlungen liefern Slices, wo es sinnvoll ist.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // gleitend, Größe n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // Iterator über Teil-Slices
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // unsichere Brücke (kein as_mut_ptr auf [T])
```

`List<T>.as_slice()` und `List<T>.as_mut_slice()` liefern Ihnen `&[T]` /
`&mut [T]` für die Interoperabilität mit Funktionen, die Slices entgegennehmen.

### Elemente über eine Teilung hinweg tauschen {#exchanging-elements-across-a-split}

Bei einem veränderlichen Slice gibt `split_at_mut(middle)` den Teil vor `middle`
und den dort beginnenden Teil zurück. Beide Teile leihen denselben Eigentümer aus. Ein Element
aus jedem Teil kann im selben Aufruf an `swap` übergeben werden. Das Teilen bei null lässt
den ersten Teil leer. Das Teilen bei der Länge lässt den zweiten leer.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Ein Slice besitzt ebenfalls eine `swap(a, b)`-Methode. Beide Indizes sind relativ zu diesem
Slice. Gleiche Indizes lassen das Element an seinem Platz, und liegt einer der Indizes
außerhalb des Slices, wird eine Grenzprüfung (`bounds assertion`) ausgelöst.

### Ausgeliehene Slices durchsuchen und ordnen {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` nimmt eine ausgeliehene Anfrage und eine Funktion entgegen, die einen
geordneten Schlüssel aus jedem Element extrahiert. Der Slice muss bereits nach diesem Schlüssel
sortiert sein. Ein Treffer gibt `Result.Ok(index)` an einem passenden Element zurück. Ein
Fehltreffer gibt `Result.Err(index)` an der Einfügeposition zurück, einschließlich beider Enden.

`sort_by` und `sort_by_key` bewahren die ursprüngliche Reihenfolge gleicher Elemente.
Sie vergleichen ausgeliehene Elemente und verschieben sie durch Tauschen, sodass affine Elemente
und Schlüssel teilnehmen können. Ihr temporärer Speicher ist proportional zur Slice-Länge
und hält ganzzahlige Positionen.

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

`fill` leiht seinen Spender aus und klont ihn in jedes Element. Eine Ganzzahl wie in
`fill(42)` wird automatisch ausgeliehen. `copy_from` und `copy_from_slice`
erfordern gleiche Slice-Längen und `Copy`-Elemente.

`rows.as_slice().chunks(2)` leiht von `rows` aus. Bei `[11, 13, 17]`
liefern aufeinanderfolgende Aufrufe von `next()` `[11, 13]`, dann `[17]`, dann `Maybe.None`.
Sie können den ersten Chunk noch lesen, nachdem Sie den zweiten erhalten haben, solange `rows`
am Leben bleibt. Der Interpreter gibt außerdem den ersten exakten Chunk, das gleitende Fenster
oder das durch ein Prädikat abgegrenzte Teilstück zurück.
Unter macOS kann die native Kompilierung auch das Slice-Methodenziel für
`binary_search_by_key` oder den Comparator-Aufruf in `sort_by` abweisen.


---

## Zusammenfassung der Implementierungen {#implementation-summary}

| Sammlung | Standardimplementierung | Hinweise |
|---|---|---|
| `List<T>` | wachsender zusammenhängender Puffer, Faktor = 2 | `@repr(contiguous, growth = N)` überschreibbar |
| `Map<K,V>` | Robin-Hood-Probing im Quellcode; separater Interpreter-Speicher | Siehe [Map-Unterstützung](#map-support); Quellcode und Interpreter verwenden unterschiedliche Eintragsrepräsentationen. |
| `Set<T>` | Robin-Hood `Map<T, ()>` | dünner Wrapper um `Map<T, ()>`; erbt reihenfolgeunabhängiges `Eq` und `Hash` |
| `Multiset<T>` | Robin-Hood `Map<T, Int>` | zwischengespeicherte Gesamtzahl `cardinality()` und eindeutige Anzahl `distinct_len()` |
| `BTreeMap<K,V>` | B-Baum mit Minimalgrad 6 | bis zu elf Schlüssel pro Knoten |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | geordnet nach `T: Ord` |
| `BinaryHeap<T>` | Array-basierter Binär-Heap | binäres Layout |
| `Deque<T>` | Ringpuffer | Rotation besteht nur aus Zeigeraktualisierung |

## Komplexitätsvergleich {#complexity-comparison}

| Sammlung | Nachschlagen / Zugriff | Einfügen | Entfernen | Push / Pop an den Enden | Geordnete Iteration |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` über Index; `O(n)` Suche | `O(1)`* hinten, `O(n)` Mitte | `O(1)` hinten / `swap_remove`, `O(n)` geordnet | `O(1)`* hinten, `O(n)` vorne | Indexreihenfolge |
| `Deque<T>` | `O(1)` über Index | `O(1)`* vorne/hinten, `O(n)` Mitte | `O(1)` vorne/hinten, `O(n)` Mitte | `O(1)`* beide Enden | Einfüge- / Warteschlangenreihenfolge |
| `Map<K, V>` | `O(1)` durchschnittl. | `O(1)`* durchschnittl. | `O(1)` durchschnittl. | — | Unspezifiziert |
| `Set<T>` | `O(1)` durchschnittl. | `O(1)`* durchschnittl. | `O(1)` durchschnittl. | — | Unspezifiziert |
| `Multiset<T>` | `O(1)` durchschnittl. | `O(1)`* durchschnittl. | `O(1)` durchschnittl. | — | Unspezifiziert |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` Min/Max (`pop_first`/`pop_last`) | Aufsteigende `Ord`-Reihenfolge |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` Peek Max/Min | `O(log n)` | `O(log n)` Pop Max/Min | `O(log n)` | Über `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` durchschnittl. | `O(1)` durchschnittl. | `O(1)` durchschnittl. | `O(1)` LRU-Verdrängung | Aktualitätsreihenfolge |
| `Trie<V>` | `O(\|key\|)` Bytes | `O(\|key\|)` Bytes | `O(\|key\|)` Bytes | — | Präfixtraversierung |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` pro gewichtetem Zug | `O(n)` Aufbau (`from_weights`) | — | — | — |

*\* Amortisierte Komplexität über Größenänderungen oder Pfadkompressionsschritte hinweg.*

---

## Caches {#caches}

### `LruCache<K, V>` {#lrucache}

Das Einfügen eines gleichen Schlüssels ersetzt seinen Wert und gibt den vorherigen Wert zurück.
`get(&mut self, key: &K) -> Maybe<V>` verschiebt den passenden Eintrag an die
zuletzt verwendete Position und gibt eine eigene Kopie zurück (erfordert
`V: Clone`). `get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` markiert
einen vorhandenen Schlüssel ebenfalls als zuletzt verwendet und aktualisiert
`hits()` / `misses()`, leiht den gespeicherten Wert jedoch direkt an Ort und
Stelle veränderlich aus, ohne `V: Clone` zu verlangen — geeignet für
In-Place-Aktualisierungen oder nicht-`Clone`-fähige zustandsbehaftete Werte
(die `@noescape`-Bindung auf `key` hält das zurückgegebene `&mut V` allein an
`&mut self` gebunden; beenden Sie die Ausleihe, bevor Sie den Cache über
`insert`, `remove` oder `clear` verändern). `peek` lässt die Position des
Eintrags unverändert und gibt eine eigene Kopie zurück (`V: Clone`). Schlüssel
erfordern `Hash + Eq`. `remove` überträgt den gespeicherten Wert an den
Aufrufer, einschließlich affiner Werte.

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

`stats()` stellt schreibgeschützte `size()`-, `hits()`-, `misses()`- und
`evicted()`-Zähler bereit. Beide Caches klemmen Kapazitäten unter eins auf eins
und bewahren ihre Zähler über `clear()` hinweg.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` legt die Kapazität und die
Standardlebensdauer fest. `insert_with_ttl` setzt die Lebensdauer eines einzelnen Eintrags.
`get` prüft die monotone Frist und gibt eine Referenz auf den gespeicherten
Wert zurück, solange der Eintrag gültig ist. Binden Sie die Abfrage, bevor Sie ein explizit
typisiertes `Maybe<&V>` behalten, und beenden Sie die Nutzung der Referenz, bevor Sie den Cache mutieren.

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

`purge_expired()` gibt die Anzahl der entfernten Einträge zurück. Ein Nachschlagen oder
Bereinigen, das einen abgelaufenen Eintrag entfernt, erhöht `expired()`. Kapazitätsbedingte
Verdrängung erhöht `evicted()`. Die übrigen Statistiken verwenden dieselben
Zugriffsmethoden wie `LruCache`.

Bei nativen macOS-Builds wird das erste `insert(5, 19)` in beiden Caches abgeschlossen
und der LRU meldet eine Größe von eins. Das nachfolgende `get(&5)` kann in beiden
Caches ein falsches Ergebnis liefern. Der Interpreter ruft aus beiden 19 ab.

---

## Probabilistische Skizzen {#probabilistic-sketches}

Das Trio Bloom / HLL / Count-Min — speicherbegrenzte Antworten auf
„Ist X da?“, „Wie viele verschiedene?“ und „Wie oft?“. Jede Skizze verwendet
HMAC-SHA256-schlüsselbasiertes Hashing mit CSPRNG-gespeisten Schlüsseln pro
Filter über `core.random.secure.fill_secure`, sodass adversarielle Eingaben
die theoretische Fehlerschranke nicht überschreiten können.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // erwartete Elemente
    1000,      // angestrebte FP-Rate × 1.000.000 (0,1 %)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // atomares Check-and-Set
bf.clear();                                 // neuer HMAC-Schlüssel generiert
```

Kirsch-Mitzenmacher-Doppel-Hashing: ein HMAC-Aufruf → zwei 64-Bit-Hälften → k
Sondierungsoffsets über `h1 + i × h2 mod m`. Typische Operation: ~150 ns Ende-zu-Ende.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, 0,81 % Fehler
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Zusammenführbare Skizzen über Prozesse hinweg teilen einen 32-Byte-Schlüssel.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 mit Linear-Counting-Korrektur für kleine Bereiche.
Präzision `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) steuert Speicher und
Genauigkeit; `DEFAULT_PRECISION` (`14`) entspricht dem Redis-`PFCOUNT`-Standard.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0,1 % Fehler (ε) bei 99,9 % Konfidenz (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // kann über-, aber niemals unterschätzen
```

Cormode & Muthukrishnan 2005. Breite w = ⌈e / ε⌉, Tiefe d =
⌈ln(1/δ)⌉. Sättigende `UInt32`-Zellen — kein Überlauf selbst bei Hot-Items
jenseits von 4 Milliarden Beobachtungen.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` klemmt die Kapazität auf mindestens eins. `offer(item)` behält
die ersten `capacity()` Elemente. Sobald das Reservoir voll ist, zieht es einen
unverzerrten Rang aus der Zufallsquelle des Betriebssystems. Liegt der Rang unter der
Kapazität, ersetzt das neue Element diesen Slot. Der Rückgabewert gibt an, ob dieses
Angebot das Element behalten hat. Nach Beobachtung von `n` Elementen hat jedes eine
Verbleibswahrscheinlichkeit von `min(1, capacity / n)`.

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

`len()` zählt die behaltenen Stichproben und `seen()` zählt die angenommenen Aufrufe von
`offer`, einschließlich Aufrufen, die ihre Eingaben verworfen haben. Der Zähler unterstützt
den gesamten `UInt64`-Bereich. Das Anbieten eines weiteren Elements nach `UInt64.MAX`
Beobachtungen löst eine Panic aus, bevor sich die Stichprobe ändert.

`reset()` verwirft behaltene Elemente, bewahrt die Kapazität und setzt den Zähler auf
null zurück. `take()` verbraucht das Reservoir und überträgt seine Stichproben,
einschließlich affiner Records, in eine eigene `List<T>`. Stichprobenelemente benötigen
kein `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // standardmäßig 160 vnodes (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Ketama-kompatible Positionsableitung — Positionen virtueller Knoten sind
`sha256(node_name + "-" + decimal(vnode_idx))[..8]` als Little-Endian-
`UInt64`. Wire-kompatibel mit memcached Ketama, Redis ring_hash und
Envoy-`ring_hash`-Load-Balancer.

Das Hinzufügen oder Entfernen eines Knotens verschiebt nur `key_count / node_count`
Einträge (die Eigenschaft des konsistenten Hashings). `nodes_for_key(key, N)`
gibt N unterschiedliche Knoten in Präferenzreihenfolge zurück — zuerst der primäre,
dann die Replikate.

---

## `AliasSampler` — gewichtetes Sampling in O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Walkers Alias-Methode (aufgebaut über Voses `O(n)`-Zwei-Warteschlangen-Algorithmus) zieht diskrete Indizes aus beliebigen endlichen, nicht-negativen Gewichten in `O(1)` Zeit pro Zug unter Verwendung von CSPRNG-Entropie (`random_u64` mit Rejection-Sampling zur Vermeidung von Modulo-Bias). Binden Sie sie explizit aus `core.collections.alias_sampler` ein (nicht an `core.collections` re-exportiert).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* probability + alias tables */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // Index in 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // Klon des gezogenen Elements
    public fn len(&self) -> Int;
}
```

`AliasError` implementiert `Display`, `Debug`, `PartialEq` und `Eq`. Gewichte dürfen unnormalisiert sein; ein Gewicht von null wird niemals gezogen, während ein leerer Slice oder ein ausschließlich aus Nullen bestehender Gewichtsvektor `AliasError.EmptyWeights` zurückgibt.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Aktueller Konformitätsstatus"}
`core.collections.alias_sampler` trägt im Konformitätsinventar den Status **partial**: Seine Unit-, Property-, Integrations- und Regressionssuiten bestehen im Interpreter (`AliasError`-Varianten und Sampler-Metadaten), während die breitere native AOT-Parität separat verfolgt wird.
:::

---

## `UnionFindInt` und `UnionFind<T>` — Disjoint-Set Union {#unionfindint-and-unionfind-disjoint-set-union}

Verwenden Sie einen Disjoint-Set-Wald, um Komponenten beim Eintreffen von Kanten zu verfolgen. Eine erfolgreiche Vereinigung führt zwei Komponenten zusammen. Das Wiederholen der Vereinigung gibt `false` zurück. Abfragen können Zugehörigkeit, Komponentengröße oder den von jedem Mitglied geteilten Repräsentanten bestimmen.

### Dichte Ganzzahlschlüssel {#dense-integer-keys}

`UnionFindInt.new(n)` erstellt für jede Ganzzahl in `0..n` eine Komponente. Eine geteilte Ausleihe kann den Wald mit `representative` inspizieren. Mit einer exklusiven Ausleihe komprimiert `find` zudem den Pfad, was spätere Abfragen günstiger macht.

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

### Generische Schlüssel {#generic-keys}

`UnionFind<T>` akzeptiert Schlüssel, die `Hash` und `Eq` implementieren. Es speichert jeden unterschiedlichen Schlüssel einmal und löst Hash-Kollisionen mithilfe von Gleichheit auf. Ein dichter Ganzzahlwald verfolgt die Komponenten. Nur `find`, das einen eigenen Schlüssel zurückgibt, erfordert `T: Clone`.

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

`make` registriert einen Schlüssel und `union` registriert beide Endpunkte. Abfragen behandeln einen unregistrierten Schlüssel als eigenen Singleton und lassen die Anzahl registrierter Schlüssel unverändert. Der Repräsentant kann sich nach einer Vereinigung ändern. Verwenden Sie `same_set`, um die Zugehörigkeit zu prüfen.

### Operationskosten {#operation-costs}

| Operation | Dichter Wald |
| --- | --- |
| `representative` über eine geteilte Ausleihe | `O(log n)` Worst-Case durch Union-by-Rank |
| `find`, `union`, `same_set`, `component_size` | Amortisiert `O(α(n))` mit Pfadkompression |
| `len`, `component_count` | `O(1)` |
| `clear` auf `UnionFindInt` | `O(n)` |

Generische Operationen hashen außerdem jeden abgefragten Schlüssel und vergleichen Schlüssel, die denselben Hash teilen. Wenn jeder Schlüssel denselben Hash hat, kann ein Nachschlagen alle registrierten Schlüssel untersuchen.

---

## Offene Defekte bei Sammlungen {#open-defects-in-collections}

Die erfassten Kontrollen mit gefüllten Maps identifizieren drei Fehlerfamilien.
Diese Ergebnisse gelten für die getestete Interpreter-Oberfläche; sie begründen
keine vollständige native Abdeckung.

| Defekt | Wo er auftritt | Nachweis |
|---|---|---|
| Zugriff auf Quelllayout kann fehlschlagen: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | schließt gefüllte Maps ein; Methode und Pfad sind entscheidend | Feldzugriffsfehler; siehe [Map-Unterstützung](#map-support) |
| `clone` und `partition` können eine Trap auslösen | Kopieren und Partitionieren einer Map | eine Null-Dereferenzierung bei `Map.clone` und `Map.partition` |
| `extend` findet `next` auf seinem Empfänger überhaupt nicht | Zusammenführen einer Map in eine andere | die Map kommt dort an, wo ein Iterator erwartet wurde |

`entry` besitzt ebenfalls eine fehlschlagende Kontrolle bei gefüllter Map. Eine leere Map ist
keine ausreichende Erklärung für den Fehler.

Grundlegende Nachschlage- und Aktualisierungsoperationen verfügen über Interpreter-Abdeckung.
Dies begründet keine Korrektheit für jede Entry-Operation, jeden Iterator-Helfer, jede
Kapazitätsänderung oder jeden nativen Ausführungspfad; konsultieren Sie [Map-Unterstützung](#map-support).

Schlüssel- und Wert-Iteratoren, einschließlich `keys_list()` und `values_list()`,
verfügen über Ausführungsabdeckung im Interpreter. Das Kopieren von Maps bleibt eine eigene
Einschränkung: `Data.merge` in `core.base.data` ruft `Map.clone` auf und kann auf dessen
Fehler stoßen.

### Workarounds {#workarounds}

`to_entries()` antwortet korrekt, sodass ein paarlieferndes Nachschlagen ein Filter darüber ist.
Für Code in Form von `entry` verwenden Sie `get` gefolgt von `insert`, wenn ein getrenntes
Nachschlagen und Aktualisieren zur Operation passt.

### Fokussierte funktionierende Kontrollen {#focused-working-controls}

Diese Verhaltensweisen verfügen über einzelne Ausführungskontrollen:

* **`Map.get` bei einem Fehltreffer** liefert `Maybe.None`.
* **`Map.get_mut`** liefert `Maybe.None` bei einem Fehltreffer und eine veränderliche Referenz
  bei einem Treffer. Skalare Ersetzung und verschachtelte Variantenmutation sind über ein
  nachfolgendes Nachschlagen unter dem Interpreter sichtbar.
* **`Map.contains_key`** antwortet mit `true` für einen vorhandenen Schlüssel und `false` für
  einen abwesenden.
* **`Text`-Gleichheit** auf byte-identischen Literalen ist `true`, und `false` auf
  verschiedenen.
* **`Text.from_utf8_unchecked`** erzeugt einen Text, dessen `as_bytes().len()` zu seinem
  `len()` passt — zwei Bytes hinein, zwei Bytes heraus.
* **`Reservoir.offer`** nutzt die vom Betriebssystem bereitgestellte Entropie über `random_u64`.

Verwenden Sie die ausführbaren Kontrollen und verlinkten modulbezogenen Audits, um die
jeweilige API und das Ausführungs-Backend zu bewerten.

## Sammlungsarchitektur {#collection-architecture}

Die Abdeckung unterscheidet sich je nach Sammlungsmodul unter dem Interpreter;
die Tabelle fasst unterstützte Oberflächen und bekannte Einschränkungen zusammen.

| Modul | Status | Bekannte Einschränkungen |
|---|---|---|
| `lru` | stabil | — |
| `deque` | stabil | — |
| `reservoir` | einsatzbereit | [Reservoir](#reservoir) beschreibt Ersetzung, Übertragung und Zählerüberlauf. |
| `toposort` | teilweise | [Graph-Sammlungen](#graph-collections) beschreibt Ordnung und native Abdeckung unter macOS. |
| `heap` | einsatzbereit | `Heap.into_inner` dispatcht auf einem generischen Empfänger nicht |
| `set` | einsatzbereit | `into_list` und `extract_if` |
| `map` | teilweise | [Map-Unterstützung](#map-support) beschreibt Einschränkungen bei Nachschlagen, Mutation, Entry und Iteratoren. |
| `list` | einsatzbereit | `List.of`, `from_elem`, `fill` und die Shuffle-Helfer |
| `slice` | einsatzbereit | `position` dispatcht an die falsche Methode |
| `multiset` | eingeschränkt | `iter()` dispatcht nicht durch den Wrapper |
| `trie` | teilweise | Der Interpreter unterstützt exakte und Präfix-Operationen. Die native Ausführung unter macOS hat Grenzen bei Schlüsseln aus Arrays fester Länge und bei der Suche nach dem längsten Präfix. [Byte-Trie](#byte-trie) |
| `btree` | teilweise | Der Interpreter unterstützt Einfügen, veränderliches Nachschlagen, Entfernen gespeicherter Einträge sowie Entnahme an beiden Enden über Knoten-Splits und Merges hinweg. Die native Ausführung unter macOS kann bei einem Programm fehlschlagen, das die Map über mehrere Knoten-Splits hinweg vergrößert. |
| `bloom` / `hyperloglog` / `count_min` | eingeschränkt | der gemeinsame Hashing-Helfer löst nicht über Modulgrenzen hinweg auf |
| `alias_sampler` | eingeschränkt | die Konstruktion wird durch denselben Auflösungsdefekt blockiert |

Die drei probabilistischen Strukturen und `alias_sampler` teilen eine gemeinsame
Ursache: Ein Aufruf, der eine Modulgrenze überschreitet, wird über eine numerische
ID innerhalb des erzeugenden Moduls aufgelöst, sodass ein transitiv erreichter
Stdlib-Rumpf — dessen Heimatmodul das Programm nie direkt eingebunden hat — bei
einer fremden Funktion landen kann. Alle vier unterliegen dieser Einschränkung
bei der modulübergreifenden Aufrufauflösung.

---

## Siehe auch {#see-also}

- **[base](/de/docs/stdlib/base)** — `Iterator`-Protokoll und Adapter.
- **[text](/de/docs/stdlib/text)** — `Text` (semantische „Sammlung von Unicode-Skalarwerten“).
- **[math](/de/docs/stdlib/math)** — Bitvektoren fester Breite (`core.math.bitvec.BitVec`) und mathematische Sammlungen.
- **[sync](/de/docs/stdlib/sync)** — sperrende Wrapper (`Mutex<List<T>>` usw.).
- **[Sprache → Muster](/de/docs/language/patterns)** — Slice-, Record- und Rest-Muster über diesen Typen.
