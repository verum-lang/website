---
sidebar_position: 46
title: core.types — primitivas avanzadas del sistema de tipos
description: Clases polimórficas (kinds), teoría cuantitativa de tipos (QTT) y teoría de tipos de dos niveles (2LTT) — el vocabulario de nivel de investigación sobre el que se construyen la capa de verificación y las bibliotecas de clases superiores.
status: partial
status_detail: "core-tests/types/poly_kinds está completo bajo el intérprete; core-tests/types/qtt y core-tests/types/two_level cuentan con cobertura parcial en el intérprete sobre las superficies de datos QTT y 2LTT; la paridad AOT nativa se rastrea por separado."
locale: "es"
canonicalId: "stdlib/types"
canonicalSha256: "b463d3c505de41b8"
slug: "/es/docs/stdlib/types"
---

# `core.types` — primitivas avanzadas del sistema de tipos {#core-types-advanced-type-system-primitives}

Este módulo es la superficie orientada al usuario de la maquinaria avanzada del
sistema de tipos del compilador. Expone tres vocabularios ortogonales:

| Submódulo | Teoría | Cita principal |
|-----------|--------|----------------|
| `core.types.poly_kinds` | Clases polimórficas (*poly kinds*) + unificación de clases | Weirich, Hsu, Eisenberg. *System FC with Explicit Kind Equality*. ICFP 2013. |
| `core.types.qtt` | Teoría cuantitativa de tipos (consciente de recursos) | Atkey. *Syntax and Semantics of Quantitative Type Theory*. LICS 2018. |
| `core.types.two_level` | Teoría de tipos de dos niveles (separación de fases) | Annenkov, Capriotti, Kraus, Sattler. *Two-Level Type Theory and Applications*. MSCS 2023. |

`core.types` también reexporta los tipos y funciones principales seleccionados de
los tres submódulos en el nivel superior (por lo que `mount core.types.{Kind,
Quantity, Layer};` funciona directamente), junto con alias primitivos breves
inyectados por el compilador (`U8`, `I32`, `F64`, …).

La mayor parte del código de aplicación nunca toca estos módulos — son el
vocabulario que hablan las extensiones de verificación formal, las bibliotecas
conscientes de recursos y los autores de macros de evaluación por etapas. Todo lo demás
permanece una capa más arriba en `core.base.*`, donde `Maybe`, `Result`, `List`,
`Iterator`, `Heap` y `Shared` ya ofrecen la superficie ergonómica.

## Cómo elegir un submódulo de teoría de tipos {#choosing-a-type-theory-submodule}

| Necesidad | Usar | Superficie principal |
| --- | --- | --- |
| Inferencia de protocolos de clase superior y unificación de clases (`*`, `* → *`, `Constraint`) | `core.types.poly_kinds` | `Kind`, `KindSubst`, `kind_unify`, `apply_args`, `free_vars` |
| Multiplicidad de recursos en tiempo de compilación, fugas lineales y comprobaciones de aliasing | `core.types.qtt` | `Quantity`, `UsageMap`, `merge_sequential`, `check_binding`, `check_usage` |
| Separación de fases entre tipos fibrantes cúbicos/HoTT y etapas estrictas UIP / `@meta` | `core.types.two_level` | `Layer`, `StratifiedUniverse`, `layer_mix`, `universe_coerces_to`, `check_layer_flow` |
| Estructuras de datos cotidianas de aplicación y propiedad | [`core.base`](/es/docs/stdlib/base) | `Maybe`, `Result`, `Heap`, `Shared`, `Iterator` |
| Certificados de prueba verificados por el núcleo y construcciones de HoTT cúbica | [`core.proof`](/es/docs/stdlib/proof), [`core.math`](/es/docs/stdlib/math) | `ProofCertificate`, `core.math.hott`, `core.math.cubical` |

## Inicio rápido {#quick-start}

Compruebe las reglas de multiplicidad de recursos directamente usando `core.types.qtt`:

```verum
mount core.types.qtt.{
    Quantity, allows, add_quantity, usage_empty, record_use, usage_of, check_binding,
};

fn main() {
    assert(allows(Quantity.One, 1));
    assert(!allows(Quantity.One, 2));
    assert(allows(add_quantity(Quantity.One, Quantity.One), 2));

    let mut usage = usage_empty();
    record_use(&mut usage, "token");
    assert_eq(usage_of(&usage, "token"), 1);
    assert(check_binding("token", Quantity.One, 1) is Maybe.None);
    assert(check_binding("token", Quantity.One, 2) is Maybe.Some(_));
}
```

## Relación con el compilador {#relationship-to-the-compiler}

Cada submódulo en `core.types.*` es el **espejo a nivel de código fuente** del
módulo correspondiente del compilador en `verum_types`, mantenido en paralelo a
nivel de API para que las herramientas en espacio de usuario (bibliotecas de
macros, DSL tipados, andamiaje de pruebas) puedan razonar con exactamente las
mismas álgebras que exige el compilador:

```text
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.poly_kinds   │      │  verum_types             │
│  (Kind ADT, unifier)     │─────▶│  ::poly_kinds            │
│                          │      │  (inferencia de clases   │
│                          │      │   al comprobar tipos)    │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.qtt          │      │  verum_types             │
│  (Quantity, UsageMap,    │─────▶│  ::qtt_usage             │
│   check_usage, violation)│      │  ::qtt_walker            │
└──────────────────────────┘      └──────────────────────────┘
┌──────────────────────────┐      ┌──────────────────────────┐
│  core.types.two_level    │      │  verum_types             │
│  (Layer, Stratified      │─────▶│  ::two_level             │
│   Universe, flow rules)  │      │  (separación de etapas)  │
└──────────────────────────┘      └──────────────────────────┘
```

## `core.types.poly_kinds` — clases polimórficas {#core-types-polykinds-polymorphic-kinds}

Hindley-Milner a nivel de clases (*kinds*): variables de clase, tres constructores
de clase (`Type`, `Constraint`, `→`) y unificación de clases de primer orden de
Robinson con comprobación de ocurrencia (*occurs-check*). Es el espejo de
`verum_types::poly_kinds`, que infiere clases para tipos genéricos declarados por
el usuario, protocolos y parámetros de clase superior.

### Superficie {#surface}

```verum
public type affine Kind is
    | KType                                                                   // *
    | KConstraint                                                             // la clase de restricción de protocolo
    | KArrow { public domain: Shared<Kind>, public codomain: Shared<Kind> }   // K₁ → K₂
    | KVar { public name: Text };                                             // κ, cuantificable

public type KindError is
    | Mismatch        { public lhs: Kind, public rhs: Kind }
    | OccursCheck     { public var: Text, public in_kind: Kind }
    | OverApplication { public kind: Kind, public arg: Kind };

public type KindSubst is { public entries: Map<Text, Kind> };

public type KindApplication is {
    public result: Kind,
    public bindings: KindSubst,
};

public fn k_type() -> Kind;
public fn k_constraint() -> Kind;
public fn k_arrow(a: Kind, b: Kind) -> Kind;
public fn k_var(name: Text) -> Kind;

public fn subst_empty() -> KindSubst;
public fn subst_single(name: Text, kind: Kind) -> KindSubst;
public fn subst_lookup(s: &KindSubst, var_name: Text) -> Maybe<Kind>;
public fn subst_size(s: &KindSubst) -> Int;
```

`Kind` implementa `Clone`, `PartialEq`, `Eq`, `Display` y `Debug`.
`KindError` implementa `PartialEq`, `Eq`, `Display` y `Debug`.

### Unificación {#unification}

El unificador completo de primer orden al estilo Robinson forma parte de este módulo
y devuelve `Result<KindSubst, KindError>` — `Result.Ok(subst)` con la sustitución
más general que hace `a ≡ b`, o un `KindError` estructurado (`Mismatch` u
`OccursCheck`):

```verum
public fn kind_unify(a: Kind, b: Kind) -> Result<KindSubst, KindError>;
public fn kind_apply(s: &KindSubst, k: Kind) -> Kind;
public fn kind_compose(s1: &KindSubst, s2: &KindSubst) -> KindSubst;
public fn kind_occurs(k: Kind, var_name: Text) -> Bool;
```

La comprobación de ocurrencia descarta ciclos como `α ~ * → α` que de otro
modo se expandirían a una clase infinita. `kind_apply` recorre una clase
sustituyendo cada `KVar` presente en `s` (idempotente una vez que la sustitución
está en forma normal), y `kind_compose(s1, s2)` calcula `s2 ∘ s1` (aplica `s1` y
luego `s2`).

```verum
mount core.types.poly_kinds.{
    k_type, k_arrow, k_var, kind_unify, subst_lookup,
};

// (α → *) ~ (* → β) ⇒ α ↦ *, β ↦ *
let lhs = k_arrow(k_var("α"), k_type());
let rhs = k_arrow(k_type(), k_var("β"));
match kind_unify(lhs, rhs) {
    Result.Ok(subst) => {
        let alpha = subst_lookup(&subst, "α");
        let beta = subst_lookup(&subst, "β");
        assert(alpha.is_some() && beta.is_some());
    },
    Result.Err(err) => panic(f"{err}"),
}
```

### Auxiliares de conveniencia {#convenience-helpers}

```verum
public fn is_concrete(k: Kind) -> Bool;
public fn kind_arity(k: Kind) -> Int;
public fn apply_args(k: Kind, args: List<Kind>) -> Result<KindApplication, KindError>;
public fn free_vars(k: Kind) -> Set<Text>;
```

- `is_concrete` — cada hoja es `KType` / `KConstraint`; sin `KVar`
  en ninguna parte. Forma de producción tras completarse la inferencia.
- `kind_arity` — recuento de niveles `KArrow` en la espina derecha.
  `Type` tiene aridad 0; `Type → Type → Type` tiene aridad 2.
- `apply_args` — unifica en cadena una lista de clases de argumento a lo largo de
  la espina de flechas, devolviendo `Result.Ok(KindApplication { result, bindings })`
  o `Result.Err(KindError.OverApplication { .. })` / un error de unificación.
- `free_vars` — recopila el `Set<Text>` sin duplicados de cada nombre de `KVar`
  libre en `k`.

### Consumidores típicos {#typical-consumers}

- **Protocolos de clase superior**: `type Functor is protocol { type F<_>; … };`
  — el parámetro de tipo `F<_>` se infiere con clase `* → *`.
- **Jerarquías de protocolos** sobre constructores de tipos: p. ej., `Monad<M<_>>`
  que extiende `Applicative<M<_>>` requiere a ambos `M` con clase `* → *`.
- **Contenedores heterogéneos**: `HList` / `HMap` codifican su lista
  de clases de elementos a nivel de clase y unifican las clases por elemento frente a
  `* → *` cuando el contenedor mapea sobre sus elementos.

## `core.types.qtt` — teoría cuantitativa de tipos {#core-types-qtt-quantitative-type-theory}

Cada enlace lleva una *cantidad* — un elemento del semianillo de recursos
`{0, 1, ω}` extendido con recuentos afines acotados `AtMost { n }`
(borrado / lineal / sin restricciones / como máximo `n`). El sistema de tipos
exige estos recuentos en tiempo de compilación, evitando *fugas de recursos*
(enlace lineal usado cero veces) y *violaciones de aliasing* (enlace
lineal usado dos veces).

### Superficie {#surface-1}

```verum
public type Quantity is
    | Zero                            // borrado (solo en tiempo de compilación)
    | One                             // exactamente una vez en tiempo de ejecución
    | Many                            // reutilización sin restricciones
    | AtMost { public n: Int{>= 0} }; // afín (como máximo n usos)

public const QTT_SATURATION: Int = 1 << 30;

public fn normalize_quantity(q: Quantity) -> Quantity;
public fn allows(q: Quantity, uses: Int{>= 0}) -> Bool;

// Composición secuencial (suma de usos a lo largo de la secuenciación con `let`).
public fn add_quantity(a: Quantity, b: Quantity) -> Quantity;

// Composición multiplicativa (escalado bajo ligadores λ).
public fn mul_quantity(a: Quantity, b: Quantity) -> Quantity;

// Ordenamiento de subcantidades: Zero ≤ One ≤ AtMost(n) ≤ Many (para n >= 1).
public fn is_sub(a: Quantity, b: Quantity) -> Bool;
public fn quantity_eq(a: Quantity, b: Quantity) -> Bool;
public fn top_quantity() -> Quantity;        // Many
public fn bottom_quantity() -> Quantity;     // Zero
```

El álgebra:

| Operación | Identidad | Absorbente | Nota |
|-----------|-----------|------------|------|
| `add_quantity` | `Zero` | `Many` | flujo secuencial de `let` (satura en `QTT_SATURATION`) |
| `mul_quantity` | `One` | `Zero` / `Many` | escalado bajo λ (`Many × Zero == Zero`) |
| `is_sub` | reflexiva, antisimétrica, transitiva | — | dirige la coerción de cantidades |

`normalize_quantity` colapsa `AtMost { n: 0 }` a `Zero` y `AtMost { n: m }` para
`m > QTT_SATURATION` a `Many`, manteniendo `AtMost { n: 1 }` distinto de `One`
(ya que `AtMost { n: 1 }` permite cero usos mientras que `One` exige exactamente
uno).

`add_quantity` es la composición secuencial: cuando un enlace fluye a través de
dos pasos secuenciales, el uso observado se suma. `mul_quantity` escala bajo un
ligador: si un parámetro se usa `outer` veces en un cuerpo y el valor ligado
lleva la cantidad `inner`, su uso efectivo por punto de llamada es `outer × inner`.
Ambas operaciones saturan a `Many` en `QTT_SATURATION` (`1 << 30`) para que el
refinamiento `Int{>= 0}` en `AtMost.n` nunca desborde.

### Seguimiento de uso {#usage-tracking}

```verum
public type UsageCount is { public runtime: Int{>= 0} };
public type TrackedBinding is { public name: Text, public declared: Quantity };
public type UsageMap is { public counts: Map<Text, Int> };

public fn usage_empty() -> UsageMap;
public fn record_use(usage: &mut UsageMap, name: Text);
public fn usage_of(usage: &UsageMap, name: Text) -> Int;
public fn merge_sequential(a: &UsageMap, b: &UsageMap) -> UsageMap;
public fn merge_branches_max(a: &UsageMap, b: &UsageMap) -> UsageMap;

public type QttViolation is
    | OverUse  { public binding: Text, public observed: Int, public declared: Quantity }
    | UnderUse { public binding: Text, public declared: Quantity }
    | ErasedUsedAtRuntime { public binding: Text };

public fn check_binding(
    name: Text,
    declared: Quantity,
    observed: Int{>= 0},
) -> Maybe<QttViolation>;

public fn check_usage(
    bindings: List<TrackedBinding>,
    usage: &UsageMap,
) -> List<QttViolation>;
```

`Quantity`, `UsageCount`, `TrackedBinding` y `QttViolation` implementan
`PartialEq`, `Eq`, `Clone`, `Display` y `Debug` (`UsageCount` también implementa
`Copy`). `UsageMap` omite intencionadamente `Eq` y `Display` porque la iteración
sobre entradas de un mapa no tiene orden canónico: inspeccione los recuentos a
través de `usage_of`.

- `merge_sequential` suma los recuentos de uso punto a punto a lo largo de
  sentencias secuenciales (`stmt1; stmt2`).
- `merge_branches_max` toma el máximo punto a punto entre ramas alternativas de
  flujo de control (`if`/`else`, ramas `match`).
- `check_binding` comprueba un enlace frente a un recuento observado;
  `check_usage` comprueba la `List<TrackedBinding>` de un ámbito completo frente
  a un `UsageMap`, devolviendo todas las violaciones en orden de declaración.

`check_binding` normaliza primero la cantidad declarada y luego aplica:

| declarado | observado | veredicto |
|---|---|---|
| `Zero` | `> 0` | `ErasedUsedAtRuntime` — un enlace borrado llegó a tiempo de ejecución |
| `One` | `0` | `UnderUse` |
| `One` | `> 1` | `OverUse` |
| `AtMost { n }` | `> n` | `OverUse` |
| `Many` | cualquiera | `None` |

`One` con `observed != 1` produce dos violaciones distintas: cero usos produce
`UnderUse` y dos o más producen `OverUse` (con el recuento observado).

### Consumidores típicos {#typical-consumers-1}

- **Descriptores de archivos, sockets, canales** — los enlaces lineales impiden
  el uso tras cierre, el doble cierre y la fuga sin cierre.
- **Canales de un solo disparo** (`oneshot.Sender`) — la operación `send`
  consume el emisor con cantidad `One`.
- **Tokens de capacidad** — secretos, autorización de ámbito de sesión,
  nonces criptográficos; la cantidad `Zero` hace que los tokens exclusivos de
  prueba sean borrables tras la verificación.

Consulta [`language/linearity`](/es/docs/language/linearity) para ver la sintaxis
superficial que se apoya en QTT (los modificadores de tipo `affine` y `linear`).

## `core.types.two_level` — separación de fases 2LTT {#core-types-twolevel-2ltt-phase-separation}

Voevodsky y el grupo de Annenkov–Capriotti–Kraus–Sattler estratifican
los universos en dos capas:

- **Fibrant** — soporta HoTT / teoría de tipos cúbica; UIP *no*
  se cumple; los caminos son objetos de primera clase.
- **Strict** — satisface el principio de unicidad de pruebas de identidad (UIP);
  la igualdad es decidible; sin computación de caminos.

La superficie de la biblioteca estándar es espejo de `verum_types::two_level`
para que las herramientas puedan modelar capas de universos y hacer cumplir la
regla de coerción unidireccional.

### Superficie {#surface-2}

```verum
public type Layer is
    | Fibrant                         // HoTT / cúbica — UIP no se cumple
    | Strict;                         // UIP se cumple — igualdad decidible

public fn layer_flows_to(lo: Layer, hi: Layer) -> Bool;    // Fib ≼ Strict
public fn layer_mix(a: Layer, b: Layer) -> Layer;          // contagio de estrictez
public fn layer_mix_all(layers: List<Layer>) -> Layer;     // plegado con identidad Fibrant

public type StratifiedUniverse is {
    public layer: Layer,
    public level: Int{>= 0},
};

public fn stratified_fibrant(level: Int{>= 0}) -> StratifiedUniverse;
public fn stratified_strict(level: Int{>= 0}) -> StratifiedUniverse;

public fn universe_coerces_to(from: StratifiedUniverse,
                              to:   StratifiedUniverse) -> Bool;

public type LayerVerdict is
    | LayerOk
    | StrictInFibrant { public universe: StratifiedUniverse }
    | LevelMismatch { public from_level: Int, public to_level: Int };

public fn check_layer_flow(actual: StratifiedUniverse,
                           expected: StratifiedUniverse) -> LayerVerdict;
```

`Layer`, `StratifiedUniverse` y `LayerVerdict` implementan `PartialEq`, `Eq`,
`Clone`, `Display` y `Debug`. `Layer` también implementa `Copy` y `Ord`
(`Layer.Fibrant < Layer.Strict`, coincidiendo con `layer_flows_to`).

### Los dos invariantes {#the-two-invariants}

1. **Flujo de capas** — `Fibrant ≼ Strict`. Un universo fibrante coacciona
   *hacia* un universo estricto del mismo nivel, pero no al revés.
   `universe_coerces_to` exige esto mediante un requisito de igualdad de
   nivel (no hay cambio de nivel en la frontera entre capas).
2. **Contagio de estrictez** — si cualquier componente de un tipo suma/producto/Σ
   lleva la capa `Strict`, el conjunto lleva `Strict`. `layer_mix`
   es conmutativa y calcula el supremo en el retículo
   `Strict > Fibrant`; `layer_mix_all` pliega una lista de capas con identidad
   `Layer.Fibrant`.

### Compuerta de solidez {#soundness-gate}

`check_layer_flow(actual, expected)` devuelve `LayerVerdict.LayerOk`
solo cuando el universo real puede aparecer legalmente donde se requiere
`expected`. Los dos modos de fallo afloran por separado para que el diagnóstico
distinga «nivel de universo incorrecto» (`LevelMismatch`) de «se intentó usar un
tipo estricto donde se requería uno fibrante» (`StrictInFibrant`).

### Consumidores típicos {#typical-consumers-2}

- **Tipos de refinamiento** — los predicados de refinamiento se evalúan en la
  capa `Strict` (la aritmética de índices termina y respeta UIP). Los valores
  fibrantes pueden coaccionarse hacia contextos `Strict` al mismo nivel mediante
  `universe_coerces_to`, mientras que `check_layer_flow` impide que las
  igualdades exclusivas de la capa estricta se filtren de vuelta a computaciones
  de caminos fibrantes.
- **Biblioteca estándar de HoTT cúbica** (`core.math.hott`, `core.math.cubical`)
  — los tipos de caminos, `transport`, `hcomp` y `Glue` viven en `Fibrant`;
  mezclar un tipo `Strict` en una definición fibrante se detecta como
  `StrictInFibrant`.
- **Fases de metaprogramación** — las reducciones `@meta` por etapas operan en
  `Strict` (igualdad decidible en tiempo de compilación), separadas limpiamente
  del código fibrante en tiempo de ejecución o polimórfico en caminos.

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
primero la inferencia de clases (determina si los tipos están bien formados),
luego el análisis de uso QTT y después el flujo de capas. Un error en
cualquiera de las fases se informa como un diagnóstico independiente.

## Cuándo recurrir aquí {#when-to-reach-here}

Casi nunca desde código de aplicación. Las bibliotecas que necesitan:

- **Despacho de protocolos de clase superior sobre clases distintas de `Type`** —
  p. ej., un `Traversable` genérico abstraído sobre la clase del contenedor.
- **Seguimiento de recursos lineales más allá de tipos `affine`** — p. ej., un
  protocolo con tipos de sesión donde deba enviarse exactamente un mensaje por estado.
- **Computación por etapas** donde los valores en tiempo de compilación tienen
  capas de universo distintas de los tipos fibrantes — p. ej., una expresión
  regular compilada cuya representación en tiempo de compilación vive en `Strict`
  y cuya interfaz en tiempo de ejecución está separada por el flujo de capas.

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
