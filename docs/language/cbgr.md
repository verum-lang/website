---
sidebar_position: 12
title: CBGR
description: "Verum documentation: CBGR."
---

# CBGR — Capability-Based Generational References

**CBGR** is Verum's default memory-safety mechanism for `&T` references.
It detects use-after-free and double-free at runtime with roughly **15
nanoseconds** of overhead per dereference — faster than a malloc, slower
than a register access.

This page explains the idea. For data-structure details, see
**[CBGR internals](/docs/architecture/cbgr-internals)**.

## The problem

Manual memory management crashes when you dereference a pointer after
its object has been freed. Garbage collection solves this by refusing
to free until no one can reach the object; the cost is latency spikes
and loss of control.

Verum wants the control _and_ the safety. CBGR is the compromise.

## The idea in one paragraph

Every heap allocation carries a small **header** with a **generation
counter**. Every reference includes a copy of the generation it was
issued against. When you dereference, the runtime compares the two. If
they match, the object is still the one you got a reference to, and
the access proceeds. If they differ, the object has been freed (or
revoked) and the access is rejected.

## What a reference looks like

**`ThinRef<T>` — 16 bytes:**

| Offset | Size  | Field           | Purpose                              |
|-------:|------:|-----------------|--------------------------------------|
|      0 | 8 B   | `pointer`       | object address                       |
|      8 | 4 B   | `generation`    | issued-against counter               |
|     12 | 4 B   | `epoch / caps`  | scope epoch + capability bit vector  |

For unsized types, slices, protocol objects, and interior references the
runtime uses `FatRef<T>` — 32 bytes total. It layers three fields on
top of a `ThinRef`: an 8-byte metadata word (length for slices, vtable
pointer for `dyn`), a 4-byte offset (for interior references), and a
4-byte reserved field for alignment and future use.

## What a header looks like

**`AllocationHeader` — 32 bytes, cache-line (32-byte) aligned, placed immediately before the object payload:**

| Offset | Size  | Field           | Purpose                              |
|-------:|------:|-----------------|--------------------------------------|
|      0 | `u32` | `size`          | payload size in bytes                |
|      4 | `u32` | `align`         | payload alignment                    |
|      8 | `u32` | `generation`    | bumped on free/revoke                |
|     12 | `u16` | `epoch`         | scope epoch                          |
|     14 | `u16` | `capabilities`  | capability bits                      |
|     16 | `u32` | `type_id`       | runtime type identifier              |
|     20 | `u32` | `flags`         | mark/pin/frozen bits                 |
|     24 | `u64` | `reserved`      | reserved for future use              |

`generation` (u32) and `epoch` (u16) are laid out so they fit into a
single 64-bit atomic load on the fast path; freeing an object
`Release`-increments that word, and every reader does an `Acquire`
load before comparing. See **[architecture → CBGR internals](/docs/architecture/cbgr-internals#allocationheader)**
for the exact bit layout.

## The check

```
fn deref(r: ThinRef<T>) -> &T {
    let hdr = header_of(r.pointer);
    if hdr.generation != r.generation {
        panic_use_after_free();
    }
    unsafe { &*r.pointer }
}
```

Three loads, one compare, one conditional branch. On the
`production_targets` bench (x86_64, release build) this measures
**1.2–1.7 ns** — well under the ≤ 15 ns design target, which is stated
in the project's own [`CLAUDE.md`](https://github.com/verum-lang/verum/blob/main/CLAUDE.md)
(Three-Tier Reference Model). The mechanism itself is described in
[Architecture → CBGR internals](../architecture/cbgr-internals.md).

In Tier 1 native AOT, runtime validation (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) and
revocation (`verum_cbgr_invalidate`) verify live allocation membership under
the allocation registry's bucket lock before reading generation, epoch, or
capability fields. This prevents faults on unmapped or released allocations
(including large OS-unmapped pages) and eliminates concurrent retirement
TOCTOU races without signal masking or unchecked post-validate header reads.

Checked dereference through `ThinRef<T>.try_deref` or `deref_thin` returns a
scoped `affine` `ThinRefGuard<T>` (`Deref<Target = T>`, `as_ref`, `as_ptr`,
`release`, and `Drop`). After rejecting null pointers and missing read
capability, it publishes a hazard pointer with `SeqCst` ordering before
running full generation and epoch validation on every execution tier including
AOT (with no null-only bypass) and retains the hazard slot across all reads
until dropped, statically binding derived borrows to the guard's scope.
`Heap<T>.drop` and `cbgr_dealloc` revoke generation immediately while
deferring payload destruction and physical deallocation until active hazard
guards release, reclaiming deterministically when the last protecting guard
drops.

## Why not just bounds-check?

Bounds checking prevents out-of-range indexing; it does nothing about
stale pointers after free. Conversely, CBGR prevents stale-pointer
access but does not itself bound-check indices. They are orthogonal
safety mechanisms — and Verum uses both.

## Generation wraparound

Generations are 32-bit. At one allocation per object per nanosecond,
wraparound takes ~4.3 seconds. To prevent reuse of a generation while
old references still point at it, the allocator uses **epochs**: a
thread-local epoch counter advances periodically, and references are
invalidated across epoch boundaries. This is handled automatically by
the runtime.

## Capability bits

The `epoch / caps` word of a reference is partitioned between the
epoch identity and **eight capability bits**, drawn from a fixed set
with **monotonic attenuation** (capabilities can only be removed as
the reference is passed around):

| Bit | Name | Meaning |
|-----|------|---------|
| 0 | `READ`       | reads permitted (set for every live reference) |
| 1 | `WRITE`      | writes permitted |
| 2 | `EXECUTE`    | the target is callable |
| 3 | `DELEGATE`   | can be handed to another context |
| 4 | `REVOKE`     | the holder can revoke outstanding copies |
| 5 | `BORROWED`   | this is a borrow, not an owner |
| 6 | `MUTABLE`    | `&mut` semantics (exclusive access) |
| 7 | `NO_ESCAPE`  | optimisation hint — cannot escape |

This is how `Database with [Read]` becomes a value at runtime — the
`Database` reference has `Write` cleared, and a call to
`Database.write(...)` fails a capability check that is one AND plus
one branch (~1 ns).

At compile time the direction is checked, and both halves were checked with a control:

    a [ReadWrite] value where [Read] is required    accepted
    a [Read] value where [ReadWrite] is required    error<E411>

`ReadWrite` grants `Read` and `Write`, and `Admin` grants everything, so
giving a capability away needs no ceremony — pass the value. Acquiring
one is refused: "a capability may be given away, never acquired".

At call sites, attenuation happens directly from the parameter's declared
capability set. References can also be attenuated explicitly with
`r.attenuate(Capability.ReadOnly)` or `r.attenuate(Capability.ReadWrite)`,
which encodes an authoritative CBGR capability bitmask (`READ` or
`READ | WRITE`) and enforces monotonic non-widening across both Tier 0
(VBC interpreter) and Tier 1 (native AOT) for `ThinRef`, `FatRef`,
projected slots, and exposed field borrows. Attenuating a read-only or
already-attenuated reference with `Capability.ReadWrite` never regains
write permission, and unsupported capabilities or forged wire capability
masks are rejected explicitly during codegen, bytecode decode, Tier 0
dispatch, and Tier 1 lowering. Local read-only borrow grants are also
enforced natively across fixed-width raw stores (`store_byte`,
`store_i32`, `store_i64`, and raw `*ptr = value`), so a pointer derived
from an immutable borrow cannot bypass read-only protection.

## When the check is elided

The compiler emits the full CBGR check (1.2–1.7 ns) for
`&T`. It emits **nothing** for `&checked T` — escape analysis
(one of eleven compile-time analyses in `verum_cbgr`) has proved
the check unnecessary. The proof is witnessed in the compilation
artefacts; you can inspect which references got promoted with:

```bash
$ verum analyze --escape ./src/main.vr
function     total   tier0   tier1   tier2   promoted
process        42       3      39       0          39/42 (92.9%)
tight_loop      8       0       8       0           8/8  (100%)
```

Or dump the full analysis suite with `verum analyze --all`. On
idiomatic code the typical promotion rate is 60–95 %.

## Tiered execution

In the VBC interpreter, CBGR checks run in software. In the LLVM AOT
backend, they are lowered to native instructions and frequently
collapsed by LLVM's optimiser when adjacent to each other or inside
tight loops. In GPU kernels, CBGR is disabled by construction (kernels
operate on a separate memory arena with statically checked accesses).

## Performance numbers

Reported on an Apple M3 Max, release build with LTO:

| Operation | Cycles | Nanoseconds |
|-----------|--------|-------------|
| Unchecked pointer deref | 2 | 0.5 |
| `&checked T` deref | 2 | 0.5 |
| `&T` CBGR check + deref | 55 | 13.8 |
| `&T` check + cache miss on header | 220 | 55 |
| Free + increment generation | 80 | 20 |

The "cache miss" line is worst case — the header is designed to share
a cache line with the object, so in typical access patterns it's
already hot.

## Mental model

Think of CBGR as **trading a small constant-factor overhead on every
reference dereference for the complete elimination of an entire class
of CVEs**. At 1.2–1.7 ns that is invisible in most code. For hot
loops, escape
analysis elides the check. For code where it cannot, you can be
explicit about wanting `&checked T` and let the compiler tell you what
needs refactoring.

## See also

- **[References](/docs/language/references)** — the three tiers from
  the user's perspective.
- **[CBGR internals](/docs/architecture/cbgr-internals)** — the
  runtime, escape analysis algorithm, and implementation details.
- **[Tooling → analyze](/docs/tooling/cli)** — running the CBGR
  promotion report.
