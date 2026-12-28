---
sidebar_position: 14
title: "Potok weryfikacji"
description: "Podsystem weryfikacji SMT — generator warunków weryfikacyjnych (VCGen), trasowanie, tryb portfelowy, granica ekstrakcji i odtwarzania dowodów, pamięć podręczna oraz API sprawdzające zaufanego jądra."
locale: "pl"
canonicalId: "architecture/verification-pipeline"
canonicalSha256: "0f0cdf1f6012a593"
slug: "/pl/docs/architecture/verification-pipeline"
---

# Potok weryfikacji {#verification-pipeline}

Niniejsza strona dokumentuje wewnętrzną architekturę **podsystemu weryfikacji
SMT** języka Verum dla twórców kompilatora. Podsystem ma dwa punkty wywołania
w potoku kompilacji:

:::note{title="Wybór solvera jest szczegółem implementacyjnym"}
Warstwa języka komunikuje się z abstrakcyjnym backendem SMT poprzez cechę
adaptera `SmtBackend`. Kompilator kieruje zobowiązania do jednego lub wielu
adapterów solverów za pośrednictwem routera możliwości; konkretne wybory
adapterów stanowią wewnętrzny szczegół implementacyjny, a nie część kontraktu
języka Verum.
:::

- **Faza 3a — weryfikacja kontraktów** — rozstrzyga literały
  `contract#"..."`, zanim moduł sprawdzania typów zobaczy funkcję
  opatrzoną adnotacją.
- **Faza 4 — weryfikacja uściśleń / zależna** — działa jako podkrok analizy
  semantycznej (`DependentVerifier`), zbierając zobowiązania wynikające
  z typów uściślających, klauzul `ensures` / `requires` oraz niezmienników
  pętli.

Wyniki obu faz trafiają do generacji kodu VBC (kod bajtowy Verum) w Fazie 5
jako wskazówki promocji poziomów i eliminacji sprawdzania granic. Model
przeznaczony dla użytkownika opisano w dokumencie
**[Weryfikacja stopniowa](/pl/docs/verification/gradual-verification)**;
politykę wyboru solvera przedstawiono w dokumencie
**[Trasowanie SMT](/pl/docs/verification/smt-routing)**.

## Szybki start {#quick-start}

Uruchom pojedynczy moduł, który kompleksowo ćwiczy zbieranie zobowiązań, kodowanie SMT oraz rozstrzyganie twierdzeń:

```verum
/// Single-file target exercising obligation collection, SMT encoding, and proof checking.
fn safe_sub_clamped(a: Int, b: Int) -> Int
    requires a >= 0 && b >= 0 && a <= 1_000_000 && b <= 1_000_000
    ensures result >= 0 && result <= a
{
    if a >= b { a - b } else { 0 }
}

theorem sub_clamped_zero_right(a: Int)
    requires a >= 0 && a <= 1_000_000
    ensures a - 0 == a
{
    proof by auto
}

fn main() {
    assert_eq(safe_sub_clamped(10, 3), 7);
    assert_eq(safe_sub_clamped(3, 10), 0);
    print(f"verification-pipeline safe_sub_clamped(10, 3) = {safe_sub_clamped(10, 3)}");
}
```

## Przegląd podfaz {#sub-phase-overview}

Poniższa wewnętrzna numeracja (5.1–5.7) oznacza własne wewnętrzne etapy
podsystemu — pracę solvera, a nie publiczne fazy potoku.

| Podfaza | Etap                                      | Podsumowanie                                                                                  |
|---------|-------------------------------------------|-----------------------------------------------------------------------------------------------|
| **5.1** | Zbieranie zobowiązań                      | typy uściślające, `requires` / `ensures`, niezmienniki pętli, wskazówki CBGR                  |
| **5.2** | Kodowanie SMT                             | `verum_smt::expr_to_smtlib` + wstrzykiwanie definicji odzwierciedlonych                       |
| **5.3** | Router możliwości                         | klasyfikacja teorii → adapter / tryb portfelowy                                               |
| **5.4** | Moduł wykonawczy                          | synchroniczny / portfelowy / walidacja krzyżowa, limit czasu na zobowiązanie                  |
| **5.5** | Granica ekstrakcji i odtwarzania dowodów  | ekstrakcja diagnostycznych dzienników solvera; jądro odrzuca nieprzejrzyste ślady SMT (`UnsupportedSmtCertificate`) |
| **5.6** | Pamięć podręczna                          | odcisk palca SMT-LIB → wynik, `target/smt-cache/`                                             |
| **5.7** | Eliminacja granic i wskazówki CBGR        | informowanie Fazy 5 generacji kodu VBC i Fazy 6 monomorfizacji o dowiedzenie bezpiecznych dostępach do tablic i poziomach referencji |

```mermaid
flowchart TD
    IN[["TypedAST<br/>(z Fazy 4)"]]
    S1["5.1 · Zbieranie zobowiązań<br/><i>uściślenia, ensures/requires,<br/>niezmienniki pętli, wskazówki CBGR</i>"]
    S2["5.2 · Kodowanie SMT<br/><i>expr_to_smtlib + definicje odzwierciedlone</i>"]
    S3["5.3 · Router możliwości<br/><i>klasyfikacja teorii →<br/>adapter / tryb portfelowy</i>"]
    S4["5.4 · Moduł wykonawczy<br/><i>synchroniczny · portfelowy ·<br/>walidacja krzyżowa · limit czasu</i>"]
    S5["5.5 · Granica ekstrakcji i odtwarzania dowodów<br/><i>ekstrakcja dziennika solvera · jawna granica jądra</i>"]
    S6["5.6 · Pamięć podręczna<br/><i>odcisk palca SMT-LIB → wynik</i>"]
    S7["5.7 · Eliminacja granic i wskazówki CBGR<br/><i>bezpieczne dostępy do tablic · poziomy</i>"]
    OUT[["Adnotowany TypedAST + dowody weryfikacji"]]

    IN --> S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7 --> OUT
```

## 5.1 — Zbieranie zobowiązań {#5-1-obligation-collection}

Przechodzi `TypedAST` (oraz MIR ścieżki weryfikacji tam, gdzie jest obniżany) i emituje jedno `VerificationObligation` dla
każdego twierdzenia logicznego, które musi być spełnione:

Każde `VerificationObligation` zawiera identyfikator, rodzaj, wiązania będące
w zasięgu i tworzące jego kontekst, predykat celu, rozpiętość źródłową
(source span), z której zostało wyemitowane, oraz tryb weryfikacji (`runtime` /
`static` / `smt` / `portfolio` / `certified`).

Dwa wyliczenia `ObligationKind` modelują zobowiązania przenoszone przez
`verum_verification`:

- **`verum_verification::context::ObligationKind`**: `RefinementConstraint`,
  `MemorySafety`, `DataRaceFreedom`, `Precondition`, `Postcondition`,
  `LoopInvariant`, `Termination` oraz `Custom`.
- **`verum_verification::proof_validator::ObligationKind`** (kanoniczne
  formy przesyłowe dla telemetrii i diagnostyki): `Precondition`, `Postcondition`,
  `InvariantEstablishment`, `InvariantPreservation`, `Termination`,
  `Assertion`, `Refinement`, `MemorySafety` oraz `UserGoal`.

| Rodzaj | Źródło |
|---|---|
| `RefinementConstraint` / `Refinement` | Typ uściślający, taki jak `Int { self > 0 }`, lub granica zawężenia. |
| `Precondition` | Klauzula `where requires`. |
| `Postcondition` | Klauzula `where ensures`. |
| `LoopInvariant` / `InvariantEstablishment` / `InvariantPreservation` | Klauzula `invariant` dla pętli. |
| `Termination` | Miara zakończenia `decreases`. |
| `MemorySafety` | Sprawdzenie CBGR / bezpieczeństwa referencji. |
| `DataRaceFreedom` | Sprawdzenie bezpieczeństwa współbieżności. |
| `Assertion` / `UserGoal` / `Custom` | Jawne asercje oraz cele dowodowe dostarczone przez użytkownika. |

Źródła: `verum_verification::context`, `verum_verification::proof_validator`
oraz punkty zaczepienia w `verum_compiler::phases::verification_phase` i
`verum_types::infer`, które emitują zobowiązania podczas analizy przepływu.

## 5.2 — Kodowanie SMT {#5-2-smt-encoding}

`verum_smt::expr_to_smtlib` tłumaczy wyrażenia Verum na format SMT-LIB
2.6. Translator obsługuje:

- Typy pierwotne → sorty SMT (`Int`, `Real`, `Bool`, `Bitvector N`).
- Algebraiczne typy danych → `declare-datatypes` w SMT.
- Predykaty odzwierciedlone → `declare-fun` wraz z uniwersalnie kwantyfikowanym
  aksjomatem definiującym (bez kodowania rekurencyjnego).
- Konkretyzacje generyczne → monomorfizowane sorty SMT.
- Typy sześcienne / ścieżkowe → rzutowane na ich treść obliczeniową.

Wstrzykiwanie definicji odzwierciedlonych: zbierany jest podzbiór funkcji
odzwierciedlonych osiągalnych z bieżącego zobowiązania (poprzez domknięcie
przechodnie), a ich ciała są emitowane jako `(define-fun-rec …)` przed
`(assert (not goal))` danego zobowiązania.

## 5.3 — Router możliwości {#5-3-capability-router}

`verum_smt::capability_router` klasyfikuje każde zobowiązanie według
używanych teorii. Klasyfikator przechodzi AST celu i oznacza go
teoriami, których dotyczy; następnie router odwzorowuje zbiór teorii
na wybór adaptera.

| Napotkany kształt AST              | Dodany znacznik teorii |
|------------------------------------|------------------------|
| Add / Sub / Mul                    | LIA                    |
| Mul dwóch niestałych               | NIA (nieliniowa)       |
| Bit-and / Bit-or / Shift           | BV                     |
| Index / Length                     | Array                  |
| Concat / Matches                   | String                 |
| Forall / Exists                    | Quantifier             |

Odwzorowanie wynikowego zbioru znaczników na wybór adaptera przebiega
według poniższych reguł. Router nie wymienia żadnego konkretnego solvera
— wybiera najwyżej oceniany adapter, którego zadeklarowane możliwości
pokrywają zbiór znaczników. Gdy aktywny jest tryb portfelowy, kilka
adapterów ściga się ze sobą.

| Zbiór znaczników                                 | Wybór adaptera |
|--------------------------------------------------|----------------|
| Podzbiór `LIA ∪ BV ∪ Array ∪ Quantifier`         | Adapter najsilniejszy w arytmetyce liniowej. |
| Zawiera `String` lub `NIA`                       | Adapter najsilniejszy w tych teoriach. |
| Zawiera `FiniteModelFinding`                     | Adapter deklarujący wyszukiwanie modeli skończonych. |
| W przeciwnym razie (i włączony tryb portfelowy)  | Równoległy wyścig dostępnych adapterów. |
| W przeciwnym razie                               | Adapter o domyślnym priorytecie. |

## 5.4 — Moduł wykonawczy {#5-4-executor}

Trzy strategie wykonywania:

| Tryb | Zachowanie | Wyzwalacz |
|---|---|---|
| **Single** | Przekazanie do wybranego przez router solvera; oczekiwanie na wynik | `@verify(formal)` |
| **Portfolio** | Oba solvery oraz wyszukiwanie dowodu równolegle; wygrywa pierwsza odpowiedź | `@verify(thorough)` / `@verify(reliable)` |
| **Cross-validate** | Tryb portfelowy plus technika ortogonalna; wymagana zgodność; błąd przy rozbieżności | `@verify(certified)` |

Limit czasu: domyślnie 10 s (`10_000` ms) na zobowiązanie, konfigurowalny przez
`verum.toml [verify] solver_timeout_ms`. Po przekroczeniu limitu czasu strategia
zapasowa (domyślnie `other-solver`) ponawia próbę z niepreferowanym solverem.

## 5.5 — Ekstrakcja dowodów i certyfikacja {#5-5-proof-extraction-certification}

Gdy ekstrakcja dowodów jest włączona, `verum_smt::proof_extraction` może
zażądać obiektów dowodowych oraz minimalnych niespełnialnych rdzeni (unsat cores)
z odpowiedzi solvera `unsat` i znormalizować je do ustrukturyzowanych
diagnostycznych drzew dowodowych na potrzeby inspekcji, buforowania i eksportu.

:::caution{title="Granica odtwarzania certyfikatów SMT"}
Dzienniki dowodowe solvera stanowią **materiał diagnostyczny**, a nie
certyfikaty dowodowe odtwarzane przez jądro. W `verum_kernel` funkcje
`replay_smt_cert` oraz `replay_smt_cert_with_obligation` walidują kopertę
`SmtCertificate` (wersję schematu, rozpoznany znacznik backendu, niepusty ślad,
znacznik reguły oraz dostarczony przez wywołującego skrót zobowiązania),
a następnie **jawnie odrzucają nieprzejrzyste ślady solvera błędem
`KernelError::UnsupportedSmtCertificate`**.

Inspekcja strukturalna metadanych solvera lub cytowań audytowych bez
niezależnie odtworzonego dowodu sformułowanego zdania daje wynik
`VerificationVerdict::StructuralOnly`, a nie rozstrzygnięcie twierdzenia.
Maszynowo sprawdzana akceptacja poza granicą zaufania solvera wykorzystuje
domknięte natywne termy dowodowe weryfikowane przez `verum_proof`
(podwójne moduły sprawdzające `verum-native/1` oparte na podstawieniu i
normalizacji przez ewaluację); zob.
**[Granice zaufania jądra](/pl/docs/architecture/trusted-kernel)**.
:::

**Wymazywanie dowodów** (domyślne, sterowane przez `[codegen] proof_erasure = true`):
deklaracje dowodowe i pomocnicza treść dowodowa (ghost proof) są wymazywane
przed generacją kodu VBC w Fazie 5, dzięki czemu skompilowany plik wykonywalny
nie ponosi żadnego kosztu sprawdzania dowodów w czasie wykonania.

## 5.6 — Pamięć podręczna {#5-6-caching}

**Klucz**: SHA-256 kanonizowanego tekstu zapytania SMT-LIB wraz z krotką wersji
solvera i skrótem konfiguracji.

**Przechowywanie**: `.verum/verify-cache`, indeksowane według odcisku palca
zobowiązania, przechowujące wynik weryfikacji (`sat` / `unsat` / `unknown` /
`timeout`) oraz powiązane metadane.

**Unieważnianie**:
- Zmiana tekstu zobowiązania → nowy skrót, chybienie w pamięci podręcznej.
- Aktualizacja solvera lub zmiana konfiguracji → niezgodność krotki wersji /
  skrótu konfiguracji, unieważnienie.
- Ręczne: usunięcie `.verum/verify-cache` lub uruchomienie `verum clean --all`.

Akceptacja z pamięci podręcznej ponownie wykorzystuje zapisane werdykty
weryfikacji dla niezmienionych zobowiązań; nie podnosi ona werdyktu solvera
SMT do rangi natywnego dowodu sprawdzonego przez jądro.

## 5.7 — Eliminacja granic i wskazówki CBGR {#5-7-bounds-elimination-cbgr-hints}

Wyniki weryfikatora są przekazywane dalej do generacji kodu VBC w Fazie 5
oraz monomorfizacji w Fazie 6:

- **Eliminacja sprawdzania granic tablic**: jeśli solver dowiedzie `i < xs.len()`
  dla każdego miejsca wywołania, sprawdzenie granic zostaje usunięte przed
  generacją kodu.
- **Promocja poziomu referencji**: jeśli analiza ucieczki (escape analysis) +
  wyniki uściśleń dowiodą, że referencja `&T` nigdy nie jest przechowywana
  poza swoim zakresem, zostaje ona promowana do `&checked T` — generator
  kodu emituje `RefChecked` zamiast `Ref`, przy zerowym koszcie.
- **Pominięcie sprawdzania uprawnień**: `Database with [Read]`, który nigdy nie
  dociera do metody wymagającej `Write`, pomija sprawdzenie uprawnień.

Wyjście podsystemu przenosi `VerificationPhaseResults`
(`BoundsEliminationResults`, `CBGROptimizationResults` oraz
`SmtVerificationResults`), z których korzysta generator kodu VBC oraz
późniejsze przebiegi uwzględniające uściślenia (`passes/cbgr_integration.rs`).

## Wydajność {#performance}

Opóźnienie weryfikacji różni się znacznie w zależności od fragmentu teorii
i rozmiaru zobowiązania:

| Fragment teorii | Profil trasowania i kosztów |
|---|---|
| Tylko `LIA` / `LIA + BV` | Rozstrzygalne fragmenty liniowe i wektorów bitowych kierowane do głównego adaptera arytmetyki liniowej; zazwyczaj szybkie przy domyślnych limitach czasu na zapytanie. |
| `LIA + String` | Kierowane do adapterów obsługujących napisy; koszt przeszukiwania rośnie wraz z ograniczeniami napisowymi i interakcjami długości. |
| Nieliniowy (`NIA`) | Kierowane do adapterów obsługujących nieliniowość lub wyścigów portfelowych; znacznie droższe i wrażliwe na budżety czasowe. |
| Sześcienny / ścieżkowy | Dekomponowany przez taktykę sześcienną przed przekazaniem rozstrzygalnych podzobowiązań do warstwy SMT. |

Rzeczywisty rozkład i czasy dla konkretnej bazy kodu należy mierzyć za pomocą
`verum build --smt-stats`, `verum smt-stats` lub `[verify].enable_telemetry` /
`[verify].persist_stats`.

## Telemetria {#telemetry}

Uruchomienie `verum build --smt-stats` (lub włączenie `[verify].persist_stats = true`
w `verum.toml`) utrwala zagregowane statystyki trasowania i czasy solverów w pliku
`.verum/state/smt-stats.json`, który można przeglądać lub zresetować za pomocą
`verum smt-stats [--json] [--reset]`.

Służy do strojenia routera możliwości oraz wykrywania regresji przy
aktualizacjach solverów.

## Zaufane jądro {#trusted-kernel}

Weryfikacja dysponuje odrębnymi ścieżkami sprawdzania. Nazwany rachunek
`CoreTerm` jest sprawdzany przez `verum_kernel`; przenośne certyfikaty
domknięte wykorzystują mniejszą skrzynkę `verum_proof` (podwójne moduły
sprawdzające `verum-native/1` oparte na podstawieniu i normalizacji przez
ewaluację, z granicą procesu roboczego poza głównym procesem), natomiast
opcjonalna elaboracja dokładnego kodu źródłowego korzysta z `verum_source_proof`.
Niezależne odtwarzanie w Lean obejmuje wybrane postaci certyfikatów przenośnych.
Pomyślne sprawdzenie w jednej reprezentacji nie dowodzi pokrycia pozostałych.

### Interfejsy API sprawdzania {#checking-apis}

| Punkt wejścia | Rola |
|---|---|
| `verum_proof::admission::replay` | Ścisłe dekodowanie `Judgment` w formacie `verum-native/1`, egzekwowanie ograniczeń strukturalnych oraz wymóg akceptacji zarówno przez moduł podstawienia, jak i NbE. |
| `verum_source_proof::replay` | Elaboracja wybranej deklaracji źródłowej (`verum-source-pi-id/1` lub `verum-source-finite/1`), delegacja do `verum_proof` oraz powiązanie skrótów SHA-256 źródła i rozpiętości. |
| `infer` | Wnioskowanie typu nazwanego `CoreTerm` na podstawie jego kontekstu i rejestru aksjomatów w `verum_kernel`. |
| `verify_full` | Sprawdzenie poprawności uformowania celu i porównanie typu dowodu z celem we fragmencie `CoreTerm` bez typów indukcyjnych. |
| `infer_with_inductives` | Wnioskowanie z jawnym rejestrem deklaracji indukcyjnych. |
| `verify_with_inductives` | Sprawdzenie poprawności uformowania celu i dowodu względem tego rejestru. |
| `replay_smt_cert` / `replay_smt_cert_with_obligation` | Walidacja koperty `SmtCertificate` oraz dostarczonego przez wywołującego skrótu zobowiązania, a następnie odrzucenie nieprzejrzystych śladów solvera błędem `KernelError::UnsupportedSmtCertificate`. |

Zwykła eliminacja indukcyjna sprawdza pełną rodzinę gałęzi, przynależność
konstruktorów, konkretyzację parametrów oraz hipotezy rekurencyjne. Konstruktory
przenoszą swoją deklarację macierzystą; zmienna lokalna o takiej samej pisowni
nie jest konstruktorem. Pola rekurencyjne pochodzą z deklaracji przed
podstawieniem parametrów. Zagnieżdżona rekursja wymaga ścisłej pozytywności
sprawdzanej na podstawie definicji kontenera, a nie zakładanej na podstawie jego
nazwy.

Konwersja typów zachowuje wiązanie leksykalne i odróżnia zmienne wolne od
związanych. Parametry typu i pola konstruktorów muszą respektować uniwersum
deklaracji. Schemat deklaracji nie udostępnia osobnego teleskopu parametrów
uniwersum dla każdego parametru typu danych.

Deklaracje są sprawdzane przed dopuszczeniem. Przejrzyste definicje muszą mieć
domknięte, poprawnie otypowane ciała zgodne z zadeklarowanymi typami. Wzajemnie
zależne typy indukcyjne są dopuszczane atomowo po sprawdzeniu typów pól,
ograniczeń uniwersum, zakresu parametrów oraz ścisłej pozytywności względem
każdego członka grupy. Nieznane nazwy typów powodują błędy. Rejestry zachowują
tożsamości zależności i odrzucają późniejsze środowisko, które zastępuje
zależność inną deklaracją o tej samej nazwie.

Eliminacja ilorazowa obsługuje odwzorowania zachowujące relację w stały typ
wynikowy. `QuotElim` przenosi jawny dowód `respect`: powiązane wejścia muszą
dawać równe wyjścia. Formowanie, wprowadzenie, funkcja przypadków oraz ten dowód
są sprawdzane w jądrze. Rzeczywiście zależny motyw ilorazowy jest odrzucany,
ponieważ zależna koherencja transportu wykracza poza obsługiwane reguły jądra.
Zwykły transport sprawdza, czy ścieżka wiąże typy i czy wartość zamieszkuje
swój typ źródłowy.

### Zaufana baza obliczeniowa {#trusted-computing-base}

Twierdzenie o dowodzie zależy od faktycznie wywołanego modułu sprawdzającego,
jego implementacji i środowiska wykonawczego, a także od wszelkich założeń
dostarczonych poprzez kontekst lub rejestr aksjomatów. Niezależne odtwarzanie
dodaje osobne sprawdzenie wyłącznie dla dokładnego stwierdzenia i reprezentacji
certyfikatu, które akceptuje. Kompilator Rust, skonsolidowane zależności oraz
środowisko wykonania pozostają częścią natywnej granicy sprawdzania.

Taktyki, elaboracja i przeszukiwanie przez solver mają za zadanie wytwarzać
materiał dowodowy do sprawdzenia. Ich wynik, wpis audytowy, diagnostyka
`VerificationVerdict::StructuralOnly` lub zrekonstruowane diagnostyczne drzewo
dowodowe nie stanowią same w sobie akceptacji dowodu. Rozróżnienie między
materiałem dowodowym a metadanymi audytu opisano w dokumencie
[uczciwość dowodowa](/pl/docs/verification/proof-honesty).

### Bieżące ograniczenia {#current-limitations}

Eliminacja wyższych typów indukcyjnych jest odrzucana, ponieważ API termów
nazwanych nie sprawdza wymaganego materiału dowodowego koherencji ścieżek.
Dane ich deklaracji i sygnatur nie mogą być interpretowane jako zaakceptowany
dowód wyższego typu indukcyjnego.

Przenośny rachunek certyfikatów obsługuje deklaracje indukcyjne pierwszego
rzędu, własnościowe konstruktory, indukcję zależną oraz przejrzyste definicje
lokalne. Jego moduły sprawdzające oparte na podstawieniu i normalizacji przez
ewaluację oraz niezależny moduł referencyjny w Lean odtwarzają ten fragment.
Bezpośrednie pola rekurencyjne otrzymują jawne hipotezy indukcyjne. Typy pól
konstruktora mogą zależeć od pól poprzedzających; konstrukcja podstawia ich
rzeczywiste wartości, a indukcja zachowuje te zależności, wstawiając hipotezy
rekurencyjne. Odwołania własne i odwołania w przód w typach pól są odrzucane.
Rodziny indeksowane przenoszą sprawdzony teleskop indeksów, indeksy wynikowe
konstruktorów oraz bezpośrednie pola rekurencyjne pod jawnymi indeksami. Ich
motywy indukcyjne kwantyfikują zarówno po indeksach, jak i po wartościach.
Grupy wzajemnie rekurencyjne oraz rekursja zagnieżdżona lub o wartościach
funkcyjnych pozostają poza tym przenośnym fragmentem. Deklaracje nazwane muszą
zostać przetłumaczone i sprawdzone; nie stają się automatycznie certyfikatami
przenośnymi. Ogólna eliminacja rekordów zależnych oraz kontrole ze zmienionym
materiałem dowodowym są odtwarzane przez
`verification/certificates/check_dependent_constructors.py`. Ogólne zachowanie
długości wektorów indeksowanych oraz kontrole z błędnie uformowanymi indeksami
są odtwarzane przez `verification/certificates/check_indexed_induction.py`.

Wprowadzenie pary zależnej wykorzystuje oczekiwaną rodzinę: dla celu
`Σ(y : A). B(y)` moduł sprawdzający weryfikuje pierwszą wartość w typie `A`,
a drugą w `B(first)`. Ten oczekiwany typ propaguje się przez funkcje,
argumenty, pola konstruktorów, gałęzie indukcji oraz eliminację identyczności.
Świadek skojarzony z dowodem dotyczącym innej wartości jest odrzucany. Te
reguły sprawdzają przenośne algorytmy podstawienia i normalizacji przez
ewaluację oraz niezależne odtwarzanie w Lean. Nie dowodzi to pełnej poprawności
modułu sprawdzającego ani nie rozszerza obsługiwanej gramatyki deklaracji
indukcyjnych.

Oczekiwane rodziny docierają także do wprowadzeń poprzez przejrzyste definicje
lokalne, w tym łańcuchy aliasów oraz użycia pod późniejszymi wiązaniami. Każda
definicja jest sprawdzana przed użyciem, nawet gdy jest nieużywana. Nie
uściśla to zadeklarowanego typu dowolnego wyniku funkcji ani założenia
kontekstowego: zachowują one swoje podane typy. Normalizacja niesprawdzonego
wyrażenia wymazałaby istotne zobowiązania.

Referencyjny moduł sprawdzający w Lean wykorzystuje operacje całkowite do
przechodzenia wiązań, podstawiania oraz ograniczonej paliwem redukcji do słabej
postaci głównej (weak-head reduction). Ogólne dowody ustanawiają złożenie
przejść, znoszenie się podnoszenia i opuszczania oraz podstawianie po
wstawieniu świeżego wiązania, w tym w zagnieżdżonych polach typów danych.
Dowody te dotyczą wykonywalnych operacji na termach; zachowanie typowania,
kompletny algorytm sprawdzania oraz zgodność z implementacją w Rust pozostają
odrębnymi zobowiązaniami. Modułem dowodowym jest
`VerumExternalReplay.TermOperations`.

`VerumExternalReplay.TermScope` dowodzi zachowania zakresu przy rozszerzeniu
kontekstu, podnoszeniu i podstawianiu oraz tego, że każdy certyfikat
zaakceptowany przez weryfikator referencyjny ma domknięty dowód i cel.
Dopuszczenie natywne oraz niezależne odtwarzanie sprawdzają zakres przed
normalizacją. Zakres dowodzi, że zmienne są związane; nie dowodzi typowania ani
poprawności logicznej.

`VerumExternalReplay.ReductionScope` dowodzi, że każda ograniczona paliwem
redukcja do słabej postaci głównej zachowuje zakres, w tym indukcja po
konstruktorach i przebiegi przerwane. `VerumExternalReplay.ReductionSemantics`
łączy każdy wynik ewaluatora ze skończonym ciągiem jawnych kroków beta, let,
rzutowania, transportu identyczności i indukcji. Reguły nie zakładają
poprawności ewaluatora. Wyczerpanie paliwa może pozostawić term redukowalny,
zatem osiągalność nie implikuje normalności. Wyniki te nie dowodzą zachowania
typowania ani zgodności z modułem sprawdzającym w Rust.

Certyfikaty polityki wykonania sprawdzają również warunkową tożsamość akcji
i kontynuacji, zachowanie kolejki obcej, odmowę uznania po błędzie lub
odwinięciu stosu oraz zachowanie potwierdzenia w trakcie interpretacji.
Nieudana interpretacja pozostaje niedopuszczalna po późniejszych
transformacjach. Potwierdzenie transportu i uprawnienie do uznania wyniku to
odrębne fakty. Są to ogólne prawa jawnego modelu polityki, sprawdzane wraz
z kontrolami odrzucania zmodyfikowanej polityki; zgodność z kodem aplikacji,
konsumpcja afiniczna, wierność adaptera i trwałe dostarczanie pozostają
odrębnymi zobowiązaniami. Odtwarzalnym punktem wejścia jest
`verification/certificates/check_dispatch_contract.py`.

Lokalność wsparcia kandydatów jest sprawdzana jako osobny kontrakt warunkowy.
Dla ustalonego poprawnego kandydata zachowanie przynależności i świadków
wsparcia na niepustej dopuszczonej dziedzinie zachowuje dopuszczenie tej samej
dziedziny. Wsparcie czasowe i zdarzeniowe mogą mieć różnych świadków. Wybór ze
zbioru uprawnionego zachowuje przynależność do pełnego uniwersum sytuacji;
porównanie tożsamości wymaga tej samej dziedziny i tego samego kontekstu oceny.
Te prawa na poziomie predykatów nie dowodzą progów arytmetycznych, ufności
statystycznej, zupełności optymalizatora ani zgodności z aplikacją.
Rozszerzenie pełnego uniwersum może zmienić koszt wyboru. Odtwarzalnym
punktem wejścia modułu sprawdzającego jest
`verification/certificates/check_candidate_locality.py`.

Ogólne skończone wykonanie oraz zachowanie obserwacji są sprawdzane przy użyciu
tego fragmentu. Stwierdzenie wymaga przemienności kroków przy każdej wykonanej
dopuszczalnej akcji i zachowuje odwiedzone stany, zakończenie oraz ładunki
odmów. Nie dowodzi ono wyboru programu, uczenia się, rzeczywistych efektów
zewnętrznych ani zgodności dowolnej implementacji z tymi przesłankami. Zob.
[ogólne certyfikaty śladu](/pl/docs/architecture/differential-lean-checker#general-trace-certificates).

Inicjalizacja retrospektywna ma kryterium konstruktywne: na każdym zajętym
włóknie osiągalnej historii odpytywany stan ma unikatową zgodną wartość wtedy
i tylko wtedy, gdy zapytanie jest stałe na tym włóknie. Dla nieosiągalnej
diagnostyki żadna wartość nie jest wymagana. Uściślenie transportuje całą
rodzinę stanów zgodnych poprzez zachowanie każdego świadka historii; nie
wybiera arbitralnego reprezentanta ani nie resetuje stanu do wartości
domyślnej. Stwierdzenia te są dowiedzione w
`VerumExternalReplay.DiagnosticFactorization` i odtwarzane natywnie przez
`verification/certificates/check_diagnostic_fibres.py`. Kryterium unikatowości
samo w sobie nie dostarcza wykonywalnego algorytmu rekonstrukcji.

Dokładne transporty jednokrokowe również się składają: jeśli każde zanurzenie
jest przemienne z jego wykonaniem częściowym przez `Option.map`, to ich
złożenie także ma tę własność. Określoność jest zachowana i odzwierciedlona;
injektywność złożenia wymaga ponadto injektywności obu zanurzeń. Te prawa
warunkowe mają bezpośrednie dowody w Lean w
`VerumExternalReplay.ExactTransports` oraz przenośne odtwarzanie przez
`verification/certificates/check_exact_transports.py`. Nie weryfikują one
gramatyki akwizycji, uczącego się agenta, implementacji ani uogólnienia
empirycznego.

Typowane skończone programy rejestrowe mają osobne twierdzenie o zachowaniu
strukturalnym w `VerumExternalReplay.TypedPrograms`. Odwołania indeksowane
kontekstem dopuszczają wejścia i wcześniejsze rejestry, w tym współdzielone
wyniki pośrednie; heterogeniczne listy argumentów wymuszają sygnaturę każdego
prymitywu. Translacja rozwija każdy prymityw źródłowy do skończonego programu
docelowego z podstawieniem unikającym przechwycenia zmiennych i splataniem
kontynuacji. Przy dokładnej zgodności prymitywów i literałów twierdzenie
zachowuje cały wynik wykonania `Option` dla każdego przetłumaczonego wejścia,
włącznie z niepowodzeniem w instrukcji, której wynik jest nieużywany.

Sorty źródłowy i docelowy mogą się różnić, a wiele sortów źródłowych może
odwzorowywać się na ten sam sort docelowy. Przenumerowanie rejestrów zachowuje
pozycje, a rozwinięte programy mogą używać sortów pośrednich spoza obrazu tego
odwzorowania. Określoność jest zachowana i odzwierciedlona; odzwierciedlenie
konkretnego wyniku wymaga dodatkowo injektywnej translacji wartości dla tego
sortu wynikowego. Stwierdzenia te obejmują czyste deterministyczne operacje
częściowe oraz skończone programy gorliwe (eager). Nie dowodzą efektów,
wykonania rekurencyjnego, kosztów zasobowych ani zgodności kompilatora ze
środowiskiem uruchomieniowym. Odtwarzanie i kontrole ze zmienionym dowodem są
dostępne przez `verification/external/lean/check_typed_programs.py`.

`ProgramTotality` wyprowadza dokładne warunki sukcesu z tego typowanego IR.
Certyfikat dostarcza warunek wstępny wejścia oraz relację wyjścia; jego
najsłabszy warunek wstępny zachodzi dokładnie wtedy, gdy istniejący ewaluator
zwraca wartość spełniającą tę relację. Dowody dziedzin prymitywów składają się
z kontraktami kontynuacji oraz dowiedzionym splataniem programów. Ten sam
warunek stosuje się przy obniżaniu kodu skończonego, dzięki czemu nieużywane
zawodzące wywołania, nierozwiązane operandy i nieobecne wywoływane funkcje nie
mogą zniknąć z argumentu o zupełności. Warunki domknięte są rozstrzygalne, gdy
predykat wyjścia jest rozstrzygalny. Prawa te obejmują skończony kod gorliwy;
natywne ukończenie zasobowe, wykonanie rekurencyjne oraz zgodność Branch/Fold
wymagają osobnych dowodów.

Natywny rachunek przenośny sprawdza to samo ogólne prawo zachowania makr,
włącznie z jego wnioskami o określoności i injektywnym odzwierciedleniu
wyników. Odwołania indeksowane kontekstem, środowiska heterogeniczne,
podstawianie i splatanie kontynuacji są zwykłymi sprawdzonymi definicjami.
Środowiska są wyprowadzonymi iloczynami zależnymi; dowody wykorzystują
indukcję strukturalną i transport identyczności bez zakładania ekstensjonalności
funkcji. Zarówno algorytmy natywne, jak i niezależny moduł odtwarzający w Lean
walidują wygenerowane certyfikaty przez
`verification/certificates/check_typed_programs.py`. Kontrole ze zmienionym
materiałem dowodowym odrzucają pominięte przesłanki zgodności i injektywności.
Kontrole wykonania obejmują scalone sorty źródłowe, sorty pośrednie tylko po
stronie docelowej, nieużywane zawodzące instrukcje oraz przechwycenie rejestrów.

Certyfikat natywny kwantyfikuje po nośnikach sortów i wartości z uniwersum
bazowego; bezpośrednie twierdzenie w Lean dopuszcza niezależne poziomy
uniwersów. Są to wyniki dotyczące zachowania w modelu. Zgodność z elaboracją
języka źródłowego oraz rzeczywistym kompilatorem/środowiskiem uruchomieniowym
pozostaje osobnym zobowiązaniem. Nazwany producent certyfikatu nie jest
elaboratorem języka źródłowego Verum.

Czyści obserwatorzy częściowi używają stanu początkowego, operacji aktualizacji
oraz osobnej operacji odczytu. Odtwarzanie zgadza się ze składaniem online na
każdej skończonej uporządkowanej historii zdarzeń. Przemienność stanu
początkowego, aktualizacji i odczytu implikuje dokładne zachowanie obserwacji
oraz odzwierciedlenie określoności; te transporty się składają. Iloczyny
wymagają obu składowych: ich dziedziny aktualizacji i odczytu są przecięciami
dziedzin odpowiednich składowych. Nieokreślony odczyt nie blokuje po cichu
aktualizacji stanu, a oczekujący iloczyn nie może zwrócić wyjścia tylko jednej
składowej.

Obserwatorzy mogą współdzielić wykonanie aktualizacji, gdy mają równe stany
początkowe oraz ekstensjonalnie równe czyste deterministyczne aktualizacje
częściowe na tej samej uporządkowanej historii.
`VerumExternalReplay/SharedUpdates.lean` dowodzi, że każdy osobny odczyt
otrzymuje ten sam stan wynikowy. Nieudana aktualizacja zachowuje swoją pierwszą
pozycję błędu, stan poprzedzający, zdarzenie wejściowe oraz błąd; dopisywanie
zdarzeń nie może wymazać ani zastąpić tej odmowy. Równe nazwy, skróty ani
próbkowane wyjścia nie ustanawiają tej przesłanki, a ukryty mutowalny stan
hosta ją unieważnia. Prawa te uzasadniają faktoryzację obliczeń modelu;
natywna własność, szeregowanie i koszty zasobowe nadal wymagają niezależnych
dowodów zgodności.

`VerumExternalReplay/SealedAppend.lean` wiąże sprawdzony materiał dowodowy
dopisania (append) ze źródłem, dokładnymi tożsamościami poprzedzającej
i następującej historii oraz pełną długością prefiksu. Równe zawartości pod
różnymi tożsamościami nie zezwalają na ponowne użycie. Brak materiału
dowodowego wybiera istniejące skanowanie; niezgodny materiał dowodowy odrzuca
granicę. Indukcja po ciągłych zaakceptowanych granicach zachowuje oryginalne
źródło i zdarzenia. Kontynuowanie istniejącego ewaluatora aktualizacji na
dokładnym sufiksie zachowuje jego wynik, w tym pierwszą odmowę. Prawa te
wymagają niemutowalnych historii oraz zgodnej z prawami, stabilnej równości
zdarzeń; `Arc` sam w sobie nie dowodzi żadnej z tych przesłanek. Natywne
rozliczanie pracy oraz zachowana własność pozostają odrębnymi sprawdzeniami.

`VerumExternalReplay/PersistentEvents.lean` łączy niemutowalne lasy bloków
(chunk forests) z uporządkowanymi listami zdarzeń. Każda gałąź musi buforować
dokładną liczbę zdarzeń, a zewnętrzna długość migawki musi równać się sumie po
jej korzeniach. Przy tych niezmiennikach wyszukiwanie w drzewie i w migawce
zgadza się z indeksowaniem listy, włącznie z granicą końcową. Uporządkowane
scalenia z przeniesieniem (carry merges) zachowują poprzednika, po którym
następuje nowy sufiks; ukończone dopisania zachowują stare indeksy i
udostępniają indeksy sufiksu pod właściwym przesunięciem. Kontynuowanie
współdzielonego ewaluatora aktualizacji zachowuje więc jego wynik oraz
pierwszą odmowę. Różne rozmiary bloków i zachowane rozwidlenia nie zmieniają
sekwencji zdarzeń. Powiązanie tożsamości zdarzeń z rzeczywistymi właścicielami
w czasie wykonania, sprawdzenie natywnych przejść oraz uzasadnienie równowagi
lub ograniczeń zasobowych stanowią odrębne zobowiązania. Prawa te dotyczące
reprezentacji nie zastępują płatnego sprawdzenia równości prefiksów.

`check_persistent_history_export.py` sprawdza zamrożone natywne operacje
dopisania względem tej reprezentacji, zachowując dokładne tożsamości migawki,
węzła oraz właściciela wejścia. Sprawdza odmowy z powodu pracy, kolejność
publikacji, indeksowanie oraz liczby zachowanych właścicieli; raportowane
pojemności pamięci są sprawdzane wyłącznie jako ograniczenia dolne. Brakujące
pola cyklu życia lub nieznane schematy odrzucają odtwarzanie. Bogatszy
schemat krawędzi sprawdza także zwróconych właścicieli dopisania, zatrucie po
odwinięciu licznika pracy, zachowanie przy ponowieniu oraz mieszane granice
iteratorów w przód i wstecz. Etykiety nie zastępują tożsamości właściciela;
czas życia kursora podąża za zarejestrowanymi operacjami. Te skończone
eksporty używają abstrakcyjnych źródeł i nie dowodzą fizycznej własności
w czasie wykonania, dowolnego zachowania przy panice ani poprawności całego
silnika.

`check_periodic_routing_export.py` sprawdza osobne natywne rzutowanie
automatycznego trasowania: każda akcja fizyczna otrzymuje co najwyżej swoją
pojedynczą dzierżawę akwizycji, granice okresowe zachowują oczekującego
właściciela, a pierwsza odmowa retencji pozostaje trwała (sticky). Rozliczone
potwierdzenia muszą zachowywać swoje rzeczywiste przydziały i zgadzać się z
sumami księgi (ledger). Niezależne przebiegi natywne obejmują zerowe
uprawnienie, wstrzymany materializator oraz odmowę pojemności w wielu oknach
retencji. Przebiegi te nie mają zainstalowanych dotychczasowych komponentów
(incumbents); nie dowodzą one retencji dotychczasowych komponentów ani decyzji
o szkodzie, ukrytej własności VM ani uniwersalnego twierdzenia o uściśleniu.

`VerumExternalReplay/ObservableLasso.lean` obejmuje autonomiczną skończoną
trajektorię stanów, która zamyka się poprzez powrót do wcześniejszego stanu.
Dla stanów `0..n-1` zamykających się w `r` rzutowanie chronologiczne
`i mod p` zachowuje każde przejście dokładnie wtedy, gdy dodatni okres `p`
dzieli `n-r`. Dopasowanie dokładnej etykiety każdego stanu do etykiety w
`i mod p` zachowuje następnie wszystkie skończone obserwacje poprzez
współdzielony model wykonania. Niewidoczny wewnętrzny stan przejściowy jest
dozwolony: stany `0,1,2,1,2,…` z etykietami `0,1,0` tworzą czysty cykl
obserwowalny `0,1,0,1,…`.

Najmniejszy poprawny kandydat to najmniejszy dodatni okres całego
nieskończonego słowa obserwowalnego. Odwrotnie, dowolny dodatni czysty okres
obserwowalny implikuje, że surowa długość cyklu jest poprawnym kandydatem,
zatem wyczerpujące odrzucenie ograniczonej rodziny kandydatów dowodzi braku
czystej okresowości. Dowód wykorzystuje okresowość względem reszt oraz
największych wspólnych dzielników; nie wnioskuje okresu z samej skończonej
próbki. Dowolny nieminimalny okres obserwowalny nie musi dzielić konkretnej
długości cyklu. Użycie natywne wymaga kompletnego domkniętego nośnika,
dokładnych niemutowalnych etykiet oraz zgodności z rzeczywistym wykonaniem
aktualizacji i odczytu. Wiązanie rewizji i bieżąca własność publikacji są
dodatkowymi zobowiązaniami; wyniki te nie dowodzą okresu fizycznego środowiska
ani wydajności akwizycji.

Konstrukcja obserwatora specjalizuje twierdzenie o programach typowanych do
dowolnych heterogenicznych wierszy zdarzeń i zapytań odczytu. Podstawienie
rejestrów reprezentuje jawne wiązanie wejścia, w tym powtórzone lub
zmienione w kolejności odwołania. Zarówno natywne moduły sprawdzające, jak i
niezależne odtwarzanie w Lean walidują kompletne certyfikaty zachowania
obserwatorów opartych na programach typowanych oraz określoności poprzez
`verification/certificates/check_partial_observers.py`. Bezpośrednie
twierdzenia Lean i kontrole dowodów przyczynowych są sprawdzane przez
`verification/external/lean/check_partial_observers.py`. Zachowanie
odwiedzonych stanów ponownie wykorzystuje również model wykonania
konserwatywnego uściślenia.

Każde twierdzenie dotyczy jednej uporządkowanej historii od jej
zadeklarowanego początku. Niezależnych historii nie można łączyć przez
dodawanie ich stanów końcowych, a stan wystarczający dla jednego obserwatora
nie musi wspierać innego obserwatora. Wyniki te zakładają podaną zgodność
czystych prymitywów i wejść. Nie dowodzą one uczącego się agenta, konkretnego
adaptera uruchomieniowego, fizycznego pochodzenia zdarzeń ani kosztów
zasobowych. Nieokreśloność semantyczna oraz wyczerpane budżety sprawdzania lub
wykonania są odrębne.

Obsługiwany format eksportu obserwatora można sprawdzić względem tego modelu
za pomocą `verification/external/lean/check_observer_export.py`. Ekstrakcja
zachowuje skończone posiadane drzewa kodu, wywołania leksykalne, zadeklarowaną
arność operandów, każdą instrukcję gorliwą, jawne lub ostatnio-rejestrowe
wyjście oraz uporządkowane wiązania wejścia. Obniżanie wykorzystuje sprawdzone
podstawianie i splatanie rejestrów. Konkretny model semantyczny reprezentuje
sprawdzaną arytmetykę 64-bitową, obcinające pakowanie bajtów oraz dokładne
odmowy prymitywów. Dostarczone klasyfikacje odmów prymitywów są sprawdzane
jawnie; odmowa zasobowa nie może zostać podstawiona za nieokreśloność
semantyczną.

Model operacyjny zachowuje pozycje zatrzymania, prefiksy rejestrów, liczby
dyspozycji oraz strukturalne rozliczanie pracy. Dopuszczenie obserwatora
sprawdza szerokość interfejsu i wejścia, współdzieli przydział dyspozycji
między odczytami a aktualizacjami oraz rozlicza wybór korzenia osobno od
wykonania ciała. Twierdzenie `execute_projection` w pliku
`verification/external/lean/VerumExternalReplay/FiniteExecutionProjection.lean`
dowodzi, że każde skończone wykonanie, które kończy się powodzeniem lub
zostaje odrzucone semantycznie, ma taki sam wynik częściowy jak obniżenie
typowane. Zatrzymanie z powodu budżetu nie daje żadnego wniosku na temat
określoności czystego obliczenia.

Każda wyeksportowana równość jest sprawdzana przez jądro Lean względem
prywatnej migawki modelu. Raporty zachowują źródła dowodów, identyfikują
bajty modelu, eksportu i modułu sprawdzającego oraz audytują aksjomaty
twierdzeń. Nieudane ponowne uruchomienie zastępuje wcześniejszy werdykt;
jedynie kompletny raport o statusie `status: verified` ustanawia akceptację.
Rzeczywiste obserwacje można zatem sprawdzać pod kątem dokładnych odmów oraz
skumulowanej pracy, w tym awarii po ukończeniu ciała. Rozliczanie to modeluje
wyeksportowany ograniczony licznik oraz liczniki 64-bitowe przy poprawnych
wiązaniach i osiągalnych stanach budżetu. Nie dowodzi ono dowolnego
zachowania licznika, fizycznych granic czasu lub pamięci, obcej własności,
zachowania przy panice ani pochodzenia zdarzeń. Skończona zgodność jest czymś
innym niż uniwersalny dowód obcego środowiska uruchomieniowego oraz niż
odtwarzanie natywnych certyfikatów Verum.

Model cyklu życia w `VerumExternalReplay/ObserverOwnership.lean` sprawdza
tożsamość instancji przed tożsamością stanu. Odrzucone zatwierdzenie zachowuje
swoje pierwotne przygotowanie i pozostawia miejsce docelowe bez zmian. Świeża
alokacja stanu unieważnia wcześniejsze przygotowania, nawet gdy jej wartość
pozostaje niezmieniona. Odczyty zachowują swoje niemutowalne cięcie (cut);
rozwidlenie (fork) ma niezależnego właściciela instancji. Powiązanie tych
tożsamości z żywymi alokacjami i prywatnymi konstruktorami stanowi jawne
zobowiązanie obcej implementacji; model nie dowodzi afinicznego
bezpieczeństwa pamięci ani zachowania przy panice.

`VerumExternalReplay/ObserverInstallation.lean` sprawdza semantyczną ścieżkę
instalacji: zgodny prefiks odbiorcy nie zawiera luk i jest odtwarzany od
stanu początkowego definicji. Sprzeczna zachowana historia pod tym samym
źródłem jest odrzucana. Sprawdzenia odmów strukturalnych zachowują natywną
kolejność: niepoprawne cięcie poprzedza porównania historii, porównania
treningowe poprzedzają porównania świeże, a pierwszy konflikt poprzedza
pierwszą lukę. Cięcia są względne wobec narodzin języka wejściowego w
dzienniku; globalna pozycja zdarzenia nie może zastąpić tej względnej
długości. Dopuszczenie, wierność źródła oraz odmowy zasobowe w czasie
wykonania pozostają odrębnymi zobowiązaniami.

`VerumExternalReplay/ExactNames.lean` dowodzi, że tabela dokładnych kluczy
typu append-only nadaje stabilne, injektywne nazwy w obrębie jednej
współdzielonej przestrzeni nazw. Klucz może zawierać zarówno pełne wejście,
jak i dowolne ustrukturyzowane wyjście. Istniejące nazwy pozostają dostępne
po osiągnięciu pojemności; odmowa przyjęcia nowego klucza zachowuje tabelę.
Rozwidlenia muszą współdzielić przestrzeń nazw, aby gwarancje te miały
zastosowanie między gałęziami. Niezależne tabele mogą przypisać ten sam numer
różnym kluczom, więc same równe numeryczne etykiety epok nie dowodzą wspólnej
własności. Są to ogólne prawa modelu; zamrożone obserwacje implementacji są
sprawdzane osobno.

`verification/external/lean/check_lifecycle_export.py` sprawdza osobny eksport
cyklu życia. Zachowuje on pełne wartości ustrukturyzowane, typowane tożsamości
źródeł, uporządkowane historie oraz klasy tożsamości zachowanych alokacji.
Powtarzający się właściciele muszą zachowywać swoje definicje i niemutowalne
ładunki; nowe rozwidlenia i przygotowania muszą mieć świeże tożsamości.
Instalacja jest odtwarzana niezależnie z prefiksu odbiorcy. Sprawdzenia
nazewnictwa zachowują współdzieloną tabelę pomiędzy obserwacjami oraz
sprawdzają opłaty za porównania i zachowanie przy odmowie.

Wznawialne wywołanie może zgłosić `Suspended` wraz z fazą obserwatora,
powodem odmowy pracy lub dyspozycji, skumulowaną liczbą dyspozycji oraz jawną
obecnością błędu licznika. Moduł sprawdzający cyklu życia zachowuje to jako
odmowę zasobową bez konstruowania raportu wykonania. Sprawdza monotoniczność
obserwowalnego budżetu oraz ogranicza przyrost dyspozycji bieżącego przydziału
przez skumulowaną liczbę wywołań. Metadane te nie niosą zachowanych ramek,
operandów ani własności potrzebnych do wznowienia. Poprawność kontynuacji
wymaga osobnego materiału dowodowego przejść stanu; starsze odtwarzanie
zakończonych wykonań jej nie dowodzi.

`verification/external/lean/check_transfer_export.py` sprawdza przeniesiony kod
względem oryginalnej karty przenośnej i jej zadeklarowanej skorelowanej trójki
inicjalizator/aktualizacja/odczyt. Dokładny moduł oceniający zachowuje pełny
zamrożony alfabet dla każdego kontekstu, w tym niezaobserwowane wyniki, oraz
grupuje dzieci według pełnych wartości odczytu w ramach każdego kontekstu.
Sprawdza KT potomka zarówno względem KT rodzica, jak i empirycznego maksimum
wiarygodności rodzica, stosując dokładną arytmetykę oraz ścisłe progi wyboru
i ryzyka. Potwierdzenie porównuje łączny wynik z treningiem i stosuje progi
oryginalnej rodziny; nie wymaga, aby wynik wyłącznie dla świeżych danych
przeszedł niezależnie. Zainstalowany odbiorca musi mieć zakupiony trening oraz
potwierdzoną walidację łączną; poprawne przeliczenie decyzji negatywnej nie
stanowi dopuszczenia.

Instalacja i stan bieżący to odrębne granice odtwarzania. Moduł sprawdzający
składa oryginalny prefiks instalacji oraz pełną bieżącą historię względem
ich odpowiednich zachowanych cięć, sprawdza niemutowalne prefiksy i późniejszy
materiał dowodowy oraz odrzuca migawkę sparowaną z niewłaściwą historią.
Publikacja rozwidla zainstalowanego obserwatora, zatem opublikowany właściciel
różni się od zachowanego właściciela instalacji. Bez obserwacji przejść
sprawdzenia te ustanawiają wyłącznie wartości końcowe oraz rozdzielność
tożsamości. Gdy dostarczony jest oryginalny ślad natywny, moduł sprawdzający
podąża za zatwierdzeniami nadrabiającymi (catch-up commits), rozwidleniem
publikacji i odczytami w ich rzeczywistej kolejności. Każde udane
zatwierdzenie musi skonsumować kolejne zdarzenie zachowanej historii. Jego
cięcia przed/po, pełne wartości oraz wyeksponowany raport wykonania ciała muszą
zgadzać się z modelem niezależnym; brakujące przejścia, ponownie użyte
tożsamości i zmienione raporty są odrzucane.

Raporty ciał są odtwarzane z wystarczającą pracą modelu. Nie rekonstruują one
natywnego budżetu pracy ani nie certyfikują kosztów alokacji. Adapter nie
dowodzi również fizycznego pochodzenia zdarzeń, odrzuconych lub
niezaobserwowanych przejść, dowolnej poprawności czasu zatrzymania ani
ograniczeń napływu całych liter.

`VerumExternalReplay/RetainedExecution.lean` nadaje zachowanej VM jawne ramki,
zakresy leksykalne, rejestry, rozwiązane prefiksy argumentów oraz fazy
instrukcji. Jeden niemutowalny widok źródła dostarcza dyspozycję każdego
zakresu, operandy i wybrane wyjście. Posiadany adapter skończonego kodu
zachowuje te obserwacje; rozwiązanie instrukcji nie kopiuje otaczającej jej
listy instrukcji. Wykonanie atomowe, fazowe i nielicznikowe współdzielą te
same przejścia oraz interfejs źródła. `RetainedExecutionTrace.lean` dowodzi,
że ukończone usługi z tego samego stanu i przy ustalonej semantyce mają
identyczne stany końcowe i uporządkowane wyniki wywołań zwrotnych, niezależnie
od podziału na porcje (slicing). Dowodzi także niemutowalnych pierwotnych
przydziałów, monotonicznego zużycia i dokładnego rozliczania pomiędzy
przydziałami. Odrzucone próby pozostają w historii usługi; odrzucone zbyt
małe przydziały atomowe nie sumują się do dopuszczonej instrukcji. Są to
prawa modelu; ich zastosowanie do implementacji wymaga oryginalnych
obserwacji przejść oraz jawnego adaptera semantycznego.

`VerumExternalReplay/WorkDrain.lean` dostarcza kontrakt zakończenia i złożenia
dla usługi wyczerpującej istniejący przydział pracy. Każde kontynuujące
wywołanie zwrotne musi albo zmniejszyć pozostałą pracę, albo obniżyć zachowaną
rangę fazy przy niezmienionej pracy. Kroki płatne mogą zresetować rangę;
niepłatne przekazania nie mogą tworzyć cyklu. Wywołanie zwrotne może zamiast
tego jawnie ustąpić (yield), zachowując swój stan i zwracając sterowanie bez
deklarowania ukończenia. Zerowe przydziały nigdy nie wywołują wywołania
zwrotnego, a ustąpienia, ukończone wyniki i odmowy zachowują swój dokładny
stan, pozostałą pracę oraz uporządkowane efekty.

`GuardedDrain.lean` konstruuje ten kontrakt postępu na podstawie strażnika
czasu wykonania. Oczekujące wywołanie zwrotne zwiększające pracę jest
odrzucane; takie, które nie zużywa pracy i nie obniża swojej rangi, ustępuje.
Strażnik zachowuje cały stan wywołania zwrotnego, pracę i efekty, oraz
zachowuje już zwrócone gotowe/odrzucone wyniki. Nie ukrywa niepoprawnego
licznika przez obcinanie jego wartości. Rozliczanie ograniczonej pracy nadal
wymaga zatem monotonicznego licznika. Dowiedzione skończone kodowanie rangi
zachowuje porównanie leksykograficzne odwróconej ograniczonej liczby
porządkowej, poziomu cyklu życia i fazy lokalnej bez dodawania arytmetyki do
implementacji natywnej. Odwrócenie nieograniczonej liczby porządkowej nie
dostarczyłoby tego samego argumentu o zakończeniu.

Sterownik używa dostarczonego wywołania zwrotnego bezpośrednio, bez arbitralnego
limitu iteracji ani dodatkowej opłaty za pętlę zewnętrzną. Dowody składają
niezmienniki wywołania zwrotnego, rozliczanie oraz zgodność przejść i
odrzucają obcięte wykonanie, które wciąż ma pracę i oczekujący postęp.
Zastosowanie tego kontraktu do usługi natywnej wymaga materiału dowodowego dla
jej rangi postępu i każdego rzeczywistego wywołania zwrotnego, w tym odmów
zasobowych. Same równe liczniki końcowe lub odtworzenie wewnętrznej pętli
oceniającej nie dowodzą tej zgodności. Kontrakt nie dowodzi także ograniczenia
czasu zegarowego ani zakończenia wewnątrz obcych wywołań zwrotnych.

`check_guarded_driver_export.py` sprawdza zamrożone natywne obserwacje
sterownika względem `GuardedDrainTrace.lean`: każdy przydział pracy, para
praca/ranga wywołania zwrotnego oraz jawne ustąpienie lub wyczerpanie muszą
podążać za strażnikiem i zachowywać ciągłość w obrębie swojego przydziału.
Zerowy przydział nie może zawierać wywołania zwrotnego. Sprawdzenia te
wykorzystują skończone zakresy liczb porządkowych, poziomów i faz
wyeksportowanej reprezentacji natywnej. Pochodzenie źródeł i binariów musi
być ustanowione osobno. Gotowe i odrzucone zwroty zewnętrzne podążają za
zbadaną gałęzią źródłową; pakiet nie obserwuje tych zewnętrznych wartości
zwracanych osobno. Rzutowania rang pomijają też zachowane ładunki transakcji,
więc to odtwarzanie nie dowodzi pełnej własności odbiorcy ani VM.

`check_service_export.py` sprawdza rzeczywiste operacje wewnątrz zachowanej
usługi: ukończenie walidacji, płatną bramkę publikacji, przygotowanie odbiorcy
oraz instalację. Każda wyeksportowana operacja musi łączyć się z pełnym
rzutowaniem migawki swojego poprzednika. Istniejący moduł sprawdzający
sterownika weryfikuje zużycie pracy, postęp faz i zatrzymanie; osobno
zaobserwowane wyniki zewnętrzne muszą zgadzać się z operacją końcową. Zerowe
przydziały nie zawierają żadnych operacji, a zarówno błędy publikacji, jak i
zablokowani odbiorcy zachowują swoje rzeczywiste fakty dotyczące pracy i
własności.

Adapter sprawdza tożsamości próby, definicji, publikacji, dopuszczenia
sygnatury oraz zainstalowanego poziomu w obrębie każdego śladu. Fizyczny
rodowód (lineage) i liczba porządkowa pozostają stałe podczas usługi;
instalacja przesuwa epokę wyjściową, zachowując pierwotne wiązanie źródła.
Tożsamości Arc są nieprzejrzystymi etykietami lokalnymi dla procesu, więc
niezależne wykonania porównuje się przez bijektywną zmianę nazw w obrębie
każdego śladu. Obsługiwany wynik publikacji zachowuje sygnaturę oczekującą na
swoje źródło. Migawki pomijają ładunki VM, stan alokacji oraz inne wpisy
kolejki; sprawdzenia te ustanawiają wyeksportowaną zgodność sterowania i
własności, a nie pełne uściślenie VM, poprawność FIFO ani zakończenie
wewnątrz wywołania zwrotnego.

`check_preaction_export.py` sprawdza wyeksponowaną granicę rejestracji.
Zachowany predyktor musi zgadzać się ze swoimi alokacjami zapytań/zdarzeń, a
natywny strażnik bieżącej migawki musi zgadzać się z tożsamościami rewizji
oraz wyuczonego wyniku predyktora. Rozwidleni właściciele pozostają odrębni,
nawet gdy ich wartości się pokrywają. `RetainedOwnership.lean` sprawdza każdą
rejestrację względem jej wcześniejszego wiązania: zachowane alokacje próbki,
zapytania, zdarzenia i predyktora nie mogą się zmienić pod tym samym kluczem
właściciela/wywołania. Zaobserwowane usunięcie lub zastąpienie wycofuje to
wiązanie, które nie może pojawić się ponownie później. Własności te składają
się w całym zaakceptowanym ciągu punktów kontrolnych, włącznie z obserwacjami
niepowiązanych właścicieli. Zarejestrowane i późne ewaluacje są porównywane z
wcześniej zaobserwowanymi rejestracjami oraz ukończonymi tożsamościami
wywołań. Dostarczone punkty kontrolne wywołań muszą przestrzegać modelu faz:
anulowanie oraz nieznane dostarczenie nie mogą stać się ukończeniem. Model
dostarcza możliwą ścieżkę przejścia między punktami kontrolnymi; pominięte
fazy pośrednie nie są traktowane jako obserwacje.

Adapter sprawdza również, czy wyeksponowane odmowy wywołania i celu zachowują
granicę środowiska uruchomieniowego, rejestracji oraz odbiorcy. Natywny
predykat dopasowania przechwycenia pozostaje obserwacją: ten pakiet nie
eksponuje osobno jego wejść równości gniazd i obecności. Prywatny konstruktor
rejestracji łączy predyktor z jego migawką; sprawdzenie wyeksponowanych pól
nie dowodzi tego konstruktora ani alokatora. Oczekujące ładunki transakcji,
szeregowanie listy, wykonanie VM oraz arytmetyka ocen wymagają własnego
materiału dowodowego. Sama etykieta fazy nie może ustanowić własności przez
predykcję, obserwację i uczenie.

`verification/external/lean/check_retained_execution_export.py` odtwarza
zamrożone natywne obserwacje maszynowe względem `RetainedNative.lean`.
Sprawdza ramki powiązane ze źródłem, rozwiązane operandy, kolejność wywołań
zwrotnych, aktywne strażniki, kolejność dopuszczania, częściowe obciążenia
pracą oraz raporty konsumujące. Przerwane wywołania prymitywów zachowują swoje
zatrucie i naliczoną pracę; dla odwinięcia stosu nie wymyśla się żadnej
wartości zwracanej. Wykonania pełne i dzielone na porcje muszą współdzielić
swoje rzeczywiste źródło, semantykę oraz autorytet wejścia, zanim ich stany
końcowe i strumienie wywołań zwrotnych zostaną porównane.

`verification/external/lean/check_retained_invocation_export.py` rozszerza tę
granicę na wywołanie otaczające. Sprawdza zachowane cięcie i własność wejścia,
płatne prefiksy wiązań, niemutowalny pierwotny przydział, opłaty za dyspozycję
na usługę, zachowanie ukończonego ciała mimo odmówionej pracy wyjściowej oraz
wybrany odczyt lub przygotowaną aktualizację. Wartości wiązań i wyjścia są
odtwarzane niezależnie w Lean; klasy tożsamości alokacji oraz pośrednie
migawki opakowań są sprawdzane przez protokół ekstrakcji. Żaden z modułów
sprawdzających nie uwierzytelnia eksportera ani nie dowodzi dowolnej czystości
wywołania zwrotnego, powodzenia alokacji, niezaobserwowanego zachowania
instalacji i zatwierdzenia ani uniwersalnej poprawności natywnej.

`VerumExternalReplay/AffineService.lean` rozdziela zachowaną własność,
skonsumowany wynik oraz zatrucie. Jego ogólne prawa dowodzą, że skonsumowane
ponowienia zachowują wcześniejszy wynik i nie mogą zmienić ładunku ani
wyemitować efektów; zatrucie ma pierwszeństwo przed konsumpcją. Klasyfikacja
błędów jest niezależna od własności: terminalna awaria zasobowa konsumuje
wywołanie, natomiast zawieszenie przy niemutowalnym pierwotnym limicie
zachowuje stan bez obiecywania dalszego postępu.

Adapter wywołań zachowuje defekt stanu terminalnego oryginalnego schematu
oraz jawnie obsługuje schemat poprawiony. Poprawione ponowienia terminalne
zachowują odpowiednio `AlreadyReturned`, `Undefined` lub `Resource`, bez
powtórzonej pracy, wywołań zwrotnych ani publikacji. Odtwarzanie wiąże
normalne powroty i strażniki wejścia z afinicznym modelem cyklu życia.
Zachowane obserwacje sprawdzają ponowienia poprzez wywołanie otaczające; nie
sprawdzają one bezpośrednio skonsumowanego strażnika wywołania ani każdego
rzutowania klasyfikacji i wznawialności. Te gałęzie wymagają własnych
obserwacji natywnych. Zaliczenie tych skończonych odtwarzań nie unieważnia
również niepowodzeń w szerszym przebiegu integracyjnym producenta.

`VerumExternalReplay/RetainedNames.lean` modeluje jedno dopuszczone
porównanie lub wstawienie w wznawialnym skanowaniu dokładnych nazw. Jego
niezmiennik sprawdzonego prefiksu przetrwa dopisania do współdzielonej tabeli.
Odmówiona praca zachowuje kursor; pomyślne nazwanie rzutuje się na dokładny
interner i zachowuje injektywność między gałęziami. Wymaga to tego samego
pełnego klucza i właściciela przestrzeni nazw, serializowanych aktualizacji
typu append-only, dokładnego porównania oraz udanej alokacji. Nie dowodzi to
zgodności z natywnymi kontynuacjami bez obserwacji ich stanów.

`verification/external/lean/check_retained_names_export.py` sprawdza osobny
eksport natywnych kursorów nazewniczych po ewaluacji ciała. Przydziały zero-
i jednojednostkowe są sprawdzane względem przejścia zachowanego skanowania.
Eksport przenosi rzeczywiste tożsamości kursora i właściciela wejścia, pełne
zapytanie i wybraną wartość, natywne cięcie oraz przestrzeń nazw posiadaną
przez kursor. Chronologiczne dopisania rodzeństwa oraz przydziały pojemności
są sprawdzane względem tej samej tabeli. Brakujące migawki, podstawione klucze
oraz niezaobserwowany postęp są odrzucane. Ta granica obejmuje nazewnictwo; nie
weryfikuje ona poprzedzającej ewaluacji VM ani nie uwierzytelnia
wyeksportowanych tożsamości wskaźników. CI odtwarza oryginalne zamrożone
obserwacje natywnego kursora i odrzuca zmodyfikowaną własność wejścia, pozycje
skanowania, wyniki rodzeństwa, współdzielone tabele oraz granice pojemności.
Zachowane zapytanie musi także współdzielić rzeczywistego natywnego
właściciela wejścia i pełną zawartość z wywołaniem, które wyprodukowało
wybraną wartość.

Semantyczny adapter nabytego obserwatora modeluje sprawdzane operacje
64-bitowe, ślady zdarzeń od najstarszego do najnowszego, zapytania oraz
ustrukturyzowane wyniki. Pojemność prymitywnego śladu jest odmową zasobową;
brakujące dane to nieokreśloność semantyczna. Syntetyczne kontrole pozytywne
oraz kontrole uszkodzonego eksportu walidują sam moduł sprawdzający.
Akceptacja implementacji wymaga, aby jej rzeczywisty zamrożony eksport oraz
zarejestrowane tożsamości producenta przeszły odtwarzanie; same kontrole nie
są dowodem czasu wykonania. Granica wyklucza błąd alokatora, dowolne liczniki,
architektury 32-bitowe, poprawność uczenia oraz domyślną rejestrację.

Wersje adaptera są jawne. `AcquiredV1` zachowuje starszy format zdarzeń;
`AcquiredV2` wymaga opcjonalnego pola `pose` na każdym zdarzeniu i obsługuje
`Unit`, `Zero`, `EmptyTrace`, `Identity`, `EventPose` oraz `QueryPose`. Brak
historycznej pozy daje odmowę brakujących danych, podczas gdy obecne zero jest
wartością. Nieznane wersje, prymitywy, pola oraz nieobsługiwane kombinacje
wersji są odrzucane; nowe pola nigdy nie są wnioskowane z bieżącego żywego
stanu.

`VerumExternalReplay/SensoryPort.lean` specyfikuje niemutowalne migawki
sensoryczne jako dokładny schemat i bajty ciała przechwycone wraz z
obserwacją. Obecność portu jest częścią tożsamości interfejsu; zawartość
ładunku pozostaje zwykłymi danymi. Obecny pusty ładunek różni się od
nieobecnego portu. Odczyty zdarzeń i zapytań udostępniają te same
przechwycone bajty, a sfałszowana flaga interfejsu nie może wytworzyć
brakujących danych. Model obsługuje długość bajtową i dostęp indeksowany bez
interpretowania schematu ani odzyskiwania treści ze zwartego klucza.

Dowody zachowują przechwycone wartości przy przyszłych dopisaniach do historii
oraz ustanawiają zgodność między aktualizacjami online a odtwarzaniem po
kompletnych zdarzeniach. Instalacja odrzuca zmieniony ładunek lub obecność,
nawet gdy starsze pola skalarne się zgadzają.
`verification/external/lean/check_sensory_export.py` odtwarza zamrożone
natywne eksporty sensorycznego cyklu życia z jawną definicją `AcquiredV3`.
Format używa `sensory: true` dla obecnego portu źródłowego oraz obiektu
schemat/ciało dla przechwyconego ładunku; nieobecne porty i ładunki pomijają
to pole. Jawne wartości false, null, wartości niebędące bajtami oraz nieznane
pola są odrzucane. Adapter zachowuje sfałszowane metadane interfejsu, tak aby
model musiał odtworzyć zgłoszoną odmowę brakujących danych. Starsze adaptery
zachowują swój zamknięty słownik.

Eksporty łączone wybierają ten sam jawny adapter dla inicjalizacji, gramatyk
strukturalnych, zmaterializowanych programów, zachowanych stanów oraz
odtwarzania historii. `AcquiredV3` obsługuje również zwykłe porty bez danych
sensorycznych oraz sprawdzany prymityw `Succ`; zadeklarowanie `AcquiredV2`
nie autoryzuje tego prymitywu. Nazewnictwo strukturalne i indeksowane może
przenosić `declared_triples: null`, ale niepusta deklaracja skorelowanej
rodziny wymaga własnego adaptera. Nieznane pola pozostają błędami.

Sekcja odtwarzania fizycznego przenosi jedną definicję i łączy się z pierwszą
udaną instalacją. Weryfikacja sprawdza kompletny zainstalowany prefiks
historii, złożenie sufiksu ze stanu zainstalowanego, pełne złożenie od
inicjalizatora oraz równość zgłoszonych stanów semantycznych: żywego i
odtworzonego. Odmowy zmienionej historii zachowują kompletne żądanie
instalacji. Tam, gdzie eksport pomija cięcia instancji przed/po, nie dostarcza
dowodu zachowania żywych ramek. Wartości odtwarzania fizycznego nie mają
osobnych identyfikatorów właścicieli; równe ładunki nie ustanawiają
tożsamości nominalnej. Własność jest sprawdzana poprzez operacje cyklu życia,
które faktycznie dostarczają te identyfikatory. Te skończone sprawdzenia oraz
uniwersalne prawa modelu nie dowodzą natywnego czasu przechwytywania
urządzenia, własności alokatora ani zgodności dla dowolnych wykonań
natywnych.

`VerumExternalReplay/SignatureCatalogues.lean` oddziela niemutowalną
publikację sygnatur od specyficznego dla konsumenta wyboru wywołań
początkowego, aktualizującego i odczytującego. Tożsamość źródła oraz semantyka
wykonania muszą się zgadzać przed włączeniem jakiejkolwiek fazy. Niezgodność
portu może wykluczyć aktualizację lub odczyt przy zachowaniu inicjalizatora.
Uniwersalne prawa rzutowania zachowują kolejność oraz dokładne tożsamości
sygnatury i ciała; równe numery wersji lub równe wydrukowane programy nie
mogą zastąpić nominalnych właścicieli.

`verification/external/lean/check_signature_catalogue_export.py` niezależnie
odtwarza wyeksportowane przejścia katalogu. Sprawdza przechodzenie rodzica,
indeksy faz, tożsamość ciała, arność, opłaconą pracę, odmowę pojemności oraz
przekazanie konstruktora. Kontynuacja musi zaczynać się w zaobserwowanym
zachowanym stanie przy tym samym źródle, semantyce i portach; pojemność może
wzrosnąć przy ponowieniu. Udane przekazanie wymaga kompletnego, niepodjętego
katalogu i zmienia wyłącznie jego stan podjęcia. Błędy alokacji nie są
modelowane jako odmowy pojemności.

Raport odtwarzania oddziela sprawdzone zdarzenia katalogu od niesprawdzonych
zdarzeń publikacji, łączenia, kolejkowania, zamrażania i wykonania. Jego
skończony materiał dowodowy nie dowodzi dowolnego wykonania VM ani
dopuszczenia empirycznego. Eksport zachowuje właścicieli sygnatur i ciał, ale
nie identyfikuje każdej mutowalnej instancji biblioteki po zakończeniu
przejścia. W konsekwencji pasujące zachowane wartości stanu nie mogą
uwierzytelniać własności między odrębnymi instancjami o identycznej
zawartości.

`VerumExternalReplay/SourceCalibration.lean` modeluje kalibrację posiadaną
przez źródło, ograniczone sprawdzenia wstępne (preflight) oraz własność
przygotowanego tokena. Jego relacja reprezentacji porównuje przynależność do
wsparcia przy zachowaniu dokładnych metadanych źródła, rewizji i właściciela;
posortowane mapy natywne nie muszą równać się listom uporządkowanym według
wstawiania.

`verification/external/lean/check_source_calibration_export.py` sprawdza
zamrożone przejścia profili, typowane odmowy wstępne, niemutowalne migawki
deklaracji oraz przestoje (stuttering) usługi. Jego wersjonowany eksport
kalibracji dodaje prospektywne liczby porządkowe rezerwacji oraz tożsamości
wierszy otwierających. Istniejący model rezerwacji sprawdza, czy deklaracja
wydaje kolejną liczbę porządkową przed przyjęciem (intake), czy zachowane
próby ją zachowują oraz czy obserwacje fizyczne nie alokują ani nie zwracają
spojrzenia (look). Wiersze otwierające muszą podążać za zamrożoną granicą
kalibracji w kolejności źródeł. Starszy schemat pozostaje ścisły i nie
dostarcza takiego materiału dowodowego. Są to rzutowania widocznych
właścicieli odkrycia; nie ustanawiają one globalnego rejestru ryzyka,
rzeczywistej tożsamości alokacji ani wierności ładunku wiersza. Stany
początkowe są dostarczanymi granicami. Raport osobno identyfikuje brakujące
rzutowania warstwy cięć, przygotowane tokeny oraz kręgosłupy materializatora:
sama zgodność profili nie może ustanowić własności ani przyczynowości tych
operacji. Logiczne rozliczanie pracy nie dowodzi dokładnego przejścia
migawki. Sprawdzenia te ustanawiają skończoną zgodność dla podanego
rzutowania, bez dowodzenia kompletnej agendy obserwatora ani poprawności
statystycznej.

`VerumExternalReplay/ActionCapture.lean` rozdziela obserwację wyniku akcji
od późniejszej obserwacji wznowionych narodzin. Każda z nich ma niezależną
opcjonalną obecność; brakujących danych terminalnych nie można zrekonstruować
ze stanu bieżącego lub wznowionego. Nieudana akcja może dostarczyć wynik
wyłącznie wtedy, gdy jej stan terminalny należy do tej samej operacji akcji
i ma zakres akcji. Pierwotna awaria, wraz z jej szczegółem diagnostycznym,
pozostaje awarią. Dane wznowione wymagają pomyślnego wyniku terminalnego ze
wznowieniem; nie zamieniają nieudanego restartu w sukces.

Kompletny cel semantyczny zachowuje zaobserwowany rodzaj wyniku oraz dokładne
bajty schematu/ciała. Status wznowienia jest osobny. Następnik kontynuujący
stanowi wynik dla zwykłego kroku lub odmowy, odrębne narodziny dla udanego
restartu i jest nieobecny po awarii lub zatrzymanym stanie terminalnym.
Strażnik następnika porównuje dokładnie dwie obecne obserwacje. Przejście z
brakującymi danymi nie ustanawia równości i nie dostarcza brakujących bajtów.

Model zachowuje cięcie dyspozycji oraz obserwację sprzed akcji osobno od
ukończenia. Odrzuca dołączenie dla innej akcji i wyprowadza zapytanie
wyłącznie z zachowanego żądania. Rozpoczęcie wywołania czyści jego
poprzednie gniazdo przechwytywania, włącznie z sytuacją, gdy wartość akcji
się powtarza. Żądanie zachowuje pełną wartość akcji; zapytanie sensoryczne
używa jawnie dostarczonego kodera bajtowego. Nie dowodzi to injektywnej
serializacji dowolnych typów akcji.

`VerumExternalReplay/ActionTargetWire.lean` koduje rodzaj wyniku oraz oba
sensoryczne pola ograniczone długością. Jego dekoder jest lewą odwrotnością
dla pól, których długości mieszczą się w 64-bitowych liczbach całkowitych
bez znaku, co dowodzi, że równe kodowania implikują równe cele semantyczne.
Każda pomyślna materializacja dekoduje się do oryginalnego celu i mieści się
w jawnej pojemności całkowitej w bajtach. Obsługiwany jest pełny alfabet
bajtowy; puste pola pozostają odrębne od nieobecnych obserwacji. Powodzenie
alokacji natywnej jest osobnym zobowiązaniem.

`verification/external/lean/check_action_capture_export.py` odtwarza
zamrożone, ustrukturyzowane obserwacje konstruktora i wykonania. Sprawdza
akceptację konstruktora lub dokładną odmowę, każde zwrócone pole
przechwycenia, bajty celu lub odmowę brakujących danych, wysłaną akcję o
wartości bajtowej, zachowane zapytanie sensoryczne sprzed akcji oraz
rzeczywiste bajty przyjęcia. Etap, kontekst i przyczyna awarii są zachowywane
jako dane. Współdzielony moduł ładujący JSON odrzuca duplikaty kluczy oraz
stałe liczbowe spoza JSON, takie jak `NaN` i `Infinity`, także w metadanych
poza rzutowaniem modelu. Dekoder odrzuca nieznane pola, niejednoznaczne
wyniki oraz obserwacje pojemności alokatora, dla których ten eksport nie
dostarcza materiału dowodowego.

Te skończone obserwacje nie dowodzą natywnego czasu przechwycenia, zgodnej z
prawami równości dla dowolnych typów akcji, rzeczywistego czyszczenia
gniazda, wywołań strażnika następnika ani fizycznej wierności adaptera.
Odpowiadające im ogólne prawa modelu pozostają warunkowe wobec tych
zobowiązań implementacyjnych. Ani format przewodowy (wire), ani odtwarzanie
nie ustanawiają reguły decyzyjnej nad prognozami ani normalizacji nad
zapamiętanym podzbiorem możliwych wyników.

`verification/external/lean/check_joint_export.py` przyjmuje osobny eksport
producenta łączonego. Przelicza oryginalny inicjalizator i raport wykonania,
stan prefiksu odbiorcy, przejście rozwidlenia oraz pełne odtwarzanie. Sprawdza
zachowane potwierdzenie definicji nominalnej, spójność oryginalnej
rodziny/indeksu/spojrzenia oraz dokładną arytmetykę opłat Uniform lub Kraft,
zachowując zadeklarowany autorytet kandydata. Duże liczby całkowite natywne
zachowują swoją kanoniczną reprezentację dziesiętną; nigdy nie są
zaokrąglane do rangi zmiennoprzecinkowej ani o rozmiarze maszynowym.
Strukturalne słowa kodowe i metadane profilu dopuszczenia są zachowywane
jawnie. Oryginalny schemat łączony zachowuje te słowa bez twierdzenia o
zgodności programów. Schemat świadka strukturalnego zawiera rzeczywiste
niemutowalne katalogi, posiadane adresy, natywne zdekodowane adresy oraz oba
zmaterializowane programy. `VerumExternalReplay/StructuralNames.lean`
niezależnie przelicza dekodowanie o długości gamma i stałej szerokości,
kodowanie oraz materializację. Odtwarzanie sprawdza kompletne katalogi,
zakresy operandów, wybrane korzenie oraz przechwycone biblioteki, a następnie
wiąże wyniki z nabytymi programami inicjalizatora, aktualizacji i odczytu.
Nazwy przechodzące dekodowanie w tym samym niemutowalnym katalogu mają
unikatowe adresy strukturalne. Sprawdzenia te nie dowodzą zgodności
indeksów wyliczenia, liczności gramatyki, sumowalności Krafta, dokładnych
kosztów licznika audytu, dopuszczenia statystycznego ani ewaluacji opłat
zmiennoprzecinkowych. Świeża zaufana deklaracja jest nową przesłanką
producenta, a nie dowodem niezależności od wcześniejszego materiału
dowodowego. CI odtwarza również zamrożony eksport natywny ze zwykłej
automatycznej akwizycji, sprawdzając jego oryginalny inicjalizator,
zachowane potwierdzenie autorytetu, historię odbiorcy oraz zgodność
rozwidlenia/stanu żywego/pełnego odtwarzania. Długie historie składają
równości przejść sprawdzone przez jądro bez powiększania limitów dowodu.
Ten materiał dowodowy obejmuje zidentyfikowanego producenta i wyeksportowane
obserwacje; same kontrole syntetyczne nie ustanawiają zgodności natywnej, a
łączone zachowanie odczytu nie jest tutaj eksportowane.

`CompositionalFamily` dowodzi dokładnej liczności dla wolnej od duplikatów
skończonej przestrzeni alternatyw instrukcji, wyborów operandów, nazw
programów potomnych oraz rejestrów wyjściowych. Gałąź (branch) obejmuje obie
rodziny potomne; złożenie (fold) obejmuje swoją pełną rodzinę ciała.
Liczności wykorzystują iloczyny i sumy bez wyliczania każdej nazwy.
Zależności muszą poprzedzać swoją deklarację nadrzędną, a powtórzeni
właściciele, brakujące dzieci oraz niezgodne szerokości ciał są odrzucane.
Dodany warunek gałęzi musi mieścić się w natywnej szerokości indeksu
wejściowego, nawet gdy rodzina potomna jest pusta. Przed rzutowaniem arności
ogólny sprawdzony konstruktor weryfikuje unikatowe tożsamości prymitywów,
unikatowe wartości literałów oraz niepusty zbiór alternatyw instrukcji. Jego
specyfikacja dowodzi zarówno warunków akceptacji, jak i odrzucenia. Odrębne
prymitywy mogą współdzielić arność; przechwycone wywołania pozostają odrębnymi
alternatywami nawet wtedy, gdy ich ciała są równe, zgodnie z natywnym
kontraktem deklaracji. `check_compositional_census.py` sprawdza ten spis
deklaracji oraz mianownik opłaty Uniform look względem zamrożonego
natywnego eksportu akwizycji. Jego kodek źródłowy zachowuje tożsamości
prymitywów producenta oraz kompletne wartości Bit/Sequence i waliduje
strukturę przechwyconych programów. Inne słowniki prymitywów i wartości
wymagają własnego kodeka powiązanego ze źródłem. Sprawdzenia te nie dowodzą,
że przechwycone programy wykonują się pomyślnie, ani nie dowodzą odwzorowania
z natywnych indeksów wyliczenia na słowa kodowe, poprawności kodeka słów,
wykonania Branch/Fold w VM, ograniczeń zasobowych ani jakości akwizycji.
Wymagają one osobnego materiału dowodowego zgodności.

`DeclarationCoverage` dowodzi pokrycia skończonych leksykalnych drzew
programów nad ustalonym, zwalidowanym alfabetem prymitywów i literałów.
Oblicza osobne ograniczenia dla liczby instrukcji na ciało, głębokości
zagnieżdżenia oraz szerokości wejścia potomka. Każde poprawnie uformowane
drzewo należy do warstwowej rodziny deklaracji przy dowolnych ograniczeniach
spełniających te wymagania. Oba ciała gałęzi są wybierane niezależnie z ich
współdzielonego katalogu potomków; złożenia wymagają portów akumulatora oraz
elementu. Sprawdzenie przynależności zachowuje zakresy operandów, niepuste
ciała, wybrane wyjścia oraz dokładne szerokości potomków, a jego twierdzenie
o poprawności wyklucza źle uformowane drzewa. Twierdzenie to dotyczy
matematycznego schematu deklaracji. Natywne sprawdzenia przepełnienia
konstruktora, limity retencji i alokacji, zmiana nazw i materializacja
indeksów biblioteki, przejścia kursora oraz postęp harmonogramu wymagają
osobnych dowodów zgodności. Zwiększanie ograniczeń matematycznych nie dowodzi,
że skończona maszyna potrafi skonstruować lub przeszukać wynikową deklarację.

Zachowane natywne testowe dane wejściowe cyklu życia sprawdzają odmowy obcych
i nieaktualnych zatwierdzeń, udane zatwierdzenie, zachowane i bieżące odczyty,
instalację i odtwarzanie odbiorcy, strukturalne błędy instalacji oraz
dokładne nazewnictwo między rozwidleniami. Sprawdzają także kanoniczne
wyczerpanie budżetu oraz pojemność nabytego śladu przez rzeczywistą granicę
odmów czasu wykonania. CI odtwarza te obserwacje względem modelu i odrzuca
mutacje przywracające błędne klasyfikacje odmów. Akceptacja ta należy do
zidentyfikowanego zamrożonego producenta; późniejsze zmiany źródła wymagają
nowego materiału dowodowego, a niepowiązane awarie regresji natywnych
pozostają odrębne.

`verification/external/lean/check_physical_read_export.py` odtwarza
zachowane natywne odczyty i zatwierdzenia na zmierzonych granicach
fizycznych. Sprawdza chronologicznego właściciela i cięcie, pełne wyniki
zapytań/aktualizacji oraz raporty wykonania, wcześniejsze porty zdarzeń,
przejścia przestrzeni nazw oraz zachowanie tabeli terminalnej. Zapytania
hipotetyczne są sprawdzane jako zapytania; zgodność fizyczna wymaga ponadto
odczytu, którego pełne porty i nazwa odpowiadają zmierzonemu stanowi
poprzedzającemu lub następnikowemu. Surowy klucz `Next` korpusu oraz nabyta
nazwa tabeli przejść są sprawdzane osobno. Wynik `End` nie może mieć
następnika w tabeli, nawet jeśli środowisko uruchomieniowe wznowiło już
kolejny epizod.

CI zachowuje kompletne zamrożone obserwacje następnika i stanu terminalnego
w bezstratnie skompresowanych danych testowych (fixtures). Ich proweniencja
rejestruje oryginalny eksport, zwarty JSON, plik binarny producenta oraz
skróty źródła. Fakty długich śladów są dowodzone z kompletnych list zdarzeń,
kompilowane raz w prywatnej migawce modelu i importowane przez ograniczone
partie twierdzeń; każde wygenerowane twierdzenie przechodzi ten sam audyt
aksjomatów.

Schemat `synarc-physical-observer-read-v2` wymaga jawnych metadanych dolnego
prefiksu. Bieżący moduł sprawdzający akceptuje zaobserwowany pierwszy poziom
bez dolnych poziomów ani słownika warstw, sprawdza, czy poziom istnieje i
używa bazowej epoki wejścia, oraz dowodzi, że każde zapytanie i wejście
aktualizacji równa się swojej surowej obserwacji. Niepuste prefiksy wymagają
dodatkowego materiału dowodowego rzutowania i są odrzucane. Starszy schemat
nie akceptuje tych nowych pól ani nie wnioskuje ich wartości. Każda korekta
schematu zastosowana do zamrożonego eksportu rejestruje zarówno oryginalny,
jak i pochodny skrót oraz zachowuje każdą obserwację.

Wyszukiwanie wyników zidentyfikowanego zamrożonego producenta dopasowuje
kompletną tożsamość próbki, epokę, czas i zdarzenie oraz odrzuca wielokrotne
pasujące rekordy. Stanowi to audyt przypiętego źródła producenta, odrębny od
odtwarzania przez jądro jego wyeksportowanych obserwacji. Skończone
odtwarzanie nie dowodzi pierwotnego dopuszczenia budżetu pracy, ogólnej
wierności rzutowania dolnego prefiksu, dowolnej wierności świata ani
wycofania (retirement). Późniejsze zmiany producenta wymagają nowego
zamrożonego odtwarzania; zaliczenie tych obserwacji nie implikuje, że
niepowiązane regresje natywne przechodzą.

`VerumExternalReplay/ObserverRetirement.lean` specyfikuje warunkowe
wycofanie częściowego nabytego obserwatora. Jedynie potwierdzenie
semantycznej nieokreśloności należące do bieżącej instancji i cięcia może
usunąć zawodzącego obserwatora oraz jego zależny sufiks. Poprzedni słownik
i epoka są przywracane, podczas gdy przetrwały prefiks zachowuje swoje
bieżące stany obserwatorów. Przechowywanie potwierdzeń jest ograniczone, a
ponowienia zużywają jeden współdzielony, ściśle malejący przydział pracy.

Wycofanie zachowuje kompletny dostarczony mu rekord fizyczny. Przed akcją
wspiera to ponowienie wyboru i przygotowania, gdy poprzedni język nadal je
dopuszcza w ramach pozostałego budżetu. Po akcji dostarczony rekord musi już
zawierać zatwierdzoną akcję i wynik. Kontynuacja tworzy krawędź tylko wtedy,
gdy oryginalne cięcie rzutuje się dokładnie w przywróconej epoce, a kolejna
wartość jest określona przez przetrwałych zatwierdzonych obserwatorów.
Wyczerpanie zasobów oraz odmowa z obcego źródła nie stanowią semantycznych
kontrprzykładów. Są to warunkowe prawa modelu: wierne potwierdzenia,
atomowe przejścia natywne, rekordy fizyczne oraz rzeczywiste rozliczanie
pracy wymagają zamrożonego materiału dowodowego implementacji. Same kontrole
modelu nie ustanawiają tej zgodności.

`check_retirement_export.py` sprawdza kontrakt graniczny
`synarc-observer-retirement-v1`. Jego producent musi niezależnie wykonać
migawkę wejścia żywej próby, punktu bezpośrednio przed pierwszą mutacją
reprezentacji oraz wyjścia. Migawka sprzed zatwierdzenia obejmuje zatem
wszelkie poprzedzające aktualizacje przetrwałych dolnych obserwatorów.
Zarówno pomyślne potwierdzenia, jak i odmowy zasobowe są porównywane z tymi
obserwacjami; potwierdzenie nie może dostarczać własnego materiału dowodowego
przed/po. Moduł sprawdzający odtwarza typowany wynik `Undefined`, porównuje
rzeczywiste tożsamości instancji/stanu oraz porty fizyczne, zachowuje
bieżący prefiks i zatwierdzony wynik oraz sprawdza kompletny dziennik
typu append-only z ważonymi opłatami gniazd. Praca zużyta przed późniejszą
odmową pozostaje zużyta. Model używa długości dziennika jako swojej logicznej
rewizji; osobne porównania sprawdzają natywną tożsamość cięcia. Pokrycie
natywne jest raportowane osobno dla `BeforeAct`, `AfterAct` oraz niepustych
przetrwałych prefiksów. CI zachowuje zamrożony eksport natywny obejmujący
obie granice akcji, odmowy zasobowe oraz zaawansowanego przetrwałego dolnego
obserwatora. Jego oryginalne bajty odtwarzają się względem modelu, włącznie
z niezależnymi cięciami sprzed zatwierdzenia. Mutacje syntetyczne sprawdzają
zachowanie przy odrzuceniu. Ten skończony materiał dowodowy nie dowodzi
poprawności dla dowolnych wykonań ani nie zastępuje przeglądu punktów
zaczepienia migawki producenta.

`VerumExternalReplay/CommonDescriptionCost.lean` dowodzi dokładnego prawa
szeregowania dla ustalonego korpusu i interpretacji kodowania: minimalizacja
całkowitego kosztu opisu jest równoważna maksymalizacji wspólnego zysku
kodowania pomniejszonego o własną opłatę za nazwę kandydata. Niewybrane
koszty kontekstu znoszą się tylko wtedy, gdy pozostają niezmienione; opłaty
za dziedzinę i nazwę pozostają płatne. Dowód używa dokładnej uporządkowanej
grupy addytywnej, a nie reasocjacji zmiennoprzecinkowej. Poprawna ewaluacja
logarytmów, wspólne tożsamości korpusu i alfabetu, materiał dowodowy
dopuszczenia oraz natywna zgodność oceniania pozostają odrębnymi zobowiązaniami.

`VerumExternalReplay/EnumerableMass.lean` specyfikuje dokładną alokację dla
przeliczalnej rodziny bez wymagania jej całkowitej liczności. Księga
pozostałej masy ogranicza każdą skończoną sumę częściową; niezależnie
opłacane wagi spojrzeń (looks) wynoszą `1 / ((j + 1) * (j + 2))`. Połączenie
masy programu i spojrzenia zachowuje to ograniczenie. Dla nazwy prefiksowej
o długości `L` przydzielona masa wynosi dokładnie
`1 / (2^L * (j + 1) * (j + 2))`. Niepoprawne lub nieużyte słowa nie
redystrybuują swojej masy, a powtórzone pomiary wymagają odrębnych płatnych
nazw spojrzeń.

Model arytmetyczny w `VerumExternalReplay/ExactMass.lean` używa dodatnich
mianowników całkowitych oraz dokładnego mnożenia na krzyż. Składanie kodeków
zachowuje zarówno zdekodowane wartości, jak i nieprzeczytane sufiksy. Osobny
świadek wyliczenia dostarcza stabilny indeks dla każdego kodu, dokładne
dekodowanie oraz skończoną pracę skumulowaną potrzebną do jego osiągnięcia
w miarę wzrostu budżetu. Sama dodatnia masa nie dowodzi sprawiedliwego
szeregowania. Przesłanką jest prawo dekodera na poziomie interfejsu.
Konkretne natywne certyfikaty dowodowe w
[`check_prefix_codes.py`](https://github.com/verum-lang/verum/blob/main/verification/certificates/check_prefix_codes.py)
wyprowadzają dekodowanie zachowujące sufiks oraz bezprefiksowość dla
binarnych drzew analizy składniowej z jawnym odrzucaniem, włącznie z polami
o stałej szerokości, odrzuconymi lukami porządkowymi, odcięciami gamma oraz
drzewami kontynuacji zależnymi od wartości. Wyprowadzają podprawdobieństwo
Krafta, dokładną niewydaną masę gamma, ceny skonkatenowanych słów oraz
skończoną sumę i ogon opłaconych spojrzeń. Te same termy dowodowe są
sprawdzane niezależnie w Lean z pustymi listami aksjomatów. Są to certyfikaty
przenośne, a nie dodatkowe taktyki dowodów źródłowych Verum ani ogólna
translacja Rust.

Dla wyemitowanego nagłówka gamma/opcode i dowolnej reszty certyfikaty
dowodzą dokładnej długości `1 + opcodeWidth + 2*high + restLength`. Jego
obowiązkowe minimum daje optymistyczne ograniczenie ceny diadycznej. Pełne
wyemitowane słowo nadal wyznacza opłatę kandydata; ograniczenie nagłówka nie
może zastąpić tej opłaty.

[`check_prefix_export.py`](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_prefix_export.py)
odtwarza kompletne zamrożone natywne katalogi, słowa kodowe oraz
zmaterializowane ciała względem niezależnego parsera strukturalnego. Sprawdza
leksykalną kolejność potomków Branch/Fold, pola rekurencyjnego
przodka/członka/arności, dowolne nieprzeczytane sufiksy oraz dokładne ceny.
Raporty odróżniają rzeczywiste wybrane kontrole od nieużywanych wpisów
katalogu oraz łączne potwierdzenia kandydatów od samodzielnie wyliczonych
składników. Zmiana właściciela, kolejności potomków, ciała, słowa, krawędzi
rekurencyjnej lub ceny jest odrzucana. Natywne obserwacje pracy są sprawdzane
pod kątem spójności arytmetyki i przydziału; nie jest to ogólne twierdzenie
o kosztach ani dowód fizycznej własności wskaźników.

Uniwersalne prawa kodowania oraz skończone obserwacje natywne mają różne
zakresy. Ogólna zgodność między kodekiem w Rust a jego modelem, wyczerpujące
przechodzenie, rekurencyjne wykonanie VM, natywna integracja ograniczenia
otwarcia oraz kalibracja statystyczna pozostają odrębnymi zobowiązaniami.
Protokół prefiksowy nie reinterpretuje zachowanych nazw skończenie
jednostajnych.

[Sklasyfikowana masa zdarzeń](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/ClassifiedMass.lean)
ogranicza prawdopodobieństwo celu z rozłącznych zbiorów poprawnie
sklasyfikowanych ukończonych wyników: dolnym końcem jest masa, o której
wiadomo, że spełnia cel; górnym końcem jest jeden minus masa, o której
wiadomo, że go nie spełnia. Nieznana, źle uformowana, nieodwiedzona lub
niekończąca się praca nie uzasadnia renormalizacji tych mas. Dokładny model
wymierny dopuszcza dowolne ukończenie celu spoza nośnika, które mieści się w
pozostałym budżecie masy. Dodanie materiału dowodowego klasyfikacji lub
świeżych unikatowych nazw przy niezmienionych starych wagach zawęża
przedział. Dolny koniec leżący ściśle powyżej górnego końca innej akcji
ustanawia ścisłe uszeregowanie jednokrokowe.

[Częściowe procesy STOP/BIT](https://github.com/verum-lang/verum/blob/main/verification/external/lean/VerumExternalReplay/PartialStop.lean)
dostarczają wag ukończonych zdarzeń dla przyczynowych jąder binarnych,
których masa wychodząca wynosi co najwyżej jeden. Zamrożony bank KT z
częściowym selektorem jest jednym z takich jąder: nieokreślone wybory dają
wkład zero bez warunkowania pozostałych ścieżek. Każde skończone cięcie
wylicza kompletne bloki zakończone końcowym STOP, ma unikatowe nazwy oraz
całkowitą masę co najwyżej jeden i zyskuje masę monotonicznie w miarę wzrostu
cięcia. Ustalona dodatnia szerokość bloku czyni spłaszczone nazwy przewodowe
injektywnymi. Wagi te mogą bezpośrednio zasilać prawa zdarzeń
sklasyfikowanych. Odwzorowanie natywnej odmowy lub braku zakończenia na
nieokreślony wybór, wierna analiza składniowa oraz czystość selektora nadal
wymagają zgodności implementacji; twierdzenie nie dowodzi zakończenia prawie
na pewno ani wykonywalnej procedury rozstrzygającej dla rozbieżności.

Są to wielokrotnego użytku prawa modelu w Lean. Wagi ukończonych zdarzeń,
wierne i czyste wywołania zwrotne klasyfikacji oraz zgodność między wyuczoną
prognozą a dynamiką fizyczną pozostają przesłankami. Ograniczenia
przeszukiwania prefiksów nie mogą dostarczać masy ukończonych zdarzeń.
Semantyka miary nieskończonej oraz natywna zgodność implementacji wymagają
osobnych dowodów.

`VerumExternalReplay/CanonicalProduct.lean` dowodzi, kiedy dokładny iloczyn
wymierny może pominąć drugi przebieg normalizacji po skróceniu na krzyż.
Oba wejścia muszą mieć już względnie pierwsze licznik i mianownik; wynikowa
para równa się wówczas dokładnie w pełni znormalizowanemu zwykłemu
iloczynowi. Obsługiwane są zerowe liczniki, natomiast dzielenie wymaga
dodatniego dzielnika. Kanoniczny świadek przenoszony przez akumulator
zachowuje ten niezmiennik w trakcie iloczynów. Surowe ułamki nie mogą nabyć
tego świadka bez normalizacji lub dowodu. Ścisłe porównania zachowują swój
dokładny wynik. Model dowodzi także zakończenia i poprawności dokładnej
redukcji reszty euklidesowej, włącznie z początkowym sortowaniem operandów
oraz szybką ścieżką jednostkową. Zastosowanie tych praw do natywnej funkcji
pomocniczej arytmetyki nadal wymaga sprawdzenia jej konstruktorów, granic
mutacji oraz zachowania przy błędach; samo twierdzenie arytmetyczne nie
dostarcza ograniczenia czasu wykonania.

`VerumExternalReplay/AdditiveTraversal.lean` dowodzi wyczerpującego
przeszukiwania iloczynu według sumy kosztów składowych. Każda warstwa kosztów
musi być skończona, nie może zawierać duplikatów i musi dokładnie opisywać
swoją przynależność. Każda dopuszczona krotka należy wówczas do jednego
koszyka i jest osiągana w skończonym prefiksie, nawet dla nieskończonych
wsparć. Skończone wsparcia mogą mieć różne rozmiary lub być puste. Instancja
diadyczna pozostawia liczbę porządkową zero osobno i grupuje dodatnie liczby
porządkowe w `[2^(e-1), 2^e)`; obcięcie zachowuje pierwotne wartości
składowych. Pozycja przejścia nie zastępuje istniejącej nazwy ani alokacji
prawdopodobieństwa. Są to gwarancje wyliczenia, a nie ograniczenia natywnego
czasu wykonania lub pracy; wznawialna implementacja musi osobno zachowywać
swój kursor oraz proweniencję.

`VerumExternalReplay/RectangularNames.lean` zachowuje oryginalne nazwy, gdy
skończony iloczyn prostokątny zmienia kolejność obsługi. Maksymalna
współrzędna składowej wybiera powłokę; obcięte rozmiary pudełek oraz jawna
kolejność rozstrzygania remisów definiują oryginalną rangę. Dekodowanie
przez wyszukiwanie binarne i rangowanie są wzajemnymi odwrotnościami w swoich
poprawnych dziedzinach, a różne poprawne krotki mają różne nazwy. Nazwy spoza
zakresu oraz puste iloczyny są odrzucane. Dowody używają nieograniczonych
liczb naturalnych; implementacje na słowach maszynowych wymagają ponadto
reprezentowalnej arytmetyki pośredniej. Licznik usługi nie może zastąpić
oryginalnej nazwy, a następna nazwa kursora nie identyfikuje już
zachowanego materializatora. Własność w czasie wykonania oraz zgodność pauz
wymagają osobnego materiału dowodowego.

`VerumExternalReplay/ExactCardinality.lean` dowodzi zachowania skończonych
liczności strukturalnych, gdy ukończone wyniki są zapamiętywane według
niemutowalnej tożsamości właściciela. Malejąca ranga zależności konstruuje
unikatową liczność dla acyklicznego grafu deklaracji. Powtórzone odwołania
nadal wnoszą niezależne czynniki wyboru: gałąź używająca tego samego potomka
dwukrotnie wnosi kwadrat jego liczności. Równe liczności nie czynią odrębnych
właścicieli zamiennymi.

Pule operandów obejmują wejścia, literały oraz wcześniejsze rejestry.
Przycięcie alternatywy o dodatniej arności wymaga zerowej puli operandów na
każdej reprezentowanej pozycji; alternatywy zeroargumentowe zachowują swoją
pojedynczą pustą krotkę operandów. Puste języki potomne zwracają zero bez
wpisu pamięci podręcznej. Publikacja udostępnia wyłącznie ukończoną liczność,
a indukcja po publikacjach zachowuje dokładność. Rekurencja obejmuje wybór
rejestru wyjściowego dla każdego niepustego ciała. Są to prawa modelu na
poziomie arytmetyki i ukończenia. Zamrożone testy natywne sprawdzają
konkretny spis, ponowne użycie oraz zachowanie przy odmowie; nie dowodzą
one uniwersalnej natywnej bijekcji wyliczenia, ograniczonego opóźnienia
bigint ani postępu alokacji.

`check_dyadic_ownership_export.py` sprawdza wyeksportowane skończone
diadyczne rzutowanie własności względem modeli oryginalnych nazw oraz
przechodzenia addytywnego. Każdy wydany wybór ma jednego zachowanego
właściciela; oczekująca nazwa wyliczenia jest odrębna od wydanej pracy.
Sprawdzenia zachowują tożsamość inicjalizatora podczas wstrzymania
materializacji, wymagają ewaluowanej pracy przed promocją oraz zachowują
zgłoszoną odmowę podczas przenoszenia pracy do zbioru nieznanych. Kroki
o zerowej pracy oraz rozszerzenia pojemności zachowują wyeksportowany stan.
Format jest jawnie wersjonowany i nie cofa się do interpretacji rodziny
skorelowanej.

Bogatszy format własności sprawdza ponadto tożsamość inicjalizatora poprzez
promocję, dokładne tożsamości przeszukiwania i źródła podczas materializacji
oraz razem autorytet, indeks i mianownik opłaconego spojrzenia. Typowane
powody zatrzymania odróżniają niedobór pracy od niemutowalnego limitu
dyspozycji; wznawialność zależy również od zachowanego stanu wykonania.
Jawne operacje odmówionego ponowienia zachowują zachowany stan. Rozszerzenia
pojemności przyjmują maksimum istniejącego limitu i żądanego przydziału,
zatem mniejszy przydział nie wywołuje skutku. Zaparkowany właściciel i odmowa
muszą pozostać nienaruszone lub przenieść się razem do zbioru nieznanych;
ukończony kandydat nie może cofnąć się do wcześniejszego materializatora.
Brakujące pola wymagane odrzucają sprawdzenie zamiast wybierać starszą
interpretację. Nieprzejrzysty tekst diagnostyczny nie jest używany jako
semantyka VM.

Format z autorytetem proweniencji zachowuje również dokładnego właściciela
gramatyki oraz jej autorytet źródłowy poprzez materializację, promocję
kandydata oraz rejestrację członków. Zachowana gramatyka odwzorowuje się na
jeden niemutowalny autorytet; różne gramatyki mogą współdzielić autorytet.
Autorytety źródła i proweniencji używają jednej przestrzeni nazw tożsamości,
podczas gdy tożsamości gramatyki, przeszukiwania, inicjalizatora i opłaconego
spojrzenia pozostają odrębne. Proweniencja musi istnieć przed inicjalizacją
i nie może zniknąć po jej zachowaniu. Brakujące pola nie wybierają starszego
formatu.

Te wiązania dotyczą tożsamości autorytetów. Dokładna tożsamość obiektu
proweniencji oraz jego powiązanie z wykonywalną definicją, zdarzenia
alokacji/płatności spojrzeń oraz prywatne potwierdzenia wywołań pozostają
odrębnymi zobowiązaniami. Wykonanie zamrożonego testu natywnego i sprawdzenie
jego wyeksportowanego rzutowania nie dowodzi poprawności każdego wykonania
w czasie uruchomienia.

`VerumExternalReplay/AcquisitionScheduling.lean` rozdziela adresy deklaracji,
opłacone otwarcia oraz tury usługi. Jego wyliczenie diagonalne osiąga każdą
skończoną dodatnią głębokość i rundę dowodową. W rzutowaniu kolejki na
stabilne posiadane tożsamości prób wpis mający `k` poprzedników jest wybierany
w ciągu `k + 1` tur usługi, gdy nowe zgłoszenia i nieukończone próby
wchodzą na koniec kolejki. Jedynie otwarcie zużywa opłacone spojrzenie;
nieotwarte źródło odroczone z powodu zasobów otrzymuje bieżące spojrzenie,
gdy ostatecznie zostanie otwarte. Odmowa zasobowa nie dostarcza negatywnej
oceny semantycznej.

Ustalona runda źródłowa zachowuje nominalne tożsamości właścicieli nawet
wtedy, gdy zmieniają się ich pozycje w pamięci. Gdy każdy zaplanowany
właściciel jest nadal dostępny, wybór zwraca dokładnie zamrożony prefiks
listy; nowi przybysze czekają na następną rundę. Utrata właściciela odrzuca
wybór zamiast zastępować go lub pomijać.

Trwałe przeszukiwanie naprzemiennie przeplata nieprzerwany front z kursorem
ponownych odwiedzin. Rewizje profilu zastępują kursor ponownych odwiedzin
bez resetowania tej tury ani frontu. Dla kursora, którego pomyślny następnik
zwiększa jego rangę o jeden, `n` ukończonych deklaracji przesuwa rangę
frontu o co najmniej `floor(n / 2)`, nawet przy przeplataniu rewizjami i
zawieszeniami. Deklaracja liczy się wtedy, gdy jej adres i następnik są
zachowane: otwarcie może następnie wyczerpać pracę. Ponowienie istniejącego
adresu, odrzucony następnik oraz zwykłe odpytanie usługi nie liczą się jako
nowe deklaracje.

Gdy kursor ponownych odwiedzin jest dostępny, liczba jest dokładna:
rozpoczęcie od tury frontu daje `ceil(n / 2)` postępów frontu, natomiast
rozpoczęcie od tury ponownych odwiedzin daje `floor(n / 2)`. Rewizje
zachowują fazę; zawieszenia zachowują cały stan. Przesłanka dostępności ma
znaczenie: bez kursora ponownych odwiedzin ścieżka zapasowa może przesuwać
front w obu turach. Są to liczby ukończonych deklaracji, a nie ograniczenia
liczby wywołań czy czasu wykonania.

Zastosowanie tych ograniczeń wymaga zachowanej własności, zgodnych profili
przyjęcia, powracających wywołań zwrotnych, użytecznej pracy po
przechwyceniu i trasowaniu oraz wystarczającej pracy atomowej lub
rzeczywistych kontynuacji VM. Rzutowanie szeregowania nie dowodzi, że te
zasoby staną się dostępne ani że zarchiwizowane ładunki kontynuacji pozostaną
nienaruszone. Ukończenie przyjęcia deklaracji wymaga również rzeczywistych
nadchodzących obserwacji; sama sprawiedliwość CPU nie może ukończyć
zbierania. Ograniczenie nie dowodzi ani szybkości akwizycji, ani
nieskończonego przechowywania w stałej pamięci, ani zgodności natywnego
harmonogramu. `check_acquisition_scheduling.py` sprawdza dowody i odrzuca
zmienione twierdzenia dotyczące zastępowania właścicieli, resetów frontu,
odmów zasobowych, cen oraz przechowywania.

`VerumExternalReplay/FiniteDecoder.lean` dowodzi empirycznego ograniczenia
dla ustalonej reprezentacji na skończonej etykietowanej kohorcie. Jeśli
`n[z,y]` zlicza obserwacje o wartości reprezentacji `z` i etykiecie `y`,
żaden deterministyczny dekoder tej reprezentacji nie może poprawnie
oznakować więcej niż `sum_z max_y n[z,y]` obserwacji. Konstruktywnie wybrana
etykieta większościowa w każdym włóknie osiąga to ograniczenie. Wszelki stan
dekodera lub historia używana do rozróżniania obserwacji muszą być zawarte
w reprezentacji. Powtórzone obserwacje zachowują swoją krotność; sprzeczne
etykiety w jednym włóknie uniemożliwiają idealne dekodowanie nawet wtedy,
gdy samo surowe wejście zostało zachowane.

Jeśli zgrubna reprezentacja faktoryzuje się przez dokładniejszą, każdy
zgrubny dekoder można podnieść do dokładniejszej reprezentacji, więc jego
najlepsza osiągalna liczba trafień nie może zmaleć. Opisuje to dostępne
rozróżnienia, a nie to, czy uczący się agent je nabędzie lub wykorzysta.
Dowód wymaga wiernego kodowania rzeczywistych klas równości kohorty oraz
skończonej dziedziny etykiet. Nie certyfikuje on natywnego ekstraktora ani
nie ekstrapoluje dokładności treningowej na nowe obserwacje.
`test_finite_decoder.py` sprawdza konstruktywny graf dowodu i odrzuca
ograniczenia odrzucające powtórzenia, odwracające uściślenie lub
przenoszące wynik specyficzny dla kohorty na niewidziane dane.

`VerumExternalReplay/CategoricalPrediction.lean` dowodzi dokładnej
predykcji Dirichleta z połówkowymi zliczeniami dla skończonego alfabetu:
etykieta o liczności `c` ma prawdopodobieństwo `(2*c + 1) / (2*total + K)`,
gdzie `K` jest ustalonym rozmiarem alfabetu. Każda obserwacja jest oceniana
przed zwiększeniem jej licznika. Nieznane etykiety są odrzucane. Dowody
ustanawiają dodatnie prawdopodobieństwa ścieżek, normalizację na każdym
skończonym drzewie przyszłości, niezależne liczniki dla każdego kontekstu
oraz normalizację wtedy, gdy kolejny kontekst jest wybierany z wcześniejszych
obserwacji. Wydzielony sufiks (held-out suffix) zaczyna się od dostarczonych
liczników treningowych; składanie próbek zachowuje każdy czynnik i licznik
bez resetowania predyktora.

`VerumExternalReplay/CommonWindow.lean` oddziela opisową ponowną ocenę od
dopuszczenia. W obrębie każdego wspólnego kontekstu oba podziały używają tego
samego zadeklarowanego alfabetu, włącznie z wynikami nieobecnymi w
zaobserwowanym oknie. Ich zbiory komórek, zachowane liczniki oraz selektory
mogą się różnić. Wybór kontekstu używa prefiksu przed kolejnym wynikiem.
Model dowodzi, że oba podziały akceptują dokładnie te same skończone słowa
oraz że każdy rozkład sumuje się do jednego nad tą kompletną przestrzenią
słów. Nieznane etykiety są odrzucane; wsparcie nie jest rozszerzane na
podstawie ocenianych wyników. Ustalenie deklaracji przed przyjęciem pozostaje
zobowiązaniem źródłowym.

Dla prawdopodobieństw potomnych `q_old`, `q_new` oraz wspólnego dodatniego
odniesienia `p` iloraz `(q_new / p) / (q_old / p)` równa się `q_new / q_old`.
Stary potomek musi również mieć dodatnie prawdopodobieństwo. Porównanie
zachowuje oryginalną nazwę i masy opłaconych spojrzeń: jego ważony iloraz
wynosi `(q_new * mass_new) / (q_old * mass_old)`. Akceptowane są równoważne
nieskrócone ułamki. Moduł sprawdzający zobowiązania modelu wymaga tej samej
zachowanej tożsamości okna, uporządkowanego wsparcia oraz wartości
odniesienia; równe wiersze w osobno posiadanych oknach nie spełniają tego
wymogu tożsamości. Natywna równość wskaźników zależy od niemutowalnej
konstrukcji, aby ustanowić pozostałe własności. Prawa te ani nie odtwarzają
obcej implementacji, ani nie ustanawiają statystycznej gwarancji
dopuszczenia. Opisowa ocena zastąpienia nie może wytworzyć świeżego
materiału dowodowego ani autorytetu instalacji.

`check_common_window_export.py` odtwarza prawdopodobieństwa KT rodzica i
obu potomków z wyeksportowanych natywnych odczytów oraz wspólnego
zadeklarowanego wsparcia. Sprawdza wyeksportowane współczynniki kompresji
oraz skrócenie wspólnego odniesienia. Każdy kontekst zachowuje własny
alfabet, włącznie z niezaobserwowanymi etykietami. Pola ceny oryginalnej
muszą zgadzać się z ich zadeklarowaną nazwą i czynnikami spojrzenia;
jednorazowa alokacja nie wymyśla opłaconego spojrzenia.

To odtwarzanie przyjmuje odczyty oraz obserwację wspólnego właściciela jako
wejścia. Opisy debugowania programu oraz metadane zapytania nie dowodzą
wykonania VM ani dostępu przyczynowego. Eksport nie eksponuje natywnego
etapu porównania ważonego ceną, więc jego zgodność pozostaje osobnym
zobowiązaniem. Zgodne oceny nie ustanawiają ani tego, że wsparcie zostało
zadeklarowane przed wynikami, ani nie autoryzują dopuszczenia statystycznego.

`VerumExternalReplay/CausalCoding.lean` dostarcza binarne jądro predykcji,
którego prawdopodobieństwa zależą od zachowanego stanu przed zaobserwowaniem
każdego bitu. Kompletna skończona przestrzeń słów jest znormalizowana dla
każdego stanu początkowego. Ocenianie kontynuacji zachowuje wytrenowany stan
oraz każdy czynnik prawdopodobieństwa. Resztkowa maska XOR ustalona przed
ciałem zachowuje jego długość i permutuje tę przestrzeń, włącznie z
sytuacją, gdy maska jest krótsza lub dłuższa niż ciało. Wybór maski lub
stanu początkowego na podstawie ocenianego ciała nie spełnia tego kontraktu.

`VerumExternalReplay/BinaryPrediction.lean` konkretyzuje to jądro przy
użyciu istniejącego kategorycznego predyktora połówkowych zliczeń. Jego
twierdzenie o zgodności utożsamia zarówno dokładną wiarygodność ścieżki, jak
i końcowe zachowane liczniki z ocenianiem kategorycznym. Każde skończone
ciało bitowe ma dodatnią masę. Biblioteka dokładnych ułamków dowodzi również
skrócenia wspólnego dodatniego czynnika w ilorazie wiarygodności, więc
identyczne czynniki długości mogą zostać skrócone z obu ocen bez zmiany
ilorazu.

`VerumExternalReplay/KTMerge.lean` porównuje dwa osobno zainicjalizowane
słowa binarne z ich konkatenacją pod tym samym dokładnym predyktorem KT.
Dla dwóch słów złożonych z szesnastu zer iloraz scalenia wynosi
`315208830571481 / 62142696120150 > 3`; dla szesnastu zer, po których
następuje szesnaście jedynek, wynosi `1 / 601080390 < 1`. Stała waga
nazewnictwa `1/3` pozwala zatem na pierwszy zakup i odrzuca drugi. Równość
przy cenie nie daje zysku. Obie pary słów mają dodatnie prawdopodobieństwo
w tym samym uczciwym źródle IID, więc wspólne prawo źródła nie wymusza
pasujących liczności próbek ani opłacalnego scalenia.

Są to prawdopodobieństwa słów uporządkowanych, a nie prawdopodobieństwa
zdarzeń zliczonych z czynnikami wielomianowymi. Dowody utożsamiają ułamki z
ocenianiem sekwencyjnym; nie wnioskują uniwersalnego czasu zakupu,
niemożliwości uczenia binarnego, gwarancji wyboru adaptacyjnego ani
niezależnego od źródła skończonego żalu (regret) z aproksymacji
asymptotycznej. Audyt aksjomatów Lean dopuszcza wyłącznie dziedziczone
zależności ekstensjonalności zdaniowej i poprawności ilorazu. Sprawdzenie
odpowiadających nierówności całkowitoliczbowych za pomocą taktyk dowodowych
Verum jest osobnym sprawdzeniem: metadane rozstrzygnięcia taktyką nie są
natywnym certyfikatem możliwym do odtworzenia przez jądro.

`VerumExternalReplay/PositionPrediction.lean` modeluje niezależne komórki
liczników wybierane przez dokładne klucze. Dowodzi, że ocenianie ciała
względem zamrożonych liczników zgadza się z ocenianiem przyrostowym, gdy
harmonogram pozycji jest injektywny. Warunek ten ma znaczenie: ponowne
użycie komórki w obrębie ciała zmienia późniejsze prawdopodobieństwa.
Predyktor resztkowy używa kompletnych bajtów kontekstu oraz pozycji bitu
jako swojego klucza; surowe odniesienie używa samej pozycji bitu.

`VerumExternalReplay/ResidualPrediction.lean` odtwarza ukończone wiersze
bajtów w kolejności od najmniej znaczącego bitu, zachowując oba banki
liczników oraz dokładny iloraz podczas treningu, świeżej ewaluacji i
kontynuacji na żywo. Jego ścisły adapter eksportu natywnego sprawdza każdy
dostarczony front, włącznie ze wszystkimi zaalokowanymi kluczami i
licznikami, i konsumuje cały strumień. Pośredni świadkowie przejść są
niezaufanymi wskazówkami obliczeniowymi: Lean dowodzi każdego przejścia
przed ponownym użyciem go w twierdzeniu dla całego strumienia. Moduł
sprawdzający audytuje aksjomaty twierdzeń oraz wiąże tożsamości eksportu,
modelu i producenta z niemutowalną migawką odtwarzania.

Ustanawia to zgodność dla dostarczonego materiału dowodowego ukończonych
wierszy. Nie dowodzi natywnego wykonania VM, przyczynowości fizycznej sprzed
obserwacji, zachowania częściowych transakcji, odmów przepełnienia ani
statystycznych gwarancji zatrzymania. Wymagają one własnego materiału
dowodowego implementacji oraz jawnych założeń.

`VerumExternalReplay/FiniteWire.lean` łączy to jądro z właściwym prawem
długości. Prawo zachowuje masę na każdym skończonym cięciu i dowodzi, że
pozostała masa staje się mniejsza od dowolnej dodatniej wymiernej tolerancji.
Samo zachowanie masy nie wystarcza: rozkład może pozostawić dodatnią masę na
ciałach nieskończonych. Konkretne prawo geometryczne przypisuje długości `n`
masę `2^-(n+1)` i dowodzi, że jego ogon zanika. Ustalona szerokość jednostki
obsługuje długości bitowe lub bajtowe; ocenianie wyprowadza długość z
kompletnego ciała i odrzuca niekompletne jednostki.

`VerumExternalReplay/AdaptiveLength.lean` rozszerza to właściwe prawo o
współdzielony histogram ukończonych długości bajtowych. Przy liczności `C(n)`
i sumie `N = sum C(n)` kolejna długość ma prawdopodobieństwo
`(C(n) + 2^-(n+1)) / (N+1)`. Prefiks `m` bajtów używa włącznego ogona
`(sum(n >= m) C(n) + 2^-m) / (N+1)`. Dowody ustanawiają dokładne zachowanie
masy, zanikający ogon, dodatnie wsparcie dla niewidzianych długości oraz
jeden przyrost licznika na ukończony wiersz, włącznie z pustymi wierszami.
Współdzielenie tego dodatniego czynnika między kandydatem a odniesieniem
zachowuje dokładnie ich iloraz wiarygodności; nadal zmienia jednak ich
prawdopodobieństwa bezwzględne.

`VerumExternalReplay/AdaptiveResidual.lean` składa wyuczony bank długości z
zachowanymi predyktorami pozycyjnymi. Jego podział prefiksowy obejmuje
zatrzymanie na bieżącej długości bajtowej oraz wszystkie 256 możliwych
kolejnych bajtów. Wymaga to wspólnego jądra przyczynowego, zachowanego stanu
oraz ustalonej maski w poprzek długości końcowych; osobna normalizacja na
każdej długości nie implikuje tej spójności. Adapter ukończonych wierszy
sprawdza wyuczony histogram względem każdego dostarczonego frontu. Osobne
natywne adaptery zapytań i granic sprawdzają dokładne prawdopodobieństwa
kandydata i odniesienia, zachowane prognozy, prywatne banki częściowych
wierszy oraz zaobserwowane wyniki odmów i publikacji względem zamrożonych
rekordów. Powtarzające się historie ponownie wykorzystują sprawdzone przez
jądro dowody przejść; każda dostarczona prognoza i zapytanie nadal mają
własne sprawdzone twierdzenie. Te skończone odtwarzania nie dowodzą każdego
natywnego wykonania, błędu alokatora, ścieżki przepełnienia ani fizycznego
zdarzenia próbkowania.

`VerumExternalReplay/AtomicPublication.lean` modeluje publikację posiadającą
zarówno rewizję obserwatora, jak i niemutowalny wyuczony bank. Dopuszczenie
wymaga dokładnego cięcia odczytu oraz poprzednich tożsamości banku.
Sprawdzona aktualizacja dowodzi również, że jej przygotowane przejście
należy do tego odczytu; ten niezmiennik prywatnego konstruktora uzasadnia
leżące u podstaw zatwierdzenie obserwatora. Obce i nieaktualne odmowy
zachowują oba opublikowane składniki i zwracają tę samą aktualizację.
Odrzucone przeniesienie do rodzeństwa zachowuje zatem autorytet aktualizacji
u jej pierwotnego właściciela.

`VerumExternalReplay/PredictiveReplay.lean` składa odczyty sprzed zdarzeń,
aktualizacje VM oraz uczenie kompletnego celu. Odtwarzanie zachowanego ogona
po kawałku daje ten sam wynik co odtwarzanie go w całości. Każdy ukończony
wiersz dodaje jedną próbkę oraz jedną obserwację długości, włącznie z pustym
celem. Posunięcie naprzód wyłącznie VM nie może zatem wytworzyć spójnego
wyuczonego frontu dla niepustego ogona.
`VerumExternalReplay/ResidualContinuation.lean` łączy przyrostowe ocenianie
bitów z tą operacją na całym wierszu. Osobny krok końca wiersza publikuje
próbkę, sumę bitów oraz obserwację długości; przetworzenie ostatniego bitu
nie wystarcza. Odmówione atomowe kroki oceniania zachowują cały prywatny
kursor, a dowolne pauzy zachowują ukończony wynik bez podwójnego zliczania
wiersza.

`verification/external/lean/check_predictive_transactions.py` łączy te prawa
z kompletnym zamrożonym natywnym strumieniem zdarzeń. Sprawdza zachowane
tożsamości cięcia, wejścia, oceny i modelu; ewaluuje wyeksportowane programy
odczytu i aktualizacji; oraz porównuje każdy zaobserwowany częściowy stan
modułu oceniającego ze sprawdzonym prefiksem modelu przyrostowego.
Dopuszczenie zatwierdzenia wyprowadza się z rzeczywistych tożsamości cięcia
i oceny. Odmowy muszą zachowywać oba opublikowane składniki i zwracać tę
samą aktualizację. Świeże tożsamości rewizji, oceny i modelu nie mogą
ponownie używać wcześniejszych zachowanych alokacji, nawet gdy ich ładunki
się zgadzają. Zamrożone prognozy zachowują swoje oryginalne liczniki modelu
poprzez późniejsze zatwierdzenia. Dowody współdzielonego prefiksu są
sprawdzane przed ponownym użyciem, a każda dostarczona obserwacja zachowuje
własne zobowiązanie.

Początkowe fronty ocen oraz jawnie zadeklarowane kodowania wywołań zwrotnych
są przesłankami wejściowymi dla tego odtwarzania transakcji. Wywołanie
przygotowania VM może uzyskać postęp przed późniejszą odmową zasobową;
prawo niezmienionego kursora stosuje się do odmówionego atomowego kroku
oceniania. Wewnętrzne ramki VM oraz natywne klasyfikacje błędów wymagają
osobnego materiału dowodowego kontynuacji. Te skończone obserwacje nie
dowodzą uniwersalnego natywnego przepełnienia, zachowania alokatora,
zatrucia ani przyczynowości fizycznej.

Ekspresywność jest osobnym zobowiązaniem względem własności, normalizacji
oraz pomyślnego odtwarzania. `AcquiredBytes` modeluje język prymitywów
nabytego obserwatora, którego operacje zachowują istniejące liście ciągów
bajtów. Pomyślne wyjście może zawierać ciągi bajtów wyłącznie ze swoich
wejść, zachowanej historii lub skończonych literałów programu. Indeksowanie
bajtów daje liczbę; parowanie, wybór oraz ekstrakcja sensoryczna nie
konstruują nowego ciągu bajtów. Dowód podnosi ten niezmiennik poprzez
istniejącą semantykę programów typowanych oraz skończony kod z zagnieżdżonymi
wywołaniami. Dokładny dekoder `(Bytes context, Bytes mask)` zachowuje to
samo ograniczenie.

Model dowodzi rozdzielającej transformacji zależnej od wejścia: dopisanie
bajtu do wejścia nie może zostać zaimplementowane dla każdego skończonego
wejścia przez żaden ustalony stary program. Ogólny argument uwzględnia jego
skończone literały; przypadek bez literałów ma już jednobajtowy kontrprzykład.
Wynik dla nieograniczonego wejścia nie zakłada, że natywna maszyna ma
nieograniczone zasoby. Przypięte źródło w Rust ma zrecenzowaną zgodność z
modelem prymitywów; ten przegląd nie jest maszynowo sprawdzonym tłumaczeniem
semantyki Rust.

`ProgramProperties` dostarcza ogólny kontrakt rozszerzenia: zanurzone stare
programy muszą zachowywać swoją dokładną semantykę częściową, podczas gdy
ścisła dodatkowa ekspresywność wymaga zachowania, którego żaden stary program
nie potrafi zrealizować. Ogólne konstruktory sekwencji konkretyzują ten
kontrakt jako przykład modelowy. Nie jest to twierdzenie, że same te
konstruktory dają uniwersalność. Iteracja strukturalna, zachowane
kontynuacje, semantyczna symulacja innych architektur, akwizycja oraz koszt
obliczeniowy wymagają dalszych dowodów. Dowolne zewnętrzne wywołania
zwrotne dekodera oraz pełna VM znajdują się poza modelem prymitywów
zachowujących bajty.

`ConditionalExpressiveness` oddziela znormalizowany model prawdopodobieństwa
od klasy zależności, które potrafi wyrazić. Przy ustalonym modelu,
kontekście, masce i długości niezależne czynniki pozycyjne spełniają równość
`P(00) × P(11) = P(01) × P(10)`. Wspólne czynniki długości oraz pozostałych
bitów zachowują tę tożsamość. Ściśle dodatnie prawo o prawdopodobieństwach
przekątniowych `3/8` i pozaprzekątniowych `1/8` łamie ją, mimo że jest
znormalizowane. Izoluje to ograniczenie niezależności, a nie kwestię
wygładzania masy zerowej.

Istniejący model jądra przyczynowego potrafi zachować prefiks celu i realizuje
to skorelowane prawo. Modele pozycyjne zanurzają się dokładnie, a ogólne
twierdzenie o transporcie wymaga zarówno zgodności prawdopodobieństw, jak i
zachowania przyszłych przejść stanu. Są to wyniki dotyczące ekspresywności
semantycznej. Nie dowodzą one akwizycji, wydajności obliczeniowej ani
natywnej zgodności implementacji i nie nakładają takiego ograniczenia na
mieszaniny ani na inne rodziny modeli. Dowody normalizacji i własności
natywnego modelu pozycyjnego pozostają ważne.

`check_expressiveness_export.py` sprawdza zamrożone natywne świadki
rozdzielenia. Odtwarza kompletne wiersze treningowe, prognozy, dokładne masy
punktowe oraz zadeklarowane zdarzenie warunkujące. Ewaluuje także starszy
program aktualizacji sprzed zdarzenia na przeciwstawnych kolejnościach
wyników, porównując wynikowe wartości VM, całe wyuczone banki, zwrócone
bajty celu oraz zaobserwowane tożsamości nominalne. Odtwarzanie używa
dokładnego zanurzenia w kontrakt zależny od wyniku. Zarejestrowane
tożsamości źródła, binarium oraz dziennika wiążą dostarczone dane; ścisłe
kontrole odrzucają zmienione programy, własność i prawdopodobieństwa. Są to
skończone obserwacje z jawną przesłanką banku zalążkowego (seed bank) oraz
wywołania zwrotnego, a nie odtwarzanie nowszego przyczynowego cyklu życia
ani dowód dowolnego wykonania natywnego.

`FrozenTraining` oddziela parametry zachowane przez prognozę od jej
ewoluującej ścieżki przyczynowej i oczekującej delty treningowej. Ścieżka
może zależeć od wcześniejszych bitów celu; ocenianie zawsze czyta oryginalny
bank parametrów. Wielokrotne odwiedziny tej samej komórki statystycznej
akumulują swoją pełną krotność. Kompletny wiersz publikuje tę deltę raz.
Dzielenie na porcje oraz odmówione kroki oceniania zachowują wynik końcowy,
a częściowy wiersz nie może zwrócić ukończonego banku.

Rozróżnienie to ma znaczenie, gdy klucze tworzą aliasy. Zaczynając od pustej
binarnej komórki KT, dwa bity zerowe mają zamrożoną wiarygodność `1/4`.
Aktualizacja tej komórki między bitami daje natomiast `3/8`: inny kontrakt
prognozy. Model ogólny dowodzi równości z zadeklarowaną zamrożoną prognozą
bez wymagania rozłącznych kluczy i zachowuje twierdzenie o normalizacji dla
ciał skończonych.

`StoppedProcess` rozszerza predykcję przyczynową na kompletne bloki z
wyborem `STOP` na każdej granicy. Prawdopodobieństwo punktowe zawiera swój
końcowy `STOP`; cylinder prefiksowy go pomija. Każde skończone cięcie
możliwych kontynuacji, wraz ze swoim pozostałym ogonem, równa się temu
samemu cylindrowi. Interfejs oceniania odrzuca bloki częściowe lub zbyt duże.
Jednostajne ograniczenie kontynuacji dostarcza geometrycznego ogona oraz
jawnego skończonego odcięcia dla każdej dodatniej tolerancji błędu, dowodząc,
że żadna masa nie pozostaje na wyjściach nieskończonych. Same dodatnie
prawdopodobieństwa zatrzymania w poszczególnych prefiksach nie dostarczają
tej gwarancji.

`ContextualStop` konkretyzuje ten model z osobnymi komórkami KT dla `STOP`
oraz `BIT`. Selektor całkowity otrzymuje rodzaj decyzji oraz już ujawnione
surowe bity w kolejności od najnowszego. Wybiera kontekst i opcjonalną
inwersję wyniku; ocenianie czyta jeden zamrożony bank przez cały wiersz.
Kanoniczne wyniki treningowe zachowują inwersję oraz każde powtórzone
odwiedzenie komórki, włącznie z końcowym `STOP`. Jeśli każda zamrożona
liczność `STOP` wynosi co najwyżej `C`, każdy z wyników ma prawdopodobieństwo
co najmniej `1 / (4*C + 2)`, jednostajnie po prefiksach. Ustanawia to
właściwe zakończenie bez wymagania rozłącznych kluczy kontekstu. Natywne
liczniki o stałej szerokości wymagają szerszej arytmetyki przed podwojeniem
ich sumy.

Są to dokładne prawa modelu. Zgodność nadal wymaga, aby rzeczywisty selektor,
kolejność bitów w formacie przewodowym, arytmetyka liczników, zachowane
pauzy oraz publikacja kompletnego wiersza im odpowiadały. Nieokreślony
selektor jest odmową, a wyczerpanie zasobów zachowuje oczekującą pracę;
żadnego z nich nie można reinterpretować jako wyniku o zerowym
prawdopodobieństwie. Natywny model pozycyjny pozostaje osobnym obsługiwanym
kontraktem.

Zamrożony adapter eksportu kontekstowego sprawdza każdą dostarczoną natywną
próbę dla zadeklarowanego zestawu testowego selektora: surową kolejność
prefiksu, wybrany kontekst i inwersję, odmowy pracy, zamrożone i
przygotowane banki, dokładne prawdopodobieństwa punktowe i odniesienia oraz
osobny krok publikacji ukończonego wiersza. Porównanie banków rzadkich
obejmuje zarówno dostarczone, jak i oczekiwane klucze; sprawdzone
porównanie wsparcia dowodzi zgodności liczności dla każdego klucza.
Powtórzone odwiedziny zachowują swoją pełną krotność.
`verification/external/lean/check_contextual_rows_export.py` wiąże
odtwarzanie z zamrożonymi tożsamościami źródła i artefaktu. To skończone
sprawdzenie rzutowania nie dowodzi dowolnej całkowitości nabytego selektora,
natywnego uściślenia Branch/Fold, zachowania alokatora ani własności
wskaźników.

`PartialPrediction` dostarcza osobny kontrakt dla selektorów częściowych.
Każda rozstrzygnięta decyzja ma znormalizowaną parę wag; wybory odrzucone
i oczekujące zachowują jawne wyniki oraz swoją masę przychodzącą. Pomyślny
kompletny ślad ma dokładnie iloczyn swoich rozstrzygniętych czynników. Każde
skończone cięcie zachowuje masę całkowitą pomiędzy liśćmi ukończonymi,
odrzuconymi i oczekującymi, podczas gdy część ukończona wynosi co najwyżej
jeden. Każdy pomyślny skończony ślad pojawia się we wszystkich dostatecznie
głębokich cięciach, więc ograniczenie nie pomija trudnych sukcesów.

Określony iloczyn prefiksowy ogranicza zatem masę pomyślnych skończonych
kontynuacji. Równość wymaga dodatkowych dowodów całkowitości oraz zanikającego
ogona. Nieokreślony wybór pozostaje typowaną odmową, pauzy zasobowe
pozostają oczekujące, a wyczerpanie horyzontu dowodu zachowuje
nierozstrzygniętą masę. Częściowy interfejs `STOP/BIT` używa tego samego
protokołu blokowego i dopuszcza całkowity model zatrzymany jako przypadek
szczególny. Zgodność natywna oraz całkowitość selektora nadal wymagają
własnego materiału dowodowego.

`OutcomeTransitions` daje wykonaniu na żywo oraz odtwarzaniu historii jeden
kontrakt ukończonego wiersza. Predykcja poprzedza wynik; ten sam przechwycony
wynik steruje zarówno przejściem stanu, jak i uczeniem. Przechwycenie z innej
zachowanej dyspozycji jest odrzucane. Stare aktualizacje zanurzają się przez
ignorowanie wyniku, co dowodzi ich ograniczenia: równe historie sprzed
zdarzeń dają równe wyniki VM niezależnie od kolejności wyników. Model składa
się z treningiem zamrożonego wiersza oraz istniejącym strażnikiem publikacji
nominalnej. Dekodowanie stanu i banku pozostaje jawną przesłanką.

Implementacja musi zachowywać rzeczywiste ukończone wyniki niezależnie od
wyboru próbek treningowych, zachowywać ich kolejność oraz własność
dyspozycji, a także używać tej samej semantyki aktualizacji podczas
akwizycji, instalacji i wykonania na żywo. Samo porównanie kotwic nie
ustanawia, skąd pochodziło fizyczne przechwycenie. Modele te specyfikują
zobowiązania zgodności; nie certyfikują każdej ścieżki natywnej ani nie
zastępują odtwarzania powiązanego ze źródłem.

`CausalJournal` oddziela ukończone zdarzenie fizyczne od dostępności jego
bajtów celu. Wiązanie sprawdza kompletny dziennik oraz dokładną zachowaną
kotwicę rewizji. Dyspozycja zamyka ten dziennik do czasu ukończenia; obca
akcja lub niezaobserwowane dostarczenie zwracają zachowane wywołanie.
Pomyślna publikacja zachowuje wcześniejszą historię, wypełnia
zarezerwowane gniazdo i zachowuje rzeczywisty wynik. Znana akcja bez bajtów
sensora może zostać zarejestrowana, podczas gdy jej cel pozostaje
niedostępny. Starsze potwierdzenie nie przenosi wyniku i nie może być
traktowane jako kompletne odtwarzanie przyczynowe. Rzutowanie przechwycenia
zgadza się z istniejącą semantyką celu i ignoruje bajty restartu. Natywna
tożsamość kotwicy i gniazda, wierność wywołania zwrotnego oraz wewnętrzne
zachowanie kursora wymagają osobnego materiału dowodowego zgodności.

`check_physical_causal_export.py` sprawdza zamrożone rezerwacje fizyczne,
ustrukturyzowane awarie akcji, dokładne bajty celu oraz kompletne obserwacje
publikacji dziennika. Odtwarzanie sprawdza każdy wyeksportowany koniunkt
strażnika własności, świeżość zarezerwowanego gniazda, zachowane odmowy,
niezależną kolejność ukończenia oraz zachowanie starszego wejścia. Raporty
odróżniają `captured_publications`, które zachowują ukończone wyniki, od
`legacy_publications`, które rejestrują zdarzenia bez wyników. Przygotowanie
jest sprawdzane pod kątem ciągłości etapu zewnętrznego, niezmienionej
opublikowanej własności oraz ograniczeń budżetu pracy. Porównania
wskaźników i natywnych korzeni pozostają dostarczonymi obserwacjami
wykonania; wewnętrzne kursory drzewa, zachowanie alokatora oraz prawdziwość
adaptera fizycznego znajdują się poza tym dowodem.

`CausalObservation` łączy kontrakt ukończonego wiersza z zadeklarowanym
natywnym skalarnym wywołaniem zwrotnym: zdekoduj dokładny ośmiobajtowy wynik
little-endian, dopisz go do zachowanych wejść sprzed zdarzenia oraz zachowaj
ich identyfikator interfejsu. Niewłaściwe szerokości i bajty spoza zakresu
są odrzucane. Odczyt nadal używa zapytania sprzed wyniku; aktualizacja
uruchamia wyeksportowany nabyty program na ukończonych wejściach.

`AcquiredCausalObservation` rozszerza ten kontrakt na ustrukturyzowane
zdarzenia, zapytania, ślady oraz dokładne bajty wyniku. Oba adaptery używają
tego samego prawa uzupełnienia wejścia: dopisz jedną zdekodowaną wartość,
zachowując interfejs oraz cały prefiks wejścia. Dekoder bajtów ma dowiedziony
round-trip i nie może tworzyć aliasów między różnymi zaakceptowanymi ciągami
przewodowymi. Dopuszczenie wiersza odbiorcy porównuje kompletne źródło
sprzed zdarzenia, zapytanie oraz kontekst, włącznie z danymi sensorycznymi,
pozą i akcją. Osobne sprawdzenie dziennika wymaga tego samego wejścia sprzed
zdarzenia oraz kompletnego ciągu przewodowego wyniku. Są to prawa modelu;
adapter natywny musi nadal dostarczać porównywane wiersze i obserwacje
publikacji, aby ustanowić zgodność implementacji.

`check_causal_snapshot.py` odtwarza kompletne wyeksportowane historie,
włącznie z obserwacjami przed każdym ocenianym odczytem, oraz sprawdza
instalację względem zachowanej historii. Banki treningowe i świeżej oceny,
gałęzie kolejności wyników, ukończone wejścia aktualizacji, odczyty końcowe,
prognozy oraz publikacja nominalna są sprawdzane łącznie. Ścisłe kontrole
odrzucają sfałszowaną historię, stan, wejście wyniku, wartości banku oraz
ponownie użyte rewizje. Tożsamości źródła i natywnego potwierdzenia są
zachowywane wraz z zamrożonym eksportem. Ustanawia to zgodność dla
wyeksportowanych migawek. Natywna wierność przechwycenia, autorytet
fizycznego dziennika, tożsamość wskaźnika interfejsu, akceptacja akwizycji
oraz wewnętrzne kontynuacje VM pozostają poza tym materiałem dowodowym;
semantyka skalarnego wywołania zwrotnego oraz powiązanie eksportu z
programem są jawnymi przesłankami.

Bezstratna typowana serializacja jest osobnym zobowiązaniem. Round-trip jej
dekodera dowodzi injektywności, a ponowne kodowanie identyfikuje kanoniczny
obraz, wykluczając zaakceptowane aliasy. Ograniczenie prawdopodobieństw
przewodowych do tego obrazu daje masę całkowitą co najwyżej jeden. Jest ona
znormalizowana dla wybranej długości dokładnie wtedy, gdy pominięta masa
wynosi zero; operacja XOR nie usuwa tego warunku. Te wykonywalne modele
ustanawiają rozliczanie masy, bez ustanawiania wyuczonej reprezentacji,
zgodności natywnego modułu oceniającego, dominacji modelu zerowego ani
statystycznego ograniczenia w nieskończonym horyzoncie.

### Maksimum KT przy ustalonych licznościach {#fixed-count-kt-maximum}

Natywne certyfikaty dowodowe ustanawiają dokładne maksimum KT, gdy pełny
histogram dla poszczególnych wyników jest ustalony. Dla zadeklarowanego
rozmiaru alfabetu `K > 0` zdefiniujmy `R(a,n) = product(i < n, a + 2*i)`.
Komórka o licznościach `n_y` ma wiarygodność
`product_y R(1,n_y) / R(K,sum_y n_y)`. Spośród wszystkich skończonych
podziałów zachowujących każdą liczność wyniku maksimum wynosi
`product_y (R(1,n_y) / R(K,n_y))`.

Dowód konstruuje podział osiągający tę wartość: po jednej czystej komórce na
każdy wynik, włącznie ze współrzędnymi o zerowej liczności. Wyprowadza
dodatniość, dzielenie, scalanie, zachowanie pełnego histogramu, usuwanie
komórek zerowych oraz dzielenie przez ustaloną empiryczną wiarygodność
rodzica. Osobne prawo zakresu czynników wiąże zgrupowane przejście liczników
zaczynające się od zera z tym samym iloczynem rosnącym. Równe łączne
liczności lub liczba zaobserwowanych wyników nie mogą zastąpić pełnego
histogramu ani zadeklarowanego alfabetu.

[Konstruktywne certyfikaty arytmetyczne](https://github.com/verum-lang/verum/blob/main/verification/certificates/generate_fixed_kt.py)
używają indukcji oraz eliminacji identyczności. Oba natywne algorytmy
sprawdzające weryfikują ich termy dowodowe; niezależne odtwarzanie w Lean
sprawdza dokładne termy z pustymi listami aksjomatów. Producent współdzieli
sprawdzone lematy poprzez zwykłe aplikacje oraz zrównoważone iloczyny,
unikając powtarzanego rozwijania bez powiększania zaufanego jądra. Są to
certyfikaty przenośne, a nie dodatkowe taktyki języka źródłowego.

[Zamrożone odtwarzanie modułu oceniającego](https://github.com/verum-lang/verum/blob/main/verification/external/lean/check_fixed_kt_export.py)
rekonstruuje liczności z uporządkowanych współrzędnych kontekstu, komórki i
wyniku, a następnie sprawdza w Lean dokładne ułamki KT i wiarygodności
rodzica oraz obwiednię. Porównania ułamków wymagają dodatnich liczników i
mianowników. Odtwarzanie wiąże tożsamości eksportu, przechwyconego modelu,
producenta i modułu sprawdzającego oraz wymaga niezależnie ustalonej listy
kandydatów. Jest to zgodność skończonego eksportu; translacja Rust, ogólne
prawa `Clone`/`Ord`, poprawność implementacji `BigUint` oraz fizyczna
własność pozostają odrębnymi zobowiązaniami. Ograniczenie ma charakter
diagnostyczny: nie autoryzuje predyktora, dopuszczenia, przycinania ani
zmiany wyceny.

### Pojemność niezależna od wyników {#outcome-blind-capacity}

`VerumExternalReplay/RefinementCapacity.lean` dowodzi ostrego skończonego
ograniczenia górnego na iloraz wiarygodności KT potomka i empirycznego
maksimum wiarygodności rodzica. Dla ustalonego dodatniego rozmiaru alfabetu
`K` oraz `n` obserwacji niech `q = n / K` i `r = n % K` z dzieleniem
całkowitoliczbowym. Przy silni rosnącej `(a)_m` oraz
`w(K,m) = (1/2)_m / ((K/2)_m * m^m)` ograniczenie wynosi
`G(K,n) = n^n * w(K,q)^(K-r) * w(K,q+1)^r`, gdzie `0^0 = 1`. Dowód obejmuje
każdy skończony podział uściślający o szerokości `K` i konstruuje podział
osiągający równość: zrównoważone sumy etykiet rozdzielone na potomków o
czystych etykietach. Puste konteksty dają wkład jeden; ograniczenia mnożą się
między kontekstami.

`VerumExternalReplay/CapacityRecurrence.lean` dowodzi dokładnej aktualizacji
jednej obserwacji, włącznie z przeniesieniem ilorazu. Ograniczenie nie jest
monotoniczne względem liczby próbek: na przykład `G(8,1) = 1/8`, ale
`G(8,2) = 1/16`. Może ono wykluczyć próg dla konkretnego prefiksu; nie może
jednak uzasadnić trwałego odrzucenia kandydata ani zaakceptowania go bez
jego dokładnej oceny. Pojedynczy kontekst singletonowy ma pojemność `1/K`,
zatem uściślanie unikatowych kontekstów dokładnego stanu nie może samo w
sobie zapewnić współdzielonej generalizacji predykcyjnej na niewidziane stany.

Te dowody arytmetyki wymiernej używają standardowych aksjomatów Lean:
`propext`, `Classical.choice` oraz `Quot.sound`. Ustanawiają one skończone
maksimum algebraiczne, a nie statystyczne ograniczenie błędu, wykonanie
natywne ani poprawność rozliczania zasobów. Skończony natywny moduł
odtwarzający zachowuje swoją odrębną, węższą politykę aksjomatów.

Dla dodatniej wiarygodności rodzica oraz dodatniego `alpha*q` dokładne
porównanie `Q / Pmax > 1 / (alpha*q)` jest równoważne `alpha*q*Q > Pmax`.
Tutaj `q` jest przydzieloną masą programu i spojrzenia. Osobne porównanie
preferencji kodu `q*Qchild > QparentPredictive` nie ustanawia ograniczenia
fałszywie dodatnich wyników dla wszystkich hipotez zerowych.

`VerumExternalReplay/FiniteAdmission.lean` dowodzi warunkowego skończonego
ograniczenia błędu na wspólnej przestrzeni wyników, której atomami są
kompletne ścieżki eksperymentu. Jeśli masa predykcyjna sumuje się do co
najwyżej jednego, a maksimum wiarygodności rodzica dominuje punktowo
prawdziwe prawdopodobieństwo zerowe, prawdopodobieństwo odrzucenia jednego
testu wynosi co najwyżej `alpha*q`. Suma po skończonej płatnej rodzinie wynosi
co najwyżej `alpha*sum(q)`, a więc co najwyżej `alpha`, gdy alokacje sumują
się do co najwyżej jednego. Nakładające się zdarzenia odrzucenia nie wymagają
założenia niezależności. Wybór zależny od danych jest objęty wyłącznie wtedy,
gdy jego odrzucenie implikuje odrzucenie jednego z tych samych płatnych
testów. Każdy powtórzony wpis jest rozliczany; nowa nazwa lub spojrzenie
nie jest darmowe. Dla nietrywialnego poziomu błędu należy użyć
`0 < alpha < 1`.

`VerumExternalReplay/FiniteRisk.lean` rozszerza ten fundament na pierwsze
przekroczenia w dowolnych skończonych horyzontach. Nieujemna masa predykcyjna
przepływa z każdej historii do jej kompletnego zbioru możliwych kolejnych
wyników bez wzrastania. Historie pierwszego przekroczenia tworzą cięcie:
potomkowie wcześniejszego przekroczenia nie są zliczani ponownie. Model
dowodzi, że ich masa równa się pełnemu zdarzeniu ścieżki przy zachowawczym
przepływie zerowym. Jeśli masa zerowa jest ograniczona przez obwiednię `D`,
to przekroczenie `D <= alpha*q*Q` ma masę zdarzenia co najwyżej `alpha*q`.
Porównanie to nie używa dzielenia i pozostaje określone na historiach o
masie zerowej; sam iloraz nie musi być supermartyngałem. Skończona, z góry
zadeklarowana rodzina o łącznej alokacji co najwyżej jeden ma ryzyko sumy co
najwyżej `alpha`, włącznie z nakładającymi się zdarzeniami.

Opóźniona publikacja jest objęta, gdy każda opublikowana ścieżka zachowuje
autentyczne wcześniejsze przekroczenie progu z tego samego eksperymentu.
Wybrane zdarzenie ścieżki jest wówczas podzbiorem zdarzenia przekroczenia,
więc jego prawdopodobieństwo podlega temu samemu ograniczeniu. Wybór może
zależeć od kompletnej skończonej historii; nie musi publikować
najwcześniejszego przekroczenia. Nie autoryzuje to nowego predyktora,
retrospektywnej granicy eksperymentu, zmienionej alokacji ani wymyślonego
potwierdzenia przekroczenia. Implementacja musi zachowywać własność oraz
prefiks przyczynowy łączące publikację z jej pierwotnym przekroczeniem.

Twierdzenie wymaga kompletnych gałęzi wyników, przyczynowej masy predykcyjnej
oraz punktowej dominacji modelu zerowego. Nie wnioskuje ono tych własności
z pomyślnego śladu natywnego. Semantyka prawdopodobieństwa w nieskończonym
horyzoncie, deklaracje adaptacyjne, zachowana własność wierszy oraz dokładne
obliczanie wiarygodności w implementacji wymagają własnych dowodów zgodności.

Są to jawne gwarancje warunkowe. Dowód nie wyprowadza dominacji wiarygodności
zerowej, przyczynowego wyboru kontekstu ani poprawnego protokołu zamrożonego
treningu i ewaluacji z samych liczności. Predyktor każdego testu musi mieć
masę całkowitą co najwyżej jeden na tej samej kompletnej przestrzeni próbkowej;
sama ocena brzegowa lub prefiksowa nie dostarcza tej przesłanki. Zatrzymanie
w nieskończonym horyzoncie, natywne aktualizacje liczników, tożsamości
alfabetów, obliczanie wiarygodności oraz rzeczywiste decyzje o dopuszczeniu
nadal wymagają osobnego materiału dowodowego.

Formowanie nazwanej ścieżki zależnej sprawdza materiał dowodowy ścieżki
bazowej, nośnik rodziny oraz oba włókna krańcowe. Redukcja jednorodna wymaga
rzeczywistego materiału dowodowego zwrotności; same równe punkty końcowe
pętli nie wystarczają. Zob.
[redukcje sześcienne](/pl/docs/verification/cubical-hott#computational-univalence),
aby poznać otaczające granice modułu sprawdzającego oraz zewnętrznych
prowerów.

Zwykły transport ścieżkowy sprawdza wartość źródłową względem lewego typu
ścieżki i zwraca jej prawy typ. Jedynie zwrotny materiał dowodowy oblicza się
do wartości źródłowej. Uogólniony transport sześcienny ze ścianą regularności
nie jest obsługiwany przez ten term nazwany.

Surowe nazwane `CoreTerm::HComp` oraz `CoreTerm::Glue` są odrzucane
(`UnsupportedCubical`), ponieważ ogólne wiązanie wymiarów, dowolne elementy
częściowe oraz dowolne zależne równoważności sklejające znajdują się poza
nazwanym głównym modułem sprawdzającym. Ich surowa składnia nie może
autoryzować redukcji ścian. Osobno `crates/verum_kernel/src/total_glue.rs`
dostarcza wyprowadzone ścisłe reguły Glue (`GlueIndex`, `TotalGlue`,
`GlueEquivalence`, `GlueCover`, `PartialGlue`) dla ścisłych izomorfizmów nad
ograniczonym fragmentem `Pi`/`Sigma`/`Path` na wynikającej ścianie lub
skończonym pokryciu częściowym, odtwarzając rzutowania oraz podstawienia
interwałów lub termów poprzez zwykłe osądy jądra; te wyprowadzone reguły nie
przypisują reguł typowania ani redukcji dowolnemu `CoreTerm::Glue` ani
ogólnym równoważnościom zależnym. Współdzielona kanoniczna algebra ścian
(`cofibration.rs`) i jej zakresowe obniżanie parsera, wraz z algebrą
interwałów De Morgana (`interval.rs`) oraz jawnym zakresem wymiarów w
`Context`, nie zastępują ogólnej kompozycji Kana. Eliminacja wyższych typów
indukcyjnych jest odrzucana, ponieważ nie sprawdza się materiału dowodowego
koherencji ścieżek.

Pełna poprawność rachunku nazwanego oraz kompletne pokrycie od końca do
końca dowodów powierzchniowych nie zostały ustanowione. Eksport dowodów
zewnętrznych pozostaje objęty ograniczeniami opisanymi w dokumencie
[eksport dowodów](/pl/docs/verification/proof-export).

## Zobacz także {#see-also}

- **[Integracja SMT](/pl/docs/architecture/smt-integration)** — otaczający
  podsystem SMT (adaptery solverów, taktyki przeszukiwania dowodów).
- **[Weryfikacja → weryfikacja stopniowa](/pl/docs/verification/gradual-verification)** — model dla użytkownika, atrybut `@framework(...)`,
  audyt zaufanej granicy.
- **[Weryfikacja → trasowanie SMT](/pl/docs/verification/smt-routing)** —
  polityka wyboru solvera.
- **[Biblioteka standardowa proof → PCC](/pl/docs/stdlib/proof#proof-carrying-code-pcc-vr)** —
  format certyfikatu.
