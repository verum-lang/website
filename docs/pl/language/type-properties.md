---
sidebar_position: 30
title: Własności typów
description: "Metadane typów w czasie kompilacji poprzez T.size, T.alignment, T.name i pokrewne własności."
locale: "pl"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/pl/docs/language/type-properties"
---

# Własności typów {#type-properties}

Verum traktuje typy jako wartości pierwszej kategorii w czasie kompilacji. Dowolne wyrażenie typowe udostępnia zestaw **własności** — stałych opisujących jego kształt, tożsamość i zakresy — dostępnych za pomocą zwykłej notacji kropkowej:

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

Bez nawiasów. Bez funkcji wewnętrznych. Własności to wartości przypisane do samego typu; kompilator wyznacza je na podstawie deklaracji i jej argumentów typu. Interpretowane wywołania generyczne zachowują te argumenty jako świadków (witnesses).

Układ pamięci i tożsamość wykorzystują te własności bezpośrednio; w bibliotece standardowej nie ma równoległych funkcji `size_of<T>()`, `align_of<T>()`, `stride_of<T>()`, `bits_of<T>()`, `type_id<T>()` ani `type_name<T>()`. Nazwy te nie są niejawnymi funkcjami wbudowanymi kompilatora. Projekt może zadeklarować własne funkcje o tych nazwach; obowiązują zwykłe reguły sprawdzania sygnatury i argumentów. Formy `@size_of(T)` oraz `@align_of(T)` są odrzucane: użyj `T.size` i `T.alignment` lub `T.stride` przy rozmieszczaniu elementów w tablicy.

## Pełny zestaw własności {#the-full-property-set}

Z gramatyki:

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| Własność     | Typ      | Znaczenie                                                        |
|--------------|----------|------------------------------------------------------------------|
| `T.size`     | `Int`    | Rozmiar wartości typu `T` w bajtach.                             |
| `T.alignment`| `Int`    | Wymagane wyrównanie w bajtach.                                   |
| `T.stride`   | `Int`    | Rozmiar zaokrąglony w górę do wyrównania — krok w tablicy.       |
| `T.min`      | `T`      | Najmniejsza skończona wartość numerycznego typu skalarnego.      |
| `T.max`      | `T`      | Największa skończona wartość numerycznego typu skalarnego.       |
| `T.bits`     | `Int`    | Szerokość przechowywania typu numerycznego, `Bool` lub `Char`.   |
| `T.name`     | `Text`   | Kanoniczna nazwa typu jako napis w czasie kompilacji.            |
| `T.id`       | `UInt64` | Sprawdzona tożsamość pełnego typu w ramach jednego skonsolidowanego programu. |

Kompilator rozwiązuje własności na podstawie metadanych deklaracji. Zapytania generyczne zachowują swoich świadków typów do czasu specjalizacji lub wykonania interpretowanego. Brakujące metadane powodują błąd; własność nie stanowi obietnicy, że dowolna refleksja może wykonać się w kontekście wyrażenia stałego.

## Działają na każdym wyrażeniu typowym {#works-on-any-type-expression}

Dostępne własności zależą od rozwiązanego typu. Własności układu pamięci działają zarówno dla typów zdefiniowanych przez użytkownika, jak i dla typów prymitywnych.

```verum
// Typy prymitywne
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4 (skalarna wartość Unicode)

// Typy zdefiniowane przez użytkownika
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// Tablice i wycinki
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// Referencje — stałe czasu kompilacji dla każdego poziomu
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (Poziom 1: surowy wskaźnik)
&unsafe Int.size               // 8   (Poziom 2: surowy wskaźnik)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// Typy generyczne w funkcji polimorficznej
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

Zwykły typ sumaryczny rezerwuje osiem bajtów na znacznik wariantu oraz licznik pól. Każde pole największego wariantu dodaje jedno ośmiobajtowe gniazdo wartości. Typ sumaryczny złożony wyłącznie z wariantów jednostkowych ma rozmiar osiem. Typ sumaryczny, którego największy wariant zawiera trzy pola, ma rozmiar i krok 32 oraz wyrównanie 8. Ładunki generyczne zajmują te same gniazda. Własności te nie obejmują nagłówka alokacji.

Typ sumaryczny z jawnym wyróżnikiem bez znaku może korzystać z tego układu, jeśli każdy wariant przenosi dane. Kompilator sprawdza, czy każdy znacznik mieści się w określonej szerokości bitowej. Na przykład `@repr(UInt8)` dopuszcza wartości porządkowe od 0 do 255. Ładunek nadal zaczyna się w kolejnym ośmiobajtowym gnieździe. Wariant dwupolowy nadal wymaga więc 24 bajtów.

Zapytanie o układ pamięci obsługuje pojedynczą dyrektywę `@repr(UInt8)`, `@repr(UInt16)` lub `@repr(UInt32)` na takim typie sumarycznym. Przy wariancie jednostkowym, dodatkowej dyrektywie układu albo nieobsługiwanej reprezentacji sama jawna szerokość znacznika nie wystarcza do wyznaczenia rozmiaru i wyrównania.

Wewnątrz `describe<T>` każda monomorfizacja podstawia konkretny typ `T` — powstaje osobna wersja dla każdego `T` przekazanego przez wywołującego, a w każdej z nich `T.size` jest zwijane do swojej stałej.

## Własności numeryczne {#numeric-properties}

`T.min` i `T.max` zwracają najmniejszą i największą skończoną wartość zarejestrowanego całkowitoliczbowego lub zmiennoprzecinkowego typu skalarnego. Rozwiązana deklaracja dostarcza reprezentację, szerokość oraz informację o znaku. Przezroczyste aliasy zachowują te granice, włącznie ze wszystkimi 128 bitami typów `Int128` i `UInt128`.

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

Tutaj `probe` zwraca `2^128 - 1`. Typ nazwany podobnie do typu numerycznego nie uzyskuje przez to jego reprezentacji. Sama implementacja protokołu `Numeric` również nie dostarcza granic skalarnych: rekordy, `Bool` i `Char` nie mogą używać `min` ani `max`. Nieobsługiwane konkretne zapytanie kończy się błędem kompilacji.

Dla typów zmiennoprzecinkowych `min` oznacza najbardziej ujemną wartość skończoną, a `max` największą dodatnią wartość skończoną. Żadna z własności nie zwraca nieskończoności; `min` nie oznacza najmniejszej wartości dodatniej.

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

Zwraca to skończone dolne ograniczenie typu `Float32`, w przybliżeniu `-3.4028235e38`. Odpowiadające granice `Float64` to w przybliżeniu `-1.7976931348623157e308` oraz `1.7976931348623157e308`.

Zapytanie generyczne pozostaje odroczone do momentu, aż specjalizacja lub wykonanie interpretowane dostarczy pełnego świadka typu:

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

Wyspecjalizowane `probe` zwraca `-2^127`. Wywołanie interpretowane kończy się błędem, jeśli brakuje jego świadka lub rozwiązuje się on do typu bez granic skalarnych.

`T.bits` opisuje szerokość przechowywania i jest również dostępne dla `Bool` oraz `Char`; dostępność ta nie nadaje żadnemu z tych typów ekstremów numerycznych.

## Nazwy i identyfikatory {#names-and-identifiers}

`T.name` jest tekstem diagnostycznym wywiedzionym z rozwiązanej deklaracji. Typy nominalne zawierają swój moduł; aliasy używają nazwy docelowej, a argumenty generyczne pozostają widoczne. Nazwa diagnostyczna nie upoważnia do rzutowania ani nie ustanawia tożsamości.

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` identyfikuje pełny rozwiązany typ **w ramach jednego skonsolidowanego programu**. Na wartości rekordu `entry.id` odczytuje zadeklarowane pole wraz z jego własnym typem. Wyszukiwanie pola przez właściciela dokonującego dereferencji podlega tej samej regule. Aliasy normalizują się do swoich typów docelowych. Odrębne deklaracje nominalne, argumenty generyczne, długości tablic oraz mutowalność lub poziomy bezpieczeństwa referencji pozostają rozróżnialne. Nazwy wyświetlane nie ustanawiają tożsamości. Typ jednostkowy może być użyty jako argument generyczny w zapytaniu o tożsamość. Zapytania o tożsamość wymagają deklaracji ze skonsolidowanego programu; samodzielny ewaluator meta nie potrafi zmaterializować tożsamości na podstawie samego zapisu źródłowego.

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

Każdy zwarty identyfikator jest sprawdzany względem swojego pełnego klucza kanonicznego. Kolizja kończy się błędem zamiast zrównania dwóch typów. Nierozwiązani świadkowie, brakujące deklaracje, cykliczne aliasy i nadmierne zagnieżdżenie również kończą się błędem. Typy wywoływalne, których metadane pomijają pełny kontrakt obliczeniowy, nie mogą być identyfikowane.

Używaj identyfikatorów do porównywania rozwiązanych typów wewnątrz programu. Nie są one stabilne pomiędzy kompilacjami, osobno skonsolidowanymi programami ani wersjami kompilatora; nie przechowuj ich jako identyfikatorów schematów baz danych ani znaczników protokołów sieciowych. Sama równość dwóch liczb nie upoważnia do rzutowania ani nie zastępuje sprawdzonego świadka typu.

## Referencje, wycinki i krotki {#references-slices-and-tuples}

Typy referencyjne mają ściśle określone rozmiary dla każdego poziomu:

| Forma referencji        | Rozmiar  | Uwagi                                            |
|-------------------------|----------|--------------------------------------------------|
| `&T` (Poziom 0, o znanym rozmiarze) | 16 bajtów | ThinRef — ptr + generation + capabilities      |
| `&T` (Poziom 0, o nieznanym rozmiarze) | 32 bajty | FatRef — ThinRef + metadata + offset + reserved |
| `&checked T` (Poziom 1) | 8 bajtów | czysty wskaźnik                                  |
| `&unsafe T` (Poziom 2)  | 8 bajtów | czysty wskaźnik                                  |

Wycinek `&[T]` zawsze przyjmuje formę FatRef (32 bajty).

Krotki mają układ pamięci taki jak anonimowe rekordy:

```verum
(Int, Bool).size               // 16 — 8 dla Int + 1 dla Bool + 7 dopełnienia
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## Zastosowanie w uściśleniach i typach {#use-in-refinements-and-types}

Własności typów uczestniczą w predykatach uściślających oraz granicach tablic:

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

Ponieważ własności są stałe, solver SMT traktuje je podczas weryfikacji jako konkretne literały liczbowe.

## Przykłady {#examples}

### Dobór rozmiaru areny {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### Debugowanie refleksyjne {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### Asercja w czasie kompilacji {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## Zobacz też {#see-also}

- **[Typy](/pl/docs/language/types)** — gramatyka typów.
- **[Typy uściślające](/pl/docs/language/refinement-types)** — użycie `T.size` w predykatach.
- **[`stdlib/mem`](/pl/docs/stdlib/mem)** — operacje na pamięci.
- **[Metaprogramowanie](/pl/docs/language/meta/overview)** — programowanie w czasie kompilacji.
