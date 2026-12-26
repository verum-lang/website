---
sidebar_position: 92
title: "Allineamento cross-side — test pin kernel ↔ Verum"
description: "Come le dichiarazioni `core.architecture.*` lato Verum restano allineate con enum, struct e helper `verum_kernel::arch*` lato Rust. Disciplina dei pin, rilevamento delle derive e inventario bidirezionale completo."
slug: "/it/docs/architecture-types/cross-side-pin"
locale: "it"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Allineamento cross-side — test pin kernel ↔ Verum {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V suddivide la propria implementazione su due lati:

- Il **lato Verum** (`core/architecture/*.vr`) è la superficie che i cog
  vedono quando scrivono `@arch_module(...)` e gli helper di analisi su
  dati puri: tipi, varianti, funzioni helper e assiomi
  `@kernel_discharge(...)`.
- Il **lato kernel** (`crates/verum_kernel/src/arch*.rs`) è
  l'implementazione Rust che effettua il parsing di `@arch_module(...)`,
  costruisce le `Shape`, esegue il catalogo a 46 pattern
  (`AP-001`..`AP-046`) e scarica gli invarianti architetturali tramite
  intrinsic.

Entrambi i lati devono concordare. Il parser accetta la stringa della
variante `"Check"` per costruire `verum_kernel::arch::Tier::Check`; se il tipo lato Verum si
chiamasse `Tier.TierCheck`, nessun cog potrebbe produrre una
dichiarazione parsabile. La suite di test pin cross-side elimina questa
categoria di derive silenziose.

## 1. Cosa rimane sincronizzato {#1-what-stays-in-sync}

La disciplina dei pin copre **ogni variante condivisa, ogni tag di
variante, ogni funzione helper fissata, ogni dimensione dei roster e
ogni codice RFC stabile** del sistema di tipi architetturali. Vedere §10
per l'inventario bidirezionale completo attraverso tutti i moduli
`core/architecture/*.vr` e `crates/verum_kernel/src/arch*.rs`.

### 1.1 Primitive capability/confine {#1-1-capability-boundary-primitives}

| Elemento | Lato Verum | Lato kernel | Shape / varianti |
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
| `Boundary` (record) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 campi |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 campi |

### 1.2 Ciclo di vita / fondamenta / livello / strato {#1-2-lifecycle-foundation-tier-stratum}

| Elemento | Lato Verum | Lato kernel | Varianti |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 canoniche + 2 legacy) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 Primitive CVE (Costruttivo / Verificabile / Eseguibile) {#1-3-cve-primitives-constructive-verifiable-executable}

| Elemento | Lato Verum | Lato kernel | Shape / varianti |
|---|---|---|---|
| `Purpose` (record) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 campi (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 campi |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 campi (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 campi |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (record) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 campi |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 campi |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 campi |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Tassonomia dei difetti {#1-4-defect-taxonomy}

| Elemento | Lato Verum | Lato kernel | Shape / varianti |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 campi |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 campi |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | record (mirror sommario Verum / contesto kernel completo) |

### 1.5 Livello di corpus {#1-5-corpus-level}

| Elemento | Lato Verum | Lato kernel | Shape / varianti |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | record |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | record |

Per l'analisi degli attributi, `core.architecture.parse.ArchParseError`
rispecchia le 5 varianti canoniche degli errori Verum (`UnknownField`,
`InvalidValue`, `MissingRequired`, `UnknownVariant`,
`NotAnArchModuleAttribute`) e implementa `Display`, `Debug`, `PartialEq` ed
`Eq`, mentre `verum_kernel::arch_parse::ArchParseError` aggiunge una sesta
variante riservata al kernel, `DuplicateDeclaration`, per dichiarazioni o
campi ripetuti privi di precedenza implicita di override.

### 1.6 Allineamento delle funzioni helper {#1-6-helper-function-alignment}

La suite pin impone che i metodi kernel fissati `tag()` / `code()` /
`rank()` / predicati abbiano corrispondenti helper `public fn` lato
Verum attraverso `core/architecture/*.vr`:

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
- 13 costruttori ergonomici di capability in `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 costruttori ergonomici di `ExpirationPolicy`
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Il contratto dei test pin {#2-the-pin-test-contract}

La suite di test pin cross-side si trova in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (eseguita tramite
`cargo test -p verum_kernel --test k_arch_v_alignment`) e organizza i
propri invarianti in nove fasce strutturali:

| Fascia | Copertura |
|---|---|
| Allineamento varianti e formato | L'insieme delle varianti e le stringhe dei tag di ogni enum condiviso (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, primitive CVE, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Pin di roster e chiusura | Dimensioni esatte dei roster (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) e `seven_configurations_closure_exhaustive` esaustivo a 27 celle |
| Presenza di moduli e re-export | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` e re-export fratelli in `core/architecture/mod.vr` |
| Presenza di helper, parser e controlli | Funzioni `check_*` per tutti i 46 anti-pattern, controlli e assiomi red-team, parser per attributi tipizzati, tipi ausiliari per attributi e helper di operazionalizzazione per `counterfactual`, `adjunction` e `yoneda` |
| Copertura stdlib e registro | Copertura `@arch_module(...)` in `core/math/`, `core/verify/`, `core/proof/`, copertura universale in `core/` e `frameworks/registry.vr` rispetto a `frameworks/mod.vr` |
| Ontologia delle capability e dati red-team | `canonical_capability_registry()` statico del kernel (7 tag canonici) ↔ `capability_ontology.vr` e propagazione in `PhaseInputs` |
| Pipeline del compilatore e inferenza di capability | `Session.arch_shape_registry`, slot `PhaseInputs` cross-cog, aggregazione a livello di modulo delle citazioni `@framework`, ontologia per l'inferenza di capability a livello di corpo e walker AST |
| Walker transitivo tra peer | Walker DFS `arch_transitive.rs`, propagazione `PhaseInputs`, resolver `Session` e controllo di vitalità a profondità `≥ 2` |
| Igiene dei file pubblici | `pin_no_internal_references_in_arch_vr` garantisce che `core/architecture/*.vr` non contenga riferimenti a percorsi di specifiche interne |

**I tre invarianti strutturali:**

1. **Uguaglianza dell'insieme delle varianti.** Per ogni enum fissato in
   §1, l'insieme dei tag di variante prodotti dai metodi `tag()` /
   `code()` / `name()` lato kernel è uguale al roster canonico fissato
   e ogni token di variante corrispondente esiste sul lato Verum.
2. **Pin della dimensione dei roster.** Ogni helper di roster completo
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) è fissato alla propria
   dimensione esatta o dominio esaustivo. L'estensione di un catalogo
   richiede l'aggiornamento del pin nello stesso change-set.
3. **Presenza degli helper.** Ogni helper di operazionalizzazione deve
   esistere come `public fn <helper_name>` in `core/architecture/*.vr`,
   mentre il sistema di tipi Rust impone la controparte sul lato kernel.

Quando la CI esegue la suite pin, una deriva in qualsiasi direzione
fallisce con una diagnostica che nomina l'elemento mancante o non
corrispondente.

## 3. Perché un test reale anziché un commento {#3-why-a-real-test-rather-than-a-comment}

I commenti che affermano «l'allineamento cross-side è fissato» senza
un test eseguibile creano un *invariante mendace*: la dichiarazione lato
Verum può divergere silenziosamente dal parser del kernel (ad esempio,
dichiarando `| TierCheck` quando `verum_kernel::arch_parse::parse_tier` accetta solo
`"Check"`). `pin_tier_variants_aligned` asserisce esplicitamente sia che
`| Check` sia presente sia che `| TierCheck` sia assente, trasformando
la regola di allineamento in un controllo imposto dalla build anziché
in semplice prosa.

## 4. Aggiunta di una nuova variante — il flusso di lavoro {#4-adding-a-new-variant-the-workflow}

L'aggiunta di un nuovo concetto architetturale (una nuova variante
`Capability`, una nuova fase `Lifecycle` o un nuovo codice anti-pattern)
segue un change-set a struttura fissa:

1. **Aggiornare prima il lato kernel.** Aggiungere la variante enum Rust
   in `crates/verum_kernel/src/arch*.rs`, il relativo ramo `tag()` /
   `code()` / `name()` e qualsiasi metodo `impl` o estensione `check_*`.
2. **Aggiornare il lato Verum.** Aggiungere la variante al file
   `core/architecture/*.vr` corrispondente, oltre al relativo ramo
   helper `public fn` e al re-export in `core/architecture/mod.vr` se
   applicabile.
3. **Aggiornare il test pin.** Incrementare la dimensione attesa del
   roster e aggiungere la nuova variante/tag/controllo a
   `crates/verum_kernel/tests/k_arch_v_alignment.rs`.
4. **Aggiornare la documentazione.** Estendere la pagina di catalogo
   pertinente (anti-pattern, primitive, MTAC, CVE) per descrivere la
   nuova variante.

Un change-set privo di uno qualsiasi dei passaggi sul codice fallisce
immediatamente in CI.

## 5. Pin di disciplina della stdlib {#5-stdlib-discipline-pins}

Oltre all'allineamento della superficie kernel ↔ Verum,
`k_arch_v_alignment.rs` impone invarianti di disciplina della stdlib su
`core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Ogni file `.vr` direttamente sotto `core/math/` deve contenere una
dichiarazione di auto-attestazione `@arch_module(...)` (con una soglia
minima di almeno 60 file). Le sottodirectory (`frameworks/`,
`foundations/`) sono verificate dal pin di copertura universale e dal
pin del registro.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Ogni target pubblico `mount core.math.frameworks.X` in
`core/math/frameworks/mod.vr` deve essere registrato tramite
`registry_register(r, framework_record_new(...))` in
`core/math/frameworks/registry.vr`:

- Tutti i 15 target di mount canonici (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) compaiono in `mod.vr`.
- Tutti i 29 framework registrati — 15 del livello Standard (7 pacchetti
  di citazioni + 6 implementazioni fondazionali `zfc_two_inacc`, `hott`,
  `cubical`, `mltt`, `cic`, `eff` + `diakrisis` + `actic.raw`) più 14
  voci VerifiedExtension (4 estensioni diakrisis + 4 cataloghi MSFS + 6
  voci di aritmetica limitata) — compaiono in `registry.vr`.
- `populate_full_canonical` e `expected_full_canonical_count()` sono
  esposti e corrispondono esattamente al conteggio letterale di
  registrazioni pari a 29.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Tutti e dodici i file sotto `core/architecture/*.vr` non devono contenere
riferimenti a percorsi di specifiche interne, mantenendo autosufficiente
la superficie della stdlib.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

La funzione statica lato kernel
`verum_kernel::arch::canonical_capability_registry()` restituisce gli
stessi 7 tag canonici di capability (`logger`, `metrics`, `tracing`,
`config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`)
dichiarati in `core/architecture/capability_ontology.vr`. L'aggiunta di
una nuova capability canonica richiede l'aggiornamento congiunto di
entrambi i lati e di questo pin.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` popola per
impostazione predefinita `DiagnosticContext.capability_ontology_registry`
a partire da `canonical_capability_registry()`, attivando i controlli di
ontologia delle capability personalizzate AT-1 nelle build reali del
compilatore anziché soltanto in test unitari isolati.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` chiama
`run_arch_phase_one_with` (non il semplice `run_arch_phase_one`) e
costruisce `PhaseInputs` con `foreign_foundation_constructs` estratti
tramite `extract_foreign_foundation_constructs`, attivando
`AP-026 FoundationContentMismatch` nelle build reali.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Ogni file `.vr` direttamente sotto `core/verify/` e `core/proof/` deve
contenere una dichiarazione di auto-attestazione `@arch_module(...)`.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

La libreria standard `core/` mantiene una **copertura `@arch_module` al 100%**
su tutti i file `.vr` contenenti moduli: ogni file `.vr` ricorsivamente sotto
`core/` (escluso `target/`) che effettua il parsing con un'intestazione
`module core...;` deve contenere metadati `@arch_module(...)` validi al
confine del modulo, accettati da `verum_fast_parser::FastParser` e
`verum_kernel::arch_parse::declared_arch_shape_of_module`. Questo asserisce
la copertura completa delle dichiarazioni con zero file contenenti moduli non
annotati (non la copertura delle prove né la conformità del modulo),
supportata dalla soglia minima di controllo contro le regressioni in
`k_arch_v_alignment.rs` (almeno 1500 cog annotati) contro l'eliminazione
accidentale di directory. I file privi dell'intestazione `module core...;`
vengono saltati automaticamente.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Tre pin di operazionalizzazione asseriscono che
`core/architecture/counterfactual.vr`, `adjunction.vr` e `yoneda.vr`
forniscano l'intera superficie di helper `public fn` per tag, predicati
e pin di solidità.

## 6. Pin della pipeline del compilatore e dell'inferenza di capability {#6-compiler-pipeline-and-capability-inference-pins}

Sei pin bloccano il confine tra `verum_kernel` e `verum_compiler` in modo
che la risoluzione cross-cog e l'inferenza di capability a livello di
corpo vengano eseguite nelle compilazioni reali:

- **`pin_phase_inputs_cross_cog_fields_present`** — verifica che
  `PhaseInputs` esponga `composed_foundations`, `cited_lifecycles` e
  `callee_tiers` e che `run_arch_phase_one_with` li propaghi tutti e tre
  in `DiagnosticContext` (attivando `AP-005`, `AP-009` e `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — verifica che
  `verum_compiler::session::Session` esponga `arch_shape_registry`,
  `register_arch_shape`, `resolve_composed_foundations`,
  `resolve_cited_lifecycles` e `resolve_callee_tiers` e che
  `ats_v_phase.rs` li chiami tramite
  `run_arch_phase_for_attrs_registry_aware`.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** —
  verifica che `ats_v_phase.rs` percorra `module.items` tramite
  `collect_module_wide_foreign_foundations(module)` in modo che `AP-026`
  veda le citazioni `@framework(...)` attraverso l'intero corpo del
  modulo.
- **`pin_capability_inference_ontology_present`** — verifica che
  `verum_kernel::arch_capability_inference::ontology_size()` conti
  almeno 30 voci, che i percorsi canonici della stdlib (come
  `core.io.fs.read_file`, `core.net.http.get`, `core.shell.exec`) si
  risolvano tramite `lookup_capability` e che i percorsi sconosciuti
  restituiscano `None`.
- **`pin_phase_inputs_inferred_used_capabilities_present`** — verifica
  che `PhaseInputs.inferred_used_capabilities` si propaghi in
  `DiagnosticContext.inferred_used_capabilities` per `AP-001`.
- **`pin_compiler_phase_walks_body_for_capability_inference`** —
  verifica che `ats_v_phase.rs` colleghi sia l'attraversamento per
  singolo elemento (`infer_used_capabilities_in_item`) sia l'inferenza
  transitiva a livello di modulo basata su righe
  (`infer_module_summaries`, `extract_module_facts`,
  `walk_expr_for_facts`) tramite `lookup_capability`.

## 7. Pin del walker transitivo tra peer {#7-transitive-peer-walker-pins}

La chiusura transitiva multi-hop (`AP-019` + `AP-024`) dispone di una
propria fascia a quattro pin che blocca il confine kernel ↔ compilatore
per l'attraversamento DFS cross-cog.

Il walker risiede sul lato kernel in
`crates/verum_kernel/src/arch_transitive.rs`. Due adattatori di policy
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) si compongono su
`for_each_transitive_peer` e filtrano le visite per `depth ≥ 2` — i
controlli diretti a un salto sono già gestiti dalla superficie standard
di risoluzione tra peer. La `Session` del compilatore espone
`resolve_transitive_lifecycle_regressions` e
`resolve_foundation_downgrades`, popolando i campi corrispondenti di
`PhaseInputs` (`transitive_lifecycle_regressions`,
`foundation_downgrades`) che si propagano in `DiagnosticContext`.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Asserisce che `crates/verum_kernel/src/arch_transitive.rs` fornisca la
superficie canonica:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` è il limite di profondità sicuro rispetto ai
cicli.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Asserisce sia che `PhaseInputs` esponga
`transitive_lifecycle_regressions` e `foundation_downgrades` sia che
`run_arch_phase_one_with` li propaghi in `DiagnosticContext`.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Asserisce che `crates/verum_compiler/src/session.rs` esponga
`resolve_transitive_lifecycle_regressions` e
`resolve_foundation_downgrades` e che
`crates/verum_compiler/src/pipeline/ats_v_phase.rs` li invochi e popoli
i corrispondenti campi di `PhaseInputs`.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Un pin funzionale di vitalità che costruisce un registro a tre cog
(teorema `start` → teorema `A` → ipotesi `B`), invoca
`resolve_transitive_lifecycle_regressions` e asserisce che venga
segnalata esattamente una catena di regressione con `intermediate = "A"`
e `terminal = "B"`. L'arco diretto `start → A` non regredisce; solo la
catena di profondità 2 attraverso `A` verso `B` costituisce una
violazione.

Qualsiasi ulteriore resolver multi-hop in questa fascia si compone su
`for_each_transitive_peer` anziché duplicare l'attraversamento DFS e la
prevenzione dei cicli.

## 8. Integrazione con il bundle diagnostico {#8-diagnostic-bundle-integration}

Il gate `verum audit --arch-discharges` (invocato anche da
`verum audit --bundle`, che emette diagnostiche di esecuzione legate
all'esecuzione corrente con `l4_load_bearing: false`) itera sulla lista
statica `arch_intrinsics` in `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` fissa tutte le **20** voci
percorse da `audit.rs`:

- **Base (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Superficie (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Motore operativo (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Chiusure red-team (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Inoltre, `crates/verum_kernel/src/intrinsic_dispatch.rs` e
`core/architecture/anti_patterns.vr` registrano **8 intrinsic CVE-AH**
(`kernel_arch_retracted_citation_check`,
`kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`,
`kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), per un totale di 28 intrinsic
`kernel_arch_*` nella tabella di dispatch del kernel.

## 9. Riferimenti incrociati {#9-cross-reference}

- [Superficie di operazionalizzazione](./operationalisation.md)
- [Modellazione delle minacce avversarie — vettori di attacco chiusi](./red-team.md)
- [Panoramica del catalogo anti-pattern](./anti-patterns/overview.md)

## 10. Diff completo dell'inventario bidirezionale {#10-full-bidirectional-inventory-diff}

L'ecosistema dei tipi architetturali si suddivide in tre zone tra
`core/architecture/*.vr` e `crates/verum_kernel/src/arch*.rs`.

### 10.1 Zona condivisa rispecchiata (84 tipi) {#10-1-shared-zone-47-types-alignment-pinned}

Sia le dichiarazioni Rust (`pub enum` / `pub struct` in
`crates/verum_kernel/src/arch*.rs`) sia quelle Verum (`public type` in
`core/architecture/*.vr`) esistono per **84 tipi** distribuiti in dieci
moduli appaiati:

| Modulo appaiato (`core/architecture/` ↔ `verum_kernel::`) | Conteggio | Tipi |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Le primitive di capability/confine, ciclo di vita/fondamenta/livello/strato, CVE, punto fisso, difetto, `CapabilityFieldPresence` e `ModuleShape`/`Shape` elencate in §1.1–§1.4 |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 varianti Verum che implementano `Display`, `Debug`, `PartialEq`, `Eq`; il kernel aggiunge la sesta variante `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Gli enum fondamentali, le dimensioni dei roster e le superfici helper in
questi dieci moduli sono fissati da
`crates/verum_kernel/tests/k_arch_v_alignment.rs` e riesportati tramite
`core/architecture/mod.vr`.

### 10.2 Zona solo kernel (24 tipi) — elementi interni di parser, fase e solutore {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Questi tipi Rust esistono soltanto sul lato kernel perché sono
**rappresentazioni interne degli attributi, collegamenti di fase,
descrittori di probe, stato dell'inferenza a righe o stato del walker
DFS** che il codice `.vr` utente non costruisce mai direttamente:

| File | Tipi solo kernel | Ruolo |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Tabella di metadati per variante del ciclo di vita e payload parsati degli attributi `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` e `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Classificazione e metadati di fascia del catalogo e input interni dei difetti per `AP-006`, `AP-009`, `AP-024` e `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Voce della tabella ontologica statica percorso di chiamata → `Capability` per l'inferenza a livello di corpo |
| `arch_phase.rs` | `PhaseInputs` | Input forniti dal compilatore inoltrati da `run_arch_phase_one_with` in `DiagnosticContext` |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Tipi sintetici del harness di probe di vitalità per l'autotest degli anti-pattern |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Stato del solutore di inferenza interprocedurale di capability a polimorfismo di righe |
| `arch_transitive.rs` | `PeerVisit` | Record di visita per singolo passo emesso da `for_each_transitive_peer` |

Mantenere gli elementi interni transitori di parser, fase e solutore sul
lato kernel evita di vincolare i moduli `.vr` esposti all'utente a
layout interni instabili del compilatore.

### 10.3 Zona solo Verum (1 tipo) — record del registro dell'ontologia delle capability {#10-3-verum-only-zone-37-types-analysis-libraries}

| Modulo | Tipo solo Verum | Scopo |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Record del registro per singola capability (`name`, descrizione, flag di privilegio, metadati di deprecazione) a supporto di `ATS_V_CANONICAL_CAPABILITIES` per la chiusura AT-1 |

Sul lato kernel, `verum_kernel::arch::canonical_capability_registry()`
espone direttamente i nomi dei tag canonici come `Vec<String>` e
`pin_capability_ontology_aligned` verifica l'uguaglianza esatta
dell'insieme dei tag tra entrambi i lati.

### 10.4 Lettura dell'inventario {#10-4-reading-the-inventory}

Per verificare lo stato di allineamento di un determinato concetto (ad
esempio, `ResourceTag` o `CounterfactualReport`):

1. Individuare il tipo in §1 o §10.1 per confermare il modulo lato Verum
   e la controparte lato kernel.
2. Aprire `crates/verum_kernel/tests/k_arch_v_alignment.rs` e cercare il
   pin corrispondente:
   - Pin a livello di variante (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators`, ecc.).
   - Pin di modulo/helper (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Pin di re-export e copertura stdlib
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
