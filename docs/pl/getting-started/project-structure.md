---
sidebar_position: 6
title: Struktura projektu
description: "Anatomia projektu Verum — pliki, moduły, widoczność i przestrzenie robocze."
locale: "pl"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/pl/docs/getting-started/project-structure"
---

# Struktura projektu {#project-structure}

Projekt w Verum nosi nazwę **cog**. Na tej stronie omówiono układ plików,
manifest, system modułów oraz sposób, w jaki wszystkie te elementy ze sobą
współpracują.

## Anatomia coga {#anatomy-of-a-cog}

Po uruchomieniu `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # manifest pakietu (akceptuje również Verum.toml)
├── README.md             # wygenerowany automatycznie
├── .gitignore            # wygenerowany automatycznie
├── src/
│   └── main.vr           # punkt wejścia
├── tests/
│   └── main_test.vr      # testy integracyjne
├── benches/              # wbudowane benchmarki (verum bench)
└── examples/             # wykonywalne przykłady
```

W miarę rozrostu projektu organizujesz `src/` w moduły — pliki `.vr` oraz
katalogi z `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # opcjonalny punkt główny biblioteki
├── config.vr             # moduł: my_project.config
├── handlers/             # moduł katalogowy: my_project.handlers
│   ├── mod.vr            #   punkt główny modułu
│   ├── user.vr           #   podmoduł: my_project.handlers.user
│   └── order.vr          #   podmoduł: my_project.handlers.order
└── protocols.vr          # moduł: my_project.protocols
```

Opcjonalne poddrzewa na poziomie projektu wykrywane przez system budowania:

| Katalog | Przeznaczenie |
|---------|---------------|
| `tests/` | Testy integracyjne — jeden plik na plik binarny |
| `benches/` | Wbudowane benchmarki statystyczne uruchamiane przez `verum bench` |
| `examples/` | Wykonywalne przykłady uruchamiane przez `verum run examples/<nazwa>.vr` |
| `proofs/` | Opcjonalny katalog dla certyfikatów twierdzeń (`verum elaborate-proof` domyślnie używa `<katalog-źródłowy>/elaborated/*.vproof`; można nadpisać przez `--output-dir`; ogólny eksport dowodów projektów zewnętrznych jest niedostępny) |
| `target/` | Artefakty budowania (ignorowane przez git): `debug/`, `release/`, `doc/` oraz `target/.verum_cache/closure-hashes/`, gdy używane jest `--closure-cache`. Domyślna pamięć podręczna weryfikacji znajduje się w `.verum/verify-cache` (konfigurowalna przez `[verify].cache_dir`). |
| `verum.lock` | Plik blokady zależności (rozpoznawany również jako `Verum.lock`) |

Wymagane są tylko trzy elementy: `verum.toml`, `src/` oraz albo `main.vr`,
albo `lib.vr` wewnątrz `src/`.

## `verum.toml` — manifest {#verum-toml-the-manifest}

Manifest opisuje tożsamość i zależności coga. Narzędzie CLI sprawdza najpierw
`Verum.toml`, a następnie przechodzi do `verum.toml` (który `verum new`
obecnie generuje). Zachowuj jeden manifest na projekt.

:::info{title="Biblioteka standardowa core a zależności zewnętrzne"}
`core` (biblioteka standardowa języka Verum) jest wstępnie skompilowana i dołączona do zestawu narzędzi `verum` — możesz używać `mount core.*` bez pobierania zewnętrznych pakietów. Szablony takie jak `verum new` mogą wciąż zapisywać `stdlib = "0.1"` w `[dependencies]` jako znacznik kompatybilności, natomiast zewnętrzne cogi są rozwiązywane przez wersje z rejestru, lokalne wpisy `path` lub współrzędne `git`.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` oraz `windows_subsystem` są aktywne podczas generowania kodu;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units` oraz `panic`
# są przyszłościowe (aktywne kontrolki: [llvm].target_triple / --target,
# [profile.*] oraz [linker].lto).
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = liczba CPU
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Powyższy przykład odzwierciedla reprezentatywny plik `verum.toml` po wywołaniu
`verum new --profile application`, skrócony dla czytelności. Pełny schemat
obejmuje dodatkowe sekcje dla `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` oraz `[verify.modules]`.

`[verify].default_strategy` akceptuje dziewięć wartości: `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified` oraz
`synthesize` (każda inna wartość powoduje błąd walidacji manifestu).
`[profile.*].verification` akceptuje `none`, te same dziewięć strategii oraz
pisane małymi literami bez znaków podkreślenia warianty `complexitytyped`,
`coherentstatic`, `coherentruntime` i `coherent` (nie istnieje poziom profilu
`assume`). Wszystkie trzynaście strategii — w tym zapis ze znakami podkreślenia
`complexity_typed`, `coherent_static`, `coherent_runtime` i `coherent` — oraz
śledzona audytowo klauzula ucieczki `assume` są dostępne w atrybutach
źródłowych `@verify(...)` / `@assume(...)`. (W przypadku polityki CBGR
`[runtime].cbgr_mode` akceptuje `managed`, `checked`, `mixed` lub `unsafe`,
natomiast `[profile.*].cbgr_checks` akceptuje `all`, `optimized`, `proven`
lub `audit-points`.) Opis działania każdej strategii znajduje się w rozdziale
[stopniowa weryfikacja](/pl/docs/verification/gradual-verification).

Pełny schemat i każde konfigurowalne pole przedstawiono w
[reference/verum-toml](/pl/docs/reference/verum-toml).

### Profile {#profiles}

Pole `[language].profile` wybiera domyślne możliwości języka oraz ustawienia
weryfikacji dla projektu:

| Profil | Bloki `unsafe` | Domyślna weryfikacja (`dev` / `release`) | Typowe zastosowanie |
|--------|----------------|------------------------------------------|---------------------|
| `application` (domyślny) | Niedozwolone | `runtime` / `runtime` | Usługi, CLI, webowe API (domyślnie bezpieczne). |
| `systems` | Dozwolone | `runtime` / `runtime` | Alokatory, sterowniki, FFI, kod OS i niskopoziomowy. |
| `research` | Niedozwolone | `formal` / `certified` | Typy zależne, dowody formalne, praca intensywnie korzystająca z SMT. |

Dowolne pojedyncze ustawienie można nadpisać w sekcjach `[verify]`, `[safety]`,
`[llvm]`, `[linker]` lub `[profile.*]`.

## System modułów {#the-module-system}

### Pliki modułów {#module-files}

Nazwa coga w manifeście określa pierwszą część każdej ścieżki modułu.
Dla coga o nazwie `my-project` kompilator rejestruje `src/main.vr` jako
`my_project.main`, a `src/model.vr` jako `my_project.model`. Zmiana nazwy
katalogu roboczego pozostawia obie ścieżki nienaruszone. Zagnieżdżony plik
dodaje segment dla każdego katalogu. Przykładowo, `src/handlers/mod.vr` jest
właścicielem ścieżki `my_project.handlers`.

Zagnieżdżony cog ma własne drzewo źródeł. Podczas budowania lub uruchamiania
projektu kompilator zaczyna od rozstrzygniętego pliku wejściowego i przestaje
zbierać sąsiednie moduły, gdy natrafi na katalog posiadający własny plik
`verum.toml` lub `Verum.toml`. Możesz przechowywać tam drugi projekt bez
dodawania jego funkcji ani jego `main` do coga nadrzędnego.

### Montowanie modułów {#mounting-modules}

Zacznij od takiego manifestu w pustym katalogu.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

W pliku `src/model.vr` udostępnij innym modułom w tym cogu wartość odczytu.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

W pliku `src/main.vr` zamontuj funkcję. Typ zmiennej `reading` wynika z jej
sygnatury zwracanej, więc wywołujący może używać pola bez osobnego montowania
`Reading`.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

W katalogu zawierającym manifest uruchom `verum check`, a następnie
`verum run --tier interpret`. Program wypisze `42`. Usuń `public(cog)`
z deklaracji pola i sprawdź ponownie. Kompilator zgłosi `E202` w miejscu
dostępu do pola, ponieważ `value` jest teraz prywatne dla `my_project.model`.

### Ścieżki {#paths}

| Korzeń | Znaczenie |
|--------|-----------|
| `cog` | Główny moduł bieżącego coga |
| `self` | Bieżący moduł |
| `super` | Moduł nadrzędny |

:::note{title="crate obecnie również się parsuje"}
`crate` jest tokenizowane do tego samego tokenu co `cog`, więc formy
`crate.types.User` oraz `public(crate)` są akceptowane. Kanoniczną nazwą
jest `cog`: tak nazywa się jednostka, tak wypisuje ją diagnostyka i tak
określa to gramatyka. Pisz `cog`.
:::

### Widoczność {#visibility}

Widoczność należy do każdej deklaracji. `public` jest słowem kanonicznym
(`pub` jest akceptowane jako synonim); deklaracja bez modyfikatora jest prywatna.

Kontroler dostępu do modułów stosuje następujące reguły, gdy element do niego
trafia:

| Modyfikator | Dostępny z |
|-------------|------------|
| `public` | Dowolnego modułu. |
| `public(cog)` | Modułów w tym samym cogu. |
| `public(super)` | Wyłącznie bezpośredniego modułu nadrzędnego. |
| `public(in net)` | Nazwanego modułu oraz jego poddrzewa. |
| `private` lub brak modyfikatora | Wyłącznie modułu definiującego. |
| `internal` lub `protected` | W obecnym kontrolerze wyłącznie modułu definiującego. |

`internal` różni się od `public(cog)`. `protected` nie przyznaje dostępu
typom implementującym ani podmodułom w ramach tej kontroli. Ekstrakcja eksportów
ze źródeł może odrzucać ograniczone deklaracje przed sprawdzeniem ich zakresu;
ładowanie projektów oraz dostęp kwalifikowany również mają ograniczenia. Zobacz
[Moduły → widoczność](/pl/docs/language/modules#visibility), zanim oprzesz
granicę importów na którymś z tych modyfikatorów.

## Punkty wejścia {#entry-points}

Gdy przekazujesz plik źródłowy do `verum run --tier interpret`, interpreter
szuka funkcji `main` w module tego pliku. Plik sąsiedni może dostarczać
deklaracje dla programu bez przejmowania roli jego punktu wejścia. Dla
zwykłego modułu bez `main` polecenie zgłasza błąd. Skrypty wykonywalne mogą
nadal korzystać z instrukcji najwyższego poziomu.

- **Aplikacje binarne** (`verum new my-app`, domyślne `--template binary`):
  kompilują `src/main.vr` do pliku wykonywalnego. Punktem wejścia jest
  `fn main()`, które może być `async`.
- **Biblioteki** (`verum new my-lib --lib` lub `--template library`):
  kompilują `src/lib.vr` do wielokrotnego użycia coga.
- **Oba warianty**: cog może zawierać jednocześnie `src/main.vr` oraz `src/lib.vr`.
- **Profil języka** (`[language].profile`: `application`, `systems` lub
  `research`) jest niezależny od układu binarnego lub bibliotecznego.

Minimalny plik `main.vr`:

```verum
fn main() {
    print("Hello, World!");
}
```

Minimalny plik `lib.vr`:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Testy {#tests}

Testy znajdują się w katalogu `tests/`. Trzy style, wszystkie wykrywane
automatycznie:

```verum
// tests/arith.vr

// Zwykły test jednostkowy — przechodzi wtedy i tylko wtedy, gdy nie ma paniki.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Test oparty na własnościach — harness generuje domyślnie 256 losowych
// wejść List<Int> i zawęża każdą porażkę do minimalnego kontrprzykładu.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Parametryzowany test tabelaryczny — rozwija się do add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Każdy plik jest kompilowany jako osobny program najwyższego poziomu; testy
współdzielą zależności projektu, ale uruchamiają się niezależnie. Plik
zawierający `fn main()` bez atrybutów jest traktowany jako jeden test całego
pliku (kod wyjścia 0 oznacza zaliczenie).

Pełny przewodnik znajduje się w **[Narzędzia → Testowanie](/pl/docs/tooling/testing)**,
a szczegółowe omówienie mechanizmu `@property` w
**[Narzędzia → Testowanie własnościowe](/pl/docs/tooling/property-testing)**.

Uruchamianie testów:

```bash
verum test
verum test --filter "addition"             # dopasowanie podciągu po nazwie
verum test --interp                        # Interpreter Poziomu 0 (--tier interpret)
verum test --aot                           # Natywny AOT Poziomu 1 (--tier aot, domyślnie)
```

## Benchmarki {#benchmarks}

Verum zawiera wbudowany statystyczny mechanizm benchmarków (`verum bench`)
z budżetami rozgrzewki, próbkowaniem adaptacyjnym, raportowaniem wartości
odstających i zapisywanymi punktami odniesienia. Benchmarki znajdują się w
katalogu `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` wykrywa bezargumentowe funkcje `@bench` i mierzy ich czas
bezpośrednio (w tym samym procesie na Poziomie 0 z `--interp` lub domyślnie
poprzez zsyntetyzowany plik binarny sterownika na Poziomie 1 AOT).

Uruchomienie:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Wewnątrzprocesowy Poziom 0 (--tier interpret)
```

## Przykłady {#examples}

Uruchamialne przykłady znajdują się w katalogu `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Każdy przykład jest pełnym programem Verum (ma własną funkcję `fn main`).

## Przestrzenie robocze {#workspaces}

Przestrzenie robocze obejmujące wiele cogów współdzielą plik blokady oraz
katalog docelowy budowania:

```
my-workspace/
├── verum.toml                 # katalog główny przestrzeni roboczej
├── verum.lock                 # współdzielona blokada (rozpoznawana również jako Verum.lock)
├── target/                    # współdzielony cel budowania
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Manifest przestrzeni roboczej:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Poszczególne manifesty składowe odwołują się do lokalnych sąsiednich cogów
przez `path` i jawnie deklarują wersje zewnętrzne:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Semantykę budowania przestrzeni roboczej opisano w
[tooling/build-system](/pl/docs/tooling/build-system), a publikowanie w
[tooling/cog-packages](/pl/docs/tooling/cog-packages).

## Praca w czasie kompilacji — brak skryptu budowania {#compile-time-work-there-is-no-build-script}

Verum **nie ma pliku `build.vr`**, a oba zadania wykonywane zazwyczaj przez
skrypt budowania są obsługiwane bezpośrednio w zwykłym kodzie źródłowym.
Jest to celowa różnica względem Cargo: skrypt budowania to drugi program,
w drugim języku konwencji, którego wyniku kontroler typów nie widzi. Oba
poniższe zamienniki są sprawdzane przez ten sam kompilator, który sprawdza
resztę coga.

**Konsolidacja natywnej biblioteki** jest deklaratywna — `@ffi` wskazuje nazwę
biblioteki, `extern` deklaruje jej symbole, a wiersz poleceń konsolidatora
wynika z tego, czego moduł faktycznie używa:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Odczyt zasobu w czasie kompilacji** realizuje funkcja `meta`. Działa ona
podczas kompilacji z kontekstem `BuildAssets`, który jest tylko do odczytu —
`load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`,
`asset_dirs` — i raportuje błędy przez `CompileDiag`, dzięki czemu brakujący
zasób powoduje błąd kompilacji w konkretnym miejscu kodu zamiast komunikatu
na stderr:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`BuildAssets` nie potrafi zapisywać ani czytać poza granicami projektu:
ścieżki zawierające `..` są odrzucane. Funkcja `meta`, która musi wyemitować
kod, zwraca `TokenStream` — zobacz [meta/overview](/pl/docs/language/meta/overview).

## Katalog `target/` {#the-target-directory}

`target/` przechowuje wszystkie artefakty budowania. Układ:

```
target/
├── debug/                      # wynik `verum build`
│   ├── my-project              # skompilowany plik binarny (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # pliki obiektowe dla poszczególnych cogów
├── release/                    # wynik `verum build --release`
├── cog-vbca/                   # archiwa `verum cog precompile` (`.vbca`)
├── doc/                        # wynik `verum doc` (dokumentacja HTML)
└── .verum_cache/
    └── closure-hashes/         # przyrostowa pamięć podręczna `verum verify --closure-cache`
```

Katalog `target/` można bezpiecznie usunąć; odtworzy się od zera. Domyślna
pamięć podręczna weryfikacji na dysku znajduje się poza `target/` w
`.verum/verify-cache` (konfigurowalna przez `[verify].cache_dir`) — jej
zachowanie przyspiesza kolejne weryfikacje.

## Wzorce ignorowania {#ignore-patterns}

Minimalny plik `.gitignore`:

```
target/
verum.lock              # aplikacje: zatwierdzaj  |  biblioteki: nie zatwierdzaj
```

Zatwierdzaj `verum.lock` (lub `Verum.lock`) w aplikacjach, aby zachować
powtarzalność budowania; pomijaj go w bibliotekach, aby odbiorcy sami
rozstrzygali wersje swoich zależności. CLI sprawdza najpierw `Verum.lock`,
a następnie przechodzi do `verum.lock`.

## Minimalny plik `verum.toml` {#verum-toml-minimum}

Minimalny manifest projektu deklaruje tożsamość coga oraz profil języka:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Brak `src/main.vr`? `verum new hello` generuje oba pliki.

## Następne kroki {#next}

- **[Hello, World](/pl/docs/getting-started/hello-world)** — zbuduj działający
  program.
- **[Przewodnik po języku](/pl/docs/getting-started/tour)** — przejdź przez
  funkcje języka w 10 minut.
- **[tooling/build-system](/pl/docs/tooling/build-system)** — jak działa
  `verum build`, profile i cele.
- **[tooling/cog-packages](/pl/docs/tooling/cog-packages)** — publikowanie
  i używanie cogów.
- **[reference/verum-toml](/pl/docs/reference/verum-toml)** — każde pole
  manifestu.
- **[language/modules](/pl/docs/language/modules)** — pełny opis modułów
  i widoczności.
