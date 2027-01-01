---
sidebar_position: 3
title: eval
description: "Álgebra de términos call-by-push-value: fundamentos para propiedades computacionales y estrategias de evaluación."
status: partial
status_detail: "Las pruebas de conformidad del intérprete en core-tests/eval/cbpv cubren el álgebra CbpvTerm, la clasificación de categorías sintácticas, el predicado de valor canónico, la sustitución que evita captura, la reducción de paso pequeño, la normalización con presupuesto y la equivalencia alfa. La paridad AOT nativa se sigue por separado."
locale: "es"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/es/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Álgebra de términos y reductor de paso pequeño para **Call-by-Push-Value** (CBPV):
el marco unificador de Levy que se sitúa entre *call-by-value* y *call-by-name*.
Este módulo es el espejo orientado al usuario del núcleo de análisis CBPV en
[`verum_types::cbpv`](/es/docs/architecture/crate-map), e incluye el álgebra
sintáctica, la clasificación de categorías sintácticas, la sustitución que evita
captura, la reducción de paso pequeño, la normalización con presupuesto y la
equivalencia α en Verum puro.

Use este módulo para:

- Estudiar CBPV como cálculo.
- Traducir entre programas CBV y CBN.
- Construir IR que requieran un tratamiento riguroso de cómputos suspendidos
  (*thunked*) y forzados (*forced*).
- Verificar propiedades de traducciones de estrategias de evaluación.

## ¿Por qué CBPV? {#why-cbpv}

CBPV separa la sintaxis en **valores** y **cómputos**:

- Un **valor** es puro, copiable y borrable: variables, lambdas y *thunks*.
- Un **cómputo** es una acción potencialmente con efectos. **Debe**
  secuenciarse para producir un valor; no puede duplicarse de forma arbitraria.

Esta división proporciona un lugar limpio para la estrategia de evaluación.
Tanto *call-by-value* como *call-by-name* son codificables en CBPV:

- CBV = evaluar primero los argumentos mediante `SeqTo` y luego pasar los valores.
- CBN = suspender los argumentos como valores `thunk (return V)` y aplicar `force`
  en cada punto de uso.

CBPV es la representación intermedia idónea cuando se razona a la vez sobre
pereza y evaluación estricta, razón por la cual el compilador de Verum
lo emplea para analizar funciones `pure`, reducir metacódigo por etapas y
verificar la separación entre `Async` e `IO`.

## Elección de un modelo de evaluación {#choosing-an-evaluation-model}

| Modelo | Representación en `core.eval.cbpv` | Uso habitual |
|---|---|---|
| **Call-by-value (CBV)** | Secuenciar los argumentos mediante `SeqTo` y luego pasar términos `CbpvKind.Value` | Semántica de evaluación ansiosa y reducción estricta de IR |
| **Call-by-name (CBN)** | Suspender los argumentos con `Thunk(Return(V))` y aplicar `Force` en cada punto de uso | Semántica de evaluación perezosa y pruebas de traducciones no estrictas |
| **Call-by-push-value (CBPV)** | Separación explícita de `CbpvKind.Value` y `CbpvKind.Computation` | Análisis unificado de mezcla estricta/perezosa, pureza y ejecución por etapas |
| **Continuaciones delimitadas** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Modelado de manejadores de efectos y cálculos de flujo de control de orden superior |

## Estructura del módulo {#module-shape}

| Archivo | Contenido |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, constructores inteligentes, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Inicio rápido {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) se reduce en un paso a return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Enlace secuencial: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Clases {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Todo término CBPV tiene una categoría sintáctica única (`CbpvKind.Value` o
`CbpvKind.Computation`). `CbpvKind` implementa `PartialEq`, `Eq`, `Display` y
`Debug`.

## Términos {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

En la codificación unificada de `core.eval.cbpv`, ambas categorías sintácticas
comparten un único ADT clasificado por `cbpv_kind_of`:

- `Var`: referencia a variable (**valor**).
- `Lam`: **valor** lambda cuyo cuerpo es un cómputo.
- `Thunk`: cómputo suspendido, empaquetado como **valor**.
- `Return`: eleva un valor a un **cómputo** trivial.
- `SeqTo`: **cómputo** de secuenciación: ejecuta el productor, liga su valor
  devuelto a `binder` y continúa con `body`.
- `Force`: **cómputo** que ejecuta un cómputo suspendido (*thunk*).
- `App`: **cómputo** que aplica un término funcional a un argumento de tipo valor.

`CbpvTerm` implementa `PartialEq`, `Eq`, `Display` y `Debug`. `PartialEq` / `Eq`
comprueban la igualdad sintáctica; utilice `cbpv_alpha_eq` para la equivalencia α.

## Constructores inteligentes {#smart-constructors}

Prefiéralos frente a los constructores de variante sin envolver, ya que encapsulan
los hijos en `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Predicados {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Devuelve la categoría sintáctica de `t`. Nunca falla: todo término bien formado
tiene una clase única (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`; `Return`,
`SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Devuelve `true` si `t` es un **valor canónico**, concretamente `Lam` o `Thunk`
(no un `Var` sin instanciar ni un nodo de cómputo como `Return`, `SeqTo`, `Force`
o `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Reglas de reducción {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Estas tres reglas son completas para CBPV puro. `cbpv_step` las aplica en el
nivel superior y bajo congruencias (bajo `Force`, bajo el productor de `SeqTo`,
bajo los operandos de `App` y bajo `Return`).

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

`CbpvStep` implementa `PartialEq`, `Eq`, `Display` y `Debug`.

- `cbpv_occurs_free` comprueba si `name` aparece libre en `t` (no ligada por un
  `Lam.param` o `SeqTo.binder` envolvente).
- `cbpv_substitute` **evita la captura**: al descender bajo un ligador que
  capturaría una variable libre del reemplazo, el ligador se renombra por α a
  un nombre fresco.
- `cbpv_step` devuelve el término en cualquiera de las dos ramas
  (`Stepped` / `Normal`) para que la iteración no requiera clonar: el
  ADT contiene hijos `Heap<CbpvTerm>` y la propiedad se transfiere a lo largo
  del bucle.
- `cbpv_normalise(t, gas)` ejecuta el reductor de paso pequeño hasta un
  punto fijo con un presupuesto estricto de pasos. Devuelve
  `(final_term, steps_used)`; `steps_used < gas` indica que se alcanzó una
  forma normal y `steps_used == gas` indica que se agotó el presupuesto
  en una reducción no terminante (p. ej., `ω = thunk (force x)`).
- `cbpv_alpha_eq` compara dos términos módulo renombramiento coherente de
  variables ligadas usando una pila de ámbitos paralela.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Ejemplo desarrollado: codificación CBV frente a CBN {#worked-example-cbv-vs-cbn-encoding}

Considere aplicar una función `f` a un cómputo argumento `arg`.

### Codificación CBV (evaluar `arg` primero mediante `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

El productor del argumento se ejecuta **primero**, liga su valor devuelto a `y`
y luego pasa `y` a `fn_val`.

### Codificación CBN (suspender `arg` como un `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

Bajo CBN, el argumento permanece suspendido como un *thunk*; cada `cbpv_force` de
`x` dentro del cuerpo de la función vuelve a ejecutar el cómputo suspendido.

CBPV hace explícitas sintácticamente ambas formas para que los análisis puedan
inspeccionar y transformar la evaluación estricta y perezosa de manera uniforme.

## Uso por el compilador de Verum {#use-by-the-verum-compiler}

El compilador traduce construcciones de nivel de usuario a CBPV en
`verum_types::cbpv` para el análisis del orden de evaluación:

- cuerpo de `pure fn` → un cómputo CBPV puro.
- cuerpo de `async fn` → un cómputo CBPV con propiedades `IO`/`Async`.
- expresiones `@const` → cómputos CBPV evaluados en tiempo de compilación.
- rendimientos (*yields*) del generador `fn*` → `SeqTo` de CBPV con un ligador reanudable.

El descenso interno del compilador no se expone como API de usuario: este módulo
proporciona el álgebra de términos y el reductor correspondientes en el espacio
de usuario.

## Limitaciones {#limitations}

El módulo es intencionalmente acotado:

- Sin verificador estático de juicios de clase/tipo: `cbpv_kind_of` clasifica
  nodos individuales, mientras que la verificación completa de clases y tipos
  reside en `verum_types::cbpv`.
- Sin capa de efectos algebraicos: Verum rastrea los efectos secundarios mediante
  **propiedades computacionales** inferidas a partir del código, no mediante
  operadores de efectos CBPV ni un sistema de efectos algebraicos.

## Relación con `core.control` {#relationship-to-core-control}

Ambos módulos exponen álgebras de términos y reductores de paso pequeño para
estudios de flujo de control y evaluación:

| Módulo | Cálculo |
|---|---|
| `core.control` | Continuaciones delimitadas (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Son **ortogonales**: cada uno se adapta a un tipo distinto de estudio semántico.
CBPV es el entorno canónico para la semántica monádica y el análisis del orden de
evaluación; shift/reset es el entorno canónico para el control delimitado
expresivo (corrutinas, *backtracking*, manejadores).

## Estado {#status}

| Archivo | Estado | Suite de conformidad |
| --- | --- | --- |
| `mod.vr` | **partial** | — (reexportaciones paraguas) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## Véase también {#see-also}

- **[`stdlib/control`](/es/docs/stdlib/control)** — continuaciones
  delimitadas.
- **[Funciones → modificadores](/es/docs/language/functions#function-modifiers)**
  — `pure` utiliza el fragmento puro de CBPV.
- **[Arquitectura → canalización de compilación](/es/docs/architecture/compilation-pipeline)**
  — dónde encaja CBPV en el descenso de representación (*lowering*).
- Artículo: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
