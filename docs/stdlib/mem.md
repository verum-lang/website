---
sidebar_position: 4
title: mem
description: Capability-Based Generational References — Heap, Shared, allocator, raw ops.
status: partial
status_detail: "CBGR ThinRef/FatRef layout, capability masks, generational arenas, hazard pointers, epoch reclamation, and allocator size classes carry partial interpreter and native coverage across core-tests/mem/*."
---

# `core.mem` — Memory management

`core.mem` is the **Ring 1 (`platform`)** memory-management layer implementing CBGR (Capability-Based Generational References), the three-tier reference representation (`ThinRef`, `FatRef`), capability attenuation, epoch and hazard-pointer reclamation, generational bump arenas, and the Mimalloc-style allocator stack (`Segment`, 73 size classes, thread-local `LocalHeap`).

- **Mount path:** `mount core.mem.{...};` (for root re-exports) or explicit submodules such as `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator`, and `core.mem.arena`.
- **When to use `core.mem` vs `core.base`:** Application code ordinarily allocates through `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>`, and typed references from [`core.base`](/docs/stdlib/base) (in `core.prelude`). Reach for `core.mem` when writing custom allocators, scoped arenas, lock-free hazard-protected readers, capability attenuation logic, or runtime diagnostics.

## Choosing an allocation strategy {#choosing-an-allocation-strategy}

| Need | Type / Module | Scope & overhead |
|---|---|---|
| Single heap-owned value | `Heap<T>` (`core.base` / prelude) | Unique owner, deterministic drop, CBGR-tracked |
| Shared ownership across tasks | `Shared<T>` / `Weak<T>` (`core.base` / prelude) | Atomic refcount + cycle-breaking weak refs |
| Bulk request/frame allocations freed together | `GenerationalArena` (`core.mem.arena`) | Fast bump allocation + whole-arena `reset()` |
| Lock-free concurrent reads with deferred free | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Safe lock-free reclamation without global locks |
| Attenuating raw pointer read/write/delegate rights | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Explicit capability bitmask checks |
| Custom slab / size-class allocation | `LocalHeap`, `Segment` (`core.mem.allocator`) | 73 Mimalloc-style size classes for runtime internals |

## Quick start {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Module status

Each `core.mem` source module carries an `@arch_module(..., lifecycle: Lifecycle.Definition)`
declaration in source alongside its conformance coverage under `core-tests/mem/`.
The table below records each submodule's declared lifecycle and current runtime
conformance coverage across Tier 0 (`--interp`) and Tier 1 (`--aot`).

| Axis | Symbols | Meaning |
|---|---|---|
| **Tier** | `--interp` ✓ / `--aot` ✓ | Both tiers exercise the module's public surface; `--interp` is required, `--aot` tracks native parity. |
| **Test coverage** | full / partial / none | "Full" requires unit, property, integration, and regression suites under `core-tests/<x>/<y>/`. |

### `core.mem` per-module status

The table reflects the `@arch_module` lifecycle declared in each source file
plus the test-coverage state in `core-tests/mem/`.

| File | Lifecycle | Tier | Tests | Notes |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — capability bits, masks, and attenuation laws |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — 32-byte `AllocationHeader` layout and generation/epoch accessors |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — size-class lookup, alignment, and page-header sizing |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — constructor field round-trips, `.message()`, and `.eq()` are covered under the interpreter |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — 32-byte fat-reference layout and metadata accessors |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — live `hazard_stats()`, `force_reclaim_all()`, and `cleanup_thread_hazards()` pass under the interpreter |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — the read and write surface is covered; epoch advance shares the same scalar cell and atomic operations as `current_epoch` and the reset helper |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — static shapes and live `cbgr_alloc` round-trips via `Heap<T>` / `Shared<T>`; cross-boundary `realloc`, context-allocator, and full AOT sweeps remain partial |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — constants, `ArenaConfig` constructors (`default`, `fixed`, `custom`), `ArenaError` variant payloads, and live chunked-growth, snapshot/restore, and reset lifecycle |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — Mimalloc-style 32 MiB chunks |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — thread-local fast path, live `Heap.new`, `HeapError` variants, `HeapStats` fields, `From<SegmentError>` conversion, and OS-entropy pointer-encoding keys (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — read-only observer surface |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — capability transition events |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — lock-free SPMC ring |
| `mem_raw.vr` (in `core.intrinsics.runtime`) | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` and raw load/store primitives — see `core-tests/intrinsics/` |
| `mod.vr` (module root) | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — module-root types (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), execution-tier accessors, and umbrella re-exports (including `init_encoding_keys` and `encoding_keys_are_seeded`) through `mount core.mem.{Name}` |

Modules graduate to `--interp` ✓ · `--aot` ✓ once unit, property, integration,
and regression suites pass on both tiers.

### Coverage boundaries

A focused iterator control has matching interpreter and native results:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

This does not establish every iterator-adaptor or constructor path. The
reference tiers, `Heap<T>`, arena and epoch surfaces have interpreter
conformance suites; native coverage must be established for the specific
API being used. See each module's conformance suite under `core-tests/mem/`
for its exact scope.

## File-by-file API surface

| File | What's in it |
|---|---|
| `allocator.vr` | `Allocator` protocol, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (32-byte CBGR metadata), `MemValidationError` / `ValidationError` alias, FLAG_* bits |
| `thin_ref.vr` | `ThinRef<T>` (16 bytes), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 bytes) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — epoch tracking and invalidation callbacks |
| `capability.vr` | `MemCapability` + `CAP_*` bits, containment/attenuation/delegation/revocation/validation helpers, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — byte bump arena with chunked pinning growth and O(1) generation invalidation |
| `segment.vr` | `Segment` — 32 MiB virtual regions, mimalloc-style |
| `size_class.vr` | 73-bin size class table (Mimalloc-style); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — thread-local allocation; `init_encoding_keys` / `encoding_keys_are_seeded` freelist pointer-encoding keys |
| `diagnostics.vr` | Read-only `MemHeaderView` observer surface; `live_allocations` |
| `cap_audit.vr` | `CapEvent` capability-transition event type |
| `cap_audit_ring.vr` | Lock-free SPMC ring buffer for `CapEvent`; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (in `core.intrinsics.runtime`, not `core.mem`) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — all address-taking |

---

## References — three tiers

### `ThinRef<T>` — 16 bytes

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: capability flags; bits 16-31: epoch
};
```

Used for `&T` when `T: Sized`. The `generation` and `epoch_and_caps` are
fixed at reference creation; the CBGR check compares them against the
allocation's `AllocationHeader` during validation. Native validation checks
live allocation membership under the allocation registry's bucket lock
before reading nonzero generation, epoch, and the intersection of snapshot
and current capabilities — preventing faults even after the allocator
releases an OS page. Checked dereference through
`ThinRef<T>.try_deref(&self)` or `deref_thin` returns a scoped `affine`
`ThinRefGuard<T>` that retains its published hazard slot across all reads
until dropped.

The reference packs **capabilities low, epoch high**: `pack_epoch_caps`
(`capability.vr`) is `((epoch as UInt32) << 16) | (caps as UInt32)`. Read
them with `unpack_epoch` / `unpack_caps`, or with the `.epoch()` /
`.capabilities()` accessors on the reference, rather than shifting by hand.

### `FatRef<T>` — 32 bytes

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // erased to Byte; the element type stays in `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: capabilities; bits 16-31: epoch
    metadata: Int,            // slice length, dyn-protocol vtable pointer, etc.
    offset_from_base: UInt32, // non-zero for interior references
    reserved: UInt32,         // slice storage format
};
```

A slice snapshot stores its element count and the byte offset from the original allocation. Its storage format records how far apart elements sit in memory. Zero denotes eight-byte value slots, 1, 2, 4 and 8 denote packed integers, and `0x84` and `0x88` denote packed floats. A protocol object's metadata holds its vtable pointer. The slice operations accept `FatRef<[T]>`.

For a live CBGR allocation, the unsafe `fat_ref_from_heap` constructor reads the generation, epoch and current rights from the allocation header. Supply the initialized element count, requested rights and actual storage format. `slice_view` and `split_at` preserve that identity and compute offsets in bytes, including for nested slices.

Pass the original typed backing when accessing an element. `read_element` copies a value whose type implements `Copy`. The two visitors receive a single-element slice, shared for `with_element` and exclusive for `with_element_mut`. In this example the write reaches index 3 of the original backing.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

Revocation also borrows the original backing. With the revoke right, `snapshot.revoke(backing)` invalidates every copy and subslice of that generation. A repeated revocation returns an error.

The physical carrier has the layout shown above. A bytecode query such as `FatRef<[Int]>.size` needs target layout evidence for this C representation. An image without that evidence reports `unresolved declared type layout`.

### `AllocationHeader` — 32 bytes, cache-aligned

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // offset  0 — payload bytes, header excluded
    alignment:      UInt16,   // offset  4 — requested align (validated <= 4096)
    base_offset:    UInt16,   // offset  6 — header address - malloc base
    generation:     UInt32,   // offset  8 — atomic; bumped on free (HOT)
    epoch_and_caps: UInt32,   // offset 12 — atomic; epoch low, caps high
    type_id:        UInt32,   // offset 16
    flags:          UInt32,   // offset 20
    ref_count:      UInt32,   // offset 24 — atomic; an allocation starts at 1
    total:          UInt32,   // offset 28 — front slack + header + payload
};
```

Exactly 32 bytes, 32-byte aligned, and the field order IS the byte order —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) and `_CAPABILITIES_OFFSET` (14) index
into the header’s `epoch_and_caps` directly on a little-endian target.
This allocation-header representation differs from the reference snapshot.
Read header fields through `load_epoch()` and `load_capabilities()`; the
reference pack/unpack helpers apply only to ThinRef and FatRef snapshots.

Prepended to every CBGR-tracked allocation. The header lives in the
same cache line as (or adjacent to) the object, so the CBGR check is
typically a hot L1 hit.

### Reference validation

Safe access requires allocation metadata to remain alive throughout validation
and the subsequent memory access. For a live allocation, the check compares
the reference's nonzero generation and epoch with the allocation header, then
intersects the reference's capabilities with the owner's current capabilities.
Reading requires Read; mutation also requires Write. A revoked capability
cannot be recovered by creating a field reference from an older snapshot.

In Tier 1 native AOT, CBGR validation (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) and
revocation (`verum_cbgr_invalidate`) verify live allocation membership under
the allocation registry's bucket lock before reading generation, epoch, or
capability fields. Checking membership under the lock prevents faults on
unmapped or released allocations (including large OS-unmapped pages) and
eliminates concurrent retirement TOCTOU races without signal masking or
unchecked post-validate header reads. The interpreter likewise checks its
allocation registry before reading bridge-allocation headers.

The runtime design targets a CBGR check below 15 ns. That is a performance
budget, not a guarantee for every backend or a proof of memory safety.

---

## `Heap<T>` — unique owned allocation

`Heap<T>` and `Shared<T>` are declared in `core.base.memory`, not in
`core.mem` — mount them from `core.base` (`mount core.base.{Heap, Shared};`).
They are documented here because their layout is the CBGR triple
(`ptr`, `generation`, `epoch`) and every operation on them goes through
`core.mem`'s allocator.

```verum
Heap.new(value) -> Heap<T>                      // panics on OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Ownership

`Heap<T>` has an affine owner. A by-value argument transfers that owner.
Borrowing with `&Heap<T>` or `&mut Heap<T>` leaves ownership with the caller.
An inferred binding such as `let item = Heap.new(value)` carries the same
ownership contract as an explicitly typed binding.

`into_raw` transfers the allocation to the caller. To reclaim it, pass that
same pointer exactly once to `Heap.from_raw` with its original element type.

A heap can own a function or a closure. Its stored signature includes the
parameter and return types, required contexts and whether the function may
suspend. An operation that expects a different signature fails before the
stored callback is released. A closure keeps its captured values alive until
its last owner releases it.

A `List<Heap<T>>` owns each allocation inserted into it. Passing a named
heap value to `push` transfers responsibility for releasing that allocation,
including when the submitting function returns before the list is read.

### Introspection

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // leaks; returns static-lifetime mut ref
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // the header's epoch, not the reference's
```

### Implements

`Deref`, `DerefMut`, `Drop`, `Clone` (if `T: Clone`),
`Debug`, `Display` (both if `T` is), `Eq`, `Ord`, `Hash`,
`Default` (if `T: Default`).

The declared `Heap<T>.clone()` implementation allocates a new `Heap`
containing the result of `T.clone()`. The new allocation does not make
that result recursively independent: nested references and `Shared`
handles retain the sharing specified by their own clone contracts.
See [copy depth](/docs/language/memory-model#copy-depth); `T: Clone` alone
does not promise a deeply isolated snapshot or support in every backend.

The interpreter rejects an explicit `Heap.clone()` on its native
CBGR allocation with a carrier-layout diagnostic; native CBGR allocations
do not support `Heap.clone()` in the interpreter.
[Interpreter carrier checks](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — atomically ref-counted

Each successful call to `Shared.new(value)` creates a separate allocation.
Cloning a handle adds a strong owner of the same allocation. If `s` starts as
the sole owner, `s.ptr_eq(&copy)` returns `true` for `let copy = s.clone();`.
The strong count rises from one to two and returns to one when `copy` leaves scope.

A module that declares its own `Shared<T>` can import the standard type with
`mount core.base.memory.Shared as SharedAllocation;`. In that module,
`SharedAllocation.new(37)` calls the standard constructor and `Shared.new(36)`
calls the locally declared constructor.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // bumps refcount
s.downgrade() -> Weak<T>            // does not bump the strong count
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; says NOTHING about weak
s.get_mut() -> Maybe<&mut T>        // Some when strong == 1 AND weak == 0
s.make_unique() -> &mut T           // clone-on-write; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok when unique
s.ptr_eq(&other) -> Bool            // same allocation, not same value
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

The two conditions differ: after a single `downgrade()`,
`is_unique()` remains `true` (strong count is still 1) while `get_mut()`
returns `Maybe.None` because a weak observer exists.

`Weak<T>` carries the same triple and does not keep the value alive:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some while the target is live
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Copying a weak handle increments `weak_count()` by one. Dropping that copy
releases one observer. The allocation remains available to other observers
after the last strong owner drops, and `upgrade()` then returns `Maybe.None`.

---

## Allocator protocol

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Two things about that signature are load-bearing:

* the protocol takes **`size` and `align` separately**, not a `Layout` —
  `Layout` is a helper type used by container code, not part of this
  protocol;
* `alloc` returns a **triple** `(ptr, generation, epoch)`, not a
  bare pointer. Those are the pointer, generation, and epoch components
  needed to construct a validated `ThinRef` directly from the allocator's
  answer instead of reading the header back.

`GlobalAllocator` is the default implementation; it forwards to
`cbgr_alloc` and friends below.

### `Layout`

```verum
type Layout is {
    public size_:  Int,   // bytes
    public align_: Int,   // bytes (power of 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // panics on bad input
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // fallible
    fn from_size(size: Int) -> Layout                       // natural alignment
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // [T; N] layout
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // sequential layout
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` panics on invalid alignment (non-positive or
non-power-of-2) or negative size — use `try_from_size_align` at any
trust boundary (FFI, deserialised input).

### `AllocError`

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // human-readable
```

Implements `Display` (routes via `.message()`), `Debug`, and `Eq`
(per-variant; payload-bearing variants compare payloads).

### Default allocator — `cbgr_alloc`

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Raw release and resizing require an unsafe scope. The caller exclusively
owns the live block, supplies its original size when resizing, and ends all
uses of the old address on success. A failed resize leaves the original
allocation available. `cbgr_dealloc` reads the size from the allocation header.

### Context-scoped allocator

A function declares `using [AllocationContext]` to use a caller’s allocator. Bind the instance with `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`. A nested scope may supply its own instance. Leaving that scope restores the enclosing provider.

`alloc`, `alloc_zeroed` and `realloc` return a writable raw pointer, the allocation generation, and the epoch. Pass the pointer back to the same allocator. For a `MemStackAllocator`, `reset()` makes the reserved bytes available for reuse and `shutdown()` releases the backing block. Finish using any outstanding pointers first. The arena has one owner. Dropping it releases the backing block.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Fixed-width raw stores (`store_byte`, `store_i32`, `store_i64`, and raw
`*ptr = value`) track local slot write grants natively in Tier 1 AOT as well as
Tier 0, refusing writes through pointers derived from read-only borrows while
preserving retained allocation write grants across `retain_copy`.

### Slab heap statistics

`AllocatorLocalHeap.new(thread_id)` creates an explicit heap (alongside
`TieredAllocator`, `SimpleAllocator`, and `MemStackAllocator`). Its
`stats() -> AllocStats` snapshot counts successful allocations, deallocations,
direct large mappings, cumulative requested bytes and currently mapped slab
pages. The process-wide `mapped_slab_pages()` counts the slab mappings across
these heaps. An empty page can remain mapped for reuse. Call
`release_empty_pages()` on the owner to collect returned slots and unmap empty
pages. The successful result gives the number of pages released.

For a live block obtained directly from `cbgr_alloc` or `cbgr_realloc`, the unsafe `get_header_from_ptr` reads its inline CBGR header.

---

## Alignment

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

There is no `is_aligned(value, align)` — test it as
`align_down(value, align) == value`. The pointer-level predicates live in
`core.intrinsics.memory` (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Hazard pointers

A reader calls `acquire_hazard(ptr)`, rechecks the shared source that supplied the pointer, and keeps the returned `HazardGuard` alive throughout the access. Each thread can hold eight guards. Dropping a guard frees its slot for immediate reuse, in any order. The consuming method `guard.release()` ends the protection explicitly, and `guard.release_in_place()` clears the publication idempotently (used by wrapper drops such as `ThinRefGuard<T>`).

The owning thread removes the allocation from shared publication before calling `unsafe { retire_hazard(ptr, size); }` exactly once. Pass a block obtained from `core.mem.allocator.cbgr_alloc` or the low-level intrinsic `core.intrinsics.runtime.cbgr.cbgr_allocate` and its original positive size. A scan releases the underlying CBGR storage after the last guard protecting the address has been dropped. `force_reclaim_all()` scans pending retirements from all threads. `cleanup_thread_hazards()` releases the calling thread’s registration. Guards that remain live continue to protect their allocations.

Checked dereference through `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` or `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` returns a scoped `affine` `ThinRefGuard<T>` (implementing `Deref<Target = T>`, `as_ref`, `as_ptr`, `release`, and `Drop`). After rejecting null pointers and missing read capability, `try_deref` publishes a hazard pointer with `SeqCst` ordering before running full generation and epoch validation on every execution tier including AOT (with no null-only bypass), and retains the published hazard slot inside `ThinRefGuard<T>` across all reads until the guard drops. Borrows derived through `*guard` or `guard.as_ref()` are statically bound to the guard's scope (`E312` rejects escaping borrows). `Heap<T>.drop` and `cbgr_dealloc` coordinate retirement through `core.mem.hazard`: generation is revoked immediately while payload destruction and physical deallocation are deferred until all active hazard guards release, reclaiming deterministically when the last protecting guard drops.

### Hazard domain, guard, and CBGR retirement API

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats`, and `force_reclaim_all` are re-exported at `core.mem`. Mount `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards`, and the tuning constants directly from `core.mem.hazard`.

```verum
// Process-wide hazard domain handle (mount from core.mem.hazard)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; returns previous epoch
    public fn current_epoch(&self) -> Int;   // Acquire load
}

// Fast-path check: true once any thread has published a hazard pointer
public fn hazard_domain_active() -> Bool;

// Affine single-slot publication guard
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // idempotent; triggers reclaim if retirements pending
}

// Acquisition, retirement, reclamation, and thread teardown
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| Function | Behavior |
|---|---|
| `retire_hazard(ptr, size)` | Invalidates CBGR generation and enqueues `ptr` (from `cbgr_alloc` or `core.intrinsics.runtime.cbgr.cbgr_allocate`) for deferred `cbgr_deallocate`; triggers `force_reclaim_all()` once `RETIRED_THRESHOLD` is reached. Panics if `ptr` is null or `size <= 0`. |
| `retire_cbgr_raw(ptr)` | Used by `cbgr_dealloc`. Fast-paths directly to `cbgr_deallocate` when no hazard domain is active; otherwise revokes generation (`SeqCst`) and frees immediately if unprotected, or enqueues if any live `HazardGuard` pins `ptr`. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | Used by `Heap<T>.drop`. Revokes generation (`SeqCst`) first, then runs `drop_fn(ptr)` and `cbgr_deallocate` immediately when unprotected, or defers both payload destruction and deallocation until the last protecting guard drops. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Atomically advances or reads the hazard domain's epoch counter (`AcqRel` / `Acquire`). |

### Observability — `HazardStats`

```verum
type HazardStats is {
    protected_count: Int,    // distinct non-null protected addresses across all threads
    retired_count:   Int,    // pending retirements across all threads
    thread_count:    Int,    // registered threads
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Constants

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // per-thread slot count
const RETIRED_THRESHOLD:          Int = 64;     // amortises scan cost
const MAX_THREADS:                Int = 256;    // global cap
```

---

## Epoch manager

One global manager, reached through the `GLOBAL_EPOCH` static rather
than through a `global()` constructor:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Module-level wrappers over the same static — prefer these.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

The global epoch and wraparound counters are read from the same manager that records generation changes. An advance updates the counters before invoking registered callbacks. The manager snapshots its callback list under the lock and releases the lock before invoking the callbacks. Removing a callback prevents it from joining subsequent snapshots.

`MemHeaderView.from_header(&header)` captures the allocation flags when the snapshot is created. Calling `flags()` on that snapshot returns the captured value after later changes to the header.

Epoch matching is a separate part of snapshot validation. The interpreter
bridge allocator and native CBGR allocator use a bounded generation issuer:
allocation refuses exhaustion instead of wrapping, and retiring an allocation
sets its generation to zero. An explicit generation request uses the same
issuer and raises a runtime failure when exhausted; it does not revoke existing
allocations. These rules do not make released metadata safe to access.

For the standard-library epoch manager:

* the counter is **`UInt64`**, but only its low 16 bits reach a
  reference — that is the `EPOCH_MAX: UInt16 = 0xFFFF` half of
  `epoch_and_caps`;
* it advances when something calls `increment_epoch()`, not on a timer.
  `DEFAULT_SYNC_INTERVAL = 1000` is a count of **checks** between
  reloads in the per-thread `EpochCache`, not milliseconds.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Deterministic test-only epoch controls
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Capabilities

`core.mem.capability` (re-exported in full at `core.mem`) defines the monotonic capability lattice carried in the low 16 bits of every `ThinRef` and `FatRef`. Capabilities can only be attenuated (narrowed) — once removed, a right cannot be restored without creating a new reference from a higher-privilege owner.

```verum
// The raw bitflags, one per capability.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // bits 8..15 are unassigned

// Named combinations, defined in terms of the bits above.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Type-safe wrapper over the eight memory capability bits.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Capability helpers (`core.mem.capability`)

All helper functions below are re-exported from `core.mem`:

| Category | Function | Semantics |
|---|---|---|
| **Containment** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `true` when `(flags & cap) != 0`. |
| **Containment** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `true` when every bit in `required` is present in `flags`. |
| **Attenuation** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Keeps only bits in `flags & mask` (monotonic narrowing). |
| **Attenuation** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Clears the specified bits (`flags & !to_remove`). |
| **Predicates** | `can_delegate(flags: UInt16) -> Bool` | Tests `CAP_DELEGATE`. |
| **Predicates** | `can_revoke(flags: UInt16) -> Bool` | Tests `CAP_REVOKE`. |
| **Predicates** | `is_borrowed(flags: UInt16) -> Bool` | Tests `CAP_BORROWED`. |
| **Predicates** | `can_mutate(flags: UInt16) -> Bool` | Requires **both** `CAP_MUTABLE` and `CAP_WRITE`. |
| **Predicates** | `can_execute(flags: UInt16) -> Bool` | Tests `CAP_EXECUTE`. |
| **Delegation** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Returns `Maybe.Some(requested)` iff `can_delegate(parent_caps)` and `has_all_capabilities(parent_caps, requested)`; otherwise `Maybe.None`. |
| **Revocation** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Returns `Maybe.Some(caps & !to_revoke)` iff `can_revoke(caps)`; otherwise `Maybe.None`. |
| **Presets** | `owned_capabilities() -> UInt16` | Returns `CAP_OWNED`. |
| **Presets** | `shared_borrow_capabilities() -> UInt16` | Returns `CAP_BORROW_SHARED`. |
| **Presets** | `mutable_borrow_capabilities() -> UInt16` | Returns `CAP_BORROW_MUT`. |
| **Validation** | `validate_read(flags: UInt16) -> Bool` | Requires `CAP_READ`. |
| **Validation** | `validate_write(flags: UInt16) -> Bool` | Requires both `CAP_WRITE` and `CAP_MUTABLE`. |
| **Validation** | `validate_execute(flags: UInt16) -> Bool` | Requires `CAP_EXECUTE`. |
| **Packing** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Packs epoch in bits 16..31 and capabilities in bits 0..15. |
| **Packing** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Extracts the upper 16-bit epoch from a reference word. |
| **Packing** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Extracts the lower 16-bit capabilities from a reference word. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // no CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Embedded in the **low** 16 bits of the `epoch_and_caps` field of
references — `unpack_caps` is `(epoch_and_caps & 0xFFFF) as UInt16`.
`Database with [Read]` compiles to a reference with only `CAP_READ`
set; attempts to call a write method hit a compile-time check against
the method's required capability set.

---

## `GenerationalArena`

A **bump arena over bytes**, not a slotmap: it is not generic, it hands
back raw addresses (`Int`) rather than typed handles, and there is no
`ArenaHandle`, `insert`, `get` or `remove`. Nothing is freed individually —
`reset()` frees any retired chunks, reuses the active buffer, and bumps
one shared generation counter to invalidate every outstanding reference
into the arena at once.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // address; 0 on failure
a.alloc_aligned(size: Int, alignment: Int) -> Int // no auto-growth on this path
a.reset()                     // frees retired chunks, reuses active buffer, bumps generation
a.destroy()                   // frees all chunks and marks arena destroyed

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Save and roll back a bump position across chunks within one generation.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false if stale or reset() intervened
```

### Chunked pinning growth

`GenerationalArena.new(capacity)` creates a fixed-size arena via
`ArenaConfig.fixed(capacity)`. When constructed with a growable
`ArenaConfig` (such as `ArenaConfig.default()` or
`ArenaConfig.custom(initial, max, growth)`), `alloc(size)` uses
**chunked pinning growth**: when the active chunk cannot satisfy a
request, the arena allocates a fresh zeroed chunk and pins the previous
chunk in place instead of relocating or freeing prior memory. Existing raw
pointers and internal `ArenaRegion` handles therefore remain valid at
their exact addresses until rewound via `restore()`, invalidated via
`reset()`, or freed via `destroy()`.

- `alloc(size)` grows up to `config.max_capacity` across all live chunks;
  setting `max_capacity == 0` in `ArenaConfig.custom` selects **unbounded
  growth** (limited only by OS allocation and integer bounds).
- `alloc_aligned(size, alignment)` does **not** trigger auto-growth — it
  returns `0` when the aligned allocation exceeds the active chunk's
  capacity (or when `alignment` is non-positive or not a power of two).
  Pre-size the initial capacity when allocations require alignment beyond
  `ARENA_ALIGNMENT`.
- `used()` and `capacity()` report totals across **all live chunks**
  (active plus retired pinned chunks).
- `remaining()` reports the **active chunk's** remaining bytes before
  growth (`active_capacity - active_used`).
- `contains_ptr(ptr)` checks address containment across both the active
  chunk and all retired pinned chunks (address check only; it does not
  validate generation).

### Snapshots, reset, and teardown

`snapshot()` captures the arena's position across chunks (total used bytes,
active chunk index, active-chunk offset, allocation count, generation, and
rewind revision). `restore(snap)` rewinds across chunk boundaries when the
arena grew after the snapshot: it frees the active chunk and any newer
retired chunks, restores the snapshot's chunk as active, and rolls back
its bump pointer and `alloc_count`. `restore` returns `false` if the
snapshot is stale (different arena, intervening `reset()` or `destroy()`,
or a snapshot from a discarded rewind branch).

`restore` rewinds **without** bumping the generation, so raw references
into the rolled-back span become address-invalid (and freed chunks are
unmapped) without failing a CBGR generation check; internal `ArenaRegion`
handles also record rewind revisions so discarded allocations are never
revived. `reset()` is the operation that advances the generation so CBGR
detects stale references: it frees all retired chunks, zeroes retired
accounting, resets the active buffer's bump pointer and `alloc_count` to
`0` while keeping the active buffer mapped for reuse, and increments
`generation` and `reset_count`.

`GenerationalArena` has no `Drop` implementation: call `destroy()`
explicitly to free both retired chunks and the active buffer and mark the
arena destroyed (`is_destroyed() == true`).

`GenerationalArena` does **not** implement `Allocator` — to install a
bump allocator for a scope, use `MemStackAllocator` (see
[the context-scoped allocator](#context-scoped-allocator)).

Arenas are the idiomatic choice for:
- AST trees (parser lifetimes)
- Game engine objects (frame-scoped)
- Request-scoped data (web-server tasks)

### Configuration — `ArenaConfig`

```verum
type ArenaConfig is {
    initial_capacity: Int,    // bytes
    max_capacity:     Int,    // bytes; 0 = unbounded growth
    growth_factor:    Int,    // percentage; 200 = double on growth
};
```

| Constructor | Initial / max / growth |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200% (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100% (no growth) |
| `ArenaConfig.custom(initial, max, growth)` | explicit bytes; `max == 0` allows unbounded growth |

### Errors — `ArenaError`

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // human-readable formatter
```

Implements `Display` (routes via `.message()`), `Debug` (renders the
variant and payload braces), `PartialEq`, and `Eq`.

### Constants

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = double
const ARENA_ALIGNMENT:        Int = 8;            // 64-bit word
const ARENA_GEN_INITIAL:      Int = 1;            // matches CBGR GEN_INITIAL
```

---

## Segment allocator (internal)

```verum
// Partitioning constants
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Slice state bytes
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Segment kinds
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // alongside per-slice SliceInfo
```

Allocations are grouped into `BIN_COUNT` (73) size classes spaced at ~12.5%
intervals (`SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`, `QUEUE_COUNT`,
`SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats`, and helpers
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent` in `size_class.vr`). Small objects come from
thread-local segments via `segment_alloc`; medium / large allocations are
bookkept separately.

---

## `LocalHeap`

```verum
type LocalHeap is { ... };

// Lifecycle
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Freelist pointer-encoding keys (re-exported from `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Allocation (Tier-0: through CBGR `cbgr_alloc` rather than directly)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Observability
get_heap_stats() -> HeapStats
```

`heap_alloc` returns `(ptr, generation, epoch)`. For a slab allocation the generation is the page’s base generation plus its slot counter. A dedicated huge allocation takes both values from the segment header. Pass the saved generation and epoch to `heap_free_validated`. Each heap operation borrows the current thread’s heap for the duration of the call. A caller that takes a mutable reference with `get_heap` must release it before the next heap operation or shutdown. The first allocation obtains the current thread ID from the OS. An unavailable ID produces `ThreadIdUnavailable`. Reading statistics leaves an uninitialized heap untouched.

`init_encoding_keys()` seeds the process heap pointer-encoding key (`ENCODE_KEY`) from the OS entropy source via `core.sys.common.random_bytes`, performing a bounded 2-attempt non-zero retry and installing the key with an atomic compare-and-swap (`AcqRel`/`Acquire`). The call is idempotent, and each initialized slab page owns its selected key, so retrying the entropy source cannot invalidate existing freelist links. `encoding_keys_are_seeded() -> Bool` is a 1-bit status predicate reporting whether the process heap pointer-encoding key has been seeded without disclosing any key bits. Both functions are re-exported from `core.mem`.

### `HeapStats`

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // every field zero — bootstrap initialiser
```

### Errors — `HeapError`

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | human-readable |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | `From` impl |

Implements `Display` (routes via `.message()`), `Debug`, and `Eq`
(per-variant; payload-bearing variants compare payloads).

### Constants

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (lock-free fast path)
const PAGE_HEADER_SIZE:          Int    = 128;   // declared in size_class.vr,
                                                 // where blocks_per_page uses it

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Each thread owns its heap. A cross-thread free adds the returned block to its owning page’s atomic list.

Each slab page reserves 128 bytes (`PAGE_HEADER_SIZE`) for its
`HeapPageHeader`. Its contiguous block storage is followed by one generation
byte per block. `blocks_per_page(bin)` accounts for both regions. A 64 KiB page
holds 7,267 eight-byte blocks.

`PageQueue.peek()` returns the mapped address of the front page. The unsafe methods `push_front`, `push_back` and `remove` require an exclusively owned queue. A linked page must stay mapped at the same address until removal. Removing a page which belongs to another queue returns `false` and preserves both queues.

---

## CBGR error types

The reference-validation surface returns two error types: the `UseAfterFreeError` record and the 4-variant `RevocationError` sum type.

### `UseAfterFreeError` — record type

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` returns the generation and epoch stored in the reference.
`actual_snapshot()` returns `Maybe.Some((generation, epoch))` when the check
observed both values. A null reference, a capability refusal, an owner mismatch
or an allocation check that returned only a boolean carries `Maybe.None`.
`type_name()` identifies the value type. `message()` describes the refusal.
Implements `Display`, `Debug`, `PartialEq`, and `Eq`.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Use `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
when both observed values are available. `null_pointer(type_name)` and
`capability_violation(capability, type_name)` construct the corresponding
diagnostics. `Display` and `Debug` include the message.

### `RevocationError` — 4-variant sum

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

Implements `Display`, `Debug`, `PartialEq`, and `Eq`.

---

## Capability audit ring

The CBGR system records every capability-state transition as a
`CapEvent` and commits it into a lock-free single-producer / multi-
consumer ring (`cap_audit_ring.vr`).  Observers — panic post-mortem
handlers, runtime monitors, and debugger UIs — read recent events
via `recent(n)`.

### `CapEventKind` — 6-variant tag

```verum
type CapEventKind is
    | Revoke         // capability revoked (e.g., write→read)
    | Attenuate      // capability narrowed (subset retained)
    | RefIncr        // reference count increment
    | RefDecr        // reference count decrement
    | GenBump        // generation field bumped (free path)
    | EpochAdvance   // wraparound-safety epoch bump
    ;
```

### `CapEvent` — 8-field record

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // ring-assigned on commit; 0 = un-committed
    ptr_id:              UInt64,    // CBGR user-pointer address, as a stable id
    generation_before:   UInt32,
    generation_after:    UInt32,    // equal when the event does not bump it
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // equal when the event does not touch caps
    timestamp_ns:        UInt64,    // monotonic clock; 0 when unsupported
};
```

The last field is a **timestamp**, not an epoch — the ring records when a
transition happened, and the epoch is not part of the event.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | returns seq=0 |
| `event.bumped_generation() -> Bool` | true for Revoke + GenBump |


`bumped_generation()` is **kind-driven**, not diff-driven: it returns
`true` iff the kind is `Revoke` or `GenBump`, regardless of whether
the before/after generation values happen to differ.  This intent-based
semantics matches the doc-comment contract and pinned in the audit
suite.

### Ring API

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // power of 2 for efficient mod

is_enabled() -> Bool
enable()                                         // idempotent
disable()
count() -> UInt64                                // last sequence reserved since reset
recent(n: Int) -> List<CapEvent>                 // bounded by min(n, ring fill)

// Each writer takes only the fields its own kind can change, and each
// returns the commit sequence (0 when the ring is disabled).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // global; ptr_id = 0

commit(event: CapEvent) -> UInt64                // the writers' shared tail
```

`count()` returns the latest reserved sequence. A writer can still be publishing that event when the counter is read. Disabling recording preserves the counter and existing entries.

`recent(n)` examines at most 256 slots and returns events in ascending sequence order. A nonpositive request returns an empty list. A reader takes a slot while copying its payload and skips an occupied or overwritten slot. Each returned event is an independent snapshot, so later commits and a test reset preserve the contents already returned.

At the umbrella root `core.mem`, the non-prefixed ring helpers are re-exported
as `commit_cap_event`, `recent_cap_events`, `cap_event_count`,
`enable_cap_audit`, `disable_cap_audit`, and `cap_audit_is_enabled`.

---

## Read-only diagnostics

`core.mem.diagnostics` is the introspection surface — no mutating
operations.  Used by panic post-mortem handlers, runtime monitors,
and debugger integrations.

### `MemHeaderView` — snapshot of an allocation header

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // low 16 bits of the header's epoch_and_caps
    capabilities: UInt16,   // high 16 bits of the same word
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — stack-trace entry

```verum
type CallFrame is {
    function:            Text,   // empty when symbolication failed
    file:                Text,   // empty when the source map missed
    line:                Int,    // 1-indexed; 0 = unknown
    column:              Int,    // 1-indexed; 0 = unknown
    instruction_pointer: UInt64, // 0 is the "no frame" sentinel
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // unsymbolicated frame
}
```

### Functions

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

The producer-side wiring (writing `MemHeaderView` snapshots from the
allocator on each cbgr_alloc, populating the call-stack from VBC
debug info) is owned by the CBGR allocator and the interpreter
debugger — those are tested separately.

---

## Raw memory operations

There are two families, and they are not interchangeable.

`core.intrinsics.memory` — reference-taking, lowered to the LLVM
intrinsic of the same name:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // overlap-safe
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — **address**-taking, with an
interpreter fallback written in Verum, for code that holds a raw
address rather than a reference:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // overlap-safe
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // NUL-terminated
fn strcmp(a: Int, b: Int) -> Int
```

Both bypass CBGR. Use only in allocator implementations, FFI
boundaries, or when you can prove safety by other means.

When 8-byte raw word operations (`ptr_read`, `ptr_write`) access a pointer
exported from `List<Int>.as_ptr()` / `as_mut_ptr()` or a `Deque<Int>` value-slot
heap backing, the runtime tracks the exported backing range across Tier 0 and
Tier 1 (preserving Verum Value-slot encoding/decoding and revoking projections
before the backing is freed) without altering plain machine-word semantics for
raw `cbgr_alloc` memory, packed `List<Byte>`, or foreign buffers.

`core.base.memory.zero(&mut first, count)` requires an unsafe scope. The
caller supplies an exclusively writable allocation covering `count` consecutive
values and guarantees that zero bytes form a valid representation of each
value. The count must be nonnegative and the total byte count must fit in
`Int`. The operation overwrites the previous values without running their
destructors.

---

## Constants

```verum
// AllocationHeader layout and flags (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// AllocationFlags bit constants
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // epoch-cache resync period

const SSO_CAPACITY:    Int = 23;              // core.text — inline capacity
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // i.e. 16 OS pages of 4 KiB
```

`PAGE_SIZE` here is the **allocator's** page, not the OS page; the 4096-byte
one is `core.sys.common.PAGE_SIZE` (a `USize`).

---

## Errors

The three error types are declared once each, above: `UseAfterFreeError`
and `RevocationError` under [CBGR error types](#cbgr-error-types),
`AllocError` under [the allocator protocol](#allocerror).

On a CBGR violation, the runtime:
1. Constructs a `UseAfterFreeError` with full diagnostic context.
2. Invokes the installed panic handler (default: abort with stack
   trace).

---

## CBGR execution tiers

`core.mem`'s own selector is `CbgrTier` — four variants, not two, and
there is no `ExecutionMode` or `current_mode()`:

```verum
type CbgrTier is
    | Interpreter    // full validation
    | BaselineJit
    | OptimizingJit
    | Aot            // minimal validation
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

The runtime probes live in `core.intrinsics.runtime.tier`:

```verum
fn is_interpreted() -> Bool    // true only under the VBC interpreter
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT baseline,
                               // 2 = JIT optimized, 3 = AOT
```

Under AOT both are compile-time constants. The tier affects how the CBGR
check is produced, not whether it runs:

- **Interpreter**: software check every deref, via the VBC
  `Deref` / `DerefMut` opcodes — the safe-by-default path, because
  the interpreter validates every reference regardless of the
  reference's static CBGR tier.
- **AOT**: each CBGR tier lowers to a distinct code sequence in
  LLVM IR. Tier-0 references emit the load-compare-branch pattern;
  tier-1 references proven safe by escape analysis are elided to a
  direct load (0 ns); tier-2 `&unsafe T` references compile to a
  direct load with no check.

There is no JIT tier in between; a Verum program runs either in the
interpreter or as AOT-compiled native code. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` and the `1` / `2` of `get_tier` are reserved
names that are neither selected nor returned — treat a non-zero tier as
"compiled", not as "JIT-compiled".

---

## See also {#cross-references}

- **[Language → memory model](/docs/language/memory-model)** — the user-level story.
- **[Language → references](/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Language → CBGR](/docs/language/cbgr)** — conceptual model.
- **[Architecture → CBGR internals](/docs/architecture/cbgr-internals)** — data structures + algorithms.
- **[intrinsics](/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/docs/stdlib/sys)** — OS-level `os_alloc` / `os_free` under the segment allocator.
