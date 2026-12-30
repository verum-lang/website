---
sidebar_position: 2
title: Collezioni
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — tutte le collezioni semanticamente oneste."
status: partial
status_detail: "Le suite di conformità dell'interprete coprono tutti i 21 sottomoduli di core.collections: LruCache (complete) e List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind e Graph (partial); la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/it/docs/stdlib/collections"
---

# `core.collections` — Liste, Mappe, Insiemi, Code doppie {#core-collections-lists-maps-sets-deques}

Strutture dati semanticamente oneste distribuite su due ring di dipendenza in `core/rings.toml`:
`collections.{list, map, set, slice}` risiedono nel **Ring 0 (`primitive`)** (con `List`, `Map` e `Set` riesportati automaticamente da `core.prelude`), mentre il modulo ombrello `core.collections` e tutte le rimanenti strutture (code doppie, multiset, heap, B-tree, cache, sketch probabilistici, trie, grafi, foreste di insiemi disgiunti e campionamento pesato) risiedono nel **Ring 2 (`data`)**.

### Scegliere un contenitore {#choosing-a-container}

| Contenitore | Ordinamento | Ricerca | Inserimento / Push | Ideale per |
|---|---|---|---|---|
| `List<T>` | Inserimento / indice | `O(1)` per indice | `O(1)` push ammortizzato | Sequenza dinamica predefinita (`core.prelude`) |
| `Deque<T>` | Inserimento / anello | `O(1)` per indice | `O(1)` a entrambe le estremità | Code FIFO, finestre scorrevoli, liste di lavoro |
| `Map<K, V>` | Non ordinato (hash) | `O(1)` media | `O(1)` media | Ricerca rapida chiave-valore (`core.prelude`) |
| `BTreeMap<K, V>` | Ordinato per `K: Ord` | `O(log n)` | `O(log n)` | Scansioni per intervallo, iterazione deterministica ordinata |
| `Set<T>` | Non ordinato (hash) | `O(1)` media | `O(1)` media | Deduplicazione e test di appartenenza (`core.prelude`) |
| `BTreeSet<T>` | Ordinato per `T: Ord` | `O(log n)` | `O(log n)` | Insiemi unici ordinati e query min/max |
| `BinaryHeap<T>` | Max-heap (`Reverse<T>` per min) | `O(1)` peek | `O(log n)` | Code di priorità, scheduler, Dijkstra |
| `LruCache<K, V>` | Ordine di utilizzo recente | `O(1)` | `O(1)` con espulsione | Cache limitate a capacità fissa |

## Avvio rapido {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map e Set sono disponibili tramite core.prelude; monta esplicitamente le altre strutture.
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

### Tabella rapida dei mount — riesportazioni alla radice vs mount dai sottomoduli {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` riesporta i contenitori principali e diversi sketch alla radice `core.collections`, mentre le strutture specializzate devono essere montate dal rispettivo sottomodulo di definizione:

| Superficie di importazione | Elementi disponibili |
|---|---|
| `core.prelude` *(automatico)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(riesportazioni alla radice)* | `List` (+ iteratori, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, iteratori, `map`), `Set` (+ iteratori, `set`), `Multiset` (+ iteratori), `Deque` (+ iteratori, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ entry, iteratori, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, costanti `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Mount dal sottomodulo richiesto** *(non riesportati alla radice)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Stato dei moduli {#module-status}

Ciascun modulo `core.collections.*` riporta uno stato di conformità esplicito
per indicare ciò che copre nella suite di conformità.
Lo stato costituisce la tabella di verità sulla superficie API del modulo esercitata
da `core-tests/collections/<module>/` sia con `verum test --interp`
(interprete VBC di Livello 0) sia con `verum test --aot` (LLVM AOT di Livello 1).

:::note{title="Copertura dei backend"}

Gli stati dei moduli registrano la copertura di conformità, non garantiscono che
tutte le operazioni sulle collezioni concordino tra l'interprete e l'esecuzione
nativa. Le verifiche per singolo modulo coprono sottoinsiemi differenti; fare riferimento alle
limitazioni specifiche per API e backend nella scelta della modalità di esecuzione.

**Limitazione nota:** l'allocazione nativa di `List<Byte>`
può restituire un handle non valido nel percorso di riduzione e ri-espansione (shrink-and-regrow). Non fare affidamento
sul ridimensionamento nativo di liste di byte in produzione finché tale percorso non sarà verificato.
I controlli su `List<Byte>` e `List<Int>` vuoti e non vuoti relativi a riduzione, `push`, `reserve` e
preservazione dei valori vengono superati nell'interprete. Questi risultati
coprono tali operazioni, non ogni metodo di `List` né un'altra collezione.

:::

| Stato | Significato |
|---|---|
| **complete** | Tutto ciò che richiede **stable**, più la soglia di copertura fissata dall'inventario di conformità per la valutazione massima: leggi algebriche fissate da test basati su proprietà, integrazione cross-stdlib verificata e rilievi di audit del modulo integrati o instradati. Il completamento richiede inoltre controlli end-to-end sia nell'interprete sia nel backend AOT nativo; **stable** da solo non lo implica. |
| **stable** | La suite coperta viene superata nell'interprete. La copertura nativa deve essere dichiarata separatamente; questo stato non stabilisce la parità tra backend. Vedere la [convenzione condivisa sugli stati](./status-convention.md#status-keywords). |
| **partial** | Solo un sottoinsieme dell'API dispone di copertura di conformità. Consultare le limitazioni specifiche per backend prima dell'uso; un test superato o non ignorato da solo non garantisce la sicurezza in produzione. |
| **regression-only** | Il modulo è bloccato da difetti a monte nella stdlib o a livello di linguaggio. I test dell'API pubblica restano disabilitati; solo le regressioni marcate `@ignore` fissano le forme del difetto. Non usare in produzione. |
| **undocumented** | La documentazione in questo riferimento è autorevole e il modulo non è instradato attraverso la suite di conformità `core-tests/`. La pagina corrente è un'istantanea best-effort del sorgente; può divergere dal comportamento a runtime. |
| **unverified** | La suite di conformità non è stata eseguita su questo modulo, quindi nulla nella sua riga costituisce una misurazione. Distinto da **undocumented**: il modulo È instradato in `core-tests/`, ma non è stato registrato alcun risultato dal controllo di vitalità che ha iniziato a richiederne uno. |

| Modulo | Stato | Suite di conformità |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — i controlli nell'interprete su shrink/regrow e `reserve` preservano i valori `Byte` e `Int`. L'allocazione nativa di liste di byte rimane non sicura su tale percorso; vedere la limitazione del backend sopra. La copertura degli altri metodi rimane parziale. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — la copertura nell'interprete include ricerca, inserimento, rimozione e mutazione tramite `get_mut`. Le operazioni sulle entry, gli helper degli iteratori e la copia delle mappe restano incompleti. Vedere [Supporto di Map](#map-support). La copertura nativa non è stabilita dai risultati dell'interprete. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — copertura di unit test, proprietà, integrazione e regressioni fissate. `Set.insert` restituisce `Bool`; `Set.union` e `Set.intersection` dereferenziano automaticamente gli elementi cercati passati come riferimento CBGR. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — costruttori, query su riferimenti in prestito, algebra dei conteggi e conservazione interrotta passano nell'interprete. L'inserimento duplicato nativo con una chiave affine può segnalare un conteggio errato. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — la copertura nell'interprete include `get`, `get_mut` attraverso il wrap-around, `contains`, `clear` + riempimento, `with_capacity`, casi limite singleton, `push_front` ripetuti, svuotamento completo con riempimento e `push`/`pop` alternati. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — costruzione, `push_pop` e `replace` in ogni variante, `try_push`, singleton, inserimento in entrambi gli ordini, duplicati, conversioni in lista, `clear` e svuotamento in blocco sono coperti mediante funzioni di accesso indicizzate sicure. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — l'interprete esercita inserimento, ricerca mutabile, rimozione, divisioni della radice, fusioni e ordinamento di chiavi definite dall'utente attraverso suite unit, property, integration e regression. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — accesso in prestito, ricerca per chiave, ordinamento stabile di elementi affini, blocchi successivi e il primo risultato degli iteratori a finestra e di suddivisione sono coperti nell'interprete. [Utilità per slice](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — le suite unit, property, integration e regression passano con `--interp`, coprendo limitazione della capacità, aggiornamenti della recenza, espulsione, collisioni, statistiche e valori sostitutivi di proprietà. [Cache](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — prestito di valori attivi, scadenza della deadline, epurazione ed espulsione per capacità passano sotto l'interprete nelle suite unit, property, integration e regression. [Cache](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — costruttori, appartenenza, contatori, reset, `BloomFilter.try_new` e le varianti di errore sono coperti.  |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — i costruttori, le costanti di precisione, la variante di errore e il caso di discrepanza di precisione in `merge` sono tutti coperti.  |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — la costruzione e l'algebra degli errori sono coperte.  |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) copre riempimento, sostituzione uniforme, proprietà, reset e il limite del conteggio dello stream sotto l'interprete. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — la superficie dell'anello vuoto (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) è coperta; l'integrazione di `add_node` non è coperta nella suite di conformità. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — vertici isolati, archi paralleli, auto-anelli ed elenchi di archi in prestito sono coperti nell'interprete. [Collezioni per grafi](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — costruzione di `Edge<V, L>` orientato, accesso ai campi, `Clone` e l'alias non etichettato `UEdge<V>` sono coperti sotto l'interprete. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — le suite unit, property, integration e regression passano sotto l'interprete coprendo le varianti di `AliasError` e i metadati del campionatore. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Collezioni per grafi](#graph-collections) descrive ordine delle dipendenze, collisioni, archi duplicati, cicli e attraversamento con consumo coperti sotto l'interprete. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — ricerca esatta, enumerazione per prefisso, chiavi vuote e proprietà di valori affini sono coperti nell'interprete. [Trie di byte](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — foreste di insiemi disgiunti dense (`UnionFindInt`) e generiche (`UnionFind<T>`) con compressione del cammino e gestione delle collisioni sono coperte sotto l'interprete. [Unione di insiemi disgiunti](#unionfindint-and-unionfind-disjoint-set-union) |

### Trie di byte {#byte-trie}

`Trie<V>` accetta slice di byte arbitrarie, inclusa la chiave vuota. `insert`
restituisce il valore precedente in caso di corrispondenza esatta. `remove` trasferisce tale valore
al chiamante e mantiene raggiungibili le chiavi più lunghe. Entrambe le operazioni accettano
valori non `Clone`. `contains` verifica soltanto l'esistenza di una chiave esatta.

`get`, `longest_prefix` ed `entries_with_prefix` restituiscono copie di proprietà e
richiedono `V: Clone`. La ricerca del prefisso più lungo può restituire la chiave vuota come
ripiego. L'enumerazione per prefisso restituisce le chiavi complete in ordine non specificato e
attraversa in modo iterativo i rami profondi.

Su macOS arm64, l'inserimento, l'enumerazione e la rimozione di una chiave da 2048 byte supportata da lista
funzionano nel codice nativo. Una ricerca del prefisso più lungo dopo aver popolato diverse
chiavi correlate può causare un fault. Il compilatore nativo può anche rifiutare chiavi ad array fisso
durante la conversione in slice di byte.

### Collezioni per grafi {#graph-collections}

#### Vocabolario degli archi (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` definisce i tipi condivisi per archi orientati usati sia da `core.collections.adjacency_list` sia da `core.math.graph`. Montare direttamente tramite `mount core.collections.graph.{Edge, UEdge};` (non riesportato in `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // arco orientato non etichettato
```

`Edge<V, L>` implementa `Clone` quando `V: Clone` e `L: Clone`.

#### `AdjacencyList<V, L>` e `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` preserva l'ordine di inserimento dei vertici. `add_edge` registra
entrambi gli estremi, preserva gli archi paralleli nel loro ordine di inserimento e sposta
l'etichetta nell'arco. Per un vertice isolato, `out_edges_ref(&v)` restituisce
`Some` con una lista vuota. Un vertice sconosciuto produce `None`. Gli elenchi di archi restano
presi in prestito dal grafo.

`TopoGraph<N>` memorizza una sola volta ciascun nodo distinto. I nodi implementano `Hash + Eq`.
Quando gli hash coincidono, il grafo confronta le chiavi per uguaglianza. Gli archi ripetuti
contano come un unico prerequisito. Ciascuna ondata di nodi pronti segue l'ordine di inserimento
dei vertici. Un ciclo restituisce `TopoError.Cycle` con etichette quali `"node 0"` per
le posizioni di inserimento in base zero dei nodi irrisolti, inclusi i nodi
i cui prerequisiti dipendono da un ciclo.

`toposort()` restituisce copie di proprietà e richiede `N: Clone`.
`append_sorted(&mut output)` consuma il grafo e sposta i valori originali
dopo il prefisso già presente in output. Un ciclo lascia l'intero output invariato.

Su macOS, un client nativo che verifica le etichette di archi paralleli e un altro che
ordina chiavi record con hash uguali possono restituire risultati diversi rispetto
all'interprete.

### Strutture dati principali {#core-data-structures}

| File | Contenuto |
|---|---|
| `list.vr` | `List<T>` + adattatori (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (bag hash con molteplicità strettamente positive) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, iteratori di intervallo |
| `slice.vr` | utilità per slice — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | vocabolario per archi di grafo — `Edge<V, L>`, `UEdge<V>` |

### Cache + sketch probabilistici {#caches-probabilistic-sketches}

| File | Contenuto |
|---|---|
| `lru.vr` | `LruCache<K,V>` — LRU pura limitata per capacità |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL per singola entry |
| `bloom.vr` | `BloomFilter` — insieme probabilistico «X è presente?» |
| `hyperloglog.vr` | `HyperLogLog` — cardinalità «quanti distinti?» |
| `count_min.vr` | `CountMinSketch` — frequenza «quante volte è stato visto X?» |
| `reservoir.vr` | `Reservoir<T>` — campionamento uniforme in streaming con Algoritmo R |
| `consistent_hash.vr` | `ConsistentHashRing` — distribuzione compatibile con Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — metodo alias di Walker per campionamento pesato in O(1) |

Ogni collezione dichiara i protocolli disponibili per i propri tipi di elemento.
Ad esempio, `List<T>` implementa `IntoIterator` e `list.iter()` restituisce
un `ListIter<T>` che implementa sia `Iterator` sia `IntoIterator`. Ogni
iteratore di collezione in `core.collections` — inclusi `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>` e `MultisetDistinctIter<T>` — implementa `IntoIterator`,
quindi qualsiasi iteratore restituito da `.iter()`, `.into_iter()` o `.values_mut()` funziona
direttamente nei cicli `for`. Un `Set<T>` richiede
`T: Hash + Eq` per l'iterazione. Le sezioni delle collezioni riportano i vincoli per
clonazione, confronto e hashing. Collezioni uguali devono produrre lo stesso
hash anche quando i rispettivi ordini di inserimento differiscono, se la loro uguaglianza ignora
l'ordine di inserimento.

---

## `List<T>` — array dinamico {#list-dynamic-array}

### Memoria di proprietà ed elementi in prestito {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` e `Deque<T>` possiedono la propria memoria di supporto.
I loro puntatori di allocazione non fanno di per sé sì che un risultato di proprietà
prenda in prestito le variabili locali del chiamante. Il compilatore distingue tale
memoria dai riferimenti portati dai tipi effettivi di elemento, chiave o valore:
restituire `List<Int>` differisce dal restituire `List<&Int>` i cui elementi
prendono ancora in prestito altri valori. I record annidati e gli alias di tipo preservano questa
distinzione.

Possedere l'allocazione non estende il tempo di vita di una vista su di essa.
Una callback che restituisce un riferimento in una collezione deve mantenere il
tempo di vita della collezione, e una collezione di riferimenti non può sopravvivere ai propri
referenti. Le stesse regole valgono quando le dichiarazioni provengono da un cog
compilato. Un tipo utente con lo stesso nome breve non eredita il contratto di memoria
di una collezione standard.

### Operazioni {#operations}

L'inserimento o la rimozione alla fine richiede tempo O(1) ammortizzato. L'indicizzazione richiede
O(1). L'inserimento nel mezzo richiede O(n) perché gli elementi successivi si spostano.

| Operazione | Requisiti sugli elementi | Risultato |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formatta ogni elemento e inserisce il separatore tra elementi adiacenti. Una lista vuota produce testo vuoto. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Somma gli elementi clonati da sinistra a destra, partendo da `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Moltiplica gli elementi clonati da sinistra a destra, partendo da `T.one()`. |
| `rows.flatten()` | `List<List<T>>` con `T: Clone` | Restituisce una nuova `List<T>` contenente gli elementi clonati di ciascuna riga in ordine. Le righe vuote non contribuiscono alcun elemento. |

### Costruzione {#construction}

| Operazione | Risultato |
| --- | --- |
| `List.new()` | Una lista vuota. Un'annotazione `List<T>` circostante può fornire il tipo dell'elemento. |
| `List.with_capacity(n)` | Una lista vuota con spazio per gli elementi richiesti. Il fallimento dell'allocazione genera un panic. |
| `List<T>.try_with_capacity(n)` | Un `Result<List<T>, AllocError>`. Una capacità negativa produce `AllocError.CapacityOverflow`. |
| `List.from(array)` | Trasferisce gli elementi di un array di proprietà in una lista nell'ordine sorgente. |
| `List.from_slice(slice)` | Clona gli elementi di una slice in prestito in una lista. |

Un array contenente valori affini viene consumato da `List.from`. Usare
`List.from_slice(&values[..])` per clonare gli elementi e mantenere l'array originale.
Una lista può anche portare riferimenti esclusivi indipendenti ai loro valori originali.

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

Una prenotazione riuscita lascia invariata la lunghezza. Se una lista memorizza
riferimenti, l'espansione del suo buffer ne preserva i referenti. Un prestito di uno
slot di elemento deve terminare prima di un'operazione che può rilocare il buffer.
Il costruttore specializzato può apparire direttamente in un'espressione `match`,
anche quando il tipo dell'elemento è un riferimento.

`[1, 2, 3]` costruisce un letterale array. `[0; 10]` ripete il suo elemento dieci volte.
La costruzione tramite letterale array utilizza la dichiarazione canonica della collezione e
la sua operazione di costruzione supportata. Un tipo utente chiamato `List`, argomenti
di tipo generici o un solo marcatore `ArrayCoercible` non concedono tale
operazione.

Una funzione o chiusura che restituisce `List<T>` può copiare un array numerico impacchettato
prodotto direttamente in una nuova lista che supporta la crescita. Questa conversione
presenta [limiti specifici al confine di ritorno](../language/types.md#returning-an-array-as-a-list);
non si applica a ogni espressione di tipo array o argomento di funzione.

### Capacità e dimensione {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` e `Deque.len()` possono essere chiamati da una `pure fn`, anche quando il contenitore ospita elementi affini. Entrambi prendono in prestito il contenitore e ne lasciano attivi gli elementi.

### Accesso {#access}

| Operazione | Risultato | Fuori limite o vuoto |
|---|---|---|
| `xs[i]` | Elemento all'indice `i` | Va in panic |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Usare una funzione di accesso mutabile per modificare un elemento sul posto. Una ricerca riuscita conferisce
al chiamante accesso esclusivo a quello slot. La lista può crescere o spostarsi di nuovo
dopo l'ultimo utilizzo del prestito. Anche gli indici negativi restituiscono `None`.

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

### Puntatori grezzi {#raw-pointers}

`xs.as_ptr()` restituisce `*const T`. Con accesso esclusivo, `xs.as_mut_ptr()` restituisce `*mut T`. Mantenere vivo il proprietario e stabile l'allocazione mentre si usa un puntatore. L'intervallo inizializzato contiene `xs.len()` elementi. Una lista con capacità zero può restituire un puntatore nullo.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` e i letterali con destinazione dichiarata `List<Byte>` memorizzano byte consecutivi. Il codice generico ottiene lo stesso layout quando il tipo dell'elemento si risolve in `Byte`. Queste liste possono fornire un intervallo di byte grezzo a una funzione esterna.

Una lista fornita da un host o caricata da bytecode può contenere ogni byte in uno slot di valore più ampio. Entrambi i metodi puntatore verificano il passo (stride) prima di emettere un intervallo multi-elemento. Indicizzazione, iterazione e slice in prestito funzionano anche con questi slot più ampi. Per ottenere byte consecutivi da una tale lista, creare un contenitore impacchettato di proprietà e copiare gli elementi.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Per le allocazioni `List<Int>` e `Deque<Int>` supportate da Value-slot, letture
e scritture grezze a 8 byte (`ptr_read`, `ptr_write`) tramite `as_ptr()` e `as_mut_ptr()`
tracciano la memoria heap esportata tra Livello 0 e Livello 1 in modo che la rappresentazione
Value-slot di Verum venga decodificata e codificata coerentemente e revocata prima che la
memoria di supporto venga liberata. Le allocazioni grezze, `List<Byte>` impacchettato e i buffer esterni
mantengono la semantica a parola macchina semplice; le API esterne richiedono comunque il proprio
layout scalare o di record esplicito.

### Mutazione {#mutation}

| | |
|---|---|
| `xs.push(value)` | Aggiunge un elemento in coda. |
| `xs.try_push(value) -> Result<(), AllocError>` | In caso di fallimento dell'espansione restituisce l'errore dell'allocatore e mantiene gli elementi e la capacità esistenti. Il valore rifiutato viene scartato (dropped). |
| `xs.pop() -> Maybe<T>` | Estrae l'ultimo elemento. |
| `xs.pop_front() -> Maybe<T>` | Estrae il primo elemento. Una lista vuota restituisce `None`. |
| `xs.append(&mut other)` | Sposta tutti gli elementi alla fine in ordine. La lista svuotata mantiene la propria capacità. |
| `xs.split_off(at) -> List<T>` | Sposta il suffisso a partire da `at` in una nuova lista. |
| `xs.extract_if(predicate) -> List<T>` | Sposta gli elementi corrispondenti in una nuova lista. Entrambe le liste preservano il loro ordine originale. Se il predicato va in panic, la lista sorgente conserva tutti i suoi elementi. |
| `xs.insert(index, value)` | Sposta il valore nella lista e fa scorrere gli elementi successivi di una posizione a destra. |
| `xs.remove(index) -> T` | Estrae l'elemento memorizzato e fa scorrere a sinistra gli elementi successivi. I riferimenti portati dal valore restituito prendono ancora in prestito i referenti originali. |
| `xs.swap_remove(index) -> T` | Estrae l'elemento all'indice `index` e colma il vuoto con l'ultimo elemento in tempo O(1). |
| `xs.swap(i, j)` | Scambia due elementi sul posto. Indici uguali lasciano la lista invariata. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | estende da un iteratore |
| `xs.retain(\|x\| pred(x))` | mantiene solo gli elementi corrispondenti |
| `xs.dedup()` | rimuove i duplicati consecutivi (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`, più veloce, non stabile |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Prende in prestito il valore (`&T`) e lo clona una volta per elemento. Richiede `T: Clone`. |
| `xs.fill_with(\|\| make())` | Chiama il generatore una volta per elemento. Una lista vuota effettua zero chiamate. |
| `xs.resize(new_len, value)` | `T: Clone` |

Sia `swap` sia `swap_remove` vanno in panic su un indice fuori dai limiti. Il loro
ricevitore `@noescape &mut self` limita il prestito esclusivo della lista alla
chiamata. Se si rimuove un elemento da una `List<&Int>`, il riferimento
restituito prende ancora in prestito l'intero originale.

### Slicing {#slicing}

```verum
xs[a..b]              // va in panic su intervallo OOB
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Per `T: Clone`, `xs.take(n)`, `xs.skip(n)` e `xs.slice(start, end)`
restituiscono ciascuno una `List<T>` di proprietà indipendente. Chiamano `clone()`
sull'elemento una volta per posizione selezionata, nell'ordine sorgente. Un risultato vuoto non chiama alcun
metodo sugli elementi. I due estremi di `slice` vengono limitati (clamped) alla lista e
la fine è esclusiva.

### Iterazione {#iteration}

```verum
xs.iter()                 // ListIter<T>      lazy, Item = &T
xs.iter_mut()             // ListIterMut<T>   lazy, Item = &mut T
xs.into_iter()            // IntoList<T>      lazy, Item = T; consuma xs
xs.drain(start, end)      // Drain<T> possiede l'intervallo rimosso, Item = T

xs.chunks(n)              // List<List<T>>    MATERIALIZZATO
xs.chunks_exact(n)        // List<List<T>>    MATERIALIZZATO, resto SCARTATO
xs.chunks_exact_remainder(n)  // List<T>      la parte scartata da chunks_exact
xs.windows(n)             // List<List<T>>    MATERIALIZZATO
xs.enumerate()            // List<(Int, T)>   MATERIALIZZATO
```

Un iteratore di lista con proprietà sposta i propri elementi. Per una `List<(Int, &Int)>`, ciascuna coppia mantiene il proprio riferimento all'intero originale. Raccogliere queste coppie preserva entrambi i riferimenti nel loro ordine originale.

:::caution{title="Alcuni di questi restituiscono indirizzi heap invece di elementi"}
Verificato al Livello 0 su `[1, 2, 3, 4]`, e la suddivisione non si trova
dove ci si aspetterebbe:

| Risponde correttamente | Risponde con puntatori o peggio |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` sta leggendo una stringa non correlata dall'heap. Le
lunghezze e i separatori sono giusti ovunque, ed è ciò che rende
questo difetto insidioso in un test rapido: solo gli ELEMENTI sono errati.

**Perché la suddivisione cade dov'è.** Sebbene `List<T>` dichiari `{ len: Int, cap: Int, ptr: *mut T }`, i corpi stdlib VBC di Livello 0 che indicizzano direttamente a partire dal campo puntatore grezzo possono comunque risolvere in modo errato gli elementi, mentre i metodi che rispondono correttamente vengono intercettati nativamente dall'interprete per cui i loro corpi non vengono mai eseguiti. Esistono 41 intercettazioni di questo tipo contro 96 metodi che toccano il puntatore.

Finché il problema non sarà risolto, preferire le forme intercettate sopra e verificare
qualsiasi metodo che restituisce liste su cui si fa affidamento stampandolo una volta.
:::

`xs.drain(start, end)` rimuove immediatamente l'intervallo semiaperto. La lista
può essere usata mentre i suoi elementi rimossi vengono consumati da entrambi gli estremi.
L'eliminazione (drop) dell'iteratore rilascia una sola volta ciascun elemento rimanente. Entrambi gli estremi
devono soddisfare `0 <= start <= end <= xs.len()`. Un intervallo vuoto lascia la
lista intatta.

**Il gruppo inferiore alloca.** `List` non implementa `Iterator` —
`chunks`, `windows` ed `enumerate` sono metodi su `List` stessa e ciascuno
costruisce l'intero risultato prima di restituirlo, quindi `xs.chunks(n)` su una
lista di un milione di elementi alloca l'equivalente di un milione di elementi in blocchi
a prescindere dal fatto che vengano consumati tutti. Le forme lazy esistono e sono raggiungibili
tramite `iter()`, che implementa `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — lazy
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — lazy
xs.iter().enumerate()     // lazy
```

### Ricerca {#searching}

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

### Conversione {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // clona in una nuova List
```

### Esempio {#example}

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

### Insidia — `swap_remove` distrugge l'ordine {#pitfall-swapremove-destroys-order}

`swap_remove(i)` è O(1) perché effettua lo scambio con l'ultimo elemento. Se
l'ordine conta, usare `remove(i)` (O(n)).

---

## `Map<K, V>` — mappa hash {#map-hash-map}

Mappa hash con `K: Hash + Eq`. L'[implementazione sorgente](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
utilizza il probing Robin Hood; l'interprete utilizza una rappresentazione a runtime separata. Vedere
[Supporto di Map](#map-support) per le limitazioni API che ne derivano.

Due mappe risultano uguali quando contengono le stesse chiavi e ciascun valore
corrispondente risulta uguale, indipendentemente dall'ordine di inserimento. `V: PartialEq` supporta
il confronto. `V: Eq` conferisce inoltre alla mappa l'uguaglianza riflessiva. Chiavi e
valori possono partecipare senza implementare `Debug`.

Le firme e le forme di chiamata in questa sezione sono estratti di riferimento,
non programmi autonomi. Per un esempio completo di ricerca, vedere il
[ricettario delle collezioni](/it/docs/cookbook/collections#map-values-and-mutable-access).

### Costruzione {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Dimensione {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Accesso {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // va in panic se assente
```

`get` accetta la chiave per valore e restituisce `V` dentro `Maybe`; non
restituisce un riferimento allo slot del valore nella mappa. Ciò non promette una
copia profonda: i valori che contengono riferimenti possono comunque creare alias verso altri oggetti.
`get_mut` prende in prestito la chiave e, quando presente, restituisce un riferimento mutabile
al valore memorizzato. Sostituire `*value` attraverso tale riferimento aggiorna
la mappa originale.

Mantenere viva la mappa e terminare il prestito restituito prima di inserire,
rimuovere o svuotare voci, prenotare capacità, ridurre la dimensione o altrimenti
ricostruirne la tabella. Queste operazioni possono rimuovere o rilocare slot.
Modificare il valore memorizzato tramite `&mut V` non consente una modifica
concorrente della struttura della mappa. Questo è un requisito di validità; non
afferma che ogni uso di un riferimento obsoleto venga rilevato.

### Mutazione {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // restituisce il vecchio valore, se presente
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter produce (K, V)
```

Con `m.insert_if_absent(key, value)`, una chiave vacante restituisce `Result.Ok` con un riferimento mutabile al valore appena memorizzato. Una chiave duplicata preserva la chiave e il valore memorizzati. In questo caso `Result.Err` restituisce al chiamante il valore fornito. Terminare il prestito mutabile prima di rimuovere voci o prenotare capacità.

### Supporto di Map {#map-support}

Controlli mirati nell'interprete coprono chiavi presenti e assenti, sostituzione scalare
tramite `get_mut` e mutazione all'interno di valori variante annidati. Una `get`
successiva osserva la voce modificata. Ciò non stabilisce un supporto completo per `Map`.

I metodi nel sorgente e la rappresentazione a runtime non condividono un unico
layout di entry: il sorgente usa slot contenenti chiave, valore, hash e distanza
di probing, mentre l'interprete memorizza coppie chiave/valore.

L'API Entry e altri metodi che accedono al layout del sorgente, inclusi
`get_key_value` e `remove_entry`, rimangono incompleti. I fallimenti non sono
limitati alle mappe vuote. Una `get` riuscita non dimostra che questi
metodi possano leggere correttamente la stessa tabella. Anche gli helper degli iteratori e la copia delle mappe
presentano limitazioni distinte elencate in [difetti aperti](#open-defects-in-collections).

Usare `get` o `get_or` seguito da `insert` per il codice insert-or-update;
il [ricettario](../cookbook/collections.md#the-entry-api) mostra questo schema.
Questi risultati dell'interprete non stabiliscono il supporto AOT nativo, il supporto generale
dell'API Entry o l'applicazione di ogni regola di invalidazione dei prestiti.

### API Entry — inserimento o aggiornamento senza doppia ricerca {#entry-api-insert-or-update-without-double-lookup}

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

// Solo su Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // restituisce il vecchio
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Iterazione {#iteration-1}

| Metodo | Iteratore | Elemento |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; consuma la mappa |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; consuma le voci |

Ogni chiamata a `next()` su un drain di mappa sposta una chiave e un valore occupati al chiamante. L'eliminazione anticipata del drain rilascia le voci rimanenti. La mappa vuota mantiene la propria capacità per inserimenti successivi.

`keys()` e `values()` restituiscono iteratori. Chiamare `next()` per farli avanzare;
l'esaurimento restituisce `Maybe.None`. `keys_list()` e `values_list()` raccolgono
valori di proprietà in liste e richiedono `Clone` per il tipo di elemento corrispondente.
Per un iteratore di chiavi o valori, `len()` conta le voci ancora disponibili.
Una chiamata `next()` riuscita riduce questo conteggio di uno. Un iteratore su una mappa vuota
ha lunghezza zero.
Queste operazioni dispongono di copertura nell'interprete per mappe popolate e vuote.

L'interprete legge entrambi i campi sul posto e calcola 76 in questo esempio.
Su macOS il programma nativo termina con un errore di segmentazione (segmentation fault).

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

**L'ordine di iterazione NON È SPECIFICATO.** `Map` è a indirizzamento aperto con
tombstone e `resize` sposta le voci, per cui l'ordine è funzione degli
hash e della storia degli inserimenti — ad esempio, inserire
`zebra, apple, mango, kiwi` e iterare le chiavi può produrre
`mango kiwi apple zebra`. Nulla in `core/collections/map.vr` promette
altrimenti, e l'implementazione di `Hash` qui sotto è deliberatamente indipendente dall'ordine
per lo stesso motivo. Ordinare le chiavi quando serve un ordine e non
confrontare mai l'iterazione di una `Map` con un letterale in un test.

L'iterazione condivisa mantiene la proprietà nella mappa. Chiavi e valori affini possono essere
ispezionati attraverso i riferimenti restituiti, anche quando più chiavi condividono uno stesso
hash. `into_iter()` trasferisce la proprietà di ciascuna chiave e valore al chiamante.

`iter_mut()` prende in prestito la mappa in modo esclusivo e produce una chiave condivisa e un valore
mutabile. Una scrittura attraverso il valore restituito modifica la voce vista da `get()`.
`values_mut()` produce il solo valore mutabile. Mantenere viva la mappa finché il suo
iteratore e le sue voci in prestito non sono terminati. `drain()` rimuove le voci
e produce coppie di proprietà.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Bozze dell'API Entry {#entry-api-sketches}

Queste bozze di riferimento descrivono l'API Entry dichiarata e conservano la
[limitazione dell'interprete](#map-support) sopra indicata.

```verum
// conteggio parole
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// raggruppamento per chiave
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// inserimento o aggiornamento
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Insidia — mutazione durante l'iterazione {#pitfall-mutating-while-iterating}

Non inserire, rimuovere, svuotare o ridimensionare la mappa mentre il suo iteratore è in
uso. Raccogliere le modifiche e applicarle dopo l'iterazione, oppure usare `retain`.

---

## `Set<T>` — insieme hash {#set-hash-set}

`T: Hash + Eq`.

### Costruzione {#construction-2}

| Costruttore | Risultato |
|---|---|
| `Set.new()` | Un insieme vuoto |
| `Set.with_capacity(cap)` | Un insieme vuoto con spazio per almeno `cap` elementi |
| `Set.from(values)` | Un insieme contenente i valori distinti dell'array |

### Dimensione e accesso {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // restituisce il valore memorizzato
```

`s.iter()` prende in prestito l'insieme e ha tipo di elemento `&T`. Sia `s.into_iter()`
sia `s.drain()` producono elementi di proprietà. Inserire un duplicato restituisce `false`
e preserva la chiave memorizzata. Clonare un insieme i cui elementi implementano `Clone`
produce un insieme indipendente. Su macOS, i programmi nativi che creano e
copiano un `Set<Text>` o memorizzano chiavi con un distruttore personalizzato possono terminare
durante l'esecuzione.

Un drain di insieme salta le chiavi rimosse. Dopo l'esaurimento, ulteriori chiamate a `next()` restituiscono `Maybe.None`.

`find(predicate)` restituisce `Maybe.Some` con la prima chiave corrispondente nell'ordine di attraversamento, oppure `Maybe.None` quando il predicato non corrisponde ad alcuna chiave. Il riferimento restituito prende in prestito la chiave memorizzata dall'insieme.

### Mutazione {#mutation-2}

```verum
s.insert(value) -> Bool        // true se era nuovo
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // rimuove + restituisce il valore memorizzato
s.replace(value) -> Maybe<T>   // sostituisce se presente
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` inserisce una chiave mancante e restituisce `Maybe.None`. Per una chiave uguale, l'insieme memorizza la chiave in ingresso e restituisce la chiave precedente in `Maybe.Some`.
`into_list()` consuma l'insieme e restituisce le sue chiavi in ordine non specificato. La lista mantiene la proprietà di ogni chiave memorizzata.
Entrambe le operazioni accettano chiavi affini che implementano `Hash` ed `Eq`.

### Algebra degli insiemi {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — un NUOVO insieme, non un iteratore
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Tutti e quattro restituiscono direttamente un `Set<T>`**, costruito in modo eager — `union` clona
`self` e inserisce gli elementi dell'altro lato. Non sono viste lazy,
non c'è nulla su cui chiamare `.collect()` e `Set<T>` non ha `.copied()`. Ciascuno
richiede pertanto `T: Clone`.

`a.extend_from_set(&b)` aggiunge chiavi e preserva il rappresentante in `a` quando gli insiemi contengono chiavi uguali. `a.remove_from_set(&b)` rimuove le chiavi comuni. `a.symmetric_difference_update(&b)` rimuove le chiavi comuni e aggiunge le chiavi presenti solo in `b`. Ciascun aggiornamento prende in prestito l'insieme sorgente per la durata della chiamata.

L'intersezione sul posto `a.retain_from_set(&b)` rimuove ogni chiave di `a` che non abbia una chiave uguale in `b`. Ciascuna chiave superstite mantiene il suo valore originale nell'insieme ricevente. Questa operazione accetta anche chiavi affini.

### Esempio {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Implementazioni dei protocolli {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // indipendente dall'ordine
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Inoltre gli operatori insiemistici su &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// e in-place BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Le implementazioni di `Eq` e `Hash` sono indipendenti dall'ordine — due insiemi con gli
stessi elementi ma diverso ordine di inserimento risultano uguali e producono
lo stesso hash. L'implementazione delega alla `Map<T, ()>` sottostante,
cosicché la semantica insiemistica discende gratuitamente dalle invarianti
indipendenti dall'ordine della mappa.

---

## `Multiset<T>` — bag hash con molteplicità {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Generalizzazione di `Set<T>`: ogni elemento porta
una **molteplicità** intera ≥ 1. Inserire un valore già presente →
la molteplicità aumenta; rimuovere → diminuisce; raggiungere zero espelle
la voce.

Supportato da `Map<T, Int>` esattamente come `Set<T>` è supportato da
`Map<T, ()>` — stesso hashing Robin-Hood, stesse operazioni per elemento in
O(1) ammortizzato.

### Due dimensioni distinte {#two-distinct-sizes}

I multiset hanno due nozioni naturali di «dimensione», entrambe esposte:

| Metodo | Restituisce | Costo |
|---|---|---|
| `distinct_len()` | numero di elementi unici (= \|supporto\|) | O(1) |
| `cardinality()` | somma delle molteplicità (Σ conteggi) | O(1) — memorizzato in cache |

Il deprecato `len()` **non** è fornito per imporre la scelta —
`Set.len()` ha una sola risposta, `Multiset.len()` ne avrebbe due; costringere
il chiamante a scegliere previene bug silenziosi sulla dimensione errata.

### Costruzione {#construction-3}

| Costruttore | Comportamento |
|---|---|
| `Multiset.new()` | Crea un bag vuoto. |
| `Multiset.with_capacity(cap)` | Prealloca i bucket per le chiavi distinte. |
| `Multiset.try_with_capacity(cap)` | Restituisce il bag o un `AllocError`. Un overflow di capacità mantiene la dimensione richiesta. |
| `Multiset.from(values)` | Accetta un array di chiavi e conta ciascuna occorrenza. |
| `Multiset.from_counts(pairs)` | Accetta un array di coppie chiave e conteggio. I conteggi positivi si sommano. I conteggi zero e negativi non contribuiscono nulla. |

Entrambi i costruttori su array acquisiscono la proprietà delle proprie chiavi. Le chiavi richiedono `Hash + Eq`. Anche le ricerche e le rimozioni in prestito funzionano per chiavi prive di un'implementazione di `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Accesso {#access-2}

```verum
m.distinct_len() -> Int        // |supporto|
m.cardinality()  -> Int        // Σ molteplicità
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // molteplicità di v (0 se assente)
m.contains(&v) -> Bool         // count(v) > 0
```

### Mutazione {#mutation-3}

```verum
m.insert(value)            -> Int      // restituisce la nuova molteplicità
m.insert_n(value, n)       -> Int      // incrementa di n; n ≤ 0 non ha effetto
m.remove(&value)           -> Int      // decrementa di 1; satura a 0
m.remove_n(&value, n)      -> Int      // decrementa di n; satura
m.remove_all(&value)       -> Int      // espelle completamente; restituisce il conteggio espulso
m.clear()
m.retain(|v, count| pred(v, count))    // mantiene coerente `cardinality`
```

Le controparti fallibili (`try_insert`, `try_insert_n`, `try_reserve`)
restituiscono `Result<_, AllocError>` invece di andare in panic durante l'espansione.

### Operazioni algebriche {#algebraic-operations}

Algebra standard dei multiset (Knuth TAOCP §4.6.3) su (ℕ, +, max, min):

| Op | Semantica per elemento | Notazione |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (somma disgiunta di multiset) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` seguono le definizioni dei multiset
(molteplicità per ogni elemento ≤, ≥, nessun supporto condiviso rispettivamente).

### Iterazione {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distinti + molteplicità
m.distinct_iter()              // Iterator<&T>                  — solo distinti
m.to_list()       -> List<T>   // espande per molteplicità (voci pari a cardinality)
m.to_count_list() -> List<(T, Int)>   // (elemento, conteggio) senza espansione
```

Entrambi i cursori prestano le chiavi memorizzate. Creare un altro bag di proprietà con i metodi algebrici oppure espanderne il contenuto con `to_list` o `to_count_list` richiede `T: Clone`.

Se un predicato di `retain` solleva un'eccezione/panic, le voci già rifiutate restano rimosse. Il bag mantiene la molteplicità totale corretta delle chiavi superstiti.

Su macOS, aggiungere tre occorrenze di una chiave affine già presente due volte può restituire una molteplicità errata in un eseguibile nativo. L'interprete restituisce cinque.

### Statistiche {#statistics}

```verum
m.mode() -> Maybe<&T>          // elemento con la molteplicità maggiore (parità risolte arbitrariamente)
```

### Quando scegliere Multiset rispetto a Set {#when-to-choose-multiset-vs-set}

* **Set** — sola identità / appartenenza; «x è presente?».
* **Multiset** — conteggio delle frequenze; «quante volte è comparso x?». Aggregazioni statistiche, deduplicazione con conteggi, semantica bag MVCC, strutture simplicial-multiset, multiset di sub-holon frattali.

### Implementazioni dei protocolli {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // ogni elemento ha la stessa molteplicità
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

L'uguaglianza tra multiset è strutturale — stesso supporto, stessa molteplicità
per elemento. Due multiset con gli stessi elementi ma diverso ordine di
inserimento risultano uguali.

---

## `Deque<T>` — coda a doppia estremità {#deque-double-ended-queue}

Buffer circolare. Inserimento/rimozione O(1) ad entrambe le estremità.

| Costruttore | Comportamento |
|---|---|
| `Deque.new()` | Crea una coda doppia vuota. |
| `Deque.with_capacity(cap)` | Prealloca spazio per almeno `cap` elementi (va in panic se l'allocazione fallisce). |
| `Deque.try_with_capacity(cap)` | Preallocazione fallibile che restituisce `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Sposta gli elementi da una `List<T>` di proprietà (`From<List<T>>`). |
| `Deque.from_list(&list)` | Clona gli elementi da una `List<T>` in prestito (`T: Clone`). |
| `Deque.from_iter(iter)` | Costruisce una coda doppia consumando qualsiasi `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Helper di comodo (riesportato in `core.collections`) che clona da una slice (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = fronte
q[i]                      // va in panic se OOB
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` implementa `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` e `Length`.

Usare come FIFO (`push_back` + `pop_front`) o LIFO (`push_back` + `pop_back`).

La rimozione di un elemento dal fronte di una `Deque<&Int>` restituisce il
riferimento memorizzato. Tale riferimento può sopravvivere alla deque quando il suo referente lo fa.
Restituire un riferimento a un intero locale che è stato inserito nella coda viene rifiutato.

`Deque.from_iter(cursor)` consuma il cursore e accoda ciascun elemento nell'ordine
restituito da `next()`. Una deque può conservare i riferimenti che il cursore deteneva verso valori
esterni. Un riferimento dentro il cursore consumato sopravviverebbe alla propria memoria e viene
rifiutato.

`q.split_off(at)` sposta il suffisso in una nuova deque nel suo ordine originale.
I primi `at` elementi rimangono in `q`. La suddivisione supporta elementi affini e
va in panic se `at` è negativo o supera `q.len()`.

`q.truncate(n)` rilascia gli elementi in eccesso dal fondo e mantiene la capacità
allocata. Una lunghezza negativa svuota la deque.

`q.resize(n, &value)` chiama `value.clone()` una volta per elemento aggiunto. Il restringimento
rilascia elementi dal fondo. `q.intersperse(&separator)` clona gli elementi
in una nuova deque e inserisce un clone del separatore tra ciascuna coppia.
Un clone può conservare un riferimento alla sua sorgente, quindi l'esemplare preso in prestito deve
sopravvivere a qualsiasi riferimento di questo tipo nel risultato.

`q.fold(seed, step)` visita gli elementi dal fronte al fondo. Ogni chiamata a `step`
prende l'accumulatore precedente per valore e prende in prestito l'elemento corrente.
Una deque vuota restituisce il seme (`seed`). I riferimenti portati dal seme, presi in prestito
da un elemento o catturati dalla callback conservano i rispettivi tempi di vita originali.

`q.is_sorted()` confronta elementi adiacenti in ordine logico. La funzione di confronto
passata a `is_sorted_by` e la funzione di chiave passata a
`is_sorted_by_key` prendono in prestito gli elementi originali. Queste operazioni funzionano anche
con elementi affini.

`q.extract_if(predicate)` visita ciascun elemento dal fronte al fondo. Sposta gli
elementi corrispondenti in una lista e mantiene gli altri nella deque. Entrambe conservano
il loro ordine originale. Se il predicato solleva un'eccezione/panic, ogni elemento rimane nel suo
slot originale.

`q.dedup()` mantiene il primo elemento in ciascuna sequenza di valori uguali e restituisce
il numero rimosso. `dedup_by` fornisce il test di uguaglianza e `dedup_by_key`
confronta le chiavi dell'ultimo elemento conservato e dell'elemento corrente.
Se una funzione di confronto o di chiave solleva un'eccezione/panic, la deque conserva tutti i suoi elementi
originali in ordine.

---

## `BinaryHeap<T>` / `MinHeap<T>` — coda di priorità {#binaryheap-minheap-priority-queue}

Max-heap: `BinaryHeap<T>`. Min-heap: `MinHeap<T>`. `T: Ord`.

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
BinaryHeap.from_list(list)   // heapify in O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // svuotamento non ordinato; HeapDrain
h.drain_sorted()          // produce in ordine di heap; HeapDrainSorted
h.into_sorted_list() -> List<T>   // crescente; `to_list` mantiene l'ordine di heap
h.iter()                  // non ordinato
```

`push_pop(value)` restituisce l'input quando lo heap è vuoto o l'input si colloca
almeno al livello del massimo attuale. Altrimenti restituisce il vecchio massimo e
mantiene l'input. `replace(value)` mantiene sempre l'input e restituisce il massimo
precedente come `Maybe<T>`. Su uno heap non vuoto, `PeekMut.replace(value)` consuma
la guardia e restituisce direttamente il vecchio massimo. Tutte e tre le operazioni trasferiscono
la proprietà dell'elemento restituito e accettano valori affini che implementano `Ord`.

`BinaryHeap.from_list(items)` consuma la lista e costruisce lo heap nella sua
allocazione esistente in tempo lineare. `into_sorted_list()` restituisce gli elementi
in ordine crescente in tale allocazione. Queste operazioni e
`heap.extract_if(predicate)` spostano gli elementi, inclusi i valori affini.
L'estrazione ripristina l'ordine di heap per gli elementi conservati. Se il predicato
va in panic, lo heap conserva tutti i suoi elementi.

`BinaryHeap.from_iter(cursor)` raccoglie gli elementi e costruisce uno heap in tempo
lineare. `extend` e `try_extend` inseriscono elementi nello heap esistente. Elementi
uguali mantengono la propria molteplicità quando vengono estratti.

`heap.iter()` visita gli elementi in ordine di heap. La prima chiamata a `next()` su un
max-heap non vuoto produce un riferimento al suo elemento più grande. Il riferimento
prende in prestito lo heap e può sopravvivere al cursore locale che lo ha prodotto.

`heap.top_k(k)` clona gli elementi più grandi in ordine decrescente.
`heap.bottom_k(k)` clona i più piccoli in ordine crescente. Entrambi restituiscono una
lista vuota quando `k <= 0` e includono i duplicati.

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

### Min-heap tramite wrapping {#min-heap-via-wrapping}

Per un «min per chiave personalizzata», avvolgere i valori in `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Implementazioni dei protocolli {#protocol-implementations-2}

| vincoli | protocollo | tipo | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | confronta gli elementi in ordine di priorità |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | calcola l'hash degli elementi in ordine crescente |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

Uguaglianza ed hashing classificano le posizioni degli elementi e lasciano gli heap
intatti. Heap con gli stessi elementi e molteplicità risultano uguali e
producono lo stesso hash a fronte di ordini di inserimento differenti.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — ordinati {#btreemap-btreeset-ordered}

Un B-tree mantiene le chiavi nell'ordine definito da `K: Ord`. Ciascun nodo ospita fino a undici chiavi. Quando un nodo si riempie, l'inserimento lo divide e sposta la chiave mediana con il rispettivo valore nel genitore.

Inserimento e rimozione spostano chiavi e valori. Una chiave affine necessita di un'implementazione di `Ord` e anche il valore può essere affine. Una chiave uguale sostituisce il valore memorizzato. `insert` restituisce il valore precedente in `Maybe.Some` e preserva il conteggio delle voci. L'inserimento di una nuova chiave restituisce `Maybe.None`. `get(&key)` utilizza lo stesso ordinamento e restituisce `Maybe.None` quando la chiave è assente.

`get_mut(&key)` restituisce un riferimento mutabile al valore per una chiave esistente. Mutare il valore preso in prestito aggiorna la voce sul posto. `remove_entry(&key)` rimuove la voce la cui chiave risulta uguale all'argomento. La coppia restituita contiene la chiave memorizzata e il suo valore. Entrambe le operazioni restituiscono `Maybe.None` quando la chiave è assente. `pop_first()` rimuove la voce minima e `pop_last()` rimuove la voce massima.

`iter_mut()` visita le voci in ordine di chiave. Ciascuna coppia prende in prestito la chiave condivisa e il valore mutabile dallo stesso nodo dell'albero. L'aggiornamento del valore è visibile tramite una `get` successiva, anche quando la chiave ordina solo per uno dei suoi campi.

`keys_list()` clona le chiavi, `values_list()` clona i valori e `to_entries()` clona entrambi i campi di ciascuna coppia. Tutte e tre le liste seguono l'ordinamento delle chiavi. Un clone può prendere in prestito un campo della voce memorizzata. L'albero deve rimanere vivo mentre tale riferimento è in uso.

`filter` e `partition` chiamano il predicato una volta per voce in ordine di chiave. Il filtraggio clona solo le voci che superano il predicato. `fold` visita le voci nello stesso ordine. Un valore mappato può prendere in prestito un campo della voce originale. Mantenere vivo l'albero mentre si usa quel campo.

`into_iter()` consuma l'albero e produce le voci memorizzate in ordine di chiave. Una mappa produce `(K, V)` e un insieme produce `T`. L'eliminazione (drop) dell'iteratore rilascia le voci rimanenti. Un riferimento memorizzato resta utilizzabile finché il suo referente è vivo. Usare `iter()` per prendere in prestito le voci e mantenere l'albero per operazioni successive.

`drain()` svuota la mappa e produce le coppie chiave-valore memorizzate in ordine di chiave. La mappa può accettare nuove voci mentre l'iteratore di drain è ancora in uso. `into_keys()` e `into_values()` consumano la mappa e restituiscono le chiavi o i valori memorizzati nello stesso ordine. `destination.append(&mut source)` sposta le voci nella destinazione e svuota la sorgente. Per chiavi uguali, la destinazione mantiene la propria chiave memorizzata e prende il valore dalla sorgente.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Qui `previous` è `Maybe.Some(34)`, `current` è `Maybe.Some(73)` e `prices.len()` è `1`.

### Operazioni comuni (sia BTreeMap sia BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` richiede `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` fornisce anche `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | ordinato in senso crescente |
| `.keys() / .values() / .values_mut()` | solo mappa |
| `.into_iter()` | consuma l'albero e produce voci di proprietà |
| `.drain()` | svuota tutte le voci (`K: Clone, V: Clone` sulla mappa; `T: Clone` sull'insieme) |
| `.retain(\|k, v\| pred) / \|v\| pred` | richiede `Clone` su chiavi/valori conservati |
| `.clear()` |  |

### Operazioni ordinate {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // più piccola
m.last_key_value()  -> Maybe<(&K, &V)>    // più grande
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // iteratore nell'intervallo (riferimenti condivisi)
m.iter_mut()  m.values_mut()     // l'iterazione mutabile è sull'intera mappa
m.split_off(&key) -> BTreeMap<K,V>   // divide in due metà (K: Clone, V: Clone)
```

### API Entry {#entry-api}

Stessa forma dell'API Entry di `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), con `where K: Clone, V: Clone` sui
metodi di mutazione di `BTreeEntry`.

### Esempio — metriche a finestra {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … popola …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Guida alla scelta {#choice-guide}

| Esigenza | Usare |
|---|---|
| ricerca per chiave, qualsiasi ordine | `Map<K,V>` (hash) |
| ricerca per chiave **+** iterazione ordinata | `BTreeMap<K,V>` |
| appartenenza a insieme, qualsiasi ordine | `Set<T>` |
| appartenenza a insieme **+** iterazione ordinata / query per intervallo | `BTreeSet<T>` |
| coda FIFO/LIFO | `Deque<T>` |
| coda di priorità | `BinaryHeap<T>` (o avvolgere in `Reverse` per min-heap) |
| «solo una lista» | `List<T>` |

---

## Utilità per slice (`slice.vr`) {#slice-utilities-slice-vr}

> **Stato: partial**.
> `&[T]` è il tipo a livello di sorgente per una vista in prestito di una sequenza
> contigua di `T`, ma a runtime VBC i ricevitori slice condividono il kind di runtime
> `List`, per cui i metodi dichiarati in `implement<T> [T] { ... }` che non
> sono presenti anche su `List<T>` effettuano il dispatch tramite `CallM` e possono fallire con
> `method 'List.<name>' not found`. La superficie funzionante — metodi
> dotati di un'implementazione parallela su `List<T>` — è testata per conformità
> con `--interp`:
>
> | Metodo | Conformità |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | supportato |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | supportato |
> | `min`, `max`, `contains` | supportato |
> | `iter()` → `SliceIter.next()` | supportato |
>
> I metodi esclusivi delle slice — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` — restano limitati perché `&[T]`
> condivide il kind di dispatch a runtime di `List` in quei punti di chiamata.

`&[T]` è il tipo condiviso per «vista in prestito di una sequenza contigua di
`T`». I metodi `.iter()` e l'indicizzazione di tutte le collezioni restituiscono slice dove
ha senso.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // scorrevole, dimensione n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iteratore di sotto-slice
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // ponte unsafe (nessun as_mut_ptr su [T])
```

`List<T>.as_slice()` e `List<T>.as_mut_slice()` forniscono `&[T]` /
`&mut [T]` per l'interoperabilità con funzioni che accettano slice.

### Scambio di elementi attraverso una suddivisione {#exchanging-elements-across-a-split}

Per una slice mutabile, `split_at_mut(middle)` restituisce la parte precedente a `middle`
e la parte che inizia lì. Le due parti prendono in prestito lo stesso proprietario. Un elemento
da ciascuna parte può essere passato a `swap` nella stessa chiamata. Suddividere a zero
lascia vuota la prima parte. Suddividere alla lunghezza lascia vuota la seconda.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Una slice dispone anche del metodo `swap(a, b)`. Entrambi gli indici sono relativi a tale
slice. Indici uguali lasciano l'elemento sul posto, e qualsiasi indice esterno alla
slice attiva un'asserzione sui limiti.

### Ricerca e ordinamento di slice in prestito {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` accetta una query in prestito e una funzione che estrae
una chiave ordinata da ciascun elemento. La slice deve essere già ordinata secondo tale
chiave. Un riscontro restituisce `Result.Ok(index)` in corrispondenza di un elemento corrispondente. Un mancato riscontro
restituisce `Result.Err(index)` nella posizione di inserimento, inclusi entrambi gli estremi.

`sort_by` e `sort_by_key` preservano l'ordine originale degli elementi uguali.
Confrontano elementi in prestito e li spostano mediante scambi, per cui possono partecipare
elementi e chiavi affini. La loro memoria temporanea è proporzionale alla
lunghezza della slice e memorizza posizioni intere.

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

`fill` prende in prestito il donatore e lo clona in ciascun elemento. Un intero come
`fill(42)` viene preso in prestito automaticamente. `copy_from` e `copy_from_slice`
richiedono slice di uguale lunghezza ed elementi `Copy`.

`rows.as_slice().chunks(2)` prende in prestito da `rows`. Con `[11, 13, 17]`,
chiamate successive a `next()` producono `[11, 13]`, poi `[17]`, quindi `Maybe.None`.
È ancora possibile leggere il primo blocco dopo aver ottenuto il secondo finché `rows`
rimane vivo. L'interprete restituisce inoltre il primo blocco esatto, finestra
scorrevole o frammento delimitato da predicato.
Su macOS, la compilazione nativa può inoltre rifiutare la destinazione del metodo su slice per
`binary_search_by_key` o la chiamata del comparatore in `sort_by`.


---

## Riepilogo delle implementazioni {#implementation-summary}

| Collezione | Implementazione predefinita | Note |
|---|---|---|
| `List<T>` | buffer contiguo espandibile, fattore = 2 | `@repr(contiguous, growth = N)` sovrascrivibile |
| `Map<K,V>` | probing Robin Hood nel sorgente; memoria separata nell'interprete | Vedere [Supporto di Map](#map-support); sorgente e interprete usano rappresentazioni distinte delle entry. |
| `Set<T>` | `Map<T, ()>` con probing Robin Hood | wrapper sottile su `Map<T, ()>`; eredita `Eq` e `Hash` indipendenti dall'ordine |
| `Multiset<T>` | `Map<T, Int>` con probing Robin Hood | totale in cache `cardinality()` e conteggio distinti `distinct_len()` |
| `BTreeMap<K,V>` | B-tree di grado minimo 6 | fino a undici chiavi per nodo |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | ordinato per `T: Ord` |
| `BinaryHeap<T>` | heap binario supportato da array | layout binario |
| `Deque<T>` | buffer circolare | la rotazione consiste nel solo aggiornamento dei puntatori |

## Confronto della complessità {#complexity-comparison}

| Collezione | Ricerca / Accesso | Inserimento | Rimozione | Push / Pop alle estremità | Iterazione ordinata |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` per indice; `O(n)` ricerca | `O(1)`* in coda, `O(n)` al centro | `O(1)` in coda / `swap_remove`, `O(n)` ordinata | `O(1)`* in coda, `O(n)` in testa | Ordine di indice |
| `Deque<T>` | `O(1)` per indice | `O(1)`* testa/coda, `O(n)` al centro | `O(1)` testa/coda, `O(n)` al centro | `O(1)`* entrambe le estremità | Ordine di inserimento / coda |
| `Map<K, V>` | `O(1)` media | `O(1)`* media | `O(1)` media | — | Non specificato |
| `Set<T>` | `O(1)` media | `O(1)`* media | `O(1)` media | — | Non specificato |
| `Multiset<T>` | `O(1)` media | `O(1)`* media | `O(1)` media | — | Non specificato |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` min/max (`pop_first`/`pop_last`) | Ordine crescente `Ord` |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` peek max/min | `O(log n)` | `O(log n)` pop max/min | `O(log n)` | Tramite `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` media | `O(1)` media | `O(1)` media | `O(1)` espulsione LRU | Ordine di recenza |
| `Trie<V>` | `O(\|key\|)` byte | `O(\|key\|)` byte | `O(\|key\|)` byte | — | Attraversamento per prefisso |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` per estrazione pesata | `O(n)` costruzione (`from_weights`) | — | — | — |

*\* Complessità ammortizzata su ridimensionamenti o passi di compressione del cammino.*

---

## Cache {#caches}

### `LruCache<K, V>` {#lrucache}

L'inserimento di una chiave uguale ne sostituisce il valore e restituisce il valore precedente.
`get(&mut self, key: &K) -> Maybe<V>` sposta la voce corrispondente nella posizione
usata più di recente e restituisce una copia di proprietà (richiedendo `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` contrassegna allo stesso modo
una chiave presente come usata più di recente e aggiorna `hits()` / `misses()`, ma
prende in prestito il valore memorizzato in modo mutabile sul posto senza richiedere
`V: Clone` — adatto per aggiornamenti sul posto o valori con stato non `Clone` (il
vincolo `@noescape` sulla chiave mantiene il `&mut V` restituito legato unicamente a
`&mut self`; termina il prestito prima di mutare la cache tramite `insert`, `remove` o
`clear`).
`peek` lascia invariata la posizione della voce e restituisce una copia di proprietà
(`V: Clone`). Le chiavi richiedono `Hash + Eq`. `remove` trasferisce il valore
memorizzato al chiamante, inclusi i valori affini.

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

`stats()` fornisce i contatori in sola lettura `size()`, `hits()`, `misses()` ed
`evicted()`. Entrambe le cache limitano verso l'alto a uno le capacità inferiori a uno
e preservano i propri contatori attraverso `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` imposta la capacità e la durata di vita
predefinita. `insert_with_ttl` imposta la durata di vita di una singola voce.
`get` verifica la deadline monotonica e restituisce un riferimento al valore
memorizzato finché la voce è attiva. Associare la query a un binding prima di conservare un
`Maybe<&V>` tipizzato esplicitamente e terminare l'uso del riferimento prima di mutare la cache.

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

`purge_expired()` restituisce il numero di voci rimosse. Una ricerca o
un'epurazione che rimuove una voce scaduta incrementa `expired()`. L'espulsione per
capacità incrementa `evicted()`. Le statistiche rimanenti utilizzano le stesse
funzioni di accesso di `LruCache`.

Nelle build native su macOS, il primo `insert(5, 19)` viene completato in entrambe le
cache e la LRU segnala una dimensione pari a uno. La successiva `get(&5)` può
fornire un risultato errato in entrambe le cache. L'interprete recupera 19
da entrambe.

---

## Sketch probabilistici {#probabilistic-sketches}

Il trio Bloom / HLL / Count-Min — risposte a memoria limitata per
«X è presente?», «quanti distinti?», «con quale frequenza?». Ciascuno sketch usa
hashing con chiave HMAC-SHA256 inizializzato con chiavi CSPRNG per singolo filtro tramite
`core.random.secure.fill_secure`, in modo che input avversari non possano falsare i risultati oltre il
limite di errore teorico.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // elementi attesi
    1000,      // tasso di FP target × 1.000.000 (0,1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // check-and-set atomico
bf.clear();                                 // genera una nuova chiave HMAC
```

Doppio hashing di Kirsch-Mitzenmacher: una chiamata HMAC → due metà a
64 bit → k offset di probing tramite `h1 + i × h2 mod m`. Operazione
tipica: ~150 ns end-to-end.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, errore 0,81%
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Gli sketch unificabili tra processi condividono una chiave a 32 byte.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 con correzione a conteggio lineare per intervalli ridotti.
La precisione `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) controlla
memoria e accuratezza; `DEFAULT_PRECISION` (`14`) corrisponde al valore
predefinito di Redis `PFCOUNT`.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0,1% di errore (ε) con confidenza al 99,9% (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // può sovrastimare ma mai sottostimare
```

Cormode & Muthukrishnan 2005. Larghezza w = ⌈e / ε⌉, profondità d =
⌈ln(1/δ)⌉. Celle `UInt32` saturanti — nessun wraparound anche con elementi molto
frequenti oltre i 4 miliardi di osservazioni.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` limita verso il basso la capacità ad almeno uno. `offer(item)` trattiene
i primi `capacity()` elementi. Una volta pieno, estrae un rango imparziale dalla
sorgente casuale del sistema operativo. Quando il rango è inferiore alla capacità, il nuovo
elemento sostituisce quello slot. Il valore restituito indica se questa offerta ha trattenuto
l'elemento. Dopo aver osservato `n` elementi, ciascuno ha probabilità di permanenza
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

`len()` conta i campioni trattenuti e `seen()` conta le chiamate accettate a
`offer`, incluse le chiamate che hanno scartato i propri input. Il contatore supporta
l'intero intervallo `UInt64`. Offrire un ulteriore elemento dopo `UInt64.MAX` osservazioni
genera un panic prima che il campione cambi.

`reset()` rilascia gli elementi trattenuti, preserva la capacità e azzera il conteggio.
`take()` consuma il reservoir e trasferisce i suoi campioni, inclusi
record affini, in una `List<T>` di proprietà. Gli elementi del campione non necessitano di `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 160 vnode predefiniti (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Derivazione delle posizioni compatibile con Ketama — le posizioni dei nodi virtuali
sono `sha256(node_name + "-" + decimal(vnode_idx))[..8]` come `UInt64`
little-endian. Compatibile a livello di protocollo con memcached Ketama, Redis ring_hash e
il bilanciatore di carico `ring_hash` di Envoy.

L'aggiunta o la rimozione di un nodo sposta solo `key_count / node_count`
voci (la proprietà del consistent hashing). `nodes_for_key(key, N)`
restituisce N nodi distinti in ordine di preferenza — prima il primario,
poi le repliche.

---

## `AliasSampler` — campionamento pesato in O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

Il metodo alias di Walker (costruito tramite l'algoritmo a due code `O(n)` di Vose) estrae indici discreti da pesi finiti non negativi arbitrari in tempo `O(1)` per estrazione, utilizzando entropia CSPRNG (`random_u64` con campionamento a rigetto per eliminare il bias da modulo). Montare esplicitamente da `core.collections.alias_sampler` (non riesportato in `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* tabelle di probabilità + alias */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // indice in 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // clone dell'elemento estratto
    public fn len(&self) -> Int;
}
```

`AliasError` implementa `Display`, `Debug`, `PartialEq` ed `Eq`. I pesi possono essere non normalizzati; un peso zero non viene mai estratto, mentre una slice vuota o un vettore di pesi tutti nulli restituisce `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Stato di conformità attuale"}
`core.collections.alias_sampler` riporta lo stato **partial** nell'inventario di conformità: le sue suite unit, property, integration e regression passano sotto l'interprete (varianti di `AliasError` e metadati del campionatore), mentre una più ampia parità AOT nativa rimane tracciata separatamente.
:::

---

## `UnionFindInt` e `UnionFind<T>` — Unione di insiemi disgiunti {#unionfindint-and-unionfind-disjoint-set-union}

Usare una foresta di insiemi disgiunti per tracciare le componenti all'arrivo degli archi. Una union riuscita fonde due componenti. Ripetere la union restituisce `false`. Le query possono determinare l'appartenenza, la dimensione della componente o il rappresentante condiviso da ogni membro.

### Chiavi intere dense {#dense-integer-keys}

`UnionFindInt.new(n)` crea una componente per ciascun intero in `0..n`. Un prestito condiviso può ispezionare la foresta tramite `representative`. Con un prestito esclusivo, `find` effettua anche la compressione del cammino, rendendo meno onerose le query successive.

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

### Chiavi generiche {#generic-keys}

`UnionFind<T>` accetta chiavi che implementano `Hash` ed `Eq`. Memorizza una sola volta ciascuna chiave distinta e risolve le collisioni di hash usando l'uguaglianza. Una foresta intera densa traccia le componenti. Solo `find`, che restituisce una chiave di proprietà, richiede `T: Clone`.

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

`make` registra una chiave e `union` registra entrambi gli estremi. Le query trattano una chiave non registrata come un singleton proprio e lasciano invariato il conteggio delle chiavi registrate. Il rappresentante può cambiare dopo una union. Usare `same_set` per verificare l'appartenenza.

### Costi delle operazioni {#operation-costs}

| Operazione | Foresta densa |
| --- | --- |
| `representative` tramite un prestito condiviso | `O(log n)` nel caso peggiore mediante unione per rango |
| `find`, `union`, `same_set`, `component_size` | `O(α(n))` ammortizzato con compressione del cammino |
| `len`, `component_count` | `O(1)` |
| `clear` su `UnionFindInt` | `O(n)` |

Le operazioni generiche calcolano inoltre l'hash di ciascuna chiave interrogata e confrontano le chiavi che ne condividono l'hash. Quando tutte le chiavi hanno lo stesso hash, una ricerca può esaminare tutte le chiavi registrate.

---

## Difetti aperti nelle collezioni {#open-defects-in-collections}

I controlli registrati su mappe popolate identificano tre famiglie di fallimenti.
Questi risultati si applicano alla superficie dell'interprete testata; non
stabiliscono una copertura nativa completa.

| Difetto | Dove si manifesta | Evidenza |
|---|---|---|
| L'accesso al layout sorgente può fallire: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | include le mappe popolate; metodo e percorso contano | errori di accesso ai campi; vedere [Supporto di Map](#map-support) |
| `clone` e `partition` possono causare un trap | copia e partizionamento di una mappa | dereferenziazione nulla in `Map.clone` e `Map.partition` |
| `extend` non riesce affatto a trovare `next` sul proprio ricevitore | fusione di una mappa in un'altra | la mappa arriva dove era atteso un iteratore |

Anche `entry` presenta un controllo fallito su mappa popolata. Una mappa vuota non è una
spiegazione sufficiente del fallimento.

Le operazioni di base di ricerca e aggiornamento dispongono di copertura nell'interprete. Ciò non
stabilisce la correttezza per ogni operazione sulle entry, helper di iteratore,
modifica di capacità o percorso di esecuzione nativo; consultare [Supporto di Map](#map-support).

Gli iteratori di chiavi e valori, inclusi `keys_list()` e `values_list()`,
dispongono di copertura di esecuzione nell'interprete. La copia delle mappe rimane una limitazione
separata: `Data.merge` in `core.base.data` chiama `Map.clone` e può
incorrere nel suo fallimento.

### Soluzioni alternative {#workarounds}

`to_entries()` risponde, quindi una ricerca che produce coppie si riduce a un filtro su di essa.
Per codice in stile `entry`, usare `get` seguito da `insert` quando una ricerca e un aggiornamento
separati si adattano all'operazione.

### Controlli funzionanti mirati {#focused-working-controls}

Questi comportamenti dispongono di controlli di esecuzione individuali:

* **`Map.get` su un mancato riscontro** produce `Maybe.None`.
* **`Map.get_mut`** produce `Maybe.None` su un mancato riscontro e un riferimento mutabile
  su un riscontro. La sostituzione scalare e la mutazione di varianti annidate sono visibili
  attraverso una ricerca successiva nell'interprete.
* **`Map.contains_key`** risponde `true` per una chiave presente e `false` per
  una assente.
* **L'uguaglianza di `Text`** su letterali identici byte per byte è `true`, e `false`
  su quelli differenti.
* **`Text.from_utf8_unchecked`** costruisce un `Text` il cui `as_bytes().len()`
  corrisponde a `len()` — due byte in ingresso, due byte in uscita.
* **`Reservoir.offer`** utilizza l'entropia del sistema operativo fornita da `random_u64`.

Usare i controlli eseguibili e gli audit per singolo modulo collegati per valutare
l'API pertinente e il backend di esecuzione.

## Architettura delle collezioni {#collection-architecture}

La copertura varia tra i moduli delle collezioni nell'interprete; la tabella
riepiloga le superfici supportate e le limitazioni note.

| Modulo | Stato | Limitazioni note |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Reservoir](#reservoir) descrive sostituzione, trasferimento e overflow del conteggio. |
| `toposort` | partial | [Collezioni per grafi](#graph-collections) descrive ordinamento e copertura nativa su macOS. |
| `heap` | usable | `Heap.into_inner` non effettua il dispatch su un ricevitore generico |
| `set` | usable | `into_list` ed `extract_if` |
| `map` | partial | [Supporto di Map](#map-support) descrive le limitazioni di ricerca, mutazione, entry e iteratori. |
| `list` | usable | `List.of`, `from_elem`, `fill` e gli helper di mescolamento (shuffle) |
| `slice` | usable | `position` effettua il dispatch al metodo sbagliato |
| `multiset` | limited | `iter()` non effettua il dispatch attraverso il wrapper |
| `trie` | partial | L'interprete supporta operazioni esatte e per prefisso. L'esecuzione nativa su macOS presenta limiti per chiavi ad array fisso e ricerca del prefisso più lungo. [Trie di byte](#byte-trie) |
| `btree` | partial | L'interprete supporta inserimento, ricerca mutabile, rimozione delle voci memorizzate ed estrazione da entrambe le estremità attraverso divisioni e fusioni di nodi. L'esecuzione nativa su macOS può causare un fault durante un programma che fa crescere la mappa attraverso più divisioni di nodi. |
| `bloom` / `hyperloglog` / `count_min` | limited | l'helper di hashing condiviso non si risolve oltre i confini del modulo |
| `alias_sampler` | limited | la costruzione è bloccata dallo stesso difetto di risoluzione |

Le tre strutture probabilistiche e `alias_sampler` condividono una stessa causa:
una chiamata che attraversa un confine di modulo viene risolta tramite ID numerico all'interno del
modulo produttore, per cui un corpo stdlib raggiunto transitivamente — il cui modulo di origine
non è mai stato montato direttamente dal programma — può atterrare su una funzione non correlata.
Tutte e quattro condividono tale limitazione nella risoluzione delle chiamate tra moduli.

---

## Voci correlate {#see-also}

- **[base](/it/docs/stdlib/base)** — protocollo `Iterator` e adattatori.
- **[text](/it/docs/stdlib/text)** — `Text` («collezione di scalari Unicode» semantica).
- **[math](/it/docs/stdlib/math)** — vettori di bit a larghezza fissa (`core.math.bitvec.BitVec`) e collezioni matematiche.
- **[sync](/it/docs/stdlib/sync)** — wrapper con lock (`Mutex<List<T>>`, ecc.).
- **[Linguaggio → pattern](/it/docs/language/patterns)** — pattern su slice, record e resto su questi tipi.
