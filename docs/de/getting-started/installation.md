---
sidebar_position: 1
title: Installation
description: "Verfügbarkeit einer stabilen Version prüfen, einen Dev-Build für Linux, macOS oder Windows installieren oder Verum aus dem Quellcode kompilieren."
locale: "de"
canonicalId: "getting-started/installation"
canonicalSha256: "a8d1af6d25f2885d"
slug: "/de/docs/getting-started/installation"
---

# Installation {#installation}

Verum wird als **einzelne Binärdatei** — `verum` — ausgeliefert, die den
Compiler, den Bytecode-Interpreter, das LLVM-AOT-Backend, den LSP-Server,
Studio, den Formatter und den Test-Runner enthält.

## Stabile Version {#stable-downloads}

Hier ist noch kein geprüftes Archiv einer stabilen Version verfügbar. Sie können einen [Dev-Build installieren](#quick-install-30-seconds) oder [Verum aus dem Quellcode kompilieren](#build-from-source).

## Schnellinstallation eines Dev-Builds {#quick-install-30-seconds}

Laden Sie eine tägliche vorkompilierte Binärdatei aus dem laufenden
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev)-Release
herunter und überprüfen Sie `verum --version`:

**macOS (Apple Silicon):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

**Linux (x86_64):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Benötigen Sie **Windows PowerShell**, **Linux ARM64**, **Intel macOS**
oder Befehle zur SHA-256-Prüfung? Springen Sie zu
**[Dev-Builds (Rolling Release)](#dev-builds-rolling-release)**.
Möchten Sie die Toolchain selbst kompilieren? Springen Sie zu
**[Aus dem Quellcode kompilieren](#build-from-source)**. Informationen zu
Anforderungen an gemeinsam genutzte Bibliotheken auf sauberen
OS-Installationen finden Sie unter
**[Abhängigkeitsstatus](#what-the-verum-binary-itself-links-against)**.

:::info{title="Täglich vorkompilierte Entwicklungs-Snapshots"}

Vorkompilierte Binärdateien werden über das fortlaufende
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev)-Release
veröffentlicht: Continuous Integration baut die gesamte Plattform-Matrix
täglich neu und verschiebt das einzelne `dev`-Tag auf den frisch gebauten
`main`-Commit. Dies sind aktuelle Entwicklungs-Snapshots, die sich von Tag
zu Tag ändern können. Siehe **[Dev-Builds](#dev-builds-rolling-release)**
unten.

Getaggte versionierte Archive (`verum-<tag>-<triple>.tar.gz`) werden über
den [Release-Workflow](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
veröffentlicht; siehe
**[Versionierte Releases](#versioned-releases-once-tagged)** unten für das
Archivlayout und die Prüfbefehle.
:::

## Unterstützte Plattformen {#supported-platforms}

Das Rolling-`dev`-Release baut jeden Tag **sechs** Target-Triples.
Fünf davon sind nicht-experimentell; Windows-on-ARM wird nach bestem
Bemühen gebaut und kann an manchen Tagen in den Assets fehlen.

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
| Embedded / Bare-Metal | Keine OS-Laufzeit | `Reset_Handler` |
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

## Dev-Builds (Rolling Release) {#dev-builds-rolling-release}

Der schnellste Weg, Verum zu installieren, besteht darin, eine
vorkompilierte Binärdatei aus dem fortlaufenden
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev)-Release
herunterzuladen. Sie müssen weder LLVM noch Verum kompilieren, um ein
heruntergeladenes Asset zu verwenden, aber seine
[Anforderungen an gemeinsam genutzte Bibliotheken](#what-the-verum-binary-itself-links-against)
gelten weiterhin.

**So funktioniert das `dev`-Release.** Ein GitHub-Actions-Job baut die
gesamte Sechs-Triple-Plattform-Matrix **einmal täglich (06:00 UTC)** —
und bei Bedarf nach einem wichtigen Fix — neu, verschiebt dann das
einzelne `dev`-Tag auf den gebauten Commit und ersetzt jedes Asset. Das
Release enthält somit stets die Binärdateien eines aktuellen
`main`-Commits, täglich aktualisiert.

:::caution{title="Dies sind Entwicklungs-Snapshots"}
Die `dev`-Binärdateien folgen der Spitze von `main` und können ihr
Verhalten von Tag zu Tag ändern. Sie eignen sich ideal, um die Sprache
auszuprobieren und ihren Fortschritt zu verfolgen, während ein
Quellcode-Build auf einem bestimmten Commit einen gepinnten Referenzpunkt
für ein Projekt liefert. Entwicklungs-Snapshots bieten keine Garantie auf
Abwärtskompatibilität zwischen Builds.
:::

Jeder Lauf veröffentlicht pro Triple ein `verum-dev-<triple>.tar.gz`-Archiv
(Linux / macOS) bzw. `verum-dev-<triple>.zip`-Archiv (Windows) sowie eine
passende `.sha256`-Datei. Die darin enthaltene Binärdatei ist die
[oben](#what-the-verum-binary-itself-links-against) beschriebene
`verum`-Toolchain.

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Für Linux ARM64 ersetzen Sie in jeder URL `x86_64-unknown-linux-gnu` →
`aarch64-unknown-linux-gnu`.

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper setzt heruntergeladene Binärdateien unter Quarantäne; xattr entfernen:
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Für Intel macOS ersetzen Sie `aarch64-apple-darwin` → `x86_64-apple-darwin`.

### Windows (x64) {#windows-x64}

Laden Sie `verum-dev-x86_64-pc-windows-msvc.zip` und die zugehörige
`.sha256`-Datei aus dem
[`dev`-Release](https://github.com/verum-lang/verum/releases/tag/dev)
herunter, prüfen Sie die Prüfsumme und legen Sie `verum.exe` in Ihrem
`PATH` ab:

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# Prüfen (die beiden Hashes vergleichen):
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# $env:USERPROFILE\verum zum PATH hinzufügen, danach:
verum --version
```

Windows-on-ARM (`aarch64-pc-windows-msvc`) wird nach bestem Bemühen
gebaut und kann an manchen Tagen fehlen — weichen Sie auf einen
Quellcode-Build (über WSL2) aus, falls das Asset fehlt.

### Aktuell bleiben {#staying-current}

Es gibt keinen `verum upgrade`-Befehl. Um auf den neuesten Dev-Build zu
wechseln, laden Sie das Archiv für Ihre Plattform erneut herunter und
ersetzen Sie die Binärdatei direkt — die oben genannten `dev`-URLs lösen
stets auf den neuesten täglichen Build auf. Bereits laufende Prozesse
behalten ihren alten Inode offen, bis sie neu gestartet werden.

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
  kompiliert (`verification`, `parallel-compilation`, `incremental`,
  `profiling`, `distributed-cache`, `redis-cache`, `ipfs`).

Jede für Benutzer sichtbare Fähigkeit ist standardmäßig AKTIVIERT — es
gibt kein `--features verification`-Opt-in, das man sich merken müsste.
Deaktivieren Sie einzelne Features nur dann, wenn Sie einen konkreten
Grund haben, eine eingeschränkte Binärdatei auszuliefern (z. B.
`--no-default-features --features parallel-compilation` für einen Build
ohne Verifikation).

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

Prüfen Sie, dass `verum info --all` die gelinkte LLVM-21.x-Version und die
Komponentenübersicht ausgibt.

### Benutzerdefinierte Cargo-Feature-Builds {#custom-cargo-feature-builds}

Der Standard-Build aktiviert jede optionale CLI-Fähigkeit
(`parallel-compilation`, `incremental`, `profiling`, `verification`,
`distributed-cache`, `redis-cache`, `ipfs`). Sowohl das LLVM-Codegen-Backend
als auch die formale Verifikations-Engine (`verum_smt`) sind unbedingte
Abhängigkeiten von `verum_cli`. Um optionale Cache- oder IPFS-Features in
einem minimalen Quellcode-Build wegzulassen, übergeben Sie
`--no-default-features` und aktivieren Sie nur die benötigten Features:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

Um den In-Tree-LLVM-Build bei der Kompilierung aus dem Quellcode zu
überspringen, verweisen Sie über `VERUM_LLVM_DIR` auf eine vorkompilierte
LLVM-21-Installation oder installieren Sie ein vorkompiliertes `dev`-Archiv.

## Eine Version auswählen {#versioned-releases-once-tagged}

Öffnen Sie die [Verum-Releases](https://github.com/verum-lang/verum/releases) und wählen Sie eine feste Version im Format `vX.Y.Z`. Ein Zusatz wie `-rc.1` kennzeichnet eine Vorabversion. Der Build `dev` ändert sich laufend. Halten Sie für eine reproduzierbare Installation den genauen Tag, das Zieltripel und die Prüfsumme des Archivs fest.

Wenn das Release eine Datei `downloads.json` enthält, prüfen Sie, ob `channel` den Wert `stable` hat und `tag` der gewählten Version entspricht. Wählen Sie unter `downloads` Ihr Betriebssystem und die Prozessorarchitektur aus. Bei `experimental: true` bleibt die Plattformunterstützung auch in einer stabilen Version experimentell.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Laden Sie die unter `filename` genannte Datei herunter. Vergleichen Sie vor dem Entpacken ihre SHA-256-Prüfsumme mit `sha256` oder `SHA256SUMS`. `stdlib_sha256` bezeichnet die eingebettete Standardbibliothek. Der Bericht `<filename>.stdlib.json` dokumentiert die Archivprüfung, die Ausführung eines Skripts und die Diagnose für ein fehlerhaftes Skript.

## Installation überprüfen {#verify-the-install}

```bash
$ verum --version
verum <version>
```

Für vollständige Build-, Backend- und Feature-Details verwenden Sie
`verum info --all`:

```bash
$ verum info --all
Verum Compiler Information
==================================================
Version: <version>
Repository: https://github.com/verum-lang/verum

Features:
  ✓ Refinement types with SMT verification
  ✓ CBGR memory management (<15ns design target)
  ✓ Bidirectional type checking
  ✓ Stream comprehensions
  ✓ Context system (DI)

LLVM Backend:
  Version: 21.x.y
  Bindings: verum_llvm (in-tree fork)

Components:
  Lexer: verum_lexer v<version>
  Parser: verum_parser v<version>
  Type Checker: verum_types v<version>
  Proof Engine: Verum formal verifier v<version>
  CBGR Runtime: verum_cbgr v<version>

Usage:
  Project commands: verum build, verum run, verum test
  Single file commands: verum run <file.vr>, verum check <file.vr>
  For help: verum --help
```

`verum info --features` und `verum info --llvm` grenzen die Ausgabe bei
Bedarf auf genau einen Bereich ein.

### Installationszustand prüfen {#check-installation-health}

```bash
verum doctor
```

Dies prüft die Compiler-Version, das Benutzerverzeichnis, Caches, den
Content-Store, die Berechtigungsgrammatik und, falls vorhanden, das
Projekt-Lockfile. Verwenden Sie `verum doctor --json` für einen
maschinenlesbaren Bericht. Siehe
[CLI-Zustandsprüfung und Diagnosen](/de/docs/tooling/cli#health-diagnostics-verum-doctor).

### Verifikations-Stack diagnostizieren {#diagnose-the-verification-stack}

Verwenden Sie **`verum smt-info`** für Solver-Diagnosen:

```bash
verum smt-info
```

Es meldet die Verfügbarkeit der SMT-Solver, das Fallback-Routing und die
aktuelle Timeout-Konfiguration pro Modul. Wenn die Verfeinerungsvalidierung
oder `@verify(formal)`-Verpflichtungen Probleme bereiten, beginnen Sie
hier.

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

Der Compiler akzeptiert das Flag `--target <triple>` bei `verum build`,
das das Triple direkt an den LLVM-Codegenerator durchreicht:

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

Die CLI bietet keine Befehle `verum target list`, `verum target add` oder
`verum sdk install`. Was dies in der Praxis bedeutet:

- Der Triple-String wird von der CLI nicht validiert — Sie erhalten
  Fehler von LLVM, wenn Sie ein Triple übergeben, das das Backend nicht
  kennt.
- Das abschließende Linken erfordert Plattform-Werkzeuge (`ld`, `lld`
  oder den Linker der jeweiligen Plattform) sowie jedes SDK/Sysroot, das
  dieses Target benötigt. Diese werden nicht von `verum` bereitgestellt;
  installieren Sie sie über Ihren System-Paketmanager oder das übliche
  Cross-Compile-Setup.
- Für Embedded / WASM setzen Sie `[cross_compile]` und `[llvm]` in Ihrer
  `verum.toml` (siehe unten), um die Ziel-CPU und Ziel-Features
  festzulegen.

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
target_triple  = "x86_64-unknown-linux-gnu"  # optional — überschreibt Host
target_cpu     = "native"
target_features = []

[build]
# Stellschrauben zur Bauzeit
```

Weitere reale Abschnitte: `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]`, `[debug]`. Nur die Felder, die Sie überschreiben,
müssen vorhanden sein; Standardwerte sind eingebaut.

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

Entfernen Sie den Compiler mit der Methode, mit der Sie ihn installiert
haben:

```bash
# Mit cargo install installiert:
cargo uninstall verum_cli

# Nach /usr/local/bin kopiert:
sudo rm /usr/local/bin/verum
```

Das Benutzerverzeichnis `~/.verum/` bleibt nach dem Entfernen des
Compilers erhalten. Es kann Einstellungen, Signaturschlüssel,
Verifikationsstatistiken, Caches (einschließlich kompilierter
Skript-Executables) und optionale mit `verum stdlib install`
installierte Standardbibliotheks-Quell-SDKs enthalten. Sichern Sie alle
benötigten Einstellungen oder Schlüssel, bevor Sie dieses Verzeichnis
löschen. Projektquelldateien liegen in ihren eigenen Verzeichnissen.

## Fehlerbehebung {#troubleshooting}

### `404: Not Found` bei der Release-Archiv-URL {#404-not-found-on-the-release-archive-url}

Wenn eine **versionierte** URL (`.../releases/download/<tag>/...`)
einen 404-Fehler liefert, existiert für dieses Tag kein Release. Verwenden
Sie stattdessen einen **[Dev-Build](#dev-builds-rolling-release)** oder
einen **[Quellcode-Build](#build-from-source)**.

Wenn eine **dev**-URL (`.../releases/download/dev/verum-dev-<triple>...`)
einen 404-Fehler liefert, prüfen Sie, ob das Triple im Dateinamen exakt
Ihrer Plattform entspricht (z. B. `x86_64-unknown-linux-gnu`, nicht
`linux-x86_64`) — die Asset-Namen verwenden vollständige
LLVM-Target-Triples. Das experimentelle Asset
`aarch64-pc-windows-msvc` kann an einem Tag, an dem sein Build-Zweig
fehlgeschlagen ist, auch tatsächlich fehlen; weichen Sie auf einen
Quellcode-Build aus.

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

Wenn Sie bereits einen Verum-kompatiblen LLVM-21-Baum besitzen (der der
Projekt-, Target- und `MinSizeRel`-Konfiguration in `llvm/llvm.toml`
entspricht), überspringen Sie den automatischen Build, indem Sie
`VERUM_LLVM_DIR` exportieren:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Das Verzeichnis muss `bin/llvm-config` enthalten; der Build prüft beim
Start die Major-Version und lehnt alles ab, was älter als 21 ist.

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

Gatekeeper blockiert unsignierte heruntergeladene Binärdateien. Entfernen
Sie das Quarantäne-Attribut:

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

Die Binärdatei befindet sich nicht in `$PATH`. Installieren Sie sie
entweder erneut nach `/usr/local/bin` (was unter Linux wie macOS im
Standard-`$PATH` liegt) oder fügen Sie das verwendete Verzeichnis
hinzu:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### SMT-Verifikation läuft in ein Timeout {#smt-verification-times-out}

Erhöhen Sie das Timeout pro Verpflichtung in Ihrem Manifest:

```toml
[verify]
solver_timeout_ms = 10000
```

oder für eine einzelne Funktion:

```verum
@verify(formal, timeout_ms = 10000)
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
