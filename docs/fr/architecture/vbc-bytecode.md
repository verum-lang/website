---
sidebar_position: 3
title: Bytecode VBC
description: "Documentation Verum : Bytecode VBC."
locale: "fr"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "8813b61fba8d7d01"
slug: "/fr/docs/architecture/vbc-bytecode"
---

# VBC — Verum Bytecode {#vbc-verum-bytecode}

VBC (Verum Bytecode) est la représentation intermédiaire unifiée de Verum.
Chaque programme s’abaisse vers VBC ; à partir de là, l’interpréteur
l’exécute directement (Niveau 0) ou le backend AOT l’abaisse vers LLVM IR
(Niveau 1). Le même format de module transporte également des noyaux GPU
abaissés via MLIR vers PTX / HSACO / SPIR-V / Metal.

## Objectifs de conception {#design-goals}

1. **IR unique** — VBC est à la fois le bytecode et la cible d’abaissement ;
   il n’y a pas de MIR distincte dans le pipeline principal.
2. **Typé** — chaque valeur et chaque registre possède un type que le
   vérificateur peut contrôler.
3. **Conscient du CBGR** — les contrôles de génération / époque / capacité sont
   des opcodes explicites (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), afin que les décisions de niveau survivent
   jusqu’au backend.
4. **Conscient du cubique** — les types de chemins et les transports disposent
   d’opcodes que la génération de code efface en identité dans les builds
   release.
5. **Portable** — sérialisable pour la distribution (les archives `.vbca`
   compilées transportent VBC + métadonnées + certificats de preuve
   optionnels).

## Carte des opcodes {#opcode-map}

Le jeu d’instructions VBC comprend environ 350 opcodes primaires ainsi que
plusieurs tables d’opcodes étendues pour l’arithmétique, les opérations sur
les tenseurs, les primitives cubiques et l’abaissement des niveaux CBGR.

| Plage          | Famille                                      | Opcodes représentatifs |
|----------------|----------------------------------------------|------------------------|
| 0x00 – 0x0F    | Chargement / déplacement / conversion        | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Arithmétique entière                         | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI` |
| 0x20 – 0x2F    | Arithmétique flottante & extensions          | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Opérations bit à bit + arithmétique générique| `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Comparaison                                  | `EqI`/`NeI`/`Lt`/`Le`/`Gt`/`Ge` (entier + flottant), `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Flux de contrôle                             | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objets / collections                         | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Références CBGR**                          | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | Extensions CBGR / texte                      | `CbgrExtended` (0x78), `TextExtended` (0x79) |
| 0x80 – 0x8F    | Distribution générique                       | `CallG`, `CallV`, `CallC`, `SizeOfG`, `AlignOfG`, `Instantiate`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf` |
| 0x90 – 0x9F    | Filtrage par motifs & logique                | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not` |
| 0xA0 – 0xAF    | Asynchrone / concurrence structurée          | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error` |
| 0xB0 – 0xBF    | Contexte / capacité / méta                   | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Itération / texte / ensemble                 | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Exceptions / contrats / cubique / canaux     | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Appels système / atomiques / autodiff        | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xFF    | Tenseurs / GPU / ML                          | `TensorNew`, `TensorBinop`, `TensorUnop`, `TensorMatmul`, `TensorReduce`, `TensorReshape`, `TensorTranspose`, `TensorSlice`, `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD), `TensorFull` (0xFE), `TensorFromSlice` (0xFF) |

### Tables d’opcodes étendues {#extended-opcode-tables}

Plusieurs opcodes primaires servent de préfixes vers des tables à second
octet :

- **`CubicalExtended` (0xDE)** — chemin / intervalle / univalence.
  `PathRefl`, `PathLambda`, `PathApp`, `PathSym`, `PathTrans`,
  `PathAp`, `Transport`, `Hcomp`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`.
- **`SimdExtended` (0x2A)** — 67 opérations SIMD dont `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. Le nombre de variantes est épinglé par le test de dérive
  `simd_meta_count_pinned_at_sixty_seven` sur `SimdSubOpcode::ALL`.
- **`TensorExtended` (0xFC)** — attention, softmax, layernorm,
  batchnorm, einsum, conv, l’intrinsèque flash-attention.
- **`GpuExtended` (0xF8)** — lancement de noyau, synchronisation, memcpy,
  gestion de flux, allocation sur périphérique.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CmpExtended` (0x4F)**, **`MlExtended` (0xFD)** — extensions par
  famille.
- **`Extended` (0x1F)** — octet d’extension généraliste pour les instructions
  de première classe qui n’entrent dans aucun espace de noms de famille.
  Format sur le fil `[0x1F] [sub_op:u8] [operands...]`. Le sous-opcode `0x00`
  est réservé comme ancre de compatibilité ascendante ; les encodeurs ne
  doivent pas l’émettre, les décodeurs l’acceptent comme une non-opération afin
  que de futures extensions s’insèrent proprement sans casser les anciens
  interpréteurs. Extrait d’un emplacement d’opcode précédemment réservé lors
  d’un audit de l’espace des opcodes.

#### Préfixe de longueur des opérandes étendus {#extended-operand-length-prefix}

Les familles préfixées par une longueur incluent les opérations arithmétiques,
FFI, mémoire, CBGR, tenseurs et GPU. Leur disposition sur le fil est

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [octets d’opérande]
```

Le compteur d’octets permet à un décodeur structurel de localiser
l’instruction suivante même lorsqu’il a seulement besoin de copier la charge
utile. L’opcode généraliste `Extended` utilise un format différent. Son
sous-opcode détermine directement les opérandes.

À l’exécution, chaque opérande registre, entier et flottant doit tenir dans la
fonction courante. Un opérande tronqué déclenche `InvalidBytecode` à son
compteur de programme de départ, même lorsqu’une autre fonction suit
immédiatement dans le module.

### Opcodes de tranche (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Les tranches dans VBC sont des valeurs `FatRef` qui portent des métadonnées
`(ptr, len, elem_size)` dans le champ réservé (`0 = Value NaN-boxée`,
`1/2/4/8 = pas entier brut`). Les sous-opcodes correspondants :

| Sous-op            | Code  | Format                                   | Notes |
|--------------------|-------|------------------------------------------|-------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Sous-référence depuis un tableau/une liste ; déduit le pas de l’`ObjectHeader` source. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Référence intérieure de structure. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Référence d’élément de tableau. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Pointeur large d’objet trait. |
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
tranche d’octets avec `elem_size=1`, en copiant les six octets en ligne d’une
petite chaîne dans un nouveau tampon sur le tas afin que la référence renvoyée
ait une adresse stable.

En additionnant les tables primaires et étendues : 250 opcodes primaires plus
863 sous-opcodes répartis sur 20 tables étendues — **1113 au total**, comptés
d’après `pub enum Opcode` et les vingt énumérations `*SubOpcode` dans
`crates/verum_vbc/src/instruction.rs`.

Les plus grandes tables sont `Tensor` (149), `Gpu` (97), `Math` (84), la table
générale `Extended` (71), `Simd` (67), `Arith` (63), `Ml` (62) et `Cbgr` (60).

## Format de module {#module-format}

Un module VBC possède une disposition auto-descriptive :

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        champ de bits
  module_name_offset: décalage dans la table des chaînes
string_table:   chaînes UTF-8 uniques, avec la chaîne vide au décalage 0
type_table:     liste des types internés
const_table:    liste des constantes internées
function_table: liste des définitions de fonctions
  chaque fonction :
    nom, signature, types locaux, bytecode, informations de débogage
proof_certificates:  optionnel — pour @verify(certified)
metadata:            attributs au niveau du module
```

Le bytecode de module prend en charge la compression LZ4 et Zstd. Le
chargement construit les tables et le bytecode décodés ; le format ne promet
pas de désérialisation sans copie.

### Compatibilité des archives et visibilité des champs {#archive-compatibility-and-field-visibility}

Le format de module VBC actuel est **2.64**. Depuis la version 2.25, les
descripteurs de champs peuvent transporter la visibilité déclarée complète, y
compris les restrictions à une portée de `cog` ou de module. Il s’agit du
format interne de module ; le conteneur d’archive `.vbca` externe possède sa
propre version, **1.0**.

Le décalage de chaîne zéro identifie toujours la chaîne vide. Les noms non
vides ont des décalages distincts ; l’en-tête de module identifie son nom via
`module_name_offset`. Les entrées de chaîne ont des décalages d’octets
uniques et contigus. Le chargement rejette les tables dont l’entrée de chaîne
vide est manquante, qui contiennent des chaînes dupliquées ou des décalages
incohérents, plutôt que de deviner quelle déclaration un décalage était censé
nommer. Reconstruisez les archives concernées depuis les sources avec la chaîne
d’outils actuelle ; modifier l’en-tête de version ne peut pas réparer des
identités ambiguës.

Les modules antérieurs à VBC 2.25 se décodent sans cette politique de
déclaration. Une politique absente demeure inconnue : l’ancien indicateur de
visibilité grossier ne peut pas la reconstituer. Passer avec succès un contrôle
de compatibilité de format n’établit donc pas la politique d’accès aux champs
requise par le compilateur.

Si le compilateur signale une visibilité archivée ou de déclaration inconnue
et demande de reconstruire le `cog` déclarant, reconstruisez ce `cog` depuis
les sources avec la chaîne d’outils actuelle à l’aide de
[`verum cog precompile`](/fr/docs/reference/cli-commands#verum-cog-precompile).
La reconstruction préserve les politiques des déclarations source dans la
nouvelle archive ; modifier l’en-tête de version d’une archive ne fournit pas
les métadonnées manquantes.

### Déclarations d’appelables et environnements {#callable-declarations-and-environments}

Les métadonnées source distinguent l’exigence d’appelable `F: fn(A) -> B` de
l’équation de type exacte `where F = fn(A) -> B`. Une exigence d’appelable
vérifie si un argument satisfait le contrat d’appel déclaré ; elle ne remplace
pas l’identité de cet argument par la signature. VBC 2.64 préserve cette
distinction dans les déclarations conservées de fonctions, de types et
d’implémentations. Les porteurs plus anciens qui ne peuvent pas établir la
distinction sont rejetés ; les déclarations sans lien ni ambiguïté ne
requièrent pas cette représentation source plus récente. Les caches de
métadonnées du compilateur utilisent le schéma 11 et doivent être régénérés
lorsque leur schéma ne correspond pas au compilateur consommateur.

La création de fermeture transporte ses types de capture déclarés, ses
arguments de type lexicaux et un contrat explicite de propriété
d’environnement. VBC 2.63 ajoute ce contrat de propriété à l’instruction de
création attestée. Une signature de fonction seule n’établit pas qui possède
ses captures. L’interpréteur copie les captures immuables via la transaction
partagée de copie typée et conserve l’environnement résultant entre les copies
d’appelables ; le dernier propriétaire détruit ses captures. Des justificatifs
manquants, incohérents ou non pris en charge entraînent un refus. Voir
[les fermetures](/fr/docs/language/functions#closures) pour les frontières
natives et des captures mutables.

### Types de fonctions polymorphes à portée lexicale {#scoped-polymorphic-function-types}

Les paramètres de type de rang 2 ont une portée lexicale explicite. Sous un
lieur introduisant `N` paramètres, les identifiants inférieurs à `N` désignent
les paramètres locaux ; l’identifiant `N + k` désigne le paramètre `k` de la
portée englobante. Les lieurs imbriqués appliquent la même règle. La
substitution préserve les paramètres quantifiés localement et décale les
paramètres libres lors du franchissement d’un lieur, afin qu’un type externe ne
puisse pas capturer un paramètre local.

VBC 2.35 utilise l’étiquette de type `0x0C` pour cette représentation tant dans
les signatures de modules que dans les opérandes d’instructions. Les anciennes
étiquettes de rang 2, `0x09` dans les tables de modules et `0x08` dans les
instructions, sont rejetées car elles ne distinguaient pas ces portées.
Modifier un en-tête ne peut pas réparer la distinction manquante : reconstruisez
le `cog` et les artefacts de la bibliothèque standard depuis les sources avec
le compilateur correspondant. Les autres encodages de types patrimoniaux pris en
charge conservent leur signification.

Les porteurs de types JSON utilisent `ScopedRank2Function` ; l’ancien nom
`Rank2Function` est rejeté. Les encodages binaires serde non versionnés ne
peuvent pas distinguer les deux significations et sont refusés pour les types
de rang 2. Les outils binaires doivent utiliser le codec VBC versionné. Les
sceaux de signature d’usage source utilisent également cet encodage de type
canonique et un nouveau domaine de hachage ; un sceau antérieur ne peut pas
autoriser une sémantique de portée modifiée.

### Présence du corps source {#source-body-presence}

Les descripteurs de fonction VBC 2.24 utilisent le bit d’indicateur 3 pour
consigner si la déclaration source possède un corps. Un bloc vide compte comme
un corps ; une déclaration anticipée n’en a pas. Les descripteurs synthétiques
et les modules issus d’anciennes versions de format n’établissent pas ce fait.
Les lecteurs ne le déduisent pas d’un bytecode non vide : une déclaration
anticipée peut contenir une instruction de retour générée.

Le chargement d’archive préserve cette information pour la sélection des
méthodes numériques. Elle identifie un corps source déclaré, sans établir son
stockage de retour, son comportement de propriété ni sa correction. Voir la
[distribution des méthodes numériques](/fr/docs/stdlib/base#method-dispatch-surface).

## Frontière de confiance au chargement de module {#module-load-trust-boundary}

Le chargement d’un module `.vbc` franchit une frontière de confiance : les
octets peuvent provenir du propre compilateur de ce processus (fiables) ou du
disque, du réseau ou d’une archive de `cog` partagée (non fiables).
L’environnement d’exécution expose **deux niveaux de chargement** afin que
chaque site d’appel déclare explicitement son hypothèse de confiance.

### Chargement indulgent (source de confiance) {#lenient-load-trusted-source}

Le niveau indulgent effectue le décodage structurel + la vérification de
l’indicateur V-LLSI « interprétable ? », et rien d’autre. Utilisez-le lorsque
le bytecode provient du compilateur en cours d’exécution — par exemple après
que `verum run` a compilé un programme en processus et transmis directement le
bytecode fraîchement émis à l’interpréteur. Exécuter le validateur sur un
bytecode dont la provenance est déjà fiable ne serait que du travail inutile.

### Chargement validé (source non fiable) {#validated-load-untrusted-source}

Le niveau validé exécute quatre passes avant que le module ne soit autorisé à
s’exécuter :

1. **Décodage structurel** — identique au niveau indulgent.
2. **Vérification du condensat de contenu.** L’en-tête porte une empreinte
   blake3 sur les octets suivant l’en-tête. Au chargement, l’exécution
   recalcule l’empreinte et rejette toute discordance. Cela détecte une
   altération d’un seul bit sur l’artefact disque — quelqu’un a modifié un
   fichier `.vbc` sur place et oublié de réapposer le condensat. La
   vérification s’exécute **avant la décompression**, puisque le condensat
   porte sur les octets bruts sur le fil. Pour un module compressé, il s’agit
   de la charge utile compressée, exactement ce que le sérialiseur a haché, si
   bien que l’altération est interceptée sans payer d’abord le coût de la
   décompression.
3. **Vérification du condensat de dépendances.** Une empreinte indépendante du
   graphe de dépendances de distribution de `cog` (un blake3 sur les
   condensats de dépendances concaténés). Permet à un cache de compilation, à
   un vérificateur de reproductibilité ou à un résolveur de `cog` de comparer
   les arbres de dépendances de deux modules en `O(8)` sans parcourir toute
   la table des dépendances.
4. **Validation du bytecode par instruction.** Parcourt le bytecode de chaque
   fonction et rejette :
   - Les références de fonctions hors bornes dans `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Les discordances d’arité d’appel** — le nombre d’arguments de chaque
     site d’appel doit correspondre au nombre de paramètres déclaré par la
     cible.
   - Les références de registres dépassant la taille déclarée du banc de
     registres de la fonction.
   - Les décalages de branchement (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) qui tombent hors de la région de bytecode de la
     fonction, OU qui atterrissent au milieu d’une instruction dans le flux
     d’opérandes d’une autre instruction.
   - Les références hors bornes au pool de constantes, à la table des chaînes
     ou à la table des types.
   - Les échecs de décodeur en cours de flux (un nombre d’octets de bytecode
     de fonction trop petit pour la séquence d’instructions encodée).

Lorsque le validateur détecte plusieurs défauts, le diagnostic est rendu sous
forme de liste numérotée — un détail forensique complet plutôt qu’un résumé
limité à un décompte.

Utilisez le niveau validé chaque fois que le bytecode provient d’ailleurs que
du compilateur dans ce processus : archives chargées depuis le disque, modules
récupérés depuis un registre de `cog`, fichiers passés en ligne de commande,
bytecode chargé par le réseau, modules partagés par IPC. Le coût est de
`O(N)` en nombre total d’octets (condensat) + `O(M)` en nombre
d’instructions, payé une seule fois au chargement. L’exécution vérifie chaque
opérande par rapport à la fonction active.

### Pourquoi l’architecture importe {#why-the-architecture-matters}

Le même anti-patron architectural existait à trois endroits : le validateur de
bytecode, le condensat de contenu et le condensat de dépendances. Chacun était
une défense critique pour la sécurité implémentée comme champ ou fonction
publique avec **zéro appelant en production** — inerte jusqu’à ce que le
câblage au chargement agisse dessus. La leçon : un champ public transportant
une valeur critique pour la sécurité sans aucun chemin de code qui AGISSE sur
cette valeur reste un TODO, quel que soit le nom ou la documentation du champ.

### Défenses de la couche d’encodage {#encoding-layer-defenses}

Le chargement validé en quatre passes ci-dessus opère sur des octets déjà
décodés. Deux défenses supplémentaires vivent une couche plus bas — au niveau
du décodeur d’octets lui-même :

#### Entiers de longueur variable pleine largeur {#full-width-variable-length-integers}

Un entier VBC non signé utilise jusqu’à dix octets. Chacun des neuf premiers
apporte sept bits de charge utile. Si un dixième octet est présent, ses seules
valeurs légales sont `0x00` et `0x01`. Une charge utile plus grande dépasserait
64 bits, et un bit de continuation nécessiterait un onzième octet. Neuf
octets `0xff` suivis de `0x01` encodent `u64::MAX`. Les mêmes octets encodent
`i64::MIN` lorsque l’instruction requiert un entier signé ZigZag.

L’archive et l’interpréteur appliquent cette règle de largeur. Des valeurs
courtes peuvent encore avoir des encodages plus longs. Par exemple, `00` et
`80 00` se décodent tous deux en zéro. Les systèmes qui nécessitent une
représentation binaire unique doivent utiliser la forme la plus courte de
l’encodeur.

#### Gardes d’allocation contre les tailles hostiles {#hostile-size-allocation-guards}

Plusieurs gestionnaires de distribution de l’interpréteur VBC (`CbgrAlloc`
dans `ffi_extended.rs` ; `GpuAlloc`, `MallocManaged`, `GpuMemAlloc`, `Free`
dans `gpu.rs`) construisent un `Layout` d’allocation à partir des tailles
d’opérandes portées par le bytecode. Un bytecode malveillant peut demander des
tailles proches de `isize::MAX` ; `Layout::from_size_align` renvoie
correctement une erreur pour de telles tailles, mais le code environnant
auparavant :

- **Provoquait une panique** de l’interpréteur via `.unwrap()` sur un repli
  chaîné (surface de déni de service), ou
- **Rétrogradait silencieusement** vers un layout de 1 octet
  `Layout::new::<u8>()` tandis que l’appelant croyait toujours avoir reçu
  `size` octets — un débordement de tas prêt à se produire dès la première
  écriture au-delà de l’octet 0, et sur le chemin de désallocation un
  `dealloc(ptr, 1-byte-layout)` pour une allocation de `N` octets =
  comportement indéfini de `std::alloc`.

Le correctif fondamental :

- **Les chemins d’allocation** renvoient un pointeur nul en cas d’échec de
  layout (le contrat standard d’échec de `malloc` ; la branche `Err(e) =>
  ...` de l’appelant se déclenche).
- **Le chemin de désallocation** *laisse fuir* le tampon en cas d’échec de
  layout plutôt que d’appeler `dealloc` avec un mauvais layout. L’invariant
  architectural (`allocated_buffers` ne contient que des tailles ayant
  construit avec succès un layout d’allocation) rend la branche d’échec
  inatteignable en pratique ; la fuite est le repli sûr par défaut pour le cas
  impossible.

La leçon de cette classe de bogues : dans un gestionnaire de frontière de
confiance, `unwrap_or(default)` est *particulièrement* dangereux lorsque la
valeur par défaut est fonctionnellement plus petite que la ressource demandée —
il ment aux appelants au sujet de la ressource et produit un mode de
défaillance pire que le véritable cas d’erreur.

#### Bornes d’amplification mémoire des archives {#archive-memory-amplification-bounds}

Une archive `.vbca` compilée sur disque est un répertoire d’entrées de
modules ; l’en-tête porte `module_count`, et chaque entrée d’index déclare
`name_len`, `dep_count` et `data_size`. Sans bornes, ces tailles contrôlées
par un attaquant transforment un en-tête hostile de 32 octets en une requête
d’allocation de l’ordre du téraoctet — un déni de service par amplification
mémoire qui fait tomber le chargeur avant même la lecture du contenu réel du
fichier.

[`verum cog precompile`](/fr/docs/reference/cli-commands#verum-cog-precompile)
produit des archives `.vbca` compilées.
[`verum package publish`](/fr/docs/tooling/cog-packages#source-archive) envoie
des archives source compressées selon un format de publication distinct.

Le désérialiseur applique des bornes supérieures architecturales **avant
toute allocation** :

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — les archives dépassant ce nombre de
  modules, y compris un en-tête revendiquant `u32::MAX`, sont rejetées dès la
  porte d’en-tête.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — les noms de modules sont des chemins
  pointés ; 16 Ko représentent environ 1 000 segments.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — un module unique dépendant de plus
  de 4 K autres modules est invraisemblable.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — le bytecode d’un module unique
  au-delà de 1 Go est structurellement suspect et refusé.

Chaque message d’erreur de rejet nomme le champ fautif afin que le triage soit
immédiat.

#### Bornes d’amplification mémoire des tables de modules {#module-table-memory-amplification-bounds}

Le désérialiseur par module comporte la même classe de défense un niveau plus
bas : un en-tête de module hostile (chargé directement, sans passer par une
archive) déclare quatre champs `*_count` — `type_table_count`,
`function_table_count`, `constant_pool_count`, `specialization_table_count` —
chacun étant un `u32` utilisé pour piloter une allocation
`Vec::with_capacity(count as usize)` **avant** que le désérialiseur ne lise la
moindre entrée.

Un en-tête de module hostile de 64 octets pouvait demander 500 Go à 2 To sur
l’ensemble des quatre tables. Le désérialiseur impose `MAX_*_ENTRIES =
1 048 576` par table, avec refus avant toute allocation. Les modules réels
comportent tout au plus quelques milliers d’entrées dans chacune de ces tables ;
1 M se situe confortablement au-dessus de tout module plausible tout en restant
très en deçà du seuil de débordement.

Une erreur typée `TableTooLarge { field, count, max }` nomme le champ fautif
pour le triage.

#### Bornes d’amplification mémoire au niveau des descripteurs {#descriptor-level-memory-amplification-bounds}

Encore un niveau plus bas : chaque descripteur de type / fonction /
spécialisation porte des compteurs encodés en varint (`type_params_count`,
`fields_count`, `variants_count`, `protocols_count`, `methods_count`, …) qui
pilotent les allocations par descripteur. Un varint peut encoder `u64::MAX`,
ce qui se convertit en `usize::MAX` sur les plateformes 64 bits —
`with_capacity(usize::MAX)` interrompt brutalement le processus dans la
plupart des allocateurs Rust.

Des bornes architecturales serrées (d’après la surface réelle des descripteurs
observée dans la stdlib embarquée) :

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR   = 64`** — correspond au plafond de
  récursion `ast_to_type` qui borne déjà le frontal, de sorte qu’un type
  accepté par le frontal tiendra toujours.
- **`MAX_FIELDS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR      = 4 096`**
- **`MAX_PROTOCOLS_PER_DESCRIPTOR     = 256`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL    = 4 096`**

La même récursion descend dans les compteurs par paramètre de type / par
variante / par référence de type, chacun disposant d’une borne plus serrée :

- **`MAX_BOUNDS_PER_TYPE_PARAM      = 64`** — contraintes de protocole sur un
  paramètre de type (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT         = 1 024`** — champs de structure par
  variante (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — arité d’instanciation générique
  (`List<Int, String, …>`).
- **`MAX_FN_TYPE_REF_PARAMS         = 256`** — nombre de paramètres de
  signature d’un type fonction.
- **`MAX_FN_TYPE_REF_CONTEXTS       = 32`** — liste de contextes d’un type
  fonction (`using [Logger, Database, …]`).

Conjointement avec les bornes des descripteurs externes, ces limites ferment
toute allocation `Vec` / `SmallVec` pilotée par varint dans le désérialiseur
VBC.

#### Bornes de la section bytecode {#bytecode-section-bounds}

Les branches compressées de la section bytecode lisent
`uncompressed_size: u32` depuis l’en-tête sur le fil et le transmettent au
décompresseur, qui alloue `Vec::with_capacity` pour ce nombre d’octets avant de
lire toute entrée compressée. Une section hostile revendiquant `u32::MAX`
déclenchait ~4 Go d’allocation. Borne :

- **`MAX_DECOMPRESSED_BYTECODE_BYTES  = 1 GB`** — les modules Verum réels
  pèsent quelques kilo-octets ; la stdlib embarquée (l’ensemble de `core/*.vr`
  compilé) totalise ~14 Mo.

Un correctif de fiabilité distinct a supprimé un sous-passement arithmétique
(`section_size as usize - 1`) qui, sur une entrée `section_size == 0`,
bouclait vers `usize::MAX` et tentait une tranche de plusieurs Eo. Le lecteur
de bytecode rejette désormais les sections de taille nulle dès l’entrée et
utilise `checked_add` partout.

### Surface d’implémentation (Rust) {#implementation-surface-rust}

Pour les développeurs du compilateur / de l’exécution : la frontière de
confiance est exposée sous forme de deux familles parallèles de constructeurs
sur la crate `verum_vbc` (indulgent → validé) : `deserialize_module` /
`deserialize_module_validated`, `VbcArchive::load_module` /
`load_module_validated`, et `Interpreter::try_new` / `try_new_validated`.
L’échec de validation remonte sous forme de
`InterpreterError::ValidationFailed { module_name, reason }` ; `reason` porte
la liste rendue des défauts.

### Validation à la génération de code {#codegen-time-validation}

Au-delà de la validation au chargement, le pipeline de génération de code
exécute le même validateur structurel sur chaque module fraîchement construit
avant de le renvoyer à l’appelant. La porte est `CodegenConfig.validate`,
activée par défaut à `true` afin que les builds de production bénéficient
toujours du filet de sécurité :

| Champ | Valeur par défaut | Rôle |
|-------|-------------------|------|
| `validate` | `true` | Après que `build_module()` a construit le `VbcModule` final à partir de l’état accumulé de génération de code, `finalize_module` appelle `validate::validate_module(&module)` (mode strict). Les échecs du validateur remontent sous forme de `CodegenError::internal` avec le nom du module et le diagnostic sous-jacent intégrés dans le message. Ce contrôle est le pendant, à la génération de code, des défenses du désérialiseur au chargement — lorsque la génération de code comporte un bogue, l’échec apparaît ici au site d’appel de génération de code plutôt que comme une panique de l’interpréteur ou une erreur de sérialiseur plusieurs couches plus tard. |

Ne désactivez via `config.validate = false` que lorsque l’appelant a déjà
validé en amont (par exemple, une reconstruction incrémentale sur chemin
critique réutilisant un état préalablement validé). Le validateur s’exécute en
`O(module-size)` et reste largement dans le budget de génération de code pour
les modules typiques.

## Interpréteur {#interpreter}

L’interpréteur de bytecode (`verum_vbc::interpreter`) distribue via une table
répartie sur **37 fichiers de gestionnaires** dans
`interpreter/dispatch_table/handlers/`, regroupés par famille :

- `cbgr.rs` + `cbgr_helpers.rs` — contrôles Ref / Deref / niveaux.
- `cubical.rs` — sous-opcodes 0xDE (effacés lors de la génération de code AOT ;
  implémentés pour la REPL / l’interpréteur).
- `tensor.rs` + `tensor_extended.rs` — opcodes de tenseurs (0xF0–0xF7,
  0xFC, 0xFE, 0xFF).
- `method_dispatch.rs` — résolution des méthodes de protocole.
- `async_nursery.rs` — 0xA0–0xAF concurrence structurée.
- `context.rs` — 0xB0–0xB7 pile de capacités / contextes.
- `meta.rs` — 0xB8–0xBB réflexion / citation.
- `gpu.rs` — 0xF8–0xFB distribution GPU (dans l’interpréteur, ces appels sont
  redirigés vers un simulateur CPU).
- …et 29 autres gestionnaires par famille pour l’arithmétique, le flux de
  contrôle, les collections, les chaînes, les itérateurs, l’autodiff, les
  exceptions, etc.

L’état d’exécution vit dans `interpreter::state` — un banc de registres, une
pile, le tas CBGR et la pile de contextes.

## Abaissement AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` parcourt VBC et émet la LLVM IR
équivalente. L’abaissement CBGR sensible aux niveaux choisit entre les
stratégies `CbgrValidated`, `DirectLoad` et `UncheckedLoad` selon l’opcode
de la référence (`Ref` vs `RefChecked` vs `RefUnsafe`). Les opcodes cubiques
s’abaissent en identité / passe-plat (effacement des preuves).

Les liaisons d’appels sur tableaux conservent un accès générique aux éléments
jusqu’à ce que le stockage physique soit établi. L’abaissement LLVM déduit ce
stockage du producteur exécutable sélectionné, et non de la forme de tableau
déclarée ni de l’indicateur de corps source. Son analyse bornée distingue
les résultats de type liste des résultats compacts et refuse les cas de
paramètres ou de flux de contrôle non pris en charge ; voir
[stockage des résultats d’appels sur tableaux](/fr/docs/architecture/codegen#storage-of-array-call-results).

## Abaissement GPU {#gpu-lowering}

Les fonctions `@device(GPU)` passent par `verum_codegen::mlir` au lieu de LLVM
— `TensorMatmul`, `TensorExtended::Attention`, etc. s’abaissent vers
`verum.tensor` → `linalg` → dialecte `gpu` → PTX / HSACO / SPIR-V / Metal.
Voir **[génération de code → backend MLIR](/fr/docs/architecture/codegen#mlir-backend)**.

## Code porteur de preuves {#proof-carrying-code}

Lorsque `@verify(certified)` est défini, VBC inclut des certificats de
preuve :

```
certificate:
  obligation:   condensat d’obligation SMT
  proof_term:   preuve sérialisée (taille variable)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    identité de compilation
```

Les consommateurs en aval peuvent faire confiance au certificat et sauter la
vérification, revérifier la preuve hors ligne ou relancer la vérification avec
une nouvelle exécution du solveur.

## Inspection {#inspection}

Générez un vidage VBC lisible par l’humain dans le cadre d’une compilation :

```bash
verum build --emit-vbc
```

Le vidage est écrit dans `target/{debug,release}/<name>.vbc.txt` aux côtés
des artefacts habituels. Pour un découpage par phase, ajoutez `--timings`.

## Voir aussi {#see-also}

- **[Pipeline de compilation](/fr/docs/architecture/compilation-pipeline)**
  — VBC est émis en Phase 5.
- **[Génération de code](/fr/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** —
  interprétation de Niveau 0 vs AOT de Niveau 1.
- **[Fonctionnement interne du CBGR](/fr/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — les opcodes 0x70–0x77 en détail.
