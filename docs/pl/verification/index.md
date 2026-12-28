---
sidebar_position: 0
title: Weryfikacja
slug: "/pl/docs/category/verification"
description: "Dokumentacja Verum: Weryfikacja."
locale: "pl"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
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

## Szybki start {#quick-start}

Uruchom pojedynczy moduł Verum łączący typ uściślający, kontrakt funkcji, twierdzenie rozstrzygane przez SMT oraz wykonywalną funkcję `main`:

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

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
| `Proof`    | Udowodnij w czasie kompilacji ORAZ wyemituj certyfikat.       | Wywołuje dowody SMT lub taktykowe; domknięte natywne termy dowodowe (`.vproof` / `verum-native/1`) są sprawdzane przez jądro, natomiast nieprzejrzyste ślady solvera SMT są odrzucane przez `replay_smt_cert` z błędem `KernelError::UnsupportedSmtCertificate`. |

Wybór poziomu odbywa się na poziomie deklaracji, pliku lub projektu.
Kompilator przyjmuje domyślnie `Static` dla kodu z typami uściślającymi
oraz `Runtime` w pozostałych przypadkach; nadpisania znajdują się w
`verum.toml` (projekt), `@verify(<strategy>)` (deklaracja) lub `--mode`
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
| `Certified`       | `Reliable` wraz z walidacją krzyżową i sprawdzeniami w jądrze (natywne termy dowodowe używają `.vproof` / `verum-native/1`; `verum export` obsługuje `typed-ir` oraz `owl2-fs` i odrzuca zewnętrzne formaty asystentów dowodzenia z kodem wyjścia `106`). |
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
`VerifyStrategy`. Dalsze typowane konwertery (`VerifyStrategy::from_attribute_value`,
`VerificationLevel::from_annotation`, `VerifyAttr::from_attribute`) oraz
flagi CLI `--mode` / `--ladder` / `--coord` odrzucają nieznane nazwy
strategii zamiast ignorować je po cichu (parser powierzchniowy oraz surowe
`Manifest::validate()` akceptują dowolne formy atrybutów i napisów).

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
  otrzymują wyzwalacze wyodrębniane automatycznie z kształtów termów
  przez `verum_smt::translate::PatternExtractor` oraz walidowane
  strukturalnie względem diagnostyki `W502` / `W503` / `W504`
  (wyzwalacze są wnioskowane automatycznie; nie istnieje ręczny
  atrybut wyzwalacza).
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
- `Certified`: krzyżowo walidowana weryfikacja portfolio wraz ze
  sprawdzeniami formacji w jądrze dla obsługiwanych zobowiązań
  dowodowych.
- `Synthesize`: synteza funkcji w stylu SyGuS na podstawie klauzuli
  `ensures`; zwraca kandydujące ciało + certyfikat jego poprawności.

Każde wywołanie zapisuje telemetrię (taksonomia teorii, backend, wynik,
czas) w pamięci podręcznej statystyk sesji; zobacz `verum smt-stats`.

### 3.5 Sprawdzanie w jądrze i certyfikaty SMT {#3-5-kernel-checking-and-smt-certificates}

Istnieją dwie odrębne ścieżki artefaktów weryfikacji:

- Zamknięty certyfikat `.vproof` (lub przenośny osąd `verum-native/1`)
  przenosi jawny term dowodowy oraz deklarowany typ dla minimalnego
  mechanizmu sprawdzania typów Π/Σ/identycznościowych.
  `verum check-proof` ponownie sprawdza ten sąd bezpośrednio wewnątrz
  `verum_kernel`.
- `SmtCertificate` przenosi nieprzejrzysty ślad solvera, nazwę backendu,
  znacznik reguły oraz skrót zobowiązania. `replay_smt_cert` waliduje
  wersję schematu, znany backend, niepusty ślad, znacznik reguły i
  skrót zobowiązania, a następnie zwraca
  `Err(KernelError.UnsupportedSmtCertificate)` — certyfikaty SMT
  **nie** są zaufane ani odtwarzane jako wyprowadzenia jądra. Opakowanie
  `replay_smt_cert_with_obligation` dodatkowo weryfikuje, czy skrót
  zobowiązania certyfikatu zgadza się z oczekiwanym skrótem wywołującego,
  zanim deleguje do `replay_smt_cert`.

Powiązanie skrótem zapobiega zamianie artefaktów między nazwanymi
zobowiązaniami, ale nie dowodzi poprawności śladu solvera. Zobowiązania
rozstrzygnięte przez SMT zachowują zaufanie do solvera i warstwy
tłumaczenia, ponieważ poszczególne kroki wnioskowania solvera nie są
niezależnie rekonstruowane ani sprawdzane w `verum_kernel`. Ani nazwa
strategii `Certified`, ani pomyślny audyt nie zamieniają nieprzejrzystego
wyniku SMT w wyprowadzenie minimalnego termu dowodowego.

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
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>waliduje kopertę, zwraca Err(UnsupportedSmtCertificate)"]

    TacticDSL["DSL taktyk<br/>verum_smt::proof_search"] --> NativeProof["Natywny term dowodowy<br/>verum_kernel::verify_full"]
    NativeProof --> Module["sprawdzony osąd"]
    Logic["czyste predykaty<br/>refleksja uściśleń"] --> Translate
    Framework["aksjomaty ramowe"] --> Registry["Szerszy rejestr CoreTerm"]
    Cubical["termy kubiczne / HoTT"] --> Registry
```

- **Typy uściślające i predykaty poddane refleksji** → kodowane jako
  aksjomaty w translatorze; niewidoczne dla jądra (ograniczają symbole
  nieinterpretowane, a nie termy rdzeniowe).
- **Deklaracje `theorem`/`lemma`** → elaboracja i generowanie
  zobowiązań. Obsługiwane natywne termy dowodowe są sprawdzane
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
- **Certyfikaty SMT** → koperty `SmtCertificate` są walidowane pod kątem
  schematu, backendu, znacznika reguły oraz integralności skrótu
  zobowiązania przez `replay_smt_cert`, które następnie zwraca
  `Err(KernelError.UnsupportedSmtCertificate)` zamiast dopuszczać
  niesprawdzony ślad solvera do jądra.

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
term jądra. Wbudowane formy taktyk rozpoznawane przez `grammar/verum.ebnf`
oraz `verum_fast_parser` (pełna referencja w [Dowodach](./proofs.md)):

**Procedury decyzyjne**: `auto`, `smt`, `omega`, `ring`, `field`,
`simp`, `blast`, `trivial`, `contradiction`, `unfold`, `exact`.

**Strukturalne**: `assumption`, `intro` / `intros`, `split`,
`left`, `right`, `exists`, `witness`, `cases`, `induction`.

**Kubiczne / HoTT**: `cubical`, `category_simp`, `category_law`,
`descent_check` (oraz `refl` dla zwrotności).

**Kombinatory**: `try` / `try ... else`, `first`, `repeat`, `all_goals`,
`focus`, `fail`, `;`, `|`.

**Szkieletowe**: `have`, `show`, `suffices`, `let`, `obtain`,
`calc`, `apply`, `rewrite` (modyfikatory `using` są odrzucane w taktykach dowodowych).

**Wyjścia awaryjne**: `admit` (przyjmuje cel, oznaczany w certyfikacie),
`sorry` (przyjmuje cel). Użyj `verum audit --proof-honesty` oraz
`verum audit --framework-axioms`, aby wyliczyć przyjęte zobowiązania
oraz zaufane zależności ramowe.

Sam DSL taktyk jest rozszerzalny — własne taktyki deklaruje się za
pomocą słowa kluczowego `tactic` (`tactic name(...) { ... }`), komponują
one taktyki wbudowane i biblioteczne poprzez kombinatory algebraiczne
oraz pozostają poza zaufanym jądrem, ponieważ wytworzone termy dowodowe
są sprawdzane ponownie. Zobacz [DSL taktyk](./tactic-dsl.md), aby
tworzyć własne taktyki.

---

## 7. Warstwowanie aksjomatów ramowych {#7-framework-axiom-stratification}

Rzeczywiste twierdzenia zależą od zewnętrznych ram matematycznych:
dowód z kwantowej teorii pola opiera się na teorii miary; dowód
statystyczny opiera się na aksjomatach Kołmogorowa; wynik z teorii
kategorii może cytować HTT Luriego. Verum czyni tę zależność **jawną i
wyliczalną**:

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

Uruchomienie `verum audit --framework-axioms` wypisuje każdy aksjomat
ramowy osiągalny z publicznego API modułu wraz z cytatami. Wyjście
`--format json` jest czytelne maszynowo na potrzeby egzekwowania w CI
(np. „PR jest zabroniony, jeśli dodaje nową zależność ramową”).

Biblioteka standardowa dostarcza moduły aksjomatów ramowych w
`core/math/frameworks/`, obejmujące `lurie_htt`, `schreiber_dcct`,
`connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
`baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_acts`,
`diakrisis_biadjunction`, `diakrisis_extensions`,
`diakrisis_stack_model`, `bounded_arithmetic` oraz `msfs`. Zobacz
[Aksjomaty frameworka](./framework-axioms.md), aby zapoznać się z pełnym
inwentarzem oraz tworzeniem nowych.

---

## 8. Strategia stopniowej migracji {#8-gradual-migration-strategy}

Realistyczny projekt nie zaczyna jako w pełni zweryfikowany. Gradient
Verum pozwala wspinać się stopniowo:

1. **Prototyp** — brak adnotacji. Wszystko działa na poziomie `Runtime`;
   `check` i `run` działają bez żadnych wywołań SMT.
2. **Dodanie uściśleń** — `Int { > 0 }` dla kluczowego parametru.
   Domyślne ustawienie eskaluje do poziomu `Static` ze strategią
   `Formal`; nieudane dowody pojawiają się jako błędy budowania.
   Oznaczenie pojedynczych deklaracji za pomocą `@verify(runtime)` pozwala
   odroczyć niepowodzenia podczas iteracji.
3. **Dodanie kontraktów** — `requires` / `ensures` w sygnaturach
   funkcji. Zobowiązania dowodowe się rozszerzają; funkcja pomocnicza
   podlega automatycznej refleksji, jeśli jest czysta i
   jednowyrażeniowa. Refleksja jest tania.
4. **Pisanie twierdzeń** — `theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`.
   Teraz piszesz już dowody, a nie tylko adnotacje.
5. **Certyfikacja** — `@verify(certified)` dla twierdzeń i funkcji
   wymagających krzyżowo walidowanego sprawdzania oraz weryfikacji
   formacji w jądrze.
6. **Odtwarzanie i audyt** — `verum check-proof <file.vproof>` do
   ponownej weryfikacji natywnych certyfikatów przez zaufane jądro oraz
   `verum audit --external-prover-replay` do obsługiwanych sprawdzeń
   schematów w zewnętrznych dowodzarkach. Zwróć uwagę, że `verum export`
   obsługuje `typed-ir` i `owl2-fs` oraz odrzuca zewnętrzne formaty
   asystentów dowodzenia (`lean`, `coq`, `agda`, `dedukti`, `metamath`)
   z kodem wyjścia `106` przed zapisaniem jakichkolwiek plików.

Pełny zestaw poleceń zobacz w [Przebiegu pracy CLI](./cli-workflow.md);
zobacz [Korpusy dowodowe](./proof-corpora.md), aby dowiedzieć się, jak w
Verum organizowane są korpusy na dużą skalę.

---

## 9. Czego weryfikacja NIE robi {#9-what-verification-does-not-do}

Uczciwość jest częścią projektu. Kompilator **nie**:

- **Nie eliminuje każdego błędu.** Weryfikacja dowodzi *własności,
  które zapiszesz*. Poprawność samej specyfikacji znajduje się poza
  systemem.
- **Nie usuwa solvera z TCB dla zobowiązań SMT.** `Fast`, `Formal`,
  `Thorough`, `Reliable` oraz `Certified` polegają na solverze SMT i
  warstwie tłumaczenia w przypadku zobowiązań rozstrzyganych przez SMT,
  ponieważ `replay_smt_cert` zwraca
  `Err(KernelError.UnsupportedSmtCertificate)` zamiast akceptować
  nieprzejrzyste ślady solvera jako wyprowadzenia jądra. Niezależne
  sprawdzanie w jądrze dotyczy zamkniętych natywnych termów dowodowych
  (`.vproof` / `verum-native/1`).
- **Nie obsługuje nieograniczonego współbieżnego niedeterminizmu.**
  Rozumowanie asynchroniczne jest sekwencyjne (relacja happens-before +
  ufundowane szeregowanie); arbitralne wywłaszczanie nie jest
  pierwszoplanowym celem weryfikacji. Użyj `@lock_level(level: N)` oraz
  `@lock_order`, aby sprawdzać kolejność pozyskiwania blokad pod kątem
  braku zakleszczeń.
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
`verum audit` udostępnia **51 indywidualnych bramek audytowych** w ośmiu
pasmach inspekcyjnych oraz agregator `--bundle` (łącznie 52 flagi
bramek), wraz z siedmioma specyficznymi dla polecenia modyfikatorami
wyjścia i selekcji: `--backend`, `--details`, `--direct-only`, `--docker`
(modyfikator backendu kontenerowego dla `--cross-format-roundtrip`),
`--format`, `--no-coord` (pomija domyślnie włączony audyt współrzędnych
dla poszczególnych twierdzeń podczas zwykłego `verum audit`) oraz
`--strict`.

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
`--dependent-theorems <axiom>` · `--apply-graph` ·
`--bridge-discharge` · `--bridge-admits`.

**Pasmo higieny + koherencji** (7 bramek): `--hygiene` ·
`--hygiene-strict` · `--coord` · `--coord-consistency` ·
`--coherent` · `--epsilon` · `--proof-honesty`.

**Pasmo wieloformatowe + eksportu** (3 bramki): `--round-trip` ·
`--cross-format` · `--owl2-classify`.

**Pasmo mechanizacji + pokrycia** (6 bramek): `--htt-roadmap` ·
`--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` ·
`--verify-ladder` · `--ladder-monotonicity`.

**Pasmo narzędziowe** (2 bramki): `--proof-term-library` ·
`--signatures`.

**Pasmo prekompilowanego stdlib + rejestru** (5 bramek):
`--stdlib-layers` (klasyfikacja warstw w osadzonym archiwum) ·
`--proof-archive` (dekoduje tabelę `theorems` archiwum i ponownie
rozwiązuje każdy wpis) · `--cross-format-roundtrip` (cykl powrotny dla
każdego `theorem` / `lemma` / `corollary`) ·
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
- **Koperty certyfikatów SMT** — `replay_smt_cert` waliduje schemat
  koperty, backend, znacznik reguły oraz skrót zobowiązania przed
  zwróceniem `Err(KernelError.UnsupportedSmtCertificate)`; ślady solvera
  nie są odtwarzane ani uznawane za zaufane jako wyprowadzenia dowodowe
  jądra.
- **Inwentarze fundamentów i refleksji** — zadeklarowane wymagania i
  sprawdzenia polityki, odrębne od dowodów spójności.
- **Logika separacji i atestacja kompilatora** — jawne zobowiązania
  mostu i zachowania własności z indywidualnym statusem świadectw.
- **Korpus rozruchowy `kernel_v0`** — opisy reguł po stronie Verum oraz
  opakowanie wspierane manifestem wokół bezpośredniego mechanizmu
  sprawdzającego.

**Wyjścia**

- **Eksport (`verum export`)** — obsługuje `typed-ir` (wersjonowany
  typowany AST pojedynczego pliku) oraz `owl2-fs` (ontologia OWL 2);
  odrzuca zewnętrzne formaty asystentów dowodzenia (`lean`, `coq`,
  `agda`, `dedukti`, `metamath`) z kodem wyjścia `106` przed zapisaniem
  jakiegokolwiek wyjścia; zobacz [Eksport dowodów](./proof-export.md).
- **Ekstrakcja programów** — podnoszenie konstruktywnych dowodów
  poprzez izomorfizm Curry’ego–Howarda do wykonywalnego kodu (Verum /
  OCaml / Lean / Coq) za pomocą `@extract` / `@extract_witness` /
  `@extract_contract` oraz dyrektywy `realize="<fn>"` dla
  opakowań wiązań natywnych.

**Obserwowalność**

- **Profilowanie na poziomie zobowiązań** — podział
  `--profile-obligation` z czasami poszczególnych zobowiązań.
- **Kanały diagnostyczne solvera** — `--dump-smt` / `--solver-protocol`
  / `--lsp-mode` przekazywane przez każdy adapter solvera.
- **Stdlib `core.verify`** — powierzchnia skierowana do użytkownika
  odzwierciedlająca typy `VerificationLevel` / `ProofAttempt` /
  `VerificationOutcome` / `CoherenceCert` / koperty certyfikatu z
  kompilatora.
- **Koperta `SmtCertificate` (schemat v1)** — bramka `schema_version`,
  `verum_version` + `created_at` + dowolne `metadata`, maszynowo
  sprawdzana walidacja schematu przed odrzuceniem przez
  `UnsupportedSmtCertificate` przy odtwarzaniu.
- **Katalog bramek audytowych** — 51 indywidualnych bramek inspekcyjnych
  w ośmiu pasmach wraz z agregatorem `--bundle` rejestrującym
  potwierdzenia wykonania dla każdego uruchomienia
  (`l4_load_bearing: false`) oraz siedmioma modyfikatorami specyficznymi
  dla polecenia.

## Zobacz też {#see-also}

- [Architektura → zaufane jądro](../architecture/trusted-kernel.md)
  (perspektywa sprzętowa/ABI tego samego jądra)
- [Architektura → integracja SMT](../architecture/smt-integration.md)
  (punkty integracji do podmiany backendów)
- [Język → typy uściślające](../language/refinement-types.md)
  (składnia powierzchniowa)
- [Narzędzia → CLI](../tooling/cli.md) (`verum verify`, `verum audit`,
  `verum smt-stats`, `verum smt-info`)
