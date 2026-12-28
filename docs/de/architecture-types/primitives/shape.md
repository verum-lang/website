---
sidebar_position: 9
title: "Shape — aggregierender Träger"
description: "Der Shape-Record: das Aggregat aller architektonischen Primitive, die ein Cog deklariert. Shapes über @arch_module lesen und schreiben."
slug: "/de/docs/architecture-types/primitives/shape"
locale: "de"
canonicalId: "architecture-types/primitives/shape"
canonicalSha256: "e7692aa3c7b09818"
---

# Shape — aggregierender Träger {#shape-aggregate-carrier}

Ein **Shape** in ATS-V ist der aggregierende Träger — der Record mit 13
Feldern, der *jedes* architektonische Primitiv enthält, das ein Cog
deklariert, verpackt als ein einziger typisierter Wert. Das Shape ist das,
was der architektonische Typprüfer liest, was die Audit-Gates konsumieren
und worüber die Kompositionsalgebra des Projekts schließt.

Wenn Sie nur eine ATS-V-Vertiefung lesen, ist dies diejenige, welche alle
anderen abrundet — sie führt jedes Primitiv zusammen.

## 1. Der Shape-Record {#1-the-shape-record}

Der Träger in der Standardbibliothek ist
`core.architecture.types.ModuleShape`. Der Compiler verwendet
`verum_kernel::arch::Shape`. Beide bewahren die Präsenz von
Capability-Feldern getrennt von den gespeicherten Capability-Listen auf und
führen alle 13 Felder im Gleichschritt:

| Feld | Typ | Was es trägt |
|------|-----|--------------|
| `exposes` | `List<Capability>` | Capabilities, die anderen Komponenten angeboten werden |
| `requires` | `List<Capability>` | Erforderliche Capabilities, geprüft gegen die Rumpf-Nutzungsinferenz |
| `capability_fields` | `CapabilityFieldPresence` | Ob `requires` und `exposes` verfasst wurden, einschließlich leerer Listen |
| `preserves` | `List<BoundaryInvariant>` | Grenzinvarianten, deren Einhaltung das Cog deklariert |
| `consumes` | `List<Text>` | Begrenzte Ressourcenverbrauchseinträge (`<resource>/<positive_int> <unit>`) |
| `at_tier` | `Tier` | Ausführungsplatzierung |
| `foundation` | `Foundation` | Metatheoretisches Profil |
| `stratum` | `MsfsStratum` | Logisches Zulässigkeitsstratum |
| `cve_closure` | `CveClosure` | C-/V-/E-Entladungs-Tripel |
| `lifecycle` | `Lifecycle` | CVE-7-Symbol-Reifestatus |
| `composes_with` | `List<Text>` | Namen ausgehender Kompositions-Peer-Cogs |
| `strict` | `Bool` | Ob Strict-Modus-Parse- und Anti-Pattern-Regeln gelten |
| `declarations` | `Maybe<ShapeDeclarations>` | Optionale CVE-Deklarationen (`purpose`, `substrate`, `anchoring`, `e_sense`, `self_reference`) |

Das achte ATS-V-Primitiv — *Boundary* (`core.architecture.types.Boundary`) —
paart `preserves` auf `ModuleShape` mit den Nachrichtentypen des Cogs
(`messages_in`, `messages_out`), `capability_handoff`, `wire_encoding` und
`physical_layer`.

## 2. Das `CveClosure`-Tripel {#2-the-cveclosure-triple}

`ModuleShape.cve_closure` fasst die CVE-Achsen-Entladungszitate des Cogs
als Record zusammen:

```verum
public type CveClosure is {
    constructive:        Maybe<Text>,
    verifiable_strategy: Maybe<VerifyStrategy>,
    executable:          Maybe<Text>,
};
```

Drei Felder, jedes mit `Maybe` typisiert:

- **`constructive`** — `Maybe.Some(path)` mit dem Funktions- oder
  Konstruktorpfad, der den konstruktiven Zeugen erzeugt; `Maybe.None`,
  sofern nicht vorhanden.
- **`verifiable_strategy`** — `Maybe.Some(strategy)` zur Auswahl einer der
  neun geordneten `VerifyStrategy`-Stufen (`Runtime`, `Static`, `Fast`,
  `Formal`, `Proof`, `Thorough`, `Reliable`, `Certified`, `Synthesize`) aus
  der [Verifikationsleiter](../../verification/gradual-verification.md);
  andernfalls `Maybe.None`.
- **`executable`** — `Maybe.Some(entry_or_command)` mit dem ausführbaren
  Einstiegspunkt oder Build-/Audit-Befehl; andernfalls `Maybe.None`.

Innerhalb von `@arch_module(...)` akzeptiert
`verum_kernel::arch_parse::parse_arch_module` sowohl die Record-Schreibweise
`cve_closure: CveClosure { ... }` als auch die drei flachen Felder
`cve_closure_C`, `cve_closure_V_strategy` und `cve_closure_E`. Die Helfer
`cve_closure_degree(cve) -> Int` (0..=3) und
`cve_closure_is_fully_closed(cve) -> Bool` inspizieren das Tripel direkt.
Das Fehlen irgendeiner Achse im Modus `strict: true` oder bei einem
`Lifecycle.Theorem(...)`-Cog löst
[`AP-010 CveIncomplete`](../anti-patterns/classical.md#ap-010) aus.

## 3. Das `strict`-Flag {#3-the-strict-flag}

`ModuleShape.strict: Bool` steuert die strikte architektonische
Durchsetzung. Standardwert: `false`.

Im Modus `strict: true`:

- **CVE-Closure zur Parse-Zeit:** `parse_arch_module` verlangt alle drei
  CVE-Closure-Felder (`cve_closure_C`, `cve_closure_V_strategy`,
  `cve_closure_E` oder ein vollständiges `cve_closure: CveClosure { ... }`);
  das Auslassen eines Feldes führt zu `ArchParseError.MissingRequired`.
- **Verbotener Übergangsstatus:** `Lifecycle.Interpretation` wird über
  [`AP-035 InterpretationInMatureCorpus`](../anti-patterns/articulation.md#ap-035)
  zurückgewiesen.
- **Verpflichtende CVE-Deklarationen:** Das Auslassen von
  `declarations.purpose` löst
  [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037) aus;
  bei `Lifecycle.Theorem(...)` löst das Auslassen von
  `declarations.substrate`
  [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038) aus.
- **Schweregrad-Hochstufung:** Vier Prüfungen, die im Soft-Modus `Warning`
  ausgeben — `AP-001 CapabilityEscalation`,
  `AP-034 HypothesisWithoutMaturationPlan`,
  `AP-039 AnchoringOverextension` und `AP-040 SelfReferenceWithoutOperator` —
  eskalieren zu `Error`.

`strict: true` ist die empfohlene Einstellung für reife Produktions-Cogs;
Codebasen können sie schrittweise Cog für Cog aktivieren.

## 4. Das Attribut `@arch_module(...)` — vollständige Oberfläche {#4-the-archmodule-attribute-full-surface}

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v3.2"),
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    consumes:      ["randomness/16 bytes"],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

Im Soft-Modus ist jedes Feld optional und fällt auf
`shape_default_for_unannotated()` (Kernel `verum_kernel::arch::Shape::default_for_unannotated()`)
zurück:

| Feld | Standardwert |
|------|--------------|
| `foundation` | `Foundation.ZfcTwoInacc` |
| `stratum` | `MsfsStratum.LFnd` |
| `lifecycle` | `Lifecycle.Plan("unspecified")` |
| `at_tier` | `Tier.MultiTier([Tier.Interp, Tier.Aot])` |
| `exposes` | Ausgelassene Einschränkung (`capability_fields.exposes == false`); gespeicherte Liste `[]` |
| `requires` | Ausgelassene Einschränkung (`capability_fields.requires == false`); gespeicherte Liste `[]` |
| `preserves` | `[]` |
| `consumes` | `[]` |
| `composes_with` | `[]` (keine ausgehenden Kompositions-Peers deklariert) |
| `cve_closure` | alle Felder `Maybe.None` |
| `strict` | `false` |
| `declarations` | `Maybe.None` |

`core.architecture.parse.arch_module_canonical_fields()` fixiert die 13
Basis-Attributfeldnamen (`exposes`, `requires`, `preserves`, `consumes`,
`at_tier`, `foundation`, `stratum`, `lifecycle`, `cve_closure_C`,
`cve_closure_V_strategy`, `cve_closure_E`, `composes_with`, `strict`), und
`parse_arch_module` akzeptiert zusätzlich die Record-Felder `cve_closure`
und `declarations`. Das Wiederholen eines Feldnamens oder das Anbringen
zweier `@arch_module`-Attribute an derselben Modulgrenze schlägt in
`parse_arch_module` mit `ArchParseError.DuplicateDeclaration` fehl
(einem Parserfehler auf Kernel-Seite).

Der Parser hält fest, ob jedes Capability-Feld vorhanden war. Ein
explizites `requires: []` beschränkt erforderliche Capabilities auf die
leere Menge; das Auslassen des Feldes trifft keine derartige Aussage.
`exposes` besitzt ein eigenes Präsenzflag. Der Verum-Träger `ModuleShape`
bewahrt beide Flags in `capability_fields` auf; eine inferierte Liste wird
nicht zu verfasster Absicht.

Ein Cog ohne `@arch_module(...)` besteht Architekturprüfungen leer
(vakuös), und `verum audit --arch-coverage` meldet es als Lücke in der
Annotationsabdeckung.

## 5. Wie das Shape geprüft wird {#5-how-the-shape-is-checked}

Die ATS-V-Phase (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`, die
`verum_kernel::arch_phase::run_arch_phase_one_with` aufruft) verifiziert
das Shape gegen den Cog-Rumpf und die Peer-Registry in fünf Stufen:

1. **Attribut-Parsing.** `parse_arch_module` validiert jeden Feldnamen
   (`UnknownField` mit Schreibhinweis), die Wertform (`InvalidValue`), die
   Variantenschreibweise (`UnknownVariant`), die Eindeutigkeit
   (`DuplicateDeclaration`) und die CVE-Präsenz im Strict-Modus
   (`MissingRequired`).
2. **Rumpf gegen Shape.** Zeilenbasierte transitive Capability-Inferenz
   vergleicht inferierte Rumpf-Capabilities gegen eine explizit verfasste
   `requires`-Einschränkung (`AP-001 CapabilityEscalation`). Ein
   ausgelassenes `requires` bleibt uneingeschränkt; `exposes` beschreibt
   eine angebotene Oberfläche und weitet Rumpf-Berechtigungen niemals aus.
   Nicht aufgelöste Aufrufe bleiben sichtbar, statt geraten zu werden. AT-5
   validiert das `consumes`-Format
   (`<resource>/<positive_int> <unit>` mit `unit ∈ {bytes, ops, ms, ns}`,
   sonst `AP-025 DeclarationDrift`), und Beweisehrlichkeits-Kollektoren
   prüfen `AP-041`..`AP-046`.
3. **Cog-übergreifende Peer- und transitive Prüfungen.** Aufgelöste
   `composes_with`-Peers und die Sitzungs-Shape-Registry speisen `AP-004`
   (Tier-Mischung), `AP-005` / `AP-019` (direkte und transitive
   Foundation-Kompatibilität), `AP-009` / `AP-024` (direkte und
   transitive Lifecycle-Ordnung), `AP-026` (fremde Foundation-Konstrukte im
   Rumpf in `phase_ats_v`) sowie `AP-033` (zurückgezogene Zitate). Die
   Zykluserkennung (`AP-003`) läuft in `verum audit --arch-corpus` über
   aufgelöste `mount`-Kanten (noch nicht in `phase_ats_v` verdrahtet).
4. **CVE-Closure & Artikulationshygiene.** `AP-010` prüft die
   Vollständigkeit der CVE-Closure (bedingungslos für `Lifecycle.Theorem`
   und für alle Cogs mit `strict: true`); in `phase_ats_v` laufen
   `AP-034` (löst derzeit bei jedem `Lifecycle.Hypothesis` aus, da
   `@plan` unverdrahtet ist), `AP-035` (`strict: true`), `AP-037`
   (`Purpose`) und `AP-038` (`CognitiveSubstrate`) direkt, während
   `AP-036` (`observer_role_register_mismatches`), `AP-039` (Nicht-CHL-Foundations)
   und `AP-040` (`self_module_path`) in `verum_kernel::arch_anti_pattern`
   liegen und von `phase_ats_v` noch nicht befüllt werden.
5. **Stratum & Beweisehrlichkeit.** `AP-011` weist `MsfsStratum.LAbs`
   zurück, und `AP-041`..`AP-046` weisen vakuöse Verträge, stille Admits,
   bloße `Bool`-Zeugen, fehlende Nicht-Vakuösitätszeugen, unzertifizierte
   Axiome und fehlende Negativkontrollen zurück.

Jeder Verstoß trägt einen stabilen `ATS-V-AP-NNN`-RFC-Code, eine
menschenlesbare Meldung und einen Korrekturvorschlag.

## 6. Die Shapes eines Projekts auslesen {#6-reading-a-project-s-shapes}

Vier CLI-Oberflächen inspizieren Shapes über einzelne Dateien und ganze
Korpora hinweg:

- **`verum arch query --at FILE [--json]`** — gibt inferierte
  Capability-Zeilen, den verfassten `requires`-Pin, `exposes`,
  Eskalationen, tote Rechte (`dead_rights`) und nicht aufgelöste lokale
  Aufrufe aus.
- **`verum arch check FILE [--strict] [--format json]`** — führt die
  ATS-V-Phase auf einer `.vr`-Datei aus.
- **`verum audit --arch-coverage`** — meldet die
  `@arch_module(...)`-Annotationsdichte über `.vr`-Dateien hinweg in
  `target/audit-reports/arch-coverage.json`.
- **`verum audit --arch-corpus [--format json]`** — durchläuft jedes
  annotierte Cog, führt die Cog-übergreifende Analyse aus und schreibt
  `target/audit-reports/arch-corpus.json`:

```text
$ verum audit --arch-corpus

ATS-V whole-corpus cross-cog architectural analysis
─────────────────────────────────────────────────────
  N annotated cogs walked; 0 cross-cog violations.

  Cog                                       Foundation      Stratum   Mounts   Violations
  ────────────────────────────────────────  ──────────────  ────────  ───────  ──────────
  payment.settlement                        zfc_two_inacc   l_fnd     3        0
  payment.fraud                             zfc_two_inacc   l_fnd     1        0
  ...

✓ ATS-V whole-corpus analysis: 0 anti-pattern violations across N cogs.

Report: target/audit-reports/arch-corpus.json
```

## 7. Programmatischer Zugriff {#7-programmatic-access}

Beide Seiten exponieren abgeglichene Zugriffsfunktionen (fixiert durch den
[seitenübergreifenden Pin](../cross-side-pin.md)):

**Kernel-Seite (`verum_kernel::arch::Shape`):**

- `Shape::default_for_unannotated()` — konstruiert das nicht annotierte
  Basis-Shape.
- `shape.required_capability_constraint() -> Maybe<&[Capability]>` —
  `Some(&[])`, wenn `requires: []` explizit verfasst wurde; `None`, wenn
  ausgelassen.
- `shape.exposed_capability_constraint() -> Maybe<&[Capability]>` —
  verfasste `exposes`-Einschränkung (gewährt niemals Rumpf-Nutzung).
- `shape.lifecycle.meta()`, `.cve_glyph()`, `.tag()`, `.rank()`,
  `.is_mature_corpus_forbidden()` — Lifecycle-Projektionen.

**Verum-Seite (`core.architecture.types`):**

- `shape_default_for_unannotated() -> ModuleShape`
- `lifecycle_tag`, `lifecycle_cve_glyph`, `lifecycle_rank`,
  `lifecycle_is_mature_corpus_forbidden`
- `cve_closure_degree`, `cve_closure_is_fully_closed`
- `capability_tag`, `foundation_tag`, `stratum_tag`, `tier_tag`

Tooling, das Auditberichte konsumiert, sollte diese Zugriffsfunktionen
verwenden, statt Tag-Strings oder Ränge neu abzuleiten.

## 8. Shape-Löschung und AOT-Manifest-Inspektion {#8-shape-erasure-and-aot-manifest-inspection}

`ModuleShape` wird statisch zur Kompilierzeit geprüft — es gibt **keine
Laufzeitrepräsentation pro Aufruf** und null Laufzeit-Dispatch-Overhead bei
Funktionsaufrufen.

Für Lieferketten-Audits ohne Quelldateien bettet der AOT-Codegenerator
(`verum_codegen`) ein schreibgeschütztes JSON-Manifest
`VERUM_SHAPE_MANIFEST_v1` (`schema_version`, `tool_version`, fixierte
Module und inferierte Capability-Oberfläche) in einen dedizierten Abschnitt
kompilierter AOT-Binaries ein. Inspizieren Sie jedes kompilierte AOT-Binary
direkt über:

```bash
verum inspect ./target/release/my_app
verum inspect ./target/release/my_app --json
```

Damit können Auditoren prüfen, was ein kompiliertes Artefakt deklariert hat
und welche Capabilities daraus inferiert wurden, ohne die ursprünglichen
`.vr`-Quellen zu benötigen — bei null Ausführungs-Overhead pro Aufruf.

## 9. Querverweise {#9-cross-references}

- [Capability](./capability.md) · [Boundary](./boundary.md) ·
  [Composition](./composition.md) · [Lifecycle](./lifecycle.md) ·
  [Foundation](./foundation.md) · [Tier](./tier.md) ·
  [Stratum](./stratum.md) — die sieben typisierten Primitive, die Shape
  aggregiert.
- [CVE-Primitive](./cve.md) — `ShapeDeclarations` und `CveClosure`.
- [Corpus-Primitive](./corpus.md) — Cog-übergreifende Invarianten über
  Shapes.
- [CVE-Überblick](../cve/overview.md) — der zugrundeliegende Rahmen des
  `CveClosure`-Tripels.
- [Anti-Pattern-Überblick](../anti-patterns/overview.md) — die 46 Muster
  (`AP-001`..`AP-046`), die Shapes konsumieren.
- [Audit-Protokoll](../audit-protocol.md) — der Gate-Runner.
- [Drei orthogonale Achsen](../orthogonality.md) — Capability vs.
  Eigenschaft vs. Kontext.
