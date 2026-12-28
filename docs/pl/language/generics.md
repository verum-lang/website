---
sidebar_position: 7
title: Typy generyczne
description: "Parametry typowe, ograniczenia, HKT, typy egzystencjalne, adnotacje rodzajów, polimorfizm kontekstów oraz polimorfizm uniwersów."
locale: "pl"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/pl/docs/language/generics"
---

# Typy generyczne {#generics}

Typy generyczne w Verum parametryzują elementy przez **typy**, **wartości czasu kompilacji**, **rodzaje (kinds)**, **konteksty** oraz (rzadko) **poziomy uniwersów**. Niniejsza strona omawia każdą z tych form.

## Szybki start {#quick-start}

Sparametryzuj rekord (`BoxPair<A, B>`) oraz funkcję z ograniczeniem (`max_of<T: Ord>`)
rozwiązywaną przez bezkosztową monomorfizację:

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## Przegląd rodzajów parametrów {#parameter-kinds-at-a-glance}

| Rodzaj parametru | Składnia | Kiedy rozwiązywany | Koszt w czasie wykonania |
|---|---|---|---|
| **Typ** | `<T: Ord>` | Monomorfizowany w czasie kompilacji | 0 ns |
| **Wartość meta / stała** | `<N: meta USize>` | Stała czasu kompilacji | 0 ns |
| **Wyższego rzędu (HKT)** | `<F<_>: Functor>` | Konstruktor typów czasu kompilacji | 0 ns |
| **Polimorfizm kontekstów** | `<using C>` | Dziedziczony / propagowany zbiór DI | 0–30 ns |
| **Funkcja polimorficzna rzędu 2** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | Kwantyfikowany wewnątrz typu funkcji | Dyspozycja w miejscu wywołania |
| **Poziom uniwersum** | `<universe u>` | Stratyfikacja czasu kompilacji (dowody) | 0 ns (wymazywany) |

## Parametry typowe {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

Konwencjonalnie:

- `T`, `U`, `V` — typy elementów ogólnego przeznaczenia.
- `K`, `V` — klucz / wartość mapy.
- `A`, `B`, `C` — kompozycja curryfikowana (funktory, transduktory).
- `E` — typ błędu.
- `F<_>`, `G<_>` — konstruktory typów (HKT).
- `I` — iterator; `S` — strumień.

Kompilator nie wymusza tych konwencji; stosuje się do nich biblioteka standardowa.

## Jawne argumenty typowe {#explicit-type-arguments}

Jawne argumenty typowe umieszcza się bezpośrednio po nazwie funkcji. Wywołanie może je także wywnioskować z odbiorcy (receiver), argumentów wartościowych lub oczekiwanego typu wyniku.

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

W pierwszym wywołaniu `<Int>` ustala typ operandu. W drugim przyrostek `_i16` determinuje `Int16` poprzez negację. Te dwie wartości zajmują odpowiednio osiem i dwa bajty, więc `widths()` zwraca `10`. Jawny argument typowy należy podać wtedy, gdy dostępne ograniczenia pozostawiają parametr nieokreślony.

## Ograniczenia {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

Semantyka:

- `T: Bound1 + Bound2` — przecięcie (oba ograniczenia muszą być spełnione).
- `T: !Bound` — ograniczenie **negatywne**. Typ **nie może** implementować `Bound`.
- `T: Protocol<A, B>` — ograniczenie sparametryzowane.
- `T: Protocol<Item = U>` — ograniczenie z powiązaniem typu stowarzyszonego.
- `F: fn(Float) -> Float` wymaga obiektu wywoływalnego (callable), który przyjmuje jeden argument typu `Float` i zwraca `Float`. Procedura różniczkowania numerycznego może użyć tego ograniczenia, aby wywołać swój argument w dwóch bliskich punktach. Kompilator sprawdza liczbę argumentów, typy parametrów oraz typ wyniku w miejscu wywołania. Tę samą sygnaturę może spełnić zarówno nazwana funkcja, jak i domknięcie przechwytujące lokalną wartość. Wywołujący używa każdego z nich jako `f(x)`.

Ograniczenie wywoływalne jest kierunkowe: funkcja synchroniczna może spełnić wymóg wywołania dopuszczający tryb asynchroniczny, natomiast funkcja asynchroniczna nie może spełnić wymagania wyłącznie synchronicznego. Zagnieżdżone parametry wywoływalne są sprawdzane kontrawariantnie, a wyniki wywołań kowariantnie; pozostałe składowe zachowują dokładną tożsamość typów oraz wymagania kontekstowe. Dla porównania, `where F = fn(A) -> B` jest dokładnym równaniem typów, a nie dopuszczeniem wywoływalności. Zarówno analizator źródeł, jak i zachowane deklaracje w archiwach utrzymują to rozróżnienie.

Protokół może nałożyć ograniczenie wywoływalne na jeden ze swoich własnych parametrów typowych. Na przykład `Family<A, R: fn(A, A) -> Bool>` akceptuje `fn(Int, Int) -> Bool` dla `R`, gdy `A` ma typ `Int`. Implementacje oraz dynamiczne typy protokołów sprawdzają to samo ograniczenie wywoływalne. Drugi parametr typu `Bool`, wynik typu `Int` lub asynchroniczny obiekt wywoływalny nie przechodzą tego przykładu. Generyczna implementacja może dostarczyć własne pasujące ograniczenie wywoływalne.

### Ograniczenia typów stowarzyszonych {#associated-type-bounds}

Nakładanie ograniczeń na typ stowarzyszony protokołu:

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### Implementacje warunkowe {#conditional-implementations}

Same implementacje mogą być generyczne względem ograniczeń:

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

`List<T>` implementuje `Display` **tylko wtedy**, gdy implementuje go `T`.

### Dyspozycja zależna od instancjacji {#per-instantiation-dispatch}

Gdy własny blok `implement` wiąże co najmniej jeden parametr typowy z konkretnym typem, zdefiniowane w nim metody są osiągalne **wyłącznie** dla pasujących instancjacji. W ten sposób `core.sys.mmio` modeluje typy ze znacznikami dostępu, takie jak `MmioRegister<T, MODE>` (oraz `VerifiedRegister<T, MODE>`):

```verum
// `read` istnieje tylko wtedy, gdy MODE = ReadOnly / ReadWrite / WriteOneToClear.
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` istnieje tylko wtedy, gdy MODE = WriteOnly / ReadWrite / …
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly posiada `read`
    status.write(0x0001);        // ✗ E400 podczas kontroli typów — ReadOnly nie ma `write`
}
```

Dopasowanie korzysta z pełnego typu odbiorcy wybranej implementacji:

- Parametry implementacji są wnioskowane z odbiorcy i muszą spełniać swoje zadeklarowane ograniczenia. Wielokrotne wystąpienia tego samego parametru muszą się zgadzać.
- Konkretne i zagnieżdżone argumenty zachowują swoją tożsamość deklaracji, uprawnienia referencji oraz ograniczenia wywoływalne. Aliasy rozwiązują się do swoich zadeklarowanych celów.
- Argumenty wartościowe zachowują swój rodzaj skalarny oraz zadeklarowaną dziedzinę. Predykaty uściślające muszą opisywać te same dozwolone wartości w obu kierunkach.
- Zwykłe zmienne wnioskowania w miejscu wywołania mogą zostać wywnioskowane. Uniwersalnie kwantyfikowany parametr wywołującego zachowuje swoją tożsamość i nie może zostać wyspecjalizowany przez kandydującą implementację.

Parametry metody są wnioskowane z danego wywołania metody niezależnie od parametrów odbiorcy implementacji.

## Klauzule where {#where-clauses}

Gdy ograniczenia stają się złożone, należy przenieść je do `where`:

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // ograniczenie typu stowarzyszonego
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

Cztery formy klauzul mogą występować na jednej funkcji — dwie w ramach `where` (ograniczenia / meta) oraz dwie klauzule kontraktu (gołe słowa kluczowe, a także `where ensures` dla warunków końcowych):

- `where T: Bound` — ograniczenia generyczne (po słowie kluczowym `where`).
- `where meta <expr>` — predykaty czasu kompilacji dla typów generycznych.
- `requires <expr>` — klauzula warunku wstępnego. Zapisywana bezpośrednio, w osobnym wierszu sygnatury; wiele predykatów można rozdzielić przecinkiem (`requires a, b`) lub powtarzając słowo kluczowe `requires`.
- `ensures <expr>` — klauzula warunku końcowego. Zapisywana bezpośrednio (`ensures p, q` lub powtarzane klauzule `ensures`), albo za pomocą `where ensures <expr>` (elementy `ensures` rozdzielone przecinkami).

Forma `where requires` **nie** parsuje się — warunki wstępne należy zawsze zapisywać z użyciem gołego słowa kluczowego `requires`.

Pełną gramatykę opisują strony [language/functions](/pl/docs/language/functions#contracts) oraz [weryfikacja → kontrakty](/pl/docs/verification/contracts).

## Parametry meta {#meta-parameters}

**Parametr meta** to wartość czasu kompilacji uczestnicząca w tożsamości typu. Zapis `N: meta Int` deklaruje parametr wartościowy o nośniku `Int`. Parametry typowe i parametry wartościowe zajmują własne zadeklarowane pozycje; wartość nie może zastąpić argumentu typowego, ani typ nie może zastąpić argumentu wartościowego.

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

Każde wywołanie instancjuje własny parametr funkcji. W `inferred_call` typ `Cell<7>` determinuje `N`; w `forward` wynik zachowuje `M` wywołującego. `Cell<1>` i `Cell<2>` to różne typy. Dwa niezależnie zadeklarowane parametry nie stają się równe tylko dlatego, że oba mają nośnik `Int` lub noszą tę samą nazwę.

Tablica o stałym rozmiarze może przenosić parametr wartościowy w swojej długości. Mając parametr `bytes: &mut [Byte; N]`, wywołujący z 12-bajtową tablicą może podać `<12>` jawnie albo pozwolić argumentowi określić `N`. Podanie `<16>` dla takiej tablicy powoduje niezgodność długości.

### Dziedziny wartości {#value-domains}

Uściślenie (refinement) ogranicza zbiór wartości, jakie można przekazać:

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

Tożsamość i dziedzina to osobne zobowiązania:

- Stała musi spełniać zadeklarowane uściślenie. `Extent<-1>` zostaje odrzucone.
- Zadeklarowana dziedzina argumentu symbolicznego musi implikować wymaganą dziedzinę. Tutaj zarówno `M > 0`, jak i `M >= 7` dowodzą `M >= 0`. Nieograniczony parametr `M: meta Int` nie może zostać użyty jako argument dla `Extent<M>`.
- Jawne oraz wywnioskowane argumenty funkcji muszą spełniać tę samą dziedzinę. Wnioskowanie nie znosi uściślenia. Aliasy zachowują te zobowiązania.

Wstawiona dziedzina meta może nazywać swój parametr jawnie. W zapisie `N: meta USize {N > 0}` nazwy `N`, `it` oraz `self` odnoszą się do tej samej wartości. Wiązanie pozostaje przypisane do swojej deklaracji poprzez importy, wywołania funkcji oraz zakresy implementacji; wywołujący może użyć innej nazwy parametru. Uściślenie odziedziczone z aliasu typu zachowuje własne wiązanie tego aliasu. Jawny wiążący parametr uściślenia wiąże wyłącznie swoją zadeklarowaną nazwę.

Symboliczne sprawdzanie dziedzin obsługuje boolowskie kombinacje porównań między prymitywnymi parametrami całkowitoliczbowymi a dokładnie reprezentowanymi literałami całkowitymi mieszczącymi się w zakresie ich nośnika. Nieznane predykaty oraz nieobsługiwane wyrażenia są odrzucane; identyczny zapis tekstowy predykatu sam w sobie nie stanowi dowodu.

### Generyki const {#const-generics}

Starsza pisownia `const N: Int` również deklaruje parametr wartościowy. W nowym kodzie należy preferować `N: meta Int`; zapis `const` jest utrzymywany dla istniejących deklaracji.

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### Wyrażenia const w pozycjach generycznych {#const-expressions-in-generic-positions}

Zamknięta arytmetyka, taka jak `2 + 3`, jest obliczana przed sprawdzeniem argumentu wartościowego. Przekazanie istniejącego parametru zachowuje jego tożsamość. Ogólna symboliczna arytmetyka indeksów nie jest reprezentowana: wyrażenia `Extent<N + 1>` oraz `Extent<N - 1>` są odrzucane, nawet gdy ich wynik spełniałby wymaganą dziedzinę. Nie mogą one zostać po cichu potraktowane jako `Extent<N>`.

Rodziny typów stowarzyszonych obsługują również parametry wartościowe (`meta Int`,
`meta Bool`, uściślone dziedziny wartości oraz mieszane teleskopy typowo-wartościowe)
z tożsamością nośnika należącą do deklaracji i sprawdzaniem dziedzin; zobacz
**[Protokoły → Generyczne typy stowarzyszone](/pl/docs/language/protocols#generic-associated-types-gats)**.

### Granice czasu wykonania i bibliotek {#runtime-and-library-boundaries}

Kod bajtowy Verum (VBC) zachowuje parametry wartościowe należące do deklaracji w sygnaturach funkcji, wywołaniach oraz serializacji kodu bajtowego. Jawne argumenty, wnioskowanie z argumentów nominalnych oraz przekazywanie z innej funkcji generycznej korzystają z tych samych gniazd świadectw (witness slots). Lokalne parametry metody pozostają oddzielone od parametrów jej odbiorcy, nawet gdy noszą tę samą nazwę.

VBC przechowuje całkowitoliczbowy argument wartościowy w 64-bitowym gnieździe ze znakiem. Typ całkowity dostarcza deklaracja. Wywnioskowany wymiar typu `USize` zachowuje więc swój zakres bez znaku, gdy metoda przekazuje go dalej. Wartość musi mieścić się zarówno w zadeklarowanym typie, jak i w gnieździe. Na przykład `UInt8` może przenieść 255, podczas gdy wartości `UInt64` powyżej 9 223 372 036 854 775 807 przekraczają pojemność gniazda.

Analizator źródeł odrzuca obecnie jawny argument taki jak `7_u8` w wolnym wywołaniu przy parametrze `N: meta UInt8`. Wnioskowanie z nominalnego odbiorcy działa dla dodatnich wymiarów macierzy typu `USize`.

Metadane bibliotek muszą zachowywać parametry wartościowe i dziedziny z deklaracji. Wymazane typy czasu wykonania nie mogą ustanowić tych gwarancji. Biblioteki, których metadane nie zawierają deklaracji źródłowych, należy przebudować zamiast polegać na wywnioskowanych nazwach parametrów lub nieograniczonym typie zastępczym.

## Typy wyższego rodzaju (HKT) {#higher-kinded-types-hkt}

Konstruktory typów — typy przyjmujące typy — są bytami pierwszej klasy:

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` jest konstruktorem typów rodzaju `Type -> Type`. `F<A>` dokonuje jego aplikacji.

### Jawne adnotacje rodzajów {#explicit-kind-annotations}

Dwie równoważne składnie:

```verum
// Forma z symbolem zastępczym:
type Functor<F<_>> is protocol { ... };

// Forma z adnotacją rodzaju:
type Functor<F: Type -> Type> is protocol { ... };
```

Wyższe rodzaje:

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## Typy egzystencjalne {#existential-types}

Ukrywanie konkretnego typu za ograniczeniami protokołów:

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

Wywołujący widzi „*pewien* iterator po `Int`” — może po nim iterować, ale nie zna jego konkretnego typu. Trzy powiązane, lecz odrębne mechanizmy:

- `some I: P` (pozycja zwracana) — właściwy typ egzystencjalny: ta funkcja ukrywa jeden konkretny typ za ograniczeniem `P`, wybrany przez funkcję i nieprzezroczysty dla wywołującego.
- Zwykłe ograniczenie generyczne, `<T: P>` (pozycja parametru) — konkretny typ wybiera wywołujący; funkcja jest monomorfizowana dla każdego typu, tak jak w [Dyspozycja statyczna vs dynamiczna](/pl/docs/language/protocols#static-vs-dynamic-dispatch). Jawne parametry `<T: P>` są stylem idiomatycznym, podczas gdy gramatyka dopuszcza także statyczne typy protokołów zapisane jako `implement P` (lub alias kontekstowy `impl P`).
- `dyn T` — polimorfizm czasu wykonania przez tablicę metod wirtualnych (vtable); mniej wydajny, ale obsługuje kolekcje heterogeniczne.

Aliasy typów egzystencjalnych:

```verum
type Plugin is some P: PluginInterface;
```

Zobacz [language/types](/pl/docs/language/types#existential-opaque-types).

## Funkcje na poziomie typów {#type-level-functions}

Obliczanie typów z typów w czasie kompilacji:

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

Prawa strona jest wyrażeniem typowym wykorzystującym parametry; nie ma tu ciała funkcji do wykonania — kompilator podstawia je w momencie instancjacji.

## Parametry kontekstowe {#context-parameters}

Funkcja może abstrahować od tego, *z jakiego* kontekstu korzysta:

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// Wywołujący specjalizują:
forward<Kafka>(msg);
forward<Redis>(msg);
```

Polimorfizm kontekstów pozwala pisać kombinatory wyższego rzędu, które **propagują** konteksty z funkcji zwrotnej (callback) do wywołującego:

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // wywołujący również musi dostarczyć C
{
    items.iter().map(f).collect()
}
```

## Polimorfizm rzędu 2 {#rank-2-polymorphism}

Pole o typie `fn<R>(...)` przechowuje funkcję działającą dla każdego `R`. Każde wywołanie dostarcza własny typ akumulatora. Pole może zachować te same przechwycone wartości pomiędzy tymi wywołaniami.

Synchroniczna funkcja rzędu 2 może zostać przekazana przez wartość do parametru akceptującego `async fn<R>` o tych samych typach argumentów, wyniku i wymaganiach kontekstowych. Parametr zadeklarowany za pomocą `fn<R>` wymaga funkcji synchronicznej.

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

Oba wywołania konsumują elementy całkowitoliczbowe. Pierwszy reduktor dodaje je do akumulatora całkowitoliczbowego. Drugi aktualizuje wartość logiczną, gdy element jest równy siedem. Przypisanie do `step` funkcji wyspecjalizowanej dla akumulatorów całkowitoliczbowych nie powiedzie się, ponieważ pole akceptuje również inne typy akumulatorów.

Nazwa `R` znajduje się w zasięgu wewnątrz typu funkcyjnego pola. Podczas konstruowania pola parametr domknięcia `sink` otrzymuje swój typ z tej deklaracji.

W zależnych sygnaturach twierdzeń sprawdzanych w ramach `verum-source-pi-id/1` typ funkcji rzędu 2 może także kwantyfikować wyłącznie po parametrach meta przy pustej liście parametrów wartościowych — na przykład `fn<i: meta X>() -> E(w(r(i)), w(i))` — nie wymagając żadnego fikcyjnego parametru czasu wykonania. Jawna aplikacja termu (`law(j)`) instancjuje związany parametr meta i rozwija się do tego samego produktu zależnego co `forall i: X. ...` przy natywnym odtwarzaniu dowodów (proof replay); zobacz [Profil weryfikacji systemów wiedzy](/pl/docs/verification/knowledge-systems#exact-verum-source-profile).

## Parametry czasu życia / regionu {#lifetime-region-parameters}

Gramatyka dopuszcza czas życia wszędzie tam, gdzie może pojawić się parametr typowy, więc taki zapis parsuje się poprawnie:

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**Nie narzuca to żadnych ograniczeń.** Adnotacje czasu życia są parsowane i odrzucane: `&'static Text` i `&Text` sprawdzają się identycznie, a sygnatura, której adnotacje są ze sobą sprzeczne, jest akceptowana dokładnie tak samo jak ta ze zgodnymi adnotacjami. Bezpieczeństwo referencji w Verum pochodzi z CBGR (referencji generacyjnych opartych na uprawnieniach) oraz analizy ucieczki (escape analysis), które analizują kod — a nie z samych adnotacji.

Należy je pisać co najwyżej w charakterze dokumentacji (jeśli w ogóle), nigdy zaś jako zapewnienie, którego kompilator będzie pilnował. To *wnioskowanie* regionów jest miejscem, w którym żyje gwarancja; zobacz [Referencje](/pl/docs/language/references).

## Polimorfizm uniwersów {#universe-polymorphism}

Uniwersa odróżniają typy od uniwersów, które je zawierają. Jawne
parametry poziomów wymagają włączenia odpowiedniego ustawienia systemu typów w projekcie:

```toml
[types]
universe_polymorphism = true
```

Wolna funkcja może zachować uniwersum wartości na poziomie typów:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

Alternatywna pisownia deklaruje ten sam rodzaj parametru poziomu:

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

Każde wywołanie instancjuje `u` niezależnie; sprawdzanie ciała funkcji traktuje go jako sztywny. Parametr poziomu nie jest ani zwykłym parametrem typowym, ani wartością czasu wykonania. Ograniczenia tworzenia uniwersów, takie jak `A: Type(u)`, oraz sygnatury wyższego rzędu niosące uniwersa nie są akceptowane. Do zwykłego polimorfizmu wartości należy użyć `fn identity<A>(value: A) -> A { value }`.

Zobacz [uniwersa](/pl/docs/language/universes), aby poznać hierarchię, importowane sygnatury, sprawdzane wnioskowanie poziomów oraz jego ograniczenia.

## Wartości domyślne parametrów generycznych {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

Wartość domyślna jest używana, gdy wywołujący pominie argument typowy (zauważ, że
sam typ `core.collections.Map<K, V>` przyjmuje dwa parametry typowe i korzysta z
`DefaultHasher`):

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H jest domyślnie DefaultHasher

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H jawnie jako CustomHasher
```

Końcowy parametr domyślny może korzystać z wcześniejszych argumentów typowych. Na przykład dla `Packet<A, B = Boxed<A>, C = B>` zapis `Packet<Int>` nadaje zarówno `B`, jak i `C` typ `Boxed<Int>`. Zapis `Packet<Int, Bool>` nadaje `C` typ `Bool`.

Wartość domyślna taka jak `V = S.Item` wybiera `Item` poprzez ograniczenie protokołu zadeklarowane na `S`. Obowiązuje to również wtedy, gdy konkretny typ implementuje inny protokół z typem stowarzyszonym o nazwie `Item`.

## Spójność i reguły sierot {#coherence-and-orphan-rules}

Blok `implement P for T` jest spójny tylko wtedy, gdy *albo*:

- `T` jest zdefiniowany w bieżącym cog, *albo*
- `P` jest zdefiniowany w bieżącym cog.

To jest **reguła sierot** (orphan rule): zapobiega ona sytuacji, w której dwa różne cogi implementują ten sam protokół dla tego samego zewnętrznego typu w niekompatybilny sposób.

Naruszenia są obecnie zgłaszane jako ostrzeżenie `[coherence]`, a nie odrzucane — kod kompiluje się i uruchamia. Zobacz [Protokoły → Spójność](/pl/docs/language/protocols#coherence-orphan-rule), aby poznać szczegóły diagnostyki oraz sposoby alternatywnego zapisu.

Hierarchia specjalizacji pozwala *bardziej szczegółowym* blokom `implement` przesłaniać bloki *mniej szczegółowe*:

```verum
implement<T: Display> MyProto for T { ... }          // ogólny blok implement
@specialize
implement MyProto for Text { ... }                    // wygrywa, gdy T = Text
```

Zobacz [language/protocols](/pl/docs/language/protocols#specialisation).

## Pułapki unifikacji typów generycznych {#generic-unification-gotchas}

### `T: U` zamiast `T = U` {#t-u-instead-of-t-u}

`T: U` to ograniczenie (*T implementuje U*). `T = U` to więz równościowy (*T jest tym samym typem co U*). Wyglądają podobnie, ale robią różne rzeczy:

```verum
where T: Into<U>     // T można przekonwertować do U
where T = U          // T jest dosłownie U (restrykcyjne)
```

### Wariancja {#variance}

Verum nie udostępnia adnotacji wariancji na parametrach typowych. Podtypowanie między `Container<T>` i `Container<U>` wymaga `T = U`, z wyjątkiem kilku typów z biblioteki standardowej (`&T` kowariantne względem `T`, `fn(T) -> U` kontrawariantne względem `T` + kowariantne względem `U`). Utrzymuje to prostotę systemu typów kosztem kilku jawnych konwersji, które w innym przypadku następowałyby automatycznie.

### Głębokość wnioskowania typów {#type-inference-depth}

Głęboko zagnieżdżone typy generyczne mogą zatrzymać wnioskowanie. Gdy mechanizm wnioskowania typów zgłosi błąd, należy dodać adnotacje dla typów pośrednich:

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## Zobacz też {#see-also}

- **[Typy](/pl/docs/language/types)** — gramatyka typów.
- **[Protokoły](/pl/docs/language/protocols)** — typy stowarzyszone, GAT.
- **[Typy zależne](/pl/docs/language/dependent-types)** — Σ / Π / ścieżka.
- **[Typy zdolności (capability)](/pl/docs/language/capability-types)** — `T with [...]`.
- **[Typy uściślające](/pl/docs/language/refinement-types)** — uściślenia na parametrach.
