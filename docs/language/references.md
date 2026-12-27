---
sidebar_position: 11
title: References
description: "Verum documentation: References."
---

# References

Verum has three reference tiers plus raw pointers. Reference syntax
selects a safety obligation; it does not select the execution backend
or transfer ownership of the referenced value.

| Form | Who establishes validity? |
|---|---|
| `&T` / `&mut T` | Managed references use runtime CBGR validation where needed. |
| `&checked T` / `&checked mut T` | The compiler must establish the required proof. |
| `&unsafe T` / `&unsafe mut T` | The programmer is responsible for validity. |

These are independent of the interpreter/native [execution modes](/docs/architecture/runtime-tiers).
The layouts below describe the CBGR runtime structures, not a stable
foreign-function ABI for every lowered reference.

## Ownership and borrowing at a glance {#ownership-and-borrowing-at-a-glance}

| Form | Ownership | Safety check | Typical use |
|---|---|---|---|
| `T` | Owned value (copy-by-value / move for `affine`) | Compile-time | Default data passing and local values |
| `&T` / `&mut T` | Borrowed managed reference | CBGR header check (~1.2–1.7 ns; `< 15 ns` budget) | Default borrowing everywhere |
| `&checked T` / `&checked mut T` | Borrowed static reference | Compiler escape proof (0 ns) | Proven-local hot loops |
| `&unsafe T` / `&unsafe mut T` | Borrowed unchecked reference | Programmer safety proof (0 ns) | Audited unsafe internals & kernels |
| `Heap<T>` | Unique heap allocation | CBGR header + deterministic drop | Recursive types, stable pinned addresses |
| `Shared<T>` | Atomic ref-counted heap owner | Atomic refcount + CBGR | Shared immutable / interior-mutable state across tasks |
| `*const T` / `*mut T` | Raw C-ABI pointer | `unsafe` required to dereference | FFI boundaries (`extern "C"`) and MMIO |

## Tier 0 — `&T` (managed)

The default. A 16-byte reference (`ThinRef<T>`) consisting of:

- an 8-byte pointer to the object;
- a 4-byte generation tag;
- 4 bytes of epoch/capability metadata.

For unsized types (slices, `dyn Protocol`), the reference is a 32-byte
`FatRef<T>` carrying an additional length or vtable pointer.

**Each dereference** performs one CBGR check against the object's
header, with a `< 15 ns` design target budget (elided to `0 ns` when
escape analysis promotes the reference to `&checked T`). If the
generation has advanced, the check aborts with a `UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**When the compiler can prove the reference cannot dangle**, escape
analysis can select the checked tier for its uses and eliminate runtime
validation. Promotion is a compile-time decision based on the actual
reference flow; a short example alone is not proof of promotion.

A by-value record can hold a mutable reference. For example, if the
record field `entry.current` has type `&mut Cell`, a method taking
`self` can assign to `self.current.value`. Replacing the reference in
`self.current` requires mutable access to the record. Borrowing the
record through `&Entry` grants read access along that path.

## Tier 1 — `&checked T` (zero-cost)

A raw 8-byte pointer with a **compile-time proof** that the pointer is
live for the duration it is used.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` expresses a requirement for a compiler-proven reference.
It is useful at boundaries where the lifetime and aliasing facts are
available to analysis. It is not a cast that makes arbitrary memory
safe, and it does not remove the caller's obligations when the pointer
originated in unsafe code.

`&checked T` is typically used:
- on hot paths where even a per-dereference CBGR check compounds into
  measurable overhead (billions of iterations per frame);
- at function boundaries where the caller naturally provides a short-lived reference;
- in generic numeric / iterator code where the compiler's escape
  analysis is robust.

## Tier 2 — `&unsafe T` (you prove it)

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` has the same 8-byte layout as `&checked T` but requires no
compiler proof. Creating one, passing it, and storing it is safe;
**dereferencing** it requires an `unsafe { ... }` block.

You use `&unsafe T` when:
- interfacing with C code;
- the compiler genuinely cannot verify a property you know to hold
  (e.g., a pointer sourced from a memory-mapped region);
- writing primitives inside `core.mem`.

In application code, `&unsafe T` should be rare — typically confined
to a single function with a comment explaining the obligation.

## Tiers as method receivers

A method's receiver takes a tier the same way any other reference does:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Tier 0
    fn read_fast(&checked self) -> Int { self.value } // Tier 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Tier 2
}
```

All three are methods, called the same way — `c.read_fast()`. The tier
changes the reference-safety obligation. Method lookup still uses the
receiver's declared type.
An owning receiver (`%self`) and a by-value receiver (`self`) are methods
too; only a function with no receiver at all is an associated function,
called as `Counter.new()`.

## Coercion rules

```
&checked T   ≤   &T             (automatic widening)
&unsafe T    ≤   &checked T     (requires `unsafe`)
&T           ↛   &checked T     (requires proof)
&T           ↛   &unsafe T      (requires `unsafe`)
```

## Reaching through a wrapper — `Deref`

`Deref` associates a wrapper with a `Target` and provides a reference to
that target. Field access, indexing, and method lookup can follow this
relationship. The explicit spelling `(*wrapper).method()` makes the
intermediate dereference visible in source.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

In this declaration, `Boxy<Item>` has `Target = Item`. It does not become
`Item`: the wrapper retains its own type and any methods declared on
it. Receiver-owned methods take precedence over looking through a
`Deref` chain. A mutable operation also needs the appropriate mutable
reference and `DerefMut` contract; `Deref` alone does not grant mutation.

Use `&*guard` to borrow the target of a `Deref` implementation. If the
binding is mutable and its type implements `DerefMut`, `&mut *guard`
borrows the same target exclusively. Writes through that reference remain
visible through the guard after the borrow ends.

The caller's generic bounds determine whether a conditional implementation is available on the wrapper. For `value: &Maybe<T>` in a function with `T: Clone`, `value.clone()` returns `Maybe<T>`. A present value clones its payload once. An empty value returns `None`.

A `Deref` target is borrowed even when the wrapper itself is owned.
Calling a method that takes an affine or linear target by value therefore
requires ownership that `Deref` does not supply. Methods taking `&self`
can inspect the target repeatedly. This distinction also applies through
reference aliases and nested dereferences.

`Heap<T>` and `Shared<T>` declare this relationship in the standard
library. When an affine guard implements `Drop`, a reference obtained
through its `Deref` or `DerefMut` implementation can be used only while
the guard is live. This also applies when the guard stores a reference
to data that outlives it. Read or update the protected value before the
guard leaves scope.

**Known limitation:** qualified wrapper receivers,
chained method results, and nested fields through `Deref` still have
compiler gaps in some builds. In particular, a direct access working
in the interpreter does not prove that an imported generic chain
preserves its type through native compilation. Corrections under
validation are not a blanket compatibility guarantee.

## Qualified type identity

A qualified name identifies the declaring module as well as the type.
Mounting the type introduces a local spelling for that identity:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Here `Shared<AtomicBool>` refers to the same type argument as the
qualified spelling, because the explicit mount resolves `AtomicBool`
to that declaration. `Shared<Int>` is a different instantiation.
Two unrelated modules declaring a type with the same short name do
not make those types interchangeable.

The same identity rule applies inside references and nested generic
arguments. Use explicit mounts or qualified names at module boundaries
to make the intended declaration clear; qualification does not perform
a conversion. See [modules](/docs/language/modules).

**Known limitation:** imported signatures and
source-qualified reference parameters still have incomplete type
identity propagation in some compiler paths. Do not shorten a type name
to make an unrelated type acceptable, or treat a field-guess diagnostic
as evidence that the compiler selected the right record layout.

## Resource lifetime

When a function parameter or result requires an `Int`, it can receive a
borrowed integer. For example, a function declared `fn slot(n: &Int) -> Int`
can return `n`, and the caller can use its result as an array index. An
unrestricted record passed this way supplies an independent copy. A parameter
whose selected type is `&T` keeps the reference and its access permissions.

A record can hold a slice into storage owned by its caller. For a field
`data: &[Int]`, `&cursor.data[i]` borrows an element of that storage.
`&cursor.data[start..end]` borrows a range with the same lifetime bound.
A local cursor can return either value while the backing storage remains
alive. Taking `&cursor.data` borrows the descriptor field in the cursor
itself. A method with several returns must satisfy the lifetime bound on
every returning branch.

A method can borrow a field of an element stored in a list. For example, when `row = &rows[i]`, the `clone` method on `row.0` can return a value holding a reference to its own field. The source list must stay alive while the copy holds that reference.

A method taking `@noescape &mut self` and `@noescape other: &Holder<T>`
can return a reference already stored in either holder. Both borrows end
when the call returns. The caller can borrow the receiver again while using
the result, provided that the referenced value stays alive.

A polling frame can hold a worker by exclusive reference and pass a separate
scratch field to the worker’s method. If the worker returns an `&Int` it
already holds, the caller can keep that reference after the frame is consumed.
The original integer must remain alive. A worker that stores a reference to
scratch in its own state would outlive the frame that owns scratch. The
compiler rejects that call even when the method returns an owned integer.
A generic caller checks the selected worker implementation, including when
it imports the protocol and frame from a compiled archive.

A closure returned inside a variant retains each captured value. A concrete
protocol method declared as `fn command(&self) -> Job` can copy an `Int`
field with `let n = self.n` and return `Job.Run(move || n)`. The command
can run after the model goes out of scope. If `n` is a field of type
`&Int`, copying the field keeps the original reference. Its referent must
remain alive through the last use of the command. Taking `&self.n` for an
`Int` field borrows the model itself and prevents mutation of that field
while the command holds the borrow. These lifetime checks also apply when
the caller imports the implementation from a compiled archive.

A reference borrows access to a value; the resource owner decides how
that value is destroyed. Passing `&T`, dereferencing a wrapper, or
casting an address does not establish a new owner. Reference validity
checks therefore cannot replace correct `Drop` behaviour.

The resource discipline belongs to the value, not to a reference pointing
at it. Matching or reborrowing a reference to an affine or linear value
does not consume the owner. Reading a resource by value from borrowed
storage is rejected, including through fields, tuple elements, indexing
and implicit argument conversion. Reference tiers do not remove this
ownership requirement.

**Known limitation:** general native owned-object
destruction and lock-guard release are incomplete. Interpreter mutex
checks can also report a lock released while its guard is still in
scope. Borrowed access can work while the owner's lifetime is incorrect;
validate ownership throughout the guard's use and cleanup in each backend.

Using a native borrowed result through lazy-initialization accessors can
also fail after successful initialization. The `root_supervisor()`
accessor chain is one affected case. Checking the stored value alone does
not validate a reference returned through the whole call chain. See
[runtime coverage](/docs/stdlib/runtime#submodule-status-overview).

## Copying owned values

An explicit `.clone()` uses the selected method and its declared contract. A pair `(A, B)` implements the `Clone` protocol when both components implement it. Cloning a pair calls each component’s implementation and preserves its position. Generic code that requires `T: Clone` checks both witnesses.

A fixed array `[T; N]` implements `Clone` when `T` implements it. Cloning the array calls the element method once per index in increasing order and puts each result in a new array of the same length. An empty array calls no element method and still requires `T: Clone`.

When no declared method applies, the compiler can admit a structural copy of
an unrestricted value whose complete layout is known. Nested records, tuples,
sum payloads and fixed arrays copy their owned components independently:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

The result is `73`: changing `copied.item` leaves `original.item` unchanged.
A reference field retains its reference and lifetime; copying the surrounding
record does not copy its referent or allow a local borrow to escape.

A getter can return a record containing a retained copy of a shared handle.
For example, consuming the token returned by `CancellationTokenSource.token()`
leaves the source available for `cancel()`. References stored in the handle
keep their original lifetimes. A handle carrying a reference to a local value
must stay within that value’s lifetime.

Structural copying requires permission for every owned component. Affine and
linear resources, mutable references, unknown callable captures and opaque
storage are refused. A generic function therefore cannot assume that every
possible `T` supports this operation. Collection and shared-handle methods
retain their own declared ownership contracts; the structural rule is not a
universal snapshot of an arbitrary object graph.

A failed ownership check identifies the evidence needed to copy a value or
share a closure capture. A missing VBC declaration names the type whose
descriptor the bytecode needs. A missing field type points to the declaring
record and field, even when the outer value contains several records.
An affine or linear ownership diagnostic names the component that imposes
that constraint. Borrow that component or transfer its owner when duplication
would violate the constraint.

## Mutable references

Each tier has a mutable variant.

```verum
&mut T            // exclusive, CBGR-checked
&checked mut T    // exclusive, zero-cost
&unsafe mut T     // exclusive, you prove it
```

The standard aliasing rules apply at each tier: while a mutable
reference exists, no other reference to the same value (of any tier)
may coexist.

An exclusive reference can travel inside a result. The extracted reference keeps its original owner borrowed.
Here the inner block releases the first borrow before the code borrows
the same heap allocation again. Keeping both references live causes a
borrow error at the second call.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

A record can own a list of heap allocations. If its field is `children: List<Heap<Node<T>>>`, a call to `bucket.children[0].as_mut()` borrows the stored node. The selected child stays borrowed while the handle is live. After the handle goes out of scope, the caller can update a sibling field such as `bucket.keys`. A reference appended to the node through the handle must live long enough for the node to keep it.

Native Tier 1 AOT preserves borrowed tuple-element storage across both mutable and shared method and function calls. Borrowing an element of a list-stored tuple (`&mut rows[i].1` or `&rows[i].1`), borrowing a direct stack tuple, returning a mutable element reference inside a variant such as `Maybe<&mut T>`, and passing a mutable borrow through a read-only `&self` method all retain slot identity for field updates, whole-value replacement, and attenuated shared reads.

## Interior mutability

Sometimes you need mutation through an immutable reference (caching,
lazy initialisation). The standard library exposes this via:

- `Cell<T>` — copy-based interior mutability, `!Sync`.
- `RefCell<T>` — borrow-checked at runtime, `!Sync`.
- `OnceCell<T>` — write-once, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — lock-free atomics (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — locked, `Sync`.

These types carry the mutation API; their reference is still `&T` on
the outside.

## References in data structures

Storing a reference in a record does not extend the referent's lifetime.
The compiler rejects known escapes of local storage, including references
selected by `match` and references carried in returned data. Managed
references also receive CBGR checks when dereferenced. Use an owning field
when the data structure must keep its contents alive:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

A record can borrow another record that already holds a shared reference.
For example, if `handle.cell` points to a local record and `cell.loan`
holds a reference supplied by the caller, reading `handle.cell.loan` copies
that reference. It can outlive both records. If the selected field holds
a reference to a local integer, the compiler rejects returning it.

A sum field can hold a shared reference supplied by the caller. For `type Slot is Missing | Held(&Int);`, a setter can assign `self.slot = Slot.Held(input);`. The caller can return the record while the original referent is alive. Returning it with a reference to a local that goes out of scope is a lifetime error.

Use an owning type such as `Shared<T>` when the record needs to keep a
value alive beyond the scope that created it. A borrowed reference, even
with an explicit lifetime parameter, does not transfer ownership or
extend the referent's lifetime. The resource-cleanup limitation above
still applies to native execution.

## Borrowing during iteration

A managed borrow created for a `for` iterand ends with the loop when no
reference escapes. The collection can then be changed:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Saving an item reference in an outer variable or data structure keeps its
source borrowed after the loop. Passing the reference through a function
does not remove that obligation. A reference into temporary iteration
storage cannot be saved in a place that outlives that storage.

### Temporary borrows and statement lifetime

A borrow of a temporary value is valid when consumed within the same statement
(for example, passing `Text.from("hello").as_bytes()` or `&['a', 'e', 'i']`
directly into a call). Keeping a borrow alive past the statement that created
its temporary owner is rejected with `E312`; bind the owner to a named variable
first when the borrow must span later statements:

```verum
// Valid: temporary borrow is consumed within the same statement.
let len = Text.from("hello").as_bytes().len();

// Valid: named owner outlives the borrowed slice.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Taking addresses

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // requires proof
let u: &unsafe Int  = &unsafe x;    // explicit
```

Address-of operators follow the tier of the storage. `&x` of a local
is always taken as `&T`; the compiler may promote it to `&checked T`
if the analysis succeeds.

## Raw pointers

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Raw pointers can cross FFI boundaries and be formed by explicit pointer
casts. They do not carry a managed lifetime; dereferencing them is
`unsafe`. A cast does not keep the source allocation alive.

Use raw pointers for:
- FFI with C APIs that take `void*` / `T*`;
- memory-mapped I/O (the `*volatile` variant forbids compiler reorderings);
- implementation of the memory subsystem itself.

## Capability bits on references

The `epoch_caps` word of every `ThinRef` / `FatRef` carries 8
capability bits drawn from the CBGR capability set:

| Bit | Name | Meaning |
|-----|------|---------|
| 0 | `READ` | reads permitted |
| 1 | `WRITE` | writes permitted |
| 2 | `EXECUTE` | target is callable |
| 3 | `DELEGATE` | can be handed to another context |
| 4 | `REVOKE` | holder can revoke copies |
| 5 | `BORROWED` | this is a borrow, not an owner |
| 6 | `MUTABLE` | `&mut` semantics |
| 7 | `NO_ESCAPE` | optimisation hint — reference cannot escape |

Capabilities attenuate **monotonically**: a `Database with [READ]`
reference has `WRITE` cleared and can never regain it. Explicit
runtime reference attenuation (`r.attenuate(Capability.ReadOnly)` and
`r.attenuate(Capability.ReadWrite)`) encodes an authoritative CBGR
capability bitmask (`READ` or `READ | WRITE`) across both Tier 0 (VBC
interpreter) and Tier 1 (native AOT). Attenuating a mutable reference
to `Capability.ReadOnly` strips write permission across `ThinRef`,
`FatRef`, projected slots, and exposed field borrows, while
attenuating a read-only or already-attenuated reference with
`Capability.ReadWrite` never widens it back to writable. Unsupported
capabilities (such as bare `WriteOnly` or custom domain capabilities)
and forged or unknown wire capability masks are rejected explicitly at
codegen, bytecode decode, Tier 0 dispatch, and Tier 1 lowering.
Capability checks at runtime cost one AND + one branch (~1 ns).

## Hazard-pointer protocol

Between the moment a reader loads the generation from a `ThinRef` and
the moment it dereferences the pointer, the allocator could free the
target and increment the generation. CBGR prevents this race via
**hazard pointers** (`core/mem/hazard.vr`) and scoped `affine`
`ThinRefGuard<T>` values returned by `ThinRef<T>.try_deref` and
`deref_thin`:

1. After rejecting null pointers and missing read capability, the reader
   publishes the target address in a per-thread hazard slot with `SeqCst`
   ordering before reading allocation metadata.
2. Full CBGR generation and epoch validation runs on every execution tier
   including AOT (with no null-only bypass).
3. On success, `try_deref` / `deref_thin` returns a scoped `affine`
   `ThinRefGuard<T>` (implementing `Deref<Target = T>`, `as_ref`,
   `as_ptr`, `release`, and `Drop`) that retains the published hazard
   slot across all reads until dropped, statically binding derived
   borrows to the guard's scope.
4. `Heap<T>.drop` and `cbgr_dealloc` coordinate retirement through
   `core/mem/hazard.vr`: generation is revoked immediately while payload
   destruction and physical deallocation are deferred if any hazard slot
   protects the target, reclaiming deterministically when the last
   protecting guard drops.

## VBC opcodes per tier

Each tier lowers to a distinct VBC instruction so the tier decision
survives all the way from the compiler to the executor:

| Opcode | Hex | Tier | Runtime behaviour |
|--------|-----|------|-------------------|
| `Ref` | 0x70 | 0 | create Tier 0 managed reference (`&src`) |
| `RefMut` | 0x71 | 0 | create Tier 0 mutable managed reference (`&mut src`) |
| `Deref` | 0x72 | — | dereference with CBGR validation (`< 15 ns` target) |
| `DerefMut` | 0x73 | — | mutable dereference with CBGR validation |
| `ChkRef` | 0x74 | — | explicit validation guard |
| `RefChecked` | 0x75 | 1 | 0 ns — compiler-proven safe |
| `RefUnsafe` | 0x76 | 2 | 0 ns — unsafe, user-attested |
| `DropRef` | 0x77 | — | drop a reference (bookkeeping) |

The backend must preserve the tier and the address of the referenced
value when lowering these instructions. A reference to a field must
still address that field when passed to another function; its contents
are not a substitute for its address. See
**[CBGR internals → VBC tier opcodes](/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Escape-analysis promotion model

The compiler's escape-analysis suite (`verum_cbgr`) classifies
every reference into one of four escape states:

| State | Meaning | Tier decision |
|-------|---------|---------------|
| `NoEscape` | reference provably stays local | → Tier 1 (`RefChecked`) |
| `MayEscape` | inconclusive | → Tier 0 (`Ref`) |
| `Escapes` | stored into a heap location, returned, etc. | → Tier 0 (`Ref`) |
| `Unknown` | analysis failed | → Tier 0 (`Ref`, conservative) |

Only `NoEscape` qualifies for promotion. The SMT-alias analysis
(`smt_alias_verification.rs`) is invoked when the simpler analyses
are inconclusive. Typical promotion rate on idiomatic code: 60–95 %.

## Worked example — all three tiers

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Tier 0 (&T): the reference `data` may escape into Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Tier 1 (&checked): the compiler proves `record` cannot
        // escape the loop body. No CBGR overhead here.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Tier 2 (&unsafe): raw pointer into a memory-mapped buffer.
    // We know the buffer outlives this call because the caller
    // holds the mmap guard.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## See also

- **[Memory model](/docs/language/memory-model)** — ownership,
  mutability, drops, allocator internals.
- **[CBGR](/docs/language/cbgr)** — how the generational check works.
- **[CBGR internals](/docs/architecture/cbgr-internals)** — header
  layout, 8-capability-bit system, compile-time analysis suite.
- **[Cookbook → references](/docs/cookbook/references)** — when to use
  each tier in practice.
