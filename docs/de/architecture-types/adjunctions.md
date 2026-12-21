---
sidebar_position: 12
title: "Architektonische Adjunktionen"
description: "Vier kanonische Adjunktionen, die der Analysator in architektonischen Refactorings erkennt: Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken."
slug: "/de/docs/architecture-types/adjunctions"
locale: "de"
canonicalId: "architecture-types/adjunctions"
canonicalSha256: "a9f5b79e7fc47b6a"
---

# Architektonische Adjunktionen {#architectural-adjunctions}

Eine **Adjunktion** im architektonischen Sinne ist ein Paar von
Refactoring-Funktoren `(F, G)` mit `F: Old → New` ⊣ `G: New → Old` — eine
Vorwärtstransformation gepaart mit ihrem inversen Gegenstück sowie einem
expliziten Zeugen dafür, welche Aussagen erhalten bleiben und welche neu
hinzugewonnen werden. Der ATS-V-Adjunktionsanalysator erkennt anhand von
Vorher-/Nachher-Modul-Shapes vier kanonische Paare (sowie benutzerdeklarierte
Adjunktionen) und prüft Erhaltungs- und Gewinnbehauptungen gegen beide Shapes.

Der Analysator ist auf Kernel-Seite in
`crates/verum_kernel/src/arch_adjunction.rs` mit einem Verum-seitigen
Datenspiegel in `core/architecture/adjunction.vr` implementiert und wird über
das Audit-Gate `verum audit --adjunctions` ausgeführt.

## 1. Die vier kanonischen Adjunktionen {#1-the-four-canonical-adjunctions}

| Linksadjungierter (`Forward`) | Rechtsadjungierter (`Backward`) | Shape-Delta-Erkenner (in Richtung `Forward`) |
|---|---|---|
| **Inline** | **Extract** | `after.composes_with.len() < before.composes_with.len()` |
| **Specialise** | **Generalise** | `after.exposes.len() <= before.exposes.len()` bei unverändertem `foundation` und `stratum` |
| **Decompose** | **Compose** | `after.composes_with.len() > before.composes_with.len()` |
| **Strengthen** | **Weaken** | `after.preserves.len() > before.preserves.len()` |

Ist `direction` gleich `RefactoringDirection.Backward`, vertauscht der
Klassifikator `(before_shape, after_shape)` vor dem Ausführen der Erkenner,
sodass beide Schenkel eines Adjungiertenpaares auf dieselbe Variante von
`CanonicalAdjunction` abgebildet werden. Die Erkenner werden in
Prioritätsreihenfolge geprüft: `StrengthenWeaken`, `DecomposeCompose`,
`InlineExtract`, `SpecialiseGeneralise` und schließlich
`CustomAdjunction(name)`, wenn keines der vier kanonischen Deltas zutrifft.

```verum
public type CanonicalAdjunction is
    | InlineExtract
    | SpecialiseGeneralise
    | DecomposeCompose
    | StrengthenWeaken
    | CustomAdjunction(Text);

public type RefactoringDirection is
    | Forward
    | Backward;
```

## 2. Erhaltungs- und Gewinnabdeckung {#2-preservation-and-gain-coverage}

Jedes `Refactoring` koppelt Vorher-/Nachher-Werte von `ModuleShape` mit einem
`AdjunctionWitness` (aus `core.architecture.mtac`):

```verum
public type Refactoring is {
    name: Text,
    direction: RefactoringDirection,
    before_shape: ModuleShape,
    after_shape: ModuleShape,
    witness: AdjunctionWitness,
};

public type AdjunctionVerdict is
    | Accepted
    | BrokenAdjointPair
    | PreservationFailure
    | GainClaimFailure;
```

Für jedes Refactoring führt `analyze_refactoring` vier Prüfungen aus:

1. **Klassifikation** — untersucht das Vorher-/Nachher-Shape-Delta, um eine
   `CanonicalAdjunction` (oder ein benutzerdefiniertes Tag) auszuwählen.
2. **Prüfung des Adjungiertenpaares** — überprüft die strukturelle
   Spiegelgleichheit von `(forward_name, backward_name)` unter `is_adjoint_of`
   (`a.forward_name == b.backward_name && a.backward_name == b.forward_name`).
   Ein Fehlschlag liefert `AdjunctionVerdict.BrokenAdjointPair`.
3. **Erhaltungsabdeckung (`PreservedCoverage`)** — prüft jede
   `ArchProposition` in `witness.preserved` gegen `before_shape` und
   `after_shape`:
   - `FoundationStable` verlangt `before.foundation == after.foundation`.
   - `PublicApiUnchanged` verlangt `before.exposes == after.exposes`.
   - `HasCapability` und benutzerdefinierte Aussagen verlangen, dass die
     Aussage in beiden Shapes gilt (`held_before && held_after`).
   Schlägt irgendeine als erhalten beanspruchte Aussage fehl, lautet das Urteil
   `AdjunctionVerdict.PreservationFailure`.
4. **Gewinnabdeckung (`GainedCoverage`)** — prüft jede `ArchProposition` in
   `witness.gained` und verlangt `!held_before && held_after`. War ein
   beanspruchter Gewinn bereits vorher wahr oder gilt er danach nicht, lautet
   das Urteil `AdjunctionVerdict.GainClaimFailure`.

Bestehen alle Prüfungen, lautet das Urteil `AdjunctionVerdict.Accepted` mit
einer leeren `diagnostics`-Liste.

```verum
public type PreservedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    preserved_actual: Bool,
};

public type GainedCoverage is {
    proposition: ArchProposition,
    held_before: Bool,
    held_after: Bool,
    gained_actual: Bool,
};

public type AdjunctionAnalysis is {
    schema_version: Int,
    refactoring_name: Text,
    canonical: CanonicalAdjunction,
    direction: RefactoringDirection,
    adjoint_pair_present: Bool,
    preserved_coverage: List<PreservedCoverage>,
    gained_coverage: List<GainedCoverage>,
    verdict: AdjunctionVerdict,
    diagnostics: List<Text>,
};
```

## 3. Inline ⊣ Extract {#3-inline-extract}

Die Adjunktion Inline / Extract verfolgt die Verringerung des
Kompositionsgrads:

- **Inline** (`Forward`) — nimmt Hilfs-Cogs in den Aufrufer auf, sodass
  `after.composes_with` schrumpft
  (`after.composes_with.len() < before.composes_with.len()`).
- **Extract** (`Backward`) — gliedert Logik in Hilfs-Cogs aus, sodass
  `composes_with` wieder auf die extrahierte Partnerliste anwächst.

**Typischer Zeuge**: `forward_name: "inline"`, `backward_name: "extract"`,
mit `preserved: [ArchProposition.FoundationStable, ArchProposition.PublicApiUnchanged]`.

**Ausgearbeitetes Beispiel**:

```verum
// VORHER — Aufrufer komponiert mit my_app.format.user
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: ["my_app.format.user"],
)
module my_app.dashboard;

// NACHHER — Hilfsmodul in my_app.dashboard geinlinet
@arch_module(
    lifecycle: Lifecycle.Definition,
    composes_with: [],
)
module my_app.dashboard;
```

Da `composes_with` von einem Partner auf null geschrumpft ist, während
`foundation` und `exposes` identisch geblieben sind, klassifiziert der
Analysator den Schritt als `InlineExtract` (`inline_extract`) und liefert
`Accepted`:

```text
refactoring_name: inline_format_user
canonical:        inline_extract
direction:        forward
adjoint_pair:     true
preserved:        [foundation_stable: true, public_api_unchanged: true]
gained:           []
verdict:          accepted
```

## 4. Specialise ⊣ Generalise {#4-specialise-generalise}

Die Adjunktion Specialise / Generalise verfolgt die Einschränkung einer
Schnittstelle bei stabilem Fundament und Stratum:

- **Specialise** (`Forward`) — behält `exposes` bei oder verengt es
  (`after.exposes.len() <= before.exposes.len()`), während `foundation` und
  `stratum` unverändert bleiben (und die Anzahlen von `preserves` /
  `composes_with` keinen höherpriorisierten Erkenner auslösen).
- **Generalise** (`Backward`) — erweitert `exposes` unter demselben
  `foundation` und `stratum` zurück zur allgemeineren Capability-Oberfläche.

Da `SpecialiseGeneralise` in der Klassifikator-Priorität hinter
`StrengthenWeaken`, `DecomposeCompose` und `InlineExtract` liegt, wird ein
Schritt, der zusätzlich `preserves` oder `composes_with` verändert, unter dem
spezifischeren strukturellen Delta klassifiziert.

## 5. Decompose ⊣ Compose {#5-decompose-compose}

Die Adjunktion Decompose / Compose verfolgt das Aufteilen und Zusammenführen
von Modulen:

- **Decompose** (`Forward`) — zerlegt ein Cog in Sub-Cogs, sodass
  `after.composes_with.len() > before.composes_with.len()`.
- **Compose** (`Backward`) — führt Sub-Cogs wieder zusammen und macht die
  Erhöhung des Kompositionsgrads rückgängig.

Beim Ausführen des `Backward`-Schenkels (Compose) vertauscht der Klassifikator
`(before_shape, after_shape)` vor dem Prüfen des Shape-Deltas, sodass sowohl
die Zerlegung als auch die inverse Zusammenführung als `DecomposeCompose`
(`decompose_compose`) klassifiziert werden.

## 6. Strengthen ⊣ Weaken {#6-strengthen-weaken}

Die Adjunktion Strengthen / Weaken verfolgt deklarierte Grenzinvarianten in
`ModuleShape.preserves`:

- **Strengthen** (`Forward`) — fügt einen oder mehrere Einträge vom Typ
  `BoundaryInvariant` zu `preserves` hinzu
  (`after.preserves.len() > before.preserves.len()`, etwa
  `BoundaryInvariant.AllOrNothing` oder
  `BoundaryInvariant.AuthenticatedFirst`).
- **Weaken** (`Backward`) — entfernt deklarierte Invarianten aus `preserves`.

`StrengthenWeaken` hat die höchste Priorität in `classify_refactoring`. Wie die
anderen drei kanonischen Paare wird es über dasselbe vierteilige
`AdjunctionVerdict` (`Accepted`, `BrokenAdjointPair`, `PreservationFailure`,
`GainClaimFailure`) ausgewertet: Das Abschwächen eines Shapes bei gleichzeitiger
Behauptung einer nicht erhaltenen Aussage in `witness.preserved` führt zu
`PreservationFailure`.

## 7. Die Ausgabe des Audit-Gates {#7-the-audit-gate-output}

`verum audit --adjunctions` führt eine sechsteilige Verifikationsbatterie aus,
die jeden der vier kanonischen Erkenner (`inline_extract`,
`specialise_generalise`, `decompose_compose`, `strengthen_weaken`), eine
Negativkontrolle (`preservation_failure_pin`, bei der `foundation` unter
`FoundationStable` von `ZfcTwoInacc` nach `Hott` driftet und zwingend
`preservation_failure` liefern MUSS) sowie einen zweistufigen
Kettenkompositions-Pin (`chain_composition`) abdeckt. Der Befehl schreibt
`target/audit-reports/adjunctions.json`:

```json
{
  "schema_version": 1,
  "kernel_version": "0.1.0",
  "discipline": "ats_v_adjunction_analyzer",
  "spec": "ats-v spec §20.6",
  "load_bearing": true,
  "canonical_adjunction_count": 4,
  "battery_size": 6,
  "entries": [
    {
      "entry": "inline_extract",
      "expected_canonical": "inline_extract",
      "expected_verdict": "accepted",
      "observed_canonical": "inline_extract",
      "observed_verdict": "accepted",
      "pin_ok": true,
      "analysis": {
        "schema_version": 1,
        "refactoring_name": "inline_two_helpers",
        "canonical": "InlineExtract",
        "direction": "Forward",
        "adjoint_pair_present": true,
        "preserved_coverage": [],
        "gained_coverage": [],
        "verdict": "Accepted",
        "diagnostics": []
      }
    }
  ]
}
```

Der Befehl ist genau dann erfolgreich (`load_bearing: true`), wenn jeder Pin
der Batterie seiner erwarteten kanonischen Klassifikation bzw. seinem
erwarteten Urteil entspricht — einschließlich der Negativkontrolle
`preservation_failure_pin`. Schlägt ein Pin fehl, beendet sich der Befehl mit
einem Exit-Code ungleich null.

## 8. Adjunktionsketten {#8-adjunction-chains}

Adjunktionen komponieren sequenziell: Gilt `F ⊣ G` und `F' ⊣ G'`, dann gilt
`(F ∘ F') ⊣ (G' ∘ G)`. Eine mehrstufige Sequenz wird durch `RefactoringChain`
dargestellt und von `analyze_chain` analysiert:

```verum
public type RefactoringChain is {
    steps: List<Refactoring>,
};

public type ChainAnalysis is {
    schema_version: Int,
    step_analyses: List<AdjunctionAnalysis>,
    chain_accepted: Bool,
};
```

```text
A   ─Decompose→   {A1, A2}   ─Inline→   B
                   ↑                    ↑
                   ─Compose─            ─Extract─
                       ↑                    ↑
                   {A1, A2}                A
```

`chain_accepted` ist genau dann `true`, wenn `step_analyses` **nicht leer** ist
und das Urteil jedes Schritts `AdjunctionVerdict.Accepted` lautet. Leere Ketten
werden abgewiesen (`empty_chain_rejected_pin`), sodass das Fehlen von Schritten
nicht als gültige Kette durchgehen kann.

## 9. Warum das wichtig ist {#9-why-this-matters}

Refactorings als explizite typisierte Transformationen zu formulieren macht
architektonische Änderungen zu prüfbaren Artefakten:

1. **Erhaltungsbehauptungen werden gegen Shapes geprüft.** Ein Refactoring, das
   `FoundationStable` oder `PublicApiUnchanged` behauptet, während `foundation`
   oder die `exposes`-Oberfläche des Moduls driften, schlägt mit
   `PreservationFailure` fehl.
2. **Gewinnbehauptungen können nicht vakuös sein.** Ein Refactoring, das den
   Gewinn einer Capability (`HasCapability`) behauptet, besteht nur, wenn die
   Capability vorher fehlte und danach vorhanden ist; andernfalls schlägt es mit
   `GainClaimFailure` fehl.
3. **Einbahnstraßen-Änderungen werden markiert.** Refactorings, die ohne
   passendes adjungiertes Gegenstück deklariert werden, erscheinen als
   [`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029).

## 10. Querverweise {#10-cross-references}

- [Kontrafaktisches Schließen](./counterfactual.md) — nicht-destruktive
  Auswertung architektonischer Aussagen über alternative Shapes hinweg.
- [MTAC](./mtac.md) — `AdjunctionWitness`, `ArchProposition` und die
  modal-temporalen Primitive, die mit dem Adjunktionsanalysator geteilt werden.
- [Audit-Protokoll](./audit-protocol.md) — der `--adjunctions`-Gate-Runner.
- [Anti-Pattern-Übersicht](./anti-patterns/overview.md) — der 46-Muster-Katalog
  einschließlich `AP-029 MissedAdjoint`.
