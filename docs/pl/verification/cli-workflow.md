---
sidebar_position: 13
title: "Praca z narzędziem CLI"
description: "Sprawdzaj kontrakty Verum, diagnozuj nieudane dowody i bezpiecznie używaj raportów JSON w CI."
locale: "pl"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/pl/docs/verification/cli-workflow"
---

# Praca z narzędziem CLI {#cli-workflow}

Zacznij od `verum check`, aby wychwycić błędy składni i typów. Użyj `verum verify`, aby przetestować sam kontrakt. [Praktyczny przykład](#4-typical-invocations) prowadzi przez poprawne zapytanie końcowe, błędne zapytanie końcowe oraz dzielenie przez zero w ramach tego samego CLI.

## Szybki start {#quick-start}

Zapisz ten samodzielny moduł, aby kolejno przetestować `verum check`, `verum verify` oraz `verum run --interp`:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. Przegląd poleceń {#1-command-overview}

Podczas edycji używaj `check` oraz `verify`. Na potrzeby szerszego przeglądu uruchom `analyze` na projekcie oraz `audit` na założeniach zaufania. `smt-info` opisuje dostępne solwery, a `smt-stats` odczytuje telemetrię. Pełny zestaw narzędzi zob. [Polecenia CLI](../tooling/cli.md).

## 2. `verum check` — pliki i projekty {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### Flagi {#flags}

Dla pojedynczego pliku `--parse-only` zatrzymuje działanie po parsowaniu. Użyj `--script` dla pliku wymagającego składni skryptowej lub `--workspace` dla przestrzeni roboczej. Tych dwóch flag nie można łączyć.

### Kody wyjścia {#exit-codes}

Pomyślne sprawdzenie zwraca `0`. Błąd kompilacji podczas parsowania lub sprawdzania typów pliku zwraca `101`. Każdy inny kod niezerowy traktuj jako osobny błąd i przeczytaj komunikat diagnostyczny.

## 3. `verum verify` — kontrakty i twierdzenia {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

Gdy podano `FILE`, weryfikator analizuje jeden plik. Użyj `--function NAME`, aby wskazać konkretną deklarację. Bez ścieżki uruchom polecenie z katalogu głównego projektu. Aby uzyskać osobne raporty, nadaj każdemu plikowi własne wywołanie i własną ścieżkę wyjściową.

### Tryby weryfikacji {#mode-flags-layer-1-verificationlevel}

Domyślnym trybem jest `--mode proof`. Użyj `thorough` lub `certified`, aby wybrać odpowiednią strategię. Dla pliku `cubical` i `dependent` również wybierają ścieżkę dowodową. Tryb projektowy `runtime` wykonuje sprawdzenie bez dowodzenia kontraktów.

### Wybór strategii {#strategy-flags-layer-2-verifystrategy}

`verum verify` odrzuca `--mode static` i nie posiada opcji `--strategy`. Aby sprawdzić żądania `@verify(...)` na poziomie pojedynczych deklaracji, użyj [dyspozycji drabinkowej](#ladder-dispatch-ladder).

### Wybór solwera {#solver-selection}

Domyślną opcją jest `--solver auto`. Użyj `--solver capability` dla trasowania opartego na możliwościach lub `--solver portfolio`, aby zażądać kilku strategii. Zapisz dokonany wybór podczas porównywania uruchomień.

### Limit czasu i budżet {#timeout-and-budget}

`--timeout 60` ustawia limit czasu solwera w sekundach. `--budget 5m` ogranicza uruchomienie projektu, przy czym rozpoczęte już zapytanie może zakończyć się później. Gdy podano `FILE`, CLI wyświetla ostrzeżenie i ignoruje `--budget`.

### Kontrprzykłady {#counterexamples}

Wynik `failed` może zawierać model tekstowy w polu `counterexample`. Sprawdź te wartości względem warunku, który zawiódł. Brak modelu lub status `timeout` nie ustanawia [kontrprzykładu](./counterexamples.md).

### Profilowanie {#profiling}

`--profile` rozdziela czas analizy, przygotowania dowodu i weryfikacji. `--profile-obligation` dodatkowo wypisuje maksymalnie dziesięć najwolniejszych sprawdzeń. Zarówno `--profile-obligation`, jak i `--export PATH` włączają profilowanie. Dodaj `--show-cost`, aby uzyskać sugestie.

### Eksport {#export}

`verum verify FILE --export report.json` zapisuje raport z weryfikacji. Użyj świeżej ścieżki dla każdego uruchomienia, oddzielnej od pliku źródłowego. Wczesne błędy mogą pozostawić poprzedni raport nienaruszony.

Raport projektu podaje wynik każdego pliku w `files[].status`. Strategię dowodzenia podaje pole `mode`. Gdy `mode` ma wartość `compare`, strategię podaje pole `comparison_strategy`. `budget_status` ma wartość `exhausted`, jeśli z powodu limitu czasu pominięto plik lub etap porównania (`runtime_check`) z oznaczeniem `skipped_budget`. Wartość `exceeded` oznacza zakończenie wszystkich prac po terminie bez pominięć. W obu przypadkach kod wyjścia wynosi `105`.

`verum export` oraz jego alias `verum export-proofs` obsługują formaty `typed-ir` i `owl2-fs`. Żądania certyfikatów dowodów dla Lean, Coq, Agda, Dedukti lub Metamath zwracają kod `106` przed zapisaniem wyjścia. Zob. [Eksport dowodów](./proof-export.md).

### Tryby porównawcze i interaktywne {#comparison-and-interactive-modes}

Dla projektu `--compare-modes` porównuje weryfikację dowodową z samym sprawdzaniem. `--interactive` oraz `--interactive-tactic` otwierają tę samą sesję interaktywną. Pomiń `FILE` przy używaniu tych opcji.

### Dyspozycja drabinkowa (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json` uruchamia dyspozytor projektu oddzielnie. Odczytaj `theorems[].verdict`. Statusy `open` oraz `timeout` powodują porażkę uruchomienia. `dispatch_pending` oznacza błąd dla `thorough` i `certified`, a w pozostałych trybach ma charakter informacyjny. Jedynie `closed` oznacza, że dyspozytor zamknął zobowiązanie dowodowe.

Twierdzenie oczekujące jest liczone w `pending_strict` tylko raz, jeśli którakolwiek zadeklarowana strategia to `thorough` lub `certified`. W `totals` licznik `dispatch_pending` obejmuje `pending_strict`. Dodatnia wartość `hard_failures` daje kod wyjścia `105`. `hard_failures = open + timeout + pending_strict`.

### Weryfikacja przyrostowa z pamięcią podręczną domknięć (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

W trybie projektowym `--closure-cache` włącza buforowanie twierdzeń. `--closure-cache-root PATH` wskazuje katalog oraz również włącza buforowanie. Porównuj uruchomienia przy tych samych [danych wejściowych](../tooling/incremental-cache.md) i sprawdzaj rzeczywiste trafienia w pamięci podręcznej, zanim przypiszesz przyspieszenie ponownemu użyciu.

### Flagi debugowania {#debug-flags}

`--dump-smt DIR` oraz `--solver-protocol` pomagają inspekcjonować zapytania solwera. `--check-smt-formula FILE` sprawdza surową formułę SMT oddzielnie. Samo `--smt-proof-preference` nie wytwarza żadnego certyfikatu.

Lista zmienionych plików z `--diff` nie gwarantuje, że zweryfikowane zostaną wyłącznie te pliki. Podaj poleceniu konkretną ścieżkę, gdy liczy się izolacja.

### Kody wyjścia {#exit-codes-1}

Zwykłe uruchomienie `verum verify FILE` zwraca `0` w przypadku powodzenia. Błędy weryfikacji, w tym niespełnione zobowiązania oraz przekroczenia limitu czasu, zwracają `105`. CLI może zapisać plik JSON przed zwróceniem `105`. Inne błędy, takie jak nieprawidłowe argumenty, mogą mieć odmienne kody.

## 4. Odczytywanie trzech wyników weryfikacji {#4-typical-invocations}

Zapisz poniższy kod jako `sample.vr` w świeżym katalogu. Wszystkie trzy funkcje przechodzą kontrolę typów. Tylko pierwsza spełnia każde zobowiązanie dowodowe.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 Sprawdzenie wejścia {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

Wychwytuje to błędy w kodzie źródłowym przed uruchomieniem weryfikatora.

### 4.2 Weryfikacja niezmienionej wartości {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

Oczekuj kodu `0` i jednego wyniku z polem `function` ustawionym na `unchanged` oraz `status` ustawionym na `proved`. Ciało zwraca dokładnie obiecaną wartość.

### 4.3 Podważenie warunku końcowego {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

Oczekuj kodu `105` oraz `failed` dla funkcji `broken`. Ciało nadal zwraca `x`. Dowolny model z `result = x` przeczy ostrej nierówności. Sprawdź tę relację dla dowolnej liczby całkowitej wybranej przez solwer.

### 4.4 Znalezienie błędu w ciele funkcji {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

Oczekuj kodu `105` oraz `failed` dla `quotient`. Nawet bez jawnego warunku końcowego dzielenie musi być bezpieczne. Model podaje `b = 0`. Zdecyduj, czy wymagać niezerowego dzielnika, czy obsłużyć zero w ciele funkcji.

Poniższe pola pochodzą z `results[0]` w pliku `quotient.json`. Model ma postać tekstową, a jego formatowanie może się różnić.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 Sprawdzenie zmiany w CI {#4-5-migration-audit}

Uruchom oryginał oraz kopię ze zmienionym tylko jednym warunkiem. Wymagaj pomyślnej linii bazowej, zamierzonej porażki na zmienionej deklaracji oraz niezmienionych wyników dla pozostałych. Błąd parsera, przekroczenie limitu czasu lub niepowiązana awaria unieważnia ten test.

## 5. `verum analyze` — pakiet analizy statycznej {#5-verum-analyze-static-analysis-suite}

Inspekcjonuj ucieczkę referencji, użycie kontekstów oraz pokrycie uściśleń za pomocą `--escape`, `--context` lub `--refinement`. Użyj `--all`, aby zażądać wszystkich trzech.

## 6. `verum smt-stats` — statystyki solwera {#6-verum-smt-stats-telemetry}

`verum smt-stats --json` odczytuje zarejestrowane statystyki solwera. Zapisz je przed użyciem `--reset`. Podsumowanie sesji może obejmować więcej niż tylko badany plik.

## 7. `verum smt-info` — diagnostyka backendu {#7-verum-smt-info-backend-diagnostics}

Porównuj `verum smt-info --json` lokalnie oraz w CI, gdy te same dane wejściowe dają odmienne wyniki.

## 8. `verum audit` — wyliczenie granic zaufania {#8-verum-audit-trusted-boundary-enumeration}

Użyj `verum audit --proof-honesty`, aby zbadać jakość dowodów, oraz `--framework-axioms`, aby przejrzeć założenia. Wybierz `--format json` dla maszynowo czytelnego wyniku audytu.

## 9. Dokumentacja pliku konfiguracyjnego {#9-configuration-file-reference}

W pliku `verum.toml` projektu ustaw domyślny budżet i opcjonalnie nadpisz go w nazwanym profilu.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

Wybierz ten profil projektu poleceniem `verum verify --verify-profile release`. Jawne `--budget` ma pierwszeństwo.

## 10. Interoperacyjność {#10-interoperability}

### 10.1 Kontrakt kodów wyjścia {#10-1-exit-code-contract}

W CI sprawdź kod wyjścia procesu, a następnie dopasuj każdą oczekiwaną deklarację po `results[].function`. Sprawdź `status` i zbadaj `diagnostic`, jeśli jest obecne. Odrzuć brakujące lub zduplikowane wyniki.

Zliczaj `proved` i `tactic_checked` oddzielnie. `no_obligations` oznacza brak czegokolwiek do udowodnienia. `assumed`, `admitted`, `skipped` oraz `timeout` nie mogą poświadczać ukończonego dowodu.

Twierdzenie może pojawić się jako `theorem workspace_window_fits` w polu `function`. Zachowaj prefiks przy dopasowywaniu nazwy. Dla testu negatywnego sprawdź również, czy `counterexample` zawiera oczekiwanego świadka.

Łączna liczba `failed` obejmuje trzy wyniki. Sprawdź `results[].status` dla każdej deklaracji. Wiersz `failed` może zawierać kontrprzykład. Sprawdzenie `interrupted` zostało przerwane przedwcześnie, a sprawdzenie `inconclusive` nie zdołało rozstrzygnąć twierdzenia. Oba pozostawiają je otwarte.

### 10.2 Odczyt pasującego formatu JSON {#10-2-json-schema-stability}

`verify FILE --export PATH` wytwarza pola `results` oraz zliczenia zbiorcze. `verify --ladder --ladder-format json` wytwarza pola `theorems` oraz `totals`. `audit --format json` ma własny format. `verum verify` nie posiada ogólnej flagi `--json`.

### 10.3 LSP i Studio {#10-3-lsp}

`--lsp-mode` lub `VERUM_LSP_MODE` włącza diagnostykę w formacie JSON po jednym wpisie na wiersz. Nadal obowiązują `--export` i zwykłe kody wyjścia. Podczas weryfikacji projektu z `--mode runtime` bez porównania CLI zwraca zwykły tekst i ignoruje `--budget` i `--export`.

[Verum Studio](../tooling/studio.md) używa `verum-source-replay` do pojedynczych sprawdzeń dowodów. Zapisuj wybraną deklarację i profil obok każdego osobnego raportu CLI.

## 11. Szybka tabela rozwiązywania problemów {#11-troubleshooting-quick-table}

| Objaw | Działanie |
| --- | --- |
| Brak raportu | Sprawdź katalog docelowy, diagnostykę źródła oraz tryb LSP. |
| Nieoczekiwany sukces | Sprawdź nazwę deklaracji i poszukaj `no_obligations` lub pustego zbioru wyników. |
| Powolna weryfikacja | Użyj `--profile-obligation`, aby oddzielić czas solwera od analizy i konfiguracji. |
| Brakujący certyfikat | Sprawdź żądany format oraz diagnostykę dla kodu `106`. |

## 12. Zobacz również {#12-see-also}

- [Weryfikacja stopniowa](./gradual-verification.md)
- [Zaufane jądro](./trusted-kernel.md)
- [Trasowanie SMT](./smt-routing.md)
- [Kontrprzykłady](./counterexamples.md)
- [Narzędzia → CLI](../tooling/cli.md)
