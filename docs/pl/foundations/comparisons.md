---
sidebar_position: 4
title: Porównania
description: Jak Verum pozycjonuje się względem języków Rust, OCaml, Swift, Idris, Dafny i F*.
locale: "pl"
canonicalId: "foundations/comparisons"
canonicalSha256: "bbc4b8098ac2a3b4"
slug: "/pl/docs/foundations/comparisons"
---

# Jak wypada Verum w porównaniach {#how-verum-compares}

Pozycjonowanie względem języków, z których Verum czerpie idee oraz
których użytkowników najprawdopodobniej przyciągnie. Oceny są uczciwe:
gdy konkurujący język jest właściwym wyborem do danego zadania, ta strona
mówi o tym wprost.

## Szybki start {#quick-start}

Zobacz charakterystyczne połączenie w Verum — typy semantyczne, ograniczenia uściślające oraz jawne wstrzykiwanie zależności przez `using [...]` — działające w jednym krótkim programie:

```verum
/// Verum's distinct combination in one compact program: semantic types, refinement, and explicit context DI.
context Ticker {
    fn now_ms(&self) -> Int;
}

type FixedTicker is { ms: Int };

implement FixedTicker {
    fn now_ms(&self) -> Int { self.ms }
}

type PositiveBudget is Int{> 0};

fn remaining_ms(deadline: Int, budget: PositiveBudget) -> Int using [Ticker] {
    let elapsed = Ticker.now_ms();
    if deadline > elapsed { deadline - elapsed } else { budget }
}

fn main() {
    provide Ticker = FixedTicker { ms: 100 };
    let rem = remaining_ms(250, 50);
    assert_eq(rem, 150);
    print(f"remaining_ms={rem}");
}
```

## Szybki wybór: który język do jakiego zastosowania {#which-language-for-which-workload}

| Zastosowanie | Najlepsze dopasowanie | Dlaczego |
|---|---|---|
| Weryfikowane usługi systemowe, API, parsery, silniki baz danych/kryptografii bez adnotacji czasów życia | **Verum** | Natywny LLVM AOT + bezpieczeństwo CBGR + pierwszoklasowe uściślenia, konteksty i stopniowa weryfikacja SMT |
| Kod czasu rzeczywistego / jądra wymagający dziś dojrzałego ekosystemu z borrow-checkerem | **Rust** | Dojrzały ekosystem `crates.io` i sprawdzony w boju zestaw narzędzi borrow-checkera |
| Aplikacje na platformy Apple i frameworki UI | **Swift** | Natywna integracja z Cocoa/SwiftUI oraz narzędzia Apple SDK |
| Przede wszystkim weryfikowana maszynowo matematyka czysta i interaktywne dowodzenie twierdzeń | **Lean 4 / Idris 2 / F\*** | Dedykowane ekosystemy asystentów dowodzenia i biblioteki taktyk |
| Nauczanie lub samodzielna weryfikacja algorytmów bez natywnego systemowego WE/WY | **Dafny** | Lekki język ukierunkowany na weryfikację, kompilujący do zarządzanych środowisk uruchomieniowych |

## Tabela TL;DR {#tl-dr-table}

| Cecha / zagadnienie                  | Verum             | Rust          | Swift             | OCaml           | Haskell      | Idris 2      | Dafny        | F\*         |
|--------------------------------------|-------------------|---------------|-------------------|-----------------|--------------|--------------|--------------|-------------|
| Typy uściślające                     | pierwszoklasowe   | nie           | nie               | nie             | przez TH/LH  | nie          | tak          | tak         |
| Typy zależne                         | Σ/Π; ścieżki†     | const generics| nie               | GADT            | promowane rodzaje / rodziny typów | tak | ograniczone | tak |
| Napędzane przez SMT                  | tak (kierowane)   | przez kani    | nie               | nie             | LH (zewn.)   | nie          | tak          | tak         |
| Własność / zapożyczenie              | trzy poziomy + CBGR | borrow-ck   | ARC               | nie             | nie          | opcja liniowa| GC           | F\*→C       |
| Czasy życia w sygnaturach            | nie               | tak           | nie               | nie             | nie          | nie          | nie          | nie         |
| Skutki uboczne / zależności w sygnaturze | konteksty (`using`) + `throws` + wywnioskowane własności obliczeniowe (brak efektów algebraicznych) | nie* | throws | efekty (OCaml 5)| IO / typy efektów | efekty | specyfikacje | efekty |
| Pierwszoklasowe async                | tak               | tak           | tak               | tak (OCaml 5)   | IO           | nie          | nie          | nie         |
| Współbieżność strukturalna (`nursery`)| wbudowana        | skrzynka tokio| task groups       | lwt / eio       | stm          | nie          | nie          | nie         |
| Osłabianie oparte na uprawnieniach   | wbudowane         | nie           | nie               | nie             | nie          | nie          | nie          | nie         |
| Nazwy stdlib uczciwe semantycznie    | tak               | `Vec` itd.    | `Array` itd.      | `list` / `array`| `[]`         | `List`       | `seq` itd.   | `list`      |
| Słowa kluczowe zarezerwowane         | 3 główne (54 niemożliwe do związania w pozycji wiązania)‡ | 52 | 70+ | 42 | ~50 | ~40 | ~50 | ~40 |
| Literały znakowane (`sql#`, `rx#`)   | 40+ wbudowanych§  | nie           | nie               | nie             | TH           | nie          | nie          | nie         |
| Domyślne zero-kosztowe bezpieczeństwo| poziom 1 automatycznie | debug_assert | eliminacja ARC | —              | —            | opcja liniowa| —            | —           |
| Natywny plik binarny przez LLVM      | tak               | tak           | tak               | tak (flambda)   | GHC→LLVM     | backend LLVM | —            | ekstrakcja→C|
| Certyfikaty dowodowe                 | tak (strategia cert) | nie        | nie               | nie             | LH (zewn.)   | tak          | nie          | tak         |
| Kubiczny HoTT / ścieżki              | fragment CoreTerm† | nie          | nie               | nie             | nie          | nie          | nie          | nie         |

\* Rust sygnalizuje asynchroniczność poprzez `async fn`, a czystość poprzez
`const fn`, ale nie ma pierwszoklasowej adnotacji *efektu* obejmującej
WE/WY, stan itd.

† Szerszy `CoreTerm` w Verum reprezentuje operacje kubiczne i ścieżkowe.
Minimalny rachunek `.vproof` obsługuje Π/Σ oraz swój fragment typu
identyczności; nie sprawdza dowolnych wyprowadzeń kubicznych. Elaboracja
źródłowa, eksport dowodów i pokrycie wykonania muszą być oceniane osobno.
Zobacz [dokumentację granicy jądra](../architecture/trusted-kernel.md).

‡ Tylko 3 słowa kluczowe (`let`, `fn`, `is`) są wszędzie zarezerwowane jako
słowa rdzenia, ale parser odrzuca 54 tokeny słów kluczowych w pozycjach
wiązania zmiennych. Zobacz
[Dokumentacja słów kluczowych](/pl/docs/reference/keywords).

§ Aktywna tabela literałów złożonych (`LiteralKind::Composite`) odwzorowuje
70 zapisów znaczników na 43 różne typy docelowe, z których 16 ma obecnie
deklaracje w `core/`; zobacz ostrzeżenie w sekcji
[Verum a Rust](#verum-vs-rust).

---

## Verum a Rust {#verum-vs-rust}

**Wspólne DNA**: nacisk na programowanie systemowe, silne typy, brak
pauz GC, własność, abstrakcje o zerowym koszcie, generowanie kodu LLVM.

### Czym różni się Verum {#where-verum-differs}

**Typy uściślające są pierwszoklasowe.** `Int { self > 0 }` jest typem,
a nie nowym typem sprawdzanym w czasie wykonania. Najbliższe odpowiedniki
w Rust to `typed-builder`, `assert!` w czasie wykonania lub narzędzia
zewnętrzne takie jak [`kani`](https://model-checking.github.io/kani/) oraz
[`creusot`](https://github.com/creusot-rs/creusot).

**Typy zależne.** `type SizedVec is n: Int, data: [Int; n];` wyraża
„długość `n`, ładunek złożony z dokładnie `n` wartości `Int`” — kompilator
potrafi dowieść bezpieczeństwa dostępów indeksowanych. Rust ma const generics
ze znacznymi ograniczeniami (brak zależnych typów zwracanych, brak
interakcji z uściśleniami).

**Weryfikacja wspierana przez SMT jako faza kompilatora.** Verum integruje
backend SMT jako pierwszoklasową fazę kompilacji; `@verify(formal)` należy
do gramatyki, a nie jest zaczepem dla zewnętrznego narzędzia. (Implementacja
kieruje zobowiązania do adapterów solverów za routerem uprawnień.) W Rust
weryfikacja oparta na SMT żyje w zewnętrznych narzędziach, które ponownie
parsują kod źródłowy.

**Trzy poziomy referencji.** Verum ma `&T` (zarządzane, sprawdzane przez
CBGR, `< 15 ns` w budżecie projektowym), `&checked T` (udowodnione przez
kompilator, 0 ns), `&unsafe T` (udowodnione przez programistę, 0 ns). Rust
ma `&T` (sprawdzane przez borrow checker, 0 ns) oraz `unsafe` (udowodnione
przez programistę). Pojedynczy poziom w Rust jest bardziej restrykcyjny na
poziomie źródła — CBGR dopuszcza wzorce odrzucane przez borrow checker
Rusta. Pojedynczy poziom w Rust jest też prostszy.

**Brak czasów życia w sygnaturach.** Licznik generacji CBGR pochłania
większość tego, co kodują czasy życia. `fn head<T>(xs: &List<T>) -> &T`
— bez `'a`. Upraszcza to sygnatury i czyni kod generyczny wyższego rzędu
znacznie łatwiejszym do napisania. Koszt: sprawdzenie CBGR w czasie
wykonania (poziom 0).

**Nazwy biblioteki standardowej uczciwe semantycznie.** `List`, `Text`,
`Map` — a nie `Vec`, `String`, `HashMap`. Zobacz
[Uczciwość semantyczna](/pl/docs/foundations/semantic-honesty).

**Makra z prefiksem `@`, bez sufiksu `!`.** `@derive(Clone)` zastępuje
`#[derive(Clone)]`. `print("x")` jest zwykłą funkcją. `f"{x}"` jest
literałem, a nie makrem. Zobacz
[Metaprogramowanie](/pl/docs/language/meta/overview).

**Jawne konteksty.** `using [Database, Logger]` zastępuje stan otoczenia,
zmienne lokalne dla wątku oraz zmienne globalne `once_cell`. Zobacz
[System kontekstów](/pl/docs/language/context-system).

**Typy uprawnień.** `Database with [Read]` jest podtypem `Database` —
funkcja potrzebująca wyłącznie dostępu do odczytu nie może wykonywać
zapisów, co jest dowodzone na poziomie typów. Brak odpowiednika w Rust.

**Literały znakowane wbudowane w język, a nie doklejone.**
`sql#"..."`, `json#"..."`, `rx#"..."`, `url#"..."`, `d#"2026-04-17"`
są analizowane leksykalnie i typowane przez sam kompilator; najbliższe
odpowiedniki w Rust to makra zewnętrzne oraz walidacja oparta na
`proc-macro` dla każdej skrzynki osobno.

:::warning{title="Większość z nich nie tworzy jeszcze użytecznej wartości"}

Na aktywnej ścieżce `LiteralKind::Composite` kompilator rozpoznaje 70
zapisów znaczników odwzorowujących się na 43 różne typy, przy czym **16 z
tych typów istnieje w `core/` — 27 nie**. `d#"2026-04-17"` ma typ
`DateTime`, a `url#"..."` ma typ `Uri` — żadnego z nich `core/` nie
deklaruje, więc nie można na nich nic wywołać; `sql#"..."` ma typ
`SqlQuery`, również nieobecny. Wśród znaczników mających typy bazowe
`sh#"..."` (`sh`/`shell`/`bash`) obniża się bezpośrednio do
`ShellCommand.new(...)` z zabezpieczaniem znaków specjalnych argumentów,
podczas gdy większość pozostałych znaczników nadal przechowuje w czasie
wykonania zwykły tekst — z udokumentowanymi konsekwencjami w
[cookbook/regex](/pl/docs/cookbook/regex).

Trzy z pięciu form wymienionych w tym akapicie należą do tej grupy
brakujących typów. Sprawdź dowolną z nich w ten sam sposób — odpowiedź to
cały test:

```bash
grep -rnE '^ *(public |pub )?type +DateTime\b'  core/ --include='*.vr'
grep -rnE '^ *(public |pub )?type +JsonValue\b' core/ --include='*.vr'
```

Pierwsze polecenie nie wypisuje nic, a drugie wypisuje deklarację. Powyższa
liczba jest prawdziwa i analiza leksykalna jest prawdziwa; typowana wartość
na końcu w większości przypadków nie istnieje.
:::

### Kiedy Rust jest właściwym wyborem {#when-rust-is-the-right-call}

- Potrzebujesz ekosystemu crates.io już dziś.
- Tworzysz oprogramowanie wbudowane `no_std`, gdzie Rust ma dojrzałą
  historię wsparcia.
- Twój zespół jest już głęboko osadzony w Rust, a projekt nie zyska
  znacząco na typach uściślających.
- Chcesz prostszego systemu typów, który nadal wyłapuje błędy własności.

---

## Verum a Swift {#verum-vs-swift}

**Wspólne DNA**: dostępne zliczanie referencji w stylu ARC (`Shared<T>`),
klauzule `throws` przy funkcjach, dopasowywanie wzorców, protokoły.

### Czym różni się Verum {#where-verum-differs-1}

- **Trzy poziomy referencji a jednolite ARC.** Poziom 0 w Verum to CBGR
  (nie ARC); `Shared<T>` istnieje, ale jest opcjonalne.
- **Typy uściślające.** Swift ich nie ma.
- **Abstrakcja typów i zależność.** `some P` w Swift ukrywa konkretny
  typ przy zachowaniu jego tożsamości; `any P` jest kontenerem
  egzystencjalnym, którego typ bazowy może się zmieniać. Żadnego z nich
  nie należy utożsamiać z konstrukcjami Π/Σ indeksowanymi wartościami
  w Verum. To różne mechanizmy, a nie hierarchia siły. Zobacz
  [nieprzezroczyste i opakowane typy protokołów w Swift](https://docs.swift.org/latest/documentation/the-swift-programming-language/opaquetypes/).
- **Weryfikacja SMT.** Swift jej nie ma.
- **Biblioteka standardowa uczciwa semantycznie.** `Array`, `String`,
  `Dictionary` w Swift są bliższe uczciwości operacyjnej.
- **3 główne zarezerwowane słowa kluczowe.** Swift ma ich ponad 70; Verum
  rezerwuje 3 główne słowa kluczowe (`let`, `fn`, `is`), podczas gdy 54 tokeny
  słów kluczowych nie mogą zostać związane w pozycji wiązania zmiennej (zobacz
  [Dokumentacja słów kluczowych](/pl/docs/reference/keywords)).

### Kiedy Swift jest właściwym wyborem {#when-swift-is-the-right-call}

- Tworzenie oprogramowania dla iOS / macOS.
- Chcesz przewidywalności ARC i ekosystemu Apple.

---

## Verum a OCaml {#verum-vs-ocaml}

**Wspólne DNA**: szkielet składni z rodziny ML, warianty z dopasowywaniem
wzorców, wnioskowanie o typach, szybka kompilacja, ekspresyjność
stawiająca podejście funkcyjne na pierwszym miejscu.

### Czym różni się Verum {#where-verum-differs-2}

- **Własność i referencje.** OCaml ma jednolity GC; Verum ma trzy
  poziomy referencji bez GC.
- **Typy uściślające.** OCaml ich nie ma.
- **Typy zależne.** OCaml ma GADT, ale nie ma typów Σ/Π ani ścieżek.
- **Efekty algebraiczne a konteksty.** OCaml 5 posiada efekty algebraiczne z wznawianymi
  procedurami obsługi oraz przełączaniem stosu opartym na włóknach.
  Verum ma **konteksty oparte na uprawnieniach** (`using [...]`) oraz
  jawne `throws` — świadomie lżejszą alternatywę. Konteksty to
  dyspozycja przez vtable w pamięci lokalnej zadania (~5–30 ns); nie
  obsługują `resume`, ale też nie płacą kosztu operacji efektu przy
  każdym wywołaniu. Ten kompromis wyjaśniono szczegółowo w
  [Język → System kontekstów → Czym konteksty *nie* są](/pl/docs/language/context-system#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects).
- **Współbieżność.** Verum dostarcza natywnie współbieżność strukturalną
  (`nursery`) oraz `select`; OCaml polega na bibliotekach `eio` / `lwt`.
- **DSL dowodów.** OCaml go nie ma; Verum integruje twierdzenia i taktyki.

### Kiedy OCaml jest właściwym wyborem {#when-ocaml-is-the-right-call}

- Potrzebujesz ciasnej pętli kompilacji do kodu natywnego, z której
  słynie OCaml.
- Chcesz efektów algebraicznych jako prymitywów bibliotecznych.
- Twój problem rozkłada się czysto nad GC; nie potrzebujesz drobnoziarnistej
  kontroli nad pamięcią.

---

## Verum a Haskell {#verum-vs-haskell}

**Wspólne DNA**: silny, ekspresyjny system typów; skłonność ku
domyślnej czystości; klasy typów (*protokoły* w Verum).

### Czym różni się Verum {#where-verum-differs-3}

- **Efekty i zależności.** `IO` w Haskellu reprezentuje akcje z jawnym
  sekwencjonowaniem; `using [...]` w Verum eksponuje wymagane uprawnienia
  kontekstów. Dostęp do zależności i kompozycja efektów to odmienne
  kontrakty. Twierdzenie o równej sile wyrazu wymagałoby zdefiniowanej
  translacji zachowującej zachowanie, efekty i procedury obsługi; żadna
  taka translacja nie została tu ustanowiona. Zobacz
  [semantykę WE/WY w Haskellu](https://www.haskell.org/onlinereport/haskell2010/haskellch7.html)
  oraz [system kontekstów Verum](/pl/docs/language/context-system).
- **Leniwość.** Haskell jest domyślnie leniwy. Verum jest gorliwy;
  leniwe struktury danych są opcjonalne.
- **Model pamięci.** Haskell ma GC. Verum ma trzy poziomy referencji.
- **SMT / weryfikacja.** Haskell polega na LiquidHaskell (dodatek);
  Verum integruje SMT jako pierwszoklasową fazę.
- **DSL dowodów.** Haskell nie ma zintegrowanego języka dowodów; Verum
  ma twierdzenia i taktyki.
- **Programowanie na poziomie typów.** `DataKinds` w GHC promuje
  odpowiednie typy danych do rodzajów (kinds), a rodziny typów wspierają
  funkcje na poziomie typów. Verum udostępnia konstrukcje funkcji
  zależnych i par zależnych; jego szersza reprezentacja kubiczna ma
  opisane wyżej granice fragmentów. Same te fakty nie ustanawiają
  zawierania się między pełnymi językami. Zobacz
  [promocję typów danych w GHC](https://ghc.gitlab.haskell.org/ghc/doc/users_guide/exts/data_kinds.html).

### Kiedy Haskell jest właściwym wyborem {#when-haskell-is-the-right-call}

- Twój zespół rozkwita w świecie leniwie-funkcyjnym.
- Chcesz istniejącego ekosystemu Hackage.

---

## Verum a Idris 2 / Agda / Coq / Lean {#verum-vs-idris-2-agda-coq-lean}

Systemy te łączą typy zależne oraz oddzielenie konstruowania dowodu
od jego sprawdzania. Ich rachunki, modele wykonania oraz wspierane
biblioteki różnią się między sobą; lista kontrolna cech nie jest
rankingiem siły matematycznej.

### Rzeczywisty punkt odniesienia dla Lean {#lean-s-actual-baseline}

Lean łączy język programowania z rozumowaniem formalnym. Jego jądro
sprawdza jawne termy, a niezależne implementacje programów sprawdzających
istnieją zarówno w Rust, jak i w samym Lean. Wiele programów
sprawdzających jest więc wspólną techniką inżynierską, a nie wyłączną
przewagą Verum.
[Dokumentacja jądra Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

Lean wspiera także wykonywalne definicje `partial` oraz `unsafe` wraz
z jawnymi ograniczeniami ich użycia w dowodach. Ogólna rekurencja
w kodzie aplikacyjnym nie wymaga, by każdy program był udowodniony jako
totalny.
[Dokumentacja rekurencji w Lean](https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/).

W obu systemach zaakceptowanie dowodu oraz ustalenie, że jego
stwierdzenie oznacza to, co zamierzał autor, to dwa osobne sprawdzenia.
Importowane aksjomaty oraz zaufanie do ewaluacji natywnej również należą
do wybranego profilu.
[Walidacja dowodu w Lean](https://lean-lang.org/doc/reference/latest/ValidatingProofs/).

### Konkretny kierunek Verum {#verum-s-concrete-direction}

Verum dąży do połączenia programowania systemowego, dyscypliny
pamięci/referencji, kontraktów oraz artefaktów dowodowych na jednej
platformie językowej. Jego użyteczne punkty rozszerzeń są konkretne:

| Mechanizm | Obecna powierzchnia | Wymagana granica |
|---|---|---|
| Odtwarzanie termów dowodowych | Domknięte certyfikaty Π/Σ/typu identyczności | Podaj dokładny rachunek, sprawdzane stwierdzenie i wspierany most źródłowy |
| Wiele strategii sprawdzania | Sprawdzanie bezpośrednie i NbE oraz polityka manifestu | Zachowaj wspólne zależności i niekompletne wyniki |
| Inwentarze fundamentów | Klasyfikacja cytowań i sprawdzenia znanych konfliktów | Klasyfikacja nie konstruuje interpretacji ani nie dowodzi niesprzeczności |
| Interoperacyjność teorii | Eksport i atrybucja frameworków | Oddziel szkice stwierdzeń od przetłumaczonych wyprowadzeń |
| Weryfikacja aplikacji | Kontrakty, kierowanie solverów i narzędzia wykonawcze | Wskaż zaufanie do solvera i zobowiązania zachowania semantyki wykonania |

[Dokumentacja granicy jądra](../architecture/trusted-kernel.md) określa,
co ustanawiają te interfejsy. [Most źródłowy](../verification/knowledge-systems.md#source-to-goal-boundary)
jawnie odrzuca formy AST, których typów i zakresów nie potrafi wiernie
przetłumaczyć; jest to odrębne od akceptowania ręcznie dostarczonych
termów formalnych. Ich połączenie jest wartościowe dla
[integracji systemów wiedzy](../verification/knowledge-systems.md):
założenia, świadectwa oraz zachowanie wykonywalne mogą być utrzymywane
razem w widocznym miejscu. Nie ustanawia to większej poprawności,
silniejszych fundamentów, wyższej wydajności ani pełnej parytetowości
funkcji względem innego dowodzika.

### Wybór narzędzia {#choosing-a-tool}

Używaj dowodzika i bibliotek, które już formalizują matematykę, od
której zależy Twój projekt. Oceń Verum wtedy, gdy jego integracja języka
aplikacyjnego i jawne interfejsy weryfikacji rozwiązują konkretny problem
inżynierski; sprawdź odpowiedni backend i fragment dowodowy na własnym
obciążeniu. Żaden z wyborów nie wymaga traktowania drugiego systemu jako
granicy teoretycznej.

---

## Verum a F\* {#verum-vs-f}

**Wspólne DNA**: typy uściślające, weryfikacja napędzana przez SMT,
nacisk na praktyczną weryfikację.

### Czym różni się Verum {#where-verum-differs-4}

- **Interfejsy automatyzacji.** Verum eksponuje kierowanie solverów
  oraz tryby weryfikacji. F\* łączy automatyzację SMT z programowalnymi
  taktykami Meta-F\*; sam dobór solvera nie szereguje ich mocy
  dowodowej. Porównaj wspierane cele, zachowane świadectwa i granice
  zaufania. Zobacz
  [taktyki F\*](https://fstar-lang.org/tutorial/book/part5/part5_meta.html).
- **Integracja systemowa.** Verum rozwija swój trójpoziomowy model
  referencji wewnątrz platformy językowej. F\* dysponuje wieloma
  ścieżkami ekstrakcji oraz narzędziami zweryfikowanego programowania
  imperatywnego, w tym Pulse dla kodu współbieżnego. Ich gwarancje
  pamięciowe i współbieżności zależą od wybranego fragmentu źródłowego
  oraz ścieżki ekstrakcji, a nie po prostu od języka wyjściowego.
- **Reprezentacja kubiczna.** Szerszy `CoreTerm` w Verum zawiera
  operacje kubiczne. Jest to konkretna powierzchnia rozszerzeń; nie
  oznacza twierdzenia, że dowolne dowody kubicznego HoTT są akceptowane
  przez jego minimalny program sprawdzający ani tłumaczone przez każdy
  backend.
- **Narzędzia.** Verum dostarcza LSP i narzędzia interaktywne. F\*
  wspiera zarówno Emacsa, jak i VS Code, w tym przyrostowy rozwój
  interaktywny. Oceń bezpośrednio odpowiedni edytor i przepływ pracy.
  [Oficjalny przegląd F\*](https://github.com/FStarLang/FStar/blob/master/README.md)
  opisuje wsparcie edytorów, ekstrakcję i Pulse.

### Kiedy F\* jest właściwym wyborem {#when-f-is-the-right-call}

- Piszesz kod systemowy celowany w Low\* (kryptografia, stosy sieciowe),
  gdzie istniejąca biblioteka standardowa i dowody F\* są elementem
  nośnym.
- Jesteś już głęboko osadzony w ekosystemie F\*.

---

## Verum a Dafny {#verum-vs-dafny}

**Wspólne DNA**: typy uściślające, weryfikacja napędzana przez SMT,
weryfikacja zorientowana na programistę.

### Czym różni się Verum {#where-verum-differs-5}

- **Integracja ze środowiskiem wykonawczym.** Dafny używa wybranego
  backendu kompilacji; Verum rozwija środowisko wykonawcze z trzema
  poziomami referencji. Porównaj konkretne kontrakty alokacji
  i weryfikacji dla docelowego obciążenia.
- **Kolekcje.** Sekwencje, zbiory i mapy w Dafny to matematyczne typy
  wartości o semantyce zdefiniowanej przez język. Ich skompilowane
  reprezentacje nie sprowadzają ich do cienkich nakładek na kolekcje
  gospodarza. Wybory nazewnicze Verum to preferencja API, a nie silniejsza
  gwarancja matematyczna.
- **Koindukcja.** Dafny wspiera koindukcyjne typy danych oraz największe
  lematy (greatest lemmas). Mechanizmy te różnią się od konstruktorów
  kubicznych/ścieżkowych w szerszej reprezentacji Verum; żaden nie
  zastępuje drugiego.
- **Tworzenie dowodów.** Dafny łączy zamykanie przez SMT z jawnymi
  lematami, indukcją, asercjami, blokami `assert ... by` oraz dowodami
  `calc`. Tryby weryfikacji w Verum konfigurują politykę sprawdzania
  i automatyzację; liczenie nazw trybów nie mierzy ekspresyjności
  dowodzenia. Użyteczne porównanie śledzi strukturę dowodu, założenia
  i odtwarzalne świadectwa dla tych samych zobowiązań.

Te mechanizmy Dafny opisano w jego
[podręczniku referencyjnym](https://dafny.org/dafny/DafnyRef/DafnyRef).

### Kiedy Dafny jest właściwym wyborem {#when-dafny-is-the-right-call}

- Potrzebujesz ścisłej integracji z .NET lub JVM.
- Chcesz sprawdzonego w boju zestawu dydaktycznego tego języka —
  piaskownica online świetnie nadaje się do wdrażania w weryfikację.

---

## Verum a Zig {#verum-vs-zig}

**Wspólne DNA**: nacisk na programowanie systemowe, jawna kontrola,
`comptime` (`meta` w Verum), brak ukrytych alokacji.

### Czym różni się Verum {#where-verum-differs-6}

- **Typy.** Verum ma typy uściślające i zależne; Zig ich nie ma.
- **Weryfikacja.** Verum ma weryfikację SMT jako fazę kompilatora; Zig
  polega na testach w czasie wykonania i `unreachable`.
- **Własność.** Zig jej nie ma; programista zarządza alokatorami jawnie.
  Verum ma CBGR + trzy poziomy.
- **Async.** Zig usunął async w wersji 0.11; async w Verum stawia na
  pierwszym miejscu współbieżność strukturalną.
- **Zarezerwowane słowa kluczowe.** Verum rezerwuje 3 główne słowa kluczowe
  (54 niemożliwe do związania w pozycji wiązania; zobacz
  [Dokumentacja słów kluczowych](/pl/docs/reference/keywords)); Zig ~40.

### Kiedy Zig jest właściwym wyborem {#when-zig-is-the-right-call}

- Chcesz ręcznej kontroli nad alokatorem na każdej granicy.
- Chcesz mniejszego języka niż Verum.
- Potrzebujesz kompatybilności z C oferowanej przez Ziga.

---

## Verum a Go / Java / Kotlin / Swift na serwery / C# {#verum-vs-go-java-kotlin-swift-for-servers-c}

Verum nie konkuruje bezpośrednio. Języki te celują w inne priorytety
— szybkie iteracje, zarządzane środowiska wykonawcze, szerokie
ekosystemy, narzędzia przemysłowe. Verum jest trudniejszy w nauce
i początkowo wolniejszy w pisaniu.

Pytanie brzmi, czy niezmienniki, z którymi dostarczasz kod, są warte
kosztu nauki. Usługa CRUD, która nie jest zweryfikowana, nie jest
katastrofalnie gorsza od usługi CRUD, która jest. Algorytm konsensusu,
który nie jest zweryfikowany, czasem *jest*. Wybieraj odpowiednio.

---

## Kiedy Verum jest właściwym wyborem {#when-verum-is-the-right-call}

- **Systemy krytyczne dla bezpieczeństwa**: jądra systemów, hiperwizory,
  kryptografia, konsensus, procesory transakcji.
- **Implementacje protokołów**, gdzie błąd o jeden (off-by-one) oznacza
  lukę CVE.
- **Systemy finansowe**, gdzie poprawność wygrywa z czasem wejścia na rynek.
- **Projekty badawcze**, które potrzebują prawdziwej wydajności
  kompilacji *oraz* prawdziwych dowodów.
- **Potoki danych i procesy ETL**, w których niezmienniki kształtu są
  elementem nośnym (zobacz [cookbook/shape-safe](/pl/docs/cookbook/shape-safe)).
- **Wszędzie tam, gdzie obecnie piszesz** `// SAFETY: ...` **i życzysz
  sobie, aby sprawdził to solver.**

## Kiedy Verum jest złym wyborem {#when-verum-is-the-wrong-call}

- Potrzebujesz skrzynki / pakietu, który jeszcze nie istnieje
  w ekosystemie Verum, a koszt jego przeniesienia jest zaporowy.
- Zespół nie jest gotowy na rozumowanie o typach uściślających (można
  je pominąć, ale to odbiera połowę wartości).
- Budżet poprawności domeny nie uzasadnia inwestycji w naukę (szybkie
  prototypy, skrypty, jednorazowe narzędzia).
- Potrzebujesz funkcji zarządzanego środowiska wykonawczego specyficznych
  dla platform .NET / JVM / JS.

---

## Zobacz także {#see-also}

- **[Zasady inżynierskie](/pl/docs/foundations/principles)** — dziesięć
  zasad inżynierskich, które wymusza Verum.
- **[Uczciwość semantyczna](/pl/docs/foundations/semantic-honesty)** —
  filozofia nazewnictwa kształtująca bibliotekę standardową.
- **[Weryfikacja stopniowa](/pl/docs/foundations/gradual-verification)**
  — drabina trzynastu strategii odróżniająca Verum zarówno od Rusta,
  jak i od Coqa.
- **[Migracja z Rusta / TypeScriptu / Go](/pl/docs/migrating/from-rust)**
  — konkretne przewodniki translacji.
