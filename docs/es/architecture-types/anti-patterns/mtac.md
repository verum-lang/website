---
sidebar_position: 5
title: "Antipatrones modales-temporales (AP-027 .. AP-032)"
description: "La banda MTAC: inconsistencia temporal, fragilidad contrafáctica, adjunto omitido, violación de propiedad universal, evolución fantasma, refactorización no equivalente según Yoneda."
slug: "/es/docs/architecture-types/anti-patterns/mtac"
locale: "es"
canonicalId: "architecture-types/anti-patterns/mtac"
canonicalSha256: "17c16c0fdacbb116"
---

# Antipatrones modales-temporales (AP-027 .. AP-032) {#modal-temporal-anti-patterns-ap-027-ap-032}

La banda 3 cubre defectos arquitectónicos en el **cálculo arquitectónico
modal-temporal** (según spec §20–§23). Los patrones de esta banda
requieren entradas adicionales más allá de la `Shape` del cog —
específicamente los campos de [`DiagnosticContext`](../../reference/glossary)
`temporal_samples`, `counterfactual_pairs`,
`refactorings_without_adjoint`, `claimed_universal_property` /
`uniqueness_witness`, `declared_evolutions` y
`yoneda_observer_diff`.

Por ello, estos patrones se disparan en la fase **bundle**, cuando la
puerta de auditoría tiene acceso al proyecto completo más las muestras
modales-temporales suministradas por el desarrollador o el arnés de
auditoría.

Esta página parafrasea el predicado de cada entrada a partir del catálogo
canónico de antipatrones y sus predicados por patrón. Para la
estructura general del catálogo véase [Resumen de
antipatrones](./overview.md). Para las primitivas de MTAC propiamente
dichas véase [la página de arquitectura MTAC](../mtac.md).

---

## AP-027 — TemporalInconsistency {#ap-027}

**Severidad:** error · **Fase:** bundle · **Estable desde:** v0.2

**Predicado.** `forall (t1, shape1), (t2, shape2) ∈
DiagnosticContext.temporal_samples.
shape1.foundation == shape2.foundation`. A través de cada par de puntos
temporales muestreados, el fundamento del cog debe permanecer estable.

**Por qué importa.** Un invariante `Always(Φ)` de MTAC exige que `Φ` se
cumpla en todo punto temporal futuro. La estabilidad del fundamento es la
instancia canónica de esto para la arquitectura: un cog que es HoTT en t₀
y Cubical en t₁ tiene efectivamente dos arquitecturas distintas, y
cualquier teorema citado a través de la frontera temporal pierde su
fuerza metateórica.

**Diagnóstico.**
```text
ATS-V-AP-027 [error] in cog `my_app.alpha`:
  Foundation drifts across time samples (detected at Future(1735689600))
  An MTAC `Always(Φ)` invariant requires the foundation to be stable across
  all time points. This cog's temporal samples show foundation drift
  between time points.
```

**Remediación.** Alinea el fundamento a lo largo de la trayectoria
(elige un fundamento y manténlo), o añade un
`@arch_corpus(foundation_bridge, ...)` explícito que demuestre que el
cambio de fundamento preserva el significado.

---

## AP-028 — CounterfactualBrittleness {#ap-028}

**Severidad:** error · **Fase:** bundle · **Estable desde:** v0.2

**Predicado.** `forall pair ∈
DiagnosticContext.counterfactual_pairs.
forall inv ∈ pair.stability_invariants. holds(inv, pair.base) ∧
holds(inv, pair.alternative)`. Los invariantes de estabilidad de cada
par contrafáctico deben cumplirse tanto bajo la decisión base como bajo
la decisión alternativa.

**Por qué importa.** La fragilidad contrafáctica es el análogo
arquitectónico de «esto solo funciona porque elegimos X»: el sistema
supera sus pruebas debido a una decisión arbitraria, y una decisión
alternativa (una elección distinta de marco, una topología distinta)
rompería silenciosamente invariantes que la auditoría creía
estructurales.

**Remediación.** Generaliza el cog para que los invariantes se cumplan
bajo ambas decisiones (la solución arquitectónica), o elimina el
invariante del contrato del par contrafáctico (la solución declarativa:
admitir honestamente la fragilidad).

---

## AP-029 — MissedAdjoint {#ap-029}

**Severidad:** error · **Fase:** bundle · **Estable desde:** v0.2

**Predicado.** `forall refactor ∈
DiagnosticContext.refactorings_without_adjoint.
exists adjoint(refactor)`. Toda refactorización declarada debe tener su
par adjunto inverso declarado (según `AdjunctionWitness` en
[`arch_mtac`](../mtac.md)).

**Por qué importa.** Las refactorizaciones son funtores `F: Old → New`.
Una refactorización sin su adjunto derecho `G: New → Old` no puede
deshacerse: la arquitectura pierde opcionalidad. Toda refactorización
canónica (Inline ⊣ Extract, Specialise ⊣ Generalise, Decompose ⊣
Compose, Strengthen ⊣ Weaken) es un par adjunto; declarar solo una mitad
es una omisión.

**Remediación.** Añade el funtor inverso a la declaración de la
refactorización. [`AdjunctionWitness`](../adjunctions) porta
`forward_name`, `backward_name`, además de las listas de propiedades
`preserved` / `gained`.

---

## AP-030 — UniversalPropertyViolation {#ap-030}

**Severidad:** sugerencia · **Fase:** bundle · **Estable desde:** v0.2

**Predicado.** `DiagnosticContext.claimed_universal_property.is_some() ⇒
DiagnosticContext.uniqueness_witness.is_some()`. Toda unicidad por
propiedad universal afirmada debe aportar un testigo.

**Por qué importa.** Las afirmaciones de propiedad universal («este es
EL único cog que satisface X») son más fuertes que las afirmaciones
existenciales; sin un testigo de unicidad, la afirmación es un error de
categoría.

**Remediación.** Aporta el testigo de unicidad (un término de prueba o
un argumento estructural), o debilita la afirmación a existencial.

---

## AP-031 — PhantomEvolution {#ap-031}

**Severidad:** error · **Fase:** bundle · **Estable desde:** v0.2

**Predicado.** `forall e : ArchEvolution ∈
DiagnosticContext.declared_evolutions.
satisfiable(e.trigger)`. Toda ruta de evolución declarada debe tener un
disparador satisfacible.

**Por qué importa.** Una evolución fantasma es una ruta de evolución que
la arquitectura *promete* pero no puede activar. La crónica de auditoría
vería la evolución como carga portante para la hoja de ruta del
proyecto; en la práctica el sistema nunca alcanza el disparador, por lo
que la evolución es código muerto.

**Remediación.** Elimina la evolución fantasma de la declaración, o
modifica el disparador para que sea satisfacible en algún estado
realista.

---

## AP-032 — YonedaInequivalentRefactor {#ap-032}

**Severidad:** sugerencia · **Fase:** bundle · **Estable desde:** v0.2

**Predicado.** `forall refactor.
yoneda_equivalent(refactor.before, refactor.after) ∨
declared_observer_change(refactor)`. Una refactorización declarada como
«equivalente según Yoneda» debe preservar realmente toda proyección de
observador (según [`yoneda_equivalent`](../../verification/proofs)) — o,
si el funtor de observador realmente cambia, la refactorización debe
declarar ese cambio explícitamente.

**Por qué importa.** La no equivalencia según Yoneda es la forma más
fuerte de cambio arquitectónico observable: el cog *parece diferente*
para al menos un consumidor aguas abajo. Una refactorización declarada
como «segura» pero no equivalente según Yoneda es un cambio incompatible
oculto.

**Remediación.** Restaura la equivalencia según Yoneda (típicamente
preservando los cinco observadores canónicos — `EndUser`, `PeerCog`,
`Stakeholder`, `Auditor`, `Adversary`), o anota la refactorización como
modificadora de observadores y notifica a los consumidores aguas abajo.

---

## Véase también {#see-also}

- [Resumen del catálogo de antipatrones](./overview.md) — la página de
  indexación con la tabla completa de 32 entradas.
- [Núcleo de capacidades y composición (AP-001..AP-010)](./classical.md)
- [Ontología de frontera / ciclo de vida / capacidad (AP-011..AP-026)](./articulation.md)
- [Página de arquitectura MTAC](../mtac.md) — las primitivas
  modales-temporales que esta banda extiende.
- [Adjunciones](../adjunctions.md) — el respaldo formal para
  AP-029 `MissedAdjoint`.
- [Razonamiento contrafáctico](../counterfactual.md) — el respaldo
  formal para AP-028 `CounterfactualBrittleness`.
