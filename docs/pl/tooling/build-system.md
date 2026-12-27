---
sidebar_position: 2
title: System budowania
description: "Dokumentacja Verum: System budowania."
locale: "pl"
canonicalId: "tooling/build-system"
canonicalSha256: "f5e0b6fc763e98c9"
slug: "/pl/docs/tooling/build-system"
---

# System budowania {#build-system}

`verum build` uruchamia pełny potok kompilacji (zob.
[architektura](/pl/docs/architecture/compilation-pipeline)) z wykonaniem przyrostowym
i równoległym.

## Szybki start {#quick-start}

Zweryfikuj minimalny samodzielny moduł ze stałymi czasu kompilacji (`const`)
oraz metadanymi źródła (`@file()`) za pomocą `verum run --interp` lub
`verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Profile {#profiles}

Trzy wbudowane profile:

- **`dev`** (domyślny) — szybka kompilacja, informacje debugowania, włączony CBGR, `@verify(runtime)`.
- **`release`** — LLVM `-O3`, LTO, agresywna promocja CBGR (`cbgr_checks = "optimized"`).
- **`bench`** — optymalizacje wydaniowe z zachowanymi symbolami debugowania do profilowania.

### Porównanie profili {#profile-comparison}

| Profil | Wywołanie | Optymalizacje | Informacje debugowania | Domyślne CBGR i weryfikacja |
|---|---|---|---|---|
| `dev` | `verum build` | Szybka kompilacja (`opt_level = 0`) | Włączone | Pełne sprawdzenia CBGR, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` + LTO | Wyłączone | CBGR promowane przez analizę ucieczki (`optimized`) |
| `bench` | `verum bench` | `-O3` | Włączone (dla profilerów) | Optymalizacje wydaniowe z tablicami symboli |

Pełny schemat manifestu (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`) znajdziesz w **[dokumentacji `verum.toml`](/pl/docs/reference/verum-toml)**.

Konfiguracja w pliku `verum.toml` (pola `[profile.<name>]` z `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
lto           = true           # true | false
codegen_units = 1              # mniej = lepsza optymalizacja, wolniejsza kompilacja
debug         = false
incremental   = false          # wymuś czyste budowanie po każdej zmianie
cbgr_checks   = "optimized"    # all | optimized | proven | audit-points

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

## Kompilacja przyrostowa {#incremental-compilation}

Odciski palców (fingerprints) na poziomie funkcji oparte na skrótach kodu źródłowego + zależności. Edycja
pliku `src/lib.vr` unieważnia wyłącznie faktycznie zmienione funkcje oraz
ich przechodnich odbiorców. Dane są przechowywane w `target/.verum-cache/`.

Typowe ponowne budowanie po jednolinijkowej zmianie: ~200 ms dla projektu o rozmiarze 50 K-LOC.

## Równoległość {#parallelism}

- **Wnioskowanie (inference)**: równoległe na poziomie modułów przez `rayon`.
- **Optymalizacja MIR**: równoległa na poziomie funkcji.
- **Generowanie kodu (codegen)**: równoległe na poziomie jednostek translacji, konfigurowalne przez
  `codegen-units`.
- **Weryfikacja SMT**: równoległa na poziomie zobowiązań, współdzielona pamięć podręczna.

`verum build -j 16` ustawia poziom równoległości jawnie.

## Kompilacja skrośna {#cross-compilation}

`--target <triple>` wybiera platformę docelową dla generatora kodu i ma pierwszeństwo przed `[llvm].target_triple` w `Verum.toml`. Samo ustawienie `[linker].target` nie zmienia platformy docelowej generatora kodu. Domyślnie używana jest platforma hosta. Do utworzenia pliku wykonywalnego potrzebny jest też odpowiedni linker. Aby zbadać kod lub użyć linkera producenta płytki, zakończ kompilację przed konsolidacją.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Aby zbudować statyczny obraz firmware w formacie ELF poleceniem `verum build --target thumbv7em-none-eabi`, podaj oba pliki płytki w `Verum.toml`. Ścieżki względne są rozwiązywane względem katalogu manifestu.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` określa mapę pamięci. Relokowalny obiekt `startup.o` musi odpowiadać platformie docelowej, eksportować procedurę resetu i odwoływać się do `verum_main` z sekcji wykonywalnej. Podaj nazwę procedury w `entry_point` lub użyj `ENTRY(Reset_Handler)` w skrypcie. W trybie Thumb bit 0 adresu wejścia musi mieć wartość 1.

Użyj wbudowanego linkera ELF LLD i usuń zmienną środowiskową `VERUM_USE_SYSTEM_LINKER`. Pomiń biblioteki, ścieżki wyszukiwania, eksport symboli, `extra_flags`, LTO podczas konsolidacji i `--strip`. Konsolidacja sprawdza strukturę ELF. Rozruch i inicjalizację pamięci przetestuj na płytce.

[Instalacja → Kompilacja skrośna programów Verum](/pl/docs/getting-started/installation#cross-compiling-verum-programs)

## Skrypty budowania — nie istnieją i jest to zamierzone {#build-scripts-there-are-none-on-purpose}

Verum nie ma pliku `build.vr` ani etapu skryptów budowania. Skrypt budowania
to drugi program niewidoczny dla mechanizmu sprawdzania typów, komunikujący się
z procesem budowania przez konwencje standardowego wyjścia; dwie rzeczy, do których
zwykle się go używa, są tu zamiast tego konstrukcjami języka pierwszej kategorii.

**Biblioteki natywne** deklaruje się tam, gdzie są używane, a linia
konsolidatora wynika z samej deklaracji:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Odczyt zasobów i generowanie kodu w czasie kompilacji** realizują funkcje `meta`,
które działają podczas kompilacji i są sprawdzane pod względem typów jak
każda inna funkcja. `BuildAssets` ma dostęp tylko do odczytu i jest ograniczony do
katalogu projektu; `CompileDiag` zamienia brakujący plik wejściowy w prawdziwy
komunikat diagnostyczny zamiast nieudanego procesu:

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

Zobacz [meta/staging](/pl/docs/language/meta/staging), aby dowiedzieć się, kiedy funkcja
`meta` się wykonuje, oraz [meta/token-api](/pl/docs/language/meta/token-api),
aby zobaczyć, jak generować kod zamiast odczytywać dane.

## Cechy (features) {#features}

Flagi cech w stylu Cargo:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Konsolidacja (linking) {#linking}

Typowe przypadki obsługują flagi CLI; sekcja `[linker]` w manifeście
pokrywa nadpisania dla poszczególnych platform.

**Szybkie przełączniki** (odpowiadają 1-do-1 flagom CLI):

```bash
verum build --lto thin            # optymalizacja czasu konsolidacji (LTO)
verum build --lto full            # maksymalny zysk, dłuższe linkowanie
verum build --static-link         # żądanie linkowania statycznego; sprawdź wynik
verum build --strip               # usuń wszystkie symbole
verum build --strip-debug         # usuń tylko informacje debugowania, zachowaj nazwy
```

**Sekcja manifestu**:

```toml
[linker]
# Ustawienia globalne
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Nadpisania specyficzne dla platformy — łączone z ustawieniami globalnymi
# dla pasującego celu.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Jawnie żądane biblioteki zewnętrzne pozostają zależnościami programu.
Ani `--static-link`, ani statyczne włączenie biblioteki zewnętrznej nie dowodzi
[zgodności z architekturą bez libc](/pl/docs/architecture/no-libc-architecture).

Nadpisania przypisane do profilu (optymalizacje produkcyjne aktywują się wyłącznie w `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Kolejność pierwszeństwa dla danego budowania: `flaga CLI > [profile.<aktywny>.linker] >
[linker.<os>] > [linker] > domyślne`.

## Emitowanie artefaktów pośrednich {#emitting-intermediate-artefacts}

Gdy musisz sprawdzić wynik pracy kompilatora krok po kroku:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (czytelny dla człowieka LLVM IR)
verum build --emit-bc       # → *.bc    (kod bitowy LLVM dla zewnętrznego LTO)
verum build --emit-types    # → sąsiadujący ze źródłem *.vtyp (ograniczona migawka typów)
verum build --emit-vbc      # → *.vbc.txt (dezasemblacja VBC)
verum build --keep-temps    # nie usuwaj plików tymczasowych po budowaniu
```

Bez `-o` lub `--output` plik `.o` lub `.s` powstaje obok pojedynczego pliku źródłowego. Dla projektu `--emit-obj` tworzy `target/debug/<cog>.o` lub `target/release/<cog>.o`, a `--emit-asm` tworzy `src.s` obok katalogu `src/`.

`--emit-obj` i `--emit-asm` kończą kompilację przed konsolidacją. Używaj `--emit-obj` osobno od `--emit-asm`, `--emit-llvm`, `--emit-bc` i `--emit-vbc`. Z `--emit-llvm` lub `--emit-bc` kompilacja może przejść do konsolidacji.

`--emit-types` eksportuje opcjonalną migawkę `.vtyp` obok źródłowego pliku wejściowego.
Jego ekstraktor źródeł obsługuje ograniczony zestaw jawnych adnotacji typów.
Zgłasza błąd dla kontraktów, których nie potrafi zachować, w tym deklaracji generycznych
lub zależnych od kontekstu, wywnioskowanych typów zwracanych oraz tożsamości
importowanych deklaracji. Niejawny preludium jest także importem, więc zwykłe moduły
z niego korzystające nie są jeszcze obsługiwane przez ten eksporter. Błędu eksportu nie
wolno traktować jako poprawnej migawki. Archiwa VBC biblioteki standardowej oraz ich
metadane sprawdzania typów korzystają z odrębnych formatów.

## Degradacja jest błędem budowania {#degradation-is-a-build-error}

Gdy kompilator nie może wykonać zadania poprawnie, zatrzymuje się, zamiast
tworzyć coś, co się linkuje, a potem zachowuje dziwnie. Dwa przykłady:
monomorfizacja, która zawiedzie, pozostawia generyczne miejsca wywołań rozwiązane do
wymazanego ciała, a kolizja sygnatur pozostawia funkcję zadeklarowaną
bez jej ciała — plik binarny się linkuje, a wywołanie trafia na śmieci. Oba przypadki
przerywają budowanie, a komunikat wskazuje konkretne miejsce.

Jeśli potrzebujesz dawnego permisywnego zachowania — podczas bisekcji zmiany
w źródle lub dostarczania kompilacji, w której jedno zdegradowane miejsce jest znane
i akceptowalne — poproś o nie jawnie:

```bash
verum build --lenient          # zdegradowane miejsca ostrzegają zamiast przerywać
```

Flaga dotyczy całego procesu i jest celowym wyborem: lepiej naprawić zgłoszone
miejsce, a `--lenient` zachować na sytuację, gdy świadomie uznano
degradację za akceptowalną w tym jednym przypadku.

## Wynik budowania {#output}

```
target/
├── debug/
│   ├── myprog            # plik wykonywalny (lub myprog.cog dla biblioteki)
│   ├── myprog.vbc        # kod bajtowy
│   └── deps/             # artefakty zależności
├── release/
│   └── myprog            # zoptymalizowany LTO, usunięte symbole
├── bench/drivers/        # sterowniki syntetyzowane przez `verum bench --aot`
├── test/                 # pliki binarne testów + pokrycie profraw
│   ├── pbt-regressions.json  # baza regresji PBT
│   └── coverage/
└── .verum-cache/         # przyrostowe odciski palców
```

## Obszar roboczy w stylu `cargo` {#cargo-like-workspace}

```toml
# verum.toml w katalogu głównym obszaru roboczego
[workspace]
members = ["core", "api", "cli", "tools/*"]
default-members = ["api", "cli"]

[workspace.dependencies]
serde = "1.4"
```

Członkowie obszaru roboczego współdzielą plik blokady (lockfile); wspólne zależności dzielą wersje.

## Zobacz także {#see-also}

- **[Pakiety Cog](/pl/docs/tooling/cog-packages)** — dystrybucja.
- **[Dokumentacja verum.toml](/pl/docs/reference/verum-toml)** — schemat
  manifestu.
- **[Architektura → potok kompilacji](/pl/docs/architecture/compilation-pipeline)**
  — co właściwie robi `verum build`.
