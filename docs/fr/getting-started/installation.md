---
sidebar_position: 1
title: Installation
description: "Vérifier la disponibilité de la version stable, installer une version dev pour Linux, macOS ou Windows ou compiler Verum à partir des sources."
locale: "fr"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/fr/docs/getting-started/installation"
---

# Installation {#installation}

Verum est distribué sous la forme d’un **binaire unique** — `verum` — qui
contient le compilateur, l’interpréteur de bytecode, le backend LLVM AOT, le
serveur LSP, Verum Studio, le formateur et le lanceur de tests.

## Version stable {#stable-downloads}

Cette page ne propose pas encore d’archive vérifiée d’une version stable. Vous pouvez installer une [version dev](#quick-install-30-seconds) ou [compiler Verum à partir des sources](#build-from-source).

## Télécharger une version de développement {#quick-install-30-seconds}

Ouvrez la [version dev](https://github.com/verum-lang/verum/releases/tag/dev). Consultez le [tableau des plateformes](#supported-platforms) et choisissez l’archive pour la machine qui exécutera Verum. Téléchargez l’archive et le fichier portant le même nom suivi de `.sha256` dans un dossier vide. Conservez leurs noms d’origine.

Suivez les instructions de vérification pour [Linux](#linux-x8664), [macOS](#macos-apple-silicon) ou [Windows](#windows-x64). Les mêmes commandes fonctionnent pour les [versions stables](#stable-downloads).

La compilation `dev` est programmée chaque jour à 06:00 UTC et peut aussi être lancée manuellement. Si elle échoue pour une plateforme, son archive peut manquer. Les fichiers associés à cette étiquette changent. Pour reproduire une installation, choisissez une [version fixe](#versioned-releases-once-tagged).

:::tip{title="Vérifiez votre installation en 30 secondes"}
Une fois `verum` extrait ou compilé, exécutez ces trois commandes pour confirmer que votre chaîne d’outils, le solveur SMT intégré et l’interpréteur sont prêts :

```bash
verum --version              # confirmer la version du binaire actif
verum doctor                 # vérifier la chaîne d’outils, l’archive stdlib et l’état de l’environnement
verum run --interp hello.vr  # exécuter un script minimal (voir Hello World)
```

Utilisez `verum doctor --strict` en CI pour échouer sur les avertissements, ou `verum doctor --json` pour obtenir une sortie exploitable par une machine.
:::

## Plateformes prises en charge {#supported-platforms}

Sous Linux, exécutez `uname -m`. Choisissez `x86_64` pour x64 et `aarch64` pour ARM64. Sous macOS, consultez la puce ou le processeur dans **À propos de ce Mac**. Sous Windows, vérifiez le type du système dans **Paramètres → Système → Informations système**. La prise en charge de Windows ARM64 est expérimentale.

| Plateforme | Triplet cible | Build dev |
|------------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | Quotidienne |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | Quotidienne |
| macOS Apple Silicon | `aarch64-apple-darwin` | Quotidienne |
| macOS Intel | `x86_64-apple-darwin` | Quotidienne |
| Windows x64 | `x86_64-pc-windows-msvc` | Quotidienne |
| Windows ARM64 | `aarch64-pc-windows-msvc` | Expérimentale |
| Linux musl / autre | — | Compiler depuis les sources |

Tout ce qui sort de cette matrice nécessite une
[compilation depuis les sources](#build-from-source).

### Dépendances de liaison du binaire `verum` lui-même {#what-the-verum-binary-itself-links-against}

La **CLI hôte `verum` et son interpréteur peuvent utiliser la libc et les
bibliothèques système de base**. L’exigence de déploiement est que l’outil
téléchargé s’exécute sur une installation propre de son système
d’exploitation cible documenté, sans bibliothèques tierces installées
séparément. Le contrat strict sans libc s’applique aux
[programmes AOT générés](#what-programs-compiled-by-verum-build-link-against).

Le [workflow réutilisable de compilation binaire](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)
utilise des cibles hôtes Rust GNU/Linux et MSVC/Windows ordinaires. Il
n’établit pas de version minimale universelle de glibc et ne prouve pas la
portabilité sur système vierge. Les dépendances doivent être vérifiées sur
l’artefact exact :

| Plateforme | Vérification de compatibilité de la CLI |
|------------|-----------------------------------------|
| Linux | Comparer l’interpréteur ELF, les bibliothèques `NEEDED` et les versions de symboles (`readelf -l`, `readelf -d`, `readelf --version-info`) avec la ligne de base de la distribution prise en charge. |
| macOS | Vérifier les imports `otool -L` et la cible de déploiement. Les bibliothèques système peuvent être utilisées ; aucun chemin Homebrew externe ne doit être requis sur une installation propre. |
| Windows | Vérifier les imports PE (`dumpbin /imports`) par rapport à la ligne de base Windows prise en charge. L’utilisation du CRT est autorisée pour la CLI, mais la disponibilité de chaque composant d’exécution importé doit être vérifiée. |

Les constats de dépendances propres à une version figurent dans le
[rapport d’inspection des artefacts](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json),
qui identifie les téléchargements inspectés. Les artefacts continus peuvent
changer ; vérifiez le binaire exact que vous prévoyez de distribuer. Un
exécutable empaqueté seul n’établit pas la compatibilité avec un OS propre.

Les imports Homebrew absolus enfreignent l’exigence d’un macOS propre. Sur
Linux, comparez les versions de symboles glibc requises et les autres
bibliothèques partagées avec la distribution cible. Sur Windows, vérifiez la
disponibilité du CRT sur la ligne de base prise en charge ; exiger
l’installation d’un package redistribuable séparé ne respecte pas
l’exigence de déploiement.

Les compilations depuis les sources nécessitent les outils hôtes listés
[ci-dessous](#build-from-source) ; ces outils de compilation ne constituent
pas une exigence d’exécution pour l’utilisateur final. La
[page d’architecture](/fr/docs/architecture/no-libc-architecture) distingue
les vérifications de compatibilité de la CLI des vérifications strictes sur
les programmes AOT générés.

Le backend SMT est intégré dans le binaire et routé via des profils de
capacités ([Routage SMT](/fr/docs/verification/smt-routing)) ; aucune
installation séparée de solveur n’est requise pour les workflows par défaut.
Installez les prouveurs externes sélectionnés lorsque vous exécutez
`verum audit --external-prover-replay`. Sa sélection par défaut comprend
Lean 4, Coq / Rocq et Isabelle/HOL.
[Vérification par prouveurs externes](/fr/docs/architecture/external-prover-verification)

### Dépendances de liaison des programmes compilés par `verum build` {#what-programs-compiled-by-verum-build-link-against}

Les programmes AOT générés doivent respecter ces frontières d’exécution
strictes :

| Cible | Frontière d’exécution requise | Point d’entrée |
|-------|-------------------------------|----------------|
| Linux | Appels système directs du noyau, sans libc | `_start` |
| macOS | `libSystem.B.dylib` ; les frameworks GPU utilisés explicitement ajoutent des dépendances | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, sans MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Appels système directs du noyau, sans libc | `_start` |
| Embarqué / bare-metal | Aucun runtime OS | Défini par la carte (`ENTRY` du script d’édition de liens ou `[linker].entry_point`) |
| WASM-WASI | Imports hôtes WASI | `_start` |

`NoLibcConfig` décrit la configuration de l’éditeur de liens natif, mais
certains liens pilotés par un pilote de compilateur peuvent encore utiliser
les bibliothèques par défaut, et les chemins de terminal conservent des
travaux de migration propres aux cibles. L’affichage numérique ordinaire utilise un formateur dédié et un rédacteur commun sensible à la
cible ; des vérifications ciblées du code généré ne certifient pas chaque
chemin d’exécution ni chaque binaire publié. Sélectionner AOT ou
`--static-link` ne prouve donc pas la conformité sans libc. Auditez la
sortie réelle à l’aide de la
[procédure de vérification](/fr/docs/architecture/no-libc-architecture#5-verification-procedure).
Une affirmation d’ELF statique exige d’inspecter l’ELF produit, et non
d’extrapoler à partir d’un triplet cible ou d’une compilation réussie.

## Vérifier et décompresser l’archive {#dev-builds-rolling-release}

Ouvrez un terminal dans le dossier contenant les deux fichiers et exécutez les commandes correspondant à votre système. Elles vérifient l’empreinte SHA-256 et le nom du fichier, décompressent l’archive dans un nouveau dossier `verum-bin` et lancent cette copie directement. Vous évitez ainsi de tester une ancienne copie présente dans le `PATH`.

Si l’empreinte diffère, arrêtez-vous. Téléchargez à nouveau les deux fichiers de la même version. Une empreinte identique confirme l’intégrité du fichier. À elle seule, elle ne permet pas d’identifier l’éditeur.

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

### Configurer le PATH et mettre à jour Verum {#staying-current}

Pour une version stable, `--version` affiche l’étiquette sans le `v` initial, par exemple `verum X.Y.Z`. Pour lancer `verum` depuis n’importe quel dossier, ajoutez le chemin absolu de `verum-bin` au `PATH` et ouvrez un nouveau terminal.

Exécutez `command -v verum` sous Linux ou macOS, ou `Get-Command verum -All` dans PowerShell. Si une autre copie apparaît en premier, modifiez l’ordre des répertoires dans le `PATH` puis relancez `verum --version`.

Pour une mise à jour, répétez les vérifications dans un nouveau dossier. Modifiez le `PATH` dès que vous avez confirmé le bon fonctionnement de la nouvelle version.

## Compiler depuis les sources {#build-from-source}

Cette voie compile la chaîne d’outils par vos propres soins. Utilisez-la pour
les plateformes hors de la [matrice précompilée](#supported-platforms), pour
une référence stable épinglée, ou pour travailler sur le compilateur. Le
compilateur Verum est écrit dans le langage hôte et utilise des
fonctionnalités instables qui requièrent la chaîne **nightly**. Après avoir
installé les prérequis hôtes ci-dessous, `cargo build` gère la compilation du
compilateur et la préparation de LLVM. Cette automatisation de compilation
n’implique pas que l’exécutable produit soit exempt de dépendances envers des
bibliothèques partagées.

### 1. Installer les prérequis {#1-install-prerequisites}

La compilation de Verum nécessite uniquement une chaîne d’outils Rust et les
outils de base de compilation C/C++ — `cargo build` récupérera tout le reste
(y compris la compilation des sources LLVM) automatiquement la première fois.

| Outil | Version | Remarques |
|-------|---------|-----------|
| **Rust nightly** | Le canal exact épinglé dans [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` lit le fichier de chaîne d’outils et télécharge automatiquement le bon nightly lors de la première compilation. |
| **Compilateur C++** | clang 12+, gcc 9+ ou MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | recommandé (Make fonctionne aussi) | Compilations nettement plus rapides. |
| **Git** | 2.30+ | Utilisé pour la récupération des sous-modules et des dépendances natives clonées automatiquement. |
| **Disque** | ~50 Go libres | La majeure partie correspond à des fichiers temporaires ; l’arborescence finale se stabilise autour de ~3 Go. |
| **RAM** | 16 Go recommandés | Le pic lors de l’édition de liens demande ~12–14 Go. |

#### Installation par plateforme {#per-platform-install}

**Ubuntu / Debian (22.04+) :**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+ :**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux :**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew) :**

```bash
xcode-select --install        # Chaîne d’outils C/C++ d’Apple
brew install cmake ninja git zstd
```

Les Apple Command Line Tools fournissent `clang`, `make`, `ar`, etc. ;
Homebrew fournit le reste. macOS inclut déjà `git` et `curl`.

**Windows :**

Les compilations natives MSVC ne sont pas prises en charge par les scripts
de compilation natifs du dépôt. Utilisez **WSL2** avec l’une des recettes
Linux ci-dessus (recommandé) ou **MSYS2 / Git-Bash** avec ces paquets :

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Si vous souhaitez éviter entièrement la compilation LLVM intégrée sous
Windows, pointez la compilation vers une arborescence LLVM précompilée via
la variable d’environnement `VERUM_LLVM_DIR` (voir
[dépannage](#troubleshooting)).

#### Installer rustup + nightly {#install-rustup-nightly}

Si vous n’avez pas encore `rustup` :

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Une fois `rustup` installé, `cargo` lit `rust-toolchain.toml` à la racine du
dépôt et télécharge automatiquement le canal nightly approprié lors de la
première compilation — aucune étape manuelle `rustup default nightly` n’est
nécessaire. Le fichier de chaîne d’outils épingle également les bons
composants (`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`) afin que
l’intégration éditeur fonctionne sans configuration supplémentaire.

### 2. Cloner avec les sous-modules {#2-clone-with-submodules}

Le dépôt embarque des sources de solveurs SMT et quelques autres composants
natifs sous forme de sous-modules Git. Clonez avec `--recursive` pour les
récupérer en même temps :

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Si vous avez déjà cloné sans `--recursive` :

```bash
git submodule update --init --recursive
```

### 3. Compiler et installer le compilateur Verum {#3-build-install-the-verum-compiler}

Choisissez l’une ou l’autre voie — elles produisent le même binaire et ne
diffèrent que par le fait que `cargo` le place ou non dans votre `$PATH`.

**Option A — `cargo install` (recommandé) :** dépose le binaire dans
`~/.cargo/bin` (que `rustup` ajoute déjà à votre `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` remplace une installation précédente par le binaire fraîchement
compilé ; omettez ce drapeau s’il s’agit de votre première exécution.

**Option B — `cargo build` + installation manuelle :** conserve le binaire
sous `target/release/` et vous laisse le copier où vous le souhaitez.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Ou variante sans sudo :
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # ou ~/.zshrc
```

Les deux options effectuent le même travail de bout en bout la première fois :

- les solveurs SMT embarqués sont compilés et liés statiquement ;
- la dépendance native LLVM est compilée et installée automatiquement dans
  l’arborescence (~30–60 min sur une machine à 4 cœurs, entièrement
  silencieuse hormis les lignes `warning:` de cargo) ;
- chaque crate de l’espace de travail compile avec l’ensemble complet des
  fonctionnalités par défaut (`default = ["runtime", "embedded-aot",
  "embedded-studio"]`, où `runtime` active `parallel-compilation`,
  `incremental`, `profiling`, `verification`, `distributed-cache`,
  `redis-cache` et `ipfs`).

Chaque capacité visible par l’utilisateur — y compris le moteur SMT
embarqué (`verum_smt`), la génération de code LLVM AOT intégrée
(`embedded-aot`) et Verum Studio intégré (`embedded-studio`) — est
activée par défaut. Omettre `embedded-aot` ou `embedded-studio` compile
une CLI sans compilation AOT intégrée ni Studio, nécessitant les binaires
compagnons `verum-aot` / `verum-studio` si vous avez toujours besoin de ces
fonctionnalités.

Prévoyez **10 à 25 minutes** pour l’espace de travail Rust lui-même, en plus
de la compilation LLVM initiale. Les compilations suivantes réutilisent les
dépendances inchangées. Les modifications apportées au compilateur ou à la
bibliothèque standard peuvent recompiler l’archive intégrée de la
bibliothèque standard, si bien qu’une compilation incrémentale peut encore
prendre un temps conséquent.

### 4. Vérifier {#4-verify}

```bash
verum --version
verum info --all
```

Vérifiez que `verum info --all` affiche la version LLVM 23.1.8 liée ainsi que
le résumé des composants.

### Compilations avec fonctionnalités Cargo personnalisées {#custom-cargo-feature-builds}

`verum_cli` définit `default = ["runtime", "embedded-aot", "embedded-studio"]`,
où `runtime` active `parallel-compilation`, `incremental`, `profiling`,
`verification`, `distributed-cache`, `redis-cache` et `ipfs`. Le moteur de
vérification formelle (`verum_smt`) est une dépendance inconditionnelle de
`verum_cli`, tandis que la génération de code LLVM AOT (`verum_codegen`,
`verum_llvm`, `verum_llvm_sys`, `verum_compiler/aot`) est optionnelle
derrière `embedded-aot` et que Verum Studio (`verum_workbench`) est
optionnel derrière `embedded-studio`. Omettre `embedded-aot` ou
`embedded-studio` compile une CLI sans compilation AOT intégrée ni Studio
(nécessitant des binaires compagnons `verum-aot` / `verum-studio` si vous
utilisez ces flux de travail).

Pour omettre les fonctionnalités optionnelles de cache distribué, Redis et
IPFS tout en conservant la génération de code AOT et Studio intégrés, passez
`--no-default-features` et activez exactement les fonctionnalités souhaitées :

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

Retirez `embedded-aot` si vous souhaitez délibérément une CLI hôte
uniquement interprétée sans LLVM, ou conservez `embedded-aot` et pointez
`VERUM_LLVM_DIR` vers une installation LLVM 23.1.8 précompilée afin
d’éviter la compilation LLVM intégrée.

## Choisir une version {#versioned-releases-once-tagged}

Consultez les [versions de Verum](https://github.com/verum-lang/verum/releases) et choisissez une version fixe au format `vX.Y.Z`. Un suffixe comme `-rc.1` indique une préversion. La compilation `dev` évolue. Pour reproduire l’installation, conservez le tag exact, le triplet cible et la somme de contrôle de l’archive.

Si la version contient `downloads.json`, vérifiez que `channel` vaut `stable` et que `tag` correspond à la version choisie. Dans `downloads`, cherchez votre système et l’architecture du processeur. La mention `experimental: true` indique que la prise en charge de cette plateforme reste expérimentale, même dans une version stable.

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

Téléchargez le fichier indiqué par `filename`. Avant de le décompresser, comparez sa somme SHA-256 à `sha256` ou à `SHA256SUMS`. Le champ `stdlib_sha256` identifie la bibliothèque standard intégrée à l’exécutable. Le rapport `<filename>.stdlib.json` décrit les contrôles de l’archive, l’exécution du script et le diagnostic obtenu après introduction d’une erreur.

## Vérifier l’installation {#verify-the-install}

Comparez la version trouvée dans le `PATH` à celle que vous avez vérifiée après l’extraction. `verum info --all` indique les composants du compilateur, ses fonctionnalités et la version de LLVM liée. Pour un rapport plus court, utilisez `verum info --features` ou `verum info --llvm`.

```bash
verum --version
verum info --all
```

### Vérifier l’état de l’installation {#check-installation-health}

Exécutez `verum doctor` dans le répertoire du projet. La commande vérifie l’installation, les caches, le magasin de contenu et la syntaxe des autorisations. Elle recherche `verum.lock` uniquement dans le répertoire courant. En son absence, `project_lockfile` indique `pass` et précise que le contrôle a été ignoré.

```bash
verum doctor
verum doctor --json --strict
```

En intégration continue, lisez chaque ligne comme un objet JSON distinct. Chaque contrôle contient `id`, `status` et `summary`, parfois aussi `hint`. Un avertissement, par exemple si `verum.lock` est illisible, donne normalement le code de sortie `0`, ou `1` avec `--strict`. Un échec renvoie `2` dans les deux modes.

[Santé et diagnostics CLI](/fr/docs/tooling/cli#health-diagnostics-verum-doctor)

### Diagnostiquer la pile de vérification {#diagnose-the-verification-stack}

`verum smt-info` indique les moteurs disponibles, leurs capacités et les stratégies. `verum smt-info --json` renvoie un seul objet JSON. En cas de fonctionnalité manquante, consultez d’abord `engines` et `capabilities`. Cette commande ne vérifie pas les preuves du projet et n’affiche pas ses délais d’expiration.

```bash
verum smt-info
verum smt-info --json
```

## Complétions de shell {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — installer une seule fois dans n’importe quel répertoire de $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` accepte l’un des shells suivants : `bash`, `zsh`, `fish`,
`powershell` et `elvish`. Exécutez `verum completions --help` pour vérifier
les choix pris en charge par votre binaire installé.

## Compilation croisée des programmes Verum {#cross-compiling-verum-programs}

Dans un projet, `--target`, `--target-cpu` et `--target-features` remplacent indépendamment les champs correspondants de `[llvm]`. La section `[cross_compile]` ne définit ni cible, ni sysroot, ni éditeur de liens.

Avec `--emit-obj`, vous pouvez examiner un fichier objet relogeable avant l’édition de liens. L’exemple WASI s’arrête à la production de l’objet. Pour obtenir un module exécutable, effectuez une édition de liens séparée avec le code de démarrage approprié.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

Un fichier ELF statique sans système d’exploitation requiert un script d’édition de liens et un fichier objet de démarrage propres à la carte. Voir [Compilation croisée](/fr/docs/tooling/build-system#cross-compilation).

## Manifeste de projet (`verum.toml`) {#project-manifest-verum-toml}

Les projets utilisent un manifeste `verum.toml` (la forme avec majuscule
`Verum.toml` est également acceptée sur les systèmes de fichiers sensibles à
la casse). La section de premier niveau est `[cog]`, et non `[verum]` :

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# exemple : http = "1.0"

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

Parmi les autres sections actives figurent `[dev_dependencies]`,
`[build_dependencies]`, `[features]`, `[profile]`, `[workspace]`, `[lsp]`,
`[registry]`, `[linker]` (y compris `[linker].lto = "thin" | "full"`),
`[types]`, `[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`,
`[safety]`, `[test]` et `[debug]`. Seuls les champs que vous remplacez
doivent être présents ; les valeurs par défaut sont intégrées.

L’analyseur de manifeste accepte également `[optimization]`, `[lto]`,
`[pgo]`, `[cross_compile]` ainsi que des clés prospectives dans `[build]`
(`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`), qui
sont actuellement inertes dans la génération de code — utilisez
`[profile.*]`, `[llvm].target_triple` (ou `--target` en CLI) et
`[linker].lto` pour les contrôles actifs d’optimisation, de cible et de
LTO. Au sein de `[build]`, `strict_codegen` et `windows_subsystem` sont
activement câblées dans le pipeline de compilation.

L’épinglage d’une version précise de la chaîne d’outils `verum` dans
`verum.toml` n’est pas pris en charge — épinglez plutôt le binaire au niveau
de la couche d’installation.

## Intégration IDE {#ide-integration}

### VS Code {#vs-code}

Installez [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) depuis le Marketplace ou exécutez la commande suivante dans un terminal. VS Code 1.150 ou une version ultérieure est nécessaire.

```bash
code --install-extension MaximSereda.verum-vscode
```

L’extension détecte automatiquement `verum` dans `$PATH` et lance `verum lsp`
sur tout fichier `.vr`. Consultez **[Extension VS Code](/fr/docs/tooling/vscode-extension)**
pour la liste complète des fonctionnalités, des commandes, de la
configuration et du dépannage.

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

## Désinstallation {#uninstall}

Si vous avez extrait une archive, retirez le chemin de `verum-bin` du `PATH`. Avant de supprimer le dossier, vérifiez qu’il contient uniquement les fichiers extraits. Pour une installation avec Cargo, exécutez `cargo uninstall verum_cli`. En cas de copie manuelle, vérifiez le chemin et supprimez uniquement cette copie.

Le répertoire utilisateur `~/.verum/` reste présent après la suppression du
compilateur. Il peut contenir des paramètres, des clés de signature, des
statistiques de vérification, des caches (y compris des exécutables de scripts
compilés) et des SDK sources optionnels de la bibliothèque standard installés
avec `verum stdlib install`. Conservez tous les paramètres ou clés dont vous
avez besoin avant de supprimer ce répertoire. Les fichiers sources des projets
résident dans leurs propres répertoires.

## Dépannage {#troubleshooting}

### `404: Not Found` sur l’URL de l’archive de version {#404-not-found-on-the-release-archive-url}

Vérifiez l’étiquette et le nom complet du fichier sur la [page des versions](https://github.com/verum-lang/verum/releases). Une archive peut manquer même si l’étiquette existe. Si votre plateforme est indisponible, [compilez Verum à partir des sources](#build-from-source).

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Le fichier `rust-toolchain.toml` du dépôt épingle le canal nightly et
`rustup` tentera de le télécharger lors de la première compilation. Si le
téléchargement échoue :

* Vérifiez que `rustup` est installé (`rustup --version`).
* Vérifiez que `rustup` peut joindre `https://static.rust-lang.org` (problèmes
  de proxy / pare-feu d’entreprise).
* Essayez une installation manuelle : `rustup toolchain install nightly`.

### La compilation native échoue en cours de route {#native-build-fails-partway-through}

Le premier `cargo build` lance automatiquement une compilation LLVM intégrée.
En cas d’échec, cela indique généralement un prérequis manquant, et non un
bogue de Verum. Échecs courants et ce qu’il faut installer :

* `cmake: command not found` — installez CMake (3.20+) selon la recette de
  votre plateforme à l’étape 1.
* `ninja: command not found` — installez Ninja (ou utilisez `gmake` / `make` ;
  CMake s’y rabattra).
* `c++: command not found` / `error: invalid C++ compiler` — installez la
  chaîne d’outils C++ de la plateforme (`build-essential` sur les dérivés de
  Debian, `xcode-select --install` sur macOS, `mingw-w64-x86_64-gcc` de
  MSYS2 sous Windows).
* `No space left on device` — la compilation de LLVM requiert ~50 Go
  d’espace disque temporaire ; nettoyez `target/` et `llvm/build/` et libérez
  de l’espace.
* La compilation est interrompue pendant l’édition de liens par l’OOM
  killer — définissez `CMAKE_BUILD_PARALLEL_LEVEL=2` (ou moins) avant
  `cargo build` pour plafonner la mémoire de l’étape d’édition de liens en
  parallèle.

Si LLVM a terminé son installation mais que la compilation continue de se
plaindre :

```bash
ls llvm/install/bin/llvm-config   # doit exister
```

L’absence de `llvm-config` après la compilation automatique signifie que le
script s’est terminé prématurément. Inspectez `llvm/build.log` pour en
trouver la raison et relancez `cargo build` une fois le problème corrigé ; la
compilation reprend là où elle s’est arrêtée.

### Pointer la compilation vers un LLVM précompilé {#pointing-the-build-at-a-prebuilt-llvm}

Si vous disposez déjà d’une arborescence LLVM 23.1.8 compatible avec Verum
(correspondant à la configuration de projet / cible / `MinSizeRel` de
`llvm/llvm.toml`), ignorez la compilation automatique en exportant
`VERUM_LLVM_DIR` :

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Indiquez le chemin absolu de l’installation dans `VERUM_LLVM_DIR`. Vérifiez que `bin/llvm-config --version` affiche exactement `23.1.8` depuis ce répertoire. Les en-têtes, bibliothèques statiques et outils doivent provenir de la même version. Pour traiter le bitcode avec des outils externes, vous pouvez indiquer dans `VERUM_LLVM_BIN_DIR` un répertoire distinct contenant les versions correspondantes de `llvm-link`, `opt` et `llc`.

### Linux : `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Cette erreur identifie une dépendance de l’exécutable hôte téléchargé.
Inspectez cet artefact exact avec `readelf --version-info` et `readelf -d` ;
il n’existe pas de minimum glibc universel établi pour toutes les builds
continues. Utilisez une build hôte compatible ou
[compilez depuis les sources](#build-from-source) avec votre chaîne d’outils
système. La matrice de publication actuelle propose des triplets GNU/Linux,
et non un artefact musl séparé. Une dépendance libc de la CLI hôte est
autorisée ; ses versions de symboles doivent correspondre à la ligne de base
OS annoncée. Cela est distinct de
[l’exigence stricte sans libc pour les programmes AOT générés](/fr/docs/architecture/no-libc-architecture).

### macOS : « cannot be opened because the developer cannot be verified » {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Laissez Gatekeeper activé. Si macOS ne peut pas vérifier le développeur, consultez les [conseils d’Apple](https://support.apple.com/en-us/102445). En cas de doute sur l’origine du fichier, ne l’ouvrez pas et [compilez Verum à partir des sources](#build-from-source).

### `verum: command not found` {#verum-command-not-found}

Testez le fichier local avec `./verum-bin/verum --version` ou `.\verum-bin\verum.exe --version` dans PowerShell. Si la commande fonctionne, vérifiez la [configuration du PATH](#staying-current).

### La vérification SMT expire (timeout) {#smt-verification-times-out}

Augmentez le délai d’expiration par obligation dans votre manifeste :

```toml
[verify]
solver_timeout_ms = 10000
```

passez un délai d’expiration CLI plus élevé en secondes
(`verum verify --timeout 180`, `120` s par défaut), ou annotez une seule
fonction avec `timeout` (en millisecondes) :

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### Un proxy d’entreprise bloque le téléchargement {#corporate-proxy-blocks-the-download}

`curl` respecte `https_proxy` / `HTTPS_PROXY` :

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Il en va de même pour `cargo` / `rustup` — les deux respectent la variable
d’environnement standard `HTTPS_PROXY` pour récupérer les crates et les
chaînes d’outils.

## Prochaines étapes {#next-steps}

- **[Hello, World](/fr/docs/getting-started/hello-world)** — écrire et
  exécuter votre premier programme.
- **[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)** —
  correspondance syntaxique côte à côte depuis Rust, TypeScript, Go et C++,
  ainsi que les cinq changements de paradigme fondamentaux.
- **[Tour du langage](/fr/docs/getting-started/tour)** — les fonctionnalités
  majeures en contexte.
- **[Structure d’un projet](/fr/docs/getting-started/project-structure)** —
  `verum.toml`, modules, paquets cog, organisation de l’espace de travail.
- **[Référence CLI](/fr/docs/reference/cli-commands)** — chaque sous-commande
  et drapeau réel.
