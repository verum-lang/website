---
sidebar_position: 7
title: Rozszerzenie VS Code
description: "Verum dla VS Code — podświetlanie składni, LSP, podpowiedzi w treści, debugger, panel profilowania."
locale: "pl"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
slug: "/pl/docs/tooling/vscode-extension"
---

# Rozszerzenie VS Code {#vs-code-extension}

Rozszerzenie **Verum for VS Code** to podstawowa integracja IDE dla
języka Verum. Stanowi ono cienką nakładkę VS Code na `verum lsp` oraz
`verum dap` — główna praca (parsowanie, sprawdzanie typów, walidacja uściśleń,
analiza CBGR, weryfikacja oparta na SMT) odbywa się w pliku binarnym `verum`.
Rozszerzenie dostarcza warstwę edytora: podświetlanie składni, snippety,
polecenia, podpowiedzi w treści (inlay hints), akcje kodu, panel profilowania
oraz integrację debuggera.

## Instalacja {#install}

### Z Marketplace {#from-the-marketplace}

Zainstaluj [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) z Marketplace albo uruchom poniższe polecenie w terminalu. Rozszerzenie wymaga VS Code w wersji 1.150 lub nowszej.

```bash
code --install-extension MaximSereda.verum-vscode
```

### Z pliku `.vsix` {#from-a-vsix-file}

W widoku Rozszerzenia (Extensions) otwórz menu **…**, wybierz **Install from VSIX…** i wskaż pobrany plik `verum-vscode-<version>.vsix`.

Rozszerzenie wymaga obecności pliku binarnego `verum` w `$PATH` (lub ustawienia
`verum.lsp.serverPath` na ścieżkę bezwzględną). Zainstaluj łańcuch narzędzi
zgodnie z instrukcją w rozdziale [Instalacja](/pl/docs/getting-started/installation).

## Co znajduje się w pakiecie {#what-ships-inside}

| Komponent | Działanie | Mechanizm napędowy |
|-----------|-----------|--------------------|
| **Gramatyka TextMate** | Podświetlanie składni offline o pełnej zgodności gramatycznej ze [specyfikacją EBNF](../reference/grammar-ebnf.md) — słowa kluczowe, predykaty uściślające, surowe napisy wielowierszowe, literały z tagami, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Podświetlanie semantyczne** | Dodatki sterowane przez LSP nakładane na TextMate: typy uściślające vs zwykłe typy, poziomy referencji CBGR, identyfikatory dowodów, dostawcy / konsumenci kontekstów. | `verum lsp` → `textDocument/semanticTokens` |
| **Snippety** | Szablony wyzwalane prefiksem dla `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, kształtów uściśleń, literałów z tagami i bloków dowodowych. | `snippets/verum.json` |
| **Diagnostyka** | Wersjonowana diagnostyka kompilatora dla otwartych buforów; jawne wyniki uściśleń pod kursorem mają osobny status dowodu. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Akcje kodu** | Awansowanie `&T` → `&checked T`, wstawianie awaryjnego sprawdzenia w czasie wykonania, osłabianie uściślenia, konwersja do typu sigma. | `textDocument/codeAction` |
| **Podpowiedzi w treści (inlay hints)** | Wywnioskowane typy uściślające, wywnioskowane parametry generyczne, podpowiedzi poziomów CBGR. | `textDocument/inlayHint` |
| **Panel profilowania** | Widok Webview prezentujący metryki weryfikacji / CBGR / kompilacji oraz nawigację do gorących punktów (hot-spotów). | niestandardowe żądanie `verum/getProfile` |
| **Adapter debuggera** | Uruchamianie / krokowanie / punkty przerwania przez `verum dap` komunikujący się protokołem DAP przez stdio. | `verum dap --transport stdio` |
| **Dostawca zadań** | `build` / `run` / `test` / `check` powiązane z `verum` przy użyciu dopasowania problemów `$verum`. | VS Code task API |
| **Łącza w terminalu** | `file.vr:42:10` w dowolnym terminalu staje się klikalnym łączem. | VS Code terminal-link API |

## Aktywacja {#activation}

Rozszerzenie aktywuje się przy wystąpieniu dowolnego z poniższych zdarzeń:

- Otwarciu pliku `.vr` (`onLanguage:verum`).
- Otwarciu obszaru roboczego zawierającego `verum.toml` lub dowolny plik `.vr`.
- Rozpoczęciu sesji debugowania typu `verum`.

Podczas aktywacji rozszerzenie uruchamia:

```
${verum.lsp.serverPath} lsp --transport stdio
```

i utrzymuje klienta przy życiu przez cały czas działania okna. Pierwszy otwarty
plik `.vr` jest analizowany jako moduł. Późniejsze modyfikacje generują
wersjonowaną analizę; zaimportowane typy oraz kontrakty obejmujące cały projekt
wymagają sprawdzenia projektu.

## Eksploracja architektury {#explore-architecture}

Otwórz **Verum: Show Architecture**, aby przejrzeć deklaracje aktywnego pliku,
jawne wymagania kontekstowe, importy oraz diagnostykę. Drzewo wykorzystuje tę
samą odpowiedź `verum/documentSnapshot` co [Studio](./studio.md), bez drugiego
parsera w rozszerzeniu. Wybranie elementu przenosi do jego zakresu w kodzie
źródłowym.

Migawka musi odpowiadać identyfikatorowi URI, wersji oraz skrótowi źródła
otwartego bufora. Edycja, zamknięcie lub przełączenie dokumentów czyszczą
nieaktualne wpisy; spóźnione odpowiedzi nie mogą ich przywrócić. Jest to widok
na poziomie kodu źródłowego prezentujący architekturę jako typ (Architecture as
Type), a nie dowód zachowania w czasie wykonania czy pełna analiza
międzymodułowa. Aby zapewnić obsługę tego protokołu, zaktualizuj plik binarny
`verum` razem z rozszerzeniem.

Akcje uściśleń pod kursorem są jawne i wymagają zapisanego kodu źródłowego.
Wyniki oraz sugerowane edycje są sprawdzane pod kątem zgodności z rewizją
dokumentu przed ich wyświetleniem lub zastosowaniem. Cztery wyniki walidacji
to **valid**, **invalid**, **unknown** i **not applicable**; pusta lista
diagnostyki nigdy nie jest oznaczana jako zweryfikowana. Szczegółową granicę
opisano w sekcji [wyniki weryfikacji](./lsp.md#analysis-revisions-and-verification-outcomes).

## Polecenia {#commands}

Wszystkie polecenia znajdują się w kategorii **`Verum`** (Ctrl/Cmd-Shift-P):

| Polecenie | Domyślny skrót | Działanie |
|-----------|----------------|-----------|
| `Verum: Run Current File` | `Cmd+Shift+R` | `verum run <file>` w terminalu edytora. |
| `Verum: Run Test` | — | `verum test <file> --filter <fn>` w miejscu kursora. |
| `Verum: Verify Function Contracts` | — | Weryfikacja kontraktów dla całej funkcji nie jest udostępniana przez serwer języka; należy użyć przepływu pracy dowodzenia kompilatora. |
| `Verum: Show Escape Analysis` | — | Wyświetla raport analizy ucieczki (escape analysis) CBGR dla symbolu `&` pod kursorem. Przekierowuje do `editor.action.showHover`; dymek podpowiedzi zawiera już ustrukturyzowany markdown (poziom, mutowalność, werdykt ucieczki, dostępność awansu). Emitowane przez akcję kodu LSP „View escape analysis details”. |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Prosi serwer o awans `&T` → `&checked T` z komentarzem dowodowym. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Opakowuje w sprawdzenie awaryjne w czasie wykonania, gdy analiza ucieczki zawiedzie. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Prosi serwer o propozycję typu uściślającego dla symbolu pod kursorem. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Jednorazowa walidacja SMT uściślenia pod kursorem. |
| `Verum: Profile Current File` | — | Uruchamia profilowanie; wyniki zasilają panel. |
| `Verum: Open Profile Dashboard` | — | Przenosi fokus na widok Webview w panelu eksploratora. |
| `Verum: Restart Language Server` | — | Zamyka i ponownie uruchamia `verum lsp`. |
| `Verum: Show Language Server Status` | — | Bieżący stan + licznik awarii. |
| `Verum: Format Document` | `Cmd+Shift+F` | Deleguje do formatera LSP. |

Obsługiwane metody JSON-RPC `verum/*` wspierające inspekcję języka są
współdzielone ze Studio; serwer kieruje je przez
`LspService.build(...).custom_method(...)`. Warstwa SMT jest odizolowana za
dedykowanym wątkiem systemu operacyjnego `verum-smt-worker`, dzięki czemu
obiekty future procedur obsługi implementują `Send` — pełna ścieżka wywołania
została opisana w rozdziale
[LSP → Niestandardowe metody JSON-RPC `verum/*` — architektura](/pl/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture).

## Konfiguracja {#configuration}

Rozszerzenie odczytuje ustawienia w przestrzeni `verum.*`. Wartości domyślne
są zgodne z zaleceniami opisanymi w rozdziałach [CLI](/pl/docs/tooling/cli) i
[LSP](/pl/docs/tooling/lsp).

### LSP {#lsp}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.lsp.enable` | `true` | Główny przełącznik. |
| `verum.lsp.serverPath` | `"verum"` | Ścieżka do pliku binarnego `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (limit 100 ms) / `thorough` (1 s) / `complete` (skonfigurowany limit czasu). |
| `verum.lsp.enableRefinementValidation` | `true` | Włącza jawną walidację uściśleń pod kursorem; standardowa diagnostyka kompilatora pozostaje niezależna. |
| `verum.lsp.showCounterexamples` | `true` | Dołącza konkretne wartości świadków do błędów uściśleń. |
| `verum.lsp.showInlayHints` | `true` | Wyświetla w treści wywnioskowane typy i poziomy CBGR. |
| `verum.lsp.diagnosticDelay` | `200` ms | Opóźnienie (debounce) odświeżania widoku architektury po edycji. |
| `verum.lsp.verificationEngine` | `"auto"` | Niezależny od solvera tryb weryfikacji (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Używane pod spodem silniki weryfikacji są elementem wewnętrznym kompilatora. |
| `verum.lsp.verificationTimeout` | `50` ms | Limit czasu weryfikacji na pojedyncze zobowiązanie dla walidacji na żywo pod kursorem (limit czasu w trakcie budowania jest osobny; zob. `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Buforuje wyniki spod kursora według zawartości źródła, pozycji, trybu i konfiguracji. |
| `verum.lsp.cacheTtlSeconds` | `300` | Czas życia wpisu w pamięci podręcznej (TTL). Serwer dynamicznie zmienia pojemność/TTL po `workspace/didChangeConfiguration` — bez restartu. |
| `verum.lsp.cacheMaxEntries` | `1000` | Pojemność pamięci podręcznej. Po zmniejszeniu najstarsze wpisy są usuwane. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Maksymalna liczba kroków śladu wykonania dołączanych do kontrprzykładu. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` zrzuca ruch LSP do kanału wyjściowego. |

### CBGR {#cbgr}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.cbgr.enableProfiling` | `false` | Włącza profilowanie CBGR dla każdego dereferencjonowania (cel `< 15 ns` na sprawdzenie). |
| `verum.cbgr.showOptimizationHints` | `false` | Opcjonalne podpowiedzi w treści (inlay hints) przy każdej referencji `&` — zwarte etykiety (`0ns` dla kwalifikujących się do awansu, `~1.5ns` dla CBGR Poziomu 0, brak dla `&checked` / `&unsafe`). Pomijane w pozycjach typów (`fn f(p: &T)`). Domyślnie wyłączone; dymek podpowiedzi już wyświetla tę informację na żądanie. |

### Weryfikacja {#verification}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.verification.showCostWarnings` | `true` | Ostrzega, gdy pojedyncze zobowiązanie przekracza próg powolnej weryfikacji. |
| `verum.verification.slowThresholdMs` | `5000` | Próg powolnej weryfikacji. |

### Integracja lintera i formatowania {#lint-and-formatting-integration}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.lint.enabled` | `true` | Uruchamia `verum lint` przy publikacji diagnostyki dla zapisanych buforów. |
| `verum.lint.profile` | `null` | Opcjonalna flaga `--profile NAME` przekazywana do `verum lint`. |
| `verum.lint.binary` | `null` | Ścieżka do pliku binarnego `verum` używanego do lintowania (`null` wyszukuje w `PATH`). |
| `verum.fmt.enabled` | `true` | Używa `verum fmt` jako źródła prawdy dla `textDocument/formatting` (`false` przełącza na formater wbudowany w LSP). |
| `verum.fmt.binary` | `null` | Ścieżka do pliku binarnego `verum` używanego do formatowania (`null` wyszukuje w `PATH`). |

### CodeLens / formatowanie / debugowanie {#code-lens-formatting-debug}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.codeLens.enable` | `true` | Włącza/wyłącza wszystkie elementy CodeLens. |
| `verum.codeLens.showRunButton` | `true` | „▶ Run” nad `fn main`. |
| `verum.codeLens.showTestButton` | `true` | „▶ Test” nad `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Licznik odwołań nad każdym symbolem najwyższego poziomu. |
| `verum.formatting.enable` | `true` | Formatuj przy zapisie. |
| `verum.semanticHighlighting.enable` | `true` | Nakładaj tokeny semantyczne LSP na TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, pełna obsługa krokowania/punktów przerwania) lub `aot` (LLVM, ograniczona). |
| `verum.debug.dapServerPath` | `""` | Nadpisuje ścieżkę serwera DAP; pusta wartość przełącza na `verum.lsp.serverPath`. |

Zmiany ustawień są przekazywane na żywo przez
`workspace/didChangeConfiguration` — żadne z nich nie wymaga restartu.

## Model podświetlania składni {#syntax-highlighting-model}

Gramatyka jest **sterowana specyfikacją**: każde słowo kluczowe, forma literału
oraz postać atrybutu w [specyfikacji EBNF](../reference/grammar-ebnf.md) ma
odpowiadający wzorzec TextMate. Najważniejsze cechy:

- **Słowa kluczowe**. Wszystkie cztery poziomy — zastrzeżone (`let` / `fn` /
  `is`), podstawowe (`type` / `where` / `using`), sterowania przepływem,
  asynchroniczne, dowodowe — są dopasowywane wyczerpująco. Słowa w stylu Rusta
  `struct` / `enum` / `trait` / `impl` / `ref` / `move` / `drop` **nie** należą
  do składni Verum i nie są podświetlane.
- **Napisy**. Potrójne cudzysłowy `"""..."""` (zawsze surowe, zawsze
  wielowierszowe), napisy bajtowe `b"..."`, napisy interpolowane `f"..."` /
  `f"""..."""` (z zakresem specyfikatora formatu `{expr:format}` wewnątrz),
  literały znakowe `'x'`.
- **Literały z tagami**. `sql#"""..."""` oraz jego ~40 pokrewnych tagów
  formatów (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`, `rx`, `url`,
  `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`, `asm`, …) z osadzonymi
  zakresami właściwymi dla danego języka tam, gdzie ma to sens, a także
  interpolacją `${expr}`.
- **Predykaty uściślające**. Postać `{ self > 0 && self <= 100 }` po odwołaniu
  do typu jest wykrywana heurystycznie i przypisywana do zakresu
  `meta.refinement.verum`, z `self` podświetlanym jako zmienna językowa.
- **Atrybuty**. `@derive(A, B)` podświetla każdy wyprowadzany protokół;
  `@verify(formal)` sprawdza zgodność z 13 strategiami z gramatyki;
  `@name(args)` otrzymuje ogólne zakresy parametrów/wartości.
- **Brak `#[...]`**. Verum używa wyłącznie `@`; w języku nie ma atrybutów z
  kratką znanych z Rusta.
- **Brak makr `name!`**. Verum nie posiada składni makr z wykrzyknikiem —
  wszystkie konstrukcje czasu kompilacji używają `@` (`@derive`, `@const`,
  `@cfg`, `@sql_query`, definiowane przez użytkownika `@my_macro`).

## Ściągawka ze snippetów {#snippets-cheatsheet}

Najpopularniejsze prefiksy:

| Prefiks | Rozwinięcie |
|---------|-------------|
| `fn` | Definicja funkcji |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Funkcja z typowaną granicą błędu |
| `fn-using` | Funkcja z klauzulą `using [Context]` |
| `type` | Alias typu |
| `type-refined` | Typ uściślający (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Typ rekordowy / typ sumaryczny |
| `type-newtype` | Nieprzezroczyste opakowanie (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Formy `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Importy modułów |
| `match-maybe` / `match-result` | Dopasowanie wzorca dla `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Bloki obsługi błędów |
| `defer` / `errdefer` | Czyszczenie przypisane do zakresu |
| `async-fn` / `spawn` / `nursery` / `select` | Współbieżność asynchroniczna / strukturalna |
| `ref-checked` / `ref-unsafe` | Symbole poziomów CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Konstrukcje dowodowe |
| `sql` / `rx` / `json` / `html` / `url` / `date` | Szablony literałów z tagami |
| `fstring` / `fstring-multi` / `raw-string` | Kształty literałów napisowych |

## Debugowanie {#debugging}

Rozszerzenie dostarcza typ konfiguracji debugowania VS Code o nazwie `verum`.
Naciśnij klawisz F5 w dowolnym pliku `.vr`, aby uruchomić konfigurację
domyślną:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

Opcja `tier: "interpreter"` uruchamia program w interpreterze VBC (kod bajtowy
Verum) z pełną obsługą DAP (krok do środka, krok ponad, punkty przerwania,
inspekcja zmiennych). Opcja `tier: "aot"` linkuje natywnie i udostępnia
ograniczony zestaw punktów przerwania. Paleta początkowej konfiguracji oferuje
trzy szablony: *Debug Current File*, *Debug with Arguments*, *Debug (Stop on
Entry)*.

## Zadania {#tasks}

Rozszerzenie rejestruje typ zadania `verum`. W pliku `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Dopasowanie problemów `$verum` analizuje komunikaty postaci
`error[V####]: …` / `--> file.vr:L:C` i prezentuje je jako diagnostykę w panelu
Problemy (Problems).

## Rozwiązywanie problemów {#troubleshooting}

### Pasek stanu wyświetla `Verum: Error` {#status-bar-shows-verum-error}

Serwer LSP nie uruchomił się. Sprawdź kanał wyjściowy *Verum Language Server*,
aby zobaczyć właściwy strumień stderr. Najczęstsze przyczyny:

- Brak `verum` w `$PATH` — popraw ustawienie `verum.lsp.serverPath`.
- Wersja `verum` jest zbyt stara dla gramatyki użytej w pliku — pobierz
  ponownie plik binarny z [GitHub Releases](https://github.com/verum-lang/verum/releases)
  i zastąp `/usr/local/bin/verum`.
- Korporacyjny VPN przepisuje certyfikaty — bez związku; LSP korzysta ze stdio.

### Ustawienie `verum.lsp.verificationEngine` na `fast` lub `disabled` pomija złożone uściślenia {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Zachowanie zamierzone — `fast` używa ograniczonego budżetu weryfikacji dla
zachowania interaktywnej responsywności, natomiast `disabled` wyłącza zapytania
o uściślenia pod kursorem (zwracając `unknown`). Do codziennego sprawdzania
uściśleń używaj `auto` lub `balanced`, albo `thorough` podczas aktywnego
dowodzenia trudniejszych zobowiązań. Zobacz
[Weryfikacja / Routing SMT](/pl/docs/verification/smt-routing).

### Zobowiązania `@verify(formal)` przekraczają limit czasu podczas pisania {#verify-formal-obligations-time-out-while-typing}

Ustawienie `verum.lsp.validationMode` domyślnie ma wartość `quick` (budżet
≤ 100 ms). Dla intensywnie edytowanych plików, nad których dowodzeniem
aktualnie pracujesz, zmień je na `thorough` — dopuszcza ono próg 1 s i
ponawia próbę inną taktyką. Aby uzyskać pełne budżety czasowe solvera,
weryfikuj w trakcie budowania za pomocą `verum check`, a nie na bieżąco podczas
pisania.

### „Cannot promote: escape analysis could not prove safety” {#cannot-promote-escape-analysis-could-not-prove-safety}

Polecenie `Verum: Promote to &checked Reference` prosi kompilator o awansowanie
referencji CBGR do poziomu o zerowym narzucie. Jeśli analiza ucieczki (escape
analysis) nie jest w stanie udowodnić, że referencja jest lokalna na stosie,
awans zostaje odrzucony. Użyj zamiast tego `Verum: Add Runtime Check (Result<T, E>)`,
co opakuje dereferencję w wynik obsługujący błąd.

## Zobacz także {#see-also}

- **[LSP](/pl/docs/tooling/lsp)** — zestaw funkcji na poziomie protokołu, który
  udostępnia rozszerzenie.
- **[CLI](/pl/docs/tooling/cli)** — polecenia wywoływane przez akcje zadań /
  uruchamiania / testowania / debugowania.
- **[Instalacja](/pl/docs/getting-started/installation)** — instalacja pliku
  binarnego `verum` napędzającego rozszerzenie.
- **[Studio](/pl/docs/tooling/studio)** — graficzny obszar roboczy korzystający
  ze współdzielonej usługi językowej.
