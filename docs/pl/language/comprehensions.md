---
sidebar_position: 26
title: Wyrażenia komprehensyjne
description: Wyrażenia listowe, strumieniowe, map, zbiorów i generatorowe z ujednoliconą składnią klauzul.
locale: "pl"
canonicalId: "language/comprehensions"
canonicalSha256: "3c4c4a3e58656215"
slug: "/pl/docs/language/comprehensions"
---

# Wyrażenia komprehensyjne {#comprehensions}

Verum udostępnia pięć form wyrażeń komprehensyjnych (comprehensions),
z których wszystkie współdzielą tę samą gramatykę klauzul. Jedyne, co je
różni, to **kontener** — czyli to, co dane wyrażenie tworzy.

| Forma                             | Składnia                               | Typ wynikowy        |
|-----------------------------------|----------------------------------------|---------------------|
| Wyrażenie listowe                 | `[expr for p in iter …]`               | `List<T>`           |
| Wyrażenie strumieniowe            | `stream[expr for p in iter …]`         | `Stream<T>`         |
| Wyrażenie mapy                    | `{key: val for p in iter …}`           | `Map<K, V>`         |
| Wyrażenie zbioru                  | `set{expr for p in iter …}`            | `Set<T>`            |
| Wyrażenie generatorowe            | `gen{expr for p in iter …}`            | egzystencjalny `Iterator<T>` (`some I: Iterator<Item = T>`) |

Gramatyka klauzul jest wspólna:

```text
for pattern in iterable         // pobieranie elementów
let pattern [: Type] = expr     // wiązanie wartości pośredniej
if condition                    // filtrowanie
```

Po pierwszym `for` można łączyć dowolną liczbę klauzul w dowolnej kolejności.

Gorliwa lista, tablica o stałym rozmiarze, mapa lub zbiór mogą przechowywać referencje. Każda referencja zachowuje czas życia obszaru pamięci, na który wskazuje, także wtedy, gdy klauzula `let` nadaje jej nową nazwę. Funkcja może zwracać referencje do wycinka wejściowego, dopóki wywołujący utrzymuje ten wycinek przy życiu. Referencja do zmiennej lokalnej lub do wartości z pojedynczej iteracji wygasa, gdy jej właściciel opuszcza zakres.

```verum
fn borrow_rows(source: &[Int]) -> List<&Int> {
    [entry for entry in source]
}
```

## Listy — `[expr for ... ]` {#lists-expr-for}

Wyrażenie listowe ewaluuje się gorliwie. Jego domyślnym wynikiem jest `List<T>`. Gdy oczekiwanym typem jest tablica o stałym rozmiarze, pojedynczy niefiltrowany przedział półotwarty może ustalić jej dokładną długość. Na przykład `let sequence: [Int; 3] = [i for i in 1..4];` przechowuje wartości 1, 2 i 3. Przedział `0..N` również pasuje do `[T; N]`, gdy `N` jest tym samym parametrem stałym. Ograniczenie znane dopiero w czasie wykonania lub filtr nie mogą ustalić długości tablicy.

```verum
let squares: List<Int> = [x * x for x in 0..10];

let evens = [n for n in 0..20 if n % 2 == 0];

let cartesian = [(a, b)
                for a in 1..=3
                for b in 1..=3
                if a != b];
```

Kompilator unifikuje typ wyrażenia, aby określić typ elementu; w razie
niepowodzenia wnioskowania dodaj adnotację typu do wiązania docelowego.

## Strumienie — `stream[expr for ...]` {#streams-stream-expr-for}

Leniwa, oparta na pobieraniu (pull-based) składnia wyrażeń strumieniowych (akceptująca również jawne `yield`, jak w `stream[yield n for n in source]`). Wyrażenie sprawdza się typowo do `Stream<T>`.

```verum
let primes = stream[n for n in 2..100 if is_prime(n)];
```

:::caution{title="Obecne ograniczenia wyrażeń stream[...]"}
W obecnym mechanizmie sprawdzania typów wyrażenie `stream[...]` tworzy generyczny typ `Stream<T>`, który nie udostępnia jeszcze bezpośrednio kombinatorów `StreamExt` (`take`, `collect`, `next`, …) ani implementacji `Iterator`:

- Wywołanie `.collect()`, `.take()` lub `.next()` na wartości `stream[...]` jest odrzucane z błędem `error<E400>: no method named ... found for type 'Stream<Int>'`.
- Iterowanie po wartości `stream[...]` za pomocą `for` jest odrzucane z błędem `error<E405>: no implementation proves Stream<Int>: core::base::iterator::Iterator`.

Aby uzyskać działające strumienie asynchroniczne z kombinatorami (`take`, `filter`, `map`, `chunks`, `throttle`, `collect`, …), utwórz konkretny strumień za pomocą konstruktorów z `core.async.stream` (`iter`, `stream_from_fn`, `stream_unfold`, `stream_repeat`, …) oraz protokołów `Stream` / `StreamExt`.
:::

Wyrażenia strumieniowe akceptują dowolne źródło iterowalne lub `Stream<T>`, na przykład wiersze tekstu:

```verum
let text  = read_to_string(&path)?;
let errors = stream[l for l in text.lines() if l.starts_with("ERROR")];
```

Zobacz [`stdlib/async`](/pl/docs/stdlib/async), aby poznać kombinatory `Stream`
i `StreamExt` (`take`, `filter`, `map`, `chunks`, `throttle`, …).

## Mapy — `{key: val for ... }` {#maps-key-val-for}

Tworzy wartość typu `Map<K, V>`. Od literału mapy odróżnia ją słowo
kluczowe `for` występujące po wyrażeniu wartości.

```verum
let by_id = {user.id: user for user in users};

let word_lengths = {w: w.len() for w in words if !w.is_empty()};

// Zamiana kluczy i wartości:
let inverse = {v: k for (k, v) in original};
```

Najpierw ewaluowane jest wyrażenie klucza, potem wartości; zduplikowane
klucze podlegają udokumentowanemu zachowaniu mapy (zobacz [`stdlib/collections`](/pl/docs/stdlib/collections)).

## Zbiory — `set{expr for ... }` {#sets-set-expr-for}

Prefiks `set` odróżnia tę konstrukcję od bloku oraz literału mapy. Tworzy
wartość typu `Set<T>`.

```verum
// `split_once` zwraca `Maybe<(Text, Text)>` — dwie połowy po obu stronach
// separatora. Nie ma metody `Text.after_at`.
//
// Klauzulą jest `if <expression>`, `let <pattern> = <expression>` lub kolejne
// `for` (gramatyka: `comprehension_clause`). Nie istnieje `if let`: strażnik
// i wiązanie to dwie osobne klauzule w tej właśnie kolejności.
let unique_domains = set{
    pair.1
    for email in addresses
    if email.split_once(&"@") is Maybe.Some(_)
    let pair = email.split_once(&"@").unwrap()
};
```

:::caution{title="Klauzula let musi być nieodrzucalna — nie filtruje"}

Klauzula `let` w wyrażeniu komprehensyjnym wiąże wartość raz na wiersz i zawsze musi się dopasować.
Zapisanie odrzucalnego kwalifikowanego wzorca wariantowego, takiego jak
`let Maybe.Some((_, domain)) = email.split_once(&"@")`, jest odrzucane w czasie
kompilacji z błędem `error<E429>: a qualified variant pattern cannot bind in a comprehension's 'let' clause — the clause binds once per row and must always match`.

Najpierw przefiltruj klauzulą `if`, a następnie zwiąż za pomocą `let`:

```verum
fn double_if_pos(n: Int) -> Maybe<Int> {
    if n > 0 { Maybe.Some(n * 2) } else { Maybe.None }
}

fn main() {
    let nums = [-1, 2, 0, 3];

    // Najpierw `if` filtruje, potem `let` wiąże dopasowaną wartość.
    let filtered = [
        val
        for n in nums
        if double_if_pos(n) is Maybe.Some(_)
        let val = double_if_pos(n).unwrap()
    ];

    assert_eq(filtered.len(), 2);
    print(filtered.len());     // 2
}
```
:::

## Generatory — `gen{expr for ... }` {#generators-gen-expr-for}

Najbardziej leniwa z form kontenerowych — bez materializacji i bez
infrastruktury strumieni, wyłącznie protokół iteratora. Wyrażenie `gen{…}`
ewaluuje się do `Generator<T>`; funkcja może zwracać je pod tą konkretną
nazwą albo ukryć za kanoniczną składnią egzystencjalnego typu zwracanego
`some I: Iterator<Item = T>` (gramatyka akceptuje również `implement Protocol`
oraz `impl Protocol` dla statycznych typów protokołów, natomiast `some` jest
idiomatyczną formą egzystencjalną; zobacz
[Typy generyczne → Typy egzystencjalne](/pl/docs/language/generics#existential-types)).

```verum
fn window_pairs<T: Clone>(xs: &List<T>) -> some I: Iterator<Item = (T, T)> {
    gen{(xs[i].clone(), xs[i + 1].clone())
        for i in 0..xs.len() - 1}
}
```

Konsumuj generator przez protokół iteratora (lub ukryj go za
`some I: Iterator<Item = T>`):

```verum
let g = gen{ i * i for i in 0..5 };
```

:::caution{title="Obecne ograniczenie wyrażeń gen{...}"}
Chociaż `core.async.generator.Generator<T>` implementuje `Iterator`,
generyczny typ `Generator<T>` wnioskowany dla wyrażenia `gen{...}` nie
łączy jeszcze w mechanizmie sprawdzania typów dynamicznego wywoływania
metod `Iterator`: wywołanie `.collect()` lub `.next()` daje błąd
`error<E400>`, a sterowanie nim w pętli `for` daje `error<E405>`. Aby
korzystać z uruchamialnych leniwych iteratorów, użyj konstruktorów
w `core.async.generator` (`Generator.from_fn`, `generator_from_fn`,
`generator_unfold`, `generator_range`, `generator_repeat`,
`generator_successors`) albo zdefiniuj funkcję generatorową (`fn*`).
:::

Jedna uwaga dla parsera: bezpośrednio w pozycji obiektu iterowanego (`for v in gen{…}`)
nawias `{` jest odczytywany jako ciało pętli — przypisz generator najpierw do
zmiennej `let` lub ujmij go w nawiasy `(gen{…})`. Jest to ta sama zasada
ujednoznaczniania co przy literałach rekordowych w warunkach `if`.

Wyrażenie generatorowe to najprostszy sposób na zwrócenie iteratora bez
definiowania nazwanego typu iteratora. Dla iteratorów stanowych — czyli
takich z punktami `yield` — zdefiniuj zamiast tego funkcję generatorową (`fn*`).
Zobacz **[Generatory w funkcjach](/pl/docs/language/functions#generator-functions)**.

## Szczegóły klauzul {#clauses-in-detail}

### Klauzula `for` {#for-clause}

Wyrażenie listowe korzysta z tego samego iteratora i typu elementu co pętla `for`. Iteracja po zapożyczonej liście udostępnia każdy element, dzięki czemu wyrażenie może odczytywać jego pola, podczas gdy wywołujący zachowuje listę.

```verum
mount core.collections.list.List;

type Reading is { value: Int };

fn doubled(readings: &List<Reading>) -> List<Int> {
    [row.value * 2 for row in readings if row.value > 0]
}
```

Wielokrotne klauzule `for` zagnieżdżają się (skrajnie lewa jest zewnętrzna):

```verum
[(a, b)
    for a in xs
    for b in ys]       // Iloczyn kartezjański xs × ys
```

### Klauzula `let` {#let-clause}

Wiąże wartość pośrednią — pozwala uniknąć ponownego obliczania wartości w ciele
i kolejnych klauzulach:

```verum
[point
    for raw in readings
    let point: Point = parse_point(&raw)
    if point.is_finite()]
```

### Klauzula `if` {#if-clause}

Filtruje elementy. Uruchamia się, gdy wszystkie poprzedzające klauzule `for`/`let` znajdują się już w zakresie:

```verum
[(x, y)
    for x in 0..n
    for y in 0..n
    if x * x + y * y <= r * r]     // koło o promieniu r
```

## Literały strumieniowe {#stream-literals}

Poza wyrażeniami komprehensyjnymi strumienie mają składnię **literałową** dla
typowych kształtów:

```verum
let fives  = stream[5, 5, 5, ...];       // nieskończony cykl piątek
let nats   = stream[0, 1, 2, ...];       // wykryty wzorzec: 0, 1, 2, 3, ...
let counts = stream[0..];                // nieskończony rosnący zakres
let lazy_r = stream[0..100];             // leniwy zakres [0, 100)
let inc    = stream[0..=100];            // leniwy zakres [0, 100]
```

Literały strumieniowe są akceptowane przez parser (`stream_literal_expr`) i mają
obniżanie do VBC, choć samodzielne wnioskowanie typów dla literałów strumieniowych
wymaga obecnie dodatkowego kontekstu typu. Aby korzystać z uruchamialnych
strumieni, użyj konstruktorów w `core.async.stream` (`iter`, `stream_once`,
`stream_empty`, `stream_repeat`, `stream_repeat_n`, `stream_from_fn`,
`stream_unfold`, `interval`; zobacz [`stdlib/async`](/pl/docs/stdlib/async)).

## Wzorce strumieniowe {#stream-patterns}

Uzupełnieniem literałów i wyrażeń strumieniowych jest **dopasowanie wzorca**
na prefiksach strumienia:

```verum
match incoming_events {
    stream[]                     => no_events(),
    stream[ev]                   => single(ev),
    stream[a, b, ...rest]        => pair_plus(a, b, rest),
    stream[...all]               => consume_all(all),
}
```

`...rest` jest identyfikatorem przechwytującym pozostałą część strumienia (wciąż
leniwą). `stream[...all]` wiąże cały strumień bez jego konsumowania.

Wzorce strumieniowe konsumują elementy **leniwie**: `stream[a, b, ...rest]`
pobiera dokładnie dwie wartości i pozostawia `rest` gotowy do dalszej
iteracji.

## Odlukrowanie (dla dociekliwych) {#desugaring-for-the-curious}

Wyrażenie komprehensyjne jest równoważne zagnieżdżonym wywołaniom na bazowym
protokole iteratora. Na przykład:

```verum
[f(x) for x in xs if p(x)]
```

odlukrowuje się do:

```verum
xs.iter()
  .filter(|&x| p(x))
  .map(|x| f(x))
  .collect<List<_>>()
```

Kompilator emituje zagnieżdżoną postać bezpośrednio dla kontenerów innych niż
listy: `Stream`, `Map`, `Set` oraz egzystencjalnego `some I: Iterator`. Nie jest
alokowana żadna pośrednia lista `List`.

## Kiedy które wybrać {#when-to-choose-which}

| Jeśli potrzebujesz                                       | Użyj                     |
|----------------------------------------------------------|--------------------------|
| Kolekcji w pamięci od razu                               | **wyrażenia listowego**  |
| Nieskończonych lub kosztownych wejść                     | **wyrażenia strumieniowego**|
| Struktury wyszukiwania indeksowanej wyliczanymi kluczami | **wyrażenia mapy**       |
| Usuwania duplikatów                                      | **wyrażenia zbioru**     |
| Iteratora do przekazania innemu kombinatorowi            | **wyrażenia generatorowego**|

## Gramatyka {#grammar}

Z [dokumentacji gramatyki](/pl/docs/reference/grammar-ebnf):

```ebnf
comprehension_expr = '[' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , ']' ;
map_comprehension  = '{' , expression , ':' , expression
                   , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
set_comprehension  = 'set' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
generator_expr     = 'gen' , '{' , expression , 'for' , pattern , 'in' , expression
                   , { comprehension_clause } , '}' ;
stream_comprehension_expr = 'stream' , '[' , stream_body , ']' ;

comprehension_clause = 'for' , pattern , 'in' , expression
                     | 'let' , pattern , [ ':' , type_expr ] , '=' , expression
                     | 'if' , expression ;
```

## Zobacz także {#see-also}

- **[Wzorce](/pl/docs/language/patterns)** — destrukturyzacja w klauzulach `for`/`let`.
- **[Funkcje → generatory](/pl/docs/language/functions#generator-functions)** — postać `fn*`.
- **[`stdlib/async`](/pl/docs/stdlib/async)** — API typu `Stream`.
- **[`stdlib/collections`](/pl/docs/stdlib/collections)** — `List`, `Map`, `Set`.
