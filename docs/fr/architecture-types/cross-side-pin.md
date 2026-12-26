---
sidebar_position: 92
title: "Alignement inter-côtés — tests d’épinglage noyau ↔ Verum"
description: "Comment les déclarations côté Verum `core.architecture.*` restent alignées avec les énumérations, structures et assistants côté Rust `verum_kernel::arch*`. Discipline d’épinglage, détection de dérive et inventaire bidirectionnel complet."
slug: "/fr/docs/architecture-types/cross-side-pin"
locale: "fr"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Alignement inter-côtés — tests d’épinglage noyau ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V répartit son implémentation entre deux côtés :

- Le **côté Verum** (`core/architecture/*.vr`) est la surface que les
  cogs voient lorsqu’ils écrivent `@arch_module(...)` et des assistants
  d’analyse sur données pures : types, variantes, fonctions d’assistance
  et axiomes `@kernel_discharge(...)`.
- Le **côté noyau** (`crates/verum_kernel/src/arch*.rs`) est
  l’implémentation Rust qui analyse `@arch_module(...)`, construit les
  `Shape`, exécute le catalogue à 46 motifs (`AP-001`..`AP-046`) et
  décharge les invariants architecturaux via des intrinsèques.

Les deux côtés doivent concorder. L’analyseur syntaxique accepte la
chaîne de variante `"Check"` pour construire `verum_kernel::arch::Tier::Check` ; si le type
côté Verum était nommé `Tier.TierCheck`, aucun cog ne pourrait produire
une déclaration analysable. La suite de tests d’épinglage inter-côtés
élimine cette catégorie de dérive silencieuse.

## 1. Ce qui reste synchronisé {#1-what-stays-in-sync}

La discipline d’épinglage couvre **chaque variante partagée, chaque
étiquette de variante, chaque fonction d’assistance épinglée, chaque
taille de répertoire et chaque code RFC stable** du système de types
architecturaux. Voir §10 pour l’inventaire bidirectionnel complet à
travers tous les modules `core/architecture/*.vr` et
`crates/verum_kernel/src/arch*.rs`.

### 1.1 Primitives de capacité / frontière {#1-1-capability-boundary-primitives}

| Élément | Côté Verum | Côté noyau | Forme / variantes |
|---|---|---|---|
| `Capability` | `core.architecture.types.Capability` | `verum_kernel::arch::Capability` | 9 |
| `ResourceTag` | `core.architecture.types.ResourceTag` | `verum_kernel::arch::ResourceTag` | 7 |
| `ExecTarget` | `core.architecture.types.ExecTarget` | `verum_kernel::arch::ExecTarget` | 4 |
| `PrivilegeRealm` | `core.architecture.types.PrivilegeRealm` | `verum_kernel::arch::PrivilegeRealm` | 4 |
| `TaskLifetime` | `core.architecture.types.TaskLifetime` | `verum_kernel::arch::TaskLifetime` | 3 |
| `ExpirationPolicy` | `core.architecture.types.ExpirationPolicy` | `verum_kernel::arch::ExpirationPolicy` | 3 |
| `PersistenceMedium` | `core.architecture.types.PersistenceMedium` | `verum_kernel::arch::PersistenceMedium` | 3 |
| `NetProtocol` | `core.architecture.types.NetProtocol` | `verum_kernel::arch::NetProtocol` | 12 |
| `NetDirection` | `core.architecture.types.NetDirection` | `verum_kernel::arch::NetDirection` | 3 |
| `Boundary` (enregistrement) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 champs |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 champs |

### 1.2 Cycle de vie / fondation / niveau / strate {#1-2-lifecycle-foundation-tier-stratum}

| Élément | Côté Verum | Côté noyau | Variantes |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 canoniques + 2 historiques) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Primitives CVE (Constructif / Vérifiable / Exécutable) {#1-3-cve-primitives-constructive-verifiable-executable}

| Élément | Côté Verum | Côté noyau | Forme / variantes |
|---|---|---|---|
| `Purpose` (enregistrement) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 champs (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 champs |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 champs (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 champs |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (enregistrement) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 champs |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 champs |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 champs |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Taxonomie des défauts {#1-4-defect-taxonomy}

| Élément | Côté Verum | Côté noyau | Forme / variantes |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 champs |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 champs |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | enregistrement (miroir résumé côté Verum / contexte complet côté noyau) |

### 1.5 Niveau corpus {#1-5-corpus-level}

| Élément | Côté Verum | Côté noyau | Forme / variantes |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | enregistrement |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | enregistrement |

Pour l’analyse syntaxique des attributs, `core.architecture.parse.ArchParseError` reflète les 5 variantes Verum canoniques d’erreur (`UnknownField`, `InvalidValue`, `MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) et implémente `Display`, `Debug`, `PartialEq` et `Eq`, tandis que `verum_kernel::arch_parse::ArchParseError` ajoute une 6e variante propre au noyau `DuplicateDeclaration` pour les déclarations ou champs répétés sans priorité de surcharge implicite.

### 1.6 Alignement des fonctions d’assistance {#1-6-helper-function-alignment}

La suite d’épinglage impose que les méthodes épinglées `tag()` /
`code()` / `rank()` et les prédicats côté noyau disposent d’assistants
`public fn` correspondants côté Verum dans `core/architecture/*.vr` :

- `tier_tag`, `tier_compatible_with`, `stratum_tag`, `stratum_is_admissible`
- `foundation_tag`, `foundation_directly_subsumed_by`
- `lifecycle_tag`, `lifecycle_rank`, `lifecycle_cve_glyph`,
  `lifecycle_is_mature_corpus_forbidden`
- `capability_tag`, `cve_closure_degree`, `cve_closure_is_fully_closed`,
  `verify_strategy_tag`, `verify_strategy_rank`
- `executability_sense_tag`, `executability_sense_is_canonical_e`,
  `executability_sense_canonical_unique`
- `cognitive_substrate_tag`, `cognitive_substrate_default`
- `formal_anchoring_tag`, `formal_anchoring_default`
- `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`,
  `purpose_default`, `shape_declarations_empty`
- `defect_kind_tag`, `resolution_tag`, `self_reference_witness_unspecified`
- `fixpoint_class_tag`, `fixpoint_class_is_canonical`,
  `fixpoint_class_banach`, `fixpoint_class_tarski`,
  `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`,
  `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples`
- `cve_axis_mode_tag`, `seven_configurations_closure_witness`,
  `seven_configurations_closure_exhaustive`
- `anti_pattern_code_str`, `anti_pattern_name`, `anti_pattern_full_roster`
- `corpus_invariant_full_list`, `corpus_invariant_roster_size_invariant`,
  `corpus_invariant_tag`
- `arch_module_canonical_fields`, `arch_module_field_count_invariant`
- `observer_full_canonical_roster`, `observer_roster_size_invariant`,
  `modal_is_temporal`, `modal_is_modal`
- 13 constructeurs ergonomiques de capacités dans
  `core/architecture/types.vr` (`capability_time_bounded`,
  `capability_spawn_structured`, `capability_spawn_detached`,
  `capability_spawn_deadlined`, `capability_persist_database`,
  `capability_persist_disk`, `capability_persist_log`,
  `capability_http_inbound`, `capability_http2_inbound`,
  `capability_http3_inbound`, `capability_http_outbound`,
  `capability_grpc_inbound`, `capability_websocket_inbound`)
- 2 constructeurs ergonomiques de `ExpirationPolicy`
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Le contrat des tests d’épinglage {#2-the-pin-test-contract}

La suite d’épinglage inter-côtés réside dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (exécutée via
`cargo test -p verum_kernel --test k_arch_v_alignment`) et organise ses
invariants en neuf bandes structurelles :

| Bande | Couverture |
|---|---|
| Alignement des variantes et des formats | Ensemble de variantes et chaînes d’étiquettes de chaque énumération partagée (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, primitives CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Épingles de répertoire et de clôture | Tailles exactes des répertoires (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) et clôture exhaustive à 27 cellules `seven_configurations_closure_exhaustive` |
| Présence des modules et réexportations | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` et réexportations sœurs dans `core/architecture/mod.vr` |
| Présence des assistants, analyseurs et contrôles | Fonctions `check_*` pour les 46 anti-motifs, contrôles et axiomes red-team, analyseurs d’attributs typés, types d’attributs auxiliaires et assistants d’opérationnalisation pour `counterfactual`, `adjunction` et `yoneda` |
| Couverture de la stdlib et registre | Couverture `@arch_module(...)` dans `core/math/`, `core/verify/`, `core/proof/`, couverture universelle dans `core/`, et `frameworks/registry.vr` face à `frameworks/mod.vr` |
| Ontologie des capacités et données red-team | `canonical_capability_registry()` côté noyau (7 étiquettes canoniques) ↔ `capability_ontology.vr` et propagation de `PhaseInputs` |
| Pipeline du compilateur et inférence de capacités | `Session.arch_shape_registry`, emplacements inter-cogs de `PhaseInputs`, agrégation des citations `@framework` à l’échelle du module, ontologie d’inférence de capacités au niveau du corps et parcoureurs d’AST |
| Parcoureur de pairs transitifs | Parcoureur DFS `arch_transitive.rs`, propagation de `PhaseInputs`, résolveurs de `Session` et contrôle de vivacité à profondeur `≥ 2` |
| Hygiène des fichiers publics | `pin_no_internal_references_in_arch_vr` garantit que `core/architecture/*.vr` ne contient aucune référence de chemin de spécification interne |

**Les trois invariants structurels :**

1. **Égalité des ensembles de variantes.** Pour chaque énumération
   épinglée au §1, l’ensemble des étiquettes de variantes produit par
   les méthodes `tag()` / `code()` / `name()` côté noyau est égal au
   répertoire canonique épinglé, et chaque jeton de variante
   correspondant existe côté Verum.
2. **Épingle de taille de répertoire.** Chaque assistant de répertoire
   complet (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) est épinglé à sa taille
   exacte ou à son domaine exhaustif. Étendre un catalogue exige de
   mettre à jour l’épingle dans le même ensemble de modifications.
3. **Présence des assistants.** Chaque assistant d’opérationnalisation
   doit exister sous la forme `public fn <helper_name>` dans
   `core/architecture/*.vr`, tandis que le système de types Rust impose
   son pendant côté noyau.

Lorsque la CI exécute la suite d’épinglage, toute dérive dans un sens ou
dans l’autre échoue avec un diagnostic nommant l’élément manquant ou
discordant.

## 3. Pourquoi un véritable test plutôt qu’un commentaire {#3-why-a-real-test-rather-than-a-comment}

Les commentaires affirmant « l’alignement inter-côtés est épinglé » sans
test exécutable créent un *invariant mensonger* : la déclaration côté
Verum peut diverger silencieusement de l’analyseur du noyau (par
exemple, en déclarant `| TierCheck` alors que `verum_kernel::arch_parse::parse_tier`
n’accepte que `"Check"`). `pin_tier_variants_aligned` affirme
explicitement à la fois que `| Check` est présent et que `| TierCheck`
est absent, transformant la règle d’alignement en un contrôle imposé à
la compilation plutôt qu’en simple prose.

## 4. Ajouter une nouvelle variante — le flux de travail {#4-adding-a-new-variant-the-workflow}

L’ajout d’un nouveau concept architectural (une nouvelle variante de
`Capability`, une nouvelle étape de `Lifecycle` ou un nouveau code
d’anti-motif) suit un ensemble de modifications de forme fixe :

1. **Mettre d’abord à jour le côté noyau.** Ajouter la variante
   d’énumération Rust dans `crates/verum_kernel/src/arch*.rs`, sa
   branche `tag()` / `code()` / `name()` et toute méthode `impl` ou
   extension `check_*`.
2. **Mettre à jour le côté Verum.** Ajouter la variante au fichier
   `core/architecture/*.vr` correspondant, ainsi que sa branche
   d’assistant `public fn` et sa réexportation dans
   `core/architecture/mod.vr` le cas échéant.
3. **Mettre à jour le test d’épinglage.** Incrémenter la taille de
   répertoire attendue et ajouter la nouvelle variante, étiquette ou
   vérification à `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Mettre à jour la documentation.** Étendre la page de catalogue
   concernée (anti-motifs, primitives, MTAC, CVE) pour décrire la
   nouvelle variante.

Un ensemble de modifications omettant l’une des étapes de code échoue
immédiatement en CI.

## 5. Épingles de discipline de la stdlib {#5-stdlib-discipline-pins}

En plus de l’alignement de surface noyau ↔ Verum,
`k_arch_v_alignment.rs` applique des invariants de discipline de la
stdlib sur `core/` :

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Chaque fichier `.vr` situé directement sous `core/math/` doit porter une
déclaration d’auto-attestation `@arch_module(...)` (avec un plancher
d’au moins 60 fichiers). Les sous-répertoires (`frameworks/`,
`foundations/`) sont contrôlés par l’épingle de couverture universelle
et l’épingle de registre.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Chaque cible publique `mount core.math.frameworks.X` dans
`core/math/frameworks/mod.vr` doit être enregistrée via
`registry_register(r, framework_record_new(...))` dans
`core/math/frameworks/registry.vr` :

- Les 15 cibles de montage canoniques (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) figurent dans `mod.vr`.
- Les 29 cadres enregistrés — 15 de niveau Standard (7 paquets de
  citations + 6 implémentations fondationnelles `zfc_two_inacc`, `hott`,
  `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) plus
  14 entrées VerifiedExtension (4 extensions diakrisis + 4 catalogues
  MSFS + 6 entrées d’arithmétique bornée) — figurent dans `registry.vr`.
- `populate_full_canonical` et `expected_full_canonical_count()` sont
  exposées et concordent avec le décompte littéral exact de 29
  enregistrements.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Les douze fichiers sous `core/architecture/*.vr` ne doivent contenir
aucune référence de chemin vers des spécifications internes, maintenant
ainsi l’autonomie de la surface de la stdlib.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

La fonction statique côté noyau
`verum_kernel::arch::canonical_capability_registry()` renvoie les mêmes
7 étiquettes canoniques de capacité (`logger`, `metrics`, `tracing`,
`config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`)
que celles déclarées dans `core/architecture/capability_ontology.vr`.
L’ajout d’une nouvelle capacité canonique exige de mettre à jour les
deux côtés et cette épingle ensemble.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` remplit par défaut
`DiagnosticContext.capability_ontology_registry` à partir de
`canonical_capability_registry()`, activant les contrôles d’ontologie de
capacités personnalisées AT-1 dans les constructions réelles du
compilateur plutôt que seulement dans des tests isolés.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` appelle
`run_arch_phase_one_with` (et non `run_arch_phase_one` nu) et construit
`PhaseInputs` avec `foreign_foundation_constructs` extrait via
`extract_foreign_foundation_constructs`, activant
`AP-026 FoundationContentMismatch` dans les constructions réelles.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Chaque fichier `.vr` situé directement sous `core/verify/` et
`core/proof/` doit porter une déclaration d’auto-attestation
`@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

La bibliothèque standard `core/` maintient une **couverture `@arch_module` de 100 %** sur tous les fichiers `.vr` portant un module : chaque fichier `.vr` récursivement sous `core/` (à l’exclusion de `target/`) qui s’analyse avec un en-tête `module core...;` doit porter des métadonnées de frontière de module `@arch_module(...)` valides acceptées par `verum_fast_parser::FastParser` et `verum_kernel::arch_parse::declared_arch_shape_of_module`. Cela vérifie une couverture déclarative complète sans aucun fichier porteur de module non annoté (et non la couverture de preuves ou la conformité des modules), soutenue par le plancher de sécurité de non-régression dans `k_arch_v_alignment.rs` (au moins 1500 cogs annotés) contre toute suppression accidentelle de répertoire. Les fichiers dépourvus d’en-tête `module core...;` sont ignorés automatiquement.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Trois épingles d’opérationnalisation vérifient que
`core/architecture/counterfactual.vr`, `adjunction.vr` et `yoneda.vr`
fournissent l’intégralité de leurs surfaces d’assistants `public fn`
d’étiquettes, de prédicats et d’épingles de sûreté.

## 6. Épingles du pipeline du compilateur et de l’inférence de capacités {#6-compiler-pipeline-and-capability-inference-pins}

Six épingles verrouillent la frontière entre `verum_kernel` et
`verum_compiler` afin que la résolution inter-cogs et l’inférence de
capacités au niveau du corps s’exécutent dans les compilations réelles :

- **`pin_phase_inputs_cross_cog_fields_present`** — vérifie que
  `PhaseInputs` expose `composed_foundations`, `cited_lifecycles` et
  `callee_tiers`, et que `run_arch_phase_one_with` propage ces trois
  champs dans `DiagnosticContext` (activant `AP-005`, `AP-009` et
  `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — vérifie que
  `verum_compiler::session::Session` expose `arch_shape_registry`,
  `register_arch_shape`, `resolve_composed_foundations`,
  `resolve_cited_lifecycles` et `resolve_callee_tiers`, et que
  `ats_v_phase.rs` les appelle via
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** —
  vérifie que `ats_v_phase.rs` parcourt `module.items` via
  `collect_module_wide_foreign_foundations(module)` afin que `AP-026`
  voie les citations `@framework(...)` sur l’ensemble du corps du
  module.
- **`pin_capability_inference_ontology_present`** — vérifie que
  `verum_kernel::arch_capability_inference::ontology_size()` comporte au
  moins 30 entrées, que les chemins canoniques de la stdlib (tels que
  `core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`) se
  résolvent via `lookup_capability` et que les chemins inconnus
  renvoient `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** — vérifie
  que `PhaseInputs.inferred_used_capabilities` se propage dans
  `DiagnosticContext.inferred_used_capabilities` pour `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** — vérifie
  que `ats_v_phase.rs` câble à la fois le parcours par élément
  (`infer_used_capabilities_in_item`) et l’inférence transitive de
  module fondée sur les lignes (`infer_module_summaries`,
  `extract_module_facts`, `walk_expr_for_facts`) via
  `lookup_capability`.

## 7. Épingles du parcoureur de pairs transitifs {#7-transitive-peer-walker-pins}

La fermeture transitive multi-sauts (`AP-019` + `AP-024`) possède sa
propre bande de quatre épingles verrouillant la frontière
noyau ↔ compilateur pour le parcours DFS inter-cogs.

Le parcoureur réside côté noyau dans
`crates/verum_kernel/src/arch_transitive.rs`. Deux adaptateurs de
politique (`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) se composent avec
`for_each_transitive_peer` et filtrent les visites selon `depth ≥ 2` —
les contrôles directs à un saut sont déjà pris en charge par la surface
standard de résolution des pairs. La `Session` du compilateur expose
`resolve_transitive_lifecycle_regressions` et
`resolve_foundation_downgrades`, qui alimentent les champs
correspondants de `PhaseInputs` (`transitive_lifecycle_regressions`,
`foundation_downgrades`) propagés dans `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Vérifie que `crates/verum_kernel/src/arch_transitive.rs` fournit la
surface canonique :

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` est la borne de profondeur à l’épreuve des
cycles.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Vérifie à la fois que `PhaseInputs` expose
`transitive_lifecycle_regressions` et `foundation_downgrades` et que
`run_arch_phase_one_with` les propage dans `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Vérifie que `crates/verum_compiler/src/session.rs` expose
`resolve_transitive_lifecycle_regressions` et
`resolve_foundation_downgrades` et que
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` les invoque et
alimente les champs `PhaseInputs` correspondants.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Une épingle fonctionnelle de vivacité qui construit un registre à trois
cogs (théorème `start` → théorème `A` → hypothèse `B`), invoque
`resolve_transitive_lifecycle_regressions` et vérifie qu’exactement une
chaîne de régression est signalée avec `intermediate = "A"` et
`terminal = "B"`. L’arête directe `start → A` ne régresse pas ; seule la
chaîne de profondeur 2 passant par `A` vers `B` constitue une violation.

Tout résolveur multi-sauts supplémentaire dans cette bande se compose
avec `for_each_transitive_peer` plutôt que de dupliquer le parcours DFS
et la prévention des cycles.

## 8. Intégration au bundle de diagnostic {#8-diagnostic-bundle-integration}

La porte `verum audit --arch-discharges` (également invoquée par
`verum audit --bundle`, qui émet des diagnostics d’exécution liés à une
exécution avec `l4_load_bearing: false`) parcourt la liste statique
`arch_intrinsics` dans `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` épingle l’ensemble des
**20** entrées parcourues par `audit.rs` :

- **Base (8) :** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Surface (4) :** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Moteur opérationnel (4) :** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`, `kernel_arch_corpus_verify`,
  `kernel_arch_phase_orchestrator`
- **Fermetures red-team (4) :** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

En outre, `crates/verum_kernel/src/intrinsic_dispatch.rs` et
`core/architecture/anti_patterns.vr` enregistrent **8 intrinsèques
CVE-AH** (`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), pour un total de 28 intrinsèques
`kernel_arch_*` dans la table de répartition du noyau.

## 9. Références croisées {#9-cross-reference}

- [Surface d’opérationnalisation](./operationalisation.md)
- [Modélisation antagoniste des menaces — vecteurs d’attaque fermés](./red-team.md)
- [Vue d’ensemble du catalogue des anti-patrons](./anti-patterns/overview.md)

## 10. Différence complète de l’inventaire bidirectionnel {#10-full-bidirectional-inventory-diff}

L’écosystème des types architecturaux se divise en trois zones à travers
`core/architecture/*.vr` et `crates/verum_kernel/src/arch*.rs`.

### 10.1 Zone partagée en miroir (84 types) {#10-1-shared-zone-47-types-alignment-pinned}

Des déclarations Rust (`pub enum` / `pub struct` dans
`crates/verum_kernel/src/arch*.rs`) et Verum (`public type` dans
`core/architecture/*.vr`) existent pour **84 types** répartis dans dix
modules appariés :

| Module apparié (`core/architecture/` ↔ `verum_kernel::`) | Nombre | Types |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Les primitives de capacité/frontière, cycle de vie/fondation/niveau/strate, CVE, point fixe, défaut, `CapabilityFieldPresence` et `ModuleShape`/`Shape` listées aux §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 variantes Verum implémentant `Display`, `Debug`, `PartialEq`, `Eq` ; le noyau ajoute une 6e variante `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Les énumérations fondamentales, les tailles de répertoires et les
surfaces d’assistants de ces dix modules sont épinglées par
`crates/verum_kernel/tests/k_arch_v_alignment.rs` et réexportées via
`core/architecture/mod.vr`.

### 10.2 Zone propre au noyau (24 types) — internes de l’analyseur, de phase et du solveur {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Ces types Rust n’existent que côté noyau parce qu’il s’agit de
**représentations d’attributs internes, de plomberie de phase, de
descripteurs de sondes, d’états d’inférence par lignes ou d’états du
parcoureur DFS** que le code `.vr` utilisateur ne construit jamais
directement :

| Fichier | Types propres au noyau | Rôle |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Table de métadonnées de cycle de vie par variante et charges utiles d’attributs analysés `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` et `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Classification/métadonnées de bandes du catalogue et entrées internes de défauts pour `AP-006`, `AP-009`, `AP-024` et `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Entrée statique de table d’ontologie chemin d’appel → `Capability` pour l’inférence au niveau du corps |
| `arch_phase.rs` | `PhaseInputs` | Entrées fournies par le compilateur et transmises par `run_arch_phase_one_with` dans `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Types de harnais de sonde synthétique de vivacité pour l’auto-vérification des anti-motifs |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | État du solveur d’inférence interprocédurale de capacités à polymorphisme de lignes |
| `arch_transitive.rs` | `PeerVisit` | Enregistrement de visite par étape émis par `for_each_transitive_peer` |

Maintenir côté noyau ces internes transitoires d’analyseur, de phase et
de solveur évite d’engager les modules `.vr` exposés aux utilisateurs
sur des représentations internes instables du compilateur.

### 10.3 Zone propre à Verum (1 type) — enregistrement du registre d’ontologie des capacités {#10-3-verum-only-zone-37-types-analysis-libraries}

| Module | Type propre à Verum | Rôle |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Enregistrement de registre par capacité (`name`, description, indicateur de privilège, métadonnées de dépréciation) soutenant `ATS_V_CANONICAL_CAPABILITIES` pour la fermeture AT-1 |

Côté noyau, `verum_kernel::arch::canonical_capability_registry()` expose
directement les noms d’étiquettes canoniques sous forme de `Vec<String>`,
et `pin_capability_ontology_aligned` vérifie l’égalité exacte des
ensembles d’étiquettes entre les deux côtés.

### 10.4 Lire l’inventaire {#10-4-reading-the-inventory}

Pour auditer l’état d’alignement d’un concept donné (par exemple,
`ResourceTag` ou `CounterfactualReport`) :

1. Localiser le type au §1 ou au §10.1 pour confirmer son module côté
   Verum et son pendant côté noyau.
2. Ouvrir `crates/verum_kernel/tests/k_arch_v_alignment.rs` et
   rechercher l’épingle correspondante :
   - Épingles au niveau des variantes (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators`, etc.).
   - Épingles de module et d’assistants (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Épingles de réexportation et de couverture de la stdlib
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
