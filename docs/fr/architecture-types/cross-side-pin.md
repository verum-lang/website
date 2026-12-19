---
sidebar_position: 92
title: "Alignement inter-côtés — tests d’épinglage noyau ↔ Verum"
description: "Comment les déclarations côté Verum `core.architecture.*` restent alignées avec les énumérations et assistants côté Rust `verum_kernel::arch::*` d’une version à l’autre. Discipline d’épinglage, détection de dérive et contrat des tests d’alignement."
slug: "/fr/docs/architecture-types/cross-side-pin"
locale: "fr"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "9c4ed70e9ee53e12"
---

# Alignement inter-côtés — tests d’épinglage noyau ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V répartit son implémentation entre deux côtés :

- Le **côté Verum** (`core/architecture/*.vr`) est la surface que les
  cogs voient lorsqu’ils écrivent `@arch_module(...)`. Types,
  variantes, fonctions d’assistance, axiomes de décharge du noyau.
- Le **côté noyau** (`crates/verum_kernel/src/arch*.rs`) est
  l’implémentation Rust qui analyse réellement
  `@arch_module(...)`, construit les Shapes, exécute le catalogue
  à 40 motifs et décharge les invariants architecturaux via des
  intrinsèques.

Les deux côtés doivent concorder. L’analyseur syntaxique accepte la
chaîne de variante `"Check"` pour construire `Tier::Check` ; si le
type côté Verum est nommé `Tier.TierCheck`, aucun cog ne peut jamais
produire une déclaration analysable. Le test d’épinglage inter-côtés
élimine cette catégorie de dérive silencieuse.

## 1. Ce qui reste synchronisé {#1-what-stays-in-sync}

La discipline d’épinglage couvre **chaque variante, chaque étiquette de
variante, chaque fonction d’assistance, chaque taille de répertoire et
chaque code RFC stable** du système de types architecturaux. Concrètement
(tous les décomptes de variantes selon la référence à 53 épingles, voir
§10 pour l’inventaire bidirectionnel complet) :

### 1.1 Primitives de capacité / frontière {#1-1-capability-boundary-primitives}

| Élément | Côté Verum | Côté noyau | Variantes |
|---|---|---|---|
| `Capability`            | `core.architecture.types.Capability`            | `verum_kernel::arch::Capability`            | 9 |
| `ResourceTag`           | `core.architecture.types.ResourceTag`           | `verum_kernel::arch::ResourceTag`           | 7 |
| `ExecTarget`            | `core.architecture.types.ExecTarget`            | `verum_kernel::arch::ExecTarget`            | 4 |
| `PrivilegeRealm`        | `core.architecture.types.PrivilegeRealm`        | `verum_kernel::arch::PrivilegeRealm`        | 4 |
| `TaskLifetime`          | `core.architecture.types.TaskLifetime`          | `verum_kernel::arch::TaskLifetime`          | 3 |
| `ExpirationPolicy`      | `core.architecture.types.ExpirationPolicy`      | `verum_kernel::arch::ExpirationPolicy`      | 3 |
| `PersistenceMedium`     | `core.architecture.types.PersistenceMedium`     | `verum_kernel::arch::PersistenceMedium`     | 3 |
| `NetProtocol`           | `core.architecture.types.NetProtocol`           | `verum_kernel::arch::NetProtocol`           | 12 |
| `NetDirection`          | `core.architecture.types.NetDirection`          | `verum_kernel::arch::NetDirection`          | 3 |
| `Boundary` (enregistrement) | `core.architecture.types.Boundary`          | `verum_kernel::arch::Boundary`              | 6 champs |
| `MessageType`           | `core.architecture.types.MessageType`           | `verum_kernel::arch::MessageType`           | 4 |
| `BoundaryInvariant`     | `core.architecture.types.BoundaryInvariant`     | `verum_kernel::arch::BoundaryInvariant`     | 5 |
| `WireEncoding`          | `core.architecture.types.WireEncoding`          | `verum_kernel::arch::WireEncoding`          | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema`      | `core.architecture.types.CapabilitySchema`      | `verum_kernel::arch::CapabilitySchema`      | enregistrement |

### 1.2 Cycle de vie / fondation / niveau / strate {#1-2-lifecycle-foundation-tier-stratum}

| Élément | Côté Verum | Côté noyau | Variantes |
|---|---|---|---|
| `Lifecycle`        | `core.architecture.types.Lifecycle`        | `verum_kernel::arch::Lifecycle`        | 9 (7 canoniques + 2 historiques) |
| `ConfidenceLevel`  | `core.architecture.types.ConfidenceLevel`  | `verum_kernel::arch::ConfidenceLevel`  | 3 |
| `Foundation`       | `core.architecture.types.Foundation`       | `verum_kernel::arch::Foundation`       | 7 |
| `Tier`             | `core.architecture.types.Tier`             | `verum_kernel::arch::Tier`             | 5 |
| `MsfsStratum`      | `core.architecture.types.MsfsStratum`      | `verum_kernel::arch::MsfsStratum`      | 4 |
| `VerifyStrategy`   | `core.architecture.types.VerifyStrategy`   | `verum_kernel::arch::VerifyStrategy`   | 9 |

### 1.3 Primitives CVE (Constructif / Vérifiable / Exécutable) {#1-3-cve-primitives-constructive-verifiable-executable}

| Élément | Côté Verum | Côté noyau | Variantes |
|---|---|---|---|
| `Purpose` (enregistrement) | `core.architecture.types.Purpose`             | `verum_kernel::arch::Purpose`             | 4 champs (rôle + K/V/E) |
| `ShapeDeclarations`    | `core.architecture.types.ShapeDeclarations`   | `verum_kernel::arch::ShapeDeclarations`   | 5 champs |
| `Shape`                | `core.architecture.types.Shape`               | `verum_kernel::arch::Shape`               | enregistrement |
| `ExecutabilitySense`   | `core.architecture.types.ExecutabilitySense`  | `verum_kernel::arch::ExecutabilitySense`  | 3 |
| `CognitiveSubstrate`   | `core.architecture.types.CognitiveSubstrate`  | `verum_kernel::arch::CognitiveSubstrate`  | 4 |
| `FormalAnchoring`      | `core.architecture.types.FormalAnchoring`     | `verum_kernel::arch::FormalAnchoring`     | 7 |
| `CveThresholdK`        | `core.architecture.types.CveThresholdK`       | `verum_kernel::arch::CveThresholdK`       | 3 |
| `CveThresholdV`        | `core.architecture.types.CveThresholdV`       | `verum_kernel::arch::CveThresholdV`       | 3 |
| `CveThresholdE`        | `core.architecture.types.CveThresholdE`       | `verum_kernel::arch::CveThresholdE`       | 3 |
| `CveAxisMode`          | `core.architecture.types.CveAxisMode`         | `verum_kernel::arch::CveAxisMode`         | énumération |
| `CveClosure` (enregistrement) | `core.architecture.types.CveClosure`   | `verum_kernel::arch::CveClosure`          | enregistrement |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness`| `verum_kernel::arch::SelfReferenceWitness`| 3 champs |
| `FixpointClass`        | `core.architecture.types.FixpointClass`       | `verum_kernel::arch::FixpointClass`       | 3 champs |
| `FixpointCategory`     | `core.architecture.types.FixpointCategory`    | `verum_kernel::arch::FixpointCategory`    | 4 |
| `EndomorphismClass`    | `core.architecture.types.EndomorphismClass`   | `verum_kernel::arch::EndomorphismClass`   | 4 |
| `FixpointTheorem`      | `core.architecture.types.FixpointTheorem`     | `verum_kernel::arch::FixpointTheorem`     | 4 |

### 1.4 Taxonomie des défauts {#1-4-defect-taxonomy}

| Élément | Côté Verum | Côté noyau | Variantes |
|---|---|---|---|
| `ArchitecturalDefect`  | `core.architecture.types.ArchitecturalDefect`         | `verum_kernel::arch::ArchitecturalDefect`            | enregistrement |
| `DefectKind`           | `core.architecture.types.DefectKind`                  | `verum_kernel::arch::DefectKind`                     | 4 |
| `Resolution`           | `core.architecture.types.Resolution`                  | `verum_kernel::arch::Resolution`                     | 3 |
| `AntiPatternCode`      | `core.architecture.anti_patterns.AntiPatternCode`     | `verum_kernel::arch_anti_pattern::AntiPatternCode`   | 40 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation`| `verum_kernel::arch_anti_pattern::AntiPatternViolation` | enregistrement |
| `Severity`             | `core.architecture.anti_patterns.Severity`            | `verum_kernel::arch_anti_pattern::Severity`          | 3 |
| `DiagnosticContext`    | `core.architecture.anti_patterns.DiagnosticContext`   | `verum_kernel::arch_anti_pattern::DiagnosticContext` | enregistrement |

### 1.5 Niveau corpus {#1-5-corpus-level}

| Élément | Côté Verum | Côté noyau | Variantes |
|---|---|---|---|
| `CorpusInvariant`   | `core.architecture.corpus.CorpusInvariant`   | `verum_kernel::arch_corpus::CorpusInvariant`   | 4 |
| `CorpusViolation`   | `core.architecture.corpus.CorpusViolation`   | `verum_kernel::arch_corpus::CorpusViolation`   | enregistrement |
| `CorpusReport`      | `core.architecture.corpus.CorpusReport`      | `verum_kernel::arch_corpus::CorpusReport`      | enregistrement |

### 1.6 Alignement des fonctions d’assistance {#1-6-helper-function-alignment}

Le test d’épinglage impose que chaque méthode `tag()` / `code()` /
`name()` du noyau dispose d’une branche `public fn <tag>` correspondante
côté Verum :

  - `tier_compatible_with`, `lifecycle_rank`, `lifecycle_cve_glyph`
  - `foundation_directly_subsumed_by`, `stratum_is_admissible`
  - `cve_closure_degree`, `verify_strategy_rank`
  - `executability_sense_tag`, `executability_sense_is_canonical_e`
  - `cognitive_substrate_tag`, `cognitive_substrate_default`
  - `formal_anchoring_tag`, `formal_anchoring_default`
  - `cve_threshold_k_tag`, `cve_threshold_v_tag`, `cve_threshold_e_tag`
  - `fixpoint_category_tag`, `endomorphism_class_tag`,
    `fixpoint_theorem_tag`, `fixpoint_class_tag`
  - `anti_pattern_code_str`, `anti_pattern_full_roster`
  - `corpus_invariant_full_list`, `corpus_invariant_tag`
  - `arch_module_canonical_fields`
  - 13 constructeurs ergonomiques de capacités
    (`capability_time_bounded`, `capability_spawn_structured`, …)
  - 2 constructeurs ergonomiques de `ExpirationPolicy`
    (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Le contrat des tests d’épinglage {#2-the-pin-test-contract}

Le test d’épinglage inter-côtés réside dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs` et applique
**53 tests d’épinglage** couvrant : le typage réel à 38 règles sur
l’ensemble des trois fondations, la fermeture complète des anti-motifs et
la fermeture transitive multi-sauts. Les tests d’épinglage se répartissent
en huit bandes :

| Bande | Nombre d’épingles | Couverture |
|---|---|---|
| Alignement des variantes | 14 | ensemble de variantes de chaque énumération partagée ↔ jumeau Verum |
| Tailles des répertoires  |  5 | assistants de répertoire complet épinglés à un entier exact |
| Présence des modules     |  4 | existence des modules composition / corpus / phase / parse côté Verum |
| Présence des assistants  |  6 | analyseurs d’attributs typés / attributs auxiliaires / red-team / contrefactuel / adjonction / assistants yoneda |
| Couverture universelle   |  6 | chaque cog sous `core/`, `core/math/`, `core/verify/`, `core/proof/` porte `@arch_module(...)` |
| Câblage du compilateur   |  9 | entrées de phase, assistants de session, plomberie de l’audit-bundle |
| Ontologie des capacités  |  3 | registre de fermeture AT-1 ; répertoire canonique à 7 étiquettes |
| Parcoureur transitif     |  4 | parcoureur présent + champs d’entrée de phase + résolveur de session + vivacité de correction fonctionnelle |

**Les trois invariants structurels :**

1. **Égalité des ensembles de variantes.** Pour chaque énumération suivie
   en §1, l’ensemble des étiquettes de variantes calculé par les méthodes
   `tag()` / `code()` / `name()` côté noyau est égal à l’ensemble des
   étiquettes de variantes calculé par l’assistant côté Verum du même
   nom.
2. **Épingle de taille de répertoire.** Chaque assistant de répertoire
   complet (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) voit sa taille épinglée en
   dur à l’entier exact dans le test. Une modification de la taille du
   répertoire exige une mise à jour explicite du test — un garde-fou
   contre l’extension silencieuse du catalogue.
3. **Présence des assistants.** Chaque assistant énuméré ci-dessus doit
   exister des deux côtés avec le même nom et la même signature. Une
   recherche dans `core/architecture/*.vr` vérifie la présence de
   `public fn <helper_name>` et le côté noyau impose cette présence via
   le système de types Rust.

Lorsque la CI exécute le test d’épinglage, toute dérive dans un sens ou
dans l’autre échoue avec un message concret nommant l’élément manquant
ou discordant.

## 3. Pourquoi un véritable test plutôt qu’un commentaire {#3-why-a-real-test-rather-than-a-comment}

Les versions antérieures de `core.architecture.types` comportaient un
commentaire affirmant : « l’alignement inter-côtés est épinglé par la
suite de tests du noyau ». Ce commentaire était un *invariant mensonger*
— aucun test de ce type n’existait. La variante côté Verum
`Tier.TierCheck` ne correspondait pas à `Tier::Check` du noyau pendant
des mois sans que personne ne le remarque, car l’analyseur syntaxique
rejetait silencieusement les déclarations `TierCheck` qu’aucun cog
n’écrivait réellement.

Le test d’épinglage rend le commentaire vrai. Les invariants mensongers
sont eux-mêmes des défauts architecturaux : ils créent un faux sentiment
de sécurité qui empêche l’équipe d’investir dans une sécurité réelle.

## 4. Ajouter une nouvelle variante — le flux de travail {#4-adding-a-new-variant-the-workflow}

L’ajout d’un nouveau concept architectural (une nouvelle variante de
`Capability`, une nouvelle étape de `Lifecycle`, un nouveau code
d’anti-motif) suit un ensemble de modifications de forme fixe :

1. **Mettre d’abord à jour le côté noyau.** Ajouter la variante
   d’énumération Rust dans `crates/verum_kernel/src/arch*.rs`, ainsi que
   sa branche `tag()` / `code()` / `name()`, et toute extension de
   méthode `impl`.
2. **Mettre à jour le côté Verum.** Ajouter la variante au fichier
   `core/architecture/*.vr` correspondant, ainsi que toute branche
   d’assistant `public fn`.
3. **Mettre à jour le test d’épinglage.** Incrémenter la taille de
   répertoire attendue et ajouter la nouvelle étiquette aux listes
   canoniques dans `k_arch_v_alignment.rs`.
4. **Mettre à jour la documentation.** Étendre la page de catalogue
   concernée (anti-motifs, primitives, MTAC, …) pour décrire la nouvelle
   variante.

Un ensemble de modifications omettant l’une de ces étapes échoue en CI :
soit le test d’épinglage intercepte la dérive, soit le vérificateur de
types l’intercepte parce que le côté Verum et le côté noyau divergent.

## 5. Épingles de discipline de la stdlib {#5-stdlib-discipline-pins}

En plus de l’alignement de surface noyau ↔ Verum, le fichier de test
d’épinglage applique trois invariants de discipline sur la stdlib Verum
(`core/`) :

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Chaque fichier `.vr` situé directement sous `core/math/` doit porter une
déclaration d’auto-attestation `@arch_module(foundation, stratum, lifecycle)`.
Cela a permis de combler une lacune d’annotation ATS-V où quatre
fichiers (`distributed.vr`, `guardrails.vr`, `examples.vr`,
`stack_model.vr`) étaient dépourvus de l’attribut alors que plus de 60
fichiers frères environnants le portaient. L’épingle lit chaque `.vr`
directement sous le répertoire et vérifie cette présence ; les
sous-répertoires (`frameworks/`, `foundations/`) sont contrôlés par leurs
propres épingles.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Chaque déclaration publique `mount core.math.frameworks.X` dans
`frameworks/mod.vr` doit disposer d’un appel `framework_record_new(...)`
correspondant quelque part dans `frameworks/registry.vr`. Concrètement :

- Les 15 cibles de montage (`lurie_htt`, `schreiber_dcct`, …,
  `diakrisis*`, `msfs`, `bounded_arithmetic`, …) figurent toutes dans
  `mod.vr`.
- Les 29 cadres enregistrés (15 de niveau Standard — 7 paquets de
  citations + 6 implémentations fondationnelles + méta-classificateur +
  `actic.raw` spécial — plus 14 entrées VerifiedExtension — 4 extensions
  diakrisis + 4 catalogues MSFS + 6 entrées d’arithmétique bornée)
  figurent tous dans `registry.vr` sous forme d’invocations
  `registry_register(r, framework_record_new(...))`.
- Le `expected_full_canonical_count()` annoncé retourne exactement 29,
  ce qui concorde avec l’audit de comptage littéral.

Cette épingle referme la dérive antérieure des docstrings où
`registry.vr` affirmait « Standard frameworks: ZFC, HoTT, MLTT, CIC,
NCG, ∞-topos, cohesive » sans jamais les enregistrer. Le niveau Standard
contient désormais véritablement des entrées d’implémentation
fondationnelles pour `zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`,
`eff`, chacune pointant vers le cog `core/math/<tag>.vr` correspondant.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` ne doit contenir aucune référence croisée vers
des spécifications non publiques ou des chemins de dépôt non publiés —
chaque référence de ce type a été remplacée par un exposé détaillé en
ligne lors de la passe de durcissement ATS-V.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

La fonction statique côté noyau `arch::canonical_capability_registry()`
retourne les mêmes 7 étiquettes canoniques de capacité (`logger` /
`metrics` / `tracing` / `config_read` / `config_admin` /
`supervisor_spawn` / `kernel_intrinsic`) que déclare le côté Verum
`core/architecture/capability_ontology.vr::ATS_V_CANONICAL_CAPABILITIES`.
L’ajout d’une nouvelle capacité canonique exige la mise à jour des deux
côtés ET de cette épingle dans le même ensemble de modifications.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`run_arch_phase_one_with` (le point d’entrée appelé par le pipeline du
compilateur) remplit `DiagnosticContext.capability_ontology_registry` à
partir du répertoire canonique statique du noyau. Cela active la
fermeture AT-1 dans les constructions réelles — sans ce câblage, la
fermeture ne se déclenche que dans les tests unitaires (risque de
régression silencieuse).

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`verum_compiler::pipeline::ats_v_phase` côté compilateur appelle
`run_arch_phase_one_with` (et non `run_arch_phase_one` nu) et construit
`PhaseInputs` avec `foreign_foundation_constructs` alimenté depuis les
annotations de corps `@framework(corpus, "...")`. Cela active le contrôle
`AP-026 FoundationContentMismatch` dans les constructions réelles.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

La discipline d’annotation `@arch_module(...)` s’applique à
`core/verify/*.vr` et `core/proof/*.vr`. Chaque cog de la pile de
vérification s’auto-atteste.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

**Épingle universelle.** Chaque fichier `.vr` sous `core/`
(récursivement, 2158 cogs au moment de la rédaction) doit porter
`@arch_module(...)`. C’est la promesse architecturale la plus forte que
fait la stdlib : la discipline d’annotation ATS-V n’est ni optionnelle
ni restreinte à un répertoire — c’est le contrat universel que signe
chaque cog.

L’épingle parcourt `core/` récursivement (à l’exclusion des artefacts de
compilation `target/`), compte les cogs d’après leur déclaration
`^module core.X.Y;` et vérifie que chaque cog porte l’attribut. Un
plancher de 1500 cogs est également vérifié comme garde-fou contre toute
suppression accidentelle de répertoire.

L’ajout d’un nouveau cog exige soit de l’annoter avec
`@arch_module(...)`, soit d’ajouter une exemption explicite justifiée à
l’épingle. Les fichiers sans déclaration `module` (assistants
auxiliaires, jeux d’essai) sont exemptés automatiquement.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Trois épingles d’opérationnalisation vérifient que chaque cog fournit sa
surface complète d’assistants (fonctions d’étiquette, assistants de
prédicat, épingles de robustesse). L’ajout d’une nouvelle variante ou la
suppression d’un assistant impose de mettre à jour l’épingle
correspondante de concert.

## 7. Épingles du parcoureur de pairs transitifs {#7-transitive-peer-walker-pins}

La fermeture transitive multi-sauts (`AP-019` + `AP-024`) introduit sa
propre bande d’épingles — quatre épingles supplémentaires qui verrouillent
la frontière noyau ↔ compilateur pour le parcours DFS inter-cogs.

Le parcoureur lui-même réside côté noyau. Deux adaptateurs de politique
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) se composent avec
`for_each_transitive_peer` et filtrent les visites selon `depth ≥ 2` —
la bande directe à un saut est déjà couverte par la surface standard de
résolution des pairs. Le type `Session` côté compilateur expose deux
assistants (`resolve_transitive_lifecycle_regressions`,
`resolve_foundation_downgrades`) qui prennent un instantané de
`arch_shape_registry` et le transmettent au noyau. `PhaseInputs` a
reçu deux champs correspondants (`transitive_lifecycle_regressions`,
`foundation_downgrades`) qui se propagent dans `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Vérifie que `crates/verum_kernel/src/arch_transitive.rs` fournit la
surface canonique :

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

Renommer le parcoureur, supprimer la borne de profondeur ou retirer les
adaptateurs publics fait échouer l’épingle. `MAX_TRANSITIVE_DEPTH = 32`
est le plancher par défaut de prévention des cycles — suffisant pour
chaque graphe réel observé dans le corpus.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Vérifie à la fois que `PhaseInputs` expose les deux nouveaux champs
(`transitive_lifecycle_regressions`, `foundation_downgrades`) et que
`run_arch_phase_one_with` les propage dans `DiagnosticContext`. Sans
cette propagation, les résolveurs alimentent les entrées mais les
émetteurs de diagnostics ne les voient jamais, de sorte que les
violations n’apparaîtraient que dans les tests unitaires.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Vérifie que la crate du compilateur expose les deux assistants de
`Session` et que `verum_compiler/src/pipeline/ats_v_phase.rs` les
appelle. Cela referme le mode de défaillance « câblé dans les tests
unitaires mais pas dans les constructions réelles ». L’épingle inspecte
`crates/verum_compiler/src/session.rs` pour les déclarations
`resolve_transitive_lifecycle_regressions` /
`resolve_foundation_downgrades` et `ats_v_phase.rs` pour les sites
d’appel correspondants ainsi que les références aux champs alimentés.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Une petite épingle fonctionnelle qui construit un registre à trois cogs
(théorème `start` → théorème `A` → hypothèse `B`), invoque
`resolve_transitive_lifecycle_regressions` et vérifie qu’exactement une
chaîne de régression est signalée avec `intermediate = "A"` et
`terminal = "B"`. L’arête directe `start → A` ne régresse pas (les deux
sont des théorèmes) ; seule la chaîne de profondeur 2 passant par `A` vers
`B` constitue une violation.

Cette épingle est l’*épingle de vivacité* du résolveur : elle
échouerait si le filtre `depth ≥ 2` était inversé, si la prévention des
cycles était trop zélée ou si la récursion s’arrêtait prématurément.

Ces quatre épingles de fermeture transitive font partie du **total de
53 épingles** qui couvre la surface d’alignement inter-côtés. Ajouter un
nouveau résolveur dans la même bande (par ex. un futur adaptateur
`CompositionPathDeception`, qui nécessiterait également une sémantique
`depth ≥ 2`) exige de le composer avec `for_each_transitive_peer` —
réimplémenter un DFS dans un fichier séparé est rejeté en revue.

## 8. Intégration au bundle de diagnostic {#8-diagnostic-bundle-integration}

L’agrégateur de bundle d’audit (`verum audit --bundle`) parcourt chaque
axiome de décharge du noyau ATS-V et résume l’état de décharge par cog
et par corpus. Après cette version, le bundle couvre l’ensemble des
douze intrinsèques canoniques de décharge du noyau :

- `kernel_arch_capability_discipline`
- `kernel_arch_boundary_check`
- `kernel_arch_composition_check`
- `kernel_arch_lifecycle_check`
- `kernel_arch_foundation_consistency`
- `kernel_arch_anti_pattern_check`
- `kernel_arch_cve_closure`
- `kernel_arch_soundness_v0`
- `kernel_arch_capability_ontology_check` (fermeture AT-1)
- `kernel_arch_yoneda_canonical_roster_complete` (fermeture AT-3)
- `kernel_arch_theorem_cve_required` (fermeture AT-2)
- `kernel_arch_consumes_format_check` (fermeture AT-5)

Le test d’épinglage vérifie que chaque entrée de répartition dans la
table des intrinsèques du noyau dispose d’une déclaration `axiom`
correspondante côté Verum, empêchant les décharges propres au noyau de
contourner les déclarations Verum.

## 9. Références croisées {#9-cross-reference}

- [Surface d’opérationnalisation](./operationalisation.md)
- [Modélisation antagoniste des menaces — vecteurs d’attaque fermés](./red-team.md)
- [Vue d’ensemble du catalogue des anti-motifs](./anti-patterns/overview.md)

## 10. Différence complète de l’inventaire bidirectionnel {#10-full-bidirectional-inventory-diff}

Les tests d’épinglage couvrent la *surface alignée* — les types et
assistants qui doivent concorder de part et d’autre de la frontière
noyau/Verum. Mais l’écosystème des types architecturaux comporte aussi des
zones qui vivent intentionnellement d’un seul côté. Cette section énumère
les trois zones.

### 10.1 Zone partagée (47 types) — alignement épinglé {#10-1-shared-zone-47-types-alignment-pinned}

Des déclarations `pub enum` / `pub struct` (Rust) et `public type`
(Verum) existent des deux côtés ; chaque variante ou champ est épinglé
par un test dans `k_arch_v_alignment.rs`. Toute dérive fait échouer la
CI avec un diagnostic concret.

Les 47 types partagés sont listés en §1 ci-dessus, répartis dans les cinq
bandes sémantiques (capacité/frontière, cycle de vie/fondation,
primitives CVE, taxonomie des défauts, niveau corpus).

### 10.2 Zone propre au noyau (9 types) — attributs internes à l’analyseur {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Ces types Rust n’existent que côté noyau parce qu’il s’agit de
**représentations d’attributs internes** — le noyau analyse la syntaxe
en ligne `@arch_module(...)` / `@arch_corpus(...)` / `@framework(...)`
VERS ces structures, exécute l’analyse dessus, puis les détruit. Ils
n’apparaissent jamais dans le code Verum écrit par l’utilisateur ; ils
n’ont pas de jumeau `public type` dans `core/architecture/*.vr` parce
que l’utilisateur n’a rien à référencer.

| Type propre au noyau | Fichier | Rôle |
|---|---|---|
| `ArchCorpusAttr`        | `arch.rs`              | Charge utile `@arch_corpus(...)` analysée |
| `MtacDecisionAttr`      | `arch.rs`              | Charge utile `@mtac_decision(...)` analysée |
| `BridgeTier`            | `arch.rs`              | Déclaration de pont de niveau analysée depuis `@framework(bridge_tier, ...)` |
| `DeterministicMarker`   | `arch.rs`              | Marqueur `@deterministic` |
| `ShapeDelta`            | `arch_anti_pattern.rs` | Différence entre la forme déclarée et la forme inférée — alimente AP-025 |
| `ForbiddenCitation`     | `arch_anti_pattern.rs` | Entrée du graphe de citations pour les violations AP-009 / AP-024 |
| `ForbiddenRegisterKind` | `arch_anti_pattern.rs` | Classificateur de mélange de registres pour AP-006 |
| `MtacModality`          | `arch.rs`              | Étiquette de modalité interne à l’analyseur (□ / ◇ / etc.) avant la construction de `ModalAssertion` |
| `PeerVisit`             | `arch_transitive.rs`   | État par étape du parcoureur DFS ; ne s’échappe jamais du parcoureur |

**Justification de la non-exposition.** Chacun de ces types est soit
(a) un intermédiaire d’analyse syntaxique que le noyau forge à partir du
texte source, (b) un état interne de parcoureur qui ne doit pas être
observable depuis le code utilisateur, soit (c) un artefact de détection
de défauts dont la durée de vie est bornée à une seule invocation de
`arch_phase_one`. Les exposer obligerait à s’engager sur la stabilité du
format filaire pour un état transitoire — une charge de maintenance sans
valeur compensatoire pour l’utilisateur.

### 10.3 Zone propre à Verum (37 types) — bibliothèques d’analyse {#10-3-verum-only-zone-37-types-analysis-libraries}

Ces déclarations `public type` n’existent que côté Verum parce qu’il
s’agit de **bibliothèques d’analyse de la stdlib** construites au-dessus
des primitives partagées. C’est du pur code en espace utilisateur : un
cog qui souhaite calculer des évaluations contrefactuelles, auditer
l’accord entre observateurs ou vérifier des témoins d’adjonction utilise
ces types sans que le noyau ait besoin de les connaître.

| Module | Types propres à Verum | Rôle |
|---|---|---|
| `core.architecture.composition`     | `CompositionResult` | Retour Ok/Err à deux branches pour `compose_cogs(a, b)` |
| `core.architecture.adjunction`      | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `RefactoringChain`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `AdjunctionWitness`, `Reversibility`, `PreservedCoverage`, `GainedCoverage`, `ChainAnalysis` | Calcul d’adjonction comme refactorisation selon [`adjunctions.md`](./adjunctions.md) |
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Entrée d’ontologie par cog pour la fermeture AT-1 |
| `core.architecture.counterfactual`  | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualPair`, `CounterfactualReport`, `ArchEvolution` | Raisonnement modal-contrefactuel selon [`counterfactual.md`](./counterfactual.md) |
| `core.architecture.mtac`            | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass` | Calcul architectural modal-temporel selon [`mtac.md`](./mtac.md) |
| `core.architecture.parse`           | `ArchParseError` | Miroir côté Verum à cinq branches des erreurs d’analyse du noyau (le noyau retourne son propre type d’erreur interne ; celui-ci republie une surface stable pour les consommateurs) |
| `core.architecture.phase`           | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` | Résultats de phase par cog et par corpus émis par `arch_phase_one` |
| `core.architecture.yoneda`          | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` | Contrôle croisé d’observateurs à la Yoneda selon [`audit-protocol.md`](./audit-protocol.md) |

**Justification de l’absence d’épinglage.** Chacun de ces types opère
**en aval** de la frontière du noyau. Le noyau émet une valeur de la
zone partagée (un `Shape`, un `ArchitecturalDefect`, un
`AntiPatternViolation`) ; les types propres à Verum ingèrent cette
valeur et produisent des artefacts analytiques de plus haut niveau
(séries de métriques contrefactuelles, chaînes de témoins d’adjonction,
verdicts d’accord entre observateurs). Ajouter un jumeau côté noyau
créerait une dépendance circulaire : la bibliothèque d’analyse devrait
vivre dans le noyau, et le noyau perdrait sa séparation noyau/espace
utilisateur.

La discipline d’épinglage s’applique néanmoins *transitivement* : chaque
type propre à Verum qui consomme une valeur de la zone partagée est
contrôlé lors de la vérification de types par rapport à l’ensemble des
variantes de cette valeur partagée. Si le noyau ajoute une nouvelle
variante de `Lifecycle`, les branches `match` du type Verum
`counterfactual.ArchEvolution` cassent tant qu’elles ne la traitent pas
— le contrôle d’exhaustivité impose la détection de dérive sans épingle
explicite.

### 10.4 Lire l’inventaire {#10-4-reading-the-inventory}

Pour auditer l’état de synchronisation d’un concept donné (par ex. «
`ResourceTag` est-il correctement synchronisé ? ») :

1. Rechercher le type dans les sous-tables du §1 pour confirmer qu’il
   se trouve dans la zone partagée avec N variantes épinglées.
2. Ouvrir `crates/verum_kernel/tests/k_arch_v_alignment.rs` et
   rechercher un test `pin_<name>_variants_aligned`. S’il est présent,
   l’alignement des variantes est appliqué.
3. S’il n’existe pas d’épingle spécifique, le type est couvert par les
   épingles de couverture universelle
   (`pin_universal_arch_module_coverage_in_core`,
   `pin_mod_re_exports_full_surface`) — l’épingle de réexportation
   `mod.vr` échouera si la surface publique dérive.

Pour auditer une bibliothèque d’analyse propre à Verum (par ex.
`core.architecture.mtac.ModalAssertion`) :

1. Ouvrir le fichier de bibliothèque d’analyse correspondant sous
   `core/architecture/`.
2. Confirmer que le fichier figure dans le répertoire
   `pin_<module>_module_present` de la bande 3 du §2.
3. Confirmer que l’épingle de présence des assistants
   (`pin_<helper>_helpers_present` pour `counterfactual` /
   `adjunction` / `yoneda`) couvre les assistants exportés par le cog.
