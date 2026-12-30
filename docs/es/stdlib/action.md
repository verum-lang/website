---
sidebar_position: 25
title: "core.action — actuaciones Diakrisis del lado DC"
description: "La mitad centrada en dependencias (DC) de la dualidad AC/OC: primitivas ε, articulaciones, actuaciones, canonización de gauge, mónadas de Kleisli, lúdica acotada y monitorización de coherencia."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en todos los submódulos de core.action (primitives, articulation, enactments, gauge, verify, effects, ludics, ludics_lazy y suites de mónadas: candidates, exception, nondeterm, probability, pure, quantum, reader, state, writer); gauge y verify también cuentan con evidencia LLVM nativa. Los combinadores bind sobre punteros a función siguen sujetos a restricciones de límites de efectos."
slug: "/es/docs/stdlib/action"
locale: "es"
canonicalId: "stdlib/action"
canonicalSha256: "0ebb53968438168a"
---

# `core.action` — las actuaciones Diakrisis del lado DC {#core-action-the-dc-side-diakrisis-enactments}

`core.action` es la mitad **centrada en dependencias (DC, Dependency-Centric)**
de la dualidad AC/OC de Verum. Donde [`core.math`](./math.md) define los *objetos* —
articulaciones, teoremas y estructuras matemáticas —, `core.action`
define las *acciones*: el registro operativo de qué primitivas ε
se activaron, cómo se componen y canonizan las actuaciones salvo gauge,
cómo clasifican las familias de mónadas de Kleisli la coherencia concurrente y
cómo deciden la ortogonalidad las interacciones lúdicas acotadas.

- **Capa de anillo:** Anillo 3 (`runtime`) en `core/rings.toml`.
- **Ruta de importación:** `core.action` (submódulos `primitives`, `articulation`,
  `enactments`, `gauge`, `verify`, `effects`, `ludics`, `ludics_lazy` y
  `monads`).
- **Cuándo elegir `core.action` frente a alternativas:** utilice `core.action`
  para registros operativos de actuación, equivalencia de gauge, auditorías de
  primitivas ε, modelos de leyes de mónadas de Kleisli y eliminación de cortes
  lúdica. Para inyección de dependencias de aplicación utilice
  [`core.context`](./context.md); para contenedores cotidianos y manejo de
  errores utilice `List`, `Maybe` y `Result` en [`core.base`](./base.md).

Ambas mitades de la dualidad AC/OC están conectadas por el Teorema 108.T de
Diakrisis (dualidad de Morita AC/OC): cada `Articulation` α tiene una
autoactuación sintáctica canónica `epsilon(α)`, y cada `Enactment` porta una
`Articulation` única recuperada por `alpha_of(e)`. La identidad de unidad
`α ⊣ ε` se cumple directamente, y la identidad de counidad se atestigua salvo
canonización de gauge mediante `core.action.gauge`.

Para el contexto conceptual véase
[Verificación → actic-dual](../verification/actic-dual.md).

## Elegir un submódulo de `core.action` {#choosing-an-action-submodule}

| Objetivo | Comience con | Tipos clave y puntos de entrada |
|---|---|---|
| Registrar primitivas ε, componer actuaciones y verificar coherencia de gauge | `primitives`, `articulation`, `enactments`, `gauge`, `verify` | `Primitive`, `Articulation`, `Enactment`, `canonicalise`, `gauge_equivalent`, `CoherenceMonitor`, `ConsistencyReport` |
| Clasificar la conmutatividad de efectos y las leyes de mónadas de Kleisli | `effects`, `monads` | `EffectMonad`, `StrongMonad`, `Commutative`, `EffectKind`, modelos concretos `Pure`/`Reader`/`Writer`/`State`/`Io` |
| Comprobar ortogonalidad lúdica acotada al estilo Girard y eliminación de cortes | `ludics`, `ludics_lazy` | `Locus`, `Design`, `LazyDesign`, `bounded_cut_elim`, `OrthogonalityVerdict` |
| Inyección de dependencias o manejo de errores cotidianos de aplicación (no registros Diakrisis) | [`core.context`](./context.md) / [`core.base`](./base.md) | `using [...]` / `provide`, `Maybe<T>`, `Result<T, E>` |

## Visión general de módulos {#module-overview}

| Submódulo | Función |
| --- | --- |
| `core.action.primitives` | Ocho primitivas ε (`Primitive`), etiquetas de texto canónicas y seis predicados de clasificación |
| `core.action.articulation` | Registros `Articulation`, constructores ácticos sin procesar, igualdad estructural y formateo |
| `core.action.enactments` | Composición de `Enactment` (`compose`, `enact_then`, `enact_par`), modalidad de activación, autopoiesis y operadores de adjunción `α ⊣ ε` |
| `core.action.gauge` | Canonización de gauge (`canonicalise`), comprobación de equivalencia (`gauge_equivalent`) y predicados de idempotencia |
| `core.action.verify` | Veredictos de auditoría (`AuditVerdict`), `gauge_consistency` por lotes y `CoherenceMonitor` en flujo |
| `core.action.effects` | Protocolos de mónadas de Kleisli (`EffectMonad`, `StrongMonad`, `Commutative`), `EffectKind`, `EffectEpsilon` y teoremas de conmutatividad |
| `core.action.ludics` | Protocolos de lúdica al estilo Girard (`Locus`, `Design`, `Dessein`), puertas de eliminación de cortes acotada y teoremas de ortogonalidad |
| `core.action.ludics_lazy` | `LazyDesign` coinductivo, `CUT_ELIM_DEFAULT_DEPTH`, `bounded_cut_elim` y `OrthogonalityVerdict` trivaluado |
| `core.action.monads` | Mónadas fuertes concretas (`Pure`, `Reader`, `Writer`, `State`, `Probability`, `Quantum`, `Exception`, `Nondeterm`, `Io`) con modelos de leyes de primer orden |

## Inicio rápido {#quick-start}

```verum
mount core.action.primitives.{Primitive};
mount core.action.articulation.{articulation_new};
mount core.action.enactments.{
    alpha_epsilon_alpha_roundtrip,
    compose,
    epsilon,
    is_adjoint,
    primitive_enact,
};
mount core.action.gauge.{canonicalise, gauge_equivalent};
mount core.action.verify.{monitor_is_coherent, monitor_new, monitor_observe, monitor_report};

fn main() {
    // 1. Atestiguar el recorrido de ida y vuelta de la adjunción α ⊣ ε
    let alpha = articulation_new("lurie_htt", "HTT 6.2.2.7", "descent");
    let self_enacted = epsilon(alpha.clone());
    assert(is_adjoint(alpha.clone(), self_enacted));
    assert(alpha_epsilon_alpha_roundtrip(alpha));

    // 2. Componer actuaciones primitivas y canonizar observaciones consecutivas
    let obs_twice = compose(
        primitive_enact(Primitive.EpsilonObserve),
        primitive_enact(Primitive.EpsilonObserve),
    );
    let obs_once = primitive_enact(Primitive.EpsilonObserve);
    assert(gauge_equivalent(obs_twice.clone(), obs_once.clone()));
    assert_eq(canonicalise(obs_twice.clone()).step_count(), 1);

    // 3. Rastrear la coherencia de gauge a través de un flujo de actuaciones
    let mut mon = monitor_new(Primitive.EpsilonObserve);
    assert(monitor_observe(&mut mon, obs_twice));
    assert(monitor_observe(&mut mon, obs_once));
    assert(monitor_is_coherent(&mon));
    assert_eq(monitor_report(&mon).consistent_count, 2);
}
```

## 1. Primitivas y articulaciones {#1-primitives-and-articulations}

### `core.action.primitives` {#core-action-primitives}

El lado DC reconoce ocho primitivas ε — las siete primitivas ácticas canónicas
de Diakrisis más `EpsilonClassify` para tareas de clasificación ontológica
(subsunción, comprobaciones de instancia y recorridos de taxonomía). Cada variante
lleva el prefijo `Epsilon` y debe tratarse en un `match` exhaustivo:

```verum
@derive(Clone)
public type Primitive is
    EpsilonMath
  | EpsilonCompute
  | EpsilonObserve
  | EpsilonProve
  | EpsilonDecide
  | EpsilonTranslate
  | EpsilonConstruct
  | EpsilonClassify;
```

`Primitive` implementa `Clone`, `Copy`, `PartialEq`, `Eq`, `Display`
(muestra la etiqueta ε canónica de `primitive_as_text`) y `Debug`
(muestra el nombre de la variante).

| Variante | `primitive_as_text` | Predicados de clasificación que devuelven `true` | Función |
| --- | --- | --- | --- |
| `Primitive.EpsilonMath` | `"ε_math"` | `is_constructive` | Articular una afirmación matemática |
| `Primitive.EpsilonCompute` | `"ε_compute"` | `is_constructive` | Realizar un cálculo |
| `Primitive.EpsilonObserve` | `"ε_observe"` | `is_observational` | Registrar una observación |
| `Primitive.EpsilonProve` | `"ε_prove"` | `is_proof_producing` | Construir una demostración |
| `Primitive.EpsilonDecide` | `"ε_decide"` | `is_decision_point` | Tomar una decisión algorítmica |
| `Primitive.EpsilonTranslate` | `"ε_translate"` | `is_translation` | Mapear entre presentaciones |
| `Primitive.EpsilonConstruct` | `"ε_construct"` | `is_constructive` | Construir un testigo explícito |
| `Primitive.EpsilonClassify` | `"ε_classify"` | `is_classification` | Clasificar dentro de una ontología o taxonomía |

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `primitive_as_text` | `fn(e: Primitive) -> Text` | Etiqueta ε Unicode canónica (`"ε_math"`, `"ε_compute"`, …) |
| `is_observational` | `fn(e: Primitive) -> Bool` | `true` solo para `EpsilonObserve` |
| `is_constructive` | `fn(e: Primitive) -> Bool` | `true` para `EpsilonConstruct`, `EpsilonMath` y `EpsilonCompute` |
| `is_proof_producing` | `fn(e: Primitive) -> Bool` | `true` solo para `EpsilonProve` |
| `is_decision_point` | `fn(e: Primitive) -> Bool` | `true` solo para `EpsilonDecide` |
| `is_translation` | `fn(e: Primitive) -> Bool` | `true` solo para `EpsilonTranslate` |
| `is_classification` | `fn(e: Primitive) -> Bool` | `true` solo para `EpsilonClassify` |
| `primitive_eq` | `fn(a: Primitive, b: Primitive) -> Bool` | Igualdad mediante comparación de etiquetas ε canónicas |

La puerta de auditoría CLI `verum audit --epsilon` enumera cada marcador
`@enact(epsilon = ...)` agrupado por primitiva — la contraparte del lado DC
de `--framework-axioms`.

### `core.action.articulation` {#core-action-articulation}

`Articulation` es la proyección sintáctica en tiempo de ejecución de un axioma
de marco o primitiva áctica, emparejando un nombre de marco, una cita y un
linaje. Implementa `Clone`, `PartialEq`, `Eq`, `Hash`, `Display`
(muestra `"<framework>:<lineage>"`) y `Debug`.

```verum
@derive(Clone)
public type Articulation is {
    public framework: Text,
    public citation:  Text,
    public lineage:   Text,
};
```

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `articulation_new` | `fn(framework: Text, citation: Text, lineage: Text) -> Articulation` | Construye una articulación directamente |
| `raw_actic_articulation` | `fn() -> Articulation` | Articulación áctica neutra (`framework: "actic.raw"`, `lineage: "actic.raw"`) usada para actuaciones sin envolver |
| `primitive_articulation` | `fn(p: Primitive) -> Articulation` | Articulación áctica sin procesar cuyo `lineage` es `primitive_as_text(p)` |
| `articulation_eq` | `fn(a: Articulation, b: Articulation) -> Bool` | Igualdad estructural campo por campo entre `framework`, `citation` y `lineage` |
| `articulation_as_text` | `fn(a: Articulation) -> Text` | Muestra `"<framework>:<lineage>"` |
| `is_raw_actic` | `fn(a: Articulation) -> Bool` | `true` si y solo si `a.framework == "actic.raw"` |

## 2. Actuaciones y la adjunción α ⊣ ε {#2-enactments-and-the-α-ε-adjunction}

`core.action.enactments` define `Enactment`, sus operadores de composición y
activación, el cierre autopoiético y los testigos de la adjunción `α ⊣ ε`.
`Enactment` implementa `Clone`, `PartialEq`, `Eq`, `Display` y `Debug`.

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### Métodos sobre `Enactment` {#methods-on-enactment}

| Método | Firma | Comportamiento |
| --- | --- | --- |
| `step_count` | `fn(&self) -> Int` | Número de primitivas registradas en `steps` |
| `step` | `fn(&self, index: Int) -> Maybe<Primitive>` | Accesor de primitiva indexado desde cero; devuelve `Maybe.None` fuera de límites |
| `activation_rank` | `fn(&self) -> Int` | Rango de activación actual |

### Constructores, composición, activación y adjunción {#constructors-composition-activation-and-adjunction}

| Elemento | Firma | Semántica |
| --- | --- | --- |
| `primitive_enact` | `fn(e: Primitive) -> Enactment` | Actuación de un solo paso en rango `0` con `primitive_articulation(e)` |
| `identity_enact` | `fn() -> Enactment` | Actuación vacía (`name: "id_ε"`, rango `0`, `raw_actic_articulation()`) |
| `compose` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composición secuencial (`"a ∘ b"`): concatena `steps`, toma el `max` de `activation_rank` y resuelve `articulation` mediante la regla de absorción siguiente |
| `enact_then` | `fn(a: Enactment, b: Enactment) -> Enactment` | Alias con ortografía Diakrisis de `compose` |
| `enact_par` | `fn(a: Enactment, b: Enactment) -> Enactment` | Composición paralela (`"a ∥ b"`): actualmente delega pasos, rango y articulación a `compose` conservando la intención semántica paralela en `name` |
| `activation` | `fn(e: Enactment) -> Enactment` | Incrementa `activation_rank` en `1` |
| `activate` | `fn(e: Enactment) -> Enactment` | Alias de `activation` |
| `activation_iterate` | `fn(e: Enactment, k: Int) -> Enactment` | Suma `k` a `activation_rank`; devuelve `e.clone()` sin cambios cuando `k <= 0` |
| `activate_n` | `fn(e: Enactment, n: Int) -> Enactment` | Alias de `activation_iterate` |
| `AUTOPOIETIC_THRESHOLD` | `public let AUTOPOIETIC_THRESHOLD: Int = 64` | `activation_rank` mínimo requerido para el cierre autopoiético |
| `is_autopoietic` | `fn(e: Enactment) -> Bool` | `true` si y solo si `e.activation_rank >= AUTOPOIETIC_THRESHOLD` |
| `autopoiesis` | `fn(e: Enactment) -> Enactment` | Devuelve la forma normal de gauge de `e` cuando se cumple `is_autopoietic(e)`; en caso contrario devuelve `e` sin cambios |
| `epsilon` | `fn(alpha: Articulation) -> Enactment` | Autoactuación sintáctica `ε(α)` con `steps` vacío, rango `0` y `articulation: alpha` |
| `alpha_of` | `fn(e: Enactment) -> Articulation` | Adjunto izquierdo que devuelve `e.articulation` |
| `is_adjoint` | `fn(alpha: Articulation, e: Enactment) -> Bool` | Testigo de unidad/counidad: `true` si y solo si `articulation_eq(alpha, alpha_of(e))` |
| `alpha_epsilon_alpha_roundtrip` | `fn(alpha: Articulation) -> Bool` | Comprueba `articulation_eq(alpha, alpha_of(epsilon(alpha)))` |
| `epsilon_alpha_epsilon_roundtrip_for_auto_induced` | `fn(e: Enactment) -> Bool` | Comprueba que `e` coincide con `epsilon(alpha_of(e))` en `activation_rank` y `articulation` |

**Absorción de articulación en `compose` y `enact_par`:** si cualquiera de los
operandos lleva una articulación áctica sin procesar (`is_raw_actic`), gana el
operando articulado. Si ambos operandos llevan articulaciones no brutas iguales,
esa articulación se conserva. Si ambos llevan articulaciones no brutas distintas,
la actuación compuesta se restablece a `raw_actic_articulation()` para señalar
el desajuste entre articulaciones.

## 3. Catálogo de mónadas de Kleisli (`core.action.effects`) {#3-kleisli-monad-catalogue-core-action-effects}

:::note{title="Mónadas de Kleisli frente a propiedades computacionales"}
Verum **no** tiene efectos algebraicos; el compilador rastrea los efectos
secundarios en tiempo de compilación mediante **propiedades computacionales**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`). `core.action.effects` es el
catálogo categórico de mónadas de Kleisli del Teorema 17.T1 y Corolario 17.C2
de Diakrisis, que clasifica familias de mónadas por conmutatividad tensorial y
coordenada ε para el razonamiento `@verify(coherent)`.
:::

### Protocolos de mónada {#monad-protocols}

```verum
public type EffectMonad is protocol {
    fn pure<A>(self, a: A) -> Self;
    fn bind<A, B>(self, f: fn(A) -> Self) -> Self;
};

public type StrongMonad is protocol {
    fn strength<A, B>(self, a: A) -> Self;
};

public type Commutative is protocol {};
```

### Tipos y funciones clasificadores en tiempo de ejecución {#runtime-classifier-types-and-functions}

`EffectKind` enumera las ocho familias estándar de mónadas e implementa
`Clone`, `Copy`, `PartialEq`, `Eq`, `Display` y `Debug`.
`EffectEpsilon` clasifica su segmento estructural de coordenada ε de Diakrisis
(`EpsZero`, `EpsOmega` o `EpsOmegaPlusOne`).

| Variante de `EffectKind` | `effect_kind_name` | `Display` | `is_commutative_effect` | `effect_epsilon` | `effect_epsilon_coord` |
| --- | --- | --- | --- | --- | --- |
| `EffectKind.PureEffect` | `"Pure"` | `"pure"` | `true` | `EffectEpsilon.EpsZero` | `"0"` |
| `EffectKind.ReaderEffect` | `"Reader"` | `"reader"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.WriterEffect` | `"Writer"` | `"writer"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ProbabilityEffect` | `"Probability"` | `"probability"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.ListEffect` | `"List"` | `"list"` | `true` | `EffectEpsilon.EpsOmega` | `"ω"` |
| `EffectKind.StateEffect` | `"State"` | `"state"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.ExceptionEffect` | `"Exception"` | `"exception"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |
| `EffectKind.IoEffect` | `"Io"` | `"io"` | `false` | `EffectEpsilon.EpsOmegaPlusOne` | `"ω + 1"` |

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `is_commutative_effect` | `fn(kind: EffectKind) -> Bool` | `true` para las cinco familias conmutativas; `false` para `StateEffect`, `ExceptionEffect` e `IoEffect` |
| `effect_epsilon` | `fn(kind: EffectKind) -> EffectEpsilon` | Segmento estructural de coordenada ε |
| `effect_epsilon_coord` | `fn(kind: EffectKind) -> Text` | Representación en cadena Unicode (`"0"`, `"ω"`, `"ω + 1"`) |
| `effect_kind_name` | `fn(kind: EffectKind) -> Text` | Nombre canónico con inicial mayúscula para auditoría y salida JSON-RPC |
| `parallel_pair_coherent` | `fn(k1: EffectKind, k2: EffectKind) -> Bool` | `true` si y solo si tanto `k1` como `k2` son conmutativos |
| `parallel_coherent` | `fn(kinds: List<EffectKind>) -> Bool` | `true` si y solo si cada elemento satisface `is_commutative_effect` (la lista vacía devuelve `true`) |

### Teoremas de clasificación demostrados {#proved-classification-theorems}

Todas las afirmaciones de clasificación por familia y el corolario de coherencia
concurrente por pares se demuestran estructuralmente (`proof by auto`) respecto a
`is_commutative_effect` y `effect_epsilon`, etiquetados con
`@framework(diakrisis, ...)`:

- `effect_pure_is_commutative` (`PureEffect`: conmutativa, `EpsZero`)
- `effect_reader_is_commutative` (`ReaderEffect`: conmutativa, `EpsOmega`)
- `effect_writer_commutative_iff_monoid_commutative` (`WriterEffect`: conmutativa, `EpsOmega`)
- `effect_probability_is_commutative` (`ProbabilityEffect`: conmutativa, `EpsOmega`)
- `effect_list_is_commutative` (`ListEffect`: conmutativa, `EpsOmega`)
- `effect_state_is_not_commutative` (`StateEffect`: no conmutativa, `EpsOmegaPlusOne`)
- `effect_exception_is_not_commutative` (`ExceptionEffect`: no conmutativa, `EpsOmegaPlusOne`)
- `effect_io_is_not_commutative` (`IoEffect`: no conmutativa, `EpsOmegaPlusOne`)
- `concurrent_coherence_under_commutativity` (`parallel_pair_coherent` simétrico para cualquier par conmutativo)

## 4. Mónadas fuertes concretas (`core.action.monads`) {#4-concrete-strong-monads-core-action-monads}

`core.action.monads` incluye tipos de datos concretos, combinadores de Kleisli
independientes y modelos de leyes de primer orden decidibles con teoremas de
leyes de mónada demostrados (`proof by auto`) para cada familia de mónadas del
catálogo, además de `Quantum<A>`.

### Referencia de mónadas concretas {#concrete-monad-reference}

| Submódulo | Tipo y representación | Conmutativa / ν | Combinadores independientes | Modelo de leyes de primer orden y teoremas demostrados |
| --- | --- | --- | --- | --- |
| `monads.pure` | `Pure<A> is Identity(A)` | Sí / `0` | `pure_unit`, `pure_bind`, `pure_strength`, `pure_extract`, `pure_eq` | `PureInt` (`pure_int_unit`, `pure_int_extract`, `pure_int_bind_add`); `pure_left_identity`, `pure_right_identity`, `pure_associativity`, `pure_commutativity` |
| `monads.reader` | `Reader<R, A> is { run: async fn(R) -> A }` | Sí / `ω` | `reader_unit`, `reader_ask`, `reader_bind`, `reader_strength`, `reader_run`, `reader_local` | `ReaderAffine` (`reader_affine_unit`, `reader_affine_run`, `reader_affine_bind`); `reader_left_identity`, `reader_right_identity`, `reader_associativity`, `reader_commutativity` |
| `monads.writer` | `Writer<W, A> is { public value: A, public output: W }` | Cuando `W` conmuta / `ω` | `writer_unit`, `writer_tell`, `writer_bind`, `writer_strength`, `writer_run`, `writer_censor` | `WriterInt` (`writer_int_unit`, `writer_int_bind`); `writer_left_identity`, `writer_right_identity`, `writer_associativity`, `writer_commutativity_iff_monoid_commutative` |
| `monads.state` | `State<S, A> is { run: async fn(S) -> (A, S) }` | No / `ω + 1` | `state_unit`, `state_get`, `state_put`, `state_modify`, `state_bind`, `state_strength`, `state_run`, `state_eval`, `state_exec` | `StateRes` (`state_unit_m`, `state_get_m`, `state_put_m`, `state_bind_shift`); `state_left_identity`, `state_right_identity`, `state_associativity`, `state_is_not_commutative`, `state_requires_sync_under_parallel` |
| `monads.probability` | `Probability<A> is { support: List<(A, Float)> }` | Sí / `ω` | `prob_unit`, `prob_bernoulli`, `prob_bind`, `prob_strength`, `prob_total_weight`, `prob_float_eq` | Álgebra entera de puntos básicos (`prob_unit_weight_bps`, `prob_product_weight_bps`, `prob_mass_mul`); `prob_left_identity`, `prob_right_identity`, `prob_associativity`, `prob_commutativity`, `prob_normalisation_invariant` |
| `monads.quantum` | `Quantum<A> is { state_tag: Text, value: A }` | Solo premedición / `ω` o `ω + 1` | `quantum_unit`, `quantum_bind`, `quantum_strength` | `QuantumState` (`q_unit_m`, `q_bind_shift`, `q_project_zero`, `q_dagger_m`); `quantum_left_identity`, `quantum_right_identity`, `quantum_associativity`, `quantum_tensor_commutativity`, `quantum_sequential_non_commutativity`, `quantum_dagger_compact_structure`, `quantum_cptp_factorisation` |
| `monads.exception` | `Exception<E, A> is Throw(E) \| Done(A)` | No / `ω + 1` | `exception_unit`, `exception_throw`, `exception_bind`, `exception_strength`, `exception_catch`, `exception_map_err`, `exception_is_done`, `exception_is_throw`, `exception_eq` | `ExcModel` (`exc_unit_m`, `exc_throw_m`, `exc_bind_m`, `exc_catch_m`); `exception_left_identity`, `exception_right_identity`, `exception_associativity`, `exception_is_not_commutative`, `exception_catch_throw`, `exception_catch_done` |
| `monads.nondeterm` | `Nondeterm<A> is { candidates: List<A> }` | Sí (multiconjunto) / `ω` | `nondeterm_unit`, `nondeterm_zero`, `nondeterm_bind`, `nondeterm_strength`, `nondeterm_combine`, `nondeterm_from_list`, `nondeterm_to_list`, `nondeterm_count`, `nondeterm_is_empty`, `nondeterm_guard`, `nondeterm_map`, `nondeterm_count_eq` | Modelo de cardinalidad (`nd_unit_count`, `nd_zero_count`, `nd_bind_count`, `nd_combine_count`); `nondeterm_left_identity`, `nondeterm_right_identity`, `nondeterm_associativity`, `nondeterm_left_zero`, `nondeterm_combine_zero_left`, `nondeterm_combine_zero_right`, `nondeterm_is_commutative` |
| `monads.io` | `Io<A> is { thunk: async fn() -> A }` | No / `ω + 1` | `io_unit`, `io_bind`, `io_strength`, `io_map`, `io_then`, `io_defer`, `io_run`, `io_from_thunk` | `IoTraceModel` (`io_unit_m`, `io_emit_m`, `io_seq_m`); `io_left_identity`, `io_right_identity`, `io_associativity`, `io_is_not_commutative`, `io_then_is_bind_discard` |

### Ejemplo: encadenar estado con `State<S, A>` {#example-threading-state-with-state}

`state_run` devuelve el valor calculado seguido del estado final. En este
ejemplo, `state_modify` incrementa la entrada y `state_bind` pasa el estado
actualizado a `state_get`. Llamar a `value_and_state(18)` devuelve `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

### Semántica de préstamo, clonación y ordenación {#borrowing-cloning-and-ordering-semantics}

- `state_get` duplica el valor entrante mediante su implementación de `Clone`.
  Un clon puede portar una referencia compartida ya almacenada en ese valor.
  Devolver una referencia a un campo en línea del estado sobreviviría a la
  invocación y se rechaza. Si se pasa el mismo cálculo local a `state_run` dos
  veces, la segunda llamada puede informar una posible escritura; para un
  cálculo copiable, enlace su segunda copia antes de la primera llamada.
- `nondeterm_map(m, f)` llama a `f` una vez por candidato y preserva su orden.
  `nondeterm_bind(m, f)` concatena las alternativas devueltas por cada llamada
  en el mismo orden, y las alternativas vacías no aportan valores. Ambas
  infieren el tipo invocable a partir de una función con nombre o un cierre. Una
  referencia devuelta desde una entrada o captura debe sobrevivir al resultado
  que la almacena.
- `nondeterm_strength` y `prob_strength` toman prestada su entrada compartida
  (`&A`) y llaman a su implementación `Clone` para cada alternativa,
  conservando el orden de los candidatos y los pesos de probabilidad. Si un clon
  toma prestado de su origen, mantenga vivo el origen mientras utiliza el
  resultado.
- `prob_bind` multiplica cada peso externo por el peso del resultado interno
  correspondiente sin fusionar valores duplicados. `prob_bernoulli(p)` acota
  `p` a `[0.0, 1.0]`.
- `writer_bind(m, f, combine)` pasa la salida anterior como primer argumento a
  `combine` y la salida del callback como segundo.

## 5. Lúdica y eliminación de cortes perezosa acotada {#5-ludics-and-bounded-lazy-cut-elimination}

`core.action` proporciona una capa **lúdica** en dos partes (la semántica de
demostración basada en interacción de Girard) consumida por la estrategia de
verificación `coherent`
([gradual-verification](../verification/gradual-verification.md)).

### Superficie de protocolo (`core.action.ludics`) {#protocol-surface-core-action-ludics}

```verum
public type Locus is protocol {
    fn is_positive(self) -> Bool;
};

public type Design is protocol {
    fn source(self) -> Locus;
    fn target(self) -> Locus;
};

public type Dessein is protocol {};
```

| Elemento | Firma / Tipo | Semántica |
| --- | --- | --- |
| `cut_elim_admits_normal_form_at` | `fn<D: Design>(d: &D, depth_budget: Int{>= 0}) -> Bool` | Comprueba presupuesto positivo y polaridad de locus en un diseño |
| `ludics_budget_admits` | `fn(depth_budget: Int{>= 0}) -> Bool` | `depth_budget > 0` |
| `ludics_pair_orthogonal` | `fn(left_ok: Bool, right_ok: Bool) -> Bool` | Conjunción de las puertas de eliminación de cortes de ambos diseños |
| `designs_orthogonal_at` | `fn<D: Design>(d1: &D, d2: &D, depth_budget: Int{>= 0}) -> Bool` | Aplica `cut_elim_admits_normal_form_at` a ambos diseños |
| `cut_elim_normal_form_exists` | `theorem` demostrado | Presupuesto positivo con `steps_used <= depth_budget` admite reducción |
| `cut_elim_commutes_with_composition` | `theorem` demostrado | Los presupuestos positivos se componen aditivamente permaneciendo admisibles |
| `orthogonal_iff_cut_succeeds` | `theorem` demostrado | Presupuestos izquierdo y derecho positivos implican `ludics_pair_orthogonal` |
| `ludics_perf_equivalence` | `theorem` demostrado | La dualidad de polaridad es involutiva |
| `ludics_lazy_evaluation_required` | `theorem` demostrado | El modo cofix perezoso excluye la evaluación ansiosa |

### Eliminación de cortes perezosa acotada (`core.action.ludics_lazy`) {#bounded-lazy-cut-elimination-core-action-ludicslazy}

Dado que los diseños lúdicos pueden ramificarse infinitamente,
`core.action.ludics_lazy` representa las estrategias de manera perezosa mediante
trazas de observación y testigos de productividad de `core.base.coinductive`.

```verum
@derive(Clone)
public type LazyDesign is {
    public source_locus: Text,
    public target_locus: Text,
    public corec_calls:  List<CorecursiveCall>,
};

public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000;

@derive(Clone)
public type CutElimVerdict is
    | Normalised { public steps_taken: Int }
    | DepthExceeded
    | NotBisimilar;

@derive(Clone)
public type OrthogonalityVerdict is
    | Orthogonal
    | NonOrthogonal
    | DepthBoundReached;
```

`CutElimVerdict` implementa `Clone`, `PartialEq`, `Eq`, `Display`
(`"normalised after <N> steps"`, `"depth-exceeded"`, `"not-bisimilar"`)
y `Debug`. `OrthogonalityVerdict` implementa `Clone`, `Copy`,
`PartialEq`, `Eq`, `Display` (`"orthogonal"`, `"non-orthogonal"`,
`"depth-bound-reached"`) y `Debug`.

| Elemento | Firma | Semántica |
| --- | --- | --- |
| `lazy_design` | `fn(source_locus: Text, target_locus: Text, corec_calls: List<CorecursiveCall>) -> LazyDesign` | Construye un diseño lúdico perezoso |
| `lazy_design_is_productive` | `fn(d: LazyDesign) -> Bool` | Comprueba la protección de `corec_calls` mediante `core.base.coinductive.check_productivity` |
| `CUT_ELIM_DEFAULT_DEPTH` | `public let CUT_ELIM_DEFAULT_DEPTH: Int = 1000` | Profundidad de reducción acotada por defecto |
| `bounded_cut_elim` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> CutElimVerdict` | Eliminación de cortes regulada por productividad: devuelve `DepthExceeded` de inmediato si cualquiera de los diseños no es productivo; en caso contrario ejecuta `bisimilar_up_to(trace1, trace2, depth_bound)` |
| `orthogonal` | `fn(d1: LazyDesign, d2: LazyDesign, trace1: ObservationTrace, trace2: ObservationTrace, depth_bound: Int) -> OrthogonalityVerdict` | Asigna `Normalised` a `Orthogonal`, `NotBisimilar` a `NonOrthogonal` y `DepthExceeded` a `DepthBoundReached` |
| `verdict_is_decided` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` para `Orthogonal` y `NonOrthogonal`; `false` para `DepthBoundReached` |
| `verdict_is_depth_bound` | `fn(v: OrthogonalityVerdict) -> Bool` | `true` solo para `DepthBoundReached` |

Teoremas demostrados (`proof by auto`) en `core.action.ludics_lazy`:
`bounded_cut_elim_sound`, `depth_bound_reached_distinct_from_non_orthogonal`
y `productivity_gate_necessary`.

## 6. Canonización de gauge (`core.action.gauge`) {#6-gauge-canonicalisation-core-action-gauge}

La canonización reemplaza cada racha de pasos consecutivos `EpsilonObserve`
por una única observación y preserva el orden de todas las demás primitivas.
Una actuación vacía pasa a ser la identidad de rango cero (`name: "id_ε"`)
para su articulación original; una actuación no vacía conserva su rango de
activación y articulación con `name: "ε_canonical"`.

`gauge_equivalent` compara los rangos de activación y las secuencias ordenadas
de primitivas de dos formas canónicas. Lea el rango con `activation_rank()`, la
longitud con `step_count()` y una primitiva individual con `step(index)`
(indexado desde cero; fuera de rango devuelve `Maybe.None`).

| Función | Firma | Semántica |
| --- | --- | --- |
| `canonicalise` | `fn(e: Enactment) -> Enactment` | Reduce `e` a su forma normal de gauge |
| `gauge_equivalent` | `fn(a: Enactment, b: Enactment) -> Bool` | `true` si y solo si `canonicalise(a)` y `canonicalise(b)` comparten rango y secuencia de primitivas |
| `canonical_size` | `fn(e: Enactment) -> Int` | Recuento de pasos de `canonicalise(e)` |
| `is_canonical` | `fn(e: Enactment) -> Bool` | `true` si y solo si `e` ya es igual a su forma canónica en rango y secuencia de pasos |
| `canonicalise_idempotent` | `fn(e: Enactment) -> Bool` | Comprobación en tiempo de ejecución de que `canonicalise(canonicalise(e))` coincide con `canonicalise(e)` |

La puerta de auditoría `verum audit --round-trip` recorre el viaje de ida y
vuelta `α ⊣ ε` de cada teorema e informa la pertenencia a la clase de
equivalencia canónica de gauge.

## 7. Veredictos de auditoría y monitorización de coherencia (`core.action.verify`) {#7-audit-verdicts-and-coherence-monitoring-core-action-verify}

`core.action.verify` proporciona comprobación de ε de una sola actuación,
informes de consistencia de gauge por lotes y un `CoherenceMonitor` en flujo.

```verum
public type AuditVerdict is
    Consistent
  | TooWeak
  | TooStrong
  | GaugeMismatch;

public type ConsistencyReport is {
    public epsilon:          Text,
    public declared_count:   Int,
    public consistent_count: Int,
    public divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,
    consistent:     Int,
    divergent:      Int,
};
```

| Función | Firma | Semántica |
| --- | --- | --- |
| `verdict_as_text` | `fn(v: AuditVerdict) -> Text` | Muestra `"consistent"`, `"too-weak"`, `"too-strong"` o `"gauge-mismatch"` |
| `verify_epsilon` | `fn(declared: Primitive, observed: Enactment) -> AuditVerdict` | Canoniza `observed` y valida respecto a `declared` (véanse las reglas más abajo) |
| `gauge_consistency` | `fn(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport` | Compara cada entrada en `observed` frente a la primera entrada canonizada mediante `gauge_equivalent` |
| `autopoietic_flag` | `fn(e: Enactment) -> Bool` | Delega en `is_autopoietic(e)` |
| `monitor_new` | `fn(epsilon: Primitive) -> CoherenceMonitor` | Crea un monitor vacío con `representative: Maybe.None` y contadores en cero |
| `monitor_observe` | `fn(m: &mut CoherenceMonitor, e: Enactment) -> Bool` | La primera observación fija `representative` y devuelve `true`; las observaciones siguientes incrementan `consistent` (`true`) o `divergent` (`false`) |
| `monitor_report` | `fn(m: &CoherenceMonitor) -> ConsistencyReport` | Toma una instantánea del monitor en un `ConsistencyReport` |
| `monitor_is_coherent` | `fn(m: &CoherenceMonitor) -> Bool` | `true` si y solo si `m.divergent == 0` (vacuamente `true` cuando está vacío) |

**Reglas aplicadas por `verify_epsilon`:**

- `Primitive.EpsilonObserve`: devuelve `AuditVerdict.TooWeak` si cualquier paso
  de la actuación canonizada no es observacional; en caso contrario `Consistent`.
- `Primitive.EpsilonProve`: devuelve `AuditVerdict.TooStrong` si ningún paso
  satisface `is_proof_producing`; en caso contrario `Consistent`.
- `Primitive.EpsilonConstruct`: devuelve `AuditVerdict.TooStrong` si la
  actuación canonizada no está vacía y no contiene ningún paso que satisfaga
  `is_constructive`; en caso contrario `Consistent`.
- `EpsilonMath`, `EpsilonCompute`, `EpsilonDecide`, `EpsilonTranslate` y
  `EpsilonClassify`: devuelven `AuditVerdict.Consistent`.

Ni `ConsistencyReport` ni `CoherenceMonitor` agregan entre múltiples primitivas:
cada uno está acotado a un único `epsilon`, cuenta las actuaciones consistentes y
divergentes como campos `Int` y retiene únicamente la primera actuación
canonizada como `representative`.

:::tip{title="Evitar colisiones de homónimos con verdict_as_text"}
`core.theory_interop.coord` también define una función pública llamada
`verdict_as_text` para `TranslationVerdict`. Al importar ambos módulos en el
mismo archivo, cualifique la llamada (`core.action.verify.verdict_as_text`) o
importe únicamente la variante que necesite.
:::

## Limitaciones actuales {#current-limitations}

- **Composición paralela estructural:** `enact_par` fusiona actualmente los
  pasos y el rango de activación de forma idéntica a `compose`; aún no se ha
  implementado un intercalado distinto ni una canonización de gauge de cálculo
  de procesos.
- **Portadores concretos de mónadas:** `Quantum<A>` envuelve actualmente una
  etiqueta opaca `state_tag: Text` y un portador de valor `A` en lugar de
  vectores de amplitud en espacios de Hilbert complejos, puertas o primitivas de
  medición física. `Probability<A>` modela únicamente soporte discreto finito
  (sin distribuciones continuas; véase `core.math.giry` para densidades respecto
  a una medida de referencia).
- **Modelos de leyes de mónada de primer orden:** los teoremas demostrados de
  leyes de mónada en `core.action.monads.*` se descargan sobre modelos portadores
  decidibles de primer orden (`PureInt`, `ReaderAffine`, `WriterInt`, `StateRes`,
  masas en puntos básicos, `QuantumState`, `ExcModel`, recuentos de candidatos,
  `IoTraceModel`) en lugar de igualdad extensional de funciones de orden
  superior.
- **Lúdica acotada:** la eliminación de cortes y la ortogonalidad en
  `core.action.ludics_lazy` operan sobre trazas de observación de profundidad
  finita limitadas por `depth_bound`. Se devuelve `DepthExceeded` /
  `DepthBoundReached` cuando cualquiera de los diseños no supera la puerta de
  productividad (`!lazy_design_is_productive(...)`); las trazas productivas
  que coinciden hasta `depth_bound` devuelven
  `Normalised { steps_taken: depth_bound }` (`Orthogonal`).

## Estado {#status}

| Submódulo | Estado | Suite de conformidad |
| --- | --- | --- |
| `primitives.vr` | **partial** | [core-tests/action/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/action/primitives) |
| `articulation.vr` | **partial** | [core-tests/action/articulation](https://github.com/verum-lang/verum/tree/main/core-tests/action/articulation) |
| `enactments.vr` | **partial** | [core-tests/action/enactments](https://github.com/verum-lang/verum/tree/main/core-tests/action/enactments) |
| `gauge.vr` | **partial** | [core-tests/action/gauge](https://github.com/verum-lang/verum/tree/main/core-tests/action/gauge) |
| `verify.vr` | **partial** | [core-tests/action/verify](https://github.com/verum-lang/verum/tree/main/core-tests/action/verify) |
| `effects.vr` | **partial** | [core-tests/action/effects](https://github.com/verum-lang/verum/tree/main/core-tests/action/effects) |
| `ludics.vr` | **partial** | [core-tests/action/ludics](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics) |
| `ludics_lazy.vr` | **partial** | [core-tests/action/ludics_lazy](https://github.com/verum-lang/verum/tree/main/core-tests/action/ludics_lazy) |
| `monads/` | **partial** | [core-tests/action/monads](https://github.com/verum-lang/verum/tree/main/core-tests/action/monads) (`candidates`, `exception`, `nondeterm`, `probability`, `pure`, `quantum` y `writer` pasan bajo el intérprete; `io` y `reader_state` permanecen sin verificar) |

## Véase también {#see-also}

- [Verificación → actic-dual](../verification/actic-dual.md) — el teorema de dualidad AC/OC.
- [Verificación → gradual-verification](../verification/gradual-verification.md) — las estrategias de verificación `coherent_static`, `coherent_runtime` y `coherent`.
- [Verificación → coherence](../verification/coherence.md) — garantías operativas de coherencia.
- [Herramientas → CLI](../tooling/cli.md#audit-subcommands) — las puertas de auditoría `--epsilon`, `--round-trip` y `--coherent`.
- [Stdlib → math](./math.md) — el compañero del lado OC a cuyos objetos apuntan las actuaciones.
- [Stdlib → theory interop](./theory-interop.md) — el puente de ida y vuelta `oc_dc_bridge` y las coordenadas MSFS.
