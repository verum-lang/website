---
sidebar_position: 7
title: "Bez libc — kluczowy niezmiennik architektoniczny"
description: "Zasada braku warstw pośrednich w C/C++ na poziomie kodu źródłowego na wszystkich poziomach, ścisły zakaz libc dla generowanych programów AOT, wymagania przenośności CLI hosta, pozostałe kontrole oraz weryfikacja artefaktów."
locale: "pl"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/pl/docs/architecture/no-libc-architecture"
---

# Architektura bez libc {#no-libc-architecture}

**Status: obowiązują dwie odrębne granice architektoniczne — zasada braku
warstw pośrednich w C/C++ na poziomie kodu źródłowego na wszystkich poziomach
oraz ścisły kontrakt braku zależności od libc dla generowanych programów AOT.
CLI hosta ma osobne wymaganie zgodności z systemem operacyjnym i pakowania.**

## Szybki start {#quick-start}

Uruchom czyste przetwarzanie bajtów w Verum obniżane bezpośrednio do intrynseków VBC, bez żadnych nakładek w C/C++ ani wywołań libc:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Granica na poziomie kodu źródłowego (wszystkie poziomy) {#source-level-boundary-all-tiers}

Prymitywy języka i biblioteki standardowej są implementowane jako **intrynseki
VBC (kodu bajtowego Verum)**. Rejestr intrynseków jest właścicielem ich
tożsamości; interpreter (Poziom 0) wykonuje ich operację VBC bezpośrednio,
a natywny backend (Poziom 1) obniża tę operację VBC bezpośrednio do docelowych
instrukcji maszynowych lub LLVM IR.

**Żadne warstwy pośrednie w C/C++ napisane w projekcie nie są dozwolone do
implementowania operacji Verum na żadnym poziomie.** Równie zabronione jest
kompilowanie nakładki w C/C++ do pliku obiektowego lub kodu bitowego LLVM,
osadzanie jej w Ruście czy linkowanie statyczne. Statyczny plik wykonywalny
bez dynamicznych importów libc nie jest dowodem na to, że ta granica na
poziomie kodu źródłowego została zachowana. Wiązania hosta kompilatora z LLVM,
LLD i TableGen, a także niezależne punkty odniesienia dla testów wydajności,
stanowią narzędzia hosta i infrastrukturę pomiarową — nie implementacje
operacji Verum. Zobacz **[Kontrakty intrynseków, kopiowania wartości i ABI](/pl/docs/architecture/intrinsic-and-abi-contracts)**,
aby zapoznać się z kontraktami rozsyłania intrynseków VBC, zwracanych
referencji oraz buforów bajtowych FFI.

## Granice binarne i środowiska uruchomieniowego {#binary-and-runtime-boundaries}

Generowane przez Verum **programy AOT** (Poziom 1), wraz z ich emitowanym
środowiskiem uruchomieniowym, bibliotekami i plikami obiektowymi, muszą
przestrzegać opisanej poniżej granicy braku libc. Na systemie macOS
udokumentowanym wyjątkiem platformowym jest wspierane przez Apple ABI
biblioteki `libSystem.B.dylib`.

**CLI `verum` oraz interpreter VBC** (Poziom 0) mogą korzystać z libc i innych
podstawowych bibliotek systemowych. Muszą one działać na czystej instalacji
każdego udokumentowanego wspieranego systemu docelowego, bez wymagania osobno
zainstalowanych bibliotek firm trzecich. Oznacza to zdefiniowanie i
przetestowanie bazowego systemu operacyjnego, a nie zakładanie, że każda
biblioteka z maszyny budującej istnieje w systemach użytkowników. Ścieżki
OpenSSL z Homebrew są defektem pakowania; użycie libc przez narzędzie hosta
nie jest naruszeniem zasady braku libc dla AOT.

Zbudowanie kompilatora wymaga dodatkowo udokumentowanego zestawu narzędzi
hosta Rust/C++/LLVM. Wymagania wstępne budowania, zależności wdrożeniowe CLI
oraz zależności generowanego programu to trzy osobne sprawdzenia. Pobranie
pojedynczego pliku ani pomyślne wykonanie `--version` na hoście budującym nie
dowodzi żadnego z nich dla czystej maszyny docelowej.

Obsługa w interpreterze oraz obniżenia AOT muszą implementować te same
kontrakty operacji języka i platformy. Zgoda na używanie podstawowych
bibliotek systemu operacyjnego na Poziomie 0 nie zezwala na wyciek wywołań
libc hosta do generowanego kodu AOT.

## 1. Strategia zastępowania dla poszczególnych platform {#1-per-platform-replacement-strategy}

| Cel AOT | Wymagana granica generowanego środowiska uruchomieniowego |
|---------|----------------------------------------------------------|
| Linux | Bezpośrednie wywołania systemowe jądra: `syscall` na x86_64, `svc #0` na aarch64; bez glibc ani musl. |
| macOS | Wspierane przez Apple ABI biblioteki `libSystem.B.dylib`, w tym jej punkty wejścia OS i wątków. |
| Windows | `kernel32.dll` + `ntdll.dll`; bez MSVC CRT ani UCRT. |
| FreeBSD | Bezpośrednie wywołania systemowe jądra. |
| Embedded | Mechanizmy bare-metal; bez środowiska uruchomieniowego OS. |

macOS korzysta ze wspieranego ABI biblioteki systemowej zamiast polegać na
niestabilnym interfejsie bezpośrednich wywołań systemowych. Windows używa
zadeklarowanej granicy DLL. Frameworki GPU oraz biblioteki obce żądane przez
aplikację wprowadzają dodatkowe zależności, które muszą zostać ujawnione i
poddane osobnemu audytowi. Programy WASM-WASI korzystają z importów WASI
swojego hosta; stanowi to osobną granicę środowiska uruchomieniowego, a nie
deklarację samodzielnego natywnego pliku wykonywalnego.

## 2. Dlaczego ma to znaczenie {#2-why-this-matters}

Kontrakt AOT czyni dostęp do systemu operacyjnego i zależności środowiska
uruchomieniowego jawnymi. Na Linuksie jego spełnienie usuwa zależność od
wersji libc dystrybucji; funkcje jądra i architektura docelowa nadal
ograniczają zgodność. Udostępnia on również implementację środowiska
uruchomieniowego do inspekcji. Ani ten projekt, ani brak zlinkowanej
biblioteki nie dowodzi jednak bezpieczeństwa ani wydajności konkretnego
programu.

## 3. Co to wyklucza {#3-what-this-rules-out}

Są to wymagania dla zgodnego generowanego środowiska uruchomieniowego AOT, a
nie opis każdej obecnej ścieżki implementacji ani zakaz używania libc przez
CLI hosta:

- Operacje na plikach, sieci, czasie i procesach muszą używać powyższej
  granicy platformy docelowej. Linuksowe wrappery libc, takie jak `open`,
  `socket`, `clock_gettime` i `__errno_location`, nie mogą zastępować
  bezpośrednich wywołań systemowych.
- Alokacja musi używać alokatora Verum oraz prymitywów mapowania systemu
  operacyjnego zamiast `malloc`, `calloc`, `realloc` lub `free` ze środowiska
  uruchomieniowego C.
- Operacje na bajtach i napisach muszą używać wewnętrznych implementacji lub
  odpowiednich intrynseków LLVM. LLVM może obniżyć intrynsek do wywołania
  bibliotecznego, dlatego końcowy plik obiektowy i konsolidacja nadal wymagają
  inspekcji.
- Formatowanie i parsowanie liczb musi używać wewnętrznych implementacji
  zamiast `printf`, `snprintf`, `strtol` lub `strtod` z libc.
- Obsługa wątków musi przestrzegać granicy platformy. Linux nie może zależeć od
  `pthread`; punkty wejścia pthread na macOS są częścią dozwolonej granicy
  libSystem. Windows używa swoich interfejsów API systemu operacyjnego.
- Obsługa błędów musi być zgodna z docelowym ABI: na przykład wyniki wywołań
  systemowych na Linuksie przenoszą ujemne wartości errno; macOS może używać
  `__error` z libSystem.

## 4. Dyscyplina potrójnego identyfikatora celu (target triple) {#4-the-target-triple-discipline}

Decyzje zależne od platformy w generowanym kodzie — numery wywołań
systemowych, układy struktur, punkty wejścia errno oraz konwencje wywołań —
muszą odczytywać potrójny identyfikator **celu** (target triple). Decyzje
`#[cfg(target_os = "...")]` hosta nie mogą zastępować żądanego celu.

`crates/verum_codegen/src/llvm/target_triple.rs` dostarcza kanoniczne
predykaty dla Linux / Darwin / Windows oraz architektury. Konfiguracja
konsolidacji, punkty wejścia oraz biblioteki docelowe muszą zgadzać się z tym
samym celem.

## 5. Procedura weryfikacji {#5-verification-procedure}

Należy przeprowadzać audyt dokładnie tego pobranego pliku CLI oraz dokładnie
tego wygenerowanego programu według **różnych kryteriów**. Zanotuj ich cel,
konfigurację budowania i sumę kontrolną. Przykładowo:

```bash
# Linux: inspekcja bez uruchamiania pliku binarnego.
readelf -l ./verum          # interpreter programu, jeśli występuje
readelf -d ./verum          # wymagane biblioteki współdzielone NEEDED, jeśli występują
readelf --version-info ./verum
nm -u ./verum               # niezdefiniowane symbole; zbadaj też wyemitowane obiekty

# Powtórz dla programu wytworzonego przez verum build.
readelf -l ./program
readelf -d ./program

# macOS: zaimportowane biblioteki i frameworki.
otool -L ./verum
otool -L ./program

# Windows: zaimportowane biblioteki DLL.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Dla **wygenerowanego linuksowego programu AOT** należy odrzucić glibc/musl
oraz niezamierzone biblioteki środowiska uruchomieniowego. Deklaracja
**w pełni statycznego pliku ELF** wymaga dodatkowo sprawdzenia, że nie ma
interpretera programu ani zależności od bibliotek dynamicznych; samo
linkowanie statyczne nie wyklucza statycznie zlinkowanego libc. Zbadaj
również symbole oraz wejścia linkera. Dla wygenerowanych programów macOS i
Windows porównaj importy z granicą platformy AOT oraz wszelkimi jawnie
żądanymi bibliotekami funkcji.

Dla **CLI hosta** porównaj importy i wersje symboli z czystą instalacją
wspieranego systemu operacyjnego, a następnie uruchom testy zgodności na tym
systemie bazowym. Wymagania symboli glibc na Linuksie są ograniczeniami
zgodności, a nie naruszeniem zasady braku libc dla CLI. Nie wolno zakładać
obecności OpenSSL, bibliotek uruchomieniowych C++ ani składników Windows CRT
w każdej instalacji; zweryfikuj dostępność na zadeklarowanym systemie bazowym
i spakuj albo usuń brakujące zależności. Test dymny AOT bez libc nie zastępuje
tego testu na czystym hoście.

`scripts/ci/check_no_libc_link.sh` buduje **wygenerowany program dymny AOT**
w unikalnym tymczasowym obszarze roboczym albo bada istniejący plik
wykonywalny z opcją `--artifact PATH`. Inspektor wybiera ELF, Mach-O lub PE
na podstawie artefaktu, niezależnie od hosta. Nieznane importy, brakujące
narzędzia, błędy inspekcji, zniekształcone wyjście oraz nieobsługiwane formaty
dają wynik niepomyślny. Kontrole linuksowe nie dopuszczają żadnego
dynamicznego środowiska uruchomieniowego ani ładowarki przestrzeni
użytkownika; kontrole macOS dopuszczają dokładnie libSystem; kontrole Windows
dopuszczają kernel32/ntdll oraz sprawdzają również importy opóźnione. Jawne
biblioteki FFI lub uprawnień (capability) aplikacji wymagają osobnego audytu.

Testy regresyjne pokrywają decyzje dotyczące zależności i izolację testu
dymnego. Sprawdzenia rzeczywistych artefaktów CLI hosta dla ELF, PE i Mach-O
odrzuciły ich zależności zgodnie z polityką AOT; wygenerowane kontrole
Darwin przeszły pomyślnie. Inspekcja zależności nie uruchamia artefaktu.
Sprawdzenia te nie dowodzą braku statycznego libc, pełnego pokrycia
środowiska uruchomieniowego ani wykonania na Linuksie/Windowsie. Zgodność CLI
hosta pozostaje osobnym wymaganiem wydaniowym.

## 6. Implementacja i pozostałe kontrole {#6-implementation-and-remaining-checks}

Linuksowa generacja kodu AOT eliminuje kilka historycznych wycieków libc,
obniżając kod bezpośrednio poprzez świadomy celu LLVM IR oraz wywołania
systemowe Linuksa:

- **Errno i tożsamość procesu/wątku**: Linuksowe AOT unika funkcji glibc
  `__errno_location`, `getpid` i `gettid`, wyprowadzając errno bezpośrednio
  z ujemnych wartości zwracanych przez wywołania systemowe Linuksa oraz
  wydając bezpośrednio `SYS_getpid` / `SYS_gettid`.
- **Prymitywy matematyczne i pamięciowe**: Reszta zmiennoprzecinkowa (`fmod`)
  oraz masowe procedury pamięciowe/napisowe (`memcpy`, `strlen`) używają
  własnych obniżeń inline lub bezpiecznych dla celu intrynseków LLVM zamiast
  importowania symboli libc.
- **Dyscyplina potrójnego identyfikatora celu**: Decyzje obniżania zależne od
  platformy w całym `verum_codegen` odczytują `module.get_triple()` poprzez
  `crates/verum_codegen/src/llvm/target_triple.rs`, eliminując wycieki
  `#[cfg(target_os = "...")]` hosta podczas kompilacji skrośnej.
- **Formatowanie liczb**: Zwykłe wypisywanie liczb całkowitych i `Float`
  wykorzystuje własne formatowanie oraz wspólny pisarz świadomy celu.
  Ukierunkowane sprawdzenia generowanego kodu pokrywają kolejność mieszanego
  wyjścia, bardzo małe i bardzo duże skończone wartości `f64`, zero ze
  znakiem, częściowe zapisy oraz importy docelowe.

Sprawdzenia te obejmują obniżanie źródeł, wykonanie LLVM/JIT oraz emitowane
obiekty; pełne wykonanie CLI i akceptacja na systemie docelowym pozostają
osobnymi zadaniami.

Następujące obszary nadal wymagają akceptacji wygenerowanego AOT:

| Powierzchnia | Bieżące ograniczenie |
|--------------|----------------------|
| Formatowanie liczb | Domyślne wypisywanie f64 i konwersja float-do-tekstu wykorzystują wspólny własny formater. Jawna precyzja, konwersja wyłącznie źródłowa oraz pozostałe tryby prezentacji wymagają osobnych sprawdzeń semantycznych. Pomyślne sprawdzenie formatowania nie certyfikuje wszystkich ścieżek wyjścia ani linkera. |
| Ścieżka zapasowa linkera | `NoLibcConfig::nostdlib_cc_driver_enabled` w `crates/verum_codegen/src/link.rs` jest domyślnie wyłączone (włączane jawnie przez `VERUM_NOSTDLIB_CC_DRIVER`). Ścieżka zapasowa sterownika kompilatora może zatem dodawać domyślne biblioteki uruchomieniowe do generowanych programów. Istnienie konfiguracji bez libc w kodzie źródłowym nie dowodzi, że każda końcowa konsolidacja jej używa. |

Ścieżki terminala w bibliotece standardowej (`core/term/raw/termios.vr` oraz
`core/term/event/source.vr`) nie zawierają deklaracji `@ffi("libc")`:
sterowanie terminalem na Linuksie wykorzystuje bezpośrednie wywołania
systemowe `ioctl` (`core.sys.linux.syscall`), macOS używa udokumentowanej
granicy `libSystem` (`core.sys.darwin.libsystem`), a odpytywanie gotowości
przechodzi przez `core.sys.common` oraz `kernel32.dll` systemu Windows.

Poniższe powierzchnie hosta podlegają **osobnemu wymaganiu przenośności**, a
nie ogólnemu zakazowi libc:

| Powierzchnia hosta | Co musi zostać sprawdzone |
|--------------------|---------------------------|
| Dystrybuowane CLI | Przepływ pracy budowania wykonuje test dymny `--version` i sprawdza spakowany plik wykonywalny pod kątem zewnętrznych zależności Git/OpenSSL. Sprawdzenie to nie certyfikuje wersji symboli na Linuksie, dostępności środowiska uruchomieniowego na Windowsie ani wykonania na czystym systemie operacyjnym. [Instalacja](../getting-started/installation.md#what-the-verum-binary-itself-links-against) odsyła do dowodów inspekcji artefaktów i wyjaśnia wymagane sprawdzenia zgodności. |
| Sieć w interpreterze | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` używa `std::net` oraz operacji gniazdowych libc. Są to dozwolone wybory implementacyjne hosta, podlegające wspieranemu systemowi bazowemu OS oraz równoważności API z AOT. |
| FFI w interpreterze | `crates/verum_vbc/src/ffi/platform/linux.rs` używa funkcji dynamicznego ładowania i mapowania libc. Jego zależności hosta oraz jawnie żądane biblioteki obce wymagają własnych sprawdzeń wdrożeniowych; nie mogą stać się niejawnymi zależnościami uruchomieniowymi AOT. |

Obniżanie wyjątków na Linuksie wykorzystuje obecnie intrynseki LLVM SJLJ;
Darwin używa `_setjmp` / `longjmp` z libSystem. Usuwa to dawne twierdzenie,
że ciało dla Linuksa koniecznie wywołuje libc, ale wynikowy artefakt nadal
wymaga własnych sprawdzeń linkowania i wykonania.

Przechodzący test dymny programu AOT dowodzi wyłącznie zbadanej granicy tego
konkretnego programu. Pozostałe emitowane ścieżki nadal wymagają inspekcji
oraz sprawdzeń wykonania. Pełna zgodność AOT z zasadą braku libc pozostaje
nieukończona; przenośność CLI jest walidowana osobno.

## 7. Właściciel i mechanizm {#7-owner-and-mechanism}

Opiekunowie generowania kodu i środowiska uruchomieniowego są właścicielami
ścisłej granicy generowanego AOT oraz niezmiennika braku warstw pośrednich w
C/C++ na poziomie kodu źródłowego. Opiekunowie interpretera muszą zachowywać
semantykę operacji języka i platformy pomiędzy poziomami. Opiekunowie wydań
są właścicielami zgodności CLI z czystym wspieranym systemem bazowym OS.
Przeglądy muszą wskazywać, którego artefaktu dotyczy zmiana, i stosować
odpowiednie dla niego sprawdzenia; naruszenia AOT oraz defekty pakowania
hosta muszą pozostawać widoczne bez mylenia obu wymagań.

## 8. Odsyłacze {#8-cross-references}

- [Kontrakty intrynseków, kopiowania wartości i ABI](/pl/docs/architecture/intrinsic-and-abi-contracts) — autorytet rozsyłania intrynseków VBC, zwracane referencje, kopiowanie wartości, bufory bajtowe FFI oraz obniżanie skrośne dla celów
- [Biblioteka standardowa → Intrynseki](/pl/docs/stdlib/intrinsics) — powierzchnia intrynseków VBC dostarczana przez kompilator
- [Instalacja i zależności dystrybuowanego pliku binarnego](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Architektura → Potok kompilacji](./compilation-pipeline.md)
- [Architektura → Generowanie kodu](./codegen.md)
- [Architektura → Poziomy wykonania](./runtime-tiers.md)
- [Weryfikacja → Atestacja generowania kodu](../verification/codegen-attestation.md)
