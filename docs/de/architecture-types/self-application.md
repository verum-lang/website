---
sidebar_position: 15
title: "Selbstanwendung – ATS-V annotiert durch ATS-V"
description: "ATS-V typisiert sich selbst. Jedes Primitiv des Architektur-Typsystems ist in einem Verum-Cog deklariert, dessen eigener ModuleShape von genau demselben Architektur-Typechecker geprüft wird."
slug: "/de/docs/architecture-types/self-application"
locale: "de"
canonicalId: "architecture-types/self-application"
canonicalSha256: "a4b641d7a7935b9e"
---

# Selbstanwendung – ATS-V annotiert durch ATS-V {#self-application-ats-v-annotated-by-ats-v}

Ein Korrektheitsanspruch in einem System, das andere klassifiziert, ist
stärker, wenn *das System seine eigene Klassifizierung übersteht*. Ein
Architektur-Typsystem, das seine eigenen Primitive nicht annotieren kann,
ist schwächer als die Artefakte, über die es zu herrschen beansprucht.

ATS-V ist **selbstanwendbar**. Jedes Primitiv des Architektur-Typsystems –
`Capability`, `Boundary`, `Composition`, `Lifecycle`, `Foundation`, `Tier`,
`MsfsStratum` und `CveClosure`, zusammengefasst in `ModuleShape` (als
Spiegel von `verum_kernel::arch::Shape` im Kernel) – ist in Verum-Modulen
deklariert, deren eigene `@arch_module(...)`-Shapes von genau demselben
Architektur-Typechecker geprüft werden.

Diese Seite dokumentiert die Selbstanwendung: welches Cog die Typen von
ATS-V deklariert, was sein Shape behauptet, wie die Rekursion ohne
Zirkularität geerdet ist und was `verum audit --arch-corpus` aufzeichnet.

## 1. Das Cog, das ATS-V deklariert {#1-the-cog-that-declares-ats-v}

Die Primitive von ATS-V leben in `core.architecture.types`. Seine
tatsächliche `@arch_module(...)`-Deklaration und seine `mount`-Anweisungen
in `core/architecture/types.vr`:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum: MsfsStratum.LFnd,
    lifecycle: Lifecycle.Definition
)
module core.architecture.types;

mount core.prelude.{Maybe, List, Text};
mount core.io.{File};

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

public type Boundary is {
    messages_in: List<MessageType>,
    messages_out: List<MessageType>,
    capability_handoff: List<Capability>,
    invariants: List<BoundaryInvariant>,
    wire_encoding: WireEncoding,
    physical_layer: BoundaryPhysicalLayer,
};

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

`core.architecture.types` – wie die Schwestermodule unter `core/architecture/`
(`mod`, `types`, `capability_ontology`, `mtac`, `counterfactual`,
`adjunction`, `yoneda`, `composition`, `corpus`, `phase`, `parse`) –
deklariert sich selbst als `Lifecycle.Definition`, `Foundation.ZfcTwoInacc` und
`MsfsStratum.LFnd` (`anti_patterns` schreibt `@arch_module(lifecycle = Lifecycle.Definition)`
und erbt die Standardwerte `Foundation.ZfcTwoInacc` sowie `MsfsStratum.LFnd`
von `Shape::default_for_unannotated()`). Diese Selbstbeglaubigungsdisziplin
erstreckt sich über die gesamte Standardbibliothek: **100 %** der modultragenden
`.vr`-Dateien unter `core/` tragen `@arch_module(...)`-Deklarationen,
strukturell erzwungen durch `pin_universal_arch_module_coverage_in_core` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`. Der Compiler prüft diese
Behauptungen gegen jedes Modul genau so, wie er jedes andere annotierte Cog
prüft.

## 2. Die Disziplin – kein privilegierter Ausweg {#2-the-discipline-no-privileged-escape}

Es gibt **kein privilegiertes Schlupfloch**. Der Architektur-Typechecker,
der Anwendungscode validiert, validiert auch `core.architecture.types` und
dessen Schwestermodule `core.architecture.*`. Jede Shape-Verletzung in den
ATS-V-Modulen der Standardbibliothek tritt über dieselbe Diagnose-Pipeline
wie Benutzercode zutage.

Drei konkrete Konsequenzen:

1. **Lifecycle-Ehrlichkeit auf Definitionsebene.** Da
   `core.architecture.types` Typen und reine Daten-Hilfsfunktionen
   definiert, statt ein eigenständiges Theorem über einen externen
   Beweisrumpf zu beanspruchen, deklariert es `Lifecycle.Definition`
   (`[D]`) – entsprechend der CVE-Taxonomie, in der Definitionen
   konstruktiv und ausführbar mit trivialer Verifikation sind.
2. **Fundierungskonsistenz gegenüber `mount`-Anweisungen.** Seine
   Deklaration `Foundation.ZfcTwoInacc` wird gegen sein eingebundenes
   Peer-Modul (`core.io`) geprüft, das ebenfalls `ZfcTwoInacc` belegt.
3. **Cog-übergreifende Graph-Disziplin.** Nachgelagerte Module in
   `core.architecture` – einschließlich `anti_patterns`, `composition`,
   `corpus`, `phase`, `mtac`, `counterfactual`, `adjunction` und
   `yoneda` – binden `core.architecture.types` sauber ohne Zyklen
   (`AP-003`) oder Lifecycle-Rückschritte (`AP-009`) ein.

## 3. Warum Selbstanwendung mehr ist als Ästhetik {#3-why-self-application-is-more-than-aesthetics}

Ein Primitiv, das ATS-V selbst benötigt, aber in seiner eigenen Oberfläche
nicht ausdrücken kann, würde auf ein unvollständiges Vokabular hinweisen.
Die Selbstanwendung prüft, dass die kanonischen Primitive ausreichen, um
die eigenen Module von ATS-V zu beschreiben.

Drei konkrete Prüfungen:

### 3.1 Test: Kann ATS-V seinen eigenen Fundierungscharakter ausdrücken? {#3-1-test-can-ats-v-express-its-own-foundational-character}

`core.architecture.types` deklariert `Foundation.ZfcTwoInacc` und
`MsfsStratum.LFnd`. Es ist keine Sonderfall-Variante von `Foundation` oder
`MsfsStratum` erforderlich, um die eigenen Module von ATS-V zu typisieren.

### 3.2 Test: Kann ATS-V seine eigene Capability-Disziplin ausdrücken? {#3-2-test-can-ats-v-express-its-own-capability-discipline}

`core.architecture.types` definiert reine Datentypen und totale
Hilfsfunktionen (`tier_tag`, `tier_compatible_with`, `lifecycle_rank`,
`stratum_is_admissible`, `foundation_directly_subsumed_by` sowie
Korrektheits-Pins), ohne umgebende Capabilities bereitzustellen oder
anzufordern. Das Weglassen von `exposes` und `requires` (mit leeren Listen
als Standardwert und nicht gesetzten Präsenz-Flags in
`CapabilityFieldPresence`) drückt dies direkt aus.

### 3.3 Test: Kann ATS-V seine eigenen Kompositionsregeln ausdrücken? {#3-3-test-can-ats-v-express-its-own-composition-rules}

`core.architecture.types` bindet `core.io` ein und wird von den übrigen
Untermodulen unter `core.architecture.*` eingebunden. Der standardmäßige
azyklische Kompositionsgraph, die Fundierungskompatibilität und die
Lifecycle-Ordnungsregeln typisieren diese Beziehungen ohne Ausnahmen.

## 4. Die Rekursion ohne Zirkularität erden {#4-the-recursion-grounded-by-lifecycle-theorem}

Selbstanwendung wäre zirkulär, wenn die Korrektheit des Checkers von der
Ausführung genau jener Verum-Definitionen abhinge, die geprüft werden. Die
Rekursion wird durch zwei strukturelle Grenzen geerdet:

1. **`Lifecycle.Definition` vermeidet zirkuläre Beweisansprüche.**
   `core.architecture.types` deklariert `[D]` Definition statt eines
   ungeerdeten selbstreferenziellen `[T]`-Theorems. Seine reinen
   Daten-Korrektheits-Pins (`lifecycle_rank_strict_order_holds`,
   `stratum_l_abs_unique_inadmissible`,
   `foundation_canonical_inclusions_hold`, `tier_check_runs_nothing`) sind
   entscheidbare totale Funktionen über diesen Definitionen.
2. **Die vertrauenswürdige Checker-Basis ist unabhängig.** Die
   Oberflächentypen von ATS-V leben in Verum (`core/architecture/*.vr`),
   während der Architektur-Parser, die Kompositionsalgebra und der
   Anti-Pattern-Checker in Rust unter `crates/verum_kernel/src/arch*.rs`
   implementiert sind. Der Rust-Kernel ist unabhängig auditierbar, und die
   Verum-Module spiegeln seine Typen.

Die Rekursion ist daher eine der *Selbstbeschreibung* (die
Oberflächenmodule von ATS-V tragen gültige, vom Compiler geprüfte
ATS-V-Annotationen) und kein zirkuläres *Bootstrapping* (der Kernel
verlässt sich zur eigenen Validierung nicht auf den Verum-Spiegel).

## 5. Die Perspektive der sieben CVE-Schichten {#5-the-cve-seven-layer-perspective}

Selbstanwendung ist eine CVE-L6-Frage: *Erfüllt das Framework die
C-V-E-Disziplin, wenn es auf sich selbst angewendet wird?* Siehe
[CVE – Artikulationshygiene](./cve/articulation-hygiene.md)
für die Regeln des L6-Registerverbots.

Für `core.architecture.types` auf `[D]` Definition:

- **C (Konstruktiv):** Die Primitive und reinen Daten-Helfer sind direkt
  als Verum-Typen und -Funktionen realisiert.
- **V (Verifizierbar):** Das Cog wird während der Kompilierung von ATS-V
  geprüft und durch Angleichungstests gegen den Rust-Kernel
  festgeschrieben.
- **E (Ausführbar):** Die Typen und reinen Daten-Hilfsfunktionen werden
  als regulärer Verum-Standardbibliothekscode kompiliert und ausgeführt.

## 6. Der Eintrag in der Audit-Chronik {#6-the-audit-chronicle-s-record}

`verum audit --arch-corpus` durchläuft jede annotierte `.vr`-Datei im
Projekt und in `core/`, erstellt den globalen Cog-übergreifenden
Mount-Graphen, führt `check_all_anti_patterns` pro Cog aus und schreibt
`target/audit-reports/arch-corpus.json`. Jeder Cog-Eintrag in `cogs` folgt
dem von `audit_arch_corpus_with_format` ausgegebenen Schema:

```json
{
  "cog": "core.architecture.types",
  "foundation": "zfc_two_inacc",
  "stratum": "l_fnd",
  "lifecycle_tag": "definition",
  "mount_count": 2,
  "annotated_mount_count": 1,
  "violation_count": 0,
  "violations": []
}
```

Der umschließende Bericht verzeichnet `schema_version`, `kernel_version`,
`discipline` (`"ats_v_arch_corpus"`), `load_bearing` (`true` genau dann,
wenn `total_violation_count == 0`), `annotated_cog_count`,
`total_violation_count`, `violations_by_code` und `cogs`. Der
Korpusbericht behandelt `core.architecture.types` mit genau demselben
Schema und denselben Verletzungsprüfungen wie jedes andere annotierte
Cog – es gibt kein spezielles Ausnahme-Flag.

## 7. Der Kernel-seitige Spiegel {#7-the-kernel-side-mirror}

Die Verum-seitigen Module `core.architecture.*` spiegeln die Rust-Module
unter `crates/verum_kernel/src/arch*.rs` (`arch`, `arch_parse`,
`arch_anti_pattern`, `arch_composition`, `arch_corpus`, `arch_phase`,
`arch_mtac`, `arch_counterfactual`, `arch_adjunction`, `arch_yoneda`). Die
kreuzseitige Angleichungs-Testsuite in
`crates/verum_kernel/tests/k_arch_v_alignment.rs` prüft Variantenlisten,
Hilfsfunktionen, Einträge der Capability-Ontologie und Namen der
Kernel-Entladungsaxiome über beide Seiten hinweg.

Die Kernel-Seite ist die *vertrauenswürdige Basis*, welche die
Architekturprüfung ausführt; die Verum-Seite ist die
*Selbstanwendungsoberfläche*, die Verum-Bibliotheken und Audit-Werkzeugen
zur Verfügung steht. Jede Abweichung zwischen beiden tritt als Fehlschlag
in `k_arch_v_alignment` zutage.

## 8. Der abschließende Ringschluss {#8-the-final-closure}

Die Selbstanwendung schließt die Disziplin des Frameworks ab: Jedes
annotierte Cog deklariert seinen `ModuleShape`, der Kernel prüft diesen
Shape gegen den Anti-Pattern-Katalog, und Verstöße treten als RFC-kodierte
Diagnosen (`ATS-V-AP-NNN`) zutage. ATS-V schließt seine eigenen
Standardbibliotheksmodule in diese Prüfung ein, statt sie davon
auszunehmen.

## 9. Querverweise {#9-cross-references}

- [Architecture-as-Types – Übersicht](./index.md) – das Framework
  angewendet auf Benutzercode.
- [Die acht Architektur-Primitive](./primitives/overview.md)
  – die kanonische Menge, die durch die Selbstanwendung getestet wird.
- [CVE – Artikulationshygiene](./cve/articulation-hygiene.md) –
  die Disziplin des L6-Registerverbots, die durch die Selbstanwendung
  erfüllt wird.
- [Audit-Protokoll](./audit-protocol.md) – der Audit-Workflow und die
  Korpusberichte.
