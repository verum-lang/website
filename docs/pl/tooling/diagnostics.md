---
sidebar_position: 8
title: Diagnostyka awarii
description: Jak łańcuch narzędzi Verum przechwytuje paniki i sygnały krytyczne oraz jak analizować generowane ustrukturyzowane raporty awarii.
locale: "pl"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/pl/docs/tooling/diagnostics"
---

# Diagnostyka awarii {#crash-diagnostics}

Plik binarny `verum` instaluje moduł raportowania awarii przy starcie procesu.
Każda panika oraz każdy sygnał krytyczny (`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT` w systemach Unix; `SetUnhandledExceptionFilter` w systemie Windows)
tworzy na dysku ustrukturyzowany raport zawierający:

- polecenie uruchomione przez użytkownika, jego bieżący katalog roboczy (`cwd`)
  oraz odfiltrowany widok środowiska procesu (klucze wyglądające na poufne są
  cenzurowane);
- zamrożoną tożsamość kompilacji — wersję `verum`, skrót SHA z gita,
  profil kompilacji, trójkę docelową (target triple), wynik `rustc --version`;
- fazę kompilatora, w której wystąpił błąd, rejestrowaną poprzez zarządzany przez
  RAII **ślad etapów (breadcrumbs)** utrzymywany przez potok;
- ślad stosu (backtrace) z języka Rust, który rozwiązuje ramki do postaci
  `plik:wiersz`, gdy plik binarny jest dostarczany z tablicami wierszy DWARF
  (zob. [profile](#debug-info-profile)).

Metadane kompilacji pochodzą z pliku wykonywalnego, który instaluje moduł
raportowania. Interfejs CLI `verum` oraz jego polecenie `lsp` używają tej samej
wbudowanej tożsamości, obejmującej rewizję Git i stan niezatwierdzonych zmian
(dirty state), trójki docelową i hosta budowania, wersję kompilatora, profil
kompilacji oraz znacznik czasu. Archiwum źródeł pozbawione metadanych Git
raportuje wartość `unknown` dla rewizji oraz stanu zmian.

Raporty znajdują się w katalogu `~/.verum/crashes/` jako dopasowana para plików
`.log` (czytelny dla człowieka) oraz `.json` (z wersjonowanym schematem). Moduł
raportowania domyślnie przechowuje 50 ostatnich raportów i usuwa starsze w ramach
rotacji.

Podpolecenie `verum diagnose` stanowi interfejs użytkownika do obsługi magazynu
raportów — umożliwia wyświetlanie listy, podgląd, oczyszczanie wrażliwych danych,
pakowanie oraz zgłaszanie.

## Szybki start {#quick-start}

Zbuduj ustrukturyzowany obiekt `PanicReport` z metadanymi `Location` oraz wątku
z `core.diagnostics` i sprawdź jego sformatowany kontekst `file:line:column`:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Układ raportów {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← czytelny dla człowieka
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← ustrukturyzowany (schemat v1)
```

Nazwy plików sortują się chronologicznie (data ISO-8601 ze znakiem `-` zamiast
`:` dla przenośności między systemami plików).

### Przykład pliku `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Przykład pliku `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Ślad etapów (breadcrumbs) {#breadcrumbs}

Potok kompilacji instrumentuje swoje główne fazy za pomocą śladu etapów RAII —
zapisu nazw faz oraz szczegółów poszczególnych faz prowadzących do awarii.
Typowe fazy:

| Faza | Kiedy |
|------|-------|
| `compiler.run_native_compilation` | Sterownik kompilacji AOT |
| `compiler.phase.stdlib_loading` | Wbudowana biblioteka standardowa |
| `compiler.phase.project_modules` | Moduły równorzędne (sibling modules) |
| `compiler.phase.load_source` / `.parse` | Front-end |
| `compiler.phase.type_check` | Wnioskowanie typów |
| `compiler.phase.verify` | Uściślenia / SMT |
| `compiler.phase.cbgr_analysis` | Analiza poziomów CBGR |
| `compiler.phase.ffi_validation` | Kontrole na granicy FFI |
| `compiler.phase.rayon_fence` | Oczekiwanie na wątki robocze rayon przed LLVM |
| `compiler.phase.generate_native` | Generowanie kodu LLVM |
| `compiler.codegen.vbc_to_llvm` | Wewnętrzne obniżanie VBC → LLVM |
| `compiler.phase.interpret` | Poziom 0 (interpreter VBC) |

Kod zewnętrzny osadzający `verum_compiler` / `verum_vbc` może rejestrować
własne etapy, pozyskując strażnika zakresu (scoped guard) z wywołania
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API crate'u Rust kompilatora). Strażnik jest
automatycznie zdejmowany ze stosu przy wyjściu z zakresu, dzięki czemu wpis nie
może przetrwać dłużej niż otaczająca go operacja.

Ślad ma ograniczoną pojemność (64 wpisy) i jest dublowany w migawce
międzywątkowej, aby procedura obsługi sygnału mogła go dołączyć nawet wtedy, gdy
pamięć lokalna wątku (TLS) wątku powodującego błąd jest nieosiągalna.

## Dane wrażliwe {#sensitive-data}

Moduł raportowania zachowuje ostrożność w kwestii gromadzonych danych:

- `argv`, `cwd` oraz szczegóły śladu etapów są **zachowywane dosłownie** w
  raporcie na dysku. Są one przeznaczone dla programisty, który uruchomił
  kompilację — raport jest lokalny i nie jest nigdzie wysyłany.
- Zmienne środowiskowe są filtrowane. Przetrwają wyłącznie zmienne `VERUM_*`,
  `RUST*`, `CARGO*` oraz starannie dobrana lista dozwolonych zmiennych (`HOME`,
  `USER`, `LANG`, `TERM`, `TMPDIR`, `LLVM_*` itd.). Każda zmienna, której nazwa
  zawiera `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`, `SESSION`,
  `COOKIE`, `CREDENTIAL`, `AUTH` lub `PASSPHRASE`, jest zastępowana tekstem
  `<redacted>`, nawet jeśli sama nazwa znajduje się na liście dozwolonych.

Udostępniając raport na zewnątrz, użyj flagi `--scrub-paths`, aby w emitowanym
wyjściu zastąpić `$HOME` znakiem `~`, a bieżącą nazwę użytkownika ciągiem
`<user>`. Oryginały na dysku pozostają niezmodyfikowane.

## Polecenie `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Wyświetla listę ostatnich raportów w `~/.verum/crashes/`, od najnowszych, z
jednowierszowym podsumowaniem każdego z nich (rodzaj, komunikat, kompilacja,
ostatnia znana faza).

```bash
verum diagnose list                # ostatnie 20
verum diagnose list --limit 50     # poszerz okno
```

### `show` {#show}

Wypisuje pełny raport na standardowe wyjście. Domyślnie wyświetla najnowszy.

```bash
verum diagnose show                                # najnowszy plik .log
verum diagnose show path/to/report.log
verum diagnose show --json                         # postać ustrukturyzowana
verum diagnose show --scrub-paths                  # wersja bezpieczna do udostępnienia
```

### `bundle` {#bundle}

Pakuje ostatnie raporty (zarówno `.log`, jak i `.json`) w pojedyncze archiwum
`.tar.gz` gotowe do dołączenia do zgłoszenia błędu. Plik README wewnątrz
archiwum wyjaśnia, gdzie należy je przesłać.

```bash
verum diagnose bundle                              # ostatnie 5 → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # oczyść ścieżki w każdym pliku archiwum
```

Flaga `--scrub-paths` przepisuje każdy spakowany plik — oryginały w
`~/.verum/crashes` pozostają nienaruszone.

### `submit` {#submit}

Otwiera nowe zgłoszenie w serwisie GitHub poprzez narzędzie CLI `gh`. Ścieżki
są zawsze oczyszczane przed wysłaniem; ścieżka do pliku `.tar.gz` jest
wypisywana, aby użytkownik mógł go dołączyć ręcznie (narzędzie `gh` CLI nie
przyjmuje załączników podczas tworzenia zgłoszenia).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # wypisz wywołanie gh
```

Wymaga wcześniejszego uwierzytelnienia przez `gh auth login`.

### `env` {#env}

Wypisuje migawkę środowiska kompilacji i hosta przechwyconą przez moduł
raportowania w czasie instalacji — przydatne przy diagnozowaniu pytań typu
„którego `verum` właściwie używam” bez konieczności wywoływania awarii.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Usuwa wszystkie raporty z katalogu `~/.verum/crashes/`.

```bash
verum diagnose clean          # prosi o potwierdzenie
verum diagnose clean --yes    # bez interakcji
```

## Profil z informacjami debugowania {#debug-info-profile}

Główny profil `[profile.release]` pozostaje pozbawiony symboli debugowania ze
względu na rozmiar pliku binarnego oraz stabilność w czasie wykonania
(zachowanie DWARF w wersji release ponownie wprowadza wyścig rejestracji
przebiegów LLVM w systemie macOS — zobacz uwagę poniżej). Dedykowany profil
zachowuje tablice wierszy, dzięki czemu ślady stosu w raportach awarii
rozwiązują się do postaci `plik:wiersz`:

```bash
cargo build --profile release-debug-tables --bin verum
```

Tworzy to plik `target/release-debug-tables/verum` wraz z zewnętrznym pakietem
`.dSYM` (macOS) lub `.dwp` (Linux) obok pliku binarnego. Rozmiar głównego pliku
binarnego pozostaje bez zmian; dodatkowe dane znajdują się w pakiecie, z
którego skrzynia `backtrace` korzysta automatycznie podczas rozwiązywania
ramek.

Dostarczaj kompilację `debug-tables` użytkownikom prowadzącym triaż
zgłoszonego błędu; na ścieżkach produkcyjnych zachowaj główną kompilację
`release`. **Nie** włączaj opcji `debug = "line-tables-only"` do profilu
`[profile.release]` — dodatkowe przebiegi emitera DWARF powiększają obszar
leniwej inicjalizacji, który wchodzi w wyścig ze ścieżkami wybudzania wątków
roboczych rayon, przywracając ~70% wskaźnik sygnałów SIGSEGV na etapie
generowania kodu `phase_generate_native`.

## Łączenie własnego uchwytu paniki {#chaining-your-own-panic-hook}

Funkcja `crash.install` podpina się do uchwytu (hooka) ustawionego przed nią.
Jeśli oprócz raportu awarii potrzebujesz własnych metryk paniki, najpierw
zainstaluj własny uchwyt, a następnie wywołaj
`verum_error.crash.install(...)` — moduł raportowania awarii przekaże najpierw
sterowanie do poprzednio zainstalowanego uchwytu, zanim wykona własną pracę.

Sam interfejs CLI Verum domyślnie **nie** instaluje standardowego loggera
`PanicLogger` z `verum_error.panic_handler`. Testy porównawcze wykazały, że
dodatkowy uchwyt zauważalnie destabilizował kompilacje release na ścieżce
wyścigu generowania kodu; ustrukturyzowany raport tworzony przez moduł
raportowania awarii zawiera już wszystko, co zarejestrowałby `PanicLogger`,
a ponadto ślad etapów oraz migawkę środowiska.

## Zastrzeżenia dotyczące bezpieczeństwa sygnałów {#signal-safety-caveats}

Moduł raportowania jest bezpieczny względem sygnałów asynchronicznych
(async-signal-safe) na zasadzie najlepszego starania, a nie w sposób ścisły.
Moduł:

- instaluje się na alternatywnym stosie sygnałów (`sigaltstack`), dzięki czemu
  przepełnienie stosu nadal dociera do procedury obsługi;
- wstępnie tworzy katalog raportów podczas instalacji;
- używa skrzyni `backtrace` do przechwycenia ramek ze ścieżki sygnału (wybór
  pragmatyczny — nie jest ściśle bezpieczny względem sygnałów, ale sprawdza się
  w praktyce w narzędziach deweloperskich);
- ponownie podnosi pierwotny sygnał po zapisaniu raportu, aby jądro nadal mogło
  utworzyć zrzut pamięci (core dump), jeśli zezwala na to `ulimit -c`.

Poważny błąd może pozostawić globalny alokator w stanie zatrutym; w takim
przypadku zapis pliku JSON może się nie powieść i przetrwa jedynie krótki
komunikat na `stderr`. Komunikat ten nadal zawiera identyfikator raportu, dzięki
czemu kolejne uruchomienie może skorelować oba zdarzenia.

## Konfiguracja {#configuration}

Wszystkimi powyższymi aspektami steruje struktura
`verum_error.crash.CrashReporterConfig`:

| Pole | Wartość domyślna | Co kontroluje |
|------|------------------|---------------|
| `app_name` | `"verum"` | Dosłowny ciąg marki używany w pięciu miejscach: nagłówek logu `=== {Titlecased} crash report ===` (pierwsza litera automatycznie zamieniana na wielką), wiersz `Build: {app_name} {ver} (...)` raportu czytelnego dla człowieka, pole `app_name` bloku `environment` w kopercie JSON, prefiks `stderr` `{app_name}: internal compiler error...` oraz wskazówka `` run `{app_name} diagnose bundle` `` wyświetlana po awarii. Narzędzia osadzające mogą to nadpisać, aby zmienić markę we wszystkich miejscach naraz. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Odwzorowane w `EnvSnapshot.verum_version` (nazwa zachowana dla stabilności schematu) i wyświetlane w wierszu Build raportu tekstowego. |
| `build` | `BuildIdentity::default()` | Profil osadzającego pliku wykonywalnego, cel, host kompilacji, wersja kompilatora, rewizja Git, stan zmian i znacznik czasu. Nieokreślone pola przyjmują wartość `not supplied`; CLI przekazuje własną wbudowaną tożsamość. |
| `report_dir` | `None` | Brak ustawienia oznacza `default_report_dir()`: `~/.verum/crashes/`, gdy zmienna `HOME` (lub `USERPROFILE`) jest rozwiązana, oraz `$TMPDIR/verum-crashes` w przeciwnym razie — bezgłowy kontener CI trafia w drugą ścieżkę. Katalog jest tworzony w czasie instalacji, aby procedura obsługi sygnału nie musiała tego robić. |
| `retention` | `50` | Starsze raporty są usuwane rotacyjnie po każdym udanym zapisie — rotator usuwa najpierw najstarsze według czasu modyfikacji (`mtime`). |
| `capture_backtrace` | `true` | Wymusza również `RUST_BACKTRACE=1`, dzięki czemu symbolizer przechwytuje ramki nawet wtedy, gdy użytkownik nie ustawił tej zmiennej środowiskowej. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` na alternatywnym stosie sygnałów poprzez `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Ustaw na `false`, jeśli proces hosta posiada własną procedurę obsługi. |
| `redact_sensitive_env` | `true` | Gdy ma wartość `true`, zmienne środowiskowe pasujące do `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (podciąg bez rozróżniania wielkości liter) są wyświetlane jako `<redacted>`, nawet jeśli przechodzą przez listę dozwolonych. Ustaw na `false` wyłącznie w środowiskach deweloperskich, w których potrzebujesz surowych zmiennych. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Renderowane dosłownie w wierszu „Please file an issue at:” podczas awarii. Narzędzia osadzające wskazują tu swój własny system śledzenia błędów. |

Narzędzia pochodne osadzające kompilator powinny instalować moduł z wartościami
`app_name` + `issue_tracker_url` odpowiednimi dla siebie, tak aby komunikaty
awarii kierowały użytkowników do właściwego systemu zgłaszania błędów. Wartość
`app_name` przepływa przez każdą powierzchnię prezentacji skierowaną do
użytkownika — nagłówek logu, wiersz kompilacji, kopertę JSON, oznaczenie
`stderr`, podpowiedź `diagnose bundle` — więc pojedyncze nadpisanie zmienia
oznaczenie całego modułu raportowania bez dotykania kodu renderującego:

W praktyce narzędzie osadzające konstruuje obiekt `CrashReporterConfig`,
ustawia `app_name` i `issue_tracker_url` na własne identyfikatory, przekazuje
swoją wbudowaną tożsamość `BuildIdentity` przez pole `build` i wywołuje
`verum_error.crash.install(cfg)`. Biblioteka obsługi błędów nie wywodzi
tożsamości aplikacji z własnej kompilacji ani ze zmiennych środowiskowych czasu
wykonania.

Nagłówek zamienia pierwszą literę na wielką, więc `myapp` wyświetla się jako
`Myapp`. Zapisane małymi literami `app_name` jest używane dosłownie w prefiksie
`stderr` oraz we wskazówce `diagnose bundle`, zgodnie z powłokową konwencją nazw
narzędzi pisanych małymi literami.

## Opcje konfiguracji renderowania {#render-configuration-knobs}

Narzędzia osadzające bezpośrednio sterujące `verum_diagnostics::Renderer`
kontrolują kształt wyjścia za pomocą `RenderConfig`. Każde udokumentowane pole
jest respektowane przez konsumenta (brak nieaktywnych zabezpieczeń):

| Pole | Wartość domyślna | Co kontroluje |
|------|------------------|---------------|
| `colors` | `true` | Kody sterujące ANSI wokół poziomu ważności / zakresów (spans). |
| `context_lines` | `2` | Liczba wierszy wyświetlanych powyżej / poniżej każdego oznaczonego wiersza. |
| `show_line_numbers` | `true` | Gdy ma wartość `false`, margines dopełnia przestrzeń spacjami o tej samej szerokości, aby wyrównanie pionowych kresek pozostało spójne dla parserów podrzędnych. |
| `max_line_width` | `120` | Ogranicza renderowanie wiersza źródłowego. Wiersze dłuższe niż limit są wyświetlane z wielokropkiem na końcu (wycinanie zliczające znaki bezpieczne dla UTF-8). Wartość `0` wyłącza skracanie. Ogranicza rozmiar diagnostyki w zadaniach ze zminifikowanym kodem źródłowym. |
| `show_source` | `true` | Główny przełącznik bloku z fragmentem pliku. |
| `show_suggestions` | `true` | Przełącza wstawiane (inline) sugestie poprawek (fix-it). |
| `show_doc_urls` | `true` | Przełącza stopki z adresami URL `verum-lang.org/errors/<code>`. |
| `unicode_output` | `true` | Znaki rysowania ramek i strzałki zamiast zamienników ASCII. |
| `terminal_width` | `80` | Kopia tylko do odczytu dostępna przez `Renderer::terminal_width()`. Sam renderer nie zawija miękko wierszy (terminale robią to same); wartość jest udostępniana, aby zewnętrzne kompozytory (serwery LSP pakujące w JSON-RPC, programy formatujące w CI) mogły sprawdzić skonfigurowane ustawienie. |
| `relative_paths` | `false` | Gdy ma wartość `true`, nagłówek fragmentu pliku usuwa prefiks `CWD` ze ścieżek bezwzględnych. W razie dowolnego błędu (błąd odczytu `CWD`, inny punkt montowania systemu plików, ścieżka nie jest potomkiem `CWD`) wraca do oryginalnej ścieżki. |

## Zobacz także {#see-also}

- **[Dokumentacja → Polecenia CLI — `verum diagnose`](/pl/docs/reference/cli-commands#verum-diagnose)** — pełny spis flag.
- **[Przewodniki → Rozwiązywanie problemów](/pl/docs/guides/troubleshooting)** — typowe recepty na błędy.
- **[Społeczność → Współtworzenie](/pl/docs/community/contributing)** — jak zgłosić błąd kompilatora.
