---
sidebar_position: 31
title: Destructuring
description: Tuple, array, record, and nested destructuring in let, assignment, and parameters.
---

# Destructuring

Verum allows patterns on the left-hand side of `let` bindings,
assignments, compound assignments, and function parameters. This page
is the full grammar and semantic reference; for the pattern forms
themselves, see [Patterns](/docs/language/patterns).

The shared property: any place a binding name is valid, a structural
pattern is valid.

## Quick Start {#quick-start}

Destructure tuples, fixed-size arrays with `..`, `let ... else` variants, and
named records in one self-contained program:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Destructuring `let`

### Tuples

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Ignore components:
let (first, _, _, fourth) = four_tuple();

// Single-element tuple requires a trailing comma:
let (a,) = (5,);
```

Destructuring a named owned affine or linear tuple (including function
parameters, partial patterns such as `let (key, _) = entry;`, and transparent
type aliases) transfers ownership of each bound constituent directly without
cloning while retiring skipped constituents at scope exit across both Tier 0
and Tier 1 AOT:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // moves `first`; retires the skipped second element
    first
}
```

Unrestricted tuples continue to copy normally; attempting to move an affine or
linear element out through a dereferenced borrow is rejected.

### Arrays and slices

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // drop the rest
let [.., last] = list;                      // take only the last
let [a, b, .., y, z] = list;                // prefix and suffix

// Exact size — the annotation states the length:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Length checking and initialization"}
**The length is checked.** A pattern whose length disagrees with
`[T; N]` produces `error<E400>: this pattern binds 2 element(s), but the
type is [_; 3]`.

A fixed-size array annotation preserves the initializer, including values
returned by function calls.

A slice pattern is a **lower** bound, so only over-length is an error:
`[first, ..]`, `[.., last]` and `[a, .., z]` against `[Int; 3]` are all
fine, while `[a, b, c, d, ..]` is `error<E400>: this pattern binds at
least 4 element(s), but the type is [_; 3]`.
:::

`..` may appear **once** per pattern. `..tail` binds the remaining
slice; a bare `..` discards.

### Records

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // bind same-named fields
let Point { x, y, .. } = origin();           // grab two, drop z
let Point { x: px, y: py, .. } = origin();   // rename while binding
```

Record destructuring requires the path to the type:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Variants

Variant destructuring combines record and tuple forms. Because a
multi-variant sum type is **refutable**, bare `let` is rejected — use
`let ... else`, `if let`, or `match`:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // refutable tuple variant

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

A bare `let` is valid only for an irrefutable single-variant type.

## Destructuring assignment

Existing bindings on the left can be **reassigned** with the same
patterns:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // parallel swap

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // array-position assignment
```

Record destructuring assignment reassigns existing mutable variables
named by the pattern:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // reassigns local `timeout`
cfg.timeout = timeout;
```

### Compound assignment with destructuring

Compound operators apply component-wise:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else`

When a destructuring may fail — a refutable pattern — use `let else`
to force a diverging fallback:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// The `else` block must diverge (return, continue, break, panic, etc.)
```

After `let else`, the binding is in scope and of the **narrowed** type:
`user: User` (not `Maybe<User>`).

Temporary scrutinees in `let ... else` are owned across the match and
dropped cleanly if execution enters the diverging `else` block
(including on unwind). When a `let ... else` pattern extracts nested
owned, affine, drop-bearing, or generic fields from a retiring
temporary or an affine/linear scrutinee (such as a variant payload
stored inside an affine record), ownership transfers once to the bound
locals without double-dropping the extracted fields or triggering an
illegal clone, while any unmatched or skipped sibling fields drop once
at scope exit across both Tier 0 and Tier 1 AOT.

## If-let chains

Several refutable patterns can chain with `&&` in `if`/`while`:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

The bindings accumulate: `a` is in scope when evaluating `b`'s
pattern, and both are in scope in the body. An `else` branch sees
**none** of them.

`while let` works the same way:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Destructuring in `for`

Loop variables use the full pattern grammar:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Destructuring in function parameters

A parameter's pattern can be any **irrefutable** pattern (tuples,
records, fixed-length arrays):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Rejected — a variant of a multi-variant sum type is refutable:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Patterns on parameters must be **irrefutable** — they must always
match. A refutable pattern (such as a variant of a multi-variant sum
type) in a parameter position is a compile error. Use `match` inside
the body instead when you need a refutable shape.

## Rest and ignore

| Construct  | In tuples/arrays  | In records        |
|------------|-------------------|-------------------|
| `_`        | ignore one slot   | ignore one field  |
| `..`       | ignore middle     | ignore remaining  |
| `..name`   | bind rest as slice | — (not valid in records) |

```verum
let [_, _, x, ..] = items;             // ignore first two, bind third
let [a, _, b, _, c] = five_slot();     // skip even slots
let Point { x, .. } = pt;              // records use .. to skip
```

## Nested patterns

Patterns nest to arbitrary depth:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

Destructuring, assignment, and `let else` all support nested forms.

## Attributes on patterns

Function parameter patterns can carry parameter-valid attributes such as
`@unused`, `@noescape`, or `@no_alias`:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Function- or type-targeted attributes such as `@must_use` and `@cold`
attach to the function or type declaration rather than to individual
parameters (`W0401`) or `let` bindings (`let` statements do not accept
attributes between `let` and the pattern).

## Grammar

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## See also

- **[Patterns](/docs/language/patterns)** — pattern grammar and match arms.
- **[Active Patterns](/docs/language/active-patterns)** — user-defined
  pattern matchers.
- **[Syntax](/docs/language/syntax)** — expressions and statements.
