---
sidebar_position: 1
title: "Die acht Architektur-Primitive"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum, Shape – die acht Verum-nativen Primitive, aus denen ATS-V aufgebaut ist."
slug: "/de/docs/architecture-types/primitives"
locale: "de"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "c24da45f2987ce5d"
---

# Die Architektur-Primitive {#the-architectural-primitives}

Das Architektur-Typsystem für Verum (ATS-V) importiert keine fremden
Konzepte. Jede architektonische Aussage – Capability, Boundary, Lifecycle,
Kompositionsdisziplin – wird in *bestehender Verum-Syntax* ausgedrückt:
Varianten, Records, Attribute, Protokolle. Die nachstehend aufgeführten
Primitive bilden das kanonische Vokabular.

Die ersten acht (Cog-bezogene Primitive) beschreiben die architektonische
Absicht eines einzelnen Cogs. Das neunte (CVE) beschreibt, wie ein Cog
seine konstruktive / verifizierbare / ausführbare Entladung
(Constructive / Verifiable / Executable) testiert. Das zehnte (Corpus)
erfasst Cog-übergreifende Eigenschaften, die kein einzelnes Cog allein
testieren kann.

Diese Seite ist ein Rundgang. Jedes Primitiv verfügt über ein eigenes
Vertiefungsdokument, das aus der Tabelle verlinkt ist; Leser, die neu bei
ATS-V sind, sollten diese Seite der Reihe nach lesen und den Vertiefungen
anschließend in der Reihenfolge folgen, in der sie in der eigenen Arbeit
auftreten.

## 1. Die Primitive im Überblick {#1-the-primitives-at-a-glance}

### Cog-bezogene Primitive {#per-cog-primitives}

| # | Primitiv | Verum-Oberfläche | Beantwortete Frage | Vertiefung |
|---|-----------|---------------|---------------------|-----------|
| 1 | **Capability** | `type Capability is …` (Variante) | Was darf dieses Cog *tun*? | [Details](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (Record) | Was überschreitet den Rand des Cogs und wie? | [Details](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | Welche anderen Cogs dürfen legal mit diesem komponiert werden? | [Details](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (Variante) | Auf welcher CVE-Stufe befindet sich dieses Artefakt? | [Details](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (Variante) | Welches metatheoretische Profil trägt den Beweiskorpus? | [Details](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (Variante) | Wo wird dieser Code ausgeführt? | [Details](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (Variante) | Welche Modular-Stratified-Foundation-Ebene? | [Details](./stratum.md) |
| 8 | **Shape** | `type Shape is { … }` (Record) | Der Aggregatträger – ein `Shape` *ist* der architektonische Fingerabdruck. | [Details](./shape.md) |

### Entladungs-Testierungsprimitiv {#discharge-attestation-primitive}

| # | Primitiv | Verum-Oberfläche | Beantwortete Frage | Vertiefung |
|---|-----------|---------------|---------------------|-----------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | Wie testiert das Cog seine konstruktive / verifizierbare / ausführbare Entladung? | [Details](./cve.md) |

### Cog-übergreifendes Primitiv {#cross-cog-primitive}

| # | Primitiv | Verum-Oberfläche | Beantwortete Frage | Vertiefung |
|---|-----------|---------------|---------------------|-----------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | Wie sieht der *gesamte Graph aus Cogs* zusammengenommen aus? | [Details](./corpus.md) |

## 2. Das Aggregat – `Shape` {#2-the-aggregate-shape}

Jedes Cog deklariert seine architektonische Absicht über das Attribut
`@arch_module(...)`. Der Compiler liest das Attribut als `Shape`-Wert –
einen Record, dessen Felder aus sieben der acht Primitive sowie einem
Strengheits-Flag und einem CVE-Abschluss-Tripel bestehen:

```verum
public type Shape is {
    exposes:        List<Capability>,
    requires:       List<Capability>,
    preserves:      List<BoundaryInvariant>,
    consumes:       List<Text>,                  // Liste der Ressourcen-Tags
    at_tier:        Tier,
    foundation:     Foundation,
    stratum:        MsfsStratum,
    cve_closure:    CveClosure,
    lifecycle:      Lifecycle,
    composes_with:  List<Text>,
    strict:         Bool,
};
```

Der `Shape` ist der Architekturtyp des Cogs. Zwei Cogs mit demselben
`Shape` sind architektonisch austauschbar; zwei Cogs mit unterschiedlichen
`Shape`s benötigen für die Komposition eine explizite Funktor-Brücke
(siehe [Komposition](./composition.md)).

## 3. Wie `@arch_module` auf `Shape` abgebildet wird {#3-how-archmodule-reads-onto-shape}

Die Annotation besitzt eine flexible Feldreihenfolge – jedes Feld ist
optional und fällt auf einen sinnvollen No-Op-Standardwert zurück. Eine
minimale Annotation lautet:

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

…was zu einem `Shape` mit leerem `exposes` / `requires`,
`Tier.Aot`, `Foundation.ZfcTwoInacc` (dem Standardwert), `MsfsStratum.LFnd`
und `strict: false` expandiert. Die vollständige Langform lautet:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Some("explicit_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module my_app.fetcher;
```

Der Compiler validiert jedes Feld einzeln und anschließend die *Kombination*
gegen den Rumpf des Cogs. Die Angabe von
`Capability.Network(Tcp, Outbound)`, die der Rumpf tatsächlich nicht
ausübt, ist zulässig (Überdeklaration ist konservativ); das Gegenteil –
der Rumpf führt einen Netzwerkaufruf aus, doch eine explizite `requires`-Liste
lässt ihn aus – ist [`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. Die Disziplin „keine neue Grammatik“ {#4-the-discipline-of-no-new-grammar}

Jedes Primitiv verwendet eine von drei bereits vorhandenen Verum-Grammatikformen:

- **Variantentypen** (`type X is A | B(T) | …`) tragen Aufzählungen:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding` usw.
- **Record-Typen** (`type X is { … }`) tragen Aggregate: `Boundary`,
  `Shape`, `CveClosure`.
- **Attribute** (`@arch_module(...)`, `@framework(...)`, `@verify(...)`)
  tragen Annotationen, die an Deklarationen geheftet sind.

Es gibt kein Schlüsselwort `architecture`. Es gibt kein Schlüsselwort
`capability`. Es gibt keine spezielle `module …`-Deklarationsform für
Architektur-Cogs. Die Disziplin ist *strikt*: Eine Erweiterung, die eine
neue Grammatikproduktion erfordern würde, wäre ein Beleg dafür, dass das
Primitiv nicht in die kanonische Menge gehört.

Das zahlt sich in dreierlei Hinsicht aus:

1. **Wiederverwendung der Werkzeuge.** Der LSP, der Formatter, der Parser,
   der Typechecker und der Makro-Expander funktionieren auf ATS-V-Code ohne
   jede Sonderfalllogik.
2. **Migrations-Ergonomie.** Eine Codebasis kann ATS-V schrittweise
   einführen – ein Cog nach dem anderen annotieren –, ohne Stichtage, ohne
   Parser-Versionsspaltungen und ohne Language-Server-Upgrades.
3. **Selbstanwendung.** Das eigene `core.architecture.types`-Cog von ATS-V
   ist mit `@arch_module(...)` annotiert. Derselbe Typechecker, der
   Anwendungscode validiert, validiert auch die eigenen Primitive von
   ATS-V. Es gibt kein privilegiertes Schlupfloch.

## 5. Primitive ohne Kontext lesen {#5-reading-primitives-without-context}

Jede Vertiefungsseite zu einem Primitiv ist in sich abgeschlossen. Sie
können [Capability](./capability.md) lesen, ohne zuvor
[Boundary](./boundary.md) gelesen zu haben. Die Querverweise innerhalb
der Vertiefungen verweisen ausschließlich auf andere Dokumente in dieser
Kategorie und auf zugehörige Typen der Standardbibliothek `core/` – niemals
auf interne Spezifikationen.

Leser, die ohne vorherige Berührung mit architektonischer Typisierung in
das System einsteigen, erzielen den größten Nutzen in dieser Reihenfolge:

1. **[Lifecycle](./lifecycle.md)** – die 7-Symbol-Taxonomie von CVE.
   Lifecycle ist das einfachste Primitiv und jenes, das in Code-Reviews am
   häufigsten auftaucht.
2. **[Capability](./capability.md)** – der erstklassige
   „Berechtigungs“-Typ. Capabilities sind die Einheit architektonischer
   Autorität und bleiben über Kompositionen hinweg erhalten.
3. **[Shape](./shape.md)** – das Aggregat. Sobald Lifecycle und Capability
   vertraut sind, lassen sich die übrigen Felder von `Shape` mühelos lesen.
4. **[Foundation](./foundation.md)** – das metatheoretische Profil.
   Besonders wichtig für Teams, die Beweiskorpora mischen.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** –
   Ausführungsplatzierung und MSFS-Positionierung. Die meisten Cogs nutzen
   Standardwerte (`Aot`, `LFnd`); diese sind vor allem für ebenenübergreifende
   FFI und für die Migration von Beweiskorpora relevant.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** –
   die Disziplin des Cog-übergreifenden Verkehrs. Die meisten Cogs verwenden
   sinnvolle Standardwerte; tragend werden diese in Projekten mit vielen Cogs.

## 6. Die Disziplin am Beispiel {#6-the-discipline-by-example}

Ein kleines ausgearbeitetes Beispiel zeigt, wie die acht Primitive
ineinandergreifen. Wir haben ein Zahlungsabwicklungs-Cog, dessen
architektonische Absicht lautet:

- Artefakt der *Theorem-Klasse* (tragend, vollständig bewiesen).
- Liest Ledger-Zustand, schreibt Abwicklungsdatensätze.
- Spricht ausgehendes gRPC mit einem Betrugsdetektor.
- Komponiert ausschließlich mit Cogs derselben Sicherheitsgrenze.
- Läuft auf AOT Stufe 1 in einer ZFC + 2-inacc-Fundierung, MSFS-Stratum
  `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    strict:        true,
)
module payment.settlement;
```

Die ATS-V-Phase liest dies als acht Verpflichtungen:

1. **Lifecycle** – Der Rumpf ist vollständig bewiesen; `@verify(certified)`
   wird für jede öffentliche Funktion erwartet.
2. **Foundation** – Der Beweiskorpus nutzt ZFC + 2-inacc; fremde Zitate
   auf HoTT oder Cubical erfordern eine Funktor-Brücke.
3. **Stratum** – Verortung in `LFnd`; das Cog *darf* keine mit `LAbs`
   typisierten Objekte ohne Stratum-Zulässigkeitsprüfung erwähnen.
4. **Tier** – Der Rumpf emittiert AOT-freundlichen Code; Aufrufstellen mit
   Ebenenmischung werden markiert.
5. **Capability exposes** – Liest Ledger, schreibt Abwicklungen, spricht
   ausgehendes gRPC. *Alles andere*, was der Rumpf tut, ist ein
   AP-001-Verstoß.
6. **Capability requires** – Benötigt Logger- und Clock-Provider im
   Laufzeitkontext.
7. **Boundary invariants** – Jede öffentliche Funktion muss Alles-oder-Nichts-Semantik
   wahren, vor dem ersten Byte authentifizieren und Gegendruck-Signale
   (Backpressure) achten.
8. **Composition** – Nur `payment.fraud` und `payment.audit` dürfen aus
   diesem Cog importieren. Importe aus anderen Cogs sind Architekturfehler,
   *selbst wenn die Werttypen übereinstimmen*.

Diese acht Verpflichtungen leben im Typsystem. Der Typechecker gibt für
jeden Verstoß stabile, RFC-kodierte Diagnosen aus. Es gibt keinen
separaten Schritt für ein „Architektur-Review“.

## 7. Wo jedes Primitiv in das restliche System greift {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitiv | Verbindet sich mit … |
|-----------|---------------|
| **Capability** | dem Eigenschaftssystem (`PropertySet`), dem Kontextsystem (`using [...]`) und dem Dokument [Orthogonalität](../orthogonality.md). |
| **Boundary** | Wire-Kodierung (`stdlib/encoding`), Backpressure (`stdlib/runtime`), Authentifizierung (`stdlib/security`). |
| **Composition** | dem Modulsystem (Einbinden via `mount`), der Cog-Paketregistry (`tooling/cog-packages`). |
| **Lifecycle** | CVE (den [sieben Symbolen](../cve/seven-symbols.md)), Audit-Berichten, Migration von Beweiskorpora. |
| **Foundation** | dem Framework-Axiom-Inventar (`verum audit --framework-axioms`), Beweisexport. |
| **Tier** | der VBC-Bytecode- + LLVM-AOT-Pipeline; `verum run --interp` vs. `--aot`. |
| **Stratum** | der Disziplin der [MSFS-Koordinate](../../verification/msfs-coord.md). |
| **Shape** | dem Aggregatträger – referenziert von jedem Audit-Gate. |

Jede Verbindung ist in der jeweiligen Vertiefung dokumentiert.

## 8. Was eine ATS-V-Annotation *nicht* ist {#8-what-ats-v-annotation-is-not}

Eine Reihe von Klarstellungen, die häufigen Fehlinterpretationen vorbeugen.

- **`@arch_module(...)` ist kein Berechtigungssystem.** Es ist ein *Typ* –
  eine statische Beschreibung dessen, was das Cog über sich selbst behauptet.
  Die Durchsetzung von Berechtigungen zur Laufzeit ist Aufgabe des
  [Kontextsystems](../../language/context-system.md).
- **Ein `Shape` ist kein Laufzeitobjekt.** Der Compiler löscht `Shape`
  nach der Architektur-Typprüfung. Produktions-Binaries tragen keine
  Architektur-Metadaten, sofern dies nicht explizit über `@embed_shape(...)`
  gewählt wird.
- **Eine überdeklarierte Capability ist kein Fehler.** Konservatismus ist
  stets zulässig; *Unterdeklaration* (der Rumpf tut X, aber der Shape
  führt X nicht auf) ist der Fehler. Diese Asymmetrie spiegelt wider,
  wie `unsafe` und Eigentümerschaft bei Stufe-0-Referenzen funktionieren.
- **`composes_with: []` ist nicht dasselbe wie ein fehlendes `composes_with`.**
  Eine explizit leere Liste ist die strengstmögliche Kompositionsdeklaration:
  *kein anderes Cog darf dieses importieren*. Eine fehlende Komposition
  ist der *permissive* Standard: Importe sind vorbehaltlich der
  Capability-/Boundary-Prüfungen erlaubt.

## 9. Querverweise {#9-cross-references}

- [Capability – Erstklassige Möglichkeit](./capability.md)
- [Boundary – Typisierter Cog-übergreifender Verkehr](./boundary.md)
- [Composition – Die Cog-Kompositionsalgebra](./composition.md)
- [Lifecycle – CVE-7-Symbol-Taxonomie](./lifecycle.md)
- [Foundation – Metatheoretisches Profil](./foundation.md)
- [Tier – Ausführungsplatzierung](./tier.md)
- [Stratum – MSFS-Moduli-Stratum](./stratum.md)
- [Shape – Aggregatträger](./shape.md)
- [Drei orthogonale Achsen](../orthogonality.md) – Capability vs.
  Eigenschaft vs. Kontext.
- [Anti-Pattern-Übersicht](../anti-patterns/overview.md) – die vierzig
  kanonischen Defekte, die ATS-V erkennt (32 Basis-Defekte + 8 im
  CVE-Artikulationshygiene-Band).
- [Audit-Protokoll](../audit-protocol.md) – wie die Audit-Gates ausgeführt
  werden, die Shapes konsumieren.
