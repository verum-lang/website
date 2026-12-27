---
title: Refinement patterns you'll actually use
description: Domain-modelling with refinement types — the common idioms and their trade-offs.
---

# Refinement patterns

Refinement types attach a predicate to a type: every value of the
refinement must satisfy the predicate. The formal verification engine
checks this at compile time; there is no runtime cost unless the
refinement is validated at a dynamic boundary (deserialization, FFI).

For the grammar and formal details, see
[language/refinement-types](/docs/language/refinement-types). This
page is the menu of recipes.

## Quick Start {#quick-start}

Define bounded domain aliases (`Port`, `Percentage`) and a refined parameter
predicate checked directly by the type system:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Choosing a refinement form {#choosing-a-refinement-form}

| Form | Syntax | Scope | Best for |
|---|---|---|---|
| Inline type refinement | `Int { self > 0 }` | Single value or alias | Reusable domain scalars (`Port`, `Percentage`, `NonEmpty<T>`) |
| Whole-record `where` | `type R is { ... } where self.head < self.capacity;` | Cross-field invariant | Structs whose fields constrain one another (ring buffers, intervals) |
| Function `requires` | `fn f(a: Int, b: Int) where requires b != 0` | Cross-parameter precondition | Relationships between two or more arguments |
| Function `ensures` | `where ensures result >= lo && result <= hi` | Postcondition on `result` | Guaranteeing output properties for downstream callers |
| Dependent `meta` parameter | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Compile-time size parameter | Parameterised length/dimension bounds without fixed arrays |

## Numeric bounds

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

Arithmetic preserves refinements where the verification engine can prove it:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // still positive; compiler verifies
}
```

For operations that don't obviously preserve the predicate, the compiler
asks for a proof — usually `@verify(formal)` or an explicit `ensures`.

## Length-indexed collections

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // indexing is safe — the refinement proves it
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // division safe — len > 0
}
```

### Length-indexed vectors

For static-sized vectors, use an array type, not a refined list:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // no length check
}
```

`[Float; 3]` is a distinct type from `List<Float>`; the length is in
the type, not a predicate.

## Structural invariants

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

Predicates expressed through user-defined functions rather than built-in
arithmetic or bounded quantifiers require reflection; see
[verification/refinement-reflection](/docs/verification/refinement-reflection).

## Pattern-validated text

For length and character-class invariants, refine `Text` directly with
decidable predicates:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

For full regular-expression formats (emails, slugs, UUIDs), do **not**
call `self.matches(...)` in a refinement predicate: `Text.matches`
iterates literal substring occurrences rather than evaluating a regular
expression, and compile-time refinement checking does not discharge
arbitrary runtime regex calls. Validate those formats once at the system
boundary with `core.text.regex.Regex.new` and wrap the validated value in
a nominal newtype:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

See [cookbook/regex](/docs/cookbook/regex) and
[cookbook/validation](/docs/cookbook/validation) for complete boundary
validation patterns.

## Cross-parameter refinements

When one parameter constrains another:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` says "`hi` must not be less than `lo`". The
return refinement is the clamped result.

For complex cross-parameter constraints, use `requires`:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

The verification obligation at each call site is
`0 <= start && 0 <= len && start + len <= s.len()`; fail to satisfy any
clause and compilation rejects the call.

## Record-level invariants

A refinement on a record type constrains the whole value, tying
fields together:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

The trailing `where` is a whole-record predicate: "whenever `balance` is
non-zero, a `last_activity` timestamp must be recorded" — the kind of
invariant that can only be stated across multiple fields.

### Tuple refinements

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // non-negative by refinement
}
```

## Invariants that survive operations

Use `ensures` clauses on mutating functions to preserve refinements:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

The formal verification engine discharges the postconditions: insertion
at `partition_point` preserves sortedness, and the length grows by 1.

### Read-only observation

Methods that merely *observe* a refined value are free:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // last element is max (sorted)
    }
}
```

## Refinement on function results

Tag the return type:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

The `{ self implies u.email.is_some() }` refinement on a `Bool` return
says: "if the result is true, `u.email.is_some()` holds." Useful for
*refined predicates* — returning a flag and an invariant.

## Using refinements the engine already understands

Sometimes the predicate lies directly in built-in decidable theories —
arithmetic, bitwise operations, indexing, bounded quantifiers — and
needs no reflection at all:

```verum
type NonNegative is Float { self >= 0.0 };               // decidable arithmetic
type Bounded     is Int   { 0 <= self && self <= 100 };  // decidable arithmetic
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // bitwise
```

Custom structural helpers need reflection — write the helper so it
qualifies (pure, single expression):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

See [verification/refinement-reflection](/docs/verification/refinement-reflection).

## Conversion and coercion

Refined types are **subtypes** of their base. Widening from a refined
type to its base type is automatic:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // automatic widening
}
```

To narrow (`Int` → `Positive<Int>`), you must prove the predicate:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // branch condition proves self > 0
    else     { Maybe.None }
}
```

The `if x > 0` branch gives the verification engine the fact it needs to
prove `x` satisfies `self > 0`. Note that refinement checks are enforced
on parameters, returns, fields, `let` bindings, variant payloads, and
named refinement types — not on bare inline predicates placed inside a
generic type argument (such as `Result<Int { self >= 0 }, E>`). Put the
refinement on a named domain type or directly on the return type.

## Pitfalls

### Overconstraining is expensive

A function taking `NonEmpty<T>` demands every caller prove the list
is non-empty at compile time. Reserve refinements for genuinely
load-bearing invariants.

Prefer refinements when:
- The invariant is a precondition for safety (indexing, division).
- The invariant is load-bearing for correctness (balance ≥ 0).
- The type boundary is where the invariant matters.

Avoid refinements when:
- The invariant is opportunistic (performance hint).
- The invariant is easy to prove locally but hard to prove globally.
- The check has negligible cost at runtime (`if` + early return).

### Non-monotone refinements

`Sorted<T>` is preserved by `.push` only if the new element is `>=`
the last one. If you frequently add arbitrary elements, use
`List<T>` and convert with `.sort()` only when sortedness is needed.

### Refinements on mutable shared state

Refinements on `&mut T` track invariants across observations, but a
`Shared<Mutex<T>>` holding a refined `T` only enforces the invariant at
lock boundaries — between acquiring the guard via `lock()` and
`drop(guard)`, intermediate mutations can leave the inner value
transiently off-spec. Design refinements to hold at **release points**,
not mid-mutation.

### Cost at compile time

Heavy refinements increase verification time. If build times grow,
annotate hot spots with `@verify(fast)` or use `@verify(runtime)` on
non-critical paths.

## See also

- **[language/refinement-types](/docs/language/refinement-types)** —
  the syntax reference.
- **[verification/refinement-reflection](/docs/verification/refinement-reflection)** —
  which functions reflect, and what they become.
- **[language/dependent-types](/docs/language/dependent-types)** —
  when a refinement needs a value in the type.
- **[verification/smt-routing](/docs/verification/smt-routing)** —
  how hard refinements are dispatched.
- **[tutorials/refinement-types](/docs/tutorials/refinement-types)** —
  a worked example.
- **[tutorials/verified-data-structure](/docs/tutorials/verified-data-structure)** —
  refinements that survive mutations.
