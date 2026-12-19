---
sidebar_position: 1
title: Installation
description: "Installer Verum — récupérer une build quotidienne précompilée dev pour Linux, macOS ou Windows, ou compiler depuis les sources."
locale: "fr"
canonicalId: "getting-started/installation"
canonicalSha256: "25bb3711960fa006"
slug: "/fr/docs/getting-started/installation"
---

# Installation {#installation}

Verum est distribué sous la forme d’un **binaire unique** — `verum` — qui
contient le compilateur, l’interpréteur de bytecode, le backend LLVM AOT, le
serveur LSP, Verum Studio, le formateur et le lanceur de tests.

## Installation rapide (30 secondes) {#quick-install-30-seconds}

Téléchargez un binaire quotidien précompilé depuis la version continue
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev) et vérifiez
que `verum --version` fonctionne :

**macOS (Apple Silicon) :**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

**Linux (x86_64) :**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Besoin des commandes pour **Windows PowerShell**, **Linux ARM64**, **macOS
Intel**, ou de la vérification SHA-256 ? Allez directement à
**[Builds dev (publication continue)](#dev-builds-rolling-release)**.
Vous souhaitez compiler la chaîne d’outils vous-même ? Passez à
**[Compiler depuis les sources](#build-from-source)**. Pour les exigences en
bibliothèques partagées sur une installation propre du système d’exploitation,
consultez **[l’état des dépendances](#what-the-verum-binary-itself-links-against)**.

:::info{title="Pré-version, mais précompilée chaque jour"}

Verum n’a pas encore tagué de version `0.1.0` — le langage est toujours en
développement actif. À la place, une tâche d’intégration continue publie une
**version continue `dev`** : la matrice complète des plateformes est
recompilée selon un calendrier quotidien et l’unique tag
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev) est déplacé de
force vers le commit fraîchement compilé, de sorte que ses artefacts
reflètent toujours un commit récent de `main`. Il s’agit de builds de pointe
— attendez-vous à des changements rapides d’un jour à l’autre. Consultez
**[Builds dev](#dev-builds-rolling-release)** ci-dessous.

Les archives versionnées (`verum-v0.1.0-<triple>.tar.gz`) seront publiées par
le [workflow de publication](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
lorsque le premier tag `v*` arrivera ; la section
[Versions taguées](#versioned-releases-once-tagged) est conservée comme
référence prévisionnelle pour ce flux.
:::

## Plateformes prises en charge {#supported-platforms}

La version continue `dev` compile **six** triplets cibles chaque jour. Cinq
sont non expérimentaux ; Windows sur ARM est compilé au mieux et peut
occasionnellement manquer parmi les artefacts d’une journée donnée.

| Plateforme | Triplet cible | Build dev |
|------------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ quotidienne |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ quotidienne |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ quotidienne |
| macOS Intel | `x86_64-apple-darwin` | ✅ quotidienne |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ quotidienne |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ expérimentale |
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
| Embarqué / bare-metal | Aucun runtime OS | `Reset_Handler` |
| WASM-WASI | Imports hôtes WASI | `_start` |

`NoLibcConfig` décrit la configuration de l’éditeur de liens natif, mais
certains liens pilotés par un pilote de compilateur peuvent encore utiliser
les bibliothèques par défaut, et les chemins de terminal conservent des
travaux de migration propres aux cibles. L’affichage numérique ordinaire
utilise désormais un formateur dédié et un rédacteur commun sensible à la
cible ; des vérifications ciblées du code généré ne certifient pas chaque
chemin d’exécution ni chaque binaire publié. Sélectionner AOT ou
`--static-link` ne prouve donc pas la conformité sans libc. Auditez la
sortie réelle à l’aide de la
[procédure de vérification](/fr/docs/architecture/no-libc-architecture#5-verification-procedure).
Une affirmation d’ELF statique exige d’inspecter l’ELF produit, et non
d’extrapoler à partir d’un triplet cible ou d’une compilation réussie.

## Builds dev (publication continue) {#dev-builds-rolling-release}

Le moyen le plus rapide d’exécuter Verum aujourd’hui : téléchargez un binaire
précompilé depuis la version continue
[`dev`](https://github.com/verum-lang/verum/releases/tag/dev). Vous n’avez
pas besoin de compiler LLVM ou Verum pour utiliser un artefact téléchargé,
mais ses [exigences en bibliothèques partagées](#what-the-verum-binary-itself-links-against)
s’appliquent toujours.

**Fonctionnement de la version `dev`.** Une tâche GitHub Actions recompile la
matrice complète à six triplets **une fois par jour (06:00 UTC)** — et à la
demande après un correctif important — puis déplace de force l’unique tag
`dev` sur le commit compilé et remplace chaque artefact. La release contient
donc toujours exactement les binaires d’un commit récent de `main`, rafraîchis
quotidiennement. Aucun nouvel objet de release ne s’accumule tant que le
langage est avant la version `0.1.0`.

:::caution{title="Il s’agit d’instantanés de développement"}
Les binaires `dev` suivent la pointe de `main` et peuvent changer de
comportement d’un jour à l’autre. Ils sont idéaux pour essayer le langage et
suivre ses progrès, mais épinglez une compilation depuis les sources si vous
avez besoin d’un point de référence stable pour un projet. Il n’y a encore
aucune garantie de rétrocompatibilité entre builds dev.
:::

Chaque exécution publie, par triplet, une archive `verum-dev-<triple>.tar.gz`
(Linux / macOS) ou `verum-dev-<triple>.zip` (Windows) accompagnée d’un
fichier `.sha256` correspondant. Le binaire à l’intérieur est la chaîne
d’outils `verum` décrite
[ci-dessus](#what-the-verum-binary-itself-links-against).

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Pour Linux ARM64, remplacez `x86_64-unknown-linux-gnu` →
`aarch64-unknown-linux-gnu` dans chaque URL.

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper met en quarantaine les binaires téléchargés ; supprimez l’attribut xattr :
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Pour macOS Intel, remplacez `aarch64-apple-darwin` → `x86_64-apple-darwin`.

### Windows (x64) {#windows-x64}

Téléchargez `verum-dev-x86_64-pc-windows-msvc.zip` et son `.sha256` depuis
la [version `dev`](https://github.com/verum-lang/verum/releases/tag/dev),
vérifiez l’empreinte et placez `verum.exe` dans votre `PATH` :

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# Vérifier (comparer les deux empreintes) :
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# Ajouter $env:USERPROFILE\verum à votre PATH, puis :
verum --version
```

Windows sur ARM (`aarch64-pc-windows-msvc`) est compilé au mieux et peut
être absent certains jours — rabattez-vous sur une compilation depuis les
sources (via WSL2) si l’artefact manque.

### Rester à jour {#staying-current}

Il n’existe pas de commande `verum upgrade`. Pour passer à la dernière build
dev, téléchargez à nouveau l’archive correspondant à votre plateforme et
remplacez le binaire sur place — les URL `dev` ci-dessus pointent toujours
vers la build quotidienne la plus récente. Les processus déjà en cours
d’exécution conservent leur ancien inode ouvert jusqu’à leur redémarrage.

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
  fonctionnalités par défaut (`verification`, `parallel-compilation`,
  `incremental`, `profiling`, `distributed-cache`, `redis-cache`, `ipfs`).

Chaque capacité visible par l’utilisateur est activée par défaut — il n’y a
aucun `--features verification` à retenir. Ne désactivez des
fonctionnalités individuelles que si vous avez une raison précise de livrer un
binaire restreint (par ex. `--no-default-features --features
parallel-compilation` pour une build sans vérification).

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

Vous devriez voir la version `0.1.0` et la ligne LLVM-linked-21.x dans la
sortie de `verum info --all`.

### Builds allégées (omettre certaines fonctionnalités) {#stripped-builds-omit-selected-features}

La compilation par défaut embarque toutes les capacités visibles par
l’utilisateur. Si vous avez une raison précise d’en retirer une (conteneurs CI
sans solveurs SMT, chaînes d’outils embarquées, etc.), passez
`--no-default-features` et réactivez uniquement le sous-ensemble dont vous
avez réellement besoin :

```bash
# Build sans vérification — supprime `verum verify` et la vérification
# des types de raffinement. `verum run` / `check` / `test` / REPL fonctionnent toujours.
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM est toujours lié statiquement (le backend de génération de code n’est pas
derrière un drapeau de fonctionnalité) ; pour éviter entièrement la compilation
de LLVM, vous devez actuellement pointer vers un LLVM précompilé via
`VERUM_LLVM_DIR` ou attendre les tags de binaires précompilés.

## Versions taguées (dès qu’un tag existe) {#versioned-releases-once-tagged}

Lorsque le premier tag `v*` sera poussé, le
[workflow de publication](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)
publiera une release GitHub normale (non pré-version) avec des notes générées
et une archive par triplet, en utilisant la même matrice à six plateformes et
le même empaquetage que les builds dev — seule la chaîne de version dans le
nom change :

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS, par ex. verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

Chaque archive est accompagnée d’un `.sha256` correspondant, et la release
contient en plus un fichier combiné `SHA256SUMS`. L’installation est identique
aux [étapes des builds dev](#dev-builds-rolling-release) ci-dessus —
remplacez l’URL `dev` par l’URL versionnée
(`.../releases/download/<tag>/verum-<tag>-<triple>...`). Tant que ce premier
tag n’est pas publié, utilisez une build dev ou une compilation depuis les
sources ; les URL versionnées renvoient 404.

## Vérifier l’installation {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

Pour obtenir tous les détails sur la compilation, les backends et les
fonctionnalités, utilisez `verum info --all` :

```bash
$ verum info --all
Verum Compiler Information
==================================================
Version: 0.1.0
Repository: https://github.com/verum-lang/verum

Features:
  ✓ Refinement types with SMT verification
  ✓ CBGR memory management (<15ns overhead)
  ✓ Bidirectional type checking
  ✓ Stream comprehensions
  ✓ Context system (DI)

LLVM Backend:
  Status: linked against LLVM 21.x

Components:
  Lexer:        verum_lexer v0.1.0
  Parser:       verum_parser + verum_fast_parser v0.1.0
  Type Checker: verum_types v0.1.0
  Kernel:       verum_kernel v0.1.0   (LCF-style trusted checker)
  SMT Solver:   solver-adapter pool (via verum_smt capability router)
  CBGR Runtime: verum_cbgr v0.1.0

Usage:
  Project commands: verum build, verum run, verum test
  Single file commands: verum run <file.vr>, verum check <file.vr>
  Verification: verum verify, verum audit --framework-axioms
  For help: verum --help
```

`verum info --features` et `verum info --llvm` restreignent la sortie à une
seule section si vous en avez besoin.

### Vérifier l’état de l’installation {#check-installation-health}

```bash
verum doctor
```

Cette commande vérifie la version du compilateur, le répertoire utilisateur,
les caches, le magasin de contenu, la grammaire de permissions et le fichier
de verrouillage du projet lorsqu’il est présent. Utilisez `verum doctor --json`
pour obtenir un rapport exploitable par machine. Consultez
[Santé et diagnostics CLI](/fr/docs/tooling/cli#health-diagnostics-verum-doctor).

### Diagnostiquer la pile de vérification {#diagnose-the-verification-stack}

Utilisez **`verum smt-info`** pour les diagnostics du solveur :

```bash
verum smt-info
```

Il indique la disponibilité des solveurs SMT, le routage de repli et la
configuration actuelle des délais d’expiration par module. Si la validation
des types de raffinement ou des obligations `@verify(formal)` pose problème,
commencez ici.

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

Le compilateur accepte un drapeau `--target <triple>` sur `verum build` qui
transmet directement le triplet au générateur de code LLVM :

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

Il n’existe aujourd’hui **aucune commande `verum target list`**, **aucune
`verum target add`** ni **aucune `verum sdk install`**. En pratique, cela
signifie :

- La chaîne du triplet n’est pas validée par la CLI — vous recevrez des
  erreurs de LLVM si vous passez un triplet inconnu du backend.
- L’édition de liens finale nécessite les outils de la plateforme (`ld`, `lld`
  ou l’éditeur de liens de la plateforme) ainsi que tout SDK/sysroot requis
  par cette cible. Ceux-ci ne sont pas fournis par `verum` ; installez-les
  via le gestionnaire de paquets de votre système ou votre configuration
  habituelle de compilation croisée.
- Pour l’embarqué / WASM, configurez `[cross_compile]` et `[llvm]` dans
  votre `verum.toml` (voir ci-dessous) afin d’épingler le CPU cible et les
  fonctionnalités.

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
default_strategy = "static"      # runtime | static | fast | complexity_typed | formal | proof | thorough | reliable | certified | coherent_static | coherent_runtime | coherent | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # optionnel — remplace l’hôte
target_cpu     = "native"
target_features = []

[build]
# paramètres de compilation
```

Autres sections reconnues : `[dev_dependencies]`, `[build_dependencies]`,
`[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`,
`[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`,
`[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`,
`[test]`, `[debug]`. Seuls les champs que vous remplacez doivent être
présents ; les valeurs par défaut sont intégrées.

L’épinglage d’une version précise de `verum` dans le manifeste n’est pas encore
implémenté — épinglez plutôt le binaire au niveau de la couche
d’installation.

## Intégration IDE {#ide-integration}

### VS Code {#vs-code}

Installez l’extension **Verum Language Support** :

```
ext install verum-lang.verum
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

Supprimez le compilateur à l’aide de la méthode utilisée pour l’installer :

```bash
# Installé avec cargo install :
cargo uninstall verum_cli

# Copié dans /usr/local/bin :
sudo rm /usr/local/bin/verum
```

Le répertoire utilisateur `~/.verum/` reste présent après la suppression du
compilateur. Il peut contenir des paramètres, des clés de signature, des
statistiques de vérification, des caches (y compris des exécutables de scripts
compilés) et des SDK sources optionnels de la bibliothèque standard installés
avec `verum stdlib install`. Conservez tous les paramètres ou clés dont vous
avez besoin avant de supprimer ce répertoire. Les fichiers sources des projets
résident dans leurs propres répertoires.

## Dépannage {#troubleshooting}

### `404: Not Found` sur l’URL de l’archive de version {#404-not-found-on-the-release-archive-url}

Si une URL **versionnée** (`.../releases/download/v0.1.0/...`) renvoie 404,
ce tag n’existe pas encore — aucune release `v*` n’a été publiée. Utilisez
plutôt une **[build dev](#dev-builds-rolling-release)** ou une
**[compilation depuis les sources](#build-from-source)**.

Si une URL **dev** (`.../releases/download/dev/verum-dev-<triple>...`)
renvoie 404, vérifiez que le triplet dans le nom de fichier correspond
exactement à votre plateforme (par ex. `x86_64-unknown-linux-gnu`, et non
`linux-x86_64`) — les noms d’artefacts utilisent des triplets cibles LLVM
complets. L’artefact expérimental `aarch64-pc-windows-msvc` peut également être
réellement absent un jour où son étape de compilation a échoué ; rabattez-vous
sur une compilation depuis les sources.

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

Si vous disposez déjà d’une arborescence LLVM 21 compatible avec Verum
(correspondant à la configuration de projet / cible / `MinSizeRel` de
`llvm/llvm.toml`), ignorez la compilation automatique en exportant
`VERUM_LLVM_DIR` :

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Le répertoire doit contenir `bin/llvm-config` ; la compilation vérifie la
version majeure au démarrage et refuse toute version antérieure à 21.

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

(Une fois les archives précompilées publiées.) Gatekeeper bloque le binaire
téléchargé. Supprimez l’attribut de quarantaine :

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

Le binaire ne figure pas dans `$PATH`. Soit vous le réinstallez dans
`/usr/local/bin` (qui figure dans le `$PATH` par défaut sous Linux et macOS),
soit vous ajoutez le répertoire que vous avez utilisé :

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### La vérification SMT expire (timeout) {#smt-verification-times-out}

Augmentez le délai d’expiration par obligation dans votre manifeste :

```toml
[verify]
solver_timeout_ms = 10000
```

ou sur une fonction particulière :

```verum
@verify(formal, timeout_ms = 10000)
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
