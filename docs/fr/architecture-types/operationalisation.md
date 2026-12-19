---
sidebar_position: 90
title: "Opérationnalisation — assistants sur données pures et broches de correction"
description: "Comment les concepts méthodologiques d’ATS-V sont exposés en tant que `public fn` côté Verum : rangs de cycle de vie, admissibilité de strate, subsomption de fondation, classifications modales et listes d’observateurs, ainsi que la discipline des broches de correction qui détecte toute dérive avant la CI."
slug: "/fr/docs/architecture-types/operationalisation"
locale: "fr"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "9d5b223b7084f092"
---

# Opérationnalisation — assistants sur données pures et broches de correction {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V s’articule en trois couches :

1. **Surface déclarative** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … la syntaxe que les cogs utilisent pour s’annoter eux-mêmes.
2. **Opérationnalisation** — assistants `public fn` dans des fichiers `.vr`
   qui calculent des propriétés méthodologiquement significatives à partir des
   types de surface : `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Décharge noyau** — axiomes `@kernel_discharge(...)` pour les
   invariants que la surface déclarative ne peut décider localement
   (inférence de flux de capacités, analyse au niveau du corps, SMT).

Cette page recense la surface de la couche 2 ainsi que les **broches de
correction** (*soundness pins*) — des fonctions côté Verum qui détectent
toute dérive entre les assistants eux-mêmes.

## 1. Pourquoi une troisième couche {#1-why-a-third-layer}

Une propriété décidable à partir des seuls types de surface — comme
`lifecycle_rank`, une expression `match` à neuf branches — n’a pas sa
place derrière un axiome du noyau. Dissimuler des calculs sur données pures
derrière la FFI brise trois choses :

1. **Découvrabilité.** Le LSP ne peut pas compléter des champs que l’éditeur
   ne peut pas évaluer. `@arch_module(lifecycle = …)` doit permettre à
   l’éditeur de calculer le rang en ligne.
2. **Preuves côté Verum.** Les théorèmes portant sur l’ordre du cycle de vie,
   la subsomption de fondation, etc. exigent des prédicats Verum, et non
   des fonctions Rust.
3. **Dérive inter-côtés.** Sans équivalent côté Verum, il n’y a rien
   à quoi comparer — la fonction Rust devient silencieusement
   la source de vérité.

La couche d’opérationnalisation corrige cela : les assistants résident dans
des fichiers `.vr` à côté de leurs types ; les cogs prouvent des propriétés
sur eux ; le test de broche inter-côtés compare les deux côtés.

## 2. Assistants exposés par `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Assistant | Type | Rôle |
|---|---|---|
| `tier_tag(t)`                          | `Tier → Text`                        | Étiquette stable à jeton unique pour le JSON d’audit. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Compatibilité appelant-appelé — identité, appartenance à l’ensemble MultiTier ou pont explicite. |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Étiquette d’audit stable. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Vrai ssi `s ≠ LAbs` (fermeture de frontière α AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Étiquette d’audit stable. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Réflexive + inclusions canoniques : `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Étiquette d’audit stable. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Glyphe CVE à caractère unique (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, plus l’historique `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Ordre partiel de rang pour AP-009 LifecycleRegression. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Vrai ssi le cycle de vie est `[I]` Interpretation (interdit dans un corpus mature). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Étiquette stable pour les trois sens §2.3.0 (`structural_readiness` est canonique pour E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Vrai ssi le sens correspond au contenu canonique de CVE-E (uniquement `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Étiquette stable pour les variantes de substrat §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Valeur par défaut pour les annotations ATS-V : `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Étiquette stable pour les variantes d’ancrage §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Valeur par défaut pour les artéfacts natifs Verum : `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Étiquette stable pour le seuil K dans le `Purpose` déclaré. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Étiquette stable pour le seuil V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Étiquette stable pour le seuil E (au sens `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Intention non spécifiée par défaut ; les cogs en mode strict `[T]` DEVRAIENT la surcharger. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Étiquette stable pour la sorte de défaut architectural §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Étiquette stable pour le chemin de résolution §20.4. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Étiquette stable pour la classe de point fixe §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Constructeur par défaut (tests uniquement) ; les cogs de production DEVRAIENT fournir des chemins `operator`/`fixed_point` concrets. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Enregistrement de déclarations vide ; valeurs par défaut renseignées au moment de l’audit. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — nombre d’axes CVE présents. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Vrai ssi les trois axes sont présents. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Étiquette d’audit stable. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Ordre strict sur l’échelle ν de Diakrisis (Runtime=0 .. Synthesize=8). |
| `capability_tag(c)`                    | `Capability → Text`                  | Étiquette d’audit stable. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Schéma conservatif pour les capacités Custom non résolues. |
| `shape_default_for_unannotated()`      | `() → Shape`                         | Shape vide (vacuous) pour les cogs sans `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Assistant | Type | Rôle |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Étiquette d’audit stable. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Ordre partiel chronologique ; `false` pour les paires incomparables. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Vrai ssi `d.chosen` vaut `Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Étiquette d’audit stable. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | La liste canonique des 5 observateurs (EndUser / PeerCog / Stakeholder / Auditor / Adversary). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Étiquette d’audit stable. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Vrai ssi Eventually / Always / Until. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Vrai ssi Necessity / Possibility. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Étiquette d’audit stable. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Égalité miroir des paires de noms (avant, arrière). |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Assistant | Type | Rôle |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Code RFC stable `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Nom court canonique. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | L’ensemble des 32 codes pour les parcours à l’exécution. |
| `severity_tag(s)`                 | `Severity → Text`                | Étiquette d’audit stable. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Initialisation par défaut du contexte fourni par l’appelant. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Assistant | Type | Rôle |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Vrai ssi la composition a réussi. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Étiquette d’audit stable (`composed` ou `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Nombre de violations dans un résultat Rejected. |

### 2.5 `core.architecture.corpus` {#2-5-core-architecture-corpus}

| Assistant | Type | Rôle |
|---|---|---|
| `corpus_invariant_tag(c)`              | `CorpusInvariant → Text`         | Étiquette d’audit stable. |
| `corpus_invariant_name(c)`             | `CorpusInvariant → Text`         | Nom court canonique. |
| `corpus_invariant_full_list()`         | `() → List<CorpusInvariant>`     | Les quatre invariants de référence. |
| `corpus_report_empty()`                | `() → CorpusReport`              | Accumulateur initial vide. |
| `corpus_report_is_load_bearing(r)`     | `CorpusReport → Bool`            | Vrai ssi `r.violations` est vide. |

### 2.6 `core.architecture.phase` {#2-6-core-architecture-phase}

| Assistant | Type | Rôle |
|---|---|---|
| `module_arch_result_is_load_bearing(r)`        | `ModuleArchResult → Bool`     | Vrai ssi aucune erreur d’analyse syntaxique ET aucune violation. |
| `arch_phase_report_empty()`                    | `() → ArchPhaseReport`        | Accumulateur initial vide. |
| `arch_phase_report_is_load_bearing(r)`         | `ArchPhaseReport → Bool`      | Vrai ssi chaque module est porteur (*load-bearing*). |
| `arch_phase_report_total_violations(r)`        | `ArchPhaseReport → Int`       | Somme des violations sur tous les modules. |
| `arch_phase_report_total_parse_errors(r)`      | `ArchPhaseReport → Int`       | Somme des erreurs d’analyse syntaxique sur tous les modules. |
| `arch_phase_report_annotated_count(r)`         | `ArchPhaseReport → Int`       | Nombre de modules portant un `@arch_module(...)` explicite. |
| `composition_verification_is_load_bearing(r)`  | `CompositionVerificationReport → Bool` | Vrai ssi chaque étape de composition a réussi. |

### 2.7 `core.architecture.parse` {#2-7-core-architecture-parse}

| Assistant | Type | Rôle |
|---|---|---|
| `arch_parse_error_tag(e)`              | `ArchParseError → Text`        | Étiquette d’audit stable. |
| `arch_module_canonical_fields()`       | `() → List<Text>`              | Les 13 noms de champs reconnus par l’analyseur syntaxique. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Broche : la taille de la liste est exactement de 13. |

### 2.8 `core.architecture.counterfactual` {#2-8-core-architecture-counterfactual}

| Assistant | Type | Rôle |
|---|---|---|
| `arch_metric_tag(m)`                              | `ArchMetric → Text`           | Étiquette d’audit stable (12 branches). |
| `metric_value_tag(v)`                             | `MetricValue → Text`          | Étiquette de branche stable pour la sérialisation sans fuite de la charge utile interne. |
| `invariant_status_tag(s)`                         | `InvariantStatus → Text`      | Étiquette d’audit stable (4 branches). |
| `invariant_status_is_stable(s)`                   | `InvariantStatus → Bool`      | Vrai ssi la branche est `HoldsBoth` — l’unique branche stable. |
| `report_overall_stable_predicate(r)`              | `&CounterfactualReport → Bool`| Stabilité agrégée — une liste vide donne `false` (refus de conclure à la stabilité par absence de preuve). |
| `report_diverging_metric_count_predicate(r)`      | `&CounterfactualReport → Int` | Compte les entrées où `diverges == true`. |

### 2.9 `core.architecture.adjunction` {#2-9-core-architecture-adjunction}

| Assistant | Type | Rôle |
|---|---|---|
| `canonical_adjunction_tag(a)`            | `CanonicalAdjunction → Text`     | Étiquette d’audit stable (5 branches). |
| `refactoring_direction_tag(d)`           | `RefactoringDirection → Text`    | Étiquette d’audit stable. |
| `adjunction_verdict_tag(v)`              | `AdjunctionVerdict → Text`       | Étiquette d’audit stable (4 branches). |
| `adjunction_verdict_is_accepted(v)`      | `AdjunctionVerdict → Bool`       | Vrai ssi branche `Accepted`. |
| `all_preservation_holds(coverages)`      | `List<PreservedCoverage> → Bool` | Vrai ssi chaque entrée de couverture préservée vérifie `held_before ∧ held_after ∧ preserved_actual`. |
| `all_gain_holds(coverages)`              | `List<GainedCoverage> → Bool`    | Vrai ssi chaque entrée de couverture gagnée vérifie `¬held_before ∧ held_after ∧ gained_actual`. |
| `chain_acceptance_predicate(c)`          | `&ChainAnalysis → Bool`          | Vrai ssi chaque étape est acceptée ET la chaîne est non vide. |

### 2.10 `core.architecture.yoneda` {#2-10-core-architecture-yoneda}

| Assistant | Type | Rôle |
|---|---|---|
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Étiquette stable de sorte d’observateur pour la projection de Shape. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Étiquette d’audit stable. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Vrai ssi chaque entrée vaut `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Miroir de `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | Verdict.equivalent est valide ssi la liste est non vide ET tous les accords valent Agree. La fermeture AT-3 exige en outre la liste canonique complète des 5 observateurs. |

## 3. Broches de correction {#3-soundness-pins}

Une **broche de correction** est une fonction côté Verum qui affirme une
propriété non triviale des assistants, dérivable à partir des seuls
assistants. Les broches servent de spécification exécutable — elles échouent
bruyamment si les implémentations des assistants dérivent de leur contrat, et
constituent le socle naturel de preuves plus fortes au niveau Verum.

### 3.1 Broches dans `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool
public fn stratum_l_abs_unique_inadmissible() -> Bool
public fn foundation_canonical_inclusions_hold() -> Bool
public fn tier_check_runs_nothing() -> Bool
// Primitives de spécification CVE-architecture (fermeture AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool   // §2.3.0 — uniquement StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool             // §14.6 — les trois seuils sont définis
public fn fixpoint_class_tags_distinct() -> Bool            // §16   — Banach/Tarski/Adamek/Custom distincts
```

Chacune s’évalue à `true` sur une implémentation correcte ; le test de
broche inter-côtés les exerce.

### 3.2 Broches dans `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool
public fn modal_temporal_disjoint() -> Bool
public fn time_counterfactual_branches_isolated() -> Bool
public fn adjunction_mirror_symmetry() -> Bool
```

### 3.3 Broches dans `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool   // 40 (32 de base + bande 8 CVE-AH)
public fn corpus_invariant_roster_size_invariant() -> Bool  // 4
public fn arch_module_field_count_invariant() -> Bool    // 13
```


### 3.4 Broches dans `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool      // HoldsBoth est l’unique état stable
public fn empty_invariants_unstable_pin() -> Bool        // liste vide ⇒ instable

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool    // Accepted est l’unique succès
public fn empty_chain_rejected_pin() -> Bool             // chaîne vide rejetée

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool  // vide ⇒ ¬equivalent
public fn agreement_status_disjoint_pin() -> Bool        // Agree / Disagree distincts
```

## 4. Garantie d’alignement inter-côtés {#4-cross-side-alignment-guarantee}

Les assistants côté Verum reflètent les calculs côté Rust dans
`verum_kernel::arch::*`. Toute dérive brise le vérificateur de types
architecturaux, si bien que [`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
broche les deux côtés — nombres de variantes, chaînes d’étiquettes, présence
des assistants — et fait échouer la CI à la moindre divergence.

## 5. Pourquoi les assistants sont des données pures {#5-why-the-helpers-are-pure-data}

Une propriété est *décidable sur des données pures* si son évaluation ne
requiert que les valeurs de l’entrée — aucun état du noyau, aucune FFI,
aucun solveur SMT, aucun parcours d’AST au-delà de l’entrée elle-même.
Les assistants ci-dessus satisfont tous ce critère :

- `lifecycle_rank` effectue un filtrage sur la variante — 9 branches, temps constant.
- `stratum_is_admissible` effectue un filtrage sur la variante — 4 branches.
- `foundation_directly_subsumed_by` effectue un filtrage sur la paire —
  analyse de cas finie.
- `tier_compatible_with` suit essentiellement la même forme avec un
  parcours interne borné `tier_list_contains`.
- `cve_closure_degree` compte les discriminants `Some` sur un
  enregistrement à trois champs.
- `time_point_precedes` effectue un filtrage sur la paire — les futurs
  ramifiés sont explicitement incomparables.

Ce qui n’est *pas* une donnée pure :

- **Inférence de flux de capacités.** Déterminer l’ensemble de capacités
  qu’un corps de fonction exerce réellement exige de parcourir l’AST typé.
  Cela reste dans le noyau (AP-001 CapabilityEscalation).
- **Vérification des invariants de frontière.** Savoir si le code effectif de
  passage de messages du cog préserve les invariants déclarés est une
  propriété au niveau du corps, et non au niveau de la Shape.
- **Détection de cycles dans le graphe de composition.** Exige la vue
  complète du graphe de modules, pas une Shape isolée.

Ces éléments demeurent des axiomes `@kernel_discharge(...)`. La discipline :
*si* une propriété est décidable à partir des seuls types de surface, elle
devient une `public fn` ; sinon, elle reste un axiome de décharge noyau.

## 6. Attributs typés auxiliaires {#6-auxiliary-typed-attributes}

Au-delà de `@arch_module(...)`, la surface ATS-V fournit quatre attributs
typés auxiliaires qui complètent le porteur principal par des annotations
ciblées et orthogonales. Tous quatre utilisent la même forme grammaticale
générique `attribute_args = named_arg_list` — aucune nouvelle production
grammaticale n’a été introduite. L’analyseur syntaxique du noyau répartit
selon le nom d’attribut via des fonctions dédiées dans `arch_parse.rs`.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Lève l’interdiction AP-004 TierMixing pour la fonction annotée. Un pont
n’élimine pas le coût de la transition inter-niveaux ; il déclare
simplement qu’elle est intentionnelle. Le moteur d’exécution insère la
transition appropriée (appel Interp depuis Aot, lancement GPU depuis Aot,
etc.) au site d’appel, et la chronique d’audit consigne chaque pont pour
revue.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ()
```

Le type côté noyau est `verum_kernel::arch::BridgeTier` ; l’analyseur
syntaxique est `verum_kernel::arch_parse::parse_bridge_tier`. Un pont
sans effet (`from == to`) est syntaxiquement analysable mais signalé par
le vérificateur de types architecturaux.

### 6.2 `@deterministic` {#6-2-deterministic}

Attribut marqueur (sans arguments) déclarant qu’une fonction doit produire
une sortie identique pour des entrées identiques entre exécutions, hôtes
et domaines d’horloge. Exploité par AP-015 DeterministicViolation : les
invocations de primitives non déterministes (Random, SystemTime,
FilesystemMtime, réseau) dans la fonction marquée lèvent la violation.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32
```

Le déterminisme est le fondement de la vérification par rejeu et des tests DST.

### 6.3 `@mtac_decision { point, by_observer, proposition, modality }` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Attache une assertion typée du calcul architectural modal-temporel (MTAC)
à une fonction ou à un cog. Chaque MtacDecision est un engagement
architectural daté, attesté par un observateur et typé modalement —
l’unité d’enregistrement historique dans le corpus MTAC.

```verum
@mtac_decision {
    point: TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality: ModalAssertion.Necessity,
}
public fn checkout_payment(amount: Money) -> Result<...>
```

Les quatre champs sont obligatoires ; l’omission de l’un d’eux lève
`ArchParseError::MissingRequired`. La phase ATS-V enregistre l’assertion
pour les vérifications d’anti-patrons MTAC (AP-027 TemporalInconsistency,
AP-028 CounterfactualBrittleness, AP-031 PhantomEvolution).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Attribut de portée pour les invariants inter-cogs. Là où `@arch_module(...)`
décrit la Shape d’un cog unique, `@arch_corpus(...)` décrit des propriétés
valables sur l’ensemble du corpus.

```verum
@arch_corpus(
    invariants: [
        CorpusInvariant.NoCircularDependencies,
        CorpusInvariant.FoundationConsistency,
        CorpusInvariant.NoLAbsClaim,
        CorpusInvariant.CapabilityClosure,
    ],
    foundation_bridges: [
        ("legacy.zfc_module", "zfc_to_hott_bridge_corpus"),
    ],
)
module my_app.corpus_root;
```

Les deux champs sont optionnels ; s’ils sont omis, les valeurs par défaut
sont « utiliser la liste canonique des 4 invariants » / « aucun pont déclaré ».
Les déclarations `foundation_bridges` suppriment AP-005 FoundationDrift
pour les paires nommées.

## 7. Étiquette de fondation — convention d’usage {#7-foundation-tag-usage-convention}

L’énumération `Foundation` possède sept habitants, mais un seul
(`ZfcTwoInacc`) est activement utilisé dans le corpus. Ce n’est **pas un
oubli** — les autres ont un rôle précis défini par la métathéorie.

| Étiquette | Quand l’utiliser |
|---|---|
| `Foundation.ZfcTwoInacc` | **PAR DÉFAUT.** Le source `.vr` du cog est implémenté dans la métathéorie standard de Verum (ZFC + 2 fortement inaccessibles). Chaque cog actuel de `core/` utilise cette étiquette, y compris `core/math/hott.vr` et `core/math/cubical.vr` qui EXPOSENT des primitives HoTT/cubiques mais sont eux-mêmes implémentés en ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **RÉSERVÉES.** Pour de futurs cogs dont la SÉMANTIQUE du source `.vr` requiert la fondation nommée pour être valide — c’est-à-dire des cogs qui (a) utilisent des constructions propres à cette fondation (par ex. l’univalence comme égalité définitionnelle, et non comme axiome), et (b) possèdent des prédicats de raffinement dont la valeur de vérité dépend des axiomes propres de cette fondation. Aucun cog de ce type n’existe dans le corpus actuel ; les variantes sont conservées pour le graphe de subsomption (`foundation_directly_subsumed_by`) et pour l’extensibilité future. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Pour les fondations définies par l’utilisateur et admises via le mécanisme d’enregistrement `@framework(corpus, ...)`. |

**Broche architecturale (AP-023 FoundationForgery)** : étiqueter un cog
avec `Foundation.Hott` (ou toute variante autre que ZfcTwoInacc) alors
que le source `.vr` est en réalité implémenté en ZFC constitue en soi un
défaut. Le vérificateur de types architecturaux lève AP-023 dans ce cas —
la fondation déclarée ne correspond pas aux axiomes cités.

L’étiquette `Foundation.ZfcTwoInacc` s’applique donc à juste titre à
`core/math/hott.vr` (et aux modules apparentés) parce que l’implémentation
est valide dans ZFC ; les cogs en aval CITANT des axiomes HoTT via des
annotations `@framework(hott, "...")` ne changent rien à cela — ils ajoutent
simplement des métadonnées de citation pour l’audit de la frontière de confiance.

## 8. Note de migration — `Tier::TierCheck` → `Tier::Check` {#8-migration-note-tier-tiercheck-tier-check}

Des versions antérieures de `core.architecture.types.Tier` exposaient une
variante nommée `TierCheck`. L’analyseur syntaxique côté noyau dans
`verum_kernel::arch_parse` n’accepte que le nom nu `Check`
(correspondant à la variante `Tier::Check` de l’énumération Rust). Le code
écrit sous la forme `@arch_module(at_tier = Tier.TierCheck)` ne compilait donc
jamais — l’analyseur levait `UnknownVariant{kind: "Tier", value:
"TierCheck"}`.

La variante a été renommée `Tier.Check` pour correspondre à l’analyseur.
Le test de broche inter-côtés vérifie désormais que les deux côtés
utilisent le même identifiant. Si vous avez du code existant qui référence
`Tier.TierCheck`, renommez-le en `Tier.Check`.
