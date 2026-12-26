---
sidebar_position: 92
title: "Seitenübergreifende Ausrichtung — Kernel ↔ Verum Pin-Tests"
description: "Wie die Verum-seitigen `core.architecture.*`-Deklarationen mit den Rust-seitigen `verum_kernel::arch*`-Enums, Structs und Hilfsfunktionen abgeglichen bleiben. Pin-Disziplin, Drift-Erkennung und das vollständige bidirektionale Inventar."
slug: "/de/docs/architecture-types/cross-side-pin"
locale: "de"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "6c1cfbf9019146ef"
---

# Seitenübergreifende Ausrichtung — Kernel ↔ Verum Pin-Tests {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V teilt seine Implementierung auf zwei Seiten auf:

- Die **Verum-Seite** (`core/architecture/*.vr`) ist die Oberfläche,
  die Cogs sehen, wenn sie `@arch_module(...)` und reine
  Datenanalysehelfer schreiben: Typen, Varianten, Hilfsfunktionen und
  `@kernel_discharge(...)`-Axiome.
- Die **Kernel-Seite** (`crates/verum_kernel/src/arch*.rs`) ist
  die Rust-Implementierung, die `@arch_module(...)` parst,
  `Shape`s erstellt, den 46-Muster-Katalog (`AP-001`..`AP-046`) ausführt
  und architektonische Invarianten über Intrinsics entlastet.

Beide Seiten müssen übereinstimmen. Der Parser akzeptiert den
Varianten-String `"Check"`, um `verum_kernel::arch::Tier::Check` zu konstruieren; hieße
der Verum-seitige Typ `Tier.TierCheck`, könnte kein Cog eine
parsbare Deklaration erzeugen. Die seitenübergreifende Pin-Testsuite
eliminiert diese Kategorie stillen Drifts.

## 1. Was synchron gehalten wird {#1-what-stays-in-sync}

Die Pin-Disziplin deckt **jede gemeinsame Variante, jedes Varianten-Tag,
jede festgepinnte Hilfsfunktion, jede Roster-Größe und jeden stabilen
RFC-Code** für das architektonische Typsystem ab. Siehe §10 für das
vollständige bidirektionale Inventar über alle `core/architecture/*.vr`-
und `crates/verum_kernel/src/arch*.rs`-Module.

### 1.1 Capability-/Grenz-Primitive {#1-1-capability-boundary-primitives}

| Element | Verum-Seite | Kernel-Seite | Form / Varianten |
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
| `Boundary` (Record) | `core.architecture.types.Boundary` | `verum_kernel::arch::Boundary` | 6 Felder |
| `MessageType` | `core.architecture.types.MessageType` | `verum_kernel::arch::MessageType` | 4 |
| `BoundaryInvariant` | `core.architecture.types.BoundaryInvariant` | `verum_kernel::arch::BoundaryInvariant` | 5 |
| `WireEncoding` | `core.architecture.types.WireEncoding` | `verum_kernel::arch::WireEncoding` | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema` | `core.architecture.types.CapabilitySchema` | `verum_kernel::arch::CapabilitySchema` | 3 Felder |

### 1.2 Lebenszyklus / Fundament / Stufe / Stratum {#1-2-lifecycle-foundation-tier-stratum}

| Element | Verum-Seite | Kernel-Seite | Varianten |
|---|---|---|---|
| `Lifecycle` | `core.architecture.types.Lifecycle` | `verum_kernel::arch::Lifecycle` | 9 (7 kanonische + 2 Legacy) |
| `ConfidenceLevel` | `core.architecture.types.ConfidenceLevel` | `verum_kernel::arch::ConfidenceLevel` | 3 |
| `Foundation` | `core.architecture.types.Foundation` | `verum_kernel::arch::Foundation` | 7 |
| `Tier` | `core.architecture.types.Tier` | `verum_kernel::arch::Tier` | 5 |
| `MsfsStratum` | `core.architecture.types.MsfsStratum` | `verum_kernel::arch::MsfsStratum` | 4 |
| `VerifyStrategy` | `core.architecture.types.VerifyStrategy` | `verum_kernel::arch::VerifyStrategy` | 9 |

### 1.3 CVE-Primitive (Konstruktiv / Verifizierbar / Ausführbar) {#1-3-cve-primitives-constructive-verifiable-executable}

| Element | Verum-Seite | Kernel-Seite | Form / Varianten |
|---|---|---|---|
| `Purpose` (Record) | `core.architecture.types.Purpose` | `verum_kernel::arch::Purpose` | 4 Felder (`role`, `k_min`, `v_min`, `e_min`) |
| `ShapeDeclarations` | `core.architecture.types.ShapeDeclarations` | `verum_kernel::arch::ShapeDeclarations` | 5 Felder |
| `CapabilityFieldPresence` | `core.architecture.types.CapabilityFieldPresence` | `verum_kernel::arch::CapabilityFieldPresence` | 2 Felder (`requires`, `exposes`) |
| `ModuleShape` / `Shape` | `core.architecture.types.ModuleShape` | `verum_kernel::arch::Shape` | 13 Felder |
| `ExecutabilitySense` | `core.architecture.types.ExecutabilitySense` | `verum_kernel::arch::ExecutabilitySense` | 3 |
| `CognitiveSubstrate` | `core.architecture.types.CognitiveSubstrate` | `verum_kernel::arch::CognitiveSubstrate` | 4 |
| `FormalAnchoring` | `core.architecture.types.FormalAnchoring` | `verum_kernel::arch::FormalAnchoring` | 7 |
| `CveThresholdK` | `core.architecture.types.CveThresholdK` | `verum_kernel::arch::CveThresholdK` | 3 |
| `CveThresholdV` | `core.architecture.types.CveThresholdV` | `verum_kernel::arch::CveThresholdV` | 3 |
| `CveThresholdE` | `core.architecture.types.CveThresholdE` | `verum_kernel::arch::CveThresholdE` | 3 |
| `CveAxisMode` | `core.architecture.types.CveAxisMode` | `verum_kernel::arch::CveAxisMode` | 3 |
| `CveClosure` (Record) | `core.architecture.types.CveClosure` | `verum_kernel::arch::CveClosure` | 3 Felder |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness` | `verum_kernel::arch::SelfReferenceWitness` | 3 Felder |
| `FixpointClass` | `core.architecture.types.FixpointClass` | `verum_kernel::arch::FixpointClass` | 3 Felder |
| `FixpointCategory` | `core.architecture.types.FixpointCategory` | `verum_kernel::arch::FixpointCategory` | 4 |
| `EndomorphismClass` | `core.architecture.types.EndomorphismClass` | `verum_kernel::arch::EndomorphismClass` | 4 |
| `FixpointTheorem` | `core.architecture.types.FixpointTheorem` | `verum_kernel::arch::FixpointTheorem` | 4 |

### 1.4 Defekt-Taxonomie {#1-4-defect-taxonomy}

| Element | Verum-Seite | Kernel-Seite | Form / Varianten |
|---|---|---|---|
| `ArchitecturalDefect` | `core.architecture.types.ArchitecturalDefect` | `verum_kernel::arch::ArchitecturalDefect` | 10 Felder |
| `DefectKind` | `core.architecture.types.DefectKind` | `verum_kernel::arch::DefectKind` | 4 |
| `Resolution` | `core.architecture.types.Resolution` | `verum_kernel::arch::Resolution` | 3 |
| `AntiPatternCode` | `core.architecture.anti_patterns.AntiPatternCode` | `verum_kernel::arch_anti_pattern::AntiPatternCode` | 46 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation` | `verum_kernel::arch_anti_pattern::AntiPatternViolation` | 5 Felder |
| `Severity` | `core.architecture.anti_patterns.Severity` | `verum_kernel::arch_anti_pattern::Severity` | 3 |
| `DiagnosticContext` | `core.architecture.anti_patterns.DiagnosticContext` | `verum_kernel::arch_anti_pattern::DiagnosticContext` | Record (Verum-Zusammenfassungsspiegel / vollständiger Kernel-Kontext) |

### 1.5 Korpus-Ebene {#1-5-corpus-level}

| Element | Verum-Seite | Kernel-Seite | Form / Varianten |
|---|---|---|---|
| `CorpusInvariant` | `core.architecture.corpus.CorpusInvariant` | `verum_kernel::arch_corpus::CorpusInvariant` | 4 |
| `CorpusViolation` | `core.architecture.corpus.CorpusViolation` | `verum_kernel::arch_corpus::CorpusViolation` | Record |
| `CorpusReport` | `core.architecture.corpus.CorpusReport` | `verum_kernel::arch_corpus::CorpusReport` | Record |

Für das Attribut-Parsing spiegelt `core.architecture.parse.ArchParseError` die
5 kanonischen Verum-Fehlervarianten (`UnknownField`, `InvalidValue`,
`MissingRequired`, `UnknownVariant`, `NotAnArchModuleAttribute`) wider und
implementiert `Display`, `Debug`, `PartialEq` und `Eq`, während
`verum_kernel::arch_parse::ArchParseError` eine 6. kernel-seitige Variante
`DuplicateDeclaration` für wiederholte Deklarationen oder Felder ohne
implizite Überschreibungsrangfolge hinzufügt.

### 1.6 Ausrichtung der Hilfsfunktionen {#1-6-helper-function-alignment}

Die Pin-Suite erzwingt, dass festgepinnte kernel-seitige `tag()`- / `code()`- /
`rank()`- / Prädikatmethoden passende Verum-seitige `public fn`-Helfer in
`core/architecture/*.vr` besitzen:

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
- 13 ergonomische Capability-Konstruktoren in `core/architecture/types.vr`
  (`capability_time_bounded`, `capability_spawn_structured`,
  `capability_spawn_detached`, `capability_spawn_deadlined`,
  `capability_persist_database`, `capability_persist_disk`,
  `capability_persist_log`, `capability_http_inbound`,
  `capability_http2_inbound`, `capability_http3_inbound`,
  `capability_http_outbound`, `capability_grpc_inbound`,
  `capability_websocket_inbound`)
- 2 ergonomische `ExpirationPolicy`-Konstruktoren
  (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Der Pin-Test-Vertrag {#2-the-pin-test-contract}

Die seitenübergreifende Pin-Suite liegt unter
`crates/verum_kernel/tests/k_arch_v_alignment.rs` (ausgeführt via
`cargo test -p verum_kernel --test k_arch_v_alignment`) und gliedert ihre
Invarianten in neun strukturelle Bänder:

| Band | Abdeckung |
|---|---|
| Varianten- & Format-Ausrichtung | Variantenmenge und Tag-Zeichenketten jedes gemeinsamen Enums (`Tier`, `MsfsStratum`, `Foundation`, `Lifecycle`, `Capability`, `VerifyStrategy`, `AntiPatternCode`, CVE-Primitive, `FixpointClass`, `SelfReferenceWitness`, `ArchitecturalDefect`, `Observer`, `ModalAssertion`, `CveClosure`, `CapabilityFieldPresence`) |
| Roster- & Abschluss-Pins | Exakte Roster-Größen (`AntiPatternCode` = 46, `Observer` = 5, `CorpusInvariant` = 4, `arch_module_canonical_fields` = 13) sowie das erschöpfende 27-zellige `seven_configurations_closure_exhaustive` |
| Modul- & Re-Export-Präsenz | `composition.vr`, `corpus.vr`, `phase.vr`, `parse.vr` sowie Geschwister-Re-Exports in `core/architecture/mod.vr` |
| Helfer-, Parser- & Prüfungspräsenz | `check_*`-Funktionen für alle 46 Anti-Patterns, Red-Team-Prüfungen & -Axiome, typisierte Attribut-Parser, Hilfsattribut-Typen sowie Operationalisierungshelfer für `counterfactual`, `adjunction` und `yoneda` |
| Stdlib-Abdeckung & Registry | `@arch_module(...)`-Abdeckung über `core/math/`, `core/verify/`, `core/proof/`, universelle Abdeckung über `core/` sowie `frameworks/registry.vr` vs. `frameworks/mod.vr` |
| Capability-Ontologie & Red-Team-Daten | Kernel-`canonical_capability_registry()` (7 kanonische Tags) ↔ `capability_ontology.vr` sowie `PhaseInputs`-Propagation |
| Compiler-Pipeline & Capability-Inferenz | `Session.arch_shape_registry`, cog-übergreifende `PhaseInputs`-Slots, modulweite `@framework`-Zitationsaggregation, Body-Level-Capability-Inferenz-Ontologie und AST-Walker |
| Transitiver Peer-Walker | `arch_transitive.rs`-DFS-Walker, `PhaseInputs`-Propagation, `Session`-Resolver und Lebendigkeitsprüfung für Tiefe `≥ 2` |
| Hygiene öffentlicher Dateien | `pin_no_internal_references_in_arch_vr` stellt sicher, dass `core/architecture/*.vr` keine internen Spezifikationspfad-Verweise enthält |

**Die drei strukturellen Invarianten:**

1. **Gleichheit der Variantenmengen.** Für jedes in §1 festgepinnte Enum
   entspricht die Menge der Varianten-Tags, die von den kernel-seitigen
   Methoden `tag()` / `code()` / `name()` erzeugt wird, dem gepinnten
   kanonischen Roster, und jedes entsprechende Varianten-Token existiert auf
   der Verum-Seite.
2. **Roster-Größen-Pin.** Jeder Voll-Roster-Helfer
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) ist auf seine exakte Größe bzw.
   seinen erschöpfenden Definitionsbereich gepinnt. Das Erweitern eines
   Katalogs erfordert die Aktualisierung des Pins im selben Change-Set.
3. **Helferpräsenz.** Jeder Operationalisierungshelfer muss als
   `public fn <helper_name>` in `core/architecture/*.vr` existieren, während das
   Rust-Typsystem das kernel-seitige Gegenstück erzwingt.

Führt CI die Pin-Suite aus, schlägt ein Drift in beliebiger Richtung mit einer
Diagnose fehl, die das fehlende oder nicht übereinstimmende Element benennt.

## 3. Warum ein echter Test statt eines Kommentars {#3-why-a-real-test-rather-than-a-comment}

Kommentare, die ohne ausführbaren Test behaupten „seitenübergreifende
Ausrichtung ist gepinnt“, erzeugen eine *lügende Invariante*: Die Verum-seitige
Deklaration kann stillschweigend vom Kernel-Parser abweichen (zum Beispiel durch
die Deklaration `| TierCheck`, während `verum_kernel::arch_parse::parse_tier` nur `"Check"`
akzeptiert). `pin_tier_variants_aligned` prüft ausdrücklich sowohl, dass
`| Check` vorhanden ist, als auch, dass `| TierCheck` abwesend ist, und macht
die Ausrichtungsregel so zu einer build-erzwungenen Prüfung statt bloßer Prosa.

## 4. Hinzufügen einer neuen Variante — der Workflow {#4-adding-a-new-variant-the-workflow}

Das Hinzufügen eines neuen architektonischen Konzepts (eine neue
`Capability`-Variante, eine neue `Lifecycle`-Stufe oder ein neuer
Anti-Pattern-Code) folgt einem Change-Set mit fester Struktur:

1. **Zuerst die Kernel-Seite aktualisieren.** Die Rust-Enum-Variante in
   `crates/verum_kernel/src/arch*.rs`, ihren `tag()`- / `code()`- /
   `name()`-Zweig sowie etwaige `impl`-Methoden oder `check_*`-Erweiterungen
   hinzufügen.
2. **Die Verum-Seite aktualisieren.** Die Variante in die passende Datei unter
   `core/architecture/*.vr` aufnehmen, samt `public fn`-Helferzweig und
   gegebenenfalls Re-Export in `core/architecture/mod.vr`.
3. **Den Pin-Test aktualisieren.** Die erwartete Roster-Größe erhöhen und die
   neue Variante bzw. das neue Tag / die neue Prüfung in
   `crates/verum_kernel/tests/k_arch_v_alignment.rs` ergänzen.
4. **Die Dokumentation aktualisieren.** Die jeweilige Katalogseite
   (Anti-Patterns, Primitive, MTAC, CVE) um die Beschreibung der neuen Variante
   erweitern.

Ein Change-Set, dem einer der Code-Schritte fehlt, lässt CI sofort scheitern.

## 5. Stdlib-Disziplin-Pins {#5-stdlib-discipline-pins}

Zusätzlich zur Oberflächen-Ausrichtung Kernel ↔ Verum erzwingt
`k_arch_v_alignment.rs` Stdlib-Disziplin-Invarianten über `core/`:

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Jede `.vr`-Datei direkt unter `core/math/` muss eine
`@arch_module(...)`-Selbstbezeugungsdeklaration tragen (mit einer Untergrenze
von mindestens 60 Dateien). Unterverzeichnisse (`frameworks/`, `foundations/`)
werden durch den universellen Abdeckungs-Pin und den Registry-Pin geprüft.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Jedes öffentliche Ziel `mount core.math.frameworks.X` in
`core/math/frameworks/mod.vr` muss über
`registry_register(r, framework_record_new(...))` in
`core/math/frameworks/registry.vr` registriert sein:

- Alle 15 kanonischen Mount-Ziele (`lurie_htt`, `schreiber_dcct`,
  `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`,
  `baez_dolan`, `owl2_fs`, `diakrisis`, `diakrisis_biadjunction`,
  `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`,
  `bounded_arithmetic`, `registry`, `msfs`) erscheinen in `mod.vr`.
- Alle 29 registrierten Frameworks — 15 der Stufe Standard (7 Zitationspakete +
  6 Grundlagen-Implementierungen `zfc_two_inacc`, `hott`, `cubical`, `mltt`,
  `cic`, `eff` + `diakrisis` + `actic.raw`) sowie 14 `VerifiedExtension`-Einträge
  (4 Diakrisis-Erweiterungen + 4 MSFS-Kataloge + 6 Einträge zur beschränkten
  Arithmetik) — erscheinen in `registry.vr`.
- `populate_full_canonical` und `expected_full_canonical_count()` sind exponiert
  und stimmen exakt mit der Literalzählung von 29 Registrierungen überein.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

Alle zwölf Dateien unter `core/architecture/*.vr` dürfen keine internen
Spezifikationspfad-Verweise enthalten, damit die Stdlib-Oberfläche eigenständig
bleibt.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Das kernel-statische `verum_kernel::arch::canonical_capability_registry()` gibt
dieselben 7 kanonischen Capability-Tags (`logger`, `metrics`, `tracing`,
`config_read`, `config_admin`, `supervisor_spawn`, `kernel_intrinsic`) zurück,
die in `core/architecture/capability_ontology.vr` deklariert sind. Das
Hinzufügen einer neuen kanonischen Capability erfordert die gemeinsame
Aktualisierung beider Seiten und dieses Pins.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`verum_kernel::arch_phase::run_arch_phase_one_with` befüllt
`DiagnosticContext.capability_ontology_registry` standardmäßig aus
`canonical_capability_registry()` und aktiviert damit die
AT-1-Ontologieprüfungen für benutzerdefinierte Capabilities in echten
Compiler-Builds statt nur in isolierten Unit-Tests.

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

`crates/verum_compiler/src/pipeline/ats_v_phase.rs` ruft
`run_arch_phase_one_with` auf (nicht das bloße `run_arch_phase_one`) und
konstruiert `PhaseInputs` mit `foreign_foundation_constructs`, extrahiert über
`extract_foreign_foundation_constructs`, wodurch `AP-026 FoundationContentMismatch`
in echten Builds aktiviert wird.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Jede `.vr`-Datei direkt unter `core/verify/` und `core/proof/` muss eine
`@arch_module(...)`-Selbstbezeugungsdeklaration tragen.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

Die `core/`-Standardbibliothek gewährleistet **100 % `@arch_module`-Abdeckung**
über alle modultragenden `.vr`-Dateien hinweg: Jede `.vr`-Datei rekursiv unter
`core/` (ohne `target/`), die mit einem `module core...;`-Header geparst wird,
muss gültige `@arch_module(...)`-Metadaten an der Modulgrenze tragen, die von
`verum_fast_parser::FastParser` und
`verum_kernel::arch_parse::declared_arch_shape_of_module` akzeptiert werden.
Dies sichert eine vollständige Deklarationsabdeckung mit null unannotierten
modultragenden Dateien ab (nicht die Beweisabdeckung oder Modulkonformität),
gestützt auf die Plausibilitätsuntergrenze für Regressionen in
`k_arch_v_alignment.rs` (mindestens 1500 annotierte Cogs) gegen versehentliches
Löschen von Verzeichnissen. Dateien ohne `module core...;`-Header werden
automatisch übersprungen.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Drei Operationalisierungs-Pins stellen sicher, dass
`core/architecture/counterfactual.vr`, `adjunction.vr` und `yoneda.vr` ihre
vollständige `public fn`-Oberfläche für Tags, Prädikate und Korrektheits-Pins
ausliefern.

## 6. Compiler-Pipeline- und Capability-Inferenz-Pins {#6-compiler-pipeline-and-capability-inference-pins}

Sechs Pins verriegeln die Grenze zwischen `verum_kernel` und `verum_compiler`,
sodass cog-übergreifende Auflösung und Body-Level-Capability-Inferenz in echten
Kompilierungen laufen:

- **`pin_phase_inputs_cross_cog_fields_present`** — verifiziert, dass
  `PhaseInputs` die Felder `composed_foundations`, `cited_lifecycles` und
  `callee_tiers` exponiert und `run_arch_phase_one_with` alle drei in
  `DiagnosticContext` propagiert (aktiviert `AP-005`, `AP-009` und `AP-004`).
- **`pin_compiler_session_arch_shape_registry_present`** — verifiziert, dass
  `verum_compiler::session::Session` die Elemente `arch_shape_registry`,
  `register_arch_shape`, `resolve_composed_foundations`,
  `resolve_cited_lifecycles` und `resolve_callee_tiers` exponiert und
  `ats_v_phase.rs` sie über `run_arch_phase_for_attrs_registry_aware` aufruft.
- **`pin_compiler_phase_aggregates_module_wide_framework_citations`** —
  verifiziert, dass `ats_v_phase.rs` über
  `collect_module_wide_foreign_foundations(module)` durch `module.items` läuft,
  sodass `AP-026` alle `@framework(...)`-Zitationen im gesamten Modulrumpf sieht.
- **`pin_capability_inference_ontology_present`** — verifiziert, dass
  `verum_kernel::arch_capability_inference::ontology_size()` mindestens 30
  Einträge umfasst, kanonische Stdlib-Pfade (wie `core.io.fs.read_file`,
  `core.net.http.get`, `core.shell.exec`) über `lookup_capability` aufgelöst
  werden und unbekannte Pfade `None` liefern.
- **`pin_phase_inputs_inferred_used_capabilities_present`** — verifiziert, dass
  `PhaseInputs.inferred_used_capabilities` für `AP-001` in
  `DiagnosticContext.inferred_used_capabilities` propagiert.
- **`pin_compiler_phase_walks_body_for_capability_inference`** — verifiziert,
  dass `ats_v_phase.rs` sowohl die Einzel-Element-Traversierung
  (`infer_used_capabilities_in_item`) als auch die zeilenbasierte transitive
  Modulinferenz (`infer_module_summaries`, `extract_module_facts`,
  `walk_expr_for_facts`) über `lookup_capability` verdrahtet.

## 7. Transitive Peer-Walker-Pins {#7-transitive-peer-walker-pins}

Der transitive Multi-Hop-Abschluss (`AP-019` + `AP-024`) besitzt ein eigenes
Vier-Pin-Band, das die Grenze Kernel ↔ Compiler für die cog-übergreifende
DFS-Traversierung festzurrt.

Der Walker liegt auf der Kernel-Seite in
`crates/verum_kernel/src/arch_transitive.rs`. Zwei Policy-Adapter
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) komponieren gegen
`for_each_transitive_peer` und filtern Besuche nach `depth ≥ 2` — direkte
Ein-Hop-Prüfungen werden bereits von der Standard-Oberfläche zur Peer-Auflösung
abgedeckt. Die `Session` des Compilers exponiert
`resolve_transitive_lifecycle_regressions` und `resolve_foundation_downgrades`
und befüllt die entsprechenden `PhaseInputs`-Felder
(`transitive_lifecycle_regressions`, `foundation_downgrades`), die in den
`DiagnosticContext` propagieren.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Stellt sicher, dass `crates/verum_kernel/src/arch_transitive.rs` die kanonische
Oberfläche ausliefert:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

`MAX_TRANSITIVE_DEPTH = 32` ist die zyklussichere Tiefenschranke.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Stellt sowohl sicher, dass `PhaseInputs` die Felder
`transitive_lifecycle_regressions` und `foundation_downgrades` exponiert, als
auch, dass `run_arch_phase_one_with` sie in den `DiagnosticContext` propagiert.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Stellt sicher, dass `crates/verum_compiler/src/session.rs` die Methoden
`resolve_transitive_lifecycle_regressions` und `resolve_foundation_downgrades`
exponiert und `crates/verum_compiler/src/pipeline/ats_v_phase.rs` sie aufruft
und die zugehörigen `PhaseInputs`-Felder befüllt.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Ein funktionaler Lebendigkeits-Pin, der eine Drei-Cog-Registry konstruiert
(Theorem `start` → Theorem `A` → Hypothese `B`),
`resolve_transitive_lifecycle_regressions` aufruft und sicherstellt, dass genau
eine Regressionskette mit `intermediate = "A"` und `terminal = "B"` gemeldet
wird. Die direkte Kante `start → A` regrediert nicht; nur die Kette der Tiefe 2
über `A` nach `B` verstößt.

Jeder weitere Multi-Hop-Resolver in diesem Band komponiert gegen
`for_each_transitive_peer`, statt DFS-Traversierung und Zyklusvermeidung zu
duplizieren.

## 8. Integration in das Diagnose-Bundle {#8-diagnostic-bundle-integration}

Das Gate `verum audit --arch-discharges` (ebenfalls aufgerufen durch
`verum audit --bundle`, das laufgebundene Ausführungsdiagnosen mit
`l4_load_bearing: false` ausgibt) durchläuft die statische Liste
`arch_intrinsics` in `crates/verum_cli/src/commands/audit.rs`.
`pin_audit_bundle_walks_all_ats_v_intrinsics` pinnt alle **20** von `audit.rs`
durchlaufenen Einträge:

- **Basis (8):** `kernel_arch_capability_discipline`,
  `kernel_arch_boundary_check`, `kernel_arch_composition_check`,
  `kernel_arch_lifecycle_check`, `kernel_arch_foundation_consistency`,
  `kernel_arch_anti_pattern_check`, `kernel_arch_cve_closure`,
  `kernel_arch_soundness_v0`
- **Oberfläche (4):** `kernel_arch_mtac_calculus`,
  `kernel_arch_counterfactual_engine`,
  `kernel_arch_adjunction_analyzer`, `kernel_arch_yoneda_equivalence`
- **Operationale Engine (4):** `kernel_arch_composition_engine`,
  `kernel_arch_composition_associative`,
  `kernel_arch_corpus_verify`, `kernel_arch_phase_orchestrator`
- **Red-Team-Abschlüsse (4):** `kernel_arch_capability_ontology_check`
  (AT-1), `kernel_arch_yoneda_canonical_roster_complete` (AT-3),
  `kernel_arch_theorem_cve_required` (AT-2),
  `kernel_arch_consumes_format_check` (AT-5)

Zusätzlich registrieren `crates/verum_kernel/src/intrinsic_dispatch.rs` und
`core/architecture/anti_patterns.vr` **8 CVE-AH-Intrinsics**
(`kernel_arch_retracted_citation_check`, `kernel_arch_hypothesis_plan_check`,
`kernel_arch_interpretation_in_mature_check`,
`kernel_arch_observer_impersonation_check`, `kernel_arch_boundless_audit_check`,
`kernel_arch_implicit_substrate_check`,
`kernel_arch_anchoring_overextension_check`,
`kernel_arch_self_reference_check`), was insgesamt 28 `kernel_arch_*`-Intrinsics
in der Dispatch-Tabelle des Kernels ergibt.

## 9. Querverweise {#9-cross-reference}

- [Operationalisierungs-Oberfläche](./operationalisation.md)
- [Adversariale Bedrohungsmodellierung — geschlossene Angriffsvektoren](./red-team.md)
- [Übersicht des Anti-Pattern-Katalogs](./anti-patterns/overview.md)

## 10. Vollständiger bidirektionaler Inventarvergleich {#10-full-bidirectional-inventory-diff}

Das Ökosystem der Architekturtypen gliedert sich über `core/architecture/*.vr`
und `crates/verum_kernel/src/arch*.rs` hinweg in drei Zonen.

### 10.1 Gemeinsam gespiegelte Zone (84 Typen) {#10-1-shared-zone-47-types-alignment-pinned}

Sowohl Rust-Deklarationen (`pub enum` / `pub struct` in
`crates/verum_kernel/src/arch*.rs`) als auch Verum-Deklarationen (`public type`
in `core/architecture/*.vr`) existieren für **84 Typen** über zehn gepaarte
Module hinweg:

| Gepaartes Modul (`core/architecture/` ↔ `verum_kernel::`) | Anzahl | Typen |
|---|---|---|
| `types.vr` ↔ `arch.rs` | 41 | Die in §1.1–§1.4 aufgeführten Capability-/Grenz-, Lebenszyklus-/Fundament-/Stufen-/Stratum-, CVE-, Fixpunkt- und Defekt-Primitive sowie `CapabilityFieldPresence` und `ModuleShape`/`Shape` |
| `anti_patterns.vr` ↔ `arch_anti_pattern.rs` | 4 | `AntiPatternCode`, `Severity`, `AntiPatternViolation`, `DiagnosticContext` |
| `corpus.vr` ↔ `arch_corpus.rs` | 3 | `CorpusInvariant`, `CorpusViolation`, `CorpusReport` |
| `composition.vr` ↔ `arch_composition.rs` | 1 | `CompositionResult` |
| `parse.vr` ↔ `arch_parse.rs` | 1 | `ArchParseError` (5 Verum-Varianten mit Implementierung von `Display`, `Debug`, `PartialEq`, `Eq`; Kernel ergänzt 6. Variante `DuplicateDeclaration`) |
| `phase.vr` ↔ `arch_phase.rs` | 4 | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` |
| `mtac.vr` ↔ `arch_mtac.rs` | 11 | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass`, `Reversibility`, `ArchEvolution`, `CounterfactualPair`, `AdjunctionWitness` |
| `counterfactual.vr` ↔ `arch_counterfactual.rs` | 6 | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualReport` |
| `adjunction.vr` ↔ `arch_adjunction.rs` | 9 | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `AdjunctionVerdict`, `PreservedCoverage`, `GainedCoverage`, `AdjunctionAnalysis`, `RefactoringChain`, `ChainAnalysis` |
| `yoneda.vr` ↔ `arch_yoneda.rs` | 4 | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` |

Kern-Enums, Roster-Größen und Helferoberflächen über diese zehn Module hinweg
sind in `crates/verum_kernel/tests/k_arch_v_alignment.rs` festgepinnt und werden
über `core/architecture/mod.vr` re-exportiert.

### 10.2 Rein kernel-seitige Zone (24 Typen) — Parser-, Phasen- und Solver-Interna {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Diese Rust-Typen existieren nur auf der Kernel-Seite, weil es sich um **interne
Attribut-Repräsentationen, Phasen-Verdrahtung, Probe-Deskriptoren,
Zeilen-Inferenz-Zustand oder DFS-Walker-Zustand** handelt, die benutzergeschriebener
`.vr`-Code niemals direkt konstruiert:

| Datei | Rein kernel-seitige Typen | Rolle |
|---|---|---|
| `arch.rs` | `LifecycleMeta`, `BridgeTier`, `DeterministicMarker`, `MtacDecisionAttr`, `MtacModality`, `ArchCorpusAttr` | Lebenszyklus-Metadatentabelle je Variante sowie geparste Nutzlasten von `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)` und `@arch_corpus(...)` |
| `arch_anti_pattern.rs` | `AntiPatternBand`, `AntiPatternCodeMeta`, `ForbiddenCitation`, `ForbiddenRegisterKind`, `ShapeDelta` | Katalogband-Klassifikation/-Metadaten sowie interne Defekteingaben für `AP-006`, `AP-009`, `AP-024` und `AP-025` |
| `arch_capability_inference.rs` | `OntologyEntry` | Statischer Eintrag der Aufrufpfad-→-`Capability`-Ontologietabelle für die Body-Level-Inferenz |
| `arch_phase.rs` | `PhaseInputs` | Vom Compiler gelieferte Eingaben, die `run_arch_phase_one_with` in den `DiagnosticContext` weiterreicht |
| `arch_probe.rs` | `ProbeOutcome`, `AntiPatternProbe` | Synthetische Lebendigkeits-Probe-Harness-Typen für Anti-Pattern-Selbsttests |
| `arch_rows.rs` | `RowVar`, `AtomFact`, `Row`, `Summary`, `FnFacts`, `ModuleFacts`, `UnresolvedEdge`, `ModuleSummaries` | Zustand des zeilenpolymorphen interprozeduralen Capability-Inferenz-Solvers |
| `arch_transitive.rs` | `PeerVisit` | Pro-Schritt-Besuchsdatensatz, ausgegeben von `for_each_transitive_peer` |

Flüchtige Parser-, Phasen- und Solver-Interna auf der Kernel-Seite zu belassen
verhindert, dass benutzerzugewandte `.vr`-Module auf instabile compiler-interne
Layouts festgelegt werden.

### 10.3 Rein Verum-seitige Zone (1 Typ) — Registry-Eintrag der Capability-Ontologie {#10-3-verum-only-zone-37-types-analysis-libraries}

| Modul | Rein Verum-seitiger Typ | Zweck |
|---|---|---|
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Registry-Eintrag pro Capability (`name`, Beschreibung, Privilegien-Flag, Deprecation-Metadaten) als Grundlage für `ATS_V_CANONICAL_CAPABILITIES` beim AT-1-Abschluss |

Auf der Kernel-Seite exponiert `verum_kernel::arch::canonical_capability_registry()`
die kanonischen Tag-Namen direkt als `Vec<String>`, und
`pin_capability_ontology_aligned` verifiziert die exakte Gleichheit der
Tag-Mengen zwischen beiden Seiten.

### 10.4 Lesen des Inventars {#10-4-reading-the-inventory}

Um den Ausrichtungszustand für ein bestimmtes Konzept zu prüfen (zum Beispiel
`ResourceTag` oder `CounterfactualReport`):

1. Den Typ in §1 oder §10.1 nachschlagen, um sein Verum-seitiges Modul und sein
   kernel-seitiges Gegenstück zu bestätigen.
2. `crates/verum_kernel/tests/k_arch_v_alignment.rs` öffnen und den passenden
   Pin aufsuchen:
   - Pins auf Variantenebene (`pin_tier_variants_aligned`,
     `pin_lifecycle_variants_aligned`, `pin_capability_variants_aligned`,
     `pin_anti_pattern_code_count_canonical`,
     `pin_observer_canonical_roster_size_five`,
     `pin_modal_assertion_six_operators` usw.).
   - Modul-/Helfer-Pins (`pin_composition_module_present`,
     `pin_corpus_module_present`, `pin_phase_module_present`,
     `pin_parse_module_present`, `pin_counterfactual_helpers_present`,
     `pin_adjunction_helpers_present`, `pin_yoneda_helpers_present`).
   - Re-Export- und Stdlib-Abdeckungs-Pins
     (`pin_mod_re_exports_full_surface`,
     `pin_universal_arch_module_coverage_in_core`).
