---
sidebar_position: 2
title: Syntax
description: The complete lexical and syntactic surface of Verum.
---

# Syntax

Verum's concrete syntax is defined by the
[grammar reference](/docs/reference/grammar-ebnf). This page is the
reader-friendly tour, one layer below the EBNF grammar and one layer
above the per-feature reference pages.

If you are coming from Rust, TypeScript, Go, or C++, start with
**[Mental Model & Rosetta Stone](/docs/getting-started/mental-model)**
for a side-by-side map of the key surface conventions:

- **One type form**: `type Name is ...;` defines records, sum types, newtypes, aliases, refinements, and protocols.
- **Dots everywhere**: `.` separates modules, types, variants, and associated items — Verum never uses `::`.
- **`@` for compile time, never `!`**: attributes (`@derive(...)`), meta-functions (`@cfg(...)`), and macros (`@sql_query(...)`) use `@`; built-in functions (`print(...)`, `assert(...)`, `panic(...)`) are ordinary calls.
- **Expression-oriented blocks**: `if`, `match`, `loop`, and `{ ... }` produce values; a trailing `;` discards a block's value to `()`.

```verum
mount core.io.print;

type Point is { x: Float, y: Float };

public fn norm_sq(p: &Point) -> Float
    ensures result >= 0.0
{
    p.x * p.x + p.y * p.y
}

fn main() {
    let origin = Point { x: 3.0, y: 4.0 };
    print(f"norm^2 = {norm_sq(&origin)}");
}
```

## Syntax quick-reference table {#syntax-quick-reference}

| Construct | Verum syntax | Note |
|---|---|---|
| Record (struct) | `type Point is { x: Float, y: Float };` | Semicolon terminates `type` declarations |
| Sum type (enum) | `type Result<T, E> is Ok(T) \| Err(E);` | Qualified with `.` (`Result.Ok(v)`) |
| Protocol (trait) | `type Show is protocol { fn show(&self) -> Text; };` | Implemented via `implement Show for T { ... }` |
| Newtype & refinement | `type Port is Int { 1 <= self && self <= 65535 };` | Checked statically or via SMT |
| Import | `mount core.collections.{List, Map};` | Dots everywhere — never `::` |
| Format string | `f"x={x}, y={y:.2}"` | No `format!` macro |
| Built-ins & macros | `print("hi")`, `assert(ok)`, `@derive(Clone)` | `@` for compile time; never `!` |
| Pattern test | `val is Maybe.Some(x)` | Replaces `matches!` |

## Lexical structure

### Keywords

Verum keeps its core reserved vocabulary small: only **3 core keywords**
are unconditionally reserved across the entire grammar:

```
let   fn   is
```

In addition, **51 further keywords** are refused in binding position
(`let <name> = ...`, function parameters, and pattern bindings) —
covering control-flow words (`if`, `else`, `match`, `for`, `while`,
`loop`, `return`, `break`, `continue`), declaration and modifier words
(`type`, `mount`, `async`, `mut`, `ref`, `const`, `static`, `unsafe`,
`public`, `pub`, `private`, `where`, `move`, `with`, `checked`, `view`),
and boolean literals (`true`, `false`).

The remaining keywords are **contextual** — they act as keywords only
where the grammar expects them and as ordinary identifiers elsewhere.
For example, `protocol` introduces a protocol in
`type Show is protocol { ... };` and is an ordinary variable name in
`let protocol = "https";`.

Keyword categories (see **[Keywords](/docs/reference/keywords)** for
the full normative breakdown of the 3 core reserved keywords, the 51
keywords refused in binding position, and all contextual keywords):

| Category            | Representative members                                               |
|---------------------|----------------------------------------------------------------------|
| **Core reserved**   | `let`, `fn`, `is`                                                    |
| **Primary**         | `type`, `where`, `using`                                             |
| **Control**         | `if`, `else`, `match`, `for`, `while`, `loop`, `break`, `continue`, `return`, `in` |
| **Async & errors**  | `async`, `await`, `spawn`, `defer`, `errdefer`, `yield`, `throw`, `throws`, `select`, `nursery`, `biased`, `try`, `recover`, `finally`, `on_cancel` |
| **Modifiers**       | `mut`, `const`, `unsafe`, `pure`, `static`, `meta`, `cofix`, `extern`, `move`, `ref`, `volatile`, `default` |
| **Visibility**      | `public`, `pub`, `internal`, `protected`, `private`                  |
| **Module & context**| `module`, `mount`, `link`, `implement`, `context`, `protocol`, `extends`, `self`, `super`, `cog`, `as`, `provide`, `inject`, `layer`, `ffi` |
| **Contracts**       | `requires`, `ensures`, `invariant`, `decreases`, `result`, `some`    |
| **Proof**           | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies`, `tactic` |
| **Types**           | `affine`, `linear`, `inductive`, `coinductive`, `stream`, `tensor`, `dyn`, `checked`, `view`, `with`, `unknown`, `typeof`, `Self`, `Type`, `Prop`, `Level`, `universe` |
| **Values**          | `true`, `false`                                                      |

Verum has no `null` keyword or literal; absence is represented by
`Maybe.None`. The complete enumeration is normative and lives in
**[Keywords](/docs/reference/keywords)**.

### Identifiers

```ebnf
ident_start    = letter | '_' ;
ident_continue = letter | digit | '_' ;
identifier     = ident_start , { ident_continue } ;
```

Identifiers are sequences of Unicode letters, digits, and underscores,
starting with a letter or underscore. Type names and constructors
conventionally use `UpperCamelCase`; functions and variables use
`snake_case`; constants use `SCREAMING_SNAKE_CASE`. These conventions
are not enforced by the compiler.

### Numeric literals

Integer and float literals may include underscores as digit separators
and optional type suffixes.

```verum
42             // Int (default, 64-bit signed)
42i32          // Int32
42u64          // UInt64
1_000_000      // underscore separator
0xFF           // hex
0o77           // octal
0b1010         // binary
0xDEAD_BEEF    // hex with separator
0xFF_u8        // hex with suffix (underscore separates hex digits from suffix)

3.14           // Float (default, Float64)
3.14f32        // Float32
2.7e-3         // scientific notation
1.5e10f64      // explicit Float64
```

Decimal, binary, and octal integer literals accept direct suffixes
(`42u64`, `0b1010u8`) or underscore-separated suffixes (`42_u64`).
Hexadecimal literals require an underscore before the suffix (`0xFF_u8`)
so hex digits `a–f` are unambiguous.

Integer suffixes:

```
i8  i16  i32  i64  i128  isize
u8  u16  u32  u64  u128  usize
```

Float suffixes:

```
f32  f64
```

### String literals

Four forms:

```verum
"hello"                           // plain string, escapes processed
"""raw
multiline
no \n escapes"""                  // raw multiline string

b"bytes only, ASCII"              // byte string — produces &[Byte]
f"interpolated {expr}"            // format literal — produces Text
```

Byte string literals produce immutable `&[Byte]` values. Their length
includes embedded zero bytes. A `\xNN` escape encodes one byte. Making
the binding mutable permits replacing the reference while preserving the
literal's read-only storage.

### `format(fmt, …args)`

`format("…", args…)` is a **compile-time desugar** that rewrites into an
interpolated string literal and shares the same lowering pipeline as
`f"…"`. Both forms produce a `Text` value.

```verum
format("released_{}", id)          // ≡  f"released_{id}"
format("a={}, b={}", 1, 2)         // ≡  f"a={1}, b={2}"
format("spec {:?}", v)             // ≡  f"spec {v}"  (spec is stripped)
format("escaped {{ and }}")        // ≡  f"escaped {{ and }}"
```

Supported placeholder forms in `format`:

| Form         | Meaning                               |
|--------------|---------------------------------------|
| `{}`         | anonymous positional splice           |
| `{:spec}`    | anonymous with spec (spec discarded)  |
| `{{` / `}}`  | escaped literal `{` / `}`             |

Positional (`{0}`) and named (`{x}`) placeholders are **not** supported
by the `format(...)` desugar. Use `f"{x}"` directly for named splices.

Arity rule: the number of `{…}` placeholders must equal the number of
supplied arguments after `fmt`. A mismatch leaves the call unchanged,
and type checking reports `undefined function: format`.

### Format specifiers in `f"…"`

Unlike the `format(...)` desugar above — which discards specifiers — an
**f-string literal renders** them. The following forms are applied to
the interpolated value:

| Specifier | Effect | Example → output |
|-----------|--------|------------------|
| `{:?}` | Debug representation | `f"{Some(5):?}"` → `Some(5)` |
| `{:x}` / `{:X}` | Hex, lower / upper | `f"{255:x}"` → `ff` |
| `{:b}` | Binary | `f"{5:b}"` → `101` |
| `{:o}` | Octal | `f"{8:o}"` → `10` |
| `{:N}` | Minimum width `N` | `f"[{42:6}]"` → `[    42]` |
| `{:0N}` | Zero-padded width | `f"{42:06}"` → `000042` |
| `{:<N}` / `{:>N}` | Left / right align | `f"[{42:<6}]"` → `[42    ]` |
| `{:^N}` | Centre align | `f"[{42:^6}]"` → `[  42  ]` |
| `{:.N}` | Float precision (`N` fractional digits) | `f"{3.14159:.2}"` → `3.14` |
| `{:+}` | Explicit sign | `f"{42:+}"` → `+42` |

Numbers right-align by default; `<`, `>`, and `^` override alignment.
Precision and width compose (`f"{3.14159:8.2}"` → `    3.14`).

:::note{title="`{:e}` is accepted and ignored"}
`f"{31415.9:e}"` prints `31415.9`, not `3.14159e4` — the specifier is
parsed and dropped rather than rejected, so a program asking for
scientific notation receives plain decimal output with no diagnostic.
The `LowerExp` and `UpperExp` protocols exist in `core/text/format.vr`
but format-specifier lowering does not yet dispatch to them.
:::

Raw multiline strings (`"""..."""`) do not process escape sequences and
do not interpolate. Embedded `"` and `""` need no escaping; a run of
three or more consecutive `"` closes the literal, with any excess quotes
beyond the closing `"""` retained as literal trailing quotes:

```verum
let r1 = """content with " inside""";        // content with " inside
let r2 = """"quoted value"""";               // "quoted value" (4 closing quotes -> 1 literal " + """)
let r3 = """""double-quoted""""";            // ""double-quoted"" (5 closing quotes -> 2 literal "" + """)
```

For multiline strings with interpolation, use `f"""..."""` (with
`{expr}` splices and raw literal segments) or tagged multiline literals
such as `sql#"""..."""` (which support `${expr}` interpolation).

### Tagged literals

```verum
json#"{...}"           sql#"""SELECT..."""
rx#"[0-9]+"            url#"https://example.com"
d#"2026-04-17"         ip#"2001:db8::1"
```

Tagged literals carry a domain tag that assigns a nominal type
(`Json`, `SqlQuery`, `Regex`, `Uri`, `DateTime`, `IpAddr`,
`ShellCommand`, …) rather than plain `Text`. In the default CLI pipeline,
`json#` and `sh#` receive parse-time structural checks and `sh#` lowers
directly to `ShellCommand`; full compile-time content parsing via
`LiteralRegistry` runs in `MacroExpansionPhase`
(`verum_compiler::api::compile_with_config`). See
**[Tagged Literals](/docs/language/tagged-literals)** for the full
registry and current validation boundaries.

### Character literals

```verum
'a'          // simple Unicode scalar
'\n'         // escape
'\\'         // backslash
'\''         // apostrophe
'\x7F'       // hex byte
'\u{1F600}'  // Unicode scalar by hex code point
```

Single byte-character literals use a `b` prefix (`b'a'`, `b'\n'`,
`b'\x41'`) and have type `Byte`.

### Escape sequences

| Escape        | Meaning               |
|---------------|-----------------------|
| `\n`          | newline               |
| `\r`          | carriage return       |
| `\t`          | tab                   |
| `\0`          | null byte             |
| `\a`          | bell                  |
| `\b`          | backspace             |
| `\f`          | form feed             |
| `\v`          | vertical tab          |
| `\\`          | backslash             |
| `\'`          | apostrophe            |
| `\"`          | double quote          |
| `\xNN`        | hex byte              |
| `\u{NN..NN}`  | Unicode code point    |

Escapes are processed in `"..."` and `f"..."` but **not** in `"""..."""`,
`f"""..."""`, or raw tagged literals (`tag#"""..."""`).

### Boolean literals

```verum
true   false
```

### Context-adaptive literals

Hex colour literals have dedicated standalone literal syntax:

```verum
#FF0000             // hex colour (RGB — 6 hex digits)
#FF0000FF           // hex colour (RGBA — 8 hex digits)
```

Hex color literals take 6 (RGB) or 8 (RGBA) hex digits with no type
suffix. Other sigil forms belong to specific syntactic contexts rather than
standalone literals: `@name(...)` invokes a compile-time meta-function
(unknown names raise `E0410`), and `$ident` / `${expr}` are staging splices
valid only inside `quote { ... }` / `meta` bodies (`M401` outside).

### Comments

```verum
// line comment
/* block comment /* nested block comments are supported */ */
/// doc comment — attaches to the following item
//! inner doc comment — attaches to the enclosing item
```

Block comments (`/* ... */`) **nest cleanly** to arbitrary depth, so you
can comment out regions that already contain block comments.

### Operators

Full precedence and protocol-overloading table in
**[Operators](/docs/reference/operators)**. The high-level families:

| Family              | Operators                                        |
|---------------------|--------------------------------------------------|
| Arithmetic          | `+` `-` `*` `/` `%` `**`                         |
| Comparison          | `==` `!=` `<` `>` `<=` `>=`                      |
| Logical             | `&&` `\|\|` `!`                                  |
| Bitwise             | `&` `\|` `^` `<<` `>>` `~`                       |
| Assignment          | `=` `+=` `-=` `*=` `/=` `%=` `&=` `\|=` `^=` `<<=` `>>=` |
| Range               | `..` `..=`                                       |
| Pipe                | `\|>`                                            |
| Arrow               | `->` `=>`                                        |
| Specification       | `implies` `<->`                                  |
| Optional            | `?.` `??` `?`                                    |
| Path / member       | `.`                                              |

Verum uses `.` uniformly for module paths, associated items, variant
constructors, field access, and method calls — never `::`.

Special operators with keyword-like behaviour:

- `is` — pattern and type test (`value is Some(x)`, `x is Int`, `value is not None`).
- `as` — type conversion / cast (`x as Int`, `x as &T`).
- `in` — membership test (`k in keys`) and loop/quantifier iteration.
- `.await` — future awaiting (`fut.await`).

## Top-level items

A file (module) is a sequence of items. An **item** is any of:

```verum
mount core.io;                                           // import (stdlib module)
public type Color is Red | Green | Blue;                 // type definition
public const MAX: Int = 1024;                            // constant
public static mut LOG_LEVEL: Int = 0;                    // mutable static
module net { /* nested module */ }                       // submodule
fn main() { /* … */ }                                    // function
implement Display for Color { /* … */ }                  // protocol implementation
context Database { /* … */ }                             // context definition
layer AppLayer { provide Database = Pool.new(); }        // context layer
type Serializable is protocol { /* … */ };               // protocol (as a type kind)
extern "C" { fn c_fn(x: Int) -> Int; }                   // extern FFI block
ffi OpenSSL extends Crypto { /* … */ }                   // FFI boundary
pattern Even(n: Int) -> Bool = n % 2 == 0;               // active pattern
meta fn derive_eq<T>() -> TokenStream { /* … */ }        // meta function
theorem add_comm(a: Int, b: Int) -> Bool
    ensures a + b == b + a
{ proof by auto }                                        // theorem
@framework(lurie_htt, "HTT 6.1.0.6")
axiom infinity_topos_presentable<E: InfinityTopos>(e: E) -> Bool
    ensures e.is_presentable();                          // framework axiom
@verify(formal) fn critical() { /* … */ }                // attributed item
```

### Visibility

`public` is the canonical visibility modifier (`pub` is also accepted as
an equivalent shorthand). The module access checker distinguishes these
forms when a declaration reaches it:

- `public` — visible to any module.
- `public(cog)` — visible within the same cog.
- `public(super)` — visible to the immediate parent module only.
- `public(in path)` — visible within the named module and its subtree.
- *(none)* or `private` — private to the defining module.
- `internal` and `protected` — limited to the defining module by the
  current checker. `internal` is not an alias of `public(cog)`;
  `protected` does not grant access to implementing types or submodules.

Source imports can reject restricted declarations before these rules are
applied, and some project loading paths do not preserve their
restrictions. See **[Modules → Visibility](/docs/language/modules#visibility)**
for the import and qualified-access limitations.

### Attributes on items

Items can be prefixed with one or more `@`-attributes:

```verum
@derive(Clone, Eq)
@repr(C)
public type Point is { x: Float, y: Float };

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance - old(to.balance) == amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

See **[Attributes](/docs/language/attributes)** and
**[Attribute Registry](/docs/reference/attribute-registry)**.

## Expression-oriented

Almost everything is an expression. `if`, `match`, `{}`, `loop`, and
control-flow constructs all produce values.

```verum
let status = if code < 300 {
    "ok"
} else if code < 500 {
    "client-error"
} else {
    "server-error"
};

let count = match classify(msg) {
    Priority.High   => 10,
    Priority.Normal => 1,
    Priority.Low    => 0,
};
```

A block `{ s1; s2; expr }` returns `expr`. A trailing `;` converts
`expr` to a statement whose value is `()`.

```verum
fn two() -> Int { 1 + 1 }       // returns 2
fn unit() -> ()  { 1 + 1; }     // returns ()
```

### Divergent expressions

Expressions that never return have type `!` (never). The compiler
treats any expression following them as unreachable.

```verum
fn choose(x: Int) -> Int {
    if x < 0 { panic("negative") }     // panic : !
    else     { x }
}
```

`panic`, `unreachable`, `unimplemented`, `todo`, `return`, `break`,
`continue`, and `throw` are divergent.

## Statements

```verum
let x = 42;                        // binding
let (a, b) = pair;                 // destructuring binding
let mut counter = 0;               // mutable binding
let Some(user) = find(id) else {   // `let else` — diverge on pattern fail
    return not_found();
};
counter += 1;                      // assignment
(a, b) = (b, a);                   // destructuring assignment
defer cleanup();                   // always runs at scope exit
errdefer log_error();              // runs only on error exit
provide Clock = SystemClock.new(); // context provision
foo();                             // expression statement
```

Statements end with `;` except for block-like expressions in statement
position (`if`, `match`, `loop`, `{}`), which auto-terminate.

### Pattern positions

Patterns appear in:

- `match` arms
- `let` bindings
- function parameters
- `if let` / `while let` guards
- `for` loop bindings
- `let else` (refutable)
- destructuring assignment targets

```verum
for User { id, name, email: _ } in users { ... }
if let Maybe.Some(x) = opt && x > 0 { ... }
while let Maybe.Some(line) = reader.next() { ... }
```

See **[Patterns](/docs/language/patterns)** for the full grammar.

## Line endings and semicolons

Semicolons separate statements. The last expression in a block is its
value and is **not** followed by `;`. Adding a `;` turns it into a
statement evaluating to `()`.

```verum
fn two() -> Int { 1 + 1 }          // returns 2
fn unit() -> ()  { 1 + 1; }        // returns ()
```

Line endings are not significant — a Verum program is insensitive to
whether statements span one line or many.

## Paths

A **path** is a dotted sequence of identifiers that names an item:

| Path | Role |
|------|------|
| `core.io.print` | Standard library function |
| `core.collections.Map` | Standard library type |
| `core.math.frameworks.lurie_htt.infinity_topos_characterization` | Framework axiom |
| `self.field` | Current instance or current module |
| `super.function` | Parent module item |
| `cog.types.User` | Current cog root item |

Roots:

- `core` — the standard-library root bundled with every Verum install
  (`core.io`, `core.collections`, `core.math`, `core.async`, `core.net`,
  `core.security`, …).
- `cog` — the root of the current cog (package).
- `self` — the current module.
- `super` — the parent module.

## Generics and type arguments

Type parameters are written in angle brackets after the item name:

```verum
fn identity<T>(x: T) -> T { x }

type Pair<A, B> is (A, B);

implement<T: Ord> SortedList for List<T> { ... }
```

Invocation with explicit types uses the same angle brackets — both in
type position and as call-site type arguments:

```verum
let xs: List<Int> = List.new();
let xs = List.new<Int>();
let n  = identity<Text>("hi");
```

Verum has **no Rust-style turbofish**: `::<T>` is not valid Verum
syntax in the [grammar reference](/docs/reference/grammar-ebnf). The
parser disambiguates `foo<T>(args)` from `foo < T` by lookahead alone.

## `using` context clauses

The `using [...]` clause declares runtime dependencies (contexts) and
canonically appears after the return type of a function or function type:

```verum
fn fetch(url: &Url) -> Response using [Http];

fn send_to_all(msg: &Text) -> ()
    using [Database, Logger, Metrics]
{
    ...
}
```

A single context can drop the brackets:

```verum
fn read(path: &Path) -> Text using FileSystem;
```

The full syntax supports **negative**, **conditional**, **transformed**,
and **aliased** context specifications:

```verum
fn pure_calc() using [!IO, !Random, !State<_>]       // negative — must not use
fn maybe_track() using [Analytics if cfg.prod]       // conditional
fn tx() using [Database.transactional()]             // transformed
fn dual() using [Database as primary,                // aliased
                 Database as replica]
```

:::note{title="Context transform grammar vs shipped transformers"}
The transformed context form parses via
`transformed_context = context_path, context_transform, { ... }` with
`context_transform = '.', identifier, ['(', [transform_args], ')']` in
the grammar. The transform position accepts any identifier; names such
as `transactional()` and `scoped()` illustrate the grammatical shape and
are not built-in transformers shipped in `core/`.
:::

See **[Context System](/docs/language/context-system)** for details.

## Where clauses and contracts

```verum
fn sort<T>(xs: &mut List<T>) where T: Ord { ... }

fn process<T, U>(xs: &List<T>) -> List<U>
    where T: Clone + Debug,
          U: From<T>,
          type U.Item: Display
{ ... }

@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0, from.balance >= amount
    ensures  to.balance == old(to.balance) + amount
    ensures  from.balance == old(from.balance) - amount
{ ... }

fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Signature constraints and contract clauses follow four distinct forms:

- **`where T: Bound`** / **`where type U.Item: Bound`** — generic and
  associated-type constraints.
- **`where meta ...`** — compile-time invariants over generic meta
  parameters.
- **Bare `requires` / `ensures` / `decreases`** — contract clauses on
  function and theorem signatures. Both comma-joined expressions
  (`requires a > 0, b > 0` / `ensures result >= a, result >= b`) and
  repeated clauses on separate lines parse and conjoin their predicates.
  `decreases m, n` declares a lexicographic termination measure.
- **`where ensures ...`** — compact postcondition shorthand
  (`where ensures result >= 0`, or comma-joined
  `where ensures p1, ensures p2`), convenient on single-line signatures.
  Preconditions always use bare `requires` (`where requires` does not
  parse).

Any contract clause may be prefixed with `@ghost` for proof-only
specifications erased at runtime, and `contract#"..."` /
`contract#"""..."""` contract literals are also accepted. See
**[Verification → Contracts](/docs/verification/contracts)** for full
contract semantics.

## Annotations and refinements

Types and functions can carry refinements (predicates that must hold):

```verum
type Probability is Float { 0.0 <= self && self <= 1.0 };

fn safe_divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

See **[Refinement Types](/docs/language/refinement-types)**.

## Assignments

Destructuring assignment reuses the pattern grammar. See
**[Destructuring](/docs/language/destructuring)** for the full matrix
of forms.

```verum
(a, b) = (b, a);
[first, ..rest] = items;
Point { x, y, .. } = origin();
(x, y) += (dx, dy);
```

## What this page omits

Many features have their own dedicated pages. This page covers the
**structural** surface — the shape of the grammar and the rules for
terminals. Semantics and details:

- Types: **[Types](/docs/language/types)**
- Functions: **[Functions](/docs/language/functions)**
- Patterns: **[Patterns](/docs/language/patterns)**
- Memory: **[Memory Model](/docs/language/memory-model)** and **[References](/docs/language/references)**
- Async: **[Async & Concurrency](/docs/language/async-concurrency)**
- Contexts: **[Context System](/docs/language/context-system)**
- Proofs: **[Proof DSL](/docs/language/proof-dsl)**

## See also

- **[Mental Model & Rosetta Stone](/docs/getting-started/mental-model)** — quick syntax map from Rust, TypeScript, Go, and C++.
- **[Grammar (EBNF)](/docs/reference/grammar-ebnf)** — normative grammar.
- **[Keywords](/docs/reference/keywords)** — full keyword list.
- **[Operators](/docs/reference/operators)** — precedence table.
- **[Tagged Literals](/docs/language/tagged-literals)** — tag registry.
