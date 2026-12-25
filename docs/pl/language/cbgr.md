---
sidebar_position: 12
title: CBGR
description: "Dokumentacja Verum: CBGR."
locale: "pl"
canonicalId: "language/cbgr"
canonicalSha256: "4045b81ce4a3b72c"
slug: "/pl/docs/language/cbgr"
---

# CBGR — referencje generacyjne oparte na uprawnieniach {#cbgr-capability-based-generational-references}

**CBGR** (referencje generacyjne oparte na uprawnieniach) to domyślny
mechanizm bezpieczeństwa pamięci w Verum dla referencji `&T`. Wykrywa
błędy use-after-free oraz double-free w czasie wykonania z narzutem około
**15 nanosekund** na dereferencję — szybciej niż `malloc`, wolniej niż
dostęp do rejestru.

Ta strona wyjaśnia samą ideę. Szczegóły struktur danych znajdziesz w
**[szczegółach wewnętrznych CBGR](/pl/docs/architecture/cbgr-internals)**.

## Problem {#the-problem}

Ręczne zarządzanie pamięcią ulega awarii, gdy dereferencjonujesz wskaźnik
po zwolnieniu jego obiektu. Odśmiecanie pamięci (garbage collection)
rozwiązuje ten problem, odmawiając zwolnienia dopóki nikt nie może dotrzeć
do obiektu; kosztem są skoki opóźnień i utrata kontroli.

Verum chce kontroli _oraz_ bezpieczeństwa. CBGR jest kompromisem.

## Idea w jednym akapicie {#the-idea-in-one-paragraph}

Każda alokacja na stercie nosi mały **nagłówek** z **licznikiem
generacji**. Każda referencja zawiera kopię generacji, dla której została
wydana. Podczas dereferencji środowisko uruchomieniowe porównuje obie
wartości. Jeśli są zgodne, obiekt nadal jest tym samym obiektem, do
którego uzyskałeś referencję, i dostęp następuje. Jeśli się różnią,
obiekt został zwolniony (lub unieważniony) i dostęp zostaje odrzucony.

## Jak wygląda referencja {#what-a-reference-looks-like}

**`ThinRef<T>` — 16 bajtów:**

| Przesunięcie | Rozmiar | Pole            | Przeznaczenie                              |
|-------------:|--------:|-----------------|--------------------------------------------|
|            0 | 8 B     | `pointer`       | adres obiektu                              |
|            8 | 4 B     | `generation`    | licznik z momentu wydania                  |
|           12 | 4 B     | `epoch / caps`  | epoka zasięgu + wektor bitów uprawnień     |

Dla typów bez ustalonego rozmiaru, wycinków (slices), obiektów protokołów
i referencji wewnętrznych środowisko uruchomieniowe używa `FatRef<T>` —
łącznie 32 bajty. Dokłada ono trzy pola ponad `ThinRef`: 8-bajtowe słowo
metadanych (długość dla wycinków, wskaźnik vtable dla `dyn`), 4-bajtowe
przesunięcie (dla referencji wewnętrznych) oraz 4-bajtowe pole
zarezerwowane na wyrównanie i przyszłe zastosowania.

## Jak wygląda nagłówek {#what-a-header-looks-like}

**`AllocationHeader` — 32 bajty, wyrównany do linii pamięci podręcznej (32 bajty), umieszczony bezpośrednio przed ładunkiem obiektu:**

| Przesunięcie | Rozmiar | Pole            | Przeznaczenie                              |
|-------------:|--------:|-----------------|--------------------------------------------|
|            0 | `u32`   | `size`          | rozmiar ładunku w bajtach                  |
|            4 | `u32`   | `align`         | wyrównanie ładunku                         |
|            8 | `u32`   | `generation`    | zwiększany przy zwolnieniu/unieważnieniu   |
|           12 | `u16`   | `epoch`         | epoka zasięgu                              |
|           14 | `u16`   | `capabilities`  | bity uprawnień                             |
|           16 | `u32`   | `type_id`       | identyfikator typu czasu wykonania         |
|           20 | `u32`   | `flags`         | bity mark/pin/frozen                       |
|           24 | `u64`   | `reserved`      | zarezerwowane na przyszłe użycie           |

`generation` (u32) i `epoch` (u16) są ułożone tak, aby mieściły się w
pojedynczym 64-bitowym odczycie atomowym na szybkiej ścieżce; zwolnienie
obiektu zwiększa to słowo z semantyką `Release`, a każdy czytelnik
wykonuje odczyt `Acquire` przed porównaniem. Zobacz
**[architektura → szczegóły wewnętrzne CBGR](/pl/docs/architecture/cbgr-internals#allocationheader)**,
aby poznać dokładny układ bitów.

## Sprawdzenie {#the-check}

```
fn deref(r: ThinRef<T>) -> &T {
    let hdr = header_of(r.pointer);
    if hdr.generation != r.generation {
        panic_use_after_free();
    }
    unsafe { &*r.pointer }
}
```

Trzy odczyty, jedno porównanie, jedno skok warunkowy. W benchmarku
`production_targets` (x86_64, kompilacja release) mierzy się to na
**1,2–1,7 ns** — znacznie poniżej celu projektowego ≤ 15 ns, który
podano w pliku [`CLAUDE.md`](https://github.com/verum-lang/verum/blob/main/CLAUDE.md)
samego projektu (Trzypoziomowy model referencji). Sam mechanizm opisano w
[Architektura → szczegóły wewnętrzne CBGR](../architecture/cbgr-internals.md).

W natywnym AOT Poziomu 1 walidacja w czasie wykonania
(`verum_cbgr_validate_ref`, `verum_cbgr_check`, `verum_cbgr_check_write`,
`verum_cbgr_check_fat`) oraz unieważnianie (`verum_cbgr_invalidate`)
weryfikują przynależność do żywej alokacji pod blokadą koszyka rejestru
alokacji przed odczytaniem pól generacji, epoki lub uprawnień. Zapobiega
to błędom na niezmapowanych lub zwolnionych alokacjach (w tym dużych
stronach odmapowanych przez system operacyjny) i eliminuje współbieżne
wyścigi TOCTOU przy wycofywaniu bez maskowania sygnałów ani
niesprawdzanych odczytów nagłówka po walidacji.

Sprawdzona dereferencja przez `ThinRef<T>.try_deref` lub `deref_thin`
zwraca zasięgowy, afiniczny (`affine`) obiekt `ThinRefGuard<T>`
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` oraz `Drop`). Po
odrzuceniu wskaźników null i braku uprawnienia odczytu publikuje on
wskaźnik hazardu (hazard pointer) z porządkowaniem `SeqCst` przed
przeprowadzeniem pełnej walidacji generacji i epoki na każdym poziomie
wykonania, włączając AOT (bez obejścia sprawdzającego wyłącznie null),
i utrzymuje slot hazardu przez wszystkie odczyty aż do porzucenia,
statycznie wiążąc pochodne pożyczenia z zasięgiem strażnika.
`Heap<T>.drop` oraz `cbgr_dealloc` natychmiast unieważniają generację,
odraczając zniszczenie ładunku i fizyczną dealokację do momentu
zwolnienia aktywnych strażników hazardu i zwalniając pamięć
deterministycznie, gdy ostatni chroniący strażnik zostanie porzucony.

## Dlaczego nie samo sprawdzanie granic? {#why-not-just-bounds-check}

Sprawdzanie granic (bounds checking) zapobiega indeksowaniu poza zakresem;
nie robi nic w sprawie nieaktualnych wskaźników po zwolnieniu. Odwrotnie,
CBGR zapobiega dostępowi przez nieaktualne wskaźniki, ale samo w sobie
nie sprawdza granic indeksów. Są to ortogonalne mechanizmy bezpieczeństwa
— i Verum używa obu.

## Przekręcenie licznika generacji {#generation-wraparound}

Generacje są 32-bitowe. Przy jednej alokacji na obiekt na nanosekundę
przekręcenie zajmuje ~4,3 sekundy. Aby zapobiec ponownemu użyciu generacji,
gdy stare referencje nadal na nią wskazują, alokator wykorzystuje
**epoki**: lokalny dla wątku licznik epoki przesuwa się okresowo naprzód,
a referencje są unieważniane na granicach epok. Jest to obsługiwane
automatycznie przez środowisko uruchomieniowe.

## Bity uprawnień {#capability-bits}

Słowo `epoch / caps` referencji jest podzielone między tożsamość epoki
a **osiem bitów uprawnień**, pochodzących ze stałego zbioru z
**monotonicznym osłabianiem** (uprawnienia można wyłącznie usuwać podczas
przekazywania referencji):

| Bit | Nazwa        | Znaczenie                                                |
|-----|--------------|----------------------------------------------------------|
| 0   | `READ`       | dozwolony odczyt (ustawione dla każdej żywej referencji) |
| 1   | `WRITE`      | dozwolony zapis                                          |
| 2   | `EXECUTE`    | obiekt docelowy jest wywoływalny                         |
| 3   | `DELEGATE`   | można przekazać do innego kontekstu                      |
| 4   | `REVOKE`     | posiadacz może unieważnić pozostałe kopie                |
| 5   | `BORROWED`   | to jest pożyczenie, nie właściciel                       |
| 6   | `MUTABLE`    | semantyka `&mut` (wyłączny dostęp)                       |
| 7   | `NO_ESCAPE`  | wskazówka optymalizacyjna — nie może uciec               |

W ten sposób `Database with [Read]` staje się wartością w czasie
wykonania — referencja `Database` ma wyzerowany bit `Write`, a wywołanie
`Database.write(...)` nie przechodzi sprawdzenia uprawnień, które
składa się z jednego AND oraz jednego skoku (~1 ns).

W czasie kompilacji sprawdzany jest kierunek, a obie strony zostały
zweryfikowane z kontrolą:

    wartość [ReadWrite] tam, gdzie wymagane jest [Read]    zaakceptowano
    wartość [Read] tam, gdzie wymagane jest [ReadWrite]    error<E411>

`ReadWrite` daje `Read` i `Write`, a `Admin` daje wszystko, więc oddanie
uprawnienia nie wymaga żadnej ceremonii — wystarczy przekazać wartość.
Uzyskanie uprawnienia jest odrzucane: „uprawnienie można oddać, nigdy
nabyć”.

W miejscach wywołań osłabianie następuje bezpośrednio na podstawie
zadeklarowanego zestawu uprawnień parametru. Referencje można także
osłabiać jawnie za pomocą `r.attenuate(Capability.ReadOnly)` lub
`r.attenuate(Capability.ReadWrite)`, co koduje autorytatywną maskę bitową
uprawnień CBGR (`READ` lub `READ | WRITE`) i egzekwuje monotoniczne
nierozszerzanie zarówno na Poziomie 0 (interpreter VBC), jak i na
Poziomie 1 (natywne AOT) dla `ThinRef`, `FatRef`, rzutowanych slotów
oraz udostępnionych pożyczeń pól. Osłabienie referencji tylko do odczytu
lub już osłabionej za pomocą `Capability.ReadWrite` nigdy nie odzyskuje
prawa zapisu, a nieobsługiwane uprawnienia lub sfałszowane maski
uprawnień są jawnie odrzucane podczas generacji kodu, dekodowania kodu
bajtowego, dyspozycji Poziomu 0 oraz obniżania Poziomu 1. Lokalne
przyznania pożyczeń tylko do odczytu są także egzekwowane natywnie dla
surowych zapisów o stałej szerokości (`store_byte`, `store_i32`,
`store_i64` oraz surowe `*ptr = value`), dzięki czemu wskaźnik uzyskany
z niemutowalnego pożyczenia nie może ominąć ochrony tylko do odczytu.

## Kiedy sprawdzenie jest pomijane {#when-the-check-is-elided}

Kompilator emituje pełne sprawdzenie CBGR (1,2–1,7 ns) dla `&T`. Nie
emituje **niczego** dla `&checked T` — analiza ucieczki (escape analysis,
jedna z jedenastu analiz czasu kompilacji w `verum_cbgr`) udowodniła,
że sprawdzenie jest zbędne. Dowód jest poświadczony w artefaktach
kompilacji; możesz sprawdzić, które referencje zostały awansowane, za
pomocą:

```bash
$ verum analyze --escape ./src/main.vr
function     total   tier0   tier1   tier2   promoted
process        42       3      39       0          39/42 (92.9%)
tight_loop      8       0       8       0           8/8  (100%)
```

Lub zrzucić pełny pakiet analiz za pomocą `verum analyze --all`. W
idiomatycznym kodzie typowy współczynnik awansu wynosi 60–95 %.

## Wykonanie warstwowe {#tiered-execution}

W interpreterze VBC (kod bajtowy Verum) sprawdzenia CBGR działają
programowo. W backendzie LLVM AOT są obniżane do instrukcji natywnych
i często redukowane przez optymalizator LLVM, gdy sąsiadują ze sobą lub
znajdują się w ciasnych pętlach. W jądrach GPU mechanizm CBGR jest
wyłączony z definicji (jądra działają na osobnej arenie pamięci ze
statycznie sprawdzanymi dostępami).

## Liczby wydajnościowe {#performance-numbers}

Zmierzone na Apple M3 Max, kompilacja release z LTO:

| Operacja | Cykle | Nanosekundy |
|----------|-------|-------------|
| Niesprawdzana dereferencja wskaźnika | 2 | 0.5 |
| Dereferencja `&checked T` | 2 | 0.5 |
| Sprawdzenie CBGR `&T` + dereferencja | 55 | 13.8 |
| Sprawdzenie `&T` + chybienie cache na nagłówku | 220 | 55 |
| Zwolnienie + inkrementacja generacji | 80 | 20 |

Wiersz „chybienie cache” to najgorszy przypadek — nagłówek jest
zaprojektowany tak, aby współdzielić linię pamięci podręcznej z obiektem,
więc w typowych wzorcach dostępu jest już gorący.

## Model mentalny {#mental-model}

Myśl o CBGR jako o **wymianie niewielkiego stałego narzutu przy każdej
dereferencji referencji na całkowitą eliminację całej klasy podatności
CVE**. Przy 1,2–1,7 ns jest to niewidoczne w większości kodu. W gorących
pętlach analiza ucieczki (escape analysis) usuwa to sprawdzenie. W kodzie,
gdzie nie może tego zrobić, możesz jawnie zażądać `&checked T` i pozwolić
kompilatorowi wskazać, co wymaga refaktoryzacji.

## Zobacz także {#see-also}

- **[Referencje](/pl/docs/language/references)** — trzy poziomy z
  perspektywy użytkownika.
- **[Szczegóły wewnętrzne CBGR](/pl/docs/architecture/cbgr-internals)** —
  środowisko uruchomieniowe, algorytm analizy ucieczki (escape analysis)
  i szczegóły implementacji.
- **[Narzędzia → analyze](/pl/docs/tooling/cli)** — uruchamianie raportu
  awansu CBGR.
