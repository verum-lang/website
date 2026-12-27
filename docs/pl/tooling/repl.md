---
sidebar_position: 6
title: REPL
description: Interaktywna sesja terminalowa Verum wspierana przez pełny sprawdzacz typów, bibliotekę standardową, preludium skryptowe i interpreter VBC.
locale: "pl"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/pl/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` zapewnia interaktywną sesję terminalową wspieraną przez
pełny potok kompilacji Verum, wbudowaną bibliotekę standardową,
ładowane na żądanie preludium skryptowe oraz interpreter VBC. Użyj
[Verum Studio](/pl/docs/tooling/studio), gdy potrzebujesz graficznego
środowiska roboczego z nawigacją po projekcie, diagnostyką edytora i
zapisanymi wynikami.

## Szybki start {#quick-start}

Uruchom tę samodzielną funkcję w pliku lub wklej `fib` bezpośrednio do `verum repl`,
aby obliczać wyrażenia interaktywnie:

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## Uruchamianie {#launching}

```bash
verum repl
```

Wpisuj wyrażenia, wiązania lub deklaracje bezpośrednio w linii poleceń:

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

Czyste wyrażenia są automatycznie obliczane i wyświetlają swoją wartość.
Jawne wywołania wyjścia (`print(...)`, `println(...)`) oraz instrukcje
przepływu sterowania wykonują się bez duplikowania wydruku.

## Wyrażenia, wiązania i redefinicja {#expressions-bindings-and-redefinition}

- **Trwałe wiązania czasu wykonania**: Wiązania `let` (`let x = ...`,
  `let mut count = 0`) utrzymują się między kolejnymi zapytaniami dla
  dowolnej wartości czasu wykonania (`List`, `Map`, `Text`, rekordy,
  domknięcia oraz wartości rozpakowane przez `?`) bez wymagania
  adnotacji typów. Ponowne wprowadzenie `let x = ...` czysto przesłania
  poprzednie wiązanie.
- **Redefiniowalne deklaracje**: Elementy najwyższego poziomu `fn`,
  `type`, `protocol`, `const`, `static`, `implement`, `context` oraz
  `mount` utrzymują się między zapytaniami. Ponowne zdefiniowanie
  nazwanego elementu `fn`, `type`, `protocol`, `const` lub `static`
  czysto zastępuje wcześniejszą definicję zamiast zgłaszać błąd
  zduplikowanego symbolu.
- **Błędne dane wejściowe nie zatruwają sesji**: Błąd składniowy,
  typowy lub wykonania wycofuje nieudaną komórkę, zachowując wszystkie
  wcześniejsze poprawne wiązania i deklaracje.
- **Preludium skryptowe ładowane na żądanie**: Funkcje pomocnicze do
  skryptów (`args`, `env`, `read_file`, `write_file`, `json`, `toml`,
  `Regex`, `sh#"..."`, `glob`, `Duration`, `Instant`, `Http1Client`) są
  dostępne automatycznie bez ręcznych instrukcji `mount`.

## Edycja interaktywna i wejście wielowierszowe {#interactive-editing-and-multi-line-input}

W interaktywnych terminalach uniksowych `verum repl` udostępnia wbudowaną
edycję wiersza:

- **Obsługa kursora i edycja wiersza**: Strzałki w lewo/prawo, Home
  (`Ctrl-A`), End (`Ctrl-E`), Backspace, Delete, usunięcie do końca
  (`Ctrl-K`), usunięcie do początku (`Ctrl-U`), usunięcie słowa
  (`Ctrl-W`), wyczyszczenie ekranu (`Ctrl-L`) oraz anulowanie wiersza
  (`Ctrl-C`).
- **Trwała historia**: Strzałki w górę/w dół przeglądają historię
  poleceń zapisywaną między sesjami w `~/.verum/repl_history`.
- **Autouzupełnianie klawiszem Tab**: Uzupełnia polecenia `:commands`,
  słowa kluczowe Verum, nazwy z preludium skryptowego oraz aktywne
  wiązania i deklaracje z bieżącej sesji.
- **Tryb awaryjny bez TTY**: Gdy standardowe wejście jest podawane
  potokiem z pliku lub polecenia powłoki, REPL automatycznie przełącza
  się na zwykłe czytanie wierszy bez sekwencji sterujących.

Znak zachęty przełącza się na `...`, dopóki nawiasy okrągłe `()`,
kwadratowe `[]` lub klamrowe `{}` pozostają otwarte (ignorując
ograniczniki wewnątrz literałów napisowych i komentarzy). Użyj `:clear`
lub `Ctrl-C`, aby odrzucić oczekujący bufor wielowierszowy.

## Polecenia (`:`) {#commands}

| Polecenie | Działanie |
| --- | --- |
| `:help`, `:h` | Pokaż pomoc dotyczącą poleceń i przykłady. |
| `:quit`, `:q`, `:exit` | Zakończ sesję REPL i zapisz historię. |
| `:type`, `:t <expr>` | Wywnioskuj i wyświetl typ Verum wyrażenia `<expr>` za pomocą sprawdzacza typów. |
| `:load`, `:l <file>` | Przeparsuj, zweryfikuj i załaduj deklaracje z pliku `.vr` do sesji. |
| `:time <expr>` | Oblicz `<expr>` oraz podaj czas kompilacji i wykonania. |
| `:bindings`, `:b` | Wypisz aktywne w sesji instrukcje `mount`, deklaracje i wiązania `let`. |
| `:history` | Wypisz ostatnią historię poleceń sesji. |
| `:source` | Wypisz złożony kod źródłowy sesji. |
| `:status` | Pokaż podsumowanie potoku i sesji. |
| `:clear`, `:c` | Odrzuć oczekujący bufor wielowierszowy. |
| `:reset`, `:r` | Wyczyść wszystkie wiązania sesji, deklaracje oraz oczekujące wejście. |

Udane obliczenie w REPL jest dowodem wykonania w czasie rzeczywistym, a
nie dowodem formalnym. Użyj [weryfikacji CLI](../verification/gradual-verification.md),
aby formalnie zweryfikować kontrakty funkcji.

## Opcje CLI i nadpisania cech języka {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| Flaga | Efekt |
| --- | --- |
| `--preload FILE` | Parsuje, waliduje i ładuje deklaracje z `FILE` przed wyświetleniem pierwszego znaku zachęty. |
| `--skip-verify` | Uruchamia sesję w trybie weryfikacji w czasie wykonania zamiast automatycznego trybu weryfikacji, pomijając statyczne dowodzenie w celu szybszej pracy interaktywnej. |
| `--tier interpret\|aot\|check` | Nadpisuje `[codegen].tier`. |
| `--cbgr managed\|checked\|mixed\|unsafe` | Nadpisuje `[runtime].cbgr_mode`. |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | Nadpisuje `[runtime].async_scheduler`. |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | Przełącza generowanie kodu GPU oraz wybór backendu. |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | Przełącza bramki cech systemu typów (`[types]`). |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | Nadpisuje ograniczenia bezpieczeństwa (`[safety]`). |
| `--no-compile-time`, `--no-derive` | Wyłącza ewaluację w czasie kompilacji lub rozwijanie `@derive(...)` (`[meta]`). |
| `--dap` / `--no-dap`, `--dap-port PORT` | Konfiguruje flagi integracji DAP (`[debug]`). |
| `-Z KEY=VAL` / `--set KEY=VAL` | Powtarzalne nadpisanie w stylu manifestu stosowane po flagach wysokopoziomowych (na przykład `-Z types.universe_polymorphism=true` lub `-Z runtime.cbgr_mode=checked`). |

`verum repl` syntetyzuje bazowy zestaw cech profilu Application i stosuje
wszystkie flagi wysokopoziomowe, a następnie nadpisania `-Z` (w przypadku
konfliktu wygrywa `-Z`).

## Wstępne ładowanie plików {#preloading-files}

Załaduj deklaracje przed pierwszym znakiem zachęty za pomocą `--preload`
albo dynamicznie wewnątrz sesji poleceniem `:load`:

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## Uruchamianie skryptów poza REPL {#running-scripts-outside-the-repl}

Do poleceń jednowierszowych, potoków na standardowym wejściu lub plików
skryptowych bez wchodzenia do sesji interaktywnej użyj `verum -e '<expr>'`,
`verum -`, `verum script.vr` lub `verum watch script.vr`. Zobacz
[tryb skryptowy](../getting-started/script-mode.md) oraz
[Pierwsza godzina](../getting-started/first-hour.md).

## Zobacz także {#see-also}

- [Verum Studio](./studio.md)
- [Dokumentacja CLI](../reference/cli-commands.md)
- [Tryb skryptowy](../getting-started/script-mode.md)
