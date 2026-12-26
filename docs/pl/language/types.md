---
sidebar_position: 3
title: "Typy"
description: "Zunifikowany system typów Verum — typy prymitywne, rekordy, typy sumaryczne, krotki, tablice, wycinki, funkcje, generyki, typy uściślające, typy zależne oraz typy z uprawnieniami."
locale: "pl"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/pl/docs/language/types"
---

# Typy {#types}

Verum ma jedną formę definicji typu: `type Name is ...;`. To, co następuje
po `is`, decyduje o rodzaju definiowanego typu — rekordzie, typie
sumarycznym, nowym typie (newtype), aliasie typu, typie uściślającym,
parze zależnej albo protokole:

```verum
type Point is { x: Float, y: Float };                     // rekord
type Shape is Circle { radius: Float } | Point;           // typ sumaryczny
type UserId is (Int);                                     // newtype
type NonEmptyText is Text { self.len() > 0 };             // typ uściślający
type Show is protocol { fn show(&self) -> Text; };        // protokół
```

Wszystkie semantyczne typy kolekcji i napisów używają nazw oddających
intencję — `List<T>`, `Map<K, V>`, `Set<T>`, `Text`, `Maybe<T>`,
`Result<T, E>` oraz `Heap<T>` — zamiast nazw zależnych od konkretnej
implementacji.

## Typy prymitywne {#primitives}

| Typ | Opis |
|-----|------|
| `Bool` | `true` lub `false` (1 bajt) |
| `Int` | kanoniczna 64-bitowa liczba całkowita ze znakiem |
| `Int8`, `Int16`, `Int32`, `Int64`, `Int128` | liczby całkowite ze znakiem o określonym rozmiarze |
| `UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128` | liczby całkowite bez znaku o określonym rozmiarze |
| `ISize`, `USize` | liczby całkowite o rozmiarze wskaźnika platformy |
| `Float` / `Float64` | kanoniczna 64-bitowa liczba zmiennoprzecinkowa IEEE 754 |
| `Float32` | 32-bitowa liczba zmiennoprzecinkowa IEEE 754 (zobacz uwagę o Poziomie 0 poniżej) |
| `Char` | wartość skalarna Unicode (4 bajty, U+0000..U+10FFFF) |
| `Text` | napis UTF-8 (w `core.text`) |
| `Byte` | alias dla `UInt8` |
| `()` | typ jednostkowy (0 bajtów) |
| `!` / `Never` | typ pusty (niezamieszkały typ dolny) |
| `unknown` | typ górny (musi zostać zawężony przed użyciem) |

:::warning{title="`Float32` nie zawęża precyzji na Poziomie 0"}
W interpreterze VBC Poziomu 0 wartość `Float32` przechowuje wzorzec
bitowy `f64` i przekazuje wywołania do metod `Float`:

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (kodowanie f64; f32 to 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1, niereprezentowalne w f32
print(f"{y}");                  // 16777217 (prawdziwe f32 zaokrągla do 16777216)

let small: Float32 = 1e-40;     // subnormalna jako f32
print(f"{small.is_normal()}");  // true (ewaluowane w zakresie f64)
```

Adnotacja `Float32` jest sprawdzana przez system typów, ale Poziom 0
zachowuje 64-bitową reprezentację w czasie wykonania. Każda metoda
`Float32`, której wynik zależy od szerokości bitowej (`to_bits`,
`from_bits`, `is_normal`, `is_subnormal` oraz granice zaokrągleń), jest
ewaluowana z 64-bitową precyzją w interpreterze, natomiast sprawdzenia
niezależne od szerokości (`is_finite`, `is_nan`) dają zgodne wyniki dla
obu szerokości.
:::

## Typ pusty {#empty-type}

Typ `!` nie ma żadnych wartości. Wyrażenie rozbieżne może zostać użyte
w dowolnym miejscu, w którym oczekiwany jest dowolny typ wyniku; nie
czyni to typu `!` równym temu typowi. Ani `()`, ani wartość `unknown`,
ani literał rekordu nie mogą go skonstruować. Aliasy zachowują tę regułę,
natomiast pisownia niepowiązanego typu nominalnego nie daje żadnego
szczególnego zachowania.

`core.math.logic.Void` jest aliasem dla `!`. Jego rekord `Proof<P>`
przechowuje rzeczywistą wartość `P` jako swojego świadka; dowolna liczba
całkowita nie dowodzi dowolnego zdania.

## Rekordy (typy produktowe) {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

Literały rekordów:

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

Literał rekordu musi jawnie wymienić **każde** pole deklarowane przez typ:

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

Reguła ta obowiązuje wszędzie tam, gdzie pojawia się literał rekordu,
niezależnie od zapisu jego nagłówka — `Point { … }`, `Self { … }`
wewnątrz bloku `implement`, wiązania `let` z adnotacją czy wyrażenia
zwracanego przez funkcję.

Aktualizacja rekordu wypełnia pozostałe pola z wartości bazowej i jest
jedyną formą, która może wymienić podzbiór pól:

```verum
let p2 = Point { x: 3.0, ..p };    // kopiuje y z p
```

### Widoczność pól {#field-visibility}

Eksportowanie rekordu pozostawia nieoznaczone pola prywatnymi dla modułu,
w którym zostały zadeklarowane. Oznacz pole jako `public`, aby umożliwić
bezpośredni dostęp z innych modułów. Zamiast tego publiczny konstruktor
wytwórczy i akcesory mogą zapewniać kontrolowany dostęp. Powyższe
przykłady używają pól w module ich deklaracji.

Odczyt, zapis lub wskazanie pola we wzorcu wymaga dostępu do tego pola.
Konstrukcja wymaga dostępu do każdego pola, w tym pól dostarczonych
przez `..base` lub wartość domyślną. Możesz przekazać lub zapożyczyć
wartość typu nazwanego bez dostępu do jego pól prywatnych.

Konwersja do zamkniętego rekordu strukturalnego nie może ujawnić pól
prywatnych. Konwersja z powrotem do typu nazwanego wymaga uprawnień do
jego konstruowania, nawet jeśli pola mają identyczne nazwy i typy.

### Polimorfizm wierszy {#row-polymorphism}

Typy rekordowe mogą być *rozszerzalne* — określ znane pola, a resztę
pozostaw otwartą za pomocą końcowej zmiennej wiersza. Funkcje
polimorficzne względem wierszy działają z dowolnym rekordem, który
posiada co najmniej wymienione pola:

```verum
// Akceptuje dowolny rekord z polem `x: Int`, niezależnie od tego,
// co jeszcze zawiera. Zmienna wiersza `r` przechwytuje pozostałe pola.
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r unifikuje się z { y: Int }
get_x(p3d);  // OK — r unifikuje się z { y: Int, z: Int }
```

Wiele znanych pól oraz zmienna wiersza:

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

Zagnieżdżony polimorfizm wierszy — każdy wewnętrzny rekord może nieść
własną zmienną wiersza:

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

Rekord zamknięty — bez zmiennej wiersza — wymaga dokładnego dopasowania
zbioru pól; kod polimorficzny względem wierszy jest z założenia ściśle
bardziej permisywny. Zauważ, że forma otwarta obecnie *parsuje się* bez
egzekwowania ograniczenia obecności pól: rekord bez nazwanych pól nie
jest jeszcze odrzucany. Zobacz **[Polimorfizm wierszy](/pl/docs/language/row-polymorphism)**,
aby poznać aktualny status.

## Typy sumaryczne (warianty) {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

Warianty bez ładunku, z polami nazwanymi lub z ładunkami krotkowymi są
obsługiwane w tej samej deklaracji.

Nazwane pola wariantów mają własną widoczność. Eksportowanie typu
sumarycznego nie eksportuje jego pól prywatnych. Poza modułem deklaracji
konstrukcja wymaga dostępu do każdego pola w wybranym ładunku. Wzorce
mogą wiązać widoczne pola i pomijać resztę przez `..`; jawne nazwanie
pola prywatnego jest odrzucane nawet przy użyciu `_`. Przemianowane
importy oraz aliasy typów zachowują widoczność pól oryginalnej
deklaracji.

Konstruktor z ładunkiem krotkowym kopiuje nieograniczoną wartość
odczytaną z nazwanego miejsca lub jawnej dereferencji. Lokalna wartość
afiniczna lub liniowa przenosi swoją własność do ładunku. Ładunek
referencyjny zachowuje swój typ referencji i wskazuje na oryginalną
wartość. Świeżo obliczona wartość staje się bezpośrednio ładunkiem.

Wyjście natywne nadal ma ograniczenie dla ładunków rekordowych
konstruowanych z jawnej dereferencji: w przypadku `Choice.Value(*borrowed)`
późniejsza mutacja oryginalnego rekordu może zmienić ładunek.

Konstruktory znajdują się w przestrzeni nazw pod nazwą typu:

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

Konstruktor zachowuje swój deklarujący typ sumaryczny oraz argumenty
typów. Na przykład `Color.Red` ma typ `Color`; ograniczenia protokołów
są sprawdzane względem tego zadeklarowanego typu. Konstruowanie
zadeklarowanego przypadku lub rekordu krotkowego może alokować pamięć
i zakończyć się błędem, ale nie wywołuje wywołania zwrotnego użytkownika
ani nie odwołuje się do stanu zewnętrznego, więc jest dozwolone w `pure fn`.
Wywołania obliczające ładunek zachowują własne własności obliczeniowe;
opakowanie wywołania asynchronicznego lub nieczystego w konstruktor nie
czyni tego wywołania czystym. Funkcja przesłaniająca nazwę konstruktora
zachowuje własny kontrakt funkcji.

Odrębne deklaracje typów sumarycznych pozostają różnymi typami nawet
wtedy, gdy ich przypadki i ładunki pokrywają się lub gdy jedna deklaracja
zawiera wszystkie przypadki drugiej. Konwertuj między nimi, jawnie
konstruując przypadki docelowe. Przezroczysty [alias](#type-aliases)
zachowuje oryginalną deklarację; inspekcja jego przypadków za pomocą
dopasowania wzorców nie zmienia tej tożsamości.

## Krotki {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

Końcowy przecinek tworzy jednoelementową krotkę zarówno w wartości
`(42,)`, jak i w typie `(Int,)`. Same nawiasy grupują ujęte w nie
wyrażenie lub typ.

Składowa krotki może nazywać wartość używaną do typowania późniejszej
składowej. W `(key: Int, C.at(key))` czysta metoda `C.at` wybiera typ
drugiej składowej. Para `p` ma `p.1: C.at(p.0)`. Destrukturyzacja obu
składowych razem zachowuje tę zależność. Połączenie pierwszej składowej
jednej pary z drugą składową innej wymaga dowodu, że ich indeksy są
zgodne.

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

Zapis do `p.0` lub jego mutowalne zapożyczenie unieważniłoby `p.1`.
Zastąp całą parę, gdy jej stary ładunek może zostać odrzucony. Surowe
uściślenie, takie jak `(key: Int, Int where |value| value == key)`,
otrzymuje komunikat diagnostyczny; użyj sprawdzonej rodziny typów, aby
wyrazić zależność od wcześniejszej wartości.

Wybranie pola afinicznego ze świeżo zwróconej krotki przenosi to pole
i usuwa (drop) jego rodzeństwo. Na przykład `let sender = oneshot<Int>().0;`
zachowuje nadawcę; odrzucony odbiorca zamyka kanał przed następną
instrukcją, a wywołanie `sender.send(73)` zwraca wtedy `Result.Err(73)`.

Deklaracja taka jak `type Position is (Int, Int);` wprowadza nazwany
rekord krotkowy. Skonstruuj go za pomocą `Position(12, 5)`. Wyrażenie
`(12, 5)` ma typ anonimowy `(Int, Int)`. Obie formy obsługują wzorce
pozycyjne. We wzorcu takim jak `(first, .., last)` ostatnie wiązanie
wybiera ostatnie zadeklarowane pole, również wtedy, gdy produkt jest
zagnieżdżony wewnątrz przypadku sumarycznego.

## Tablice i wycinki {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // tablica o stałym rozmiarze
let zeros: [Int; 10] = [0; 10];                // powtórzony element
let ys: &[Int]       = &xs[..];                // wycinek (referencja niosąca długość)
```

`[T; N]` jest typem **o stałym rozmiarze**: `N` jest jego częścią, więc
`xs.len()` jest stałą czasu kompilacji i nie może się zmienić w ramach
wiązania.

Tablica o stałym rozmiarze może wywoływać metody zadeklarowane na
wycinkach. Na przykład `mac.finalize().to_list()` ewaluuje skrót
w tablicy o stałym rozmiarze jednokrotnie i kopiuje jego bajty do listy.
Współdzielony odbiorca może odczytywać oryginalną tablicę; mutowalna
metoda wycinka wymaga zapisywalnej tablicy lub świeżej wartości
tablicowej.

Parametr typu `[T; _]` pozostawia długość nieokreśloną, zachowując
jednocześnie typ elementu `T`. Przy `pairs: &[(Int, Bool); _]` pętla
`for pair in pairs` odczytuje `Int` z `pair.0` oraz `Bool` z `pair.1`.

Referencja do tablicy **rozmiarowo redukuje się (unsizes) do wycinka**.
Wszystkie trzy poniższe zapisy dają referencję do wycinka niosącą
długość, więc funkcja przyjmująca `&[T]` akceptuje tablicę bezpośrednio:

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // goła referencja — redukuje się do długości 5
total(&xs[..]);     // jawny podwycinek całego zakresu — długość 5
total(&xs[1..3]);   // węższe okno — długość 2
```

Zakres na tablicy, wycinku lub `List<T>` zapożycza swoje elementy.
Zarówno `xs[1..3]`, jak i `&xs[1..3]` dają współdzielone `&[T]` nad tymi
samymi dwoma elementami. Gdy `xs` jest zapisywalne, `&mut xs[1..3]`
pozwala na aktualizację tych elementów. Widok zapożycza swoją pamięć
bazową na czas swojego istnienia.

Zapis przez mutowalny wycinek aktualizuje tablicę wywołującego:

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys to teraz [0, 10, 20, 30]
```

### Zwracanie tablicy jako listy {#returning-an-array-as-a-list}

Dla funkcji lub domknięcia z zadeklarowanym wynikiem `List<T>`
bezpośrednio zwrócona upakowana tablica numeryczna może zostać
skopiowana do nowej listy. Zwrot alokuje pamięć listy i kopiuje każdy
element, dzięki czemu wywołujący może powiększać wynik za pomocą `push`.
Pusta tablica daje pustą listę, którą również można powiększać.
Kopiowanie zajmuje czas proporcjonalny do liczby elementów.

Konwersja ta używa kanonicznej deklaracji `List` oraz jej obsługiwanej
operacji konstrukcji. Sama podobnie nazwana deklaracja typu
użytkownika, pasujące argumenty generyczne ani sam znacznik
`ArrayCoercible` nie uprawniają do niej.

Obsługa ta obejmuje jawne instrukcje `return` oraz wyrażenia końcowe dla
lokalnie konstruowanych tablic bajtów, liczb całkowitych i liczb
zmiennoprzecinkowych. Kompilator musi być w stanie prześledzić
konstrukcję tablicy i bezpośrednie przeniesienia wartości do zwrotu,
włącznie z przejściem przez proste bloki zagnieżdżone. Domknięcie używa
własnego zadeklarowanego typu wyniku.

Automatyczna konwersja nie zachodzi dla dowolnych parametrów
tablicowych, wyników z innych wywołań funkcji ani wartości wybieranych
przez rozgałęzienia i pętle. Sama adnotacja typu tablicowego nie
ustanawia tej konwersji. Zwrócenie istniejącej listy zachowuje pamięć
listy; zadeklarowanie typu listy dla argumentu, pola rekordu czy zmiennej
lokalnej nie włącza takiej samej konwersji przy zwrocie w tym innym
miejscu.

### Bufory bajtów i FFI {#byte-buffers-and-ffi}

Jawnie otypowany literał tablicy bajtów tworzy upakowany bufor
zawierający `N` ciągłych bajtów. Nieadnotowane `[0; N]` używa ogólnej
pamięci listy. Samo opatrzenie wartości zwracanej przez wywołanie
adnotacją `[Byte; N]` nie kopiuje tej wartości do ciągłego bufora
bajtów. Surowy dostęp do bajtów musi przestrzegać
**[kontraktu buforów bajtów FFI](/pl/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**
dla faktycznej konstrukcji bufora i docelowego zaplecza.

```verum
let mut buf: [Byte; 128] = [0; 128];   // upakowany, ciągły w ABI
let ptr = buf.as_ptr();                 // adresuje buf[0], nie nagłówek
```

Dla powyższego upakowanego bufora `.as_ptr()` oraz `.as_mut_ptr()`
zwracają adres pierwszego elementu, niezależnie od tego, czy są
wywołane na buforze czy na podwycinku. Arytmetyka indeksowania jest
zachowana: wskaźnik `&buf[1..]` wskazuje dokładnie jeden bajt za
wskaźnikiem `&buf[..]`.

## Typy funkcyjne {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

**Typy** funkcyjne obejmują:

- opcjonalny znacznik `async` lub `pure`,
- typy parametrów (opcjonalnie nazwane dla sygnatur zależnych),
- typ zwracany,
- opcjonalną klauzulę kontekstu `using [...]`,
- kwantyfikację uniwersalną rzędu 2 dla typów wyższego rzędu:
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>` (wywołujący *nie* wybiera
  `R` — funkcja musi działać dla każdego `R`).

Wynikiem `async fn(A) -> B` jest `B`: wywołanie takiej funkcji nie
konstruuje niejawnego obiektu future. Synchroniczny obiekt wywoływalny
może spełniać parametr wywoływalny asynchroniczny; sytuacja odwrotna
wymaga wykazania kontraktu synchronicznego. Żadna z tych adnotacji nie
gwarantuje czystości. `using [...]` opisuje zależności kontekstowe
czasu wykonania, niezależnie od wywnioskowanych własności
obliczeniowych. Typowane granice błędów należą do deklaracji funkcji;
`throws(E)` nie jest składnią typu wywoływalnego.

## Aliasy typów {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

Aliasy są przezroczyste — kompilator traktuje `UserId` oraz leżący
u jego podstaw uściślony typ `Int` jako ten sam typ podczas unifikacji.

Statyczne wywołanie przez alias typu zachowuje typy parametrów oraz
własności obliczeniowe wybranej metody. Synchroniczne wywołanie zwrotne
może wywołać tę samą metodę synchroniczną przez dowolny z tych zapisów.
Konstruktor ładunku osiągnięty przez alias również sprawdza obliczenia
w swoich argumentach.

Generyczny konstruktor wytwórczy może zwracać rekord przechowujący
wywołanie zwrotne. Na przykład `Rule<Int>.new(even)` może zapisać
nazwaną funkcję `even` w `Rule<Int>`. Konstruktor wytwórczy
przechowujący zapożyczony argument przenosi także jego czas życia do
zwracanego rekordu.

Zakres języka obejmuje niskopoziomowe aliasy `Epoch` (`Int`), `u32`
(`UInt32`) oraz `RawPtr` (`*mut Int`). Zadeklarowane parametry typów,
lokalne deklaracje typów oraz jawnie załadowane przez `mount` typy mogą
przesłaniać te nazwy. Kwalifikowane deklaracje archiwów zachowują swojego
właściciela zamiast zastępować alias języka przez pasującą krótką nazwę.

Reprezentacja surowego wskaźnika w ABI VBC jest nieprzezroczysta. Sam
jego układ nie ustanawia własności ani typowanego świadka
kopiowania/niszczenia. Metadane pól źródłowych zachowują typ semantyczny
tylko wtedy, gdy każda składowa ma zadeklarowaną reprezentację; zobacz
`crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`.

:::note{title="Najwyższy poziom `is` a `=` dla typów powiązanych"}
Definicje typów najwyższego poziomu zawsze używają `is`, nigdy `=`.
Forma `=` jest zarezerwowana dla **wiązań typów powiązanych wewnątrz
bloków `implement` oraz `protocol`** (na przykład
`type Item = WatchEvent<T>;` wewnątrz `implement Iterator for Watch { … }`).
Pełne reguły znajdziesz w dokumentacji
[Referencja gramatyki — Definicje typów](/pl/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax).
:::

## Nowe typy (newtype) {#newtypes}

Nowy typ (newtype) jest odrębnym typem nominalnym nad pojedynczym
ładunkiem:

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// `Celsius(100.0)` NIE może zostać przypisane do `Fahrenheit` bez konwersji.
```

Nowe typy używają reprezentacji wykonawczej swojego ładunku. Kopie
wartości i czyszczenie strukturalne podlegają regułom własności
zadeklarowanym dla ładunku; ładunek afiniczny lub liniowy nie staje się
kopiowalny. Zobacz **[kopiowanie posiadanych wartości](/pl/docs/language/references#copying-owned-values)**.

Typowane niszczenie obecnie odrzuca jawną implementację `Drop` na
przezroczystym nowym typie, zamiast omijać zadeklarowany destruktor przez
ciche usunięcie samego ładunku.

## Typ jednostkowy {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

Zwykły nazwany typ jednostkowy ma rozmiar i krok (stride) równe zero
oraz wyrównanie równe jednemu bajtowi. Generyczny typ jednostkowy ma
taki sam układ dla każdego argumentu typu.

## Typy egzystencjalne (nieprzezroczyste) {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

Wywołujący widzi *pewien* typ implementujący `Iterator<Item = Int>` bez
ujawniania konkretnego typu w sygnaturze.

## Obiekty dynamiczne (protokołów) {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` to niedopasowany rozmiarowo (unsized) obiekt protokołu polimorficzny w
czasie wykonania, dlatego niejednorodne kolekcje przechowują opakowane uchwyty
posiadające (`Heap<dyn P>`) lub pożyczone referencje (`&dyn P`) zamiast
nieopakowanych wartości. `List<T>` konstruuje się bezpośrednio z literału
tablicowego `[a, b, c]` — bez potrzeby stosowania makra kolekcji. Zobacz
**[Protokoły](/pl/docs/language/protocols)**, aby dowiedzieć się, kiedy
preferować statyczne ograniczenie generyczne zamiast `dyn`.

## Generyki {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

Ograniczenia zapisuje się za pomocą `:` i łączy za pomocą `+`.
Ograniczenia negatywne używają `!`:

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

Zobacz **[Generyki](/pl/docs/language/generics)**, aby poznać pełną
składnię parametrów typów.

## Typy uściślające (zapowiedź) {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

Omówione w rozdziale **[Typy uściślające](/pl/docs/language/refinement-types)**.

## Typy zależne (zapowiedź) {#dependent-types-preview}

```verum
// Typ sigma — wektor indeksowany długością
type SizedVec is n: Int, data: [Int; n];

// Konstruktor typu ścieżki (kubiczna HoTT): ścieżki od `a` do `b` w `A`
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

Omówione w rozdziale **[Typy zależne](/pl/docs/language/dependent-types)**.

## Klauzule where {#where-clauses}

Uściślenia wartości mogą być również zapisywane po klauzuli `where`,
gdy poprawia to czytelność:

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## Typy afiniczne {#affine-types}

Zwykłe typy Verum są nieograniczone (kopiowane przez wartość). Poprzedź
definicję typu słowem `affine` (co najwyżej raz: tylko przenoszenie,
może zostać usunięty) lub `linear` (dokładnie raz: musi zostać jawnie
skonsumowany), gdy modelujesz wyłączny zasób:

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

Zobacz **[Liniowość](/pl/docs/language/linearity)** oraz
**[Model pamięci](/pl/docs/language/memory-model)**.

## Typy ograniczone uprawnieniami {#capability-restricted-types}

Typ ograniczony uprawnieniami (`T with [...]`) zawęża w czasie
kompilacji zbiór metod, które mogą zostać wywołane na wartości:

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

Wbudowany słownik uprawnień obejmuje `Read`, `Write`, `ReadWrite`,
`Admin`, `Transaction`, `Network`, `FileSystem`, `Query`, `Execute`,
`Logging`, `Metrics`, `Config`, `Cache` oraz `Auth`, a dowolny
identyfikator może zdefiniować własne uprawnienie.

Osłabianie uprawnień jest **monotonicznie zawężające**:
`Database with [Read, Write]` jest podtypem `Database with [Read]`,
więc przekazanie bogatszego uchwytu tam, gdzie oczekiwany jest węższy
zbiór, powodzi się automatycznie, podczas gdy rozszerzanie uprawnień
jest odrzucane w czasie kompilacji. Typy ograniczone uprawnieniami
komponują się również bezpośrednio z klauzulami `using [...]` (na
przykład `using [Database with [Read], Logger]`).

Zobacz **[Typy z uprawnieniami](/pl/docs/language/capability-types)**,
aby poznać pełne reguły na poziomie typów, oraz
**[Wnętrze CBGR → Bity uprawnień](/pl/docs/architecture/cbgr-internals#capability-bits)**,
aby poznać 8-bitową maskę uprawnień czasu wykonania przenoszoną na
referencjach CBGR.
