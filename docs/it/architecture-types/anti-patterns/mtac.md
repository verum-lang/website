---
sidebar_position: 5
title: "Anti-pattern modali-temporali (AP-027 .. AP-032)"
description: "La banda MTAC: inconsistenza temporale, fragilità controfattuale, aggiunto mancante, violazione della proprietà universale, evoluzione fantasma, refactoring Yoneda-inequivalente."
slug: "/it/docs/architecture-types/anti-patterns/mtac"
locale: "it"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Anti-pattern modali-temporali (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

La Banda 3 copre i difetti architetturali nel **calcolo architetturale
modale-temporale** (secondo la spec §20–§23). I pattern di questa banda
richiedono input aggiuntivi oltre alla `Shape` del cog — nello specifico
i campi di [`DiagnosticContext`](../../reference/glossary)
`temporal_samples`, `counterfactual_pairs`,
`refactorings_without_adjoint`, `claimed_universal_property` /
`uniqueness_witness`, `declared_evolutions` e `yoneda_observer_diff`.

Questi pattern si attivano pertanto nella fase **bundle**, quando il gate
di audit ha accesso all'intero progetto oltre ai campioni
modali-temporali forniti dall'harness di audit.

Questa pagina parafrasa il predicato di ciascuna voce da
`crates/verum_kernel/src/arch_anti_pattern.rs`. Per la struttura
complessiva del catalogo si veda
[Panoramica sugli anti-pattern](./overview.md). Per le primitive MTAC
vere e proprie si veda [la pagina sull'architettura MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Severità:** errore · **Fase:** bundle · **Banda:** mtac

**Predicato.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. Attraverso ogni coppia di istanti
temporali campionati (quando sono forniti almeno due campioni), il
fondamento del cog deve rimanere stabile.

**Perché è importante.** Un invariante MTAC `Always(Φ)` richiede che `Φ`
valga in ogni istante temporale futuro. La stabilità del fondamento è
l'istanza canonica di questo principio per l'architettura: un cog che è
HoTT a `t₀` e Cubical a `t₁` presenta due fondamenti meta-teorici
distinti, e qualsiasi teorema citato attraverso il confine temporale
perde la propria forza meta-teorica.

**Diagnostica.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remediazione.** Allineare il fondamento lungo tutta la traiettoria
(mantenendo un unico fondamento tra i campioni temporali), oppure
dichiarare un ponte di fondamento esplicito tramite
`@arch_corpus(foundation_bridges: [...])` o `@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Severità:** avviso · **Fase:** bundle · **Banda:** mtac

**Predicato.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Ogni coppia di decisioni
controfattuali dichiarata deve specificare almeno un invariante di
stabilità che viene valutato tra la decisione base e quella alternativa.

**Perché è importante.** La fragilità controfattuale è l'analogo
architetturale del dichiarare la stabilità in assenza di prove: uno
scambio di decisioni con una lista `stability_invariants` vuota non
asserisce nulla su ciò che sopravvive quando viene scelta una decisione
alternativa.

**Remediazione.** Popolare `stability_invariants` su ciascun
`CounterfactualPair` (ad esempio `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) e verificare che ogni invariante
elencato valga sotto entrambe le decisioni mediante il valutatore
controfattuale.

---

## AP-029 — MissedAdjoint {#ap-029}

**Severità:** avviso · **Fase:** bundle · **Banda:** mtac

**Predicato.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Ogni refactoring dichiarato deve avere la propria coppia aggiunta inversa
dichiarata (tramite `AdjunctionWitness` in
[`core.architecture.mtac`](../mtac.md)).

**Perché è importante.** I refactoring sono funtori `F: Old → New`. Un
refactoring privo del proprio aggiunto destro `G: New → Old` non può
essere annullato — l'architettura perde opzionalità. Ogni refactoring
canonico (`Inline ⊣ Extract`, `Specialise ⊣ Generalise`,
`Decompose ⊣ Compose`, `Strengthen ⊣ Weaken`) è una coppia aggiunta;
dichiararne solo metà viola la disciplina di reversibilità.

**Remediazione.** Abbinare ciascun refactoring alla sua controparte
aggiunta in [`AdjunctionWitness`](../adjunctions) (`forward_name`,
`backward_name`, `preserved` e `gained`), oppure contrassegnare
esplicitamente l'evoluzione come irreversibile
(`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Severità:** errore · **Fase:** bundle · **Banda:** mtac

**Predicato.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Ogni unicità di
proprietà universale dichiarata deve essere accompagnata da un testimone.

**Perché è importante.** Le asserzioni di proprietà universale ("questo è
l'unico cog che soddisfa X") sono più forti delle asserzioni
esistenziali; senza un testimone di unicità, il cog non può fungere da
modello Yoneda-canonico.

**Remediazione.** Fornire `uniqueness_witness` insieme all'asserzione di
proprietà universale, oppure indebolire l'asserzione a esistenziale.

---

## AP-031 — PhantomEvolution {#ap-031}

**Severità:** avviso · **Fase:** bundle · **Banda:** mtac

**Predicato.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Ogni percorso evolutivo
dichiarato deve recare un trigger concreto e soddisfacibile anziché una
stringa vuota o `"never"`.

**Perché è importante.** Un'evoluzione fantasma è un percorso evolutivo
che l'architettura *dichiara* con un trigger che non può mai attivarsi.
Fuorvia i revisori umani e gli strumenti automatici inducendoli a
supporre l'esistenza di un percorso di aggiornamento quando il sistema non
può mai raggiungere il trigger.

**Remediazione.** Fornire una condizione di trigger concreta sulla voce
`ArchEvolution` oppure rimuovere la dichiarazione di evoluzione.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Severità:** errore · **Fase:** bundle · **Banda:** mtac

**Predicato.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, e (sotto il
controllo di chiusura AT-3 `check_yoneda_canonical_roster_complete_v`)
ogni verdetto `equivalent: true` dichiarato in `yoneda_verdicts_claimed`
deve coprire tutti e cinque gli osservatori canonici (`EndUser`,
`PeerCog`, `Stakeholder`, `Auditor`, `Adversary`).

**Perché è importante.** Per il principio architetturale di Yoneda, due
architetture sono Yoneda-equivalenti se e solo se la proiezione di ogni
osservatore canonico concorda (si veda
[`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)). Un refactoring
dichiarato Yoneda-equivalente mentre modifica la proiezione per un
qualsiasi osservatore — oppure omette osservatori canonici dal controllo
— è un'asserzione di equivalenza non valida.

**Remediazione.** Aggiornare il refactoring affinché tutti e cinque gli
osservatori canonici (`observer_full_canonical_roster()`) concordino,
oppure declassare l'asserzione a una relazione strutturale più debole e
notificare gli osservatori interessati.

---

## Vedi anche {#see-also}

- [Panoramica del catalogo degli anti-pattern](./overview.md) — pagina
  indice con la tabella completa delle 46 voci e la banda di onestà
  delle prove (AP-041..AP-046).
- [Nucleo capability / composizione (AP-001..AP-010)](./classical.md)
- [Ontologia di confine / ciclo di vita / capability + igiene dell'articolazione CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Pagina sull'architettura MTAC](../mtac.md) — primitive
  modali-temporali estese da questa banda.
- [Aggiunzioni](../adjunctions.md) — fondamento formale per AP-029
  `MissedAdjoint`.
- [Ragionamento controfattuale](../counterfactual.md) — fondamento
  formale per AP-028 `CounterfactualBrittleness`.
