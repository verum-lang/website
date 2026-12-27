---
sidebar_position: 10
title: Polimorfismo de filas
description: "Sintaxis de tipos registro abiertos, actualizaciones funcionales de registros y limitaciones actuales de comprobación de tipos."
locale: "es"
canonicalId: "language/row-polymorphism"
canonicalSha256: "09150d52da09b373"
slug: "/es/docs/language/row-polymorphism"
---

# Polimorfismo de filas {#row-polymorphism}

> **Resumen.** El **tipo** registro abierto `{ x: Int | r }` —«un registro con al menos
> `x: Int`, donde `r` representa el resto»— forma parte de la gramática y
> se analiza sintácticamente en posiciones de tipo. El comprobador de tipos **aún no**
> impone restricciones de fila: se acepta un registro sin `x` allí donde se requiere uno.
> La mitad a nivel de expresiones (literales de registro anónimos, actualizaciones con
> barra vertical y predicados de ausencia) no está implementada.

:::warning{title="Limitaciones actuales de comprobación de tipos"}
Cada limitación de la tabla siguiente puede reproducirse directamente ejecutando
`verum check` sobre el fragmento correspondiente de esta página. Lea la tabla de estado
antes de depender de los tipos registro abiertos para la seguridad estructural.
:::

## Inicio rápido {#quick-start}

Usa hoy mismo una proyección de protocolo acotada para aceptar cualquier registro que exponga un campo compartido mientras maduran los registros abiertos polimórficos por filas:

```verum
/// Protocol-based structural projection today alongside Verum's row-polymorphism roadmap.
type HasId is protocol {
    fn id(&self) -> Int;
};

type UserRow is { id: Int, name: Text };
type SessionRow is { id: Int, token: Text };

implement HasId for UserRow {
    fn id(&self) -> Int { self.id }
}

implement HasId for SessionRow {
    fn id(&self) -> Int { self.id }
}

fn read_id<R: HasId>(row: &R) -> Int {
    row.id()
}

fn main() {
    let u = UserRow { id: 101, name: "ada" };
    let s = SessionRow { id: 202, token: "tok" };
    assert_eq(read_id(&u), 101);
    assert_eq(read_id(&s), 202);
    print(f"row-polymorphism projection ok: user={read_id(&u)}, session={read_id(&s)}");
}
```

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

**Tipos registro abiertos en una firma.** `grammar/verum.ebnf` (producción `record_type`) da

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

## Limitaciones actuales {#current-limitations}

**El tipo registro abierto no restringe nada.** Se aceptan ambos casos
siguientes:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // aceptado — correcto
dist(Only { z: 1.0 });            // TAMBIÉN aceptado — aún no se rechaza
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

**La sintaxis con barra vertical no es una actualización de registro.**
Escribir `{ a: 5 | ..base }` con un tipo nombrado delante se analiza como
un *OR bit a bit* de `5` con el *rango* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Use la sintaxis con coma (`P { a: 5, ..base }`) mostrada arriba.

**Los predicados de ausencia son un error de análisis.** `where r # y`
no está en la gramática ni en el analizador sintáctico:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Estado {#status}

| Característica | Estado | Comportamiento |
|---|---|---|
| El tipo registro abierto se analiza (`{ x: T \| r }`) | **Funciona** | aceptado en firmas de tipo |
| El tipo registro abierto *comprueba* | **No implementado** | se acepta un registro al que le faltan los campos nombrados |
| Actualización de registro `P { a: 5, ..base }` | **Funciona** | compila con 0 errores |
| Literal de registro anónimo `{ a: 1 }` | **No implementado** | `E100` — analizado como un bloque |
| Expansión con barra vertical `{ a: 5 \| ..base }` | **No implementado** | se analiza como OR bit a bit con un rango |
| Predicado de ausencia `where r # y` | **No implementado** | error de análisis `E032` |
| Dos variables de fila `{ x: T \| r, s }` | **No está en la gramática** | solo una variable de fila |
| Despacho de protocolos basado en filas | **No implementado** | — |

## Véase también {#see-also}

- [Tipos](./types.md) — los registros y su forma cerrada.
- [Genéricos](./generics.md) — parámetros de tipo.
- [Referencia de la gramática — Tipos](../reference/grammar-ebnf.md#2-7-types) — la
  producción formal `record_type`, que es la autoridad aquí.
