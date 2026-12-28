---
sidebar_position: 4
title: "Composition — Cog-Kompositionsalgebra"
description: "Das Composition-Primitiv: wie Cogs komponieren, die Erhaltungsgesetze und die Disziplin von composes_with."
slug: "/de/docs/architecture-types/primitives/composition"
locale: "de"
canonicalId: "architecture-types/primitives/composition"
canonicalSha256: "f08de1201b04dbe2"
---

# Composition — Cog-Kompositionsalgebra {#composition-cog-composition-algebra}

Eine **Composition** (Komposition) in ATS-V ist die typisierte Relation
zwischen zwei Cogs, bei der eines mit dem anderen komponiert (es per
`mount` einbindet bzw. zitiert). Auf der deklarativen
`ModuleShape`-Oberfläche erscheint Composition als einzelnes Listenfeld:

```verum
composes_with: List<Text>,    // Peer-Cog-Namen, mit denen dieses Cog komponiert
```

Hinter diesem Feld steht eine typisierte **Kompositionsalgebra** `A ⊗ B`,
implementiert in `verum_kernel::arch_composition` und gespiegelt in
`core.architecture.composition`: welche Cogs legal komponieren dürfen, wie
Capabilities und Metadaten über die Grenze hinweg kombiniert werden und
welche Invarianten der resultierende Graph erfüllen muss.

## 1. Das Feld `composes_with` {#1-the-composeswith-field}

Jedes Cog deklariert die Peer-Cogs, mit denen es komponiert, über
`@arch_module(composes_with: [...])`:

```verum
@arch_module(
    composes_with: ["my_app.crypto", "my_app.config"],
)
module my_app.payment.checkout;
```

Zwei Regime regeln `composes_with`:

- **`composes_with: ["a", "b", "c"]`** — explizite Peer-Liste. Die
  ATS-V-Phase und Cog-übergreifende Prüfer lösen `"a"`, `"b"` und `"c"` in
  der Sitzungs-Shape-Registry auf, um direkte und transitive
  Foundation-Kompatibilität (`AP-005` / `AP-019`), Lifecycle-Ordnung
  (`AP-009` / `AP-024`), Tier-Kompatibilität (`AP-004`) sowie zurückgezogene
  Zitate (`AP-033`) zu prüfen. Azyklizität (`AP-003` /
  `CorpusInvariant.NoCircularDependencies`) liegt in
  `verum_kernel::arch_anti_pattern` und `verum_kernel::arch_corpus` (aus
  `composes_with` noch nicht in `phase_ats_v` verdrahtet).
- **`composes_with: []` (oder ausgelassen)** — keine ausgehenden
  Kompositions-Peers deklariert (`shape_default_for_unannotated()`
  initialisiert `composes_with` mit `[]`). Auf Korpus-Audit-Ebene baut
  `verum audit --arch-corpus` seinen `composes_graph` für `AP-003` aus
  aufgelösten `mount`-Kanten über `.vr`-Dateien hinweg auf (statt aus
  `composes_with`-Deklarationen und ohne Aufruf von `verify_corpus`).

## 2. Der Kompositionsgraph {#2-the-composition-graph}

Projektweit steuern `composes_with`-Deklarationen die Peer-Prüfungen,
während `verum audit --arch-corpus` den `AP-003`-Zyklusgraphen aus
aufgelösten `mount`-Kanten über `.vr`-Dateien hinweg aufbaut. Zusammen
modellieren sie den gerichteten Abhängigkeitsgraphen: Eine Kante von Cog
`A` zu Cog `B` hält fest, dass `A` von `B` abhängt oder mit `B`
komponiert.

Der Graph ist das *architektonische Skelett* des Projekts. Drei
Eigenschaften sind entscheidend:

1. **Azyklizität.** Der Graph muss ein DAG sein. Ein Cog, das an einem
   Zyklus teilnimmt, löst
   [`AP-003 DependencyCycle`](../anti-patterns/classical.md#ap-003) aus, und
   die Korpus-Prüfung
   [`CorpusInvariant.NoCircularDependencies`](./corpus.md#2-1-nocirculardependencies)
   erfasst mehrstufige Zyklen im gesamten Graphen.
2. **Disziplin der Capability-Übergabe.** Bei paarweiser Komposition
   `A ⊗ B` muss jede Capability in `B.requires` durch `A.exposes` erfüllt
   werden (`B.requires ⊆ A.exposes`); jede fehlende Capability löst
   [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018) aus.
   Siehe [Capability-Primitiv](./capability.md#3-capability-conservation-across-composition).
3. **Abgeschlossenheit unter Lifecycle-Ordnung.** Wenn `A` das Cog `B`
   zitiert und der `Lifecycle` von `A` den Rang `R` hat, muss der
   `Lifecycle` von `B` einen Rang `≥ R` besitzen (direkt: `AP-009`;
   transitiv: `AP-024`). Siehe
   [Lifecycle-Primitiv](./lifecycle.md#3-lifecycle-ordering-and-citation-discipline).

Diese Prüfungen bilden die strukturelle Disziplin der *Kompositionsalgebra*.

## 3. Die vier kanonischen Kompositionszüge {#3-the-four-canonical-composition-moves}

Der [Adjunktions-Analysator](../adjunctions.md)
(`core.architecture.adjunction`, als Spiegel von
`verum_kernel::arch_adjunction`) klassifiziert architektonische
Refactorings in vier kanonische adjungierte Paare `F ⊣ G` (plus
`CustomAdjunction(Text)`):

| Adjungiertes Paar (`CanonicalAdjunction`) | Vorwärts (`F`) / Rückwärts (`G`) | Shape-Delta-Erkenner |
|-------------------------------------------|----------------------------------|----------------------|
| **`InlineExtract`** | `Inline ⊣ Extract` | Kompositionsgrad sinkt / steigt |
| **`SpecialiseGeneralise`** | `Specialise ⊣ Generalise` | Foundation und Stratum bleiben beim Spezialisieren / Generalisieren stabil |
| **`DecomposeCompose`** | `Decompose ⊣ Compose` | `composes_with` wächst / schrumpft, wenn ein Cog entlang einer Naht geteilt oder zusammengeführt wird |
| **`StrengthenWeaken`** | `Strengthen ⊣ Weaken` | `preserves` wächst / schrumpft |

Jeder Zug trägt ein Erhaltungs-/Gewinn-Abdeckungsmanifest, das durch
`analyze_refactoring` verifiziert wird und in [Adjunktionen](../adjunctions.md)
dokumentiert ist.

## 4. Cog-übergreifender Capability-Fluss {#4-cross-cog-capability-flow}

Wenn `compose(A, B)` (`A ⊗ B`) zwei Shapes in
`verum_kernel::arch_composition` auswertet, erzwingt es die
Capability-Übergabe und berechnet die Felder der komponierten `ModuleShape`
deterministisch:

```text
   A exposes:  [Cap1, Cap2]         A requires: [Cap0]
   B exposes:  [Cap3]               B requires: [Cap1]
                        │
                        │ A ⊗ B  (requires B.requires ⊆ A.exposes)
                        ▼
   Composed (A ⊗ B):
     exposes  = (A.exposes ∪ B.exposes) \ (B.requires ∩ A.exposes) = [Cap2, Cap3]
     requires = A.requires ∪ (B.requires \ A.exposes)              = [Cap0]
```

Im Einzelnen wendet `compose(A, B)` die folgenden Zusammenführungsregeln an:

- **`exposes`**: Vereinigung von `A.exposes` und `B.exposes`, abzüglich der
  Capabilities aus `A.exposes`, die von `B.requires` konsumiert wurden
  (diese werden zu internen Übergaben und erscheinen nicht mehr nach außen).
- **`requires`**: `A.requires` vereinigt mit allen `B.requires`, die nicht
  durch `A.exposes` erfüllt werden (wenn Regel 1 greift, ist jedes Element
  von `B.requires` durch `A.exposes` abgedeckt, sodass `requires` gleich
  `A.requires` ist).
- **`preserves`**, **`consumes`**, **`composes_with`**: mengenartige
  Vereinigung beider Seiten (die zusammengeführten `preserves`-Einträge
  bleiben Deklarationen und beweisen für sich allein keine
  Verhaltenserhaltung).
- **`foundation`**: die spezifischere Foundation unter
  `directly_subsumed_by` (`Mltt ⊑ Cic`, `Hott ⊑ Cubical`).
- **`at_tier`**: Stufen-Schnittmenge (`compose_tiers`); ein konkretes Tier
  schränkt eine `MultiTier`-Menge ein, und zwei `MultiTier`-Mengen bilden
  ihren Schnitt.
- **`stratum`**: Infimum (Meet) auf `LFnd < LCls < LClsTop` (`LAbs` wird
  zurückgewiesen).
- **`lifecycle`**: der rangniedrigere Lifecycle (`min(A.rank, B.rank)` —
  eine Komposition ist nur so reif wie ihr schwächstes Glied).
- **`cve_closure`**: Infimum über die Achsen (jede Achse ist nur dann
  geschlossen, wenn beide Seiten sie schließen; `verifiable_strategy`
  wählt die rangniedrigere Strategie).
- **`strict`**: logisches UND (`A.strict && B.strict`).
- **`capability_fields`**: `CapabilityFieldPresence { requires: false,
  exposes: false }`, da Komposition Werte ableitet, statt eine neue
  Deklaration zu verfassen.

Jede Capability in `B.requires`, die in `A.exposes` fehlt, weist `A ⊗ B`
mit [`AP-018 MissingHandoff`](../anti-patterns/articulation.md#ap-018)
zurück. Auf Cog-Rumpf- und mehrstufiger Ebene schützen
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001) und
[`AP-022 CapabilityLaundering`](../anti-patterns/articulation.md#ap-022) vor
nicht deklarierter Rumpf-Nutzung und mehrstufiger Privilegieneskalation.

## 5. Das Assoziativitätsgesetz {#5-the-associativity-law}

Die architektonische Komposition ist für paarweise kompatible Tripel als
**assoziativ** konzipiert:

```text
   (A ⊗ B) ⊗ C   ≡   A ⊗ (B ⊗ C)
```

Unterschiedliche Klammerungen eines kompatiblen Tripels müssen in den
resultierenden Shape-Feldern (`foundation`, `stratum`, `tier`, `strict`,
`lifecycle`) übereinstimmen. Das ist besonders wichtig, wenn Makros oder
Multi-Cog-Build-Pipelines Kompositionen maschinell zusammensetzen.

Auf Verum-Seite deklariert `core.architecture.composition` die
Kernel-Entladungsbrücke `kernel_arch_composition_associative`; auf
Kernel-Seite prüfen Unit- und Property-Tests über
`verum_kernel::arch_composition` die Metadaten-Algebra direkt
(Property-Tests validieren das Metadatenverhalten der Algebra, statt eine
Verhaltensverfeinerung komponierter Implementierungen zu beweisen). Ein
Fehlschlag ist kein eigener `AP-NNN`-Code im kanonischen 46-Muster-Katalog
(`AP-001`..`AP-046`) — er lässt die Kernel-Kompositions-Testsuite direkt
fehlschlagen.

## 6. Das neutrale Element {#6-the-identity-element}

Das triviale Einheitsshape ist `shape_default_for_unannotated()`
(`verum_kernel::arch::Shape::default_for_unannotated()`):

- `exposes: []`, `requires: []`, `preserves: []`, `consumes: []`,
  `composes_with: []`
- `at_tier: Tier.MultiTier([Tier.Interp, Tier.Aot])`
- `foundation: Foundation.ZfcTwoInacc`
- `stratum: MsfsStratum.LFnd`
- `strict: false`, `declarations: Maybe.None`

Die Komposition zweier Standard-Shapes gelingt trivial (`compose(u, u)`
liefert `CompositionResult.Composed(...)`), und die Komposition eines
nicht annotierten Cogs mit einem beliebigen kompatiblen ZFC/LFnd-Shape
fügt keine neuen Capability-Anforderungen oder -Expositionen hinzu.

## 7. Cog-Paketkomposition vs. Quellbaumkomposition {#7-cog-package-composition-vs-source-tree-composition}

Das Feld `composes_with` basiert auf *Cog-Namen*, nicht auf Dateipfaden.
Dieselben Kompositionsregeln gelten unabhängig davon, ob das komponierte
Cog liegt in:

- demselben Quellbaum (lokales Cog),
- einer Workspace-Abhängigkeit (Geschwister-Cog),
- einem aus einer Registry bezogenen Cog-Paket (entferntes Cog).

Der Architekturprüfer durchläuft den Cog-Namen-Graphen unabhängig vom
physischen Dateilayout und hält Kompositionsdeklarationen invariant
gegenüber Datei- oder Repository-Verschiebungen.

## 8. Die transitive Kompositionsdisziplin {#8-the-transitive-composition-discipline}

Eine feine Frage: *Wenn `A` mit `B` komponiert und `B` mit `C` komponiert,
wie wirkt sich `C` auf `A` aus?*

Zwei getrennte Mechanismen greifen hier:

- **Capability-Oberfläche**: In `A ⊗ B` werden Capabilities aus
  `A.exposes`, die durch `B.requires` konsumiert werden, zu internen
  Übergaben und entfallen aus der komponierten `exposes`-Liste;
  Capabilities, die `B` nicht erneut exponiert, bleiben hinter der
  `Boundary` von `B` (`messages_in` / `messages_out`) gekapselt.
- **Transitive Peer-Disziplin**: Der transitive Peer-Walker
  (`verum_kernel::arch_transitive::for_each_transitive_peer`, begrenzt auf
  Tiefe `32`) durchläuft dennoch `A → B → C` entlang der
  `composes_with`-Kanten, um mehrstufige Lifecycle-Regressionen
  ([`AP-024 TransitiveLifecycleRegression`](../anti-patterns/articulation.md#ap-024))
  und mehrstufige Foundation-Abstufungen
  ([`AP-019 FoundationDowngrade`](../anti-patterns/articulation.md#ap-019))
  aufzuspüren.

Kapselung verbirgt interne Capabilities vor vorgelagerten Aufrufern,
verbirgt aber niemals schwächere Foundations oder unbewiesene Lifecycles
vor dem transitiven Audit-Walker.

## 9. `composes_with` und CVE-Lifecycle {#9-composeswith-and-cve-lifecycle}

Einen Peer in `composes_with` zu deklarieren wirkt als Zitat im Sinne von
[CVE](../cve/overview.md). Daraus ergeben sich drei direkte und transitive
Konsequenzen:

1. **Lifecycle-Ordnung** — der `Lifecycle`-Rang jedes direkten Peers `B`
   muss `≥` dem Rang von `A` sein (sonst `AP-009 LifecycleRegression`), und
   jeder transitiv erreichbare Peer in Tiefe `≥ 2` muss ebenso
   `rank ≥ A.rank` erfüllen (sonst `AP-024 TransitiveLifecycleRegression`).
   Das Zitieren eines `[✗]`-`Retracted`-Cogs aus einem aktiven Lifecycle
   löst `AP-033 RetractedCitationUse` aus.
2. **Foundation-Kompatibilität** — die `Foundation` von `B` muss gleich der
   von `A` sein oder in direkter Subsumtion zu ihr stehen (sonst direkt
   `AP-005 FoundationDrift` bzw. transitiv `AP-019 FoundationDowngrade`).
3. **Stratum-Zulässigkeit** — keine der beiden Seiten darf
   `MsfsStratum.LAbs` deklarieren (`AP-011 AbsoluteBoundaryAttempt`).

Die Kompositionsalgebra ist daher *kein* freies Monoid — sie wird durch die
achsenbezogenen Zulässigkeitsregeln eingeschränkt.

## 10. Die operationale Engine — `core.architecture.composition` {#10-the-operational-engine-core-architecture-composition}

Die obige Darstellung behandelt die *deklarative* Oberfläche — das Feld
`composes_with`, die Zulässigkeitsregeln und die Erhaltungsgesetze. ATS-V
exponiert darüber hinaus die *operationale* Oberfläche als Verum-seitiges
Cog `core.architecture.composition`, das das Kernel-seitige Modul
`verum_kernel::arch_composition` spiegelt.

Die operationale Oberfläche exponiert:

```verum
public type CompositionResult is
    | Composed(ModuleShape)
    | Rejected(List<AntiPatternViolation>);

public fn composition_result_is_composed(r: CompositionResult) -> Bool;
public fn composition_result_tag(r: CompositionResult) -> Text;
public fn composition_result_violation_count(r: CompositionResult) -> Int;

@kernel_discharge("kernel_arch_composition_engine")
public axiom kernel_arch_composition_engine() -> Bool;

@kernel_discharge("kernel_arch_composition_associative")
public axiom kernel_arch_composition_associative() -> Bool;
```

Die Kernel-Engine `verum_kernel::arch_composition::compose` wird über
mehrstufige Modulkettungen hinweg durch `verify_composition_chain` in
`verum_kernel::arch_phase` aufgerufen (gespiegelt durch
[`core.architecture.phase`](../operationalisation.md#2-6-core-architecture-phase)).
Für jeden Schritt `(A, B)` einer Kette wertet `compose(A, B)` vier
paarweise Metadatenregeln aus:

1. Capability-Fluss (`B.requires ⊆ A.exposes`, sonst `AP-018 MissingHandoff`).
2. Foundation-Kompatibilität (`directly_subsumed_by`, sonst `AP-005 FoundationDrift`).
3. Tier-Kompatibilität (`tier_compatible_with`, sonst `AP-004 TierMixing`).
4. Stratum-Zulässigkeit (keine Seite ist `LAbs`, sonst `AP-011 AbsoluteBoundaryAttempt`).

Azyklizität (`AP-003 DependencyCycle` und
`CorpusInvariant.NoCircularDependencies`) wird auf Graph- und Korpusebene
durchgesetzt, wo der vollständige `composes_with`-Graph vorliegt. Bei
Erfolg liefert `compose` `CompositionResult.Composed(merged_shape)`; im
Fehlerfall liefert es `CompositionResult.Rejected(violations)` mit stabilen
Codes aus dem kanonischen 46-Muster-Katalog (`AP-001`..`AP-046`).

`compose` prüft die bereitgestellten Architekturmetadaten; es inspiziert
weder Implementierungsrümpfe noch beweist es Verhaltensverfeinerung oder
Laufzeit-Ownership-Korrespondenz.

## 11. Querverweise {#11-cross-references}

- [Capability-Primitiv](./capability.md) — was durch die Komposition fließt.
- [Lifecycle-Primitiv](./lifecycle.md) — die Rangdisziplin, die Komposition
  respektieren muss.
- [Foundation-Primitiv](./foundation.md) — das metatheoretische Profil, das
  Komposition respektieren muss.
- [Stratum-Primitiv](./stratum.md) — das logische Zulässigkeitsstratum, das
  Komposition respektieren muss.
- [Boundary-Primitiv](./boundary.md) — die Disziplin des
  Grenzdatenverkehrs, an dem der Übergang der Komposition stattfindet.
- [Shape](./shape.md) — der aggregierende Träger.
- [Corpus](./corpus.md) — Cog-übergreifende Invarianten und der transitive
  Peer-Walker.
- [Adjunktionen](../adjunctions.md) — die vier kanonischen adjungierten
  Paare auf dem Refactoring-Graphen.
- [Operationalisierungsoberfläche](../operationalisation.md) — vollständiger
  Katalog reiner Datenhelfer und Korrektheits-Pins.
- [Seitenübergreifende Pin-Tests](../cross-side-pin.md) —
  Angleichungsdisziplin.
- [Anti-Pattern AP-003 DependencyCycle](../anti-patterns/classical.md#ap-003).
- [Anti-Pattern AP-008 ResourceStraddling](../anti-patterns/classical.md#ap-008).
- [Anti-Pattern AP-009 LifecycleRegression](../anti-patterns/classical.md#ap-009).
- [Anti-Pattern AP-018 MissingHandoff](../anti-patterns/articulation.md#ap-018).
