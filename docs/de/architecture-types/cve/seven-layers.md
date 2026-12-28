---
sidebar_position: 5
title: "CVE — sieben Schichten (L0 .. L6)"
description: "Dieselben drei CVE-Fragen liefern auf Objekt-, Beweis-, Methoden-, Grundlagen-, Form-, Kommunikations- und Rahmenebene unterschiedliche Antworten. Die Sieben-Schichten-Stratifizierung organisiert die Audit-Gates von Verum."
slug: "/de/docs/architecture-types/cve/seven-layers"
locale: "de"
canonicalId: "architecture-types/cve/seven-layers"
canonicalSha256: "d907d5cf43c9d317"
---

# CVE — sieben Schichten (L0 .. L6) {#cve-seven-layers-l0-l6}

## Dokument-CVE-Selbstanwendung {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "stratification of CVE application into seven layers + Verum-to-spec mapping",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definition der Sieben-Schichten-Stratifizierung
(die Schichten werden hier definiert; eine Revision erfolgt über die
[Chronik der Architekturrevisionen](./architectural-revisions.md)).

Der CVE-Rahmen stellt drei Fragen: *konstruktiv? verifizierbar?
ausführbar?* Stellt man diese Fragen an *dasselbe Artefakt* auf
unterschiedlichen Abstraktionsebenen, erhält man unterschiedliche Antworten —
und die Schichten müssen strikt auseinandergehalten werden, um
Kategorienfehler zu vermeiden.

Die Stratifizierung hat operative Bedeutung: Eine CVE-Abschlussprüfung
auf einer Schicht verwendet einen anderen Werkzeugsatz als auf einer
anderen. Das **Vermischen von Schichten** ist eine typische Quelle schwer
fassbarer Fehler, die sich in der Unklarheit darüber verbergen, *auf
welcher Ebene* eine Aussage angesiedelt ist. Die Sieben-Schichten-Menge ist
ein **Arbeitssatz**, der eine saubere Trennung zwischen den
Artefakttypen herstellt, die jedes operative Werkzeug adressiert; gröbere
Stratifizierungen vermischen Werkzeugklassen innerhalb einer Schicht,
feinere Stratifizierungen erzeugen schichtübergreifende Duplikate. Die
Wahl ist operativ, nicht dogmatisch; eine Revision der Schichtenanzahl
wird über die [Chronik der Architekturrevisionen](./architectural-revisions.md)
registriert, wenn systematische Beobachtungen zeigen, dass die aktuelle
Stratifizierung schichtübergreifende Lecks oder Werkzeugduplikation
hervorruft.

Verum stratifiziert die Anwendung von CVE in **sieben Schichten**,
L0 bis L6. Jedes Audit-Gate zielt auf eine bestimmte Schicht;
`verum audit --bundle` orchestriert konfigurierte Gates und zeichnet
Ausführungsdiagnosen je Gate auf, ohne schichtspezifische Verpflichtungen
zu vermengen (siehe §9 unten).

Diese Seite legt die sieben Schichten dar, erläutert, was jede Schicht
fragt, und benennt das jeweilige Audit-Gate pro Schicht.

## 1. Die sieben Schichten im Überblick {#1-the-seven-layers-at-a-glance}

| Schicht | Gegenstand der CVE-Frage | Beispielfrage |
|---|---|---|
| **L0** | Das Objekt selbst — Code, Wert, Theoremaussage | „Ist `add(2, 3) = 5` C-V-E?“ |
| **L1** | Der Beweis — der Beweisterm oder das Zertifikat | „Ist der *Beweis* von `add(2, 3) = 5` C-V-E?“ |
| **L2** | Die Beweismethode — die Taktik / Verifikationsstrategie | „Ist die verwendete *Taktik* C-V-E?“ |
| **L3** | Die Grundlage der Beweismethode — die Metatheorie | „Ist ZFC + 2-inacc C-V-E?“ |
| **L4** | Die Architekturform, die den Beweis trägt | „Ist die `Shape` des Cogs C-V-E?“ |
| **L5** | Die Kommunikation des Beweises an einen Leser | „Ist der Audit-Bericht C-V-E?“ |
| **L6** | Der Rahmen selbst — CVE angewendet auf CVE | „Ist CVE C-V-E?“ |

Jedes Audit-Gate besitzt eine Schicht. Das Verdikt eines Gates mit
Gates auf anderen Schichten ohne Normalisierung zu kombinieren, ist ein
Kategorienfehler.

## 2. L0 — das Objekt {#2-l0-the-object}

**Gegenstand:** das Artefakt, dessen Korrektheit auf dem Spiel steht —
ein Funktionsrumpf, ein Wert, eine Theoremaussage, eine
Konfigurationskonstante.

**C-Frage:** Besitzt das Artefakt einen Konstruktor — gibt es ein
Verfahren, das es erzeugt?

**V-Frage:** Besitzt das Artefakt eine Prüfung — gibt es ein Verfahren,
das es verifiziert?

**E-Frage:** Reduziert sich das Artefakt auf lauffähigen Code?

**Audit-Gate auf dieser Schicht:** `verum check` und `verum verify`
arbeiten auf L0. Der Typprüfer bestätigt C; die formale
Verifikations-Engine prüft V; der AOT-Compiler bestätigt E.

**Beispiel:** eine mit `@verify(formal)` annotierte Funktion in einem
Cog zur Zahlungsabwicklung. L0 fragt: *Ist diese Funktion konstruktiv
definiert, formal prüfbar und AOT-kompilierbar?* Der Compiler beantwortet
alle drei Fragen.

## 3. L1 — der Beweis {#3-l1-the-proof}

**Gegenstand:** nicht das Artefakt, sondern sein Beweis — der
Beweisterm, das Beweiszertifikat, der Entladezeuge des Kernels.

**C-Frage:** Besitzt der Beweis einen konstruktiven Beweisterm?

**V-Frage:** Ist der Beweisterm erneut prüfbar?

**E-Frage:** Reduziert sich der Beweisterm auf ein (typischerweise
wirkungsfreies) Berechnungsartefakt?

**Audit-Gate auf dieser Schicht:** `verum audit --kernel-recheck`
durchläuft jedes kernel-nachprüfbare Element in der Projekt-Modulmenge
und prüft dessen Beweisterm gegen die vertrauenswürdige Basis erneut.

**Warum sich diese Schicht von L0 unterscheidet:** Eine Funktion kann
korrekt sein (L0), ohne dass ein expliziter Beweis mitgeliefert wird
(L1). Eine Funktion kann einen Beweis besitzen (L1 C-positiv), den der
Kernel nicht erneut prüft (L1 V-abwesend).

## 4. L2 — die Beweismethode {#4-l2-the-proof-method}

**Gegenstand:** *wie* der Beweis erzeugt wurde — die Taktik, das
Verifikations-Backend oder die Synthesesuche.

**C-Frage:** Ist die Taktik konstruktiv?

**V-Frage:** Ist die Ausgabe der Taktik unabhängig von der konkreten
Such-Engine erneut prüfbar?

**E-Frage:** Wird die Taktik ausgeführt?

**Audit-Gate auf dieser Schicht:** `verum audit --kernel-soundness`
prüft Regel-Listen-Drift und erzeugt abstrakte Regelmodelldateien für
**Coq** (`kernel_soundness.v`) und **Lean 4** (`KernelSoundness.lean`)
unter `target/audit-reports/kernel-soundness/` (separates
`--external-prover-replay` steuert externe Beweiser an);
`verum smt-stats` liest die von `verum build` persistierte
Sitzungs-Routing-Telemetrie (`smt-stats.json`) (die Unterbefehle
`check` und `verify` rufen `smt_stats::persist_stats` derzeit nicht auf)
und meldet Zielzahlen, Ergebnisse, anonymisierten Strategie-Dispatch
(`Single-engine routing`, `Parallel (thorough)`, `Cross-validated`) sowie
Aufschlüsselungen pro Theorie.

**Warum sich diese Schicht von L1 unterscheidet:** Ein Beweiszertifikat
(L1) kann unabhängig davon erneut prüfbar sein (L1 V-positiv), ob das
ursprüngliche Verifikations-Backend (L2 E-positiv) noch verfügbar ist.
Ändert sich das Such-Backend, bleibt das L1-Verdikt unberührt, während
sich das L2-Verdikt ändert.

## 5. L3 — die Metatheorie {#5-l3-the-meta-theory}

**Gegenstand:** die metatheoretische Grundlage, unter der die
Beweismethode korrekt (sound) ist — ZFC, ZFC + N unerreichbare
Kardinalzahlen, HoTT usw.

**C-Frage:** Ist die Metatheorie selbst konstruktiv (z. B. CIC) oder
klassisch (z. B. ZFC + LEM)?

**V-Frage:** Ist die Konsistenz der Metatheorie aus einem stärkeren
System heraus beweisbar?

**E-Frage:** Lässt die Metatheorie eine Programmextraktion zu?

**Audit-Gate auf dieser Schicht:** `verum audit --reflection-tower`
inspiziert die vier benannten Reflexionsstufen (`Base`,
`StableUnderUniverseAscent`, `BoundedByOneInaccessible`,
`AbsoluteBoundaryEmpty`) und gibt strukturelle Diagnosen aus
(`proof_status: "structural_only"`, `load_bearing: false`, null
Beweisentladungen — Theorembeweise erfordern aussagegebundenes Replay).
`verum audit --framework-axioms` zählt jede `@framework(...)`-Zitation
externer Korpora auf.

**Warum sich diese Schicht von L2 unterscheidet:** Eine Taktik (L2)
kann intern LEM verwenden; die Korrektheit von LEM ist eine L3-Frage
(lässt die Metatheorie dies zu?), keine L2-Frage (wird die Taktik
ausgeführt?).

## 6. L4 — die Architekturform {#6-l4-the-architectural-shape}

**Gegenstand:** die `@arch_module(...)`-`Shape` des Cogs — seine
Capabilities, sein Lebenszyklus, seine Grundlage, seine Stufe, sein
Stratum und seine CVE-Deklarationen.

**C-Frage:** Ist die `Shape` konstruktiv realisiert?

**V-Frage:** Akzeptiert der Architektur-Typprüfer die `Shape` gegenüber
dem Rumpf?

**E-Frage:** Lässt sich die `Shape` zur Compilezeit sauber ohne
Laufzeitartefakte auslöschen?

**Audit-Gates auf dieser Schicht:**

- `verum audit --arch-discharges` dispatcht die 20 ATS-V-Kernel-Intrinsics
  in `audit.rs` (entsprechend dem 28 Einträge umfassenden
  `ARCH_CLAIMS`-Register und dem 46-Muster-Katalog `AP-001`..`AP-046`).
- `verum audit --arch-corpus` und die Compiler-Phase `phase_ats_v` prüfen
  annotierte Cogs im gesamten Projekt gegen die verdrahtete Teilmenge
  des 46-Muster-Katalogs (Deklarationen pro Cog, abgeleitete
  Capabilities, Mount-Kanten-Zyklen, Peer-Grundlagen-/Lebenszyklus-Prüfungen
  und Regeln zur Beweis-Aufrichtigkeit; nicht verdrahtete Kernel-Prädikate
  werden weiterhin über `arch_probe` und Kernel-Tests ausgeführt).
- `verum audit --counterfactual` führt die kontrafaktische
  Korrektheits-Testbatterie mit fünf Einträgen über die
  11-Metriken-Baseline aus.
- `verum audit --adjunctions` verifiziert die vier kanonischen
  Erkenner für Refactoring-Adjunktionen.

**Warum L4 eigenständig ist:** Auf L4 treffen die architektonischen
Verpflichtungen auf den Cog-Rumpf. Das Bestehen struktureller
L4-Prüfungen bestätigt, dass deklarierte Shapes und Anti-Pattern-Prädikate
übereinstimmen — es entlädt keine L0-/L1-Theorembeweisverpflichtungen,
und `verum audit --bundle` setzt explizit `l4_load_bearing: false`
(siehe §9 unten).

## 7. L5 — die Kommunikation {#7-l5-the-communication}

**Gegenstand:** wie das Verdikt an einen Leser kommuniziert wird — die
Audit-JSON-Ausgabe, der LSP-Hover-Text, die Diagnosemeldung.

**C-Frage:** Ist der Bericht konstruktiv erzeugbar?

**V-Frage:** Ist der Bericht selbstkonsistent (schemavalide, Felder
kreuzreferenziert)?

**E-Frage:** Ist der Bericht in dem Sinne ausführbar, dass er von
nachgelagerten Werkzeugen geparst werden kann?

**Audit-Gate auf dieser Schicht:** Jeder Audit-Unterbefehl gibt einen
versionierten JSON-Bericht unter `target/audit-reports/` aus;
nachgelagerte Konsumenten dispatchen anhand des expliziten Felds
`schema_version` und der Beweisautoritätsfelder jedes Berichts.

**Warum diese Schicht wichtig ist:** Ein Projekt kann seine L4-Prüfungen
bestehen und dennoch inkonsistentes Audit-JSON erzeugen (fehlende Felder,
weggefallene Geltungsbereichs-Qualifizierer). L5 fängt Berichts- und
Schemafehler statt Objektebenenfehler ab.

## 8. L6 — der Rahmen selbst {#9-l6--the-frame-itself}

**Gegenstand:** CVE angewendet auf CVE. *Ist das CVE-Framework C-V-E?*

**C-Frage:** Lässt sich das Framework in Code realisieren? (Ja — Verums
`Lifecycle`-Summentyp, der Audit-Dispatcher, der Gate-Runner.)

**V-Frage:** Lässt das Framework eine erneute Prüfung zu? (Ja —
seitenübergreifende Pin-Tests prüfen die Ausrichtung von Varianten,
Glyphen und Helfern zwischen `core/architecture/*.vr` und
`crates/verum_kernel/src/arch*.rs`.)

**E-Frage:** Ist das Framework ausführbar? (Ja — jedes Audit-Gate ist
ein ausführbarer Unterbefehl.)

**Governance auf dieser Schicht:** L6-Registerverbote dienen als
Artikulations-Prüfkriterien über Audit-Behauptungen und Chroniken, auf
Typsystemebene ergänzt durch das CVE-Artikulationshygiene-Band
(`AP-033`..`AP-040`). `verum audit --bundle` führt konfigurierte
Ausführungsdiagnosen aus (`l4_load_bearing: false`) und implementiert
keinen automatisierten universellen L6-Selbstanwendungsbeweis (siehe
[Artikulationshygiene §3](./articulation-hygiene.md#3-the-l6-audit-gate)).

## 9. Die Aussage zur L4-Tragfähigkeit {#9-the-l4-load-bearing-claim}

Die sieben Schichten beschreiben getrennte Verpflichtungen; ein
erfolgreicher Prozess-Exit entlädt sie nicht. `verum audit --bundle` gibt
laufgebundene Ausführungsdiagnosen aus und setzt `l4_load_bearing` auf
false. Es importiert weder Altartefakte als aktuellen Nachweis noch
beweist es eine universelle Aussage über alle Korpusschichten. Die
Beweiszulassung erfordert die exakte Aussage, die Annahmen und einen
geprüften Zeugen für jede Verpflichtung. Siehe
[natives Replay](../../tooling/native-proof-replay.md).

## 10. Warum überhaupt eine Stratifizierung? {#10-why-a-stratification-at-all}

Ein naheliegender Einwand lautet: *„Wenn jede Schicht dieselben drei
Fragen stellt, warum nicht alles auf eine Ebene abflachen?“* Die Gründe:

1. **Unterschiedliche Verdikte auf unterschiedlichen Schichten.** Eine
   Funktion kann auf L0 korrekt (sound) sein (der Rumpf stimmt), während
   auf L1 ein nachgeprüftes Beweiszertifikat fehlt. Ein Abflachen würde
   diese Unterscheidung zerstören.
2. **Unterschiedliche Gates auf unterschiedlichen Schichten.** Ein- und
   Ausgabe jedes Gates sind schichtspezifisch. Ein abgeflachter Rahmen
   wüsste nicht, wie `--kernel-recheck` (L1) mit `--arch-discharges` (L4)
   zu kombinieren wäre.
3. **Unterschiedliche Zuständigkeiten auf unterschiedlichen Schichten.**
   L0 liegt in der Verantwortung des Entwicklers; L1 in der des
   Verifizierers; L3 in der der Metatheorie; L6 in der des
   Framework-Designers. Ein Abflachen würde Verantwortlichkeiten
   vermengen.

Wie in der Einleitung erwähnt und in
[Defekt 6 der Chronik der Architekturrevisionen](./architectural-revisions.md#first-entry)
festgehalten, ist die Sieben-Schichten-Stratifizierung ein operativer
**Arbeitssatz** statt Dogma: Sie hält diese Werkzeugklassen und
Zuständigkeiten sauber getrennt, und die Anzahl der Schichten bleibt
über die Chronik revisibel, falls systematische schichtübergreifende
Lecks oder Werkzeugduplikationen beobachtet werden.

## 11. Abbildung auf die universelle CVE-Architekturstratifizierung {#11-mapping-to-the-universal-cve-architecture-stratification}

> **Abschnittsdeklarationen.** `FormalAnchoring`:
> `CurryHowardLawvere` — die universelle Stratifizierung ist in
> CHL-kategorialen Begriffen formuliert. `Substrate`:
> `AnalyticDecompositional`. `Lifecycle`: `[D]` Definition
> (definiert die Abbildung; kein Theorem).

Verums oben dargestellte sieben Schichten sind eine **operative
Verfeinerung** der universellen Sieben-Schichten-CVE-Architekturstratifizierung.
Die universelle Stratifizierung, die auf jedes Wissenssystem anwendbar
ist (mathematische Theorien, wissenschaftliche Korpora, Rechtssysteme,
neuronale Architekturen), unterscheidet sieben Objektklassen nach ihrer
Abstraktionsebene:

| Universelle CVE-Schicht | Objektklasse | Was hier angesiedelt ist |
|---|---|---|
| **CVE-L0 — Objekt** | konkrete Aussagen mit Sachgehalt | Theoreme, Definitionen, ausführbare Programme mit geprüften Spezifikationen, physikalische Modelle mit angegebenen Vorhersagen, geltende Gesetze, trainierte Modelle mit festen Gewichten |
| **CVE-L1 — Metasprache** | Aussagen ÜBER L0-Objekte | Metatheoreme (Gödel, Tarski, Lawvere), Klassifikationen formaler Systeme, No-Go-Theoreme, Theoreme über die Grenzen algorithmischen Lernens |
| **CVE-L2 — Methodologisch** | Protokolle zur Erzeugung von L0/L1 | die [siebensymbolige Statustaxonomie](./seven-symbols.md), Artikulationshygiene, Disziplin des deklarierten Zwecks, Code-Review-Protokolle, Peer-Review-Standards |
| **CVE-L3 — Metamethodologisch** | Disziplin zum Aufbau von L2 | Architekturrevisionsverfahren, die Chronik der Revisionen, antizipatorische Spezifikationen für noch nicht existierende Disziplinen |
| **CVE-L4 — Architektonisch** | die formale Verankerung von CVE selbst | [Curry-Howard-Lawvere](./overview.md#anchoring-disclosure), Yoneda-Invarianz, parallele Domänenverankerungen (Automatentheorie, Regelungstheorie, verteilte Protokolle, funktionale Systeme, institutionelles Design) |
| **CVE-L5 — Strukturell** | Invarianten auf Korpusebene | Regenerierbarkeit, Antifragilität, Minimalität, stratifizierter Zugriff, die Audit-Chronik als Korpuseigenschaft |
| **CVE-L6 — Antiphilosophisch** | strukturelle Registerverbote | Onto-Deklarationen, traditionelle Berufungen als Rechtfertigungen, phänomenologische Berufungen, autoritative Berufungen, interpretative Gesten (siehe [Artikulationshygiene](./articulation-hygiene.md)) |

Die beiden Stratifizierungen sind **kompatible Verfeinerungen**
desselben Architekturgesetzes:

| Verum-Schicht | Universelle CVE-Schicht, in der sie operiert | Beziehung |
|---|---|---|
| Verum L0 (das Objekt — Code, Wert, Theoremaussage) | CVE-L0 | Verfeinerung konkreter Aussagen |
| Verum L1 (der Beweisterm / das Zertifikat) | CVE-L0 | Verfeinerung konkreter Aussagen (auch der Beweis ist ein Objekt) |
| Verum L2 (die Beweismethode — Taktik / Verifikationsstrategie) | CVE-L2 (methodologisch) | Verums Taktik IST ein methodologisches Protokoll |
| Verum L3 (die Metatheorie) | CVE-L4 (architektonisch) | die Metatheorie ist Teil der formalen Verankerung |
| Verum L4 (die Architekturform) | CVE-L4 (architektonisch) | Namensübereinstimmung: Verums Form ist das operationalisierte Architekturgesetz |
| Verum L5 (der Audit-Bericht) | CVE-L5 (strukturell) | der Bericht IST ein strukturelles Artefakt auf Korpusebene |
| Verum L6 (der Rahmen selbst) | CVE-L6 (antiphilosophisch) | Namensübereinstimmung: Selbstanwendung von CVE auf sich selbst |

Beide Stratifizierungen richten sich auf L4 als der Schicht der
*Architekturform* aus; Architekturdiagnosen je Gate melden
L4-Shape-Prüfungen getrennt vom L0-/L1-Beweis-Replay, und
`verum audit --bundle` behält `l4_load_bearing: false` bei, sodass
Diagnosezusammenfassungen niemals mit formalen Beweisen verwechselt
werden. Abweichungen an anderer Stelle sind Darstellungskonventionen,
keine architektonischen Widersprüche.

Für die meiste Entwicklungsarbeit in Verum bildet die lokale
Stratifizierung das operative Vokabular; für domänenübergreifende
CVE-Architekturarbeit (z. B. die Anwendung von CVE auf ein
Nicht-Verum-Wissenssystem) ist die universelle Abbildung kanonisch.

## 12. ATS-Vs eigene Teilschichten L0..L7 — Klarstellung {#12-ats-v-s-own-l0-l7-sub-layers-clarification}

ATS-V verwendet *interne Teilschichten* L0..L7 (z. B. L0
Architekturprimitive, L1 Annotationen auf Cog-Ebene, L2
Cog-übergreifende Prüfungen, L3 Katalogmuster, ...), um seine eigene
Implementierung zu strukturieren. Diese Teilschichten liegen
*vollständig innerhalb* von CVE-L4 — sie bilden eine
Implementierungsgranularität für die Schicht der Architekturform.

Die Namensüberschneidung wird durch ein Präfix disambiguiert:

- Bei Bezug auf den universellen CVE-Rahmen wird `CVE-Ln`
  vorangestellt: CVE-L0, CVE-L4, CVE-L6.
- Bei Bezug auf den Verifikations-Stack von Verum (die primäre
  Stratifizierung dieser Seite) wird `Verum-Ln` vorangestellt:
  Verum-L0, Verum-L4 (entspricht namentlich CVE-L4).
- Bei Bezug auf die interne Organisation von ATS-V (Teilschichten
  innerhalb von Verum-L4 = CVE-L4) wird `ATS-V-Ln` vorangestellt:
  ATS-V-L0, ATS-V-L4.

Dokumentation, welche die Konventionen ohne Präfix vermischt, ist ein
Kandidat für die L6-Prüfung der Artikulationshygiene —
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
im CVE-Artikulationshygiene-Band (`CveAh`).

## 13. Querverweise {#13-cross-references}

Relationsmarker gemäß der in
[Drei Achsen §5](./three-axes.md#5-cross-references) eingeführten
Konvention:

- *Rahmen:* [CVE-Überblick](./overview.md) — universelles
  CVE-Architekturgesetz.
- *Rahmen:* [Drei Achsen](./three-axes.md) — die C/V/E-Achsen, welche
  diese Stratifizierung organisiert.
- *Verfeinerung:* [Sieben Konfigurationen](./seven-configurations.md)
  — Wahrheitstabelle, die dieselben Achsen spezialisiert.
- *Verfeinerung:* [Sieben kanonische Symbole](./seven-symbols.md)
  — Glyphentaxonomie, die dieselben Achsen spezialisiert.
- *Spezialisierung:* [Artikulationshygiene](./articulation-hygiene.md)
  — CVE-L6-Disziplin der Registerverbote auf der obersten Schicht.
- *Operationalisierung:* [Audit-Protokoll](../audit-protocol.md)
  — Gate-Runner, der Diagnosen über Schichten hinweg kombiniert.
