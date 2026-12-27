---
sidebar_position: 10
title: Row polymorphism
description: Open record type syntax, functional record updates, and current type-checking limitations.
---

# Row polymorphism

> **Summary.** The open record **type** `{ x: Int | r }` — "a record with
> at least `x: Int`, where `r` stands for the rest" — is part of the
> grammar and parses in type positions. The type checker does **not** yet
> enforce row constraints: a record without `x` is accepted where one is
> required. The expression-level half (anonymous record literals,
> pipe-splat updates, and lacks predicates) is not implemented.

:::warning{title="Current type-checking limitations"}
Each limitation in the table below can be reproduced directly by running
`verum check` on the corresponding snippet in this page. Read the status
table before depending on open record types for structural safety.
:::

## Quick start {#quick-start}

Use a narrow protocol projection today to accept any record exposing a shared field while row-polymorphic open records mature:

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

## The idea

A closed record type `{ x: Int, y: Int }` names exactly two fields. An
**open** one, `{ x: Int | r }`, is meant to say "at least `x: Int`; `r`
captures whatever else is there", so one function serves every record
that carries the fields it actually reads:

```verum
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }
```

That is the design. What follows is where the implementation stands.

## What parses and works

**Open record types in a signature.** `grammar/verum.ebnf` (`record_type` production) gives

```ebnf
record_type = '{' , [ field_list ] , [ '|' , identifier ] , '}' ;
```

so `{ x: Float, y: Float | r }` is grammatical in any type position, and
the parser builds it (`TypeKind::Record { fields, row_var }`). A function
declared that way compiles, and a `Point` passed to it is accepted.

Note the grammar admits **one** row variable, not a list: `{ x: Int | r, s }`
is not the language.

**Record update, with the comma spelling.** A functional update exists —
`field_inits` ends with an optional `'..' , expression`:

```verum
type P is { a: Int, b: Int };

let base = P { a: 1, b: 2 };
let plus = P { a: 5, ..base };     // ok: b comes from base
```

It requires the **named type** in front and a **comma** before `..`.

## Current limitations

**The open record type constrains nothing.** Both of these are accepted:

```verum
type Point is { x: Float, y: Float };
type Only  is { z: Float };

fn dist<r>(p: { x: Float, y: Float | r }) -> Float { p.x }

dist(Point { x: 3.0, y: 4.0 });   // accepted — correct
dist(Only { z: 1.0 });            // ALSO accepted — not rejected yet
```

The second call passes a record that has neither `x` nor `y`. The row type
is currently syntax without a check, so it documents intent rather than
enforcing it.

**Anonymous record literals do not exist.** `record_expr = path , '{' ,
field_inits , '}'` requires a named type, so

```verum
let base = { a: 1, b: 2 };        // error<E100>: unbound variable: a
```

the braces are parsed as a **block**, and `a` as an expression.

**Pipe-splat syntax is not a record update.** Writing `{ a: 5 | ..base }`
with a named type in front parses as a *bitwise or* of `5` with the
*range* `..base`:

```verum
let plus = P { a: 5 | ..base };
// error<E400>: Type mismatch in field 'a' of 'P':
//              expected 'Range<P>', found 'Int'
```

Use the comma spelling (`P { a: 5, ..base }`) shown above.

**Lacks predicates are a parse error.** `where r # y` is not in the
grammar or parser:

```verum
fn rename<r>(p: { x: Int | r }) -> Int where r # y { p.x }
// error<E032>: Parse error: expected `{` to start function body
```

## Status

| Feature | Status | Behavior |
|---|---|---|
| Open record type parses (`{ x: T \| r }`) | **Works** | accepted in type signatures |
| Open record type *checks* | **Not implemented** | a record lacking the named fields is accepted |
| Record update `P { a: 5, ..base }` | **Works** | compiles with 0 errors |
| Anonymous record literal `{ a: 1 }` | **Not implemented** | `E100` — parsed as a block |
| Pipe-splat `{ a: 5 \| ..base }` | **Not implemented** | parses as bitwise-or with a range |
| Lacks predicate `where r # y` | **Not implemented** | `E032` parse error |
| Two row variables `{ x: T \| r, s }` | **Not in the grammar** | one row variable only |
| Row-based protocol dispatch | **Not implemented** | — |

## See also

- [Types](./types.md) — records and their closed form.
- [Generics](./generics.md) — type parameters.
- [Grammar reference — Types](../reference/grammar-ebnf.md#2-7-types) — the
  formal `record_type` production, which is the authority here.
