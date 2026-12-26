---
sidebar_position: 5
title: "Modal-temporale Anti-Patterns (AP-027 .. AP-032)"
description: "Das MTAC-Band: temporale Inkonsistenz, kontrafaktische Fragilität, verfehlter Adjungierter, Verletzung universeller Eigenschaften, Phantom-Evolution, Yoneda-inäquivalentes Refactoring."
slug: "/de/docs/architecture-types/anti-patterns/mtac"
locale: "de"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Modal-temporale Anti-Patterns (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

Band 3 deckt architektonische Defekte im **modal-temporalen
Architekturkalkül** ab (gemäß Spec §20–§23). Patterns in diesem Band benötigen
über das `Shape` des Cogs hinaus weitere Eingaben — insbesondere die
[`DiagnosticContext`](../../reference/glossary)-Felder `temporal_samples`,
`counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`, `declared_evolutions` und
`yoneda_observer_diff`.

Diese Patterns lösen daher in der Phase **bundle** aus, sobald das Audit-Gate
Zugriff auf das vollständige Projekt sowie die von der Audit-Harness
bereitgestellten modal-temporalen Stichproben hat.

Diese Seite paraphrasiert das Prädikat jedes Eintrags aus
`crates/verum_kernel/src/arch_anti_pattern.rs`. Für die Gesamtstruktur des
Katalogs siehe [Anti-Pattern-Übersicht](./overview.md). Für die MTAC-Primitive
selbst siehe [die MTAC-Architekturseite](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Schweregrad:** Fehler · **Phase:** bundle · **Band:** mtac

**Prädikat.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Über jedes Paar abgetasteter
Zeitpunkte hinweg (sofern mindestens zwei Stichproben vorliegen) muss das
Fundament des Cogs stabil bleiben.

**Warum das wichtig ist.** Eine MTAC-Invariante `Always(Φ)` erfordert, dass `Φ`
zu jedem zukünftigen Zeitpunkt gilt. Fundamentstabilität ist die kanonische
Instanz hiervon für Architektur: Ein Cog, das zu `t₀` HoTT und zu `t₁` Cubical
ist, besitzt zwei verschiedene metatheoretische Fundamente, und jedes über die
Zeitgrenze hinweg zitierte Theorem verliert seine metatheoretische Stärke.

**Diagnose.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Behebung.** Gleichen Sie entweder das Fundament über die Trajektorie hinweg
an (behalten Sie ein Fundament über alle Zeitstichproben bei) oder deklarieren
Sie eine explizite Fundament-Brücke über
`@arch_corpus(foundation_bridges: [...])` oder `@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Schweregrad:** Warnung · **Phase:** bundle · **Band:** mtac

**Prädikat.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Jedes deklarierte kontrafaktische
Entscheidungspaar muss mindestens eine Stabilitätsinvariante angeben, die über
die Basis- und Alternativentscheidung hinweg ausgewertet wird.

**Warum das wichtig ist.** Kontrafaktische Fragilität ist das architektonische
Analogon dazu, Stabilität aus dem Fehlen von Evidenz zu behaupten: Ein
Entscheidungstausch mit leerer `stability_invariants`-Liste sagt nichts darüber
aus, was erhalten bleibt, wenn eine alternative Entscheidung gewählt wird.

**Behebung.** Befüllen Sie `stability_invariants` auf jedem `CounterfactualPair`
(zum Beispiel `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) und verifizieren Sie über den
kontrafaktischen Auswerter, dass jede aufgeführte Invariante unter beiden
Entscheidungen gilt.

---

## AP-029 — MissedAdjoint {#ap-029}

**Schweregrad:** Warnung · **Phase:** bundle · **Band:** mtac

**Prädikat.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`. Jedes
deklarierte Refactoring muss sein inverses adjungiertes Paar deklariert haben
(über `AdjunctionWitness` in [`core.architecture.mtac`](../mtac.md)).

**Warum das wichtig ist.** Refactorings sind Funktoren `F: Old → New`. Ein
Refactoring ohne seinen Rechtsadjungierten `G: New → Old` kann nicht rückgängig
gemacht werden — die Architektur verliert an Optionalität. Jedes kanonische
Refactoring (`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
`Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`) ist ein Adjungiertenpaar; nur
eine Hälfte zu deklarieren verletzt die Reversibilitätsdisziplin.

**Behebung.** Paaren Sie jedes Refactoring mit seinem adjungierten Gegenstück
in [`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved` und `gained`) oder markieren Sie die Evolution explizit als
unumkehrbar (`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Schweregrad:** Fehler · **Phase:** bundle · **Band:** mtac

**Prädikat.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Jede beanspruchte Eindeutigkeit
einer universellen Eigenschaft muss einen Zeugen mitführen.

**Warum das wichtig ist.** Behauptungen universeller Eigenschaften („Dies ist
das eindeutige Cog, das X erfüllt“) sind stärker als Existenzbehauptungen; ohne
Eindeutigkeitszeugen kann das Cog nicht als Yoneda-kanonisches Modell dienen.

**Behebung.** Liefern Sie entweder `uniqueness_witness` zusammen mit der
Behauptung der universellen Eigenschaft oder schwächen Sie die Behauptung zu
einer Existenzaussage ab.

---

## AP-031 — PhantomEvolution {#ap-031}

**Schweregrad:** Warnung · **Phase:** bundle · **Band:** mtac

**Prädikat.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Jeder deklarierte Evolutionspfad
muss einen konkreten, erfüllbaren Auslöser tragen statt einer leeren
Zeichenkette oder `"never"`.

**Warum das wichtig ist.** Eine Phantom-Evolution ist ein Evolutionspfad, den
die Architektur mit einem Auslöser *deklariert*, der niemals feuern kann. Sie
verleitet menschliche Prüfer und automatisierte Werkzeuge zu der Annahme, es
existiere ein Upgrade-Pfad, obwohl das System den Auslöser niemals erreichen
kann.

**Behebung.** Geben Sie entweder eine konkrete Auslöserbedingung für den
`ArchEvolution`-Eintrag an oder entfernen Sie die Evolutionsdeklaration.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Schweregrad:** Fehler · **Phase:** bundle · **Band:** mtac

**Prädikat.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, und (unter der
AT-3-Abschlussprüfung `check_yoneda_canonical_roster_complete_v`) muss jedes
beanspruchte Urteil `equivalent: true` in `yoneda_verdicts_claimed` alle fünf
kanonischen Beobachter (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
`Adversary`) abdecken.

**Warum das wichtig ist.** Nach dem architektonischen Yoneda-Prinzip sind zwei
Architekturen genau dann Yoneda-äquivalent, wenn die Projektionen aller
kanonischen Beobachter übereinstimmen (siehe
[`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)). Ein Refactoring, das
als Yoneda-äquivalent beansprucht wird, während es die Projektion für einen
Beobachter verändert — oder kanonische Beobachter in der Prüfung auslässt —,
ist eine unkorrekte Äquivalenzbehauptung.

**Behebung.** Aktualisieren Sie entweder das Refactoring so, dass alle fünf
kanonischen Beobachter (`observer_full_canonical_roster()`) übereinstimmen,
oder stufen Sie die Behauptung auf eine schwächere strukturelle Relation herab
und benachrichtigen Sie betroffene Beobachter.

---

## Siehe auch {#see-also}

- [Übersicht des Anti-Pattern-Katalogs](./overview.md) — Übersichtsseite mit
  der vollständigen 46-Einträge-Tabelle und dem Band für Beweisehrlichkeit
  (AP-041..AP-046).
- [Capability- und Kompositionskern (AP-001..AP-010)](./classical.md)
- [Grenz-/Lifecycle-/Capability-Ontologie + CVE-Artikulationshygiene (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [MTAC-Architekturseite](../mtac.md) — die modal-temporalen Primitive, die
  dieses Band erweitert.
- [Adjunktionen](../adjunctions.md) — formale Grundlage für AP-029
  `MissedAdjoint`.
- [Kontrafaktisches Schließen](../counterfactual.md) — formale Grundlage für
  AP-028 `CounterfactualBrittleness`.
