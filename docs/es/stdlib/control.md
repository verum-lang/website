---
sidebar_position: 4
title: control
description: "Continuaciones delimitadas — álgebra de términos shift / reset."
status: regression-only
locale: "es"
canonicalId: "stdlib/control"
canonicalSha256: "cbf9a16d6ecd3a0f"
slug: "/es/docs/stdlib/control"
---

# `core.control` — Continuaciones delimitadas {#core-control-delimited-continuations}

Álgebra de términos para **continuaciones delimitadas** mediante `shift` y `reset`.

El módulo expone el cálculo de continuaciones como una estructura de datos más
sus reglas de reducción. Las propias primitivas de concurrencia de Verum — `async fn`,
funciones generadoras (`fn*`) y la escalera de errores `Result` — no utilizan
continuaciones de primera clase; se compilan directamente. Lo que este módulo le
ofrece es una forma de **modelar**, **demostrar propiedades de** o **traducir**
código procedente de lenguajes que sí usan shift/reset: manejadores de efectos de OCaml,
`call/cc` de Scheme en forma delimitada, prompts delimitados de Racket, expresiones
de computación de F\# y cualquier sistema de efectos algebraicos.

Use este módulo cuando desee:

- Estudiar operacionalmente un cálculo de continuaciones delimitadas.
- Traducir un programa con manejadores de efectos a código Verum sin un
  `shift`/`reset` en tiempo de ejecución.
- Verificar propiedades de programas de flujo de control de orden superior.

## Forma del módulo {#module-shape}

| Archivo           | Contenido                                                                      |
|-------------------|--------------------------------------------------------------------------------|
| `continuation.vr` | Álgebra `CcTerm`, constructores inteligentes, predicados, sustitución que evita captura |

El módulo es intencionadamente pequeño. No hay ningún reductor aquí — la investigación
del compilador de Verum utiliza [`verum_types.continuation_calculus`] (crate de
Rust) para el motor de reducción real; la capa en Verum puro es el álgebra de tipos.

## Términos {#terms}

```verum
public type CcTerm is
    | Const  { payload: Text }                                       // valor atómico
    | Var    { name: Text }                                          // x
    | Lam    { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App    { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset  { inner: Heap<CcTerm> }                                 // reset M
    | Shift  { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — una carga útil de valor atómico. El campo `Text` es una etiqueta de forma
  libre; el cálculo es polimórfico sobre el dominio de valores.
- `Var`, `Lam`, `App` — el núcleo ordinario del cálculo lambda.
- `Reset` — un **delimitador**. Evaluar `reset M` evalúa `M` por completo,
  pero cualquier `shift` dentro de `M` captura únicamente hasta este límite.
- `Shift` — **captura de continuación**. Dentro de `reset`, `shift k. M`
  captura la computación circundante como `k` (un valor de continuación)
  y evalúa `M` con `k` ligado.

### Forma de los campos {#field-shape}

Los hijos de `Lam`, `App`, `Reset` y `Shift` se almacenan en `Heap<T>`
porque `CcTerm` es recursivo. La indirección en el montón (heap) es inevitable para
una representación con tamaño conocido de un árbol no acotado.

## Constructores inteligentes {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm                 // constante atómica
public fn cc_var(name: Text) -> CcTerm                      // variable libre
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm       // abstracción λ
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm            // aplicación
public fn cc_reset(m: CcTerm) -> CcTerm                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm    // shift k. M
```

Prefiera los constructores inteligentes a los constructores de variante sin procesar:
gestionan por usted el envoltorio con `Heap<T>`.

## Predicados {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Un término es un **valor** si no puede reducirse más por sí mismo. En este cálculo,
solo `Const` y `Lam` son valores. Las variables, aplicaciones, `reset` y `shift`
son todos redexes (o contienen redexes).

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

## Sustitución que evita captura {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Sustituye `to` por cada aparición **libre** de la variable llamada `from` en `t`.
Respeta el alcance de los ligadores: no sustituye bajo un `Lam` o `Shift` que
vuelva a ligar `from`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e' = cc_substitute(e, "x", cc_const("hello"));
// e' = λy. "hello" y
```

## Reglas de reducción {#reduction-rules}

La semántica operacional de tres reglas:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (cuando V es un valor)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (captura-shift)
```

La **reducción β** es la aplicación de función ordinaria.

**reset-value** establece que, una vez que la subcomputación delimitada alcanza un
valor, el delimitador se elimina.

**shift-capture** es la regla distintiva. `E` es el contexto de evaluación: todo lo
que está estrictamente fuera de `shift` pero dentro de `reset`. La continuación
capturada es `λx. reset E[x]`: una función que, al llamarse con `x`, vuelve a
insertar `x` en el hueco de `E` y restablece el delimitador sobre la computación
resultante para que el siguiente `shift` dentro de `E[x]` se ligue a *este* `reset`,
no a algún otro exterior.

### Qué hace poderoso a `shift`/`reset` {#what-makes-shift-reset-powerful}

Una continuación capturada es un **valor de primera clase**:

- Puede **llamarse cero veces** (abortar la continuación).
- Puede **llamarse una vez** (el caso habitual: comportamiento tipo `yield`).
- Puede **llamarse muchas veces** (búsqueda no determinista, retroceso /
  backtracking, corrutinas).

Casi toda construcción de control de orden superior se reduce a uno de estos patrones.

## Codificación de operadores de control {#encoding-control-operators}

### `yield` (captura de un solo uso) {#yield-one-shot-capture}

Un generador que cede el paso una vez y se reanuda:

```verum
// reset ( ... shift k. (yield_value, k) ... )
let producer =
    cc_reset(
        cc_app(
            cc_lam("x", cc_app(cc_var("consume"), cc_var("x"))),
            cc_shift("k", cc_const("yield-value"))
        )
    );
```

Tras la reducción, `k` queda ligada a la continuación capturada `consume _`. El
valor cedido por el generador es `"yield-value"`; invocar `k` con una nueva
entrada hace avanzar el generador.

### Manejo de excepciones (captura de cero usos) {#exception-handling-zero-shot-capture}

Una excepción que ignora la continuación capturada:

```verum
// reset ( ... shift k. handler ... )     (descarta k)
let with_exception =
    cc_reset(
        cc_app(
            cc_lam("x", cc_var("use_result")),
            cc_shift("k",
                cc_const("error!")          // el cuerpo ignora k
            )
        )
    );
```

Debido a que `k` no se usa, la computación circundante se **aborta** y se reemplaza
por el valor del cuerpo de `shift`. Así es exactamente como se desazucaran `throw` y
`try/recover` en algunos lenguajes.

### Elección no determinista (captura de múltiples usos) {#non-deterministic-choice-multi-shot-capture}

```verum
// shift k. (k "left", k "right")
let choice_body =
    cc_shift("k",
        cc_app(
            cc_app(cc_var("pair"),
                   cc_app(cc_var("k"), cc_const("left"))),
            cc_app(cc_var("k"), cc_const("right"))
        )
    );

let non_det = cc_reset(cc_app(cc_var("consume"), choice_body));
```

La continuación `k` se invoca dos veces. El resultado es un par de lo que la
continuación produciría para cada una de las dos entradas posibles: el no
determinismo angelical clásico.

## Por qué Verum distribuye esto como biblioteca y no como característica del lenguaje {#why-verum-ships-this-as-a-library-not-a-language-feature}

El diseño de Verum elige un conjunto **pequeño y especializado** de mecanismos de
control:

- `async fn` para la suspensión (se desazucara en una máquina de estados, sin
  continuaciones).
- `fn*` / `async fn*` para generadores (protocolo iterador, sin continuaciones).
- `Result<T, E>` + `?` para excepciones (tipos suma, sin desenrollado de pila).
- `panic` + `recover` para desenrollado (por tarea; sin captura de continuación).

Esta pila es de **costo cero**, **interoperable con C** y **verificable**.
Las continuaciones delimitadas de primera clase añadirían un costo en tiempo de
ejecución — una copia de la pila de llamadas al capturar — y una carga de verificación.
Al exponer el cálculo como un álgebra de términos pura, Verum le permite razonar
sobre programas basados en continuaciones manteniendo predecible el tiempo de ejecución
del lenguaje.

## Motor de reducción {#reduction-engine}

Las tres reglas documentadas se distribuyen como un reductor de paso pequeño junto con
la sustitución y la equivalencia α:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

- `cc_step` dispara β en la cima de `App`, las reglas de valor/shift dentro de
  `Reset`, y reduce bajo congruencias (bajo la cabeza y el argumento de `App`, bajo el
  cuerpo de `Reset`). Un `Shift` fuera de cualquier `Reset` queda atascado, lo que
  coincide con la semántica operacional del control delimitado.
- La continuación capturada en la regla de captura de shift se reifica como
  `λx. reset x` con un `x` fresco (elegido de modo que no oculte accidentalmente una
  variable libre dentro de `body`).
- `cc_normalise(t, gas)` ejecuta `cc_step` hasta alcanzar un punto fijo con un
  presupuesto estricto de pasos, devolviendo `(final, steps_used)`.
  `steps_used < gas` significa que se alcanzó una forma normal.
- `cc_alpha_eq` compara términos salvo renombramiento coherente de ligadores `Lam`
  / `Shift`, mediante la misma técnica de seguimiento de profundidad que
  [`cbpv_alpha_eq`](/es/docs/stdlib/eval).

```verum
// reset (shift k. k 5) ↦ reset (5 5) … mediante la continuación reificada
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Véase también {#see-also}

- **[Async y concurrencia](/es/docs/language/async-concurrency)** —
  la propuesta de suspensión elegida por Verum.
- **[`stdlib/eval`](/es/docs/stdlib/eval)** — un módulo diferente de reducción de
  términos: evaluación de expresiones en tiempo de compilación.
- **[`stdlib/logic`](/es/docs/stdlib/logic)** — lógica a nivel de tipos,
  ortogonal a esta álgebra de tiempo de ejecución.
- Artículo: *A Monadic Framework for Delimited Continuations* (Dybvig,
  Peyton Jones, Sabry).
