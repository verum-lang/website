---
sidebar_position: 19
title: Biblioteca estándar dual OC / DC (Actic)
description: "Documentación de Verum: Biblioteca estándar dual OC / DC (Actic)."
locale: "es"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/es/docs/verification/actic-dual"
---

# Centrada en objetos frente a centrada en dependencias — la biblioteca estándar dual {#object-centric-vs-dependency-centric-the-dual-stdlib}

> Según Diakrisis 108.T (dualidad de Morita AC/OC), cada articulación
> α tiene una actualización canónica ε(α). Verum incluye el dual como
> una capa de biblioteca estándar de primera clase: `core.math.*` (OC,
> articulaciones) y `core.action.*` (DC, actualizaciones). La adjunción
> α ⊣ ε se realiza mediante el par `epsilon` / `alpha_of`, con la
> identidad de la unidad exigida por el núcleo y la identidad de la
> counidad atestiguada salvo canonización de gauge.

---

## 1. La dualidad, brevemente {#1-the-duality-briefly}

Una **teoría matemática** puede presentarse de dos maneras
complementarias:

- **Centrada en objetos (OC, *Object-centric*)** — lo que *existe*: los objetos, morfismos,
  axiomas, el universo del discurso.
- **Centrada en dependencias (DC, *Dependency-centric*)** — lo que *se hace*: las prácticas,
  los pasos que ejecuta un agente, el registro operacional de una derivación.

Los asistentes de demostración clásicos (Coq, Lean, Agda, F\*, …)
ofrecen el lado OC: teoremas, tipos, tácticas. El lado DC —la traza
de qué primitiva ε (math, compute, observe, prove, decide, translate,
construct) se activó para qué articulación— queda en manos del usuario,
del IDE o de las herramientas externas. Diakrisis 108.T (el teorema de
dualidad de Morita AC/OC) demuestra que ambos lados son categóricamente
equivalentes: cada articulación autoinduce una actualización canónica,
y cada actualización porta una articulación única.

Verum es el primer asistente de demostración que ofrece **ambas**
mitades de la dualidad como biblioteca estándar. El lado DC permite:

- Auditoría de coordenadas ε por función (`verum audit --epsilon`).
- Proyección de coordenadas MSFS `(Framework, ν, τ)` por teorema.
- Razonamiento composicional sobre *qué* primitiva ε se activó en
  qué paso de una cadena, una granularidad inaccesible en sistemas
  puramente OC.

---

## 2. Las ocho primitivas ε {#2-the-eight-ε-primitives}

`core.action.primitives` proporciona siete actos primitivos canónicos
de Diakrisis más la extensión de catálogo `ε_classify` para clasificación
ontológica y comprobaciones de subsunción. Los ocho son hojas del dual Actic:

| Primitiva | Nombre de superficie | Intención en Diakrisis |
|---|---|---|
| `EpsilonMath` | `ε_math` | Razonamiento matemático puro (intuicionista, proposiciones como tipos). |
| `EpsilonCompute` | `ε_compute` | Evaluación de funciones computables totales. |
| `EpsilonObserve` | `ε_observe` | Observación de solo lectura de un estado externo. |
| `EpsilonProve` | `ε_prove` | Producción de un testigo de prueba mediante táctica / reverificación en el núcleo. |
| `EpsilonDecide` | `ε_decide` | Ramificación sobre un predicado decidible. |
| `EpsilonTranslate` | `ε_translate` | Traducción de articulaciones entre marcos (extensión de Kan). |
| `EpsilonConstruct` | `ε_construct` | Demostración constructiva de existencia que produce un testigo. |
| `EpsilonClassify` | `ε_classify` | Clasificación ontológica / subsunción / comprobación de instancias (la extensión de superficie de verificación). |

Los predicados clasificadores (`is_observational`, `is_constructive`,
`is_proof_producing`, `is_decision_point`, `is_translation`,
`is_classification`) elevan cada primitiva a un `Bool` para que el
código de usuario pueda hacer concordancia de patrones sobre la *clase*
de ε sin enumerar los ocho casos.

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. El tipo `Articulation` {#3-the-articulation-type}

`core.action.articulation` proporciona la proyección sintáctica de una
`Articulation` — un registro plano que contiene el nombre del marco, la
cita y el linaje:

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

El elemento neutro `raw_actic_articulation()` es utilizado por las
actualizaciones elevadas directamente desde una primitiva ε pura —
expresa «esto es Diakrisis Actic §1 (primitiva canónica), sin un
fundamento específico elegido todavía». `primitive_articulation(p)`
produce la articulación Actic por primitiva; `articulation_eq(a, b)` es
la igualdad estructural.

Esta es una proyección *sintáctica* de la noción 2-categórica de
Diakrisis: una verdadera `Articulation` es un objeto de `⟨⟨·⟩⟩` (el
2-stack clasificatorio `𝔐` de fundamentos Rich, MSFS). El registro
plano basta para la aritmética a nivel de biblioteca estándar; la
estructura 2-categórica completa reside en [`core.theory_interop`](msfs-coord.md).

---

## 4. Actualizaciones (`Enactment`) {#4-enactments}

`core.action.enactments` proporciona el tipo `Enactment` — una
secuencia de primitivas ε más un rango de activación de modalidad A,
asociado a la `Articulation` que actualiza:

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 Constructores y operaciones elementales {#4-1-constructors-and-elementary-operations}

| Operación | Alias canónico de Diakrisis | Semántica |
|---|---|---|
| `primitive_enact(p)` | — | Eleva una primitiva ε a un `Enactment` con `articulation = primitive_articulation(p)`. |
| `identity_enact()` | — | Actualización vacía; rango de activación 0; `articulation = raw_actic_articulation()`. |
| `compose(a, b)` | `enact_then(a, b)` | Composición secuencial `a then b`. Las listas de pasos se concatenan; rango de activación = máximo; la articulación absorbe (raw se absorbe en non-raw; una discrepancia entre non-raw vuelve a raw para señalar un conflicto de gauge). |
| `enact_par(a, b)` | — | Composición paralela `a ‖ b`. En la capa de biblioteca estándar es observacionalmente idéntica a `compose`; se mantiene como superficie pública separada para que un futuro paralelismo estilo CCS pueda especializarse sin romper los sitios de llamada. |
| `activation(e)` | `activate(e)` | Modalidad A aplicada una vez; incrementa `activation_rank` en 1. |
| `activation_iterate(e, n)` | `activate_n(e, n)` | Iteración acotada de la modalidad A por un `n` finito. |
| `is_autopoietic(e)` | — | Predicado: `activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`. |
| `autopoiesis(e)` | — | Operación de clausura: `canonicalise(e)` si es autopoiética; en caso contrario, `e` sin cambios. |

Tanto los nombres canónicos de Diakrisis (`enact_then`, `enact_par`,
`activate`, `activate_n`, `autopoiesis`) como los nombres históricos de
Verum (`compose`, `activation`, `activation_iterate`, `is_autopoietic`)
son públicos y estables; el código de usuario puede elegir cualquiera de
los dos.

### 4.2 La adjunción α ⊣ ε {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

La adjunción `α ⊣ ε` se realiza a nivel de *datos núcleo*:

- **Identidad de la unidad** `η_α : α ≡ alpha_of(epsilon(α))` es **definicional**
  — el núcleo emite una igualdad tras la canonización. La regla de
  tipado `K-Adj-Unit` otorga este estado:

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **Identidad de la counidad** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  es una **2-celda laxa propia** para un `e` general — `epsilon(alpha_of(e))`
  es la autoactualización sintáctica de la articulación de `e`, que no
  tiene pasos; un `e` genérico tiene pasos propios. Ambos son
  *equivalentes salvo gauge* si y solo si `e` es equivalente salvo
  gauge a su versión sintáctica (decidido por `gauge_equivalent`).
  Cuando concuerdan:

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T enuncia la dualidad como una equivalencia
(∞, ∞)-categórica estricta; la realización en la biblioteca estándar de
Verum es fiel en la dirección de la unidad (igualdad estricta) y laxa
en la dirección de la counidad (equivalencia salvo gauge). La counidad
laxa es exactamente lo que una capa de datos de biblioteca estándar
puede atestiguar sin salir de los tipos de primer orden — reforzarla
hasta la forma estricta requeriría maquinaria de 2-funtores a nivel
del núcleo, de la que esta capa se mantiene deliberadamente al margen.

### 4.3 Canonización de gauge {#4-3-gauge-canonicalisation}

`core.action.gauge` proporciona la canonización que decide qué
actualizaciones son «la misma salvo gauge»:

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` colapsa rachas de observación adyacentes (idempotencia de
`ε_observe ∘ ε_observe = ε_observe`), preserva `activation_rank` cuando
`steps` no está vacío (restableciendo `activation_rank = 0` cuando
`steps` está vacío) y preserva la articulación. `gauge_equivalent` decide
la equivalencia reduciendo ambos lados a su forma canónica.

### 4.4 Auditoría ε {#4-4-ε-audit}

`core.action.verify` proporciona la auditoría ε operacional:

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` comprueba si la coordenada ε *declarada*
(lo que el usuario marcó con `@enact(epsilon = "ε_prove")`) es
coherente con la actualización *observada* (la cadena real de
primitivas ejecutadas). Por ejemplo, declarar `ε_prove` sin llegar a
producir un testigo de prueba devuelve `TooStrong`; declarar
`ε_observe` mientras se ejecuta una primitiva constructiva devuelve
`TooWeak`. La auditoría está integrada en la CLI mediante `verum audit --epsilon`.

---

## 5. La anotación `@enact` {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon = "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

Tres formas de superficie equivalentes:

| Forma | Reducción (*lowering*) |
|---|---|
| `@enact(epsilon: "...")` | argumento nominal con dos puntos ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon = "...")` | argumento nominal con signo igual ⇒ la misma forma `Binary Assign` |
| `@enact("...")` | posicional ⇒ literal de cadena simple |

El analizador `EnactAttr::from_attribute` acepta las tres.
La canonización acepta tanto los ocho nombres de primitivas (mapeando
formas alternativas en ASCII como `epsilon_prove` y `epsilon_decide` a `ε_prove`,
`ε_decide`, …) como coordenadas ordinales en forma normal de Cantor (`"0"`,
`"ω"`, `"ω+k"`, `"ω·n+k"`, `"ω²"`, `"Ω"`, además de grafías ASCII como
`"omega"` y `"omega^2"`).

`verum audit --epsilon` (opcionalmente con `--format json`) recorre el
proyecto con raíz en `verum.toml` e imprime la distribución ε: cuántas
declaraciones residen en cada categoría ε. Los marcadores mal formados
(primitiva u ordinal desconocidos, argumento faltante) se señalan junto con la
lista canónica de primitivas como sugerencia de corrección.

---

## 6. Contrastación con la especificación Diakrisis {#6-cross-checking-against-the-diakrisis-specification}

La especificación Diakrisis de la capa DC se estructura en seis
capítulos: primitiva dual básica (Cap. 02), las siete operaciones
canónicas (Caps. 03–05), los teoremas del lado Actic (Cap. 06), el
argumento de solidez (Caps. 07–08) y un mapeo a la biblioteca estándar
de Verum (Cap. 09). La implementación de Verum coincide literalmente
con el mapeo del Cap. 09 para las siete primitivas y los nombres de las
operaciones canónicas; diverge en tres puntos:

| Aspecto | Esbozo de Diakrisis | Implementación en Verum |
|---|---|---|
| `activate_n(e, n: Ordinal)` | `n` es un `Ordinal` transfinito | `n` es un `Int` finito |
| Semántica de `enact_par` | «composición paralela verdadera» (estilo CCS) | observacionalmente idéntica a `compose` (secuencial) — misma traza observable, sin capa de planificación CCS |
| Identidad de counidad α ⊣ ε | equivalencia (∞, ∞)-categórica estricta según 108.T | 2-celda laxa salvo canonización de gauge |

Estas divergencias obedecen a una estratificación deliberada: la capa de
biblioteca estándar entrega tanta dualidad como puede atestiguarse con
tipos de primer orden y aritmética finita, y la capa del núcleo porta
la maquinaria para las formas estrictas y transfinitas.

---

## 7. Ejemplo práctico — la actualización `prove_yoneda` {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // Construir una actualización productora de pruebas sobre la articulación Lurie HTT.
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // observar el diagrama
        compose(
            primitive_enact(EpsilonMath),   // paso de razonamiento matemático
            primitive_enact(EpsilonProve),  // producir el testigo
        ),
    );

    // alpha_of devuelve "actic.raw" porque la cadena se construyó a partir de
    // primitivas puras; para adjuntar la articulación Lurie HTT, componer con
    // epsilon(alpha):
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // Unidad de la adjunción: alpha_of realiza el viaje de ida y vuelta de la articulación.
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // Auditoría ε: ε_prove declarado debe coincidir con la cadena observada.
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

El ejemplo ilustra las tres capas operacionales:

1. **Composición de primitivas** — encadenamiento secuencial `then` de
   las primitivas ε.
2. **Adjunto de articulación** — `compose(epsilon(α), e)` eleva una
   cadena pura a una cadena asociada a un fundamento Rich específico.
3. **Auditoría** — `verify_epsilon` decide si la intención declarada
   (`ε_prove`) es coherente con la cadena observada.

---

## 8. Dónde buscar en la biblioteca estándar {#8-where-to-look-in-the-standard-library}

| Superficie | Origen |
|---|---|
| Esqueleto de `core.action.*` — tipos, constructores, recorrido | `core/action/` |
| Articulación + par α ⊣ ε (`epsilon`, `alpha_of`) | `core/action/articulation.vr`, `core/action/enactments.vr` |
| Atributo `@enact` y `verum audit --epsilon` | módulo `audit` |
| `core.theory_interop` Yoneda / Kan / descenso — véase también [Coordenada MSFS](msfs-coord.md) | `core/theory_interop/` |
| Alias canónicos de Diakrisis (`enact_then`, `enact_par`, `activate`, `activate_n`, `autopoiesis`) | `core/action/enactments.vr` |

---

## 9. Lecturas adicionales {#9-further-reading}

- [Coherencia operacional](coherence.md) — `core/verify/coherence.vr`:
  el protocolo portador `CoherenceCert` que operacionaliza la dualidad
  AC/OC en la capa de estrategia `@verify(coherent)`. Proporciona el
  testigo bidireccional α-cert ⟺ ε-cert consumido por
  `verum audit --coherent`.
- [Auditorías de consistencia de coordenadas + solidez de marcos](coord-consistency-audit.md)
  — analizadores de auditoría que realizan validación cruzada de las citas
  de `Articulation` en tiempo de auditoría del corpus.
- [Coordenada MSFS](msfs-coord.md) — `core.theory_interop` y la
  proyección sobre el retículo `(Framework, ν, τ)` que consume
  `Articulation`.
- [Higiene de articulación](articulation-hygiene.md) — la comprobación
  de higiene superficial que se empareja con la biblioteca estándar
  OC/DC a nivel de tipos.
- [Axiomas de marco](framework-axioms.md) — cómo los axiomas
  `@framework(name, citation)` instalan `Articulation` en el núcleo.

## Superficie de implementación — módulos del núcleo {#implementation-surface-kernel-modules}

El sistema bidireccional α/ε reside en tres módulos del núcleo
(véase [kernel-module-map](./kernel-module-map.md) para la disposición
completa de confianza):

| Módulo | Rol |
|---|---|
| `verum_kernel::eps_mu` | Maquinaria de coherencia estilo ε-μ; incluye los predicados `check_eps_mu_coherence` (estrictamente de fallo cerrado), `check_eps_mu_coherence_with_witness` y `check_eps_mu_coherence_v3_final` (con registro de auditoría) que invocan las estrategias `@verify(coherent_*)`. |
| `verum_kernel::diakrisis_bridge` | Frontera confiable para la canonización universal de K-Round-Trip. Cada `BridgeId` admitido nombra un resultado específico de un preprint de Diakrisis (párrafo + número de teorema) — p. ej. `BridgeId::ConfluenceOfModalRewrite` cita el Teorema 16.10 de Diakrisis. Cuando el preprint se resuelve y el resultado aterriza como algoritmo estructural, se elimina la admisión correspondiente y los sitios de llamada se vuelven a comprobar contra el lema ya derivable. |
| `verum_kernel::adjoint_functor` | Pares adjuntos L ⊣ R — la infraestructura categórica que instancia el par α ⊣ ε. |

La puerta `verum audit --bridge-admits` enumera cada admisión `BridgeId`
activa (`verum_kernel::round_trip::enumerate_bridge_admits`), exponiendo
el manifiesto de IOUs por versión para que los usuarios puedan rastrear qué
resultados de preprints de Diakrisis siguen admitidos frente a los ya
descargados. Por separado, `verum audit --bridge-discharge` recorre los
sitios de llamada `apply kernel_*_strict(args)` y reproduce las llamadas
con argumentos literales mediante `verum_kernel::dispatch_intrinsic`. Véase
[Protocolo de auditoría](../architecture-types/audit-protocol.md).

- Diakrisis Cap. 12-actic — la especificación previa que esta capa
  implementa. Capítulos clave: Cap. 02 (la primitiva AC y la lista de
  primitivas ε), Cap. 04 (el teorema de dualidad 108.T), Cap. 09
  (la prescripción de mapeo a la biblioteca estándar de Verum que este
  módulo sigue literalmente).
