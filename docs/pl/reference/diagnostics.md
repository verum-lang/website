---
title: Kody diagnostyczne
description: "Kody diagnostyczne, na które najprawdopodobniej natrafisz, ich znaczenie oraz najczęstsze przyczyny."
locale: "pl"
canonicalId: "reference/diagnostics"
canonicalSha256: "824d8c73cf220b0c"
slug: "/pl/docs/reference/diagnostics"
---

# Kody diagnostyczne {#diagnostic-codes}

Każdy komunikat diagnostyczny kompilatora niesie ze sobą stabilny kod:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
  --> src/main.vr:5:18
   │
 5 │     let y: Int = xs;
   │                  ^^
```

Ta strona omawia kody, na które najprawdopodobniej natrafisz, a nie wszystkie z
nich — własny rejestr kompilatora zawiera znacznie więcej pozycji, a polecenie
`verum explain <code>` wypisuje opis dowolnego kodu, niezależnie od tego, czy
został tu wymieniony.

Kody są pogrupowane według kategorii, a zakres liczbowy wskazuje, która faza
odrzuciła program. Często to wystarczy, aby wiedzieć, gdzie szukać: `E1xx`
oznacza, że kompilator nie mógł odnaleźć nazwy, więc problemem jest `mount` lub
literówka; `E4xx` oznacza, że znalazł wszystko, lecz typy się nie zgadzają.

| Zakres | Kategoria | Faza |
|--------|-----------|------|
| `E0xx` | Parsowanie | Analiza leksykalna i składniowa |
| `E1xx` | Rozwiązywanie nazw | Wiązanie nazw z deklaracjami |
| `E2xx` | Moduły | Rozwiązywanie `mount` i widoczność |
| `E3xx` | Pamięć | CBGR: przeniesienia, zapożyczenia, czasy życia |
| `E4xx` | Typy | Wnioskowanie, unifikacja, protokoły |
| `E5xx` | Weryfikacja | Kontrakty, uściślenia, SMT |
| `E6xx` | Konteksty | System zależności `using [...]` |
| `E7xx` | Asynchroniczność | Future, zadania, anulowanie |
| `E8xx` | FFI | Granica z kodem obcym i ABI |
| `E9xx` | Wewnętrzne | Błędy kompilatora — prosimy o zgłoszenie |

## Kody czterocyfrowe używają innego schematu {#four-digit-codes-are-a-different-scheme}

Kod zawierający CZTERY cyfry po literze `E` nie podlega powyższej tabeli, a
odczytywanie go tak, jakby jej podlegał, skieruje Cię do niewłaściwej fazy:
`E0101` to błąd **pamięci**, a nie błąd parsowania.

    error<E0101>: use-after-free detected          ← pamięć, nie E0xx parsowanie
    error<E0900>: denied lint: unstable intrinsic  ← lint, kategoria, dla której
                                                     tabela trzycyfrowa w ogóle
                                                     nie ma zakresu

| Zakres | Kategoria | Kody | Przykład |
|--------|-----------|------|----------|
| `E00xx` | Parsowanie / Wewnętrzne | 11 | `E0001` oczekiwano ciała funkcji lub średnika |
| `E01xx` | Pamięć | 3 | `E0101` wykryto użycie po zwolnieniu (use-after-free) |
| `E02xx` | Typy | 5 | `E0203` typ błędu operandu `?` nie ulega konwersji |
| `E03xx` | Typy / Konteksty / Weryfikacja | 19 | `E0307` zaawansowane ograniczenie protokołu niespełnione |
| `E04xx` | Moduły / Nazwy / Parsowanie / Typy | 9 | `E0401` rozruch biblioteki standardowej nie mógł rozwiązać interfejsu modułu |
| `E05xx` | Lint / Weryfikacja | 2 | `E0500` odrzucona reguła lintera (ogólna) |
| `E06xx` | Typy | 2 | `E0601` niewyczerpujące wzorce |
| `E07xx` | Konteksty / Wewnętrzne | 3 | `E0700` generowanie kodu VBC otrzymało nieprawidłową postać wejściową |
| `E08xx` | Konteksty / Wewnętrzne | 4 | `E0800` monomorfizacja VBC otrzymała nieprawidłową postać wejściową |
| `E09xx` | Lint | 7 | `E0900` odrzucona reguła lintera: niestabilna funkcja wewnętrzna |
| `E10xx` | Lint | 6 | `E1000` odrzucona reguła lintera: nieużywany etap |

## Rodzina parsowania jest szesnastkowa {#the-parse-family-is-hexadecimal}

Czterdzieści osiem kodów zawiera LITERĘ tam, gdzie spodziewasz się cyfry —
od `E0A0` do `E0E2`. Nie są to literówki. Rodzina parsowania jest numerowana w
systemie SZESNASTKOWYM i była tak numerowana od początku: `E010` to błąd
parsowania 16, a nie 10, zaś `E0E2` to błąd parsowania 226. Poniżej `E0A0`
każdy kod zapisany jest wyłącznie cyframi, więc nic na stronie nie zdradza
podstawy systemu — dlatego rodzina ta czyta się jak dziesiętna aż do momentu,
gdy przestaje.

Każdy z tych 48 kodów jest błędem parsowania, więc wiersz `E0xx` z pierwszej
tabeli nadal jest właściwym miejscem odniesienia.

    error<E0E2>: Parse error: 'assert!' is Rust macro syntax, not valid in Verum
      help: did you mean `assert(...) (without !)`?

| Zakres | Liczba | Pierwszy | Ostatni |
|--------|--------|----------|---------|
| `E0Axx` | 13 | `E0A0` throw bez wyrażenia | `E0AC` nieprawidłowe yield |
| `E0Bxx` | 16 | `E0B0` niedomknięty nawias kątowy argumentów typu generycznego | `E0BF` nieprawidłowy operator jednoargumentowy |
| `E0Cxx` | 10 | `E0C0` brakujący ciąg znaków w literałie znakowanym | `E0C9` nieprawidłowy wzorzec let |
| `E0Dxx` | 6 | `E0D0` końcowy separator | `E0D5` puste parametry kształtu |
| `E0Exx` | 3 | `E0E0` użyto słowa kluczowego języka Rust | `E0E2` składnia makra języka Rust |

Zakres `E0Exx` to zakres migracji z języka Rust i liczy dokładnie trzy kody —
słowo kluczowe Rusta (`E0E0`), nazwa typu Rusta (`E0E1`), wywołanie makra
`name!(...)` (`E0E2`). Są to jedyne trzy kody w całym rejestrze, których opis
w ogóle wspomina o języku Rust.

Rejestr zawiera łącznie 361 kodów — 202 trzycyfrowe, 111 czterocyfrowych i 48
szesnastkowych. Poniższe sekcje omawiają rodziny trzycyfrowe, z którymi
stykają się zwykłe programy; dla dowolnego kodu z któregokolwiek z trzech
schematów polecenie `verum explain <code>` wypisuje jego wpis, a dla `E0E2`
wypisuje całą tabelę mapowania z języka Rust na Verum.

## Parsowanie — `E0xx` {#parse-e0xx}

| Kod | Znaczenie | Emitowany? |
|-----|-----------|------------|
| `E001` | niezamknięty literał znakowy | tak |
| `E002` | nieprawidłowa sekwencja ucieczki (escape) | tak |
| `E003` | nieprawidłowy literał liczbowy | tak |
| `E004` | pusty literał znakowy | tak |
| `E005` | nieprawidłowa składnia interpolacji | tak |
| `E006` | nieznany token/znak | tak |
| `E007` | nieprawidłowy literał zmiennoprzecinkowy | **nie** |

`E007` to wpis w rejestrze bez miejsca emisji: źle sformułowana liczba
zmiennoprzecinkowa jest zgłaszana przez kod literału całkowitego lub przez
`E001` dla następującego po niej tokenu. Jest tu przytoczony, ponieważ taki kod
istnieje i czytelnik szukający go powinien dowiedzieć się o tym fakcie, a nie
zastanawiać, dlaczego nigdy się nie pojawia.

Błąd parsowania wart osobnego wyróżnienia, ponieważ za pierwszym razem brzmi
dziwnie: umieszczenie literału rekordowego bezpośrednio jako badanego wyrażenia
w `match` sprawia, że parser interpretuje `{` literału jako ciało `match`.

```verum
match Shape.Rect { w: 3, h: 4 } { ... }   // E087 / E018
let s = Shape.Rect { w: 3, h: 4 };        // najpierw zwiąż
match s { ... }
```

## Rozwiązywanie nazw — `E1xx` {#name-resolution-e1xx}

| Kod | Znaczenie | Emitowany? |
|-----|-----------|------------|
| `E100` | niezdefiniowana zmienna | tak |
| `E101` | nie znaleziono typu — w zakresie nie ma deklaracji o tej nazwie | tak |
| `E102` | nieprawidłowa liczba argumentów funkcji lub metody | tak |
| `E103` | nie znaleziono pola w typie | tak |
| `E104` | zduplikowana definicja | **nie** |
| `E105` | niejednoznaczna nazwa — może odnosić się do kilku protokołów lub być zaimportowana z więcej niż jednego modułu | tak |
| `E106` | nierozwiązany symbol zastępczy typu | tak |

`E104` nie ma miejsca emisji — ponowna deklaracja jest zgłaszana przez kody
typów. Wcześniej w tej tabeli brakowało `E106`, a kod ten rzeczywiście występuje:
otrzymujesz go, gdy typ jest *przywoływany, ale nigdy nie zdefiniowany*, w
odróżnieniu od `E101` (niezdefiniowany typ w miejscu użycia).

`E102` obejmuje również wywołanie funkcji ze zbyt małą liczbą argumentów —
komunikat podaje arność:

```
error<E102>: Function requires at least 5 arguments, got 4 (calling `verify_pss_prehashed`)
```

`E103` należy przeczytać uważnie, gdy nazwa pola *wygląda* poprawnie. Oznacza
on, że typ nie posiada takiego pola — zwykle chodzi o zmianę nazwy, za którą
miejsce wywołania nie nadążyło (`pre_release` kontra `prerelease`, `peer_addr`
kontra `peer`).

## Moduły — `E2xx` {#module-e2xx}

| Kod | Znaczenie | Emitowany? |
|-----|-----------|------------|
| `E200` | nie znaleziono importu | **nie** — zob. niżej |
| `E201` | cykliczny import | tak |
| `E202` | błąd widoczności — wskazany element nie jest widoczny z tego modułu | tak |
| `E203` | nie znaleziono modułu | **nie** — zob. niżej |
| `E204` | cykliczna zależność stałych | tak |

:::note{title="Brakujące importy i moduły są zgłaszane jako E401 i E402"}
`E201` (cykliczny import), `E202` (błąd widoczności — egzekwujący prywatność
modułów i pól) oraz `E204` (cykliczna zależność stałych) są aktywnie emitowane
przez mechanizm sprawdzania typów.

`E200` i `E203` to wpisy w rejestrze bez miejsc emisji. Brakujące moduły i
brakujące importowane symbole są zamiast tego zgłaszane pod kodami typów `E4xx`:

```verum
mount core.zzz.nothing;                      // error<E402>: module `core.zzz` not found
mount core.collections.list.{NoSuchSymbol};  // error<E401>: cannot find `NoSuchSymbol` in module …
```

Jeśli zobaczysz `E402` dla brakującego modułu lub `E401` dla brakującego symbolu
w instrukcji `mount`, zajrzyj do poniższej tabeli `E4xx` — kody te niosą
wiele znaczeń oprócz błędów wyszukiwania modułów.
:::

W przypadku `E202` na [polu rekordu](/pl/docs/language/types#field-visibility),
użyj publicznego konstruktora fabrycznego lub akcesorów tego typu. Jeśli
kompilator zgłosi brakujące
[metadane widoczności](/pl/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility),
przebuduj deklarujący pakiet (cog) ze źródeł.

## Pamięć — `E3xx` {#memory-e3xx}

| Kod | Znaczenie |
|-----|-----------|
| `E310` | konflikt zapożyczenia; także użycie po przeniesieniu, nieprawidłowy indeks oraz referencja `&checked`, która może uciec |
| `E311` | pole już zapożyczone — nie można zapożyczyć, gdy jego pole jest zapożyczone |
| `E312` | błąd czasu życia |
| `E313` | nie można przenieść wartości, gdy jest zapożyczona |
| `E314` | konflikt zapożyczenia |
| `E302` | wartość afiniczna użyta w pętli |
| `E303` | wartość liniowa nie została skonsumowana dokładnie raz |
| `E304` | wartość afiniczna użyta więcej niż raz |
| `E305` | użycie niezainicjalizowanej lub częściowo zainicjalizowanej wartości |
| `E306` | naruszenie uprawnień |
| `E320` | alokacja na stosie przekracza bezpieczny limit |
| `E321` | wykryto nieograniczoną rekurencję |
| `E370` | naruszenie dodatniości w typie rekurencyjnym |

Zobacz [CBGR](../language/cbgr.md), aby zapoznać się z trójpoziomowym modelem
referencji egzekwowanym przez te komunikaty diagnostyczne.

## Typy — `E4xx` {#type-e4xx}

Cztery z nich niosą więcej niż jedno znaczenie. Tabela podaje własne
sformułowania rejestru, ponieważ zazwyczaj to drugie znaczenie jest tym, na
które natrafisz:

| Kod | Znaczenie |
|-----|-----------|
| `E400` | niezgodność typów |
| `E401` | nie znaleziono nazwy we wskazanym module; także nieprawidłowe przypisanie lub rzutowanie |
| `E402` | **nie znaleziono modułu**; także nie zaimplementowano `Send` oraz mieszana arytmetyka `Int`/`Float` |
| `E403` | typ nieskończony (samoreferencyjny); także nie zaimplementowano `Sync` oraz niezdefiniowana funkcja |
| `E404` | wywnioskowany typ nie jest w pełni określony — dodaj adnotację; także brakująca implementacja protokołu oraz nieznane pole lub metoda |
| `E405` | metoda protokołu nie została zaimplementowana |
| `E406` | niepowodzenie wnioskowania typów |
| `E407` | typ rekurencyjny bez pośrednictwa |
| `E408` | niezgodność arności zależnego argumentu wartościowego |
| `E412` | wartość nie jest funkcją |
| `E413` | niezgodność stałego parametru generycznego |
| `E414` | niejednoznaczny typ: niemożliwy do wywnioskowania bez szerszego kontekstu |
| `E415` | nazwa nie jest typem |
| `E416` | użyto `?` poza funkcją |
| `E417` | cykl wśród definicji typów |
| `E418` | typ egzystencjalny ucieka ze swojego zakresu |
| `E419` | niespełnione ograniczenie egzystencjalne |
| `E420` | niezgodność rodzaju (kind) |
| `E421` | niezgodność arności konstruktora typu |
| `E422` | nie można rozwiązać typu skojarzonego |
| `E423` | niejednoznaczny typ skojarzony |
| `E424` | naruszenie negatywnego ograniczenia |
| `E425` | nakładanie się specjalizacji |
| `E426` | niespełnione ograniczenie wyższego rodzaju |
| `E429` | wzorzec obalalny (refutable) w pozycji, która musi zawsze pasować |

`E400` obejmuje niezgodności typów wartości, uprawnień referencji i własności
wywoływalnych, a także błędy brakującej metody oraz nierozwiązanego odbiorcy
podczas sprawdzania typów metod.

### `E429` — wzorzec musi pasować {#e429-the-pattern-has-to-match}

Trzy pozycje wiążą dokładnie raz wobec dokładnie jednej wartości, więc wzorzec
użyty w tym miejscu musi pasować za każdym razem: parametr funkcji (dopasowywany
do wszystkiego, co przekaże wywołujący), zwykłe `let` oraz klauzula `let`
wyrażenia listowego/zbiorowego (wiązana raz na wiersz).

```verum
let n = 5;
let 7 = n;                       // E429: literał dopasowuje jedną wartość z wielu
let 1..=9 = n;                   // E429: zakres, ten sam zarzut
let 1 | 2 = n;                   // E429: wzorzec alternatywy, jedna z gałęzi może zawieść

set{ y for x in xs let 7 = x }   // E429: klauzula wiąże raz na wiersz
```

Przypadek obalalny ma własną formę — `let … else { … }` — natomiast wyrażenie
komprehensyjne filtruje za pomocą klauzuli `if`, ZANIM zwiąże zmienną:

```verum
let Maybe.Some(x) = v else { return; };            // poprawnie

set{ pair.1
     for email in addresses
     if email.split_once(&"@") is Maybe.Some(_)    // najpierw filtruj
     let pair = email.split_once(&"@").unwrap() }  // potem zwiąż
```

:::caution{title="Wzorzec wariantu nie jest jeszcze wyłapywany"}
`let Maybe.Some(x) = v;` bez `else` jest nadal akceptowane i wiąże niesprawdzony
ładunek — odczytanie pola z `x` powoduje wtedy dereferencję wartości null.
Rozstrzygnięcie obalalności dla wariantu wymaga rozwiązanego typu, a sprawdzenie
zgłaszające E429 działa na składni wzorca: jednowariantowy newtype rozpakowany
po nazwie (`let UserId(n) = id;`) zawsze pasuje i musi pozostać legalny. Dopóki
ta druga połowa nie zostanie wdrożona, pisz `let … else` zawsze, gdy typ ma
więcej niż jeden wariant.
:::

Kodu o trzech znaczeniach nie da się wyszukać tak, jak zakłada ta strona —
czyta się komunikat, a nie numer. To przeciążenie jest powodem, dla którego
powyższe `E200`/`E203` są martwe: ich warunki włączono do `E401`/`E402`, a
przestrzeń nazw modułów pozostawiono.

W przypadku `E400` przeczytaj komunikat, aby ustalić, jakie informacje o typie
są dostępne.

**Kompilator nie może wywnioskować typu odbiorcy.** W `item.consume()` odbiorcą
jest `item`. Sprawdź jego definicję pod kątem wcześniejszego błędu. Jeśli
wywołanie w inicjalizatorze zawiodło, najpierw napraw to wywołanie i sprawdź
ponownie. Jeśli odbiorcą jest nieograniczony parametr domknięcia, podaj jego
typ. Gdy komunikat wymienia konkretny typ i brakującą metodę, sprawdź pisownię
metody oraz protokoły w zakresie.

**Niezgodność typów** podaje typ oczekiwany oraz typ wytworzony przez
wyrażenie. Do typowych przypadków należą poniższe sytuacje.

**Kontener nie jest swoim elementem.**

```verum
let mut xs: List<Int> = List.new();
let y: Int = xs;
// error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
```

Indeksowanie zwraca element — `let y: Int = xs[0];` — a `xs.len()` zwraca
liczbę elementów. Kolekcja nigdy nie zastępuje liczby całkowitej. Zob.
[Znaczniki koercji](../language/coercion-markers.md), aby dowiedzieć się, które
typy mogą zastępować inne i dlaczego kontenery są z tego wyłączone.

**Typ sumaryczny nie jest swoim ładunkiem.**

```verum
let m: Maybe<Int> = xs.first();
let z: Int = m;
// error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
```

Rozpakuj go świadomie — `match`, `unwrap_or`, `?` — aby przypadek braku miał
odpowiedź.

**Podwójnie opakowane `Maybe`.**

```verum
fn head(xs: &List<Int>) -> Maybe<Int> {
    Maybe.Some(xs.first())   // xs.first() ma JUŻ typ Maybe<Int>
}
// error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

Rozwiązaniem jest bezpośrednie zwrócenie `xs.first()`.

**Wywołanie pośrednie wymaga rozwiązanej sygnatury.**

Gdy kompilator nie może określić typu przechowywanej funkcji, komunikat
diagnostyczny wskazuje parametr przez jego pozycję liczoną od jeden lub
wskazuje typ zwracany. Sprawdź argumenty typu przekazane podczas tworzenia lub
wywoływania funkcji. W przypadku nierozwiązanego typu skojarzonego sprawdź,
która implementacja protokołu go dostarcza. Limit zagnieżdżenia lub rozmiaru typu
oznacza, że kompilator nie mógł dokończyć sprawdzania sygnatury.

**Natywny dostęp do tablicy wymaga znanego układu pamięci.**

Tablica o stałym rozmiarze może używać spakowanego składowania lub reprezentacji
listy. Aby odczytać jej długość lub uzyskać dostęp do elementu, kompilator
natywny musi wiedzieć, który układ dociera do tej operacji. Sprawdź wartości
zwracane w każdej gałęzi oraz argumenty przekazane do funkcji wymienionej w
komunikacie diagnostycznym.

W przypadku błędu wewnątrz funkcji numer instrukcji VBC jest pozycją liczoną od
zera w kodzie bajtowym tej funkcji. Komunikat wspominający o sprawdzaniu
parametrów wskazuje zamiast tego układ przychodzącego argumentu. Zgłaszając
awarię, dołącz nazwę funkcji oraz pełny komunikat diagnostyczny.

**Ograniczenie obiektu wywoływalnego jest oddzielone od jego obserwowanych własności.**

Gdy ograniczenia własności obiektów wywoływalnych nie zgadzają się, komunikat
diagnostyczny pokazuje zarówno wymagane ograniczenie, jak i dostępne informacje
o ciele. Na przykład `bound: excludes {Async}` obiecuje wykonanie synchroniczne,
natomiast `bound: unrestricted` nie daje takiej obietnicy. `observed: unknown`
oznacza, że nie ustalono żadnego skończonego zbioru własności ciała; nie oznacza
to, że wiadomo, iż funkcja jest asynchroniczna lub synchroniczna. Górne
ograniczenie takie jak `bound: at most {Async}` zezwala na tę własność bez
twierdzenia, że została zaobserwowana. Znane `observed: {Async}` jest
wyświetlane z prefiksem `async fn`, a znane `observed: Pure` nie ma własności
asynchronicznej.

Te adnotacje w nawiasach kwadratowych są dowodem diagnostycznym, a nie składnią
źródłową. Wywołanie zwrotne o nieznanych własnościach nadal nie może spełnić
ograniczenia wykluczającego `Async`. Zob. [Funkcje](../language/functions.md), aby
poznać adnotacje obiektów wywoływalnych.

`E407` oznacza, że typ zawiera samego siebie bez pośrednictwa — wartość tego
typu wymagałaby nieskończonego rozmiaru. Wstaw `Heap<T>`, który umieszcza
rekurencyjne wystąpienie za alokacją:

```verum
type Tree is Leaf(Int) | Node { left: Heap<Tree>, right: Heap<Tree> };

let left: Tree = Tree.Leaf(1);
let right: Tree = Tree.Leaf(2);
let t = Tree.Node { left: Heap.new(left), right: Heap.new(right) };
match t {
    Leaf(v)             => print(v),
    Node { left, right } => print(0),
}
```

Zauważ, że rekurencyjne *przejście* po takim drzewie wymaga otwarcia `Heap`
przed przekazaniem dziecka dalej — przekazanie `left` tam, gdzie oczekiwane
jest `&Tree`, daje `E400`, a nie `E407`.

## Weryfikacja — `E5xx` {#verification-e5xx}

| Kod | Znaczenie |
|-----|-----------|
| `E500` | naruszenie kontraktu |
| `E501` | nieprawidłowy predykat uściślający; także: metafunkcja zadeklarowana jako czysta ma skutki uboczne |
| `E502` | metafunkcja używa kontekstów czasu wykonania, które nie są dostępne w czasie kompilacji |
| `E503` | czysta funkcja ma skutki uboczne |
| `E504` | `.await` użyte poza kontekstem asynchronicznym |
| `E505` | funkcja korekurencyjna nie jest produktywna |
| `E506` | metaargument narusza swoje uściślenie |

`E501` **jest** odrzuceniem Twojego programu, a ten akapit mówił dawniej coś
odwrotnego — że solverowi skończył się budżet. Takie było sformułowanie
rejestru, a nie kompilatora. Kod ma dokładnie dwa miejsca emisji i żadne nie
wspomina o przekroczeniu limitu czasu:

```
grep -rn 'invalid refinement predicate' crates/verum_types/src/lib.rs
grep -rn 'must be pure but has side effects' crates/verum_types/src/lib.rs
```

Wyszukiwanie samego kodu za pomocą grep jest oczywistym poleceniem i zarazem
błędnym: `.code("E501")` i niesiony przez nie komunikat leżą w różnych wierszach,
więc wyszukiwanie zorientowane na wiersze pokazuje kod bez tekstu albo tekst
bez kodu. Dwa powyższe komunikaty to właśnie to, co budują miejsca emisji.

Czytaj go więc jako „sam predykat nie jest prawidłowym uściśleniem” albo jako
naruszenie czystości w metafunkcji. Zob.
[Typy uściślające](../language/refinement-types.md).

`E504` poprawiono w tym samym przebiegu i z tego samego powodu. Rejestr
nazywa go „postcondition not established”; jego jedyny producent w mechanizmie
sprawdzania typów zgłasza

> `` `.await` can only be used inside an async context (async fn, async
> block, or async closure) ``

co jest właśnie tym, co czytelnik faktycznie zobaczy. Ten kod jest niewidoczny
dla bramki kodów błędów witryny, ponieważ komunikat jest składany jako
`format!("E504: {}", message)` z tekstem dostarczanym z zewnątrz — warto o tym
wiedzieć, jeśli polegasz na tej bramce przy wyłapywaniu tej klasy błędów.

## Konteksty — `E6xx` {#context-e6xx}

| Kod | Znaczenie | Emitowany? |
|-----|-----------|------------|
| `E600` | kontekst nie został dostarczony | tak |
| `E601` | konflikt kontekstów | **nie** |
| `E602` | cykl kontekstów | **nie** |
| `E603` | niezgodność kontekstów | tak |
| `E604` | kontekst niedozwolony w tym miejscu | tak |
| `E605` | niezdefiniowany kontekst | tak |
| `E606` | kontekst nie ma takiej metody | tak |
| `E607` | nieprawidłowy podkontekst | tak |
| `E608` | użyto wykluczonego kontekstu | tak |
| `E609` | przechodnie naruszenie kontekstu negatywnego | tak |
| `E610` | protokół niebędący kontekstem w klauzuli `using` | tak |
| `E611` | bezpośrednie naruszenie kontekstu negatywnego | tak |
| `E612` | konflikt aliasów kontekstu | tak |
| `E613` | kontekst użyty, ale niezadeklarowany w sygnaturze funkcji | tak |

`E600` oznacza, że funkcja zadeklarowana z `using [Database]` została wywołana
z zakresu bez `provide` dla tego kontekstu. Zob.
[System kontekstów](../language/context-system.md).

`E601` i `E602` są raczej zarezerwowane niż aktywne. Oba były niegdyś
emitowane — ale dla warunków należących do innych kategorii: `E601` zgłaszał
naruszenie widoczności, a `E602` niejednoznaczną nazwę, a żaden z nich nie jest
błędem kontekstu. Obecnie zgłaszają się pod kodami, które już je oznaczały:
[`E202`](#module-e2xx) oraz [`E105`](#name-resolution-e1xx), dzięki czemu
kontrakt zakresów otwierający tę stronę — `E1xx` dla nazwy, `E6xx` dla systemu
kontekstów — obowiązuje również dla nich. Dziś nic nie emituje `E601` ani `E602`.

## Asynchroniczność — `E7xx`, FFI — `E8xx`, Wewnętrzne — `E9xx` {#async-e7xx-ffi-e8xx-internal-e9xx}

:::warning{title="Żaden z tych dziewięciu nie ma miejsca emisji"}
każdy poniższy kod jest wpisem w rejestrze, którego nie produkuje żadna część
kompilatora. Trzy całe kategorie są raczej zarezerwowane niż aktywne.

| Kod | Znaczenie | Emitowany? |
|-----|-----------|------------|
| `E700` | future anulowane niespodziewanie | nie |
| `E701` | naruszenie granicy asynchroniczności | nie |
| `E702` | błąd dołączenia zadania | nie |
| `E800` | niebezpieczne naruszenie FFI | nie |
| `E801` | niezgodność ABI | nie |
| `E802` | dereferencja wskaźnika null w FFI | nie |
| `E803` | nieprawidłowy typ stałego operandu wstawki asemblerowej | tak |
| `E804` | wyjściowy operand wstawki asemblerowej nie jest l-wartością | tak |
| `E808` | zduplikowane `provide` dla jednego kontekstu | tak |
| `E900` | wewnętrzny błąd kompilatora | nie |
| `E901` | asercja kompilatora nie powiodła się | nie |
| `E902` | nieoczekiwany stan kompilatora | nie |

Są wymienione, ponieważ znajdują się w rejestrze i `verum --explain` udzieli
dla nich odpowiedzi — a nie dlatego, że program może je wywołać. Niewłaściwe
użycie asynchroniczności lub pomyłka FFI ujawniają się dziś jako zwykły błąd
typu `E4xx`, a awaria wewnętrzna jako panika ze śladem stosu zamiast
zakodowanego komunikatu diagnostycznego.

`make check-doc-error-codes` utrzymuje to na poziomie czternastu
przywoływanych, lecz nieemitowanych kodów, dzięki czemu lista nie może po cichu
rosnąć.
:::

`E9xx`, jeśli kiedykolwiek się pojawi, jest błędem kompilatora, a nigdy
problemem w Twoim programie. Zgłoś go z najmniejszym wejściem, które go
odtwarza.

## Czytanie komunikatu diagnostycznego {#reading-a-diagnostic}

Opłacają się trzy nawyki:

1. **Zacznij od najwcześniej zawodzącego wyrażenia.** W przypadku niezgodności
   typów porównaj `expected` z `found`. Konieczna może być zmiana albo
   adnotacji, albo wyrażenia. Jeśli późniejsze wywołanie metody nie ma
   wywnioskowanego typu odbiorcy, sprawdź je ponownie po naprawieniu
   wcześniejszego wyrażenia.
2. **Ufaj znacznikowi karetki bardziej niż całemu wierszowi.** Wiersze
   kontekstowe są pokazywane dla orientacji; `^^^^` wskazuje podwyrażenie,
   które zawiodło.
3. **`E1xx` przed `E4xx` zazwyczaj je wyjaśnia.** Nazwa, której kompilator nie
   mógł rozwiązać, degraduje wszystko poniżej niej. Napraw pierwszy komunikat
   diagnostyczny i uruchom ponownie przed czytaniem reszty.
