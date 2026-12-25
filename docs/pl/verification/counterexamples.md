---
sidebar_position: 8
title: Kontrprzykłady
description: "Dokumentacja języka Verum: Kontrprzykłady."
locale: "pl"
canonicalId: "verification/counterexamples"
canonicalSha256: "76b8e2785694fa44"
slug: "/pl/docs/verification/counterexamples"
---

# Kontrprzykłady {#counterexamples}

> Gdy solver nie może udowodnić zobowiązania, zwraca `sat` dla
> zanegowanego celu — konkretne przypisanie wartości, które narusza
> twierdzenie. Verum przekształca te surowe modele w **praktyczne
> kontrprzykłady**, wskazujące rzeczywiste wartości w kodzie użytkownika.

Kontrprzykłady są w systemie dowodzenia odpowiednikiem nieudanego
testu z zapisanym wejściem. Zrozumienie tego, co znajduje się w
kontrprzykładzie, jak jest wyodrębniany i jak jest minimalizowany, stanowi
różnicę między szybką poprawką a porankiem spędzonym na analizowaniu
surowych zrzutów modeli solvera.

---

## 1. Kiedy emitowany jest kontrprzykład {#1-when-a-counterexample-is-emitted}

Każda z poniższych strategii generuje kontrprzykłady w razie niepowodzenia:

| Strategia    | Czy w razie błędu emituje kontrprzykład?                                               |
|--------------|----------------------------------------------------------------------------------------|
| `Runtime`    | Nie — asercja w czasie wykonania bezpośrednio zgłasza panikę z naruszającą wartością.  |
| `Static`     | Tak — błąd kompilacji z kontrprzykładem.                                               |
| `Formal`     | Tak — błąd kompilacji z kontrprzykładem.                                               |
| `Fast`       | Tak — ale minimalizacja jest pomijana (aby utrzymać krótki czas kompilacji).           |
| `Thorough`   | Tak — z minimalizacją oraz przebiegiem redukcji hipotez.                               |
| `Certified`  | Tak — z minimalizacją i adnotacją wskazującą, które backendy były zgodne.              |
| `Synthesize` | Syntezator nie zwraca kandydata; „kontrprzykładem” jest klasa wejść, dla której nie istnieje ciało w postaci zamkniętej. |

Zobowiązania, które zwracają `unknown` (solver przekroczył limit czasu
lub limit zasobów), NIE generują kontrprzykładów — solver nie zdołał
rozstrzygnąć problemu, więc nie skonstruowano żadnej instancji
naruszającej. Wynik `unknown` jest raportowany osobno wraz z diagnostyką
odróżniającą go od `sat`.

---

## 2. Anatomia kontrprzykładu {#2-anatomy-of-a-counterexample}

Pełny kontrprzykład (przy `--counterexample=full`) zawiera:

```text
error<E500>: contract violation — ensures clause failed
  --> core/math/arith.vr:42:5
   |
40 | fn safe_div(a: Int, b: Int) -> Int
41 |     requires b != 0
42 |     ensures result == a / b
   |     ^^^^^^^^^^^^^^^^^^^^^^^ this ensures clause is falsifiable
43 | {
44 |     a / b
45 | }
   |

Counterexample:
    a = -3
    b = 2
    result = -1   (expected: -2 for floor division, got -1 for truncation)

Contradiction:
    a / b computes via truncation: -3 / 2 == -1
    The ensures clause reads a / b symbolically as floor: -3 / 2 == -2
    The two disagree at negative dividends.

Source chain:
    - `result == a / b`   at line 42:13 (ensures clause)
    - body evaluates `a / b` via Int.div(a, b)  at line 44
    - Int.div is truncating; floor_div available as separate intrinsic

Suggested fixes:
  1. Use `a.floor_div(b)` if you meant floor division.
  2. Weaken the ensures to `a / b == result && (a < 0 && b > 0 ⇒ result * b >= a)`.
  3. Extract a pure helper that models truncation correctly, so it
     reflects.

help: run `verum verify --counterexample=minimal core/math/arith.vr`
      for the single-page version without source-chain detail.
```

Cztery pola (przypisania zmiennych wolnych, sprzeczność, łańcuch
źródłowy, sugerowane poprawki) są wytwarzane kolejno przez odrębne
etapy potoku; ścieżkę implementacji opisuje §4.

---

## 3. Tryby {#3-modes}

### 3.1 `none` {#3-1-none}

Wycisza wypisywanie kontrprzykładu; nadal emituje błąd. Używaj w
potokach CI, gdzie artefakty są zbierane osobno.

### 3.2 `minimal` (domyślny w `Fast`) {#3-2-minimal-default-in-fast}

Wyłącznie przypisania zmiennych wolnych. Jeden lub dwa wiersze na
zmienną:

```text
Counterexample:
    a = -3, b = 2, result = -1
```

### 3.3 `standard` (domyślny w `Static`, `Formal`) {#3-3-standard-default-in-static-formal}

Przypisania zmiennych wolnych + jednowierszowe stwierdzenie sprzeczności.
Bez łańcucha źródłowego i bez sugestii poprawek.

### 3.4 `full` (domyślny w `Thorough`, `Certified`) {#3-4-full-default-in-thorough-certified}

Wszystkie cztery pola pokazane w §2.

### 3.5 `json` {#3-5-json}

Czytelny maszynowo. Struktura jest stabilna między wersjami
(wersjonowany schemat). Przydatny dla integracji IDE i pulpitów CI.

```json
{
  "schema_version": 1,
  "file": "core/math/arith.vr",
  "span": { "start": { "line": 42, "col": 5 }, "end": { "line": 42, "col": 28 } },
  "clause": "ensures",
  "assignments": [
    { "name": "a", "value": -3, "type": "Int" },
    { "name": "b", "value": 2, "type": "Int" },
    { "name": "result", "value": -1, "type": "Int" }
  ],
  "contradiction": "a / b computes via truncation; ensures reads a / b as floor division",
  "source_chain": [
    { "file": "core/math/arith.vr", "line": 42, "col": 13, "reason": "ensures clause body" },
    { "file": "core/math/arith.vr", "line": 44, "col": 5,  "reason": "body evaluates via Int.div" }
  ],
  "suggested_fixes": [ "use .floor_div", "weaken ensures", "extract a pure helper" ]
}
```

---

## 4. Potok ekstrakcji {#4-extraction-pipeline}

Kontrprzykład jest budowany w trzech krokach. Wszystko z tej sekcji
znajduje się w `verum_smt::counterexample`.

### 4.1 Kroki 1 i 2 — Ekstrakcja modelu i nazewnictwo {#4-1-steps-1-and-2-model-extraction-and-naming}

Gdy warstwa SMT zwraca `sat`, `CounterExampleExtractor::new` pobiera
model solvera, a `extract(var_names, constraint)` przechodzi po nim
jednokrotnie, zachowując stałe, których nazwa deklaracji odpowiada jednej
z żądanych zmiennych, i konwertując każdą interpretację na
`CounterExampleValue` (`Int`, `Bool`, `Float`, `Text`, tablice).

Ekstrakcja i nazewnictwo są TYM SAMYM przebiegiem, a nie dwoma:
`extract_value` wyszukuje stałą PO JEJ NAZWIE W VERUM w deklaracjach
modelu, więc nie istnieje osobny etap surowy, z którego trzeba by
tłumaczyć z powrotem.

Implementacja: `verum_smt::counterexample::CounterExampleExtractor` —
najpierw `new(&model)`, następnie `extract(&var_names, constraint)`.

### 4.2 Krok 3 — Wiersz sprzeczności {#4-2-step-3-the-contradiction-line}

`CounterExample::new` wyprowadza swój `description` z przypisań oraz
naruszonego ograniczenia: pusta mapa przypisań daje `Constraint '<c>' is
always false`, a w przeciwnym razie opis wymienia pary `name = value`
w kolejności posortowanej obok ograniczenia.

Jest to krok formatowania nad modelem, a nie interpretacja abstrakcyjna
celu.

Implementacja: `CounterExample::new` (jej prywatna metoda
`generate_description`); renderowana dla użytkownika przez
`CounterExample::format_with_suggestions`.

### 4.4 Etap 4 — Minimalizacja {#4-4-stage-4-minimization}

Verum stosuje minimalizację w dwóch fazach — jednej czystej i jednej
wspieranej przez solver:

**Faza 4a: minimalizacja składniowa** (stosowana zawsze). Czysty
przebieg bez wywołań zwrotnych, który odrzuca każde przypisanie, którego
nazwa zmiennej nie pojawia się w łańcuchu naruszonego ograniczenia.
Solvery SMT często raportują stałe predykatów pomocniczych, których
użytkownik nigdy nie napisał; przebieg składniowy usuwa je, aby
kontrprzykład wspominał tylko o zmiennych, od których naruszenie
faktycznie zależy.

Dopasowywanie granic słów: `x` jest zachowywane tylko wtedy, gdy
ograniczenie zawiera `x` jako cały token identyfikatora — dopasowanie
podłańcucha w `xyz` NIE liczy się. Dzięki temu mechanizm przycinający
pozostaje zachowawczy względem wyników fałszywie ujemnych (wyniki
fałszywie dodatnie są tanie — zachowujemy nieużywaną zmienną; wyniki
fałszywie ujemne są błędami — ukrylibyśmy istotną zmienną).

**Faza 4b: minimalizacja metodą delta-debugging**
(`CounterExampleMinimizer::minimize`, osiągana przez
`CounterExampleAnalyzer::minimize`). Przyjmuje dostarczony przez
wywołującego predykat `is_failing` i odrzuca przypisania pojedynczo,
zachowując zmienną tylko wtedy, gdy jej usunięcie sprawia, że
zobowiązanie przestaje zawodzić. Predykat jest miejscem, w którym
następuje ponowne rozwiązywanie, więc koszt należy do wywołującego,
a nie do tego przebiegu.

Składanie potoku: `extract → minimize_syntactic → minimize`. Przebieg
składniowy zmniejsza dziedzinę wejściową dla przebiegu delta-debugging;
wywołujący, który nie dostarcza predykatu, uruchamia wyłącznie przebieg
składniowy (bez kosztu ponownego rozwiązywania).

Redukcje odbywają się na poziomie PRZYPISANIA (odrzuć zmienną i przetestuj
ponownie). Zawężanie wartości wewnątrz zmiennej — wyszukiwanie binarne
liczby całkowitej w kierunku zera, kurczenie `List<T>` element po
elemencie — nie jest zaimplementowane, podobnie jak limit czasu dla
tego przebiegu.

### 4.5 Krok 4 — Sugestie {#4-5-step-4-suggestions}

`verum_smt::counterexample::generate_suggestions(counterexample,
constraint)` odczytuje TEKST OGRANICZENIA oraz przypisania i emituje
porady w języku naturalnym. Obecnie zaimplementowane reguły to:

- porównanie liczbowe, którego świadek je narusza — „Add precondition:
  require `x > 0`”, wymieniając zmienną i ograniczenie pobrane z warunku;
- ograniczenie zawierające `/` — sprawdź dzielenie przez zero;
- ograniczenie wspominające `length` lub `size` — zweryfikuj, czy
  indeksy mieszczą się w granicach;
- w przeciwnym razie pojedyncza porada zapasowa: „Add stronger
  preconditions to rule out this case”.

Wyjście jest renderowane przez `CounterExample::format_with_suggestions`.

Baza reguł jest stałym łańcuchem instrukcji `if` nad łańcuchem
ograniczenia, a nie powierzchnią wtyczek ani analizą AST; nie ma
modułu reguł do rozszerzania.

### 4.6 Klasyfikacja kategorii awarii {#4-6-failure-category-classification}

Każdy kontrprzykład zawiera ustrukturyzowany znacznik `FailureCategory`,
który klasyfikuje tryb naruszenia bezpieczeństwa w czasie wykonania.
Kategoria steruje wysyłaniem szybkich poprawek w IDE, licznikami
telemetrii oraz odsyłaczami do dokumentacji — konsumenci rozgałęziają
logikę na podstawie kategorii zamiast parsować czytelny dla człowieka
łańcuch sprzeczności.

Taksonomia jest **zamknięta** (sześć znaczników, dodanie kolejnych
wymaga zmiany wersji języka) i dzieli się wzdłuż trzech ortogonalnych
osi za pomocą flag klasyfikatora. Pełna tabela:

| Kategoria             | `is_arithmetic_failure` | `is_memory_failure` | `has_quickfix_pattern` | `is_catch_all` |
|-----------------------|:-----------------------:|:-------------------:|:----------------------:|:--------------:|
| `DivisionByZero`      | ✓                       |                     | ✓                      |                |
| `ArithmeticOverflow`  | ✓                       |                     | ✓                      |                |
| `IndexOutOfBounds`    |                         | ✓                   | ✓                      |                |
| `NullDereference`     |                         | ✓                   | ✓                      |                |
| `NegativeValue`       | ✓                       |                     | ✓                      |                |
| `Other`               |                         |                     |                        | ✓              |

Dwa przekrojowe niezmienniki są utrwalone przez test dryfu
`meta_pin_failure_category_round_trip_and_partitions` w
`verum_smt::counterexample` i zgłaszają błąd testu, jeśli kiedykolwiek
się rozejdą:

* **Arytmetyczna ⊕ pamięciowa** — kategoria jest arytmetyczna,
  pamięciowa albo żadna z nich (kategoria zbiorcza), nigdy obie naraz.
  Utrwalone, aby ewentualna przyszła kategoria hybrydowa (np. „przepełnienie
  arytmetyki wskaźników”) wymusiła jawną reklasyfikację.
* **`has_quickfix_pattern ⇔ ¬is_catch_all`** — dokładna równość. Każda
  nazwana kategoria ma ustrukturyzowaną straż, którą IDE może
  zaproponować (`x != 0` dla `DivisionByZero`, sprawdzenie granic dla
  `IndexOutOfBounds` itd.); jedynie kategoria zbiorcza `Other` jej nie
  ma. Dodanie nowej nazwanej kategorii bez wzorca szybkiej poprawki
  ujawni się tutaj.

Każdy wariant przenosi pole `display_name` (np. `"Division by Zero"`,
`"Index Out of Bounds"`), które jest współdzielone przez format JSON
i emiter tekstowy — pojedyncze źródło prawdy dla czytelnej dla człowieka
etykiety kategorii. Starsza implementacja `Display`, która wcześniej
kodowała na sztywno sześć łańcuchów wyświetlania w linii, redukuje się
teraz do jednego wiersza odczytującego z tabeli `FailureCategory::meta()`.

Kategoria jest udostępniana w formacie JSON jako pole `category` obok
zestawu flag dla danego wariantu:

```json
{
  "schema_version": 1,
  "category": {
    "name": "division_by_zero",
    "display_name": "Division by Zero",
    "is_arithmetic_failure": true,
    "is_memory_failure": false,
    "has_quickfix_pattern": true,
    "is_catch_all": false
  },
  ...
}
```

Wtyczki IDE, które chcą wyświetlać filtr „pokaż tylko błędy
bezpieczeństwa pamięci”, lub pulpity CI zliczające osobno regresje
dziedziny arytmetycznej rozgałęziają się po flagach klasyfikatora zamiast
wyliczać nazwy wariantów. Nowe kategorie trafiają do dystrybucji z z góry
ustalonymi odpowiedziami flag klasyfikatora w tabelach faktów w stylu
`core_metadata`, co oznacza, że konsumenci nigdy nie muszą obsługiwać
ścieżek awaryjnych „nieznanej kategorii” — każda wartość
`FailureCategory` emitowana przez środowisko wykonawcze ma kompletny
zestaw faktów.

---

## 5. Kontrprzykłady dla zobowiązań skwantyfikowanych {#5-counterexamples-for-quantified-obligations}

Twierdzenia uniwersalne (`forall x in domain. P(x)`) wymagają
szczególnej uwagi. Solver zwraca pojedyncze `x`, które falsyfikuje `P`;
infrastruktura kontrprzykładów rozwija to do postaci:

```text
Counterexample (universal):
    forall x in 0..n. sorted[x] <= sorted[x+1]

    Falsifying x = 3, n = 5
    sorted[3] = 7
    sorted[4] = 2
    Contradiction: 7 <= 2 is false.

Source chain:
    - sorted comes from quicksort(arr)  at line 12
    - arr had no partial-order invariant on input
```

Twierdzenia egzystencjalne (`exists x. P(x)`) zgłaszają „nie znaleziono
świadka w ramach głębokości przeszukiwania” wraz z użytą głębokością;
twierdzenie może wciąż być prawdziwe powyżej tej głębokości — raport
mówi o tym wprost.

---

## 6. Kontrprzykłady a aksjomaty ramowe {#6-counterexamples-and-framework-axioms}

Jeśli dowód używa aksjomatu `@framework(id, "citation")` i kończy się
niepowodzeniem, diagnostyka wymienia zależność ramową:

```text
error<E500>: theorem proof failed
    bridge_to_n_7
    proof required framework axiom: baez_dolan_hda::aut_o_is_g2

  note: the framework axiom itself was trusted;
        the failure is in the non-axiom portion of the proof.
```

Pomaga to użytkownikowi odróżnić „brakuje mi kroku” od „zacytowałem
niewłaściwy aksjomat”.

Zobacz [Aksjomaty ramowe](./framework-axioms.md).

---

## 7. Gdy solver zwraca `unknown` {#7-when-the-solver-returns-unknown}

To nie jest kontrprzykład: solver nie zdołał rozstrzygnąć problemu.
Typowe przyczyny i środki zaradcze:

| Przyczyna                              | Środek zaradczy                                                            |
|----------------------------------------|----------------------------------------------------------------------------|
| Przekroczenie limitu czasu             | `--timeout 120` (lub strategia `Thorough`).                                |
| Eksplozja arytmetyki nieliniowej       | Przełącz na `--solver portfolio` lub `--mode thorough`; albo dokonaj ręcznej dekompozycji. |
| Nieograniczona instancjacja kwantyfikatorów | Dodaj `@trigger`, aby pomóc solverowi wybrać wzorce.                  |
| Predykat niepoddany refleksji          | Sprawdź ostrzeżenia refleksji — pominięty wpis wskazuje liść.              |
| Kombinacja teorii na trudnej granicy   | Użyj strategii `Certified`, aby ścigały się oba backendy.                  |

Diagnostyka dla `unknown` jest odrębna od kontrprzykładu — NIE twierdzi,
że teza jest fałszywa, a jedynie że solver nie zdołał rozstrzygnąć w
żadną ze stron.

---

## 8. Interaktywna eksploracja kontrprzykładów {#8-interactive-counterexample-exploration}

`verum verify --interactive` skanuje projekt, wypisuje pliki z
problemami weryfikacji i udostępnia nad nimi prosty wiersz poleceń:

```text
  Welcome to Verum interactive verification!
  Scanning project for functions with verification issues...

  Files with verification issues:

    1. core/math/arith.vr
       Issue: <the verifier's message>

  Commands:
    1-N:  Re-verify file with increased timeout
    help: Show proof tactics
    quit: Exit interactive mode

  >
```

Pętla dotyczy więc ponownej weryfikacji na poziomie PLIKU ze zwiększonym
budżetem czasu oraz przypomnienia o taktykach. Interaktywne podpolecenia
na poziomie pojedynczego zobowiązania nad kontrprzykładem (`show failed`,
`explain <n>`, `reduce <var>`, `trace`) nie są zaimplementowane.

Implementacja: `verum_cli::commands::verify::execute_interactive`.

---

## 9. Czym kontrprzykłady NIE są {#9-what-counterexamples-are-not}

- **Nie są testami.** Uruchomienie funkcji na wartości z kontrprzykładu
  może wywołać awarię albo nie; kontrprzykład jest logicznym
  kontrprzykładem wobec *specyfikacji*, niekoniecznie awarią w czasie
  wykonania.
- **Nie mają gwarancji minimalności.** Minimalizacja jest ograniczona
  czasowo (domyślnie 30s). Dla dużych zobowiązań zaraportowana instancja
  wciąż może dawać się zredukować.
- **Nie są dowodem `P(x)` dla wszystkich innych `x`.** Kontrprzykład
  dowodzi `¬∀ P`, tzn. istnieje jeden falsyfikator. NIE mówi, że
  „prawie wszystkie wejścia falsyfikują”.
- **Nie są stabilne między wersjami solverów.** Różne adaptery solverów
  mogą wybierać różne modele dla tego samego zapytania unsat;
  raportowany kontrprzykład jest tym, który dotarł pierwszy w wyścigu
  portfolio.

---

## 10. Rozszerzenia {#10-extensions}

- **Delta-debugging na poziomie AST**: minimalizacja samego programu,
  a nie tylko danych wejściowych, aby wyizolować sprzeczność.
- **Porównywanie kontrprzykładów (diffing)**: gdy dowód zaczyna zawodzić,
  porównanie nowego kontrprzykładu z ostatnim znanym poprawnym.
- **Odtwarzanie kontrprzykładów**: traktowanie kontrprzykładu jako
  ziarna testów właściwościowych; podstawienie go do `cargo run` /
  `verum run`, aby przećwiczyć konkretną maszynę.
- **Kontrprzykłady dla celów obciążonych kwantyfikatorami**: ulepszone
  raportowanie skolemizacji, tak aby niepowodzenia „exists x” podawały
  nazwę zmiennej związanej kwantyfikatorem zamiast syntetycznej stałej
  Skolema.
- **Integracja z IDE**: kontrprzykłady jako wbudowane podpowiedzi po
  najechaniu kursorem w VS Code (zobacz [LSP](../tooling/lsp.md)).

---

## Zobacz także {#see-also}

- [Trasowanie SMT](./smt-routing.md) — który backend wydał werdykt `sat`.
- [Dowody](./proofs.md) — gdy piszesz dowód, zamiast tego pokazywana
  jest zawodząca taktyka i jej cel resztkowy.
- [Strojenie wydajności](./performance.md) — jak profilować
  i przyspieszać weryfikację.
- [Przepływ pracy w CLI](./cli-workflow.md) — flagi kontrprzykładów
  w kontekście.
