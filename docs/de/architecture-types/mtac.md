---
sidebar_position: 12
title: "Modal-Temporaler Architekturkalkül (MTAC)"
description: "Schließen darüber, WANN Architekturentscheidungen getroffen werden, WER sie beobachtet und unter WELCHER Modalität sie gelten. Sechs Modaloperatoren, fünf Beobachterrollen, sechs Anti-Patterns."
slug: "/de/docs/architecture-types/mtac"
locale: "de"
canonicalId: "architecture-types/mtac"
canonicalSha256: "25f5111d951d49d6"
---

# Modal-Temporaler Architekturkalkül (MTAC) {#modal-temporal-architectural-calculus-mtac}

Statische architektonische Typisierung beantwortet, *was genau jetzt
zulässig ist*. Reale Systeme benötigen jedoch auch Antworten auf
*wann wurde das entschieden?*, *wer hat es gesehen?* und *unter welcher
Modalität gilt es?*. Der **Modal-Temporale Architekturkalkül (MTAC)**
ist ATS-Vs Erweiterung in Richtung Zeit, Beobachterrollen und modaler
Qualifizierung.

MTAC fügt Primitive hinzu, mit denen der statische Prüfer eine *neue
Klasse* von Anti-Patterns durchsetzt — Defekte, die eher das *Wann* und
*Durch wen* betreffen als das *Was*. Die sechs MTAC-Anti-Patterns
(AP-027 .. AP-032) sind in dieser Schicht angesiedelt.

Diese Seite behandelt die Primitive, die Modaloperatoren, die fünf
kanonischen Beobachterrollen und wie die Audit-Gates sie auswerten.

## 1. Warum eine temporal-modale Schicht? {#1-why-a-temporal-modal-layer}

Drei konkrete Fehlerklassen, die rein statische Typisierung nicht
erfassen kann:

### 1.1 Zeitliche Inkonsistenz {#1-1-temporal-inconsistency}

Eine architektonische Invariante hält über zwei abgetastete Zeitpunkte
hinweg nicht stand. Die deklarierten Eigenschaften des Cogs sind
zeitlich nicht stabil; was zum Zeitpunkt `t₀` wahr war, gilt zu `t₁`
nicht mehr.

Beispiel: Die Menge `requires` eines Cogs enthält zu Beginn einer
Sitzung `Read(Session)`, doch am Ende der Sitzung liest dasselbe Cog
`Persist(Session)` — die Invariante „dieses Cog liest nur flüchtigen
Zustand“ war bei `t₀` wahr und bei `t₁` falsch.

Dies ist [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Kontrafaktische Fragilität {#1-2-counterfactual-brittleness}

Ein Urteil ist unter einem kontrafaktischen Entscheidungstausch fragil.
Dasselbe Szenario mit einer einzelnen anderen Entscheidung kehrt das
Urteil um; die Architektur ist gegenüber kleinen Variationen in der
Entscheidungsfindung nicht robust.

Beispiel: „Das Audit besteht, wenn wir AES-256 wählen, schlägt aber
fehl, wenn wir AES-128 bei demselben Bedrohungsmodell wählen“ — das
Urteil ist fragil relativ zu einem Parameter, den das Bedrohungsmodell
als frei behandelt.

Dies ist [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Verletzung einer universellen Eigenschaft {#1-3-universal-property-violation}

Eine Eindeutigkeitsaussage über eine universelle Eigenschaft wird ohne
Eindeutigkeitszeugen aufgestellt. „Es existiert ein eindeutiges X, das P
erfüllt“ — ohne Vorlage des Zeugen ist die Aussage nicht verifizierbar.

Beispiel: Ein Cog behauptet „die Frobenius-Adjunktion besitzt eindeutige
Einheits- und Coeinheits-Zeugen für unsere Kategorie“, ohne die
natürlichen Transformationen vorzulegen.

Dies ist [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. Der MTAC-Primitivsatz {#2-the-mtac-primitive-set}

Verums Kernel liefert sieben MTAC-Primitive aus:

```verum
public type TimePoint is { value: Int };

public type Decision is {
    point:           TimePoint,
    by_observer:     Observer,
    proposition:     ArchProposition,
    modality:        ModalAssertion,
};

public type Observer is
    | Architect
    | Auditor
    | Developer
    | Operator
    | Adversary;

public type ModalAssertion is
    | Necessarily(prop: ArchProposition)        // □ P
    | Possibly(prop: ArchProposition)           // ◇ P
    | Before(point: TimePoint, prop: ArchProposition)
    | After(point: TimePoint, prop: ArchProposition)
    | Counterfactually(prop: ArchProposition)
    | Intentionally(prop: ArchProposition);

public type ArchProposition is
    | InvariantHolds(name: Text)
    | CapabilityGranted(cap: Capability)
    | LifecycleAt(stage: Lifecycle)
    | Composes(a: Text, b: Text);

public type ArchEvolution is {
    decisions: List<Decision>,
};

public type CounterfactualPair is {
    base:           ArchEvolution,
    counterfactual: ArchEvolution,
};

public type AdjunctionWitness is {
    left:  Text,
    right: Text,
    proof: Text,
};
```

Sieben Primitive — gemeinsam bilden sie das Vokabular, um auszudrücken:
*wann, durch wen, unter welcher Modalität*.

## 3. Das Fünf-Rollen-Beobachtersystem {#3-the-five-roster-observer-set}

MTACs fünf kanonische Beobachterrollen sind erschöpfend. Jede
Architekturentscheidung ist genau einer dieser Rollen zuzuordnen:

| Beobachter | Was er tut |
|------------|------------|
| **Architect** | Trifft Architekturentscheidungen auf oberster Ebene; legt die kanonische Shape-Richtlinie fest. |
| **Auditor** | Verifiziert Entscheidungen gegen das Audit-Protokoll; erstellt Abnahme-Chroniken. |
| **Developer** | Implementiert Code im Rahmen der Architektur; verfeinert Invarianten im Arbeitsbereich. |
| **Operator** | Betreibt das ausgelieferte System; beobachtet den Laufzeitzustand. |
| **Adversary** | Versucht, Invarianten zu verletzen; die Persona des Bedrohungsmodells. |

Die Rollen sind *kein* Berechtigungssystem — sie sind eine *narrative*
Disziplin. Eine Entscheidung mit der Markierung „by Operator“ lässt sich
von einer Entscheidung mit der Markierung „by Architect“ selbst dann
unterscheiden, wenn beide dieselbe Aussage behaupten; die Audit-Chronik
zeichnet auf, *wer* jede Entscheidung getroffen hat, sodass Gutachter
Verantwortlichkeit zuordnen können.

Fehlzuordnungen von Beobachterrollen werden vom CVE-AH-Band über
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
abgefangen, das auslöst, wenn Rolle A im Register von Rolle B behauptet —
etwa wenn eine Entscheidung auf Developer-Ebene ohne explizite
Hochstufung Architect-Autorität beansprucht. Zu unterscheiden von
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029): AP-029 löst
bei Architekturentscheidungen aus (behauptetes Refactoring ohne seine
inverse Adjunktion), AP-036 hingegen bei Prosa in Audit-Chroniken, wo
Beobachterregister und Aussageinhalt einander widersprechen.

## 4. Die sechs Modaloperatoren {#4-the-six-modal-operators}

Die sechs Modaloperatoren entsprechen einem kleinen Fragment der
Modallogik sowie zwei architekturdomänenspezifischen Operatoren:

| Operator | Lesart | Operationale Bedeutung |
|----------|--------|------------------------|
| `Necessarily(P)` (□P) | „P muss in jeder Welt gelten“ | Starke Invariante; tragend über alle Ausführungspfade hinweg. |
| `Possibly(P)` (◇P) | „P gilt in irgendeiner Welt“ | Erreichbarkeit; nützlich für „dieser Entwurf unterstützt X“. |
| `Before(t, P)` | „P gilt vor Zeitpunkt t“ | Zeitliche Präzedenz. |
| `After(t, P)` | „P gilt nach Zeitpunkt t“ | Zeitlicher Nachfolger. |
| `Counterfactually(P)` | „P würde unter der Kontrafaktualität gelten“ | Schlägt die Brücke zur [Engine für kontrafaktisches Schließen](./counterfactual.md). |
| `Intentionally(P)` | „P gilt per Entwurf“ | Unterscheidet beabsichtigte von zufälligen Eigenschaften. |

Die ersten vier stammen aus der Standard-Modallogik. Die letzten beiden
sind domänenspezifisch: `Counterfactually` integriert MTAC mit der
Engine für kontrafaktisches Schließen, und `Intentionally` unterscheidet
„bewusste Entwurfsentscheidung“ von „zufälliger Beobachtung“.

## 5. Der Diagnosekontext {#5-the-diagnostic-context}

Verums `DiagnosticContext` führt neben dem bestehenden Diagnosezustand
sieben MTAC-spezifische Felder:

| Feld | Was es verfolgt |
|------|-----------------|
| `current_observer` | Welcher Beobachter die Diagnose derzeit auslöst. |
| `time_point_lower_bound` | Frühester Zeitpunkt, für den die Diagnose gilt. |
| `time_point_upper_bound` | Spätester Zeitpunkt, für den die Diagnose gilt. |
| `modal_assertion` | Die an dieser Stelle aktive modale Qualifizierung. |
| `proposition` | Die Aussage, welche die Diagnose betrifft. |
| `arch_evolution` | Die geprüfte Entscheidungssequenz. |
| `counterfactual_pair` | Das Paar `(base, counterfactual)`, falls vorhanden. |

Diese Felder werden von den sechs MTAC-Anti-Pattern-Prüfungen
ausgewertet:

| Anti-Pattern | Ausgewertete Felder |
|--------------|---------------------|
| AP-027 TemporalInconsistency | `current_observer`, `time_point_*`, `proposition` |
| AP-028 CounterfactualBrittleness | `counterfactual_pair`, `modal_assertion` |
| AP-029 MissedAdjoint | `arch_evolution` |
| AP-030 UniversalPropertyViolation | `modal_assertion`, `proposition` |
| AP-031 PhantomEvolution | `arch_evolution`, `time_point_*` |
| AP-032 YonedaInequivalentRefactor | `counterfactual_pair`, `proposition`, `current_observer` |
| AP-036 ObserverImpersonation (CVE-AH) | `current_observer` |

## 6. Adjunktionen — `Counterfactually` systematisiert {#6-adjunctions-counterfactually-made-systematic}

Der Modaloperator `Counterfactually(P)` ist der Einstiegspunkt für den
[Adjunktions-Analysator](./adjunctions.md), der **vier kanonische
architektonische Adjunktionen** erkennt und deren
Erhaltungs-/Gewinn-Manifeste ausgibt:

- **Inline ⊣ Extract** — Einbetten einer Funktion inline (linksadjungiert)
  vs. Herauslösen einer Methode in ein eigenes Modul (rechtsadjungiert).
- **Specialise ⊣ Generalise** — Konkretisieren einer generischen
  Schnittstelle (links) vs. Anheben einer konkreten Schnittstelle auf eine
  generische (rechts).
- **Decompose ⊣ Compose** — Aufteilen eines Cogs in Unter-Cogs (links)
  vs. Zusammenführen von Unter-Cogs zu einem einzigen (rechts).
- **Strengthen ⊣ Weaken** — Verschärfen einer Vorbedingung (links) vs.
  Lockern einer Vorbedingung (rechts).

Für jedes erkannte Paar erzeugt der Analysator ein
**Erhaltungs-/Gewinn-Manifest**: welche Invarianten über den Schritt
hinweg bewahrt bleiben, welche Verpflichtungen aufgehoben werden und
welche neu hinzukommen. Audit-Chroniken archivieren diese Manifeste,
sodass die Architekturentwicklungs-Historie des Projekts selbst
auditierbar bleibt.

## 7. Das MTAC-Anti-Pattern-Band {#7-the-mtac-anti-pattern-band}

Die sechs MTAC-Anti-Patterns (AP-027 .. AP-032) lösen sämtlich in der
**Bundle-Phase** aus — sie benötigen den vollständigen Projektgraphen
als Eingabe, einschließlich der zeitlichen Reihenfolge der Entscheidungen
in der Audit-Chronik. Während der inkrementellen Kompilierung können sie
nicht auslösen.

Eine Zusammenfassung:

- **AP-027 TemporalInconsistency** — eine architektonische Invariante
  hält über zwei abgetastete Zeitpunkte hinweg nicht stand; die
  deklarierten Eigenschaften des Cogs sind zeitlich nicht stabil.
- **AP-028 CounterfactualBrittleness** — ein Urteil ist unter einem
  kontrafaktischen Entscheidungstausch fragil (dasselbe Szenario mit
  einer einzelnen anderen Entscheidung kehrt das Urteil um).
- **AP-029 MissedAdjoint** — ein Refactoring wird behauptet, ohne dass
  sein inverses Adjunktionspaar dokumentiert ist; der Schritt ist
  unumkehrbar.
- **AP-030 UniversalPropertyViolation** — eine Eindeutigkeitsaussage über
  eine universelle Eigenschaft wird ohne Eindeutigkeitszeugen
  aufgestellt.
- **AP-031 PhantomEvolution** — der deklarierte Entwicklungspfad führt
  über einen unerfüllbaren Auslöser (ein Schritt hängt von Bedingungen
  ab, die nicht erreicht werden können).
- **AP-032 YonedaInequivalentRefactor** — ein als unter Yoneda
  beobachteräquivalent behauptetes Refactoring verändert tatsächlich den
  Beobachter-Funktor; die Shapes sehen gleich aus, doch die Beobachter
  widersprechen sich.

Fehlzuordnungen von Beobachterrollen-Registern (Developer behauptet im
Architect-Register usw.) werden durch
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
aus dem CVE-AH-Band abgefangen, nicht durch ein MTAC-Anti-Pattern — die
Unterscheidung ist wichtig, weil AP-036 auf Registerkollisionen auf
Prosaebene auslöst, während das MTAC-Band auf Architekturentscheidungen
auslöst.

Jedes einzelne ist vollständig in
[Modal-temporale Anti-Patterns](./anti-patterns/mtac.md) spezifiziert.

## 8. Ausgearbeitetes Beispiel — ein temporaler Vertrag {#8-worked-example-a-temporal-contract}

Ein reales Beispiel: Ein Schlüsselrotationssystem deklariert, dass
*jeder Schlüssel innerhalb von 90 Tagen nach seiner Erstellung rotiert
werden muss*. Die MTAC-Kodierung:

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@mtac(
    decision: Decision {
        point:       TimePoint { value: 0 },           // Erstellungszeitpunkt
        by_observer: Observer.Operator,
        proposition: ArchProposition.InvariantHolds("key_rotated"),
        modality:    ModalAssertion.Before(
            point: TimePoint { value: 90 * 86400 },    // 90 Tage später
            prop:  ArchProposition.InvariantHolds("key_rotated"),
        ),
    }
)
module my_app.crypto.key_rotation;
```

Die Annotation besagt: *Der Operator ist dafür verantwortlich
sicherzustellen, dass die Invariante `key_rotated` vor Ablauf der
90-Tage-Frist gilt*. Das Audit-Gate prüft:

- Die `Decision` hat ein `by_observer` (hat sie — `Operator`). ✓
  AP-028 löst nicht aus.
- Die Modalität ist `Before(90d, P)` — zeitlich wohlfundiert. ✓
  AP-031 löst nicht aus.
- Die Aussage ist projektweit konsistent. ✓
  AP-030 löst nicht aus.

Wenn der Operator die Rotation innerhalb von 90 Tagen versäumt, zeigt
die Laufzeitbeobachtung die Invariante *nach* Ablauf der Frist als
verletzt an — das architektonische Typsystem hat die Verpflichtung
jedoch bereits dokumentiert. Der temporale Vertrag ist Teil der
Audit-Chronik.

## 9. Warum MTAC Teil von ATS-V und nicht des Eigenschaftensystems ist {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Eine naheliegende Frage: *Warum ist MTAC architektonisch statt
funktionsbezogen?* Dafür gibt es zwei Gründe:

1. **Granularität.** MTAC verfolgt Entscheidungen über die *Lebensdauer
   des Projekts* hinweg — eine bei v1.0 getroffene Entscheidung kann bei
   v3.5 noch tragend sein. Modale Annotationen pro Funktion würden den
   Annotationsaufwand vervielfachen, ohne Präzision zu gewinnen.
2. **Beobachter-Zuordnung.** Das Fünf-Rollen-Beobachtersystem ist ein
   narratives Konzept, das auf *Cog*-Ebene (oder Projektebene) greift,
   nicht auf Funktionsebene. Die Rolle `Architect` variiert nicht von
   Funktion zu Funktion.

MTAC lebt daher in der architektonischen Oberfläche, wo Entscheidungen
*einmal pro Cog deklariert* und *einmal pro Entscheidung zugeordnet*
werden. Die narrative Disziplin skaliert.

## 10. Querverweise {#10-cross-references}

- [MTAC-Anti-Patterns (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Kontrafaktisches Schließen](./counterfactual.md) — die Engine, die der
  Modaloperator `Counterfactually` speist.
- [Adjunktionen](./adjunctions.md) — die vier kanonischen
  architektonischen Adjunktionen.
- [Audit-Protokoll](./audit-protocol.md) — das Gate, das
  MTAC-Primitive auswertet.
- [Drei orthogonale Achsen](./orthogonality.md) — warum MTAC
  architektonisch ist und nicht funktionsbezogen.
