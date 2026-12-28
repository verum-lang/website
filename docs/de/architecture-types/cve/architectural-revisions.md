---
sidebar_position: 7
title: "CVE — Chronik der Architekturrevisionen"
description: "Die Chronik der Selbstanwendung nach §20.4 — wie sich die CVE-Architekturspezifikation unter Kritik weiterentwickelt, wie Defekte registriert werden und wie Revisionen je nach Umfang auf L4 oder L2 landen."
slug: "/de/docs/architecture-types/cve/architectural-revisions"
locale: "de"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "29d313c6c0473d5b"
---

# CVE — Chronik der Architekturrevisionen {#cve-architectural-revisions-chronicle}

## CVE-Selbstanwendung des Dokuments {#document-cve-declarations}

Diese Seite ist durch Konstruktion L4-selbstanwendend: Sie dokumentiert
das Verfahren, nach dem sich das CVE-L4-Architekturgesetz
weiterentwickelt, und das Verfahren operiert auf eben diesem Dokument.

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // every defect record carries §3 schema
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Theorem (das eigene §1 der Chronik beweist den
CVE-Abschluss des Chronik-Artefakts — siehe §1 unten). Die
`self_reference`-Deklaration ist ungleich `Maybe.None`, weil dieses Dokument
**der Fixpunkt** des Operators unter sich selbst **ist**.

Ein CVE-L4-Architekturgesetz ohne expliziten Revisionsmechanismus
erstarrt in dem Maße zum Dogma, in dem sich sein
Wirt-Wissenssystem weiterentwickelt. Um Verknöcherung zu verhindern,
trägt die CVE-Architektur ein **explizites Revisionsverfahren** auf
CVE-L4, symmetrisch zur Audit-Chronik auf CVE-L5 (gemäß
[sieben Schichten](./seven-layers.md)), das jedoch auf dem
Architekturgesetz selbst operiert.
Defekte werden gegen die Architektur registriert, nach Art
klassifiziert und auf dem passenden Stratum aufgelöst:

- **L4-Revision** — das Architekturgesetz selbst modifizieren
  (einen Abschnitt umschreiben, ein klärendes Primitiv hinzufügen, die
  Achsen neu fassen).
- **L2-Verfeinerung** — die Methodik-Schicht der Anwendung
  verfeinern, ohne das Architekturgesetz anzutasten (eine
  Anti-Pattern-Prüfung, eine Kernel-Entlastung oder einen
  seitenübergreifenden Pin hinzufügen, domänenspezifische Kriterien
  für eine Achse verfeinern).

Diese Seite dokumentiert die Struktur der Chronik, den Verum-seitigen
`ArchitecturalDefect`-Record, der sie operationalisiert, die
Selbstanwendung bei der ersten Revision (sieben Defekte der
vorherigen Architektur, alle auf L4 aufgelöst — siehe §4 unten) sowie
die zweite Revision (Operationalisierung der Artikulationshygiene
nach §16 als typisierte deklarierte Eigenschaft, die die
[offene Invariante 4](#open-invariant-4) schließt — siehe §7 unten).

## 1. Die Chronik als CVE-abgeschlossenes Artefakt {#1-the-chronicle-as-a-cve-closed-artefact}

Die Chronik der Architekturrevisionen unterliegt selbst dem
CVE-Abschluss:

- **K (Konstruktiv)** — das Record-Format ist vollständig
  spezifiziert (siehe §3 unten) und im Verum-seitigen
  `ArchitecturalDefect`-Record gespiegelt.
- **V (Verifizierbar)** — jede registrierte Revision validiert gegen
  drei tragende Kriterien des Selbst-Audits des Architekturgesetzes:
  1. **Produktivität.** Liefert die Anwendung des Prinzips Artefakte,
     die das CVE-Audit bestehen? Wenn gemäß CVE gebaute Korpora
     systematisch `[T]`-reife Artefakte hervorbringen, demonstriert
     das Prinzip Produktivität. Wenn Systeme, die Treue zu CVE
     bekunden, sich mit `[I]`-Verletzern füllen, wird das Prinzip
     nicht tatsächlich angewendet oder ist schlecht spezifiziert.
  2. **Antifragilität unter Kritik.** Eine Reihe unabhängiger Audits
     und Widerlegungsversuche, die in dieser Chronik festgehalten
     werden, muss die Architektur entweder unverändert lassen oder
     verfeinern, ohne den tragenden Kern zu zerstören. Wenn jede
     Kritik einen wesentlichen Teil zerstört, ist das Prinzip
     instabil.
  3. **Minimalität der Schichtung.** Sieben Schichten und drei Achsen
     müssen eine saubere Trennung der Artefakte ohne
     Zwischenschicht-Leaks ermöglichen. Wenn Defekte sich systematisch
     nicht auf einer einzelnen Schicht lokalisieren lassen, enthält das
     Prinzip redundante oder fehlende Kategorien.
- **E (Ausführbar)** — das Auflösungsverfahren ist über den
  meta-methodologischen L3-Dispatch ausführbar: als L4-Revision
  klassifizierte Defekte modifizieren das Architekturgesetz; als
  L2-Verfeinerung klassifizierte Defekte modifizieren die
  Methodik-Schicht, ohne L4 anzutasten. Das Verum-seitige
  [`AntiPatternCode`-Roster](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  (`core.architecture.anti_patterns.AntiPatternCode`)
  und der [`ArchitecturalDefect`-Record](#defect-record)
  (`core.architecture.types.ArchitecturalDefect`) machen das
  Verfahren maschinenhandhabbar.

Dies schließt die Rekursion des Architekturgesetzes: Seine Evolution
wird durch sich selbst gesteuert, ohne Berufung auf eine externe
Autorität.

Die Verifikation des Architekturgesetzes gehört zu einem anderen
Stratum als die Verifikation von Theoremen auf Objektebene.
Aussagen auf Objektebene (Theoreme, Programme, Gesetze) unterliegen
dem vollständigen CVE⁺-Abschluss. Architekturgesetze — die Gesetze,
**relativ zu denen** der Abschluss anderer Artefakte gemessen wird —
unterliegen der **operationalen Verifikation**, nicht der formalen
Verifikation: den Kriterien 1–3 oben. Dies ist keine Ausnahme oder
Gesetzeslücke; es ist eine korrekte **Selbstlokalisierung** der
Architektur auf ihrer eigenen Schicht (L4). Innerhalb von L4 gelten
andere Reifekriterien: operationale Produktivität, Werkzeuginvarianz,
Fähigkeit zur Erzeugung reifer Systeme. Die CVE-Architektur erfüllt
diese Kriterien.

Eine solche operationale Verifikation ist für Architekturgesetze
typisch (z. B. wird ISO/IEC/IEEE 15288 durch industrielle Praxis
verifiziert, nicht durch ein Theorem). Eine künftige Formalisierung von
CVE als L0-Theorem in einer hinreichend reichen Meta-Kategorie ist
möglich (eine kategorientheoretische Aussage über Morphismen zwischen
Kategorien von Wissensartefakten). Eine solche Formalisierung würde CVE
in einem reicheren System von L4 auf L0 anheben, ohne seine L4-Rolle
im ursprünglichen System aufzuheben. Das ist das typische Muster:
Meta-Aussagen eines Systems werden zu Objekten in einem reicheren
System.

## 2. Klassifikation der Defektarten {#defect-kinds}

Jeder registrierte Defekt trägt eine von vier kanonischen Arten
(`core.architecture.types.DefectKind` /
`verum_kernel::arch::DefectKind`):

| Art | Variante | Semantik |
|---|---|---|
| **Falsche Ablehnung** | `DefectKind.FalseRejection` | Das Prinzip lehnt systematisch Artefakte ab, die sich in der Praxis als reif und dauerhaft erwiesen haben. Beleg dafür, dass die Prädikate des Prinzips zu streng sind. |
| **Falsche Annahme** | `DefectKind.FalseAcceptance` | Das Prinzip lässt systematisch Artefakte in den Reifestatus zu, die sich nachträglich als instabil erwiesen haben. Beleg dafür, dass die Prädikate des Prinzips zu schwach sind. |
| **Zwischenschicht-Leak** | `DefectKind.InterLayerLeak` | Ein Defekt, der sich nicht auf einer einzelnen Schicht der Sieben-Schichten-Stratifikation lokalisieren lässt — Beleg dafür, dass die aktuelle Schichtung zu grob, zu fein oder falsch partitioniert ist. |
| **Sonstiges** | `DefectKind.OtherDefect(reason)` | Defekte außerhalb der drei kanonischen Arten; trägt eine Freitextbeschreibung für die Triage. |

Die Art bestimmt den Auflösungspfad. Defekte der falschen Ablehnung
und falschen Annahme lösen sich typischerweise auf L4 (das Prädikat
ist falsch); Zwischenschicht-Leak-Defekte lösen sich typischerweise auf
L2 (die Lesart der Schichtgrenzen durch die Methodik-Schicht ist
falsch), können aber auf L4 eskalieren, falls die Schichtung selbst
überarbeitet werden muss.

## 3. Der `ArchitecturalDefect`-Record {#defect-record}

```verum
public type ArchitecturalDefect is {
    short_name: Text,            // brief identifier
    arch_version: Text,          // architecture version filed against
    submitted_on: Text,          // absolute date (ISO format)
    submitter: Text,             // submitter identifier
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // pointer to a concrete artefact
                                 // demonstrating the defect
    application_context: Text,   // domain and task in which the
                                 // defect manifested
    observed_result: Text,       // what happened
    expected_result: Text,       // what would have been correct
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

Das Rust-seitige Spiegelbild ist `verum_kernel::arch::ArchitecturalDefect`,
festgepinnt durch `pin_architectural_defect_format` in
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 4. Der erste Chronikeintrag — Selbstanwendung {#first-entry}

Das eigene Revisionsverfahren der Architektur wurde zuerst auf die
Architektur selbst angewendet. Sieben Defekte wurden gegen die
vorherige Revision (v0.3) registriert und über diese Chronik
aufgelöst, woraus v0.4 hervorging. Der erste Defekt wird in
vollständiger Record-Form angegeben, um die Disziplin zu
veranschaulichen; die übrigen sechs werden in abgekürzter Form
angegeben (die vollständigen Record-Felder gemäß §3 oben sind in
jedem Fall aus der abgekürzten Darstellung rekonstruierbar).

### Defekt 1 — Semantische Unschärfe auf der E-Achse {#defect-1-semantic-blur-on-the-e-axis}

**Record (CVE-L4).**

| Feld | Wert |
|---|---|
| **Kurzname** | Semantische Unschärfe auf der E-Achse |
| **Architekturversion** | v0.3 |
| **Art** | `DefectKind.OtherDefect("conflation across three senses of executability")` |
| **Zeugen-Artefakt** | §2.3 der vorherigen Revision; die bloße Formulierung „funktionierende Repräsentation“ ohne Disambiguierung der Bedeutungen |
| **Anwendungskontext** | CVE-Audit von Programmen mit Ausführungshistorie, aber ohne aktuelle strukturelle Bereitschaft für eine erneute Bereitstellung |
| **Beobachtetes Ergebnis** | Das Artefakt erhielt den Status „E-geschlossen“ aufgrund vergangener Ausführung, obwohl es in seiner aktuellen Form nicht bereitstellbar war — die formale E-Achse spiegelte den tatsächlichen operationalen Zustand nicht wider |
| **Erwartetes Ergebnis** | Die E-Achse fordert **strukturelle Bereitschaft für die Bereitstellung**, unterschieden von der Tatsache gegenwärtiger Ausführung und von der Chronik vergangener Nutzung |
| **Vorgeschlagene Auflösung** | `Resolution.L4Revision` — explizite Drei-Bedeutungs-Disambiguierung einführen, `StructuralReadiness` als kanonische Lesart von E festlegen |
| **Gelandete Auflösung** | Neuer Abschnitt zur Disambiguierung von `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`; Durchreichung durch die Prinzipaussage, die Entscheidungsregel, das Audit-Record-Format und das Hauptergebnis; neuer Typ `ExecutabilitySense` auf beiden Seiten; Korrektheits-Pin `executability_sense_canonical_unique` erzwingt die einzige kanonische Lesart; stellt sicher, dass die drei Bedeutungen zur Audit-Zeit nicht stillschweigend verwechselt werden können |

**Operationalisierung (CVE-L0).**

- [`ExecutabilitySense`](./three-axes.md#three-senses)-Enum mit drei
  Varianten in `core/architecture/types.vr`;
- Korrektheits-Pin `executability_sense_canonical_unique` in
  `core/architecture/types.vr`;
- Feld `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` in
  `core/architecture/types.vr`;
- Das Audit-Record-Format führt `e_sense` explizit.

### Defekt 2 — Fehlende Audit-Terminierung {#defect-2-audit-termination-missing}

**Record (CVE-L4).**

**Art.** `DefectKind.OtherDefect("no halting criterion for the audit
procedure")` — ein fehlendes operationales Element.

**Zeuge.** Die Entscheidungsregel aus §3.3 der vorherigen Revision
legte die Maßnahmen für ein defektes Artefakt fest (Nachfüllen,
Herabstufen, Löschen), aber kein Kriterium für den Abschluss des
Audit-Verfahrens selbst.

**Beobachtet.** Das CVE-Audit driftete in dauerhaftes Nachpolieren
ohne Haltepunkt ab — das Anti-Pattern *grenzenloses Audit*.

**Auflösung.** `Resolution.L4Revision` — ein explizites
[Audit-Terminierungskriterium über den deklarierten Zweck](./overview.md#purpose-disclosure)
einführen: Das Audit schließt ab, wenn die Konfiguration des Artefakts
die in seinem `Purpose` deklarierten Schwellenwerte erfüllt. Das
Audit-Record-Format erhielt die Felder `Purpose` und
`audit_complete?`; die Entscheidungsregel stellt klar, dass keine der
drei Maßnahmen greift, wenn der Zweck erfüllt ist (die
[vierte Auflösung](./seven-configurations.md#deciding-rule):
Erhaltung ohne Änderung).

**Operationalisierung (CVE-L0).**

- neue Typen `Purpose`, `CveThresholdK`, `CveThresholdV` und
  `CveThresholdE` in `core/architecture/types.vr` und
  `crates/verum_kernel/src/arch.rs`;
- Feld `ShapeDeclarations.purpose: Maybe<Purpose>` in
  `core/architecture/types.vr`;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  feuert mit Schweregrad `Error` bei jedem Cog mit `strict: true` ohne
  deklarierten `Purpose` — Prädikat `check_boundless_audit` in
  `crates/verum_kernel/src/arch_anti_pattern.rs` (prüft derzeit
  `d.purpose.is_some()`; `k_min`/`v_min`/`e_min` werden geparst und auf
  `ShapeDeclarations` für nachgelagerte Audit-Konsumenten gespeichert).

### Defekt 3 — Impliziter kognitiv-methodologischer Universalismus {#defect-3-implicit-cognitive-methodological-universalism}

**Record (CVE-L4).**

**Art.** `DefectKind.FalseRejection` — das Prinzip lehnte systematisch reife
Artefakte in Zonen jenseits analytischer Artikulierbarkeit ab (die
lebende Erfahrung einer Meisterin oder eines Meisters, idiosynkratischer
Stil, holistisch-relationale Praktiken).

**Zeuge.** §1 der vorherigen Revision deklarierte sein eigenes Substrat
nicht; es präsentierte sich als der universal-neutrale Apparat ohne
begrenzte Zone.

**Beobachtet.** Artefakte in nicht-artikulierbaren Meisterschaftszonen
wurden formal als `[I]`-Verletzer klassifiziert, obwohl sie in ihrem
eigenen Substrat reif sind (ein anderer Modus des Reifeurteils als der
analytisch-dekompositionale von CVE).

**Auflösung.** `Resolution.L4Revision` — das
[analytisch-dekompositionale Substrat](./overview.md#substrate-disclosure)
explizit deklarieren; Gleichrangigkeit alternativer Substrate
bekräftigen; die CVE-Zone auf die *artikulierbare Kontur* jedes
Artefakts eingrenzen; die Grenze
[CVE-Zone vs. außerhalb der CVE-Zone](./overview.md#cve-zone) explizit
machen.

**Operationalisierung (CVE-L0).**

- neuer Typ `CognitiveSubstrate` mit vier Varianten
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) in
  `core/architecture/types.vr` und
  `crates/verum_kernel/src/arch.rs`;
- Feld `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` in
  `core/architecture/types.vr`;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  feuert mit Schweregrad `Error` bei einem `[T]`-Cog im Strict-Modus ohne
  deklariertes Substrat — Prädikat `check_implicit_substrate` in
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Defekt 4 — Curry-Howard-Lawvere-Überextrapolation {#defect-4-curry-howard-lawvere-over-extrapolation}

**Record (CVE-L4).**

**Art.** `DefectKind.OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Zeuge.** §4 der vorherigen Revision trug den Titel „Formale Basis“
(nicht „Verankerung“); er implizierte, CHL sei die universale
Verankerung von CVE statt der am weitesten entwickelten unter mehreren
parallelen Verankerungen.

**Beobachtet.** Domänen ohne CHL-Formalisierung (Regelungstheorie,
verteilte Protokolle, institutionelles Design) erbten stillschweigend
eine CHL-Semantik, die sie nicht erfüllten; ihre domänenspezifischen
Verankerungen blieben unerkannt.

**Auflösung.** `Resolution.L4Revision` — §4 in „Formale Verankerung“ umbenennen;
§4.5 mit parallelen Domänenverankerungen hinzufügen (Automatentheorie,
Regelungstheorie, verteilte Protokolle, funktionale Systeme,
institutionelles Design); *methodologisches CVE* (vor formaler
Verankerung) von *verankert-formalem CVE* (danach) unterscheiden.

**Operationalisierung (CVE-L0).**

- neuer Typ `FormalAnchoring` mit sieben Varianten in
  `core/architecture/types.vr` und
  `crates/verum_kernel/src/arch.rs`;
- Feld `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` in
  `core/architecture/types.vr`;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  feuert bei jedem `[T]`-Cog unter einem Nicht-CHL-Fundament
  (`CustomFoundation`) ohne deklarierte Verankerung (`Error` im
  Strict-Modus, sonst `Warning`) — Prädikat
  `check_anchoring_overextension` in
  `crates/verum_kernel/src/arch_anti_pattern.rs`.

### Defekt 5 — Kulturell partikulare Abstammungslinie {#defect-5-culturally-particular-lineage}

**Record (CVE-L4).**

**Art.** `DefectKind.FalseRejection` — Nicht-Zitieren reifer paralleler
Traditionen strenger Wissensarbeit.

**Zeuge.** §19 der vorherigen Revision führte fünf westliche
Grundlagenlinien auf, ohne deren kulturelle Lokalisierung zu
deklarieren.

**Beobachtet.** Parallele Traditionen (klassischer indischer Nyāya,
mittelalterlicher islamischer kalām/uṣūl al-fiqh, chinesische
Rechtskodifikation, buddhistische Begriffsanalyse über Mādhyamika /
Dignāga–Dharmakīrti, hellenistische Syllogistik) wurden stillschweigend
aus der Abstammungslinie ausgelassen, als wären sie abwesend oder
geringerwertig.

**Auflösung.** `Resolution.L4Revision` — die Wahl als Feststellung *gegenwärtiger
formaler Bereitschaft* fixieren (die westliche
mathematisch-ingenieurwissenschaftliche Linie, in der sich CHL
herauskristallisiert hat), nicht als Präferenz;
[parallele Traditionen](./overview.md#lineage-boundary) als offene
Forschungsrichtung registrieren; **keine** westliche Einzigartigkeit
beanspruchen; parallele Verankerungen begrüßen, sobald deren
Formalisierung heranreift.

**Operationalisierung (CVE-L0).**

- der [Abschnitt zur Abstammungsgrenze](./overview.md#lineage-boundary)
  dokumentiert die Wahl und die offenen Richtungen;
- die Variante `FormalAnchoring.CustomAnchoring(name)`
  (`core/architecture/types.vr`, gespiegelt durch
  `verum_kernel::arch::FormalAnchoring::CustomAnchoring`)
  unterstützt benutzerregistrierte Verankerungen aus jeder Tradition.

### Defekt 6 — Schichtungs-Dogma {#defect-6-stratification-dogma}

**Record (CVE-L4).**

**Art.** `DefectKind.OtherDefect("operational choice presented as necessity")`.

**Zeuge.** §6 der vorherigen Revision bezeichnete die sieben Schichten
als „die minimale Menge“, was nahelegte, dies sei die einzig korrekte
Schichtung.

**Beobachtet.** Gröbere oder feinere Schichtungen wurden ohne Prüfung
abgelehnt; eine Revision der Schichtenanzahl wurde nicht als zulässig
betrachtet.

**Auflösung.** `Resolution.L4Revision` — die sieben Schichten als **Arbeitsmenge**
neu formulieren, mit expliziter Möglichkeit der Revision durch eben
diese Chronik, sobald systematische Beobachtungen Zwischenschicht-Leaks
oder Werkzeugduplikation zeigen. Explizit machen, dass die Wahl
operational ist, nicht dogmatisch.

**Operationalisierung (CVE-L0).**

- die [Einführung in die sieben Schichten](./seven-layers.md) fasst die
  Schichtung als Arbeitsmenge;
- die Chronik ist der kanonische Mechanismus zur Revision der
  Schichtenanzahl, wenn dies geboten ist.

### Defekt 7 — Prädiktive Überinvestition in die Spezifikation künftiger Praktiken {#defect-7-predictive-over-investment-in-future-practices-specification}

**Record (CVE-L4).**

**Art.** `DefectKind.OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Zeuge.** §21 der vorherigen Revision verwendete den Indikativ
(„AGI X wird CVE-Abschluss Y erfordern“), was die Gültigkeit von CVE
an die Realisierung konkreter Szenarien band.

**Beobachtet.** Die Erörterung künftiger Praktiken las sich als
Vorhersage; blieb ein Szenario aus, schien die Anwendbarkeit von CVE
untergraben.

**Auflösung.** `Resolution.L4Revision` — §21 in den **Konditionalmodus**
umformulieren: „Falls Domäne X entsteht, erfordert ihr CVE-Abschluss Y“.
Die Spezifikation steht als methodologische L3-Aussage darüber, was
für eine noch nicht existierende Disziplin *erforderlich wäre*, nicht
als Vorhersage, dass die Disziplin existieren wird.

**Operationalisierung (CVE-L0).** Keine auf Typsystem-Ebene — die
Konditionalmodus-Disziplin ist eine Schreibkonvention für die
Spezifikation, kein prüfbares Prädikat über Benutzercode. Verfolgt als
[offene Invariante 6](#finding-r6) in §7 unten.

### Zusammenfassendes Urteil der ersten Revision {#summary-verdict-of-the-first-revision}

Alle sieben Defekte lösten sich auf **L4 (Architekturrevision)** auf —
sie betrafen das Architekturgesetz selbst, nicht die Methodik seiner
Anwendung in einer bestimmten Domäne. Der **tragende Kern** — der
K/V/E-Dreifachabschluss, die Sieben-Schichten-Stratifikation, das
Audit-Protokoll, die Status-Taxonomie — blieb unverändert erhalten. Die
Revision **erweiterte das explizite Selbstbewusstsein** des Dokuments:

- eigenes kognitives Substrat (analytisch-dekompositional);
- Grenze der formalen Verankerung (CHL namensgebend, parallele
  Verankerungen anerkannt);
- kulturelle Lokalisierung der Abstammungslinie (westlich
  mathematisch-ingenieurwissenschaftlich als Feststellung, nicht als
  Präferenz);
- Operationalität der Schichtung (sieben Schichten als Arbeitsmenge);
- Terminierungskriterium des Audits (deklarierter Zweck);
- Konditionalmodus-Status antizipierender Spezifikationen.

Der Kern wurde nicht neu zusammengesetzt. Dies ist die **erste
öffentliche Demonstration** der Chronik der Architekturrevisionen im
Einsatz am eigenen Material der Architektur — der Übergang von
L4-Selbstanwendung als Beschreibung zu L4-Selbstanwendung als
beobachtbarer Handlung.

Die Verum-seitige Operationalisierung der Behebungen dieser sieben
Defekte liegt in zwei Schichten:

- **Typsystem-Schicht** — Typen in `core/architecture/types.vr`
  (gespiegelt in `crates/verum_kernel/src/arch.rs`):
  `ExecutabilitySense`, `CognitiveSubstrate`, `FormalAnchoring`,
  `CveThresholdK`, `CveThresholdV`, `CveThresholdE`, `Purpose`,
  `ArchitecturalDefect`, `DefectKind`, `Resolution`.
- **Anti-Pattern-Schicht** — Einträge `AP-037`, `AP-038`, `AP-039` des
  kanonischen 46-Muster-Rosters für Zweck-, Substrat- und
  Verankerungs-Offenlegung (`AP-033`..`AP-036` decken Zitations-,
  Hypothesen-, Interpretations- und Beobachter-Impersonations-Hygiene ab,
  und `AP-040` schließt die offene Invariante 4 in §7 unten).

## 5. Wie ein neuer Defekt registriert wird {#5-how-a-new-defect-gets-registered}

Das Verfahren spiegelt Spezifikation §20.4:

1. **Beobachten.** Ein Reviewer oder externer Forscher demonstriert
   einen Fall, in dem das Prinzip der Architektur (a) systematisch ein
   Artefakt ablehnt, das sich in der Praxis als reif erwiesen hat, (b)
   ein Artefakt in den Reifestatus zulässt, das sich nachträglich als
   instabil erwiesen hat, oder (c) einen Zwischenschicht-Leak erzeugt,
   der durch die aktuelle Schichtung unaufgelöst bleibt.
2. **Dokumentieren.** Den `ArchitecturalDefect`-Record mit dem
   Zeugen-Artefakt, dem Anwendungskontext sowie dem beobachteten und
   erwarteten Ergebnis ausfüllen.
3. **Triagieren.** Das meta-methodologische L3-Review klassifiziert den
   Defekt: Liegt er im Architekturgesetz selbst (L4-Revision
   erforderlich) oder in der Methodik seiner Anwendung
   (L2-Verfeinerung ausreichend)? Das Feld `proposed_resolution` hält
   das Urteil fest.
4. **Auflösen.** L4-Revisionen landen in einer neuen öffentlichen
   Version des Architekturdokuments. L2-Verfeinerungen landen in der
   Methodik-Schicht (der `architecture-types/*.md`-Dokumentation auf
   dieser Website, den `check_*`-Prädikaten von `verum_kernel` usw.),
   ohne den Spezifikationstext anzutasten.
5. **Pinnen.** Jede Auflösung wird durch einen seitenübergreifenden
   Pin-Test (Kernel ↔ Verum) festgepinnt, der stillen Drift zwischen
   dem Text der Architektur und der operationalen Implementierung
   verhindert.

## 6. Selbstanwendung — die Chronik der Chronik {#6-self-application-the-chronicle-s-chronicle}

Die Chronik der Architekturrevisionen ist selbst ein
Architektur-Artefakt, das der Evolution unterliegt. Der
seitenübergreifende Test
[`pin_architectural_defect_format`](../cross-side-pin.md)
verifiziert, dass das kanonische Format über Versionen hinweg stabil
bleibt; das Format selbst ist L4-revisibel, jedoch nur durch einen
dokumentierten Chronikeintrag.

Dies schließt die Rekursion: Der Evolutionsmechanismus der Architektur
evolviert durch sich selbst, mit einem dokumentierten Verfahren, ohne
externe Autorität. Die emergente Eigenschaft ist **Antifragilität unter
Kritik** — jedes veröffentlichte Audit, jede adversariale
Angriffsanalyse, jedes externe Review fließt in die Chronik zurück und
stärkt die Architektur, statt sie zu verdrängen.

## 7. Offene Invarianten und anerkannte Einschränkungen {#7-open-invariants}

Das Architekturrevisions-Verfahren operiert über einer verfolgten Menge
**offener Invarianten** — expliziter Einschränkungen und aufgelöster
Befunde, die neben der aktuellen Formulierung jeweils mit ihrer konkreten
Disposition festgehalten werden.

### Offene Invariante 1 — Wortlaut der V-Achse beim Postulat `[P]` {#open-invariant-1}

Spezifikation §3.5 beschreibt `[P]` als „C akzeptiert, V abwesend, E
akzeptiert“, während die operationale Lesart (gespiegelt in
`Lifecycle.Postulate(citation)` / `verum_kernel::arch::Lifecycle::Postulate`
und dargestellt in
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
die V-Achse als **an eine externe vertrauenswürdige Basis delegiert**,
nicht als abwesend behandelt. Beide Lesarten stimmen operational überein
— die Zitation IST das externe V —, während sich der Wortlaut zwischen
„intern abwesend“ und „extern“ unterscheidet. **Auflösung:** Die
Dokumentation verwendet durchgehend „externes V“; die operationale
Semantik ist eindeutig.

### Offene Invariante 2 — E-Achse der Definition „trivial ausführbar“ {#open-invariant-2}

Spezifikation §3.5 beschreibt `[D]` als „E vorhanden“; `seven-symbols.md`
gibt dies als „im trivialen Sinn ausführbar — Definitionen reduzieren auf
sich selbst“ wieder. Beide sind äquivalent: Der E-Zeuge einer Definition
ist der Typ selbst. **Auflösung:** konsistent über Spezifikation und
Implementierung hinweg; kein Defekt.

### Offene Invariante 3 — Wortlaut des Universalanspruchs vs. substratbegrenzte Zone {#open-invariant-3}

Spezifikation §22 erklärt CVE zum „universellen Architekturgesetz des
Knowledge Engineering“; Spezifikation §1.5 begrenzt die CVE-Zone auf
das analytisch-dekompositionale Substrat. **Auflösung:** „universell“
in Spezifikation §22 liest sich als „anwendbar auf jedes Artefakt, das
eine explizite Artikulation zulässt“; nicht-artikulierbare
Meisterschaft liegt durch Konstruktion außerhalb der CVE-Zone. Die
Grenze wird durch
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
operationalisiert und über die
[Substrat-Offenlegung](./overview.md#substrate-disclosure) offengelegt.
Kein Defekt; die Begrenzung ist explizit.

### Offene Invariante 4 — Selbstreferenzdisziplin der Artikulationshygiene (aufgelöst) {#open-invariant-4}

**Hintergrund:** Spezifikation §16 formalisiert „niemals Selbst-X, immer
Operator + Fixpunkt“ als Regel der Artikulationshygiene. Ursprünglich
deckten `AP-006 RegisterMixing` und `AP-036 ObserverImpersonation`
Registerkollisionen ab, ohne eine dedizierte Prüfung, die auf ein
selbstreferenzielles `Shape` ohne Operator-Zeugen feuert.

**Auflösung:** Offene Invariante 4 ist durch erstklassige Typen und ein
dediziertes Anti-Pattern auf beiden Seiten geschlossen:

1. **`FixpointClass`** — Klassifikator der universellen Eigenschaft
   eines Fixpunktsatzes, der Record
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   mit drei Komponenten-Enums (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) und vier Smart-Konstruktoren
   (`fixpoint_class_banach`, `fixpoint_class_tarski`,
   `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`). Siehe
   [Artikulationshygiene §8.1](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — Record `{ operator, fixed_point,
   fixpoint_class }`, der das Paar aus Operator + Fixpunkt als
   erstklassige deklarierte Eigenschaft bündelt.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — bündelt den Zeugen neben `purpose`, `substrate`, `anchoring` und
   `e_sense`.
4. **`AP-040 SelfReferenceWithoutOperator`** — Kernel-Prädikat
   (`check_self_reference_without_operator`), das feuert (`Error` im
   Strict-Modus, sonst `Warning`), wenn `ctx.self_module_path`
   angegeben ist und das `Shape` des Cogs ein Selbst-X-Muster aufweist
   (`self_path` in `composes_with`, `Read`/`Write`-Ressourcen-Tags oder
   `CustomCapability`-Tags in `exposes`/`requires`), während
   `declarations.self_reference` gleich `Maybe.None` ist. (Wenn
   `ctx.self_module_path` leer ist, gibt das Prädikat `None` zurück;
   die Verdrahtung von `self_module_path` in `phase_ats_v`,
   `verum arch check` und `verum audit --arch-corpus` wird getrennt
   vom Kernel-Prädikat und der Probe verfolgt.)
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   Kernel-Entlastungsbrücke in `core/architecture/anti_patterns.vr`.

Der Abschluss befördert §16 von einem informellen Review-Protokoll zu
einer typisierten L4-Architektureigenschaft im Kernel-Katalog und in der
Probe-Suite. Siehe:

- [`AP-040`-Eintrag](../anti-patterns/articulation.md#ap-040) für das
  Prädikat, den Erkennungsbereich und das Abhilferezept.
- [Artikulationshygiene §8](./articulation-hygiene.md#self-reference-spec)
  für die Operator+Fixpunkt-Disziplin und ausgearbeitete Beispiele.
- Kernel-Seite: `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` und
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Seitenübergreifende Pins: `pin_fixpoint_class_four_canonical` und
  `pin_self_reference_witness_format` in
  `crates/verum_kernel/tests/k_arch_v_alignment.rs`.

### Offene Invariante 5 — L5-Regenerierbarkeit ohne explizites Prädikat {#open-invariant-5}

Spezifikation §6.6 führt „Regenerierbarkeit“ (Korpus aus Primitiven +
Inferenzregeln wiederherstellbar) als tragende L5-Eigenschaft auf.
`verum audit --bundle` gibt Ausführungsdiagnosen aus
(`l4_load_bearing: false`) und wertet kein Prädikat für die
**Regenerierbarkeit des Gesamtkorpus** aus. **Auflösung:** zurückgestellt.
Die Umwandlung der Regenerierbarkeit in ein ausführbares Prädikat
erfordert die eindeutige Spezifikation der Primitivmenge und der
Inferenzregeln; sie bleibt als `ArchitecturalDefect` mit
`kind: DefectKind.OtherDefect("regenerability predicate not yet operational")`
und `proposed_resolution: Resolution.L2Refinement` verfolgt.

### Offene Invariante 6 — Konvention für Szenarien im Konditionalmodus {#finding-r6}

Spezifikation §21 verwendet gemäß Defekt 7 oben den Konditionalmodus
(„Falls Domäne X entsteht, erfordert ihr CVE-Abschluss Y“). Der Compiler
erzwingt keinen grammatischen Modus für Prosadokumentation; ein Autor,
der Vorhersagen im Indikativ schreibt, verstößt gegen die
Schreibkonvention der Spezifikation, ohne ein Anti-Pattern auszulösen.
**Auflösung:** bewusst. Die Konditionalmodus-Disziplin aus §21 ist eine
redaktionelle Konvention für Spezifikationen, kein prüfbares
architektonisches Prädikat über Benutzercode.

Diese sechs Einträge bilden die **offene Invarianten-Oberfläche** der
Architektur. Reife Wissenssysteme führen eine explizite Chronik von
Angriffen, Defekten und Antworten — einheitlich eine Instanz desselben
Prinzips: **Halte die Geschichte der Kritiken am Artefakt und der
Antworten darauf fest**.

## 8. Querverweise {#8-cross-references}

Relationsmarker gemäß der in
[three-axes §5](./three-axes.md#5-cross-references) eingeführten
Konvention:

- *Rahmen:* [CVE-Übersicht](./overview.md) — universelles
  CVE-Architekturgesetz (diese Seite zeichnet seine Evolution nach).
- *Verfeinerung:* [Artikulationshygiene](./articulation-hygiene.md) —
  L6-Registerverbotsdisziplin, die das CVE-AH-Band operationalisiert.
- *Operationalisierung:* [Anti-Pattern-Katalog — CVE-Artikulationshygiene-Band](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — acht konkrete Anti-Patterns, die die tragenden Primitive der
  Architektur umsetzen (Zitationshygiene, Hypothesenreifung,
  Interpretation im reifen Korpus, Beobachter-Impersonation,
  grenzenloses Audit, implizites Substrat, Verankerungsüberdehnung,
  Selbstreferenz ohne Operator+Fixpunkt).
- *Operationalisierung:* [Adversariale Bedrohungsmodellierung — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — Schließungen von Angriffsvektoren gegen die CVE-AH-Primitive.
- *Pin:* [Seitenübergreifende Pin-Disziplin](../cross-side-pin.md) —
  Invariante, die Spezifikation, Verum-Oberfläche und
  Kernel-Implementierung ausgerichtet hält.
