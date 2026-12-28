---
sidebar_position: 1
title: "Die acht Architekturprimitive"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape — die acht Verum-nativen Primitive, aus denen ATS-V aufgebaut ist."
slug: "/de/docs/architecture-types/primitives"
locale: "de"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Die architektonischen Primitive {#the-architectural-primitives}

Das Architectural Type System for Verum (ATS-V) importiert keine fremden
Konzepte. Jede architektonische Aussage — Capability, Boundary, Lifecycle,
Kompositionsdisziplin — wird in *bestehender Verum-Syntax* ausgedrückt:
Varianten, Records, Attribute, Protokolle. Die unten aufgeführten Primitive
bilden das kanonische Vokabular.

Die ersten acht (Cog-bezogene Primitive) beschreiben die architektonische
Absicht eines einzelnen Cogs. Das neunte (CVE) bestimmt, wie ein Cog seine
eigene Entladung nach Constructive / Verifiable / Executable bezeugt. Das
zehnte (Corpus) deckt Cog-übergreifende Eigenschaften ab, die kein
einzelnes Cog für sich allein bezeugen kann.

Diese Seite ist ein Rundgang. Jedes Primitiv verfügt über ein eigenes
Vertiefungsdokument, das aus der Tabelle verlinkt ist; Leserinnen und Leser,
die neu bei ATS-V sind, sollten diese Seite der Reihe nach lesen und
anschließend den Vertiefungen in der Reihenfolge folgen, in der sie in der
eigenen Arbeit auftreten.

## 1. Die Primitive im Überblick {#1-the-primitives-at-a-glance}

### Cog-bezogene Primitive {#per-cog-primitives}

| # | Primitiv | Verum-Oberfläche | Frage, die es beantwortet | Vertiefung |
|---|----------|------------------|---------------------------|------------|
| 1 | **Capability** | `type Capability is …` (Variante) | Was darf dieses Cog *tun*? | [Details](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (Record) | Was überquert die Grenze des Cogs, und wie? | [Details](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Mit welchen Peer-Cogs komponiert dieses Cog? | [Details](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (Variante) | Auf welcher CVE-Stufe befindet sich dieses Artefakt? | [Details](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (Variante) | Welches metatheoretische Profil trägt das Beweiskorpus? | [Details](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (Variante) | Wo wird dieser Code ausgeführt? | [Details](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (Variante) | Welches logische Zulässigkeitsstratum belegt es? | [Details](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (Kernel `Shape`) | Der aggregierende Träger — eine `ModuleShape` *ist* der architektonische Fingerabdruck. | [Details](./shape.md) |

### Entladungs-Bezeugungsprimitiv {#discharge-attestation-primitive}

| # | Primitiv | Verum-Oberfläche | Frage, die es beantwortet | Vertiefung |
|---|----------|------------------|---------------------------|------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Wie bezeugt das Cog seine Constructive-/Verifiable-/Executable-Entladung? | [Details](./cve.md) |

### Cog-übergreifendes Primitiv {#cross-cog-primitive}

| # | Primitiv | Verum-Oberfläche | Frage, die es beantwortet | Vertiefung |
|---|----------|------------------|---------------------------|------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Wie sieht der *gesamte Graph aus Cogs* im Zusammenspiel aus? | [Details](./corpus.md) |

## 2. Das Aggregat — `Shape` {#2-the-aggregate-shape}

Jedes Cog deklariert seine architektonische Absicht über das Attribut
`@arch_module(...)`. Der Compiler liest das Attribut in den Kernel-Träger
`verum_kernel::arch::Shape` ein, gespiegelt in der Standardbibliothek als
`core.architecture.types.ModuleShape` — ein Record mit 13 Feldern, der die
Cog-bezogenen Primitive, verfasste Capability-Präsenzflags, das
CVE-Closure-Tripel, optionale CVE-Deklarationen und ein Strictness-Flag
vereint:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` ist der architektonische Typ des Cogs. Zwei Cogs mit
kompatiblen Shapes komponieren direkt unter `A ⊗ B`; Cogs, deren
Foundations oder Ausführungsstufen auseinanderfallen, erfordern eine
explizite Brücke (siehe [Composition](./composition.md)).

## 3. Wie `@arch_module` auf `Shape` abgebildet wird {#3-how-archmodule-reads-onto-shape}

Die Annotation akzeptiert benannte Argumente in beliebiger Reihenfolge — im
Soft-Modus ist jedes Feld optional und fällt auf
`shape_default_for_unannotated()` zurück. Eine minimale Annotation lautet:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…was ein Shape mit ausgelassenen `exposes`-/`requires`-Einschränkungen
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (der
Standard), `MsfsStratum.LFnd`, `strict: false` und `declarations: Maybe.None`
erzeugt.

Eine vollständige `Theorem`-Deklaration im Strict-Modus liefert die
CVE-Closure und `ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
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
module my_app.fetcher;
```

Der Compiler validiert jedes Feld einzeln während des Parsens und prüft
das Shape anschließend gegen den Cog-Rumpf und die Peer-Registry. Eine
Capability in `requires` zu deklarieren, die der Rumpf nicht ausübt, ist
konservativ (bei geschlossenem Aufrufgraphen von `verum arch query` als
`dead_rights` ausgewiesen oder für relevante Capabilities über
`AP-017 OrphanCapability` gewarnt); das Gegenteil — der Rumpf übt eine
erkannte Capability außerhalb einer verfassten `requires`-Liste aus — ist
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Die Disziplin „keine neue Grammatik“ {#4-the-discipline-of-no-new-grammar}

Jedes Primitiv nutzt eine von drei bereits bestehenden Verum-Grammatikformen:

- **Variantentypen** (`type X is A | B(T) | …`) tragen Aufzählungen:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding` usw.
- **Record-Typen** (`type X is { … }`) tragen Aggregate: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Attribute** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) tragen Annotationen an Deklarationen.

Es gibt kein Schlüsselwort `architecture`. Es gibt kein Schlüsselwort
`capability`. Es gibt keine besondere `module …`-Deklarationsform für
architektonische Cogs. Die Disziplin ist *strikt*: Eine Erweiterung, die
eine neue Grammatikproduktion erfordern würde, wäre ein Hinweis darauf,
dass das Primitiv nicht in die kanonische Menge gehört.

Das zahlt sich auf drei Weisen aus:

1. **Wiederverwendung des Toolings.** LSP, Formatter, Parser, Typprüfer und
   Makro-Expander arbeiten auf ATS-V-Code mit null Sonderfall-Grammatikregeln.
2. **Migrations-Ergonomie.** Eine Codebasis kann ATS-V schrittweise
   einführen — ein Cog nach dem anderen annotieren — ohne Stichtage, ohne
   Parser-Versionsspaltungen und ohne Language-Server-Upgrades.
3. **Selbstanwendung.** Das eigene Cog `core.architecture.types` von ATS-V
   ist mit `@arch_module(...)` annotiert. Derselbe Typprüfer, der
   Anwendungscode validiert, validiert auch die eigenen Primitive von
   ATS-V. Es gibt keine privilegierte Hintertür.

## 5. Primitive ohne Kontext lesen {#5-reading-primitives-without-context}

Jede Vertiefungsseite eines Primitivs ist in sich geschlossen. Sie können
[Capability](./capability.md) lesen, ohne vorher [Boundary](./boundary.md)
gelesen zu haben. Die Querverweise innerhalb der Vertiefungen zeigen
ausschließlich auf andere Dokumente dieser Kategorie sowie auf verwandte
Standardbibliothekstypen unter `core/` — niemals auf interne
Spezifikationen.

Wer ohne Vorkenntnisse in architektonischer Typisierung einsteigt, erzielt
den größten Nutzen mit folgender Lesereihenfolge:

1. **[Lifecycle](./lifecycle.md)** — die CVE-7-Symbol-Taxonomie. Lifecycle
   ist das einfachste Primitiv und dasjenige, das in Code-Reviews am
   häufigsten auftaucht.
2. **[Capability](./capability.md)** — der erstklassige
   „Berechtigungs“-Typ. Capabilities sind die Einheit architektonischer
   Autorität und bleiben über die Komposition hinweg erhalten.
3. **[Shape](./shape.md)** — das Aggregat. Sobald Lifecycle und Capability
   vertraut sind, erschließen sich die übrigen Felder von `ModuleShape`
   mühelos.
4. **[Foundation](./foundation.md)** — das metatheoretische Profil.
   Besonders wichtig für Teams, die mehrere Beweiskorpora mischen.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** —
   Ausführungsplatzierung und Positionierung zur logischen Zulässigkeit.
   Die meisten Cogs nutzen die Standardwerte (`MultiTier([Interp, Aot])`
   oder `Aot`, `LFnd`); relevant werden diese vor allem bei
   stufenübergreifenden Brücken und der Stratifizierung von Beweiskorpora.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   die Disziplin des Cog-übergreifenden Datenverkehrs. Die meisten Cogs
   nutzen sinnvolle Standardwerte; tragend werden diese in Projekten mit
   mehreren Cogs.

## 6. Die Disziplin am Beispiel {#6-the-discipline-by-example}

Ein kleines ausgearbeitetes Beispiel zeigt, wie die Primitive
ineinandergreifen. Wir haben ein Cog für Zahlungsabwicklungen, dessen
architektonische Absicht lautet:

- Artefakt der *Theorem*-Klasse (tragend, mit vollständiger CVE-Closure
  und deklariertem `Purpose` / `CognitiveSubstrate`).
- Erfordert Lesezugriffe auf die Ledger-Datenbank, Schreibzugriffe für die
  Abwicklung, ausgehendes gRPC an eine Betrugserkennung sowie
  Logger-/Konfigurations-Lesezugriffe und bietet vorgelagerten Aufrufern
  Abwicklungspersistenz an.
- Komponiert mit `payment.fraud` und `payment.audit`.
- Läuft auf AOT-Stufe 1 in einer ZFC + 2-inacc-Foundation, Stratum `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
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

Die ATS-V-Phase liest dies als acht ineinandergreifende Verpflichtungen:

1. **Lifecycle** — deklariert `[T]` Theorem; eine vollständige CVE-Closure
   ist verpflichtend (`AP-010`), und im Strict-Modus sind `Purpose`
   (`AP-037`) und `CognitiveSubstrate` (`AP-038`) erforderlich.
2. **Foundation** — das Beweiskorpus nutzt `ZfcTwoInacc`; fremde Zitate auf
   HoTT oder Cubical erfordern eine Funktor-Brücke (`AP-005`, `AP-026`).
3. **Stratum** — ordnet sich in `LFnd` ein; die Deklaration von `LAbs` wird
   bedingungslos zurückgewiesen (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — der Rumpf zielt auf AOT-Stufe 1; inkompatible Peer-Stufen
   lösen `AP-004 TierMixing` aus (der `@bridge_tier(...)`-Parser existiert
   in `verum_kernel::arch_parse`, allerdings berücksichtigt
   `check_tier_mixing` `@bridge_tier` noch nicht, um Abweichungen zu
   unterdrücken).
5. **Capability `requires`** — fixiert, was der Rumpf ausüben darf
   (Ledger-Lesezugriffe, Abwicklungs-Schreibzugriffe, ausgehendes gRPC,
   Logger, Konfiguration). Jede erkannte Rumpf-Capability außerhalb von
   `requires` löst `AP-001 CapabilityEscalation` aus.
6. **Capability `exposes`** — deklariert die Oberfläche, die komponierenden
   Peers angeboten wird (`B.requires ⊆ A.exposes`, durchgesetzt durch
   `AP-018 MissingHandoff` in `verum_kernel::arch_composition` und
   Kernel-Probes; noch nicht in `phase_ats_v` verdrahtet); sie erweitert
   nicht die eigenen Berechtigungen des Rumpfs.
7. **Boundary-Invarianten** — deklariert Alles-oder-nichts-Semantik,
   Authentifizierung-zuerst-Verarbeitung und Einhaltung von Backpressure
   (`AP-012 InvariantViolation` und `AP-014 UnauthenticatedCrossing` leben
   in `verum_kernel::arch_anti_pattern` und werden heute über `arch_probe`
   / Unit-Tests ausgeübt, statt aus Rumpfdurchläufen in `phase_ats_v`
   befüllt zu werden).
8. **Composition** — deklariert ausgehende Peer-Kanten zu `payment.fraud`
   und `payment.audit` für Peer-Lifecycle-Ordnung (`AP-009` / `AP-024`)
   und Peer-Foundation-Kompatibilität (`AP-005` / `AP-019`); die
   Zykluserkennung (`AP-003`) läuft in `verum audit --arch-corpus` über
   aufgelöste `mount`-Kanten (noch nicht aus `composes_with` in
   `phase_ats_v` verdrahtet).

Diese Verpflichtungen leben im Typsystem. Die ATS-V-Phase gibt für jeden
Verstoß stabile `ATS-V-AP-NNN`-Diagnosen neben regulären Typfehlern aus.

## 7. Wo sich jedes Primitiv in das übrige System einfügt {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitiv | Verbindet sich mit … |
|----------|----------------------|
| **Capability** | dem Eigenschaftssystem (`PropertySet`), dem Kontextsystem (`using [...]`), zeilenbasierter Capability-Inferenz (`verum arch query`) und [Drei orthogonale Achsen](../orthogonality.md). |
| **Boundary** | Wire-Encoding (`core.encoding`), Backpressure (`core.runtime`) und Authentifizierung (`core.security`). |
| **Composition** | dem Modulsystem (`mount`), `core.architecture.composition` und Cog-Paketabhängigkeiten (`verum package`). |
| **Lifecycle** | CVE (den [sieben Symbolen](../cve/seven-symbols.md)), Auditberichten und der Reifung von Beweiskorpora. |
| **Foundation** | dem Framework-Axiom-Inventar (`verum audit --framework-axioms`), der Foundation-Klassifikation (`verum audit --foundation-profiles`) und dem Beweisexport. |
| **Tier** | der VBC-Bytecode- + LLVM-AOT- + GPU-Pipeline; `verum run --interp` vs. `--aot`. |
| **Stratum** | logischer Zulässigkeit (`AP-011`) und der Disziplin der [MSFS-Koordinate](../../verification/msfs-coord.md). |
| **Shape** | dem aggregierenden Träger — konsumiert von `verum arch check`, `verum arch query`, `verum inspect` und jedem ATS-V-Audit-Gate. |

Jede Verbindung ist in der jeweiligen Vertiefung dokumentiert.

## 8. Was eine ATS-V-Annotation *nicht* ist {#8-what-ats-v-annotation-is-not}

Eine Handvoll Klarstellungen, die häufige Missverständnisse verhindern:

- **`@arch_module(...)` ist kein Laufzeit-Berechtigungssystem.** Es ist ein
  *Typ* — eine statische Architekturspezifikation, die gegen Rumpf und
  Peer-Graph geprüft wird. Die Verdrahtung von Laufzeitabhängigkeiten ist
  Aufgabe des [Kontextsystems](../../language/context-system.md).
- **Eine `ModuleShape` besitzt keine Laufzeitrepräsentation pro Aufruf.**
  Der Compiler prüft `Shape` statisch zur Kompilierzeit mit null
  Laufzeit-Dispatch-Overhead. Für Lieferketten-Audits ohne Quellcode betten
  AOT-Binaries ein schreibgeschütztes JSON-Manifest
  `VERUM_SHAPE_MANIFEST_v1` ein, das über `verum inspect <binary> [--json]`
  auslesbar ist.
- **Überdeklaration in `requires` ist konservativ, kein Eskalationsfehler.**
  *Unterdeklaration* (der Rumpf nutzt X außerhalb einer verfassten
  `requires`-Liste) löst `AP-001` aus. Überdeklarierte ungenutzte Einträge
  erscheinen als `dead_rights` in `verum arch query`, sobald der
  Aufrufgraph geschlossen ist (und relevante ungenutzte Capabilities geben
  über `AP-017` eine Warnung aus).
- **`requires: []` ist nicht dasselbe wie das Auslassen von `requires`.**
  Eine explizit leere Liste beschränkt den Rumpf auf null erforderliche
  Capabilities (`capability_fields.requires == true`); das Auslassen von
  `requires` lässt den Rumpf uneingeschränkt
  (`capability_fields.requires == false`). Im Gegensatz dazu deklariert
  `composes_with: []` lediglich keine ausgehenden Kompositions-Peers.

## 9. Querverweise {#9-cross-references}

- [Capability — erstklassige Möglichkeit](./capability.md)
- [Boundary — typisierter Cog-übergreifender Datenverkehr](./boundary.md)
- [Composition — Cog-Kompositionsalgebra](./composition.md)
- [Lifecycle — CVE-7-Symbol-Taxonomie](./lifecycle.md)
- [Foundation — metatheoretisches Profil](./foundation.md)
- [Tier — Ausführungsplatzierung](./tier.md)
- [Stratum — logisches Zulässigkeitsstratum](./stratum.md)
- [Shape — aggregierender Träger](./shape.md)
- [CVE — Constructive-/Verifiable-/Executable-Primitive](./cve.md)
- [Corpus — Cog-übergreifende Primitive](./corpus.md)
- [Drei orthogonale Achsen](../orthogonality.md) — Capability vs.
  Eigenschaft vs. Kontext.
- [Anti-Patterns-Überblick](../anti-patterns/overview.md) — die
  sechsundvierzig kanonischen Defekte, die ATS-V über fünf Bänder hinweg
  erkennt (`AP-001`..`AP-046`).
- [Audit-Protokoll](../audit-protocol.md) — wie die Audit-Gates ausgeführt
  werden, die Shapes konsumieren.
