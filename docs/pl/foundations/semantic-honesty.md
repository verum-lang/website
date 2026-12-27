---
sidebar_position: 2
title: Uczciwość semantyczna
description: Typy nazywają to, co wartości oznaczają, a nie sposób, w jaki są przechowywane.
locale: "pl"
canonicalId: "foundations/semantic-honesty"
canonicalSha256: "c849f957e6863772"
slug: "/pl/docs/foundations/semantic-honesty"
---

# Uczciwość semantyczna {#semantic-honesty}

> Nazwa typu jest obietnicą dotyczącą tego, **co wartość oznacza**, a nie tego,
> **jak jest przechowywana**.

Ta jedna reguła, stosowana konsekwentnie, sprawia, że kod Verum czyta się
właśnie tak, jak się go czyta — i stanowi drugą z
[zasad inżynierskich](/pl/docs/foundations/principles) języka. Niniejsza strona
wyjaśnia, co ona oznacza, ile kosztuje i czego zabrania.

## Szybki start {#quick-start}

Przetestuj semantyczne słownictwo Verum (`Text`, `List`, `Map`, `Maybe`) bezpośrednio w uruchamialnym fragmencie kodu:

```verum
/// Semantic names (`Text`, `List`, `Map`, `Maybe`) describe intent rather than memory representation.
fn index_items(names: &List<Text>) -> Map<Text, Int> {
    let mut table: Map<Text, Int> = Map.new();
    let mut i = 0;
    while i < names.len() {
        table.insert(names[i].clone(), i);
        i = i + 1;
    }
    table
}

fn main() {
    let items: List<Text> = ["alpha", "beta", "gamma"];
    let table = index_items(&items);
    let k = "beta";
    let pos = table.get(&k);
    assert(pos is Maybe.Some(_));
    assert_eq(*pos.unwrap(), 1);
    print(f"semantic-honesty index(beta) = {*pos.unwrap()}");
}
```

## Problem z nazwami operacyjnymi {#the-problem-with-operational-names}

W większości języków systemowych domyślna kolekcja nazywa się `Vec<T>`
(Rust), `vector<T>` (C++) lub `ArrayList<T>` (Java). Nazwa opisuje
układ w pamięci: rozszerzalną tablicę o ciągłym obszarze składowania.

Jednak odbiorców API rzadko obchodzi układ pamięci. Zależy im na tym,
że:

- kolekcja jest uporządkowana;
- mogą dopisywać na koniec w zamortyzowanym czasie O(1);
- mogą indeksować w czasie O(1).

Nie obchodzi ich, czy pamięć jest ciągła, czy wykorzystuje wzrost
geometryczny ani czy alokuje na stercie. To są decyzje implementacyjne.

Gdy nazwa *jest* implementacją, narastają trzy rodzaje kosztów:

1. **Zmiana nazwy jako refaktoring.** Zmiana `Vec` na `VecDeque`,
   ponieważ zaczynasz dopisywać również na początek, wymusza modyfikację
   każdego miejsca wywołania — nawet tych, dla których liczy się wyłącznie
   to, że typ jest uporządkowany.
2. **Przeciekające publiczne API.** Sygnatura funkcji `fn process(xs:
   &Vec<Int>)` zabrania wywołującym przekazania alternatywnego zaplecza
   danych, nawet jeśli ciało funkcji w ogóle nie zależy od geometrii ani
   pojemności bufora.
3. **Dryf dokumentacji.** Nazwy typów stają się wskazówkami do
   mikrooptymalizacji, a nie gwarancjami behawioralnymi. Czytelnicy nie są
   już w stanie ocenić, czy `HashMap` wybrano ze względu na średni czas O(1),
   czy dlatego, że programista znał tylko jeden typ mapy.

Gdy nazwa *jest* znaczeniem, implementacja może ewoluować — i tak się dzieje.

## Jak Verum nazywa byty {#how-verum-names-things}

| Pojęcie                                     | Typ                     | Uniknięta nazwa operacyjna |
|---------------------------------------------|-------------------------|----------------------------|
| Kolekcja uporządkowana                      | `List<T>`               | `Vec`, `ArrayList` |
| Odwzorowanie klucz–wartość                  | `Map<K, V>`             | `HashMap`, `Dict` |
| Kolekcja nieuporządkowana                   | `Set<T>`                | `HashSet`         |
| Odwzorowanie uporządkowane                  | `BTreeMap<K, V>`        | `TreeMap`         |
| Kolejka dwukierunkowa                       | `Deque<T>`              | `VecDeque`        |
| Kolejka priorytetowa                        | `BinaryHeap<T>`         | `PriorityQueue`   |
| Tekst UTF-8                                 | `Text`                  | `String`, `str`   |
| Alokacja na własność                        | `Heap<T>`               | `Box`             |
| Alokacja współdzielona z atomowym zliczaniem referencji | `Shared<T>` | `Arc`, `Rc`, `shared_ptr` |
| Wartość opcjonalna                          | `Maybe<T>`              | `Option`, `Optional` |
| Wynik mogący zakończyć się błędem           | `Result<T, E>`          | —                 |
| Komórki wewnętrznej mutowalności            | `Cell<T>`, `RefCell<T>` | —                 |
| Zarządzana referencja zasięgowa             | `&T`                    | `*const T`, `*mut T` |
| Element surowego bufora bajtów              | `Byte`, `Bytes`         | `u8`, `Vec<u8>`   |

### Trudne przypadki {#the-tough-cases}

Kilka nazw w powyższej tabeli *nadal* ma posmak implementacyjny:

- `BTreeMap<K, V>` — „B-drzewo” to konkretna struktura danych.
- `BinaryHeap<T>` — „kopiec binarny” to konkretna struktura danych.
- `Shared<T>` — pojedynczy uchwyt z atomowym zliczaniem referencji
  (`core.base.memory`); słowo „Shared” nazywa współdzieloną własność między
  wątkami bez eksponowania podziału słownictwa na `Arc` / `Rc`, podczas gdy
  `Weak<T>` nazywa uchwyt nieposiadający własności.
- `Cell<T>` oraz `RefCell<T>` — `core.base.cell` zachowuje znane rozróżnienie
  między wewnętrzną mutowalnością opartą na zastępowaniu wartości (`Cell<T>`)
  a wewnętrzną mutowalnością z dynamicznym sprawdzaniem zapożyczeń (`RefCell<T>`),
  obok `OnceCell<T>` i `LazyCell<T>`.

Reguła jest łagodniejsza niż „nigdy nie wspominaj o strukturze danych”. Brzmi:
*nigdy nie pozwalaj, by nazwa wiązała się ze szczegółem implementacyjnym,
który mógłby rozsądnie ulec zmianie.* W przypadku `Map<K, V>` wewnętrzna
strategia tablicy haszującej może ewoluować bez zmiany nazwy w każdej
publicznej sygnaturze; nazwa pozostaje ta sama. W przypadku `BTreeMap<K, V>`
„B-drzewo” jest elementem nośnym — użytkownik wybrał B-drzewo ze względu
na uporządkowane przechodzenie, logarytmiczny czas zapytań zakresowych oraz
zachowanie w pamięci podręcznej. Nazwanie go po prostu `OrderedMap` ukryłoby
kontrakt algorytmiczny, który motywował ten wybór.

### `Heap` a `Box` {#heap-vs-box}

`Heap<T>` to alokacja na własność umieszczona na stercie. Nazwa jest
uczciwa: *wartość żyje na stercie*. Nie udaje inteligentnego wskaźnika.
Nie rości sobie pretensji do magicznego udziału w sprawdzaniu zapożyczeń.
Jest po prostu tym, co utrzymuje wartość przy życiu na stercie.

`Box<T>` ma tę samą semantykę, ale jego nazwa — w językach, które go
używają — reklamuje sposób składowania (*pudełko*), a nie umiejscowienie.
Verum preferuje `Heap<T>`, ponieważ reszta języka mówi o czasach życia
— o tym, *gdzie* wartość żyje — podczas gdy `Box` mówi o układzie.

## Konsekwencje odczuwalne na co dzień {#consequences-you-feel-every-day}

### Przejrzystsze testowanie {#testing-is-clearer}

```verum
fn sum(xs: &List<Int>) -> Int {
    let mut total = 0;
    for x in xs {
        total = total + x;
    }
    total
}
```

nie mówi nic o tym, jak układasz pamięć zaplecza. Atrapy (mocki), generatory
własności oraz osprzęt testowy swobodnie komponują się wokół kontraktu
semantycznego zamiast konkretnego alokatora czy strategii buforowania.

### Krótsza dokumentacja {#documentation-is-shorter}

Dokumentacja API czyta się jak proza. „Zwraca listę użytkowników” jest
zarazem dokładne i precyzyjne. Dokumentacja dla `List<T>` nie musi zaczynać
się od „posiadany na własność, rozszerzalny, ciągły, alokowany na stercie
bufor elementów `T`” — ponieważ `List<T>` w Verum *jest* listą `T` i tyle.

### Lokalny refaktoring {#refactoring-is-local}

Zmiana wewnętrznego `List` na `Deque`, ponieważ potrzebujesz teraz
wstawiania na początek w czasie O(1), dotyka wyłącznie definicji oraz kodu
polegającego na semantyce kolejki. Kod, który jedynie iteruje, nie zmienia
się wcale.

### Łatwiejsza weryfikacja {#verification-is-easier}

Predykaty uściślające mówią o własnościach logicznych —
`self.is_sorted()`, `self.len() > 0` — a nie o geometrii bufora.
Silnik weryfikacji ma znacznie łatwiejsze zadanie, rozumując o `List<T>`,
niż o `Vec<T, A: Allocator>`. Parametr `Allocator` nie niesie żadnej
informacji logicznej; istnieje wyłącznie dlatego, że język zobowiązał się
eksponować go w sygnaturze każdej kolekcji.

### Swoboda reprezentacji między celami kompilacji {#representation-freedom-across-targets}

Ponieważ kod użytkownika nazywa `List<T>` i `Map<K, V>` poprzez ich
kontrakt semantyczny, a nie stały mechanizm składowania, implementacje
biblioteki standardowej oraz profile docelowe mogą dostrajać wewnętrzne
reprezentacje i zaplecza alokatorów bez łamania sygnatur po stronie
wywołujących. Ta swoboda istnieje wyłącznie *dlatego, że użytkownik nie
zapisał zbędnego zobowiązania co do układu pamięci*.

## Wyjścia awaryjne {#the-escape-hatches}

Gdy naprawdę zależy Ci na układzie pamięci — na granicach FFI, przy
mikrooptymalizacjach lokalności w pamięci podręcznej lub przy konkretnym
wyrównaniu — Verum udostępnia jawne wyjścia awaryjne.

### Żądanie węższego kontraktu uprawnień {#request-a-narrower-capability-contract}

```verum
// Zawęź typ zasobu lub kontekstu dokładnie do wymaganych uprawnień:
type ReadOnlyDb is Database with [Read];
```

Osłabienie uprawnień (attenuation) zawęża to, co wolno robić danemu API,
przy jednoczesnym zachowaniu podtypowania uprawnień: wywołujący dysponujący
szerszym zestawem uprawnień (takim jak `Database with [Read, Write]`) mogą
go przekazać tam, gdzie oczekiwany jest `Database with [Read]`.

### Zejście do tablic stałego rozmiaru lub układów `@repr(C)` {#drop-to-fixed-arrays-or-repr-c-layouts}

Gdy potrzebujesz stałego, spakowanego, ciągłego układu lub musisz
przekroczyć granicę ABI języka C, uczyń decyzję o układzie jawną:

```verum
@repr(C)
type CBuffer is { ptr: *mut Byte, len: Int, cap: Int };
```

Atrybut `@repr(C)` oraz surowy wskaźnik `*mut Byte` czynią zobowiązanie co
do układu pamięci jawnym; typ nie udaje semantycznego `List<Byte>`. Tablice
na stosie o stałym rozmiarze (`[T; N]`) i wycinki (`&[T]`) podobnie
wyrażają pamięć ciągłą bezpośrednio wtedy, gdy sam układ jest częścią
kontraktu.

### Użycie referencji poziomowanej dla wydajności {#use-a-tiered-reference-for-performance}

[System referencji trzech poziomów](/pl/docs/language/references) jest
najczęstszą drogą ucieczki od sprawdzeń referencji w czasie wykonania:
podnieś `&List<T>` do `&checked List<T>`, gdy analiza ucieczki (escape
analysis) potrafi dowieść, że sprawdzenie CBGR jest zbędne, albo do
`&unsafe List<T>`, gdy sam bierzesz odpowiedzialność za dowód
bezpieczeństwa.

## Czym uczciwość semantyczna *nie* jest {#what-semantic-honesty-is-not}

- Nie jest zasadą „nigdzie nie wspominaj o implementacjach”. Wspominamy
  o B-drzewach wtedy, gdy to B-drzewo jest istotą wyboru.
- Nie jest zasadą „wszędzie używaj abstrakcyjnych protokołów”. Protokoły to
  słabsze wyjście — funkcja generyczna *wyłącznie* względem abstrakcyjnego
  protokołu kolekcji często płaci zarówno czasem kompilacji, jak i
  czytelnością. Konkretne typy uczciwe semantycznie są wartością domyślną;
  generyczne protokoły służą do uogólniania.
- Nie jest zasadą „zakazuj nazw operacyjnych w kodzie użytkownika”. Jeśli
  Twój program rzeczywiście potrzebuje struktury SwissTable, nazwij ją
  `SwissTable`. Reguła dotyczy *publicznej powierzchni biblioteki
  standardowej*.

## Za co płacimy {#what-we-pay-for}

Uczciwość semantyczna nie jest darmowa. W szczególności oznacza:

- **Jawne powiązania protokołów w bibliotece standardowej.** `List<T>`
  implementuje `Index<Int>`, `IndexMut<Int>`, `Length`, `IntoIterator`,
  `FromIterator<T>` oraz `Extend<T>`, aby funkcje generyczne mogły zależeć
  dokładnie od tych własności behawioralnych, których potrzebują, bez
  wiązania się z konkretną strategią składowania.
- **Wyraźne rozdzielenie między typami semantycznymi a typami układu FFI.**
  Przekroczenie granicy ABI języka C wymaga jawnych rekordów `@repr(C)`,
  spakowanych tablic `[Byte; N]` lub surowych wskaźników zamiast założenia,
  że każda standardowa kolekcja ma układ zgodny z C.
- **Koszt nauki.** Osoby znające `Vec` / `HashMap` / `Option` spędzają
  minutę lub dwie na mapowaniu nazw. Potem czytają programy w Verum
  szybciej niż programy w języku, z którego przyszły.

Ten kompromis jest świadomy: niewielki wzrost dyscypliny w bibliotece
standardowej kupuje ogromną redukcję zawirowań w kodzie użytkownika przez
cały okres życia języka.

## Gdzie ta reguła się pojawia {#where-the-rule-shows-up}

- **Kolekcje** — [`stdlib/collections`](/pl/docs/stdlib/collections) (`List`, `Map`, `Set`, `Deque`, `BTreeMap`, `BinaryHeap`).
- **Pamięć** — [`stdlib/mem`](/pl/docs/stdlib/mem) (referencje CBGR i alokatory) oraz [`stdlib/base`](/pl/docs/stdlib/base) (`Heap`, `Shared`, `Weak`).
- **Tekst** — [`stdlib/text`](/pl/docs/stdlib/text) (`Text`, nie `String`).
- **Błędy i opcjonalność** — [`stdlib/base`](/pl/docs/stdlib/base) (`Maybe`, `Result`, brak `Option`).
- **Alokacja** — [`cookbook/arenas`](/pl/docs/cookbook/arenas).

## Zobacz także {#see-also}

- **[Zasady inżynierskie](/pl/docs/foundations/principles)** — zasada 2.
- **[Porównania](/pl/docs/foundations/comparisons)** — jak wygląda to na tle
  języków Rust, Swift, Haskell.
- **[Przegląd języka](/pl/docs/language/overview)** — gdzie uczciwość
  semantyczna mieści się w stosie typów.
- **[`stdlib/collections`](/pl/docs/stdlib/collections)** — katalog kolekcji.
