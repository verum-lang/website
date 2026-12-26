---
sidebar_position: 2
title: Twoja pierwsza godzina
description: Otwórz przestrzeń roboczą Studio, uruchom program i skrypt oraz zweryfikuj ograniczony kontrakt funkcji.
locale: "pl"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/pl/docs/getting-started/first-hour"
---

# Twoja pierwsza godzina z Verum {#your-first-hour-with-verum}

Użyj Studio do edycji i inspekcji kodu źródłowego, a następnie skorzystaj z tego samego zestawu narzędzi Verum, aby go uruchomić i zweryfikować kontrakt funkcji. Każdy poniższy przykład stanowi kompletny plik.

## Otwórz przestrzeń roboczą {#open-a-workspace}

[Zainstaluj Verum](/pl/docs/getting-started/installation), utwórz pusty katalog i otwórz go:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Otwórz adres URL wypisany przez polecenie. Zachowaj jego poświadczenia sesji w tajemnicy.
Jeśli Twoja instalacja nie zawiera polecenia Studio, postępuj zgodnie z
[instrukcją budowania samodzielnego Studio](/pl/docs/tooling/studio#start-a-workspace).

Studio udostępnia eksplorator plików, edytor oraz panel wyników. Najedź kursorem na ikonę akcji, aby zobaczyć jej etykietę i skrót klawiszowy. Otwórz Settings, aby zmienić język interfejsu lub skróty klawiszowe. Studio działa lokalnie i wykonuje programy z uprawnieniami Twojego konta; korzystaj wyłącznie z przestrzeni roboczych zawierających kod, któremu ufasz.

## Uruchom kompletny program {#run-a-complete-program}

Zapisz poniższy kod jako `main.vr` w swojej przestrzeni roboczej, odśwież Explorer i otwórz plik:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Wybierz **Check source** (przycisk **Check**), a następnie **Run source** (**Run**). Program wypisze `49`. Gdy edytor jest aktywny, skrót Command/Ctrl + Shift + Enter uruchamia **Check source**, a Command/Ctrl + Enter uruchamia **Run source**. Obie akcje korzystają z przesłanego bufora edytora, więc niezapisana zmiana może mieć własny wynik. Skrót Command/Ctrl + S zapisuje kod źródłowy na dysk.

Równoważne polecenia terminalowe korzystają z pliku zapisanego na dysku:

```bash
verum check main.vr
verum run --interp main.vr
```

Zmień argument na `8` i uruchom ponownie: wynik zmieni się na `64`. Przed wykorzystaniem wcześniejszego wyniku do oceny bieżącego kodu sprawdź w panelu Results tożsamość źródła oraz status wybranego uruchomienia. Pomyślne uruchomienie potwierdza zachowanie dla tych konkretnych danych wejściowych; nie dowodzi poprawności funkcji dla każdej liczby całkowitej.

## Eksperymentuj ze skryptem {#experiment-with-a-script}

Zapisz ten kod jako `experiment.vr` i otwórz go w Studio:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Wybierz **Run source** (**Run**), aby wypisać `42`. Linia shebang włącza parsowanie skryptowe, co pozwala na używanie instrukcji najwyższego poziomu bez `fn main()`. Ten sam zapisany skrypt można uruchomić bezpośrednio:

```bash
verum experiment.vr
```

Skrypty współdzielą z aplikacjami język Verum oraz jego bibliotekę standardową. Zobacz
[tryb skryptowy](/pl/docs/getting-started/script-mode), aby poznać szczegóły dotyczące argumentów, uprawnień oraz backendów wykonawczych.

## Zweryfikuj ograniczony kontrakt {#verify-a-bounded-contract}

Zapisz ten kompletny program jako `increment.vr`:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

Warunek wstępny ogranicza akceptowane dane wejściowe do zakresu od `0` do `99`, gdzie dodanie jedności nie może spowodować przepełnienia typu `Int`. Warunek końcowy wymaga, aby zwracana wartość była większa od argumentu wejściowego. W terminalu zleć weryfikację tej funkcji:

```bash
verum verify increment.vr --function increment --timeout 15
```

Wiersz podsumowania raportuje osobno każdy przedział wyników — dla tego pliku:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(gdzie `1 without obligations` to `main`). Sprawdź, czy `proved` wynosi `1` oraz czy `failed`, `timeout` i `skipped` mają wartość `0`. Jest to wynik silnika weryfikacji formalnej dla wybranej funkcji oraz jej zadeklarowanego kontraktu w ramach modelu weryfikatora. Nie stanowi on dowodu poprawności całej aplikacji, kompilatora ani pełnego zachowania w czasie wykonania. Przekroczenie limitu czasu (timeout) lub pominięty warunek (skipped) nie oznacza pomyślnego dowodu.

Zamień `value + 1` na `value - 1` i uruchom ponownie to samo polecenie weryfikacji. Warunek końcowy nie zostanie spełniony; raport poda kontrprzykład, a polecenie zakończy się błędem. Przed przejściem dalej przywróć pierwotną implementację.

Akcja **Check a declaration** w Studio (Alt + Shift + Enter) sprawdza deklaracje **Logical theorem** oraz **Finite function contract** (funkcje boolowskie i funkcje operujące na wariantach bez pól). W przypadku kontraktów funkcji wykorzystujących arytmetykę całkowitoliczbową, takich jak `increment`, użyj powyższego polecenia CLI `verum verify`; samo sprawdzenie modułu oraz pomyślne wykonanie nie zastępują weryfikacji formalnej.

## Kontynuuj naukę {#continue-learning}

- [Przewodnik po języku](/pl/docs/getting-started/tour) — typy, funkcje i przepływ sterowania.
- [Studio](/pl/docs/tooling/studio) — nawigacja po projekcie, diagnostyka, przeglądane edycje agentów oraz wyniki powiązane ze źródłem.
- [REPL](/pl/docs/tooling/repl) — sesja terminalowa do szybkich eksperymentów.
- [Stopniowa weryfikacja](/pl/docs/verification/gradual-verification) — kontrakty i poziomy weryfikacji.
