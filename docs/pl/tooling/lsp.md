---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — diagnostyka, uzupełnianie kodu, podgląd (hover), kontrprzykłady uściśleń, podpowiedzi CBGR.
locale: "pl"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/pl/docs/tooling/lsp"
---

# Serwer języka {#language-server}

Polecenie `verum lsp` uruchamia domyślnie serwer **Language Server Protocol
3.17** przez `stdin`/`stdout`, a także obsługuje tryby `--transport socket
--port <PORT>` (TCP na `127.0.0.1`) oraz `--transport pipe` (gniazdo domeny
Unix `/tmp/verum-lsp.sock` lub nazwany potok Windows `\\.\pipe\verum-lsp`).
Może się z nim połączyć każdy popularny edytor. Serwer współdzieli
infrastrukturę indeksowania ze [Studio](/pl/docs/tooling/studio) oraz z REPL.

## Szybki start {#quick-start}

Otwórz ten samodzielny plik w dowolnym edytorze z obsługą LSP, aby podejrzeć sygnatury uściśleń po najechaniu kursorem (hover), poziomy pożyczeń CBGR oraz diagnostykę na żywo z `verum lsp`:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## Zweryfikuj konfigurację LSP w 60 sekund {#verify-lsp-in-60-seconds}

1. **Potwierdź, że plik binarny serwera się uruchamia:** uruchom `verum lsp --help` i upewnij się, że edytor wskazuje na ten sam plik wykonywalny `verum` w zmiennej `PATH` (użyj `verum doctor`, aby sprawdzić dostępność metadanych stdlib).
2. **Sprawdź tryb transportu:** większość edytorów uruchamia `verum lsp` przez stdio; na potrzeby zdalnego debugowania lub ręcznej inspekcji przekaż `--transport socket --port 9257` lub `--transport pipe`.
3. **Sprawdź zakres analizy na żywo:** najedź kursorem na symbol preludium (`List`, `Maybe`) lub import `mount core.*`. Jeśli diagnostyka zgłasza brak metadanych stdlib w samodzielnym hoście, zweryfikuj, czy wbudowany artefakt `.core_metadata` w pliku binarnym wydania jest nienaruszony.
4. **Dopasuj tryb skryptowy i modułowy:** pliki bez nagłówka `#!` ani frontmatter `// /// script` domyślnie używają składni modułowej; otwieraj najwyższego poziomu skrypty robocze z `languageId: "verum-script"` lub dodaj nagłówek skryptowy.
5. **Potwierdź kontrole całego projektu:** LSP sprawdza otwarte bufory i deklaracje przywoływanych zależności dla zapewnienia niskich opóźnień; uruchom `verum check` lub `verum verify` z wiersza poleceń, aby przeprowadzić pełną kompilację projektu oraz akceptację kontraktów.

## Funkcje {#features}

### Diagnostyka {#diagnostics}

Otwarte dokumenty są parsowane i sprawdzane pod kątem typów względem
przechwyconej generacji źródeł projektu. Usługa współdzieli z kompilatorem
rozwiązywanie kandydatów modułów, widoczność eksportów, rozwiązywanie importów
oraz przygotowanie deklaracji. Typy projektu, funkcje, aliasy i reeksporty
zasilają więc diagnostykę, uzupełnianie nazw importowanych, podgląd (hover)
oraz nawigację do definicji z tego samego rejestru źródeł.

Pliki źródłowe rozpoczynające się od `#!` (z tolerancją na BOM UTF-8) lub
wbudowanego bloku metadanych frontmatter `// /// script` są analizowane jako
skrypty. Ich instrukcje najwyższego poziomu korzystają z zakresu skryptowego
kompilatora, a diagnostyka zachowuje oryginalne pozycje źródłowe. Gdy blok
frontmatter `// /// script` ... `// ///` deklaruje lokalne zależności `path` —
zarówno w postaci tablicy tabel (`dependencies = [{ name = "helper", path =
"./helper" }]`), jak i tabeli (`[dependencies]` / `helper = { path =
"./helper" }`) — serwer języka wyodrębnia i rozwiązuje te lokalne moduły
automatycznie na potrzeby diagnostyki, podglądu (hover), uzupełniania kodu oraz
przechodzenia do definicji bez konieczności posiadania pliku `verum.toml`. Pliki
bez nagłówka skryptowego domyślnie używają składni modułowej. Klienci mogą
jawnie otworzyć wpis z `languageId: "verum-script"`, aby zezwolić na
instrukcje najwyższego poziomu, lub `"verum"`, aby zachować deklaracje
źródłowe. Tryb należy do danego dokumentu, uczestniczy w rewizji projektu i
przetrwa edycje przyrostowe. Nie upoważnia on do używania składni skryptowej w
importowanych plikach. Aby zmienić tryb, zamknij dokument i otwórz go ponownie z
odpowiednim identyfikatorem języka. Studio udostępnia tę wspólną politykę w
swoich opcjach wykonywania.

Manifest `Verum.toml` lub `verum.toml` dostarcza nazwę cog oraz lokalne
zależności ścieżkowe, a także wybiera `src/` jako katalog główny źródeł, gdy
taki katalog istnieje. Bez manifestu katalogiem głównym źródeł pozostaje katalog
obszaru roboczego. Otwarte bufory nadpisują przechwyconą zawartość z dysku.
Zmiany efektywnej zawartości zależności ponownie sprawdzają otwartych
konsumentów, w tym konsumentów, których wersja dokumentu się nie zmieniła.
Otwarcie lub zamknięcie niezmienionego, zapisanego źródła ponownie wykorzystuje
analizę pozostałych dokumentów. Zamknięcie zmodyfikowanej zależności w układzie
źródeł przywraca jej zawartość z dysku i unieważnia konsumentów, gdy zawartość
ta się różni. Zamknięcie nigdy niezapisanego pliku usuwa jego deklaracje z
generacji. Ponowne użycie opiera się na rzeczywistych danych modułu odczytanych
przez sprawdzacz, włącznie z nieudanymi wyszukiwaniami i aliasami.
Niepowiązane edycje mogą zachować ukończone sprawdzenie, jednocześnie przesuwając
jego potwierdzenie generacji projektu. Reeksporty, zaobserwowane zmiany
deklaracji oraz nowo rozwiązywalne importy unieważniają to ponowne użycie;
skanowanie katalogu konserwatywnie zależy od kompletnego katalogu.
Powiadomienia monitora plików oraz żądania analizy wykrywają również zmienione
źródła na dysku i manifesty.

Otwarte wpisy znajdujące się wewnątrz projektu, ale poza jego skonfigurowanym
katalogiem głównym źródeł, również uczestniczą w analizie. Ich przynależność do
modułu względem projektu oraz dokładne bajty bufora trafiają do tej samej
generacji źródeł; usługa nie musi ich najpierw zapisywać ani przeszukiwać
dodatkowych katalogów. Wpisy te uczestniczą, dopóki są otwarte. Importy, typy i
nawigacja korzystają z tego samego rejestru co zwykłe źródła projektu. Dwa pliki
źródłowe roszczące sobie prawo do tego samego modułu są odrzucane jako
niejednoznaczne; żaden plik nie nadpisuje drugiego. Jawny tryb skryptowy nie
omija tej reguły ani nie pozwala wpisowi zastąpić zainstalowanego modułu
bibliotecznego. Przynależność modułowa jest zachowywana, gdy skonfigurowana jest
przestrzeń nazw projektu. Lokalne i zależne moduły o tym samym przyrostku
zachowują odrębne tożsamości; niejednoznaczne żądanie względne musi zostać
skwalifikowane zamiast wybierania jednego z nich według kolejności rejestracji.

Każdy opublikowany zestaw diagnostyki zawiera wersję dokumentu; żądania
migawki zwracają również skrót generacji projektu wyliczony z efektywnych
źródeł, konfiguracji projektu oraz tożsamości biblioteki. Wersje dokumentu
oraz inkarnacje ponownego otwarcia pozostają oddzielnymi strażnikami
publikacji. Przestarzałe generacje diagnostyki nie mogą zastąpić bieżących
wyników. Metoda `verum/getProfile` raportuje ukończone sprawdzenia projektu w
`compilationMetrics.projectChecks`, dzięki czemu ponowne użycie niezmienionych
dokumentów jest obserwowalne. Pozycje używają kolumn UTF-16 zgodnych z LSP,
w tym znaków spoza BMP oraz końców wiersza CRLF. Bez katalogu głównego obszaru
roboczego analiza pozostaje lokalna dla modułu.

Wydaniowe CLI dostarcza tej usłudze swoje wbudowane metadane typów biblioteki
standardowej. Importy biblioteczne używają kompilatorowej projekcji eksportów
modułów oraz sprawdzacza typów, w tym własności deklaracji, widoczności
publicznej, stałych i wartości statycznych. Migawki zawierają pole
`library_metadata.sha256`; tożsamość artefaktu również uczestniczy w skrócie
generacji projektu. Symbole biblioteczne bez tekstu źródłowego dostarczają
informacji o typach bez zmyślonej lokalizacji nawigacji.

Samodzielne hosty mogą dostarczyć pasujący wydaniowy artefakt `.core_metadata`.
Bez niego `analysis_scope` raportuje analizę z elementami wbudowanymi
(builtins). Binarne cogi zainstalowane z rejestru nie są ładowane przez usługę
edytora. Wypełnianie wyłącznie źródłowych protokołów ogólnych (blanket
protocols) pozostaje odpowiedzialnością kompilatora. Pusta lista diagnostyki
obejmuje ciała otwartych modułów oraz dostępne deklaracje zależności, nie zaś
każde ciało zależności ani kontrakty całego projektu. Do akceptacji kompilacji
używaj projektowego sprawdzacza CLI. Opcjonalny linter dyskowy uruchamia się
tylko wtedy, gdy zapisane źródło odpowiada buforowi; walidacja uściśleń pod
kursorem jest oddzielnym żądaniem.

Zakresy diagnostyki należą do pliku i rewizji źródła, które je wyprodukowały.
Błędy wykryte podczas importowania zależności są publikowane dla tej
zależności, włącznie z plikami zamkniętymi; odpowiedzi pull diagnostyki
zawierają je jako raporty powiązanych dokumentów. Migawki dokumentów
udostępniają je w `dependency_diagnostics`, wraz z URI źródła oraz skrótem
SHA-256, oddzielnie od diagnostyki bieżącego bufora. Kolumny Unicode używają
współrzędnych UTF-16 z LSP.

Żądania `verum/documentSnapshot` oraz `verum/projectSnapshot` udostępniają te
same deklaracje, rozwiązane powiązania, skróty źródeł, rewizję projektu oraz
problemy przechwytywania dla Studio, widoku Architecture w VS Code i
przejrzanych narzędzi agentowych. Przechwytywanie źródeł jest ograniczone do
4096 plików, 512 KiB na plik i 64 MiB łącznie; przekroczenie limitu raportuje
niedostępność analizy zamiast zachowywania starszej generacji. Jawne katalogi
bibliotek źródłowych można podać przez mapę startową
`initializationOptions.libraryRoots` z nazwy cog na bezwzględny katalog główny
źródeł. Wybór niestandardowych cech kompilacji, montowanie względem pliku oraz
ładowanie binarnych archiwów pozostają odpowiedzialnością procesu budowania
kompilatora.

### Bezstratne drzewo składniowe IDE {#lossless-ide-syntax-tree}

Otwarte dokumenty są parsowane przez bezstratny potok przyrostowego drzewa
składniowego (`LosslessParser` / `EventBasedParser` z `AstSink`), zachowujący
dosłowny tekst źródłowy przy konwersji w obie strony wraz z semantycznym AST
używanym do diagnostyki, nawigacji i refaktoryzacji.

Deklaracje protokołów we wszystkich wariantach zapisu — `protocol`,
`context protocol`, `context type ... is protocol`, `type ... is protocol` oraz
`unsafe type ... is protocol` — delegują bezpośrednio do kanonicznej gramatyki
kompilatora zamiast do osobnego zredukowanego parsera. Zarówno bezstratne
konkretne drzewo składniowe, jak i obniżony kanoniczny nośnik protokołu
`TypeDecl` zachowują dokładną tożsamość `FileId`, dokładne co do bajta zakresy,
ciągłe wiodące atrybuty zewnętrzne (takie jak `@cfg` i `@deprecated`),
modyfikatory widoczności (w tym ograniczone `public(in ...)`), parametry
generyczne, ograniczenia `extends`, klauzule `where` i `where meta`, typy i
stałe stowarzyszone oraz sygnatury metod kontekstowych. Gdy w zniekształconej
deklaracji protokołu uruchamia się odzyskiwanie po błędach składni, każda
odzyskana diagnostyka parsera jest emitowana dokładnie w zakresie wadliwego
tokenu.

### Nawigacja po kodzie {#code-navigation}

- **Przejście do definicji / deklaracji / definicji typu / implementacji.**
- **Wyszukiwanie odwołań** — włącznie z wywołaniami metod protokołów. Dla
  zamontowanej funkcji serwer podąża za deklaracją między otwartymi plikami, w
  tym za wywołaniami przez alias importu. Lokalne wiązanie o tej samej nazwie
  należy do innej deklaracji.
- **Symbole dokumentu** — zwijane drzewo elementów najwyższego poziomu.
- **Symbole obszaru roboczego** — wyszukiwanie rozmyte w obrębie cogów.
- **Podświetlenia i odnośniki w dokumencie** — podświetlanie tego samego
  symbolu oraz klikalne odnośniki `mount`.
- **Zakresy zaznaczenia i zwijania** — świadome składni rozszerzanie/zwężanie
  zaznaczenia oraz zwijanie kodu.
- **Hierarchia wywołań** — kto wywołuje tę funkcję, kogo ona wywołuje.
- **Hierarchia typów** — kto implementuje ten protokół, kto rozszerza tamten.
- **Code lens i wbudowane wartości debugowania** — uruchamialne punkty wejścia
  oraz podgląd wartości w debugerze.

### Edycja {#editing}

- **Uzupełnianie kodu** — świadome kontekstu, metody protokołów po `.`,
  uzupełnianie wzorców w `match`, elementy modułów po `mount`. Argumenty
  atrybutów ze skończonym zbiorem dozwolonych wartości emitują wstawki wyboru
  LSP: wpisanie `@inline(` podpowiada w linii `always | never | hint | release`;
  `@repr(` podpowiada `C | packed | transparent | cache_optimal`; `@optimize(`
  podpowiada `none | size | speed | balanced`; `@device(` podpowiada `cpu | gpu`.
- **Podpowiedzi sygnatur** — bieżące podpowiedzi argumentów podczas wpisywania
  wywołania.
- **Podgląd (Hover)** — pełny typ, uściślenia, kontrakty, atrybuty,
  komentarze dokumentacyjne oraz wyliczone **efektywne** własności (np.
  „awansowane do `&checked`”).
- **Podpowiedzi wbudowane (Inlay hints)**:
  - Wywnioskowane typy przy wiązaniach `let`.
  - Poziom CBGR (`&T` → `&checked T` po awansie).
  - Bity uprawnień (`Database with [Read]`).
  - Klauzule kontekstowe `using [...]` (gdy są niejawne).
  - Predykaty uściślające (gdy zostały wywnioskowane).
- **Zmiana nazwy (Rename)** — świadoma symboli, respektuje widoczność. Dla
  zamontowanych funkcji otwórz importujące pliki przed zmianą nazwy deklaracji.
  Jeśli graf projektu wskaże zamknięty plik importujący, serwer odmawia zmiany
  nazwy, aby uniknąć częściowej edycji. Odmawia również niejednoznacznych
  edycji oraz zmian, które nadpisałyby lokalny alias importu.
- **Akcje kodu (Code actions)**:
  - Automatyczny import.
  - Wygenerowanie brakujących metod protokołu.
  - Dodanie adnotacji `@verify(...)`.
  - Rozdzielenie / scalenie gałęzi `match`.
  - Awans do `&checked`, gdy dowód się powiedzie.
  - Konwersja `if let` na `match`.
  - Rozwinięcie makr w miejscu.
  - „Wyodrębnij funkcję” z automatyczną propagacją `using [...]`.

### Formatowanie {#formatting}

- **Formatowanie całego pliku, zakresu oraz podczas pisania** (wyzwalane po
  `}`, `;`, `\n` oraz `>` dla potoków `|>`) za pomocą `verum fmt` (z rezerwowym
  formatowaniem wewnątrz LSP, gdy `fmt.enabled` ma wartość `false`).
- Konfigurowalne przez `[fmt]` (lub `[format]`) w `verum.toml` lub `.verum.toml`:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### Refaktoryzacja {#refactoring}

- **Wyodrębnienie funkcji / zmiennej.**
- **Wstawienie w miejsce (inline) funkcji / zmiennej.**
- **Konwersja postaci uściślenia** — w linii ↔ na poziomie typu ↔ goła klauzula
  `requires`.
- **Podniesienie / opuszczenie (Lift / sink)** — przeniesienie wiązania w górę
  lub w dół struktury bloków.
- **Odcukrzenie (Desugar)** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### Tokeny semantyczne {#semantic-tokens}

Szczegółowe podświetlanie składni oparte na analizie statycznej:

- Rozróżnia zmienne **nieużywane** / modyfikowane / przeniesione.
- Inaczej koloruje **referencje niosące uprawnienia**.
- Wskazuje ścieżki kodu **zweryfikowane** względem niezweryfikowanych.
- Inny odcień dla funkcji **czystych** względem funkcji korzystających z kontekstów lub wywołujących efekty uboczne.

## Konfiguracja {#configuration}

Serwer respektuje każdą opcję konfiguracyjną wysyłaną przez klienta poprzez
`initializationOptions` (przy starcie) **oraz** poprzez
`workspace/didChangeConfiguration` (na żywo, bez restartu). Zagnieżdżone
obiekty `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
przesyłane przez `workspace/didChangeConfiguration` są spłaszczane do tych
samych kluczy `LspConfig` pokazanych poniżej.

### Klucze `initializationOptions` {#initializationoptions-keys}

| Klucz | Typ | Wartość domyślna | Przeznaczenie |
|---|---|---|---|
| `enableRefinementValidation` | bool | `true` | Główny przełącznik diagnostyki uściśleń. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | Limit czasu na wywołanie: 100 ms, 1 s lub skonfigurowane `verificationTimeout`. |
| `showCounterexamples` | bool | `true` | Dołącza konkretne kontrprzykłady do diagnostyki. |
| `maxCounterexampleTraces` | int | `5` | Limit kroków śladu wykonania w kontrprzykładzie. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | Niezależna od solvera strategia weryfikacji dla walidacji uściśleń pod kursorem (`"disabled"` wyłącza zapytania do wątku roboczego i zwraca `unknown`). |
| `verificationTimeout` | int (ms) | `50` | Limit czasu pojedynczego zapytania weryfikacyjnego dla walidacji na żywo pod kursorem (akceptuje również alias `smtTimeout`). |
| `cacheValidationResults` | bool | `true` | Buforuje zapytania weryfikacyjne, aby niezmienione uściślenia nie były uruchamiane ponownie. |
| `cacheTtlSeconds` | int | `300` | Czas życia wpisu w pamięci podręcznej (TTL). |
| `cacheMaxEntries` | int | `1000` | Pojemność pamięci podręcznej. Przy zmniejszeniu usuwane są najstarsze wpisy. |
| `cbgrEnableProfiling` | bool | `false` | Włącza instrumentację profilowania CBGR w czasie wykonania. |
| `cbgrShowOptimizationHints` | bool | `false` | Opcjonalne podpowiedzi wbudowane CBGR (znaczki `0ns` / `~1.5ns`). |
| `verificationShowCostWarnings` | bool | `true` | Publikuje diagnostykę, gdy funkcja weryfikuje się wolno. |
| `verificationSlowThresholdMs` | int | `5000` | Próg, powyżej którego funkcja jest uznawana za „wolną”. |
| `lint.enabled` | bool | `true` | Uruchamia `verum lint` na zapisanych dokumentach podczas publikacji diagnostyki (płaski alias: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | Opcjonalna flaga `--profile NAME` przekazywana do `verum lint` (płaski alias: `lintProfile`). |
| `lint.binary` | string \| null | `null` | Jawna ścieżka do pliku binarnego `verum` dla lintera (`null` używa `PATH`; płaski alias: `lintBinary`). |
| `fmt.enabled` | bool | `true` | Kieruje `textDocument/formatting` przez `verum fmt` (`false` przełącza na formater wbudowany w LSP; płaski alias: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | Jawna ścieżka do pliku binarnego `verum` dla formatera (`null` używa `PATH`; płaski alias: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | Opcjonalna mapa startowa z nazwy cog na bezwzględny katalog główny źródeł dla bibliotek źródłowych. |

Serwer stosuje te klucze jednokrotnie w momencie wywołania `initialize` i
stosuje je ponownie za każdym razem, gdy otrzyma powiadomienie
`workspace/didChangeConfiguration`. Rozmiar pamięci podręcznej jest zmieniany
w miejscu (`resize`) — rozgrzane wpisy przetrwają, jeśli pozwala na to nowa
pojemność. Należy pamiętać, że `verum_lsp` odczytuje swoją konfigurację z
`initializationOptions` oraz `workspace/didChangeConfiguration` protokołu LSP,
a nie z sekcji `[lsp]` w `verum.toml`.

### Nadpisania po stronie edytora (VS Code) {#editor-side-overrides-vs-code}

Rozszerzenie VS Code udostępnia w `settings.json` poniższe ustawienia
`verum.*` i przekazuje swoje klucze serwerowe przy uruchomieniu oraz przy
zmianach konfiguracji na żywo:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="Schemat VS Code a pełne opcje inicjalizacji LSP"}
`verum.lsp.smtTimeout` jest przekazywane jako `smtTimeout` (które `verum lsp`
akceptuje obok `verificationTimeout`). Dodatkowe klucze po stronie serwera —
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*` oraz
`libraryRoots` — są przyjmowane bezpośrednio przez `verum lsp` za pośrednictwem
LSP `initializationOptions` (na przykład w Neovim lub niestandardowych klientach
LSP), a nie deklarowane jako ustawienia w manifeście rozszerzenia VS Code.
:::

### Niestandardowe metody JSON-RPC `verum/*` — architektura {#custom-verum-json-rpc-methods-architecture}

Obsługiwane metody `verum/*` są wymienione w sekcji
[Niestandardowe rozszerzenia LSP](#custom-lsp-extensions). Ich ścieżka
wywołania wygląda następująco:

1. Klient wysyła `verum/validateRefinement` (lub podobną metodę) przez
   transport `stdio` / TCP / potok.
2. Router LSP przekierowuje żądanie do pasującej asynchronicznej metody
   `handle_*`, zarejestrowanej przez standardowy łańcuch metod
   niestandardowych.
3. Procedury obsługi uściśleń przechwytują otwarty dokument i analizują
   dokładnie to źródło. Walidacja wysyła zadania SMT do dedykowanego wątku
   roboczego `verum-smt-worker`. Odpowiedź jest odrzucana, jeśli dokument
   został zmieniony, zamknięty lub ponownie otwarty podczas analizy.
4. Wątek roboczy posiada na wyłączność kontekst adaptera solvera; zwraca
   `SmtCheckResult` poprzez kanał `tokio.sync.oneshot`. Przez granicę
   `await` przechodzą wyłącznie typy `Send`.
5. Metody `getEscapeAnalysis` oraz `getProfile` nie dotykają warstwy SMT —
   działają bezpośrednio w asynchronicznym kontekście procedury obsługi.

Uzupełniające powierzchnie po stronie klienta:

- `verum.showEscapeAnalysis` (polecenie VS Code) przestawia kursor i wywołuje
  `editor.action.showHover` — dymek podglądu (hover) zawiera już pełny opis
  Markdown dotyczący CBGR zwrócony przez serwer.
- Szybkie poprawki / awans do `&checked` są również dostępne przez standardową
  metodę `textDocument/codeAction`, którą LSP już obsługuje.
- Polecenia CLI `verum profile` / `verum verify --profile` pozostają
  nieinteraktywnymi punktami wejścia.

## Integracja z edytorami {#editor-integration}

### VS Code {#vs-code}

Zainstaluj rozszerzenie [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)
z Marketplace albo uruchom poniższe polecenie w terminalu. Rozszerzenie
wymaga programu VS Code w wersji 1.150 lub nowszej.

```bash
code --install-extension MaximSereda.verum-vscode
```

Funkcje dostępne wyłącznie w rozszerzeniu VS Code:

- Wbudowany eksplorator kontrprzykładów.
- Code lens „Run test at cursor”.
- Jawna walidacja uściśleń pod kursorem z rozróżnieniem wyników
  nierozstrzygniętych.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### Środowiska JetBrains IDE {#jetbrains-ides}

Zainstaluj wtyczkę **Verum** z marketplace. Rejestruje ona natywnego klienta
LSP i udostępnia szybkie poprawki specyficzne dla Verum w menu intencji
IntelliJ.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / dowolny edytor obsługujący LSP {#kate-sublime-any-lsp-capable-editor}

Ogólna konfiguracja LSP: polecenie `verum lsp`, znacznik katalogu głównego
`verum.toml`, typ pliku `.vr`.

## Niestandardowe rozszerzenia LSP {#custom-lsp-extensions}

Poza standardowym protokołem LSP 3.17 serwer Verum obsługuje następujące
metody JSON-RPC:

| Metoda | Przeznaczenie |
|---|---|
| `verum/stdlibSource` | Zwraca wbudowany kod źródłowy biblioteki standardowej dla URI modułu `core.*` (używane przy przejściu do definicji w stdlib). |
| `verum/validateRefinement` | Waliduje uściślenie na pozycji kursora; zwraca `{ status, valid, diagnostics, performance_ms }` wraz z kontrprzykładami i edycjami szybkich poprawek. |
| `verum/promoteToChecked` | Podnosi `&T` → `&checked T` z komentarzem dowodu; zwraca obiekty `TextEdit` do zastosowania. |
| `verum/inferRefinement` | Wnioskuje najściślejszy typ uściślający dla symbolu na podstawie jego użyć; zwraca `{ inferred_type, confidence, usages, edits }`. |
| `verum/getEscapeAnalysis` | Raport analizy ucieczki (escape analysis) CBGR dla sygila referencji pod kursorem; zwraca `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile` | Zwraca buforowane podsumowanie profilowania kompilacji / CBGR dla danego dokumentu, używane przez panel webview dashboardu. |
| `verum/documentSnapshot` | Zwraca `verum-document-analysis/1` dla otwartego dokumentu (skrót źródła, wersja, diagnostyka, deklaracje, konteksty, instrukcje `mount`, diagnostyka zależności). |
| `verum/documentEvidence` | Zwraca ustrukturyzowane dowody weryfikacji i analizy dla migawki otwartego dokumentu. |
| `verum/projectSnapshot` | Zwraca `verum-project-analysis/1` dla otwartych dokumentów oraz zależności źródłowych (`coverage: "open-documents-and-source-dependencies"`), w tym topologię importów i metadane biblioteki. |
| `verum/checkSnapshot` | Sprawdza otwarty dokument (gorąca ścieżka) lub tymczasowe alternatywne źródło robocze, przywracając otwarty bufor po zakończeniu. |

Metody te są rejestrowane poprzez łańcuch metod niestandardowych usługi LSP.
Sesja adaptera SMT napędzająca metody uściśleń działa w dedykowanym wątku
systemu operacyjnego (`verum-smt-worker`) odizolowanym od środowiska
uruchomieniowego `async`, dzięki czemu obiekty `Future` przekraczające
granicę `Send` nigdy nie przechwytują typów powiązań adaptera niebędących
`Send`.

## Rewizje analizy i wyniki weryfikacji {#analysis-revisions-and-verification-outcomes}

Metoda `verum/documentSnapshot` przyjmuje `{ textDocument: { uri }, version }`
i zwraca `verum-document-analysis/1`: dokładny skrót źródła, wersję,
diagnostykę kompilatora, zakresy deklaracji, wymagania kontekstowe oraz
instrukcje `mount`. Niezgodna wersja jest odrzucana z kodem `ContentModified`.
Metoda `verum/documentEvidence` bada ustrukturyzowane dowody dla migawki
otwartego dokumentu, a `verum/checkSnapshot` sprawdza albo rozgrzany otwarty
bufor, albo tymczasowe źródło robocze, przywracając otwarty bufor przy wyjściu.
Metoda `verum/projectSnapshot` zwraca `verum-project-analysis/1` dla otwartych
dokumentów i zależności źródłowych z pokryciem
`coverage: "open-documents-and-source-dependencies"`; nie stanowi to dowodu dla
całego projektu. [Studio](./studio.md) oraz
[rozszerzenie VS Code](./vscode-extension.md) korzystają z tych wspólnych
projekcji.

Metody uściśleń używają pól zapisanych w konwencji `snake_case`:
`text_document`, `include_proof`, `inferred_type` oraz `performance_ms`.
Dokument musi być otwarty w sesji LSP. Metoda `verum/validateRefinement`
raportuje jeden z następujących statusów:

| Status | Znaczenie |
|--------|-----------|
| `valid` | Wybrany obowiązek uściślenia został wykazany. |
| `invalid` | Znaleziono kontrprzykład dla tego obowiązku. |
| `unknown` | Walidacja była wyłączona, nieobsługiwana przez wybrany wątek roboczy, przekroczyła limit czasu lub nie dała rozstrzygnięcia. |
| `not_applicable` | Pod kursorem nie znaleziono żadnego obsługiwanego obowiązku uściślenia. |

Pole zgodności `valid` ma wartość `true` wyłącznie dla statusu `valid`. Brak
obowiązku, brakujący wynik ani przekroczenie limitu czasu nigdy nie mogą być
prezentowane jako dowód. Pamięci podręczne walidacji są powiązane z zawartością
źródła, pozycją kursora, trybem oraz konfiguracją. Wyniki nierozstrzygnięte nie
są zapisywane w pamięci podręcznej. Ustawienie `verificationEngine` na
`"disabled"` daje wynik `unknown` zamiast twierdzić o poprawności. Ta operacja
pod kursorem nie dowodzi poprawności całej funkcji ani całego projektu; do
tych obowiązków użyj poleceń weryfikacyjnych.

## Wydajność {#performance}

Serwer języka łączy trzy mechanizmy przyrostowe, aby edycja dużych obszarów
roboczych pozostawała responsywna:

- **Odciski interfejsu z podziałem na deklaracje i ciała (Declaration-vs-body
  interface fingerprinting)**: Każdy moduł wylicza niewrażliwy na zakresy
  (span-insensitive) skrót swoich wyeksportowanych deklaracji oddzielnie od
  ciał funkcji. Edycje wyłącznie w ciałach zależności ponownie wykorzystują
  zapisane w pamięci podręcznej wyniki sprawdzania typów dla niezmienionych
  konsumentów i odświeżają zakresy definicji w miejscu bez ponownego
  sprawdzania typów modułów zależnych; zmiany sygnatur lub eksportów
  powodują ponowne sprawdzenie dotkniętych konsumentów.
- **Leniwy wątek roboczy weryfikacji**: Dedykowany wątek roboczy weryfikacji
  w tle jest uruchamiany leniwie przy pierwszym żądaniu walidacji uściślenia,
  a nie podczas startu serwera, co utrzymuje krótki czas zimnego startu przy
  zwykłej edycji. Zapytania o uściślenia respektują limity czasu dla
  poszczególnych wywołań i ponownie wykorzystują zapisane wyniki przy
  identycznym źródle i ustawieniach; przekroczenie limitu czasu nigdy nie
  liczy się jako sukces weryfikacji.
- **Partycjonowany indeks `VRMETA2` `CoreMetadataIndex`**: Metadane typów
  biblioteki standardowej są ładowane z partycjonowanego pliku pomocniczego
  `VRMETA2`, który z góry dekoduje wyłącznie katalog modułów (bez kopiowania
  dla wbudowanych metadanych wydaniowych), a poszczególne partycje modułów
  biblioteki standardowej dekoduje na żądanie w miarę, jak odwołują się do
  nich importy.

## Logowanie i diagnostyka {#logging-and-diagnostics}

Ponieważ `stdout` oraz `stderr` przenoszą strumień JSON-RPC protokołu LSP w
trybie `stdio`, `verum lsp` dopisuje logi śledzenia serwera do pliku
`/tmp/verum-lsp.log`:

```bash
tail -f /tmp/verum-lsp.log
```

Możesz także ustawić poziom śledzenia LSP edytora na `"verbose"`, aby
inspekcjonować komunikaty JSON-RPC, czasy żądań, współczynniki trafień pamięci
podręcznej oraz decyzje wątku roboczego weryfikacji bezpośrednio w panelu wyjścia
edytora.

## Odporność na złośliwe dane wejściowe {#robustness-against-adversarial-input}

Serwer LSP działa w procesie edytora lub jako długotrwały podproces serwera;
panika w dowolnej procedurze obsługi żądania zrywa połączenie serwera języka i
wymusza ręczny restart. Serwer LSP w Verum utrzymuje twardy kontrakt
**braku paniki dla dowolnego wejścia (no-panic-on-any-input)**: każdy punkt
wejścia przyjmujący dowolny tekst dokumentu i pozycję kursora musi zakończyć
działanie bez awarii, nawet dla:

- **Wielobajtowych kursorów UTF-8** — łączących znaków diakrytycznych
  (`U+0301`), 4-bajtowych punktów kodowych z płaszczyzn uzupełniających
  (`U+1F980`), identyfikatorów CJK (`测试`, `函数`), liter greckich / cyrylicy /
  hebrajskich / arabskich na pozycji identyfikatora lub komentarza. Pozycja
  kursora przesłana przez LSP może trafić w środek sekwencji wielobajtowej
  (zaokrąglanie kolumn UTF-16 ↔ UTF-8); serwer przytnie indeks w dół do
  najbliższej poprzedzającej granicy znaku zamiast wywoływać panikę przy
  wycinaniu wycinka.
- **Niezrównoważonych ograniczników** (np. `((((((`, `}}}}}}`, przeplatanych
  `({[<({[<({[<`).
- **Urwanych tokenów** — każdego słowa kluczowego i formy strukturalnej
  uciętej w połowie słowa.
- **Patologicznych danych strukturalnych** — typów generycznych zagnieżdżonych
  na głębokość 256 poziomów, wyrażenia `match` z 1000 gałęzi, łańcucha
  wywołań metod o długości 1000 kroków, 256 nałożonych na siebie atrybutów
  `@inline`, pojedynczego wiersza o rozmiarze 64 KB, dokumentów ze 100 tys.
  pustych wierszy.
- **Zniekształconych sekwencji ucieczki** w literałach napisowych i znakowych,
  włącznie z formami niezamkniętymi.
- **Bajtów NUL** w środku źródła.

Bezpieczne dla UTF-8 prymitywy tekstowe serwera znajdują się w
`verum_common::text_utf8` i są współdzielone między LSP, REPL, diagnostyką
oraz dezasemblerem kodu bajtowego:

- `clamp_to_char_boundary(text, byte_offset)` — zaokrągla przesunięcie
  bajtowe W DÓŁ do najbliższej poprzedzającej granicy znaku.
- `safe_prefix(text, byte_offset)` — bezpieczny dla UTF-8 zamiennik wycinka
  `&text[..n]`.
- `truncate_chars(text, max_chars)` — obcinanie zliczające znaki (na potrzeby
  fragmentów podglądu w diagnostyce).
- `find_word_bounds(text, byte_offset, is_word_char)` — zwraca bajtowe granice
  początku i końca słowa na granicach znaków; używane przez `prepare_rename`,
  `word_at_position` oraz `complete_at_position`.

Prymitywy nie wykonują alokacji na gorącej ścieżce, korzystają wyłącznie z
biblioteki standardowej (`is_char_boundary` / `char_indices`) i działają w
czasie `O(prefix-length)` — przy tym samym ograniczeniu złożoności co
wadliwy kod ad-hoc, który zastępują.

## Zobacz także {#see-also}

- **[CLI](/pl/docs/tooling/cli)** — podpolecenie `verum lsp`.
- **[Studio](/pl/docs/tooling/studio)** — graficzna przestrzeń robocza
  korzystająca z tej samej usługi językowej.
- **[REPL](/pl/docs/tooling/repl)** — tryb interaktywny zorientowany na
  wiersze.
- **[Instalacja](/pl/docs/getting-started/installation)** — konfiguracja
  edytora.
