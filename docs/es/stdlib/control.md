---
sidebar_position: 4
title: control
description: "Continuaciones delimitadas — álgebra de términos shift / reset."
status: partial
status_detail: "Las pruebas de conformidad del intérprete en core-tests/control/continuation cubren la construcción de CcTerm, el análisis de variables libres, la sustitución que evita captura, la reducción de paso pequeño, la normalización con presupuesto y la equivalencia alfa. La elevación general de shift a través de contextos de evaluación y la paridad AOT nativa se siguen por separado."
locale: "es"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/es/docs/stdlib/control"
---

# `core.control` — Continuaciones delimitadas {#core-control-delimited-continuations}

Álgebra de términos y reductor de paso pequeño para **continuaciones delimitadas**
mediante `shift` y `reset`.

El módulo expone el cálculo de continuaciones como una estructura de datos junto
con análisis de variables libres, sustitución que evita captura, reducción de paso
pequeño, normalización con presupuesto y equivalencia α. Las propias primitivas de
concurrencia de Verum — `async fn`, funciones generadoras (`fn*`) y la escalera de
errores `Result` — no utilizan continuaciones de primera clase; se compilan
directamente. Lo que este módulo le ofrece es una forma de **modelar**, **demostrar
propiedades de** o **traducir** código procedente de lenguajes que sí usan
shift/reset: manejadores de efectos de OCaml, `call/cc` delimitado de Scheme,
prompts delimitados de Racket, expresiones de computación de F\# y sistemas de
efectos algebraicos.

Use este módulo cuando desee:

- Estudiar operacionalmente un cálculo de continuaciones delimitadas.
- Traducir un programa con manejadores de efectos a código Verum sin un
  `shift`/`reset` en tiempo de ejecución.
- Verificar propiedades de programas de flujo de control de orden superior.

## Elegir un mecanismo de flujo de control {#choosing-a-control-flow-mechanism}

| Necesidad | Usar | Por qué |
|---|---|---|
| Errores recuperables y retorno anticipado | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Se compila directamente sin asignación de continuaciones |
| Concurrencia cooperativa y cancelación estructurada | `async fn` + `Nursery` ([`core.async`](./async.md)) | Reducción a máquina de estados integrada con el ejecutor |
| Flujos perezosos bajo demanda (*pull*) y corrutinas | Funciones generadoras (`fn*`) + `Iterator` | Reducción directa a máquina de estados sin captura en el montón |
| Modelado, demostración o traducción de cálculos `shift` / `reset` | `core.control.continuation` | AST `CcTerm` en Verum puro, sustitución que evita captura y reductor de paso pequeño con presupuesto |

## Forma del módulo {#module-shape}

| Archivo | Contenido |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, constructores inteligentes, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

`core.control.continuation` es el espejo a nivel de código fuente del núcleo de
análisis `verum_types::continuation_calculus` del compilador, e incluye tanto el
álgebra de términos como un reductor ejecutable de paso pequeño en Verum puro.

## Inicio rápido {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Reducir un β-redex dentro de reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Captura única de shift: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Términos {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // valor atómico
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — una carga útil de valor atómico. El campo `Text` es una etiqueta de forma
  libre; el cálculo es polimórfico sobre el dominio de valores.
- `Var`, `Lam`, `App` — el núcleo ordinario del cálculo lambda.
- `Reset` — un **delimitador**. Evaluar `reset M` evalúa `M` por completo,
  y cualquier `shift` dentro de `M` captura hasta este límite.
- `Shift` — **captura de continuación**. Dentro de `reset`, `shift k. M`
  captura la computación circundante como `k` (un valor de continuación)
  y evalúa `M` con `k` ligado.

`CcTerm` implementa `PartialEq`, `Eq`, `Display` y `Debug`. `PartialEq` / `Eq`
comprueban la igualdad sintáctica (`λx. x` y `λy. y` resultan distintos); utilice
`cc_alpha_eq` para la equivalencia α.

### Forma de los campos {#field-shape}

Los hijos de `Lam`, `App`, `Reset` y `Shift` se almacenan en `Heap<T>`
porque `CcTerm` es recursivo. La indirección en el montón (*heap*) proporciona
una representación con tamaño conocido para un árbol sintáctico no acotado.

## Constructores inteligentes {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // constante atómica
public fn cc_var(name: Text) -> CcTerm;                      // variable libre
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // abstracción λ
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // aplicación
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Utilice los constructores inteligentes en lugar de literales de variante sin procesar: todos los campos de las variantes de `CcTerm` son privados a nivel de módulo en `core.control.continuation`, y los constructores inteligentes gestionan el envoltorio con `Heap<T>`.

## Predicados {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Un término es un **valor** si no puede reducirse más por sí mismo. En este cálculo,
solo `Const` y `Lam` son valores. Las variables, aplicaciones, `reset` y `shift`
no son valores.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Devuelve `true` si `name` aparece libre en `t`, es decir, no ligada por un
`Lam` o `Shift` envolvente con el mismo nombre. Utilizado internamente por la
sustitución que evita captura para decidir cuándo hace falta un renombramiento α.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Sustitución que evita captura {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Sustituye `to` por cada aparición **libre** de la variable llamada `from` en `t`.
Respeta el alcance de los ligadores: omite subtérminos sombreados bajo un `Lam` o
`Shift` que vuelva a ligar `from`, y renombra por α cualquier ligador que
capturaría una variable libre de `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Reglas de reducción {#reduction-rules}

La semántica operacional de tres reglas de shift/reset:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (cuando V es un valor)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

La **reducción β** es la aplicación de función ordinaria.

**reset-value** establece que, una vez que la subcomputación delimitada alcanza un
valor, el delimitador se elimina.

**shift-capture** es la regla distintiva. `E` es el contexto de evaluación: todo lo
que está estrictamente fuera de `shift` pero dentro de `reset`. La continuación
capturada es `λx. reset E[x]`: una función que, al llamarse con `x`, vuelve a
insertar `x` en el hueco de `E` y restablece el delimitador sobre la computación
resultante para que cualquier `shift` posterior dentro de `E[x]` se ligue a *este*
`reset`, no a uno exterior. En `cc_step`, la regla de delimitador inmediato se
dispara como `reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Qué hace poderoso a `shift`/`reset` {#what-makes-shift-reset-powerful}

Una continuación capturada es un **valor de primera clase**:

- Puede **llamarse cero veces** (abortar la continuación).
- Puede **llamarse una vez** (el caso habitual: comportamiento tipo `yield`).
- Puede **llamarse muchas veces** (búsqueda no determinista, retroceso /
  *backtracking*, corrutinas).

Casi toda construcción de control de orden superior se reduce a uno de estos patrones.

## Codificación de operadores de control {#encoding-control-operators}

Los tres patrones siguientes ilustran las codificaciones estándar de shift/reset en el álgebra de términos. Tenga en cuenta que el reductor de paso pequeño de `cc_step` actualmente activa la captura de shift solo directamente bajo un `Reset` (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) con reducción β por nombre sobre `App(Lam, arg)`, en lugar de elevar `shift` a través de un contexto de evaluación circundante arbitrario `E[...]`.

### `yield` (captura de un solo uso) {#yield-one-shot-capture}

Un término que usa `shift` directamente bajo `reset` invoca a `k` una vez para reanudar con un valor cedido:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

Bajo `cc_normalise(producer, 100)`, `k` queda ligada a `λx. reset x` y el término se reduce limpiamente a `cc_const("yield-value")`.

### Manejo de excepciones (captura de cero usos) {#exception-handling-zero-shot-capture}

Un `shift` abortivo ignora la continuación capturada `k`:

```verum
// reset (shift k. "error!")   (el cuerpo ignora k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Debido a que `k` no se usa, la continuación capturada se descarta y `cc_normalise(with_exception, 100)` se reduce directamente a `cc_const("error!")`.

### Elección no determinista (captura de múltiples usos) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

La continuación `k` se invoca dos veces dentro del cuerpo de `shift`, reduciendo ambas ramas (`k "left"` y `k "right"`) en argumentos de `pair`.

## Por qué Verum distribuye esto como biblioteca y no como característica del lenguaje {#why-verum-ships-this-as-a-library-not-a-language-feature}

El diseño de Verum elige un conjunto **pequeño y especializado** de mecanismos de
control:

- `async fn` para la suspensión (se desazucara en una máquina de estados, sin
  continuaciones).
- `fn*` / `async fn*` para generadores (protocolo iterador, sin continuaciones).
- `Result<T, E>` + `?` para errores recuperables (tipos suma, sin desenrollado de pila).
- `panic` + `recover` para desenrollado (por tarea; sin captura de continuación).

Esta pila es de **costo cero**, **interoperable con C** y **verificable**.
Las continuaciones delimitadas de primera clase añadirían un costo en tiempo de
ejecución — una copia de la pila de llamadas al capturar — y una carga de verificación.
Al exponer el cálculo como un álgebra de términos pura y un reductor, Verum le
permite razonar sobre programas basados en continuaciones manteniendo predecible el
tiempo de ejecución del lenguaje.

## Motor de reducción {#reduction-engine}

Las tres reglas de reducción se distribuyen como un reductor de paso pequeño junto
con el análisis de variables libres, la sustitución y la equivalencia α:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` también implementa `PartialEq`, `Eq`, `Display` y `Debug`.

- `cc_step` dispara β en la cima de `App`, las reglas de valor y `Shift`
  inmediato dentro de `Reset`, y reduce bajo congruencias (bajo la cabeza y el
  argumento de `App`, y bajo el cuerpo de `Reset`). Un `Shift` fuera de cualquier
  `Reset` queda atascado, lo que coincide con la semántica operacional del control
  delimitado.
- La continuación capturada en la regla de shift inmediato se reifica como
  `λx. reset x` con un `x` fresco (elegido de modo que no oculte una variable
  libre dentro de `body`).
- `cc_normalise(t, gas)` ejecuta la reducción hasta alcanzar un punto fijo con un
  presupuesto estricto de pasos, devolviendo `(final, steps_used)`.
  `steps_used < gas` garantiza que se alcanzó una forma normal (alcanzar una
  forma normal en el propio paso `gas` devuelve `steps_used == gas`).
- `cc_alpha_eq` compara términos salvo renombramiento coherente de ligadores `Lam`
  / `Shift`, mediante recorrido paralelo con seguimiento de ámbito como
  [`cbpv_alpha_eq`](/es/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Estado {#status}

| Archivo | Estado | Suite de conformidad |
| --- | --- | --- |
| `mod.vr` | **partial** | — (reexportaciones paraguas) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## Véase también {#see-also}

- **[Async y concurrencia](/es/docs/language/async-concurrency)** —
  la propuesta de suspensión elegida por Verum.
- **[`stdlib/eval`](/es/docs/stdlib/eval)** — álgebra de términos
  Call-by-Push-Value y reductor de paso pequeño.
- **[`stdlib/logic`](/es/docs/stdlib/logic)** — lógica a nivel de tipos,
  ortogonal a esta álgebra de control.
- Artículo: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
