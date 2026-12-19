---
sidebar_position: 1
title: "Installation"
description: "Installer Verum — récupérer une version de développement quotidienne précompilée pour Linux, macOS ou Windows, ou compiler depuis les sources."
locale: "fr"
canonicalId: "getting-started/installation"
canonicalSha256: "1058f77556469e78"
slug: "/fr/docs/getting-started/installation"
---

# Installation {#installation}

Verum est distribué sous la forme d'un **binaire unique** — `verum` — qui réunit le compilateur, l'interpréteur, le serveur LSP, Studio, le formateur et l'exécuteur de tests. Les archives de distribution empaquettent cet exécutable. Les compilations actuelles peuvent encore nécessiter des bibliothèques partagées système ou tierces ; consultez l'[état des dépendances](#what-the-verum-binary-itself-links-against) ci-dessous.

Deux voies s'offrent à vous pour l'obtenir :

- **[Versions de développement](#dev-builds-rolling-release)** — binaires précompilés pour les six plateformes prises en charge, recompilés automatiquement **chaque jour** et publiés sous une version continue `dev`. C'est le moyen le plus rapide d'essayer Verum : aucune chaîne d'outils ni compilation requise.
- **[Compiler depuis les sources](#build-from-source)** — compiler vous-même la chaîne d'outils. Nécessaire pour les plateformes hors de la matrice précompilée, ou si vous souhaitez travailler sur le compilateur.

:::info{title="Pré-version, mais précompilée chaque jour"}

Verum n'a pas encore étiqueté de version `0.1.0` — le langage est toujours en développement actif. À la place, une tâche d'intégration continue publie une **version continue `dev`** : l'ensemble de la matrice de plateformes est recompilé quotidiennement et l'unique étiquette [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) est déplacée de force vers le commit fraîchement compilé, de sorte que ses ressources reflètent toujours un commit récent de `main`. Il s'agit de versions de pointe — attendez-vous à des changements rapides d'un jour à l'autre. Consultez **[Versions de développement](#dev-builds-rolling-release)** ci-dessous.

Les archives versionnées (`verum-v0.1.0-<triple>.tar.gz`) seront publiées par le [workflow de release](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml) lorsque la première étiquette `v*` arrivera ; la section [Versions numérotées](#versioned-releases-once-tagged) est conservée comme référence anticipée de ce flux.
:::

## Plateformes prises en charge {#supported-platforms}

La version continue `dev` compile **six** triplets cibles chaque jour. Cinq sont non expérimentaux ; Windows sur ARM est compilé au mieux (*best-effort*) et peut occasionnellement manquer parmi les ressources d'un jour donné.

| Plateforme | Triplet cible | Version `dev` |
|----------|---------------|---------------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ quotidienne |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ quotidienne |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ quotidienne |
| macOS Intel | `x86_64-apple-darwin` | ✅ quotidienne |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ quotidienne |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ expérimentale |
| Linux musl / autre | — | Compiler depuis les sources |

Tout ce qui sort de cette matrice nécessite une [compilation depuis les sources](#build-from-source).

### Ce à quoi le binaire `verum` lui-même est lié {#what-the-verum-binary-itself-links-against}

La **CLI hôte `verum` et son interpréteur peuvent utiliser la libc et les bibliothèques système de base**. L'exigence de déploiement est que l'outil téléchargé s'exécute sur une installation propre du système d'exploitation cible documenté, sans bibliothèques tierces installées séparément. Le contrat strict sans libc s'applique aux [programmes AOT générés](#what-programs-compiled-by-verum-build-link-against).

Le [workflow réutilisable de compilation du binaire](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml) utilise des cibles hôtes ordinaires Rust GNU/Linux et MSVC/Windows. Il n'établit pas de version minimale universelle de glibc ni ne prouve la portabilité sur un système vierge. Les dépendances doivent être vérifiées sur l'artefact exact :

| Plateforme | Vérification de compatibilité CLI |
|----------|-------------------------|
| Linux | Comparer l'interpréteur ELF, les bibliothèques `NEEDED` et les versions de symboles (`readelf -l`, `readelf -d`, `readelf --version-info`) avec la base de référence de la distribution prise en charge. |
| macOS | Vérifier les imports `otool -L` et la cible de déploiement. Les bibliothèques système peuvent être utilisées ; aucun chemin Homebrew externe ne doit être requis sur une installation propre. |
| Windows | Vérifier les imports PE (`dumpbin /imports`) par rapport à la base de référence Windows prise en charge. L'utilisation du CRT est autorisée pour la CLI, mais la disponibilité de chaque composant d'exécution importé doit être vérifiée. |

Les résultats d'inspection des dépendances spécifiques à une version figurent dans le [rapport d'inspection des artefacts](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json), qui identifie les téléchargements inspectés. Les ressources continues peuvent évoluer ; vérifiez le binaire exact que vous prévoyez de distribuer. Un exécutable empaqueté seul n'établit pas la compatibilité avec un système d'exploitation vierge.

Les imports Homebrew absolus ne respectent pas l'exigence d'un macOS vierge. Sous Linux, comparez les versions de symboles glibc requises et les autres bibliothèques partagées avec la distribution cible. Sous Windows, vérifiez la disponibilité du CRT sur la base de référence prise en charge ; exiger l'installation séparée d'un paquet redistribuable ne respecte pas l'exigence de déploiement.

Les compilations depuis les sources nécessitent les outils hôtes listés [ci-dessous](#build-from-source) ; ces outils de compilation ne constituent pas une exigence d'exécution pour l'utilisateur final. La [page d'architecture](/fr/docs/architecture/no-libc-architecture) sépare les vérifications de compatibilité CLI des vérifications strictes des programmes AOT générés.

Le moteur SMT est intégré au binaire et acheminé via des profils de capacités ([routage SMT](/fr/docs/verification/smt-routing)) ; aucune installation de solveur séparée n'est requise pour les flux par défaut. Installez les prouveurs externes sélectionnés lorsque vous exécutez `verum audit --external-prover-replay`. Sa sélection par défaut comprend Lean 4, Coq / Rocq et Isabelle/HOL. [Vérification par prouveur externe](/fr/docs/architecture/external-prover-verification)

### Ce à quoi les programmes compilés par `verum build` sont liés {#what-programs-compiled-by-verum-build-link-against}

Les programmes AOT générés doivent respecter ces frontières d'exécution strictes :

| Cible | Frontière d'exécution requise | Point d'entrée |
|--------|---------------------------|-------------|
| Linux | Appels système directs du noyau, sans libc | `_start` |
| macOS | `libSystem.B.dylib` ; les frameworks GPU utilisés explicitement ajoutent des dépendances | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`, sans MSVC CRT / UCRT | `mainCRTStartup` |
| FreeBSD | Appels système directs du noyau, sans libc | `_start` |
| Embarqué / bare-metal | Aucun runtime OS | `Reset_Handler` |
| WASM-WASI | Imports hôtes WASI | `_start` |

`NoLibcConfig` décrit la configuration de l'éditeur de liens natif, mais certains liens pilotés par le compilateur peuvent encore utiliser des bibliothèques par défaut, et les chemins de terminal conservent des travaux de migration spécifiques aux cibles. L'affichage numérique ordinaire utilise désormais un formateur dédié et un écrivain commun tenant compte de la cible ; des vérifications ciblées sur le code généré ne certifient pas chaque chemin d'exécution ni chaque binaire publié. Sélectionner l'AOT ou `--static-link` ne prouve donc pas la conformité sans libc. Auditez la sortie réelle à l'aide de la [procédure de vérification](/fr/docs/architecture/no-libc-architecture#5-verification-procedure). Une assertion d'ELF statique exige d'inspecter l'ELF produit, et non d'extrapoler à partir d'un triplet cible ou d'une compilation réussie.

## Versions de développement (publication continue) {#dev-builds-rolling-release}

Le moyen le plus rapide d'exécuter Verum aujourd'hui : téléchargez un binaire précompilé depuis la publication continue [`dev`](https://github.com/verum-lang/verum/releases/tag/dev). Vous n'avez pas besoin de compiler LLVM ni Verum pour utiliser une ressource téléchargée, mais ses [exigences en bibliothèques partagées](#what-the-verum-binary-itself-links-against) s'appliquent toujours.

**Fonctionnement de la publication `dev`.** Une tâche GitHub Actions recompile l'ensemble de la matrice de six triplets **une fois par jour (06:00 UTC)** — et à la demande après un correctif important — puis déplace de force l'unique étiquette `dev` sur le commit compilé et remplace chaque ressource. La release ne contient donc toujours que les binaires d'un seul commit récent de `main`, actualisés chaque jour. Aucun objet de release ancien ne s'accumule tant que le langage est antérieur à la `0.1.0`.

:::caution{title="Il s'agit d'instantanés de développement"}
Les binaires `dev` suivent la pointe de `main` et leur comportement peut changer d'un jour à l'autre. Ils sont idéaux pour essayer le langage et suivre ses progrès, mais figez une compilation depuis les sources si vous avez besoin d'un point de référence stable pour un projet. Il n'y a pas encore de garantie de rétrocompatibilité entre deux versions `dev`.
:::

Chaque exécution publie, par triplet, une archive `verum-dev-<triple>.tar.gz` (Linux / macOS) ou `verum-dev-<triple>.zip` (Windows) ainsi qu'un fichier `.sha256` correspondant. Le binaire à l'intérieur est la chaîne d'outils `verum` décrite [ci-dessus](#what-the-verum-binary-itself-links-against).

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Pour Linux ARM64, remplacez `x86_64-unknown-linux-gnu` → `aarch64-unknown-linux-gnu` dans chaque URL.

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper met en quarantaine les binaires téléchargés ; supprimez l'attribut xattr :
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Pour macOS Intel, remplacez `aarch64-apple-darwin` → `x86_64-apple-darwin`.

### Windows (x64) {#windows-x64}

Téléchargez `verum-dev-x86_64-pc-windows-msvc.zip` et son fichier `.sha256` depuis la [release `dev`](https://github.com/verum-lang/verum/releases/tag/dev), vérifiez l'empreinte, puis placez `verum.exe` dans votre `PATH` :

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# Vérifier (comparer les deux empreintes) :
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# Ajoutez $env:USERPROFILE\verum à votre PATH, puis :
verum --version
```

Windows sur ARM (`aarch64-pc-windows-msvc`) est compilé au mieux et peut être absent certains jours — rabattez-vous sur une compilation depuis les sources (via WSL2) si la ressource manque.

### Rester à jour {#staying-current}

Il n'existe pas de commande `verum upgrade`. Pour passer à la dernière version `dev`, téléchargez à nouveau l'archive correspondant à votre plateforme et remplacez le binaire sur place — les URL `dev` ci-dessus pointent toujours vers la compilation quotidienne la plus récente. Les processus déjà en cours conservent leur ancien inœud ouvert jusqu'à leur redémarrage.

## Compiler depuis les sources {#build-from-source}

Cette voie vous permet de compiler la chaîne d'outils vous-même. Utilisez-la pour les plateformes hors de la [matrice précompilée](#supported-platforms), pour obtenir une référence stable et figée, ou pour travailler sur le compilateur. Le compilateur Verum est écrit dans le langage hôte et utilise des fonctionnalités instables qui nécessitent la chaîne d'outils **nightly**. Après avoir installé les prérequis hôtes ci-dessous, `cargo build` gère la compilation du compilateur et la préparation de LLVM. Cette automatisation n'implique pas que l'exécutable obtenu soit dépourvu de dépendances à des bibliothèques partagées.

### 1. Installer les prérequis {#1-install-prerequisites}

La compilation de Verum nécessite uniquement une chaîne d'outils Rust et les outils de compilation C/C++ standard — `cargo build` récupère tout le reste (y compris la compilation des sources de LLVM) automatiquement la première fois.

| Outil | Version | Notes |
|------|---------|-------|
| **Rust nightly** | Le canal exact figé dans [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) | `cargo` lit le fichier de chaîne d'outils et télécharge automatiquement le nightly adéquat lors de votre première compilation. |
| **Compilateur C++** | clang 12+, gcc 9+ ou MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | recommandé (Make fonctionne aussi) | Compilations nettement plus rapides. |
| **Git** | 2.30+ | Utilisé pour la récupération des sous-modules et les dépendances natives clonées automatiquement. |
| **Disque** | ~50 Go libres | La majeure partie correspond à des fichiers temporaires de compilation ; l'arborescence finale occupe ~3 Go. |
| **RAM** | 16 Go recommandés | Le pic lors de l'édition de liens nécessite ~12–14 Go. |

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
xcode-select --install        # Chaîne d'outils C/C++ d'Apple
brew install cmake ninja git zstd
```

Les Apple Command Line Tools fournissent `clang`, `make`, `ar`, etc. ; Homebrew fournit le reste. macOS inclut déjà `git` et `curl`.

**Windows :**

Les compilations natives avec MSVC ne sont pas prises en charge par les scripts de compilation natifs du dépôt. Utilisez **WSL2** avec l'une des recettes Linux ci-dessus (recommandé) ou **MSYS2 / Git-Bash** avec ces paquets :

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Si vous souhaitez éviter entièrement la compilation LLVM intégrée sous Windows, pointez la compilation vers une arborescence LLVM précompilée via la variable d'environnement `VERUM_LLVM_DIR` (voir [dépannage](#troubleshooting)).

#### Installer rustup + nightly {#install-rustup-nightly}

Si vous n'avez pas encore `rustup` :

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

Une fois `rustup` installé, `cargo` lit `rust-toolchain.toml` à la racine du dépôt et télécharge automatiquement le canal nightly adéquat lors de votre première compilation — aucune étape manuelle `rustup default nightly` n'est nécessaire. Le fichier de chaîne d'outils fige également les bons composants (`rustfmt`, `clippy`, `rust-src`, `rust-analyzer`) afin que l'intégration dans l'éditeur fonctionne sans configuration supplémentaire.

### 2. Cloner avec les sous-modules {#2-clone-with-submodules}

Le dépôt embarque les sources des solveurs SMT intégrés ainsi que quelques autres dépendances natives sous forme de sous-modules Git. Clonez avec `--recursive` pour les récupérer :

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

Si vous avez déjà cloné sans `--recursive` :

```bash
git submodule update --init --recursive
```

### 3. Compiler et installer le compilateur Verum {#3-build-install-the-verum-compiler}

Choisissez l'une ou l'autre voie — elles produisent le même binaire et diffèrent uniquement par le fait que `cargo` l'ajoute ou non à votre `$PATH`.

**Option A — `cargo install` (recommandée) :** place le binaire dans `~/.cargo/bin` (que `rustup` ajoute déjà à votre `$PATH`).

```bash
cargo install --path crates/verum_cli --force
```

`--force` remplace une installation précédente par le binaire fraîchement compilé ; omettez ce drapeau s'il s'agit de votre première installation.

**Option B — `cargo build` + installation manuelle :** conserve le binaire dans `target/release/` et vous laisse le copier où vous le souhaitez.

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# Ou variante sans sudo :
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # ou ~/.zshrc
```

Les deux voies effectuent le même travail complet de bout en bout la première fois :

- les solveurs SMT intégrés sont compilés et liés statiquement ;
- la dépendance native LLVM est compilée et installée automatiquement dans l'arborescence (~30–60 min sur une machine 4 cœurs, entièrement silencieuse hormis les lignes `warning:` de cargo) ;
- chaque crate de l'espace de travail est compilée avec l'ensemble complet des fonctionnalités par défaut (`verification`, `parallel-compilation`, `incremental`, `profiling`, `distributed-cache`, `redis-cache`, `ipfs`).

Chaque capacité visible par l'utilisateur est ACTIVÉE par défaut — il n'y a pas d'option `--features verification` à retenir. Désactivez certaines fonctionnalités uniquement si vous avez une raison précise de livrer un binaire restreint (par exemple `--no-default-features --features parallel-compilation` pour une compilation sans vérification).

Comptez **10–25 minutes** pour l'espace de travail Rust lui-même, en plus de la compilation unique de LLVM. Les compilations ultérieures réutilisent les dépendances inchangées. Les modifications apportées au compilateur ou à la bibliothèque standard peuvent recompiler l'archive de bibliothèque standard intégrée, si bien qu'une compilation incrémentale peut encore prendre un temps conséquent.

### 4. Vérifier {#4-verify}

```bash
verum --version
verum info --all
```

Vous devriez voir la version `0.1.0` ainsi que la ligne `LLVM-linked-21.x` dans la sortie de `verum info --all`.

### Compilations allégées (omettre certaines fonctionnalités) {#stripped-builds-omit-selected-features}

La compilation par défaut embarque toutes les capacités visibles par l'utilisateur. Si vous avez une raison spécifique d'en exclure une (conteneurs CI sans solveurs SMT, chaînes d'outils embarquées, etc.), passez `--no-default-features` et réactivez le sous-ensemble dont vous avez réellement besoin :

```bash
# Compilation sans vérification — supprime `verum verify` et la vérification
# des raffinements. `verum run` / `check` / `test` / REPL fonctionnent toujours.
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM est toujours lié (le moteur de génération de code n'est pas placé derrière un drapeau de fonctionnalité) ; pour ignorer entièrement la compilation de LLVM, vous devez actuellement pointer vers un LLVM précompilé via `VERUM_LLVM_DIR` ou attendre les étiquettes de binaires précompilés.

## Versions numérotées (une fois étiquetées) {#versioned-releases-once-tagged}

Lorsque la première étiquette `v*` sera poussée, le [workflow de release](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml) publiera une release GitHub normale (non pré-version) avec des notes générées et une archive par triplet, en utilisant la même matrice à six plateformes et le même empaquetage que les versions `dev` — seule la chaîne de version dans le nom change :

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS, ex. verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz
verum-<tag>-<triple>.zip         # Windows
```

Chaque archive est accompagnée d'un fichier `.sha256` correspondant, et la release comporte en plus un fichier combiné `SHA256SUMS`. L'installation est identique aux [étapes des versions `dev`](#dev-builds-rolling-release) ci-dessus — remplacez l'URL `dev` par l'URL versionnée (`.../releases/download/<tag>/verum-<tag>-<triple>...`). Tant que cette première étiquette n'existe pas, utilisez une version `dev` ou une compilation depuis les sources ; les URL versionnées renvoient une erreur 404.

## Vérifier l'installation {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

Pour obtenir les détails complets sur la compilation, le moteur de génération de code et les fonctionnalités, utilisez `verum info --all` :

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

`verum info --features` et `verum info --llvm` restreignent la sortie à une seule section si vous le souhaitez.

### Vérifier la santé de l'installation {#check-installation-health}

```bash
verum doctor
```

Cette commande vérifie la version du compilateur, le répertoire utilisateur, les caches, le stockage de contenu, la grammaire des permissions et le fichier de verrouillage du projet lorsqu'il est présent. Utilisez `verum doctor --json` pour obtenir un rapport exploitable par machine. Consultez [Santé et diagnostics CLI](/fr/docs/tooling/cli#health-diagnostics-verum-doctor).

### Diagnostiquer la pile de vérification {#diagnose-the-verification-stack}

Utilisez **`verum smt-info`** pour les diagnostics du solveur :

```bash
verum smt-info
```

Elle indique la disponibilité des solveurs SMT, le routage de repli et la configuration actuelle des délais par module. Si la validation des raffinements ou les obligations `@verify(formal)` posent problème, commencez ici.

## Complétions de shell {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — installer une fois dans n'importe quel répertoire de $fpath
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` accepte `bash`, `zsh`, `fish`, `powershell` et `elvish`. Exécutez `verum completions --help` pour vérifier les choix pris en charge par votre binaire installé.

## Compilation croisée de programmes Verum {#cross-compiling-verum-programs}

Le compilateur accepte un drapeau `--target <triple>` sur `verum build` qui transmet directement le triplet au générateur de code LLVM :

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

Il n'existe aujourd'hui **aucune commande `verum target list`**, **aucune commande `verum target add`** et **aucune commande `verum sdk install`**. Concrètement, cela signifie :

- La chaîne du triplet n'est pas validée par la CLI — vous obtiendrez des erreurs de LLVM si vous passez un triplet inconnu du backend.
- L'édition de liens finale requiert les outils de la plateforme (`ld`, `lld` ou l'éditeur de liens de la plateforme) ainsi que tout SDK/sysroot nécessaire à cette cible. Ceux-ci ne sont pas fournis par `verum` ; installez-les via le gestionnaire de paquets de votre système ou votre configuration habituelle de compilation croisée.
- Pour l'embarqué / WASM, configurez `[cross_compile]` et `[llvm]` dans votre `verum.toml` (voir ci-dessous) afin de figer le processeur cible et ses fonctionnalités.

## Manifeste du projet (`verum.toml`) {#project-manifest-verum-toml}

Les projets utilisent un manifeste `verum.toml` (la casse `Verum.toml` est également acceptée sur les systèmes de fichiers sensibles à la casse). La section de premier niveau est `[cog]`, et non `[verum]` :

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
default_strategy = "static"      # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # optionnel — surcharge l'hôte
target_cpu     = "native"
target_features = []

[build]
# paramètres de compilation
```

Autres sections existantes : `[dev_dependencies]`, `[build_dependencies]`, `[features]`, `[profile]`, `[workspace]`, `[lsp]`, `[registry]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]`, `[types]`, `[runtime]`, `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`. Seuls les champs que vous modifiez doivent être présents ; les valeurs par défaut sont intégrées.

Figer une version spécifique de `verum` dans le manifeste n'est pas encore implémenté — figez le binaire au niveau de l'installation.

## Intégration IDE {#ide-integration}

### VS Code {#vs-code}

Installez l'extension **Verum Language Support** :

```
ext install verum-lang.verum
```

L'extension détecte automatiquement `verum` dans `$PATH` et lance `verum lsp` sur tout fichier `.vr`. Consultez **[Extension VS Code](/fr/docs/tooling/vscode-extension)** pour la liste complète des fonctionnalités, commandes, options de configuration et le dépannage.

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

Supprimez le compilateur selon la méthode utilisée pour l'installer :

```bash
# Installé avec cargo install :
cargo uninstall verum_cli

# Copié dans /usr/local/bin :
sudo rm /usr/local/bin/verum
```

Le répertoire utilisateur `~/.verum/` subsiste après la suppression du compilateur. Il peut contenir des paramètres, des clés de signature, des statistiques de vérification, des caches (y compris les exécutables de scripts compilés) et des SDK sources optionnels de la bibliothèque standard installés avec `verum stdlib install`. Conservez les paramètres ou clés dont vous avez besoin avant de supprimer ce répertoire. Les fichiers sources des projets résident dans leurs propres répertoires.

## Dépannage {#troubleshooting}

### `404: Not Found` sur l'URL de l'archive de release {#404-not-found-on-the-release-archive-url}

Si une URL **versionnée** (`.../releases/download/v0.1.0/...`) renvoie une erreur 404, c'est qu'aucune étiquette de ce type n'existe encore — aucune release `v*` n'a été publiée. Utilisez une **[version `dev`](#dev-builds-rolling-release)** ou une **[compilation depuis les sources](#build-from-source)** à la place.

Si une URL **`dev`** (`.../releases/download/dev/verum-dev-<triple>...`) renvoie une erreur 404, vérifiez que le triplet dans le nom de fichier correspond exactement à votre plateforme (par exemple `x86_64-unknown-linux-gnu`, et non `linux-x86_64`) — les noms des ressources utilisent les triplets cibles complets de LLVM. La ressource expérimentale `aarch64-pc-windows-msvc` peut également être réellement absente un jour où sa tâche de compilation a échoué ; rabattez-vous sur une compilation depuis les sources.

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

Le fichier `rust-toolchain.toml` du dépôt fige le canal nightly et `rustup` tentera de le télécharger lors de la première compilation. Si le téléchargement échoue :

* Vérifiez que `rustup` est installé (`rustup --version`).
* Vérifiez que `rustup` peut joindre `https://static.rust-lang.org` (problème de proxy / pare-feu d'entreprise).
* Essayez une installation manuelle : `rustup toolchain install nightly`.

### La compilation native échoue en cours de route {#native-build-fails-partway-through}

Le premier `cargo build` lance automatiquement une compilation LLVM intégrée. Si elle échoue, cela indique généralement un prérequis manquant, et non un bogue de Verum. Échecs courants et paquets à installer :

* `cmake: command not found` — installez CMake (3.20+) selon la recette par plateforme de l'étape 1.
* `ninja: command not found` — installez Ninja (ou utilisez `gmake` / `make` ; CMake s'y rabattra).
* `c++: command not found` / `error: invalid C++ compiler` — installez la chaîne d'outils C++ de la plateforme (`build-essential` sur les systèmes dérivés de Debian, `xcode-select --install` sur macOS, `mingw-w64-x86_64-gcc` de MSYS2 sous Windows).
* `No space left on device` — la compilation de LLVM nécessite ~50 Go d'espace disque temporaire ; nettoyez `target/` et `llvm/build/` et libérez de l'espace.
* La compilation s'interrompt lors de l'édition de liens à cause de l'OOM killer — définissez `CMAKE_BUILD_PARALLEL_LEVEL=2` (ou moins) avant `cargo build` pour plafonner la consommation mémoire de l'étape de liaison parallèle.

Si l'installation de LLVM s'est terminée mais que la compilation se plaint encore :

```bash
ls llvm/install/bin/llvm-config   # doit exister
```

L'absence de `llvm-config` après la compilation automatique signifie que le script s'est arrêté prématurément. Inspectez `llvm/build.log` pour en connaître la raison et relancez `cargo build` une fois le problème corrigé ; la compilation reprend là où elle s'est arrêtée.

### Pointer la compilation vers un LLVM précompilé {#pointing-the-build-at-a-prebuilt-llvm}

Si vous disposez déjà d'une arborescence LLVM 21 compatible avec Verum (correspondant à la configuration de projet / cible / `MinSizeRel` de `llvm/llvm.toml`), évitez la compilation automatique en exportant `VERUM_LLVM_DIR` :

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

Le répertoire doit contenir `bin/llvm-config` ; le processus de compilation vérifie la version majeure au démarrage et refuse toute version antérieure à 21.

### Linux : `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

Cette erreur identifie une dépendance de l'exécutable hôte téléchargé. Inspectez cet artefact exact avec `readelf --version-info` et `readelf -d` ; il n'existe pas de version minimale universelle de glibc établie pour toutes les versions continues. Utilisez une compilation compatible avec votre hôte ou [compilez depuis les sources](#build-from-source) avec la chaîne d'outils de votre système. La matrice de publication actuelle contient des triplets GNU/Linux, et non une ressource musl distincte. Une dépendance libc pour la CLI hôte est autorisée ; ses versions de symboles doivent correspondre à la base de référence OS annoncée. Ceci est distinct de l'[exigence stricte sans libc pour les programmes AOT générés](/fr/docs/architecture/no-libc-architecture).

### macOS : « cannot be opened because the developer cannot be verified » {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

(Une fois les archives précompilées publiées.) Gatekeeper bloque le binaire téléchargé. Supprimez l'attribut de quarantaine :

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

Le binaire ne figure pas dans `$PATH`. Soit réinstallez-le dans `/usr/local/bin` (qui est présent dans le `$PATH` par défaut sous Linux et macOS), soit ajoutez le répertoire utilisé :

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### La vérification SMT expire {#smt-verification-times-out}

Augmentez le délai par obligation dans votre manifeste :

```toml
[verify]
solver_timeout_ms = 10000
```

ou sur une fonction particulière :

```verum
@verify(formal, timeout_ms = 10000)
fn hard_to_prove() { ... }
```

### Un proxy d'entreprise bloque le téléchargement {#corporate-proxy-blocks-the-download}

`curl` respecte `https_proxy` / `HTTPS_PROXY` :

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

Il en va de même pour `cargo` / `rustup` — tous deux honorent la variable d'environnement standard `HTTPS_PROXY` pour récupérer les crates et les chaînes d'outils.

## Prochaines étapes {#next-steps}

- **[Bonjour, le monde](/fr/docs/getting-started/hello-world)** — écrire et exécuter votre premier programme.
- **[Tour du langage](/fr/docs/getting-started/tour)** — les fonctionnalités principales en contexte.
- **[Structure d'un projet](/fr/docs/getting-started/project-structure)** — `verum.toml`, modules, paquets cog, organisation d'espace de travail.
- **[Référence CLI](/fr/docs/reference/cli-commands)** — chaque sous-commande et chaque drapeau existant.
