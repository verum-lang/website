---
sidebar_position: 5
title: "Modal-temporale Anti-Patterns (AP-027 .. AP-032)"
description: "Das MTAC-Band: temporale Inkonsistenz, kontrafaktische Fragilität, verfehlter Adjungierter, Verletzung universeller Eigenschaften, Phantom-Evolution, Yoneda-inäquivalentes Refactoring."
slug: "/de/docs/architecture-types/anti-patterns/mtac"
locale: "de"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "17c16c0fdacbb116"
---

# Modal-temporale Anti-Patterns (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

Band 3 deckt architektonische Defekte im **modal-temporalen
Architekturkalkül** ab (gemäß Spec §20–§23). Patterns in diesem Band
benötigen über das `Shape` des Cogs hinaus weitere Eingaben —
insbesondere die [`DiagnosticContext`](../../reference/glossary)-Felder
`temporal_samples`, `counterfactual_pairs`,
`refactorings_without_adjoint`, `claimed_universal_property` /
`uniqueness_witness`, `declared_evolutions` und
`yoneda_observer_diff`.

Diese Patterns lösen daher in der Phase **bundle** aus, sobald das
Audit-Gate Zugriff auf das vollständige Projekt sowie die vom Entwickler
bzw. der Audit-Harness bereitgestellten modal-temporalen Stichproben hat.

Diese Seite paraphrasiert das Prädikat jedes Eintrags aus dem
kanonischen Anti-Pattern-Katalog und seinen Prädikaten pro Pattern. Für
die Gesamtstruktur des Katalogs siehe
[Anti-Pattern-Übersicht](./overview.md). Für die MTAC-Primitive selbst
siehe [die MTAC-Architekturseite](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Schweregrad:** Fehler · **Phase:** bundle · **Stabil seit:** v0.2

**Prädikat.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Über jedes Paar abgetasteter
Zeitpunkte hinweg muss das Fundament des Cogs stabil bleiben.

**Warum das wichtig ist.** Eine MTAC-Invariante `Always(Φ)` erfordert,
dass `Φ` zu jedem zukünftigen Zeitpunkt gilt. Fundamentstabilität ist die
kanonische Instanz hiervon für Architektur: Ein Cog, das zu t₀ HoTT und
zu t₁ Cubical ist, hat faktisch zwei verschiedene Architekturen, und
jedes über die Zeitgrenze hinweg zitierte Theorem verliert seine
metatheoretische Stärke.

**Diagnose.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at Future(1735689600))
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Behebung.** Gleichen Sie entweder das Fundament über die Trajektorie
hinweg an (wählen Sie ein Fundament und bleiben Sie dabei) oder fügen Sie
ein explizites `@arch_corpus(foundation_bridge, ...)` hinzu, das beweist,
dass die Fundamentänderung bedeutungserhaltend ist.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Schweregrad:** Fehler · **Phase:** bundle · **Stabil seit:** v0.2

**Prädikat.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
forall inv ∈ pair.stability_invariants. holds(inv, pair.base) ∧
holds(inv, pair.alternative)`. Die Stabilitätsinvarianten jedes
kontrafaktischen Paares müssen sowohl unter der Basis- als auch unter der
Alternativentscheidung gelten.

**Warum das wichtig ist.** Kontrafaktische Fragilität ist das
architektonische Analogon zu „Das funktioniert nur, weil wir X gewählt
haben“ — das System besteht seine Tests aufgrund einer willkürlichen
Entscheidung, und eine alternative Entscheidung (eine andere
Framework-Wahl, eine andere Topologie) würde stillschweigend Invarianten
brechen, von denen das Audit annahm, sie seien strukturell.

**Behebung.** Verallgemeinern Sie entweder das Cog so, dass die
Invarianten unter beiden Entscheidungen gelten (die architektonische
Behebung), oder entfernen Sie die Invariante aus dem Vertrag des
kontrafaktischen Paares (die Deklarationsbehebung — die Fragilität
ehrlich einräumen).

---

## AP-029 — MissedAdjoint {#ap-029}

**Schweregrad:** Fehler · **Phase:** bundle · **Stabil seit:** v0.2

**Prädikat.** `forall refactor ∈
DiagnosticContext.refactorings_without_adjoint.
exists adjoint(refactor)`. Jedes beanspruchte Refactoring muss sein
inverses adjungiertes Paar deklariert haben (gemäß `AdjunctionWitness` in
[`arch_mtac`](../mtac.md)).

**Warum das wichtig ist.** Refactorings sind Funktoren `F: Old → New`.
Ein Refactoring ohne seinen Rechtsadjungierten `G: New → Old` kann nicht
rückgängig gemacht werden — die Architektur verliert an Optionalität.
Jedes kanonische Refactoring (Inline ⊣ Extract, Specialise ⊣
Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken) ist ein
Adjungiertenpaar; nur eine Hälfte zu deklarieren ist ein Versäumnis.

**Behebung.** Fügen Sie den inversen Funktor der Refactoring-Deklaration
hinzu. Der [`AdjunctionWitness`](../adjunctions) trägt `forward_name`,
`backward_name` sowie die Eigenschaftslisten `preserved` / `gained`.

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Schweregrad:** Hinweis · **Phase:** bundle · **Stabil seit:** v0.2

**Prädikat.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Jede beanspruchte
Eindeutigkeit einer universellen Eigenschaft muss einen Zeugen mitführen.

**Warum das wichtig ist.** Behauptungen universeller Eigenschaften
(„Dies ist DAS eindeutige Cog, das X erfüllt“) sind stärker als
Existenzbehauptungen; ohne Eindeutigkeitszeugen ist die Behauptung ein
Kategorienfehler.

**Behebung.** Liefern Sie entweder den Eindeutigkeitszeugen (einen
Beweis-Term oder ein strukturelles Argument) oder schwächen Sie die
Behauptung zu einer Existenzaussage ab.

---

## AP-031 — PhantomEvolution {#ap-031}

**Schweregrad:** Fehler · **Phase:** bundle · **Stabil seit:** v0.2

**Prädikat.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
satisfiable(e.trigger)`. Jeder deklarierte Evolutionspfad muss einen
erfüllbaren Auslöser haben.

**Warum das wichtig ist.** Eine Phantom-Evolution ist ein
Evolutionspfad, den die Architektur *verspricht*, aber nicht auslösen
kann. Die Audit-Chronik würde die Evolution als tragend für die Roadmap
des Projekts betrachten; tatsächlich erreicht das System den Auslöser nie,
sodass die Evolution toter Code ist.

**Behebung.** Entfernen Sie entweder die Phantom-Evolution aus der
Deklaration oder ändern Sie den Auslöser so, dass er in einem
realistischen Zustand erfüllbar ist.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Schweregrad:** Hinweis · **Phase:** bundle · **Stabil seit:** v0.2

**Prädikat.** `forall refactor.
yoneda_equivalent(refactor.before, refactor.after) ∨
declared_observer_change(refactor)`. Ein Refactoring, das beansprucht,
„Yoneda-äquivalent“ zu sein, muss tatsächlich jede Beobachterprojektion
erhalten (gemäß [`yoneda_equivalent`](../../verification/proofs)) — oder,
falls sich der Beobachter-Funktor tatsächlich ändert, muss das
Refactoring diese Änderung explizit deklarieren.

**Warum das wichtig ist.** Yoneda-Inäquivalenz ist die stärkste Form
beobachtbarer architektonischer Veränderung: Das Cog *erscheint*
mindestens einem nachgelagerten Konsumenten *anders*. Ein als „sicher“
behauptetes, aber Yoneda-inäquivalentes Refactoring ist eine versteckte
inkompatible Änderung.

**Behebung.** Stellen Sie entweder die Yoneda-Äquivalenz wieder her
(typischerweise durch Erhaltung aller fünf kanonischen Beobachter —
`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`, `Adversary`) oder
annotieren Sie das Refactoring als beobachterverändernd und
benachrichtigen Sie nachgelagerte Konsumenten.

---

## Siehe auch {#see-also}

- [Übersicht des Anti-Pattern-Katalogs](./overview.md) — die
  Übersichtsseite mit der vollständigen 32-Einträge-Tabelle.
- [Capability- und Kompositionskern (AP-001..AP-010)](./classical.md)
- [Grenz-/Lifecycle-/Capability-Ontologie (AP-011..AP-026)](./articulation.md)
- [MTAC-Architekturseite](../mtac.md) — die modal-temporalen Primitive,
  die dieses Band erweitert.
- [Adjunktionen](../adjunctions.md) — die formale Grundlage für
  AP-029 `MissedAdjoint`.
- [Kontrafaktisches Schließen](../counterfactual.md) — die formale
  Grundlage für AP-028 `CounterfactualBrittleness`.
