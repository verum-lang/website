---
sidebar_position: 4
title: mem
description: "Referencje generacyjne oparte na uprawnieniach (CBGR) — Heap, Shared, alokator, operacje surowe."
status: partial
status_detail: "Układ ThinRef/FatRef w CBGR, maski uprawnień, areny generacyjne, wskaźniki zagrożenia, odzyskiwanie pamięci oparte na epokach oraz klasy rozmiarów alokatora mają częściowe pokrycie w interpreterze i kodzie natywnym w core-tests/mem/*."
locale: "pl"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/pl/docs/stdlib/mem"
---

# `core.mem` — Zarządzanie pamięcią {#core-mem-memory-management}

`core.mem` to warstwa zarządzania pamięcią **Pierścienia 1 (`platform`)** implementująca CBGR (referencje generacyjne oparte na uprawnieniach, ang. *Capability-Based Generational References*), trójpoziomową reprezentację referencji (`ThinRef`, `FatRef`), osłabianie uprawnień (attenuation), odzyskiwanie pamięci oparte na epokach i wskaźnikach zagrożenia (hazard pointers), generacyjne areny liniowe oraz stos alokatora w stylu Mimalloc (`Segment`, 73 klasy rozmiarów, lokalny dla wątku `LocalHeap`).

- **Ścieżka importu:** `mount core.mem.{...};` (dla reeksportów głównych) lub jawne podmoduły, takie jak `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` oraz `core.mem.arena`.
- **Kiedy używać `core.mem` vs `core.base`:** Kod aplikacyjny zwykle alokuje przez `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` i typowane referencje z [`core.base`](/pl/docs/stdlib/base) (w `core.prelude`). Po `core.mem` sięgaj podczas pisania własnych alokatorów, aren zakresowych, bezblokadowych czytelników chronionych wskaźnikami zagrożenia, logiki osłabiania uprawnień lub diagnostyki czasu wykonania.

## Wybór strategii alokacji {#choosing-an-allocation-strategy}

| Potrzeba | Typ / Moduł | Zakres i narzut |
|---|---|---|
| Pojedyncza wartość posiadana na stercie | `Heap<T>` (`core.base` / preludium) | Wyłączny właściciel, deterministyczne zwalnianie, śledzone przez CBGR |
| Współdzielona własność między zadaniami | `Shared<T>` / `Weak<T>` (`core.base` / preludium) | Atomowy licznik referencji + słabe referencje przerywające cykle |
| Masowe alokacje żądania/ramki zwalniane razem | `GenerationalArena` (`core.mem.arena`) | Szybka alokacja wskaźnikowa (bump) + `reset()` całej areny |
| Bezblokadowe odczyty współbieżne z odroczonym zwalnianiem | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Bezpieczne odzyskiwanie bez blokad globalnych |
| Ograniczanie praw odczytu/zapisu/delegacji surowego wskaźnika | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Jawne sprawdzenia maski bitowej uprawnień |
| Własna alokacja płytowa / klas rozmiarów | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 klasy rozmiarów w stylu Mimalloc dla wnętrza środowiska uruchomieniowego |

## Szybki start {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Status modułu {#module-status}

Każdy moduł źródłowy `core.mem` zawiera w kodzie źródłowym deklarację
`@arch_module(..., lifecycle: Lifecycle.Definition)` wraz z pokryciem
testami zgodności w katalogu `core-tests/mem/`. Poniższa tabela rejestruje
zadeklarowany cykl życia każdego podmodułu oraz bieżące pokrycie zgodności
w czasie wykonania na Poziomie 0 (`--interp`) i Poziomie 1 (`--aot`).

| Oś | Symbole | Znaczenie |
|---|---|---|
| **Poziom** | `--interp` ✓ / `--aot` ✓ | Oba poziomy sprawdzają publiczny interfejs modułu; `--interp` jest wymagany, `--aot` śledzi parytet natywny. |
| **Pokrycie testami** | pełne / częściowe / brak | „Pełne” wymaga zestawów testów jednostkowych, właściwościowych, integracyjnych i regresyjnych w `core-tests/<x>/<y>/`. |

### Status poszczególnych modułów `core.mem` {#core-mem-per-module-status}

Tabela odzwierciedla cykl życia `@arch_module` zadeklarowany w każdym pliku
źródłowym oraz stan pokrycia testami w `core-tests/mem/`.

| Plik | Cykl życia | Poziom | Testy | Uwagi |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/capability/` — bity uprawnień, maski oraz prawa osłabiania (attenuation) |
| `header.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/header/` — 32-bajtowy układ `AllocationHeader` oraz akcesory generacji i epoki |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/size_class/` — wyszukiwanie klas rozmiarów, wyrównanie oraz rozmiarowanie nagłówków stron |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/thin_ref/` — konwersje pól konstruktora w obie strony, `.message()` oraz `.eq()` są pokryte w interpreterze |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/fat_ref/` — 32-bajtowy układ grubych referencji oraz akcesory metadanych |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/hazard/` — wywołania `hazard_stats()`, `force_reclaim_all()` i `cleanup_thread_hazards()` przechodzą w interpreterze |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/epoch/` — pokryty jest interfejs odczytu i zapisu; zwiększanie epoki współdzieli tę samą komórkę skalarną i operacje atomowe co `current_epoch` oraz funkcja pomocnicza resetu |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/allocator/` — statyczne kształty oraz rzeczywiste wywołania `cbgr_alloc` w obie strony przez `Heap<T>` / `Shared<T>`; międzygraniczne `realloc`, alokator kontekstowy oraz pełne przebiegi AOT pozostają częściowe |
| `arena.vr` | Definition | częściowe | pełne | `core-tests/mem/arena/` — stałe, konstruktory `ArenaConfig` (`default`, `fixed`, `custom`), ładunki wariantów `ArenaError` oraz cykl życia wzrostu segmentowego, migawki/przywracania i resetu |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/segment/` — bloki 32 MiB w stylu Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/heap/` — szybka ścieżka lokalna dla wątku, `Heap.new`, warianty `HeapError`, pola `HeapStats`, konwersja `From<SegmentError>` oraz klucze kodowania wskaźników oparte na entropii systemu (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/diagnostics/` — interfejs obserwacyjny tylko do odczytu |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/cap_audit/` — zdarzenia przejść uprawnień |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/cap_audit_ring/` — bezblokadowy pierścień SPMC |
| `mem_raw.vr` (w `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | pełne | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` oraz surowe operacje odczytu/zapisu — zob. `core-tests/intrinsics/` |
| `mod.vr` (korzeń modułu) | Definition | `--interp` ✓ · `--aot` oczekuje | pełne | `core-tests/mem/mod/` — typy z korzenia modułu (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), akcesory poziomu wykonania oraz reeksporty zbiorcze (w tym `init_encoding_keys` i `encoding_keys_are_seeded`) przez `mount core.mem.{Name}` |

Moduły przechodzą do statusu `--interp` ✓ · `--aot` ✓ po przejściu zestawów
testów jednostkowych, właściwościowych, integracyjnych i regresyjnych na obu poziomach.

### Granice pokrycia {#coverage-boundaries}

Ukierunkowana kontrola iteratora daje zgodne wyniki w interpreterze i w kodzie natywnym:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Nie przesądza to o wszystkich adapterach iteratorów ani ścieżkach konstruktorów.
Poziomy referencji, `Heap<T>`, interfejsy areny oraz epok mają zestawy testów
zgodności dla interpretera; pokrycie natywne musi zostać potwierdzone dla
konkretnego używanego API. Dokładny zakres znajduje się w zestawie testów
zgodności każdego modułu w `core-tests/mem/`.

## Interfejs API według plików {#file-by-file-api-surface}

| Plik | Zawartość |
|---|---|
| `allocator.vr` | Protokół `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (32-bajtowe metadane CBGR), `MemValidationError` / alias `ValidationError`, bity `FLAG_*` |
| `thin_ref.vr` | `ThinRef<T>` (16 bajtów), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 bajty) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — śledzenie epok i wywołania zwrotne unieważnienia |
| `capability.vr` | `MemCapability` + bity `CAP_*`, funkcje pomocnicze zawierania/osłabiania/delegacji/unieważniania/walidacji, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — bajtowa arena liniowa (bump arena) ze wzrostem segmentowym z przypinaniem i unieważnianiem generacji w czasie O(1) |
| `segment.vr` | `Segment` — regiony wirtualne 32 MiB, w stylu mimalloc |
| `size_class.vr` | Tabela 73 klas rozmiarów (w stylu Mimalloc); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — alokacja lokalna dla wątku; klucze kodowania wskaźników listy wolnych bloków `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | Interfejs obserwacyjny `MemHeaderView` tylko do odczytu; `live_allocations` |
| `cap_audit.vr` | Typ zdarzenia przejścia uprawnień `CapEvent` |
| `cap_audit_ring.vr` | Bezblokadowy bufor pierścieniowy SPMC dla `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (w `core.intrinsics.runtime`, nie w `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — wszystkie przyjmujące adresy |

---

## Referencje — trzy poziomy {#references-three-tiers}

### `ThinRef<T>` — 16 bajtów {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bity 0-15: flagi uprawnień; bity 16-31: epoka
};
```

Używana dla `&T`, gdy `T: Sized`. Pola `generation` oraz `epoch_and_caps` są
ustalane w momencie utworzenia referencji; sprawdzenie CBGR porównuje je
z `AllocationHeader` alokacji podczas walidacji. Walidacja natywna sprawdza
przynależność do aktywnej alokacji pod blokadą koszyka rejestru alokacji przed
odczytem niezerowej generacji, epoki oraz przecięcia migawki uprawnień z
bieżącymi uprawnieniami — zapobiegając błędom nawet po zwolnieniu strony OS
przez alokator. Sprawdzana dereferencja przez `ThinRef<T>.try_deref(&self)`
lub `deref_thin` zwraca ograniczony zakresem typ afiniczny (`affine`)
`ThinRefGuard<T>`, który utrzymuje opublikowany slot zagrożenia przez
wszystkie odczyty aż do zniszczenia strażnika.

Referencja pakuje **uprawnienia na młodszych bitach, a epokę na starszych**:
`pack_epoch_caps` (`capability.vr`) ma postać
`((epoch as UInt32) << 16) | (caps as UInt32)`. Odczytuj je za pomocą
`unpack_epoch` / `unpack_caps` albo akcesorów `.epoch()` / `.capabilities()`
na referencji, zamiast ręcznego przesuwania bitowego.

### `FatRef<T>` — 32 bajty {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // wymazany do Byte; typ elementu pozostaje w `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bity 0-15: uprawnienia; bity 16-31: epoka
    metadata: Int,            // długość wycinka, wskaźnik vtable dyn-protokołu itd.
    offset_from_base: UInt32, // niezerowe dla referencji wewnętrznych
    reserved: UInt32,         // format składowania wycinka
};
```

Migawka wycinka (slice) przechowuje liczbę swoich elementów oraz przesunięcie
bajtowe względem pierwotnej alokacji. Jej format składowania określa odstęp
między elementami w pamięci. Zero oznacza 8-bajtowe sloty wartości, wartości
1, 2, 4 i 8 oznaczają spakowane liczby całkowite, a `0x84` i `0x88` oznaczają
spakowane liczby zmiennoprzecinkowe. Metadane obiektu protokołu przechowują
wskaźnik do jego vtable. Operacje na wycinkach przyjmują `FatRef<[T]>`.

Dla aktywnej alokacji CBGR niebezpieczny konstruktor `fat_ref_from_heap`
odczytuje generację, epokę i bieżące prawa z nagłówka alokacji. Należy podać
liczbę zainicjowanych elementów, żądane prawa oraz rzeczywisty format
składowania. `slice_view` i `split_at` zachowują tę tożsamość i obliczają
przesunięcia w bajtach, również dla wycinków zagnieżdżonych.

Podczas dostępu do elementu należy przekazać oryginalne typowane zaplecze
(backing). `read_element` kopiuje wartość, której typ implementuje `Copy`.
Dwie funkcje wizytujące otrzymują wycinek jednoelementowy: współdzielony dla
`with_element` oraz wyłączny dla `with_element_mut`. W tym przykładzie zapis
trafia pod indeks 3 oryginalnego zaplecza.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

Unieważnienie (revocation) również pożycza oryginalne zaplecze. Posiadając
prawo unieważniania, `snapshot.revoke(backing)` unieważnia każdą kopię i
podwycinek tej generacji. Ponowne unieważnienie zwraca błąd.

Fizyczny nośnik ma układ pokazany powyżej. Zapytanie bajtkodowe, takie jak
`FatRef<[Int]>.size`, wymaga dowodu układu docelowego dla tej reprezentacji C.
Obraz bez takiego dowodu zgłasza `unresolved declared type layout`.

### `AllocationHeader` — 32 bajty, wyrównany do linii pamięci podręcznej {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // offset  0 — bajty ładunku, bez nagłówka
    alignment:      UInt16,   // offset  4 — żądane wyrównanie (walidowane <= 4096)
    base_offset:    UInt16,   // offset  6 — adres nagłówka - baza malloc
    generation:     UInt32,   // offset  8 — atomowe; zwiększane przy zwolnieniu (HOT)
    epoch_and_caps: UInt32,   // offset 12 — atomowe; epoka na młodszych, uprawnienia na starszych
    type_id:        UInt32,   // offset 16
    flags:          UInt32,   // offset 20
    ref_count:      UInt32,   // offset 24 — atomowe; alokacja zaczyna od 1
    total:          UInt32,   // offset 28 — zapas początkowy + nagłówek + ładunek
};
```

Dokładnie 32 bajty, wyrównane do 32 bajtów, a kolejność pól JEST kolejnością
bajtów — `ALLOCATION_HEADER_EPOCH_OFFSET` (12) i `_CAPABILITIES_OFFSET` (14)
indeksują bezpośrednio w polu `epoch_and_caps` nagłówka na architekturze
little-endian. Ta reprezentacja nagłówka alokacji różni się od migawki
referencji. Odczytuj pola nagłówka przez `load_epoch()` i
`load_capabilities()`; funkcje pomocnicze pack/unpack dla referencji
dotyczą wyłącznie migawek `ThinRef` i `FatRef`.

Dodawany przed każdą alokacją śledzoną przez CBGR. Nagłówek znajduje się
w tej samej linii pamięci podręcznej co obiekt (lub obok niego), dzięki
czemu sprawdzenie CBGR zazwyczaj trafia w gorącą pamięć L1.

### Walidacja referencji {#reference-validation}

Bezpieczny dostęp wymaga, aby metadane alokacji pozostały żywe przez cały
czas walidacji i kolejnego dostępu do pamięci. Dla aktywnej alokacji
sprawdzenie porównuje niezerową generację i epokę referencji z nagłówkiem
alokacji, a następnie wyznacza część wspólną uprawnień referencji i bieżących
uprawnień właściciela. Odczyt wymaga `Read`; modyfikacja wymaga ponadto
`Write`. Cofniętego uprawnienia nie można odzyskać przez utworzenie
referencji do pola ze starszej migawki.

Na Poziomie 1 natywnego AOT walidacja CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) oraz
unieważnianie (`verum_cbgr_invalidate`) weryfikują przynależność do aktywnej
alokacji pod blokadą koszyka rejestru alokacji przed odczytem pól generacji,
epoki lub uprawnień. Sprawdzanie przynależności pod blokadą zapobiega błędom
na odmapowanych lub zwolnionych alokacjach (w tym dużych stronach
odmapowanych przez OS) oraz eliminuje wyścigi TOCTOU przy współbieżnym
wycofywaniu bez maskowania sygnałów ani niesprawdzonych odczytów nagłówka po
walidacji. Interpreter analogicznie sprawdza swój rejestr alokacji przed
odczytem nagłówków alokacji mostkowych (bridge-allocation).

Projekt środowiska uruchomieniowego zakłada sprawdzenie CBGR poniżej 15 ns.
Jest to budżet wydajnościowy, a nie gwarancja dla każdego backendu ani
dowód bezpieczeństwa pamięci.

---

## `Heap<T>` — alokacja wyłącznej własności {#heap-unique-owned-allocation}

`Heap<T>` i `Shared<T>` są zadeklarowane w `core.base.memory`, a nie w
`core.mem` — zaimportuj je z `core.base` (`mount core.base.{Heap, Shared};`).
Zostały udokumentowane tutaj, ponieważ ich układ stanowi trójka CBGR
(`ptr`, `generation`, `epoch`), a każda operacja na nich przechodzi przez
alokator `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // panikuje przy OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // niebezpieczne
```

### Własność {#ownership}

`Heap<T>` ma właściciela afinicznego. Argument przekazywany przez wartość
przenosi tego właściciela. Pożyczenie przez `&Heap<T>` lub `&mut Heap<T>`
pozostawia własność u wywołującego. Wiązanie z wywnioskowanym typem, takie
jak `let item = Heap.new(value)`, przenosi ten sam kontrakt własności co
wiązanie z jawną adnotacją typu.

`into_raw` przekazuje alokację wywołującemu. Aby ją odzyskać, przekaż ten
sam wskaźnik dokładnie raz do `Heap.from_raw` z pierwotnym typem elementu.

Sterta może posiadać funkcję lub domknięcie. Zapisana sygnatura obejmuje
typy parametrów i typu zwracanego, wymagane konteksty oraz informację, czy
funkcja może ulec zawieszeniu. Operacja oczekująca innej sygnatury kończy się
błędem przed zwolnieniem zapisanego wywołania zwrotnego. Domknięcie utrzymuje
przechwycone wartości przy życiu do czasu zwolnienia go przez ostatniego
właściciela.

`List<Heap<T>>` jest właścicielem każdej wstawionej do niej alokacji.
Przekazanie nazwanej wartości sterty do `push` przenosi odpowiedzialność za
zwolnienie tej alokacji, także wtedy, gdy funkcja dodająca powróci przed
odczytaniem listy.

### Introspekcja {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // wyciek; zwraca mutowalną referencję o statycznym czasie życia
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // epoka nagłówka, nie referencji
```

### Implementacje {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (gdy `T: Clone`),
`Debug`, `Display` (oba, gdy `T` je implementuje), `Eq`, `Ord`, `Hash`,
`Default` (gdy `T: Default`).

Zadeklarowana implementacja `Heap<T>.clone()` alokuje nowy obiekt `Heap`
zawierający wynik `T.clone()`. Nowa alokacja nie czyni tego wyniku
rekurencyjnie niezależnym: zagnieżdżone referencje oraz uchwyty `Shared`
zachowują współdzielenie określone przez ich własne kontrakty klonowania.
Zobacz [głębokość kopiowania](/pl/docs/language/memory-model#copy-depth);
samo `T: Clone` nie obiecuje głęboko odizolowanej migawki ani wsparcia
w każdym backendzie.

Interpreter odrzuca jawne wywołanie `Heap.clone()` na jego natywnej alokacji
CBGR diagnostyką układu nośnika; natywne alokacje CBGR nie obsługują
`Heap.clone()` w interpreterze.
[Kontrole nośnika w interpreterze](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — atomowe zliczanie referencji {#shared-atomically-ref-counted}

Każde pomyślne wywołanie `Shared.new(value)` tworzy osobną alokację.
Sklonowanie uchwytu dodaje silnego właściciela tej samej alokacji. Jeśli `s`
zaczyna jako jedyny właściciel, `s.ptr_eq(&copy)` zwraca `true` dla
`let copy = s.clone();`. Licznik silnych referencji rośnie z jednego do
dwóch i wraca do jednego, gdy `copy` opuszcza zakres.

Moduł deklarujący własny typ `Shared<T>` może zaimportować typ standardowy
za pomocą `mount core.base.memory.Shared as SharedAllocation;`. W tym module
`SharedAllocation.new(37)` wywołuje konstruktor standardowy, a `Shared.new(36)`
wywołuje lokalnie zadeklarowany konstruktor.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // zwiększa licznik referencji
s.downgrade() -> Weak<T>            // nie zwiększa silnego licznika
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; NIC nie mówi o weak
s.get_mut() -> Maybe<&mut T>        // Some, gdy strong == 1 ORAZ weak == 0
s.make_unique() -> &mut T           // kopiowanie przy zapisie; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok, gdy unikalny
s.ptr_eq(&other) -> Bool            // ta sama alokacja, nie ta sama wartość
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Te dwa warunki różnią się od siebie: po pojedynczym `downgrade()` metoda
`is_unique()` nadal zwraca `true` (silny licznik wciąż wynosi 1), podczas
gdy `get_mut()` zwraca `Maybe.None`, ponieważ istnieje słaby obserwator.

`Weak<T>` przechowuje tę samą trójkę i nie utrzymuje wartości przy życiu:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some, dopóki cel żyje
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Skopiowanie słabego uchwytu zwiększa `weak_count()` o jeden. Zniszczenie tej
kopii zwalnia jednego obserwatora. Alokacja pozostaje dostępna dla innych
obserwatorów po zniszczeniu ostatniego silnego właściciela, a `upgrade()`
zwraca wtedy `Maybe.None`.

---

## Protokół `Allocator` {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Dwie cechy tej sygnatury są fundamentalne:

* protokół przyjmuje **`size` i `align` osobno**, a nie `Layout` — `Layout`
  jest typem pomocniczym używanym przez kod kontenerów, a nie częścią tego
  protokołu;
* `alloc` zwraca **trójkę** `(ptr, generation, epoch)`, a nie goły
  wskaźnik. Są to komponenty wskaźnika, generacji oraz epoki potrzebne
  do skonstruowania zwalidowanej referencji `ThinRef` bezpośrednio z
  odpowiedzi alokatora zamiast odczytywania nagłówka z powrotem.

Domyślną implementacją jest `GlobalAllocator`; przekazuje ona wywołania do
`cbgr_alloc` i powiązanych funkcji poniżej.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // bajty
    public align_: Int,   // bajty (potęga 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // panikuje przy błędnym wejściu
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // zawodny (fallible)
    fn from_size(size: Int) -> Layout                       // wyrównanie naturalne
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // układ [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // układ sekwencyjny
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` panikuje przy nieprawidłowym wyrównaniu (niedodatnim lub
niebędącym potęgą dwójki) albo ujemnym rozmiarze — na każdej granicy zaufania
(FFI, dane zdeserializowane) używaj `try_from_size_align`.

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // czytelny dla człowieka
```

Implementuje `Display` (kierowane przez `.message()`), `Debug` oraz `Eq`
(dla każdego wariantu; warianty z ładunkiem porównują ładunki).

### Domyślny alokator — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Surowe zwalnianie i zmiana rozmiaru wymagają zakresu `unsafe`. Wywołujący jest
wyłącznym właścicielem żywego bloku, przy zmianie rozmiaru podaje jego
pierwotny rozmiar i po powodzeniu kończy wszelkie użycia starego adresu.
Nieudana zmiana rozmiaru pozostawia pierwotną alokację dostępną.
`cbgr_dealloc` odczytuje rozmiar z nagłówka alokacji.

### Alokator o zasięgu kontekstu {#context-scoped-allocator}

Funkcja deklaruje `using [AllocationContext]`, aby korzystać z alokatora
wywołującego. Instancję wiąże się za pomocą
`provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`.
Zagnieżdżony zakres może dostarczyć własną instancję. Opuszczenie tego
zakresu przywraca dostawcę z zakresu otaczającego.

`alloc`, `alloc_zeroed` i `realloc` zwracają zapisywalny surowy wskaźnik,
generację alokacji oraz epokę. Wskaźnik należy przekazać z powrotem do tego
samego alokatora. W przypadku `MemStackAllocator` wywołanie `reset()`
udostępnia zarezerwowane bajty do ponownego użycia, a `shutdown()` zwalnia
blok zaplecza. Najpierw należy zakończyć korzystanie ze wszystkich
pozostałych wskaźników. Arena ma jednego właściciela; jej zniszczenie
zwalnia blok zaplecza.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Surowe zapisy o stałej szerokości (`store_byte`, `store_i32`, `store_i64`
oraz surowe `*ptr = value`) śledzą uprawnienia zapisu do lokalnego slotu
natywnie na Poziomie 1 AOT, jak również na Poziomie 0, odrzucając zapisy
przez wskaźniki wywiedzione z pożyczeń tylko do odczytu przy jednoczesnym
zachowaniu uprawnień zapisu zachowanych alokacji w ramach `retain_copy`.

### Statystyki sterty płytkowej (slab heap) {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` tworzy jawną stertę (obok
`TieredAllocator`, `SimpleAllocator` i `MemStackAllocator`). Jej migawka
`stats() -> AllocStats` zlicza udane alokacje, dealokacje, bezpośrednie duże mapowania,
skumulowane żądane bajty oraz aktualnie zmapowane strony płytkowe (slab).
Ogólnoprocesowa funkcja `mapped_slab_pages()` zlicza mapowania płytkowe we
wszystkich tych stertach. Pusta strona może pozostać zmapowana do ponownego
użycia. Wywołaj `release_empty_pages()` na właścicielu, aby zebrać zwrócone
sloty i odmapować puste strony. Pomyślny wynik podaje liczbę zwolnionych
stron.

Dla żywego bloku uzyskanego bezpośrednio z `cbgr_alloc` lub `cbgr_realloc`
niebezpieczna funkcja `get_header_from_ptr` odczytuje jego wbudowany
nagłówek CBGR.

---

## Wyrównanie {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Nie istnieje `is_aligned(value, align)` — testuj je jako
`align_down(value, align) == value`. Predykaty na poziomie wskaźników
znajdują się w `core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Wskaźniki zagrożenia (hazard pointers) {#hazard-pointers}

Czytelnik wywołuje `acquire_hazard(ptr)`, ponownie sprawdza współdzielone
źródło, które dostarczyło wskaźnik, i utrzymuje zwróconego strażnika
`HazardGuard` przy życiu przez cały czas trwania dostępu. Każdy wątek może
utrzymywać osiem strażników. Zniszczenie strażnika zwalnia jego slot do
natychmiastowego ponownego użycia w dowolnej kolejności. Metoda konsumująca
`guard.release()` kończy ochronę w sposób jawny, a `guard.release_in_place()`
czyści publikację idempotentnie (używane przez destruktory opakowań, takie jak
`ThinRefGuard<T>`).

Wątek będący właścicielem usuwa alokację ze współdzielonej publikacji przed
jednokrotnym wywołaniem `unsafe { retire_hazard(ptr, size); }`. Należy
przekazać blok uzyskany z `core.mem.allocator.cbgr_alloc` lub niskopoziomowej
funkcji wbudowanej `core.intrinsics.runtime.cbgr.cbgr_allocate` oraz jego
pierwotny dodatni rozmiar. Skan zwalnia bazową pamięć CBGR po zniszczeniu
ostatniego strażnika chroniącego dany adres. `force_reclaim_all()` skanuje
oczekujące wycofania ze wszystkich wątków. `cleanup_thread_hazards()` zwalnia
rejestrację wywołującego wątku. Strażniki pozostające przy życiu nadal
chronią swoje alokacje.

Sprawdzana dereferencja przez `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>`
lub `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>`
zwraca ograniczony zakresem typ afiniczny (`affine`) `ThinRefGuard<T>`
(implementujący `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` i `Drop`).
Po odrzuceniu wskaźników null oraz braku uprawnienia do odczytu `try_deref`
publikuje wskaźnik zagrożenia z uporządkowaniem `SeqCst` przed uruchomieniem
pełnej walidacji generacji i epoki na każdym poziomie wykonania, w tym AOT
(bez obejścia samego sprawdzenia null), oraz utrzymuje opublikowany slot
zagrożenia wewnątrz `ThinRefGuard<T>` przez wszystkie odczyty aż do zniszczenia
strażnika. Pożyczenia wywiedzione przez `*guard` lub `guard.as_ref()` są
statycznie powiązane z zakresem strażnika (`E312` odrzuca uciekające
pożyczenia). `Heap<T>.drop` oraz `cbgr_dealloc` koordynują wycofywanie
przez `core.mem.hazard`: generacja jest unieważniana natychmiast, natomiast
destrukcja ładunku i fizyczna dealokacja są odraczane do czasu zwolnienia
wszystkich aktywnych strażników zagrożenia, z deterministycznym odzyskaniem
pamięci przy zniszczeniu ostatniego chroniącego strażnika.

### Domena zagrożeń, strażnik oraz API wycofywania CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats`
oraz `force_reclaim_all` są reeksportowane w `core.mem`. Typy i funkcje
`HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`,
`retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` oraz
stałe strojenia należy importować bezpośrednio z `core.mem.hazard`.

```verum
// Uchwyt ogólnoprocesowej domeny zagrożeń (import z core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; zwraca poprzednią epokę
    public fn current_epoch(&self) -> Int;   // odczyt Acquire
}

// Szybkie sprawdzenie: true, gdy dowolny wątek opublikował wskaźnik zagrożenia
public fn hazard_domain_active() -> Bool;

// Afiniczny strażnik publikacji pojedynczego slotu
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempotentne; wyzwala odzyskiwanie przy oczekujących wycofaniach
}

// Pozyskiwanie, wycofywanie, odzyskiwanie i zamykanie wątków
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Funkcja | Zachowanie |
|---|---|
| `retire_hazard(ptr, size)` | Unieważnia generację CBGR i kolejkuje `ptr` (z `cbgr_alloc` lub `core.intrinsics.runtime.cbgr.cbgr_allocate`) do odroczonego `cbgr_deallocate`; wyzwala `force_reclaim_all()` po osiągnięciu `RETIRED_THRESHOLD`. Panikuje, jeśli `ptr` jest null lub `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Używana przez `cbgr_dealloc`. Kieruje bezpośrednio do `cbgr_deallocate`, gdy żadna domena zagrożeń nie jest aktywna; w przeciwnym razie unieważnia generację (`SeqCst`) i zwalnia natychmiast, jeśli jest niechroniony, lub kolejkuje, jeśli dowolny żywy `HazardGuard` przypina `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Używana przez `Heap<T>.drop`. Najpierw unieważnia generację (`SeqCst`), a następnie wywołuje `drop_fn(ptr)` i `cbgr_deallocate` natychmiast, gdy obiekt jest niechroniony, lub odracza zarówno destrukcję ładunku, jak i dealokację do zniszczenia ostatniego chroniącego strażnika. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Atomowo zwiększa lub odczytuje licznik epoki domeny zagrożeń (`AcqRel` / `Acquire`). |

### Obserwowalność — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // odrębne niezerowe chronione adresy we wszystkich wątkach
    retired_count:   Int,    // oczekujące wycofania we wszystkich wątkach
    thread_count:    Int,    // zarejestrowane wątki
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Stałe {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // liczba slotów na wątek
const RETIRED_THRESHOLD:          Int = 64;     // amortyzuje koszt skanowania
const MAX_THREADS:                Int = 256;    // limit globalny
```

---

## Menedżer epok {#epoch-manager}

Jeden globalny menedżer, osiągany przez statyczną zmienną `GLOBAL_EPOCH`,
a nie przez konstruktor `global()`:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Opakowania na poziomie modułu nad tą samą zmienną statyczną — preferuj je.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Globalne liczniki epoki i zawinięć (wraparound) są odczytywane z tego samego
menedżera, który rejestruje zmiany generacji. Zwiększenie epoki aktualizuje
liczniki przed wywołaniem zarejestrowanych wywołań zwrotnych. Menedżer
tworzy migawkę listy wywołań zwrotnych pod blokadą i zwalnia blokadę przed
ich wywołaniem. Usunięcie wywołania zwrotnego zapobiega jego dołączeniu do
kolejnych migawek.

`MemHeaderView.from_header(&header)` przechwytuje flagi alokacji w momencie
tworzenia migawki. Wywołanie `flags()` na tej migawce zwraca przechwyconą
wartość również po późniejszych zmianach w nagłówku.

Dopasowanie epoki stanowi oddzielną część walidacji migawki. Alokator
mostkowy interpretera oraz natywny alokator CBGR używają ograniczonego
wydawcy generacji: alokacja odmawia po wyczerpaniu zamiast zawijać licznik,
a wycofanie alokacji ustawia jej generację na zero. Jawne żądanie generacji
używa tego samego wydawcy i zgłasza błąd czasu wykonania po wyczerpaniu;
nie unieważnia ono istniejących alokacji. Reguły te nie czynią zwolnionych
metadanych bezpiecznymi do dostępu.

W przypadku menedżera epok biblioteki standardowej:

* licznik ma typ **`UInt64`**, ale do referencji trafia tylko jego młodsze
  16 bitów — to połowa `EPOCH_MAX: UInt16 = 0xFFFF` w `epoch_and_caps`;
* zwiększa się, gdy coś wywoła `increment_epoch()`, a nie na podstawie
  zegara. `DEFAULT_SYNC_INTERVAL = 1000` to liczba **sprawdzeń** między
  przeładowaniami w lokalnej dla wątku pamięci podręcznej `EpochCache`,
  a nie milisekundy.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Deterministyczne mechanizmy sterowania epoką wyłącznie do testów
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Uprawnienia {#capabilities}

`core.mem.capability` (reeksportowany w całości w `core.mem`) definiuje monotoniczną kratę uprawnień przenoszoną w młodszych 16 bitach każdego obiektu `ThinRef` i `FatRef`. Uprawnienia można wyłącznie osłabiać (zawężać) — raz usuniętego prawa nie można przywrócić bez utworzenia nowej referencji z poziomu właściciela o wyższych uprawnieniach.

```verum
// Surowe flagi bitowe, po jednej na uprawnienie.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // bity 8..15 są nieprzypisane

// Nazwane kombinacje zdefiniowane za pomocą powyższych bitów.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Bezpieczne typowo opakowanie nad ośmioma bitami uprawnień pamięci.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Funkcje pomocnicze uprawnień (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Wszystkie poniższe funkcje pomocnicze są reeksportowane z `core.mem`:

| Kategoria | Funkcja | Semantyka |
|---|---|---|
| **Zawieranie** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true`, gdy `(flags & cap) != 0`. |
| **Zawieranie** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true`, gdy każdy bit z `required` jest obecny we `flags`. |
| **Osłabianie** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Zachowuje wyłącznie bity `flags & mask` (monotoniczne zawężanie). |
| **Osłabianie** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Zeruje wskazane bity (`flags & !to_remove`). |
| **Predykaty** | `can_delegate(flags: UInt16) -> Bool` | Sprawdza bit `CAP_DELEGATE`. |
| **Predykaty** | `can_revoke(flags: UInt16) -> Bool` | Sprawdza bit `CAP_REVOKE`. |
| **Predykaty** | `is_borrowed(flags: UInt16) -> Bool` | Sprawdza bit `CAP_BORROWED`. |
| **Predykaty** | `can_mutate(flags: UInt16) -> Bool` | Wymaga **zarówno** `CAP_MUTABLE`, jak i `CAP_WRITE`. |
| **Predykaty** | `can_execute(flags: UInt16) -> Bool` | Sprawdza bit `CAP_EXECUTE`. |
| **Delegacja** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Zwraca `Maybe.Some(requested)` wtedy i tylko wtedy, gdy `can_delegate(parent_caps)` oraz `has_all_capabilities(parent_caps, requested)`; w przeciwnym razie `Maybe.None`. |
| **Unieważnianie** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Zwraca `Maybe.Some(caps & !to_revoke)` wtedy i tylko wtedy, gdy `can_revoke(caps)`; w przeciwnym razie `Maybe.None`. |
| **Ustawienia wstępne** | `owned_capabilities() -> UInt16` | Zwraca `CAP_OWNED`. |
| **Ustawienia wstępne** | `shared_borrow_capabilities() -> UInt16` | Zwraca `CAP_BORROW_SHARED`. |
| **Ustawienia wstępne** | `mutable_borrow_capabilities() -> UInt16` | Zwraca `CAP_BORROW_MUT`. |
| **Walidacja** | `validate_read(flags: UInt16) -> Bool` | Wymaga `CAP_READ`. |
| **Walidacja** | `validate_write(flags: UInt16) -> Bool` | Wymaga zarówno `CAP_WRITE`, jak i `CAP_MUTABLE`. |
| **Walidacja** | `validate_execute(flags: UInt16) -> Bool` | Wymaga `CAP_EXECUTE`. |
| **Pakowanie** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Pakuje epokę na bitach 16..31 oraz uprawnienia na bitach 0..15. |
| **Pakowanie** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Wyodrębnia starszą 16-bitową epokę ze słowa referencji. |
| **Pakowanie** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Wyodrębnia młodsze 16-bitowe uprawnienia ze słowa referencji. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // brak CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Osadzone na **młodszych** 16 bitach pola `epoch_and_caps` referencji —
`unpack_caps` to `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` kompiluje się do referencji z ustawionym wyłącznie
bitem `CAP_READ`; próba wywołania metody zapisującej trafia na kontrolę
w czasie kompilacji względem zbioru uprawnień wymaganego przez tę metodę.

---

## `GenerationalArena` {#generationalarena}

**Arena liniowa (bump arena) nad bajtami**, a nie mapa slotów (slotmap):
nie jest generyczna, zwraca surowe adresy (`Int`) zamiast typowanych
uchwytów i nie ma typów ani operacji `ArenaHandle`, `insert`, `get` ani
`remove`. Nic nie jest zwalniane indywidualnie — `reset()` zwalnia
wycofane segmenty, ponownie wykorzystuje aktywny bufor i podbija jeden
wspólny licznik generacji, aby naraz unieważnić każdą aktywną referencję
do areny.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // adres; 0 przy błędzie
a.alloc_aligned(size: Int, alignment: Int) -> Int // brak automatycznego wzrostu na tej ścieżce
a.reset()                     // zwalnia wycofane segmenty, ponownie używa aktywnego bufora, zwiększa generację
a.destroy()                   // zwalnia wszystkie segmenty i oznacza arenę jako zniszczoną

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Zapisz i cofnij pozycję wskaźnika liniowego między segmentami w ramach jednej generacji.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false, jeśli nieaktualna lub w międzyczasie wywołano reset()
```

### Wzrost segmentowy z przypinaniem {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` tworzy arenę o stałym rozmiarze przez
`ArenaConfig.fixed(capacity)`. Gdy arena jest skonstruowana z rosnącą
konfiguracją `ArenaConfig` (taką jak `ArenaConfig.default()` lub
`ArenaConfig.custom(initial, max, growth)`), `alloc(size)` stosuje **wzrost
segmentowy z przypinaniem**: gdy aktywny segment nie może obsłużyć żądania,
arena alokuje nowy wyzerowany segment i przypina poprzedni segment w miejscu,
zamiast przenosić lub zwalniać wcześniejszą pamięć. Istniejące surowe
wskaźniki oraz wewnętrzne uchwyty `ArenaRegion` pozostają dzięki temu ważne
pod swoimi dokładnymi adresami aż do cofnięcia przez `restore()`, unieważnienia
przez `reset()` lub zwolnienia przez `destroy()`.

- `alloc(size)` rośnie do `config.max_capacity` łącznie we wszystkich
  żywych segmentach; ustawienie `max_capacity == 0` w `ArenaConfig.custom`
  włącza **nieograniczony wzrost** (ograniczony wyłącznie alokacją OS i
  zakresem liczb całkowitych).
- `alloc_aligned(size, alignment)` **nie** wyzwala automatycznego wzrostu —
  zwraca `0`, gdy wyrównana alokacja przekracza pojemność aktywnego segmentu
  (albo gdy `alignment` jest niedodatnie lub nie jest potęgą dwójki).
  Wstępnie dobierz pojemność początkową, gdy alokacje wymagają wyrównania
  większego niż `ARENA_ALIGNMENT`.
- `used()` i `capacity()` raportują sumy ze **wszystkich żywych segmentów**
  (aktywnego oraz wycofanych przypiętych segmentów).
- `remaining()` raportuje pozostałe bajty **aktywnego segmentu** przed
  wzrostem (`active_capacity - active_used`).
- `contains_ptr(ptr)` sprawdza przynależność adresu zarówno w aktywnym
  segmencie, jak i we wszystkich wycofanych przypiętych segmentach (tylko
  kontrola adresu; nie waliduje generacji).

### Migawki, resetowanie i zwalnianie {#snapshots-reset-and-teardown}

`snapshot()` zapisuje pozycję areny w obrębie segmentów (łączną liczbę
użytych bajtów, indeks aktywnego segmentu, przesunięcie w aktywnym
segmencie, licznik alokacji, generację oraz rewizję cofnięcia).
`restore(snap)` cofa pozycję przez granice segmentów, jeśli arena urosła
po wykonaniu migawki: zwalnia aktywny segment i wszystkie nowsze wycofane
segmenty, przywraca segment migawki jako aktywny oraz cofa jego wskaźnik
liniowy i `alloc_count`. `restore` zwraca `false`, jeśli migawka jest
nieaktualna (inna arena, wywołanie `reset()` lub `destroy()` w międzyczasie,
albo migawka z odrzuconej gałęzi po cofnięciu).

`restore` cofa pozycję **bez** podbijania generacji, więc surowe referencje
do wycofanego zakresu stają się niepoprawne adresowo (a zwolnione segmenty
są odmapowywane) bez wywołania błędu sprawdzenia generacji CBGR; wewnętrzne
uchwyty `ArenaRegion` zapisują również rewizje cofnięć, dzięki czemu
odrzucone alokacje nigdy nie zostaną ożywione. Operacją, która zwiększa
generację, aby CBGR wykrywał nieaktualne referencje, jest `reset()`:
zwalnia ona wszystkie wycofane segmenty, zeruje rozliczenia wycofanych
segmentów, zeruje wskaźnik liniowy i `alloc_count` aktywnego bufora do `0`
przy zachowaniu jego zmapowania do ponownego użycia oraz inkrementuje
`generation` i `reset_count`.

`GenerationalArena` nie ma implementacji `Drop`: wywołaj jawnie `destroy()`,
aby zwolnić zarówno wycofane segmenty, jak i aktywny bufor oraz oznaczyć
arenę jako zniszczoną (`is_destroyed() == true`).

`GenerationalArena` **nie** implementuje `Allocator` — aby zainstalować
alokator liniowy dla zakresu, użyj `MemStackAllocator` (zobacz
[alokator o zasięgu kontekstu](#context-scoped-allocator)).

Areny są idiomatycznym wyborem dla:
- drzew AST (czasy życia parsera)
- obiektów silnika gier (o zasięgu klatki)
- danych o zasięgu żądania (zadania serwera WWW)

### Konfiguracja — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // bajty
    max_capacity:     Int,    // bajty; 0 = nieograniczony wzrost
    growth_factor:    Int,    // procenty; 200 = podwojenie przy wzroście
};
```

| Konstruktor | Początkowa / maksymalna / wzrost |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (bez wzrostu) |
| `ArenaConfig.custom(initial, max, growth)` | jawne bajty; `max == 0` dopuszcza nieograniczony wzrost |

### Błędy — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // formater czytelny dla człowieka
```

Implementuje `Display` (kierowane przez `.message()`), `Debug` (renderuje
wariant oraz nawiasy klamrowe ładunku), `PartialEq` oraz `Eq`.

### Stałe {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = podwojenie
const ARENA_ALIGNMENT:        Int = 8;            // słowo 64-bitowe
const ARENA_GEN_INITIAL:      Int = 1;            // odpowiada CBGR GEN_INITIAL
```

---

## Alokator segmentowy (wewnętrzny) {#segment-allocator-internal}

```verum
// Stałe partycjonowania
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Bajty stanu wycinka (slice)
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Rodzaje segmentów
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // obok per-wycinkowego SliceInfo
```

Alokacje są pogrupowane w `BIN_COUNT` (73) klasy rozmiarów rozmieszczone w
odstępach ~12,5% (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats` oraz funkcje pomocnicze
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent` w `size_class.vr`). Małe obiekty pochodzą z lokalnych
dla wątku segmentów przez `segment_alloc`; średnie i duże alokacje są
rozliczane osobno.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Cykl życia
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Klucze kodowania wskaźników listy wolnych bloków (reeksportowane z `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Alokacja (Poziom 0: przez `cbgr_alloc` CBGR zamiast bezpośrednio)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Obserwowalność
get_heap_stats() -> HeapStats
```

`heap_alloc` zwraca `(ptr, generation, epoch)`. Dla alokacji płytkowej (slab)
generacją jest bazowa generacja strony powiększona o licznik jej slotu.
Dedykowana ogromna alokacja pobiera obie wartości z nagłówka segmentu.
Zapisaną generację i epokę należy przekazać do `heap_free_validated`.
Każda operacja na stercie pożycza stertę bieżącego wątku na czas trwania
wywołania. Wywołujący, który pobiera mutowalną referencję przez `get_heap`,
musi ją zwolnić przed następną operacją na stercie lub zamknięciem. Pierwsza
alokacja pobiera identyfikator bieżącego wątku z systemu operacyjnego.
Niedostępny identyfikator powoduje błąd `ThreadIdUnavailable`. Odczyt
statystyk pozostawia niezainicjalizowaną stertę nienaruszoną.

`init_encoding_keys()` zasila klucz kodowania wskaźników sterty procesu
(`ENCODE_KEY`) ze źródła entropii systemu operacyjnego przez
`core.sys.common.random_bytes`, wykonując ograniczoną 2-próbną procedurę
ponawiania dla wartości niezerowej i instalując klucz atomową operacją
compare-and-swap (`AcqRel`/`Acquire`). Wywołanie jest idempotentne, a każda
zainicjalizowana strona płytkowa posiada własny wybrany klucz, dzięki czemu
ponowne odpytanie źródła entropii nie może unieważnić istniejących powiązań
listy wolnych bloków. `encoding_keys_are_seeded() -> Bool` jest 1-bitowym
predykatem statusu informującym, czy klucz kodowania wskaźników sterty
procesu został zasiany, bez ujawniania jakichkolwiek bitów klucza. Obie
funkcje są reeksportowane z `core.mem`.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // każde pole równe zero — inicjalizator rozruchowy
```

### Błędy — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | czytelne dla człowieka |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | implementacja `From` |

Implementuje `Display` (kierowane przez `.message()`), `Debug` oraz `Eq`
(dla każdego wariantu; warianty z ładunkiem porównują ładunki).

### Stałe {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (bezblokadowa szybka ścieżka)
const PAGE_HEADER_SIZE:          Int    = 128;   // zadeklarowane w size_class.vr,
                                                 // gdzie używa jej blocks_per_page

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Każdy wątek jest właścicielem swojej sterty. Zwolnienie międzywątkowe dodaje
zwrócony blok do atomowej listy jego macierzystej strony.

Każda strona płytkowa rezerwuje 128 bajtów (`PAGE_HEADER_SIZE`) na swój
nagłówek `HeapPageHeader`. Bezpośrednio za jej ciągłą pamięcią bloków znajduje
się jeden bajt generacji na każdy blok. `blocks_per_page(bin)` uwzględnia oba
obszary. Strona 64 KiB mieści 7267 bloków ośmiobajtowych.

`PageQueue.peek()` zwraca zmapowany adres pierwszej strony. Niebezpieczne
metody `push_front`, `push_back` i `remove` wymagają kolejki będącej pod
wyłączną własnością. Podpięta strona musi pozostać zmapowana pod tym samym
adresem aż do usunięcia. Usunięcie strony należącej do innej kolejki zwraca
`false` i pozostawia obie kolejki nienaruszone.

---

## Typy błędów CBGR {#cbgr-error-types}

Interfejs walidacji referencji zwraca dwa typy błędów: rekord `UseAfterFreeError` oraz 4-wariantowy typ sumaryczny `RevocationError`.

### `UseAfterFreeError` — typ rekordowy {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` zwraca generację i epokę zapisaną w referencji.
`actual_snapshot()` zwraca `Maybe.Some((generation, epoch))`, gdy sprawdzenie
zaobserwowało obie wartości. Referencja null, odmowa uprawnienia,
niezgodność właściciela lub sprawdzenie alokacji, które zwróciło wyłącznie
wartość logiczną, niesie `Maybe.None`. `type_name()` identyfikuje typ
wartości. `message()` opisuje odmowę.
Implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Użyj `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`,
gdy dostępne są obie zaobserwowane wartości. `null_pointer(type_name)` oraz
`capability_violation(capability, type_name)` konstruują odpowiednie
komunikaty diagnostyczne. `Display` i `Debug` zawierają ten komunikat.

### `RevocationError` — typ sumaryczny z 4 wariantami {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`.

---

## Pierścień audytu uprawnień {#capability-audit-ring}

System CBGR rejestruje każde przejście stanu uprawnień jako `CapEvent`
i zapisuje je do bezblokadowego pierścienia z jednym producentem i wieloma
konsumentami (`cap_audit_ring.vr`). Obserwatorzy — procedury obsługi
pośmiertnej po panice, monitory czasu wykonania oraz interfejsy debuggera —
odczytują ostatnie zdarzenia przez `recent(n)`.

### `CapEventKind` — znacznik z 6 wariantami {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // cofnięcie uprawnienia (np. zapis → odczyt)
    | Attenuate      // zawężenie uprawnienia (zachowany podzbiór)
    | RefIncr        // zwiększenie licznika referencji
    | RefDecr        // zmniejszenie licznika referencji
    | GenBump        // podbicie pola generacji (ścieżka zwalniania)
    | EpochAdvance   // podbicie epoki dla bezpieczeństwa zawinięcia
    ;
```

### `CapEvent` — rekord z 8 polami {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // przypisywane przez pierścień przy zatwierdzeniu; 0 = niezatwierdzone
    ptr_id:              UInt64,    // adres wskaźnika użytkownika CBGR jako stabilny identyfikator
    generation_before:   UInt32,
    generation_after:    UInt32,    // równe, gdy zdarzenie go nie podbija
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // równe, gdy zdarzenie nie zmienia uprawnień
    timestamp_ns:        UInt64,    // zegar monotoniczny; 0, gdy nieobsługiwany
};
```

Ostatnie pole jest **znacznikiem czasu**, a nie epoką — pierścień zapisuje,
kiedy nastąpiło przejście, a epoka nie jest częścią zdarzenia.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | zwraca seq=0 |
| `event.bumped_generation() -> Bool` | prawda dla Revoke + GenBump |


`bumped_generation()` jest **sterowane rodzajem zdarzenia**, a nie różnicą
wartości: zwraca `true` wtedy i tylko wtedy, gdy rodzaj to `Revoke` lub
`GenBump`, niezależnie od tego, czy wartości generacji przed i po różnią się
od siebie. Ta semantyka oparta na intencji jest zgodna z kontraktem
w komentarzu dokumentacyjnym i utrwalona w zestawie testów audytu.

### API pierścienia {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // potęga dwójki dla wydajnego modulo

is_enabled() -> Bool
enable()                                         // idempotentne
disable()
count() -> UInt64                                // ostatnia sekwencja zarezerwowana od resetu
recent(n: Int) -> List<CapEvent>                 // ograniczone przez min(n, wypełnienie pierścienia)

// Każdy zapisujący przyjmuje wyłącznie pola, które może zmienić jego rodzaj,
// i zwraca sekwencję zatwierdzenia (0, gdy pierścień jest wyłączony).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // globalne; ptr_id = 0

commit(event: CapEvent) -> UInt64                // wspólny ogon zapisujących
```

`count()` zwraca ostatnią zarezerwowaną sekwencję. Pisarz może wciąż
publikować to zdarzenie w momencie odczytu licznika. Wyłączenie rejestrowania
zachowuje licznik oraz istniejące wpisy.

`recent(n)` przegląda co najwyżej 256 slotów i zwraca zdarzenia w rosnącej
kolejności sekwencji. Żądanie niedodatnie zwraca pustą listę. Czytelnik
zajmuje slot na czas kopiowania jego ładunku i pomija slot zajęty lub
nadpisany. Każde zwrócone zdarzenie jest niezależną migawką, więc późniejsze
zatwierdzenia i reset testowy zachowują już zwróconą zawartość.

W module nadrzędnym `core.mem` nieprefiksowane funkcje pomocnicze pierścienia
są reeksportowane jako `commit_cap_event`, `recent_cap_events`,
`cap_event_count`, `enable_cap_audit`, `disable_cap_audit` oraz
`cap_audit_is_enabled`.

---

## Diagnostyka tylko do odczytu {#read-only-diagnostics}

`core.mem.diagnostics` stanowi interfejs introspekcji — bez operacji
mutujących. Używany przez procedury obsługi pośmiertnej po panice,
monitory czasu wykonania oraz integracje z debuggerem.

### `MemHeaderView` — migawka nagłówka alokacji {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // młodsze 16 bitów pola epoch_and_caps nagłówka
    capabilities: UInt16,   // starsze 16 bitów tego samego słowa
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — wpis śladu stosu {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // puste, gdy symbolizacja nie powiodła się
    file:                Text,   // puste, gdy mapa źródeł chybiła
    line:                Int,    // indeksowane od 1; 0 = nieznane
    column:              Int,    // indeksowane od 1; 0 = nieznane
    instruction_pointer: UInt64, // 0 jest wartownikiem oznaczającym „brak ramki”
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // ramka bez symbolizacji
}
```

### Funkcje {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Powiązania po stronie producenta (zapisywanie migawek `MemHeaderView`
z alokatora przy każdym `cbgr_alloc`, wypełnianie stosu wywołań z informacji
debugowania VBC) należą do alokatora CBGR oraz debuggera interpretera —
są one testowane osobno.

---

## Surowe operacje pamięciowe {#raw-memory-operations}

Istnieją dwie rodziny i nie są one wymienne.

`core.intrinsics.memory` — przyjmująca referencje, obniżana do intrinzyki
LLVM o tej samej nazwie:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // bezpieczne przy nakładaniu
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — przyjmująca **adresy**, z implementacją
zapasową w interpreterze napisaną w języku Verum, przeznaczona dla kodu,
który przechowuje surowy adres zamiast referencji:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // bezpieczne przy nakładaniu
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // zakończony bajtem NUL
fn strcmp(a: Int, b: Int) -> Int
```

Obie rodziny omijają CBGR. Używaj ich wyłącznie w implementacjach alokatorów,
na granicach FFI lub wtedy, gdy potrafisz udowodnić bezpieczeństwo innymi
środkami.

Gdy 8-bajtowe surowe operacje słowowe (`ptr_read`, `ptr_write`) odwołują
się do wskaźnika wyeksportowanego z `List<Int>.as_ptr()` / `as_mut_ptr()`
lub zaplecza sterty slotów wartości `Deque<Int>`, środowisko uruchomieniowe
śledzi wyeksportowany zakres zaplecza na Poziomie 0 i Poziomie 1 (zachowując
kodowanie/dekodowanie slotów wartości Verum i unieważniając projekcje przed
zwolnieniem zaplecza) bez zmieniania semantyki zwykłych słów maszynowych dla
surowej pamięci `cbgr_alloc`, spakowanej listy `List<Byte>` ani obcych
buforów.

`core.base.memory.zero(&mut first, count)` wymaga zakresu `unsafe`. Wywołujący
dostarcza wyłączną zapisywalną alokację obejmującą `count` kolejnych
wartości i gwarantuje, że bajty zerowe tworzą poprawną reprezentację każdej
wartości. Liczba `count` musi być nieujemna, a łączna liczba bajtów musi
mieścić się w `Int`. Operacja nadpisuje poprzednie wartości bez uruchamiania
ich destruktorów.

---

## Stałe {#constants-3}

```verum
// Układ i flagi AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Stałe bitowe AllocationFlags
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // okres ponownej synchronizacji pamięci podręcznej epoki

const SSO_CAPACITY:    Int = 23;              // core.text — pojemność wbudowana (inline)
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // tj. 16 stron OS po 4 KiB
```

`PAGE_SIZE` jest tutaj stroną **alokatora**, a nie stroną systemu operacyjnego;
strona 4096-bajtowa to `core.sys.common.PAGE_SIZE` (typu `USize`).

---

## Błędy {#errors}

Trzy typy błędów zadeklarowano wyżej po jednym razie: `UseAfterFreeError`
i `RevocationError` w sekcji [Typy błędów CBGR](#cbgr-error-types), a
`AllocError` w sekcji [Protokół Allocator](#allocerror).

W przypadku naruszenia CBGR środowisko uruchomieniowe:
1. Konstruuje `UseAfterFreeError` z pełnym kontekstem diagnostycznym.
2. Wywołuje zainstalowaną procedurę obsługi paniki (domyślnie: przerwanie
   wykonania ze śladem stosu).

---

## Poziomy wykonania CBGR {#cbgr-execution-tiers}

Własnym selektorem `core.mem` jest `CbgrTier` — cztery warianty, a nie dwa,
i nie ma `ExecutionMode` ani `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // pełna walidacja
    | BaselineJit
    | OptimizingJit
    | Aot            // minimalna walidacja
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Sondy czasu wykonania znajdują się w `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // prawda tylko w interpreterze VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = bazowy JIT,
                               // 2 = optymalizujący JIT, 3 = AOT
```

W trybie AOT obie są stałymi czasu kompilacji. Poziom wpływa na to, jak
generowane jest sprawdzenie CBGR, a nie na to, czy jest ono uruchamiane:

- **Interpreter**: sprawdzenie programowe przy każdej dereferencji przez
  kody operacji VBC `Deref` / `DerefMut` — ścieżka bezpieczna domyślnie,
  ponieważ interpreter waliduje każdą referencję niezależnie od jej
  statycznego poziomu CBGR.
- **AOT**: każdy poziom CBGR obniża się do odrębnej sekwencji kodu w LLVM IR.
  Referencje Poziomu 0 emitują wzorzec wczytanie–porównanie–skok;
  referencje Poziomu 1 udowodnione jako bezpieczne przez analizę ucieczki
  (escape analysis) są pomijane na rzecz bezpośredniego odczytu (0 ns);
  referencje Poziomu 2 `&unsafe T` kompilują się do bezpośredniego odczytu
  bez żadnego sprawdzenia.

Nie ma pomiędzy nimi żadnego poziomu JIT; program Verum działa albo
w interpreterze, albo jako kod natywny skompilowany w trybie AOT.
`CbgrTier.BaselineJit`, `CbgrTier.OptimizingJit` oraz wartości `1` i `2`
funkcji `get_tier` są nazwami zarezerwowanymi, które nie są ani wybierane,
ani zwracane — niezerowy poziom należy traktować jako „skompilowany”, a nie
jako „skompilowany JIT”.

---

## Zobacz także {#cross-references}

- **[Język → model pamięci](/pl/docs/language/memory-model)** — opis z perspektywy użytkownika.
- **[Język → referencje](/pl/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Język → CBGR](/pl/docs/language/cbgr)** — model pojęciowy.
- **[Architektura → wewnętrzne mechanizmy CBGR](/pl/docs/architecture/cbgr-internals)** — struktury danych i algorytmy.
- **[intrinsics](/pl/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/pl/docs/stdlib/sys)** — niskopoziomowe `os_alloc` / `os_free` pod alokatorem segmentowym.
