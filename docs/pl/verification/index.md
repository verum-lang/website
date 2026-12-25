---
sidebar_position: 0
title: Weryfikacja
slug: "/pl/docs/category/verification"
description: "Dokumentacja Verum: Weryfikacja."
locale: "pl"
canonicalId: "verification/index"
canonicalSha256: "47b7731735646eeb"
---

# Weryfikacja w Verum {#verification-in-verum}

Verum łączy programy wykonywalne, kontrakty oraz jawne dowody. Interfejs
weryfikacji musi czynić każdy wynik możliwym do inspekcji: sprawdzane
twierdzenie, jego założenia, mechanizm rozstrzygający oraz wszelkie
niedokończone prace. Różne ścieżki dostarczają różnych rodzajów
świadectw. Zacznij od [granic zaufania jądra](../architecture/trusted-kernel.md),
gdy wynik ma autoryzować decyzje innego systemu.

Ta strona jest **głębokim architektonicznym punktem wejścia**. Wyjaśnia,
*jaki problem rozwiązuje weryfikacja w Verum*, *jak kompilator koduje
ten problem* oraz *gdzie w potoku znajduje się każda funkcja*. Kolejne
podsekcje stanowią zbliżenia poszczególnych warstw; przeczytaj najpierw
tę stronę, a potem przejdź do warstwy, której potrzebujesz.

:::note{title="Kto powinien przeczytać tę stronę"}
Każdy, kto projektuje dowody, rozszerza solver, pisze aksjomat ramowy
lub audytuje zaufaną bazę obliczeniową (TCB). Jeśli chcesz jedynie
dodać klauzulę `requires`/`ensures` i przejść dalej, zacznij zamiast
tego od [Kontraktów](./contracts.md).
:::

---

## 1. Główna teza {#1-the-core-thesis}

Celem projektowym jest język, w którym kontrakty programu, implementacja
oraz zobowiązania dowodowe pozostają połączone przez cały proces
kompilacji. Typy uściślające wyrażają dopuszczalne wartości, deklaracje
twierdzeń wyrażają twierdzenia formalne, a strategie weryfikacji
wybierają sposób badania tych twierdzeń.

To połączenie wiąże się z kilkoma niezależnymi zobowiązaniami: wiernym
przetłumaczeniem twierdzenia źródłowego, uzyskaniem poprawnego
wyprowadzenia, sprawdzeniem jego założeń oraz zachowaniem zachowania w
czasie wykonania podczas kompilacji. Współdzielenie AST albo skrótu
zobowiązania pomaga śledzić te zobowiązania; nie dowodzi jednak
wszystkich z nich.

Verum udostępnia do tej pracy konkretne mechanizmy: minimalny mechanizm
sprawdzania termów dowodowych, integrację z solverami, inwentarze
cytowań ramowych, mechanizmy sprawdzania porównawczego oraz rekordy
atestacji kompilatora. Ich świadectwa powinny się komponować bez
zlewania w jedno. [Profil systemów wiedzy](./knowledge-systems.md)
czyni tę dyscyplinę jawną dla systemu Noesis oraz innych systemów
zarządzania teoriami.

---

## 2. Dwuwarstwowy model dyspozycji {#2-the-two-layer-dispatch-model}

Każde zobowiązanie dowodowe przechodzi przez **dwie niezależne warstwy**.
Pierwsza wybiera, *jakiego rodzaju gwarancji potrzebujesz*; druga
wybiera, *który silnik ją dostarcza*. Mylenie tych warstw jest najczęstszą
przyczyną błędnie kierowanych zgłoszeń defektów — większość problemów
typu „mój dowód jest wolny” albo „mój dowód się nie uruchamia” to
rozbieżność między intencją a silnikiem.

### Warstwa 1 — `VerificationLevel` {#layer-1-verificationlevel}

Trójwartościowe wyliczenie zdefiniowane w `verum_verification::level`:

| Poziom     | Intencja                                                      | Efekt w potoku                                                                     |
|------------|---------------------------------------------------------------|------------------------------------------------------------------------------------|
| `Runtime`  | Sprawdzaj podczas wykonania; dowód nie jest wymagany.         | Kompiluje sprawdzenia uściśleń do strażników bajtkodu. Brak wywołań SMT.           |
| `Static`   | Udowodnij w czasie kompilacji; przerwij budowanie przy błędzie.| Wywołuje SMT; zgłasza niepowodzenia przez potok diagnostyczny.                     |
| `Proof`    | Udowodnij w czasie kompilacji ORAZ wyemituj certyfikat.       | Wywołuje SMT, odtwarza przez zaufane jądro, zapisuje certyfikat na dysku.          |

Wybór poziomu odbywa się na poziomie deklaracji, pliku lub projektu.
Kompilator przyjmuje domyślnie `Static` dla kodu z typami uściślającymi
oraz `Runtime` w pozostałych przypadkach; nadpisania znajdują się w
`verum.toml` (projekt), `@verify(level = …)` (deklaracja) lub `--mode`
(CLI).

### Warstwa 2 — `VerifyStrategy` {#layer-2-verifystrategy}

Wyliczenie trzynastu strategii zdefiniowane w
`verum_smt::verify_strategy`, uporządkowane wzdłuż monotonicznej drabiny
(przy czym `Synthesize` jest ortogonalne):

| Strategia         | Znaczenie operacyjne                                                                               |
|-------------------|----------------------------------------------------------------------------------------------------|
| `Runtime`         | Emisja asercji czasu wykonania; brak rozstrzygania przez solver w czasie kompilacji.               |
| `Static`          | Zachowawcza analiza statyczna (CBGR, przepływ danych, zwijanie stałych, upraszczanie granic); bez SMT. |
| `Fast`            | Pojedynczy solver SMT z krótkim ograniczonym limitem czasu (domyślnie 100 ms).                     |
| `ComplexityTyped` | Weryfikacja w arytmetyce ograniczonej nad warstwami czasu wielomianowego.                          |
| `Formal`          | Portfolio SMT ze zrównoważonym domyślnym limitem czasu (domyślnie 5 s).                            |
| `Proof`           | Jawny blok taktyk `proof { … }` sprawdzany ponownie przez jądro (obsługuje indukcję).              |
| `Thorough`        | `Formal` wraz z obowiązkowymi klauzulami `decreases`, `invariant` oraz `frame`.                    |
| `Reliable`        | `Thorough` wraz z podwójną walidacją krzyżową dwóch solverów wymagającą zgodności co do `unsat`.   |
| `Certified`       | `Reliable` wraz z materializacją certyfikatu, odtwarzaniem w jądrze oraz eksportem.                |
| `CoherentStatic`  | Certyfikowane sprawdzenie artykulacji połączone z symbolicznym twierdzeniem o koherencji działań.  |
| `CoherentRuntime` | Certyfikowane sprawdzenie artykulacji połączone z monitorem koherencji w czasie wykonania.         |
| `Coherent`        | Dwukierunkowa weryfikacja artykulacji i koherencji działań w czasie kompilacji.                    |
| `Synthesize`      | Odwrotne przeszukiwanie / synteza SyGuS ze specyfikacji `ensures` (ortogonalna do drabiny).       |

### Rzutowanie na `VerificationLevel` {#projection-to-verificationlevel}

Na zgrubnej warstwie potoku (`VerificationLevel::from_annotation`)
strategia `runtime` mapuje się na `Runtime`, `static` mapuje się na
`Static`, a wszystkie strategie dowodowe i SMT (`fast`,
`complexity_typed`, `formal`, `proof`, `thorough`, `reliable`,
`certified`, `coherent_static`, `coherent_runtime`, `coherent`,
`synthesize`) rzutują na `Proof`, podczas gdy szczegółowy routing oraz
polityki limitów czasu i walidacji krzyżowej są obsługiwane przez
`VerifyStrategy`. Kompilator odrzuca nieznane nazwy strategii już na
etapie parsowania i walidacji konfiguracji zamiast ignorować je po cichu.

---

## 3. Potok weryfikacji od początku do końca {#3-the-verification-pipeline-end-to-end}

Ścieżka SMT po stronie kompilatora porządkuje zobowiązania IR w poniższe
etapy. Jest ona oddzielna od minimalnego mostu źródłowego `.vproof`.
Wspólny typ danych celu nie przesądza o tym, że każda forma źródłowa
posiada wierne tłumaczenie; zobacz
[granicę między źródłem a celem](./knowledge-systems.md#source-to-goal-boundary).

```mermaid
flowchart LR
    A["Typowany AST"] --> B["Generowanie zobowiązań"]
    B --> C["Tłumaczenie"]
    C --> D["Dyspozycja strategii"]
    D --> E["Rozwiązywanie / dowodzenie"]
    E --> F["Sprawdzenie świadectw<br/>wybrana ścieżka"]
    F --> G["Certyfikat"]
    B -.-> H["Hipotezy<br/>aksjomaty<br/>lematy"]
    H -.-> C
    D -.-> I["Pamięć podręczna"]
    I -.-> D
```

### 3.1 Generowanie zobowiązań {#3-1-obligation-generation}

Przebieg typowanego AST w `verum_types` emituje **zobowiązania dowodowe
na poziomie IR** podczas sprawdzania każdej deklaracji. Źródła:

- **Typy uściślające.** Każdy typ `Int { p }`, `List<T> { p }` lub
  nazwany alias uściślający obniża się do zobowiązania w każdym miejscu
  wiązania: `p` musi zachodzić dla każdego wejścia, każdego przypisania
  oraz przy każdym powrocie.
- **Kontrakty funkcji.** `requires p` staje się hipotezą przy wejściu do
  ciała funkcji; `ensures q` staje się celem przy wyjściu z ciała.
  Klauzule z kwantyfikatorami (`forall i in 0..len(xs)`) rozwijają się
  do formuły kwantyfikowanej uniwersalnie.
- **Specyfikacje pętli.** `invariant p` musi zachodzić przy każdym
  wejściu i wyjściu z ciała pętli; `decreases m` musi maleć w każdej
  iteracji (sprawdzenie ufundowania).
- **Deklaracje twierdzeń.** Ścieżka IR reprezentuje wypowiedziane zdanie
  oraz jego przesłanki jako zobowiązania. Nie oznacza to obsługi w
  minimalnym moście źródłowym: `from_theorem_decl` odrzuca parametry
  generyczne i wartościowe oraz klauzule `requires` zamiast zmieniać
  cel formalny.
- **Kodowanie algebraicznych typów danych.** Typy zerowe i wariantowe
  emitują aksjomaty strukturalne (rozłączność, wyczerpywalność) — zobacz
  [Kodowanie ADT](./adt-encoding.md).

Każde zobowiązanie przenosi do kolejnego etapu swój **zakres źródłowy**
(*source span*), **pochodzenie**
(`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`)
oraz **kontekst hipotez**. Żadne zobowiązanie nigdy nie jest emitowane
bez rzeczywistego zakresu źródłowego — komunikaty diagnostyczne zawsze
wskazują na coś napisanego przez użytkownika.

### 3.2 Tłumaczenie {#3-2-translation}

Moduł `verum_smt::translate` przekształca zobowiązanie IR w formułę
SMT-LIB. Główne zadania:

- **Dobór teorii.** Int / Real / Bool / Bitvector / Array / String /
  Sequence — każdy term wybiera swój natywny sort SMT.
- **Symbole nieinterpretowane.** Funkcja zdefiniowana przez użytkownika,
  która nie kwalifikuje się do refleksji, staje się nieinterpretowanym
  symbolem funkcyjnym; kształty jej argumentów są zachowane, ale jej
  ciało pozostaje ukryte przed solverem.
- **Refleksja uściśleń.** Czysta, jednowyrażeniowa, sparametryzowana
  funkcja, której ciało mieści się w tłumaczonym fragmencie, otrzymuje
  aksjomat definiujący ograniczający jej symbol, dzięki czemu solvery
  mogą rozumować o jej zachowaniu. Zobacz
  [Refleksja uściśleń](./refinement-reflection.md).
- **Kodowanie wariantów.** ADT używają schematu rozłączności i
  wyczerpywalności opisanego w [Kodowaniu ADT](./adt-encoding.md).
  Translator utrzymuje rejestr znaczników wariantów dla każdego typu,
  aby wzorce takie jak `x is Cons(_, _)` stawały się poprawnymi
  aksjomatami.
- **Dobór wyzwalaczy kwantyfikatorów.** Klauzule `forall` / `exists`
  otrzymują wyzwalacze dobrane na podstawie dopasowania kształtów termów;
  ręczne wyzwalacze podane przez `@trigger(pattern)` są respektowane.
- **Kanał oczekujących aksjomatów.** Addytywność długości dla
  konkatenacji, identyczność dla pustych kolekcji, przechodzenie odczytu
  przez zapis tablicy (`arr.update(i, v).at(i) == v`) oraz podobne ogólne
  prawa algebraiczne są emitowane leniwie wyłącznie wtedy, gdy
  zobowiązanie się do nich odwołuje.

### 3.3 Dyspozycja strategii {#3-3-strategy-dispatch}

Router możliwości w `verum_smt::capability_router` klasyfikuje formułę
SMT według tego, **jakich teorii i wzorców kwantyfikatorów dotyka**, a
następnie odpytuje `VerifyStrategy` w celu wyboru backendu:

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

Pełną tabelę zobacz w [Trasowaniu SMT](./smt-routing.md). Router jest
**przezroczysty dla użytkownika** — żądasz strategii, a nie konkretnego
solvera. Podmiana lub rozszerzenie backendów solverowych nie wymaga
żadnych zmian w kodzie użytkownika.

### 3.4 Rozwiązywanie / dowodzenie {#3-4-solve-prove}

Każda strategia przekłada się na konkretne wywołanie solvera:

- `Static` / `Formal`: pojedyncze wywołanie `(check-sat)` z limitem
  czasu.
- `Thorough`: **wyścig portfolio** — równoległe uruchomienie wielu
  workerów solverów, wygrywa pierwszy zwracający `unsat`; przy
  rozbieżności wynik jest logowany jako `Split` i eskalowany.
- `Certified`: portfolio + ekstrakcja termu dowodowego ze zwycięskiego
  backendu + odtworzenie w jądrze + zapis certyfikatu.
- `Synthesize`: synteza funkcji w stylu SyGuS na podstawie klauzuli
  `ensures`; zwraca kandydujące ciało + certyfikat jego poprawności.

Każde wywołanie zapisuje telemetrię (taksonomia teorii, backend, wynik,
czas) w pamięci podręcznej statystyk sesji; zobacz `verum smt-stats`.

### 3.5 Odtwarzanie w jądrze {#3-5-kernel-replay}

Istnieją dwie różne ścieżki certyfikacji.

- Zamknięty plik `.vproof` przenosi term oraz deklarowany typ dla
  minimalnego mechanizmu sprawdzania typów Π/Σ/identycznościowych.
  `verum check-proof` ponownie sprawdza ten sąd.
- `SmtCertificate` przenosi kopertę solvera, backend, znacznik reguły
  oraz skrót zobowiązania. `replay_smt_cert` waliduje te pola i tworzy
  świadka aksjomatu przypisanego solverowi. Wariant
  `replay_smt_cert_with_obligation` sprawdza dodatkowo oczekiwany
  skrót celu konsumującego.

Powiązanie skrótem zapobiega zamianie artefaktów między nazwanymi
zobowiązaniami. Nie dowodzi ono poprawności śladu solvera. Ta ścieżka
SMT zachowuje zaufanie do solvera i tłumaczenia, ponieważ poszczególne
kroki wnioskowania solvera nie są niezależnie rekonstruowane ani
sprawdzane. Ani nazwa strategii `Certified`, ani pomyślny audyt nie
przemianowują tego świadectwa na wyprowadzenie minimalnego termu
dowodowego.

Zaimplementowane sprawdzenia zobacz w
[granicach zaufania jądra](../architecture/trusted-kernel.md), a osobny
rachunek minimalny w [regułach termów dowodowych](./trusted-kernel.md).


---

## 4. Gdzie w stosie znajduje się każda funkcja {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User["Kod użytkownika<br/>kontrakty + dowody"] --> Types["verum_types<br/>emisja zobowiązań"]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router["capability_router<br/>taksonomia teorii"]
    Router --> Adapter1["główny adapter"]
    Router --> Adapter2["zapasowy adapter"]
    Router --> Portfolio["wyścig portfolio"]
    Adapter1 --> Certificate["SmtCertificate"]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel<br/>odtwarzanie koperty SMT"]
    Kernel --> Axiom["CoreTerm::Axiom"]
    Axiom --> Module["eksport modułu"]

    TacticDSL["DSL taktyk<br/>verum_smt::proof_search"] --> Certificate
    Logic["czyste predykaty<br/>refleksja uściśleń"] --> Translate
    Framework["aksjomaty ramowe"] --> Registry["Szerszy rejestr CoreTerm"]
    Cubical["termy kubiczne / HoTT"] --> Registry
```

- **Typy uściślające i predykaty poddane refleksji** → kodowane jako
  aksjomaty w translatorze; niewidoczne dla jądra (ograniczają symbole
  nieinterpretowane, a nie termy rdzeniowe).
- **Deklaracje `theorem`/`lemma`** → elaboracja i generowanie
  zobowiązań. Obsługiwane eksporty termów dowodowych są sprawdzane
  względem deklarowanego typu formalnego; nieobsługiwane eksporty oraz
  zgodność źródła z celem pozostają jawne. Minimalne konwertery AST
  odrzucają twierdzenia sparametryzowane lub zawierające przesłanki,
  kontrakty funkcji i typy uściślające; jawne cele formalne oraz
  zobowiązania SMT kompilatora pozostają odrębnymi interfejsami.
- **`@framework(id, "citation")`** → atrybucja ramowa w szerszym
  rejestrze. Audyt ramowy inwentaryzuje te deklaracje, a nie każdy
  komponent granicy zaufania wykonania lub tłumaczenia.
- **Kubiczność / HoTT** → konstruktory i reguły sprawdzania w szerszej
  infrastrukturze `CoreTerm`. Znajdują się one poza minimalnym rachunkiem
  `.vproof`; zachowanie własności podczas generowania kodu jest osobnym
  zobowiązaniem.
- **Certyfikaty SMT** → opatrzone znacznikiem zaufania; odtwarzanie
  rekonstruuje `CoreTerm::Axiom` z parą backend+reguła jako znacznikiem
  ramy.

---

## 5. Rodzaje zobowiązań, rodzaje dowodów {#5-kinds-of-obligation-kinds-of-proof}

Nie każda gwarancja wygląda tak samo. Verum obsługuje **cztery odrębne
rodziny zobowiązań**, z których każda ma swoją naturalną technikę dowodzenia:

### 5.1 Rachunek zdań pierwszego rzędu {#5-1-first-order-propositional}

`n > 0 && n < 100`, `xs.len() > 0`, `!(a && !a)`. Czysta logika
boolowska / LIA / arytmetyka. Każdy solver sobie z tym radzi; zazwyczaj
poniżej milisekundy.

### 5.2 Typy uściślające + refleksja {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`. Predykat odwołuje się do
funkcji użytkownika (np. `len`). Jeśli funkcja podlega refleksji,
solver rozumuje symbolicznie; w przeciwnym razie staje się nieprzejrzystym
symbolem UF.

### 5.3 Indukcyjne / strukturalne {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`. Wymaga indukcji
po `xs`. Verum oferuje trzy mechanizmy:
- `proof by induction(xs)` — taktyka generuje przypadki i bazę.
- Aksjomaty kwantyfikatorowe z predykatów poddanych refleksji — działają
  dla prostych praw, gdy obsługa kwantyfikatorów solvera współpracuje.
  Refleksja uściśleń nie jest rekurencyjna, więc predykat wywołujący sam
  siebie nie staje się aksjomatem.
- Ręczny dowód strukturalny (łańcuch `have` + taktyka `ind`) dla
  przypadków, których solver nie potrafi domknąć bezpośrednio.

### 5.4 Równościowe / kubiczne {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`, `Path<A>(a, a) = a = a`. Ścieżki
HoTT, uniwaliencja, typy Glue. Nie są rozstrzygane przez SMT; jądro ma
natywne reguły (`Refl`, `HComp`, `Transp`, `Glue`). Zobacz
[Kubiczność i HoTT](./cubical-hott.md).

### 5.5 Warunkowe względem aksjomatów ramowych {#5-5-framework-axiom-conditional}

`Arnold stability proof depends on Lurie higher-topos foundations`.
Aksjomat nie jest sprawdzany — jest **jawnie zaufany** wraz z cytatem.
`verum audit` wypisuje każdy aksjomat ramowy w stożku zależności, więc
granica zaufania jest wyliczalna i audytowalna.

---

## 6. DSL taktyk {#6-the-tactic-dsl}

Blok `proof { … }` jest małym programem, który przyrostowo wytwarza
term jądra. Gramatyka rozpoznaje 22 wbudowane formy taktyk (pełna
referencja w [Dowodach](./proofs.md)):

**Procedury decyzyjne**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `decide`.

**Strukturalne**: `assumption`, `intro`, `split`, `left`, `right`,
`exists`, `witness`, `case`, `induction`.

**Kubiczne / HoTT**: `refl`, `transport`, `path`, `glue`, `hcomp`.

**Kombinatory**: `try`, `first`, `repeat`, `then`, `all`, `fail`,
`orelse`, `;`, `|`.

**Szkieletowe**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `using`, `apply`, `rewrite`.

**Wyjścia awaryjne**: `admit` (przyjmuje cel, oznaczany w certyfikacie),
`sorry` (przyjmuje cel). Użyj `verum audit --proof-honesty` oraz
`verum audit --framework-axioms`, aby wyliczyć przyjęte zobowiązania
oraz zaufane zależności ramowe.

Sam DSL taktyk podlega weryfikacji — taktyki napisane za pomocą
`@tactic meta fn` są metaprogramami etapu 1, które cytują strukturę
celu i emitują wartości `CoreTerm`. Zobacz [DSL taktyk](./tactic-dsl.md),
aby tworzyć własne taktyki.

---

## 7. Warstwowanie aksjomatów ramowych {#7-framework-axiom-stratification}

Rzeczywiste twierdzenia zależą od zewnętrznych ram matematycznych:
dowód z kwantowej teorii pola opiera się na teorii miary; dowód
statystyczny opiera się na aksjomatach Kołmogorowa; wynik z teorii
kategorii może cytować HTT Luriego. Verum czyni tę zależność **jawną i
wyliczalną**:

```verum
@framework("baez_dolan", "Higher-Dimensional Algebra: An Octonionic
Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(...): ...;
```

Uruchomienie `verum audit --framework-axioms` wypisuje każdy aksjomat
ramowy osiągalny z publicznego API modułu wraz z cytatami. Wyjście
`--format json` jest czytelne maszynowo na potrzeby egzekwowania w CI
(np. „PR jest zabroniony, jeśli dodaje nową zależność ramową”).

Jedenaście rodzin ram dostarczanych jest ze stdlib (łącznie 71
aksjomatów): `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`,
`petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis`,
`diakrisis_acts`, `diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`. Zobacz [Aksjomaty ramowe](./framework-axioms.md),
aby zapoznać się z pełnym inwentarzem oraz tworzeniem nowych.

---

## 8. Strategia stopniowej migracji {#8-gradual-migration-strategy}

Realistyczny projekt nie zaczyna jako w pełni zweryfikowany. Gradient
Verum pozwala wspinać się stopniowo:

1. **Prototyp** — brak adnotacji. Wszystko działa na poziomie `Runtime`;
   `check` i `run` działają bez żadnych wywołań SMT.
2. **Dodanie uściśleń** — `Int { > 0 }` dla kluczowego parametru.
   Domyślne ustawienie eskaluje do poziomu `Static` ze strategią
   `Formal`; nieudane dowody pojawiają się jako błędy budowania.
   Próbkowanie przez `@verify(level = Runtime)` pozwala odroczyć
   pojedyncze niepowodzenia.
3. **Dodanie kontraktów** — `requires` / `ensures` w sygnaturach
   funkcji. Zobowiązania dowodowe się rozszerzają; funkcja pomocnicza
   podlega automatycznej refleksji, jeśli jest czysta i
   jednowyrażeniowa. Refleksja jest tania.
4. **Pisanie twierdzeń** — `theorem sort_is_stable { proof by … }`.
   Teraz piszesz już dowody, a nie tylko adnotacje.
5. **Certyfikacja** — `@verify(strategy = Certified)` na
   najważniejszych twierdzeniach. Certyfikaty trafiają do
   `target/proofs/` i są zachowywane w magazynie artefaktów CI.
6. **Odtwarzanie i audyt** — `verum check-proof <file.vproof>` do
   ponownej weryfikacji natywnych certyfikatów przez zaufane jądro oraz
   `verum audit --external-prover-replay` do obsługiwanych sprawdzeń
   schematów w zewnętrznych dowodzarkach. (Uwaga: `verum export`
   obsługuje `typed-ir` i `owl2-fs`; cele eksportu do obcych plików
   dowodowych są odrzucane, o ile nie jest dostępne dokładne tłumaczenie
   zachowujące twierdzenie).

Pełny zestaw poleceń zobacz w [Przebiegu pracy CLI](./cli-workflow.md);
zobacz [Korpusy dowodowe](./proof-corpora.md), aby dowiedzieć się, jak w
Verum organizowane są korpusy na dużą skalę.

---

## 9. Czego weryfikacja NIE robi {#9-what-verification-does-not-do}

Uczciwość jest częścią projektu. Kompilator **nie**:

- **Nie eliminuje każdego błędu.** Weryfikacja dowodzi *własności,
  które zapiszesz*. Poprawność samej specyfikacji znajduje się poza
  systemem.
- **Nie usuwa domyślnie solvera z TCB.** Strategie `Formal` i
  `Thorough` ufają wynikowi SMT. Jedynie strategia `Certified` odtwarza
  dowód przez jądro. Dobieraj odpowiednio.
- **Nie obsługuje nieograniczonego współbieżnego niedeterminizmu.**
  Rozumowanie asynchroniczne jest sekwencyjne (relacja happens-before +
  ufundowane szeregowanie); arbitralne wywłaszczanie nie jest
  pierwszoplanowym celem weryfikacji. Użyj `@lock_ordering`, aby
  udowodnić brak zakleszczeń dla konkretnych struktur.
- **Nie zastępuje testów.** Dowody obejmują maszynę abstrakcyjną; testy
  obejmują maszynę konkretną (precyzję zmiennoprzecinkową, specyfikę
  systemu operacyjnego, krawędzie ABI). Uruchamiaj oba.
- **Nie zastępuje przeglądu kodu.** Aksjomat `@framework` jest tak
  godny zaufania, jak jego cytat. Jeśli cytat jest błędny, dowód jest
  próżny. Aksjomaty ramowe muszą być recenzowane przez opiekunów.

---

## 10. Kolejność lektury {#10-reading-sequence}

Jeśli dopiero zaczynasz z weryfikacją w Verum i chcesz poznać pełny
obraz, przeczytaj podsekcje w tej kolejności:

1. [Kontrakty](./contracts.md) — język adnotacji.
2. [Refleksja uściśleń](./refinement-reflection.md) — jak typy
   uściślające rozszerzają się o logikę zdefiniowaną przez użytkownika.
3. [Kodowanie ADT](./adt-encoding.md) — jak aksjomatyzowane są typy
   sumaryczne.
4. [Trasowanie SMT](./smt-routing.md) — jak zobowiązania trafiają do
   solvera.
5. [Strojenie solverów](./solver-tuning.md) — każde pokrętło
   konfiguracyjne udostępniane przez podsystem solverów wraz z gotowymi
   przepisami dla typowych scenariuszy (wrażliwych na opóźnienia, CI,
   debugowania, badań).
6. [Dowody](./proofs.md) — DSL taktyk.
7. [DSL taktyk](./tactic-dsl.md) — tworzenie własnych taktyk.
8. [Zaufane jądro](./trusted-kernel.md) — rdzeń LCF.
9. [Kontrprzykłady](./counterexamples.md) — co zwraca solver, gdy dowód
   się nie powiedzie.
10. [Eksport dowodów](./proof-export.md) — format koperty, import
    między narzędziami.
11. [Kubiczność i HoTT](./cubical-hott.md) — rozumowanie równościowe
    wykraczające poza SMT.
12. [Aksjomaty ramowe](./framework-axioms.md) — warstwowe zaufanie.
13. [Weryfikacja stopniowalna](./gradual-verification.md) — spektrum
    strategii (pełna referencja).
14. [Przebieg pracy CLI](./cli-workflow.md) — użycie poleceń od końca
    do końca.
15. [Korpusy dowodowe](./proof-corpora.md) — jak organizowane są w
    Verum korpusy dowodowe na dużą skalę.
16. [Audyt uczciwości dowodów](./proof-honesty.md) — klasyfikacja ciał
    dowodów, diagnostyka źródłowa oraz wyjście JSON polecenia
    `verum audit --proof-honesty`.
17. [Audyty spójności współrzędnych i poprawności ram](./coord-consistency-audit.md)
    — `verum audit --coord-consistency` (bramka supremum cytowanych
    współrzędnych) oraz `verum audit --framework-soundness` (klasyfikator
    K-FwAx po stronie korpusu), łączące sprawdzenia poprawności w
    czasie działania jądra oraz w czasie audytu.
18. [Koherencja operacyjna](./coherence.md) —
    `core/verify/coherence.vr`: protokół nośnikowy `CoherenceCert`,
    3-wartościowy typ sumaryczny `CoherenceVerdict`, konkretna
    instancja `IdentityCoherenceCert` oraz szczeble `VerifyStrategy`
    `coherent_static` / `coherent_runtime` / `coherent` (ν = ω·2+3 /
    ω·2+4 / ω·2+5).

Jeśli masz tylko dziesięć minut, przeczytaj
[Weryfikację stopniowalną](./gradual-verification.md) oraz
[Zaufane jądro](./trusted-kernel.md). Razem pokrywają 80% projektu.

---

## 11. Dyscyplina wielojądrowa {#11-the-multi-kernel-discipline}

Verum porównuje bezpośrednie sprawdzanie termów dowodowych z
implementacją opartą na normalizacji przez ewaluację (NbE). Oba
mechanizmy konsumują ten sam język certyfikatów i współdzielą
reprezentacje składni oraz poziomów uniwersów. Trzecie gniazdo w
rejestrze, `KernelV0Kernel`, wywołuje bezpośredni mechanizm sprawdzający
przed sprawdzeniem polityki manifestu rozruchowego; nie jest to
niezależny trzeci algorytm sprawdzania termów.

Wewnątrzprocesowy audyt różnicowy, audyt mutacyjny oraz audyt
referencyjnego mechanizmu sprawdzającego w Lean ćwiczą komplementarne
tryby awarii. Pozytywne kontrole ustanawiają obsługiwane przypadki;
kontrole odrzucające oraz zawsze akceptujący obiekt testowy sprawdzają,
czy niepowodzenia są obserwowalne. Zgodność na tych danych wejściowych
stanowi świadectwo regresyjne, a nie ogólny dowód poprawności ani
twierdzenie o unikalnej technologii.

Mechanizmy zobacz w [weryfikacji różnicowej](./two-kernel-architecture.md),
a sposób rejestrowania ich oddzielnych wyników w
[profilu Noesis](./knowledge-systems.md).

---

## 12. Poza jądrem — warstwy metapoprawności {#12-beyond-the-kernel-meta-soundness-layers}

Dodatkowe moduły opisują refleksję, zależności teorii, logikę
separacji oraz zobowiązania zachowania własności przez kompilator. Ich
wkład należy odczytywać na poziomie, który implementują:

- **Inwentarze refleksji i fundamentów** rejestrują zadeklarowane
  wymagania metateoretyczne. Podniesienie uniwersum albo sprawdzenie
  inkluzji zbiorów na etykietach wymagań nie stanowi dowodu spójności
  samej teorii.
- **Rozumowanie separacyjne** posiada jawne asercje sterty oraz
  klasyfikacje wierności mostów. Zachowanie własności poprzez wybrany
  most jest częścią twierdzenia, a nie implikacją jego nazwy.
- **Atestacja generowania kodu (codegen)** rejestruje proponowane
  niezmienniki symulacji oraz status ich świadectw. Zacytowane
  twierdzenie o kompilatorze nie weryfikuje automatycznie przebiegów
  obniżania w Verum.
- **Korpus `kernel_v0`** opisuje sądy rozruchowe i manifesty. Opakowanie
  w języku Rust po stronie rejestru sprawdza te deklaracje; nie wykonuje
  samohostowanego mechanizmu sprawdzającego w Verum.

Powierzchnie te wspierają ambitny cel: inspekcjonowalne zależności od
fundamentów po programy i zachowanie operacyjne. Każdy dodany mechanizm
potrzebuje własnego wykonywalnego kontraktu i świadectw, zanim dalsze
wyniki będą mogły na nim polegać.

---

## 13. Pełny katalog bramek audytowych {#13-the-full-audit-gate-catalog}

Każde twierdzenie weryfikacyjne jest mechanicznie inspekcjonowalne.
`verum audit` udostępnia **54 bramki** zorganizowane w dziewięciu
pasmach (wraz z sześcioma modyfikatorami wyjścia i selekcji: `--backend`,
`--color`, `--details`, `--direct-only`, `--format` i `--strict`).

**Pasmo poprawności jądra** (12 bramek): `--kernel-rules` ·
`--kernel-recheck` · `--kernel-soundness` ·
`--external-prover-replay` · `--differential-lean-checker` ·
`--kernel-v0-roster` · `--kernel-intrinsics` ·
`--kernel-discharged-axioms` · `--differential-kernel` ·
`--differential-kernel-fuzz` · `--reflection-tower` ·
`--codegen-attestation`.

**Pasmo ATS-V** (6 bramek): `--arch-discharges` · `--arch-coverage` ·
`--arch-corpus` · `--counterfactual` · `--adjunctions` ·
`--yoneda`.

**Pasmo ram + cytowań** (10 bramek): `--framework-axioms` ·
`--framework-conflicts` · `--framework-soundness` ·
`--foundation-profiles` · `--accessibility` · `--soundness-iou` ·
`--dependent-theorems &lt;axiom&gt;` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Pasmo higieny + koherencji** (8 bramek): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--no-coord` · `--coherent` · `--epsilon` · `--proof-honesty`.

**Pasmo wieloformatowe + eksportu** (3 bramki): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Pasmo mechanizacji + pokrycia** (6 bramek): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Pasmo narzędziowe** (3 bramki): `--proof-term-library` ·
`--signatures` · `--docker`.

**Pasmo prekompilowanego stdlib + rejestru** (5 bramek):
`--stdlib-layers` (klasyfikacja warstw w osadzonym archiwum) ·
`--proof-archive` (dekoduje tabelę `theorems` archiwum i ponownie
rozwiązuje każdy wpis) · `--cross-format-roundtrip` (cykl powrotny dla
każdego `@theorem` / `@lemma` / `@corollary`) ·
`--trust-extension-report` (migawka reguł w podziale na proved/admitted) ·
`--attribute-registry` (eksportuje każdy atrybut znany kompilatorowi
wraz z celami i arnością).

**Agregator**: `--bundle` uruchamia skonfigurowane bramki audytowe i
publikuje bieżące potwierdzenia wykonania w
`target/audit-reports/bundle.json`, ze świeżym identyfikatorem
uruchomienia i skrótem pliku wykonywalnego. `checks_passed` rejestruje
status wykonania; `l4_load_bearing` ma wartość false. Pakiet nie
wczytuje starszych raportów poszczególnych bramek jako świadectw i nie
certyfikuje każdego twierdzenia ani każdej warstwy weryfikacji. Użyj
[natywnego odtwarzania dowodów](../tooling/native-proof-replay.md) do
przyjmowania certyfikatów dla konkretnego uruchomienia.

Formalizację na poziomie predykatów zobacz w
[Bramkach poprawności](./soundness-gates.md), a szczegóły poszczególnych
pasm i schematy JSON w
[ATS-V → protokole audytu](../architecture-types/audit-protocol.md).

---

## Inwentarz funkcji {#feature-inventory}

Podsumowanie komponentów weryfikacji w całej tej sekcji:

**Rdzeń weryfikacji**

- **Dyspozycja dwuwarstwowa** — `VerificationLevel` × `VerifyStrategy`
  z maszynowo sprawdzaną tabelą polityk (`evaluate_attempt`).
  Trzynaście strategii w drabinie stopniowalnej.
- **Typy uściślające + refleksja** — czyste predykaty użytkownika
  podnoszone do aksjomatów solvera, w tym projekcje po polach rekordów
  i metodach protokołów.
- **Kodowanie ADT** — natywne typy danych SMT dla każdego wariantu z
  ponownym użyciem sortów z pamięci podręcznej.
- **Prymitywy kubiczne / HoTT** — `PathTy`, `HComp`, `Transp`, `Glue`
  jako pierwszoplanowe reguły jądra z walidacją podtermów.
- **DSL taktyk** — kombinatory blokowe, metaprogramowanie
  Quote/Unquote/GoalIntro, rejestr pakietów taktyk na poziomie cogu
  (przesłanianie Project &gt; ImportedCog &gt; Stdlib) oraz moduły
  taktyk biblioteki standardowej.
- **Cykl życia kontrprzykładu** — ekstrakcja → minimalizacja
  syntaktyczna (czysta, zawsze włączona) → minimalizacja semantyczna
  (delta-debugging, Thorough/Certified) → sugestie poprawek.
- **Diagnostyka wyzwalaczy** — walidacja strukturalna W502 / W503 / W504
  każdego wyzwalacza kwantyfikatora.

**Granica zaufania**

- **Minimalny mechanizm sprawdzania certyfikatów** — zamknięte termy
  typów Π/Σ/identycznościowych; jego autorytet jest oddzielony od
  szerszych mechanizmów `CoreTerm`.
- **Porównanie z NbE** — alternatywny algorytm ze współdzielonymi
  elementami pomocniczymi dla składni i poziomów uniwersów.
- **Atestacja SMT** — sprawdzenia koperty i zobowiązań z jawnym
  zaufaniem do solvera tam, gdzie brak niezależnej rekonstrukcji
  wyprowadzenia.
- **Inwentarze fundamentów i refleksji** — zadeklarowane wymagania i
  sprawdzenia polityki, odrębne od dowodów spójności.
- **Logika separacji i atestacja kompilatora** — jawne zobowiązania
  mostu i zachowania własności z indywidualnym statusem świadectw.
- **Korpus rozruchowy `kernel_v0`** — opisy reguł po stronie Verum oraz
  opakowanie wspierane manifestem wokół bezpośredniego mechanizmu
  sprawdzającego.

**Wyjścia**

- **Eksport dowodów** — deklaracje specyficzne dla celu i obsługiwane
  tłumaczenia ciał z zachowaniem symboli zastępczych oraz zobowiązań
  zgodności twierdzeń; zobacz [Eksport dowodów](./proof-export.md).
- **Ekstrakcja programów** — podnoszenie konstruktywnych dowodów
  poprzez izomorfizm Curry’ego–Howarda do wykonywalnego kodu (Verum /
  OCaml / Lean / Coq) za pomocą `@extract` / `@extract_witness` /
  `@extract_contract` oraz dyrektywy `realize="&lt;fn&gt;"` dla
  opakowań wiązań natywnych.

**Obserwowalność**

- **Profilowanie na poziomie zobowiązań** — podział
  `--profile-obligation` z czasami poszczególnych zobowiązań.
- **Kanały diagnostyczne solvera** — `--dump-smt` / `--solver-protocol`
  / `--lsp-mode` przekazywane przez każdy adapter solvera.
- **Stdlib `core.verify`** — powierzchnia skierowana do użytkownika
  odzwierciedlająca typy `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / koperty certyfikatu z kompilatora.
- **Koperta `SmtCertificate` (schemat v1)** — bramka `schema_version`,
  `verum_version` + `created_at` + dowolne `metadata`, maszynowo
  sprawdzana walidacja schematu przy odtwarzaniu.
- **54-bramkowy katalog audytowy** — dziewięć pasm inspekcyjnych z
  ustrukturyzowanymi raportami JSON oraz agregator `--bundle`
  rejestrujący potwierdzenia wykonania dla każdego uruchomienia
  (`l4_load_bearing: false`).

## Zobacz też {#see-also}

- [Architektura → zaufane jądro](../architecture/trusted-kernel.md)
  (perspektywa sprzętowa/ABI tego samego jądra)
- [Architektura → integracja SMT](../architecture/smt-integration.md)
  (punkty integracji do podmiany backendów)
- [Język → typy uściślające](../language/refinement-types.md)
  (składnia powierzchniowa)
- [Narzędzia → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
