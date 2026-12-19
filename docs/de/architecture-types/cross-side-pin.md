---
sidebar_position: 92
title: "Seitenübergreifende Ausrichtung — Kernel ↔ Verum Pin-Tests"
description: "Wie die Verum-seitigen `core.architecture.*`-Deklarationen über Releases hinweg mit den Rust-seitigen `verum_kernel::arch::*`-Enums und Hilfsfunktionen abgeglichen bleiben. Pin-Disziplin, Drift-Erkennung und der Alignment-Test-Vertrag."
slug: "/de/docs/architecture-types/cross-side-pin"
locale: "de"
canonicalId: "architecture-types/cross-side-pin"
canonicalSha256: "9c4ed70e9ee53e12"
---

# Seitenübergreifende Ausrichtung — Kernel ↔ Verum Pin-Tests {#cross-side-alignment-kernel-verum-pin-tests}

ATS-V teilt seine Implementierung auf zwei Seiten auf:

- Die **Verum-Seite** (`core/architecture/*.vr`) ist die Oberfläche,
  die Cogs sehen, wenn sie `@arch_module(...)` schreiben. Typen,
  Varianten, Hilfsfunktionen, Kernel-Entlastungsaxiome.
- Die **Kernel-Seite** (`crates/verum_kernel/src/arch*.rs`) ist
  die Rust-Implementierung, die `@arch_module(...)` tatsächlich
  parst, Shapes erstellt, den 40-Muster-Katalog ausführt und
  architektonische Invarianten über Intrinsics entlastet.

Beide Seiten müssen übereinstimmen. Der Parser akzeptiert den
Varianten-String `"Check"`, um `Tier::Check` zu konstruieren; heißt
der Verum-seitige Typ `Tier.TierCheck`, kann kein Cog jemals eine
parsbare Deklaration erzeugen. Der seitenübergreifende Pin-Test
eliminiert diese Kategorie stillen Drifts.

## 1. Was synchron gehalten wird {#1-what-stays-in-sync}

Die Pin-Disziplin deckt **jede Variante, jedes Varianten-Tag,
jede Hilfsfunktion, jede Roster-Größe und jeden stabilen RFC-Code**
für das architektonische Typsystem ab. Konkret (alle
Variantenzahlen entsprechen der 53-Pin-Baseline, siehe §10 für das
vollständige bidirektionale Inventar):

### 1.1 Capability-/Grenz-Primitive {#1-1-capability-boundary-primitives}

| Element | Verum-Seite | Kernel-Seite | Varianten |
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
| `Boundary` (Record)     | `core.architecture.types.Boundary`              | `verum_kernel::arch::Boundary`              | 6 Felder |
| `MessageType`           | `core.architecture.types.MessageType`           | `verum_kernel::arch::MessageType`           | 4 |
| `BoundaryInvariant`     | `core.architecture.types.BoundaryInvariant`     | `verum_kernel::arch::BoundaryInvariant`     | 5 |
| `WireEncoding`          | `core.architecture.types.WireEncoding`          | `verum_kernel::arch::WireEncoding`          | 5 |
| `BoundaryPhysicalLayer` | `core.architecture.types.BoundaryPhysicalLayer` | `verum_kernel::arch::BoundaryPhysicalLayer` | 4 |
| `CapabilitySchema`      | `core.architecture.types.CapabilitySchema`      | `verum_kernel::arch::CapabilitySchema`      | Record |

### 1.2 Lebenszyklus / Fundament / Stufe / Stratum {#1-2-lifecycle-foundation-tier-stratum}

| Element | Verum-Seite | Kernel-Seite | Varianten |
|---|---|---|---|
| `Lifecycle`        | `core.architecture.types.Lifecycle`        | `verum_kernel::arch::Lifecycle`        | 9 (7 kanonische + 2 Legacy) |
| `ConfidenceLevel`  | `core.architecture.types.ConfidenceLevel`  | `verum_kernel::arch::ConfidenceLevel`  | 3 |
| `Foundation`       | `core.architecture.types.Foundation`       | `verum_kernel::arch::Foundation`       | 7 |
| `Tier`             | `core.architecture.types.Tier`             | `verum_kernel::arch::Tier`             | 5 |
| `MsfsStratum`      | `core.architecture.types.MsfsStratum`      | `verum_kernel::arch::MsfsStratum`      | 4 |
| `VerifyStrategy`   | `core.architecture.types.VerifyStrategy`   | `verum_kernel::arch::VerifyStrategy`   | 9 |

### 1.3 CVE-Primitive (Konstruktiv / Verifizierbar / Ausführbar) {#1-3-cve-primitives-constructive-verifiable-executable}

| Element | Verum-Seite | Kernel-Seite | Varianten |
|---|---|---|---|
| `Purpose` (Record)     | `core.architecture.types.Purpose`             | `verum_kernel::arch::Purpose`             | 4 Felder (Rolle + K/V/E) |
| `ShapeDeclarations`    | `core.architecture.types.ShapeDeclarations`   | `verum_kernel::arch::ShapeDeclarations`   | 5 Felder |
| `Shape`                | `core.architecture.types.Shape`               | `verum_kernel::arch::Shape`               | Record |
| `ExecutabilitySense`   | `core.architecture.types.ExecutabilitySense`  | `verum_kernel::arch::ExecutabilitySense`  | 3 |
| `CognitiveSubstrate`   | `core.architecture.types.CognitiveSubstrate`  | `verum_kernel::arch::CognitiveSubstrate`  | 4 |
| `FormalAnchoring`      | `core.architecture.types.FormalAnchoring`     | `verum_kernel::arch::FormalAnchoring`     | 7 |
| `CveThresholdK`        | `core.architecture.types.CveThresholdK`       | `verum_kernel::arch::CveThresholdK`       | 3 |
| `CveThresholdV`        | `core.architecture.types.CveThresholdV`       | `verum_kernel::arch::CveThresholdV`       | 3 |
| `CveThresholdE`        | `core.architecture.types.CveThresholdE`       | `verum_kernel::arch::CveThresholdE`       | 3 |
| `CveAxisMode`          | `core.architecture.types.CveAxisMode`         | `verum_kernel::arch::CveAxisMode`         | Enum |
| `CveClosure` (Record)  | `core.architecture.types.CveClosure`          | `verum_kernel::arch::CveClosure`          | Record |
| `SelfReferenceWitness` | `core.architecture.types.SelfReferenceWitness`| `verum_kernel::arch::SelfReferenceWitness`| 3 Felder |
| `FixpointClass`        | `core.architecture.types.FixpointClass`       | `verum_kernel::arch::FixpointClass`       | 3 Felder |
| `FixpointCategory`     | `core.architecture.types.FixpointCategory`    | `verum_kernel::arch::FixpointCategory`    | 4 |
| `EndomorphismClass`    | `core.architecture.types.EndomorphismClass`   | `verum_kernel::arch::EndomorphismClass`   | 4 |
| `FixpointTheorem`      | `core.architecture.types.FixpointTheorem`     | `verum_kernel::arch::FixpointTheorem`     | 4 |

### 1.4 Defekt-Taxonomie {#1-4-defect-taxonomy}

| Element | Verum-Seite | Kernel-Seite | Varianten |
|---|---|---|---|
| `ArchitecturalDefect`  | `core.architecture.types.ArchitecturalDefect`         | `verum_kernel::arch::ArchitecturalDefect`            | Record |
| `DefectKind`           | `core.architecture.types.DefectKind`                  | `verum_kernel::arch::DefectKind`                     | 4 |
| `Resolution`           | `core.architecture.types.Resolution`                  | `verum_kernel::arch::Resolution`                     | 3 |
| `AntiPatternCode`      | `core.architecture.anti_patterns.AntiPatternCode`     | `verum_kernel::arch_anti_pattern::AntiPatternCode`   | 40 |
| `AntiPatternViolation` | `core.architecture.anti_patterns.AntiPatternViolation`| `verum_kernel::arch_anti_pattern::AntiPatternViolation` | Record |
| `Severity`             | `core.architecture.anti_patterns.Severity`            | `verum_kernel::arch_anti_pattern::Severity`          | 3 |
| `DiagnosticContext`    | `core.architecture.anti_patterns.DiagnosticContext`   | `verum_kernel::arch_anti_pattern::DiagnosticContext` | Record |

### 1.5 Korpus-Ebene {#1-5-corpus-level}

| Element | Verum-Seite | Kernel-Seite | Varianten |
|---|---|---|---|
| `CorpusInvariant`   | `core.architecture.corpus.CorpusInvariant`   | `verum_kernel::arch_corpus::CorpusInvariant`   | 4 |
| `CorpusViolation`   | `core.architecture.corpus.CorpusViolation`   | `verum_kernel::arch_corpus::CorpusViolation`   | Record |
| `CorpusReport`      | `core.architecture.corpus.CorpusReport`      | `verum_kernel::arch_corpus::CorpusReport`      | Record |

### 1.6 Ausrichtung der Hilfsfunktionen {#1-6-helper-function-alignment}

Der Pin-Test erzwingt, dass jede Kernel-Methode `tag()` / `code()` /
`name()` einen passenden Verum-seitigen `public fn <tag>`-Zweig
besitzt:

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
  - 13 ergonomische Capability-Konstruktoren
    (`capability_time_bounded`, `capability_spawn_structured`, …)
  - 2 ergonomische ExpirationPolicy-Konstruktoren
    (`expiration_after_duration`, `expiration_at_seconds`)

## 2. Der Pin-Test-Vertrag {#2-the-pin-test-contract}

Der seitenübergreifende Pin-Test befindet sich unter
`crates/verum_kernel/tests/k_arch_v_alignment.rs` und erzwingt
**53 Pin-Tests**, die Folgendes abdecken: Real-Typing mit 38 Regeln
über alle drei Fundamente hinweg, den vollständigen Anti-Pattern-Abschluss
und den transitiven Multi-Hop-Abschluss. Die Pin-Tests gliedern sich in
acht Bänder:

| Band | Pin-Anzahl | Abdeckung |
|---|---|---|
| Varianten-Ausrichtung | 14 | jede gemeinsame Enum-Variantenmenge ↔ Verum-Zwilling |
| Roster-Größen          |  5 | Voll-Roster-Helfer fest auf exakt eine Ganzzahl gepinnt |
| Modulpräsenz           |  4 | Composition-/Corpus-/Phase-/Parse-Module existieren auf der Verum-Seite |
| Helferpräsenz          |  6 | typisierte Attribut-Parser / Hilfsattribute / Red-Team / kontrafaktische / Adjunktions- / Yoneda-Helfer |
| Universelle Abdeckung  |  6 | jedes Cog unter `core/`, `core/math/`, `core/verify/`, `core/proof/` trägt `@arch_module(...)` |
| Compiler-Verdrahtung   |  9 | Phase-Inputs, Session-Helfer, Audit-Bundle-Anbindung |
| Capability-Ontologie   |  3 | AT-1-Abschluss-Registry; kanonisches 7-Tag-Roster |
| Transitiver Walker     |  4 | Walker vorhanden + Phase-Input-Felder + Session-Resolver + Lebendigkeit der funktionalen Korrektheit |

**Die drei strukturellen Invarianten:**

1. **Gleichheit der Variantenmengen.** Für jedes in §1 verfolgte Enum
   entspricht die Menge der Varianten-Tags, die von den kernel-seitigen
   Methoden `tag()` / `code()` / `name()` berechnet wird, der Menge
   der Varianten-Tags, die vom gleichnamigen Verum-seitigen Helfer
   berechnet wird.
2. **Roster-Größen-Pin.** Bei jedem Voll-Roster-Helfer
   (`observer_full_canonical_roster`, `anti_pattern_full_roster`,
   `corpus_invariant_full_list`, `arch_module_canonical_fields`,
   `seven_configurations_closure_exhaustive`) ist die Größe im Test
   hart auf die exakte Ganzzahl gepinnt. Eine Änderung der Roster-Größe
   erfordert eine explizite Testaktualisierung — ein Schutz gegen das
   stillschweigende Erweitern des Katalogs.
3. **Helferpräsenz.** Jeder oben aufgeführte Helfer muss auf beiden
   Seiten mit demselben Namen und derselben Signatur existieren. Ein
   Grep über `core/architecture/*.vr` prüft auf `public fn <helper_name>`
   und die Kernel-Seite erzwingt die Präsenz über das Rust-Typsystem.

Wenn CI den Pin-Test ausführt, schlägt ein Drift in beliebiger Richtung
mit einer konkreten Meldung fehl, die das fehlende oder nicht
übereinstimmende Element benennt.

## 3. Warum ein echter Test statt eines Kommentars {#3-why-a-real-test-rather-than-a-comment}

Frühere Entwürfe von `core.architecture.types` enthielten einen
Kommentar mit der Behauptung: „Die seitenübergreifende Ausrichtung wird
durch die Kernel-Testsuite festgepinnt.“ Dieser Kommentar war eine
*lügende Invariante* — ein solcher Test existierte nicht. Die
Verum-seitige Variante `Tier.TierCheck` stimmte monatelang nicht mit
`Tier::Check` des Kernels überein, ohne dass es jemand bemerkte, weil
der Parser `TierCheck`-Deklarationen, die ohnehin kein Cog schrieb,
stillschweigend abwies.

Der Pin-Test macht den Kommentar wahr. Lügende Invarianten sind selbst
architektonische Defekte: Sie erzeugen ein falsches Sicherheitsgefühl,
das das Team davon abhält, in echte Sicherheit zu investieren.

## 4. Hinzufügen einer neuen Variante — der Workflow {#4-adding-a-new-variant-the-workflow}

Das Hinzufügen eines neuen architektonischen Konzepts (eine neue
Capability-Variante, eine neue Lifecycle-Stufe, ein neuer
Anti-Pattern-Code) folgt einem Change-Set mit fester Struktur:

1. **Zuerst die Kernel-Seite aktualisieren.** Die Rust-Enum-Variante in
   `crates/verum_kernel/src/arch*.rs` hinzufügen, samt ihrem
   `tag()`- / `code()`- / `name()`-Zweig sowie etwaigen
   `impl`-Methodenerweiterungen.
2. **Die Verum-Seite aktualisieren.** Die Variante zur passenden Datei
   unter `core/architecture/*.vr` sowie etwaige `public fn`-Helferzweige
   hinzufügen.
3. **Den Pin-Test aktualisieren.** Die erwartete Roster-Größe erhöhen
   und das neue Tag in die kanonischen Listen in
   `k_arch_v_alignment.rs` aufnehmen.
4. **Die Dokumentation aktualisieren.** Die jeweilige Katalogseite
   (Anti-Patterns, Primitive, MTAC, …) um die Beschreibung der neuen
   Variante erweitern.

Ein Change-Set, dem einer dieser Schritte fehlt, lässt CI scheitern:
Entweder fängt der Pin-Test den Drift ab oder der Typechecker fängt ihn
ab, weil die Verum-Seite und die Kernel-Seite nicht übereinstimmen.

## 5. Stdlib-Disziplin-Pins {#5-stdlib-discipline-pins}

Zusätzlich zur Oberflächen-Ausrichtung Kernel ↔ Verum erzwingt die
Pin-Testdatei drei Invarianten auf Disziplin-Ebene über die
Verum-Standardbibliothek (`core/`):

### `pin_math_cogs_have_arch_module` {#pinmathcogshavearchmodule}

Jede `.vr`-Datei direkt unter `core/math/` muss eine
`@arch_module(foundation, stratum, lifecycle)`-Selbstbezeugungsdeklaration
tragen. Dies schloss eine ATS-V-Annotationslücke, bei der vier Dateien
(`distributed.vr`, `guardrails.vr`, `examples.vr`, `stack_model.vr`) das
Attribut nicht trugen, obwohl die über 60 umliegenden Geschwisterdateien
es enthielten. Der Pin liest jede `.vr`-Datei direkt unter dem
Verzeichnis und stellt die Präsenz sicher; Unterverzeichnisse
(`frameworks/`, `foundations/`) werden durch eigene Pins geprüft.

### `pin_registry_covers_mod_mounts` {#pinregistrycoversmodmounts}

Jede öffentliche Deklaration `mount core.math.frameworks.X` in
`frameworks/mod.vr` muss irgendwo in `frameworks/registry.vr` einen
passenden `framework_record_new(...)`-Aufruf besitzen. Konkret:

- Alle 15 Mount-Ziele (`lurie_htt`, `schreiber_dcct`, …,
  `diakrisis*`, `msfs`, `bounded_arithmetic`, …) erscheinen in `mod.vr`.
- Alle 29 registrierten Frameworks (15 der Stufe Standard — 7
  Zitationspakete + 6 Grundlagen-Implementierungen + Meta-Klassifikator
  + spezielles `actic.raw` — sowie 14 `VerifiedExtension`-Einträge —
  4 Diakrisis-Erweiterungen + 4 MSFS-Kataloge + 6 Einträge zur
  beschränkten Arithmetik) erscheinen in `registry.vr` als
  `registry_register(r, framework_record_new(...))`-Aufrufe.
- Das bereitgestellte `expected_full_canonical_count()` gibt exakt 29
  zurück und stimmt mit der Literalzählungs-Prüfung überein.

Dieser Pin schließt den früheren Docstring-Drift, bei dem `registry.vr`
behauptete: „Standard-Frameworks: ZFC, HoTT, MLTT, CIC, NCG, ∞-topos,
cohesive“, sie aber nie registrierte. Die Stufe Standard enthält nun
tatsächlich Einträge für die Grundlagen-Implementierungen
`zfc_two_inacc`, `hott`, `cubical`, `mltt`, `cic`, `eff`, wobei jeder
auf das passende Cog `core/math/<tag>.vr` verweist.

### `pin_no_internal_references_in_arch_vr` {#pinnointernalreferencesinarchvr}

`core/architecture/*.vr` darf keine nicht-öffentlichen Spezifikations-
oder unveröffentlichten Repository-Pfad-Querverweise enthalten — jeder
solche Verweis wurde während des ATS-V-Härtungsdurchlaufs durch eine
ausführliche Inline-Darstellung ersetzt.

### `pin_capability_ontology_aligned` {#pincapabilityontologyaligned}

Das kernel-statische `arch::canonical_capability_registry()` gibt
dieselben 7 kanonischen Capability-Tags (`logger` / `metrics` /
`tracing` / `config_read` / `config_admin` / `supervisor_spawn` /
`kernel_intrinsic`) zurück, die auch das Verum-seitige
`core/architecture/capability_ontology.vr::ATS_V_CANONICAL_CAPABILITIES`
deklariert. Das Hinzufügen einer neuen kanonischen Capability erfordert
die Aktualisierung beider Seiten UND dieses Pins im selben Change-Set.

### `pin_phase_inputs_wires_red_team_data` {#pinphaseinputswiresredteamdata}

`run_arch_phase_one_with` (der Einsprungpunkt, den die
Compiler-Pipeline aufruft) befüllt
`DiagnosticContext.capability_ontology_registry` aus dem
kernel-statischen kanonischen Roster. Dies aktiviert den AT-1-Abschluss
in echten Builds — ohne diese Verdrahtung feuert der Abschluss nur in
Unit-Tests (stilles Regressionsrisiko).

### `pin_compiler_phase_wires_foreign_foundation_constructs` {#pincompilerphasewiresforeignfoundationconstructs}

Das compiler-seitige `verum_compiler::pipeline::ats_v_phase` ruft
`run_arch_phase_one_with` auf (nicht das bloße `run_arch_phase_one`)
und konstruiert `PhaseInputs` mit `foreign_foundation_constructs`,
befüllt aus `@framework(corpus, "...")`-Body-Annotationen. Dies
aktiviert die Prüfung `AP-026 FoundationContentMismatch` in echten
Builds.

### `pin_verify_cogs_have_arch_module` / `pin_proof_cogs_have_arch_module` {#pinverifycogshavearchmodule-pinproofcogshavearchmodule}

Die Annotationsdisziplin `@arch_module(...)` gilt für `core/verify/*.vr`
und `core/proof/*.vr`. Jedes Cog im Verifikations-Stack bezeugt sich
selbst.

### `pin_universal_arch_module_coverage_in_core` {#pinuniversalarchmodulecoverageincore}

**Universeller Pin.** Jede `.vr`-Datei unter `core/` (rekursiv, zum
Zeitpunkt der Erstellung 2158 Cogs) muss `@arch_module(...)` tragen.
Dies ist das stärkste architektonische Versprechen der
Standardbibliothek: Die ATS-V-Annotationsdisziplin ist nicht opt-in
und nicht auf Verzeichnisse beschränkt — sie ist der universelle
Vertrag, den jedes Cog unterzeichnet.

Der Pin durchläuft `core/` rekursiv (unter Ausschluss von
`target/`-Build-Artefakten), zählt Cogs anhand ihrer
`^module core.X.Y;`-Deklaration und stellt sicher, dass jedes Cog das
Attribut trägt. Eine Untergrenze von 1500 Cogs wird ebenfalls als
Plausibilitätsgrenze gegen versehentliches Löschen von Verzeichnissen
abgesichert.

Das Hinzufügen eines neuen Cogs erfordert entweder die Annotation mit
`@arch_module(...)` ODER das Hinzufügen einer expliziten Ausnahme mit
Begründung zum Pin. Dateien ohne `module`-Deklaration (Hilfsdateien,
Fixtures) sind automatisch ausgenommen.

### `pin_counterfactual_helpers_present` / `pin_adjunction_helpers_present` / `pin_yoneda_helpers_present` {#pincounterfactualhelperspresent-pinadjunctionhelperspresent-pinyonedahelperspresent}

Drei Operationalisierungs-Pins stellen sicher, dass jedes Cog seine
vollständige Helferoberfläche ausliefert (Tag-Funktionen,
Prädikathelfer, Korrektheits-Pins). Das Hinzufügen einer neuen
Variante oder das Entfernen eines Helfers erfordert die
gleichzeitige Aktualisierung des zugehörigen Pins.

## 7. Transitive Peer-Walker-Pins {#7-transitive-peer-walker-pins}

Der transitive Multi-Hop-Abschluss (AP-019 + AP-024) führt ein
eigenes Pin-Band ein — vier zusätzliche Pins, die die Grenze
Kernel ↔ Compiler für die cog-übergreifende DFS-Traversierung
festzurren.

Der Walker selbst liegt auf der Kernel-Seite.
Zwei Policy-Adapter
(`resolve_transitive_lifecycle_regressions`,
`resolve_transitive_foundation_downgrades`) komponieren mit
`for_each_transitive_peer` und filtern Besuche nach `depth ≥ 2` —
das direkte Ein-Hop-Band wird bereits von der Standard-Oberfläche für
Peer-Auflösung abgedeckt. Die compiler-seitige `Session` stellt zwei
Helfer bereit
(`resolve_transitive_lifecycle_regressions`,
`resolve_foundation_downgrades`), die einen Snapshot der
`arch_shape_registry` erstellen und in den Kernel dispatchen.
`PhaseInputs` erhielt zwei entsprechende Felder
(`transitive_lifecycle_regressions`, `foundation_downgrades`), die in
den `DiagnosticContext` propagieren.

### `pin_transitive_walker_present` {#pintransitivewalkerpresent}

Stellt sicher, dass `crates/verum_kernel/src/arch_transitive.rs` die
kanonische Oberfläche ausliefert:

- `pub fn for_each_transitive_peer`
- `pub fn resolve_transitive_lifecycle_regressions`
- `pub fn resolve_transitive_foundation_downgrades`
- `pub const MAX_TRANSITIVE_DEPTH`
- `pub struct PeerVisit`

Das Umbenennen des Walkers, das Entfernen der Tiefenschranke oder das
Entfernen der öffentlichen Adapter lässt den Pin scheitern.
`MAX_TRANSITIVE_DEPTH = 32` ist die Standard-Untergrenze zur
Zyklusvermeidung — ausreichend für jeden im Korpus beobachteten
realen Graphen.

### `pin_phase_inputs_transitive_fields_present` {#pinphaseinputstransitivefieldspresent}

Stellt sowohl sicher, dass `PhaseInputs` die beiden neuen Felder
(`transitive_lifecycle_regressions`, `foundation_downgrades`)
bereitstellt, als auch, dass `run_arch_phase_one_with` sie in den
`DiagnosticContext` propagiert. Ohne diese Propagation befüllen die
Resolver zwar die Inputs, die Diagnose-Emitter sehen sie jedoch nie,
sodass die Verstöße nur in Unit-Tests sichtbar würden.

### `pin_session_transitive_resolvers_present` {#pinsessiontransitiveresolverspresent}

Stellt sicher, dass das Compiler-Crate die beiden `Session`-Helfer
bereitstellt und dass `verum_compiler/src/pipeline/ats_v_phase.rs`
sie aufruft. Dies schließt den Fehlermodus „in Unit-Tests verdrahtet,
aber nicht in echten Builds“. Der Pin prüft
`crates/verum_compiler/src/session.rs` auf die Deklarationen von
`resolve_transitive_lifecycle_regressions` /
`resolve_foundation_downgrades` sowie `ats_v_phase.rs` auf passende
Aufrufstellen und die befüllten Feldreferenzen.

### `pin_transitive_resolver_correctness` {#pintransitiveresolvercorrectness}

Ein kleiner funktionaler Pin, der eine Drei-Cog-Registry konstruiert
(Theorem `start` → Theorem `A` → Hypothese `B`),
`resolve_transitive_lifecycle_regressions` aufruft und sicherstellt,
dass genau eine Regressionskette mit `intermediate = "A"` und
`terminal = "B"` gemeldet wird. Die direkte Kante `start → A`
regrediert nicht (beide sind Theoreme); nur die Kette der Tiefe 2 über
`A` nach `B` verstößt.

Dieser Pin ist der *Lebendigkeits-Pin* für den Resolver: Er würde
fehlschlagen, wenn der `depth ≥ 2`-Filter invertiert wäre, die
Zyklusvermeidung zu aggressiv wäre oder die Rekursion falsch
terminierte.

Diese vier Pins für den transitiven Abschluss sind Teil der **53 Pins
insgesamt**, die die seitenübergreifende Ausrichtungsoberfläche
abdecken. Das Hinzufügen eines neuen Resolvers im selben Band (z. B.
eines künftigen `CompositionPathDeception`-Adapters, der ebenfalls eine
`depth ≥ 2`-Semantik bräuchte) erfordert die Komposition gegen
`for_each_transitive_peer` — eine Neuimplementierung von DFS in einer
separaten Datei fällt durch das Review.

## 8. Integration in das Diagnose-Bundle {#8-diagnostic-bundle-integration}

Der Audit-Bundle-Aggregator (`verum audit --bundle`) durchläuft jedes
ATS-V-Kernel-Entlastungsaxiom und fasst den Entlastungsstatus pro Cog
und pro Korpus zusammen. Nach diesem Release deckt das Bundle alle
zwölf kanonischen Kernel-Entlastungs-Intrinsics ab:

- `kernel_arch_capability_discipline`
- `kernel_arch_boundary_check`
- `kernel_arch_composition_check`
- `kernel_arch_lifecycle_check`
- `kernel_arch_foundation_consistency`
- `kernel_arch_anti_pattern_check`
- `kernel_arch_cve_closure`
- `kernel_arch_soundness_v0`
- `kernel_arch_capability_ontology_check` (AT-1-Abschluss)
- `kernel_arch_yoneda_canonical_roster_complete` (AT-3-Abschluss)
- `kernel_arch_theorem_cve_required` (AT-2-Abschluss)
- `kernel_arch_consumes_format_check` (AT-5-Abschluss)

Der Pin-Test verifiziert, dass jeder Dispatch-Eintrag in der
Intrinsic-Tabelle des Kernels eine passende Verum-seitige
`axiom`-Deklaration besitzt, und verhindert so, dass rein kernel-seitige
Entlastungen an den Verum-Deklarationen vorbeirutschen.

## 9. Querverweise {#9-cross-reference}

- [Operationalisierungs-Oberfläche](./operationalisation.md)
- [Adversariale Bedrohungsmodellierung — geschlossene Angriffsvektoren](./red-team.md)
- [Übersicht des Anti-Pattern-Katalogs](./anti-patterns/overview.md)

## 10. Vollständiger bidirektionaler Inventarvergleich {#10-full-bidirectional-inventory-diff}

Die Pin-Tests decken die *ausgerichtete Oberfläche* ab — Typen und
Helfer, die über die Kernel-/Verum-Grenze hinweg übereinstimmen müssen.
Das Ökosystem der Architekturtypen enthält jedoch auch Zonen, die
bewusst nur auf einer Seite leben. Dieser Abschnitt zählt die drei
Zonen auf.

### 10.1 Gemeinsame Zone (47 Typen) — ausrichtungsgepinnt {#10-1-shared-zone-47-types-alignment-pinned}

Sowohl `pub enum`- / `pub struct`-Deklarationen (Rust) als auch
`public type`-Deklarationen (Verum) existieren; jede Variante und
jedes Feld wird durch einen Test in `k_arch_v_alignment.rs` festgepinnt.
Jeder Drift lässt CI mit einer konkreten Diagnose scheitern.

Die 47 gemeinsamen Typen sind oben in §1 aufgeführt, unterteilt in die
fünf semantischen Bänder (Capability/Grenze, Lebenszyklus/Fundament,
CVE-Primitive, Defekt-Taxonomie, Korpus-Ebene).

### 10.2 Rein kernel-seitige Zone (9 Typen) — parser-interne Attribute {#10-2-kernel-only-zone-9-types-parser-internal-attributes}

Diese Rust-Typen existieren nur auf der Kernel-Seite, weil es sich um
**interne Attribut-Repräsentationen** handelt — der Kernel parst die
Inline-Syntax `@arch_module(...)` / `@arch_corpus(...)` /
`@framework(...)` IN diese Structs, führt Analysen darauf aus und
verwirft sie anschließend. Sie erscheinen niemals in benutzergeschriebenem
Verum-Code; sie haben keinen `public type`-Zwilling in
`core/architecture/*.vr`, weil es nichts gibt, worauf der Benutzer
verweisen könnte.

| Rein kernel-seitiger Typ | Datei | Rolle |
|---|---|---|
| `ArchCorpusAttr`        | `arch.rs`              | Geparste `@arch_corpus(...)`-Nutzlast |
| `MtacDecisionAttr`      | `arch.rs`              | Geparste `@mtac_decision(...)`-Nutzlast |
| `BridgeTier`            | `arch.rs`              | Stufen-Brückendeklaration, geparst aus `@framework(bridge_tier, ...)` |
| `DeterministicMarker`   | `arch.rs`              | `@deterministic`-Marker |
| `ShapeDelta`            | `arch_anti_pattern.rs` | Diff zwischen deklariertem Shape und inferiertem Shape — speist AP-025 |
| `ForbiddenCitation`     | `arch_anti_pattern.rs` | Zitationsgraph-Eintrag für AP-009- / AP-024-Verstöße |
| `ForbiddenRegisterKind` | `arch_anti_pattern.rs` | Register-Mischungs-Klassifikator für AP-006 |
| `MtacModality`          | `arch.rs`              | Parser-internes Modalitäts-Tag (□ / ◇ / usw.), bevor `ModalAssertion` konstruiert wird |
| `PeerVisit`             | `arch_transitive.rs`   | Pro-Schritt-Zustand des DFS-Walkers; verlässt den Walker nie |

**Begründung für die Nicht-Exponierung.** Jeder dieser Typen ist
entweder (a) ein Parser-Zwischenprodukt, das der Kernel aus Quelltext
erzeugt, (b) ein interner Walker-Zustand, der aus Benutzercode nicht
beobachtbar sein darf, oder (c) ein Defekterkennungs-Artefakt, dessen
Lebensdauer auf einen einzigen `arch_phase_one`-Aufruf begrenzt ist.
Sie zu exponieren würde erfordern, sich für flüchtige Zustände auf
Wire-Format-Stabilität festzulegen — eine Wartungslast ohne
ausgleichenden Nutzen für Anwender.

### 10.3 Rein Verum-seitige Zone (37 Typen) — Analysebibliotheken {#10-3-verum-only-zone-37-types-analysis-libraries}

Diese `public type`-Deklarationen existieren nur auf der Verum-Seite,
weil es sich um **Stdlib-Analysebibliotheken** handelt, die auf den
gemeinsamen Primitiven aufbauen. Es ist reiner Userland-Code: Ein Cog,
das kontrafaktische Auswertungen berechnen, Beobachter-Übereinstimmung
prüfen oder Adjunktionszeugen verifizieren möchte, verwendet diese Typen,
ohne dass der Kernel davon wissen muss.

| Modul | Rein Verum-seitige Typen | Zweck |
|---|---|---|
| `core.architecture.composition`     | `CompositionResult` | Zweiarmige Ok/Err-Rückgabe für `compose_cogs(a, b)` |
| `core.architecture.adjunction`      | `CanonicalAdjunction`, `RefactoringDirection`, `Refactoring`, `RefactoringChain`, `AdjunctionVerdict`, `AdjunctionAnalysis`, `AdjunctionWitness`, `Reversibility`, `PreservedCoverage`, `GainedCoverage`, `ChainAnalysis` | Kalkül „Adjunktion als Refactoring“ gemäß [`adjunctions.md`](./adjunctions.md) |
| `core.architecture.capability_ontology` | `CapabilityRegistration` | Ontologie-Eintrag pro Cog für AT-1-Abschluss |
| `core.architecture.counterfactual`  | `ArchMetric`, `MetricValue`, `InvariantStatus`, `MetricComparison`, `InvariantEvaluation`, `CounterfactualPair`, `CounterfactualReport`, `ArchEvolution` | Modal-kontrafaktisches Schließen gemäß [`counterfactual.md`](./counterfactual.md) |
| `core.architecture.mtac`            | `TimePoint`, `DecisionOption`, `Decision`, `Observer`, `ArchProposition`, `ModalAssertion`, `ComplexityClass` | Modal-temporaler Architekturkalkül gemäß [`mtac.md`](./mtac.md) |
| `core.architecture.parse`           | `ArchParseError` | Fünfarmiges Verum-seitiges Spiegelbild von Kernel-Parse-Fehlern (der Kernel gibt seinen eigenen internen Fehlertyp zurück; dieser re-publiziert eine stabile Oberfläche für Konsumenten) |
| `core.architecture.phase`           | `ModuleArchResult`, `ArchPhaseReport`, `CompositionStep`, `CompositionVerificationReport` | Pro-Cog- und Pro-Korpus-Phasenergebnisse, emittiert von `arch_phase_one` |
| `core.architecture.yoneda`          | `ShapeObservation`, `AgreementStatus`, `ObserverAgreement`, `YonedaVerdict` | Beobachter-Gegenprüfung im Yoneda-Stil gemäß [`audit-protocol.md`](./audit-protocol.md) |

**Begründung für das Nicht-Pinnen.** Jeder dieser Typen operiert
**nachgelagert** zur Kernel-Grenze. Der Kernel emittiert einen Wert
der gemeinsamen Zone (ein `Shape`, ein `ArchitecturalDefect`, eine
`AntiPatternViolation`); die rein Verum-seitigen Typen nehmen diesen
Wert entgegen und erzeugen übergeordnete Analyseartefakte
(kontrafaktische Metrikreihen, Adjunktionszeugenketten,
Beobachter-Übereinstimmungsurteile). Das Hinzufügen eines
kernel-seitigen Zwillings würde eine zirkuläre Abhängigkeit erzeugen:
Die Analysebibliothek müsste im Kernel leben, und der Kernel würde
seine Trennung zwischen Kernel und Userland verlieren.

Die Pin-Disziplin gilt dennoch *transitiv*: Jeder rein Verum-seitige
Typ, der einen Wert der gemeinsamen Zone konsumiert, wird zur
Typecheck-Zeit gegen die Variantenmenge dieses gemeinsamen Werts
geprüft. Fügt der Kernel eine neue `Lifecycle`-Variante hinzu, brechen
die `match`-Zweige des Verum-Typs `counterfactual.ArchEvolution`, bis
sie diese behandeln — die Vollständigkeitsprüfung erzwingt
Drift-Erkennung auch ohne expliziten Pin.

### 10.4 Lesen des Inventars {#10-4-reading-the-inventory}

Um den Ausrichtungszustand für ein bestimmtes Konzept zu prüfen (z. B.
„Ist `ResourceTag` sauber synchronisiert?“):

1. Den Typ in den Untertabellen von §1 nachschlagen, um zu bestätigen,
   dass er sich in der gemeinsamen Zone mit N gepinnten Varianten
   befindet.
2. `crates/verum_kernel/tests/k_arch_v_alignment.rs` öffnen und nach
   einem Test `pin_<name>_variants_aligned` suchen. Ist er vorhanden,
   wird die Varianten-Ausrichtung erzwungen.
3. Existiert kein spezifischer Pin, ist der Typ durch die universellen
   Abdeckungs-Pins (`pin_universal_arch_module_coverage_in_core`,
   `pin_mod_re_exports_full_surface`) abgedeckt — der `mod.vr`-Re-Export-Pin
   schlägt fehl, wenn die öffentliche Oberfläche driftet.

Um eine rein Verum-seitige Analysebibliothek zu prüfen (z. B.
`core.architecture.mtac.ModalAssertion`):

1. Die entsprechende Analysebibliotheks-Datei unter
   `core/architecture/` öffnen.
2. Bestätigen, dass die Datei im `pin_<module>_module_present`-Roster
   in §2 Band 3 enthalten ist.
3. Bestätigen, dass der Helferpräsenz-Pin
   (`pin_<helper>_helpers_present` für `counterfactual` /
   `adjunction` / `yoneda`) die exportierten Helfer des Cogs abdeckt.
