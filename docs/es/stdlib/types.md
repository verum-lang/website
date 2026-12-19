---
title: core.types — primitivas avanzadas del sistema de tipos
description: Clases polimórficas (kinds), teoría cuantitativa de tipos (QTT) y teoría de tipos de dos niveles (2LTT) — el vocabulario de nivel de investigación sobre el que se construyen la capa de verificación y las bibliotecas de clases superiores.
status: regression-only
locale: "es"
canonicalId: "stdlib/types"
canonicalSha256: "24f98905f7122aca"
slug: "/es/docs/stdlib/types"
---

# `core.types` — primitivas avanzadas del sistema de tipos {#core-types-advanced-type-system-primitives}

Este módulo es la superficie orientada al usuario de la maquinaria de investigación
del compilador. Expone tres vocabularios ortogonales:

| Submódulo | Teoría | Cita principal |
|-----------|--------|----------------|
| `core.types.poly_kinds` | Clases polimórficas (*poly kinds*) + unificación de clases | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Teoría cuantitativa de tipos (consciente de recursos) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Teoría de tipos de dos niveles (separación de fases) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

La mayor parte del código de aplicación nunca toca estos módulos — son el
vocabulario que hablan las extensiones de verificación formal, las bibliotecas
conscientes de recursos y los autores de macros de evaluación por etapas. Todo lo demás
permanece una capa más arriba en `core.base.*`, donde `Maybe`, `Result`, `List`,
`Iterator`, `Heap` y `Shared` ya ofrecen la superficie ergonómica.

## Relación con el compilador {#relationship-to-the-compiler}

`core.types.*` ES la definición autoritativa de estos vocabularios;
el crate del compilador `verum_types` consume las declaraciones de la biblioteca estándar.
No existe ninguna lista paralela codificada de forma rígida de clases / etiquetas de uso / capas
en `verum_types` — extender aquí los tipos de la biblioteca estándar extiende
directamente el razonamiento del compilador.

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (inferencia de clases   │
│                          │      │   al comprobar tipos)    │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, add,         │─────▶│  ::qtt_usage             │
│   UsageCount, violation) │      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (separación de etapas)  │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — clases polimórficas {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner a nivel de clases (*kinds*): variables de clase, tres constructores
de clase (`Type`, `Constraint`, `→`) y unificación de clases con comprobación
de ocurrencia (*occurs-check*). El comprobador de tipos lo consume al inferir las clases
de los constructores de tipos declarados por el usuario (tipos genéricos, protocolos y
parámetros de clase superior).

### Superficie {#surface}

```verum
public type Kind is
    | KType                                                    // *
    | KConstraint                                              // la flecha de clase de tipos
    | KArrow { domain: Heap<Kind>, codomain: Heap<Kind> }      // K₁ → K₂
    | KVar { name: Text };                                     // κ, cuantificable

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;
```

### Unificación {#unification}

El unificador completo de primer orden al estilo Robinson forma parte de este módulo.
Devuelve un `KindUnifyResult` discriminado como `KindOk { bindings:
List<KindBinding> }` (la sustitución más general que hace
`a ≡ b`) o `KindError { reason: Text }` (desajuste estructural /
fallo de comprobación de ocurrencia).

```verum
public fn kind_unify(a: Kind, b: Kind) -> KindUnifyResult;
public fn kind_apply(bindings: List<KindBinding>, k: Kind) -> Kind;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

La comprobación de ocurrencia descarta ciclos como `α ~ * → α` que de otro
modo se expandirían a una clase infinita. `kind_apply` recorre una clase
sustituyendo cada `KVar` cuyo nombre tenga un enlace — es idempotente
una vez que la sustitución está en forma normal.

```verum
mount core.types.poly_kinds.{k_type, k_arrow, k_var, kind_unify};
```

| | |
|---|---|
| `// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *` |  |
| `let lhs = k_arrow(k_var("α"), k_type())` |  |
| `let rhs = k_arrow(k_type(), k_var("β"))` |  |
| `match kind_unify(lhs, rhs) {` |  |
| `KindUnifyResult.KindOk { bindings } => /* α ↦ *, β ↦ * */ ,` |  |
| `KindUnifyResult.KindError { reason } => panic(reason),` |  |
| `}` |  |

### Auxiliares de conveniencia {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> KindUnifyResult;
public fn free_vars(k: Kind) -> List<Text>;
```

- `is_concrete` — cada hoja es `KType` / `KConstraint`; sin `KVar`
  en ninguna parte. Forma de producción tras completarse la inferencia.
- `kind_arity` — recuento de niveles `KArrow` en la espina derecha.
  `Type` tiene aridad 0; `Type → Type → Type` tiene aridad 2.
- `apply_args` — unifica en cadena una lista de clases de argumento a lo largo de la
  espina, devolviendo la clase resultante bajo la sustitución
  unificadora. Falla por sobreaplicación o por cualquier desajuste
  por pares.
- `free_vars` — recopila cada nombre de `KVar` (con duplicados;
  quienes necesiten un conjunto recorren la lista una vez).

### Consumidores típicos {#typical-consumers}

- **Protocolos de clase superior**: `protocol Functor { type F<_>; … }` —
  el parámetro de tipo `F<_>` se infiere con clase `* → *`.
- **Coherencia de clases de tipos** sobre constructores de tipos: p. ej., `Monad<M<_>>
  extends Applicative<M<_>>` requiere tanto a `M` con clase `* → *`.
- **Contenedores heterogéneos**: `HList` / `HMap` codifican su lista
  de clases de elementos a nivel de clase y unifican las clases por elemento frente a
  `* → *` cuando el contenedor mapea sobre sus elementos.

## `core.types.qtt` — teoría cuantitativa de tipos {#core-types-qtt-quantitative-type-theory}

Cada enlace lleva una *cantidad* — un elemento del semianillo
`{0, 1, ω}` (borrado / lineal / sin restricciones). El sistema de tipos
exige estos recuentos en tiempo de compilación, evitando *fugas de recursos*
(enlace lineal usado cero veces) y *violaciones de aliasing* (enlace
lineal usado dos veces).

### Superficie {#surface-1}

```verum
public type Quantity is
    | Zero                            // borrado (solo en tiempo de compilación)
    | One                             // exactamente una vez en tiempo de ejecución
    | Many                            // reutilización sin restricciones
    | AtMost { n: Int{>= 0} };        // afín (como máximo n usos)

public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Composición secuencial (suma de usos a lo largo de la secuenciación con `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Composición multiplicativa (escalado bajo ligadores λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Ordenamiento de subcantidades: Zero ≤ One ≤ AtMost(n) ≤ Many.
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

El álgebra:

| Operación | Identidad | Absorbente | Nota |
|-----------|-----------|------------|------|
| `add_quantity` | `Zero` | `Many` | flujo secuencial de `let` |
| `mul_quantity` | `One`  | `Zero`/`Many` | escalado bajo λ |
| `is_sub`       | reflexiva, antisimétrica, transitiva | — | dirige la coerción de cantidades |

`add_quantity` es la operación de composición secuencial: cuando un
enlace fluye a través de ambas ramas de una secuencia, el uso observado
se suma. `mul_quantity` es a lo que recurres al escalar
bajo un ligador — si un parámetro se usa `outer` veces en el
cuerpo de la función y la entidad ligada se anotó con `inner`, el
uso efectivo de esa entidad por punto de llamada es `outer × inner`.

La implementación es total y la escala `AtMost` conserva recuentos
exactos en lugar de colapsar prematuramente a `Many`, lo que
preserva una retroalimentación útil de refinamiento.

### Seguimiento de uso {#usage-tracking}

```verum
public type UsageCount is { runtime: Int{>= 0} };
public type TrackedBinding is { name: Text, declared: Quantity };

// Observa la capitalización — OverUse / UnderUse — y que solo OverUse
// transporta el recuento observado: un subuso es «menos de lo declarado»,
// y la declaración lo dice todo.
public type QttViolation is
    | OverUse  { binding: Text, observed: Int, declared: Quantity }
    | UnderUse { binding: Text, declared: Quantity }
    | ErasedUsedAtRuntime { binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;
```

`check_binding` es la consulta atómica por enlace que el compilador ejecuta sobre
cada cuerpo de función. Primero normaliza la cantidad declarada y luego:

| declarado | observado | veredicto |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — un enlace borrado llegó a tiempo de ejecución |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | cualquiera | `None` |

Por lo tanto, `One` con `observed != 1` constituye dos violaciones DISTINTAS, no
una: cero usos es subuso y dos es sobreuso, y solo la rama de sobreuso
transporta el recuento — un subuso no tiene nada que informar más allá de la
declaración.

### Consumidores típicos {#typical-consumers-1}

- **Descriptores de archivos, sockets, canales** — los enlaces lineales impiden
  el uso tras cierre, el doble cierre y la fuga sin cierre.
- **Futuros de un solo disparo** (`oneshot.Sender`) — la operación `send`
  consume el emisor con cantidad `One`.
- **Tokens de capacidad** — secretos, autorización de ámbito de sesión,
  nonces criptográficos; la cantidad `Zero` hace que el token sea borrable
  tras la verificación.

Consulta [`language/linearity`](/es/docs/language/linearity) para ver la sintaxis
superficial que se apoya en QTT (el modificador `affine` y la restricción de protocolo
`linear`).

## `core.types.two_level` — separación de fases 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky y el grupo de Annenkov–Capriotti–Kraus–Sattler estratifican
los universos en dos capas:

- **Fibrant** — soporta HoTT / teoría de tipos cúbica; UIP *no*
  se cumple; los caminos son objetos de primera clase.
- **Strict** — satisface el principio de unicidad de pruebas de identidad (UIP);
  la igualdad es decidible; sin computación de caminos.

La superficie de la biblioteca estándar permite al compilador decidir en qué capa
vive cada universo y aplica la regla de coerción unidireccional.

### Superficie {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cúbica — UIP no se cumple
    | Strict;                         // UIP se cumple — igualdad decidible

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;   // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;         // contagio de estrictez

public type StratifiedUniverse is {
    layer: Layer,
    level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { universe: StratifiedUniverse }
    | LevelMismatch { from_level: Int, to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

### Los dos invariantes {#the-two-invariants}

1. **Flujo de capas** — `Fibrant ≼ Strict`. Un universo fibrante coacciona
   *hacia* un universo estricto del mismo nivel, pero no al revés.
   `universe_coerces_to` exige esto mediante un requisito de igualdad de
   nivel (las capas viven en una secuencia separada por grados; no hay
   cambio de nivel en la frontera entre capas).

2. **Contagio de estrictez** — si cualquier componente de un tipo suma/producto/Σ
   lleva la capa Strict, el conjunto lleva Strict. `layer_mix`
   es conmutativa y calcula el supremo en el retículo
   `Strict > Fibrant`.

### Compuerta de solidez {#soundness-gate}

`check_layer_flow(actual, expected)` devuelve `LayerVerdict.LayerOk`
solo cuando el universo real puede aparecer legalmente donde se requiere
`expected`. Los dos modos de fallo afloran por separado para que el
diagnóstico del compilador pueda distinguir «nivel de universo incorrecto» de
«se intentó usar un tipo estricto donde se requería uno fibrante».

### Consumidores típicos {#typical-consumers-2}

- **Tipos de refinamiento** — los predicados de refinamiento se evalúan en la
  capa Strict (su aritmética de índices debe terminar y respetar
  UIP). `core.types.two_level` es la forma en que el compilador mantiene
  los índices normalizados por refinamiento fuera de la capa polimórfica de caminos.
- **Biblioteca estándar de HoTT cúbica** (`core.math.hott.*`) — los tipos de caminos,
  `transport`, `hcomp` y `Glue` viven íntegramente en Fibrant; las pruebas
  importadas de bibliotecas de igualdad decidible (p. ej., lemas de conjuntos
  finitos) son estrictas y se coaccionan hacia dentro mediante `universe_coerces_to`.
- **Fases de metaprogramación** — las expresiones `@meta` por etapas viven en
  Strict (la reducción en tiempo de compilación respeta UIP); el universo en tiempo de ejecución
  que aloja el código expandido es Fibrant.

## Cómo interactúan estos tres {#how-these-three-interact}

Los tres vocabularios son deliberadamente ortogonales:

| | Kind (Clase) | Quantity (Cantidad) | Layer (Capa) |
|-|--------------|---------------------|--------------|
| Qué parametriza | Constructores de tipos | Enlaces | Universos |
| Ejemplos | `*`, `* → *`, `Constraint` | `0`, `1`, `ω`, `AtMost n` | `Fibrant`, `Strict` |
| Se comprueba en | Inferencia de tipos | Recorrido de uso | Comprobación de flujo de universos |

Un enlace puede llevar simultáneamente las tres anotaciones. Por
ejemplo, un descriptor de archivo lineal usado en una función con tipos de refinamiento
dentro de un universo fibrante tiene:

- Clase `*` (el tipo es un tipo ordinario a nivel de valor).
- Cantidad `One` (el descriptor se usa exactamente una vez: escribir y luego cerrar).
- Capa `Fibrant` (el universo de la función envolvente participa en
  la estructura homotópica del módulo).

Las tres comprobaciones son independientes y conmutan: el compilador ejecuta
primero la inferencia de clases (determina siquiera si los tipos están
bien formados), luego el análisis de uso QTT y después el flujo de capas. Un error en
cualquiera de las fases se informa como un diagnóstico independiente.

## Cuándo recurrir aquí {#when-to-reach-here}

Casi nunca desde código de aplicación. Las bibliotecas que necesitan:

- **Despacho de clases de tipos sobre clases distintas de `Type`** — p. ej., un
  `Traversable` genérico abstraído sobre la clase del contenedor.
- **Seguimiento de recursos lineales más allá de tipos `affine`** — p. ej., un
  protocolo con tipos de sesión donde deba enviarse exactamente un mensaje por estado.
- **Computación por etapas** donde los valores en tiempo de compilación tienen tipos
  distintos de los valores en tiempo de ejecución — p. ej., una expresión regular compilada cuya
  forma compilada vive en Strict y cuyo emparejador vive en Fibrant.

…importan estos módulos. Todo lo demás permanece una capa más arriba en
`core.base.*`.

## Véase también {#see-also}

- [`language/dependent-types`](/es/docs/language/dependent-types) — cómo
  se componen Σ, Π y los tipos de caminos con estas primitivas.
- [`language/linearity`](/es/docs/language/linearity) — la sintaxis
  superficial que consume `core.types.qtt`.
- [`verification/cubical-hott`](/es/docs/verification/cubical-hott) —
  el DSL de pruebas en la capa fibrante.
- [`language/meta/overview`](/es/docs/language/meta/overview) —
  metaprogramación por etapas / de dos niveles.