---
sidebar_position: 1
title: "Architecture-as-Types (ATS-V)"
description: "Verums Architektonisches Typsystem — Architektur selbst als typisiertes, vom Compiler geprüftes Artefakt. Acht Primitive, sechsundvierzig Anti-Patterns, Zwei-Zielgruppen-Oberfläche."
slug: "/de/docs/architecture-types"
locale: "de"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Architecture-as-Types (ATS-V) {#architecture-as-types-ats-v}

Das **Architektonische Typsystem für Verum (ATS-V)** ist das Framework,
das architektonische Absicht — *wer was über welche Grenze hinweg und
unter welcher Disziplin tun darf* — aus bloßer Prosa in das Typsystem
hebt. Ein Diagramm ist eine Momentaufnahme in der Zeit; ein ATS-V-`Shape`
ist eine vom Compiler geprüfte Verpflichtung, die mit dem Code mitwandert.

Diese Seite bildet den konzeptionellen Einstiegspunkt. Sie führt die
acht Primitive, ihre Kompositionsdisziplin, den kanonischen
46-Muster-Anti-Pattern-Katalog sowie die Zwei-Zielgruppen-Oberfläche
(Entwickler-Ergonomie plus Auditoren-Rigorosität) ein, die ATS-V
bereitstellt.

## Schnellstart {#quick-start}

Annotieren Sie ein Modul mit `@arch_module(...)` und inspizieren und prüfen Sie anschließend seine architektonische Form über die CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # inferierte Capabilities vs. @arch_module-Pin
verum arch check src/config_loader.vr              # Anti-Pattern-Katalog gegen @arch_module ausführen
verum arch explain [COG]                           # menschenlesbare Shape-Zusammenfassung (derzeit Default-Shape-Stub)
verum arch catalog                                 # kanonische ATS-V-AP-NNN-Codes auflisten
```

## 1. Das Drift-Problem {#1-the-drift-problem}

Jedes langlebige System trägt zwei Architektur-Artefakte in sich:

- Eine **Landkarte** — Diagramme (C4 / UML / ArchiMate), Prosa-READMEs,
  Whiteboard-Skizzen.
- Ein **Territorium** — der laufende Code: Funktionssignaturen,
  Modulgrenzen, Laufzeit-Capabilities, ausgelieferte Binaries.

Beide driften auseinander, sobald das Team ausliefert. Landkarten hinken
Refactorings hinterher; Refactorings verletzen Invarianten, welche die
Landkarten festgeschrieben hatten; die Codebasis wird zur einzigen
maßgeblichen Quelle, doch die Codebasis erzählt nicht, *warum* sie so
geformt ist, wie sie ist. Gutachter müssen die Absicht aus `grep`,
`blame` und mündlicher Überlieferung rekonstruieren.

ATS-V beseitigt diese Drift, indem es **die Landkarte in das Territorium
einklappen lässt**. Architektonische Absicht wird in derselben
Oberflächensyntax ausgedrückt wie gewöhnliche Typen — Varianten, Records,
Protokolle, Attribute — und wird von demselben Compiler geprüft, der auch
`Int + Int : Int` prüft. Es gibt genau eine Quelle der Wahrheit, und das
ist der Code.

## 2. Die acht Architekturprimitive {#2-the-eight-architectural-primitives}

Jede ATS-V-Annotation wird aus acht Kern-Primitiven pro Cog (gepaart mit
der CVE-Attestierungs- und Korpus-Oberfläche) aufgebaut, von denen jedes
über bestehende Verum-Syntax ausgedrückt wird. Keines von ihnen führt eine
neue Grammatikproduktion ein: Varianten, Records, Attribute und Protokolle,
die bereits in der Sprache vorhanden sind, tragen die gesamte Last.

| Primitiv | Träger | Frage, die es beantwortet |
|----------|--------|---------------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (Variante) | Was darf dieses Cog *tun*? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (Record) | Was überschreitet den Rand des Cogs, und unter welcher Disziplin? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | Welche anderen Cogs dürfen legal mit diesem komponiert werden? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (Variante) | Auf welcher Reifestufe befindet sich dieses Artefakt? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (Variante) | Welches metatheoretische Profil bewohnt der Beweiskorpus? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (Variante) | Wo wird dieser Code ausgeführt? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (Variante) | Welches logische Zulässigkeits-Stratum (konstruktiv → klassisch → +Reflexion → absolut) belegt er? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (Kernel-`Shape`) | Der aggregierte Träger — ein `Shape` *ist* ein typisierter architektonischer Fingerabdruck. |

Ein Cog (die Übersetzungseinheit) deklariert sein `Shape` über das
Attribut `@arch_module(...)` auf seiner Anweisung `module …;`.

### Minimalform {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

Der Compiler liest dies als Verpflichtung. Jede verfasste Aussage — *ich
benötige diese Capabilities, ich exponiere jene für die Komposition, ich
bewahre diese Grenzinvarianten, ich laufe auf diesem Tier, mein
Beweiskorpus ruht auf dieser Foundation* — wird gegen den tatsächlichen
Codekörper und gegen den umgebenden Graph der Cogs geprüft.

### Produktionsreife Strict-Form {#production-grade-strict-form}

Produktions-Cogs im Strict-Modus liefern neben den
[CVE-Primitiven](./primitives/cve.md) unter `declarations:` den
vollständigen CVE-Abschluss und verwenden kanonische
`Capability.<Variant>(...)`-Konstruktoren in `@arch_module(...)`-Attributen:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Überblick über die wichtigsten Felder** (siehe [primitives/overview](./primitives/overview.md)
für Vertiefungen):

| Feld | Typ | Wo nachlesen |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | Pro-Cog-Primitive | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | Capability-Listen + Grenzinvarianten | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | Kanten des Kompositionsgraphen | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | CVE-Attestierungsoberfläche | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (oder Record `cve_closure`) | Nachweis-Zitierungen pro Achse (im Strict-Modus erforderlich) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | Ob das Cog vollständige CVE-Closure- und CVE-AH-Präsenz erzwingt | [audit-protocol](./audit-protocol.md) |

## 3. Architektonische Typprüfung — was der Compiler tut {#3-architectural-type-checking-what-the-compiler-does}

Ein gewöhnlicher Typprüfer fragt: *Hat der Wert, der in diesen Slot
fließt, den richtigen Typ?* Der architektonische Typprüfer stellt dieselbe
Frage eine Ebene höher: *Hat das Cog, das in diesen Kompositions-Slot
fließt, das richtige Shape, und bleibt der Rumpf des Cogs innerhalb
seiner deklarierten Capability-Beschränkung?*

Die Prüfung ist strukturell, nicht nominal:

- **Rumpf vs. `requires`** — die zeilenbasierte transitive
  Capability-Inferenz extrahiert Capabilities, die durch erkannte Aufrufe
  im Rumpf des Cogs ausgeübt werden, und prüft sie gegen eine explizit
  verfasste `requires`-Liste (`AP-001 CapabilityEscalation`). Das
  Auslassen von `requires` erlegt keine Beschränkung auf; `requires: []`
  fixiert den Rumpf auf null erforderliche Capabilities.
- **Komposition (`B.requires ⊆ A.exposes`)** — wenn `Shape.exposes` von
  Cog A den Eintrag `Capability.Read(ResourceTag.Database("ledger"))`
  enthält und `Shape.requires` von Cog B ihn aufführt, lässt die
  strukturelle Kompositionsprüfung die Übergabe zu; andernfalls weist die
  Komposition sie mit einem stabilen RFC-Code (`AP-018 MissingHandoff`,
  `AP-005 FoundationDrift`, …) unter namentlicher Nennung beider Cogs
  zurück.

Inspizieren Sie inferierte gegenüber fixierten Oberflächen direkt mit
`verum arch query --at FILE [--json]` oder prüfen Sie eine Datei mit
`verum arch check FILE [--strict]` (siehe
[ATS-V-2 Inference-First-Architektur](./ats-v2-direction.md)).

Architektonische Diagnosen erscheinen über dieselbe Diagnoseinfrastruktur
wie gewöhnliche Typfehler — dieselben Span-Markierungen, dieselbe
LSP-Integration, derselbe `verum check`-Workflow. Architektur ist kein
separater Prüfschritt mehr; sie ist Teil des Compilers.

Die ATS-V-Phase (`phase_ats_v`) läuft auf **jedem Pfad, der ein Modul
parst** — `verum check`, `verum build`, `verum run`, im Einzeldatei- oder
Projektmodus — sobald die Deklarationen des Moduls vorliegen. Ein
fehlerhaftes `@arch_module(...)` ist selbst ein Kompilierfehler, niemals
Schweigen: ein unbekanntes Feld (`UnknownField`, samt Schreibvorschlag),
ein unbekannter Enum-Wert (`UnknownVariant` — z. B. ein Stratum außerhalb
von `{LFnd, LCls, LClsTop, LAbs}`) oder ein fehlendes Pflichtargument
benennen jeweils exakt das, was der Parser nicht annehmen konnte. Ein
Modul ganz ohne `@arch_module(...)` passiert leer (vakuös) — die
Annotation ist Opt-in, die Beurteilung dessen, was annotiert wurde,
hingegen nicht.

## 4. Der Katalog der sechsundvierzig Anti-Patterns {#4-the-forty-six-anti-pattern-catalog}

Die obige Prüfung bildet das Fundament; darauf schichtet ATS-V einen
kanonischen Katalog von **sechsundvierzig** architektonischen Defekten,
von denen jeder als Prädikat in `verum_kernel::arch_anti_pattern`
registriert und in `core.architecture.anti_patterns` gespiegelt ist. Der
Katalog gliedert sich in fünf Bänder:

- **Capability-/Kompositionskern (`AP-001` .. `AP-010`)** —
  Capability-Eskalation, Capability-Leak, Abhängigkeitszyklus,
  Tier-Vermischung, Foundation-Drift, Register-Vermischung,
  Transaktions-/Ressourcen-Überspannung, Lifecycle-Regression,
  Vollständigkeit der CVE-Closure. Siehe
  [Klassische Anti-Patterns](./anti-patterns/classical.md).

- **Grenz-/Lifecycle-/Capability-Ontologie (`AP-011` .. `AP-026`)** —
  Stratum-Zulässigkeit, Grenzinvarianten, ungebundene Nachrichtentypen,
  unauthentifizierte Netzwerkgrenzen, `@deterministic`-Disziplin,
  lineare / relevante Capability-Ausprägungen, fehlende Übergaben,
  Foundation-Herabstufungen, Persistenz- und Zeitgrenzen-Verträge,
  Capability-Laundering, transitiver Lifecycle, Drift zwischen Deklaration
  und Rumpf, Ausrichtung von Foundation und Inhalt. Siehe
  [Anti-Patterns der Grenz-/Lifecycle-/Capability-Ontologie](./anti-patterns/articulation.md).

- **Modal-temporal (`AP-027` .. `AP-032`)** — zeitliche Inkonsistenz,
  kontrafaktische Fragilität, verfehlte Adjunktion, Verletzung einer
  universellen Eigenschaft, Phantom-Evolution, Yoneda-inäquivalentes
  Refactoring. Siehe
  [Modal-temporale Anti-Patterns](./anti-patterns/mtac.md) und den
  [MTAC-Primitivsatz](./mtac.md).

- **CVE-Artikulationshygiene (`AP-033` .. `AP-040`)** — operationalisiert
  die tragenden Konzepte der [CVE-Architektur](./cve/overview.md):
  Verwendung zurückgezogener Zitierungen, Hypothese ohne Reifungsplan,
  Interpretation in reifem Korpus, Beobachter-Impersonation, grenzenloses
  Audit, implizites Substrat, Überdehnung der Verankerung,
  Selbstreferenz ohne Operator + Fixpunkt. Siehe
  [CVE-Artikulationshygiene-Band](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Beweisehrlichkeit & Anti-Reward-Hacking (`AP-041` .. `AP-046`)** —
  vakuöse Verträge (`ensures true`, `requires == ensures`, unerfüllbare
  Prämissen), stille `admit`/`sorry`-Lecks, bloße `Bool`-Zeugenfelder,
  fehlende Nicht-Vakuuitätszeugen, unzertifizierte Builtins oder Axiome
  sowie fehlende semantische Negativkontrollen. Siehe
  [Band für Beweisehrlichkeit](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Jedes Anti-Pattern veröffentlicht:

1. **Einen stabilen RFC-Code** (`ATS-V-AP-NNN`) — der Code ändert sich
   niemals, selbst wenn der erklärende Prosatext überarbeitet wird.
2. **Ein Prüf-Prädikat** — die formale Bedingung, unter der das
   Muster auslöst.
3. **Eine ausführbare Sonde** — das kleinste synthetische Gegenbeispiel
   aus `Shape` + `DiagnosticContext`, gepaart mit der sauberen Basislinie
   in `verum_kernel::arch_probe`.
4. **Ein Behebungsrezept** — die konkrete Code-Transformation, die den
   Defekt auflöst.

Der vollständige Katalog ist über `verum audit --arch-discharges` und
`verum arch catalog` aufzählbar und damit Teil der externen Schnittstelle
des Korpus, keine interne Angelegenheit des Compilers.

## 5. Die CVE-Ausrichtung — Konstruktiv / Verifizierbar / Ausführbar {#5-the-cve-alignment-constructive-verifiable-executable}

ATS-Vs Primitiv `Lifecycle` trägt die **kanonische siebensymbolige
CVE-Taxonomie**:

| Glyphe | Variante | Konstruktiv | Verifizierbar | Ausführbar |
|--------|----------|-------------|---------------|------------|
| `[T]` | `Theorem(since)` | ja | ja | ja |
| `[D]` | `Definition` | ja | trivial | ja |
| `[C]` | `Conditional(conds)` | bedingt | bedingt | bedingt |
| `[P]` | `Postulate(citation)` | ja | extern | ja |
| `[H]` | `Hypothesis(confidence)` | teilweise | abwesend | abwesend |
| `[I]` | `Interpretation(reason)` | abwesend | abwesend | abwesend |
| `[✗]` | `Retracted(reason, repl)` | k. A. (zurückgezogen) | — | — |

CVE ist der *universelle Korrektheitsrahmen*, den Verum auf jede
Aussage anwendet, nicht nur auf Architektur. Ein Funktionsrumpf ist
CVE-typisiert: *Trägt er einen Konstruktor (C), lässt er eine Prüfung zu
(V), reduziert er auf ausführbaren Code (E)?* Eine Theoremaussage ist
CVE-typisiert. Ein architektonisches Shape ist CVE-typisiert. Die sieben
Symbole bilden die querschneidende Taxonomie, mit der der Auditor nach
Glyphen genau aufzählen kann, welche Slots reif sind (`[T]`/`[D]`) und
welche noch einen Nachweis schulden (`[H]`/`[I]`).

Das vollständige CVE-Framework — drei Achsen, sieben Konfigurationen,
sieben Schichten L0..L6 — ist dokumentiert in:

- [CVE — Drei Achsen](./cve/three-axes.md) — Konstruktiv, Verifizierbar,
  Ausführbar als orthogonale Dimensionen.
- [CVE — Sieben Konfigurationen](./cve/seven-configurations.md) — die
  Wahrheitstabelle über die drei Achsen und die Bedeutung jeder Zelle.
- [CVE — Sieben Symbole](./cve/seven-symbols.md) — die kanonische
  Glyphentaxonomie in `Lifecycle`, Auditberichten und der
  Zwei-Zielgruppen-Oberfläche.
- [CVE — Sieben Schichten](./cve/seven-layers.md) — von L0 (Objekt) bis
  L6 (anti-philosophisch) und warum ATS-Vs interne Unterschichten L0..L7
  ausschließlich CVE-L4 bewohnen.
- [Artikulationshygiene](./cve/articulation-hygiene.md) — die
  Registerverbots-Disziplin von CVE-L6.

## 6. Drei orthogonale Achsen — Capability, Property, Context {#6-three-orthogonal-axes-capability-property-context}

Verum trägt drei unabhängige Dimensionen, die im Alltag häufig
verwechselt werden. ATS-V macht diese Orthogonalität explizit und
prüfbar.

| Achse | Träger | Phase | Kosten | Was sie verfolgt |
|-------|--------|-------|--------|------------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, `Capability`-Enum | architektonisch zur Kompilierzeit | 0 ns | Was das Cog tun *darf* |
| **Property** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | zur Kompilierzeit auf Funktionstypen | 0 ns | Was der *Rumpf* der Funktion tatsächlich tut |
| **Context** | `using [Database, Logger, Clock]` | Laufzeit-DI | ~5–30 ns Lookup | Welche Provider die Funktion *jetzt* benötigt |

Die drei Achsen lassen sich frei kombinieren. Eine Funktion kann
gleichzeitig:

- Zu einem Cog gehören, das durch
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  beschränkt ist (es *darf* architektonisch ausgehende TCP-Verbindungen
  öffnen).
- Die Berechnungseigenschaften `{Async, Fallible, IO}` tragen (ihr Rumpf
  führt tatsächlich asynchrone I/O aus, die fehlschlagen kann).
- Den Laufzeitkontext `using [Logger, MetricsSink]` anfordern (der
  Aufrufer muss diese Abhängigkeiten per `provide` bereitstellen).

Jeder Fehler gehört zu seiner eigenen Schicht:

- Ein Rumpf, der eine erkannte Capability außerhalb der verfassten
  `requires`-Liste seines Cogs ausübt, löst
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001) aus.
- Eine `pure fn`, die eine `{IO}`- oder `{Mutates}`-Operation aufruft,
  scheitert an der Berechnungseigenschafts-Prüfung (`E503`).
- Ein Aufrufort, der eine `using [...]`-Funktion ohne umschließendes
  `provide` aufruft, scheitert an der Kontextprüfung (`E600`).

Für die vollständige Diskussion siehe
[Drei orthogonale Achsen](./orthogonality.md).

## 7. Die Zwei-Zielgruppen-Oberfläche {#7-the-dual-audience-surface}

ATS-V hat zwei gleichzeitige Zielgruppen, und jedes von ihm erzeugte
Artefakt wird für beide aufbereitet:

**Entwickleroberfläche** — knapp, ergonomisch, optional.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

Die Annotation lässt sich in Sekunden erfassen. Der Compiler gibt null
Diagnosen aus, wenn der Rumpf übereinstimmt; der Entwickler wird nicht
gebeten, Informationen zu wiederholen, die sich bereits aus dem Code
inferieren lassen.

**Auditorenoberfläche** — erschöpfend, maschinenlesbar, verpflichtend.

```bash
$ verum arch query --at src/checkout.vr --json # inferierte vs. fixierte Capability-Zeilen
$ verum audit --arch-discharges                # 46 Anti-Patterns + architektonische Kernel-Intrinsics
$ verum audit --counterfactual                 # Was ändert sich, wenn wir eine Entscheidung tauschen?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # 3-Slot-Prüfung: Substitution + NbE + kernel_v0-Richtlinien-Wrapper
$ verum audit --reflection-tower               # strukturelle Reflexionsdiagnosen (structural_only; kein Theorem-Replay)
$ verum audit --bundle                         # Aktuelle Gate-Ausführungsdiagnosen; keine aggregierte Beweisaussage
```

Der Auditor sieht stabile RFC-Codes, Zitierungen, transitive
Beweisgraph-Abhängigkeiten und Inventare von Framework-Axiomen — nichts
davon musste der Entwickler manuell pflegen. Dieselbe Quelle erzeugt
beide Sichten.

Die detaillierte Struktur findet sich unter
[Zwei-Zielgruppen-Oberfläche](./dual-audience.md); die Audit-Gates
sind im [Audit-Protokoll](./audit-protocol.md) katalogisiert.

## 8. Über statische Prüfungen hinaus — modales & kontrafaktisches Schließen {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V ist nicht bloß ein Prüfer statischer Shapes. Es bringt drei
Schlussfolgerungs-Engines mit, die über dem Architekturgraphen arbeiten:

- **[Modal-Temporaler Architekturkalkül (MTAC)](./mtac.md)** —
  Primitive, um darüber zu sprechen, *wann* eine Architekturentscheidung
  getroffen wurde (`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`),
  *wer* sie beobachtet und *unter welcher Modalität* sie gilt. Sechs
  Operatoren der Modalen Architekturlogik (`Necessity` □, `Possibility` ◇,
  `Eventually` ◇F, `Always` □G, `Until` U, `CounterfactualImpl` ⇨)
  komponieren mit fünf kanonischen Yoneda-Beobachtern (`EndUser`,
  `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).

- **[Engine für kontrafaktisches Schließen](./counterfactual.md)** — ein
  nicht-destruktiver Evaluator, der *Was-wäre-wenn?*-Fragen über dem
  Architekturgraphen beantwortet. Eine Entscheidung tauschen, eine
  `Foundation` ändern oder eine Capability-Menge abwandeln — die Engine
  meldet, welche Invarianten unter beiden Szenarien gelten (`HoldsBoth` —
  stabil), nur in der Basis (`HoldsBaseOnly` — Regression), nur in der
  Alternative (`HoldsAltOnly` — Verbesserung) oder in keinem
  (`HoldsNeither` — instabil). Ein kontrafaktischer Bericht ist ein
  erstklassiges Artefakt; er besitzt eine schemaversionierte JSON-Form
  und eignet sich zur Langzeitarchivierung in Audit-Chroniken.

- **[Adjunktions-Analysator](./adjunctions.md)** — erkennt vier
  kanonische Adjunktionen im Entwurfsgraphen (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, plus `CustomAdjunction`). Jede Instanz wird von
  einem Erhaltungs-/Gewinn-Manifest begleitet, das beschreibt, welche
  Invarianten über den Schritt hinweg bewahrt bleiben und welche
  Verpflichtungen hinzugewonnen werden.

## 9. Selbstanwendung — ATS-V typisiert sich selbst {#9-self-application-ats-v-types-itself}

Gemäß der Disziplin *keiner fremden Konzepte* (*no-foreign-concepts*)
ist ATS-V selbst ein Verum-Cog: `core.architecture.types` deklariert
seine eigene `@arch_module(...)`-Annotation. Die Typdefinitionen für
`Capability`, `Boundary`, `Lifecycle`, `ModuleShape` usw. liegen in
`.vr`-Dateien, die genau derselbe Typprüfer validiert. Es gibt keine
privilegierte Hintertür. Wenn das ATS-V-Typsystem ein Shape zurückweist,
gilt das auch für Shapes seiner eigenen Implementierung.

Dies ist mehr als Ästhetik. Selbstanwendung ist der *Test* dafür, dass
ATS-Vs Primitive ausreichen. Ein Primitiv, das ATS-V selbst benötigt,
aber nicht in seiner eigenen Oberfläche ausdrücken kann, ist
konstruktionsbedingt ein Primitiv, das nicht in die kanonische Menge
gehört.

Für die formale Selbstattestierung siehe
[Selbstanwendung](./self-application.md).

## 10. Was dieser Abschnitt enthält {#10-what-this-section-contains}

Diese Kategorie fächert sich von dieser Übersicht in die folgenden
eigenständigen Dokumente auf. Jedes Dokument ist in sich geschlossen —
Sie können bei jedem beliebigen Dokument beginnen und internen
Querverweisen zu den anderen folgen.

```text
architecture-types/
├── index.md                         (diese Seite)
│
├── primitives/
│   ├── overview.md                  · die Primitive im Überblick
│   ├── capability.md                · erstklassige Möglichkeit
│   ├── boundary.md                  · typisierte Cog-übergreifende Verkehrsdisziplin
│   ├── composition.md               · Cog-Kompositionsalgebra
│   ├── lifecycle.md                 · siebensymbolige CVE-Taxonomie
│   ├── foundation.md                · metatheoretisches Profil
│   ├── tier.md                      · Ausführungsplatzierung
│   ├── stratum.md                   · logisches Zulässigkeits-Stratum
│   ├── shape.md                     · aggregierter Träger
│   ├── cve.md                       · CVE-Attestierungsdeklarationen
│   └── corpus.md                    · Cog-übergreifende Korpus-Invarianten
│
├── cve/
│   ├── overview.md                  · der universelle Korrektheitsrahmen
│   ├── three-axes.md                · C-/V-/E-Dimensionen
│   ├── seven-configurations.md      · Wahrheitstabellen-Semantik
│   ├── seven-symbols.md             · kanonische Glyphentaxonomie
│   ├── seven-layers.md              · L0 .. L6 Schichtung
│   ├── articulation-hygiene.md      · CVE-L6-Selbstanwendungsdisziplin
│   └── architectural-revisions.md   · L4-Revisionschronik
│
├── anti-patterns/
│   ├── overview.md                  · der 46-Muster-Katalog + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · vollständiger Musterindex AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — drei Achsen
├── mtac.md                          · modal-temporaler Architekturkalkül
├── counterfactual.md                · Engine für kontrafaktisches Schließen
├── adjunctions.md                   · kanonische architektonische Adjunktionen
├── audit-protocol.md                · der Korpus-Audit-Workflow
├── dual-audience.md                 · Entwickleroberfläche vs. Auditorenoberfläche
├── self-application.md              · ATS-V durch ATS-V annotiert
├── operationalisation.md            · reine Datenhelfer & Soundness-Pins
├── ats-v2-direction.md              · Inference-First-Architektur & verum arch query
├── red-team.md                      · adversariale Bedrohungsmodellierung — Angriffsvektoren und Schließungen
└── cross-side-pin.md                · Kernel ↔ Verum Ausrichtungsdisziplin
```

Die Verum-seitige Bibliothek `core/architecture/` umfasst elf von
`mod.vr` re-exportierte Untermoduldateien, welche die operationale
ATS-V-Schicht bereitstellen: `types.vr`, `capability_ontology.vr`,
`anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`,
`yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr` und `parse.vr`.
Jede liefert ihre Typen, Hilfsfunktionen und `@kernel_discharge(...)`-Axiombrücken
zum Kernel-seitigen Gegenstück in `crates/verum_kernel/src/arch*.rs`.
Siehe [Operationalisierung](./operationalisation.md) für den
vollständigen Katalog und [Seitenübergreifender Pin](./cross-side-pin.md)
für die Ausrichtungsgarantie, die beide Seiten im Gleichschritt hält.

Wer neu in der architektonischen Typisierung ist, sollte dem Pfad
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**
folgen. Wer einen Hintergrund im Verification-Engineering mitbringt,
bevorzugt möglicherweise **[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Wo ATS-V im Gesamtbild von Verum steht {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V ist eine von drei sich überschneidenden Typsystem-Dimensionen in
Verum:

- Das **Wert-Typsystem** — Hindley-Milner mit Verfeinerungen, abhängigen
  Typen, Linearität und Row-Polymorphie. Dokumentiert unter
  [Sprache → Typen](/de/docs/language/types).
- Die **Verifikationsleiter** — geordnete semantische Strategien von
  `runtime` bis `certified` und `synthesize` (mit neun geordneten
  `VerifyStrategy`-Stufen in `core.architecture.types` und dreizehn
  `@verify(...)`-Grammatik-Schlüsselwörtern). Dokumentiert unter
  [Verifikation](/de/docs/category/verification).
- Das **architektonische Typsystem** — was *diese* Kategorie abdeckt.

Alle drei Dimensionen teilen sich denselben Compiler, dieselbe
Diagnoseinfrastruktur und dieselbe vertrauenswürdige Grenze. Ein Fehler
in der Verifikationsmaschinerie kann ATS-V nicht inkorrekt machen; ein
Fehler im architektonischen Prüfer kann keine falschen Theoreme in den
Beweiskorpus einschleusen. Die Orthogonalität ist strukturell, nicht
bloß stilistisch.

Für die übergeordnete Vision, die alle drei verbindet, siehe
[Philosophie → Prinzipien](/de/docs/foundations/principles).
