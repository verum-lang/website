---
sidebar_position: 5
title: Szczegóły wewnętrzne CBGR
description: "Dokumentacja Verum: Szczegóły wewnętrzne CBGR."
locale: "pl"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "57fbb3b370d8b80d"
slug: "/pl/docs/architecture/cbgr-internals"
---

# Szczegóły wewnętrzne CBGR {#cbgr-internals}

Ta strona omawia układ w czasie wykonania, sekwencję walidacji oraz
analizy promocji w czasie kompilacji stojące za CBGR (referencjami
generacyjnymi opartymi na uprawnieniach — *Counter-Based Generation
References*). Model z punktu widzenia użytkownika opisano w sekcji
[Język → CBGR](/pl/docs/language/cbgr).

## Szybki start {#quick-start}

Przekaż zarządzane zapożyczenie współdzielone (`&SlotCounter`) oraz zapożyczenie mutowalne (`&mut SlotCounter`) przez granice funkcji, aby bezpośrednio zaobserwować semantykę referencji CBGR:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Struktury danych {#data-structures}

### AllocationHeader {#allocationheader}

32 bajty umieszczane bezpośrednio przed każdym ładunkiem na stercie
śledzonym przez CBGR, wyrównane do 32 bajtów (**połowa 64-bajtowej linii
pamięci podręcznej** na architekturach x86_64 oraz aarch64). Zarówno
interpreter Poziomu 0, jak i środowisko uruchomieniowe AOT Poziomu 1
współdzielą ten jeden kanoniczny układ, zadeklarowany w `core/mem/header.vr`
i utrwalony przez stałe przesunięć `ALLOCATION_HEADER_*` w
`crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Przesunięcie  0 (4 B) — rozmiar ładunku w bajtach (bez nagłówka)
    alignment: UInt16,       // Przesunięcie  4 (2 B) — żądane wyrównanie użytkownika (zwalidowane ≤ 4096)
    base_offset: UInt16,     // Przesunięcie  6 (2 B) — adres nagłówka − baza malloc (przedni zapas)
    generation: UInt32,      // Przesunięcie  8 (4 B) — licznik generacji CBGR (atomowy)
    epoch_and_caps: UInt32,  // Przesunięcie 12 (4 B) — spakowane: epoka (młodsze 16 bitów) + uprawnienia (starsze 16 bitów)
    type_id: UInt32,         // Przesunięcie 16 (4 B) — identyfikator typu w czasie wykonania
    flags: UInt32,           // Przesunięcie 20 (4 B) — flagi stanu alokacji
    ref_count: UInt32,       // Przesunięcie 24 (4 B) — atomowy licznik referencji (startuje od 1)
    total: UInt32,           // Przesunięcie 28 (4 B) — pełny zakres malloc (przedni zapas + 32 + rozmiar użytkownika)
};
```

Pola `generation` (przesunięcie 8) i `epoch_and_caps` (przesunięcie 12)
leżą obok siebie na granicy 8 bajtów, dzięki czemu
`load_generation_epoch_combined()` może odczytać oba naraz w jednym
64-bitowym atomowym odczycie `Acquire` na gorącej ścieżce. Dealokacja
i unieważnienie aktualizują nagłówek z uporządkowaniem `Release`/`AcqRel`,
co gwarantuje widoczność dla wątków czytających bez dodatkowej pełnej
bariery pamięci.

### ThinRef\<T\> {#thinref}

16 bajtów (mieści się w dwóch 64-bitowych rejestrach). Używana dla typów
`T` o znanym rozmiarze na Poziomie 0 (`&T`) i Poziomie 1 (`&checked T`);
Poziom 2 (`&unsafe T`) obniża się do 8-bajtowego surowego wskaźnika.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Przesunięcie  0 (8 B) — wskaźnik do ładunku użytkownika (nagłówek pod ptr - 32)
    generation: UInt32,      // Przesunięcie  8 (4 B) — oczekiwany licznik generacji
    epoch_and_caps: UInt32,  // Przesunięcie 12 (4 B) — uprawnienia (bity 0–15) + epoka (bity 16–31)
};
```

### FatRef\<T\> {#fatref}

32 bajty (połowa 64-bajtowej linii pamięci podręcznej). Używana, gdy `T`
nie ma stałego rozmiaru (wycinki, obiekty protokołów `dyn`) lub dla
podwycinków przenoszących przesunięcie bajtowe względem alokacji bazowej.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Przesunięcie  0 (8 B) — wskaźnik do ładunku użytkownika
    generation: UInt32,        // Przesunięcie  8 (4 B) — oczekiwany licznik generacji
    epoch_and_caps: UInt32,    // Przesunięcie 12 (4 B) — uprawnienia (bity 0–15) + epoka (bity 16–31)
    metadata: Int,             // Przesunięcie 16 (8 B) — długość wycinka lub wskaźnik vtable dyn
    offset_from_base: UInt32,  // Przesunięcie 24 (4 B) — przesunięcie bajtowe od alokacji bazowej (dla podwycinków)
    reserved: UInt32,          // Przesunięcie 28 (4 B) — format składowania wycinka (0 = sloty wartości, 1/2/4/8 = spakowane liczby całkowite, 0x84/0x88 = spakowane liczby zmiennoprzecinkowe)
};
```

## Sekwencja sprawdzania {#check-sequence}

Ponieważ ładunek użytkownika zaczyna się 32 bajty za `AllocationHeader`
(`HEADER_SIZE = 32`), a `generation` znajduje się pod przesunięciem `+8`
wewnątrz nagłówka, pole `header.generation` leży pod adresem **`user_ptr - 24`** (`-32 + 8`).

```verum
// Koncepcyjne sprawdzenie na gorącej ścieżce odpowiadające core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

Na architekturze x86_64 gorąca ścieżka sprawdzania generacji obniża się do:

```asm
    mov    rax, [rdi]                 ; załaduj r.ptr (ładunek użytkownika, 32 bajty za AllocationHeader)
    mov    ecx, [rax - 24]            ; załaduj header.generation (przesunięcie +8 wewnątrz 32-bajtowego nagłówka)
    cmp    ecx, [rdi + 8]             ; porównaj z r.generation
    jne    .uaf_handler
    ret
```

Gorąca ścieżka walidacji CBGR ma założony **budżet projektowy `< 15 ns`**
na dereferencję Poziomu 0 (oraz `0 ns` narzutu sprawdzania dla Poziomu 1
`&checked T` i Poziomu 2 `&unsafe T` w trybie AOT).

## Alokator {#allocator}

Warstwa pamięci biblioteki standardowej (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) stosuje projekt
segmentowanej sterty wzorowany na Mimalloc:

- **Segment** (`MemSegment`): region pamięci wirtualnej o rozmiarze 32 MiB
  podzielony na wycinki po 64 KiB, przydzielany leniwie (*lazy commit*).
- **Strona** (*Page*): 64 KiB strona typu slab wewnątrz segmentu; każda
  strona obsługuje jedną klasę rozmiaru.
- **Klasy rozmiaru** (`core/mem/size_class.vr`): 73 przedziały (`BIN_COUNT = 73`)
  rozmieszczone w odstępach co ~12,5% od 8 bajtów do 5 MiB, przy czym
  przedział 73 obsługuje bezpośrednie wielkie alokacje.
- **Lokalna sterta per wątek** (`AllocatorLocalHeap`): lokalna dla wątku
  pamięć podręczna do bezblokadowych alokacji na gorącej ścieżce i
  opróżniania zdalnych zwolnień.

Zwalnianie obiektu:
1. Atomowo unieważnia `header.generation` (inkrementując je i obsługując
   przepełnienie poprzez przesunięcie epoki).
2. Koordynuje wycofywanie (*retirement*) przez `core/mem/hazard.vr`:
   - `Heap<T>.drop` sprawdza predykat gorącej ścieżki `hazard_domain_active()`
     (`TABLE != 0`). Gdy żaden wątek nie opublikował wskaźnika zagrożenia
     (*hazard pointer*), uruchamia bezpośrednio `@intrinsic("heap_slot_drop", self.ptr)`
     oraz `cbgr_dealloc`; gdy domena jest aktywna, deleguje do
     `retire_cbgr_with_drop(ptr, drop_fn)`, co unieważnia generację
     (`cbgr_invalidate`, `SeqCst`) i odracza zarówno destrukcję ładunku,
     jak i fizyczną dealokację tak długo, jak dowolny aktywny strażnik
     `HazardGuard` / `ThinRefGuard<T>` chroni `ptr`.
   - `cbgr_dealloc` kieruje wywołanie przez `retire_cbgr_raw(ptr)`, które
     na gorącej ścieżce przechodzi bezpośrednio do `cbgr_deallocate`, gdy
     żadna domena wskaźników zagrożenia nie jest aktywna, a w przeciwnym
     razie unieważnia generację (`cbgr_invalidate`) i odracza fizyczną
     dealokację, dopóki `ptr` jest chroniony wskaźnikiem zagrożenia.
   - Jeśli alokacja `RetiredNode` nie powiedzie się z powodu OOM, gdy `ptr`
     jest chroniony, zarówno `retire_cbgr_raw`, jak i `retire_cbgr_with_drop`
     utrzymują alokację jako unieważnioną i wyciekniętą (*leaked*), zamiast
     odwijać stos z `Drop` lub zwalniać chroniony blok.

Ogólnoprocesowa domena wskaźników zagrożenia (`GLOBAL_HAZARD_DOMAIN` /
`HazardDomain`) utrzymuje do `MAX_THREADS = 256` wyrównanych do linii
pamięci podręcznej wierszy wątków, z których każdy ma `HAZARD_POINTERS_PER_THREAD = 8`
atomowych slotów wskaźników, oraz bezblokadową listę obiektów wycofanych
skanowaną partiami po osiągnięciu `RETIRED_THRESHOLD = 64` (lub na żądanie
przez `force_reclaim_all()` i `cleanup_thread_hazards()`). Wątek czytający
może jawnie opublikować alokację CBGR przez `acquire_hazard`, ponownie
sprawdzić jej źródło i zachować afiniczny `HazardGuard` (`ptr`,
`is_protecting`, `release`, `release_in_place`, `Drop`) aż do ostatniego
dostępu; właściciel usuwający alokację ze współdzielonej publikacji
przekazuje ją do `retire_hazard(ptr, size)`. Chronione wątki czytające
oraz wycofujący właściciel muszą uczestniczyć w tym protokole.

Sprawdzana dereferencja przez `ThinRef<T>.try_deref` oraz `deref_thin`
publikuje wskaźnik zagrożenia z uporządkowaniem `SeqCst` przed wykonaniem
pełnej walidacji generacji i epoki na wszystkich poziomach wykonania
(w tym w AOT) i zwraca afiniczny strażnik zasięgowy `ThinRefGuard<T>`
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` oraz `Drop`).
Zniszczenie `ThinRefGuard<T>` wywołuje `HazardGuard.release_in_place()`,
co czyści slot wskaźnika zagrożenia (`SeqCst`) i uruchamia
`force_reclaim_all()` zawsze, gdy `RETIRED_COUNT != 0`, dzięki czemu
odroczona destrukcja ładunku i fizyczne zwolnienie odzyskują pamięć
deterministycznie w momencie zwolnienia ostatniego chroniącego strażnika,
podczas gdy zapożyczenia pochodne pozostają statycznie powiązane z zakresem
strażnika.

## Zawinięcie licznika generacji {#generation-wraparound}

Generacje są 32-bitowe (`GEN_INITIAL = 1` do `GEN_MAX = 0xFFFF_FFFE`,
z wartością `0` zarezerwowaną dla `GEN_UNALLOCATED`), co może ulec
zawinięciu po ~4,29 miliarda alokacji w tym samym slocie.

**Rozwiązanie**: 16-bitowe epoki (`UInt16`) przechowywane w młodszych 16
bitach pola `AllocationHeader.epoch_and_caps` (przesunięcie 12) i
odzwierciedlone w starszych 16 bitach `ThinRef.epoch_and_caps` /
`FatRef.epoch_and_caps`. Gdy `AllocationHeader.increment_generation`
osiąga `GEN_MAX`:

1. Atomowo inkrementuje 16-bitową epokę przez pętlę CAS na
   `epoch_and_caps` (zachowując starszą 16-bitową maskę uprawnień i
   zgłaszając panikę przy przepełnieniu `UInt16` na `0xFFFF`, zamiast
   po cichu zawinąć licznik i dopuścić do aliasingu ABA).
2. Resetuje `generation` z powrotem do `GEN_INITIAL` za pomocą CAS.
3. Powiadamia globalnego menedżera epok (`core.mem.epoch.notify_generation_wraparound` w `core/mem/epoch.vr`).

Każda nieaktualna referencja niosąca poprzednią epokę nie przejdzie
walidacji przy kolejnej dereferencji, nawet jeśli 32-bitowy licznik
generacji osiągnie ponownie tę samą wartość.

## Bity uprawnień {#capability-bits}

Młodsze 8 bitów 16-bitowego pola `capabilities` (starsze 16 bitów
`AllocationHeader.epoch_and_caps`, młodsze 16 bitów
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) koduje monotonicznie
osłabiany zbiór uprawnień pamięci (`MemCapability` w `core/mem/capability.vr`):

| Bit | Nazwa | Znaczenie |
|-----|-------|-----------|
| 0 | `CAP_READ` | odczyt dozwolony (zawsze ustawiony dla aktywnej referencji) |
| 1 | `CAP_WRITE` | zapis dozwolony |
| 2 | `CAP_EXECUTE` | cel jest wywoływalny (wskaźniki funkcji) |
| 3 | `CAP_DELEGATE` | referencja może tworzyć podreferencje |
| 4 | `CAP_REVOKE` | posiadacz może unieważnić bieżące kopie |
| 5 | `CAP_BORROWED` | to jest zapożyczenie, nie właściciel |
| 6 | `CAP_MUTABLE` | semantyka `&mut` (dostęp wyłączny) |
| 7 | `CAP_NO_ESCAPE` | wskazówka optymalizacyjna: nie może uciec poza funkcję |

**Monotoniczne osłabianie**: uprawnienia można wyłącznie *usuwać* w
miarę przekazywania referencji — transformacja `Database.readonly()` raz
zeruje `CAP_WRITE` i wynik nigdy nie może go odzyskać. Kompilator
wymusza to w każdym punkcie konwersji, a osłabianie nagłówka w czasie
wykonania (`AllocationHeader.attenuate_capabilities`) stosuje atomową
maskę `fetch_and`, więc współbieżne wątki nie mogą przywrócić usuniętych
bitów.

Wywołanie chronione przed zapisem sprawdza wymagany bit:

```verum
assert(has_capability(caps, CAP_WRITE));
```

Sprawdzenie obniża się do pojedynczego bitowego AND i skoku warunkowego.

## Zestaw analiz czasu kompilacji {#compile-time-analysis-suite}

Decyzje o poziomach pozwalające kompilatorowi emitować `&checked T`
zamiast domyślnego `&T` Poziomu 0 pochodzą z zestawu analiz w
`verum_cbgr`:

| Moduł | Rola |
|-------|------|
| `tier_analysis.rs`          | ujednolicone API — składa poniższe wyniki w decyzje o poziomie dla poszczególnych referencji |
| `escape_analysis.rs`        | analiza przepływu danych w przód; cztery stany: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | doprecyzowuje `Escapes` danymi o pochodzeniu na potrzeby decyzji SBGL |
| `ownership_analysis.rs`     | śledzi przenoszenie/zapożyczanie/konsumpcję dla każdej referencji |
| `concurrency_analysis.rs`   | wykrywanie wyścigów danych sterowane przez `Send`/`Sync` |
| `lifetime_analysis.rs`      | klasyczne sprawdzanie zapożyczeń (*borrow checking*) |
| `nll_analysis.rs`           | nielokacyjne czasy życia (NLL — drobnoziarnista inferencja regionów) |
| `polonius_analysis.rs`      | śledzenie pochodzenia w stylu Polonius dla trudnych przypadków |
| `dominance_analysis.rs`     | promocja oparta na dominatorach |
| `points_to_analysis.rs`     | graf punktów docelowych (*points-to*) w stylu Andersena |
| `smt_alias_verification.rs` | dowody braku aliasingu oparte na SMT, gdy inne analizy nie są rozstrzygające |

Potok przeprowadza referencje przez każdą analizę, tworząc
`TierAnalysisResult`, który zapisuje decyzje dla każdego `RefId` wraz ze
statystykami wykorzystywanymi w raporcie rozkładu poziomów optymalizatora.

### Reguła promocji {#promotion-rule}

Wyłącznie referencje sklasyfikowane jako `NoEscape` kwalifikują się do
promocji SBGL (bezgeneracyjnych referencji na stosie). `MayEscape` i
`Escapes` pozostają na Poziomie 0. Gdy analizy czysto syntaktyczne nie są
rozstrzygające, `smt_alias_verification.rs` pyta solver SMT, czy dwie
referencje mogą być aliasami — wszystko słabsze niż dowód braku aliasingu
wraca do Poziomu 0.

## Budżety opóźnień {#latency-budgets}

CBGR jest projektowany wokół ścisłych budżetów opóźnień i pamięci
odczuwalnych przez użytkownika:

| Operacja | Budżet projektowy | Uwagi |
|----------|-------------------|-------|
| Sprawdzenie dereferencji Poziomu 0 `&T` | `< 15 ns` | Pojedyncza sekwencja load-compare-branch względem `header.generation` pod `[ptr - 24]` (lub łączony 64-bitowy odczyt `generation` + `epoch_and_caps`). |
| Dereferencja Poziomu 1 `&checked T` | `0 ns` narzutu sprawdzania | Bezpośredni odczyt po promocji w czasie kompilacji na podstawie analizy ucieczki / dominacji. |
| Dereferencja Poziomu 2 `&unsafe T` | `0 ns` narzutu sprawdzania | Odczyt z surowego 8-bajtowego wskaźnika wewnątrz `unsafe`. |
| Narzut pamięciowy | cel `< 5%` | 32-bajtowy `AllocationHeader` (połowa linii pamięci podręcznej) + 16-bajtowy `ThinRef<T>`. |
| Gorąca ścieżka alokacji / zwalniania | Bezblokadowa per wątek | Obsługiwana z 64 KiB stron `AllocatorLocalHeap` z atomowym podbiciem `generation` przy zwalnianiu. |

## Kody operacji VBC dla poziomów referencji {#vbc-tier-opcodes}

Każdy poziom ma własną instrukcję VBC, dzięki czemu decyzja o poziomie
jest widoczna aż do poziomu kodu bajtowego — zarówno interpreter Poziomu 0,
jak i potok obniżania AOT Poziomu 1 odczytują te same kody operacji:

| Kod operacji | Mnemonik | Znaczenie |
|--------------|----------|-----------|
| 0x70 | `Ref`           | Zapożyczenie niemodyfikowalne Poziomu 0 |
| 0x71 | `RefMut`        | Zapożyczenie modyfikowalne Poziomu 0 |
| 0x72 | `Deref`         | dereferencja z walidacją CBGR |
| 0x73 | `DerefMut`      | modyfikowalna dereferencja z walidacją |
| 0x74 | `ChkRef`        | jawne sprawdzenie walidacji (strażnik) |
| 0x75 | `RefChecked`    | Poziom 1 — bezpieczeństwo dowiedzione przez kompilator, 0 ns narzutu sprawdzania w AOT |
| 0x76 | `RefUnsafe`     | Poziom 2 — niebezpieczna, 0 ns narzutu sprawdzania w AOT |
| 0x77 | `DropRef`       | zwolnienie referencji (tylko ewidencja) |
| 0x7A | `RefLocal`      | typowana referencja do lokalnego skalara na stosie (adres `alloca` w AOT) |
| 0x7B | `RefObj`        | typowana referencja do obiektu na stercie (przekazanie wskaźnika w AOT) |
| 0x7C | `RefCheckedMut` | Modyfikowalna referencja Poziomu 1 |
| 0x7D | `RefUnsafeMut`  | Modyfikowalna referencja Poziomu 2 |

### Zachowanie poziomów w różnych trybach wykonania {#tier-behaviour-across-execution-modes}

| Tryb                | Dereferencja Poziomu 0 | Dereferencja Poziomu 1 | Dereferencja Poziomu 2 |
|---------------------|------------------------|------------------------|------------------------|
| Interpreter Poziomu 0      | pełne sprawdzenie | pełne sprawdzenie (bezpieczeństwo przede wszystkim) | pełne sprawdzenie (bezpieczeństwo przede wszystkim) |
| AOT Poziomu 1 (LLVM, debug)   | pełne sprawdzenie | bezpośredni odczyt | bezpośredni odczyt |
| AOT Poziomu 1 (LLVM, release) | pełne sprawdzenie, pomijane tam, gdzie analiza ucieczki dowodzi bezpieczeństwa | bezpośredni odczyt | bezpośredni odczyt |

Interpreter celowo waliduje *każdą* dereferencję niezależnie od poziomu —
jest wykonawcą domyślnie bezpiecznym. Poziom 1 i Poziom 2 dają korzyść
w postaci eliminacji sprawdzeń (0 ns narzutu) w trybie LLVM AOT Poziomu 1,
gdzie sprawdzenie zostało statycznie wyeliminowane przez dowód. Wykonanie
produkcyjne korzysta z tych dwóch poziomów (interpreter VBC Poziomu 0
oraz LLVM AOT Poziomu 1, z MLIR AOT dla jąder GPU); eksperymentalne
punkty wejścia JIT istnieją w `verum_compiler` i `verum_codegen::mlir::jit`
na potrzeby interaktywnego programowania, a nie jako poziom produkcyjny.

### Obniżanie do MLIR {#mlir-lowering}

Dialekt MLIR `verum` odzwierciedla operacje CBGR w VBC (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

W obniżaniu do LLVM (`crates/verum_codegen/src/llvm/vbc_lowering.rs`) każdy
wariant `verum_vbc::types::CbgrTier` odwzorowuje się na odpowiadający mu `RefTier`:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — referencja zarządzana; emituje pełną
  walidację zgodną z kontraktem nagłówka `core/mem`.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — `&checked T` dowiedzione przez kompilator;
  obniża się do bezpośredniego odczytu bez sprawdzania generacji.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — `&unsafe T` dowiedzione przez programistę;
  obniża się do niesprawdzanego surowego odczytu.

## Wątki i współbieżność {#threads-and-concurrency}

CBGR został zaprojektowany tak, aby na gorącej ścieżce był bezblokadowy:

- Lokalna sterta per wątek eliminuje rywalizację o zamki.
- Generacje są odczytywane atomowo (na x86_64 TSO nie są potrzebne bariery pamięci).
- Wskaźniki zagrożenia (`core/mem/hazard.vr`) chronią współbieżne wątki
  czytające przed przedwczesnym odzyskaniem pamięci.

Na architekturach o słabym porządkowaniu pamięci (aarch64) uporządkowanie
`Acquire` przy dereferencji oraz `Release`/`AcqRel` przy zwalnianiu i
unieważnianiu zapewniają wymaganą widoczność między wątkami.

## Parametry konfiguracyjne analiz {#analysis-configuration-knobs}

CBGR udostępnia jednolitą powierzchnię konfiguracji we wszystkich
przebiegach analizy statycznej. **Każdy wymieniony poniżej przełącznik
jest honorowany przez kod konsumenta** i utrwalony testem jednostkowym
wewnątrz odpowiedniego modułu analizatora — kontrakt od strony
użytkownika brzmi „ustaw pole, zobacz różnicę”.

Konfiguracje mają jednolitą budowę:

* Każda struktura `*Config` zawiera wartości domyślne odpowiednie dla produkcji.
* Tam, gdzie ta sama konfiguracja ma wiele trybów (agresywny,
  konserwatywny, wyłączony), udostępniają je konstruktory fabryczne.
* Tam, gdzie istnieje struktura wyniku, odzwierciedla ona wartości
  logiczne konfiguracji poprzez akcesory `*()`, dzięki czemu generatory
  diagnostyk nigdy nie muszą ponownie odczytywać wewnętrznego stanu analizatora.
* Pola progowe w stylu `min_confidence` filtrują każdą klasę ostrzeżeń
  identycznie (jeden przebieg filtrowania na detektor, stosowany centralnie).
* Pola limitów `max_*` z wartością domyślną `0` oznaczają „bez limitu”;
  dowolna wartość dodatnia ogranicza koszt analizy kosztem możliwości
  pominięcia wpisów w obciętej końcówce (udokumentowane w komentarzach
  w kodzie źródłowym analizatora).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Pole                   | Domyślnie | Co kontroluje                                          |
|------------------------|-----------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`    | Faza 1 (tworzenie czasu życia dla każdej referencji). Gdy `false`, analizator całkowicie pomija Fazę 1; kolejne fazy widzą pustą mapę `ref_lifetimes`. Używane przez systemy osadzające importujące identyfikatory czasów życia z nadrzędnego IR. |
| `check_outlives`       | `true`    | Faza 4 (rozwiązywanie ograniczeń). Gdy `false`, wektor ograniczeń nadal jest udostępniany (wywołujący sterujący własnym solverem go konsumują), ale `violations` pozostaje puste, a `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`    | Udostępniane przez `LifetimeAnalysisResult.detailed_diagnostics()`. Generatory diagnostyk sprawdzają tę wartość, aby wybrać między trybem szczegółowym (zakres / region / łańcuch zależności) a zwięzłym (jednowierszowe podsumowanie). |
| `max_iterations`       | `1000`    | Górna granica pętli punktu stałego żywotności (*liveness*). Zapobiega nieograniczonemu czasowi analizy dla patologicznych grafów sterowania (CFG). |

### `NllConfig` {#nllconfig}

| Pole                   | Domyślnie | Co kontroluje                                          |
|------------------------|-----------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`    | Udostępniane przez `NllAnalysisResult.two_phase_borrows_enabled()`. Generatory diagnostyk odczytują to przy wyjaśnianiu odrzucenia jednofazowego zapożyczenia — gdy `false`, komunikat może zasugerować włączenie zapożyczeń dwufazowych jako rozwiązanie; gdy `true`, odrzucenie ma charakter strukturalny. |
| `polonius_mode`        | `false`   | Udostępniane przez `NllAnalysisResult.polonius_mode()`. Oznacza wynik na potrzeby dalszego śledzenia pochodzenia w trybie Polonius. |
| `max_iterations`       | `1000`    | Górna granica obu pętli punktu stałego: żywotności oraz rozwiązywania ograniczeń. |
| `detailed_diagnostics` | `true`    | Udostępniane przez `NllAnalysisResult.detailed_diagnostics()` dla trybu szczegółowego lub zwięzłego. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Pole                 | Domyślnie       | Co kontroluje                                       |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | Gdy `false`, alokacje `AllocationKind::Stack` są pomijane w analizie (czas życia na stosie jest strukturalny, a nie stertowy). |
| `track_temporaries`  | `false`         | Taka sama rola jak `track_stack` dla `AllocationKind::Temporary` (alokacji wyników wyrażeń). Systemy osadzające wymagające ich śledzenia włączają tę opcję jawnie. |
| `detect_leaks`       | `true`          | Przebieg wykrywania wycieków. Gdy `false`, lista ostrzeżeń o wyciekach jest pusta niezależnie od stanu analizy. |
| `min_confidence`     | `0.5`           | Filtruje każdą klasę ostrzeżeń (double-free, use-after-free, wyciek), której `confidence` jest poniżej progu. |
| `max_blocks`         | `0` (bez limitu)| Ogranicza przejście bloków CFG w `extract_allocation_sites`. Kompromis: ograniczony koszt analizy kosztem możliwości pominięcia alokacji w obciętej końcówce. |

### `PoloniusConfig` {#poloniusconfig}

| Pole                 | Domyślnie | Co kontroluje                                          |
|----------------------|-----------|--------------------------------------------------------|
| `max_iterations`     | `1000`    | Górna granica pętli punktu stałego w stylu Dataloga w `compute_output_facts`. |
| `location_sensitive` | `true`    | Udostępniane przez `PoloniusAnalysisResult.is_location_sensitive()`. Generatory diagnostyk odczytują to przy wyjaśnianiu odrzucenia zapożyczenia — gdy `false`, komunikat może zasugerować włączenie analizy wrażliwej na lokalizację; gdy `true`, odrzucenie jest strukturalne. |
| `check_moves`        | `true`    | Udostępniane przez `PoloniusAnalysisResult.check_moves_enabled()`. Konsumenci opakowujący analizator integracją z `MoveTracker` sprawdzają tę flagę przed odpytaniem trackera — `false` tłumi klasę błędów przenoszenia na powierzchni diagnostycznej. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Pole                     | Domyślnie | Co kontroluje                                          |
|--------------------------|-----------|--------------------------------------------------------|
| `enable_interprocedural` | `true`    | Międzyproceduralna analiza ucieczki. Wyłączenie powoduje powrót do konserwatywnych wyników dla pojedynczej funkcji. |
| `max_iterations`         | `100`     | Górna granica międzyproceduralnej pętli punktu stałego. |

### `AbstractionConfig` (abstrakcja predykatów wrażliwa na ścieżkę) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Pole                    | Domyślnie | Co kontroluje                                          |
|-------------------------|-----------|--------------------------------------------------------|
| `max_abstraction_level` | `4`       | Ogranicza poziom abstrakcji żądany przez `abstract_predicate`. Wyższy → bardziej agresywny (mniej precyzyjny). |
| `path_threshold`        | `50`      | `merge_similar_paths` pomija pracę, gdy liczba ścieżek jest poniżej tej wartości. |
| Bramka równoważności SMT | `true`    | Włącza sprawdzanie równoważności predykatów wspierane przez SMT. Gdy `false`, mechanizm scalania zwraca konserwatywną odpowiedź „brak dowodu równoważności” bez wywoływania warstwy SMT (licznik statystyk nadal rośnie). |
| `use_subsumption`       | `true`    | Bramkuje symetrycznie sprawdzenia subsumpcji predykatów wspierane przez SMT. Udostępniane przez `subsumption_enabled()`. |
| `use_widening`          | `true`    | Główny przełącznik nad `abstract_level3`. Gdy `false`, poziom 3 wraca do poziomu 2 (bez poszerzania *widening*) — zachowuje precyzję kosztem wolniejszej zbieżności w głęboko zagnieżdżonych pętlach. Udostępniane przez `widening_enabled()`. |
| `widening_threshold`    | `3`       | Gdy poszerzanie jest włączone: wykonaj poszerzanie po tylu iteracjach na tym samym skrócie predykatu. |
| `max_cache_size`        | `10000`   | Ogranicza pamięci podręczne abstrakcji / równoważności / subsumpcji w celu ograniczenia wzrostu zużycia pamięci przy długich uruchomieniach. |
| `incremental_merging`   | `true`    | Udostępniane przez `incremental_merging_enabled()`. Zewnętrzne enumeratory wytwarzające listy ścieżek sprawdzają tę wartość, aby zdecydować, czy scalać ścieżki na bieżąco w trakcie generowania (przyrostowo), czy zgromadzić pełną listę i scalić ją raz na końcu. |

### `PromotionConfig` {#promotionconfig}

| Pole                   | Domyślnie | Co kontroluje                                          |
|------------------------|-----------|--------------------------------------------------------|
| `enable_promotion`     | `true`    | Główny przełącznik. Gdy `false`, każda referencja trafia do `KeepManagedConservative` niezależnie od analizy. |
| `extra_conservative`   | `false`   | Dodaje sprawdzenia bezpieczeństwa przekraczania `async`/`await` oraz ścieżek wyjątków do werdyktu promocji. `aggressive()` je zeruje; `conservative()` je ustawia. |
| `allow_heap_promotion` | `false`   | Gdy `false` (domyślnie), referencja z `is_stack_allocated == false` wraca do `KeepManagedConservative`, nawet gdy analiza dominacji i ucieczki ją zatwierdza. Bezpieczna wartość domyślna — promocje zakorzenione na stercie wymagają dodatkowej analizy żywotności, której analizator nie wytworzył dla tej referencji. `PromotionConfig::aggressive()` przestawia to na `true`. |
| `confidence_threshold` | `0.95`    | Informacyjny próg pewności zapisany w konfiguracji promocji. |

Konstruktory pomocnicze:

| Konstruktor      | Efekt |
|------------------|--------|
| `default()`      | Włączona z bezpieczną wartością domyślną dla sterty (bez promocji ze sterty). |
| `aggressive()`   | Włączona, dopuszcza promocję ze sterty, niższy próg pewności (0.80). |
| `conservative()` | Włączona z ustawionym `extra_conservative` i restrykcyjnym progiem pewności (0.99). |
| `disabled()`     | Główny przełącznik wyłączony — każda referencja pozostaje zarządzana. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Pole                  | Domyślnie       | Co kontroluje                                         |
|-----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`   | `true`          | Przebieg wykrywania wyścigów danych. `false` zwraca pustą listę ostrzeżeń o wyścigach danych. |
| `detect_deadlocks`    | `true`          | Wykrywanie cykli blokad. `false` zwraca pustą listę ostrzeżeń o zakleszczeniach. |
| `check_thread_safety` | `true`          | Skanowanie powierzchni `Send`/`Sync`. |
| `min_confidence`      | `0.5`           | Filtruje każde ostrzeżenie, którego `confidence` jest poniżej progu. |
| `max_accesses`        | `0` (bez limitu)| Ogranicza listę dostępów do pamięci w analizatorze. Po osiągnięciu limitu `extract_accesses` kończy działanie wcześniej. |

### `EnhancedContextConfig` (analiza wrażliwa na kontekst) {#enhancedcontextconfig-context-sensitive-analysis}

| Pole             | Domyślnie | Co kontroluje                                       |
|------------------|-----------|-----------------------------------------------------|
| `flow_sensitive` | `false`   | Udostępniane przez `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Dalsze analizy utrzymujące stan per przepływ odczytują to, aby zdecydować, czy zainstalować, czy pominąć mapę stanu przepływu. |
| `adaptive_depth` | `false`   | Gdy `true`, `with_config` instaluje `AdaptiveDepthPolicy::new(default_depth, max_depth)`, więc zależny slot bierze udział w analizie. Udostępniane przez `adaptive_depth_enabled()`. |
| `compression`    | `false`   | Gdy `true`, `with_config` instaluje nowy `ContextCompressor`, jeśli żaden nie jest ustawiony; wcześniej istniejące niestandardowe kompresory są zachowywane. Udostępniane przez `compression_enabled()`. |
| `default_depth`  | `3`       | Domyślna głębokość analizy używana, gdy `adaptive_depth == false`. Udostępniane przez `default_depth()`. |
| `max_depth`      | `10`      | Twarda górna granica głębokości kontekstu (sprawdzenie bezpieczeństwa). Udostępniane przez `max_depth()`. |

Konstruktor pomocniczy `EnhancedContextConfig::all_enabled()` przestawia
trzy wartości logiczne na `true` i zachowuje domyślne głębokości (`3` / `10`).
Wywołanie `with_config(EnhancedContextConfig::all_enabled())` na świeżym
`ContextSensitiveAnalyzer::new()` daje taki sam efekt końcowy jak
konstruktor `with_all_enhancements()` — `depth_policy` i kompresor są
instalowane automatycznie.

### `ParallelConfig` (równoległa analiza wrażliwa na kontekst) {#parallelconfig-context-sensitive-parallel-analysis}

| Pole            | Domyślnie          | Co kontroluje                                          |
|-----------------|--------------------|--------------------------------------------------------|
| `threshold`     | `10`               | `should_parallelize` zwraca `true` dopiero wtedy, gdy rozmiar wejścia osiąga ten próg. Poniżej progu `analyze_parallel` działa sekwencyjnie. |
| `max_threads`   | `0` (domyślne rayon)| Gdy `> 0`, `analyze_parallel` instaluje dedykowaną pulę `rayon::ThreadPool` ograniczoną do tej liczby wątków roboczych na czas wywołania. Błędy utworzenia puli powodują powrót do puli globalnej. |
| `work_stealing` | `true`             | Udokumentowana postawa. Bazowy harmonogram Rayona zawsze stosuje *work-stealing*; akcesor `work_stealing_enabled()` istnieje dla diagnostyk prezentujących zadeklarowaną postawę. |

### `ValueTrackingConfig` (śledzenie konkretnych wartości na potrzeby uściślania analizy ucieczki) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Pole                           | Domyślnie | Co kontroluje                                      |
|--------------------------------|-----------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`    | Zapisy konkretnych wartości w `propagate_constant`, stała szybka ścieżka wewnątrz `propagate_binop` oraz ścieżka scalania do stałej w `propagate_phi`. Gdy `false`, nie jest zapisywany żaden stan konkretny; późniejsze zwijanie stałych nic nie widzi. |
| `enable_range_analysis`        | `true`    | Gałąź uściślania zakresów wewnątrz `propagate_binop`. Gdy `false`, obliczenia zakresów są całkowicie pomijane. |
| `enable_symbolic_execution`    | `true`    | Zapisy symbolicznych odbić w `propagate_constant`, `propagate_binop` i `propagate_phi`. Gdy `false`, nie tworzy się żadnego `SymbolicValue`. |
| `max_iterations`               | `100`     | Limit iteracji listy roboczej w `track_concrete_values_with_config`. Ogranicza koszt analizy na patologicznych grafach CFG; po jego przekroczeniu propagacja zatrzymuje się z dotychczas zapisanymi stanami bloków (częściowy wynik w miarę możliwości). |

Te trzy bramki dziedzinowe są niezależne — rezygnacja ze śledzenia
stałych utrzymuje aktywne śledzenie symboliczne i zakresowe (i odwrotnie),
dzięki czemu wywołujący mogą zbudować precyzyjny profil kosztu i
dokładności analizy. Konfiguracja jest przekazywana przy tworzeniu
`ValuePropagator` lub sterowaniu ulepszonym analizatorem ucieczki; oba
komponenty honorują ten sam kształt `ValueTrackingConfig` i propagują
bramki jednolicie przez swoją listę roboczą.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Pole                   | Domyślnie  | Co kontroluje                                       |
|------------------------|------------|-----------------------------------------------------|
| `file_name`            | `<source>` | Nazwa pliku źródłowego dla zakresów używana w renderowanych diagnostykach. |
| `include_tier_reasons` | `true`     | Dołącza powód pozostania na Poziomie 0 (rodzaj ucieczki, status dominacji itp.) jako notatkę. |
| `confidence_threshold` | `0.7`      | Tłumi ostrzeżenia, których pewność jest poniżej progu. |
| `include_help`         | `true`     | Dołącza kanoniczną sugestię poprawki. |
| `include_doc_urls`     | `true`     | Dołącza adres URL `verum-lang.org/errors/<code>`. |

### Testy podłączenia (dowód działania) {#wire-up-tests-proof-of-effect}

Każdy przełącznik wymieniony powyżej ma odpowiadający test jednostkowy w
swoim module analizatora, który weryfikuje udokumentowany efekt danego pola:

| Moduł                  | Testy podłączenia                                                |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (8-komórkowa tabela prawdy dla trzech wartości logicznych) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (4-komórkowa tabela prawdy dla dwóch wartości logicznych) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (16-komórkowa tabela prawdy dla czterech wartości logicznych, w `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Zestaw ten można uruchomić lokalnie poleceniem:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Zobacz także {#see-also}

- **[Stdlib → mem](/pl/docs/stdlib/mem)** — API od strony użytkownika.
- **[Język → CBGR](/pl/docs/language/cbgr)** — model programisty.
- **[Poziomy wykonania](/pl/docs/architecture/runtime-tiers)** — CBGR w
  interpreterze / trybie AOT.
