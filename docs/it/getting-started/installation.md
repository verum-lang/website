---
sidebar_position: 1
title: Installazione
description: "Verifica la disponibilità delle versioni stabili, installa una build dev per Linux, macOS o Windows oppure compila Verum dai sorgenti."
locale: "it"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/it/docs/getting-started/installation"
---

# Installazione {#installation}

Verum viene distribuito come **singolo binario** — `verum` — che contiene
il compilatore, l'interprete di bytecode, il backend LLVM AOT, il server LSP,
Studio, il formattatore e il runner dei test.

## Download stabili {#stable-downloads}

Su questa pagina non è ancora elencato alcun download verificato di una versione stabile. Puoi provare una [build dev](#quick-install-30-seconds) oppure [compilare dai sorgenti](#build-from-source).

## Scaricare una build di sviluppo {#quick-install-30-seconds}

Apri la [release dev](https://github.com/verum-lang/verum/releases/tag/dev). Usa la [tabella delle piattaforme](#supported-platforms) per individuare l'archivio adatto al computer che eseguirà Verum. Scarica l'archivio e il corrispondente file `.sha256` in una cartella vuota. Mantieni invariati entrambi i nomi di file.

Vai ai passaggi di verifica per [Linux](#linux-x8664), [macOS](#macos-apple-silicon) o [Windows](#windows-x64). Gli stessi passaggi valgono per i [download stabili](#stable-downloads).

La build `dev` è programmata quotidianamente alle 06:00 UTC e può essere avviata anche manualmente. Una piattaforma può risultare assente se la relativa build è fallita. I file cambiano sotto lo stesso tag, quindi usa una [versione fissa](#versioned-releases-once-tagged) se hai bisogno di riprodurre l'installazione.

:::tip{title="Verifica la tua installazione in 30 secondi"}
Una volta estratto o compilato `verum`, esegui questi tre comandi per verificare che toolchain, risolutore SMT integrato e interprete siano pronti:

```bash
verum --version              # conferma la versione attiva del binario
verum doctor                 # controlla toolchain, archivio della stdlib e stato dell'ambiente
verum run --interp hello.vr  # esegue uno script minimale (vedi Hello World)
```

Usa `verum doctor --strict` in CI per fallire in caso di avvisi, oppure `verum doctor --json` per un output leggibile dalle macchine.
:::

## Piattaforme supportate {#supported-platforms}

Su Linux, esegui `uname -m`. Scegli `x86_64` per x64 e `aarch64` per ARM64. Su macOS, controlla il chip o processore in **Informazioni su questo Mac**. Su Windows, controlla **Tipo sistema** in **Impostazioni → Sistema → Informazioni**. Windows ARM64 è sperimentale.

| Piattaforma | Target triple | Build dev |
|-------------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Quotidiana |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Quotidiana |
| macOS Apple Silicon | `aarch64-apple-darwin` | Quotidiana |
| macOS Intel | `x86_64-apple-darwin` | Quotidiana |
| Windows x64 | `x86_64-pc-windows-msvc` | Quotidiana |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Sperimentale |
| Linux musl / altro | — | Compila dai sorgenti |

Qualsiasi configurazione al di fuori di questa matrice richiede una [compilazione dai sorgenti](#build-from-source).

### A cosa si collega il binario `verum` stesso {#what-the-verum-binary-itself-links-against}

La **CLI `verum` host e il relativo interprete possono usare libc e le librerie
di sistema di base**. Il requisito di distribuzione è che lo strumento scaricato
venga eseguito su un'installazione pulita del sistema operativo target supportato
e documentato, senza librerie di terze parti installate separatamente. Il rigoroso
contratto senza libc si applica ai [programmi AOT generati](#what-programs-compiled-by-verum-build-link-against).

Il [workflow riutilizzabile di build dei binari](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
usa target host standard Rust GNU/Linux e MSVC/Windows. Non stabilisce una
versione minima universale di glibc né dimostra la portabilità su sistemi
puliti. Le dipendenze devono essere verificate esattamente sull'asset:

| Piattaforma | Controllo di compatibilità CLI |
|-------------|--------------------------------|
| Linux | Confronta l'interprete ELF, le librerie `NEEDED` e le versioni dei simboli (`readelf -l`, `readelf -d`, `readelf --version-info`) con la baseline della distribuzione supportata. |
| macOS | Controlla gli import di `otool -L` e il deployment target. Le librerie di sistema possono essere usate; non devono essere richiesti percorsi Homebrew esterni su un'installazione pulita. |
| Windows | Controlla gli import PE (`dumpbin /imports`) rispetto alla baseline Windows supportata. L'uso della CRT è consentito per la CLI, ma va verificata la disponibilità di ogni componente runtime importato. |

I risultati sulle dipendenze specifici di una release appartengono al
[rapporto di ispezione degli artefatti](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
che identifica i download ispezionati. Gli asset rolling possono cambiare;
verifica l'esatto binario che intendi distribuire. Un eseguibile impacchettato
da solo non dimostra la compatibilità con un sistema operativo pulito.

Gli import Homebrew assoluti violano il requisito per un macOS pulito. Su Linux,
confronta le versioni richieste dei simboli glibc e le altre librerie condivise
con la distribuzione target. Su Windows, verifica la disponibilità della CRT sulla
baseline supportata; richiedere un'installazione separata di un redistributable
viola il requisito di distribuzione.

Le compilazioni dai sorgenti richiedono gli strumenti host elencati [più avanti](#build-from-source);
tali strumenti di compilazione non sono un requisito di runtime per l'utente finale. La
[pagina di architettura](/it/docs/architecture/no-libc-architecture) separa i
controlli di compatibilità della CLI dai controlli rigorosi sui programmi AOT generati.

Il backend SMT è incluso nel binario e instradato tramite profili di capability
([instradamento SMT](/it/docs/verification/smt-routing)); per i flussi di lavoro
predefiniti non è richiesta alcuna installazione separata di risolutori. Installa
i dimostratori esterni selezionati quando esegui `verum audit --external-prover-replay`.
La selezione predefinita è Lean 4, Coq / Rocq e Isabelle/HOL.
[Verifica tramite dimostratori esterni](/it/docs/architecture/external-prover-verification)

### A cosa si collegano i programmi compilati con `verum build` {#what-programs-compiled-by-verum-build-link-against}

I programmi AOT generati devono rispettare questi rigorosi confini di runtime:

| Target | Confine di runtime richiesto | Punto di ingresso |
|--------|------------------------------|-------------------|
| Linux | Syscall dirette al kernel, senza libc | `_start` |
| macOS | `libSystem.B.dylib`; i framework GPU usati esplicitamente aggiungono dipendenze | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, nessuna MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Syscall dirette al kernel, senza libc | `_start` |
| Embedded / bare-metal | Nessun runtime OS | Definito dalla scheda (`ENTRY` nello script del linker o `[linker].entry_point`) |
| WASM-WASI | Import host WASI | `_start` |

`NoLibcConfig` descrive la configurazione del linker nativo, ma alcuni
collegamenti del driver del compilatore possono ancora utilizzare librerie
predefinite e i percorsi terminali conservano lavoro di migrazione specifico per
target. La stampa numerica ordinaria utilizza un formattatore proprietario e un
writer comune consapevole del target; controlli mirati sul codice generato non
certificano ogni percorso runtime o binario pubblicato. Selezionare AOT o
`--static-link` quindi non dimostra la conformità senza libc. Verifica l'output
effettivo usando la [procedura di verifica](/it/docs/architecture/no-libc-architecture#5-verification-procedure).
Affermare che un ELF sia statico richiede di ispezionare l'ELF prodotto, non di
estrapolare da un target triple o da una compilazione riuscita.

## Verificare ed estrarre l'archivio {#dev-builds-rolling-release}

Apri un terminale nella cartella contenente i due file. Esegui il blocco per il tuo sistema. Controlla lo SHA-256 e il nome file dell'archivio, estrae in una nuova cartella `verum-bin` ed esegue direttamente quella copia. Ciò evita di testare accidentalmente una copia più vecchia presente su `PATH`.

Se il checksum fallisce, fermati. Scarica nuovamente entrambi i file dalla stessa release. Un checksum corrispondente verifica l'integrità del file. Non può stabilire chi abbia pubblicato i file.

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

### Attivare e aggiornare Verum {#staying-current}

Per un archivio stabile, `--version` dovrebbe stampare il tag senza la `v` iniziale, ad esempio `verum X.Y.Z`. Per usare `verum` da qualsiasi directory, aggiungi il percorso assoluto di `verum-bin` a `PATH` e apri un nuovo terminale.

Verifica con `command -v verum` su Linux o macOS, oppure `Get-Command verum -All` in PowerShell. Se compare prima una copia diversa, correggi l'ordine delle directory in `PATH` ed esegui nuovamente `verum --version`.

Per aggiornare, ripeti i controlli in una nuova cartella e cambia `PATH` dopo che il nuovo eseguibile funziona.

## Compilazione dai sorgenti {#build-from-source}

Questo percorso compila la toolchain in autonomia. Usalo per piattaforme al di
fuori della [matrice precompilata](#supported-platforms), per un riferimento
stabile fissato o per lavorare sul compilatore. Il compilatore Verum è scritto
nel linguaggio host e utilizza funzionalità instabili che richiedono la
toolchain **nightly**. Dopo aver installato i prerequisiti host qui sotto,
`cargo build` gestisce la compilazione del compilatore e la preparazione di LLVM.
Questa automazione della build non implica che l'eseguibile risultante sia privo
di dipendenze da librerie condivise.

### 1. Installa i prerequisiti {#1-install-prerequisites}

La compilazione di Verum richiede soltanto una toolchain Rust e gli strumenti
standard essenziali per C/C++ — `cargo build` scaricherà e compilerà tutto il
resto (inclusa la compilazione dai sorgenti di LLVM) automaticamente al primo
avvio.

| Strumento | Versione | Note |
|-----------|----------|------|
| **Rust nightly** | Il canale esatto fissato in [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` legge il file della toolchain e scarica automaticamente la nightly corretta la prima volta che compili. |
| **Compilatore C++** | clang 12+, gcc 9+ oppure MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | consigliato (funziona anche Make) | Compilazioni significativamente più veloci. |
| **Git** | 2.30+ | Usato per il recupero dei submodule e delle dipendenze native clonate automaticamente. |
| **Disco** | ~50 GB liberi | Gran parte è stato temporaneo della compilazione; l'albero finale si assesta intorno a ~3 GB. |
| **RAM** | 16 GB consigliati | Il picco nella fase di link richiede ~12–14 GB. |

#### Installazione per piattaforma {#per-platform-install}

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
xcode-select --install        # Toolchain C/C++ di Apple
brew install cmake ninja git zstd
```

Gli Apple Command Line Tools forniscono `clang`, `make`, `ar`, ecc.;
Homebrew fornisce il resto. macOS include già `git` e `curl`.

**Windows:**

Le compilazioni MSVC native non sono supportate dagli script di build nativi nel
repository. Usa **WSL2** con una delle ricette Linux sopra (consigliato) oppure
**MSYS2 / Git-Bash** con questi pacchetti:

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Se vuoi evitare del tutto la compilazione in-tree di LLVM su Windows, punta la
build verso un albero LLVM precompilato tramite la variabile d'ambiente
`VERUM_LLVM_DIR` (vedi [risoluzione dei problemi](#troubleshooting)).

#### Installa rustup + nightly {#install-rustup-nightly}

Se non hai ancora `rustup`:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Una volta installato `rustup`, `cargo` legge `rust-toolchain.toml` dalla radice
del repository e scarica automaticamente il canale nightly corretto la prima
volta che compili — non è necessario alcun comando manuale
`rustup default nightly`. Il file della toolchain fissa anche i componenti giusti
(`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`) in modo che l'integrazione
con l'editor funzioni senza configurazioni aggiuntive.

### 2. Clona con i submodule {#2-clone-with-submodules}

Il repository include i sorgenti dei risolutori SMT e alcune altre dipendenze
native come submodule Git. Clona con `--recursive` per includerli:

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Se hai già clonato senza `--recursive`:

```bash
git submodule update --init --recursive
```

### 3. Compila e installa il compilatore Verum {#3-build-install-the-verum-compiler}

Scegli uno dei due percorsi — producono lo stesso binario, differiscono solo
per il fatto che `cargo` lo inserisca o meno nel tuo `$PATH`.

**Opzione A — `cargo install` (consigliata):** posiziona il binario in
`~/.cargo/bin` (che `rustup` aggiunge già al tuo `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` sovrascrive un'installazione precedente con il binario appena
compilato; ometti il flag se è la tua prima esecuzione.

**Opzione B — `cargo build` + installazione manuale:** mantiene il binario sotto
`target/release/` e ti consente di copiarlo dove preferisci.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Oppure, variante senza sudo:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # o ~/.zshrc
```

Entrambi i percorsi svolgono lo stesso lavoro end-to-end la prima volta:

- i risolutori SMT inclusi vengono compilati e collegati staticamente;
- la dipendenza nativa LLVM viene compilata e installata in-tree
  automaticamente (~30–60 min su una macchina a 4 core, completamente silenziosa
  tranne le righe `warning:` di cargo);
- ogni crate del workspace viene compilata con l'intero set di feature
  predefinite (`default = ["runtime", "embedded-aot", "embedded-studio"]`,
  dove `runtime` abilita `parallel-compilation`, `incremental`, `profiling`,
  `verification`, `distributed-cache`, `redis-cache` e `ipfs`).

Ogni funzionalità visibile all'utente — inclusi il motore SMT integrato
(`verum_smt`), la generazione di codice AOT LLVM incorporata (`embedded-aot`)
e Verum Studio incorporato (`embedded-studio`) — è ATTIVA per impostazione
predefinita. Omettere `embedded-aot` o `embedded-studio` compila una CLI priva
di compilazione AOT o Studio integrati, rendendo necessari i rispettivi binari
ausiliari `verum-aot` / `verum-studio` se utilizzi comunque tali funzionalità.

Prevedi **10–25 minuti** per il workspace Rust stesso, oltre alla compilazione
una tantum di LLVM. Le compilazioni successive riutilizzano le dipendenze
invariate. Modifiche al compilatore o alla libreria standard possono ricostruire
l'archivio della libreria standard incorporato, quindi una build incrementale
può comunque richiedere tempo considerevole.

### 4. Verifica {#4-verify}

```bash
verum --version
verum info --all
```

Verifica che `verum info --all` stampi la versione LLVM 23.1.8 collegata e il
riepilogo dei componenti.

### Compilazioni con feature Cargo personalizzate {#custom-cargo-feature-builds}

`verum_cli` definisce `default = ["runtime", "embedded-aot", "embedded-studio"]`,
dove `runtime` abilita `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache` e `ipfs`. Il motore di
verifica formale (`verum_smt`) è una dipendenza incondizionata di `verum_cli`,
mentre il codegen LLVM AOT (`verum_codegen`, `verum_llvm`, `verum_llvm_sys`,
`verum_compiler/aot`) è opzionale dietro `embedded-aot` e Verum Studio
(`verum_workbench`) è opzionale dietro `embedded-studio`. Omettere `embedded-aot`
o `embedded-studio` compila una CLI senza compilazione AOT o Studio integrati
(richiedendo i rispettivi binari affiancati `verum-aot` / `verum-studio` se si
usano tali flussi di lavoro).

Per omettere le feature opzionali della cache distribuita, Redis e IPFS
mantenendo al contempo il codegen AOT e Studio integrati, passa
`--no-default-features` e abilita esattamente le feature desiderate:

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Escludi `embedded-aot` se desideri intenzionalmente una CLI host solo
interprete senza LLVM, oppure mantieni `embedded-aot` e punta `VERUM_LLVM_DIR`
a un'installazione precompilata di LLVM 23.1.8 per saltare la compilazione
in-tree di LLVM.

## Scegli una release {#versioned-releases-once-tagged}

Apri le [release di Verum](https://github.com/verum-lang/verum/releases) e seleziona una versione fissa come `vX.Y.Z`. I tag con un suffisso come `-rc.1` identificano le prerelease. La build `dev` cambia nel tempo. Per un'installazione riproducibile, annota il tag esatto, il target triple e il checksum dell'archivio.

Quando la release include `downloads.json`, verifica che `channel` sia `stable` e che `tag` corrisponda alla versione selezionata. In `downloads`, scegli la voce per il tuo OS e la tua CPU. Una voce con `experimental: true` ha comunque supporto sperimentale, anche in una release stabile.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Scarica il file indicato da `filename`. Confronta il suo SHA-256 con `sha256` o `SHA256SUMS` prima di estrarlo. `stdlib_sha256` identifica la libreria standard incorporata nell'eseguibile. Il report del pacchetto `<filename>.stdlib.json` registra i controlli dell'archivio, l'esecuzione dello script e la diagnostica per uno script non valido.

## Verifica l'installazione {#verify-the-install}

Confronta la versione ora presente su `PATH` con quella controllata dopo l'estrazione. `verum info --all` elenca i componenti del compilatore, le feature e la versione LLVM collegata. Usa `--features` o `--llvm` con `verum info` per un report più breve.

```bash
verum --version
verum info --all
```

### Controlla lo stato dell'installazione {#check-installation-health}

Esegui `verum doctor` nella directory del progetto. Controlla l'installazione, le cache, il content store e la sintassi dei permessi. Legge `verum.lock` solo nella directory corrente. Senza quel file, `project_lockfile` segnala un esito positivo con una nota che il controllo è stato saltato.

```bash
verum doctor
verum doctor --json --strict
```

Per la CI, analizza un oggetto JSON per riga. Ogni controllo ha `id`, `status` e `summary`, e può includere un `hint`. Un avviso come un lockfile illeggibile lascia normalmente il codice di uscita a `0`. Con `--strict` diventa `1`. Un controllo fallito restituisce `2` in entrambe le modalità.

[Stato e diagnostica della CLI](/it/docs/tooling/cli#health-diagnostics-verum-doctor)

### Diagnostica dello stack di verifica {#diagnose-the-verification-stack}

Esegui `verum smt-info` per ispezionare motori, capacità e strategie disponibili. `verum smt-info --json` restituisce un singolo oggetto JSON. Controlla `engines` e `capabilities` prima di indagare su una funzionalità mancante. Questo report non controlla le prove di un progetto né mostra le sue impostazioni di timeout.

```bash
verum smt-info
verum smt-info --json
```

## Completamento della shell {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — installa una volta in qualsiasi directory presente in $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` accetta uno qualsiasi tra `bash`, `zsh`, `fish`,
`powershell` ed `elvish`. Esegui `verum completions --help` per verificare
le scelte supportate dal binario installato.

## Cross-compilazione di programmi Verum {#cross-compiling-verum-programs}

Nei progetti, `--target`, `--target-cpu` e `--target-features` sovrascrivono separatamente i campi corrispondenti di `[llvm]`. La sezione `[cross_compile]` non seleziona destinazione, sysroot o linker.

Usa `--emit-obj` per esaminare un oggetto rilocabile prima del linking. L’esempio per WASI termina alla generazione dell’oggetto. Un modulo eseguibile richiede una fase di linking separata con il codice di avvio adatto.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Un ELF statico senza sistema operativo richiede uno script del linker e un file oggetto di avvio specifici della scheda. Vedi [Cross-compilazione](/it/docs/tooling/build-system#cross-compilation).

## Manifest del progetto (`verum.toml`) {#project-manifest-verum-toml}

I progetti usano un manifest `verum.toml` (anche la forma con iniziale
maiuscola `Verum.toml` è accettata sui filesystem case-sensitive). La sezione
di livello superiore è `[cog]`, non `[verum]`:

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# esempio: http = "1.0"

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

Altre sezioni attive includono `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[linker]` (incluso `[linker].lto = "thin" | "full"`), `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` e `[debug]`. Devono essere presenti solo i campi che
sovrascrivi; i valori predefiniti sono integrati.

Il parser del manifest accetta anche `[optimization]`, `[lto]`, `[pgo]`,
`[cross_compile]` e chiavi `[build]` predisposte per sviluppi futuri (`target`,
`opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), che al momento sono
inerti nella generazione di codice — usa `[profile.*]`, `[llvm].target_triple`
(o `--target` da CLI) e `[linker].lto` per i controlli attivi di
ottimizzazione, target e LTO. All'interno di `[build]`, `strict_codegen` e
`windows_subsystem` sono collegati attivamente alla pipeline di build.

Fissare una versione specifica della toolchain `verum` all'interno di
`verum.toml` non è supportato — fissa il binario a livello di installazione.

## Integrazione con gli IDE {#ide-integration}

### VS Code {#vs-code}

Installa [Verum per VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) dal Marketplace oppure esegui il comando seguente in un terminale. L'estensione richiede VS Code 1.150 o successivo.

```bash
code --install-extension MaximSereda.verum-vscode
```

L'estensione rileva automaticamente `verum` su `$PATH` e avvia `verum lsp`
su qualsiasi file `.vr`. Consulta **[Estensione VS Code](/it/docs/tooling/vscode-extension)**
per l'elenco completo delle funzionalità, i comandi, la configurazione e la
risoluzione dei problemi.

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

## Disinstallazione {#uninstall}

Per un'installazione da archivio, rimuovi il percorso a `verum-bin` da `PATH`. Verifica che la cartella contenga solo i file estratti prima di eliminarla. Per un'installazione tramite Cargo, usa `cargo uninstall verum_cli`. Se hai copiato il binario manualmente, controlla il suo percorso e rimuovi solo quella copia.

La directory utente `~/.verum/` rimane dopo la rimozione del compilatore.
Può contenere impostazioni, chiavi di firma, statistiche di verifica, cache
(inclusi gli eseguibili di script compilati) ed eventuali SDK sorgente della
libreria standard installati con `verum stdlib install`. Conserva tutte le
impostazioni o le chiavi necessarie prima di eliminare quella directory. I file
sorgente dei progetti risiedono nelle rispettive directory.

## Risoluzione dei problemi {#troubleshooting}

### `404: Not Found` sull'URL dell'archivio della release {#404-not-found-on-the-release-archive-url}

Controlla il tag e il nome file esatti nella [pagina delle release](https://github.com/verum-lang/verum/releases). Un archivio può risultare mancante anche se il tag esiste. Se la tua piattaforma non è disponibile, usa una [compilazione dai sorgenti](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Il file `rust-toolchain.toml` del repository fissa il canale nightly e
`rustup` proverà a scaricarlo alla prima compilazione. Se il download fallisce:

* Verifica che `rustup` sia installato (`rustup --version`).
* Verifica che `rustup` possa raggiungere `https://static.rust-lang.org`
  (problemi con proxy / firewall aziendali).
* Prova un'installazione manuale: `rustup toolchain install nightly`.

### La build nativa fallisce a metà {#native-build-fails-partway-through}

Il primo `cargo build` esegue automaticamente una compilazione in-tree di LLVM.
Se fallisce, di solito indica un prerequisito mancante, non un bug di Verum.
Errori comuni e cosa installare:

* `cmake: command not found` — installa CMake (3.20+) secondo la ricetta
  per piattaforma del passaggio 1.
* `ninja: command not found` — installa Ninja (oppure usa `gmake` / `make`;
  CMake ripiegherà su di essi).
* `c++: command not found` / `error: invalid C++ compiler` — installa la
  toolchain C++ della piattaforma (`build-essential` sulle derivate Debian,
  `xcode-select --install` su macOS, `mingw-w64-x86_64-gcc` di MSYS2 su
  Windows).
* `No space left on device` — la compilazione di LLVM richiede ~50 GB di
  spazio disco temporaneo; ripulisci `target/` e `llvm/build/` e libera spazio.
* La compilazione si interrompe durante il link a causa dell'OOM killer —
  imposta `CMAKE_BUILD_PARALLEL_LEVEL=2` (o inferiore) prima di `cargo build`
  per limitare la memoria della fase di link parallela.

Se LLVM ha completato l'installazione ma la build continua a segnalare errori:

```bash
ls llvm/install/bin/llvm-config   # dovrebbe esistere
```

La mancanza di `llvm-config` dopo la build automatica significa che lo script
è terminato prematuramente. Ispeziona `llvm/build.log` per individuarne il
motivo e riesegui `cargo build` dopo averlo risolto; la compilazione riprende
da dove si era interrotta.

### Puntare la build a un LLVM precompilato {#pointing-the-build-at-a-prebuilt-llvm}

Se disponi già di un albero LLVM 23.1.8 compatibile con Verum (corrispondente
alla configurazione di progetto / target / `MinSizeRel` di `llvm/llvm.toml`),
salta la build automatica esportando `VERUM_LLVM_DIR`:

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Imposta `VERUM_LLVM_DIR` sul percorso di installazione assoluto. Verifica che `bin/llvm-config --version` in quella directory restituisca esattamente `23.1.8`. Gli header, le librerie statiche e gli strumenti devono provenire dalla stessa release. Per una pipeline bitcode esterna, `VERUM_LLVM_BIN_DIR` può selezionare una directory separata contenente i corrispondenti `llvm-link`, `opt` e `llc`.

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Questo errore identifica una dipendenza dell'eseguibile host scaricato.
Ispeziona esattamente quell'asset con `readelf --version-info` e `readelf -d`;
non esiste una versione minima universale di glibc stabilita per tutte le
build rolling. Usa una build host compatibile oppure [compila dai sorgenti](#build-from-source)
con la toolchain del tuo sistema. La matrice delle release attuale include triple
GNU/Linux, non un asset musl separato. Una dipendenza da libc della CLI host è
consentita; le versioni dei suoi simboli devono corrispondere alla baseline del
sistema operativo dichiarata. Ciò è distinto dal [rigoroso requisito senza libc per i programmi AOT generati](/it/docs/architecture/no-libc-architecture).

### macOS: «impossibile aprire perché lo sviluppatore non può essere verificato» {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Lascia Gatekeeper abilitato. Se macOS non riesce a verificare lo sviluppatore, consulta le [indicazioni Apple](https://support.apple.com/en-us/102445). Se non puoi confermare l'origine, non aprire il binario e [compila dai sorgenti](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Prova l'eseguibile locale con `./verum-bin/verum --version` oppure `.\verum-bin\verum.exe --version` in PowerShell. Se funziona, controlla il tuo [PATH](#staying-current).

### La verifica SMT va in timeout {#smt-verification-times-out}

Aumenta il timeout per singolo obbligo nel manifest:

```toml
[verify]
solver_timeout_ms = 10000
```

passa un timeout CLI più elevato in secondi (`verum verify --timeout 180`,
predefinito `120` s), oppure annota una singola funzione con `timeout` (in
millisecondi):

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Il proxy aziendale blocca il download {#corporate-proxy-blocks-the-download}

`curl` rispetta `https_proxy` / `HTTPS_PROXY`:

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Lo stesso vale per `cargo` / `rustup` — entrambi rispettano la variabile
d'ambiente standard `HTTPS_PROXY` per scaricare crate e toolchain.

## Prossimi passi {#next-steps}

- **[Hello, World](/it/docs/getting-started/hello-world)** — scrivi ed esegui
  il tuo primo programma.
- **[Modello mentale e Stele di Rosetta](/it/docs/getting-started/mental-model)** —
  mappa sintattica affiancata da Rust, TypeScript, Go e C++ più i cinque
  principali cambi di paradigma.
- **[Tour del linguaggio](/it/docs/getting-started/tour)** — le principali
  funzionalità nel loro contesto.
- **[Struttura del progetto](/it/docs/getting-started/project-structure)** —
  `verum.toml`, moduli, pacchetti cog, layout del workspace.
- **[Riferimento CLI](/it/docs/reference/cli-commands)** — ogni sottocomando
  e flag reale.
