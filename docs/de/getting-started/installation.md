---
sidebar_position: 1
title: Installation
description: "Verfügbarkeit einer stabilen Version prüfen, einen Dev-Build für Linux, macOS oder Windows installieren oder Verum aus dem Quellcode kompilieren."
locale: "de"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/de/docs/getting-started/installation"
---

# Installation {#installation}

Verum wird als **einzelne Binärdatei** — `verum` — ausgeliefert, die den
Compiler, den Bytecode-Interpreter, das LLVM-AOT-Backend, den LSP-Server,
Studio, den Formatter und den Test-Runner enthält.

## Stabile Version {#stable-downloads}

Hier ist noch kein geprüftes Archiv einer stabilen Version verfügbar. Sie können einen [Dev-Build installieren](#quick-install-30-seconds) oder [Verum aus dem Quellcode kompilieren](#build-from-source).

## Entwicklungsversion herunterladen {#quick-install-30-seconds}

Öffnen Sie das [dev-Release](https://github.com/verum-lang/verum/releases/tag/dev). Wählen Sie in der [Plattformtabelle](#supported-platforms) das Archiv für den Computer, auf dem Verum laufen soll. Laden Sie das Archiv und die zugehörige Datei mit der Endung `.sha256` in einen leeren Ordner herunter. Behalten Sie beide Dateinamen bei.

Zur Überprüfung unter [Linux](#linux-x8664), [macOS](#macos-apple-silicon) oder [Windows](#windows-x64). Dieselben Befehle gelten für [stabile Versionen](#stable-downloads).

Der `dev`-Build ist täglich um 06:00 UTC geplant und kann auch manuell gestartet werden. Schlägt der Build für eine Plattform fehl, kann das Archiv fehlen. Die Dateien unter diesem Tag ändern sich. Wählen Sie für eine reproduzierbare Installation eine [feste Version](#versioned-releases-once-tagged).

:::tip{title="Installation in 30 Sekunden überprüfen"}
Sobald `verum` entpackt oder kompiliert ist, führen Sie diese drei Befehle aus, um zu bestätigen, dass Ihre Toolchain, der mitgelieferte SMT-Solver und der Interpreter einsatzbereit sind:

```bash
verum --version              # aktive Binary-Version bestätigen
verum doctor                 # Toolchain, Stdlib-Archiv und Umgebungszustand prüfen
verum run --interp hello.vr  # minimales Skript ausführen (siehe Hello World)
```

Verwenden Sie `verum doctor --strict` in der CI, um bei Warnungen abzubrechen, oder `verum doctor --json` für maschinenlesbare Ausgaben.
:::

## Unterstützte Plattformen {#supported-platforms}

Führen Sie unter Linux `uname -m` aus. Wählen Sie `x86_64` für x64 und `aarch64` für ARM64. Unter macOS finden Sie den Chip oder Prozessor unter **Über diesen Mac**. Unter Windows steht der Systemtyp unter **Einstellungen → System → Info**. Die Unterstützung für Windows ARM64 ist experimentell.

| Plattform | Target-Triple | Dev-Build |
|-----------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Täglich |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Täglich |
| macOS Apple Silicon | `aarch64-apple-darwin` | Täglich |
| macOS Intel | `x86_64-apple-darwin` | Täglich |
| Windows x64 | `x86_64-pc-windows-msvc` | Täglich |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Experimentell |
| Linux musl / andere | — | Aus dem Quellcode kompilieren |

Alles außerhalb dieser Matrix erfordert einen
[Quellcode-Build](#build-from-source).

### Wogegen die `verum`-Binärdatei selbst gelinkt ist {#what-the-verum-binary-itself-links-against}

Die **Host-`verum`-CLI und ihr Interpreter dürfen libc und grundlegende
Systembibliotheken verwenden**. Die Bereitstellungsanforderung lautet,
dass das heruntergeladene Werkzeug auf einer sauberen Installation des
dokumentierten unterstützten Zielbetriebssystems läuft, ohne separat
installierte Drittanbieterbibliotheken. Der strikte No-libc-Vertrag gilt
für [von `verum build` kompilierte AOT-Programme](#what-programs-compiled-by-verum-build-link-against).

Der wiederverwendbare [Binary-Build-Workflow](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
verwendet gewöhnliche Rust-Host-Targets für GNU/Linux und MSVC/Windows.
Er legt keine universelle Mindestversion von glibc fest und beweist
keine Portabilität auf beliebigen sauberen Systemen. Abhängigkeiten
müssen am exakten Asset geprüft werden:

| Plattform | CLI-Kompatibilitätsprüfung |
|-----------|----------------------------|
| Linux | Vergleichen Sie den ELF-Interpreter, `NEEDED`-Bibliotheken und Symbolversionen (`readelf -l`, `readelf -d`, `readelf --version-info`) mit der unterstützten Distributions-Baseline. |
| macOS | Prüfen Sie `otool -L`-Importe und das Deployment-Target. Systembibliotheken dürfen verwendet werden; externe Homebrew-Pfade dürfen auf einer sauberen Installation nicht erforderlich sein. |
| Windows | Prüfen Sie PE-Importe (`dumpbin /imports`) gegen die unterstützte Windows-Baseline. Die Verwendung der CRT ist für die CLI erlaubt, aber die Verfügbarkeit jeder importierten Laufzeitkomponente muss verifiziert werden. |

Release-spezifische Abhängigkeitsbefunde gehören in den
[Artefakt-Prüfbericht](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
der die untersuchten Downloads identifiziert. Rolling-Assets können sich
ändern; prüfen Sie genau die Binärdatei, die Sie verteilen möchten. Eine
paketierte ausführbare Datei allein begründet keine Kompatibilität mit
einem sauberen Betriebssystem.

Absolute Homebrew-Importe verletzen die Anforderung für ein sauberes
macOS. Vergleichen Sie unter Linux die benötigten glibc-Symbolversionen
und anderen gemeinsam genutzten Bibliotheken mit der Ziel-Distribution.
Prüfen Sie unter Windows die CRT-Verfügbarkeit auf der unterstützten
Baseline; das Erfordern einer separaten Redistributable-Installation
verletzt die Bereitstellungsanforderung.

Quellcode-Builds erfordern die [unten](#build-from-source) aufgeführten
Host-Werkzeuge; diese Build-Werkzeuge sind keine Laufzeitanforderung für
Endanwender. Die [Architekturseite](/de/docs/architecture/no-libc-architecture)
trennt CLI-Kompatibilitätsprüfungen von strikten Prüfungen für generierte
AOT-Programme.

Das SMT-Backend ist in die Binärdatei eingebündelt und wird über
Fähigkeitsprofile geroutet ([SMT-Routing](/de/docs/verification/smt-routing));
für Standard-Workflows ist keine separate Solver-Installation
erforderlich. Installieren Sie die ausgewählten externen Beweiser, wenn
Sie `verum audit --external-prover-replay` ausführen. Die
Standardauswahl umfasst Lean 4, Coq / Rocq und Isabelle/HOL.
[Verifikation mit externen Beweisern](/de/docs/architecture/external-prover-verification)

### Wogegen von `verum build` kompilierte Programme gelinkt werden {#what-programs-compiled-by-verum-build-link-against}

Generierte AOT-Programme müssen diese strikten Laufzeitgrenzen einhalten:

| Ziel | Erforderliche Laufzeitgrenze | Einstiegspunkt |
|------|------------------------------|----------------|
| Linux | Direkte Kernel-Syscalls, ohne libc | `_start` |
| macOS | `libSystem.B.dylib`; explizit verwendete GPU-Frameworks fügen Abhängigkeiten hinzu | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, ohne MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Direkte Kernel-Syscalls, ohne libc | `_start` |
| Embedded / Bare-Metal | Keine OS-Laufzeit | Board-definiert (Linkerskript `ENTRY` oder `[linker].entry_point`) |
| WASM-WASI | WASI-Host-Importe | `_start` |

`NoLibcConfig` beschreibt die native Linker-Konfiguration, jedoch können
einige Compiler-Treiber-Links weiterhin Standardbibliotheken verwenden,
und terminale Pfade enthalten noch zielspezifische Migrationsarbeiten.
Gewöhnliche numerische Ausgaben verwenden einen eigenen Formatter
und einen gemeinsamen zielbewussten Writer; fokussierte Prüfungen von
generiertem Code zertifizieren nicht jeden Laufzeitpfad oder jede
veröffentlichte Binärdatei. Die Auswahl von AOT oder `--static-link`
beweist daher keine Zero-libc-Konformität. Prüfen Sie die tatsächliche
Ausgabe mithilfe des [Verifikationsverfahrens](/de/docs/architecture/no-libc-architecture#5-verification-procedure).
Eine Aussage über ein statisches ELF erfordert die Inspektion des
erzeugten ELF, nicht eine Extrapolation aus einem Target-Triple oder
einer erfolgreichen Kompilierung.

## Archiv prüfen und entpacken {#dev-builds-rolling-release}

Öffnen Sie ein Terminal im Ordner mit den beiden Dateien. Führen Sie die Befehle für Ihr System aus. Sie prüfen die SHA-256-Prüfsumme und den Dateinamen, entpacken das Archiv in den neuen Ordner `verum-bin` und starten genau diese Kopie. So prüfen Sie nicht versehentlich eine ältere Version im `PATH`.

Brechen Sie bei einer abweichenden Prüfsumme ab. Laden Sie beide Dateien erneut aus demselben Release herunter. Eine übereinstimmende Prüfsumme bestätigt die Integrität der Datei. Sie allein belegt die Identität des Herausgebers nicht.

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

### PATH einrichten und Verum aktualisieren {#staying-current}

Bei einer stabilen Version zeigt `--version` den Tag ohne das erste `v` an, etwa `verum X.Y.Z`. Um `verum` in jedem Ordner aufzurufen, fügen Sie den absoluten Pfad zu `verum-bin` zum `PATH` hinzu und öffnen Sie ein neues Terminal.

Führen Sie unter Linux und macOS `command -v verum` aus, in PowerShell `Get-Command verum -All`. Steht eine andere Kopie an erster Stelle, ändern Sie die Reihenfolge der Verzeichnisse im `PATH` und führen Sie `verum --version` erneut aus.

Wiederholen Sie die Prüfung für ein Update in einem neuen Ordner. Ändern Sie `PATH` erst, wenn die neue Version läuft.

## Aus dem Quellcode kompilieren {#build-from-source}

Dieser Weg kompiliert die Toolchain selbst. Nutzen Sie ihn für
Plattformen außerhalb der [vorkompilierten Matrix](#supported-platforms),
für eine stabile gepinnte Referenz oder zur Arbeit am Compiler. Der
Verum-Compiler ist in der Host-Sprache geschrieben und verwendet
instabile Features, die die **Nightly**-Toolchain erfordern. Nach der
Installation der unten stehenden Host-Voraussetzungen verwaltet
`cargo build` den Compiler-Build und die LLVM-Vorbereitung. Diese
Build-Automatisierung bedeutet nicht, dass die entstehende ausführbare
Datei keine Abhängigkeiten zu gemeinsam genutzten Bibliotheken hat.

### 1. Voraussetzungen installieren {#1-install-prerequisites}

Der Verum-Build benötigt lediglich eine Rust-Toolchain und die
üblichen C/C++-Build-Grundlagen — `cargo build` zieht beim ersten Mal
alles Weitere (einschließlich des LLVM-Quellcode-Builds) automatisch
nach.

| Werkzeug | Version | Hinweise |
|----------|---------|----------|
| **Rust Nightly** | Genau der in [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) gepinnte Kanal | `cargo` liest die Toolchain-Datei und lädt beim ersten Build automatisch das passende Nightly herunter. |
| **C++-Compiler** | clang 12+, gcc 9+ oder MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | empfohlen (Make funktioniert ebenfalls) | Deutlich schnellere Builds. |
| **Git** | 2.30+ | Verwendet für das Abrufen von Submodulen und die automatisch geklonten nativen Abhängigkeiten. |
| **Festplatte** | ~50 GB frei | Der Großteil davon ist temporärer Build-Zustand; der fertige Baum pendelt sich bei ~3 GB ein. |
| **RAM** | 16 GB empfohlen | Der Spitzenbedarf beim Link-Schritt liegt bei ~12–14 GB. |

#### Plattform-spezifische Installation {#per-platform-install}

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
xcode-select --install        # Apples C/C++-Toolchain
brew install cmake ninja git zstd
```

Die Apple Command Line Tools liefern `clang`, `make`, `ar` usw.; Homebrew
stellt den Rest bereit. macOS bringt `git` und `curl` bereits mit.

**Windows:**

Native MSVC-Builds werden von den im Repository enthaltenen nativen
Build-Skripten nicht unterstützt. Verwenden Sie **WSL2** mit einer der
obigen Linux-Anleitungen (empfohlen) oder **MSYS2 / Git-Bash** mit
diesen Paketen:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Wenn Sie den In-Tree-LLVM-Build unter Windows vollständig vermeiden
möchten, verweisen Sie den Build über die Umgebungsvariable
`VERUM_LLVM_DIR` auf einen vorkompilierten LLVM-Baum (siehe
[Fehlerbehebung](#troubleshooting)).

#### rustup + Nightly installieren {#install-rustup-nightly}

Falls Sie `rustup` noch nicht installiert haben:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Sobald `rustup` installiert ist, liest `cargo` die Datei
`rust-toolchain.toml` aus dem Repository-Wurzelverzeichnis und lädt beim
ersten Build automatisch den richtigen Nightly-Kanal herunter — ein
manueller Schritt `rustup default nightly` ist nicht nötig. Die
Toolchain-Datei pinnt außerdem die passenden Komponenten (`rustfmt`,
`clippy`, `rust-src`, `rust-analyzer`), sodass die Editor-Integration ohne
zusätzliche Einrichtung funktioniert.

### 2. Mit Submodulen klonen {#2-clone-with-submodules}

Das Repository enthält gebündelte SMT-Solver-Quellen und einige weitere
native Abhängigkeiten als Git-Submodule. Klonen Sie mit `--recursive`,
damit diese mitgeladen werden:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Falls Sie bereits ohne `--recursive` geklont haben:

```bash
git submodule update --init --recursive
```

### 3. Verum-Compiler bauen & installieren {#3-build-install-the-verum-compiler}

Wählen Sie einen der beiden Wege — beide erzeugen dieselbe Binärdatei
und unterscheiden sich nur darin, ob `cargo` sie für Sie in `$PATH`
ablegt.

**Option A — `cargo install` (empfohlen):** legt die Binärdatei in
`~/.cargo/bin` ab (was `rustup` bereits zu Ihrem `$PATH` hinzufügt).

```bash
cargo install --path crates/verum_cli --force
```

`--force` überschreibt eine frühere Installation mit der frisch gebauten
Binärdatei; lassen Sie das Flag weg, wenn dies Ihr erster Lauf ist.

**Option B — `cargo build` + manuelle Installation:** belässt die
Binärdatei unter `target/release/` und überlässt es Ihnen, sie an den
gewünschten Ort zu kopieren.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Oder Variante ohne sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # oder ~/.zshrc
```

Beide Wege führen beim ersten Mal dieselben Schritte Ende-zu-Ende aus:

- gebündelte SMT-Solver werden kompiliert und statisch gelinkt;
- die native LLVM-Abhängigkeit wird automatisch im Baum gebaut und
  installiert (~30–60 Min. auf einem 4-Kern-Rechner, vollständig still bis
  auf Cargo-`warning:`-Zeilen);
- jedes Workspace-Crate wird mit dem vollständigen Standard-Feature-Satz
  kompiliert (`default = ["runtime", "embedded-aot", "embedded-studio"]`,
  wobei `runtime` die Features `parallel-compilation`, `incremental`,
  `profiling`, `verification`, `distributed-cache`, `redis-cache` und `ipfs`
  aktiviert).

Jede für Benutzer sichtbare Fähigkeit — einschließlich der eingebündelten
SMT-Engine (`verum_smt`), der eingebetteten LLVM-AOT-Codegenerierung
(`embedded-aot`) und des eingebetteten Verum Studio (`embedded-studio`) — ist
standardmäßig AKTIVIERT. Das Weglassen von `embedded-aot` oder
`embedded-studio` baut eine CLI ohne integrierte AOT-Kompilierung bzw. ohne
Studio, sodass bei Bedarf weiterhin Begleit-Binaries (`verum-aot` /
`verum-studio`) erforderlich sind.

Rechnen Sie mit **10–25 Minuten** für den Rust-Workspace selbst,
zusätzlich zum einmaligen LLVM-Build. Spätere Builds verwenden
unveränderte Abhängigkeiten wieder. Änderungen am Compiler oder an der
Standardbibliothek können das eingebettete Standardbibliotheks-Archiv neu
bauen, sodass ein inkrementeller Build weiterhin erhebliche Zeit in
Anspruch nehmen kann.

### 4. Überprüfen {#4-verify}

```bash
verum --version
verum info --all
```

Prüfen Sie, dass `verum info --all` die gelinkte LLVM-23.1.8-Version und die
Komponentenübersicht ausgibt.

### Benutzerdefinierte Cargo-Feature-Builds {#custom-cargo-feature-builds}

`verum_cli` definiert `default = ["runtime", "embedded-aot", "embedded-studio"]`,
wobei `runtime` die Features `parallel-compilation`, `incremental`,
`profiling`, `verification`, `distributed-cache`, `redis-cache` und `ipfs`
aktiviert. Die formale Verifikations-Engine (`verum_smt`) ist eine unbedingte
Abhängigkeit von `verum_cli`, während die LLVM-AOT-Codegenerierung
(`verum_codegen`, `verum_llvm`, `verum_llvm_sys`, `verum_compiler/aot`)
optional hinter `embedded-aot` und Verum Studio (`verum_workbench`) optional
hinter `embedded-studio` liegt. Das Weglassen von `embedded-aot` oder
`embedded-studio` baut eine CLI ohne integrierte AOT-Kompilierung bzw. ohne
Studio (was bei Nutzung dieser Workflows entsprechende Begleit-Binaries
`verum-aot` / `verum-studio` erfordert).

Um optionale Distributed-Cache-, Redis- und IPFS-Features wegzulassen,
während die integrierte AOT-Codegenerierung und Studio erhalten bleiben,
übergeben Sie `--no-default-features` und aktivieren Sie genau die
gewünschten Features:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Lassen Sie `embedded-aot` weg, wenn Sie gezielt eine reine Interpreter-Host-CLI
ohne LLVM wünschen, oder behalten Sie `embedded-aot` bei und verweisen Sie
mit `VERUM_LLVM_DIR` auf eine vorkompilierte LLVM-23.1.8-Installation, um den
In-Tree-LLVM-Build zu überspringen.

## Eine Version auswählen {#versioned-releases-once-tagged}

Öffnen Sie die [Verum-Releases](https://github.com/verum-lang/verum/releases) und wählen Sie eine feste Version im Format `vX.Y.Z`. Ein Zusatz wie `-rc.1` kennzeichnet eine Vorabversion. Der Build `dev` ändert sich laufend. Halten Sie für eine reproduzierbare Installation den genauen Tag, das Zieltripel und die Prüfsumme des Archivs fest.

Wenn das Release eine Datei `downloads.json` enthält, prüfen Sie, ob `channel` den Wert `stable` hat und `tag` der gewählten Version entspricht. Wählen Sie unter `downloads` Ihr Betriebssystem und die Prozessorarchitektur aus. Bei `experimental: true` bleibt die Plattformunterstützung auch in einer stabilen Version experimentell.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Laden Sie die unter `filename` genannte Datei herunter. Vergleichen Sie vor dem Entpacken ihre SHA-256-Prüfsumme mit `sha256` oder `SHA256SUMS`. `stdlib_sha256` bezeichnet die eingebettete Standardbibliothek. Der Bericht `<filename>.stdlib.json` dokumentiert die Archivprüfung, die Ausführung eines Skripts und die Diagnose für ein fehlerhaftes Skript.

## Installation überprüfen {#verify-the-install}

Vergleichen Sie die Version im `PATH` mit der Version, die Sie nach dem Entpacken geprüft haben. `verum info --all` zeigt die Compilerkomponenten, Funktionen und die eingebundene LLVM-Version an. Für einen kürzeren Bericht verwenden Sie `verum info --features` oder `verum info --llvm`.

```bash
verum --version
verum info --all
```

### Installationszustand prüfen {#check-installation-health}

Führen Sie `verum doctor` im Projektverzeichnis aus. Der Befehl prüft Installation, Caches, Inhaltsspeicher und Berechtigungssyntax. Er sucht `verum.lock` nur im aktuellen Verzeichnis. Fehlt die Datei, meldet `project_lockfile` den Status `pass` mit dem Hinweis, dass die Prüfung übersprungen wurde.

```bash
verum doctor
verum doctor --json --strict
```

Lesen Sie in Ihrer CI jede Zeile als eigenes JSON-Objekt ein. Jede Prüfung enthält `id`, `status` und `summary`, manchmal auch `hint`. Bei einer Warnung, etwa einer unlesbaren `verum.lock`, ist der Exitcode normalerweise `0`, mit `--strict` dagegen `1`. Eine fehlgeschlagene Prüfung liefert in beiden Fällen `2`.

[CLI-Zustandsprüfung und Diagnosen](/de/docs/tooling/cli#health-diagnostics-verum-doctor)

### Verifikations-Stack diagnostizieren {#diagnose-the-verification-stack}

`verum smt-info` zeigt verfügbare Engines, Funktionen und Strategien an. `verum smt-info --json` liefert ein einzelnes JSON-Objekt. Prüfen Sie bei einer fehlenden Funktion zuerst `engines` und `capabilities`. Der Befehl prüft keine Projektbeweise und zeigt keine Zeitlimits des Projekts an.

```bash
verum smt-info
verum smt-info --json
```

## Shell-Vervollständigungen {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — einmalig in ein beliebiges Verzeichnis in $fpath installieren
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` akzeptiert `bash`, `zsh`, `fish`, `powershell` und
`elvish`. Führen Sie `verum completions --help` aus, um zu prüfen,
welche Optionen von Ihrer installierten Binärdatei unterstützt werden.

## Cross-Kompilierung von Verum-Programmen {#cross-compiling-verum-programs}

Für Projekte überschreiben `--target`, `--target-cpu` und `--target-features` die jeweiligen Felder in `[llvm]` unabhängig voneinander. `[cross_compile]` legt weder Ziel noch Sysroot oder Linker fest.

Mit `--emit-obj` können Sie eine verschiebbare Objektdatei vor dem Linken untersuchen. Das WASI-Beispiel endet nach der Objektausgabe. Ein ausführbares Modul erfordert einen separaten Linkschritt mit passendem Startcode.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Ein statisches Bare-Metal-ELF benötigt ein Linkerskript und eine Startobjektdatei für das Board. Siehe [Cross-Kompilierung](/de/docs/tooling/build-system#cross-compilation).

## Projekt-Manifest (`verum.toml`) {#project-manifest-verum-toml}

Projekte verwenden ein `verum.toml`-Manifest (großgeschriebenes
`Verum.toml` wird auf Systemen mit Beachtung der Groß-/Kleinschreibung
ebenfalls akzeptiert). Der Abschnitt auf oberster Ebene heißt `[cog]`,
nicht `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# Beispiel: http = "1.0"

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

Weitere aktive Abschnitte umfassen `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (einschließlich `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` und `[debug]`. Nur die Felder, die Sie überschreiben,
müssen vorhanden sein; Standardwerte sind eingebaut.

Der Manifest-Parser akzeptiert außerdem `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]` sowie zukunftsgerichtete `[build]`-Schlüssel (`target`,
`opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), die derzeit
in der Codegenerierung wirkungslos sind — verwenden Sie `[profile.*]`,
`[llvm].target_triple` (oder das CLI-Flag `--target`) und `[linker].lto`
für aktive Optimierungs-, Ziel- und LTO-Steuerungen. Innerhalb von
`[build]` sind `strict_codegen` und `windows_subsystem` aktiv in die
Build-Pipeline eingebunden.

Das Pinnen einer bestimmten `verum`-Toolchain-Version innerhalb von
`verum.toml` wird nicht unterstützt — pinnen Sie stattdessen die Binärdatei
auf der Installationsebene.

## IDE-Integration {#ide-integration}

### VS Code {#vs-code}

Installieren Sie [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) über den Marketplace oder führen Sie den folgenden Befehl im Terminal aus. Sie benötigen VS Code 1.150 oder höher.

```bash
code --install-extension MaximSereda.verum-vscode
```

Die Erweiterung erkennt `verum` automatisch in `$PATH` und startet
`verum lsp` für jede `.vr`-Datei. Siehe
**[VS Code Extension](/de/docs/tooling/vscode-extension)** für die
vollständige Funktionsliste, Befehle, Konfiguration und Fehlerbehebung.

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

## Deinstallieren {#uninstall}

Entfernen Sie bei einer Archivinstallation den Pfad zu `verum-bin` aus `PATH`. Löschen Sie den Ordner erst, wenn er nur die entpackten Dateien enthält. Verwenden Sie bei einer Cargo-Installation `cargo uninstall verum_cli`. Prüfen Sie bei einer manuellen Kopie den Pfad und entfernen Sie nur diese Kopie.

Das Benutzerverzeichnis `~/.verum/` bleibt nach dem Entfernen des
Compilers erhalten. Es kann Einstellungen, Signaturschlüssel,
Verifikationsstatistiken, Caches (einschließlich kompilierter
Skript-Executables) und optionale mit `verum stdlib install`
installierte Standardbibliotheks-Quell-SDKs enthalten. Sichern Sie alle
benötigten Einstellungen oder Schlüssel, bevor Sie dieses Verzeichnis
löschen. Projektquelldateien liegen in ihren eigenen Verzeichnissen.

## Fehlerbehebung {#troubleshooting}

### `404: Not Found` bei der Release-Archiv-URL {#404-not-found-on-the-release-archive-url}

Prüfen Sie Tag und Dateinamen auf der [Release-Seite](https://github.com/verum-lang/verum/releases). Das Archiv kann auch bei vorhandenem Tag fehlen. In diesem Fall [kompilieren Sie Verum aus dem Quellcode](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Die Datei `rust-toolchain.toml` des Repositorys pinnt den Nightly-Kanal,
und `rustup` versucht beim ersten Build, ihn herunterzuladen. Falls der
Download fehlschlägt:

* Prüfen Sie, ob `rustup` installiert ist (`rustup --version`).
* Prüfen Sie, ob `rustup` `https://static.rust-lang.org` erreichen kann
  (Proxy- / Unternehmensfirewall-Probleme).
* Versuchen Sie eine manuelle Installation: `rustup toolchain install nightly`.

### Nativer Build schlägt unterwegs fehl {#native-build-fails-partway-through}

Der erste `cargo build` führt automatisch einen In-Tree-LLVM-Build aus.
Wenn er fehlschlägt, deutet dies meist auf eine fehlende Voraussetzung
hin und nicht auf einen Verum-Fehler. Häufige Fehler und was installiert
werden muss:

* `cmake: command not found` — installieren Sie CMake (3.20+) gemäß der
  plattformspezifischen Anleitung in Schritt 1.
* `ninja: command not found` — installieren Sie Ninja (oder verwenden
  Sie `gmake` / `make`; CMake fällt darauf zurück).
* `c++: command not found` / `error: invalid C++ compiler` — installieren
  Sie die C++-Toolchain der Plattform (`build-essential` auf
  Debian-Derivaten, `xcode-select --install` auf macOS,
  `mingw-w64-x86_64-gcc` aus MSYS2 unter Windows).
* `No space left on device` — der LLVM-Build benötigt ~50 GB
  temporären Festplattenspeicher; bereinigen Sie `target/` und
  `llvm/build/` und schaffen Sie Platz.
* Der Build bricht während des Linkens durch den OOM-Killer ab —
  setzen Sie `CMAKE_BUILD_PARALLEL_LEVEL=2` (oder niedriger) vor
  `cargo build`, um den Speicherverbrauch des parallelen Link-Schritts
  zu begrenzen.

Wenn LLVM die Installation abgeschlossen hat, der Build aber weiterhin
meckert:

```bash
ls llvm/install/bin/llvm-config   # sollte existieren
```

Ein fehlendes `llvm-config` nach dem automatischen Build bedeutet, dass
das Skript vorzeitig abgebrochen ist. Prüfen Sie `llvm/build.log` auf
die Ursache und führen Sie `cargo build` erneut aus, sobald Sie sie
behoben haben; der Build setzt dort fort, wo er angehalten hat.

### Den Build auf ein vorkompiliertes LLVM verweisen {#pointing-the-build-at-a-prebuilt-llvm}

Wenn Sie bereits einen Verum-kompatiblen LLVM-23.1.8-Baum besitzen (der der
Projekt-, Target- und `MinSizeRel`-Konfiguration in `llvm/llvm.toml`
entspricht), überspringen Sie den automatischen Build, indem Sie
`VERUM_LLVM_DIR` exportieren:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Geben Sie in `VERUM_LLVM_DIR` den absoluten Installationspfad an. Prüfen Sie, ob `bin/llvm-config --version` in diesem Verzeichnis genau `23.1.8` ausgibt. Header, statische Bibliotheken und Werkzeuge müssen aus derselben Version stammen. Für die externe Bitcode-Verarbeitung kann `VERUM_LLVM_BIN_DIR` ein separates Verzeichnis mit den passenden Versionen von `llvm-link`, `opt` und `llc` angeben.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Dieser Fehler benennt eine Abhängigkeit der heruntergeladenen
Host-Ausführungsdatei. Untersuchen Sie genau dieses Asset mit
`readelf --version-info` und `readelf -d`; es gibt kein festgelegtes
universelles glibc-Minimum für alle Rolling-Builds. Verwenden Sie einen
kompatiblen Host-Build oder [kompilieren Sie aus dem Quellcode](#build-from-source)
mit Ihrer System-Toolchain. Die aktuelle Release-Matrix enthält
GNU/Linux-Triples, kein separates musl-Asset. Eine glibc-Abhängigkeit
der Host-CLI ist zulässig; ihre Symbolversionen müssen der beworbenen
OS-Baseline entsprechen. Dies ist getrennt von der
[strikten No-libc-Anforderung für generierte AOT-Programme](/de/docs/architecture/no-libc-architecture).

### macOS: „kann nicht geöffnet werden, da der Entwickler nicht verifiziert werden kann“ {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Lassen Sie Gatekeeper aktiviert. Kann macOS den Entwickler nicht verifizieren, lesen Sie die [Hinweise von Apple](https://support.apple.com/en-us/102445). Bei unklarer Herkunft öffnen Sie die Datei nicht und [kompilieren Verum aus dem Quellcode](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Testen Sie die lokale Datei mit `./verum-bin/verum --version` oder in PowerShell mit `.\verum-bin\verum.exe --version`. Funktioniert der Aufruf, prüfen Sie die [PATH-Einstellungen](#staying-current).

### SMT-Verifikation läuft in ein Timeout {#smt-verification-times-out}

Erhöhen Sie das Timeout pro Verpflichtung in Ihrem Manifest:

```toml
[verify]
solver_timeout_ms = 10000
```

übergeben Sie ein höheres CLI-Timeout in Sekunden
(`verum verify --timeout 180`, Standard `120` s) oder annotieren Sie eine
einzelne Funktion mit `timeout` (in Millisekunden):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Unternehmens-Proxy blockiert den Download {#corporate-proxy-blocks-the-download}

`curl` berücksichtigt `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Dasselbe gilt für `cargo` / `rustup` — beide berücksichtigen die
Standard-Umgebungsvariable `HTTPS_PROXY` beim Abrufen von Crates und
Toolchains.

## Nächste Schritte {#next-steps}

- **[Hallo, Welt](/de/docs/getting-started/hello-world)** — Ihr erstes
  Programm schreiben und ausführen.
- **[Mentales Modell & Rosetta Stone](/de/docs/getting-started/mental-model)** —
  Syntax-Vergleichstabelle für Rust, TypeScript, Go und C++ sowie die
  fünf zentralen Paradigmenwechsel.
- **[Sprachtour](/de/docs/getting-started/tour)** — die wichtigsten
  Features im Zusammenhang.
- **[Projektstruktur](/de/docs/getting-started/project-structure)** —
  `verum.toml`, Module, Cog-Pakete, Workspace-Aufbau.
- **[CLI-Referenz](/de/docs/reference/cli-commands)** — jeder reale
  Unterbefehl und jedes Flag.
