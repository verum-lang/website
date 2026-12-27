---
sidebar_position: 8
title: Funkcje
description: "Dokumentacja Verum: Funkcje."
locale: "pl"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/pl/docs/language/functions"
---

# Funkcje {#functions}

## Szybki start {#quick-start}

Połącz `pure fn`, parametr funkcji wyższego rzędu (`fn(Int) -> Int`) oraz
aktualizację parametru `&mut` w jednym uruchamialnym przykładzie:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Budowa funkcji {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

Od zewnątrz do wewnątrz:

- `public` — widoczność; akceptowane jest również `pub`.
- `async` — zezwala na operacje asynchroniczne; wywołanie wykonuje się zachłannie (eagerly) i zwraca zadeklarowany wynik.
- `fn` — deklaracja funkcji.
- `callback: async fn(&mut Int) -> Int` — parametr wywoływalny z jawnym kontraktem asynchronicznym.
- `counter: &mut Int` — parametr będący referencją mutowalną.
- `-> Int` — typ wyniku, bez niejawnego opakowania w future.
- `{ ... }` — ciało funkcji; jego ostatnie wyrażenie dostarcza wynik.

Parametry generyczne, wymagania kontekstowe `using [...]`, typowane granice błędów
oraz warunki wstępne lub końcowe są osobnymi składnikami sygnatury. Konteksty
dostarczają zależności czasu wykonania; własności obliczeniowe opisują operacje
wywnioskowane z ciała funkcji. Adnotacja typu wywoływalnego nie dowodzi czystości.
Zobacz [wstrzykiwanie kontekstu](./context-system.md),
[obsługę błędów](./error-handling.md) oraz
[asynchroniczność i współbieżność](./async-concurrency.md).

## Modyfikatory funkcji {#function-modifiers}

Widoczność poprzedza modyfikatory funkcji (`visibility` oraz
`function_modifiers` są osobnymi produkcjami w `verum.ebnf`). Formy
widoczności to `public` (lub skrót `pub`), `public(cog)`, `public(super)`,
`public(in path)`, `internal` (obecnie ograniczona do modułu definiującego),
`protected` oraz `private` (domyślna po pominięciu).

Kolejność ma znaczenie dla `function_modifiers`:

| Modyfikator | Znaczenie | Implikuje |
|-------------|-----------|-----------|
| `pure` | żąda sprawdzenia wywnioskowanych własności obliczeniowych | brak rozwijania klauzuli kontekstu; zobacz ograniczenia poniżej |
| `meta` / `meta(N)` | wykonywalna w czasie kompilacji na etapie N | `pure`; może używać `using` wyłącznie dla metakontekstów |
| `async` | wykonuje się zachłannie i zwraca zadeklarowany wynik | użyj `spawn` dla osobnego zadania; jawne obiekty future mają własny kontrakt odpytywania (polling) |
| `cofix` | punkt stały koindukcyjny (korekursywny) | musi przejść sprawdzanie produktywności |
| `unsafe` | może wykonywać niesprawdzane operacje | wywołujący wymagają bloku `unsafe { ... }` |

Modyfikatory i wymagania kontekstowe wyrażają różne kontrakty. W szczególności
`async` nie wymaga czystości, a `using [...]` deklaruje zależności czasu wykonania,
a nie zbiór własności obliczeniowych.

### Szablon kolejności elementów sygnatury {#signature-order-template}

Każda sygnatura funkcji w języku Verum zachowuje jedną kanoniczną kolejność klauzul (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. attributes
public                                          // 2. visibility (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modifiers (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. runtime DI contexts
    where T: Display                            // 6. generic bounds
    requires items.len() > 0                    // 7. preconditions
    ensures result >= 0                         // 8. postconditions
{
    items.len()
}
```

### Czystość i własności obliczeniowe {#purity-and-computational-properties}

`pure fn` sprawdza wymagania obliczeniowe swojego ciała oraz wywoływanych przez nie
obiektów wywoływalnych. Jego reguła własności wyklucza `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI` oraz `Spawns`. Dopuszcza natomiast
`Fallible`, `Divergent` i `Allocates`: czystość nie dowodzi zakończenia obliczeń
ani braku błędów. Nie wszystkie warianty własności specyficznych dla zasobów są
objęte tą regułą wykluczenia; zobacz
[implementację wymagań własności](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

Czysta funkcja może aktualizować pole rekordu, którego jest właścicielem. Przypisanie
do tego samego pola przez referencję mutowalną zmienia rekord wywołującego i wnosi
własność `Mutates`. Niejawny dostęp do pola przez `DerefMut` podlega tej samej
regule. Odczyt pola zachowuje ograniczenie czystości.

Wyrażenia domyślnych wartości argumentów oraz klauzule `requires`/`ensures` również
wpływają na sprawdzane ograniczenie funkcji. Nieznane operacje w tych wyrażeniach
pozostają nieznane przez opakowania przekazujące (forwarding wrappers).

Funkcja rekurencyjna może spełnić wymaganie synchronicznego wywołania zwrotnego,
gdy kompilator jest w stanie prześledzić każde osiągalne wywołanie i wykluczyć
zawieszenie. Dotyczy to również funkcji wzajemnie rekurencyjnych w różnych
modułach. Osiągalne wywołanie asynchroniczne lub nierozwiązane pozostawia ograniczenie
otwartym. Synchroniczna funkcja rekurencyjna nadal może wykonywać się w nieskończoność.

Wymagania wywołania wynikają z typu wybranego obiektu wywoływalnego. Znany ślad
ciała funkcji lub zadeklarowane ograniczenie mogą ustalić wymaganą własność;
brak informacji nie może ustalić czystości. W szczególności ani samo `fn(A) -> B`,
ani samo `async fn(A) -> B` nie obiecuje czystego wywołania zwrotnego.

Parametr typu `pure fn(A) -> B` wymaga synchronicznego wywołania zwrotnego,
którego operacje spełniają ograniczenie czystości. To samo ograniczenie dotyczy
lokalnie kwantyfikowanego wywołania zwrotnego, takiego jak `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Wywołanie pożyczonej czystej funkcji sprawdza samo jej wywołanie. Przejęcie własności
wymaga dodatkowo uwzględnienia czyszczenia jej przechwyceń. W indeksie typu
bezkontekstowe czyste wywołanie zwrotne zastosowane do stabilnych argumentów wejściowych
zachowuje tożsamość wywołania zwrotnego oraz kolejność jego argumentów. Na przykład
mając `p: C.at(f(x))`, zwrócenie `p` jako `C.at(g(x))` wymaga dowodu na to, że
wartości indeksów są zgodne.

Domknięcie lub nazwana funkcja mogą spełnić parametr synchronicznego wywołania
zwrotnego, gdy ich konkretne metody źródłowe wywołują inne operacje synchroniczne.
Gdy ciało iteruje po wartości posiadanej na własność, sprawdzający podąża za
wybranymi metodami `into_iter` i `next` oraz sprawdza czyszczenie kursora i jego
elementów. Funkcja lub domknięcie zwalnia przy powrocie parametry przekazywane przez
wartość, których nadal jest właścicielem. Zwrócenie całego parametru przekazuje
własność wywołującemu. Wywołanie zwrotne może przekazać jedyne pola dwóch rekordów
afinicznych do funkcji synchronicznej. Na przykład w `sink(left.take(), right.take())`
każde `take` konsumuje swój rekord i zwraca jego pole. Jeśli rekord ma własny
destruktor albo wczesny powrót pozostawia go nieskonsumowanym, jego czyszczenie
nadal wlicza się do ograniczenia wywołania zwrotnego.
Konstruktor rekordu przechowujący kopię wywołania zwrotnego utrzymuje przy życiu jego
przechwycenia w zwracanym rekordzie. Rekord wejściowy z własnym `Drop` nadal może
uruchomić ten destruktor, gdy oryginalna kopia opuszcza zakres. Nieznana operacja
na którejkolwiek z tych ścieżek pozostawia ograniczenie wywołania zwrotnego otwartym.
Na przykład wywołanie zwrotne może parsować `Text` za pomocą `parse_int()`,
przekształcić wartość sukcesu za pomocą `Result.map` oraz przekształcić błąd
za pomocą `Result.map_err`. Oba przekształcenia muszą spełniać zadeklarowane
synchroniczne typy wywołań zwrotnych. Przekazanie przekształcenia asynchronicznego
kończy się błędem w miejscu wywołania, które go wymaga.

Ta sama reguła dotyczy `@intrinsic(...)`: sprawdzenie jego operandów nie ustala
własności obliczeniowych operacji. Bez znanego kontraktu operacji sprawdzający
zachowuje nieograniczony ślad i odmawia użycia go jako dowodu czystości. Operacje
obniżane do stałych uzyskują swój czysty kontrakt z kanonicznego rejestru VBC; nie
nadaje to czystości operacjom czasu wykonania ani ich argumentom. Sprawdzane
dodawanie, odejmowanie, mnożenie oraz dzielenie ze znakiem na skalarach mają
ograniczenie konstrukcji wartości: mogą zaalokować swój wynik `Maybe` i nie powiodą
się przy braku pamięci, ale nie wywołują kodu użytkownika ani nie sięgają do stanu
zewnętrznego. Przepełnienie arytmetyczne jest reprezentowane przez `Maybe.None`.
To ograniczenie dotyczy również wybranych konstruktorów danych, niezależnie od
wymagań ich argumentów. Instrukcje wykluczone przez predykaty `@cfg` celu kompilacji
nie wnoszą żadnych własności.

Deklaracja funkcji wewnętrznej (intrinsic) bez ciała dziedziczy wyłącznie ograniczenie
ustalone przez jej wybrane obniżenie VBC, również poprzez zaimportowane aliasy.
Adnotacja funkcji wewnętrznej na ciele źródłowym nie zastępuje sprawdzenia tego ciała.
Ograniczenie synchroniczne wyklucza zawieszenie; nie dowodzi czystości ani nie znosi
wymagań wyrażeń argumentów. Operacje niesklasyfikowane pozostają nieograniczone.

Długość bajtowa i widoki bajtowe `Text`, długość wycinka oraz wbudowane widoki
wskaźnikowe wycinków/tablic mają ograniczenie konstrukcji wartości. Czytają one
dostarczone wejście i mogą alokować lub zawieść; obliczenia ich operandów zachowują
własne wymagania.

Opakowanie wyłącznie referencyjne może zachować ograniczenie funkcji wewnętrznej
zanim jego pełne ciało zostanie sprawdzone, jeśli bezpośrednio przekazuje zadeklarowane
parametry do wybranej operacji. Parametry generyczne muszą należeć do deklaracji,
typy argumentów muszą zgadzać się co do joty, a każda konwersja skalarna musi przejść
zwykłe sprawdzanie rzutowania. Dodatkowa praca wykonywalna, ukryte wejścia lub
niedowiedziona konwersja nie dziedziczą tego dowodu.

Po sprawdzeniu ciała metody jej wywnioskowane ograniczenie pozostaje przypisane do
tej metody zarówno dla wywołań bezpośrednich, jak i przy użyciu jako wartość funkcyjna.
Inna metoda o tej samej nazwie nie może dostarczyć tego dowodu.

Gdy pole rekordu i metoda instancji mają tę samą nazwę, wyrażenie składowe odczytuje
pole. W przeciwnym razie wybrana metoda, taka jak `counter.read`, zachowuje konkretny
typ odbiorcy, gdy staje się obiektem wywoływalnym. Nadal obowiązują jej zwykłe parametry,
wynik i ograniczenie asynchroniczne. Na przykład metoda `async fn read(&self, n: Int) -> Int`
może zostać zapisana jako `async fn(Int) -> Int`. Konsument wymagający `fn(Int) -> Int`
ją odrzuca. Zaimportowana sygnatura `pure fn` dostarcza ograniczenie synchroniczne nawet
wtedy, gdy ciało jej implementacji jest niedostępne.

Wywnioskowane informacje o własnościach mogą być niedostępne dla wywołań w przód
i zaimportowanych deklaracji. Wywołanie bez wystarczającego dowodu może więc zostać
odrzucone wewnątrz funkcji czystej nawet wtedy, gdy jego implementacja jest czysta.
Nie ma ogólnej gwarancji wnioskowania własności niezależnego od kolejności deklaracji
ani pełnego przenoszenia własności przez skompilowane biblioteki.

Wymagania kontekstowe są odrębne. `using [C]` deklaruje zależność czasu wykonania
i jest niedozwolone w funkcji czystej. `using [!C]` nie jest adnotacją czystości,
a wykluczenie użycia kontekstu z ciała funkcji nie jest w pełni egzekwowane. Własności
obliczeniowe takie jak IO nie są niejawnie dostępnymi deklaracjami kontekstu. Zobacz
[wstrzykiwanie kontekstu](./context-system.md), aby poznać obsługiwane sprawdzenia kontekstów.

## Parametry {#parameters}

Wzorce parametrów, nie tylko nazwy:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

Parametr odbiorcy używa dedykowanych form:

```verum
fn method(&self) { ... }               // pożyczka niemutowalna
fn mutate(&mut self) { ... }           // pożyczka mutowalna
fn consume(self) { ... }               // przez wartość
fn read_checked(&checked self) { ... } // pożyczka udowodniona jako bezpieczna
```


W bezpiecznej funkcji synchronicznej atrybut `@noescape` na nazwanym parametrze
`&T` lub `&mut T` ogranicza pożyczkę do czasu trwania wywołania. Implementacja może
odczytywać obiekt wskazywany oraz modyfikować go przez referencję mutowalną.
Zwrócenie pożyczki, zapisanie jej w obiekcie przeżywającym wywołanie lub
przechwycenie jej w zwracanym domknięciu stanowi błąd czasu życia. Referencja już
przechowywana wewnątrz obiektu wskazywanego zachowuje własny czas życia przy kopiowaniu.

Domknięcie `move` może posiadać rekord na własność i przekazywać go do funkcji o
ograniczonym zakresie przy każdym wywołaniu. Jeśli ta funkcja kopiuje współdzieloną
referencję z rekordu do swojego wyniku, wynik pożycza oryginalny obiekt wskazywany.
Referencja do własnego pola przechwycenia pozostaje w granicach wywołania.

Ten sam atrybut na `&self` lub `&mut self` ogranicza pożyczkę odbiorcy do wywołania.
Metoda może zwrócić referencję wcześniej zapisaną w odbiorcy, jeśli jej obiekt
wskazywany żyje wystarczająco długo. Pożyczenie własnej pamięci odbiorcy i zwrócenie
tej pożyczki jest błędem czasu życia.
Metoda taka jak `pair.exchange(first, last)` może zwrócić obie poprzednie wartości
i zapisać dwie nowe referencje. Każdy nowy obiekt wskazywany musi pozostać żywy tak
długo, jak długo wywołujący korzysta z odpowiadającej mu zapisanej referencji.

Implementacja protokołu dziedziczy to wymaganie na pozycji odbiorcy lub argumentu,
również wtedy, gdy implementacja używa innej nazwy parametru. Wywołujący mogą
przekazać lokalny bufor zarówno przez generyczne ograniczenie protokołu, jak i przez
dynamicznego odbiorcę protokołu.

### Domyślne wartości parametrów {#default-parameter-values}

Końcowe parametry mogą deklarować wyrażenia wartości domyślnych obliczane za każdym
razem, gdy wywołanie pomija te argumenty:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // oblicza się do 42 przy użyciu seed z modułu deklarującego
}
```

Obliczanie argumentów domyślnych wymusza cztery kontrakty czasu kompilacji:

- **Izolacja zakresu leksykalnego.** Pominięte wyrażenie domyślne oblicza się w
  zakresie leksykalnym modułu, w którym zostało zadeklarowane (rozwiązując stałe,
  funkcje pomocnicze, typy oraz zakres odbiorcy tego modułu). Nigdy nie przechwytuje
  zmiennych lokalnych wywołującego, wiązań modułu wywołującego, wskazówek typu
  zwracanego wywołującego ani wiązań generycznych wywołującego.
- **Odrzucanie cykli i nadmiernej głębokości.** Bezpośrednie i wzajemnie cykliczne
  łańcuchy argumentów domyślnych są odrzucane w czasie kompilacji, a zagnieżdżona
  elaboracja argumentów domyślnych jest ograniczona maksymalnie do głębokości 8.
- **Zadeklarowane nośniki skalarne.** Serializowane domyślne literały są walidowane
  względem zadeklarowanego przez parametr semantycznego nośnika skalarnego, a nie
  wymazanego gniazda wskaźnikowego ABI czy tekstowej wskazówki typu. Aliasy typów
  całkowitych o szerokości wskaźnika (`USize`, `UIntSize`, `usize`, `ISize`, `IntSize`,
  `isize` oraz przezroczyste aliasy nad nimi) zachowują swoją znakowość i pełną
  dziedzinę 64-bitową (`0..=18446744073709551615` dla `USize`;
  `-9223372036854775808..=9223372036854775807` dla `ISize`). Przyrostki literałów
  całkowitych muszą odpowiadać zadeklarowanemu nośnikowi; literały spoza zakresu,
  niezgodne przyrostki oraz domyślne literały skalarne na surowych wskaźnikach lub
  niebezpiecznych referencjach (`*const T`, `*mut T`, `&unsafe T`) są odrzucane.
- **Domyślne wartości importowane z archiwów.** Domyślne literały skalarne
  serializują się w metadanych modułu i są odtwarzane przez granice skompilowanych
  archiwów z pełnym sprawdzaniem nośnika. Nieliterałowe wyrażenia domyślne zależą od
  swojego definiującego zakresu leksykalnego i są odrzucane jawną diagnostyką przy
  pominięciu w wywołaniu funkcji zaimportowanej z archiwum, zamiast kończyć się
  cichym niepowodzeniem lub zgłaszać błąd złej arności.

### Nazwy w typach funkcyjnych {#names-in-function-types}

Nazwane wejście w typie funkcyjnym może występować w kolejnych typach wejściowych oraz
w typie wyniku. Każde wywołanie podstawia swoje argumenty w kolejności, w jakiej
zostały przekazane. Tutaj wynik jest indeksowany dwiema wartościami przekazanymi do `op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

Bezkontekstowa deklaracja `pure fn` może dostarczyć indeks. Na przykład
`difference(left, right)` i `difference(right, left)` wybierają odrębne indeksy.
Alias importu zachowuje tożsamość oryginalnej funkcji.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

Zagnieżdżony typ funkcyjny może używać zewnętrznego wejścia. Wewnętrzne wejście o
tej samej nazwie je przesłania. Nazwa wprowadzona wewnątrz typu uściślającego, takiego
jak `Int where |x| true`, jest lokalna dla jego predykatu.

## Zwracanie wartości {#return}

Ostatnie wyrażenie w ciele jest wartością zwracaną. `return expr;`
jest operatorem sterowania przepływem do wczesnego powrotu.

Pominięta adnotacja typu zwracanego może zostać wywnioskowana z ciała funkcji.
Na granicach publicznych używaj jawnego typu zwracanego; funkcja niezwracająca
żadnej wartości ma typ `()`.

Funkcja generyczna może zwrócić wynik pożyczonej metody wywołanej na parametrze,
którego jest właścicielem. W tym przykładzie kursor zostaje skonsumowany w momencie
powrotu z `take_first`. Wybrana implementacja `next` decyduje o tym, czy jej element
może przeżyć kursor.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

Kursor zwracający liczbę całkowitą może zwrócić ją przez wartość. Kursor kopiujący
współdzieloną referencję z pola może zwracać tę referencję tak długo, jak długo żyje
jej pierwotny cel. Zwrócenie referencji do liczby całkowitej przechowywanej wewnątrz
kursora powoduje błąd `E312`, ponieważ pamięć kursora kończy się w momencie powrotu.
To samo sprawdzenie obowiązuje poprzez funkcję przekazującą oraz przez
zaimportowaną deklarację.

Zadanie robocze (worker) może zachować referencję do danych należących do wywołującego
pomiędzy oczekującymi odpytaniami (pending poll). Na przykład opakowanie może wywołać
`self.work.read(&mut self.clock)` i zwrócić zadanie robocze wywołującemu. Jeśli
wybrana metoda `read` zapisze w zwracanym zadaniu roboczym referencję do zegara
opakowania, wywołanie powoduje błąd `E312`, ponieważ zegar jest niszczony razem z
opakowaniem. To samo sprawdzenie obowiązuje, gdy wywołujący importuje implementację
z archiwum.

Ta sama reguła obowiązuje, gdy funkcja wyjmuje zadanie robocze z mutowalnego gniazda
`Maybe<F>`. Może ona odłożyć zadanie z powrotem przy `Pending` i odczytać wynik z
danych należących do wywołującego przy kolejnym odpytaniu. Zapisanie w zadaniu
roboczym referencji do tymczasowego kontekstu odpytania powoduje błąd `E312` nawet
wtedy, gdy funkcja zwraca wyłącznie wartość logiczną (Boolean).

Metoda statyczna może zwrócić ten sam rodzaj wyniku. Na przykład implementacja
`Source<T>` może deklarować `origin<I: Feed<Item = T>>(input: I) -> T`. Jeśli
wybrana metoda `read` kopiuje istniejącą referencję z `input`, wywołanie
`Source<&Int>.origin(input)` zwraca referencję do pierwotnej liczby całkowitej.
Ta liczba całkowita musi przeżyć wynik. To samo wymaganie obowiązuje, gdy `origin`
przekazuje `input` do generycznej funkcji pomocniczej wywołującej `read`.

Krotka może przenosić wynik metody wraz z pierwotnym argumentem wejściowym. Tutaj
`pair(73)` zwraca `(73, 73)`. Dla rekordu z polem będącym referencją współdzieloną
wybrana metoda `clone` może skopiować istniejącą referencję z pola, gdy jej cel
przeżywa zwracaną parę.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

Zadeklarowany wynik `List<T>` obsługuje kopiowanie bezpośrednio wytworzonych
upakowanych tablic liczbowych do nowej rozszerzalnej listy, z zastrzeżeniem
[ograniczeń zwracania tablicy jako listy](./types.md#returning-an-array-as-a-list).
Dotyczy to własnej granicy powrotu funkcji lub domknięcia.

Propagacja błędów za pomocą `?` używa granicy powrotu najbliższej funkcji lub
domknięcia, chyba że blok `try` w tym samym obiekcie wywoływalnym obsługuje
niepowodzenie. Oczekiwane typy dla pól rekordów, argumentów i zmiennych lokalnych
z adnotacjami nie zastępują typu zwracanego obiektu wywoływalnego. Zobacz
[propagację błędów](/pl/docs/language/error-handling).

## Funkcje generatorowe {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**Generator deklaruje typ, który ZWRACA przez `yield`, a nie typ samego obiektu generatora.**
`fn* fibonacci() -> Int` to funkcja, której wywołujący otrzymują
`Iterator<Item = Int>`; zapis `-> Int` opisuje pojedyncze `yield`. Napisanie
`-> Iterator<Int>` oznaczałoby, że generator zwraca przez `yield` całe iteratory.

- `fn*` — generator synchroniczny; deklaruje `-> T`, wywołujący otrzymują `Iterator<Item = T>`.
- `async fn*` — generator asynchroniczny; deklaruje `-> T`, wywołujący otrzymują
  `AsyncIterator<Item = T>`, co jest równoważne `Stream<T>`.

`grammar/verum.ebnf` określa tę regułę przy produkcji `yield`
(`fn* range(n: Int) -> Int`), a biblioteka standardowa zapisuje ją w ten sam
sposób: `core/shell/command.vr` deklaruje
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, zwracając przez
`yield` po jednym wyniku naraz.

## Niezmienniki pętli i wyrażenia malejące {#loop-invariants-and-decreases}

Pętle wewnątrz funkcji weryfikowanych przyjmują dwie klauzule:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — musi być prawdziwy na wejściu oraz po każdej iteracji.
- `decreases` — dobrze ufundowana miara, która ściśle maleje w każdej iteracji.
  Dowodzi zakończenia pętli (terminacji).

## Kontrakty {#contracts}

### `requires` — warunki wstępne {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Wiele warunków wstępnych można rozdzielić przecinkami w pojedynczej
klauzuli `requires` albo połączyć koniunkcją poprzez powtórzenie słowa
kluczowego `requires` w osobnych wierszach.

### `ensures` — warunki końcowe {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Wiele warunków końcowych można zapisać, rozdzielając je przecinkami w
pojedynczej klauzuli `ensures` albo powtarzając słowo kluczowe `ensures`;
dla warunków końcowych akceptowany jest również zapis `where ensures <expr>`
(`where requires` nie parsuje się). `result` odnosi się do wartości
zwracanej. Pełną gramatykę klauzul opisano w
**[weryfikacja → kontrakty](/pl/docs/verification/contracts)**.

### `old(expr)` w warunkach końcowych {#old-expr-in-postconditions}

`old(expr)` przechwytuje wartość `expr` przy wejściu do funkcji — przydatne
w kontraktach przyrostowych („delta”):

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — kontrakty pętli {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // prawdziwy w każdej iteracji
        decreases hi - lo                             // ściśle malejący → terminacja
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

`invariant` w koniunkcji z negacją warunku pętli musi implikować warunek końcowy.
Wyrażenie `decreases` musi być nieujemną, dobrze ufundowaną wartością, która ściśle
maleje w każdej iteracji — dowodzi ono, że pętla się zakończy.

### Jak kontrakty są rozstrzygane {#how-contracts-are-discharged}

1. Klauzule `requires` / `ensures` generują zobowiązania SMT w
   **Fazie 3a** (kontrakty) oraz **Fazie 4** (analiza semantyczna).
2. `invariant + decreases` generują zobowiązania lokalne dla pętli w
   Fazie 4.
3. Każde zobowiązanie jest przekazywane do pojedynczego adaptera solwera lub do
   portfela solwerów zgodnie ze strategią `@verify(...)` funkcji.
4. Wyniki są buforowane według odcisku SMT-LIB i ponownie wykorzystywane
   w kompilacjach przyrostowych.

Zobacz **[weryfikacja → kontrakty](/pl/docs/verification/contracts)**, aby
poznać pełną semantykę, oraz **[książka kucharska → dodawanie weryfikacji](/pl/docs/cookbook/adding-verification)**,
aby przejść przewodnik krok po kroku.

## Obsługa błędów {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` propaguje `Result.Err` lub `Maybe.None` poprzez konwersję powrotu obiektu
  wywoływalnego lub jego lokalny handler `try`.
- `throw E` konstruuje i propaguje błąd. Poza blokiem `try ... recover`
  użycie `throw` w funkcji bez pasującej klauzuli `throws(...)` emituje
  ostrzeżenie kompilatora (zadeklaruj `throws(...)` w sygnaturze albo
  obsłuż błąd w `try ... recover`).

## Domknięcia {#closures}

Zwykła wartość `fn(T) -> U` może reprezentować nazwaną funkcję lub domknięcie ze
współdzielonym środowiskiem. Domknięcie używa składni `|parametry| wyrażenie`;
gdy nie ma parametrów, zapisz `|| wyrażenie`.

Kontrakt obiektu wywoływalnego dostarcza typy pominiętych parametrów domknięcia.
Gdy opatrzysz parametr adnotacją typu, musi on akceptować każde wejście, jakie może
przekazać wywołujący. Na przykład domknięcie przyjmujące `Bool` nie może wypełnić
parametru `fn(Int) -> Int`. Ta sama reguła dotyczy `fn<A>(A) -> A` dla każdego
wyboru `A`.

Rzutowanie na typ funkcyjny wymaga obiektu wywoływalnego o zgodnej sygnaturze.
Liczba całkowita ani surowy wskaźnik nie mogą dostarczyć wywołania zwrotnego,
nawet wewnątrz `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

Ta funkcja zwraca `7`. Tworzenie domknięcia sprawdza oryginalny typ deklaracji
każdej przechwyconej wartości. Przechwycenia posiadane na własność muszą mieć
nieograniczone użycie: zasób afiniczny lub liniowy nie może trafić do zwykłego
współdzielonego obiektu wywoływalnego. Brak dowodu typu oznacza odmowę, a nie
zgodę na kopiowanie. Typy parametrów i wyniku funkcji nie opisują własności jej
środowiska.

W interpreterze niemutowalne przechwycenie posiada na własność kopię wykonaną
zgodnie ze zwykłymi regułami kopiowania przez wartość przechwyconego typu.
Kopiowanie wynikowego obiektu wywoływalnego zachowuje to samo środowisko. Jego
przechwycone wartości są niszczone, gdy zwolniony zostanie ostatni właściciel
obiektu wywoływalnego. Powiązanie obiektu wywoływalnego odczytanego z pola rekordu
również zachowuje właściciela; zakończenie tego powiązania nie unieważnia
obiektu wywoływalnego w rekordzie.

Funkcja generyczna może zwrócić domknięcie wywołujące dostarczoną funkcję.
Gdy ta funkcja zwraca kopię przechwyconej referencji współdzielonej, zwrócona
referencja nadal wskazuje na oryginalną wartość. W tym przykładzie `later(4)`
zwraca referencję do `value`, a `probe_reference()` odczytuje `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

Oryginalna wartość musi żyć przez ostatnie użycie referencji. Jeśli dostarczona
funkcja pożycza pole swojego własnego przechwyconego odbiorcy, ten odbiorca
również musi pozostać żywy tak długo, jak używany jest wynik.

Czyste wywołania zwrotne mają te same wymagania pamięciowe, gdy wywołuje je
zwracane domknięcie. Ograniczenie wejścia `A: Copy` pozwala każdemu wywołaniu
przekazać argument do pierwszego wywołania zwrotnego i synchronicznie zwolnić
oryginalny argument.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

Przy podwojeniu, po którym następuje dodanie trójki, złożenie odwzorowuje 20 na 43.
Odwrócenie kolejności wywołań zwrotnych odwzorowuje 20 na 46, a 11 na 28. Jeśli
generyczne wywołanie zwrotne może zwrócić referencję do własnej przechwyconej
pamięci, wywołujący musi wykazać, że referencja pozostaje ważna. Zaimportowanie
złożenia ze skompilowanego modułu zachowuje to sprawdzenie.

Metodę instancji można również zapisać jako obiekt wywoływalny. Obliczenie
`let read = make_counter().read` wywołuje `make_counter()` raz i utrzymuje
wynikowego odbiorcę dostępnego dla każdego wywołania. Oryginalny obiekt tymczasowy
oraz kopia obiektu wywoływalnego podlegają zwykłym regułom niszczenia. Aby zapisać
metodę przyjmującą `&mut self` na rekordzie, powiąż ją przez żywą referencję
mutowalną, na przykład `let loan = &mut counter; let update = loan.update;`.
Wywołania przez `update` modyfikują wtedy `counter`. Mutowalny rekord, który
wymagałby komórki przechwytującej będącej właścicielem, otrzymuje diagnostykę,
gdy ta komórka nie ma typowanego cyklu życia.

Przechwycenia mutowalne korzystają ze współdzielonych komórek. Sprawdzenie
dotyczy zawartości komórki, więc zapakowanie zasobu w komórkę nie omija jego
ograniczenia własności:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

Ta funkcja zwraca `9`: oba wywołania odwołują się do tej samej komórki.
Współdzielenie obiektu wywoływalnego nie obiecuje niezależnego stanu ani
bezpieczeństwa wielowątkowego. Jawne referencje zachowują swój typ referencji
i nadal podlegają regułom pożyczania oraz czasu życia; samo to sprawdzenie
własności nie dowodzi tych reguł. Mutowalne komórki przechwytujące nie niosą
typowanego cyklu życia wymaganego dla posiadanych na własność argumentów
wywoływalnych ani przechwyconych właścicieli wywoływalnych. Granice te odrzucają
nieobsługiwany nośnik; lokalne wywołania oparte na komórkach pozostają dostępne
w interpreterze.

Domknięcia generyczne zachowują dokładne argumenty typu swojego twórcy,
niezależnie od przechwyconych wartości. Argumenty te pozostają dostępne po
powrocie twórcy, również wtedy, gdy domknięcie tworzy kolejne domknięcie:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

Ta funkcja zwraca `7`. Różne konkretyzacje zachowują odrębne argumenty typu.
Wywołanie, synchroniczne wywołania zwrotne oraz odzyskiwanie po panice korzystają
z własnego dowodu domknięcia. Specjalizacja natywna podąża za tworzeniem domknięcia
i specjalizuje zagnieżdżone ciała, usuwając dynamiczne argumenty typu. Wykonanie
natywne wymaga, aby dokładny producent obiektu wywoływalnego pozostał dostępny
dla obniżacza (lowerer). Niemutowalne środowiska tworzone i kopiowane lokalnie
mają typowane cykle życia; wartości wywoływalne przekraczające parametry, wartości
zwracane, składowanie w agregatach lub złączenia przepływu sterowania są odrzucane,
gdy nie można ustalić kontraktu ich producenta. Ani pasująca sygnatura, ani wskaźnik
o oczekiwanym kształcie nie nadają tego brakującego uprawnienia. Pełne odzyskiwanie
pamięci wszystkich nazwanych wartości funkcyjnych i mutowalnych środowisk wykracza
poza kontrakt natywnego obniżania.

Brakujące argumenty, nierozwiązane typy powiązane oraz niejednoznaczne starsze
gniazda generyczne są odrzucane. Nazwana wartość funkcji generycznej wymaga
kompletnej oczekiwanej sygnatury obiektu wywoływalnego, aby określić jej argumenty
typu. Starszy kod bajtowy z przechwyconymi wartościami, ale bez zadeklarowanych
typów przechwyceń, musi zostać przebudowany.

Domknięcie ma własną granicę powrotu i odzyskiwania. Jego `?` używa własnego
typu zwracanego, niezależnie od tego, czy został zapisany jawnie, czy wywnioskowany
z sygnatury obiektu wywoływalnego. Zewnętrzny `try` otaczający wyrażenie domknięcia
nie staje się handlerem tego domknięcia. Zobacz
[zagnieżdżone obiekty wywoływalne i odzyskiwanie](/pl/docs/language/error-handling#nested-callables-and-recovery).

## Deklaracje zapowiadające {#forward-declarations}

W blokach `extern` oraz ciałach protokołów `fn` kończy się średnikiem `;` zamiast
ciała:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
