---
sidebar_position: 10
title: "Model pamięci"
description: "Model pamięci Verum — domyślne kopiowanie przez wartość, opcjonalna własność afiniczna i liniowa, trójpoziomowe referencje CBGR, semantyka kopiowania wartości oraz architektura alokatora."
locale: "pl"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/pl/docs/language/memory-model"
---

# Model pamięci {#memory-model}

Model pamięci Verum został zaprojektowany wokół jednego pytania: **jak uzyskać
gwarantowane bezpieczeństwo pamięci bez żonglowania czasem życia już pierwszego dnia?**

## Model mentalny pierwszego dnia {#the-day-1-mental-model}

Trzy zasady obejmują niemal każdy pisany program w Verum:

1. **Zwykłe wartości kopiują się przez wartość.** Liczby, rekordy (`Point`),
   `List<T>` oraz `Text` są nieograniczone — przypisanie `let b = a` lub
   przekazanie `a` do funkcji zachowuje `a` z niezależnym, posiadanym na
   własność obszarem pamięci. Pisząc codzienny kod, nie walczysz z borrow checkerem.
2. **Sterta i własność jednokrotnego użycia są jawne i opcjonalne (opt-in).**
   Używaj `Heap<T>` do wyłącznej alokacji na stercie, `Shared<T>` do współdzielonej
   własności z atomowym zliczaniem referencji oraz `type affine` / `type linear`,
   gdy zasób (deskryptor pliku, gniazdo, transakcja) nie może być duplikowany
   ani po cichu porzucony.
3. **Referencje występują na trzech poziomach.** Domyślnie używaj `&T` (Poziom 0,
   referencja generacyjna oparta na uprawnieniach — CBGR, budżet docelowy `< 15 ns`,
   bez wymaganych adnotacji czasu życia). Analiza ucieczki (escape analysis)
   automatycznie awansuje nieuciekające referencje do `&checked T` (Poziom 1, `0 ns`).
   Zarezerwuj `&unsafe T` (Poziom 2, `0 ns`) dla ręcznych dowodów bezpieczeństwa
   wewnątrz kodu `unsafe`.

```verum
type Point is { x: Float, y: Float };          // nieograniczony: kopiowanie przez wartość
type affine FileHandle is { fd: Int };         // opcjonalnie: zasób wyłącznie przenoszony

fn distance_sq(p: &Point) -> Float {           // pożyczka Poziomu 0 (&T) — awansowana, gdy nie ucieka
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // kopia wartości: a i b są niezależne
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b pozostaje nienaruszone

    let d = distance_sq(&b);                   // pożyczenie bez kopiowania
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // wyłączny właściciel na stercie
    let shared: Shared<Point> = Shared.new(a); // właściciel z atomowym licznikiem referencji
    let shared2 = shared.clone();              // współdzieli tę samą alokację
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Niższopoziomowe reguły VBC/LLVM stojące za tymi trzema filarami opisano w
**[Wewnętrznej architekturze CBGR](/pl/docs/architecture/cbgr-internals)** oraz w
**[Kontrakcie kopiowania wartości](/pl/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Własność i wartości {#ownership-and-values}

Kopiowanie wartości, pożyczanie jej oraz przekazywanie zasobu podlegają odrębnym
kontraktom. `Heap<T>` deklaruje wyłączną własność alokacji; `Shared<T>` udostępnia
wiele uchwytów będących właścicielami tej samej alokacji. Referencja pożycza
dostęp i nie staje się właścicielem podczas kopiowania.

### Głębokość kopiowania {#copy-depth}

**[Kontrakt kopiowania wartości](/pl/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
podąża za zadeklarowaną własnością. Obsługiwane typowane kopiowanie powiela
posiadane składniki, zachowując przy tym jawne pożyczenia i współdzielenie:

| Kopiowana wartość | Kontrakt głębokości kopiowania |
|-------------------|--------------------------------|
| Skalar lub niezmienny tekst | Zachowanie wartości. |
| Rekord, wariant lub krotka | Niezależna pamięć, z polami posiadanymi na własność kopiowanymi zgodnie z ich deklaracjami. |
| Tablica o stałym rozmiarze | Niezależne elementy, każdy kopiowany zgodnie z zadeklarowanym typem. |
| Obsługiwana pamięć kolekcji (`List<T>`, `Map<K, V>`, `Deque<T>`) | Niezależny bufor bazowy z kopiami zainicjowanych elementów posiadanych na własność. |
| Referencja (`&T`, `&mut T`, …) | Kolejna referencja do tego samego obiektu docelowego; jej skopiowanie nie wydłuża czasu życia obiektu. |
| `Shared<T>` | Kolejny uchwyt własności do tej samej alokacji ze zwiększeniem silnego licznika referencji. |

Na przykład skopiowany rekord posiada swój zagnieżdżony rekord na własność w sposób niezależny:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Posiadane na własność pole zadeklarowane jako `P.Output` przejmuje reguły
kopiowania i zwalniania z implementacji wybranej dla `P`. Jeśli `Output` jest
rekordem, jego pola otrzymują niezależną pamięć podczas kopiowania otaczającej
wartości. Jeśli `Output` jest afiniczny, otaczająca wartość również wymaga
przeniesienia. Brakujące lub niejednoznaczne informacje o typie stowarzyszonym
uniemożliwiają środowisku uruchomieniowemu autoryzację kopii.

Pole będące referencją lub uchwytem współdzielonym zachowuje swoją jawną granicę
współdzielenia. Kopiowanie dowolnego grafu obiektów nie tworzy więc głęboko
odizolowanej migawki (snapshot). Środowisko uruchomieniowe odrzuca cykle przez
posiadaną pamięć oraz egzekwuje limity pracy i alokacji. Nie przechodzi ono
po dowolnych surowych wskaźnikach ani nie akceptuje po cichu brakujących deklaracji
własności.

Zasoby jednokrotnego użycia podlegają
**[dyscyplinie afinicznej lub liniowej](/pl/docs/language/linearity)** danego typu.
Reguły te nie zezwalają na duplikowanie wyłącznego zasobu ani na tworzenie
drugiego obowiązku jego zniszczenia. Obsługiwane granice źródłowe oraz bieżące
ograniczenia opisano [poniżej](#move-vs-copy).

## Referencje: trzy poziomy {#references-the-three-tiers}

### `&T` — zarządzana (Poziom 0, domyślna) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Czym jest**: referencja sprawdzana przez CBGR (referencje generacyjne oparte na uprawnieniach).
- **Rozmiar**: 16 bajtów (`ThinRef<T>`) dla typów o znanym rozmiarze; 32 bajty
  (`FatRef<T>`) dla typów bez ustalonego rozmiaru (wycinki, `dyn`) oraz pożyczek wewnętrznych.
- **Koszt docelowy**: jedna walidacja generacji/epoki na dereferencję, przy
  założonym budżecie `< 15 ns` (redukowanym do `0 ns`, gdy analiza ucieczki
  awansuje ją do Poziomu 1).
- **Bezpieczeństwo**: błędy use-after-free i double-free są wykrywane w czasie wykonania.

Jest to poziom domyślny. Sięgaj najpierw po `&T` i pozwól kompilatorowi
automatycznie awansować nieuciekające referencje.

### `&checked T` — zweryfikowana przez kompilator, koszt zerowy (Poziom 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Czym jest**: referencja, dla której kompilator statycznie udowodnił, że nie
  może stać się wisząca.
- **Rozmiar**: 8 bajtów (szerokość wskaźnika).
- **Koszt w czasie wykonania**: `0 ns`.
- **Jak ją uzyskać**: analiza ucieczki (escape analysis) automatycznie awansuje `&T`
  do `&checked T` wszędzie tam, gdzie potrafi udowodnić bezpieczeństwo. Możesz też
  zapisać `&checked T` jawnie, gdy chcesz, aby kompilator wymusił ten dowód lub
  odrzucił kod.

### `&unsafe T` — niesprawdzana, koszt zerowy (Poziom 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Czym jest**: niesprawdzana referencja poparta ręcznym dowodem bezpieczeństwa.
- **Rozmiar**: 8 bajtów.
- **Koszt w czasie wykonania**: `0 ns`.
- **Bezpieczeństwo**: gwarantowane przez programistę — dereferencja wymaga bloku `unsafe`.

Używana w FFI, alokatorach oraz wewnętrznych pętlach, w których niezmiennik
zachodzi z przyczyn pozostających poza zasięgiem analizy ucieczki.

### Wybór poziomu {#choosing-a-tier}

```text
domyślnie bezpieczne:         użyj &T
krytyczne wydajnościowo:      użyj &T, pozwól analizie ucieczki awansować do &checked T (lub zapisz &checked T, aby to wymusić)
FFI / ręczne dowody:          użyj &unsafe T wewnątrz unsafe wraz z komentarzem // SAFETY:
```

Zobacz **[Referencje](/pl/docs/language/references)** oraz
**[Wewnętrzną architekturę CBGR](/pl/docs/architecture/cbgr-internals)**, aby poznać
pełne reguły koercji poziomów, kody operacji VBC i szczegóły analizy ucieczki.

## Zmienność {#mutability}

Referencje są domyślnie niemutowalne. Warianty mutowalne:

```verum
&mut T            // mutowalna referencja zarządzana (Poziom 0)
&checked mut T    // mutowalna referencja sprawdzana (Poziom 1)
&unsafe mut T     // mutowalna referencja niebezpieczna (Poziom 2)
```

**Reguły aliasowania**:

- Wiele referencji `&T` może współistnieć — odczyty można swobodnie współdzielić.
- Referencja `&mut T` jest wyłączna — dopóki istnieje, nie może istnieć żadna
  inna referencja do tej samej wartości.

Są to wymagania dotyczące aliasowania. Sprawdzenie generacji potwierdza żywotność
dla walidowanego dostępu; samo w sobie nie ustanawia wyłącznego dostępu ani
poprawnego zwalniania zasobów. Zobacz
**[Referencje → Czas życia zasobów](/pl/docs/language/references#resource-lifetime)**,
aby poznać bieżące ograniczenia czasu życia.

## Surowe wskaźniki {#raw-pointers}

```verum
*const T        // niemutowalny surowy wskaźnik
*mut T          // mutowalny surowy wskaźnik
*volatile T     // odczyt ulotny (MMIO)
*volatile mut T // zapis ulotny (MMIO)
```

Surowe wskaźniki to czyste adresy — bez metadanych rozmiaru, bez czasu życia i bez
sprawdzania generacji. Współpracują z językiem C poprzez bloki `extern "C"` i `ffi`;
dereferencja wymaga `unsafe`.

Wskaźnik na element zwrócony przez funkcję pomocniczą zachowuje swoją pozycję
w tablicy rekordów. Dla wielopolowego rekordu `Reading`, odczyt lub zapis pola
przez `*mut Reading` sięga do tego pola wybranego elementu, a `*const Reading`
pozwala na odczyt pól.

W natywnych kompilacjach na macOS generyczne `ptr_write` może pozostawić
wielopolowy rekord częściowo zainicjowany, gdy jego adres docelowy pochodzi z
`base.offset(i)`. Indywidualne przypisania pól w zaalokowanym elemencie
inicjują rekord niezawodnie na obu poziomach wykonania.

## Alokacja na stercie {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // zwiększa atomowy licznik referencji
```

- **`Heap<T>`** — wyłączna, posiadana na własność alokacja na stercie.
- **`Shared<T>`** — atomowo zliczana referencyjnie, śledzona przez CBGR alokacja
  współdzielona.

Zarówno `Heap<T>`, jak i `Shared<T>` działają w interpreterze VBC oraz podczas
natywnego wykonania AOT.

## Zwalnianie i destruktory {#drops-and-destructors}

Protokół `Drop` definiuje czyszczenie dla posiadanej na własność wartości:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Poprawna własność zasobów określa, który zakres lub wywołanie konsumujące odpowiada
za czyszczenie. Skopiowanie wartości lub przekazanie argumentu przez wartość samo w
sobie nie ustanawia nowego właściciela z niezależnym destruktorem. Kompilator kodu
bajtowego wspiera jawne zwroty afiniczne z udowodnionej bezpośredniej zmiennej lokalnej
oraz ze wspieranych świeżych konstruktorów agregatów. Przekazanie własności do
argumentu funkcji lub metody nie dowodzi własności jej wyniku: zwrócenie tego
wyniku, w tym wewnątrz innego konstruktora, jest odrzucane, dopóki nie zostanie
ustalony producent wyniku niosący zasób. Nieograniczony wynik nadal może zostać
zwrócony, podczas gdy wywołujący sprząta swoje pozostałe zmienne lokalne. Odroczone
lub uciekające czyszczenie również ogranicza te ścieżki powrotu. Ogólne natywne
niszczenie obiektów posiadanych na własność pozostaje objęte
**[ograniczeniami czasu życia zasobów](/pl/docs/language/references#resource-lifetime)**.

## Przeniesienie a kopiowanie {#move-vs-copy}

Dla zwykłych wartości kopiowalnych wspierana kopia z nazwanego miejsca pozostawia
źródło dostępne: `let b = a` daje `b` własną wartość zewnętrzną. Świeża wartość
tymczasowa jest przekazywana bezpośrednio bez dodatkowej kopii. To rozróżnienie
jest niezależne od protokołu `Copy` oraz od przeniesienia zasobów `affine` lub
`linear`; brak `Copy` nie oznacza, że każde przypisanie lub argument automatycznie
przenosi własność.

Przypisanie przez mutowalną referencję zastępuje wartość w slocie wywołującego.
W `*slot = next` zamiana staje się widoczna, zanim uruchomi się destruktor starego
właściciela, a nowy właściciel jest niszczony z końcem własnego czasu życia.
Dotyczy to także sytuacji, gdy inna funkcja przekazuje referencję dalej.
Nadpisanie żywej wartości `linear` utraciłoby jej niespełnione zobowiązanie, więc
mechanizm sprawdzający odrzuca takie przypisanie, w tym przez pole.

Jawne `.clone()` podąża za kontraktem klonowania wybranego typu. Dla zwykłego
rekordu bez zadeklarowanej metody `clone` mechanizm sprawdzający analizuje typy jego
pól, zanim pozwoli maszynie wirtualnej skopiować zewnętrzny rekord. Wyłączna
referencja, zasób afiniczny lub zagnieżdżony rekord z zapisywalną pamięcią
uniemożliwiają takie niejawne klonowanie. Aby nadać zagnieżdżonej wartości
niezależnego właściciela, zdefiniuj metodę `clone`, która konstruuje wartość
zewnętrzną i kopiuje jej posiadane pola. Zadeklarowana metoda z mutowalnym
odbiorcą wymaga wyłącznego dostępu. Klonowanie pole po polu nadal zachowuje jawne
granice współdzielenia: klonowanie `Shared<T>` zachowuje tę samą komórkę, a
kopiowanie referencji zachowuje ten sam obiekt docelowy. Zobacz
**[Wyprowadzenia → Clone](/pl/docs/language/meta/derives#clone)**, aby poznać
odrębne reguły generatora wyprowadzeń.

Synchroniczne wywołania źródłowe z kompletnymi deklaracjami parametrów ustanawiają
właściciela na granicy argumentu. Kopiowalne miejsca zachowują właściciela po
stronie wywołującego poprzez zadeklarowaną kopię wartości; wartości afiniczne
przenoszą własność, a świeże wartości tymczasowe przechodzą bezpośrednio. Zarówno
niemutowalne, jak i mutowalne parametry przekazywane przez wartość są sprzątane
przy powrocie. Zwrócony parametr zachowuje swoje zobowiązanie, natomiast zwrócone
pole lub element są kopiowane, zanim otaczający parametr zostanie posprzątany.
Referencje i surowe adresy nie przenoszą własności swojego obiektu docelowego.

Interpreter kopiuje funkcje oraz puste domknięcia, w tym te przechowywane w
rekordach i wariantach, dopiero po sprawdzeniu rzeczywistego producenta, sygnatury
semantycznej i poświadczenia żywego środowiska; sam typ funkcyjny jest
niewystarczający. Natywne lokalne kopie i wywołania również wymagają dokładnego
producenta z pustym środowiskiem; nadpisania rejestrów, połączenia przepływu
sterowania oraz operacje pośrednie unieważniające te informacje nie mogą ich
ponownie użyć. Ciała domknięć jawnie deklarują swoje środowisko i parametry
użytkownika, niezależnie od wygenerowanych dla nich nazw.

**Ograniczenia implementacji:** niektóre przechwytywane przez środowisko
uruchomieniowe argumenty kolekcji oraz ścieżki inicjalizacji powtórzeń nadal
korzystają ze starszych producentów kopii. Kopiowanie obiektu wywoływalnego wewnątrz
natywnego agregatu pozostaje nieobsługiwane, ponieważ jego ładunek nie przechowuje
jeszcze wymaganego dowodu producenta. Przechwycone środowiska obiektów
wywoływalnych bez udowodnionego cyklu życia własności są odrzucane podczas
kopiowania oraz sprzątania parametrów posiadanych na własność. Natywne sprzątanie
obiektów wywoływalnych nadal wymaga poświadczenia własności środowiska.
Niezgodne konwencje wywołań archiwum są odrzucane przed wykonaniem wybranego ciała;
sama deklaracja nie poświadcza czyszczenia. Granice te nie kwalifikują wszystkich
API kolekcji, cykli życia domknięć ani natywnego niszczenia.

Sprzątanie parametrów nie dowodzi również czasów życia referencji. Mechanizm
sprawdzający może zaakceptować referencję do parametru przekazanego przez wartość
zapisaną w stanie należącym do wywołującego; nie wydłuża to czasu życia parametru.
API obiecujące izolację migawki (snapshot isolation) musi określać, jak traktowane
są referencje, uchwyty współdzielone oraz mutowalne składniki zagnieżdżone; ani
generyczne `.clone()`, ani udana kopia zewnętrzna nie ustanawiają takiej obietnicy.

Pełną specyfikację obniżania (lowering) w VBC i LLVM opisują
**[Kontrakt kopiowania wartości](/pl/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
oraz
**[Kontrakt zwracanej referencji](/pl/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Podsumowanie {#summary}

| Pojęcie | Składnia | Własność / koszt w czasie wykonania |
|---------|----------|-------------------------------------|
| Zwykła wartość | `let b = a;` | Kopiowanie przez wartość (niezależna posiadana pamięć) |
| Typ afiniczny / liniowy | `type affine T`, `type linear T` | W czasie kompilacji wyłącznie przenoszony / wymagający konsumpcji (`0 ns`) |
| Referencja zarządzana (Poziom 0) | `&T`, `&mut T` | Docelowo `< 15 ns` sprawdzenia CBGR (`0 ns` po awansie) |
| Referencja sprawdzana (Poziom 1) | `&checked T`, `&checked mut T` | `0 ns` (bezpieczeństwo udowodnione przez kompilator) |
| Referencja niebezpieczna (Poziom 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (ręczny dowód w `unsafe`) |
| Surowy wskaźnik | `*const T`, `*mut T` | `0 ns`, wymaga `unsafe` |
| Wyłączna alokacja na stercie | `Heap<T>` | 1 alokacja na stercie + nagłówek CBGR |
| Współdzielony uchwyt na stercie | `Shared<T>` | 1 alokacja na stercie + atomowy licznik referencji |

## Wewnętrzna architektura alokacji {#allocation-internals}

Natywny projekt alokacji wykorzystuje **alokator inspirowany mimalloc** o trzech
hierarchicznych skalach dla `Heap<T>`, `Shared<T>` oraz pamięci zapasowej
kolekcji. Generowana alokacja AOT jest zgodna z
**[architekturą bez libc](/pl/docs/architecture/no-libc-architecture)**
(bezpośrednie wywołania systemowe OS na Linux/FreeBSD, `libSystem` na macOS,
`kernel32`/`ntdll` na Windows). Interpreter hosta może korzystać z bibliotek
hosta przy zachowaniu tej samej semantyki wartości i czasu życia. Poniższa
struktura opisuje model alokacji, a nie stabilne ABI reprezentacji.

### Trójpoziomowa hierarchia {#three-tier-hierarchy}

```text
Heap (lokalna dla wątku)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — przypisana do wątku, przechowywana w slocie kontekstu TLS. Posiada
  73 kolejki stron oraz tablicę bezpośredniego dostępu dla alokacji ≤ 1 KiB.
  Brak blokad na szybkiej ścieżce.
- **Segment** — blok 32 MiB oparty na jednym `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Śledzi, które z jego
  512 wycinków × 64 KiB są zatwierdzone (committed), a które zaplanowane do
  opróżnienia.
- **Page** — jedna klasa rozmiaru na stronę. Trzy listy wolnych bloków:
  lokalna dla wątku (`free`), odroczona lokalna (`local_free`) oraz
  międzywątkowa (`xthread_free`, atomowa).

### 73 klasy rozmiarów (4 podprzedziały na oktawę) {#73-size-classes-12-5-spacing}

| Zakres            | Klasy | Odstęp |
|-------------------|-------|--------|
| 8 – 64 B          | 8     | dokładne przedziały co 8 bajtów |
| 80 – 1 024 B      | 16    | logarytmiczny, 4 podprzedziały na oktawę |
| 1 280 B – 64 KiB  | 24    | logarytmiczny, 4 podprzedziały na oktawę |
| 80 KiB – 4 MiB    | 24    | logarytmiczny, 4 podprzedziały na oktawę |
| 5 MiB             | 1     | najwyższy zwykły przedział (`5 242 880` B) |
| > 5 MiB           | —     | przedział `huge` — dedykowany segment |

Klasy alokacji:

| Klasa  | Rozmiar   | Rozmiar strony |
|--------|-----------|----------------|
| small  | ≤ 8 KiB   | 64 KiB |
| medium | ≤ 64 KiB  | 512 KiB |
| large  | ≤ 5 MiB   | dedykowany |
| huge   | > 5 MiB   | dedykowany segment |

### Szybka ścieżka (~7 instrukcji) {#fast-path-7-instructions}

Dla małej alokacji sekwencja jest następująca: załaduj `CURRENT_HEAP` z TLS,
zindeksuj tablicę bezpośredniego dostępu według rozmiaru w słowach, zdejmij głowę
lokalnej dla wątku listy wolnych bloków i zwiększ `used`. Bez operacji atomowych,
bez blokad, bez wywołań systemowych.

### Zwolnienia międzywątkowe {#cross-thread-frees}

Zwolnienie bloku, którego wątkiem macierzystym nie jest wątek bieżący, odkłada
blok na listę `page.xthread_free` za pomocą jednej operacji CAS. Wątek macierzysty
opróżnia tę listę leniwie przy następnej alokacji z tej strony. Utrzymuje to
symetrię ścieżek zwalniania bez odbijania linii pamięci podręcznej przy każdym
zwolnieniu.

### Porzucanie segmentów {#segment-abandonment}

Gdy wątek kończy działanie, jego segmenty są **porzucane**, a nie natychmiast
zwalniane — ich `thread_id` jest ustawiany na 0. Inny wątek zwalniający blok do
porzuconego segmentu może przejąć jego własność przez CAS i odzyskać aktywne
strony segmentu do własnej sterty.

### Leniwe opróżnianie {#lazy-purging}

Gdy strona staje się pusta, jej wycinki trafiają do `purge_mask` ze znacznikiem
czasu. Przebieg opróżniający wywołuje `madvise(MADV_FREE)` (Linux), `MADV_FREE`
(macOS) lub `VirtualFree(MEM_DECOMMIT)` (Windows) po upływie 10 ms okna karencji,
utrzymując pamięć roboczą w rezydencji podczas chwilowych skoków alokacji.

### Integracja z CBGR {#cbgr-integration}

Alokacja zwraca trójkę `(ptr, generation, epoch)`:

- **`ptr`** identyfikuje slot,
- **`generation`** to bazowa generacja strony powiększona o licznik generacji
  bloku,
- **`epoch`** to epoka zapisana podczas inicjalizacji strony (dedykowana duża
  alokacja typu huge używa generacji i epoki w nagłówku swojego segmentu).

`ThinRef<T>` przechowuje `(ptr, generation, epoch_caps)` w 16 bajtach
(`FatRef<T>` zajmuje 32 bajty dla referencji bez ustalonego rozmiaru i
wewnętrznych). Przy dereferencji ścieżka walidacji ładuje atomowo połączone słowo
`generation` i `epoch` nagłówka alokacji i zgłasza pułapkę, jeśli którekolwiek
wzrosło. Zwolnienie bloku inkrementuje generację jego slotu, dzięki czemu każda
zalegająca referencja wykrywa niezgodność przy kolejnej dereferencji.

### Cele wydajnościowe {#performance-targets}

| Operacja                         | Budżet docelowy |
|----------------------------------|-----------------|
| Mała alokacja, gorąca ścieżka    | `< 20 ns` |
| Mała alokacja, zimna (nowa strona) | `< 100 ns` |
| Duża alokacja                    | `< 5 µs` |
| Zwolnienie lokalne dla wątku     | `< 15 ns` |
| Zwolnienie międzywątkowe         | `< 50 ns` |
| Walidacja dereferencji CBGR      | `< 15 ns` (`0 ns` po awansie do `&checked T`) |
| Narzut pamięciowy                | `< 5 %` |

Skalowalność: szybkie ścieżki lokalne dla wątku działają bez rywalizacji do około
32 rdzeni; powyżej tego progu dominuje odzyskiwanie porzuconych segmentów.

## Zobacz także {#see-also}

- **[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)** —
  domyślne kopiowanie przez wartość oraz trójpoziomowe referencje w skrócie.
- **[Referencje](/pl/docs/language/references)** oraz
  **[CBGR](/pl/docs/language/cbgr)** — przewodniki użytkownika po referencjach
  i CBGR.
- **[Liniowość](/pl/docs/language/linearity)** — typy zasobów substrukturalnych
  `affine` i `linear`.
- **[Wewnętrzna architektura CBGR](/pl/docs/architecture/cbgr-internals)** —
  nagłówki, bity uprawnień, przebiegi analizy ucieczki oraz kody operacji VBC.
- **[Kontrakty intrynsyków, kopiowania wartości i ABI](/pl/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** —
  kontrakty kopiowania wartości oraz zwracanej referencji w VBC/LLVM.
- **[Poziomy środowiska uruchomieniowego → koszty pamięciowe](/pl/docs/architecture/runtime-tiers#memory-costs-across-tiers)** —
  rozliczanie kosztów alokatora na poszczególnych poziomach wykonania.
