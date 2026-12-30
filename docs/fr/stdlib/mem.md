---
sidebar_position: 4
title: mem
description: "Références générationnelles à capacités (CBGR) — Heap, Shared, allocateur, opérations brutes."
status: partial
status_detail: "La disposition CBGR ThinRef/FatRef, les masques de capacités, les arènes générationnelles, les pointeurs de danger, la récupération par époques et les classes de taille de l’allocateur disposent d’une couverture partielle en interpréteur et en natif à travers core-tests/mem/*."
locale: "fr"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/fr/docs/stdlib/mem"
---

# `core.mem` — Gestion de la mémoire {#core-mem-memory-management}

`core.mem` est la couche de gestion mémoire de l’**Anneau 1 (`platform`)** implémentant CBGR (références générationnelles à capacités), la représentation des références à trois niveaux (`ThinRef`, `FatRef`), l’atténuation des capacités, la récupération par époques et par pointeurs de danger, les arènes générationnelles à pointeur incrémental et la pile d’allocateurs à la Mimalloc (`Segment`, 73 classes de taille, `LocalHeap` local au thread).

- **Chemin d’importation :** `mount core.mem.{...};` (pour les réexportations racine) ou des sous-modules explicites tels que `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` et `core.mem.arena`.
- **Quand utiliser `core.mem` plutôt que `core.base` :** Le code applicatif alloue ordinairement via `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` et les références typées de [`core.base`](/fr/docs/stdlib/base) (dans `core.prelude`). Utilisez `core.mem` pour écrire des allocateurs personnalisés, des arènes à portée limitée, des lecteurs sans verrou protégés par pointeurs de danger, une logique d’atténuation des capacités ou des diagnostics d’exécution.

## Choisir une stratégie d'allocation {#choosing-an-allocation-strategy}

| Besoin | Type / Module | Portée et surcoût |
|---|---|---|
| Valeur unique possédée sur le tas | `Heap<T>` (`core.base` / prélude) | Propriétaire unique, libération déterministe, suivi par CBGR |
| Possession partagée entre tâches | `Shared<T>` / `Weak<T>` (`core.base` / prélude) | Comptage de références atomique + références faibles cassant les cycles |
| Allocations groupées par requête/trame libérées ensemble | `GenerationalArena` (`core.mem.arena`) | Allocation rapide par pointeur incrémental + `reset()` global de l'arène |
| Lectures concurrentes sans verrou avec libération différée | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Récupération sans verrou sûre sans verrous globaux |
| Atténuation des droits lecture/écriture/délégation sur pointeur brut | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Vérifications explicites par masque de bits de capacité |
| Allocation personnalisée par slab / classe de taille | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 classes de taille à la Mimalloc pour les couches internes du runtime |

## Démarrage rapide {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Statut du module {#module-status}

Chaque module source de `core.mem` porte une déclaration `@arch_module(..., lifecycle: Lifecycle.Definition)` en parallèle de sa couverture de conformité dans `core-tests/mem/`. Le tableau ci-dessous consigne le cycle de vie déclaré de chaque sous-module et sa couverture de conformité actuelle au Niveau 0 (`--interp`) et au Niveau 1 (`--aot`).

| Axe | Symboles | Signification |
|---|---|---|
| **Niveau** | `--interp` ✓ / `--aot` ✓ | Les deux niveaux exercent la surface publique du module ; `--interp` est obligatoire, `--aot` suit la parité native. |
| **Couverture de tests** | full / partial / none | « Full » exige des suites unitaires, de propriétés, d’intégration et de régression dans `core-tests/<x>/<y>/`. |

### Statut par module de `core.mem` {#core-mem-per-module-status}

Le tableau reflète le cycle de vie `@arch_module` déclaré dans chaque fichier source ainsi que l’état de couverture des tests dans `core-tests/mem/`.

| Fichier | Cycle de vie | Niveau | Tests | Notes |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/capability/` — bits de capacité, masques et lois d’atténuation |
| `header.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/header/` — disposition sur 32 octets de `AllocationHeader` et accesseurs de génération et d’époque |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/size_class/` — recherche de classe de taille, alignement et dimensionnement de l’en-tête de page |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/thin_ref/` — les allers-retours de champs de constructeur, `.message()` et `.eq()` sont couverts sous l’interpréteur |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/fat_ref/` — disposition sur 32 octets de référence large et accesseurs de métadonnées |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/hazard/` — `hazard_stats()`, `force_reclaim_all()` et `cleanup_thread_hazards()` en direct réussissent sous l’interpréteur |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/epoch/` — la surface de lecture et d’écriture est couverte ; l’avancement d’époque partage la même cellule scalaire et les mêmes opérations atomiques que `current_epoch` et l’auxiliaire de réinitialisation |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/allocator/` — formes statiques et allers-retours `cbgr_alloc` en direct via `Heap<T>` / `Shared<T>` ; `realloc` inter-frontières, allocateur contextuel et balayages AOT complets restent partiels |
| `arena.vr` | Definition | partiel | full | `core-tests/mem/arena/` — constantes, constructeurs de `ArenaConfig` (`default`, `fixed`, `custom`), charges des variantes de `ArenaError` et cycle de vie en direct de la croissance par blocs, de `snapshot`/`restore` et de `reset` |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/segment/` — segments de 32 Mio à la Mimalloc |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/heap/` — chemin rapide local au thread, `Heap.new` en direct, variantes de `HeapError`, champs de `HeapStats`, conversion `From<SegmentError>` et clés d’encodage de pointeurs fondées sur l’entropie du système (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/diagnostics/` — surface d’observation en lecture seule |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/cap_audit/` — événements de transition de capacité |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/cap_audit_ring/` — anneau SPMC sans verrou |
| `mem_raw.vr` (dans `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` et primitives brutes de lecture/écriture — voir `core-tests/intrinsics/` |
| `mod.vr` (racine du module) | Definition | `--interp` ✓ · `--aot` en attente | full | `core-tests/mem/mod/` — types racine du module (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), accesseurs de niveau d’exécution et réexportations globales (dont `init_encoding_keys` et `encoding_keys_are_seeded`) via `mount core.mem.{Name}` |

Les modules passent à `--interp` ✓ · `--aot` ✓ dès que les suites unitaires, de propriétés, d’intégration et de régression réussissent sur les deux niveaux.

### Limites de couverture {#coverage-boundaries}

Un contrôle d’itérateur ciblé donne des résultats identiques entre l’interpréteur et le natif :

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Cela n’établit pas chaque chemin d’adaptateur d’itérateur ou de constructeur. Les
niveaux de référence, `Heap<T>`, l’arène et les surfaces d’époque disposent de suites de
conformité sous l’interpréteur ; la couverture native doit être établie pour l’API spécifique
utilisée. Voir la suite de conformité de chaque module dans `core-tests/mem/` pour connaître son périmètre exact.

## Surface d’API fichier par fichier {#file-by-file-api-surface}

| Fichier | Contenu |
|---|---|
| `allocator.vr` | Protocole `Allocator`, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (métadonnées CBGR de 32 octets), alias `MemValidationError` / `ValidationError`, bits FLAG_* |
| `thin_ref.vr` | `ThinRef<T>` (16 octets), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 octets) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — suivi d’époque et rappels d’invalidation |
| `capability.vr` | `MemCapability` + bits `CAP_*`, assistants d’inclusion/atténuation/délégation/révocation/validation, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — arène linéaire sur octets à croissance par blocs épinglés et invalidation de génération en O(1) |
| `segment.vr` | `Segment` — régions virtuelles de 32 Mio, à la mimalloc |
| `size_class.vr` | Table de classes de taille à 73 tranches (à la Mimalloc) ; `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — allocation locale au thread ; clés d’encodage de pointeurs de liste libre `init_encoding_keys` / `encoding_keys_are_seeded` |
| `diagnostics.vr` | Surface d’observation `MemHeaderView` en lecture seule ; `live_allocations` |
| `cap_audit.vr` | Type d’événement de transition de capacité `CapEvent` |
| `cap_audit_ring.vr` | Tampon circulaire SPMC sans verrou pour `CapEvent` ; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (dans `core.intrinsics.runtime`, pas `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — toutes prennent des adresses |

---

## Références — trois niveaux {#references-three-tiers}

### `ThinRef<T>` — 16 octets {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15 : drapeaux de capacité ; bits 16-31 : époque
};
```

Utilisé pour `&T` lorsque `T: Sized`. `generation` et `epoch_and_caps` sont
fixés à la création de la référence ; la vérification CBGR les compare à l’`AllocationHeader`
de l’allocation lors de la validation. La validation native vérifie l’appartenance
aux allocations actives sous le verrou du compartiment du registre d’allocations
avant de lire la génération non nulle, l’époque et l’intersection des capacités
capturées avec les capacités actuelles, évitant toute faute même après que
l’allocateur a libéré une page système. Le déréférencement vérifié via
`ThinRef<T>.try_deref(&self)` ou `deref_thin` renvoie une garde `affine` à portée
limitée `ThinRefGuard<T>` qui maintient son emplacement de danger publié actif
pendant toutes les lectures jusqu’à sa destruction.

La référence empaquette **les capacités dans les bits faibles, l’époque dans les bits forts** : `pack_epoch_caps`
(`capability.vr`) vaut `((epoch as UInt32) << 16) | (caps as UInt32)`. Lisez-les
avec `unpack_epoch` / `unpack_caps`, ou via les accesseurs `.epoch()` /
`.capabilities()` sur la référence, plutôt que d’effectuer des décalages à la main.

### `FatRef<T>` — 32 octets {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // effacé vers Byte ; le type d’élément reste dans `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15 : capacités ; bits 16-31 : époque
    metadata: Int,            // longueur de tranche, pointeur vtable de dyn-protocole, etc.
    offset_from_base: UInt32, // non nul pour les références intérieures
    reserved: UInt32,         // format de stockage de tranche
};
```

Un instantané de tranche stocke son nombre d’éléments et le décalage en octets depuis l’allocation d’origine. Son format de stockage enregistre l’espacement en mémoire entre les éléments. Zéro désigne des emplacements de valeur de huit octets, 1, 2, 4 et 8 désignent des entiers compacts, et `0x84` et `0x88` désignent des flottants compacts. Les métadonnées d’un objet de protocole contiennent son pointeur de vtable. Les opérations sur les tranches acceptent `FatRef<[T]>`.

Pour une allocation CBGR active, le constructeur non sûr `fat_ref_from_heap` lit la génération, l’époque et les droits actuels dans l’en-tête d’allocation. Fournissez le nombre d’éléments initialisés, les droits demandés et le format de stockage réel. `slice_view` et `split_at` préservent cette identité et calculent les décalages en octets, y compris pour des tranches imbriquées.

Passez le tampon sous-jacent typé d’origine lors de l’accès à un élément. `read_element` copie une valeur dont le type implémente `Copy`. Les deux visiteurs reçoivent une tranche à un seul élément, partagée pour `with_element` et exclusive pour `with_element_mut`. Dans cet exemple, l’écriture atteint l’indice 3 du tampon sous-jacent d’origine.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

La révocation emprunte également le tampon sous-jacent d’origine. Avec le droit de révocation, `snapshot.revoke(backing)` invalide chaque copie et sous-tranche de cette génération. Une révocation répétée renvoie une erreur.

Le support physique présente la disposition indiquée ci-dessus. Une requête bytecode telle que `FatRef<[Int]>.size` requiert des preuves de disposition cible pour cette représentation C. Une image dépourvue de cette preuve signale `unresolved declared type layout`.

### `AllocationHeader` — 32 octets, aligné sur le cache {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // décalage  0 — octets utiles, hors en-tête
    alignment:      UInt16,   // décalage  4 — alignement demandé (validé <= 4096)
    base_offset:    UInt16,   // décalage  6 — adresse de l’en-tête - base malloc
    generation:     UInt32,   // décalage  8 — atomique ; incrémenté à la libération (HOT)
    epoch_and_caps: UInt32,   // décalage 12 — atomique ; époque faible, capacités fortes
    type_id:        UInt32,   // décalage 16
    flags:          UInt32,   // décalage 20
    ref_count:      UInt32,   // décalage 24 — atomique ; une allocation commence à 1
    total:          UInt32,   // décalage 28 — marge avant + en-tête + charge utile
};
```

Exactement 32 octets, aligné sur 32 octets, et l’ordre des champs EST l’ordre des octets —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) et `_CAPABILITIES_OFFSET` (14) indexent
directement le champ `epoch_and_caps` de l’en-tête sur une cible petit-boutiste.
Cette représentation d’en-tête d’allocation diffère de l’instantané de référence.
Lisez les champs d’en-tête via `load_epoch()` et `load_capabilities()` ; les
auxiliaires d’empaquetage/dépaquetage des références ne s’appliquent qu’aux instantanés ThinRef et FatRef.

Placé en tête de toute allocation suivie par CBGR. L’en-tête réside dans la
même ligne de cache que l’objet (ou à côté), de sorte que le contrôle CBGR est
typiquement un succès chaud en L1.

### Validation des références {#reference-validation}

Un accès sûr exige que les métadonnées d’allocation restent en vie tout au long de la validation
et de l’accès mémoire qui suit. Pour une allocation active, le contrôle compare
la génération non nulle et l’époque de la référence avec l’en-tête d’allocation, puis
intersecte les capacités de la référence avec les capacités actuelles du propriétaire.
La lecture requiert Read ; la mutation requiert également Write. Une capacité révoquée
ne peut pas être récupérée en créant une référence de champ à partir d’un instantané antérieur.

En AOT natif de niveau 1, la validation CBGR (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) et la
révocation (`verum_cbgr_invalidate`) vérifient l'appartenance aux allocations
actives sous le verrou du compartiment du registre d'allocations avant de lire
les champs de génération, d'époque ou de capacités. Vérifier l'appartenance
sous verrou prévient les fautes sur les allocations non mappées ou libérées
(y compris les grandes pages rendues au système) et élimine les courses TOCTOU
de retrait concurrent sans masquage de signaux ni lectures d'en-tête non
contrôlées après validation. L'interpréteur vérifie de même son registre
d'allocations avant de lire les en-têtes d'allocation passerelle.

La conception du runtime vise un contrôle CBGR inférieur à 15 ns. Il s’agit d’un budget
de performance, et non d’une garantie pour chaque backend ni d’une preuve de sûreté mémoire.

---

## `Heap<T>` — allocation possédée unique {#heap-unique-owned-allocation}

`Heap<T>` et `Shared<T>` sont déclarés dans `core.base.memory`, et non dans
`core.mem` — importez-les depuis `core.base` (`mount core.base.{Heap, Shared};`).
Ils sont documentés ici parce que leur disposition correspond au triplet CBGR
(`ptr`, `generation`, `epoch`) et que chaque opération effectuée sur eux passe par
l’allocateur de `core.mem`.

```verum
Heap.new(value) -> Heap<T>                      // panique en cas de manque de mémoire (OOM)
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Possession {#ownership}

`Heap<T>` possède un propriétaire affine. Un argument passé par valeur transfère ce propriétaire.
Emprunter avec `&Heap<T>` ou `&mut Heap<T>` laisse la possession à l’appelant.
Une liaison inférée telle que `let item = Heap.new(value)` porte le même
contrat de possession qu’une liaison explicitement typée.

`into_raw` transfère l’allocation à l’appelant. Pour la récupérer, passez ce
même pointeur exactement une fois à `Heap.from_raw` avec son type d’élément d’origine.

Un tas peut posséder une fonction ou une fermeture. Sa signature stockée inclut les
types de paramètres et de retour, les contextes requis et si la fonction peut
suspendre. Une opération qui attend une signature différente échoue avant que le
rappel stocké ne soit libéré. Une fermeture maintient ses valeurs capturées en vie jusqu’à
ce que son dernier propriétaire la libère.

Une `List<Heap<T>>` possède chaque allocation insérée en elle. Passer une valeur
tas nommée à `push` transfère la responsabilité de libérer cette allocation,
y compris lorsque la fonction soumettant la valeur retourne avant que la liste ne soit lue.

### Introspection {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // fuit ; renvoie une réf mut à durée de vie statique
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // l’époque de l’en-tête, pas celle de la référence
```

### Implémentations {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (si `T: Clone`),
`Debug`, `Display` (tous deux si `T` l’implémente), `Eq`, `Ord`, `Hash`,
`Default` (si `T: Default`).

L’implémentation déclarée de `Heap<T>.clone()` alloue un nouveau `Heap`
contenant le résultat de `T.clone()`. La nouvelle allocation ne rend pas
ce résultat récursivement indépendant : les références imbriquées et les descripteurs `Shared`
conservent le partage spécifié par leurs propres contrats de clonage.
Voir [profondeur de copie](/fr/docs/language/memory-model#copy-depth) ; `T: Clone` seul
ne promet ni un instantané profondément isolé ni une prise en charge dans chaque backend.

L’interpréteur rejette un appel explicite à `Heap.clone()` sur son allocation
CBGR native avec un diagnostic de disposition de support ; les allocations CBGR
natives ne prennent pas en charge `Heap.clone()` dans l’interpréteur.
[Vérifications de support de l’interpréteur](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — comptage de références atomique {#shared-atomically-ref-counted}

Chaque appel réussi à `Shared.new(value)` crée une allocation distincte.
Cloner un descripteur ajoute un propriétaire fort de la même allocation. Si `s` commence comme
l’unique propriétaire, `s.ptr_eq(&copy)` renvoie `true` pour `let copy = s.clone();`.
Le compteur fort passe de un à deux et revient à un lorsque `copy` sort de la portée.

Un module qui déclare son propre `Shared<T>` peut importer le type standard avec
`mount core.base.memory.Shared as SharedAllocation;`. Dans ce module,
`SharedAllocation.new(37)` appelle le constructeur standard et `Shared.new(36)`
appelle le constructeur déclaré localement.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // incrémente le compteur de références
s.downgrade() -> Weak<T>            // n’incrémente pas le compteur fort
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1 ; ne dit RIEN sur weak
s.get_mut() -> Maybe<&mut T>        // Some quand strong == 1 ET weak == 0
s.make_unique() -> &mut T           // copie sur écriture ; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok quand unique
s.ptr_eq(&other) -> Bool            // même allocation, pas même valeur
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

Les deux conditions diffèrent : après un seul appel à `downgrade()`,
`is_unique()` reste `true` (le compteur fort vaut toujours 1) tandis que
`get_mut()` renvoie `Maybe.None` parce qu’un observateur faible existe.

`Weak<T>` porte le même triplet et ne maintient pas la valeur en vie :

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some tant que la cible est active
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Copier un descripteur faible incrémente `weak_count()` d’une unité. Libérer cette copie
libère un observateur. L’allocation reste disponible pour d’autres observateurs
après la libération du dernier propriétaire fort, et `upgrade()` renvoie alors `Maybe.None`.

---

## Protocole `Allocator` {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Deux aspects de cette signature sont structurels :

* le protocole prend **`size` et `align` séparément**, et non un `Layout` —
  `Layout` est un type utilitaire utilisé par le code des conteneurs, et ne fait pas partie de ce
  protocole ;
* `alloc` renvoie un **triplet** `(ptr, generation, epoch)`, et non un
  simple pointeur nu. Ce sont les composantes pointeur, génération et époque
  nécessaires pour construire un `ThinRef` validé directement à partir de la
  réponse de l’allocateur plutôt que de relire l’en-tête.

`GlobalAllocator` est l’implémentation par défaut ; il délègue à
`cbgr_alloc` et aux fonctions associées ci-dessous.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // octets
    public align_: Int,   // octets (puissance de 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // panique si entrée invalide
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // faillible
    fn from_size(size: Int) -> Layout                       // alignement naturel
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // disposition de [T; N]
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // disposition séquentielle
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` panique si l’alignement est invalide (non positif ou
n’étant pas une puissance de 2) ou si la taille est négative — utilisez `try_from_size_align` à toute
frontière de confiance (FFI, entrée désérialisée).

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // lisible par un humain
```

Implémente `Display` (délègue via `.message()`), `Debug` et `Eq`
(par variante ; les variantes portant une charge utile comparent leurs charges utiles).

### Allocateur par défaut — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

La libération et le redimensionnement bruts nécessitent une portée `unsafe`. L’appelant possède
exclusivement le bloc actif, fournit sa taille d’origine lors du redimensionnement et met fin à toute
utilisation de l’ancienne adresse en cas de succès. Un redimensionnement échoué laisse l’allocation
d’origine disponible. `cbgr_dealloc` lit la taille dans l’en-tête d’allocation.

### Allocateur à portée de contexte {#context-scoped-allocator}

Une fonction déclare `using [AllocationContext]` pour utiliser l’allocateur d’un appelant. Liez l’instance avec `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. Une portée imbriquée peut fournir sa propre instance. Quitter cette portée restaure le fournisseur englobant.

`alloc`, `alloc_zeroed` et `realloc` renvoient un pointeur brut accessible en écriture, la génération d’allocation et l’époque. Repassez le pointeur au même allocateur. Pour un `MemStackAllocator`, `reset()` rend les octets réservés disponibles pour réutilisation et `shutdown()` libère le bloc sous-jacent. Terminez d’utiliser tous les pointeurs en cours auparavant. L’arène n’a qu’un seul propriétaire. La détruire libère le bloc sous-jacent.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Les écritures brutes à largeur fixe (`store_byte`, `store_i32`, `store_i64` et `*ptr = value` brut) suivent nativement les droits d’écriture des emplacements locaux aussi bien au niveau 1 AOT qu’au niveau 0, en refusant les écritures via des pointeurs dérivés d’emprunts en lecture seule tout en préservant les droits d’écriture des allocations retenues lors d’un `retain_copy`.

### Statistiques du tas de slabs {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` crée un tas explicite (aux côtés de
`TieredAllocator`, `SimpleAllocator` et `MemStackAllocator`). Son instantané
`stats() -> AllocStats` compte les allocations réussies, les désallocations,
les mappages directs de grande taille, les octets demandés cumulés et les pages
de slabs actuellement mappées. La fonction à l’échelle du processus `mapped_slab_pages()` compte les mappages de slabs à travers ces tas. Une page vide peut rester mappée pour réutilisation. Appelez `release_empty_pages()` sur le propriétaire pour collecter les emplacements rendus et démappers les pages vides. Le résultat réussi indique le nombre de pages libérées.

Pour un bloc actif obtenu directement via `cbgr_alloc` ou `cbgr_realloc`, la fonction non sûre `get_header_from_ptr` lit son en-tête CBGR en ligne.

---

## Alignement {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

Il n’existe pas de `is_aligned(value, align)` — testez-le sous la forme
`align_down(value, align) == value`. Les prédicats au niveau pointeur vivent dans
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Pointeurs de garde (hazard pointers) {#hazard-pointers}

Un lecteur appelle `acquire_hazard(ptr)`, revérifie la source partagée qui a fourni le pointeur et maintient le `HazardGuard` renvoyé en vie pendant toute la durée de l’accès. Chaque thread peut détenir huit gardes. Libérer un garde remet son emplacement à disposition pour une réutilisation immédiate, dans n’importe quel ordre. La méthode consommatrice `guard.release()` met fin explicitement à la protection, et `guard.release_in_place()` efface la publication de manière idempotente (utilisée par les destructeurs d’enveloppes tels que `ThinRefGuard<T>`).

Le thread propriétaire retire l’allocation de la publication partagée avant d’appeler `unsafe { retire_hazard(ptr, size); }` exactement une fois. Passez un bloc obtenu depuis `core.mem.allocator.cbgr_alloc` ou l’intrinsèque bas niveau `core.intrinsics.runtime.cbgr.cbgr_allocate` ainsi que sa taille positive d’origine. Un balayage libère le stockage CBGR sous-jacent après la libération du dernier garde protégeant l’adresse. `force_reclaim_all()` balaie les retraits en attente de tous les threads. `cleanup_thread_hazards()` libère l’enregistrement du thread appelant. Les gardes qui restent actifs continuent de protéger leurs allocations.

Le déréférencement vérifié via `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` ou `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` renvoie une garde `affine` à portée limitée `ThinRefGuard<T>` (implémentant `Deref<Target = T>`, `as_ref`, `as_ptr`, `release` et `Drop`). Après avoir rejeté les pointeurs nuls et l’absence de capacité de lecture, `try_deref` publie un pointeur de danger avec ordonnancement `SeqCst` avant d’exécuter la validation complète de génération et d’époque sur tous les niveaux d’exécution y compris AOT (sans contournement limité au test de nullité), et conserve l’emplacement de danger publié dans `ThinRefGuard<T>` pendant toutes les lectures jusqu’à la destruction de la garde. Les emprunts dérivés via `*guard` ou `guard.as_ref()` sont statiquement liés à la portée de la garde (`E312` rejette les emprunts qui s’échappent). `Heap<T>.drop` et `cbgr_dealloc` coordonnent le retrait via `core.mem.hazard` : la génération est révoquée immédiatement tandis que la destruction de la charge utile et la désallocation physique sont différées jusqu’à la libération de toutes les gardes de danger actives, avec récupération déterministe lors de la destruction de la dernière garde protectrice.

### Domaine de danger, garde et API de retrait CBGR {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` et `force_reclaim_all` sont réexportés dans `core.mem`. Importez `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` et les constantes de réglage directement depuis `core.mem.hazard`.

```verum
// Descripteur du domaine de danger à l’échelle du processus (à importer depuis core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // fetch-add AcqRel ; renvoie l’époque précédente
    public fn current_epoch(&self) -> Int;   // chargement Acquire
}

// Vérification rapide : vrai dès qu’un thread a publié un pointeur de danger
public fn hazard_domain_active() -> Bool;

// Garde affine de publication à emplacement unique
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempotent ; déclenche une récupération si des retraits sont en attente
}

// Acquisition, retrait, récupération et nettoyage de thread
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Fonction | Comportement |
|---|---|
| `retire_hazard(ptr, size)` | Invalide la génération CBGR et met `ptr` (issu de `cbgr_alloc` ou `core.intrinsics.runtime.cbgr.cbgr_allocate`) en file d’attente pour un `cbgr_deallocate` différé ; déclenche `force_reclaim_all()` une fois `RETIRED_THRESHOLD` atteint. Panique si `ptr` est nul ou `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Utilisé par `cbgr_dealloc`. Passe directement à `cbgr_deallocate` lorsqu’aucun domaine de danger n’est actif ; sinon révoque la génération (`SeqCst`) et libère immédiatement si non protégé, ou met en file d’attente si un `HazardGuard` actif protège `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Utilisé par `Heap<T>.drop`. Révoque d’abord la génération (`SeqCst`), puis exécute `drop_fn(ptr)` et `cbgr_deallocate` immédiatement si non protégé, ou diffère la destruction de la charge utile et la désallocation jusqu’à la libération du dernier garde protecteur. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Incrémente ou lit atomiquement le compteur d’époque du domaine de danger (`AcqRel` / `Acquire`). |

### Observabilité — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // adresses protégées non nulles distinctes sur tous les threads
    retired_count:   Int,    // retraits en attente sur tous les threads
    thread_count:    Int,    // threads enregistrés
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Constantes {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // nombre d’emplacements par thread
const RETIRED_THRESHOLD:          Int = 64;     // amortit le coût du balayage
const MAX_THREADS:                Int = 256;    // plafond global
```

---

## Gestionnaire d’époques {#epoch-manager}

Un unique gestionnaire global, accessible via la variable statique `GLOBAL_EPOCH` plutôt
que via un constructeur `global()` :

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Enveloppes au niveau du module sur la même variable statique — à privilégier.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Les compteurs d’époque globale et de bouclage sont lus depuis le même gestionnaire qui enregistre les changements de génération. Un avancement met à jour les compteurs avant d’invoquer les rappels enregistrés. Le gestionnaire capture sa liste de rappels sous verrou et libère le verrou avant d’invoquer les rappels. Supprimer un rappel l’empêche de rejoindre les instantanés suivants.

`MemHeaderView.from_header(&header)` capture les drapeaux d’allocation au moment où l’instantané est créé. Appeler `flags()` sur cet instantané renvoie la valeur capturée après des modifications ultérieures de l’en-tête.

La concordance d’époque constitue une partie distincte de la validation d’instantané. L’allocateur
passerelle de l’interpréteur et l’allocateur CBGR natif utilisent un émetteur de génération borné :
l’allocation refuse l’épuisement au lieu de boucler, et le retrait d’une allocation
remet sa génération à zéro. Une demande explicite de génération utilise le même
émetteur et déclenche une erreur à l’exécution en cas d’épuisement ; elle ne révoque pas les
allocations existantes. Ces règles ne rendent pas sûrs les accès à des métadonnées libérées.

Pour le gestionnaire d’époques de la bibliothèque standard :

* le compteur est un **`UInt64`**, mais seuls ses 16 bits faibles atteignent une
  référence — c’est la moitié `EPOCH_MAX: UInt16 = 0xFFFF` de
  `epoch_and_caps` ;
* il avance lorsque quelque chose appelle `increment_epoch()`, et non selon un temporisateur.
  `DEFAULT_SYNC_INTERVAL = 1000` est un nombre de **vérifications** entre
  rechargements dans le cache par thread `EpochCache`, et non des millisecondes.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Contrôles d’époque déterministes réservés aux tests
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Capacités {#capabilities}

`core.mem.capability` (réexporté intégralement dans `core.mem`) définit le treillis monotone des capacités portées dans les 16 bits faibles de chaque `ThinRef` et `FatRef`. Les capacités ne peuvent être qu’atténuées (restreintes) — une fois retiré, un droit ne peut être restauré sans créer une nouvelle référence à partir d’un propriétaire disposant de privilèges supérieurs.

```verum
// Les drapeaux binaires bruts, un par capacité.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // les bits 8..15 ne sont pas assignés

// Combinaisons nommées, définies à partir des bits ci-dessus.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Enveloppe sûre au niveau du typage sur les huit bits de capacité mémoire.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Assistants de capacité (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Toutes les fonctions auxiliaires ci-dessous sont réexportées depuis `core.mem` :

| Catégorie | Fonction | Sémantique |
|---|---|---|
| **Inclusion** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true` lorsque `(flags & cap) != 0`. |
| **Inclusion** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true` lorsque chaque bit de `required` est présent dans `flags`. |
| **Atténuation** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Ne conserve que les bits dans `flags & mask` (restriction monotone). |
| **Atténuation** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Efface les bits spécifiés (`flags & !to_remove`). |
| **Prédicats** | `can_delegate(flags: UInt16) -> Bool` | Teste `CAP_DELEGATE`. |
| **Prédicats** | `can_revoke(flags: UInt16) -> Bool` | Teste `CAP_REVOKE`. |
| **Prédicats** | `is_borrowed(flags: UInt16) -> Bool` | Teste `CAP_BORROWED`. |
| **Prédicats** | `can_mutate(flags: UInt16) -> Bool` | Requiert **à la fois** `CAP_MUTABLE` et `CAP_WRITE`. |
| **Prédicats** | `can_execute(flags: UInt16) -> Bool` | Teste `CAP_EXECUTE`. |
| **Délégation** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Renvoie `Maybe.Some(requested)` ssi `can_delegate(parent_caps)` et `has_all_capabilities(parent_caps, requested)` ; sinon `Maybe.None`. |
| **Révocation** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Renvoie `Maybe.Some(caps & !to_revoke)` ssi `can_revoke(caps)` ; sinon `Maybe.None`. |
| **Préréglages** | `owned_capabilities() -> UInt16` | Renvoie `CAP_OWNED`. |
| **Préréglages** | `shared_borrow_capabilities() -> UInt16` | Renvoie `CAP_BORROW_SHARED`. |
| **Préréglages** | `mutable_borrow_capabilities() -> UInt16` | Renvoie `CAP_BORROW_MUT`. |
| **Validation** | `validate_read(flags: UInt16) -> Bool` | Requiert `CAP_READ`. |
| **Validation** | `validate_write(flags: UInt16) -> Bool` | Requiert à la fois `CAP_WRITE` et `CAP_MUTABLE`. |
| **Validation** | `validate_execute(flags: UInt16) -> Bool` | Requiert `CAP_EXECUTE`. |
| **Empaquetage** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Empaquette l’époque dans les bits 16..31 et les capacités dans les bits 0..15. |
| **Empaquetage** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Extrait l’époque sur les 16 bits forts d’un mot de référence. |
| **Empaquetage** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Extrait les capacités sur les 16 bits faibles d’un mot de référence. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // pas de CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Encastrées dans les **16 bits faibles** du champ `epoch_and_caps` des
références — `unpack_caps` vaut `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` se compile en une référence n’ayant que `CAP_READ`
activé ; les tentatives d’appeler une méthode d’écriture se heurtent à une vérification à la compilation par rapport à
l’ensemble de capacités requis par la méthode.

---

## `GenerationalArena` {#generationalarena}

Une **arène séquentielle (bump arena) sur des octets**, et non une slotmap : elle n’est pas
générique, elle renvoie des adresses brutes (`Int`) plutôt que des descripteurs typés, et il
n’existe ni `ArenaHandle`, ni `insert`, `get` ou `remove`. Rien n’est libéré individuellement —
`reset()` libère les blocs retirés, réutilise le tampon actif et incrémente un unique compteur
de génération partagé afin d’invalider d’un seul coup toutes les références en cours pointant
dans l’arène.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // adresse ; 0 en cas d’échec
a.alloc_aligned(size: Int, alignment: Int) -> Int // pas de croissance automatique sur ce chemin
a.reset()                     // libère les blocs retirés, réutilise le tampon actif, incrémente la génération
a.destroy()                   // libère tous les blocs et marque l’arène comme détruite

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Enregistrer et restaurer une position de pointeur à travers les blocs au sein d’une même génération.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false si périmé ou si reset() est intervenu
```

### Croissance par blocs épinglés {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` crée une arène de taille fixe via
`ArenaConfig.fixed(capacity)`. Lorsqu’elle est construite avec une `ArenaConfig` extensible
(telle que `ArenaConfig.default()` ou `ArenaConfig.custom(initial, max, growth)`), `alloc(size)`
utilise la **croissance par blocs épinglés** (*chunked pinning growth*) : lorsque le bloc actif
ne peut pas satisfaire une requête, l’arène alloue un nouveau bloc mis à zéro et épingle le bloc
précédent sur place au lieu de déplacer ou de libérer la mémoire antérieure. Les pointeurs bruts
existants et les descripteurs internes `ArenaRegion` restent donc valides à leurs adresses
exactes jusqu’à ce qu’ils soient rembobinés via `restore()`, invalidés via `reset()` ou libérés
via `destroy()`.

- `alloc(size)` grandit jusqu’à `config.max_capacity` sur l’ensemble des blocs vivants ; fixer
  `max_capacity == 0` dans `ArenaConfig.custom` sélectionne une **croissance non bornée**
  (limitée uniquement par l’allocation du système d’exploitation et les bornes entières).
- `alloc_aligned(size, alignment)` ne déclenche **pas** de croissance automatique — elle renvoie
  `0` lorsque l’allocation alignée dépasse la capacité du bloc actif (ou lorsque `alignment` est
  non positif ou n’est pas une puissance de deux). Dimensionnez à l’avance la capacité initiale
  lorsque les allocations nécessitent un alignement supérieur à `ARENA_ALIGNMENT`.
- `used()` et `capacity()` indiquent les totaux sur **tous les blocs vivants** (bloc actif plus
  blocs retirés épinglés).
- `remaining()` indique les octets restants du **bloc actif** avant croissance
  (`active_capacity - active_used`).
- `contains_ptr(ptr)` vérifie l’appartenance d’adresse à la fois dans le bloc actif et dans
  tous les blocs retirés épinglés (contrôle d’adresse uniquement ; ne valide pas la génération).

### Instantanés, réinitialisation et libération {#snapshots-reset-and-teardown}

`snapshot()` capture la position de l’arène à travers les blocs (octets totaux utilisés, indice
du bloc actif, décalage dans le bloc actif, compteur d’allocations, génération et révision de
rembobinage). `restore(snap)` rembobine à travers les frontières de blocs si l’arène a grandi
après l’instantané : elle libère le bloc actif ainsi que tous les blocs retirés plus récents,
rétablit le bloc de l’instantané comme bloc actif et ramène en arrière son pointeur linéaire et
son `alloc_count`. `restore` renvoie `false` si l’instantané est périmé (arène différente,
`reset()` ou `destroy()` intervenu entre-temps, ou instantané issu d’une branche de rembobinage
abandonnée).

`restore` rembobine **sans** incrémenter la génération, de sorte que les références brutes vers
la plage annulée deviennent invalides par leur adresse (et les blocs libérés sont démappés) sans
échouer au contrôle de génération CBGR ; les descripteurs internes `ArenaRegion` enregistrent en
outre les révisions de rembobinage afin que les allocations abandonnées ne soient jamais
réactivées. `reset()` est l’opération qui fait avancer la génération pour que CBGR détecte les
références périmées : elle libère tous les blocs retirés, remet à zéro la comptabilité des blocs
retirés, réinitialise le pointeur linéaire du tampon actif et `alloc_count` à `0` tout en
conservant le tampon actif mappé pour réutilisation, et incrémente `generation` ainsi que
`reset_count`.

`GenerationalArena` n’a pas d’implémentation de `Drop` : appelez `destroy()` explicitement pour
libérer à la fois les blocs retirés et le tampon actif et marquer l’arène comme détruite
(`is_destroyed() == true`).

`GenerationalArena` n’implémente **pas** `Allocator` — pour installer un allocateur linéaire
sur une portée, utilisez `MemStackAllocator` (voir
[l’allocateur à portée de contexte](#context-scoped-allocator)).

Les arènes sont le choix idiomatique pour :
- les arbres AST (durées de vie de l’analyseur syntaxique)
- les objets de moteur de jeu (portée d’une image)
- les données à portée de requête (tâches de serveur web)

### Configuration — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // octets
    max_capacity:     Int,    // octets ; 0 = croissance non bornée
    growth_factor:    Int,    // pourcentage ; 200 = double à la croissance
};
```

| Constructeur | Initial / max / croissance |
|---|---|
| `ArenaConfig.default()` | 64 Kio / 256 Mio / 200 % (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100 % (sans croissance) |
| `ArenaConfig.custom(initial, max, growth)` | octets explicites ; `max == 0` autorise une croissance non bornée |

### Erreurs — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // formateur lisible par un humain
```

Implémente `Display` (délègue via `.message()`), `Debug` (affiche la
variante et les accolades de charge utile), `PartialEq` et `Eq`.

### Constantes {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 Kio
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 Mio
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200 % = double
const ARENA_ALIGNMENT:        Int = 8;            // mot 64 bits
const ARENA_GEN_INITIAL:      Int = 1;            // correspond à GEN_INITIAL de CBGR
```

---

## Allocateur de segments (interne) {#segment-allocator-internal}

```verum
// Constantes de partitionnement
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 Mio
const SLICE_SIZE:             Int = 64 * 1024;          // 64 Kio
const SLICES_PER_SEGMENT:     Int = 512;                // 32 Mio ÷ 64 Kio
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 Kio
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Octets d’état de tranche
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Sortes de segments
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // aux côtés de SliceInfo par tranche
```

Les allocations sont regroupées en `BIN_COUNT` (73) classes de taille espacées
à des intervalles d’environ 12,5 % (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`,
`QUEUE_COUNT`, `SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats`, ainsi que les fonctions
auxiliaires `size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin` et
`fragmentation_percent` dans `size_class.vr`). Les petits objets proviennent de
segments locaux au thread via `segment_alloc` ; les allocations moyennes /
grandes sont comptabilisées séparément.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Cycle de vie
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Clés d’encodage de pointeurs de liste libre (réexportées depuis `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Allocation (Niveau 0 : via CBGR `cbgr_alloc` plutôt que directement)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Observabilité
get_heap_stats() -> HeapStats
```

`heap_alloc` renvoie `(ptr, generation, epoch)`. Pour une allocation dans un slab, la génération est la génération de base de la page augmentée de son compteur d’emplacements. Une allocation géante dédiée extrait les deux valeurs depuis l’en-tête de segment. Passez la génération et l’époque enregistrées à `heap_free_validated`. Chaque opération sur le tas emprunte le tas du thread courant pendant la durée de l’appel. Un appelant qui prend une référence mutable avec `get_heap` doit la libérer avant la prochaine opération sur le tas ou l’arrêt. La première allocation obtient l’identifiant du thread courant auprès du système d’exploitation. Un identifiant indisponible produit `ThreadIdUnavailable`. La lecture des statistiques laisse intact un tas non initialisé.

`init_encoding_keys()` ensemence la clé d’encodage des pointeurs du tas du processus (`ENCODE_KEY`) à partir de la source d’entropie du système d’exploitation via `core.sys.common.random_bytes`, avec au plus 2 tentatives bornées pour obtenir une clé non nulle et installation par comparaison-et-échange atomique (`AcqRel`/`Acquire`). L’appel est idempotent et chaque page slab initialisée possède sa propre clé choisie, de sorte que réessayer la source d’entropie ne peut pas invalider des liens existants de liste libre. `encoding_keys_are_seeded() -> Bool` est un prédicat d’état sur 1 bit indiquant si la clé d’encodage des pointeurs du tas du processus a été ensemencée, sans divulguer aucun bit de clé. Les deux fonctions sont réexportées depuis `core.mem`.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // chaque champ à zéro — initialiseur d’amorçage
```

### Erreurs — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | lisible par un humain |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | implémentation `From` |

Implémente `Display` (délègue via `.message()`), `Debug` et `Eq`
(par variante ; les variantes portant une charge utile comparent leurs charges utiles).

### Constantes {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (chemin rapide sans verrou)
const PAGE_HEADER_SIZE:          Int    = 128;   // déclaré dans size_class.vr,
                                                 // où blocks_per_page l’utilise

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Chaque thread possède son tas. Une libération inter-threads ajoute le bloc rendu à la liste atomique de sa page propriétaire.

Chaque page de slab réserve 128 octets (`PAGE_HEADER_SIZE`) pour son
`HeapPageHeader`. Son stockage contigu de blocs est suivi d’un octet de
génération par bloc. `blocks_per_page(bin)` tient compte des deux régions. Une
page de 64 Kio contient 7 267 blocs de huit octets.

`PageQueue.peek()` renvoie l’adresse mappée de la page de tête. Les méthodes non sûres `push_front`, `push_back` et `remove` exigent une file possédée exclusivement. Une page chaînée doit rester mappée à la même adresse jusqu’à son retrait. Retirer une page qui appartient à une autre file renvoie `false` et préserve les deux files.

---

## Types d’erreur CBGR {#cbgr-error-types}

La surface de validation des références renvoie deux types d’erreur : le type enregistrement `UseAfterFreeError` et le type somme à 4 variantes `RevocationError`.

### `UseAfterFreeError` — type enregistrement {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` renvoie la génération et l’époque stockées dans la référence.
`actual_snapshot()` renvoie `Maybe.Some((generation, epoch))` lorsque le contrôle
a observé les deux valeurs. Une référence nulle, un refus de capacité, une incompatibilité de propriétaire
ou un contrôle d’allocation n’ayant renvoyé qu’un booléen porte `Maybe.None`.
`type_name()` identifie le type de valeur. `message()` décrit le refus.
Implémente `Display`, `Debug`, `PartialEq` et `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Utilisez `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
lorsque les deux valeurs observées sont disponibles. `null_pointer(type_name)` et
`capability_violation(capability, type_name)` construisent les diagnostics
correspondants. `Display` et `Debug` incluent le message.

### `RevocationError` — somme à 4 variantes {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Implémente `Display`, `Debug`, `PartialEq` et `Eq`.

---

## Anneau d’audit des capacités {#capability-audit-ring}

Le système CBGR enregistre chaque transition d’état de capacité sous forme de
`CapEvent` et l’inscrit dans un anneau sans verrou à producteur unique / consommateurs
multiples (`cap_audit_ring.vr`). Les observateurs — gestionnaires de panique post-mortem,
moniteurs d’exécution et interfaces de débogage — lisent les événements récents
via `recent(n)`.

### `CapEventKind` — étiquette à 6 variantes {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // capacité révoquée (par ex., écriture→lecture)
    | Attenuate      // capacité restreinte (sous-ensemble conservé)
    | RefIncr        // incrément du compteur de références
    | RefDecr        // décrément du compteur de références
    | GenBump        // champ de génération incrémenté (chemin de libération)
    | EpochAdvance   // incrément d’époque pour sûreté contre le débordement circulaire
    ;
```

### `CapEvent` — enregistrement à 8 champs {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // assigné par l’anneau à la validation ; 0 = non validé
    ptr_id:              UInt64,    // adresse utilisateur CBGR, comme identifiant stable
    generation_before:   UInt32,
    generation_after:    UInt32,    // égal lorsque l’événement ne l’incrémente pas
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // égal lorsque l’événement ne modifie pas les capacités
    timestamp_ns:        UInt64,    // horloge monotone ; 0 si non pris en charge
};
```

Le dernier champ est un **horodatage**, et non une époque — l’anneau enregistre le moment où une
transition a eu lieu, et l’époque ne fait pas partie de l’événement.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | renvoie seq=0 |
| `event.bumped_generation() -> Bool` | vrai pour Revoke + GenBump |


`bumped_generation()` est **piloté par la sorte d’événement**, et non par la différence : il renvoie
`true` ssi la sorte vaut `Revoke` ou `GenBump`, indépendamment du fait que
les valeurs de génération avant/après diffèrent ou non. Cette sémantique fondée sur l’intention
correspond au contrat du commentaire de documentation et est figée dans la suite
d’audit.

### API de l’anneau {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // puissance de 2 pour modulo efficace

is_enabled() -> Bool
enable()                                         // idempotent
disable()
count() -> UInt64                                // dernière séquence réservée depuis réinitialisation
recent(n: Int) -> List<CapEvent>                 // borné par min(n, remplissage de l’anneau)

// Chaque écrivain ne prend que les champs que sa propre sorte peut modifier, et chacun
// renvoie la séquence de validation (0 lorsque l’anneau est désactivé).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // global ; ptr_id = 0

commit(event: CapEvent) -> UInt64                // queue partagée des écrivains
```

`count()` renvoie la dernière séquence réservée. Un écrivain peut encore être en train de publier cet événement lorsque le compteur est lu. Désactiver l’enregistrement préserve le compteur et les entrées existantes.

`recent(n)` examine au plus 256 emplacements et renvoie les événements par ordre croissant de séquence. Une demande non positive renvoie une liste vide. Un lecteur acquiert un emplacement pendant la copie de sa charge utile et ignore un emplacement occupé ou écrasé. Chaque événement renvoyé est un instantané indépendant, de sorte que les validations ultérieures et une réinitialisation de test préservent le contenu déjà renvoyé.

À la racine parapluie `core.mem`, les fonctions auxiliaires sans préfixe de
l’anneau sont réexportées sous les noms `commit_cap_event`, `recent_cap_events`,
`cap_event_count`, `enable_cap_audit`, `disable_cap_audit` et
`cap_audit_is_enabled`.

---

## Diagnostics en lecture seule {#read-only-diagnostics}

`core.mem.diagnostics` est la surface d’introspection — aucune opération
mutante. Utilisée par les gestionnaires de panique post-mortem, les moniteurs d’exécution
et les intégrations de débogueur.

### `MemHeaderView` — instantané d’un en-tête d’allocation {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 16 bits faibles du champ epoch_and_caps de l’en-tête
    capabilities: UInt16,   // 16 bits forts du même mot
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — entrée de trace d’appel {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // vide si la symbolisation a échoué
    file:                Text,   // vide si la table des sources a manqué
    line:                Int,    // indexé à partir de 1 ; 0 = inconnu
    column:              Int,    // indexé à partir de 1 ; 0 = inconnu
    instruction_pointer: UInt64, // 0 est la sentinelle « aucune trame »
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // trame non symbolisée
}
```

### Fonctions {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Le câblage côté producteur (écriture des instantanés `MemHeaderView` depuis
l’allocateur à chaque `cbgr_alloc`, alimentation de la pile d’appels depuis les
informations de débogage VBC) relève de l’allocateur CBGR et du débogueur de
l’interpréteur — ceux-ci sont testés séparément.

---

## Opérations mémoire brutes {#raw-memory-operations}

Il existe deux familles, et elles ne sont pas interchangeables.

`core.intrinsics.memory` — prenant des références, abaissées vers l’intrinsèque LLVM
du même nom :

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // sûr en cas de chevauchement
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — prenant des **adresses**, avec une
solution de repli dans l’interpréteur écrite en Verum, pour le code qui détient une adresse
brute plutôt qu’une référence :

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // sûr en cas de chevauchement
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // terminé par NUL
fn strcmp(a: Int, b: Int) -> Int
```

Les deux contournent CBGR. N’utilisez-les que dans les implémentations d’allocateur, aux
frontières FFI ou lorsque vous pouvez prouver la sûreté par d’autres moyens.

Lorsque des opérations brutes sur mots de 8 octets (`ptr_read`, `ptr_write`) accèdent à un
pointeur exporté depuis `List<Int>.as_ptr()` / `as_mut_ptr()` ou depuis le stockage sur le
tas d’emplacements de valeur de `Deque<Int>`, l’environnement d’exécution suit la plage
exportée aux Niveaux 0 et 1 (préservant l’encodage/décodage d’emplacements de valeur Verum
et révoquant les projections avant la libération du stockage), sans modifier la sémantique
de mots machine simples pour la mémoire `cbgr_alloc` brute, les `List<Byte>` compacts ou
les tampons étrangers.

`core.base.memory.zero(&mut first, count)` requiert une portée `unsafe`. L’appelant
fournit une allocation exclusivement accessible en écriture couvrant `count` valeurs
consécutives et garantit que des octets nuls forment une représentation valide de chaque
valeur. Le compteur doit être positif ou nul et le nombre total d’octets doit tenir dans
un `Int`. L’opération écrase les valeurs précédentes sans exécuter leurs
destructeurs.

---

## Constantes {#constants-3}

```verum
// Disposition et drapeaux d’AllocationHeader (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// Constantes de bits d’AllocationFlags
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // période de resynchronisation du cache d’époque

const SSO_CAPACITY:    Int = 23;              // core.text — capacité en ligne
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 Kio,
                                              // soit 16 pages système de 4 Kio
```

`PAGE_SIZE` désigne ici la page **de l’allocateur**, et non la page du système d’exploitation ; celle de 4096 octets
est `core.sys.common.PAGE_SIZE` (un `USize`).

---

## Erreurs {#errors}

Les trois types d’erreur sont déclarés une fois chacun, ci-dessus : `UseAfterFreeError`
et `RevocationError` sous [types d’erreur CBGR](#cbgr-error-types),
`AllocError` sous [le protocole d’allocateur](#allocerror).

Lors d’une violation CBGR, le runtime :
1. Construit un `UseAfterFreeError` avec un contexte de diagnostic complet.
2. Invoque le gestionnaire de panique installé (par défaut : abandon avec trace
   d’appels).

---

## Niveaux d’exécution CBGR {#cbgr-execution-tiers}

Le sélecteur propre à `core.mem` est `CbgrTier` — quatre variantes, pas deux, et
il n’existe ni `ExecutionMode` ni `current_mode()` :

```verum
type CbgrTier is
    | Interpreter    // validation complète
    | BaselineJit
    | OptimizingJit
    | Aot            // validation minimale
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Les sondes du runtime vivent dans `core.intrinsics.runtime.tier` :

```verum
fn is_interpreted() -> Bool    // vrai uniquement sous l’interpréteur VBC
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT de base,
                               // 2 = JIT optimisé, 3 = AOT
```

Sous AOT, les deux sont des constantes à la compilation. Le niveau influe sur la manière dont le contrôle CBGR
est produit, et non sur le fait qu’il s’exécute :

- **Interpréteur** : contrôle logiciel à chaque déréférencement, via les opcodes VBC
  `Deref` / `DerefMut` — le chemin sûr par défaut, car
  l’interpréteur valide chaque référence indépendamment de son
  niveau CBGR statique.
- **AOT** : chaque niveau CBGR s’abaisse vers une séquence d’instructions distincte en
  LLVM IR. Les références de niveau 0 émettent le motif chargement-comparaison-branchement ;
  les références de niveau 1 prouvées sûres par l’analyse d’échappement sont élidées en un
  chargement direct (0 ns) ; les références de niveau 2 `&unsafe T` se compilent en un
  chargement direct sans contrôle.

Il n’existe pas de niveau JIT intermédiaire ; un programme Verum s’exécute soit dans
l’interpréteur, soit en code natif compilé AOT. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` ainsi que les valeurs `1` / `2` de `get_tier` sont des noms
réservés qui ne sont ni sélectionnés ni renvoyés — traitez un niveau non nul comme
« compilé », et non comme « compilé par JIT ».

---

## Voir aussi {#cross-references}

- **[Langage → modèle mémoire](/fr/docs/language/memory-model)** — la vue d’ensemble côté utilisateur.
- **[Langage → références](/fr/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Langage → CBGR](/fr/docs/language/cbgr)** — modèle conceptuel.
- **[Architecture → fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** — structures de données + algorithmes.
- **[intrinsics](/fr/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/fr/docs/stdlib/sys)** — `os_alloc` / `os_free` au niveau système sous l’allocateur de segments.
