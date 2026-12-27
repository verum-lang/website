---
sidebar_position: 20
title: Kontrakty operacji wbudowanych, kopiowania wartości i ABI
description: "Niezmienniki kompilatora i środowiska uruchomieniowego regulujące dyspozycję operacji wbudowanych VBC, zwracane referencje, kopiowanie wartości, bufory bajtów FFI, obniżanie międzyplatformowe oraz ograniczone przechodzenie bez powiększania stosu."
locale: "pl"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/pl/docs/architecture/intrinsic-and-abi-contracts"
---

# Kontrakty operacji wbudowanych, kopiowania wartości i ABI {#intrinsic-value-copy-abi-contracts}

Verum wykonuje każdy program za pośrednictwem jednej reprezentacji pośredniej — [kodu bajtowego VBC](/pl/docs/architecture/vbc-bytecode) — konsumowanej zarówno przez interpreter Poziomu 0, jak i backend LLVM AOT Poziomu 1. Ponieważ oba poziomy muszą zachowywać identyczną semantykę bez ukrytych warstw pośrednich czasu wykonania, granica między deklaracjami języka, kodami operacji VBC, układami pamięci oraz obcymi ABI jest regulowana przez sześć ścisłych kontraktów architektonicznych:

1. **Dyspozycja operacji wbudowanych zorientowana na VBC (VBC-First)** — jeden rejestr posiada wyłączną tożsamość operacji prymitywnych; na żadnym poziomie nie istnieją warstwy pośrednie C/C++ napisane w ramach projektu.
2. **Ograniczone przechodzenie i prawo zakazu powiększania stosu** — przebiegi kompilatora i środowiska uruchomieniowego używają jawnych, ograniczonych list roboczych na zwykłych stosach wątków systemu operacyjnego.
3. **Kontrakt zwracanej referencji (`&T`)** — faktycznie wybrane natywne elementy produkujące oraz potwierdzenia miejsc wywołania decydują o tym, czy rejestr przechowuje adres, czy wstępnie załadowaną wartość.
4. **Kontrakt kopiowania wartości** — `CloneTyped` kopiuje posiadaną pamięć zgodnie z rozwiązanymi deklaracjami na siedmiu składniowych granicach kopiowania.
5. **Kontrakt buforów bajtów FFI** — spakowane bufory `[Byte; N]`, wycinki `FatRef<T>` z zastrzeżonym krokiem oraz układy `sockaddr` świadome celu bezpiecznie przekraczają granicę C ABI.
6. **Niezmiennik obniżania międzyplatformowego** — każda decyzja generowania kodu zależna od platformy odczytuje potrójną nazwę celu (target triple) modułu LLVM, nigdy systemu operacyjnego ani architektury hosta kompilatora.

```mermaid
flowchart LR
    Src["Źródło Verum (.vr)"] --> VBC["Kod bajtowy VBC + TypeRef"]
    Reg["Rejestr operacji wbudowanych<br/>(verum_vbc::intrinsics)"] -. "tożsamość i arność" .-> VBC
    VBC --> T0["Poziom 0: Interpreter VBC<br/>bezpośrednie procedury obsługi opkodów"]
    VBC --> T1["Poziom 1: Obniżanie LLVM AOT<br/>target_triple.rs + potwierdzenia natywne"]
    T0 --> OS["Udokumentowane ABI systemu OS<br/>(wywołania systemowe / libSystem / Win32)"]
    T1 --> OS
```

---

## Szybki start {#quick-start}

Zweryfikuj zapożyczone odczyty pól oraz jawne kopiowanie wartości przez granicę rekordu w uruchamialnym fragmencie kodu:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. Kontrakt dyspozycji operacji wbudowanych VBC-First {#vbc-intrinsic-dispatch}

### Model mentalny {#mental-model}

Elementy prymitywne języka i biblioteki standardowej są **operacjami wbudowanymi VBC (intrinsics)**. Rejestr operacji wbudowanych (`crates/verum_vbc/src/intrinsics/`) jest właścicielem kanonicznej tożsamości i arności każdej operacji. Interpreter Poziomu 0 wykonuje instrukcję VBC bezpośrednio; backend Poziomu 1 obniża tę samą instrukcję VBC do docelowych instrukcji maszynowych lub LLVM IR.

:::caution{title="Zakaz własnych warstw pośrednich w C/C++"}
Żaden poziom wykonania nie może implementować prymitywu Verum poprzez wywoływanie kodu C lub C++ napisanego w projekcie, kompilowanie wstawki C do kodu bitowego (bitcode) lub archiwum statycznego ani podstawianie niejawnego skrótu z poziomu hosta Rust. Powiązania hosta kompilatora z LLVM, LLD i TableGen, wraz z udokumentowanymi ABI systemu operacyjnego na granicy platformy (zob. [Architektura bez libc](/pl/docs/architecture/no-libc-architecture)), są odrębne od obniżania operacji Verum.
:::

Biblioteka standardowa deklaruje operacje wbudowane w dwóch dopuszczalnych formach:

```verum
// Forma 1: Otoka posiadająca ciało, używająca wywołania @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Forma 2: Deklaracja bez ciała niosąca nazwę wbudowaną kanoniczną dla LLVM
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### `@intrinsic` w ciele vs. autorytet tablicy {#body-intrinsic-vs-table-authority}

Każda publiczna funkcja biblioteki standardowej, której ciałem jest pojedyncze wywołanie `@intrinsic("...", args)`, **nie może** być dodatkowo wstępnie rejestrowana w `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- Wywołanie `@intrinsic(...)` w ciele źródłowym stanowi jedyny autorytet dyspozycji.
- Tablica wstępnej rejestracji jest zarezerwowana wyłącznie dla aliasów metod bez ciała (takich jak metody czasu wykonania `Duration`, `Instant`, `Stopwatch`, `PerfCounter` oraz `DeadlineTimer`), które nie mają równoległego ciała w języku Verum.
- Tożsamość obiektu wywoływalnego pochodzi z `intrinsic_name`, natomiast własność wykonywalnego źródła pochodzi z `has_source_body`. Wywołania bezpośrednie oraz wywołania poprzez wartości funkcyjne pierwszej klasy zachowują identyczną tożsamość, arność oraz sprawdzenia uprawnień.
- Implementacje natywne wiążą się ściśle poprzez kanoniczną tożsamość w rejestrze oraz zweryfikowane ABI — sama zgodność nazwy symbolu nie przyznaje wiązania operacji wbudowanej, a nieobsługiwane deklaracje operacji wbudowanych kończą się jawnym błędem zamiast fabrykowania domyślnych wartości `Unit`.

### Wymóg kanonicznego aliasu LLVM {#llvm-canonical-alias-requirement}

Każda bezciałowa deklaracja `@intrinsic("llvm.<name>.<width>")` w `core/` musi posiadać odpowiadający jej alias w `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Bez tego mapowania obniżanie wywołań nie może przechwycić deklaracji i przechodzi do pustego wywołania bez ciała, które zwraca `Unit`.

| Atrybut kanoniczny LLVM | Kanoniczny wpis w rejestrze |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Dyscyplina arności w miejscu wywołania {#call-site-arity-discipline}

Każde miejsce wywołania `@intrinsic("...", args)` musi przekazać liczbę argumentów równą polu `param_count` wpisu w rejestrze. Na przykład dwuoperandowe rotacje (`rotl`, `rotr`) kierują do `@intrinsic("rotate_left", x, n)` oraz `@intrinsic("rotate_right", x, n)`, podczas gdy trzyoperandowe przesunięcia lejkowe (`fshl`, `fshr`) przekazują wszystkie trzy operandy (`@intrinsic("fshl", a, b, c)`). Ciche dopełnianie rejestrami zerowymi lub obcinanie operandów jest zabronione.

### Architektura komórek zaplecza `static mut` {#static-mut-backing-cell-architecture}

Zwykła deklaracja `static` posiada jedną stabilną komórkę zaplecza przez cały czas życia programu; deklaracja `@thread_local static` posiada jedną stabilną komórkę zaplecza na każdy natywny wątek systemu operacyjnego. Pobranie surowego adresu nazwanego elementu `static` obniża się bezpośrednio do opkodów adresu komórki zamiast wytwarzania wzorca bitowego referencji zakodowanej w rejestrze:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — koduje rejestr docelowy oraz 16-bitowy relokowany slot deklaracji.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — dodaje wbudowaną szerokość bajtową dla szerszych płaskich alokacji.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Obniża się do StaticMutAddr (0x40) wskazującego na stabilną komórkę zaplecza.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Oba poziomy wykonania utrzymują te same niezmienniki składowania:

- Zarządzane odczyty, przypisania, pożyczone referencje (`StaticSlotRef`) oraz rzutowania na surowe wskaźniki obserwują dokładnie tę samą wyrównaną komórkę zaplecza o zadeklarowanej szerokości — zachowując wąskie liczby całkowite ze znakiem, kodowanie bajtowe `Bool` oraz wzorce bitowe IEEE `Float32`/`Float64`.
- Uruchomienie programu wykonuje konstruktory statyczne w kolejności deklaracji po inicjalizacji środowiska uruchomieniowego; każdy wątek natywny uruchamia własne inicjalizatory `@thread_local` leniwie przy pierwszym wejściu. Ukończony inicjalizator zachowuje swoją wartość przy ponownym wejściu, natomiast inicjalizator, który zawiódł, może ponowić próbę po odwinięciu (unwinding).
- Osobne instancje interpretera posiadają niezależne komórki statyczne.

### Znakowanie referencji CBGR i dyspozycja trójpoziomowa {#cbgr-reference-tagging-three-tier-dispatch}

[Trójpoziomowy model referencji](/pl/docs/architecture/cbgr-internals) w Verum obniża pożyczenia zgodnie z gwarancjami analizy ucieczki (escape analysis) oraz dowodów bezpieczeństwa:

| Poziom | Składnia | Docelowy narzut | Egzekwowanie |
|---|---|---|---|
| Poziom 0 | `&T`, `&mut T` | `< 15 ns` | Sprawdzenie generacji + epoki + uprawnień w czasie wykonania |
| Poziom 1 | `&checked T`, `&checked mut T` | `0 ns` | Bezpieczeństwo ucieczki udowodnione przez kompilator |
| Poziom 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Jawne zobowiązanie dowodowe `unsafe` |

Na Poziomie 0 interpreter reprezentuje referencje w trzech odrębnych kształtach czasu wykonania — oraz jako odwoływalne projekcje slotów sterty (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Dyskryminowana referencja rejestrowa CBGR (`Value::cbgr_regref`)** — emitowana dla pożyczeń rejestrów ramki (`&x`). Upakowana wewnątrz `TAG_UNIT` (`0x3`) z bitem 47 ładunku jako znacznikiem dyskryminatora, bitem 46 jako mutowalnością, bitami 24–45 jako 22-bitowym licznikiem generacji oraz bitami 0–23 jako 24-bitowym bezwzględnym indeksem rejestru (`crates/verum_vbc/src/value.rs`). Ponieważ `TAG_UNIT` z ustawionym bitem 47 jest całkowicie rozłączny zarówno z `TAG_INTEGER`, jak i `Value::unit()` (ładunek 0), żadna liczba całkowita użytkownika — niezależnie od znaku czy wielkości — nie może kolidować z referencją rejestrową ani jej sfałszować. Każde wyszukanie weryfikuje zarówno granice aktywnej ramki rejestrów (`registers.is_live_slot`), jak i równość generacji (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Wskaźnik do wnętrza sterty / projekcja slotu** — emitowana podczas pożyczania pola rekordu lub elementu kontenera (`&record.field`, `&xs[i]`). Zarządzane projekcje pól wystawiają odwoływalne bilety sterty rejestrujące dokładnego właściciela, zakres pola, generację, epokę i uprawnienia; zwolnienie właściciela natychmiast unieważnia wszystkie aktywne bilety.
3. **`ThinRef<T>`** — 16-bajtowa struktura sterty/CBGR (`ptr`, `generation`, `epoch_and_caps`).

Każde miejsce rozpakowania w interpreterze (`resolve_arg_value`, dyspozycja metod, indeksowanie) musi obsługiwać wszystkie kształty referencji symetrycznie, tak aby pożyczony skalar, pożyczone pole i pożyczony element wycinka zachowywały się identycznie.

### Kanoniczne klucze wycinków i symetria reprezentacji {#canonical-slice-keys-representation-symmetry}

Dwa uzupełniające się niezmienniki dyspozycji zapobiegają rozbieżnościom między poziomami:

- **Kanoniczny klucz dyspozycji wycinków (`Slice`)**: `implement<T> [T]` w `core/collections/slice.vr` rejestruje każdą metodę wycinka pod prefiksem `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Każda warstwa rozwiązywania metod — generowanie kodu VBC, dyspozycja Poziomu 0 oraz `lower_call_method` Poziomu 1 — normalizuje `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` i `&unsafe [T]` do `Slice`, jednocześnie zachowując rozróżnienie tablic o stałym rozmiarze `[T; N]`. Analiza osiągalności analogicznie zachowuje metody `Slice.*`, mimo że wycinki są tworzone przez `RefSlice`, a nie przez `New`/`NewG`.
- **Własność układu konstruktor–metoda**: każde przechwycenie czasu wykonania, które podstawia niestandardowy układ sterty dla typu biblioteki standardowej, musi być właścicielem **zarówno** konstrukcji, jak i odczytów metod w ramach jednego predykatu (`WellKnownType::has_builtin_constructor_intercept`), albo nie być właścicielem żadnego z nich. Typy takie jak `Channel<T>` oraz `Once` wykonują swoje zadeklarowane ciała biblioteki standardowej od początku do końca, gdy żadne zunifikowane przechwycenie układu nie obejmuje wszystkich operacji.

---

## 2. Ograniczone przechodzenie i prawo zakazu powiększania stosu {#bounded-traversal}

Rekurencyjne drzewa AST, zagnieżdżone instancjacje generyczne, cykliczne definicje typów oraz głębokie grafy wartości nigdy nie mogą grozić przepełnieniem stosu wywołań hosta.

:::warning{title="Obejścia powiększające stos są zabronione"}
`stacker`, dynamiczne przełączanie stosu, stosy segmentowane oraz zwiększanie rozmiarów stosów wątków systemu operacyjnego są zabronione w całym kompilatorze, prekompilatorze i środowisku uruchomieniowym. Rekurencyjną amplifikację stosu hosta należy zastąpić jawnymi kolejkami roboczymi opartymi na stercie oraz operacjami ograniczonymi strukturalnie.
:::

Każda dziedzina rekurencyjna przestrzega trzech zasad:

1. **Jawne iteracyjne listy robocze**: unifikacja typów, planowanie kopiowania wartości (`copy_plan`), analiza przepływu danych CFG oraz serializacja przechodzą po jawnych ograniczonych stosach lub kolejkach zamiast wywoływać się rekurencyjnie na natywnym stosie wywołań.
2. **Skończone budżety zasobów**: każdy ograniczony przebieg definiuje jawne limity, których wyczerpanie daje czystą diagnostykę lub zachowawcze rozwiązanie awaryjne — nigdy niezdefiniowane zachowanie ani błąd stosu.
3. **Walidacja na zwykłym stosie**: zarówno głęboko zagnieżdżone poprawne dane wejściowe, jak i ścieżki odrzucania limitów zasobów są testowane na domyślnych stosach wątków OS (w tym na samodzielnym wątku roboczym `verum_stdlib_precompiler`).

| Podsystem | Struktura ograniczona | Jawne limity | Zachowanie przy wyczerpaniu |
|---|---|---|---|
| Kopiowanie wartości typowanych (`verum_vbc::copy_plan`) | Jawny stos roboczy + rejestr transakcji | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (ładunek/zaplecze) | Deterministyczne `CopyFailure::WorkLimit` lub `AllocationLimit` + pełne wycofanie |
| Potwierdzenia emisji natywnej (`verum_codegen`) | Zwarte tablice miejsc/ciał na kompilację | `131,072` miejsc, `524,288` słów arg, `1,024` arg/miejsce, `262,144` instr/ciało | Czysto odrzuca dowód; przechodzi w tryb zachowawczy |
| Natywna analiza projekcji (`verum_codegen`) | Uporządkowana lista robocza CFG + wstępnie alokowane drzewo symboliczne | `512` węzłów symbolicznych (głębokość `16`), `4,096` aktywnych węzłów faktów, `256` rejestrów, `64` świeże obiekty, `64` oczekujące stany CFG, `16,384` instr/ciało, `32` aktywne ciała rekurencyjne, `2,000,000` instrukcji łącznie | Zwraca `Unknown` (brak emisji spekulatywnego odczytu) |

---

## 3. Kontrakt zwracanej referencji (`&T`) {#returned-reference-contract}

### Model mentalny {#mental-model-1}

Rozważmy standardowy akcesor zwracający referencję do pamięci posiadanej przez jego odbiorcę:

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

W czasie wykonania sam typ powierzchniowy `&Text` nie informuje natywnego backendu Poziomu 1, jakie fizyczne 64-bitowe słowo znajduje się w rejestrze docelowym wywołującego:

- **Konwencja ADRESU slotu**: rejestr przechowuje adres slotu pamięci zawierającego uchwyt `Text`; czytelnik pola lub konsument metody musi wykonać jeden odczyt przed zastosowaniem układu, podczas gdy `*r` lub przekazanie `r` dalej konsumuje adres bezpośrednio.
- **Konwencja wstępnie załadowanej WARTOŚCI**: rejestr przechowuje już załadowaną wartość elementu (oznaczoną jako `InteriorReference::LoadedElement`); czytelnik pola odczytuje bezpośrednio z tej wartości, a dodatkowy odczyt dokonałby dereferencji danych użytkownika jako wskaźnika.

### Czterej natywni producenci {#the-four-native-producers}

Ponieważ sama składnia nie wyznacza jednoznacznie opkodu VBC emitowanego dla pożyczenia, kontrakt klasyfikuje producentów referencji według instrukcji VBC:

| Forma źródłowa | Instrukcja VBC | Reprezentacja rejestru Poziomu 0 | Reprezentacja natywna Poziomu 1 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Odwoływalny bilet slotu sterty | **ADRES** slotu |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | **ADRES** bajtowy zarządzanego slotu lub obcego ABI | **ADRES** pola |
| `&self.items[i]` (współdzielona) | `CbgrExtended::RefListElement` (`0x0B`, dostęp `1`) | Sprawdzona odwoływalna referencja elementu | Wstępnie załadowana **WARTOŚĆ** elementu (`LoadedElement`) |
| `&mut self.items[i]` (zapisywalna) | `CbgrExtended::RefListElement` (`0x0B`, dostęp `2`) | Sprawdzona zapisywalna referencja elementu | **ADRES** pamięci + fizyczna szerokość elementu |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | Wstępnie załadowana **WARTOŚĆ** elementu | **ADRES** pamięci |

:::note{title="Dlaczego DerefValue różni się między poziomami"}
`DerefValue` (`0x1E`) stwierdza, że niemutowalny surowy wskaźnik adresuje pojedynczy slot `Value` Verum (a nie wbudowaną tablicę rekordów o układzie C). Na Poziomie 0 ogólny `Deref` nie potrafi odróżnić adresu oznaczonego liczbą całkowitą od wartości całkowitej, więc `DerefValue` wykonuje odczyt u producenta. Na Poziomie 1 `Deref` odczytuje już poprzez surowy adres, więc `DerefValue` zachowuje adres i unika podwójnej dereferencji. Pożyczenia mutowalne (`&mut *p`) zawsze zachowują swój adres na obu poziomach, aby zapisy trafiały do pamięci zaplecza.
:::

### Dlaczego samo zadeklarowane `&T` nie stanowi autorytetu {#why-declared-t-alone-is-not-authority}

Obniżanie natywne nie może polegać na samej zadeklarowanej sygnaturze `&T` — ani nawet na czytaniu ciała VBC w izolacji — aby zdecydować, czy wyemitować odczyt:

1. **Ten sam zapis, różne nośniki**: `SliceIter.next` (`RefListElement`) oraz iteratory na surowych wskaźnikach (`RefRawAddr` / `0x0D`) oba deklarują `-> Maybe<&T>`, a mimo to mogą przenosić przeciwstawne słowa ładunku.
2. **Opakowane referencje (`Maybe<&T>`)**: gdy referencja przekracza granicę powrotu wewnątrz ładunku typu sumarycznego (`GetVariantData` / `GetVariantDataRef`), autorytet wydobycia musi być zawężony do dokładnego właściciela sumarycznego, znacznika wariantu i pola. Bezwarunkowe rozpakowanie na `Result<&T, E>` uszkodziłoby `Err` (który również zajmuje pole 0), a rozpakowanie `Maybe<&mut T>` utraciłoby pamięć zapisu bezpośredniego.
3. **Zastąpienie w czasie wykonania unieważnia założenia ciała VBC**: jeśli obniżanie natywne przekierowuje wywołanie do operacji wbudowanej lub funkcji pomocniczej czasu wykonania zamiast źródłowego ciała VBC, odczytanie niewykonanego ciała VBC wywnioskowałoby adres slotu dla wyniku skalarnego.

### Współdzielone potwierdzenia wywołań natywnych (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Statycznie rozwiązane metody obniżają się do `Call { func_id }`, wywołania generyczne do `CallG`, a dynamiczne/protokołowe wywołania metod do `CallM`. Wszystkie trzy ścieżki emisji rejestrują jedno współdzielone **potwierdzenie emisji natywnej** reprezentujące faktycznie wyemitowane wywołanie:

```mermaid
flowchart TD
    Emit["Emisja Call / CallG / CallM"] --> Receipt["Potwierdzenie emisji natywnej<br/>• zapieczętowane ciało LLVM wywoływanego<br/>• pozycje arg po adaptacji<br/>• znormalizowany nośnik wyniku"]
    Receipt --> Check{"Ciało zapieczętowane i<br/>producent udowodniony?"}
    Check -- "Nie (zastąpione / nieprzejrzyste / cykliczne / limit budżetu)" --> Noop["Unknown → nie emituj spekulatywnego odczytu"]
    Check -- "SlotAddress + wywołujący chce zawartości" --> Load["Wyemituj pojedynczy odczyt w miejscu wywołania"]
    Check -- "SlotAddress + wywołujący dereferencjonuje / zapisuje / zwraca" --> Pass["Zachowaj adres slotu"]
    Check -- "LoadedElement" --> Mark["Zapisz InteriorReference::LoadedElement"]
```

- **Asymetryczna rygorystyczność przejścia**: przejście wsteczne po stronie wywoływanego od `Ret` musi być **poprawne (sound)** — każda nieczytelna instrukcja, nieprzejrzyste zastąpienie lub mieszany zwrot działa jako bariera zwracająca `Unknown` (wynik fałszywie dodatni zdereferencjonowałby niewskaźnik). Przejście w przód po stronie wywołującego badające los wartości jest **niezabijające** wzdłuż wzajemnie wykluczających się gałęzi sterowania przepływem, dzięki czemu zwracane mutowalne pożyczenie (takie jak `MapEntry.or_insert_with`) nigdy nie jest mylone z lokalnym odczytem zawartości.
- **Referencje do pól przekazywane jako argumenty**: natywne obniżanie `RefField` może zachować załadowaną wartość pola dla lokalnych czytelników, utrzymując jednocześnie przypisaną do aliasu strukturę boczną czasu wykonania przechowującą pierwotny adres pola (czyszczoną przy nadpisaniu, propagowaną przy `Mov`). Parametry referencji skalarnych, referencji `unsafe` oraz mutowalnych parametrów tylko do zapisu otrzymują pierwotny adres pola, tak aby podmiany w miejscu (`swap`, `replace`) bezpośrednio aktualizowały pole posiadającego rekordu.
- **Generyczne adaptory i wąskie kroki**: pojedynczy polimorficzny adaptor, taki jak `EnumerateIter.next` lub `SkipIter.next`, dynamicznie dysponuje nad heterogenicznymi iteratorami wewnętrznymi (`List<Int>` z 8-bajtowymi slotami vs. `&[Byte]` z 1-bajtowym krokiem). Żadna statyczna reguła miejsca wywołania nie odzyska wymazanego wąskiego kroku poprzez dowolną głębokość adaptora; transport referencji do wąskich elementów wymaga metadanych szerokości na poziomie nośnika zamiast zgadywania w miejscu wywołania.

---

## 4. Kontrakt kopiowania wartości {#value-copy-contract}

### Model mentalny {#mental-model-2}

W języku Verum skopiowanie wartości zachowuje źródło i przyznaje miejscu docelowi niezależną własność każdego posiadanego składnika. Granice własności są wyznaczane wyłącznie przez **rozwiązane deklaracje typów** (`TypeRef` przenoszony przez `CloneTyped` do `verum_vbc::copy_plan`), nigdy nie są wnioskowane z krótkich nazw typów, nagłówków sterty ani kształtów surowych wskaźników.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Kopia miejsca -> CloneTyped:
                                            //   title i tags kopiowane głęboko;
                                            //   owner zachowuje tę samą alokację Shared<Text>.
    let fresh = Document {                  // Świeży obiekt tymczasowy -> przenosi się bezpośrednio, bez dodatkowej kopii.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Kopia miejsca Shared<Text> -> atomowe zachowanie (+1).
    };
    (independent, fresh)
}
```

### Podstawowe reguły kopiowania {#core-copy-rules}

1. **Miejsca kopiują, obiekty tymczasowe przenoszą**: nazwane wiązania (w tym `self`) oraz jawne dereferencje (`*r`) kopiują, gdy ich typ na to pozwala; świeże obiekty tymczasowe przenoszą się bezpośrednio do miejsca docelowego. Właściciele afiniczni i liniowi przekazują swoje zobowiązanie zamiast wywoływać `CloneTyped`.
2. **Posiadane składniki kopiują się według zadeklarowanego typu**: rekordy, krotki, aktywne ładunki typów sumarycznych, tablice o stałym rozmiarze, `Text`, `List<T>`, `Deque<T>` oraz `Map<K, V>` alokują niezależną posiadaną pamięć i kopiują każde posiadane dziecko rekurencyjnie poprzez `copy_plan`.
3. **Własność współdzielona pozostaje współdzielona**: kopiowanie `Shared<T>` zachowuje istniejącą alokację poprzez `RetainCopy` (atomowe zwiększenie o 1). Kopiowanie `Weak<T>` dodaje jednego obserwatora (atomowe zwiększenie o 2, zachowując niski bit roszczenia grupy silnych uchwytów używany podczas niszczenia ładunku). `Weak<T>` nadal może być kopiowany po usunięciu ostatniego silnego uchwytu i zawsze podnosi się do `Maybe.None`.
4. **Referencje pozostają referencjami**: kopiowanie `&T`, `&checked T` lub `&unsafe T` kopiuje deskryptor referencji i jego kwalifikatory bez duplikowania ani wydłużania czasu życia obiektu wskazywanego.
5. **Uprawnienie poprzedza kopiowanie**: zasób afiniczny lub liniowy, mutowalna referencja, nierozwiązana deklaracja typu lub domknięcie z nieposiadanym przechwyconym środowiskiem nigdy nie zyskuje uprawnienia do kopiowania na podstawie swojej reprezentacji czasu wykonania. Zwykłe kopiowanie wartości nigdy nie wywołuje dowolnej zdefiniowanej przez użytkownika metody `Clone`.

### Siedem składniowych pozycji kopiowania {#the-seven-syntactic-copy-positions}

Generowanie kodu VBC emituje niosącą deklarację instrukcję `CloneTyped` na siedmiu granicach składniowych (oraz przy sprawdzonych wywołaniach strukturalnych `.clone()`, gdy nie ma zastosowania żadne nadpisanie metody przez użytkownika):

| # | Pozycja kopiowania | Przykład w Verum | Semantyka |
|---|---|---|---|
| 1 | Wiązanie lokalne | `let b = a;` | Kopiuje miejsce `a`; przenosi świeże obiekty tymczasowe |
| 2 | Przypisanie | `b = a;` | Kopiuje miejsce `a` do docelowego slotu `b` |
| 3 | Pole rekordu / zapis skrócony | `Holder { value }` | Kopiuje nazwane miejsce do posiadanej pamięci pola |
| 4 | Ładunek sumy / pole wariantu | `Choice.Value(value)` | Kopiuje ładunek do pamięci aktywnego wariantu |
| 5 | Zachłanny argument wywołania przez wartość | `fn consume(v: Holder)` / `async fn` / `CallM` | Kopiuje kopiowalne miejsce na granicy wywołania; wywoływany inwentaryzuje i sprząta parametry wartościowe |
| 6 | Wynik z projekcji parametru | `fn take_item(h: Holder) -> Item { h.item }` | Kopiuje rzutowane pole/element przed uruchomieniem sprzątania otaczającego parametru |
| 7 | Generyczne przekazanie posiadane i powtórzenie tablicowe | `[seed; count]` (`count > 1`) lub generyczne miejsce `T` | Kopiuje każdy slot przy konkretnym świadku typu; jednoelementowe powtórzenie przenosi bezpośrednio |

Przekazanie końca bloku jest regulowane przez `ResultDemand`: gdy otaczające wyrażenie konsumuje wartość końcową bloku, a ten koniec nazywa wiązanie lokalne, wiązanie przenosi się do rejestru wynikowego bez wyzwalania przedwczesnego leksykalnego `DropRef`; gdy wartość bloku jest odrzucana (jak w instrukcji wyrażeniowej lub ciele pętli), zmienna lokalna zachowuje zwykłe sprzątanie zakresu.

### Operacje pamięciowe i gwarancje transakcyjne {#storage-operations-transactional-guarantees}

| Zadeklarowany kształt | Operacja pamięciowa `CloneTyped` |
|---|---|
| Skalar lub bezpośredni kodek `Text` | Zachowuje wartość nośnika bez alokacji na stercie |
| Rekord `Text` na stercie | Alokuje niezależny rekord i bufor bajtów dla zainicjowanego prefiksu (z pominięciem zapasowej pojemności); zweryfikowane potwierdzeniem pamięci producenta |
| Referencja (`&T`, `&checked T`, `&unsafe T`) | Zachowuje referencję i kwalifikatory bez przechodzenia przez obiekt wskazywany |
| Obiekt wywoływalny (`fn(...) -> ...`) | Weryfikuje dokładnego producenta o pustym środowisku i semantyczną sygnaturę przed zachowaniem nośnika; odrzuca nieposiadane przechwycenia |
| Rekord lub krotka | Alokuje niezależną pamięć i kopiuje każde posiadane pole |
| Typ sumaryczny | Kopiuje aktywny zadeklarowany ładunek wariantu do niezależnej pamięci |
| Tablica o stałym rozmiarze `[T; N]` | Kopiuje dokładnie `N` elementów zgodnie z deklaracją elementu (sprawdzając prawo odczytu, aktywny zakres, format oraz dokładną długość) |
| Zarejestrowana `List<T>` lub `Deque<T>` | Alokuje niezależną pamięć zaplecza i kopiuje zainicjowane elementy |
| Zarejestrowana `Map<K, V>` | Alokuje niezależną tablicę i kopiuje zajęte klucze i wartości |
| Zarejestrowany `Shared<T>` / `Weak<T>` | Alokuje płytką otokę uchwytu i atomowo zachowuje licznik przez `RetainCopy` (zachowując uprawnienia zapisu slotu w obniżaniu natywnym) |

Każde wykonanie `CloneTyped` jest **transakcyjne**:

- Walidacja pamięci oraz wszystkie nowe alokacje ładunku kończą się **zanim** wykona się jakiekolwiek zwiększenie licznika zachowania współdzielonego uchwytu.
- Wyniki publikowane są dopiero po powodzeniu każdego zachowania; przy jakiejkolwiek awarii nowo zaalokowana pamięć jest zwalniana i wycofywane są wyłącznie przyrosty zachowania z bieżącej transakcji.
- Powtórzone posiadane dzieci kopiują się niezależnie; cykle przez posiadaną pamięć są odrzucane (`CopyFailure::OwnedCycle`), podczas gdy cykle przez `Shared<T>` lub referencje nie są przemierzane.
- Kody błędów (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) nigdy nie cofają się do płytkiego aliasowania.
- Surowe zapisy pamięci o stałej szerokości (`store_byte`, `store_i32`, `store_i64` oraz surowe `*ptr = v`) śledzą los adresowanego slotu i egzekwują lokalne uprawnienia pożyczenia tylko do odczytu natywnie na Poziomie 1 AOT, jak i na Poziomie 0, odrzucając zapisy przez wskaźniki wyprowadzone z niemutowalnych pożyczeń.

---

## 5. Kontrakt buforów bajtów FFI {#ffi-byte-buffer-contract}

### Model mentalny {#mental-model-3}

Obce interfejsy API języka C i systemu operacyjnego oczekują ciągłych surowych bajtów (`void*`, `const uint8_t*`), podczas gdy generyczne kontenery Verum przechowują 8-bajtowe sloty `Value` kodowane przez NaN-boxing. Bezpieczne przekroczenie granicy FFI wymaga **spakowanych tablic bajtów**, **wycinków z zastrzeżonym krokiem** oraz **sygnatur otok akceptujących wycinki**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Zasada: otoki FFI przyjmują &[Byte] / &mut [Byte] i wydobywają surowy wskaźnik wewnątrz.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Zasada: Jawnie podaj typ [Byte; N], aby zaalokować spakowaną pamięć TypeId::U8.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### Spakowane `[Byte; N]` vs. `List<Byte>` z NaN-boxingiem {#packed-byte-n-vs-nan-boxed-list}

| Forma | Reprezentacja zaplecza | Krok elementu | Bezpieczne dla `void*` w C? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | Spakowane `NewByteArray` (`0x30`, `TypeId::U8`) | `1 bajt` ciągły | **Tak** |
| `let mut b = [0_u8; N];` (bez adnotacji typu) | Generyczna `List` (`TypeId::LIST`) | `8 bajtów` (sloty `Value` NaN-boxed) | **Nie** (psuje AOT; wymaga marshallingu) |

Poziom 0 i Poziom 1 również umieszczają metadane alokacji w inny sposób wokół spakowanych tablic:

- **Interpreter Poziomu 0**: `heap.alloc` poprzedza dane nagłówkiem `ObjectHeader`; referencja obiektu wskazuje na podstawę nagłówka, a ciągły ładunek bajtów zaczyna się od `base + OBJECT_HEADER_SIZE`.
- **LLVM AOT Poziomu 1**: `verum_cbgr_allocate` umieszcza 32-bajtowy `AllocationHeader` **za** zwróconym wskaźnikiem użytkownika (`user_ptr - 32`). Dodatnie przesunięcia od wskaźnika użytkownika odczytują bajty ładunku bezpośrednio, a znana w czasie kompilacji długość `N` tablicy `[T; N]` jest zwijana przez frontend w `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` oraz `&a`.

### Układ `FatRef<T>` z zastrzeżonym krokiem {#reserved-stride-fatref-layout}

Wycinki o nieustalonym rozmiarze podróżują przez VBC jako 32-bajtowe deskryptory `FatRef<T>` (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Przes.   Rozm.  Pole               Znaczenie
------   -----  ----               ---------
0x00     8 B    ptr                Wskaźnik ciągłych danych (baza + nagłówek lub dane zaplecza)
0x08     4 B    generation         Oczekiwana generacja alokacji CBGR
0x0C     4 B    epoch_and_caps     Bity 0..15: uprawnienia | Bity 16..31: epoka
0x10     8 B    metadata           Liczba elementów (wycinki) lub wskaźnik vtable (dyn)
0x18     4 B    offset_from_base   Przesunięcie bajtowe od bazy alokacji (podwycinki)
0x1C     4 B    reserved           Format składowania: 0 = sloty Value, 1/2/4/8 = spakowane int,
                                   0x84/0x88 = spakowane Float32/Float64
```

Zarówno `RefSlice`, jak i konsumenci wycinków (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) odwołują się do jednego zunifikowanego klasyfikatora kontenerów (`emit_container_view`) obejmującego kanoniczne 24-bajtowe komórki wycinków (`{data@0, len@8, elem@16}`), ostemplowane paczki `BYTE_SLICE` (tworzone przez `Text.as_bytes()`) oraz obiekty `List`, przy jednoczesnym honorowaniu statycznego kroku elementu wyemitowanego przez frontend zawsze wtedy, gdy typ tablicy jest znany statycznie.

### Wydobywanie wskaźników, wymazywanie rozmiaru i pożyczanie rekordów {#pointer-extraction-unsizing-and-record-borrowing}

- **Konwersja na podwycinek**: gołe `&arr` / `&mut arr` na dowolnym `[T; N]` wymazuje rozmiar przez `RefSlice` do dokładnie tego samego oznaczonego krokiem `FatRef` co `&arr[..]` / `&mut arr[..]`. Zapis `&buf[..]` / `&mut buf[..]` pozostaje najczytelniejszą formą na granicach FFI.
- **`.as_ptr()` / `.as_mut_ptr()`**: zwraca ciągły wskaźnik do pierwszego elementu zarówno dla podwycinków `&[Byte]` / `&mut [Byte]`, jak i spakowanych tablic `[Byte; N]`.
- **Nigdy nie używaj `transmute` na wycinku**: `transmute(slice)` reinterpretuje bity 32-bajtowego deskryptora `FatRef` zamiast wydobyć `slice.ptr`, co sprawia, że zapisy w C niszczą deskryptor zamiast bufora.
- **Przyjmuj wycinki, nigdy surowych wskaźników, w bezpiecznych otokach**: bezpieczne funkcje pomocnicze FFI przyjmują `&[Byte]` / `&mut [Byte]` i wywołują `.as_ptr()` / `.as_mut_ptr()` wewnątrz otoki.
- **Skalary i rekordy nie są nietypowanymi buforami bajtów**: nigdy nie rzutuj `&scalar as &unsafe Byte` ani `&record as &unsafe Byte` dla surowego ładunku `void*` — serializuj nietypowane bajty do spakowanej tablicy `[Byte; N]`. Dla typowanych struktur C deklaruj `@repr(C)`: odwołania do pól przez wskaźnik `(*p).field` używają docelowego przesunięcia bajtowego ABI, a wywołania obce o stałej sygnaturze pożyczające konkretny rekord `@repr(C)` złożony z pól logicznych i całkowitych pakują jego sloty słów Verum do wyrównanego obiektu tymczasowego C i kopiują zmodyfikowane pola z powrotem przy powrocie.
- **Mutowalne parametry wyjściowe dla aliasów surowych wskaźników**: pobranie `&mut handle as *mut Handle` na mutowalnej zmiennej lokalnej lub parametrze, którego typem jest alias surowego wskaźnika (taki jak `type Handle is *mut Byte;` lub `PthreadT`), adresuje slot stosu wiązania zamiast przechowywanej wartości wskaźnika, pozwalając parametrom wyjściowym C (`*mut Handle`) zapisywać uchwyty z powrotem czysto na obu poziomach przy zachowaniu sprawdzeń niemutowalnego pożyczenia na `&ptr`.

### Układ `sockaddr` zależny od platformy {#per-platform-sockaddr-layout}

Serializacja adresów gniazd (`serialize_socket_addr` oraz `deserialize_socket_addr` w `core/net/udp.vr` i `core/net/tcp.vr`) musi odpowiadać układowi bajtowemu docelowego jądra:

| Przesunięcie | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` dla IPv4, `28` dla IPv6) | młodszy bajt `sin_family` (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | starszy bajt `sin_family` (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 oktety IPv4) | `sin_addr` (4 oktety IPv4) |
| `8..15` | `sin_zero` (8 bajtów zerowych) | `sin_zero` (8 bajtów zerowych) |

Odczyt bajtu `0` na macOS zwraca `sin_len` (`16`), a nie `AF_INET`; warianty warunkowe dla platform `@cfg(target_os = ...)` zapewniają zgodność zarówno serializacji, jak i deserializacji z jądrem systemu.

---

## 6. Niezmiennik obniżania międzyplatformowego (`target_triple.rs`) {#cross-target-lowering}

Każda decyzja zależna od platformy podczas emisji LLVM IR — numery wywołań systemowych, układy `sockaddr`, stałe opcji gniazd, akcesory `errno`, prymitywy futex oraz dolne granice prawdopodobieństwa wskaźników sterty — **musi odczytywać potrójną nazwę celu (target triple) modułu LLVM**, nigdy bramek `#[cfg(target_os = "...")]` ani `#[cfg(target_arch = "...")]` hosta Rust.

:::warning{title="Bramki #[cfg] hosta psują kompilację skrośną"}
Dyrektywy `#[cfg(target_os = "...")]` hosta wiążą się podczas kompilacji samego `verum_codegen`, a nie podczas obniżania programu użytkownika. Kompilator na macOS celujący w Linux aarch64 wyemitowałby wywołania `libSystem` z Darwin oraz stałe `CLOCK_MONOTONIC` z Darwin zamiast linuksowych wywołań systemowych `svc #0` (`SYS_clock_gettime = 113` na aarch64 vs. `228` na x86_64); kompilator linuksowy celujący w Darwin wyemitowałby surowe pułapki jądra Linux do pliku binarnego Mach-O.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` stanowi jedyne kanoniczne API inspekcji:

| API pomocnicze | Zakres | Co wybiera |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | Bezpośrednie obniżanie bez libc przez `syscall` / `svc #0` |
| `target_is_darwin(module)` | LLVM `Module` | ABI Apple `libSystem.B.dylib` (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | LLVM `Module` | ABI `kernel32.dll` + `ntdll.dll` |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | Rodzina ABI BSD (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | Tablice wywołań systemowych i obniżanie instrukcji specyficzne dla architektury |
| `target_supports_native_futex(module)` | LLVM `Module` | `__ulock_wait`/`__ulock_wake` na Darwin lub `SYS_futex` na Linux x86_64/aarch64 |
| `heap_floor(module)` | LLVM `Module` | Dolna granica prawdopodobieństwa wskaźnika (`0x1_0000_0000` na Darwin; `0x1_0000` gdzie indziej) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Surowy napis triple | Wybór flag linkera i środowiska uruchomieniowego przed utworzeniem modułu |

---

## Zobacz także {#see-also}

- [Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode) — kodowanie instrukcji, tablice rozszerzonych opkodów oraz format przesyłowy kodu bajtowego.
- [Mechanizmy wewnętrzne CBGR](/pl/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` oraz mechanika sprawdzania generacji.
- [Generowanie kodu](/pl/docs/architecture/codegen) — potok obniżania VBC do LLVM na Poziomie 1.
- [Architektura bez libc](/pl/docs/architecture/no-libc-architecture) — ścisłe granice systemowe generowanych programów oraz proces weryfikacji.
- [Architektura pierścieniowa biblioteki standardowej](/pl/docs/architecture/stdlib-ring-architecture) — dziewięciopierścieniowa warstwowość `core/` oraz prekompilacja `.vbca`.
