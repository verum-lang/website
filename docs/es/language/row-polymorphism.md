---
sidebar_position: 10
title: Polimorfismo de filas
description: "Los tipos registro abiertos se analizan sintácticamente hoy; qué comprueban y qué aún no está implementado."
locale: "es"
canonicalId: "language/row-polymorphism"
canonicalSha256: "d0fee0e172cf0d72"
slug: "/es/docs/language/row-polymorphism"
---

# Polimorfismo de filas {#row-polymorphism}

> **En resumen.** El **tipo** `{ x: Int | r }` —«un registro con al menos
> `x: Int`, donde `r` representa el resto»— forma parte de la gramática y
> se analiza sintácticamente hoy. **Todavía no** restringe nada: se acepta
> un registro sin `x` allí donde se requiere uno. La mitad a nivel de
> expresiones del diseño (literales de registro anónimos, la expansión con
> barra vertical y los predicados de ausencia) no está implementada en
> absoluto.

:::warning{title="Estado — medido, no planificado"}
Cada fila de la tabla al final de esta página se midió con `verum check`,
difiriendo cada prueba de su control en un solo valor. Tres cosas que
esta página llamaba anteriormente **Estable** no funcionan. Lea la
tabla antes de construir sobre esta característica.
:::

## La idea {#the-idea}

Un tipo registro cerrado `{ x: Int, y: Int }` nombra exactamente dos
campos. Uno **abierto**, `{ x: Int | r }`, pretende decir «al menos
`x: Int`; `r` captura cualquier otra cosa que haya», de modo que una
sola función sirva para todo registro que porte los campos que realmente
lee:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

Ese es el diseño. Lo que sigue es el estado actual de la
implementación.

## Qué se analiza y funciona {#what-parses-and-works}

**Tipos registro abiertos en una firma.** `grammar/verum.ebnf:1403` da

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

de modo que `{ x: Float, y: Float | r }` es gramatical en cualquier
posición de tipo, y el analizador sintáctico lo construye
(`TypeKind::Record { fields, row_var }`). Una función declarada así
compila, y un `Point` que se le pasa es aceptado.

Tenga en cuenta que la gramática admite **una** variable de fila, no una
lista: `{ x: Int | r, s }` no forma parte del lenguaje.

**Actualización de registro, con la sintaxis de coma.** Existe una
actualización funcional: `field_inits` termina con un opcional `'..' ,
expression`:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b proviene de base
```

Requiere el **tipo nombrado** delante y una **coma** antes de `..`.

## Qué no funciona todavía {#what-does-not-work-yet}

**El tipo registro abierto no restringe nada.** Se aceptan ambos casos
siguientes:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // aceptado — correcto
dist(Only { z: 1.0 });            // TAMBIÉN aceptado — debería rechazarse
```

La segunda llamada pasa un registro que no tiene ni `x` ni `y`. El tipo
de fila es actualmente sintaxis sin comprobación, por lo que documenta la
intención en lugar de hacerla cumplir.

**Los literales de registro anónimos no existen.** `record_expr = path ,
'{' , field_inits , '}'` requiere un tipo nombrado, por lo que

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

las llaves se analizan como un **bloque**, y `a` como una expresión.

**La expansión con barra vertical no es la sintaxis de actualización — y
significa silenciosamente otra cosa.** Esta página solía mostrar
`{ c: 3 | ..base }`. Con un tipo nombrado delante se analiza, pero como
un *OR bit a bit* de `3` con el *rango* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Use la sintaxis con coma mostrada arriba.

**Los predicados de ausencia son un error de análisis.** `where r # y` —la
restricción que esta página describía como propagada por la inferencia—
no está en la gramática ni en el analizador sintáctico:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

En consecuencia, el mensaje de error que citaba esta página (``row `r`
must lack field `x` ``) no es uno que el compilador pueda producir.

## Estado {#status}

| Característica | Estado | Medido |
|---|---|---|
| El tipo registro abierto se analiza (`{ x: T \| r }`) | **Funciona** | en una firma, aceptado |
| El tipo registro abierto *comprueba* | **No implementado** | se acepta un registro al que le faltan los campos nombrados |
| Actualización de registro `P { a: 5, ..base }` | **Funciona** | 0 errores |
| Literal de registro anónimo `{ a: 1 }` | **No implementado** | E100 — analizado como un bloque |
| Expansión con barra vertical `{ a: 5 \| ..base }` | **No implementado** | se analiza como OR bit a bit con un rango |
| Predicado de ausencia `where r # y` | **No implementado** | E032 error de análisis |
| Dos variables de fila `{ x: T \| r, s }` | **No está en la gramática** | solo una variable de fila |
| Despacho de protocolos basado en filas | **No implementado** | — |

## Véase también {#see-also}

- [Tipos](./types.md) — los registros y su forma cerrada.
- [Genéricos](./generics.md) — parámetros de tipo.
- [Referencia de la gramática — Tipos](../reference/grammar-ebnf.md#2-7-types) — la
  producción formal `record_type`, que es la autoridad aquí.
