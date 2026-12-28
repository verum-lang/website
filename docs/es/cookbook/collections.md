---
title: Colecciones
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap: modismos y recetas para cada operación."
locale: "es"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/es/docs/cookbook/collections"
---

# Colecciones {#collections}

Las colecciones estándar de Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — comparten un esquema coherente
de nombres semánticamente honesto. Las colecciones implementan
`IntoIterator`, `Clone`, `Debug`, `Eq` y `Default`, y exponen iteradores
`.iter()` / `.iter_mut()`.

Para consultar la superficie normativa de API de cada tipo, véase
[`stdlib/collections`](/es/docs/stdlib/collections).

## Construcción {#constructing}

```verum
// Vacía
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Literal y constructor explícito
let xs = [1, 2, 3, 4, 5];                    // literal de lista
let ys = [0; 10];                             // 10 copias de 0
let zs = List.from([1, 2, 3]);               // constructor explícito desde un arreglo

// Desde iterador
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Constructor con capacidad
let big: List<Int> = List.with_capacity(1024);

// Desde rango
let r: List<Int> = (0..100).collect();
```

De forma similar para `Map`, `Set`, etc.:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Acceso {#access}

Las formas de llamada siguientes son extractos de referencia de API, no programas independientes.

```verum
xs[0]                                // entra en pánico si está fuera de rango
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // entra en pánico si falta
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Prefiere `.get` frente a `[]` cuando el índice o la clave puedan estar ausentes: `.get`
devuelve `Maybe` y hace cortocircuito de forma elegante con `?`.

### Valores de `Map` y acceso mutable {#map-values-and-mutable-access}

`get` toma su clave por valor. Su resultado `Maybe<V>` no es un préstamo del
almacenamiento del mapa, aunque las referencias dentro de `V` aún pueden crear alias hacia otros
objetos. `get_mut` toma una clave prestada y devuelve una referencia mutable
a la ranura de valor existente. Mantén ese préstamo dentro del tiempo de vida del mapa
y termínalo antes de inserciones, eliminaciones, limpiezas, cambios de capacidad o
cualquier otra reconstrucción de la tabla. La sintaxis de préstamo no garantiza que se detecte
toda referencia invalidada.

El ejemplo completo siguiente contrasta un valor escalar devuelto por `get`
con una escritura a través de `get_mut`. Se ejecuta bajo el intérprete; AOT nativo
y otras operaciones de `Map` tienen
[límites de soporte](/es/docs/stdlib/collections#map-support) independientes.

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

## Mutación {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); reordena

map.insert(key, value) -> Maybe<V>  // devuelve el valor anterior
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true si se acaba de insertar
set.remove(value) -> Bool           // true si estaba presente
```

## La API `entry` {#the-entry-api}

La **API `entry`** es la forma que declara la biblioteca estándar para
«insertar o actualizar»:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Una sola búsqueda en lugar de la danza de `.contains_key + .get + .insert`.

:::warning

**Limitación conocida:** la API `entry` del intérprete está incompleta.
Puede fallar tanto en mapas poblados como en mapas vacíos. El intérprete
mantiene una representación de entrada de `Map` separada que métodos en código fuente como
`entry`, `get_key_value` y `remove_entry` no pueden leer de forma fiable.
Los fragmentos con `entry` aquí describen la API declarada; no son recetas
soportadas. Consulta [Soporte de Map](/es/docs/stdlib/collections#map-support) para conocer el
límite actual del backend.

Las operaciones básicas de búsqueda y actualización las maneja la ruta de tiempo de ejecución
del intérprete; una búsqueda exitosa no valida la API `entry`.

Usa una búsqueda explícita seguida de una inserción:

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

Esto cuesta una segunda búsqueda y evita la API `entry` incompleta.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Coincidencia de patrones sobre la entrada:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Iteración {#iteration}

Toda colección itera:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - T en propiedad (consume xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // (K, V) en propiedad (consume map)
```

Para `Map`, `iter_mut` y `values_mut` producen valores prestados, mientras que
`drain` elimina entradas y produce pares `(K, V)` en propiedad. Finaliza los iteradores
y préstamos pendientes antes de modificar la estructura de la tabla. Consulta
[Soporte de Map](/es/docs/stdlib/collections#map-support) para conocer los límites de iteración.

### Pila de combinadores {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Agrupar es un método sobre `List`, no un adaptador de iterador: no
// existe `into_group_map`. `group_by` devuelve directamente un `Map<K, List<T>>`,
// así que un conteo es `len()` sobre cada grupo.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Conteo {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Esto usa la API `entry`, así que conlleva la misma limitación del intérprete que
[La API `entry`](#the-entry-api) arriba; usa `get_or` + `insert` dentro del
`fold` en su lugar.

O con una comprensión:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Véase [language/comprehensions](/es/docs/language/comprehensions).)

## Agrupación {#grouping}

```verum
// `List.group_by(&self, key_fn)` — está en la propia lista, y ya
// devuelve el mapa. `into_group_map_by` no existe.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` incluye dos funciones libres `group_by` además del
método, y difieren en lo que devuelven: la de `map.vr` toma
un iterador y devuelve `Map<K, List<T>>`, mientras que la de `list.vr` toma un
`&List` y devuelve `List<(K, List<T>)>` — una lista de asociación, no un
mapa. Elige según el tipo de retorno que desees.

O manualmente:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Misma limitación que [La API `entry`](#the-entry-api). Lee el grupo con `get_or`, haz `push` y vuelve a insertarlo con `insert`.

## Ordenación {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // estable, in situ
xs.sort_unstable();                   // más rápido, no estable
xs.sort_by(|a, b| a.cmp(b));          // comparador personalizado
xs.sort_by_key(|x| key(x));           // T → K

// Producir una nueva lista ordenada:
let ys = xs.sorted();                 // clonar + ordenar

// BTreeMap/BTreeSet ya están ordenados — itera en orden de claves.
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

Para los K elementos mayores, `BinaryHeap` es O(n log k), no O(n log n):

```verum
// `BinaryHeap` ya incluye `top_k` y `bottom_k`; esta es la forma que
// tienen, conservada porque escribirla muestra el envoltorio `Reverse`.
// Recurre a `heap.top_k(k)` en código real.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` convierte un max-heap en un min-heap. `BinaryHeap` (máximo por
defecto) + `Reverse` es el patrón idiomático de top-K.

## Deduplicación {#deduplication}

```verum
// Conserva el orden de primera aparición:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Elementos únicos sin orden (el Set por hash no conserva el orden):
let unique: Set<Int> = xs.iter().cloned().collect();

// En orden clasificado:
xs.sort();
xs.dedup();                           // elimina duplicados consecutivos

// Por clave:
xs.dedup_by_key(|x| x.id);
```

## Ventanas deslizantes y bloques {#sliding-windows-and-chunks}

En `List<T>`, `windows` y `chunks` devuelven un `List<List<T>>` de forma inmediata
(requiere `T: Clone`). En porciones (`&[T]`), devuelven iteradores perezosos `Windows<T>`
y `Chunks<T>` que producen `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Operaciones de conjuntos {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Los cuatro devuelven un `Set<T>` directamente — construido de forma inmediata, no una vista perezosa.
// Aquí no hay ningún iterador al que hacer `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque: frente y fondo {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // rotar
d.rotate_right(3);
```

## BTreeMap: mapa ordenado {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Porción acotada mediante iteración ordenada (BTreeMap.range espera RangeBounds<K>,
// que los tipos Range integrados aún no implementan):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 y 2
}
```

Usa `BTreeMap` cuando necesites **iteración ordenada** o recorrido de claves
ordenado (`first_key_value`, `last_key_value`, `keys`, `values`).
`Map` (por hash) es más rápido para búsquedas simples de clave, pero no mantiene el orden.

## Capacidad y reasignación {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // asegura que quepan 500 más
xs.shrink_to_fit();                   // reduce lo no usado
xs.shrink_to(100);                    // reduce al menos hasta 100

let cap = xs.capacity();
let n = xs.len();
```

Preasignar evita sobrecostos de rehash y recrecimiento cuando conoces el
tamaño final.

## Notas sobre disposición de memoria {#memory-layout-notes}

Según la [honestidad semántica](/es/docs/foundations/semantic-honesty):

- `List<T>` puede ser un búfer contiguo, un búfer circular o una cuerda (rope),
  elegido mediante optimización guiada por perfil. No dependas de una disposición
  específica.
- `Map<K, V>` puede ser una tabla Swiss, un árbol B o un hash perfecto.
- `Set<T>` es `Map<T, ()>` internamente.
- `Deque<T>` y `BinaryHeap<T>` se comprometen con su implementación por
  nombre.

La cláusula `with [...]` es atenuación de **capacidades** — restringe para qué
puede usarse un valor (`Read`, `Write`, `Network`, `FileSystem` o una
capacidad que tú mismo nombres), no cómo se distribuye en memoria:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Para una disposición **específica** no existe ningún ajuste en los tipos semánticos. Usa una
[construcción de búfer de bytes empaquetado](../language/types.md#byte-buffers-and-ffi)
para FFI orientada a bytes: un tipo como `[Byte; 64]` por sí solo no garantiza
la disposición de almacenamiento de un valor devuelto arbitrario. `@repr(C)` fija el
orden de los campos de un registro para FFI. La
[conversión de retorno de arreglo a lista](../language/types.md#returning-an-array-as-a-list)
soportada asigna almacenamiento de lista y copia elementos; su resultado no promete
bytes crudos contiguos.

## Errores comunes {#pitfalls}

### `xs.remove(i)` es O(n) {#xs-remove-i-is-o-n}

Desplaza todos los elementos posteriores. Para una eliminación en O(1) que no preserva
el orden, usa `.swap_remove(i)`.

### `map[key]` entra en pánico si falta {#map-key-panics-on-missing}

Usa `.get(key)` y `match`/`?` en lugar de `map[key]` en código de
producción.

### Invalidación de iteradores {#iterator-invalidation}

Mutar una `List` o un `Map` invalida los préstamos hacia ella:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // ERROR DE COMPILACIÓN: &xs activo
```

Saca el préstamo del ámbito o reestructura el código.

### No hagas `clone()` de una colección para leer {#don-t-clone-a-collection-to-read}

```verum
// Mal — clona toda la colección:
for x in xs.clone() { ... }

// Bien:
for x in &xs { ... }
```

## Véase también {#see-also}

- **[`stdlib/collections`](/es/docs/stdlib/collections)** — referencia
  normativa de API.
- **[`stdlib/base`](/es/docs/stdlib/base)** — `Iterator`, adaptadores.
- **[language/types](/es/docs/language/types)** — tipos de colección en
  la gramática de tipos.
- **[Comprensiones](/es/docs/language/comprehensions)** — comprensiones de
  listas/mapas/conjuntos.
- **[Genéricos](/es/docs/language/generics)** — parametrización sobre
  tipos de elementos de colección.
