---
sidebar_position: 3
title: Operators
description: Complete operator table — precedence, associativity, overload protocol.
---

# Operators

Every operator in Verum, by category, with precedence, associativity,
and the protocol you overload to change its behaviour.

## Quick Start {#quick-start}

Exercise arithmetic precedence, bitwise masks, null-coalescing (`??`), and
inclusive ranges (`..=`) in one runnable example:

```verum
fn main() {
    // Arithmetic, bitwise, range, pipe, and null-coalescing operators
    let sum = (3 + 4) * 6;
    assert_eq(sum, 42);
    assert_eq((0x0F & 0x33) | 0x40, 0x43);

    let fallback = Maybe.None ?? 99;
    let present = Maybe.Some(7) ?? 99;
    assert_eq(fallback, 99);
    assert_eq(present, 7);

    let mut total = 0;
    for i in 1..=5 {
        total += i;
    }
    assert_eq(total, 15);
    print(f"operators ok: sum={sum}, total={total}");
}
```

## Precedence table

From **tightest** (evaluated first) to **loosest**.

| Prec | Operators                                                        | Associativity | Overload protocol         |
|-----:|------------------------------------------------------------------|---------------|---------------------------|
| 1    | `.field`, `.method()`, `?.`, `[idx]`, `()`, `?`, `.await`        | left          | `Index`, `IndexMut`       |
| 2    | `-x`, `!x`, `~x`, `&x`, `&mut x`, `&checked x`, `&checked mut x`, `&unsafe x`, `&unsafe mut x`, `*x` | prefix | `Neg`, `Not`, `Deref` |
| 3    | `as` (cast)                                                      | left          | — (compiler-checked cast) |
| 4    | `**` (exponent)                                                  | right         | — (built-in numeric)      |
| 5    | `*`, `/`, `%`                                                    | left          | `Mul`, `Div`, `Rem`       |
| 6    | `+`, `-`                                                         | left          | `Add`, `Sub`              |
| 7    | `<<`, `>>`                                                       | left          | `Shl`, `Shr`              |
| 8    | `&` (bitand)                                                     | left          | `BitAnd`                  |
| 9    | `^` (bitxor)                                                     | left          | `BitXor`                  |
| 10   | `\|` (bitor)                                                     | left          | `BitOr`                   |
| 11   | `==`, `!=`, `<`, `<=`, `>`, `>=`, `in`, `is` / `is not`          | left          | `Eq` / `PartialEq`, `Ord` / `PartialOrd` |
| 12   | `&&` (logical and)                                               | left          | short-circuit             |
| 13   | `\|\|` (logical or)                                              | left          | short-circuit             |
| 14   | `..`, `..=` (range)                                              | left          | —                         |
| 15   | `??` (null-coalesce), `->` / `implies`, `=>`, `<->` (implication / biconditional) | right | —               |
| 16   | `=`, `+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=` | right       | `AddAssign`, `SubAssign`, … |
| 17   | `\|>` (pipe)                                                     | left          | —                         |

**Lower number = tighter binding.** `a + b * c` parses as
`a + (b * c)` because `*` (5) binds tighter than `+` (6).

**Ranges bind tighter than `??` and implication, while `??` and the
implication operators share level 15**: `..` / `..=` is left-associative
at level 14, and `??`, `->` / `implies`, `=>`, and `<->` all share
right-associative level 15 (`a ?? b implies c` groups as
`a ?? (b implies c)`, `a ?? b ?? c` groups as `a ?? (b ?? c)`, and
`P implies Q implies R` groups as `P implies (Q implies R)`). The word
`iff` is accepted only as a step relation inside `calc { ... }` proof
chains, not as a general expression operator.

**The three bitwise operators are three levels, not one** — `&`
tighter than `^` tighter than `|`, as in C. So `a | b & c` is
`a | (b & c)`, and `diff | a ^ b` accumulates `a ^ b` into `diff`
rather than xor-ing `diff | a`.

**Comparison is a single left-associative level**, so `a == b < c`
groups as `(a == b) < c`. Chained comparisons parse and are then
rejected by the type checker (a `Bool` compared with a number); write
`a < b && b < c` instead. `is` and `in` sit on this level too.

**Assignment takes the whole right-hand side**: `x = a ?? b` is
`x = (a ?? b)`. Only the pipeline `|>` (level 17) is looser, so
`x = a |> f` groups as `(x = a) |> f` — parenthesise if you meant to
pipe the value: `x = (a |> f)`.

**A prefix operator binds tighter than `as`**: `-a as Int` is
`(-a) as Int`, and `-2 ** 2` is `(-2) ** 2`.

## Overloadable operators

Implement the listed protocol to make an operator work on your type.

| Operator       | Protocol                 | Method signature                                      |
|----------------|--------------------------|-------------------------------------------------------|
| `a + b`        | `Add<Rhs = Self>`        | `fn add(self, rhs: Rhs) -> Self.Output`               |
| `a - b`        | `Sub`                    | `fn sub(self, rhs: Rhs) -> Self.Output`               |
| `a * b`        | `Mul`                    | `fn mul(self, rhs: Rhs) -> Self.Output`               |
| `a / b`        | `Div`                    | `fn div(self, rhs: Rhs) -> Self.Output`               |
| `a % b`        | `Rem`                    | `fn rem(self, rhs: Rhs) -> Self.Output`               |
| `-a`           | `Neg`                    | `fn neg(self) -> Self.Output`                         |
| `!a`, `~a`     | `Not`                    | `fn not(self) -> Self.Output`                         |
| `a & b`        | `BitAnd`                 | `fn bitand(self, rhs: Rhs) -> Self.Output`            |
| `a \| b`       | `BitOr`                  | `fn bitor(self, rhs: Rhs) -> Self.Output`             |
| `a ^ b`        | `BitXor`                 | `fn bitxor(self, rhs: Rhs) -> Self.Output`            |
| `a << b`       | `Shl`                    | `fn shl(self, rhs: Rhs) -> Self.Output`               |
| `a >> b`       | `Shr`                    | `fn shr(self, rhs: Rhs) -> Self.Output`               |
| `a += b`       | `AddAssign`              | `fn add_assign(&mut self, rhs: Rhs)`                  |
| `a -= b`       | `SubAssign`              | `fn sub_assign(&mut self, rhs: Rhs)`                  |
| (similarly for `*=`, `/=`, `%=`, `&=`, `\|=`, `^=`, `<<=`, `>>=`) |  |  |
| `a == b`       | `Eq`, `PartialEq`        | `fn eq(&self, other: &Self) -> Bool`                  |
| `a < b`        | `Ord`, `PartialOrd`      | `fn cmp(&self, other: &Self) -> Ordering` / `fn partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `a[i]`         | `Index<Idx>`             | `fn index(&self, i: Idx) -> &Self.Output`             |
| `a[i] = v`     | `IndexMut<Idx>`          | `fn index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `*a`           | `Deref<Target = T>`      | `fn deref(&self) -> &Self.Target`                     |

For `T: Neg<Output = Int>`, `-value` returns an `Int` even when `value`
is a record of type `T`. An inherited `Neg` bound supplies the same result
type. A separate protocol on `T` may declare its own `Output`.

Imported nominal binary operators (`==`, `!=`, `<`, `<=`, `>`, `>=`, `-`, and
`Ord.cmp` — including bare and applied sum constructors such as
`Device.CPU == Device.CPU`, `GPUBackend.Metal`, and generic variant wrappers)
resolve through the operand's canonical declaring nominal owner across both
Tier 0 and Tier 1 AOT. An identically named type in another module cannot
hijack a sibling module's operator implementation.

## Callable bounds {#closure-protocols}

Verum does **not** define Rust-style `Fn` / `FnMut` / `FnOnce` protocols.
Instead, higher-order functions constrain callables directly with
function-type syntax:

```verum
fn apply<A, B>(f: fn(A) -> B, x: A) -> B {
    f(x)
}

fn run_with_log<T>(f: fn() -> T using [Logger]) -> T using [Logger] {
    f()
}
```

Function types also compose with `async fn(...) -> ...`, `using [...]`
context clauses, and rank-2 polymorphic binders (`fn<R>(...) -> ...`).

## Non-overloadable operators

These operators have fixed semantics:

| Operator  | Meaning                                                 |
|-----------|---------------------------------------------------------|
| `&&`      | Logical AND, short-circuit (right side skipped if left is false). |
| `\|\|`    | Logical OR, short-circuit.                              |
| `**`      | Exponentiation (built-in numeric operation; right-associative). |
| `=`       | Assignment.                                             |
| `..`      | Exclusive range.                                        |
| `..=`     | Inclusive range.                                        |
| `?`       | Propagate `Result.Err` / `Maybe.None`.                  |
| `.await`  | Future suspension.                                      |
| `is`      | Pattern test (`value is Pattern`, `x is Type`).         |
| `as`      | Type cast (`x as Int`, `&x as *mut T`).          |
| `\|>`     | Pipe — `a \|> f(args)` desugars to `f(a, args)`.        |
| `??`      | Null-coalesce — `a ?? b` = `a.unwrap_or(b)`.            |
| `.`       | Field / method access.                                  |
| `?.`      | Optional chaining — `a?.b` = `a.and_then(\|x\| x.b)`.   |
| `..`      | Rest / record-update (in patterns and record exprs).    |
| `@`       | Pattern alias binding; `x @ Pattern` binds `x` *and* tests. |
| `->`      | Function type / return type arrow.                      |
| `=>`      | Match-arm arrow / closure / lambda.                     |

## Range operators

Both bounded operators construct a `core.base.iterator.Range<T>`. The value
records whether iteration includes the upper bound. A function accepting
`Range<Int>` can receive either spelling.

| Expression | Values yielded |
|------------|----------------|
| `1..4`     | 1, 2, 3        |
| `1..=4`    | 1, 2, 3, 4     |
| `2..2`     | Empty          |

In a slice index you can omit either bound. For example, `&bytes[1..]`
borrows the suffix starting at offset 1 and `&bytes[0..=1]` borrows the
first two bytes. Iterating a range requires an iterator implementation for
its element type.

## Unary reference operators

```verum
&x              // tier-0 managed (CBGR < 15 ns target)
&checked x      // tier-1 compiler-proven (0 ns)
&unsafe x       // tier-2 programmer-proven (0 ns), needs `unsafe` block
&mut x          // mutable reference
&checked mut x
&unsafe mut x
*x              // dereference — safe for &T/&checked T; unsafe for &unsafe T and raw pointers
```

See [language/references](/docs/language/references).

## Compound assignment

`a += b` is sugar for `a = a + b`, but the compiler calls the
`AddAssign` protocol when implemented, avoiding a temporary copy:

```verum
let mut total = 10;
total += 4;                     // desugars to total.add_assign(4)

let mut label = "hello";
label += " world";              // Text implements AddAssign<Text>
```

Every binary arithmetic/bitwise operator has a `*Assign` counterpart.

## The `is` operator

```verum
if value is Maybe.Some(x)    { ... }                 // pattern test, binds x
while result is Pending()    { poll(); }             // loop condition
if x is not None             { use(x); }             // negation
```

`is` has the same precedence as `==`/`<`/`>` (level 11). It's a
pattern **test**; bindings introduced by the pattern scope outside
the test expression where accessible.

:::note{title="is takes no guard, and the type test is a pattern"}

**A guard after the pattern is a parse error.** There is no `is P if cond`;
a guarded pattern test must be written as a `match` with a guarded arm.

    if v is Some2(n) if n > 0 { ... }
    error<E018>: Parse error: unexpected keyword `if`, expected `{`

**The type test is a PATTERN, not an expression.** `let flag = value is Int;`
is refused — "Pattern 'Int' is not a defined constant" — because the grammar
puts `x is Type` under patterns. In pattern position it works:

    let v: Int = 7;
    match v { x is Int => "Int", _ => "other" }     // "Int"

The type test compares the value's runtime type with the declared type.
It does not compare a type-name string index with a variant tag.

See [language/patterns](/docs/language/patterns) and
[language/active-patterns](/docs/language/active-patterns).

:::

## The `as` operator

`as` performs a **compiler-checked conversion** between compatible
primitive, numeric, character, boolean, pointer, reference, and
protocol-object types:

```verum
let n: Int = 3.7 as Int;        // truncates toward zero to 3 (with truncation warning)
let code: Int = 'A' as Int;     // Unicode scalar value (65)
let p: &unsafe Byte = slice.as_ptr();
let b: Byte = n as Byte;
```

`as` does **not** dispatch to the `From` / `Into` protocols and cannot
parse `Text` (writing `"42" as Int` is a type error). For text parsing,
use `Text.parse_int()` or `FromStr.from_str` (for example
`"42".parse_int()` or `Int.from_str(&"42")`). For user-defined type
conversions, call `From.from(...)`, `.into()`, `TryFrom.try_from(...)`,
or `.try_into()`.

## Pipe `|>` and method pipe `|> .method()`

```verum
let sum =
    list
    |> .filter(|x| x > 0)
    |> .map(|x| x * 2)
    |> .sum();

// equivalent to:
let sum = list.filter(|x| x > 0).map(|x| x * 2).sum();
```

For ordinary functions:

```verum
value |> transform(extra_arg)
// desugars to:
transform(value, extra_arg)
```

The method-pipe form (`|> .method(args)`) is grammar-level sugar
for chainable pipelines; see
[language/syntax](/docs/language/syntax).

## Optional chaining `?.`

*Equivalent to:*

| | |
|---|---|
| `user?.address?.city?.name` | returns `Maybe.None` if any step is None |
| `user.and_then(\|u\| u.address)` |  |
| `.and_then(\|a\| a.city)` |  |
| `.and_then(\|c\| c.name)` |  |

Each `?.method()` short-circuits on `Maybe.None`; the result type is
`Maybe<Final>`.

## Null coalesce `??`

```verum
let name = preferred ?? default ?? "anonymous";
// preferred and default are Maybe<Text>; "anonymous" is the final fallback
```

`a ?? b` returns `a.unwrap()` if `a.is_some()`, else `b`. Chains
right-associatively (`a ?? b ?? c` groups as `a ?? (b ?? c)`).

## Error propagation `?`

```verum
fn load() -> Result<Config, Error> {
    let text = read_file(path)?;                     // propagate IoError → Error
    let cfg  = parse(&text)?;                        // propagate ParseError → Error
    Result.Ok(cfg)
}
```

`?` is postfix. On `Result.Ok(v)` it evaluates to `v`; on
`Result.Err(e)` it returns early with `Result.Err(From.from(e))`,
which converts the inner error type via `From`.

Also works on `Maybe`:

```verum
fn first(xs: &List<Int>) -> Maybe<Int> {
    let head = xs.first()?;                          // None propagates
    Maybe.Some(*head * 2)
}
```

## Precedence examples

```verum
a + b * c == b * c + a          // parses as:  ((a + (b * c)) == ((b * c) + a))
let v = x ?? y |> .foo();       // parses as:  let v = (x ?? y) |> .foo();
a && b || c                     // parses as:  ((a && b) || c)
match x is Some(v) && v > 0 { ... }   // parses as: match (x is Some(v) && v > 0)
-x.y                             // parses as:  -(x.y)
```

For ambiguous-looking code, parenthesise.

## See also

- **[Syntax](/docs/language/syntax)** — how operators fit into the
  grammar.
- **[Protocols](/docs/language/protocols)** — `Add`, `Ord`,
  `Display`, …
- **[Patterns](/docs/language/patterns)** — the `is` pattern test.
- **[Error Handling](/docs/language/error-handling)** — `?` in
  context.
- **[References](/docs/language/references)** — `&T` / `&checked T`
  / `&unsafe T`.
