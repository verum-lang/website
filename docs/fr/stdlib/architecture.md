---
sidebar_position: 4
title: architecture
description: Bibliothèque du Système de Types Architecturaux ATS-V — primitives canoniques, constructeurs intelligents, types de spécification CVE, catalogue de 46 antipatterns, MTAC, analyse contrefactuelle, adjonction, Yoneda, composition, corpus, ontologie de capacités et orchestration de phase.
status: partial
status_detail: "Les tests de conformité de l'interpréteur réussissent sur l'ensemble des 11 suites de sous-modules dans core-tests/architecture (types, parse, capability_ontology, anti_patterns, mtac, counterfactual, adjunction, yoneda, composition, corpus et phase). Les ponts de décharge vers le noyau et la parité AOT native sont suivis séparément."
locale: "fr"
canonicalId: "stdlib/architecture"
canonicalSha256: "d2b13755a638b494"
slug: "/fr/docs/stdlib/architecture"
---

# `core.architecture` — Système de Types Architecturaux ATS-V {#core-architecture-ats-v-architectural-type-system}

`core.architecture` est le versant natif en Verum du **Système de Types
Architecturaux (ATS-V)**. Il reflète les primitives du noyau de preuves
dans `crates/verum_kernel/src/arch*.rs`, protégées contre toute dérive
par la suite de tests d’alignement croisé dans
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

- **Couche d’anneaux :** Anneau 5 (`domain`) dans `core/rings.toml`.
- **Chemin de montage :** `core.architecture` (réexporte les types, les
  fonctions auxiliaires pures et les ponts de décharge vers le noyau depuis
  `types`, `capability_ontology`, `anti_patterns`, `mtac`, `counterfactual`,
  `adjunction`, `yoneda`, `composition`, `corpus`, `phase` et `parse`).
- **Quand choisir `core.architecture` plutôt que ses alternatives :**
  utilisez `@arch_module(...)` et `core.architecture` pour déclarer et
  inspecter les frontières architecturales au niveau du cog, les
  capacités, les fondations, les cycles de vie et les invariants de
  refactorisation. Pour l’injection de dépendances à l’exécution, utilisez
  [`core.context`](./context.md) ; pour les certificats de preuve et la
  décharge de tactiques, utilisez [`core.proof`](./proof.md).

## Discipline de réutilisation plutôt que d’invention {#reuse-over-invention-discipline}

ATS-V n’introduit ni système de types séparé ni nouvelles productions
grammaticales. Il s’appuie sur trois mécanismes existants de Verum :

1. **Un attribut typé** — `@arch_module(...)` — analysé via la syntaxe
   standard d’arguments d’attributs dans `grammar/verum.ebnf`.
2. **Cette bibliothèque** — des types sommes, des enregistrements et des
   fonctions pures ordinaires en Verum qui reflètent les primitives côté
   noyau.
3. **Des ponts de décharge vers le noyau** — des axiomes
   `@kernel_discharge("<intrinsic>")` reliant les analyses statiques non
   décidables au noyau de preuves, selon le même schéma que
   `core.verify.separation_soundness` et `core.verify.codegen_soundness`.

La discipline d’usage substructural (`Linear`, `Affine`, `Relevant`,
`Unrestricted`) s’attache orthogonalement au site de liaison via
`@quantity(...)` plutôt que de dupliquer les variantes de `Capability`.

## Choisir un sous-module ATS-V {#choosing-an-atsv-submodule}

| Besoin | Utiliser | Surface principale |
| --- | --- | --- |
| Déclarer des capacités, frontières, niveaux, strates et cycles de vie de module | `core.architecture.types`, `core.architecture.parse` | `Capability`, `capability_*`, `Boundary`, `Foundation`, `Tier`, `MsfsStratum`, `Lifecycle`, `arch_module_canonical_fields`, `ArchParseError` |
| Enregistrer des capacités personnalisées ou inspecter le catalogue de 46 antipatterns | `core.architecture.capability_ontology`, `core.architecture.anti_patterns` | `CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`, `AntiPatternCode`, `AntiPatternViolation`, `anti_pattern_code_str` |
| Modéliser l’évolution architecturale, les compromis contrefactuels et les refactorisations adjointes | `core.architecture.mtac`, `core.architecture.counterfactual`, `core.architecture.adjunction` | `ArchEvolution`, `ModalAssertion`, `CounterfactualReport`, `Refactoring`, `AdjunctionVerdict`, `RefactoringChain` |
| Vérifier l’équivalence de Yoneda à cinq observateurs, la composition typée `A ⊗ B` et les invariants de corpus | `core.architecture.yoneda`, `core.architecture.composition`, `core.architecture.corpus`, `core.architecture.phase` | `YonedaVerdict`, `CompositionResult`, `CorpusInvariant`, `CorpusReport`, `ArchPhaseReport` |
| Injection de dépendances à l’exécution ou décharge formelle de certificats de preuve | [`core.context`](./context.md), [`core.proof`](./proof.md) | `context` / `provide` / `using [...]`, `ProofCertificate` |

## Démarrage rapide {#quick-start}

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Http2, NetDirection.Inbound)],
    requires: [Capability.Persist(PersistenceMedium.DatabaseMedium("postgres/main"))],
    at_tier: Tier.Aot,
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module example.order_gateway;

mount core.architecture.types.{
    Foundation,
    Lifecycle,
    MsfsStratum,
    capability_http2_inbound,
    capability_persist_database,
    capability_tag,
    foundation_directly_subsumed_by,
    lifecycle_rank,
    stratum_is_admissible,
};
mount core.architecture.anti_patterns.{AntiPatternCode, anti_pattern_code_str};

fn main() {
    let ingress = capability_http2_inbound();
    let db = capability_persist_database("postgres/main");
    assert_eq(capability_tag(ingress), "network");
    assert_eq(capability_tag(db), "persist");
    assert(stratum_is_admissible(MsfsStratum.LFnd));
    assert(!stratum_is_admissible(MsfsStratum.LAbs));
    assert(foundation_directly_subsumed_by(Foundation.Mltt, Foundation.Cic));
    assert(lifecycle_rank(Lifecycle.Theorem("v1")) > lifecycle_rank(Lifecycle.Definition));
    assert_eq(anti_pattern_code_str(AntiPatternCode.CapabilityEscalation), "ATS-V-AP-001");
    print("architecture invariants ok\n");
}
```

## Déclarations de modules, syntaxe d’attribut et couverture {#module-declarations-attribute-syntax-and-coverage}

### Portée d’application {#enforcement-scope}

- **Porte de couverture de la bibliothèque standard :** la couverture des
  attestations `@arch_module(...)` à travers `core/` est complète — chaque
  fichier `.vr` portant un en-tête de fichier `module core;` ou
  `module core.<path>;` déclare une unique frontière de module
  `@arch_module(...)` analysée comme valide, appliquée en continu par le test
  d’alignement croisé `pin_universal_arch_module_coverage_in_core` dans
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
- **Ce qui est exclu ou rejeté :** les fichiers sans en-tête
  `module core...;` ne sont pas vérifiés par cette porte de couverture
  stdlib. Les commentaires mentionnant `@arch_module`, les attributs
  placés sur des fonctions et les attributs placés sur des sous-modules
  en ligne ne comptent pas comme déclarations au niveau fichier. Des
  attributs `@arch_module(...)` répétés sur une même frontière de module
  ou des noms de champs répétés au sein d’un même attribut sont rejetés
  comme déclarations en double.
- **Modules utilisateur non annotés :** lors de la compilation, les
  modules sans déclaration `@arch_module(...)` reçoivent
  `shape_default_for_unannotated()` et passent les vérifications de
  manière triviale en mode souple (`strict: false`).
- **Portée du contrôle :** la porte de couverture valide la présence de
  l’attribut et la syntaxe de ses arguments ; elle n’établit pas la
  correction fonctionnelle ni la complétude de l’analyse architecturale
  d’un module.

### Syntaxe des arguments d’attribut (`:` vs `=`) {#attribute-argument-syntax-vs}

La syntaxe canonique `@arch_module(...)` utilise des arguments nommés
séparés par deux-points (`field: value`) :

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;
```

L’analyseur d’attributs du noyau (`crates/verum_kernel/src/arch_parse.rs`)
accepte également les arguments nommés séparés par un signe égal
(`field = value`), tels que :

```verum
@arch_module(lifecycle = Lifecycle.Definition)
module core.sys.windows.winerror;
```

Les deux formes se projettent sur la même répartition d’analyseur à 13
champs. Les arguments positionnels sans nom de champ sont toujours rejetés
avec `ArchParseError.InvalidValue`.

### Intention d’auteur et `Lifecycle.Definition` {#authored-intent-and-lifecycle-definition}

`Lifecycle.Definition` identifie une définition plutôt qu’un théorème
prouvé. N’ajoutez pas d’étiquettes de théorème, d’invariants préservés ni
de témoins de preuve dans le seul but de satisfaire la couverture.
N’ajoutez que les contraintes et les preuves effectivement fournies par
le module. En particulier, un champ `requires` ou `exposes` omis enregistre
`false` dans `ModuleShape.capability_fields` (`CapabilityFieldPresence`) et
n’impose aucune contrainte d’auteur, tandis qu’une liste explicitement
vide (`requires: []`) enregistre `true` et contraint cette surface à être
vide.

Une déclaration doit toujours être interprétée conjointement avec les
opérations résolues du compilateur, les entrées d’analyse disponibles et
toute preuve vérifiée indépendamment. Voir
[l’architecture inférée et figée](../architecture-types/ats-v2-direction.md)
pour les rôles distincts des déclarations, des dépendances inférées et des
obligations de preuve.

## Inventaire des modules {#module-roster}

| Fichier | Rôle |
| --- | --- |
| `types.vr` | Primitives canoniques (`Capability`, `Boundary`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`, `VerifyStrategy`, `CveClosure`, `CveAxisMode`, `ModuleShape`, `CapabilityFieldPresence`, `CapabilitySchema`, `ShapeDeclarations`), constructeurs intelligents `capability_*`, types de spécification CVE et fonctions auxiliaires pures |
| `parse.vr` | Type d’erreur d’analyse `@arch_module(...)` (`ArchParseError`) et liste canonique des 13 champs (`arch_module_canonical_fields`) |
| `capability_ontology.vr` | Registre de capacités personnalisées (`CapabilityRegistration`, `ATS_V_CANONICAL_CAPABILITIES`) |
| `anti_patterns.vr` | Catalogue de 46 motifs (`AntiPatternCode`, `AntiPatternViolation`, `Severity`, `DiagnosticContext`), fonctions auxiliaires pures de liste et ponts de décharge vers le noyau |
| `mtac.vr` | Calcul Architectural Modal-Temporel (`TimePoint`, `Decision`, `DecisionOption`, `Observer`, `ArchProposition`, `ModalAssertion`, `ArchEvolution`, `ComplexityClass`, `Reversibility`, `CounterfactualPair`, `AdjunctionWitness`) |
| `counterfactual.vr` | Raisonnement contrefactuel non destructif (`ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport`) |
| `adjunction.vr` | Analyseur d’adjonction de refactorisation (`CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis`) |
| `yoneda.vr` | Vérificateur d’équivalence de Yoneda (`ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict`) |
| `composition.vr` | Composition typée `A ⊗ B` (`CompositionResult`) et pont d’associativité |
| `corpus.vr` | Invariants inter-cogs (`CorpusInvariant`, `CorpusViolation`, `CorpusReport`) |
| `phase.vr` | Surface de l’orchestrateur de phase de compilation (`ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport`) |
| `mod.vr` | Racine du module chapeau et réexportations |

## Champs canoniques d’`@arch_module` et erreurs d’analyse (`parse.vr`) {#canonical-archmodule-fields-and-parser-errors-parse-vr}

`arch_module_canonical_fields()` renvoie exactement les 13 noms de champs
acceptés dans `@arch_module(...)`, figés par
`arch_module_field_count_invariant()`.

| Champ | Forme de valeur acceptée | Signification |
| --- | --- | --- |
| `exposes` | `List<Capability>` | Capacités exposées à l’extérieur par le module |
| `requires` | `List<Capability>` | Capacités requises auprès des modules pairs |
| `preserves` | `List<BoundaryInvariant>` | Invariants de frontière respectés à travers les appels internes |
| `consumes` | `List<Text>` | Budgets de ressources linéaires/affines au format `<resource_kind>/<positive_int> <unit>` (`bytes`, `ops`, `ms` ou `ns`) |
| `at_tier` | `Tier` | Niveau d’exécution autorisé (`Interp`, `Aot`, `Gpu`, `Check` ou `MultiTier([...])`) |
| `foundation` | `Foundation` | Profil de fondation méta-théorique (par défaut `Foundation.ZfcTwoInacc`) |
| `stratum` | `MsfsStratum` | Position dans l’espace des modules MSFS (par défaut `MsfsStratum.LFnd` ; `LAbs` est interdit) |
| `lifecycle` | `Lifecycle` | Stade de maturation épistémique |
| `cve_closure_C` | `Text` | Chemin de témoin constructif (axe K/C de `CveClosure`) |
| `cve_closure_V_strategy` | `VerifyStrategy` | Étape de l’échelle de vérification (axe V de `CveClosure`) |
| `cve_closure_E` | `Text` | Point d’entrée exécutable ou commande d’audit (axe E de `CveClosure`) |
| `composes_with` | `List<Text>` | Chemins de modules pairs composés avec ce cog |
| `strict` | `Bool` | Bascule de mode strict (`true` transforme les fermetures CVE manquantes et les avertissements souples en erreurs bloquantes) |

### `ArchParseError` {#archparseerror}

`core.architecture.parse` expose l’énumération à cinq variantes
`ArchParseError` — implémentant `Display`, `Debug`, `PartialEq` et `Eq` —
ainsi que `arch_parse_error_tag(e: ArchParseError) -> Text` :

| Variante | `arch_parse_error_tag` | Quand elle est levée |
| --- | --- | --- |
| `UnknownField { name: Text, suggestion: Maybe<Text> }` | `"unknown_field"` | Le nom de champ est hors de la liste des 13 champs (inclut une suggestion orthographique proche lorsqu’elle est disponible) |
| `InvalidValue { field: Text, expected: Text }` | `"invalid_value"` | La valeur d’argument a la mauvaise forme AST ou a été passée de manière positionnelle |
| `MissingRequired { field: Text }` | `"missing_required"` | Un champ obligatoire a été omis en mode strict |
| `UnknownVariant { kind: Text, value: Text }` | `"unknown_variant"` | Nom de variante non reconnu pour `ResourceTag`, `ExecTarget`, `PrivilegeRealm`, `Tier`, etc. |
| `NotAnArchModuleAttribute` | `"not_an_arch_module_attribute"` | L’expression passée à l’analyseur n’est pas un appel `@arch_module(...)` |

Côté noyau (`crates/verum_kernel/src/arch_parse.rs`), les attributs
`@arch_module` en double ou les noms de champs en double au sein d’un
même attribut sont en outre rejetés avec une erreur de déclaration en
double.

## Primitives canoniques et constructeurs intelligents (`types.vr`) {#canonical-primitives-and-smart-constructors-types-vr}

### Capacités et familles d’étiquettes {#capabilities-and-tag-families}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Types d’étiquettes associés :

- `ResourceTag` : `Database(Text)`, `File(Text)`, `Memory(Text)`, `Config(Text)`, `Logger`, `Random`, `CustomResource(Text)`.
- `ExecTarget` : `Ffi(Text, Text)`, `Syscall(Int)`, `Program(Text)`, `CustomTarget(Text)`.
- `PrivilegeRealm` : `Admin`, `Root`, `Audit`, `CustomRealm(Text)`.
- `TaskLifetime` : `ScopedToParent`, `Detached`, `Deadlined(Int)`.
- `ExpirationPolicy` : `AtUnixTime(Int)`, `AfterDuration(Int)` (millisecondes), `OnEvent(Text)`, avec les fonctions auxiliaires `expiration_after_duration(d: &core.time.duration.Duration) -> ExpirationPolicy` et `expiration_at_seconds(unix_seconds: Int) -> ExpirationPolicy`.
- `PersistenceMedium` : `Disk(Text)`, `DatabaseMedium(Text)`, `DistributedLog(Text)`.
- `NetProtocol` : `Tcp`, `Udp`, `Unix`, `Tls`, `Quic`, `Http`, `Http2`, `Http3`, `Grpc`, `WebSocket`, `Mqtt`, `Amqp`.
- `NetDirection` : `Inbound`, `Outbound`, `Bidirectional`.
- `CapabilitySchema { description: Text, transfers_privilege: Bool, subsumed_by: List<Text> }` avec repli conservateur `capability_schema_inferred_default()`.

#### Constructeurs intelligents de `Capability` (`capability_*`) {#capability-smart-constructors-capability}

| Constructeur | Signature | Valeur `Capability` équivalente |
| --- | --- | --- |
| `capability_time_bounded` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.TimeBound(ExpirationPolicy.AfterDuration(d.as_millis()))` |
| `capability_spawn_structured` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.ScopedToParent)` |
| `capability_spawn_detached` | `fn() -> Capability` | `Capability.Spawn(TaskLifetime.Detached)` |
| `capability_spawn_deadlined` | `fn(d: &core.time.duration.Duration) -> Capability` | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))` |
| `capability_persist_database` | `fn(connection_tag: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` |
| `capability_persist_disk` | `fn(path: Text) -> Capability` | `Capability.Persist(PersistenceMedium.Disk(path))` |
| `capability_persist_log` | `fn(topic: Text) -> Capability` | `Capability.Persist(PersistenceMedium.DistributedLog(topic))` |
| `capability_http_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)` |
| `capability_http2_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)` |
| `capability_http3_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)` |
| `capability_http_outbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)` |
| `capability_grpc_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)` |
| `capability_websocket_inbound` | `fn() -> Capability` | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)` |

### Frontières, fondations, niveaux, strates et cycles de vie {#boundaries-foundations-tiers-strata-and-lifecycles}

```verum
public type Boundary is {
    messages_in:        List<MessageType>,
    messages_out:       List<MessageType>,
    capability_handoff: List<Capability>,
    invariants:         List<BoundaryInvariant>,
    wire_encoding:      WireEncoding,
    physical_layer:     BoundaryPhysicalLayer,
};

public type Foundation is
    | ZfcTwoInacc
    | Hott
    | Cubical
    | Cic
    | Mltt
    | Eff
    | CustomFoundation(Text, Text);

public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);

public type MsfsStratum is
    | LFnd
    | LCls
    | LClsTop
    | LAbs;

public type Lifecycle is
    | Hypothesis(ConfidenceLevel)
    | Plan(Text)
    | Postulate(Text)
    | Definition
    | Conditional(List<Text>)
    | Theorem(Text)
    | Interpretation(Text)
    | Retracted(Text, Maybe<Text>)
    | Obsolete(Text, Maybe<Text>);
```

- **Types auxiliaires de frontière :** `MessageType` (`TypedMessage(Text, Text)`, `CapabilityTransfer(Text)`, `ControlFrame(Text)`, `RawMessage`), `BoundaryInvariant` (`AllOrNothing`, `DeterministicSerialisation`, `AuthenticatedFirst`, `BackpressureHonoured`, `CustomInvariant(Text)`), `WireEncoding` (`VerumNative`, `ProtoBuf(Text)`, `JsonEncoding(Text)`, `MsgPack`, `RawBytes`) et `BoundaryPhysicalLayer` (`Intracrate`, `Intracess`, `Ipc`, `NetworkLayer`).
- **Subsomption de fondations (`foundation_directly_subsumed_by`) :** réflexive sur toutes les variantes non personnalisées plus deux inclusions canoniques sans pont — `Mltt` dans `Cic` et `Hott` dans `Cubical`. Les paires inter-paradigmes (telles que `ZfcTwoInacc` et `Hott`) requièrent un `@framework(bridge_corpus, ...)` explicite. Étiqueter `Foundation.Hott` ou `Foundation.Cubical` sur du code implémenté en Verum standard (`ZfcTwoInacc`) déclenche `FoundationForgery` (`ATS-V-AP-023`).
- **Compatibilité de niveaux (`tier_compatible_with`) :** réflexive sur `Interp`, `Aot` et `Gpu`, et appartenance ensembliste vis-à-vis de `MultiTier`. `Tier.Check` (vérification de types uniquement) est incompatible avec tout niveau exécutable.
- **Admissibilité de strate (`stratum_is_admissible`) :** `true` pour `LFnd`, `LCls` et `LClsTop` ; `false` exclusivement pour `LAbs` (revendiquer `LAbs` déclenche `ATS-V-AP-011`).
- **Ensemble ordonné des rangs de cycle de vie (`lifecycle_rank` et `lifecycle_cve_glyph`) :**
  `Theorem` (rang 6, `"T"`) `>` `Definition` / `Conditional` (rang 5, `"D"` / `"C"`) `>` `Postulate` (rang 4, `"P"`) `>` `Plan` (rang 3, `"Plan"`) `>` `Hypothesis` (rang 2, `"H"`) `>` `Interpretation` (rang 1, `"I"`, rejeté dans les corpus matures par `lifecycle_is_mature_corpus_forbidden`) `>` `Retracted` / `Obsolete` (rang 0, `"✗"` / `"O"`).
- **Fermeture CVE (`VerifyStrategy`, `CveClosure`, `CveAxisMode`) :** `VerifyStrategy` ordonne les neuf stratégies de `Runtime` (0) à travers `Static`, `Fast`, `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, jusqu’à `Synthesize` (8) via `verify_strategy_rank`. `cve_closure_degree(cve)` compte les axes renseignés (`0..=3`), et `cve_closure_is_fully_closed(cve)` est vrai ssi les trois axes sont définis. `CveAxisMode` (`Positive`, `Partial`, `Absent`) et `seven_configurations_closure_witness(c, v, e)` associent chaque triplet de l’espace de configuration à 27 cellules à son glyphe canonique de cycle de vie productif (`"[T]"`, `"[C]"`, `"[H]"` ou `"[I]"`).

### `ModuleShape` et garde-fous purs de correction {#moduleshape-and-pure-soundness-pins}

`ModuleShape` est l’empreinte agrégée construite à partir de `@arch_module(...)`
(`exposes`, `requires`, `capability_fields: CapabilityFieldPresence`,
`preserves`, `consumes`, `at_tier`, `foundation`, `stratum`,
`cve_closure`, `lifecycle`, `composes_with`, `strict` et
`declarations: Maybe<ShapeDeclarations>`). Des fonctions auxiliaires d’étiquettes
pures (`tier_tag`, `stratum_tag`, `foundation_tag`, `lifecycle_tag`,
`verify_strategy_tag`, `capability_tag`, `cve_axis_mode_tag`) et des
garde-fous d’invariants décidables (`lifecycle_rank_strict_order_holds`,
`stratum_l_abs_unique_inadmissible`, `foundation_canonical_inclusions_hold`,
`tier_check_runs_nothing`, `seven_configurations_closure_exhaustive`)
s’exécutent directement en Verum sans traverser vers le noyau.

## Types de spécification CVE (`types.vr`) {#cve-specification-types-types-vr}

`core.architecture.types` opérationnalise les primitives des lois
architecturales CVE empaquetées optionnellement dans `ShapeDeclarations`
(construit vide via `shape_declarations_empty()`).

| Type | Variantes / Champs | Fonctions auxiliaires pures et sémantique |
| --- | --- | --- |
| `ExecutabilitySense` | `StructuralReadiness` \| `CurrentExecution` \| `PostFactumChronicle` | `executability_sense_tag`, `executability_sense_is_canonical_e`, `executability_sense_canonical_unique`. Seul `StructuralReadiness` constitue le contenu canonique de l’axe CVE-E. |
| `CognitiveSubstrate` | `AnalyticDecompositional` \| `HolisticRelational` \| `ActionCentric` \| `TraditionTransmitting` | `cognitive_substrate_tag`, `cognitive_substrate_default` (`AnalyticDecompositional`), `cognitive_substrate_default_is_analytic`. Les cogs `[T]` en mode strict sans divulgation explicite déclenchent `ATS-V-AP-038`. |
| `FormalAnchoring` | `CurryHowardLawvere` \| `AutomataTheory` \| `ControlTheory` \| `DistributedProtocols` \| `FunctionalSystems` \| `InstitutionalDesign` \| `CustomAnchoring(Text)` | `formal_anchoring_tag`, `formal_anchoring_default` (`CurryHowardLawvere`), `formal_anchoring_default_is_chl`. Les affirmations non CHL sans ancrage déclenchent `ATS-V-AP-039`. |
| `CveThresholdK` | `FullWitness` \| `TypedSchema` \| `ReferenceImplBounded` | `cve_threshold_k_tag` — seuil suffisant de l’axe constructif |
| `CveThresholdV` | `FullFormalProof` \| `TypecheckPlusTests` \| `NamedCertification` | `cve_threshold_v_tag` — seuil suffisant de l’axe de vérification |
| `CveThresholdE` | `StructurallyReady` \| `DeployedInOneEnv` \| `FunctorialOnly` | `cve_threshold_e_tag` — seuil suffisant de préparation structurelle |
| `Purpose` | `{ role: Text, k_min: CveThresholdK, v_min: CveThresholdV, e_min: CveThresholdE }` | `purpose_default()`, `purpose_default_is_complete()`. Met fin aux audits stricts une fois les seuils atteints ; son omission en mode strict déclenche `ATS-V-AP-037` (`BoundlessAudit`). |
| `DefectKind` | `FalseRejection` \| `FalseAcceptance` \| `InterLayerLeak` \| `OtherDefect(Text)` | `defect_kind_tag` |
| `Resolution` | `L4Revision` \| `L2Refinement` \| `OtherResolution(Text)` | `resolution_tag` (`L4Revision` modifie la loi architecturale ; `L2Refinement` affine la méthodologie) |
| `ArchitecturalDefect` | `{ short_name, arch_version, submitted_on, submitter, kind, witness_artefact, application_context, observed_result, expected_result, proposed_resolution }` | Enregistrement structuré de provenance pour les défauts déposés contre l’architecture elle-même |
| `FixpointClass` | `{ category: FixpointCategory, endomorphism_class: EndomorphismClass, theorem: FixpointTheorem }` | Classificateur de points fixes par propriété universelle avec constructeurs intelligents `fixpoint_class_banach()`, `fixpoint_class_tarski()`, `fixpoint_class_adamek()`, `fixpoint_class_custom_fixpoint(citation)`, `fixpoint_class_tag`, `fixpoint_class_is_canonical`, `fixpoint_class_tags_distinct`, `fixpoint_class_canonical_triples` |
| `SelfReferenceWitness` | `{ operator: Text, fixed_point: Text, fixpoint_class: FixpointClass }` | Réarticule les formes de modules autoréférentielles comme `(T_X, Fix(T_X))` ; son absence sur des formes autoréférentielles déclenche `ATS-V-AP-040` (`SelfReferenceWithoutOperator`). Espace réservé de test : `self_reference_witness_unspecified()`. |

`FixpointCategory` possède les variantes `CompleteMetricSpace`,
`CompleteLattice`, `CocompleteCategory` et `CustomCategory(Text)` ;
`EndomorphismClass` possède `Contracting`, `Monotone`, `ContinuousFunctor`
et `CustomEndomorphismClass(Text)` ; `FixpointTheorem` possède `Banach`,
`Tarski`, `Adamek` et `Custom(Text)`.

## Ontologie des capacités personnalisées (`capability_ontology.vr`) {#custom-capability-ontology-capabilityontology-vr}

Chaque `Capability.CustomCapability(name)` utilisé dans une déclaration
`@arch_module(...)` doit figurer dans `ATS_V_CANONICAL_CAPABILITIES` (ou
dans un registre étendu par le corpus). Les noms personnalisés non
enregistrés échouent au contrôle de l’ontologie des capacités afin qu’un cog
ne puisse pas fabriquer d’étiquettes privilégiées en ligne.

```verum
public type CapabilityRegistration is {
    name:                Text,
    description:         Text,
    transfers_privilege: Bool,
    deprecation:         Maybe<Text>,
};
```

### `ATS_V_CANONICAL_CAPABILITIES` {#atsvcanonicalcapabilities}

| `name` | `transfers_privilege` | Description |
| --- | --- | --- |
| `"logger"` | `false` | Collecteur de journalisation structurée pour l’émission d’enregistrements de journaux |
| `"metrics"` | `false` | Émetteur de métriques pour compteurs, jauges et histogrammes |
| `"tracing"` | `false` | Émetteur de segments de traçage distribué |
| `"config_read"` | `false` | Accès en lecture seule au magasin de configuration |
| `"config_admin"` | `true` | Mutation de configuration de niveau administrateur |
| `"supervisor_spawn"` | `false` | Lancement d’une tâche enfant dans un arbre de supervision structuré |
| `"kernel_intrinsic"` | `true` | Invocation d’une intrinsèque du noyau via `@kernel_discharge` |

Toutes les entrées canoniques portent actuellement `deprecation: Maybe.None`.

## Catalogue d’antipatterns (`anti_patterns.vr`) {#anti-pattern-roster-antipatterns-vr}

`AntiPatternCode` énumère 46 antipatterns canoniques répartis sur cinq
bandes, chacun associé à un code stable `ATS-V-AP-NNN` par
`anti_pattern_code_str` et à un identifiant court par `anti_pattern_name`.
`anti_pattern_full_roster()` renvoie les 46 entrées (figées par
`anti_pattern_roster_size_invariant()`), et `anti_pattern_is_proof_honesty`
identifie la bande d’honnêteté des preuves.

| Bande | Codes | Motifs représentatifs |
| --- | --- | --- |
| Cœur capacités et composition | `ATS-V-AP-001`..`010` | `CapabilityEscalation`, `CapabilityLeak`, `DependencyCycle`, `TierMixing`, `FoundationDrift`, `RegisterMixing`, `TxStraddling`, `ResourceStraddling`, `LifecycleRegression`, `CveIncomplete` |
| Extensions frontières, cycle de vie et ontologie | `ATS-V-AP-011`..`026` | `AbsoluteBoundaryAttempt`, `InvariantViolation`, `DanglingMessageType`, `UnauthenticatedCrossing`, `DeterministicViolation`, `CapabilityDuplication`, `OrphanCapability`, `MissingHandoff`, `FoundationDowngrade`, `TimeBoundLeakage`, `PersistenceMismatch`, `CapabilityLaundering`, `FoundationForgery`, `TransitiveLifecycleRegression`, `DeclarationDrift`, `FoundationContentMismatch` |
| Branches modales-temporelles MTAC | `ATS-V-AP-027`..`032` | `TemporalInconsistency`, `CounterfactualBrittleness`, `MissedAdjoint`, `UniversalPropertyViolation`, `PhantomEvolution`, `YonedaInequivalentRefactor` |
| Bande d’hygiène d’articulation CVE | `ATS-V-AP-033`..`040` | `RetractedCitationUse`, `HypothesisWithoutMaturationPlan`, `InterpretationInMatureCorpus`, `ObserverImpersonation`, `BoundlessAudit`, `ImplicitSubstrate`, `AnchoringOverextension`, `SelfReferenceWithoutOperator` |
| Bande d’honnêteté des preuves et anti-détournement de récompense | `ATS-V-AP-041`..`046` | `VacuousContract`, `SilentAdmitLeak`, `BareBoolWitnessField`, `MissingNonVacuityWitness`, `UncertifiedBuiltinOrAxiom`, `MissingNegativeControl` |

Chaque `AntiPatternViolation` porte `code`, `severity: Severity`
(`Error`, `Warning` ou `Hint`, étiqueté par `severity_tag`), `summary`,
`human_message` et `auto_fix_suggestion: Maybe<Text>`.
`DiagnosticContext` fournit `cog_name` et `parent_module: Maybe<Text>`
(valeur par défaut via `diagnostic_context_default()`).

## Calcul Architectural Modal-Temporel (`mtac.vr`) {#modal-temporal-architectural-calculus-mtac-vr}

MTAC modélise l’architecture comme un foncteur du temps, des décisions et
des observateurs vers les formes de modules à l’aide de `TimePoint`
(`Past(Int)`, `Now`, `Future(Int)`, `Counterfactual(Text)`), `Decision` /
`DecisionOption`, `Observer` (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`), `ArchProposition` (`HasCapability(Text)`,
`FoundationStable`, `PublicApiUnchanged`, `CustomProposition(Text)`),
`ModalAssertion`, `ArchEvolution` (`ComplexityClass`, `Reversibility`),
`CounterfactualPair` et `AdjunctionWitness`.

```verum
public type ModalAssertion is
    | Necessity(ArchProposition)
    | Possibility(ArchProposition)
    | Eventually(ArchProposition)
    | Always(ArchProposition)
    | Until(ArchProposition, ArchProposition)
    | CounterfactualImpl(ArchProposition, ArchProposition);
```

Fonctions auxiliaires pures et garde-fous de correction : `time_point_tag`,
`time_point_precedes` (treillis non linéaire ; des branches contrefactuelles
distinctes sont incomparables), `decision_is_resolved`, `observer_tag`,
`observer_full_canonical_roster` (liste exacte à cinq observateurs, figée
par `observer_roster_size_invariant`), `modal_assertion_tag`,
`modal_is_temporal`, `modal_is_modal` (`modal_temporal_disjoint`),
`arch_proposition_tag`, `adjunction_witness_is_adjoint_of`
(`adjunction_mirror_symmetry`) et `time_counterfactual_branches_isolated`.

## Raisonnement contrefactuel (`counterfactual.vr`) {#counterfactual-reasoning-counterfactual-vr}

L’évaluation non destructive « et si » compare des décisions de
`ModuleShape` de base et alternatives sur 11 projections de référence
`ArchMetric` plus `CustomMetric(Text)` (`MetricValue` : `IntegerMetric`,
`FloatMetric`, `CategoricalMetric`, `UnknownMetric`) et évalue chaque
proposition de stabilité vers un `InvariantStatus` (`HoldsBoth`,
`HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`).

```verum
public type CounterfactualReport is {
    schema_version:         Int,
    pair_name:              Text,
    base_decision:          Text,
    alt_decision:           Text,
    metric_comparisons:     List<MetricComparison>,
    invariant_evaluations:  List<InvariantEvaluation>,
    overall_stable:         Bool,
    diverging_metric_count: Int,
};
```

Fonctions auxiliaires pures et garde-fous : `arch_metric_tag`,
`metric_value_tag`, `invariant_status_tag`, `invariant_status_is_stable`,
`report_overall_stable_predicate` (renvoie `true` ssi
`invariant_evaluations` est non vide et chaque entrée vaut
`InvariantStatus.HoldsBoth`), `report_diverging_metric_count_predicate`,
`invariant_status_uniqueness_pin` et `empty_invariants_unstable_pin`.

## Analyseur d’adjonction (`adjunction.vr`) {#adjunction-analyzer-adjunction-vr}

Modélise les refactorisations comme des paires de foncteurs adjoints
`F: Old → New ⊣ G: New → Old` sur quatre reconnaisseurs canoniques
(`InlineExtract`, `SpecialiseGeneralise`, `DecomposeCompose`,
`StrengthenWeaken`) plus `CustomAdjunction(Text)` avec
`RefactoringDirection` (`Forward` ou `Backward`). L’analyse renvoie une
`AdjunctionAnalysis` portant `PreservedCoverage`, `GainedCoverage` et
`AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`,
`PreservationFailure`, `GainClaimFailure`). Les chaînes séquentielles se
composent via `RefactoringChain` et `ChainAnalysis` ; les chaînes vides
sont rejetées par `chain_acceptance_predicate` (figé par
`empty_chain_rejected_pin` et `verdict_acceptance_uniqueness_pin`).
Fonctions auxiliaires pures : `canonical_adjunction_tag`,
`refactoring_direction_tag`, `adjunction_verdict_tag`,
`adjunction_verdict_is_accepted`, `all_preservation_holds` et
`all_gain_holds`.

## Vérificateur d’équivalence de Yoneda (`yoneda.vr`) {#yoneda-equivalence-checker-yoneda-vr}

`YonedaVerdict` agrège des enregistrements `ObserverAgreement`
(`AgreementStatus` : `Agree` ou `Disagree`) comparant les projections
`ShapeObservation` (`EndUserView`, `PeerCogView`, `StakeholderView`,
`AuditorView`, `AdversaryView`) sur la liste canonique des cinq
observateurs :

```verum
public type YonedaVerdict is {
    schema_version:     Int,
    agreements:         List<ObserverAgreement>,
    equivalent:         Bool,
    disagreement_count: Int,
};
```

`yoneda_verdict_equivalent_predicate` renvoie `true` ssi `agreements` est
non vide et `all_agreements_agree` est vrai ; `count_disagreements`
décompte les entrées `Disagree`, et le pont vers le noyau
`kernel_arch_yoneda_canonical_roster_complete` exige que la liste complète
des cinq observateurs soit présente. Fonctions auxiliaires et garde-fous
associés : `observation_observer_tag`, `agreement_status_tag`,
`empty_agreements_not_equivalent_pin` et `agreement_status_disjoint_pin`.

## Composition (`composition.vr`) {#composition-composition-vr}

La composition typée `A ⊗ B` renvoie `CompositionResult`
(`Composed(ModuleShape)` ou `Rejected(List<AntiPatternViolation>)`) avec les
fonctions auxiliaires `composition_result_is_composed`,
`composition_result_tag` et `composition_result_violation_count`. Une
composition bien formée vérifie le flux de capacités
(`B.requires ⊆ A.exposes`), la compatibilité des fondations, la
compatibilité des niveaux, l’admissibilité de strate (pas de `LAbs`) et
l’acyclicité ; l’associativité `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)` est adossée à
`kernel_arch_composition_associative`.

## Invariants de corpus (`corpus.vr`) {#corpus-invariants-corpus-vr}

La vérification inter-cogs contrôle quatre règles canoniques
`CorpusInvariant` sur le graphe de dépendances monté (renvoyées par
`corpus_invariant_full_list`, figées par
`corpus_invariant_roster_size_invariant`) :

- `NoCircularDependencies` (`"no_circular_dependencies"`) — le graphe de composition est acyclique sur l’ensemble des cogs.
- `FoundationConsistency` (`"foundation_consistency"`) — les cogs partagent une fondation ou déclarent un `@framework(bridge_corpus, ...)` explicite.
- `NoLAbsClaim` (`"no_l_abs_claim"`) — aucun cog ne déclare `MsfsStratum.LAbs`.
- `CapabilityClosure` (`"capability_closure"`) — chaque capacité requise est exposée par un cog producteur ou enregistrée avec `transfers_privilege: true` dans `capability_ontology`.

`CorpusReport` agrège `total_cogs` et `violations: List<CorpusViolation>`
avec les fonctions auxiliaires `corpus_invariant_tag`,
`corpus_invariant_name`, `corpus_report_empty()` et
`corpus_report_is_load_bearing`.

## Orchestrateur de phase (`phase.vr`) {#phase-orchestrator-phase-vr}

`core.architecture.phase` reflète le pilote de phase du noyau dans
`crates/verum_kernel/src/arch_phase.rs` (câblé dans le pipeline du
compilateur entre l’inférence de types et la génération de code VBC dans
`crates/verum_compiler/src/pipeline/ats_v_phase.rs`). La phase parcourt
chaque module sans sortie anticipée afin que toutes les erreurs d’analyse
et violations d’antipatterns remontent en une seule passe.

Expose `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`,
`CompositionVerificationReport` et les fonctions auxiliaires pures
`module_arch_result_is_load_bearing`, `arch_phase_report_empty`,
`arch_phase_report_is_load_bearing`, `arch_phase_report_total_violations`,
`arch_phase_report_total_parse_errors`, `arch_phase_report_annotated_count`
et `composition_verification_is_load_bearing`.

## Ponts de décharge vers le noyau (`@kernel_discharge`) {#kernel-discharge-bridges-kerneldischarge}

Chaque vérification architecturale non décidable de `core.architecture` est
déclarée comme un axiome `@framework(ats_v, ...)` portant une annotation
`@kernel_discharge("<intrinsic>")` qui achemine directement vers le noyau
de preuves :

| Sous-module | Axiomes `@kernel_discharge` | Préoccupation déchargée |
| --- | --- | --- |
| `anti_patterns.vr` (noyau de base) | `kernel_arch_capability_discipline`, `kernel_arch_boundary_check`, `kernel_arch_composition_check`, `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`, `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`, `kernel_arch_soundness_v0` | Discipline des capacités de base, frontière, composition, cycle de vie, fondation, fermeture CVE, répartition complète des 46 motifs et témoin de correction bout-en-bout |
| `anti_patterns.vr` (fermetures de durcissement) | `kernel_arch_capability_ontology_check`, `kernel_arch_yoneda_canonical_roster_complete`, `kernel_arch_theorem_cve_required`, `kernel_arch_consumes_format_check` | Validation des capacités personnalisées enregistrées, complétude de Yoneda sur les cinq observateurs, fermeture CVE inconditionnelle pour `Lifecycle.Theorem` et validation de la grammaire de ressources `consumes` |
| `anti_patterns.vr` (hygiène d’articulation CVE) | `kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`, `kernel_arch_interpretation_in_mature_check`, `kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`, `kernel_arch_implicit_substrate_check`, `kernel_arch_anchoring_overextension_check`, `kernel_arch_self_reference_check` | Décharge par motif pour `ATS-V-AP-033` à `ATS-V-AP-040` |
| `mtac.vr` | `kernel_arch_mtac_calculus` | Invariants structurels modaux-temporels et `ATS-V-AP-027`..`032` |
| `counterfactual.vr` | `kernel_arch_counterfactual_engine` | Moteur contrefactuel non destructif de métriques et d’invariants |
| `adjunction.vr` | `kernel_arch_adjunction_analyzer` | Classification des refactorisations adjointes et analyse de chaînes |
| `yoneda.vr` | `kernel_arch_yoneda_equivalence` | Vérificateur d’équivalence de Yoneda à cinq observateurs |
| `composition.vr` | `kernel_arch_composition_engine`, `kernel_arch_composition_associative` | Bonne formation de `A ⊗ B` et garde-fou d’associativité |
| `corpus.vr` | `kernel_arch_corpus_verify` | Parcoureur d’invariants de corpus inter-cogs (`verify_corpus`) |
| `phase.vr` | `kernel_arch_phase_orchestrator` | Pilote de phase ATS-V du compilateur (`run_arch_phase`) |

## Alignement croisé {#cross-side-alignment}

Les primitives côté noyau vivent dans `crates/verum_kernel/src/arch*.rs`,
et `crates/verum_kernel/tests/k_arch_v_alignment.rs` verrouille les deux
versants ensemble afin que toute dérive de variante, de champ, d’étiquette
ou de fonction auxiliaire fasse échouer l’intégration continue avant fusion.
Cela suit la même discipline de source unique de vérité que
`crates/verum_common/src/well_known_types.rs` et `core/base/primitives.vr`.

## Statut {#status}

| Fichier | Statut | Suite de conformité |
| --- | --- | --- |
| `mod.vr` | **partial** | — (réexportations chapeau de sous-modules vérifiés) |
| `types.vr` | **partial** | [core-tests/architecture/types](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/types) |
| `anti_patterns.vr` | **partial** | [core-tests/architecture/anti_patterns](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/anti_patterns) |
| `mtac.vr` | **partial** | [core-tests/architecture/mtac](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/mtac) |
| `counterfactual.vr` | **partial** | [core-tests/architecture/counterfactual](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/counterfactual) |
| `adjunction.vr` | **partial** | [core-tests/architecture/adjunction](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/adjunction) |
| `yoneda.vr` | **partial** | [core-tests/architecture/yoneda](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/yoneda) |
| `capability_ontology.vr` | **partial** | [core-tests/architecture/capability_ontology](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/capability_ontology) |
| `composition.vr` | **partial** | [core-tests/architecture/composition](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/composition) |
| `corpus.vr` | **partial** | [core-tests/architecture/corpus](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/corpus) |
| `phase.vr` | **partial** | [core-tests/architecture/phase](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/phase) |
| `parse.vr` | **partial** | [core-tests/architecture/parse](https://github.com/verum-lang/verum/tree/main/core-tests/architecture/parse) |

## Voir aussi {#see-also}

- [Architecture inférée et figée](../architecture-types/ats-v2-direction.md) — rôles distincts des déclarations d’auteur, des dépendances inférées et des obligations de preuve.
- [Stdlib → proof](./proof.md) — décharge vers le noyau de preuves et certificats.
- [Stdlib → math](./math.md) — strates MSFS et registres de cadres référencés par `@arch_module`.
- [Stdlib → action](./action.md) — exécutions côté DC et vérification de cohérence.
