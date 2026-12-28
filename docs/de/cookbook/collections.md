---
title: Sammlungen (Collections)
description: List, Map, Set, Deque, BinaryHeap, BTreeMap — Idiome und Rezepte für jede Operation.
locale: "de"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/de/docs/cookbook/collections"
---

# Sammlungen {#collections}

Verums Standardsammlungen — `List`, `Map`, `Set`, `Deque`,
`BinaryHeap`, `BTreeMap`, `BTreeSet` — teilen ein durchgängiges,
semantisch ehrliches Namensschema. Sammlungen implementieren `IntoIterator`,
`Clone`, `Debug`, `Eq` und `Default` und stellen `.iter()`- /
`.iter_mut()`-Iteratoren bereit.

Für die normative API-Oberfläche jedes Typs siehe
[`stdlib/collections`](/de/docs/stdlib/collections).

## Konstruktion {#constructing}

```verum
// Leer
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Literal & expliziter Konstruktor
let xs = [1, 2, 3, 4, 5];                    // Listenliteral
let ys = [0; 10];                             // 10 Kopien von 0
let zs = List.from([1, 2, 3]);               // expliziter Konstruktor aus Array

// Aus Iterator
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Konstruktor mit Kapazität
let big: List<Int> = List.with_capacity(1024);

// Aus Bereich (Range)
let r: List<Int> = (0..100).collect();
```

Analog für `Map`, `Set` usw.:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Zugriff {#access}

Die folgenden Aufrufformen sind API-Referenzauszüge, keine eigenständigen Programme.

```verum
xs[0]                                // Panic bei Indexüberschreitung
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // Panic bei fehlendem Schlüssel
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Bevorzugen Sie `.get` gegenüber `[]`, wenn der Index oder Schlüssel fehlen könnte — `.get`
gibt `Maybe` zurück und bricht mit `?` elegant ab.

### Map-Werte und veränderlicher Zugriff {#map-values-and-mutable-access}

`get` übernimmt seinen Schlüssel per Wert. Sein `Maybe<V>`-Ergebnis ist kein Borrow
des Speichers der Map, auch wenn Referenzen innerhalb von `V` noch andere Objekte
aliasen können. `get_mut` nimmt einen geborgten Schlüssel entgegen und gibt eine
veränderliche Referenz auf den vorhandenen Wert-Slot zurück. Halten Sie diesen Borrow
innerhalb der Lebensdauer der Map und beenden Sie ihn vor Einfügungen, Entfernungen,
Löschen, Kapazitätsänderungen oder anderen Umbauten der Tabelle. Borrow-Syntax ist
keine Garantie dafür, dass jede invalidierte Referenz erkannt wird.

Das vollständige Beispiel unten stellt einen per `get` zurückgegebenen Skalarwert
einem Schreibzugriff über `get_mut` gegenüber. Es läuft unter dem Interpreter; natives AOT
und andere Map-Operationen unterliegen separaten
[Unterstützungsgrenzen](/de/docs/stdlib/collections#map-support).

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

## Veränderung (Mutation) {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); ordnet um

map.insert(key, value) -> Maybe<V>  // gibt den alten Wert zurück
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true, wenn neu eingefügt
set.remove(value) -> Bool           // true, wenn vorhanden gewesen
```

## Die Entry-API {#the-entry-api}

Die **Entry-API** ist die Form, welche die Standardbibliothek für
„einfügen oder aktualisieren“ deklariert:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Ein Lookup statt des `.contains_key + .get + .insert`-Tanzes.

:::warning

**Bekannte Einschränkung:** Die Entry-API des Interpreters ist unvollständig.
Sie kann sowohl bei gefüllten als auch bei leeren Maps fehlschlagen. Der Interpreter
führt eine separate `Map`-Eintragsrepräsentation, die Quellmethoden wie
`entry`, `get_key_value` und `remove_entry` nicht zuverlässig lesen können.
Die Entry-Snippets hier beschreiben die deklarierte API; sie sind keine unterstützten
Rezepte. Siehe [Map-Unterstützung](/de/docs/stdlib/collections#map-support) für die
aktuelle Backend-Grenze.

Einfache Lookup- und Update-Operationen werden vom Laufzeitpfad des Interpreters
abgewickelt; ein erfolgreicher Lookup validiert die Entry-API nicht.

Verwenden Sie einen expliziten Lookup gefolgt von einer Einfügung:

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

Dies kostet einen zweiten Lookup und umgeht die unvollständige Entry-API.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Pattern-Match auf dem Entry:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Iteration {#iteration}

Jede Sammlung iteriert:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - mit Eigentum T (konsumiert xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // mit Eigentum (K, V) (konsumiert map)
```

Bei `Map` liefern `iter_mut` und `values_mut` geborgte Werte, während
`drain` Einträge entfernt und `(K, V)`-Paare mit Eigentum liefert. Beenden Sie Iteratoren
und ausstehende Borrows, bevor Sie die Struktur der Tabelle verändern. Siehe
[Map-Unterstützung](/de/docs/stdlib/collections#map-support) für Iterator-Grenzen.

### Kombinator-Stack {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Gruppierung ist eine Methode auf `List`, kein Iterator-Adapter: Es gibt
// kein `into_group_map`. `group_by` liefert direkt eine `Map<K, List<T>>`,
// daher ist eine Zählung einfach `len()` über jede Gruppe.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Zählen {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Dies nutzt die Entry-API und unterliegt daher derselben Interpreter-Einschränkung wie
[Die Entry-API](#the-entry-api) oben; verwenden Sie stattdessen `get_or` + `insert`
innerhalb des `fold`.

Oder mit einer Comprehension:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Siehe [language/comprehensions](/de/docs/language/comprehensions).)

## Gruppieren {#grouping}

```verum
// `List.group_by(&self, key_fn)` — auf der Liste selbst, und sie liefert bereits
// die Map zurück. `into_group_map_by` existiert nicht.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` enthält neben der Methode zwei freie `group_by`-Funktionen,
und sie unterscheiden sich in ihrem Rückgabetyp: Diejenige in `map.vr` nimmt
einen Iterator entgegen und liefert `Map<K, List<T>>`, während diejenige in
`list.vr` eine `&List` entgegennimmt und `List<(K, List<T>)>` liefert — eine
Assoziationsliste, keine Map. Wählen Sie je nach gewünschtem Rückgabetyp.

Oder manuell:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

Dieselbe Einschränkung wie bei [Die Entry-API](#the-entry-api). Lesen Sie die Gruppe mit `get_or`, hängen Sie mit `push` an und schreiben Sie sie mit `insert` zurück.

## Sortieren {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // stabil, in-place
xs.sort_unstable();                   // schneller, nicht stabil
xs.sort_by(|a, b| a.cmp(b));          // eigener Vergleicher
xs.sort_by_key(|x| key(x));           // T → K

// Neue sortierte Liste erzeugen:
let ys = xs.sorted();                 // Klon + Sortieren

// BTreeMap/BTreeSet sind bereits geordnet — Iteration in Schlüsselreihenfolge.
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

Für die größten K Elemente arbeitet `BinaryHeap` in O(n log k), nicht in O(n log n):

```verum
// `BinaryHeap` liefert bereits `top_k` und `bottom_k` mit; das hier ist die Form,
// die sie haben — behalten, weil das Ausschreiben den `Reverse`-Wrapper zeigt.
// Greifen Sie in produktivem Code zu `heap.top_k(k)`.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` macht aus einem Max-Heap einen Min-Heap. `BinaryHeap` (standardmäßig Max)
+ `Reverse` ist das idiomatische Top-K-Muster.

## Deduplizierung {#deduplication}

```verum
// Reihenfolge beim ersten Auftreten erhalten:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Ungeordnete eindeutige Elemente (Hash-Set bewahrt keine Reihenfolge):
let unique: Set<Int> = xs.iter().cloned().collect();

// Sortierte Reihenfolge:
xs.sort();
xs.dedup();                           // aufeinanderfolgende Duplikate entfernen

// Nach Schlüssel:
xs.dedup_by_key(|x| x.id);
```

## Gleitende Fenster und Chunks {#sliding-windows-and-chunks}

Auf `List<T>` geben `windows` und `chunks` eine eager erzeugte `List<List<T>>`
zurück (erfordert `T: Clone`). Auf Slices (`&[T]`) liefern sie lazy
`Windows<T>`- und `Chunks<T>`-Iteratoren, die `&[T]` ergeben:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Mengenoperationen {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Alle vier geben direkt ein `Set<T>` zurück — eager erstellt, keine lazy View.
// Hier gibt es keinen Iterator für `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — vorne und hinten {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // rotieren
d.rotate_right(3);
```

## BTreeMap — geordnete Map {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Begrenzter Ausschnitt über geordnete Iteration (BTreeMap.range erwartet RangeBounds<K>,
// was eingebaute Range-Typen noch nicht implementieren):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 und 2
}
```

Verwenden Sie `BTreeMap`, wenn Sie **geordnete Iteration** oder eine sortierte
Schlüssel-Traversierung (`first_key_value`, `last_key_value`, `keys`, `values`)
benötigen. `Map` (gehasht) ist bei reinen Schlüssel-Lookups schneller, behält aber
keine Reihenfolge bei.

## Kapazität und Reallokation {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // sicherstellen, dass 500 weitere passen
xs.shrink_to_fit();                   // ungenutzten Speicher freigeben
xs.shrink_to(100);                    // auf mindestens 100 schrumpfen

let cap = xs.capacity();
let n = xs.len();
```

Vorab-Allokation vermeidet Rehashing-/Wachstums-Overhead, wenn die endgültige
Größe bekannt ist.

## Hinweise zum Speicherlayout {#memory-layout-notes}

Gemäß [semantischer Ehrlichkeit](/de/docs/foundations/semantic-honesty):

- `List<T>` kann ein zusammenhängender Puffer, ein Ringpuffer oder ein Rope sein —
  gewählt durch profilgestützte Optimierung. Verlassen Sie sich nicht auf ein
  bestimmtes Layout.
- `Map<K, V>` kann eine Swiss-Table, ein B-Baum oder ein perfekter Hash sein.
- `Set<T>` ist unter der Haube `Map<T, ()>`.
- `Deque<T>` und `BinaryHeap<T>` legen ihre Implementierung schon dem Namen nach fest.

Die `with [...]`-Klausel ist **Capability**-Abschwächung — sie schränkt ein,
wofür ein Wert verwendet werden darf (`Read`, `Write`, `Network`, `FileSystem` oder eine
selbst benannte Capability), nicht wie er im Speicher liegt:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Für ein **spezifisches** Layout gibt es bei den semantischen Typen keinen Schalter.
Verwenden Sie eine [gepackte Byte-Puffer-Konstruktion](../language/types.md#byte-buffers-and-ffi)
für byteorientiertes FFI: Ein Typ wie `[Byte; 64]` allein legt das Speicherlayout eines
beliebig zurückgegebenen Werts nicht fest. `@repr(C)` fixiert die Feldreihenfolge eines
Records für FFI. Die unterstützte
[Array-zu-Liste-Rückgabekonvertierung](../language/types.md#returning-an-array-as-a-list)
alloziert Listenspeicher und kopiert Elemente; ihr Ergebnis ist kein Versprechen
zusammenhängender Rohbytes.

## Fallstricke {#pitfalls}

### `xs.remove(i)` ist O(n) {#xs-remove-i-is-o-n}

Verschiebt jedes nachfolgende Element. Für ein Entfernen in O(1), das die
Reihenfolge nicht erhält, verwenden Sie `.swap_remove(i)`.

### `map[key]` löst bei Fehlen eine Panic aus {#map-key-panics-on-missing}

Verwenden Sie in Produktionscode `.get(key)` und `match`/`?` statt `map[key]`.

### Iterator-Invalidierung {#iterator-invalidation}

Das Verändern einer `List`/`Map` invalidiert Borrows hinein:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // KOMPILIERFEHLER: &xs aktiv
```

Verschieben Sie den Borrow aus dem Gültigkeitsbereich oder strukturieren Sie um.

### Keine Sammlung zum Lesen per `clone()` duplizieren {#don-t-clone-a-collection-to-read}

```verum
// Falsch — klont das Ganze:
for x in xs.clone() { ... }

// Richtig:
for x in &xs { ... }
```

## Siehe auch {#see-also}

- **[`stdlib/collections`](/de/docs/stdlib/collections)** — normative
  API-Referenz.
- **[`stdlib/base`](/de/docs/stdlib/base)** — `Iterator`, Adapter.
- **[language/types](/de/docs/language/types)** — Sammlungstypen in
  der Typgrammatik.
- **[Comprehensions](/de/docs/language/comprehensions)** — Listen-/Map-/Set-Comprehensions.
- **[Generics](/de/docs/language/generics)** — Parametrisierung über
  Elementtypen von Sammlungen.
