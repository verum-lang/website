---
sidebar_position: 11
title: "Motor de razonamiento contrafactual"
description: "Razonamiento no destructivo de tipo «¿qué pasaría si...?» sobre Shapes arquitectónicos: eliminar una primitiva, cambiar una Foundation, degradar un Lifecycle y comprobar qué invariantes se mantienen en ambos escenarios."
slug: "/es/docs/architecture-types/counterfactual"
locale: "es"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "ea7e2bebe345c0f6"
---

# Motor de razonamiento contrafactual {#counterfactual-reasoning-engine}

ATS-V incluye un **evaluador contrafactual no destructivo**: un
motor de razonamiento que responde a *«¿qué le ocurriría a los invariantes
de este proyecto si cambiáramos una primitiva arquitectónica?»*
sin modificar ningún código fuente, sin recompilar el proyecto
y sin perturbar la auditoría en curso.

El motor forma parte de la tubería de auditoría (`verum audit
--counterfactual`) y produce informes estructurados aptos para
archivar en las crónicas de auditoría. Los informes orientan las decisiones
de diseño: *¿es frágil este invariante? ¿eliminar una restricción de Foundation
rompe nuestra garantía de solidez? ¿elevar un `[H]` Hypothesis
a `[T]` Theorem estabilizaría nuestro grafo de importaciones?*

Esta página explica las primitivas del motor, qué tipos de
contrafactuales maneja y cómo leer los informes.

## 1. Casos de uso motivadores {#1-the-motivating-use-cases}

Tres preguntas concretas que responde el motor.

### 1.1 *«¿Es frágil este invariante?»* {#1-1-is-this-invariant-fragile}

Un proyecto declara un invariante —por ejemplo, «ningún cog en
`Tier.Aot` puede importar un cog en `Tier.Interp`»—. El invariante
se cumple hoy. El ingeniero quiere saber: *si relajamos la
restricción introduciendo un nuevo puente de nivel, ¿el
invariante sigue cumpliéndose bajo el escenario relajado?*

El motor evalúa el invariante tanto bajo el escenario base como bajo el
escenario contrafactual, clasifica el resultado e informa.

### 1.2 *«¿Qué pasaría si elimináramos una primitiva?»* {#1-2-what-if-we-dropped-a-primitive}

El proyecto Verum considera retirar una primitiva obsoleta —por ejemplo,
la variante heredada `Lifecycle.Plan`—. Antes de eliminarla, el
ingeniero quiere saber: *¿qué invariantes se cumplen actualmente gracias
a la existencia de `Plan`? ¿eliminarla causaría regresiones aguas abajo?*

El motor simula un proyecto en el que `Plan` no existe,
reevalúa cada invariante e informa los deltas.

### 1.3 *«¿Es no vacua la auditoría?»* {#1-3-is-the-audit-non-vacuous}

Un revisor escéptico se pregunta: *la auditoría informa 31 de 32
antipatrones como `ok`, pero ¿esos veredictos `ok` reflejan realmente
sustancia o son tautológicos?*

El motor construye escenarios contrafactuales diseñados para
*violar* cada antipatrón y confirma que la auditoría informa
la violación. Una auditoría que aprobara tautológicamente informaría todos
los contrafactuales como aún aprobados; una auditoría sustantiva informa
cada violación correctamente. Este es el *anclaje de vivacidad* (*liveness pin*) de la auditoría.

## 2. El veredicto de cuatro ramas {#2-the-four-arm-verdict}

Para cada evaluación contrafactual, el motor emite uno de cuatro
veredictos:

| Veredicto | Significado |
|-----------|-------------|
| **HoldsBoth** | El invariante se cumple tanto en el escenario base como en el contrafactual. ✓ — el invariante es *estable*. |
| **HoldsBaseOnly** | El invariante se cumple en la base pero se rompe en el contrafactual. ✗ — el invariante es *frágil* (depende de la primitiva no modificada). |
| **HoldsVarOnly** | El invariante se cumple en el contrafactual pero no en la base. ⚠ — el invariante es una *mejora no realizada*; el cambio *corregiría* algo. |
| **HoldsNeither** | El invariante falla en ambos escenarios. ✗✗ — el invariante es *fundamentalmente inestable*; la afirmación del proyecto es incorrecta. |

Un proyecto *estable* tiene todos sus informes contrafactuales en `HoldsBoth`.
Un proyecto con resultados `HoldsBaseOnly` tiene invariantes frágiles;
el ingeniero lee cada invariante frágil y decide si
la dependencia es intencional (p. ej., «sí, este invariante
requiere Tier.Aot; eso forma parte del diseño») o accidental
(refactorizar para eliminar la dependencia).

## 3. Tipos primitivos — `ArchProposition` y `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

El motor trabaja en dos niveles:

### 3.1 `ArchProposition` — invariantes simbólicos {#3-1-archproposition-symbolic-invariants}

`ArchProposition` es la forma simbólica de un invariante
arquitectónico. La batería canónica cubre proposiciones como:

- «todo cog con Lifecycle `[T]` compone únicamente con cogs `[T]/[D]/[C]`»
  (regresión de ciclo de vida).
- «ningún cog importa entre Foundations sin un puente» (deriva de
  Foundation).
- «cada axioma de marco está enumerado» (completitud del inventario de
  axiomas).
- «cada pasada de generación de código está descargada o tiene un
  IOU publicado» (atestación de codegen).

Una proposición se evalúa contra un estado del proyecto: la unión
del `Shape` de cada cog anotado más el grafo entre cogs.

### 3.2 `ArchMetric` — línea base cuantitativa {#3-2-archmetric-quantitative-baseline}

`ArchMetric` es una línea base numérica por proyecto. La batería
predeterminada incluye 11 métricas:

| Métrica | Qué cuenta |
|---------|------------|
| `total_annotated_cogs` | Cogs con `@arch_module(...)` |
| `theorem_cogs` | Cogs con `Lifecycle.Theorem(...)` |
| `definition_cogs` | Cogs con `Lifecycle.Definition` |
| `conditional_cogs` | Cogs con `Lifecycle.Conditional(...)` |
| `postulate_cogs` | Cogs con `Lifecycle.Postulate(...)` |
| `hypothesis_cogs` | Cogs con `Lifecycle.Hypothesis(...)` |
| `interpretation_cogs` | Cogs con `Lifecycle.Interpretation(...)` |
| `framework_axioms` | Marcadores `@framework(...)` distintos |
| `composes_with_edges` | Total de aristas en el grafo de composición |
| `cross_foundation_edges` | Aristas que atraviesan Foundations incompatibles |
| `boundary_invariant_count` | Declaraciones `BoundaryInvariant` distintas |

Las métricas son *deltas* bajo el contrafactual: el informe muestra
cuántos cogs cambian de Lifecycle, cuántas aristas se añaden o eliminan
y cuántos axiomas de marco se introducen.

## 4. El esquema `CounterfactualReport` {#4-the-counterfactualreport-schema}

Cada evaluación produce un `CounterfactualReport`:

```json
{
  "schema_version": 1,
  "verum_version": "0.x.y",
  "generated_at": "2026-05-02T15:30:00Z",
  "scenario": {
    "base":          { "name": "current", "primitives_dropped": [], "primitives_added": [] },
    "counterfactual":{ "name": "without-Plan", "primitives_dropped": ["Lifecycle.Plan"] }
  },
  "propositions": [
    {
      "proposition": "lifecycle_regression_zero",
      "verdict": "HoldsBoth",
      "base_witness":         { "regressions": 0 },
      "counterfactual_witness":{ "regressions": 0 }
    },
    {
      "proposition": "no_legacy_plan_in_strict",
      "verdict": "HoldsBaseOnly",
      "base_witness":         { "violations": 0, "reason": "Plan exists" },
      "counterfactual_witness":{ "violations": 4, "offending_cogs": [...] }
    }
  ],
  "metrics": [
    {
      "metric": "total_annotated_cogs",
      "base":           267,
      "counterfactual": 263,
      "delta":          -4
    }
  ]
}
```

La versión de esquema 1 es el esquema actual; las versiones futuras del
esquema preservarán la compatibilidad hacia adelante.

## 5. Manejo de invariantes vacíos {#5-empty-invariant-handling}

Una cuestión sutil de corrección: *¿qué informa el motor cuando
el conjunto de invariantes está vacío?* La política predeterminada es **«invariantes
vacíos → inestable por defecto»**. Un conjunto de invariantes vacío
indica que el ingeniero ha olvidado especificar qué quiere
que sea verdadero; informar `HoldsBoth` sería vacuo.

Este valor predeterminado aparece como `HoldsNeither` en el informe: ambos
escenarios fallan la comprobación de invariante vacío. La solución: declarar
invariantes explícitos. Este valor predeterminado protege contra la
tautología silenciosa.

## 6. La batería predeterminada de cinco entradas {#6-the-five-entry-default-battery}

La invocación predeterminada `--counterfactual` ejecuta una batería de cinco
entradas diseñada para ejercitar cada rama de `InvariantStatus`:

| # | Nombre de batería | Veredicto diseñado |
|---|-------------------|--------------------|
| 1 | `lifecycle_regression_zero_base` | `HoldsBoth` (✓) |
| 2 | `legacy_plan_removal` | `HoldsBaseOnly` (frágil) |
| 3 | `tier_bridge_introduction` | `HoldsVarOnly` (mejora) |
| 4 | `empty_invariant_pin` | `HoldsNeither` (centinela) |
| 5 | `foundation_drift_recovery` | `HoldsBoth` tras puente |

Cada rama de veredicto queda ejercitada. Un error en el motor que confundiera
dos ramas saldría a la luz de inmediato porque cambiaría el veredicto
de al menos una entrada.

## 7. Lectura de un informe `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` es la rama más informativa: identifica los
invariantes frágiles. Un flujo de trabajo típico:

1. El ingeniero ejecuta `verum audit --counterfactual` y observa
   una entrada `HoldsBaseOnly`.
2. El campo `counterfactual_witness` de la entrada lista los cogs o aristas
   que fallarían bajo el contrafactual.
3. El ingeniero pregunta: *¿es intencional esta dependencia?*
   - **Sí**: el invariante está ligado arquitectónicamente a la
     primitiva no modificada. Documentar la dependencia en la
     anotación de la proposición.
   - **No**: refactorizar para eliminar la dependencia y volver a ejecutar.
4. Volver a ejecutar; la entrada ahora informa `HoldsBoth`.

La disciplina convierte «esperamos que la arquitectura sea estable» en
«tenemos informes explícitos de cada fragilidad, con documentación
de qué fragilidades son intencionales».

## 8. Escenarios contrafactuales personalizados {#8-custom-counterfactual-scenarios}

La batería predeterminada no es exhaustiva. Los escenarios personalizados se
declaran en `verum.toml`:

```toml
[ats_v.counterfactual.scenarios.demote-research]
description = "What if research cogs lose [T] status?"
primitives_dropped = []
primitives_modified = [
    { cog = "research.*", lifecycle = "Lifecycle.Hypothesis(Medium)" }
]
invariants = [
    "no_research_cited_from_production",
    "production_audit_remains_load_bearing"
]
```

Los escenarios personalizados se ejecutan junto con la batería predeterminada. El informe
combinado se archiva como un único paquete (*bundle*).

## 9. La tabla de despacho — predicados de invariantes {#9-the-dispatch-table-invariant-predicates}

Cada proposición que el motor evalúa está registrada en una
**tabla de despacho**: una correspondencia estática de nombre de proposición a
función predicado:

| Proposición | Predicado |
|-------------|-----------|
| `lifecycle_regression_zero` | recorrer cada arista de composición, contar violaciones de rango |
| `no_legacy_plan_in_strict` | recorrer cada cog con `strict: true`, contar `Plan(...)` |
| `tier_bridge_present_for_mixing` | recorrer cada arista Tier.Aot ↔ Tier.Interp, comprobar atributo puente |
| `framework_axiom_inventory_complete` | enumerar marcadores `@framework(...)`, comprobar coincidencia con el registro de auditoría |
| `codegen_attestation_no_orphans` | enumerar pasadas de codegen, comprobar que cada entrada tenga Discharged/AdmittedWithIou |
| `kernel_v0_roster_filesystem_match` | recorrer manifiesto kernel_v0, comprobar sistema de archivos |
| `differential_kernel_zero_disagreements` | ejecutar diff-kernel sobre certificados canónicos |

La tabla de despacho es en sí misma un artefacto arquitectónico: añadir
una proposición requiere añadir un predicado, registrarlo en la
tabla y añadir una entrada de batería que lo ejercite. La crónica de
auditoría registra entonces el veredicto de la nueva proposición.

## 10. Referencias cruzadas {#10-cross-references}

- [Resumen del catálogo de antipatrones](./anti-patterns/overview.md) — el
  catálogo de defectos arquitectónicos que expresan las proposiciones.
- [Adjunciones](./adjunctions.md) — un motor relacionado que
  reconoce movimientos contrafactuales *recuperables*.
- [MTAC](./mtac.md) — el vocabulario modal-temporal que
  formaliza los roles de observador en el razonamiento contrafactual.
- [Protocolo de auditoría](./audit-protocol.md) — el ejecutor de compuertas.
- [Verificación → compuertas de solidez](../verification/soundness-gates.md)
  — la formalización a nivel de predicados.
