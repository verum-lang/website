---
sidebar_position: 11
title: Referencje
description: "Dokumentacja języka Verum: Referencje."
locale: "pl"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/pl/docs/language/references"
---

# Referencje {#references}

Verum posiada trzy poziomy referencji oraz surowe wskaźniki. Składnia
referencji wybiera zobowiązanie bezpieczeństwa; nie wybiera backendu
wykonawczego ani nie przenosi własności wskazywanej wartości.

| Forma | Kto ustanawia poprawność? |
|---|---|
| `&T` / `&mut T` | Referencje zarządzane używają w razie potrzeby walidacji CBGR w czasie wykonania. |
| `&checked T` / `&checked mut T` | Wymagany dowód musi przeprowadzić kompilator. |
| `&unsafe T` / `&unsafe mut T` | Za poprawność odpowiada programista. |

Są one niezależne od [trybów wykonania](/pl/docs/architecture/runtime-tiers)
(interpreter / kod natywny). Poniższe układy w pamięci opisują struktury
środowiska uruchomieniowego CBGR, a nie stabilne ABI funkcji obcych dla
każdej obniżonej referencji.

## Przegląd własności i zapożyczeń {#ownership-and-borrowing-at-a-glance}

| Forma | Własność | Kontrola bezpieczeństwa | Typowe zastosowanie |
|---|---|---|---|
| `T` | Wartość na własność (kopia przez wartość / przeniesienie dla `affine`) | Czas kompilacji | Domyślne przekazywanie danych i wartości lokalne |
| `&T` / `&mut T` | Pożyczona referencja zarządzana | Sprawdzenie nagłówka CBGR (~1.2–1.7 ns; budżet `< 15 ns`) | Domyślne zapożyczanie w całym kodzie |
| `&checked T` / `&checked mut T` | Pożyczona referencja statyczna | Dowód analizy ucieczki kompilatora (0 ns) | Gorące pętle dowodliwie lokalne |
| `&unsafe T` / `&unsafe mut T` | Pożyczona referencja niesprawdzana | Dowód bezpieczeństwa programisty (0 ns) | Audytowane wnętrza `unsafe` i jądra |
| `Heap<T>` | Wyłączna alokacja na stercie | Nagłówek CBGR + deterministyczne zwalnianie | Typy rekurencyjne, stabilne przypięte adresy |
| `Shared<T>` | Współdzielony właściciel na stercie z licznikiem atomowym | Atomowy licznik referencji + CBGR | Stan współdzielony niemutowalny / z mutowalnością wewnętrzną między zadaniami |
| `*const T` / `*mut T` | Surowy wskaźnik ABI C | Wymaga `unsafe` do dereferencji | Granice FFI (`extern "C"`) i MMIO |

## Poziom 0 — `&T` (zarządzana) {#tier-0-t-managed}

Domyślny poziom. 16-bajtowa referencja (`ThinRef<T>`) składająca się z:

- 8-bajtowego wskaźnika na obiekt;
- 4-bajtowego znacznika generacji;
- 4 bajtów metadanych epoki/uprawnień.

Dla typów o nieznanym rozmiarze (wycinki, `dyn Protocol`) referencja ma
postać 32-bajtowego `FatRef<T>` niosącego dodatkowo długość lub wskaźnik na
tablicę metod wirtualnych (vtable).

**Każda dereferencja** wykonuje jedno sprawdzenie CBGR względem nagłówka
obiektu, przy docelowym budżecie `< 15 ns` (eliminowanym do `0 ns`, gdy
analiza ucieczki awansuje referencję do `&checked T`). Jeśli generacja
uległa inkrementacji, sprawdzenie przerywa wykonanie z błędem
`UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Gdy kompilator potrafi udowodnić, że referencja nie może stać się
wisząca**, analiza ucieczki (escape analysis) może wybrać poziom
sprawdzony dla jej użyć i wyeliminować walidację w czasie wykonania. Awans
jest decyzją czasu kompilacji opartą na rzeczywistym przepływie
referencji; sam krótki przykład nie stanowi dowodu awansu.

Rekord przekazywany przez wartość może przechowywać mutowalną referencję.
Na przykład, jeśli pole rekordu `entry.current` ma typ `&mut Cell`, metoda
przyjmująca `self` może przypisać wartość do `self.current.value`.
Zastąpienie referencji w `self.current` wymaga mutowalnego dostępu do
rekordu. Pożyczenie rekordu przez `&Entry` daje dostęp do odczytu wzdłuż
tej ścieżki.

## Poziom 1 — `&checked T` (bez narzutu) {#tier-1-checked-t-zero-cost}

Surowy 8-bajtowy wskaźnik z **dowodem czasu kompilacji**, że wskaźnik
pozostaje żywy przez cały czas swojego użycia.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` wyraża wymaganie referencji udowodnionej przez kompilator.
Jest użyteczne na granicach, gdzie fakty o czasie życia i aliasowaniu są
dostępne dla analizy. Nie jest to rzutowanie czyniące dowolną pamięć
bezpieczną i nie zdejmuje z wywołującego zobowiązań, gdy wskaźnik pochodził
z kodu `unsafe`.

`&checked T` stosuje się typowo:
- na gorących ścieżkach, gdzie nawet pojedyncze sprawdzenie CBGR na
  dereferencję sumuje się do mierzalnego narzutu (miliardy iteracji na
  klatkę);
- na granicach funkcji, gdzie wywołujący naturalnie dostarcza krótkotrwałą
  referencję;
- w generycznym kodzie numerycznym / iteratorowym, gdzie analiza ucieczki
  kompilatora działa bardzo skutecznie.

## Poziom 2 — `&unsafe T` (dowodzisz sam) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` ma taki sam 8-bajtowy układ jak `&checked T`, ale nie wymaga
dowodu kompilatora. Utworzenie takiej referencji, jej przekazanie i
zapisanie jest bezpieczne; **dereferencja** wymaga bloku `unsafe { ... }`.

Używasz `&unsafe T`, gdy:
- współpracujesz z kodem C;
- kompilator rzeczywiście nie potrafi zweryfikować własności, o której
  wiesz, że zachodzi (np. wskaźnik pochodzący z obszaru odwzorowanego w
  pamięci);
- implementujesz prymitywy wewnątrz `core.mem`.

W kodzie aplikacyjnym `&unsafe T` powinno być rzadkie — zazwyczaj
ograniczone do pojedynczej funkcji z komentarzem wyjaśniającym zobowiązanie.

## Poziomy jako odbiorcy metod {#tiers-as-method-receivers}

Odbiorca metody przyjmuje poziom w taki sam sposób jak każda inna
referencja:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Poziom 0
    fn read_fast(&checked self) -> Int { self.value } // Poziom 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Poziom 2
}
```

Wszystkie trzy są metodami wywoływanymi tak samo — `c.read_fast()`.
Poziom zmienia zobowiązanie bezpieczeństwa referencji. Wyszukiwanie
metody nadal korzysta z zadeklarowanego typu odbiorcy.
Odbiorca przejmujący własność (`%self`) oraz odbiorca przez wartość
(`self`) to również metody; jedynie funkcja bez żadnego odbiorcy jest
funkcją stowarzyszoną, wywoływaną jako `Counter.new()`.

## Reguły koercji {#coercion-rules}

```
&checked T   ≤   &T             (automatyczne rozszerzenie)
&unsafe T    ≤   &checked T     (wymaga `unsafe`)
&T           ↛   &checked T     (wymaga dowodu)
&T           ↛   &unsafe T      (wymaga `unsafe`)
```

## Sięganie przez opakowanie — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` wiąże opakowanie z typem docelowym `Target` i dostarcza referencję
do tego celu. Dostęp do pól, indeksowanie i wyszukiwanie metod mogą
podążać za tą relacją. Jawny zapis `(*wrapper).method()` uwidacznia
pośrednią dereferencję w kodzie źródłowym.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

W tej deklaracji `Boxy<Item>` ma `Target = Item`. Nie staje się ono
typem `Item`: opakowanie zachowuje własny typ oraz wszystkie zadeklarowane
na nim metody. Metody należące bezpośrednio do odbiorcy mają pierwszeństwo
przed przeszukiwaniem łańcucha `Deref`. Operacja mutująca wymaga również
odpowiedniej referencji mutowalnej i kontraktu `DerefMut`; samo `Deref`
nie uprawnia do mutacji.

Użyj `&*guard`, aby pożyczyć cel implementacji `Deref`. Jeśli wiązanie
jest mutowalne i jego typ implementuje `DerefMut`, `&mut *guard` pożycza
ten sam cel na wyłączność. Zapisy przez taką referencję pozostają widoczne
przez strażnika po zakończeniu pożyczenia.

Ograniczenia generyczne wywołującego decydują o tym, czy warunkowa
implementacja jest dostępna na opakowaniu. Dla `value: &Maybe<T>` w
funkcji z `T: Clone`, `value.clone()` zwraca `Maybe<T>`. Wartość obecna
klonuje swój ładunek jednokrotnie. Pusta wartość zwraca `None`.

Cel `Deref` jest pożyczany nawet wtedy, gdy samo opakowanie jest
posiadane na własność. Wywołanie metody przyjmującej afiniczny lub
liniowy cel przez wartość wymaga zatem własności, której `Deref` nie
dostarcza. Metody przyjmujące `&self` mogą wielokrotnie odczytywać cel.
To rozróżnienie obowiązuje również przez aliasy referencji i zagnieżdżone
dereferencje.

`Heap<T>` i `Shared<T>` deklarują tę relację w bibliotece standardowej.
Gdy afiniczny strażnik implementuje `Drop`, referencja uzyskana poprzez
jego implementację `Deref` lub `DerefMut` może być używana wyłącznie
dopóki strażnik pozostaje żywy. Dotyczy to również sytuacji, gdy strażnik
przechowuje referencję do danych żyjących dłużej niż on sam. Odczytaj lub
zaktualizuj chronioną wartość, zanim strażnik opuści zasięg.

**Znane ograniczenie:** kwalifikowani odbiorcy opakowań, łańcuchowe wyniki
metod oraz zagnieżdżone pola poprzez `Deref` nadal mają braki w
kompilatorze w niektórych kompilacjach. W szczególności bezpośredni dostęp
działający w interpreterze nie dowodzi, że zaimportowany łańcuch
generyczny zachowuje swój typ podczas kompilacji natywnej. Poprawki w
trakcie walidacji nie stanowią ogólnej gwarancji kompatybilności.

## Kwalifikowana tożsamość typu {#qualified-type-identity}

Nazwa kwalifikowana identyfikuje zarówno moduł deklarujący, jak i typ.
Zamontowanie typu wprowadza lokalną pisownię dla tej tożsamości:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Tutaj `Shared<AtomicBool>` odnosi się do tego samego argumentu typu co
zapis kwalifikowany, ponieważ jawne montowanie rozwiązuje `AtomicBool` do
tej właśnie deklaracji. `Shared<Int>` jest inną konkretyzacją. Dwa
niepowiązane moduły deklarujące typ o tej samej krótkiej nazwie nie czynią
tych typów wymiennymi.

Ta sama reguła tożsamości obowiązuje wewnątrz referencji oraz
zagnieżdżonych argumentów generycznych. Używaj jawnych montowań lub nazw
kwalifikowanych na granicach modułów, aby jednoznacznie wskazać
zamierzoną deklarację; kwalifikacja nie dokonuje konwersji. Zobacz
[moduły](/pl/docs/language/modules).

**Znane ograniczenie:** zaimportowane sygnatury oraz parametry
referencyjne kwalifikowane w kodzie źródłowym nadal mają niepełną
propagację tożsamości typów na niektórych ścieżkach kompilatora. Nie
skracaj nazwy typu, aby uczynić niepowiązany typ akceptowalnym, ani nie
traktuj komunikatu diagnostycznego zgadującego pole jako dowodu, że
kompilator wybrał właściwy układ rekordu.

## Czas życia zasobów {#resource-lifetime}

Gdy parametr lub wynik funkcji wymaga `Int`, może otrzymać pożyczoną
liczbę całkowitą. Na przykład funkcja zadeklarowana jako
`fn slot(n: &Int) -> Int` może zwrócić `n`, a wywołujący może użyć jej
wyniku jako indeksu tablicy. Nieograniczony rekord przekazany w ten sposób
dostarcza niezależną kopię. Parametr, którego wybrany typ to `&T`,
zachowuje referencję oraz jej uprawnienia dostępu.

Rekord może przechowywać wycinek do pamięci będącej własnością
wywołującego. Dla pola `data: &[Int]`, wyrażenie `&cursor.data[i]` pożycza
element tej pamięci. `&cursor.data[start..end]` pożycza zakres o tym samym
ograniczeniu czasu życia. Lokalny kursor może zwrócić dowolną z tych
wartości, dopóki pamięć bazowa pozostaje żywa. Pobranie `&cursor.data`
pożycza pole deskryptora w samym kursorze. Metoda z kilkoma powrotami
musi spełniać ograniczenie czasu życia na każdej gałęzi zwracającej.

Metoda może pożyczyć pole elementu przechowywanego na liście. Na
przykład, gdy `row = &rows[i]`, metoda `clone` na `row.0` może zwrócić
wartość przechowującą referencję do własnego pola. Lista źródłowa musi
pozostać żywa, dopóki kopia przechowuje tę referencję.

Metoda przyjmująca `@noescape &mut self` oraz `@noescape other: &Holder<T>`
może zwrócić referencję już przechowywaną w jednym z tych uchwytów. Oba
pożyczenia kończą się wraz z powrotem z wywołania. Wywołujący może ponownie
pożyczyć odbiorcę podczas korzystania z wyniku, pod warunkiem że
wskazywana wartość pozostaje żywa.

Ramka odpytująca (polling frame) może przechowywać obiekt roboczy przez
referencję wyłączną i przekazywać osobne pole robocze do metody tego
obiektu. Jeśli obiekt roboczy zwraca `&Int`, które już przechowuje,
wywołujący może zachować tę referencję po skonsumowaniu ramki. Oryginalna
liczba całkowita musi pozostać żywa. Obiekt roboczy przechowujący we
własnym stanie referencję do pola roboczego żyłby dłużej niż ramka będąca
właścicielem tego pola. Kompilator odrzuca takie wywołanie nawet wtedy,
gdy metoda zwraca posiadaną na własność liczbę całkowitą. Generyczny
wywołujący sprawdza wybraną implementację obiektu roboczego, także wtedy,
gdy importuje protokół i ramkę ze skompilowanego archiwum.

Domknięcie zwracane wewnątrz wariantu zachowuje każdą przechwyconą
wartość. Konkretna metoda protokołu zadeklarowana jako
`fn command(&self) -> Job` może skopiować pole `Int` za pomocą
`let n = self.n` i zwrócić `Job.Run(move || n)`. Polecenie może zostać
uruchomione po tym, jak model wyjdzie z zasięgu. Jeśli `n` jest polem typu
`&Int`, skopiowanie pola zachowuje oryginalną referencję. Jej obiekt
wskazywany musi pozostać żywy aż do ostatniego użycia polecenia. Pobranie
`&self.n` dla pola `Int` pożycza sam model i uniemożliwia mutację tego
pola, dopóki polecenie utrzymuje pożyczenie. Te sprawdzenia czasu życia
obowiązują również wtedy, gdy wywołujący importuje implementację ze
skompilowanego archiwum.

Referencja pożycza dostęp do wartości; właściciel zasobu decyduje o tym,
jak ta wartość zostanie zniszczona. Przekazanie `&T`, dereferencja
opakowania ani rzutowanie adresu nie ustanawiają nowego właściciela.
Sprawdzenia poprawności referencji nie mogą zatem zastąpić poprawnego
zachowania `Drop`.

Dyscyplina zasobów należy do wartości, a nie do referencji na nią
wskazującej. Dopasowanie wzorca lub ponowne pożyczenie referencji do
wartości afinicznej albo liniowej nie konsumuje właściciela. Odczyt zasobu
przez wartość z pożyczonej pamięci jest odrzucany, w tym przez pola,
elementy krotek, indeksowanie oraz niejawną konwersję argumentu. Poziomy
referencji nie znoszą tego wymagania własności.

**Znane ograniczenie:** ogólne natywne niszczenie obiektów posiadanych na
własność oraz zwalnianie strażników blokad są niekompletne. Sprawdzenia
muteksów w interpreterze mogą również zgłaszać zwolnienie blokady, gdy
jej strażnik nadal znajduje się w zasięgu. Pożyczony dostęp może działać,
podczas gdy czas życia właściciela jest niepoprawny; weryfikuj własność
przez cały okres użycia i sprzątania strażnika na każdym backendzie.

Korzystanie z natywnego pożyczonego wyniku przez akcesory leniwej
inicjalizacji może również zawieść po pomyślnej inicjalizacji. Łańcuch
akcesorów `root_supervisor()` jest jednym z dotkniętych przypadków. Samo
sprawdzenie przechowywanej wartości nie waliduje referencji zwracanej przez
cały łańcuch wywołań. Zobacz
[pokrycie środowiska uruchomieniowego](/pl/docs/stdlib/runtime#submodule-status-overview).

## Kopiowanie wartości posiadanych na własność {#copying-owned-values}

Jawne wywołanie `.clone()` używa wybranej metody i jej zadeklarowanego
kontraktu. Para `(A, B)` implementuje protokół `Clone`, gdy obie składowe
go implementują. Klonowanie pary wywołuje implementację każdej składowej i
zachowuje jej pozycję. Kod generyczny wymagający `T: Clone` sprawdza obu
świadków.

Tablica o stałym rozmiarze `[T; N]` implementuje `Clone`, gdy `T` go
implementuje. Klonowanie tablicy wywołuje metodę elementu raz dla każdego
indeksu w kolejności rosnącej i umieszcza każdy wynik w nowej tablicy tej
samej długości. Pusta tablica nie wywołuje żadnej metody elementu, ale
nadal wymaga `T: Clone`.

Gdy żadna zadeklarowana metoda nie ma zastosowania, kompilator może
dopuścić kopię strukturalną nieograniczonej wartości, której pełny układ
jest znany. Zagnieżdżone rekordy, krotki, ładunki sum oraz tablice o
stałym rozmiarze kopiują swoje posiadane składowe niezależnie:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

Wynik to `73`: zmiana `copied.item` pozostawia `original.item`
niezmienione. Pole referencyjne zachowuje swoją referencję i czas życia;
skopiowanie otaczającego rekordu nie kopiuje wskazywanego obiektu ani nie
pozwala lokalnemu pożyczeniu na ucieczkę.

Getter może zwrócić rekord zawierający zachowaną kopię współdzielonego
uchwytu. Na przykład skonsumowanie tokenu zwróconego przez
`CancellationTokenSource.token()` pozostawia źródło dostępne dla
`cancel()`. Referencje przechowywane w uchwycie zachowują swoje oryginalne
czasy życia. Uchwyt niosący referencję do lokalnej wartości musi pozostać
w obrębie czasu życia tej wartości.

Kopiowanie strukturalne wymaga uprawnienia dla każdej posiadanej składowej.
Zasoby afiniczne i liniowe, mutowalne referencje, nieznane przechwycenia
wywoływalne oraz nieprzejrzysta pamięć są odrzucane. Funkcja generyczna
nie może zatem zakładać, że każde możliwe `T` wspiera tę operację. Metody
kolekcji i uchwytów współdzielonych zachowują własne zadeklarowane
kontrakty własności; reguła strukturalna nie jest uniwersalną migawką
dowolnego grafu obiektów.

Nieudane sprawdzenie własności wskazuje dowód potrzebny do skopiowania
wartości lub współdzielenia przechwycenia domknięcia. Brakująca deklaracja
VBC wskazuje typ, którego deskryptora potrzebuje kod bajtowy. Brakujący typ
pola wskazuje deklarujący rekord i pole, nawet gdy wartość zewnętrzna
zawiera kilka rekordów. Diagnostyka własności afinicznej lub liniowej
wskazuje składową nakładającą to ograniczenie. Pożycz tę składową lub
przenieś jej właściciela, gdy duplikacja naruszałaby ograniczenie.

## Referencje mutowalne {#mutable-references}

Każdy poziom ma wariant mutowalny.

```verum
&mut T            // wyłączna, sprawdzana przez CBGR
&checked mut T    // wyłączna, bez narzutu
&unsafe mut T     // wyłączna, dowodzisz sam
```

Na każdym poziomie obowiązują standardowe reguły aliasowania: dopóki
istnieje mutowalna referencja, żadna inna referencja do tej samej wartości
(jakiegokolwiek poziomu) nie może współistnieć.

Wyłączna referencja może podróżować wewnątrz wyniku. Wyodrębniona
referencja utrzymuje swojego pierwotnego właściciela jako pożyczonego.
Tutaj blok wewnętrzny zwalnia pierwsze pożyczenie, zanim kod ponownie
pożyczy tę samą alokację na stercie. Utrzymywanie obu referencji przy
życiu powoduje błąd pożyczenia przy drugim wywołaniu.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Rekord może posiadać listę alokacji na stercie. Jeśli jego polem jest
`children: List<Heap<Node<T>>>`, wywołanie `bucket.children[0].as_mut()`
pożycza przechowywany węzeł. Wybrane dziecko pozostaje pożyczone, dopóki
uchwyt jest żywy. Po wyjściu uchwytu z zasięgu wywołujący może
zaktualizować sąsiednie pole, takie jak `bucket.keys`. Referencja dopisana
do węzła przez uchwyt musi żyć wystarczająco długo, aby węzeł mógł ją
przechowywać.

Natywny Poziom 1 AOT zachowuje pożyczoną pamięć elementu krotki zarówno
przy wywołaniach metod i funkcji mutowalnych, jak i współdzielonych.
Pożyczenie elementu krotki przechowywanej na liście (`&mut rows[i].1` lub
`&rows[i].1`), pożyczenie bezpośredniej krotki na stosie, zwrócenie
mutowalnej referencji do elementu wewnątrz wariantu takiego jak
`Maybe<&mut T>` oraz przekazanie mutowalnego pożyczenia przez metodę
tylko do odczytu `&self` zachowują tożsamość slotu na potrzeby aktualizacji
pól, zastąpienia całej wartości oraz stłumionych odczytów współdzielonych.

## Mutowalność wewnętrzna {#interior-mutability}

Czasami potrzebujesz mutacji przez niemutowalną referencję (buforowanie,
leniwa inicjalizacja). Biblioteka standardowa udostępnia to poprzez:

- `Cell<T>` — mutowalność wewnętrzna oparta na kopiowaniu, `!Sync`.
- `RefCell<T>` — sprawdzana pod kątem pożyczeń w czasie wykonania, `!Sync`.
- `OnceCell<T>` — jednokrotny zapis, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — bezblokadowe operacje atomowe (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — blokowana, `Sync`.

Typy te niosą API mutacji; ich referencja na zewnątrz nadal ma typ `&T`.

## Referencje w strukturach danych {#references-in-data-structures}

Przechowywanie referencji w rekordzie nie wydłuża czasu życia obiektu
wskazywanego. Kompilator odrzuca znane ucieczki pamięci lokalnej, w tym
referencje wybrane przez `match` oraz referencje przenoszone w zwracanych
danych. Referencje zarządzane otrzymują również sprawdzenia CBGR podczas
dereferencji. Użyj pola posiadającego na własność, gdy struktura danych
musi utrzymywać swoją zawartość przy życiu:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Rekord może pożyczyć inny rekord, który już przechowuje referencję
współdzieloną. Na przykład, jeśli `handle.cell` wskazuje na lokalny
rekord, a `cell.loan` przechowuje referencję dostarczoną przez
wywołującego, odczyt `handle.cell.loan` kopiuje tę referencję. Może ona
żyć dłużej niż oba rekordy. Jeśli wybrane pole przechowuje referencję do
lokalnej liczby całkowitej, kompilator odrzuca jej zwrócenie.

Pole typu sumarycznego może przechowywać referencję współdzieloną
dostarczoną przez wywołującego. Dla `type Slot is Missing | Held(&Int);`,
setter może przypisać `self.slot = Slot.Held(input);`. Wywołujący może
zwrócić rekord, dopóki oryginalny obiekt wskazywany pozostaje żywy.
Zwrócenie go z referencją do zmiennej lokalnej, która wychodzi z zasięgu,
jest błędem czasu życia.

Użyj typu posiadającego na własność, takiego jak `Shared<T>`, gdy rekord
musi utrzymać wartość przy życiu poza zasięgiem, w którym została
utworzona. Pożyczona referencja, nawet z jawnym parametrem czasu życia,
nie przenosi własności ani nie wydłuża czasu życia wskazywanego obiektu.
Powyższe ograniczenie dotyczące zwalniania zasobów nadal dotyczy wykonania
natywnego.

## Pożyczanie podczas iteracji {#borrowing-during-iteration}

Zarządzane pożyczenie utworzone dla obiektu iterowanego w pętli `for`
kończy się wraz z pętlą, gdy żadna referencja nie ucieka. Kolekcję można
wtedy zmienić:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Zapisanie referencji do elementu w zewnętrznej zmiennej lub strukturze
danych utrzymuje jej źródło jako pożyczone po zakończeniu pętli.
Przekazanie referencji przez funkcję nie znosi tego zobowiązania.
Referencja do tymczasowej pamięci iteracji nie może zostać zapisana w
miejscu, które żyje dłużej niż ta pamięć.

### Pożyczenia tymczasowe i czas życia instrukcji {#temporary-borrows-and-statement-lifetime}

Pożyczenie wartości tymczasowej jest poprawne, gdy zostanie skonsumowane
w tej samej instrukcji (na przykład przekazanie
`Text.from("hello").as_bytes()` lub `&['a', 'e', 'i']` bezpośrednio do
wywołania). Utrzymywanie pożyczenia przy życiu poza instrukcją, która
utworzyła jego tymczasowego właściciela, jest odrzucane z błędem `E312`;
najpierw zwiąż właściciela z nazwaną zmienną, gdy pożyczenie musi
obejmować późniejsze instrukcje:

```verum
// Poprawne: tymczasowe pożyczenie jest konsumowane w tej samej instrukcji.
let len = Text.from("hello").as_bytes().len();

// Poprawne: nazwany właściciel żyje dłużej niż pożyczony wycinek.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Pobieranie adresów {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // wymaga dowodu
let u: &unsafe Int  = &unsafe x;    // jawne
```

Operatory pobierania adresu podążają za poziomem pamięci. `&x` zmiennej
lokalnej jest zawsze pobierane jako `&T`; kompilator może awansować je do
`&checked T`, jeśli analiza zakończy się powodzeniem.

## Surowe wskaźniki {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Surowe wskaźniki mogą przekraczać granice FFI i być tworzone przez jawne
rzutowania wskaźników. Nie niosą one zarządzanego czasu życia; ich
dereferencja jest operacją `unsafe`. Rzutowanie nie utrzymuje alokacji
źródłowej przy życiu.

Używaj surowych wskaźników do:
- FFI z interfejsami C API przyjmującymi `void*` / `T*`;
- wejścia/wyjścia odwzorowanego w pamięci (wariant `*volatile` zabrania
  zmiany kolejności przez kompilator);
- implementacji samego podsystemu pamięci.

## Bity uprawnień na referencjach {#capability-bits-on-references}

Słowo `epoch_caps` każdej struktury `ThinRef` / `FatRef` przechowuje 8
bitów uprawnień pochodzących ze zbioru uprawnień CBGR:

| Bit | Nazwa | Znaczenie |
|-----|-------|-----------|
| 0 | `READ` | odczyty dozwolone |
| 1 | `WRITE` | zapisy dozwolone |
| 2 | `EXECUTE` | obiekt docelowy jest wywoływalny |
| 3 | `DELEGATE` | może zostać przekazana do innego kontekstu |
| 4 | `REVOKE` | posiadacz może unieważniać kopie |
| 5 | `BORROWED` | to jest pożyczenie, a nie właściciel |
| 6 | `MUTABLE` | semantyka `&mut` |
| 7 | `NO_ESCAPE` | wskazówka optymalizacyjna — referencja nie może uciec |

Uprawnienia ulegają tłumieniu **monotonicznie**: referencja
`Database with [READ]` ma wyzerowany bit `WRITE` i nigdy nie może go
odzyskać. Jawne tłumienie referencji w czasie wykonania
(`r.attenuate(Capability.ReadOnly)` oraz
`r.attenuate(Capability.ReadWrite)`) koduje autorytatywną maskę bitową
uprawnień CBGR (`READ` lub `READ | WRITE`) zarówno na Poziomie 0
(interpreter VBC), jak i na Poziomie 1 (natywne AOT). Stłumienie
mutowalnej referencji do `Capability.ReadOnly` odbiera uprawnienie zapisu
w `ThinRef`, `FatRef`, rzutowanych slotach oraz ujawnionych pożyczeniach
pól, podczas gdy stłumienie referencji tylko do odczytu lub już
stłumionej za pomocą `Capability.ReadWrite` nigdy nie rozszerza jej z
powrotem do zapisywalnej. Nieobsługiwane uprawnienia (takie jak samo
`WriteOnly` lub własne uprawnienia domenowe) oraz sfałszowane lub
nieznane maski uprawnień są odrzucane jawnie podczas generowania kodu,
dekodowania kodu bajtowego, dyspozycji Poziomu 0 i obniżania Poziomu 1.
Sprawdzenia uprawnień w czasie wykonania kosztują jedno AND + jedno
odgałęzienie (~1 ns).

## Protokół wskaźników hazardowych {#hazard-pointer-protocol}

Pomiędzy momentem, w którym czytelnik ładuje generację z `ThinRef`, a
momentem dereferencji wskaźnika, alokator mógłby zwolnić cel i
zinkrementować generację. CBGR zapobiega temu wyścigowi poprzez
**wskaźniki hazardowe** (`core/mem/hazard.vr`) oraz zakresowe wartości
`affine` typu `ThinRefGuard<T>` zwracane przez `ThinRef<T>.try_deref`
oraz `deref_thin`:

1. Po odrzuceniu pustych wskaźników i braku uprawnienia odczytu czytelnik
   publikuje adres docelowy w wątku-lokalnym slocie hazardowym z
   porządkiem `SeqCst` przed odczytaniem metadanych alokacji.
2. Pełna walidacja generacji i epoki CBGR działa na każdym poziomie
   wykonania, w tym w AOT (bez obejścia sprawdzającego jedynie null).
3. W razie powodzenia `try_deref` / `deref_thin` zwraca zakresową wartość
   `affine` typu `ThinRefGuard<T>` (implementującą `Deref<Target = T>`,
   `as_ref`, `as_ptr`, `release` oraz `Drop`), która utrzymuje
   opublikowany slot hazardowy podczas wszystkich odczytów aż do
   zwolnienia, statycznie wiążąc pochodne pożyczenia z zasięgiem
   strażnika.
4. `Heap<T>.drop` oraz `cbgr_dealloc` koordynują wycofywanie poprzez
   `core/mem/hazard.vr`: generacja jest unieważniana natychmiast, podczas
   gdy zniszczenie ładunku i fizyczna dealokacja są odraczane, jeśli
   którykolwiek slot hazardowy chroni cel, zwalniając pamięć
   deterministycznie w momencie opuszczenia zasięgu przez ostatniego
   chroniącego strażnika.

## Kody operacji VBC dla poszczególnych poziomów {#vbc-opcodes-per-tier}

Każdy poziom obniża się do odrębnej instrukcji VBC, dzięki czemu decyzja
o poziomie przetrwa całą drogę od kompilatora do wykonawcy:

| Kod operacji | Hex | Poziom | Zachowanie w czasie wykonania |
|--------------|-----|--------|-------------------------------|
| `Ref` | 0x70 | 0 | utworzenie zarządzanej referencji Poziomu 0 (`&src`) |
| `RefMut` | 0x71 | 0 | utworzenie mutowalnej zarządzanej referencji Poziomu 0 (`&mut src`) |
| `Deref` | 0x72 | — | dereferencja z walidacją CBGR (cel `< 15 ns`) |
| `DerefMut` | 0x73 | — | mutowalna dereferencja z walidacją CBGR |
| `ChkRef` | 0x74 | — | jawna bramka walidacji |
| `RefChecked` | 0x75 | 1 | 0 ns — udowodnione przez kompilator jako bezpieczne |
| `RefUnsafe` | 0x76 | 2 | 0 ns — niebezpieczne, poświadczone przez użytkownika |
| `DropRef` | 0x77 | — | zwolnienie referencji (ewidencja) |

Backend musi zachować poziom oraz adres wskazywanej wartości podczas
obniżania tych instrukcji. Referencja do pola nadal musi adresować to
pole po przekazaniu do innej funkcji; jej zawartość nie zastępuje jej
adresu. Zobacz
**[Wewnętrzna budowa CBGR → kody operacji poziomów VBC](/pl/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Model awansu analizy ucieczki {#escape-analysis-promotion-model}

Pakiet analiz ucieczki kompilatora (`verum_cbgr`) klasyfikuje każdą
referencję do jednego z czterech stanów ucieczki:

| Stan | Znaczenie | Decyzja o poziomie |
|------|-----------|--------------------|
| `NoEscape` | referencja udowodniona jako pozostająca lokalnie | → Poziom 1 (`RefChecked`) |
| `MayEscape` | niejednoznaczna | → Poziom 0 (`Ref`) |
| `Escapes` | zapisana na stercie, zwrócona itp. | → Poziom 0 (`Ref`) |
| `Unknown` | analiza nie powiodła się | → Poziom 0 (`Ref`, zachowawczo) |

Wyłącznie `NoEscape` kwalifikuje się do awansu. Analiza aliasów SMT
(`smt_alias_verification.rs`) jest wywoływana, gdy prostsze analizy są
niejednoznaczne. Typowy współczynnik awansów w idiomatycznym kodzie:
60–95%.

## Praktyczny przykład — wszystkie trzy poziomy {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Poziom 0 (&T): referencja `data` może uciec do Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Poziom 1 (&checked): kompilator dowodzi, że `record` nie może
        // uciec poza ciało pętli. Brak narzutu CBGR w tym miejscu.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Poziom 2 (&unsafe): surowy wskaźnik do bufora odwzorowanego w pamięci.
    // Wiemy, że bufor żyje dłużej niż to wywołanie, ponieważ wywołujący
    // utrzymuje strażnika mmap.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Zobacz także {#see-also}

- **[Model pamięci](/pl/docs/language/memory-model)** — własność,
  mutowalność, niszczenie wartości (`drop`), wnętrze alokatora.
- **[CBGR](/pl/docs/language/cbgr)** — jak działa sprawdzanie
  generacyjne.
- **[Wewnętrzna budowa CBGR](/pl/docs/architecture/cbgr-internals)** — układ
  nagłówka, 8-bitowy system uprawnień, pakiet analiz czasu kompilacji.
- **[Przepisy → referencje](/pl/docs/cookbook/references)** — kiedy używać
  każdego poziomu w praktyce.
