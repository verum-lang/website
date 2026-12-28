---
sidebar_position: 4
title: "Poziomy i profile środowiska uruchomieniowego"
description: "Tryby wykonania (interpreter vs AOT), poziomy bezpieczeństwa CBGR oraz sześć profili środowiska uruchomieniowego organizujących bibliotekę standardową — z oznaczeniem tego, co zaimplementowano na każdej osi."
locale: "pl"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "888d9d6571a0ef0f"
slug: "/pl/docs/architecture/runtime-tiers"
---

# Poziomy i profile środowiska uruchomieniowego {#runtime-tiers-and-profiles}

Trzy niezależne osie kształtują sposób działania programu Verum.
Często bywają ze sobą mylone; ta strona utrzymuje je osobno.

| Oś                                       | Co wybiera                                                     | Gdzie się znajduje                         |
|------------------------------------------|----------------------------------------------------------------|--------------------------------------------|
| **Tryb wykonania**                       | interpretowany VBC vs kompilowany z wyprzedzeniem kod natywny  | `--interp` / `--aot`, `[codegen].tier`     |
| **Poziom bezpieczeństwa CBGR**           | ile sprawdzeń bezpieczeństwa pamięci jest emitowanych w runtime | składnia referencji i analiza kompilatora  |
| **Profil środowiska uruchomieniowego**   | jaki podzbiór środowiska uruchomieniowego obsługuje cel        | `@cfg(runtime = "...")` w czasie budowania |

Dalsza część strony omawia każdą oś po kolei, a następnie opisuje,
jak się one łączą.

## Szybki start {#quick-start}

Wykonaj to samo deterministyczne jądro numeryczne na Poziomie 0 (`verum run --interp`) oraz Poziomie 1 (`verum run --aot`), aby potwierdzić identyczne bitowo wyniki między poziomami wykonania:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## Oś 1 — Tryb wykonania {#axis-1-execution-mode}

Verum oferuje interpretację VBC oraz kompilację natywną z
wyprzedzeniem (AOT). `verum check` sprawdza kod źródłowy bez jego
wykonania; nie jest to trzeci poziom wykonania.

| Tryb | Polecenie | Rezultat |
|---|---|---|
| Interpreter | `verum run --interp app.vr` | Kompiluje do VBC i wykonuje w interpreterze. |
| AOT | `verum run --aot app.vr` | Kompiluje natywny plik wykonywalny przez LLVM i uruchamia go. |
| Tylko sprawdzanie | `verum check app.vr` | Zgłasza diagnostykę źródła bez uruchamiania programu. |

Przy uruchamianiu projektu jawny tryb w CLI ma pierwszeństwo przed
`[codegen].tier`. Domyślna wartość dla projektu to `"aot"`, w tym
wtedy, gdy sekcja lub jej klucz `tier` zostały pominięte. Ustaw
`tier = "interpret"` albo podaj `--interp`, aby uruchomić projekt
przez interpreter. `--release` wybiera ustawienia budowania; nie
nadpisuje skonfigurowanego trybu wykonania.

Jawne wywołanie na pliku, takie jak `verum run app.vr`, domyślnie
używa interpretera. Przy porównywaniu backendów używaj jawnych flag.

**Znane ograniczenie:** zachowanie interpretera i kodu natywnego nie
jest w pełni zamienne. Generyczne łańcuchy wywoływalne, importowane
informacje o typach, obsługa paniki oraz sprzątanie posiadanych
zasobów wciąż mają przypadki kończące się błędem. Pomyślne
uruchomienie w interpreterze nie waliduje programu natywnego.
Oczekujące zmiany kompilatora nie stanowią wydanej gwarancji
równoważności.

### Interpreter — VBC {#interpreter-vbc}

Interpreter VBC wykonuje kod bajtowy bez etapu kompilacji LLVM. Jest
przydatny do interaktywnego programowania, REPL oraz sprawdzeń na
poziomie źródła. Koszt uruchomienia i wykonania zależy od programu
oraz ilości ładowanego kodu biblioteki standardowej.

Interpreter deklaruje swoje założenie zaufania podczas konstrukcji.
Ładowanie **pobłażliwe** (lenient) dotyczy kodu bajtowego, który
właśnie wyszedł z kompilatora w tym samym procesie; ładowanie
**walidowane** uruchamia walidator kodu bajtowego dla każdej
instrukcji wraz z weryfikacją hashy zawartości i zależności dla kodu
bajtowego pochodzącego z dysku, sieci lub współdzielonego archiwum
cog. Zobacz **[Kod bajtowy VBC → Granica zaufania ładowania
modułu](/pl/docs/architecture/vbc-bytecode#module-load-trust-boundary)**.

#### Natywna warstwa przechwytująca {#native-intercept-layer}

Interpreter rozwiązuje określone wywołania biblioteki standardowej
natywnie przed uruchomieniem ich ciał w kodzie bajtowym. Przez tę
warstwę przechodzą dwie klasy interfejsów:

  - *Interfejsy o kształcie wywołań systemowych* — I/O plików,
    operacje na zmiennych środowiskowych, stdin / stdout,
    uruchamianie procesów powłoki, sieć. Interpreter obsługuje te
    wywołania poprzez procedury uruchomieniowe po stronie hosta.
    Niektóre używają `std` Rusta oraz libc, w tym do obsługi sieci.
    Jest to dozwolone dla interpretera hosta, pod warunkiem zgodności
    CLI na czystym systemie docelowym oraz zachowania tej samej
    semantyki API co w AOT. Natywne przechwytywanie nie oznacza
    bezpośredniego wywołania systemowego; zobacz [odrębne kontrakty
    hosta i AOT](/pl/docs/architecture/no-libc-architecture).
  - *Kanoniczne fabryki stdlib* — dobrze znane konstruktory o
    ustalonym kontrakcie (`Path.new`, `Text.new`,
    `Text.with_capacity`, `Text.from_str`, `Text.from_char`, …).
    Interpreter zwraca wartość kanoniczną bez ponownego przechodzenia
    przez ciało w bibliotece standardowej.

Interfejsy obsługiwane przez natywną warstwę przechwytującą:

| Interfejs         | Przykłady                                              |
|-------------------|--------------------------------------------------------|
| Powłoka           | `sh#"..."`, `sh_check`, `sh`                           |
| System plików     | wolne funkcje `core.io.fs.*`                           |
| Środowisko        | `core.base.env.var`, `set_var`, `remove_var`           |
| Stdin             | `read_line`, `read_int`, `read_to_end`                 |
| Path / PathBuf    | `Path.new`, `PathBuf.from`, własne metody ścieżek      |
| Fabryki Text      | `Text.new`, `Text.with_capacity`, `Text.from_str`, …   |
| Procesy           | `Process.spawn`, `Command.*`                           |

Te przechwyty mają realizować dokładnie te same kontrakty API co
ciała w kodzie bajtowym. Wynik interpretera może mimo to ćwiczyć inną
implementację niż kod natywny; waliduj oba, gdy to rozróżnienie ma
znaczenie.

:::note{title="Zbiór nieobsługiwany przez interpreter"}

Z założenia interpreter zwraca `NotImplemented` dla trzech rodzin
funkcjonalności wymagających natywnych łańcuchów narzędzi:

- **Wysyłanie na GPU** — właściwe uruchamianie jąder `@device(GPU)`.
  Użyj `verum run --aot --gpu` albo `verum build` z odpowiednim
  backendem GPU (`metal`, `cuda`, `rocm`, `vulkan`).
- **Dynamiczne rozwiązywanie FFI** — wyszukiwanie symboli w stylu
  `dlopen`/`LoadLibrary`. Statyczne deklaracje `extern "C"`
  rozwiązywane w czasie linkowania działają w AOT.
- **ML `vmap` / `pmap`** — kompilatory JIT dla wektoryzowanych i
  równolegle mapowanych jąder. Użyj AOT ze ścieżką kompilacji
  operacji tensorowych.

Inne funkcjonalności również wymagają walidacji specyficznej dla
backendu. W szczególności zobacz aktualny [kontrakt ewaluacji
asynchronicznej](/pl/docs/language/async-concurrency#async-functions).

:::

### AOT — LLVM {#aot-llvm}

Ścieżka natywna obniża VBC przez LLVM i linkuje plik wykonywalny.
Używaj jej do oceny wdrożenia natywnego, generowania kodu oraz
zachowania zasobów. Optymalizacja LLVM, wsparcie celów i
konfiguracja linkowania są opisane w [generacji kodu](/pl/docs/architecture/codegen).

**Zweryfikowane zachowanie:** gdy jawnie zażądano wykonania AOT, błąd
kompilacji zwraca błąd zamiast uruchomienia źródła przez interpreter.
Dla akceptacji natywnej sprawdź kod wyjścia i diagnostykę oraz
potwierdź, że uruchomił się świeżo skompilowany plik wykonywalny.
Wynik z awaryjnego przejścia na interpreter w starszej kompilacji nie
waliduje ścieżki natywnej.

## Kompilacja dwuścieżkowa (CPU vs GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR nie jest poziomem. Jest używany **wyłącznie dla ścieżki GPU**.
Kod CPU obniża się bezpośrednio przez LLVM:

```mermaid
flowchart TD
    VBC[["Kod bajtowy VBC"]]
    CPU["Ścieżka CPU<br/>VBC → LLVM IR → natywny x86_64 / aarch64"]
    GPU["Ścieżka GPU<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>wyzwalacz:</b> @device(GPU) lub próg operacji tensorowych"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

Zobacz **[generację kodu](/pl/docs/architecture/codegen)** dla stosu
dialektów MLIR oraz rozmiarów kafelków dla poszczególnych celów.

## Dlaczego dwa tryby wykonania {#why-two-execution-modes}

Interpretacja zapewnia ścieżkę programistyczną bez kompilacji
natywnej; AOT tworzy plik wykonywalny dla platformy docelowej. Są to
wspierane wybory wykonania w CLI. Ich dostępność nie oznacza, że każda
funkcjonalność języka ma identyczne pokrycie w obu backendach.

Eksperymentalny JIT MLIR jest zachowany na potrzeby rozwoju
wewnętrznego. Nie stanowi on trzeciej opcji `--tier`. Zobacz
[generację kodu](/pl/docs/architecture/codegen) dla ścieżek
kompilatora i backendów docelowych.

## Oś 2 — Poziomy bezpieczeństwa CBGR {#axis-2-cbgr-safety-tiers}

Bezpieczeństwo referencji jest niezależne od wykonania w interpreterze
względem natywnego. Kompilatorowe `ReferenceTier` oraz `CbgrTier`
mają trzy warianty:

| Referencja | Poziom kompilatora | Zobowiązanie bezpieczeństwa |
|---|---|---|
| `&T`, `&mut T` | Poziom 0 | Walidacja CBGR w czasie wykonania tam, gdzie analiza statyczna nie może jej wyeliminować. |
| `&checked T`, `&checked mut T` | Poziom 1 | Udowodniona przez kompilator ważność czasu życia i dostępu. |
| `&unsafe T`, `&unsafe mut T` | Poziom 2 | Argument bezpieczeństwa dostarcza programista. |

Poziom wykonania zwany „Poziomem 1” oznacza zatem kompilację
natywną, podczas gdy poziom referencji zwany „Poziomem 1” oznacza
referencję udowodnioną przez kompilator. Wybór AOT nie zamienia
wszystkich referencji w referencje sprawdzone.

Biblioteka standardowa zawiera również wyliczenie polityki dla całego
budowania w `core/runtime/env.vr`, wystawiane przez
`MemoryContext.cbgr_tier`. Jego cztery nazwy (`Tier0_Full`,
`Tier1_Epoch`, `Tier2_Gen` oraz `Tier3_Unchecked`) należą do tej
struktury czasu wykonania. Nie są to wybory kompilatora dla
poszczególnych referencji i nie należy ich używać do interpretowania
`&checked T` ani `&unsafe T`.

### Wybór poziomu w kompilatorze {#tier-selection-in-the-compiler}

Analiza CBGR uwzględnia fakty dotyczące ucieczki, czasu życia,
aliasowania oraz przepływu sterowania. Referencja zarządzana może
zostać awansowana, gdy fakty te dowodzą bezpieczeństwa jej użyć.
Nierozstrzygająca analiza zachowuje sprawdzanie w czasie wykonania.

`&checked T` wyraża wymaganie dowodu; `&unsafe T` przenosi
zobowiązanie na programistę. Żadna z tych adnotacji nie stanowi
gwarancji własności ani sprzątania zasobów. Zobacz
[referencje](/pl/docs/language/references) dla opisu składni i
bieżących ograniczeń czasu życia.

## Oś 3 — Profile środowiska uruchomieniowego {#axis-3-runtime-profiles}

Trzecia oś określa, **jakiego podzbioru środowiska uruchomieniowego**
ma używać dany fragment kodu. Biblioteka standardowa oznacza te grupy
atrybutami `@cfg(runtime = "…")`.

:::caution{title="Wybór profilu środowiska uruchomieniowego"}

**Znane ograniczenie:** biblioteka standardowa opatruje moduły
atrybutami `@cfg(runtime = "...")`, lecz `verum_cli` nie udostępnia
selektora profilu. `TargetConfig::matches` ocenia `target_os`,
`target_arch`, `target_family`, `target_pointer_width`,
`target_endian`, `target_env`, `target_vendor` oraz `feature`,
delegując wszystkie pozostałe klucze do mapy `custom` wypełnianej
wyłącznie przez `CompilerOptions::with_cfg_custom`. `verum_cli` nie
posiada flagi `--cfg`, a sekcja `[build]` w `Verum.toml` nie ma pola
`runtime` (jej pola to `target`, `opt_level`, `incremental`, `lto`,
`codegen_units`, `panic`, `windows_subsystem` oraz `strict_codegen`).

Podczas wstępnej kompilacji biblioteki standardowej
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` w
`verum_compiler::module_utils` wyklucza pliki noszące te dwa tagi
profilu według wartości atrybutu, podczas gdy pozostałe cztery
profile pozostają skompilowane w archiwum.
:::

| Profil           | Egzekutor               | Sterta            | Wątki          | Sterownik I/O           | Zastosowanie                         |
|------------------|-------------------------|-------------------|----------------|-------------------------|--------------------------------------|
| `full`           | Work-stealing           | Alokator systemowy | Wątki OS       | `io_uring` / `kqueue` / IOCP | Serwery, CLI, aplikacje desktopowe   |
| `single_thread`  | Kooperacyjny            | Alokator systemowy | Tylko bieżący  | Reaktor jednowątkowy    | WASM, przeglądarka, jednordzeniowe embedded |
| `no_async`       | —                       | Alokator systemowy | Wątki OS       | Blokujące POSIX / Windows | Narzędzia wsadowe, CLI bez futures   |
| `no_heap`        | Kooperacyjny            | Tylko stos        | Tylko bieżący  | Tylko odpytywanie (polling) | Systemy czasu rzeczywistego, krytyczne |
| `embedded`       | —                       | Tylko stos        | Tylko bieżący  | Wyłącznie MMIO / rejestry | Mikrokontrolery, freestanding        |
| `none`           | —                       | Tylko stos        | Tylko bieżący  | Brak                    | Całkowity brak runtime — `core/sys/no_runtime.vr` |

Egzekwowanie profilu w czasie budowania — takie jak odmowa
linkowania przechodniej alokacji `Heap<T>` w trybie `no_heap` — nie
jest wykonywane przez `verum build`. Wpisanie `runtime = "..."` pod
`[build]` w `verum.toml` nie ma żadnego efektu, a `core/collections`
jest kompilowane we wszystkich niewykluczonych profilach zamiast
być zastępowane osobnym modułem `core/stack`.

## Planista asynchroniczny {#async-scheduler}

Środowisko uruchomieniowe używa egzekutora z kradzieżą pracy
(work-stealing):

- **Wątki robocze na rdzeń**: domyślna liczba = `num_cpus()`
  (`async_worker_threads = 0` w `[runtime]`).
- Każdy worker pobiera swoje najnowsze zadanie. Złodziej przejmuje
  najstarsze zadanie. Pomyślne pobranie przenosi własność zadania na
  wywołującego, który może je zachować po zniszczeniu gniazda workera.
  Gdy lokalna kolejka jest pełna, wrzucenie zwraca zgłoszone zadanie
  wywołującemu.
- **Kolejka globalna**: dla zadań uruchomionych spoza egzekutora.
- **Reaktor IO**: jeden wątek obsługujący `io_uring` (Linux) /
  `kqueue` (macOS/BSD) / `IOCP` (Windows).

Środowisko uruchomieniowe zadań przenosi kontekst wykonania ponad
granicami zadań. Odróżniaj to od bezpośredniej ewaluacji `async fn`:
gorliwe wywołanie nie staje się zawieszalnym zadaniem tylko dlatego,
że pojawia się obok `.await`. Zobacz [asynchroniczność i
współbieżność](/pl/docs/language/async-concurrency).

## Pamięć: zunifikowana arena CBGR {#memory-unified-cbgr-arena}

Model zarządzania pamięcią używa metadanych CBGR do śledzenia
alokacji oraz ważności referencji. Współdzielenie tego modelu nie
czyni dowolnych wartości interpretera i kodu natywnego zgodnymi pod
względem ABI. Przy przekraczaniu środowisk uruchomieniowych używaj
zadeklarowanej granicy osadzania lub FFI. Zobacz [mechanizmy
wewnętrzne alokacji](/pl/docs/language/memory-model#allocation-internals).

## Wybór trybu wykonania {#selecting-the-execution-mode}

### Na pojedyncze wywołanie {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # buduje bieżący projekt
```

`--interp`, `--aot` oraz `--tier` są alternatywnymi selektorami.
Akceptowane nazwy `--tier` to `interpret` (także `interpreter`) oraz
`aot`. `--tier check` jest odrzucane: użyj polecenia `check`.

### Dla projektu (`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # interpret | aot dla verum run
```

Jawny selektor w CLI nadpisuje tę wartość. Pominięcie sekcji lub
klucza `tier` nadal wybiera wartość domyślną `"aot"`. Starsze
ustawienia `[profile.dev].tier` i `[profile.release].tier` są
sprawdzane tylko wtedy, gdy efektywna wartość codegen nie zostanie
rozpoznana; pominięcie klucza nie aktywuje tego mechanizmu
awaryjnego. `[build].tier` nie jest ustawieniem trybu wykonania.

Chociaż model konfiguracji rozpoznaje również `"check"`, `verum run`
odrzuca `[codegen].tier = "check"`, ponieważ nie może wykonać
kompilacji typu wyłącznie sprawdzającego.

## Koszt sprawdzenia CBGR według trybu wykonania {#cost-of-a-cbgr-check-by-execution-mode}

Sprawdzenie referencji, dyspozycja kodu bajtowego oraz praca
wykonywana przez program to różne koszty. Zmierz całe obciążenie w
wybranym backendzie, zanim zdecydujesz, czy eliminacja sprawdzeń
referencji ma znaczenie.

### Interpreter {#interpreter}

Interpreter wykonuje dyspozycję instrukcji i księgowanie czasu
wykonania. Natywny mikrobenchmark szybkiej ścieżki CBGR nie
przewiduje kosztu interpretowanego dostępu do pola ani wywołania
metody.

### AOT {#aot}

Obniżanie świadome poziomu może pominąć walidację w czasie wykonania
dla udowodnionych referencji. Pozostałe sprawdzenia referencji
zarządzanych nadal wykonują walidację. Ilość wyeliminowanej pracy
zależy od tego, co analiza udowodni dla danego programu; nie jest to
stały odsetek wybierany przez profil debug lub release.

### Przejścia między poziomami {#cross-tier-transitions}

Interfejsy osadzania mogą przekraczać granicę między interpreterem
a kodem natywnym. Ich konwencje wywołań, układy wartości oraz reguły
czasu życia referencji muszą się zgadzać; nie zakładaj
bezkosztowego przejścia wyłącznie na podstawie faktu, że oba
backendy konsumują VBC.

## Koszty pamięci na poszczególnych poziomach {#memory-costs-across-tiers}

Oba backendy używają modelu zarządzania pamięcią Verum, ale
obniżanie oraz reprezentacja w czasie wykonania wpływają na koszty
alokacji i dostępu. Testuj wydajność na docelowej platformie i
obciążeniu zamiast traktować pojedynczy czas alokacji lub
dereferencji jako gwarancję języka.

### Stan współdzielony vs stan na poziom {#shared-vs-per-tier-state}

Pamięci podręczne kodu oraz stan specjalizacji zależą od backendu
wykonania. Wybrane API określa, które zasoby czasu wykonania są
współdzielone. Zobacz [środowisko wykonania](/pl/docs/architecture/execution-environment)
dla struktur czasu wykonania oraz [model pamięci](/pl/docs/language/memory-model)
dla własności i alokacji.

## Zobacz także {#see-also}

- **[Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)** — IR
  współdzielony przez oba poziomy.
- **[Generacja kodu](/pl/docs/architecture/codegen)** — potok AOT LLVM
  oraz dwuścieżkowe GPU w MLIR.
- **[Mechanizmy wewnętrzne CBGR](/pl/docs/architecture/cbgr-internals)**
  — referencje między poziomami, wiersz kodów operacji 0x70–0x77.
- **[Stdlib → runtime](/pl/docs/stdlib/runtime)** — konfiguracja
  środowiska uruchomieniowego.
- **[Referencja → verum.toml](/pl/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
