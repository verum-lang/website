---
sidebar_position: 7
title: Tryb skryptowy
description: "Jednoplikowe skrypty Verum bez kodu szablonowego, z ewaluacją w linii, preludium ładowanym na żądanie, propagacją kodów wyjścia, granularnymi uprawnieniami oraz wykonaniem w interpreterze lub natywnym AOT."
locale: "pl"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/pl/docs/getting-started/script-mode"
---

# Tryb skryptowy {#script-mode}

Skrypty Verum to pojedyncze pliki `.vr` zawierające instrukcje najwyższego poziomu.
Korzystają one z pełnego systemu typów języka, modelu pamięci oraz biblioteki
standardowej bez konieczności używania pliku `verum.toml`, jawnej funkcji
`fn main()` ani powtarzalnego kodu szablonowego `mount`.

Niniejsza strona dokumentuje możliwości trybu skryptowego, sposób pisania
i uruchamiania skryptów Verum oraz kontrakt egzekwowany przez parser, CLI
i środowisko uruchomieniowe.

---

## Szybki start {#quick-start}

Zapisz ten samodzielny plik jako `squares.vr` i uruchom go bezpośrednio za pomocą
`verum run squares.vr` — manifest `Verum.toml` nie jest wymagany:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Postać źródła i backend wykonawczy {#two-execution-roles-three-invocation-modes}

Verum rozróżnia dwie **role**, jakie może pełnić plik źródłowy `.vr`:

- **Aplikacja Verum** deklaruje funkcję `fn main()` i nie posiada nagłówka
  skryptowego. Działa w interpreterze (`verum run file.vr`) lub kompiluje się
  do natywnego pliku binarnego (`verum run --aot file.vr` / `verum build file.vr`).

- **Skrypt Verum** rozpoczyna się od linii shebang `#!` od bajtu 0 (z tolerancją
  dla UTF-8 BOM) lub od wbudowanego bloku metadanych `// /// script` w stylu
  PEP-723. Instrukcje najwyższego poziomu wykonują się w kolejności występowania
  w kodzie źródłowym poprzez syntetyzowany wrapper wejściowy. Skrypt może także
  deklarować `fn main()` bez instrukcji najwyższego poziomu, gdy plik wykonywalny
  z shebangiem preferuje jawną funkcję wejściową.

Backend wykonawczy decyduje, czy ten punkt wejścia działa w interpreterze VBC
(Poziom 0), czy jako skompilowany natywny plik binarny (AOT Poziomu 1):

| Backend | Postać źródła | Wywołanie | Sygnał |
|---|---|---|---|
| **Interpreter** | Aplikacja | `verum run file.vr [-- args…]` | `fn main()` (synchroniczne lub asynchroniczne) |
| **AOT** | Aplikacja | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Interpreter** | Skrypt | `verum file.vr [args…]` *lub* `./file.vr` | shebang `#!` na bajcie 0 |
| **Interpreter** | Skrypt | `verum run [--interp] file.vr [-- args…]` | `#!` lub `// /// script` |
| **AOT** | Skrypt | `verum run --aot file.vr [-- args…]` | `#!` lub `// /// script` |
| **Samodzielny plik binarny** | Skrypt | `verum build file.vr` | `#!` lub `// /// script` |
| **W linii / Stdin** | Skrypt | `verum -e '<code_or_expr>'` / `verum -` | Niejawny tryb skryptowy |
| **Obserwacja (Watch)** | Skrypt | `verum watch file.vr [--aot] [--clear] [-- args…]` | Ponowne uruchomienie po zapisie |

Plik `.vr` bez shebanga nie może korzystać ze skróconego wywołania `verum file.vr`;
takie wywołanie wyświetla bezpośredni komunikat naprawczy:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Twój pierwszy skrypt {#your-first-script}

Zapisz poniższy kod jako `hello.vr` i nadaj mu uprawnienia do wykonywania:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # uruchomienie przez shebang systemu OS
verum hello.vr              # skrócone wywołanie (Poziom 0, buforowany VBC)
verum run --aot hello.vr    # natywny plik binarny (Poziom 1, buforowany AOT z execve)
verum build hello.vr        # samodzielny natywny plik wykonywalny
```

(`-o <FILE>` w poleceniu `verum build` jest zarezerwowane dla emisji końcowych
z `--emit-obj` lub `--emit-asm`; budowanie samodzielnego natywnego pliku
wykonywalnego zapisuje wynik w domyślnej ścieżce wyjściowej wypisywanej przez
`verum build`.)

Skompilowany kod bajtowy jest buforowany w `~/.verum/script-cache/` (kompresja
LZ4 z automatycznym usuwaniem najdawniej używanych wpisów — LRU), a skompilowane
natywne pliki binarne w `~/.verum/script-aot-cache/`. Obie pamięci podręczne
obliczają skrót na podstawie kodu źródłowego punktu wejścia, tożsamości kompilatora,
flag wykonania, polityki uprawnień, cech języka, skrótu osadzonej biblioteki
standardowej oraz każdej przechodniej zależności lokalnej.

---

## Ewaluacja w linii i standardowe wejście {#inline-eval-and-stdin}

W przypadku szybkich jednolinijkowców i potoków powłoki przekaż kod bezpośrednio
za pomocą `-e` / `--eval` lub prześlij źródło potokiem przez `-`:

```bash
verum -e '21 * 2'                        # czyste wyrażenia wypisują wynik automatycznie: 42
verum -e 'let x = 21; print(x * 2)'      # skrypty wieloinstrukcyjne wykonują się dosłownie
echo 'print(f"sum={6 * 7}");' | verum -  # odczyt skryptu ze standardowego wejścia
```

Wywołania w linii `-e` oraz `-` wykonują się w pamięci bez tworzenia plików
tymczasowych i bez zaśmiecania dyskowej pamięci podręcznej skryptów, zgłaszając
dokładne numery linii liczone od 1 pod nazwą `<eval>` lub `<stdin>`, niezależnie
od tego, czy bieżący katalog roboczy zawiera plik `verum.toml`.

---

## Bezszablonowe preludium skryptowe ładowane na żądanie {#script-prelude}

Skrypty nie wymagają deklaracji `mount` w codziennych zadaniach skryptowych.
Gdy skrypt odwołuje się do któregokolwiek z poniższych niezwiązanych identyfikatorów,
kompilator automatycznie wstrzykuje wyłącznie dokładnie te selektywne deklaracje
`mount`, które są używane — z zerowym narzutem dla nieużywanych modułów i bez
zaśmiecania bibliotecznego `core.prelude`:

- **Proces i środowisko**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Pliki i ścieżki**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Dane, tekst i powłoka**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Czas i HTTP**: `Duration`, `Instant`, `Http1Client`

Deklaracje użytkownika, jawne instrukcje `mount` oraz wiązania `let` na najwyższym
poziomie zawsze mają pierwszeństwo i czysto przesłaniają nazwy z preludium.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Instrukcje najwyższego poziomu, propagacja `?` i literały `sh#` {#top-level-statements}

W trybie skryptowym instrukcje i deklaracje mieszają się swobodnie w kolejności
zapisu w źródle:

```verum
#!/usr/bin/env verum

// 1. Wiązania let i propagacja błędów `?` na najwyższym poziomie (Result lub Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Literały poleceń powłoki z automatycznym uciekaniem znaków POSIX dla ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. Instrukcje defer / errdefer oraz bloki unsafe na najwyższym poziomie.
defer print("(cleanup ran)");

// 4. Deklaracje funkcji pomocniczych obok instrukcji.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **Operator `?` na najwyższym poziomie**: Działa w skryptach zarówno dla
  `Result<T, E>`, jak i `Maybe<T>` bez deklarowania typu zwracanego. W przypadku
  `Err(e)` lub `None` zarówno Poziom 0, jak i AOT Poziomu 1 wypisują treść błędu
  na `stderr` i kończą proces niezerowym statusem wyjścia.
- **Zakresowe wykrywanie `await`**: Skrypt staje się asynchroniczny wyłącznie
  wtedy, gdy `await` pojawia się na najwyższym poziomie. `await` zagnieżdżone
  wewnątrz bloku `async { ... }`, domknięcia lub deklaracji `async fn` nie
  wymusza asynchroniczności całego skryptu.
- **Literały powłoki (`sh#"..."`)**: Każda interpolacja `${expr}` jest
  automatycznie eskejpowana pod kątem powłoki za pomocą `Escaper.posix` przed
  zbudowaniem `ShellCommand`. Używaj `$unsafe{expr}` tylko wtedy, gdy świadomie
  wplatasz zaufaną składnię powłoki.

---

## Kody wyjścia {#exit-codes}

Wartość końcowa skryptu steruje kodem wyjścia procesu identycznie na Poziomie 0
i w AOT Poziomu 1:

### Reguła 1 — końcowa wartość `Int` staje się kodem wyjścia {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### Reguła 2 — końcowa wartość `Bool` podąża za konwencją uniksową {#rule-2-tail-bool-follows-unix-convention}

`true` zwraca kod `0` (sukces); `false` zwraca kod `1` (błąd):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Reguła 3 — wszystko inne zwraca kod wyjścia `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text` oraz wartości strukturalne kończą działanie
z kodem `0`, o ile skrypt nie wywoła paniki, nie spropaguje błędu przez `?`
ani nie wywoła `exit(code)`.

---

## Metadane wbudowane (`// /// script`) i `[profile]` {#frontmatter}

Skrypty mogą osadzać metadane TOML wewnątrz komentarzy liniowych `// /// script` …
`// ///` bezpośrednio po opcjonalnym shebangu (lub na początku pliku bez shebanga):

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Rozpoznawane pola:

- `verum`: Minimalna wymagana wersja zestawu narzędzi Verum (specyfikacja semver,
  sprawdzana przed wykonaniem).
- `dependencies`: Zależności cog wstawiane w linii w formie krótkiej (`"json@1"`)
  lub pełnych tabel (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`).
  Lokalne zależności `path` są także automatycznie rozwiązywane przez `verum lsp`
  na potrzeby podpowiedzi po najechaniu kursorem, autouzupełniania, diagnostyki
  i przechodzenia do definicji.
- `permissions`: Granularne nadania uprawnień egzekwowane przez środowisko uruchomieniowe.
- `edition`: Ciąg określający edycję języka (informacyjny).
- `[profile]`: Domyślne ustawienia wykonania dla danego skryptu (`tier = 0 | 1`,
  `opt-level = 0..=3`, `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`).
  Ustawienie `tier = 1` automatycznie wybiera buforowane wykonanie AOT Poziomu 1
  bez potrzeby przekazywania flagi `--aot`.
- `[run]`: Domyślne ustawienia czasu wykonania, w tym `default-permissions = [...]`,
  łączone z `permissions` oraz flagami `--allow` wiersza poleceń.

---

## Tryb obserwacji (`watch`) {#watch-mode}

Użyj polecenia `verum watch`, aby automatycznie uruchamiać ponownie samodzielny
skrypt po każdej zmianie w jego pliku lub sąsiednich plikach `.vr`:

```bash
verum watch deploy.vr --clear               # interpreter Poziomu 0
verum watch bench.vr --aot -- --iterations 5 # AOT Poziomu 1 z przekazanymi argumentami
```

---

## Dlaczego skrypty w języku weryfikowanym {#why-scripts-in-a-verified-language}

Skrypty Verum dziedziczą te same gwarancje co kompilowane aplikacje:

- **Typy uściślające**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  jest sprawdzane zanim skrypt wykona jakiekolwiek operacje wejścia/wyjścia.
- **Bezpieczeństwo pamięci**: Trójpoziomowy model CBGR (**referencje generacyjne
  oparte na uprawnieniach**) chroni domyślne referencje `&T` z budżetem sprawdzenia
  `< 15 ns`, podczas gdy `&checked T` jest statycznie dowodzone jako bezpieczne
  przy narzucie `0 ns`.
- **Własności obliczeniowe i jawne konteksty**: Własności czasu kompilacji
  (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) oraz jawne konteksty zależności
  `using [...]` działają identycznie w skryptach i plikach binarnych.
- **Pełna biblioteka standardowa**: JSON, TOML, HTTP, SQLite, wyrażenia regularne,
  glob, DSL powłoki oraz żłobki (nurseries) współbieżności strukturalnej są
  dostępne od ręki.
- **Ten sam weryfikator formalny**: Dodaj `@verify(formal)` do funkcji wewnątrz
  skryptu, a ten sam potok weryfikacji, który audytuje bibliotekę, zweryfikuje
  kontrakty skryptu.

---

## Izolacja skryptów za pomocą uprawnień {#sandboxing-scripts-with-permissions}

CLI egzekwuje jawne nadania uprawnień na bramkach czasu wykonania i w kodzie
natywnym. Źródło bez pola `permissions` w metadanych i bez flag uprawnień w CLI
zachowuje nieograniczone wykonanie. Jawne `permissions = []`,
`default-permissions = []` lub `--deny-all` instaluje politykę całkowitej odmowy
z zerową liczbą nadań.

### Deklarowanie nadań {#declaring-grants}

Każde nadanie składa się z **rodzaju** (kind) oraz opcjonalnej, rozdzielanej
przecinkami **listy celów**:

| Rodzaj | Znaczenie | Możliwość wskazania celu |
|---|---|---|
| `fs:read` | Odczyt plików i metadanych | Tak (`fs:read=./data`) — prefiks ścieżki z leksykalną normalizacją `..` |
| `fs:write` | Zapis, tworzenie, zmiana nazwy lub usuwanie plików | Tak (`fs:write=./out`) — oddzielone od `fs:read` |
| `net` | Połączenia wychodzące i nasłuchiwanie TCP/UDP/HTTP | Tak (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Odczyt, wyliczanie (`env.vars()`) i modyfikacja zmiennych środowiskowych | Tak (`env=PATH,APP_MODE`) |
| `run` | Uruchamianie podprocesów i poleceń powłoki | Tak (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Surowe granice FFI / wywołań systemowych | Tak (nazwa symbolu) |
| `time` | Uprzywilejowana modyfikacja zegara | Nie (tylko całościowo) |
| `random` | Zasilanie CSPRNG hosta | Nie (tylko całościowo) |

Nadania systemu plików wymuszają ścisłe rozdzielenie odczytu i zapisu oraz
leksykalną normalizację ścieżek: przyznanie `fs:read=./data` zezwala na odczyt
`./data/file.txt`, odmawia zapisu `./data/file.txt` i blokuje próby wyjścia poza
katalog takie jak `./data/../secret.txt`. Nadania środowiskowe filtrują wyliczenie
`env.vars()` oraz kontrolują zarówno odczyty (`var`, `var_opt`), jak i modyfikacje
(`set_var`, `remove_var`).

### Nadpisania z wiersza poleceń {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # dodaj nadanie prefiksu tylko do odczytu
verum run --allow=env=APP_MODE script.vr      # przyznaj pojedynczy klucz środowiskowy
verum run --deny-all script.vr                # odmów każdego nadania
verum run --allow-all script.vr               # przyznaj każdy zakres
verum script.vr                               # użyj polityki z metadanych
```

Flagi `--allow` w CLI rozszerzają nadania z metadanych. `--deny-all` oraz
`--allow-all` to wzajemnie wykluczające się nadpisania. Tryb uprawnień i nadania
są włączane do kluczy pamięci podręcznej zarówno VBC, jak i AOT, dzięki czemu
uruchomienie z ograniczeniami nigdy nie użyje ponownie wpisu z pamięci podręcznej
utworzonego bez ograniczeń.

### Egzekwowanie: ten sam model polityk na wszystkich poziomach {#enforcement-same-policy-model-across-tiers}

* **Interpreter (Poziom 0)**: `PermissionRouter` sprawdza zarówno polityki
  kluczowane skrótem (`PermissionAssert` / surowe wywołania systemowe), jak i
  strukturalne cele tekstowe (`check_target`) za pamięcią podręczną gorącej
  ścieżki `(scope, target_id)`. Zablokowane operacje systemu plików, sieci
  i powłoki zwracają typowane błędy `PermissionDenied`; zablokowane operacje
  środowiskowe lub surowe wywołania systemowe wywołują panikę odmowy uprawnień.

* **AOT (Poziom 1)**: Rozwiązana polityka jest wkompilowywana w natywny plik
  binarny na etapie kompilacji. Miejsca `PermissionAssert`, na które zezwolono
  bezwarunkowo, są całkowicie usuwane; miejsca zabronione obniżane są do
  bezwarunkowego przerwania z błędem; konkretne nadania celowe obniżane są do
  kompaktowych sprawdzeń identyfikatora celu.

### Granice egzekwowania {#enforcement-limits}

Uprawnienia skryptów są warstwą zdolności (capability layer) na poziomie
środowiska uruchomieniowego języka, a nie kontenerem systemu operacyjnego ani
piaskownicą jądra. Niesklasyfikowane surowe symbole FFI spoza tabeli granic
środowiska uruchomieniowego omijają bramkę FFI, a zakresy `Memory` oraz
`Cryptography` pozostają domyślnie otwarte. Ścieżki wykonania wbudowanego
`Engine`, skompilowanej `Session` oraz zagnieżdżonego `World` zarządzają
dziedziczeniem zdolności niezależnie. W przypadku niezaufanego kodu należy
łączyć uprawnienia skryptów Verum z izolacją na poziomie systemu operacyjnego
(kontenery, seccomp lub profile sandbox systemu macOS).

### Kontrakt formatu binarnego {#wire-format-contract}

Interpreter i backend natywny współdzielą stabilne mapowanie bajtowych znaczników
dla `PermissionAssert`:

| Bajt | Zakres |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Nieznane bajty (`>= 11`) zawężają się do `Syscall`, dzięki czemu uszkodzone
miejsca wywołań zawodzą w sposób bezpieczny (fail-closed) pod silniejszą kontrolą.

---

## Kontrakt {#the-contract}

1. **Jawny sygnał skryptu**: Parsowanie skryptu aktywuje shebang `#!` na bajcie 0
   (z tolerancją BOM), wbudowany blok metadanych `// /// script` albo jawny
   tryb w linii / stdin (`verum -e` / `verum -`).
2. **Czyste oddzielenie od aplikacji**: Moduły biblioteczne i aplikacyjne bez
   nagłówka skryptowego pozostają nienaruszone, z zerowym narzutem wrappera.
3. **Zgodność poziomów (Tier parity)**: Interpreter (Poziom 0) oraz natywny AOT
   (Poziom 1) zachowują pełną zgodność w zakresie rozwiązywania punktu wejścia,
   kodów wyjścia, obsługi błędów `?` na najwyższym poziomie, eskejpowania `sh#`
   oraz unieważniania pamięci podręcznej.
