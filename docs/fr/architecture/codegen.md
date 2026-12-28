---
sidebar_position: 6
title: Génération de code
description: "Documentation Verum : génération de code."
locale: "fr"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/fr/docs/architecture/codegen"
---

# Génération de code {#code-generation}

`verum_codegen` traduit le bytecode VBC (Verum Bytecode) en code machine
natif via deux backends AOT : **LLVM** pour la compilation CPU
à l’avance (Niveau 1), et **MLIR** pour le chemin GPU (fonctions
`@device(gpu)` et noyaux tensoriels). Les deux **niveaux d’exécution de
production** de Verum sont l’interpréteur VBC de Niveau 0 et les
binaires natifs compilés en AOT de Niveau 1. Les modes JIT expérimentaux
(`CompilationMode::Jit` via `ExecutionEngine` de LLVM et
`CompilationMode::MlirJit` via `ExecutionEngine` de MLIR) existent pour
le développement interactif et le rechargement à chaud, et non pour
livrer des exécutables de production.

## Démarrage rapide {#quick-start}

Exécutez une boucle numérique pure qui s’abaisse de manière identique depuis le VBC à travers l’interpréteur de Niveau 0 et le backend LLVM de Niveau 1 :

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## Backend LLVM {#llvm-backend}

Situé dans `verum_codegen::llvm`. Organisé par responsabilité :
abaissement d’instructions (`instruction.rs` et `instruction/`),
traduction VBC (`vbc_lowering.rs`), liaisons d’intrinsèques détenues par
l’émission (`native_intrinsic.rs`), aides IR d’exécution (`runtime.rs`),
trampolines FFI (`ffi.rs`), correspondance d’intrinsèques tenseurs /
SIMD (`tensor_ir.rs`, `simd.rs`), IR spécifique à la plateforme
(`platform_ir.rs`), registre d’appels système (`syscall_registry.rs`),
et sélection par triplet cible (`target_triple.rs`).

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` parcourt les fonctions VBC et émet de l’IR LLVM :

- Les **valeurs** deviennent des registres SSA.
- Le **flot de contrôle** correspond aux blocs de base LLVM + `br` / `br-cond`.
- Les **appels de fonction** correspondent à `call` / `invoke` (ce dernier
  pour les contextes propageant des exceptions).
- Les **vérifications CBGR** s’abaissent vers une séquence
  chargement-comparaison-branchement sur `header.generation` à
  `[ptr - 24]`, puis sont optimisées par les passes LLVM.
- Les **opcodes cubiques** s’abaissent vers une identité / noop
  (effacement des preuves).

### Abaissement des intrinsèques VBC et modules LLVM `.ll` {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum impose une frontière source stricte sur tous les niveaux
d’exécution : **zéro shim C/C++ écrit dans le projet et zéro couche
intermédiaire C compilée** n’implémente de primitives du langage Verum
ou de sa bibliothèque standard.

- Le registre des intrinsèques VBC (`crates/verum_vbc/src/intrinsics/`)
  détient l’identité canonique de chaque primitive.
- L’interpréteur de Niveau 0 exécute chaque primitive directement via son
  gestionnaire de répartition VBC.
- Le backend LLVM de Niveau 1 abaisse chaque opération VBC directement
  en instructions cibles, en IR LLVM construite par programme, ou en
  modules d’IR LLVM embarqués (`.ll`).
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`
  (`NativeIntrinsicImplementations`) lie chaque identité intrinsèque
  canonique à son corps natif émis tout en garantissant la correspondance
  exacte d’ABI de fonction LLVM et l’unicité d’un propriétaire unique.

Les routines d’exécution complexes de bas niveau qui bénéficient d’une IR
écrite à la main résident sous forme de modules d’IR LLVM embarqués dans
`crates/verum_codegen/src/llvm/` et sont liées directement dans le module
d’abaissement :

| Module `.ll` LLVM | Rôle | Module chargeur |
|-------------------|------|-----------------|
| `context_slots.ll` | Recherche d’emplacements de contexte d’exécution VBC et liaisons de trame | `platform_ir.rs` |
| `float_math.ll` | Intrinsèques mathématiques en virgule flottante | `instruction/float_math.rs` |
| `x25519.ll` | Arithmétique scalaire sur courbe elliptique X25519 | `instruction/x25519.rs` |
| `linux_signal.ll` | Glue de gestionnaire de surveillance de signaux du noyau Linux (appels système directs, compteur atomique) | `linux_signal.rs` |
| `static_initialization.ll` | Coordination d’initialisation unique pour les variables statiques de module | `static_initialization.rs` |
| `recording_guards.ll` | Gardes d’enregistrement de gradients pour la différentiation automatique | `recording_guards.rs` |
| `dense_hessian.ll` | Aides hessiennes denses pour la différentiation automatique | `dense_hessian.rs` |
| `reverse_tape.ll` | Enregistrement sur bande pour la différentiation automatique scalaire en mode inverse et rejeu VJP | `dense_hessian.rs` |

Consultez **[Contrats d’intrinsèques et d’ABI](/fr/docs/architecture/intrinsic-and-abi-contracts)**
pour l’autorité complète de répartition des intrinsèques, les règles de
porteur de référence retournée et les contrats de tampon d’octets FFI.

### Sélection par triplet cible (contrat de compilation croisée) {#target-triple-gating-cross-compilation-contract}

Chaque décision spécifique à la plateforme lors de l’émission d’IR LLVM
— numéros d’appels système, disposition de `sockaddr`, noms de fonction
errno, constantes d’options de socket, abaissement natif de futex et
planchers de plausibilité des pointeurs de tas — lit
`module.get_triple()` (le triplet **cible**), **jamais** les directives
`#[cfg(target_os = "...")]` de l’hôte de compilation. Les verrous `cfg`
de l’hôte sont résolus lors de la compilation de `verum_codegen` lui-même
et génèrent silencieusement du code erroné en compilation croisée (par
exemple, en émettant des appels `libSystem` Darwin dans un binaire Linux
ou des instructions `syscall` Linux dans un binaire macOS).

L’API d’inspection canonique se trouve dans
`crates/verum_codegen/src/llvm/target_triple.rs` :

- **Prédicats de module LLVM** (lisent `module.get_triple()`) :
  `target_is_linux`, `target_is_darwin`, `target_is_windows`,
  `target_is_freebsd`, `target_is_bsd`, `target_is_aarch64`,
  `target_is_x86_64`, `target_supports_native_futex`, et `heap_floor`.
- **Prédicats de chaîne de triplet brute** (pour la configuration
  pré-module de l’éditeur de liens et du pilote) :
  `triple_str_is_linux`, `triple_str_is_darwin`, `triple_str_is_windows`,
  `triple_str_is_freebsd`, `triple_str_is_bsd`, et `triple_str_os_family`.

### Stockage des résultats d’appels de tableaux {#storage-of-array-call-results}

Un type résultat de taille fixe `[T; N]` spécifie son type d’élément et
sa longueur. La valeur retournée peut utiliser un stockage en liste ou
un stockage numérique compacté, selon le producteur sélectionné. Les
liaisons d’appels inférées comme explicitement typées préservent cette
distinction : la signature seule ne sélectionne pas un chargement
compacté et ne copie pas le résultat dans un tampon contigu.

L’abaissement natif examine le corps exécutable final sélectionné pour
l’appel. Il peut suivre les allocations en ligne droite et les déplacements
de valeur pris en charge jusqu’au registre retourné, distinguant les
résultats en liste et compactés même lorsque deux fonctions ont des
signatures de tableaux identiques. L’indexation, l’affectation indexée et
la longueur utilisent la même preuve de stockage. Un drapeau de corps
source sur une déclaration établit la présence d’un corps, pas la
disposition physique de son résultat.

Cette analyse est conservatrice. Les producteurs inconnus, les résultats
transmis depuis un autre appel, les chemins de retour mixtes et la
propriété ambiguë du corps sélectionné ne fournissent aucune preuve de
stockage. Des résultats de tableaux compactés ou inconnus dans une
fonction comportant un accès générique aux éléments ou à la longueur et
un flot de contrôle non pris en charge, y compris les branchements et
les boucles, font échouer la compilation native. Une fonction combinant
un paramètre de tableau fixe, y compris une référence à celui-ci, avec un
accès générique aux éléments ou à la longueur est également refusée tant
que le stockage de son argument n’est pas établi. Ces refus signalent
`Unproven native array storage` ; ils ne peuvent pas être remplacés par
un stub réussissant à résultat nul.

L’implémentation se trouve dans
`crates/verum_vbc/src/codegen/statements.rs` et
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`.
Les contrôles sur source et bytecode décodé couvrent les liaisons de
résultat inférées et explicites pour `Byte`, `UInt32` et `Float` pour
les producteurs en liste comme pour les producteurs compactés, y compris
l’indexation, la mutation et la longueur. Les vérifications ordinaires de
l’interpréteur couvrent également la
[conversion d’endianness](/fr/docs/stdlib/intrinsics#byte-conversion-limitations)
et une
[entrée de réponse connue SHA-256](/fr/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests).
Ces résultats n’établissent pas de conversions générales aux frontières
d’appel ni un exécutable AOT déployé. Retourner un tableau compacté
comme liste extensible reste une
[conversion distincte avec ses propres limites](/fr/docs/language/types#returning-an-array-as-a-list).

### Support d’exécution {#runtime-support}

`runtime.rs` génère :
- Les fonctions d’aide CBGR (chemin rapide émis en ligne ; chemin lent
  émis comme aides IR dans le même module).
- `Heap.new(value)` utilise l’allocateur de tas. Ses aides
  d’allocation OS sont `verum_os_alloc` et `verum_os_free`. Toutes
  deux sont émises par `platform_ir.rs` sur `mmap` / `munmap` sous Unix
  et `VirtualAlloc` / `VirtualFree` sous Windows. Ces aides implémentent
  la frontière OS de l’allocateur ; elles n’établissent pas l’ensemble
  des dépendances de l’exécutable complet — consultez
  **[architecture sans libc](/fr/docs/architecture/no-libc-architecture)**.
- Les primitives de pile de contextes (empiler, dépiler, rechercher).
- La machinerie de panique et de déroulement de pile.

### Trampolines FFI {#ffi-trampolines}

`ffi.rs` émet des trampolines pour les fonctions `extern "C"` :
- Sérialisation des arguments (types Verum ↔ types C).
- Gestion de la valeur de retour.
- Conversion des exceptions (errno C / codes de retour → `Result` Verum).
- Garde CBGR des pointeurs sortants (encapsulés en `&unsafe T`).

### Tenseurs et SIMD {#tensor-and-simd}

`tensor_ir.rs` et `simd.rs` associent les opcodes tensoriels et SIMD à
l’IR LLVM et aux intrinsèques de plateforme — SSE / AVX / AVX-512 sur
x86_64, NEON sur aarch64, et solutions de repli scalaires sur les autres
cibles. Les opérations tensorielles dotées d’une forme cible fusionnée
(flash attention, layer norm, RMS norm, …) restent une unique opération
VBC tout au long de la chaîne afin que les intrinsèques cibles puissent
être émis directement plutôt que reconstruits à partir de boucles
primitives.

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` émet de l’IR en langage de shading Metal pour les fonctions
`@kernel`.

### Assembleur en ligne {#inline-assembly}

`asm.rs` abaisse directement l’attribut `@asm(...)` de Verum et les appels
d’assembleur en ligne vers l’assembleur en ligne LLVM pour les noyaux et
pilotes, avec des modèles d’instructions spécifiques à la cible associés à
`@cfg(target_arch = ...)` et `@llvm_only(...)` :

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

La disposition des champs de bits est gérée par `bitfield.rs` pour les
entrées-sorties mappées en mémoire, conjointement avec `mmio.rs` et
`interrupt.rs`.

## Backend MLIR {#mlir-backend}

Situé dans `verum_codegen::mlir`. Il gère le chemin GPU (fonctions
`@device(gpu)` et noyaux tensoriels). Le backend LLVM gère l’AOT CPU ;
MLIR prend en charge la famille de cibles GPU.

Dans les compilations AOT de production (`verum build`), MLIR s’exécute
strictement à l’avance — les noyaux GPU sont compilés vers leur IR cible
(PTX, HSACO, SPIR-V ou Metal AIR) et embarqués dans l’exécutable final.
Le runtime recherche un noyau par identifiant et le lance sans invoquer
MLIR.

### Pile de dialectes {#dialect-stack}

VBC s’abaisse progressivement le long d’une échelle fixe de dialectes :

```mermaid
flowchart TD
    VBC[["Opcodes VBC TensorExtended / GPU"]]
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
dialectes standard (`arith`, `cf`, `math`, `memref`) assurent la
plomberie ; `verum.tensor` maintient l’information de forme de haut
niveau en vie suffisamment longtemps pour que les passes de fusion
s’exécutent avant de descendre vers `linalg`.

### Correspondance VBC → dialectes (sélection) {#vbc-dialect-mapping-selected}

Toutes les opérations tensorielles transitent par l’opcode principal
`TensorExtended` (`0xFC`), en dispatchant sur un deuxième octet
`TensorSubOpcode` défini dans `crates/verum_vbc/src/instruction.rs`. Les
opérations de débordement dans `TensorExtSubOpcode` utilisent l’octet
d’échappement réservé `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` dans une enveloppe
préfixée par sa longueur
(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`, indiquée
ci-dessous par le préfixe d’opcode `0xFC 0xFF <ext_sub_op>`) :

| Sous-opcode VBC (`TensorExtended`, `0xFC`) | Encodage | Opération `verum.tensor` / MLIR | Abaissement cible |
|-------------------------------------------|----------|---------------------------------|-------------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | GEMM implicite |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | MMA / WMMA par lots |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | contraction spécifique à la cible |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | softmax en ligne |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | personnalisé | noyau fusionné |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | personnalisé | noyau fusionné |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | personnalisé | noyau fusionné |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | intrinsèque constructeur |

Flash attention (`TensorExtSubOpcode::FlashAttention`, `0xFC 0xFF 0x01`)
reste une unique opération `verum.tensor.flash_attention` jusqu’à la
cible — l’abaissement émet directement les intrinsèques constructeur
plutôt que de reconstruire le motif à partir de `linalg`.

### Cibles GPU {#gpu-targets}

Quatre backends partagent le pipeline MLIR. La correspondance canonique
est l’énumération `GpuTarget` dans
`crates/verum_codegen/src/mlir/vbc_lowering.rs` — chaque ligne
ci-dessous est une projection directe de ses accesseurs
`target_triple()` / `dialect()` / `memory_space()` :

| Cible | Triplet cible MLIR        | Dialecte principal | Espace mémoire memref |
|-------|---------------------------|--------------------|:---------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`             | 1 (global périphérique) |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`            | 1 (global périphérique) |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`            | 0 (partagé avec l’hôte) |
| Metal (Apple)               | `air64-apple-macos`       | `metal`            | 0 (partagé avec l’hôte) |

Deux partitions naturelles sur la surface `GpuTarget` :

* **Mémoire globale périphérique** (`memory_space == 1`) : CUDA + ROCm.
  Ces cibles possèdent un espace d’adressage périphérique distinct ; les
  attributs memref épinglent les allocations en mémoire globale du
  périphérique.
* **Mémoire partagée avec l’hôte** (`memory_space == 0`) : Vulkan + Metal.
  L’espace d’adressage 0 est la valeur par défaut ; le modèle partagé
  avec l’hôte permet au CPU et au GPU d’accéder à la même allocation sans
  copie explicite. Une classification erronée sur cet axe compile
  silencieusement de mauvais attributs memref — verrouillé par le test
  `meta_pin_gpu_target_round_trip_unique_and_classification` dans
  `crates/verum_codegen/src/mlir/vbc_lowering.rs`.

Les tailles de tuile matmul sont sélectionnées lors de l’abaissement GPU
MLIR en fonction de la capacité détectée du périphérique plutôt que
déclarées statiquement par cible — les valeurs varient selon la version
CUDA SM, la variante ROCm CDNA, le pilote Vulkan et la famille GPU Metal,
et ne sont pas énumérables sous forme d’un tableau à une ligne par
cible.

### Compilation AOT {#aot-compilation}

`aot/` exécute le pipeline de passes complet et émet un fichier objet
lié aux côtés du code hôte produit par LLVM. Chaque noyau GPU d’un
binaire Verum de production est produit ainsi — pendant `verum build`,
jamais à l’exécution. La sortie est un binaire spécifique à la cible
(PTX, HSACO, SPIR-V ou Metal AIR) embarqué dans l’exécutable et chargé
par le runtime lors du premier lancement du noyau.

### Mise en cache {#caching}

Les binaires de noyaux compilés sont mis en cache avec la clé
`(vbc_fingerprint, target, opt_level)` afin qu’une recompilation
incrémentale ne retouche que les noyaux dont le VBC a réellement changé.
Le coût de compilation du noyau lors du premier build est payé une fois
par modification, pas à chaque exécution du programme.

### Pourquoi le JIT n’est pas un niveau d’exécution de production {#why-jit-is-not-a-production-execution-tier}

Les deux niveaux d’exécution de **production** de Verum sont
l’interpréteur VBC de Niveau 0 et le binaire natif compilé en AOT de
Niveau 1. Des modes JIT expérimentaux existent dans le compilateur —
`CompilationMode::Jit` (`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`)
utilisant `ExecutionEngine` de LLVM, et `CompilationMode::MlirJit`
(`crates/verum_codegen/src/mlir/jit/`) utilisant `ExecutionEngine` de MLIR
— destinés au rechargement à chaud interactif et au développement
incrémental, et *non* à la livraison de code de production.

Raisons pour lesquelles le JIT reste hors de la liste des niveaux de
production :

* L’interpréteur de Niveau 0 démarre déjà en quelques millisecondes et
  prend en charge l’intégralité du jeu d’instructions VBC (y compris
  les opcodes cubiques, HoTT et de différentiation automatique).
* Le chemin AOT de Niveau 1 produit du code natif avec toute
  l’optimisation LLVM et une latence de démarrage nulle.
* Promouvoir le JIT au rang de troisième niveau de production élargirait
  la matrice de vérification des backends (interpréteur × JIT × AOT,
  chacun avec ses propres abaissements des niveaux CBGR) sans desservir
  de charge de production que les deux niveaux existants ne couvrent pas
  déjà.

Les points d’entrée JIT expérimentaux ne sont accessibles qu’en
sélectionnant explicitement `CompilationMode::Jit` ou
`CompilationMode::MlirJit` ; les flux canoniques `verum run` et
`verum build` passent respectivement par l’interpréteur de Niveau 0 et
le backend AOT de Niveau 1.

### Binaires GPU {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` fournit des utilitaires
d’inspection et de vérification MLIR (`GpuBinary`, `gpu_binaries`,
`outlined_modules`, `verify_emission`) sur les attributs `gpu.binary` et
`#gpu.object` émis par le pipeline d’abaissement GPU, vérifiant les
modules de périphérique extraits avant l’édition de liens native.

## Abaissement de la différentiation automatique {#autodiff-lowering}

La différentiation automatique dispose de chemins distincts pour le
compilateur et pour l’interpréteur. La
[phase `@differentiable`](/fr/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
du compilateur construit les déclarations de dérivées à partir de l’AST
source. L’enregistrement scalaire de l’interpréteur est implémenté dans
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs),
où l’arithmétique exécutée contribue des opérations à une bande de
gradient.

Les méthodes numériques sources sélectionnées utilisent des appels
ordinaires de l’interpréteur, préservant les connexions de gradient pour
les [chemins de récepteur et d’arguments scalaires pris en charge](/fr/docs/stdlib/math#scalar-gradients-in-the-interpreter).
Ceci est distinct de l’abaissement GPU MLIR. L’AOT CPU, les gradients
tensoriels et la différentiation de noyaux GPU nécessitent leur propre
validation ; les contrôles de l’interpréteur scalaire n’établissent ni
la fusion ni le support natif des gradients.

## Édition de liens {#linking}

`link.rs` pilote l’encapsuleur LLD intégré (`verum_llvm_sys::lld`) et
définit la configuration d’édition de liens **sans libc** pour chaque
plateforme. Les frontières d’exécution AOT générées requises sont :

- **Linux** : `lld` (variante ELF). Pas de libc, pas de libm, pas de
  libpthread — les opérations d’exécution doivent passer par des appels
  système directs.
- **macOS** : `lld` (variante Mach-O) liant uniquement
  `libSystem.B.dylib`, la frontière système prise en charge par Apple.
- **Windows** : `lld-link` liant uniquement `ntdll.dll` + `kernel32.dll`
  — sans CRT MSVC, sans UCRT.
- **FreeBSD** : `lld` (variante ELF) avec appels système directs.
- **Compilation croisée** : chaque décision de génération de code
  spécifique à la plateforme lit le triplet **cible** via
  `target_triple.rs`, jamais `#[cfg(target_os)]` de l’hôte — consultez
  [architecture sans libc](/fr/docs/architecture/no-libc-architecture)
  pour ce que cela garantit et ce qui reste ouvert. `verum` n’embarque
  **pas** de sysroots ni de cross-linkers ; l’édition de liens finale
  requiert la propre chaîne d’outils de la cible, installée séparément.

Le repli du pilote de compilation n’active pas encore par défaut la
configuration complète sans libc. Certaines opérations d’exécution
générées conservent également des appels libc. Auditez l’exécutable AOT
final ; la présence de `NoLibcConfig` ne prouve pas que chaque édition
de liens soit conforme. La CLI et l’interpréteur hôtes peuvent utiliser
la libc dans le cadre de leur exigence distincte de compatibilité sur
cible vierge.

Options LTO :
- `thin` (par défaut) : rapide, bon inlining.
- `full` : plus lent, optimisation inter-modules maximale.

Consultez **[architecture sans libc](/fr/docs/architecture/no-libc-architecture)**
pour le jeu de règles complet et la procédure d’audit d’édition de liens
par plateforme (`readelf` / `otool` / `dumpbin`).

## Informations de débogage {#debug-information}

- **DWARF** sous Linux / macOS.
- **PDB** sous Windows.
- Débogage au niveau source : variables, types, expressions.
- **Prise en compte de l’en-tête CBGR** : les débogueurs peuvent
  afficher proprement la génération et l’époque.

## Disposition des artefacts {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (exécutable natif compilé)
├── release/
│   └── <name>         (exécutable natif optimisé)
└── cog-vbca/
    └── <name>.vbca    (archive cog précompilée via `verum cog precompile`)
```

Le désassemblage textuel VBC (`<input>.vbc.txt`) est optionnel via
`verum build --emit-vbc` plutôt qu’émis inconditionnellement à chaque
compilation. Les archives cog précompilées (`.vbca`) regroupent le
bytecode VBC et les métadonnées pour être réutilisées entre modules.

## Voir aussi {#see-also}

- **[Contrats d’intrinsèques et d’ABI](/fr/docs/architecture/intrinsic-and-abi-contracts)**
  — autorité de répartition des intrinsèques VBC, abaissement sans shim C
  et contrats d’ABI.
- **[Bytecode VBC](/fr/docs/architecture/vbc-bytecode)** — l’entrée de la
  génération de code.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — quand
  chaque backend s’exécute.
- **[Architecture sans libc](/fr/docs/architecture/no-libc-architecture)** —
  frontières OS AOT et audit d’édition de liens.
- **[Langage → FFI](/fr/docs/language/ffi)** — frontière FFI côté
  utilisateur.
