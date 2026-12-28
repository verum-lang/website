---
sidebar_position: 3
title: Trasowanie SMT
description: "Dokumentacja Verum: Trasowanie SMT."
locale: "pl"
canonicalId: "verification/smt-routing"
canonicalSha256: "0bf38a8e3dedd8c4"
slug: "/pl/docs/verification/smt-routing"
---

# Trasowanie SMT {#smt-routing}

Warstwa weryfikacji w Verum dysponuje każdym zobowiązaniem poprzez **router
możliwości**, który klasyfikuje zobowiązanie według teorii i wybiera odpowiedni
backend. Ta strona dokumentuje politykę trasowania.

:::note{title="Szczegół implementacji a kontrakt języka"}
Sam język **nie zobowiązuje się do żadnego konkretnego backendu weryfikacji**.
Obecne wydanie łączy za routerem wiele backendów SMT, ponieważ taka kombinacja
pokrywa teorie potrzebne warstwie weryfikacji Verum. Wszędzie tam, gdzie
poniżej wymieniono konkretny profil backendu, należy to traktować jako uwagę o
bieżącej implementacji — to kontrakt routera jest konstrukcyjnie nośny.
Przyszła wersja może całkowicie zastąpić leżące u podstaw solwery natywnym
weryfikatorem Verum; kontrakt powyżej tej strony nie ulega zmianie.
:::

## Szybki start {#quick-start}

Udowodnij bezpieczne pod względem przepełnienia obliczanie punktu środkowego
(`bounded_mid`) w trybie `@verify(formal)` przy użyciu liniowej arytmetyki
całkowitoliczbowej, kierowanej automatycznie do backendu SMT:

```verum
@verify(formal)
fn bounded_mid(lo: Int, hi: Int { self >= lo }) -> Int
    where ensures result >= lo,
          ensures result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    assert_eq(bounded_mid(10, 20), 15);
    assert_eq(bounded_mid(5, 5), 5);
    print(f"smt-routing ok: mid={bounded_mid(10, 20)}");
}
```

## Dlaczego więcej niż jeden backend {#why-more-than-one-backend}

Żadna pojedyncza procedura decyzyjna nie jest najlepsza w każdej teorii.
Empirycznie teorie grupują się w profile możliwości, a router przed
dyspozycją klasyfikuje zobowiązania do jednego z tych profili:

| Teoria                                    | Profil możliwości |
|-------------------------------------------|-------------------|
| Liniowa arytmetyka całkowitoliczbowa (LIA)| `arith-core` |
| Wektory bitowe                            | `bv` |
| Tablice                                   | `array` |
| Kwantyfikatory (ogólne, styl MBQI)        | `quantifier-mbqi` |
| Napisy                                    | `strings` |
| Nieliniowa arytmetyka rzeczywista         | `nlra` |
| Poszukiwanie modeli skończonych           | `fmf` |
| Synteza (SyGuS)                           | `synthesis` |
| Rozumowanie abdukcyjne                    | `abduction` |
| Optymalizacja (MaxSMT)                    | `optimisation` |
| Interpolacja                              | `interpolation` |

**Router możliwości** w Verum klasyfikuje każde zobowiązanie według teorii,
których używa, i przekazuje je do backendu, którego profil je pokrywa.

## Jak zlecasz trasowanie {#how-you-request-routing}

Nie wybierasz backendów bezpośrednio. Router możliwości dobiera backend na
podstawie mieszanki teorii zobowiązania; Ty wybierasz *strategię* (ile wysiłku
poświęcić). Strategie dotykające warstwy SMT:

### `@verify(formal)` — pojedynczy backend przez router (domyślnie) {#verify-formal-single-backend-via-the-router-default}

Router bada każde zobowiązanie. Zobowiązania łączące klasyczne teorie
(LIA + wektory bitowe + tablice) idą ścieżką `arith-core`; zobowiązania
obejmujące napisy, arytmetykę nieliniową lub poszukiwanie modeli skończonych
idą ścieżkami `strings`/`nlra`/`fmf`. Zobowiązania mieszane trafiają do
profilu, który pokrywa wszystkie zaangażowane teorie.

### `@verify(fast)` — pojedynczy backend, krótki limit czasu {#verify-fast-single-backend-tight-timeout}

Ta sama decyzja routera, ale backend otrzymuje 30 % bazowego limitu czasu, a
kosztowne techniki (portfel, ekstrakcja dowodów) są pomijane. Zobowiązania,
które nie rozstrzygną się szybko, wracają jako `unknown` i przechodzą do
sprawdzenia w czasie wykonania.

### `@verify(thorough)` / `@verify(reliable)` — portfel {#verify-thorough-verify-reliable-portfolio}

Każde zobowiązanie jest przekazywane równolegle do **wielu backendów** oraz
przeszukiwania dowodów opartego na taktykach. Wygrywa pierwsze `unsat`:

- Oba `unsat`: zaakceptowane.
- Oba `sat` ze zgodnymi kontrprzykładami: odrzucone z kontrprzykładem.
- `unsat` z jednego, `sat` z drugiego: **niezgodność backendów** — cel zostaje
  oflagowany i wymaga ręcznego przeglądu (bardzo rzadkie).
- Przekroczenia czasu: obsługiwane zgodnie z polityką `[verify]`.

Mnożnik limitu czasu: 2× wartości bazowej. Zalecane dla kodu krytycznego dla
bezpieczeństwa.

### `@verify(certified)` — portfel oraz ortogonalna walidacja krzyżowa {#verify-certified-portfolio-plus-orthogonal-cross-validation}

Uruchamia `thorough`, a dodatkowo ponownie sprawdza wynikowe zobowiązanie za
pomocą techniki ortogonalnej (`solve_cross_validate`). Niezgodność jest twardym
błędem budowania. Zamknięte natywne termy dowodowe są sprawdzane przez
`verum check-proof` (`.vproof` / `verum-native/1`). Warto odnotować, że
`verum export` obsługuje formaty `typed-ir` i `owl2-fs` oraz odmawia eksportu
do formatów zewnętrznych asystentów dowodzenia (Lean, Coq, Agda, Dedukti,
Metamath) z kodem wyjścia `106` jeszcze przed zapisaniem jakiegokolwiek wyjścia
— zob. [Eksport dowodów](./proof-export.md). Mnożnik limitu czasu: 3×.

### `@verify(synthesize)` — synteza {#verify-synthesize-synthesis}

Traktuje zobowiązanie jako *problem syntezy* — mając daną specyfikację,
weryfikator powinien wygenerować term, który ją spełnia, zamiast sprawdzać
dostarczony. Router przekazuje zobowiązanie do backendu, którego profil
możliwości pokrywa powierzchnię syntezy. Zobowiązanie musi zawierać jawną
specyfikację celu syntezy `SyGuSProblem`; żądania syntezy bez docelowej
sygnatury funkcji są odrzucane z czytelnym błędem zamiast cichego
przekierowania przez spełnialność. Używane do generowania niezmienników,
wypełniania luk i przeszukiwania taktyk. Mnożnik limitu czasu: 5×.

## Klasyfikacja {#classification}

Router możliwości klasyfikuje każde zobowiązanie, przechodząc po jego drzewie
AST:

1. Przejdź po AST zobowiązania.
2. Oznacz każdy węzeł jego teorią:
   - arytmetyka (LIA / NIA)
   - wektor bitowy
   - tablica
   - napis
   - sekwencja
   - typ danych
   - kwantyfikator
3. Wylicz sumę teorii.
4. Odszukaj `(zbiór-teorii, preferencja) → profil backendu` w tabeli możliwości.

Zagregowane decyzje trasowania oraz statystyki dla poszczególnych teorii
można sprawdzić za pomocą `verum smt-stats` (lub `verum smt-stats --json`):

```text
  Strategy dispatch
    Single-engine routing:     3783  ( 98.8%)
    Parallel (thorough):         47  (  1.2%)
    Cross-validated:              0  (  0.0%)

  Per-theory breakdown
    LIA        3281 goals,  100.0% solved,    12.00 ms avg
    String      502 goals,   98.4% solved,    34.00 ms avg
```

## Mechanizm zapasowy {#fallback}

Verum traktuje drugorzędne backendy nie jako „drugi wybór”, lecz jako
**komplementarny portfel procedur decyzyjnych**. Różne backendy mają rozłączne
mocne strony: gdy jeden zwraca `unknown` dla zobowiązania, inny często je
rozstrzyga i odwrotnie. Przełączenie zapasowe jest automatyczne i
przezroczyste — użytkownicy nigdy nie wybierają backendów ręcznie.

### Dwa poziomy trasowania {#two-levels-of-routing}

**Poziom 1 — router możliwości najwyższego poziomu.** Bada mieszankę teorii
zobowiązania i z góry wybiera *preferowany* profil backendu. Z tego korzysta
`@verify(formal)`: jeden backend na zobowiązanie, wybrany przez klasyfikację
teorii (zob. tabela powyżej).

**Poziom 2 — mechanizm zapasowy rozstrzygania na ścieżce dowodu.** Uruchamia
się wewnątrz potoku twierdzenie-dowód (`proof by auto`, `proof by smt`,
dyspozycja SMT na poziomie taktyk). Potok najpierw wysyła cel do głównego
backendu. W przypadku `Unknown` mechanizm zapasowy ponownie wysyła *to samo
zobowiązanie* do backendu komplementarnego o innej procedurze decyzyjnej.
Wyniki:

- `Unsat` z dowolnego backendu → cel jest prawdziwy; rekord dowodu odnotowuje,
  który profil backendu go rozstrzygął.
- `Sat` → kontrprzykład, odrzucenie.
- Wszystkie `Unknown` → `SmtTimeout`, spada do następnej taktyki lub zgłasza
  jako nieudowodnione.

Telemetria oraz metadane koperty zachowują znacznik rozstrzygającego backendu,
dzięki czemu audytorzy wiedzą, która procedura decyzyjna zamknęła zobowiązanie.

### Wyzwalacze mechanizmu zapasowego {#fallback-triggers}

```
główny Unknown         →  backend komplementarny (to samo zobowiązanie, nowy kontekst)
komplementarny Tmo     →  główny (symetrycznie — rzadsze w praktyce)
```

Konfigurowalne w `verum.toml` (`[verify.modules."..."]` jest parsowane w schemacie manifestu jako przyszłościowy klucz nadpisania dla poszczególnych modułów):

```toml
[verify]
default_strategy  = "formal"
solver_timeout_ms = 5000

[verify.modules."crypto.signing"]
strategy          = "certified"
solver_timeout_ms = 60000
```

## Buforowanie {#caching}

Każde zobowiązanie ma odcisk palca SMT-LIB. Wyniki dowodów (z pominięciem
pochodzenia) są buforowane między budowaniami. Bufor:

- jest przypisany do projektu (`.verum/verify-cache`, konfigurowalny przez `[verify].cache_dir`);
- przetrwa aktualizacje backendu, jeśli SMT-LIB zobowiązania jest identyczne;
- jest unieważniany, gdy wersje backendu zmieniają się w sposób mogący zmienić
  semantykę (załatane teorie, nowe procedury decyzyjne).

Sprawdź statystyki trasowania lub wyczyść buforowane werdykty:

```bash
$ verum smt-stats              # wydrukuj zagregowane statystyki trasowania
$ verum smt-stats --reset      # wyczyść telemetrię .verum/state/smt-stats.json
$ rm -rf .verum/verify-cache   # wyczyść buforowane werdykty SMT, aby wymusić ponowną weryfikację
```

## Telemetria {#telemetry}

Włącz trwałe statystyki trasowania za pomocą `verum build --smt-stats` lub
`[verify].enable_telemetry = true` / `[verify].persist_stats = true` w pliku
`verum.toml`. Zagregowane liczniki i czasy wykonania są zapisywane do
`.verum/state/smt-stats.json` (lub `$VERUM_STATE_DIR/smt-stats.json`) i
przeglądane przez `verum smt-stats [--json] [--reset]`.

## Pisanie zobowiązań przyjaznych dla solwera {#writing-solver-friendly-obligations}

- **Unikaj nieograniczonych kwantyfikatorów**, gdzie to możliwe.
  `forall i: Int. P(i)` to ostateczność;
  `forall i in 0..n. P(i)` zwykle wystarcza.
- **Utrzymuj nieliniowość lokalnie**. `a * b * c` jest w porządku;
  `(a * b * c) / (d * e * f)` prosi się o powolność.
- **Preferuj nazwane predykaty** (przez refleksję) zamiast formuł rozwijanych
  w miejscu — weryfikator może wielokrotnie wykorzystywać fragmenty dowodów.

## Ograniczenia {#limitations}

- Aktualizacje backendów są testowane na całym zestawie zgodności VCS, ale
  zachowanie backendów nie jest bitowo reprodukowalne między wersjami.
- Router jest dostrojony do zestawu wzorców; nietypowe obciążenia mogą uzyskać
  suboptymalne trasowanie. Podnieś strategię (`@verify(thorough)`) zamiast
  wymuszać backend — router zawsze wybierze poprawnie, mając wystarczająco
  dużo czasu.

## Router, jądro i TCB {#the-router-the-kernel-and-the-tcb}

Router możliwości wybiera, *do którego* backendu przekazać zobowiązanie; nie
dopuszcza jednak wyniku solvera do minimalnego jądra dowodzenia. Koperta
`SmtCertificate` przenosi nieprzezroczyste bajty śladu solvera, znacznik
backendu, znacznik reguły oraz skrót zobowiązania. Wewnątrz `verum_kernel`
funkcja `replay_smt_cert` waliduje te pola koperty (wersję schematu, znany
backend, niepusty ślad, znacznik reguły oraz skrót zobowiązania), a następnie
bezwarunkowo zwraca `Err(KernelError.UnsupportedSmtCertificate)` — ślady
solverów SMT **nie** są niezależnie rekonstruowane ani obdarzane zaufaniem
przez jądro dowodzenia.

W rezultacie zobowiązania zamknięte przez SMT zachowują zaufanie wobec
trasowanego backendu solvera oraz warstwy translacji `verum_smt::translate`
(walidacja krzyżowa w ramach `@verify(reliable)` / `@verify(certified)` ogranicza
defekty pojedynczego solvera poprzez wymóg niezależnej zgodności zamiast
odtwarzania kroków solvera w jądrze). Niezależne dopuszczanie przez jądro
dotyczy zamkniętych natywnych termów dowodowych (`.vproof` / `verum-native/1`)
sprawdzanych przez `verum check-proof` oraz `verum_proof`. Pełne rozliczenie
granic zaufania przedstawia
**[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**.

## Powierzchnia decyzyjna `SolverChoice` {#the-solverchoice-decision-surface}

Wewnętrznie typ `verum_smt::capability_router::SolverChoice` klasyfikuje
każdy wynik dyspozycji do czterech kategorii trasowania:

| Kategoria | Kiedy router ją wybiera |
|---|---|
| Pojedynczy główny backend (`confidence`, `reason`) | Zobowiązanie pasuje do profilu, który główny backend obsługuje wydajnie (LIA, wektory bitowe, tablice, MaxSMT, interpolacja). |
| Pojedynczy komplementarny backend (`confidence`, `reason`) | Napisy, sekwencje, poszukiwanie modeli skończonych, synteza, rozumowanie abdukcyjne lub nieliniowość z kwantyfikatorami, gdzie preferowany jest backend komplementarny. |
| `Portfolio { timeout_ms, tie_breaker }` | Oba backendy działają równolegle i wygrywa pierwsza definitywna odpowiedź; `tie_breaker` (`TieBreaker`) porządkuje jednoczesne powroty. |
| `CrossValidate { strictness, timeout_ms }` | `@verify(reliable)` i `@verify(certified)` — oba backendy muszą niezależnie się zgodzić zgodnie z `CrossValidationStrictness` (`ResultOnly`, `WithModel` lub `WithProof`). |

Pola `confidence` (`[0.0, 1.0]`) i `reason` są zapisywane w wewnętrznej
strukturze `SolverChoice` na potrzeby diagnostyki trasowania i logowania.
W CLI zagregowane liczniki trasowania (pojedynczy silnik, równoległe portfolio,
walidacja krzyżowa) oraz statystyki dla poszczególnych teorii sprawdza się za
pomocą `verum smt-stats` i `verum smt-stats --json` (a czyści za pomocą
`verum smt-stats --reset`).

## Wyspecjalizowane backendy poza pulą ogólnego przeznaczenia {#specialised-backends-beyond-the-general-purpose-pool}

Zarejestrowane są trzy dodatkowe backendy:

| Backend | Przeznaczenie |
|---------|---------------|
| `dependent_backend` | zobowiązania Π/Σ, których ogólna warstwa SMT nie może rozstrzygnąć bezpośrednio |
| `exhaustiveness_backend` | dowody wyczerpywalności dopasowania wzorców |
| `refinement_backend` | sprawdzenia subsumcji typów uściślających |

Router klasyfikuje każde zobowiązanie do *najwęższego* backendu, który potrafi
je rozstrzygnąć; szersze backendy ogólnego przeznaczenia stanowią rezerwę, gdy
wyspecjalizowane odrzucą zobowiązanie. Utrzymuje to szybkie ścieżki
wyspecjalizowane szybkimi, a powolną ścieżkę ogólną uruchamia tylko wtedy, gdy
jest potrzebna.

## Dyspozytory domenowe {#domain-specific-dispatchers}

Poza backendami ogólnego przeznaczenia Verum dostarcza wyspecjalizowane
*dyspozytory* — po jednym na każdą koncepcję języka Verum posiadającą
procedurę decyzyjną na poziomie weryfikacji. Każdy dyspozytor ponownie używa
istniejącej infrastruktury routera możliwości (bez nowej powierzchni FFI) i
tworzy ustrukturyzowany wynik, który weryfikator mapuje na poziom diagnostyczny.

| Dyspozytor | Przeznaczenie |
|---|---|
| `count_o_dispatch` | OWL 2 `count_o_unbounded` → Poszukiwanie Modeli Skończonych, gdy otaczający typ uściślający przenosi ograniczenie kardynalności. Zob. [OWL 2 §5](./owl2.md#5-the-counto-quantifier-of-quantity). |
| `count_o_recognizer` | Przebieg wstępny przechodzący po AST wywoływany z `RefinementVerifier::verify_refinement`. Wykrywa kanoniczny koniunkcyjny kształt `count_o_unbounded`, buduje `CountOQuery` i trasuje przez powyższy dyspozytor — czyniąc rozszerzony framework konstrukcyjnie nośnym zamiast samodzielnym. |

Przykład `count_o_dispatch` ilustruje ten wzorzec:

1. Sprawdzenie uściślenia po stronie Verum napotyka
   `count_o_unbounded(None, P)` w kontekście takim jak
   `{x : Int | x ≤ K ∧ x = count_o(_, P)}`.
2. Dyspozytor konstruuje `CountOQuery` (ciało predykatu w SMT-LIB, nazwa sortu
   indywidualnego, ograniczenie kardynalności).
3. Flaga routera możliwości wskazuje „wymagane poszukiwanie modeli skończonych”,
   trasując zapytanie do backendu, którego profil pokrywa FMF.
4. Dyspozytor emituje `FmfQuery` nad nieinterpretowanym sortem o kardynalności
   ≤ K, wywołuje backend FMF i wydobywa liczność ze znalezionego modelu.
5. 4-wariantowe `CountOResult` (`Decided` / `BoundExceeded` / `Unsupported` /
   `Timeout`) mapuje się na podniesienie do błędu / ciche przejście zapasowe /
   miękką porażkę zgodnie z poziomem diagnostycznym.

W trybie zaślepki (gdy backend FMF nie jest zlinkowany) dyspozytor zwraca
`Unsupported` i uruchamia się mechanizm zapasowy V1 wywołującego `Maybe.None`
— utrzymując ścieżkę budowania otwartą bez twardej zależności od konkretnego
zewnętrznego solwera.

## Zobacz także {#see-also}

- **[Stopniowalna weryfikacja](/pl/docs/verification/gradual-verification)**
  — powierzchnia 13 strategii oraz dwuwarstwowa architektura dyspozycji.
- **[Refleksja uściśleń](/pl/docs/verification/refinement-reflection)**
  — jak predykaty poddane refleksji rozszerzają słownik weryfikatora bez
  poszerzania TCB.
- **[Aksjomaty frameworka](/pl/docs/verification/framework-axioms)** —
  jawne postulaty (Lurie HTT, Connes, Petz, ...) dla wyników, których żaden
  backend SMT nie potrafi rozstrzygnąć.
- **[Architektura → integracja SMT](/pl/docs/architecture/smt-integration)**
  — wewnętrzna obsługa zobowiązań przez kompilator.
- **[Architektura → zaufane jądro](/pl/docs/architecture/trusted-kernel)**
  — granice zaufania oddzielające sprawdzanie natywnych termów dowodowych od
  walidacji kopert SMT (`Err(KernelError.UnsupportedSmtCertificate)`).
