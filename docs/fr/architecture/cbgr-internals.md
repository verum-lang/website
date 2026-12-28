---
sidebar_position: 5
title: Mécanismes internes de CBGR
description: "Documentation Verum : mécanismes internes de CBGR."
locale: "fr"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "57fbb3b370d8b80d"
slug: "/fr/docs/architecture/cbgr-internals"
---

# Mécanismes internes de CBGR {#cbgr-internals}

Cette page présente la disposition mémoire à l’exécution, la séquence de
validation et les analyses de promotion à la compilation qui sous-tendent
les références générationnelles à capacités (CBGR). Pour le modèle côté
utilisateur, consultez [Langage → CBGR](/fr/docs/language/cbgr).

## Démarrage rapide {#quick-start}

Passez un emprunt partagé géré (`&SlotCounter`) et un emprunt mutable (`&mut SlotCounter`) à travers des frontières de fonctions pour observer directement la sémantique des références CBGR :

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Structures de données {#data-structures}

### AllocationHeader {#allocationheader}

32 octets, placés immédiatement avant chaque charge utile sur le tas
suivie par CBGR, alignés sur 32 octets (**une demi-ligne de cache de
64 octets** sur x86_64 et aarch64). L’interpréteur de Niveau 0 et le
runtime AOT de Niveau 1 partagent cette unique disposition canonique,
déclarée dans `core/mem/header.vr` et figée par les constantes de
décalage `ALLOCATION_HEADER_*` dans `crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Décalage  0 (4 o) — taille de la charge utile en octets (hors en-tête)
    alignment: UInt16,       // Décalage  4 (2 o) — alignement utilisateur demandé (validé ≤ 4096)
    base_offset: UInt16,     // Décalage  6 (2 o) — adresse d’en-tête − base malloc (marge avant)
    generation: UInt32,      // Décalage  8 (4 o) — compteur de génération CBGR (atomique)
    epoch_and_caps: UInt32,  // Décalage 12 (4 o) — compacté : époque (16 bits bas) + capacités (16 bits hauts)
    type_id: UInt32,         // Décalage 16 (4 o) — identifiant de type à l’exécution
    flags: UInt32,           // Décalage 20 (4 o) — drapeaux d’état d’allocation
    ref_count: UInt32,       // Décalage 24 (4 o) — compteur de références atomique (commence à 1)
    total: UInt32,           // Décalage 28 (4 o) — étendue malloc complète (marge avant + 32 + taille utilisateur)
};
```

`generation` (décalage 8) et `epoch_and_caps` (décalage 12) sont
contigus sur une frontière de 8 octets afin que
`load_generation_epoch_combined()` puisse lire les deux en un seul
chargement atomique `Acquire` de 64 bits sur le chemin critique. La
désallocation et la révocation mettent à jour l’en-tête avec un ordre
`Release`/`AcqRel` pour garantir la visibilité côté lecteur sans barrière
complète supplémentaire.

### ThinRef\<T\> {#thinref}

16 octets (tient dans deux registres de 64 bits). Utilisé pour les types
`T` de taille connue au Niveau 0 (`&T`) et au Niveau 1 (`&checked T`) ;
le Niveau 2 (`&unsafe T`) s’abaisse vers un pointeur brut de 8 octets.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Décalage  0 (8 o) — pointeur vers la charge utile utilisateur (en-tête à ptr - 32)
    generation: UInt32,      // Décalage  8 (4 o) — compteur de génération attendu
    epoch_and_caps: UInt32,  // Décalage 12 (4 o) — capacités (bits 0–15) + époque (bits 16–31)
};
```

### FatRef\<T\> {#fatref}

32 octets (une demi-ligne de cache de 64 octets). Utilisé lorsque `T`
est non dimensionné (tranches, objets de protocole `dyn`) ou pour des
vues en sous-tranche portant un décalage en octets depuis l’allocation
de base.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Décalage  0 (8 o) — pointeur vers la charge utile utilisateur
    generation: UInt32,        // Décalage  8 (4 o) — compteur de génération attendu
    epoch_and_caps: UInt32,    // Décalage 12 (4 o) — capacités (bits 0–15) + époque (bits 16–31)
    metadata: Int,             // Décalage 16 (8 o) — longueur de tranche ou pointeur vers la vtable dyn
    offset_from_base: UInt32,  // Décalage 24 (4 o) — décalage en octets depuis l’allocation de base (pour les sous-tranches)
    reserved: UInt32,          // Décalage 28 (4 o) — format de stockage de tranche (0 = emplacements de valeur, 1/2/4/8 = entiers compactés, 0x84/0x88 = flottants compactés)
};
```

## Séquence de vérification {#check-sequence}

Puisque la charge utile utilisateur commence 32 octets après
`AllocationHeader` (`HEADER_SIZE = 32`) et que `generation` se trouve au
décalage `+8` dans l’en-tête, `header.generation` réside à
**`user_ptr - 24`** (`-32 + 8`).

```verum
// Vérification conceptuelle sur chemin rapide correspondant à core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

Sur x86_64, le chemin rapide de vérification de génération s’abaisse en :

```asm
    mov    rax, [rdi]                 ; load r.ptr (user payload, 32 bytes past AllocationHeader)
    mov    ecx, [rax - 24]            ; load header.generation (offset +8 inside the 32-byte header)
    cmp    ecx, [rdi + 8]             ; compare against r.generation
    jne    .uaf_handler
    ret
```

Le chemin rapide de validation CBGR vise un **budget de conception `< 15 ns`**
par déréférencement de Niveau 0 (et un surcoût de vérification de `0 ns`
pour le Niveau 1 `&checked T` et le Niveau 2 `&unsafe T` en AOT).

## Allocateur {#allocator}

La couche mémoire de la bibliothèque standard (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) suit une conception
de tas segmenté inspirée de Mimalloc :

- **Segment** (`MemSegment`) : région de mémoire virtuelle de 32 MiB
  divisée en tranches de 64 KiB, engagées paresseusement.
- **Page** : page de slab de 64 KiB au sein d’un segment ; chaque page
  sert une unique classe de taille.
- **Classes de taille** (`core/mem/size_class.vr`) : 73 compartiments
  (`BIN_COUNT = 73`) espacés à intervalles d’environ 12,5 % de 8 octets
  jusqu’à 5 MiB, le compartiment 73 gérant les allocations directes
  géantes.
- **Tas local par fil d’exécution** (`AllocatorLocalHeap`) : cache local
  au fil pour l’allocation sans verrou sur le chemin rapide et la purge
  des libérations distantes.

Libérer un objet :
1. Révoque atomiquement `header.generation` (en l’incrémentant et en gérant le
   bouclage par avancement d’époque).
2. Coordonne le retrait via `core/mem/hazard.vr` :
   - `Heap<T>.drop` teste le prédicat de chemin rapide `hazard_domain_active()`
     (`TABLE != 0`). Lorsqu’aucun fil n’a publié de pointeur de danger, il
     exécute directement `@intrinsic("heap_slot_drop", self.ptr)` et
     `cbgr_dealloc` ; lorsque le domaine est actif, il délègue à
     `retire_cbgr_with_drop(ptr, drop_fn)`, qui révoque d’abord la génération
     (`cbgr_invalidate`, `SeqCst`) et diffère à la fois la destruction de la
     charge utile et la désallocation physique tant qu’une garde active
     `HazardGuard` / `ThinRefGuard<T>` protège `ptr`.
   - `cbgr_dealloc` passe par `retire_cbgr_raw(ptr)`, qui emprunte le chemin
     rapide directement vers `cbgr_deallocate` lorsqu’aucun domaine de danger
     n’est actif, et sinon révoque la génération (`cbgr_invalidate`) et diffère
     la désallocation physique tant que `ptr` reste protégé.
   - Si l’allocation d’un `RetiredNode` échoue par manque de mémoire (OOM)
     pendant que `ptr` est protégé, `retire_cbgr_raw` et `retire_cbgr_with_drop`
     conservent l’allocation révoquée et non libérée plutôt que de dérouler
     depuis `Drop` ou de libérer un bloc protégé.

Le domaine de danger à l’échelle du processus (`GLOBAL_HAZARD_DOMAIN` /
`HazardDomain`) maintient jusqu’à `MAX_THREADS = 256` lignes par fil alignées
sur une ligne de cache contenant chacune `HAZARD_POINTERS_PER_THREAD = 8`
emplacements atomiques de pointeurs, ainsi qu’une liste de retrait sans verrou
balayée par lots dès `RETIRED_THRESHOLD = 64` (ou à la demande via
`force_reclaim_all()` et `cleanup_thread_hazards()`). Un lecteur peut publier
explicitement une allocation CBGR via `acquire_hazard`, revérifier sa source
et conserver la garde `affine` `HazardGuard` (`ptr`, `is_protecting`,
`release`, `release_in_place`, `Drop`) jusqu’au dernier accès ; un propriétaire
qui retire une allocation de la publication partagée la transmet à
`retire_hazard(ptr, size)`. Les lecteurs protégés et le propriétaire qui retire
doivent participer à ce protocole.

Le déréférencement vérifié via `ThinRef<T>.try_deref` et `deref_thin` publie un
pointeur de danger `SeqCst` avant d’exécuter la validation complète de
génération et d’époque sur tous les niveaux d’exécution (y compris AOT) et
renvoie une garde `affine` à portée limitée `ThinRefGuard<T>`
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` et `Drop`). La destruction
de `ThinRefGuard<T>` appelle `HazardGuard.release_in_place()`, qui efface
l’emplacement de danger (`SeqCst`) et exécute `force_reclaim_all()` dès que
`RETIRED_COUNT != 0`, assurant la récupération déterministe de la destruction
et de la désallocation différées dès que la dernière garde protectrice est
libérée, tandis que les emprunts dérivés restent statiquement liés à la portée
de la garde.

## Bouclage de génération {#generation-wraparound}

Les générations sont sur 32 bits (`GEN_INITIAL = 1` jusqu’à
`GEN_MAX = 0xFFFF_FFFE`, en réservant `0` pour `GEN_UNALLOCATED`), ce
qui peut boucler après environ 4,29 milliards d’allocations sur le même
emplacement.

**Solution** : des époques sur 16 bits (`UInt16`), stockées dans les
16 bits bas de `AllocationHeader.epoch_and_caps` (décalage 12) et
reflétées dans les 16 bits hauts de `ThinRef.epoch_and_caps` /
`FatRef.epoch_and_caps`. Lorsque `AllocationHeader.increment_generation`
atteint `GEN_MAX`, il :

1. Incrémente atomiquement l’époque de 16 bits via une boucle CAS sur
   `epoch_and_caps` (en préservant le masque des capacités de 16 bits
   hauts et en paniquant en cas de dépassement `UInt16` à `0xFFFF` plutôt
   que de boucler silencieusement et de créer un aliasing ABA).
2. Réinitialise `generation` à `GEN_INITIAL` via CAS.
3. Notifie le gestionnaire d’époque global
   (`core.mem.epoch.notify_generation_wraparound` dans `core/mem/epoch.vr`).

Toute référence obsolète portant l’époque précédente échoue à la
validation lors de son prochain déréférencement, même si le compteur de
génération de 32 bits atteint de nouveau la même valeur.

## Bits de capacité {#capability-bits}

Les 8 bits bas du champ `capabilities` de 16 bits (16 bits hauts de
`AllocationHeader.epoch_and_caps`, 16 bits bas de
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) encodent un
ensemble de capacités mémoire à atténuation monotone (`MemCapability`
dans `core/mem/capability.vr`) :

| Bit | Nom | Signification |
|-----|-----|---------------|
| 0 | `CAP_READ` | lectures autorisées (toujours activé pour une référence vivante) |
| 1 | `CAP_WRITE` | écritures autorisées |
| 2 | `CAP_EXECUTE` | la cible est appelable (pointeurs de fonction) |
| 3 | `CAP_DELEGATE` | la référence peut créer des sous-références |
| 4 | `CAP_REVOKE` | le détenteur peut révoquer les copies en circulation |
| 5 | `CAP_BORROWED` | ceci est un emprunt, pas un propriétaire |
| 6 | `CAP_MUTABLE` | sémantique `&mut` (accès exclusif) |
| 7 | `CAP_NO_ESCAPE` | indication d’optimisation : ne peut pas s’échapper de la fonction |

**Atténuation monotone** : les capacités ne peuvent être que *retirées*
au fil du passage d’une référence — une transformation
`Database.readonly()` efface `CAP_WRITE` une fois pour toutes et le
résultat ne peut jamais la retrouver. Le compilateur applique cette règle
à chaque point de conversion, et l’atténuation de l’en-tête à
l’exécution (`AllocationHeader.attenuate_capabilities`) applique un
masque atomique `fetch_and` afin que des fils d’exécution concurrents ne
puissent pas restaurer des bits retirés.

Une distribution protégée en écriture vérifie le bit requis :

```verum
assert(has_capability(caps, CAP_WRITE));
```

La vérification s’abaisse en un seul ET bit à bit et un branchement
conditionnel.

## Suite d’analyses à la compilation {#compile-time-analysis-suite}

Les décisions de niveau qui permettent au compilateur d’émettre
`&checked T` à la place du `&T` par défaut de Niveau 0 proviennent d’une
batterie d’analyses dans `verum_cbgr` :

| Module | Rôle |
|--------|------|
| `tier_analysis.rs`          | API unifiée — compose les résultats ci-dessous en décisions de niveau par référence |
| `escape_analysis.rs`        | flot de données avant ; quatre états : `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | affine `Escapes` avec des données de provenance pour les décisions SBGL |
| `ownership_analysis.rs`     | suit les opérations move/borrow/consume par référence |
| `concurrency_analysis.rs`   | détection des courses aux données pilotée par `Send`/`Sync` |
| `lifetime_analysis.rs`      | vérification d’emprunt classique |
| `nll_analysis.rs`           | durées de vie non lexicales (inférence de régions à grain fin) |
| `polonius_analysis.rs`      | suivi d’origines de style Polonius pour les cas difficiles |
| `dominance_analysis.rs`     | promotion fondée sur la dominance |
| `points_to_analysis.rs`     | graphe de points-to de style Andersen |
| `smt_alias_verification.rs` | preuves d’aliasing appuyées sur SMT lorsque les autres analyses ne concluent pas |

Le pipeline fait passer les références dans chaque analyse, produisant
un `TierAnalysisResult` qui enregistre les décisions par `RefId` ainsi
que les statistiques utilisées pour le rapport de distribution des
niveaux de l’optimiseur.

### Règle de promotion {#promotion-rule}

Seules les références classées `NoEscape` sont éligibles à la promotion
SBGL (sur pile sans génération). `MayEscape` et `Escapes` restent au
Niveau 0. Lorsque des analyses purement syntaxiques ne permettent pas de
conclure, `smt_alias_verification.rs` demande au solveur SMT si deux
références peuvent être des alias — tout résultat en deçà d’une preuve
de non-aliasing se replie sur le Niveau 0.

## Budgets de latence {#latency-budgets}

CBGR est conçu autour de budgets stricts de latence et de mémoire côté
utilisateur :

| Opération | Budget de conception | Notes |
|-----------|----------------------|-------|
| Vérification de déréf. `&T` Niveau 0 | `< 15 ns` | Unique séquence chargement-comparaison-branchement sur `header.generation` à `[ptr - 24]` (ou chargement combiné de 64 bits de `generation` + `epoch_and_caps`). |
| Déréf. `&checked T` Niveau 1 | `0 ns` de surcoût de vérification | Chargement direct après promotion par analyse d’échappement/dominance à la compilation. |
| Déréf. `&unsafe T` Niveau 2 | `0 ns` de surcoût de vérification | Chargement par pointeur brut de 8 octets dans `unsafe`. |
| Surcoût mémoire | objectif `< 5%` | `AllocationHeader` de 32 octets (demi-ligne de cache) + `ThinRef<T>` de 16 octets. |
| Chemin rapide d’allocation / libération | Sans verrou par fil d’exécution | Servi depuis les pages de 64 KiB de `AllocatorLocalHeap` avec incrément atomique de `generation` à la libération. |

## Opcodes VBC de niveau {#vbc-tier-opcodes}

Chaque niveau est une instruction VBC (Verum Bytecode) distincte, de
sorte que la décision de niveau reste visible tout au long de la chaîne
jusqu’au bytecode — l’interpréteur de Niveau 0 et le pipeline
d’abaissement AOT de Niveau 1 lisent les mêmes opcodes :

| Opcode | Mnémonique | Signification |
|--------|------------|---------------|
| 0x70 | `Ref`           | Emprunt immuable de Niveau 0 |
| 0x71 | `RefMut`        | Emprunt mutable de Niveau 0 |
| 0x72 | `Deref`         | déréférencement avec validation CBGR |
| 0x73 | `DerefMut`      | déréférencement mutable avec validation |
| 0x74 | `ChkRef`        | vérification explicite de validation (garde) |
| 0x75 | `RefChecked`    | Niveau 1 — prouvé sûr par le compilateur, `0 ns` de surcoût de vérification en AOT |
| 0x76 | `RefUnsafe`     | Niveau 2 — non sûr, `0 ns` de surcoût de vérification en AOT |
| 0x77 | `DropRef`       | libération d’une référence (comptabilité uniquement) |
| 0x7A | `RefLocal`      | référence scalaire typée locale à la pile (adresse alloca en AOT) |
| 0x7B | `RefObj`        | référence typée d’objet sur le tas (transmission directe de pointeur en AOT) |
| 0x7C | `RefCheckedMut` | Référence mutable de Niveau 1 |
| 0x7D | `RefUnsafeMut`  | Référence mutable de Niveau 2 |

### Comportement des niveaux selon les modes d’exécution {#tier-behaviour-across-execution-modes}

| Mode                | Déréf. Niveau 0 | Déréf. Niveau 1 | Déréf. Niveau 2 |
|---------------------|-----------------|-----------------|-----------------|
| Interpréteur Niveau 0 | vérification complète | vérification complète (sûreté d’abord) | vérification complète (sûreté d’abord) |
| AOT Niveau 1 (LLVM, debug)   | vérification complète | chargement direct | chargement direct |
| AOT Niveau 1 (LLVM, release) | vérification complète, élidée lorsque l’analyse d’échappement prouve la sûreté | chargement direct | chargement direct |

L’interpréteur valide intentionnellement *chaque* déréférencement quel
que soit le niveau — c’est l’exécuteur sûr par défaut. Le Niveau 1 et le
Niveau 2 apportent leur gain d’élision de vérification à `0 ns` sous
AOT LLVM de Niveau 1, où la vérification est statiquement prouvée inutile.
L’exécution en production utilise ces deux niveaux (interpréteur VBC de
Niveau 0 et AOT LLVM de Niveau 1, avec AOT MLIR pour les noyaux GPU) ;
des points d’entrée JIT expérimentaux existent dans `verum_compiler` et
`verum_codegen::mlir::jit` pour le développement interactif plutôt que
comme niveau de production.

### Abaissement MLIR {#mlir-lowering}

Le dialecte MLIR `verum` reflète les opérations CBGR du VBC (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`) :

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

Dans l’abaissement LLVM (`crates/verum_codegen/src/llvm/vbc_lowering.rs`), chaque
`verum_vbc::types::CbgrTier` correspond au `RefTier` associé :

- `CbgrTier::Tier0` (`RefTier::Tier0`) — référence gérée ; émet une validation
  complète conforme au contrat d’en-tête `core/mem`.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — `&checked T` prouvé par le compilateur ;
  s’abaisse vers un chargement direct sans vérification de génération.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — `&unsafe T` prouvé par le programmeur ;
  s’abaisse vers un chargement brut non vérifié.

## Fils d’exécution et concurrence {#threads-and-concurrency}

CBGR est conçu pour être sans verrou sur le chemin rapide :

- Le tas local par fil d’exécution évite la contention.
- Les générations sont des chargements atomiques (aucune barrière
  nécessaire sur x86_64 TSO).
- Les pointeurs de hasard (`core/mem/hazard.vr`) protègent les lecteurs
  concurrents contre une récupération prématurée.

Sur les architectures à ordonnancement faible (aarch64), l’ordre
`Acquire` au déréférencement et l’ordre `Release`/`AcqRel` à la
libération et à la révocation assurent la visibilité inter-fils requise.

## Paramètres de configuration de l’analyse {#analysis-configuration-knobs}

CBGR fournit une surface de configuration uniforme pour chaque passe
d’analyse statique. **Chaque option listée ci-dessous est honorée par
le code consommateur** et verrouillée par un test unitaire dans le
module analyseur correspondant — le contrat côté utilisateur est
« définissez le champ, observez la différence ».

Les configurations partagent une forme uniforme :

* Chaque `*Config` comporte des valeurs par défaut adaptées à la
  production.
* Lorsqu’une même configuration possède plusieurs postures (agressive,
  conservatrice ou désactivée), des constructeurs fabriques les exposent.
* Lorsqu’une structure de résultat existe, elle reflète les booléens de
  configuration via des accesseurs `*()` afin que les constructeurs de
  diagnostics n’aient jamais besoin de relire l’état interne de
  l’analyseur.
* Les champs de seuil de type `min_confidence` filtrent toutes les
  classes d’avertissements de manière identique (une passe de filtrage
  par détecteur, appliquée centralement).
* Les champs de plafond `max_*` ayant `0` par défaut signifient
  « illimité » ; toute valeur positive borne le coût d’analyse au prix
  d’une perte potentielle d’entrées dans la queue tronquée (documenté en
  ligne dans le code source de l’analyseur).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Champ                  | Défaut  | Ce qu’il contrôle                                      |
|------------------------|---------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`  | Phase 1 (création de durée de vie par référence). À `false`, l’analyseur saute entièrement la Phase 1 ; les phases aval voient une table `ref_lifetimes` vide. Utilisé par les intégrateurs important des identifiants de durée de vie depuis une IR amont. |
| `check_outlives`       | `true`  | Phase 4 (résolution de contraintes). À `false`, le vecteur de contraintes reste exposé (les appelants pilotant leur propre solveur le consomment) mais `violations` reste vide et `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`  | Exposé via `LifetimeAnalysisResult.detailed_diagnostics()`. Les constructeurs de diagnostics le consultent pour choisir entre un rendu verbeux (détail d’étendue / région / chaîne) et un rendu compact (résumé sur une ligne). |
| `max_iterations`       | `1000`  | Borne supérieure pour la boucle à point fixe de vivacité. Empêche les CFG pathologiques d’exécuter un temps d’analyse non borné. |

### `NllConfig` {#nllconfig}

| Champ                  | Défaut  | Ce qu’il contrôle                                      |
|------------------------|---------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`  | Exposé via `NllAnalysisResult.two_phase_borrows_enabled()`. Les constructeurs de diagnostics le consultent lors de l’explication d’un rejet d’emprunt en une phase — à `false`, le message peut suggérer d’activer le mode en deux phases comme correctif ; à `true`, le rejet est structurel. |
| `polonius_mode`        | `false` | Exposé via `NllAnalysisResult.polonius_mode()`. Étiquette le résultat pour une consommation aval du suivi d’origines Polonius. |
| `max_iterations`       | `1000`  | Borne supérieure pour les deux boucles à point fixe (vivacité et solveur de contraintes). |
| `detailed_diagnostics` | `true`  | Exposé via `NllAnalysisResult.detailed_diagnostics()` pour un rendu verbeux ou compact. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Champ                | Défaut          | Ce qu’il contrôle                                   |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | À `false`, les allocations `AllocationKind::Stack` sont exclues de l’analyse (la durée de vie sur pile est structurelle, pas de style tas). |
| `track_temporaries`  | `false`         | Même comportement que `track_stack` pour `AllocationKind::Temporary` (allocations de résultats d’expressions). Les intégrateurs qui doivent les suivre l’activent explicitement. |
| `detect_leaks`       | `true`          | Passe de détection de fuites. À `false`, la liste d’avertissements de fuites est vide quel que soit l’état d’analyse. |
| `min_confidence`     | `0.5`           | Filtre toute classe d’avertissement (double libération, utilisation après libération, fuite) dont `confidence` est inférieur au seuil. |
| `max_blocks`         | `0` (illimité)  | Plafonne le parcours des blocs de CFG dans `extract_allocation_sites`. Compromis : coût d’analyse borné au prix d’une perte potentielle d’allocations dans la queue tronquée. |

### `PoloniusConfig` {#poloniusconfig}

| Champ                  | Défaut  | Ce qu’il contrôle                                      |
|------------------------|---------|--------------------------------------------------------|
| `max_iterations`       | `1000`  | Borne supérieure pour la boucle à point fixe de style Datalog dans `compute_output_facts`. |
| `location_sensitive`   | `true`  | Exposé via `PoloniusAnalysisResult.is_location_sensitive()`. Les constructeurs de diagnostics le consultent lors de l’explication d’un rejet de prêt — à `false`, le message peut suggérer d’activer l’analyse sensible à l’emplacement comme correctif ; à `true`, le rejet est structurel. |
| `check_moves`          | `true`  | Exposé via `PoloniusAnalysisResult.check_moves_enabled()`. Les consommateurs aval qui encapsulent l’analyseur avec l’intégration `MoveTracker` vérifient ce drapeau avant de consulter le traceur — `false` supprime la classe d’erreurs de déplacement de la surface de diagnostic. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Champ                    | Défaut  | Ce qu’il contrôle                                      |
|--------------------------|---------|--------------------------------------------------------|
| `enable_interprocedural` | `true`  | Analyse d’échappement interprocédurale. La désactivation se replie sur des résultats conservateurs par fonction. |
| `max_iterations`         | `100`   | Borne supérieure pour la boucle à point fixe interprocédurale. |

### `AbstractionConfig` (abstraction de prédicats sensible aux chemins) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Champ                  | Défaut  | Ce qu’il contrôle                                      |
|------------------------|---------|--------------------------------------------------------|
| `max_abstraction_level`| `4`     | Plafonne le niveau d’abstraction demandé par `abstract_predicate`. Plus élevé → plus agressif (moins précis). |
| `path_threshold`       | `50`    | `merge_similar_paths` ignore le traitement lorsque le nombre de chemins est inférieur à cette valeur. |
| Porte d’équivalence SMT | `true`  | Active la vérification d’équivalence de prédicats adossée à SMT. À `false`, le fusionneur renvoie la réponse conservatrice « non prouvablement équivalent » sans invoquer la couche SMT (le compteur de statistiques est tout de même incrémenté). |
| `use_subsumption`      | `true`  | Contrôle symétriquement les vérifications de subsomption de prédicats adossées à SMT. Exposé via `subsumption_enabled()`. |
| `use_widening`         | `true`  | Interrupteur principal sur `abstract_level3`. À `false`, le niveau 3 se replie sur le niveau 2 (pas d’élargissement) — préserve la précision au prix d’une convergence plus lente sur les boucles profondément imbriquées. Exposé via `widening_enabled()`. |
| `widening_threshold`   | `3`     | Lorsque l’élargissement est activé : élargit après ce nombre d’itérations sur le même hachage de prédicat. |
| `max_cache_size`       | `10000` | Plafonne les caches d’abstraction / d’équivalence / de subsomption afin de borner la croissance mémoire sur les longues exécutions. |
| `incremental_merging`  | `true`  | Exposé via `incremental_merging_enabled()`. Les énumérateurs externes produisant des listes de chemins le consultent pour décider s’il faut replier les chemins dans le fusionneur au fil de leur production (incrémental) ou accumuler la liste complète puis fusionner en une fois à la fin. |

### `PromotionConfig` {#promotionconfig}

| Champ                  | Défaut  | Ce qu’il contrôle                                      |
|------------------------|---------|--------------------------------------------------------|
| `enable_promotion`     | `true`  | Interrupteur principal. À `false`, chaque référence retombe sur `KeepManagedConservative` quelle que soit l’analyse. |
| `extra_conservative`   | `false` | Ajoute les vérifications de sûreté pour le franchissement async/await et les chemins d’exception au verdict de promotion. `aggressive()` le désactive ; `conservative()` l’active. |
| `allow_heap_promotion` | `false` | À `false` (par défaut), une référence ayant `is_stack_allocated == false` retombe sur `KeepManagedConservative` même lorsque l’analyse de dominance + analyse d’échappement approuvent. C’est le choix par défaut sûr — les promotions enracinées sur le tas nécessitent une analyse de vivacité supplémentaire que l’analyseur n’a pas produite pour cette référence. `PromotionConfig::aggressive()` le passe à `true`. |
| `confidence_threshold` | `0.95`  | Seuil de confiance informatif enregistré dans la configuration de promotion. |

Constructeurs de commodité :

| Constructeur     | Effet |
|------------------|-------|
| `default()`      | Activé avec la valeur par défaut sûre pour le tas (pas de promotion sur tas). |
| `aggressive()`   | Activé, autorise la promotion sur tas, seuil de confiance plus bas (0.80). |
| `conservative()` | Activé avec `extra_conservative` activé et un seuil de confiance strict (0.99). |
| `disabled()`     | Interrupteur principal coupé — chaque référence reste gérée. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Champ                | Défaut          | Ce qu’il contrôle                                     |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | Passe de détection des courses aux données. `false` renvoie une liste vide d’avertissements de course aux données. |
| `detect_deadlocks`   | `true`          | Détection de cycles de verrous. `false` renvoie une liste vide d’avertissements d’interblocage. |
| `check_thread_safety`| `true`          | Balayage de surface Send/Sync. |
| `min_confidence`     | `0.5`           | Filtre tout avertissement dont `confidence` est inférieur au seuil. |
| `max_accesses`       | `0` (illimité)  | Plafonne la liste des accès mémoire de l’analyseur. Une fois le plafond atteint, `extract_accesses` retourne prématurément. |

### `EnhancedContextConfig` (analyse sensible au contexte) {#enhancedcontextconfig-context-sensitive-analysis}

| Champ             | Défaut  | Ce qu’il contrôle                                   |
|-------------------|---------|-----------------------------------------------------|
| `flow_sensitive`  | `false` | Exposé via `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Les analyses aval qui maintiennent un état par flot le consultent pour décider d’installer ou d’ignorer la table d’état de flot. |
| `adaptive_depth`  | `false` | À `true`, `with_config` installe un `AdaptiveDepthPolicy::new(default_depth, max_depth)` afin que l’emplacement dépendant soit actif. Exposé via `adaptive_depth_enabled()`. |
| `compression`     | `false` | À `true`, `with_config` installe un nouveau `ContextCompressor` si aucun n’est défini ; les compresseurs personnalisés préexistants sont préservés. Exposé via `compression_enabled()`. |
| `default_depth`   | `3`     | Profondeur d’analyse par défaut utilisée lorsque `adaptive_depth == false`. Exposé via `default_depth()`. |
| `max_depth`       | `10`    | Borne supérieure stricte sur la profondeur de contexte (vérification de sûreté). Exposé via `max_depth()`. |

Le constructeur de commodité `EnhancedContextConfig::all_enabled()`
bascule les trois booléens à `true` et conserve les profondeurs par
défaut (`3` / `10`). Appeler
`with_config(EnhancedContextConfig::all_enabled())` sur un
`ContextSensitiveAnalyzer::new()` neuf produit la même forme effective
que le constructeur `with_all_enhancements()` — `depth_policy` et le
compresseur sont installés automatiquement.

### `ParallelConfig` (analyse parallèle sensible au contexte) {#parallelconfig-context-sensitive-parallel-analysis}

| Champ            | Défaut               | Ce qu’il contrôle                                      |
|------------------|----------------------|--------------------------------------------------------|
| `threshold`      | `10`                 | `should_parallelize` renvoie `true` uniquement lorsque la taille d’entrée atteint ce seuil. En dessous, `analyze_parallel` s’exécute séquentiellement. |
| `max_threads`    | `0` (défaut rayon)   | Lorsque `> 0`, `analyze_parallel` installe un `rayon::ThreadPool` dédié plafonné à ce nombre de travailleurs pour la durée de l’appel. Les échecs de création du pool se replient sur le pool global. |
| `work_stealing`  | `true`               | Posture documentée. L’ordonnanceur sous-jacent de Rayon fonctionne toujours par vol de travail ; l’accesseur `work_stealing_enabled()` existe pour les diagnostics exposant la posture déclarée. |

### `ValueTrackingConfig` (suivi des valeurs concrètes pour l’affinement de l’échappement) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Champ                          | Défaut  | Ce qu’il contrôle                                  |
|--------------------------------|---------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`  | Écritures de valeurs concrètes dans `propagate_constant`, le chemin rapide constant dans `propagate_binop` et le chemin de fusion vers une constante dans `propagate_phi`. À `false`, aucun état concret n’est enregistré ; le repliement de constantes en aval ne voit rien. |
| `enable_range_analysis`        | `true`  | Branche d’affinement d’intervalles dans `propagate_binop`. À `false`, le calcul d’intervalles est entièrement ignoré. |
| `enable_symbolic_execution`    | `true`  | Écritures de miroirs symboliques dans `propagate_constant`, `propagate_binop` et `propagate_phi`. À `false`, aucun `SymbolicValue` n’est construit. |
| `max_iterations`               | `100`   | Plafond d’itérations de la liste de travail dans `track_concrete_values_with_config`. Borne le coût d’analyse sur les CFG pathologiques ; une fois dépassé, la propagation s’arrête avec les états de blocs déjà enregistrés (résultat partiel au mieux). |

Les trois verrous de domaine sont indépendants — se passer du suivi
des constantes conserve le suivi symbolique et le suivi d’intervalles
actifs (et inversement) afin que les appelants puissent construire un
profil coût / précision précis par analyse. La configuration est passée
lors de la construction d’un `ValuePropagator` ou du pilotage de
l’analyseur d’échappement enrichi ; les deux respectent la même forme
`ValueTrackingConfig` et propagent les verrous uniformément dans leur
liste de travail.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Champ                  | Défaut      | Ce qu’il contrôle                                   |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Nom de fichier source d’étendue utilisé dans le rendu des diagnostics. |
| `include_tier_reasons` | `true`      | Joint en note la raison du Niveau 0 (type d’échappement, état de dominance, etc.). |
| `confidence_threshold` | `0.7`       | Supprime les avertissements dont la confiance est inférieure au seuil. |
| `include_help`         | `true`      | Joint la suggestion canonique de correction. |
| `include_doc_urls`     | `true`      | Joint l’URL `verum-lang.org/errors/<code>`. |

### Tests de câblage (preuve d’effet) {#wire-up-tests-proof-of-effect}

Chaque option listée ci-dessus possède un test unitaire correspondant
dans son module analyseur qui vérifie l’effet documenté du champ :

| Module                 | Tests de câblage                                                 |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (table de vérité à 8 cellules sur les trois booléens) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (table de vérité à 4 cellules sur les deux booléens) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (table de vérité à 16 cellules sur les quatre booléens, dans `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Exécutez l’inventaire localement avec :

```bash
cargo test -p verum_cbgr --lib analysis
```

## Voir aussi {#see-also}

- **[Stdlib → mem](/fr/docs/stdlib/mem)** — API côté utilisateur.
- **[Langage → CBGR](/fr/docs/language/cbgr)** — modèle du programmeur.
- **[Niveaux d’exécution](/fr/docs/architecture/runtime-tiers)** — CBGR entre
  interpréteur et AOT.
