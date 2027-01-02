---
sidebar_position: 5
title: Polecenia CLI
description: "Dokumentacja Verum: Polecenia CLI."
locale: "pl"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/pl/docs/reference/cli-commands"
---

# Polecenia CLI {#cli-commands}

Kompletna dokumentacja poleceń `verum`. Przegląd zorientowany na użycie
znajduje się w rozdziale **[Narzędzia → CLI](/pl/docs/tooling/cli)**.

## Projekt {#project}

### `verum new <name>` {#verum-new}

Tworzy nowy projekt Verum.

Flagi:
- `-p, --profile <application|systems|research>` — profil języka sterujący dostępnymi cechami.
- `-t, --template <binary|library|web-api|cli-app>` — szablon projektu do wygenerowania (domyślnie `binary`).
- `--lib` — tworzy projekt biblioteki (skrót dla `--template library`).
- `--vcs <git|none>` — system kontroli wersji do zainicjalizowania (domyślnie `git`).
- `--path <DIR>` — tworzy projekt we własnym katalogu zamiast `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Inicjalizuje projekt Verum w bieżącym katalogu.

Flagi:
- `-p, --profile <application|systems|research>` (wymagana) — profil języka sterujący dostępnymi cechami.
- `-t, --template <binary|library|web-api|cli-app>` — szablon projektu do wygenerowania (domyślnie `binary`).
- `--lib` — tworzy projekt biblioteki (skrót dla `--template library`).
- `--force` — nadpisuje istniejący plik `verum.toml`.
- `--name <NAME>` — nadpisuje nazwę projektu (domyślnie: nazwa bieżącego katalogu).

### `verum deps add <name>` {#verum-deps-add}

Dodaje zależność. Flagi:
- `--version <version>` — przypina wersję.
- `--dev` — zależność wyłącznie deweloperska.
- `--build` — zależność wyłącznie na czas budowania.

### `verum deps remove <name>` {#verum-deps-remove}

Usuwa zależność.

Flagi: `--dev`, `--build` — usuwa z sekcji zależności deweloperskich / budowania.

### `verum deps update [<package>]` {#verum-deps-update}

Aktualizuje zależności (wszystkie lub wskazaną).

### `verum deps list` {#verum-deps-list}

Flagi:
- `--tree` — wyświetla w postaci drzewa.

## Budowanie i uruchamianie {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` kompiluje projekt lub pojedynczy plik `.vr`. Pomiń `PATH`, aby zbudować bieżący projekt.

Flagi:
- `--profile <NAME>` — nazwa profilu budowania.
- `--refs <managed|checked|mixed>` — tryb bezpieczeństwa referencji (`managed`, `checked` lub `mixed`).
- `--release` — wybiera ten sam profil co `--profile release`. Domyślny profil projektu to `dev`.
- `--target <triple>` — kompilacja skrośna.
- `--target-cpu <CPU>` — Wybiera model procesora docelowego. Dla płytki AVR wybierz model zgodny z jej mikrokontrolerem, np. `atmega328p`.
- `--target-features <FEATURES>` — Rozdziel funkcje przecinkami bez spacji i poprzedź je znakiem `+` lub `-`, aby je włączyć lub wyłączyć. Użyj `=`, jeśli wartość zaczyna się od minusa. Obie opcje niezależnie nadpisują `[llvm].target_cpu` i `[llvm].target_features`.
- `--features <list>` — włącza funkcje (features).
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — liczba równoległych zadań.
- `--timings` — raport czasu trwania poszczególnych faz.
- `--verify <strategy>` — nadpisuje strategię weryfikacji
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — wypisuje telemetrię trasowania weryfikacji po kompilacji.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Tworzy relokowalny plik obiektowy (`.o`) bez konsolidacji. Opcja wyklucza się z `--emit-asm`, `--emit-llvm`, `--emit-bc` i `--emit-vbc`.
- `--emit-asm` — Zapisuje kod asemblera (`.s`) dla wybranej platformy bez konsolidacji.
- `-o <FILE>` / `--output <FILE>` — Ustawia plik wyjściowy tylko z `--emit-obj` lub `--emit-asm`. Wybierz ścieżkę inną niż ścieżka pliku wejściowego. Ścieżki względne są rozwiązywane względem katalogu wywołania polecenia.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — podsystem Windows PE (`console` domyślnie lub `gui`; ignorowane na systemach innych niż Windows).
- `--keep-temps` — zachowuje artefakty pośrednie.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Aby wymagać dokumentacji publicznego API i wykryć niespójności przed wygenerowaniem kodu, skompiluj projekt lub pojedynczy plik `.vr` z tymi opcjami.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Kod | Reguła kompilacji | Domyślnie | Jak poprawić |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Dodaj opis `///` nad deklaracją publiczną. |
| `DOC002` | `doc_integrity` | `-W` | Odsyłacz taki jak `[Type](#Type)` musi wskazywać dokładnie jedną widoczną deklarację w tym samym module. |
| `DOC003` | `doc_integrity` | `-W` | Po `@param` podaj nazwę parametru z deklaracji i jego opis w tym samym wierszu. Dla każdego parametru pozostaw tylko jeden wpis. |
| `DOC004` | `missing_param_docs` | `-A` | Dla każdego nazwanego parametru dodaj `@param value opis`, używając nazwy z sygnatury. |
| `DOC005` | `doc_integrity` | `-W` | Popraw składnię w bloku `verum,check`. Parser pomija zwykłe przykłady `verum`. |
| `DOC006` | `doc_integrity` | `-W` | Nadaj każdej deklaracji publicznej unikatową kotwicę w dokumentacji. |

`-A` wyłącza regułę, `-W` wyświetla ostrzeżenie, a `-D` i `-F` przerywają kompilację w razie naruszenia. Obowiązuje najsurowsze ustawienie. `-D warnings` zamienia ostrzeżenia w błędy bez włączania reguł wyłączonych przez `-A`.

### `verum run [FILE]` {#verum-run-file}

Uruchamia pojedynczy plik `.vr` (domyślnie interpreter), katalog projektu (skonfigurowany
`[codegen].tier`, domyślnie `aot`) lub `-`, aby wykonać skrypt ze
standardowego wejścia.

Flagi:
- `-e, --eval <EXPR>` — wykonuje kod Verum lub wyrażenie przekazane w linii bezpośrednio
  w pamięci (czyste wyrażenia wypisują się automatycznie; skrypty wieloinstrukcyjne wykonują się dosłownie).
- `--interp` — uruchamia przez interpreter VBC Poziomu 0 (nadpisuje poziom projektu).
- `--aot` — kompiluje do kodu natywnego przez LLVM AOT i uruchamia; wyklucza się wzajemnie z `--interp`.
- `--tier <interpret|aot>` — jawny selektor poziomu wykonania nadpisujący `[codegen].tier`.
- `-r, --release` — stosuje ustawienia `release` bez zmiany wybranego poziomu wykonania. Jawna wartość `[profile].opt-level` w skrypcie ma pierwszeństwo.
- `--timings` — wypisuje na `stderr` rzeczywisty tryb wykonania i czas trwania, również przy trafieniu w pamięć podręczną. W trybie AOT pomiar kończy się przed uruchomieniem programu natywnego.
  Uruchom ponownie `verum run --interp --timings .` w katalogu głównym projektu. `ProjectCachedVbc`
  oznacza, że interpreter użył kodu bajtowego z pamięci podręcznej. `ProjectInterpreter` oznacza,
  że Verum ponownie skompilował projekt.
  Podczas pracy maszyny wirtualnej `stderr` zawiera też `Baseline JIT` i dane JSON, nawet przy użyciu kodu bajtowego z pamięci podręcznej. `policy` określa uprawnienie, `code_bytes` liczy wygenerowane bajty, a `returned` zlicza logiczne powroty do maszyny wirtualnej, w tym zwykłe wyjścia z pętli.
- `--allow <SCOPE>` (powtarzalna) — dodaje uprawnienie dla skryptu (`<kind>[=<targets>]`,
  np. `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — przyznaje bezwarunkowo każdy rodzaj uprawnień skryptu; wyklucza się wzajemnie z `--deny-all`.
- `--deny-all` — odrzuca wszystkie uprawnienia skryptu, w tym przyznania z frontmattera; wyklucza się wzajemnie z `--allow-all`.
- `--stdin-filepath PATH` — rozwiązuje interpretowane standardowe wejście (`-`) jako ten plik projektu
  bez zapisywania go na dysku, wraz z jego importami projektowymi.
- `--stdin-mode source|script` — polityka parsowania dla takiego wejścia ze standardowego wejścia. `source`
  zachowuje deklaracje modułów i nagłówki skryptów; `script` zezwala także na gołe
  instrukcje najwyższego poziomu. Wymaga `--stdin-filepath`; pominięcie trybu zachowuje
  domyślne zachowanie CLI dla skryptów ze standardowego wejścia. Importowane pliki zachowują tryb zadeklarowany w źródle.
- Argumenty po `--` są przekazywane do programu.
- `--runtime-report FILE` — zapisuje ograniczone błędy CBGR, pomiary wywołań metod VBC
  oraz wyniki zadań asynchronicznych; wymaga `--interp` oraz pliku źródłowego,
  standardowego wejścia (`-`) lub wyrażenia (`-e`), a nie uruchomienia projektu.
  Plik wyjściowy musi być nowym plikiem; istniejące pliki i dowiązania symboliczne są odrzucane.
- `--runtime-run-id ID` — opcjonalny identyfikator wywołania dla `--runtime-report`;
  w przeciwnym razie generowany jest UUID. Akceptuje 1–128 liter ASCII, cyfr, `-`, `_` lub `.`.

Raport czasu wykonania identyfikuje oddzielnie przekazane bajty źródłowe oraz przygotowane przez CLI
źródło. Dla `-e` przekazanym źródłem jest wygenerowana instrukcja `print`.
Odmowa kompilatora sprawia, że obserwacje są niedostępne; zakończenie procesu może
pozostawić niepełny raport. Odbiorcy muszą sprawdzić schemat, tożsamość uruchomienia oraz skrót źródła
przed jego użyciem. Zobacz [obserwacje czasu wykonania w Studio](../tooling/studio.md#inspect-runtime-diagnostics),
aby poznać limity przechwytywania i nawigację po źródle. Obserwacje czasu wykonania nie dowodzą
bezpieczeństwa pamięci dla niewykonanych ścieżek.

### `verum check [PATH]` {#verum-check-path}

Wykonuje wyłącznie sprawdzanie typów.

Flagi:
- `--workspace` — sprawdza każdego członka przestrzeni roboczej.
- `--parse-only` — zatrzymuje się jawnie po sprawdzeniu składni.
- `--script` — zezwala na instrukcje najwyższego poziomu w wybranym pliku wejściowym; nie może
  być używana dla projektu ani z `--workspace`.

Zwykłe sprawdzanie przeprowadza analizę typów. Komentarze mechanizmu testowego, takie jak `@skip`,
`@test: parser` czy `@expect`, nie wpływają na sprawdzanie kompilatora.

Czyste sprawdzenia projektu (`0` błędów) są buforowane na dysku w
`target/.verum-check-cache/v1.bin` (`CheckCache`), indeksowane odciskiem projektu BLAKE3
obejmującym tożsamość binarki kompilatora, rozwiązaną tożsamość stdlib i
nadpisania, opcje target/cfg/verify/language, bajty manifestu oraz każdą posortowaną
krotkę `(module_path, physical_path, content_blake3)` w projekcie i lokalnych zależnościach ścieżkowych
cogów. Nieudane uruchomienia nigdy nie są buforowane; czyste uruchomienia z ostrzeżeniami odtwarzają dokładnie
zserializowaną diagnostykę przy trafieniach w pamięć podręczną. Ustaw `VERUM_NO_CHECK_CACHE=1`, aby ominąć
pamięć podręczną.

### `verum test` {#verum-test}

Wykrywa funkcje `@test`, `@property` i `@test_case` w `tests/` i `core-tests/`
i uruchamia je względem wbudowanego w binarkę prekompilowanego archiwum biblioteki
standardowej (`runtime.vbca` oraz `runtime.core_metadata`), nie wymagając sąsiedniego
katalogu źródłowego `core/`. Poziom jest kontrolowany przez `--interp` / `--aot` (domyślnie:
AOT; testy właściwości zawsze przechodzą przez interpreter niezależnie od flagi
— zobacz **[Narzędzia → Testowanie właściwości](/pl/docs/tooling/property-testing)**).

Tylko dla pakietu o nazwie `core` w katalogu `core/` zawierającym plik `mod.vr` wyszukiwanie obejmuje też `../core-tests/`.

Filtrowanie:
- `--filter <STR>` — dopasowanie podciągu w nazwie testu.
- `--exact` — wymaga pełnego dopasowania zamiast podciągu.
- `--skip <PATTERN>` — wyklucza testy, których nazwa zawiera `PATTERN`; powtarzalna.
- `--include-ignored` — uruchamia wszystkie testy, w tym oznaczone `@ignore`.
- `--ignored` — uruchamia WYŁĄCZNIE testy oznaczone `@ignore`.
- `--list` — wypisuje wykryte testy i kończy działanie bez ich uruchamiania.

Poziom:
- `--interp` — interpreter Poziomu 0. Po wybraniu wielu plików testowych Verum zwykle uruchamia osobny proces dla każdego pliku.
- `--aot` — natywna binarka Poziomu 1 na każdy test (domyślnie).
- `--tier interpret|aot` — to samo, w formie długiej.

Czas wykonania:
- `--release`.
- `--nocapture` — nie tłumi stdout/stderr.
- `--test-threads <N>` — Uruchomienia z tym samym katalogiem stanu współdzielą dwa miejsca dla `--interp` i `--aot`. Opcja `--test-threads 1` uruchamia zestaw testów sekwencyjnie.
- `--coverage` — włącza instrumentację zliczania wejść do funkcji w testowych binarkach AOT (bez eksportu zewnętrznego profilu).

Wyjście:
- `--format pretty|terse|json|junit|tap|sarif` (domyślnie `pretty`).
  `json` to NDJSON (jedno zdarzenie na test plus podsumowanie). `junit`, `tap`
  oraz `sarif` pomijają preambułę i emitują pojedynczy dokument nadający się do parsowania
  przez systemy CI.

### `verum bench` {#verum-bench}

Wykrywa funkcje `@bench` i mierzy czas wykonania każdej funkcji przy użyciu
próbkowania sterowanego budżetem czasowym (konwencja Criterion).

Filtrowanie:
- `--filter <STR>`.

Poziom:
- `--interp` / `--aot` / `--tier interpret|aot` — domyślnie AOT.
  Interpreter działa w tym samym procesie (nie wymaga `fn main()`); AOT syntetyzuje
  jedną binarkę sterującą na każdą funkcję `@bench`.

Próbkowanie:
- `--warm-up-time <SECS>` (domyślnie `3.0`).
- `--measurement-time <SECS>` (domyślnie `5.0`).
- `--min-samples <N>` (domyślnie `10`).
- `--max-samples <N>` (domyślnie `100`).
- `--sample-size <N>` — stała liczba iteracji (nadpisuje budżet czasowy).

Wyjście:
- `--format table|json|csv|markdown` (domyślnie `table`).
  Raportowane statystyki: mediana, średnia, odchylenie standardowe, MAD, 95% przedział ufności bootstrap,
  liczba wartości odstających wg Tukeya 1.5×IQR.

Punkty odniesienia:
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — porównuje bieżące uruchomienie z zapisanym punktem odniesienia.
- `--noise-threshold <PCT>` (domyślnie `2.0`) — próg procentowy, poniżej którego
  regresja jest klasyfikowana jako szum.

### `verum fmt` {#verum-fmt}

Flagi:
- `--check` — zwraca błąd, jeśli kod jest niesformatowany (tryb CI).
- `--stdin` — czyta źródło ze standardowego wejścia i zapisuje sformatowane wyjście na stdout.
- `--stdin-filename <PATH>` — nazwa pliku używana w diagnostyce podczas czytania z `--stdin`.
- `--threads <N>` — liczba wątków roboczych do formatowania wielu plików.
- `--on-parse-error <MODE>` — zachowanie, gdy plik nie przejdzie parsowania (`fallback`, `skip` lub `error`; domyślnie `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

Zestaw analizy statycznej języka Verum. Konfigurowalny za pomocą bloku `[lint]`
w `verum.toml`; pełny schemat znajduje się w rozdziale **[Dokumentacja techniczna → Konfiguracja lintera](/pl/docs/reference/lint-configuration)**
(poziom ważności na regułę, profile, nadpisania na plik,
warstwowanie architektury, konwencje nazewnictwa, a także bloki polityk typów uściślających /
uprawnień / kontekstów / poziomów CBGR / weryfikacji unikalne
dla Verum).

Flagi (rozszerzające istniejące `--fix` / `--deny-warnings`):

- `--fix` — aplikuje automatyczne poprawki tam, gdzie są dostępne.
- `--deny-warnings` — każde ostrzeżenie staje się błędem (bramka CI).
- `--profile <NAME>` — aplikuje `[lint.profiles.<NAME>]`. Możliwe do wybrania
  także przez zmienną środowiskową `VERUM_LINT_PROFILE`.
- `--explain <RULE>` — wypisuje dokumentację reguły, przykłady
  naruszeń oraz zalecaną poprawkę.
- `--open` — otwiera stronę dokumentacji reguły w przeglądarce
  systemowej (wymaga `--explain <RULE>`).
- `--inspect` — bada zapisane źródła w przestrzeni roboczej i emituje
  raport JSON powiązany z rewizją wraz z przejrzanymi poprawkami
  (wyklucza się ze standardowymi flagami lintera).
- `--list-rules` — wszystkie znane reguły wraz z kategorią i domyślnym
  poziomem ważności.
- `--validate-config` — uruchamia wyłącznie walidator mechanizmu ładowania konfiguracji;
  kończy kodem 0 / niezerowym. Do użycia w hookach pre-commit.
- `--since <GIT_REF>` — sprawdza wyłącznie pliki zmienione od wskazanej referencji
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — raportuje od tego poziomu wzwyż
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (domyślnie) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — ponownie uruchamia linter po zmianach plików. Po początkowym skanowaniu
  obserwator eliminuje drgania zdarzeń systemu plików (300 ms) i ponownie uruchamia
  potok. Linie banerów (`Watching for changes`, `change detected`)
  trafiają na stderr.
- `--watch-clear` — jak `--watch`, ale czyści ekran przed
  każdym ponownym uruchomieniem (ANSI `2J` + powrót kursora).
- `--threads <N>` — liczba wątków roboczych rayon dla fazy per plik.
  `0` = sekwencyjnie (pomoc przy debugowaniu). Domyślnie liczba logicznych CPU.
- `--no-cache` — omija pamięć podręczną skrótów per plik dla tego uruchomienia
  (również `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — czyści `target/lint-cache/` i kończy działanie. Idempotentne.
- `--baseline <FILE>` — wczytuje wcześniej zapisany zbiór wyciszeń; bieżące
  problemy pasujące do wpisu są wyciszane (z linią podsumowania liczby).
- `--write-baseline` — zapisuje migawkę bieżącego zbioru problemów do
  `.verum/lint-baseline.json` (lub ścieżki podanej przez `--baseline`)
  i kończy z kodem 0 niezależnie od liczby problemów.
- `--no-baseline` — wyłącza ścieżkę odczytu punktu odniesienia nawet wtedy, gdy istnieje
  plik w domyślnej ścieżce.
- `--max-warnings <N>` — kończy uruchomienie niepowodzeniem, jeśli liczba ostrzeżeń przekracza `N`
  (zastępuje `--deny-warnings`, gdy obie flagi są ustawione; `N=0` jest
  równoważne `--deny-warnings`).
- `--new-only-since <GIT_REF>` — jak `--since`, ale dodatkowo
  odfiltrowuje problemy, które występowały już w `<GIT_REF>` —
  ujawnia wyłącznie problemy wprowadzone przez bieżącą gałąź (wyklucza się
  z `--since`).
- `--list-groups` — wypisuje każdą grupę reguł lintera (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) oraz reguły zawarte w każdej z nich.

Nadpisania poziomu ważności poszczególnych reguł dla `verum lint` konfiguruje się
w `[lint.severity]` w pliku `verum.toml` albo za pomocą atrybutów `@allow` /
`@warn` / `@deny` w źródle; flagi `-D` / `-W` / `-A` / `-F` dotyczą ostrzeżeń
kompilatora w `verum build`, a nie polecenia `verum lint`.

#### Kolejność wyjścia przy `--format json` {#output-ordering-with-format-json}

Gdy aktywne jest `--format json` ORAZ nie ustawiono żadnej z flag `--baseline` /
`--write-baseline` / `--fix`, `verum lint` działa w **trybie strumieniowym**:
diagnostyka każdego pliku jest wypisywana na stdout natychmiast po
zakończeniu fazy dla tego pliku. Kolejność jest niedeterministyczna (zależy od
kolejności kończenia wątków roboczych). Stabilnym w schemacie identyfikatorem
jest `(rule, file, line, column)`; odbiorcy wymagający posortowanej listy powinni
sortować post-hoc według tych kluczy. Pozostałe formaty (pretty / human / sarif /
tap / gha) oraz ścieżki baseline / fix buforują wynik do jednego bloku w dotychczasowej
posortowanej kolejności.

### `verum doc` {#verum-doc}

Uruchom polecenie w katalogu głównym projektu. Generator czyta opis modułu z `//!` oraz opisy z `///` lub `@doc` w plikach `src/**/*.vr`. Pomija oddzielne pliki `.md`.

- `--format <html|markdown|md|json>` — Indeks publicznego API i strony modułów trafiają do `target/doc`. Domyślna nazwa indeksu to `index.html`, dla obu wariantów Markdown `index.md`, a dla JSON `index.json`.
- `--document-private-items` — Uwzględnia deklaracje prywatne i zapisuje wynik osobno w `target/doc-private`. Publikuj tylko katalog publicznego API.
- `--open` — Otwiera indeks po pomyślnym wygenerowaniu dokumentacji.
- `--no-deps` — Ogranicza eksport do bieżącego projektu. Takie jest ustawienie domyślne.

Błędy w dokumentacji generują komunikaty diagnostyczne. Po błędzie składni kodu źródłowego pozostają niepełne strony (`"partial": true` w JSON), a polecenie zwraca niezerowy kod zakończenia. Generator nie sprawdza typów w przykładach ani ich nie uruchamia. Adnotacje wskazują żądane weryfikacje. Wyniki dowodzenia uzyskuje się osobno.

### `verum doc-render` {#verum-doc-render}

Generator automatycznej dokumentacji publikacyjnej — renderuje korpus
wzajemnie odwołujących się dokumentów `.vr` (twierdzenia, cytowania) w pojedynczy
artefakt gotowy do publikacji. Podpolecenia:

- `render` — renderuje korpus jako pojedynczy dokument.
- `graph` — eksportuje graf cytowań (cytujący → cytowany).
- `check-refs` — audytuje zerwane odsyłacze krzyżowe i **kończy z kodem niezerowym** przy
  każdym wiszącym cytowaniu (przyjazne dla CI).

Wspólne flagi: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Flagi:
- `--all` — czyści również pamięci podręczne, a nie tylko `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Obserwuje zmiany źródeł i przebudowuje projekt (`build`, `test`, `run`) lub
ponownie uruchamia samodzielny skrypt `.vr`. `COMMAND` domyślnie przyjmuje wartość `build`. Argumenty
po `--` są przekazywane do obserwowanego skryptu.

Flagi:
- `--clear` — czyści terminal przed każdym uruchomieniem.
- `--aot` — kompiluje i uruchamia obserwowany skrypt w trybie AOT Poziomu 1 zamiast interpretera.

## Weryfikacja {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Uruchamia potok weryfikacji formalnej dla podanego pliku (lub całego
projektu, gdy `FILE` zostanie pominięte). Zobacz też
**[Weryfikacja → Przepływ pracy CLI](/pl/docs/verification/cli-workflow)**.

**Strategia**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Domyślnie `proof`**.
  (`runtime` uruchamia wyłącznie sprawdzenia w czasie wykonania; `thorough`
  egzekwuje niezmienniki pętli oraz miary terminacji; `certified` ponownie
  sprawdza formację jądra dowodu przed SMT; `compare` zestawia koszt czasu
  wykonania z kosztem dowodu; `cubical` oraz `dependent` włączają dedykowane
  potoki taktyk.)
- `--solver <auto|portfolio|capability>` — domyślnie `auto`.
  Wybiera tryb dyspozycji weryfikacji (`auto`, równoległe `portfolio` lub
  trasowanie `capability`). Nieznane wartości zgłaszają błąd z listą akceptowanych wartości.
- `--timeout <SECONDS>` — bazowy limit czasu solvera (domyślnie `120`).
  Obowiązują mnożniki zależne od strategii: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — preferowany format certyfikatu dowodu, gdy
  strategia `Certified` eksportuje ślady dowodów (`verum-native | canonical |
  alethe`). Domyślnie `verum-native`. Wpływa wyłącznie na eksport certyfikatu; nie
  zmienia tego, który wewnętrzny silnik rozstrzyga zobowiązanie.

**Zakres**:
- `--function <NAME>` — weryfikuje pojedynczą funkcję.
- `--diff <GIT_REF>` — weryfikuje wyłącznie funkcje, których źródło zmieniło się
  od wskazanej referencji (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Idealne dla CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — aplikuje nazwany profil `[verify.profiles.<NAME>]`
  z `verum.toml`. Flagi CLI nadal mają pierwszeństwo przed profilem; profil
  ma pierwszeństwo przed blokiem najwyższego poziomu `[verify]`.

**Budżet i pamięć podręczna**:
- `--budget <DURATION>` — ustawia budżet czasowy projektu (`120s`, `2m`, `1h` lub liczba sekund). Z parametrem `FILE` CLI wyświetla ostrzeżenie i ignoruje budżet.
- `--cache` — wypełnia i odczytuje dyskową pamięć podręczną dowodów (domyślnie w
  `.verum/verify-cache`).
- `--closure-cache` — włącza przyrostową pamięć podręczną weryfikacji opartą na skrócie domknięcia na poziomie twierdzenia (domyślny katalog główny `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — nadpisuje katalog główny pamięci podręcznej domknięć
  (implikuje `--closure-cache`).
- `--distributed-cache <URL>` — ogłasza współdzieloną pamięć podręczną, np.
  `s3://bucket/path` lub `redis://host/`. Przekazywane przez potok na potrzeby ponownego użycia
  dowodów między uruchomieniami CI.
- `--ladder` — kieruje zobowiązania `@verify(strategy)` przez typowany
  dyspozytor drabiny weryfikacyjnej i emituje werdykty na poziomie twierdzenia (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  Twierdzenie oczekujące jest liczone w `pending_strict` tylko raz, jeśli którakolwiek zadeklarowana strategia to `thorough` lub `certified`. W `totals` licznik `dispatch_pending` obejmuje `pending_strict`. Dodatnia wartość `hard_failures` daje kod wyjścia `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — format wyjścia dla `--ladder` (domyślnie `plain`).

**Profilowanie**:
- `--profile` — pokazuje, ile czasu zajmują odpowiednio analiza, przygotowanie dowodu i weryfikacja.
- `--profile-obligation` — włącza `--profile` i wypisuje maksymalnie dziesięć najwolniejszych sprawdzeń, w tym nieudane próby.
- `--export <PATH>` — włącza `--profile` i zapisuje raport JSON. Dla pojedynczego pliku użyj `verum verify src/main.vr --export report.json`.
  Raport projektu podaje wynik każdego pliku w `files[].status`. Strategię dowodzenia podaje pole `mode`. Gdy `mode` ma wartość `compare`, strategię podaje pole `comparison_strategy`. Podczas weryfikacji projektu z `--mode runtime` bez porównania CLI zwraca zwykły tekst i ignoruje `--budget` i `--export`.
  Dla twierdzenia przed użyciem `counterexample` sprawdź `status`. `timeout` oznacza wyczerpanie budżetu czasowego, `interrupted` oznacza zatrzymanie solvera, a `inconclusive` oznacza, że sprawdzenie nie zdołało rozstrzygnąć celu. Jeśli `failed` nie ma kontrprzykładu, przeczytaj `diagnostic`, aby zobaczyć, dlaczego dowód pozostaje otwarty. Jedynie zaraportowany model dostarcza danych wejściowych do sprawdzenia.

**Debugowanie**:
- `--dump-smt <DIR>` — zrzuca każde wygenerowane zapytanie SMT-LIB, po jednym pliku na
  zobowiązanie (`<function>-<idx>.smt2`). Weryfikator nadal działa; zrzut jest
  efektem ubocznym. Odtwórz zrzucone zapytanie za pomocą `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — omija weryfikator, przekazuje
  surowy plik SMT-LIB 2 do skonfigurowanego solvera i wypisuje
  `sat | unsat | unknown`. Niekompatybilne z pozycyjnym `FILE`.
- `--solver-protocol` — loguje na stderr każdą komunikację send/recv solvera (z prefiksem
  `[→]` / `[←]`). Przydatne przy diagnozowaniu osobliwości między solverami.
- `--show-cost` — wypisuje model kosztów zobowiązania SMT.
- Dla projektu `--compare-modes` porównuje weryfikację dowodową z samym sprawdzaniem.

**Tryb interaktywny / integracja**:
- `--interactive` — przechodzi przez zobowiązania pojedynczo krok po kroku.
- `--interactive-tactic` — REPL taktyk w stylu Ltac2, wypisuje cel i
  przyjmuje taktyki po jednej linii naraz.
- `--lsp-mode` — emituje diagnostykę jako rozdzielone nowymi liniami obiekty JSON LSP
  `Diagnostic` na stdout (tłumi raport dla człowieka). Dla integracji IDE
  przekierowujących `verum verify` przez JSON-RPC.

### `verum analyze` {#verum-analyze}

Uruchamia zestaw analizy statycznej.

Flagi:
- `--escape` — analiza ucieczki (escape analysis) CBGR.
- `--context` — analiza kontekstów uprawnień.
- `--refinement` — analiza typów uściślających.
- `--all` — uruchamia wszystkie powyższe.

### `verum audit` {#verum-audit}

Wielomodalny audytor granic zaufania — jedno polecenie, wiele ortogonalnych
audytów wybieranych jawnymi flagami. Tryb domyślny (bez flag) uruchamia
**ostrzeżenia o zależnościach** + **audyt coord dla każdego twierdzenia**.

Flagi (konkretne tryby audytu; wybierz jedną):
- `--framework-axioms` — wylicza każdy znacznik `@framework(name, "citation")`
  pogrupowany według frameworku. Kod niezerowy przy błędnie sformułowanych znacznikach.
- `--kernel-rules` — wypisuje 38 reguł wnioskowania jądra zaimplementowanych
  przez `verum_kernel` (wyliczenie TCB dla audytorów: 9 Structural,
  6 Cubical, 4 Refinement, 3 Quotient, 3 Inductive, 2 SMT/Axiom,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  ponownie sprawdza artefakty dowodów, bada pokrycie poprawności jądra i raportuje
  zarejestrowane rozszerzenia zaufania.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — odtwarza
  wyeksportowane artefakty względem skonfigurowanych zewnętrznych dowodzaczy.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  porównuje werdykty certyfikatów między niezależnymi implementacjami sprawdzaczy.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  bada poświadczenia przebiegów generacji kodu, poziomy wieży refleksji, rozstrzygnięcia architektoniczne ATS-V,
  rozstrzygnięcia pomostów międzyframeworkowych lub emituje połączony pakiet audytowy.
- `--dependent-theorems <AXIOM>` — wypisuje każde twierdzenie, którego przechodni dowód
  zależy od `<AXIOM>`.
- `--epsilon` — każdy znacznik `@enact(epsilon = …)` pogrupowany według
  prymitywu ε (dualny do `--framework-axioms`).
- `--coord` — współrzędna MSFS `(Framework, ν, τ)` dla każdego twierdzenia
  (domyślnie włączone; `--no-coord` rezygnuje z domyślnego przebiegu coord w gołym `audit`).
- `--accessibility` — znaczniki `@enact` / `EpsilonOf` bez
  adnotacji `@accessibility(λ)` (sprawdzenie domknięcia Diakrisis Axi-4).
- `--hygiene` — sprawdzenie doradcze ujawniające każdą rozpoznaną formę powierzchniową
  odwołującą się do siebie samej.
- `--hygiene-strict` — ścisłe egzekwowanie przechodzące przez ciało każdej wolnej funkcji
  najwyższego poziomu w poszukiwaniu surowego `self`; funkcje niebędące metodami nie mogą legalnie
  wiązać `self`. Wyjście z kodem niezerowym przy naruszeniach `E_HYGIENE_UNFACTORED_SELF`.
- `--owl2-classify` — audyt klasyfikacji OWL 2 (domknięcie podklas +
  naruszenia cykli / rozłączności).
- `--framework-conflicts` — znane niekompatybilne pary frameworków
  (uip ⊥ univalence itd.) — kod niezerowy przy dowolnym konflikcie.
- `--round-trip` — status pełnego cyklu (round-trip) 108.T dla każdego twierdzenia
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — status korespondencji α-cert ⟺ ε-cert dla każdego twierdzenia `@verify(coherent*)`.
- `--proof-honesty` — [inwentaryzacja ciał dowodów](../verification/proof-honesty.md).
  Raportuje kształty deklaracji, cele pojedynczej aplikacji oraz diagnostykę plików.
  Użyj `--format json`, aby uzyskać raport czytelny maszynowo. Polecenie kończy się
  błędem, jeśli parsowanie lub sprawdzenia źródeł odrzucą plik.
- `--framework-soundness` — klasyfikacja K-FwAx dla każdego aksjomatu
  (`sound` / `trivial-placeholder`). Odzwierciedla bramkę po stronie jądra
  `SubsingletonRegime.ClosedPropositionOnly` w czasie audytu.
- `--coord-consistency` — niezmiennik supremum (Fw, ν, τ) dla każdego twierdzenia
  (`consistent` / `verify-lift` / `missing-framework`).
  Odzwierciedla sprawdzenie `check_coord_cite` po stronie jądra w czasie audytu i kończy z kodem
  niezerowym przy dowolnym naruszeniu `missing-framework`.

Wspólne flagi:
- `--details` — pełne szczegóły dla każdego ostrzeżenia.
- `--direct-only` — pomija zależności przechodnie.
- `--no-coord` — rezygnuje z domyślnie włączonego audytu coord dla każdego twierdzenia.
- `--format <plain|json>` — domyślnie `plain`. `json` to wyjście o stabilnym schemacie
  do egzekwowania w CI (np. przerwanie budowania, jeśli PR dodaje nową
  zależność od aksjomatu frameworku).

Każdy tryb audytu emituje jeden z plików:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
gdy jest wywołany z `--format json`.

Szczegóły poszczególnych audytów:
- [Audyt uczciwości dowodów (proof-honesty)](/pl/docs/verification/proof-honesty)
- [Spójność współrzędnych + poprawność frameworków](/pl/docs/verification/coord-consistency-audit)
- [Współrzędna MSFS](/pl/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Diagnozuje łańcuch narzędzi weryfikacji — podlinkowane backendy, macierz
zaawansowanych możliwości (interpolacja, synteza, abdukcja) oraz sugerowane
aktywacje funkcji. Nie modyfikuje kodu użytkownika.

Flagi: `--json`.

### `verum smt-stats` {#verum-smt-stats}

Odczytuje statystyki trasowania z ostatniej sesji weryfikacji.

Flagi:
- `--json`.
- `--reset` — czyści statystyki po wypisaniu.

## Narzędzia dowodowe {#proof-tooling}

Polecenia ścieżki dowodowej operują na certyfikatach sprawdzalnych przez jądro
(`.vproof`), skryptach taktyk oraz pamięci podręcznej weryfikacji. Wszystkie z nich
akceptują globalne flagi `--verbose` / `--quiet` / `--color <auto|always|never>`,
pominięte w poniższych wykazach dla poszczególnych poleceń.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Elaboruje twierdzenia z pliku źródłowego `.vr` do sprawdzalnych przez jądro
certyfikatów `.vproof`.

Flagi:
- `--output-dir <DIR>` — katalog wyjściowy dla wyemitowanych plików `.vproof`
  (domyślnie: `<source-dir>/elaborated/`).
- `--allow-empty` — kończy z kodem 0 nawet wtedy, gdy nie wytworzono żadnych certyfikatów
  (wszystkie twierdzenia pominięte). Bez tej flagi uruchomienie z samymi pominięciami jest
  błędem: puste powodzenie jest nieodróżnialne od niepodpiętej bramki
  i w CI wygląda jak przejście testu.

### `verum check-proof <FILE>` {#verum-check-proof}

Ponownie weryfikuje certyfikat dowodu `.vproof` przez jądro.

Flagi:
- `--meta-mode` — ponowne sprawdzenie z podniesieniem uniwersum: ponownie uruchamia jądro z każdym
  `Universe(n)` interpretowanym jako `Universe(n + 1)`, tzn. dowód jest
  odtwarzany na ściśle silniejszym uniwersum. Zamknięty certyfikat musi
  zostać zaakceptowany na poziomie podniesienia 0 wtedy i tylko wtedy, gdy jest akceptowany na dowolnym wyższym poziomie
  (kumulatywność uniwersów); rozbieżność wskazuje albo na błąd
  implementacji przesunięcia, albo na niepoprawną zależność od tożsamości uniwersum
  w strukturze dowodu. Przydatne jako sprawdzenie poprawności przed publikacją.
- `--meta-lift <LIFT>` — jawny poziom podniesienia (`--meta-mode` to
  `--meta-lift 1`; `--meta-lift 0` jest identyczne z uruchomieniem domyślnym).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Przygotowuje propozycje zobowiązań dowodowych dla bieżącego celu.

Flagi:
- `--theorem <THEOREM>` — nazwa twierdzenia (używana do oznaczania diagnostyki
  i przypisywania historii).
- `--goal <GOAL>` — reprezentacja zdania bieżącego celu; przekaż przez
  stdin za pomocą `--goal -` dla celów wielowierszowych.
- `--lemma <NAME:::SIGNATURE>` — lemat w zasięgu (powtarzalna).
- `--max <MAX>` — maksymalna liczba sugestii (domyślnie 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Sugeruje naprawy dla nieudanego dowodu, indeksowane rodzajem błędu.

Flagi:
- `--kind <KIND>` — znacznik rodzaju błędu.
- `--field <KEY=VALUE>` — strukturalne pola zależne od rodzaju (powtarzalna);
  wymagane klucze różnią się w zależności od rodzaju, a brak wymaganego klucza zgłaszany jest
  jako błąd `InvalidArgument` podający nazwę klucza.
- `--max <MAX>` (domyślnie 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

Interaktywny REPL dowodowy z krokową informacją zwrotną dla taktyk. Podpolecenia:

- `batch` — uruchamia polecenia REPL nieinteraktywnie, z pliku
  (`--commands`) i/lub powtarzanych flag `--cmd`, łączonych w kolejności podanej w CLI.
- `tree` — aplikuje sekwencję taktyk i emituje wynikowe drzewo
  dowodu w formacie Graphviz DOT (odpowiednim dla `dot -Tsvg`); kod niezerowy przy
  dowolnym odrzuceniu przez jądro.

### `verum tactic <COMMAND>` {#verum-tactic}

Interfejs katalogu kombinatorów taktyk. Podpolecenia:

- `list` — każdy kombinator w kanonicznym katalogu wraz z jednowierszowym
  podsumowaniem semantyki.
- `explain` — pełna ustrukturyzowana dokumentacja pojedynczego kombinatora.
- `laws` — kanoniczna inwentaryzacja praw algebraicznych.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Generator propozycji taktyk LLM działający w modelu LCF fail-closed — propozycje są
dopuszczane wyłącznie po sprawdzeniu przez jądro i nigdy nie są darzone bezpośrednim zaufaniem. Podpolecenia:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

Inspekcja certyfikatów SMT oraz raporty adapterów. Inspekcja strukturalna nie jest
logicznym odtwarzaniem dowodu; zobacz [obsługiwane zachowanie](/pl/docs/tooling/cert-replay).
Podpolecenia: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Przyrostowa pamięć podręczna weryfikacji oparta na skrócie domknięcia. Podpolecenia:

- `stat` — statystyki zbiorcze: liczba wpisów, rozmiar, współczynnik trafień.
- `list` — nazwy wszystkich zbuforowanych twierdzeń.
- `get` — pojedynczy rekord (odcisk + werdykt).
- `clear` — usuwa wszystkie wpisy pamięci podręcznej (idempotentne).
- `decide` — odpytuje pamięć podręczną: raportuje Skip / Recheck dla podanego
  odcisku.

### `verum cubical <COMMAND>` {#verum-cubical}

Katalog prymitywów kubicznych / HoTT. Podpolecenia:

- `primitives` — każdy prymityw z jednowierszowym podsumowaniem semantyki;
  `--category` filtruje do jednej z kategorii: `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — pełna ustrukturyzowana dokumentacja pojedynczego prymitywu.
- `rules` — wszystkie reguły obliczeń / redukcji.
- `face` — parsuje i waliduje formułę ściany (np. `i = 0 ∧ j = 1`).

## Profilowanie {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Sprawdza plik źródłowy lub bieżący cog i raportuje pracę wykonaną przez kompilator.
Bez flag sekcji polecenie uwzględnia wszystkie dostępne sekcje.

| Opcja | Dane w raporcie |
| --- | --- |
| `--cpu`, `--compilation` | Rzeczywisty czas zegarowy sprawdzenia oraz poszczególnych faz kompilatora, które zarejestrowały czasy. |
| `--memory` | Poziomy referencji zarejestrowane przez kompilator oraz szacunki kosztu CBGR na funkcję na podstawie kodu źródłowego. Raport JSON zawiera założenia modelu. |
| `--cache` | Liczba wpisów zachowanych w pamięci podręcznej analizy CBGR kompilatora. |
| `--all` | Wszystkie trzy sekcje z jednego sprawdzenia. |
| `--functions a,b` | Filtruje szacunki funkcji według dokładnej nazwy prostej lub kwalifikowanej. Czasy kompilatora i zliczenia poziomów obejmują całe sprawdzenie. |
| `--hot-threshold PCT`, `--suggest` | Oznacza funkcje, których modelowany narzut CBGR osiąga próg. Domyślnie pięć procent. |
| `--precision us`, `--precision ns` | Wyświetla czas wykonania w mikrosekundach lub nanosekundach. |
| `--json`, `-o PATH` | Emituje pojedynczy dokument JSON na stdout lub zapisuje raport do wskazanego pliku. Opcje można łączyć. |

Tryb projektowy sprawdza importy i zainstalowane zależności w ramach zwykłego sprawdzenia projektu. Błąd sprawdzania kończy się niepowodzeniem. Do mierzenia wykonania programu użyj benchmarków.

## Dokumentacja i diagnostyka {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

Wypisuje rozszerzone wyjaśnienie kodu błędu (np. `E0312` lub
`0312` bez prefiksu).

Flagi: `--no-color`.

### `verum info` {#verum-info}

Informacje o kompilatorze.

Flagi:
- `--features` — włączone cechy budowania.
- `--llvm` — wersja / funkcje LLVM.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Przegląda i eksportuje raporty awarii przechwycone przez mechanizm raportowania
awarii `verum` (paniki + sygnały krytyczne, zapisywane w
`~/.verum/crashes/`). Zobacz
**[Narzędzia → Diagnostyka awarii](/pl/docs/tooling/diagnostics)**, aby poznać
pełny format, politykę redakcji oraz zasady retencji.

Wszystkie podpolecenia czytają z `~/.verum/crashes/`, chyba że
`VERUM_HOME` to nadpisuje.

#### `verum diagnose list` {#verum-diagnose-list}

Wypisuje ostatnie raporty, od najnowszych.

Flagi:
- `--limit <N>` (domyślnie 20) — ogranicza liczbę wyświetlanych wpisów.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

Wypisuje pojedynczy raport na stdout. Domyślnie najnowszy.

Flagi:
- `REPORT` — ścieżka do pliku `.log` lub `.json`.
- `--json` — wypisuje formę ustrukturyzowaną zamiast logu dla człowieka.
- `--scrub-paths` — zastępuje `$HOME` przez `~` oraz bieżącą
  nazwę użytkownika przez `<user>` w wypisywanym wyjściu. Raport na dysku
  nie jest modyfikowany.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Pakuje ostatnie raporty (sparowane `.log` + `.json`) w pojedyncze archiwum
`.tar.gz` nadające się do załączenia do zgłoszenia błędu.

Flagi:
- `-o, --output <path>` (domyślnie `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (domyślnie 5).
- `--scrub-paths` — oczyszcza każdy plik umieszczany w archiwum.
  Oryginały w `~/.verum/crashes/` pozostają nietknięte.

#### `verum diagnose submit` {#verum-diagnose-submit}

Otwiera nowe zgłoszenie na GitHubie z najnowszymi raportami za pomocą CLI
`gh`. Ścieżki są zawsze oczyszczane przed wysłaniem; ścieżka do pakietu jest
wypisywana, aby użytkownik mógł go załączyć ręcznie (CLI `gh` nie
akceptuje załączników w momencie tworzenia zgłoszenia).

Flagi:
- `--repo <owner/name>` (domyślnie `verum-lang/verum`).
- `--recent <N>` (domyślnie 3).
- `--dry-run` — wypisuje polecenie `gh` bez jego uruchamiania.

Wymaga `gh auth login`. Kończy działanie czytelnym błędem, jeśli `gh` nie jest
zainstalowane.

#### `verum diagnose env` {#verum-diagnose-env}

Wypisuje migawkę środowiska budowania/hosta zapisaną przez mechanizm raportowania w
chwili instalacji — wersja `verum`, git SHA, profil budowania, target
triple, `rustc --version`, OS, architektura, liczba rdzeni CPU.

Flagi: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Usuwa wszystkie raporty z katalogu awarii.

Flagi:
- `--yes` — pomija potwierdzenie.

## Usługi {#services}

### `verum lsp` {#verum-lsp}

Serwer języka (Language server).

Flagi:
- `--transport <stdio|socket>` (domyślnie `stdio`).
- `--port <N>` (wymagane dla `socket`).
- Nadpisania cech języka.

Klient może ustawić `initializationOptions.verumStdlibSource` na `true`. Jeśli SDK zawiera odpowiednie źródła, a serwer zgłasza `capabilities.experimental.verumStdlibSource`, przejście do definicji i podgląd Peek mogą otworzyć dokument `verum-stdlib://<id>/core/…` tylko do odczytu. Aby pobrać treść przez `verum/stdlibSource`, użyj dokładnego URI zwróconego przez serwer.

### `verum dap` {#verum-dap}

Adapter debuggera (Debug adapter).

Flagi: taki sam kształt jak dla `lsp`.

## Tryb interaktywny {#interactive}

### `verum repl` {#verum-repl}

Flagi:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (alias `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Otwiera graficzną przestrzeń roboczą lokalnie lub na zdalnym węźle programistycznym, budowania albo GPU.
`WORKSPACE` domyślnie wskazuje bieżący katalog (`.`).

Flagi:
- `--host <IP_OR_HOST>` — adres IP interfejsu lub nazwa hosta do powiązania (domyślnie `127.0.0.1`;
  również `VERUM_STUDIO_HOST`). Użyj `0.0.0.0`, `::` lub konkretnego adresu IP LAN / WireGuard
  / Tailscale do hostowania na węźle zdalnym.
- `--port <PORT>` — port nasłuchu TCP (`0` wybiera dostępny port efemeryczny).
- `--public-origin <ORIGIN>` (powtarzalna) — jawne publiczne źródła (origin) dla
  hostowania za odwrotnym proxy (np. `https://studio.node1.example.com`; również
  rozdzielona przecinkami zmienna `VERUM_STUDIO_PUBLIC_ORIGIN`). Przypina dozwolone nagłówki `Host` oraz
  `Origin`.
- `--token <TOKEN>` — opcjonalny współdzielony token sesji Bearer (`>= 24`
  drukowalnych znaków bez białych spacji; również `VERUM_STUDIO_TOKEN`). Po pominięciu
  Studio generuje przy starcie świeży 256-bitowy token CSPRNG.
- `--codex <PATH>` / `--agy <PATH>` — wybiera lokalne pliki wykonywalne CLI Codex lub Antigravity.
- `--proof <PATH>` — wybiera roboczy proces dowodowy źródła `verum-source-replay`.

Po powiązaniu z adresem wieloznacznym (`0.0.0.0` lub `::`) bez `--public-origin`,
Studio wymaga, aby host i port przeglądarkowego `Origin` zgadzały się z `Host`. Studio
serwuje zwykły HTTP na powiązanym porcie; terminuj TLS przez odwrotne proxy HTTPS,
WireGuard/Tailscale lub przekierowanie portów SSH, gdy udostępniasz Studio poza
pętlę zwrotną (loopback).

Zobacz **[Verum Studio](/pl/studio)** oraz **[Podręcznik referencyjny Studio](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Wyświetla zawartość trwałej pamięci podręcznej VBC i pozwala nią zarządzać. Skrypty i projekty
lokalne mają osobne wpisy w tym samym katalogu, domyślnie `$HOME/.verum/script-cache`. W każdym
podpoleceniu można wskazać inny katalog za pomocą `--root <DIR>`.

W lokalnym projekcie bez zewnętrznych zależności ani ustawień nadpisanych przez zmienne
środowiskowe interpreter może ponownie użyć kodu bajtowego, jeśli poprzednia weryfikacja zakończyła
się bez błędów i ostrzeżeń. Wcześniej Verum sprawdza, czy manifest, lista plików źródłowych i ich
zawartość pozostały bez zmian.

Podpolecenia:
- `path` — wypisuje rozwiązany katalog główny pamięci podręcznej.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — wyświetla zbuforowane wpisy (`--limit 0` bez limitu; `--json` emituje NDJSON).
- `clear [-y|--yes]` — usuwa wszystkie wpisy w pamięci podręcznej (`--yes` pomija potwierdzenie).
- `gc [--max-size BYTES] [--dry-run]` — usuwa najdawniej używane wpisy, aż łączny rozmiar nie przekroczy `--max-size` (obsługuje przyrostki binarne `K`/`M`/`G`; domyślnie `256M`).
- `show <KEY>` — wyświetla metadane dla jednego wpisu według 64-znakowego klucza szesnastkowego BLAKE3 lub dowolnego unikalnego prefiksu (co najmniej 4 znaki szesnastkowe).

### `verum serve --agent` {#verum-serve-agent}

Udostępnia maszynowy protokół Agent Protocol przez stdio przy użyciu JSON-RPC z
ramkowaniem `Content-Length` (`stdout` emituje wyłącznie ramki protokołu).

### `verum hooks <COMMAND>` {#verum-hooks}

Zarządza hakami git należącymi do Verum dla bieżącego repozytorium.

Podpolecenia:
- `install` — instaluje `.git/hooks/pre-commit` uruchamiający `verum lint --since HEAD --severity error` oraz `verum fmt --check`.
- `uninstall` — usuwa pre-commit hook zarządzany przez Verum (odmawia usunięcia niezarządzanych haków).
- `status` — raportuje, czy hak jest zainstalowany i zarządzany przez Verum.

## Diagnostyka, parytet i architektura {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Uruchamia kontrolę stanu instalacji łańcucha narzędzi.

Flagi:
- `--json` — emituje po jednym obiekcie NDJSON na sprawdzenie zamiast wyjścia dla człowieka.
- `--strict` — kończy z kodem niezerowym także przy ostrzeżeniach, a nie tylko przy błędach.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Uruchamia plik `.vr` w interpreterze VBC, a następnie z użyciem LLVM AOT. Kod `3` oznacza błąd, niepotwierdzony tryb wykonania lub różnicę między bajtami w `stdout`.

Flagi:
- `--json` — emituje czytelny maszynowo raport parytetu.

### `verum inspect <BINARY>` {#verum-inspect}

Odczytuje manifest `Shape` ATS-V osadzony w skompilowanej binarce Verum AOT bez
wymagania plików źródłowych.

Flagi:
- `--json` — wypisuje surowy manifest JSON.

### `verum arch <COMMAND>` {#verum-arch}

Operacje Architektonicznego Systemu Typów ATS-V.

Podpolecenia:
- `query` — bada wywnioskowaną przechodnią powierzchnię uprawnień, przypięcie `@arch_module` oraz dwukierunkowy osąd (`--json` emituje kontrakt maszynowy).
- `explain` — wypisuje ustrukturyzowane dane `Shape`, wykryte antywzorce oraz sugestie dla coga.
- `catalog` — wymienia kanoniczne kody antywzorców (`ATS-V-AP-NNN`).
- `check` — parsuje plik `.vr`, wyodrębnia atrybuty `@arch_module(...)`, uruchamia katalog antywzorców i raportuje naruszenia.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Uruchamia i porównuje zestawy benchmarków weryfikacji formalnej między systemami dowodzenia.

Podpolecenia:
- `run` — wykonuje zestaw na pojedynczym systemie i emituje surowe wyniki.
- `compare` — uruchamia na wielu systemach (`--system` filtruje cele) i emituje macierz porównawczą.
- `metrics` — wypisuje obsługiwane metryki oraz ich kierunki `higher_is_better`.

## Pakowanie {#packaging}

### `verum package publish` {#verum-package-publish}

Publikuje w rejestrze.

Flagi:
- `--dry-run`.
- `--allow-dirty` — publikuje mimo niezatwierdzonych zmian.

### `verum package search <query>` {#verum-package-search}

Flagi: `--limit <N>` (domyślnie 10).

### `verum package install <name>` {#verum-package-install}

Flagi: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Prekompiluje lokalnego coga do archiwum `.vbca` — ten sam
potok globalnej rejestracji, którym wypiekana jest sama biblioteka stdlib, zastosowany
do twojego coga. Odczytuje nazwę i wersję coga z `Verum.toml`, przechodzi
drzewo źródeł i zapisuje archiwum pod kanoniczną ścieżką rejestru
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Dystrybucja
prekompilowanego coga pozwala odbiorcom pominąć rekompilację jego źródeł, gdy jego format
i metadane deklaracji są kompatybilne z używanym łańcuchem narzędzi.

Jeśli kompilator zgłasza nieznaną zarchiwizowaną widoczność pól, niejednoznaczną tożsamość
napisów lub brakujący autorytet deklaracji wywoływalnej, przebuduj coga deklarującego
za pomocą `verum cog precompile --cog-dir <DIR>` przy użyciu bieżącego łańcucha narzędzi. Katalog
źródłowy musi zawierać `Verum.toml`. Przebudowanie odtwarza także
pamięci podręczne metadanych kompilatora dla bieżącego schematu. Edycja nagłówków wersji
nie odzyska brakujących polityk pól, równań typów źródłowych ani własności przechwyceń.
Zobacz [kompatybilność archiwów](/pl/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Flagi:
- `--cog-dir <DIR>` — katalog coga zawierający `Verum.toml` (domyślnie:
  bieżący katalog).
- `--out <FILE>` — nadpisuje wyjściową ścieżkę `.vbca`.
- `--target <TRIPLE>` — target triple dla kompilacji (domyślnie: host).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Weryfikuje, czy dystrybuowane przez rejestr `.vbca` jest **identyczne co do bajtu** ze świeżą
lokalną prekompilacją jego źródeł — sprawdzenie powtarzalności / odporności na manipulację. Trzy
tryby:

- **Lokalny:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Archiwum tar:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Zdalny:** `<name>@<version> [--registry <URL>]` — pobiera z rejestru zarówno
  archiwum źródłowe, jak i archiwum referencyjne, prekompiluje
  lokalnie i porównuje bajt po bajcie.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Operacje rejestru dystrybucji cogów.

Podpolecenia: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Zarządzanie archiwum `.vbca` biblioteki standardowej oraz lokalnymi źródłami SDK. Zwykłe
polecenia `verum build`, `verum run` i `verum test` korzystają bezpośrednio z wbudowanego w binarkę
prekompilowanego archiwum bez potrzeby posiadania sąsiedniego drzewa źródeł `core/`;
lokalne drzewo źródeł SDK jest potrzebne wyłącznie narzędziom przeglądającym źródła (`verum audit`,
przejście do definicji w LSP, krokowe wykonywanie w debuggerze).

Podpolecenia:
- `check` — sprawdza typy wskazanych modułów biblioteki standardowej względem deklaracji wybranego celu.
- `precompile` — prekompiluje `core/` do archiwum `.vbca` (domyślnie `target/precompiled-stdlib/runtime.vbca`; nadpisz źródło przez `--stdlib-path`).
- `install` — instaluje pasujące drzewo źródeł SDK stdlib w `~/.verum/sdk-<blake3-prefix>/core/` dla narzędzi przeglądających źródła (`verum audit`, LSP, debugger).
- `verify` — przelicza skrót blake3 lokalnego SDK na dysku względem prefiksu wbudowanego archiwum uruchomionego kompilatora i kończy z kodem niezerowym przy niezgodności.
- `list` — wypisuje zainstalowane drzewa Verum SDK w `~/.verum/`, oznaczając to zgodne z uruchomioną binarką.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Inspekcjonuje nagłówek archiwum `.vbc` / `.vbca` lub ładunek kodu bajtowego.

Flagi:
- `--raw` — emituje jednowierszowe wyjście `key=value` na potrzeby skryptów.
- `--dump-fn <SUBSTRING>` — zrzuca kod bajtowy dla każdej funkcji, której nazwa zawiera `<SUBSTRING>`.
- `--string <ID>` — rozwiązuje identyfikator tablicy napisów (taki jak selektor metody `CallM`) na jego nazwę.

### `verum tree` {#verum-tree}

Drzewo zależności.

Flagi:
- `--duplicates`.
- `--depth <N>`.

## Przestrzeń robocza {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Uruchamia polecenie w każdym członku przestrzeni roboczej.

## Konfiguracja {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` sprawdza `verum.toml` po zastosowaniu opcji wiersza poleceń. Wyświetla jawnie podaną wartość `debug_info` z uwzględnieniem `-Z codegen.debug_info=<MODE>`. Gdy brak tej wartości, polecenie korzysta z `[profile.dev].debug` i wyświetla `line` dla `true` oraz `none` dla `false`. Pole JSON to `features.codegen.debug_info`.

Flagi:
- `--json` — wyjście czytelne maszynowo (stabilny schemat między wydaniami).
- `-Z key=val` — nadpisuje obsługiwane ustawienie funkcji języka.
- `--tier interpret|aot` — podgląd efektu nadpisania poziomu.
- Wszystkie pozostałe nadpisania cech języka (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) są respektowane.

### `verum config validate` {#verum-config-validate}

Waliduje `verum.toml` bez budowania. Kończy kodem 0 przy sukcesie, niezerowym
z diagnostyką przy nieprawidłowych wartościach (w tym z sugestiami „czy chodziło
o…” dla literówek w typach wyliczeniowych).

Flagi:
- `-Z key=val` oraz nadpisania cech języka — walidacja działa
  na scalonej konfiguracji efektywnej, więc nieobsługiwane kombinacje
  pochodzące z flag CLI również zostają wyłapane.

## Eksport dowodów {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Eksportuje wersjonowaną typowaną reprezentację IR (`typed-ir`) dla pojedynczego pliku źródłowego lub ontologię OWL 2
w składni funkcyjnej (`owl2-fs`) dla projektu. Zewnętrzne cele asystentów dowodowych
(`dedukti`, `coq`, `lean`, `agda`, `metamath`) są rozpoznawane i
odrzucane przed utworzeniem lub zastąpieniem plików wyjściowych, ponieważ dokładne
tłumaczenie dowodów z zachowaniem twierdzeń jest niedostępne.

`verum export-proofs` jest aliasem dla `verum export` z tymi samymi ograniczeniami
formatów i odrzuceniem celów dowodowych — zobacz
[Eksport dowodów](../verification/proof-export.md) oraz
[Przepływ pracy CLI weryfikacji](../verification/cli-workflow.md).

Flagi:
- `--to <FORMAT>` — `typed-ir` (wersjonowane typowane AST) lub `owl2-fs` (ontologia).
- `[FILE]` — wymagany plik źródłowy dla `typed-ir`; nieużywany przy `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — ścieżka pliku wyjściowego (domyślnie: `<source>.vtir`
  dla `typed-ir`, `certificates/owl2-fs/export.ofn` dla `owl2-fs`).
- `--with-provenance` — emituje plik towarzyszący pochodzenia ontologii w
  `<output>.provenance.json` (zapisuje atrybucję źródła, a nie sprawdzone
  twierdzenie; nieużywane przy `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

Odpowiednik przychodzący dla `verum export` — pobiera stwierdzenia twierdzeń
*z* innego systemu dowodowego do Verum. Parsuje plik źródłowy z
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle` lub
`hol` i renderuje znalezione deklaracje.

Flagi:
- `--from <SYSTEM>` — system źródłowy (patrz lista powyżej).
- `--out <PATH>` — zapisuje wyrenderowane wyjście do pliku zamiast na stdout.
- `--format <FORMAT>` — `skeleton` (domyślnie — emituje kod źródłowy `.vr`),
  `json` (ustrukturyzowany ładunek dla narzędzi) lub `summary` (lista czytelna
  dla człowieka).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Importuje format bazy wiedzy do typów Verum. Obsługiwanym
formatem źródłowym jest składnia funkcyjna **OWL 2** (`--from owl2-fs`, zapisywana także jako
`ofn`); importer emituje plik `.vr` (domyślnie `<input>.vr`, do nadpisania
przez `-o/--output`) modelujący klasy i relacje ontologii jako
deklaracje Verum.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Przeszukuje znaczniki `@extract` / `@extract_witness` / `@extract_contract`
w całym projekcie i emituje docelowe pliki programu (Verum, OCaml,
Lean lub Coq) w `<DIR>/<decl>.<ext>` (domyślnie `extracted/`).

Jest to ekstrakcja *programu* (obliczeniowa zawartość w sensie Curry'ego-Howarda),
odrębna od `verum export`, które emituje *certyfikaty dowodowe*
dla zewnętrznych dowodzaczy.

Flagi:
- `[FILE]` — opcjonalny jawny plik wejściowy `.vr`. Bez niego skanowane są wszystkie
  pliki `.vr` w katalogu manifestu.
- `--output <DIR>` — katalog wyjściowy (domyślnie `extracted/`).

Zachowanie:
- Każdy znacznik emituje jeden plik na cel. Deklaracja posiadająca
  wiele atrybutów `@extract(<target>)` wytwarza jeden plik na każdy
  cel.
- Słowo kluczowe `realize="<fn_name>"` w dowolnym atrybucie `@extract*`
  omija syntezę ciała i emituje cienką nakładkę, która
  deleguje do nazwanej funkcji natywnej — przydatne do wiązania
  zweryfikowanego interfejsu z prymitywem wewnętrznym czasu wykonania.

Pełny przewodnik znajduje się w rozdziale **[Weryfikacja → Ekstrakcja programów](/pl/docs/verification/program-extraction)**.

### `verum completions <SHELL>` {#verum-completions}

Generuje skrypty uzupełniania powłoki.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Powłoki: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Wersja {#version}

### `verum version` {#verum-version}

Flagi: `--verbose`.

Szczegółowe wyjście zawiera osadzoną rewizję Git i stan zabrudzenia (dirty state),
znacznik czasu budowania w sekundach uniksowych, rzeczywistą wersję kompilatora Rust oraz target triple.
Są to te same wartości należące do aplikacji, które są używane w raportach awarii. Budowania ze źródeł
pozbawione Gita raportują `unknown` dla rewizji oraz stanu zabrudzenia.

## Nadpisania cech języka {#language-feature-overrides}

Wszystkie polecenia kompilujące lub sprawdzające kod (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) akceptują ten sam zestaw
nadpisań cech języka:

:::caution{title="verum verify nie jest jednym z nich"}
`verum verify` nie akceptuje flag nadpisywania cech kompilacji —
`verum verify --tier interpret file.vr` kończy się błędem `error: unexpected
argument '--tier' found`. Zamiast tego posiada własną oś weryfikacji (`--mode`,
`--solver`, `--timeout`, `--budget`); zobacz
[Weryfikacja → Przepływ pracy CLI](../verification/cli-workflow.md).
:::

**Flagi wysokiego poziomu:**

| Flaga | Odpowiednik w verum.toml |
|------|--------------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Ogólna furtka wyjścia:**

```
-Z <section>.<field>=<value>
```

Dowolna ścieżka z kropkami w manifeście (np. `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Pierwszeństwo** (od najniższego → najwyższego): wartości domyślne < `verum.toml` < flagi
wysokiego poziomu < nadpisania `-Z`.

Nieprawidłowe klucze `-Z` dają opisowy błąd wymieniający wszystkie poprawne
prefiksy. Literówki wywołują sugestie „czy chodziło o…”.

## Zmienne środowiskowe {#environment-variables}

```
VERUM_HOME                  # katalog główny łańcucha narzędzi (domyślnie ~/.verum)
VERUM_LOG                   # poziom logowania (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # token Bearer do publikacji pakietów
VERUM_NO_CHECK_CACHE        # ustaw na 1, aby ominąć trwałą pamięć podręczną CheckCache dla verum check
VERUM_STUDIO_HOST           # domyślne --host dla verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # lista rozdzielona przecinkami --public-origin dla odwrotnych proxy Studio
VERUM_STUDIO_TOKEN          # współdzielony token sesji Studio (>= 24 znaki)
```

Telemetria trasowania SMT jest konfigurowana za pomocą `verum build --smt-stats`
lub `[verify].enable_telemetry` / `[verify].persist_stats` w `verum.toml`,
a nie poprzez zmienną środowiskową.

`verum package publish` odczytuje `VERUM_REGISTRY_TOKEN` przed swoim plikiem
poświadczeń. Zobacz [Pakiety cog](/pl/docs/tooling/cog-packages#publishing), aby poznać wymagania
uwierzytelniania i publikacji.

## Zobacz też {#see-also}

- **[Narzędzia → CLI](/pl/docs/tooling/cli)** — przegląd zorientowany na użycie.
- **[Weryfikacja → stopniowa weryfikacja](/pl/docs/verification/gradual-verification)** — strategie `--mode` dla `verify`.
- **[Architektura → integracja SMT](/pl/docs/architecture/smt-integration)** — szczegóły wewnętrzne `smt-info` / `smt-stats`.
