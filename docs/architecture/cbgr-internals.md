---
sidebar_position: 5
title: CBGR Internals
description: "Verum documentation: CBGR Internals."
---

# CBGR Internals

This page covers the runtime layout, validation sequence, and
compile-time promotion analyses behind Counter-Based Generation
References (CBGR). For the user-facing model, see
[Language → CBGR](/docs/language/cbgr).

## Quick start {#quick-start}

Pass a managed shared borrow (`&SlotCounter`) and mutable borrow (`&mut SlotCounter`) across function boundaries to observe CBGR reference semantics directly:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Data structures

### AllocationHeader

32 bytes, prepended immediately before every CBGR-tracked heap
payload, 32-byte aligned (**half a 64-byte cache line** on x86_64 and
aarch64). Both the Tier 0 interpreter and the Tier 1 AOT runtime share
this single canonical layout, declared in `core/mem/header.vr` and
pinned by the `ALLOCATION_HEADER_*` offset constants in
`crates/verum_common/src/layout.rs`.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Offset  0 (4 B) — payload size in bytes (excluding header)
    alignment: UInt16,       // Offset  4 (2 B) — requested user alignment (validated ≤ 4096)
    base_offset: UInt16,     // Offset  6 (2 B) — header address − malloc base (front slack)
    generation: UInt32,      // Offset  8 (4 B) — CBGR generation counter (atomic)
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — packed: epoch (low 16 bits) + capabilities (high 16 bits)
    type_id: UInt32,         // Offset 16 (4 B) — runtime type identifier
    flags: UInt32,           // Offset 20 (4 B) — allocation state flags
    ref_count: UInt32,       // Offset 24 (4 B) — atomic reference count (starts at 1)
    total: UInt32,           // Offset 28 (4 B) — full malloc extent (front slack + 32 + user size)
};
```

`generation` (offset 8) and `epoch_and_caps` (offset 12) sit adjacent
on an 8-byte boundary so `load_generation_epoch_combined()` can read
both in a single 64-bit `Acquire` atomic load on the hot path.
Deallocation and revocation update the header with `Release`/`AcqRel`
ordering so reader visibility is guaranteed without an extra full
fence.

### ThinRef\<T\>

16 bytes (fits in two 64-bit registers). Used for sized `T` on Tier 0
(`&T`) and Tier 1 (`&checked T`); Tier 2 (`&unsafe T`) lowers to an
8-byte raw pointer.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Offset  0 (8 B) — pointer to user payload (header at ptr - 32)
    generation: UInt32,      // Offset  8 (4 B) — expected generation counter
    epoch_and_caps: UInt32,  // Offset 12 (4 B) — capabilities (bits 0–15) + epoch (bits 16–31)
};
```

### FatRef\<T\>

32 bytes (half a 64-byte cache line). Used when `T` is unsized
(slices, `dyn` protocol objects) or for subslice views that carry a
byte offset from the base allocation.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Offset  0 (8 B) — pointer to user payload
    generation: UInt32,        // Offset  8 (4 B) — expected generation counter
    epoch_and_caps: UInt32,    // Offset 12 (4 B) — capabilities (bits 0–15) + epoch (bits 16–31)
    metadata: Int,             // Offset 16 (8 B) — slice length or dyn vtable pointer
    offset_from_base: UInt32,  // Offset 24 (4 B) — byte offset from base allocation (for subslices)
    reserved: UInt32,          // Offset 28 (4 B) — slice storage format (0 = value slots, 1/2/4/8 = packed ints, 0x84/0x88 = packed floats)
};
```

## Check sequence

Because the user payload starts 32 bytes past `AllocationHeader`
(`HEADER_SIZE = 32`) and `generation` sits at offset `+8` inside the
header, `header.generation` lives at **`user_ptr - 24`** (`-32 + 8`).

```verum
// Conceptual fast-path check matching core/mem/header.vr
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

On x86_64, the generation-check fast path lowers to:

```asm
    mov    rax, [rdi]                 ; load r.ptr (user payload, 32 bytes past AllocationHeader)
    mov    ecx, [rax - 24]            ; load header.generation (offset +8 inside the 32-byte header)
    cmp    ecx, [rdi + 8]             ; compare against r.generation
    jne    .uaf_handler
    ret
```

The CBGR validation fast path targets a **`< 15 ns` design budget**
per Tier 0 dereference (and `0 ns` check overhead for Tier 1
`&checked T` and Tier 2 `&unsafe T` under AOT).

## Allocator

The standard-library memory layer (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`) follows a
Mimalloc-style segmented heap design:

- **Segment** (`MemSegment`): 32 MiB virtual memory region divided
  into 64 KiB slices, lazily committed.
- **Page**: 64 KiB slab page within a segment; each page serves one
  size class.
- **Size classes** (`core/mem/size_class.vr`): 73 bins (`BIN_COUNT = 73`)
  spaced at ~12.5% intervals from 8 bytes up to 5 MiB, with bin 73
  handling huge direct allocations.
- **Per-thread local heap** (`AllocatorLocalHeap`): thread-local cache
  for lock-free fast-path allocation and remote-free draining.

Freeing an object:
1. Atomically revokes `header.generation` (incrementing it and handling
   wraparound via epoch advancement).
2. Coordinates retirement through `core/mem/hazard.vr`:
   - `Heap<T>.drop` checks the fast-path predicate `hazard_domain_active()`
     (`TABLE != 0`). When no thread has published a hazard pointer, it runs
     `@intrinsic("heap_slot_drop", self.ptr)` and `cbgr_dealloc` directly;
     when the domain is active, it delegates to
     `retire_cbgr_with_drop(ptr, drop_fn)`, which revokes the generation
     (`cbgr_invalidate`, `SeqCst`) and defers both payload destruction and
     physical deallocation while any live `HazardGuard` / `ThinRefGuard<T>`
     protects `ptr`.
   - `cbgr_dealloc` routes through `retire_cbgr_raw(ptr)`, which fast-paths
     directly to `cbgr_deallocate` when no hazard domain is active, and
     otherwise revokes generation (`cbgr_invalidate`) and defers physical
     deallocation while `ptr` is hazard-protected.
   - If allocating a `RetiredNode` fails under OOM while `ptr` is protected,
     both `retire_cbgr_raw` and `retire_cbgr_with_drop` keep the allocation
     revoked and leaked rather than unwinding out of `Drop` or freeing a
     protected block.

The process-wide hazard domain (`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`)
maintains up to `MAX_THREADS = 256` cache-line-aligned thread rows with
`HAZARD_POINTERS_PER_THREAD = 8` atomic pointer slots each, plus a lock-free
retirement list scanned in batches at `RETIRED_THRESHOLD = 64` (or on demand
via `force_reclaim_all()` and `cleanup_thread_hazards()`). A reader can
explicitly publish a CBGR allocation through `acquire_hazard`, recheck its
source, and retain the `affine` `HazardGuard` (`ptr`, `is_protecting`,
`release`, `release_in_place`, `Drop`) until the final access; an owner that
removes an allocation from shared publication passes it to
`retire_hazard(ptr, size)`. Guarded readers and the retiring owner must
participate in this protocol.

Checked dereference through `ThinRef<T>.try_deref` and `deref_thin`
publishes a `SeqCst` hazard pointer before running full generation and
epoch validation on all execution tiers (including AOT) and returns a
scoped `affine` `ThinRefGuard<T>` (`Deref<Target = T>`, `as_ref`,
`as_ptr`, `release`, and `Drop`). Dropping `ThinRefGuard<T>` calls
`HazardGuard.release_in_place()`, which clears the hazard slot (`SeqCst`)
and runs `force_reclaim_all()` whenever `RETIRED_COUNT != 0` so deferred
payload destruction and physical release reclaim deterministically when the
last protecting guard releases, while derived borrows remain statically
bound to the guard's scope.

## Generation wraparound

Generations are 32-bit (`GEN_INITIAL = 1` through
`GEN_MAX = 0xFFFF_FFFE`, reserving `0` for `GEN_UNALLOCATED`), which
can wrap after ~4.29 billion allocations on the same slot.

**Solution**: 16-bit epochs (`UInt16`), stored in the lower 16 bits of
`AllocationHeader.epoch_and_caps` (offset 12) and mirrored in the
upper 16 bits of `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`.
When `AllocationHeader.increment_generation` reaches `GEN_MAX`, it:

1. Atomically increments the 16-bit epoch via a CAS loop on
   `epoch_and_caps` (preserving the upper 16-bit capabilities mask and
   panicking on `UInt16` overflow at `0xFFFF` rather than silently
   wrapping and creating ABA aliasing).
2. Resets `generation` back to `GEN_INITIAL` via CAS.
3. Notifies the global epoch manager (`core.mem.epoch.notify_generation_wraparound` in `core/mem/epoch.vr`).

Any stale reference carrying the previous epoch fails validation on
its next dereference even if the 32-bit generation counter reaches the
same value again.

## Capability bits

The low 8 bits of the 16-bit `capabilities` field (upper 16 bits of
`AllocationHeader.epoch_and_caps`, lower 16 bits of
`ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps`) encode a
monotonically attenuating memory-capability set (`MemCapability` in
`core/mem/capability.vr`):

| Bit | Name | Meaning |
|-----|------|---------|
| 0 | `CAP_READ` | reads permitted (always set for a live reference) |
| 1 | `CAP_WRITE` | writes permitted |
| 2 | `CAP_EXECUTE` | the target is callable (function pointers) |
| 3 | `CAP_DELEGATE` | the reference can create sub-references |
| 4 | `CAP_REVOKE` | the holder can revoke outstanding copies |
| 5 | `CAP_BORROWED` | this is a borrow, not an owner |
| 6 | `CAP_MUTABLE` | `&mut` semantics (exclusive access) |
| 7 | `CAP_NO_ESCAPE` | optimisation hint: cannot escape the function |

**Monotonic attenuation**: capabilities can only be *removed* as a
reference is passed around — a `Database.readonly()` transformation
clears `CAP_WRITE` once and the result can never regain it. The
compiler enforces this at every conversion point, and runtime header
attenuation (`AllocationHeader.attenuate_capabilities`) applies an
atomic `fetch_and` mask so concurrent threads cannot restore removed
bits.

A write-guarded dispatch checks the required bit:

```verum
assert(has_capability(caps, CAP_WRITE));
```

The check lowers to a single bitwise AND and conditional branch.

## Compile-time analysis suite

The tier decisions that let the compiler emit `&checked T` instead of
the default Tier 0 `&T` come from a battery of analyses in
`verum_cbgr`:

| Module | Role |
|--------|------|
| `tier_analysis.rs`          | unified API — composes the results below into per-reference tier decisions |
| `escape_analysis.rs`        | forward dataflow; four states: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | refines `Escapes` with provenance data for SBGL decisions |
| `ownership_analysis.rs`     | tracks move/borrow/consume per reference |
| `concurrency_analysis.rs`   | data-race detection driven by `Send`/`Sync` |
| `lifetime_analysis.rs`      | classic borrow checking |
| `nll_analysis.rs`           | non-lexical lifetimes (fine-grained region inference) |
| `polonius_analysis.rs`      | Polonius-style origin tracking for hard cases |
| `dominance_analysis.rs`     | dominator-based promotion |
| `points_to_analysis.rs`     | Andersen-style points-to graph |
| `smt_alias_verification.rs` | SMT-backed alias proofs when the others are inconclusive |

The pipeline walks references through each analysis, producing a
`TierAnalysisResult` that records decisions per `RefId` along with
statistics used for the optimiser's tier distribution report.

### Promotion rule

Only references classified as `NoEscape` are eligible for SBGL
(stack-backed generation-less) promotion. `MayEscape` and `Escapes`
stay at Tier 0. When purely syntactic analyses are inconclusive,
`smt_alias_verification.rs` asks the SMT solver whether two references
can alias — anything short of a non-aliasing proof falls back to
Tier 0.

## Latency budgets

CBGR is engineered around strict user-facing latency and memory
budgets:

| Operation | Design budget | Notes |
|-----------|---------------|-------|
| Tier 0 `&T` deref check | `< 15 ns` | Single load-compare-branch against `header.generation` at `[ptr - 24]` (or combined 64-bit load of `generation` + `epoch_and_caps`). |
| Tier 1 `&checked T` deref | `0 ns` check overhead | Direct load after compile-time escape/dominance promotion. |
| Tier 2 `&unsafe T` deref | `0 ns` check overhead | Raw 8-byte pointer load inside `unsafe`. |
| Memory overhead | `< 5%` target | 32-byte `AllocationHeader` (half cache line) + 16-byte `ThinRef<T>`. |
| Allocation / free fast path | Lock-free per-thread | Served from `AllocatorLocalHeap` 64 KiB pages with atomic `generation` bump on free. |

## VBC tier opcodes

Each tier is a distinct VBC instruction, so the tier decision is
visible all the way down to the bytecode — both the Tier 0 interpreter
and the Tier 1 AOT lowering pipeline read the same opcodes:

| Opcode | Mnemonic | Meaning |
|--------|----------|---------|
| 0x70 | `Ref`           | Tier 0 immutable borrow |
| 0x71 | `RefMut`        | Tier 0 mutable borrow |
| 0x72 | `Deref`         | deref with CBGR validation |
| 0x73 | `DerefMut`      | mutable deref with validation |
| 0x74 | `ChkRef`        | explicit validation check (guard) |
| 0x75 | `RefChecked`    | Tier 1 — compiler-proven safe, 0 ns check overhead in AOT |
| 0x76 | `RefUnsafe`     | Tier 2 — unsafe, 0 ns check overhead in AOT |
| 0x77 | `DropRef`       | drop a reference (bookkeeping only) |
| 0x7A | `RefLocal`      | typed stack-local scalar reference (alloca address in AOT) |
| 0x7B | `RefObj`        | typed heap-object reference (pointer passthrough in AOT) |
| 0x7C | `RefCheckedMut` | Tier 1 mutable reference |
| 0x7D | `RefUnsafeMut`  | Tier 2 mutable reference |

### Tier behaviour across execution modes

| Mode                | Tier 0 deref | Tier 1 deref | Tier 2 deref |
|---------------------|--------------|--------------|--------------|
| Tier 0 Interpreter  | full check  | full check (safety first) | full check (safety first) |
| Tier 1 AOT (LLVM, debug)   | full check  | direct load | direct load |
| Tier 1 AOT (LLVM, release) | full check, elided where escape analysis proves safe | direct load | direct load |

The interpreter intentionally validates *every* deref regardless of
tier — it is the safe-by-default executor. Tier 1 and Tier 2 give
their 0 ns check-elision benefit under Tier 1 LLVM AOT, where the
check is proven away statically. Production execution uses these two
tiers (Tier 0 VBC interpreter and Tier 1 LLVM AOT, with MLIR AOT for
GPU kernels); experimental JIT entry points exist in `verum_compiler`
and `verum_codegen::mlir::jit` for interactive development rather than
as a production tier.

### MLIR lowering

The `verum` MLIR dialect mirrors the VBC CBGR operations (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

In LLVM lowering (`crates/verum_codegen/src/llvm/vbc_lowering.rs`), each
`verum_vbc::types::CbgrTier` maps to the corresponding `RefTier`:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — managed reference; emits full
  validation against the `core/mem` header contract.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — compiler-proven `&checked T`;
  lowers to a direct load without a generation check.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — programmer-proven `&unsafe T`;
  lowers to an unchecked raw load.

## Threads and concurrency

CBGR is designed to be lock-free on the fast path:

- Per-thread local heap avoids contention.
- Generations are atomic loads (no fences needed on x86_64 TSO).
- Hazard pointers (`core/mem/hazard.vr`) protect concurrent readers
  against premature reclamation.

On weakly-ordered architectures (aarch64), `Acquire` ordering on deref
and `Release`/`AcqRel` ordering on free and revocation provide the
required cross-thread visibility.

## Analysis configuration knobs

CBGR ships a uniform configuration surface across every static
analysis pass. **Every gate listed below is honoured by the
consumer code** and pinned by a unit test inside the
corresponding analyser module — the user-facing contract is
"set the field, observe the difference".

The configs share a uniform shape:

* Each `*Config` carries production-suitable defaults.
* Where the same config has multiple stances (aggressive vs
  conservative vs disabled), factory constructors expose them.
* Where a result struct exists, it mirrors the config booleans
  through `*()` accessors so diagnostic builders never need to
  re-read the analyser's internal state.
* `min_confidence`-style threshold fields filter every warning
  class identically (one filter pass per detector, applied
  centrally).
* `max_*` cap fields with default `0` mean "unlimited"; any
  positive value bounds the analysis cost at the price of
  potentially missing entries in the truncated tail (documented
  inline in the analyser source).

### `LifetimeAnalysisConfig`

| Field                  | Default | What it gates                                          |
|------------------------|---------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`  | Phase 1 (lifetime creation per reference). When `false`, the analyzer skips Phase 1 entirely; downstream phases see an empty `ref_lifetimes` map. Used by embedders importing lifetime IDs from an upstream IR. |
| `check_outlives`       | `true`  | Phase 4 (constraint solving). When `false`, the constraint vector is still surfaced (callers driving their own solver consume it) but `violations` stays empty and `stats.constraints_solved == 0`. |
| `detailed_diagnostics` | `true`  | Surfaced via `LifetimeAnalysisResult.detailed_diagnostics()`. Diagnostic builders consult it to choose between verbose (span / region / chain detail) and compact (one-line summary) rendering. |
| `max_iterations`       | `1000`  | Upper bound for the liveness fixed-point loop. Prevents pathological CFGs from running unbounded analysis time. |

### `NllConfig`

| Field                  | Default | What it gates                                          |
|------------------------|---------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`  | Surfaced via `NllAnalysisResult.two_phase_borrows_enabled()`. Diagnostic builders consult this when explaining a single-phase borrow rejection — when `false`, the message can suggest enabling two-phase as the fix; when `true`, the rejection is structural. |
| `polonius_mode`        | `false` | Surfaced via `NllAnalysisResult.polonius_mode()`. Tags the result for downstream Polonius origin-tracking consumption. |
| `max_iterations`       | `1000`  | Upper bound for both the liveness and constraint-solver fixed-point loops. |
| `detailed_diagnostics` | `true`  | Surfaced via `NllAnalysisResult.detailed_diagnostics()` for verbose vs compact rendering. |

### `OwnershipAnalysisConfig`

| Field                | Default         | What it gates                                       |
|----------------------|-----------------|-----------------------------------------------------|
| `track_stack`        | `false`         | When `false`, `AllocationKind::Stack` allocations are dropped from the analysis (stack lifetime is structural, not heap-style). |
| `track_temporaries`  | `false`         | Same shape as `track_stack` for `AllocationKind::Temporary` (expression-result allocations). Embedders that need to track them opt in. |
| `detect_leaks`       | `true`          | Leak-detection pass. When `false`, the leak warning list is empty regardless of analysis state. |
| `min_confidence`     | `0.5`           | Filters every warning class (double-free, use-after-free, leak) whose `confidence` is below the threshold. |
| `max_blocks`         | `0` (unlimited) | Caps the CFG block walk in `extract_allocation_sites`. Trade-off: bounded analysis cost at the price of potentially missing allocations in the truncated tail. |

### `PoloniusConfig`

| Field                  | Default | What it gates                                          |
|------------------------|---------|--------------------------------------------------------|
| `max_iterations`       | `1000`  | Upper bound for the Datalog-style fixed-point loop in `compute_output_facts`. |
| `location_sensitive`   | `true`  | Surfaced via `PoloniusAnalysisResult.is_location_sensitive()`. Diagnostic builders consult this when explaining a loan rejection — when `false`, the message can suggest enabling location-sensitive analysis as the fix; when `true`, the rejection is structural. |
| `check_moves`          | `true`  | Surfaced via `PoloniusAnalysisResult.check_moves_enabled()`. Downstream consumers that wrap the analyser with `MoveTracker` integration check this flag before consulting the tracker — `false` suppresses the move-error class from the diagnostic surface. |

### `EscapeAnalysisConfig`

| Field                    | Default | What it gates                                          |
|--------------------------|---------|--------------------------------------------------------|
| `enable_interprocedural` | `true`  | Cross-function escape analysis. Disabling falls back to per-function conservative results. |
| `max_iterations`         | `100`   | Upper bound for the interprocedural fixed-point loop. |

### `AbstractionConfig` (path-sensitive predicate abstraction)

| Field                  | Default | What it gates                                          |
|------------------------|---------|--------------------------------------------------------|
| `max_abstraction_level`| `4`     | Caps the abstraction level requested by `abstract_predicate`. Higher → more aggressive (less precise). |
| `path_threshold`       | `50`    | `merge_similar_paths` skips work when path count is below this. |
| `use_z3_equivalence`    | `true`  | Gates `check_equivalence_z3`. When `false`, the method returns the conservative "not provably equivalent" answer without invoking the SMT layer (stats counter still increments). Surfaced via `z3_equivalence_enabled()`. |
| `use_subsumption`      | `true`  | Gates `check_subsumption_z3` symmetrically. Surfaced via `subsumption_enabled()`. |
| `use_widening`         | `true`  | Master switch over `abstract_level3`. When `false`, level-3 falls back to level-2 (no widening) — preserves precision at the cost of slower convergence on deeply-nested loops. Surfaced via `widening_enabled()`. |
| `widening_threshold`   | `3`     | When widening is enabled: widen after this many iterations on the same predicate hash. |
| `max_cache_size`       | `10000` | Caps the abstraction / equivalence / subsumption caches to bound memory growth on long runs. |
| `incremental_merging`  | `true`  | Surfaced via `incremental_merging_enabled()`. External enumerators that produce path lists consult this to decide whether to fold paths into the merger as they're produced (incremental) or accumulate the full list and merge once at the end. |

### `PromotionConfig`

| Field                  | Default | What it gates                                          |
|------------------------|---------|--------------------------------------------------------|
| `enable_promotion`     | `true`  | Master switch. When `false`, every reference falls to `KeepManagedConservative` regardless of analysis. |
| `extra_conservative`   | `false` | Adds the async/await-crossing + exception-path safety checks to the promotion verdict. `aggressive()` clears it; `conservative()` sets it. |
| `allow_heap_promotion` | `false` | When `false` (default), a reference with `is_stack_allocated == false` falls back to `KeepManagedConservative` even when dominance + escape analysis approves. The safe default — heap-rooted promotions need additional liveness analysis the analyzer hasn't produced for that reference. `PromotionConfig::aggressive()` flips it to `true`. |
| `confidence_threshold` | `0.95`  | Informational confidence threshold recorded on the promotion configuration. |

Convenience constructors:

| Constructor      | Effect |
|------------------|--------|
| `default()`      | Enabled with the safe heap default (no heap promotion). |
| `aggressive()`   | Enabled, allows heap promotion, lower confidence threshold (0.80). |
| `conservative()` | Enabled with `extra_conservative` set and a tight confidence threshold (0.99). |
| `disabled()`     | Master switch off — every reference stays managed. |

### `ConcurrencyAnalysisConfig`

| Field                | Default         | What it gates                                         |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | Race-detection pass. `false` returns an empty data-race warning list. |
| `detect_deadlocks`   | `true`          | Lock-cycle detection. `false` returns an empty deadlock warning list. |
| `check_thread_safety`| `true`          | Send/Sync surface scan. |
| `min_confidence`     | `0.5`           | Filters every warning whose `confidence` is below the threshold. |
| `max_accesses`       | `0` (unlimited) | Caps the analyzer's memory-access list. Once the cap is reached, `extract_accesses` returns early. |

### `EnhancedContextConfig` (context-sensitive analysis)

| Field             | Default | What it gates                                       |
|-------------------|---------|-----------------------------------------------------|
| `flow_sensitive`  | `false` | Surfaced via `ContextSensitiveAnalyzer.flow_sensitive_enabled()`. Downstream analyses that maintain per-flow state consult this to decide whether to install or skip the flow-state map. |
| `adaptive_depth`  | `false` | When `true`, `with_config` installs an `AdaptiveDepthPolicy::new(default_depth, max_depth)` so the dependent slot is in play. Surfaced via `adaptive_depth_enabled()`. |
| `compression`     | `false` | When `true`, `with_config` installs a fresh `ContextCompressor` if none is set; pre-existing custom compressors are preserved. Surfaced via `compression_enabled()`. |
| `default_depth`   | `3`     | Default analysis depth used when `adaptive_depth == false`. Surfaced via `default_depth()`. |
| `max_depth`       | `10`    | Hard upper bound on context depth (safety check). Surfaced via `max_depth()`. |

The convenience constructor `EnhancedContextConfig::all_enabled()`
flips the three booleans to `true` and keeps the depth defaults
(`3` / `10`). Calling `with_config(EnhancedContextConfig::all_enabled())`
on a fresh `ContextSensitiveAnalyzer::new()` produces the
same effective shape as the `with_all_enhancements()`
constructor — `depth_policy` + compressor are auto-installed.

### `ParallelConfig` (context-sensitive parallel analysis)

| Field            | Default | What it gates                                          |
|------------------|---------|--------------------------------------------------------|
| `threshold`      | `10`    | `should_parallelize` returns `true` only when the input size meets this. Below the threshold, `analyze_parallel` runs sequentially. |
| `max_threads`    | `0` (rayon default) | When `> 0`, `analyze_parallel` installs a bespoke `rayon::ThreadPool` capped to that many workers for the duration of the call. Pool-build failures fall back to the global pool. |
| `work_stealing`  | `true`  | Documented stance. Rayon's underlying scheduler is always work-stealing; the accessor `work_stealing_enabled()` exists for diagnostics that surface the declared stance. |

### `ValueTrackingConfig` (concrete-value tracking for escape refinement)

| Field                          | Default | What it gates                                      |
|--------------------------------|---------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`  | Concrete-value writes in `propagate_constant`, the constant fast-path inside `propagate_binop`, and the merge-into-concrete path in `propagate_phi`. When `false`, no concrete state is recorded; downstream constant folding sees nothing. |
| `enable_range_analysis`        | `true`  | Range-refinement branch inside `propagate_binop`. When `false`, the range computation is skipped entirely. |
| `enable_symbolic_execution`    | `true`  | Symbolic-mirror writes in `propagate_constant`, `propagate_binop`, and `propagate_phi`. When `false`, no `SymbolicValue` is constructed. |
| `max_iterations`               | `100`   | Worklist iteration cap in `track_concrete_values_with_config`. Bounds analysis cost on pathological CFGs; once exceeded, propagation stops with whatever block states have been recorded so far (best-effort partial result). |

The three domain gates are independent — opting out of constant
tracking keeps symbolic and range tracking active (and vice-versa)
so callers can build a precise per-analysis cost / precision
profile. The configuration is passed when constructing a
`ValuePropagator` or driving the enhanced escape analyser; both
honour the same `ValueTrackingConfig` shape and propagate the
gates uniformly through their worklist.

### `DiagnosticsConfig`

| Field                  | Default     | What it gates                                       |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Span source filename used in rendered diagnostics. |
| `include_tier_reasons` | `true`      | Attach the Tier 0 reason (escape kind, dominance status, etc.) as a note. |
| `confidence_threshold` | `0.7`       | Suppress warnings whose confidence is below the threshold. |
| `include_help`         | `true`      | Attach the canonical fix-it suggestion. |
| `include_doc_urls`     | `true`      | Attach the `verum-lang.org/errors/<code>` URL. |

### Wire-up tests (proof of effect)

Every gate listed above has a corresponding unit test inside
its analyser module that asserts the field's documented effect:

| Module                 | Wire-up tests                                                    |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (8-cell truth table over the three booleans) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (4-cell truth table over the two booleans) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (16-cell truth table over the four booleans, in `tests/predicate_abstraction_integration_tests.rs`) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Run the inventory locally with:

```bash
cargo test -p verum_cbgr --lib analysis
```

## See also

- **[Stdlib → mem](/docs/stdlib/mem)** — user-facing API.
- **[Language → CBGR](/docs/language/cbgr)** — programmer's model.
- **[Runtime tiers](/docs/architecture/runtime-tiers)** — CBGR across
  interpreter / AOT.
