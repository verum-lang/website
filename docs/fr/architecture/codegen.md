---
sidebar_position: 6
title: Génération de code
description: "Documentation Verum : Génération de code."
locale: "fr"
canonicalId: "architecture/codegen"
canonicalSha256: "52bf2961d59dbbf7"
slug: "/fr/docs/architecture/codegen"
---

# Génération de code {#code-generation}

`verum_codegen` traduit le bytecode VBC (Verum Bytecode) en code machine
natif via deux backends : **LLVM** pour la compilation CPU anticipée (AOT),
et **MLIR** pour le chemin GPU (fonctions `@device(gpu)`, noyaux de
tenseurs). Aucun des deux n’est un JIT ; Verum dispose de deux et seulement
deux modes d’exécution : l’interpréteur VBC et le binaire natif abaissé en
AOT. Tout ce que `verum_codegen` produit est compilé à l’avance (AOT).

## Backend LLVM {#llvm-backend}

Situé dans `verum_codegen::llvm`. Organisé par préoccupation : abaissement
des instructions (`instruction.rs`), traduction VBC (`vbc_lowering.rs`),
helpers d’exécution (`runtime.rs`), trampolines FFI (`ffi.rs`), mappage
des intrinsèques tenseurs / SIMD (`tensor_ir.rs`, `simd.rs`), IR spécifique
à la plateforme (`platform_ir.rs`) et filtrage par triplet cible
(`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` parcourt les fonctions VBC et émet de l’LLVM IR :

- Les **valeurs** deviennent des registres SSA.
- Le **flot de contrôle** correspond aux blocs de base LLVM + `br` / `br-cond`.
- Les **appels de fonction** correspondent à `call` / `invoke` (ce dernier
  pour les contextes propageant des exceptions).
- Les **vérifications CBGR** s’abaissent en une séquence chargement–comparaison–branchement,
  ensuite optimisée par les passes de LLVM.
- Les **opcodes cubiques** s’abaissent en identité / no-op (effacement des
  preuves).

### Stockage des résultats d’appels de tableaux {#storage-of-array-call-results}

Un type de résultat de taille fixe `[T; N]` spécifie son type d’élément et
sa longueur. La valeur retournée peut utiliser un stockage en liste ou un
stockage numérique compacté (packed), selon le producteur sélectionné. Les
liaisons d’appels inférées comme celles typées explicitement préservent
cette distinction : la signature seule ne sélectionne pas un chargement
compacté et ne copie pas le résultat dans un tampon contigu.

L’abaissement natif examine le corps exécutable final sélectionné pour
l’appel. Il peut suivre les allocations en ligne droite et les déplacements
de valeurs pris en charge jusqu’au registre retourné, en distinguant les
résultats en liste des résultats compactés même lorsque deux fonctions ont
des signatures de tableaux identiques. L’indexation, l’affectation indexée
et la longueur utilisent les mêmes preuves de stockage. L’indicateur de
corps source d’une déclaration établit la présence d’un corps, non la
disposition physique de son résultat.

Cette analyse est conservatrice. Les producteurs inconnus, les résultats
relayés depuis un autre appel, les chemins de retour mixtes et la propriété
ambiguë du corps sélectionné ne fournissent aucune preuve de stockage. Les
résultats de tableaux compactés ou inconnus dans une fonction comportant un
accès générique aux éléments ou à la longueur et un flot de contrôle non
pris en charge, y compris les branchements et les boucles, font échouer la
compilation native. Une fonction combinant un paramètre de tableau fixe —
y compris une référence vers un tel tableau — avec un accès générique aux
éléments ou à la longueur est également refusée tant que le stockage de
son argument n’est pas établi. Ces refus signalent
`Unproven native array storage` ; ils ne peuvent pas être remplacés par un
stub retournant zéro avec succès.

L’implémentation réside dans
`crates/verum_vbc/src/codegen/statements.rs` et
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Les contrôles sur source et bytecode décodé couvrent les liaisons de
résultat `Byte`, `UInt32` et `Float`, inférées et explicites, pour les
producteurs en liste comme pour les producteurs compactés, y compris
l’indexation, la mutation et la longueur. Les vérifications ordinaires de
l’interpréteur couvrent également la
[conversion d’endianness](/fr/docs/stdlib/intrinsics#byte-conversion-limitations)
et une
[entrée à réponse connue pour SHA-256](/fr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Ces résultats n’établissent pas de conversions générales aux frontières
d’appel ni un exécutable AOT déployé. Retourner un tableau compacté en
tant que liste extensible reste une
[conversion distincte ayant ses propres limites](/fr/docs/language/types#returning-an-array-as-a-list).

### Support d’exécution {#runtime-support}

`runtime.rs` génère :
- Les fonctions d’aide CBGR (chemin rapide généré en ligne ouvert ; chemin
  lent émis comme helpers IR dans le même module).
- `Heap.new(value)` utilise l’allocateur de tas. Ses helpers d’allocation
  système sont `verum_os_alloc` et `verum_os_free`. Tous deux sont émis
  par `platform_ir.rs` vers `mmap` / `munmap` sous Unix et
  `VirtualAlloc` / `VirtualFree` sous Windows. Ces helpers implémentent la
  frontière OS de l’allocateur ; ils n’établissent pas l’ensemble des
  dépendances de l’exécutable complet — voir
  **[architecture sans libc](/fr/docs/architecture/no-libc-architecture)**.
- Les primitives de pile de contextes (empilement, dépilement, recherche).
- La machinerie de panique et de déroulement de pile (unwind).

### Trampolines FFI {#ffi-trampolines}

`ffi.rs` émet des trampolines pour les fonctions `extern "C"` :
- Marshalling des arguments (types Verum ↔ types C).
- Gestion de la valeur de retour.
- Conversion des exceptions (`errno` C / codes de retour → `Result` Verum).
- Protection CBGR des pointeurs sortants (enveloppés en `&unsafe T`).

### Tenseurs et SIMD {#tensor-and-simd}

`tensor_ir.rs` et `simd.rs` associent les opcodes de tenseurs et SIMD aux
intrinsèques de plateforme — SSE / AVX / AVX-512 sur x86_64, NEON sur
aarch64, repli scalaire sur les autres cibles. Les opérations tensorielles
qui possèdent une forme intrinsèque fusionnée sur la cible (flash
attention, layer norm, …) sont conservées comme une opération unique tout
au long de la chaîne afin que les intrinsèques constructeur puissent être
émis directement plutôt que reconstruits à partir de `linalg` primitif.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` émet l’IR du langage de shading Metal pour les fonctions
`@kernel`.

### Assembleur en ligne {#inline-assembly}

`asm.rs` prend en charge `@llvm_only unsafe asm!(...)` pour les noyaux et
les pilotes. La disposition des champs de bits est gérée par `bitfield.rs`
pour les E/S mappées en mémoire (MMIO).

## Backend MLIR {#mlir-backend}

Situé dans `verum_codegen::mlir`. Il gère le chemin GPU (fonctions
`@device(gpu)` et noyaux de tenseurs). Le backend LLVM gère l’AOT CPU ;
MLIR prend en charge la famille de cibles GPU.

MLIR est invoqué **uniquement lors de la compilation AOT**. Il n’y a aucune
compilation juste-à-temps en Verum — les noyaux GPU sont compilés vers
leur IR cible (PTX, HSACO, SPIR-V, Metal AIR) pendant `verum build` et
embarqués dans l’exécutable final. Le runtime recherche un noyau par ID et
le lance ; il n’invoque jamais MLIR.

### Pile de dialectes {#dialect-stack}

Le VBC s’abaisse progressivement à travers une hiérarchie fixe de dialectes :

```mermaid
flowchart TD
    VBC[["Opcodes tenseurs / SIMD VBC"]]
    VT["verum.tensor<br/><i>personnalisé · préserve la sémantique Verum</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

Les passes dans `passes/` pilotent chaque étape d’abaissement. Les
dialectes standard (`arith`, `cf`, `math`, `memref`) assurent la plomberie ;
`verum.tensor` conserve les informations de forme de haut niveau assez
longtemps pour que les passes de fusion s’exécutent avant de passer à
`linalg`.

### Correspondance VBC → dialectes (sélection) {#vbc-dialect-mapping-selected}

| Opcode VBC | `verum.tensor` | `linalg` | Abaissement cible |
|------------|----------------|----------|-------------------|
| `TENSOR_MATMUL` (0xE8) | `verum.matmul` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TENSOR_CONV` (0xEA) | `verum.conv2d` | `linalg.conv_2d_nhwc` | GEMM implicite |
| `TENSOR_SOFTMAX` (0xF4) | `verum.softmax` | `scf.for` + `arith` | softmax en ligne |
| `TENSOR_LAYERNORM` (0xF5) | `verum.layer_norm` | personnalisé | noyau fusionné |
| `TENSOR_BATCHNORM` (0xF6) | `verum.batch_norm` | personnalisé | noyau fusionné |
| `TENSOR_EINSUM` (0xEC) | `verum.einsum` | `linalg.generic` | spécifique à la cible |
| `TENSOR_FLASH_ATTENTION` (0xFC) | `verum.attention` | — | intrinsèque |

Flash attention reste une opération unique jusqu’à la cible — l’abaissement
émet directement des intrinsèques constructeur plutôt que de reconstituer le
motif à partir de `linalg`.

### Cibles GPU {#gpu-targets}

Quatre backends partagent le pipeline MLIR. La correspondance canonique est
l’énumération `GpuTarget` dans
`crates/verum_codegen/src/mlir/vbc_lowering.rs` — chaque ligne ci-dessous
est une projection directe des accesseurs `target_triple()` / `dialect()` /
`memory_space()` de cette énumération :

| Cible | Triplet cible MLIR        | Dialecte principal | Espace mémoire memref |
|-------|---------------------------|--------------------|:---------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1 (global périphérique) |
| ROCm (AMD)                  | `amdgcn-amd-amdhsa`       | `rocdl`         | 1 (global périphérique) |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0 (partagé hôte)        |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0 (partagé hôte)        |

Deux partitions naturelles sur la surface de `GpuTarget` :

* **Mémoire globale du périphérique** (`memory_space == 1`) : CUDA + ROCm.
  Ces cibles disposent d’un espace d’adressage distinct sur le périphérique ;
  les attributs memref épinglent les allocations en mémoire globale du
  périphérique.
* **Mémoire partagée avec l’hôte** (`memory_space == 0`) : Vulkan + Metal.
  L’espace d’adressage 0 est celui par défaut ; le modèle partagé avec l’hôte
  permet au CPU et au GPU d’accéder à la même allocation sans copie
  explicite. Une classification erronée sur cet axe compile silencieusement
  de faux attributs memref — ce qui est verrouillé par le test
  `meta_pin_gpu_target_round_trip_unique_and_classification` dans la crate
  d’abaissement.

Les tailles de tuiles pour `matmul` sont choisies à chaque lancement par la
passe MLIR `gpu.lower-matmul-tile` en fonction des capacités détectées du
périphérique plutôt que déclarées statiquement par cible — les valeurs
varient selon la version CUDA SM, la variante ROCm CDNA, le pilote Vulkan et
la famille GPU Metal, et ne peuvent pas être énumérées dans un tableau à une
seule ligne par cible.

### Compilation AOT {#aot-compilation}

`aot/` exécute le pipeline complet de passes et émet un fichier objet lié
avec le code hôte produit par LLVM. Chaque noyau GPU d’un binaire Verum est
produit ainsi — pendant `verum build`, jamais à l’exécution. La sortie est
un binaire spécifique à la cible (PTX, HSACO, SPIR-V ou Metal AIR) embarqué
dans l’exécutable et chargé par le runtime lors du premier lancement du
noyau.

### Mise en cache {#caching}

Les binaires de noyaux compilés sont mis en cache avec la clé
`(vbc_fingerprint, target, opt_level)` afin qu’une recompilation
incrémentale ne touche que les noyaux dont le VBC a réellement changé. Les
temps de première compilation varient selon la cible (~50 ms par noyau
pour NVPTX sur matériel moderne), mais ne sont payés qu’une fois par
modification, et non à chaque exécution du programme.

### Pourquoi le JIT n’est pas un niveau d’exécution de production {#why-jit-is-not-a-production-execution-tier}

Les deux niveaux d’exécution de **production** de Verum sont l’interpréteur
VBC (Niveau 0) et le binaire natif compilé AOT (Niveau 1). Un JIT adossé à
`ExecutionEngine` de MLIR existe sous forme du **mode expérimental
`CompilationMode::MlirJit`** (voir `pipeline.rs::CompilationMode` +
`pipeline/mlir.rs::JitEngine`) — son principal cas d’usage est le
rechargement à chaud pendant le développement interactif et la
recompilation incrémentale, et *non* la livraison de code en production.

Les raisons pour lesquelles le JIT reste hors de la liste des niveaux de
production :

  * L’interpréteur démarre déjà en quelques millisecondes et prend en charge
    l’intégralité du jeu d’instructions VBC (y compris les opcodes
    cubiques, HoTT et d’autodiff qu’un JIT devrait recompiler à chaque
    évolution du vérificateur de types).
  * Le chemin AOT produit du code natif qui égale ou dépasse les
    performances de pointe d’un JIT une fois échauffé — il n’y a aucun
    temps d’échauffement à éviter puisque l’interpréteur remplit le rôle
    d’exécution sans étape AOT.
  * Promouvoir le JIT en troisième niveau de production doublerait la
    surface combinatoire du backend (interpréteur × JIT × AOT, chacun avec
    ses propres abaissements de niveaux CBGR) sans viser un cas d’usage
    que les deux niveaux existants ne couvrent pas déjà.

L’infrastructure JIT conservée sous `crates/verum_codegen/src/mlir/jit/`
(moteur, rechargement à chaud, incrémental, REPL, résolveur de symboles)
n’est accessible qu’en sélectionnant explicitement le mode de compilation
expérimental `MlirJit` ; les flux canoniques `verum run` / `verum build`
passent respectivement par l’interpréteur / l’AOT.

### Binaires GPU {#gpu-binaries}

`gpu_binary.rs` assemble les `.metallib` Metal, modules SPIR-V ou blobs PTX /
HSACO issus des noyaux abaissés par MLIR et les embarque dans l’exécutable
final via la section `__TEXT,__const` de l’éditeur de liens (macOS) ou une
section dédiée `.rodata.verum_gpu` (Linux / Windows). Le runtime les
recherche par ID de noyau au moment du lancement ; le chemin de lancement
n’a aucune dépendance envers un contexte MLIR actif.

## Abaissement pour la différentiation automatique {#autodiff-lowering}

La différentiation automatique dispose de chemins distincts pour le
compilateur et l’interpréteur. La
[phase `@differentiable`](/fr/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
du compilateur construit des déclarations de dérivées à partir de l’AST
source. L’enregistrement scalaire dans l’interpréteur est implémenté dans
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
où l’arithmétique exécutée contribue des opérations à un ruban de gradient.

Certaines méthodes numériques source sélectionnées utilisent des appels
ordinaires de l’interpréteur, préservant les connexions de gradient pour
les [chemins de récepteur et d’arguments scalaires pris en charge](/fr/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Ceci est distinct de l’abaissement GPU via MLIR. L’AOT CPU, les gradients
de tenseurs et la différentiation de noyaux GPU exigent leur propre
validation ; les contrôles de l’interpréteur scalaire n’établissent ni la
fusion ni la prise en charge des gradients natifs.

## Édition de liens {#linking}

`link.rs` pilote l’enveloppe LLD intégrée (`verum_llvm_sys::lld`) et
définit la configuration d’édition de liens **sans libc** pour chaque
plateforme. Les frontières d’exécution requises pour les binaires AOT
générés sont :

- **Linux** : `lld` (variante ELF). Sans libc, sans libm, sans libpthread —
  les opérations d’exécution doivent utiliser des appels système directs.
- **macOS** : `lld` (variante Mach-O) liant uniquement `libSystem.B.dylib`,
  la frontière système prise en charge par Apple.
- **Windows** : `lld-link` liant uniquement `ntdll.dll` + `kernel32.dll`
  — sans CRT MSVC, sans UCRT.
- **FreeBSD** : `lld` (variante ELF) avec appels système directs.
- **Compilation croisée** : chaque décision de génération de code spécifique
  à une plateforme lit le triplet **cible**, jamais `cfg(target_os)` de
  l’hôte — voir
  [architecture sans libc](/fr/docs/architecture/no-libc-architecture) pour
  ce que cela garantit et ce qui reste ouvert. `verum` ne fournit **pas**
  de sysroots ni d’éditeurs de liens croisés ; l’édition de liens finale
  nécessite la chaîne d’outils propre à la cible, installée séparément.

Le repli sur le pilote de compilation n’active pas encore par défaut la
configuration complète sans libc. Certaines opérations d’exécution générées
conservent également des appels à la libc. Auditez l’exécutable AOT final ;
la présence de `NoLibcConfig` ne prouve pas que chaque édition de liens est
conforme. La CLI hôte et l’interpréteur peuvent utiliser la libc dans le
cadre de leur exigence distincte de compatibilité sur une cible propre.

Options LTO :
- `thin` (par défaut) : rapide, bon inlining.
- `full` : plus lent, optimisation inter-modules maximale.

Voir **[architecture sans libc](/fr/docs/architecture/no-libc-architecture)**
pour l’ensemble complet des règles et la procédure d’audit des liens par
plateforme (`readelf` / `otool` / `dumpbin`).

## Informations de débogage {#debug-information}

- **DWARF** sous Linux / macOS.
- **PDB** sous Windows.
- Débogage au niveau source : variables, types, expressions.
- **Prise en charge de l’en-tête CBGR** : les débogueurs peuvent afficher
  proprement la génération et l’époque.

## Organisation des artefacts {#artefact-layout}

```
target/
├── debug/
│   ├── <name>         (exécutable ou .cog)
│   ├── <name>.vbc     (bytecode, toujours émis)
│   └── <name>.dwarf
└── release/
    └── <name>         (avec LTO, allégé / stripped)
```

`.cog` est un artefact de bibliothèque : VBC + métadonnées + certificats
de preuve optionnels.

## Voir aussi {#see-also}

- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — l’entrée de la
  génération de code.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — quand
  chaque backend s’exécute.
- **[Langage → FFI](/fr/docs/language/ffi)** — frontière FFI côté utilisateur.
