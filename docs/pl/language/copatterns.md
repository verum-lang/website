---
sidebar_position: 29
title: Kowzorce i koindukcja
description: "Nieskończone struktury danych poprzez obserwacje — `cofix`, ciała kowzorcowe i produktywność."
locale: "pl"
canonicalId: "language/copatterns"
canonicalSha256: "d0a0de884fc0b22e"
slug: "/pl/docs/language/copatterns"
---

# Kowzorce i koindukcja {#copatterns-coinduction}

Większość danych w języku Verum ma charakter **indukcyjny**: są budowane za pomocą
konstruktorów, a konsumowane przez dopasowanie wzorca. Listy to `Nil | Cons(head, tail)`;
buduje się je od dołu do góry, a destrukturyzuje od góry do dołu.

Dane koindukcyjne są ich przeciwieństwem: **budowane przez obserwacje, konsumowane
krok po kroku, potencjalnie nieskończone**. `Stream<Int>` nie jest skończoną listą
liczb całkowitych — jest obietnicą udzielenia odpowiedzi dla każdej liczby
naturalnej *n* na pytanie: „jaki jest n-ty element?”.

Składnią języka Verum służącą do tego celu jest modyfikator funkcji `cofix` wraz z
**ciałem kowzorcowym (copattern body)**.

## Podstawowa postać {#the-basic-shape}

Dla kontrastu definicja indukcyjna:

```verum
type List<T> is Nil | Cons(head: T, tail: Heap<List<T>>);

fn range(lo: Int, hi: Int) -> List<Int> {
    if lo >= hi { List.Nil }
    else        { List.Cons(lo, Heap.new(range(lo + 1, hi))) }
}
```

Definicja koindukcyjna — `Stream<T>` zdefiniowany przez obserwacje `.head` oraz
`.tail`:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

cofix fn nats_from(n: Int) -> Stream<Int> {
    .head => n,
    .tail => nats_from(n + 1),
}
```

Każde ramię odpowiada na jedną obserwację. Cała wartość jest *funkcją
obserwacji*: zapytaj o `.head`, otrzymasz `n`; zapytaj o `.tail`, otrzymasz kontynuację.

Powstały strumień jest leniwy — żadna praca nie jest wykonywana, dopóki nie zadziała
obserwacja. `nats_from(0).tail().tail().head()` ewaluuje się do `2` bez
konstruowania nieskończonej listy.

## Gramatyka {#grammar}

```ebnf
fn_keyword      = 'fn' , [ '*' ] ;
function_modifiers = [ 'pure' ] , [ meta_modifier ] , [ 'async' ]
                   , [ 'cofix' ] , [ 'unsafe' ] | epsilon ;

coinductive_def = ( 'coinductive' | 'codata' ) ,
                  ( '{' , protocol_items , '}' | '{' , field_list , '}' ) ;

copattern_body  = '{' , copattern_arm , { ',' , copattern_arm } , [ ',' ] , '}' ;
copattern_arm   = '.' , identifier , '=>' , expression ;
```

Tego rodzaju ciało jest dopuszczalne *wyłącznie* w funkcjach oznaczonych jako `cofix`.
Każde ramię paruje **obserwację** — `.name` odnoszące się do metody protokołu — z
wyrażeniem zwracanym po wywołaniu tej obserwacji.

## Produktywność {#productivity}

Aby `cofix fn` było poprawnie zdefiniowane, każda obserwacja musi **czynić
postęp** — musi wytworzyć *coś* przed wywołaniem rekurencyjnym. Kontrola
produktywności ma charakter strukturalny:

```verum
cofix fn ones() -> Stream<Int> {
    .head => 1,                 // postęp: dostarcza 1
    .tail => ones(),            // wywołanie ogonowe samego siebie, ale .head zostało obsłużone
}
```

Definicja, która wykonuje rekurencję w `.head` bez chroniącego konstruktora,
z założenia jest odrzucana:

```verum
cofix fn bad() -> Stream<Int> {
    .head => bad().head(),       // brak postępu
    .tail => bad(),
}
```

Jest to dualność względem sprawdzania terminacji indukcji: indukcja wymaga,
aby wejście malało; koindukcja wymaga, aby wyjście rosło.

:::warning{title="Ograniczenie wnioskowania typów dla kowzorców"}
Parser akceptuje funkcje `cofix` z ciałami kowzorcowymi, a kompilator
podpina strukturalne sprawdzanie produktywności (`check_cofix_productivity`), lecz
wnioskowanie typów dla wyrażeń `copattern body` jest niekompletne i zgłasza
`Type inference for expression kind 'copattern body' requires additional context`
zarówno dla definicji produktywnych, jak i nieproduktywnych, zanim uruchomi się
sprawdzanie produktywności.
:::

## Protokoły i typy koindukcyjne {#coinductive-protocols}

Protokół, na który odpowiada funkcja `cofix`, może być zadeklarowany jako
zwykły protokół:

```verum
type Stream<T> is protocol {
    fn head(&self) -> T;
    fn tail(&self) -> Stream<T>;
};

type Conway is protocol {
    fn value(&self) -> Int;
    fn left(&self)  -> Conway;
    fn right(&self) -> Conway;
};
```

Gramatyka udostępnia również dedykowane definicje typów `coinductive` oraz
`codata` (`coinductive_def`) do deklarowania typów bezpośrednio przez ich
obserwacje (jako destruktory metod lub jako pola rekordu):

```verum
type Stream<A> is coinductive {
    fn head(&self) -> A;
    fn tail(&self) -> Stream<A>;
};

// Zapis w formie rekordu (`codata` jest identyfikatorem kontekstowym):
type StreamRecord<A> is codata {
    head: A,
    tail: StreamRecord<A>,
};
```

Każdy protokół lub typ koindukcyjny, którego obserwacje zwracają ten sam
typ (lub inny typ koindukcyjny), jest dopuszczalny jako typ docelowy dla `cofix`.

## Przykład praktyczny: liczby Hamminga {#worked-example-hamming-numbers}

Ciąg Hamminga (liczby postaci 2^i · 3^j · 5^k) to podręcznikowa
definicja koindukcyjna.

:::caution{title="Ilustracyjna definicja koindukcyjna"}
`merge3` i `map_stream` to definiowane przez użytkownika kombinatory strumieniowe,
a nie eksporty z `core/` (`map_stream` i `take` pokazano w następnej sekcji;
`core.async.stream` udostępnia niepowiązany asynchroniczny typ `Stream`). Ciała
kowzorcowe podlegają również wspomnianemu wyżej ograniczeniu wnioskowania typów,
dlatego tę definicję należy traktować jako ilustrację kształtu kowzorca, a nie
uruchamialny fragment kodu.
:::

```verum
// Ilustracyjny kształt kowzorca (zależy od zdefiniowanych przez użytkownika
// `merge3` i `map_stream` oraz podlega powyższemu ograniczeniu wnioskowania).
cofix fn hamming() -> Stream<Int> {
    .head => 1,
    .tail => merge3(
        map_stream(|n| n * 2, hamming()),
        map_stream(|n| n * 3, hamming()),
        map_stream(|n| n * 5, hamming()),
    ),
}

fn main() {
    let first_ten: List<Int> = take(hamming(), 10);
    // [1, 2, 3, 4, 5, 6, 8, 9, 10, 12]
    print(first_ten);
}
```

## Kombinatory: `take`, `zip`, `map_stream` {#combinators-take-zip-mapstream}

Biblioteka koindukcyjna wygląda znajomo:

```verum
cofix fn map_stream<A, B>(f: fn(A) -> B, s: Stream<A>) -> Stream<B> {
    .head => f(s.head()),
    .tail => map_stream(f, s.tail()),
}

cofix fn zip<A, B>(a: Stream<A>, b: Stream<B>) -> Stream<(A, B)> {
    .head => (a.head(), b.head()),
    .tail => zip(a.tail(), b.tail()),
}

fn take<T>(s: Stream<T>, n: Int) -> List<T> {
    if n <= 0 {
        List.new()
    } else {
        let mut rest = take(s.tail(), n - 1);
        rest.insert(0, s.head());
        rest
    }
}
```

Funkcja `take` jest zwykła (indukcyjna): odcina ze strumienia skończony prefiks.
Wartość koindukcyjną konsumuje się za pomocą rekurencji indukcyjnej, a produkuje
za pomocą rekurencji koindukcyjnej — obie nigdy nie mieszają się po tej samej
stronie definicji.

## Dowody bisymulacji {#bisimulation-proofs}

Udowodnienie równości dwóch strumieni wymaga bisymulacji: zgodności co do `.head`
oraz relacji bisymulacji na obu obserwacjach `.tail`. Choć podsystem weryfikacji
zawiera wewnętrzne sprawdzanie bisymulacji koindukcyjnej (`CoinductiveChecker`),
`bisimulation` nie jest taktyką powierzchniową w `grammar/verum.ebnf` — zapisanie
`proof by bisimulation` w kodzie źródłowym Verum jest odrzucane przez parser
kroków dowodowych.

Zobacz [verification/cubical-hott](/pl/docs/verification/cubical-hott), aby
poznać równości ścieżek i taktykę `cubical`.

## `cofix` i `async` {#cofix-and-async}

`cofix` komponuje się z `async`. Funkcja asynchroniczno-koindukcyjna tworzy
`Stream`, którego obserwacje wykonują operacje wejścia/wyjścia:

```verum
async cofix fn readings() -> AsyncStream<Reading>
    using [bus: SensorBus]
{
    .head => bus.read().await,
    .tail => readings(),
}
```

Każda obserwacja wykonuje odczyt z magistrali; strumień jest nieskończony,
dopóki bazowa magistrala nie ulegnie awarii.

## Związek z generatorami (`fn*`) {#relationship-with-generators-fn}

Generatory (`fn*`) są odpowiednikiem imperatywnym. Generator używa `yield`,
aby produkować wartości krok po kroku, lecz jego kształtem jest **funkcja**,
której sterowanie wraca do wywołującego w każdym punkcie `yield`. Definicja `cofix`
to **dane**: obiekt odpowiadający na obserwacje na żądanie.

| Cecha                             | `fn* generator`           | strumień `cofix`      |
|-----------------------------------|---------------------------|-----------------------|
| Kształt                           | imperatywny z `yield`     | obserwacyjny          |
| Wymagany protokół                 | `Iterator`                | definiowany przez użytkownika |
| Naturalny wynik                   | `Iterator<T>`             | typ koindukcyjny      |
| Dowody bisymulacji                | pośrednie                 | bezpośrednie przez `cofix` |
| Kompozycja z `async`              | tak                       | tak                   |

Używaj generatorów dla producentów z rozbudowanym przepływem sterowania; używaj
`cofix` dla nieskończonych wartości o charakterze przepływu danych.

## Zobacz także {#see-also}

- **[Wzorce](/pl/docs/language/patterns)** — dla destrukturyzacji **indukcyjnej**.
- **[Funkcje → generatory](/pl/docs/language/functions#generator-functions)**.
- **[DSL dowodów](/pl/docs/language/proof-dsl)** — dowody strukturalne i taktyki powierzchniowe.
- **[verification/cubical-hott](/pl/docs/verification/cubical-hott)**.
