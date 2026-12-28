---
sidebar_position: 3
title: Bytecode VBC
description: "Documentation Verum : Bytecode VBC."
locale: "fr"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/fr/docs/architecture/vbc-bytecode"
---

# VBC — Bytecode Verum {#vbc-verum-bytecode}

VBC (Verum Bytecode) est la représentation intermédiaire unifiée de Verum. Chaque programme
s’abaisse vers le VBC ; à partir de là, l’interpréteur l’exécute directement (Niveau 0)
ou le backend AOT l’abaisse vers LLVM IR (Niveau 1). Le même format de module
transporte également les noyaux GPU abaissés via MLIR vers PTX / HSACO /
SPIR-V / Metal.

## Démarrage rapide {#quick-start}

Exécutez un petit noyau avec boucle et branchement sur le Niveau 0 (`verum run --interp`) ou inspectez son bytecode de registres abaissé avec `verum build --emit-vbc` :

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Objectifs de conception {#design-goals}

1. **IR unique** — Le VBC est à la fois le bytecode et la cible d’abaissement ;
   il n’existe pas de MIR distinct dans le pipeline principal.
2. **Typé** — chaque valeur et chaque registre possède un type que le
   vérificateur peut contrôler.
3. **Sensible au CBGR** — les vérifications de génération / d’époque / de
   capacité du CBGR (références générationnelles à capacités) sont des opcodes
   explicites (`Ref`, `Deref`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`),
   afin que les décisions de niveau soient préservées jusqu’au backend.
4. **Sensible à la théorie cubique** — les types chemins et les transports
   disposent d’opcodes que la génération de code efface en identité dans
   les builds release.
5. **Portable** — sérialisable pour la distribution (les archives compilées
   `.vbca` transportent le VBC + les métadonnées + des certificats de preuve
   optionnels).

## Inspecter le VBC en pratique {#inspecting-vbc}

| Objectif | Commande | Remarques |
|---|---|---|
| Exécuter directement sur l’interpréteur VBC de Niveau 0 | `verum run --interp src/main.vr` | Ignore la génération de code LLVM pour des cycles édition-exécution inférieurs à la seconde |
| Vérifier la version du format VBC du compilateur et la compatibilité d’archive | `verum vbc-version <ARCHIVE>` | Affiche la version du schéma/format VBC d’une archive `.vbca` |
| Mesurer les temps de compilation par phase (y compris l’abaissement VBC) | `verum build --timings` | Détaille l’analyse syntaxique, la vérification de types, l’abaissement VBC et la génération de code LLVM |
| Inspecter les décisions de promotion de niveau des références CBGR | `verum analyze --escape` | Indique quelles références `&T` sont promues de `Ref` vers `RefChecked` |

## Carte des opcodes {#opcode-map}

Les tables VBC déclarent **249 opcodes primaires** et **973 sous-opcodes** répartis dans **20 tables d’extension** (`crates/verum_vbc/src/instruction.rs`).
Ces chiffres incluent les entrées réservées.

L’octet `0x82` est réservé dans la table des opcodes primaires. Une entrée de cache ne peut pas déterminer la fonction à appeler.

| Plage          | Famille                                     | Opcodes représentatifs |
|----------------|---------------------------------------------|------------------------|
| 0x00 – 0x0F    | Chargement / déplacement / conversion       | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Arithmétique entière et étendue             | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Arithmétique flottante et étendue           | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bit à bit + arithmétique générique          | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Comparaison                                 | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Flux de contrôle                            | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objets / collections                        | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Références CBGR**                         | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / texte / réf. typées                  | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Distribution générique                      | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Filtrage par motif et logique               | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Asynchrone / concurrence structurée         | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Contexte / capacité / méta                  | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Itération / texte / ensemble                | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Exceptions / contrats / cubique / canaux    | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Appels système / atomiques / autodiff       | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | Système / temps / Mach / synchro            | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tenseur / ML                          | `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Les emplacements d’opcodes `0xF4–0xF7` et `0xFE–0xFF` ne sont pas attribués.
Les anciens opcodes tensoriels de premier niveau ont été regroupés dans
`TensorExtended` (`0xFC`), libérant `0xF0–0xF3` pour les extensions de temps
plateforme, de système d’exploitation/runtime, de VM Mach et de synchronisation.

### Tables d’opcodes étendues {#extended-opcode-tables}

Les opcodes préfixes primaires aiguillent vers des tables de sous-opcodes sur
le deuxième octet :

- **`TimeExtended` (0xF0)** — horloges monotone, temps réel, monotone brute,
  CPU thread/processus, attente en nanosecondes/millisecondes et
  `Rdtscp` (`TimeSubOpcode`, 8 ops).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropie et RNG, surveillance des signaux Linux, requête de niveau
  d’exécution, trames de pile d’appels, environnement/argv, opérations sur
  emplacements de contexte et attentes de disponibilité E/S
  (`SysSubOpcode`, 32 ops).
- **`MachExtended` (0xF2)** — VM Mach Darwin (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), sémaphores Mach, chaînes d’erreur et
  `SleepUntil` (`MachSubOpcode`, 9 ops).
- **`SyncExtended` (0xF3)** — attente/réveil futex, verrous tournants,
  park/unpark, waitgroups, RMW atomique, barrières thread/compilateur et
  accès aux emplacements TLS (`SyncSubOpcode`, 23 ops).
- **`TensorExtended` (0xFC)** — espace de noms unifié d’instructions
  tensorielles adossé à `TensorSubOpcode` (152 ops : matmul, matmul par lots,
  convolution, einsum, softmax, normalisation de couche, normalisation par lots,
  réductions, indexation, assistants regex/géométrie) et à la table de
  débordement `TensorExtSubOpcode` (17 ops : `RmsNorm`, `FlashAttention`,
  `Fft`, `Scatter`, vues contiguës, hooks de permissions).
- **`GpuExtended` (0xF8)** — lancement de noyaux, synchronisation, memcpy,
  gestion de flux et d’événements, allocation sur périphérique
  (`GpuSubOpcode`, 97 ops).
- **`CubicalExtended` (0xDE)** — chemin / intervalle / univalence
  (`CubicalSubOpcode`, 19 ops) : `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 ops SIMD incluant `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. Le nombre de variantes est verrouillé par le test de régression
  `simd_meta_count_pinned_at_sixty_seven` sur `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — extensions par famille.
- **`Extended` (0x1F)** — octet d’extension généraliste pour les
  instructions de première classe qui n’entrent dans aucun espace de noms
  de famille unique (`ExtendedSubOpcode`, 109 ops). Format filaire
  `[0x1F] [sub_op:u8] [operands...]`. Le sous-opcode `0x00` est réservé
  comme ancre de compatibilité ascendante ; les encodeurs ne l’émettent pas
  et les décodeurs l’acceptent comme une instruction sans effet.

#### Préfixe de longueur des opérandes étendus {#extended-operand-length-prefix}

Les familles à préfixe de longueur comprennent les opérations arithmétiques,
FFI, mémoire, CBGR, tensorielles et GPU. Leur disposition filaire est :

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

Le compteur d’octets permet à un décodeur structurel de localiser
l’instruction suivante même lorsqu’il lui suffit de copier la charge utile.
L’opcode généraliste `Extended` utilise un format différent dont le
sous-opcode détermine directement les opérandes.

À l’exécution, chaque opérande registre, entier et flottant doit tenir dans
la fonction courante. Un opérande tronqué lève `InvalidBytecode` à son
compteur de programme de départ, même lorsqu’une autre fonction suit
immédiatement dans le module.

### Opcodes de tranches (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Les tranches dans VBC sont des valeurs `FatRef` qui transportent les
métadonnées `(ptr, len, elem_size)` dans le champ `reserved`
(`0 = Value NaN-boxée`, `1/2/4/8 = pas entier brut`, `0x84/0x88 = flottants
empaquetés`). Les sous-opcodes correspondants :

| Sous-op            | Code  | Format                                   | Notes |
|--------------------|-------|------------------------------------------|-------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Sous-réf. d’un tableau/liste ; déduit le pas de l’`ObjectHeader` source. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Réf. intérieure de structure. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Réf. d’élément de tableau. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Pointeur large d’objet de trait. |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Extrait le pointeur brut. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Lit `metadata` depuis la `FatRef`. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Sensible au pas (respecte `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Idem, sans vérification de bornes. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Sous-tranche sensible au pas. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Deux `FatRef` `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Construit une `FatRef` à partir du pointeur brut avec le pas d’élément spécifié (1, 2, 4 ou 8 octets). |

`TextSubOpcode::AsBytes` (`0x34`, sous `TextExtended` 0x79) est la cible de
distribution de `text.as_bytes()`, que la valeur soit une petite chaîne
NaN-boxée ou un `Text` alloué sur le tas. Il matérialise une `FatRef` de
tranche d’octets avec `elem_size = 1`, en copiant les six octets en ligne
d’une petite chaîne dans un nouveau tampon sur le tas afin que la référence
retournée dispose d’une adresse stable.

Les plus grandes tables sont `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64) et
`CbgrSubOpcode` (60).

## Format de module {#module-format}

Un module VBC possède une disposition auto-descriptive :

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

Le bytecode d’un module prend en charge la compression LZ4 et Zstd. Le
chargement construit les tables et le bytecode décodés ; le format ne
promet pas de désérialisation sans copie (zero-copy).

### Compatibilité des archives et visibilité des champs {#archive-compatibility-and-field-visibility}

La version courante du format binaire de module VBC est **`2.157`**
(`VERSION_MAJOR = 2`, `VERSION_MINOR = 157` dans
`crates/verum_vbc/src/format.rs`). Le conteneur d’archive `.vbca` externe
porte sa propre version, **`1.2`** (`ARCHIVE_VERSION_MAJOR = 1`,
`ARCHIVE_VERSION_MINOR = 2` dans `crates/verum_vbc/src/archive.rs`), qui
ajoute des pages compressées de plages d’octets partagées de constantes et
de types (`ArchiveFlags::SHARED_BASE`, décodées via
`crates/verum_vbc/src/archive/compact.rs`) avec des séquences delta à
prédicteur d’octets réversible, afin que les modules d’une archive
réutilisent les préfixes de tables communs sans stocker à nouveau des
octets identiques.

Les fichiers annexes de métadonnées du compilateur utilisent le format
fragmenté et chargé à la demande **`VRMETA2`** (`b"VRMETA2\0"`, schéma
**v51**, `CORE_METADATA_VERSION = 51` dans
`crates/verum_types/src/core_metadata.rs` et `core_metadata_index.rs`).
Un en-tête de 64 octets expose un hachage de contenu BLAKE3 en O(1), suivi
d’un répertoire de métadonnées compressé en zstd et de fragments zstd par
module vérifiés par leur empreinte BLAKE3 par fragment et décodés
paresseusement au premier accès. Les caches de métadonnées dont la version
de schéma ne correspond pas au compilateur consommateur sont rejetés et
doivent être régénérés depuis les sources.

L’offset de chaîne zéro identifie toujours la chaîne vide. Les noms non
vides ont des offsets distincts ; l’en-tête du module identifie son nom via
`module_name_offset`. Les entrées de chaînes ont des offsets d’octets
uniques et contigus. Le chargement rejette les tables dépourvues d’entrée
de chaîne vide, contenant des chaînes en double ou des offsets incohérents,
plutôt que de deviner quelle déclaration un offset était censé nommer.
Reconstruisez les archives affectées depuis les sources avec la chaîne
d’outils courante ; modifier l’en-tête de version ne peut pas réparer des
identités ambiguës.

Depuis VBC 2.25, les descripteurs de champs transportent la visibilité
déclarée complète, y compris les restrictions à la portée d’un cog ou d’un
module. Les modules antérieurs à VBC 2.25 sont décodés sans cette politique
de déclaration ; une politique absente demeure inconnue parce que l’ancien
drapeau de visibilité grossier ne peut pas la reconstituer. Réussir une
vérification de compatibilité de format n’établit donc pas la politique
d’accès aux champs requise par le compilateur.

Si le compilateur signale une visibilité archivée ou de déclaration
inconnue et demande de reconstruire le cog déclarant, reconstruisez ce cog
depuis les sources avec la chaîne d’outils courante à l’aide de
[`verum cog precompile`](/fr/docs/reference/cli-commands#verum-cog-precompile).
La reconstruction préserve les politiques des déclarations sources dans la
nouvelle archive ; modifier l’en-tête de version d’une archive ne fournit
pas les métadonnées manquantes.

### Déclarations d’appelables et environnements {#callable-declarations-and-environments}

Les métadonnées sources distinguent l’exigence d’appelable `F: fn(A) -> B`
de l’équation de type exacte `where F = fn(A) -> B`. Une exigence
d’appelable vérifie si un argument satisfait le contrat d’appel déclaré ;
elle ne remplace pas l’identité de cet argument par la signature. VBC
préserve cette distinction dans les déclarations de fonctions, de types et
d’implémentations conservées (introduite dans VBC 2.64 et maintenue dans
2.155). Les vecteurs plus anciens qui ne peuvent pas établir la distinction
sont rejetés ; les déclarations non ambiguës et sans rapport ne nécessitent
pas cette représentation source plus récente.

La création d’une fermeture transporte ses types de capture déclarés, ses
arguments de type lexicaux et un contrat explicite de propriété de
l’environnement (ajouté dans VBC 2.63). Une signature de fonction seule
n’établit pas qui possède ses captures. L’interpréteur copie les captures
immuables via la transaction partagée de copie typée et conserve
l’environnement résultant à travers les copies d’appelables ; le
propriétaire final détruit ses captures. Des preuves manquantes,
incohérentes ou non prises en charge entraînent un refus. Voir
[fermetures](/fr/docs/language/functions#closures) pour les limites natives
et de captures mutables.

### Types de fonctions polymorphes à portée lexicale {#scoped-polymorphic-function-types}

Les paramètres de type de rang 2 ont une portée lexicale explicite. Sous un
lieur introduisant `N` paramètres, les identifiants inférieurs à `N` font
référence aux paramètres locaux ; l’identifiant `N + k` fait référence au
paramètre `k` de la portée englobante. Les lieurs imbriqués appliquent la
même règle. La substitution préserve les paramètres quantifiés localement et
décale les paramètres libres lors du franchissement d’un lieur, afin qu’un
type externe ne puisse pas capturer un paramètre local.

Depuis VBC 2.35, la balise de type `0x0C` encode cette représentation tant
dans les signatures de module que dans les opérandes d’instructions. Les
anciennes balises de rang 2, `0x09` dans les tables de module et `0x08` dans
les instructions, sont rejetées parce qu’elles ne distinguaient pas ces
portées. Modifier un en-tête ne peut pas réparer la distinction manquante :
reconstruisez le cog et les artefacts de la bibliothèque standard depuis les
sources avec le compilateur correspondant. Les autres encodages de types
hérités pris en charge conservent leur signification.

Les vecteurs de types JSON utilisent `ScopedRank2Function` ; l’ancien nom
`Rank2Function` est rejeté. Les encodages serde binaires non versionnés ne
peuvent pas distinguer les deux significations et sont refusés pour les
types de rang 2. Les outils binaires doivent utiliser le codec VBC
versionné. Les sceaux de signature à l’utilisation source emploient
également cet encodage de type canonique et un domaine de hachage dédié ; un
sceau antérieur ne peut pas autoriser une sémantique de portée modifiée.

### Présence du corps source {#source-body-presence}

Depuis VBC 2.24, les descripteurs de fonctions utilisent le bit de drapeau 3
pour enregistrer si la déclaration source possède un corps. Un bloc vide
compte comme un corps ; une déclaration anticipée (forward declaration) n’en
est pas un. Les descripteurs synthétiques et les modules issus de versions
de format plus anciennes n’établissent pas ce fait. Les lecteurs ne le
déduisent pas d’un bytecode non vide : une déclaration anticipée peut contenir
une instruction de retour générée.

Le chargement d’archive préserve cette information pour la sélection de
méthodes numériques. Elle identifie un corps source déclaré, sans établir
son stockage de retour, son comportement de propriété ni sa correction. Voir
[distribution des méthodes numériques](/fr/docs/stdlib/base#method-dispatch-surface).

## Frontière de confiance au chargement de module {#module-load-trust-boundary}

Le chargement d’un module `.vbc` franchit une frontière de confiance : les
octets peuvent provenir du propre compilateur de ce processus (source de
confiance) ou du disque, du réseau ou d’une archive de cog partagée (source
non fiable). Le runtime expose **deux niveaux de chargement** afin que
chaque site d’appel déclare explicitement son hypothèse de confiance.

### Chargement indulgent (source de confiance) {#lenient-load-trusted-source}

Le niveau indulgent effectue le décodage structurel ainsi que la vérification
du drapeau « interprétable ? » V-LLSI, rien d’autre. Utilisez-le lorsque le
bytecode provient du compilateur en cours d’exécution — par exemple après que
`verum run` a compilé un programme en processus et transmet le bytecode
fraîchement émis directement à l’interpréteur. Exécuter le validateur sur du
bytecode dont la provenance est déjà de confiance constituerait un travail
superflu.

### Chargement validé (source non fiable) {#validated-load-untrusted-source}

Le niveau validé exécute quatre passes avant que le module ne soit autorisé
à s’exécuter :

1. **Décodage structurel** — identique au niveau indulgent.
2. **Vérification du hachage de contenu.** L’en-tête transporte une empreinte
   BLAKE3 sur les octets qui suivent l’en-tête. Au chargement, le runtime
   recalcule l’empreinte et rejette toute divergence. Cela détecte une
   altération d’un seul bit sur l’artefact disque. La vérification s’exécute
   **avant la décompression**, puisque le hachage couvre les octets bruts sur
   fil — l’altération est interceptée sans payer d’abord le coût de
   décompression.
3. **Vérification du hachage de dépendances.** Une empreinte indépendante du
   graphe de dépendances de distribution du cog (un BLAKE3 sur les hachages
   de dépendances concaténés). Permet à un cache de compilation, un
   vérificateur de reproductibilité ou un résolveur de cogs de comparer les
   arbres de dépendances de deux modules en `O(1)` sans parcourir toute la
   table des dépendances.
4. **Validation du bytecode par instruction.** Parcourt le bytecode de
   chaque fonction et rejette :
   - Les références de fonctions hors limites dans `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Les discordances d’arité d’appel** — le nombre d’arguments de chaque
     site d’appel doit correspondre au nombre de paramètres déclaré de la
     cible.
   - Les références de registres dépassant la taille déclarée du banc de
     registres de la fonction.
   - Les décalages de branchement (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) qui sortent de la région de bytecode de la
     fonction, ou qui atterrissent au milieu d’une instruction dans le flux
     d’opérandes d’une autre instruction.
   - Les références hors limites dans le pool de constantes, la table de
     chaînes ou la table de types.
   - Les échecs de décodeur en cours de flux (un compteur d’octets de
     bytecode d’une fonction trop petit pour la séquence d’instructions
     encodée).

Lorsque le validateur détecte plusieurs défauts, le diagnostic est restitué
sous forme de liste numérotée — un détail forensique complet plutôt qu’un
simple résumé par comptage.

Utilisez le niveau validé chaque fois que le bytecode provient d’une source
autre que le compilateur de ce processus : archives chargées depuis le
disque, modules tirés d’un registre de cogs, fichiers passés en ligne de
commande, bytecode chargé depuis le réseau ou modules partagés par IPC. Le
coût est en `O(N)` sur le nombre total d’octets (hachage) + `O(M)` sur le
nombre d’instructions, payé une seule fois au chargement. L’exécution vérifie
chaque opérande par rapport à la fonction active.

### Défenses au niveau de l’encodage {#encoding-layer-defenses}

Le chargement validé en quatre passes ci-dessus opère sur des octets déjà
décodés. D’autres défenses vivent une couche plus bas — au niveau même du
décodeur d’octets et du lecteur d’archives :

#### Entiers de longueur variable pleine largeur {#full-width-variable-length-integers}

Un entier VBC non signé utilise jusqu’à dix octets. Chacun des neuf
premiers apporte sept bits de charge utile. Si un dixième octet est présent,
ses seules valeurs légales sont `0x00` et `0x01`. Une charge utile plus
grande dépasserait 64 bits, et un bit de continuation nécessiterait un
onzième octet. Neuf octets `0xff` suivis de `0x01` encodent `u64::MAX`. Les
mêmes octets encodent `i64::MIN` lorsque l’instruction attend un entier
signé ZigZag.

L’archive et l’interpréteur appliquent cette règle de largeur. Des valeurs
courtes peuvent encore avoir des encodages plus longs (par exemple, `00` et
`80 00` se décodent tous deux en zéro). Les systèmes qui ont besoin d’une
représentation en octets unique doivent utiliser la forme la plus courte de
l’encodeur.

#### Gardes d’allocation contre les tailles hostiles {#hostile-size-allocation-guards}

Les gestionnaires de distribution de l’interpréteur qui construisent un
`Layout` d’allocation à partir d’opérandes de bytecode (`CbgrAlloc` dans
`ffi_extended.rs` ; `GpuAlloc`, `MallocManaged`, `GpuMemAlloc`, `Free` dans
`gpu.rs`) gèrent les tailles hostiles proches de `isize::MAX` sans paniquer
ni rétrograder silencieusement vers une disposition plus petite :

- **Les chemins d’allocation** retournent un pointeur nul en cas d’échec de
  disposition (le contrat standard d’échec d’allocation).
- **Les chemins de désallocation** refusent d’appeler `dealloc` avec une
  disposition discordante, en basculant de manière sûre si la
  reconstruction de la disposition échoue jamais.

#### Bornes d’amplification mémoire des archives {#archive-memory-amplification-bounds}

Une archive `.vbca` compilée sur disque est un répertoire d’entrées de
modules ; l’en-tête transporte `module_count`, et chaque entrée d’index
déclare `name_len`, `dep_count` et `data_size`. Sans bornes, ces tailles
contrôlées par un attaquant pourraient transformer un en-tête hostile de
32 octets en une requête d’allocation de plusieurs téraoctets avant même la
lecture de la charge utile.

[`verum cog precompile`](/fr/docs/reference/cli-commands#verum-cog-precompile)
produit des archives `.vbca` compilées.
[`verum package publish`](/fr/docs/tooling/cog-packages#source-archive)
envoie des archives tar sources compressées à l’aide d’un format de
publication distinct.

Le désérialiseur applique des bornes supérieures architecturales **avant
toute allocation** (`crates/verum_vbc/src/archive.rs`) :

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — les archives dépassant ce nombre
  de modules, y compris un en-tête revendiquant `u32::MAX`, sont rejetées à
  la porte de l’en-tête.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — les noms de modules sont des
  chemins pointés ; 16 Ko contiennent environ 1 000 segments.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — rejette les nombres de dépendances
  par module invraisemblables.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — le bytecode d’un module unique
  au-delà de 1 Go est refusé.

Chaque erreur de rejet nomme le champ fautif pour un triage immédiat.

#### Bornes d’amplification mémoire des tables de modules {#module-table-memory-amplification-bounds}

Le désérialiseur par module applique la même classe de défense une couche
plus bas (`crates/verum_vbc/src/deserialize.rs`) : un en-tête de module
déclare quatre champs `*_count` — `type_table_count`,
`function_table_count`, `constant_pool_count` et
`specialization_table_count` — chacun plafonné à **`1 048 576`**
(`MAX_*_ENTRIES = 1 << 20`) avant toute allocation de tampon de table. Les
violations retournent une erreur typée `TableTooLarge { field, count, max }`.

#### Bornes d’amplification mémoire au niveau des descripteurs {#descriptor-level-memory-amplification-bounds}

Chaque descripteur de type, de fonction et de spécialisation transporte des
compteurs encodés en varint qui sont bornés avant qu’aucune collection par
descripteur ne soit allouée :

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — correspond au plafond de
  récursion du front-end.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Les compteurs imbriqués par paramètre, par variante et par référence de type
portent des bornes plus strictes :

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — contraintes de protocole sur
  un paramètre de type (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — champs de structure par
  variante (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — arité d’instanciation
  générique (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — nombre de paramètres de
  signature d’un type de fonction.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — liste de contextes d’un type
  de fonction (`using [Logger, Database, …]`).

#### Bornes des sections de bytecode {#bytecode-section-bounds}

Les sections de bytecode compressées plafonnent `uncompressed_size` avant
l’allocation de décompression :

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — rejette les en-têtes de
  longueur gonflés avant de réserver les tampons de décompression.

Les sections de bytecode de taille nulle sont rejetées dès l’entrée et
l’arithmétique des offsets de section utilise systématiquement une addition
vérifiée.

### Surface d’implémentation (Rust) {#implementation-surface-rust}

La frontière de confiance est exposée sur le crate `verum_vbc` sous forme de
paires indulgent/validé (`deserialize_module` / `deserialize_module_validated`
et `Interpreter::try_new` / `try_new_validated`), tandis que
`VbcArchive::load_module` appelle inconditionnellement
`deserialize_archive_member_validated`. Un échec de validation se
manifeste par `InterpreterError::ValidationFailed { module_name, reason }`,
où `reason` contient la liste des défauts restituée.

### Validation lors de la génération de code {#codegen-time-validation}

Au-delà de la validation au chargement, le pipeline de génération de code
exécute le même validateur structurel sur chaque module fraîchement
construit avant de le retourner à l’appelant. La porte est
`CodegenConfig.validate`, activée par défaut à `true` afin que les builds de
production bénéficient toujours du filet de sécurité :

| Champ | Défaut | Rôle |
|-------|--------|------|
| `validate` | `true` | Après que `build_module()` a construit le `VbcModule` final à partir de l’état accumulé de génération de code, `finalize_module` appelle `validate::validate_module(&module)` (mode strict). Les échecs du validateur remontent sous forme de `CodegenError::internal` avec le nom du module et le diagnostic sous-jacent intégrés dans le message. |

Désactivez via `config.validate = false` uniquement lorsque l’appelant a déjà
validé en amont (par exemple, une recompilation incrémentale réutilisant un
module précédemment validé). Le validateur s’exécute en `O(module-size)`.

## Interpréteur {#interpreter}

L’interpréteur de bytecode (`verum_vbc::interpreter`) distribue via une
table répartie dans **89 fichiers de gestionnaires** sous
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75 fichiers de
premier niveau dont `mod.rs`, plus 14 imbriqués dans
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/` et
`scalar_run/`), regroupés par famille :

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / vérifications de niveau
  et `CbgrExtended` (`0x78`).
- `cubical.rs` — sous-opcodes `0xDE` (effacés lors de la génération de code
  AOT ; exécutés directement dans l’interpréteur / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — sous-opcodes `0xF0–0xF3` de temps, système
  d’exploitation/runtime, VM Mach et synchronisation.
- `tensor_extended.rs` — sous-opcodes tensoriels unifiés `0xFC`
  (`TensorSubOpcode` et `TensorExtSubOpcode`).
- `ml_extended.rs` — sous-opcodes ML `0xFD`.
- `gpu.rs` — distribution GPU `0xF8–0xFB` (exécutée via un simulateur CPU
  dans l’interpréteur).
- `method_dispatch.rs` + `object_dispatch.rs` — résolution des méthodes de
  protocoles et d’objets.
- `async_nursery.rs` + `async_runtime.rs` — concurrence structurée
  `0xA0–0xAF`.
- `context.rs` + `ctx_runtime.rs` — pile de capacités et de contextes
  `0xB0–0xB7`.
- `meta.rs` — réflexion et citation à la compilation `0xB8–0xBB`.
- Les autres gestionnaires par famille couvrent l’arithmétique
  entière/flottante/générique, les opérations bit à bit, les comparaisons,
  le flux de contrôle, les appels, la copie/rétention typée, les collections
  (`list_storage.rs`, `deque_storage.rs`, `text_storage.rs`), les itérateurs,
  les générateurs, les exceptions, les ponts runtime
  fichiers/réseau/processus/stdio/env/chemins et le SIMD.

L’état d’exécution vit dans `interpreter::state` — un banc de registres,
une pile d’appels, le tas CBGR et la pile de contextes.

## Abaissement AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` parcourt le VBC et émet la LLVM IR
équivalente. L’abaissement CBGR sensible au niveau associe
`verum_vbc::types::CbgrTier` (`Tier0` / `Tier1` / `Tier2`) à `RefTier`
(`Tier0` / `Tier1` / `Tier2`) selon l’opcode de la référence (`Ref` contre
`RefChecked` contre `RefUnsafe`). Les opcodes cubiques s’abaissent en
identité / passe-plat (effacement de preuves).

Les liaisons d’appel de tableaux conservent un accès générique aux éléments
jusqu’à ce que le stockage physique soit établi. L’abaissement LLVM dérive
ce stockage du producteur exécutable sélectionné, et non de la forme
déclarée du tableau ni du drapeau de corps source. Son analyse bornée
distingue les résultats sous forme de liste des résultats empaquetés et
refuse les cas de paramètres ou de flux de contrôle non pris en charge ; voir
[stockage des résultats d’appels de tableaux](/fr/docs/architecture/codegen#storage-of-array-call-results).

## Abaissement GPU {#gpu-lowering}

Les fonctions `@device(gpu)` passent par `verum_codegen::mlir` au lieu de
LLVM — les opérations `TensorExtended` (`0xFC`) telles que `BatchMatmul`,
`Conv` et `FlashAttention` s’abaissent via `verum.tensor` → `linalg` →
dialecte `gpu` → PTX / HSACO / SPIR-V / Metal. Voir
**[génération de code → backend MLIR](/fr/docs/architecture/codegen#mlir-backend)**.

## Code porteur de preuves {#proof-carrying-code}

Lorsque `@verify(certified)` est défini, le VBC inclut des certificats de
preuve :

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

Les consommateurs en aval peuvent faire confiance au certificat et ignorer la
vérification, revérifier la preuve hors ligne via `verum_proof`, ou
revérifier avec une nouvelle exécution du solveur.

## Inspection {#inspection}

Générez un vidage VBC lisible par l’humain dans le cadre d’une compilation :

```bash
verum build --emit-vbc
```

Le vidage est écrit à côté du fichier d’entrée sous le nom
`<input>.vbc.txt` (`input.with_extension("vbc.txt")`). Pour obtenir une
ventilation par phase, ajoutez `--timings`.

## Voir aussi {#see-also}

- **[Pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — le VBC est émis en Phase 5.
- **[Génération de code](/fr/docs/architecture/codegen)** — VBC → LLVM /
  MLIR.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** —
  interprétation de Niveau 0 contre AOT de Niveau 1.
- **[Fonctionnement interne du CBGR](/fr/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — les opcodes 0x70–0x77 (et les références typées 0x7A–0x7D) en détail.
