---
sidebar_position: 2
title: Potok kompilacji
description: "Kompleksowe fazy kompilatora Verum w architekturze VBC-first — parsowanie bezpośrednio do AST, rejestracja meta-funkcji, weryfikacja, analiza semantyczna, obniżanie do VBC, monomorfizacja, wykonywanie oraz konsolidacja."
locale: "pl"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/pl/docs/architecture/compilation-pipeline"
---

# Potok kompilacji {#compilation-pipeline}

Kompilator ma architekturę **VBC-first** (opartą w pierwszej kolejności na kodzie bajtowym Verum): każdy program jest obniżany do kodu bajtowego VBC, a VBC jest albo interpretowany (Poziom 0), albo kompilowany do kodu natywnego przez LLVM (Poziom 1). Orkiestracja znajduje się w `verum_compiler::pipeline::CompilationPipeline`.

## Szybki start {#quick-start}

Skompiluj i uruchom jednoplikowy moduł z typem uściślającym, aby każdy etap potoku — parsowanie, rozwiązywanie nazw, sprawdzanie typów, weryfikacja, obniżanie do VBC oraz wykonanie — zadziałał od początku do końca:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## Debugowanie według fazy {#debugging-by-phase}

| Objaw błędu | Faza potoku | Odpowiedzialny crate | Polecenie / flaga diagnostyczna |
|---|---|---|---|
| Błąd składni / nieoczekiwany token / słowo zarezerwowane (`E071`) | Faza 1 (Lekser i parser) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| Nieznane makro `@macro`, ewaluacja meta lub literał znakowany | Fazy 2–3 (Meta) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| Niespełniony typ uściślający / `requires` / `ensures` (`E500`) | Faza 3a (Weryfikacja) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| Niezgodność typów (`E400`), protokół (`E405`) lub zapożyczenie (`E312`) | Faza 4 (Semantyka) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| Błąd ucieczki `&checked T` (`E310`) lub nieoczekiwane sprawdzenie CBGR | Faza 4 (Analiza ucieczki CBGR) | `verum_cbgr` | `verum analyze --escape` |
| Niezdefiniowany kontekst (`E605`) lub odrzucenie `Send`/`Sync` | Fazy 4b–4c | `verum_types` | `verum check` |
| Pułapka obniżania VBC / interpretera lub generowanie kodu AOT LLVM | Fazy 5–7 (Backend) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## Ogólny kształt {#high-level-shape}

```mermaid
flowchart TD
    SRC[["Źródło (.vr)"]]

    subgraph FE["FRONTEND · fazy 0–4"]
        direction TB
        F0["0 · przygotowanie stdlib<br/><i>wbudowany VBC, buforowany między kompilacjami</i>"]
        F1["1 · analiza leksykalna → parsowanie<br/><i>verum_fast_parser</i>"]
        F2["2 · rejestr meta + rejestracja AST"]
        F29["2.9 · bramka bezpieczeństwa<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · rozwijanie makr + przetwarzanie literałów"]
        F3A["3a · weryfikacja kontraktów (SMT)"]
        F3B["3b · ponowne sprawdzenie bramki bezpieczeństwa"]
        F4["4 · analiza semantyczna<br/><i>wnioskowanie typów · CBGR</i>"]
        F4A["4a · kompilacja autodiff"]
        F4B["4b · walidacja systemu kontekstów"]
        F4C["4c · walidacja Send/Sync"]
        F4D["4d · analiza zależności"]
        F4E["4e · walidacja granicy FFI"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["BACKEND VBC · fazy 5–7"]
        direction TB
        B5["5 · generowanie kodu VBC<br/><i>verum_vbc::codegen</i>"]
        B6["6 · monomorfizacja VBC"]
        B7{{"7 · wykonywanie (dwa tryby)"}}
        B7A["Interpreter<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → kod natywny<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · konsolidacja końcowa (tylko AOT)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["Plik wykonywalny (AOT) / wynik interpretacji"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## Mapa faz {#phase-map}

| # | Faza | Równoległa? | Kluczowe pliki |
|---|---|---|---|
| 0   | Przygotowanie stdlib                       | raz na kompilację       | `phases/phase0_stdlib.rs` |
| 1   | Analiza leksykalna i parsowanie            | dla każdego pliku       | `verum_lexer`, `verum_fast_parser` |
| 2   | Rejestr meta i rejestracja AST             | sekwencyjnie            | `phases/meta_registry_phase.rs` |
| 2.9 | Bramka bezpieczeństwa                      | dla każdego modułu      | `phases/safety_gate.rs` — odrzuca `unsafe` / `@ffi` na podstawie konfiguracji `[safety]` |
| 3   | Rozwijanie makr i przetwarzanie literałów  | sekwencyjnie            | `phases/macro_expansion.rs` |
| 3a  | Weryfikacja kontraktów (SMT)               | dla każdego zobowiązania | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | Ponowne sprawdzenie bramki bezpieczeństwa  | dla każdego modułu      | Ta sama bramka co w 2.9, uruchamiana ponownie wewnątrz `phase_type_check` dla obrony w głąb |
| 4   | Analiza semantyczna (typy + CBGR)          | dla każdego modułu      | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | Sprawdzanie typów architektonicznych | dla każdego modułu      | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — sprawdza deklaracje `@arch_module(...)` za pomocą `verum_kernel::arch_phase` |
| 4a  | Kompilacja autodiff                        | dla każdego `@differentiable` | `phases/autodiff_compilation.rs` |
| 4b  | Walidacja systemu kontekstów               | dla każdej funkcji      | `phases/context_validation.rs` — kontrolowana przez `[context].enabled` |
| 4c  | Walidacja Send/Sync                        | dla każdego modułu      | `phases/send_sync_validation.rs` |
| 4d  | Analiza zależności                         | dla każdego modułu      | `phases/dependency_analysis.rs` — wymuszanie profilu docelowego (`no_std` / `no_alloc`) |
| 4e  | Walidacja granicy FFI                      | dla każdego modułu      | `phases/ffi_boundary.rs` — kontrolowana przez `[safety].ffi` |
| 4f  | Wykrywanie punktu wejścia                  | raz na kompilację       | `phases/entry_detection.rs` — wybiera `fn main` lub opakowanie skryptowe |
| 4g  | Rejestracja zweryfikowanych kontraktów     | raz na kompilację       | `phases/verified_contract.rs` (+ `phases/proof_verification.rs` / `proof_erasure.rs` po stronie dowodów) |
| 4h  | Sprawdzenie rozładowania mostków           | dla każdego mostka      | `phases/bridge_discharge_check.rs` — rozładowuje aksjomaty IOU systemu Diakrisis |
| 5   | Generowanie kodu VBC                       | dla każdej funkcji      | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | Konstrukcja CFG                            | dla każdej funkcji      | `phases/cfg_constructor.rs` (tylko ścieżka weryfikacji) |
| 5b  | Rozwijanie delegatów                       | dla każdej funkcji      | `phases/delegate_expansion.rs` (ścieżka kompilacji) |
| 6   | Monomorfizacja VBC                         | dla każdej specjalizacji | `phases/vbc_mono.rs` |
| 6a  | Optymalizacja (ścieżka weryfikacji)        | dla każdej funkcji      | `phases/optimization.rs` nad MIR z `phases/mir_lowering.rs` — tu żyją zobowiązania eliminacji granic / eliminacji CBGR / SMT-VC, NIE na głównej ścieżce |
| 6b  | Faza weryfikacji                           | dla każdego zobowiązania | `phases/verification_phase.rs` — steruje gradientem stopniowej weryfikacji + dyspozytorem routera możliwości |
| 7   | Wykonywanie — Poziom 0 (interpretacja)     | dla każdego celu        | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | Wykonywanie — Poziom 1 (AOT)               | dla każdego celu        | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | Konsolidacja końcowa                       | sekwencyjnie            | `phases/linking.rs` + wbudowany LLD |

:::note{title="MIR *nie* należy do głównego potoku"}
Kompilator zawiera infrastrukturę MIR, lecz jest ona używana wyłącznie przez
podsystemy **weryfikacji** i **zaawansowanej optymalizacji** (generowanie
zobowiązań SMT, eliminacja sprawdzania granic uwzględniająca typy uściślające).
Główna ścieżka kompilacji przebiega jako **TypedAST → VBC → wykonanie**,
nigdy przez MIR.
:::

## Faza 0 — Przygotowanie stdlib {#phase-0-stdlib-preparation}

Standardowa kompilacja korzysta z wbudowanych metadanych biblioteki standardowej
do sprawdzania typów oraz z prekompilowanego archiwum VBC do generowania kodu.
Kompletne rejestry modułów oparte na archiwum mogą być ponownie używane w obrębie
procesu kompilatora; rejestr ograniczony do jednego domknięcia importu nie jest
buforowany jako kompletny.

Jawnie wybrane drzewo źródeł biblioteki standardowej jest parsowane i
rejestrowane w bieżącej sesji kompilacji z zachowaniem tożsamości plików
źródłowych. Polecenie `verum check` ładuje deklaracje biblioteki standardowej
i sprawdza typy bez generowania ani wykonywania VBC.

## Faza 1 — Analiza leksykalna i parsowanie {#phase-1-lexical-parsing}

- Tokenizacja przez `verum_lexer` (natywny, ręcznie napisany skaner bez zewnętrznych zależności, ze stosowymi ramkami ograniczonymi do $O(1)$).
- Predyktywne parsowanie metodą zejścia rekurencyjnego przez `verum_fast_parser` bezpośrednio do AST kompilatora (`verum_ast::Module`).
- Wykrywanie punktów wejścia (`main`, `@test`, `@bench`).

Parsowanie na poziomie plików jest zrównoleglane między rdzeniami.

:::note{title="AST ścieżki kompilacji a bezstratne drzewo składniowe IDE"}
`verum_fast_parser` parsuje bezpośrednio do AST kompilatora i **nie** buduje
bezstratnego czerwono-zielonego drzewa składniowego. Bezstratne, przyrostowe
drzewa czerwono-zielone (`verum_parser` / `verum_syntax`, za pośrednictwem
`LosslessParser` i `IncrementalDocument`) są przeznaczone wyłącznie dla IDE/LSP
(`verum_lsp`) i nie stanowią części potoku kompilacji.
:::

## Faza 2 — Rejestr meta i rejestracja AST {#phase-2-meta-registry-ast-registration}

Rejestruje każdy atrybut `@derive`, procedurę obsługi literałów ze znacznikiem,
atrybut `@verify` oraz zdefiniowaną przez użytkownika `meta fn` w globalnym
rejestrze `MetaRegistry`. Dzięki temu Faza 3 jest niezależna od kolejności —
makro może odwoływać się do typu zdefiniowanego później w tym samym pliku.

Wbudowane meta-funkcje `@name(...)` w pozycji wyrażenia są walidowane względem
jednego autorytatywnego rejestru `verum_ast::meta_fn`, który przechowuje arność
każdej nazwy, oczekiwania co do argumentów na poszczególnych pozycjach oraz
status implementacji. Zarówno parser (`verum_fast_parser`), narzędzie sprawdzania
typów (`verum_types`), jak i generator kodu VBC (`verum_vbc`) korzystają z tej
samej tabeli; atrybuty deklaracji są walidowane osobno. Zarezerwowana
meta-funkcja o statusie `Unimplemented` jest odrzucana w miejscu wywołania,
zanim zostanie otypowana lub po cichu obniżona.

## Faza 3 — Rozwijanie makr i przetwarzanie literałów {#phase-3-macro-expansion-literal-processing}

- Makra proceduralne (`@derive`, `meta fn` / `meta name(...)`,
  `@derive_macro`, `@tagged_literal` oraz `@interpolation_handler`).
- Parsowanie literałów ze znacznikami (`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). W
  domyślnym potoku CLI literały `json#` oraz `sh#` przechodzą sprawdzenia
  strukturalne w czasie parsowania, a `sh#` jest obniżane z automatycznym
  escapowaniem argumentów powłoki; pozostałe znaczniki wymagają jawnych
  procedur obsługi czasu kompilacji lub parserów bibliotecznych zamiast
  automatycznego odrzucania przez potok (zobacz
  **[literały ze znacznikami](/pl/docs/language/tagged-literals)**).
- Egzekwowanie higieny dla `quote` / `splice` / `lift` (zobacz
  **[metaprogramowanie](/pl/docs/language/meta/quote-and-hygiene)**).

Literały kontraktowe (`contract#"..."`) są parsowane tutaj i weryfikowane w Fazie 3a.

## Faza 3a — Weryfikacja kontraktów {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  zobowiązanie SMT-LIB  →  solver  →  zweryfikowano
```

- Zbiera zobowiązania kontraktowe z literałów `contract#`.
- Tłumaczy je na SMT-LIB poprzez `verum_smt::expr_to_smtlib`.
- Przekazuje do pojedynczego solwera lub egzekutora portfelowego zgodnie
  z trybem `@verify(...)` funkcji.
- W razie naruszenia przerywa kompilację, prezentując kontrprzykład.

Faza ta działa między Fazą 3 a Fazą 4, ponieważ dowód kontraktu może odwoływać
się do predykatów refleksyjnych zarejestrowanych w Fazie 2, ale musi zostać
rozładowany, zanim narzędzie sprawdzania typów zobaczy funkcję opatrzoną adnotacją.

## Faza 4 — Analiza semantyczna {#phase-4-semantic-analysis}

Dopuszczenie biblioteki standardowej oraz wspólne API kompilatora współdzielą
uporządkowany mechanizm roboczy sprawdzania źródeł. Pełny graf deklaracji jest
rejestrowany przed rozpoczęciem sprawdzania. Każdy właściciel źródła otrzymuje
własny stan wnioskowania i solwera; wątki robocze współdzielą graf deklaracji,
a nie wywnioskowane powiązania. Niezależne błędy modułów są zbierane w kolejności
źródeł, także wtedy, gdy sprawdzanie wykorzystuje wiele wątków roboczych.

Wywołujący osadzający kompilator konfigurują `CommonPipelineConfig.source_threads`
niezerowym limitem wątków roboczych. Wartością domyślną jest jeden, co pozwala
aplikacji nadrzędnej koordynować równoczesne żądania kompilacji. Produkcja
biblioteki standardowej używa `verum stdlib precompile --threads N`. Te ustawienia
zrównoleglają sprawdzanie źródeł; obniżanie do VBC i publikacja archiwum
pozostają sekwencyjne. Ślady wątków roboczych zachowują subskrybenta śledzenia
wywołującego i podają nazwę modułu źródłowego.

- **Dwukierunkowe wnioskowanie** (`verum_types::infer`).
- **Typy uściślające** — zawężane przez analizę przepływu tam, gdzie to możliwe;
  nierozstrzygnięte predykaty stają się w tej fazie zobowiązaniami SMT.
  `DependentVerifier` działa tutaj jako podetap analizy semantycznej, a nie jako
  późniejsza osobna faza.
- **Klauzule kontekstu** — rozwiązywanie `using [...]`; sprawdzanie podtypowania uprawnień.
- **Analiza CBGR** — każda referencja `&T` otrzymuje adnotację poziomu
  (zarządzana / sprawdzona / niebezpieczna — managed / checked / unsafe) poprzez
  wielomodułowy zestaw analizy referencji udokumentowany w
  **[wnętrzu CBGR](/pl/docs/architecture/cbgr-internals#compile-time-analysis-suite)**.
- **Mostek kubiczny** — wartości `Type.Eq` tłumaczone przez
  `verum_types::cubical_bridge` na termy kubiczne przed unifikacją.

Wyniki weryfikacji zasilające późniejsze fazy są wytwarzane tutaj jako
**podetap Fazy 4 uściśleń / DependentVerifier**, który wraz z podetapem
kontraktów Fazy 3a obejmuje wszystko, o czego rozładowanie proszona jest
warstwa SMT. Zobacz **[potok weryfikacji](/pl/docs/architecture/verification-pipeline)**,
aby poznać szczegóły wewnętrzne po stronie solwera.

## Faza 4a — Kompilacja autodiff {#phase-4a-autodiff-compilation}

[Faza autodiff](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)
odczytuje źródłowe moduły AST, buduje grafy obliczeń dla obsługiwanych funkcji
`@differentiable` i emituje funkcje pochodne jako deklaracje AST.
Ta transformacja kompilatora jest niezależna od rejestrowania arytmetyki
skalarnej przez interpreter w czasie wykonania oraz od obniżania GPU w MLIR.

Zobacz [różniczkowanie automatyczne](/pl/docs/stdlib/math#layer-6-automatic-differentiation),
aby poznać API, oraz [gradienty skalarne w interpreterze](/pl/docs/stdlib/math#scalar-gradients-in-the-interpreter),
aby poznać zachowanie dla ograniczonych wywołań. Wynik gradientu z interpretera
nie waliduje wygenerowanych funkcji pochodnych ani różniczkowania natywnego.

## Faza 4b — Walidacja systemu kontekstów {#phase-4b-context-system-validation}

Sprawdza, czy każda klauzula `using [...]` ma pasujące `provide` na każdej
ścieżce wywołania, egzekwuje osłabianie uprawnień (capability attenuation)
oraz odrzuca zabronione konteksty czasu wykonania zadeklarowane za pomocą
ujemnych ograniczeń `!Context` (takich jak `!Network` lub `!Database`;
czystość czasu kompilacji jest sprawdzana osobno przez właściwości
obliczeniowe `pure fn`).

Uruchamia również egzekwowanie `Send`/`Sync` dla wartości przekraczających
granicę `spawn`.

Tutaj także walidowane są kontrakty `extern "C"` / `ffi { ... }` — kontrakty
graniczne (`memory_effects`, `errors_via`, `@ownership`) muszą być spójne
z zadeklarowaną sygnaturą.

Fazy 4a i 4b działają równolegle po głównym sprawdzaniu typów w Fazie 4.

## Faza 5 — Generowanie kodu VBC {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs` obniża TypedAST do kodu bajtowego VBC funkcja po
funkcji. Każda funkcja w programie — łącznie z biblioteką standardową —
kończy jako VBC.

- **Opkody**: zestaw instrukcji VBC (zobacz [kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)).
- **Opkody CBGR**: obniżanie świadome poziomów emituje `Ref` / `RefMut` dla
  referencji Poziomu 0, `RefChecked` dla Poziomu 1 (udowodnionych przez
  kompilator jako bezpieczne) oraz `RefUnsafe` dla Poziomu 2.
- **Wymazywanie kubiczne**: termy ścieżek, transportu i univalencji są
  obniżane do identyczności / operacji pustych (no-op) (wymazywanie dowodów
  jest domyślnie włączone przez `[codegen] proof_erasure = true`).

## Faza 6 — Monomorfizacja VBC {#phase-6-vbc-monomorphization}

Funkcje generyczne są specjalizowane dla konkretnych typów argumentów.
Zduplikowane konkretyzacje są deduplikowane poprzez haszowanie strukturalne,
a pamięć podręczna monomorfizacji (`[codegen] monomorphization_cache = true`)
ponownie wykorzystuje specjalizacje pomiędzy kompilacjami przyrostowymi.

## Faza 7 — Wykonywanie (model dwupoziomowy) {#phase-7-execution-two-tier-model}

### Poziom 0 — interpretacja {#tier-0-interpretation}

`phase_interpret` uruchamia VBC bezpośrednio z pełnym zestawem sprawdzeń
bezpieczeństwa. Używane przez jednoplikowe `verum run app.vr`, `verum run --interp`,
`verum test --interp`, `verum bench --interp`, domyślnie przez testy `@property`,
wykonywanie w Verum Studio oraz ewaluację `meta fn` wewnątrz Faz 2–4.

### Poziom 1 — AOT {#tier-1-aot}

`run_native_compilation` obniża VBC → LLVM IR przez
`verum_codegen::llvm::VbcToLlvmLowering`, uruchamia potok optymalizacji LLVM,
emituje pliki obiektowe i przekazuje je do **Fazy 7.5 konsolidacji** poniżej.
Wyzwalane przez `verum build`, `verum run --aot`, domyślne uruchomienia
`verum test` i `verum bench` lub `[codegen] tier = "aot"` w `Verum.toml`
(jest to ustawienie domyślne przy wykonywaniu projektu; ustaw
`[codegen] tier = "interpret"` lub przekaż `--interp`, aby uruchomić projekt
przez interpreter; jawne flagi CLI nadpisują ustawienia manifestu).

:::note{title="Bariera wątków roboczych przed LLVM"}
LLVM inicjalizuje swój rejestr przebiegów backendu leniwie poprzez statyki
lokalne dla funkcji. Aby ta inicjalizacja była wolna od wyścigów w równoległej
puli faz, potok inicjalizuje cel w wątku głównym przed uruchomieniem
jakiegokolwiek wątku roboczego, a następnie wystawia barierę fan-out / fan-in
tuż przed generowaniem kodu, dzięki czemu każdy wątek roboczy kończy swoją
wcześniejszą fazę, zanim nastąpi odwołanie do LLVM. Utrzymuje to powtarzalną
deterministyczność kompilacji AOT na każdym obsługiwanym hoście.
:::

### Ścieżka dualna: GPU przez MLIR {#dual-path-gpu-via-mlir}

Funkcje opatrzone adnotacją `@device(GPU)` (lub automatycznie wybrane, gdy
operacje tensorowe przekraczają próg kosztu) przechodzą zamiast tego przez
`verum_codegen::mlir::VbcToMlirGpuLowering`: VBC → `verum.tensor` → `linalg` →
`gpu` → PTX / HSACO / SPIR-V / Metal. **MLIR jest używany wyłącznie dla GPU** —
kod CPU zawsze przechodzi przez LLVM.

## Faza 7.5 — Konsolidacja końcowa (tylko AOT) {#phase-7-5-final-linking-aot-only}

Verum zawiera **wbudowany LLD** oraz posiada ścieżki konsolidacji sterownikiem
kompilatora. Końcowe zależności zależą od wybranej ścieżki i danych wejściowych
celu.

- **Kontrakt AOT bez libc (no-libc)**: emitowane funkcje wewnętrzne czasu
  wykonania muszą używać bezpośrednich wywołań systemowych na Linux/FreeBSD,
  `libSystem` na macOS oraz `kernel32`/`ntdll` na Windows, bez glibc, musl
  ani Windows CRT. Obecne ścieżki uruchomieniowe i konsolidatora nie wszystkie
  spełniają to wymaganie; należy przeprowadzać audyt rzeczywistego wyniku.
  Zobacz **[architektura bez libc](/pl/docs/architecture/no-libc-architecture)**.
- **Warianty LLD**: ELF (Linux, FreeBSD), Mach-O (macOS), COFF (Windows).
- **LTO**: domyślnie thin (konfigurowalne w `[linker]` / `[lto]`).
- **Cele**: x86_64, aarch64, riscv64, wasm32, a także profile wbudowane, takie
  jak `thumbv7em` i `riscv32imac`.

## Strategia zrównoleglania {#parallelisation-strategy}

| Faza   | Praca                        | Ziarnistość                                 |
|--------|------------------------------|---------------------------------------------|
| 0      | stdlib                       | raz na kompilację                           |
| 1      | parsowanie                   | dla każdego pliku                           |
| 2      | rejestr meta                 | sekwencyjnie                                |
| 3      | rozwijanie makr              | sekwencyjnie                                |
| 3a     | weryfikacja kontraktów       | dla każdego zobowiązania (pula SMT)         |
| 4      | semantyka + CBGR             | dla każdego modułu                          |
| 4a     | autodiff                     | dla każdej funkcji `@differentiable`        |
| 4b     | kontekst / ffi / Send-Sync   | dla każdej funkcji                          |
| 5      | generowanie kodu VBC         | dla każdej funkcji                          |
| 6      | monomorfizacja               | dla każdej specjalizacji                    |
| 7      | wykonanie (interp lub AOT)   | dla każdego celu                            |
| 7.5    | konsolidacja                 | sekwencyjnie (LTO wymaga całego programu)   |

```mermaid
flowchart TD
    P0["Faza 0 · stdlib<br/><i>raz</i>"]
    P1["Faza 1 · parsowanie<br/><i>dla każdego pliku</i>"]
    P2["Faza 2 · rejestr meta<br/><i>sekwencyjnie</i>"]
    P3["Faza 3 · rozwijanie makr<br/><i>sekwencyjnie</i>"]
    P3A["Faza 3a · weryfikacja kontraktów<br/><i>dla każdego zobowiązania, pula SMT</i>"]
    P4["Faza 4 · semantyka + CBGR<br/><i>dla każdego modułu</i>"]
    P4A["4a · autodiff"]
    P4B["4b · kontekst / ffi / Send-Sync"]
    P5["Faza 5 · generowanie kodu VBC<br/><i>dla każdej funkcji</i>"]
    P6["Faza 6 · monomorfizacja<br/><i>dla każdej specjalizacji</i>"]
    P7["Faza 7 · wykonanie (interp lub AOT)<br/><i>dla każdego celu</i>"]
    P75["Faza 7.5 · konsolidacja<br/><i>sekwencyjnie, cały program</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## Kompilacja przyrostowa {#incremental-compilation}

Zobacz **[kompilacja przyrostowa](/pl/docs/architecture/incremental-compilation)**,
aby poznać granice pamięci podręcznych, klucze unieważniania oraz polecenia
inspekcji. Każdy etap korzysta z własnego katalogu pamięci podręcznej
i sprawdzenia ważności zamiast jednej zunifikowanej pamięci podręcznej:

- **Pamięć podręczna kodu bajtowego skryptów** (`~/.verum/script-cache/`,
  zarządzana przez `verum cache`): kluczowana skrótem treści pliku binarnego
  kompilatora, bajtami źródła, domknięciem zależności, flagami kompilacji oraz
  schematem kodu bajtowego.
- **Pamięć podręczna obiektów natywnych AOT** (`target/aot-object-cache/`):
  kluczowana skrótem treści pliku binarnego kompilatora, treścią źródła,
  danymi wejściowymi biblioteki standardowej, celem oraz konfiguracją obniżania;
  pomijana przy scalonych projektach wielomodułowych, LTO oraz emisji IR na żywo.
- **Pamięć podręczna weryfikacji SMT** (`.verum/verify-cache`, oraz
  `target/.verum_cache/closure-hashes/` dla `--closure-cache`): kluczowana
  kanonicznym odciskiem zobowiązania SMT-LIB oraz krotką wersji solwera.
- **Lokalna dla projektu pamięć podręczna stdlib** (`target/.verum-cache/core/`):
  buforuje lokalne metadane biblioteki standardowej podczas budowania ze źródeł
  stdlib; zwykłe kompilacje osadzają prekompilowane archiwum.
- **Pamięć podręczna skrótów lintera** (`target/lint-cache/`): kluczowana
  konfiguracją `LintConfig` i skrótem wersji kompilatora wraz ze ścieżką
  źródłową i bajtami dla każdego pliku.

## Diagnostyka potoku {#pipeline-diagnostics}

Przykładowy format wyjścia polecenia `verum build --timings`:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### Zimny start — część, która nie wynika z Twojego programu {#cold-start-the-part-that-is-not-your-program}

Powyższe czasy poszczególnych faz to koszt *Twojego kodu*. Niezależnie od nich
każde wywołanie ponosi stały koszt udostępnienia biblioteki standardowej:
kompilator dostarcza prekompilowane archiwum kodu bajtowego wraz z metadanymi
sprawdzania typów i indeksem grafu wywołań, które są ładowane, zanim kompilator
spojrzy na Twoje źródło.

Ten dolny próg wyjaśnia, dlaczego czterowierszowy program nie kompiluje się
w czasie odpowiadającym czterem wierszom oraz dlaczego przepustowość
(LOC/sekundę dla dużego modułu) i czas zegarowy małego programu to dwa różne
pomiary. Podawaj oba i mierz je osobno: przepustowość na dużym wejściu, a zimny
start na pustym `main`.

Co przesuwa ten próg, w kolejności ważności:

* **Co nazywa Twój program.** Loader wędruje po grafie wywołań, zaczynając od
  nazw, do których odwołuje się Twój moduł, i dekoduje wyłącznie te wpisy
  archiwum, do których dotrze. Program, który nie dotyka niczego, ładuje garść
  wpisów; program konstruujący `List` ładuje więcej; `mount core.*` ładuje
  bardzo dużo (zobacz [moduły](/pl/docs/language/modules)).
* **Indeks grafu wywołań jest wyliczany z góry** w czasie budowania i czytany
  jako bajty, więc nie jest przebudowywany przy każdym wywołaniu.
* **Metadane sprawdzania typów są dekodowane przy pierwszym użyciu**, a nie
  dla każdego pliku z osobna.

Jeśli diagnozujesz wolną kompilację, rozdziel te dwa czynniki przed
optymalizacją: skompiluj puste `main`, aby zobaczyć dolny próg, a następnie swój
właściwy moduł. Jeśli czas pustego programu stanowi większość całości,
rozwiązanie nie leży w Twoim kodzie.

### Ślady diagnostyczne w razie awarii {#breadcrumbs-on-failure}

Każda faza odkłada ślad diagnostyczny RAII (`verum_error::breadcrumb`), dzięki
czemu jeśli potok wpadnie w panikę lub ulegnie awarii z powodu sygnału
krytycznego, wygenerowany raport w `~/.verum/crashes/` wskazuje ostatnią
działającą fazę oraz jej kontekst (kompilowany plik, nazwę modułu itd.).
Zobacz **[Narzędzia → Diagnostyka awarii](/pl/docs/tooling/diagnostics)**,
aby poznać układ raportu i przepływ pracy z `verum diagnose`.

## Zobacz także {#see-also}

- **[Potok weryfikacji](/pl/docs/architecture/verification-pipeline)**
  — szczegóły wewnętrzne SMT w Fazie 3a / Fazie 4.
- **[Kompilacja przyrostowa](/pl/docs/architecture/incremental-compilation)**
  — odciski palców (fingerprinting), strategia buforowania, wydajność.
- **[Środowisko wykonawcze (θ+)](/pl/docs/architecture/execution-environment)**
  — jak pamięć / uprawnienia / odzyskiwanie / współbieżność łączą się w czasie
  wykonania.
- **[Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)** — wynik Fazy 5.
- **[Poziomy uruchomieniowe](/pl/docs/architecture/runtime-tiers)** — model
  Poziomu 0 / Poziomu 1, do którego wykonuje Faza 7.
- **[Generowanie kodu](/pl/docs/architecture/codegen)** — szczegóły LLVM / MLIR
  stojące za trybem AOT Fazy 7.
