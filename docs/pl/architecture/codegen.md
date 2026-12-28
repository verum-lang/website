---
sidebar_position: 6
title: Generowanie kodu
description: "Dokumentacja Verum: Generowanie kodu."
locale: "pl"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/pl/docs/architecture/codegen"
---

# Generowanie kodu {#code-generation}

`verum_codegen` tłumaczy kod bajtowy VBC na natywny kod maszynowy za
pośrednictwem dwóch backendów AOT: **LLVM** do kompilacji wyprzedzającej
(AOT) na CPU (Poziom 1) oraz **MLIR** dla ścieżki GPU (funkcje
`@device(gpu)` i jądra tensorowe). Dwa **produkcyjne poziomy wykonania**
Verum to interpreter VBC Poziomu 0 oraz natywne binaria skompilowane
AOT na Poziomie 1. Eksperymentalne tryby JIT (`CompilationMode::Jit`
przez `ExecutionEngine` z LLVM oraz `CompilationMode::MlirJit` przez
`ExecutionEngine` z MLIR) istnieją na potrzeby interaktywnego
programowania i przeładowywania na gorąco (*hot-reload*), a nie do
dostarczania produkcyjnych plików wykonywalnych.

## Szybki start {#quick-start}

Uruchom czystą pętlę numeryczną, która obniża się identycznie z VBC zarówno w interpreterze Poziomu 0, jak i w backendzie LLVM Poziomu 1:

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## Backend LLVM {#llvm-backend}

Zlokalizowany w `verum_codegen::llvm`. Zorganizowany według obszarów
odpowiedzialności: obniżanie instrukcji (`instruction.rs` i
`instruction/`), translacja VBC (`vbc_lowering.rs`), powiązania
funkcji wbudowanych posiadanych przez emisję (`native_intrinsic.rs`),
funkcje pomocnicze IR czasu wykonania (`runtime.rs`), trampoliny FFI
(`ffi.rs`), mapowanie operacji wbudowanych tensorów / SIMD
(`tensor_ir.rs`, `simd.rs`), IR specyficzne dla platformy
(`platform_ir.rs`), rejestr wywołań systemowych (`syscall_registry.rs`)
oraz bramkowanie według trójki docelowej (*target triple*)
(`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` przechodzi funkcje VBC i emituje LLVM IR:

- **Wartości** stają się rejestrami SSA.
- **Przepływ sterowania** mapuje się na bloki bazowe LLVM + `br` / `br-cond`.
- **Wywołania funkcji** mapują się na `call` / `invoke` (to drugie dla
  kontekstów propagujących wyjątki).
- **Sprawdzenia CBGR** obniżają się do sekwencji load-compare-branch
  względem `header.generation` pod `[ptr - 24]`, a następnie są
  optymalizowane przez przebiegi LLVM.
- **Kody operacji kubicznych** obniżają się do tożsamości / noop
  (wymazywanie dowodów).

### Obniżanie funkcji wbudowanych VBC i moduły LLVM `.ll` {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum egzekwuje ścisłą granicę źródeł na wszystkich poziomach wykonania:
**zero wstawek C/C++ autorstwa projektu lub kompilowanych warstw
pośrednich w C** nie implementuje prymitywów języka Verum ani biblioteki
standardowej.

- Rejestr funkcji wbudowanych VBC (`crates/verum_vbc/src/intrinsics/`)
  jest właścicielem kanonicznej tożsamości każdego prymitywu.
- Interpreter Poziomu 0 wykonuje każdy prymityw bezpośrednio poprzez
  swoją procedurę dyspozycji VBC.
- Backend LLVM Poziomu 1 obniża każdą operację VBC bezpośrednio do
  instrukcji docelowych, programowo konstruowanego LLVM IR lub
  osadzonych modułów funkcji wbudowanych LLVM IR (`.ll`).
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) wiąże każdą kanoniczną tożsamość
  funkcji wbudowanej z jej emitowanym ciałem natywnym, wymuszając
  dokładne dopasowanie ABI funkcji LLVM oraz unikalność jednego
  właściciela.

Złożone niskopoziomowe procedury czasu wykonania, które zyskują na
ręcznie pisanym IR, znajdują się jako osadzone moduły LLVM IR w
`crates/verum_codegen/src/llvm/` i są konsolidowane bezpośrednio z
modułem obniżającym:

| Moduł LLVM `.ll` | Przeznaczenie | Moduł ładujący |
|------------------|---------------|----------------|
| `context_slots.ll` | Wyszukiwanie slotów kontekstu VBC w czasie wykonania i wiązania ramek | `platform_ir.rs` |
| `float_math.ll` | Matematyczne funkcje wbudowane zmiennoprzecinkowe | `instruction/float_math.rs` |
| `x25519.ll` | Arytmetyka skalarna na krzywej eliptycznej X25519 | `instruction/x25519.rs` |
| `linux_signal.ll` | Obsługa obserwacji sygnałów jądra Linux (bezpośrednie wywołania systemowe, licznik atomowy) | `linux_signal.rs` |
| `static_initialization.ll` | Koordynacja jednorazowej inicjalizacji zmiennych statycznych modułu | `static_initialization.rs` |
| `recording_guards.ll` | Strażnicy rejestracji gradientów dla automatycznego różniczkowania | `recording_guards.rs` |
| `dense_hessian.ll` | Pomocnicze funkcje gęstego hesjanu dla automatycznego różniczkowania | `dense_hessian.rs` |
| `reverse_tape.ll` | Rejestracja taśmy skalarnego automatycznego różniczkowania wstecznego i odtwarzanie VJP | `dense_hessian.rs` |

Pełne zasady autorytetu dyspozycji funkcji wbudowanych, reguły nośników
zwracanych referencji oraz kontrakty buforów bajtowych FFI opisano w
**[Kontrakty funkcji wbudowanych i ABI](/pl/docs/architecture/intrinsic-and-abi-contracts)**.

### Bramkowanie według trójki docelowej (kontrakt kompilacji skrośnej) {#target-triple-gating-cross-compilation-contract}

Każda decyzja zależna od platformy podczas emisji LLVM IR — numery
wywołań systemowych, układ `sockaddr`, nazwy funkcji `errno`, stałe
opcji gniazd, natywne obniżanie futexów oraz dolne granice poprawności
wskaźników sterty — odczytuje `module.get_triple()` (**docelową**
trójkę), a **nigdy** dyrektyw `#[cfg(target_os = "...")]` hosta
kompilującego. Bramki `cfg` hosta wiążą się w momencie kompilacji
samego `verum_codegen` i po cichu błędnie kompilują budowania skrośne
(na przykład emitując wywołania `libSystem` z systemu Darwin do binarium
Linuksa lub instrukcje `syscall` z Linuksa do binarium macOS).

Kanoniczne API inspekcji znajduje się w
`crates/verum_codegen/src/llvm/target_triple.rs`:

- **Predykaty modułu LLVM** (odczytują `module.get_triple()`):
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex` oraz `heap_floor`.
- **Predykaty surowego napisu trójki** (dla konfiguracji konsolidatora
  i sterownika przed utworzeniem modułu): `triple_str_is_linux`,
  `triple_str_is_darwin`, `triple_str_is_windows`,
  `triple_str_is_freebsd`, `triple_str_is_bsd` oraz
  `triple_str_os_family`.

### Sposób składowania wyników wywołań tablicowych {#storage-of-array-call-results}

Typ wyniku o stałym rozmiarze `[T; N]` określa typ elementów i długość.
Zwrócona wartość może korzystać ze składowania listowego albo
spakowanego składowania numerycznego, w zależności od wybranego
producenta. Zarówno wiązania wywołań z typem wywnioskowanym, jak i
jawnym zachowują to rozróżnienie: sama sygnatura nie wybiera
spakowanego odczytu ani nie kopiuje wyniku do ciągłego bufora.

Obniżanie natywne analizuje ostateczne ciało wykonywalne wybrane dla
danego wywołania. Potrafi śledzić wspierane alokacje liniowe i
przeniesienia wartości aż do zwracanego rejestru, odróżniając wyniki
listowe od spakowanych nawet wtedy, gdy dwie funkcje mają identyczne
sygnatury tablicowe. Indeksowanie, przypisanie indeksowane i długość
korzystają z tego samego dowodu sposobu składowania. Flaga obecności
ciała źródłowego deklaracji stwierdza istnienie ciała, a nie jego
fizyczny układ wyniku.

Analiza ta jest konserwatywna. Nieznani producenci, wyniki przekazane
z innego wywołania, mieszane ścieżki powrotu oraz niejednoznaczna
własność wybranego ciała nie dostarczają dowodu sposobu składowania.
Spakowane lub nieznane wyniki tablicowe w funkcji z generycznym dostępem
do elementu lub długości oraz niewspieranym przepływem sterowania, w
tym rozgałęzieniami i pętlami, powodują niepowodzenie kompilacji
natywnej. Funkcja łącząca parametr będący tablicą o stałym rozmiarze
(w tym referencję do niej) z generycznym dostępem do elementu lub
długości również jest odrzucana do czasu ustalenia sposobu składowania
argumentu. Te odrzucenia zgłaszają `Unproven native array storage`; nie
mogą być zastępowane zaślepką zwracającą sukces z wartością zerową.

Implementacja znajduje się w
`crates/verum_vbc/src/codegen/statements.rs` oraz
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Kontrole kodu źródłowego i zdekodowanego kodu bajtowego obejmują
wywnioskowane i jawne wiązania wyników `Byte`, `UInt32` oraz `Float`
zarówno dla producentów listowych, jak i spakowanych, włączając
indeksowanie, mutację i długość. Zwykłe sprawdzenia interpretera
obejmują również
[konwersję kolejności bajtów](/pl/docs/stdlib/intrinsics#byte-conversion-limitations)
oraz
[dane testowe znanego wyniku SHA-256](/pl/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Wyniki te nie dowodzą ogólnych konwersji na granicach wywołań ani
wdrożonego pliku wykonywalnego AOT. Zwracanie spakowanej tablicy jako
rozszerzalnej listy pozostaje osobną
[konwersją z własnymi ograniczeniami](/pl/docs/language/types#returning-an-array-as-a-list).

### Wsparcie środowiska uruchomieniowego {#runtime-support}

`runtime.rs` generuje:
- Funkcje pomocnicze CBGR (szybka ścieżka rozwijana w miejscu; wolna
  ścieżka emitowana jako funkcje pomocnicze IR w tym samym module).
- `Heap.new(value)` korzysta z alokatora sterty. Jego funkcjami
  pomocniczymi alokacji OS są `verum_os_alloc` i `verum_os_free`. Obie
  są emitowane przez `platform_ir.rs` względem `mmap` / `munmap` na
  systemach Unix oraz `VirtualAlloc` / `VirtualFree` na Windowsie. Te
  funkcje pomocnicze implementują granicę alokatora z systemem
  operacyjnym; nie ustalają zbioru zależności całego pliku wykonywalnego
  — zobacz **[architekturę bez libc](/pl/docs/architecture/no-libc-architecture)**.
- Prymitywy stosu kontekstów (odkładanie, zdejmowanie, wyszukiwanie).
- Mechanizmy paniki i odwijania stosu.

### Trampoliny FFI {#ffi-trampolines}

`ffi.rs` emituje trampoliny dla funkcji `extern "C"`:
- Konwersja argumentów (typy Verum ↔ typy C).
- Obsługa wartości zwracanych.
- Konwersja wyjątków (C `errno` / kody powrotu → Verum `Result`).
- Ochrona CBGR wychodzących wskaźników (opakowywanych jako `&unsafe T`).

### Tensory i SIMD {#tensor-and-simd}

`tensor_ir.rs` oraz `simd.rs` mapują kody operacji tensorowych i SIMD
na LLVM IR oraz funkcje wbudowane platformy — SSE / AVX / AVX-512 na
x86_64, NEON na aarch64 oraz warianty skalarne na innych celach.
Operacje tensorowe posiadające połączoną postać docelową (*flash
attention*, *layer norm*, *RMS norm*, …) pozostają pojedynczą operacją
VBC aż do samego końca, dzięki czemu funkcje wbudowane celu mogą być
emitowane bezpośrednio, zamiast odtwarzania ich z prymitywnych pętli.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` emituje IR języka cieniowania Metal dla funkcji `@kernel`.

### Asembler wstawkowy {#inline-assembly}

`asm.rs` obniża atrybut `@asm(...)` oraz wywołania asemblera wstawkowego
języka Verum bezpośrednio do asemblera wstawkowego LLVM dla jąder i
sterowników, z szablonami instrukcji zależnymi od celu w połączeniu z
`@cfg(target_arch = ...)` oraz `@llvm_only(...)`:

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

Układ pól bitowych do wejścia/wyjścia mapowanego w pamięci obsługuje
`bitfield.rs`, w parze z `mmio.rs` i `interrupt.rs`.

## Backend MLIR {#mlir-backend}

Zlokalizowany w `verum_codegen::mlir`. Obsługuje ścieżkę GPU (funkcje
`@device(gpu)` i jądra tensorowe). Backend LLVM obsługuje AOT na CPU;
MLIR zarządza rodziną celów GPU.

W produkcyjnych budowaniach AOT (`verum build`) MLIR działa wyłącznie
wyprzedzająco (*ahead of time*) — jądra GPU są kompilowane do swojego
docelowego IR (PTX, HSACO, SPIR-V lub Metal AIR) i osadzane w końcowym
pliku wykonywalnym. Środowisko uruchomieniowe wyszukuje jądro po
identyfikatorze i uruchamia je bez wywoływania MLIR.

### Stos dialektów {#dialect-stack}

VBC obniża się stopniowo przez ustaloną drabinę dialektów:

```mermaid
flowchart TD
    VBC[["Kody operacji VBC TensorExtended / GPU"]]
    VT["verum.tensor<br/><i>niestandardowy · zachowuje semantykę Verum</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Przebiegi w `passes/` napędzają każdy krok obniżania. Standardowe
dialekty (`arith`, `cf`, `math`, `memref`) obsługują infrastrukturę
pośrednią; `verum.tensor` utrzymuje wysokopoziomową informację o kształtach
wystarczająco długo, aby mogły wykonać się przebiegi fuzji przed
przejściem do `linalg`.

### Mapowanie VBC → dialekty (wybrane) {#vbc-dialect-mapping-selected}

Wszystkie operacje tensorowe przechodzą przez główny kod operacji
`TensorExtended` (`0xFC`), rozsyłając według drugiego bajtu
`TensorSubOpcode` zdefiniowanego w `crates/verum_vbc/src/instruction.rs`.
Operacje przepełnienia w `TensorExtSubOpcode` używają zarezerwowanego
bajtu ucieczki `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` w kopercie poprzedzonej
długością (`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`,
pokazanej poniżej przez prefiks kodu operacji `0xFC 0xFF <ext_sub_op>`):

| Podkod VBC (`TensorExtended`, `0xFC`) | Kodowanie | Operacja `verum.tensor` / MLIR | Obniżenie docelowe |
|---------------------------------------|-----------|--------------------------------|--------------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | niejawne GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | wsadowe MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | kontrakcja specyficzna dla celu |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | softmax online |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | niestandardowa | połączone jądro |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | niestandardowa | połączone jądro |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | niestandardowa | połączone jądro |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | funkcja wbudowana producenta |

Flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
pozostaje pojedynczą operacją `verum.tensor.flash_attention` aż do
samego celu — obniżanie emituje funkcje wbudowane producenta bezpośrednio,
zamiast rekonstruować ten wzorzec z `linalg`.

### Cele GPU {#gpu-targets}

Cztery backendy współdzielą potok MLIR. Kanonicznym mapowaniem jest
typ wyliczeniowy `GpuTarget` w
`crates/verum_codegen/src/mlir/vbc_lowering.rs` — każdy poniższy wiersz
jest bezpośrednim odwzorowaniem akcesorów `target_triple()` /
`dialect()` / `memory_space()` tego typu:

| Cel | Docelowa trójka MLIR      | Główny dialekt  | Przestrzeń pamięci memref |
|-----|---------------------------|-----------------|--------------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (globalna urządzenia)   |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`         | 1 (globalna urządzenia)   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (współdzielona z hostem)|
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (współdzielona z hostem)|

Dwa naturalne podziały na powierzchni `GpuTarget`:

* **Pamięć globalna urządzenia** (`memory_space == 1`): CUDA + ROCm.
  Te cele mają odrębną przestrzeń adresową urządzenia; atrybuty `memref`
  przypinają alokacje do pamięci globalnej urządzenia.
* **Pamięć współdzielona z hostem** (`memory_space == 0`): Vulkan + Metal.
  Przestrzeń adresowa 0 jest domyślna; model współdzielony z hostem
  pozwala CPU i GPU uzyskiwać dostęp do tej samej alokacji bez jawnego
  kopiowania. Błędna klasyfikacja na tej osi po cichu błędnie kompiluje
  atrybuty `memref` — chroni przed tym test
  `meta_pin_gpu_target_round_trip_unique_and_classification` w
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Rozmiary kafelków mnożenia macierzy (*matmul*) są wybierane podczas
obniżania MLIR GPU na podstawie wykrytych możliwości urządzenia, a nie
deklarowane statycznie dla każdego celu — liczby zależą od wersji CUDA SM,
wariantu ROCm CDNA, sterownika Vulkan oraz rodziny GPU Metal i nie dają
się wyliczyć w postaci tabeli o jednym wierszu na cel.

### Kompilacja AOT {#aot-compilation}

`aot/` wykonuje pełny potok przebiegów i emituje plik obiektowy
konsolidowany razem z kodem hosta wytworzonym przez LLVM. Każde jądro
GPU w produkcyjnym binarium Verum powstaje w ten sposób — podczas
`verum build`, nigdy w czasie wykonania. Wynikiem jest binarium
specyficzne dla celu (PTX, HSACO, SPIR-V lub Metal AIR) osadzone w
pliku wykonywalnym i ładowane przez środowisko uruchomieniowe przy
pierwszym uruchomieniu jądra.

### Buforowanie {#caching}

Skompilowane binaria jąder są buforowane z kluczem
`(vbc_fingerprint, target, opt_level)`, dzięki czemu przyrostowa
rekompilacja dotyka wyłącznie tych jąder, których VBC faktycznie się
zmienił. Koszt pierwszej kompilacji jądra ponosi się raz na edycję,
nie przy każdym uruchomieniu programu.

### Dlaczego JIT nie jest produkcyjnym poziomem wykonania {#why-jit-is-not-a-production-execution-tier}

Dwa **produkcyjne** poziomy wykonania Verum to interpreter VBC Poziomu 0
oraz natywne binarium skompilowane AOT na Poziomie 1. Eksperymentalne
tryby JIT istnieją w kompilatorze — `CompilationMode::Jit`
(`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`) używający
`ExecutionEngine` z LLVM oraz `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) używający `ExecutionEngine` z MLIR
— i są przeznaczone do interaktywnego przeładowywania na gorąco oraz
przyrostowego programowania, a *nie* do dostarczania kodu produkcyjnego.

Powody utrzymywania JIT poza listą poziomów produkcyjnych:

* Interpreter Poziomu 0 uruchamia się już w milisekundy i obsługuje
  pełny zestaw instrukcji VBC (w tym kody operacji kubicznych, HoTT
  oraz automatycznego różniczkowania).
* Ścieżka AOT Poziomu 1 wytwarza kod natywny z pełną optymalizacją
  LLVM i zerowym opóźnieniem rozgrzewania.
* Awansowanie JIT do trzeciego poziomu produkcyjnego rozszerzyłoby
  macierz weryfikacji backendów (interpreter × JIT × AOT, z których
  każdy ma własne obniżania poziomów CBGR), nie obsługując żadnego
  obciążenia produkcyjnego, którego nie pokrywałyby już dwa istniejące
  poziomy.

Eksperymentalne punkty wejścia JIT są osiągalne wyłącznie przy jawnym
wyborze `CompilationMode::Jit` lub `CompilationMode::MlirJit`;
kanoniczne przepływy `verum run` oraz `verum build` kierują wykonanie
odpowiednio przez interpreter Poziomu 0 oraz backend AOT Poziomu 1.

### Binaria GPU {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` dostarcza narzędzia
inspekcji i weryfikacji MLIR (`GpuBinary`, `gpu_binaries`,
`outlined_modules`, `verify_emission`) dla atrybutów `gpu.binary` oraz
`#gpu.object` emitowanych przez potok obniżania GPU, sprawdzając
wyodrębnione moduły urządzenia przed natywną konsolidacją.

## Obniżanie automatycznego różniczkowania {#autodiff-lowering}

Automatyczne różniczkowanie ma oddzielne ścieżki dla kompilatora i
interpretera. Faza [`@differentiable` kompilatora](/pl/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
buduje deklaracje pochodnych ze źródłowego AST. Rejestracja skalarna w
interpreterze jest zaimplementowana w
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
gdzie wykonywana arytmetyka dopisuje operacje do taśmy gradientów.

Wybrane metody numeryczne w kodzie źródłowym korzystają ze zwykłych
wywołań interpretera, zachowując powiązania gradientów dla
[wspieranych ścieżek odbiornika skalarnego i argumentów](/pl/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Jest to oddzielne od obniżania MLIR dla GPU. AOT na CPU, gradienty
tensorowe oraz różniczkowanie jąder GPU wymagają własnej walidacji;
testy kontrolne interpretera skalarnego nie dowodzą wsparcia dla fuzji
ani natywnych gradientów.

## Konsolidacja (linking) {#linking}

`link.rs` steruje wbudowanym w drzewo źródeł wrapperem LLD
(`verum_llvm_sys::lld`) i definiuje konfigurację konsolidacji **bez libc**
dla każdej platformy. Wymagane granice generowanego środowiska
uruchomieniowego AOT to:

- **Linux**: `lld` (wariant ELF). Bez `libc`, bez `libm`, bez
  `libpthread` — operacje czasu wykonania muszą używać bezpośrednich
  wywołań systemowych.
- **macOS**: `lld` (wariant Mach-O) konsolidujący wyłącznie
  `libSystem.B.dylib`, wspieraną przez Apple granicę systemową.
- **Windows**: `lld-link` konsolidujący wyłącznie `ntdll.dll` +
  `kernel32.dll` — bez MSVC CRT, bez UCRT.
- **FreeBSD**: `lld` (wariant ELF) z bezpośrednimi wywołaniami
  systemowymi.
- **Kompilacja skrośna**: każda decyzja generowania kodu zależna od
  platformy odczytuje **docelową** trójkę przez `target_triple.rs`,
  nigdy `#[cfg(target_os)]` hosta — zobacz
  [architekturę bez libc](/pl/docs/architecture/no-libc-architecture),
  aby poznać zakres tych gwarancji oraz zagadnienia wciąż otwarte.
  `verum` **nie** dostarcza sysrootów ani konsolidatorów skrośnych;
  końcowa konsolidacja wymaga własnego zestawu narzędzi celu,
  zainstalowanego osobno.

Ścieżka awaryjna sterownika kompilatora nie włącza jeszcze domyślnie
pełnej konfiguracji bez libc. Niektóre generowane operacje czasu
wykonania również zachowują wywołania libc. Należy przeprowadzić audyt
końcowego pliku wykonywalnego AOT; sama obecność `NoLibcConfig` nie jest
dowodem, że każda konsolidacja spełnia wymóg. Hostowe CLI i interpreter
mogą korzystać z libc w ramach odrębnego wymogu zgodności z czystym
systemem docelowym.

Opcje LTO:
- `thin` (domyślna): szybka, dobre rozwijanie funkcji (*inlining*).
- `full`: wolniejsza, maksymalna optymalizacja międzymodułowa.

Pełny zbiór reguł oraz procedurę audytu konsolidacji per platforma
(`readelf` / `otool` / `dumpbin`) opisano w rozdziale
**[architektura bez libc](/pl/docs/architecture/no-libc-architecture)**.

## Informacje debugowania {#debug-information}

- **DWARF** na systemach Linux / macOS.
- **PDB** na systemie Windows.
- Debugowanie na poziomie kodu źródłowego: zmienne, typy, wyrażenia.
- **Świadomość nagłówka CBGR**: debuggery potrafią czytelnie wyświetlać
  generację i epokę.

## Układ artefaktów {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (skompilowany natywny plik wykonywalny)
├── release/
│   └── <name>         (zoptymalizowany natywny plik wykonywalny)
└── cog-vbca/
    └── <name>.vbca    (prekompilowane archiwum cog z `verum cog precompile`)
```

Tekstowy deasembler VBC (`<input>.vbc.txt`) jest opcjonalny i włączany
przez `verum build --emit-vbc`, zamiast być emitowanym bezwarunkowo przy
każdym budowaniu. Prekompilowane archiwa cog (`.vbca`) pakują kod
bajtowy VBC i metadane do ponownego użycia między modułami.

## Zobacz także {#see-also}

- **[Kontrakty funkcji wbudowanych i ABI](/pl/docs/architecture/intrinsic-and-abi-contracts)**
  — autorytet dyspozycji funkcji wbudowanych VBC, obniżanie bez
  wstawek C oraz kontrakty ABI.
- **[Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)** — wejście
  do generatora kodu.
- **[Poziomy wykonania](/pl/docs/architecture/runtime-tiers)** — kiedy
  uruchamia się każdy backend.
- **[Architektura bez libc](/pl/docs/architecture/no-libc-architecture)** —
  granice OS w AOT i audyt konsolidacji.
- **[Język → FFI](/pl/docs/language/ffi)** — granica FFI od strony
  użytkownika.
