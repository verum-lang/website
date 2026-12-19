---
sidebar_position: 5
title: Fonctionnement interne de CBGR
description: "Documentation Verum : Fonctionnement interne de CBGR."
locale: "fr"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "5e62cc1a4033cb89"
slug: "/fr/docs/architecture/cbgr-internals"
---

# Fonctionnement interne de CBGR {#cbgr-internals}

Cette page s’adresse aux développeurs du compilateur et à toute personne
curieuse de la mécanique interne. Pour le point de vue utilisateur, voir
[Langage → CBGR](/fr/docs/language/cbgr) (références générationnelles à
capacités).

## Structures de données {#data-structures}

### AllocationHeader {#allocationheader}

32 octets, placés devant chaque allocation suivie par CBGR, alignés sur
32 octets (une ligne de cache complète sur x86_64 / aarch64).

```c
// stdlib/mem/header.vr, @repr(C, align(32))
type AllocationHeader is {
    uint32_t size;          //  4 o — taille de la charge utile
    uint32_t alignment;     //  4 o — alignement de la charge utile
    uint32_t generation;    //  4 o — compteur CBGR, incrémenté à la libération
    uint16_t epoch;         //  2 o — compteur de sûreté anti-bouclage
    uint16_t capabilities;  //  2 o — 8 drapeaux de capacité
    uint32_t type_id;       //  4 o — information de type à l’exécution
    uint32_t flags;         //  4 o — impl drop, épinglé, etc.
    uint32_t reserved[2];   //  8 o — réservé pour usage futur
};
```

`generation` + `epoch` sont disposés de sorte à pouvoir être chargés en
une seule lecture atomique 64 bits — `load_generation_epoch_combined()`
effectue exactement cela sur le chemin rapide avec l’ordonnancement
`Acquire`. La libération utilise `Release` sur le même mot afin que la
visibilité pour les lecteurs soit garantie sans barrière mémoire complète.

### ThinRef\<T\> {#thinref}

16 octets. Utilisé pour les types `T` de taille connue.

```c
type ThinRef is<T> {
    T*        ptr;
    uint32_t  generation;
    uint32_t  epoch_caps;  // 16 bits d’époque + 16 bits de capacités
};
```

### FatRef\<T\> {#fatref}

32 octets. Utilisé lorsque `T` n’a pas de taille statique (tranches, `dyn`)
ou pour les références intérieures nécessitant un décalage dans une
allocation plus grande.

```c
type FatRef is<T> {
    T*        ptr;                  // 8 o
    uint32_t  generation;           // 4 o
    uint32_t  epoch_caps;           // 4 o — epoch:16 | caps:16
    uint64_t  metadata;             // 8 o — longueur de tranche, vtable dyn, …
    uint32_t  offset;               // 4 o — non nul pour les références intérieures
    uint32_t  reserved;             // 4 o — alignement + marge d’évolution
};
```

## Séquence de vérification {#check-sequence}

```c
T* deref(ThinRef<T> r) {
    Header* h = (Header*)((uint8_t*)r.ptr - sizeof(Header));
    if (__builtin_expect(h->generation != r.generation, 0)) {
        handle_use_after_free(&r, h);
    }
    return r.ptr;
}
```

Sur x86_64, cela se compile en :

```
    mov    rax, [rdi]                 ; charger le pointeur
    mov    ecx, [rax - 16]            ; charger header.generation
    cmp    ecx, [rdi + 8]             ; comparer avec ref.generation
    jne    .uaf_handler
    ret
```

Mesuré : 55 cycles, ~13,8 ns sur un M3 Max.

## Allocateur {#allocator}

Basé sur l’architecture en segments de Mimalloc :

- **Segment** : région virtuelle de 32 Mio, engagée paresseusement.
- **Page** : subdivision d’un segment ; chaque page contient une seule
  classe de taille.
- **Classe de taille** : 73 classes, espacées par paliers de 12,5 %, de
  8 octets à 4 Mio.
- **LocalHeap** : cache par thread ; chemin rapide sans verrou.
- **Liste libre** : par page, inversée lorsque la page est pleine pour
  maintenir un ordre LIFO favorable au cache.

Libération d’un objet :
1. Incrémente atomiquement `header.generation`.
2. Empile l’emplacement sur la liste libre de la page.

Un lecteur peut publier explicitement une allocation CBGR via
`acquire_hazard`, revérifier sa source et conserver la garde jusqu’au
dernier accès. Un propriétaire qui retire l’allocation de la publication
la transmet à `retire_hazard`. Le balayage à l’échelle du processus
conserve une allocation retirée tant qu’une garde protège son adresse. Les
lecteurs protégés et le propriétaire qui retire l’allocation doivent
participer à ce protocole.

La garde locale à `ThinRef.try_deref` prend fin au retour de la méthode.
Un propriétaire ou une garde maintenue séparément doit couvrir les
utilisations concurrentes ultérieures de l’emprunt retourné.

## Bouclage de génération {#generation-wraparound}

Les générations sont sur 32 bits → bouclage à 4,29 milliards
d’allocations par objet. À 1 ns par allocation, cela représente ~4,3
secondes par objet — une préoccupation réelle pour les boucles serrées qui
allouent et libèrent rapidement.

**Solution** : les époques. Chaque thread fait avancer périodiquement un
compteur d’époque sur 32 bits (toutes les 1 ms, ou sur signal). Les
références portent l’époque au moment de leur création. Lorsque l’allocateur
boucle une génération, il fait également avancer l’époque de la page ;
toute référence dotée d’une époque plus ancienne échoue à la vérification.

Avec des époques 32 bits incrémentées à 1 kHz par thread, le bouclage est
pratiquement infini pour toute charge de travail réaliste.

## Bits de capacité {#capability-bits}

Les 8 bits de poids faible du champ `capabilities` (et les 8 bits en
miroir dans `ThinRef.epoch_caps`) encodent un ensemble de capacités à
atténuation monotone :

| Bit | Nom | Signification |
|-----|-----|---------------|
| 0 | `CAP_READ` | lectures autorisées (toujours activé pour une référence vivante) |
| 1 | `CAP_WRITE` | écritures autorisées |
| 2 | `CAP_EXECUTE` | la cible est appelable (pointeurs de fonction) |
| 3 | `CAP_DELEGATE` | la référence peut être transmise à un autre contexte |
| 4 | `CAP_REVOKE` | le détenteur peut révoquer les copies en circulation |
| 5 | `CAP_BORROWED` | il s’agit d’un emprunt, et non d’un propriétaire |
| 6 | `CAP_MUTABLE` | sémantique `&mut` (accès exclusif) |
| 7 | `CAP_NO_ESCAPE` | indication d’optimisation : ne peut pas s’échapper de la fonction |

**Atténuation monotone** : les capacités ne peuvent être que *retirées* à
mesure qu’une référence circule — une transformation `Database.readonly()`
efface `CAP_WRITE` une fois pour toutes et le résultat ne peut jamais le
retrouver. Le compilateur l’applique à chaque point de conversion.

Une répartition de méthode pour `Database.write(...)` émet une vérification
de capacité :

```c
assert((r.capabilities & CAP_WRITE) != 0);
```

La vérification coûte un ET + un branchement — ~1 ns, dominé par le
prédicteur de branchements.

## Suite d’analyses à la compilation {#compile-time-analysis-suite}

Les décisions de niveau qui permettent au compilateur d’émettre
`&checked T` ou `&unsafe T` à la place du `&T` de Niveau 0 proviennent
d’une batterie d’analyses dans `verum_cbgr` :

| Module | Rôle |
|--------|------|
| `tier_analysis.rs`          | API unifiée — compose les résultats ci-dessous en décisions de niveau par référence |
| `escape_analysis.rs`        | flot de données vers l’avant ; quatre états : `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | raffine `Escapes` avec des données de provenance pour les décisions SBGL |
| `ownership_analysis.rs`     | suit déplacement/emprunt/consommation par référence |
| `concurrency_analysis.rs`   | détection de courses de données guidée par `Send`/`Sync` |
| `lifetime_analysis.rs`      | vérification classique des emprunts |
| `nll_analysis.rs`           | durées de vie non lexicales (inférence de régions à grain fin) |
| `polonius_analysis.rs`      | suivi d’origines de style Polonius pour les cas difficiles |
| `dominance_analysis.rs`     | promotion fondée sur la dominance |
| `points_to_analysis.rs`     | graphe de pointeurs (*points-to*) de style Andersen |
| `smt_alias_verification.rs` | preuves d’aliasing adossées au SMT lorsque les autres analyses ne sont pas concluantes |

Le pipeline fait passer les références à travers chaque analyse, produisant
un `TierAnalysisResult` qui enregistre les décisions par `RefId` ainsi que
les statistiques utilisées pour le rapport de répartition des niveaux de
l’optimiseur.

### Règle de promotion {#promotion-rule}

Seules les références classées `NoEscape` sont éligibles à la promotion
SBGL (*stack-backed generation-less*, sur pile sans génération). `MayEscape`
et `Escapes` restent au Niveau 0. Lorsque les analyses purement syntaxiques
ne permettent pas de conclure, `smt_alias_verification.rs` demande au
solveur SMT si deux références peuvent s’aliaser — toute réponse autre que
« non » retombe également au Niveau 0.

Taux de promotion typique sur du code idiomatique : 60–95 % des
occurrences de `&T` atteignent le Niveau 1.

## Mesures de performance (M3 Max) {#performance-numbers-m3-max}

| Opération | Cycles | Nanosecondes |
|-----------|--------|--------------|
| Déréférencement non vérifié | 2 | 0,5 |
| Déréférencement `&checked T` | 2 | 0,5 |
| Déréférencement `&T` (en-tête chaud) | 55 | 13,8 |
| Déréférencement `&T` (en-tête froid) | 220 | 55 |
| Allocation (classe de taille en cache) | 40 | 10 |
| Libération + gen++ | 80 | 20 |
| Réallocation (sur place) | 60 | 15 |
| Réallocation (avec déplacement) | variable | – |

## Opcodes VBC de niveaux {#vbc-tier-opcodes}

Chaque niveau correspond à une instruction VBC (Verum Bytecode) distincte,
de sorte que la décision de niveau reste visible jusqu’au bytecode —
l’interpréteur et le pipeline d’abaissement AOT lisent le même opcode.

| Opcode | Mnémonique | Signification |
|--------|------------|---------------|
| 0x70 | `Ref`         | Emprunt immuable de Niveau 0 |
| 0x71 | `RefMut`      | Emprunt mutable de Niveau 0 |
| 0x72 | `Deref`       | Déréférencement avec validation CBGR |
| 0x73 | `DerefMut`    | Déréférencement mutable avec validation |
| 0x74 | `ChkRef`      | Vérification explicite de validation (garde) |
| 0x75 | `RefChecked`  | Niveau 1 — prouvé sûr par le compilateur, déréf. 0 ns |
| 0x76 | `RefUnsafe`   | Niveau 2 — non sûr, déréf. 0 ns |
| 0x77 | `DropRef`     | Libération d’une référence (comptabilité uniquement) |

### Comportement des niveaux selon le mode d’exécution {#tier-behaviour-across-execution-modes}

| Mode                  | Déréf. Niveau 0 | Déréf. Niveau 1 | Déréf. Niveau 2 |
|-----------------------|-----------------|-----------------|-----------------|
| Interpréteur          | vérification complète | vérification complète (sûreté d’abord) | vérification complète (sûreté d’abord) |
| AOT (LLVM, debug)     | vérification complète | chargement direct | chargement direct |
| AOT (LLVM, release)   | vérification complète, élidée lorsque l’analyse d’échappement prouve la sûreté | chargement direct | chargement direct |

L’interpréteur valide intentionnellement *chaque* déréférencement quel que
soit le niveau — c’est l’exécuteur sûr par défaut. Les Niveaux 1 et 2
apportent leur gain de 0 ns en AOT, où la vérification est éliminée
statiquement par preuve. Verum ne livre pas de niveau JIT : le pipeline
AOT abaisse le VBC via LLVM (pour le CPU) et MLIR (pour le GPU), et
l’interpréteur gère tous les chemins d’exécution non AOT. Un niveau
spéculatif de base/JIT a été évalué puis retiré, ne justifiant pas son
coût au vu de la rapidité déjà atteinte par l’interpréteur et de
l’efficacité avec laquelle le pipeline AOT élide les vérifications par
niveau.

### Abaissement MLIR {#mlir-lowering}

Le dialecte `verum.cbgr` reflète les opcodes VBC :

```
verum.cbgr.borrow        / verum.cbgr.borrow_mut
verum.cbgr.deref         / verum.cbgr.deref_mut
verum.cbgr.store
verum.cbgr.drop
```

La stratégie d’abaissement est l’une des suivantes :

- `CbgrValidated` — Niveau 0, émet un appel vers la fonction de validation
  de `stdlib/mem`.
- `DirectLoad` — Niveau 1, s’abaisse directement en `llvm.load`.
- `UncheckedLoad` — Niveau 2, s’abaisse en `llvm.load` sans décorations de
  métadonnées.

## Threads et concurrence {#threads-and-concurrency}

CBGR est conçu pour être sans verrou sur le chemin rapide :

- Un tas local par thread évite la contention.
- Les générations sont des chargements atomiques (aucune barrière requise
  sur x86_64 TSO).
- Les pointeurs de danger (*hazard pointers*) remplacent la récupération par
  époques pour une sûreté à grain plus fin.

Sur les architectures à ordonnancement faible (aarch64), une barrière
`acquire` au déréférencement et une barrière `release` à la libération
assurent l’ordonnancement nécessaire.

## Paramètres de configuration des analyses {#analysis-configuration-knobs}

CBGR expose une surface de configuration uniforme pour chaque passe
d’analyse statique. **Chaque option listée ci-dessous est honorée par le
code consommateur** et verrouillée par un test unitaire dans le module
d’analyseur correspondant — le contrat côté utilisateur est « réglez le
champ, observez la différence ».

Les configurations partagent une forme uniforme :

* Chaque `*Config` porte des valeurs par défaut adaptées à la production.
* Lorsqu’une même configuration comporte plusieurs postures (agressive vs
  conservatrice vs désactivée), des constructeurs fabrique les exposent.
* Lorsqu’une structure de résultat existe, elle reflète les booléens de
  configuration via des accesseurs `*()` afin que les constructeurs de
  diagnostics n’aient jamais besoin de relire l’état interne de
  l’analyseur.
* Les champs de seuil de type `min_confidence` filtrent chaque classe
  d’avertissement à l’identique (une passe de filtrage par détecteur,
  appliquée de façon centralisée).
* Les champs de plafond `max_*` ayant `0` par défaut signifient « illimité » ;
  toute valeur positive borne le coût de l’analyse au prix d’éventuelles
  entrées omises dans la queue tronquée (documenté en ligne dans la source
  de l’analyseur).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Champ                  | Défaut | Ce qu’il contrôle                                      |
|------------------------|--------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`  | Phase 1 (création des durées de vie par référence). À `false`, l’analyseur ignore entièrement la Phase 1 ; les phases en aval voient une table `ref_lifetimes` vide. Utilisé par les intégrateurs important des ID de durée de vie depuis une IR amont. |
| `check_outlives`       | `true`  | Phase 4 (résolution des contraintes). À `false`, le vecteur de contraintes reste exposé (les appelants pilotant leur propre solveur le consomment), mais `violations` reste vide et `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`  | Exposé via `LifetimeAnalysisResult.detailed_diagnostics()`. Les constructeurs de diagnostics le consultent pour choisir entre un rendu verbeux (détail plage / région / chaîne) et compact (résumé sur une ligne). |
| `max_iterations`       | `1000`  | Borne supérieure de la boucle de point fixe de vivacité. Empêche les CFG pathologiques d’entraîner un temps d’analyse non borné. |

### `NllConfig` {#nllconfig}

| Champ                  | Défaut | Ce qu’il contrôle                                      |
|------------------------|--------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`  | Exposé via `NllAnalysisResult.two_phase_borrows_enabled()`. Les constructeurs de diagnostics le consultent lorsqu’ils expliquent un rejet d’emprunt en une phase — à `false`, le message peut suggérer d’activer les emprunts en deux phases ; à `true`, le rejet est structurel. |
| `polonius_mode`        | `false` | Exposé via `NllAnalysisResult.polonius_mode()`. Étiquette le résultat pour une consommation ultérieure par le suivi d’origines Polonius. |
| `max_iterations`       | `1000`  | Borne supérieure pour les boucles de point fixe de vivacité et du solveur de contraintes. |
| `detailed_diagnostics` | `true`  | Exposé via `NllAnalysisResult.detailed_diagnostics()` pour le rendu verbeux vs compact. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Champ                | Défaut          | Ce qu’il contrôle                                   |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | À `false`, les allocations `AllocationKind::Stack` sont exclues de l’analyse (la durée de vie sur pile est structurelle, et non de style tas). |
| `track_temporaries`  | `false`         | Même logique que `track_stack` pour `AllocationKind::Temporary` (allocations de résultats d’expressions). Les intégrateurs ayant besoin de les suivre l’activent explicitement. |
| `detect_leaks`       | `true`          | Passe de détection de fuites. À `false`, la liste des avertissements de fuite est vide quel que soit l’état de l’analyse. |
| `min_confidence`     | `0.5`           | Filtre chaque classe d’avertissement (double libération, utilisation après libération, fuite) dont `confidence` est inférieure au seuil. |
| `max_blocks`         | `0` (illimité)  | Plafonne le parcours des blocs du CFG dans `extract_allocation_sites`. Compromis : coût d’analyse borné au prix d’éventuelles allocations manquées dans la queue tronquée. |

### `PoloniusConfig` {#poloniusconfig}

| Champ                  | Défaut | Ce qu’il contrôle                                      |
|------------------------|--------|--------------------------------------------------------|
| `max_iterations`       | `1000`  | Borne supérieure de la boucle de point fixe de style Datalog dans `compute_output_facts`. |
| `location_sensitive`   | `true`  | Exposé via `PoloniusAnalysisResult.is_location_sensitive()`. Les constructeurs de diagnostics le consultent pour expliquer un rejet de prêt — à `false`, le message peut suggérer d’activer l’analyse sensible à l’emplacement ; à `true`, le rejet est structurel. |
| `check_moves`          | `true`  | Exposé via `PoloniusAnalysisResult.check_moves_enabled()`. Les consommateurs en aval qui enveloppent l’analyseur avec l’intégration `MoveTracker` vérifient ce drapeau avant de consulter le traceur — `false` supprime la classe d’erreurs de déplacement de la surface de diagnostic. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Champ                    | Défaut | Ce qu’il contrôle                                      |
|--------------------------|--------|--------------------------------------------------------|
| `enable_interprocedural` | `true`  | Analyse d’échappement interprocédurale. La désactiver revient à des résultats conservateurs par fonction. |
| `max_iterations`         | `100`   | Borne supérieure de la boucle de point fixe interprocédurale. |

### `AbstractionConfig` (abstraction de prédicats sensible au chemin) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Champ                  | Défaut | Ce qu’il contrôle                                      |
|------------------------|--------|--------------------------------------------------------|
| `max_abstraction_level`| `4`     | Plafonne le niveau d’abstraction demandé par `abstract_predicate`. Plus élevé → plus agressif (moins précis). |
| `path_threshold`       | `50`    | `merge_similar_paths` ignore le travail lorsque le nombre de chemins est inférieur à ce seuil. |
| `use_smt_equivalence`  | `true`  | Contrôle `check_equivalence_smt`. À `false`, la méthode renvoie la réponse conservatrice « non équivalent de manière prouvable » sans invoquer la couche SMT (le compteur de statistiques s’incrémente tout de même). Exposé via `smt_equivalence_enabled()`. |
| `use_subsumption`      | `true`  | Contrôle `check_subsumption_smt` symétriquement. Exposé via `subsumption_enabled()`. |
| `use_widening`         | `true`  | Interrupteur général sur `abstract_level3`. À `false`, le niveau 3 retombe au niveau 2 (sans élargissement) — préserve la précision au prix d’une convergence plus lente sur les boucles profondément imbriquées. Exposé via `widening_enabled()`. |
| `widening_threshold`   | `3`     | Lorsque l’élargissement est activé : élargir après ce nombre d’itérations sur le même hachage de prédicat. |
| `max_cache_size`       | `10000` | Plafonne les caches d’abstraction / d’équivalence / de subsomption pour borner la croissance mémoire sur les longues exécutions. |
| `incremental_merging`  | `true`  | Exposé via `incremental_merging_enabled()`. Les énumérateurs externes qui produisent des listes de chemins le consultent pour décider s’ils doivent plier les chemins dans le fusionneur au fil de leur production (incrémental) ou accumuler la liste complète et fusionner une seule fois à la fin. |

### `PromotionConfig` {#promotionconfig}

| Champ                  | Défaut | Ce qu’il contrôle                                      |
|------------------------|--------|--------------------------------------------------------|
| `enable_promotion`     | `true`  | Interrupteur général. À `false`, chaque référence retombe à `KeepManagedConservative` quelle que soit l’analyse. |
| `extra_conservative`   | `false` | Ajoute les vérifications de sûreté de traversée `async`/`await` + chemin d’exception au verdict de promotion. `aggressive()` le désactive ; `conservative()` l’active. |
| `allow_heap_promotion` | `false` | À `false` (par défaut), une référence ayant `is_stack_allocated == false` retombe à `KeepManagedConservative` même lorsque la dominance + l’analyse d’échappement l’approuvent. Valeur par défaut sûre — les promotions enracinées sur le tas nécessitent une analyse de vivacité supplémentaire que l’analyseur n’a pas produite pour cette référence. `PromotionConfig::aggressive()` le passe à `true`. |
| `confidence_threshold` | `0.95`  | Réservé pour le futur chemin de décision étiqueté par confiance. Actuellement informatif. |

Constructeurs pratiques :

| Constructeur     | Effet |
|------------------|-------|
| `default()`      | Activé avec la valeur sûre par défaut pour le tas (pas de promotion sur le tas). |
| `aggressive()`   | Activé, autorise la promotion sur le tas, seuil de confiance plus bas (0.80). |
| `conservative()` | Activé avec `extra_conservative` activé et un seuil de confiance strict (0.99). |
| `disabled()`     | Interrupteur général coupé — chaque référence reste gérée. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Champ                | Défaut          | Ce qu’il contrôle                                     |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | Passe de détection de courses de données. `false` retourne une liste vide d’avertissements de course de données. |
| `detect_deadlocks`   | `true`          | Détection de cycles de verrous. `false` retourne une liste vide d’avertissements d’interblocage. |
| `check_thread_safety`| `true`          | Balayage de surface `Send`/`Sync`. |
| `min_confidence`     | `0.5`           | Filtre tout avertissement dont `confidence` est inférieur au seuil. |
| `max_accesses`       | `0` (illimité)  | Plafonne la liste d’accès mémoire de l’analyseur. Une fois le plafond atteint, `extract_accesses` s’interrompt prématurément. |

### `EnhancedContextConfig` (analyse sensible au contexte) {#enhancedcontextconfig-context-sensitive-analysis}

| Champ             | Défaut | Ce qu’il contrôle                                   |
|-------------------|--------|-----------------------------------------------------|
| `flow_sensitive`  | `false` | Exposé via `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Les analyses en aval qui maintiennent un état par flot le consultent pour décider d’installer ou d’ignorer la table d’états de flot. |
| `adaptive_depth`  | `false` | À `true`, `with_config` installe un `AdaptiveDepthPolicy::new(default_depth, max_depth)` afin que l’emplacement dépendant soit actif. Exposé via `adaptive_depth_enabled()`. |
| `compression`     | `false` | À `true`, `with_config` installe un nouveau `ContextCompressor` s’il n’y en a aucun ; les compresseurs personnalisés préexistants sont préservés. Exposé via `compression_enabled()`. |
| `default_depth`   | `3`     | Profondeur d’analyse par défaut utilisée lorsque `adaptive_depth == false`. Exposée via `default_depth()`. |
| `max_depth`       | `10`    | Borne supérieure stricte sur la profondeur de contexte (vérification de sûreté). Exposée via `max_depth()`. |

Le constructeur pratique `EnhancedContextConfig::all_enabled()` passe les
trois booléens à `true` et conserve les profondeurs par défaut (`3` /
`10`). Appeler `with_config(EnhancedContextConfig::all_enabled())` sur un
`ContextSensitiveAnalyzer::new()` neuf produit désormais la même forme
effective que le constructeur dédié `with_all_enhancements()` —
`depth_policy` + `compressor` sont installés automatiquement.

### `ParallelConfig` (analyse parallèle sensible au contexte) {#parallelconfig-context-sensitive-parallel-analysis}

| Champ            | Défaut              | Ce qu’il contrôle                                      |
|------------------|---------------------|--------------------------------------------------------|
| `threshold`      | `10`                | `should_parallelize` ne retourne `true` que lorsque la taille d’entrée atteint ce seuil. En dessous, `analyze_parallel` s’exécute séquentiellement. |
| `max_threads`    | `0` (défaut rayon)  | Lorsque `> 0`, `analyze_parallel` installe un `rayon::ThreadPool` dédié plafonné à ce nombre de travailleurs pour la durée de l’appel. Les échecs de création du pool se replient sur le pool global. |
| `work_stealing`  | `true`              | Posture documentée. L’ordonnanceur sous-jacent de Rayon utilise toujours le vol de travail ; l’accesseur `work_stealing_enabled()` existe pour les diagnostics qui exposent la posture déclarée. |

### `ValueTrackingConfig` (suivi des valeurs concrètes pour le raffinement d’échappement) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Champ                          | Défaut | Ce qu’il contrôle                                  |
|--------------------------------|--------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`  | Écritures de valeurs concrètes dans `propagate_constant`, chemin rapide des constantes dans `propagate_binop` et chemin de fusion vers valeur concrète dans `propagate_phi`. À `false`, aucun état concret n’est enregistré ; le pliage de constantes en aval ne voit rien. |
| `enable_range_analysis`        | `true`  | Branche de raffinement d’intervalles dans `propagate_binop`. À `false`, le calcul d’intervalle est entièrement ignoré. |
| `enable_symbolic_execution`    | `true`  | Écritures du miroir symbolique dans `propagate_constant`, `propagate_binop` et `propagate_phi`. À `false`, aucun `SymbolicValue` n’est construit. |
| `max_iterations`               | `100`   | Plafond d’itérations de la liste de travail dans `track_concrete_values_with_config`. Borne le coût d’analyse sur les CFG pathologiques ; une fois dépassé, la propagation s’arrête avec les états de blocs déjà enregistrés (résultat partiel au mieux). |

Les trois portes de domaine sont indépendantes — désactiver le suivi des
constantes maintient actifs le suivi symbolique et le suivi d’intervalles
(et inversement), afin que les appelants puissent construire un profil
précis coût / précision par analyse. La configuration est transmise lors de
la construction d’un `ValuePropagator` ou du pilotage de l’analyseur
d’échappement enrichi ; les deux respectent la même forme
`ValueTrackingConfig` et propagent les portes uniformément à travers leur
liste de travail.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Champ                  | Défaut      | Ce qu’il contrôle                                   |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Nom de fichier source des plages utilisé dans le rendu des diagnostics. |
| `include_tier_reasons` | `true`      | Joint la raison du Niveau 0 (type d’échappement, état de dominance, etc.) sous forme de note. |
| `confidence_threshold` | `0.7`       | Supprime les avertissements dont la confiance est inférieure au seuil. |
| `include_help`         | `true`      | Joint la suggestion de correction canonique. |
| `include_doc_urls`     | `true`      | Joint l’URL `verum-lang.org/errors/<code>`. |

### Tests de câblage (preuve d’effet) {#wire-up-tests-proof-of-effect}

Chaque option listée ci-dessus dispose d’un test unitaire correspondant à
l’intérieur de son module d’analyseur qui vérifie l’effet documenté du
champ :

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
