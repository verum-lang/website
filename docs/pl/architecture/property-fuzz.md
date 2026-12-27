---
sidebar_position: 13
title: "Fuzzing własności"
description: "Generatywny i mutacyjny fuzzing własności nad zestawem zalążków z kanonicznej baterii certyfikatów. Każda iteracja wybiera zalążek, losuje łańcuch 1–3 mutacji, stosuje go i uruchamia mutanta przez domyślny rejestr jąder (Slot A / B / C). Rozbieżności są automatycznie minimalizowane do najmniejszego przypadku błędu; obciążenie próbkowania jest obserwowalne przez instrumentację pokrycia dla mutacji, zalążków i rozkładu długości łańcuchów."
locale: "pl"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/pl/docs/architecture/property-fuzz"
---

# Fuzzing własności {#property-fuzz}

> Status: kluczowa bramka CI. 500 iteracji fuzzingu przy każdym
> wydaniu. Rozbieżności są automatycznie redukowane do najmniejszego
> przypadku błędu w celu analizy; instrumentacja pokrycia ujawnia
> obciążenie próbkowania, gdy bramka przechodzi pomyślnie.

## Szybki start {#quick-start}

Uruchom deterministyczną własność algebraiczną inwolucji (`reverse(reverse(xs)) == xs`), reprezentatywną dla niezmienników testowania własności i fuzzingu w Verum:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Dlaczego ta bramka istnieje {#1-why-this-gate-exists}

Kanoniczna bateria 24 certyfikatów sprawdza wyselekcjonowaną
powierzchnię — kształty, które autor jądra uznał za warte
przetestowania. Jednak jądro może zgadzać się na każdym
wyselekcjonowanym certyfikacie, a mimo to różnić się w przypadku
brzegowym, którego kurator nie przewidział. Dwa algorytmicznie
odmienne jądra współdzielące ścieżkę szybkiego odrzucania to
klasyczny martwy punkt: oba wcześnie odrzucają tę samą rodzinę
niepoprawnie zbudowanych termów i wyglądają identycznie, podczas
gdy subtelnie różnią się na kształtach bliskich poprawnemu typowaniu.

**Fuzzing własności** stanowi uzupełnienie dla długiego ogona:
przyjmuje kanoniczne certyfikaty ścieżki akceptacji jako **zalążki**
(seeds), stosuje mutacje strukturalne (1–3 na iterację) i przepuszcza
każdego mutanta przez każde zarejestrowane jądro. Niezmiennik
własności brzmi:

> *Dla każdego mutanta każde zarejestrowane jądro dochodzi do tego
> samego werdyktu (akceptacja albo odrzucenie).*

Rozbieżność jest sygnałem błędu w audycie — usterka implementacji
jądra polega dokładnie na takim przypadku. Wszystkie 500 iteracji
wykonuje się wyłącznie w ramach jednego procesu bez zależności
zewnętrznych, co utrzymuje bramkę lekką w CI.

Bramka uzupełnia [`--differential-kernel`](./three-kernel-differential.md)
(która uruchamia *wyselekcjonowaną* baterię kanoniczną przez ten
sam rejestr) oraz [`--differential-lean-checker`](./differential-lean-checker.md)
(która uruchamia wyselekcjonowaną baterię międzyjęzykowo Rust↔Lean).

## 2. Architektura {#2-architecture}

```
        seed_certificates() (15 kanonicznych certyfikatów ścieżki akceptacji +
                             1 ręcznie zbudowany głębszy zalążek kombinatora K = 16 zalążków)
                       ↓
     [iteracja N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutacje z gramatyki 11 mutacji
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (werdykty + raporty minimalizacji + pokrycie)
```

## 3. Zestaw zalążków {#3-seed-roster}

Zbiór zalążków pochodzi z **kanonicznej baterii certyfikatów ścieżki
akceptacji** — 15 certyfikatów akceptowanych przez każde
zarejestrowane jądro. Zestaw ten jest współdzielony z
`--differential-kernel`: regresja w dowolnej z tych bramek sprawdza
tę samą powierzchnię termów.

Zestaw uzupełniono o jeden dodatkowy, ręcznie zbudowany zalążek —
**kombinator K** (`λA. λB. λa. λ_. a` typu `ΠA. ΠB. Πa. Π_. A`),
który ma 4-poziomowe zagnieżdżenie wiązań, głębsze niż cokolwiek w
baterii kanonicznej. Daje to łańcuchom mutacji przestrzeń do
osiągania nowych kształtów, których same płytkie zalążki kanoniczne
nie mogłyby wygenerować.

Łącznie: 16 zalążków. Dodanie nowego certyfikatu ścieżki akceptacji
do baterii kanonicznej automatycznie dodaje go do zestawu zalążków
fuzzingu.

## 4. Gramatyka mutacji {#4-mutation-grammar}

11 mutacji obejmuje kluczowe krawędzie jądra:

| Mutacja | Działanie | Typowy efekt |
|---------|-----------|--------------|
| `LiftAllUniverses { delta }` | Dodaje `delta` do każdego `Universe(level)` ZARÓWNO w termie, jak i w typie, przechodząc przez składniki `Concrete` w `Level::Succ`/`Max` | Zwykle zachowuje typowalność (test kumulatywności) |
| `LiftTermUniversesOnly { delta }` | Podnosi uniwersa wyłącznie po stronie termu | Zwykle psuje — oba jądra MUSZĄ odrzucić identycznie |
| `LiftClaimedTypeUniversesOnly { delta }` | Podnosi uniwersa wyłącznie po stronie typu | Zwykle psuje — tak samo |
| `ReplaceTermWithUniverseZero` | Zastępuje term przez `Universe(Concrete(0))` | Zwykle psuje |
| `ReplaceClaimedTypeWithUniverseZero` | Zastępuje typ przez `Universe(Concrete(0))` | Zwykle psuje |
| `ReplaceTermWithFreeVariable { idx }` | Zastępuje term przez `Var(idx)` (zmienna wolna w pustym kontekście) | MUSI odrzucić jako `UnboundVariable` |
| `AppToNonFunction` | Opakowuje term w `App(term, Universe(0))` | MUSI odrzucić (`App` na niefunkcji) |
| `WrapTermInExtraLam { domain }` | Opakowuje term w dodatkową warstwę lambda | Zwykle psuje (zmienia się typ termu) |
| `SwapTermAndType` | Zamienia pola `term` i `claimed_type` | Zwykle psuje |
| `PiDomainToUniverseZero` | Zastępuje dziedzinę najwyższego wiązania Pi przez `Universe(0)` | Często psuje zgodność ciała |
| `LamDomainToUniverseZero` | Zastępuje dziedzinę najwyższego wiązania Lam przez `Universe(0)` | Często psuje |

**Łańcuch mutacji** to 1–3 mutacje stosowane sekwencyjnie.
Łańcuchy > 3 ulegają nasyceniu (mutacje przestają wytwarzać nowe
kształty) i marnują budżet CI. Stała wynosi `MAX_MUTATION_CHAIN_LEN = 3`.

## 5. Determinizm i odtwarzalność {#5-determinism-reproducibility}

Generator liczb pseudolosowych to xorshift64* inicjalizowany stałą
kampanii `base_seed` (`0xA174_F022_5EE7_DEAD`). Brak zależności od
pakietu `rand` — jądro utrzymuje minimalną powierzchnię zależności.

**Ten sam zalążek → ta sama sekwencja mutantów.** Rozbieżność
wykryta w CI może być analizowana metodą bisekcji przez lokalne
ponowne uruchomienie z zapisanym zalążkiem; dokładna trójka
`(iteration, seed_index, chain_tags)` w raporcie z audytu
jednoznacznie identyfikuje wadliwego mutanta.

## 6. Minimalizacja (shrinking) {#6-shrinking}

Po wykryciu rozbieżności uprząż testowa **automatycznie minimalizuje**
łańcuch do najmniejszego przypadku błędu.

Algorytm: zachłanne usuwanie po 1 elemencie, powtarzane do punktu
stałego. W każdym kroku próbuje się usunąć jedną mutację z łańcucha
(na każdej pozycji) i ponownie uruchamia weryfikację przez rejestr.
Pierwsze usunięcie, które *zachowuje* rozbieżność, staje się nowym
łańcuchem; proces jest powtarzany. Kończy się, gdy żadne
jednoelementowe usunięcie nie zachowuje rozbieżności.

Dla `MAX_MUTATION_CHAIN_LEN = 3` wymaga to co najwyżej 6 wywołań
rejestru na jedną minimalizację — koszt pomijalny wobec budżetu
czasowego CI.

Łańcuch zredukowany do pustego to klasa błędów o najwyższym
priorytecie: sam zalążek wywołuje rozbieżność, co oznacza, że dryf
implementacji jądra występuje na *niezmutowanej*, wyselekcjonowanej
powierzchni. Jest to raportowane osobno w wynikach audytu.

## 7. Instrumentacja pokrycia {#7-coverage-instrumentation}

Dla każdej kampanii rejestrowane są trzy osie pokrycia:

* **`per_mutation_hits`** — licznik dla każdego tagu mutacji.
  Mutacja z zerową liczbą trafień w ciągu 500 iteracji jest podejrzana
  (prawdopodobnie błąd w `sample_mutation` lub zmiana nazwy tagu).
* **`per_seed_hits`** — licznik dla każdego indeksu zalążka. W
  kampanii 500 iteracji na 16 zalążkach każdy zalążek powinien mieć
  ≈ 31 trafień (szeregowanie karuzelowe).
* **`chain_length_distribution`** — histogram obserwowanych długości
  łańcuchów. Indeks `i` przechowuje liczbę iteracji, których łańcuch
  miał długość `i+1`. Rozkład powinien być w przybliżeniu jednostajny
  na przedziale 1..=`MAX_MUTATION_CHAIN_LEN`.

Informacje te są wypisywane w zwykłym formacie wyjściowym, gdy
bramka **przechodzi pomyślnie** — pozwala to wykryć obciążenie
próbkowania, zanim ukryje ono błąd jądra.

## 8. Defekty, które ta bramka ma wykrywać {#8-defects-this-gate-is-designed-to-catch}

Klasy błędów wykrywane przez tę bramkę, których nie może wychwycić
`--differential-kernel` (wyselekcjonowana bateria):

* **Błędne przesunięcie de Bruijna w jednym z jąder** — przesunięcie,
  które jest spójne samo ze sobą, ale różni się od jądra opartego na
  domknięciach. Łańcuchy mutacji głęboko podnoszące uniwersa silnie
  testują kaskadę przesunięć.
* **Błąd o jeden w arytmetyce uniwersów** — każdy łańcuch zaczynający
  się od `LiftAllUniverses` bada drabinę uniwersów.
* **Dryf η-równoważności** — `WrapTermInExtraLam` wytwarza kształty
  η-redeksów; jądro pozbawione η-równoważności daje rozbieżny wynik.
* **Przechwycenie podstawienia na przesłoniętych wiązaniach** —
  połączone przepisania dziedzin (`PiDomainToUniverseZero`, a
  następnie `WrapTermInExtraLam`) tworzą wzorzec przesłaniania.

## 9. Uruchamianie lokalne {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Wyjście JSON (pełne szczegóły rozbieżności + macierz pokrycia).
verum audit --differential-kernel-fuzz --format json
```

Wyjście (fragment — bramka zaliczona):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Integracja w CI {#10-wiring-in-ci}

Część polecenia `verum audit --bundle`. Brak zależności zewnętrznych
— w pełni w procesie Rust.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Utrzymanie {#11-maintenance}

**Dodawanie zalążka**: dopisz certyfikat ścieżki akceptacji do
baterii kanonicznej. Zestaw zalążków fuzzingu pobierze go
automatycznie.

**Dodawanie mutacji**:

1. Dodaj wariant do wyliczenia `Mutation` w module
   differential-fuzz.
2. Zaimplementuj jego gałąź w `apply_mutation`.
3. Rozszerz stabilny tag diagnostyczny tego wariantu.
4. Rozszerz `sample_mutation`, aby go losowała.
5. Uruchom `verum audit --differential-kernel-fuzz`; nowy tag
   powinien pojawić się w macierzy pokrycia z niezerową liczbą
   trafień.

**Analiza rozbieżności**:

1. Odczytaj szczegóły rozbieżności oraz zminimalizowany łańcuch z
   raportu audytu.
2. Odtwórz mutanta, stosując minimalny łańcuch do
   `seed_certificates()[seed_index]`.
3. Wykonaj krok po kroku oba rozbieżne jądra niezależnie — jądro
   zwracające błędny werdykt względem reguł typowania w
   `crates/verum_kernel/src/proof_tree.rs` oraz
   `crates/verum_proof/src/proof_checker.rs` zawiera błąd.
4. Dodaj certyfikat regresyjny odzwierciedlający minimalnego mutanta
   do baterii kanonicznej, aby błąd nigdy nie powrócił po cichu.

## 12. Odsyłacze {#12-cross-references}

- [Zaufane jądro](./trusted-kernel.md) — Slot A.
- [Różnicowe sprawdzanie trzech jąder](./three-kernel-differential.md) —
  bramka bliźniacza na wyselekcjonowanej baterii (ten sam rejestr,
  inny rozkład wejść).
- [Różnicowy weryfikator Lean](./differential-lean-checker.md) —
  uzupełnienie międzyjęzykowe.
- [Powierzchnia CLI `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — pełna tabela flag audytu.
