---
sidebar_position: 2
title: Palabras clave
description: Cada palabra clave reservada y contextual en Verum, agrupada por propósito.
locale: "es"
canonicalId: "reference/keywords"
canonicalSha256: "c6b5eaebb8c02abf"
slug: "/es/docs/reference/keywords"
---

# Palabras clave {#keywords}

Verum distingue las palabras clave **reservadas** —que nunca pueden
usarse como identificadores— de las palabras clave **contextuales**, que
son palabras clave únicamente donde la gramática las espera y
identificadores ordinarios en cualquier otro lugar.

## Reservadas — solo 3 {#reserved-only-3}

Estas no pueden aparecer **nunca** como identificadores:

| Palabra clave | Uso                                                           |
|---------------|---------------------------------------------------------------|
| `let`         | Enlace de variable (`let x = ...`).                           |
| `fn`          | Definición de función (`fn foo() { ... }`).                   |
| `is`          | Separador de definición de tipo (`type T is …`); prueba de patrón. |

El analizador sintáctico reconoce estos tres tokens de forma incondicional.

```verum
let let = 42;               // ERROR DE SINTAXIS — `let` está reservada
let fn = foo;               // ERROR DE SINTAXIS — `fn` está reservada
let is = true;              // ERROR DE SINTAXIS — `is` está reservada

let fn_pointer = foo;       // válido — un nombre que COMIENZA por una palabra clave
let is_valid = true;        // válido, por la misma razón
```

Una palabra clave es un token completo. `fn_pointer` e `is_valid` son
identificadores ordinarios y el compilador los acepta.

## Contextuales — 109 {#contextual-109}

Las palabras clave contextuales asumen el rol de palabra clave solo
cuando la gramática las espera. En cualquier otra posición son
identificadores ordinarios.

Por ejemplo, `async` es una palabra clave únicamente justo antes de
`fn` o al inicio de una expresión de bloque:

```verum
async fn fetch() { ... }        // palabra clave
let async = 42;                 // identificador — válido
print(async);                   // identificador — válido
```

A continuación se muestra la lista completa de palabras clave
contextuales, agrupadas por propósito. La fuente autoritativa es la
tabla de tokens del analizador léxico, que contiene 112 palabras clave
`#[token("…")]`, tres de ellas reservadas, por lo que 109 son
contextuales. Esta página nombra cada una de ellas.

### Visibilidad {#visibility}

```
pub    public    internal    protected    private
```

Se utilizan al inicio de los elementos. `private` es explícita
(equivale a la ausencia de modificador de visibilidad).

### Declaraciones {#declarations}

```
type    module    mount    link        implement   context   protocol
extends const     static   meta        ffi         extern    pattern
using   layer
```

Cada una introduce un elemento de nivel superior o contenido; véase la
producción correspondiente en la gramática. `link` es la segunda
grafía de `mount` — la producción `mount_stmt` de la gramática acepta
cualquiera de las dos. `using [...]` declara los contextos que exige una
función y es la palabra clave sobre la que pivota todo el sistema de
contextos; `layer` agrupa sentencias `provide` en un conjunto con
nombre (`layer AppLayer { provide Ctx = expr; }`).

`volatile` es un modificador de tipo puntero más que una palabra clave de
elemento — `*volatile UInt32`, para MMIO — y pertenece al sistema de
tipos descrito más abajo.

### Flujo de control {#control-flow}

```
if    else    match    return    for    while    loop    break    continue    in
```

`in` aparece en `for p in iter`, `provide X = v in { ... }` y enlaces de
cuantificadores (`forall x in S. P`).

### Asincronía y concurrencia estructurada {#async-and-structured-concurrency}

```
async    await    spawn       defer    errdefer    try
yield    throws   select      nursery  recover     finally
biased   on_cancel
```

- `biased` — marcador en `select` para indicar un orden de ramas priorizado.
- `on_cancel` — manejador asociado a un bloque `nursery`.

### Modificadores de función {#function-modifiers}

```
pure    mut    const    unsafe    move    ref    default    cofix
```

- `cofix` — punto fijo coinductivo; véase
  [language/copatterns](/es/docs/language/copatterns).
- `default` es contextual: un método marcado con `default` dentro de
  `implement` puede sobrescribirse mediante especializaciones. En
  cualquier otro lugar —incluso como nombre de variable— es un
  identificador ordinario.

### Metaprogramación {#metaprogramming}

```
meta    quote    lift    stage
```

- `quote { ... }` — cuasicita (*quasi-quotation*).
- `lift(expr)` — elevación entre etapas (*cross-stage lift*).
- `stage` — aparece únicamente en `$(stage N){ expr }` y `quote(N){ ... }`.

### Rutas y `self` {#paths-and-self}

```
self    super    crate    Self
```

- `self` — la instancia actual (en minúscula), o el módulo actual
  dentro de rutas.
- `Self` — el tipo que implementa (en mayúscula), dentro de protocolos y
  bloques `implement`.
- `super` — el módulo padre.
- `crate` — el módulo raíz del cog.

### Contratos y verificación {#contracts-and-verification}

```
where    requires    ensures    invariant    decreases    result
```

- `requires` — precondición.
- `ensures` — postcondición; `result` hace referencia al valor de retorno.
- `invariant` / `decreases` — contratos de bucle.

### DSL de demostración {#proof-dsl}

```
theorem    lemma       axiom        corollary    proof
calc       have        show         suffices     obtain
by         qed         induction    cases        contradiction
forall     exists      tactic       from         implies
assumption
```

Los nombres de tácticas también son palabras clave, no identificadores:

```
auto    blast    simp    smt    ring    field    omega    trivial
```

Véanse [language/proof-dsl](/es/docs/language/proof-dsl) y
[reference/tactics](/es/docs/reference/tactics).

### Sistema de tipos {#type-system}

```
some                  (* existencial: some T: Protocol                              *)
dyn                   (* despacho dinámico: dyn Protocol                            *)
unknown               (* tipo superior — el dual de `!`                             *)
universe              (* polimorfismo de universos: universe u                      *)
Type                  (* kind / tipo de tipos: Type, Type(0), Type(u)               *)
Prop                  (* universo de proposiciones irrelevantes para la prueba      *)
Level                 (* kind de nivel de universo: u: Level                        *)
max                   (* aritmética de niveles: max(u, v)                           *)
imax                  (* máximo impredicativo para Π hacia Prop                     *)
view                  (* operador de vista a nivel de patrón                        *)
affine                (* modificador de tipo afín: type affine Foo is …             *)
linear                (* modificador de tipo lineal: type linear Foo is …           *)
stream                (* prefijo de literal / patrón de flujo                       *)
tensor                (* prefijo de literal + tipo tensor: tensor<3, 4> Float32     *)
checked               (* referencia &checked, modificador de referencia con capacidad *)
with                  (* tipo con capacidades: T with [Read, Write]                 *)
gen                   (* prefijo de expresión generadora                            *)
set                   (* prefijo de comprensión de conjuntos                        *)
typeof                (* tipo en tiempo de ejecución de una expresión               *)
```

Consulte las siguientes páginas del lenguaje para conocer su semántica:

- [`affine` / `linear`](/es/docs/language/linearity) — tipos con clase de recurso.
- [`Prop` / `Type(n)` / `universe` / `Level` / `max`](/es/docs/language/universes) — jerarquía de universos.
- [funciones dependientes](/es/docs/language/dependent-types) — `Π` es el
  nombre que el núcleo da al tipo, no una palabra clave: `Pi (x: A) . B`
  es un error de análisis sintáctico. Una función dependiente se escribe
  como un `fn` ordinario.
- [`tensor`](/es/docs/language/tensor-types) — tipos y literales de tensores tipados por forma.
- [polimorfismo de filas](/es/docs/language/row-polymorphism) — registros extensibles con `| r`.

### Valores {#values}

```
true    false    null
```

- `null` — el equivalente a `Maybe.None` para tipos de puntero crudo;
  use `Maybe.None` en código seguro.

### El tipo fondo {#the-bottom-type}

```
!       (* tipo never — usado en posición de tipo: `fn diverge() -> !` *)
```

`!` es un token tanto en posición de expresión (negación / NOT bit a
bit) como en posición de tipo (*never*). El analizador sintáctico
distingue ambos usos según el contexto.

## Pseudopalabras clave {#pseudo-keywords}

### `default` {#default}

Palabra clave contextual dentro de bloques `implement`:

```verum
implement Display for T {
    default fn fmt(&self) -> Text { ... }       // aquí `default` es una palabra clave
}

let default = 42;                               // aquí `default` es un identificador
```

### `self` / `Self` {#self-self}

`self` en minúscula es un parámetro de valor; `Self` es el tipo que
implementa.

```verum
implement Foo for Bar {
    fn method(&self) -> Self { ... }           // Self = Bar
}
```

### `in`, `as` {#in-as}

Ambas son contextuales. `in` aparece en patrones/cuantificadores/`provide`;
`as` aparece en conversiones de tipo (*casts*), alias y renombramientos de `mount`.

Ambas son palabras clave en cualquier parte, no solo donde la gramática las espera:

```verum
let as = 5;                    // error<E071>: `as` is a reserved keyword
let in = 5;                    // error<E071>: `in` is a reserved keyword

for x in 0..10 { ... }         // `in` como palabra clave
let y = 3.0 as Int;            // `as` como operador de conversión de tipo
```

Se enumeran aquí porque ninguna producción las nombra — véase
[reservadas por el analizador léxico](#reserved-by-the-lexer) más abajo.

## Reservadas por el analizador léxico {#reserved-by-the-lexer}

Otras veinte palabras son tomadas por el analizador léxico y rechazadas
como identificadores, aunque las producciones anteriores no las
nombren. La gramática las recoge como `lexer_only_reserved`:

`as` · `checked` · `cofix` · `coinductive` · `extern` · `false` · `in` ·
`inductive` · `inject` · `lift` · `move` · `private` · `quote` · `ref` ·
`throw` · `true` · `typeof` · `unknown` · `view` · `with`

```verum
let move = 5;               // error<E071>: `move` is a reserved keyword
let view = 5;               // error<E071>: `view` is a reserved keyword
let other = 5;              // válido
```

Por lo tanto, «tres palabras clave reservadas» es una afirmación sobre la
producción `reserved_keyword` de la gramática, no sobre los nombres que
un autor puede enlazar. Veintitrés palabras son rechazadas en una
posición de enlace.

## ¿Por qué tan pocas reservadas? {#why-so-few-reserved}

Solo los tres tokens más esenciales (`let`, `fn`, `is`) están
totalmente reservados. Todo lo demás puede ser un identificador en un
contexto donde la gramática no lo espera. Se trata de una decisión
deliberada: **las palabras clave crecen con el vocabulario del lenguaje,
pero la libertad del autor para nombrar no debería hacerlo.**

Puede nombrar una variable `async`, `impl`, `move` o `pattern` sin
entrecomillado ni sintaxis de escape — el compilador desambigua por
posición.

## Operadores que parecen palabras clave {#operators-that-look-like-keywords}

Estos tokens **no** son palabras clave — son operadores con grafías que
se asemejan a palabras clave:

| Token            | Clase                                                    |
|------------------|----------------------------------------------------------|
| `is`             | Palabra clave reservada; operador de prueba de patrón.   |
| `as`             | Palabra clave contextual; operador de conversión de tipo.|
| `.await`         | Operador sufijo (punto + palabra clave).                 |
| `in`             | Palabra clave contextual; no es un operador.             |

## Referencia de la gramática {#grammar-reference}

La lista autoritativa de palabras clave es la producción `keyword` en la
[referencia de la gramática](/es/docs/reference/grammar-ebnf):

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

Más la producción `token` para literales similares a palabras clave
(`true`, `false`, `null`) y la producción `type` para palabras clave del
sistema de tipos (`Self`, `Type`, `Level`, `unknown`).

## Véase también {#see-also}

- **[Sintaxis](/es/docs/language/syntax)** — cómo aparecen las palabras clave en contexto.
- **[Operadores](/es/docs/reference/operators)** — tokens similares a operadores.
- **[Gramática](/es/docs/reference/grammar-ebnf)** — la gramática completa.
