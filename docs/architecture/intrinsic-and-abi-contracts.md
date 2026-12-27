---
sidebar_position: 20
title: Intrinsic, Value-Copy & ABI Contracts
description: Compiler and runtime invariants governing VBC intrinsic dispatch, returned references, value copying, FFI byte buffers, cross-target lowering, and bounded stack traversal.
---

# Intrinsic, Value-Copy & ABI Contracts

Verum executes every program through one intermediate representation — [VBC bytecode](/docs/architecture/vbc-bytecode) — consumed by both the Tier 0 interpreter and the Tier 1 LLVM AOT backend. Because both tiers must observe identical semantics without hidden runtime shims, the boundary between language declarations, VBC opcodes, memory layouts, and foreign ABIs is governed by six strict architectural contracts:

1. **VBC-First Intrinsic Dispatch** — one registry owns primitive identity; zero project-authored C/C++ interlayers exist in any tier.
2. **Bounded Traversal & No-Stack-Growing Law** — compiler and runtime passes use explicit bounded worklists on ordinary OS thread stacks.
3. **Returned-Reference Contract (`&T`)** — actual selected native producers and call-site receipts own whether a register carries an address or a pre-loaded value.
4. **Value-Copy Contract** — `CloneTyped` copies owned storage according to resolved declarations across seven syntactic copy boundaries.
5. **FFI Byte-Buffer Contract** — packed `[Byte; N]` buffers, reserved-stride `FatRef<T>` slices, and target-aware `sockaddr` layouts cross the C ABI cleanly.
6. **Cross-Target Lowering Invariant** — every per-platform codegen decision reads the LLVM module's target triple, never the compiler host's OS or architecture.

```mermaid
flowchart LR
    Src["Verum Source (.vr)"] --> VBC["VBC Bytecode + TypeRef"]
    Reg["Intrinsic Registry<br/>(verum_vbc::intrinsics)"] -. "identity & arity" .-> VBC
    VBC --> T0["Tier 0: VBC Interpreter<br/>direct opcode handlers"]
    VBC --> T1["Tier 1: LLVM AOT Lowering<br/>target_triple.rs + native receipts"]
    T0 --> OS["Documented OS ABI<br/>(syscalls / libSystem / Win32)"]
    T1 --> OS
```

---

## Quick start {#quick-start}

Verify borrowed field reads and explicit value copying across a record boundary in a runnable snippet:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. VBC-First Intrinsic Dispatch Contract {#vbc-intrinsic-dispatch}

### Mental Model

Language and standard-library primitives are **VBC intrinsics**. The intrinsic registry (`crates/verum_vbc/src/intrinsics/`) owns each operation's canonical identity and arity. The Tier 0 interpreter executes the VBC instruction directly; the Tier 1 backend lowers the same VBC instruction to target machine instructions or LLVM IR.

:::caution{title="No Authored C/C++ Interlayers"}
Neither execution tier may implement a Verum primitive by calling project-authored C or C++ code, compiling a C shim into bitcode or a static archive, or substituting an opaque host-Rust shortcut. Compiler-host bindings to LLVM, LLD, and TableGen, together with documented OS ABIs at the platform boundary (see [No-libc Architecture](/docs/architecture/no-libc-architecture)), are distinct from Verum operation lowering.
:::

The standard library declares intrinsics in two legal forms:

```verum
// Form 1: Body-bearing wrapper using the @intrinsic(...) call form
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Form 2: Bodyless declaration carrying an LLVM-canonical intrinsic name
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Body `@intrinsic` vs. Table Authority

Every public standard-library function whose body is a single `@intrinsic("...", args)` call **must not** also be pre-registered in `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- The source body's `@intrinsic(...)` call is the single dispatch authority.
- The pre-registration table is reserved exclusively for non-body-bearing method aliases (such as `Duration`, `Instant`, `Stopwatch`, `PerfCounter`, and `DeadlineTimer` runtime methods) that have no parallel Verum body.
- Callable identity comes from `intrinsic_name`, while executable source ownership comes from `has_source_body`. Direct calls and calls through first-class function values retain identical identity, arity, and capability checks.
- Native implementations bind strictly through canonical registry identity and checked ABI — a matching symbol name alone grants no intrinsic binding, and unsupported intrinsic declarations fail explicitly rather than fabricating default `Unit` values.

### LLVM-Canonical Alias Requirement

Every bodyless `@intrinsic("llvm.<name>.<width>")` declaration in `core/` must have a matching alias in `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Without that mapping, call lowering cannot intercept the declaration and falls through to an empty bodyless call that returns `Unit`.

| LLVM-Canonical Attribute | Canonical Registry Entry |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Call-Site Arity Discipline

Every `@intrinsic("...", args)` call site must pass an argument count equal to the registry entry's `param_count`. For example, two-operand rotations (`rotl`, `rotr`) dispatch to `@intrinsic("rotate_left", x, n)` and `@intrinsic("rotate_right", x, n)`, while three-operand funnel shifts (`fshl`, `fshr`) pass all three operands (`@intrinsic("fshl", a, b, c)`). Silent zero-register padding or operand truncation is forbidden.

### `static mut` Backing-Cell Architecture

An ordinary `static` declaration owns one stable backing cell for the life of the program; an `@thread_local static` owns one stable backing cell per native OS thread. Taking a raw address of a named static lowers directly to cell-address opcodes rather than manufacturing a register-encoded reference bit pattern:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — encodes destination register and a 16-bit relocated declaration slot.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — adds an inline byte width for wider flat allocations.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Lowers to StaticMutAddr (0x40) pointing at the stable backing cell.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Both execution tiers uphold the same storage invariants:

- Managed loads, assignments, borrowed references (`StaticSlotRef`), and raw pointer casts observe the exact same aligned backing cell at the declared width — preserving narrow signed integers, `Bool` byte encoding, and IEEE `Float32`/`Float64` bit patterns.
- Program startup runs static constructors in declaration order after runtime initialization; each native thread runs its own `@thread_local` initializers lazily on first entry. A completed initializer retains its value on re-entry, while a failed initializer may retry after unwinding.
- Separate interpreter instances own independent static cells.

### CBGR Reference Tagging & Three-Tier Dispatch

Verum's [three-tier reference model](/docs/architecture/cbgr-internals) lowers borrows according to escape-analysis and safety-proof guarantees:

| Tier | Syntax | Target Overhead | Enforcement |
|---|---|---|---|
| Tier 0 | `&T`, `&mut T` | `< 15 ns` | Runtime generation + epoch + capability check |
| Tier 1 | `&checked T`, `&checked mut T` | `0 ns` | Compiler-proven escape safety |
| Tier 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Explicit `unsafe` proof obligation |

At Tier 0, the interpreter represents references in three distinct runtime shapes — plus revocable heap-slot projections (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Discriminated CBGR register-ref (`Value::cbgr_regref`)** — emitted for borrows of frame registers (`&x`). Packed inside `TAG_UNIT` (`0x3`) with payload bit 47 as its discriminator marker, bit 46 as mutability, bits 24–45 as the 22-bit generation counter, and bits 0–23 as the 24-bit absolute register index (`crates/verum_vbc/src/value.rs`). Because `TAG_UNIT` with bit 47 set is completely disjoint from both `TAG_INTEGER` and `Value::unit()` (payload 0), no user integer — regardless of sign or magnitude — can collide with or forge a register reference. Every lookup validates both live register-frame bounds (`registers.is_live_slot`) and generation equality (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Heap-interior pointer / slot projection** — emitted when borrowing a record field or container element (`&record.field`, `&xs[i]`). Managed field projections issue revocable heap tickets recording exact owner, field extent, generation, epoch, and capabilities; freeing the owner immediately revokes all outstanding tickets.
3. **`ThinRef<T>`** — 16-byte heap/CBGR struct (`ptr`, `generation`, `epoch_and_caps`).

Every interpreter unwrap site (`resolve_arg_value`, method dispatch, indexing) must handle all reference shapes symmetrically so a borrowed scalar, a borrowed field, and a borrowed slice element behave identically.

### Canonical Slice Keys & Representation Symmetry

Two companion dispatch invariants prevent cross-tier divergence:

- **Canonical slice dispatch key (`Slice`)**: `implement<T> [T]` in `core/collections/slice.vr` registers every slice method under the prefix `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Every method-resolution layer — VBC codegen, Tier 0 dispatch, and Tier 1 `lower_call_method` — normalizes `[T]`, `&[T]`, `&mut [T]`, `&checked [T]`, and `&unsafe [T]` to `Slice` while keeping fixed arrays `[T; N]` distinct. Reachability analysis likewise preserves `Slice.*` methods even though slices are created by `RefSlice` rather than `New`/`NewG`.
- **Constructor–method layout ownership**: any runtime intercept that substitutes a custom heap layout for a standard-library type must own **both** construction and method reads under one predicate (`WellKnownType::has_builtin_constructor_intercept`), or own neither. Types such as `Channel<T>` and `Once` execute their declared standard-library bodies end-to-end when no unified layout intercept covers all operations.

---

## 2. Bounded Traversal & No-Stack-Growing Law {#bounded-traversal}

Recursive ASTs, nested generic instantiations, cyclic type definitions, and deep value graphs must never threaten host call-stack overflow.

:::warning{title="Stack-Growing Workarounds Are Forbidden"}
`stacker`, dynamic stack switching, segmented stacks, and raising OS thread stack sizes are forbidden across the compiler, precompiler, and runtime. Recursive host stack amplification must be replaced with explicit heap-backed work queues and structurally bounded operations.
:::

Every recursive domain follows three rules:

1. **Explicit iterative worklists**: type unification, value-copy planning (`copy_plan`), CFG dataflow analysis, and serialization walk explicit bounded stacks or queues rather than recursing on the native call stack.
2. **Finite resource budgets**: every bounded pass defines explicit ceilings whose exhaustion produces a clean diagnostic or conservative fallback — never undefined behavior or a stack fault.
3. **Ordinary-stack validation**: both deeply nested valid inputs and resource-limit rejection paths are tested on default OS thread stacks (including the standalone `verum_stdlib_precompiler` worker thread).

| Subsystem | Bounded Structure | Explicit Limits | Exhaustion Behavior |
|---|---|---|---|
| Typed value copy (`verum_vbc::copy_plan`) | Explicit work stack + transaction ledger | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (payload/backing) | Deterministic `CopyFailure::WorkLimit` or `AllocationLimit` + full rollback |
| Native emission receipts (`verum_codegen`) | Compact per-compilation site/body tables | `131,072` sites, `524,288` arg words, `1,024` args/site, `262,144` instrs/body | Drops evidence cleanly; falls back conservatively |
| Native projection analysis (`verum_codegen`) | Ordered CFG worklist + pre-allocated symbolic tree | `512` symbolic nodes (depth `16`), `4,096` live fact nodes, `256` regs, `64` fresh objects, `64` pending CFG states, `16,384` instrs/body, `32` active recursive bodies, `2,000,000` total instructions | Yields `Unknown` (no speculative load emitted) |

---

## 3. Returned-Reference Contract (`&T`) {#returned-reference-contract}

### Mental Model

Consider a standard accessor that returns a reference into storage owned by its receiver:

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

At runtime, the surface type `&Text` alone does not tell the Tier 1 native backend what physical 64-bit word sits in the caller's destination register:

- **Slot ADDRESS convention**: the register holds the address of the storage slot containing the `Text` handle; a field reader or method consumer must perform one load before applying a layout, whereas `*r` or returning `r` onward consumes the address directly.
- **Pre-loaded VALUE convention**: the register already holds the loaded element value (tagged `InteriorReference::LoadedElement`); a field reader reads directly from that value, and an extra load would dereference user data as a pointer.

### The Four Native Producers

Because syntax alone does not uniquely determine the VBC opcode emitted for a borrow, the contract classifies reference producers by VBC instruction:

| Source Form | VBC Instruction | Tier 0 Register Representation | Tier 1 Native Representation |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Revocable heap slot ticket | Slot **ADDRESS** |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Managed slot or foreign ABI byte **ADDRESS** | Field **ADDRESS** |
| `&self.items[i]` (shared) | `CbgrExtended::RefListElement` (`0x0B`, access `1`) | Checked revocable element reference | Pre-loaded element **VALUE** (`LoadedElement`) |
| `&mut self.items[i]` (writable) | `CbgrExtended::RefListElement` (`0x0B`, access `2`) | Checked writable element reference | Storage **ADDRESS** + physical element width |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | Pre-loaded element **VALUE** | Storage **ADDRESS** |

:::note{title="Why DerefValue Differs Across Tiers"}
`DerefValue` (`0x1E`) states that an immutable raw pointer addresses a single Verum `Value` slot (not an inline C-layout record array). At Tier 0, generic `Deref` cannot distinguish an integer-tagged address from an integer value, so `DerefValue` performs the load at the producer. At Tier 1, `Deref` already loads through a raw address, so `DerefValue` preserves the address and avoids a double dereference. Mutable borrows (`&mut *p`) always keep their address in both tiers so writes reach the backing storage.
:::

### Why Declared `&T` Alone Is Not Authority

The native lowering cannot rely on the declared `&T` signature — or even on reading a VBC body in isolation — to decide whether to emit a load:

1. **Same spelling, different carriers**: `SliceIter.next` (`RefListElement`) and raw-pointer iterators (`RefRawAddr` / `0x0D`) both declare `-> Maybe<&T>`, yet can carry opposite payload words.
2. **Wrapped references (`Maybe<&T>`)**: when a reference crosses a return boundary inside a sum payload (`GetVariantData` / `GetVariantDataRef`), extraction authority must be scoped to the exact sum owner, variant tag, and field. An unconditional peel on `Result<&T, E>` would corrupt `Err` (which also occupies field 0), and peeling `Maybe<&mut T>` would lose write-through storage.
3. **Runtime replacement invalidates VBC-body assumptions**: if native lowering redirects a call to an intrinsic or runtime helper instead of the source VBC body, reading the unexecuted VBC body would infer a slot address on a scalar result.

### Shared Native Call Receipts (`Call`, `CallG`, `CallM`)

Statically resolved methods lower to `Call { func_id }`, generic calls lower to `CallG`, and dynamic/protocol method calls lower to `CallM`. All three emission paths record one shared **native emission receipt** representing the actual emitted call:

```mermaid
flowchart TD
    Emit["Call / CallG / CallM Emission"] --> Receipt["Native Emission Receipt<br/>• sealed LLVM callee body<br/>• post-adaptation arg positions<br/>• normalized result carrier"]
    Receipt --> Check{"Body sealed &<br/>producer proven?"}
    Check -- "No (replaced / opaque / cyclic / budget hit)" --> Noop["Unknown → emit no speculative load"]
    Check -- "SlotAddress + caller wants contents" --> Load["Emit single load at call site"]
    Check -- "SlotAddress + caller derefs / writes / returns" --> Pass["Keep slot address"]
    Check -- "LoadedElement" --> Mark["Record InteriorReference::LoadedElement"]
```

- **Asymmetric walk rigor**: the callee-side backward walk from `Ret` must be **sound** — any unreadable instruction, opaque replacement, or mixed return acts as a barrier yielding `Unknown` (a false positive would dereference a non-pointer). The caller-side forward fate walk is **non-killing** across mutually exclusive control-flow arms so a returned mutable borrow (such as `MapEntry.or_insert_with`) is never mistaken for a local content read.
- **Field references passed as arguments**: native `RefField` lowering can retain a loaded field value for local readers while keeping a per-alias runtime sidecar holding the original field address (cleared on overwrite, propagated on `Mov`). Scalar-reference, unsafe-reference, and write-only mutable parameters receive the original field address so in-place replacements (`swap`, `replace`) update the owning record field directly.
- **Generic adaptors and narrow strides**: a single polymorphic adaptor such as `EnumerateIter.next` or `SkipIter.next` dispatches dynamically over heterogeneous inner iterators (`List<Int>` with 8-byte slots vs. `&[Byte]` with 1-byte stride). No static call-site rule can recover an erased narrow stride across an arbitrary adaptor depth; narrow-element reference transport requires carrier-level width metadata rather than call-site guessing.

---

## 4. Value-Copy Contract {#value-copy-contract}

### Mental Model

In Verum, copying a value preserves the source and grants the destination independent ownership of every owned component. Ownership boundaries are determined exclusively by **resolved type declarations** (`TypeRef` carried by `CloneTyped` into `verum_vbc::copy_plan`), never inferred from short type names, heap headers, or raw pointer shapes.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Place copy -> CloneTyped:
                                            //   title & tags copied deeply;
                                            //   owner retains same Shared<Text> allocation.
    let fresh = Document {                  // Fresh temporary -> moves directly, no extra copy.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Place copy of Shared<Text> -> atomic retain (+1).
    };
    (independent, fresh)
}
```

### Core Copy Rules

1. **Places copy, temporaries transfer**: named bindings (including `self`) and explicit dereferences (`*r`) copy when their type permits copying; fresh temporaries move directly into their destination. Affine and linear owners transfer their obligation instead of invoking `CloneTyped`.
2. **Owned components copy by declared type**: records, tuples, active sum payloads, fixed arrays, `Text`, `List<T>`, `Deque<T>`, and `Map<K, V>` allocate independent owned storage and copy each owned child recursively through `copy_plan`.
3. **Shared ownership stays shared**: copying `Shared<T>` retains the existing allocation via `RetainCopy` (atomic increment by 1). Copying `Weak<T>` adds one observer (atomic increment by 2, preserving the strong group's low claim bit used during payload destruction). A `Weak<T>` may still be copied after the last strong handle drops and always upgrades to `Maybe.None`.
4. **References stay references**: copying `&T`, `&checked T`, or `&unsafe T` copies the reference descriptor and its qualifiers without duplicating or extending the referent's lifetime.
5. **Permission precedes copying**: an affine or linear resource, mutable reference, unresolved type declaration, or closure with an unowned captured environment never gains copy permission from its runtime representation. Ordinary value copying never invokes an arbitrary user-defined `Clone` method.

### The Seven Syntactic Copy Positions

VBC code generation emits declaration-carrying `CloneTyped` at seven syntactic boundaries (plus checked structural `.clone()` calls when no user method override applies):

| # | Copy Position | Verum Example | Semantics |
|---|---|---|---|
| 1 | Local binding | `let b = a;` | Copies place `a`; transfers fresh temporaries |
| 2 | Assignment | `b = a;` | Copies place `a` into target slot `b` |
| 3 | Record field / shorthand | `Holder { value }` | Copies named place into owned field storage |
| 4 | Sum payload / variant field | `Choice.Value(value)` | Copies payload into active variant storage |
| 5 | Eager by-value call argument | `fn consume(v: Holder)` / `async fn` / `CallM` | Copies copyable place at call boundary; callee inventories and cleans value parameters |
| 6 | Projected parameter result | `fn take_item(h: Holder) -> Item { h.item }` | Copies projected field/element before enclosing parameter cleanup runs |
| 7 | Generic owned handoff & array repeat | `[seed; count]` (`count > 1`) or generic `T` place | Copies each slot under concrete type witness; single-element repeat moves directly |

Block-tail handoff is governed by `ResultDemand`: when an enclosing expression consumes a block's tail value and that tail names a local binding, the binding transfers into the result register without triggering premature lexical `DropRef`; when a block's value is discarded (such as an expression statement or loop body), the local retains ordinary scope cleanup.

### Storage Operations & Transactional Guarantees

| Declared Shape | `CloneTyped` Storage Operation |
|---|---|
| Scalar or immediate `Text` codec | Preserve carrier value without heap allocation |
| Heap `Text` record | Allocate independent record and byte buffer for initialized prefix (spare capacity omitted); verified by producer storage receipt |
| Reference (`&T`, `&checked T`, `&unsafe T`) | Preserve reference and qualifiers without traversing pointee |
| Callable (`fn(...) -> ...`) | Verify exact empty-environment producer and semantic signature before preserving carrier; reject unowned captures |
| Record or tuple | Allocate independent storage and copy every owned field |
| Sum type | Copy the active declared variant payload into independent storage |
| Fixed array `[T; N]` | Copy exactly `N` elements under element declaration (checking read grant, live extent, format, and exact length) |
| Registered `List<T>` or `Deque<T>` | Allocate independent backing storage and copy initialized elements |
| Registered `Map<K, V>` | Allocate independent table and copy occupied keys and values |
| Registered `Shared<T>` / `Weak<T>` | Allocate shallow handle wrapper and atomically retain counter via `RetainCopy` (preserving slot write grants across native lowering) |

Every `CloneTyped` execution is **transactional**:

- Storage validation and all new payload allocations complete **before** any shared-handle retain increment executes.
- Results publish only after every retain succeeds; on any failure, newly allocated storage is released and only the current transaction's retain increments are rolled back.
- Repeated owned children copy independently; cycles through owned storage are rejected (`CopyFailure::OwnedCycle`), while cycles through `Shared<T>` or references are not traversed.
- Failure codes (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) never fall back to shallow aliasing.
- Fixed-width raw memory stores (`store_byte`, `store_i32`, `store_i64` and raw `*ptr = v`) track the addressed slot's fate and enforce local read-only borrow grants natively in Tier 1 AOT as well as Tier 0, rejecting writes through pointers derived from immutable borrows.

---

## 5. FFI Byte-Buffer Contract {#ffi-byte-buffer-contract}

### Mental Model

Foreign C and OS APIs expect contiguous raw bytes (`void*`, `const uint8_t*`), whereas generic Verum containers store NaN-boxed 8-byte `Value` slots. Crossing the FFI boundary safely requires **packed byte arrays**, **reserved-stride slices**, and **slice-accepting wrapper signatures**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Rule: FFI wrappers accept &[Byte] / &mut [Byte] and extract the raw pointer inside.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Rule: Explicitly annotate [Byte; N] to allocate packed TypeId::U8 storage.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### Packed `[Byte; N]` vs. NaN-Boxed `List<Byte>`

| Form | Backing Representation | Element Stride | Safe for C `void*`? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | Packed `NewByteArray` (`0x30`, `TypeId::U8`) | `1 byte` contiguous | **Yes** |
| `let mut b = [0_u8; N];` (unannotated) | Generic `List` (`TypeId::LIST`) | `8 bytes` (NaN-boxed `Value` slots) | **No** (breaks AOT; requires marshalling) |

Tier 0 and Tier 1 also place allocation metadata differently around packed arrays:

- **Tier 0 interpreter**: `heap.alloc` prepends an `ObjectHeader`; the object reference points to the header base, and contiguous byte payload begins at `base + OBJECT_HEADER_SIZE`.
- **Tier 1 LLVM AOT**: `verum_cbgr_allocate` places the 32-byte `AllocationHeader` **behind** the returned user pointer (`user_ptr - 32`). Forward offsets from the user pointer read payload bytes directly, and the compile-time length `N` of `[T; N]` is folded by the frontend at `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]`, and `&a`.

### Reserved-Stride `FatRef<T>` Layout

Unsized slices travel across VBC as 32-byte `FatRef<T>` descriptors (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Offset   Size   Field              Meaning
------   ----   -----              -------
0x00     8 B    ptr                Contiguous data pointer (base + header or backing data)
0x08     4 B    generation         Expected CBGR allocation generation
0x0C     4 B    epoch_and_caps     Bits 0..15: capabilities | Bits 16..31: epoch
0x10     8 B    metadata           Element count (slices) or vtable pointer (dyn)
0x18     4 B    offset_from_base   Byte offset from allocation base (subslices)
0x1C     4 B    reserved           Storage format: 0 = Value slots, 1/2/4/8 = packed ints,
                                   0x84/0x88 = packed Float32/Float64
```

Both `RefSlice` and slice consumers (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) consult one unified container classifier (`emit_container_view`) covering canonical 24-byte slice cells (`{data@0, len@8, elem@16}`), stamped `BYTE_SLICE` packs (produced by `Text.as_bytes()`), and `List` objects, while honoring the static element stride emitted by the frontend whenever the array type is statically known.

### Pointer Extraction, Unsizing, and Record Borrowing

- **Subslice coercion**: a bare `&arr` / `&mut arr` on any `[T; N]` unsizes via `RefSlice` to the exact same stride-tagged `FatRef` as `&arr[..]` / `&mut arr[..]`. Writing `&buf[..]` / `&mut buf[..]` remains the clearest spelling at FFI boundaries.
- **`.as_ptr()` / `.as_mut_ptr()`**: returns the contiguous first-element data pointer on both `&[Byte]` / `&mut [Byte]` subslices and packed `[Byte; N]` arrays.
- **Never `transmute` a slice**: `transmute(slice)` reinterprets the 32-byte `FatRef` descriptor bits rather than extracting `slice.ptr`, causing C writes to corrupt the descriptor instead of the buffer.
- **Accept slices, never raw pointers, in safe wrappers**: safe FFI helpers take `&[Byte]` / `&mut [Byte]` and invoke `.as_ptr()` / `.as_mut_ptr()` inside the wrapper.
- **Scalars and records are not untyped byte buffers**: never cast `&scalar as &unsafe Byte` or `&record as &unsafe Byte` for a raw `void*` payload — serialize untyped bytes into a packed `[Byte; N]`. For typed C structs, declare `@repr(C)`: pointer field accesses `(*p).field` use the target ABI byte offset, and fixed-signature foreign calls borrowing a concrete `@repr(C)` record of Boolean and integer fields pack its Verum word slots into an aligned C temporary and copy mutable fields back on return.
- **Mutable out-parameters for raw-pointer aliases**: taking `&mut handle as *mut Handle` on a mutable local or parameter whose type is a raw-pointer alias (such as `type Handle is *mut Byte;` or `PthreadT`) addresses the binding's stack slot rather than the stored pointer value, allowing C out-parameters (`*mut Handle`) to write handles back cleanly in both tiers while preserving immutable borrow checks on `&ptr`.

### Per-Platform `sockaddr` Layout

Socket address serialization (`serialize_socket_addr` and `deserialize_socket_addr` in `core/net/udp.vr` and `core/net/tcp.vr`) must match the target kernel's byte layout:

| Offset | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` for IPv4, `28` for IPv6) | `sin_family` low byte (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | `sin_family` high byte (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 IPv4 octets) | `sin_addr` (4 IPv4 octets) |
| `8..15` | `sin_zero` (8 zero bytes) | `sin_zero` (8 zero bytes) |

Reading byte `0` on macOS returns `sin_len` (`16`), not `AF_INET`; platform-gated `@cfg(target_os = ...)` arms ensure both serialization and deserialization agree with the kernel.

---

## 6. Cross-Target Lowering Invariant (`target_triple.rs`) {#cross-target-lowering}

Every per-platform decision in LLVM IR emission — syscall numbers, `sockaddr` layouts, socket-option constants, `errno` accessors, futex primitives, and pointer-plausibility heap floors — **must inspect the LLVM module's target triple**, never host Rust `#[cfg(target_os = "...")]` or `#[cfg(target_arch = "...")]` gates.

:::warning{title="Host #[cfg] Gates Break Cross-Compilation"}
Host `#[cfg(target_os = "...")]` binds when `verum_codegen` itself is compiled, not when a user's program is lowered. A macOS compiler targeting Linux aarch64 would emit Darwin `libSystem` calls and Darwin `CLOCK_MONOTONIC` constants instead of Linux `svc #0` syscalls (`SYS_clock_gettime = 113` on aarch64 vs. `228` on x86_64); a Linux compiler targeting Darwin would emit raw Linux kernel traps into a Mach-O binary.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` is the sole canonical inspection API:

| Helper API | Scope | What It Selects |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | Direct `syscall` / `svc #0` no-libc lowering |
| `target_is_darwin(module)` | LLVM `Module` | Apple `libSystem.B.dylib` ABI (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | LLVM `Module` | `kernel32.dll` + `ntdll.dll` ABI |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | BSD ABI family (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | Architecture-specific syscall tables and instruction lowering |
| `target_supports_native_futex(module)` | LLVM `Module` | Darwin `__ulock_wait`/`__ulock_wake` or Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM `Module` | Pointer-plausibility floor (`0x1_0000_0000` on Darwin; `0x1_0000` elsewhere) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Raw triple string | Pre-module linker flag and runtime selection |

---

## See Also

- [VBC Bytecode](/docs/architecture/vbc-bytecode) — instruction encoding, extended opcode tables, and bytecode wire format.
- [CBGR Internals](/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>`, and generation-check mechanics.
- [Codegen](/docs/architecture/codegen) — Tier 1 VBC-to-LLVM lowering pipeline.
- [No-libc Architecture](/docs/architecture/no-libc-architecture) — strict generated-program OS boundaries and verification workflow.
- [Standard Library Ring Architecture](/docs/architecture/stdlib-ring-architecture) — the nine-ring layering of `core/` and `.vbca` precompilation.
