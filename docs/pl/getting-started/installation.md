---
sidebar_position: 1
title: Instalacja
description: "Sprawdź dostępność wersji stabilnej, zainstaluj kompilację dev dla systemu Linux, macOS lub Windows albo zbuduj Verum ze źródeł."
locale: "pl"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/pl/docs/getting-started/installation"
---

# Instalacja {#installation}

Verum jest dystrybuowany jako **pojedynczy plik binarny** — `verum` — zawierający
kompilator, interpreter kodu bajtowego, backend LLVM AOT, serwer LSP, Studio,
formater oraz runner testów.

## Wersja stabilna {#stable-downloads}

Na tej stronie nie ma jeszcze zweryfikowanych archiwów wersji stabilnej. Możesz zainstalować [kompilację dev](#quick-install-30-seconds) lub [zbudować Verum ze źródeł](#build-from-source).

## Pobierz kompilację rozwojową {#quick-install-30-seconds}

Otwórz [wydanie dev](https://github.com/verum-lang/verum/releases/tag/dev). Skorzystaj z [tabeli platform](#supported-platforms), aby znaleźć archiwum dla komputera, na którym będzie działać Verum. Pobierz archiwum oraz odpowiadający mu plik `.sha256` do pustego folderu. Nie zmieniaj nazw obu plików.

Przejdź do kroków weryfikacji dla systemu [Linux](#linux-x8664), [macOS](#macos-apple-silicon) lub [Windows](#windows-x64). Te same kroki obowiązują dla [wersji stabilnej](#stable-downloads).

Kompilacja `dev` jest planowana codziennie o 06:00 UTC i może zostać uruchomiona również ręcznie. Platformy może brakować, jeśli jej kompilacja nie powiodła się. Pliki pod tym samym tagiem ulegają zmianie, więc jeśli potrzebujesz powtarzalnej instalacji, użyj [ustalonej wersji](#versioned-releases-once-tagged).

:::tip{title="Zweryfikuj instalację w 30 sekund"}
Po rozpakowaniu lub zbudowaniu pliku `verum` uruchom te trzy polecenia, aby potwierdzić, że zestaw narzędzi, wbudowany solver SMT oraz interpreter są gotowe do pracy:

```bash
verum --version              # potwierdź aktywną wersję pliku binarnego
verum doctor                 # sprawdź zestaw narzędzi, archiwum stdlib i stan środowiska
verum run --interp hello.vr  # uruchom minimalny skrypt (zobacz Hello World)
```

Użyj `verum doctor --strict` w CI, aby przerywać przy ostrzeżeniach, lub `verum doctor --json`, aby uzyskać wyjście czytelne dla maszyn.
:::

## Obsługiwane platformy {#supported-platforms}

W systemie Linux uruchom `uname -m`. Wybierz `x86_64` dla x64 oraz `aarch64` dla ARM64. W systemie macOS sprawdź układ lub procesor w **Ten Mac**. W systemie Windows sprawdź **Typ systemu** w **Ustawienia → System → Informacje**. Windows ARM64 ma status eksperymentalny.

| Platforma | Trójka docelowa (target triple) | Kompilacja dev |
|-----------|---------------------------------|----------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Codzienna |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Codzienna |
| macOS Apple Silicon | `aarch64-apple-darwin` | Codzienna |
| macOS Intel | `x86_64-apple-darwin` | Codzienna |
| Windows x64 | `x86_64-pc-windows-msvc` | Codzienna |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Eksperymentalna |
| Linux musl / inne | — | Budowanie ze źródeł |

Wszystko poza tą macierzą wymaga [budowania ze źródeł](#build-from-source).

### Z czym konsoliduje się sam plik binarny `verum` {#what-the-verum-binary-itself-links-against}

**Narzędzie CLI `verum` oraz jego interpreter na hoście mogą korzystać z libc i
podstawowych bibliotek systemowych**. Wymaganiem wdrożeniowym jest, aby pobrane
narzędzie działało na czystej instalacji udokumentowanego, obsługiwanego
docelowego systemu operacyjnego bez osobno instalowanych bibliotek firm
trzecich. Ścisły kontrakt bez libc dotyczy
[programów AOT wygenerowanych przez `verum build`](#what-programs-compiled-by-verum-build-link-against).

Współdzielony [przepływ budowania binariów](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
korzysta ze zwykłych docelowych środowisk hosta Rust GNU/Linux i MSVC/Windows.
Nie ustanawia on uniwersalnej minimalnej wersji glibc ani nie dowodzi
przenośności na czystym systemie. Zależności muszą być sprawdzane na konkretnym
artefakcie:

| Platforma | Kontrola zgodności CLI |
|-----------|------------------------|
| Linux | Porównaj interpreter ELF, biblioteki `NEEDED` oraz wersje symboli (`readelf -l`, `readelf -d`, `readelf --version-info`) z bazą obsługiwanej dystrybucji. |
| macOS | Sprawdź importy `otool -L` oraz docelową wersję systemu wdrożenia. Biblioteki systemowe mogą być używane; zewnętrzne ścieżki Homebrew nie mogą być wymagane na czystej instalacji. |
| Windows | Sprawdź importy PE (`dumpbin /imports`) względem obsługiwanej bazy systemu Windows. Użycie CRT jest dozwolone dla CLI, ale dostępność każdego importowanego składnika uruchomieniowego musi zostać zweryfikowana. |

Ustalenia dotyczące zależności konkretnych wydań znajdują się w
[raporcie z inspekcji artefaktów](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
który identyfikuje sprawdzone pliki do pobrania. Kroczące artefakty `dev` mogą
się zmieniać; sprawdź dokładnie ten plik binarny, który zamierzasz wdrożyć.
Sam spakowany plik wykonywalny nie dowodzi zgodności z czystym systemem operacyjnym.

Bezwzględne importy Homebrew naruszają wymaganie czystego systemu macOS.
W systemie Linux porównaj wymagane wersje symboli glibc oraz inne biblioteki
współdzielone z dystrybucją docelową. W systemie Windows zweryfikuj dostępność
CRT w obsługiwanej bazie; wymóg oddzielnej instalacji pakietu redystrybucyjnego
narusza wymaganie wdrożeniowe.

Budowanie ze źródeł wymaga narzędzi hosta wymienionych [poniżej](#build-from-source);
te narzędzia budowania nie są wymaganiami uruchomieniowymi dla użytkownika końcowego.
Strona [architektury bez libc](/pl/docs/architecture/no-libc-architecture) rozdziela
kontrole zgodności CLI od ścisłych kontroli wygenerowanego kodu AOT.

Backend SMT jest wbudowany w plik binarny i kierowany poprzez profile możliwości
([routing SMT](/pl/docs/verification/smt-routing)); w domyślnych przepływach pracy
nie jest wymagana instalacja osobnego solvera. Zainstaluj wybrane dowodzące
systemy zewnętrzne, jeśli uruchamiasz `verum audit --external-prover-replay`.
Domyślnym wyborem są Lean 4, Coq / Rocq oraz Isabelle/HOL.
[Weryfikacja zewnętrznymi dowodzącymi](/pl/docs/architecture/external-prover-verification)

### Z czym konsolidują się programy skompilowane przez `verum build` {#what-programs-compiled-by-verum-build-link-against}

Wygenerowane programy AOT muszą przestrzegać poniższych ścisłych granic uruchomieniowych:

| Cel | Wymagana granica uruchomieniowa | Punkt wejścia |
|-----|---------------------------------|---------------|
| Linux | Bezpośrednie wywołania systemowe jądra, bez libc | `_start` |
| macOS | `libSystem.B.dylib`; jawnie użyte frameworki GPU dodają zależności | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, bez MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Bezpośrednie wywołania systemowe jądra, bez libc | `_start` |
| Embedded / bare-metal | Brak środowiska uruchomieniowego OS | Definiowany przez płytkę (dyrektywa `ENTRY` skryptu linkera lub `[linker].entry_point`) |
| WASM-WASI | Importy hosta WASI | `_start` |

`NoLibcConfig` opisuje natywną konfigurację konsolidatora, jednak część wywołań
sterownika kompilatora może nadal używać domyślnych bibliotek, a ścieżki
terminalowe zachowują zadania migracji specyficznej dla celu. Zwykłe wypisywanie
liczb korzysta z własnego formatera i wspólnego modułu zapisującego świadomego
celu; ukierunkowane kontrole wygenerowanego kodu nie certyfikują każdej ścieżki
uruchomieniowej ani każdego opublikowanego pliku binarnego. Wybór AOT lub
`--static-link` nie dowodzi więc zgodności bez libc. Przeprowadź audyt
rzeczywistego wyjścia zgodnie z
[procedurą weryfikacji](/pl/docs/architecture/no-libc-architecture#5-verification-procedure).
Twierdzenie o statycznym pliku ELF wymaga inspekcji wyprodukowanego ELF, a nie
ekstrapolacji na podstawie trójki docelowej czy udanej kompilacji.

## Zweryfikuj i rozpakuj archiwum {#dev-builds-rolling-release}

Otwórz terminal w folderze zawierającym oba pliki. Uruchom blok poleceń dla
swojego systemu. Sprawdza on sumę SHA-256 i nazwę pliku archiwum, rozpakowuje
je do nowego folderu `verum-bin` i uruchamia tę kopię bezpośrednio. Pozwala to
uniknąć przypadkowego testowania starszej kopii dostępnej w `PATH`.

Jeśli suma kontrolna nie zgadza się, przerwij. Pobierz oba pliki ponownie
z tego samego wydania. Zgodna suma kontrolna weryfikuje integralność pliku. Nie
ustala ona jednak, kto pliki opublikował.

### Linux (x86-64, ARM64) {#linux-x8664}

```bash
(
  set -e
  set -- verum-*-*-unknown-linux-gnu.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(sha256sum "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### macOS (Apple Silicon, Intel) {#macos-apple-silicon}

```bash
(
  set -e
  set -- verum-*-*-apple-darwin.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(shasum -a 256 "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### Windows (PowerShell, x64, ARM64) {#windows-x64}

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'verum-*-*-pc-windows-msvc.zip')
    if ($files.Count -ne 1) { throw 'Expected one archive' }
    $name = $files[0].Name
    $hash = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
    $entry = (Get-Content -LiteralPath "$name.sha256" -Raw).TrimEnd()
    if ($entry -cnotin @("$hash  $name", "$hash *$name")) {
        throw 'SHA-256 mismatch'
    }
    New-Item -ItemType Directory -Path verum-bin | Out-Null
    Expand-Archive -LiteralPath $name -DestinationPath verum-bin
    & .\verum-bin\verum.exe --version
}
```

### Aktywacja i aktualizacja Verum {#staying-current}

Dla archiwum wersji stabilnej `--version` powinno wypisać tag bez początkowego `v`, na przykład `verum X.Y.Z`. Aby używać `verum` z dowolnego katalogu, dodaj bezwzględną ścieżkę do `verum-bin` do zmiennej `PATH` i otwórz nowy terminal.

Sprawdź polecenie `command -v verum` w systemach Linux lub macOS albo `Get-Command verum -All` w PowerShell. Jeśli jako pierwsza pojawia się inna kopia, popraw kolejność katalogów w `PATH` i uruchom ponownie `verum --version`.

Aby zaktualizować, powtórz kroki weryfikacji w nowym folderze i przełącz `PATH`, gdy nowy plik wykonywalny zadziała poprawnie.

## Budowanie ze źródeł {#build-from-source}

Ta ścieżka kompiluje zestaw narzędzi samodzielnie. Użyj jej na platformach
poza [macierzą gotowych wydań](#supported-platforms), dla stabilnej przypiętej
referencji lub podczas pracy nad samym kompilatorem. Kompilator Verum jest
napisany w języku hosta i używa niestabilnych funkcji wymagających kanału
**nightly**. Po zainstalowaniu poniższych wymagań wstępnych na hoście polecenie
`cargo build` zarządza kompilacją kompilatora i przygotowaniem LLVM. Ta
automatyzacja budowania nie oznacza, że wynikowy plik wykonywalny nie ma
zależności od bibliotek współdzielonych.

### 1. Zainstaluj wymagania wstępne {#1-install-prerequisites}

Budowanie Verum wymaga jedynie zestawu narzędzi Rust oraz standardowych
narzędzi budowania C/C++ — `cargo build` automatycznie pobierze wszystko inne
(w tym kompilację LLVM ze źródeł) przy pierwszym uruchomieniu.

| Narzędzie | Wersja | Uwagi |
|-----------|--------|-------|
| **Rust nightly** | Dokładny kanał przypięty w [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` odczytuje plik toolchainu i automatycznie pobiera odpowiednią wersję nightly przy pierwszym budowaniu. |
| **Kompilator C++** | clang 12+, gcc 9+ lub MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | zalecane (Make również działa) | Znacznie szybsze budowanie. |
| **Git** | 2.30+ | Używany do pobierania podmodułów i automatycznie klonowanych zależności natywnych. |
| **Dysk** | ~50 GB wolnego miejsca | Większość to tymczasowy stan budowania; końcowe drzewo zajmuje około ~3 GB. |
| **RAM** | zalecane 16 GB | Szczytowy krok konsolidacji wymaga ~12–14 GB. |

#### Instalacja na poszczególnych platformach {#per-platform-install}

**Ubuntu / Debian (22.04+):**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+:**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux:**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew):**

```bash
xcode-select --install        # Zestaw narzędzi C/C++ firmy Apple
brew install cmake ninja git zstd
```

Apple Command Line Tools dostarczają `clang`, `make`, `ar` itd.;
Homebrew dostarcza resztę. System macOS ma już wbudowane `git` oraz `curl`.

**Windows:**

Natywne kompilacje MSVC nie są obsługiwane przez zawarte w repozytorium
natywne skrypty budowania. Użyj **WSL2** z jednym z powyższych przepisów dla
systemu Linux (zalecane) albo **MSYS2 / Git-Bash** z następującymi pakietami:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Jeśli chcesz całkowicie uniknąć wewnętrznego budowania LLVM w systemie Windows,
wskaż budowaniu gotowe drzewo LLVM przez zmienną środowiskową `VERUM_LLVM_DIR`
(zobacz [rozwiązywanie problemów](#troubleshooting)).

#### Zainstaluj rustup + nightly {#install-rustup-nightly}

Jeśli nie masz jeszcze narzędzia `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Gdy `rustup` jest już zainstalowany, `cargo` odczytuje plik `rust-toolchain.toml`
z katalogu głównego repozytorium i automatycznie pobiera właściwy kanał nightly
przy pierwszym budowaniu — ręczne wywołanie `rustup default nightly` nie jest
potrzebne. Plik toolchainu przypina także odpowiednie komponenty (`rustfmt`,
`clippy`, `rust-src`, `rust-analyzer`), dzięki czemu integracja z edytorem
działa bez dodatkowej konfiguracji.

### 2. Sklonuj z podmodułami {#2-clone-with-submodules}

Repozytorium zawiera wbudowane źródła solverów SMT oraz kilka innych
zależności natywnych jako podmoduły Git. Sklonuj z flagą `--recursive`, aby
zostały pobrane od razu:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Jeśli repozytorium zostało już sklonowane bez `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Zbuduj i zainstaluj kompilator Verum {#3-build-install-the-verum-compiler}

Wybierz jedną z opcji — obie tworzą ten sam plik binarny, różnią się jedynie
tym, czy `cargo` umieści go za Ciebie w `$PATH`.

**Opcja A — `cargo install` (zalecana):** umieszcza plik binarny w
`~/.cargo/bin` (który `rustup` już dodaje do `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

Flaga `--force` nadpisuje poprzednią instalację świeżo zbudowanym plikiem
binarnym; pomiń ją przy pierwszym uruchomieniu.

**Opcja B — `cargo build` + instalacja ręczna:** zachowuje plik binarny w
`target/release/` i pozwala skopiować go w wybrane miejsce.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Lub wariant bez sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # lub ~/.zshrc
```

Obie ścieżki wykonują tę samą pracę końcową przy pierwszym uruchomieniu:

- wbudowane solvery SMT są kompilowane i konsolidowane statycznie;
- natywna zależność LLVM buduje się i instaluje automatycznie wewnątrz drzewa
  (~30–60 min na maszynie 4-rdzeniowej, całkowicie cicho z wyjątkiem wierszy
  `warning:` z cargo);
- każda skrzynka (crate) przestrzeni roboczej kompiluje się z pełnym
  domyślnym zestawem funkcji (`default = ["runtime", "embedded-aot", "embedded-studio"]`,
  gdzie `runtime` włącza `parallel-compilation`, `incremental`,
  `profiling`, `verification`, `distributed-cache`, `redis-cache` oraz `ipfs`).

Każda funkcja widoczna dla użytkownika — w tym wbudowany silnik SMT
(`verum_smt`), wbudowane generowanie kodu LLVM AOT (`embedded-aot`) oraz
wbudowane Verum Studio (`embedded-studio`) — jest domyślnie WŁĄCZONA. Pominięcie
`embedded-aot` lub `embedded-studio` buduje CLI bez wbudowanej kompilacji AOT
lub Studio, wymagając towarzyszących plików binarnych `verum-aot` / `verum-studio`,
jeśli nadal potrzebujesz tych funkcji.

Oczekuj **10–25 minut** na samą przestrzeń roboczą Rust, poza jednorazową
kompilacją LLVM. Kolejne kompilacje wykorzystują niezmienione zależności.
Zmiany w kompilatorze lub bibliotece standardowej mogą przebudować wbudowane
archiwum biblioteki standardowej, więc kompilacja przyrostowa nadal może zająć
znacznie więcej czasu.

### 4. Weryfikacja {#4-verify}

```bash
verum --version
verum info --all
```

Sprawdź, czy `verum info --all` wypisuje skonsolidowaną wersję LLVM 23.1.8
oraz podsumowanie komponentów.

### Niestandardowe kompilacje z funkcjami Cargo {#custom-cargo-feature-builds}

`verum_cli` definiuje `default = ["runtime", "embedded-aot", "embedded-studio"]`,
gdzie `runtime` włącza `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache` oraz `ipfs`. Silnik
weryfikacji formalnej (`verum_smt`) jest bezwarunkową zależnością
`verum_cli`, natomiast generowanie kodu LLVM AOT (`verum_codegen`, `verum_llvm`,
`verum_llvm_sys`, `verum_compiler/aot`) jest opcjonalne za flagą `embedded-aot`,
a Verum Studio (`verum_workbench`) — opcjonalne za flagą `embedded-studio`.
Pominięcie `embedded-aot` lub `embedded-studio` buduje CLI bez wbudowanej
kompilacji AOT lub Studio (wymagając bliźniaczych plików binarnych
`verum-aot` / `verum-studio`, jeśli korzystasz z tych przepływów pracy).

Aby pominąć opcjonalne funkcje rozproszonej pamięci podręcznej, Redis oraz
IPFS przy zachowaniu wbudowanego generowania kodu AOT i Studio, przekaż
`--no-default-features` i włącz dokładnie potrzebne funkcje:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Pomiń `embedded-aot`, jeśli celowo chcesz uzyskać wyłącznie interpreter CLI
na hoście bez LLVM, albo zachowaj `embedded-aot` i wskaż zmiennej
`VERUM_LLVM_DIR` gotową instalację LLVM 23.1.8, aby pominąć wewnętrzne
budowanie LLVM.

## Wybierz wydanie {#versioned-releases-once-tagged}

Otwórz [wydania Verum](https://github.com/verum-lang/verum/releases) i wybierz ustaloną wersję, na przykład `vX.Y.Z`. Tagi z przyrostkiem takim jak `-rc.1` oznaczają wydania wstępne. Kompilacja `dev` zmienia się w czasie. Aby uzyskać powtarzalną instalację, zapisz dokładny tag, trójkę docelową oraz sumę kontrolną archiwum.

Gdy wydanie zawiera plik `downloads.json`, sprawdź, czy `channel` ma wartość `stable`, a `tag` odpowiada wybranej wersji. W `downloads` wybierz wpis dla swojego systemu operacyjnego i procesora. Wpis z `experimental: true` nadal ma wsparcie eksperymentalne, nawet w wydaniu stabilnym.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Pobierz plik wskazany przez pole `filename`. Przed rozpakowaniem porównaj jego sumę SHA-256 z `sha256` lub `SHA256SUMS`. Pole `stdlib_sha256` identyfikuje bibliotekę standardową osadzoną w pliku wykonywalnym. Raport pakietu `<filename>.stdlib.json` rejestruje kontrole archiwum, wykonanie skryptu oraz diagnostykę dla niepoprawnego skryptu.

## Zweryfikuj instalację {#verify-the-install}

Porównaj wersję dostępną teraz w `PATH` z tą, którą sprawdziłeś po rozpakowaniu. Polecenie `verum info --all` wypisuje komponenty kompilatora, funkcje oraz skonsolidowaną wersję LLVM. Użyj `--features` lub `--llvm` z `verum info`, aby uzyskać krótszy raport.

```bash
verum --version
verum info --all
```

### Sprawdź kondycję instalacji {#check-installation-health}

Uruchom `verum doctor` w katalogu projektu. Sprawdza ono instalację, pamięci podręczne, magazyn treści oraz składnię uprawnień. Odczytuje `verum.lock` wyłącznie w bieżącym katalogu. Bez tego pliku `project_lockfile` zgłasza zaliczenie z uwagą, że sprawdzenie zostało pominięte.

```bash
verum doctor
verum doctor --json --strict
```

W CI przetwarzaj jeden obiekt JSON na wiersz. Każde sprawdzenie ma pola `id`, `status` i `summary`, a także może zawierać `hint`. Ostrzeżenie, takie jak nieczytelny plik blokady, normalnie pozostawia kod wyjścia równy `0`. Z flagą `--strict` zmienia się on na `1`. Niezaliczone sprawdzenie zwraca `2` w obu trybach.

[Diagnostyka i kondycja CLI](/pl/docs/tooling/cli#health-diagnostics-verum-doctor)

### Diagnozuj stos weryfikacji {#diagnose-the-verification-stack}

Uruchom `verum smt-info`, aby zbadać dostępne silniki, możliwości i strategie. `verum smt-info --json` zwraca pojedynczy obiekt JSON. Sprawdź `engines` oraz `capabilities` przed badaniem brakującej funkcji. Ten raport nie sprawdza dowodów projektu ani nie pokazuje jego ustawień limitu czasu.

```bash
verum smt-info
verum smt-info --json
```

## Dopełnianie w powłoce {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — zainstaluj raz w dowolnym katalogu z $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` akceptuje dowolną z powłok: `bash`, `zsh`, `fish`,
`powershell` oraz `elvish`. Uruchom `verum completions --help`, aby
sprawdzić opcje obsługiwane przez Twój zainstalowany plik binarny.

## Kompilacja skrośna programów Verum {#cross-compiling-verum-programs}

W projekcie `--target`, `--target-cpu` i `--target-features` niezależnie nadpisują odpowiednie pola w `[llvm]`. Sekcja `[cross_compile]` nie wybiera platformy docelowej, katalogu sysroot ani linkera.

Użyj `--emit-obj`, aby zbadać relokowalny plik obiektowy przed konsolidacją. Przykład dla WASI kończy się po wygenerowaniu obiektu. Aby uzyskać moduł wykonywalny, przeprowadź osobną konsolidację z odpowiednim kodem startowym.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Statyczny plik ELF dla środowiska bez systemu operacyjnego wymaga skryptu linkera i startowego pliku obiektowego dla konkretnej płytki. Zobacz [Kompilacja skrośna](/pl/docs/tooling/build-system#cross-compilation).

## Manifest projektu (`verum.toml`) {#project-manifest-verum-toml}

Projekty korzystają z manifestu `verum.toml` (zapis wielką literą `Verum.toml`
jest również akceptowany w systemach plików rozróżniających wielkość liter).
Sekcją najwyższego poziomu jest `[cog]`, a nie `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Przykładowy projekt"

[language]
profile = "application"          # application | systems | research

[dependencies]
# przykład: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

Pozostałe aktywne sekcje obejmują `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (w tym `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` oraz `[debug]`. Obecne muszą być wyłącznie pola, które
nadpisujesz; wartości domyślne są wbudowane.

Parser manifestu akceptuje również `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]` oraz przyszłościowe klucze w `[build]` (`target`,
`opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), które obecnie są
nieaktywne podczas generowania kodu — używaj `[profile.*]`,
`[llvm].target_triple` (lub flagi CLI `--target`) oraz `[linker].lto` do
aktywnego sterowania optymalizacją, celem oraz LTO. W ramach `[build]` klucze
`strict_codegen` oraz `windows_subsystem` są aktywnie podpięte do potoku
budowania.

Przypinanie konkretnej wersji toolchainu `verum` wewnątrz `verum.toml` nie
jest obsługiwane — przypnij plik binarny na warstwie instalacji.

## Integracja z IDE {#ide-integration}

### VS Code {#vs-code}

Zainstaluj [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) z Marketplace lub uruchom poniższe polecenie w terminalu. Rozszerzenie wymaga VS Code w wersji 1.150 lub nowszej.

```bash
code --install-extension MaximSereda.verum-vscode
```

Rozszerzenie automatycznie wykrywa `verum` w `$PATH` i uruchamia `verum lsp`
dla każdego pliku `.vr`. Zobacz **[Rozszerzenie VS Code](/pl/docs/tooling/vscode-extension)**,
aby zapoznać się z pełną listą funkcji, poleceniami, konfiguracją oraz
rozwiązywaniem problemów.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum = {
  default_config = {
    cmd = { 'verum', 'lsp' },
    filetypes = { 'verum' },
    root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
    settings = {
      verum = {
        verify = { strategy = 'static' },
        inlayHints = { refinements = true, contexts = true },
      },
    },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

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

## Odinstalowanie {#uninstall}

W przypadku instalacji z archiwum usuń ścieżkę do `verum-bin` ze zmiennej `PATH`. Przed usunięciem folderu upewnij się, że zawiera on wyłącznie rozpakowane pliki. W przypadku instalacji przez Cargo użyj `cargo uninstall verum_cli`. Jeśli plik binarny został skopiowany ręcznie, sprawdź jego ścieżkę i usuń tylko tę kopię.

Katalog użytkownika `~/.verum/` pozostaje po usunięciu kompilatora.
Może on zawierać ustawienia, klucze podpisujące, statystyki weryfikacji, pamięci
podręczne (w tym skompilowane pliki wykonywalne skryptów) oraz opcjonalne SDK
źródeł biblioteki standardowej zainstalowane przez `verum stdlib install`.
Zachowaj potrzebne ustawienia lub klucze przed usunięciem tego katalogu. Pliki
źródłowe projektów znajdują się we własnych katalogach.

## Rozwiązywanie problemów {#troubleshooting}

### `404: Not Found` pod adresem URL archiwum wydania {#404-not-found-on-the-release-archive-url}

Sprawdź dokładny tag i nazwę pliku na [stronie wydań](https://github.com/verum-lang/verum/releases). Archiwum może brakować nawet wtedy, gdy tag istnieje. Jeśli Twoja platforma nie jest dostępna, użyj [budowania ze źródeł](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Plik `rust-toolchain.toml` w repozytorium przypina kanał nightly i `rustup`
spróbuje go pobrać przy pierwszym budowaniu. Jeśli pobieranie zawiedzie:

* Upewnij się, że `rustup` jest zainstalowany (`rustup --version`).
* Upewnij się, że `rustup` może połączyć się z `https://static.rust-lang.org`
  (problemy z proxy / zaporą korporacyjną).
* Spróbuj ręcznej instalacji: `rustup toolchain install nightly`.

### Natywne budowanie kończy się błędem w trakcie {#native-build-fails-partway-through}

Pierwsze `cargo build` automatycznie uruchamia wewnętrzne budowanie LLVM.
Jeśli się nie powiedzie, zazwyczaj oznacza to brakujące wymaganie wstępne,
a nie błąd w Verum. Typowe błędy i co należy zainstalować:

* `cmake: command not found` — zainstaluj CMake (3.20+) według przepisu
  dla danej platformy z kroku 1.
* `ninja: command not found` — zainstaluj Ninja (albo użyj `gmake` / `make`;
  CMake przełączy się automatycznie).
* `c++: command not found` / `error: invalid C++ compiler` — zainstaluj zestaw
  narzędzi C++ danej platformy (`build-essential` w dystrybucjach opartych na
  Debianie, `xcode-select --install` w macOS, `mingw-w64-x86_64-gcc` z MSYS2
  w Windows).
* `No space left on device` — budowanie LLVM wymaga ~50 GB tymczasowego
  miejsca na dysku; wyczyść `target/` oraz `llvm/build/` i zwolnij miejsce.
* Proces ginie podczas konsolidacji z powodu zabójcy OOM — ustaw
  `CMAKE_BUILD_PARALLEL_LEVEL=2` (lub mniej) przed `cargo build`, aby
  ograniczyć zużycie pamięci przez równoległy krok konsolidacji.

Jeśli LLVM zakończyło instalację, ale budowanie nadal zgłasza błąd:

```bash
ls llvm/install/bin/llvm-config   # powinien istnieć
```

Brak `llvm-config` po automatycznym budowaniu oznacza, że skrypt zakończył się
przedwcześnie. Sprawdź przyczynę w `llvm/build.log` i po naprawieniu uruchom
ponownie `cargo build`; budowanie wznowi pracę od miejsca przerwania.

### Wskazanie budowaniu gotowego LLVM {#pointing-the-build-at-a-prebuilt-llvm}

Jeśli masz już drzewo LLVM 23.1.8 zgodne z Verum (dopasowane do projektu /
celu / konfiguracji `MinSizeRel` z `llvm/llvm.toml`), pomiń automatyczne
budowanie, eksportując zmienną `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Ustaw `VERUM_LLVM_DIR` na bezwzględną ścieżkę instalacji. Sprawdź, czy
`bin/llvm-config --version` w tym katalogu zwraca dokładnie `23.1.8`.
Nagłówki, biblioteki statyczne oraz narzędzia muszą pochodzić z tego samego
wydania. Dla zewnętrznego potoku bitcode zmienna `VERUM_LLVM_BIN_DIR` może
wskazywać osobny katalog zawierający pasujące narzędzia `llvm-link`, `opt`
oraz `llc`.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Ten błąd wskazuje zależność pobranego pliku wykonywalnego hosta. Zbadaj ten
konkretny artefakt za pomocą `readelf --version-info` i `readelf -d`; nie
ustanowiono uniwersalnej minimalnej wersji glibc dla wszystkich kroczących
kompilacji. Użyj zgodnej kompilacji hosta albo [zbuduj ze źródeł](#build-from-source)
przy użyciu własnego zestawu narzędzi systemu. Obecna macierz wydań zawiera
trójki GNU/Linux, a nie osobny artefakt musl. Zależność CLI hosta od libc jest
dozwolona; wersje jej symboli muszą odpowiadać zadeklarowanej bazie systemu
operacyjnego. Jest to odrębne od
[ścisłego wymagania bez libc dla wygenerowanych programów AOT](/pl/docs/architecture/no-libc-architecture).

### macOS: „nie można otworzyć, ponieważ nie można zweryfikować dewelopera” {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Pozostaw mechanizm Gatekeeper włączony. Jeśli system macOS nie może zweryfikować dewelopera, zapoznaj się z [wytycznymi firmy Apple](https://support.apple.com/en-us/102445). Jeśli nie możesz potwierdzić źródła, pozostaw plik binarny nieotwarty i [zbuduj ze źródeł](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Przetestuj lokalny plik wykonywalny za pomocą `./verum-bin/verum --version` lub `.\verum-bin\verum.exe --version` w PowerShell. Jeśli to działa, sprawdź swoją zmienną [PATH](#staying-current).

### Przekroczenie limitu czasu weryfikacji SMT {#smt-verification-times-out}

Zwiększ limit czasu na jedno zobowiązanie w manifeście:

```toml
[verify]
solver_timeout_ms = 10000
```

przekaż wyższy limit czasu CLI w sekundach (`verum verify --timeout 180`,
domyślnie `120` s) albo opatrz pojedynczą funkcję atrybutem `timeout`
(w milisekundach):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Proxy korporacyjne blokuje pobieranie {#corporate-proxy-blocks-the-download}

`curl` respektuje `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

To samo dotyczy narzędzi `cargo` / `rustup` — oba honorują standardową
zmienną środowiskową `HTTPS_PROXY` przy pobieraniu skrzynek i toolchainów.

## Następne kroki {#next-steps}

- **[Hello, World](/pl/docs/getting-started/hello-world)** — napisz i uruchom
  swój pierwszy program.
- **[Model mentalny i kamień z Rosetty](/pl/docs/getting-started/mental-model)** —
  porównawcza mapa składni z Rust, TypeScript, Go i C++ oraz pięć kluczowych
  zmian paradygmatu.
- **[Przewodnik po języku](/pl/docs/getting-started/tour)** — najważniejsze
  funkcje w kontekście.
- **[Struktura projektu](/pl/docs/getting-started/project-structure)** —
  `verum.toml`, moduły, pakiety cog, układ przestrzeni roboczej.
- **[Dokumentacja CLI](/pl/docs/reference/cli-commands)** — każde rzeczywiste
  podpolecenie i flaga.
