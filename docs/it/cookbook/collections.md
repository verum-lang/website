---
title: "Collezioni"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — idiomi e ricette per ogni operazione."
locale: "it"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/it/docs/cookbook/collections"
---

# Collezioni {#collections}

Le collezioni standard di Verum — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — condividono uno schema di
denominazione coerente e semanticamente onesto. Le collezioni implementano
`IntoIterator`, `Clone`, `Debug`, `Eq` e `Default`, ed espongono gli
iteratori `.iter()` / `.iter_mut()`.

Per la superficie API normativa di ciascun tipo, vedi
[`stdlib/collections`](/it/docs/stdlib/collections).

## Costruzione {#constructing}

```verum
// Vuota
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Letterale e costruttore esplicito
let xs = [1, 2, 3, 4, 5];                    // letterale di lista
let ys = [0; 10];                             // 10 copie di 0
let zs = List.from([1, 2, 3]);               // costruttore esplicito da array

// Da iteratore
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Costruttore con capacità
let big: List<Int> = List.with_capacity(1024);

// Da intervallo
let r: List<Int> = (0..100).collect();
```

Analogamente per `Map`, `Set`, ecc.:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Accesso {#access}

Le forme di chiamata seguenti sono estratti di riferimento dell'API, non
programmi autonomi.

```verum
xs[0]                                // va in panic se fuori intervallo
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // va in panic se mancante
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Preferisci `.get` rispetto a `[]` quando l'indice o la chiave potrebbe
essere assente — `.get` restituisce `Maybe` e cortocircuita in modo pulito
con `?`.

### Valori di `Map` e accesso mutabile {#map-values-and-mutable-access}

`get` accetta la chiave per valore. Il suo risultato `Maybe<V>` non è un
prestito della memoria della mappa, sebbene eventuali riferimenti dentro `V`
possano comunque fare aliasing con altri oggetti. `get_mut` accetta una
chiave in prestito e restituisce un riferimento mutabile allo slot di valore
esistente. Mantieni quel prestito entro il tempo di vita della mappa e
terminalo prima di inserimenti, rimozioni, svuotamenti, cambi di capacità o
altre ricostruzioni della tabella. La sintassi di prestito non garantisce
che ogni riferimento invalidato venga rilevato.

L'esempio completo seguente mette a confronto un valore scalare restituito
da `get` con una scrittura tramite `get_mut`. Viene eseguito sotto
l'interprete; l'AOT nativo e altre operazioni su `Map` hanno
[limiti di supporto](/it/docs/stdlib/collections#map-support) separati.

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

## Mutazione {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); riordina

map.insert(key, value) -> Maybe<V>  // restituisce il vecchio valore
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true se appena inserito
set.remove(value) -> Bool           // true se era presente
```

## L'API `entry` {#the-entry-api}

L'**API `entry`** è la forma che la libreria standard dichiara per
«inserisci o aggiorna»:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Una sola ricerca al posto della sequenza `.contains_key + .get + .insert`.

:::warning

**Limitazione nota:** l'API `entry` dell'interprete è incompleta. Può
fallire tanto sulle mappe popolate quanto su quelle vuote. L'interprete
mantiene una rappresentazione separata delle entry di `Map` che metodi
sorgente come `entry`, `get_key_value` e `remove_entry` non riescono a
leggere in modo affidabile. Gli snippet con `entry` qui descrivono l'API
dichiarata; non sono ricette supportate. Vedi
[Supporto per Map](/it/docs/stdlib/collections#map-support) per il confine
attuale del backend.

Le operazioni di base di ricerca e aggiornamento sono gestite dal percorso
runtime dell'interprete; una ricerca riuscita non valida l'API `entry`.

Usa una ricerca esplicita seguita da un inserimento:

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

Questo comporta una seconda ricerca ed evita l'API `entry` incompleta.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Pattern match sulla entry:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Iterazione {#iteration}

Ogni collezione supporta l'iterazione:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - T posseduto (consuma xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // (K, V) posseduti (consuma map)
```

Per `Map`, `iter_mut` e `values_mut` producono valori in prestito, mentre
`drain` rimuove le entry e produce coppie `(K, V)` possedute. Termina gli
iteratori e i prestiti pendenti prima di modificare la struttura della
tabella. Vedi [Supporto per Map](/it/docs/stdlib/collections#map-support) per
i limiti sugli iteratori.

### Catena di combinatori {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Il raggruppamento è un metodo di `List`, non un adattatore di iteratore:
// non esiste `into_group_map`. `group_by` restituisce direttamente una
// `Map<K, List<T>>`, quindi un conteggio è `len()` su ciascun gruppo.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Conteggio {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Questo usa l'API `entry`, quindi porta con sé la stessa limitazione
dell'interprete vista in [L'API `entry`](#the-entry-api) sopra; usa invece
`get_or` + `insert` dentro il `fold`.

Oppure con una comprehension:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Vedi [language/comprehensions](/it/docs/language/comprehensions).)

## Raggruppamento {#grouping}

```verum
// `List.group_by(&self, key_fn)` — sulla lista stessa, e restituisce già
// la mappa. `into_group_map_by` non esiste.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` contiene due funzioni libere `group_by` oltre al
metodo, e differiscono in ciò che restituiscono: quella in `map.vr` accetta
un iteratore e restituisce `Map<K, List<T>>`, mentre quella in `list.vr`
accetta un `&List` e restituisce `List<(K, List<T>)>` — una lista di
associazione, non una mappa. Scegli in base al tipo di ritorno desiderato.

Oppure manualmente:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Stessa limitazione di [L'API `entry`](#the-entry-api). Leggi il gruppo con
`get_or`, fai `push`, poi reinseriscilo con `insert`.

## Ordinamento {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // stabile, sul posto
xs.sort_unstable();                   // più veloce, non stabile
xs.sort_by(|a, b| a.cmp(b));          // comparatore personalizzato
xs.sort_by_key(|x| key(x));           // T → K

// Produce una nuova lista ordinata:
let ys = xs.sorted();                 // clone + sort

// BTreeMap/BTreeSet sono già ordinati — iterano in ordine di chiave.
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

Per i K elementi maggiori, `BinaryHeap` è O(n log k), non O(n log n):

```verum
// `BinaryHeap` include già `top_k` e `bottom_k`; questa è la loro forma,
// mantenuta perché scriverla mostra il wrapper `Reverse`.
// Nel codice reale usa `heap.top_k(k)`.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` trasforma un max-heap in un min-heap. `BinaryHeap` (max per
impostazione predefinita) + `Reverse` è il pattern idiomatico per top-K.

## Deduplicazione {#deduplication}

```verum
// Mantiene l'ordine di prima apparizione:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Elementi unici non ordinati (un Set hash non preserva l'ordine):
let unique: Set<Int> = xs.iter().cloned().collect();

// Ordine ordinato:
xs.sort();
xs.dedup();                           // rimuove i duplicati consecutivi

// Per chiave:
xs.dedup_by_key(|x| x.id);
```

## Finestre scorrevoli e chunk {#sliding-windows-and-chunks}

Su `List<T>`, `windows` e `chunks` restituiscono una `List<List<T>>` eager
(richiedendo `T: Clone`). Sulle slice (`&[T]`), restituiscono iteratori
lazy `Windows<T>` e `Chunks<T>` che producono `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Operazioni sugli insiemi {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Tutte e quattro restituiscono direttamente un `Set<T>` — costruito in modo eager,
// non una vista lazy. Qui non c'è alcun iteratore su cui chiamare `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — testa e coda {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // ruota
d.rotate_right(3);
```

## BTreeMap — mappa ordinata {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Sottoinsieme limitato tramite iterazione ordinata (BTreeMap.range richiede
// RangeBounds<K>, che i tipi Range integrati non implementano ancora):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 e 2
}
```

Usa `BTreeMap` quando ti serve **iterazione ordinata** o attraversamento
ordinato delle chiavi (`first_key_value`, `last_key_value`, `keys`,
`values`). `Map` (basata su hash) è più veloce per le semplici ricerche per
chiave ma non mantiene alcun ordine.

## Capacità e riallocazione {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // assicura spazio per altri 500
xs.shrink_to_fit();                   // riduce lo spazio inutilizzato
xs.shrink_to(100);                    // riduce ad almeno 100

let cap = xs.capacity();
let n = xs.len();
```

Pre-allocare evita il costo di rehashing o riallocazioni quando conosci la
dimensione finale.

## Note sul layout di memoria {#memory-layout-notes}

Secondo l'[onestà semantica](/it/docs/foundations/semantic-honesty):

- `List<T>` può essere un buffer contiguo, un ring buffer o una rope —
  scelto dall'ottimizzazione guidata dal profilo. Non fare affidamento su un
  layout specifico.
- `Map<K, V>` può essere una Swiss-table, un B-tree o un hash perfetto.
- `Set<T>` è `Map<T, ()>` sotto il cofano.
- `Deque<T>` e `BinaryHeap<T>` si impegnano sulla propria implementazione
  fin dal nome.

La clausola `with [...]` rappresenta l'attenuazione delle **capability** —
restringe ciò per cui un valore può essere usato (`Read`, `Write`,
`Network`, `FileSystem`, o una capability che definisci tu), non il suo
layout in memoria:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Per un layout **specifico** non esiste alcuna manopola sui tipi semantici.
Usa una [costruzione con buffer di byte impacchettato](../language/types.md#byte-buffers-and-ffi)
per FFI orientata ai byte: un tipo come `[Byte; 64]` da solo non stabilisce
il layout di memorizzazione di un valore restituito arbitrario. `@repr(C)`
fissa l'ordine dei campi di un record per FFI. La
[conversione supportata da array a lista in ritorno](../language/types.md#returning-an-array-as-a-list)
alloca la memoria della lista e copia gli elementi; il suo risultato non è
una promessa di byte grezzi contigui.

## Insidie {#pitfalls}

### `xs.remove(i)` è O(n) {#xs-remove-i-is-o-n}

Sposta ogni elemento successivo. Per una rimozione in O(1) che non preserva
l'ordine, usa `.swap_remove(i)`.

### `map[key]` va in panic se mancante {#map-key-panics-on-missing}

Usa `.get(key)` e `match`/`?` anziché `map[key]` nel codice di produzione.

### Invalidazione degli iteratori {#iterator-invalidation}

Mutare una `List` o una `Map` invalida i prestiti verso di essa:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // ERRORE DI COMPILAZIONE: &xs attivo
```

Sposta il prestito fuori dallo scope oppure ristruttura.

### Non chiamare `clone()` su una collezione per leggerla {#don-t-clone-a-collection-to-read}

```verum
// Sbagliato — clona tutto:
for x in xs.clone() { ... }

// Corretto:
for x in &xs { ... }
```

## Vedi anche {#see-also}

- **[`stdlib/collections`](/it/docs/stdlib/collections)** — riferimento
  normativo dell'API.
- **[`stdlib/base`](/it/docs/stdlib/base)** — `Iterator`, adattatori.
- **[language/types](/it/docs/language/types)** — tipi di collezione nella
  grammatica dei tipi.
- **[Comprehension](/it/docs/language/comprehensions)** — comprehension per
  liste/mappe/insiemi.
- **[Generics](/it/docs/language/generics)** — parametrizzazione sui tipi
  degli elementi delle collezioni.
