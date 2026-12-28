---
sidebar_position: 6
title: "Protokoły"
description: "Dokumentacja Verum: Protokoły."
locale: "pl"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/pl/docs/language/protocols"
---

# Protokoły {#protocols}

**Protokół** (protocol) to mechanizm interfejsów w Verum — zbiór sygnatur
metod i typów stowarzyszonych, które typ może zaimplementować. Protokoły
stanowią pomost między polimorfizmem statycznym, o który prosisz, a
dyspozycją (dispatch), którą organizuje kompilator.

## Przegląd form dyspozycji {#dispatch-forms-at-a-glance}

| Forma | Składnia | Dyspozycja (dispatch) | Najlepsze zastosowanie |
|---|---|---|---|
| **Statyczne ograniczenie generyczne** | `fn f<T: Display>(x: &T)` | Monomorfizacja (0 ns) | Gorące ścieżki, kolekcje, abstrakcje bez narzutu |
| **Zwracany typ egzystencjalny** | `fn items() -> some I: Iterator<Item = Int>` | Statyczny typ konkretny ukryty za protokołem | Zgrabne zwracanie złożonych adapterów iteratorów/future |
| **Dynamiczny obiekt protokołu** | `&dyn Widget`, `Heap<dyn Shape>` | Pośrednictwo przez vtable | Kolekcje heterogeniczne, wtyczki, rozszerzalność w czasie wykonania |
| **Protokół kontekstu** | `context type Logger is protocol { ... }` | DI w przestrzeni zadania (`using [Logger]` / `provide`) | Wymienne usługi (DB, Clock, Logger, HTTP) w drzewach wywołań |

## Definiowanie protokołu {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` deklaruje protokół.
- Sygnatury metod używają składni `fn name(...) -> ReturnType` bez ciała.
- **Typy stowarzyszone** (`type Item;`) pozwalają implementacjom dostarczać
  parametry na poziomie typów.
- `Self` odnosi się do typu implementującego; `Self.Item` do jego typu
  stowarzyszonego.

:::warning{title="Samodzielne protocol P { ... } nie należy do gramatyki"}

Gramatyka dociera do słowa kluczowego `protocol` wyłącznie poprzez
definicję typu, dlatego kanoniczną składnią jest `type P is protocol { ... };`.
Zapis

```verum
public protocol P {           // niezgodne z gramatyką
    fn f(&self) -> Int;
}
```

jest wciąż akceptowany przez parser i może przejść sprawdzanie typów w
obrębie własnego pliku, jednak gołe deklaracje `protocol` nie eksportują się
niezawodnie pomiędzy importami modułów.

Zawsze używaj formy `type P is protocol { ... };`.

:::

## Implementowanie {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Gdy konkretny odbiorca ma mającą zastosowanie metodę własną (inherent
method), wywołanie takie jak `g.reading()` wybiera tę metodę, nawet jeśli
protokół definiuje składową o tej samej nazwie. Kolejność obu implementacji
nie wpływa na ten wybór. W funkcji generycznej z ograniczeniem `T: Sample`
mechanizm sprawdzający używa sygnatury zadeklarowanej przez `Sample` do
weryfikacji wywołań na `T`.

Konkretna implementacja zachowuje zadeklarowane typy sumaryczne swoich
parametrów i wyników. Jej metody instancji i metody stowarzyszone mogą
wymieniać wartości tego samego typu sumarycznego. Dwie oddzielne deklaracje
pozostają rozróżnialne, nawet jeśli wymieniają te same warianty z tymi
samymi typami ładunków.

Kilka protokołów może dziedziczyć tę samą metodę dla konkretnego odbiorcy.
Gdy odwołują się one do jednej deklaracji, a odbiorca ma jedną implementację,
to ta implementacja określa, dokąd wskazuje zwracana referencja. Na przykład
`ListIter<Int>.next()` może zwrócić referencję do wnętrza oryginalnej listy.
Lista musi pozostać żywa, dopóki jej element jest używany.

Automatyczne zwalnianie zasobów wykorzystuje implementację kanonicznej
deklaracji `core.base.protocols.Drop`; kwalifikowane oraz przemianowane
instrukcje `mount` zachowują tę tożsamość. Niezwiązany protokół nazwany
`Drop` ani metoda własna nazwana `drop` nie rejestrują automatycznego
sprzątania.

## Dziedziczenie protokołów {#protocol-inheritance}

Protokoły mogą rozszerzać inne protokoły:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Znacznik: typy można kopiować trywialnie. Brak nowych metod.
};
```

## Metody domyślne {#default-methods}

`PartialEq` deklaruje metody porównania. `Eq` dodaje kontrakt zwrotności.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Metody domyślne — można je nadpisać w implementacjach.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Metoda z ciałem dostarcza implementację domyślną, którą konkretne
implementacje mogą nadpisać. Metoda bez ciała jest wymagana. Należy
zaimplementować `eq` w `PartialEq` oraz `cmp` w `Ord`. Implementacja `Eq`
musi również spełniać `PartialEq`, a implementacja `Ord` musi spełniać `Eq`.
Każde zobowiązanie względem protokołu nadrzędnego jest sprawdzane z
zadeklarowanymi argumentami typowymi i powiązaniami stowarzyszonymi.

Wewnątrz metody domyślnej wywołanie `Self.number()` wywołuje metodę `number`
bez odbiorcy dostarczoną przez typ implementujący. Protokół może zadeklarować
tę metodę sam albo odziedziczyć ją po protokole nadrzędnym. Wywołanie
sprawdza zastosowane argumenty typowe protokołu nadrzędnego oraz wszelkie
wymagane konteksty `using`. Jeśli dwa protokoły nadrzędne deklarują
niezależne metody o tej samej nazwie, wywołanie jest niejednoznaczne.

Na przykład klucz całkowitoliczbowy może dostarczyć własne porównanie, a
następnie zadeklarować zwrotną równość.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` używa domyślnego ciała porównania. Umieszczenie `eq` wewnątrz
implementacji znacznikowej powoduje komunikat diagnostyczny o brakującej
implementacji `PartialEq`.

## Specjalizacja {#specialisation}

Implementacja generyczna może mieć bardziej szczegółowe nadpisanie:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // generyczna
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // szybka ścieżka memcpy
        /* ... */
    }
}
```

Kompilator uruchamia fazę spójności przy każdej kompilacji, sterowaną przez
`[protocols].coherence` w `Verum.toml` (domyślnie `strict`, dostępne są
również `lenient` i `unchecked`). Sprawdza ona trzy reguły:

- **Nakładanie się (Overlap)** — dwie implementacje nie mogą stosować się do
  tej samej pary `(protocol, type)` bez `@specialize`. W domyślnym trybie
  `strict` nakładające się implementacje są odrzucane z błędem `error<E405>`
  (a w trybie `lenient` obniżane do ostrzeżeń).
- **Jawne zgłoszenie (Opt-in)** — nakładająca się specjalizacja musi być
  oznaczona atrybutem `@specialize`.
- **Reguła sierot (Orphan rule)** — implementacja musi znajdować się tam,
  gdzie zdefiniowano protokół albo typ (obecnie zgłaszane jako ostrzeżenie
  `[coherence]`; zobacz [Spójność (reguła sierot)](#coherence-orphan-rule)).

Czego kompilator **nie** sprawdza, to równoważności kontraktów. Nic nie
weryfikuje, czy wyspecjalizowane ciało spełnia te same kontrakty co wersja
generyczna: nadpisanie z `@specialize`, które zachowuje się inaczej niż
implementacja generyczna, jest akceptowane — zagwarantowanie ich
wymienności należy do programisty.

## Projekcje typów stowarzyszonych — `Self.Item` {#associated-type-projections-self-item}

Typ stowarzyszony należy do protokołu, który go deklaruje. W poniższym
przykładzie `Samples` deklaruje `Item`. Jego potomek `Readable` używa tego
samego typu jako wyniku funkcji `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

Klauzula `where` metody używa typu stowarzyszonego ze swojego protokołu
deklarującego. Jeśli zarówno `Supplier`, jak i `Sibling` definiują `Item`
dla jednego konkretnego typu, metoda protokołu `Supplier` z `where
Self.Item: Enabled` sprawdza typ wybrany przez `Supplier`. Ta sama reguła
obowiązuje, gdy protokół pochodzi z importowanego modułu.

Gdy implementacja deklaruje `S: Source` oraz `P: fn(&S.Item) -> Bool`,
ograniczenie `Source` wyznacza argument dla `P`. Dla typu z `Source.Item =
Int` i `Alternate.Item = Bool` predykat otrzymuje `&Int`. Równość typu
stowarzyszonego może dostarczyć konkretny typ `S`, zanim kompilator sprawdzi
predykat.

Metoda może destrukturyzować element, którego kształt jest ustalony przez
równość typu stowarzyszonego. Przy `where Self.Piece = (Int, Int)` metoda
odczytująca `Self.Piece` może rozpakować go przez `let (left, right) =
self.read();`. Przy `where Self.Piece = Choice<Int>` może dopasować
`Choice.Value(value)` i `Choice.Empty`. Widoczność pól podlega
zadeklarowanemu typowi sumarycznemu.

Metoda domyślna może przekazać swój element do ograniczonej funkcji
generycznej. Dla funkcji zadeklarowanej jako `fn identity<T: Mark>(value: T)
-> T` zarówno `identity(value)`, jak i `identity<Self.Item>(value)`
wykorzystują ograniczenie `Self.Item: Mark` tej metody.

Metoda protokołu może używać typu stowarzyszonego jako argumentu rekordu z
ograniczeniami. Na przykład bazodanowy `Pool` deklaruje `type Conn:
Connection`. To ograniczenie pozwala jego metodzie `acquire` zwracać
`PoolHandle<Self.Conn>` wewnątrz `Result`, ponieważ `PoolHandle<C>` wymaga
`C: Connection`.
[Protokół puli bazy danych](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Dla `Sample<T>` implementacja `Samples` ustawia `Item = T`, ilekroć
`T: Sensor`. To samo ograniczenie w implementacji `Readable` potwierdza, że
jej metoda `read` zwraca wymagany typ. Usunięcie tego ograniczenia pozostawia
implementację nadrzędną nieudowodnioną.

Implementacja musi zachować każdą mającą zastosowanie sygnaturę metody,
włącznie z sygnaturami odziedziczonymi, po podstawieniu swoich argumentów
protokołu i typów stowarzyszonych. Wybór `Item = Bool` nie może spełnić
metody zwracającej `Self.Item` metodą zwracającą `Int`. Własność odbiorcy
oraz tryb asynchroniczności również muszą się zgadzać. Lokalne dla metody
nazwy parametrów generycznych mogą się różnić, ale implementacja nie może
wymagać silniejszych ograniczeń niż te, które muszą zapewnić wywołujący
protokół. Sprawdza to zgodność typową; prawa behawioralne nadal wymagają
własnych dowodów.

Dla uściśleń całkowitoliczbowych zgodność metod wymaga tego samego typu
bazowego oraz sprawdzonej implikacji w obu kierunkach. Powtórzenie
`Int{>=0}` w osobnych deklaracjach zachowuje dziedzinę; zastąpienie go przez
`Int{>0}` — nie. Predykaty spoza obsługiwanego fragmentu dowodowego wymagają
ustalonej wspólnej tożsamości, takiej jak ten sam zadeklarowany alias; sama
zgodność tekstowa jest niewystarczająca. Zobacz
[automatyczne sprawdzanie implikacji](/pl/docs/language/refinement-types#automatic-implication-checks)
w celu zapoznania się z obsługiwanymi predykatami i przypadkami odrzucenia.

Ograniczenie na typie stowarzyszonym dostarcza jego metody generycznym
wywołującym. Jeśli `Source` deklaruje `type Failure: Render;` oraz
`issue(&self) -> Self.Failure`, wywołujący ograniczony przez `S: Source`
może wywołać `sample.issue().status()`, gdy `Render` deklaruje `status`.
Wybrana implementacja należy do rzeczywistego typu błędu. Odziedziczone
ograniczenie `Source<Int>` zachowuje także argument `Int` w `Render<Int>`.
Jeśli dwa ograniczenia deklarują tę samą metodę, niekwalifikowane wywołanie
jest niejednoznaczne.

### Parametry generyczne lokalne dla metody przy projekcji {#method-local-generics-under-projection}

Metoda protokołu może wprowadzać własne parametry generyczne, które łączą
się z typami stowarzyszonymi protokołu w tej samej sygnaturze:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` pochodzi z implementacji iteratora. Każde wywołanie wybiera `U`.
Sprawdzanie sygnatur zachowuje oba zasięgi. Obniżanie do VBC wciąż odrzuca
wywołania takie jak `self.iter.rfold(init, f)` w funkcji `Rev.fold` z
biblioteki standardowej, gdzie odbiorca jest znany poprzez ograniczenie
protokołu, a wybrana metoda ma własne parametry typowe.

### Ciała metod domyślnych {#default-method-bodies}

Ciała metod domyślnych są sprawdzane względem powierzchni projekcji, którą
deklarują, a nie późniejszego uściślenia implementującego. Domyślne ciało
zwracające `Maybe<Self.Item>` jest sprawdzane pod kątem typów jednokrotnie
w momencie deklaracji protokołu i ponownie konkretyzowane dla każdej
implementacji; ciało nie może zależeć od konkretnego wyboru `Item` przez
implementującego.

## Generyczne typy stowarzyszone (GAT) {#generic-associated-types-gats}

Typ stowarzyszony może przyjmować parametry typowe lub wartościowe. Mechanizm
GAT jest domyślnie włączony (`[protocols].generic_associated_types = true` w
`Verum.toml`, co wymaga `associated_types = true`); projekty wyłączające tę
flagę odrzucają deklaracje generycznych typów stowarzyszonych. Poniższy
protokół odwzorowuje każdy typ wejściowy na typ wyjściowy.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

Implementacja musi powiązać typ stowarzyszony z **tą samą liczbą**
parametrów, jaką zadeklarował protokół. Powiązanie `type Out = Int` dla
zadeklarowanego `type Out<T>` jest błędem zgodności (`E405`), zgłaszanym przy
tym powiązaniu.

Wartości domyślne typów stowarzyszonych mogą zawierać uściślenia:
`type Size = Int{it > 0};` umieszcza predykat na typie domyślnym.
Ograniczenia po `:` nazywają protokoły; uściślenie skalarne nie jest
ograniczeniem protokołowym. Deklaracja typu stowarzyszonego może umieścić
swoją klauzulę `where` przed wartością domyślną albo po niej, ale nie w obu
miejscach naraz.

### Ograniczenia na rodzinach stowarzyszonych {#bounds-on-associated-families}

Dla rodzin parametryzowanych zwykłymi typami mechanizm sprawdzania kodu
źródłowego weryfikuje ograniczenia protokołowe oraz równości typów
stowarzyszonych dla każdego dopuszczonego argumentu. Deklaracja taka jak
`type Rows<R>: Stream<Item = R>;` obiecuje, że wybrana rodzina implementuje
`Stream` oraz że jej `Item` jest dokładnie równy `R`. Implementacja nie może
spełnić tej obietnicy strumieniem typu `Text` dla dowolnego `R`, ani
implementacją warunkową wymagającą niezadeklarowanego założenia `R: Row`.
Jeśli takie wymaganie jest częścią API, należy je zadeklarować w rodzinie
protokołu. Implementacja nie może wzmacniać tego wymagania nawet wtedy, gdy
rodzina nie ma ograniczeń na wynik.

Parametry właściciela, parametry rodziny i parametry metody mają odrębne
zasięgi. Odziedziczone ograniczenia oraz wartości domyślne typów
stowarzyszonych są sprawdzane przy użyciu ich zasięgów deklarujących.
Ewentualna implementacja wyspecjalizowana musi zachowywać obiecane przez
rodzinę równości typów stowarzyszonych. Brakujący, sprzeczny lub
nieobsługiwany dowód powoduje diagnostykę zgodności.

**Granica implementacji:** Rodziny ze zwykłymi parametrami typowymi
zachowują odrębne zasięgi odbiorcy i parametrów lokalnych przez cały etap
sprawdzania kodu źródłowego oraz w archiwach VBC. Aplikacja podstawia własne
lokalne parametry implementacji, włącznie z parametrami przemianowanymi lub
przesłoniętymi, bez zastępowania ustalonych typów w wyniku. Zmieniona
kolejność parametrów odbiorcy zachowuje ich tożsamość. Każda aplikacja
sprawdza liczbę argumentów oraz zadeklarowaną dziedzinę; warunki
implementacji, w tym kontrakty wywoływalne, również muszą zachodzić.
Dziedziczone rodziny zachowują rzeczywiste argumenty swojego protokołu
deklarującego.

Metadane archiwum zachowują nagłówek implementacji oraz lokalne parametry i
wyrażenie wynikowe rodziny. Publikacja i import opracowują tę sygnaturę w jej
module deklarującym oraz sprawdzają własność protokołu i odbiorcy,
zadeklarowaną dziedzinę oraz ograniczenia wyniku. Brakujące lub niespójne
dane deklaracji są odrzucane. Te kontrole weryfikują sygnatury i aplikacje
typów; zgodność implementacji w czasie wykonania wymaga osobnej weryfikacji.

Parametr wartościowy taki jak `type Cell<N: meta Int{>= 0}>;` indeksuje
wynik konkretną nieujemną liczbą całkowitą. Jeśli implementacja definiuje
`Cell<M>` jako `Indexed<M>`, to `Owner.Cell<3>` ma typ `Indexed<3>`.
Wywołujący żądający `Indexed<4>` otrzymuje niezgodność typów. Ta sama reguła
dotyczy indeksów symbolicznych oraz parametrów boolowskich deklarowanych
przez `meta Bool`. Implementacja musi akceptować każdą wartość z dziedziny
zadeklarowanej przez protokół. Kompilator sprawdza te reguły podczas
publikowania biblioteki oraz podczas rozwiązywania aplikacji z jej archiwum.

Parametry wyższego rodzaju (higher-kinded) oraz parametry czasu życia dla
rodzin pozostają nieobsługiwane. Jawnie kwalifikowane protokołem aplikacje
rodzin oraz stowarzyszone uściślenia wyniku bez sprawdzonego dowodu są
odrzucane. Odwołania do dziedziczonych rodzin przez `Self` wewnątrz
deklaracji samego protokołu nie są w pełni obsługiwane.

### Czasy życia nie parametryzują GAT {#lifetimes-do-not-parameterise-a-gat}

Parser akceptuje `type Item<'a>`, ale sprawdzanie kodu źródłowego odrzuca
taki parametr rodziny stowarzyszonej z błędem `E405`. Nie jest to pusta
lista parametrów i nie zapewnia kwantyfikacji czasu życia w stylu Rusta.
Należy użyć parametru typowego dla rodziny, której wynik zależy od typu.

## Dyspozycja statyczna a dynamiczna {#static-vs-dynamic-dispatch}

Przy konkretnym odbiorcy wywołanie generyczne zachowuje typ tego odbiorcy.
Obiekt `dyn` pozwala wywołującym wybierać pomiędzy różnymi typami odbiorców
w czasie wykonania. Równości typów stowarzyszonych utrzymują widoczność
sygnatury metody ponad tą granicą.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` sprawdza wywołanie przy użyciu ograniczenia na `R`. W
`read_dynamic` wywołujący wie, że `read()` zwraca `Int`, a obiekt wybiera
metodę implementującą. Implementacja z `Item = Bool` nie może zostać
przekazana do żadnej z tych funkcji.

Gdy metoda zwraca `Self.Item`, należy jawnie powiązać `Item` w typie obiektu.
Dotyczy to również sytuacji, gdy wynik zawiera projekcję wewnątrz krotki lub
innego typu. Wartość domyślna typu stowarzyszonego dostarcza wybór dla
implementujących, którzy mogą go nadpisać. Metoda zwracająca sam typ
odbiorcy `Self` wymaga konkretnego odbiorcy.

Referencja do obiektu zachowuje swoje zadeklarowane dowody protokołu w
wywołaniach generycznych. Odbiorca typu `&dyn Reading<Item = Int>` może zostać
przekazany także do `read_static`. Dowód ten obejmuje definiujący protokół,
jego dokładne równości stowarzyszone oraz odziedziczone ograniczenia wraz z
ich zadeklarowanymi argumentami. Kompilator zachowuje te wymagania podczas
ładowania skompilowanej biblioteki.

Pozycyjne argumenty protokołu w adnotacji obiektu, takie jak
`dyn Policy<Int>`, obecnie powodują `E405`. Nazwane równości typów
stowarzyszonych, takie jak `dyn Reading<Item = Int>`, opisują obsługiwany
kontrakt typu stowarzyszonego.

Obniżanie do VBC zachowuje pełną aplikację protokołu podczas rozwiązywania
odbiorcy przez zadeklarowaną implementację `Deref` lub alias. Ukryte `Self`
obiektu pozostaje ograniczone do zasięgu tego obiektu; nie może stać się
parametrem generycznym wywołującego. Powyższe ograniczenie frontendu nadal
obowiązuje. Ogólne otwieranie egzystencjalne i dowolne wyniki typów
stowarzyszonych wymagają własnych obsługiwanych świadków deklaracji.

Posiadające własność ładunki dynamiczne wymagają konkretnego deskryptora
zasobu czasu wykonania. Interpreter odmawia brakującego lub nierozwiązanego
świadka deklaracji komunikatem
`generic ownership requires a resolved declaration witness`. Ograniczenia
protokołu opisują dostępne operacje; nie ustanawiają układu alokacji ani
planu destrukcji. Otaczający nośnik musi zachowywać własny zadeklarowany
kontrakt zasobowy. Pożyczone wywołania metod obiektu, w tym metody zwracające
powiązany typ stowarzyszony, wykonują się przez VBC i zachowują swój
kontrakt po serializacji.

Posiadający własność `Heap<dyn P>` zachowuje konkretny typ użyty przez
`Heap.new`. Gdy właściciel wychodzi poza zasięg, interpreter i kod natywny
uruchamiają destruktor dla tej konkretnej wartości, włącznie z jej
posiadanymi polami. Przekazanie sterty do innej funkcji przenosi tego samego
właściciela.

### Mutowalne referencje dynamiczne {#mutable-dynamic-references}

Bezpośrednia mutowalna referencja dynamiczna obsługuje metody zadeklarowane z
`&mut self`. Wybrana implementacja operuje na pamięci konkretnego odbiorcy.
Metoda taka jak `fn measure(&mut self, q: &Quota) -> Int64` może zaktualizować
odbiorcę i odczytać `q.amount` z rekordu dostarczanego przy każdym wywołaniu.
Mutowalną referencję do obiektu można również przekazać do generycznego
parametru `&mut T`, którego ograniczenie deklaruje wywoływane metody.

Mutowalne referencje do kontenerów nominalnych zachowują swoje dokładne
argumenty typowe. Dla rekordu `type Carrier<T> is { value: T };` referencja
`&mut Carrier<Counter>` nie może stać się `&mut Carrier<dyn Reading<Item = Int>>`.
Taka referencja umożliwiłaby zastąpienie przechowywanego `Counter` inną
implementacją. Aliasy, jawne rzutowania oraz konwersje wartości funkcyjnych
zachowują tę regułę. Dotyczy ona poziomów referencji zarządzanych (managed),
sprawdzonych (checked) i niebezpiecznych (unsafe).

Kopiowanie całej wartości przez wymazaną (erased) referencję nadal ma
nierozwiązane ograniczenie sprawdzania pamięci. Funkcja generyczna wykonująca
przypisanie `*destination = *source` może przyjąć niezależnie wymazanych
odbiorców, których konkretne typy się różnią. Kontrole wywołań metod oraz
niezmienniczość kontenerów nie dowodzą poprawności tej operacji. Podczas
kopiowania lub zastępowania całej wartości przez referencję należy zachować
konkretny typ wskazywany.

## Ograniczenia negatywne {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Czyta się: „`T` musi implementować `Send`, ale _nie_ może implementować
`Sync`”. Przydatne w interfejsach API z jednym właścicielem na wątek.

## Protokoły kontekstowe {#context-protocols}

Protokół może zostać zadeklarowany jako kontekst:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Protokoły kontekstowe mogą być zarówno **wymagane** przez funkcje
(`using [Logger]`), jak i **implementowane** przez typy pełniące rolę
backendów logowania. Zobacz **[System kontekstów](/pl/docs/language/context-system)**.

## Spójność (reguła sierot) {#coherence-orphan-rule}

Implementacja `implement P for T` jest spójna tylko wtedy, gdy spełniony
jest jeden z warunków:
- cog dostarczający implementację definiuje protokół `P`, albo
- cog dostarczający implementację definiuje typ `T`.

Gdy dwa cogi jednocześnie dostarczają `implement P for T`, wywołania w kodzie
zależnym stają się niejednoznaczne — temu właśnie zapobiega ta reguła.

Nakładające się implementacje tego samego protokołu dla tego samego
konkretnego typu bez `@specialize` są odrzucane z błędem `error<E405>` w
domyślnym trybie `strict`. Nienakładająca się osierocona implementacja
obecnie emituje ostrzeżenie `[coherence]` wymieniające zaangażowane cogi i
sugerujące użycie opakowania newtype:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Pisz kod tak, jakby reguła sierot była egzekwowana ściśle — opakowanie
newtype jest formą przenośną.

## Protokoły znacznikowe {#marker-protocols}

Protokoły bez metod, przekazujące fakt do mechanizmu sprawdzania typów.
Z pliku `core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // bezpieczny do przenoszenia między wątkami
type Sync  is protocol {};                  // bezpieczny do współdzielenia między wątkami
type Copy  is protocol extends Clone {};    // trywialna semantyka kopiowania
type Sized is protocol {};                  // rozmiar znany statycznie
type Unpin is protocol {};                  // można przenosić w stanie przypiętym (pinned)
```

Kompilator automatycznie wyprowadza te protokoły wszędzie tam, gdzie potrafi
je udowodnić; można się z nich wycofać za pomocą `!Send`, `!Sync` itd.
