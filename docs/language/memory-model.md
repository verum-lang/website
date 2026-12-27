---
sidebar_position: 10
title: Memory Model
description: Verum's memory model — copy-by-value defaults, opt-in affine and linear ownership, three-tier CBGR references, value-copy semantics, and allocator architecture.
---

# Memory Model

Verum's memory model is designed around one question: **how do you get
guaranteed memory safety without lifetime gymnastics on day one?**

## The day-1 mental model

Three rules cover almost every Verum program you write:

1. **Ordinary values copy by value.** Numbers, records (`Point`),
   `List<T>`, and `Text` are unrestricted — assigning `let b = a` or
   passing `a` to a function preserves `a` with independent owned
   storage. You do not fight a borrow checker to write everyday code.
2. **Heap and single-use ownership are explicit and opt-in.** Use
   `Heap<T>` for unique heap allocation, `Shared<T>` for atomically
   reference-counted shared ownership, and `type affine` / `type linear`
   when a resource (file descriptor, socket, transaction) must not be
   duplicated or silently dropped.
3. **References come in three tiers.** Default to `&T` (Tier 0, CBGR
   generation-checked, `< 15 ns` target budget, no lifetime annotations
   required). Escape analysis automatically promotes non-escaping
   references to `&checked T` (Tier 1, `0 ns`). Reserve `&unsafe T`
   (Tier 2, `0 ns`) for manual safety proofs inside `unsafe` code.

```verum
type Point is { x: Float, y: Float };          // unrestricted: copy-by-value
type affine FileHandle is { fd: Int };         // opt-in: move-only resource

fn distance_sq(p: &Point) -> Float {           // Tier 0 borrow (&T) — promoted when non-escaping
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // value copy: a and b are independent
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b is unaffected

    let d = distance_sq(&b);                   // borrow without copying
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // unique heap owner
    let shared: Shared<Point> = Shared.new(a); // atomic refcounted owner
    let shared2 = shared.clone();              // shares the same allocation
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

For the lower-level VBC/LLVM rules behind these three pillars, see
**[CBGR Internals](/docs/architecture/cbgr-internals)** and the
**[Value-Copy Contract](/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Ownership and values

Copying a value, borrowing it, and transferring a resource follow
distinct contracts. `Heap<T>` declares unique ownership of an
allocation; `Shared<T>` provides multiple owning handles to the same
allocation. A reference borrows access and does not become an owner when
copied.

### Copy depth

The **[Value-Copy Contract](/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
follows declared ownership. A supported typed copy duplicates owned
components while preserving explicit borrowing and sharing:

| Value being copied | Copy-depth contract |
|--------------------|---------------------|
| Scalar or immutable text | Preserve the value. |
| Record, variant, or tuple | Independent storage, with owned fields copied according to their declarations. |
| Fixed array | Independent elements, each copied according to its declared type. |
| Supported collection storage (`List<T>`, `Map<K, V>`, `Deque<T>`) | Independent backing storage with copies of initialized owned elements. |
| Reference (`&T`, `&mut T`, …) | Another reference to the same referent; copying it does not extend the referent's lifetime. |
| `Shared<T>` | Another owning handle to the same allocation, with a strong reference-count increment. |

For example, a copied record owns its nested record independently:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

An owned field declared as `P.Output` takes its copy and cleanup rules
from the implementation selected for `P`. If `Output` is a record, its
fields get independent storage when the enclosing value is copied. If
`Output` is affine, the enclosing value also requires a transfer.
Missing or ambiguous associated-type information prevents the runtime
from authorizing a copy.

A reference field or shared handle keeps its explicit sharing boundary.
Copying an arbitrary object graph is therefore not a deeply isolated
snapshot. The runtime rejects cycles through owned storage and enforces
work and allocation limits. It does not traverse arbitrary raw pointers
or silently accept missing ownership declarations.

Single-use resources follow the type's
**[affine or linear discipline](/docs/language/linearity)**. These rules
do not authorize duplicating an exclusive resource or creating a second
destruction obligation. Supported source boundaries and current limits
are described [below](#move-vs-copy).

## References: the three tiers

### `&T` — managed (Tier 0, default)

```verum
fn process(x: &User) { ... }
```

- **What it is**: a CBGR-checked reference.
- **Size**: 16 bytes (`ThinRef<T>`) for sized types; 32 bytes
  (`FatRef<T>`) for unsized types (slices, `dyn`) and interior borrows.
- **Target cost**: one generation/epoch validation per dereference, with
  a `< 15 ns` design budget (elided to `0 ns` whenever escape analysis
  promotes it to Tier 1).
- **Safety**: use-after-free and double-free are detected at runtime.

This is the default. Reach for `&T` first and let the compiler promote
non-escaping references automatically.

### `&checked T` — compiler-verified, zero cost (Tier 1)

```verum
fn process(x: &checked User) { ... }
```

- **What it is**: a reference the compiler has statically proven cannot
  dangle.
- **Size**: 8 bytes (pointer width).
- **Runtime cost**: `0 ns`.
- **How you get one**: escape analysis promotes `&T` to `&checked T`
  automatically wherever it can prove safety. You can also write
  `&checked T` explicitly when you want the compiler to enforce that
  proof or reject the code.

### `&unsafe T` — unchecked, zero cost (Tier 2)

```verum
fn process(x: &unsafe User) { ... }
```

- **What it is**: an unchecked reference backed by a manual safety
  proof.
- **Size**: 8 bytes.
- **Runtime cost**: `0 ns`.
- **Safety**: programmer-guaranteed — dereferencing requires an `unsafe`
  block.

Used for FFI, allocators, and inner loops where the invariant holds for
reasons outside escape analysis.

### Choosing a tier

```text
default-safe:        use &T
speed-critical:      use &T, let escape analysis promote to &checked T (or write &checked T to pin it)
FFI / manual proofs: use &unsafe T inside unsafe, with a // SAFETY: comment
```

See **[References](/docs/language/references)** and
**[CBGR Internals](/docs/architecture/cbgr-internals)** for full tier
coercion rules, VBC opcodes, and escape-analysis details.

## Mutability

References are immutable by default. Mutable variants:

```verum
&mut T            // mutable managed reference (Tier 0)
&checked mut T    // mutable checked reference (Tier 1)
&unsafe mut T     // mutable unsafe reference (Tier 2)
```

**Aliasing rules**:

- Multiple `&T` references can coexist — reads are freely shareable.
- A `&mut T` reference is exclusive — while it exists, no other
  reference to the same value may exist.

These are aliasing requirements. A generation check establishes liveness
for the access it validates; it does not by itself establish exclusive
access or correct resource cleanup. See
**[References → Resource lifetime](/docs/language/references#resource-lifetime)**
for the current lifetime limitations.

## Raw pointers

```verum
*const T        // immutable raw pointer
*mut T          // mutable raw pointer
*volatile T     // volatile read (MMIO)
*volatile mut T // volatile write (MMIO)
```

Raw pointers are pure addresses — no size metadata, no lifetime, no
generation check. They interoperate with C via `extern "C"` and `ffi`
blocks; dereferencing requires `unsafe`.

An element pointer returned by a helper keeps its position in an array
of records. For a multi-field record `Reading`, reading or writing a
field through `*mut Reading` reaches that field of the selected element,
and `*const Reading` permits reading the fields.

On macOS native builds, generic `ptr_write` can leave a multi-field
record partially initialized when its destination comes from
`base.offset(i)`. Individual field assignments on the allocated element
initialize the record reliably across both execution tiers.

## Heap allocation

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // bumps the atomic refcount
```

- **`Heap<T>`** — unique, owned heap allocation.
- **`Shared<T>`** — atomically reference-counted, CBGR-tracked shared
  allocation.

Both `Heap<T>` and `Shared<T>` work across the VBC interpreter and
native AOT execution.

## Drops and destructors

The `Drop` protocol defines cleanup for an owned value:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Correct resource ownership determines which scope or consuming call is
responsible for cleanup. Copying a value or passing an argument by value
does not by itself establish a fresh owner with an independent
destructor. The bytecode compiler supports explicit affine returns from
a proven direct local and from supported fresh aggregate constructors.
An ownership transfer into a function or method argument does not prove
ownership of its result: returning that result, including inside another
constructor, is refused until the resource-bearing result producer is
established. An unrestricted result can still be returned while the
caller cleans up its remaining locals. Deferred or escaping cleanup also
restricts these return paths. General native owned-object destruction
remains subject to the
**[resource-lifetime limitations](/docs/language/references#resource-lifetime)**.

## Move vs copy

For ordinary copyable values, a supported copy from a named place leaves
the source available: `let b = a` gives `b` its own outer value. A fresh
temporary is transferred directly without an extra copy. This
distinction is separate from the `Copy` protocol and from `affine` or
`linear` resource transfer; absence of `Copy` does not mean every
assignment or argument automatically moves ownership.

Assigning through a mutable reference replaces the value in the caller's
slot. In `*slot = next`, the replacement becomes visible before the old
owner's destructor runs, and the new owner is destroyed when its own
lifetime ends. This also applies when another function forwards the
reference. Overwriting a live `linear` value would lose its outstanding
obligation, so the checker rejects that assignment, including through a
field.

An explicit `.clone()` follows the selected type's clone contract. For
an ordinary record with no declared `clone` method, the checker inspects
its field types before allowing the VM to copy the outer record. An
exclusive reference, an affine resource, or a nested record with
writable storage prevents this implicit clone. To give a nested value an
independent owner, define a `clone` method that constructs the outer
value and copies its owned fields. A declared method with a mutable
receiver requires exclusive access. Field-by-field cloning still
preserves explicit sharing boundaries: cloning `Shared<T>` retains the
same cell, and copying a reference retains the same referent. See
**[Derives → Clone](/docs/language/meta/derives#clone)** for the
separate derive generator rules.

Synchronous source calls with complete parameter declarations establish
an owner at the argument boundary. Copyable places retain their caller's
owner through a declared value copy; affine values transfer ownership,
and fresh temporaries pass directly. Both immutable and mutable value
parameters are cleaned on return. A returned parameter keeps its
obligation, while a returned field or element is copied before its
enclosing parameter is cleaned. References and raw addresses do not
transfer ownership of their referent.

The interpreter copies functions and empty closures, including those
stored in records and variants, only after checking the actual producer,
semantic signature, and live environment receipt; a function type alone
is insufficient. Native local copies and calls also require the exact
empty-environment producer; register overwrites, control-flow joins, and
intervening operations that invalidate this information cannot reuse it.
Closure bodies explicitly declare their environment and user parameters,
independently of their generated names.

**Implementation limits:** some runtime-intercepted collection arguments
and repeat initialization paths still use older copy producers. Copying
a callable inside a native aggregate remains unsupported because its
payload does not yet retain the required producer evidence. Captured
callable environments without a proved ownership lifecycle are refused
during copying and owned parameter cleanup. Native callable cleanup
still requires an environment ownership receipt. Incompatible archive
calling conventions are refused before the selected body executes; a
declaration alone does not certify cleanup. These boundaries do not
qualify all collection APIs, closure lifecycles, or native destruction.

Parameter cleanup also does not prove reference lifetimes. The checker
can accept a reference to a by-value parameter stored in caller-owned
state; this does not extend the parameter's lifetime. An API that
promises snapshot isolation must state how references, shared handles,
and mutable nested components are treated; neither a generic `.clone()`
nor a successful outer copy establishes that promise.

For the full lowering specification across VBC and LLVM, see the
**[Value-Copy Contract](/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
and the
**[Returned-Reference Contract](/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Summary

| Concept | Syntax | Ownership / runtime cost |
|---------|--------|--------------------------|
| Ordinary value | `let b = a;` | Copy-by-value (independent owned storage) |
| Affine / linear type | `type affine T`, `type linear T` | Compile-time move-only / must-consume (`0 ns`) |
| Managed reference (Tier 0) | `&T`, `&mut T` | `< 15 ns` CBGR check target (`0 ns` if promoted) |
| Checked reference (Tier 1) | `&checked T`, `&checked mut T` | `0 ns` (compiler-proven safe) |
| Unsafe reference (Tier 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (manual proof in `unsafe`) |
| Raw pointer | `*const T`, `*mut T` | `0 ns`, requires `unsafe` |
| Unique heap allocation | `Heap<T>` | 1 heap allocation + CBGR header |
| Shared heap handle | `Shared<T>` | 1 heap allocation + atomic refcount |

## Allocation internals

The native allocation design uses a **mimalloc-inspired allocator** with
three hierarchical scales for `Heap<T>`, `Shared<T>`, and collection
backing storage. Generated AOT allocation follows the
**[no-libc architecture](/docs/architecture/no-libc-architecture)**
(direct OS syscalls on Linux/FreeBSD, `libSystem` on macOS,
`kernel32`/`ntdll` on Windows). The host interpreter may use host
libraries while preserving the same value and lifetime semantics. The
structure below describes the allocation model rather than a stable
representation ABI.

### Three-tier hierarchy

```text
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — per-thread, stored in a TLS context slot. Owns 73 page
  queues plus a direct-access array for allocations ≤ 1 KiB. No lock on
  the fast path.
- **Segment** — a 32 MiB chunk backed by one `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Tracks which
  of its 512 × 64 KiB slices are committed and which are scheduled for
  purging.
- **Page** — a single size class per page. Three free lists:
  thread-local (`free`), deferred-local (`local_free`), and
  cross-thread (`xthread_free`, atomic).

### 73 size classes (4 sub-bins per octave) {#73-size-classes-12-5-spacing}

| Range            | Classes | Spacing |
|------------------|---------|---------|
| 8 – 64 B         | 8       | exact 8-byte bins |
| 80 – 1 024 B     | 16      | logarithmic, 4 bins per octave |
| 1 280 B – 64 KiB | 24      | logarithmic, 4 bins per octave |
| 80 KiB – 4 MiB   | 24      | logarithmic, 4 bins per octave |
| 5 MiB            | 1       | top regular bin (`5 242 880` B) |
| > 5 MiB          | —       | `huge` bin — dedicated segment |

Allocation classes:

| Class  | Size     | Page size |
|--------|----------|-----------|
| small  | ≤ 8 KiB  | 64 KiB |
| medium | ≤ 64 KiB | 512 KiB |
| large  | ≤ 5 MiB  | dedicated |
| huge   | > 5 MiB  | dedicated segment |

### Fast path (~7 instructions)

For a small allocation the sequence is: load `CURRENT_HEAP` from TLS,
index the direct-access array by word size, pop the head of the
thread-local free list, and bump `used`. No atomics, no locks, no
syscalls.

### Cross-thread frees

Freeing a block whose owning thread is not the current one pushes the
block onto `page.xthread_free` with a single CAS. The owning thread
drains that list lazily the next time it allocates from that page. This
keeps free paths symmetric without bouncing a cache line on every free.

### Segment abandonment

When a thread exits, its segments are **abandoned** rather than
immediately freed — their `thread_id` is set to 0. Another thread that
deallocates a block into an abandoned segment can CAS-claim ownership
and reclaim the segment's live pages into its own heap.

### Lazy purging

When a page empties, its slices are added to a `purge_mask` with a
timestamp. A purge pass issues `madvise(MADV_FREE)` (Linux), `MADV_FREE`
(macOS), or `VirtualFree(MEM_DECOMMIT)` (Windows) once the 10 ms grace
window has elapsed, keeping working-set memory resident through
transient allocation spikes.

### CBGR integration

Allocation returns a triple `(ptr, generation, epoch)`:

- **`ptr`** identifies the slot,
- **`generation`** is the page's base generation plus the block's
  generation counter,
- **`epoch`** is the epoch stored when the page is initialized (a
  dedicated huge allocation uses the generation and epoch in its segment
  header).

A `ThinRef<T>` stores `(ptr, generation, epoch_caps)` in 16 bytes
(`FatRef<T>` is 32 bytes for unsized and interior references). On
dereference, the validation path loads the allocation header's combined
`generation` and `epoch` word atomically and traps if either has
advanced. Freeing a block increments its slot generation, so any
outstanding reference detects the mismatch on its next dereference.

### Performance targets

| Operation                       | Target budget |
|---------------------------------|---------------|
| Small alloc, hot path           | `< 20 ns` |
| Small alloc, cold (new page)    | `< 100 ns` |
| Large alloc                     | `< 5 µs` |
| Thread-local free               | `< 15 ns` |
| Cross-thread free               | `< 50 ns` |
| CBGR deref validation           | `< 15 ns` (`0 ns` when promoted to `&checked T`) |
| Memory overhead                 | `< 5 %` |

Scalability: thread-local fast paths run without contention up to ~32
cores; beyond that, abandoned-segment reclamation dominates.

## See also

- **[Mental Model & Rosetta Stone](/docs/getting-started/mental-model)** — copy-by-value defaults and three-tier references at a glance.
- **[References](/docs/language/references)** and **[CBGR](/docs/language/cbgr)** — user-facing reference and CBGR guides.
- **[Linearity](/docs/language/linearity)** — `affine` and `linear` substructural resource types.
- **[CBGR Internals](/docs/architecture/cbgr-internals)** — headers, capability bits, escape-analysis passes, and VBC opcodes.
- **[Intrinsic, Value-Copy & ABI Contracts](/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — VBC/LLVM value-copy and returned-reference contracts.
- **[Runtime tiers → memory costs](/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — allocator cost accounting across runtime tiers.
