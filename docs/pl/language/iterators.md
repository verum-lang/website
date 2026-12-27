---
sidebar_position: 24
title: Iteratory
description: "Protokół Iterator, leniwe adaptery, terminatory oraz reguły referencji decydujące o liczbie gwiazdek potrzebnych przy parametrze domknięcia."
locale: "pl"
canonicalId: "language/iterators"
canonicalSha256: "4ec3b22fbf7a55b6"
slug: "/pl/docs/language/iterators"
---

# Iteratory {#iterators}

Iterator to dowolny typ, który odpowiada na wywołanie `next`:

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

Wszystko inne na tej stronie — adaptery, terminatory, pętle `for`, wyrażenia listowe (comprehensions) — jest zbudowane na tej jednej metodzie. Typ, który ją implementuje, otrzymuje cały ten interfejs za darmo dzięki domyślnym metodom protokołu.

## Szybki start {#quick-start}

Napędzaj stanowy iterator zwracający `Maybe` za pomocą `while let` obok
pożyczającej pętli `for` po `&List<Int>`:

```verum
type Countdown is { current: Int };

implement Countdown {
    fn next_step(&mut self) -> Maybe<Int> {
        if self.current <= 0 {
            Maybe.None
        } else {
            let v = self.current;
            self.current -= 1;
            Maybe.Some(v)
        }
    }
}

fn main() {
    let mut cd = Countdown { current: 4 };
    let mut sum = 0;
    while let Maybe.Some(v) = cd.next_step() {
        sum += v;
    }
    assert_eq(sum, 10);

    let nums = List.from([1, 2, 3, 4, 5, 6]);
    let mut doubled_evens = 0;
    for n in &nums {
        if *n % 2 == 0 {
            doubled_evens += *n * 2;
        }
    }
    assert_eq(doubled_evens, 24);
    print(f"iterators ok: sum={sum}, doubled_evens={doubled_evens}");
}
```

## Uzyskiwanie iteratora {#getting-one}

Wywołanie `iter()` na kolekcji tworzy iterator, który **pożycza** elementy:

```verum
let xs: List<Int> = [10, 15, 17];
let it = xs.iter();       // zwraca &Int — xs pozostaje nietknięte
```

Ma to większe znaczenie, niż się początkowo wydaje — jeśli domknięcie kiedykolwiek nie przejdzie sprawdzania typów, warto przeczytać sekcję o [referencjach](#references-and-how-many-stars) poniżej.

## Leniwe adaptery a metody gorliwe {#lazy-adapters-vs-eager-methods}

Verum oferuje oba podejścia, a różnica jest widoczna w typie:

```verum
let a = xs.iter().map(|x| x + 1);   // MappedIter — nic jeszcze nie zostało obliczone
let b = xs.map(|x| x + 1);          // List<Int>   — obliczone, zaalokowane
```

Wyrażenie `xs.iter().map(f)` tworzy niewielki rekord przechowujący iterator źródłowy oraz domknięcie. Żaden element nie został jeszcze przetworzony. Natomiast `xs.map(f)` przechodzi listę natychmiast i zwraca nową listę.

Po formę leniwą warto sięgnąć przy łączeniu operacji w łańcuch — scala ona cały łańcuch w pojedyncze przejście i nie dokonuje żadnych alokacji pośrednich:

```verum
let n = xs.iter()
          .map(|x| x + 1)
          .filter(|x| *x > 12)
          .count();          // jedno przejście, bez pośredniej kolekcji List
```

Po formę gorliwą warto sięgnąć wtedy, gdy potrzebny jest sam kontener i nie ma łańcucha do scalenia. Wywołanie `xs.map(f)` wyraża to wprost i pomija warstwę adaptera.

Łańcuch nie wykonuje żadnej pracy, dopóki **terminator** nie zażąda wartości. Napędzają go m.in. `count`, `sum`, `fold`, `collect`, `any` oraz `for`. Bez terminatora łańcuch jest jedynie wartością spoczywającą w zmiennej.

## Referencje i liczba gwiazdek {#references-and-how-many-stars}

Metoda `iter()` zwraca `&T`, więc dla `List<Int>` typem `Self.Item` jest `&Int`. Wynikają z tego dwie reguły, które razem wyjaśniają każdą gwiazdkę `*`, jaką przyjdzie napisać:

**Operacje arytmetyczne przenikają przez referencję.** Domknięcie przyjmujące `Self.Item` otrzymuje `&Int`, a operatory arytmetyczne odczytują wartość:

```verum
xs.iter().map(|x| x + 1)      // x ma typ &Int; x + 1 daje 11, 16, 18
xs.iter().map(|x| x * x)      // 100, 225, 289
```

**Predykaty przyjmują referencję do elementu**, o jeden poziom głębiej. Metody `filter`, `any`, `all`, `find` i `position` są zadeklarowane jako `fn(&Self.Item) -> Bool`. Przy wywołaniu bezpośrednio na `xs.iter()` typem `Self.Item` jest `&Int`, więc ich parametr ma typ `&&Int` i porównanie wymaga obu gwiazdek (natomiast po `.map(|x| x + 1)` typem `Self.Item` jest posiadany `Int`, więc `.filter(|x| *x > 12)` wymaga tylko jednej gwiazdki):

| | |
|---|---|
| `xs.iter().filter(\|n\| **n > 12)` | nie `*n`, nie `n` |
| `xs.iter().any(\|n\| **n > 16)` |  |
| `xs.iter().position(\|n\| **n == 15)` |  |

Reguła do zapamiętania: **domknięcia transformujące przyjmują element, a domknięcia predykatowe przyjmują referencję do niego.** Jeśli porównanie zgłasza błąd, należy dodać gwiazdkę; jeśli błąd nadal występuje, jesteśmy po stronie transformacji i należy jedną usunąć.

Jawne `*` jest zawsze dozwolone tam, gdzie potrzebna jest wartość, i warto je zapisać w gęstszych wyrażeniach:

```verum
xs.iter().map(|x| *x * *x)    // to samo co |x| x * x, bardziej czytelne
```

**Wypisywanie również przenika przez referencję.** Wyciągnięcie elementu w wyrażeniu `match` wiąże `&Int`, a zarówno f-string, jak i jawne `*` odczytują wartość zamiast kryjącego się pod nią adresu:

```verum
match xs.iter().next() {
    Maybe.Some(v) => print(f"{v}"),   // 10
    Maybe.None => print("empty"),
}
```

To samo dotyczy elementu będącego rekordem: zapis `p.x` na związanym `&Point` odczytuje pole bez potrzeby użycia gwiazdki.

## Adaptery {#adapters}

Każdy z nich zwraca nowy leniwy iterator. Wszystkie komponują się ze sobą nawzajem oraz z dowolnym terminatorem.

| Adapter | Zwracane elementy |
|---|---|
| `map(f)` | wynik zastosowania `f` do każdego elementu |
| `filter(p)` | elementy spełniające `p` — `p` przyjmuje `&Item` |
| `filter_map(f)` | elementy, dla których `f` zwróciło `Maybe.Some` |
| `flat_map(f)` / `flatten()` | każdy element przekształcony w iterator i spłaszczony |
| `take(n)` | pierwsze `n` elementów |
| `skip(n)` | wszystko po pierwszych `n` elementach |
| `take_while(p)` | elementy aż do pierwszego niespełnienia `p` |
| `skip_while(p)` | elementy począwszy od pierwszego niespełnienia `p` |
| `step_by(n)` | co `n`-ty element |
| `enumerate()` | pary `(index, item)` |
| `zip(other)` | pary, zatrzymując się na krótszym iteratorze |
| `chain(other)` | najpierw bieżący iterator, potem drugi |
| `rev()` | od końca do początku — wymaga `DoubleEndedIterator` |
| `peekable()` | dodaje `peek()` / `peek_mut()`, podgląd bez konsumowania |
| `inspect(f)` | niezmienione elementy, wywołując `f` na każdym z nich |
| `dedup()` | elementy ze scalonymi kolejnymi duplikatami |
| `copied()` / `cloned()` | wartości posiadane z iteratora po `&T` |

```verum
xs.iter().take_while(|x| **x < 16).count()    // 2
xs.iter().step_by(2).count()                  // 2
xs.iter().zip(ys.iter()).count()              // minimum z obu długości
xs.iter().enumerate()                         // (0, 10), (1, 15), (2, 17)
```

## Terminatory {#terminators}

Każdy z nich konsumuje iterator i zwraca wartość.

| Terminator | Zwracana wartość |
|---|---|
| `count()` | liczba elementów (`Int`) |
| `sum()` / `product()` | suma lub iloczyn (`Self.Item`, bez argumentu typowego; dostępne też `sum_by(f)` / `product_by(f)`) |
| `fold(init, f)` | lewostronne zwinięcie elementów za pomocą `f` |
| `reduce(f)` | jak `fold`, z pierwszym elementem jako wartością początkową — `Maybe<Self.Item>` |
| `collect()` | kontener implementujący `FromIterator<Self.Item>` |
| `any(p)` / `all(p)` | `Bool`, z leniwą ewaluacją (short-circuiting) |
| `find(p)` / `position(p)` | pierwsze dopasowanie / jego indeks — `Maybe` |
| `min()` / `max()` / `last()` / `nth(n)` | `Maybe` |
| `partition(p)` | dwa kontenery — elementy spełniające `p` oraz pozostałe |
| `for_each(f)` | nic; wywołuje `f` na każdym elemencie |

Metoda `collect` musi wiedzieć, co zbudować. Należy dodać adnotację typu przy wiązaniu (`let doubled: List<Int> = ...collect();`) — albo wskazać typ kontenera w miejscu wywołania w kontekście wyrażeniowym, takim jak `print(...)`:

```verum
let doubled: List<Int> = xs.iter().map(|n| n * 2).collect();
print(xs.iter().map(|n| n * 2).collect<List<Int>>());
```

Metoda `partition` podlega tej samej regule — typy jej dwóch wynikowych kontenerów wskazuje się w adnotacji wiązania:

```verum
let (evens, odds): (List<Int>, List<Int>) =
    range(0, 10).partition(|x| *x % 2 == 0);
```

## Pętle for {#for-loops}

Pętla `for` wiąże każdy element z jego zadeklarowanym typem `Item`. Dla kolekcji typ stowarzyszony `IntoIterator.IntoIter` wskazuje iterator produkujący te elementy. W kodzie generycznym wywołujący musi zapewnić spełnienie ograniczeń wybranej implementacji. Na przykład iteracja po `BTreeMapIter<K, V>` wymaga `K: Ord` i zwraca `(&K, &V)`.

Pętla po współdzielonym wycinku `&[T]` zwraca `&T` wskazujące na oryginalną pamięć. Pętla po `&mut [T]` daje dostęp do zapisu każdego miejsca przez `&mut T`. Wcześniejsze opuszczenie pętli zachowuje każdy element u jego właściciela. Jeśli samo miejsce przechowuje referencję, pętla współdzielona pożycza je jako `&&T`.

Dla listy liczb całkowitych iterator obsługuje operacje arytmetyczne na elementach.

```verum
for v in xs.iter() {
    print(v * 2);
}

for pair in xs.iter().enumerate() {
    print(pair);            // (0, 10), (1, 15), (2, 17)
}
```

## Pisanie własnego iteratora {#writing-your-own}

Wystarczy zaimplementować `next`, a reszta interfejsu wyniknie automatycznie:

```verum
type Countdown is { n: Int };

implement Iterator for Countdown {
    type Item = Int;

    fn next(&mut self) -> Maybe<Int> {
        if self.n == 0 { return Maybe.None; }
        self.n = self.n - 1;
        Maybe.Some(self.n)
    }
}
```

Typ, który można przeglądać również od końca, implementuje `DoubleEndedIterator`, który rozszerza `Iterator` (`extends Iterator`) i dodaje `next_back`. Tego właśnie wymaga `rev()`.

## Bieżące ograniczenie {#current-limitation}

Wywołanie `rev()` **po** adapterze nie przenosi obecnie transformacji tego adaptera:

```verum
let dropped: List<Int> = xs.iter().map(|x| x + 1).rev().collect();  // [17, 15, 10] — transformacja map zostaje utracona
```

Wywołanie `rev()` na iteratorze bez adaptera (lub zastosowane **przed** `map`) działa zgodnie z oczekiwaniami:

```verum
let reversed: List<Int> = xs.iter().rev().collect();                // [17, 15, 10]
let mapped: List<Int> = xs.iter().rev().map(|x| x + 1).collect();   // [18, 16, 11]
```

Ten sam schemat dotyczy każdego napisanego przez użytkownika typu `DoubleEndedIterator`, którego metoda `next_back` wywołuje kolejną metodę łańcuchowo na wyniku `next_back()` wewnętrznego iteratora. Niezawodnym obejściem jest związanie wyniku pośredniego ze zmienną lokalną opatrzoną adnotacją typu:

```verum
fn next_back(&mut self) -> Maybe<B> {
    let m: Maybe<A> = self.iter.next_back();
    m.map(self.f)
}
```

## Zobacz też {#see-also}

- **[Wyrażenia komprehensyjne](/pl/docs/language/comprehensions)** — `[expr for x in xs if cond]`, `map{...}`, `set{...}` oraz `gen{...}`.
- **[Funkcje generatorowe](/pl/docs/language/functions#generator-functions)** — `fn*` oraz `async fn*` z `yield`.
- **[`core.collections`](/pl/docs/stdlib/collections)** — `List`, `Deque`, `Map`, `Set` oraz metody iteratorów na kolekcjach.
