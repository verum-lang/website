---
sidebar_position: 3
title: "Kod bajtowy VBC"
description: "Dokumentacja Verum: Kod bajtowy VBC."
locale: "pl"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/pl/docs/architecture/vbc-bytecode"
---

# VBC — kod bajtowy Verum {#vbc-verum-bytecode}

VBC (kod bajtowy Verum) to ujednolicona reprezentacja pośrednia języka Verum. Każdy program
jest obniżany do VBC; stąd interpreter wykonuje go bezpośrednio (Poziom 0)
lub backend AOT obniża go do LLVM IR (Poziom 1). Ten sam format modułu
przenosi również jądra GPU obniżane przez MLIR do PTX / HSACO /
SPIR-V / Metal.

## Szybki start {#quick-start}

Uruchom zwięzłe jądro z pętlą i rozgałęzieniem na Poziomie 0 (`verum run --interp`) albo zbadaj jego obniżony rejestrowy kod bajtowy poleceniem `verum build --emit-vbc`:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Założenia projektowe {#design-goals}

1. **Jedno IR** — VBC jest jednocześnie kodem bajtowym i celem obniżania;
   w głównym potoku nie ma osobnego MIR.
2. **Typowanie** — każda wartość i rejestr mają typ, który weryfikator może
   sprawdzić.
3. **Świadomość CBGR** — sprawdzenia generacji / epoki / uprawnień są
   jawnymi kodami operacji (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), dzięki czemu decyzje o poziomach przetrwają całą
   drogę aż do backendu.
4. **Świadomość kubiczna** — typy ścieżek i transporty mają kody operacji,
   które generator kodu wymazuje do identyczności w kompilacjach wydaniowych.
5. **Przenośność** — możliwość serializacji na potrzeby dystrybucji (skompilowane
   archiwa `.vbca` przenoszą VBC + metadane + opcjonalne certyfikaty dowodów).

## Inspekcja VBC w praktyce {#inspecting-vbc}

| Cel | Polecenie | Uwagi |
|---|---|---|
| Bezpośrednie wykonanie w interpreterze VBC Poziomu 0 | `verum run --interp src/main.vr` | Pomija generację kodu LLVM, zapewniając podsekundowy cykl edycja–uruchomienie |
| Sprawdzenie wersji formatu VBC kompilatora i zgodności archiwów | `verum vbc-version <ARCHIVE>` | Wypisuje wersję schematu/formatu VBC archiwum `.vbca` |
| Pomiar czasów poszczególnych faz kompilacji (w tym obniżania do VBC) | `verum build --timings` | Rozbija czasy na parsowanie, sprawdzanie typów, obniżanie do VBC i generację kodu LLVM |
| Inspekcja decyzji o promocji poziomów referencji CBGR | `verum analyze --escape` | Pokazuje, które referencje `&T` są promowane z `Ref` do `RefChecked` |

## Mapa kodów operacji {#opcode-map}

W VBC zadeklarowano **249 głównych kodów operacji** oraz **973 podkody** w **20 tablicach rozszerzeń** (`crates/verum_vbc/src/instruction.rs`).
Liczby te obejmują również zarezerwowane wpisy.

Bajt `0x82` jest zarezerwowany w tabeli głównych kodów operacji. Wpis w pamięci podręcznej nie może wskazywać funkcji do wywołania.

| Zakres         | Rodzina                     | Reprezentatywne kody operacji |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F    | Ładowanie / przenoszenie / konwersja | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Arytmetyka całkowitoliczbowa i rozszerzenia | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Arytmetyka zmiennoprzecinkowa i rozszerzenia | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Operacje bitowe + arytmetyka generyczna | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Porównania                  | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Przepływ sterowania         | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Obiekty / kolekcje          | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Referencje CBGR**         | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / tekst / referencje typowane | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Wysyłka generyczna          | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Dopasowanie wzorców i logika | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Asynchroniczność / współbieżność strukturalna | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Kontekst / uprawnienia / metaprogramowanie | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteracja / tekst / zbiory   | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Wyjątki / kontrakty / operacje kubiczne / kanały | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Wywołania systemowe / operacje atomowe / automatyczne różniczkowanie | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | System / czas / Mach / synchronizacja | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensory / ML          | `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Miejsca kodów operacji `0xF4–0xF7` oraz `0xFE–0xFF` są nieprzypisane. Starsze
kody operacji tensorowych najwyższego poziomu zostały skonsolidowane w `TensorExtended`
(`0xFC`), uwalniając `0xF0–0xF3` dla rozszerzeń czasu platformy, systemu operacyjnego/środowiska
uruchomieniowego, Mach VM oraz synchronizacji.

### Rozszerzone tablice kodów operacji {#extended-opcode-tables}

Główne kody operacji prefiksowych dokonują wysyłki do tablic podkodów drugiego bajtu:

- **`TimeExtended` (0xF0)** — zegary monotoniczny, czasu rzeczywistego, surowy
  monotoniczny, czasu CPU wątku/procesu, uśpienie nanosekundowe/milisekundowe oraz
  `Rdtscp` (`TimeSubOpcode`, 8 operacji).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropia i RNG, obserwowanie sygnałów Linux, zapytanie o poziom wykonania,
  ramki śladu stosu, środowisko/argv, operacje na slotach kontekstu oraz oczekiwanie
  na gotowość I/O (`SysSubOpcode`, 32 operacji).
- **`MachExtended` (0xF2)** — Darwin Mach VM (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), semafory Mach, ciągi błędów oraz
  `SleepUntil` (`MachSubOpcode`, 9 operacji).
- **`SyncExtended` (0xF3)** — oczekiwanie/budzenie futex, blokady wirujące, park/unpark,
  grupy oczekiwania, atomowe RMW, bariery wątkowe/kompilatora oraz dostęp do slotów TLS
  (`SyncSubOpcode`, 23 operacje).
- **`TensorExtended` (0xFC)** — ujednolicona przestrzeń nazw instrukcji tensorowych
  oparta na `TensorSubOpcode` (152 operacje: mnożenie macierzy, wsadowe mnożenie macierzy,
  konwolucja, einsum, softmax, normalizacja warstwowa, normalizacja wsadowa, redukcje,
  indeksowanie, pomocniki wyrażeń regularnych/geometrii) oraz tabela przepełnienia
  `TensorExtSubOpcode` (17 operacji: `RmsNorm`, `FlashAttention`, `Fft`,
  `Scatter`, widoki ciągłe, haki uprawnień).
- **`GpuExtended` (0xF8)** — uruchamianie jąder, synchronizacja, memcpy, zarządzanie
  strumieniami i zdarzeniami, alokacja na urządzeniu (`GpuSubOpcode`, 97 operacji).
- **`CubicalExtended` (0xDE)** — ścieżki / przedziały / uniwalencja
  (`CubicalSubOpcode`, 19 operacji): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 operacji SIMD, w tym `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. Liczba wariantów jest przypięta testem regresyjnym
  `simd_meta_count_pinned_at_sixty_seven` na `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — rozszerzenia przypisane do poszczególnych rodzin.
- **`Extended` (0x1F)** — bajt rozszerzenia ogólnego przeznaczenia dla
  instrukcji pierwszej klasy, które nie pasują do żadnej pojedynczej przestrzeni
  nazw rodziny (`ExtendedSubOpcode`, 109 operacji). Format binarny
  `[0x1F] [sub_op:u8] [operands...]`. Podkod `0x00` jest zarezerwowany jako
  kotwica zgodności w przód; kodery go nie emitują, a dekodery akceptują go
  jako operację pustą (no-op).

#### Prefiks długości rozszerzonych operandów {#extended-operand-length-prefix}

Rodziny z prefiksem długości obejmują operacje arytmetyczne, FFI, pamięciowe, CBGR,
tensorowe oraz GPU. Ich układ binarny jest następujący:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Licznik bajtów pozwala dekoderowi strukturalnemu zlokalizować następną
instrukcję nawet wtedy, gdy potrzebuje jedynie skopiować ładunek.
Kod operacji ogólnego przeznaczenia `Extended` używa innego formatu, w którym
sam podkod określa operandy bezpośrednio.

W czasie wykonania każdy operand rejestrowy, całkowitoliczbowy i zmiennoprzecinkowy
musi mieścić się w bieżącej funkcji. Obcięty operand zgłasza
`InvalidBytecode` przy swoim początkowym liczniku programu, nawet jeśli kolejna
funkcja następuje bezpośrednio w module.

### Kody operacji wycinków (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Wycinki w VBC to wartości `FatRef`, które przenoszą metadane `(ptr, len, elem_size)`
w polu `reserved` (`0 = wartość w pudełkowaniu NaN`,
`1/2/4/8 = surowy krok całkowitoliczbowy`, `0x84/0x88 = spakowane liczby zmiennoprzecinkowe`).
Odpowiadające im podkody:

| Podkod             | Kod   | Format                                   | Uwagi |
|--------------------|-------|------------------------------------------|-------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Podreferencja z tablicy/listy; wnioskuje krok ze źródłowego ObjectHeader. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Wewnętrzna referencja struktury. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Referencja elementu tablicy. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Wskaźnik złożony (fat pointer) obiektu cechy (trait object). |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Wyodrębnij surowy wskaźnik. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Odczytuje `metadata` z FatRef. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Świadome kroku (respektuje `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Tak samo, bez sprawdzania granic. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Tworzenie podwycinka świadome kroku. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Dwa FatRef `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Zbuduj FatRef zaczynający się od surowego wskaźnika o podanym kroku elementu (1, 2, 4 lub 8 bajtów). |

`TextSubOpcode::AsBytes` (`0x34`, pod `TextExtended` 0x79) to cel
wysyłki dla `text.as_bytes()`, niezależnie od tego, czy wartość jest małym
ciągiem znaków w pudełkowaniu NaN, czy alokowanym na stercie `Text`. Materializuje
on wycinek bajtów `FatRef` z `elem_size = 1`, kopiując sześć bajtów wbudowanych
małego ciągu do świeżego bufora na stercie, aby zwracana referencja miała
stabilny adres.

Największe tablice to `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64) oraz
`CbgrSubOpcode` (60).

## Format modułu {#module-format}

Moduł VBC ma samoopisujący układ:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        pole bitowe
  module_name_offset: offset w tablicy ciągów
string_table:   unikalne ciągi UTF-8, z pustym ciągiem pod offsetem 0
type_table:     lista internowanych typów
const_table:    lista internowanych stałych
function_table: lista definicji funkcji
  każda funkcja:
    nazwa, sygnatura, typy lokalne, kod bajtowy, informacje debugowania
proof_certificates:  opcjonalne — dla @verify(certified)
metadata:            atrybuty poziomu modułu
```

Kod bajtowy modułu obsługuje kompresję LZ4 i Zstd. Ładowanie tworzy
zdekodowane tablice i kod bajtowy; format nie gwarantuje deserializacji
typu zero-copy.

### Zgodność archiwów i widoczność pól {#archive-compatibility-and-field-visibility}

Bieżący format binarny modułu VBC to **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` w `crates/verum_vbc/src/format.rs`). Zewnętrzny
kontener archiwum `.vbca` ma własną wersję **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` w
`crates/verum_vbc/src/archive.rs`), która dodaje skompresowane strony
współdzielonych zakresów bajtów stałych/typów (`ArchiveFlags::SHARED_BASE`, dekodowane
przez `crates/verum_vbc/src/archive/compact.rs`) z odwracalnymi ciągami delta
predyktora bajtów, dzięki czemu moduły wewnątrz archiwum ponownie wykorzystują
wspólne prefiksy tablic bez ponownego zapisywania identycznych bajtów.

Pliki pomocnicze (sidecar) metadanych kompilatora używają podzielonego na fragmenty
(sharded), ładowanego na żądanie formatu **`VRMETA2`**
(`b"VRMETA2\0"`, schemat **v51**, `CORE_METADATA_VERSION = 51`
w `crates/verum_types/src/core_metadata.rs` oraz
`core_metadata_index.rs`). 64-bajtowy nagłówek udostępnia skrót zawartości
BLAKE3 o złożoności O(1), po którym następuje skompresowany za pomocą zstd katalog
metadanych oraz fragmenty zstd dla poszczególnych modułów, które są weryfikowane
względem skrótu BLAKE3 każdego fragmentu i dekodowane leniwie przy pierwszym dostępie. Pamięci
podręczne metadanych, których wersja schematu nie pasuje do używanego kompilatora,
są odrzucane i muszą zostać wygenerowane ponownie ze źródeł.

Offset ciągu równy zero zawsze identyfikuje pusty ciąg. Niepuste nazwy
mają różne offsety; nagłówek modułu identyfikuje swoją nazwę poprzez
`module_name_offset`. Wpisy ciągów mają unikalne, ciągłe offsety bajtowe.
Ładowanie odrzuca tablice z brakującym wpisem pustego ciągu, zduplikowanymi
ciągami lub niespójnymi offsetami, zamiast zgadywać, którą deklarację miał
nazywać dany offset. Przebuduj dotknięte archiwa ze źródeł za pomocą bieżącego
zestawu narzędzi; zmiana nagłówka wersji nie naprawi niejednoznacznych tożsamości.

Od VBC 2.25 deskryptory pól przenoszą pełną zadeklarowaną widoczność,
w tym ograniczenia do zasięgu cog lub modułu. Moduły sprzed
VBC 2.25 dekodują się bez tej polityki deklaracji; brakująca polityka
pozostaje nieznana, ponieważ starsza, zgrubna flaga widoczności nie może jej
zrekonstruować. Przejście sprawdzenia zgodności formatu nie ustanawia zatem
polityki dostępu do pól wymaganej przez kompilator.

Jeśli kompilator zgłasza nieznaną widoczność zarchiwizowaną lub deklaracji i
prosi o przebudowanie deklarującego cog, przebuduj ten cog ze źródeł za pomocą
bieżącego zestawu narzędzi, używając
[`verum cog precompile`](/pl/docs/reference/cli-commands#verum-cog-precompile).
Przebudowanie zachowuje polityki deklaracji źródłowych w nowym archiwum;
zmiana nagłówka wersji archiwum nie dostarcza brakujących metadanych.

### Deklaracje wywoływalne i środowiska {#callable-declarations-and-environments}

Metadane źródłowe rozróżniają wymaganie wywoływalności `F: fn(A) -> B`
od dokładnego równania typów `where F = fn(A) -> B`. Wymaganie wywoływalności
sprawdza, czy argument spełnia zadeklarowany kontrakt wywołania; nie zastępuje
tożsamości tego argumentu samą sygnaturą. VBC zachowuje to rozróżnienie w
zachowanych deklaracjach funkcji, typów i implementacji (wprowadzone w VBC 2.64
i kontynuowane w 2.155). Starsze nośniki, które nie mogą ustanowić tego
rozróżnienia, są odrzucane; niepowiązane, jednoznaczne deklaracje nie
wymagają tej nowszej reprezentacji źródłowej.

Tworzenie domknięcia przenosi swoje zadeklarowane typy przechwyceń, leksykalne
argumenty typów oraz jawny kontrakt własności środowiska (dodane w VBC 2.63).
Sama sygnatura funkcji nie ustala, kto jest właścicielem jej przechwyceń.
Interpreter kopiuje niezmienne przechwycenia poprzez współdzieloną transakcję
kopiowania typowanego i zachowuje wynikowe środowisko pomiędzy kopiami
wywoływalnymi; ostatni właściciel niszczy swoje przechwycenia. Brakujące,
niespójne lub nieobsługiwane dowody skutkują odmową. Zobacz
[domknięcia](/pl/docs/language/functions#closures), aby poznać granice natywne
oraz przechwyceń zmiennych.

### Polimorficzne typy funkcyjne z zasięgiem leksykalnym {#scoped-polymorphic-function-types}

Parametry typów rzędu 2 (rank-2) mają jawny zasięg leksykalny. Pod kwantyfikatorem
(binderem) wprowadzającym `N` parametrów identyfikatory poniżej `N` odnoszą się do
parametrów lokalnych; identyfikator `N + k` odnosi się do parametru `k` z otaczającego
zasięgu. Zagnieżdżone kwantyfikatory stosują tę samą regułę. Podstawienie zachowuje
parametry kwantyfikowane lokalnie i przesuwa wolne parametry przy przekraczaniu
kwantyfikatora, dzięki czemu zewnętrzny typ nie może przechwycić typu lokalnego.

Od VBC 2.35 znacznik typu `0x0C` koduje tę reprezentację zarówno w
sygnaturach modułu, jak i w operandach instrukcji. Wcześniejsze znaczniki
rzędu 2, `0x09` w tablicach modułu i `0x08` w instrukcjach, są odrzucane,
ponieważ nie rozróżniały tych zasięgów. Zmiana nagłówka nie naprawi brakującego
rozróżnienia: przebuduj cog i artefakty biblioteki standardowej ze źródeł za
pomocą pasującego kompilatora. Inne obsługiwane starsze kodowania typów zachowują
swoje znaczenie.

Nośniki typów JSON używają `ScopedRank2Function`; stara nazwa `Rank2Function`
jest odrzucana. Niewersjonowane binarne kodowania serde nie potrafią rozróżnić
obu znaczeń i są odrzucane dla typów rzędu 2. Narzędzia binarne muszą używać
wersjonowanego kodeka VBC. Pieczęcie sygnatur użycia źródeł również korzystają
z tego kanonicznego kodowania typów i dedykowanej domeny skrótu; wcześniejsza
pieczęć nie może autoryzować zmienionej semantyki zasięgu.

### Obecność ciała źródłowego {#source-body-presence}

Od VBC 2.24 deskryptory funkcji używają bitu flagi 3 do zapisania informacji,
czy deklaracja źródłowa ma ciało. Pusty blok liczy się jako ciało; deklaracja
zapowiadająca (forward declaration) nie. Syntetyczne deskryptory i moduły ze
starszych wersji formatu nie ustanawiają tego faktu. Czytniki nie wnioskują go
na podstawie niepustego kodu bajtowego: deklaracja zapowiadająca może zawierać
wygenerowaną instrukcję powrotu.

Ładowanie archiwum zachowuje tę informację na potrzeby wyboru metod
numerycznych. Identyfikuje ona zadeklarowane ciało źródłowe bez ustanawiania
jego pamięci zwracanej, zachowania własności czy poprawności. Zobacz
[wysyłka metod numerycznych](/pl/docs/stdlib/base#method-dispatch-surface).

## Granica zaufania przy ładowaniu modułu {#module-load-trust-boundary}

Ładowanie modułu `.vbc` przekracza granicę zaufania: bajty mogły
pochodzić z własnego kompilatora tego procesu (zaufane) lub z dysku,
sieci bądź współdzielonego archiwum cog (niezaufane). Środowisko uruchomieniowe
udostępnia **dwa poziomy ładowania**, dzięki czemu każde miejsce wywołania
jawnie deklaruje swoje założenie dotyczące zaufania.

### Łagodne ładowanie (zaufane źródło) {#lenient-load-trusted-source}

Poziom łagodny wykonuje dekodowanie strukturalne + sprawdzenie flagi
„interpretable?” w V-LLSI i nic więcej. Używaj go, gdy kod bajtowy pochodzi
z kompilatora działającego właśnie teraz — na przykład po tym, jak `verum run`
buduje program w tym samym procesie i przekazuje świeżo wyemitowany kod
bajtowy prosto do interpretera. Uruchamianie walidatora dla kodu bajtowego,
którego pochodzenie jest już zaufane, byłoby zbędną pracą.

### Walidowane ładowanie (niezaufane źródło) {#validated-load-untrusted-source}

Poziom walidowany wykonuje cztery przebiegi przed dopuszczeniem modułu do
wykonania:

1. **Dekodowanie strukturalne** — takie samo jak na poziomie łagodnym.
2. **Weryfikacja skrótu zawartości.** Nagłówek przenosi odcisk palca BLAKE3
   dla bajtów następujących po nagłówku. W czasie ładowania środowisko
   uruchomieniowe przelicza ten odcisk i odrzuca wszelkie niezgodności.
   Wychwytuje to manipulację choćby jednego bitu w artefakcie dyskowym.
   Sprawdzenie działa **przed dekompresją**, ponieważ skrót obejmuje surowe
   bajty z transmisji — manipulacja jest wykrywana bez ponoszenia najpierw
   kosztu dekompresji.
3. **Weryfikacja skrótu zależności.** Niezależny odcisk palca grafu
   zależności dystrybucji cog (BLAKE3 obliczony ze skonkatenowanych skrótów
   zależności). Pozwala pamięci podręcznej budowania, modułowi sprawdzania
   odtwarzalności lub resolverowi cog porównać drzewa zależności dwóch
   modułów w czasie `O(1)` bez przechodzenia całej tablicy zależności.
4. **Walidacja kodu bajtowego na poziomie instrukcji.** Przechodzi przez
   kod bajtowy każdej funkcji i odrzuca:
   - Odwołania do funkcji spoza zakresu w `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Niezgodności arności wywołań** — liczba argumentów w każdym miejscu
     wywołania musi odpowiadać zadeklarowanej liczbie parametrów celu.
   - Odwołania do rejestrów wykraczające poza zadeklarowany rozmiar pliku
     rejestrów funkcji.
   - Przesunięcia skoków (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`), które wypadają poza region kodu bajtowego
     funkcji lub lądują w połowie strumienia operandów innej instrukcji.
   - Odwołania spoza zakresu do puli stałych, tablicy ciągów lub tablicy
     typów.
   - Błędy dekodera w trakcie strumienia (licznik bajtów kodu bajtowego
     funkcji zbyt mały dla zakodowanej sekwencji instrukcji).

Gdy walidator znajdzie wiele defektów, diagnostyka jest wyświetlana jako
lista numerowana — pełne szczegóły kryminalistyczne zamiast samego
podsumowania liczby błędów.

Używaj poziomu walidowanego zawsze wtedy, gdy kod bajtowy pochodzi z
dowolnego źródła innego niż kompilator w tym procesie: archiwów ładowanych
z dysku, modułów pobieranych z rejestru cog, plików przekazanych w wierszu
poleceń, kodu bajtowego ładowanego z sieci lub modułów współdzielonych przez
IPC. Koszt wynosi `O(N)` względem całkowitej liczby bajtów (skrót) + `O(M)`
względem liczby instrukcji, ponoszony raz przy ładowaniu. Wykonanie sprawdza
każdy operand względem aktywnej funkcji.

### Zabezpieczenia warstwy kodowania {#encoding-layer-defenses}

Opisane powyżej czteroprzebiegowe ładowanie walidowane działa na już
zdekodowanych bajtach. Kolejne zabezpieczenia znajdują się warstwę niżej —
w samym dekoderze bajtów i czytniku archiwów:

#### Liczby całkowite o zmiennej długości i pełnej szerokości {#full-width-variable-length-integers}

Liczba całkowita VBC bez znaku zajmuje do dziesięciu bajtów. Każdy z
pierwszych dziewięciu dostarcza siedem bitów danych. Jeśli obecny jest
dziesiąty bajt, jego jedynymi dopuszczalnymi wartościami są `0x00` i `0x01`.
Większy ładunek przekroczyłby 64 bity, a bit kontynuacji wymagałby
jedenastego bajtu. Dziewięć bajtów `0xff`, po których następuje `0x01`,
koduje `u64::MAX`. Te same bajty kodują `i64::MIN`, gdy instrukcja wymaga
liczby całkowitej ze znakiem w kodowaniu ZigZag.

Archiwum i interpreter egzekwują tę regułę szerokości. Krótkie wartości nadal
mogą mieć dłuższe kodowania (na przykład zarówno `00`, jak i `80 00` dekodują
się do zera). Systemy wymagające unikalnej reprezentacji bajtowej powinny
używać najkrótszej formy kodera.

#### Zabezpieczenia alokacji przed wrogimi rozmiarami {#hostile-size-allocation-guards}

Procedury obsługi wysyłki interpretera, które konstruują `Layout` alokacji
z operandów kodu bajtowego (`CbgrAlloc` w `ffi_extended.rs`; `GpuAlloc`,
`MallocManaged`, `GpuMemAlloc`, `Free` w `gpu.rs`), obsługują wrogie
rozmiary bliskie `isize::MAX` bez paniki i bez cichego obniżania do
mniejszego układu:

- **Ścieżki alokacji** zwracają wskaźnik zerowy (null) w przypadku błędu
  układu (standardowy kontrakt niepowodzenia alokacji).
- **Ścieżki dealokacji** odmawiają wywołania `dealloc` z niedopasowanym
  układem, bezpiecznie przechodząc do ścieżki awaryjnej, jeśli rekonstrukcja
  układu kiedykolwiek zawiedzie.

#### Limity amplifikacji pamięci dla archiwów {#archive-memory-amplification-bounds}

Skompilowane archiwum `.vbca` na dysku jest katalogiem wpisów modułów;
nagłówek zawiera `module_count`, a każdy wpis indeksu deklaruje `name_len`,
`dep_count` oraz `data_size`. Bez limitów te kontrolowane przez atakującego
rozmiary mogłyby zamienić wrogi 32-bajtowy nagłówek w żądanie alokacji
wielu terabajtów jeszcze przed odczytaniem ładunku.

[`verum cog precompile`](/pl/docs/reference/cli-commands#verum-cog-precompile)
tworzy skompilowane archiwa `.vbca`.
[`verum package publish`](/pl/docs/tooling/cog-packages#source-archive)
wysyła skompresowane archiwa tar źródeł, używając odrębnego formatu publikacji.

Deserializator egzekwuje architektoniczne górne granice **przed jakąkolwiek
alokacją** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — archiwa przekraczające tę liczbę
  modułów, w tym nagłówek deklarujący `u32::MAX`, są odrzucane na bramce
  nagłówka.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — nazwy modułów są ścieżkami
  oddzielonymi kropkami; 16 KB mieści około 1000 segmentów.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — odrzuca nieprawdopodobne liczby
  zależności na moduł.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — kod bajtowy pojedynczego modułu
  przekraczający 1 GB jest odrzucany.

Każdy błąd odrzucenia podaje nazwę naruszonego pola w celu natychmiastowej
analizy.

#### Limity amplifikacji pamięci dla tablic modułu {#module-table-memory-amplification-bounds}

Deserializator na poziomie modułu egzekwuje tę samą klasę zabezpieczeń o jedną
warstwę niżej (`crates/verum_vbc/src/deserialize.rs`): nagłówek modułu deklaruje
cztery pola `*_count` — `type_table_count`, `function_table_count`,
`constant_pool_count` oraz `specialization_table_count` — z których każde
jest ograniczone do **`1 048 576`** (`MAX_*_ENTRIES = 1 << 20`) przed
alokacją jakiegokolwiek bufora tablicy. Naruszenia zwracają typowany błąd
`TableTooLarge { field, count, max }`.

#### Limity amplifikacji pamięci na poziomie deskryptorów {#descriptor-level-memory-amplification-bounds}

Każdy deskryptor typu, funkcji i specjalizacji zawiera liczniki kodowane
jako varint, które są ograniczane przed alokacją jakiejkolwiek kolekcji
deskryptora:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — odpowiada limitowi
  rekurencji front-endu.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Zagnieżdżone liczniki na parametr, na wariant i na referencję typu mają
ostrzejsze limity:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — ograniczenia protokołowe
  na parametrze typu (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — pola struktury na wariant
  (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — arność konkretyzacji
  generycznej (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — liczba parametrów w sygnaturze
  typu funkcyjnego.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — lista kontekstów typu
  funkcyjnego (`using [Logger, Database, …]`).

#### Limity sekcji kodu bajtowego {#bytecode-section-bounds}

Skompresowane sekcje kodu bajtowego ograniczają `uncompressed_size` przed
alokacją dekompresji:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — odrzuca zawyżone nagłówki
  długości przed zarezerwowaniem buforów dekompresji.

Sekcje kodu bajtowego o zerowym rozmiarze są odrzucane na wejściu, a arytmetyka
offsetów sekcji wykorzystuje w całym kodzie dodawanie ze sprawdzaniem przepełnienia.

### Powierzchnia implementacyjna (Rust) {#implementation-surface-rust}

Granica zaufania jest udostępniana w pakiecie `verum_vbc` jako pary
łagodne/walidowane (`deserialize_module` / `deserialize_module_validated`
oraz `Interpreter::try_new` / `try_new_validated`), podczas gdy
`VbcArchive::load_module` bezwarunkowo wywołuje
`deserialize_archive_member_validated`. Niepowodzenie walidacji pojawia się jako
`InterpreterError::ValidationFailed { module_name, reason }`, gdzie
`reason` przenosi wyrenderowaną listę defektów.

### Walidacja w czasie generowania kodu {#codegen-time-validation}

Poza walidacją w czasie ładowania potok generowania kodu uruchamia ten sam
walidator strukturalny dla każdego świeżo zbudowanego modułu przed zwróceniem
go do wywołującego. Bramką jest `CodegenConfig.validate`, domyślnie ustawione
na `true`, dzięki czemu kompilacje produkcyjne zawsze otrzymują tę sieć
bezpieczeństwa:

| Pole | Domyślnie | Działanie |
|------|-----------|-----------|
| `validate` | `true` | Po tym, jak `build_module()` skonstruuje końcowy `VbcModule` ze zgromadzonego stanu generowania kodu, `finalize_module` wywołuje `validate::validate_module(&module)` (tryb ścisły). Błędy walidatora pojawiają się jako `CodegenError::internal` z nazwą modułu i bazową diagnostyką osadzoną w komunikacie. |

Wyłącz przez `config.validate = false` tylko wtedy, gdy wywołujący
przeprowadził już walidację wcześniej (na przykład podczas przebudowy
przyrostowej ponownie wykorzystującej wcześniej zwalidowany moduł). Walidator
działa w czasie `O(module-size)`.

## Interpreter {#interpreter}

Interpreter kodu bajtowego (`verum_vbc::interpreter`) dokonuje wysyłki poprzez
tablicę podzieloną na **89 plików obsługi** w katalogu
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75 plików
najwyższego poziomu, w tym `mod.rs`, oraz 14 zagnieżdżonych w
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/`
i `scalar_run/`), pogrupowanych według rodzin:

- `cbgr.rs` + `cbgr_helpers.rs` — sprawdzenia `Ref` / `Deref` / poziomów oraz
  `CbgrExtended` (`0x78`).
- `cubical.rs` — podoperacje `0xDE` (wymazywane przy generowaniu kodu AOT;
  wykonywane bezpośrednio w interpreterze / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — podkody operacji `0xF0–0xF3` dla czasu, systemu
  operacyjnego/środowiska uruchomieniowego, Mach VM oraz synchronizacji.
- `tensor_extended.rs` — ujednolicone podkody operacji tensorowych `0xFC`
  (`TensorSubOpcode` i `TensorExtSubOpcode`).
- `ml_extended.rs` — podkody operacji ML `0xFD`.
- `gpu.rs` — wysyłka GPU `0xF8–0xFB` (wykonywana przez symulator CPU
  w interpreterze).
- `method_dispatch.rs` + `object_dispatch.rs` — rozwiązywanie metod
  protokołów i obiektów.
- `async_nursery.rs` + `async_runtime.rs` — współbieżność strukturalna
  `0xA0–0xAF`.
- `context.rs` + `ctx_runtime.rs` — stos uprawnień i kontekstów `0xB0–0xB7`.
- `meta.rs` — refleksja i cytowanie w czasie kompilacji `0xB8–0xBB`.
- Pozostałe procedury obsługi dla poszczególnych rodzin obejmują arytmetykę
  całkowitoliczbową/zmiennoprzecinkową/generyczną, operacje bitowe, porównania,
  przepływ sterowania, wywołania, kopiowanie/zachowywanie typowane, kolekcje
  (`list_storage.rs`, `deque_storage.rs`, `text_storage.rs`), iteratory,
  generatory, wyjątki, mosty uruchomieniowe plików/sieci/procesów/stdio/środowiska/ścieżek
  oraz SIMD.

Stan wykonania znajduje się w `interpreter::state` — plik rejestrów,
stos wywołań, sterta CBGR oraz stos kontekstów.

## Obniżanie AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` przechodzi przez VBC i emituje równoważny
LLVM IR. Świadome poziomów obniżanie CBGR mapuje `verum_vbc::types::CbgrTier`
(`Tier0` / `Tier1` / `Tier2`) na `RefTier` (`Tier0` / `Tier1` / `Tier2`)
na podstawie kodu operacji referencji (`Ref` vs `RefChecked` vs `RefUnsafe`).
Kody operacji kubicznych obniżane są do identyczności / przejścia bezpośredniego
(wymazywanie dowodów).

Wiązania wywołań tablicowych zachowują generyczny dostęp do elementów do czasu
ustalenia fizycznego sposobu przechowywania. Obniżanie LLVM wywodzi to
przechowywanie z wybranego wykonywalnego producenta, a nie z zadeklarowanego
kształtu tablicy czy flagi ciała źródłowego. Jego ograniczona analiza rozróżnia
wyniki listowe i spakowane oraz odrzuca nieobsługiwane przypadki parametrów lub
przepływu sterowania; zobacz
[przechowywanie wyników wywołań tablicowych](/pl/docs/architecture/codegen#storage-of-array-call-results).

## Obniżanie GPU {#gpu-lowering}

Funkcje `@device(gpu)` kierowane są przez `verum_codegen::mlir` zamiast
LLVM — operacje `TensorExtended` (`0xFC`), takie jak `BatchMatmul`, `Conv`
oraz `FlashAttention`, obniżają się poprzez `verum.tensor` → `linalg` →
dialekt `gpu` → PTX / HSACO / SPIR-V / Metal. Zobacz
**[generowanie kodu → backend MLIR](/pl/docs/architecture/codegen#mlir-backend)**.

## Kod niosący dowód {#proof-carrying-code}

Gdy ustawione jest `@verify(certified)`, VBC zawiera certyfikaty dowodów:

```
certificate:
  obligation:   skrót zobowiązania SMT
  proof_term:   zserializowany dowód (zmienny rozmiar)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    tożsamość budowania
```

Odbiorcy końcowi mogą zaufać certyfikatowi i pominąć weryfikację, ponownie
sprawdzić dowód offline za pomocą `verum_proof` lub ponownie zweryfikować go
w świeżym uruchomieniu solvera.

## Inspekcja {#inspection}

Wygeneruj zrzut VBC czytelny dla człowieka w ramach budowania:

```bash
verum build --emit-vbc
```

Zrzut jest zapisywany obok pliku wejściowego jako `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`). Aby uzyskać podział na fazy, dodaj
`--timings`.

## Zobacz także {#see-also}

- **[Potok kompilacji](/pl/docs/architecture/compilation-pipeline)**
  — VBC jest emitowany w Fazie 5.
- **[Generowanie kodu](/pl/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Poziomy środowiska uruchomieniowego](/pl/docs/architecture/runtime-tiers)**
  — interpretacja Poziomu 0 vs AOT Poziomu 1.
- **[Wewnętrzne mechanizmy CBGR](/pl/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — szczegółowe omówienie kodów operacji 0x70–0x77 (oraz referencji typowanych 0x7A–0x7D).
