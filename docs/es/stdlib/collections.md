---
sidebar_position: 2
title: Colecciones
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — todas las colecciones con honestidad semántica."
status: partial
status_detail: "Las suites de conformidad del intérprete cubren los 21 submódulos de core.collections: LruCache (complete) y List, Map, Set, Multiset, Deque, BinaryHeap, BTree, Slice, TtlCache, BloomFilter, HyperLogLog, CountMinSketch, Reservoir, ConsistentHash, AdjacencyList, AliasSampler, Toposort, ByteTrie, UnionFind y Graph (partial); la paridad AOT nativa se rastrea por separado."
locale: "es"
canonicalId: "stdlib/collections"
canonicalSha256: "8312d0800c73a7ba"
slug: "/es/docs/stdlib/collections"
---

# `core.collections` — Listas, mapas, conjuntos y colas dobles {#core-collections-lists-maps-sets-deques}

Estructuras de datos con honestidad semántica distribuidas en dos anillos de dependencias en `core/rings.toml`:
`collections.{list, map, set, slice}` residen en el **Anillo 0 (`primitive`)** (con `List`, `Map` y `Set` reexportados automáticamente por `core.prelude`), mientras que el módulo paraguas `core.collections` y todas las estructuras restantes (colas dobles, multiconjuntos, montículos, árboles B, cachés, estructuras probabilísticas, tries, grafos, bosques de conjuntos disjuntos y muestreo ponderado) residen en el **Anillo 2 (`data`)**.

### Elegir un contenedor {#choosing-a-container}

| Contenedor | Ordenación | Búsqueda | Inserción / Push | Ideal para |
|---|---|---|---|---|
| `List<T>` | Por inserción / índice | `O(1)` por índice | `O(1)` amortizado al final | Secuencia dinámica por defecto (`core.prelude`) |
| `Deque<T>` | Por inserción / anillo | `O(1)` por índice | `O(1)` en ambos extremos | Colas FIFO, ventanas deslizantes y listas de trabajo |
| `Map<K, V>` | Sin orden (hash) | `O(1)` promedio | `O(1)` promedio | Búsqueda rápida clave-valor (`core.prelude`) |
| `BTreeMap<K, V>` | Ordenado por `K: Ord` | `O(log n)` | `O(log n)` | Recorridos por rango e iteración ordenada determinista |
| `Set<T>` | Sin orden (hash) | `O(1)` promedio | `O(1)` promedio | Deduplicación y pruebas de pertenencia (`core.prelude`) |
| `BTreeSet<T>` | Ordenado por `T: Ord` | `O(log n)` | `O(log n)` | Conjuntos únicos ordenados y consultas de mínimo/máximo |
| `BinaryHeap<T>` | Montículo de máximos (`Reverse<T>` para mínimos) | `O(1)` al consultar cima | `O(log n)` | Colas de prioridad, planificadores y Dijkstra |
| `LruCache<K, V>` | Orden de uso reciente | `O(1)` | `O(1)` con desalojo | Cachés acotadas de capacidad fija |

## Inicio rápido {#quick-start}

```verum
mount core.collections.{Deque, BinaryHeap};

fn main() {
    // List, Map y Set están disponibles mediante core.prelude; importe otras estructuras explícitamente.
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

### Guía rápida de importación — reexportaciones raíz frente a importaciones de submódulo {#mount-cheat-sheet-root-re-exports-vs-submodule-mounts}

`core/collections/mod.vr` reexporta los contenedores principales y varias estructuras probabilísticas en la raíz `core.collections`, mientras que las estructuras especializadas deben importarse desde su submódulo de definición:

| Superficie de importación | Elementos disponibles |
|---|---|
| `core.prelude` *(automática)* | `List`, `Map`, `Set` |
| `mount core.collections.prelude.*;` | `List`, `list`, `Map`, `map`, `Set`, `set`, `Deque`, `deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` |
| `mount core.collections.{...};` *(reexportaciones raíz)* | `List` (+ iteradores, `Drain`, `list`), `SliceIter`/`SliceIterMut`/`SliceEnumerate`/`Chunks`/`ChunksExact`/`Windows`, `Map` (+ `MapEntry`, `OccupiedEntry`, `VacantEntry`, iteradores, `map`), `Set` (+ iteradores, `set`), `Multiset` (+ iteradores), `Deque` (+ iteradores, `deque`), `BinaryHeap`, `MinHeap`, `Reverse`, `heap`, `min_heap`, `list_heap_sort`, `BTreeMap`, `BTreeSet` (+ entradas, iteradores, `RangeBounds`), `TtlCache`/`TtlCacheConfig`/`TtlCacheStats`, `BloomFilter`/`BloomConfig`, `ConsistentHashRing`/`DEFAULT_VIRTUAL_NODES`, `HyperLogLog`/`HllError`/`MIN_PRECISION`/`MAX_PRECISION`/`DEFAULT_PRECISION`, `CountMinSketch`/`CountMinError`, constantes `DEFAULT_CAPACITY` (`4`), `GROWTH_FACTOR` (`2`) |
| **Requiere importación de submódulo** *(no reexportado en la raíz)* | `core.collections.lru.LruCache`, `core.collections.reservoir.Reservoir`, `core.collections.trie.Trie`, `core.collections.graph.{Edge, UEdge}`, `core.collections.adjacency_list.AdjacencyList`, `core.collections.toposort.{TopoGraph, TopoError}`, `core.collections.union_find.{UnionFindInt, UnionFind}`, `core.collections.alias_sampler.{AliasSampler, AliasError}` |

## Estado del módulo {#module-status}

Cada módulo `core.collections.*` lleva un estado de conformidad explícito
para que sepa qué cubre cada módulo bajo la suite de conformidad.
El estado es la tabla de verdad sobre la superficie de API del módulo tal como la ejercita
`core-tests/collections/<module>/` tanto bajo `verum test --interp`
(intérprete VBC de Nivel 0) como bajo `verum test --aot` (LLVM AOT de Nivel 1).

:::note{title="Cobertura de backends"}

Los estados de los módulos registran la cobertura de conformidad, no una garantía de que
todas las operaciones de colección coincidan entre el intérprete y la ejecución
nativa. Las auditorías por módulo cubren subconjuntos distintos; consulte las limitaciones
específicas de cada backend por API al elegir un modo de ejecución.

**Limitación conocida:** la asignación nativa de `List<Byte>`
puede devolver un identificador inválido en la ruta de reducción y nuevo crecimiento. No dependa
del redimensionamiento nativo de listas de bytes en producción hasta que esa ruta sea verificada.
Las comprobaciones de reducción, inserción al final (`push`), reserva (`reserve`) y preservación de valores
para `List<Byte>` y `List<Int>` vacías y no vacías pasan en el intérprete. Estos resultados
cubren esas operaciones, no todos los métodos de `List` ni otras colecciones.

:::

| Estado | Significado |
|---|---|
| **complete** | Todo lo que exige **stable**, más el listón de cobertura que fija el inventario de conformidad para su calificación máxima: leyes algebraicas fijadas mediante pruebas de propiedades, integración entre módulos de la biblioteca estándar verificada y los hallazgos de auditoría del módulo integrados o encauzados. La completitud también exige comprobaciones de extremo a extremo tanto en el intérprete como en el backend nativo AOT; **stable** por sí solo no implica esto. |
| **stable** | La suite cubierta pasa en el intérprete. La cobertura nativa debe indicarse por separado; este estado no establece paridad entre backends. Véase la [convención de estado compartida](./status-convention.md#status-keywords). |
| **partial** | Solo un subconjunto de la API cuenta con cobertura de conformidad. Consulte las limitaciones específicas de cada backend antes de usarla; una prueba que pasa o no está ignorada no garantiza por sí sola seguridad en producción. |
| **regression-only** | El módulo está bloqueado por defectos previos en la biblioteca estándar o en el lenguaje. Las pruebas de API pública permanecen deshabilitadas; solo las regresiones marcadas con `@ignore` fijan las formas de los defectos. No lo utilice en producción. |
| **undocumented** | La documentación de esta referencia es autoritativa, y el módulo no está enrutado a través de la suite de conformidad `core-tests/`. La página actual es una instantánea aproximada del código fuente; puede diferir del comportamiento en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en su fila constituye una medición. A diferencia de **undocumented**: el módulo SÍ está enrutado hacia `core-tests/`, pero no se ha registrado ningún resultado desde la comprobación de actividad que empezó a exigirlo. |

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — las comprobaciones de reducción/crecimiento y reserva en el intérprete preservan los valores de `Byte` e `Int`. La asignación nativa de listas de bytes sigue siendo insegura en esa ruta; véase la limitación de backend arriba. La cobertura de otros métodos sigue siendo parcial. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — la cobertura en el intérprete incluye búsqueda, inserción, eliminación y mutación mediante `get_mut`. Las operaciones de entradas, los auxiliares de iteradores y la copia de mapas siguen incompletos. Véase [Soporte de Map](#map-support). La cobertura nativa no queda establecida por los resultados del intérprete. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — cobertura de pruebas unitarias, de propiedades, de integración y de regresiones fijadas. `Set.insert` devuelve `Bool`; `Set.union` y `Set.intersection` desreferencian automáticamente los elementos buscados pasados como referencia CBGR. |
| `multiset.vr` | **partial** | [core-tests/collections/multiset](https://github.com/verum-lang/verum/tree/main/core-tests/collections/multiset) — los constructores, las consultas prestadas, el álgebra de conteos y la retención interrumpida pasan en el intérprete. La inserción nativa de duplicados con una clave afín puede informar un conteo erróneo. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — la cobertura del intérprete incluye `get`, `get_mut` tras el desbordamiento circular, `contains`, `clear` + relleno, `with_capacity`, casos límite de singleton, `push_front` repetido, vaciado completo con relleno y `push`/`pop` alternado. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — están cubiertos la construcción, `push_pop` y `replace` en todas sus variantes, `try_push`, singletons, inserción en cualquier orden, duplicados, conversiones a lista, `clear` y drenado masivo usando accesores indexados seguros. |
| `btree.vr` | **partial** | [core-tests/collections/btree](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) — el intérprete ejercita la inserción, búsqueda mutable, eliminación, divisiones de raíz, fusiones y ordenación de claves definidas por el usuario en suites unitarias, de propiedades, de integración y de regresión. |
| `slice.vr` | **partial** | [core-tests/collections/slice](https://github.com/verum-lang/verum/tree/main/core-tests/collections/slice) — en el intérprete están cubiertos el acceso prestado, la búsqueda por clave, la ordenación estable de elementos afines, los fragmentos sucesivos (`chunks`) y el primer resultado de los iteradores de ventana y división. [Utilidades de slices](#slice-utilities-slice-vr) |
| `lru.vr` | **complete** | [core-tests/collections/lru](https://github.com/verum-lang/verum/tree/main/core-tests/collections/lru) — las suites unitarias, de propiedades, de integración y de regresión pasan bajo `--interp`, cubriendo acotación de capacidad, actualizaciones de recencia, desalojo, colisiones, estadísticas y valores de reemplazo propios. [Cachés](#caches) |
| `ttl_cache.vr` | **partial** | [core-tests/collections/ttl_cache](https://github.com/verum-lang/verum/tree/main/core-tests/collections/ttl_cache) — el préstamo de valores vivos, la expiración de plazos, la purga y el desalojo por capacidad pasan en el intérprete en suites unitarias, de propiedades, de integración y de regresión. [Cachés](#caches) |
| `bloom.vr`          | **partial** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — están cubiertos los constructores, la pertenencia, los contadores, el reinicio, `BloomFilter.try_new` y las variantes de error.  |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — los constructores, las constantes de precisión, la variante de error y el caso de discrepancia de precisión de `merge` están todos cubiertos.  |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — la construcción y el álgebra de errores están cubiertos.  |
| `reservoir.vr` | **partial** | [core-tests/collections/reservoir](https://github.com/verum-lang/verum/tree/main/core-tests/collections/reservoir) — [Reservoir](#reservoir) cubre el llenado, el reemplazo uniforme, la propiedad (`ownership`), el reinicio y el límite de conteo de flujo bajo el intérprete. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — la superficie de anillo vacío (`new`, `with_virtual_nodes`, `node_count`, `position_count`, `node_for_key`, `nodes_for_key`, `DEFAULT_VIRTUAL_NODES`) está cubierta; la integración de `add_node` no está cubierta en la suite de conformidad. |
| `adjacency_list.vr` | **partial** | [core-tests/collections/adjacency_list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/adjacency_list) — en el intérprete están cubiertos los vértices aislados, las aristas paralelas, los autobucles y las listas de aristas prestadas. [Colecciones de grafos](#graph-collections) |
| `graph.vr` | **partial** | [core-tests/collections/graph](https://github.com/verum-lang/verum/tree/main/core-tests/collections/graph) — la construcción de aristas dirigidas `Edge<V, L>`, el acceso a campos, `Clone` y el alias sin etiqueta `UEdge<V>` están cubiertos bajo el intérprete. |
| `alias_sampler.vr`  | **partial** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — las suites unitarias, de propiedades, de integración y de regresión pasan bajo el intérprete cubriendo las variantes de `AliasError` y los metadatos del muestreador. |
| `toposort.vr` | **partial** | [core-tests/collections/toposort](https://github.com/verum-lang/verum/tree/main/core-tests/collections/toposort) — [Colecciones de grafos](#graph-collections) describe el orden de dependencias, las colisiones, las aristas duplicadas, los ciclos y el recorrido consumidor cubiertos bajo el intérprete. |
| `trie.vr` | **partial** | [core-tests/collections/trie](https://github.com/verum-lang/verum/tree/main/core-tests/collections/trie) — en el intérprete están cubiertos la búsqueda exacta, la enumeración por prefijo, las claves vacías y la propiedad afín de los valores. [Trie de bytes](#byte-trie) |
| `union_find.vr` | **partial** | [core-tests/collections/union_find](https://github.com/verum-lang/verum/tree/main/core-tests/collections/union_find) — bosques de conjuntos disjuntos densos (`UnionFindInt`) y genéricos (`UnionFind<T>`) con compresión de caminos y manejo de colisiones están cubiertos bajo el intérprete. [Conjuntos disjuntos](#unionfindint-and-unionfind-disjoint-set-union) |

### Trie de bytes {#byte-trie}

`Trie<V>` acepta slices de bytes arbitrarios, incluida la clave vacía. `insert`
devuelve el valor anterior para una coincidencia exacta. `remove` transfiere ese valor
al llamador y mantiene alcanzables las claves más largas. Ambas operaciones aceptan
valores que no implementan `Clone`. `contains` solo comprueba si existe una clave exacta.

`get`, `longest_prefix` y `entries_with_prefix` devuelven copias propias y
requieren `V: Clone`. La búsqueda del prefijo más largo puede devolver la clave vacía como
alternativa. La enumeración por prefijo devuelve claves completas en un orden no especificado y
recorre las ramas profundas de forma iterativa.

En macOS arm64, insertar, enumerar y eliminar una clave respaldada por una lista de 2048 bytes
funciona en código nativo. Una búsqueda del prefijo más largo después de poblar varias
claves relacionadas puede provocar un fallo de memoria. El compilador nativo también puede rechazar claves de arreglo fijo
al convertirlas a slices de bytes.

### Colecciones de grafos {#graph-collections}

#### Vocabulario de aristas (`core.collections.graph`) {#edge-vocabulary-core-collections-graph}

`core.collections.graph` define los tipos compartidos de aristas dirigidas que utilizan tanto `core.collections.adjacency_list` como `core.math.graph`. Impórtelos directamente mediante `mount core.collections.graph.{Edge, UEdge};` (no reexportados en `core.collections`).

```verum
public type Edge<V, L> is {
    public src: V,
    public tgt: V,
    public label: L,
};

public type UEdge<V> is Edge<V, ()>;  // arista dirigida sin etiqueta
```

`Edge<V, L>` implementa `Clone` cuando `V: Clone` y `L: Clone`.

#### `AdjacencyList<V, L>` y `TopoGraph<N>` {#adjacencylist-and-topograph}

`AdjacencyList<V, L>` conserva el orden de inserción de los vértices. `add_edge` registra
ambos extremos, conserva las aristas paralelas en su orden de inserción y mueve
la etiqueta dentro de la arista. Para un vértice aislado, `out_edges_ref(&v)` devuelve
`Some` con una lista vacía. Un vértice desconocido produce `None`. Las listas de aristas permanecen
prestadas desde el grafo.

`TopoGraph<N>` almacena cada nodo distinto una sola vez. Los nodos implementan `Hash + Eq`.
Cuando los hashes coinciden, el grafo compara la igualdad de las claves. Las aristas repetidas
cuentan como un único prerrequisito. Cada oleada de nodos listos sigue el orden de inserción
de los vértices. Un ciclo devuelve `TopoError.Cycle` con etiquetas como `"node 0"` para
las posiciones de inserción basadas en cero de los nodos sin resolver, incluidos los nodos
cuyos prerrequisitos dependen de un ciclo.

`toposort()` devuelve copias propias y requiere `N: Clone`.
`append_sorted(&mut output)` consume el grafo y mueve los valores originales
después del prefijo de salida existente. Un ciclo deja toda la salida intacta.

En macOS, un cliente nativo que comprueba etiquetas de aristas paralelas y otro que
ordena claves de tipo registro con hashes iguales pueden devolver resultados distintos a los
del intérprete.

### Estructuras de datos principales {#core-data-structures}

| Archivo | Qué contiene |
|---|---|
| `list.vr` | `List<T>` + adaptadores (`ListIter`, `ListIterMut`, `IntoList`, `Drain`, `list`) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `MapIterMut`, `MapIntoIter`, `MapKeys`, `MapValues`, `MapValuesMut`, `MapDrain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (bolsa hash con multiplicidades estrictamente positivas) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, iteradores por rango |
| `slice.vr` | utilidades de slices — `SliceIter`, `SliceIterMut`, `Chunks`, `ChunksExact`, `Windows` |
| `graph.vr` | vocabulario de aristas de grafos — `Edge<V, L>`, `UEdge<V>` |

### Cachés y estructuras probabilísticas {#caches-probabilistic-sketches}

| Archivo | Qué contiene |
|---|---|
| `lru.vr` | `LruCache<K,V>` — caché LRU pura acotada por capacidad |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL por entrada |
| `bloom.vr` | `BloomFilter` — conjunto probabilístico para «¿está X presente?» |
| `hyperloglog.vr` | `HyperLogLog` — cardinalidad aproximada para «¿cuántos distintos?» |
| `count_min.vr` | `CountMinSketch` — frecuencia aproximada para «¿con qué frecuencia se vio X?» |
| `reservoir.vr` | `Reservoir<T>` — muestreo uniforme en flujo mediante el algoritmo R |
| `consistent_hash.vr` | `ConsistentHashRing` — distribución compatible con Ketama |
| `alias_sampler.vr` | `AliasSampler`, `AliasError` — método del alias de Walker para muestreo ponderado en O(1) |

Cada colección declara los protocolos disponibles para sus tipos de elementos.
Por ejemplo, `List<T>` implementa `IntoIterator`, y `list.iter()` devuelve
un `ListIter<T>` que implementa tanto `Iterator` como `IntoIterator`. Todos
los iteradores de colecciones en `core.collections` —incluidos `DequeIter<T>`,
`DequeIntoIter<T>`, `MapIter<K, V>`, `MapIntoIter<K, V>`, `BTreeMapValuesMut<K, V>`,
`MultisetIter<T>` y `MultisetDistinctIter<T>`— implementan `IntoIterator`, por
lo que cualquier iterador devuelto por `.iter()`, `.into_iter()` o `.values_mut()`
funciona directamente en bucles `for`. Un `Set<T>` requiere
`T: Hash + Eq` para la iteración. Las secciones de cada colección indican las restricciones para
clonación, comparación y hashing. Las colecciones iguales deben producir el mismo
hash incluso cuando difiera su orden de inserción, si su igualdad ignora
el orden de inserción.

---

## `List<T>` — arreglo dinámico {#list-dynamic-array}

### Almacenamiento propio y elementos prestados {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` y `Deque<T>` poseen su almacenamiento subyacente.
Sus punteros de asignación no hacen por sí mismos que un resultado propio
tome prestadas las variables locales de su llamador. El compilador distingue ese
almacenamiento de las referencias transportadas por los tipos reales de elemento, clave o valor:
devolver `List<Int>` difiere de devolver `List<&Int>`, cuyos elementos
siguen tomando prestados otros valores. Los registros anidados y los alias de tipos preservan esta
distinción.

Poseer la asignación no extiende el tiempo de vida de una vista sobre ella.
Una función de retorno (`callback`) que devuelve una referencia al interior de una colección debe conservar el
tiempo de vida de la colección, y una colección de referencias no puede vivir más que sus
referentes. Se aplican las mismas reglas cuando las declaraciones provienen de un `cog`
compilado. Un tipo de usuario con el mismo nombre corto no hereda el contrato de almacenamiento
de una colección estándar.

### Operaciones {#operations}

Insertar o extraer al final toma un tiempo O(1) amortizado. La indexación toma
O(1). Insertar en el medio toma O(n) porque los elementos posteriores se desplazan.

| Operación | Requisitos de los elementos | Resultado |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formatea cada elemento e inserta el separador entre elementos adyacentes. Una lista vacía produce texto vacío. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Suma elementos clonados de izquierda a derecha, comenzando por `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Multiplica elementos clonados de izquierda a derecha, comenzando por `T.one()`. |
| `rows.flatten()` | `List<List<T>>` con `T: Clone` | Devuelve una nueva `List<T>` que contiene los elementos clonados de cada fila en orden. Las filas vacías no aportan elementos. |

### Construcción {#construction}

| Operación | Resultado |
| --- | --- |
| `List.new()` | Una lista vacía. Una anotación circundante `List<T>` puede aportar el tipo de elemento. |
| `List.with_capacity(n)` | Una lista vacía con espacio para los elementos solicitados. Un fallo de asignación provoca un pánico (`panic`). |
| `List<T>.try_with_capacity(n)` | Un `Result<List<T>, AllocError>`. Una capacidad negativa produce `AllocError.CapacityOverflow`. |
| `List.from(array)` | Transfiere los elementos de un arreglo propio a una lista en el orden de origen. |
| `List.from_slice(slice)` | Clona los elementos de un slice prestado en una lista. |

Un arreglo que contiene valores afines es consumido por `List.from`. Use
`List.from_slice(&values[..])` para clonar los elementos y conservar el arreglo original.
Una lista también puede transportar referencias exclusivas independientes a sus valores originales.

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

Una reserva exitosa deja la longitud sin cambios. Si una lista almacena
referencias, hacer crecer su búfer preserva sus referentes. Un préstamo de una
ranura de elemento debe finalizar antes de una operación que pueda reubicar el búfer.
El constructor especializado puede aparecer directamente en una expresión `match`,
incluso cuando el tipo de elemento es una referencia.

`[1, 2, 3]` construye un literal de arreglo. `[0; 10]` repite su elemento diez veces.
La construcción mediante literales de arreglo utiliza la declaración canónica de la colección y
su operación de construcción admitida. Un tipo de usuario llamado `List`, los argumentos de tipo
genéricos o un marcador `ArrayCoercible` por sí solos no otorgan esa
operación.

Una función o clausura que devuelve `List<T>` puede copiar un arreglo numérico empaquetado
producido directamente en una nueva lista que admita crecimiento. Esta conversión
tiene [límites específicos en la frontera de retorno](../language/types.md#returning-an-array-as-a-list);
no se aplica a cualquier expresión con valor de arreglo ni a argumentos de función.

### Capacidad y tamaño {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` y `Deque.len()` pueden llamarse desde una `pure fn`, incluso cuando el contenedor guarda elementos afines. Ambos toman prestado el contenedor y dejan vivos sus elementos.

### Acceso {#access}

| Operación | Resultado | Fuera de límites o vacía |
|---|---|---|
| `xs[i]` | Elemento en el índice `i` | Entra en pánico |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Use un accesor mutable para editar un elemento en su sitio. Una búsqueda exitosa otorga
al llamador acceso exclusivo a esa ranura. La lista puede crecer o moverse de nuevo
después del último uso del préstamo. Los índices negativos también devuelven `None`.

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

### Punteros crudos {#raw-pointers}

`xs.as_ptr()` devuelve `*const T`. Con acceso exclusivo, `xs.as_mut_ptr()` devuelve `*mut T`. Mantenga vivo al propietario y estable la asignación mientras use un puntero. El rango inicializado contiene `xs.len()` elementos. Una lista con capacidad cero puede devolver un puntero nulo.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` y los literales con un destino declarado `List<Byte>` almacenan bytes consecutivos. El código genérico obtiene la misma disposición cuando su tipo de elemento se resuelve a `Byte`. Estas listas pueden suministrar un tramo de bytes crudos a una función externa.

Una lista suministrada por un host o cargada desde bytecode puede guardar cada byte en una ranura de valor más ancha. Ambos métodos de puntero comprueban el paso (`stride`) antes de emitir un tramo multielemento. La indexación, la iteración y los slices prestados también funcionan con estas ranuras más anchas. Para obtener bytes consecutivos de una lista así, cree un propietario empaquetado y copie los elementos.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Para las asignaciones de `List<Int>` y `Deque<Int>` respaldadas por ranuras de valor (Value-slot), las lecturas y escrituras sin procesar de 8 bytes (`ptr_read`, `ptr_write`) a través de `as_ptr()` y `as_mut_ptr()` rastrean el almacenamiento en el montón exportado en el Nivel 0 y el Nivel 1, de modo que la representación de ranuras de valor de Verum se decodifique y codifique de manera coherente y se revoque antes de liberar el respaldo. Las asignaciones sin procesar, los `List<Byte>` empaquetados y los búferes externos conservan la semántica de palabra máquina simple; las API externas siguen requiriendo su propia disposición explícita de escalares o registros.

### Mutación {#mutation}

| | |
|---|---|
| `xs.push(value)` | Añade un elemento al final. |
| `xs.try_push(value) -> Result<(), AllocError>` | Si falla el crecimiento, devuelve el error del asignador y conserva los elementos y la capacidad existentes. El valor rechazado se descarta (`drop`). |
| `xs.pop() -> Maybe<T>` | Extrae moviendo el último elemento. |
| `xs.pop_front() -> Maybe<T>` | Extrae moviendo el primer elemento. Una lista vacía devuelve `None`. |
| `xs.append(&mut other)` | Mueve todos los elementos al final en orden. La lista vaciada conserva su capacidad. |
| `xs.split_off(at) -> List<T>` | Mueve el sufijo que comienza en `at` a una nueva lista. |
| `xs.extract_if(predicate) -> List<T>` | Mueve los elementos que cumplen el predicado a una nueva lista. Ambas listas conservan su orden original. Si el predicado entra en pánico, la lista origen conserva todos sus elementos. |
| `xs.insert(index, value)` | Mueve el valor dentro de la lista y desplaza los elementos siguientes una posición a la derecha. |
| `xs.remove(index) -> T` | Extrae moviendo el elemento almacenado y desplaza los elementos siguientes a la izquierda. Las referencias transportadas por el valor devuelto siguen tomando prestados sus referentes originales. |
| `xs.swap_remove(index) -> T` | Extrae moviendo el elemento en `index` y rellena el hueco con el último elemento en tiempo O(1). |
| `xs.swap(i, j)` | Intercambia dos elementos en su sitio. Índices iguales dejan la lista sin cambios. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | extiende desde un iterador |
| `xs.retain(\|x\| pred(x))` | conserva solo los elementos que coinciden |
| `xs.dedup()` | elimina duplicados consecutivos (`T: Eq`) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | `T: Ord` |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | `T: Ord`, más rápido, no estable |
| `xs.reverse()` |  |
| `xs.fill(&value)` | Toma prestado el valor (`&T`) y lo clona una vez por elemento. Requiere `T: Clone`. |
| `xs.fill_with(\|\| make())` | Llama al generador una vez por elemento. Una lista vacía realiza cero llamadas. |
| `xs.resize(new_len, value)` | `T: Clone` |

Tanto `swap` como `swap_remove` entran en pánico con un índice fuera de límites. Su
receptor `@noescape &mut self` limita el préstamo exclusivo de la lista a
la llamada. Si elimina un elemento de una `List<&Int>`, la referencia devuelta
sigue tomando prestado el entero original.

### Cortes (`slicing`) {#slicing}

```verum
xs[a..b]              // entra en pánico si el rango está fuera de límites
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Para `T: Clone`, `xs.take(n)`, `xs.skip(n)` y `xs.slice(start, end)` devuelven cada uno
una `List<T>` de propiedad independiente. Llaman al método `clone()` del elemento
una vez por posición seleccionada, en el orden de origen. Un resultado vacío no llama a ningún
método del elemento. Ambos límites de `slice` se ajustan a los límites de la lista y el
extremo final es exclusivo.

### Iteración {#iteration}

```verum
xs.iter()                 // ListIter<T>      perezoso, Item = &T
xs.iter_mut()             // ListIterMut<T>   perezoso, Item = &mut T
xs.into_iter()            // IntoList<T>      perezoso, Item = T; consume xs
xs.drain(start, end)      // Drain<T> posee el rango eliminado, Item = T

xs.chunks(n)              // List<List<T>>    MATERIALIZADO
xs.chunks_exact(n)        // List<List<T>>    MATERIALIZADO, el resto SE DESCARTA
xs.chunks_exact_remainder(n)  // List<T>      la parte que chunks_exact descarta
xs.windows(n)             // List<List<T>>    MATERIALIZADO
xs.enumerate()            // List<(Int, T)>   MATERIALIZADO
```

Un iterador de lista con propiedad mueve sus elementos. Para una `List<(Int, &Int)>`, cada par conserva su referencia al entero original. Recolectar estos pares preserva ambas referencias en su orden original.

:::caution{title="Algunos de estos devuelven direcciones del montículo en lugar de elementos"}
Comprobado en Nivel 0 sobre `[1, 2, 3, 4]`, y la división no está
donde cabría esperar:

| Responden correctamente | Responden con punteros o algo peor |
|---|---|
| `chunks(2)`, `windows(2)` | `chunks_exact(2)`, `rchunks(2)` |
| `take(2)`, `skip(2)`, `filter`, `find` | `tail()`, `intersperse(0)`, `unique()` |
| `product()`, `is_sorted()`, `xs[i]` | `reduce(+)`, `take_while`, `split_first()` |

```text
xs.intersperse(0)   ->  [39989593984, 0, 39989593992, 0, 39989594000]
xs.split_first()    ->  Some(mysql)
xs.take_while(|x| *x < 3)  ->  []
```

`split_first` está leyendo una cadena sin relación desde el montículo. Las
longitudes y los separadores son correctos en todo momento, que es lo que hace que
esto pase desapercibido en una prueba superficial: solo los ELEMENTOS son erróneos.

**Por qué la división cae donde cae.** Aunque `List<T>` declara `{ len: Int, cap: Int, ptr: *mut T }`, los cuerpos de la biblioteca estándar en VBC de Nivel 0 que indexan directamente a partir del campo puntero sin procesar aún pueden resolver los elementos de forma errónea, mientras que los métodos que responden correctamente son interceptados de forma nativa por el intérprete, de modo que sus cuerpos nunca llegan a ejecutarse. Hay 41 interceptaciones de este tipo frente a 96 métodos que tocan el puntero.

Hasta que eso se corrija, prefiera las variantes interceptadas arriba indicadas y compruebe
cualquier método que devuelva listas del que dependa imprimiéndolo una vez.
:::

`xs.drain(start, end)` elimina el rango semiabierto de inmediato. La lista
puede usarse mientras sus elementos eliminados se consumen desde cualquiera de los extremos.
Descartar el iterador libera cada elemento restante una sola vez. Ambos límites
deben satisfacer `0 <= start <= end <= xs.len()`. Un rango vacío deja la
lista intacta.

**El grupo inferior asigna memoria.** `List` no implementa `Iterator`:
`chunks`, `windows` y `enumerate` son métodos sobre la propia `List` y cada
uno construye todo el resultado antes de devolverlo, por lo que `xs.chunks(n)` sobre una
lista de un millón de elementos asigna bloques por valor de un millón de elementos,
los consuma o no todos. Las formas perezosas existen y se alcanzan
a través de `iter()`, que sí implementa `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — perezoso
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — perezoso
xs.iter().enumerate()     // perezoso
```

### Búsqueda {#searching}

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

### Conversión {#conversion}

```verum
xs.as_slice() -> &[T]
xs.as_mut_slice() -> &mut [T]
xs.clone()      // clona en una nueva List
```

### Ejemplo {#example}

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

### Error común — `swap_remove` destruye el orden {#pitfall-swapremove-destroys-order}

`swap_remove(i)` es O(1) porque intercambia con el último elemento. Si
el orden importa, use `remove(i)` (O(n)).

---

## `Map<K, V>` — mapa hash {#map-hash-map}

Mapa hash con `K: Hash + Eq`. La
[implementación fuente](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
utiliza sondeo Robin Hood; el intérprete usa una representación en tiempo de ejecución distinta. Véase
[Soporte de Map](#map-support) para conocer las limitaciones resultantes de la API.

Dos mapas se comparan como iguales cuando contienen las mismas claves y cada valor
correspondiente es igual, con independencia del orden de inserción. `V: PartialEq` admite
la comparación. `V: Eq` aporta además igualdad reflexiva al mapa. Las claves y los
valores pueden participar sin implementar `Debug`.

Las signaturas y formas de llamada de esta sección son extractos de referencia,
no programas autónomos. Para ver un ejemplo completo de búsqueda, consulte la
[guía práctica de colecciones](/es/docs/cookbook/collections#map-values-and-mutable-access).

### Construcción {#construction-1}

```verum
Map.new() -> Map<K, V>
Map.with_capacity(capacity) -> Map<K, V>
Map.from(pairs: [(K, V); _])
let m: Map<Text, Int> = Map.from([("a", 1), ("b", 2)]);
```

### Tamaño {#size}

```verum
m.len()    m.is_empty()    m.capacity()
m.reserve(additional)      m.shrink_to_fit()
```

### Acceso {#access-1}

```verum
m.get(key) -> Maybe<V>
m.get_mut(&key) -> Maybe<&mut V>
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // entra en pánico si falta
```

`get` toma su clave por valor y devuelve `V` dentro de `Maybe`; no
devuelve una referencia a la ranura de valor del mapa. Esto no promete una
copia profunda: los valores que contienen referencias pueden seguir generando alias con otros objetos.
`get_mut` toma prestada la clave y, cuando está presente, devuelve una referencia mutable
al valor almacenado. Reemplazar `*value` a través de esa referencia actualiza
el mapa original.

Mantenga vivo el mapa y finalice el préstamo devuelto antes de insertar,
eliminar o limpiar entradas, reservar capacidad, reducir el tamaño o reconstruir
de otro modo su tabla. Estas operaciones pueden eliminar o reubicar ranuras.
Cambiar el valor almacenado mediante `&mut V` no permite un cambio concurrente
en la estructura del mapa. Esto es un requisito de validez; no constituye
una afirmación de que todo uso de referencia obsoleta se detecte.

### Mutación {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // devuelve el valor anterior si existía
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter produce (K, V)
```

Con `m.insert_if_absent(key, value)`, una clave vacante devuelve `Result.Ok` con una referencia mutable al valor recién almacenado. Una clave duplicada preserva la clave y el valor almacenados. En ese caso `Result.Err` devuelve el valor suministrado al llamador. Finalice el préstamo mutable antes de eliminar entradas o reservar capacidad.

### Soporte de Map {#map-support}

Las comprobaciones focalizadas en el intérprete cubren claves presentes y ausentes, reemplazo escalar
mediante `get_mut` y mutación dentro de valores de variantes anidadas. Un `get` posterior
observa la entrada modificada. Esto no establece un soporte completo de `Map`.

Los métodos del código fuente y la representación en tiempo de ejecución no comparten una misma
disposición de entradas: el código fuente usa ranuras que contienen clave, valor, hash y distancia de
sondeo, mientras que el intérprete almacena pares clave/valor.

La API de entradas y otros métodos que acceden a la disposición del código fuente, incluidos
`get_key_value` y `remove_entry`, siguen incompletos. Los fallos no se
limitan a mapas vacíos. Que `get` tenga éxito no garantiza que estos
métodos puedan leer correctamente la misma tabla. Los auxiliares de iteradores y la copia de mapas
también tienen limitaciones independientes enumeradas en [defectos abiertos](#open-defects-in-collections).

Use `get` o `get_or` seguido de `insert` para código de inserción o actualización;
la [guía práctica](../cookbook/collections.md#the-entry-api) muestra este patrón.
Estos resultados en el intérprete no establecen soporte nativo AOT, soporte general
de la API de entradas ni la aplicación de todas las reglas de invalidación de préstamos.

### API de entradas — insertar o actualizar sin doble búsqueda {#entry-api-insert-or-update-without-double-lookup}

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

// Solo en Occupied:
occ.get() / occ.get_mut() / occ.into_mut()
occ.insert(value) -> V             // devuelve el anterior
occ.remove() -> V
occ.remove_entry() -> (K, V)
```

### Iteración {#iteration-1}

| Método | Iterador | Elemento |
|---|---|---|
| `iter()` | `MapIter<K, V>` | `(&K, &V)` |
| `iter_mut()` | `MapIterMut<K, V>` | `(&K, &mut V)` |
| `into_iter()` | `MapIntoIter<K, V>` | `(K, V)`; consume el mapa |
| `keys()` | `MapKeys<K, V>` | `&K` |
| `values()` | `MapValues<K, V>` | `&V` |
| `values_mut()` | `MapValuesMut<K, V>` | `&mut V` |
| `drain()` | `MapDrain<K, V>` | `(K, V)`; consume las entradas |

Cada llamada a `next()` en un drenado de mapa (`drain`) mueve una clave y un valor ocupados al llamador. Descartar el drenado antes de tiempo descarta las entradas restantes. El mapa vacío conserva su capacidad para inserciones posteriores.

`keys()` y `values()` devuelven iteradores. Llame a `next()` para hacerlos avanzar;
el agotamiento devuelve `Maybe.None`. `keys_list()` y `values_list()` recolectan
valores propios en listas y requieren `Clone` para el tipo de elemento correspondiente.
Para un iterador de claves o valores, `len()` cuenta las entradas aún disponibles.
Una llamada exitosa a `next()` reduce ese conteo en uno. Un iterador sobre un mapa vacío
tiene longitud cero.
Estas operaciones cuentan con cobertura en el intérprete para mapas poblados y vacíos.

El intérprete lee ambos campos en su sitio y calcula `76` en este ejemplo.
En macOS el programa nativo termina con un fallo de segmentación.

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

**El orden de iteración es NO ESPECIFICADO.** `Map` usa direccionamiento abierto con
lápidas (`tombstones`) y `resize` desplaza entradas, por lo que el orden depende de los
hashes y del historial de inserciones — por ejemplo, insertar
`zebra, apple, mango, kiwi` e iterar las claves puede producir
`mango kiwi apple zebra`. Nada en `core/collections/map.vr` promete
lo contrario, y la implementación de `Hash` que sigue es deliberadamente independiente del orden
por el mismo motivo. Ordene las claves cuando necesite un orden y nunca
compare la iteración de un `Map` contra un literal en una prueba.

La iteración compartida mantiene la propiedad en el mapa. Las claves y los valores afines pueden
inspeccionarse a través de las referencias devueltas, incluso cuando varias claves comparten un
hash. `into_iter()` transfiere la propiedad de cada clave y valor al llamador.

`iter_mut()` toma prestado el mapa de forma exclusiva y produce una clave compartida y un valor
mutable. Una escritura a través del valor devuelto cambia la entrada vista por `get()`.
`values_mut()` produce únicamente el valor mutable. Mantenga vivo el mapa hasta que su
iterador y sus entradas prestadas hayan terminado. `drain()` elimina las entradas
y produce pares propios.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Ejemplos breves de la API de entradas {#entry-api-sketches}

Estos ejemplos breves de referencia describen la API de entradas declarada y mantienen la
[limitación del intérprete](#map-support) mencionada arriba.

```verum
// contar palabras
let mut freq: Map<Text, Int> = Map.new();
for w in text.split_whitespace() {
    *freq.entry(w.to_string()).or_insert(0) += 1;
}

// agrupar por clave
let mut groups: Map<Int, List<User>> = Map.new();
for u in users {
    groups.entry(u.dept).or_insert_with(List.new).push(u);
}

// insertar o actualizar
match map.entry(key) {
    MapEntry.Occupied(mut e) => *e.get_mut() += 1,
    MapEntry.Vacant(e) => { e.insert(1); }
}
```

### Error común — mutar mientras se itera {#pitfall-mutating-while-iterating}

No inserte, elimine, limpie ni redimensione el mapa mientras su iterador esté en
uso. Recolecte los cambios y aplíquelos después de la iteración, o utilice `retain`.

---

## `Set<T>` — conjunto hash {#set-hash-set}

`T: Hash + Eq`.

### Construcción {#construction-2}

| Constructor | Resultado |
|---|---|
| `Set.new()` | Un conjunto vacío |
| `Set.with_capacity(cap)` | Un conjunto vacío con espacio para al menos `cap` elementos |
| `Set.from(values)` | Un conjunto que contiene los valores distintos del arreglo |

### Tamaño y acceso {#size-access}

```verum
s.len()  s.is_empty()  s.capacity()
s.contains(v) -> Bool
s.get(&v) -> Maybe<&T>         // devuelve el valor almacenado
```

`s.iter()` toma prestado el conjunto y tiene tipo de elemento `&T`. Tanto `s.into_iter()`
como `s.drain()` producen elementos propios. Insertar un duplicado devuelve `false`
y preserva la clave almacenada. Clonar un conjunto cuyos elementos implementan `Clone`
produce un conjunto independiente. En macOS, los programas nativos que crean y
copian un `Set<Text>` o almacenan claves con un destructor personalizado pueden terminar
durante la ejecución.

Un drenado de conjunto (`drain`) omite las claves eliminadas. Tras el agotamiento, las llamadas posteriores a `next()` devuelven `Maybe.None`.

`find(predicate)` devuelve `Maybe.Some` con la primera clave coincidente en orden de recorrido, o `Maybe.None` cuando el predicado no coincide con ninguna clave. La referencia devuelta toma prestada la clave almacenada del conjunto.

### Mutación {#mutation-2}

```verum
s.insert(value) -> Bool        // true si era nuevo
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // elimina y devuelve el valor almacenado
s.replace(value) -> Maybe<T>   // reemplaza si está presente
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` inserta una clave ausente y devuelve `Maybe.None`. Para una clave igual, el conjunto almacena la clave entrante y devuelve la clave anterior en `Maybe.Some`.
`into_list()` consume el conjunto y devuelve sus claves en un orden no especificado. La lista conserva la propiedad de cada clave almacenada.
Ambas operaciones aceptan claves afines que implementen `Hash` y `Eq`.

### Álgebra de conjuntos {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — un conjunto NUEVO, no un iterador
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Los cuatro devuelven directamente un `Set<T>`**, construido de forma inmediata (`eager`): `union` clona
`self` e inserta los elementos del otro lado. No son vistas perezosas,
no hay nada sobre lo que llamar a `.collect()` y `Set<T>` no tiene `.copied()`. Cada uno
por tanto requiere `T: Clone`.

`a.extend_from_set(&b)` añade claves y preserva el representante en `a` cuando los conjuntos contienen claves iguales. `a.remove_from_set(&b)` elimina sus claves comunes. `a.symmetric_difference_update(&b)` elimina las claves comunes y añade las claves que solo están en `b`. Cada actualización toma prestado el conjunto fuente mientras dura la llamada.

La intersección en su sitio `a.retain_from_set(&b)` elimina cada clave de `a` que no tenga una clave igual en `b`. Cada clave superviviente conserva su valor original en el conjunto receptor. Esta operación también acepta claves afines.

### Ejemplo {#example-1}

```verum
let a: Set<Int> = Set.from([1, 2, 3, 4]);
let b: Set<Int> = Set.from([3, 4, 5, 6]);

let union: Set<Int>      = a.union(&b);                 // {1,2,3,4,5,6}
let intersect: Set<Int>  = a.intersection(&b);          // {3,4}
let diff: Set<Int>       = a.difference(&b);            // {1,2}
```

### Implementaciones de protocolos {#protocol-implementations}

```verum
implement<T: Hash + Eq + Clone>     Clone        for Set<T>;
implement<T: Hash + Eq>             Default      for Set<T>;
implement<T: Hash + Eq>             PartialEq    for Set<T>;
implement<T: Hash + Eq>             Eq           for Set<T>;
implement<T: Hash + Eq>             Hash         for Set<T>;  // independiente del orden
implement<T: Hash + Eq + Debug>     Debug        for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display      for Set<T>;  // {a, b, c}
implement<T: Hash + Eq>             IntoIterator for Set<T>;
implement<T: Hash + Eq>             FromIterator<T> for Set<T>;
implement<T: Hash + Eq>             Extend<T>    for Set<T>;
implement<T: Hash + Eq>             From<List<T>> for Set<T>;
implement<T: Hash + Eq>             Length       for Set<T>;
// Además de operadores de conjuntos sobre &Set<T>: BitOr (|), BitAnd (&), Sub (-), BitXor (^)
// y asignaciones en el lugar BitOrAssign, BitAndAssign, SubAssign, BitXorAssign.
```

Las implementaciones de `Eq` y `Hash` son independientes del orden: dos conjuntos con los
mismos elementos pero distinto orden de inserción se comparan como iguales y generan el mismo
hash. La implementación delega en el
`Map<T, ()>` subyacente, de modo que la semántica de conjuntos se deduce de forma natural de los
invariantes independientes del orden del mapa.

---

## `Multiset<T>` — bolsa hash con multiplicidades {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Generalización de `Set<T>`: cada elemento lleva
una **multiplicidad** entera ≥ 1. Insertar un valor ya presente →
la multiplicidad se incrementa; eliminar → se decrementa; al llegar a cero se desaloja
la entrada.

Respaldado por `Map<T, Int>` exactamente igual que `Set<T>` está respaldado por
`Map<T, ()>` — mismo hashing Robin-Hood, mismas operaciones por elemento en tiempo O(1) amortizado.

### Dos tamaños distintos {#two-distinct-sizes}

Los multiconjuntos tienen dos nociones naturales de «tamaño», ambas expuestas:

| Método | Devuelve | Costo |
|---|---|---|
| `distinct_len()` | número de elementos únicos (= \|soporte\|) | O(1) |
| `cardinality()` | suma de multiplicidades (Σ conteos) | O(1) — en caché |

El método obsoleto `len()` **no** se proporciona para forzar la elección:
`Set.len()` tiene una única respuesta, `Multiset.len()` tendría dos; hacer que
el llamador elija evita errores silenciosos por tamaño incorrecto.

### Construcción {#construction-3}

| Constructor | Comportamiento |
|---|---|
| `Multiset.new()` | Crea una bolsa vacía. |
| `Multiset.with_capacity(cap)` | Preasigna cubetas para claves distintas. |
| `Multiset.try_with_capacity(cap)` | Devuelve la bolsa o un `AllocError`. Un desbordamiento de capacidad conserva el tamaño solicitado. |
| `Multiset.from(values)` | Toma un arreglo de claves y cuenta cada ocurrencia. |
| `Multiset.from_counts(pairs)` | Toma un arreglo de pares de clave y conteo. Los conteos positivos se suman. Los conteos cero y negativos no aportan nada. |

Ambos constructores a partir de arreglos toman propiedad de sus claves. Las claves necesitan `Hash + Eq`. Las búsquedas y eliminaciones prestadas también funcionan para claves sin una implementación de `Clone`.

```verum
let mut bag: Multiset<Int> = Multiset.from_counts([(2, 3), (2, 2), (7, 0)]);
assert_eq(bag.cardinality(), 5);
assert_eq(bag.distinct_len(), 1);
assert_eq(bag.remove_n(&2, 2), 3);
```

### Acceso {#access-2}

```verum
m.distinct_len() -> Int        // |soporte|
m.cardinality()  -> Int        // Σ multiplicidades
m.is_empty()                   // cardinality == 0
m.count(&v) -> Int             // multiplicidad de v (0 si está ausente)
m.contains(&v) -> Bool         // count(v) > 0
```

### Mutación {#mutation-3}

```verum
m.insert(value)            -> Int      // devuelve la nueva multiplicidad
m.insert_n(value, n)       -> Int      // incrementa en n; n ≤ 0 no hace nada
m.remove(&value)           -> Int      // decrementa en 1; satura en 0
m.remove_n(&value, n)      -> Int      // decrementa en n; satura
m.remove_all(&value)       -> Int      // desaloja por completo; devuelve el conteo desalojado
m.clear()
m.retain(|v, count| pred(v, count))    // mantiene `cardinality` consistente
```

Sus homólogos falibles (`try_insert`, `try_insert_n`, `try_reserve`)
devuelven `Result<_, AllocError>` en lugar de entrar en pánico al crecer.

### Operaciones algebraicas {#algebraic-operations}

Álgebra estándar de multiconjuntos (Knuth TAOCP §4.6.3) sobre (ℕ, +, max, min):

| Op | Semántica por elemento | Notación |
|---|---|---|
| `union(&other)` | max(count_a, count_b) | A ∪ B |
| `intersection(&other)` | min(count_a, count_b) | A ∩ B |
| `sum(&other)` | count_a + count_b | A ⊎ B (suma disjunta de multiconjuntos) |
| `difference(&other)` | max(0, count_a − count_b) | A − B |

`is_subset / is_superset / is_disjoint` siguen las definiciones de multiconjuntos
(multiplicidad de cada elemento ≤, ≥, y sin soporte compartido, respectivamente).

### Iteración {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distintos + multiplicidad
m.distinct_iter()              // Iterator<&T>                  — solo distintos
m.to_list()       -> List<T>   // expande por multiplicidad (entradas de cardinality)
m.to_count_list() -> List<(T, Int)>   // (elemento, conteo) sin expansión
```

Ambos cursores prestan las claves almacenadas. Crear otra bolsa propia con los métodos algebraicos o expandir su contenido con `to_list` o `to_count_list` requiere `T: Clone`.

Si un predicado de `retain` lanza una excepción, las entradas ya rechazadas permanecen eliminadas. La bolsa conserva la multiplicidad total correcta de las claves supervivientes.

En macOS, añadir tres ocurrencias de una clave afín ya presente dos veces puede devolver una multiplicidad incorrecta en un ejecutable nativo. El intérprete devuelve cinco.

### Estadísticas {#statistics}

```verum
m.mode() -> Maybe<&T>          // elemento con mayor multiplicidad (empates resueltos arbitrariamente)
```

### Cuándo elegir Multiset frente a Set {#when-to-choose-multiset-vs-set}

* **Set** — solo identidad / pertenencia; «¿está x presente?».
* **Multiset** — conteo de frecuencias; «¿cuántas veces ha ocurrido x?». Agregaciones estadísticas, deduplicación con conteos, semántica de bolsas MVCC, estructuras simpliciales-multiconjunto, multiconjuntos de subholones en holones fractales.

### Implementaciones de protocolos {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone     for Multiset<T>;
implement<T: Hash + Eq>         PartialEq for Multiset<T>;
implement<T: Hash + Eq>         Eq        for Multiset<T>;   // cada elemento con la misma multiplicidad
implement<T: Hash + Eq + Debug> Debug     for Multiset<T>;   // Multiset {a×2, b×3}
```

La igualdad de `Multiset` es estructural: mismo soporte, misma multiplicidad por
elemento. Dos multiconjuntos con los mismos elementos pero distinto
orden de inserción se comparan como iguales.

---

## `Deque<T>` — cola doblemente terminada {#deque-double-ended-queue}

Búfer circular. Inserción/extracción en O(1) en ambos extremos.

| Constructor | Comportamiento |
|---|---|
| `Deque.new()` | Crea una cola doble vacía. |
| `Deque.with_capacity(cap)` | Preasigna espacio para al menos `cap` elementos (entra en pánico si falla la asignación). |
| `Deque.try_with_capacity(cap)` | Preasignación falible que devuelve `Maybe<Deque<T>>`. |
| `Deque.from(list)` | Mueve los elementos de una `List<T>` propia (`From<List<T>>`). |
| `Deque.from_list(&list)` | Clona los elementos de una `List<T>` prestada (`T: Clone`). |
| `Deque.from_iter(iter)` | Construye una cola doble consumiendo cualquier `Iterator<Item = T>`. |
| `deque(&[1, 2, 3])` | Función auxiliar práctica (reexportada en `core.collections`) que clona desde un slice (`T: Clone`). |

```verum
q.len()  q.is_empty()  q.capacity()
q.push_front(v)   q.push_back(v)
q.pop_front() -> Maybe<T>
q.pop_back()  -> Maybe<T>
q.front() / q.back() -> Maybe<T>
q.front_mut() / q.back_mut() -> Maybe<&mut T>

q.get(i) / q.get_mut(i)   // 0 = frente
q[i]                      // entra en pánico si está fuera de límites
q.iter() / q.iter_mut() / q.into_iter() / q.drain()
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

`Deque<T>` implementa `Drop`, `Clone`, `IntoIterator`, `Default`, `Ord`,
`Hash`, `PartialEq`, `Eq`, `Debug`, `Display`, `FromIterator`, `Extend`,
`Index<Int>`, `IndexMut<Int>`, `From<List<T>>` y `Length`.

Úsese como FIFO (`push_back` + `pop_front`) o LIFO (`push_back` + `pop_back`).

Eliminar un elemento del frente de una `Deque<&Int>` devuelve la referencia
almacenada. Esa referencia puede sobrevivir a la cola doble cuando su referente lo hace.
Devolver una referencia a un entero local que entró en la cola es rechazado.

`Deque.from_iter(cursor)` consume el cursor y añade cada elemento en el orden
devuelto por `next()`. Una cola doble puede conservar referencias que el cursor mantenía hacia valores
externos. Una referencia hacia el cursor consumido sobreviviría a su almacenamiento y es
rechazada.

`q.split_off(at)` mueve el sufijo a una nueva cola doble en su orden original.
Los primeros `at` elementos permanecen en `q`. La división admite elementos afines y
entra en pánico si `at` es negativo o supera `q.len()`.

`q.truncate(n)` descarta los elementos sobrantes del final y conserva la capacidad
asignada. Una longitud negativa vacía la cola doble.

`q.resize(n, &value)` llama a `value.clone()` una vez por cada elemento añadido. Reducir
descarta elementos del final. `q.intersperse(&separator)` clona los elementos
en una nueva cola doble e inserta un clon del separador entre cada par.
Un clon puede conservar una referencia a su origen, por lo que el ejemplar prestado debe
sobrevivir a cualquier referencia de ese tipo en el resultado.

`q.fold(seed, step)` visita los elementos de adelante hacia atrás. Cada llamada a `step`
toma el acumulador anterior por valor y toma prestado el elemento actual.
Una cola doble vacía devuelve la semilla (`seed`). Las referencias transportadas por la semilla, prestadas
de un elemento o capturadas por la función de retorno conservan sus tiempos de vida originales.

`q.is_sorted()` compara elementos adyacentes en orden lógico. La función de comparación
pasada a `is_sorted_by` y la función de clave pasada a
`is_sorted_by_key` toman prestados los elementos originales. Estas operaciones también funcionan
con elementos afines.

`q.extract_if(predicate)` visita cada elemento de adelante hacia atrás. Mueve
los elementos coincidentes a una lista y conserva los demás en la cola doble. Ambos mantienen
su orden original. Si el predicado lanza una excepción, cada elemento permanece en su
ranura original.

`q.dedup()` conserva el primer elemento en cada secuencia contigua de valores iguales y devuelve
el número de eliminados. `dedup_by` suministra la prueba de igualdad y `dedup_by_key`
compara las claves del último elemento retenido y del elemento actual.
Si una función de comparación o de clave lanza una excepción, la cola doble conserva todos sus elementos
originales en orden.

---

## `BinaryHeap<T>` / `MinHeap<T>` — cola de prioridad {#binaryheap-minheap-priority-queue}

Montículo máximo (`max-heap`): `BinaryHeap<T>`. Montículo mínimo (`min-heap`): `MinHeap<T>`. `T: Ord`.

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
BinaryHeap.from_list(list)   // construye el montículo en O(n)

h.len()  h.is_empty()  h.capacity()
h.push(v)       h.pop() -> Maybe<T>
h.peek() -> Maybe<&T>
h.peek_mut() -> Maybe<PeekMut<T>>
h.clear()
h.drain()                 // drenado sin orden; HeapDrain
h.drain_sorted()          // produce en orden del montículo; HeapDrainSorted
h.into_sorted_list() -> List<T>   // ascendente; `to_list` mantiene el orden del montículo
h.iter()                  // sin orden
```

`push_pop(value)` devuelve la entrada cuando el montículo está vacío o la entrada tiene un rango al
menos tan alto como su máximo actual. En caso contrario devuelve el máximo anterior y
conserva la entrada. `replace(value)` siempre conserva la entrada y devuelve el máximo
anterior como `Maybe<T>`. En un montículo no vacío, `PeekMut.replace(value)` consume
la guarda y devuelve el máximo anterior directamente. Las tres operaciones transfieren
la propiedad del elemento devuelto y aceptan valores afines que implementen `Ord`.

`BinaryHeap.from_list(items)` consume la lista y construye el montículo en su
asignación existente en tiempo lineal. `into_sorted_list()` devuelve los elementos
en orden ascendente en esa asignación. Estas operaciones y
`heap.extract_if(predicate)` mueven elementos, incluidos valores afines.
La extracción restaura el orden del montículo para los elementos retenidos. Si el predicado
entra en pánico, el montículo conserva todos sus elementos.

`BinaryHeap.from_iter(cursor)` recolecta los elementos y construye un montículo en tiempo
lineal. `extend` y `try_extend` insertan elementos en el montículo existente. Los elementos
iguales conservan su multiplicidad al extraerse.

`heap.iter()` visita los elementos en el orden del montículo. La primera llamada a `next()` en un
montículo máximo no vacío produce una referencia a su elemento mayor. La referencia
toma prestado el montículo y puede sobrevivir al cursor local que la produjo.

`heap.top_k(k)` clona los elementos mayores en orden descendente.
`heap.bottom_k(k)` clona los menores en orden ascendente. Ambos devuelven una
lista vacía cuando `k <= 0` e incluyen duplicados.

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

### Montículo mínimo mediante envoltura {#min-heap-via-wrapping}

Para «mínimo por clave personalizada», envuelva los valores en `Reverse<T>`:

```verum
let mut h: BinaryHeap<Reverse<(Int, Text)>> = BinaryHeap.new();
h.push(Reverse.new((3, "three".to_string())));
h.push(Reverse.new((1, "one".to_string())));
let (k, v) = h.pop().unwrap().into_inner();  // (1, "one")
```

### Implementaciones de protocolos {#protocol-implementations-2}

| restricciones | protocolo | tipo | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `PartialEq` / `Eq` | `BinaryHeap<T>` | compara elementos en orden de prioridad |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | calcula el hash de los elementos en orden ascendente |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `From<List<T>>` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Length` | `BinaryHeap<T>` |  |

La igualdad y el hashing ordenan las posiciones de los elementos y dejan los montículos
intactos. Los montículos con los mismos elementos y multiplicidades se comparan como iguales y
producen el mismo hash aunque tengan distintos órdenes de inserción.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — colecciones ordenadas {#btreemap-btreeset-ordered}

Un árbol B mantiene las claves en el orden definido por `K: Ord`. Cada nodo aloja hasta once claves. Cuando un nodo se llena, la inserción lo divide y mueve la clave mediana y su valor al padre.

La inserción y la eliminación mueven claves y valores. Una clave afín necesita una implementación de `Ord` y el valor también puede ser afín. Una clave igual reemplaza el valor almacenado. `insert` devuelve el valor anterior en `Maybe.Some` y preserva el conteo de entradas. Insertar una clave nueva devuelve `Maybe.None`. `get(&key)` usa la misma ordenación y devuelve `Maybe.None` cuando la clave está ausente.

`get_mut(&key)` devuelve una referencia mutable al valor de una clave existente. Mutar el valor prestado actualiza la entrada en su sitio. `remove_entry(&key)` elimina la entrada cuya clave se compara igual al argumento. El par devuelto contiene la clave almacenada y su valor. Ambas operaciones devuelven `Maybe.None` cuando la clave está ausente. `pop_first()` elimina la entrada menor y `pop_last()` elimina la mayor.

`iter_mut()` visita las entradas en orden de clave. Cada par toma prestada su clave compartida y su valor mutable del mismo nodo del árbol. Actualizar el valor es visible mediante un `get` posterior, incluso cuando la clave ordena solo por uno de sus campos.

`keys_list()` clona las claves, `values_list()` clona los valores y `to_entries()` clona ambos campos de cada par. Las tres listas siguen la ordenación de las claves. Un clon puede tomar prestado un campo de la entrada almacenada. El árbol debe permanecer vivo mientras esa referencia esté en uso.

`filter` y `partition` llaman al predicado una vez por entrada en orden de clave. El filtrado clona únicamente las entradas que superan el predicado. `fold` visita las entradas en el mismo orden. Un valor transformado puede tomar prestado un campo de la entrada original. Mantenga vivo el árbol mientras utilice ese campo.

`into_iter()` consume el árbol y produce sus entradas almacenadas en orden de clave. Un mapa produce `(K, V)` y un conjunto produce `T`. Descartar el iterador descarta sus entradas restantes. Una referencia almacenada sigue siendo utilizable mientras su referente esté vivo. Use `iter()` para tomar prestadas entradas y conservar el árbol para operaciones posteriores.

`drain()` vacía el mapa y produce sus pares clave-valor almacenados en orden de clave. El mapa puede aceptar nuevas entradas mientras el iterador de drenado siga en uso. `into_keys()` y `into_values()` consumen el mapa y devuelven las claves o los valores almacenados en el mismo orden. `destination.append(&mut source)` mueve las entradas al destino y vacía el origen. Para claves iguales, el destino conserva su clave almacenada y toma el valor del origen.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Aquí `previous` es `Maybe.Some(34)`, `current` es `Maybe.Some(73)` y `prices.len()` es `1`.

### Operaciones comunes (tanto para BTreeMap como para BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` / `BTreeSet.remove(&v) -> Bool` | `BTreeSet.remove` requiere `T: Clone` |
| `.get(&k) -> Maybe<V>` / `BTreeSet.get(&v) -> Maybe<&T>` | `BTreeMap` también proporciona `.get_mut(&k) -> Maybe<&mut V>` |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | ordenado ascendente |
| `.keys() / .values() / .values_mut()` | solo mapa |
| `.into_iter()` | consume el árbol y produce entradas propias |
| `.drain()` | drena todas las entradas (`K: Clone, V: Clone` en mapa; `T: Clone` en conjunto) |
| `.retain(\|k, v\| pred) / \|v\| pred` | requiere `Clone` en las claves/valores retenidos |
| `.clear()` |  |

### Operaciones ordenadas {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // menor
m.last_key_value()  -> Maybe<(&K, &V)>    // mayor
m.pop_first() -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)
m.pop_last()  -> Maybe<(K, V)>            // K: Clone (BTreeSet -> Maybe<T>, T: Clone)

m.range(lo..hi)                  // iterador en rango (refs compartidas)
m.iter_mut()  m.values_mut()     // la iteración mutable abarca todo el mapa
m.split_off(&key) -> BTreeMap<K,V>   // divide en dos mitades (K: Clone, V: Clone)
```

### API de entradas {#entry-api}

Misma forma que la API de entradas de `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`), con `where K: Clone, V: Clone` en los métodos de
mutación de `BTreeEntry`.

### Ejemplo — métricas por ventana temporal {#example-windowed-metrics}

```verum
let mut by_ts: BTreeMap<Instant, Metric> = BTreeMap.new();
// … poblar …

let now = Instant.now();
let last_minute: List<&Metric> = by_ts
    .range((now - 1.mins())..=now)
    .map(|(_, m)| m)
    .collect();

let recent_total: Float = last_minute.iter().map(|m| m.value).sum();
```

### Guía de elección {#choice-guide}

| Necesidad | Usar |
|---|---|
| búsqueda por clave, cualquier orden | `Map<K,V>` (hash) |
| búsqueda por clave **+** iteración ordenada | `BTreeMap<K,V>` |
| pertenencia a conjunto, cualquier orden | `Set<T>` |
| pertenencia a conjunto **+** iteración ordenada / consultas por rango | `BTreeSet<T>` |
| cola FIFO/LIFO | `Deque<T>` |
| cola de prioridad | `BinaryHeap<T>` (o envuélvase en `Reverse` para montículo mínimo) |
| «solo una lista» | `List<T>` |

---


## Utilidades de slices (`slice.vr`) {#slice-utilities-slice-vr}

> **Estado: partial**.
> `&[T]` es el tipo a nivel de código fuente para una vista prestada de una secuencia
> contigua de `T`, pero en el entorno de ejecución VBC los receptores de tipo slice comparten
> la clase (`kind`) de `List`, por lo que los métodos declarados en `implement<T> [T] { ... }` que
> no están presentes también en `List<T>` se despachan mediante `CallM` y pueden fallar con
> `method 'List.<name>' not found`. La superficie operativa —los métodos
> con una implementación paralela en `List<T>`— cuenta con pruebas de conformidad
> bajo `--interp`:
>
> | Método | Conformidad |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | soportado |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | soportado |
> | `min`, `max`, `contains` | soportado |
> | `iter()` → `SliceIter.next()` | soportado |
>
> Los métodos exclusivos de slice —`eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`, `is_sorted`,
> `starts_with` / `ends_with`— siguen limitados porque `&[T]` comparte la clase
> de despacho en tiempo de ejecución de `List` en esos puntos de llamada.

`&[T]` es el tipo compartido para una «vista prestada de una secuencia contigua de
`T`». Los métodos `.iter()` y la indexación de todas las colecciones producen slices cuando tiene
sentido.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // deslizante, de tamaño n, Windows<T>
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iterador de subslices
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: Eq
s.starts_with(prefix) / s.ends_with(suffix)     // prefix/suffix: &[T]
s.as_ptr() -> &unsafe T          // puente inseguro (sin as_mut_ptr en [T])
```

`List<T>.as_slice()` y `List<T>.as_mut_slice()` le ofrecen `&[T]` /
`&mut [T]` para interoperar con funciones que aceptan slices.

### Intercambio de elementos entre ambas mitades {#exchanging-elements-across-a-split}

Para un slice mutable, `split_at_mut(middle)` devuelve la parte anterior a `middle`
y la parte que comienza allí. Ambas partes toman prestado al mismo propietario. Se puede pasar un elemento
de cada parte a `swap` en la misma llamada. Dividir en cero
deja la primera parte vacía. Dividir en la longitud deja vacía la segunda.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Un slice también tiene un método `swap(a, b)`. Ambos índices son relativos a ese
slice. Índices iguales dejan el elemento en su sitio, y cualquiera de los índices fuera del
slice dispara una aserción de límites.

### Búsqueda y ordenación en slices prestados {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` toma una consulta prestada y una función que extrae
una clave ordenada de cada elemento. El slice ya debe estar ordenado por esa
clave. Un acierto devuelve `Result.Ok(index)` en un elemento coincidente. Un fallo
devuelve `Result.Err(index)` en la posición de inserción, incluido cualquiera de los extremos.

`sort_by` y `sort_by_key` conservan el orden original de los elementos iguales.
Comparan elementos prestados y los mueven intercambiándolos, por lo que pueden participar elementos
y claves afines. Su almacenamiento temporal es proporcional a la
longitud del slice y guarda posiciones enteras.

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

`fill` toma prestado su donante y lo clona en cada elemento. Un entero como
`fill(42)` se toma prestado automáticamente. `copy_from` y `copy_from_slice`
requieren longitudes de slice iguales y elementos `Copy`.

`rows.as_slice().chunks(2)` toma prestado de `rows`. Con `[11, 13, 17]`,
las llamadas sucesivas a `next()` producen `[11, 13]`, luego `[17]` y después `Maybe.None`.
Aún puede leer el primer fragmento después de obtener el segundo mientras `rows`
permanezca viva. El intérprete también devuelve el primer fragmento exacto, ventana
deslizante o pieza delimitada por predicado.
En macOS, la compilación nativa también puede rechazar el destino del método de slice para
`binary_search_by_key` o la llamada al comparador en `sort_by`.


---

## Resumen de implementación {#implementation-summary}

| Colección | Implementación predeterminada | Notas |
|---|---|---|
| `List<T>` | búfer contiguo ampliable, factor = 2 | reemplazable mediante `@repr(contiguous, growth = N)` |
| `Map<K,V>` | sondeo Robin Hood en código fuente; almacenamiento distinto en el intérprete | Véase [Soporte de Map](#map-support); el código fuente y el intérprete utilizan representaciones de entrada distintas. |
| `Set<T>` | `Map<T, ()>` Robin Hood | envoltorio ligero sobre `Map<T, ()>`; hereda `Eq` y `Hash` independientes del orden |
| `Multiset<T>` | `Map<T, Int>` Robin Hood | total en caché `cardinality()` y conteo de distintos `distinct_len()` |
| `BTreeMap<K,V>` | árbol B de grado mínimo 6 | hasta once claves por nodo |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | ordenado por `T: Ord` |
| `BinaryHeap<T>` | montículo binario respaldado por arreglo | disposición binaria |
| `Deque<T>` | búfer circular | la rotación solo actualiza punteros |

## Comparación de complejidad {#complexity-comparison}

| Colección | Búsqueda / Acceso | Inserción | Eliminación | Extremos Push / Pop | Iteración ordenada |
|---|---|---|---|---|---|
| `List<T>` | `O(1)` por índice; `O(n)` búsqueda | `O(1)`* final, `O(n)` medio | `O(1)` final / `swap_remove`, `O(n)` ordenada | `O(1)`* final, `O(n)` frente | Orden de índice |
| `Deque<T>` | `O(1)` por índice | `O(1)`* frente/final, `O(n)` medio | `O(1)` frente/final, `O(n)` medio | `O(1)`* ambos extremos | Orden de inserción / cola |
| `Map<K, V>` | `O(1)` prom. | `O(1)`* prom. | `O(1)` prom. | — | No especificado |
| `Set<T>` | `O(1)` prom. | `O(1)`* prom. | `O(1)` prom. | — | No especificado |
| `Multiset<T>` | `O(1)` prom. | `O(1)`* prom. | `O(1)` prom. | — | No especificado |
| `BTreeMap<K, V>` / `BTreeSet<T>` | `O(log n)` | `O(log n)` | `O(log n)` | `O(log n)` mín/máx (`pop_first`/`pop_last`) | Orden ascendente `Ord` |
| `BinaryHeap<T>` / `MinHeap<T>` | `O(1)` consulta máx/mín | `O(log n)` | `O(log n)` extracción máx/mín | `O(log n)` | Mediante `drain_sorted` / `into_sorted_list` (`O(n log n)`) |
| `LruCache<K, V>` | `O(1)` prom. | `O(1)` prom. | `O(1)` prom. | `O(1)` desalojo LRU | Orden de recencia |
| `Trie<V>` | `O(\|key\|)` bytes | `O(\|key\|)` bytes | `O(\|key\|)` bytes | — | Recorrido por prefijos |
| `UnionFindInt` / `UnionFind<T>` | `O(α(n))`* (`find`), `O(log n)` (`representative`) | `O(1)` | — | — | — |
| `AliasSampler` | `O(1)` por extracción ponderada | `O(n)` construcción (`from_weights`) | — | — | — |

*\* Complejidad amortizada entre redimensionamientos o pasos de compresión de caminos.*

---

## Cachés {#caches}

### `LruCache<K, V>` {#lrucache}

Insertar una clave igual reemplaza su valor y devuelve el valor anterior.
`get(&mut self, key: &K) -> Maybe<V>` mueve la entrada coincidente a la posición
de uso más reciente y devuelve una copia propia (requiriendo `V: Clone`).
`get_mut(&mut self, @noescape key: &K) -> Maybe<&mut V>` marca igualmente una
clave presente como de uso más reciente y actualiza `hits()` / `misses()`, pero
toma prestado el valor almacenado de forma mutable en su sitio sin requerir
`V: Clone` — adecuado para actualizaciones en el lugar o valores con estado sin
`Clone` (el límite de clave `@noescape` mantiene el `&mut V` devuelto ligado
únicamente a `&mut self`; finalice el préstamo antes de mutar la caché mediante
`insert`, `remove` o `clear`).
`peek` deja la posición de la entrada sin cambios y devuelve una copia propia
(`V: Clone`). Las claves requieren `Hash + Eq`. `remove` transfiere el valor
almacenado al llamador, incluidos los valores afines.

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

`stats()` proporciona contadores de solo lectura `size()`, `hits()`, `misses()` y
`evicted()`. Ambas cachés ajustan las capacidades inferiores a uno a uno
y conservan sus contadores a través de `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` establece la capacidad y el
tiempo de vida predeterminado. `insert_with_ttl` establece el tiempo de vida de una entrada individual.
`get` comprueba el plazo monótono y devuelve una referencia al valor
almacenado mientras la entrada esté viva. Vincule la consulta antes de conservar un
`Maybe<&V>` tipado explícitamente y termine de usar la referencia antes de mutar la caché.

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

`purge_expired()` devuelve el número de entradas eliminadas. Una búsqueda o
purga que elimina una entrada expirada incrementa `expired()`. El desalojo por
capacidad incrementa `evicted()`. El resto de las estadísticas usa los mismos
accesores que `LruCache`.

En compilaciones nativas de macOS, el primer `insert(5, 19)` se completa en ambas
cachés y la LRU informa un tamaño de uno. El `get(&5)` posterior puede
dar un resultado incorrecto en cualquiera de las dos cachés. El intérprete recupera `19`
en ambas.

---

## Estructuras probabilísticas (sketches) {#probabilistic-sketches}

El trío Bloom / HLL / Count-Min — respuestas con memoria acotada a
«¿está X ahí?», «¿cuántos distintos?» y «¿con qué frecuencia?». Cada estructura
usa hashing con clave HMAC-SHA256 inicializado con claves por filtro procedentes
de un CSPRNG mediante `core.random.secure.fill_secure`, de modo que las entradas
adversariales no puedan sesgar los resultados más allá de la cota teórica de error.

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // elementos esperados
    1000,      // tasa de FP objetivo × 1,000,000 (0.1%)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // comprobación y activación atómica
bf.clear();                                 // se genera una nueva clave HMAC
```

Doble hashing de Kirsch-Mitzenmacher: una llamada HMAC → dos mitades de 64 bits
→ k desplazamientos de sondeo mediante `h1 + i × h2 mod m`. Operación
típica: ~150 ns de extremo a extremo.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, 0.81% de error
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Los sketches fusionables entre procesos comparten una clave de 32 bytes.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 con corrección de conteo lineal para rangos pequeños.
La precisión `p ∈ [MIN_PRECISION, MAX_PRECISION]` (`4..=16`) controla la
memoria y la exactitud; `DEFAULT_PRECISION` (`14`) coincide con el valor
predeterminado de `PFCOUNT` en Redis.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0.1% de error (ε) con 99.9% de confianza (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // puede sobreestimar, pero nunca subestimar
```

Cormode y Muthukrishnan 2005. Anchura w = ⌈e / ε⌉, profundidad d =
⌈ln(1/δ)⌉. Celdas `UInt32` saturantes — sin desbordamiento circular incluso en elementos
muy frecuentes por encima de 4000 millones de observaciones.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` ajusta la capacidad a al menos uno. `offer(item)` retiene
los primeros `capacity()` elementos. Una vez lleno, extrae un rango insesgado de la
fuente aleatoria del sistema operativo. Cuando el rango es inferior a la capacidad, el nuevo
elemento reemplaza esa ranura. El valor devuelto indica si esta oferta retuvo
el elemento. Tras observar `n` elementos, cada uno tiene probabilidad de retención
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

`len()` cuenta las muestras retenidas y `seen()` cuenta las llamadas aceptadas a
`offer`, incluidas las llamadas que descartaron sus entradas. El contador admite
todo el rango de `UInt64`. Ofrecer un elemento más después de `UInt64.MAX` observaciones
entra en pánico antes de que la muestra cambie.

`reset()` descarta los elementos retenidos, conserva la capacidad y reinicia el conteo
a cero. `take()` consume el reservorio y transfiere sus muestras, incluidos
registros afines, a una `List<T>` propia. Los elementos de muestra no necesitan `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 160 nodos virtuales por defecto (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Derivación de posiciones compatible con Ketama — las posiciones de los nodos virtuales
son `sha256(node_name + "-" + decimal(vnode_idx))[..8]` como `UInt64`
little-endian. Compatible a nivel de protocolo con Ketama de memcached, `ring_hash` de Redis
y el balanceador de carga `ring_hash` de Envoy.

Añadir/eliminar un nodo mueve solo `key_count / node_count`
entradas (la propiedad de hashing consistente). `nodes_for_key(key, N)`
devuelve N nodos distintos en orden de preferencia — primero el primario y
luego las réplicas.

---

## `AliasSampler` — muestreo ponderado en O(1) (`core.collections.alias_sampler`) {#aliassampler-o-1-weighted-sampling-core-collections-aliassampler}

El método del alias de Walker (construido mediante el algoritmo de dos colas en `O(n)` de Vose) extrae índices discretos a partir de pesos finitos no negativos arbitrarios en tiempo `O(1)` por extracción usando entropía CSPRNG (`random_u64` con muestreo por rechazo para eliminar el sesgo de módulo). Impórtelo explícitamente desde `core.collections.alias_sampler` (no reexportado en `core.collections`).

```verum
public type AliasError is
    | EmptyWeights
    | NonFiniteWeight(Int)
    | NegativeWeight(Int);

public type AliasSampler is { /* tablas de probabilidad + alias */ };

implement AliasSampler {
    public fn from_weights(weights: &[Float]) -> Result<AliasSampler, AliasError>;
    public fn sample(&self) -> Int;                           // índice en 0..self.len()
    public fn sample_from<T: Clone>(&self, items: &[T]) -> T; // clon del elemento muestreado
    public fn len(&self) -> Int;
}
```

`AliasError` implementa `Display`, `Debug`, `PartialEq` y `Eq`. Los pesos pueden no estar normalizados; un peso cero nunca se muestrea, mientras que un slice vacío o un vector con todos los pesos en cero devuelve `AliasError.EmptyWeights`.

```verum
mount core.collections.alias_sampler.{AliasSampler, AliasError};

fn pick_backend() -> Result<Text, AliasError> {
    let weights: [Float; 3] = [1.0, 3.0, 6.0];
    let sampler = AliasSampler.from_weights(&weights[..])?;
    let backends: [Text; 3] = ["canary".clone(), "eu-west".clone(), "us-east".clone()];
    Result.Ok(sampler.sample_from(&backends[..]))
}
```

:::note{title="Estado actual de conformidad"}
`core.collections.alias_sampler` tiene el estado **partial** en el inventario de conformidad: sus suites unitarias, de propiedades, de integración y de regresión pasan bajo el intérprete (variantes de `AliasError` y metadatos del muestreador), mientras que una paridad AOT nativa más amplia se rastrea por separado.
:::

---

## `UnionFindInt` y `UnionFind<T>` — conjuntos disjuntos (Union-Find) {#unionfindint-and-unionfind-disjoint-set-union}

Use un bosque de conjuntos disjuntos para rastrear componentes a medida que llegan aristas. Una unión exitosa fusiona dos componentes. Repetir la unión devuelve `false`. Las consultas pueden determinar la pertenencia, el tamaño del componente o el representante compartido por cada miembro.

### Claves enteras densas {#dense-integer-keys}

`UnionFindInt.new(n)` crea un componente para cada entero en `0..n`. Un préstamo compartido puede inspeccionar el bosque con `representative`. Con un préstamo exclusivo, `find` también comprime el camino, abaratando las consultas posteriores.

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

### Claves genéricas {#generic-keys}

`UnionFind<T>` acepta claves que implementan `Hash` y `Eq`. Almacena cada clave distinta una sola vez y resuelve las colisiones de hash mediante igualdad. Un bosque denso de enteros rastrea los componentes. Solo `find`, que devuelve una clave propia, requiere `T: Clone`.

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

`make` registra una clave y `union` registra ambos extremos. Las consultas tratan una clave no registrada como su propio singleton y dejan sin cambios el conteo de claves registradas. El representante puede cambiar después de una unión. Use `same_set` para comprobar la pertenencia.

### Costos de las operaciones {#operation-costs}

| Operación | Bosque denso |
| --- | --- |
| `representative` mediante un préstamo compartido | `O(log n)` en el peor caso mediante unión por rango |
| `find`, `union`, `same_set`, `component_size` | `O(α(n))` amortizado con compresión de caminos |
| `len`, `component_count` | `O(1)` |
| `clear` en `UnionFindInt` | `O(n)` |

Las operaciones genéricas también calculan el hash de cada clave consultada y comparan las claves que comparten su hash. Cuando todas las claves tienen el mismo hash, una búsqueda puede examinar todas las claves registradas.

---

## Defectos abiertos en colecciones {#open-defects-in-collections}

Los controles registrados sobre mapas poblados identifican tres familias de fallos.
Estos resultados se aplican a la superficie probada en el intérprete; no
establecen una cobertura nativa completa.

| Defecto | Dónde se manifiesta | Evidencia |
|---|---|---|
| El acceso a la disposición del código fuente puede fallar: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | incluye mapas poblados; importan el método y la ruta | fallos de acceso a campos; véase [Soporte de Map](#map-support) |
| `clone` y `partition` pueden provocar un trap | al copiar y particionar un mapa | una desreferencia nula en `Map.clone` y `Map.partition` |
| `extend` no encuentra `next` en su receptor en absoluto | al fusionar un mapa en otro | el mapa llega donde se esperaba un iterador |

`entry` también tiene un control con fallo en mapa poblado. Un mapa vacío no es una
explicación suficiente para el fallo.

Las operaciones básicas de búsqueda y actualización tienen cobertura en el intérprete. Esto no
establece la corrección para cada operación de entrada, auxiliar de iterador,
cambio de capacidad o ruta de ejecución nativa; consulte [Soporte de Map](#map-support).

Los iteradores de claves y valores, incluidos `keys_list()` y `values_list()`,
tienen cobertura de ejecución en el intérprete. La copia de mapas sigue siendo una limitación
aparte: `Data.merge` en `core.base.data` llama a `Map.clone` y puede
encontrarse con su fallo.

### Soluciones temporales {#workarounds}

`to_entries()` responde correctamente, por lo que una búsqueda que devuelva pares equivale a un filtro sobre él.
Para código con forma de `entry`, use `get` seguido de `insert` cuando una búsqueda
y actualización separadas se ajusten a la operación.

### Controles específicos operativos {#focused-working-controls}

Estos comportamientos cuentan con controles de ejecución individuales:

* **`Map.get` en un fallo de búsqueda** produce `Maybe.None`.
* **`Map.get_mut`** produce `Maybe.None` en un fallo de búsqueda y una referencia mutable
  en un acierto. El reemplazo escalar y la mutación de variantes anidadas son visibles
  mediante una búsqueda posterior en el intérprete.
* **`Map.contains_key`** responde `true` para una clave presente y `false` para
  una ausente.
* **Igualdad de `Text`** sobre literales idénticos byte a byte es `true`, y `false`
  sobre literales distintos.
* **`Text.from_utf8_unchecked`** construye un `Text` cuyo `as_bytes().len()`
  coincide con su `len()` — dos bytes entran, dos bytes salen.
* **`Reservoir.offer`** utiliza la entropía del sistema operativo proporcionada por `random_u64`.

Use los controles ejecutables y las auditorías enlazadas por módulo para evaluar la
API y el backend de ejecución pertinentes.

## Arquitectura de las colecciones {#collection-architecture}

La cobertura difiere entre los módulos de colecciones bajo el intérprete; la tabla
resume las superficies soportadas y las limitaciones conocidas.

| Módulo | Estado | Limitaciones conocidas |
|---|---|---|
| `lru` | estable | — |
| `deque` | estable | — |
| `reservoir` | utilizable | [Reservoir](#reservoir) describe reemplazo, transferencia y desbordamiento del conteo. |
| `toposort` | parcial | [Colecciones de grafos](#graph-collections) describe la ordenación y la cobertura nativa en macOS. |
| `heap` | utilizable | `Heap.into_inner` no despacha sobre un receptor genérico |
| `set` | utilizable | `into_list` y `extract_if` |
| `map` | parcial | [Soporte de Map](#map-support) describe las limitaciones de búsqueda, mutación, entradas e iteradores. |
| `list` | utilizable | `List.of`, `from_elem`, `fill` y los auxiliares de barajado |
| `slice` | utilizable | `position` despacha al método equivocado |
| `multiset` | limitado | `iter()` no despacha a través del envoltorio |
| `trie` | parcial | El intérprete admite operaciones exactas y por prefijo. La ejecución nativa en macOS tiene límites para claves de arreglo fijo y búsqueda del prefijo más largo. [Trie de bytes](#byte-trie) |
| `btree` | parcial | El intérprete admite inserción, búsqueda mutable, eliminación de entradas almacenadas y extracción de ambos extremos a través de divisiones y fusiones de nodos. La ejecución nativa en macOS puede fallar durante un programa que hace crecer el mapa a lo largo de varias divisiones de nodos. |
| `bloom` / `hyperloglog` / `count_min` | limitado | el auxiliar de hashing que comparten no se resuelve a través de los límites de módulo |
| `alias_sampler` | limitado | la construcción está bloqueada por el mismo defecto de resolución |

Las tres estructuras probabilísticas y `alias_sampler` comparten una única causa:
una llamada que cruza un límite de módulo se resuelve por identificador numérico
dentro del módulo productor, por lo que un cuerpo de la biblioteca estándar
alcanzado de forma transitiva —uno cuyo módulo de origen el programa nunca
importó directamente con `mount`— puede aterrizar en una función sin relación.
Las cuatro comparten esa limitación de resolución de llamadas entre módulos.

---

## Véase también {#see-also}

- **[base](/es/docs/stdlib/base)** — protocolo `Iterator` y adaptadores.
- **[text](/es/docs/stdlib/text)** — `Text` («colección semántica de escalares Unicode»).
- **[math](/es/docs/stdlib/math)** — vectores de bits de ancho fijo (`core.math.bitvec.BitVec`) y colecciones matemáticas.
- **[sync](/es/docs/stdlib/sync)** — envoltorios con bloqueo (`Mutex<List<T>>`, etc.).
- **[Lenguaje → patrones](/es/docs/language/patterns)** — patrones de slice, registro y resto sobre estos tipos.
