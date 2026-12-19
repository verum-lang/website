---
sidebar_position: 2
title: Colecciones
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap, BTreeSet — todas las colecciones con honestidad semántica."
status: partial
locale: "es"
canonicalId: "stdlib/collections"
canonicalSha256: "4e8fb8f10ed4c0e1"
slug: "/es/docs/stdlib/collections"
---

# `core.collections` — Listas, mapas, conjuntos y deques {#core-collections-lists-maps-sets-deques}

Estructuras de datos con honestidad semántica. Usted interactúa con el protocolo; el compilador elige la implementación.

## Estado del módulo {#module-status}

Cada módulo de `core.collections.*` tiene un estado explícito de conformidad
para que sepa en qué puede confiar hoy frente a lo que aún está en desarrollo.
El estado es la tabla de verdad sobre la superficie de API del módulo según se
ejercita en `core-tests/collections/<module>/` tanto bajo `verum test --interp`
(intérprete de VBC de Nivel 0) como bajo `verum test --aot` (LLVM AOT de Nivel 1).

:::note{title="Cobertura de backends"}

Los estados de los módulos registran la cobertura de conformidad, no una garantía
de que todas las operaciones de colección coincidan entre el intérprete y la
ejecución nativa. Las auditorías por módulo cubren distintos subconjuntos; consulte
las limitaciones específicas del backend al elegir un modo de ejecución.

**Limitación conocida:** la asignación nativa de `List<Byte>`
puede devolver un manejador no válido en la ruta de reducción y nuevo crecimiento.
No dependa del redimensionamiento nativo de listas de bytes en producción hasta
que esa ruta esté verificada.
Las comprobaciones de reducción, inserción (`push`), reserva y preservación de
valores en `List<Byte>` y `List<Int>` vacíos y no vacíos pasan bajo el intérprete.
Estos resultados cubren esas operaciones, no todos los métodos de `List` ni otra
colección.

:::

| Estado | Significado |
|---|---|
| **complete** | Todo lo que requiere **stable**, más el nivel de cobertura que el inventario de conformidad establece para su calificación máxima: leyes algebraicas fijadas mediante pruebas de propiedades, integración entre módulos de la biblioteca estándar verificada y los hallazgos de auditoría del módulo resueltos o encauzados. La compleción también exige comprobaciones de extremo a extremo tanto en el intérprete como en el backend nativo AOT; **stable** por sí solo no implica esto. |
| **stable** | La suite cubierta pasa bajo el intérprete. La cobertura nativa debe indicarse por separado; este estado no establece paridad entre backends. Véase la [convención de estado compartida](./status-convention.md#status-keywords). |
| **partial** | Solo un subconjunto de la API tiene cobertura medida. Consulte las limitaciones específicas del backend antes de usarla; una prueba que pasa o no está ignorada por sí sola no garantiza seguridad en producción. |
| **regression-only** | El módulo está bloqueado por defectos previos en la biblioteca estándar o a nivel de lenguaje. Las pruebas de la API pública aún no pasan — solo existen regresiones marcadas con `@ignore` para fijar la forma de los errores. Evítelo en producción hasta que sea promovido. |
| **undocumented** | La documentación de esta referencia es autoritativa, pero el módulo aún no ha pasado por la suite de conformidad `core-tests/`. La página actual es una instantánea aproximada del código fuente; puede diferir del comportamiento en tiempo de ejecución. |
| **unverified** | La suite de conformidad no se ha ejecutado contra este módulo, por lo que nada en su fila es una medición. Distinto de **undocumented**: el módulo SÍ está enrutado en `core-tests/`, pero no se ha registrado ningún resultado desde la comprobación de actividad que comenzó a exigirlo. |

| Módulo | Estado | Suite de conformidad |
|---|---|---|
| `list.vr` | **partial** | [core-tests/collections/list](https://github.com/verum-lang/verum/tree/main/core-tests/collections/list) — las comprobaciones de reducción/crecimiento y reserva en el intérprete preservan los valores de Byte e Int. La asignación nativa de listas de bytes sigue siendo insegura en esa ruta; véase la limitación de backend arriba. La cobertura de otros métodos sigue siendo parcial. |
| `map.vr`            | **partial** | [core-tests/collections/map](https://github.com/verum-lang/verum/tree/main/core-tests/collections/map) — la cobertura del intérprete incluye búsqueda, inserción, eliminación y mutación mediante `get_mut`. Las operaciones de entrada, los ayudantes de iteración y la copia de mapas siguen incompletos. Véase [Soporte de Map](#map-support). Los resultados del intérprete no establecen cobertura nativa. |
| `set.vr`            | **partial** | [core-tests/collections/set](https://github.com/verum-lang/verum/tree/main/core-tests/collections/set) — 23 pruebas unitarias + 10 de propiedades + 5 de integración + 4 regresiones fijadas. `Set.insert` devuelve `Bool` (antes era `Unit`); `Set.union` / `Set.intersection` desreferencian automáticamente la referencia CBGR buscada. |
| `multiset.vr` | **partial** | Los constructores, consultas prestadas, álgebra de conteo y retención interrumpida pasan en el intérprete. La inserción nativa de duplicados con una clave afín puede informar un conteo incorrecto. [Multiset](#multiset-hash-bag-with-multiplicities). |
| `deque.vr`          | **partial** | [core-tests/collections/deque](https://github.com/verum-lang/verum/tree/main/core-tests/collections/deque) — la suite de conformidad activa está en verde bajo el intérprete. Se añadieron las secciones 8–14 (`get` / `get_mut` tras dar la vuelta al búfer circular / `contains` / `clear`+rellenado / `with_capacity` / casos límite de singleton / `push_front` repetido / vaciado completo y rellenado / alternancia push-pop). El orden de los campos de la declaración de tipo en la biblioteca estándar coincide con la asignación interceptada en tiempo de ejecución. |
| `heap.vr`           | **partial** | [core-tests/collections/heap](https://github.com/verum-lang/verum/tree/main/core-tests/collections/heap) — la construcción, `push_pop` y `replace` en todas las variantes, `try_push`, singletons, inserción en cualquier orden, duplicados, las conversiones a lista, `clear` y el vaciado masivo (`drain`) están todos cubiertos. La implementación interna pasó de lecturas mediante punteros sin procesar a accesores indexados seguros. |
| `btree.vr` | partial | El intérprete admite inserción, búsqueda mutable y eliminación en mapas poblados. Las pruebas ejercitan divisiones de raíz, fusiones y ordenamiento de claves definidas por el usuario. [Pruebas de árbol B](https://github.com/verum-lang/verum/tree/main/core-tests/collections/btree) |
| `slice.vr` | **partial** | El acceso prestado, la búsqueda por clave, el ordenamiento estable de elementos afines, fragmentos sucesivos (`chunks`) y el primer resultado de iteradores de ventana y división están cubiertos en el intérprete. [Utilidades de slice](#slice-utilities-slice-vr) |
| `lru.vr` | **partial** | La recencia, las colisiones y los valores de reemplazo con propiedad están cubiertos en el intérprete. [Cachés](#caches) |
| `ttl_cache.vr` | **partial** | El préstamo de valores vivos, la expiración por plazo límite, la purga y el desalojo por capacidad están cubiertos en el intérprete. [Cachés](#caches) |
| `bloom.vr`          | **regression-only** | [core-tests/collections/bloom](https://github.com/verum-lang/verum/tree/main/core-tests/collections/bloom) — `BloomFilter.try_new` y las variantes de error están cubiertas. |
| `hyperloglog.vr`    | **partial** | [core-tests/collections/hyperloglog](https://github.com/verum-lang/verum/tree/main/core-tests/collections/hyperloglog) — los constructores, las constantes de precisión, la variante de error y el caso de discrepancia de precisión en `merge` están todos cubiertos. |
| `count_min.vr`      | **partial** | [core-tests/collections/count_min](https://github.com/verum-lang/verum/tree/main/core-tests/collections/count_min) — la construcción y el álgebra de errores están cubiertas. |
| `reservoir.vr` | **partial** | [Reservoir](#reservoir) cubre el llenado, el reemplazo uniforme, la propiedad, el reinicio y el límite de conteo de flujo. |
| `consistent_hash.vr`| **partial** | [core-tests/collections/consistent_hash](https://github.com/verum-lang/verum/tree/main/core-tests/collections/consistent_hash) — 5 unitarias + 5 de propiedades + 2 de integración + 4 PASS-GUARDs + 1 pin de anillo poblado con `@ignore`. La superficie de anillo vacío (`new` / `with_virtual_nodes` / `node_count` / `position_count` / `node_for_key` en vacío / `nodes_for_key` en vacío / `DEFAULT_VIRTUAL_NODES`) está en verde; la integración de `add_node` queda pospuesta hasta que `Text.from` sea alcanzable. |
| `adjacency_list.vr` | **partial** | Vértices aislados, aristas paralelas, auto-bucles y listas de aristas prestadas están cubiertos en el intérprete. [Colecciones de grafos](#graph-collections) |
| `alias_sampler.vr`  | **regression-only** | [core-tests/collections/alias_sampler](https://github.com/verum-lang/verum/tree/main/core-tests/collections/alias_sampler) — 1 unitaria + 1 de propiedades + 1 de integración + 4 regresiones. La construcción de `AliasSampler` está bloqueada por el RNG + la disposición del registro envoltorio. Superficie funcional: variante `AliasError`. |
| `toposort.vr` | **partial** | El intérprete cubre orden estable de dependencias, colisiones, aristas duplicadas, ciclos y recorrido consumidor de claves con propiedad. [Colecciones de grafos](#graph-collections) |
| `trie.vr` | **partial** | Búsqueda exacta, enumeración de prefijos, claves vacías y propiedad de valores afines están cubiertas en el intérprete. [Trie de bytes](#byte-trie) |
| `union_find.vr` | Bosques densos y genéricos | [Consultas compartidas, compresión y colisiones de claves](#unionfindint-and-unionfind-disjoint-set-union) |

### Trie de bytes {#byte-trie}

`Trie<V>` acepta slices de bytes arbitrarios, incluida la clave vacía. `insert`
devuelve el valor anterior para una coincidencia exacta. `remove` transfiere ese
valor al llamador y mantiene alcanzables las claves más largas. Cualquiera de las
dos operaciones acepta valores que no implementan `Clone`. `contains` solo
comprueba la existencia de una clave exacta.

`get`, `longest_prefix` y `entries_with_prefix` devuelven copias con propiedad y
requieren `V: Clone`. La búsqueda del prefijo más largo puede devolver la clave
vacía como respaldo. La enumeración de prefijos devuelve claves completas en un
orden no especificado y recorre ramas profundas de forma iterativa.

En macOS arm64, insertar, enumerar y eliminar una clave respaldada por una lista
de 2048 bytes funciona en código nativo. Una búsqueda del prefijo más largo tras
poblar varias claves relacionadas puede fallar con un fallo de memoria. El
compilador nativo también puede rechazar claves de arreglo fijo al convertirlas
en slices de bytes.

### Colecciones de grafos {#graph-collections}

`AdjacencyList<V, L>` preserva el orden de inserción de los vértices. `add_edge`
registra ambos extremos, preserva las aristas paralelas en su orden de inserción
y mueve la etiqueta hacia la arista. Para un vértice aislado, `out_edges_ref(&v)`
devuelve `Some` con una lista vacía. Un vértice desconocido produce `None`. Las
listas de aristas permanecen prestadas desde el grafo.

`TopoGraph<N>` almacena cada nodo distinto una sola vez. Los nodos implementan
`Hash + Eq`. Cuando los hashes coinciden, el grafo compara la igualdad de las
claves. Las aristas repetidas cuentan como un solo prerequisito. Cada oleada de
nodos listos sigue el orden de inserción de los vértices. Un ciclo devuelve
`TopoError.Cycle` con etiquetas como `"node 0"` para las posiciones de inserción
basadas en cero de los nodos sin resolver, incluidos los nodos cuyos prerequisitos
dependen de un ciclo.

`toposort()` devuelve copias con propiedad y requiere `N: Clone`.
`append_sorted(&mut output)` consume el grafo y mueve los valores originales a
continuación del prefijo existente de salida. Un ciclo deja toda la salida sin
cambios.

En macOS, un cliente nativo que comprueba etiquetas de aristas paralelas y otro
que ordena claves de registro con hashes iguales pueden devolver resultados
distintos a los del intérprete.

### Estructuras de datos principales {#core-data-structures}

| Archivo | Qué contiene |
|---|---|
| `list.vr` | `List<T>` + adaptadores (`ListIter`, `Drain`, `Chunks`, `Windows`, …) |
| `map.vr` | `Map<K,V>` + `MapEntry<K,V>`, `OccupiedEntry`, `VacantEntry`, `MapIter`, `Keys`, `Values`, `Drain` |
| `set.vr` | `Set<T>` + `SetIter`, `SetDrain` |
| `multiset.vr` | `Multiset<T>` (bolsa hash con multiplicidades estrictamente positivas) + `MultisetIter`, `MultisetDistinctIter` |
| `deque.vr` | `Deque<T>` + `DequeIter`, `DequeDrain` |
| `heap.vr` | `BinaryHeap<T>`, `MinHeap<T>`, `HeapDrainSorted`, `Reverse<T>` |
| `btree.vr` | `BTreeMap<K,V>`, `BTreeSet<T>`, `BTreeEntry`, iteradores de rango |
| `slice.vr` | utilidades de slice — `slice_iter`, `chunks`, `windows`, `split_at` |

### Cachés + bocetos probabilísticos {#caches-probabilistic-sketches}

| Archivo | Qué contiene |
|---|---|
| `lru.vr` | `LruCache<K,V>` — LRU puro acotado por capacidad |
| `ttl_cache.vr` | `TtlCache<K,V>` — LRU + TTL por entrada |
| `bloom.vr` | `BloomFilter` — conjunto probabilístico «¿está X presente?» |
| `hyperloglog.vr` | `HyperLogLog` — cardinalidad «¿cuántos distintos?» |
| `count_min.vr` | `CountMinSketch` — frecuencia «¿con qué frecuencia se vio X?» |
| `reservoir.vr` | `Reservoir<T>` — muestreo uniforme en flujo mediante el Algoritmo R |
| `consistent_hash.vr` | `ConsistentHashRing` — distribución compatible con Ketama |

Cada colección declara los protocolos disponibles para sus tipos de elementos.
Por ejemplo, `List<T>` implementa `IntoIterator`, y `list.iter()` devuelve un
`ListIter<T>` que implementa `Iterator`. Un `Set<T>` requiere `T: Hash + Eq` para
iterar. Las secciones de cada colección indican las restricciones de clonación,
comparación y hashing. Dos colecciones iguales deben producir el mismo hash
incluso cuando difiera su orden de inserción, si su igualdad ignora el orden de
inserción.

---

## `List<T>` — arreglo dinámico {#list-dynamic-array}

### Almacenamiento propio y elementos prestados {#owned-storage-and-borrowed-elements}

`List<T>`, `Map<K, V>`, `Set<T>` y `Deque<T>` son propietarios de su almacenamiento
subyacente. Sus punteros de asignación no hacen por sí solos que un resultado
con propiedad tome prestadas las variables locales de su llamador. El compilador
distingue ese almacenamiento de las referencias transportadas por los propios tipos
de elemento, clave o valor: devolver `List<Int>` difiere de devolver `List<&Int>`
cuyos elementos siguen tomando prestados otros valores. Los registros anidados y
los alias de tipo preservan esta distinción.

Ser propietario de la asignación no extiende el tiempo de vida de una vista sobre
ella. Una función de retorno que devuelva una referencia al interior de una
colección debe conservar el tiempo de vida de la colección, y una colección de
referencias no puede sobrevivir a sus referentes. Las mismas reglas se aplican
cuando las declaraciones provienen de un `cog` compilado. Un tipo de usuario con
el mismo nombre corto no hereda el contrato de almacenamiento de una colección
estándar.

### Operaciones {#operations}

Insertar o extraer al final toma un tiempo amortizado O(1). Indexar toma O(1).
Insertar en el medio toma O(n) porque los elementos posteriores se desplazan.

| Operación | Requisitos de los elementos | Resultado |
| --- | --- | --- |
| `items.join(separator)` | `T: Display` | Formatea cada elemento e inserta el separador entre elementos adyacentes. Una lista vacía produce texto vacío. |
| `items.sum()` | `T: Add<Output = T> + Zero + Clone` | Suma los elementos clonados de izquierda a derecha, comenzando con `T.zero()`. |
| `items.product()` | `T: Mul<Output = T> + One + Clone` | Multiplica los elementos clonados de izquierda a derecha, comenzando con `T.one()`. |
| `rows.flatten()` | `List<List<T>>` con `T: Clone` | Devuelve un nuevo `List<T>` que contiene los elementos clonados de cada fila en orden. Las filas vacías no aportan elementos. |

### Construcción {#construction}

| Operación | Resultado |
| --- | --- |
| `List.new()` | Una lista vacía. Una anotación `List<T>` circundante puede suministrar el tipo de elemento. |
| `List.with_capacity(n)` | Una lista vacía con espacio para los elementos solicitados. Un fallo de asignación provoca un pánico. |
| `List<T>.try_with_capacity(n)` | Un `Result<List<T>, AllocError>`. Una capacidad negativa produce `AllocError.CapacityOverflow`. |
| `List.from(array)` | Transfiere los elementos de un arreglo con propiedad a una lista en el orden de origen. |
| `List.from_slice(slice)` | Clona los elementos de un slice prestado en una lista. |

Un arreglo que contiene valores afines es consumido por `List.from`. Use
`List.from_slice(&values[..])` para clonar los elementos y conservar el arreglo
original. Una lista también puede transportar referencias exclusivas independientes
a sus valores originales.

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

Una reserva exitosa deja intacta la longitud. Si una lista almacena
referencias, hacer crecer su búfer preserva sus referentes. Un préstamo de una
ranura de elemento debe finalizar antes de una operación que pueda reubicar el
búfer. El constructor especializado puede aparecer directamente en una expresión
`match`, incluso cuando el tipo de elemento es una referencia.

`[1, 2, 3]` construye un literal de arreglo. `[0; 10]` repite su elemento diez
veces. La construcción mediante literales de arreglo utiliza la declaración
canónica de colección y su operación de construcción soportada. Un tipo de usuario
llamado `List`, argumentos de tipo genérico o un marcador `ArrayCoercible` por sí
solos no otorgan esa operación.

Una función o clausura que devuelve `List<T>` puede copiar un arreglo numérico
empaquetado producido directamente en una nueva lista que admita crecimiento.
Esta conversión tiene [límites específicos en la frontera de retorno](../language/types.md#returning-an-array-as-a-list);
no se aplica a cualquier expresión con valor de arreglo ni a cualquier argumento
de función.

### Capacidad y tamaño {#capacity-size}

```verum
xs.len() -> Int
xs.is_empty() -> Bool
xs.capacity() -> Int
xs.reserve(additional)        xs.reserve_exact(additional)
xs.shrink_to_fit()            xs.shrink_to(min_capacity)
```

`List.is_empty()` y `Deque.len()` pueden llamarse desde una `pure fn`, incluso
cuando el contenedor almacena elementos afines. Ambos toman prestado el
contenedor y dejan vivos sus elementos.

### Acceso {#access}

| Operación | Resultado | Fuera de límites o vacío |
|---|---|---|
| `xs[i]` | Elemento en el índice `i` | Entra en pánico |
| `get(i)`, `first()`, `last()` | `Maybe<T>` | `None` |
| `get_mut(i)`, `first_mut()`, `last_mut()` | `Maybe<&mut T>` | `None` |

Use un accesor mutable para editar un elemento en el lugar. Una búsqueda exitosa
otorga al llamador acceso exclusivo a esa ranura. La lista puede crecer o moverse
de nuevo después del último uso del préstamo. Los índices negativos también
devuelven `None`.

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

### Punteros sin procesar {#raw-pointers}

`xs.as_ptr()` devuelve `*const T`. Con acceso exclusivo, `xs.as_mut_ptr()` devuelve `*mut T`. Mantenga vivo al propietario y estable la asignación mientras usa un puntero. El rango inicializado contiene `xs.len()` elementos. Una lista con capacidad cero puede devolver un puntero nulo.

`List<Byte>.new()`, `List<Byte>.with_capacity(n)` y los literales con un destino declarado `List<Byte>` almacenan bytes consecutivos. El código genérico obtiene la misma disposición cuando su tipo de elemento se resuelve como `Byte`. Estas listas pueden suministrar un tramo de bytes sin procesar a una función externa.

Una lista suministrada por un anfitrión o cargada desde código de bytes puede guardar cada byte en una ranura de valor más ancha. Ambos métodos de puntero comprueban el paso (`stride`) antes de emitir un tramo de múltiples elementos. La indexación, la iteración y los slices prestados también funcionan con estas ranuras más anchas. Para obtener bytes consecutivos de una lista así, cree un propietario empaquetado y copie los elementos.

```verum
let mut packed: List<Byte> = List.with_capacity(xs.len());
for i in 0..xs.len() { packed.push(xs[i]); }
```

Para otros tipos de elementos, una API externa también requiere su propia codificación escalar o de registro. Un puntero a una asignación de ranuras de valor de Verum expone la representación de esa asignación.

### Mutación {#mutation}

| | |
|---|---|
| `xs.push(value)` | Añade un elemento al final. |
| `xs.try_push(value) -> Result<(), AllocError>` | Ante un fallo de crecimiento devuelve el error del asignador y mantiene los elementos y capacidad existentes. El valor rechazado se descarta. |
| `xs.pop() -> Maybe<T>` | Extrae el último elemento moviéndolo fuera. |
| `xs.pop_front() -> Maybe<T>` | Extrae el primer elemento moviéndolo fuera. Una lista vacía devuelve `None`. |
| `xs.append(&mut other)` | Mueve todos los elementos al final en orden. La lista vaciada conserva su capacidad. |
| `xs.split_off(at) -> List<T>` | Mueve el sufijo que comienza en `at` a una nueva lista. |
| `xs.extract_if(predicate) -> List<T>` | Mueve los elementos que coinciden a una nueva lista. Ambas listas preservan su orden original. Si el predicado entra en pánico, la lista de origen conserva todos sus elementos. |
| `xs.insert(index, value)` | Mueve el valor dentro de la lista y desplaza los elementos siguientes una posición a la derecha. |
| `xs.remove(index) -> T` | Extrae el elemento almacenado y desplaza los elementos siguientes a la izquierda. Las referencias transportadas por el valor devuelto siguen tomando prestados sus referentes originales. |
| `xs.swap_remove(index) -> T` | Extrae el elemento en `index` y llena el hueco con el último elemento en tiempo O(1). |
| `xs.swap(i, j)` | Intercambia dos elementos en el lugar. Índices iguales dejan la lista sin cambios. |
| `xs.clear()` |  |
| `xs.truncate(len)` |  |
| `xs.extend(other)` | extiende desde un iterador |
| `xs.retain(\|x\| pred(x))` | conserva solo los elementos que cumplen la condición |
| `xs.dedup()` | elimina duplicados consecutivos (T: PartialEq) |
| `xs.dedup_by(\|a, b\| same(a, b))` |  |
| `xs.dedup_by_key(\|x\| key(x))` |  |
| `xs.sort()` | T: Ord |
| `xs.sort_by(\|a, b\| a.cmp(b))` |  |
| `xs.sort_by_key(\|x\| key(x))` |  |
| `xs.sort_unstable()` | T: Ord, más rápido, no es estable |
| `xs.reverse()` |  |
| `xs.fill(value)` | Toma prestado el valor y lo clona una vez por elemento. Requiere `T: Clone`. |
| `xs.fill_with(\|\| make())` | Llama al generador una vez por elemento. Una lista vacía realiza cero llamadas. |
| `xs.resize(new_len, value)` | T: Clone |

Tanto `swap` como `swap_remove` entran en pánico con un índice fuera de límites.
Su receptor `@noescape &mut self` limita el préstamo exclusivo de la lista a
la llamada. Si elimina un elemento de un `List<&Int>`, la referencia devuelta
sigue tomando prestado el entero original.

### Rebanado {#slicing}

```verum
xs[a..b]              // entra en pánico si el rango está fuera de límites
xs.take(n) -> List<T>
xs.skip(n) -> List<T>
xs.slice(a, b) -> List<T>
xs.split_at(i) -> (List<T>, List<T>)
xs.split_first() -> Maybe<(&T, &[T])>
xs.split_last()  -> Maybe<(&T, &[T])>
```

Para `T: Clone`, `xs.take(n)`, `xs.skip(n)` y `xs.slice(start, end)` devuelven
cada uno una `List<T>` con propiedad independiente. Llaman a `clone()` del
elemento una vez por cada posición seleccionada, en el orden de origen. Un
resultado vacío no llama a ningún método del elemento. Ambos límites de `slice`
se acotan a la lista y el extremo final es exclusivo.

### Iteración {#iteration}

```verum
xs.iter()                 // ListIter<T>      perezoso, Item = &T
xs.iter_mut()             // ListIterMut<T>   perezoso, Item = &mut T
xs.into_iter()            // IntoList<T>      perezoso, Item = T; consume xs
xs.drain(start, end)      // Drain<T> posee el rango eliminado, Item = T

xs.chunks(n)              // List<List<T>>    MATERIALIZADO
xs.chunks_exact(n)        // List<List<T>>    MATERIALIZADO, el resto se DESCARTA
xs.chunks_exact_remainder(n)  // List<T>      la parte que chunks_exact descarta
xs.windows(n)             // List<List<T>>    MATERIALIZADO
xs.enumerate()            // List<(Int, T)>   MATERIALIZADO
```

Un iterador de lista con propiedad mueve sus elementos. Para una `List<(Int, &Int)>`,
cada par conserva su referencia al entero original. Recolectar estos pares
preserva ambas referencias en su orden original.

:::caution{title="Algunos de estos devuelven direcciones de montículo en lugar de elementos"}
Comprobado en el Nivel 0 sobre `[1, 2, 3, 4]`, y la división no está donde
uno supondría:

| Responden correctamente | Responden con punteros o peor |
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
longitudes y los separadores son correctos en todas partes, lo cual hace que esto
pueda sobrevivir a una prueba superficial: solo los ELEMENTOS son incorrectos.

**Por qué la división cae donde cae.** El registro declarado de `List` y su
disposición en tiempo de ejecución discrepan — el entorno de ejecución guarda `len`
en la ranura 0, y un cuerpo de la biblioteca estándar que indexa a partir del
campo puntero del registro resuelve un `Int` como un puntero. Los métodos que
responden correctamente lo hacen porque el intérprete los INTERCEPTA con una
implementación nativa, de modo que sus cuerpos nunca se ejecutan. Hay 41 de estas
intercepciones frente a 96 métodos que tocan el puntero.

Hasta que eso se corrija, prefiera las variantes interceptadas arriba y verifique
cualquier método que devuelva una lista en el que confíe imprimiéndolo una vez.
:::

`xs.drain(start, end)` elimina de inmediato el rango semiabierto. La lista puede
usarse mientras sus elementos eliminados se consumen desde cualquiera de los dos
extremos. Descartar el iterador libera cada elemento restante una vez. Ambos
límites deben cumplir `0 <= start <= end <= xs.len()`. Un rango vacío deja la
lista intacta.

**El grupo inferior asigna memoria.** `List` no implementa `Iterator` — `chunks`,
`windows` y `enumerate` son métodos del propio `List` y cada uno construye el
resultado completo antes de devolverlo, por lo que `xs.chunks(n)` en una lista de
un millón de elementos asigna fragmentos por valor de un millón de elementos
independientemente de si los consume todos o no. Las formas perezosas existen y se
alcanzan a través de `iter()`, que sí implementa `Iterator`:

```verum
xs.iter().chunks(n)       // ChunksIter<ListIter<T>>   — perezoso
xs.iter().windows(n)      // WindowsIter<ListIter<T>>  — perezoso
xs.iter().enumerate()     // perezoso
```

### Búsqueda {#searching}

```verum
xs.contains(&value) -> Bool                 // T: PartialEq
xs.position(|x| pred(x)) -> Maybe<Int>
xs.rposition(|x| pred(x)) -> Maybe<Int>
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

### Trampa — `swap_remove` destruye el orden {#pitfall-swapremove-destroys-order}

`swap_remove(i)` es O(1) porque intercambia con el último elemento. Si el orden
importa, use `remove(i)` (O(n)).

---

## `Map<K, V>` — mapa hash {#map-hash-map}

Mapa hash con `K: Hash + Eq`. La
[implementación fuente](https://github.com/verum-lang/verum/blob/main/core/collections/map.vr)
usa sondeo Robin Hood; el intérprete usa una representación en tiempo de ejecución
separada. Véase [Soporte de Map](#map-support) para conocer las limitaciones de API
resultantes.

Dos mapas se comparan iguales cuando contienen las mismas claves y cada valor
correspondiente se compara igual, sin importar el orden de inserción.
`V: PartialEq` permite la comparación. `V: Eq` otorga además al mapa igualdad
reflexiva. Las claves y los valores pueden participar sin implementar `Debug`.

Las signaturas y formas de llamada en esta sección son extractos de referencia, no
programas autónomos. Para ver un ejemplo completo de búsqueda, consulte el
[recetario de colecciones](/es/docs/cookbook/collections#map-values-and-mutable-access).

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
m.get_mut(&key) -> Maybe<&mut V>       // requiere K: Clone
m.get_key_value(&key) -> Maybe<(&K, &V)>
m.contains_key(key) -> Bool
m[key]                               // entra en pánico si falta
```

`get` toma su clave por valor y devuelve `V` dentro de `Maybe`; no devuelve una
referencia a la ranura de valor del mapa. Esto no es una promesa de copia
profunda: los valores que contienen referencias aún pueden crear alias hacia otros
objetos. `get_mut` toma prestada la clave y, cuando está presente, devuelve una
referencia mutable al valor almacenado. Reemplazar `*value` mediante esa
referencia actualiza el mapa original.

Mantenga vivo el mapa y finalice el préstamo devuelto antes de insertar, eliminar
o limpiar entradas, reservar capacidad, reducir o reconstruir su tabla de otro
modo. Estas operaciones pueden eliminar o reubicar ranuras. Cambiar el valor
almacenado mediante `&mut V` no permite un cambio concurrente en la estructura del
mapa. Este es un requisito de validez; no es una afirmación de que todo uso de
una referencia obsoleta se detecte actualmente.

### Mutación {#mutation-1}

```verum
m.insert(key, value) -> Maybe<V>       // devuelve el valor anterior si existe
m.remove(key) -> Maybe<V>
m.remove_entry(key) -> Maybe<(K, V)>
m.clear()
m.retain(|k, v| pred(k, v))
m.extend(iter)                         // iter produce (K, V)
```

Con `m.insert_if_absent(key, value)`, una clave vacante devuelve `Result.Ok` con una referencia mutable al valor recién almacenado. Una clave duplicada preserva la clave y el valor almacenados. En este caso `Result.Err` devuelve el valor suministrado al llamador. Finalice el préstamo mutable antes de eliminar entradas o reservar capacidad.

### Soporte de Map {#map-support}

Comprobaciones focalizadas en el intérprete cubren claves presentes y ausentes, el
reemplazo escalar mediante `get_mut` y la mutación dentro de valores de variante
anidados. Un `get` posterior observa la entrada modificada. Esto no establece un
soporte completo de `Map`.

Los métodos del código fuente y la representación en tiempo de ejecución aún no
comparten una única disposición de entrada: el código fuente usa ranuras que
contienen clave, valor, hash y distancia de sondeo, mientras que el intérprete
almacena pares clave/valor.

La API Entry y otros métodos que acceden a la disposición del código fuente,
incluidos `get_key_value` y `remove_entry`, siguen incompletos. Los fallos no se
restringen a mapas vacíos. Un `get` exitoso no garantiza que estos métodos puedan
leer correctamente la misma tabla. Los ayudantes de iteración y la copia de mapas
también tienen limitaciones separadas listadas bajo
[defectos abiertos](#open-defects-in-collections).

Use `get` o `get_or` seguido de `insert` para código de inserción o actualización;
el [recetario](../cookbook/collections.md#the-entry-api) muestra este patrón.
Estos resultados del intérprete no establecen soporte nativo AOT, soporte general
de la API Entry ni el cumplimiento de cada regla de invalidación de préstamos.

### API Entry — insertar o actualizar sin doble búsqueda {#entry-api-insert-or-update-without-double-lookup}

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
| `drain()` | `MapDrain<K, V>` | `(K, V)`; consume entradas |

Cada llamada a `next()` en un `drain` de mapa mueve una clave y un valor ocupados al llamador. Descartar el `drain` antes de tiempo descarta las entradas restantes. El mapa vacío conserva su capacidad para inserciones posteriores.

`keys()` y `values()` devuelven iteradores. Llame a `next()` para avanzar en ellos;
el agotamiento devuelve `Maybe.None`. `keys_list()` y `values_list()` recolectan
valores con propiedad en listas y requieren `Clone` para el tipo de elemento
correspondiente. Para un iterador de claves o valores, `len()` cuenta las entradas
aún disponibles. Un `next()` exitoso reduce este conteo en uno. Un iterador sobre
un mapa vacío tiene longitud cero.
Estas operaciones tienen cobertura en el intérprete para mapas poblados y vacíos.

El intérprete lee ambos campos en el lugar y calcula 76 en este ejemplo.
En macOS el programa nativo termina con una violación de segmento.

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

**El orden de iteración es NO ESPECIFICADO.** `Map` es de direccionamiento abierto
con lápidas y `resize` mueve las entradas, por lo que el orden es función de los
hashes y del historial de inserciones — medido: insertar
`zebra, apple, mango, kiwi` e iterar las claves produce
`mango kiwi apple zebra`. Nada en `core/collections/map.vr` promete lo contrario,
y la implementación de `Hash` más abajo es deliberadamente independiente del orden
por la misma razón. Ordene las claves cuando necesite un orden, y nunca compare la
iteración de un `Map` contra un literal en una prueba.

La iteración compartida mantiene la propiedad en el mapa. Las claves y valores
afines pueden inspeccionarse mediante las referencias devueltas, incluso cuando
varias claves comparten un mismo hash. `into_iter()` transfiere la propiedad de
cada clave y valor al llamador.

`iter_mut()` toma prestado el mapa de forma exclusiva y produce una clave
compartida y un valor mutable. Una escritura a través del valor devuelto cambia
la entrada observada por `get()`. `values_mut()` produce únicamente el valor
mutable. Mantenga vivo el mapa hasta que finalicen su iterador y sus entradas
prestadas. `drain()` elimina las entradas y produce pares con propiedad.

```verum
let mut scores: Map<Int, Int> = Map.new();
scores.insert(3, 37);
scores.insert(5, 41);
for value in scores.values_mut() { *value = *value * 10; }
for (key, value) in scores.iter_mut() { *value = *value + *key; }
assert(scores.get(3) is Maybe.Some(373));
assert(scores.get(5) is Maybe.Some(415));
```

### Bocetos de la API Entry {#entry-api-sketches}

Estos bocetos de referencia describen la API Entry declarada y conservan la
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

### Trampa — mutar mientras se itera {#pitfall-mutating-while-iterating}

No inserte, elimine, limpie ni redimensione el mapa mientras su iterador esté en
uso. Recolecte los cambios y aplíquelos después de la iteración, o use `retain`.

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

`s.iter()` toma prestado el conjunto y tiene tipo de elemento `&T`. Tanto
`s.into_iter()` como `s.drain()` producen elementos con propiedad. Insertar un
duplicado devuelve `false` y preserva la clave almacenada. Clonar un conjunto cuyos
elementos implementan `Clone` produce un conjunto independiente. En macOS, los
programas nativos que crean y copian un `Set<Text>` o almacenan claves con un
destructor personalizado pueden terminar inesperadamente durante la ejecución.

Un `drain` de conjunto omite las claves eliminadas. Tras el agotamiento, las llamadas posteriores a `next()` devuelven `Maybe.None`.

`find(predicate)` devuelve `Maybe.Some` con la primera clave coincidente en el orden de recorrido, o `Maybe.None` cuando el predicado no coincide con ninguna clave. La referencia devuelta toma prestada la clave almacenada del conjunto.

### Mutación {#mutation-2}

```verum
s.insert(value) -> Bool        // true si era nuevo
s.remove(value) -> Bool
s.take(value) -> Maybe<T>     // elimina + devuelve el valor almacenado
s.replace(value) -> Maybe<T>   // reemplaza si está presente
s.clear()
s.retain(|v| pred(v))
```

`replace(value)` inserta una clave faltante y devuelve `Maybe.None`. Para una clave igual, el conjunto almacena la clave entrante y devuelve la clave anterior en `Maybe.Some`.
`into_list()` consume el conjunto y devuelve sus claves en un orden no especificado. La lista conserva la propiedad de cada clave almacenada.
Ambas operaciones aceptan claves afines que implementen `Hash` y `Eq`.

### Álgebra de conjuntos {#set-algebra}

```verum
a.union(&b)                 // Set<T>   — un NUEVO conjunto, no un iterador
a.intersection(&b)          // Set<T>
a.difference(&b)            // Set<T>
a.symmetric_difference(&b)  // Set<T>

a.is_disjoint(&b)   a.is_subset(&b)   a.is_superset(&b)   // Bool
```

**Los cuatro devuelven directamente un `Set<T>`**, construido de forma ansiosa —
`union` clona `self` e inserta los elementos del otro lado. No son vistas perezosas,
no hay nada que recolectar con `.collect()`, y `Set<T>` no tiene `.copied()`.
Por lo tanto, cada uno requiere `T: Clone`.

`a.extend_from_set(&b)` añade claves y preserva el representante en `a` cuando los conjuntos contienen claves iguales. `a.remove_from_set(&b)` elimina sus claves comunes. `a.symmetric_difference_update(&b)` elimina las claves comunes y añade las claves que solo se encuentran en `b`. Cada actualización toma prestado el conjunto de origen durante la llamada.

La intersección en el lugar `a.retain_from_set(&b)` elimina toda clave de `a` que no tenga una clave igual en `b`. Cada clave superviviente conserva su valor original en el conjunto receptor. Esta operación también acepta claves afines.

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
implement<T: Hash + Eq + Clone>     Clone   for Set<T>;
implement<T: Hash + Eq>             Default for Set<T>;
implement<T: Hash + Eq>             Eq      for Set<T>;
implement<T: Hash + Eq>             Hash    for Set<T>;  // independiente del orden
implement<T: Hash + Eq + Debug>     Debug   for Set<T>;  // {a, b, c}
implement<T: Hash + Eq + Display>   Display for Set<T>;  // {a, b, c}
```

Las implementaciones de `Eq` y `Hash` son independientes del orden — dos
conjuntos con los mismos elementos pero distinto orden de inserción se comparan
iguales y producen el mismo hash. La implementación delega en el `Map<T, ()>`
subyacente, de modo que la semántica de conjuntos se obtiene directamente de las
invariantes independientes del orden del mapa.

---

## `Multiset<T>` — multiconjunto hash con multiplicidades {#multiset-hash-bag-with-multiplicities}

`T: Hash + Eq`. Generalización de `Set<T>`: cada elemento lleva una
**multiplicidad** entera ≥ 1. Insertar un valor ya presente → la multiplicidad
se incrementa; eliminar → se decrementa; al llegar a cero la entrada se desaloja.

Respaldado por `Map<T, Int>` exactamente de la misma manera que `Set<T>` está
respaldado por `Map<T, ()>` — el mismo hashing Robin-Hood, las mismas operaciones
por elemento en O(1) amortizado.

### Dos tamaños distintos {#two-distinct-sizes}

Los multiconjuntos tienen dos nociones naturales de «tamaño», ambas expuestas:

| Método | Devuelve | Costo |
|---|---|---|
| `distinct_len()` | número de elementos únicos (= \|soporte\|) | O(1) |
| `cardinality()` | suma de multiplicidades (Σ conteos) | O(1) — en caché |

El método obsoleto `len()` **no** se proporciona para forzar la elección —
`Set.len()` tiene una sola respuesta, `Multiset.len()` tendría dos; obligar al
llamador a elegir evita errores silenciosos de tamaño incorrecto.

### Construcción {#construction-3}

| Constructor | Comportamiento |
|---|---|
| `Multiset.new()` | Crea un multiconjunto vacío. |
| `Multiset.with_capacity(cap)` | Preasigna cubetas para claves distintas. |
| `Multiset.try_with_capacity(cap)` | Devuelve el multiconjunto o un `AllocError`. Un desbordamiento de capacidad conserva el tamaño solicitado. |
| `Multiset.from(values)` | Toma un arreglo de claves y cuenta cada ocurrencia. |
| `Multiset.from_counts(pairs)` | Toma un arreglo de pares clave y conteo. Los conteos positivos se suman entre sí. Los conteos cero y negativos no aportan nada. |

Ambos constructores de arreglo toman la propiedad de sus claves. Las claves requieren `Hash + Eq`. Las búsquedas y eliminaciones prestadas también funcionan para claves sin una implementación de `Clone`.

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

Sus equivalentes falibles (`try_insert`, `try_insert_n`, `try_reserve`)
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
(multiplicidad por elemento ≤, ≥ y sin soporte compartido respectivamente).

### Iteración {#iteration-2}

```verum
m.iter()                       // Iterator<(&T, Int)>           — distinto + multiplicidad
m.distinct_iter()              // Iterator<&T>                  — solo distintos
m.to_list()       -> List<T>   // expande por multiplicidad (cardinality entradas)
m.to_count_list() -> List<(T, Int)>   // (elemento, conteo) sin expansión
```

Ambos cursores prestan las claves almacenadas. Crear otro multiconjunto con propiedad mediante los métodos algebraicos o expandir su contenido con `to_list` o `to_count_list` requiere `T: Clone`.

Si un predicado de `retain` lanza un error, las entradas ya rechazadas permanecen eliminadas. El multiconjunto conserva la multiplicidad total correcta de las claves supervivientes.

En macOS, añadir tres ocurrencias de una clave afín ya presente dos veces puede devolver una multiplicidad incorrecta en un ejecutable nativo. El intérprete devuelve cinco.

### Estadísticas {#statistics}

```verum
m.mode() -> Maybe<&T>          // elemento con mayor multiplicidad (empates resueltos arbitrariamente)
```

### Cuándo elegir Multiset frente a Set {#when-to-choose-multiset-vs-set}

* **Set** — solo identidad / pertenencia; «¿está x presente?».
* **Multiset** — conteo de frecuencias; «¿cuántas veces ha ocurrido x?». Agregaciones estadísticas, deduplicación con conteos, semántica de bolsa MVCC, estructuras simpliciales de multiconjuntos, multiconjuntos de subholones fractal-holon.

### Implementaciones de protocolos {#protocol-implementations-1}

```verum
implement<T: Hash + Eq + Clone> Clone for Multiset<T>;
implement<T: Hash + Eq>         Eq    for Multiset<T>;   // cada elemento igual multiplicidad
implement<T: Hash + Eq + Debug> Debug for Multiset<T>;   // Multiset {a×2, b×3}
```

La igualdad de multiconjuntos es estructural — mismo soporte, misma
multiplicidad por elemento. Dos multiconjuntos con los mismos elementos pero
distinto orden de inserción se comparan iguales.

---

## `Deque<T>` — cola de doble extremo {#deque-double-ended-queue}

Búfer circular. Push/pop en O(1) en ambos extremos.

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

q.get(i) / q.get_mut(i)   // 0 = frente
q[i]                      // entra en pánico si está fuera de límites
q.iter() / q.iter_mut() / q.into_iter() / q.drain(range)
q.rotate_left(n)  q.rotate_right(n)
q.clear()  q.retain(|x| pred(x))  q.extend(iter)
```

Úsela como FIFO (`push_back` + `pop_front`) o LIFO (`push_back` + `pop_back`).

Eliminar un elemento del frente de una `Deque<&Int>` devuelve la referencia
almacenada. Esa referencia puede sobrevivir a la deque cuando su referente lo
hace. Devolver una referencia a un entero local que entró en la cola se rechaza.

`Deque.from_iter(cursor)` consume el cursor y añade cada elemento en el orden
devuelto por `next()`. Una deque puede conservar referencias que el cursor
mantenía hacia valores externos. Una referencia hacia el cursor consumido
sobreviviría a su almacenamiento y se rechaza.

`q.split_off(at)` mueve el sufijo a una nueva deque en su orden original. Los
primeros `at` elementos permanecen en `q`. La división admite elementos afines y
entra en pánico si `at` es negativo o excede `q.len()`.

`q.truncate(n)` descarta los elementos sobrantes del final y conserva la
capacidad asignada. Una longitud negativa vacía la deque.

`q.resize(n, &value)` llama a `value.clone()` una vez por cada elemento añadido.
Reducir la longitud descarta elementos desde el final. `q.intersperse(&separator)`
clona los elementos en una nueva deque e inserta un clon del separador entre
cada par. Un clon puede conservar una referencia a su origen, por lo que el
ejemplar prestado debe sobrevivir a cualquier referencia así en el resultado.

`q.fold(seed, step)` visita los elementos de adelante hacia atrás. Cada llamada
a `step` toma el acumulador anterior por valor y toma prestado el elemento
actual. Una deque vacía devuelve la semilla. Las referencias transportadas por la
semilla, prestadas desde un elemento o capturadas por la función de retorno
conservan sus tiempos de vida originales.

`q.is_sorted()` compara elementos adyacentes en orden lógico. La función de
comparación pasada a `is_sorted_by` y la función de clave pasada a
`is_sorted_by_key` toman prestados los elementos originales. Estas operaciones
también funcionan con elementos afines.

`q.extract_if(predicate)` visita cada elemento de adelante hacia atrás. Mueve los
elementos que coinciden a una lista y mantiene los demás en la deque. Ambos
conservan su orden original. Si el predicado lanza un error, cada elemento
permanece en su ranura original.

`q.dedup()` conserva el primer elemento de cada secuencia de valores iguales y
devuelve el número eliminado. `dedup_by` suministra la prueba de igualdad, y
`dedup_by_key` compara las claves del último elemento retenido y del elemento
actual. Si una función de comparación o de clave lanza un error, la deque
conserva todos sus elementos originales en orden.

---

## `BinaryHeap<T>` / `MinHeap<T>` — cola de prioridad {#binaryheap-minheap-priority-queue}

Montículo máximo: `BinaryHeap<T>`. Montículo mínimo: `MinHeap<T>`. `T: Ord`.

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
h.drain()                 // vaciado sin orden; HeapDrain
h.drain_sorted()          // produce en orden del montículo; HeapDrainSorted
h.into_sorted_list() -> List<T>   // ascendente; `to_list` mantiene el orden del montículo
h.iter()                  // sin orden
```

`push_pop(value)` devuelve la entrada cuando el montículo está vacío o la
entrada tiene al menos tanta prioridad como su máximo actual. De lo contrario
devuelve el máximo anterior y conserva la entrada. `replace(value)` siempre
conserva la entrada y devuelve el máximo anterior como un `Maybe<T>`. En un
montículo no vacío, `PeekMut.replace(value)` consume la guarda y devuelve el
máximo anterior directamente. Las tres operaciones transfieren la propiedad del
elemento devuelto y aceptan valores afines que implementen `Ord`.

`BinaryHeap.from_list(items)` consume la lista y construye el montículo en su
asignación existente en tiempo lineal. `into_sorted_list()` devuelve los
elementos en orden ascendente en esa asignación. Estas operaciones y
`heap.extract_if(predicate)` mueven elementos, incluidos valores afines. La
extracción restaura el orden del montículo para los elementos retenidos. Si el
predicado entra en pánico, el montículo conserva todos sus elementos.

`BinaryHeap.from_iter(cursor)` recolecta los elementos y construye un montículo
en tiempo lineal. `extend` y `try_extend` insertan elementos en el montículo
existente. Elementos iguales conservan su multiplicidad al extraerse.

`heap.iter()` visita los elementos en orden del montículo. La primera llamada a
`next()` en un montículo máximo no vacío produce una referencia a su elemento
mayor. La referencia toma prestado el montículo y puede sobrevivir al cursor
local que la produjo.

`heap.top_k(k)` clona los elementos más grandes en orden descendente.
`heap.bottom_k(k)` clona los más pequeños en orden ascendente. Ambos devuelven
una lista vacía cuando `k <= 0` e incluyen duplicados.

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
h.push(Reverse((3, "three".to_string())));
h.push(Reverse((1, "one".to_string())));
let Reverse((k, v)) = h.pop().unwrap();  // (1, "one")
```

### Implementaciones de protocolos {#protocol-implementations-2}

| restricciones | protocolo | tipo | |
|---|---|---|---|
| `implement<T: Ord>` | `IntoIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Eq>` | `Eq` | `BinaryHeap<T>` | compara elementos en orden de prioridad |
| `implement<T: Ord + Clone>` | `Clone` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Default` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Debug>` | `Debug` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Display>` | `Display` | `BinaryHeap<T>` |  |
| `implement<T: Ord + Hash>` | `Hash` | `BinaryHeap<T>` | calcula el hash de los elementos en orden ascendente |
| `implement<T: Ord>` | `FromIterator` | `BinaryHeap<T>` |  |
| `implement<T: Ord>` | `Extend` | `BinaryHeap<T>` |  |

La igualdad y el hashing ordenan las posiciones de los elementos y dejan los
montículos intactos. Montículos con los mismos elementos y multiplicidades se
comparan iguales y producen el mismo hash entre diferentes órdenes de inserción.

---

## `BTreeMap<K, V>` / `BTreeSet<T>` — ordenados {#btreemap-btreeset-ordered}

Un árbol B mantiene las claves en el orden definido por `K: Ord`. Cada nodo almacena hasta once claves. Cuando un nodo se llena, la inserción lo divide y mueve la clave mediana y su valor al nodo padre.

La inserción y la eliminación mueven claves y valores. Una clave afín necesita una implementación de `Ord` y el valor también puede ser afín. Una clave igual reemplaza el valor almacenado. `insert` devuelve el valor anterior en `Maybe.Some` y preserva el conteo de entradas. Insertar una clave nueva devuelve `Maybe.None`. `get(&key)` usa el mismo ordenamiento y devuelve `Maybe.None` cuando la clave está ausente.

`get_mut(&key)` devuelve una referencia mutable al valor para una clave existente. Mutar el valor prestado actualiza la entrada en el lugar. `remove_entry(&key)` elimina la entrada cuya clave se compara igual al argumento. El par devuelto contiene la clave almacenada y su valor. Ambas operaciones devuelven `Maybe.None` cuando la clave está ausente. `pop_first()` elimina la menor entrada y `pop_last()` elimina la mayor.

`iter_mut()` visita las entradas en orden de claves. Cada par toma prestada su clave compartida y su valor mutable desde el mismo nodo del árbol. Actualizar el valor es visible mediante un `get` posterior, incluso cuando la clave ordena solo por uno de sus campos.

`keys_list()` clona claves, `values_list()` clona valores y `to_entries()` clona ambos campos de cada par. Las tres listas siguen el orden de las claves. Un clon puede tomar prestado un campo de la entrada almacenada. El árbol debe mantenerse vivo mientras esa referencia esté en uso.

`filter` y `partition` llaman al predicado una vez por entrada en orden de claves. El filtrado clona solo las entradas que pasan el predicado. `fold` visita las entradas en el mismo orden. Un valor transformado puede tomar prestado un campo de la entrada original. Mantenga vivo el árbol mientras usa ese campo.

`into_iter()` consume el árbol y produce sus entradas almacenadas en orden de claves. Un mapa produce `(K, V)` y un conjunto produce `T`. Descartar el iterador descarta sus entradas restantes. Una referencia almacenada sigue siendo utilizable mientras su referente esté vivo. Use `iter()` para tomar prestadas las entradas y conservar el árbol para operaciones posteriores.

`drain()` vacía el mapa y produce sus pares clave-valor almacenados en orden de claves. El mapa puede aceptar nuevas entradas mientras el iterador `drain` sigue en uso. `into_keys()` e `into_values()` consumen el mapa y devuelven las claves o valores almacenados en el mismo orden. `destination.append(&mut source)` mueve las entradas al destino y vacía el origen. Para claves iguales, el destino conserva su clave almacenada y toma el valor del origen.

```verum
let mut prices: BTreeMap<Int, Int> = BTreeMap.new();
prices.insert(11, 34);
let previous = prices.insert(11, 73);
let current = prices.get(&11);
```

Aquí `previous` es `Maybe.Some(34)`, `current` es `Maybe.Some(73)` y `prices.len()` es `1`.

### Operaciones comunes (ambos BTreeMap/BTreeSet) {#common-operations-btreemap-btreeset-both}

| | |
|---|---|
| `.new() / .from_iter(iter)` |  |
| `.len()` |  |
| `.is_empty()` |  |
| `.insert(k, v) / .insert(v)` |  |
| `.remove(&k) -> Maybe<V>` |  |
| `.get(&k) / .get_mut(&k)` |  |
| `.contains_key(&k) / .contains(&v)` |  |
| `.iter()` | ordenado ascendentemente |
| `.keys() / .values() / .values_mut()` | solo mapa |
| `.into_iter()` | consume el árbol y produce entradas con propiedad |
| `.drain()` | vacía todas las entradas |
| `.retain(\|k, v\| pred) / \|v\| pred` |  |
| `.clear()` |  |

### Operaciones ordenadas {#ordered-operations}

```verum
m.first_key_value() -> Maybe<(&K, &V)>    // menor
m.last_key_value()  -> Maybe<(&K, &V)>    // mayor
m.pop_first() -> Maybe<(K, V)>
m.pop_last()  -> Maybe<(K, V)>

m.range(lo..hi)                  // iterador en rango (refs compartidas)
m.iter_mut()  m.values_mut()     // la iteración mutable abarca todo el mapa
m.split_off(&key) -> BTreeMap<K,V>   // divide en dos mitades
```

### API Entry {#entry-api}

La misma forma que la API Entry de `Map` (`or_insert`, `or_insert_with`,
`and_modify`, `or_default`).

### Ejemplo — métricas con ventana temporal {#example-windowed-metrics}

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
| cola de prioridad | `BinaryHeap<T>` (o envuelva en `Reverse` para montículo mínimo) |
| «solo una lista» | `List<T>` |

---

## Utilidades de slice (`slice.vr`) {#slice-utilities-slice-vr}

> **Estado: regression-only**.
> `&[T]` es el tipo a nivel de código fuente para «vista prestada de un tramo
> contiguo de `T`», pero en el entorno de ejecución VBC los receptores slice
> llevan una clase `List`, de modo que los métodos declarados en
> `implement<T> [T] { ... }` que NO estén TAMBIÉN presentes en `List<T>` se
> despachan mediante CallM y entran en pánico con
> `method 'List.<name>' not found`. La superficie funcional — métodos con una
> implementación paralela en `List<T>` — está probada por conformidad en
> `--interp`:
>
> | Método | Conformidad |
> |---|---|
> | `len`, `is_empty`, `first`, `last`, `get` | verde |
> | `slice(a,b)`, `slice_from`, `slice_to`, `split_at` | verde |
> | `min`, `max`, `contains` | verde |
> | `iter()` → `SliceIter.next()` | verde |
>
> La superficie exclusiva de slice — `eq_slice`, `cmp_slice`, `to_list`,
> `binary_search`, `partition_point`, `position` / `rposition`,
> `is_sorted`, `starts_with` / `ends_with` —
> está bloqueada a la espera de la corrección arquitectónica para dar a `&[T]`
> una clase distinta en tiempo de ejecución (o enseñar a la generación de código
> a emitir `Call(Slice.<m>_fid)` en lugar de `CallM` cuando el tipo estático del
> receptor sea `&[T]`).
> Defectos fijados en
> `core-tests/collections/slice/regression_test.vr` §A–§E.

`&[T]` es el tipo compartido para «vista prestada de un tramo contiguo de `T`».
El método `.iter()` y la indexación de todas las colecciones producen slices donde
tiene sentido.

```verum
s.len()  s.is_empty()
s.first() / s.last() / s.split_first() / s.split_last()
s.iter() / s.iter_mut()
s.chunks(n) / s.chunks_exact(n)
s.windows(n)                     // deslizante, tamaño n, WindowsIter
s.split_at(i) -> (&[T], &[T])
s.split(|x| pred(x))             // iterador de subslices
s.partition_point(|x| pred(x))
s.binary_search(&v)              // T: Ord
s.contains(&v) -> Bool           // T: PartialEq
s.starts_with(&prefix) / s.ends_with(&suffix)
s.as_ptr() / s.as_mut_ptr() -> *const/mut T    // puente inseguro
```

`List<T>.as_slice()` y `List<T>.as_mut_slice()` le dan `&[T]` / `&mut [T]` para
interoperar con funciones que aceptan slices.

### Intercambiar elementos entre mitades de una división {#exchanging-elements-across-a-split}

Para un slice mutable, `split_at_mut(middle)` devuelve la parte anterior a
`middle` y la parte que comienza allí. Ambas partes toman prestado del mismo
propietario. Un elemento de cada parte puede pasarse a `swap` en la misma llamada.
Dividir en cero deja la primera parte vacía. Dividir en la longitud deja la
segunda vacía.

```verum
mount core.base.memory.{swap as exchange};
mount core.collections.slice;

fn exchange_elements(values: &mut [Int], middle: Int, left_index: Int, right_index: Int) {
    let (left, right) = values.split_at_mut(middle);
    exchange(&mut left[left_index], &mut right[right_index]);
}
```

Un slice también tiene un método `swap(a, b)`. Ambos índices son relativos a ese
slice. Índices iguales dejan el elemento en su lugar, y cualquiera de los índices
fuera del
slice activa una aserción de límites.

### Búsqueda y ordenación de slices prestados {#searching-and-ordering-borrowed-slices}

`binary_search_by_key` toma una consulta prestada y una función que extrae una
clave ordenada de cada elemento. El slice ya debe estar ordenado por esa clave.
Un acierto devuelve `Result.Ok(index)` en un elemento coincidente. Un fallo
devuelve `Result.Err(index)` en la posición de inserción, incluido cualquiera de
los extremos.

`sort_by` y `sort_by_key` preservan el orden original de los elementos iguales.
Comparan elementos prestados y los mueven mediante intercambios, por lo que los
elementos y claves afines pueden participar. Su almacenamiento temporal es
proporcional a la longitud del slice y guarda posiciones enteras.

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

`rows.as_slice().chunks(2)` toma prestado de `rows`. Con `[11, 13, 17]`, las
llamadas sucesivas a `next()` producen `[11, 13]`, luego `[17]` y luego
`Maybe.None`. Aún puede leer el primer fragmento después de obtener el segundo
mientras `rows` permanezca vivo. El intérprete también devuelve el primer
fragmento exacto, ventana deslizante o pieza delimitada por predicado.
En macOS, la compilación nativa también puede rechazar el destino del método de
slice para `binary_search_by_key` o la llamada al comparador en `sort_by`.


---

## Resumen de implementación {#implementation-summary}

| Colección | Implementación predeterminada | Notas |
|---|---|---|
| `List<T>` | búfer contiguo extensible, factor = 2 | `@repr(contiguous, growth = N)` sobreescribible |
| `Map<K,V>` | sondeo Robin Hood en el código fuente; almacenamiento separado en el intérprete | Véase [Soporte de Map](#map-support); aún no se ha establecido una representación de entrada compartida. |
| `Set<T>` | Swiss-set | igual que `Map` |
| `BTreeMap<K,V>` | árbol B de grado mínimo 6 | hasta once claves por nodo |
| `BTreeSet<T>` | `BTreeMap<T, ()>` | ordenado por `T: Ord` |
| `BinaryHeap<T>` | montículo binario respaldado por arreglo | 4-ario pendiente de evaluación |
| `Deque<T>` | búfer circular | la rotación solo actualiza punteros |

---

## Véase también {#see-also}

- **[base](/es/docs/stdlib/base)** — protocolo `Iterator` y adaptadores.
- **[text](/es/docs/stdlib/text)** — `Text` («colección de escalares Unicode» semántica).
- **[sync](/es/docs/stdlib/sync)** — envoltorios con bloqueo (`Mutex<List<T>>`, etc.).
- **[Lenguaje → patrones](/es/docs/language/patterns)** — patrones de slice, registro y resto sobre estos tipos.

---

## Cachés {#caches}

### `LruCache<K, V>` {#lrucache}

Insertar una clave igual reemplaza su valor y devuelve el valor anterior.
`get` mueve la entrada coincidente a la posición usada más recientemente.
`peek` deja su posición sin cambios. Ambos devuelven una copia con propiedad y
requieren `V: Clone`. Las claves requieren `Hash + Eq`. `remove` transfiere el
valor almacenado al llamador, incluidos los valores afines.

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

`stats()` proporciona contadores de solo lectura `size()`, `hits()`, `misses()` y
`evicted()`. Ambas cachés ajustan a uno las capacidades inferiores a uno y
preservan sus contadores a través de `clear()`.

### `TtlCache<K, V>` {#ttlcache}

`TtlCacheConfig.new(capacity, default_ttl)` establece la capacidad y el tiempo de
vida predeterminado. `insert_with_ttl` establece el tiempo de vida de una
entrada individual. `get` comprueba el plazo monotónico y devuelve una referencia
al valor almacenado mientras la entrada esté viva. Vincule la consulta antes de
conservar un `Maybe<&V>` tipado explícitamente y termine de usar la referencia
antes de mutar la caché.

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
capacidad incrementa `evicted()`. Las estadísticas restantes usan los mismos
accesores que `LruCache`.

En compilaciones nativas de macOS, el primer `insert(5, 19)` se completa en ambas
cachés y la LRU informa un tamaño de uno. El `get(&5)` posterior puede dar un
resultado incorrecto en cualquiera de las dos cachés. El intérprete recupera 19
de ambas.

---

## Bocetos probabilísticos {#probabilistic-sketches}

El trío Bloom / HLL / Count-Min — respuestas con memoria acotada a «¿está X allí?»,
«¿cuántos distintos?» y «¿con qué frecuencia?». Hashing con clave HMAC-SHA256 y
claves por filtro obtenidas de un CSPRNG; las entradas adversarias no pueden
desviar el error más allá de la cota teórica.

:::caution{title="Ninguno de los tres se construye en el Nivel 0"}
Comprobado. `BloomFilter.new(...)`, `HyperLogLog.new(12)` y
`CountMinSketch.with_target(...)` se detienen cada uno en el constructor:

```text
Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

Se trata de la clave CSPRNG descrita en el párrafo anterior: los tres se
inicializan desde `random.secure.fill_secure`, y esa llamada no se resuelve
desde dentro de la biblioteca estándar. La misma función llamada directamente
desde su propio programa funciona — `fill_secure(&mut buf)` rellena una
`List<Byte>` de cuatro bytes, 4 de 4 distintos de cero — por lo que la
aleatoriedad está bien y el cableado no. Nada que pueda pasar a estos
constructores lo evita.

Todo lo que sigue describe la superficie prevista, y la cobertura de variantes de
error que cita la tabla de conformidad es real; la ruta en vivo no lo es.
:::

### `BloomFilter` {#bloomfilter}

```verum
let mut bf = BloomFilter.with_target(
    100_000,   // elementos esperados
    1000,      // tasa objetivo de FP × 1.000.000 (0,1 %)
);

bf.insert(key);
if bf.contains(key) { ... }
let was_present = bf.check_and_set(key);   // verificación y asignación atómica
bf.clear();                                 // se genera una nueva clave HMAC
```

Hashing doble de Kirsch-Mitzenmacher: una llamada HMAC → dos mitades de 64 bits
→ k desplazamientos de sondeo mediante `h1 + i × h2 mod m`. Operación típica:
~150 ns de extremo a extremo.

### `HyperLogLog` {#hyperloglog}

```verum
let mut hll = HyperLogLog.new(DEFAULT_PRECISION);   // p=14 ≈ 12 KiB, 0,81 % de error
hll.add(b"user:alice");
hll.add(b"user:bob");
let approx_distinct: UInt64 = hll.estimate();

// Los bocetos fusionables entre procesos comparten una clave de 32 bytes.
let merged = HyperLogLog.new_with_key(p, shared_key);
merged.merge(&other)?;
```

Flajolet et al. 2007 con corrección de conteo lineal para rangos pequeños.
La precisión `p ∈ [4, 16]` controla memoria/exactitud: p=14 es el valor
predeterminado de Redis PFCOUNT.

### `CountMinSketch` {#countminsketch}

```verum
let mut cms = CountMinSketch.with_target(0.001, 0.001);
// ≤ 0,1 % de error (ε) con 99,9 % de confianza (1 - δ) — 76 KiB.

cms.add(b"user:alice");
cms.add_n(b"bulk-import", 500);
let upper_bound = cms.estimate(b"user:alice");   // puede sobreestimar, pero nunca subestimar
```

Cormode & Muthukrishnan 2005. Anchura w = ⌈e / ε⌉, profundidad d = ⌈ln(1/δ)⌉.
Celdas u32 saturadas — sin desbordamiento cíclico incluso con elementos muy
frecuentes más allá de 4 mil millones de observaciones.

### `Reservoir<T>` {#reservoir}

`Reservoir.new(k)` ajusta la capacidad al menos a uno. `offer(item)` retiene los
primeros `capacity()` elementos. Una vez lleno, extrae un rango no sesgado de la
fuente aleatoria del sistema operativo. Cuando el rango es inferior a la
capacidad, el nuevo elemento reemplaza esa ranura. El valor devuelto indica si
esta oferta retuvo el elemento. Tras observar `n` elementos, cada uno tiene
probabilidad de retención `min(1, capacity / n)`.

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
todo el rango de `UInt64`. Ofrecer un elemento más después de `UInt64.MAX`
observaciones entra en pánico antes de que la muestra cambie.

`reset()` descarta los elementos retenidos, preserva la capacidad y reinicia el
conteo a cero. `take()` consume el reservorio y transfiere sus muestras,
incluidos los registros afines, a una `List<T>` con propiedad. Los elementos de
la muestra no necesitan `Clone`.

---

## `ConsistentHashRing` {#consistenthashring}

```verum
let mut ring = ConsistentHashRing.new();    // 160 nodos virtuales predeterminados (Ketama)
ring.add_node(Text.from("cache-a"));
ring.add_node(Text.from("cache-b"));
ring.add_node(Text.from("cache-c"));

let primary: Maybe<Text> = ring.node_for_key(b"session:42");
let replicas: List<Text> = ring.nodes_for_key(b"key", 3);
```

Derivación de posiciones compatible con Ketama — las posiciones de los nodos
virtuales son `sha256(node_name + "-" + decimal(vnode_idx))[..8]` como u64 LE.
Compatible en formato de cable con Ketama de memcached, ring_hash de Redis y el
balanceador de carga `ring_hash` de Envoy.

Añadir/eliminar un nodo mueve solo `key_count / node_count` entradas (la
propiedad de hashing consistente). `nodes_for_key(key, N)` devuelve N nodos
distintos en orden de preferencia — primero el primario, luego las réplicas.

---

## `UnionFindInt` y `UnionFind<T>` — conjuntos disjuntos (Disjoint-Set Union) {#unionfindint-and-unionfind-disjoint-set-union}

Use un bosque de conjuntos disjuntos para rastrear componentes conforme llegan
las aristas. Una unión exitosa fusiona dos componentes. Repetir la unión devuelve
`false`. Las consultas pueden determinar pertenencia, tamaño del componente o el
representante compartido por todos los miembros.

### Claves enteras densas {#dense-integer-keys}

`UnionFindInt.new(n)` crea un componente para cada entero en `0..n`. Un préstamo
compartido puede inspeccionar el bosque con `representative`. Con un préstamo
exclusivo, `find` también comprime el camino, haciendo más baratas las consultas
posteriores.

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

`UnionFind<T>` acepta claves que implementen `Hash` y `Eq`. Almacena cada clave
distinta una vez y resuelve las colisiones de hash mediante igualdad. Un bosque
denso de enteros rastrea los componentes. Solo `find`, que devuelve una clave
con propiedad, requiere `T: Clone`.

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

`make` registra una clave y `union` registra ambos extremos. Las consultas tratan
una clave no registrada como su propio singleton y dejan sin cambios el conteo de
claves registradas. El representante puede cambiar tras una unión. Use `same_set`
para comprobar la pertenencia.

### Costos de las operaciones {#operation-costs}

| Operación | Bosque denso |
| --- | --- |
| `representative` mediante un préstamo compartido | `O(log n)` peor caso por unión por rango |
| `find`, `union`, `same_set`, `component_size` | Amortizado `O(α(n))` con compresión de caminos |
| `len`, `component_count` | `O(1)` |
| `clear` en `UnionFindInt` | `O(n)` |

Las operaciones genéricas también calculan el hash de cada clave consultada y
comparan las claves que comparten su hash. Cuando todas las claves tienen el
mismo hash, una búsqueda puede examinar todas las claves registradas.

---

## Defectos abiertos en colecciones {#open-defects-in-collections}

Los controles registrados sobre mapas poblados identifican tres familias de fallos.
Estos resultados se aplican a la superficie probada del intérprete; no establecen
una cobertura nativa completa.

| Defecto | Dónde se manifiesta | Evidencia |
|---|---|---|
| El acceso a la disposición del código fuente puede fallar: `entry`, `get_key_value`, `get_or_default`, `remove_entry`, `into_keys`, `into_values`, `invert` | incluye mapas poblados; el método y la ruta importan | fallos de acceso a campos; véase [Soporte de Map](#map-support) |
| `clone` y `partition` pueden producir una trampa | al copiar y particionar un mapa | una desreferencia nula en `Map.clone` y `Map.partition` |
| `extend` no encuentra `next` en su receptor en absoluto | al fusionar un mapa en otro | el mapa llega donde se esperaba un iterador |

`entry` también tiene un control fallido en mapas poblados. Un mapa vacío no es
una explicación suficiente para el fallo.

Las operaciones básicas de búsqueda y actualización tienen cobertura en el
intérprete. Esto no establece corrección para cada operación de entrada, ayudante
de iteración, cambio de capacidad o ruta de ejecución nativa; consulte
[Soporte de Map](#map-support).

Los iteradores de claves y valores, incluidos `keys_list()` y `values_list()`,
tienen cobertura de ejecución en el intérprete. La copia de mapas sigue siendo
una limitación separada: `Data.merge` en `core.base.data` llama a `Map.clone` y
puede encontrar su fallo.

### Soluciones alternativas {#workarounds}

`to_entries()` responde correctamente, por lo que una búsqueda que produce pares
es un filtro sobre ella. Para código con forma de `entry`, use `get` seguido de
`insert` cuando una búsqueda y actualización separadas encajen con la operación.

### Controles funcionales específicos {#focused-working-controls}

Estos comportamientos cuentan con controles de ejecución individuales:

* **`Map.get` en un fallo** devuelve `Maybe.None`.
* **`Map.get_mut`** devuelve `Maybe.None` en un fallo y una referencia mutable
  en un acierto. El reemplazo escalar y la mutación de variantes anidadas son
  visibles mediante una búsqueda posterior bajo el intérprete.
* **`Map.contains_key`** responde `true` para una clave presente y `false` para
  una ausente.
* **Igualdad de `Text`** sobre literales idénticos en bytes es `true`, y `false`
  sobre literales distintos.
* **`Text.from_utf8_unchecked`** construye un `Text` cuya longitud
  `as_bytes().len()` coincide con su `len()` — dos bytes entran, dos bytes salen.
* **`Reservoir.offer`** usa la entropía del sistema operativo provista por `random_u64`.

Use los controles ejecutables y las auditorías por módulo enlazadas para evaluar
la API relevante y el backend de ejecución.

## Arquitectura de colecciones {#collection-architecture}

No todas las colecciones están igual de listas. Esto es lo que funciona hoy bajo
el intérprete y a qué recurrir en su lugar cuando no lo hace.

| Módulo | Estado | Qué no funciona todavía |
|---|---|---|
| `lru` | stable | — |
| `deque` | stable | — |
| `reservoir` | usable | [Reservoir](#reservoir) describe el reemplazo, la transferencia y el desbordamiento del conteo. |
| `toposort` | partial | [Colecciones de grafos](#graph-collections) describe el ordenamiento y la cobertura nativa en macOS. |
| `heap` | usable | `Heap.into_inner` no despacha sobre un receptor genérico |
| `set` | usable | `into_list` y `extract_if` |
| `map` | partial | [Soporte de Map](#map-support) describe las limitaciones de búsqueda, mutación, entrada e iterador. |
| `list` | usable | `List.of`, `from_elem`, `fill` y los ayudantes de barajado |
| `slice` | usable | `position` despacha al método incorrecto |
| `multiset` | limited | `iter()` no despacha a través del envoltorio |
| `trie` | partial | El intérprete admite operaciones exactas y por prefijo. La ejecución nativa en macOS tiene límites para claves de arreglo fijo y búsqueda del prefijo más largo. [Trie de bytes](#byte-trie) |
| `btree` | partial | El intérprete admite inserción, búsqueda mutable, eliminación de entradas almacenadas y extracción de ambos extremos entre divisiones y fusiones de nodos. La ejecución nativa en macOS puede fallar con un fallo de memoria durante un programa que hace crecer el mapa a través de múltiples divisiones de nodos. |
| `bloom` / `hyperloglog` / `count_min` | limited | el ayudante de hashing que comparten no se resuelve entre límites de módulos |
| `alias_sampler` | limited | la construcción está bloqueada por el mismo defecto de resolución |

Las tres estructuras probabilísticas y `alias_sampler` comparten UNA única causa,
no cuatro: una llamada que cruza un límite de módulo se resuelve por id numérico
dentro del módulo productor, de modo que un cuerpo de la biblioteca estándar
alcanzado transitivamente —uno cuyo módulo de origen el programa nunca montó
directamente— puede aterrizar en una función sin relación. Es una única
corrección, y cerrarla hace avanzar las cuatro a la vez.
