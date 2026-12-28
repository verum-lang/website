---
title: "Kolekcje"
description: "List, Map, Set, Deque, BinaryHeap, BTreeMap — idiomy i receptury dla każdej operacji."
locale: "pl"
canonicalId: "cookbook/collections"
canonicalSha256: "c037fb2ff29cf7eb"
slug: "/pl/docs/cookbook/collections"
---

# Kolekcje {#collections}

Standardowe kolekcje w Verum — `List`, `Map`, `Set`, `Deque`, `BinaryHeap`, `BTreeMap`, `BTreeSet` — dzielą spójny schemat nazewnictwa oparty na uczciwości semantycznej. Kolekcje implementują `IntoIterator`, `Clone`, `Debug`, `Eq` oraz `Default`, a także udostępniają iteratory `.iter()` / `.iter_mut()`.

Normatywną powierzchnię API każdego typu opisuje [`stdlib/collections`](/pl/docs/stdlib/collections).

## Konstruowanie {#constructing}

```verum
// Pusta
let xs: List<Int> = List.new();
let xs: List<Int> = [];

// Literał i jawny konstruktor
let xs = [1, 2, 3, 4, 5];                    // literał listy
let ys = [0; 10];                             // 10 kopii wartości 0
let zs = List.from([1, 2, 3]);               // jawny konstruktor z tablicy

// Z iteratora
let fibs: List<Int> = (0..10).map(|n| fib(n)).collect();

// Konstruktor z pojemnością
let big: List<Int> = List.with_capacity(1024);

// Z zakresu
let r: List<Int> = (0..100).collect();
```

Podobnie dla `Map`, `Set` itd.:

```verum
let m = Map.new();
let m = Map.from([("a", 1), ("b", 2)]);
let m = Map.from([("a", 1), ("b", 2), ("c", 3)]);

let s = Set.new();
let s = Set.from([1, 2, 3]);

let d = Deque.new();
let d = Deque.from_list(&list);
```

## Dostęp {#access}

Poniższe formy wywołań są fragmentami dokumentacji API, a nie samodzielnymi programami.

```verum
xs[0]                                // panikuje poza zakresem
xs.get(i)                            // -> Maybe<T>
xs.get_mut(i)                        // -> Maybe<&mut T>
xs.first() / xs.last()               // -> Maybe<T>

map[key]                             // panikuje przy braku klucza
map.get(key)                         // -> Maybe<V>
map.get_mut(&key)                    // -> Maybe<&mut V>
map.contains_key(key) -> Bool

set.contains(value) -> Bool
```

Preferuj `.get` zamiast `[]`, gdy indeks lub klucz może być nieobecny — `.get` zwraca `Maybe` i czysto przerywa działanie z operatorem `?`.

### Wartości mapy i dostęp mutowalny {#map-values-and-mutable-access}

`get` przyjmuje klucz przez wartość. Jego wynik `Maybe<V>` nie jest pożyczką pamięci mapy, chociaż referencje wewnątrz `V` nadal mogą aliasować inne obiekty. `get_mut` przyjmuje pożyczony klucz i zwraca mutowalną referencję do istniejącego gniazda wartości. Utrzymuj tę pożyczkę w ramach czasu życia mapy i zakończ ją przed wstawieniami, usunięciami, czyszczeniem, zmianami pojemności albo inną przebudową tablicy. Składnia pożyczek nie gwarantuje wykrycia każdej unieważnionej referencji.

Pełny przykład poniżej zestawia wartość skalarną zwracaną przez `get` z zapisem przez `get_mut`. Działa pod interpreterem; natywne AOT oraz inne operacje na `Map` mają osobne [limity wsparcia](/pl/docs/stdlib/collections#map-support).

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

## Mutacja {#mutation}

```verum
xs.push(value)
xs.pop() -> Maybe<T>
xs.insert(index, value)
xs.remove(index) -> T
xs.swap_remove(index) -> T          // O(1); zmienia kolejność

map.insert(key, value) -> Maybe<V>  // zwraca starą wartość
map.remove(key) -> Maybe<V>

set.insert(value) -> Bool           // true jeśli nowo wstawiony
set.remove(value) -> Bool           // true jeśli był obecny
```

## API wpisu (`entry`) {#the-entry-api}

**API wpisu** to postać, którą biblioteka standardowa deklaruje dla operacji „wstaw lub zaktualizuj”:

```verum
let mut counts: Map<Text, Int> = Map.new();
for word in words.iter() {
    *counts.entry(word.clone()).or_insert(0) += 1;
}
```

Jedno wyszukiwanie zamiast tańca `.contains_key + .get + .insert`.

:::warning

**Znane ograniczenie:** API wpisu w interpreterze jest niekompletne. Może zawodzić zarówno na zapełnionych mapach, jak i na pustych. Interpreter utrzymuje osobną reprezentację wpisów `Map`, której metody źródłowe takie jak `entry`, `get_key_value` i `remove_entry` nie potrafią niezawodnie odczytać. Zamieszczone tu fragmenty z `entry` opisują zadeklarowane API; nie są wspieranymi recepturami. Bieżącą granicę backendu opisano w [Wsparcie dla Map](/pl/docs/stdlib/collections#map-support).

Podstawowe operacje wyszukiwania i aktualizacji są obsługiwane przez ścieżkę wykonawczą interpretera; pomyślne wyszukiwanie nie dowodzi poprawności API wpisu.

Użyj jawnego wyszukiwania, po którym następuje wstawienie:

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

Kosztuje to drugie wyszukiwanie i pozwala uniknąć niekompletnego API wpisu.

:::

```verum
// Or-insert, or-insert-with, or-default:
map.entry(key).or_insert(default_value);
map.entry(key).or_insert_with(|| compute_default());
map.entry(key).or_default();             // T: Default

// And-modify:
map.entry(key).and_modify(|v| *v += 1).or_insert(1);

// Dopasowanie wzorca na wpisie:
match map.entry(key) {
    MapEntry.Occupied(mut entry) => {
        *entry.get_mut() = new_value;
    }
    MapEntry.Vacant(entry) => {
        entry.insert(default);
    }
}
```

## Iteracja {#iteration}

Każda kolekcja obsługuje iterację:

```verum
for x in &xs { ... }                  // iter()  - &T
for x in &mut xs { ... }              // iter_mut() - &mut T
for x in xs { ... }                   // into_iter() - posiadane T (konsumuje xs)

for (k, v) in map.iter() { ... }       // (&K, &V)
for (k, v) in map.iter_mut() { ... }   // (&K, &mut V)
for (k, v) in map { ... }             // posiadane (K, V) (konsumuje map)
```

Dla `Map` metody `iter_mut` i `values_mut` zwracają pożyczone wartości, podczas gdy `drain` usuwa wpisy i zwraca posiadane pary `(K, V)`. Zakończ iteratory oraz otwarte pożyczki przed zmianą struktury tablicy. Limity iteratorów opisuje [Wsparcie dla Map](/pl/docs/stdlib/collections#map-support).

### Stos kombinatorów {#combinator-stack}

```verum
let primes: List<Int> = (2..1000)
    .filter(|n| is_prime(*n))
    .take(100)
    .collect();

// Grupowanie jest metodą na `List`, a nie adapterem iteratora: nie istnieje
// `into_group_map`. `group_by` zwraca bezpośrednio `Map<K, List<T>>`,
// więc zliczenie to `len()` na każdej grupie.
let groups: Map<Int, List<Text>> = words.group_by(|w| w.len());
let by_len: Map<Int, Int> = groups
    .into_iter()
    .map(|(k, vs)| (k, vs.len()))
    .collect();
```

## Zliczanie {#counting}

```verum
let counts: Map<Text, Int> = words
    .iter()
    .fold(Map.new(), |mut acc, w| {
        *acc.entry(w.clone()).or_insert(0) += 1;
        acc
    });
```

Ten kod używa API wpisu, więc ma to samo ograniczenie interpretera co [API wpisu (`entry`)](#the-entry-api) powyżej; zamiast tego użyj `get_or` + `insert` wewnątrz `fold`.

Albo za pomocą wyrażenia komprehensyjnego:

```verum
let counts = {w: words.iter().filter(|x| *x == w).count()
              for w in set{x for x in &words}};
```

(Zobacz [language/comprehensions](/pl/docs/language/comprehensions).)

## Grupowanie {#grouping}

```verum
// `List.group_by(&self, key_fn)` — na samej liście, i od razu
// zwraca mapę. `into_group_map_by` nie istnieje.
let grouped: Map<Category, List<Item>> =
    items.group_by(|item| item.category.clone());
```

`core.collections` udostępnia oprócz tej metody dwie wolne funkcje `group_by`, które różnią się tym, co zwracają: funkcja w `map.vr` przyjmuje iterator i zwraca `Map<K, List<T>>`, natomiast funkcja w `list.vr` przyjmuje `&List` i zwraca `List<(K, List<T>)>` — listę asocjacyjną, a nie mapę. Wybierz według potrzebnego typu zwracanego.

Albo ręcznie:

```verum
let mut groups: Map<Category, List<Item>> = Map.new();
for item in &items {
    groups.entry(item.category.clone())
          .or_insert_with(List.new)
          .push(item.clone());
}
```

To samo ograniczenie co w [API wpisu (`entry`)](#the-entry-api). Odczytaj grupę przez `get_or`, wywołaj `push`, a następnie wstaw ją z powrotem przez `insert`.

## Sortowanie {#sorting}

```verum
// List<T: Ord>
xs.sort();                            // stabilne, w miejscu
xs.sort_unstable();                   // szybsze, niestabilne
xs.sort_by(|a, b| a.cmp(b));          // własny komparator
xs.sort_by_key(|x| key(x));           // T → K

// Utwórz nową posortowaną listę:
let ys = xs.sorted();                 // klonowanie + sortowanie

// BTreeMap/BTreeSet są już uporządkowane — iterują w kolejności kluczy.
for (k, v) in &btree_map { ... }
```

### Top-K {#top-k}

Dla K największych elementów `BinaryHeap` ma złożoność O(n log k), a nie O(n log n):

```verum
// `BinaryHeap` dostarcza już `top_k` i `bottom_k`; taki mają kształt,
// pozostawiony tutaj, bo jego zapis pokazuje opakowanie `Reverse`.
// W prawdziwym kodzie sięgnij po `heap.top_k(k)`.
fn top_k<T: Ord + Clone>(items: &List<T>, k: Int) -> List<T> {
    let mut heap: BinaryHeap<Reverse<T>> = BinaryHeap.with_capacity(k);
    for item in items.iter() {
        heap.push(Reverse.new(item.clone()));
        if heap.len() > k { heap.pop(); }
    }
    heap.into_sorted_list().into_iter().map(|r| r.into_inner()).collect()
}
```

`Reverse<T>` zamienia kopiec typu max w kopiec typu min. `BinaryHeap` (domyślnie max) + `Reverse` to idiomatyczny wzorzec top-K.

## Usuwanie duplikatów {#deduplication}

```verum
// Zachowuje kolejność pierwszego wystąpienia:
let mut seen: Set<Int> = Set.new();
let mut deduped: List<Int> = List.new();
for x in &xs {
    if seen.insert(*x) {
        deduped.push(*x);
    }
}

// Nieuporządkowane unikalne elementy (haszowany Set nie zachowuje kolejności):
let unique: Set<Int> = xs.iter().cloned().collect();

// Kolejność posortowana:
xs.sort();
xs.dedup();                           // usuwa sąsiadujące duplikaty

// Według klucza:
xs.dedup_by_key(|x| x.id);
```

## Przesuwne okna i fragmenty {#sliding-windows-and-chunks}

Na `List<T>` metody `windows` i `chunks` zwracają gorliwie `List<List<T>>` (wymagając `T: Clone`). Na wycinkach (`&[T]`) zwracają leniwe iteratory `Windows<T>` oraz `Chunks<T>` dające `&[T]`:

```verum
let sums: List<Int> = xs.windows(3)   // List<List<Int>>
    .iter()
    .map(|w| w.iter().fold(0, |acc, x| acc + *x))
    .collect();

for chunk in xs.chunks(5).iter() {    // List<List<T>>
    process(chunk);
}
```

## Operacje na zbiorach {#set-operations}

```verum
let a: Set<Int> = Set.from([1, 2, 3]);
let b: Set<Int> = Set.from([2, 3, 4]);

// Wszystkie cztery zwracają `Set<T>` od razu — budowane gorliwie, nie jako leniwy widok.
// Nie ma tu iteratora, na którym trzeba wywoływać `.cloned().collect()`.
let union:        Set<Int> = a.union(&b);
let intersection: Set<Int> = a.intersection(&b);
let difference:   Set<Int> = a.difference(&b);
let symmetric:    Set<Int> = a.symmetric_difference(&b);

let is_subset   = a.is_subset(&b);
let is_superset = a.is_superset(&b);
let is_disjoint = a.is_disjoint(&b);
```

## Deque — przód i tył {#deque-front-and-back}

```verum
let mut d: Deque<Int> = Deque.new();
d.push_back(1);
d.push_back(2);
d.push_front(0);                      // [0, 1, 2]
d.pop_front();                        // Maybe.Some(0)
d.pop_back();                         // Maybe.Some(2)
d.rotate_left(3);                     // rotacja
d.rotate_right(3);
```

## BTreeMap — mapa uporządkowana {#btreemap-ordered-map}

```verum
let mut m: BTreeMap<Int, Text> = BTreeMap.new();
m.insert(3, "three");
m.insert(1, "one");
m.insert(2, "two");

for (k, v) in m.iter() { ... }        // 1 → one, 2 → two, 3 → three

// Ograniczony wycinek poprzez uporządkowaną iterację (BTreeMap.range oczekuje
// RangeBounds<K>, czego wbudowane typy Range jeszcze nie implementują):
for (k, v) in m.iter() {
    if *k >= 1 && *k < 3 { ... }      // 1 i 2
}
```

Używaj `BTreeMap`, gdy potrzebujesz **uporządkowanej iteracji** albo
przechodzenia po posortowanych kluczach (`first_key_value`, `last_key_value`,
`keys`, `values`). `Map` (haszowana) jest szybsza przy zwykłym wyszukiwaniu po
kluczu, ale nie utrzymuje porządku.

## Pojemność i realokacja {#capacity-and-reallocation}

```verum
let mut xs: List<Int> = List.with_capacity(1000);
xs.reserve(500);                      // zapewnij miejsce na jeszcze 500
xs.shrink_to_fit();                   // zmniejsz nieużywaną przestrzeń
xs.shrink_to(100);                    // zmniejsz co najmniej do 100

let cap = xs.capacity();
let n = xs.len();
```

Wstępna alokacja pozwala uniknąć narzutu ponownego haszowania i powiększania, gdy znasz docelowy rozmiar.

## Uwagi o układzie w pamięci {#memory-layout-notes}

Zgodnie z zasadą [uczciwości semantycznej](/pl/docs/foundations/semantic-honesty):

- `List<T>` może być ciągłym buforem, buforem kołowym albo strukturą rope — dobieranymi przez optymalizację sterowaną profilem. Nie polegaj na konkretnym układzie.
- `Map<K, V>` może być tablicą Swiss-table, B-drzewem albo haszowaniem doskonałym.
- `Set<T>` pod spodem to `Map<T, ()>`.
- `Deque<T>` i `BinaryHeap<T>` deklarują swoją implementację samą nazwą.

Klauzula `with [...]` to **tłumienie uprawnień** — zawęża to, do czego wartość może zostać użyta (`Read`, `Write`, `Network`, `FileSystem` albo uprawnienie nazwane przez Ciebie), a nie sposób jej ułożenia w pamięci:

```verum
type ReadOnlyLog is List<Text> with [Read];
```

Dla **konkretnego** układu pamięci na typach semantycznych nie ma żadnego pokrętła. Do FFI zorientowanego na bajty użyj [konstrukcji spakowanego bufora bajtów](../language/types.md#byte-buffers-and-ffi): sam typ taki jak `[Byte; 64]` nie ustala układu pamięci dowolnej zwracanej wartości. `@repr(C)` przypina kolejność pól rekordu na potrzeby FFI. Wspierana [konwersja powrotna tablicy na listę](../language/types.md#returning-an-array-as-a-list) alokuje pamięć listy i kopiuje elementy; jej wynik nie gwarantuje ciągłego obszaru surowych bajtów.

## Pułapki {#pitfalls}

### `xs.remove(i)` ma złożoność O(n) {#xs-remove-i-is-o-n}

Przesuwa każdy kolejny element. Do usuwania w czasie O(1), które nie zachowuje kolejności, użyj `.swap_remove(i)`.

### `map[key]` panikuje przy braku klucza {#map-key-panics-on-missing}

W kodzie produkcyjnym zamiast `map[key]` używaj `.get(key)` oraz `match`/`?`.

### Unieważnienie iteratora {#iterator-invalidation}

Mutowanie `List`/`Map` unieważnia pożyczki do jej wnętrza:

```verum
let first = &xs[0];                   // &T
xs.push(value);                       // BŁĄD KOMPILACJI: aktywne &xs
```

Wyprowadź pożyczkę poza zakres albo przebuduj kod.

### Nie wywołuj `clone()` na kolekcji tylko do odczytu {#don-t-clone-a-collection-to-read}

```verum
// Źle — klonuje całą kolekcję:
for x in xs.clone() { ... }

// Dobrze:
for x in &xs { ... }
```

## Zobacz też {#see-also}

- **[`stdlib/collections`](/pl/docs/stdlib/collections)** — normatywna dokumentacja API.
- **[`stdlib/base`](/pl/docs/stdlib/base)** — `Iterator`, adaptery.
- **[language/types](/pl/docs/language/types)** — typy kolekcji w gramatyce typów.
- **[Komprehensje](/pl/docs/language/comprehensions)** — wyrażenia komprehensyjne dla list/map/zbiorów.
- **[Generyki](/pl/docs/language/generics)** — parametryzowanie po typach elementów kolekcji.
