---
sidebar_position: 3
title: eval
description: "Álgebra de términos call-by-push-value: fundamentos para efectos y estrategias de evaluación."
status: regression-only
locale: "es"
canonicalId: "stdlib/eval"
canonicalSha256: "37707d28933641dc"
slug: "/es/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Álgebra de términos para **Call-by-Push-Value** (CBPV): el marco unificador
de Levy que se sitúa entre *call-by-value* y *call-by-name*. Este módulo es la
superficie orientada al usuario para el núcleo de análisis CBPV en
[`verum_types.cbpv`](/es/docs/architecture/crate-map); el crate de Rust
realiza la reducción y este módulo de Verum le ofrece el álgebra sintáctica.

Use este módulo para:

- Estudiar CBPV como cálculo.
- Traducir entre programas CBV y CBN.
- Construir IR que requieran un tratamiento riguroso de cómputos suspendidos
  (*thunked*) y forzados (*forced*).
- Verificar propiedades de traducciones con seguimiento de efectos.

## ¿Por qué CBPV? {#why-cbpv}

CBPV separa la sintaxis en **valores** y **cómputos**:

- Un **valor** es puro, copiable y borrable. Las funciones, variables,
  literales numéricos y *thunks* son todos valores.
- Un **cómputo** es una acción potencialmente con efectos. **Debe**
  secuenciarse para producir un valor; no puede duplicarse de forma arbitraria.

Esta división proporciona un lugar limpio para los efectos y la estrategia de evaluación.
Tanto *call-by-value* como *call-by-name* son codificables en CBPV:

- CBV = «cada argumento es un cómputo `return V`».
- CBN = «cada argumento es un valor `thunk (return V)`».

CBPV es la representación intermedia idónea cuando interesan a la vez la
pereza y la evaluación estricta, razón por la cual el compilador de Verum
lo emplea para analizar funciones `pure`, reducir metacódigo por etapas y
verificar la separación entre `Async` e `IO`.

## Estructura del módulo {#module-shape}

| Archivo    | Contenido                                                                            |
|------------|--------------------------------------------------------------------------------------|
| `cbpv.vr`  | `CbpvKind`, `CbpvTerm`, constructores inteligentes, predicado de clase y predicado de canonicidad |

## Clases {#kinds}

```verum
public type CbpvKind is Value | Computation;
```

Todo término CBPV tiene exactamente una clase (*kind*). Conocer la clase de un
término permite al compilador rechazar sinsentidos como forzar directamente un
cómputo o devolver un valor suspendido (*thunk*) como valor.

## Términos {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (C)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // C to x. C'     (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // C V            (C)
```

- `Var`: referencia a variable (**valor**).
- `Lam`: abstracción de función (**cómputo**). A diferencia del cálculo λ
  ordinario, una lambda es un cómputo y no un valor, porque forzarla
  ejecuta su cuerpo.
- `Thunk`: cómputo suspendido, almacenado como valor.
- `Return`: eleva un valor a un cómputo trivial.
- `SeqTo`: secuenciación: ejecuta el productor, liga su valor devuelto y
  continúa con el cuerpo.
- `Force`: ejecuta un *thunk*.
- `App`: aplica un cómputo funcional a un argumento de tipo valor.

## Constructores inteligentes {#smart-constructors}

Prefiéralos frente a los constructores de variante sin envolver, ya que encapsulan los hijos en `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm
```

## Predicados {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Devuelve la clase sintáctica de `t`. Nunca falla: todo término bien formado
tiene una clase única.

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")),      CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Un término es **canónico** si está en forma normal: `Var`, `Lam`,
`Thunk` o `Return(V)` donde `V` es a su vez canónico. Los términos canónicos
son valores que un observador puede inspeccionar sin más reducción.

```verum
assert(cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Reglas de reducción {#reduction-rules}

```
(λx. C) V                     ↦   C[x := V]                         (β)
force (thunk C)               ↦   C                                  (force/thunk)
(return V) to x. C            ↦   C[x := V]                         (bind)
```

Estas tres reglas son completas para CBPV puro. Los efectos las extienden:
una implementación real añade reglas para `IO`, `State` y similares; el
álgebra pura anterior es sobre la que opera el verificador `pure` de Verum.

## Superficie de sustitución y reducción {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

- `cbpv_substitute` **evita la captura**: al descender bajo un ligador que
  capturaría una variable libre del reemplazo, el ligador se renombra por α a
  un nombre fresco.
- `cbpv_step` devuelve el término en cualquiera de las dos ramas
  (`Stepped` / `Normal`) para que la iteración no requiera `Clone`: el
  ADT contiene hijos `Heap<CbpvTerm>` y la propiedad se transfiere a lo largo
  del bucle.
- `cbpv_normalise(t, gas)` ejecuta el reductor de paso pequeño hasta un
  punto fijo con un presupuesto estricto de pasos. Devuelve
  `(final_term, steps_used)`; `steps_used < gas` indica que se alcanzó una
  forma normal y `steps_used == gas` indica que se agotó el presupuesto
  en una reducción no terminante (p. ej., `ω = thunk (force x)`).
- `cbpv_alpha_eq` compara dos términos módulo renombrado consistente de
  variables ligadas, mediante contextos de renombrado con seguimiento de
  profundidad (enfoque de niveles de De Bruijn).

```verum
let prog   = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                      cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Ejemplo desarrollado: codificación CBV frente a CBN {#worked-example-cbv-vs-cbn-encoding}

Considere la expresión `(λx. x + x) (1 + 2)`.

### Codificación CBV (el argumento es un `return V`) {#cbv-encoding-argument-is-a-return-v}

```verum
// Origen: (λx. x + x) (1 + 2)
// CBV:    (1 + 2) to y. (λx. x + x) y

let arg = cbpv_return(/* 1 + 2 codificado */);
let fn_ = cbpv_lam("x", /* x + x */);

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_, cbpv_var("y")));
```

El argumento se **evalúa primero**, luego se liga y después se pasa a la
función.

### Codificación CBN (el argumento es un `thunk (return V)`) {#cbn-encoding-argument-is-a-thunk-return-v}

```verum
// CBN:    (λx. (force x) + (force x)) (thunk (return (1 + 2)))

let arg  = cbpv_thunk(cbpv_return(/* 1 + 2 */));
let fn_  = cbpv_lam(
    "x",
    /* cbpv_force(x) + cbpv_force(x) — usa x dos veces, vuelve a ejecutar */
);

let program = cbpv_app(fn_, arg);
```

Bajo CBN, el argumento permanece suspendido; cada uso de `x` en el cuerpo de
la función vuelve a forzar el *thunk*, por lo que el trabajo de `1 + 2` se
ejecuta dos veces.

CBPV hace explícitas sintácticamente ambas formas. El compilador puede elegir
cualquiera de las dos codificaciones, o bien un análisis puede decidir cuál es
más rápida en cada llamada.

## Uso por el compilador de Verum {#use-by-the-verum-compiler}

El compilador traduce construcciones de nivel de usuario a CBPV para su verificación:

- cuerpo de `pure fn` → un cómputo CBPV puro.
- cuerpo de `async fn` → un cómputo CBPV con efectos `IO`/`Async`.
- `@const expr` → un cómputo CBPV evaluado en tiempo de compilación.
- rendimientos (*yields*) del generador `fn*` → `SeqTo` de CBPV con un ligador reanudable.

Esta correspondencia no se expone como API de usuario: este módulo es el *álgebra
de términos* que producen dichas traducciones.

## Limitaciones {#limitations}

El módulo es intencionalmente minimalista:

- Sin reductor: use `cbpv_is_canonical` junto con concordancia de patrones para
  impulsar un reductor paso a paso si lo necesita.
- Sin juicios de tipado: el uso previsto es posterior a la verificación de tipos
  (el núcleo en Rust ya verifica las clases).
- Sin capa de efectos: Verum rastrea los efectos secundarios mediante PROPIEDADES
  COMPUTACIONALES inferidas a partir del código, no mediante operadores CBPV ni
  un sistema de efectos.

## Relación con `core.control` {#relationship-to-core-control}

Ambos módulos exponen álgebras de términos para estudios de flujo de control:

| Módulo             | Cálculo                                        |
|--------------------|------------------------------------------------|
| `core.control`     | Continuaciones delimitadas (shift/reset).      |
| `core.eval`        | Call-by-push-value (CBPV).                     |

Son **ortogonales**: cada uno se adapta a un tipo distinto de estudio semántico.
CBPV es el entorno canónico para la semántica monádica y el análisis de efectos;
shift/reset es el entorno canónico para el control expresivo (corrutinas,
*backtracking*, manejadores).

## Véase también {#see-also}

- **[`stdlib/control`](/es/docs/stdlib/control)**: continuaciones
  delimitadas.
- **[Funciones → modificadores](/es/docs/language/functions#function-modifiers)**:
  `pure` utiliza el fragmento puro de CBPV.
- **[Arquitectura → canalización de compilación](/es/docs/architecture/compilation-pipeline)**:
  dónde encaja CBPV en el descenso de representación (*lowering*).
- Artículo: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
