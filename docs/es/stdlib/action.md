---
sidebar_position: 25
title: "core.action — actuaciones Diakrisis del lado DC"
description: "La mitad centrada en dependencias (DC) de la dualidad AC/OC. Articulaciones, actuaciones, primitivas ε, mónadas, lúdica y canonización de gauge."
status: regression-only
slug: "/es/docs/stdlib/action"
locale: "es"
canonicalId: "stdlib/action"
canonicalSha256: "373cfe1cb9ba41ed"
---

# `core.action` — las actuaciones Diakrisis del lado DC {#core-action-the-dc-side-diakrisis-enactments}

El módulo `core.action` es la mitad **centrada en dependencias (DC, Dependency-Centric)**
de la dualidad AC/OC de Verum. Donde `core.math` proporciona los *objetos* —
articulaciones, teoremas, estructuras matemáticas —, `core.action`
proporciona las *acciones*: el registro operativo de *qué primitiva ε
se activó* para cada articulación.

Ambas mitades están conectadas por el Teorema 108.T de Diakrisis (la
dualidad de Morita AC/OC): toda articulación `α` tiene una
actuación canónica `ε(α)`, y toda actuación porta una única
articulación. La adjunción α ⊣ ε se realiza en Verum mediante el
par de operadores `epsilon` / `alpha_of`, con la identidad de unidad
aplicada por el núcleo y la identidad de counidad testificada salvo
canonización de gauge.

Para la exposición conceptual, consulte
[Verificación → actic-dual](../verification/actic-dual.md). Esta
página documenta la superficie real de la biblioteca estándar.

## 1. Las siete primitivas ε {#1-the-seven-ε-primitives}

El lado DC reconoce siete primitivas ε canónicas: los
verbos operativos mediante los cuales puede activarse una articulación:

```verum
public type Primitive is
    EpsilonMath        // articular una afirmación matemática
  | EpsilonCompute     // realizar un cálculo
  | EpsilonObserve     // registrar una observación
  | EpsilonProve       // construir una prueba
  | EpsilonDecide      // tomar una decisión (algorítmica)
  | EpsilonTranslate   // mapear entre presentaciones
  | EpsilonConstruct   // construir un testigo
  | EpsilonClassify;   // situar un elemento en una taxonomía
```

Cada variante lleva el prefijo `Epsilon`, y hay OCHO —
es fácil pasar por alto `EpsilonClassify` al escribir un `match` exhaustivo.

Toda acción del sistema se eleva a *exactamente una* primitiva. La
puerta de auditoría `verum audit --epsilon` enumera cada
marcador `@enact(epsilon = ...)` agrupado por primitiva: el
equivalente del lado DC a `--framework-axioms`.

## 2. Los cuatro tipos centrales {#2-the-four-core-types}

```verum
// Una actuación es una SECUENCIA NOMBRADA de primitivas con un rango
// de activación y la articulación que descarga — no una única primitiva más
// un certificado.
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};

// El tercer campo es `lineage`, no `payload`.
public type Articulation is {
    framework: Text,                // p. ej. "lurie_htt"
    citation:  Text,                // p. ej. "HTT 6.2.2.7"
    lineage:   Text,
};

// Ocho efectos nombrados según la MÓNADA que cada uno denota.
public type EffectKind is
    PureEffect
  | ReaderEffect
  | WriterEffect
  | ProbabilityEffect
  | ListEffect
  | StateEffect
  | ExceptionEffect
  | IoEffect;
```

`Enactment` vincula una `Articulation` (lo que se afirma) con una
`Primitive` (cómo se activa), además de un certificado de verificación
opcional y un testigo de clase de equivalencia canónica de gauge
para la identidad de counidad.

## 3. Protocolos de mónadas — la infraestructura categórica {#3-monad-protocols-the-categorical-infrastructure}

`core.action` incluye un pequeño conjunto de protocolos de mónadas utilizados por las
primitivas ε para componerse:

```verum
public type Monad is protocol {
    type T<A>;
    fn pure<A>(x: A) -> Self.T<A>;
    fn bind<A, B>(m: Self.T<A>, f: fn(A) -> Self.T<B>) -> Self.T<B>;
};

public type StrongMonad is protocol extends Monad {
    fn strength<A, B>(a: A, m: Self.T<B>) -> Self.T<(A, B)>;
};

public type Commutative is protocol {};
```

Además de una mónada por primitiva en `core/action/monads/`:

| Archivo | Mónada | Qué hace |
|---|---|---|
| `monads/state.vr` | `State<S, A>` | pasa el estado de tipo `S` de un cálculo al siguiente y produce un valor de tipo `A` |
| `monads/writer.vr` | `WriterM<W>` | acumula un registro a lo largo de cadenas de actuaciones |
| `monads/reader.vr` | `ReaderM<R>` | propaga un entorno a través de actuaciones |
| `monads/nondeterm.vr` | `Nondeterm<A>` | enumera alternativas finitas en orden |
| `monads/io.vr` | `IoM` | efecto de E/S en tiempo de ejecución |
| `monads/either.vr` | `EitherM<E>` | mónada de manejo de fallos |

`state_run` devuelve el valor calculado seguido del estado final. En este ejemplo, `state_modify` incrementa la entrada y `state_bind` pasa el estado actualizado a `state_get`. Llamar a `value_and_state(18)` devuelve `(20, 20)`.

```verum
mount core.action.monads.state.{State, state_bind, state_get, state_modify, state_run};

fn add_two(value: Int) -> Int { value + 2 }

fn read_updated(_unit: ()) -> State<Int, Int> { state_get<Int>() }

fn value_and_state(initial: Int) -> (Int, Int) {
    let update: State<Int, ()> = state_modify(add_two);
    state_run(state_bind(update, read_updated), initial)
}
```

`state_get` duplica el valor entrante mediante su implementación de `Clone`. Un clon puede contener una referencia compartida ya almacenada en ese valor. Devolver una referencia a un campo en línea del estado sobreviviría a la invocación y se rechaza. Si se pasa el mismo cálculo local a `state_run` dos veces, la segunda llamada puede informar de una posible escritura. Para un cálculo copiable, vincule su segunda copia antes de la primera llamada.

`nondeterm_map(m, f)` llama a `f` una vez por candidato y preserva su orden.
`nondeterm_bind(m, f)` concatena las alternativas devueltas por cada llamada en
el mismo orden. Las alternativas vacías no aportan valores. Ambas funciones infieren
el tipo invocable a partir de una función nombrada o un cierre. Una referencia devuelta
desde una entrada o una captura debe vivir más que el resultado que la almacena.

`nondeterm_strength` y `prob_strength` toman prestada su entrada compartida y llaman
a su implementación de `Clone` para cada alternativa. Las alternativas conservan
su orden y cada probabilidad mantiene su peso. Si un clon contiene una
referencia a su origen, mantenga vivo el origen mientras utiliza el resultado.
`prob_bind` multiplica cada peso exterior por el peso del resultado
interior correspondiente. `writer_bind` combina la salida anterior con la salida
del callback en ese orden.

## 4. Lúdica — estructura interactiva de pruebas {#4-ludics-interactive-proof-structure}

`core.action` incluye una capa de **lúdica** (la teoría de pruebas basada en
la interacción de Girard) que expone los *juegos* como objetos de primera clase:

```verum
public type Locus is protocol { ... };
public type Design is protocol { ... };
public type Dessein is protocol {};

// Dos loci y los sitios de correcusión que recorre una comprobación de productividad.
public type LazyDesign is {
    source_locus: Text,
    target_locus: Text,
    corec_calls:  List<CorecursiveCall>,
};
```

Tres veredictos asociados:

| Veredicto | Significado |
|---|---|
| `CutElimVerdict` | ¿termina la eliminación de cortes en este diseño? |
| `OrthogonalityVerdict` | ¿es el diseño ortogonal a su dual? |
| `AuditVerdict` | ¿respeta el diseño el invariante de auditoría? |

La capa de lúdica es utilizada por la estrategia de verificación `coherent`
([gradual-verification](../verification/gradual-verification.md))
para reconocer juegos bidireccionales α/ε.

## 5. Canonización de gauge — el testigo de counidad {#5-gauge-canonicalisation-the-counit-witness}

La canonización reemplaza cada secuencia de pasos consecutivos `EpsilonObserve`
por una única observación y preserva el orden de las demás primitivas.
Una actuación vacía se convierte en la identidad de rango cero para su
articulación original. Una actuación no vacía conserva su rango y su articulación.

`gauge_equivalent` compara los rangos de activación y las secuencias ordenadas de primitivas
de dos formas canónicas. Lea el rango con `activation_rank()`,
la longitud con `step_count()` y una primitiva individual con `step(index)`.
Los índices comienzan en cero. Un índice fuera de la secuencia devuelve `Maybe.None`.

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
public fn is_canonical(e: Enactment) -> Bool;
public fn canonical_size(e: Enactment) -> Int;
public fn canonicalise_idempotent(e: Enactment) -> Bool;
```

La puerta de auditoría `verum audit --round-trip` recorre el viaje de ida y vuelta
α ⊣ ε de cada teorema e informa la pertenencia a la clase de equivalencia
canónica de gauge.

## 6. ConsistencyReport + CoherenceMonitor {#6-consistencyreport-coherencemonitor}

Otros dos tipos de datos exponen la superficie de *auditoría* del lado DC:

```verum
// Ambos tienen como alcance UNA sola epsilon, y ambos cuentan en lugar de recopilar.
public type ConsistencyReport is {
    epsilon:          Text,
    declared_count:   Int,
    consistent_count: Int,
    divergent_count:  Int,
};

public type CoherenceMonitor is {
    epsilon:        Primitive,
    representative: Maybe<Enactment>,   // la primera actuación consistente
    consistent:     Int,
    divergent:      Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>)
    -> ConsistencyReport;
public fn monitor_new(epsilon: Primitive) -> CoherenceMonitor;
```

Ninguno de los dos tipos agrega datos entre primitivas: un informe corresponde a una sola
ε, nombrada en su propio campo `epsilon`, y los conteos son `Int` en lugar
de listas de recuentos por primitiva o por marco. No existe ninguna lista
`gauge_violations`: una divergencia incrementa `divergent_count`,
y la actuación conservada es `representative`, la primera actuación consistente
con respecto a la cual se juzgaron las demás.

## 7. Referencias cruzadas {#7-cross-references}

- [Verificación → actic-dual](../verification/actic-dual.md) —
  el teorema de dualidad.
- [Verificación → gradual-verification](../verification/gradual-verification.md)
  — las estrategias `coherent_static` / `coherent_runtime` / `coherent`
  que consumen `core.action`.
- [Herramientas → CLI](../tooling/cli.md#audit-subcommands) — las
  puertas de auditoría `--epsilon` y `--coherent`.
- [Verificación → coherence](../verification/coherence.md) — la
  capa de coherencia operativa.
- [Stdlib → math](./math.md) — el compañero del lado AC (los
  *objetos* a los que apuntan las actuaciones).
