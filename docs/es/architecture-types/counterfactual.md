---
sidebar_position: 11
title: "Motor de razonamiento contrafactual"
description: "Razonamiento no destructivo de tipo «¿qué pasaría si...?» sobre Shapes arquitectónicos: compara decisiones base y alternativas a través de 11 métricas de línea base y cuatro veredictos relacionales de InvariantStatus."
slug: "/es/docs/architecture-types/counterfactual"
locale: "es"
canonicalId: "architecture-types/counterfactual"
canonicalSha256: "9c4d0d87a716ad1c"
---

# Motor de razonamiento contrafactual {#counterfactual-reasoning-engine}

ATS-V incluye un **evaluador contrafactual no destructivo**: un
motor de razonamiento que evalúa la forma arquitectónica de un cog
bajo una decisión base y una decisión alternativa sin modificar ningún
código fuente, sin cambiar implementaciones y sin perturbar la
compilación en curso.

Ambas decisiones permanecen como datos puros (`Shape` en el lado del
núcleo, `ModuleShape` en el lado de Verum). El motor está implementado
en `crates/verum_kernel/src/arch_counterfactual.rs`, reflejado en
`core/architecture/counterfactual.vr` y ejercitado por la compuerta de
auditoría `verum audit --counterfactual`, que escribe
`target/audit-reports/counterfactual.json`.

Esta página documenta el veredicto de cuatro ramas del motor, sus
catálogos canónicos de proposiciones y métricas, el esquema
`CounterfactualReport`, el contrato de solidez para invariantes vacíos
y la batería de auditoría predeterminada.

## 1. Casos de uso motivadores {#1-the-motivating-use-cases}

Tres preguntas arquitectónicas concretas que responde el motor.

### 1.1 *«¿Es frágil este invariante?»* {#1-1-is-this-invariant-fragile}

Un cog declara invariantes de estabilidad en un `CounterfactualPair`
—por ejemplo, que su fundamento permanece sin cambios
(`FoundationStable`) y que sus capacidades expuestas se mantienen
intactas (`PublicApiUnchanged`) al cambiar de una decisión de backend
(`use_pgsql`) a una alternativa (`use_sqlite`).

El motor evalúa cada `ArchProposition` declarada sobre ambos
`(base_shape, alt_shape)`, clasifica cada resultado en una de cuatro
ramas de `InvariantStatus` e informa si se cumple `overall_stable`.

### 1.2 *«¿Qué métricas cambian bajo una decisión alternativa?»* {#1-2-what-metrics-shift-under-an-alternative-decision}

Antes de comprometerse con un cambio de almacenamiento, red o marco,
el ingeniero construye la forma alternativa y la compara con la forma
base a lo largo del catálogo de línea base de 11 métricas de
`ArchMetric`. El motor proyecta cada métrica sobre ambas formas,
marca cada entrada con `diverges: true` y cuenta
`diverging_metric_count` sin instanciar ninguna de las dos
implementaciones.

### 1.3 *«¿Se mantiene vivo el propio evaluador contrafactual?»* {#1-3-does-the-counterfactual-evaluator-itself-stay-live}

Un revisor escéptico se pregunta si la compuerta contrafactual podría
colapsar silenciosamente distintos veredictos en una única rama
aprobada. La compuerta `verum audit --counterfactual` ejecuta una
batería de solidez de cinco entradas que ejercita las cuatro ramas de
`InvariantStatus` (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`,
`HoldsNeither`). Si el enrutamiento de ramas deriva en el motor del
núcleo, al menos una entrada falla su anclaje y la compuerta termina
con código distinto de cero.

## 2. El veredicto de cuatro ramas {#2-the-four-arm-verdict}

Para cada invariante de estabilidad evaluado sobre `(base_shape, alt_shape)`,
el motor emite una de cuatro variantes de `InvariantStatus`:

| Veredicto | Etiqueta diagnóstica | Significado |
|---|---|---|
| **`HoldsBoth`** | `holds_both` | La proposición se cumple tanto bajo la forma base como bajo la alternativa. Es la **única** rama que satisface la estabilidad contrafactual (`is_stable() == true`). |
| **`HoldsBaseOnly`** | `holds_base_only` | La proposición se cumple solo bajo la forma base y se rompe bajo la alternativa — la arquitectura es frágil ante el intercambio. |
| **`HoldsAltOnly`** | `holds_alt_only` | La proposición se cumple solo bajo la forma alternativa y no bajo la base — el cambio introduciría la propiedad, por lo que depende de la decisión en lugar de ser estable. |
| **`HoldsNeither`** | `holds_neither` | La proposición falla bajo ambas formas, o un invariante relacional (`FoundationStable` / `PublicApiUnchanged`) diverge entre la base y la alternativa. |

```verum
public type InvariantStatus is
    | HoldsBoth
    | HoldsBaseOnly
    | HoldsAltOnly
    | HoldsNeither;
```

La estabilidad es estrictamente relacional: `overall_stable` es `true`
si y solo si `invariant_evaluations` no está vacío y **todas** las
entradas evalúan a `HoldsBoth`. El anclaje de solidez
`invariant_status_uniqueness_pin()` en
`core/architecture/counterfactual.vr` (reflejado por
`architectural_pin_only_holds_both_is_stable` en
`crates/verum_kernel/src/arch_counterfactual.rs`) garantiza que
`HoldsBoth` es la única rama estable.

## 3. Tipos primitivos — `ArchProposition` y `ArchMetric` {#3-primitive-types-archproposition-and-archmetric}

El motor opera sobre dos enumeraciones canónicas más el registro de
entrada `CounterfactualPair` de `core.architecture.mtac`
(`crates/verum_kernel/src/arch_mtac.rs`):

```verum
public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};
```

### 3.1 `ArchProposition` — invariantes simbólicos {#3-1-archproposition-symbolic-invariants}

`ArchProposition` (declarado en `core/architecture/mtac.vr` y
`crates/verum_kernel/src/arch_mtac.rs`) tiene cuatro variantes
canónicas:

```verum
public type ArchProposition is
    | HasCapability(Text)
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);
```

- **`HasCapability(capability_tag)`** (etiqueta `"has_capability"`, en
  el núcleo `HasCapability { capability_tag }`): comprueba si alguna
  capacidad en `shape.exposes` o `shape.requires` coincide con
  `capability_tag` mediante `capability_tag(c)` / `c.tag()`. Se evalúa
  de forma independiente en ambas formas, por lo que puede producir
  las cuatro ramas de `InvariantStatus`.
- **`FoundationStable`** (etiqueta `"foundation_stable"`):
  comprobación relacional sobre el par — `HoldsBoth` cuando
  `base_shape.foundation == alt_shape.foundation`, y en caso contrario
  `HoldsNeither`.
- **`PublicApiUnchanged`** (etiqueta `"public_api_unchanged"`):
  comprobación relacional sobre el par — `HoldsBoth` cuando
  `base_shape.exposes == alt_shape.exposes`, y en caso contrario
  `HoldsNeither`.
- **`CustomProposition(description)`** (etiqueta `"custom"`, en el
  núcleo `Custom { name }`): rama de extensibilidad sin
  evaluador incorporado en el núcleo; `proposition_holds` devuelve de
  forma conservadora `false` (`HoldsNeither`).

### 3.2 `ArchMetric` — línea base cuantitativa {#3-2-archmetric-quantitative-baseline}

`ArchMetric` proyecta mediciones numéricas o categóricas desde un
`Shape` / `ModuleShape` hacia un `MetricValue` (`IntegerMetric(Int)` /
`FloatMetric(Float)` / `CategoricalMetric(Text)` / `UnknownMetric` en
el lado de Verum; `Integer(i64)` / `Float(f64)` /
`Categorical(String)` / `Unknown` en el lado del núcleo).

Cuando un llamador pasa una porción vacía de métricas a
`evaluate_counterfactual`, el motor ejecuta la **línea base canónica
de 11 métricas** (`ArchMetric::baseline_set()`):

| Variante | Etiqueta diagnóstica | Proyectado desde `Shape` / `ModuleShape` |
|---|---|---|
| `ExposedCapabilityCount` | `exposed_capability_count` | `shape.exposes.len()` |
| `RequiredCapabilityCount` | `required_capability_count` | `shape.requires.len()` |
| `ReadCapabilityCount` | `read_capability_count` | Entradas `Capability.Read` entre `exposes` + `requires` |
| `WriteCapabilityCount` | `write_capability_count` | Entradas `Capability.Write` entre `exposes` + `requires` |
| `NetworkCapabilityCount` | `network_capability_count` | Entradas `Capability.Network` entre `exposes` + `requires` |
| `BoundaryInvariantCount` | `boundary_invariant_count` | `shape.preserves.len()` |
| `CompositionDegree` | `composition_degree` | `shape.composes_with.len()` |
| `LinearResourceCount` | `linear_resource_count` | `shape.consumes.len()` |
| `StratumOrdinal` | `stratum_ordinal` | `LFnd = 0`, `LCls = 1`, `LClsTop = 2`, `LAbs = 3` |
| `CveCompleteness` | `cve_completeness` | `shape.cve_closure.closure_degree()` (`0..=3`) |
| `StrictModeFlag` | `strict_mode_flag` | `1` cuando `shape.strict` es `true`, en otro caso `0` |

Una duodécima variante extensible, `CustomMetric(Text)` (en el núcleo
`Custom { name }`, etiqueta `"custom"`), se proyecta a `UnknownMetric`
/ `MetricValue::Unknown` como punto de extensión para el análisis
autoalojado.

Cada `MetricComparison` compara `base` y `alt` usando
`MetricValue::equivalent` y establece
`diverges: !base.equivalent(&alt)`.

## 4. El esquema `CounterfactualReport` {#4-the-counterfactualreport-schema}

Cada llamada a `evaluate_counterfactual` devuelve un
`CounterfactualReport` (`core/architecture/counterfactual.vr` y
`crates/verum_kernel/src/arch_counterfactual.rs`):

```verum
public type MetricComparison is {
    metric: ArchMetric,
    base: MetricValue,
    alt: MetricValue,
    diverges: Bool,
};

public type InvariantEvaluation is {
    proposition: ArchProposition,
    status: InvariantStatus,
};

public type CounterfactualReport is {
    schema_version: Int,
    pair_name: Text,
    base_decision: Text,
    alt_decision: Text,
    metric_comparisons: List<MetricComparison>,
    invariant_evaluations: List<InvariantEvaluation>,
    overall_stable: Bool,
    diverging_metric_count: Int,
};
```

Cuando se serializa con `schema_version: 1`, un `CounterfactualReport`
tiene la siguiente estructura JSON (aquí comparando una forma sin
anotaciones frente a una que expone
`Capability.Read(ResourceTag.Logger)`):

```json
{
  "schema_version": 1,
  "pair_name": "cap_alt_only",
  "base_decision": "no_cap",
  "alt_decision": "with_cap",
  "metric_comparisons": [
    {
      "metric": "ExposedCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    },
    {
      "metric": "ReadCapabilityCount",
      "base": { "kind": "Integer", "value": 0 },
      "alt": { "kind": "Integer", "value": 1 },
      "diverges": true
    }
  ],
  "invariant_evaluations": [
    {
      "proposition": { "HasCapability": { "capability_tag": "read" } },
      "status": "HoldsAltOnly"
    }
  ],
  "overall_stable": false,
  "diverging_metric_count": 2
}
```

El comando de CLI `verum audit --counterfactual` escribe un sobre de
informe externo en `target/audit-reports/counterfactual.json` con
`schema_version: 1`, `kernel_version`,
`discipline: "ats_v_counterfactual_reasoning"`, `load_bearing`,
`baseline_metric_count: 11`, `battery_size: 5` y `entries` (un objeto
por caso de la batería con `entry`, `pair_name`, `base_decision`,
`alt_decision`, `expected_status`, `observed_statuses`,
`diverging_metric_count`, `overall_stable`, `metric_comparisons`,
`invariant_evaluations`, `pin_ok` y `schema_version`).

## 5. Manejo de invariantes vacíos {#5-empty-invariant-handling}

Cuando `pair.stability_invariants` está vacío, el motor establece
**`overall_stable: false`** con `invariant_evaluations: []`,
negándose a sintetizar un veredicto positivo de estabilidad a partir
de la ausencia de evidencia.

Ambos lados hacen cumplir este contrato:

- Lado del núcleo (`crates/verum_kernel/src/arch_counterfactual.rs`):
  `overall_stable = !invariant_evaluations.is_empty() && invariant_evaluations.iter().all(|e| e.status.is_stable())`,
  anclado por `report_no_invariants_is_unstable_by_default`.
- Lado de Verum (`core/architecture/counterfactual.vr`):
  `report_overall_stable_predicate(&report)` devuelve `false` cuando
  `r.invariant_evaluations.len() == 0`, anclado por
  `empty_invariants_unstable_pin()`.
- Catálogo de antipatrones: enviar un `CounterfactualPair` con una
  lista `stability_invariants` vacía dispara
  [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

## 6. La batería predeterminada de cinco entradas {#6-the-five-entry-default-battery}

`verum audit --counterfactual` (`crates/verum_cli/src/commands/audit.rs`)
ejecuta una batería sintética de cinco entradas sobre la línea base de
11 métricas (`ArchMetric::baseline_set()`) para anclar cada rama de
`InvariantStatus`:

| # | Entrada de batería | `pair_name` | Invariante(s) | Estado esperado |
|---|---|---|---|---|
| 1 | `identity_holds_both` | `self_eq_self` | `FoundationStable`, `PublicApiUnchanged` (base == alt) | `holds_both` (`HoldsBoth`) |
| 2 | `foundation_drift_holds_neither` | `drift` | `FoundationStable` (`ZfcTwoInacc` frente a `Hott`) | `holds_neither` (`HoldsNeither`) |
| 3 | `api_change_holds_neither` | `api_breaks` | `PublicApiUnchanged` (`exposes` vacío frente a `Read(Logger)`) | `holds_neither` (`HoldsNeither`) |
| 4 | `capability_holds_alt_only` | `cap_alt_only` | `HasCapability("read")` (vacío frente a `Read(Logger)`) | `holds_alt_only` (`HoldsAltOnly`) |
| 5 | `capability_holds_base_only` | `cap_base_only` | `HasCapability("read")` (`Read(Logger)` frente a vacío) | `holds_base_only` (`HoldsBaseOnly`) |

Las cuatro ramas de `InvariantStatus` quedan ejercitadas. Cada entrada
verifica que el estado observado por el motor coincida con
`expected_status` (`pin_ok: true`); `load_bearing` es `true` solo
cuando todas las entradas de la batería superan su anclaje.

## 7. Lectura de un informe `HoldsBaseOnly` {#7-reading-a-holdsbaseonly-report}

`HoldsBaseOnly` (y su contraparte simétrica `HoldsAltOnly`) indica que
una propiedad arquitectónica depende de qué decisión se haya elegido:

1. Inspeccione `invariant_evaluations` en el `CounterfactualReport`
   para ver qué `ArchProposition` devolvió `HoldsBaseOnly` o
   `HoldsAltOnly` (haciendo que `overall_stable` sea `false`).
2. Inspeccione las entradas de `metric_comparisons` con
   `diverges: true` y `diverging_metric_count` para ver exactamente
   qué conteos de capacidades, invariantes de frontera, grado de
   composición, estrato, grado CVE o indicador de modo estricto
   cambiaron entre `base_decision` y `alt_decision`.
3. Decida si la dependencia es intencional:
   - **Intencional** — la capacidad o superficie de API pertenece
     genuinamente a una rama; mantenga la decisión explícita en el
     registro arquitectónico.
   - **Accidental** — alinee la forma alternativa (o reduzca la
     superficie de capacidades expuestas/requeridas) y vuelva a
     evaluar hasta que cada invariante de estabilidad declarado
     informe `HoldsBoth`.

## 8. Escenarios contrafactuales personalizados {#8-custom-counterfactual-scenarios}

`verum audit --counterfactual` ejecuta la batería integrada de solidez
de cinco entradas; no carga tablas de escenarios personalizados desde
`verum.toml`. Las comparaciones contrafactuales personalizadas se
construyen programáticamente contra el motor del núcleo o se
representan mediante el espejo de datos del lado de Verum:

- **Par único (núcleo):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual(&pair, &base_shape, &alt_shape, &metrics)`
  — pasar `&[]` en `metrics` evalúa automáticamente las 11 métricas de
  línea base.
- **Lote multialternativa (núcleo):**
  `verum_kernel::arch_counterfactual::evaluate_counterfactual_set(pair_name, base_decision_name, &base_shape, &alternatives, &invariants, &metrics)`
  — evalúa una forma base contra una porción de pares
  `(alt_name, alt_shape)`, devolviendo un `CounterfactualReport` por
  alternativa con `pair_name` formateado como
  `"{pair_name}::{alt_name}"`.
- **Superficie de análisis del lado de Verum:**
  `core.architecture.counterfactual` expone `ArchMetric`,
  `MetricValue`, `InvariantStatus`, `MetricComparison`,
  `InvariantEvaluation`, `CounterfactualReport`, predicados sobre
  datos puros (`report_overall_stable_predicate`,
  `report_diverging_metric_count_predicate`) y el axioma puente
  `@kernel_discharge("kernel_arch_counterfactual_engine")`
  `kernel_arch_counterfactual_engine`.

## 9. La tabla de despacho — predicados de invariantes {#9-the-dispatch-table-invariant-predicates}

La evaluación de invariantes en
`crates/verum_kernel/src/arch_counterfactual.rs` despacha estáticamente
sobre las cuatro variantes de `ArchProposition` en `evaluate_invariant`
(respaldado por `proposition_holds` para predicados por forma):

| Variante de `ArchProposition` | Regla de evaluación en `evaluate_invariant` | Resultados posibles de `InvariantStatus` |
|---|---|---|
| `FoundationStable` | `base_shape.foundation == alt_shape.foundation` | `HoldsBoth` si son iguales, `HoldsNeither` si difieren |
| `PublicApiUnchanged` | `base_shape.exposes == alt_shape.exposes` | `HoldsBoth` si son iguales, `HoldsNeither` si difieren |
| `HasCapability(tag)` | `proposition_holds` comprueba `exposes ∪ requires` buscando `c.tag() == tag` en cada forma | Las cuatro ramas (`HoldsBoth`, `HoldsBaseOnly`, `HoldsAltOnly`, `HoldsNeither`) |
| `CustomProposition(_)` | Sin evaluador incorporado (`proposition_holds` devuelve `false` en ambas formas) | `HoldsNeither` |

En el lado de Verum, `core/architecture/counterfactual.vr` ofrece
auxiliares coincidentes de etiquetas y solidez sobre datos puros; siete
están anclados directamente por `pin_counterfactual_helpers_present` en
`crates/verum_kernel/tests/k_arch_v_alignment.rs`:

- `arch_metric_tag`, `metric_value_tag`, `invariant_status_tag`
- `invariant_status_is_stable`, `report_overall_stable_predicate`
- `invariant_status_uniqueness_pin`, `empty_invariants_unstable_pin`

(`report_diverging_metric_count_predicate` también está definido en
`core/architecture/counterfactual.vr` junto a esos siete auxiliares
anclados.)

## 10. Referencias cruzadas {#10-cross-references}

- [Resumen del catálogo de antipatrones](./anti-patterns/overview.md) —
  catálogo completo de 46 patrones, incluido
  `AP-028 CounterfactualBrittleness`.
- [Adjunciones](./adjunctions.md) — analizador complementario que
  clasifica refactorizaciones arquitectónicas reversibles (`F ⊣ G`).
- [MTAC](./mtac.md) — vocabulario modal-temporal que define
  `CounterfactualPair`, `Decision` y `ArchProposition`.
- [Protocolo de auditoría](./audit-protocol.md) — ejecutor de
  compuertas e integración de `verum audit --counterfactual`.
- [Verificación → compuertas de solidez](../verification/soundness-gates.md)
  — formalización a nivel de predicados entre las compuertas de
  auditoría.
