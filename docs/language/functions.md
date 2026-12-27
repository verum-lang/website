---
sidebar_position: 8
title: Functions
description: "Verum documentation: Functions."
---

# Functions

## Quick Start {#quick-start}

Combine a `pure fn`, a higher-order function parameter (`fn(Int) -> Int`), and
a `&mut` parameter update in one runnable example:

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## Anatomy

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

From outside in:

- `public` — visibility; `pub` is also accepted.
- `async` — permits asynchronous operations; the call runs eagerly and returns its declared result.
- `fn` — function declaration.
- `callback: async fn(&mut Int) -> Int` — a callable parameter with an explicit asynchronous contract.
- `counter: &mut Int` — a mutable reference parameter.
- `-> Int` — the result type, without an implicit future wrapper.
- `{ ... }` — the body; its final expression supplies the result.

Generic parameters, `using [...]` context requirements, typed error boundaries,
and preconditions or postconditions are separate signature components. Contexts
provide runtime dependencies; computational properties describe operations
inferred from the body. A callable annotation does not establish purity.
See [context injection](./context-system.md),
[error handling](./error-handling.md), and
[async and concurrency](./async-concurrency.md).

## Function modifiers

Visibility precedes function modifiers (`visibility` and `function_modifiers`
are separate productions in `verum.ebnf`). Visibility forms are `public` (or
shorthand `pub`), `public(cog)`, `public(super)`, `public(in path)`,
`internal` (currently restricted to the defining module), `protected`, and
`private` (default when omitted).

Order matters for `function_modifiers`:

| Modifier | Meaning | Implies |
|----------|---------|---------|
| `pure` | requests a check of inferred computational properties | no context-clause expansion; see the limitations below |
| `meta` / `meta(N)` | compile-time executable at stage N | `pure`; may `using` meta contexts only |
| `async` | executes eagerly and returns the declared result | use `spawn` for a separate task; explicit futures have their own polling contract |
| `cofix` | coinductive fixpoint (corecursive) | must satisfy a productivity check |
| `unsafe` | may perform unchecked operations | callers require `unsafe { ... }` block |

Modifiers and context requirements express different contracts. In particular,
`async` does not request purity, and `using [...]` declares runtime dependencies
rather than a set of computational properties.

### Signature order template {#signature-order-template}

Every Verum function signature follows one canonical clause order (`grammar/verum.ebnf`):

```verum
@verify(formal)                                 // 1. attributes
public                                          // 2. visibility (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modifiers (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. runtime DI contexts
    where T: Display                            // 6. generic bounds
    requires items.len() > 0                    // 7. preconditions
    ensures result >= 0                         // 8. postconditions
{
    items.len()
}
```

### Purity and computational properties

`pure fn` checks the computational requirements of its body and the
callables it invokes. Its property rule excludes `IO`, `Async`, `Mutates`,
`ReadsExternal`, `WritesExternal`, `FFI` and `Spawns`. It permits
`Fallible`, `Divergent` and `Allocates`: purity does not establish
termination or freedom from failure. Resource-specific property variants
are not all covered by this exclusion rule; see the
[property requirement implementation](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs).

A pure function can update a field of a record it owns. Assigning to the
same field through a mutable reference changes the caller's record and
contributes `Mutates`. Implicit field access through `DerefMut` follows
the same rule. Reading the field preserves the pure bound.

Default argument expressions and `requires`/`ensures` clauses also contribute
to the checked function bound. Unknown operations in these expressions remain
unknown through forwarding wrappers.

A recursive function can satisfy a synchronous callback requirement when the
compiler can follow every reachable call and rule out suspension. This also
applies to mutually recursive functions in different modules. A reachable
asynchronous or unresolved call leaves the bound open. A synchronous recursive
function can still run indefinitely.

Call requirements come from the selected callable's type. A known body
footprint or a declared restriction can establish the required property;
missing information cannot establish purity. In particular, neither
`fn(A) -> B` nor `async fn(A) -> B` alone promises a pure callback.

A parameter of type `pure fn(A) -> B` requires a synchronous callback
whose operations satisfy the pure bound. The same bound applies to a
locally quantified callback such as `pure fn<T>(T) -> T`.

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

Calling a borrowed pure function checks its invocation. Taking ownership
also requires accounting for cleanup of its captures. In a type index,
a context-free pure callback applied to stable inputs keeps the identity
of the callback and the order of its arguments. For example, given
`p: C.at(f(x))`, returning `p` as `C.at(g(x))` requires evidence that
the index values agree.

A closure or a named function can satisfy a synchronous callback parameter
when its concrete source methods call other synchronous operations. When
the body iterates over an owned value, the checker follows the selected
`into_iter` and `next` methods and checks cleanup of the cursor and its
elements. A function or closure releases the by-value parameters it still owns
when it returns. Returning an entire parameter passes ownership to the caller.
A callback can pass the only fields of two affine records to a synchronous
function. For example, in `sink(left.take(), right.take())`, each `take`
consumes its record and returns its field. If a record has its own destructor
or an early return leaves it unconsumed, its cleanup still counts toward the
callback's bound.
A record constructor that stores a copy of a callback keeps its captures alive
in the returned record. An input record with its own `Drop` can still run that
destructor when the original copy leaves scope. An unknown operation in any
of these paths leaves the callback bound open.
For example, a callback can parse a `Text` with `parse_int()`, transform
the success value with `Result.map` and transform the error with
`Result.map_err`. Both transformations must satisfy their declared
synchronous callback types. Passing an asynchronous transformation fails
at the call that requires it.

The same rule applies to `@intrinsic(...)`: checking its operands does not
establish the operation's computational properties. Without a known operation
contract, the checker retains an unrestricted footprint and refuses to use it
as evidence of purity. Operations lowered to constants obtain their pure
contract from the canonical VBC registry; this does not grant purity to
runtime operations or their arguments. Checked scalar addition, subtraction,
multiplication and signed division have a value-construction bound: they may
allocate their `Maybe` result and fail to allocate, but do not call user code or
access external state. Arithmetic overflow is represented by `Maybe.None`.
This bound also applies to selected data constructors, independently of the
requirements of their arguments. Statements excluded by the compilation
target’s `@cfg` predicates contribute no properties.

A bodyless intrinsic declaration inherits only the bound established by its
selected VBC lowering, including through imported aliases. An intrinsic
annotation on a source body does not replace checking that body. A synchronous
bound excludes suspension; it does not establish purity or remove the
requirements of argument expressions. Unclassified operations remain unrestricted.

Text byte length and byte views, slice length, and built-in slice/array pointer
views have a value-construction bound. They read the supplied input and may
allocate or fail; their operand computations retain their own requirements.

A reference-only wrapper can preserve an intrinsic's bound before its full
body is checked when it forwards declared parameters directly to that selected
operation. Generic parameters must belong to the declaration, argument types
must agree exactly, and any scalar conversion must pass the ordinary cast
check. Extra executable work, hidden inputs or an unproved conversion do not
inherit this evidence.

After a method body is checked, its inferred bound remains attached to that
method for direct calls and use as a function value. Another method with the
same name cannot supply that evidence.

When a record field and an instance method have the same name, a member
expression reads the field. Otherwise, a selected method such as
`counter.read` keeps the concrete receiver type when it becomes a callable.
Its ordinary parameters, result and async bound still apply. For example,
an `async fn read(&self, n: Int) -> Int` method may be stored as
`async fn(Int) -> Int`. A consumer requiring `fn(Int) -> Int` rejects it.
An imported `pure fn` signature supplies a synchronous bound even when its
implementation body is unavailable.

Inferred property information can be unavailable for forward calls and
imported declarations. A call without sufficient evidence can therefore be rejected
inside a pure function even when its implementation is pure. There is no
general guarantee of declaration-order-independent property inference or
complete property transport through compiled libraries.

Context requirements are separate. `using [C]` declares a runtime dependency
and is disallowed in a pure function. `using [!C]` is not a purity annotation,
and exclusion of context use from the
body is not fully enforced. Computational properties such as IO are not
implicitly available context declarations. See
[context injection](./context-system.md) for the supported context checks.

## Parameters

Parameter patterns, not just names:

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

The receiver parameter uses the dedicated forms:

```verum
fn method(&self) { ... }               // immutable borrow
fn mutate(&mut self) { ... }           // mutable borrow
fn consume(self) { ... }               // by value
fn read_checked(&checked self) { ... } // proven-safe borrow
```


On a safe synchronous function, `@noescape` on a named `&T` or `&mut T`
parameter limits the borrow to the call. The implementation can read the
referent and can modify it through a mutable reference. Returning the
borrow, storing it in a surviving object, or capturing it in a returned
closure is a lifetime error. A reference already stored inside the
referent keeps its own lifetime when copied.

A `move` closure can own a record and pass it to a scoped function on each
call. If that function copies a shared reference from the record into its
result, the result borrows the original referent. A reference to the
capture's own field stays within the call.

The same attribute on `&self` or `&mut self` scopes the borrow of the receiver
to the call. A method can return a reference previously stored in the receiver
when its referent lives long enough. Borrowing the receiver's own storage and
returning that borrow is a lifetime error.
A method such as `pair.exchange(first, last)` can return both previous values
and store two new references. Each new referent must stay alive while the
caller uses the corresponding stored reference.

A protocol implementation inherits this requirement at the receiver or argument
position, including when the implementation uses a different parameter
name. Callers can pass a local buffer through either a generic protocol
bound or a dynamic protocol receiver.

### Default parameter values

Trailing parameters can declare default value expressions evaluated whenever a
call omits those arguments:

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // evaluates to 42 using the declaring module's seed
}
```

Default argument evaluation enforces four compile-time contracts:

- **Lexical scope isolation.** An omitted default expression evaluates in its
  declaring module's lexical scope (resolving the declaring module's constants,
  helpers, types, and receiver scope). It never captures caller locals,
  caller-module bindings, caller return-type hints, or caller generic bindings.
- **Cycle and depth rejection.** Direct and mutual cyclic default argument
  chains are rejected at compile time, and nested default argument elaboration
  is bounded to a maximum nesting depth of 8.
- **Declared scalar carriers.** Serialized literal defaults are validated
  against the parameter's declared semantic scalar carrier rather than an
  erased pointer ABI slot or textual type hint. Pointer-width integer aliases
  (`USize`, `UIntSize`, `usize`, `ISize`, `IntSize`, `isize`, and transparent
  type aliases over them) retain their signedness and full 64-bit domain
  (`0..=18446744073709551615` for `USize`;
  `-9223372036854775808..=9223372036854775807` for `ISize`). Integer literal
  suffixes must match the declared carrier; out-of-range literals, mismatched
  suffixes, and scalar literal defaults on raw pointers or unsafe references
  (`*const T`, `*mut T`, `&unsafe T`) are rejected.
- **Archive-imported defaults.** Scalar literal defaults serialize in module
  metadata and replay across compiled archive boundaries with full carrier
  checking. Non-literal default expressions depend on their defining lexical
  scope and are rejected with an explicit diagnostic when omitted in a call to
  an archive-imported function rather than silently failing or reporting a
  wrong-arity error.

### Names in function types

A named input in a function type can appear in later input types and in
the result. Each call substitutes its arguments in the order they were
passed. Here the result is indexed by the two values supplied to `op`.

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

A context-free `pure fn` declaration can supply an index. For example,
`difference(left, right)` and `difference(right, left)` select distinct
indices. An import alias preserves the identity of the original function.

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

A nested function type can use an outer input. An inner input with the
same name shadows it. A name introduced inside a refinement such as
`Int where |x| true` is local to its predicate.

## Return

The last expression in the body is the return value. `return expr;`
is a control-flow operator for early return.

An omitted return annotation can be inferred from the function body. Use an
explicit return type at a public boundary; a function that returns no value
has type `()`.

A generic function can return the result of a borrowed method on a parameter
it owns. In this example the cursor is consumed when `take_first` returns.
The selected `next` implementation determines whether its item can outlive
the cursor.

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

A cursor that yields an integer can return it by value. A cursor that copies
a shared reference from a field can return that reference for as long as
its original target lives. Returning a reference to an integer stored
inside the cursor produces `E312` because the cursor's storage ends at
the return. The same check applies through a forwarding function and
through an imported declaration.

A worker can keep a reference to caller-owned data across a pending poll.
For example, a wrapper can call `self.work.read(&mut self.clock)` and return
the worker to the caller. If the selected `read` stores a reference to the
wrapper's clock in the returned worker, the call produces `E312` because
the clock is destroyed with the wrapper. The same check applies when the
caller imports the implementation from an archive.

The same rule applies when a function takes a worker out of a mutable
`Maybe<F>` slot. It can put the worker back on `Pending` and read a result
from caller-owned data on the next poll. Storing a reference to the poll's
temporary context in the worker produces `E312` even when the function
returns only a Boolean.

A static method can return the same kind of result. For example, an
implementation of `Source<T>` can declare
`origin<I: Feed<Item = T>>(input: I) -> T`. If the selected `read` method
copies an existing reference from `input`, `Source<&Int>.origin(input)`
returns a reference to the original integer. That integer must outlive
the result. The same requirement applies when `origin` forwards `input`
to a generic helper that calls `read`.

A tuple can carry the method result alongside its original input. Here
`pair(73)` returns `(73, 73)`. For a record with a shared-reference field,
the selected `clone` may copy the field's existing reference when its target
outlives the returned pair.

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

A declared `List<T>` result supports copying directly produced packed
numeric arrays into a new growable list, subject to the
[array return limitations](./types.md#returning-an-array-as-a-list).
This applies at the function or closure's own return boundary.

Error propagation with `?` uses the nearest function or closure's return
boundary, unless a `try` in that same callable handles the failure.
Expected types for record fields, arguments and annotated locals do not
replace the callable's return type. See
[error propagation](/docs/language/error-handling).

## Generator functions

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**A generator declares the type it YIELDS, not the type it returns.**
`fn* fibonacci() -> Int` is a function whose callers receive an
`Iterator<Item = Int>`; the `-> Int` describes one `yield`. Writing
`-> Iterator<Int>` says the generator yields whole iterators.

- `fn*` — sync generator; declare `-> T`, callers get `Iterator<Item = T>`.
- `async fn*` — async generator; declare `-> T`, callers get
  `AsyncIterator<Item = T>`, which is a `Stream<T>`.

`grammar/verum.ebnf` states the rule at the `yield` production
(`fn* range(n: Int) -> Int`), and the standard library writes it the
same way: `core/shell/command.vr` declares
`async fn* stream_lines(&self) -> Result<Text, ShellError>`, yielding
one result at a time.

## Loop invariants and decreases

Loops inside verified functions take two clauses:

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` — must hold at entry and after each iteration.
- `decreases` — a well-founded measure that strictly decreases every
  iteration. Proves termination.

## Contracts

### `requires` — preconditions

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Multiple preconditions can be comma-separated on a single `requires`
clause or conjoined by repeating the `requires` keyword on separate
lines.

### `ensures` — postconditions

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Multiple postconditions may be written either comma-separated on a
single `ensures` clause or by repeating the `ensures` keyword; `where
ensures <expr>` is also accepted for postconditions (`where requires`
does not parse). `result` refers to the return value. See
**[verification → contracts](/docs/verification/contracts)** for the
full clause grammar.

### `old(expr)` in postconditions

`old(expr)` captures the value of `expr` at function entry — useful
for "delta" contracts:

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` — loop contracts

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // true every iteration
        decreases hi - lo                             // strictly decreasing → termination
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

The `invariant` must imply the postcondition when conjoined with the
negation of the loop condition. The `decreases` expression must be a
non-negative, well-founded value that strictly decreases each
iteration — it proves the loop terminates.

### How contracts are discharged

1. `requires` / `ensures` clauses generate SMT obligations in
   **Phase 3a** (contracts) and **Phase 4** (semantic analysis).
2. `invariant + decreases` generate loop-local obligations in
   Phase 4.
3. Each obligation is dispatched to a single solver adapter or the
   portfolio per the function's `@verify(...)` strategy.
4. Results are cached keyed on SMT-LIB fingerprint and reused
   across incremental builds.

See **[verification → contracts](/docs/verification/contracts)** for
the full semantics and **[cookbook → adding verification](/docs/cookbook/adding-verification)** for a guided walk-through.

## Error handling

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` propagates a `Result.Err` or `Maybe.None` through the callable's
  return conversion or its local `try` handler.
- `throw E` constructs and propagates an error. Outside a `try ... recover`
  block, using `throw` in a function without a matching `throws(...)`
  clause emits a compiler warning (declare `throws(...)` on the signature
  or handle the error in `try ... recover`).

## Closures

An ordinary `fn(T) -> U` value can represent a named function or a closure
with a shared environment. A closure uses `|parameters| expression`; write
`|| expression` when there are no parameters.

A callable contract supplies the types of omitted closure parameters. When you
annotate a parameter, it must accept every input the caller can pass. For
example, a closure taking `Bool` cannot fill a `fn(Int) -> Int` parameter.
The same rule applies to `fn<A>(A) -> A` for every choice of `A`.

A cast to a function type requires a callable with a compatible signature.
An integer or raw pointer cannot supply a callback, even inside `unsafe`.

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

This function returns `7`. Closure creation checks every captured value's
original declaration type. Owned captures must have unrestricted usage:
an affine or linear resource cannot enter an ordinary shared callable.
Missing type evidence is a refusal, not permission to copy. Function
parameter and result types do not describe ownership of its environment.

In the interpreter, an immutable capture owns a copy made using the captured
type's ordinary value-copy rules. Copying the resulting callable retains that
same environment. Its captured values are destroyed when the final callable
owner is released. Binding a callable read from a record field retains an
owner too; ending that binding does not invalidate the record's callable.

A generic function can return a closure that calls a supplied function.
When that function returns a copy of a captured shared reference, the
returned reference still points to the original value. In this example
`later(4)` returns a reference to `value`, and `probe_reference()` reads `73`.

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

The original value must live through the last use of the reference. If
the supplied function borrows a field of its own captured receiver, that
receiver must also remain alive while the result is in use.

Pure callbacks carry the same storage requirements when a returned closure
calls them. The input bound `A: Copy` lets each invocation pass its argument
to the first callback and release the original argument synchronously.

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

With doubling followed by adding three, the composition maps 20 to 43.
Reversing the callbacks maps 20 to 46 and 11 to 28. If a generic callback
can return a reference into its own captured storage, the caller must
establish that the reference remains valid. Importing the composition
from a compiled module preserves this check.

An instance method can also be saved as a callable. Evaluating
`let read = make_counter().read` evaluates `make_counter()` once and keeps
the resulting receiver available for each call. The original temporary and
the callable's copy each follow ordinary destruction rules. To save a method
that takes `&mut self` on a record, bind it through a live mutable reference,
such as `let loan = &mut counter; let update = loan.update;`. Calls through
`update` then change `counter`. A mutable record that would require an owning
capture cell receives a diagnostic when that cell has no typed lifecycle.

Mutable captures use shared cells. The check applies to the cell's contents,
so boxing a resource does not bypass its ownership restriction:

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

This function returns `9`: both calls access the same cell. Sharing a
callable does not promise independent state or thread safety. Explicit
references retain their reference type and remain subject to borrow and
lifetime rules; this ownership check does not prove those rules by itself.
Mutable capture cells do not carry the typed lifecycle needed for owned
callable arguments or captured callable owners. Those boundaries refuse the
unsupported carrier; local cell-based invocation remains available in the
interpreter.

Generic closures retain their creator's exact type arguments, independently
of captured values. Those arguments remain available after the creator returns,
including when the closure creates another closure:

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

This function returns `7`. Different instantiations retain separate type
arguments. Invocation, synchronous callbacks and panic recovery use the
closure's own evidence. Native specialization follows closure creation and
specializes nested bodies, removing dynamic type arguments. Native execution requires the callable's exact producer to remain available to
the lowerer. Immutable environments formed and copied locally have typed
lifecycles; callable values crossing parameters, return values, aggregate
storage or control-flow joins are refused when their producer contract cannot
be established. Neither a matching signature nor a pointer with the expected
shape grants that missing authority. Complete reclamation of all named function
values and mutable environments is outside the native lowering contract.

Missing arguments, unresolved associated types and ambiguous legacy generic
slots are refused. A named generic function value needs a complete expected
callable signature to determine its type arguments. Legacy bytecode with
captured values but no declared capture types must be rebuilt.

A closure has its own return and recovery boundary. Its `?` uses its own
return type, whether written explicitly or inferred from its callable
signature. An outer `try` surrounding the closure expression does not
become the closure's handler. See
[nested callables and recovery](/docs/language/error-handling#nested-callables-and-recovery).

## Forward declarations

In `extern` blocks and protocol bodies, `fn` ends with `;` instead of
a body:

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
