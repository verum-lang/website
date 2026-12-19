---
sidebar_position: 4
title: "Composition — Cog-Kompositionsalgebra"
description: "Das Composition-Primitiv: wie Cogs komponiert werden, die Erhaltungsgesetze und die Disziplin von composes_with."
slug: "/de/docs/architecture-types/primitives/composition"
locale: "de"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "4b4a72fa535e8623"
---

# Composition — Cog-Kompositionsalgebra {#composition-cog-composition-algebra}

Eine **Komposition** in ATS-V ist die Relation zwischen zwei Cogs, bei
der eines das andere einbindet (importiert / verwendet). Das
Composition-Primitiv ist das einfachste der acht Primitive — es
erscheint als ein einziges Feld auf `Shape`:

```verum
public composes_with: List<Text>,    // Cog-Namen, mit denen dieses Cog komponiert werden darf
```

Hinter diesem einfachen Feld verbirgt sich eine *Algebra* der
Komposition: welche Cogs legal mit welchen anderen komponiert werden
dürfen, was durch die Komposition fließt und welche Erhaltungsgesetze
die Komposition erfüllt.

## 1. Das Feld composes_with {#1-the-composeswith-field}

Jedes Cog deklariert die Menge der Cogs, mit denen es *legal
komponiert*:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Drei Semantikregime:

- **`composes_with: ["a", "b", "c"]`** — explizite Positivliste
  (Allowlist). Das Cog darf nur aus `a`, `b`, `c` importieren
  (transitiv über Re-Exporte).
- **`composes_with: []`** — explizit leere Liste. Kein anderes Cog
  *darf* mit diesem Cog komponieren. Verwendet für Cogs, die
  Endbenutzer-Binärdateien oder bewusst isolierte Blätter sind.
- **Feld weggelassen** — permissiver Standardwert. Importe sind
  vorbehaltlich der Capability-/Boundary-Prüfungen zulässig.

Die Asymmetrie: ein explizites `[]` bedeutet „Ich verweigere, dass mit
mir komponiert wird“; eine explizite Positivliste bedeutet „Ich
verweigere die Komposition mit Cogs, die nicht auf der Liste stehen“.
Zusammen bilden sie einen präzisen Zulässigkeitsfilter.

## 2. Der Kompositionsgraph {#2-the-composition-graph}

Projektweit induzieren die `composes_with`-Deklarationen einen
gerichteten Graphen: eine Kante von Cog A zu Cog B existiert, wenn
A's Positivliste B enthält (oder A das Feld weglässt und die
Capability-/Boundary-Prüfungen den Import zulassen).

Dieser Graph ist das *architektonische Skelett* des Projekts. Drei
Eigenschaften sind maßgeblich:

1. **Azyklizität.** Der Graph muss ein DAG sein. Ein Zyklus löst
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) aus.
2. **Abgeschlossenheit unter Capability-Erhaltung.** Wenn A mit B
   komponiert, erwirbt A's effektive Capability-Menge (transitiv) die
   von B exponierten Capabilities — sofern A sie nicht explizit
   kapselt. Siehe [Capability-Primitiv](./capability.md#3-capability-conservation-across-composition).
3. **Abgeschlossenheit unter Lifecycle-Ordnung.** Wenn A mit B
   komponiert und A's Lifecycle den Rang R hat, dann muss B's
   Lifecycle den Rang ≥ R haben. Siehe [Lifecycle-Primitiv](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Diese drei Abschlüsse bilden die *Kompositionsalgebra*.

## 3. Die vier kanonischen Kompositionszüge {#3-the-four-canonical-composition-moves}

Der [Adjunktionsanalysator](../adjunctions.md) erkennt vier Züge auf
dem Kompositionsgraphen:

| Zug | Auswirkung auf den Graphen |
|-----|----------------------------|
| **Inline** | Entfernt einen Knoten; führt eingehende/ausgehende Kanten beim Aufrufer zusammen. |
| **Extract** | Teilt einen Knoten in zwei auf; verteilt Kanten neu. |
| **Compose** | Verschmilzt zwei benachbarte Knoten zu einem; kombiniert ihre Shapes. |
| **Decompose** | Spaltet einen Knoten entlang einer Nahtstelle; erzeugt zwei Knoten mit getrennten Shapes. |

Jeder Zug besitzt ein Erhaltungs-/Gewinnmanifest, das unter
[Adjunktionen](../adjunctions.md) dokumentiert ist.

## 4. Cog-übergreifender Capability-Fluss {#4-cross-cog-capability-flow}

Wenn Cog A mit Cog B komponiert, erzwingt das architektonische
Typsystem den folgenden Datenfluss:

```text
   B exponiert (exposes):  [Cap1, Cap2, Cap3]
   B benötigt (requires):  [Cap_x]
                    │
                    │ A "composes_with B"
                    ▼
   Effektive Sicht von A:
     - Darf Cap1, Cap2, Cap3 über B ausüben (trägt transitiv zu A.exposes bei)
     - Muss Cap_x zur Laufzeit erfüllen (A muss es bereitstellen oder transitiv anfordern)
```

A's effektive `requires`-Liste wächst um `B.requires`. A's effektive
`exposes`-Liste wächst um `B.exposes`, *sofern* A die Capability nicht
kapselt — also ihre Nutzung in privatem Code einschließt, sodass die
öffentliche Schnittstelle von A die Capability nicht nach außen dringen
lässt.

[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001)
und [`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022)
prüfen gemeinsam, dass A's *deklarierte* Capabilities seine effektiven
Capabilities genau widerspiegeln.

## 5. Das Assoziativitätsgesetz {#5-the-associativity-law}

Architektonische Komposition muss **assoziativ** sein:

```text
   (A ∘ B) ∘ C   ≡   A ∘ (B ∘ C)
```

Zwei Kompositionen derselben Cogs in unterschiedlicher Klammerung
müssen äquivalente Shapes ergeben. Für handgeschriebene Kompositionen
gilt dies trivial; tragend wird das Gesetz bei *makrogenerierten*
Kompositionen, bei denen ein `@derive(...)`-Makro synthetische
Abhängigkeiten einspeisen könnte, die von der Klammerung abhängen.

Das Assoziativitätsgesetz wird durch das Kernel-Entlastungsaxiom
[`kernel_arch_composition_associative`](../operationalisation.md)
durchgesetzt, das in `core.architecture.composition` deklariert ist.
Der Kernel-Proptest-Harness im Architektur-Kompositionsmodul des
Kernels zieht Stichproben gültiger Shape-Tripel und prüft
Links-Faltung ≡ Rechts-Faltung über den gesamten Eingaberaum. Eine
Verletzung ist kein eigener AP-NNN-Code im kanonischen 40-Muster-Katalog
(AP-001..AP-040) — sie schlägt direkt als Fehler eines
Korrektheits-Pins (Soundness-Pin) der Engine auf.

## 6. Das neutrale Element {#6-the-identity-element}

Die Kompositionsalgebra besitzt ein neutrales Element (Identität): ein
Cog, das mit allem *leer* (vakuos) komponiert — indem es ein Shape mit
leerem `exposes`, leerem `requires` und `composes_with: ["*"]`
deklariert. Ein solches Cog fügt keinen architektonischen Inhalt hinzu;
die Komposition damit lässt das umgebende Shape unverändert.

In der Praxis wird das neutrale Element selten explizit deklariert. Es
eignet sich als *Unit-Test* — um zu bestätigen, dass der
architektonische Typprüfer das neutrale Element korrekt behandelt. Der
[Adjunktionsanalysator](../adjunctions.md) verifiziert das
Identitätsgesetz als Teil seines Erhaltungsmanifests.

## 7. Cog-Paket-Komposition vs. Quellbaum-Komposition {#7-cog-package-composition-vs-source-tree-composition}

Das Feld `composes_with` basiert auf *Cog-Namen*, nicht auf Dateipfaden.
Es gelten dieselben Kompositionsregeln, unabhängig davon, ob sich das
komponierte Cog befindet in:

- Demselben Quellbaum (lokales Cog).
- Einer Workspace-Abhängigkeit (Geschwister-Cog).
- Einem aus der Registry bezogenen Cog-Paket (entferntes Cog).

Der architektonische Typprüfer durchläuft den Cog-Namen-Graphen
unabhängig vom physischen Speicherort. Dadurch bleibt die
Kompositionsalgebra invariant unter Refactorings (Verschieben von Cogs
zwischen Dateien, Paketen, Repositories).

## 8. Die transitive Kompositionsdisziplin {#8-the-transitive-composition-discipline}

Eine subtile Frage: *Wenn A mit B komponiert und B mit C komponiert,
komponiert A dann mit C?*

Die Antwort hängt von B's Boundary-Disziplin ab. Wenn B's öffentliche
Oberfläche Inhalte von C re-exportiert, dann komponiert A *transitiv*
mit C. Wenn B hingegen C *kapselt* — also nur seine eigene öffentliche
Oberfläche exponiert —, dann komponiert A im architektonischen Sinne
nicht mit C; zwischen A und C besteht keine Kante.

Die Slots `messages_in` / `messages_out` des Boundary-Primitivs machen
den Transit explizit: Ein Re-Export erscheint in B's `messages_out`,
eine gekapselte Abhängigkeit nicht.

## 9. composes_with und CVE-Lifecycle {#9-composeswith-and-cve-lifecycle}

Die `composes_with`-Deklaration *ist* eine Zitation im Sinne von
[CVE](../cve/overview.md). Ein Cog, das mit B komponiert, *zitiert*
den Inhalt von B als tragend für sich selbst. Drei Konsequenzen:

1. **Lifecycle-Ordnung** — B's Lifecycle-Rang muss ≥ A's Rang sein
   (andernfalls `AP-009 LifecycleRegression`).
2. **Foundation-Kompatibilität** — B's Foundation muss mit A's
   Foundation komponierbar sein (andernfalls `AP-005 FoundationDrift`).
3. **Stratum-Zulässigkeit** — Wenn B Inhalte eines höheren Stratums
   erwähnt, muss A diese aufnehmen können oder eine Brücke verwenden.

Die Kompositionsalgebra ist daher *kein* freies Monoid — sie ist durch
die achsenspezifischen Zulässigkeitsregeln eingeschränkt.

## 10. Die operationale Engine — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Die obige Darstellung behandelt die *deklarative* Oberfläche — das Feld
`composes_with`, die Zulässigkeitsregeln, die Erhaltungsgesetze. ATS-V
liefert zusätzlich die *operationale* Oberfläche als separates
Verum-seitiges Cog `core.architecture.composition`, das das
Kernel-seitige Modul `verum_kernel::arch_composition` spiegelt.

Die operationale Oberfläche stellt bereit:

```verum
public type CompositionResult is
    | Composed(Shape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool
public fn composition_result_tag(r: CompositionResult) -> Text
public fn composition_result_violation_count(r: CompositionResult) -> Int

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool
@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool
```

Die Engine wird in ATS-V-Phase 6.5 vom modulübergreifenden Walker
(`verify_composition_chain` in
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase))
aufgerufen. Für jedes Paar `(A, B)`, bei dem der Cog-Graph B von A aus
einbindet, wertet die Engine die fünf Kompositionsregeln aus —
Capability-Fluss, Foundation-Kompatibilität, Tier-Kompatibilität,
Stratum-Zulässigkeit, Zyklenfreiheit — und gibt entweder ein
zusammengeführtes Shape oder eine Liste strukturierter Verstöße mit
den kanonischen RFC-Codes des 40-Muster-Katalogs (AP-001..AP-040)
zurück.

Der Assoziativitäts-Pin `kernel_arch_composition_associative` entlastet
die Regel `(A ⊗ B) ⊗ C ≡ A ⊗ (B ⊗ C)`, wann immer das Tripel paarweise
kompatibel ist. Der Kernel-seitige Proptest-Harness zieht Stichproben
gültiger Shape-Tripel und prüft Links-Faltung ≡ Rechts-Faltung über
den gesamten Eingaberaum.

## 11. Querverweise {#11-cross-references}

- [Capability-Primitiv](./capability.md) — was durch Komposition
  fließt.
- [Lifecycle-Primitiv](./lifecycle.md) — die Rangdisziplin, die die
  Komposition einhalten muss.
- [Foundation-Primitiv](./foundation.md) — das metatheoretische
  Profil, das die Komposition einhalten muss.
- [Stratum-Primitiv](./stratum.md) — das MSFS-Stratum, das die
  Komposition einhalten muss.
- [Boundary-Primitiv](./boundary.md) — die Disziplin des
  Grenzverkehrs, über den der Transit der Komposition stattfindet.
- [Shape](./shape.md) — der Aggregatträger.
- [Adjunktionen](../adjunctions.md) — die vier kanonischen Züge auf
  dem Kompositionsgraphen.
- [Operationalisierungsoberfläche](../operationalisation.md) —
  vollständiger Katalog reiner Datenhilfsfunktionen und
  Korrektheits-Pins.
- [Cross-Side-Pin-Tests](../cross-side-pin.md) —
  Ausrichtungsdisziplin.
- [Anti-Pattern AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-Pattern AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-Pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-Pattern AP-018 MissingHandoff](../anti-patterns/articulation.md).
