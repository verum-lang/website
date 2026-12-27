---
sidebar_position: 1
title: "Przegląd architektury"
description: "Warstwowa architektura kompilatora Verum — podejście VBC-first, trasowanie SMT według możliwości oraz rozróżnienie dwóch znaczeń pojęcia «poziomu»."
locale: "pl"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/pl/docs/architecture/overview"
---

# Przegląd architektury {#architecture-overview}

Verum jest kompilatorem typu **VBC-first**: każdy program obniżany
jest do kodu bajtowego Verum (VBC), a VBC wykonuje się na **dwóch
produkcyjnych poziomach wykonania** — w **interpreterze VBC Poziomu 0**
albo jako **natywny kod LLVM AOT Poziomu 1**. Towarzysząca ścieżka
**MLIR AOT** kompiluje z wyprzedzeniem jądra `@device(gpu)` do
binariów GPU osadzanych w wynikowym pliku wykonywalnym.
Eksperymentalne punkty wejścia JIT (`execute_llvm_jit` oraz
`run_mlir_jit` w `verum_compiler::pipeline`, bramkowane przez
`CompilationMode::Jit` i `CompilationMode::MlirJit`) istnieją na
potrzeby interaktywnego programowania i przeładowywania na gorąco,
lecz JIT nie jest produkcyjnym poziomem wykonania.

**„Poziom” (tier) oznacza w tej bazie kodu dwie różne rzeczy, a ich
mylenie jest najczęstszym błędem podczas lektury tej strony.**
Poziomy wykonania to Poziom 0 (interpreter VBC) oraz Poziom 1
(natywny kompilator LLVM AOT). Poziomy CBGR (referencji
generacyjnych opartych na uprawnieniach) to trzy rodzaje referencji —
`&T` (sprawdzana w czasie wykonania), `&checked T` oraz `&unsafe T`
(zerowy narzut sprawdzania dereferencji w AOT) — i to właśnie je
nazywa `CbgrTier::Tier0/1/2` w `verum_vbc`. Kompilator stanowi
43-elementową przestrzeń roboczą Rust zorganizowaną w pięć warstw
oraz cienką Warstwę 1.5 ze wspólnymi definicjami typów protokołów,
która przerywa cykliczną zależność między systemem typów a warstwą
SMT.

## Szybki start {#quick-start}

Uruchom krótki, samodzielny program przechodzący przez cały stos kompilatora — lekser, parser, sprawdzanie typów uściślających, sprawdzanie zapożyczeń CBGR oraz wykonanie w VBC:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## Ścieżki lektury {#reading-paths}

W zależności od celu wizyty:

- **Chcesz tylko używać Verum?** Pomiń tę sekcję. Przejdź do
  [przeglądu języka](/pl/docs/language/overview).
- **Ciekawią Cię mechanizmy wewnętrzne?** Przeczytaj tę stronę,
  następnie [potok kompilacji](/pl/docs/architecture/compilation-pipeline),
  a potem [kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode).
- **Współtworzysz kompilator?** Przeczytaj tę stronę, następnie
  [mapę pakietów](/pl/docs/architecture/crate-map), a potem
  dokumentację pakietu, którego obszar modyfikujesz.
- **Debugujesz błąd kompilatora?** Znajdź prawdopodobny pakiet na
  [mapie pakietów](/pl/docs/architecture/crate-map) i prześledź jego
  kolumnę `Key files`.
- **Piszesz narzędzie (fuzzer, linter, translator)?** Przeczytaj
  [kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode) — VBC jest
  stabilną reprezentacją pośrednią.

## Szerszy obraz {#the-big-picture}

```mermaid
flowchart TD
    SRC[["Źródło (.vr)"]]

    subgraph L0["Warstwa 0 — Fundament"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["Warstwa 1 — Parsowanie"]
        L1A["Ścieżka kompilacji: verum_lexer (natywny skaner) → verum_fast_parser → verum_ast"]
        L1B["Ścieżka IDE: verum_parser · verum_syntax (bezstratne drzewo czerwono-zielone)"]
    end

    subgraph L15["Warstwa 1.5 — Wspólne typy protokołów"]
        L15A["verum_protocol_types<br/>wspólne definicje typów (bez logiki)"]
    end

    subgraph L2["Warstwa 2 — System typów + weryfikacja"]
        L2A["verum_types<br/>infer · unify · refinement · cubical"]
        L2B["verum_cbgr<br/>zestaw analiz referencji (escape · NLL · Polonius · …)"]
        L2C["verum_smt<br/>warstwa SMT trasowana według możliwości"]
        L2D["verum_verification<br/>VCGen · Hoare · taktyki"]
        L2E["verum_modules<br/>resolver · spójność · równoległy loader"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>przenośne weryfikatory verum-native/1 · zaufane jądro LCF"]
        L2G["verum_core<br/>typowana reprezentacja pośrednia potoku"]
    end

    subgraph L3["Warstwa 3 — Wykonanie (VBC-first)"]
        L3A["verum_vbc<br/>kod bajtowy · interpreter Poziomu 0 · codegen"]
        L3B["verum_codegen<br/>LLVM AOT Poziomu 1 (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["Warstwa 4 — Orkiestracja i narzędzia"]
        L4A["verum_compiler<br/>potok · derywacje · higiena"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>przestrzeń robocza Verum Studio · narzędzia agentowe"]
        L4D["verum_stdlib_precompiler<br/>archiwum stdlib budowane w czasie kompilacji"]
    end

    OUT[["Plik wykonywalny / wynik interpretowany"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "typowany IR" --> L3
    L3 --> L4 --> OUT
```

## Najważniejsze pakiety w skrócie {#key-crates-at-a-glance}

| Pakiet | Rola |
|--------|------|
| `verum_common`         | Prymitywy typów semantycznych (`List`, `Text`, `Map`, …) i współdzielone stałe układu pamięci. |
| `verum_fast_parser`    | Główny parser zstępujący rekurencyjnie — bezpośrednio do AST na ścieżce kompilacji. |
| `verum_ast`            | Definicje węzłów AST i rejestr meta-funkcji. |
| `verum_syntax`         | Bezstratne drzewo czerwono-zielone dla formatera i IDE (poza ścieżką kompilacji). |
| `verum_protocol_types` | Współdzielone definicje typów protokołów / GAT / predykatów CBGR (bez logiki). |
| `verum_types`          | Wnioskowanie, unifikacja, typy uściślające, typy kubiczne, zależne, wyczerpywalność, własności obliczeniowe. |
| `verum_cbgr`           | Zestaw analiz poziomów referencji (analiza ucieczki (escape analysis), NLL, Polonius, points-to, SMT-alias, …). |
| `verum_smt`            | Warstwa SMT trasowana według możliwości — egzekutor portfelowy z krzyżową walidacją między adapterami solwerów. |
| `verum_verification`   | Logika Hoare’a, VCGen, ewaluator taktyk, weryfikator zależny, odtwarzanie certyfikatów. |
| `verum_proof`          | Samodzielne, przenośne weryfikatory certyfikatów `verum-native/1` oparte na `#![forbid(unsafe_code)]` z podwójnym sprawdzaniem podstawień i NbE. |
| `verum_kernel`         | Zaufane jądro dowodzenia w stylu LCF opakowujące `verum_proof`, wraz z meta-weryfikatorem, aksjomatami i eksporterami dowodów. |
| `verum_source_proof`   | Pozaprocesowa elaboracja dowodów źródłowych i ograniczony worker odtwarzania (`verum-source-replay`). |
| `verum_core`           | Typowana reprezentacja pośrednia potoku — stabilny kontrakt między AST a jądrem. |
| `verum_modules`        | Rozwiązywanie modułów, spójność, równoległy loader, resolver pakietów cog. |
| `verum_vbc`            | Kod bajtowy, interpreter (Poziom 0), generacja kodu VBC, monomorfizacja, format archiwum. |
| `verum_codegen`        | Backendy LLVM AOT (CPU, Poziom 1) + MLIR AOT (GPU). |
| `verum_compiler`       | Orkiestracja faz, derywacje, higiena, wbudowana stdlib, kompilator przyrostowy. |
| `verum_lsp`            | Serwer LSP 3.17. |
| `verum_dap`            | Serwer Debug Adapter Protocol. |
| `verum_workbench`      | Host Verum Studio, współdzielona analiza projektu i recenzowane operacje agentowe. |
| `verum_cli`            | Interfejs wiersza poleceń (binarka `verum`). |

Tabela wyróżnia główne komponenty. Do pakietów pomocniczych należą:

- `verum_lexer`, `verum_ast_derive` oraz `verum_stdlib_precompiler`;
- `verum_error` i `verum_diagnostics` — typy błędów i diagnostyki;
- `verum_parser` — bezstratny, przyrostowy parser IDE używany przez
  `verum_lsp`, `vtest` i testy integracyjne (poza ścieżką kompilacji,
  która przechodzi bezpośrednio przez `verum_fast_parser`);
- `verum_test_support`, `verum_integration_tests`;
- siedem wbudowanych pakietów wiązań LLVM / MLIR w `crates/llvm/`
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`,
  `verum_tblgen`) — projekt nie korzysta z `inkwell` ani `melior`;
- dwa wewnętrzne pakiety wiązań solwerów SMT (`cvc5-sys`, `z3-src`)
  ukryte za `verum_smt`;
- pięć pakietów uruchomieniowych w `vcs/`: `vtest`, `vbench`,
  `verum_vfuzz` (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

Zobacz **[mapę pakietów](/pl/docs/architecture/crate-map)**, aby przejrzeć
kompletną mapę pakietów przestrzeni roboczej wraz z kluczowymi plikami
i punktami wejścia.

## Podsumowanie potoku {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · stdlib"]
    P1["1 · parsowanie (verum_fast_parser)"]
    P2["2 · rejestr meta"]
    P3["3 · rozwijanie"]
    P3A["3a · kontrakty (SMT)"]
    P4["4 · semantyka + CBGR"]
    P4A["4a · autodiff"]
    P4B["4b · konteksty"]
    P5["5 · generacja kodu VBC"]
    P6["6 · monomorfizacja"]
    P7["7 · wykonanie<br/>interp Poziomu 0 · AOT Poziomu 1"]
    P75["7.5 · linkowanie (tylko AOT)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR **nie** znajduje się w głównym potoku — istnieje wyłącznie na
potrzeby weryfikatora SMT oraz zaawansowanych przebiegów optymalizacji.
Pełny opis faz: **[potok kompilacji](/pl/docs/architecture/compilation-pipeline)**.

## Dojrzałość możliwości {#capability-maturity}

### Produkcyjne {#production}

- Dwukierunkowe wnioskowanie typów z zawężaniem wrażliwym na
  przepływ danych.
- Typy uściślające z rozstrzyganiem SMT. `@verify(...)` akceptuje 27
  zapisów rzutowanych na trzy poziomy — `runtime`, `static` oraz
  `proof`. Warianty `formal`, `thorough`, `certified`, `fast`,
  `synthesize`, `complexity_typed` oraz trzy warianty `coherent_*`
  zapadają się do poziomu `proof`; wskazywana przez nie dokładniejsza
  strategia jest rozdzielana niżej przez `VerifyStrategy`, a nie przez
  sam poziom (`verum_verification::level`,
  `VerificationLevel::from_annotation`).
- Typy zależne — Π, Σ, typy ścieżek, univalencja obliczeniowa.
- Normalizator kubiczny z prymitywami HoTT i typami HIT.
- Warstwa SMT trasowana według możliwości, która klasyfikuje
  zobowiązania na podstawie sygnatury teorii i dobiera najlepszy
  adapter solwera; zobowiązania oznaczone jako wysokiej pewności mogą
  być krzyżowo walidowane przez równoległe uruchamianie wielu adapterów.
- Kod bajtowy VBC z interpreterem Poziomu 0 opartym na tablicy
  dyspozycji.
- Generacja kodu LLVM AOT Poziomu 1 z obniżaniem CBGR świadomym
  poziomu (`Ref` / `RefChecked` / `RefUnsafe`) oraz bezpośrednimi
  modułami wewnętrznymi LLVM IR / `.ll` bez żadnych warstw pośrednich
  C/C++ pisanych w projekcie.
- Bezpieczeństwo pamięci CBGR — wielomodułowy zestaw analiz (analiza
  ucieczki, NLL, Polonius, points-to, SMT-alias, własność, czas życia,
  współbieżność, …) zasilający decyzje o poziomach poszczególnych
  referencji.
- System modułów: siedem poziomów widoczności — `public`,
  `public(cog)`, `public(super)`, `public(in path)`, `internal`,
  `protected` oraz domyślna prywatność (`verum_ast::decl::Visibility`) —
  wraz ze spójnością (sieroty + nakładanie + specjalizacja),
  rangowaniem strategii przerywania cykli i równoległym ładowaniem.
- Strukturalna współbieżność: `async`, `await`, `spawn`, `nursery`,
  egzekutor z kradzieżą pracy (work-stealing).
- Typy zasobowe zliczane przez kompilator: `type affine T` (co
  najwyżej raz) oraz `type linear T` (dokładnie raz). Zobowiązanie
  dokładnie jednokrotnego użycia jest sprawdzane przy każdym `return`
  oraz na końcu ciała funkcji; własne parametry funkcji są wyłączone,
  ponieważ parametr trafia przez przeniesienie, a koniec jego zakresu
  jest miejscem jego zniszczenia.
- Osłabianie uprawnień (capability attenuation) jako typy:
  `T with [Read, Write]` można przekazać tam, gdzie wymagane jest
  `T with [Read]`, ale nie odwrotnie (`error<E411>`). Nieograniczone `T`
  spełnia dowolne ograniczenie — nie deklaruje żadnego ograniczenia,
  więc samo jego przekazanie jest osłabieniem. Warto zauważyć, że słowo
  „capability” oznacza tu co innego niż w „capability-routed SMT”, gdzie
  odnosi się do trasowania teorii solwerów SMT.
- Serwer LSP 3.17, serwer debugowania DAP, przestrzeń robocza Verum
  Studio, REPL.
- CLI obejmujące cały cykl życia projektu (build, run, test, check,
  lint, fmt, audit, bench, doc, doctor, publish, …).

### Zweryfikowane {#validated}

- Ścieżka MLIR GPU AOT (`verum.tensor` → `linalg` → `gpu` → PTX /
  HSACO / SPIR-V / Metal) wyzwalana przez `@device(gpu)`.
- Archiwa VBC niosące dowody z odtwarzaniem podwójnego sprawdzania
  podstawień + NbE `verum-native/1` (`verum_proof`). `verum export`
  obsługuje `typed-ir` oraz `owl2-fs` i odmawia eksportu twierdzeń do
  zewnętrznych asystentów dowodzenia w trybie fail-closed (kod wyjścia
  `106`), podczas gdy `verum audit --kernel-soundness` oraz
  `--external-prover-replay` eksportują abstrakcyjny 38-regułowy katalog
  schematów poprawności jądra dla Lean, Coq, Isabelle (fragment
  strukturalny) oraz Agda (inwentarz).
- Generowanie różniczkowania automatycznego (VJP) dla funkcji
  `@differentiable`.
- Typy koinduktywne z analizą produktywności.

### Eksperymentalne {#experimental}

- Eksperymentalne tryby wykonania JIT (`CompilationMode::Jit` przez
  `ExecutionEngine` LLVM oraz `CompilationMode::MlirJit` przez
  `ExecutionEngine` MLIR) dla interaktywnych przepływów pracy
  typu hot-reload — nie są produkcyjnymi poziomami wykonania.
- Ścieżka CPU przez MLIR (LLVM pozostaje produkcyjnym backendem CPU).
- Zaawansowana refleksja uściśleń z podpowiedziami instancjacji
  kwantyfikatorów.
- Rozszerzenia logiki separacji w `verum_verification`.

## Niezmienniki systemu {#invariants-of-the-system}

Te niezmienniki obowiązują w każdej ścieżce kodu i w każdej fazie.
Jeśli natrafisz na wyjątek, niemal na pewno jest to błąd:

### 1. VBC jest jedyną reprezentacją pośrednią {#1-vbc-is-the-single-intermediate}

Każdy program źródłowy kompiluje się do VBC. Ani interpreter Poziomu 0,
ani backend LLVM AOT Poziomu 1 nie konsumuje bezpośrednio surowego AST
w celu wykonania programu. Omijanie VBC rozbiłoby semantykę między
poziomami i jest zabronionym kierunkiem projektowym.

### 2. Weryfikacja jest monotoniczna w górę drabiny {#2-verification-is-monotone-up-the-ladder}

Jeśli funkcja przechodzi `@verify(proof)`, przechodzi każdy luźniejszy
poziom (`static`, `runtime`). Podniesienie poziomu nigdy nie czyni
funkcji nagle poprawną — jedynie niepoprawną — dzięki czemu wywołujący
mogą polegać na silniejszych gwarancjach swoich wywoływanych funkcji.

Jest to własność projektowa, a nie ponowne sprawdzenie w czasie
wykonania. `VerificationLevel` (`Runtime`, `Static`, `Proof`) nie
derywuje `Ord` i nic w potoku nie uruchamia ponownie funkcji na
luźniejszym poziomie, aby potwierdzić implikację. Własność ta zachodzi,
ponieważ poziomy są zagnieżdżone z samej konstrukcji — luźniejsze
analizy stanowią ściśle słabsze zobowiązania nad tymi samymi warunkami
weryfikacyjnymi — a każdy przebieg weryfikacji zachowuje tę
monotoniczność.

### 3. Obniżenia CBGR są jawne {#3-cbgr-demotions-are-explicit}

Kompilator może po cichu **awansować** `&T` do `&checked T`, gdy
analiza ucieczki (escape analysis) zakończy się sukcesem. Nigdy nie
może **zdegradować** po cichu — `&unsafe T` poziomu 2 zawsze wymaga
bloku `unsafe` na poziomie kodu źródłowego.

Kompilacja `fn read(r: &unsafe Cell) -> Int { r.n }` i wywołanie jej
jako `read(&unsafe c)` poza blokiem `unsafe` zostaje odrzucone:

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. Konteksty propagują się; nigdy nie są niejawnie obecne {#4-contexts-propagate-they-are-never-ambient}

Klauzula `using [...]` funkcji jest rozstrzygająca. Wywoływana
funkcja nie może pozyskać kontekstu, którego nie dostarczył
wywołujący. Uruchomione zadanie potomne domyślnie dziedziczy stos
kontekstów rodzica, podczas gdy jawne przekazanie
(`spawn using [...]`) odrzuca całą resztę.

### 5. Brak ukrytej alokacji {#5-no-hidden-allocation}

Używaj `Heap.new(value)` dla wyłącznego właściciela oraz
`Shared.new(value)` dla właściciela z zliczaniem referencji. Kolekcje
mogą rezerwować pamięć przez `with_capacity(n)`. Pule aren (arena pools)
udostępniają własne API alokacji.

### 6. Wyczerpywalność jest sprawdzana tam, gdzie jest rozstrzygalna {#6-exhaustiveness-is-checked-where-it-can-be-decided}

Wyrażenie `match` po typie wariantowym lub `Bool`, bez strażnika
(guard) na żadnym ramieniu, musi pokrywać każdy przypadek; brakujący
przypadek daje `error<E0601>`, a nie panikę w czasie wykonania.
Wzorce aktywne są nieprzezroczyste — wymagana jest klauzula ogólna
`_ => …`, gdy są jedynymi alternatywami.

Co celowo nie jest sprawdzane pod kątem wyczerpywalności:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // zaakceptowane — ramię ma strażnika,
}                            // a Shade.Blue nie jest w ogóle pokryte

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // zaakceptowane — Int nie ma skończonego
}                            // zbioru konstruktorów do wyczerpania
```

Strażnik sprawia, że statyczne pokrycie jest nieprecyzyjne
(sprawdzacz nie może w ogólności rozstrzygnąć, czy `Red if n > 0`
pokrywa `Red`), a `Int`, `Float` oraz `Text` nie mają skończonego
zbioru konstruktorów do wyliczenia. Sprawdzanie wyczerpywalności
dotyczy konkretnie dopasowań bez strażników nad skończonymi typami
sumarycznymi i `Bool`.

### 7. Własności obliczeniowe i konteksty są widoczne w typie {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum rozdziela dwa ortogonalne mechanizmy i ujawnia oba w każdej
sygnaturze funkcji:

- **System kontekstów (wstrzykiwanie zależności w czasie wykonania)** —
  deklarowany za pomocą `context`, instalowany przez `provide` i
  żądany poprzez `using [Logger, Database, ...]`. Konteksty
  biblioteki standardowej w `core/context/standard.vr` (`Logger`,
  `Database`, `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`,
  `FileSystem`, wraz z ponownie eksportowanym `Random` z
  `core/context/random.vr`) oraz konteksty definiowane przez
  użytkownika nigdy nie są niejawnie obecne; miejsce wywołania widzi
  w sygnaturze każdą wymaganą zależność czasu wykonania.
- **Własności obliczeniowe (śledzenie efektów ubocznych w czasie kompilacji)** —
  `Pure`, `IO`, `Async`, `Fallible` i `Mutates` są śledzone w czasie
  kompilacji z zerowym narzutem w czasie wykonania
  (`verum_types/src/computational_properties.rs`) oraz uwidaczniane w
  sygnaturach takich jak `async fn` i `throws(E)`.

Wbudowane prymitywy, takie jak `print`, `assert` i `panic`, nie
wymagają klauzuli `using [...]`, podczas gdy konteksty użytkownika i
biblioteki standardowej zawsze jej wymagają.

### 8. Zobowiązanie zasobowe jest zliczane, nie sugerowane {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T` oznacza co najwyżej raz, a `type linear T` oznacza
dokładnie raz — oba są egzekwowane przez kompilator, a nie przez
linter. Porzucenie wartości `linear` — osiągnięcie końca funkcji lub
`return` przy jednoczesnym posiadaniu takiej wartości — powoduje błąd
`error<E303>: linear value '...' must be consumed exactly once`. Własne
parametry funkcji są wyłączone: parametr przybywa przez przeniesienie
i koniec jego zakresu jest miejscem jego zniszczenia, co umożliwia
kanonicznych konsumentów w rodzaju `fn close(h: Handle) { }`.

Skonsumowanie wartości w każdym ramieniu `match` jest akceptowane,
ponieważ wykonuje się dokładnie jedno ramię; skonsumowanie jej w
jednym ramieniu i ponowne użycie po `match` jest odrzucane.

### 9. Uprawnienie można oddać, nigdy nie można go nabyć {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]` można przekazać tam, gdzie wymagane jest
`T with [Read]`. Sytuacja odwrotna daje `error<E411>`, wskazując,
co wartość niesie i czego wymagano. Nieograniczone `T` spełnia
dowolne ograniczenie — nie deklaruje żadnego ograniczenia, tj. ma
pełne prawa, więc samo jego przekazanie stanowi osłabienie.

Uprawnienie ogranicza to, co można zrobić z wartością; nie zmienia
tego, czym wartość jest, więc ograniczony rekord nadal pozostaje
rekordem, a jego pola są nadal osiągalne — `fn narrow(s: Store with [Read]) -> Int { s.n }`
kompiluje się, a wywołujący przekazujący albo `Store with [Read, Write]`,
albo nieograniczone `Store` spełniają ten wymóg bez problemu.

## Przepływ danych między warstwami {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC["źródło .vr"]
    RG["Drzewo czerwono-zielone<br/>składnia bezstratna (verum_parser · verum_syntax)"]
    AST["Abstrakcyjne drzewo składniowe<br/>(verum_lexer · verum_fast_parser)"]
    NR["AST z rozwiązanymi nazwami"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["Rozwinięty AST"]
    VBC["Moduły VBC"]
    OUT["Plik wykonywalny / archiwum .cog"]
    LSP[["verum_lsp · zmiana nazwy · formatowanie ·<br/>edycje strukturalne"]]
    CBGR[["Analiza CBGR<br/>(równoległa)"]]
    MONO[["monomorfizacja<br/>(równoległa)"]]
    T0[["Poziom 0: interpreter VBC"]]
    T1[["Poziom 1 AOT: LLVM IR → natywny · MLIR → GPU"]]

    SRC -- "parsowanie bezpośrednio do AST (ścieżka kompilacji)" --> AST
    SRC -. "bezstratne parsowanie przyrostowe (ścieżka IDE)" .-> RG
    RG -.-> LSP
    AST -- "rozwiązywanie + moduły" --> NR
    NR -- "wnioskowanie typów" --> TA
    TA -.-> CBGR
    TA -- "uściślenia + SMT" --> VA
    VA -- "rozwijanie makr<br/>+ higiena" --> EA
    EA -.-> MONO
    EA -- "obniżanie do VBC" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

Ścieżka kompilacji parsuje źródło `.vr` bezpośrednio do AST za pomocą
`verum_lexer` i `verum_fast_parser` bez alokacji drzewa
czerwono-zielonego. Bezstratne drzewo czerwono-zielone (`verum_parser` /
`verum_syntax`) działa na oddzielnej gałęzi IDE przeznaczonej dla
`verum_lsp`, formatowania i przyrostowych operacji edytora. Przerywane
strzałki wewnątrz potoku kompilacji oznaczają przebiegi równoległe,
które zasilają obniżanie kodu.

## Kluczowe decyzje projektowe (i ich uzasadnienie) {#key-design-decisions-and-why}

### Dlaczego VBC jako stabilny IR? {#why-vbc-as-the-stable-ir}

Stabilny kod bajtowy zapewnia:
- **Pojedyncze obniżanie** ze źródła do wykonania; brak rozwidlenia
  między ścieżką interpretowaną a kompilowaną.
- **Powierzchnię narzędziową** dla inspektorów, deasemblerów, fuzzerów
  oraz pamięci podręcznych między pakietami cog.
- **Dystrybucję z dowodami** — pakiety cog dostarczane są jako
  archiwa `.cog` zawierające VBC oraz opcjonalne certyfikaty dowodów;
  walidatory mogą je ponownie sprawdzić bez ponownego parsowania
  źródeł Verum.

### Dlaczego SMT trasowane według możliwości? {#why-capability-routed-smt}

Różne implementacje solwerów mają różne mocne strony — jedne są
silniejsze w arytmetyce liniowej i fragmentach bezkwantyfikatorowych,
inne w napisach, wektorach bitowych z interpretacją, znajdowaniu
modeli skończonych czy konkretnych kombinacjach teorii. Router
możliwości klasyfikuje każde zobowiązanie na podstawie jego sygnatury
teorii i kieruje je do najlepiej dopasowanego adaptera. Egzekutor
portfelowy może także walidować krzyżowo, uruchamiając równolegle
wiele adapterów dla zobowiązań wysokiej pewności. Interfejs jest
niezależny od solwera, więc adaptery można wymieniać bez naruszania
potoku weryfikacji.

### Dlaczego trzy poziomy CBGR? {#why-three-cbgr-tiers}

Pojedynczy poziom wymusza kompromis: albo płacić za sprawdzenie przy
każdej dereferencji wszędzie, albo przerzucić ręczne bezpieczeństwo
czasu życia na surowe wskaźniki. Trzy poziomy pozwalają kompilatorowi
automatycznie awansować tam, gdzie analiza ucieczki (escape analysis)
dowodzi bezpieczeństwa, zachowywać domyślnie sprawdzanie generacyjne
w czasie wykonania tam, gdzie referencje uciekają, i ponosić koszt
bezpieczeństwa wyłącznie tam, gdzie jest to potrzebne.

### Dlaczego zunifikowany orkiestrator faz `verum_compiler`? {#why-unified-verumcompiler-phase-orchestrator}

Fazy mają nietrywialne zależności — CBGR potrzebuje typów, lecz także
typów zawężonych ze strażników; rozwijanie makr może wytworzyć nowe
typy, które restartują wnioskowanie. Pojedynczy orkiestrator z
deklaratywnym grafem DAG faz jest łatwiejszy do zrozumienia niż
implementacje faz rozproszone po poszczególnych pakietach.

## Dokumenty w tej sekcji {#documents-in-this-section}

- **[Potok kompilacji](/pl/docs/architecture/compilation-pipeline)**
  — fazy od 0 do 7.5 w szczegółach.
- **[Kod bajtowy VBC](/pl/docs/architecture/vbc-bytecode)** — mapa
  kodów operacji, format modułu, interpreter.
- **[Poziomy środowiska uruchomieniowego](/pl/docs/architecture/runtime-tiers)**
  — interpreter Poziomu 0 vs AOT Poziomu 1, dwuścieżkowe GPU,
  planista asynchroniczny.
- **[Mechanizmy wewnętrzne CBGR](/pl/docs/architecture/cbgr-internals)**
  — układ nagłówka, bity uprawnień, kody operacji poziomów VBC,
  dialekt MLIR.
- **[Generacja kodu](/pl/docs/architecture/codegen)** — backendy LLVM
  AOT (CPU) oraz MLIR AOT (GPU).
- **[Kontrakty funkcji wewnętrznych i ABI](/pl/docs/architecture/intrinsic-and-abi-contracts)**
  — autorytet dyspozycji funkcji wewnętrznych VBC, obniżanie bez
  warstwy pośredniej w C, kontrakty zwracanych referencji oraz buforów
  bajtowych FFI.
- **[Architektura pierścieniowa stdlib](/pl/docs/architecture/stdlib-ring-architecture)**
  — warstwowe pierścienie biblioteki standardowej `core/` i granice
  zależności.
- **[Architektura bez libc](/pl/docs/architecture/no-libc-architecture)**
  — granice systemów operacyjnych dla AOT Poziomu 1 i reguły audytu
  linkowania.
- **[Zaufane jądro](/pl/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel` oraz granice TCB.
- **[Integracja SMT](/pl/docs/architecture/smt-integration)** — sposób
  podłączania adapterów solwerów.
- **[Potok weryfikacji](/pl/docs/architecture/verification-pipeline)**
  — mechanizmy wewnętrzne solwera w Fazie 3a i Fazie 4.
- **[Kompilacja przyrostowa](/pl/docs/architecture/incremental-compilation)**
  — wyliczanie odcisków palców i strategia pamięci podręcznej.
- **[Środowisko wykonania (θ+)](/pl/docs/architecture/execution-environment)**
  — zunifikowana dla zadania pamięć / uprawnienia / odzyskiwanie /
  współbieżność.
- **[Mapa pakietów](/pl/docs/architecture/crate-map)** — wszystkie 43
  pakiety przestrzeni roboczej z kluczowymi plikami i kolejnością
  budowania.
