---
sidebar_position: 5
title: "Antipatrones modales-temporales (AP-027 .. AP-032)"
description: "La banda MTAC: inconsistencia temporal, fragilidad contrafáctica, adjunto omitido, violación de propiedad universal, evolución fantasma, refactorización no equivalente según Yoneda."
slug: "/es/docs/architecture-types/anti-patterns/mtac"
locale: "es"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "fd3e684d0a69595b"
---

# Antipatrones modales-temporales (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

La banda 3 cubre defectos arquitectónicos en el **cálculo arquitectónico
modal-temporal** (según spec §20–§23). Los patrones de esta banda requieren
entradas adicionales más allá de la `Shape` del cog — específicamente los
campos de [`DiagnosticContext`](../../reference/glossary)
`temporal_samples`, `counterfactual_pairs`, `refactorings_without_adjoint`,
`claimed_universal_property` / `uniqueness_witness`, `declared_evolutions` y
`yoneda_observer_diff`.

Por ello, estos patrones se disparan en la fase **bundle**, cuando la puerta
de auditoría tiene acceso al proyecto completo más las muestras
modales-temporales suministradas por el arnés de auditoría.

Esta página parafrasea el predicado de cada entrada a partir de
`crates/verum_kernel/src/arch_anti_pattern.rs`. Para la estructura general
del catálogo véase [Resumen de antipatrones](./overview.md). Para las
primitivas de MTAC propiamente dichas véase
[la página de arquitectura MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Severidad:** error · **Fase:** bundle · **Banda:** mtac

**Predicado.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. A través de cada par de puntos
temporales muestreados (cuando se proporcionan al menos dos muestras), el
fundamento del cog debe permanecer estable.

**Por qué importa.** Un invariante `Always(Φ)` de MTAC exige que `Φ` se
cumpla en todo punto temporal futuro. La estabilidad del fundamento es la
instancia canónica de esto para la arquitectura: un cog que es HoTT en `t₀` y
Cubical en `t₁` tiene dos fundamentos metateóricos distintos, y cualquier
teorema citado a través de la frontera temporal pierde su fuerza metateórica.

**Diagnóstico.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at "future")
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remediación.** Alinea el fundamento a lo largo de la trayectoria (mantén un
único fundamento a través de las muestras temporales), o declara un puente de
fundamento explícito mediante `@arch_corpus(foundation_bridges: [...])` o
`@framework(bridge_corpus, ...)`.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Severidad:** advertencia · **Fase:** bundle · **Banda:** mtac

**Predicado.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
!pair.stability_invariants.is_empty()`. Todo par de decisiones contrafácticas
declarado debe especificar al menos un invariante de estabilidad que se
evalúe a través de la decisión base y la decisión alternativa.

**Por qué importa.** La fragilidad contrafáctica es el análogo arquitectónico
de afirmar estabilidad a partir de la ausencia de evidencia: un intercambio de
decisión con una lista `stability_invariants` vacía no afirma nada sobre lo
que sobrevive cuando se elige una decisión alternativa.

**Remediación.** Rellena `stability_invariants` en cada `CounterfactualPair`
(por ejemplo `[ArchProposition.PublicApiUnchanged,
ArchProposition.FoundationStable]`) y verifica que cada invariante listado se
cumpla bajo ambas decisiones mediante el evaluador contrafáctico.

---

## AP-029 — MissedAdjoint {#ap-029}

**Severidad:** advertencia · **Fase:** bundle · **Banda:** mtac

**Predicado.** `DiagnosticContext.refactorings_without_adjoint.is_empty()`.
Toda refactorización declarada debe tener declarado su par adjunto inverso
(mediante `AdjunctionWitness` en [`core.architecture.mtac`](../mtac.md)).

**Por qué importa.** Las refactorizaciones son funtores `F: Old → New`. Una
refactorización sin su adjunto derecho `G: New → Old` no puede deshacerse: la
arquitectura pierde opcionalidad. Toda refactorización canónica
(`Inline ⊣ Extract`, `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
`Strengthen ⊣ Weaken`) es un par adjunto; declarar solo una mitad infringe la
disciplina de reversibilidad.

**Remediación.** Empareja cada refactorización con su contraparte adjunta en
[`AdjunctionWitness`](../adjunctions) (`forward_name`, `backward_name`,
`preserved` y `gained`), o marca la evolución explícitamente como irreversible
(`Reversibility.Irreversible`).

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Severidad:** error · **Fase:** bundle · **Banda:** mtac

**Predicado.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Toda unicidad por propiedad
universal afirmada debe aportar un testigo.

**Por qué importa.** Las afirmaciones de propiedad universal («este es el
único cog que satisface X») son más fuertes que las afirmaciones
existenciales; sin un testigo de unicidad, el cog no puede servir como modelo
canónico según Yoneda.

**Remediación.** Aporta `uniqueness_witness` junto con la afirmación de
propiedad universal, o debilita la afirmación a existencial.

---

## AP-031 — PhantomEvolution {#ap-031}

**Severidad:** advertencia · **Fase:** bundle · **Banda:** mtac

**Predicado.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
!e.trigger.is_empty() ∧ e.trigger != "never"`. Toda ruta de evolución
declarada debe llevar un disparador concreto y satisfacible en lugar de una
cadena vacía o `"never"`.

**Por qué importa.** Una evolución fantasma es una ruta de evolución que la
arquitectura *declara* con un disparador que nunca puede activarse. Induce a
error a revisores humanos y herramientas automatizadas al hacer suponer que
existe una ruta de actualización cuando el sistema nunca puede alcanzar el
disparador.

**Remediación.** Proporciona una condición de disparador concreta en la
entrada `ArchEvolution` o elimina la declaración de evolución.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Severidad:** error · **Fase:** bundle · **Banda:** mtac

**Predicado.** `forall (observer, equivalent) ∈
DiagnosticContext.yoneda_observer_diff. equivalent == true`, y (bajo la
comprobación de cierre AT-3 `check_yoneda_canonical_roster_complete_v`) todo
veredicto `equivalent: true` afirmado en `yoneda_verdicts_claimed` debe cubrir
los cinco observadores canónicos (`EndUser`, `PeerCog`, `Stakeholder`,
`Auditor`, `Adversary`).

**Por qué importa.** Por el principio arquitectónico de Yoneda, dos
arquitecturas son equivalentes según Yoneda si y solo si la proyección de cada
observador canónico coincide (véase
[`core.architecture.yoneda`](../operationalisation.md#2-10-core-architecture-yoneda)). Una refactorización
afirmada como equivalente según Yoneda mientras cambia la proyección para
algún observador — o que omite observadores canónicos en la comprobación — es
una afirmación de equivalencia no sólida.

**Remediación.** Actualiza la refactorización para que los cinco observadores
canónicos (`observer_full_canonical_roster()`) coincidan, o degrada la
afirmación a una relación estructural más débil y notifica a los observadores
afectados.

---

## Véase también {#see-also}

- [Resumen del catálogo de antipatrones](./overview.md) — página de
  indexación con la tabla completa de 46 entradas y la banda de honestidad de
  pruebas (AP-041..AP-046).
- [Núcleo de capacidades y composición (AP-001..AP-010)](./classical.md)
- [Ontología de frontera / ciclo de vida / capacidad + higiene de articulación CVE (AP-011..AP-026 + AP-033..AP-040)](./articulation.md)
- [Página de arquitectura MTAC](../mtac.md) — primitivas modales-temporales
  que esta banda extiende.
- [Adjunciones](../adjunctions.md) — respaldo formal para
  AP-029 `MissedAdjoint`.
- [Razonamiento contrafáctico](../counterfactual.md) — respaldo formal para
  AP-028 `CounterfactualBrittleness`.
