---
sidebar_position: 12
title: "Cálculo Arquitectónico Modal-Temporal (MTAC)"
description: "Razonamiento sobre CUÁNDO se toman las decisiones arquitectónicas, QUIÉN las observa y bajo QUÉ modalidad se cumplen. Seis operadores MAL, cinco observadores canónicos, seis antipatrones."
slug: "/es/docs/architecture-types/mtac"
locale: "es"
canonicalId: "architecture-types/mtac"
canonicalSha256: "af567a88650a1e97"
---

# Cálculo Arquitectónico Modal-Temporal (MTAC) {#modal-temporal-architectural-calculus-mtac}

El tipado arquitectónico estático responde *qué está permitido en este
momento*. Los sistemas reales también necesitan respuestas a *¿cuándo se
decidió esto?*, *¿quién lo observa?* y *¿bajo qué modalidad se cumple?*.
El **Cálculo Arquitectónico Modal-Temporal (MTAC)** es la extensión de
ATS-V hacia el tiempo ramificado, las decisiones arquitectónicas, los
observadores de Yoneda y la calificación modal/temporal.

Las notaciones estáticas clásicas tratan la arquitectura como un único
punto en el espacio de formas. MTAC trata la arquitectura como un
funtor:

```text
arch_type<C>: TimeCategory × DecisionCategory × ObserverCategory → ShapeCategory
```

MTAC añade primitivas en `core.architecture.mtac` (espejo de
`crates/verum_kernel/src/arch_mtac.rs`) que hacen cumplir una clase
dedicada de antipatrones: defectos que involucran *cuándo*, *bajo qué
rama de decisión* y *para qué observador*, en lugar de *qué*. Los seis
antipatrones de MTAC (`AP-027` .. `AP-032`) residen en esta capa.

Esta página cubre las primitivas, los cinco observadores canónicos, los
seis operadores de Lógica Arquitectónica Modal (MAL) y cómo los consumen
las puertas de auditoría.

## 1. ¿Por qué una capa temporal/modal? {#1-why-a-temporal-modal-layer}

Tres clases concretas de errores que el tipado estático puro no puede
capturar:

### 1.1 Inconsistencia temporal {#1-1-temporal-inconsistency}

Las propiedades arquitectónicas de un cog no permanecen estables a lo
largo de los puntos de tiempo muestreados. Lo que se cumplía en `t₀`
deriva en `t₁`.

Ejemplo: los `temporal_samples` de un cog registran `Foundation.Hott`
en `TimePoint.Now` y `Foundation.Cubical` en `TimePoint.Future(...)`
sin un puente explícito de fundamentación: el invariante
`Always(FoundationStable)` falla a lo largo de la trayectoria.

Esto es [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Fragilidad contrafactual {#1-2-counterfactual-brittleness}

Un par contrafactual de decisiones se declara sin invariantes de
estabilidad explícitos (`stability_invariants: []`), o bien un
invariante de estabilidad se cumple solo en una rama del intercambio
(`HoldsBaseOnly` / `HoldsAltOnly`).

Ejemplo: evaluar un intercambio entre dos opciones de transporte o de
fundamentación sin declarar qué `ArchProposition` (como
`PublicApiUnchanged` o `FoundationStable`) deben sobrevivir al
intercambio afirma estabilidad a partir de la ausencia de evidencia.

Esto es [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Violación de propiedad universal {#1-3-universal-property-violation}

Se formula una afirmación de unicidad de propiedad universal sin un
testigo de unicidad (`claimed_universal_property` establecido con
`uniqueness_witness: None`). Sin exhibir el testigo, el cog no puede
servir como modelo canónico de Yoneda.

Ejemplo: un cog afirma una garantía de unicidad por propiedad universal
para una factorización sin suministrar el identificador
`uniqueness_witness` que descarga la unicidad.

Esto es [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. El conjunto de primitivas de MTAC {#2-the-mtac-primitive-set}

El módulo `core.architecture.mtac` de Verum (espejo de
`verum_kernel::arch_mtac`) define los tipos canónicos de MTAC:

```verum
public type TimePoint is
    | Past(Int)              // Segundos de época Unix (pasado concreto)
    | Now                    // Instante actual
    | Future(Int)            // Marca temporal proyectada
    | Counterfactual(Text);  // Etiqueta de rama de historia alternativa

public type DecisionOption is {
    name: Text,
    description: Text,
};

public type Decision is {
    name: Text,
    options: List<DecisionOption>,
    chosen: Maybe<DecisionOption>,
    depends_on: List<Text>,
};

public type Observer is
    | EndUser(Text)          // kind
    | PeerCog(Text)          // module_path
    | Stakeholder(Text)      // role
    | Auditor(Text)          // audit_kind
    | Adversary(Text);       // threat_model

public type ArchProposition is
    | HasCapability(Text)    // capability_tag
    | FoundationStable
    | PublicApiUnchanged
    | CustomProposition(Text);

public type ModalAssertion is
    | Necessity(ArchProposition)                             // □ A
    | Possibility(ArchProposition)                           // ◇ A
    | Eventually(ArchProposition)                            // ◇F A
    | Always(ArchProposition)                                // □G A
    | Until(ArchProposition, ArchProposition)                // A U B
    | CounterfactualImpl(ArchProposition, ArchProposition);  // A ⇨ B

public type ComplexityClass is
    | Trivial
    | Linear
    | Quadratic
    | ArchitecturalRedesign
    | Rewrite;

public type Reversibility is
    | AdjointReversible
    | Irreversible
    | BoundedReversible(Int);  // window_seconds

public type ArchEvolution is {
    trigger: Text,
    expected_time: TimePoint,
    cost_class: ComplexityClass,
    reversibility: Reversibility,
};

public type CounterfactualPair is {
    name: Text,
    base: Decision,
    alternative: Decision,
    stability_invariants: List<ArchProposition>,
};

public type AdjunctionWitness is {
    forward_name: Text,
    backward_name: Text,
    preserved: List<ArchProposition>,
    gained: List<ArchProposition>,
};
```

`TimePoint` forma un orden parcial no lineal (no un orden total
estricto): `time_point_precedes` ordena `Past(a) <= Past(b) < Now <
Future(c) <= Future(d)`, mientras que las etiquetas
`Counterfactual(branch)` distintas son incomparables
(`time_counterfactual_branches_isolated()`).

En el lado del núcleo (`verum_kernel::arch_mtac`),
`ModalAssertion::Counterfactual` y `ArchProposition::Custom` usan
campos de estructura con nombre que coinciden con las mismas etiquetas
(`"counterfactual"` y `"custom"`), ancladas en ambos lados por
`crates/verum_kernel/tests/k_arch_v_alignment.rs`.

## 3. El conjunto de cinco observadores {#3-the-five-roster-observer-set}

Las cinco clases canónicas de observador de MTAC son exhaustivas y las
devuelve `observer_full_canonical_roster()` (tamaño anclado en 5 por
`observer_roster_size_invariant()`). Por el lema algorítmico de Yoneda
aplicado a la arquitectura, el `ModuleShape` de un cog queda
caracterizado de forma única por sus proyecciones sobre los cinco
observadores (véase `core.architecture.yoneda.ShapeObservation`):

| Observador | Etiqueta | Superficie de proyección |
|------------|----------|--------------------------|
| **`EndUser(kind)`** | `end_user` | Interfaz pública: `exposes` + `lifecycle`. |
| **`PeerCog(module_path)`** | `peer_cog` | Pertenencia a composición + capacidades de frontera (`requires`, `exposes`). |
| **`Stakeholder(role)`** | `stakeholder` | Perfil a nivel de despliegue: `at_tier`, `foundation`, `lifecycle`, capacidades de persistencia. |
| **`Auditor(audit_kind)`** | `auditor` | Proyección completa de `ModuleShape` (el observador más estricto). |
| **`Adversary(threat_model)`** | `adversary` | Superficie de ataque: `exposes` + capacidades de red saliente / ejecución. |

Los observadores *no* son un sistema de permisos en tiempo de ejecución:
son las proyecciones de funtores representables utilizadas para la
equivalencia de Yoneda y la atribución de auditoría. Una refactorización
es equivalente bajo Yoneda únicamente cuando todos los observadores de
la lista completa de 5 coinciden (el cierre `AT-3`
`kernel_arch_yoneda_canonical_roster_complete` rechaza subconjuntos
curados).

Las discordancias de registro de observador en la prosa de crónicas de
auditoría son capturadas por
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
de la banda CVE-AH, que se dispara cuando un rol de observador realiza
una aserción en un registro conflictivo (por ejemplo, una observación
`EndUser` que formula una afirmación en un registro de auditor o de ley
arquitectónica). Esto es distinto de
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029), que se
dispara sobre refactorizaciones arquitectónicas declaradas sin su
adjunto inverso.

## 4. Los seis operadores modales {#4-the-six-modal-operators}

Los seis operadores `ModalAssertion` forman la **Lógica Arquitectónica
Modal (MAL)**, combinando dos operadores modales S4/S5, tres operadores
temporales LTL y un condicional contrafactual:

| Operador | Notación | Clasificación | Significado operacional |
|----------|----------|---------------|-------------------------|
| `Necessity(A)` | `□ A` | Modal (`modal_is_modal`) | `A` debe cumplirse en todo futuro posible / rama de decisión. |
| `Possibility(A)` | `◇ A` | Modal (`modal_is_modal`) | `A` se cumple en al menos un futuro posible / rama de decisión. |
| `Eventually(A)` | `◇F A` | Temporal (`modal_is_temporal`) | `A` se cumple en algún `TimePoint` futuro. |
| `Always(A)` | `□G A` | Temporal (`modal_is_temporal`) | `A` se cumple en todo `TimePoint` futuro. |
| `Until(A, B)` | `A U B` | Temporal (`modal_is_temporal`) | `A` se cumple hasta que `B` se cumple. |
| `CounterfactualImpl(A, B)` | `A ⇨ B` | Contrafactual (ni modal ni temporal) | Si `A` se cumpliera bajo una decisión alternativa, `B` se cumpliría; tiende un puente hacia el [motor contrafactual](./counterfactual.md). |

El anclaje de solidez `modal_temporal_disjoint()` garantiza que
`modal_is_modal` y `modal_is_temporal` sean estrictamente disjuntos en
las seis variantes, ocupando `CounterfactualImpl` su propia rama.

## 5. El contexto de diagnóstico {#5-the-diagnostic-context}

El tipo `verum_kernel::arch_anti_pattern::DiagnosticContext` del núcleo
porta las ranuras de entrada de MTAC consumidas por los comprobadores
de la fase de paquete:

| Campo en `DiagnosticContext` | Tipo (núcleo) | Qué rastrea |
|------------------------------|---------------|-------------|
| `temporal_samples` | `Vec<(TimePoint, Shape)>` | Formas muestreadas a lo largo de puntos temporales para estabilidad temporal. |
| `counterfactual_pairs` | `Vec<CounterfactualPair>` | Intercambios de decisiones y sus `stability_invariants` declarados. |
| `refactorings_without_adjoint` | `Vec<String>` | Refactorizaciones reclamadas sin un testigo adjunto inverso. |
| `claimed_universal_property` | `Option<String>` | Afirmación de unicidad por propiedad universal adjunta al cog. |
| `uniqueness_witness` | `Option<String>` | Término testigo que descarga `claimed_universal_property`. |
| `declared_evolutions` | `Vec<ArchEvolution>` | Evoluciones futuras declaradas y sus cadenas de disparador. |
| `yoneda_observer_diff` | `Vec<(Observer, bool)>` | Indicadores de acuerdo por observador para una refactorización reclamada como equivalente bajo Yoneda. |

Cada antipatrón de MTAC consume sus ranuras dedicadas, mientras que
`AP-036` en la banda CVE-AH consume `observer_role_register_mismatches`:

| Antipatrón | Campos consumidos |
|------------|-------------------|
| AP-027 TemporalInconsistency | `temporal_samples` |
| AP-028 CounterfactualBrittleness | `counterfactual_pairs` |
| AP-029 MissedAdjoint | `refactorings_without_adjoint` |
| AP-030 UniversalPropertyViolation | `claimed_universal_property`, `uniqueness_witness` |
| AP-031 PhantomEvolution | `declared_evolutions` |
| AP-032 YonedaInequivalentRefactor | `yoneda_observer_diff` |
| AP-036 ObserverImpersonation (CVE-AH) | `observer_role_register_mismatches` |

## 6. Adjunciones — la refactorización como transformación tipada {#6-adjunctions-refactoring-as-typed-transformation}

`AdjunctionWitness` es el punto de entrada al
[analizador de adjunciones](./adjunctions.md), que reconoce **cuatro
adjunciones arquitectónicas canónicas** (además de
`CustomAdjunction(Text)`) e informa sus manifiestos de
preservación/ganancia:

- **Inline ⊣ Extract** (`InlineExtract`) — plegar un módulo/auxiliar en
  línea (adjunto izquierdo) frente a extraerlo a su propio cog (adjunto
  derecho).
- **Specialise ⊣ Generalise** (`SpecialiseGeneralise`) — hacer concreta
  una interfaz genérica (izquierdo) frente a elevar una concreta a
  genérica (derecho).
- **Decompose ⊣ Compose** (`DecomposeCompose`) — dividir un cog en
  sub-cogs (izquierdo) frente a fusionar sub-cogs en uno solo (derecho).
- **Strengthen ⊣ Weaken** (`StrengthenWeaken`) — endurecer invariantes
  de frontera en `preserves` (izquierdo) frente a relajarlos (derecho).

Para cada par reconocido, el analizador verifica la simetría especular
(`adjunction_witness_is_adjoint_of(f, g)`) y emite un **manifiesto de
preservación/ganancia** (`PreservedCoverage` y `GainedCoverage`). Las
crónicas de auditoría archivan estos manifiestos para que la propia
historia de evolución arquitectónica del proyecto sea auditable.

## 7. La banda de antipatrones de MTAC {#7-the-mtac-anti-pattern-band}

Los seis antipatrones de MTAC (`AP-027` .. `AP-032`) se disparan todos
en la **fase de paquete (bundle)**: requieren muestras temporales de
múltiples puntos, pares de decisiones, testigos de refactorización o
proyecciones de observadores suministrados a lo largo del grafo del
proyecto en lugar de un único AST de módulo estático.

Un resumen:

- **AP-027 TemporalInconsistency** — la fundamentación deriva entre dos
  o más puntos temporales muestreados en `temporal_samples` (error).
- **AP-028 CounterfactualBrittleness** — un `CounterfactualPair`
  declara una lista `stability_invariants` vacía (advertencia).
- **AP-029 MissedAdjoint** — una refactorización se declara sin su par
  adjunto inverso (advertencia).
- **AP-030 UniversalPropertyViolation** — se formula una afirmación de
  unicidad por propiedad universal con `uniqueness_witness: None`
  (error).
- **AP-031 PhantomEvolution** — una `ArchEvolution` declarada tiene un
  disparador vacío o igual a `"never"` (advertencia).
- **AP-032 YonedaInequivalentRefactor** — una refactorización reclamada
  como equivalente bajo Yoneda cambia al menos una proyección de
  observador en `yoneda_observer_diff` (error).

Las discordancias de registro de rol de observador en la prosa de
crónicas de auditoría son capturadas por
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
de la banda CVE-AH, no por un antipatrón de MTAC.

Cada uno está completamente especificado en
[Antipatrones modales-temporales](./anti-patterns/mtac.md).

## 8. Ejemplo práctico — evolución y compromisos modales {#8-worked-example-evolution-and-modal-commitments}

Uso directo de los tipos de datos de `core.architecture.mtac` en código
Verum para declarar una decisión resuelta de rotación de claves, una
ruta de evolución reversible y un par de estabilidad contrafactual:

```verum
mount core.architecture.mtac.{
    ArchEvolution,
    ArchProposition,
    ComplexityClass,
    CounterfactualPair,
    Decision,
    DecisionOption,
    Reversibility,
    TimePoint,
};

public fn key_rotation_evolution() -> ArchEvolution {
    ArchEvolution {
        trigger:       "key_age_exceeds_90_days",
        expected_time: TimePoint.Future(90 * 86400),
        cost_class:    ComplexityClass.Linear,
        reversibility: Reversibility.BoundedReversible(3600),
    }
}

public fn rotation_counterfactual() -> CounterfactualPair {
    let opt_90d = DecisionOption {
        name:        "rotate_90d",
        description: "Rotate signing keys every 90 days",
    };
    let opt_30d = DecisionOption {
        name:        "rotate_30d",
        description: "Rotate signing keys every 30 days",
    };
    CounterfactualPair {
        name: "rotation_cadence",
        base: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_90d),
            depends_on: [],
        },
        alternative: Decision {
            name:       "key_cadence",
            options:    [opt_90d, opt_30d],
            chosen:     Maybe.Some(opt_30d),
            depends_on: [],
        },
        stability_invariants: [
            ArchProposition.FoundationStable,
            ArchProposition.PublicApiUnchanged,
        ],
    }
}
```

Lo que verifican las comprobaciones de MTAC sobre estos datos:

- `trigger` no está vacío y no es `"never"` (`"key_age_exceeds_90_days"`) —
  `AP-031 PhantomEvolution` no se dispara.
- `stability_invariants` no está vacío (`FoundationStable`,
  `PublicApiUnchanged`) — `AP-028 CounterfactualBrittleness` no se
  dispara.
- Ambos valores `Decision` se resuelven a opciones declaradas
  (`decision_is_resolved` devuelve `true`).

A nivel de atributos, `verum_kernel::arch_parse::parse_mtac_decision`
también analiza la forma auxiliar `@mtac_decision(...)` usando nombres
de variantes sin parámetros (`TimePoint.Now`, cualquiera de los cinco
nombres de `Observer`, `ArchProposition.FoundationStable` /
`PublicApiUnchanged` y cualquiera de las seis modalidades MAL):

```verum
@mtac_decision(
    point:       TimePoint.Now,
    by_observer: Observer.Auditor,
    proposition: ArchProposition.FoundationStable,
    modality:    ModalAssertion.Always,
)
public fn rotate_signing_keys() -> Result<(), Text>;
```

## 9. Por qué MTAC forma parte de ATS-V y no del sistema de propiedades {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Una pregunta natural: *¿por qué MTAC es arquitectónico en lugar de por
función?* Dos razones:

1. **Granularidad.** MTAC rastrea decisiones y rutas de evolución a lo
   largo del *ciclo de vida del proyecto*: una decisión de
   fundamentación o composición tomada en la v1.0 puede seguir
   soportando carga estructural en la v3.5. Las anotaciones modales por
   función multiplicarían la carga de anotación sin aportar precisión.
2. **Proyecciones de observador.** La lista canónica de cinco
   observadores (`EndUser`, `PeerCog`, `Stakeholder`, `Auditor`,
   `Adversary`) proyecta el `ModuleShape` de un cog (`exposes`,
   `requires`, `foundation`, `at_tier`, `lifecycle`, `composes_with`).
   Esas proyecciones son inherentemente a nivel de cog y de corpus.

Por lo tanto, MTAC reside en la superficie arquitectónica, donde las
decisiones, evoluciones y equivalencias de observador se comprueban
sobre las formas y se registran en la crónica de auditoría.

## 10. Referencias cruzadas {#10-cross-references}

- [Antipatrones de MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Razonamiento contrafactual](./counterfactual.md) — el motor que
  evalúa `CounterfactualPair` e `InvariantStatus`.
- [Adjunciones](./adjunctions.md) — las cuatro adjunciones
  arquitectónicas canónicas.
- [Protocolo de auditoría](./audit-protocol.md) — las puertas
  (`--counterfactual`, `--adjunctions`, `--yoneda`, `--bundle`) que
  consumen las primitivas de MTAC.
- [Operacionalización](./operationalisation.md) — auxiliares de datos
  puros de MTAC y anclajes de solidez en `core.architecture.mtac`.
- [Tres ejes ortogonales](./orthogonality.md) — por qué MTAC es
  arquitectónico y no por función.
