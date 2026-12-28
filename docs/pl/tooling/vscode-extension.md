---
sidebar_position: 7
title: Rozszerzenie VS Code
description: "Verum dla VS Code — podświetlanie składni, LSP, podpowiedzi w treści, debugger, panel profilowania."
locale: "pl"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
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

## Szybki start {#quick-start}

Utwórz pojedynczy plik `.vr` w obszarze roboczym VS Code, aby kompleksowo potwierdzić podświetlanie składni, typy w podglądzie (hover), podpowiedzi w treści (inlay hints) oraz debugowanie za pomocą `verum run` / `verum dap`:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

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
- Rozpoczęciu lub rozwiązywaniu sesji debugowania typu `verum` (`onDebugResolve:verum`).
- Uruchamianiu lub rozwiązywaniu zadania Verum (`onTaskType:verum`).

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
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | Uruchamia `verum run <file>` jako zadanie VS Code (dopisywane jest `-- <args>`, gdy `verum.run.defaultArgs` nie jest puste). |
| `Verum: Run Test` | — | Uruchamia `verum test --filter <fn>`, gdy kursor znajduje się na deklaracji `fn`, lub `verum test` dla całego projektu (`verum test` wykrywa testy projektu i nie przyjmuje pozycyjnego argumentu `<file>`). |
| `Verum: Show Architecture` | — | Przenosi fokus na widok eksploratora `Verum Architecture` zasilany przez `verum/documentSnapshot`. |
| `Verum: Show Escape Analysis` | — | Wyświetla raport analizy ucieczki (escape analysis) CBGR dla symbolu `&` pod kursorem poprzez wywołanie `editor.action.showHover` (dymek podpowiedzi renderuje poziom, mutowalność, werdykt ucieczki oraz dostępność awansu). Emitowane przez akcję kodu LSP „View escape analysis details”. |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | Wysyła żądanie `verum/promoteToChecked`, aby awansować `&T` → `&checked T` z komentarzem dowodowym. |
| `Verum: Show Quick Fixes` | — | Wyzwala akcje szybkich poprawek edytora (w tym awaryjne sprawdzenia w czasie wykonania, gdy awans na podstawie analizy ucieczki jest niedostępny). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Wysyła żądanie `verum/inferRefinement` dla symbolu pod kursorem. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | Wysyła żądanie `verum/validateRefinement` w celu jawnej jednorazowej walidacji uściślenia pod kursorem. |
| `Verum: Profile Current File` | — | Wysyła żądanie `verum/getProfile` dla aktywnego pliku i wypełnia panel profilowania. |
| `Verum: Open Profile Dashboard` | — | Przenosi fokus na widok Webview eksploratora `Verum Profile`. |
| `Verum: Show CBGR Performance Profile` | — | Wyświetla rozbicie CBGR z profilu aktywnego pliku. |
| `Verum: Show Verification Timing Availability` | — | Informuje, czy dla aktywnego pliku dostępne są dane o czasie weryfikacji poszczególnych funkcji. |
| `Verum: Show Type Hierarchy` | — | Otwiera widok hierarchii typów LSP dla symbolu pod kursorem. |
| `Verum: Find All References` | — | Otwiera widok wszystkich odwołań LSP dla symbolu pod kursorem. |
| `Verum: Show Implementations` | — | Otwiera widok implementacji LSP dla symbolu pod kursorem. |
| `Verum: Restart Language Server` | — | Zatrzymuje i ponownie uruchamia `verum lsp`. |
| `Verum: Show Language Server Status` | — | Zapisuje bieżący stan serwera w kanale wyjściowym *Verum Language Server*. |
| `Verum: Format Document` | `Cmd+Shift+F` | Deleguje do `editor.action.formatDocument` poprzez formater LSP. |

Weryfikacja kontraktów dla całej funkcji (`verum.verifyFunction`) nie jest
udostępniana przez serwer języka; do zobowiązań dowodowych obejmujących całe
funkcje należy używać polecenia `verum verify` z linii poleceń.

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
| `verum.lsp.enable` | `true` | Główny przełącznik serwera języka Verum. |
| `verum.lsp.serverPath` | `"verum"` | Ścieżka do pliku wykonywalnego CLI `verum` (`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (limit < 100 ms) / `thorough` (< 1 s) / `complete` (używa skonfigurowanego limitu czasu). |
| `verum.lsp.enableRefinementValidation` | `true` | Włącza jawną walidację uściśleń pod kursorem; standardowa diagnostyka kompilatora pozostaje niezależna. |
| `verum.lsp.showCounterexamples` | `true` | Dołącza konkretne wartości świadków do błędów uściśleń. |
| `verum.lsp.showInlayHints` | `true` | Wyświetla w treści wywnioskowane typy i standardowe podpowiedzi inlay hints LSP. |
| `verum.lsp.diagnosticDelay` | `200` ms | Opóźnienie debounce (`0`–`2000` ms) przed odświeżeniem widoku architektury po edycji. |
| `verum.lsp.smtTimeout` | `50` ms | Limit czasu weryfikacji na pojedyncze zobowiązanie (`10`–`1000` ms) dla walidacji na żywo pod kursorem, przekazywany do `verum lsp` (limit czasu w trakcie budowania jest osobny; zob. `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Buforuje wyniki spod kursora według zawartości źródła, pozycji, trybu i konfiguracji. |
| `verum.lsp.cacheTtlSeconds` | `300` | Czas życia wpisu w pamięci podręcznej (`60`–`3600` s). Serwer dynamicznie zmienia pojemność/TTL po `workspace/didChangeConfiguration` — bez restartu. |
| `verum.lsp.cacheMaxEntries` | `1000` | Pojemność pamięci podręcznej (`100`–`10000`). Po zmniejszeniu najstarsze wpisy są usuwane. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Maksymalna liczba kroków śladu wykonania (`1`–`20`) dołączanych do kontrprzykładu. |
| `verum.lsp.showBreakingFixes` | `true` | Uwzględnia szybkie poprawki, które mogą naruszyć istniejących wywołujących. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` zrzuca ruch LSP do kanału wyjściowego. |

:::note{title="Ustawienia rozszerzenia a opcje inicjalizacji serwera LSP"}
`verum lsp` akceptuje dodatkowe klucze po stronie serwera w `initializationOptions`
LSP oraz `workspace/didChangeConfiguration` — w tym `verificationEngine`
(`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout` (który przyjmuje `smtTimeout` jako alias),
`lint.{enabled, profile, binary}` oraz `fmt.{enabled, binary}` (zobacz
[LSP → Konfiguracja](/pl/docs/tooling/lsp#configuration)). Obecny schemat
rozszerzenia VS Code deklaruje powyższe `verum.lsp.smtTimeout` i nie deklaruje
ustawień `verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*` ani `verum.fmt.*`; wewnątrz VS Code te opcje po stronie serwera
pozostają przy wartościach domyślnych `verum lsp` (`verificationEngine: "auto"`,
`lint.enabled: true`, `fmt.enabled: true`).
:::

### CBGR {#cbgr}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.cbgr.enableProfiling` | `false` | Włącza szczegółowe szacunki CBGR z serwera języka (cel `< 15 ns` na sprawdzenie). |
| `verum.cbgr.showOptimizationHints` | `false` | Opcjonalne podpowiedzi w treści (inlay hints) przy każdej referencji `&` sugerujące awans do `&checked T`. Domyślnie wyłączone; dymek podpowiedzi już wyświetla tę informację na żądanie. |

### Weryfikacja {#verification}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.verification.showCostWarnings` | `true` | Ostrzega, gdy pojedyncze zobowiązanie przekracza próg powolnej weryfikacji. |
| `verum.verification.slowThresholdMs` | `5000` | Próg powolnej weryfikacji (`100`–`60000` ms). |

### CodeLens, uruchamianie, formatowanie i debugowanie {#code-lens-run-formatting-and-debug}

| Ustawienie | Wartość domyślna | Znaczenie |
|------------|------------------|-----------|
| `verum.codeLens.enable` | `true` | Włącza/wyłącza wszystkie elementy CodeLens. |
| `verum.codeLens.showRunButton` | `true` | „▶ Run” nad `fn main`. |
| `verum.codeLens.showTestButton` | `true` | „▶ Test” nad `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Licznik odwołań nad symbolami najwyższego poziomu. |
| `verum.run.defaultArgs` | `[]` | Domyślne argumenty wiersza poleceń przekazywane po `--` przez `Verum: Run Current File`. |
| `verum.formatting.enable` | `true` | Włącza formatowanie przez serwer języka Verum (użyj `editor.formatOnSave`, aby formatować przy zapisie). |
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
  asynchroniczne, dowodowe oraz modyfikatory własności (`ref` / `move`) — są
  dopasowywane wyczerpująco. Deklaracje w stylu Rusta `struct` / `enum` /
  `trait` oraz makra z `!` **nie** należą do składni Verum i nie są
  podświetlane jako słowa kluczowe Verum.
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
| `sql` / `regex` / `json` / `html` / `url` / `date` | Szablony literałów z tagami |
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

Dopasowanie problemów `$verum` wyszukuje nagłówki diagnostyk w nawiasach
kwadratowych postaci `(error|warning|info)[A-Z\d+]: …`, po których następuje
`--> file.vr:L:C`. Ponieważ bieżące CLI Verum formatuje kody diagnostyk w
nawiasach ostrych (na przykład `error<E400>: …`), dopasowanie wyjścia zadań
przechwytuje wyłącznie wiersze z nawiasami kwadratowymi; aby przejść
bezpośrednio do błędów CLI, korzystaj z diagnostyki LSP na żywo w panelu
Problemy (Problems) lub z klikalnych łączy terminala (`file.vr:L:C`)
udostępnianych przez rozszerzenie.

## Rozwiązywanie problemów {#troubleshooting}

### Pasek stanu wyświetla `Verum: Error` {#status-bar-shows-verum-error}

Serwer LSP nie uruchomił się. Sprawdź kanał wyjściowy *Verum Language Server*,
aby zobaczyć właściwy strumień stderr. Najczęstsze przyczyny:

- Brak `verum` w `$PATH` — popraw ustawienie `verum.lsp.serverPath`.
- Wersja `verum` jest zbyt stara dla gramatyki użytej w pliku — pobierz
  ponownie plik binarny z [GitHub Releases](https://github.com/verum-lang/verum/releases)
  i zastąp `/usr/local/bin/verum`.
- Korporacyjny VPN przepisuje certyfikaty — bez związku; LSP korzysta ze stdio.

### Walidacja uściśleń pod kursorem zwraca `unknown` lub pomija złożone uściślenia {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

Gdy walidacja na żywo pod kursorem zwraca `unknown` dla złożonego uściślenia,
zmień `verum.lsp.validationMode` z `"quick"` (< 100 ms) na `"thorough"` (< 1 s)
lub `"complete"` i zwiększ `verum.lsp.smtTimeout` (domyślnie `50` ms, maksymalnie
do `1000` ms). W niestandardowych klientach LSP konfigurujących bezpośrednio
`verificationEngine` pamiętaj, że `"fast"` używa ograniczonego budżetu, a
`"disabled"` wyłącza zapytania robocze (zawsze zwracając `unknown`). Aby uzyskać
pełny budżet solvera, uruchom `verum verify` w CLI. Zobacz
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
awans zostaje odrzucony. Użyj zamiast tego `Verum: Show Quick Fixes`, aby
wstawić awaryjne sprawdzenie w czasie wykonania, gdy jest ono oferowane dla
tej referencji.

## Zobacz także {#see-also}

- **[LSP](/pl/docs/tooling/lsp)** — zestaw funkcji na poziomie protokołu, który
  udostępnia rozszerzenie.
- **[CLI](/pl/docs/tooling/cli)** — polecenia wywoływane przez akcje zadań /
  uruchamiania / testowania / debugowania.
- **[Instalacja](/pl/docs/getting-started/installation)** — instalacja pliku
  binarnego `verum` napędzającego rozszerzenie.
- **[Studio](/pl/docs/tooling/studio)** — graficzny obszar roboczy korzystający
  ze współdzielonej usługi językowej.
