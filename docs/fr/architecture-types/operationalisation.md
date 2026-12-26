---
sidebar_position: 90
title: "Opérationnalisation — assistants sur données pures et épingles de sûreté"
description: "Comment les concepts méthodologiques d’ATS-V sont exposés en tant que `public fn` côté Verum : rangs de cycle de vie, admissibilité de strate, subsomption de fondation, classifications modales et répertoires d’observateurs, ainsi que la discipline des épingles de sûreté qui détecte toute dérive avant la CI."
slug: "/fr/docs/architecture-types/operationalisation"
locale: "fr"
canonicalId: "architecture-types/operationalisation"
canonicalSha256: "e55a4e7ba32d2714"
---

# Opérationnalisation — assistants sur données pures et épingles de sûreté {#operationalisation-pure-data-helpers-and-soundness-pins}

ATS-V s’articule en trois couches :

1. **Surface déclarative** — `@arch_module(...)`, `Capability`,
   `Lifecycle`, … la syntaxe que les cogs utilisent pour s’annoter eux-mêmes.
2. **Opérationnalisation** — assistants `public fn` dans des fichiers `.vr`
   qui calculent des propriétés méthodologiquement significatives à partir des
   types de surface : `lifecycle_rank`, `tier_compatible_with`,
   `foundation_directly_subsumed_by`, …
3. **Décharge noyau** — axiomes `@kernel_discharge(...)` pour les
   invariants que la surface déclarative ne peut décider localement
   (inférence de flux de capacités, analyse au niveau du corps, vérification
   formelle automatisée).

Cette page recense la surface de la couche 2 ainsi que les **épingles de
sûreté** (*soundness pins*) — des fonctions côté Verum qui détectent
toute dérive entre les assistants eux-mêmes.

## 1. Pourquoi une troisième couche {#1-why-a-third-layer}

Une propriété décidable à partir des seuls types de surface — comme
`lifecycle_rank`, une expression `match` à neuf branches — n’a pas sa
place derrière un axiome du noyau. Dissimuler des calculs sur données pures
derrière la FFI brise trois choses :

1. **Découvrabilité.** Le LSP ne peut pas compléter des champs que l’éditeur
   ne peut pas évaluer. `@arch_module(lifecycle: …)` doit permettre à
   l’éditeur de calculer le rang en ligne.
2. **Preuves côté Verum.** Les théorèmes portant sur l’ordre du cycle de vie,
   la subsomption de fondation, etc. exigent des prédicats Verum, et non
   des fonctions Rust.
3. **Dérive inter-côtés.** Sans équivalent côté Verum, il n’y a rien
   à quoi comparer — la fonction Rust devient silencieusement
   la source de vérité.

La couche d’opérationnalisation corrige cela : les assistants résident dans
des fichiers `.vr` à côté de leurs types ; les cogs prouvent des propriétés
sur eux ; le test d’épinglage inter-côtés compare les deux côtés.

## 2. Assistants exposés par `core.architecture` {#2-helpers-exposed-by-core-architecture}

### 2.1 `core.architecture.types` {#2-1-core-architecture-types}

| Assistant | Type | Rôle |
|---|---|---|
| `expiration_after_duration(d)`          | `&Duration → ExpirationPolicy`       | Constructeur ergonomique `AfterDuration(d.as_millis())`. |
| `expiration_at_seconds(unix_seconds)`   | `Int → ExpirationPolicy`             | Constructeur ergonomique `AtUnixTime(unix_seconds)`. |
| `capability_time_bounded(d)`            | `&Duration → Capability`             | Constructeur ergonomique `Capability.TimeBound(...)`. |
| `capability_spawn_structured()` / `_detached()` / `_deadlined(d)` | `() / &Duration → Capability` | Constructeurs ergonomiques `Capability.Spawn(...)`. |
| `capability_persist_database(tag)` / `_disk(path)` / `_log(topic)` | `Text → Capability` | Constructeurs ergonomiques `Capability.Persist(...)`. |
| `capability_http_inbound()` / `_http2_inbound()` / `_http3_inbound()` / `_http_outbound()` / `_grpc_inbound()` / `_websocket_inbound()` | `() → Capability` | Constructeurs ergonomiques `Capability.Network(...)` (6 fonctions). |
| `tier_tag(t)`                          | `Tier → Text`                        | Étiquette stable à jeton unique pour le JSON d’audit. |
| `tier_compatible_with(a, b)`           | `Tier → Tier → Bool`                 | Compatibilité appelant-appelé — identité, appartenance à l’ensemble `MultiTier` ou pont explicite (`Check` est incompatible avec les niveaux exécutables). |
| `stratum_tag(s)`                       | `MsfsStratum → Text`                 | Étiquette d’audit stable. |
| `stratum_is_admissible(s)`             | `MsfsStratum → Bool`                 | Vrai ssi `s ≠ LAbs` (fermeture de frontière α AFN-T). |
| `foundation_tag(f)`                    | `Foundation → Text`                  | Étiquette d’audit stable. |
| `foundation_directly_subsumed_by(a, b)`| `Foundation → Foundation → Bool`     | Réflexive + inclusions canoniques : `Mltt → Cic`, `Hott → Cubical`. |
| `lifecycle_tag(lc)`                    | `Lifecycle → Text`                   | Étiquette d’audit stable. |
| `lifecycle_cve_glyph(lc)`              | `Lifecycle → Text`                   | Glyphe CVE à caractère unique (`H`, `P`, `D`, `C`, `T`, `I`, `✗`, `O`, plus l’historique `Plan`). |
| `lifecycle_rank(lc)`                   | `Lifecycle → Int`                    | Ordre partiel de rang pour `AP-009 LifecycleRegression`. |
| `lifecycle_is_mature_corpus_forbidden` | `Lifecycle → Bool`                   | Vrai ssi le cycle de vie est `[I]` Interpretation (interdit dans un corpus mature). |
| `executability_sense_tag(s)`           | `ExecutabilitySense → Text`          | Étiquette stable pour les trois sens §2.3.0 (`structural_readiness` est canonique pour E). |
| `executability_sense_is_canonical_e(s)`| `ExecutabilitySense → Bool`          | Vrai ssi le sens correspond au contenu canonique de CVE-E (uniquement `StructuralReadiness`). |
| `cognitive_substrate_tag(s)`           | `CognitiveSubstrate → Text`          | Étiquette stable pour les variantes de substrat §1.5. |
| `cognitive_substrate_default()`        | `() → CognitiveSubstrate`            | Valeur par défaut pour les annotations ATS-V : `AnalyticDecompositional`. |
| `formal_anchoring_tag(a)`              | `FormalAnchoring → Text`             | Étiquette stable pour les variantes d’ancrage §4.5. |
| `formal_anchoring_default()`           | `() → FormalAnchoring`               | Valeur par défaut pour les artefacts natifs Verum : `CurryHowardLawvere`. |
| `cve_threshold_k_tag(t)`               | `CveThresholdK → Text`               | Étiquette stable pour le seuil K dans le `Purpose` déclaré. |
| `cve_threshold_v_tag(t)`               | `CveThresholdV → Text`               | Étiquette stable pour le seuil V. |
| `cve_threshold_e_tag(t)`               | `CveThresholdE → Text`               | Étiquette stable pour le seuil E (au sens `StructuralReadiness`). |
| `purpose_default()`                    | `() → Purpose`                       | Finalité non spécifiée par défaut ; les cogs en mode strict `[T]` DEVRAIENT la surcharger. |
| `defect_kind_tag(k)`                   | `DefectKind → Text`                  | Étiquette stable pour la sorte de défaut architectural §20.4. |
| `resolution_tag(r)`                    | `Resolution → Text`                  | Étiquette stable pour le chemin de résolution §20.4. |
| `fixpoint_class_banach()` / `_tarski()` / `_adamek()` / `_custom_fixpoint(citation)` | `() / Text → FixpointClass` | Constructeurs intelligents pour les classes de point fixe par propriété universelle. |
| `fixpoint_class_tag(f)`                | `FixpointClass → Text`               | Étiquette stable pour la classe de point fixe §16 (`banach` / `tarski` / `adamek` / `custom_fixpoint`). |
| `fixpoint_class_is_canonical(f)`       | `FixpointClass → Bool`               | Vrai ssi `Banach`, `Tarski` ou `Adamek`. |
| `self_reference_witness_unspecified()` | `() → SelfReferenceWitness`          | Constructeur par défaut (tests uniquement) ; les cogs de production DEVRAIENT fournir des chemins `operator`/`fixed_point` concrets. |
| `shape_declarations_empty()`           | `() → ShapeDeclarations`             | Enregistrement de déclarations vide ; valeurs par défaut renseignées au moment de l’audit. |
| `cve_closure_degree(cve)`              | `CveClosure → Int`                   | 0..=3 — nombre d’axes CVE présents. |
| `cve_closure_is_fully_closed(cve)`     | `CveClosure → Bool`                  | Vrai ssi les trois axes sont présents. |
| `cve_axis_mode_tag(m)`                 | `CveAxisMode → Text`                 | Étiquette stable (`positive` / `partial` / `absent`). |
| `seven_configurations_closure_witness(c, v, e)` | `CveAxisMode³ → Text`       | Table de migration totale à 27 branches de `CveAxisMode³` vers les glyphes CVE productifs. |
| `verify_strategy_tag(s)`               | `VerifyStrategy → Text`              | Étiquette d’audit stable. |
| `verify_strategy_rank(s)`              | `VerifyStrategy → Int`               | Ordre strict sur l’échelle ν de Diakrisis (`Runtime=0` .. `Synthesize=8`). |
| `capability_tag(c)`                    | `Capability → Text`                  | Étiquette d’audit stable. |
| `capability_schema_inferred_default()` | `() → CapabilitySchema`              | Schéma conservatif pour les capacités Custom non résolues. |
| `shape_default_for_unannotated()`      | `() → ModuleShape`                   | `ModuleShape` vide (triviale) pour les cogs sans `@arch_module`. |

### 2.2 `core.architecture.mtac` {#2-2-core-architecture-mtac}

| Assistant | Type | Rôle |
|---|---|---|
| `time_point_tag(tp)`               | `TimePoint → Text`               | Étiquette d’audit stable. |
| `time_point_precedes(a, b)`        | `TimePoint → TimePoint → Bool`   | Ordre partiel chronologique ; `false` pour les paires incomparables. |
| `decision_is_resolved(d)`          | `Decision → Bool`                | Vrai ssi `d.chosen` vaut `Maybe.Some(_)`. |
| `observer_tag(o)`                  | `Observer → Text`                | Étiquette d’audit stable. |
| `observer_full_canonical_roster()` | `() → List<Observer>`            | Le répertoire canonique des 5 observateurs (`EndUser` / `PeerCog` / `Stakeholder` / `Auditor` / `Adversary`). |
| `modal_assertion_tag(m)`           | `ModalAssertion → Text`          | Étiquette d’audit stable. |
| `modal_is_temporal(m)`             | `ModalAssertion → Bool`          | Vrai ssi `Eventually` / `Always` / `Until`. |
| `modal_is_modal(m)`                | `ModalAssertion → Bool`          | Vrai ssi `Necessity` / `Possibility`. |
| `arch_proposition_tag(p)`          | `ArchProposition → Text`         | Étiquette d’audit stable. |
| `adjunction_witness_is_adjoint_of` | `AdjunctionWitness → AdjunctionWitness → Bool` | Égalité miroir des paires `(forward_name, backward_name)`. |

### 2.3 `core.architecture.anti_patterns` {#2-3-core-architecture-antipatterns}

| Assistant | Type | Rôle |
|---|---|---|
| `anti_pattern_code_str(c)`        | `AntiPatternCode → Text`         | Code RFC stable `ATS-V-AP-NNN`. |
| `anti_pattern_name(c)`            | `AntiPatternCode → Text`         | Nom court canonique. |
| `anti_pattern_full_roster()`      | `() → List<AntiPatternCode>`     | L’ensemble des 46 codes (`AP-001`..`AP-046`) pour les parcours à l’exécution. |
| `anti_pattern_is_proof_honesty(c)`| `AntiPatternCode → Bool`         | Vrai ssi `c` appartient à la bande d’honnêteté des preuves (`AP-041`..`AP-046`). |
| `severity_tag(s)`                 | `Severity → Text`                | Étiquette d’audit stable. |
| `diagnostic_context_default()`    | `() → DiagnosticContext`         | Initialisation par défaut du contexte fourni par l’appelant. |

### 2.4 `core.architecture.composition` {#2-4-core-architecture-composition}

| Assistant | Type | Rôle |
|---|---|---|
| `composition_result_is_composed(r)`     | `CompositionResult → Bool` | Vrai ssi la composition a réussi. |
| `composition_result_tag(r)`             | `CompositionResult → Text` | Étiquette d’audit stable (`composed` ou `rejected`). |
| `composition_result_violation_count(r)` | `CompositionResult → Int`  | Nombre de violations dans un résultat `Rejected`. |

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
| `arch_module_canonical_fields()`       | `() → List<Text>`              | Les 13 noms de champs de base épinglés de `@arch_module(...)`. |
| `arch_module_field_count_invariant()`  | `() → Bool`                    | Épingle : la taille du répertoire de base est exactement 13. |

`core.architecture.parse.ArchParseError` expose les 5 variantes d’erreur Verum
canoniques (`UnknownField`, `InvalidValue`, `MissingRequired`,
`UnknownVariant`, `NotAnArchModuleAttribute`) et implémente `Display`,
`Debug`, `PartialEq` et `Eq` (tandis que
`verum_kernel::arch_parse::ArchParseError` ajoute une 6e variante
`DuplicateDeclaration` propre au noyau pour les déclarations ou champs
répétés).

Outre les 13 noms de champs de base épinglés (`exposes`, `requires`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`, `lifecycle`,
`cve_closure_C`, `cve_closure_V_strategy`, `cve_closure_E`, `composes_with`,
`strict`), `verum_kernel::arch_parse::parse_arch_module` accepte les champs
d’enregistrement `declarations` (`ShapeDeclarations`) et `cve_closure`
(`CveClosure`, équivalent aux trois champs plats `cve_closure_*`).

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
| `observation_observer_tag(o)`             | `ShapeObservation → Text`         | Étiquette stable de sorte d’observateur pour la projection de `Shape`. |
| `agreement_status_tag(s)`                 | `AgreementStatus → Text`          | Étiquette d’audit stable. |
| `all_agreements_agree(agreements)`        | `List<ObserverAgreement> → Bool`  | Vrai ssi chaque entrée vaut `Agree`. |
| `count_disagreements(agreements)`         | `List<ObserverAgreement> → Int`   | Miroir de `YonedaVerdict.disagreement_count`. |
| `yoneda_verdict_equivalent_predicate(v)`  | `&YonedaVerdict → Bool`           | `verdict.equivalent` est valide ssi la liste est non vide ET tous les accords valent `Agree`. La fermeture AT-3 exige en outre le répertoire canonique complet des 5 observateurs. |

## 3. Épingles de sûreté {#3-soundness-pins}

Une **épingle de sûreté** est une fonction côté Verum qui affirme une
propriété non triviale des assistants, dérivable à partir des seuls
assistants. Les épingles servent de spécification exécutable — elles échouent
bruyamment si les implémentations des assistants dérivent de leur contrat, et
constituent le socle naturel de preuves plus fortes au niveau Verum.

### 3.1 Épingles dans `core.architecture.types` {#3-1-pins-in-core-architecture-types}

```verum
public fn lifecycle_rank_strict_order_holds() -> Bool;
public fn stratum_l_abs_unique_inadmissible() -> Bool;
public fn foundation_canonical_inclusions_hold() -> Bool;
public fn tier_check_runs_nothing() -> Bool;
// Primitives de spécification CVE-architecture (fermeture AP-033..AP-040)
public fn executability_sense_canonical_unique() -> Bool;   // §2.3.0 — uniquement StructuralReadiness
public fn cognitive_substrate_default_is_analytic() -> Bool; // §1.5 — AnalyticDecompositional
public fn formal_anchoring_default_is_chl() -> Bool;         // §4.5 — CurryHowardLawvere
public fn purpose_default_is_complete() -> Bool;             // §14.6 — les trois seuils sont définis
public fn fixpoint_class_tags_distinct() -> Bool;            // §16   — Banach/Tarski/Adamek/Custom distincts
public fn fixpoint_class_canonical_triples() -> Bool;        // §16   — constructeurs intelligents canoniques
public fn seven_configurations_closure_exhaustive() -> Bool; // clôture 27 cellules CveAxisMode³
```

Chacune s’évalue à `true` sur une implémentation correcte ; le test
d’épinglage inter-côtés les exerce.

### 3.2 Épingles dans `core.architecture.mtac` {#3-2-pins-in-core-architecture-mtac}

```verum
public fn observer_roster_size_invariant() -> Bool;
public fn modal_temporal_disjoint() -> Bool;
public fn time_counterfactual_branches_isolated() -> Bool;
public fn adjunction_mirror_symmetry() -> Bool;
```

### 3.3 Épingles dans `core.architecture.anti_patterns` / `corpus` / `parse` {#3-3-pins-in-core-architecture-antipatterns-corpus-parse}

```verum
public fn anti_pattern_roster_size_invariant() -> Bool;   // 46 (32 de base + 8 CVE-AH + 6 honnêteté des preuves)
public fn corpus_invariant_roster_size_invariant() -> Bool;  // 4
public fn arch_module_field_count_invariant() -> Bool;    // 13
```

### 3.4 Épingles dans `core.architecture.counterfactual` / `adjunction` / `yoneda` {#3-4-pins-in-core-architecture-counterfactual-adjunction-yoneda}

```verum
// counterfactual.vr
public fn invariant_status_uniqueness_pin() -> Bool;      // HoldsBoth est l'unique état stable
public fn empty_invariants_unstable_pin() -> Bool;        // liste vide => instable

// adjunction.vr
public fn verdict_acceptance_uniqueness_pin() -> Bool;    // Accepted est l'unique succès
public fn empty_chain_rejected_pin() -> Bool;             // chaîne vide rejetée

// yoneda.vr
public fn empty_agreements_not_equivalent_pin() -> Bool;  // vide => non équivalent
public fn agreement_status_disjoint_pin() -> Bool;        // Agree / Disagree distincts
```

## 4. Garantie d’alignement inter-côtés {#4-cross-side-alignment-guarantee}

Les assistants côté Verum reflètent les calculs côté Rust dans
`verum_kernel::arch::*`. Toute dérive brise le vérificateur de types
architecturaux, si bien que
[`crates/verum_kernel/tests/k_arch_v_alignment.rs`](./cross-side-pin.md)
épingle les deux côtés — nombres de variantes, chaînes d’étiquettes, présence
des assistants — et fait échouer la CI à la moindre divergence.

## 5. Pourquoi les assistants sont des données pures {#5-why-the-helpers-are-pure-data}

Une propriété est *décidable sur des données pures* si son évaluation ne
requiert que les valeurs de l’entrée — aucun état du noyau, aucune FFI,
aucun solveur de vérification, aucun parcours d’AST au-delà de l’entrée
elle-même. Les assistants ci-dessus satisfont tous ce critère :

- `lifecycle_rank` effectue un filtrage sur la variante — 9 branches, temps constant.
- `stratum_is_admissible` effectue un filtrage sur la variante — 4 branches.
- `foundation_directly_subsumed_by` effectue un filtrage sur la paire —
  analyse de cas finie.
- `tier_compatible_with` suit essentiellement la même forme avec un
  parcours interne borné `tier_list_contains`.
- `cve_closure_degree` compte les discriminants `Maybe.Some` sur un
  enregistrement à trois champs.
- `time_point_precedes` effectue un filtrage sur la paire — les futurs
  ramifiés sont explicitement incomparables.

Ce qui n’est *pas* une donnée pure :

- **Inférence de flux de capacités.** Déterminer l’ensemble de capacités
  qu’un corps de fonction exerce réellement exige de parcourir l’AST typé.
  Cela reste dans le noyau et la phase ATS-V du compilateur
  (`AP-001 CapabilityEscalation`).
- **Vérification des invariants de frontière.** Savoir si le code effectif de
  passage de messages du cog préserve les invariants déclarés est une
  propriété au niveau du corps, et non au niveau de la `Shape`.
- **Détection de cycles dans le graphe de composition.** Exige la vue
  complète du graphe de modules, pas une `Shape` isolée.

Ces éléments demeurent des axiomes `@kernel_discharge(...)`. La discipline :
*si* une propriété est décidable à partir des seuls types de surface, elle
devient une `public fn` ; sinon, elle reste un axiome de décharge noyau.

## 6. Attributs typés auxiliaires {#6-auxiliary-typed-attributes}

Au-delà de `@arch_module(...)`, `verum_kernel::arch_parse` fournit des
analyseurs pour quatre attributs typés auxiliaires qui complètent le porteur
principal par des annotations ciblées et orthogonales. Tous quatre utilisent
la grammaire standard des attributs Verum (`@name` ou `@name(...)` avec
`named_arg_list`) — aucune nouvelle production grammaticale n’a été introduite.

### 6.1 `@bridge_tier(from: Tier.X, to: Tier.Y)` {#6-1-bridgetier-from-tier-x-to-tier-y}

Lève l’interdiction `AP-004 TierMixing` pour la fonction annotée. Un pont
n’élimine pas le coût de la transition inter-niveaux ; il la déclare
intentionnelle afin que la chronique d’audit puisse consigner chaque
transition inter-niveaux pour revue.

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump_for_debug(tx: Tx) -> ();
```

Le type côté noyau est `verum_kernel::arch::BridgeTier` ; l’analyseur
syntaxique est `verum_kernel::arch_parse::parse_bridge_tier`. Un pont
sans effet (`from == to`) est syntaxiquement analysable mais signalé par
le vérificateur architectural.

### 6.2 `@deterministic` {#6-2-deterministic}

Attribut marqueur (sans arguments) déclarant qu’une fonction doit produire
une sortie identique pour des entrées identiques entre exécutions, hôtes
et domaines d’horloge. Exploité par `AP-015 DeterministicViolation` : les
invocations de primitives non déterministes (`Random`, horloge système,
métadonnées du système de fichiers, réseau) dans la fonction marquée lèvent
la violation.

```verum
@deterministic
public fn hash_block(block: &Block) -> Bytes32;
```

Analysé par `verum_kernel::arch_parse::parse_deterministic` (les arguments
sont rejetés avec `ArchParseError.InvalidValue`). Le déterminisme est le
fondement de la vérification par rejeu et des tests de simulation déterministe.

### 6.3 `@mtac_decision(point, by_observer, proposition, modality)` {#6-3-mtacdecision-point-byobserver-proposition-modality}

Attache une assertion typée du calcul architectural modal-temporel (MTAC)
à une fonction ou à un cog via
`verum_kernel::arch_parse::parse_mtac_decision`. Chaque `MtacDecisionAttr` est
un engagement architectural indexé dans le temps, attesté par un observateur
et typé modalement.

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Necessity,
)
public fn checkout_payment(amount: Money) -> Result<Receipt, Error>;
```

Les quatre champs sont obligatoires ; l’omission de l’un d’eux lève
`ArchParseError.MissingRequired`. L’analyseur d’attributs accepte les
graphies de variantes sans paramètres (`TimePoint.Now`, les cinq variantes
canoniques d’`Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged`, ainsi que les six modalités MAL `Necessity`,
`Possibility`, `Eventually`, `Always`, `Until`, `Counterfactual` /
`CounterfactualImpl`).

### 6.4 `@arch_corpus(invariants, foundation_bridges)` {#6-4-archcorpus-invariants-foundationbridges}

Attribut de portée pour les invariants inter-cogs, analysé par
`verum_kernel::arch_parse::parse_arch_corpus`. Là où `@arch_module(...)`
décrit la `Shape` d’un cog unique, `@arch_corpus(...)` décrit des propriétés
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

Les deux champs sont optionnels ; les champs omis prennent par défaut le
répertoire canonique à 4 invariants et aucun pont déclaré. Les déclarations
`foundation_bridges` autorisent la composition inter-fondations pour les
paires nommées (évitant `AP-005 FoundationDrift`).

## 7. Étiquette de fondation — convention d’usage {#7-foundation-tag-usage-convention}

L’énumération `Foundation` possède sept habitants, avec `ZfcTwoInacc` comme
valeur par défaut active dans le corpus de la bibliothèque standard. Les
autres variantes ont des rôles précis définis par la métathéorie :

| Étiquette | Quand l’utiliser |
|---|---|
| `Foundation.ZfcTwoInacc` | **PAR DÉFAUT.** Le source `.vr` du cog est implémenté dans la métathéorie standard de Verum (ZFC + 2 fortement inaccessibles). Les cogs de la bibliothèque standard utilisent cette étiquette, y compris `core/math/hott.vr` et `core/math/cubical.vr`, qui exposent des primitives HoTT/cubiques mais sont eux-mêmes implémentés en ZFC. |
| `Foundation.Hott`, `.Cubical`, `.Mltt`, `.Cic`, `.Eff` | **RÉSERVÉES.** Pour les cogs dont la sémantique du source `.vr` requiert la fondation nommée pour être valide — c’est-à-dire les cogs qui (a) utilisent des constructions propres à cette fondation (par ex. l’univalence comme égalité définitionnelle, et non comme axiome), et (b) possèdent des prédicats de raffinement dont la valeur de vérité dépend des axiomes propres de cette fondation. Conservées pour le graphe de subsomption (`foundation_directly_subsumed_by`) et l’extensibilité multi-fondations. |
| `Foundation.CustomFoundation(name, framework_corpus)` | Pour les fondations définies par l’utilisateur et admises via le mécanisme d’enregistrement `@framework(corpus, ...)`. |

**Épingle architecturale (`AP-023 FoundationForgery`)** : étiqueter un cog
avec `Foundation.Hott` (ou toute variante autre que `ZfcTwoInacc`) alors
que le source `.vr` est en réalité implémenté en ZFC constitue en soi un
défaut. Le vérificateur architectural lève `AP-023` lorsque la fondation
déclarée ne correspond pas aux axiomes cités.

L’étiquette `Foundation.ZfcTwoInacc` s’applique donc à juste titre à
`core/math/hott.vr` (et aux modules apparentés) parce que l’implémentation
est valide dans ZFC ; les cogs en aval citant des axiomes HoTT via des
annotations `@framework(hott, "...")` ne changent rien à cela — ils ajoutent
des métadonnées de citation pour l’audit de la frontière de confiance.

## 8. Note sur le nommage des variantes — `Tier.Check` {#8-variant-naming-note-tier-check}

`core.architecture.types.Tier` et `verum_kernel::arch::Tier` nomment tous
deux `Check` (et non `TierCheck`) le niveau d’exécution limité à la
vérification de types. L’analyseur du noyau
`verum_kernel::arch_parse::parse_tier` accepte `Tier.Check` dans
`@arch_module(at_tier: Tier.Check)` et rejette `Tier.TierCheck` avec
`ArchParseError.UnknownVariant { kind: "Tier", value: "TierCheck" }`. Le test d’alignement
inter-côtés `pin_tier_variants_aligned` impose que les deux côtés conservent
l’identifiant `Check`.
